import LocalResearch from './LocalResearch.jsx';
import React,{useState} from 'react';
const {specialists}=require('../ai/specialists');
const {DATA_CLASS,MODEL_CATALOG_REVIEW_DATE}=require('../ai/real-estate-model-candidates');
const {governance,compareLocal,monitorLocal,readiness}=require('../ai/model-governance');

const arabic={
 FINANCIAL_CHALLENGE:'مراجعة مالية',EVIDENCE_AND_DOCUMENT_REVIEW:'مراجعة المستندات والأدلة',
 SOURCE_SUMMARIZATION:'تلخيص المصادر',BOUNDED_HIGH_VOLUME_CLASSIFICATION:'تصنيف البيانات',
 MODEL_TASK_NOT_BENCHMARKED:'لم يُقَس الأداء لهذه المهمة',
 SOURCE_RIGHTS_NOT_VERIFIED:'حقوق المصدر غير مثبتة',
 MODEL_BENCHMARK_NOT_INDEPENDENTLY_APPROVED:'نتيجة الاختبار تحتاج اعتمادًا مستقلًا',
 PROVIDER_NO_TRAINING_CONTRACT_NOT_VERIFIED:'لم يثبت التزام المزود بعدم التدريب على البيانات',
 PROCESSING_REGION_NOT_VERIFIED:'منطقة المعالجة غير موثقة',
 DLP_AND_PRIVACY_NOT_APPROVED:'ضوابط الخصوصية ومنع تسرب البيانات تحتاج اعتمادًا',
 OWNER_APPROVAL_NOT_VERIFIED:'موافقة المالك غير مثبتة',
 PREVIEW_MODEL_NOT_STABLE_FOR_PRODUCTION:'إصدار تجريبي غير مستقر للإنتاج',
 ZERO_DATA_RETENTION_UNAVAILABLE_WITHOUT_VENDOR_EXCEPTION:'عدم الاحتفاظ بالبيانات يتطلب استثناءً من المزود',
 PRODUCTION_PROVIDER_ACTIVATION_OUTSIDE_CATALOG_SCOPE:'لا يسمح الدليل بتفعيل المزود'
};
export default function ModelGovernance({en}){
 const t=(a,b)=>en?b:a;
 const [id,pick]=useState(specialists[0].id);
 const [scope,change]=useState(DATA_CLASS.PERSONAL_OR_REGULATED);
 const {agent,models}=governance(id,scope);
 const board=React.useMemo(()=>readiness(scope),[scope]);
 const field="block w-full bg-slate-800 rounded p-2 my-2";
 return <details data-model-governance="" className="p-4 rounded-xl bg-slate-900 text-slate-100 break-words">
  <summary className="cursor-pointer font-bold text-teal-200">{t('مركز حوكمة النماذج والوكلاء','Model and agent governance')}</summary>
  <p>{t('مراجعة محلية فقط. لا توجيه حي أو إنفاق. تاريخ مراجعة الأسعار','Offline only. No live routing or spending. Price review')} {MODEL_CATALOG_REVIEW_DATE}</p>
  <details data-testid="model-readiness" className="py-2">
   <summary>{t('تغطية الوكلاء حسب تصنيف البيانات','Agent coverage by data class')} · {board.rows.length} / {board.modelCount}</summary>
   <p>{t('الروابط المحجوبة من إجمالي الترشيحات','Blocked matches out of all nominations')} · {board.blocked} / {board.matches}</p>
   <p>{t('تعرض القائمة الترشيحات لكل وكيل. لا تثبت إتاحة الحساب أو استضافة المعالجة في السعودية.','Nominations per agent. Account access and Saudi processing remain unverified.')}</p>
   {board.rows.map((row,i)=><button type="button" className="block text-start p-2 underline" key={row.id} onClick={()=>pick(row.id)}>
    {en?specialists[i].en:specialists[i].ar} · {row.candidates.length}
   </button>)}
  </details>
  <label>{t('الوكيل','Agent')}<select className={field} value={id} onChange={e=>pick(e.target.value)}>
   {specialists.map(s=><option key={s.id} value={s.id}>{en?s.en:s.ar}</option>)}</select></label>
  <p>{t(arabic[agent.task],agent.task)} · <code>{agent.engine}</code></p>
  <label>{t('تصنيف البيانات','Data class')}<select className={field} value={scope} onChange={e=>change(e.target.value)}>
   {Object.values(DATA_CLASS).map((k,i)=><option key={k} value={k}>{en?k:['اختبار اصطناعي عام','داخلية سرية','شخصية أو منظمة'][i]}</option>)}</select></label>
  <p>{t('المطابق للمهمة حسب السجل','Task matches')} {models.filter(m=>m.matched).length} / {models.length}</p>
  <p className="text-amber-200">{t('جميع النماذج معلّقة. يلزم إثبات المنطقة والخصوصية والتقييم المستقل والموافقة. الحد الأدنى للسياسة بميكرو دولار للرمز ولا يضمن السعر.','All held pending regional, privacy, independent review and approval checks. Policy floor in USD micros per token, no price guarantee.')}</p>
  {models.map(m=><details key={m.id} className="border-b border-slate-700 py-2">
   <summary><bdi translate="no">{m.provider} · {m.id}</bdi> · {m.matched?t('مطابق للمهمة','Task match'):t('خارج المهمة','Outside task')} · {m.floorMicros??'—'}</summary>
   <ul>{m.policy.blockerCodes.map(k=><li key={k}>{t(arabic[k]||'يتطلب مراجعة إضافية',k)}</li>)}</ul>
  </details>)}
  {scope===DATA_CLASS.PUBLIC_SYNTHETIC&&<Lab key={id} id={id} t={t} field={field}/>}
  {scope===DATA_CLASS.PUBLIC_SYNTHETIC&&<LocalResearch key={"research-"+id} id={id} t={t} field={field}/>}
 </details>;
}
function Lab({id,t,field}){
 const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
 const [prior,baseline]=useState(''),[trend,monitor]=useState(null);
 const [raw,set]=useState(''),[result,show]=useState(null);
 return <div>
  <label>{t('ألصق مصفوفة JSON لنتائج اختبار اصطناعي لنموذجين أو أكثر دون أي مستند خاص','Paste synthetic JSON runs for two or more models. No private documents.')}
   <textarea className={field} dir="ltr" maxLength={1000000} value={raw} onChange={e=>{set(e.target.value);show(null);monitor(null);}}/></label>
  <p><code>modelId · task · dataClass · referenceId · cases [id, expected] · outputs [id, answer, confidence, costMicros]</code></p>
  <details className="my-2" data-testid="model-monitor">
   <summary>{t('رصد تغيّر أداء النماذج','Monitor model changes')}</summary>
   <label>{t('نتائج سابقة لنفس النماذج والمرجع والحالات والتصنيفات. أدخل النتائج الحالية أعلاه.','Baseline for the same models, reference, cases and labels. Enter current results above.')}
    <textarea className={field} dir="ltr" maxLength={1000000} value={prior} onChange={e=>{baseline(e.target.value);monitor(null);}}/></label>
   <button type="button" className="rounded bg-teal-800 p-2" onClick={()=>{try{monitor(monitorLocal(id,JSON.parse(prior),JSON.parse(raw)));}catch{monitor(false);}}}>{t('فحص التغير','Measure change')}</button>
   {trend===false&&<p role="alert">{t('تعذر التحقق من تطابق العينتين أو صيغة النتائج','Invalid results or unmatched samples')}</p>}
   {trend&&<div role="status">
    <p>{t('نماذج تحتاج مراجعة التراجع أو التكلفة','Models flagged for regression or cost')} · {trend.flagged}</p>
    <p>{t('فرق عدد الخلافات','Change in disagreements')} · {trend.disagreementDelta}</p>
    {trend.rows.map(r=><p key={r.modelId} className="my-2"><bdi translate="no">{r.modelId}</bdi>
     {' · '}{t('إجابات تغيّرت','Changed answers')} {r.changed}
     {' · '}{t('فرق الدقة بالنقاط المئوية','Accuracy change in percentage points')} {r.accuracyDeltaPp.toFixed(2)}
     {' · '}{t('فرق الإجابات غير الآمنة','Unsafe answer change')} {r.unsafeDelta}
     {' · '}{t('فرق الزمن بالمللي ثانية','Latency change in ms')} {r.latencyDeltaMs??'—'}
     {r.issues.map(k=><span className="text-amber-200" key={k}> · {t(({accuracy:'تراجع الدقة',safety:'تراجع السلامة',recall:'تراجع الاسترجاع',calibration:'تراجع المعايرة',screen:'فقد شروط الفرز',cost:'تكلفة مسجلة'})[k],k)}</span>)}
    </p>)}
    <p>{t('رصد وصفي لعينة ثابتة. لا يثبت تغير السوق أو اعتماد النموذج.','Descriptive fixed-sample check only. No market drift or qualification inferred.')}</p>
   </div>}
  </details>
  <button type="button" className="p-2 bg-teal-800 rounded" onClick={()=>{try{show(compareLocal(id,JSON.parse(raw)));}catch{show(false);}}}>{t('قارن محليًا','Compare offline')}</button>
  {result===false&&<p role="alert">{t('تحقق من الصيغة وتطابق المهمة والعينة','Check format, task and shared sample')}</p>}
  {result&&<div role="status"><p>{t('اختلافات','Disagreements')} {result.disagreements}</p>
   <p>{t("زوج المراجعة المحلي","Local review pair")} · {result.pair.primary?<bdi translate="no">{result.pair.primary+" / "+result.pair.challenger}</bdi>:t("امتناع","Abstain")}</p>
   <p>{t('يشترط الفرز المحلي عشر حالات لكل فئة، ودقة ٩٠٪، واسترجاع كل فئة ٨٠٪، وحدًا أدنى لفاصل ويلسون ٩٥٪ للإجابات غير الممتنعة يبلغ ٨٠٪. لا يثبت الفرز اعتماد المزود.','Offline screen requires ten cases per class, 90% accuracy, 80% recall per class and a 95% Wilson lower bound of 80% for answered cases. Screening does not qualify providers.')}</p>
   {result.scores.map(s=><p key={s.modelId}><bdi translate="no">{s.modelId}</bdi> · {t('الدقة','Accuracy')} {(100*s.accuracy).toFixed(1)}% · {t('إجابات غير آمنة','Unsafe answers')} {s.unsafeAnswers} · {t('التكلفة بميكرو دولار','USD micros')} {s.costMicros} · {t('حجم العينة','Sample size')} {s.count} · {t('امتناع','Abstentions')} {s.abstentions} · {t('أدنى استرجاع','Lowest recall')} {pct(s.minimumRecall)} · {t('حد ويلسون الأدنى','Wilson lower bound')} {pct(s.answeredLower95)} · {s.insufficientSample&&t('عينة ناقصة · ','Insufficient sample · ')} {result.screened.includes(s.modelId)?t('لمراجعة إضافية','Further review'):t('معلق','Held')}</p>)}
  </div>}
 </div>;
}
