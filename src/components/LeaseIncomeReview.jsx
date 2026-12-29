import React from 'react';

function Ref({value}){
 return <bdi className="break-all" dir="auto" translate="no" data-user-content="">{value}</bdi>;
}
export default function LeaseIncomeReview({out,t,money}){
 const terms=out.terms,period=out.income?.period,cap=out.income?.indication;
 const hold={
  FREE_DATES:t('أرفق تاريخ بدء كل إعفاء ومرجعه.','Provide each exemption start and its source.'),
  FREE_OVERLAP:t('تتداخل فترات الإعفاء.','Exemption periods overlap.'),
  BREAK_STATUS:t('وثّق حالة خيار الفسخ السابق قبل حساب الدخل.','Document the past break option before estimating income.'),
  RENT_MISMATCH:t('لا يتطابق التدرّج مع الإيجار السنوي في تاريخ القياس.','Schedule does not match rent at the review date.'),
  CASH:t('تلزم مطابقة الحركات والأرصدة دون تصحيحات لاحقة.','Match movements and balances and resolve later corrections.'),
  PERIOD:t('راجع فترة المصروفات وصافي المقبوضات ومراجع المراجعة.','Check expense dates, net receipts and review references.'),
  YEAR:t('تتطلب الرسملة سنة كاملة تنتهي بتاريخ القياس.','Capitalization requires a full year through the review date.'),
  BALANCES:t('راجع الذمم والمبالغ غير المخصصة في طرفي الفترة.','Resolve opening and closing receivables and unallocated balances.'),
  STABILIZATION:t('راجع تسوية الدخل المستقر ومصدر معدل الرسملة وأساس الاحتياطي.','Review stabilized income, the rate source and reserve basis.'),
  NOI:t('تتطلب الرسملة صافي دخل مستقرًا موجبًا.','Positive stabilized income is required.')
 };
 return <>
  {out.supplementHeld&&<p className="text-amber-200">{t('استُبعد الملحق. راجع الصيغة والهوية والبصمة.','Supplement excluded. Check its structure, identity and hash.')}</p>}
  {hold[terms?.reason]&&<p className="text-amber-200">{hold[terms.reason]}</p>}
  {!!terms?.segments.length&&<details data-term-segments="">
   <summary>{t('تفصيل الفترات والمصادر','Period breakdown and sources')} ({terms.segments.length})</summary>
   {terms.segments.map(s=><div className="my-2 border-t border-slate-700 pt-2" key={s.start}>
    <bdi dir="ltr">{s.start} – {s.through}</bdi>
    <p>{t('السنوي','Annual')} {money(s.annualMinor)} · {t('للفترة','Period')} {money(s.amountMinor)}</p>
    <Ref value={s.source}/>{s.exemption&&<p>{t('إعفاء','Exemption')} · <Ref value={s.exemption}/> · <Ref value={s.dateSource}/></p>}
   </div>)}
  </details>}
  {!!terms?.options.length&&<section data-term-options="" className="space-y-2 rounded border border-slate-700 p-2">
   <h5>{t('خيارات العقد دون افتراض التنفيذ','Contract options without assumed exercise')}</h5>
   {terms.options.map(o=><div key={o.source}>
    <p>{o.type==='BREAK'?t('فسخ','Break'):t('تجديد','Renewal')} · {o.date} · <Ref value={o.source}/></p>
    <p>{t('الموعد المحسوب للإشعار','Calculated notice deadline')} {o.noticeBy} {o.noticeElapsed&&t('· انقضى','· elapsed')}</p>
    {o.rentForgoneMinor!=null&&<p>{t('إيجار قد يُفقد من يوم الفسخ حتى الانتهاء','Potential rent forgone from break date through expiry')} {money(o.rentForgoneMinor)}</p>}
    {o.renewal&&<p>{t('إيجار تمديد افتراضي ثابت','Illustrative fixed extension rent')} {money(o.renewal.totalMinor)} · <bdi dir="ltr">{o.renewal.from} – {o.renewal.through}</bdi> · <Ref value={o.renewal.quoteRef}/></p>}
   </div>)}
   {terms.renewalHeld&&<p>{t('راجع عرض التجديد ومرجعه.','Review the renewal quote and reference.')}</p>}
  </section>}
  {period&&<section className="space-y-2 rounded border border-teal-700 p-2" data-period-income="">
   <h5 className="font-semibold text-teal-200">{t('مساهمة العقد في دخل الفترة','Lease contribution to period income')}</h5>
   <dl>{[
    [t('المصروفات المنسوبة للعقد','Allocated expenses'),period.expenses],
    [t('احتياطي الإحلال','Replacement reserve'),period.reserve],
    [t('صافي الدخل قبل الاحتياطي','NOI before reserve'),period.before],
    [t('صافي الدخل بعد الاحتياطي','NOI after reserve'),period.after],
    [t('النقد بعد المصروفات والاحتياطي','Cash after expenses and reserve'),period.cashAfterCosts]
   ].map(([label,v])=><div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd>{money(v)}</dd></div>)}</dl>
   <p><Ref value={period.expenseRef}/> · <Ref value={period.reviewRef}/></p>
   {cap&&<div data-period-cap="" className="space-y-1 border-t border-teal-700 pt-2">
    <p>{t('تعديل التحصيل إلى دخل مستقر','Cash adjustment to stabilized rent')} {money(cap.cashAdjustmentMinor)}</p>
    <p>{t('الإيجار المستقر المفترض','Assumed stabilized rent')} {money(cap.effectiveRentMinor)} · <Ref value={cap.incomeRef}/></p>
    <p>{cap.basis==='BEFORE_RESERVE'?t('قبل الاحتياطي','Before reserve'):t('بعد الاحتياطي','After reserve')} · {money(cap.selectedNoi)} ÷ {cap.capRateBps/100}% · <Ref value={cap.rateRef}/></p>
    <p className="text-teal-200">{t('مؤشر رسملة افتراضي لهذا العقد وحده','Illustrative capitalization for this lease only')} {money(cap.valueMinor)}</p>
   </div>}
  </section>}
  {out.income?.reason&&out.income.reason!=='INPUTS'&&out.income.reason!=='TERMS'&&<p data-income-hold="" className="text-amber-200">{hold[out.income.reason]||t('راجع حدود المبالغ.','Review numeric limits.')}</p>}
 </>;
}
