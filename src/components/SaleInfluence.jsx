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
 const {groups}=review;
 const impact=(g,title)=><p data-omission="" key={g.indices.join('-')}>
  {title} · {t('أرقام الصفقات','Sale numbers')} <bdi>{g.indices.map(i=>i+1).join(', ')}</bdi>
  {' · '}{t('المتبقي','Remaining')} {g.remaining} · {g.reason==='thin'?t('أقل من خمس صفقات','Under five sales'):
   g.reason==='wide'?t('تشتت مرتفع','High dispersion'):<bdi>{delta(g.delta)} {t('ريال','SAR')}</bdi>}
 </p>;
 return <details data-testid="sale-influence" className="my-3 rounded-lg border border-teal-700 p-3 text-sm">
  <summary>{t('أثر كل صفقة وتسويات المقارنات','Sale influence and adjustments')}</summary>
  {review.priority.unavailable>0&&<p>{t('تعذر قياس أثر حذف بعض الصفقات. راجع التشتت واستكمل مقارنات مستقلة.','Some omission effects are unavailable. Review dispersion and add independent sales.')}</p>}
  {review.priority.indices.length>0&&<p className="break-words" data-priority-sales="">
   {t('أكبر تغير مطلق في وسيط القيمة عند حذف صفقة بالريال','Largest absolute change in median value after omitting one sale in SAR')} <bdi>{number(review.priority.maximum)}</bdi> ·
   {t('راجع مصادر الصفقات التالية أولًا','Review these sale sources first')} <bdi>{review.priority.indices.map(i=>i+1).join(', ')}</bdi>
  </p>}
  <details data-group-impact="" className="my-2 rounded border border-teal-700 p-2">
   <summary>{t('حساسية المؤشر للشواذ والمشروعات','Sensitivity to outliers and projects')}</summary>
   <p>{t('التغير عن وسيط جميع المقارنات المؤهلة قبل التسويات. نختبر حذف الشواذ معًا ثم حذف كل مشروع أكبر على حدة عند التعادل. لا تتغير المدخلات أو القيمة الأساسية.','Change from the full eligible median before adjustments. Omit all outliers together, then each tied largest project separately. Inputs and baseline stay unchanged.')}</p>
   <div data-outliers="">{groups.outliers?impact(groups.outliers,t('استبعاد الشواذ','Omit outliers')):t('لم تُرصد شواذ بقاعدة المدى الربيعي','No outliers under the interquartile rule')}</div>
   <div data-projects="">{groups.missing>0?<p>{t('تعلّق اختبار المشروع. مراجع ناقصة أو غير صالحة','Project test withheld. Missing or invalid references')} · {groups.missing}</p>:
    groups.projects.length?groups.projects.map(g=>impact(g,t('استبعاد مشروع','Omit project'))):t('لا يوجد مشروع متكرر','No repeated project')}</div>
  </details>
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
