import TreeReview from './TreeReview.jsx';
import React,{useState} from 'react';
const {backtest}=require('../market/avm-research');
const names={regression:['انحدار المساحة اللوغاريتمي','Log area regression'],neighbors:['الجيران الأقرب بالمساحة','Nearest by area'],baseline:['وسيط المتر','Median'],trimmed:['متوسط بعد قص ٢٠٪ من كل طرف','20% trimmed mean'],recent:['متوسط مرجح بالحداثة','Recency weighted mean'],ensemble:['وسيط النماذج الثلاثة','Median of models']};
const fmt=(v,en)=>new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(v);
const {monitorMarkets}=require('../market/avm-monitor');
function AccuracyLab({lab,baseline,en,targets}){
 const monitor=monitorMarkets(lab,targets);
 const t=(ar,english)=>en?english:ar;
 const pct=x=>fmt(x,en)+'%';
 const daily=lab.exactDayReview;
 const interval=lab.frozenInterval,selected=lab.selection.metrics;
 const methods={weighted:['الوسيط المرجح','Weighted median'],regression:names.regression,
  neighbors:names.neighbors,blend:['المتوسط الهندسي','Geometric mean']};
 return <details data-testid="avm-accuracy-lab" className="my-3 rounded border border-teal-700 p-3">
  <summary>{t('مختبر الدقة على الصفقات نفسها','Accuracy lab on matched sales')}</summary>
  <p>{t('وسيط الخطأ النسبي المطلق للنموذج الحالي','Current median absolute percentage error')} {pct(baseline.medianApePct)}
   {' · '}{t('وسيط المتر المرجح بالمساحة والحداثة','Area and recency weighted median rate')} {pct(lab.challenger.medianApePct)}</p>
  <p>{t('تحسن','Improved')} {lab.better} · {t('تراجع','Worsened')} {lab.worse} · {t('ثابت','Unchanged')} {lab.unchanged}</p>
  <p>{t('خطأ النموذج المرجح عند المئين التسعين','Weighted model error at the 90th percentile')} {pct(lab.challenger.p90Pct)}
   {' · '}{t('ضمن هامش عشرة بالمئة','Within ten percent')} {pct(lab.challenger.within10Pct)}</p>
  {lab.challenger.p90Pct>=100&&<p role="status">{t('بعض التقديرات شديدة الانحراف. راجع المقارنات قبل استخدام النتائج.','Some estimates have extreme errors. Review comparables before using results.')}</p>}
  <p>{t('اختبار بحثي دون تغيير تقدير العقار. لا يثبت تطابق القطع.','Research only. Does not change pricing or establish parcel identity.')}</p>
  <section className="my-3 rounded border border-slate-600 p-3" data-testid="avm-local-selection">
   <h4 className="font-semibold">{t('اختيار النموذج حسب السوق','Model selection by market')}</h4>
   <p>{t('نقارن أربعة أساليب في الشهر السابق للاختبار ونحتفظ بالوسيط المرجح عند توفر أقل من ثلاثين نمطًا مميزًا.','Four methods compared in the month before testing. Fewer than thirty distinct patterns retain the weighted median.')}</p>
   <dl className="grid grid-cols-2 gap-2 my-2">
    {[[t('وسيط الخطأ','Median error'),pct(selected.medianApePct)],
      [t('المئين التسعون','90th percentile'),pct(selected.p90Pct)],
      [t('ضمن عشرة بالمئة','Within ten percent'),pct(selected.within10Pct)],
      [t('عدد التقديرات','Estimates'),selected.count]].map(([label,value])=>
      <div key={label}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
   </dl>
   <p>{t('متوسط الخطأ النسبي المطلق','Mean absolute percentage error')} · {pct(selected.mapePct)} · {t('ضمن عشرة بالمئة','Within ten percent')} {selected.within10Count} / {selected.count}</p>
   <details data-testid="avm-exact-days" className="my-2">
    <summary>{t('مقارنة الصفقات المطابقة للمساحة حسب اليوم','Compare same-area sales by day')}</summary>
    <p>{t('تجربة بحثية تعطي كل يوم وزنًا واحدًا بأخذ وسيط أسعار المتر لذلك اليوم ثم وسيط آخر ثلاثين يوم بيع متاحًا. يشترط عشرة أيام مختلفة على الأقل في الشريحة نفسها.','Research estimate using the median of daily median rates over up to 30 latest sale days. Requires at least ten distinct days in the same segment.')}</p>
    <p>{t('تقديرات مطابقة','Matched estimates')} {daily.count} · {t('استُخدم الاختيار السابق لعدم كفاية المطابقات','Retained previous selection for insufficient matches')} {daily.fallback}</p>
    {daily.matched&&[[t('السابق على المطابقات','Previous on matched cases'),daily.priorMatched],
      [t('الوسيط اليومي على المطابقات','Daily median on matched cases'),daily.matched],
      [t('النتيجة المجمعة لكل التقديرات','Combined across all estimates'),daily.hybrid]].map(([label,m])=>
      <p className="my-2" key={label}>{label} · {t('متوسط الخطأ المطلق النسبي','Mean absolute percentage error')} {pct(m.mapePct)}
       {' · '}{t('الوسيط','Median')} {pct(m.medianApePct)} · {t('ضمن عشرة بالمئة','Within ten percent')} {m.within10Count} / {m.count}</p>)}
    <p>{t('تطابق المساحة لا يثبت تطابق القطعة أو نوع المبنى. لا يغيّر الاختبار قيمة العقار.','Area matching does not establish parcel or building identity. No valuation is changed.')}</p>
   </details>
   <details data-testid="avm-monitor">
    <summary>{t('مراجعة تراجع الأداء حسب السوق','Review performance regressions by market')} · {monitor.flagged.length} / {monitor.marketCount}</summary>
    <p>{t('تغطية التقدير من المؤهل','Eligible sample coverage')} {pct(monitor.coveragePct)} · {t('تقديرات خارج الشرائح ذات ثلاثين تقديرًا فأكثر','Scored outside segments with at least thirty estimates')} {monitor.unrepresented}</p>
    <p>{t('أكبر عشر شرائح متراجعة بعدد التقديرات. الفرق بالنقاط المئوية بين الاختيار المحلي والنموذج التجميعي على الصفقات نفسها. ارتفاع الخطأ أو انخفاض نسبة الإصابة يستدعي المراجعة.','Ten largest flagged segments by scored count. Percentage point changes from ensemble to local selection on matched sales. Higher error or lower hit rate warrants review.')}</p>
    {monitor.flagged.slice(0,10).map((r,i)=><p key={i} className="my-2">
     <bdi translate="no">{[r.region,r.city,r.classification,r.type].filter(Boolean).join(' · ')}</bdi> · {r.scored} / {r.targets}
     {' · '}{t('تغير متوسط الخطأ','Mean error change')} <bdi>{fmt(r.meanChange,en)}</bdi>
     {' · '}{t('تغير وسيط الخطأ','Median error change')} <bdi>{fmt(r.medianChange,en)}</bdi>
     {' · '}{t('تغير نسبة الإصابة ضمن عشرة بالمئة','Change within ten percent')} <bdi>{fmt(r.within10Change,en)}</bdi>
    </p>)}
   </details>
   <p>{t('عدد التقديرات حسب الطريقة','Estimates by method')}</p>
   <ul>{Object.entries(lab.selection.usage).map(([k,count])=>
    <li key={k}>{t(...methods[k])} · {count}</li>)}</ul>
   <p>{t('نطاق النموذج المنفصل أدناه لا ينطبق على هذا الاختيار.','The separate interval below does not apply to this selection.')}</p>
  </section>
  {interval.count>0?<><p>{t('نموذج منفصل تدرب على خمسة أشهر وعُيّر في الشهر السادس. التغطية المستهدفة ٩٠٪ دون ضمان.','Separate model fitted on five months and calibrated in month six. Target coverage 90%, not guaranteed.')}</p>
   <p>{t('التغطية الفعلية','Observed coverage')} {pct(interval.coveragePct)} ({interval.hits} / {interval.count}) · {t('متوسط عرض النطاق نسبة إلى التقدير','Mean interval width relative to estimate')} {pct(interval.meanWidthPct)}</p></>:
   <p>{t('عينة المعايرة غير كافية','Insufficient calibration sample')}</p>}
 </details>;
}
export function AvmComparison({result,en}){
 const t=(a,b)=>en?b:a;
 if(!result)return <p>{t('تحتاج مقارنة النماذج خمس صفقات مؤهلة على الأقل.','Model comparison requires at least five eligible sales.')}</p>;
 return <div data-testid="avm-comparison" className="rounded-xl bg-slate-900 my-3 p-3">
 <h4 className="text-teal-200 font-bold">{t('مقارنة النماذج المحلية بالريال','Local model comparison in SAR')}</h4>
 {Object.entries(result.totals).map(([id,v])=><p className="flex justify-between gap-2" key={id}><span>{t(...names[id])}</span><b>{fmt(v,en)}</b></p>)}
 <p>{t('الفارق بين أقصى تقديرين نسبة إلى وسيط النماذج','Range relative to model median')} {fmt(result.spreadPct,en)}%</p>
 {result.disagreement&&<p className="text-amber-300">{t('تباعد بمقدار ٢٠٪ أو أكثر، راجع المقارنات.','Spread of 20% or more. Review comparables.')}</p>}
 <p>{t('تطابقت إعادة الحساب. تشترك الطرق في العينة ولا تثبت دقة السوق.','Arithmetic reconciled. Shared samples do not establish market accuracy.')}</p>
 </div>;
}
export default function AvmResearch({data,en,date}){
 const t=(a,b)=>en?b:a;
 const [run,setRun]=useState(null);
 const result=run?.data===data&&run.date===date?run.report:null;
 if(data.incomplete||date<'2026-04-01')return null;
 function calculate(){
  try{setRun({data,date,report:backtest(data.records)});}
  catch{setRun({data,date,report:'HELD'});}
 }
 return <div className="my-3 rounded-xl border border-slate-600 p-3" data-testid="avm-history">
 <button type="button" className="rounded-lg bg-teal-800 p-2" onClick={calculate}>{t('قياس دقة النماذج على المبيعات التاريخية','Measure models against historical sales')}</button>
 <p className="my-2">{t('تدريب على النصف الثاني من ٢٠٢٥ واختبار على الربع الأول من ٢٠٢٦ بالحي والتصنيف وشريحة المساحة. بيانات من مرآة وزارة العدل، دون تحقق مستقل من هوية العقارات أو نوعها الدقيق.','Fit on H2 2025, test on Q1 2026 by district, class and area band. Mirrored Ministry of Justice data without independent parcel or subtype verification.')}</p>
 {result==='HELD'?<p>{t('تحقق من اكتمال الفصول وعدد العقارات وتفرّد المراجع.','Check quarter coverage, property counts and unique references.')}</p>:result&&<>
 <p>{t('المقاسة من المؤهلة','Scored of eligible')} {result.scored} / {result.targets} · {t('دون تقدير','Abstained')} {result.abstained} · {t('اختلاف كبير','Large spread')} {result.disagreements}</p>
 <p>{t('المستبعد من كامل السجلات قبل القياس','Excluded before scoring across all records')} · {result.excluded}</p>
 {result.scored>0&&<div className="overflow-x-auto"><table className="w-full text-center"><thead><tr>
 {[t('النموذج','Model'),t('وسيط الخطأ المطلق ٪','Median absolute error %'),t('المئين التسعون ٪','90th percentile %'),t('ضمن ٢٠٪','Within 20%')].map(h=><th className="p-2" key={h}>{h}</th>)}
 </tr></thead><tbody>{Object.entries(result.metrics).map(([id,v])=><tr className="border-t border-slate-700" key={id}><td>{t(...names[id])}</td>
 {[v.medianApePct,v.p90Pct,v.within20Pct].map((n,i)=><td className="p-2" key={i}>{fmt(n,en)}%</td>)}</tr>)}</tbody></table></div>}
 {result.typeCoverage.disjoint&&<p role="status">{t('امتنع المحرك عن التقدير لاختلاف توافر نوع العقار بين التدريب والاختبار.','No estimates because property type coverage differs between training and test periods.')}</p>}
 {result.scored>0&&<AccuracyLab lab={result.accuracyLab} baseline={result.metrics.ensemble} targets={result.targets} en={en}/>}
 <TreeReview review={result.treeReview} en={en}/>
 </>}
 </div>;
}
