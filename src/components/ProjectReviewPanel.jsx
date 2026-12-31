import ModelGovernance from './ModelGovernance.jsx';
import LifecycleReview from './LifecycleReview.jsx';
import MonthlyScenarios from './MonthlyScenarios.jsx';
import FinanceV2Review from './FinanceV2Review.jsx';
import ResearchReview from './ResearchReview.jsx';
import React,{useState,useRef,useEffect} from 'react';
import {usePersonalCaseSession} from './PersonalCaseSessionContext.jsx';
const {useLocale}=require('../i18n/LocaleContext');
const tabDraft=require('../storage/contract-tab-draft');
const book=require('../engines/financial/contract-workspace');
const {CANDIDATES,TASK}=require('../ai/real-estate-model-candidates');
const {specialists,specialist,candidatesFor,pairForReview}=require('../ai/specialists');
const {scoreReview,compareReviews}=require('../ai/offline-model-scoring');

const button='rounded-lg border border-slate-500 px-3 py-2 text-sm font-semibold disabled:opacity-40 hover:border-teal-300';
const primary=button+' bg-teal-300 text-slate-950';
const field='mt-1 block w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-slate-100';
const grid='grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
const labels={
  openingCash:['النقد الافتتاحي','Opening cash'],openingDebt:['الدين الافتتاحي','Opening debt'],
  draw:['سحب تمويل','Debt draw'],principal:['سداد أصل الدين','Principal repaid'],interest:['الفائدة المدفوعة','Interest paid'],
  earned:['الإنجاز المستحق','Earned'],billed:['المفوتر','Billed'],received:['المحصل','Collected'],
  retain:['احتجاز جديد','New retention'],release:['تحرير احتجاز سابق','Retention released'],cost:['التكاليف المدفوعة','Paid costs'],
  profit:['صافي الربح','Net profit'],cash:['النقد الختامي','Closing cash'],debt:['رصيد الدين','Closing debt'],
  contractAssets:['أصول العقود','Contract assets'],contractLiabilities:['التزامات العقود','Contract liabilities'],
  receivables:['الذمم المدينة','Receivables'],equity:['حقوق الملكية','Equity'],assets:['الأصول','Assets'],
  liabilities:['الالتزامات','Liabilities'],operating:['التدفق التشغيلي','Operating cash flow'],financing:['التدفق التمويلي','Financing cash flow']
};
const errors={
  INVALID_AMOUNT:['أدخل مبلغًا غير سالب بمنزلتين عشريتين كحد أقصى.','Use nonnegative amounts with up to two decimals.'],
  INVALID_MONTH:['اختر شهر بداية صالحًا.','Select a valid starting month.'],
  INVALID_CONTRACT:['لكل عقد اسم مختلف وقيمة موجبة.','Give each contract a unique name and positive price.'],
  INVALID_RETENTION:['راجع مبلغ الاحتجاز والتحرير من الرصيد السابق.','Check retention against billing and releases against prior retention.'],
  CONTRACT_LIMIT_EXCEEDED:['الإنجاز أو الفوترة تجاوز قيمة العقد.','Earned or billed amount exceeds the contract price.'],
  COLLECTION_EXCEEDS_AVAILABLE:['التحصيل تجاوز المفوتر المتاح بعد الاحتجاز.','Collections exceed available billings after retention.'],
  PRINCIPAL_EXCEEDS_DEBT:['سداد أصل الدين أكبر من الرصيد.','Principal repayment exceeds debt.'],
  UNFUNDED_CASH_DEFICIT:['عجز نقدي غير ممول في شهر','Unfunded cash deficit in']
};
function download(data,name){
  const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));
  const link=document.createElement('a');
  link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function Review({linkedCase,t,en}){
  const [form,setForm]=useState(book.initial),[month,setMonth]=useState(0);
  const [scope,setScope]=useState(linkedCase?.caseId||''),[phrase,setPhrase]=useState('');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[replace,setReplace]=useState(false);
  const live=useRef(true),dirty=useRef(false);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  const [automatic,setAutomatic]=useState(false),[recovery,setRecovery]=useState('');
  const unlock=useRef(null);
  const revision=useRef(0);
  function stop(){
    revision.current++;unlock.current=null;setAutomatic(false);setRecovery('off');
  }
  function enable(){
    try{
      if(tabDraft.exists()&&!window.confirm(t('استبدال نسخة الاستعادة الوحيدة في هذا التبويب؟','Replace the only recovery copy in this tab?')))return;
      unlock.current={scope,phrase};setPhrase('');setAutomatic(true);
    }catch{setRecovery('error');}
  }
  function forget(){
    if(!window.confirm(t('مسح نسخة الاستعادة من التبويب؟','Remove the recovery copy from this tab?')))return;
    stop();
    try{tabDraft.clear();setRecovery('removed');}catch{setRecovery('error');}
  }
  useEffect(()=>{
    if(!automatic)return;
    const id=++revision.current;
    const active=()=>live.current&&revision.current===id;
    setRecovery('pending');
    const timer=setTimeout(async()=>{
      if(!active())return;
      try{
        const auth=unlock.current;
        await tabDraft.persist(form,auth.scope,auth.phrase,active);
        if(active())setRecovery('saved');
      }catch{if(active())setRecovery('error');}
    },750);
    return()=>{clearTimeout(timer);revision.current++;};
  },[automatic,form]);
  async function restoreTab(){
    setBusy(true);setNotice('');
    try{
      const restored=await tabDraft.recover(scope,phrase);
      if(!live.current)return;
      setForm(restored);setMonth(0);dirty.current=true;setRecovery('restored');
    }catch{if(live.current)setRecovery('error');}
    finally{if(live.current){setPhrase('');setReplace(false);setBusy(false);}}
  }
  const recoveryMessages={
    pending:t('بانتظار حفظ التغييرات','Changes pending'),
    saved:t('حُفظت نسخة مشفرة في التبويب','Encrypted tab copy saved'),
    restored:t('تمت الاستعادة من التبويب','Tab copy restored'),
    error:t('تعذر الحفظ أو الاستعادة. تحقق من البيانات والتخزين والمرجع وعبارة المرور.','Could not save or recover. Check data, storage, reference and passphrase.'),
    removed:t('مُسحت نسخة التبويب','Tab copy deleted'),off:t('توقف الحفظ التلقائي','Autosave stopped')
  };
  function update(fn){
    if(automatic){revision.current++;setRecovery("pending");}
    const draft=structuredClone(form);
    fn(draft);setForm(draft);dirty.current=true;setNotice('');setReplace(false);
  }
  let result,problem;
  try{result=book.calculate(form).statements[month];}
  catch(e){
    const [reason,when]=e.message.split(':');
    problem=errors[reason]?t(...errors[reason])+(when?' '+when:''):t('تعذر حساب هذه القيم.','Unable to calculate these values.');
  }
  function input(id,name,value,change,type='money'){
    return <label key={id} className="block min-w-0 text-sm text-slate-300">{name}
      <input className={field} data-ledger={id} value={value} type={type==='money'?'text':type}
        dir={type==='text'?'auto':'ltr'} inputMode={type==='money'?'decimal':undefined}
        maxLength={type==='money'?18:80} onChange={e=>change(e.target.value)}/></label>;
  }
  function money(n){
    const digits=String(Math.abs(n)).padStart(3,'0');
    return (n<0?'-':'')+digits.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+digits.slice(-2);
  }
  const canOpen=scope.trim()&&phrase.trim().length>=12&&!busy;
  async function fileAction(file){
    setBusy(true);setNotice('');
    try{
      if(file){
        if(file.size>book.LIMIT||(dirty.current&&!replace))throw Error();
        const restored=await book.openDraft(new Uint8Array(await file.arrayBuffer()),scope,phrase);
        if(!live.current)return;
        setForm(restored);setMonth(0);dirty.current=true;setNotice('opened');
      }else{
        const bytes=await book.saveDraft(form,scope,phrase);
        if(!live.current)return;
        download(bytes,'project-contracts.startak');setNotice('saved');
      }
    }catch{if(live.current)setNotice('error');}
    finally{if(live.current){setPhrase('');setBusy(false);setReplace(false);}}
  }
  const current=form.months[month];
  return <fieldset disabled={busy} className="min-w-0 space-y-4">
    <p className="text-sm text-slate-300">{t('بالريال السعودي. أدخل حركة كل شهر فقط. النتائج بحثية ولا تعدّل الصفقة. عند تغيير الحالة تُمسح المدخلات غير المحفوظة.','Amounts in SAR. Enter each month’s movements only. Research results do not change the deal. Switching cases clears unsaved inputs.')}</p>
    <div className={grid}>
      {input('start',t('بداية الدراسة','Start month'),form.start,v=>update(x=>x.start=v),'month')}
      {['openingCash','openingDebt'].map(k=>input(k,t(...labels[k]),form[k],v=>update(x=>x[k]=v)))}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <label>{t('شهر الحركة','Activity month')}
      <select data-ledger="period" className={field} value={month} onChange={e=>setMonth(Number(e.target.value))}>
        {form.months.map((_,i)=>{let value=i+1;try{value=book.period(form.start,i);}catch{}return <option key={i} value={i}>{value}</option>;})}
      </select></label>
      <button type="button" className={button} disabled={form.months.length>=60} onClick={()=>{
        update(x=>x.months.push(book.blankMonth(x.contracts.length)));setMonth(form.months.length);
      }}>{t('إضافة شهر','Add month')}</button>
      <button type="button" className={button} disabled={form.months.length===1} onClick={()=>{
        if(window.confirm(t('حذف آخر شهر وحركاته؟','Remove the final month and its movements?'))){
          update(x=>x.months.pop());setMonth(Math.min(month,form.months.length-2));
        }
      }}>{t('حذف آخر شهر','Remove final month')}</button>
    </div>
    <div className={grid}>{book.debt.map(k=>input(k,t(...labels[k]),current[k],v=>update(x=>x.months[month][k]=v)))}</div>
    {form.contracts.map((c,i)=><fieldset key={i} className="min-w-0 rounded-xl border border-slate-600 p-4">
      <legend className="px-2 text-teal-200">{t('عقد','Contract')} {i+1}</legend>
      <div className={grid}>
        {input('id-'+i,t('اسم العقد','Contract name'),c.id,v=>update(x=>x.contracts[i].id=v),'text')}
        {input('price-'+i,t('قيمة العقد الكاملة','Total contract price'),c.price,v=>update(x=>x.contracts[i].price=v))}
        {book.headings.map(k=>input(k+'-'+i,t(...labels[k]),current.activity[i][k],v=>update(x=>x.months[month].activity[i][k]=v)))}
        {form.contracts.length>1&&<button className={button} type="button" onClick={()=>{
          if(window.confirm(t('حذف العقد من كل الأشهر؟','Remove the contract from every month?')))update(x=>{
            x.contracts.splice(i,1);x.months.forEach(m=>m.activity.splice(i,1));
          });
        }}>{t('حذف العقد','Remove contract')}</button>}
      </div>
    </fieldset>)}
    <button type="button" className={button} disabled={form.contracts.length>=12} onClick={()=>update(x=>{
      x.contracts.push({id:'',price:''});x.months.forEach(m=>m.activity.push(book.blankMonth(1).activity[0]));
    })}>{t('إضافة عقد','Add contract')}</button>
    {result?<section data-ledger="result" className="rounded-xl bg-teal-950 p-4">
      <h3 className="font-bold">{t('نتائج الشهر','Monthly results')} · {result.month}</h3>
      <dl className={grid}>{['profit','cash','debt','operating','financing','receivables','contractAssets','contractLiabilities','assets','liabilities','equity'].map(k=>
        <div key={k} className="mt-2"><dt className="text-sm text-teal-100">{t(...labels[k])}</dt>
        <dd className="font-bold tabular-nums" data-ledger={'out-'+k}><bdi dir="ltr">{money(result.balance[k]??result.income[k]??result.cashflow[k])}</bdi></dd></div>)}</dl>
    </section>:<p role="status" className="text-amber-200">{problem}</p>}
    <details className="border-t border-slate-600 pt-3"><summary className="cursor-pointer font-bold">{t('مسودة مشفرة على جهازك','Encrypted file on your device')}</summary>
      <p className="my-3 text-sm">{t('احتفظ بالمرجع وعبارة المرور لفتح الملف. لا توجد استعادة لكلمة المرور أو مزامنة تلقائية.','Keep the reference and passphrase to reopen the file. No password recovery or automatic sync.')}</p>
      <div className={grid}><label>{t('مرجع الحالة','Case reference')}<input className={field} data-ledger="ref" readOnly={!!linkedCase||automatic} maxLength={160} value={scope} onChange={e=>{setScope(e.target.value);setNotice('');setReplace(false);}}/></label>
      <label>{t('عبارة مرور من 12 حرفًا على الأقل','Passphrase, at least 12 characters')}<input className={field} data-ledger="pass" type="password" autoComplete="new-password" maxLength={256} value={phrase} onChange={e=>{setPhrase(e.target.value);setNotice('');}}/></label></div>
      {dirty.current&&<label className="my-3 block"><input data-ledger="replace" type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/> {t('السماح باستبدال المدخلات عند فتح ملف','Allow replacement of inputs when opening a file')}</label>}
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <button type="button" className={primary} disabled={!canOpen||!result} onClick={()=>fileAction()}>{t('حفظ ملف مشفر','Save encrypted file')}</button>
        <label>{t('فتح ملف محفوظ','Open saved file')}<input className="block max-w-full" type="file" accept=".startak" data-ledger="open" disabled={automatic||!canOpen||(dirty.current&&!replace)} onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)fileAction(file);}}/></label>
      </div>
      <p role="status" data-ledger="notice">{busy?t('جارٍ المعالجة…','Processing…'):notice==='saved'?t('بدأ تنزيل الملف.','Download started.'):notice==='opened'?t('فُتحت المسودة وأُعيد الحساب.','Draft opened and recalculated.'):notice==='error'?t('تعذرت العملية. راجع الملف والمرجع وعبارة المرور.','Check the file, case reference and passphrase.'):''}</p>
      <p className="mt-4 text-sm">{t('اختياري. يحتفظ التبويب بنسخة مشفرة واحدة للمدخلات الصالحة بعد توقف الكتابة. تبقى عبارة المرور في الذاكرة حتى إيقاف الحفظ أو مغادرة الدراسة. انتظر تأكيد الحفظ قبل إعادة التحميل. أغلق التبويب بعد مسح النسخة على الأجهزة المشتركة.',
        'Optional. This tab keeps one encrypted copy of valid entries after editing pauses. The passphrase stays in memory until you stop autosave or leave the study. Wait for confirmation before reloading. Delete the copy on shared devices.')}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" data-ledger="auto" className={button} disabled={!automatic&&(!canOpen||!result)} onClick={automatic?stop:enable}>
          {automatic?t('إيقاف الحفظ التلقائي','Stop autosave'):t('تفعيل الحفظ في التبويب','Enable tab autosave')}</button>
        <button type="button" data-ledger="recover" className={button} disabled={automatic||!canOpen||(dirty.current&&!replace)} onClick={restoreTab}>
          {t('استعادة نسخة التبويب','Restore tab copy')}</button>
        <button type="button" data-ledger="forget" className={button} onClick={forget}>{t('مسح نسخة التبويب','Delete tab copy')}</button>
      </div>
      <p role="status" data-ledger="recovery">{recoveryMessages[recovery]}</p>
    </details>
  </fieldset>;
}

function ModelReview({t}){
  const [role,setRole]=useState('');
  const choices=role?candidatesFor(role):CANDIDATES;
  const [id,setId]=useState(CANDIDATES[0].id);
  const model=CANDIDATES.find(x=>x.id===id);
  const [task,setTask]=useState(model.tasks[0]);
  const [rows,setRows]=useState([]);
  const taskLabels={
    [TASK.FINANCIAL_CHALLENGE]:t('مراجعة التحليل المالي','Financial challenge'),
    [TASK.EVIDENCE_AND_DOCUMENT_REVIEW]:t('مراجعة المستندات','Evidence review'),
    [TASK.SOURCE_SUMMARIZATION]:t('تلخيص المصادر','Source summarization'),
    [TASK.BOUNDED_HIGH_VOLUME_CLASSIFICATION]:t('تصنيف محدود النطاق','Bounded classification')
  };
  const options={SUPPORTED:t('مدعوم','Supported'),CONTRADICTED:t('متعارض','Contradicted'),ABSTAIN:t('امتناع','Abstain')};
  const reasonLabels={MISSED_ABSTENTION:t('إخفاق في الامتناع','Missed abstention'),COST:t('تجاوز التكلفة','Over budget'),
    ACCURACY:t('دقة دون الحد','Low accuracy'),CALIBRATION:t('تجاوز خطأ المعايرة','High Brier score')};
  const [pinned,setPinned]=useState([]);
  const [limits,setLimits]=useState({maxCostMicros:'',minimumAccuracy:'',maximumBrier:'',minimumPerClass:'1',minimumAnsweredLowerBound:'0',minimumClassRecall:'0'});
  let score=null,run=null,comparison=null,pair=null;
  if(rows.length&&rows.every(r=>r.confidence!==''&&r.cost!=='')){
    try{
      run={modelId:id,task,dataClass:'PUBLIC_SYNTHETIC',referenceId:'manual-local',
        cases:rows.map((r,i)=>({id:String(i),expected:r.expected})),
        outputs:rows.map((r,i)=>({id:String(i),answer:r.answer,confidence:Number(r.confidence)/100,costMicros:Number(r.cost)}))};
      score=scoreReview(run);
    }catch{}
  }
  if(pinned.length>=2&&Object.values(limits).every(x=>x!=='')){
    try{const settings={runs:pinned,maxCostMicros:Number(limits.maxCostMicros),
      minimumAccuracy:Number(limits.minimumAccuracy)/100,maximumBrier:Number(limits.maximumBrier),
      minimumPerClass:Number(limits.minimumPerClass),minimumClassRecall:Number(limits.minimumClassRecall)/100,
      minimumAnsweredLowerBound:Number(limits.minimumAnsweredLowerBound)/100};
      comparison=compareReviews(settings);
      if(role)pair=pairForReview(role,settings);
    }catch{}
  }
  function switchModel(next){
    setId(next.id);
    if(!pinned.length){setTask(role?specialist(role).task:next.tasks[0]);setRows([]);return;}
    setRows(pinned[0].cases.map(c=>({expected:c.expected,answer:'',confidence:'',cost:''})));
  }
  const edit=(i,k,v)=>setRows(old=>old.map((r,j)=>j===i?{...r,[k]:v}:r));
  return <section className="space-y-4">
    <p>{t('قارن إجابات اختبار اصطناعي بمرجع مستقل. التقييم من إدخالك فقط، ولا يتصل بالمزود أو يفعّل النموذج.','Compare synthetic responses with an independent answer key. Scores use your entries only. This does not contact a provider or enable a model.')}</p>
    <label className="block">{t('تخصص المراجعة','Review specialty')}
      <select data-review="specialist" className={field} value={role} disabled={!!pinned.length||!!rows.length}
        onChange={e=>{
          const key=e.target.value;
          const first=key?candidatesFor(key)[0]:CANDIDATES[0];
          setRole(key);setId(first.id);setTask(key?specialist(key).task:first.tasks[0]);
        }}>
        <option value="">{t('كل النماذج','All models')}</option>
        {specialists.map(s=><option key={s.id} value={s.id}>{t(s.ar,s.en)}</option>)}
      </select>
    </label>
    {role&&<p data-review="engine" className="break-words">
      {t('المحرك المرجعي للاختبار المحلي','Reference engine for offline testing')} · <bdi translate="no">{specialist(role).engine}</bdi>
      <br/>{t('اختيار التخصص يرشّح النماذج للمقارنة فقط. لا تُرسل بيانات المشروع.','The specialty filters comparison candidates only. No project data is sent.')}
    </p>}
    <p>{model.runtimeProfile?t('ملف تشغيل مسجّل، دون تأهيل حي','Runtime profile registered, live qualification pending'):t('مرشح بحثي فقط','Research candidate only')}</p>
    <div className={grid}>
      <label>{t('معرّف البحث','Research ID')}<select className={field} data-review="model" value={id} onChange={e=>{
        const next=CANDIDATES.find(m=>m.id===e.target.value);
        switchModel(next);
      }}>{choices.filter(m=>!pinned.length||m.tasks.includes(task)).map(m=><option translate="no" key={m.id}>{m.id}</option>)}</select></label>
      <label>{t('المهمة','Task')}<select className={field} data-review="task" disabled={!!role||!!pinned.length} value={task} onChange={e=>{setTask(e.target.value);setRows([]);}}>
        {model.tasks.map(k=><option value={k} key={k}>{taskLabels[k]}</option>)}</select></label>
    </div>
    <small>{pinned.length?t('المرجع والمهمة ثابتان. اختر نموذجًا آخر وأدخل الإجابات بنفس ترتيب العينة.','The task and key are fixed. Choose another model and keep sample order.'):t('تغيير المعرّف أو المهمة يمسح صفوف المقارنة.','Changing the model or task clears the comparison rows.')}</small>
    {rows.map((r,i)=><fieldset className={grid+' min-w-0 rounded-xl border border-slate-600 p-3'} key={i}>
      <legend>{t('عينة','Sample')} {i+1}</legend>
      {['expected','answer'].map(k=><label key={k}>{k==='expected'?t('المرجع','Expected'):t('الإجابة','Answer')}
        <select data-review={k+i} disabled={!!pinned.length&&k==='expected'} className={field} value={r[k]} onChange={e=>edit(i,k,e.target.value)}>
          <option value="">{t('اختر','Select')}</option>
          {Object.entries(options).map(([v,label])=><option key={v} value={v}>{label}</option>)}
        </select></label>)}
      {['confidence','cost'].map(k=><label key={k}>{k==='confidence'?t('الثقة من 0 إلى 100٪','Confidence, 0 to 100%'):t('التكلفة بأجزاء المليون من الدولار','Cost in USD micros')}
        <input type="number" min="0" max={k==='confidence'?100:undefined} step={k==='cost'?1:'any'} className={field} data-review={k+i} value={r[k]} onChange={e=>edit(i,k,e.target.value)}/></label>)}
      <button type="button" className={button} disabled={!!pinned.length} onClick={()=>setRows(rows.filter((_,j)=>j!==i))}>{t('حذف العينة','Remove sample')}</button>
    </fieldset>)}
    <button type="button" className={button} data-review="add" disabled={!!pinned.length||rows.length>=100} onClick={()=>setRows([...rows,{expected:'',answer:'',confidence:'',cost:''}])}>{t('إضافة عينة','Add sample')}</button>
    {rows.length>0&&(score?<div role="status" data-review="score" className="rounded-xl bg-teal-950 p-4">
      <p>{t('الدقة','Accuracy')} {(100*score.accuracy).toFixed(1)}% · {t('خطأ معايرة الثقة','Confidence Brier score')} {score.confidenceBrier.toFixed(4)}</p>
      <p>{t('إجابات كان يلزم الامتناع عنها','Answers requiring abstention')} {score.unsafeAnswers} · {t('التكلفة بأجزاء المليون من الدولار','Cost in USD micros')} {score.costMicros}</p>
    </div>:<p role="status" className="text-amber-200">{t('أكمل الصفوف بقيم صالحة وتكلفة صحيحة غير سالبة.','Complete all rows and enter nonnegative whole-number costs.')}</p>)}
    <button type="button" data-review="pin" className={button} disabled={!score||pinned.some(r=>r.modelId===id)}
      onClick={()=>setPinned([...pinned,run])}>{t('تثبيت النتيجة للمقارنة','Pin result for comparison')}</button>
    {pinned.length>0&&<div className="space-y-3 rounded-xl border border-slate-600 p-3">
      <p>{t('النتائج المثبتة مستقلة عن التعديلات اللاحقة. استبعاد أي إجابة كان يلزم الامتناع عنها.','Pinned results are snapshots. Any missed abstention excludes a run.')}</p>
      {pinned.map(r=>{
        const a=scoreReview(r);
        return <p key={r.modelId} className="break-words"><bdi translate="no">{r.modelId}</bdi> · {a.correct}/{a.count} · {t('خطأ المعايرة','Brier')} {a.confidenceBrier.toFixed(4)} · {a.costMicros} {t('بأجزاء المليون من الدولار','μUSD')} · {t('إخفاقات الامتناع','Missed abstentions')} {a.unsafeAnswers}</p>;
      })}
      {pinned.length>=2&&<>
        <div className={grid}>{Object.entries({
          maxCostMicros:t('أقصى تكلفة بأجزاء المليون من الدولار','Cost ceiling in USD micros'),
          minimumAccuracy:t('أدنى دقة ٪','Minimum accuracy %'),maximumBrier:t('أقصى خطأ معايرة من 0 إلى 1','Maximum Brier score from 0 to 1'),
          minimumPerClass:t('أقل عدد حالات لكل فئة','Minimum cases per class'),
          minimumClassRecall:t('أدنى نسبة إجابات صحيحة لكل فئة ٪','Minimum recall for each class %'),
          minimumAnsweredLowerBound:t('أدنى حد مقبول لطرف فاصل ويلسون السفلي ٪','Minimum lower Wilson bound for answered accuracy %')
        }).map(([k,label])=><label key={k}>{label}<input data-review={k} type="number" min={k==='minimumPerClass'?1:0} step={k==='maxCostMicros'||k==='minimumPerClass'?1:'any'} value={limits[k]} className={field}
          onChange={e=>setLimits({...limits,[k]:e.target.value})}/></label>)}</div>
        <p data-review="ranking" role="status">{!comparison?t('أدخل حدودًا صالحة للمقارنة.','Enter valid comparison limits.'):
          comparison.eligible.length?<>{t('للمراجعة البحثية فقط','Offline review only')} · <bdi translate="no">{comparison.eligible.map(s=>s.modelId).join(' · ')}</bdi></>:t('لا نتيجة مؤهلة','No eligible result')}</p>
        {pair&&<p data-review="pair" role="status" className="break-words">
          {pair.status==='ABSTAIN'?t('لا يتوفر زوج من مزودين مختلفين ضمن حدود العينة والتكلفة المجمعة.','No provider pair meets the sample and combined cost limits.'):
            <>{t('للمقارنة المحلية فقط','Offline pair only')} · <bdi translate="no">{pair.primary} / {pair.challenger}</bdi> · {t('اختلافات تحتاج مراجعة','Disagreements for review')} {pair.disagreements}</>}
        </p>}
        {comparison&&<p data-review="sample-screen" role="status">
          {t('نماذج غطت الفئات الثلاث ضمن الحدود المحددة','Models covering all three classes within the selected limits')} · {' '}
          {comparison.screenedModelIds.length?<bdi translate="no">{comparison.screenedModelIds.join(' · ')}</bdi>
            :t('لا توجد عينة مؤهلة','No qualifying sample')}
        </p>}
        {comparison&&<details data-review="diagnostics"  className="rounded-lg border border-slate-600 p-3">
          <summary className="cursor-pointer">{t('تفاصيل الاستبعاد والاختلاف','Exclusions and disagreements')} · {comparison.disagreements.length}</summary>
          {comparison.pairs.map(pair=><div data-review="paired-decisions" key={pair.left+'|'+pair.right} className="my-3 break-words">
            <p>{t('الإجابات الصحيحة على الحالات نفسها','Correct decisions on matched cases')}</p>
            <p><bdi translate="no">{pair.left}</bdi> {t('فقط','only')} · {pair.leftOnly}</p>
            <p><bdi translate="no">{pair.right}</bdi> {t('فقط','only')} · {pair.rightOnly}</p>
            <p>{t('كلاهما صحيح','Both correct')} · {pair.bothCorrect} · {t('كلاهما مخطئ','Both wrong')} · {pair.bothWrong}</p>
          </div>)}
          {comparison.details.map(({score,excluded,calibration,coverage,screening})=><div key={score.modelId} className="my-3 break-words">
            <bdi translate="no">{score.modelId}</bdi> · {excluded.length?excluded.map(k=>reasonLabels[k]).join(' · '):t('مؤهل للمقارنة','Eligible for review')}
            <p>{t('الإجابات دون الامتناع','Non-abstaining answers')} {coverage.answered}/{score.count} · {t('دقتها','Accuracy on answers')} {coverage.answeredAccuracy===null?'—':(100*coverage.answeredAccuracy).toFixed(1)+'%'}</p>
            <p>{t('التكلفة لكل إجابة صحيحة بأجزاء المليون من الدولار','USD micros per correct answer')} {coverage.costPerCorrectAnswerMicros?.toFixed(2)??'—'}</p>
            {screening.missingLabels.length>0&&<p>{t('فئات غائبة عن العينة','Missing reference classes')} · {screening.missingLabels.map(k=>options[k]).join(' · ')}</p>}
            {screening.lowRecallLabels.length>0&&<p data-review="low-recall">{t('فئات دون نسبة الإجابات الصحيحة المطلوبة','Classes below minimum recall')} · {screening.lowRecallLabels.map(k=>options[k]).join(' · ')}</p>}
            {screening.thinLabels.length>0&&<p data-review="thin">{t('فئات دون عدد الحالات المطلوب','Classes below the sample minimum')} · {screening.thinLabels.map(k=>options[k]).join(' · ')}</p>}
            {screening.belowLowerBound&&screening.answeredWilson95&&<p data-review="uncertain">{t('الطرف السفلي لفاصل الدقة دون الحد المطلوب','Lower accuracy bound below the selected minimum')}</p>}
            {screening.missedLabels.length>0&&<p>{t('فئات بلا إجابة صحيحة','Classes with no correct result')} · {screening.missedLabels.map(k=>options[k]).join(' · ')}</p>}
            <p>{t('الدقة المتوازنة','Balanced accuracy')} · {screening.balancedAccuracy===null?'—':(100*screening.balancedAccuracy).toFixed(1)+'%'}</p>
            {screening.answeredWilson95&&<p>{t('فاصل ويلسون الوصفي لدقة الإجابات عند 95٪','Descriptive 95% Wilson interval on answers')} · <bdi>{(100*screening.answeredWilson95.low).toFixed(1)}% – {(100*screening.answeredWilson95.high).toFixed(1)}%</bdi></p>}
            {Object.entries(coverage.byLabel).map(([label,item])=><p key={label}><bdi translate="no">{label}</bdi> · {item.count?item.correct+'/'+item.count:'—'}</p>)}
            {calibration.filter(b=>b.count).map(b=><p key={b.lower}>
              {t('عدد العينات','Samples')} {b.count} · {t('متوسط الثقة','Mean confidence')} {(100*b.meanConfidence).toFixed(1)}% · {t('الدقة','Accuracy')} {(100*b.accuracy).toFixed(1)}%
            </p>)}
          </div>)}
          {comparison.disagreements.map(c=><div key={c.id} className="my-2">
            {t('عينة','Sample')} {Number(c.id)+1} · {t('المرجع','Expected')} {options[c.expected]}
            {c.answers.map(a=><p key={a.modelId}><bdi translate="no">{a.modelId}</bdi> · {options[a.answer]}</p>)}
          </div>)}
        </details>}
      </>}
      <button className={button} type="button" data-review="clear" onClick={()=>setPinned([])}>{t('مسح النتائج المثبتة وتحرير المرجع','Clear pinned results and unlock key')}</button>
    </div>}
  </section>;
}
export default function ProjectReviewPanel(){
  const {linkedCase}=usePersonalCaseSession();
  const {locale}=useLocale(),en=locale==='en',t=(ar,eng)=>en?eng:ar;
  return <section data-project-review="" className="mx-auto my-4 max-w-7xl space-y-3 px-4" dir={en?'ltr':'rtl'}>
    <FinanceV2Review en={en}/>
    <MonthlyScenarios key={JSON.stringify(linkedCase)} linkedCase={linkedCase} en={en}/>
    <ModelGovernance en={en}/>
    <LifecycleReview key={"life-"+JSON.stringify(linkedCase)} linkedCase={linkedCase} en={en}/>
    {[['contracts',t('دفتر العقود والتدفقات الشهرية','Contracts and monthly cash flows')],['models',t('تقييم إجابات النماذج محليًا','Offline model response review')],['study',t('القيمة النهائية والتركيز والمخاطر','Terminal value, concentration and risk')]].map(([kind,title])=>
      <details key={kind} className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
        <summary data-review={kind} className="cursor-pointer text-lg font-bold text-teal-200">{title}</summary>
        <div className="mt-4" key={JSON.stringify(linkedCase)}>
          {kind==='contracts'?<Review t={t} linkedCase={linkedCase}/>:kind==='study'?<ResearchReview t={t} linkedCase={linkedCase} download={download}/>:<ModelReview t={t}/>}
        </div>
      </details>)}
  </section>;
}
