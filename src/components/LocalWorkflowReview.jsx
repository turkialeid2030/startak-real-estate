import React, {useEffect, useRef, useState} from 'react';
const {reviewHistorical}=require('../app/linked-historical-review');

const workflows={
 TITLE_PLOT:['الصك وحدود البناء','Title and plot'],
 STRATEGIC:['التحليل الاستراتيجي','Strategic analysis'],
 RELEASE:['جاهزية الإصدار','Release readiness'],
 QUALIFICATION:['التأهيل المستقل','Independent qualification'],
};
const fields={
 titleStatus:['الصك','Title'],plotStatus:['الأرض','Plot'],
 footprintCapSqm:['أقصى مسطح للدور الأرضي (م²)','Footprint cap (m²)'],
 grossFloorCapSqm:['حد إجمالي المسطحات (م²)','Gross floor cap (m²)'],
 strategicStatus:['التحليل','Analysis'],subdivisionStatus:['التقسيم','Subdivision'],
 currentScore:['الموقع الحالي','Current location'],forwardScore:['الجاذبية المستقبلية','Future attraction'],
 integrationStatus:['التكامل','Integration'],uatStatus:['قبول المستخدم','User acceptance'],
 packDecision:['حزمة الإصدار','Release pack'],unresolved:['موانع مفتوحة','Open blockers'],
 privateDecision:['التجربة الخاصة','Private alpha'],controlStatus:['الضوابط','Controls'],
 performanceStatus:['الأداء','Performance'],releaseStatus:['الإصدار','Release'],
};
const arabicStatus={
 READY_FOR_INDEPENDENT_SECURITY_VALIDATION:'جاهز للتحقق الأمني المستقل',
 HOLD_EVIDENCE:'معلّق لاستكمال الأدلة', HOLD:'معلّق', HOLD_STALE_EVIDENCE:'يتطلب تجديد الأدلة',
 READY_FOR_INDEPENDENT_RELEASE_QUALIFICATION:'جاهز للتأهيل المستقل للإصدار',
 READY_FOR_PROFESSIONAL_PLOT_REVIEW:'جاهز للمراجعة المهنية للأرض',
 HOLD_PERFORMANCE_QUALIFICATION:'معلّق حتى تأهيل الأداء',
 READY_FOR_HUMAN_RELEASE_REVIEW:'جاهز للمراجعة البشرية للإصدار',
 CALCULATED:'اكتمل الحساب', NOT_AVAILABLE:'غير متاح',
 FEASIBLE_FOR_SCENARIO_TESTING:'قابل لاختبار السيناريوهات',
 READY_FOR_PROFESSIONAL_REVIEW:'جاهز للمراجعة المهنية',
 READY_FOR_INDEPENDENT_HUMAN_UAT:'جاهز لاختبار قبول مستقل',
};
const messages={
 REVISION:['تحقق من تطابق إصدار الملف وسجلاته مع إصدار التطبيق.','Check file and record revisions against this build.'],
 SIZE:['الحد الأقصى للملف ٢ ميبيبايت.','The file limit is 2 MiB.'],
 INVALID_INPUT:['تعذرت قراءة المدخلات. تحقق من بنية الملف.','Cannot read input. Check the file structure.'],
 UNKNOWN_MODE:['استخدم وضع المراجعة التاريخية.','Use HISTORICAL mode.'],
 UNKNOWN_WORKFLOW:['مسار المراجعة غير معروف.','Unknown review workflow.'],
 SURVEY_AREA:['مساحة المسح لا تطابق مساحة الأرض.','Survey and plot areas differ.'],
 PLOT_SCOPE:['تحقق من العقار والحالة وتوقيت التقييم.','Check property, case and assessment time.'],
 TITLE_INPUT_REQUIRED:['أرفق مدخلات الصك والأرض دون نتيجة مسبقة.','Provide title and plot inputs without computed results.'],
 TITLE_HELD:['لم تكتمل أدلة الصك.','Title evidence is incomplete.'],
 PLOT_HELD:['لم تكتمل مراجعة الأرض.','Plot review is incomplete.'],
 REVIEW_TIME:['توقيت المراجعة غير متطابق.','Review times differ.'],
 QUALIFICATION_SCOPE:['تحقق من بيئة التأهيل وتوقيته.','Check qualification environment and timing.'],
};

export default function LocalWorkflowReview({locale,onBack}){
 const en=locale==='en',lang=en?1:0;
 const head=typeof __STARTAK_BUILD_METADATA__==='undefined'?null:__STARTAK_BUILD_METADATA__.sourceCommit;
 const bound=typeof head==='string' && /^[a-f0-9]{40}$/.test(head);
 const [state,setState]=useState({});
 const sequence=useRef(0);
 useEffect(()=>()=>{sequence.current++;},[]);
 async function read(event){
  const file=event.target.files?.[0];
  event.target.value='';
  const request=++sequence.current;
  if(!file)return setState({});
  if(file.size>2*1024*1024)return setState({error:'SIZE'});
  setState({loading:true});
  try{
   const text=await file.text();
   if(request!==sequence.current)return;
   const input=JSON.parse(text);
   const result=reviewHistorical(input,head);
   const workflow=Object.hasOwn(workflows,input?.workflow)?input.workflow:null;
   setState({workflow,result,error:result.reason});
  }catch{
   if(request===sequence.current)setState({error:'INVALID_INPUT'});
  }
 }
 return <section className="space-y-4 text-sm text-slate-100" data-testid="workflow-review">
  <button autoFocus type="button" className="rounded-lg border p-2" onClick={onBack}>
   {en?'Back to saved deals':'العودة إلى الصفقات المحفوظة'}
  </button>
  <h2 className="font-bold text-base">{en?'Local file review':'مراجعة ملف محلي'}</h2>
  <p>{Object.values(workflows).map(w=>w[lang]).join(en?' · ':'، ')}</p>
  <p className="text-amber-200">{en?'Read-only on this device. No upload, saved changes, evidence acceptance or release authorization.':
   'قراءة على هذا الجهاز فقط دون رفع أو حفظ للتغييرات أو اعتماد أدلة أو إذن بالإطلاق.'}</p>
  {bound?<><code translate="no" className="block break-all" dir="ltr">{head}</code>
   <code translate="no" dir="ltr">HISTORICAL · JSON</code>
   <label className="block">{en?'Choose a HISTORICAL JSON file for this revision':'اختر ملف المراجعة التاريخية لهذا الإصدار'}
    <input className="block w-full mt-2" type="file" accept=".json,application/json" onChange={read}/>
   </label></>:<p role="alert">{en?'Build revision unavailable. Review disabled.':'المراجعة معطلة لغياب معرّف إصدار البناء.'}</p>}
  <div aria-live="polite" className="space-y-2">
   {state.loading && <p>{en?'Reading…':'جارٍ القراءة…'}</p>}
   {state.workflow && <h3 className="font-bold">{workflows[state.workflow][lang]}</h3>}
   {state.error && <p role="alert">{(messages[state.error]||messages.INVALID_INPUT)[lang]} <code translate="no">{state.error}</code></p>}
   {state.result && <dl data-testid="workflow-result" className="space-y-2">
    {Object.entries(fields).filter(([key])=>Object.hasOwn(state.result,key)).map(([key,label])=>
     <div key={key} className="border-t border-slate-600 pt-2">
      <dt>{label[lang]}</dt>
      {!en && arabicStatus[state.result[key]] && <dd>{arabicStatus[state.result[key]]}</dd>}
      <dd translate="no" dir="ltr" className="break-all" data-field={key}>{state.result[key]??'—'}</dd>
     </div>)}
    <dt>{en?'Authorization':'التفويض'}</dt><dd>{en?'On hold. No authorization.':'معلّق دون تفويض'}</dd>
    <dd translate="no" dir="ltr" data-field="decision">{state.result.decision}</dd>
   </dl>}
  </div>
 </section>;
}
