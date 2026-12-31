'use strict';

const assert = require('assert');
const {
  VALUATION_METHOD,
  VALUATION_CASE_SCHEMA_VERSION,
} = require('../../src/valuation-intelligence');
const {
  emptyValuationCaseDraft,
  draftFromValuationCase,
  buildValuationCaseFromDraft,
  ValuationCaseDraftError,
} = require('../../src/app/valuation-case-draft');

function completeDraft() {
  const draft = emptyValuationCaseDraft();
  draft.projectId = 'PROJECT-DRAFT-001';
  draft.classification.assetClass = 'OFFICE';
  draft.classification.lifecycleStage = 'STABILIZED';
  draft.classification.investmentStrategy = 'CORE_INCOME';
  draft.classification.incomeModel = 'LEASE_INCOME';
  draft.incomePolicy.expenseTreatment = 'MARKET_ESTIMATE';
  draft.incomePolicy.basis = 'MARKET_VALUE';
  draft.incomePolicy.currency = 'SAR';
  draft.incomePolicy.valuationDate = '2026-09-05';
  return draft;
}

(function testEmptyDraftContainsNoEconomicDefaults() {
  const draft = emptyValuationCaseDraft();
  assert.strictEqual(draft.projectId, '');
  assert.strictEqual(draft.classification.assetClass, '');
  assert.strictEqual(draft.classification.lifecycleStage, '');
  assert.strictEqual(draft.classification.investmentStrategy, '');
  assert.strictEqual(draft.classification.incomeModel, '');
  assert.strictEqual(draft.incomePolicy.expenseTreatment, '');
  assert.strictEqual(draft.incomePolicy.basis, '');
  assert.strictEqual(draft.incomePolicy.currency, '');
  assert.strictEqual(draft.evidencePolicy.enabled, false);
  assert.strictEqual(draft.singleMethodPolicy.enabled, false);
  assert.deepStrictEqual(draft.preservedAdvanced, {});
})();

(function testIncompleteDraftFailsClosedAtFirstMissingExplicitField() {
  assert.throws(
    () => buildValuationCaseFromDraft(emptyValuationCaseDraft()),
    (error) => error instanceof ValuationCaseDraftError && error.reasonCode === 'REQUIRED_FIELD' && error.field === 'projectId',
  );
})();

(function testCompleteCoreDraftBuildsWithoutAddingOptionalPolicies() {
  const valuationCase = buildValuationCaseFromDraft(completeDraft());
  assert.strictEqual(valuationCase.schemaVersion, VALUATION_CASE_SCHEMA_VERSION);
  assert.strictEqual(valuationCase.projectId, 'PROJECT-DRAFT-001');
  assert.strictEqual(valuationCase.classification.assetClass, 'OFFICE');
  assert.strictEqual(valuationCase.incomePolicy.expenseTreatment, 'MARKET_ESTIMATE');
  assert.strictEqual(valuationCase.incomePolicy.basis, 'MARKET_VALUE');
  assert.strictEqual(Object.prototype.hasOwnProperty.call(valuationCase, 'evidencePolicy'), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(valuationCase, 'singleMethodPolicy'), false);
})();

(function testEvidencePolicyIsOnlyAddedWhenExplicitlyEnabledAndComplete() {
  const draft = completeDraft();
  draft.evidencePolicy.enabled = true;
  draft.evidencePolicy.minEvidenceCount = '3';
  draft.evidencePolicy.maxAssumptionBurdenRatio = '1';
  draft.evidencePolicy.maxLowGradeRatio = '1';
  const valuationCase = buildValuationCaseFromDraft(draft);
  assert.deepStrictEqual(valuationCase.evidencePolicy, {
    minEvidenceCount: 3,
    maxAssumptionBurdenRatio: 1,
    maxLowGradeRatio: 1,
  });

  const incomplete = completeDraft();
  incomplete.evidencePolicy.enabled = true;
  assert.throws(
    () => buildValuationCaseFromDraft(incomplete),
    (error) => error instanceof ValuationCaseDraftError && error.field === 'evidencePolicy.minEvidenceCount',
  );
})();

(function testSingleMethodAcceptanceRequiresExplicitMethodAndJustification() {
  const draft = completeDraft();
  draft.singleMethodPolicy.enabled = true;
  draft.singleMethodPolicy.allowedMethod = VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION;
  draft.singleMethodPolicy.justification = 'Professional review accepted one qualified method for this case.';
  const valuationCase = buildValuationCaseFromDraft(draft);
  assert.deepStrictEqual(valuationCase.singleMethodPolicy, {
    allowedMethod: VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,
    justification: 'Professional review accepted one qualified method for this case.',
  });

  const missingJustification = completeDraft();
  missingJustification.singleMethodPolicy.enabled = true;
  missingJustification.singleMethodPolicy.allowedMethod = VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION;
  assert.throws(
    () => buildValuationCaseFromDraft(missingJustification),
    (error) => error instanceof ValuationCaseDraftError && error.field === 'singleMethodPolicy.justification',
  );
})();

(function testDraftRoundTripPreservesExplicitPoliciesAndAdvancedInputs() {
  const source = {
    schemaVersion: VALUATION_CASE_SCHEMA_VERSION,
    projectId: 'PROJECT-DRAFT-ROUNDTRIP',
    classification: {
      assetClass: 'RETAIL',
      lifecycleStage: 'EXISTING_OPERATING',
      investmentStrategy: 'ACQUIRE_HOLD',
      incomeModel: 'LEASE_INCOME',
    },
    incomePolicy: {
      expenseTreatment: 'ACTUAL_LANDLORD_OPEX',
      basis: 'INVESTMENT_VALUE',
      currency: 'SAR',
      valuationDate: null,
    },
    evidencePolicy: {
      minEvidenceCount: 3,
      maxAssumptionBurdenRatio: 0.5,
      maxLowGradeRatio: 0.25,
    },
    singleMethodPolicy: {
      allowedMethod: VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,
      justification: 'Documented single-method policy.',
    },
    marketComparableInput: {
      subjectArea: 1200,
      basis: 'MARKET_VALUE',
      currency: 'SAR',
      weightingPolicy: 'EQUAL',
      comparables: [{ comparableId: 'ADV-1', unitValue: 10000 }],
    },
    costPolicy: {
      depreciationRate: 0.1,
      indirectCosts: [{ label: 'Professional fees', amount: 100000 }],
      basis: 'MARKET_VALUE',
      currency: 'SAR',
    },
    evidence: {
      capRate: { grade: 'E_MARKET_OBSERVATION', status: 'OBSERVED', sourceType: 'TEST', sourceRef: 'CAP-R1' },
    },
    criticalEvidenceRequirements: {
      INCOME_DIRECT_CAPITALIZATION: [{ field: 'capitalizationRate', minGrade: 'E_MARKET_OBSERVATION' }],
    },
    reconciliationPolicy: {
      methodWeights: { MARKET_COMPARABLE: 0.5, INCOME_DIRECT_CAPITALIZATION: 0.5 },
      dispersionThreshold: 0.2,
    },
  };

  const rebuilt = buildValuationCaseFromDraft(draftFromValuationCase(source));
  assert.deepStrictEqual(rebuilt, source);
})();

(function testDisablingEditablePolicyRemovesOnlyThatPolicyAndPreservesAdvancedFields() {
  const source = {
    schemaVersion: VALUATION_CASE_SCHEMA_VERSION,
    projectId: 'PROJECT-DRAFT-PRESERVE',
    classification: {
      assetClass: 'OFFICE',
      lifecycleStage: 'STABILIZED',
      investmentStrategy: 'CORE_INCOME',
      incomeModel: 'LEASE_INCOME',
    },
    incomePolicy: {
      expenseTreatment: 'MARKET_ESTIMATE',
      basis: 'MARKET_VALUE',
      currency: 'SAR',
      valuationDate: null,
    },
    evidencePolicy: { minEvidenceCount: 3, maxAssumptionBurdenRatio: 1, maxLowGradeRatio: 1 },
    singleMethodPolicy: {
      allowedMethod: VALUATION_METHOD.INCOME_DIRECT_CAPITALIZATION,
      justification: 'Initial policy.',
    },
    costPolicy: { depreciationRate: 0.2, indirectCosts: [], basis: 'MARKET_VALUE', currency: 'SAR' },
  };
  const draft = draftFromValuationCase(source);
  draft.singleMethodPolicy.enabled = false;
  const rebuilt = buildValuationCaseFromDraft(draft);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(rebuilt, 'singleMethodPolicy'), false);
  assert.deepStrictEqual(rebuilt.costPolicy, source.costPolicy);
  assert.deepStrictEqual(rebuilt.evidencePolicy, source.evidencePolicy);
})();

(function testInvalidPolicyRatiosDoNotGetClampedSilently() {
  const draft = completeDraft();
  draft.evidencePolicy.enabled = true;
  draft.evidencePolicy.minEvidenceCount = '3';
  draft.evidencePolicy.maxAssumptionBurdenRatio = '1.2';
  draft.evidencePolicy.maxLowGradeRatio = '1';
  assert.throws(
    () => buildValuationCaseFromDraft(draft),
    (error) => error instanceof ValuationCaseDraftError && error.reasonCode === 'OUT_OF_RANGE',
  );
})();

console.log('VALUATION_CASE_DRAFT_V1=PASS');


(function jurisdictionSurvivesEditorDraftAndRebase(){
 const {updateValuationEditorDraft,copyValuationEditorDraft,rebaseValuationEditorDraft}=require('../../src/app/valuation-editor-draft');
 const {advancedDraftFromValuationCase}=require('../../src/app/valuation-advanced-draft');
 const source=buildValuationCaseFromDraft(completeDraft());
 source.classification.jurisdiction={country:'SA',city:'Riyadh',region:'Riyadh'};
 const draft=draftFromValuationCase(source);
 assert.equal(Object.hasOwn(draft.classification,'jurisdiction'),false);
 assert.deepStrictEqual(draft.preservedAdvanced.classificationJurisdiction,source.classification.jurisdiction);
 const stored=updateValuationEditorDraft(null,'base',draft);
 const restored=copyValuationEditorDraft(JSON.parse(JSON.stringify(stored)));
 assert.deepStrictEqual(buildValuationCaseFromDraft(restored.base),source);
 const combined=updateValuationEditorDraft(stored,'advanced',advancedDraftFromValuationCase(null));
 const changed={...source,classification:{...source.classification,jurisdiction:{country:'SA',city:'Jeddah'}}};
 const rebased=rebaseValuationEditorDraft(combined,'advanced',changed);
 assert.deepStrictEqual(buildValuationCaseFromDraft(rebased.base).classification.jurisdiction,changed.classification.jurisdiction);
 for(const date of ['2026-02-30','2026-09-05T00:00:00','2026-09-05T00:00:00.0001Z']){
   const x=completeDraft();x.incomePolicy.valuationDate=date;
   assert.throws(()=>buildValuationCaseFromDraft(x),err=>err.reasonCode==='INVALID_DATE');
 }
 const x=completeDraft();x.preservedAdvanced.classificationJurisdiction='Riyadh';
 assert.throws(()=>buildValuationCaseFromDraft(x),err=>err.reasonCode==='INVALID_DRAFT');
 let reads=0;
 const unsafe=Object.defineProperty({...stored},'base',{enumerable:true,get(){reads++;return draft;}});
 assert.throws(()=>copyValuationEditorDraft(unsafe),/INVALID_VALUATION_EDITOR_DRAFT/);
 assert.equal(reads,0);
 const nullScope={...source,classification:{...source.classification,jurisdiction:null}};
 assert.deepStrictEqual(buildValuationCaseFromDraft(draftFromValuationCase(nullScope)),nullScope);
 console.log('VALUATION_DRAFT_JURISDICTION_AND_JSON_BOUNDARY=PASS positive=3 negative=5');
})();
