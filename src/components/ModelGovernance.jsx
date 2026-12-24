import React,{useState} from 'react';
const {specialists}=require('../ai/specialists');
const {DATA_CLASS,MODEL_CATALOG_REVIEW_DATE}=require('../ai/real-estate-model-candidates');
const {governance,compareLocal}=require('../ai/model-governance');

export default function ModelGovernance({en}){
 const t=(a,b)=>en?b:a;
 const [id,pick]=useState(specialists[0].id);
 const [scope,change]=useState(DATA_CLASS.PERSONAL_OR_REGULATED);
 const {agent,models}=governance(id,scope);
 const field="block w-full bg-slate-800 rounded p-2 my-2";
 return <details data-model-governance="" className="p-4 rounded-xl bg-slate-900 text-slate-100 break-words">
  <summary className="cursor-pointer font-bold text-teal-200">{t('مركز حوكمة النماذج والوكلاء','Model and agent governance')}</summary>
  <p>{t('مراجعة محلية فقط. لا توجيه حي أو إنفاق. تاريخ مراجعة الأسعار','Offline only. No live routing or spending. Price review')} {MODEL_CATALOG_REVIEW_DATE}</p>
  <label>{t('الوكيل','Agent')}<select className={field} value={id} onChange={e=>pick(e.target.value)}>
   {specialists.map(s=><option key={s.id} value={s.id}>{en?s.en:s.ar}</option>)}</select></label>
  <p dir="ltr">{agent.engine} · {agent.task}</p>
  <label>{t('تصنيف البيانات','Data class')}<select className={field} value={scope} onChange={e=>change(e.target.value)}>
   {Object.values(DATA_CLASS).map((k,i)=><option key={k} value={k}>{en?k:['اختبار اصطناعي عام','داخلية سرية','شخصية أو منظمة'][i]}</option>)}</select></label>
  <p>{t('المطابق للمهمة حسب السجل','Task matches')} {models.filter(m=>m.matched).length} / {models.length}</p>
  <p className="text-amber-200">{t('جميع النماذج معلّقة. يلزم إثبات المنطقة والخصوصية والتقييم المستقل والموافقة. الحد الأدنى للسياسة بميكرو دولار للرمز ولا يضمن السعر.','All held pending regional, privacy, independent review and approval checks. Policy floor in USD micros per token, no price guarantee.')}</p>
  {models.map(m=><details key={m.id} className="border-b border-slate-700 py-2">
   <summary>{m.provider} · {m.id} · {m.matched?t('مطابق للمهمة','Task match'):t('خارج المهمة','Outside task')} · {m.floorMicros??'—'}</summary>
   <ul dir="ltr">{m.policy.blockerCodes.map(k=><li key={k}>{k}</li>)}</ul>
  </details>)}
  {scope===DATA_CLASS.PUBLIC_SYNTHETIC&&<Lab key={id} id={id} t={t} field={field}/>}
 </details>;
}
function Lab({id,t,field}){
 const [raw,set]=useState(''),[result,show]=useState(null);
 return <div>
  <label>{t('ألصق مصفوفة JSON لنتائج اختبار اصطناعي لنموذجين أو أكثر دون أي مستند خاص','Paste synthetic JSON runs for two or more models. No private documents.')}
   <textarea className={field} dir="ltr" maxLength={1000000} value={raw} onChange={e=>{set(e.target.value);show(null);}}/></label>
  <p dir="ltr">modelId · task · dataClass · referenceId · cases [id, expected] · outputs [id, answer, confidence, costMicros]</p>
  <button type="button" className="p-2 bg-teal-800 rounded" onClick={()=>{try{show(compareLocal(id,JSON.parse(raw)));}catch{show(false);}}}>{t('قارن محليًا','Compare offline')}</button>
  {result===false&&<p role="alert">{t('تحقق من الصيغة وتطابق المهمة والعينة','Check format, task and shared sample')}</p>}
  {result&&<div role="status"><p>{t('اختلافات','Disagreements')} {result.disagreements}</p>
   <p>{t("زوج المراجعة المحلي","Local review pair")} · {result.pair.primary?result.pair.primary+" / "+result.pair.challenger:t("امتناع","Abstain")}</p>
   {result.scores.map(s=><p key={s.modelId}>{s.modelId} · {t('الدقة','Accuracy')} {(100*s.accuracy).toFixed(1)}% · {t('إجابات غير آمنة','Unsafe answers')} {s.unsafeAnswers} · {t('التكلفة بميكرو دولار','USD micros')} {s.costMicros} · {result.screened.includes(s.modelId)?t('لمراجعة إضافية','Further review'):t('معلق','Held')}</p>)}
  </div>}
 </div>;
}
