import React,{useState} from 'react';
const {catalog,benchmark,evidenceReview}=require('../ai/local-research');

export default function LocalResearch({id,t,field}){
 const {agent,models}=catalog(id);
 const [state,write]=useState({});
 const [review,show]=useState(null);
 const [scores,score]=useState(null);
 function input(key,a,b){
  return <label>{t(a,b)}<textarea data-local-input={key} dir="auto" className={field} spellCheck={false}
   maxLength={key==='output'||key==='query'?10000:1000000} autoComplete="off" value={state[key]||''}
   onChange={e=>{write({...state,[key]:e.target.value});show(null);score(null);}}/></label>;
 }
 const error=<p role="alert">{t('راجع الصيغة والمراجع والإصدار والمهمة','Check format, references, revision and task')}</p>;
 return <details data-testid="local-research" className="my-3 rounded border border-teal-700 p-3">
  <summary>{t('مختبر الأدلة والنماذج المحلية','Local evidence and model lab')} · {models.length}</summary>
  <p>{t('للاختبارات العامة المصطنعة فقط. لا تدخل وثائق خاصة. لا يتصل المختبر بأي مزود ولا يثبت صحة المصدر أو اعتماد النموذج.',
   'Public synthetic tests only. No private records. No provider calls, source authentication or model approval.')}</p>
  <h4 className="my-2 font-bold">{t('الإصدارات البحثية الإضافية','Additional research revisions')}</h4>
  {models.filter(m=>m.revision).map(m=><p className="my-2 break-all" key={m.id}>
   <bdi translate="no">{m.id} · {m.license} · {m.revision}</bdi> · {m.matched?t('مرشح للمهمة','Task candidate'):
   !m.tasks.length?t('مستبعد لقيد الترخيص','Excluded by license'):t('خارج المهمة','Outside task')}</p>)}
  <details className="my-3" data-testid="local-score">
   <summary>{t('مقارنة نتائج مستقلة عن ملف الإجابات المرجعية','Compare outputs against separate reference labels')}</summary>
   <p dir="ltr" className="break-all">{id} · {agent.task} · PUBLIC_SYNTHETIC</p>
   <p dir="ltr">agent · task · dataClass · referenceId · cases [id, expected]</p>
   <p dir="ltr">SUPPORTED / CONTRADICTED / ABSTAIN</p>
   {input('reference','المرجع بصيغة JSON','Reference JSON')}
   <p dir="ltr">[agent, referenceId, modelId, revision, outputs [id, answer, confidence, costMicros]]</p>
   {input('runs','مصفوفة نتائج نموذجين فأكثر بتكلفة صفرية. أدرج حقل revision كاملًا للمرشحين الإضافيين فقط',
    'Two or more zero-cost model runs as a JSON array. Include the full revision field only for additional candidates')}
   <button type="button" className="p-2 bg-teal-800 rounded" onClick={()=>{
    try{score(benchmark(id,JSON.parse(state.reference),JSON.parse(state.runs)));}catch{score(false);}
   }}>{t('فحص النتائج','Check results')}</button>
   {scores===false&&error}
   {scores&&<div role="status">{t('الخلافات','Disagreements')} · {scores.disagreements}
    {scores.rows.map(r=><p key={r.model} className="break-all"><bdi translate="no">{r.model}</bdi> · {r.count} ·
     {t('الدقة','Accuracy')} {(100*r.accuracy).toFixed(1)}% · {t('إجابات غير آمنة','Unsafe answers')} {r.unsafe} ·
     {t('براير','Brier')} {r.brier.toFixed(3)} · {r.screen==='OFFLINE_SAMPLE_ONLY'?t('عينة بحثية فقط','Research sample only'):t('معلق','Held')}</p>)}</div>}
  </details>
  <details data-testid="local-evidence">
   <summary>{t('مطابقة قراءة صفحة أو تفريغ مقطع','Check a page extraction or transcript')}</summary>
   <p>{t('أدخل مرجعًا يدويًا لكل صفحة أو مقطع بالثواني. يبحث المختبر عن جميع الكلمات ويقارن النص الكامل بمصدر وحيد. لا يحول الصوت إلى نص.',
   'Enter manual references for pages or clips in seconds. All search terms must match a single source. Compare its full text. No speech recognition.')}</p>
   <p dir="ltr">{'[{"kind":"page","ref":"A","page":1,"text":"…"},{"kind":"audio","ref":"B","start":0,"end":10,"text":"…"}]'}</p>
   {input('sources','مصفوفة المراجع','Reference array')}
   {input('query','كلمات البحث','Search terms')}
   {input('output','النص المستخرج أو المفرغ','Extracted text or transcript')}
   <button className="p-2 bg-teal-800 rounded" type="button" onClick={()=>{
    try{show(evidenceReview(JSON.parse(state.sources),state.query,state.output));}catch{show(false);}
   }}>{t('مطابقة الدليل','Match evidence')}</button>
   {review===false&&error}
   {review&&<div role="status">{review.review?<><bdi>{review.review.ref} · {review.review.locator}</bdi>
    <p>{t('معدل خطأ الكلمات','Word error rate')} {(review.review.wordErrorRate*100).toFixed(2)}%</p>
    <p>{review.review.numberConflict?t('تعارض رقمي • مراجعة لازمة','Number conflict • review required'):
     review.review.exact?t('اتساق نصي أولي','Preliminary text match'):t('اختلاف نصي • مراجعة لازمة','Text mismatch • review required')}</p></>:
    <p>{t('تعليق لعدم انفراد الدليل. عدد النتائج','Held without unique evidence. Matches')} {review.count}</p>}</div>}
  </details>
 </details>;
}
