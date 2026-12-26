'use strict';

const { isPlainJson } = require('../validation/plain-json-boundary');

const PDPL_ENGINEERING_STATUS = Object.freeze({
  ENGINEERING_CONTROLS_PRESENT: 'ENGINEERING_CONTROLS_PRESENT',
  HOLD_MISSING_ENGINEERING_CONTROLS: 'HOLD_MISSING_ENGINEERING_CONTROLS',
  HOLD_CROSS_BORDER_REVIEW: 'HOLD_CROSS_BORDER_REVIEW',
});

const REQUIRED_CONTROL_KEYS = Object.freeze([
  'tenantIsolation',
  'leastPrivilege',
  'retentionPolicyDefined',
  'deletionSupported',
  'sensitiveDataRedaction',
  'auditLogging',
  'encryptionAtRest',
  'encryptionInTransit',
  'controllerProcessorRoleRecorded',
  'purposeBound',
  'dataMinimized',
]);

const INPUT_KEYS = Object.freeze(['controls', 'evidenceRefs', 'crossBorderTransfer', 'crossBorderReviewEvidenceRef']);
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function inputSnapshot(input) {
  if (!isRecord(input) || !isPlainJson(input) || Object.keys(input).some(key => !INPUT_KEYS.includes(key))) return null;
  const own = Object.assign(Object.create(null), input);
  const controls = Object.hasOwn(own, 'controls') ? own.controls : {};
  const evidenceRefs = Object.hasOwn(own, 'evidenceRefs') ? own.evidenceRefs : {};
  if (!isRecord(controls) || !isRecord(evidenceRefs)) return null;
  if (Object.entries(controls).some(([key, value]) => !REQUIRED_CONTROL_KEYS.includes(key) || typeof value !== 'boolean')) return null;
  if (Object.entries(evidenceRefs).some(([key, value]) => !REQUIRED_CONTROL_KEYS.includes(key) || typeof value !== 'string')) return null;
  const crossBorderTransfer = Object.hasOwn(own, 'crossBorderTransfer') ? own.crossBorderTransfer : false;
  const crossBorderReviewEvidenceRef = Object.hasOwn(own, 'crossBorderReviewEvidenceRef') ? own.crossBorderReviewEvidenceRef : null;
  if (typeof crossBorderTransfer !== 'boolean' || (crossBorderReviewEvidenceRef !== null && typeof crossBorderReviewEvidenceRef !== 'string')) return null;
  return { controls: Object.assign(Object.create(null), controls), evidenceRefs: Object.assign(Object.create(null), evidenceRefs), crossBorderTransfer, crossBorderReviewEvidenceRef };
}

function evaluatePdplEngineeringControls(input = {}) {
  const snapshot = inputSnapshot(input);
  // A malformed caller packet is never evidence. Do not echo rejected fields
  // or read inherited values/accessors to manufacture engineering readiness.
  const { controls, evidenceRefs, crossBorderTransfer, crossBorderReviewEvidenceRef } = snapshot || {
    controls: Object.create(null), evidenceRefs: Object.create(null), crossBorderTransfer: false, crossBorderReviewEvidenceRef: null,
  };
  const missingControls = REQUIRED_CONTROL_KEYS.filter((key) => controls[key] !== true);
  const missingEvidence = REQUIRED_CONTROL_KEYS.filter((key) => typeof evidenceRefs[key] !== 'string' || evidenceRefs[key].trim() === '');

  const base = {
    schemaVersion: 1,
    framework: 'SAUDI_PDPL_ENGINEERING_BOUNDARY',
    requiredControls: REQUIRED_CONTROL_KEYS,
    controls: Object.freeze({ ...controls }),
    evidenceRefs: Object.freeze({ ...evidenceRefs }),
    crossBorderTransfer: Boolean(crossBorderTransfer),
    legalComplianceEstablished: false,
    legalApprovalEstablished: false,
    humanLegalReviewRequired: true,
    transactionAuthorized: false,
  };

  if (missingControls.length || missingEvidence.length) {
    return Object.freeze({
      ...base,
      status: PDPL_ENGINEERING_STATUS.HOLD_MISSING_ENGINEERING_CONTROLS,
      missingControls: Object.freeze(missingControls),
      missingEvidence: Object.freeze(missingEvidence),
      reasons: Object.freeze([snapshot ? 'PDPL_ENGINEERING_EVIDENCE_INCOMPLETE' : 'PDPL_ENGINEERING_INPUT_INVALID']),
      readyForEngineeringReleaseGate: false,
    });
  }

  if (crossBorderTransfer && (typeof crossBorderReviewEvidenceRef !== 'string' || crossBorderReviewEvidenceRef.trim() === '')) {
    return Object.freeze({
      ...base,
      status: PDPL_ENGINEERING_STATUS.HOLD_CROSS_BORDER_REVIEW,
      missingControls: Object.freeze([]),
      missingEvidence: Object.freeze(['crossBorderReviewEvidenceRef']),
      reasons: Object.freeze(['CROSS_BORDER_TRANSFER_REQUIRES_REVIEW_EVIDENCE']),
      readyForEngineeringReleaseGate: false,
    });
  }

  return Object.freeze({
    ...base,
    status: PDPL_ENGINEERING_STATUS.ENGINEERING_CONTROLS_PRESENT,
    missingControls: Object.freeze([]),
    missingEvidence: Object.freeze([]),
    crossBorderReviewEvidenceRef: crossBorderTransfer ? crossBorderReviewEvidenceRef.trim() : null,
    reasons: Object.freeze([]),
    readyForEngineeringReleaseGate: true,
    semantics: 'PASS means the enumerated engineering controls and evidence references are present. It does not establish Saudi PDPL legal compliance, controller/processor legal classification, or cross-border transfer lawfulness.',
  });
}

module.exports = {
  PDPL_ENGINEERING_STATUS,
  REQUIRED_CONTROL_KEYS,
  evaluatePdplEngineeringControls,
};
