import React,{useRef,useState,useEffect} from 'react';
import {Sample} from './FieldQuality.jsx';
const {readDashboard}=require('../market/prospective-dashboard');
const action='min-h-11 rounded-lg border border-slate-500 px-3 py-2 text-sm disabled:opacity-50';
export default function ProspectiveLab({propertyRef,asOf,en}){
 const head=typeof __STARTAK_BUILD_METADATA__==='undefined'?null:__STARTAK_BUILD_METADATA__.sourceCommit;
 const t=(a,b)=>en?b:a;
 const [view,set]=useState(null),[proof,write]=useState(''),[error,warn]=useState(false);
 const [filter,choose]=useState('all'),[page,move]=useState(0),[focus,select]=useState(0);
 const [busy,wait]=useState(false);
 const token=useRef(0);
 useEffect(()=>()=>{token.current++;},[]);
 const ready=!!(head&&propertyRef?.trim()&&asOf);
 function reset(){token.current++;set(null);write('');warn(false);wait(false);choose('all');move(0);select(0);}
 async function open(e){
  const file=e.target.files?.[0];e.target.value='';
  if(!file)return;
  const seq=++token.current;wait(true);warn(false);
  try{
   if(!ready||file.size>65536)throw Error();
   const next=readDashboard(JSON.parse(await file.text()),proof.trim().toLowerCase(),{head,propertyRef,asOf},view);
   if(seq!==token.current)return;
   set(next);select(next.index);choose('all');move(Math.floor(next.index/10));write('');
  }catch{if(seq===token.current)warn(true);}
  finally{if(seq===token.current)wait(false);}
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
 return <details data-prospective-lab="" className="my-3 min-w-0 rounded-xl border border-teal-700 bg-slate-950/80 p-3 text-slate-100 break-words">
  <summary className="min-h-11 cursor-pointer py-2 font-bold text-teal-200">{t('مختبر التحقق المستقبلي','Prospective validation lab')}</summary>
  <div className="space-y-3">
   <p className="text-sm text-slate-300">{t('متابعة ١٠٠ عقار بعد تثبيت التوقعات. افتح ملف المتابعة المختصر من الأمين فقط. يبقى في الذاكرة دون حفظ أو إرسال.','Track 100 properties after forecasts are sealed. Open only the custodian’s status file. In memory only, never saved or sent.')}</p>
   {!ready?<p role="status" className="text-amber-200">{!head?t('تحتاج نسخة مرتبطة بإصدار موثق.','A revision-bound build is required.'):t('أدخل مرجع الأصل وتاريخ القياس المطابقين للتسجيل أعلاه.','Enter the registered property reference and date above.')}</p>:<>
    <p className="text-sm"><bdi translate="no" data-user-content="">{propertyRef}</bdi> · <bdi>{asOf}</bdi></p>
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
     {view.report?<Sample s={view.report} t={t}/>:<p className="text-sm text-amber-200">{t('المطابقة لا تقيس الدقة. يظهر القياس بعد اكتمال المئة وتوفر ملخص المراجع.','Matching is not accuracy. Metrics require all 100 matches and a reviewer summary.')}</p>}
     <button type="button" className={action} onClick={reset}>{t('مسح المتابعة من الشاشة','Clear dashboard')}</button>
    </section>}
    <label className="block text-sm">{t('بصمة ملف المتابعة من الشاهد المستقل (٦٤ خانة)','Status file fingerprint from independent witness (64 characters)')}
     <input data-follow-proof="" disabled={busy} className="mt-1 min-h-11 w-full rounded-lg bg-slate-800 px-2 font-mono" autoComplete="off" spellCheck="false" autoCapitalize="none" dir="ltr" value={proof} onChange={e=>write(e.target.value)}/></label>
    <label className="block text-sm">{view?t('تحديث المتابعة','Update status'):t('فتح ملف المتابعة','Open status file')}
     <input type="file" data-follow-file="" disabled={busy||!/^[0-9a-f]{64}$/i.test(proof.trim())} className="mt-1 block min-h-11 w-full min-w-0 text-xs file:rounded-lg file:border-0 file:bg-teal-700 file:p-3 file:text-white disabled:opacity-50" accept=".json,application/json" onChange={open}/></label>
    {error&&<p role="alert" className="text-amber-200">{t('رُفض الملف. راجع البصمة والإصدار ومرجع العقار والتاريخ وتسلسل المتابعة.','File rejected. Check fingerprint, revision, property, date and follow-up order.')} {view?t('بقي العرض السابق.','Previous view retained.'):null}</p>}
   </>}
  </div>
 </details>;
}
