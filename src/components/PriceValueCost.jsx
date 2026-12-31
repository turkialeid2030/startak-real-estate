import {ClusterReview} from './FieldRoster.jsx';
import {CalibrationReview} from './CalibrationReview';
import {SaleInfluence} from './SaleInfluence';
import {IndicatorPicker} from './IndicatorQuality';
import {EvidenceActions} from './EvidenceActions';
import {RangeReview,Ceiling} from './RangeReview';
import React from 'react';
import {ReportAudit} from './ReportAudit';
const {routes}=require('../lifecycle/study-scope');
const {marketReview}=require('../lifecycle/price-value-cost');
const text={
 checked:['تمت المراجعة دون قيد','Reviewed without restriction'],restricted:['يوجد قيد','Restricted'],
 tableScope:['راجع مرجع الجدول وتاريخه ومدة المقارنة','Review table reference, date and horizon'],
 tableMissing:['أدلة العقود أو المصروفات ناقصة','Lease or expense evidence missing'],
 tableGap:['فرق بين الجدول وبيانات الدراسة','Table differs from study inputs'],
 tableMath:['صافي الدخل لا يساوي الإجمالي بعد المصروفات','Net income differs from gross less costs'],
 sameCell:['استخدم خليتين مختلفتين للجدول والملخص','Use distinct table and summary cells'],
 peerScope:['يلزم ملفان مختلفان وتاريخ قياس واحد','Two distinct files with the same date required'],
 peerConflict:['اختلاف بين التقييمين يحتاج مصالحة','Two valuations differ and require reconciliation'],
 cellConflict:['تغيرت قراءة خلية منقولة، أعد مطابقتها','Applied cell changed, recheck it'],
 flowMissing:['أكمل السنوات وصافي التخارج والخصم والقيمة','Complete years, exit, discount and value'],
 flowConflict:['فرق في القيمة المخصومة يتطلب المراجعة','Discounted value difference requires review'],
 reading:['يلزم إدخال ثانٍ للقيمة بمرجع قراءة مختلف وبحد أقصى منزلتين عشريتين','Re-enter value with a distinct reading reference and at most two decimals'],
 amountConflict:['قراءتا القيمة مختلفتان','Value readings disagree'],
 rateMissing:['استكمل معدلَي الجدول والملخص','Complete table and summary rates'],
 discountConflict:['تعارض معدل الخصم','Conflicting discount rates'],
 capConflict:['تعارض معدل التخارج','Conflicting exit yields'],
 exitRisk:['خفض التخارج وحده يجعل الصافي سالبًا','Lower exit alone makes NPV negative'],
 termMissing:['لم تُحدد المدة المتبقية للعقد','Remaining term unknown'],
 renewMissing:['راجع سعر التجديد','Check renewal rate'],
 renewAssumed:['التجديد مفترض بلا مرجع','Unreferenced renewal assumption'],
 combinedRisk:['الصافي سالب في الاختبار المشترك','Combined stress makes NPV negative'],
 price:['السعر','Price'],value:['القيمة السوقية المقدرة','Appraised market value'],cost:['التكلفة المرجعية','Reference cost'],
 offer:['عرض بيع','Asking'],bid:['عرض شراء','Bid'],sale:['صفقة منفذة','Executed sale'],
 construction:['إنشاء','Construction'],total:['إجمالية','Total'],replacement:['إحلال','Replacement'],
 scope:['أكمل هوية الأصل والموقع والحق','Complete identity, location and rights'],
 same:['يلزم مرجع مستقل للقيمة عن السعر','Independent value reference needed'],
 thin:['أقل من خمس صفقات مؤهلة','Under five eligible sales'],wide:['تشتت مرتفع','Wide dispersion'],
 duplicate:['تكرار العقار أو الصفقة','Duplicate property or trade'],missing:['بيانات ناقصة أو غير صالحة','Missing or invalid data'],
 self:['الأصل أو الصفقة محل الدراسة','Subject or own transaction'],size:['راجع القائمة بحد ١٠٠ صف','Check list, maximum 100 rows'],
 notSale:['ليست صفقة منفذة','Not an executed sale'],date:['خارج الفترة السابقة','Outside prior window'],
 land:['أرض','Land'],villa:['فيلا سكنية','Residential villa'],commercial:['تجاري','Commercial'],complex:['مجمع','Complex'],warehouse:['مستودع','Warehouse'],
 hotel:['فندق','Hotel'],station:['محطة','Station'],
 linked:['مجموعة صفقات مرتبطة مستبعدة','Linked transaction group excluded'],
 districtUnknown:['يلزم اسم حي محدد','A named district is required'],
 linkInvalid:['راجع مرجع الارتباط','Check group reference'],
 sameEvent:['تطابق التاريخ والمساحة والمبلغ. تحقق من استقلال الصفقتين','Same date, area and amount. Check independence'],
 saleLocation:['راجع موقع المقارنة','Check comparable location'],saleClass:['راجع فئة العقار','Check property class'],
 saleUse:['راجع الاستخدام','Check use'],saleRight:['راجع الحق العقاري','Check legal interest'],
 rightsRef:['أدخل مرجع مراجعة مستقلًا','Provide a distinct review reference'],
 rightsOn:['وثّق المراجعة من تاريخ إتاحة الصفقة وقبل القياس','Review on or after availability and before valuation'],
 rightsReview:['أكد حق الاستخدام بعد المراجعة','Confirm reuse rights after review'],
 match:['المطابقة أو المساحة غير مقبولة','Mismatch or area outside range'],eligible:['مؤهلة حسابيًا','Eligible for calculation'],
 safety:['راجع نسبة الأمان','Check safety haircut'],limit:['ينقص سقف التفاوض','Negotiation limit missing'],
 hurdle:['العائد المطلوب غير متحقق بسعر موجب مفترض','Hurdle not met at positive assumed price'],
 irr:['العائد الداخلي غير محسوم','IRR unresolved'],buffer:['فوق الحد بعد الأمان','Above buffered maximum'],
 owner:['فوق سقف التفاوض','Above negotiation limit'],premium:['فوق القيمة المدخلة','Above entered value'],
 review:['مراجعة المالك مطلوبة','Owner review required']
};
const grid='grid gap-3 my-3 sm:grid-cols-2 lg:grid-cols-3';
const style='w-full min-w-0 rounded bg-slate-800 p-2';
function metrics(rows,fmt){
 return <dl className={grid}>{rows.map(([key,label,v])=><div key={key} className="min-w-0">
  <dt>{label}</dt><dd className="font-bold break-words" data-metric={key} dir="ltr">{v==null?'—':fmt(v)}</dd>
 </div>)}</dl>;
}
export function PriceValueCost({x,change,en,fmt,packet,report,plans=[]}){
 const t=(a,b)=>en?b:a,label=k=>t(...text[k]);
 const m=x.market||{},sales=m.sales||[],r=marketReview(x);
 const update=patch=>change({...m,...patch});
 function row(id,item,set){
  return (k,title,type='text')=>{
   const props={'data-pvc':id+'-'+k,className:style,value:item[k]??'',
    onChange:e=>set({...item,[k]:type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value})};
   return <label className="min-w-0">{title}
    {Array.isArray(type)?<select {...props}><option value="">—</option>{type.map(v=><option key={v} value={v}>{label(v)}</option>)}</select>:
     <input {...props} autoComplete="off" type={type} step="any" maxLength={160}/>}</label>;
  };
 }
 const field=row('subject',m,v=>change(require('../lifecycle/property-journey').changeMarketScope(m,v)));
 function amounts(f){
  return <>{f('amount',t('الإجمالي بالريال','Total SAR'),'number')}{f('source',t('مرجع الدليل','Evidence ID'))}
   {f('date',t('تاريخ القياس أو الصفقة','Effective or sale date'),'date')}</>;
 }
 return <details data-pvc-panel="" className="border border-teal-700 p-3 rounded-xl">
  <summary>{t('السعر والقيمة والتكلفة وجودة المقارنات','Price, value, cost and comparable quality')}</summary>
  <p>{t('أدخل مبالغ الأصل لنفس الحق ويوم القياس. الفروق ليست أرباحًا. التكلفة المرجعية لا تُضاف إلى التدفقات.','Same subject rights and date. Differences are not profits. Reference cost stays outside cash flows.')}</p>
  <div className={grid}>{field('location',t('المدينة والحي','City and district'))}{field('right',t('الحق المقيم','Interest valued'))}
   {field('safety',t('خصم أمان من ميزانية الشراء % ضمن فروض الدراسة','Study purchase budget haircut %'),'number')}</div>
  <p>{t('تغيير الموقع أو الحق يُبقي المبالغ مسودات ويلغي التواريخ والمراجع وقراءات التقرير. أعد توثيقها قبل المقارنة.','Changing location or interest retains draft amounts but clears their dates, references and report readings. Verify them again before comparison.')}</p>
  <IndicatorPicker key={JSON.stringify([m.location,m.right])} x={x} review={r} t={t} update={update}/>
  {['price','value','cost'].map(k=>{
   const item=m[k]||{};
   const set=v=>{
    if(k==='value'&&['amount','source','date'].some(key=>v[key]!==item[key]))
     v={amount:v.amount,source:v.source,date:v.date};
    update({[k]:k==='value'?{...v,kind:'market'}:v});
   };
   const f=row(k,item,set);
   return <fieldset key={k}><legend>{label(k)}</legend><div className={grid}>
    {k!=='value'&&f('kind',t('التصنيف','Category'),k==='price'?['offer','bid','sale']:['construction','replacement','total'])}
    {amounts(f)}</div>
    {k==='value'&&<section data-review-value="" className="rounded border border-teal-700 p-3">
     <ReportAudit key={JSON.stringify([m.location,m.right,item.date])} item={item} save={v=>update({value:{...v,kind:"market"}})} audit={r.audit} t={t} fmt={fmt}/>
     <h5>{t('مطابقة التقييم قبل ترتيب البدائل','Reconcile valuation before ranking')}</h5>
     <p>{t('أعد القراءة من موضع مستقل كصورة الخلية مقابل النص. التعديل على القيمة أو مرجعها أو تاريخها يمسح المطابقة.','Read independently, e.g. cell image versus text. Editing value, source or date clears the check.')}</p>
     <div className={grid}>{f('readback',t('القراءة الثانية بالريال','Second reading in SAR'),'number')}{f('checkRef',t('مرجع القراءة الثانية','Second reading reference'))}</div>
     <label><input data-dcf="" type="checkbox" checked={!!item.dcf} onChange={e=>set({...item,dcf:e.target.checked})}/> {t('تقييم بالتدفقات المخصومة','Discounted cash flow valuation')}</label>
     {(item.dcf||Object.keys(r.audit.rates||{}).length>0||['discount','cap','discountCheck','capCheck'].some(key=>item[key]!=null))&&
      <div className={grid}>{['discount','cap'].map(key=><fieldset key={key}>
       <legend>{key==='discount'?t('معدل الخصم','Discount rate'):t('معدل التخارج','Exit yield')}</legend>
       {f(key,t('الجدول %','Table %'),'number')}{f(key+'Check',t('الملخص %','Summary %'),'number')}
       {r.audit.rates?.[key]&&<p>{t('الجدول ناقص الملخص بنقاط الأساس','Table less summary in basis points')} {r.audit.rates[key].deltaBps}</p>}
      </fieldset>)}</div>}
     {m.value&&<p role="status">{r.audit.issues.length?r.audit.issues.map(label).join(' · '):t('تطابق حسابي دون مصادقة المصدر','Arithmetic match only, source unverified')}</p>}
    </section>}</fieldset>;
  })}
  {metrics([['gap',t('السعر ناقص القيمة','Price less value'),r.priceGap],['premium',t('الفرق من القيمة %','Gap / value %'),r.premiumPct],
   ['vc',t('القيمة ناقص التكلفة','Value less cost'),r.valueCost],['pc',t('السعر ناقص التكلفة','Price less cost'),r.priceCost]],fmt)}
  <p>{t('مؤشر بحثي فقط. يلزم خمس صفقات فريدة خلال ٣٦٥ يومًا قبل القياس بمساحة ضمن ±٢٥٪. يُحجب عند التكرار أو بلوغ نسبة الربيع الأعلى للأدنى ضعفين.','Research only. Five unique sales in prior 365 days, area ±25%. Suppressed on duplicates or Q3/Q1 ≥ 2.')}</p>
  {r.detailed?<p data-detailed-sales="">{t('تدقيق تفصيلي لكل المبيعات. تُستبعد الصفقة عند نقص الحقول أو اختلافها. المطابقة نصية ولا تصادق على المستند.','Detailed review of all sales. Missing or conflicting fields exclude a sale. Text matching does not authenticate documents.')}</p>:
   <div><p>{t('مطابقة يدوية فقط. تفعيل التدقيق يتطلب إعادة التأكيد لكل صفقة في الدراسة.','Manual matching only. Enabling detailed review requires reconfirming every sale in this study.')}</p>
    <button type="button" className="underline" data-detail-sales="" onClick={()=>update({detailedSales:true,sales:sales.map(s=>({...s,matched:false,rightsConfirmed:false}))})}>{t('تفعيل تدقيق الخصائص والحقوق','Enable attribute and rights review')}</button></div>}
  {sales.map((s,i)=>{
   const set=v=>update({sales:sales.map((a,j)=>i===j?v:a)});
   const f=row(i,s,v=>set({...v,matched:false,rightsConfirmed:false}));
   return <fieldset key={i} className="border-t py-2"><legend>{i+1} · {label(r.checks[i])}</legend>
    <div className={grid}>{f('kind',t('النوع','Type'),['sale','offer'])}{f('propertyRef',t('مرجع العقار','Property ID'))}
     {f('area',t('المساحة م²','Area m²'),'number')} {amounts(f)}{f('knownOn',t('تاريخ إتاحة الدليل','Evidence available on'),'date')}</div>
    {r.detailed&&s.kind==='sale'&&<div className={grid}>
     {f('saleLocation',t('موقع المقارنة كما في الدليل','Documented location'))}
     {f('saleClass',t('فئة المقارنة','Comparable class'),Object.keys(routes))}
     {f('saleUse',t('الاستخدام الموثق','Documented use'))}
     {f('saleRight',t('الحق العقاري للمقارنة','Comparable legal interest'))}
     {f('rightsRef',t('مرجع مراجعة الحقوق والخصائص','Rights and attributes review reference'))}
     {f('projectRef',t('مرجع المشروع إن توفر، لقياس التركّز فقط','Project reference if known, for concentration only'))}
     {f('linkRef',t('مرجع المجموعة المشتركة إن ثبت الارتباط','Shared group reference if linked'))}
     {f('rightsOn',t('تاريخ المراجعة','Review date'),'date')}
    </div>}
    <label className="block"><input type="checkbox" checked={!!s.rightsConfirmed} onChange={e=>set({...s,rightsConfirmed:e.target.checked})}/>
     {t('راجعت حق إعادة استخدام بيانات الصفقة','Reviewed rights to reuse this transaction')}</label>
    <label><input type="checkbox" checked={!!s.matched} onChange={e=>set({...s,matched:e.target.checked})}/>
     {t('راجعت تطابق الحي والنوع والاستخدام والحق','District, class, use and rights checked')}</label>
    {r.proximity?.[i]&&<p data-proximity={i}>
     {t('عمر البيع بالأيام','Days since sale')} {r.proximity[i].days} · {t('فرق المساحة','Area gap')} <bdi>{fmt(r.proximity[i].gapPct)}%</bdi> ·
     {r.proximity[i].recent&&r.proximity[i].near?t('تقارب زمني ومساحي','Close in time and area'):
      r.proximity[i].recent?t('تقارب زمني فقط','Close in time only'):r.proximity[i].near?t('تقارب مساحي فقط','Close in area only'):t('ضمن الحدود العامة فقط','Broad limits only')}
    </p>}
    <button className="mx-3 underline" type="button" onClick={()=>update({sales:sales.filter((_,j)=>i!==j)})}>{t('إزالة','Remove')}</button>
   </fieldset>;
  })}
  {r.detailed&&<p data-close-days="">{t('أيام بيع مختلفة خلال 180 يومًا وبفرق مساحة حتى 10%','Distinct sale dates within 180 days and 10% area gap')} · <bdi>{r.closeDays}</bdi>
   {' '}{t('مقياس وصفي لا يغيّر الأوزان. تُستبعد المجموعة ذات المرجع المشترك والبيوع المتطابقة في التاريخ والمساحة والمبلغ احترازيًا.','Descriptive only. Weights stay unchanged. Shared group references and identical date, area and amount combinations are excluded pending review.')}</p>}
  {r.cluster?.count>0&&<details data-concentration="" className="my-2 rounded border border-teal-700 p-3">
   <summary>{t('تركيز المبيعات المتقاربة','Concentration of comparable sales')} · {r.cluster.count}</summary>
   <p>{t('ضمن 180 يومًا وفرق مساحة حتى 10%. كل سطر يستبعد المجموعة الأكبر وحدها لقياس حساسية العدد. لا يتغير التقييم بسبب هذا العرض.','Within 180 days and 10% area gap. Each row omits its largest group separately to test the count. This display does not change the valuation.')}</p>
   {['day','area','project'].map(k=>{
    const group=r.cluster[k];
    if(!group)return null;
    const name=k==='day'?t('يوم البيع','Sale day'):k==='area'?t('المساحة المطابقة','Exact area'):t('المشروع المعلوم','Known project');
    return <p key={k} data-cluster={k}>{name} · {t('الأكبر','Largest')} <bdi>{group.largest}</bdi> · {t('المتبقي','Remaining')} <bdi>{group.remaining}</bdi></p>;
   })}
   <p>{t('مبيعات بلا مرجع مشروع صالح','Sales without a usable project reference')} · {r.cluster.unknown}</p>
   <p>{t('صف المشروع يحسب المبيعات ذات المراجع فقط. الاشتراك في المشروع لا يثبت ارتباط الصفقات.','Only referenced sales enter the project row. A shared project does not establish related transactions.')}</p>
  </details>}
  <button type="button" data-add-sale="" className="underline" disabled={sales.length>=100} onClick={()=>update({sales:[...sales,{}]})}>{t('إضافة مقارنة','Add comparable')}</button>
  {metrics([['count',t('عدد المؤهلة','Eligible'),r.count],['q1',t('الربيع الأول ريال/م²','Q1 SAR/m²'),r.low],['q3',t('الربيع الثالث ريال/م²','Q3 SAR/m²'),r.high],
   ['ratio',t('نسبة الربيع الثالث إلى الأول','Q3 / Q1'),r.spread],['indic',t('وسيط سعر المتر × المساحة','Median rate × area'),r.datedIndication],['diff',t('القيمة ناقص المؤشر','Value less indication'),r.datedGap]],fmt)}
  <p>{t('موثقة التاريخ وحقوق الاستخدام حسب الإدخال','Dated and rights checked by user')} · {r.supported} / {r.count}</p>
  {r.supported<r.count&&<p>{t('المؤشر معلّق حتى توثيق حق الاستخدام وتوفر الدليل قبل القياس','Indication withheld pending rights and evidence available before valuation')}</p>}
  {r.sensitivity&&<p>{t('حدود الوسيط بالريال بعد استبعاد صفقة واحدة في كل مرة','Median bounds in SAR when omitting one sale at a time')} · {fmt(r.sensitivity.low)} – {fmt(r.sensitivity.high)}</p>}
  {r.datedIndication!==null&&<SaleInfluence {...{x,t,fmt}} key={JSON.stringify([x.caseId,x.propertyRef,x.asOf,x.kind,x.use,x.source,x.sourceDate,x.area,m.location,m.right,m.price,sales])}/>}
  {r.detailed&&<ClusterReview balance={r.balance} t={t} fmt={fmt}/>}
  {r.datedIndication!==null&&<CalibrationReview {...{x,t,fmt}} key={JSON.stringify([x.caseId,x.propertyRef,x.asOf,x.kind,x.use,x.source,x.sourceDate,x.area,m,x.recordBasis])}/>}
  <EvidenceActions {...{x,r,t,packet,report,field,fmt}} key={JSON.stringify([x.caseId,x.propertyRef,x.asOf,x.kind,x.use,x.area,m.location,m.right,plans.map(p=>[p.name,p.method])])}/>
  <RangeReview {...{t,fmt,field,m,update}} market={r} scopeKey={JSON.stringify([x.caseId,x.propertyRef,x.asOf,x.kind,x.use,x.source,x.sourceDate,x.area,m.location,m.right])} review={r.range}/>
  {!!r.issues.length&&<p role="status">{t('يتطلب مراجعة','Review')} · {r.issues.map(label).join(' · ')}</p>}
 </details>;
}
export function Decision({data:d,t,fmt}){
 return <section data-decision="">
  <h5>{t('مراجعة الفرضية قبل التمويل بالريال','Unlevered scenario review in SAR')}</h5>
  {metrics([['outlay',t('الشراء والأعمال والمخصص','Purchase, works and reserve'),d.total],
   ['budget',t('ميزانية الشراء عند العائد المطلوب','Purchase budget at hurdle'),d.budget],
   ['safe',t('حد المتر بعد خصم الأمان','Buffered price per m²'),d.safeUnit],
   ['room',t('المتبقي حتى حد المتر المستهدف','Unit headroom'),d.headroom],
   ['gapMarket',t('الشراء المفترض ناقص القيمة','Assumed purchase less value'),d.marketGap],
   ['margin',t('هامش الشراء من الميزانية %','Purchase margin / budget %'),d.marginPct],
   ['yield',t('صافي دخل سنة كاملة من التكلفة الأولية %','Full-year NOI / outlay %'),d.yieldPct],
   ['exitPV',t('القيمة الحالية للتخارج','Present value of exit'),d.risk.exitPV],
   ['exitShare',t('التخارج من صافي المتحصلات المخصومة %','Exit / net discounted receipts %'),d.risk.exitShare],
   ['noExit',t('صافي القيمة الحالية دون تخارج','NPV excluding exit'),d.risk.noExit],
   ['lowerExit',t('الصافي بخفض التخارج 10%','NPV with 10% lower exit'),d.risk.lowerExit],
   ...(d.risk.renewal!=null?[
    ['renewal',t('الصافي مع التجديد فقط','NPV with renewal alone'),d.risk.renewal],
    ['combined',t('الصافي مع التجديد وخفض التخارج 10%','NPV with renewal and 10% lower exit'),d.risk.combined]]:[]),
   ['exit',t('أدنى تخارج صافٍ لتحقيق العائد','Minimum net exit for hurdle'),d.exitBreakEven],
   ...(d.leasable!==null?[['lease',t('تكلفة المتر التأجيري','Outlay per rentable m²'),d.leasable]]:[]),
   ...(d.pallet!==null?[['pallet',t('تكلفة موقع الطبلية','Outlay per pallet slot'),d.pallet]]:[])],fmt)}
  {d.ceiling&&<Ceiling c={d.ceiling} {...{t,fmt}}/>}
  <p>{t('القرار معلّق','Decision held')} · {d.holds.map(k=>t(...text[k])).join(' · ')}</p>
 </section>;
}
