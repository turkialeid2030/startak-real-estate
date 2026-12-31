import React,{useState,useMemo,useEffect} from 'react';
const {readRentSnapshot}=require('../reporting/public-rent-reference');
const {rentEvidence,qualityIndex,bindIndicator,confidence}=require('../reporting/indicator-quality');

const reasons={
 COMPLETE:['مكتمل وصفيًا فقط','Complete for context only'],
 PARTIAL:['أحد المتوسطين غير متاح','One average unavailable'],
 MISSING:['لا متوسط موجب','No positive average'],
 THIN:['العدد مفقود أو أقل من ٣','Count missing or below three'],
 DUPLICATE:['مجموعة مكررة','Duplicate group'],
 SCOPE:['نطاق ناقص','Incomplete scope'],
 STALE:['تغيّر نطاق الدراسة','Study scope changed'],
 UNLINKED:['لا مؤشر مرتبط','No linked indicator']
};
export function Quality({value:q,t}){
 const labels=[t('المنطقة','Region'),t('المدينة','City'),t('الحي','District'),t('النوع والتصنيف في الحي','Type and class in district'),t('النوع والتصنيف في المنطقة','Type and class in region')];
 return <details className="mt-2 text-xs" data-quality={q.status}>
  <summary>{t('جودة المؤشر','Indicator quality')} · {t(...reasons[q.status])}</summary>
  <p className="my-2">{t('المجموعات المكتملة من المنشور في الربع نفسه. يلزم نطاق واضح و٣ عقود على الأقل ومتوسطان موجبان دون تكرار.','Complete groups among published groups in this quarter. Requires clear scope, at least three contracts, both averages positive and no duplicate.')}</p>
  {q.coverage.map((r,i)=><p key={i}>{labels[i]} · <bdi>{r.complete} / {r.total}</bdi> · {r.complete===0?t('دون بيانات مكتملة','No complete groups'):r.complete===r.total?t('كاملة','Full'):t('جزئية','Partial')}</p>)}
  {!q.coverage[4].complete&&<p className="mt-2 text-amber-200">{t('لا توجد مجموعة مكتملة لهذا النوع والتصنيف في المنطقة خلال هذا الربع. اطلب عقودًا مماثلة موثقة.','No complete groups for this type and class in the region this quarter. Request verified comparable leases.')}</p>}
  <p>{t('هذه تغطية للبيانات المنشورة وليست نسبة دقة أو تغطية للسوق.','Published data coverage only. Not market coverage or predictive accuracy.')}</p>
 </details>;
}

export function Confidence({value,t}){
 return <section data-testid="indicator-confidence" className="my-2 rounded border border-slate-600 p-3 text-sm">
  <p>{t('ثقة التقييم بالمقارنات','Sales valuation confidence')} · {value.valuation==='INDICATIVE'?t('استرشادية بانتظار التحقق','Indicative pending verification'):t('أدلة غير كافية','Insufficient evidence')}</p>
  <p>{t('مؤشر الدخل','Income indicator')} · {t(...reasons[value.rent])}</p>
  <p>{value.leaseHold?t('تُعلّق مفاضلة بدائل التأجير المعتمدة على هذا المؤشر.','Ranking of lease alternatives using this indicator is held.'):
   t('لا يعتمد المؤشر الإيجار المفترض أو يجيز الاستثمار.','An indicator cannot validate assumed rent or authorize investment.')}</p>
 </section>;
}

// Load only on request. Editing any selector first detaches the prior evidence.
export function IndicatorPicker({x,review,t,update}){
 const m=x.market||{},linked=m.indicator;
 const [open,toggle]=useState(false),[manifest,store]=useState(null),[file,pick]=useState('');
 const [rows,show]=useState(null),[filters,set]=useState([]),[error,fail]=useState(false);
 const root=import.meta.env.BASE_URL+'market-data/';
 useEffect(()=>{
  if(!open)return;
  const c=new AbortController();
  async function read(){
   const res=await fetch(root+(file||'rental-manifest.json'),{signal:c.signal});
   if(!res.ok)throw Error();
   if(!file){
    const v=await res.json();
    if(v.version!==1||v.errors?.length||!Array.isArray(v.files)||v.files.length>260||
     !v.files.every(f=>/^[A-Za-z0-9-]+\.csv$/.test(f.filename)&&typeof f.region==='string'))throw Error();
    if(!c.signal.aborted)store(v);
   }else{
    const f=manifest.files.find(a=>a.filename===file);
    const data=await readRentSnapshot(await res.arrayBuffer(),f);
    if(!c.signal.aborted)show(data);
   }
  }
  read().catch(()=>{if(!c.signal.aborted)fail(true)});
  return ()=>c.abort();
 },[open,file,root]);
 const index=useMemo(()=>rows&&qualityIndex(rows),[rows]);
 const labels=[t('المدينة','City'),t('الحي','District'),t('نوع العقار','Property type'),t('التصنيف','Classification')];
 let subset=rows||[];
 const controls=['city','district','kind','classification'].map((k,i)=>{
  const choices=[...new Set(subset.map(r=>r[k]).filter(Boolean))].sort();
  subset=subset.filter(r=>r[k]===filters[i]);
  if(!choices.length)return null;
  return <label key={k}>{labels[i]}<select data-indicator={k} className="block w-full rounded bg-slate-800 p-2" value={filters[i]||''}
   onChange={e=>{set([...filters.slice(0,i),e.target.value]);update({indicator:null})}}>
   <option value="">—</option>{choices.map(v=><option key={v}>{v}</option>)}</select></label>;
 });
 const row=subset[0],evidence=row&&rentEvidence(row,x.asOf);
 let candidate=null;
 if(row)try{candidate=bindIndicator(x,{...row,sourceFilename:file},index(row),manifest.observedDate)}catch{}
 return <>
  <Confidence value={confidence(x,review)} t={t}/>
  <details data-testid="income-quality" onToggle={e=>{if(e.currentTarget.open)toggle(true)}}>
   <summary>{t('ربط مؤشر الإيجار ببدائل التأجير','Link rent evidence to lease alternatives')}</summary>
   <p>{t('اكتب المدينة والحي كما في الملف ضمن موقع العقار. تأكد من تطابق الاستخدام والحق. لا ننقل سعر المؤشر إلى التدفقات.','Include the listed city and district in the location. Confirm use and rights. No rent is transferred into cash flows.')}</p>
   {manifest&&<label>{t('ملف المنطقة والفترة','Regional file and period')} · {manifest.observedDate}
    <select className="block w-full rounded bg-slate-800 p-2" data-indicator="file" value={file} onChange={e=>{show(null);set([]);fail(false);pick(e.target.value);update({indicator:null})}}>
     <option value="">—</option>{manifest.files.map(f=><option key={f.filename} value={f.filename} translate="no">{f.region} · {f.year} / {f.quarter}</option>)}
    </select></label>}
   {error&&<p role="alert">{t('تعذر التحقق من الملف','File verification failed')}</p>}
   {rows&&<><p>{rows[0].region}</p>{controls}</>}
   {evidence&&<section data-rent-evidence="" className="my-2 rounded border border-teal-700 p-2 text-sm">
    <p>{t('الفترة مطابقة للفهرس وبصمة الملف متطابقة. المصدر غير مصدّق مستقلًا.','Period and file match the catalog. Publisher not independently authenticated.')}</p>
    <p>{t('الأيام من نهاية الربع إلى القياس','Days from quarter end to valuation')} · <bdi>{evidence.days??'—'}</bdi></p>
    <p>{t('العدد المنشور','Reported count')} · <bdi>{row.count??'—'}</bdi></p>
    <p>{t('متوسط الإيجار','Average rent')} · {evidence.rent?t('موجب','Positive'):t('غير متاح','Unavailable')}</p>
    <p>{t('متوسط المتر','Average per m²')} · {evidence.unit?t('موجب','Positive'):t('غير متاح','Unavailable')}</p>
    {(!evidence.rent||!evidence.unit)&&<p className="text-amber-200">{t('لا تستنتج الإيجار من العدد. الصفر في حقل المتوسط لا يثبت إيجارًا مجانيًا. يتطلب التسعير عقودًا موثقة مماثلة.','Counts cannot establish rent. A zero average does not establish free rent. Obtain comparable verified leases for pricing.')}</p>}
   </section>}
   {row&&<Quality value={index(row)} t={t}/>}
   {row&&!candidate&&<p>{t('طابق الاستخدام مع نوع العقار حرفيًا وتحقق من المدينة والحي والحق وتاريخ توفر الفهرس.','Match use to the exact property type and check city, district, interest and catalog date.')}</p>}
   {candidate&&<button type="button" className="my-2 rounded bg-teal-800 p-2" data-link-indicator="" onClick={()=>update({indicator:candidate})}>{t('أؤكد تطابق النطاق وأربط المؤشر','Confirm matching scope and link')}</button>}
  </details>
  {linked&&<div><p>{linked.segment.join(' · ')} · {linked.period.replace('-Q',' / ')}</p>
   <p>{t('صف المصدر','Source row')} {linked.row} · <bdi translate="no" data-user-content="">{linked.source}</bdi></p>
   <button type="button" className="underline" data-unlink-indicator="" onClick={()=>update({indicator:null})}>{t('فصل المؤشر','Unlink indicator')}</button></div>}
 </>;
}
