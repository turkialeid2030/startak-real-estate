'use strict';
const { assessTenant, createTenantEvidenceFact } = require('../tenant-intelligence');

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
  evidence.spellcheck = false;
  evidence.autocomplete = 'off';
  const button = add(panel,'button',t('فحص العقد','Review lease'));
  button.type = 'button';
  button.className = 'mt-2 rounded border p-2';
  const output = add(panel,'output','');
  output.className = 'block mt-2 whitespace-pre-line';
  output.setAttribute('aria-live','polite');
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
        facts:data.facts.map(createTenantEvidenceFact),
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
      if (r.warnings.length) lines.push(t('تنبيهات التغطية والضغط ','Coverage and stress alerts ') + r.warnings.join(' · '));
      output.textContent = lines.join('\n');
    } catch {
      output.textContent = t('تعذّر الفحص. راجع الأرقام وهوية العقد والمستأجر وتواريخ الأدلة.',
        'Review unavailable. Check amounts, lease, tenant and evidence dates.');
    }
  };
  return () => panel.remove();
}
module.exports = { mountLeaseReview };
