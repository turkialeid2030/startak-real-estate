import DiagnosticText from './DiagnosticText.jsx';
import React,{useState,useRef} from 'react';
const ResearchCsvUpload=require('./ResearchCsvUpload');
const {MODEL_IDS,PREDICTION_IDS,parseChallengerBatch,evaluateChallengers}=
 require('../market/challenger-benchmark-research');
const {useLocale}=require('../i18n/LocaleContext.js');
const {researchSourceLabel,researchNumber}=require('../i18n/research-source-presentation');
const {MAX_CSV_BYTES}=require('../market/public-dataset-import');
export default function ChallengerBenchmarkResearchPanel(){
 const {locale}=useLocale();const en=locale==='en';
 const L=value=>researchSourceLabel(value,locale);
 const fmt=value=>researchNumber(value,locale);
 const [result,setResult]=useState(()=>evaluateChallengers());
 const latest=useRef(0);
 const [notice,setNotice]=useState('');
 async function onFiles(files){
  if(!files.length)return;
  const request=++latest.current;
  setResult(evaluateChallengers());setNotice('');
  if(files.length>MODEL_IDS.length||files.reduce((sum,file)=>sum+file.size,0)>MAX_CSV_BYTES){setNotice({ar:'تجاوز الاختيار حد عدد الملفات أو حجمها الإجمالي.',en:'Too many files or combined size exceeds the limit.'});return;}
  try{
   const texts=await Promise.all(files.map(file=>file.text()));
   if(request!==latest.current)return;
   const parsed=parseChallengerBatch(texts);
   if(parsed.rejected.length){
    setNotice({ar:'توقفت المقارنة لتفادي استبعاد صفوف من العينة. راجع رقم الملف ثم السطر '+parsed.rejected.map(x=>x.file+'/'+x.row).slice(0,20).join('، '),
     en:'Comparison held to preserve the cohort. Check file and line numbers '+parsed.rejected.map(x=>x.file+'/'+x.row).slice(0,20).join(', ')});
    return;
   }
   const evaluated=evaluateChallengers({observations:parsed.records});
   setResult(evaluated);
   if(evaluated.status!=='RESEARCH_MATH_ONLY_EXTERNAL_VERIFICATION_REQUIRED'){
    setNotice({ar:'توقفت المقارنة. تحقق من تطابق العقارات والحقوق والتواريخ والأسعار بين النماذج وعدم تكرار الصفوف وكفاية العينة.',
     en:'Comparison held. Check matching properties, rights, dates and prices, duplicate rows and sample size.'});
    return;
   }
   setNotice({ar:'سجلات مقبولة '+parsed.records.length+'؛ مرفوضة '+parsed.rejected.length+'؛ حالة الموازنة: بحثية غير معتمدة. النتائج رياضية بحثية وليست دقة سوقية معتمدة.',
    en:'Accepted '+parsed.records.length+'; rejected '+parsed.rejected.length+'; comparison status: research-only. Research mathematics only; market accuracy is not independently validated.'});
  }catch{if(request!==latest.current)return;setNotice({ar:'تعذرت مقارنة النماذج؛ تحقق من أعمدة الملف وأسعار التنفيذ والتواريخ.',en:'Model comparison failed; check CSV columns, executed prices, and dates.'});}
 }
 return <section data-testid="challenger-benchmark-research" dir={en?'ltr':'rtl'}
  className="mt-5 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950 p-4 text-slate-100">
  <h3 className="font-bold">{L("اختبار النماذج المتنافسة — عينة عقارات مشتركة")}</h3>
  <p className="mt-2 text-xs text-slate-300">{L("المقارنة الرياضية تستخدم محرك التحقق التاريخي الموجود، وتشترط 30 عقارًا على الأقل والنطاق والتاريخ والصفقة المرجعية نفسها لجميع النماذج. بدون تحقق مستقل من أسعار التنفيذ، لا يجوز إعلان نسبة دقة حقيقية.")}</p>
  <p className="mt-2 text-xs text-slate-400">{en?'Supported models: ':'النماذج المدعومة: '}
   <code translate="no">{PREDICTION_IDS.join('، ')}</code></p>
  <p className="mt-2 text-xs text-slate-300 break-all">{en?'CSV fields: ':'حقول الملف الجدولي: '}<code translate="no">modelId,propertyRef,assetType,city,district,predictedAsOf,predictedValueSar,executedPriceSar,executionDate</code>. {en?'Optional: ':'اختياري: '}<code translate="no">runCostSar,rangeLowSar,rangeHighSar,rightType</code>.</p>
  <div className="rounded border border-slate-600 p-2 text-xs">
    <p className="mb-1 text-slate-200">{L("بيانات المقارنة التجريبية CSV")}</p>
    <p className="mb-2">{en?'Choose up to five files together. Each file allows 300 rows. The combined size limit is 512 KiB. Each selection replaces the previous sample.':'اختر حتى خمسة ملفات معًا، بحد ٣٠٠ صف لكل ملف و٥١٢ كيلوبايت للمجموعة. كل اختيار يستبدل العينة السابقة.'}</p>
    <ResearchCsvUpload multiple testId="challenger-csv" locale={locale} onChange={async e=>{const files=Array.from(e.target.files||[]);e.target.value='';await onFiles(files);}}/>
   </div>
  <p data-testid="challenger-status" className="mt-3 text-xs text-amber-200">
    <DiagnosticText code={result.status} locale={locale}/> | {en?'Common cohort: ':'عينة مشتركة: '}{result.cohortSize} | {en?'External verification: not established':'الاعتماد الخارجي: غير متحقق'}</p>
  {result.status==='RESEARCH_MATH_ONLY_EXTERNAL_VERIFICATION_REQUIRED'&&
   <div className="mt-3 w-full min-w-0 overflow-x-auto">
    <table className="min-w-[650px] w-full text-xs" style={{textAlign:en?'left':'right'}}><thead><tr>
     <th>{L("النموذج")}</th><th>{L("عدد الحالات")}</th><th>{en?"MAE (SAR)":"متوسط الخطأ المطلق بالريال"}</th><th>{en?"MAPE %":"متوسط الخطأ النسبي المطلق ٪"}</th><th>{en?"MdAPE %":"وسيط الخطأ النسبي المطلق ٪"}</th>
     <th>{en?'Signed bias (SAR)':'الانحياز بالريال'}</th><th>{en?'Outside ±10%':'خارج نطاق ±10٪'}</th>
     <th>{L("ضمن هامش 10%")}</th><th>{L("تكلفة المهمة الناجحة ر.س")}</th>
    </tr></thead><tbody>
     {Object.entries(result.metricsByModel).map(([id,v])=><tr key={id}>
      <td><bdi translate="no">{id}</bdi></td><td>{fmt(v.sampleSize)}</td><td>{fmt(v.maeSar)}</td>
      <td>{fmt(v.mapePct)}</td><td>{fmt(v.medianApePct)}</td>
      <td>{fmt(v.biasSar)}</td><td>{fmt(v.outside10Count)}</td><td>{fmt(v.within10Pct)}%</td>
      <td>{fmt(v.costPerCorrectCompletedTaskSar)}</td>
     </tr>)}</tbody></table>
    <p data-testid="challenger-segments" className="my-2 text-xs">
      {en?'Segments with enough cases and a declared property right':'الشرائح ذات العدد الكافي والحق العقاري المحدد'} · {' '}
      {Object.entries(result.metricsByModel).map(([id,v])=><bdi key={id} translate="no" className="mx-1">{id} {v.segments.filter(s=>s.sufficientCoverage).length}/{v.segments.length}</bdi>)}
    </p>
    <p className="my-2 text-xs">{en?'Bias = prediction minus sale price. Cases follow the first appearance of each property.':'الانحياز هو التقدير ناقص سعر البيع. ترقيم الحالات بحسب أول ظهور للعقار.'}</p>
    {Object.entries(result.metricsByModel).map(([id,v])=><details key={id} className="text-xs">
     <summary className="cursor-pointer py-3"><bdi translate="no">{id}</bdi> · {en?'Cases outside ±10%':'الحالات خارج نطاق ±10٪'} ({v.outside10Count})</summary>
     <ol data-testid="benchmark-misses" className="max-h-52 overflow-auto">
      {v.caseErrors.filter(x=>!x.within10).map(x=><li key={x.row}>#{x.row+1} · <bdi>{fmt(x.signedErrorSar)}</bdi> {en?'SAR':'ر.س'} · <bdi>{fmt(x.apePct)}%</bdi></li>)}
     </ol>
    </details>)}
   </div>}
  {notice&&<p role="status" data-testid="challenger-import-status"
   className="mt-2 text-xs text-sky-200">{en?notice.en:notice.ar}</p>}
  <p className="mt-2 text-xs text-amber-200">{L("لا يُسمح بتصنيف نموذج باعتباره الأدق أو تقديم توصية استثمارية حتى تتحقق جهة مستقلة من عينة الصفقات ومنع تسرب التدريب ومعايير المقارنة.")}</p>
 </section>;
}