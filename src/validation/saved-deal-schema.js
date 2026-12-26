const { validateGovernedDealDecisionSnapshot } = require('../decision-intelligence/governed-deal-decision');
const { validateGovernedHumanReview } = require('../decision-intelligence/governed-human-review');
const {validateRentalCalendar}=require('../app/rental-calendar-disclosure');
const {workspaceOrigin}=require('../app/workspace-origin');
const {validateInputProvenance}=require('../app/input-provenance');
// src/validation/saved-deal-schema.js -- SDI-001: canonical STRUCTURAL
// validation boundary for a parsed Saved Deal record, applied after
// JSON.parse succeeds but before the record is trusted (setMode/setInputs).
//
// Scope discipline (per SDI-001 mandate):
// - STRUCTURE only (shape/type of required fields) -- NOT economic-domain
//   validation. Economic rules (e.g. OBS-001's buildingPrice>0) remain
//   exclusively in numeric-safety.js's validateEngineInputs(), invoked
//   separately by calculateInvestmentCase(). This validator does not
//   duplicate that layer.
// - Non-destructive: never mutates, repairs, or deletes anything. It only
//   inspects and throws or returns.
// - The legacy {id, name, mode, inputs, savedAt} core remains valid exactly
//   as before. Optional assumptionModelVersion, assumptionRegistry,
//   valuationCase, zakatCase and standards-snapshot metadata are additive and
//   versioned; absence remains valid for historical records and never triggers
//   automatic migration.

const { hydrateResidentialIncomeOperatingCaseSnapshot } = require('../residential-income-acquisition/operating-case-snapshot');
const { validateValuationCaseExtension } = require('../valuation-intelligence/saved-deal-extension');
const { ASSUMPTION_MODEL_VERSION } = require('../assumptions/assumption-model');
const {
  SAVED_DEAL_ASSUMPTION_REGISTRY_VERSION,
  validatePersistedAssumptionRegistry,
} = require('../assumptions/saved-deal-assumption-registry');
const { validateUserEnteredZakatCase } = require('../zakat/user-entered-zakat');
const { validateValuationEditorDraft } = require('../app/valuation-editor-draft');
const { validateSavedDealStandardsMetadata, RESERVED_METADATA_KEYS } = require('../standards/saved-deal-standards-snapshot');

class SavedDealValidationError extends Error {
  constructor(reasonCode, detail) {
    super(`Saved Deal structural validation failed: ${reasonCode}`);
    this.name = 'SavedDealValidationError';
    this.reasonCode = reasonCode; // safe, internal, enumerated -- never a raw value dump
    this.detail = detail; // safe short string only, never raw record/stack
  }
}

const VALID_MODES = ['building', 'land'];

/**
 * validateSavedDealRecord(parsed)
 * Input: already-JSON.parsed value (any type -- caller does JSON.parse first).
 * Throws SavedDealValidationError on any structural defect.
 * Returns the same object, byte-for-byte, unmodified, on success.
 */
function validateSavedDealRecord(parsed) {
  // Envelope: must be a plain object, not null/array/string/number.
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new SavedDealValidationError('ENVELOPE_NOT_OBJECT', `typeof=${Array.isArray(parsed) ? 'array' : typeof parsed}`);
  }

  if (Object.hasOwn(parsed, 'governedDealDecision') && parsed.mode !== 'building') {
    throw new SavedDealValidationError('GOVERNED_DECISION_REQUIRES_BUILDING_MODE', 'mode');
  }

  // Study mode/type: must be exactly one of the two known values.
  if (typeof parsed.mode !== 'string' || !VALID_MODES.includes(parsed.mode)) {
    throw new SavedDealValidationError('INVALID_MODE', `mode=${JSON.stringify(parsed.mode)}`);
  }

  // Raw inputs payload: must be a plain object (not null/array/primitive).
  if (parsed.inputs === null || typeof parsed.inputs !== 'object' || Array.isArray(parsed.inputs)) {
    throw new SavedDealValidationError('INVALID_INPUTS_SHAPE', `typeof=${Array.isArray(parsed.inputs) ? 'array' : typeof parsed.inputs}`);
  }

  try { workspaceOrigin(parsed); } catch {
    throw new SavedDealValidationError('INVALID_WORKSPACE_ORIGIN', 'workspaceOrigin');
  }
  if (Object.hasOwn(parsed.inputs, 'workspaceOrigin')) {
    throw new SavedDealValidationError('GOVERNED_METADATA_IN_ECONOMIC_INPUTS', 'workspaceOrigin');
  }

  // Governance/provenance metadata is envelope metadata only. Nested copies
  if (Object.prototype.hasOwnProperty.call(parsed.inputs, 'marketCapNoiBasis') && !['BEFORE_RESERVE', 'AFTER_RESERVE'].includes(parsed.inputs.marketCapNoiBasis)) {
    throw new SavedDealValidationError('INVALID_MARKET_CAP_NOI_BASIS', 'marketCapNoiBasis');
  }
  // inside economic inputs are structurally invalid because they would blur
  // the economic-input and governance boundaries.
  for (const key of ['governedDealDecision', 'governedHumanReview']) {
    if (Object.hasOwn(parsed.inputs, key)) {
      throw new SavedDealValidationError('GOVERNED_METADATA_IN_ECONOMIC_INPUTS', key);
    }
  }
  const nestedStandardsKeys = RESERVED_METADATA_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(parsed.inputs, key));
  if (nestedStandardsKeys.length) {
    throw new SavedDealValidationError('STANDARDS_METADATA_IN_ECONOMIC_INPUTS', nestedStandardsKeys.join(','));
  }
  if (Object.prototype.hasOwnProperty.call(parsed.inputs, 'assumptionRegistry')
      || Object.prototype.hasOwnProperty.call(parsed.inputs, 'assumptionRegistryVersion')) {
    throw new SavedDealValidationError('ASSUMPTION_REGISTRY_IN_ECONOMIC_INPUTS', 'assumptionRegistry');
  }

  // assumptionModelVersion is envelope metadata, never an economic input.
  // Missing remains valid for historical records and means LEGACY compatibility.
  if (Object.prototype.hasOwnProperty.call(parsed, 'assumptionModelVersion')) {
    if (typeof parsed.assumptionModelVersion !== 'string'
        || !Object.values(ASSUMPTION_MODEL_VERSION).includes(parsed.assumptionModelVersion)) {
      throw new SavedDealValidationError('INVALID_ASSUMPTION_MODEL_VERSION', `version=${JSON.stringify(parsed.assumptionModelVersion)}`);
    }
  }

  // Assumption Registry is persisted as governance metadata. Persistence
  // validation checks deterministic shape/types/uniqueness only. Evidence
  // freshness and support are evaluated later and may validly produce HOLD;
  // stale historical records must remain loadable for audit and remediation.
  if (Object.prototype.hasOwnProperty.call(parsed, 'assumptionRegistry')) {
    try {
      validatePersistedAssumptionRegistry(parsed.assumptionRegistry);
    } catch (error) {
      throw new SavedDealValidationError('INVALID_ASSUMPTION_REGISTRY', error.reasonCode || error.name || 'UNKNOWN');
    }
    if (Object.prototype.hasOwnProperty.call(parsed, 'assumptionRegistryVersion')) {
      if (parsed.assumptionRegistryVersion !== SAVED_DEAL_ASSUMPTION_REGISTRY_VERSION) {
        throw new SavedDealValidationError('INVALID_ASSUMPTION_REGISTRY_VERSION', String(parsed.assumptionRegistryVersion));
      }
    }
  } else if (Object.prototype.hasOwnProperty.call(parsed, 'assumptionRegistryVersion')) {
    throw new SavedDealValidationError('ASSUMPTION_REGISTRY_VERSION_WITHOUT_REGISTRY', String(parsed.assumptionRegistryVersion));
  }

  // id/name: structurally required for list rendering and update/delete
  // targeting; must be strings if present (do not require non-empty --
  // that would be a content rule, not a structural one).
  if (parsed.id !== undefined && typeof parsed.id !== 'string') {
    throw new SavedDealValidationError('INVALID_ID_TYPE', `typeof=${typeof parsed.id}`);
  }
  if (parsed.name !== undefined && typeof parsed.name !== 'string') {
    throw new SavedDealValidationError('INVALID_NAME_TYPE', `typeof=${typeof parsed.name}`);
  }

  if(Object.prototype.hasOwnProperty.call(parsed,'rentalContext')) {try{validateRentalCalendar(parsed.rentalContext);}catch(e){throw new SavedDealValidationError('INVALID_RENTAL_CALENDAR',e.code);}}
  if (Object.prototype.hasOwnProperty.call(parsed.inputs, 'rentalContext')) throw new SavedDealValidationError('PROVENANCE_IN_ECONOMIC_INPUTS','rentalContext');
  if (Object.prototype.hasOwnProperty.call(parsed, 'inputProvenance')) {
    try { validateInputProvenance(parsed.inputProvenance); if(parsed.inputProvenance && parsed.inputProvenance.mode!==parsed.mode) throw new Error('MODE_MISMATCH'); }
    catch(error) {throw new SavedDealValidationError('INVALID_INPUT_PROVENANCE',error.code||error.message);}
  }
  if (Object.prototype.hasOwnProperty.call(parsed.inputs, 'inputProvenance')) throw new SavedDealValidationError('PROVENANCE_IN_ECONOMIC_INPUTS','inputProvenance');
  if (Object.prototype.hasOwnProperty.call(parsed, 'zakatCase')) {
    try {
      validateUserEnteredZakatCase(parsed.zakatCase);
    } catch (error) {
      throw new SavedDealValidationError('INVALID_ZAKAT_CASE', error.code || error.name || 'UNKNOWN');
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, 'operatingCase')) {
    if (parsed.mode !== 'building') {
      throw new SavedDealValidationError('OPERATING_CASE_REQUIRES_BUILDING_MODE', `mode=${parsed.mode}`);
    }
    try {
      hydrateResidentialIncomeOperatingCaseSnapshot(parsed.operatingCase);
    } catch (error) {
      throw new SavedDealValidationError('INVALID_OPERATING_CASE', error.reasonCode || error.name || 'UNKNOWN');
    }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, 'valuationEditorDraft')) {
    if (parsed.mode !== 'building') throw new SavedDealValidationError('VALUATION_DRAFT_REQUIRES_BUILDING_MODE', parsed.mode);
    try { validateValuationEditorDraft(parsed.valuationEditorDraft); }
    catch (error) { throw new SavedDealValidationError('INVALID_VALUATION_EDITOR_DRAFT', error.code || error.name); }
  }

  if (Object.prototype.hasOwnProperty.call(parsed, 'valuationCase')) {
    if (parsed.mode !== 'building') {
      throw new SavedDealValidationError('VALUATION_CASE_REQUIRES_BUILDING_MODE', `mode=${parsed.mode}`);
    }
    try {
      validateValuationCaseExtension(parsed.valuationCase);
    } catch (error) {
      throw new SavedDealValidationError('INVALID_VALUATION_CASE', error.reasonCode || error.name || 'UNKNOWN');
    }
  }

  const hasAnyStandardsMetadata = RESERVED_METADATA_KEYS.some((key) => Object.prototype.hasOwnProperty.call(parsed, key));
  if (hasAnyStandardsMetadata) {
    const result = validateSavedDealStandardsMetadata(parsed);
    if (!result.valid) {
      throw new SavedDealValidationError('INVALID_STANDARDS_SNAPSHOT_METADATA', result.errors[0] || 'UNKNOWN');
    }
  }

  // Validate optional decision and review metadata at the shared record boundary.
  if (Object.prototype.hasOwnProperty.call(parsed, 'governedDealDecision')) {
    if (!Object.prototype.hasOwnProperty.call(parsed, 'valuationCase')) {
      throw new SavedDealValidationError('GOVERNED_DECISION_REQUIRES_VALUATION_CASE', 'valuationCase');
    }
    try {
      validateGovernedDealDecisionSnapshot(parsed.governedDealDecision);
    } catch (error) {
      throw new SavedDealValidationError('INVALID_GOVERNED_DEAL_DECISION', error.code || error.name || 'UNKNOWN');
    }
    if (parsed.valuationCase.projectId !== parsed.governedDealDecision.projectId) {
      throw new SavedDealValidationError('GOVERNED_DECISION_PROJECT_MISMATCH', 'valuationCase.projectId');
    }
  }

  // C6: the human-review record is a separately hashed, non-authorizing overlay
  // and must remain cryptographically bound to the exact C4 snapshot and the
  // material saved-deal state. Historical staleness is intentionally not
  // re-evaluated here; current-time freshness is an operational/UI gate.
  if (Object.prototype.hasOwnProperty.call(parsed, 'governedHumanReview')) {
    if (!Object.prototype.hasOwnProperty.call(parsed, 'governedDealDecision')) {
      throw new SavedDealValidationError('GOVERNED_HUMAN_REVIEW_REQUIRES_DECISION', 'governedDealDecision');
    }
    try {
      validateGovernedHumanReview(parsed.governedHumanReview, { savedDealRecord: parsed });
    } catch (error) {
      throw new SavedDealValidationError('INVALID_GOVERNED_HUMAN_REVIEW', error.code || error.name || 'UNKNOWN');
    }
  }

  return parsed; // unmodified -- non-destructive by construction
}

module.exports = { validateSavedDealRecord, SavedDealValidationError, VALID_MODES };
