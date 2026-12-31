'use strict';
const { assessTenant, createTenantEvidenceFact, fitCompanyCalibration, getLeaseCalibrationReadiness } = require('../tenant-intelligence');

// Ephemeral controls. No external requests, persistence or authorization.
function mountLeaseReview(host, tenants, asOf, en) {
  const t = (ar, english) => en ? english : ar;
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const panel = add(host, 'details', '');
  panel.className = 'mt-4 rounded border border-slate-700 p-3 text-sm';
  add(panel, 'summary', t('مراجعة ملاءة المستأجر', 'Tenant solvency review'));
  add(panel, 'p', t('عقد واحد لكل مستأجر. مراجعة محلية بمدخلات غير مصدّقة، ولا تمنح موافقة. أدخل حدود الصلاحية من النسخة النافذة.',
    'One lease per tenant. Local review of supplied data only. No approval. Use the effective delegation limits.'));
  const label = add(panel, 'label', t('مرجع المستأجر ', 'Tenant reference '));
  const select = add(label, 'select', '');
  select.className = 'bg-slate-900 p-2';
  add(select, 'option', t('اختر المستأجر','Select tenant')).value = '';
  tenants.forEach((row, i) => {
    const option = add(select, 'option', row.tenantRef);
    // Tenant references are user data, not translatable interface prose.
    option.setAttribute('data-user-content','');
    option.value = String(i);
    option.disabled = row.leaseIds?.length !== 1;
  });
  const fields = add(panel,'div','');
  fields.className = 'grid gap-2 mt-2 sm:grid-cols-2';
  function input(title, value, min = 1) {
    const box = add(add(fields,'label',title),'input','');
    box.className = 'block w-full bg-slate-900 rounded p-2';
    box.type = 'number';
    box.min = String(min);
    box.value = value;
    box.autocomplete = 'off';
    return box;
  }
  const years = input(t('مدة العقد بالسنوات','Lease years'),'');
  const step = input(t('الزيادة بالريال','Increase in SAR'),'0',0);
  const interval = input(t('كل كم سنة؟','Step interval in years'),'1');
  const cap = input(t('حد إجمالي العقد بالريال','Total limit in SAR'),'');
  const term = input(t('حد المدة بالسنوات','Term limit in years'),'');
  const grace = input(t('سنوات السماح الكاملة ضمن المدة','Whole rent-free years within term'),'0',0);
  const evidence = add(add(panel,'label',t('أدلة اختيارية بصيغة JSON ','Optional JSON evidence ')),'textarea','');
  evidence.className = 'block w-full bg-slate-900 p-2';
  evidence.placeholder = '{"tenantId":"…","leaseId":"…","annualRevenue":null,"tenantClass":null,"facts":[]}';
  evidence.setAttribute('translate','no'); // preserve the machine-readable JSON example
  evidence.spellcheck = false;
  evidence.autocomplete = 'off';
  const button = add(panel,'button',t('فحص العقد','Review lease'));
  button.type = 'button';
  button.className = 'mt-2 rounded border p-2';
  const output = add(panel,'output','');
  output.className = 'block mt-2 whitespace-pre-line';
  output.setAttribute('aria-live','polite');
  // Only calibration and independent validation inputs belong in this local
  // control. Holdout and reference unlock stay in the separate custodian runner.
  let profile = null, importSequence = 0, disposed = false;
  const calibrationBox = add(panel,'div','');
  calibrationBox.className = 'mt-3 border-t border-slate-700 pt-3';
  add(calibrationBox,'p',t('معايرة الشركات (للبحث الداخلي فقط)','Company calibration (internal research only)'));
  add(calibrationBox,'p',t('حمّل ملف JSON محليًا للمعايرة والتحقق فقط، 30 حالة على الأقل لكل منهما. لا ترفق الاختبار المحجوب أو مفتاح تصحيحه. لا إرسال أو حفظ ولا اعتماد.',
    'Load a local JSON file for calibration and validation only, at least 30 cases each. Never include the blind holdout or its answer key. No transmission, storage or approval.'));
  const calibrationFile = add(add(calibrationBox,'label',t('ملف المعايرة والتحقق','Calibration and validation file')),'input','');
  calibrationFile.type = 'file';
  calibrationFile.accept = '.json,application/json';
  calibrationFile.className = 'block w-full mt-2';
  const clear = add(calibrationBox,'button',t('إزالة المعايرة','Clear calibration'));
  clear.type = 'button';
  clear.className = 'mt-2 rounded border p-2';
  const calibrationStatus = add(calibrationBox,'output',t('المعايرة غير متاحة؛ الاختبار المحجوب مغلق.','Calibration unavailable; blind holdout remains closed.'));
  calibrationStatus.className = 'block mt-2 whitespace-pre-line';
  calibrationStatus.setAttribute('aria-live','polite');
  function resetCalibration() {
    importSequence++;
    profile = null;
    calibrationFile.value = '';
    output.textContent = '';
    calibrationStatus.textContent = t('المعايرة غير متاحة؛ الاختبار المحجوب مغلق.','Calibration unavailable; blind holdout remains closed.');
  }
  clear.onclick = resetCalibration;
  calibrationFile.onchange = async () => {
    const sequence = ++importSequence;
    profile = null;
    output.textContent = '';
    const file = calibrationFile.files?.[0];
    if (!file) { resetCalibration(); return; }
    calibrationStatus.textContent = t('جارٍ فحص الملف محليًا…','Checking file locally…');
    try {
      if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > 4*1024*1024) throw Error('SIZE');
      const data = JSON.parse(await file.text());
      if (disposed || sequence !== importSequence) return;
      const keys = ['training','validation','referenceDefinitionHash','referenceCustodianHash'];
      if (!data || typeof data !== 'object' || Array.isArray(data) ||
          Object.keys(data).length !== keys.length || !keys.every(k=>Object.hasOwn(data,k))) throw Error('SCHEMA');
      const candidate = fitCompanyCalibration(data);
      const readiness = getLeaseCalibrationReadiness(candidate);
      if (readiness.predictiveReady) profile = candidate;
      calibrationStatus.textContent = [
        t('المعايرة ','Calibration ') + candidate.trainingMetrics.count + t('؛ التحقق المنفصل ','; separate validation ') + candidate.validationMetrics.count,
        t('اتفاق التحقق مع التصنيف المرجعي المدخل ','Validation agreement with supplied reference class ') +
          new Intl.NumberFormat(en?'en':'ar-SA',{style:'percent',maximumFractionDigits:2}).format(candidate.validationMetrics.accuracy),
        profile ? t('ملف بحثي متاح لهذه الجلسة فقط؛ لا يُعد قبولًا.','Research profile available only for this session; not acceptance.') :
          t('لم يجتز بوابة 95%؛ المعايرة غير مفعلة.','95% gate not met; calibration remains inactive.'),
        t('لم تُتحقق أصالة الأدلة مستقلاً، ولم يُنفذ الاختبار المحجوب هنا.','Evidence authenticity is not independently verified; no blind holdout was run here.'),
      ].join('\n');
    } catch {
      if (disposed || sequence !== importSequence) return;
      profile = null;
      calibrationStatus.textContent = t('رفض الملف؛ تحقق من الفصل والمصادر والتواريخ واكتمال الأدلة. لا توجد معايرة نشطة.',
        'File rejected; check split, provenance, dates and complete evidence. No active calibration.');
    } finally {
      if (!disposed && sequence === importSequence) calibrationFile.value = '';
    }
  };
  panel.oninput = () => { output.textContent = ''; };
  select.onchange = () => {
    evidence.value = years.value = cap.value = term.value = output.textContent = '';
    interval.value = '1';
    grace.value = step.value = '0';
  };
  button.onclick = () => {
    try {
      const row = tenants[select.value];
      if (row?.leaseIds?.length !== 1 || !grace.value || !step.value || !interval.value) throw Error();
      const data = evidence.value.trim() ? JSON.parse(evidence.value) :
        { tenantId:row.tenantRef, leaseId:row.leaseIds[0], facts:[] };
      if (data.tenantId !== row.tenantRef || data.leaseId !== row.leaseIds[0] ||
          !Array.isArray(data.facts) || data.facts.length > 200) throw Error();
      const result = assessTenant({ tenantId:row.tenantRef, annualRent:row.annualContractRentSar,
        annualRevenue:data.annualRevenue, tenantClass:data.tenantClass,
        facts:data.facts.map(createTenantEvidenceFact), calibration:profile,
        lease:{ profile:'REFERENCE_V3', leaseId:data.leaseId, asOf, years:Number(years.value), stepSAR:Number(step.value),
          graceYears:Number(grace.value), openingSettlement:data.openingSettlement,
          paymentPlan:data.paymentPlan, reportedFixedSAR:data.reportedFixedSAR, unresolvedVariableBasis:data.unresolvedVariableBasis,
          stepEveryYears:Number(interval.value), reportedPoints:data.reportedPoints, itemPoints:data.itemPoints,
          limits:cap.value || term.value ? {maxTotalSAR:Number(cap.value), maxYears:Number(term.value)} : null } });
      const r = result.leaseReview;
      const fmt = v => new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(v);
      const lines = [
        t('إجمالي الإيجار الثابت بالريال ','Fixed rent SAR ') + fmt(r.nominalSAR),
        r.delegation.status === 'ESCALATE' ? t('رفع لصاحب الصلاحية ','Escalate ') +
          r.delegation.reasons.map(key => key === 'TERM' ? t('المدة','term') : t('القيمة','value')).join(' + ') :
          t('استكمال مراجعة الصلاحيات','Review remaining authority limits'),
        result.status === 'LEGAL_REVIEW_REQUIRED' ? t('مراجعة قانونية','Legal review') :
          result.status === 'HOLD_EVIDENCE' ? t('معلّق لاستكمال الأدلة','Evidence hold') : t('معلّق لمراجعة السياسة','Policy hold'),
        t('فجوات الأدلة ','Evidence gaps ') + result.evidenceGaps.length,
        t('التعارضات ','Conflicts ') + result.conflicts.length,
        t('سنوات خارج شرائح الضمان المرجعية ','Years outside reference guarantee bands ') +
          r.schedule.filter(x => x.guarantee.status === 'HOLD_POLICY').length,
      ];
      if (r.schedule[0].cashDue) {
        lines.push(t('محاكاة الدفعات بالريال شاملة الضريبة. لا تثبت السداد','Projected dues in SAR including tax. Payment unconfirmed'));
        for (const year of r.schedule) {
          lines.push(t('السنة ','Year ') + year.year + ' | ' + fmt(year.cashDue.grossSAR) +
            t(' • فرق التوقيت قبل الضريبة ',' • Net timing difference ') + fmt(year.cashDue.netSAR-year.annualSAR));
        }
      }
      if (r.opening) {
        lines.push(r.opening.originalMatched ? t('تطابقت حقول الجدول المدخل','Supplied schedule fields match') :
          t('يلزم أصل العقد وجدول الدفعات','Original lease and schedule required'));
        lines.push(r.opening.supported ? t('تطابقت مستندات الدفعات المدخلة، دون تفويض بالتحصيل','Supplied receipts match. No collection authorization') :
          t('الدفعات غير محسومة. لا تخصم الجدية ولا تصدر مطالبة آلية','Settlement unresolved. Do not apply credit or issue a demand'));
      }
      if (result.conflicts.some(x=>x.key==='openingSettlement')) lines.push(t('راجع تسوية الدفعة المقدمة قبل التحصيل','Reconcile advance before collection'));
      if (result.conflicts.some(x=>x.key==='variableRent')) lines.push(t('أساس المقابل المتغير غير محسوم','Variable basis unresolved'));
      if (r.reconciliation) lines.push(t('فرق النقاط ','Point difference ') + fmt(r.reconciliation.delta));
      if (result.score != null) lines.push(t('درجة استرشادية ','Indicative score ') + fmt(result.score));
      if (result.calibratedClass) {
        const labels = {
          TENANT_HIGH_RISK:t('مخاطر مرتفعة','High risk'),
          TENANT_ANALYTICAL_CONDITIONAL:t('مشروط تحليليًا','Analytically conditional'),
          TENANT_ANALYTICAL_FAVOURABLE:t('ملائم تحليليًا','Analytically favourable'),
        };
        lines.push(t('تصنيف المعايرة البحثي: ','Research calibration class: ') + labels[result.calibratedClass]);
        lines.push(t('لا يرفع تعليق الأدلة أو السياسة ولا يمنح أي صلاحية؛ ليس نتيجة الاختبار المحجوب.',
          'Does not clear evidence or policy holds or grant authority; not a blind-holdout result.'));
      }

      if (r.warnings.length) {
        const warningLabels = {
          CASH_SHORTFALL:t('عجز التدفق النقدي','Cash shortfall'),
          RENT_BREACH:t('تجاوز حد القدرة على الإيجار','Rent affordability breach'),
          STRESS_BREACH:t('تجاوز حد الضغط المالي','Financial stress breach'),
        };
        lines.push(t('تنبيهات التغطية والضغط ','Coverage and stress alerts ') +
          r.warnings.map(code=>warningLabels[code] || t('تنبيه يحتاج مراجعة','Alert requires review')).join(' · '));
      }
      output.textContent = lines.join('\n');
    } catch {
      output.textContent = t('تعذّر الفحص. راجع الأرقام وهوية العقد والمستأجر وتواريخ الأدلة.',
        'Review unavailable. Check amounts, lease, tenant and evidence dates.');
    }
  };
  return () => { disposed = true; importSequence++; profile = null; panel.remove(); };
}
module.exports = { mountLeaseReview };
