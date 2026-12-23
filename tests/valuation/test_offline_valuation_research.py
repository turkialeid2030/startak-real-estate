"""Synthetic adapter checks only. No use as an accuracy benchmark."""
from pathlib import Path
import runpy
import json

module = runpy.run_path(str(Path(__file__).resolve().parents[2]/'tools/offline-valuation-research.py'))
rows = [dict(propertyRef='sample-'+str(i), areaSqm=100+i%45, ageYears=i%15,
             latitude=24+i/1000, longitude=46+i/900, city='synthetic', district='sample',
             assetType='office', rightType='test', featuresKnownAt='2024-01-01',
             executionDate=f'2025-{1+i%12:02d}-01' if i < 120 else '2026-02-01',
             executedPriceSar=200000+(i%45)*1200) for i in range(150)]
data = dict(dataClass='PUBLIC_SYNTHETIC', training=rows[:120], holdout=rows[120:], cutoff='2026-01-01')
result = module['research'](data)
assert len(result['metrics']) == 6 and len(result['meanAbsoluteShapLogPriceXGBoost']) == 4
assert all(r['sampleSize'] == 30 for r in result['metrics'].values())
assert 'sample-' not in json.dumps(result) and not result['publishableAccuracyClaim']
for change in [dict(propertyRef='SAMPLE-3'),dict(featuresKnownAt='2026-01-02'),
               dict(executionDate='2025-02-01'),dict(rightType='different')]:
    try:
        module['validate']({**data,'holdout':[{**rows[120],**change},*rows[121:]]})
    except ValueError:
        continue
    raise AssertionError('Expected cohort rejection')
print('Six offline fits and four SHAP features, synthetic wiring only')
