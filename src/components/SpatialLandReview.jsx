import ParcelComparison from './ParcelComparison.jsx';
import {AvmComparison} from './AvmResearch.jsx';
import React,{useMemo,useState} from 'react';
const {spatialLandReview,compareEstimate}=require('../market/spatial-land-review');
const labels={
 SUBJECT:['أكمل الإحداثيات والمساحة وتصنيف الأرض','Complete coordinates, area and land subtype'],
 SOURCE:['راجع تعارضات المصدر والقيم','Review source conflicts and values'],
 COLLISION:['تطابق موقع وتاريخ ومساحة أكثر من سجل','Multiple records share a location, date and area'],
 SAMPLE:['يلزم ثلاث صفقات مختلفة على الأقل','At least three distinct sales required'],
 RANGE:['القيم خارج النطاق','Values outside range']
};
export default function SpatialLandReview({subject,sales,date,en}){
 const [quotes,setQuotes]=useState({});
 const r=useMemo(()=>{
  try{return spatialLandReview({subject,sales,date});}catch{return null;}
 },[subject,sales,date]);
 const t=(ar,eng)=>en?eng:ar;
 const fmt=n=>n===null?'—':new Intl.NumberFormat(en?'en-US':'ar-SA',{maximumFractionDigits:2}).format(n);
 return <details data-testid="spatial-land-review" className="my-4 min-w-0 rounded-xl border border-teal-800 bg-slate-950 p-4 text-sm text-slate-100">
 <summary className="cursor-pointer font-bold text-teal-200">{t('الأرض • حساسية السعر للمسافة والتاريخ','Land · Price sensitivity to distance and time')}</summary>
 <p className="my-3">{t('مؤشرات عامة لا تقدّر القطعة بعينها. بحث بالريال على صفقات مسجلة كمنفذة بمعرّف وإحداثيات. لا يشمل تقديرات أرض وتثمين أو العروض. البيانات غير موثقة مستقلًا.','General indicators only, no parcel valuation. SAR research on sales marked executed with IDs and coordinates. Excludes Earth and Tathmin estimates and listings. Data not independently verified.')}</p>
 {!r?<p>{t('راجع بنية المدخلات والتاريخ','Check input structure and date')}</p>:<>
 <p>{t('مستبعد من المحرك','Engine exclusions')} {r.excluded} · {t('مرجع أو موقع غير مؤهل','Ineligible reference or location')} {r.missing} · {t('تطابق محتمل','Possible duplicates')} {r.duplicates}</p>
 {r.holds.map(k=><p key={k} className="text-amber-300">{t(...labels[k])}</p>)}
 <div className="overflow-x-auto"><table className="my-3 w-full text-center text-xs">
 <thead><tr>{[t('يوم','Days'),t('كم','Km'),t('عدد','Count'),t('وسيط المتر','Median per m²'),t('الإجمالي','Total')].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
 <tbody>{r.bands.map(b=><tr className="border-t border-slate-700" key={b.radius+'-'+b.days}>{[b.days,b.radius,b.count,b.unit,b.total].map((v,i)=><td key={i} className="py-2">{fmt(v)}</td>)}</tr>)}</tbody></table></div>
 {r.total!==null&&<>
 <AvmComparison result={r.avm} en={en}/>
 <p>{t('مدى الإجمالي عند حذف صفقة بالتناوب من عينة خمسة كيلومترات خلال سنة','Total range dropping one sale at a time within 5 km and 365 days')} · {r.sensitivity?fmt(r.sensitivity.low)+' – '+fmt(r.sensitivity.high):t('يلزم أربع صفقات','Four sales needed')}</p>
 <p className="my-3 text-teal-200">{t('مقارنة يدوية مؤقتة مع وسيط السنة لكامل الأرض. الموجب أعلى من المؤشر. أدخل فقط قيمًا مصرحًا بها لنفس القطعة والتاريخ.','Temporary total comparisons against the annual median. Positive means above. Only enter authorized figures for the same parcel and date.')}</p>
 <div className="grid gap-3 sm:grid-cols-2">
 {[[ 'earth','تقدير أرض','Earth estimate'],['tathmin','تقدير تثمين الفوري','Tathmin instant estimate'],['other','تقدير مستقل آخر','Other estimate'],['purchase','سعر الشراء','Purchase price'],['residual','قيمة الأرض المتبقية بعد التطوير','Residual land value']].map(([id,ar,english])=>{
 const value=quotes[id]||'',gap=compareEstimate(r.total,value);
 return <label key={id}>{t(ar,english)}<input className="block w-full rounded bg-slate-800 p-2" autoComplete="off" inputMode="decimal" maxLength={32} value={value} onChange={e=>setQuotes({...quotes,[id]:e.target.value})}/>
 <output>{gap?fmt(gap.differenceSar)+' · '+fmt(gap.gapPct)+'%':value?t('قيمة غير صالحة','Invalid value'):'—'}</output>{gap?.reviewRequired&&<span className="block text-amber-200">{t("فرق يبلغ ٢٠٪ أو أكثر. راجع مصدر السعر وتاريخ المقارنة.","Gap of at least 20%. Review price source and date.")}</span>}</label>;
 })}
 </div> {r.parcel&&<ParcelComparison key={r.fingerprint} subject={subject} sales={sales} date={date} en={en}/>}
 </>}
 </>}
 </details>;
}
