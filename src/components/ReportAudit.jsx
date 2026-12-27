import React,{useEffect,useRef,useState} from 'react';
import {ReportTables} from './ReportTables';

const style='w-full min-w-0 rounded bg-slate-800 p-2';
const button='rounded bg-teal-800 p-2 disabled:opacity-50';
export function ReportAudit({item,save,audit,t,fmt}){
 const file=useRef(null),active=useRef(null);
 const [page,setPage]=useState(1),[source,show]=useState(null),[index,select]=useState(0);
 const [reading,display]=useState(null),[busy,wait]=useState(false),[failed,fail]=useState(false);
 const [peerDate,datePeer]=useState('');
 const [target,choose]=useState('amount');
 useEffect(()=>()=>active.current?.abort(),[]);
 function reset(){
  active.current?.abort();active.current=null;
  show(null);datePeer('');select(0);display(null);fail(false);wait(false);
 }
 async function run(open){
  if(open)reset();
  const controller=open?new AbortController():active.current;
  if(!controller)return;
  active.current=controller;
  const timer=setTimeout(()=>controller.abort(),open?30000:65000);
  wait(true);display(null);fail(false);
  try{
   const result=open?await (await import('../document-intelligence/parsers/report-cell.mjs')).openPage(file.current.files[0],page,controller.signal)
    :await source.read(index);
   if(active.current===controller&&!controller.signal.aborted)(open?show:display)(result);
  }catch{if(active.current===controller)fail(true);}
  finally{
   clearTimeout(timer);
   if(active.current===controller){
    wait(false);
    if(controller.signal.aborted){show(null);fail(true);}
   }
  }
 }
 const annual=item.annual||[];
 const targets={amount:t('القيمة المنشورة','Reported value'),discount:t('خصم الجدول','Table discount'),
  discountCheck:t('خصم الملخص','Summary discount'),cap:t('تخارج الجدول','Table yield'),capCheck:t('تخارج الملخص','Summary yield')};
 if(item.cells?.amount)targets.peer=t('تقييم ثانٍ للأصل والحق نفسيهما','Second appraisal for the same asset and interest');
 if(annual.length){
  targets.terminal=t('صافي التخارج','Net exit');
  annual.forEach((_,i)=>{targets['year'+i]=t('تدفق السنة ','Year flow ')+(i+item.start);});
 }
 const cell=source?.cells[index];
 const matches=reading?.parsed&&reading.parsed.value===cell?.value&&reading.parsed.percent===cell?.percent;
 const rate=['discount','discountCheck','cap','capCheck'].includes(target);
 const allowed=matches&&(target!=='peer'||(peerDate===item.date&&cell.ref.slice(0,64)!==item.cells?.amount?.ref.slice(0,64)&&cell.value>0))&&item.date&&Object.hasOwn(targets,target)&&rate===cell.percent&&
  (rate?cell.value>0&&cell.value<=100:target==='amount'?cell.value>0:target!=='terminal'||cell.value>=0);
 function apply(){
  if(!allowed)return;
  const v={...item,cells:{...item.cells,[target]:{ref:cell.ref,text:cell.value,image:reading.parsed.value,
   date:item.date,percent:cell.percent}}};
  if(target==='amount')Object.assign(v,{amount:cell.value,source:'PDF-'+cell.ref,readback:reading.parsed.value,checkRef:'OCR-'+cell.ref});
  else if(target==='peer')Object.assign(v,{peer:cell.value,peerDate});
  else if(target.startsWith('year'))v.annual=annual.map((n,i)=>'year'+i===target?cell.value:n);
  else Object.assign(v,{[target]:cell.value,dcf:true});
  save(v);display(null);
 }
 const flow=audit.reconciliation;
 return <details className="my-3 rounded border border-slate-600 p-3" data-report-audit="">
  <summary>{t('قراءة خلية من تقرير ومراجعة التدفقات','Read a report cell and reconcile cash flows')}</summary>
  <p>{t('ثبّت تاريخ القيمة أولًا. اختر رقمًا منفردًا في صفحة PDF نصية وطابق صورة الخلية قبل نقلها. راجع هوية الأصل والعملة والوحدة بنفسك.','Set the valuation date first. Select a standalone number in a text PDF and verify the cell image. Check property, currency and units yourself.')}</p>
  <p>{t('قراءة محلية حتى 40 ميغابايت و200 صفحة. لا تُحفظ الصورة. يتضمن التصدير بصمة الملف ومرجع الخلية المنقولة.','Local only, up to 40 MB and 200 pages. Images are temporary. Exports include file digests and applied cell references.')}</p>
  <input className={style} ref={file} type="file" accept="application/pdf" aria-label={t('تقرير التقييم','Valuation report')} onChange={reset}/>
  <label>{t('رقم الصفحة','Page number')}<input className={style} type="number" min="1" max="200" value={page} onChange={e=>{reset();setPage(e.target.value===''?'':Number(e.target.value));}}/></label>
  <button type="button" className={button} disabled={busy} data-open-page="" onClick={()=>run(true)}>{t('استخراج أرقام الصفحة','Extract page numbers')}</button>
  <ReportTables {...{source,item,save,audit,t,fmt,busy}} pick={i=>{display(null);select(i);}}/>
  {source&&<>
   <label>{t('الخلية بترتيب النص وموقعها بالنقاط','Cell in text order and position in points')}
    <select className={style} dir="ltr" data-cell="" disabled={busy} value={index} onChange={e=>{display(null);select(Number(e.target.value));}}>
     {source.cells.map((c,i)=><option key={i} value={i}>{i+1} · {c.label} · X {Math.round(c.x)} Y {Math.round(c.y)}</option>)}
    </select></label>
   <button className={button} type="button" disabled={busy} data-read-cell="" onClick={()=>run(false)}>{t('مطابقة الصورة بالنص','Compare image to text')}</button>
  </>}
  {busy&&<button className={button} type="button" onClick={reset}>{t('جارٍ الفحص، إلغاء','Checking, cancel')}</button>}
  {failed&&<p role="alert">{t('تعذرت القراءة. تحقق من الملف والصفحة أو استخدم المراجعة اليدوية.','Unable to read. Check file and page or review manually.')}</p>}
  {reading&&<section data-cell-check="">
   <img src={reading.preview} className="max-w-full" alt={t('صورة الخلية','Cell image')}/>
   <p role="status">{t('النص','Text')} {cell.label} · {t('الصورة','Image')} {reading.parsed?String(reading.parsed.value)+(reading.parsed.percent?'%':''):'—'}</p>
   {matches?<><label>{t('وجهة الرقم','Destination')}<select className={style} value={target} onChange={e=>choose(e.target.value)}>
    {Object.entries(targets).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {target==='peer'&&<label>{t('تاريخ التقييم الثاني من ملف مختلف','Date of second appraisal from a different file')}<input type="date" value={peerDate} onChange={e=>datePeer(e.target.value)}/></label>}
    <button type="button" className={button} disabled={!allowed} data-apply-cell="" onClick={apply}>{t('راجعت الوحدة والتاريخ، انقل الرقم','Unit and date checked, apply')}</button>
    {!allowed&&<p>{t('أكمل التاريخ واختر حقلًا يطابق الوحدة.','Enter the date and choose a compatible unit.')}</p>}</>:
    <p>{t('اختلاف أو قراءة غير محسومة. أوقف نقل الرقم.','Mismatch or uncertain reading. Transfer blocked.')}</p>}
  </section>}
  <p>{t('خلايا منقولة بمراجعها','Referenced cells applied')} {Object.keys(item.cells||{}).length}</p>
  {audit.comparison&&<p>{t('التقييم الثاني ناقص الأول بالريال','Second less first in SAR')} {fmt(audit.comparison.gap)} · {fmt(audit.comparison.gapPct)}%</p>}
  {item.peer!=null&&<button type="button" className="underline" onClick={()=>{const cells={...item.cells};delete cells.peer;save({...item,cells,peer:null,peerDate:null,otherTable:null});}}>{t('إزالة المقارنة الثانية','Remove second comparison')}</button>}
  {!annual.length?<button type="button" className={button} data-start-flow="" onClick={()=>save({...item,dcf:true,start:1,annual:[null]})}>{t('مراجعة خصم التدفقات السنوية','Check annual cash flow discounting')}</button>:
  <fieldset data-flow-review="">
   <legend>{t('التدفقات قبل التمويل بالريال','Unlevered cash flows in SAR')}</legend>
   <p>{t('أدخل صافي الدخل السنوي دون التخارج. يضاف صافي التخارج مرة في آخر فترة. فروق التقريب تبقى للمراجعة.','Exclude disposal from annual income. Net exit is added once in the last period. Rounding differences remain open.')}</p>
   <label>{t('أول سنة','First year')}<select value={item.start} onChange={e=>save({...item,start:Number(e.target.value)})}><option>0</option><option>1</option></select></label>
   {annual.map((v,i)=><label key={i}>{t('السنة ','Year ')}{i+item.start}<input className={style} type="number" step="0.01" value={v??''}
    onChange={e=>save({...item,annual:annual.map((n,j)=>i===j?(e.target.value===''?null:Number(e.target.value)):n)})}/></label>)}
   <button className={button} type="button" disabled={annual.length>=10} onClick={()=>save({...item,annual:[...annual,null]})}>{t('إضافة سنة','Add year')}</button>
   <button className={button} type="button" disabled={annual.length<=1} onClick={()=>{const cells={...item.cells};delete cells['year'+(annual.length-1)];choose('amount');save({...item,annual:annual.slice(0,-1),cells});}}>{t('حذف آخر سنة','Remove last year')}</button>
   <label>{targets.terminal}<input className={style} type="number" step="0.01" value={item.terminal??''} onChange={e=>save({...item,terminal:e.target.value===''?null:Number(e.target.value)})}/></label>
   {flow&&['table','summary'].map(k=><p key={k}>{k==='table'?t('بخصم الجدول','At table discount'):t('بخصم الملخص','At summary discount')} {fmt(flow[k].value)} · {t('الفرق عن المنشور','Gap to report')} {fmt(flow[k].gap)}</p>)}
   <button className="underline" type="button" onClick={()=>{choose('amount');save({...item,annual:null,terminal:null,cells:Object.fromEntries(Object.entries(item.cells||{}).filter(([k])=>!k.startsWith('year')&&k!=='terminal'))});}}>{t('مسح مراجعة التدفقات','Clear flow review')}</button>
  </fieldset>}
 </details>;
}
