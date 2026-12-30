import {Confidence,Quality} from './IndicatorQuality';
import DecisionConsistency from './DecisionConsistency';
import React,{useState} from 'react';
import {PriceValueCost,Decision} from './PriceValueCost';
const {linkedReview,scope,sensitivity,routes}=require('../lifecycle/academy');
const {decisionFile}=require('../lifecycle/decision-file');
const {screenUses}=require('../lifecycle/use-screen');
const fields={
 remaining:['الأشهر المتبقية من العقد من تاريخ القياس','Contract months left from valuation'],
 renewRate:['إيجار التجديد بنفس وحدة السعر','Renewal rent in the same rate unit'],
 renewRef:['مرجع التجديد إن توفر','Renewal reference if available'],
 legalRef:['مرجع جواز الاستخدام','Permitted use reference'],
 physicalRef:['مرجع الإمكان المادي','Physical feasibility reference'],
 termsSource:['مرجع شروط الملف للربط الاختياري','Optional file terms reference'],
 propertyRef:['مرجع الأصل','Property reference'],sourceDate:['تاريخ المصدر حتى يوم القياس','Source date through measurement date'],
 kind:['نوع الأصل','Asset class'],use:['الاستخدام','Use'],source:['مرجع بيانات الأصل','Property evidence reference'],
 area:['مساحة الشراء بالمتر المربع','Acquired area in square metres'],discount:['العائد السنوي المستهدف ٪','Annual hurdle %'],
 first:['فرض سعر المتر الأول','First assumed price per square metre'],second:['فرض سعر المتر الثاني','Second assumed price per square metre'],
 limit:['سقف التفاوض للمتر من المالك إن وجد','Optional owner ceiling per square metre'],
 scenarioSource:['مرجع فروض الشراء والعائد','Acquisition and hurdle source'],
 name:['اسم البديل','Alternative name'],basis:['مرجع الفروض وبنود المصدر','Assumption and line references'],
 method:['أساس التشغيل','Operating basis'],months:['أشهر الحيازة حتى ١٢٠','Holding months up to 120'],
 delay:['أشهر قبل الإيراد','Months before revenue'],works:['التطوير والرسوم الأولية','Initial works and fees'],
 reserve:['مخصص احترازي عند الشراء','Upfront contingency'],expenses:['مصروفات سنوية ثابتة من البداية','Annual fixed costs from inception'],
 exit:['حصيلة البيع الصافية قبل الدين','Net sale proceeds before debt'],occupancy:['الإشغال أو الاستغلال ٪','Utilization %'],
 duplicate:['اسم أو مرجع مكرر','Duplicate name or reference'],conflict:['تعارض في المصدر','Source conflict'],
 price:['سعر المتر المفترض','Assumed unit price'],range:['راجع نطاق الأرقام','Review numeric bounds'],
 land:['أرض','Land'],warehouse:['مستودع','Warehouse'],hotel:['فندق','Hotel'],station:['محطة','Station'],
 villa:['فيلا سكنية','Residential villa'],complex:['مجمع','Complex'],commercial:['تجاري','Commercial'],
 lease:['تأجير بالمتر','Area lease'],pallet:['تشغيل بالطبلية','Pallet operations'],room:['غرف فندقية','Rooms'],
 litre:['هامش الوقود','Fuel contribution'],unit:['تأجير وحدات','Unit leases'],sale:['تطوير وبيع','Development for sale']
};
const units={
 lease:[['المساحة التأجيرية','Rentable area'],['ريال للمتر سنويًا','SAR per square metre per year']],
 pallet:[['عدد مواقع الطبالي','Pallet positions'],['ريال للطبلية شهريًا','SAR per pallet per month']],
 room:[['عدد الغرف','Rooms'],['ريال للغرفة في الليلة','SAR per room night']],
 litre:[['لترات شهريًا','Monthly litres'],['هامش اللتر بالريال','SAR margin per litre']],
 unit:[['عدد الوحدات','Units'],['ريال للوحدة شهريًا','SAR per unit per month']]
};
const grid='grid gap-3 my-3 sm:grid-cols-2 lg:grid-cols-3';
const style='w-full min-w-0 rounded bg-slate-800 p-2';
export default function AcademyStudy({record,study,asset,deal,packet,en,fmt,download}){
 const t=(ar,english)=>en?english:ar;
 const [meta,setMeta]=useState({discount:12}),[plans,setPlans]=useState(()=>Array.from({length:5},()=>({})));
 const [run,setRun]=useState(null);
 const report=run?.record===record?run.result:null;
 const setReport=result=>setRun(result?{record,result}:null);
 const [snapshot,setSnapshot]=useState(null);
 const x={...meta,recordBasis:require('../lifecycle/report-tables').basis(record,study,asset),caseId:record.caseId,propertyRef:record.propertyRef,asOf:record.asOf};
 const current=snapshot?.report===report&&snapshot.record===record?snapshot:null;
 function assemble(){
  try{setSnapshot({record,report,file:decisionFile(record,x,plans,record.caseId)});}
  catch{setSnapshot({record,report,file:null});}
 }
 const issues=scope(x);
 function edit(k,v,i){
  setReport(null);setSnapshot(null);
  if(i===undefined){
   if(k==='kind'||k==='source'||k==='use'||k==='sourceDate'){
    setPlans(plans.map(()=>({})));
    const {source,use,kind,sourceDate}=meta;
    setMeta({source,use,kind,sourceDate,discount:12,[k]:v});
   }else setMeta({...meta,[k]:v});
  }else setPlans(plans.map((p,j)=>i!==j?p:k==='method'?{name:p.name,method:v,conflict:p.conflict}:{...p,[k]:v}));
 }
 function input(k,i,opts){
  const p=i===undefined?meta:plans[i];
  const unit=units[p.method];
  const label=k==='capacity'?unit[0]:k==='rate'?unit[1]:fields[k];
  const type=['renewRef','legalRef','physicalRef','termsSource','source','name','basis','scenarioSource','use'].includes(k)?'text':k==='sourceDate'?'date':'number';
  const props={'data-academy':k,value:p[k]??'',className:style};
  return <label key={k} className="min-w-0">{t(...label)}
   {opts?<select {...props} onChange={e=>edit(k,e.target.value,i)}><option value="">—</option>
    {opts.map(v=><option value={v} key={v}>{t(...fields[v])}</option>)}</select>:
    <input {...props} autoComplete="off" type={type} maxLength={160} step="any" onChange={e=>edit(k,type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value,i)}/>}
  </label>;
 }
 function reasons(keys,p){
  return keys.map(k=>t(...(k==='capacity'||k==='rate'?units[p.method][k==='rate'?1:0]:fields[k]))).join(' · ');
 }
 const irr=r=>r.annualIrr===null?t('غير محسوم','Unresolved'):fmt(100*r.annualIrr)+'%';
 return <details data-academy-study="" className="rounded-xl border border-teal-700 p-3">
  <summary className="font-bold">{t('دراسة الاستثمار ومقارنة البدائل','Investment study and alternatives')}</summary>
  <p>{t('ثبت مرجع الأصل وتاريخ القياس أعلاه. حقول المقارنة مؤقتة ولا تُحفظ. تغيير الهوية أو المصدر أو الاستخدام يمسح الفروض.','Set the reference and date above. Temporary assumptions reset on identity, source or use changes and are not saved.')}</p>
  <div className={grid}>{input('kind',undefined,Object.keys(routes))}{['use','source','sourceDate'].map(k=>input(k))}</div>
  {issues.length?<p role="status">{reasons(issues)}</p>:<>
   <h4>{t('بيانات ملف الأصل المدخلة دون مصادقة','Unverified property file entries')}</h4>
   <p>{t('غياب العقد لا يثبت الشغور. القسط ليس إيجارًا سنويًا وسعر العرض لا يثبت صفقة.','Missing leases do not establish vacancy. Instalments are not annual rent. Asking prices do not prove sales.')}</p>
   <p>{t('عقود مدخلة','Entered leases')} {record.leases.length} · {t('أشهر مرصودة','Observed months')} {asset?.observed?.count??'—'}</p>
   <p>{t('من دراسة الحيازة المنفصلة أدناه، القرض وفرق تكلفة التطوير والمتاح للشراكة','Separate holding study below, loan, cost variance and partnership cash')} · {fmt(study?.loan)} · {fmt(study?.bridge.variance)} · {fmt(deal?.available)}</p>
   <p>{packet?t('راجع أسباب التعليق في نتيجة الملف أدناه','Review file holds below'):t('ملف الحيازة أو الشراكة غير مكتمل','Holding or partnership incomplete')}</p>
   <h4>{t('فروض مستقلة بالريال قبل التمويل والضريبة','Independent assumptions in SAR before debt and tax')}</h4>
   <p>{t('سعر الشراء للمتر من مساحة الأرض. النشاط من الطاقة التشغيلية. التدفقات شهرية ثابتة والبيع في الشهر الأخير. لا قيمة نهائية ولا قرار شراء.','Acquisition uses land area. Operations use capacity. Flat monthly flows and final month sale. No final valuation or purchase decision.')}</p>
   {x.kind==='villa'&&<p data-villa-guidance="">{t('أدخل عدد الفلل القابلة للتأجير كوحدات مستقلة وإيجار الفيلا الشهري قبل تطبيق الإشغال. لا تستخدم مبلغ الدفعة أو إيجار المتر.','Enter the number of rentable villas and monthly rent per villa before occupancy. Do not enter an instalment or a rate per square metre.')}</p>}
   <div className={grid}>{['scenarioSource','area','discount','first','second','limit','termsSource'].map(k=>input(k))}</div>
   <PriceValueCost x={x} packet={packet} report={report} plans={plans} change={v=>edit("market",v)} en={en} fmt={fmt}/>
   {plans.map((p,i)=><details key={i} data-plan={i} className="border-t border-slate-600 py-2">
    <summary>{t('بديل','Alternative')} {i+1} · <bdi data-user-content="" translate="no">{p.name}</bdi></summary>
    <div className={grid}>{input('name',i)}{input('method',i,routes[x.kind])}{input('basis',i)}{input('legalRef',i)}{input('physicalRef',i)}
     {units[p.method]&&['capacity','rate','occupancy'].map(k=>input(k,i))}
     {['months','delay','works','reserve','expenses','exit'].map(k=>input(k,i))}</div>
    {['lease','unit'].includes(p.method)&&<fieldset>
     <legend>{t('حساسية التجديد','Renewal sensitivity')}</legend>
     <p>{t('الأساس استمرار الإيجار الحالي. يتغير السعر بعد آخر شهر تعاقدي مع ثبات الإشغال والمصروفات. غياب المرجع يبقي التجديد افتراضًا.','Base rent stays flat. After expiry only the rate changes, with fixed occupancy and costs. Unreferenced renewal remains hypothetical.')}</p>
     <div className={grid}>{input('remaining',i)}{p.remaining!=null&&p.remaining<p.months&&[input('renewRate',i),input('renewRef',i)]}</div>
    </fieldset>}
    <label><input type="checkbox" checked={!!p.conflict} onChange={e=>edit('conflict',e.target.checked,i)}/> {t('تعارض غير محسوم يوقف هذا البديل','Unresolved conflict holds this alternative')}</label>
   </details>)}
   <button type="button" data-compare="" className="rounded bg-teal-800 p-2" onClick={()=>setReport(screenUses(x,plans))}>{t('مقارنة الفروض','Compare assumptions')}</button>
   {report&&<div data-results=""><UseScreen {...{report,plans,t,fmt}}/>
    <section className="my-3 rounded border border-teal-700 p-3 break-words" data-testid="property-decision">
     <h4 className="font-bold">{t('ملخص قرار العقار','Property decision summary')}</h4>
     <p>{t('يتطلب دراسة حيازة مكتملة ومرجعًا لشروط الربط. تبقى فروض البدائل منفصلة عن نتائج الحيازة.','Complete the holding study and cite the linked terms. Alternative assumptions stay separate from holding results.')}</p>
     <button type="button" className="my-2 rounded bg-teal-800 p-2" onClick={assemble}>{t('تجميع للمراجعة','Assemble for review')}</button>
     {current&&!current.file&&<p role="status">{t('تعذر الربط. تحقق من مرجع الشروط والهوية وتاريخ القياس ومدخلات الحيازة والشراكة.','Check the terms reference, identity, measurement date, holding and partnership inputs.')}</p>}
     {current?.file&&<DecisionSummary file={current.file} {...{t,fmt,download}}/>}
    </section>{report.rows.map((row,i)=><section key={i} className="my-3 rounded bg-slate-950 p-3 break-words">
    <strong>{i+1} · <bdi data-user-content="" translate="no">{plans[i].name}</bdi></strong>
    {row.issues.length>0?<p>{t('معلق','Held')} · {reasons(row.issues,plans[i])}</p>:row.results.map((r,j)=>
     r.issues.length?<p key={j}>{j+1} · {reasons(r.issues)}</p>:<Results key={j} {...{r,x,p:plans[i],t,fmt,irr,record}}/>)}
   </section>)}</div>}
  </>}
 </details>;
}
function Results({r,x,p,t,fmt,irr,record}){
 const linked=linkedReview(x,p,r.price,record);
 const [stress,show]=useState(null);
 return <div className="my-3 border-t border-slate-600 py-2" data-price-result="">
  <p><bdi data-user-content="" translate="no">{x.source}</bdi> · {x.sourceDate} · <bdi data-user-content="" translate="no">{x.scenarioSource}</bdi> · <bdi data-user-content="" translate="no">{p.basis}</bdi></p>
  <p>{t('سعر المتر × المساحة','Unit price × area')} · {fmt(r.price)} × {fmt(x.area)} = {fmt(r.initial)}</p>
  <p>{t('تكاليف أولية مع المخصص','Initial costs including contingency')} {fmt(r.cost)} · {t('دخل سنة تشغيل كاملة قبل المصروفات','Full operating year before expenses')} {fmt(r.revenue)}</p>
  <p>{t('العائد الداخلي السنوي','Annual IRR')} {irr(r)} · {t('صافي القيمة الحالية عند','NPV at')} {fmt(x.discount)}% · {fmt(r.npv)}</p>
  <p>{t('حد المتر عند صافي قيمة صفرية','Maximum unit price at zero NPV')} {r.target===null?t('لا يوجد سعر موجب مجدٍ','No feasible positive price'):fmt(r.target)}
   {' · '}{t('سقف التفاوض المدخل','Entered negotiation ceiling')} {fmt(r.negotiation)}</p>
  <Decision data={r.decision} t={t} fmt={fmt}/>
  {x.termsSource&&<details><summary>{t('ربط فروض الرسملة والتمويل والشراكة','Linked capitalization, financing and partnership assumptions')}</summary>
   <p>{x.termsSource} · {t('الشرطة تعني بيانات غير مكتملة أو طريقة غير منطبقة.','Dash indicates missing terms or inapplicable method.')}</p>
   <p>{t('مؤشر دخل التأجير بمعدل رسملة الملف','Lease indication at file cap rate')} · {fmt(linked.capitalized)}</p>
   <p>{t('القرض ورصيده عند البيع','Loan and sale balance')} · {fmt(linked.debt?.loan)} · {fmt(linked.debt?.balance)}</p>
   <p>{t('صافي تدفقات الملكية المخصومة بالعائد نفسه','Equity NPV at same hurdle')} · {fmt(linked.debt?.npv)}</p>
   <p>{t('محاكاة من حصيلة البيع بعد سداد الرصيد للمالك والمطور عند تطابق رأس المال والشروط','Owner and developer sale proceeds after payoff if capital and terms reconcile')} · {fmt(linked.distribution?.owner)} · {fmt(linked.distribution?.developer)}</p>
  </details>}
  {r.npv<0&&<p className="text-amber-200">{t('صافي القيمة سالب عند العائد المطلوب','Negative NPV at the hurdle rate')}</p>}
  <details><summary>{t('التدفقات من شهر الشراء إلى البيع','Cash flow from purchase to sale')}</summary>
   {r.cash.map((v,i)=><p key={i}>{t('الشهر','Month')} {i} · {fmt(v)}</p>)}
  </details>
  <button type="button" className="underline" data-stress="" onClick={()=>show(stress?null:sensitivity(x,p,r.price))}>{t('حساسية كل متغير منفردًا','One variable at a time')}</button>
  {stress&&<><p>{t('إلغاء المخصص أو زيادة التكاليف ١٠٪ أو خفض البيع ١٠٪ أو خفض الإشغال عشر نقاط إلى حد الصفر','Remove reserve, raise costs 10%, reduce sale 10% or cut utilization ten points floored at zero')}</p>
   {stress.map(({field,value,result})=><p key={field}>{t(...fields[field])} · {fmt(value)} · {result.issues.length?t('معلق','Held'):
    <>{t('العائد','IRR')} {irr(result)} · {t('القيمة الحالية الصافية','NPV')} {fmt(result.npv)}</>}</p>)}</>}
 </div>;
}

function UseScreen({report,plans,t,fmt}){
 const labels={
  incomeQuality:t('بيانات مؤشر الإيجار المرتبط غير كافية','Insufficient linked rent evidence'),
  salesHold:t('راجع أهلية الصفقات وحق الاستخدام والتواريخ','Review sale eligibility, reuse and dates'),
  siteHold:t('تحقق من قيد الموقع أو الاستعمال','Resolve site or use restriction'),
  rangeHold:t('راجع سقف الشراء وأدلة النطاق','Review the acquisition ceiling and evidence'),
  cross:t('راجع الجدول مع ملف الحيازة','Reconcile the table with the holding record'),
  valuation:t('راجع قراءتي التقييم ومراجعه قبل الترتيب','Reconcile valuation readings and sources before ranking'),
  renewal:t('يلزم إيجار تجديد ومرجع للترتيب','Renewal rent and reference required for ranking'),
  documents:t('يلزم مرجعان مستقلان للجواز والإمكان','Distinct permission and feasibility references needed'),
  inputs:t('راجع الفروض والتعارضات','Review inputs and conflicts'),
  ledger:t('لم تتطابق التدفقات مع الفروض','Cash flow reconciliation failed'),
  negative:t('صافي القيمة الحالية سالب','Negative NPV'),
  irr:t('العائد الداخلي غير محسوم','IRR unresolved')
 };
 return <section data-use-screen="" className="my-3 p-3 rounded border border-teal-700 break-words">
  <h4>{t('فحص الاستخدامات قبل التمويل','Unlevered use screening')}</h4>
  <p>{t('ترتيب افتراضي بين البدائل المستوفية بنفس المدة وفق صافي القيمة الحالية. المراجع مدخلة دون مصادقة. لا يعتمد استخدامًا أو سعرًا أو شراءً.','Illustrative NPV ranking among eligible equal-term plans only. Unauthenticated references. No use, price or purchase approval.')}</p>
  <p>{t('صفقات بإتاحة سابقة وإقرار حق الاستخدام','Prior availability and reuse declared')} · {report.supported}
   {' · '}{t('المؤشر عند اكتمالها لكل المؤهلة','Indication when complete for all eligible sales')} · {fmt(report.datedIndication)}</p>
  {report.cases.map((c,j)=><div className="my-2 border-t py-2" key={j}>
   <strong>{t('فرض المتر','Unit assumption')} {fmt(c.price)} · </strong>
   <span data-use-leader="">{c.comparable?
    <>{t('الأعلى ضمن المقارنة','Highest in comparison')} · <bdi data-user-content="" translate="no">{c.leaders.map(i=>plans[i].name).join(' / ')}</bdi> · {fmt(c.best)}</>:
    t('يلزم بديلان مستوفيان على الأقل ومدة موحدة للجميع','At least two eligible plans and a common horizon required')}</span>
   {c.alternatives.map(a=><p key={a.index}>{a.index+1} · <bdi data-user-content="" translate="no">{plans[a.index].name}</bdi> · {a.holds.length?
    a.holds.map(k=>labels[k]).join(' · '):fmt(a.npv)}</p>)}
  </div>)}
 </section>;
}

function Journey({review:r,t,fmt}){
 const report=r.report==='MISSING'?t('تقرير القيمة غير مكتمل','Valuation report incomplete'):
  r.report==='CONFLICT'?t('راجع التعارض في التقرير','Check the report conflict'):
  t('تطابقت القراءة دون مصادقة مستقلة','Reading matched, independent verification pending');
 return <section className="my-3 rounded border border-amber-700 p-3 break-words" data-testid="property-journey">
  <h4 className="font-semibold text-amber-200">{t('القرار معلّق للمراجعة المستقلة','Decision held for independent review')}</h4>
  <p data-report-state={r.report}>{report}</p>
  <p>{t('صفقات مدعومة بالمرجع والتاريخ','Sales with reference and date')} · {fmt(r.supportedSales)}</p>
  <p>{t('صفقات إضافية لبلوغ الحد العددي فقط','Additional sales to reach the count threshold only')} · {fmt(r.additionalSalesNeeded)}</p>
  <p>{t('سنوات تقل فيها التغطية بعد الاحتياطي عن مرة واحدة','Years with coverage below 1 after reserves')} · {r.debtShortfallYears.map(fmt).join(' / ')||'—'}</p>
  <p>{t('فرق مساهمات الشركاء عن المطلوب بالريال','Partner capital less initial equity in SAR')} · {fmt(r.partnerFundingDifference)}</p>
  <p>{t('حالات البدائل المعلّقة من إجمالي الحالتين السعريتين','Held alternatives across both prices')} · <bdi>{r.alternativesHeld} / {r.alternativesTotal}</bdi></p>
  <p>{t('بنود الأولوية الأولى في قائمة الأدلة','Top-priority evidence items')} · {fmt(r.priorityActions)}</p>
 </section>;
}

function DecisionSummary({file,t,fmt,download}){
 const h=file.holding,m=file.market,c=file.contribution;
 return <div data-testid="property-decision-summary">
  {file.journey&&!file.integration.issues.length&&<Journey review={file.journey} {...{t,fmt}}/>}
  {m.confidence&&!file.integration.issues.length&&<>
   <Confidence value={m.confidence} t={t}/>
   {m.indicator&&<><p>{m.indicator.segment.join(' · ')} · {m.indicator.period.replace('-Q',' / ')}</p>
    <Quality value={m.indicator} t={t}/></>}
  </>}
  <DecisionConsistency key={file.decisionFingerprint} file={file} t={t}/>
  <p><bdi data-user-content="" translate="no">{file.propertyRef}</bdi> · {file.asOf}</p>
  <p>{t('المساحة المشتراة والتأجيرية بالمتر المربع','Acquired and rentable area in m²')} · {fmt(file.acquisitionArea)} / {fmt(h.rentableArea)}</p>
  <p>{t('سعر الحيازة والتكلفة المفصلة بالريال','Holding price and detailed cost in SAR')} · {fmt(h.acquisitionPrice)} / {fmt(h.detailedCost)}</p>
  <p>{t('مؤشر الصفقات المؤرخة ومؤشر رسملة الدخل','Dated sales and capitalized income indications')} · {fmt(m.datedIndication)} / {fmt(h.capitalized)}</p>
  <p>{t('صافي القيمة الحالية للمشروع والملكية','Project and equity NPV')} · {fmt(h.projectNpv)} / {fmt(h.equityNpv)}</p>
  <p>{t('القرض وأدنى تغطية بعد الاحتياطي','Loan and minimum coverage after reserve')} · {fmt(h.loan)} / {fmt(h.minimumCoverageAfterReserve)}</p>
  <p>{t('الأشهر المرصودة وصافي النقد بعد خدمة الدين المجدولة','Observed months and cash after scheduled debt service')} · {fmt(h.observed?.count)} / {fmt(h.observed?.afterService)}</p>
  <p>{t('فرق تمويل الشركاء والنقد المتاح للتوزيع','Partner funding difference and distributable cash')} · {fmt(h.fundingDifference)} / {fmt(h.availableForPartners)}</p>
  <p>{c?t('مساهمة أصل واحد في المحفظة قبل التمويل، الإيجار السنوي وحصة أكبر مستأجر','Single unlevered portfolio contribution, annual rent and largest tenant share'):t('تعذر تجميع المحفظة. راجع مطابقة العقود والتكلفة ونطاق الملف.','Portfolio unavailable. Check leases, costs and file scope.')}
   {c&&<> · {fmt(c.annualContractRent)} / {c.largestTenant===null?'—':fmt(100*c.largestTenant)+'%'}</>}</p>
  {file.liquidityReview && !file.integration.issues.length && <details data-testid="decision-liquidity" className="my-2 rounded bg-slate-900 p-2">
   <summary>{t('اختبار سيولة الشركاء بالريال','Partner liquidity stress in SAR')}</summary>
   <p>{t('نفترض توفر رأس المال كاملًا عند الشراء. نخفض التدفقات الموجبة الصافية للملكية بما فيها التخارج، ونُبقي المدفوعات دون تغيير. الشهر صفر هو الشراء.','Assumes all committed capital at purchase. Positive net equity flows including exit are reduced, with outflows unchanged. Month zero is acquisition.')}</p>
   {file.liquidityReview.rows.map(row=><div key={row.lossPct} className="my-2 border-t border-slate-700 pt-2">
    <strong>{row.lossPct===0?t('الأساس','Base'):t('انخفاض افتراضي','Hypothetical reduction')+' '+row.lossPct+'%'}</strong>
    <p>{t('أول شهر عجز','First deficit month')} · {row.firstGapMonth===null?t('لا عجز','None'):row.firstGapMonth}</p>
    <p>{t('أقصى عجز تراكمي','Peak cumulative deficit')} · {fmt(row.peakGap)}</p>
    <p>{t('الرصيد الختامي قبل التوزيع','Closing balance before distributions')} · {fmt(row.closingBalance)}</p>
   </div>)}
  </details>}
  <details data-testid="decision-sources" className="my-2 rounded bg-slate-900 p-2">
   <summary>{t('مصادر الأرقام وطريقة الحساب','Sources and calculations')}</summary>
   <p>{t('مراجع مدخلة دون مصادقة مستقلة','Entered references pending verification')}</p>
   {[[t('بيانات الأصل','Property'),file.sources.property,file.sources.date],
     [t('شروط الحيازة والتمويل','Holding and financing'),file.sources.terms],
     [t('فروض الشراء','Purchase assumptions'),file.sources.scenario],
     ...[['price',t('السعر','Price')],['value',t('القيمة','Value')],['cost',t('التكلفة','Cost')]]
      .map(([key,label])=>[label,file.sources[key]?.source,file.sources[key]?.date])]
    .map(([label,source,date])=><p key={label}>{label} · <bdi data-user-content="" translate="no">{source||'—'}</bdi> {date&&<bdi dir="ltr" className="whitespace-nowrap">{date}</bdi>}</p>)}
   <p>{t('خصم الحيازة السنوي للمشروع ثم الملكية','Annual holding discount for project then equity')} · {fmt(h.projectDiscountPct)}% / {fmt(h.equityDiscountPct)}%</p>
   <p>{t('خصم البدائل السنوي للمشروع والملكية معًا','Annual alternative discount for both series')} · {file.scenarioDiscountPct==null?'—':fmt(file.scenarioDiscountPct)+'%'}</p>
   <p>{t('يبدأ كل تدفق بالشراء في الشهر صفر. صافي القيمة الحالية مجموع التدفقات الشهرية المخصومة. يتضمن التنزيل التدفقات المحسوبة بالريال.','Each series starts with acquisition at month zero. NPV sums discounted monthly cash flows. The export includes modeled SAR flows.')}</p>
   <p>{t('المعدل السنوي بالمئة ورقم الشهر هما متغيّرا الخصم.','r is the annual discount in percent and m the month index.')}</p>
   <p dir="ltr" translate="no" data-user-content="" className="my-2 text-sm">NPV = Σ CFₘ / (1 + r/100)^(m/12)</p>
   <p>{t('تغطية الدين بعد الاحتياطي تساوي صافي التشغيل ناقص الاحتياطي مقسومًا على خدمة الدين. تستبعد السنوات دون خدمة دين.','Coverage is NOI less reserve divided by debt service. Years without debt service are excluded.')}</p>
  </details>
  <p className="text-amber-200">{t('القرار معلق للمراجعة. الشرطة تعني أن البند غير متاح. راجع أسباب التعليق في مذكرة الملف.','Decision on hold. A dash indicates unavailable data. Review holds in the file memo.')}</p>
  {download&&file.integration.issues.length===0&&<button type="button" className="my-2 rounded border border-teal-600 p-2" onClick={()=>download(file,'property-review')}>{t('تنزيل الملخص والبدائل دون تشفير','Download unencrypted summary and alternatives')}</button>}
 </div>;
}
