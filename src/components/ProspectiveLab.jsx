import React,{useRef,useState,useEffect} from 'react';
import {Sample} from './FieldQuality.jsx';
const {readDashboard}=require('../market/prospective-dashboard');
const vault=require('../market/prospective-vault');
const storage=require('../storage/browser-local-storage-provider');
const action='min-h-11 rounded-lg border border-slate-500 px-3 py-2 text-sm disabled:opacity-50';
export default function ProspectiveLab({caseId,propertyRef,asOf,en}){
 const head=typeof __STARTAK_BUILD_METADATA__==='undefined'?null:__STARTAK_BUILD_METADATA__.sourceCommit;
 const t=(a,b)=>en?b:a;
 const [view,set]=useState(null),[proof,write]=useState(''),[error,warn]=useState(false);
 const [filter,choose]=useState('all'),[page,move]=useState(0),[focus,select]=useState(0);
 const [busy,wait]=useState(false);
 const scope={caseId,propertyRef,asOf,head};
 const [version,mark]=useState(undefined),[saved,pin]=useState(false),[status,notify]=useState('');
 const [pass,secret]=useState(''),[confirm,approve]=useState(false);
 const token=useRef(0),record=useRef(null),box=useRef(null);
 const ready=!!(head&&propertyRef?.trim().length>=2&&propertyRef.length<=128&&asOf);
 const locked=!!version&&!view,validPass=pass.trim().length>=12;
 function reset(){
  token.current++;record.current=null;set(null);write('');warn(false);wait(false);choose('all');
  move(0);select(0);secret('');approve(false);notify('');pin(false);
 }
 useEffect(()=>{
  if(!ready)return;
  let active=true;
  function refresh(){
   reset();
   vault.current(storage,scope).then(v=>{if(active)mark(v);},()=>{if(active)mark(false);});
  }
  function changed(e){
   if(e.key===null||e.key===storage.NAMESPACE+vault.keyOf(scope))refresh();
  }
  refresh();
  window.addEventListener('storage',changed);
  window.addEventListener('pagehide',reset);
  return ()=>{active=false;token.current++;record.current=null;
   window.removeEventListener('storage',changed);window.removeEventListener('pagehide',reset);};
 },[caseId,head,propertyRef,asOf]);
 useEffect(()=>{
  if(!view&&!pass&&!proof)return;
  const root=box.current;
  let timer;
  function arm(){clearTimeout(timer);timer=setTimeout(reset,300000);}
  arm();
  root.addEventListener('pointerdown',arm);root.addEventListener('keydown',arm);
  return ()=>{clearTimeout(timer);root.removeEventListener('pointerdown',arm);root.removeEventListener('keydown',arm);};
 },[view,pass,proof]);
 function show(next,stored){
  record.current={data:next.data,witness:next.witness};
  set(next.view);pin(stored);select(next.view.index);choose('all');move(Math.floor(next.view.index/10));write('');
 }
 async function operate(mode,file){
  if(busy||!ready)return;
  const seq=++token.current,active=()=>seq===token.current;
  wait(true);warn(false);notify('');secret('');approve(false);
  try{
   if(mode==='unlock'){
    const result=await vault.unlock(storage,scope,pass,view);
    if(active()){mark(result.version);show(result,true);}
   }else if(mode==='save'||mode==='delete'){
    if(mode==='delete'?!confirm:!record.current)throw Error();
    const updated=await vault.commit(storage,scope,pass,version,mode==='delete'?null:record.current,active);
    if(!active())return;
    mark(updated);
    if(mode==='delete'){reset();notify(t('حُذفت النسخة المحلية فقط.','Local copy removed.'));}
    else{pin(true);notify(t('حُفظت نسخة مشفّرة على هذا الجهاز.','Encrypted copy saved on this device.'));}
   }else if(mode==='export'){
    const {data,witness}=record.current;
    const text=await vault.pack(scope,data,witness,pass);
    if(!active())return;
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='startak-private-followup.json';
    try{document.body.appendChild(a);a.click();}
    finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
    notify(t('طُلب تنزيل ملف مشفّر. تحقّق من حفظه قبل مغادرة الصفحة.','Encrypted download requested. Check your downloads before leaving.'));
   }else{
    const encrypted=mode==='transfer';
    if(locked||file.size>(encrypted?132096:65536))throw Error();
    const witness=proof.trim().toLowerCase(),text=await file.text();
    const data=encrypted?null:JSON.parse(text);
    const next=encrypted?await vault.importTransfer(scope,text,pass,witness,view):
     {data,witness,view:readDashboard(data,witness,scope,view)};
    if(version!==false&&await vault.current(storage,scope)!==version)throw Error();
    if(active())show(next,false);
   }
  }catch{if(active())warn(mode);}
  finally{if(active())wait(false);}
 }
 function open(e){
  const file=e.target.files?.[0];e.target.value='';
  if(file)operate(e.target.hasAttribute('data-vault-import')?'transfer':'open',file);
 }
 const labels={POINT:t('تقدير نقطي','Point estimate'),INSUFFICIENT:t('نقص أدلة','Insufficient evidence'),
  CONFLICT:t('تعارض','Conflicting evidence'),DISPERSION:t('تشتت','Dispersion')};
 const filters=[['all',t('الكل','All')],['matched',t('مُطابق','Matched')],['waiting',t('بانتظار المطابقة','Pending')],['held',t('امتناع','Abstained')]];
 const list=k=>view?.slots.map((s,i)=>({...s,i})).filter(s=>k==='all'||(k==='matched'?s.matched:k==='waiting'?!s.matched:s.state!=='POINT'))||[];
 const current=list(filter),selected=view?.slots[focus];
 function jump(k,n){
  const items=list(k);
  choose(k);move(n);select(items[n*10]?.i??-1);
 }
 return <details ref={box} data-prospective-lab="" className="my-3 min-w-0 rounded-xl border border-teal-700 bg-slate-950/80 p-3 text-slate-100 break-words">
  <summary className="min-h-11 cursor-pointer py-2 font-bold text-teal-200">{t('مختبر التحقق المستقبلي','Prospective validation lab')}</summary>
  <div className="space-y-3">
   <p className="text-sm text-slate-300">{t('متابعة ١٠٠ عقار بعد تثبيت التوقعات. افتح ملف المتابعة المختصر من الأمين فقط. الحفظ المشفّر اختياري. لا إرسال تلقائي.','Track 100 properties after forecasts are sealed. Open only the custodian’s status file. Optional encrypted storage. No automatic transfers.')}</p>
   {!ready?<p role="status" className="text-amber-200">{!head?t('تحتاج نسخة مرتبطة بإصدار موثق.','A revision-bound build is required.'):t('أدخل مرجع الأصل وتاريخ القياس المطابقين للتسجيل أعلاه.','Enter the registered property reference and date above.')}</p>:<>
    <p className="text-sm"><bdi translate="no" data-user-content="">{propertyRef}</bdi> · <bdi>{asOf}</bdi></p>
    <p className="text-sm text-teal-200" data-vault-status="" role="status">{locked?t('نسخة مشفّرة مقفلة. افتحها قبل التحديث.','Locked copy. Unlock before updating.'):
     saved?t('العرض يطابق النسخة المحفوظة على هذا الجهاز.','View matches this device’s saved copy.'):
     view?t('العرض في الذاكرة فقط. احفظ التحديث قبل المغادرة.','In memory only. Save the update before leaving.'):
     t('لم يُفتح ملف بعد.','No file open.')}</p>
    {view&&<section data-mobile-progress="" className="space-y-3">
     <div className="rounded-xl bg-teal-950 p-3">
      <div className="flex flex-wrap items-center justify-between gap-1"><h4 className="text-teal-100">{t('مطابقة التنفيذ','Sale matching')}</h4>
       <strong className="text-2xl tabular-nums" dir="ltr">{view.matched} / 100</strong></div>
      <progress className="my-2 h-2 w-full accent-teal-400" value={view.matched} max="100" aria-label={t('مطابقة التنفيذ','Sale matching')}/>
      <p className="text-sm text-teal-100">{view.matched<100?t('المتبقي للمطابقة','Pending matches')+' · '+(100-view.matched):t('اكتملت المطابقة حسب ملف الأمين','All matched per custodian file')}</p>
     </div>
     <dl className="grid grid-cols-2 gap-2 text-sm">{[[t('تقديرات نقطية','Point forecasts'),view.points],[t('نطاقات مثبتة','Sealed ranges'),view.ranges],
      [t('امتناع عن التقدير','Abstentions'),100-view.points],[t('دون نطاق','No range'),100-view.ranges]].map(([k,v])=>
      <div key={k} className="rounded-lg bg-slate-800 p-2"><dt>{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>
     <p className="text-sm text-slate-300">{t('وقت التثبيت العالمي','Sealed at UTC')} <bdi translate="no">{view.utc.slice(0,16).replace('T',' ')}</bdi></p>
     <button type="button" className={action+' w-full text-teal-200'} data-current-slot="" onClick={()=>{choose('all');move(Math.floor(view.index/10));select(view.index);}}>
      {t('عرض عقاري','Show my property')} · {view.index+1} · {view.slots[view.index].matched?t('مُطابق','Matched'):t('قيد المتابعة','Pending')}</button>
     <div className="grid grid-cols-2 gap-2">{filters.map(([k,name])=><button key={k} type="button" data-lab-filter={k} aria-pressed={k===filter}
      className={action+(k===filter?' bg-teal-800':'')} onClick={()=>jump(k,0)}>{name} ({list(k).length})</button>)}</div>
     {current.length?<><div className="grid grid-cols-5 gap-1" dir="ltr">{current.slice(page*10,page*10+10).map(s=>
      <button key={s.i} type="button" data-slot={s.i+1} aria-pressed={focus===s.i} aria-label={(s.i+1)+' '+(s.matched?t('مُطابق','Matched'):t('قيد المتابعة','Pending'))}
       className={'min-h-11 rounded-md text-sm tabular-nums '+(s.matched?'bg-teal-800':'bg-slate-700')+(focus===s.i?' ring-2 ring-white':'')} onClick={()=>select(s.i)}>
       {s.i+1}{s.matched?' ✓':''}</button>)}</div>
     <div className="flex flex-wrap items-center justify-between gap-1">
      <button className={action} type="button" disabled={!page} onClick={()=>jump(filter,page-1)}>{t('السابق','Previous')}</button>
      <bdi dir="ltr">{page+1} / {Math.ceil(current.length/10)}</bdi>
      <button className={action} type="button" disabled={(page+1)*10>=current.length} onClick={()=>jump(filter,page+1)}>{t('التالي','Next')}</button>
     </div></>:<p>{t('لا عقارات بهذا المرشح.','No matching properties.')}</p>}
     {selected&&<p data-slot-detail="" role="status" className="rounded-lg border border-slate-600 p-3">
      {focus===view.index?t('عقاري','My property'):t('العقار','Property')} {focus+1} · {selected.matched?t('مُطابق','Matched'):t('قيد المتابعة','Pending')} · {labels[selected.state]} · {selected.range?t('بنطاق','Range available'):t('دون نطاق','No range')}</p>}
     {view.report?<Sample s={view.report} t={t} linked/>:<p className="text-sm text-amber-200">{t('المطابقة لا تقيس الدقة. يظهر القياس بعد اكتمال المئة وتوفر ملخص المراجع.','Matching is not accuracy. Metrics require all 100 matches and a reviewer summary.')}</p>}
     <button type="button" className={action} onClick={reset}>{t('مسح المتابعة من الشاشة','Clear dashboard')}</button>
    </section>}
    <label className="block text-sm">{t('بصمة ملف المتابعة من الشاهد المستقل (٦٤ خانة)','Status file fingerprint from independent witness (64 characters)')}
     <input data-follow-proof="" disabled={busy} className="mt-1 min-h-11 w-full rounded-lg bg-slate-800 px-2 font-mono" autoComplete="off" spellCheck="false" autoCapitalize="none" dir="ltr" value={proof} onChange={e=>write(e.target.value)}/></label>
    <label className="block text-sm">{view?t('تحديث المتابعة','Update status'):t('فتح ملف المتابعة','Open status file')}
     <input type="file" data-follow-file="" disabled={busy||locked||version===undefined||!/^[0-9a-f]{64}$/i.test(proof.trim())} className="mt-1 block min-h-11 w-full min-w-0 text-xs file:rounded-lg file:border-0 file:bg-teal-700 file:p-3 file:text-white disabled:opacity-50" accept=".json,application/json" onChange={open}/></label>
    <details data-follow-vault="" className="rounded-lg border border-teal-800 p-3 space-y-3" open={locked||undefined}>
     <summary className="cursor-pointer font-bold text-teal-100 py-2">{t('الحفظ المشفّر ونقل التحديثات','Encrypted storage and transfers')}</summary>
     <p className="text-sm">{t('استخدم جهازًا خاصًا مصرحًا به. يُمسح العرض بعد خمس دقائق من الخمول. لا يمكن استرداد عبارة المرور.','Use an authorized private device. The view clears after five idle minutes. Passphrases cannot be recovered.')}</p>
     <label className="block text-sm">{t('عبارة المرور • ١٢ حرفًا على الأقل','Passphrase • at least 12 characters')}
      <input type="password" data-vault-pass="" maxLength={256} disabled={busy} autoComplete="new-password" className="block bg-slate-800 rounded-lg mt-1 p-2 w-full min-h-11" value={pass} onChange={e=>secret(e.target.value)}/></label>
     {version===false&&<p>{t('التخزين المحلي غير متاح.','Local storage unavailable.')}</p>}
     {locked&&<button type="button" data-vault-unlock="" className={action+' w-full bg-teal-800'} disabled={busy||!validPass} onClick={()=>operate('unlock')}>{t('فتح النسخة المحفوظة','Unlock saved copy')}</button>}
     {view&&<>
      <button type="button" data-vault-save="" disabled={busy||!validPass||saved||version===false||version===undefined} className={action+' w-full bg-teal-800'} onClick={()=>operate('save')}>{version?t('حفظ التحديث بالعبارة السابقة','Save update with existing passphrase'):t('حفظ مشفّر على الجهاز','Save encrypted on device')}</button>
      <button type="button" data-vault-export="" disabled={busy||!validPass} className={action+' w-full'} onClick={()=>operate('export')}>{t('تنزيل نسخة مشفّرة للنقل','Download encrypted transfer')}</button>
     </>}
     {!locked&&<>
      <p className="text-sm text-slate-300">{t('للنقل اليدوي بين جهازين استخدم بصمة المتابعة الأصلية أعلاه وعبارة ملف النقل. لا تشاركهما مع الملف.','For manual transfer use the original status fingerprint above and the file passphrase. Keep both separate from the file.')}</p>
      <label className="block text-sm">{t('فتح تحديث مشفّر','Open encrypted update')}
       <input type="file" data-vault-import="" accept=".json,application/json" className="mt-2 block min-h-11 min-w-0 w-full text-xs file:bg-slate-700 file:text-white file:p-3 disabled:opacity-50" disabled={busy||!validPass||version===undefined||!/^[0-9a-f]{64}$/i.test(proof.trim())} onChange={open}/></label>
     </>}
     {version&&view&&<>
      <label className="block text-sm"><input type="checkbox" data-vault-confirm="" checked={confirm} disabled={busy} onChange={e=>approve(e.target.checked)}/> {t('أؤكد حذف نسخة هذا الجهاز','Confirm removal on this device')}</label>
      <button type="button" data-vault-delete="" className={action+' w-full text-rose-200'} disabled={!confirm||!validPass||busy} onClick={()=>operate('delete')}>{t('حذف النسخة المحلية','Remove local copy')}</button>
     </>}
    </details>
    {status&&<p role="status" className="text-sm text-teal-100">{status}</p>}
    {error&&<p role="alert" className="text-amber-200">{error==='open'?t('رُفض الملف. راجع البصمة والإصدار ومرجع العقار والتاريخ وتسلسل المتابعة.','File rejected. Check fingerprint, revision, property, date and follow-up order.'):t('تعذرت العملية. راجع العبارة والملف والبصمة وتوفر التخزين الآمن.','Unable to proceed. Check the passphrase, file, fingerprint and secure storage.')} {view?t('بقي العرض السابق.','Previous view retained.'):null}</p>}
   </>}
  </div>
 </details>;
}
