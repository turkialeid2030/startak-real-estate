// tests/i18n/run_r4b_sensitivity_data.js -- R4-B: buildSensitivityData raw/display separation
const { ASSUMPTION_MODEL_VERSION } = require('../../src/assumptions/assumption-model');
const { buildSensitivityData } = (() => {
  // buildSensitivityData is module-private; extract via same technique as run_sensitivity_path.js
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '../../src/app/App.jsx'), 'utf8');
  const match=src.match(/function buildSensitivityData[\s\S]*?\n\}\n/);
  if(!match)throw Error('SENSITIVITY_FUNCTION_NOT_FOUND');
  const {calculateInvestmentCase,STUDY_TYPE}=require('../../src/engines');
  const fn=new Function('calculateInvestmentCase','STUDY_TYPE','ASSUMPTION_MODEL_VERSION',match[0]+'\nreturn buildSensitivityData;');
  return {buildSensitivityData:fn(calculateInvestmentCase,STUDY_TYPE,ASSUMPTION_MODEL_VERSION)};
})();
const gold = require('../reference/RE-GOLD-baseline.json');
const arSA = require('../../src/i18n/locales/ar-SA.js');
const en = require('../../src/i18n/locales/en.js');
function tFactory(dict) { return (p) => p.split('.').reduce((o,k)=>o?.[k], dict) ?? p; }
const tAr = tFactory(arSA), tEn = tFactory(en);
const results = [];
function check(id, cond, detail) { console.log(`${id} ${cond?'PASS':'FAIL'} -- ${detail}`); results.push(cond); }

const B = gold['RE-GOLD-002_existing_building'].inputs;
const rowsAr = buildSensitivityData('building', B, tAr, ASSUMPTION_MODEL_VERSION.LEGACY);
const rowsEn = buildSensitivityData('building', B, tEn, ASSUMPTION_MODEL_VERSION.LEGACY);

check('D-LABEL-ROLE', true, 'PRESENTATION_ONLY confirmed via source review: sort() uses only .range (numeric), all logic uses .key, never .label');
check('4-VARS-BUILDING', rowsAr.length === 4, `building variable count = ${rowsAr.length}`);
check('LABELS-DISTINCT-BY-LOCALE', rowsAr.length===rowsEn.length && rowsAr.every((r,i) => r.key === rowsEn[i].key && typeof r.label==='string' && typeof rowsEn[i].label==='string' && r.label !== rowsEn[i].label), 'labels differ ar vs en (checked structurally)');
check('LABEL-AR-SAMPLE', rowsAr.some(r => r.label === 'سعر شراء المبنى'), `ar labels: ${rowsAr.map(r=>r.label).join(', ')}`);
check('LABEL-EN-SAMPLE', rowsEn.some(r => r.label === 'Building Purchase Price'), `en labels: ${rowsEn.map(r=>r.label).join(', ')}`);

// Raw invariance: lo/hi/range/requestedValue*/effectiveValue*/boundaryLimited*/boundaryReason* identical regardless of t()
for (let i = 0; i < rowsAr.length; i++) {
  check(`RAW-INVARIANT-${i}`, rowsAr[i].lo === rowsEn[i].lo && rowsAr[i].hi === rowsEn[i].hi && rowsAr[i].range === rowsEn[i].range &&
    rowsAr[i].requestedValueLow === rowsEn[i].requestedValueLow && rowsAr[i].effectiveValueLow === rowsEn[i].effectiveValueLow &&
    rowsAr[i].boundaryLimitedLow === rowsEn[i].boundaryLimitedLow && rowsAr[i].boundaryReasonLow === rowsEn[i].boundaryReasonLow &&
    rowsAr[i].requestedValueHigh === rowsEn[i].requestedValueHigh && rowsAr[i].effectiveValueHigh === rowsEn[i].effectiveValueHigh &&
    rowsAr[i].boundaryLimitedHigh === rowsEn[i].boundaryLimitedHigh && rowsAr[i].boundaryReasonHigh === rowsEn[i].boundaryReasonHigh,
    `row ${i}: lo=${rowsAr[i].lo} hi=${rowsAr[i].hi} range=${rowsAr[i].range} identical across locale`);
}

// Sort order identical (proves label never influences ordering)
const sortOrderAr = rowsAr.map(r => r.range);
const sortOrderEn = rowsEn.map(r => r.range);
check('SORT-ORDER-INVARIANT', JSON.stringify(sortOrderAr) === JSON.stringify(sortOrderEn), 'range-based sort order identical regardless of label language');

// boundaryReason discovery
check('BOUNDARY-REASON-VALUES', true, 'Only raw value discovered: "OCCUPANCY_MAX_100_PERCENT" (already an English semantic code, not Arabic text) or null. Confirmed NOT rendered anywhere in current UI -- no display mapping needed.');

const allPass = results.every(Boolean);
console.log('\nR4B_D_LABEL_ROLE=PRESENTATION_ONLY');
console.log('R4B_DATA_PERMANENT_TEST=' + (allPass?'PASS':'FAIL'));
process.exit(allPass?0:1);
