'use strict';

const assert = require('assert');
const crypto = require('crypto');
const {
  RATE_INPUT_TYPE,
  createProfessionalRateInput,
} = require('../../src/valuation/professional-method-input-provenance');
const {
  PROFESSIONAL_NOI_MODEL_VERSION,
  PROFESSIONAL_NOI_RESULT_STATUS,
} = require('../../src/engines/valuation/professional-income-noi');
const {
  DIRECT_CAP_NOI_BASIS,
  DIRECT_CAP_INPUT_STATUS,
  verifyProfessionalNoiResultIntegrity,
  professionalNoiResultCore,
  buildDirectCapitalizationInputPacket,
  verifyDirectCapitalizationInputIntegrity,
} = require('../../src/valuation/direct-capitalization-input');
const {
  DIRECT_CAPITALIZATION_RESULT_STATUS,
  calculateDirectCapitalizationIndication,
} = require('../../src/engines/valuation/direct-capitalization');

let checks = 0;
function check(v, m) { assert.ok(v, m); checks += 1; }
function equal(a, e, m) { assert.strictEqual(a, e, m); checks += 1; }
function close(a, e, m) { assert.ok(Math.abs(a - e) < 1e-6, `${m}: ${a} vs ${e}`); checks += 1; }
function throws(fn, re, m) { assert.throws(fn, re, m); checks += 1; }
function stableClone(value) {
  if (Array.isArray(value)) return value.map(stableClone);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((out, key) => { out[key] = stableClone(value[key]); return out; }, {});
}
function sha256(value) { return crypto.createHash('sha256').update(JSON.stringify(stableClone(value))).digest('hex'); }

const caseId = 'CASE-12B-001';
const propertyRef = 'PROPERTY-12B-001';
const valuationDate = '2026-09-01T00:00:00.000Z';
const inputPreparedAt = '2026-09-02T12:00:00.000Z';

function makeNoiResult(stabilizedNoiSar = 800000, overrides = {}) {
  const periodResults = [{
    periodId: 'STABILIZED', periodIndex: 1, label: 'Stabilized', startDate: valuationDate,
    endDate: '2027-09-01T00:00:00.000Z', isStabilized: true,
    potentialGrossIncomeSar: 1000000, vacancyCollectionLossSar: 50000, effectiveGrossIncomeSar: 950000,
    operatingExpensesBeforeReserveSar: 950000-stabilizedNoiSar, replacementReserveSar: 20000,
    noiBeforeReplacementReserveSar: stabilizedNoiSar, noiAfterReplacementReserveSar: stabilizedNoiSar - 20000,
    selectedNoiConvention: 'BEFORE_REPLACEMENT_RESERVE', selectedNoiSar: stabilizedNoiSar,
    incomeTrace:[{lineId:'INCOME-'+'STABILIZED',type:'OTHER_PROPERTY_INCOME',amountSar:1000000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-INCOME'],incomeForecastLineHashSha256:'a'.repeat(64)}],
    vacancyCollectionLossTrace:{assumptionId:'LOSS-'+'STABILIZED',method:'AMOUNT_SAR',inputValue:50000,calculatedAmountSar:50000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-LOSS'],vacancyCollectionLossHashSha256:'b'.repeat(64)},
    operatingExpenseTrace:[{expenseId:'OPEX-'+'STABILIZED',category:'OTHER_OPERATING_EXPENSE',method:'AMOUNT_SAR',inputValue:950000-stabilizedNoiSar,calculatedAmountSar:950000-stabilizedNoiSar,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-OPEX'],operatingExpenseLineHashSha256:'c'.repeat(64)},{expenseId:'RESERVE-'+'STABILIZED',category:'REPLACEMENT_RESERVE',method:'AMOUNT_SAR',inputValue:20000,calculatedAmountSar:20000,source:'PROFESSIONAL_JUDGMENT',evidenceRefs:['SYNTHETIC-RESERVE'],operatingExpenseLineHashSha256:'d'.repeat(64)}],
    reviewFlags:[...(stabilizedNoiSar<=0?['NON_POSITIVE_NOI_REVIEW_REQUIRED']:[]),...(stabilizedNoiSar<0?['OPERATING_EXPENSES_EXCEED_EGI_REVIEW_REQUIRED']:[])], annualizedAmounts: true,
    automaticLeaseOptionExercise: false, automaticMarketRentApplied: false,
  }];
  const core = {
    schemaVersion: 1,
    modelVersion: PROFESSIONAL_NOI_MODEL_VERSION,
    caseId,
    propertyRef,
    valuationDate,
    inputPacketHashSha256: 'a'.repeat(64),
    incomeEvidencePacketHashSha256: 'b'.repeat(64),
    noiConvention: 'BEFORE_REPLACEMENT_RESERVE',
    baselineAnnualContractRentSar: 900000,
    baselineOccupiedAreaSqm: 1000,
    baselineActiveLeaseCount: 3,
    periodResults,
    firstForecastPeriodNoiSar: stabilizedNoiSar,
    stabilizedPeriodIndex: 1,
    stabilizedNoiSar,
    ...overrides,
  };
  return {
    ...core,
    calculationHashSha256: sha256(core),
    status: PROFESSIONAL_NOI_RESULT_STATUS.PROFESSIONAL_NOI_READY,
    canonicalCalculationEngine: true,
    finalValuationConclusionEstablished: false,
    certifiedValuationEstablished: false,
    transactionAuthorized: false,
  };
}

function makeRate({ id = 'CAP-001', type = RATE_INPUT_TYPE.MARKET_CAP_RATE, value = 0.08, asOfDate = '2026-08-20T00:00:00.000Z', preparedAt = '2026-08-25T09:00:00.000Z', reviewedAt = '2026-08-26T10:00:00.000Z' } = {}) {
  return createProfessionalRateInput({
    rateId: id, caseId, propertyRef, type, value,
    source: 'VERIFIED_MARKET_ANALYSIS', sourceLabel: null,
    rationale: `Reviewed market capitalization rate ${id}`,
    evidenceRefs: [`EVID-${id}`], asOfDate,
    preparedByRef: 'VALUER-001', preparedAt,
    reviewedByRef: 'REVIEWER-001', reviewedAt,
    reviewEvidenceRef: `REVIEW-${id}`, confidence: 'HIGH',
  });
}

function build(noi, rate, maxAge = 20, preparedAt = inputPreparedAt, id = 'DIRECT-CAP-INPUT-001') {
  return buildDirectCapitalizationInputPacket({
    packetId: id, caseId, propertyRef, valuationDate,
    professionalNoiResult: noi, marketCapRateInput: rate,
    maximumRateAgeDays: maxAge, selectedNoiBasis: DIRECT_CAP_NOI_BASIS.STABILIZED_NOI,
    preparedByRef: 'VALUATION-TEAM', preparedAt, evidenceRef: `EVID-${id}`,
  });
}

const noi = makeNoiResult();
const capRate = makeRate();
check(verifyProfessionalNoiResultIntegrity(noi), 'qualified NOI result integrity');

const input = build(noi, capRate);
equal(input.status, DIRECT_CAP_INPUT_STATUS.READY_FOR_CANONICAL_DIRECT_CAPITALIZATION, 'direct capitalization input ready');
check(verifyDirectCapitalizationInputIntegrity(input), 'direct capitalization packet integrity');
equal(input.selectedNoiBasis, DIRECT_CAP_NOI_BASIS.STABILIZED_NOI, 'stabilized NOI basis explicit');
close(input.selectedNoiSar, 800000, 'selected stabilized NOI retained');
close(input.marketCapRate, 0.08, 'market cap rate retained');
equal(input.marketCapRateProvenance.ageDays, 12, 'rate age calculated explicitly');
equal(input.automaticMethodSelection, false, 'method not selected automatically');
equal(input.automaticRateDerivation, false, 'rate not derived automatically');
equal(input.capitalizationPerformed, false, 'input packet performs no arithmetic');

const result = calculateDirectCapitalizationIndication(input);
equal(result.status, DIRECT_CAPITALIZATION_RESULT_STATUS.DIRECT_CAPITALIZATION_VALUE_INDICATION_READY, 'direct capitalization indication ready');
close(result.valueIndicationSar, 10000000, 'NOI / cap rate = 10m');
equal(result.indicationType, 'DIRECT_CAPITALIZATION_VALUE_INDICATION', 'method indication type explicit');
equal(result.canonicalCalculationEngine, true, 'canonical engine only');
equal(result.automaticMethodSelection, false, 'engine does not select method');
equal(result.automaticRateDerivation, false, 'engine does not derive cap rate');
equal(result.reconciliationPerformed, false, 'engine does not reconcile methods');
equal(result.finalValuationConclusionEstablished, false, 'method indication is not final valuation');
equal(result.certifiedValuationEstablished, false, 'no certified valuation');
equal(result.transactionAuthorized, false, 'no transaction authority');
check(/^[a-f0-9]{64}$/.test(result.calculationHashSha256), 'direct cap calculation hash');

const stale = build(noi, capRate, 5, inputPreparedAt, 'STALE');
equal(stale.status, DIRECT_CAP_INPUT_STATUS.HOLD_RATE_PROVENANCE, 'stale market cap rate blocked');
check(stale.blockers.some((x) => x.startsWith('MARKET_CAP_RATE_STALE:')), 'stale rate reason explicit');

const futureRate = makeRate({ id: 'FUTURE', asOfDate: '2026-09-02T00:00:00.000Z', preparedAt: '2026-09-02T09:00:00.000Z', reviewedAt: '2026-09-02T10:00:00.000Z' });
const future = build(noi, futureRate, 20, '2026-09-03T12:00:00.000Z', 'FUTURE');
equal(future.status, DIRECT_CAP_INPUT_STATUS.HOLD_RATE_PROVENANCE, 'post-valuation-date rate blocked');
check(future.blockers.includes('MARKET_CAP_RATE_AS_OF_AFTER_VALUATION_DATE'), 'future rate blocker explicit');

const wrongType = makeRate({ id: 'EXIT', type: RATE_INPUT_TYPE.EXIT_CAP_RATE });
equal(build(noi, wrongType, 20, inputPreparedAt, 'WRONG-TYPE').status, DIRECT_CAP_INPUT_STATUS.HOLD_RATE_PROVENANCE, 'exit cap cannot substitute market cap');

const tamperedRate = { ...capRate, value: 0.09 };
equal(build(noi, tamperedRate, 20, inputPreparedAt, 'TAMPER-RATE').status, DIRECT_CAP_INPUT_STATUS.HOLD_INTEGRITY, 'tampered rate fails integrity');

const tamperedNoi = { ...noi, stabilizedNoiSar: 900000 };
equal(build(tamperedNoi, capRate, 20, inputPreparedAt, 'TAMPER-NOI').status, DIRECT_CAP_INPUT_STATUS.HOLD_INTEGRITY, 'tampered NOI fails integrity');

const negativeNoi = makeNoiResult(-100000);
check(verifyProfessionalNoiResultIntegrity(negativeNoi), 'negative NOI can remain an integrity-valid Wave 12A result');
equal(build(negativeNoi, capRate, 20, inputPreparedAt, 'NEGATIVE-NOI').status, DIRECT_CAP_INPUT_STATUS.HOLD_NOI, 'direct cap requires positive stabilized NOI');

const zeroNoi = makeNoiResult(0);
equal(build(zeroNoi, capRate, 20, inputPreparedAt, 'ZERO-NOI').status, DIRECT_CAP_INPUT_STATUS.HOLD_NOI, 'zero stabilized NOI blocked for direct cap');

const tamperedPacket = { ...input, marketCapRate: 0.5 };
equal(calculateDirectCapitalizationIndication(tamperedPacket).status, DIRECT_CAPITALIZATION_RESULT_STATUS.INVALID_INPUT_PACKET, 'tampered direct cap input rejected by canonical engine');

throws(() => buildDirectCapitalizationInputPacket({ packetId: 'BAD-BASIS', caseId, propertyRef, valuationDate, professionalNoiResult: noi, marketCapRateInput: capRate, maximumRateAgeDays: 20, selectedNoiBasis: 'TRAILING_NOI', preparedByRef: 'X', preparedAt: inputPreparedAt, evidenceRef: 'X' }), /selectedNoiBasis is invalid/, 'unsupported NOI basis rejected');
throws(() => buildDirectCapitalizationInputPacket({ packetId: 'NO-FRESHNESS', caseId, propertyRef, valuationDate, professionalNoiResult: noi, marketCapRateInput: capRate, selectedNoiBasis: DIRECT_CAP_NOI_BASIS.STABILIZED_NOI, preparedByRef: 'X', preparedAt: inputPreparedAt, evidenceRef: 'X' }), /maximumRateAgeDays/, 'explicit freshness policy required');

const p=noi.periodResults[0];
for(const patch of [
 {stabilizedNoiSar:900000},{firstForecastPeriodNoiSar:900000},{stabilizedPeriodIndex:2},
 {periodResults:[{...p,effectiveGrossIncomeSar:1}]},{periodResults:[{...p,vacancyCollectionLossSar:1100000}]},
 {periodResults:[{...p,operatingExpensesBeforeReserveSar:-1}]},{periodResults:[{...p,noiAfterReplacementReserveSar:1}]},
 {periodResults:[{...p,selectedNoiSar:1}]},{periodResults:[{...p,isStabilized:false}]},{periodResults:[{...p,periodIndex:2}]},
 {periodResults:[{...p,endDate:p.startDate}]},{periodResults:[{...p,automaticMarketRentApplied:true}]},{transactionAuthorized:true}
]){
 const changed={...noi,...patch};changed.calculationHashSha256=sha256(professionalNoiResultCore(changed));
 equal(verifyProfessionalNoiResultIntegrity(changed),false,'V632 rehashed NOI contradiction rejected');
 equal(build(changed,capRate).status,DIRECT_CAP_INPUT_STATUS.HOLD_INTEGRITY,'V632 direct capitalization handoff blocked');
}
for(const patch of [{transactionAuthorized:true},{automaticRateDerivation:true},{selectedNoiBasis:'TRAILING_NOI'},{marketCapRateProvenance:{...input.marketCapRateProvenance,ageDays:0}},{marketCapRateProvenance:{...input.marketCapRateProvenance,maximumAgeDays:1}}]){
 const changed={...input,...patch},core={...changed};
 for(const k of ['directCapitalizationInputHashSha256','status','blockers','readyForCanonicalDirectCapitalization','automaticMethodSelection','automaticRateDerivation','capitalizationPerformed','reconciliationPerformed','valuationConclusionProduced','certifiedValuationEstablished','transactionAuthorized','semantics'])delete core[k];
 changed.directCapitalizationInputHashSha256=sha256(core);
 equal(verifyDirectCapitalizationInputIntegrity(changed),false,'V632 rehashed capitalization contradiction rejected');
 equal(calculateDirectCapitalizationIndication(changed).status,DIRECT_CAPITALIZATION_RESULT_STATUS.INVALID_INPUT_PACKET,'V632 capitalization engine fails closed');
}
equal(verifyProfessionalNoiResultIntegrity(JSON.parse(JSON.stringify(noi))),true,'V632 NOI roundtrip');
equal(calculateDirectCapitalizationIndication(JSON.parse(JSON.stringify(input))).calculationHashSha256,result.calculationHashSha256,'V632 capitalization roundtrip');
// V6.52 arithmetic replay does not treat a successful digest as source authentication.
const {evaluateCanonicalMethodReplay}=require('../../src/valuation-reconciliation/canonical-method-replay');
const replayInput={caseId,propertyRef,valuationDate,asOf:'2026-09-03T00:00:00Z',methodIndications:[{id:'D',sourceResult:result}],methodInputPacketsByIndicationId:{D:input}};
const replay=evaluateCanonicalMethodReplay(replayInput);
equal(replay.status,'READY_FOR_ARITHMETIC_REPLAY_REVIEW','C3 canonical arithmetic replay');
equal(replay.traces[0].valueSar,10000000,'C3 canonical replay value');
equal(replay.sourceAuthenticityIndependentlyVerified,false,'C3 source authentication not established');
equal(evaluateCanonicalMethodReplay({...replayInput,methodIndications:[{id:'D',sourceResult:{...result,valueIndicationSar:999}}]}).status,'HOLD_METHOD_REPLAY','C3 reject changed result');
equal(evaluateCanonicalMethodReplay({...replayInput,methodInputPacketsByIndicationId:{D:tamperedPacket}}).status,'HOLD_METHOD_REPLAY','C3 reject changed input');
equal(evaluateCanonicalMethodReplay({...replayInput,asOf:valuationDate}).status,'HOLD_METHOD_REPLAY','C3 reject future prepared packet');
console.log('W06_V632_NOI_AND_CAPITALIZATION=PASS negative_cases=18 positive_roundtrips=2');
console.log(`WAVE_12B_DIRECT_CAPITALIZATION=PASS checks=${checks}`);


for(const date of ['2026-09-01T00:00:00','2026-02-30','2026-09-01T00:00:00.0001Z']){
 const changed={...noi,periodResults:noi.periodResults.map((p,i)=>i===0?{...p,startDate:date}:p)};
 changed.calculationHashSha256=sha256(professionalNoiResultCore(changed));
 equal(verifyProfessionalNoiResultIntegrity(changed),false,'invalid rehashed NOI date');
}
for(const patch of [
 {valuationDate:'2026-09-01T00:00:00'},
 {marketCapRateProvenance:{...input.marketCapRateProvenance,evidenceRefs:[]}},
 {marketCapRateProvenance:{...input.marketCapRateProvenance,reviewedByRef:''}},
 {selectedNoiSar:-1},
]){
 const changed={...input,...patch},core={...changed};
 for(const k of ['directCapitalizationInputHashSha256','status','blockers','readyForCanonicalDirectCapitalization','automaticMethodSelection','automaticRateDerivation','capitalizationPerformed','reconciliationPerformed','valuationConclusionProduced','certifiedValuationEstablished','transactionAuthorized','semantics'])delete core[k];
 changed.directCapitalizationInputHashSha256=sha256(core);
 equal(verifyDirectCapitalizationInputIntegrity(changed),false,'invalid rehashed cap packet');
}
let capReads=0;
const unsafeCap=Object.defineProperty({...input},'directCapitalizationInputHashSha256',{enumerable:true,get(){capReads++;return input.directCapitalizationInputHashSha256;}});
equal(verifyDirectCapitalizationInputIntegrity(unsafeCap),false,'accessor denied');
equal(capReads,0,'accessor not read');
equal(verifyDirectCapitalizationInputIntegrity(JSON.parse(JSON.stringify(input))),true,'valid JSON roundtrip');
console.log('W12B_STRICT_CAPITALIZATION_BOUNDARY=PASS negative=8 positive=1');
