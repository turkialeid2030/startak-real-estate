'use strict';

const {
  FINANCIAL_TIMING_BASIS_VERSION,
  FINANCIAL_TIMING_CONVENTION,
  buildFinancialTimingBasis,
} = require('../contracts/financial-timing-basis');
const { STUDY_TYPE } = require('../contracts/study-type');

const FINANCIAL_TIMING_REPORT_SCHEMA_VERSION = 1;

const LABELS = Object.freeze({
  'ar-SA': Object.freeze({
    title: 'منهجية توقيت التدفقات والعوائد',
    initialInvestmentTiming: 'توقيت الاستثمار الأولي',
    unleveredCashflowTiming: 'توقيت التدفقات غير الممولة',
    operatingCashflowTiming: 'توقيت التدفقات التشغيلية',
    constructionCashflowTiming: 'توقيت تدفقات تكلفة الإنشاء في نموذج العائد',
    terminalValueTiming: 'توقيت القيمة النهائية',
    landDebtDrawTiming: 'توقيت سحب تمويل الأرض',
    constructionDebtDrawTiming: 'توقيت سحب تمويل الإنشاء',
    constructionInterestCapitalizationTiming: 'توقيت رسملة فوائد الإنشاء',
    npvConvention: 'منهجية صافي القيمة الحالية',
    irrConvention: 'منهجية معدل العائد الداخلي',
    datedCashflowMethod: 'تدفقات مؤرخة فعليًا',
    noDatedCashflows: 'لا — الفترات متساوية سنويًا',
    transactionAuthority: 'صلاحية المعاملة',
    noTransactionAuthority: 'لا تمنح هذه الإفصاحات أي صلاحية للمعاملة',
  }),
  en: Object.freeze({
    title: 'Cash-flow and return timing methodology',
    initialInvestmentTiming: 'Initial investment timing',
    unleveredCashflowTiming: 'Unlevered cash-flow timing',
    operatingCashflowTiming: 'Operating cash-flow timing',
    constructionCashflowTiming: 'Construction-cost timing in return model',
    terminalValueTiming: 'Terminal-value timing',
    landDebtDrawTiming: 'Land debt draw timing',
    constructionDebtDrawTiming: 'Construction debt draw timing',
    constructionInterestCapitalizationTiming: 'Construction interest capitalization timing',
    npvConvention: 'NPV convention',
    irrConvention: 'IRR convention',
    datedCashflowMethod: 'Date-specific cash flows',
    noDatedCashflows: 'No — equally spaced annual periods',
    transactionAuthority: 'Transaction authority',
    noTransactionAuthority: 'These disclosures do not grant transaction authority',
  }),
});

function normalizeLocale(locale) {
  return locale === 'en' ? 'en' : 'ar-SA';
}

function requireTimingBasis(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new TypeError('result must be an object');
  }
  const timing = result.timingBasis;
  if (!timing || typeof timing !== 'object' || Array.isArray(timing)) {
    throw new TypeError('result.timingBasis is required');
  }
  if (timing.version !== FINANCIAL_TIMING_BASIS_VERSION) {
    throw new TypeError(`Unsupported timing basis version: ${timing.version}`);
  }
  // A version label alone does not establish a consistent timing contract.
  const candidates = [STUDY_TYPE.EXISTING_BUILDING, STUDY_TYPE.LAND_DEVELOPMENT];
  const matches = candidates.filter(type => {
    const expected = buildFinancialTimingBasis(type);
    return Object.keys(expected).filter(key => key !== 'semantics').every(key => {
      const descriptor = Object.getOwnPropertyDescriptor(timing, key);
      return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.value === expected[key];
    });
  });
  if (matches.length !== 1 || (result.studyType != null && result.studyType !== matches[0])) {
    throw new TypeError('Invalid or inconsistent financial timing basis');
  }
  // Return canonical immutable data, not a caller-controlled object.
  return buildFinancialTimingBasis(matches[0]);
}

function row(code, label, value, applicable = true) {
  return Object.freeze({ code, label, value: applicable ? value : null, applicable });
}

function buildFinancialTimingBasisReportDisclosure(result, { locale = 'ar-SA' } = {}) {
  const timing = requireTimingBasis(result);
  const lang = normalizeLocale(locale);
  const labels = LABELS[lang];
  const landDevelopmentTiming = timing.constructionDebtPeriodsPerYear === 12;
  const sourceYears = result?.constructionPeriodYears;
  const isFractionalConstruction = landDevelopmentTiming &&
    typeof sourceYears === 'number' && Number.isFinite(sourceYears) && sourceYears > 0 &&
    Math.abs(sourceYears - Math.round(sourceYears)) > 1e-10;
  const fractionalConstructionReview = isFractionalConstruction ? Object.freeze({
    status:'REQUIRES_DATED_CASHFLOW_RECONCILIATION',
    inputConstructionYears:sourceYears,
    annualConstructionBuckets: Number.isInteger(result?.annualConstructionYears)
      ? result.annualConstructionYears : null,
    nominalConstructionFinanceMonths: Number.isInteger(sourceYears*12)
      ? sourceYears*12 : null,
    datedCashflowEvidenceSupplied:false,
    xirrCalculatedByThisReport:false,
    xnpvCalculatedByThisReport:false,
    professionalValuationAuthorized:false,
    note:lang==='en'
      ? 'A fractional development period cannot be treated as a validated dated-return forecast. The canonical IRR/NPV still uses annual buckets while construction financing uses monthly periods. No actual dated project cashflows or XIRR/XNPV have been verified. Obtain independently dated draw, operating and exit cashflows before relying on precise investment timing.'
      : 'مدة التطوير الكسرية لا تُثبت عائدًا مؤرخًا فعليًا. ما زال IRR/NPV الأساسي يحسب بفترات سنوية، بينما التمويل شهري. لا توجد تدفقات مشروع مؤرخة مستقلة أو XIRR/XNPV متحقق منها. يلزم جدول سحوبات وتشغيل وتخارج مؤرخ ومراجع قبل الاعتماد على دقة توقيت الاستثمار.',
  }) : null;

  const rows = [
    row('INITIAL_INVESTMENT_TIMING', labels.initialInvestmentTiming, timing.initialInvestmentTiming),
    row('UNLEVERED_CASHFLOW_TIMING', labels.unleveredCashflowTiming, timing.unleveredCashflowTiming),
    row('OPERATING_CASHFLOW_TIMING', labels.operatingCashflowTiming, timing.operatingCashflowTiming),
    row(
      'CONSTRUCTION_CASHFLOW_TIMING',
      labels.constructionCashflowTiming,
      timing.constructionCashflowTiming,
      timing.constructionCashflowTiming !== FINANCIAL_TIMING_CONVENTION.NOT_APPLICABLE,
    ),
    row('TERMINAL_VALUE_TIMING', labels.terminalValueTiming, timing.terminalValueTiming),
    row(
      'LAND_DEBT_DRAW_TIMING',
      labels.landDebtDrawTiming,
      timing.landDebtDrawTiming,
      timing.landDebtDrawTiming !== FINANCIAL_TIMING_CONVENTION.NOT_APPLICABLE,
    ),
    row(
      'CONSTRUCTION_DEBT_DRAW_TIMING',
      labels.constructionDebtDrawTiming,
      timing.constructionDebtDrawTiming,
      timing.constructionDebtDrawTiming !== FINANCIAL_TIMING_CONVENTION.NOT_APPLICABLE,
    ),
    row(
      'CONSTRUCTION_INTEREST_CAPITALIZATION_TIMING',
      labels.constructionInterestCapitalizationTiming,
      timing.constructionInterestCapitalizationTiming,
      timing.constructionInterestCapitalizationTiming !== FINANCIAL_TIMING_CONVENTION.NOT_APPLICABLE,
    ),
    row('NPV_CONVENTION', labels.npvConvention, timing.npvConvention),
    row('IRR_CONVENTION', labels.irrConvention, timing.irrConvention),
    row('DATED_CASHFLOW_METHOD', labels.datedCashflowMethod, timing.datedCashflowMethod ? 'YES' : labels.noDatedCashflows),
    ...(fractionalConstructionReview ? [row(
      'FRACTIONAL_CONSTRUCTION_RETURN_TIMING_HOLD',
      lang==='en'?'Fractional construction timing — dated return proof':'مدة الإنشاء الكسرية — إثبات العائد المؤرخ',
      fractionalConstructionReview.note
    )] : []),
    row('TRANSACTION_AUTHORITY', labels.transactionAuthority, labels.noTransactionAuthority),
  ];

  return Object.freeze({
    schemaVersion: FINANCIAL_TIMING_REPORT_SCHEMA_VERSION,
    timingBasisVersion: timing.version,
    locale: lang,
    title: labels.title,
    rows: Object.freeze(rows),
    ...(fractionalConstructionReview ? {fractionalConstructionReview} : {}),
    methodology: Object.freeze({
      initialInvestmentTiming: timing.initialInvestmentTiming,
      unleveredCashflowTiming: timing.unleveredCashflowTiming,
      operatingCashflowTiming: timing.operatingCashflowTiming,
      constructionCashflowTiming: timing.constructionCashflowTiming,
      terminalValueTiming: timing.terminalValueTiming,
      landDebtDrawTiming: timing.landDebtDrawTiming,
      constructionDebtDrawTiming: timing.constructionDebtDrawTiming,
      constructionInterestCapitalizationTiming: timing.constructionInterestCapitalizationTiming,
      constructionDebtPeriodsPerYear: timing.constructionDebtPeriodsPerYear,
      annualConstructionDebtDrawsAreAggregationOnly: timing.annualConstructionDebtDrawsAreAggregationOnly,
      npvConvention: timing.npvConvention,
      irrConvention: timing.irrConvention,
      datedCashflowMethod: timing.datedCashflowMethod,
      xnpvUsed: timing.xnpvUsed,
      xirrUsed: timing.xirrUsed,
      periodsPerYear: timing.periodsPerYear,
    }),
    reconciliationNote: (landDevelopmentTiming
      ? (lang === 'en'
        ? 'Project/equity return cash flows are annual end-of-period entries. Construction financing is a separate monthly schedule: construction principal is drawn before each month’s interest accrual and interest is capitalized monthly. Annual construction-debt rows are reporting aggregations only.'
        : 'تدفقات عائد المشروع وحقوق الملكية سنوية في نهاية الفترة. أما تمويل الإنشاء فهو جدول شهري مستقل: يُسحب أصل تمويل الإنشاء قبل احتساب فائدة الشهر، وتُرسمل الفائدة شهريًا. صفوف تمويل الإنشاء السنوية تجميعات لأغراض العرض فقط.')
      : (lang === 'en'
        ? 'The model uses equally spaced annual return periods with the initial investment at time zero and terminal value in the final hold-year entry.'
        : 'يستخدم النموذج فترات عائد سنوية متساوية، مع الاستثمار الأولي عند الزمن صفر والقيمة النهائية ضمن تدفق سنة الاحتفاظ الأخيرة.')) + (lang === 'en'
      ? ' When an exit value is calculated, the capitalization basis is forward Year-(N+1) stabilized NOI, not the final operating-year NOI. Where the monthly term-debt model is applied, interest is accrued before each monthly payment and monthly debt service is summed into model years for levered cash flows. These are methodology conventions, not evidence that financing or exit proceeds are available for a particular case.'
      : ' عند احتساب قيمة التخارج، يكون أساس الرسملة صافي الدخل التشغيلي المستقر للسنة التالية N+1، وليس دخل السنة التشغيلية الأخيرة. وعند تطبيق نموذج الدين لأجل الشهري، تُحتسب الفائدة قبل الدفعة الشهرية، وتُجمع خدمة الدين الشهرية ضمن سنوات النموذج للتدفقات الممولة. هذه منهجية حسابية ولا تثبت توافر التمويل أو متحصلات التخارج لحالة بعينها.'),
    decisionStatus: typeof result.decisionStatus === 'string' ? result.decisionStatus : null,
    analyticalResultsOnly: result.analyticalResultsOnly === true,
    transactionAuthorized: false,
    semantics: 'Report-facing methodology disclosure derived only from result.timingBasis. It does not recalculate financial outputs, supply missing evidence, approve assumptions, create a valuation opinion, or authorize a transaction.',
  });
}

module.exports = {
  FINANCIAL_TIMING_REPORT_SCHEMA_VERSION,
  buildFinancialTimingBasisReportDisclosure,
};
