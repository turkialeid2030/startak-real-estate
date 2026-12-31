'use strict';

const assert = require('assert');
const {
  TRUTH_STATUS,
  VERIFICATION_STATUS,
} = require('../../src/document-intelligence/contracts');
const {
  EVIDENCE_SOURCE_ROLE,
  EVIDENCE_SENSITIVITY_CLASS,
  EXTRACTOR_TYPE,
  PROFESSIONAL_REVIEW_OUTCOME,
  createProfessionalEvidenceChainRecord,
  recordProfessionalEvidenceReview,
  validateProfessionalEvidenceChainIntegrity,
} = require('../../src/document-intelligence/professional-evidence-chain');
const {
  TITLE_SURVEY_VERIFICATION_STATUS,
  PROPERTY_EVIDENCE_CLASS,
  verifyGovernedTitleSurveyPropertyEvidence,
} = require('../../src/property/governed-title-survey-verification');

const CASE_ID = 'CASE-C8-001';
const PROPERTY_REF = 'PROPERTY-C8-001';
const AS_OF = '2026-09-30T12:00:00Z';
const DEFAULT_VERIFIED_AT = '2026-09-25T12:00:00Z';

const KEY = Object.freeze({
  OWNER: 'property.owner_identity',
  PARCEL: 'property.parcel_id',
  PLOT: 'property.plot_number',
  PLAN: 'property.plan_number',
  AREA: 'property.land_area',
  ENCUMBRANCE: 'property.encumbrance_status',
});

function policy(overrides = {}) {
  const base = {
    policyId: 'C8-SYNTHETIC-POLICY',
    version: '1.0.0',
    requiredSourceRoles: [
      EVIDENCE_SOURCE_ROLE.TITLE_DEED,
      EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY,
      EVIDENCE_SOURCE_ROLE.SURVEY,
    ],
    requiredKeys: [KEY.OWNER, KEY.PARCEL, KEY.PLOT, KEY.PLAN, KEY.AREA],
    keyClassByKey: {
      [KEY.OWNER]: PROPERTY_EVIDENCE_CLASS.OWNER,
      [KEY.PARCEL]: PROPERTY_EVIDENCE_CLASS.PARCEL,
      [KEY.PLOT]: PROPERTY_EVIDENCE_CLASS.PLOT,
      [KEY.PLAN]: PROPERTY_EVIDENCE_CLASS.PLAN,
      [KEY.AREA]: PROPERTY_EVIDENCE_CLASS.LAND_AREA,
      [KEY.ENCUMBRANCE]: PROPERTY_EVIDENCE_CLASS.ENCUMBRANCE,
    },
    maxAgeDaysBySourceRole: {
      [EVIDENCE_SOURCE_ROLE.TITLE_DEED]: 60,
      [EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY]: 30,
      [EVIDENCE_SOURCE_ROLE.SURVEY]: 60,
    },
    minimumIndependentSourcesByKey: {
      [KEY.OWNER]: 2,
      [KEY.PARCEL]: 2,
      [KEY.PLOT]: 2,
      [KEY.PLAN]: 2,
      [KEY.AREA]: 2,
    },
    numericToleranceByKey: {
      [KEY.AREA]: { absolute: 2 },
    },
    blockingFindingValuesByKey: {
      [KEY.ENCUMBRANCE]: ['ACTIVE'],
    },
  };
  return { ...base, ...overrides };
}

let hashCounter = 0;
function nextHashChar() {
  const chars = '123456789abcdef';
  const char = chars[hashCounter % chars.length];
  hashCounter += 1;
  return char;
}

function reviewedEvidence({
  id,
  key,
  value,
  sourceRole,
  unit = null,
  valueType = 'STRING',
  verifiedAt = DEFAULT_VERIFIED_AT,
  verified = true,
  caseId = CASE_ID,
}) {
  const hashChar = nextHashChar();
  const capturedAt = verifiedAt || '2026-09-25T10:00:00Z';
  const fact = {
    schemaVersion: 1,
    factId: `FACT-${id}`,
    caseId,
    documentId: `DOC-${id}`,
    documentHashSha256: hashChar.repeat(64),
    documentType: sourceRole,
    authorityClass: 'OFFICIAL_OR_PROFESSIONAL_EVIDENCE',
    authorityVerified: true,
    key,
    rawValue: String(value),
    normalizedValue: value,
    valueType,
    unit,
    sourceLocator: { kind: 'PAGE_OR_FIELD', reference: `${id}:1` },
    extraction: { method: 'STRUCTURED_CAPTURE', confidence: 0.99 },
    materiality: 'MATERIAL',
    truthStatus: verified ? TRUTH_STATUS.VERIFIED_FACT : TRUTH_STATUS.EXTRACTED_EVIDENCE,
    verification: verified
      ? { status: VERIFICATION_STATUS.VERIFIED, method: 'HUMAN_SOURCE_CHECK', verifierType: 'REVIEWER', reference: `VERIFY-${id}`, verifiedAt }
      : { status: VERIFICATION_STATUS.NOT_VERIFIED, method: null, verifierType: null, reference: null, verifiedAt: null },
    capturedAt,
  };
  let record = createProfessionalEvidenceChainRecord({
    recordId: `CHAIN-${id}`,
    fact,
    sourceRole,
    sourceReference: `SOURCE-${id}`,
    evidenceLink: `evidence://${id}`,
    extractor: { type: EXTRACTOR_TYPE.SYSTEM, name: 'STARTAK_C8_FIXTURE', version: '1.0.0' },
    capturedByRef: 'SYSTEM:C8',
    sensitivityClass: EVIDENCE_SENSITIVITY_CLASS.CRITICAL,
    createdAt: capturedAt,
  });
  record = recordProfessionalEvidenceReview({
    record,
    review: {
      reviewId: `REVIEW-${id}`,
      outcome: PROFESSIONAL_REVIEW_OUTCOME.APPROVED,
      reviewedByRef: 'USER:C8-REVIEWER',
      reviewEvidenceRef: `review://${id}`,
      reviewedAt: verifiedAt || '2026-09-25T11:00:00Z',
      acknowledgements: {
        sourceViewed: true,
        locatorChecked: true,
        semanticMappingChecked: true,
        documentHashChecked: true,
        accountabilityAccepted: true,
      },
    },
  });
  return record;
}

function buildGoodEvidence(surveyArea=1001) {
  hashCounter = 0;
  return [
    reviewedEvidence({ id: 'OWNER-DEED', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.TITLE_DEED }),
    reviewedEvidence({ id: 'OWNER-REG', key: KEY.OWNER, value: 'OWNER-001', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY }),
    reviewedEvidence({ id: 'PARCEL-DEED', key: KEY.PARCEL, value: 'PARCEL-001', sourceRole: EVIDENCE_SOURCE_ROLE.TITLE_DEED }),
    reviewedEvidence({ id: 'PARCEL-SURVEY', key: KEY.PARCEL, value: 'PARCEL-001', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }),
    reviewedEvidence({ id: 'PLOT-DEED', key: KEY.PLOT, value: 'PLOT-10', sourceRole: EVIDENCE_SOURCE_ROLE.TITLE_DEED }),
    reviewedEvidence({ id: 'PLOT-SURVEY', key: KEY.PLOT, value: 'PLOT-10', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }),
    reviewedEvidence({ id: 'PLAN-DEED', key: KEY.PLAN, value: 'PLAN-20', sourceRole: EVIDENCE_SOURCE_ROLE.TITLE_DEED }),
    reviewedEvidence({ id: 'PLAN-SURVEY', key: KEY.PLAN, value: 'PLAN-20', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }),
    reviewedEvidence({ id: 'AREA-DEED', key: KEY.AREA, value: 1000, unit: 'sqm', valueType: 'NUMBER', sourceRole: EVIDENCE_SOURCE_ROLE.TITLE_DEED }),
    reviewedEvidence({ id: 'AREA-SURVEY', key: KEY.AREA, value: surveyArea, unit: 'sqm', valueType: 'NUMBER', sourceRole: EVIDENCE_SOURCE_ROLE.SURVEY }),
    reviewedEvidence({ id: 'ENC-REG', key: KEY.ENCUMBRANCE, value: 'NONE', sourceRole: EVIDENCE_SOURCE_ROLE.REAL_ESTATE_REGISTRY }),
  ];
}

function verify(evidenceRecords, suppliedPolicy = policy()) {
  return verifyGovernedTitleSurveyPropertyEvidence({
    caseId: CASE_ID,
    propertyRef: PROPERTY_REF,
    evidenceRecords,
    policy: suppliedPolicy,
    asOf: AS_OF,
  });
}


module.exports={CASE_ID,PROPERTY_REF,AS_OF,DEFAULT_VERIFIED_AT,KEY,policy,reviewedEvidence,buildGoodEvidence,verify};
