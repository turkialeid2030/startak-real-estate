import React,{useState} from 'react';
const {saleInfluence,factors}=require('../lifecycle/sale-influence');
const names={time:['تغير السوق','Time'],location:['الموقع','Location'],size:['المساحة','Size'],
 age:['عمر المبنى','Building age'],frontage:['الواجهة والوصول','Frontage and access'],use:['الاستخدام','Use']};
export function SaleInfluence({x,t,fmt}){
 const [edits,setEdits]=useState({});
 const review=saleInfluence(x,edits);
 if(!review.rows.length)return null;
 const number=v=>v==null?'—':fmt(v);
 const delta=v=>v===null?t('غير متاح بعد الاستبعاد','Unavailable after omission'):(v>0?'+':'')+number(v);
 return <details data-testid="sale-influence" className="my-3 rounded-lg border border-teal-700 p-3 text-sm">
  <summary>{t('أثر كل صفقة وتسويات المقارنات','Sale influence and adjustments')}</summary>
  <p>{t('تتقدم الصفقة إذا قل عدد الصفقات التي تتفوق عليها في الحداثة وقرب المساحة معًا. الترتيب لا يغيّر وزن الوسيط.','Fewer sales that are at least as recent and as close in size, with one strict advantage, rank first. Median weights stay unchanged.')}</p>
  <p>{t('الأثر بالريال هو المؤشر بعد حذف الصفقة ناقص المؤشر قبل حذفها. يلزم بقاء خمس صفقات واجتياز فحص التشتت.','Impact in SAR is the indication after omission minus the original. Five remaining sales and acceptable dispersion are required.')}</p>
  <p>{t('سيناريو مؤقت للمراجعة فقط. أدخل نسبًا موقعة من سعر المتر الأصلي ومرجعًا مستقلًا وتاريخ إتاحة قبل القياس. لا ينتقل إلى القرار أو التصدير. تعديل بيانات المقارنة أو النطاق يمسحه.','Temporary review only. Enter signed percentages of the original rate with independent references available before valuation. Excluded from decisions and exports. Changes to sales or scope clear the scenario.')}</p>
  <p>{t('مؤشر الأساس بالريال','Base indication in SAR')} <bdi>{number(review.base)}</bdi> · {t('بعد التسويات','After adjustments')} <bdi data-testid="adjusted-indication">{number(review.scenario)}</bdi></p>
  {review.wide&&<p role="status">{t('تشتت مرتفع بعد التسويات','Wide dispersion after adjustments')}</p>}
  <button type="button" className="underline" onClick={()=>setEdits({})}>{t('مسح التسويات','Clear adjustments')}</button>
  {review.rows.map(r=>{
   const i=r.index;
   return <details key={i} data-sale-review={i} className="mt-3 rounded border border-slate-600 p-2">
    <summary>{t('صفقة','Sale')} {i+1} · {t('أثر الحذف','Omission impact')} <bdi>{delta(r.removalDelta)}</bdi></summary>
    <p>{t('الأيام منذ البيع','Days since sale')} {r.days} · {t('فرق المساحة المطلق','Absolute area gap')} <bdi>{number(r.sizeGap)}%</bdi></p>
    <p>{t('سعر المتر بالريال قبل التسويات وبعدها','SAR/m² before and after adjustments')} <bdi>{number(r.rate)} / {number(r.adjusted)}</bdi></p>
    {(r.unusual||r.adjustedUnusual)&&<p className="text-amber-200">{t('خارج حدود الربيعين الممتدة بمقدار 1.5 من المدى الربيعي. راجع الصفقة دون استبعاد تلقائي.','Outside the 1.5 IQR fences. Review without automatic exclusion.')} {r.unusual&&t('قبل التسوية','Before adjustment')} {r.adjustedUnusual&&t('بعد التسوية','After adjustment')}</p>}
    {review.scenario!==null&&<p>{t('أثر الحذف بعد التسويات','Adjusted omission impact')} <bdi>{delta(r.scenarioRemovalDelta)}</bdi></p>}
    {r.hold&&<p role="status">{r.hold==='material'?t('تجاوزت التسوية 20% لعامل أو 25% صافيًا أو 40% إجمالًا. يلزم تحقق مستقل.','Over 20% for one factor, 25% net or 40% gross. Independent review required.'):t('راجع النسبة ومرجع التسوية وتاريخ إتاحته.','Check adjustment rate, evidence and availability date.')}</p>}
    {factors.map(k=><details key={k} className="mt-2" data-factor={k}>
     <summary>{t(...names[k])} <bdi>{edits[i]?.[k]?.pct}</bdi> %</summary>
     {['pct','source','date'].map(field=><label key={field} className="block">
      {field==='pct'?t('التسوية %','Adjustment %'):field==='source'?t('مرجع التسوية','Adjustment reference'):t('متاح منذ','Available on')}
      <input className="block w-full min-w-0 rounded bg-slate-900 p-2 text-white" data-adjust={field} type={field==='date'?'date':'text'} maxLength={160} autoComplete="off" value={edits[i]?.[k]?.[field]??''}
       onChange={e=>setEdits({...edits,[i]:{...edits[i],[k]:{...edits[i]?.[k],[field]:e.target.value}}})}/>
     </label>)}
    </details>)}
   </details>;
  })}
 </details>;
}
