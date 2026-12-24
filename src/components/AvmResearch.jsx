import TreeReview from './TreeReview.jsx';
import React,{useState} from 'react';
const {backtest}=require('../market/avm-research');
const names={regression:['انحدار المساحة اللوغاريتمي','Log area regression'],neighbors:['الجيران الأقرب بالمساحة','Nearest by area'],baseline:['وسيط المتر','Median'],trimmed:['متوسط بعد قص ٢٠٪ من كل طرف','20% trimmed mean'],recent:['متوسط مرجح بالحداثة','Recency weighted mean'],ensemble:['وسيط النماذج الثلاثة','Median of models']};
const fmt=(v,en)=>new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(v);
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
 {result.scored>0&&<div className="overflow-x-auto"><table className="w-full text-center"><thead><tr>
 {[t('النموذج','Model'),t('وسيط الخطأ المطلق ٪','Median absolute error %'),t('المئين التسعون ٪','90th percentile %'),t('ضمن ٢٠٪','Within 20%')].map(h=><th className="p-2" key={h}>{h}</th>)}
 </tr></thead><tbody>{Object.entries(result.metrics).map(([id,v])=><tr className="border-t border-slate-700" key={id}><td>{t(...names[id])}</td>
 {[v.medianApePct,v.p90Pct,v.within20Pct].map((n,i)=><td className="p-2" key={i}>{fmt(n,en)}%</td>)}</tr>)}</tbody></table></div>}
 {result.typeCoverage.disjoint&&<p role="status">{t('امتنع المحرك عن التقدير لاختلاف توافر نوع العقار بين التدريب والاختبار.','No estimates because property type coverage differs between training and test periods.')}</p>}
 <TreeReview review={result.treeReview} en={en}/>
 </>}
 </div>;
}
