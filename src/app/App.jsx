import BlankStudy from '../components/BlankStudy.jsx';
const { workspaceOrigin, originForCopy } = require('./workspace-origin');
import LandDevelopmentInstitutionalNotice from "../components/LandDevelopmentInstitutionalNotice.jsx";
import AcquisitionIncidenceReviewPanel from "../components/AcquisitionIncidenceReviewPanel.jsx";
import RentalCalendarPanel from "../components/RentalCalendarPanel.jsx";
import CapitalizationBasisPanel from "../components/CapitalizationBasisPanel.jsx";
import InputProvenancePanel from "../components/InputProvenancePanel.jsx";
import OwnerDatedScenarioPanel from "../components/OwnerDatedScenarioPanel.jsx";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import FinancialChartLoader from './FinancialChartLoader.jsx';
import {
  Building2, Landmark, TrendingUp, CheckCircle2, XCircle, RotateCcw,
  ChevronDown, Layers, Calendar, ArrowUpRight, Percent, Wallet,
  MapPin, AlertTriangle, Bookmark, Save, Trash2,
} from "lucide-react";
import ResidentialIncomeAcquisitionPanel from "../components/ResidentialIncomeAcquisitionPanel.jsx";
import PropertyMarketLocationPanel from "../components/PropertyMarketLocationPanel.jsx";
const {createInitialMarketSubject}=require('../market/initial-market-subject');
const {debtSizingNoiDisclosure}=require('./debt-sizing-noi-disclosure');
import ValuationIntelligencePanel from "../components/ValuationIntelligencePanel.jsx";
import PersonalInvestmentResearchPanel from "../components/PersonalInvestmentResearchPanel.jsx";
import PaybackDisclosurePanel from "../components/PaybackDisclosurePanel.jsx";
import PersonalResearchReadinessPanel from "../components/PersonalResearchReadinessPanel.jsx";
import PurchasePriceAlternative from "../components/PurchasePriceAlternative.jsx";
import PurchaseCeilingCertificate from "../components/PurchaseCeilingCertificate.jsx";
import NumericTextInput from '../components/NumericTextInput.jsx';
import OwnerFiveStepWizard from '../components/OwnerFiveStepWizard.jsx';
import {usePersonalCaseSession} from '../components/PersonalCaseSessionContext.jsx';
import CurrentCalculationBoundary from '../components/CurrentCalculationBoundary.js';
import { ZakatInputSection, ZakatCashFlowPanel } from "../components/ZakatLayerPanel.jsx";

// ============================================================
// DESIGN TOKENS
// ============================================================
const COLORS = {
  ink: "#0D1526",
  panel: "#141F35",
  panelRaised: "#1C2C4A",
  panelInput: "#18233C",
  hairline: "#2B3B5C",
  hairlineSoft: "#20304E",
  brass: "#C9A24C",
  brassSoft: "#E7D3A0",
  brassDim: "#8A7440",
  parchment: "#EDE6D6",
  slate: "#8C97AC",
  slateDim: "#647089",
  positive: "#4F9D6E",
  positiveSoft: "#1E3327",
  caution: "#D08A3E",
  cautionSoft: "#3A2A16",
  negative: "#B4544A",
  negativeSoft: "#3A2220",
};

const GLOBAL_STYLE = `
/* PR-10: Google Fonts runtime dependency removed -- was the application's
   only external network request. Replaced with a robust system-font stack
   that renders Arabic well on the vast majority of platforms (Segoe UI /
   Tahoma cover Arabic on Windows; San Francisco/Helvetica/Arial elsewhere)
   without bundling or redistributing any font binary. */
.rf-root { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
.rf-display { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
.rf-num { font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; }

.rf-root input[type=text].rf-input {
  -moz-appearance: textfield;
}
.rf-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.rf-root ::-webkit-scrollbar-track { background: ${COLORS.ink}; }
.rf-root ::-webkit-scrollbar-thumb { background: ${COLORS.hairline}; border-radius: 8px; }

.rf-input:focus { outline: none; box-shadow: 0 0 0 2px ${COLORS.brassDim}; }

@keyframes rf-stamp {
  0% { transform: scale(0.85) rotate(-3deg); opacity: 0; }
  60% { transform: scale(1.04) rotate(1deg); opacity: 1; }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}
.rf-seal-anim { animation: rf-stamp 0.45s cubic-bezier(.2,.8,.3,1); }

@media (prefers-reduced-motion: reduce) {
  .rf-seal-anim { animation: none; }
}

.rf-accordion-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.25s ease;
}
.rf-accordion-body.open { grid-template-rows: 1fr; }
.rf-accordion-inner { overflow: hidden; }
`;

// ============================================================
// FORMATTERS
// ============================================================
const fmtNum = (n) => {
  if (!isFiniteNumber(n)) return "—";
  return Math.round(n).toLocaleString("en-US");
};
const fmtSAR = (n) => (isFiniteNumber(n) ? `${fmtNum(n)} ريال` : "—");
const fmtSARSigned = (n) => {
  if (!isFiniteNumber(n)) return "—";
  const sign = n < 0 ? "-" : "";
  return `${sign}${Math.round(Math.abs(n)).toLocaleString("en-US")} ريال`;
};
const fmtPct = (n, d = 2) => (isFiniteNumber(n) ? `${(n * 100).toFixed(d)}%` : "—");
const fmtYears = (n) => (isFiniteNumber(n) ? `${n.toFixed(1)} سنة` : "—");
const fmtX = (n) => (isFiniteNumber(n) ? `${n.toFixed(2)}x` : "—");

// ============================================================
// PRODUCTION UI CUTOVER (Wave B2): the local calculation function bodies below
// (computeNPV, computeIRR, amortizationSchedule, tierVerdict, calcExistingBuilding,
// calcLandDevelopment) have been REMOVED from this file and replaced by a single
// import from the canonical modular engine. This is the ONLY structural change in
// this file versus the original platform-source.jsx -- see REBASE_CHANGE_MANIFEST.csv.
// No formula was altered: the imported functions ARE the verbatim-extracted bodies
// (src/engines/*), proven equivalent to this file's original inline versions via
// tests/characterization/run_triple_path.js (0 mismatches across all 204 RE-GOLD fields).
const { calculateInvestmentCase, STUDY_TYPE, STUDY_TYPE_TO_LEGACY_MODE, VACANCY_MONTHS_MAP } = require('../engines');
// I18N LIVE INTEGRATION: useLocale() provides t() for translated UI strings.
// STRICT ISOLATION: this import and useLocale() must NEVER be used inside
// calculateInvestmentCase, useMemo blocks computing financial results, or
// any file under src/engines/src/validation. Only presentational JSX below
// may call t() -- verified by run_locale_invariance.js (unaffected by this change).
const { useLocale } = require('../i18n/LocaleContext.js');
const { getVerdictLabel, getBuildingPermitStatusLabel, BUILDING_PERMIT_STATUS_PRESENTATION_KEYS, getLeaseStatusLabel, LEASE_STATUS_PRESENTATION_KEYS, getBuildingTypeLabel, BUILDING_TYPE_PRESENTATION_KEYS, getFinancingStructureLabel, FINANCING_STRUCTURE_PRESENTATION_KEYS, getDealDisplayName, getProjectTitleDisplay } = require('../i18n/domain-presentation.js');
const arDict = require('../i18n/locales/ar-SA.js');
const enDict = require('../i18n/locales/en.js');
const {prepareAcquisitionResearchCopy}=require('./acquisition-incidence-review-packet');
const { validateSavedDealRecord } = require('../validation/saved-deal-schema.js');
const { validateEngineInputs } = require('../validation/numeric-safety.js');
const {buildCurrentExportPayload,restoreBackupPayload,saveNewSavedDeal,updateSavedDealRecord,removeSavedDealRecord,initializeSavedDealsStorage,readCurrentSavedDealsIndex,readSavedDealRecord,parseBackupText,serializeBackup,MAX_BACKUP_BYTES}=require('../storage/saved-deals-backup.js');
// RUNTIME REMEDIATION (Runtime Enablement v1): all 8 window.storage call sites
// below are replaced by this single centralized abstraction. No storage
// business logic changes -- same get/set/delete semantics, same keys, same
// {shared:false} scope. See RUNTIME_STORAGE_PORTABILITY_REMEDIATION.md.
const { createStorageProvider } = require('../storage/create-storage-provider');
const {
  createResidentialIncomeAcquisitionViewModel,
  hydrateResidentialIncomeOperatingCaseSnapshot,
  buildResidentialIncomeOperatingCaseEnvelope,
  parseResidentialIncomeOperatingCaseEnvelope,
  MAX_OPERATING_CASE_JSON_BYTES,
} = require('../residential-income-acquisition');
const { evaluateExistingBuildingValuation } = require('./existing-building-valuation-runtime');
const { valuationCaseFromSavedDeal, withValuationCase } = require('./valuation-saved-deal-bridge');
const { updateValuationEditorDraft, copyValuationEditorDraft, rebaseValuationEditorDraft } = require('./valuation-editor-draft');
const {
  UI_MODE,
  createUiWorkspace,
  hydrateUiDeal,
  calculateUiInvestmentState,
  applyExitCapInputText,
  applyExitTransactionCostInputText,
  buildUiDisclosureViewModel,
  prepareNewUiDealForSave,
  prepareUpdatedUiDealForSave,
} = require('../assumptions/ui-integration-controller');
const { purchaseBoundaryMessage } = require('../assumptions/purchase-boundary-qualification');
const { ASSUMPTION_MODEL_VERSION } = require('../assumptions/assumption-model');
const { isFiniteNumber } = require('../assumptions/ui-safe-formatters');
const { validateUserEnteredZakatCase } = require('../zakat/user-entered-zakat');
// WAVE2_PRODUCTION_UI_WIRING_V1

// ============================================================

// ============================================================
// DEFAULT DATASETS — preloaded from the two source studies
// ============================================================
const DEFAULT_BUILDING_INPUTS = {
  projectTitle: "مبنى مكتبي قائم — طريق أبو بكر الصديق، حي الندى، الرياض",
  landLength: 100, landWidth: 53.26, buildingAge: 1,
  basementCount: 2, basementAreaEach: 7800, parkingAreaPerSpot: 60,
  floorCount: 3, floorAreaEach: 3060, efficiencyRatio: 0.85, netLeasableOverride: 7800,
  serviceElevators: 6,
  buildingPrice: 140000000, commissionRate: 0.025, transferFeeRate: 0.05, inspectionCost: 75000, valuationCost: 60000,
  rentPerSqm: 1800, occupancyRate: 1.0, leaseStatus: "مؤجر", leaseYears: 5, vatRate: 0.15, serviceIncomeRate: 0.12,
  maintenanceRate: 0.05, insuranceRate: 0.005,
  managementFeeRate: 0, fixedOpexPerSqm: 0, replacementReservePerSqm: 0, opexGrowthRate: 0,
  exitCapRate: 0.07,
  exitTransferFeeRate: 0.05,
  marketCapRate: 0.07, discountRate: 0.08, holdPeriod: 5, rentGrowthRate: 0,
  basementConstructionCostPerSqm: 3000, floorConstructionCostPerSqm: 2000, currentLandPricePerSqm: 15000, buildingUsefulLife: 30,
  minYieldThreshold: 0.09, maxPaybackThreshold: 10,
  leverageEnabled: false, ltv: 0.5, loanRate: 0.06, loanTenor: 10, financingStructureLabel: "مرابحة",
  minDscrThreshold: 1.25, equityRiskSpread: 0.02,
  titleDeedVerified: false, complianceCertified: false, rentFreezeChecked: false,
};

const DEFAULT_LAND_INPUTS = {
  projectTitle: "أرض للتطوير — الدائري الشرقي، حي الوادي",
  landLength: 30, landWidth: 60, landPricePerSqm: 20000,
  buildableRatio: 0.6, buildingTypeLabel: "برج مكتبي", officeFloorCount: 7, servicesRatioPerFloor: 0.15, basementFloorCount: 2,
  constructionCostPerSqm: 5500,
  landCommissionRate: 0.025, landTransferFeeRate: 0.05, engineeringCost: 200000, landValuationCost: 60000,
  marketRentPerSqm: 1800, occupancyRate: 1.0, serviceIncomeRate: 0.12, opexRate: 0.05, leaseUpMonths: 0,
  marketCapRate: 0.08,
  constructionPeriod: 2, rentGrowthRate: 0.03, operatingPeriod: 10, exitCapRate: 0.085, hurdleRate: 0.12,
  exitTransferFeeRate: 0.05,
  maxPaybackThreshold: 9,
  leverageEnabled: false, ltv: 0.6, loanRate: 0.065, loanTenor: 8, financingStructureLabel: "مرابحة",
  minDscrThreshold: 1.25, equityRiskSpread: 0.02,
  titleDeedVerified: false, zoningConfirmed: false, buildingPermitStatus: "لم يُستخرج", soilStudyDone: false, utilitiesConfirmed: false,
};

// ============================================================
// SMALL UI ATOMS
// ============================================================
function Field({ label, unit, note, children }) {
  return (
    <label className="block mb-3">
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-xs" style={{ color: COLORS.slate }}>{label}</span>
        {unit ? <span className="text-[10px]" style={{ color: COLORS.slateDim }}>{unit}</span> : null}
      </div>
      {children}
      {note ? <div className="text-[10px] mt-1 leading-relaxed" style={{ color: COLORS.slateDim }}>{note}</div> : null}
    </label>
  );
}

function baseInputStyle() {
  return {
    background: COLORS.panelInput,
    border: `1px solid ${COLORS.hairline}`,
    color: COLORS.brassSoft,
    borderRadius: "0.6rem",
  };
}

function rangeWarning(value, warnBelow, warnAbove, warnText, t) {
  if (warnBelow !== undefined && value < warnBelow) return warnText || t("globalApp.genericWarnBelow");
  if (warnAbove !== undefined && value > warnAbove) return warnText || t("globalApp.genericWarnAbove");
  return null;
}

function FieldNote({ note, warning }) {
  if (warning) {
    return (
      <div className="text-[10px] mt-1 leading-relaxed flex items-center gap-1" style={{ color: COLORS.caution }}>
        <AlertTriangle size={10} /> {warning}
      </div>
    );
  }
  if (note) return <div className="text-[10px] mt-1 leading-relaxed" style={{ color: COLORS.slateDim }}>{note}</div>;
  return null;
}

function NumField({ label, unit, note, value, onChange, step = 1, min, warnBelow, warnAbove, warnText, disabled = false }) {
  const { t, locale } = useLocale();
  const belowMinimum = min !== undefined && Number.isFinite(value) && value < min;
  // F01: Never silently clamp a financially invalid price; show its exact
  // field-level error next to the value as well as letting the engine refuse it.
  const minWarning = belowMinimum
    ? (locale === "en"
      ? `Invalid input: value is below the permitted minimum (${min}). Correct the value.`
      : `قيمة غير صالحة: القيمة أقل من الحد الأدنى المسموح (${min}). يرجى تصحيح المدخل.`)
    : null;
  const warning = minWarning || rangeWarning(value, warnBelow, warnAbove, warnText, t);
  return (
    <Field label={label} unit={unit}>
      <NumericTextInput
        locale={locale}
        className="rf-input rf-num w-full px-3 py-2 text-sm"
        style={{ ...baseInputStyle(), opacity: disabled ? 0.65 : 1, cursor: disabled ? "not-allowed" : "text" }}
        value={value}
        disabled={disabled}
        warning={warning}
        onChange={onChange}
      />
      <FieldNote note={note} warning={warning} />
    </Field>
  );
}

function PercentField({ label, note, value, onChange, warnBelow, warnAbove, warnText, disabled = false }) {
  const { t,locale } = useLocale();
  const warning = rangeWarning(value, warnBelow, warnAbove, warnText, t);
  return (
    <Field label={label} unit="%">
      <NumericTextInput
        locale={locale}
        percentage
        className="rf-input rf-num w-full px-3 py-2 text-sm"
        style={{ ...baseInputStyle(), opacity: disabled ? 0.65 : 1, cursor: disabled ? "not-allowed" : "text" }}
        value={value}
        disabled={disabled}
        warning={warning}
        onChange={onChange}
      />
      <FieldNote note={note} warning={warning} />
    </Field>
  );
}

function OptionalPercentField({ label, note, value, onCommit, min = 0, max = 1, invalidMessage = null }) {
  const { locale } = useLocale();
  const formatRaw = (candidate) => candidate === null || candidate === undefined || !isFiniteNumber(candidate)
    ? ""
    : String(Number((candidate * 100).toFixed(4)));
  const [raw, setRaw] = useState(() => formatRaw(value));
  const [error, setError] = useState(null);

  useEffect(() => {
    if(value!==null&&value!==undefined&&(!isFiniteNumber(value)||value<min||value>max))return;
    setRaw(formatRaw(value));
    setError(null);
  }, [value]);

  const commit = () => {
    try {
      const outcome = onCommit(raw);
      if (outcome && outcome.ok === false) {
        setError(outcome.code || 'OPTIONAL_PERCENT_INVALID');
        return;
      }
      if (outcome && typeof outcome.displayValue === 'string') setRaw(outcome.displayValue);
      setError(null);
    } catch (commitError) {
      setError(commitError && commitError.code ? commitError.code : 'OPTIONAL_PERCENT_INVALID');
    }
  };

  return (
    <Field label={label} unit="%">
      <input
        type="text"
        inputMode="decimal"
        className="rf-input rf-num w-full px-3 py-2 text-sm"
        style={baseInputStyle()}
        value={raw}
        aria-invalid={error ? "true" : undefined}
        onChange={(e) => {
          setRaw(e.target.value);
          if (error) setError(null);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setRaw(formatRaw(value));
            setError(null);
          }
        }}
      />
      <FieldNote
        note={note}
        warning={error ? (invalidMessage || (locale === 'en' ? 'Enter a valid explicit percentage within the permitted range.' : 'أدخل نسبة صريحة وصحيحة ضمن النطاق المسموح.')) : null}
      />
    </Field>
  );
}

function SelectField({ label, note, value, onChange, options }) {
  return (
    <Field label={label} note={note}>
      <select
        className="rf-input w-full px-3 py-2 text-sm"
        style={baseInputStyle()}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => {
          // R5-C: supports both plain strings (legacy, e.g. financingStructureLabel
          // in R5-D, untouched) and {value, label} objects (new, for enums with a
          // localized display distinct from the raw stored value). The <option>
          // value attribute -- what onChange receives -- is ALWAYS the raw value;
          // only the visible text differs.
          const optValue = typeof o === "object" && o !== null ? o.value : o;
          const optLabel = typeof o === "object" && o !== null ? o.label : o;
          return (
            <option key={optValue} value={optValue} style={{ background: COLORS.panel }}>
              {optLabel}
            </option>
          );
        })}
      </select>
    </Field>
  );
}

function Divider() {
  return <div className="h-px my-4" style={{ background: COLORS.hairlineSoft }} />;
}

function Toggle({ label, note, checked, onChange }) {
  return (
    <div className="flex items-center justify-between py-2 mb-2">
      <div>
        <div className="text-xs font-medium" style={{ color: COLORS.parchment }}>{label}</div>
        {note ? <div className="text-[10px] mt-0.5" style={{ color: COLORS.slateDim }}>{note}</div> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative shrink-0"
        style={{
          width: 40, height: 22, borderRadius: 999,
          background: checked ? COLORS.brass : COLORS.hairline,
          transition: "background 0.2s",
        }}
      >
        <span
          style={{
            position: "absolute", top: 2, [checked ? "right" : "left"]: 2,
            width: 18, height: 18, borderRadius: "50%",
            background: checked ? COLORS.ink : COLORS.slate,
            transition: "all 0.2s",
          }}
        />
      </button>
    </div>
  );
}

function Section({ eyebrow, title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = React.useId();
  return (
    <div className="rounded-2xl mb-3 overflow-hidden" style={{ background: COLORS.panel, border: `1px solid ${COLORS.hairline}` }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="w-full flex items-center justify-between px-4 py-3 text-right"
      >
        <div>
          <div className="text-[10px] tracking-widest" style={{ color: COLORS.brass }}>{eyebrow}</div>
          <div className="rf-display text-sm font-semibold" style={{ color: COLORS.parchment }}>{title}</div>
        </div>
        <ChevronDown
          size={18}
          style={{ color: COLORS.slate, transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s" }}
        />
      </button>
      <div id={panelId} className={`rf-accordion-body ${open ? "open" : ""}`}
        aria-hidden={!open} inert={open ? undefined : ''} style={{ visibility: open ? 'visible' : 'hidden' }}>
        <div className="rf-accordion-inner">
          <div className="px-4 pb-4 pt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

function KPIChip({ label, value, icon: Icon, accent, sub, warning }) {
  return (
    <div
      className="rounded-xl px-3 py-2.5 flex-1 min-w-[120px]"
      style={{ background: COLORS.panelRaised, border: `1px solid ${warning ? COLORS.caution : (accent ? COLORS.brassDim : COLORS.hairline)}` }}
    >
      <div className="flex items-center gap-1.5 mb-1">
        {Icon ? <Icon size={12} style={{ color: warning ? COLORS.caution : (accent ? COLORS.brass : COLORS.slate) }} /> : null}
        <span className="text-[10px]" style={{ color: COLORS.slate }}>{label}</span>
      </div>
      <div className="rf-num text-base font-bold" style={{ color: warning ? COLORS.caution : (accent ? COLORS.brass : COLORS.parchment) }}>{value}</div>
      {sub ? <div className="text-[10px] mt-0.5 flex items-center gap-1" style={{ color: warning ? COLORS.caution : COLORS.slateDim }}>{warning ? <AlertTriangle size={10} /> : null}<span>{sub}</span></div> : null}
    </div>
  );
}

function VerdictSeal({ verdict, metCount, totalCriteria = null, size = "large" }) {
  const { t } = useLocale();
  const isIncomplete = verdict === "INCOMPLETE_INPUTS";
  const isGo = verdict === "يوصى بالشراء";
  const isConditional = verdict === "يوصى بالشراء بشروط";
  const color = isIncomplete ? COLORS.caution : isGo ? COLORS.positive : isConditional ? COLORS.caution : COLORS.negative;
  const dim = size === "large" ? 132 : 64;
  const Icon = isIncomplete ? AlertTriangle : isGo ? CheckCircle2 : isConditional ? AlertTriangle : XCircle;
  return (
    <div className="rf-seal-anim flex flex-col items-center justify-center" style={{ width: dim, height: dim }} key={verdict + metCount + totalCriteria}>
      <svg width={dim} height={dim} viewBox="0 0 132 132">
        <circle cx="66" cy="66" r="62" fill="none" stroke={color} strokeWidth="2" strokeDasharray="3 4" opacity="0.55" />
        <circle cx="66" cy="66" r="52" fill={color} opacity="0.12" />
        <circle cx="66" cy="66" r="52" fill="none" stroke={color} strokeWidth="1.5" />
      </svg>
      <div style={{ marginTop: size === "large" ? -96 : -46 }} className="flex flex-col items-center">
        <Icon size={size === "large" ? 30 : 16} style={{ color }} />
        {size === "large" ? (
          <>
            <div className="rf-display text-xs font-bold mt-2 text-center px-2" style={{ color: COLORS.parchment, maxWidth: 110 }}>
              {getVerdictLabel(verdict, t)}
            </div>
            {Number.isInteger(metCount) && Number.isInteger(totalCriteria)
              ? <div className="text-[10px] mt-1 rf-num" style={{ color: COLORS.slate }}>{metCount}/{totalCriteria} {t("recommendation.criteriaMet")}</div>
              : <div className="text-[10px] mt-1" style={{ color: COLORS.caution }}>{t("recommendation.pendingCriteria")}</div>}
          </>
        ) : null}
      </div>
    </div>
  );
}

function MetricRow({ label, value, note, strong, positiveNegative }) {
  let valColor = strong ? COLORS.brass : COLORS.parchment;
  if (positiveNegative !== undefined) {
    valColor = positiveNegative ? COLORS.positive : COLORS.negative;
  }
  return (
    <div className="flex items-center justify-between py-2" style={{ borderBottom: `1px solid ${COLORS.hairlineSoft}` }}>
      <div>
        <div className="text-xs" style={{ color: COLORS.slate }}>{label}</div>
        {note ? <div className="text-[10px] mt-0.5" style={{ color: COLORS.slateDim }}>{note}</div> : null}
      </div>
      <div className={`rf-num text-sm ${strong ? "font-bold" : "font-medium"}`} style={{ color: valColor }}>{value}</div>
    </div>
  );
}

function MetricGroup({ eyebrow, title, children }) {
  return (
    <div className="rounded-2xl mb-4 p-4" style={{ background: COLORS.panel, border: `1px solid ${COLORS.hairline}` }}>
      <div className="text-[10px] tracking-widest mb-0.5" style={{ color: COLORS.brass }}>{eyebrow}</div>
      <div className="rf-display text-sm font-semibold mb-2" style={{ color: COLORS.parchment }}>{title}</div>
      <div>{children}</div>
    </div>
  );
}

function CriteriaRow({ ok, label, actual, target }) {
  const { t } = useLocale();
  const unavailable = ok === null || ok === undefined;
  const background = unavailable ? COLORS.cautionSoft : ok ? COLORS.positiveSoft : COLORS.negativeSoft;
  const borderColor = unavailable ? COLORS.caution : ok ? COLORS.positive : COLORS.negative;
  return (
    <div className="flex items-center justify-between py-2.5 px-3 rounded-lg mb-2"
      style={{ background, border: `1px solid ${borderColor}33` }}>
      <div className="flex items-center gap-2">
        {unavailable ? <AlertTriangle size={16} style={{ color: COLORS.caution }} /> : ok ? <CheckCircle2 size={16} style={{ color: COLORS.positive }} /> : <XCircle size={16} style={{ color: COLORS.negative }} />}
        <span className="text-xs" style={{ color: COLORS.parchment }}>{label}</span>
      </div>
      <div className="text-[11px] rf-num" style={{ color: COLORS.slate }}>
        {actual} <span style={{ color: COLORS.slateDim }}>/ {t("recommendation.target")} {target}</span>
      </div>
    </div>
  );
}

// ============================================================
// CASH FLOW CHART + TABLE
// ============================================================
function CashFlowTable({ cashflows }) {
  const { t } = useLocale();
  const formatSigned = (n) => {
    if (!isFiniteNumber(n)) return "—";
    const sign = n < 0 ? "-" : "";
    return `${sign}${Math.round(Math.abs(n)).toLocaleString("en-US")} ${t("units.sar")}`;
  };
  let cum = 0;
  let cumulativeAvailable = true;
  const rows = cashflows.map((v, i) => {
    if (!isFiniteNumber(v)) {
      cumulativeAvailable = false;
      return { year: i, value: v, cum: null };
    }
    if (cumulativeAvailable) cum += v;
    return { year: i, value: v, cum: cumulativeAvailable ? cum : null };
  });
  return (
    <div className="overflow-x-auto rounded-xl" style={{ border: `1px solid ${COLORS.hairline}` }}>
      <table className="w-full text-xs">
        <thead>
          <tr style={{ background: COLORS.panelRaised }}>
            <th className="px-3 py-2 text-right font-normal" style={{ color: COLORS.slate }}>{t("cashFlow.tableColYear")}</th>
            <th className="px-3 py-2 text-right font-normal" style={{ color: COLORS.slate }}>{t("cashFlow.tableColCashFlow")}</th>
            <th className="px-3 py-2 text-right font-normal" style={{ color: COLORS.slate }}>{t("cashFlow.tableColCumulative")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.year} style={{ borderTop: `1px solid ${COLORS.hairlineSoft}` }}>
              <td className="px-3 py-2 rf-num" style={{ color: COLORS.slate }}>{r.year}</td>
              <td className="px-3 py-2 rf-num" style={{ color: r.value < 0 ? COLORS.negative : COLORS.parchment }}>{formatSigned(r.value)}</td>
              <td className="px-3 py-2 rf-num" style={{ color: r.cum < 0 ? COLORS.negative : COLORS.positive }}>{formatSigned(r.cum)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ============================================================
// SENSITIVITY (TORNADO) ANALYSIS
// ============================================================
function buildSensitivityData(mode, inputs, t, assumptionModelVersion) {
  const vars = mode === "building"
    ? [
        { key: "rentPerSqm", label: t("sensitivity.varRentPerSqm") },
        { key: "buildingPrice", label: t("sensitivity.varBuildingPrice") },
        { key: assumptionModelVersion === ASSUMPTION_MODEL_VERSION.V2 ? "exitCapRate" : "marketCapRate", label: assumptionModelVersion === ASSUMPTION_MODEL_VERSION.V2 ? t("inputBuilding.exitCapRate") : t("sensitivity.varMarketCapRate") },
        { key: "occupancyRate", label: t("sensitivity.varOccupancyRate") },
      ]
    : [
        { key: "marketRentPerSqm", label: t("sensitivity.varRentPerSqm") },
        { key: "constructionCostPerSqm", label: t("sensitivity.varConstructionCostPerSqm") },
        { key: "landPricePerSqm", label: t("sensitivity.varLandPricePerSqm") },
        { key: "exitCapRate", label: t("sensitivity.varExitCapRate") },
      ];
  const calc = (i) => calculateInvestmentCase({
    studyType: mode === "building" ? STUDY_TYPE.EXISTING_BUILDING : STUDY_TYPE.LAND_DEVELOPMENT,
    inputs: i,
    leverageEnabled: i.leverageEnabled,
    assumptionModelVersion,
  });
  const irrField = inputs.leverageEnabled ? "leveredIRR" : "irr";
  // DEFECT REMEDIATION D1 (DEF-002): scenario-generation logic, NOT generic
  // input clamping. occupancyRate is a physical-domain field (0..1); a
  // perturbation that would exceed that domain is bounded HERE, before the
  // canonical engine is invoked, with truthful metadata recording the
  // boundary-limiting -- the canonical engine boundary itself still rejects
  // any occupancyRate outside [0,1] if supplied directly (unchanged).
  function boundedOccupancyValue(key, requestedValue) {
    if (key !== "occupancyRate") return { effectiveValue: requestedValue, boundaryLimited: false, boundaryReason: null };
    const effectiveValue = Math.min(1, Math.max(0, requestedValue));
    const boundaryLimited = effectiveValue !== requestedValue;
    return { effectiveValue, boundaryLimited, boundaryReason: boundaryLimited ? "OCCUPANCY_MAX_100_PERCENT" : null };
  }
  const rows = vars.map(({ key, label }) => {
    const requestedLow = inputs[key] * 0.9;
    const requestedHigh = inputs[key] * 1.1;
    const boundedLow = boundedOccupancyValue(key, requestedLow);
    const boundedHigh = boundedOccupancyValue(key, requestedHigh);
    const lowInputs = { ...inputs, [key]: boundedLow.effectiveValue };
    const highInputs = { ...inputs, [key]: boundedHigh.effectiveValue };
    const irrLow = calc(lowInputs)[irrField];
    const irrHigh = calc(highInputs)[irrField];
    const lo = Math.min(irrLow, irrHigh);
    const hi = Math.max(irrLow, irrHigh);
    return {
      label, lo, hi, base: lo, range: hi - lo,
      requestedValueLow: requestedLow, effectiveValueLow: boundedLow.effectiveValue, boundaryLimitedLow: boundedLow.boundaryLimited, boundaryReasonLow: boundedLow.boundaryReason,
      requestedValueHigh: requestedHigh, effectiveValueHigh: boundedHigh.effectiveValue, boundaryLimitedHigh: boundedHigh.boundaryLimited, boundaryReasonHigh: boundedHigh.boundaryReason,
    };
  });
  rows.sort((a, b) => b.range - a.range);
  return rows;
}

// ============================================================
// RECOMMENDATION CARD
// ============================================================
function RegulatoryStatusCard({ items }) {
  const { t } = useLocale();
  const checkedCount = items.filter((it) => it.checked).length;
  return (
    <div className="rounded-2xl mb-4 p-4" style={{ background: COLORS.panel, border: `1px solid ${COLORS.hairline}` }}>
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-[10px] tracking-widest" style={{ color: COLORS.brass }}>{t("dashboardR3.regulatoryCardEyebrow")}</div>
          <div className="rf-display text-sm font-semibold" style={{ color: COLORS.parchment }}>{t("dashboardR3.regulatoryCardTitle")}</div>
        </div>
        <span className="text-[11px] rf-num" style={{ color: checkedCount === items.length ? COLORS.positive : COLORS.caution }}>
          {checkedCount}/{items.length}
        </span>
      </div>
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2 py-1.5">
          {it.checked ? <CheckCircle2 size={14} style={{ color: COLORS.positive, marginTop: 1 }} /> : <AlertTriangle size={14} style={{ color: COLORS.caution, marginTop: 1 }} />}
          <div>
            <div className="text-xs" style={{ color: COLORS.parchment }}>{it.label}</div>
            {it.note ? <div className="text-[10px] mt-0.5 leading-relaxed" style={{ color: COLORS.slateDim }}>{it.note}</div> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function RecommendationCard({ results, criteria }) {
  const { t } = useLocale();
  return (
    <div
      className="rounded-2xl p-5 mb-4 flex flex-col md:flex-row items-center gap-5"
      style={{ background: COLORS.panel, border: `1px solid ${COLORS.brassDim}` }}
    >
      <VerdictSeal verdict={results.verdict} metCount={results.metCount} totalCriteria={results.totalCriteria} size="large" />
      <div className="flex-1 w-full">
        <div className="text-[10px] tracking-widest mb-1" style={{ color: COLORS.brass }}>{t("recommendation.analyticalSectionHeading")}</div>
        <div className="text-[10px] mb-3 leading-relaxed" style={{ color: COLORS.slateDim }}>{t("recommendation.scopeNote")}</div>
        {criteria.map((c, i) => (
          <CriteriaRow key={i} ok={c.ok} label={c.label} actual={c.actual} target={c.target} />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// DASHBOARD TAB
// ============================================================
function CalculationReview({ mode, results, inputs, inputValid }) {
  const { locale } = useLocale();
  const state = require('../engines/recommendation/result-review').reviewResult(
    mode, results, inputs.leverageEnabled, inputValid);
  const messages = locale === 'en' ? {
    incomplete: 'Check the inputs and income value before comparing results.',
    amounts: 'Review the value, cost and difference before using this decision.',
    criteria: 'The criteria and decision disagree. Review the financing and required conditions.',
    consistent: 'The value gap and decision criteria agree internally. Market accuracy remains unverified.',
  } : {
    incomplete: 'راجع المدخلات والقيمة المستندة إلى الدخل قبل مقارنة النتائج.',
    amounts: 'راجع القيمة والتكلفة والفرق بينهما قبل استخدام القرار.',
    criteria: 'تختلف المعايير عن نتيجة القرار. راجع التمويل والشروط الإلزامية.',
    consistent: 'اتسق فرق القيمة عن التكلفة مع معايير القرار حسابيًا. دقة القيمة السوقية تحتاج إلى تحقق مستقل.',
  };
  return <p className="mb-4 text-sm" data-testid="calculation-review" data-state={state}
    style={{ color: state === 'consistent' ? COLORS.slate : COLORS.brass }}>{messages[state]}</p>;
}

function DashboardTab({ mode, inputs, results, inputValid = true }) {
  const { t,locale } = useLocale();
  // R1B: presentation-only unit localization, used EXCLUSIVELY inside the
  // criteria={[...]} arrays below. Global fmtSAR()/fmtYears() are
  // deliberately left untouched -- every other call site in this file
  // (MetricRow etc.) continues using them exactly as before.
  const formatRecommendationCurrency = (n) => (isFiniteNumber(n) ? `${fmtNum(n)} ${t("units.sar")}` : "—");
  const formatRecommendationYears = (n,limit) => {
    if(!isFiniteNumber(n))return '—';
    const near=Number.isFinite(limit)&&Math.abs(n-limit)<0.1;
    const rounded=n.toFixed(near?6:1);
    const qualifier=near&&n>limit&&Number(rounded)<=limit?(locale==='en'?' (above limit before rounding)':' (أعلى من الحد قبل التقريب)'):'';
    return `${rounded} ${t('units.years')}${qualifier}`;
  };
  const formatPriceBoundary=n=>isFiniteNumber(n)?`${n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} ${t('units.sar')}`:'—';
  // R2B-1: presentation-only area/currency-per-area helpers, used EXCLUSIVELY
  // for the 23 authorized MetricRow call sites (MR-B01..B12, MR-L01..L11).
  const formatMetricArea = (n) => `${fmtNum(n)} ${t("units.squareMeters")}`;
  const formatMetricCurrencyPerArea = (n) => `${fmtNum(n)} ${t("units.sarPerSquareMeter")}`;
  // R2B-2: same pattern, for the signed-currency formatter.
  const formatMetricCurrencySigned = (n) => {
    if (!isFiniteNumber(n)) return "—";
    const sign = n < 0 ? "-" : "";
    return `${sign}${Math.round(Math.abs(n)).toLocaleString("en-US")} ${t("units.sar")}`;
  };
  const r = results;
  if (mode === "building") {
    return (
      <div>
        <MetricGroup eyebrow={t("globalApp.section1")} title={t("dashboardR3.sectionAreas")}>
          <MetricRow label={t("metricRow.landArea")} value={formatMetricArea(r.landArea)} />
          <MetricRow label={t("metricRow.totalBasementArea")} value={formatMetricArea(r.totalBasementArea)} note={t("metricRow.parkingSpotsNote", { value: fmtNum(r.totalParkingSpots) })} />
          <MetricRow label={t("metricRow.totalFloorArea")} value={formatMetricArea(r.totalFloorArea)} />
          <MetricRow label={t("metricRow.netLeasableAreaApproved")} value={formatMetricArea(r.netLeasableArea)} strong note={t("metricRow.avgAreaPerFloorNote", { value: fmtNum(r.avgNetAreaPerFloor) })} />
          <MetricRow label={t("metricRow.coverageRatio")} value={fmtX(r.coverageRatio)} />
          <MetricRow label={t("metricRow.areaCheck")} value={r.areaCheckOk ? t("metricRow.areaCheckOk") : t("metricRow.areaCheckFail")} positiveNegative={r.areaCheckOk} />
        </MetricGroup>

        <MetricGroup eyebrow={t("globalApp.section2")} title={t("dashboardR3.sectionPurchaseCost")}>
          <MetricRow label={t("metricRow.buildingPurchasePrice")} value={formatRecommendationCurrency(inputs.buildingPrice)} />
          <MetricRow label={t("metricRow.commissionAmount")} value={formatRecommendationCurrency(r.commissionAmount)} />
          <MetricRow label={t("metricRow.transferFeeAmount")} value={formatRecommendationCurrency(r.transferFeeAmount)} />
          <MetricRow label={t("metricRow.inspectionAndValuationCost")} value={formatRecommendationCurrency(inputs.inspectionCost + inputs.valuationCost)} />
          <MetricRow label={t("metricRow.totalPurchaseCost")} value={formatRecommendationCurrency(r.totalPurchaseCost)} strong />
          <MetricRow label={t("metricRow.costPerLeasableSqm")} value={formatMetricCurrencyPerArea(r.costPerSqm)} />
        </MetricGroup>

        <MetricGroup eyebrow={t("globalApp.section3")} title={t("dashboardR3.sectionOperatingIncome")}>
          <MetricRow label={t("metricRowR2B2.grossRentalIncomeStabilized")} value={formatRecommendationCurrency(r.stabilizedGrossRentalIncome)} />
          <MetricRow label={t("metricRowR2B2.vacancyDeductionFirstYear")} value={formatRecommendationCurrency(r.vacancyDeduction)} />
          <MetricRow label={t("metricRowR2B2.rentalIncomeFirstYear")} value={formatRecommendationCurrency(r.rentalIncomeAfterVacancy)} />
          <MetricRow label={t("metricRowR2B2.serviceIncomeFirstYear")} value={formatRecommendationCurrency(r.firstYearServiceIncome)} />
          <MetricRow label={t("metricRowR2B2.totalIncomeFirstYear")} value={formatRecommendationCurrency(r.firstYearTotalAnnualIncome)} strong />
          <MetricRow label={t("metricRowR2B2.serviceIncomeStabilized")} value={formatRecommendationCurrency(r.serviceIncome)} />
          <MetricRow label={t("metricRowR2B2.totalIncomeStabilized")} value={formatRecommendationCurrency(r.totalAnnualIncome)} strong />
          <MetricRow label={t("metricRowR2B2.vatCollectedFirstYear")} value={formatRecommendationCurrency(r.vatCollected)} note={t("metricRowR2B2.vatCollectedNote")} />
        </MetricGroup>

        <MetricGroup eyebrow={t("globalApp.section4")} title={t("dashboardR3.sectionOpexAndNoi")}>
          <MetricRow label={t("metricRowR2B2.totalOpexStabilized")} value={formatRecommendationCurrency(r.opexAmount)} />
          <MetricRow label={t("metricRowR2B2.firstYearNoiBuilding")} value={formatRecommendationCurrency(r.firstYearNOI)} />
          <MetricRow label={t("metricRowR2B2.noiBuildingStabilized")} value={formatRecommendationCurrency(r.NOI)} strong />
        </MetricGroup>

        <MetricGroup eyebrow={t("globalApp.section5")} title={t("dashboardR3.sectionYieldValuation")}>
          <MetricRow label={t("metricRowR2B2.netYieldOnCost")} value={fmtPct(r.netYieldOnCost)} />
          <MetricRow label={t("metricRowR2B2.grossYieldOnCost")} value={fmtPct(r.grossYieldOnCost)} />
          <MetricRow label={t("metricRowR2B2.netYieldOnPrice")} value={fmtPct(r.netYieldOnPrice)} strong />
          <MetricRow label={t("metricRowR2B2.paybackOnPrice")} value={formatRecommendationYears(r.paybackOnPrice)} strong />
          <MetricRow label={t("metricRowR2B2.marketValueByIncomeCap")} value={formatRecommendationCurrency(r.marketValueByIncomeCap)} />
          <MetricRow label={t("metricRowR2B2.valueGapVsCost")} value={formatMetricCurrencySigned(r.valueGapVsCost)} positiveNegative={r.valueGapVsCost >= 0} />
          <MetricRow label={t("metricRowR2B2.maxJustifiedPrice")} value={<span data-testid="building-price-boundary" dir="ltr">{formatPriceBoundary(inputValid ? r.purchasePriceQualification?.qualifiedPrice : null)}</span>} />
          {inputValid&&r.purchasePriceQualification?.status==='NOT_QUALIFIED'&&<p role="status" data-testid="building-price-unqualified" className="text-xs text-amber-300">{locale==='en'?'No qualified purchase ceiling: ':'لا يتوفر حد شراء مؤهل: '}{purchaseBoundaryMessage(r.purchasePriceQualification,locale)}</p>}
          <PurchasePriceAlternative alternative={r.purchaseAlternative} locale={locale} inputValid={inputValid} />
          <PurchaseCeilingCertificate certificate={r.purchaseCeilingCertificate} locale={locale} inputValid={inputValid} />
          {inputValid&&isFiniteNumber(r.maxJustifiedPrice)&&r.maxPriceConstraint&&<p data-testid="building-price-constraint" className="text-xs text-slate-300">{locale==='en'?'Binding purchase constraint: ':'قيد الشراء الحاكم: '}{r.maxPriceConstraint.bindingConstraint==='CUMULATIVE_PAYBACK'?(locale==='en'?'cumulative operating payback':'الاسترداد التشغيلي التراكمي'):(locale==='en'?'minimum net yield':'الحد الأدنى للعائد الصافي')}. {locale==='en'?'This boundary solves these two limits only; IRR, NPV, valuation coverage and financing criteria require their separate checks.':'هذا الحد يحل شرطي العائد الصافي والاسترداد فقط؛ تبقى معايير العائد الداخلي والقيمة الحالية وتغطية القيمة والتمويل بحاجة إلى فحصها المستقل.'}</p>}
        </MetricGroup>

        <MetricGroup eyebrow={t("globalApp.section6")} title={t("dashboardR3.sectionAppraisal")}>
          <MetricRow label={t("metricRowR2B2.replacementConstructionValue")} value={formatRecommendationCurrency(r.totalReplacementConstructionValue)} />
          <MetricRow label={t("metricRowR2B2.currentLandValue")} value={formatRecommendationCurrency(r.currentLandValue)} />
          <MetricRow label={t("metricRowR2B2.totalAppraisedValue")} value={formatRecommendationCurrency(r.totalAppraisedValue)} strong />
          <MetricRow label={t("metricRowR2B2.appraisedVsPurchaseCost")} value={formatMetricCurrencySigned(r.totalAppraisedValue - r.totalPurchaseCost)} positiveNegative={r.totalAppraisedValue >= r.totalPurchaseCost} />
          <MetricRow label={t("metricRowR2B2.annualDepreciation")} value={formatRecommendationCurrency(r.annualDepreciation)} note={t("metricRowR2B2.annualDepreciationNote")} />
        </MetricGroup>

        {inputs.leverageEnabled ? (
          <MetricGroup eyebrow={t("globalApp.section7")} title={t("dashboardR3.sectionFinancing", { structure: inputs.financingStructureLabel })}>
            <MetricRow label={t("metricRowR2B3.loanAmountBuilding")} value={formatRecommendationCurrency(r.loanAmount)} />
            <MetricRow label={t("metricRowR2B3.equityRequired")} value={formatRecommendationCurrency(r.equityRequired)} strong />
            <MetricRow label={t("metricRowR2B3.debtService")} value={formatRecommendationCurrency(r.debtService)} />
            <MetricRow label={t("metricRowR2B3.dscrMinLabel")} value={r.dscrMin !== null ? fmtX(r.dscrMin) : "—"} positiveNegative={r.dscrMin !== null ? r.dscrMin >= inputs.minDscrThreshold : undefined} />
<p data-testid="debt-sizing-noi-coverage" className="text-xs text-slate-300">{debtSizingNoiDisclosure(inputValid?r.debtSizingNoiCoverage:null,locale)}</p>
            <MetricRow label={t("metricRowR2B3.leveredIrr")} value={fmtPct(r.leveredIRR)} strong />
            <MetricRow label={t("metricRowR2B3.leveredNpv")} value={formatRecommendationCurrency(r.leveredNPV)} note={t("metricRowR2B3.leveredNpvNoteBuilding", { rate: fmtPct(r.equityDiscountRate) })} />
            <div className="text-[10px] mt-2 leading-relaxed" style={{ color: COLORS.caution }}>{t("financingInput.proxyBoundaryNote")}</div>
          </MetricGroup>
        ) : null}

        <RegulatoryStatusCard
          items={[
            { checked: inputs.titleDeedVerified, label: t("dashboardR3.regTitleDeedVerified") },
            { checked: inputs.complianceCertified, label: t("dashboardR3.regComplianceCertified") },
            {
              checked: inputs.rentFreezeChecked,
              label: t("dashboardR3.regRentFreezeConfirmed"),
              note: t("dashboardR3.regRentFreezeNote"),
            },
          ]}
        />

        <CalculationReview mode={mode} results={r} inputs={inputs} inputValid={inputValid} />
        <RecommendationCard
          results={r}
          criteria={[
          { ok: r.c0, label: t("recommendation.criteria.noiPositive"), actual: formatRecommendationCurrency(r.NOI), target: `> 0 ${t("units.sar")}` },
          { ok: r.c1, label: t("recommendation.criteria.ebNetYieldOnCost", { value: fmtPct(inputs.minYieldThreshold, 1) }), actual: fmtPct(r.netYieldOnCost), target: fmtPct(inputs.minYieldThreshold, 1) },
          { ok: r.c2, label: t("recommendation.criteria.ebPaybackOnCost", { years: inputs.maxPaybackThreshold }), actual: formatRecommendationYears(r.paybackOnCost,inputs.maxPaybackThreshold), target: `${inputs.maxPaybackThreshold} ${t("units.years")}` },
          { ok: r.c3, label: t("recommendation.criteria.ebIrrVsDiscount"), actual: fmtPct(r.irr), target: fmtPct(inputs.discountRate) },
          { ok: r.c6, label: t("recommendation.criteria.npvNonNegative"), actual: formatRecommendationCurrency(r.npv), target: `≥ 0 ${t("units.sar")}` },
          { ok: r.c4, label: t("recommendation.criteria.ebMarketValueVsCost"), actual: formatRecommendationCurrency(r.marketValueByIncomeCap), target: formatRecommendationCurrency(r.totalPurchaseCost) },
          ...(inputs.leverageEnabled
            ? [
                { ok: r.c5, label: t("recommendation.criteria.dscr", { value: fmtX(inputs.minDscrThreshold) }), actual: r.dscrMin !== null ? fmtX(r.dscrMin) : "—", target: fmtX(inputs.minDscrThreshold) },
                { ok: r.c7, label: t("recommendation.criteria.leveredNpvNonNegative"), actual: formatRecommendationCurrency(r.leveredNPV), target: `≥ 0 ${t("units.sar")}` },
              ]
              : []),
          ]}
        />
      </div>
    );
  }

  return (
    <div>
      <MetricGroup eyebrow={t("globalApp.section1")} title={t("dashboardR3.sectionLandDevelopment")}>
        <MetricRow label={t("metricRow.landArea")} value={formatMetricArea(r.landArea)} />
        <MetricRow label={t("metricRow.landMarketValue")} value={formatRecommendationCurrency(r.landMarketValue)} />
        <MetricRow label={t("metricRow.floorPlateArea")} value={formatMetricArea(r.floorPlateArea)} />
        <MetricRow label={t("metricRow.totalFloorArea")} value={formatMetricArea(r.totalOfficeFloorArea)} />
        <MetricRow label={t("metricRow.totalBasementArea")} value={formatMetricArea(r.totalBasementArea)} />
        <MetricRow label={t("metricRow.totalNetLeasableArea")} value={formatMetricArea(r.totalNetLeasableArea)} strong />
      </MetricGroup>

      <MetricGroup eyebrow={t("globalApp.sectionCombined2And3")} title={t("dashboardR3.sectionProjectCost")}>
        <MetricRow label={t("metricRow.totalConstructionCost")} value={formatRecommendationCurrency(r.totalConstructionCost)} />
        <MetricRow label={t("metricRow.landCommissionAndTransferFee")} value={formatRecommendationCurrency(r.landCommission + r.landTransferFee)} />
        <MetricRow label={t("metricRow.totalLandAcquisitionCost")} value={formatRecommendationCurrency(r.totalLandAcquisitionCost)} />
        <MetricRow label={t("metricRow.totalProjectCost")} value={formatRecommendationCurrency(r.totalProjectCost)} strong />
        <MetricRow label={t("metricRow.costPerLeasableSqm")} value={formatMetricCurrencyPerArea(r.costPerSqm)} />
      </MetricGroup>

      <MetricGroup eyebrow={t("globalApp.section4")} title={t("dashboardR3.sectionRevenueNoi")}>
        <MetricRow label={t("metricRowR2B2.grossRentalIncomeFullOccupancy")} value={formatRecommendationCurrency(r.grossRentalIncome)} />
        <MetricRow label={t("metricRowR2B2.actualRentalIncome")} value={formatRecommendationCurrency(r.actualRentalIncome)} />
        <MetricRow label={t("metricRowR2B2.serviceIncome")} value={formatRecommendationCurrency(r.serviceIncome)} />
        <MetricRow label={t("metricRowR2B2.totalOperatingRevenue")} value={formatRecommendationCurrency(r.totalOperatingRevenue)} />
        <MetricRow label={t("metricRowR2B2.variableOperatingExpense")} value={formatRecommendationCurrency(r.variableOperatingExpense)} />
        <MetricRow label={t("metricRowR2B2.fixedOperatingExpense")} value={formatRecommendationCurrency(r.fixedOperatingExpense)} />
        <MetricRow label={t("metricRowR2B2.managementFeeAmount")} value={formatRecommendationCurrency(r.managementFeeAmount)} />
        <MetricRow label={t("metricRowR2B2.insuranceAmount")} value={formatRecommendationCurrency(r.insuranceAmount)} />
        <MetricRow label={t("metricRowR2B2.operatingExpensesBeforeReserve")} value={formatRecommendationCurrency(r.operatingExpensesBeforeReserve)} />
        <MetricRow label={t("metricRowR2B2.replacementReserveAmount")} value={formatRecommendationCurrency(r.replacementReserveAmount)} />
        <MetricRow label={t("metricRowR2B2.operatingExpenses")} value={formatRecommendationCurrency(r.operatingExpenses)} strong />
        <MetricRow label={t("metricRowR2B2.firstOperatingYearNoi")} value={formatRecommendationCurrency(r.firstOperatingYearNOI)} />
        <MetricRow label={t("metricRowR2B2.stabilizedNoi")} value={formatRecommendationCurrency(r.stabilizedNOI)} strong />
      </MetricGroup>

      <MetricGroup eyebrow={t("globalApp.section5")} title={t("dashboardR3.sectionYieldValuationLand")}>
        <MetricRow label={t("metricRowR2B2.capRateOnCost")} value={fmtPct(r.capRateOnCost)} strong />
        <MetricRow label={t("metricRowR2B2.marketValueAfterCompletion")} value={formatRecommendationCurrency(r.marketValueAfterCompletion)} />
        <MetricRow label={t("metricRowR2B2.valueSurplusOverCost")} value={formatMetricCurrencySigned(r.valueSurplusOverCost)} positiveNegative={r.valueSurplusOverCost >= 0} />
        <MetricRow label={t("metricRowR2B2.simplePaybackYears")} value={formatRecommendationYears(r.simplePaybackYears)} strong />
        <MetricRow
          label={t("metricRowR2B2.maxJustifiedLandPricePerSqm")}
          value={formatMetricCurrencyPerArea(r.maxJustifiedLandPricePerSqm)}
          note={t("metricRowR2B2.maxJustifiedLandPriceNote", { value: formatMetricCurrencyPerArea(inputs.landPricePerSqm) })}
          positiveNegative={r.maxJustifiedLandPricePerSqm >= inputs.landPricePerSqm}
        />
      </MetricGroup>

      {inputs.leverageEnabled ? (
        <MetricGroup eyebrow={t("globalApp.section6")} title={t("dashboardR3.sectionFinancing", { structure: inputs.financingStructureLabel })}>
          <MetricRow label={t("metricRowR2B3.loanAmountLand")} value={formatRecommendationCurrency(r.loanAmount)} />
          <MetricRow label={t("metricRowR2B3.equityRequired")} value={formatRecommendationCurrency(r.equityRequired)} strong />
          <MetricRow label={t("metricRowR2B3.constructionLoanBalance")} value={formatRecommendationCurrency(r.constructionLoanBalance)} />
          <MetricRow label={t("metricRowR2B3.debtService")} value={formatRecommendationCurrency(r.debtService)} />
          <MetricRow label={t("metricRowR2B3.dscrMinLabel")} value={r.dscrMin !== null ? fmtX(r.dscrMin) : "—"} positiveNegative={r.dscrMin !== null ? r.dscrMin >= inputs.minDscrThreshold : undefined} />
<p data-testid="debt-sizing-noi-coverage" className="text-xs text-slate-300">{debtSizingNoiDisclosure(inputValid?r.debtSizingNoiCoverage:null,locale)}</p>
          <MetricRow label={t("metricRowR2B3.leveredIrr")} value={fmtPct(r.leveredIRR)} strong />
          <MetricRow label={t("metricRowR2B3.leveredNpv")} value={formatRecommendationCurrency(r.leveredNPV)} note={t("metricRowR2B3.leveredNpvNoteLand", { rate: fmtPct(r.equityDiscountRate) })} />
          <div className="text-[10px] mt-2 leading-relaxed" style={{ color: COLORS.caution }}>{t("financingInput.proxyBoundaryNote")}</div>
        </MetricGroup>
      ) : null}

      <RegulatoryStatusCard
        items={[
          { checked: inputs.titleDeedVerified, label: t("dashboardR3.regLandTitleDeedVerified") },
          { checked: inputs.zoningConfirmed, label: t("dashboardR3.regZoningConfirmed") },
          { checked: inputs.buildingPermitStatus === "صادر", label: t("dashboardR3.regBuildingPermitStatusLabel", { status: getBuildingPermitStatusLabel(inputs.buildingPermitStatus, t) }) },
          { checked: inputs.soilStudyDone, label: t("dashboardR3.regSoilStudyDone") },
          { checked: inputs.utilitiesConfirmed, label: t("dashboardR3.regUtilitiesConfirmed") },
        ]}
      />

      <CalculationReview mode={mode} results={r} inputs={inputs} inputValid={inputValid} />
      <RecommendationCard
        results={r}
        criteria={[
          { ok: r.c0, label: t("recommendation.criteria.noiPositive"), actual: formatRecommendationCurrency(r.stabilizedNOI), target: `> 0 ${t("units.sar")}` },
          { ok: r.c1, label: t("recommendation.criteria.ldPayback", { years: inputs.maxPaybackThreshold }), actual: formatRecommendationYears(r.simplePaybackYears), target: `${inputs.maxPaybackThreshold} ${t("units.years")}` },
          { ok: r.c2, label: t("recommendation.criteria.npvNonNegative"), actual: formatRecommendationCurrency(r.npv), target: `≥ 0 ${t("units.sar")}` },
          { ok: r.c3, label: t("recommendation.criteria.ldIrrVsHurdle"), actual: fmtPct(r.irr), target: fmtPct(inputs.hurdleRate) },
          { ok: r.c4, label: t("recommendation.criteria.ldMarketValueVsCost"), actual: formatRecommendationCurrency(r.marketValueAfterCompletion), target: formatRecommendationCurrency(r.totalProjectCost) },
          ...(inputs.leverageEnabled
            ? [
                { ok: r.c5, label: t("recommendation.criteria.dscr", { value: fmtX(inputs.minDscrThreshold) }), actual: r.dscrMin !== null ? fmtX(r.dscrMin) : "—", target: fmtX(inputs.minDscrThreshold) },
                { ok: r.c6, label: t("recommendation.criteria.leveredNpvNonNegative"), actual: formatRecommendationCurrency(r.leveredNPV), target: `≥ 0 ${t("units.sar")}` },
              ]
              : []),
        ]}
      />
    </div>
  );
}

// ============================================================
// CASH FLOW TAB
// ============================================================
function FinancialMethodology({mode, results}) {
  const { locale, t } = useLocale();
  const { getAboutMethodology } = require('../decision-governance/model-card');
  const { buildCashflowTimingConvention } = require('../engines/financial/timing-conventions');
  const about = getAboutMethodology(locale);
  let timing;
  if (results?.timingBasis && ['building', 'land'].includes(mode)) {
    try {
      timing = buildCashflowTimingConvention({
        studyType: mode === 'building' ? STUDY_TYPE.EXISTING_BUILDING : STUDY_TYPE.LAND_DEVELOPMENT,
        result: results,
      });
    } catch (error) {
      if (error.message !== 'TIMING_BASIS_MISMATCH') throw error;
    }
  }
  return <details data-testid="cashflow-methodology" className="mb-4 rounded-lg border border-slate-600 p-3 text-sm leading-relaxed">
    <summary className="cursor-pointer">{t('cashFlow.timingTitle')}</summary>
    <p className="mt-2">{timing ? timing.disclosure[locale] ?? timing.disclosure.ar
      : t('cashFlow.timingUnavailable')}</p>
    <p className="mt-2">{about.notice}</p>
    <p>{t('cashFlow.methodVersion')} <bdi translate="no">{about.modelVersion}</bdi></p>
  </details>;
}

function CashFlowTab({ mode, inputs, results, zakatCase }) {
  const { t } = useLocale();
  // R7: fmtSAR() is the global formatter, hardcoded to "ريال" -- it has no
  // access to t()/locale since it's defined outside any component. This was
  // the ONLY remaining call site of fmtSAR() in the entire file (grep-
  // confirmed); rather than modify the global function (touching every other
  // theoretical caller and risking wider regression), a local formatter is
  // used here, matching the exact pattern already established for
  // formatSigned/formatMetricCurrencySigned elsewhere in R2B-2/R4-A.
  const formatCurrencyLocalized = (n) => (isFiniteNumber(n) ? `${fmtNum(n)} ${t("units.sar")}` : "—");
  const [view, setView] = useState("unlevered");
  const showLevered = inputs.leverageEnabled;
  const {cashflows:activeCashflows,irr:activeIRR,npv:activeNPV} =
    require('../engines/financial/selectors').selectFinancialResult(results,showLevered && view === "levered");

  return (
    <div>
      <MetricGroup eyebrow={mode === "building" ? t("globalApp.section7") : t("globalApp.section6")} title={t("cashFlow.sectionTitle")}>
        <p className="text-xs mb-3 leading-relaxed" style={{ color: COLORS.slate }}>
          {mode === "building" ? t("cashFlow.descBuilding") : t("cashFlow.descLand")}
        </p>
        {showLevered ? (
          <div className="flex gap-1 mb-4 p-1 rounded-xl w-fit" style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}` }}>
            {[
              { key: "unlevered", label: t("cashFlow.viewUnlevered") },
              { key: "levered", label: t("cashFlow.viewLevered") },
            ].map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => setView(o.key)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-medium"
                style={{ background: view === o.key ? COLORS.brass : "transparent", color: view === o.key ? COLORS.ink : COLORS.slate }}
              >
                {o.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2 mb-4">
          <KPIChip label={t("cashFlow.kpiIrr")} value={fmtPct(activeIRR)} accent icon={TrendingUp} />
          <KPIChip label={t("cashFlow.kpiNpv")} value={formatCurrencyLocalized(activeNPV)} icon={Wallet} />
          {showLevered && view === "levered" ? (
            <KPIChip label={t("cashFlow.kpiDscrMin")} value={results.dscrMin !== null ? fmtX(results.dscrMin) : "—"} icon={Percent} />
          ) : null}
        </div>
        <FinancialChartLoader kind="cashflow" values={activeCashflows} colors={COLORS} format={v=>(v<0?"-":"")+Math.round(Math.abs(v)).toLocaleString("en-US")} chartProps={{cashflows:activeCashflows,COLORS,isFiniteNumber}}/>
      </MetricGroup>
      <MetricGroup eyebrow={t("cashFlow.tableEyebrow")} title={t("cashFlow.tableTitle")}>
        <FinancialMethodology mode={mode} results={results} />
        <CashFlowTable cashflows={activeCashflows} />
      </MetricGroup>
      <ZakatCashFlowPanel
        mode={mode}
        results={results}
        zakatCase={zakatCase}
        leverageView={showLevered && view === "levered"}
        discountRate={showLevered && view === "levered" ? results.equityDiscountRate : (mode === "building" ? inputs.discountRate : inputs.hurdleRate)}
      />
    </div>
  );
}

// ============================================================
// SENSITIVITY TAB
// ============================================================
function SensitivityTab({ mode, inputs, assumptionModelVersion, sensitivityReady = true, sensitivityRenderPolicy, unavailableMessage }) {
  const { t } = useLocale();
  const data = useMemo(
    () => sensitivityReady ? buildSensitivityData(mode, inputs, t, assumptionModelVersion) : [],
    [mode, inputs, t, assumptionModelVersion, sensitivityReady],
  );
  const irrKindLabel = inputs.leverageEnabled ? t("kpi.irrLevered") : t("kpi.irrUnlevered");
  if (!sensitivityReady || sensitivityRenderPolicy === 'SHOW_CONTROLLED_UNAVAILABLE_STATE') {
    return (
      <MetricGroup eyebrow={t("sensitivity.sectionEyebrowAnalysis")} title={t("sensitivity.sectionTitleAnalysis", { irrKind: irrKindLabel })}>
        <div className="rounded-xl px-4 py-4" style={{ background: COLORS.cautionSoft, border: `1px solid ${COLORS.caution}66` }}>
          <div className="text-sm font-semibold" style={{ color: COLORS.caution }}>—</div>
          <div className="text-xs mt-1 leading-relaxed" style={{ color: COLORS.slate }}>
            {unavailableMessage || (t("inputBuilding.exitCapRateNote"))}
          </div>
        </div>
      </MetricGroup>
    );
  }
  return (
    <div>
      <MetricGroup eyebrow={t("sensitivity.sectionEyebrowAnalysis")} title={t("sensitivity.sectionTitleAnalysis", { irrKind: irrKindLabel })}>
        <p className="text-xs mb-3 leading-relaxed" style={{ color: COLORS.slate }}>
          {t("sensitivity.descLine1", { irrKind: irrKindLabel })}
          {inputs.leverageEnabled ? " " + t("sensitivity.descLine2Levered") : ""}
        </p>
        <FinancialChartLoader kind="sensitivity" values={data} colors={COLORS} format={fmtPct} chartProps={{data,COLORS,fmtPct}}/>
      </MetricGroup>
      <MetricGroup eyebrow={t("sensitivity.sectionEyebrowDetail")} title={t("sensitivity.sectionTitleDetail", { irrKind: irrKindLabel })}>
        <div data-testid="sensitivity-numeric-results">
          {data.map((d, i) => (
            <div key={i} data-testid="sensitivity-numeric-row"><MetricRow label={d.label} value={`${fmtPct(d.lo)} — ${fmtPct(d.hi)}`} note={t("sensitivity.rangeNote", { range: fmtPct(d.range) })} /></div>
          ))}
        </div>
      </MetricGroup>
    </div>
  );
}

function AssumptionDisclosureBanner({ disclosure }) {
  if (!disclosure) return null;
  const hold = !disclosure.sensitivityReady;
  return (
    <div className="rounded-2xl mb-4 px-4 py-3" style={{ background: hold ? COLORS.cautionSoft : COLORS.panel, border: `1px solid ${hold ? COLORS.caution : COLORS.hairline}` }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold" style={{ color: COLORS.brass }}>{disclosure.badge}</span>
        <span className="text-[10px] rf-num" style={{ color: COLORS.slate }}>{disclosure.exitCapSource || '—'}</span>
        <span className="text-[10px] rf-num" style={{ color: COLORS.slate }}>{disclosure.exitTransactionCostSource || '—'}</span>
        {disclosure.legacyCompatibility ? <span className="text-[10px]" style={{ color: COLORS.caution }}>LEGACY</span> : null}
      </div>
      {disclosure.exitCapNotice ? <div className="text-[11px] mt-1 leading-relaxed" style={{ color: hold ? COLORS.caution : COLORS.slate }}>{disclosure.exitCapNotice}</div> : null}
      {disclosure.exitTransactionCostNotice ? <div className="text-[11px] mt-1 leading-relaxed" style={{ color: hold ? COLORS.caution : COLORS.slate }}>{disclosure.exitTransactionCostNotice}</div> : null}
    </div>
  );
}

// ============================================================
// INPUT PANEL — EXISTING BUILDING
// ============================================================
function BuildingInputPanel({ inputs, setInputs, assumptionModelVersion, onExitCapTextCommit, onExitTransactionCostTextCommit }) {
  const { t, locale } = useLocale();
  const patch = (key, value) => setInputs((prev) => ({ ...prev, [key]: value }));
  const v2Governed = assumptionModelVersion === ASSUMPTION_MODEL_VERSION.V2;
  const governedNote = v2Governed
    ? (locale === 'en' ? 'Governed by Assumption Model V2.' : 'محكوم بواسطة نموذج الافتراضات V2.')
    : null;
  return (
    <div>
      <Section eyebrow={t("globalApp.section1")} title={t("inputBuilding.sec1")} defaultOpen>
        <NumField label={t("inputBuilding.landLength")} unit={t("inputBuilding.unitMeterLinear")} value={inputs.landLength} onChange={(v) => patch("landLength", v)} min={0.01} />
        <NumField label={t("inputBuilding.landWidth")} unit={t("inputBuilding.unitMeterLinear")} value={inputs.landWidth} onChange={(v) => patch("landWidth", v)} min={0.01} />
        <NumField label={t("inputBuilding.buildingAge")} unit={t("inputBuilding.unitYear")} value={inputs.buildingAge} onChange={(v) => patch("buildingAge", v)} min={0} />
        <Divider />
        <NumField label={t("inputBuilding.basementCount")} unit={t("inputBuilding.unitBasement")} value={inputs.basementCount} onChange={(v) => patch("basementCount", v)} min={0} />
        <NumField label={t("inputBuilding.basementAreaEach")} unit={t("inputBuilding.unitSqm")} value={inputs.basementAreaEach} onChange={(v) => patch("basementAreaEach", v)} min={0} />
        <NumField label={t("inputBuilding.parkingAreaPerSpot")} unit={t("inputBuilding.unitSqmSpot")} value={inputs.parkingAreaPerSpot} onChange={(v) => patch("parkingAreaPerSpot", v)} min={0.01} />
        <Divider />
        <NumField label={t("inputBuilding.floorCount")} unit={t("inputBuilding.unitFloor")} value={inputs.floorCount} onChange={(v) => patch("floorCount", v)} min={1} />
        <NumField label={t("inputBuilding.floorAreaEach")} unit={t("inputBuilding.unitSqm")} value={inputs.floorAreaEach} onChange={(v) => patch("floorAreaEach", v)} min={0.01} />
        <PercentField label={t("inputBuilding.efficiencyRatio")} value={inputs.efficiencyRatio} onChange={(v) => patch("efficiencyRatio", v)} warnAbove={0.95} warnText={t("inputBuilding.efficiencyRatioWarn")} />
        <NumField
          label={t("inputBuilding.netLeasableOverride")}
          unit={t("inputBuilding.unitSqm")}
          value={inputs.netLeasableOverride}
          onChange={(v) => patch("netLeasableOverride", v)}
          min={0}
          note={t("inputBuilding.netLeasableOverrideNote")}
        />
        <NumField label={t("inputBuilding.serviceElevators")} unit={t("inputBuilding.unitElevator")} value={inputs.serviceElevators} onChange={(v) => patch("serviceElevators", v)} min={0} />
      </Section>

      <Section eyebrow={t("globalApp.section2")} title={t("inputBuilding.sec2")}>
        <NumField label={t("inputBuilding.buildingPrice")} unit={t("inputBuilding.unitSar")} value={inputs.buildingPrice} onChange={(v) => patch("buildingPrice", v)} min={0.01} />
        <PercentField label={t("inputBuilding.commissionRate")} value={inputs.commissionRate} onChange={(v) => patch("commissionRate", v)} />
        <PercentField label={t("inputBuilding.transferFeeRate")} value={inputs.transferFeeRate} onChange={(v) => patch("transferFeeRate", v)} />
        <NumField label={t("inputBuilding.inspectionCost")} unit={t("inputBuilding.unitSar")} value={inputs.inspectionCost} onChange={(v) => patch("inspectionCost", v)} min={0} />
        <NumField label={t("inputBuilding.valuationCost")} unit={t("inputBuilding.unitSar")} value={inputs.valuationCost} onChange={(v) => patch("valuationCost", v)} min={0} />
      </Section>

      <Section eyebrow={t("globalApp.section3")} title={t("inputBuilding.sec3")}>
        <NumField label={t("inputBuilding.rentPerSqm")} unit={t("inputBuilding.unitSarSqmYear")} value={inputs.rentPerSqm} onChange={(v) => patch("rentPerSqm", v)} min={0} />
        <PercentField label={t("inputBuilding.occupancyRate")} value={inputs.occupancyRate} onChange={(v) => patch("occupancyRate", v)} warnAbove={1} warnText={t("inputBuilding.occupancyRateWarn")} />
        <SelectField
          label={t("dashboardR3.selectLeaseStatus")}
          value={inputs.leaseStatus}
          onChange={(v) => patch("leaseStatus", v)}
          options={Object.keys(LEASE_STATUS_PRESENTATION_KEYS).map((raw) => ({ value: raw, label: getLeaseStatusLabel(raw, t) }))}
          note={t("dashboardR3.leaseStatusNote")}
        />
        <NumField label={t("inputBuilding.leaseYears")} unit={t("inputBuilding.unitYear")} value={inputs.leaseYears} onChange={(v) => patch("leaseYears", v)} min={1} />
        <PercentField label={t("inputBuilding.vatRate")} value={inputs.vatRate} onChange={(v) => patch("vatRate", v)} />
        <PercentField label={t("inputBuilding.serviceIncomeRate")} value={inputs.serviceIncomeRate} onChange={(v) => patch("serviceIncomeRate", v)} />
      </Section>

      <Section eyebrow={t("globalApp.section4")} title={t("inputBuilding.sec4")}>
        <PercentField label={t("inputBuilding.maintenanceRate")} note={governedNote || t("inputBuilding.maintenanceRateNote")} value={inputs.maintenanceRate} onChange={(v) => patch("maintenanceRate", v)} disabled={v2Governed} />
        <PercentField label={t("inputBuilding.insuranceRate")} note={t("inputBuilding.insuranceRateNote")} value={inputs.insuranceRate} onChange={(v) => patch("insuranceRate", v)} />
        <PercentField label={t("inputBuilding.managementFeeRate")} note={governedNote || t("inputBuilding.managementFeeRateNote")} value={inputs.managementFeeRate} onChange={(v) => patch("managementFeeRate", v)} warnAbove={0.10} disabled={v2Governed} />
        <NumField label={t("inputBuilding.fixedOpexPerSqm")} unit={t("inputBuilding.unitSarSqm")} note={governedNote || t("inputBuilding.fixedOpexPerSqmNote")} value={inputs.fixedOpexPerSqm} onChange={(v) => patch("fixedOpexPerSqm", v)} min={0} disabled={v2Governed} />
        <NumField label={t("inputBuilding.replacementReservePerSqm")} unit={t("inputBuilding.unitSarSqm")} note={governedNote || t("inputBuilding.replacementReservePerSqmNote")} value={inputs.replacementReservePerSqm} onChange={(v) => patch("replacementReservePerSqm", v)} min={0} disabled={v2Governed} />
        <PercentField label={t("inputBuilding.opexGrowthRate")} note={governedNote || t("inputBuilding.opexGrowthRateNote")} value={inputs.opexGrowthRate} onChange={(v) => patch("opexGrowthRate", v)} warnAbove={0.10} disabled={v2Governed} />
      </Section>

      <Section eyebrow={t("globalApp.section5")} title={t("inputBuilding.sec5")}>
        <PercentField label={t("inputBuilding.marketCapRate")} value={inputs.marketCapRate} onChange={(v) => patch("marketCapRate", v)} warnBelow={0.04} warnAbove={0.12} />
        <OptionalPercentField label={t("inputBuilding.exitCapRate")} note={t("inputBuilding.exitCapRateNote")} value={inputs.exitCapRate} onCommit={onExitCapTextCommit} min={0.04} max={0.14} />
        <OptionalPercentField
          label={locale === 'en' ? 'Seller-borne exit transaction cost' : 'تكلفة معاملة الخروج المحمّلة اقتصاديًا على البائع'}
          note={locale === 'en'
            ? 'Deal-specific economic assumption deducted from exit proceeds. This does not determine the statutory RETT taxpayer or any exemption.'
            : 'افتراض اقتصادي خاص بالصفقة يُخصم من متحصلات الخروج. لا يحدد هذا الحقل المكلف النظامي بضريبة التصرفات العقارية ولا يقرر وجود إعفاء.'}
          value={inputs.exitTransferFeeRate}
          onCommit={onExitTransactionCostTextCommit}
          min={0}
          max={1}
          invalidMessage={locale === 'en' ? 'Enter a valid seller-borne exit transaction-cost percentage from 0% to 100%.' : 'أدخل نسبة صحيحة لتكلفة معاملة الخروج التي يتحملها البائع اقتصاديًا من 0% إلى 100%.'}
        />
        <PercentField label={t("inputBuilding.discountRate")} value={inputs.discountRate} onChange={(v) => patch("discountRate", v)} warnBelow={0.04} warnAbove={0.15} />
        <NumField label={t("inputBuilding.holdPeriod")} unit={t("inputBuilding.unitYear")} value={inputs.holdPeriod} onChange={(v) => patch("holdPeriod", v)} min={1} warnAbove={20} />
        <PercentField label={t("inputBuilding.rentGrowthRate")} note={t("inputBuilding.rentGrowthRateNote")} value={inputs.rentGrowthRate} onChange={(v) => patch("rentGrowthRate", v)} warnAbove={0.15} />
        <Divider />
        <NumField label={t("inputBuilding.basementConstructionCostPerSqm")} unit={t("inputBuilding.unitSarSqm")} value={inputs.basementConstructionCostPerSqm} onChange={(v) => patch("basementConstructionCostPerSqm", v)} min={0} />
        <NumField label={t("inputBuilding.floorConstructionCostPerSqm")} unit={t("inputBuilding.unitSarSqm")} value={inputs.floorConstructionCostPerSqm} onChange={(v) => patch("floorConstructionCostPerSqm", v)} min={0} />
        <NumField label={t("inputBuilding.currentLandPricePerSqm")} unit={t("inputBuilding.unitSarSqm")} value={inputs.currentLandPricePerSqm} onChange={(v) => patch("currentLandPricePerSqm", v)} min={0} />
        <NumField label={t("inputBuilding.buildingUsefulLife")} unit={t("inputBuilding.unitYear")} value={inputs.buildingUsefulLife} onChange={(v) => patch("buildingUsefulLife", v)} min={1} />
      </Section>

      <Section eyebrow={t("globalApp.section6")} title={t("inputBuilding.sec6")}>
        <PercentField label={t("inputBuilding.minYieldThreshold")} value={inputs.minYieldThreshold} onChange={(v) => patch("minYieldThreshold", v)} />
        <NumField label={t("inputBuilding.maxPaybackThreshold")} unit={t("inputBuilding.unitYear")} value={inputs.maxPaybackThreshold} onChange={(v) => patch("maxPaybackThreshold", v)} min={1} />
      </Section>

      <Section eyebrow={t("globalApp.section7")} title={t("financingInput.section")}>
        <Toggle
          label={t("financing.toggle")}
          note={t("financingInput.toggleNote")}
          checked={inputs.leverageEnabled}
          onChange={(v) => patch("leverageEnabled", v)}
        />
        <SelectField label={t("financingInput.structureLabel")} value={inputs.financingStructureLabel} onChange={(v) => patch("financingStructureLabel", v)} options={Object.keys(FINANCING_STRUCTURE_PRESENTATION_KEYS).map((raw) => ({ value: raw, label: getFinancingStructureLabel(raw, t) }))} />
        <PercentField label={t("financingInput.ltvLabelBuilding")} value={inputs.ltv} onChange={(v) => patch("ltv", v)} warnAbove={0.9} warnText={t("financingInput.ltvWarnBuilding")} />
        <PercentField label={t("financingInput.loanRateLabel")} value={inputs.loanRate} onChange={(v) => patch("loanRate", v)} warnBelow={0.02} warnAbove={0.15} />
        <NumField label={t("financingInput.loanTenorLabelBuilding")} unit={t("inputBuilding.unitYear")} value={inputs.loanTenor} onChange={(v) => patch("loanTenor", v)} min={1} warnAbove={25} note={t("financingInput.loanTenorNoteBuilding")} />
        <PercentField label={t("inputBuilding.minDscrThreshold")} value={inputs.minDscrThreshold} onChange={(v) => patch("minDscrThreshold", v)} warnBelow={1} warnText={t("inputBuilding.minDscrThresholdWarn")} note={t("inputBuilding.minDscrThresholdNote")} />
        <PercentField label={t("inputBuilding.equityRiskSpread")} value={inputs.equityRiskSpread} onChange={(v) => patch("equityRiskSpread", v)} note={t("inputBuilding.equityRiskSpreadNote")} />
      </Section>

      <Section eyebrow={t("globalApp.section8")} title={t("inputBuilding.sec8")}>
        <Toggle label={t("inputBuilding.titleDeedVerified")} checked={inputs.titleDeedVerified} onChange={(v) => patch("titleDeedVerified", v)} />
        <Toggle label={t("inputBuilding.complianceCertified")} checked={inputs.complianceCertified} onChange={(v) => patch("complianceCertified", v)} />
        <Toggle
          label={t("inputBuilding.rentFreezeChecked")}
          note={t("inputBuilding.rentFreezeCheckedNote")}
          checked={inputs.rentFreezeChecked}
          onChange={(v) => patch("rentFreezeChecked", v)}
        />
      </Section>
    </div>
  );
}

// ============================================================
// INPUT PANEL — LAND + DEVELOPMENT
// ============================================================
function LandInputPanel({ inputs, setInputs, assumptionModelVersion }) {
  const { t, locale } = useLocale();
  const patch = (key, value) => setInputs((prev) => ({ ...prev, [key]: value }));
  const v2Governed = assumptionModelVersion === ASSUMPTION_MODEL_VERSION.V2;
  const governedNote = v2Governed ? t("globalApp.governedAssumptionV2Note") : null;
  return (
    <div>
      <Section eyebrow={t("globalApp.section1")} title={t("inputLand.sec1")} defaultOpen>
        <NumField label={t("inputLand.landLength")} unit={t("inputLand.unitMeter")} value={inputs.landLength} onChange={(v) => patch("landLength", v)} min={0.01} />
        <NumField label={t("inputLand.landWidth")} unit={t("inputLand.unitMeter")} value={inputs.landWidth} onChange={(v) => patch("landWidth", v)} min={0.01} />
        <NumField label={t("inputLand.landPricePerSqm")} unit={t("inputLand.unitSarSqm")} value={inputs.landPricePerSqm} onChange={(v) => patch("landPricePerSqm", v)} min={0.01} />
      </Section>

      <Section eyebrow={t("globalApp.section2")} title={t("inputLand.sec2")}>
        <PercentField label={t("inputLand.buildableRatio")} value={inputs.buildableRatio} onChange={(v) => patch("buildableRatio", v)} warnAbove={0.9} />
        <SelectField label={t("dashboardR3.selectBuildingType")} value={inputs.buildingTypeLabel} onChange={(v) => patch("buildingTypeLabel", v)} options={Object.keys(BUILDING_TYPE_PRESENTATION_KEYS).map((raw) => ({ value: raw, label: getBuildingTypeLabel(raw, t) }))} />
        <NumField label={t("inputLand.officeFloorCount")} unit={t("inputBuilding.unitFloor")} value={inputs.officeFloorCount} onChange={(v) => patch("officeFloorCount", v)} min={1} />
        <PercentField label={t("inputLand.servicesRatioPerFloor")} value={inputs.servicesRatioPerFloor} onChange={(v) => patch("servicesRatioPerFloor", v)} warnAbove={0.4} warnText={t("inputLand.servicesRatioPerFloorWarn")} />
        <NumField label={t("inputLand.basementFloorCount")} unit={t("inputBuilding.unitFloor")} value={inputs.basementFloorCount} onChange={(v) => patch("basementFloorCount", v)} min={0} />
      </Section>

      <Section eyebrow={t("globalApp.section3")} title={t("inputLand.sec3")}>
        <NumField
          label={t("inputLand.constructionCostPerSqm")}
          unit={t("inputLand.unitSarSqm")}
          value={inputs.constructionCostPerSqm}
          onChange={(v) => patch("constructionCostPerSqm", v)}
          min={0.01}
          note={t("inputLand.constructionCostPerSqmNote")}
        />
      </Section>

      <Section eyebrow={t("globalApp.section4")} title={t("inputLand.sec4")}>
        <PercentField label={t("inputLand.landCommissionRate")} value={inputs.landCommissionRate} onChange={(v) => patch("landCommissionRate", v)} />
        <PercentField label={t("inputLand.landTransferFeeRate")} value={inputs.landTransferFeeRate} onChange={(v) => patch("landTransferFeeRate", v)} />
        <NumField label={t("inputLand.engineeringCost")} unit={t("inputLand.unitSar")} value={inputs.engineeringCost} onChange={(v) => patch("engineeringCost", v)} min={0} />
        <NumField label={t("inputLand.landValuationCost")} unit={t("inputLand.unitSar")} value={inputs.landValuationCost} onChange={(v) => patch("landValuationCost", v)} min={0} />
      </Section>

      <Section eyebrow={t("globalApp.section5")} title={t("inputLand.sec5")}>
        <NumField label={t("inputLand.marketRentPerSqm")} unit={t("inputBuilding.unitSarSqmYear")} value={inputs.marketRentPerSqm} onChange={(v) => patch("marketRentPerSqm", v)} min={0} />
        <PercentField label={t("inputLand.occupancyRate")} value={inputs.occupancyRate} onChange={(v) => patch("occupancyRate", v)} warnAbove={1} warnText={t("inputLand.occupancyRateWarn")} />
        <PercentField label={t("inputLand.serviceIncomeRate")} value={inputs.serviceIncomeRate} onChange={(v) => patch("serviceIncomeRate", v)} />
        <PercentField label={t("inputLand.opexRate")} value={inputs.opexRate} onChange={(v) => patch("opexRate", v)} />
        <PercentField label={t("inputBuilding.managementFeeRate")} note={governedNote} value={inputs.managementFeeRate} onChange={(v) => patch("managementFeeRate", v)} disabled={v2Governed} />
        <NumField label={t("inputBuilding.fixedOpexPerSqm")} unit={t("inputLand.unitSarSqm")} note={governedNote} value={inputs.fixedOpexPerSqm} onChange={(v) => patch("fixedOpexPerSqm", v)} min={0} disabled={v2Governed} />
        <NumField label={t("inputBuilding.replacementReservePerSqm")} unit={t("inputLand.unitSarSqm")} note={governedNote} value={inputs.replacementReservePerSqm} onChange={(v) => patch("replacementReservePerSqm", v)} min={0} disabled={v2Governed} />
        <PercentField label={t("inputBuilding.opexGrowthRate")} note={governedNote} value={inputs.opexGrowthRate} onChange={(v) => patch("opexGrowthRate", v)} disabled={v2Governed} />
      </Section>

      <Section eyebrow={t("globalApp.section6")} title={t("inputLand.sec6")}>
        <NumField
          label={t("inputLand.constructionPeriod")}
          unit={t("inputLand.unitYear")}
          value={inputs.constructionPeriod}
          onChange={(v) => patch("constructionPeriod", v)}
          min={1}
          warnAbove={5}
          note={t("inputLand.constructionPeriodNote")}
        />
        {Number.isFinite(inputs.constructionPeriod) && !Number.isInteger(inputs.constructionPeriod) && (
          <p role="status" data-testid="fractional-construction-timing-notice" className="mt-2 text-xs text-amber-200">
            {locale === 'en'
              ? `The annual project cash-flow model rounds construction to ${Math.max(1, Math.round(inputs.constructionPeriod))} years. The construction debt schedule uses ${Math.round(inputs.constructionPeriod * 12)} months. These are different timing bases; project returns are not a dated model of the entered fractional duration.`
              : `نموذج تدفقات المشروع السنوي يقرّب مدة الإنشاء إلى ${Math.max(1, Math.round(inputs.constructionPeriod))} سنة، بينما يستخدم جدول تمويل الإنشاء ${Math.round(inputs.constructionPeriod * 12)} شهرًا. الأساسان الزمنيان مختلفان؛ عوائد المشروع لا تمثل تدفقات مؤرخة للمدة الجزئية المدخلة.`}
          </p>
        )}
        <PercentField label={t("inputLand.rentGrowthRate")} value={inputs.rentGrowthRate} onChange={(v) => patch("rentGrowthRate", v)} warnAbove={0.15} />
        <NumField label={t("inputLand.operatingPeriod")} unit={t("inputLand.unitYear")} value={inputs.operatingPeriod} onChange={(v) => patch("operatingPeriod", v)} min={1} warnAbove={25} />
        <PercentField label={t("inputLand.marketCapRate")} value={inputs.marketCapRate} onChange={(v) => patch("marketCapRate", v)} warnBelow={0.04} warnAbove={0.12} />
        <PercentField label={t("inputLand.exitCapRate")} value={inputs.exitCapRate} onChange={(v) => patch("exitCapRate", v)} warnBelow={0.04} warnAbove={0.12} />
        <PercentField label={t("inputLand.exitTransferFeeRate")} value={inputs.exitTransferFeeRate} onChange={(v) => patch("exitTransferFeeRate", v)} note={t("inputLand.exitTransferFeeRateNote")} />
        <PercentField label={t("inputLand.hurdleRate")} value={inputs.hurdleRate} onChange={(v) => patch("hurdleRate", v)} warnBelow={0.04} warnAbove={0.2} />
        <NumField label={t("inputLand.maxPaybackThreshold")} unit={t("inputLand.unitYear")} value={inputs.maxPaybackThreshold} onChange={(v) => patch("maxPaybackThreshold", v)} min={1} />
      </Section>

      <Section eyebrow={t("globalApp.section7")} title={t("financingInput.section")}>
        <Toggle
          label={t("financing.toggle")}
          note={t("financingInput.toggleNote")}
          checked={inputs.leverageEnabled}
          onChange={(v) => patch("leverageEnabled", v)}
        />
        <SelectField label={t("financingInput.structureLabel")} value={inputs.financingStructureLabel} onChange={(v) => patch("financingStructureLabel", v)} options={Object.keys(FINANCING_STRUCTURE_PRESENTATION_KEYS).map((raw) => ({ value: raw, label: getFinancingStructureLabel(raw, t) }))} />
        <PercentField label={t("financingInput.ltvLabelLand")} value={inputs.ltv} onChange={(v) => patch("ltv", v)} warnAbove={0.9} warnText={t("financingInput.ltvWarnLand")} />
        <PercentField label={t("financingInput.loanRateLabel")} value={inputs.loanRate} onChange={(v) => patch("loanRate", v)} warnBelow={0.02} warnAbove={0.15} note={t("financingInput.loanRateNoteLand")} />
        <NumField label={t("financingInput.loanTenorLabelLand")} unit={t("inputLand.unitYear")} value={inputs.loanTenor} onChange={(v) => patch("loanTenor", v)} min={1} warnAbove={25} note={t("financingInput.loanTenorNoteLand")} />
        <PercentField label={t("inputLand.minDscrThreshold")} value={inputs.minDscrThreshold} onChange={(v) => patch("minDscrThreshold", v)} warnBelow={1} warnText={t("inputLand.minDscrThresholdWarn")} note={t("inputLand.minDscrThresholdNote")} />
        <PercentField label={t("inputLand.equityRiskSpread")} value={inputs.equityRiskSpread} onChange={(v) => patch("equityRiskSpread", v)} note={t("inputLand.equityRiskSpreadNote")} />
      </Section>

      <Section eyebrow={t("globalApp.section8")} title={t("inputLand.sec8")}>
        <Toggle label={t("inputLand.titleDeedVerified")} checked={inputs.titleDeedVerified} onChange={(v) => patch("titleDeedVerified", v)} />
        <Toggle label={t("inputLand.zoningConfirmed")} checked={inputs.zoningConfirmed} onChange={(v) => patch("zoningConfirmed", v)} />
        <SelectField label={t("dashboardR3.selectBuildingPermitStatus")} value={inputs.buildingPermitStatus} onChange={(v) => patch("buildingPermitStatus", v)} options={Object.keys(BUILDING_PERMIT_STATUS_PRESENTATION_KEYS).map((raw) => ({ value: raw, label: getBuildingPermitStatusLabel(raw, t) }))} />
        <Toggle label={t("inputLand.soilStudyDone")} checked={inputs.soilStudyDone} onChange={(v) => patch("soilStudyDone", v)} />
        <Toggle label={t("inputLand.utilitiesConfirmed")} checked={inputs.utilitiesConfirmed} onChange={(v) => patch("utilitiesConfirmed", v)} />
      </Section>
    </div>
  );
}

// ============================================================
// MODE SWITCH + TABS
// ============================================================
function ModeSwitch({ mode, setMode }) {
  const { t } = useLocale();
  const options = [
    { key: "building", label: t("mode.building"), icon: Building2 },
    { key: "land", label: t("mode.land"), icon: Landmark },
  ];
  return (
    <div className="inline-flex p-1 rounded-xl" style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}` }}>
      {options.map((o) => {
        const active = mode === o.key;
        const Icon = o.icon;
        return (
          <button
            key={o.key}
            type="button"
            data-testid={`study-mode-${o.key}`}
            aria-pressed={active}
            onClick={() => setMode(o.key)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors"
            style={{
              background: active ? COLORS.brass : "transparent",
              color: active ? COLORS.ink : COLORS.slate,
            }}
          >
            <Icon size={14} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Tabs({ value, onChange }) {
  const { t } = useLocale();
  const tabs = [
    { key: "dashboard", label: t("tabs.dashboard") },
    { key: "cashflow", label: t("tabs.cashflow") },
    { key: "sensitivity", label: t("tabs.sensitivity") },
  ];
  return (
    <div className="flex gap-1 mb-4 p-1 rounded-xl" style={{ background: COLORS.panel, border: `1px solid ${COLORS.hairline}` }}>
      {tabs.map((t) => {
        const active = value === t.key;
        return (
          <button
            key={t.key}
            type="button"
            data-testid={`financial-tab-${t.key}`}
            aria-pressed={active}
            onClick={() => onChange(t.key)}
            className="flex-1 rf-display text-xs md:text-sm font-semibold py-2 rounded-lg transition-colors"
            style={{
              background: active ? COLORS.panelRaised : "transparent",
              color: active ? COLORS.brass : COLORS.slate,
              borderBottom: active ? `2px solid ${COLORS.brass}` : "2px solid transparent",
            }}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================
// KPI RIBBON (mode-aware)
// ============================================================
function KPIRibbon({ mode, results, leverageEnabled }) {
  const { t } = useLocale();
  const formatKpiCurrency = (n) => (isFiniteNumber(n) ? `${fmtNum(n)} ${t("units.sar")}` : "—");
  const formatKpiYears = (n) => (isFiniteNumber(n) ? `${n.toFixed(1)} ${t("units.years")}` : "—");
  const r = results;
  const noiLabel = mode === "building" ? t("kpi.noiExisting") : t("kpi.noiStabilized");
  const noiValue = mode === "building" ? r.NOI : r.stabilizedNOI;
  const yieldLabel = t("kpi.yieldOnCost");
  const yieldValue = mode === "building" ? r.netYieldOnCost : r.capRateOnCost;
  const paybackValue = mode === "building" ? r.paybackOnCost : r.simplePaybackYears;
  const irrReliability = leverageEnabled ? r.leveredIrrReliability : r.irrReliability;
  const irrIsUnreliable = irrReliability === "MULTIPLE_ROOT_RISK" || irrReliability === "OUT_OF_SOLVER_RANGE";
  const mirrValue = leverageEnabled ? r.leveredMirr : r.mirr;
  const rawIrrValue = leverageEnabled ? r.leveredIRR : r.irr;
  const irrLabel = irrIsUnreliable ? t("kpi.mirrLabel") : (leverageEnabled ? t("kpi.irrLevered") : t("kpi.irrUnlevered"));
  const irrValue = irrIsUnreliable ? mirrValue : rawIrrValue;
  const irrSub = irrIsUnreliable ? t("kpi.irrUnreliableNote") : (leverageEnabled ? t("kpi.unleveredSub", { value: fmtPct(r.irr) }) : undefined);
  const npvLabel = leverageEnabled ? t("kpi.npvLevered") : t("kpi.npvUnlevered");
  const npvValue = leverageEnabled ? r.leveredNPV : r.npv;

  return (
    <div
      className="sticky top-2 z-20 rounded-2xl p-3 mb-6"
      style={{ background: `${COLORS.panel}F2`, backdropFilter: "blur(8px)", border: `1px solid ${COLORS.hairline}` }}
      role="status"
      aria-live="polite"
      aria-atomic="false"
      aria-label={t("kpi.regionLabel")}
    >
      <div className="flex flex-wrap items-stretch gap-2">
        <KPIChip label={noiLabel} value={formatKpiCurrency(noiValue)} icon={Wallet} />
        <KPIChip label={yieldLabel} value={fmtPct(yieldValue)} icon={Percent} />
        <KPIChip label={irrLabel} value={fmtPct(irrValue)} icon={TrendingUp} accent={!irrIsUnreliable} warning={irrIsUnreliable} sub={irrSub} />
        <KPIChip label={npvLabel} value={formatKpiCurrency(npvValue)} icon={ArrowUpRight} />
        <KPIChip label={t("kpi.payback")} value={formatKpiYears(paybackValue)} icon={Calendar} />
        <div className="flex items-center justify-center px-2">
          <VerdictSeal verdict={r.verdict} metCount={r.metCount} totalCriteria={r.totalCriteria} size="small" />
        </div>
      </div>
    </div>
  );
}

function storageFailureMessage(error, fallback) {
  const key=error?.reasonCode==='RESTORE_RECOVERY_REQUIRED'?'importRecoveryRequired':error?.reasonCode==='STORAGE_COORDINATION_REQUIRED'?'coordinationRequired':error?.reasonCode==='RESTORE_STORAGE_FAILED_ROLLED_BACK'?'importRolledBack':error?.reasonCode==='RESTORE_STORAGE_CHANGED'?'importStorageChanged':error?.reasonCode==='BACKUP_DEAL_LIMIT'||error?.reasonCode==='BACKUP_SIZE_LIMIT'?'backupLimit':null;
  if(key)return {code:error.reasonCode,message_ar:arDict.savedDeals[key],message_en:enDict.savedDeals[key]};
  if (error && error.code === "STORAGE_QUOTA_EXCEEDED") {
    return { code: error.code, message_ar: error.message_ar, message_en: error.message_en };
  }
  return fallback;
}

// ============================================================
// SAVED DEALS PANEL (multi-deal persistence)
// ============================================================
const LocalWorkflowReview = React.lazy(() => import('../components/LocalWorkflowReview.jsx'));
const SavedDecisionReview = React.lazy(() => import('../components/SavedDecisionReview.jsx'));
function DealsPanel({
  storageProvider,
  open, onClose, savedDeals, dealsLoading, activeDealId, mode,
  origin, onLoadBuiltIn, onLoadDeal, onDeleteDeal, onSaveNew, onUpdateActive,
  saveNameInput, setSaveNameInput, savingInProgress: storageBusy, dealsError,
  onExportBackup, onImportBackup, backupMessage, restoreRecoveryRequired,
}) {
  const { t, locale } = useLocale();
  const [blankMode,setBlankMode] = useState(null);
  const [convertDemo,setConvertDemo] = useState(false);
  const [localReview,setLocalReview] = useState(false);
  const [reviewDeal,setReviewDeal] = useState(null);
  if (!open) return null;
  const savingInProgress=storageBusy||dealsLoading;
  const handleKeyDown = (e) => { if (e.key === "Escape") onClose(); };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
      style={{ background: "#00000099" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("savedDeals.panelTitle")}
        aria-busy={savingInProgress}
        onKeyDown={handleKeyDown}
        className="w-full md:w-[480px] max-h-[85vh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-5"
        style={{ background: COLORS.panel, border: `1px solid ${COLORS.hairline}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <span className="rf-display text-base font-bold" style={{ color: COLORS.parchment }}>{t("savedDeals.panelTitle")}</span>
          <button type="button" onClick={onClose} aria-label={t("globalApp.closePanel")} autoFocus style={{ color: COLORS.slate }}>
            <XCircle size={20} />
          </button>
        </div>

        {blankMode ? (
          <BlankStudy mode={blankMode} template={blankMode==='land'?DEFAULT_LAND_INPUTS:DEFAULT_BUILDING_INPUTS}
            onBack={()=>setBlankMode(null)} onOpen={onLoadBuiltIn} />
        ) : localReview ? (
          <React.Suspense fallback={<div role="status">{t("savedDeals.loading")}</div>}>
            <LocalWorkflowReview locale={locale} onBack={()=>setLocalReview(false)} />
          </React.Suspense>
        ) : reviewDeal ? (
          <React.Suspense fallback={<div role="status">{t("savedDeals.loading")}</div>}>
            <SavedDecisionReview key={reviewDeal.id} deal={reviewDeal} provider={storageProvider}
              locale={locale} onBack={()=>setReviewDeal(null)} />
          </React.Suspense>
        ) : <>
        <div className="flex gap-2 mb-3">
          {['building','land'].map(kind=><button key={kind} type="button" disabled={savingInProgress}
            data-testid={'new-blank-'+kind} className="flex-1 p-2 border rounded-lg text-xs"
            style={{color:COLORS.parchment,borderColor:COLORS.brassDim}} onClick={()=>setBlankMode(kind)}>
            {kind==='land' ? t('savedDeals.blankLand') : t('savedDeals.blankBuilding')}
          </button>)}
        </div>
        <button type="button" data-testid="open-workflow-review" disabled={savingInProgress}
          className="w-full mb-4 p-3 rounded-xl border text-sm font-semibold"
          style={{ color: COLORS.brass, borderColor: COLORS.hairline }} onClick={()=>setLocalReview(true)}>
          {locale==="en" ? "Review a local study or qualification file" : "مراجعة ملف دراسة أو تأهيل محليًا"}
        </button>
        <div className="text-[10px] tracking-widest mb-2" style={{ color: COLORS.brass }}>{t("savedDeals.referenceStudies")}</div>
        <div className="flex gap-2 mb-5">
          <button
            type="button"
            disabled={savingInProgress}
            onClick={() => onLoadBuiltIn("building")}
            className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs"
            style={{
              background: !activeDealId && mode === "building" ? COLORS.panelRaised : "transparent",
              border: `1px solid ${COLORS.hairline}`, color: COLORS.parchment,
            }}
          >
            <Building2 size={14} style={{ color: COLORS.brass }} /> {t("savedDeals.builtinBuilding")}
          </button>
          <button
            type="button"
            disabled={savingInProgress}
            onClick={() => onLoadBuiltIn("land")}
            className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs"
            style={{
              background: !activeDealId && mode === "land" ? COLORS.panelRaised : "transparent",
              border: `1px solid ${COLORS.hairline}`, color: COLORS.parchment,
            }}
          >
            <Landmark size={14} style={{ color: COLORS.brass }} /> {t("savedDeals.builtinLand")}
          </button>
        </div>

        <div className="text-[10px] tracking-widest mb-2" style={{ color: COLORS.brass }}>{t("savedDeals.mySavedDeals")}</div>
        {dealsLoading ? (
          <div className="text-xs mb-4" style={{ color: COLORS.slate }}>{t("savedDeals.loading")}</div>
        ) : savedDeals.length === 0 ? (
          <div className="text-xs mb-4" style={{ color: COLORS.slateDim }}>{t("savedDeals.emptyState")}</div>
        ) : (
          <div className="mb-4 flex flex-col gap-1.5">
            {savedDeals.map((d) => (
              <div
                key={d.id}
                className="flex items-center gap-2 px-3 py-2 rounded-xl"
                style={{ background: activeDealId === d.id ? COLORS.panelRaised : "transparent", border: `1px solid ${COLORS.hairline}` }}
              >
                <button type="button" disabled={savingInProgress} onClick={() => onLoadDeal(d.id)} className="flex-1 flex items-center gap-2 text-xs" style={{ color: COLORS.parchment }}>
                  {d.mode === "building" ? <Building2 size={13} style={{ color: COLORS.slate }} /> : <Landmark size={13} style={{ color: COLORS.slate }} />}
                  <span data-user-content translate="no" dir="auto">{getDealDisplayName(d, t)}</span>
                </button>
                {d.mode === "building" && <button type="button" disabled={savingInProgress||restoreRecoveryRequired}
                  data-testid="review-saved-decision" onClick={()=>setReviewDeal(d)}
                  className="shrink-0 rounded-lg border border-slate-600 px-2 py-2 text-xs text-slate-100">
                  {locale==="en"?"Review":"مراجعة"}
                </button>}
                <button type="button" disabled={savingInProgress||restoreRecoveryRequired} onClick={() => onDeleteDeal(d.id)} aria-label={t("globalApp.deleteDeal")} style={{ color: COLORS.negative }}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {dealsError ? <div data-testid="saved-deals-error" data-storage-code={dealsError.code} role="alert" className="text-[11px] mb-3" style={{ color: COLORS.negative }}>{locale === "en" ? dealsError.message_en : dealsError.message_ar}</div> : null}

        {backupMessage ? <div data-testid="saved-backup-message" data-backup-code={backupMessage.code||''} role={backupMessage.ok?'status':'alert'} className="text-[11px] mb-3" style={{ color: backupMessage.ok ? COLORS.brass : COLORS.negative }}>{locale === "en" ? backupMessage.en : backupMessage.ar}</div> : null}
        {restoreRecoveryRequired&&backupMessage?.code!=='RESTORE_RECOVERY_REQUIRED'&&dealsError?.code!=='RESTORE_RECOVERY_REQUIRED'?<p data-testid="saved-deals-recovery" role="alert" className="text-[11px] mb-3" style={{color:COLORS.negative}}>{t('savedDeals.importRecoveryRequired')}</p>:null}
        {savingInProgress?<p role="status" aria-live="polite" className="mb-3 text-xs" style={{color:COLORS.parchment}}>{t('savedDeals.storageBusy')}</p>:null}

        <Divider />
        <div className="flex gap-2 mb-3">
          <button data-testid="saved-backup-export" type="button" disabled={savingInProgress} onClick={onExportBackup} className="flex-1 px-3 py-2 rounded-lg text-xs font-medium" style={{ background: COLORS.panelRaised, color: COLORS.parchment, border: `1px solid ${COLORS.hairline}` }}>
            {t("savedDeals.exportBackup")}
          </button>
          <button data-testid="saved-backup-import-button" type="button" disabled={savingInProgress||restoreRecoveryRequired} onClick={()=>document.getElementById('saved-backup-file')?.click()} className="flex-1 px-3 py-2 rounded-lg text-xs font-medium" style={{background:COLORS.panelRaised,color:COLORS.parchment,border:`1px solid ${COLORS.hairline}`}}>{t('savedDeals.importRestore')}</button>
          <input id="saved-backup-file" data-testid="saved-backup-file" type="file" accept="application/json,.json" hidden disabled={savingInProgress||restoreRecoveryRequired} onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)onImportBackup(file);}}/>
        </div>
        <div className="text-[10px] leading-relaxed mb-3" style={{ color: COLORS.slateDim }}>{t("savedDeals.durabilityDisclosure")}</div>
        <div className="text-[10px] tracking-widest mb-2" style={{ color: COLORS.brass }}>{t("savedDeals.saveSectionTitle")}</div>
        {origin==='DEMO' && <div data-testid="demo-origin" className="text-xs mb-3" style={{color:COLORS.parchment}}>
          <p>{t('savedDeals.demoNotice')}</p>
          <label className="flex gap-2 mt-2 items-center">
            <input type="checkbox" data-testid="convert-demo" disabled={savingInProgress || restoreRecoveryRequired}
              checked={convertDemo} onChange={e=>setConvertDemo(e.target.checked)}/>
            {t('savedDeals.confirmCopy')}
          </label>
        </div>}
        {origin==='CONVERTED_DEMO' && <p data-testid="converted-origin" className="text-xs mb-2" style={{color:COLORS.parchment}}>{t('savedDeals.convertedNotice')}</p>}
        <div className="flex gap-2">
          <input
            type="text"
            value={saveNameInput}
            onChange={(e) => setSaveNameInput(e.target.value)}
            placeholder={t("savedDeals.namePlaceholder")}
            className="rf-input flex-1 px-3 py-2 text-xs rounded-lg"
            style={{ background: COLORS.panelInput, border: `1px solid ${COLORS.hairline}`, color: COLORS.parchment }}
          />
          <button
            type="button"
            onClick={()=>onSaveNew(convertDemo)}
            disabled={savingInProgress || restoreRecoveryRequired || !saveNameInput.trim()}
            className="px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5"
            style={{ background: COLORS.brass, color: COLORS.ink, opacity: savingInProgress || !saveNameInput.trim() ? 0.5 : 1 }}
          >
            <Save size={13} /> {t("savedDeals.saveButton")}
          </button>
        </div>
        {activeDealId ? (
          <button
            type="button"
            onClick={onUpdateActive}
            disabled={convertDemo||savingInProgress||restoreRecoveryRequired}
            className="w-full mt-2 px-3 py-2 rounded-lg text-xs font-medium"
            style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.brassDim}`, color: COLORS.brass }}
          >
            {t("savedDeals.updateButton")}
          </button>
        ) : null}
        <div className="text-[10px] mt-3 leading-relaxed" style={{ color: COLORS.slateDim }}>
          {t("savedDeals.saveNote")}
        </div>
        </>}
      </div>
    </div>
  );
}

// ============================================================
// APP SHELL
// ============================================================
export default function App({onAdvancedOpened=()=>{}}={}) {
  const { t, dir, locale, setLocale } = useLocale();
  const {setLinkedCase}=usePersonalCaseSession();
  // Presentation state only. The valuation and saved-deal state remains canonical.
  const [ownerView,setOwnerView]=useState(()=>new URLSearchParams(window.location.search).get('ownerView')==='advanced'?'advanced':'simple');
  const [ownerStep,setOwnerStep]=useState(0);
  // One market-study subject, shared across simple and advanced owner views.
  // Its financial inputs remain separate until an explicit reviewed bridge.
  const [ownerMarketSubject,setOwnerMarketSubject]=useState(createInitialMarketSubject);
  const [ownerMarketSummary,setOwnerMarketSummary]=useState(null);
  // The market study's rolling as-of timestamp can refresh per render.
  // Only propagate changed, user-visible summary fields; otherwise an
  // App -> market panel -> App feedback cycle can starve lazy workspaces.
  const updateOwnerMarketSummary=useCallback(next=>{
    setOwnerMarketSummary(previous=>{
      if(previous!==null&&next!==null&&JSON.stringify(previous)===JSON.stringify(next))return previous;
      return next;
    });
  },[]);
  useEffect(()=>{
    document.body.dataset.startakOwnerView=ownerView;
    document.body.dataset.startakOwnerStep=String(ownerStep);
    return ()=>{delete document.body.dataset.startakOwnerView;delete document.body.dataset.startakOwnerStep;};
  },[ownerView,ownerStep]);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);
  const [mode, setMode] = useState("building");
  const [residentialIncomeOperatingCase, setResidentialIncomeOperatingCase] = useState(null);
  const [operatingCaseMessage, setOperatingCaseMessage] = useState(null);
  const [valuationCase, setValuationCase] = useState(null);
  const [valuationEditorDraft, replaceValuationEditorDraft] = useState(null);
  const valuationEditorDraftRef = useRef(null);
  // Validate before scheduling React state. A rejected edit must not throw
  // from a render-time updater or discard an accepted edit in another group.
  const setValuationEditorDraft = (next) => {
    const value = typeof next === 'function' ? next(valuationEditorDraftRef.current) : next;
    valuationEditorDraftRef.current = value;
    replaceValuationEditorDraft(value);
    return value;
  };
  const [valuationEditorKey, setValuationEditorKey] = useState(0);
  const modeContexts = useRef({ building: { activeDealId: null, zakatCase: null }, land: { activeDealId: null, zakatCase: null } });
  const [zakatCase, setZakatCase] = useState(null);
  const [provenanceByMode,setProvenanceByMode]=useState({building:null,land:null});
  const inputProvenance=provenanceByMode[mode];
  const [rentalByMode,setRentalByMode]=useState({building:null,land:null});
  const rentalContext=rentalByMode[mode];
  // Preserve historical assumption provenance alongside deal inputs.
  const [assumptionRegistryByMode,setAssumptionRegistryByMode]=useState({building:null,land:null});
  const activeAssumptionRegistry=assumptionRegistryByMode[mode];
  const residentialIncomeAcquisitionView = useMemo(
    () => createResidentialIncomeAcquisitionViewModel(residentialIncomeOperatingCase),
    [residentialIncomeOperatingCase],
  );
  // RUNTIME REMEDIATION: single centralized storage provider instance for
  // this App instance. If neither host nor browser storage is available,
  // storageProvider stays null and every Saved Deals operation surfaces an
  // explicit, user-visible error via the existing dealsError state -- no
  // silent success (NO_SILENT_STORAGE_SUCCESS).
  const [storageProvider] = useState(() => {
    try { return createStorageProvider(); } catch (e) { return null; }
  });

  const [activeTab, setActiveTab] = useState("dashboard");
  const [buildingInputs, setBuildingInputs] = useState(
    () => createUiWorkspace({ mode: UI_MODE.BUILDING, defaultInputs: DEFAULT_BUILDING_INPUTS }).inputs,
  );
  const [buildingAssumptionModelVersion, setBuildingAssumptionModelVersion] = useState(ASSUMPTION_MODEL_VERSION.V2);
  const [landInputs, setLandInputs] = useState(
    () => createUiWorkspace({ mode: UI_MODE.LAND, defaultInputs: DEFAULT_LAND_INPUTS }).inputs,
  );
  const [landAssumptionModelVersion, setLandAssumptionModelVersion] = useState(ASSUMPTION_MODEL_VERSION.V2);

  // DEFECT REMEDIATION D1: validateEngineInputs() at the calculateInvestmentCase
  // boundary can now throw ValidationError for invalid input (DEF-002/DEF-003).
  // useMemo must not let that exception escape uncaught -- React has no default
  // error boundary for render-time throws in a memo callback, and letting it
  // escape freezes/crashes the app (confirmed empirically). We catch it here,
  // keep showing the LAST KNOWN VALID result (not a blank/broken screen), and
  // surface a clear validationError state the UI displays alongside it.
  const lastValidBuildingUiState = useRef(null);
  const lastValidLandUiState = useRef(null);
  const [buildingValidationError, setBuildingValidationError] = useState(null);
  const [landValidationError, setLandValidationError] = useState(null);

  const buildingUiState = useMemo(() => {
    try {
      const state = calculateUiInvestmentState({
        mode: UI_MODE.BUILDING,
        inputs: buildingInputs,
        assumptionModelVersion: buildingAssumptionModelVersion,
        assumptionRegistry: assumptionRegistryByMode.building,
      });
      lastValidBuildingUiState.current = state;
      if (buildingValidationError) setBuildingValidationError(null);
      return state;
    } catch (e) {
      if (e.name === 'ValidationError') {
        if (!buildingValidationError || buildingValidationError.field !== e.field || buildingValidationError.value !== e.value) setBuildingValidationError({ field: e.field, value: e.value, rule: e.rule, message_ar: e.message_ar, message_en: e.message_en });
        if (lastValidBuildingUiState.current) return lastValidBuildingUiState.current;
        const fallback = createUiWorkspace({ mode: UI_MODE.BUILDING, defaultInputs: DEFAULT_BUILDING_INPUTS });
        return calculateUiInvestmentState({ mode: UI_MODE.BUILDING, inputs: fallback.inputs, assumptionModelVersion: fallback.assumptionModelVersion });
      }
      throw e;
    }
  }, [buildingInputs, buildingAssumptionModelVersion, assumptionRegistryByMode.building]);

  const landUiState = useMemo(() => {
    try {
      const state = calculateUiInvestmentState({
        mode: UI_MODE.LAND,
        inputs: landInputs,
        assumptionModelVersion: landAssumptionModelVersion,
        assumptionRegistry: assumptionRegistryByMode.land,
      });
      lastValidLandUiState.current = state;
      if (landValidationError) setLandValidationError(null);
      return state;
    } catch (e) {
      if (e.name === 'ValidationError') {
        if (!landValidationError || landValidationError.field !== e.field || landValidationError.value !== e.value) setLandValidationError({ field: e.field, value: e.value, rule: e.rule, message_ar: e.message_ar, message_en: e.message_en });
        if (lastValidLandUiState.current) return lastValidLandUiState.current;
        const fallback = createUiWorkspace({ mode: UI_MODE.LAND, defaultInputs: DEFAULT_LAND_INPUTS });
        return calculateUiInvestmentState({ mode: UI_MODE.LAND, inputs: fallback.inputs, assumptionModelVersion: fallback.assumptionModelVersion });
      }
      throw e;
    }
  }, [landInputs, landAssumptionModelVersion, assumptionRegistryByMode.land]);

  const buildingResults = buildingUiState.results;
  const landResults = landUiState.results;
  const inputs = mode === "building" ? buildingInputs : landInputs;
  const results = mode === "building" ? buildingResults : landResults;
  const assumptionModelVersion = mode === "building" ? buildingAssumptionModelVersion : landAssumptionModelVersion;
  const activeUiState = mode === "building" ? buildingUiState : landUiState;
  const activeValidationError = mode === "building" ? buildingValidationError : landValidationError;
  const assumptionDisclosure = mode === "building" && buildingUiState.governance
    ? buildUiDisclosureViewModel({ governance: buildingUiState.governance, locale })
    : null;

  // --- Saved deals (multi-deal persistence) ---
  const [savedDeals, setSavedDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [activeDealId, setActiveDealId] = useState(null);
  const [dealsPanelOpen, setDealsPanelOpen] = useState(false);
  const [origins,setOrigins] = useState({building:'DEMO',land:'DEMO'});
  const setOrigin = (kind, origin) => setOrigins(previous=>({...previous,[kind]:origin}));
  const [saveNameInput, setSaveNameInput] = useState("");
  const [savingInProgress, setSavingInProgress] = useState(false);
  const savedOperationRef=useRef(false),restoreRecoveryRef=useRef(false);
  const [restoreRecoveryRequired,setRestoreRecoveryRequired]=useState(false);
  const [dealsError, setDealsError] = useState(null);
  const activeDealName = activeDealId ? (savedDeals.find((d) => d.id === activeDealId) || {}).name : null;
  useEffect(()=>{
    // A saved deal is the only automatic case identity. Blank/draft studies
    // remain unlinked until they are saved or manually scoped in Documents.
    setLinkedCase(activeDealId?{caseId:activeDealId,name:activeDealName||'',mode}:null);
  },[activeDealId,activeDealName,mode,setLinkedCase]);
  const switchStudyMode = (nextMode) => {
    if(savedOperationRef.current)return;
    if (nextMode === mode) return;
    modeContexts.current[mode] = { activeDealId, zakatCase };
    const context = modeContexts.current[nextMode];
    setMode(nextMode);
    setActiveDealId(context.activeDealId);
    setZakatCase(context.zakatCase);
    setOperatingCaseMessage(null);
    setActiveTab('dashboard');
  };
  const changeValuationCase = (next, appliedGroup = 'base') => {
    setValuationEditorDraft(current => rebaseValuationEditorDraft(current, appliedGroup, next));
    setValuationCase(next);
  };
  const changeValuationEditorDraft = (group, draft) => {
    try {
      setValuationEditorDraft(current => updateValuationEditorDraft(current, group, draft));
      return { ok: true };
    } catch (error) {
      return { ok: false, code: error.code || 'INVALID_VALUATION_EDITOR_DRAFT' };
    }
  };
  const financialContext = useMemo(() => ({ mode, inputs, assumptionModelVersion, zakatCase, inputProvenance, rentalContext,
    operatingCase: mode === 'building' ? residentialIncomeOperatingCase : null,
    dealName: activeDealName || inputs.projectTitle || '',
    valuationEditorDraft: mode === 'building' ? valuationEditorDraft : null,
  }), [mode, inputs, assumptionModelVersion, zakatCase, activeDealName, valuationEditorDraft,inputProvenance,rentalContext,residentialIncomeOperatingCase]);

  const valuationRuntimeState = useMemo(() => {
    if (mode !== "building") return { runtime: null, error: null };
    if (valuationCase && buildingValidationError) {
      return {
        runtime: null,
        error: { code: "LEGACY_INPUT_VALIDATION_HOLD", message: null },
      };
    }
    try {
      return {
        runtime: evaluateExistingBuildingValuation({
          caseId: activeDealId || "CURRENT-BUILDING",
          legacyInput: buildingInputs,
          legacyResult: buildingResults,
          valuationCase,
        }),
        error: null,
      };
    } catch (error) {
      return {
        runtime: null,
        error: {
          code: error && (error.reasonCode || error.name) ? (error.reasonCode || error.name) : "VALUATION_RUNTIME_ERROR",
          message: error && error.message ? error.message : null,
        },
      };
    }
  }, [mode, activeDealId, buildingInputs, buildingResults, valuationCase, buildingValidationError]);

  useEffect(() => {
    (async () => {
      try {
        const state=await initializeSavedDealsStorage(storageProvider);
        setSavedDeals(state.entries);
        if(state.recovered)setBackupMessage({ok:true,code:'INTERRUPTED_OPERATION_RECOVERED',ar:arDict.savedDeals.interruptedRecovered,en:enDict.savedDeals.interruptedRecovered});
      } catch (e) {
        if(e.reasonCode==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}
        setDealsError(storageFailureMessage(e,{code:'DEAL_INDEX_LOAD_FAILED',message_ar:'تعذر تحميل فهرس الصفقات. راجع التخزين قبل الحفظ.',message_en:'The saved-deal index could not be loaded. Review storage before saving.'}));
        try{const {entries}=await readCurrentSavedDealsIndex(storageProvider);setSavedDeals(entries);}catch{setSavedDeals([]);}
      } finally {
        setDealsLoading(false);
      }
    })();
  }, []);

  const loadBuiltIn = (builtInMode, blankWorkspace = null) => {
    if(savedOperationRef.current)return;
    if (builtInMode !== mode) modeContexts.current[mode] = { activeDealId, zakatCase };
    setMode(builtInMode);
    setSaveNameInput('');
    setOrigin(builtInMode, blankWorkspace ? 'NEW' : 'DEMO');
    setProvenanceByMode(current=>({...current,[builtInMode]:null}));
    setRentalByMode(current=>({...current,[builtInMode]:null}));
    setAssumptionRegistryByMode(current=>({...current,[builtInMode]:null}));
    if (builtInMode === UI_MODE.BUILDING) {
      const workspace = blankWorkspace ?? createUiWorkspace({ mode: UI_MODE.BUILDING, defaultInputs: DEFAULT_BUILDING_INPUTS });
      setBuildingInputs(workspace.inputs);
      setBuildingAssumptionModelVersion(workspace.assumptionModelVersion);
    } else {
      const workspace = blankWorkspace ?? createUiWorkspace({ mode: UI_MODE.LAND, defaultInputs: DEFAULT_LAND_INPUTS });
      setLandInputs(workspace.inputs);
      setLandAssumptionModelVersion(workspace.assumptionModelVersion);
    }
    if (builtInMode === UI_MODE.BUILDING) {
      setResidentialIncomeOperatingCase(null);
      setValuationCase(null);
      setValuationEditorDraft(null);
      setValuationEditorKey(key => key + 1);
    }
    setOperatingCaseMessage(null);
    setZakatCase(null);
    setActiveDealId(null);
    setActiveTab("dashboard");
    setDealsPanelOpen(false);
  };

  const loadDeal = async (id) => {
    if(savedOperationRef.current)return;
    setDealsError(null);
    try {
      const value = await readSavedDealRecord(id,storageProvider);
      if (!value) { setDealsError({ code: "DEAL_NOT_FOUND", message_ar: "تعذّر العثور على الصفقة", message_en: "The deal could not be found" }); return; }
      const record = JSON.parse(value);
      validateSavedDealRecord(record); // SDI-001: structural validation boundary -- throws SavedDealValidationError on malformed shape; caught below, mapped to the existing DEAL_LOAD_FAILED public contract
      const hydrated = hydrateUiDeal({
        record,
        defaultInputs: record.mode === UI_MODE.BUILDING ? DEFAULT_BUILDING_INPUTS : DEFAULT_LAND_INPUTS,
      });
      if (hydrated.mode !== mode) modeContexts.current[mode] = { activeDealId, zakatCase };
      setMode(hydrated.mode);
      setOrigin(hydrated.mode,workspaceOrigin(record));
      setProvenanceByMode(current=>({...current,[hydrated.mode]:record.inputProvenance||null}));
      setRentalByMode(current=>({...current,[hydrated.mode]:record.rentalContext||null}));
      setAssumptionRegistryByMode(current=>({...current,[hydrated.mode]:hydrated.assumptionRegistry}));
      if (hydrated.mode === UI_MODE.BUILDING) {
        setBuildingInputs(hydrated.inputs);
        setBuildingAssumptionModelVersion(hydrated.assumptionModelVersion);
      } else {
        setLandInputs(hydrated.inputs);
        setLandAssumptionModelVersion(hydrated.assumptionModelVersion);
      }
      if (hydrated.mode === UI_MODE.BUILDING) {
        setResidentialIncomeOperatingCase(record.operatingCase
          ? hydrateResidentialIncomeOperatingCaseSnapshot(record.operatingCase)
          : null);
        setValuationCase(valuationCaseFromSavedDeal(record));
        setValuationEditorDraft(copyValuationEditorDraft(record.valuationEditorDraft));
        setValuationEditorKey(key => key + 1);
      }
      setZakatCase(record.zakatCase ? validateUserEnteredZakatCase(record.zakatCase) : null);
      setOperatingCaseMessage(null);
      setActiveDealId(id);
      setActiveTab("dashboard");
      setDealsPanelOpen(false);
    } catch (e) {
      setDealsError({ code: "DEAL_LOAD_FAILED", message_ar: "تعذّر تحميل الصفقة", message_en: "The deal could not be loaded" });
    }
  };

  const recordWithExtensions = (record) => {
    let extended = inputProvenance ? {...record,inputProvenance} : record;
    if(rentalContext) extended={...extended,rentalContext};
    if (activeAssumptionRegistry != null) extended={...extended,assumptionRegistry:activeAssumptionRegistry};
    if (record.mode === "building" && residentialIncomeOperatingCase) {
      extended = { ...extended, operatingCase: residentialIncomeOperatingCase };
    }
    if (zakatCase) {
      extended = { ...extended, zakatCase: validateUserEnteredZakatCase(zakatCase) };
    }
    const configured = withValuationCase(extended, valuationCase);
    return record.mode === 'building' && valuationEditorDraft
      ? { ...configured, valuationEditorDraft: copyValuationEditorDraft(valuationEditorDraft) }
      : configured;
  };

  const importResidentialIncomeOperatingCase = async (file) => {
    if (!file) return;
    if (file.size > MAX_OPERATING_CASE_JSON_BYTES) {
      setOperatingCaseMessage({ ok: false, code: 'FILE_TOO_LARGE' });
      return;
    }
    try {
      const text = await file.text();
      const operatingCase = parseResidentialIncomeOperatingCaseEnvelope(text);
      setResidentialIncomeOperatingCase(operatingCase);
      setOperatingCaseMessage({ ok: true, code: 'IMPORTED' });
    } catch (error) {
      setOperatingCaseMessage({ ok: false, code: error.reasonCode || 'INVALID_OPERATING_CASE' });
    }
  };

  const exportResidentialIncomeOperatingCase = () => {
    if (!residentialIncomeOperatingCase) return;
    const envelope = buildResidentialIncomeOperatingCaseEnvelope(residentialIncomeOperatingCase);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `startak-operating-case-${residentialIncomeOperatingCase.caseId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setOperatingCaseMessage({ ok: true, code: 'EXPORTED' });
  };

  const clearResidentialIncomeOperatingCase = () => {
    setResidentialIncomeOperatingCase(null);
    setOperatingCaseMessage({ ok: true, code: 'CLEARED' });
  };

  const replaceResidentialIncomeOperatingCase = (candidate, successCode = 'UPDATED') => {
    try {
      const operatingCase = hydrateResidentialIncomeOperatingCaseSnapshot(JSON.parse(JSON.stringify(candidate)));
      setResidentialIncomeOperatingCase(operatingCase);
      setOperatingCaseMessage({ ok: true, code: successCode });
      return { ok: true, code: successCode };
    } catch (error) {
      const code = error.reasonCode || 'INVALID_OPERATING_CASE_UPDATE';
      setOperatingCaseMessage({ ok: false, code });
      return { ok: false, code };
    }
  };

  const saveIncidenceResearchCopy=async request=>{
    if(dealsLoading||savedOperationRef.current||restoreRecoveryRef.current)throw Object.assign(Error('STORAGE_BUSY_OR_RECOVERY_REQUIRED'),{code:'STORAGE_BUSY_OR_RECOVERY_REQUIRED'});
    // The request is produced by the current local review panel. No update
    // path is called and the active study is not replaced.
    const candidate=prepareAcquisitionResearchCopy({...request,id:'incidence_'+Date.now()});
    savedOperationRef.current=true;setSavingInProgress(true);
    try{const saved=await saveNewSavedDeal(candidate.record,storageProvider);setSavedDeals(saved.index);return saved;}
    catch(e){if(e.reasonCode==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}throw e;}
    finally{savedOperationRef.current=false;setSavingInProgress(false);}
  };

  const saveCurrentAsNewDeal = async (confirmCopy = false) => {
    if(dealsLoading||savedOperationRef.current||restoreRecoveryRef.current)return;
    const name = saveNameInput.trim();
    if (!name) return;
    // SDI-002: block persistence of an invalid current input state. Calls the
    // SAME canonical validator calculateInvestmentCase() uses internally,
    // independent of React state (buildingValidationError/etc. could in
    // principle be stale) -- not a second validation engine, the identical
    // function. On ValidationError, no write occurs and we return silently:
    // the existing active-validation disclosure (already visible whenever
    // this condition holds, per R6) already explains why to the user -- no
    // new error code is introduced, per this task's explicit instruction not
    // to conflate this with DEAL_SAVE_FAILED (a storage-infrastructure code).
    try { validateEngineInputs({ ...inputs, leverageEnabled: inputs.leverageEnabled }); }
    catch (e) { if (e.name === 'ValidationError') return; throw e; }
    try { validateUserEnteredZakatCase(zakatCase); }
    catch (e) {
      setBackupMessage(null);
      setDealsError({ code: e.code || "ZAKAT_CASE_INVALID", message_ar: "أكمل مبلغ الزكاة ومصدره قبل الحفظ، أو امسح مبلغ الزكاة.", message_en: "Complete the Zakat amount and its source before saving, or clear the Zakat amount." });
      return;
    }
    savedOperationRef.current=true;setSavingInProgress(true);
    setDealsError(null);setBackupMessage(null);
    try {
      const nextOrigin=originForCopy(origins[mode],confirmCopy);
      const record=recordWithExtensions(prepareNewUiDealForSave({id:"deal_"+Date.now(),name,mode,inputs,savedAt:new Date().toISOString(),workspaceOrigin:nextOrigin}));
      const {id,index:newIndex}=await saveNewSavedDeal(record,storageProvider);
      setSavedDeals(newIndex);
      setActiveDealId(id);
      setOrigin(mode,nextOrigin);
      setSaveNameInput("");
    } catch (e) {
      if(e.reasonCode==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}
      setDealsError(storageFailureMessage(e, { code: "DEAL_SAVE_FAILED", message_ar: "تعذّر الحفظ، حاول مرة أخرى", message_en: "Save failed, please try again" }));
    } finally {
      savedOperationRef.current=false;setSavingInProgress(false);
    }
  };

  const updateActiveDeal = async () => {
    if(dealsLoading||savedOperationRef.current||restoreRecoveryRef.current)return;
    if (!activeDealId) return;
    // SDI-002: same persistence-safety boundary as saveCurrentAsNewDeal above.
    try { validateEngineInputs({ ...inputs, leverageEnabled: inputs.leverageEnabled }); }
    catch (e) { if (e.name === 'ValidationError') return; throw e; }
    try { validateUserEnteredZakatCase(zakatCase); }
    catch (e) {
      setBackupMessage(null);
      setDealsError({ code: e.code || "ZAKAT_CASE_INVALID", message_ar: "أكمل مبلغ الزكاة ومصدره قبل الحفظ، أو امسح مبلغ الزكاة.", message_en: "Complete the Zakat amount and its source before saving, or clear the Zakat amount." });
      return;
    }
    savedOperationRef.current=true;setSavingInProgress(true);
    setDealsError(null);setBackupMessage(null);
    try {
      const newIndex=await updateSavedDealRecord(activeDealId,existing=>recordWithExtensions(prepareUpdatedUiDealForSave({ id: activeDealId, workspaceOrigin:workspaceOrigin(existing), name: existing ? existing.name : "صفقة", mode, inputs, savedAt: new Date().toISOString() }, assumptionModelVersion)),storageProvider);
      setSavedDeals(newIndex);
    } catch (e) {
      if(e.reasonCode==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}
      setDealsError(storageFailureMessage(e, { code: "DEAL_UPDATE_FAILED", message_ar: "تعذّر تحديث الصفقة", message_en: "The deal could not be updated" }));
    } finally {
      savedOperationRef.current=false;setSavingInProgress(false);
    }
  };

  const deleteDeal = async (id) => {
    if(dealsLoading||savedOperationRef.current||restoreRecoveryRef.current)return;
    savedOperationRef.current=true;setSavingInProgress(true);
    setDealsError(null);setBackupMessage(null);
    try {
      const newIndex=await removeSavedDealRecord(id,storageProvider);
      setSavedDeals(newIndex);
      for (const draftMode of ['building', 'land']) {
        if (modeContexts.current[draftMode].activeDealId === id) {
          modeContexts.current[draftMode] = { activeDealId: null, zakatCase: null };
          setProvenanceByMode(current=>({...current,[draftMode]:null}));
          setRentalByMode(current=>({...current,[draftMode]:null}));
          setAssumptionRegistryByMode(current=>({...current,[draftMode]:null}));
          if (draftMode === 'building' && mode !== 'building') {
            setValuationCase(null);
            setValuationEditorDraft(null);
            setValuationEditorKey(key => key + 1);
            setResidentialIncomeOperatingCase(null);
          }
        }
      }
      if (activeDealId === id) {
        setProvenanceByMode(current=>({...current,[mode]:null}));
        setRentalByMode(current=>({...current,[mode]:null}));
        setAssumptionRegistryByMode(current=>({...current,[mode]:null}));
        setActiveDealId(null);
        if (mode === 'building') {
          setResidentialIncomeOperatingCase(null);
          setOperatingCaseMessage(null);
          setValuationCase(null);
          setValuationEditorDraft(null);
          setValuationEditorKey(key => key + 1);
        }
        setZakatCase(null);
      }
    } catch (e) {
      if(e.reasonCode==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}
      setDealsError(storageFailureMessage(e, { code: "DEAL_DELETE_FAILED", message_ar: "تعذّر الحذف", message_en: "Delete failed" }));
    }finally{savedOperationRef.current=false;setSavingInProgress(false);}
  };

  const [backupMessage, setBackupMessage] = useState(null);

  const exportBackup = async () => {
    if(dealsLoading||savedOperationRef.current)return;
    savedOperationRef.current=true;setSavingInProgress(true);
    setBackupMessage(null);setDealsError(null);
    try {
      const payload = await buildCurrentExportPayload(storageProvider);
      const blob = new Blob([serializeBackup(payload)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `startak-saved-deals-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupMessage({ ok: true, ar: arDict.savedDeals.exportSuccess, en: enDict.savedDeals.exportSuccess });
    } catch (e) {
      const key=e.reasonCode==='BACKUP_SIZE_LIMIT'||e.reasonCode==='BACKUP_DEAL_LIMIT'?'backupLimit':'exportFailedCorrupt';
      setBackupMessage({ok:false,code:e.reasonCode||'BACKUP_EXPORT_FAILED',ar:arDict.savedDeals[key],en:enDict.savedDeals[key]});
    }finally{savedOperationRef.current=false;setSavingInProgress(false);}
  };

  const importBackup = async (file) => {
    if(dealsLoading||savedOperationRef.current||restoreRecoveryRef.current)return;
    savedOperationRef.current=true;setSavingInProgress(true);
    setBackupMessage(null);setDealsError(null);
    try {
      if(!Number.isSafeInteger(file.size)||file.size>MAX_BACKUP_BYTES)throw Object.assign(new Error('BACKUP_SIZE_LIMIT'),{reasonCode:'BACKUP_SIZE_LIMIT'});
      const parsed=parseBackupText(await file.text());
      const restored=await restoreBackupPayload(parsed,storageProvider);
      setSavedDeals(restored.index);
      setBackupMessage({ok:true,code:'BACKUP_RESTORED',ar:`${arDict.savedDeals.importSuccess} — أضيفت: ${restored.added}؛ موجودة مطابقة: ${restored.skipped}؛ نسخ عند التعارض: ${restored.renamed}.`,en:`${enDict.savedDeals.importSuccess} — Added: ${restored.added}; existing matches: ${restored.skipped}; conflict copies: ${restored.renamed}.`});
    } catch (e) {
      const code=e.reasonCode||'BACKUP_INVALID';
      const key=code==='RESTORE_RECOVERY_REQUIRED'?'importRecoveryRequired':code==='STORAGE_COORDINATION_REQUIRED'?'coordinationRequired':code==='RESTORE_STORAGE_FAILED_ROLLED_BACK'?'importRolledBack':code==='RESTORE_STORAGE_CHANGED'||code==='RESTORE_TARGET_OCCUPIED'?'importStorageChanged':code==='BACKUP_SIZE_LIMIT'||code==='BACKUP_DEAL_LIMIT'?'backupLimit':'importFailedInvalid';
      if(code==='RESTORE_RECOVERY_REQUIRED'){restoreRecoveryRef.current=true;setRestoreRecoveryRequired(true);}
      setBackupMessage({ok:false,code,ar:arDict.savedDeals[key],en:enDict.savedDeals[key]});
    }finally{savedOperationRef.current=false;setSavingInProgress(false);}
  };

  const resetCurrent = () => {
    if (!activeDealId) setOrigin(mode, "DEMO");
    setZakatCase(null);
    if(!activeDealId){setProvenanceByMode(current=>({...current,[mode]:null}));setRentalByMode(current=>({...current,[mode]:null}));}
    if (activeDealId) {
      loadDeal(activeDealId);
    } else if (mode === "building") {
      const workspace = createUiWorkspace({ mode: UI_MODE.BUILDING, defaultInputs: DEFAULT_BUILDING_INPUTS });
      setBuildingInputs(workspace.inputs);
      setBuildingAssumptionModelVersion(workspace.assumptionModelVersion);
      setResidentialIncomeOperatingCase(null);
      setOperatingCaseMessage(null);
      setValuationCase(null);
      setValuationEditorDraft(null);
      setValuationEditorKey(key => key + 1);
    } else {
      const workspace = createUiWorkspace({ mode: UI_MODE.LAND, defaultInputs: DEFAULT_LAND_INPUTS });
      setLandInputs(workspace.inputs);
      setLandAssumptionModelVersion(workspace.assumptionModelVersion);
    }
  };

  return (
    <div dir={dir} className="rf-root min-h-screen" style={{ background: COLORS.ink }}>
      <style>{GLOBAL_STYLE}</style>
      <style>{`
        body[data-startak-owner-view="simple"] .owner-advanced-only {display:none !important;}
        body[data-startak-owner-view="simple"] .owner-market-evidence {display:none !important;}
        body[data-startak-owner-view="simple"][data-startak-owner-step="2"] .owner-market-evidence {display:block !important;}
        body[data-startak-owner-view="advanced"] .owner-wizard {display:none !important;}
      `}</style>
      <OwnerFiveStepWizard locale={locale} step={ownerStep} onStepChange={setOwnerStep}
        mode={mode} onModeChange={switchStudyMode} inputs={inputs}
        marketSubject={ownerMarketSubject} marketSummary={ownerMarketSummary}
        onMarketSubjectChange={(key,value)=>setOwnerMarketSubject(prior=>({...prior,[key]:value}))}
        onChangeInput={(key,value)=>(mode==='building'?setBuildingInputs:setLandInputs)(prior=>({...prior,[key]:value}))}
        results={results} validationError={activeValidationError}
        onAdvanced={()=>{onAdvancedOpened();setOwnerView('advanced');}}
        onLocaleSwitch={()=>setLocale(locale==='ar-SA'?'en':'ar-SA')}
        onExitCapTextCommit={rawText=>{
          try{
            const next=applyExitCapInputText({inputs:buildingInputs,rawText,min:0.04,max:0.14});
            setBuildingInputs(next.inputs);
            return {ok:next.inputValid!==false,displayValue:next.displayValue,code:next.errorCode};
          }catch(error){return {ok:false,code:error?.code||'OPTIONAL_PERCENT_INVALID'};}
        }}
        onExitTransactionCostTextCommit={rawText=>{
          try{
            const next=applyExitTransactionCostInputText({inputs:buildingInputs,rawText,min:0,max:1});
            setBuildingInputs(next.inputs);
            return {ok:next.inputValid!==false,displayValue:next.displayValue,code:next.errorCode};
          }catch(error){return {ok:false,code:error?.code||'OPTIONAL_PERCENT_INVALID'};}
        }} />
      {ownerView==='advanced'&&<button type="button" data-testid="owner-simple-mode" onClick={()=>setOwnerView('simple')}
        className="mb-3 min-h-[44px] rounded-lg border border-amber-400 px-4 text-sm text-amber-100">
        {locale==='ar-SA'?'الوضع المبسط':'Simple mode'}
      </button>}
      <div className="max-w-7xl mx-auto px-4 py-6 md:px-8 md:py-8">
        {/* HEADER */}
        <header className="owner-advanced-only flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-[11px] tracking-[0.2em]" style={{ color: COLORS.brass }}>
              {t("app.title")} · {t("app.subtitle")}
            </div>
            <h1 className="rf-display text-2xl md:text-[28px] font-extrabold mt-1" style={{ color: COLORS.parchment }}>
              {t("app.engineName")}
            </h1>
            <p className="text-xs md:text-sm mt-1 flex items-center gap-1.5" style={{ color: COLORS.slate }}>
              <MapPin size={13} />
              <span data-user-content translate="no" dir="auto">{activeDealName ? `${activeDealName} — ${getProjectTitleDisplay(inputs.projectTitle, t)}` : getProjectTitleDisplay(inputs.projectTitle, t)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="locale-switch"
              onClick={() => setLocale(locale === "ar-SA" ? "en" : "ar-SA")}
              title={locale === "ar-SA" ? "Switch to English" : "التبديل إلى العربية"}
              aria-label={locale === "ar-SA" ? "Switch to English" : "التبديل إلى العربية"}
              className="relative p-2.5 rounded-xl text-xs font-semibold"
              style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}`, color: COLORS.slate }}
            >
              {locale === "ar-SA" ? "EN" : "ع"}
            </button>
            <ModeSwitch mode={mode} setMode={switchStudyMode} />
            <button
              type="button"
              data-testid="open-saved-deals" onClick={() => setDealsPanelOpen(true)}
              title={t("actions.savedDeals")}
              aria-label={t("actions.savedDeals")}
              className="relative p-2.5 rounded-xl"
              style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}`, color: COLORS.slate }}
            >
              <Bookmark size={16} />
              {savedDeals.length > 0 ? (
                <span
                  className="rf-num absolute -top-1 -left-1 flex items-center justify-center text-[9px] font-bold"
                  style={{ width: 15, height: 15, borderRadius: "50%", background: COLORS.brass, color: COLORS.ink }}
                >
                  {savedDeals.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={resetCurrent}
              title={activeDealId ? t("savedDeals.resetButtonTitleActive") : t("actions.reset")}
              aria-label={activeDealId ? t("savedDeals.resetButtonTitleActive") : t("actions.reset")}
              className="p-2.5 rounded-xl"
              style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}`, color: COLORS.slate }}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </header>

        <div className="owner-advanced-only">
        <DealsPanel key={JSON.stringify([dealsPanelOpen,mode,activeDealId,origins[mode]])} storageProvider={storageProvider}
          open={dealsPanelOpen}
          onClose={() => setDealsPanelOpen(false)}
          savedDeals={savedDeals}
          dealsLoading={dealsLoading}
          activeDealId={activeDealId}
          mode={mode}
          origin={origins[mode]}
          onLoadBuiltIn={loadBuiltIn}
          onLoadDeal={loadDeal}
          onDeleteDeal={deleteDeal}
          onSaveNew={saveCurrentAsNewDeal}
          onUpdateActive={updateActiveDeal}
          saveNameInput={saveNameInput}
          setSaveNameInput={setSaveNameInput}
          savingInProgress={savingInProgress}
          dealsError={dealsError}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          backupMessage={backupMessage}
          restoreRecoveryRequired={restoreRecoveryRequired}
        />

        </div>
        <div className="owner-advanced-only">
        <PersonalResearchReadinessPanel
          mode={mode}
          results={results}
          inputs={inputs}
          validationError={activeValidationError}
          locale={locale}
        />
        {activeUiState.assumptionOverrideHold ? (
          <div role="alert" data-testid="historical-assumption-override-hold"
            className="rounded-2xl mb-3 px-4 py-3"
            style={{ background: "rgba(220,80,80,0.12)", border: "1px solid rgba(220,80,80,0.4)" }}>
            <div className="text-sm font-semibold" style={{ color: "#e08080" }}>
              {locale === "en" ? "Financial approval HOLD — historical assumption override" : "تعليق الاعتماد المالي — تجاوز افتراض محفوظ"}
            </div>
            <div className="text-xs mt-1" style={{ color: COLORS.slate }}>
              {locale === "en"
                ? "The saved override is not supported by the qualified canonical decision engine. Baseline cash flows are analytical only; purchase ceilings, professional valuation issuance and transaction decisions are not authorized."
                : "تجاوز الافتراض المحفوظ غير مؤهل في محرك القرار المعتمد. التدفقات الأساسية للتحليل فقط، ولا يجوز إصدار حد شراء أو تقرير تقييم مهني أو قرار استثماري بالاعتماد عليها."}
            </div>
          </div>
        ) : null}
        <CurrentCalculationBoundary invalid={Boolean(activeValidationError)} locale={locale}>
          <KPIRibbon mode={mode} results={results} leverageEnabled={inputs.leverageEnabled} />
        </CurrentCalculationBoundary>
        {mode === UI_MODE.BUILDING ? <AssumptionDisclosureBanner disclosure={assumptionDisclosure} /> : null}

        {/* MAIN GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-5">
            <div className="flex items-center gap-2 mb-3">
              <Layers size={14} style={{ color: COLORS.brass }} />
              <span className="rf-display text-sm font-semibold" style={{ color: COLORS.parchment }}>{t("globalApp.inputsHeading")}</span>
              <span className="text-[10px]" style={{ color: COLORS.slateDim }}>— {t("globalApp.inputsNote")}</span>
            </div>
            {mode === "building" ? (
              <BuildingInputPanel
                inputs={buildingInputs}
                setInputs={setBuildingInputs}
                assumptionModelVersion={buildingAssumptionModelVersion}
                onExitCapTextCommit={(rawText) => {
                  try {
                    const next = applyExitCapInputText({ inputs: buildingInputs, rawText, min: 0.04, max: 0.14 });
                    setBuildingInputs(next.inputs);
                    return { ok: next.inputValid !== false, displayValue: next.displayValue, code: next.errorCode };
                  } catch (error) {
                    return { ok: false, code: error && error.code ? error.code : 'OPTIONAL_PERCENT_INVALID' };
                  }
                }}
                onExitTransactionCostTextCommit={(rawText) => {
                  try {
                    const next = applyExitTransactionCostInputText({ inputs: buildingInputs, rawText, min: 0, max: 1 });
                    setBuildingInputs(next.inputs);
                    return { ok: next.inputValid !== false, displayValue: next.displayValue, code: next.errorCode };
                  } catch (error) {
                    return { ok: false, code: error && error.code ? error.code : 'OPTIONAL_PERCENT_INVALID' };
                  }
                }}
              />
            ) : (
              <LandInputPanel inputs={landInputs} setInputs={setLandInputs} assumptionModelVersion={landAssumptionModelVersion} />
            )}
            <CapitalizationBasisPanel mode={mode} inputs={inputs} onChange={basis=>(mode==='building'?setBuildingInputs:setLandInputs)(current=>({...current,marketCapNoiBasis:basis}))}/>
            <RentalCalendarPanel key={`${mode}:${activeDealId||"draft"}`} mode={mode} inputs={inputs} result={results} context={rentalContext} onChange={next=>setRentalByMode(current=>({...current,[mode]:next}))}/>
            {activeValidationError?.rule==='ACQUISITION_INCIDENCE_MIGRATION_REQUIRED'?<AcquisitionIncidenceReviewPanel key={mode+':'+(activeDealId||'draft')} onSaveResearchCopy={saveIncidenceResearchCopy} record={{id:activeDealId||'unsaved-review',name:activeDealName||'',mode,inputs,workspaceOrigin:origins[mode],assumptionModelVersion,...(activeAssumptionRegistry!=null?{assumptionRegistry:activeAssumptionRegistry}:{}),...(inputProvenance?{inputProvenance}:{})}}/>:null}
            <InputProvenancePanel key={mode} mode={mode} inputs={inputs} provenance={inputProvenance} onChange={next=>setProvenanceByMode(current=>({...current,[mode]:next}))}/>
            <ZakatInputSection zakatCase={zakatCase} setZakatCase={setZakatCase} />
          </aside>

          <main className="lg:col-span-7">
            <LandDevelopmentInstitutionalNotice mode={mode} locale={locale} />
            {activeValidationError ? (
              <div className="rounded-2xl mb-3 px-4 py-3" style={{ background: "rgba(220,80,80,0.12)", border: "1px solid rgba(220,80,80,0.4)" }}>
                <div className="text-sm font-semibold" style={{ color: "#e08080" }}>{t("validationDisclosure.title")}</div>
                <div className="text-xs mt-1" style={{ color: COLORS.slate }}>{(locale === "en" ? activeValidationError.message_en : activeValidationError.message_ar)} — {t("validationDisclosure.messageSuffix")}</div>
              </div>
            ) : null}
            <Tabs value={activeTab} onChange={setActiveTab} />
            <CurrentCalculationBoundary invalid={Boolean(activeValidationError)} locale={locale}>
            {activeTab === "dashboard" && <><DashboardTab mode={mode} inputs={inputs} results={results} inputValid={!activeValidationError} /><PaybackDisclosurePanel mode={mode} results={results} locale={locale} /></>}
            {activeTab === "cashflow" && <CashFlowTab mode={mode} inputs={inputs} results={results} zakatCase={zakatCase} />}
            {activeTab === "sensitivity" && <SensitivityTab
              mode={mode}
              inputs={inputs}
              assumptionModelVersion={assumptionModelVersion}
              sensitivityReady={mode === UI_MODE.BUILDING ? activeUiState.sensitivityReady : true}
              sensitivityRenderPolicy={mode === UI_MODE.BUILDING ? activeUiState.sensitivityRenderPolicy : 'RENDER_SENSITIVITY_OUTPUTS'}
              unavailableMessage={assumptionDisclosure ? [assumptionDisclosure.exitCapNotice, assumptionDisclosure.exitTransactionCostNotice].filter(Boolean).join(' ') : null}
            />}
            </CurrentCalculationBoundary>
          </main>
        </div>

        </div>
        <div className="owner-market-evidence">
        <PropertyMarketLocationPanel
          ownerSubject={ownerMarketSubject}
          onOwnerSubjectChange={setOwnerMarketSubject}
          onOwnerMarketSummaryChange={updateOwnerMarketSummary}
          financialStudy={{
          mode,inputs,results,validationError:activeValidationError,
          dealName:activeDealName||inputs.projectTitle||''
        }} />
        </div>
        <div className="owner-advanced-only">

        <div hidden={mode !== "building"} data-testid="building-valuation-draft-container">
          <ValuationIntelligencePanel
            key={valuationEditorKey}
            locale={locale}
            valuationCase={valuationCase}
            onChangeValuationCase={changeValuationCase}
            valuationEditorDraft={valuationEditorDraft}
            onChangeValuationEditorDraft={changeValuationEditorDraft}
            hidePersonalReport
            runtime={valuationRuntimeState.runtime}
            runtimeError={valuationRuntimeState.error}
          />
        </div>
        <PersonalInvestmentResearchPanel locale={locale}
          valuationCase={mode === 'building' ? valuationCase : null}
          runtime={mode === 'building' ? valuationRuntimeState.runtime : null}
          financialContext={financialContext} />
        {mode === "land" && (
          <OwnerDatedScenarioPanel
            key={JSON.stringify(['dated-owner',activeDealId||'unsaved',inputs,assumptionModelVersion,activeValidationError])}
            locale={locale}
            projectCashflows={activeValidationError?null:results?.cashflows}
            equityCashflows={activeValidationError?null:results?.leveredCashflows}
            financialInputs={activeValidationError?null:inputs}
            assumptionModelVersion={assumptionModelVersion}
          />
        )}

        {mode === "building" ? (
          <ResidentialIncomeAcquisitionPanel
            viewModel={residentialIncomeAcquisitionView}
            t={t}
            dir={dir}
            onImportOperatingCase={importResidentialIncomeOperatingCase}
            onExportOperatingCase={exportResidentialIncomeOperatingCase}
            onClearOperatingCase={clearResidentialIncomeOperatingCase}
            onReplaceOperatingCase={replaceResidentialIncomeOperatingCase}
            operatingCaseMessage={operatingCaseMessage}
          />
        ) : null}

        {/* FOOTER */}
        <footer className="mt-10 pt-6" style={{ borderTop: `1px solid ${COLORS.hairlineSoft}` }}>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[11px] mb-3" style={{ color: COLORS.slateDim }}>
            <span>{t("globalApp.footerCurrency")}</span>
            <span>{t("globalApp.footerIrrNpv")}</span>
            <span>{t("globalApp.footerEditable")}</span>
          </div>
          <div className="text-[10px] leading-relaxed" style={{ color: COLORS.slateDim }}>
            {t("globalApp.methodologyNote")}
            {' '}<span data-testid="methodology-criteria-count">{t("globalApp.currentCriteriaCount", { count: Number.isInteger(results.totalCriteria) && !activeValidationError ? results.totalCriteria : '—' })}</span>
          </div>
        </footer>
        </div>
      </div>
    </div>
  );
}
