import React,{useState} from 'react';
const {spatialLandReview}=require('../market/spatial-land-review');

export default function ParcelComparison({subject,sales,date,en,models}){
 const [details,write]=useState({});
 const [result,set]=useState(null);
 const t=(ar,english)=>en?english:ar;
 const fmt=n=>new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(n);
 function profile(i,title){
  return <fieldset className="grid gap-2 sm:grid-cols-2 my-3" key={i}><legend>{title}</legend>
  {[['zoning','رمز الاستعمال التنظيمي','Zoning code'],['frontage','طول الواجهة الرئيسية بالمتر','Main frontage in metres'],
    ['streetWidth','عرض الشارع بالمتر','Street width in metres'],['sides','عدد الواجهات من واحد إلى أربعة','Frontage count from one to four']].map(([key,ar,english])=>
   <label key={key}>{t(ar,english)}<input autoComplete="off" maxLength={80} className="block w-full rounded bg-slate-800 p-2"
    inputMode={key==='zoning'?'text':'decimal'} value={details[i]?.[key]||''} onChange={e=>{
     set(null);write({...details,[i]:{...details[i],[key]:e.target.value}});
    }}/></label>)}
  </fieldset>;
 }
 function run(){
  const extra={subject:details.subject||{},sales:sales.map((_,i)=>details[i]||{})};
  try{set(spatialLandReview({subject,sales,date,details:extra}).parcel);}
  catch{set(null);}
 }
 return <section data-testid="parcel-comparison" className="my-3 rounded-xl border border-teal-700 p-3">
 <p>{t('انحدار المساحة بالريال','Area regression in SAR')} · {fmt(models.regression)}</p>
 <p>{t('الأقرب بالمساحة بالريال','Nearest by area in SAR')} · {fmt(models.neighbors)}</p>
 <details><summary>{t('مقارنة تجريبية بخصائص القطعة','Experimental parcel comparison')}</summary>
 <p>{t('أدخل خصائص موثقة لأول ١٥ سجلًا فقط. تُمسح عند تغيّر بيانات الدراسة. يلزم تطابق رمز الاستعمال وخمس مقارنات مكتملة. الأوزان تجريبية.','Use documented inputs for the first 15 records only. Editing the study resets these temporary fields. Requires five complete sales with matching zoning. Weights are experimental.')}</p>
 {profile('subject',t('الأرض محل الدراسة','Subject land'))}
 {sales.slice(0,15).map((r,i)=>r?.assetType==='LAND'&&r.status==='EXECUTED'?profile(i,t('مقارنة ','Comparable ')+(i+1)):null)}
 <button className="rounded bg-teal-800 p-2" type="button" onClick={run}>{t('فحص خصائص القطع','Check parcel attributes')}</button>
 {result&&<p role="status">{t('المطابقة','Matched')} {result.matched} · {result.weightedTotal===null?t('لا توجد بيانات كافية','Insufficient data'):t('الوسيط المرجح بالريال','Weighted median in SAR')+' '+fmt(result.weightedTotal)}</p>}
 </details></section>;
}
