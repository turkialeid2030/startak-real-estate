'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { calculateInvestmentCase, STUDY_TYPE } = require('../../src/engines');
const { CRITERION_RESULT_FIELDS: C } = require('../../src/contracts/criterion-result');
const { buildAssumptionMigrationComparison } = require('../../src/assumptions/migration-comparison');
const expected = [
  [C.c1.existing_building_meaning, 'netYieldOnCost >= minYieldThreshold'],
  [C.c1.land_development_meaning, 'cumulativeProjectPaybackYears <= maxPaybackThreshold'],
  [C.c2.existing_building_meaning, 'cumulativePaybackOnCost <= maxPaybackThreshold'],
  [C.c2.land_development_meaning, 'Number.isFinite(npv) && npv >= 0'],
];
const matches = expected.filter(([a,b]) => a === b).length;
console.log('CRITERION_DESCRIPTION_MATCHES=' + matches + '/4');
assert.equal(matches, 4);
let checks = 0, migrations = 0;
for (const id of ['RE-GOLD-001-U','RE-GOLD-001-L','RE-GOLD-002-U','RE-GOLD-002-L']) {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures',id+'.json'),'utf8'));
  const i = fixture.input_set, building = fixture.study_type === 'building';
  const y = calculateInvestmentCase({studyType: building ? STUDY_TYPE.EXISTING_BUILDING : STUDY_TYPE.LAND_DEVELOPMENT, inputs:i, leverageEnabled:i.leverageEnabled});
  const positive = (building ? y.NOI : y.stabilizedNOI) > 0;
  const criteria = new Map(y.criteriaDetail.map(x => [x.code, x]));
  const values = {
    STABILIZED_NOI_POSITIVE: [positive,true],
    IRR_MEETS_HURDLE: [positive && Number.isFinite(y.irr) && y.irr >= (building ? i.discountRate : i.hurdleRate),true],
    NPV_NON_NEGATIVE: [positive && Number.isFinite(y.npv) && y.npv >= 0,true],
    ...(building ? {
      NET_YIELD_ON_COST: [positive && y.netYieldOnCost !== null && y.netYieldOnCost >= i.minYieldThreshold,false],
      CUMULATIVE_PAYBACK: [positive && y.cumulativePaybackOnCost !== null && y.cumulativePaybackOnCost <= i.maxPaybackThreshold,false],
      INCOME_VALUE_COVERS_COST: [positive && y.marketValueByIncomeCap >= y.totalPurchaseCost,false],
    } : {
      CUMULATIVE_PROJECT_PAYBACK: [positive && y.cumulativeProjectPaybackYears !== null && y.cumulativeProjectPaybackYears <= i.maxPaybackThreshold,false],
      COMPLETION_VALUE_COVERS_COST: [positive && y.marketValueAfterCompletion >= y.totalProjectCost,false],
    }),
    ...(i.leverageEnabled ? { DSCR_MINIMUM: [y.dscrMin !== null && y.dscrMin >= i.minDscrThreshold,true], LEVERED_NPV_NON_NEGATIVE: [Number.isFinite(y.leveredNPV) && y.leveredNPV >= 0,true] } : {}),
  };
  assert.equal(criteria.size,Object.keys(values).length);
  for (const [code,[met,hardGate]] of Object.entries(values)) {assert.deepEqual(criteria.get(code),{code,met,hardGate}); checks++;}
  if (building) {
    const before = JSON.stringify(i);
    const comparison = buildAssumptionMigrationComparison({inputs:i,leverageEnabled:i.leverageEnabled});
    assert.equal(comparison.requiresExplicitUpgrade,true);
    assert.equal(comparison.legacy.assumptionModelVersion,'LEGACY');
    assert.equal(comparison.v2.assumptionModelVersion,'V2');
    assert.equal(comparison.legacy.NOI,y.NOI);
    assert.equal(comparison.legacy.irr,y.irr);
    assert.equal(comparison.legacy.npv,y.npv);
    assert.equal(comparison.v2.decisionStatus,'INCOMPLETE_INPUTS');
    assert.equal(comparison.v2.irr,null);
    assert.equal(comparison.v2.npv,null);
    assert.equal(JSON.stringify(i),before);
    migrations++;
  }
}
console.log('CRITERION_ENGINE_MATCHES='+checks+' MIGRATION_FIXTURES='+migrations+' PASS');
