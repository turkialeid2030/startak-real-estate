"""Optional offline AVM research. JSON on stdin, aggregate diagnostics only."""
import datetime
import json
import math
from pathlib import Path
import re
import subprocess
import sys

import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from xgboost import XGBRegressor
from lightgbm import LGBMRegressor
from catboost import CatBoostRegressor
from shap import TreeExplainer

FEATURES = ['areaSqm', 'ageYears', 'latitude', 'longitude']
ROOT = Path(__file__).resolve().parents[1]


def require(ok):
    if not ok:
        raise ValueError('Invalid research cohort')


def day(s):
    value = datetime.date.fromisoformat(s)
    require(value.isoformat() == s)
    return value


def validate(data):
    require(data['dataClass'] == 'PUBLIC_SYNTHETIC')
    train, test = data['training'], data['holdout']
    require(60 <= len(train) <= 10000 and 30 <= len(test) <= 500)
    cutoff = day(data['cutoff'])
    seen = set()
    for rows, training in ((train, True), (test, False)):
        for row in rows:
            ref = row['propertyRef']
            require(re.fullmatch('[A-Za-z0-9_-]{1,80}', ref) and ref.lower() not in seen)
            seen.add(ref.lower())
            for key in FEATURES + ['executedPriceSar']:
                require(type(row[key]) in (int, float) and math.isfinite(row[key]))
            require(0 < row['areaSqm'] <= 1e7 and 0 <= row['ageYears'] <= 200
                    and 16 <= row['latitude'] <= 33 and 34 <= row['longitude'] <= 56
                    and 0 < row['executedPriceSar'] <= 1e13)
            executed, known = day(row['executionDate']), day(row['featuresKnownAt'])
            require(known <= executed < cutoff if training else known <= cutoff < executed)
            require(all(isinstance(row[k], str) and 0 < len(row[k].strip()) <= 100
                        for k in ['city', 'district', 'assetType', 'rightType']))
    # Single market and interest. Other cohorts require a separate fit.
    for field in ['city', 'assetType', 'rightType']:
        require(len({r[field] for r in train + test}) == 1)
    return train, test, cutoff


def research(data):
    train, test, cutoff = validate(data)
    def features(rows):
        return np.array([[r[k] for k in FEATURES] for r in rows], dtype=float)
    x, target = features(train), features(test)
    y = np.log([r['executedPriceSar'] for r in train])
    predictions = {}
    models = {
        'XGBOOST': XGBRegressor(n_estimators=60, max_depth=4, n_jobs=1, random_state=31),
        'LIGHTGBM': LGBMRegressor(n_estimators=60, num_leaves=12, n_jobs=1, random_state=31, verbosity=-1),
        'CATBOOST': CatBoostRegressor(iterations=60, depth=4, random_seed=31,
                                     allow_writing_files=False, verbose=False, thread_count=1),
    }
    for name, model in models.items():
        model.fit(x, y)
        predictions[name] = np.exp(model.predict(target))
    # Attribute the log price score only. No causal interpretation.
    explanation = TreeExplainer(models['XGBOOST'])(target)
    effects = np.abs(explanation.values).mean(axis=0)
    require(np.isfinite(effects).all())
    for name, cols in [('HEDONIC', 2), ('SPATIAL_REGRESSION', 4)]:
        fit = make_pipeline(StandardScaler(), LinearRegression()).fit(x[:, :cols], y)
        predictions[name] = np.exp(fit.predict(target[:, :cols]))
    # Forecast log price per sqm at cutoff using complete historical months only.
    month = lambda d: d.year * 12 + d.month
    history = {}
    for row in train:
        index = month(day(row['executionDate'])) - month(cutoff)
        if index < 0:
            history.setdefault(index, []).append(math.log(row['executedPriceSar']/row['areaSqm']))
    require(len(history) >= 6 and max(history) == -1)
    trend = LinearRegression().fit([[k] for k in history], [np.median(v) for v in history.values()])
    predictions['TIME_SERIES'] = np.exp(trend.predict([[0]])[0]) * target[:, 0]
    observations = []
    for name, values in predictions.items():
        for row, value in zip(test, values, strict=True):
            require(math.isfinite(value) and 0.01 <= value <= 1e13)
            observation = {k: row[k] for k in ('propertyRef', 'assetType', 'rightType', 'city',
                                                'district', 'executionDate', 'executedPriceSar')}
            observations.append(dict(observation, modelId=name, predictedAsOf=cutoff.isoformat(),
                                     predictedValueSar=round(float(value), 2)))
    payload = dict(observations=observations, trainingPropertyRefs=[r['propertyRef'] for r in train])
    script = """
      const {evaluateChallengers}=require('./src/market/challenger-benchmark-research');
      const report=evaluateChallengers(JSON.parse(require('node:fs').readFileSync(0,'utf8')));
      if(report.status!=='RESEARCH_MATH_ONLY_EXTERNAL_VERIFICATION_REQUIRED')process.exit(2);
      const metrics=Object.fromEntries(Object.entries(report.metricsByModel).map(
        ([id,{sampleSize,maeSar,mapePct,biasSar,within10Pct}])=>[id,{sampleSize,maeSar,mapePct,biasSar,within10Pct}]));
      console.log(JSON.stringify(metrics));
    """
    metrics = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT, timeout=30,
                         input=json.dumps(payload, allow_nan=False).encode(), stderr=subprocess.DEVNULL))
    return dict(metrics=metrics, meanAbsoluteShapLogPriceXGBoost=dict(zip(FEATURES, effects.tolist())),
                syntheticOnly=True, independentlyVerified=False, publishableAccuracyClaim=False,
                decision='HOLD_NOT_AUTHORIZED')


if __name__ == '__main__':
    try:
        raw = sys.stdin.buffer.read(8_000_001)
        require(len(raw) <= 8_000_000)
        print(json.dumps(research(json.loads(raw)), allow_nan=False))
    except Exception:
        sys.exit('HOLD_INVALID_OR_UNSUPPORTED_RESEARCH_INPUT')
