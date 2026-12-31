import React,{useLayoutEffect,useRef,useState} from 'react';
import {ReplacementReview,OpportunityRadar} from './ReplacementReview.jsx';
const {inspectRoster,template,MAX_BYTES}=require('../portfolio/field-roster');
const button='min-h-11 rounded border border-teal-700 px-3 py-2';
function labels(t){
 return {
  collectionReport:t('عُلّقت تسوية الدخل لمراجعة تقرير التحصيل','Income reconciliation held for collection report review'),
  collectionSource:t('اربط تقرير التحصيل بأصل دخل وكشف مكتمل','Link the report to an income asset with a complete statement'),
  registry:t('تعارض الهوية أو الصك السابق والحالي أو المخطط والقطعة. أوقف إسناد الدخل حتى المراجعة.','Identity, title history or parcel conflict. Hold income attribution for review.'),
  sharedLease:t('راجع أطراف العقد المشترك وأساس التقسيم ونصيب كل أصل من الإيجار السنوي','Review shared lease participants, allocation basis and annual rent per asset'),
  deed:t('مطابقة مرجع الصك والهوية والمساحة والتاريخ','Check deed, identity, area and date'),
  period:t('توحيد الفترة والعملة وفصل مراجع المراجعة','Align period, currency and independent references'),
  contracts:t('مطابقة العقود وبصماتها','Match lease IDs and hashes'),
  collections:t('مطابقة التحصيل والرد والأرصدة','Match collections, refunds and balances'),
  costs:t('مطابقة بنود التشغيل والاحتياطي','Match operating and reserve lines'),
  settlement:t('أرفق تسوية الدخل وأغلق الاستثناءات بمراجع مستقلة','Supply the income reconciliation and document all exceptions'),
  expenseBasis:t('طابق بند الفاتورة ونصيب الوقف وأساس أتعاب التحصيل','Check invoice lines, owner share and collection fee basis'),
  bankComponents:t('طابق إجمالي التحويل مع حصة الإيجار والضريبة والخدمات لكل سند','Reconcile gross transfers to rent, tax and services per receipt'),
  movementProof:t('راجع مطابقة كل حركة بالسند والتخصيص ومصدرها','Check each movement against its receipt, allocation and source'),
  fieldTrail:t('طابق الصك والقطعة والحق والعقود الموقعة وأصول السندات وفواتير التشغيل','Match the deed, parcel, rights, signed leases, original receipts and operating invoices'),
  leaseStatus:t('طابق المساحة والحق في التأجير وحالة كل عقد ووحداته خلال الفترة','Check area, leasing rights, contract status and units for this period'),
  balanceCutoffs:t('راجع الأرصدة وتوزيع الأقساط وتواريخ تحرير المؤجل لكل عقد','Review balances, instalment splits and release dates for each lease'),
  scheduleBinding:t('طابق الأقساط وصفحات العقد النافذ مع المطالبات وتخصيص السندات','Match active lease instalments and pages to charges and receipt allocations'),
  statementPeriod:t('طابق فترة كشف البنك وجميع حركاته وأرصدته مع سجل التحصيل','Reconcile the bank period, all movements and balances with the receipt register'),
  serviceReview:t('راجع فرق جدول الدفعات وأساس الأتعاب لكل سند','Resolve payment schedule and fee basis differences for each receipt'),
  provisionalIncome:t('استبدل إشارة البحث بدليل الدخل بعد التحقق','Verify the lead and supply the income evidence'),
  revenueGap:t('طابق الإيراد المستحق مع العقود والتحصيل والتسويات','Reconcile earned revenue with contracts, cash and adjustments'),
  expenseGap:t('فرق مصروفات التشغيل مع تقرير الفترة','Operating costs differ from period report'),
  caseId:t('مطابقة معرّف الحالة','Match case ID'),asOf:t('تاريخ القياس','Review date'),source:t('مرجع المصدر','Source'),
  sourceDate:t('تاريخ مصدر صالح حتى القياس','Source date by review'),propertyRef:t('معرّف العقار','Property ID'),
  title:t('معرّف الملكية','Title ID'),kind:t('نوع الأصل','Asset class'),use:t('الاستخدام','Use'),
  area:t('المساحة','Area'),duplicate:t('تكرار هوية','Duplicate ID'),collision:t('تعارض مع المحفظة','Portfolio conflict'),
  locationEvidence:t('دليل الموقع','Location evidence'),useEvidence:t('دليل الاستخدام','Use evidence'),
  incomeEvidence:t('دليل الدخل','Income evidence'),annualExpensesEvidence:t('المصروفات السنوية','Annual expenses'),
  actualRef:t('مرجع أداء الفترة','Period report'),valueRef:t('مرجع القيمة','Valuation reference'),
  identityChecked:t('تأكيد الهوية','Identity check'),rightsChecked:t('تأكيد الحقوق','Rights check'),
  snapshot:t('مطابقة أصل دخل','Match an income snapshot'),statement:t('إتمام كشف الحساب','Complete bank statement'),
  sales:t('يلزم سجل صفقات منفذة','Executed sales required'),overlap:t('تداخل مع عقارات التقييم','Target overlap'),
  scope:t('استكمل بيانات الأصل','Complete asset details'),invalid:t('راجع المدخلات','Check inputs'),
  size:t('حد المقارنات ١٠٠','Maximum 100 comparables'),evidence:t('أدلة المقارنات غير كافية','Insufficient evidence'),
  project:t('مراجع مشاريع ناقصة','Missing project IDs'),thin:t('أقل من خمسة مشاريع أو أيام','Under five projects or days'),
  wide:t('تشتت كبير','Wide dispersion'),unstable:t('حساسية مرتفعة لتكرار الصفقات','Sensitive to repeat sales'),
  identity:t('طابق هويات السجل وبيانات الأرض','Resolve identities and land data'),
  assumptions:t('راجع سعري المتر والخصم والمصدر','Review rates, discount and evidence'),
  plan:t('اسم فريد ومرجع صالح وحسم التعارض','Unique name, basis and no conflict')
 };
}
export function ClusterReview({balance:b,t,fmt}){
 const show=n=>n==null?'—':fmt(n);
 return <details data-market-clusters="" className="my-2 space-y-2 rounded border border-slate-700 p-3">
  <summary>{t('أثر تكرار المشروع ويوم البيع','Project and sale-day concentration')}</summary>
  <p>{t('تُجمع صفقات المشروع في اليوم نفسه بالوسيط، ثم يُعطى كل مشروع أو يوم وزنًا متساويًا. هذه مقارنة حساسية فقط.','Same-project trades on each day are collapsed by median. Projects and days then receive equal weight in separate sensitivity checks.')}</p>
  {b.reason&&<p className="text-amber-200">{labels(t)[b.reason]} {b.missing||''}</p>}
  {b.projects&&<p>{t('عدد المشاريع','Projects')} {b.projects.count} · {t('قيمة بحسب المشاريع','By project')} {show(b.projects.value)} · {t('أيام البيع','Sale days')} {b.days.count} · {t('قيمة بحسب الأيام','By day')} {show(b.days.value)}</p>}
  {b.divergencePct!==null&&<p>{t('الفرق بين أعلى وأدنى قراءة نسبة للأعلى','Spread across all three readings relative to the maximum')} {fmt(b.divergencePct)}%</p>}
 </details>;
}
function CollectionReview({review,t,show}){
 const labels={
  coverage:t('استكمل مطالبات العقد التي تخص هذا الشهر','Provide lease charges covering this month'),
  cutoff:t('ثبّت تاريخ البيانات عند نهاية الشهر وراجع تاريخ إعداد التقرير','Lock the data cutoff to month-end and check the report date'),
  dueDate:t('راجع تاريخ آخر استحقاق','Check the latest due date'),
  annual:t('راجع الأجرة السنوية في العقد','Check annual rent against the lease'),
  due:t('راجع الأقساط المستحقة والتخفيضات','Check instalments due and credits'),
  monthly:t('طابق تحصيل الشهر مع تواريخ السندات والردود','Check monthly cash against receipt and refund dates'),
  cumulative:t('راجع بداية الفترة والتحصيل التراكمي','Check the period start and cumulative cash'),
  balance:t('راجع أساس المتبقي وتخصيص الدفعات','Check the balance basis and payment allocations')
 };
 return <section data-collection-review="" className="my-2 space-y-2 rounded border border-teal-700 p-3">
  <b>{t('تدقيق التحصيل والاستحقاقات','Collections and amounts due')}</b>
  <p>{t('قراءة الدفتر بالريال حتى نهاية كل شهر. المتبقي السنوي لا يثبت تأخر السداد.','Month-end ledger amounts in SAR. An annual remainder alone does not establish arrears.')}</p>
  {review.invalid&&<p role="alert">{t('راجع بنية الصفوف والتكرار وفترة القياس وهوية العقد','Check row format, duplicates, scope and lease identity')}</p>}
  {review.rows.map(v=><div key={v.slot} data-collection-row={v.slot} className="border-t border-slate-700 pt-2">
   <b>{t('صف','Row')} {show(v.slot)} · <bdi>{v.month}</bdi> · {v.annualBasis?t('أساس سنوي','Annual basis'):t('أساس المستحق','Due basis')}</b>
   {v.errors.length>0&&<p className="text-amber-200" role="alert">{v.errors.map(k=>labels[k]).join(' · ')}</p>}
   <dl className="grid grid-cols-2 gap-2 md:grid-cols-3">
    {[[t('الأجرة السنوية','Annual rent'),v.annual],[t('المستحق خلال الفترة','Due in period'),v.due],
     [t('تحصيل الشهر بعد الرد','Net cash this month'),v.monthly],[t('صافي التحصيل التراكمي','Cumulative net cash'),v.cumulative],
     [t('المتبقي من السنوي','Annual remainder'),v.annualRemainder],[t('المستحق غير المسدد','Due and unpaid'),v.remaining],
     [t('منه متأخر','Of which overdue'),v.overdue],[t('رصيد استحقاقات سابقة','Prior unpaid dues'),v.prior]
    ].map(([label,value])=><div key={label} className="min-w-0 break-words"><dt>{label}</dt><dd><bdi>{show(value/100)}</bdi></dd></div>)}
   </dl>
  </div>)}
 </section>;
}
function blank(extended=false){
 const data=template(extended);
 if(extended==='collections')data.assets[0].collectionReports=[{
  propertyRef:null,leaseId:null,contractHash:null,sourceRef:null,currency:'SAR',periodStart:null,
  monthStart:null,monthEnd:null,dataThrough:null,generatedOn:null,dateBasis:null,latestDueDate:null,
  annualMinor:null,dueMinor:null,monthlyMinor:null,cumulativeMinor:null,remainingMinor:null,balanceBasis:null
 }];
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=extended==='collections'?'collections-intake.json':extended===true?'replacement-intake.json':'academy-field-intake.json';document.body.appendChild(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
export default function FieldRoster({assets,caseId,asOf,t,en}){
 const [state,set]=useState(null),token=useRef(0),file=useRef(null);
 useLayoutEffect(()=>{
  set(null);file.current.value='';
  return ()=>{token.current++;};
 },[assets,caseId,asOf]);
 const read=async f=>{
  const id=++token.current;set(null);
  if(!f)return;
  try{
   if(!f.size||f.size>MAX_BYTES)throw Error();
   const data=await f.text();
   if(id===token.current)set({id,data,report:inspectRoster(data,{caseId,asOf},assets)});
  }catch{if(id===token.current)set({invalid:true});}
 };
 const simulate=(slot,code,input)=>{
  const draft=JSON.parse(state.data);
  const row=slot===23?draft.taiba:draft.assets[slot-1];
  Object.assign(row.replacement.options[code],input);
  return inspectRoster(JSON.stringify(draft),{caseId,asOf},assets).cards[slot-1].replacement.options.find(p=>p.code===code);
 };
 const r=state?.report,c=r?.counts,n=labels(t);
 const show=v=>v==null?'—':new Intl.NumberFormat(en?'en-SA':'ar-SA',{maximumFractionDigits:2}).format(v);
 const reasons=keys=>keys.map(k=>n[k]??k).join(' · ');
 const head=typeof __STARTAK_BUILD_METADATA__==='undefined'?null:__STARTAK_BUILD_METADATA__.sourceCommit;
 return <details className="my-3 space-y-3 rounded border border-teal-600 p-3 text-sm leading-relaxed" data-field-roster="">
  <summary className="font-bold">{t('مطابقة الأصول الـ٢٢ وأرض طيبة','Reconcile 22 properties and Taiba land')}</summary>
  <p>{t('أدخل الحالة والتاريخ أعلاه. استعد محفظة الدخل أو أضف أصولها قبل فحص السجل. تُلغى النتيجة إذا تغيّرت المحفظة.','Enter the case and date above. Restore or add income assets first. Changing the portfolio clears this review.')}</p>
  {(!caseId||!asOf)&&<p data-roster-preflight="" role="status">{t('يمكن فحص النواقص الآن دون إدخال حالة أو تاريخ افتراضي. أعد تحميل السجل بعد إدخال بيانات القياس الفعلية للمطابقة.','Check gaps without a placeholder case or date. Reload the file after entering the actual case and review date to reconcile.')}</p>}
  <button className={button} type="button" onClick={blank}>{t('تنزيل قالب فارغ','Download blank template')}</button>
  <button className={button} type="button" data-replacement-template="" onClick={()=>blank(true)}>{t('قالب تعظيم القيمة والإحلال','Replacement study template')}</button>
  <button className={button} type="button" data-collection-template="" onClick={()=>blank('collections')}>{t('قالب تدقيق التحصيل','Collection audit template')}</button>
  <p>{t('انقل صفوف التحصيل من الأصل الأول إلى الأصل المعني فقط. أدخل مبالغ التحصيل بالهللة بعد فصل الضريبة والخدمات.','Move collection rows from the first asset to the relevant asset only. Enter rent in halalas excluding tax and services.')}</p>
  <p>{t('أضف قسم الإحلال للأصل المطلوب فقط. المبالغ بالريال والنسب من مئة. تبقى البيانات محلية.','Add replacement only to the asset under study. Use SAR and percentages out of 100. Data stays local.')}</p>
  <label className="block">{t('ملف الأكاديمية المحلي بصيغة جيسون حتى ٤ ميبيبايت','Local Academy JSON up to 4 MiB')}
   <input type="file" ref={file} accept=".json,application/json" className="block w-full min-w-0" onChange={e=>read(e.target.files[0])}/>
  </label>
  <button className={button} type="button" onClick={()=>{file.current.value='';read(null);}}>{t('مسح المطابقة','Clear reconciliation')}</button>
  {state?.invalid&&<p role="alert">{t('راجع صيغة الملف وحجمه. يلزم ٢٢ أصلًا وأرض مستقلة وخمسة بدائل.','Check file format and size. Expected 22 assets, separate land and five alternatives.')}</p>}
  {r&&<section data-roster-result="" className="space-y-2">
   <p>{t('المراجعة محلية. أرقام الصفوف تتبع ترتيب الملف. لا تثبت المراجع صحة المستند أو قيمة نهائية.','Local review in file order. References do not authenticate documents or establish final values.')}</p>
   <p>{t('نسخة الحساب','Build')} <bdi translate="no">{head?.slice(0,9)??'—'}</bdi></p>
   <div className="grid grid-cols-2 gap-2">
    {[[t('هويات متطابقة','Identified'),c.identified+'/23'],[t('مدخلات السجل المستوفاة','Roster inputs complete'),c.documented+'/23'],
     [t('أصول دخل مرتبطة','Linked income assets'),c.incomeLinks],[t('خارج السجل','Unlisted snapshots'),c.unlisted],
     [t('مقارنات اجتازت فحص التركز','Concentration checks clear'),c.marketChecks+'/23'],[t('بدائل محسوبة','Calculated plans'),c.plans+'/5']].map(([label,value])=>
     <div className="rounded bg-slate-800 p-2" key={label}>{label}<b className="block text-sm text-teal-200"><bdi>{value}</bdi></b></div>)}
   </div>
   <p data-controls-matched="">{t('مطابقة الصك وبنود الدخل عند انطباقها','Deed and applicable income controls matched')} <bdi>{r.controlsMatched}/23</bdi></p>
   <p>{t('هذه مطابقة لمدخلات الملف مع السجلات المحلية. تبقى صحة المستندات والاعتماد للمراجعة المستقلة.','Checks compare supplied records with local snapshots. Document authenticity and approval require independent review.')}</p>
   <OpportunityRadar report={r} t={t} show={show}/>
   {r.cards.map(({slot,villa,replacement,issues,proofGaps,reconciled,settlement,collectionReview,market:m})=><details key={slot} data-field-slot={slot} className="border-t border-slate-700 py-2">
    <summary className="min-h-11 cursor-pointer py-2">{slot===23?t('أرض طيبة','Taiba land'):t('الأصل ','Asset ')+slot}{villa&&t(' · فيلا سكنية',' · Residential villa')} · {reconciled?t('مطابقة حسابية','Controls matched'):t('نواقص ','Gaps ')+new Set([...issues,...proofGaps]).size}</summary>
    {villa&&<p data-villa-evidence="">{t('طابق الصك والعقد وعدد وحدات الفيلا والإيجار الشهري. يلزم فصل الأقساط عن الدخل وإثبات صفقات فلل مماثلة.','Reconcile title, lease, villa count and monthly rent. Separate instalments from income and document comparable villa sales.')}</p>}
    <p className="text-amber-200">{reasons(issues)}</p>
    {proofGaps.some(k=>!issues.includes(k))&&<p data-proof-gaps="">{t('أدلة مطلوبة','Evidence needed')} · {reasons(proofGaps.filter(k=>!issues.includes(k)))}</p>}
    {reconciled&&<p data-proof-matched="">{t('تطابقت بنود الفحص حسابيًا','Control lines match arithmetically')}</p>}
    {collectionReview&&<CollectionReview review={collectionReview} t={t} show={show}/>}
    {settlement&&<div data-operating-settlement="" className="my-2 rounded border border-teal-700 p-3">
     <b>{t('تسوية صافي الدخل التشغيلي بالريال','Operating income reconciliation in SAR')}</b>
     {settlement.trail&&<p data-field-trail="">
      {t('سندات مطابقة حسابيًا','Receipts reconciled')} {show(settlement.trail.receipts)} · {t('بنود مصروفات التشغيل','Operating cost lines')} {show(settlement.trail.expenseLines)}
      <span className="block" data-period-review="">
       {t('العقود النافذة وفق السجل','Active leases per register')} {show(settlement.trail.register.active)} / {show(settlement.trail.register.records)}
       {' · '}{t('حركات الكشف','Statement rows')} {show(settlement.trail.statementRows)}
       {' · '}{t('أقساط مرتبطة بالعقد','Linked instalments')} {show(settlement.trail.scheduleRows)}
       {' · '}{t('فروق موثّقة','Documented differences')} {show(settlement.trail.differences)}
      </span>
     </p>}
     <dl className="grid grid-cols-2 gap-2">
      {[[t('صافي التحصيل بعد الرد','Net receipts after refunds'),settlement.net],
        [t('التغير في الذمم','Change in receivables'),settlement.receivables],
        [t('التغير في المبالغ غير المخصصة','Change in unallocated cash'),settlement.advances],
        [t('صافي المطالبات','Net billings'),settlement.billed],
        ...(settlement.collections?[
         [t('إجمالي التحويلات الواردة المرتبطة','Linked gross credits'),settlement.collections.gross],
         [t('الإيجار المقبوض قبل الرد','Rent received before refunds'),settlement.collections.rent],
         [t('الضريبة ضمن التحويلات','Tax in linked credits'),settlement.collections.tax],
         [t('صافي الخدمات ضمن التحويلات','Net services in linked credits'),settlement.collections.service]
        ]:[]),
        ...(settlement.cutoffs?[
         [t('المؤجل أول الفترة','Opening deferred rent'),settlement.cutoffs.openingDeferred],
         [t('المكتسب من المؤجل السابق','Released from opening balance'),settlement.cutoffs.released],
         [t('التأجيل الجديد','New deferrals'),settlement.cutoffs.deferred],
         [t('المؤجل آخر الفترة','Closing deferred rent'),settlement.cutoffs.closingDeferred]
        ]:[]),
        [t('إيجار الفترة','Period rent'),settlement.rent],
        [t('الإيراد بعد التسوية','Reconciled revenue'),settlement.revenue],
        ...(settlement.expenseBasis?[
         [t('إجمالي بنود الفواتير','Gross invoice lines'),settlement.expenseBasis.gross],
         [t('الضريبة القابلة للاسترداد','Recoverable tax'),settlement.expenseBasis.recoverable],
         [t('ما يتحمله الغير','Borne by others'),settlement.expenseBasis.otherShare],
         [t('مصروف يخص فترة أخرى','Expense outside period'),settlement.expenseBasis.outsidePeriod],
         [t('منها أتعاب التحصيل ضمن التشغيل','Collection fees included in expenses'),settlement.expenseBasis.fees]
        ]:[]),
        [t('مصروفات التشغيل','Operating expenses'),settlement.operating],
        [t('صافي الدخل التشغيلي','Net operating income'),settlement.noi]].map(([label,amount])=>
        <div key={label} className="min-w-0 break-words"><dt>{label}</dt><dd><bdi>{show(amount/100)}</bdi></dd></div>)}
     </dl>
     <p>{t('مطابقة حسابية فقط. لا تثبت أصالة كشف البنك ولا تجيز الترحيل.','Arithmetic only. Bank authenticity and posting remain unapproved.')}</p>
    </div>}
    <p>{t('مقارنات مقبولة','Eligible sales')} {m.count} · {n[m.reason]??t('مراجعة فقط','Review only')}</p>
    {Object.entries(m.exclusions??{}).map(([k,v])=><p key={k}>{k} · {v}</p>)}
    <ReplacementReview key={state.id} simulate={(code,values)=>simulate(slot,code,values)} review={replacement} t={t} en={en} show={show}/>
    {m.ordinary!=null&&<p>{t('الوسيط / حسب المشروع / حسب اليوم بالريال','Median / project / day in SAR')} {show(m.ordinary)} / {show(m.byProject)} / {show(m.byDay)}</p>}
   </details>)}
   {r.plans.map(p=><div key={p.slot} data-field-plan={p.slot}>
    <b>{t('البديل ','Plan ')}{p.slot}</b> · {reasons(p.issues)}
    {p.results.map(v=><p key={v.price}>{v.price} · {t('صافي القيمة الحالية','NPV')} {show(v.npv)} · {t('العائد الداخلي','IRR')} {v.annualIrr==null?'—':show(v.annualIrr*100)+'%'} · {t('سعر الهدف','Target price')} {show(v.target)} · {t('سقف التفاوض','Negotiation cap')} {show(v.negotiation)}</p>)}
   </div>)}
  </section>}
 </details>;
}
