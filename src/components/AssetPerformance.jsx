import {AddToPortfolio} from './PortfolioReview.jsx';
import React,{useState} from 'react';
const {reviewAsset}=require('../income/asset-performance');

function Source({children}){
 return <bdi className="break-all" data-user-content="" translate="no">{children}</bdi>;
}
export default function AssetPerformance({register,out,rows,en,t,money,List}){
 const [raw,set]=useState({}),[result,show]=useState(null);
 const f=out.forecast;
 const names={
  actual:t('الأداء المسجّل','Reported actuals'),budget:t('الموازنة','Budget'),study:t('دراسة الاستثمار','Investment study'),
  market:t('السوق','Market'),forecast:t('التوقع','Forecast'),
  HOLD:t('الاحتفاظ','Hold'),SELL:t('البيع الآن','Sell today'),REFI:t('إعادة التمويل','Refinance'),
  RENOVATE:t('الترميم','Renovate'),REHAB:t('التأهيل','Rehabilitate'),EXPAND:t('التوسعة','Expand'),REDEVELOP:t('إعادة التطوير','Redevelop')
 };
 const labels={
  market:t('مرجع النطاق السوقي','Market scope reference'),basis:t('مرجع أساس القياس الموحد','Common measurement basis'),
  ref:t('مرجع المصدر','Source reference'),date:t('تاريخ الاعتماد','Approval date'),
  revenue:t('الإيراد الفعّال','Effective revenue'),expenses:t('التشغيل شامل الصيانة','Operating expenses including maintenance'),
  maintenance:t('الصيانة ضمن التشغيل','Maintenance included above'),occupancy:t('إشغال المساحة بالأيام ٪','Area-day occupancy (%)'),
  balance:t('رصيد الدين القائم','Outstanding debt'),months:t('الأشهر المتبقية','Remaining months'),
  rate:t('معدل التمويل السنوي ٪','Annual financing rate (%)'),payoff:t('رسم السداد المبكر ٪','Prepayment fee (%)'),
  target:t('عائد الملكية المطلوب ٪','Required equity return (%)'),net:t('حصيلة البيع بعد تكاليفه وقبل الدين','Sale proceeds after costs, before debt'),
  fees:t('رسوم القرض الجديد','New loan fees'),rights:t('مرجع حقوق التنفيذ','Rights reference'),
  upfront:t('تكلفة فورية إضافية','Additional upfront cost'),cap:t('معدل رسملة التخارج ٪','Exit cap rate (%)'),
  terminal:t('صافي دخل السنة التالية للتخارج بعد الإحلال','Forward exit NOI after reserve'),
  downtime:t('إيراد مفقود أثناء الأعمال','Lost revenue during works'),operating:t('التشغيل','Operating costs'),
  reserve:t('الإحلال','Replacement reserve'),capex:t('الإنفاق الرأسمالي','Capital expenditure'),
  EXIT:t('دخل التخارج الأساسي','Baseline exit income')
 };
 const actions={
  LOSS:t('راجع أسباب غياب فائض التشغيل.','Review the operating deficit.'),
  UNMATCHED:t('استكمل مطابقة الحركات والأرصدة البنكية.','Reconcile bank movements and balances.'),
  ARREARS:t('طابق المتأخرات مع استحقاقات العقود.','Match arrears to lease charges.'),
  RECONCILE:t('سوِّ اختلاف نطاق الدخل أو المصروف مع سجل العقود.','Reconcile income or cost scope with the lease register.'),
  REVENUE:t('راجع خصومات الإيجار ومزيج الوحدات.','Review rent concessions and unit mix.'),
  OCCUPANCY:t('راجع أيام تعطّل الوحدات وخطة التأجير.','Review downtime and leasing plans.'),
  MAINTENANCE:t('طابق زيادة الصيانة مع أوامر العمل.','Match extra maintenance costs to work orders.'),
  OTHER:t('حلّل الزيادة في مصروفات التشغيل الأخرى.','Review other operating overruns.'),
  EXPIRY:t('راجع العقود المنتهية خلال 180 يومًا.','Review leases expiring within 180 days.'),
  SPACE:t('تحقق من قابلية تأجير المساحة المتاحة.','Confirm vacant space is leasable.')
 };
 const pct=v=>v==null?'—':new Intl.NumberFormat(en?'en-SA':'ar-SA',{style:'percent',maximumFractionDigits:2}).format(v);
 const edit=(path,v)=>{
  show(null);const next={...raw};let obj=next;
  for(const k of path.slice(0,-1)){
   obj[k]=Array.isArray(obj[k])?[...obj[k]]:{...obj[k]};obj=obj[k];
  }
  obj[path.at(-1)]=v;set(next);
 };
 const field=(path,k,label=labels[k])=>{
  const full=[...path,k],id=full.join('-'),text=['market','basis','ref','rights','date'].includes(k);
  return <label className="block min-w-0" key={id}>{label}
   <input data-asset-field={id} type="text" dir={text?'auto':'ltr'} maxLength={text?160:14} autoComplete="off"
    inputMode={text?'text':'decimal'} spellCheck={false} placeholder={k==='date'?'YYYY-MM-DD':undefined}
    value={full.reduce((p,key)=>p?.[key],raw)??''} onChange={e=>edit(full,e.target.value)}
    className="block w-full min-w-0 rounded border border-slate-600 bg-slate-900 p-2 text-slate-100"/>
  </label>;
 };
 const grid=(path,keys)=><div className="grid gap-2 sm:grid-cols-2">{keys.map(k=>field(path,k))}</div>;
 const strategy=raw.strategy;
 const report=result?.status==='REVIEW'?result:null,study=report?.strategies;
 return <details data-asset-performance="" className="space-y-3 rounded border border-teal-700 p-3">
  <summary className="cursor-pointer font-semibold text-teal-200">{t('إدارة الأصل بعد الاستحواذ وتعظيم القيمة','Asset performance and value creation')}</summary>
  <p><Source>{out.identity.propertyRef}</Source> · <bdi dir="ltr">{out.period.periodStart} – {out.identity.asOfDate}</bdi></p>
  <p>{t('استخدم نفس الفترة والمساحة المتاحة وأساس القياس في السجلات الثلاثة. المبالغ بالريال قبل احتياطي الإحلال. أدخل الموازنة والدراسة كما اعتمدتا في بداية الفترة أو قبلها.','Use the same period, capacity and measurement basis for all three records. Amounts in SAR before replacement reserves. Plans must have been approved by period start.')}</p>
  {grid([],['market','basis'])}
  {['actual','budget','study'].map(k=><details key={k} className="border-t border-slate-700 pt-2">
   <summary data-asset-group={k}>{names[k]}</summary>
   {field([k],'ref')}{field([k],'date',k==='actual'?t('تاريخ مراجعة الفترة المغلقة','Closed period review date'):labels.date)}
   {grid([k],['revenue','expenses','maintenance','occupancy'])}
  </details>)}
  {f&&<label className="flex items-center gap-2">
   <input type="checkbox" data-asset-enable="strategy" checked={!!strategy} onChange={e=>edit(['strategy'],e.target.checked?{}:null)}/>
   {t('مقارنة الخيارات من تاريخ القياس','Compare options from the review date')}
  </label>}
  {f&&strategy&&<>
   <p>{t('أدخل الدين القائم اليوم. عند غيابه أدخل رصيدًا صفرًا ومرجعًا. لا يخصم سعر الاستحواذ مرة أخرى.','Use actual outstanding debt. Enter zero and a reference if debt free. Acquisition cost is not charged again.')}</p>
   {grid(['strategy'],['ref','balance','months','rate','payoff','target'])}
   {['sale','refi','RENOVATE','REHAB','EXPAND','REDEVELOP'].map(k=>{
    const path=['strategy',k],title=k==='sale'?names.SELL:k==='refi'?names.REFI:names[k];
    return <div className="border-t border-slate-700 pt-2" key={k}>
     <label className="flex gap-2"><input type="checkbox" data-asset-enable={k} checked={!!strategy[k]}
      onChange={e=>edit(path,e.target.checked?{years:f.annual.map(()=>({}))}:null)}/>{title}</label>
     {strategy[k]&&(k==='sale'?grid(path,['ref','net']):k==='refi'?<>
      <p>{t('استبدال كامل للرصيد الآن دون سحب إضافي.','Replace the balance today without additional borrowing.')}</p>
      {grid(path,['ref','months','rate','payoff','fees'])}
     </>:<>
      <p>{t('أدخل إجمالي العقار بعد التغيير لكل سنة. أدرج خسارة التعطل منفصلة عن الإيراد، ولا تكرر التكلفة الفورية.','Enter whole-property forecasts after changes. Report downtime separately from revenue and exclude upfront costs from annual spending.')}</p>
      {grid(path,['ref','rights','upfront','terminal','cap'])}
      {f.annual.map((y,i)=><details key={i}>
       <summary data-asset-year={k+'-'+i}>{t('السنة حتى ','Year to ')}{y.date}</summary>
       {grid([...path,'years',i],['revenue','downtime','operating','reserve','capex'])}
      </details>)}
     </>)}
    </div>;
   })}
  </>}
  <div className="flex flex-wrap gap-2">
   <button type="button" className="rounded bg-teal-800 p-2" data-asset-run="" onClick={()=>show(reviewAsset(out,rows,raw))}>{t('راجع أداء الأصل','Review performance')}</button>
   <button type="button" className="rounded bg-slate-700 p-2" onClick={()=>{set({});show(null);}}>{t('مسح الدراسة','Clear review')}</button>
  </div>
  {result?.blockers.map(k=><p className="text-amber-200" key={k} role="alert">{t('راجع البيانات والتواريخ والمراجع في ','Check values, dates and references for ')}{names[k]??t('نطاق الدراسة','review scope')}</p>)}
  {report&&<div className="space-y-3" data-asset-result="" role="status">
   <h6 className="font-semibold text-teal-200">{t('نتائج الفترة بالريال','Closed period in SAR')}</h6>
   <List items={[
    [t('فائض التشغيل المسجّل','Reported operating surplus'),money(report.actual.noi)],
    [t('تحصيل الإيجار المطابق','Reconciled rent receipts'),money(report.cash)],
    [t('التحصيل ناقص الإيراد','Receipts less revenue'),money(report.receiptsGap)],
    [t('الإيراد ناقص استحقاق العقود','Revenue less lease accrual'),money(report.rentGap)],
    [t('فرق مصروفات التشغيل عن السجل','Operating cost difference from register'),money(report.expenseGap)]
   ]}/>
   {Object.entries(report.comparisons).map(([k,c])=><div className="border-t border-slate-700 pt-2" key={k}>
    <p className="font-semibold">{names[k]} · <Source>{c.plan.ref}</Source></p>
    <List items={[
     [t('فائض الخطة','Planned surplus'),money(c.plan.noi)],
     [t('فرق فائض التشغيل','Surplus variance'),money(c.variance)],
     [t('فرق الإيراد','Revenue variance'),money(c.revenue)],
     [t('أثر الإشغال','Occupancy effect'),money(c.occupancy)],
     [t('أثر الإيجار والمزيج','Rent and mix effect'),money(c.mix)],
     [t('فرق المصروف','Expense variance'),money(c.expenses)],
     [t('منه الصيانة','Maintenance component'),money(c.maintenance)],
     [t('بقية المصروفات','Other expenses'),money(c.other)]
    ]}/>
   </div>)}
   <p>{t('الفرق يساوي المسجّل ناقص الخطة. يفترض تحليل الإشغال ثبات المساحة. الشرطة تعني تعذّر الحساب.','Variance is reported less planned. Occupancy analysis assumes constant capacity. A dash means unavailable.')}</p>
   {report.opportunity&&<details>
    <summary>{t('مساحة متاحة وفروق التجديد','Available space and renewal gaps')}</summary>
    <p>{report.opportunity.availableSqm} {t('م² · دخل سنوي محتمل قبل الخسائر','m² · gross annual opportunity')} {money(report.opportunity.vacantPotential)}</p>
    <p>{t('فرق إيجار السنة الأولى السوقي عن إيجار العقد الحالي للمراجعة عند الانتهاء فقط.','Year-one market less current annual rent, for review at expiry only.')}</p>
    {report.opportunity.renewals.map(l=><p key={l.leaseId}><Source>{l.leaseId}</Source> · {l.expiry} · {money(l.gap)}</p>)}
   </details>}
   {report.warnings.length>0&&<details>
    <summary className="text-amber-200">{t('تنبيهات وإجراءات مراجعة','Alerts and review actions')} ({report.warnings.length})</summary>
    {report.warnings.map((w,i)=><p key={i} className="my-2">{actions[w.code]} · {names[w.group]} · <Source>{w.source}</Source></p>)}
   </details>}
   {study&&<section data-asset-options="" className="space-y-2">
    <h6 className="font-semibold text-teal-200">{t('القيمة الحالية للمالك من اليوم','Owner present value from today')}</h6>
    {study.field&&<p className="text-amber-200">{t('راجع ','Check ')}{labels[study.field]??t('افتراضات المقارنة','comparison assumptions')}</p>}
    {study.held.map(x=><p className="text-amber-200" key={x.code}>{names[x.code]} · {t('راجع ','Check ')}{labels[x.field]??t('بيانات السنوات','annual inputs')}</p>)}
    {study.options.map(o=><div className="border-t border-slate-700 pt-1" key={o.code} data-asset-option={o.code}>
     <List items={[[names[o.code],money(o.pv)]]}/>
     {!!(o.exitDeficit||o.deficits?.length||o.pv<0)&&<p className="text-amber-200">{t('راجع العجز النقدي أو كفاية حصيلة البيع.','Check cash deficits and sale coverage.')}</p>}
     <details><summary>{t('الفروق ومصدر الحساب','Differences and source')}</summary>
      <Source>{o.ref}</Source>
      <List items={[
       [t('الفرق عن الاحتفاظ','Change vs hold'),money(o.deltaHold)],
       [t('الفرق عن البيع الآن','Change vs sale today'),money(o.deltaSell)],
       [t('تسوية الدين','Debt settlement'),money(o.settlement)],
       ...(o.dcf!=null?[
        [t('تغير قيمة العقار المخصومة بعد التكاليف','Property DCF change after costs'),money(o.dcfChange)],
        [t('أثر الدخل عند التخارج','Exit income effect'),money(o.incomeEffect)],
        [t('أثر معدل الرسملة','Exit cap effect'),money(o.capEffect)],
        [t('عائد التدفق الإضافي','Incremental XIRR'),pct(o.incrementalXirr)]
       ]:[])
      ]}/>
     </details>
    </div>)}
   </section>}
   {study?.status==='REVIEW'&&<AddToPortfolio raw={raw} register={register} out={out} report={report} rows={rows} t={t}/>}
   <p>{t('المصادر مدخلة محليًا. لا تمثل النتائج اعتمادًا للتقييم أو الإنفاق أو البيع.','Local inputs. No valuation, spending or sale approval.')}</p>
   <details><summary>{t('سجل المراجعة بالهللة','Trace in halalas')}</summary>
    <pre dir="ltr" translate="no" data-user-content="" className="max-h-64 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(report,null,2)}</pre>
   </details>
  </div>}
 </details>;
}
