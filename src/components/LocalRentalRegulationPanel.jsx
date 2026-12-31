import React,{useState,useRef,useEffect,useLayoutEffect} from 'react';
import {usePersonalCaseSession} from './PersonalCaseSessionContext.jsx';
const {useLocale}=require('../i18n/LocaleContext.js');
const {reviewLocalRentalRegulation,MAX_BYTES}=require('../regulation/local-rental-regulation-review');
const READY='READY_FOR_PROFESSIONAL_RENTAL_REGULATION_REVIEW';
export default function LocalRentalRegulationPanel(){
 const {locale}=useLocale(),en=locale==='en',t=(ar,eng)=>en?eng:ar;
 const {linkedCase}=usePersonalCaseSession();
 const [caseId,setCase]=useState(''),[property,setProperty]=useState(''),[date,setDate]=useState(''),[result,setResult]=useState(null),[busy,setBusy]=useState(false);
 const epoch=useRef(0),fileRef=useRef(null);
 const clear=()=>{epoch.current++;setResult(null);setBusy(false);if(fileRef.current)fileRef.current.value='';};
 useEffect(()=>()=>{epoch.current++;},[]);
 useLayoutEffect(()=>{clear();setCase(linkedCase?.caseId||'');setProperty('');setDate('');},[linkedCase?.caseId,linkedCase?.name,linkedCase?.mode]);
 async function load(file){
  const token=++epoch.current;setResult(null);setBusy(false);if(!file)return;
  const held=code=>({status:'HOLD_LOCAL_RENTAL_REGULATION',blockers:[code],reviews:[],riskFlags:[]});
  if(file.size>MAX_BYTES){setResult(held('C15_FILE_LIMIT'));return;}
  setBusy(true);
  try{const raw=await file.text();const next=await reviewLocalRentalRegulation({text:raw,expectedCaseId:caseId.trim(),expectedPropertyRef:property.trim(),asOfDate:date});if(epoch.current===token)setResult(next);}
  catch{if(epoch.current===token)setResult(held('C15_LOCAL_REVIEW_FAILED'));}
  finally{if(epoch.current===token)setBusy(false);}
 }
 const ready=result?.status===READY;
 const n=v=>typeof v==='number'&&Number.isFinite(v)?new Intl.NumberFormat(en?'en-SA':'ar-SA',{maximumFractionDigits:2}).format(v):'—';
 const fields=[[t('معرف الحالة المتوقع','Expected case ID'),caseId,setCase,'c15-case'],[t('مرجع العقار المتوقع','Expected property reference'),property,setProperty,'c15-property'],[t('تاريخ المراجعة','Review date'),date,setDate,'c15-date']];
 const download=()=>{if(!ready)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...result,kind:'LOCAL_RESEARCH_DRAFT'},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='local-rental-regulation-review.json';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);};
 return <section data-testid="local-rental-regulation" dir={en?'ltr':'rtl'} className="mt-4 rounded-xl border border-slate-700 bg-slate-950/30 p-3 text-slate-100">
 <h3 className="text-sm font-semibold">{t('مراجعة حسابية لضوابط الإيجار المقدمة','Arithmetic review of supplied rental constraints')}</h3>
 <p className="mt-2 text-xs text-amber-200">{t('بحث محلي يعتمد على قيود يقدمها المختص، ولا يحدد النظام الواجب التطبيق أو قانونية الإيجار أو صحة المستندات، ولا يعدل العقود.','Local research using professionally supplied constraints. It does not determine applicable law, legal compliance, document authenticity or amend leases.')}</p>
 <div className="mt-3 grid gap-2 md:grid-cols-3">{fields.map(([label,value,set,id])=><label key={id} className="text-xs">{label}<input data-testid={id} type={id==='c15-date'?'date':'text'} maxLength={160} readOnly={id==='c15-case'&&!!linkedCase} value={value} onChange={e=>{clear();set(e.target.value);}} className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2"/></label>)}</div>
 <label className="mt-3 block text-xs">{t('ملف العقود وسجل الإيجارات والقيود والمقترحات وسياسة المراجعة','Leases, rent roll, supplied constraints, proposals and review policy')}<input ref={fileRef} type="file" data-testid="c15-file" accept=".json,application/json" disabled={busy||!caseId.trim()||!property.trim()||!date} onChange={e=>load(e.target.files?.[0])} className="mt-1 block w-full"/></label>
 <p className="mt-2 text-xs text-slate-400">{t('يعاد الحساب على هذا المتصفح فقط؛ لا حفظ تلقائي ولا رفع للملف.','Recalculated in this browser only; no automatic storage or upload.')}</p>
 <button type="button" data-testid="c15-reset" onClick={clear} className="mt-2 rounded border border-slate-700 px-3 py-2 text-xs">{t('مسح المراجعة','Clear review')}</button>
 {busy&&<p role="status" className="text-xs">{t('جارٍ التحقق المحلي','Checking locally')}</p>}
 {result&&<p data-testid="c15-status" data-status={result.status} className="mt-3 text-xs">{ready?t('مراجعة حسابية مكتملة — مراجعة مستقلة مطلوبة','Arithmetic review complete — independent review required'):t('معلّق — النتائج محجوبة','HOLD — results suppressed')}</p>}
 {result&&!ready&&<ul className="text-xs text-amber-200">{result.blockers.map(code=><li key={code}><code className="break-all">{code}</code></li>)}</ul>}
 {ready&&<div data-testid="c15-result" className="mt-3 text-xs"><div className="overflow-x-auto"><table className="w-full min-w-[560px]"><thead><tr>{[t('المقترح','Proposal'),t('الإيجار الحالي بالريال','Current annual SAR'),t('الحد السنوي المدخل','Supplied annual bound'),t('فترة الإشعار بالأيام','Elapsed notice days'),t('المقارنة الحسابية','Arithmetic comparison')].map(x=><th key={x} className="p-2 text-start">{x}</th>)}</tr></thead><tbody>{result.reviews.map(x=><tr key={x.proposalId} className="border-t border-slate-800"><td data-user-content className="p-2">{x.proposalId}</td><td className="p-2">{n(x.currentContractedAnnualRentSar)}</td><td className="p-2">{n(x.numericCheck?.maximumProfessionallySuppliedAnnualRentSar)}</td><td className="p-2">{n(x.numericCheck?.elapsedNoticeDays)}</td><td className="p-2">{x.numericCheck?.arithmeticWithinSuppliedBound===true?t('ضمن الحد المدخل','Within supplied bound'):x.numericCheck?.arithmeticWithinSuppliedBound===false?t('خارج الحد المدخل','Outside supplied bound'):t('غير منطبق','Not applicable')}</td></tr>)}</tbody></table></div>
 <ul className="mt-2 text-amber-200">{result.riskFlags.map(x=><li key={x}><code className="break-all">{x}</code></li>)}</ul>
 <button type="button" data-testid="c15-export" disabled={busy} onClick={download} className="mt-3 rounded border border-slate-700 px-3 py-2">{t('تصدير مسودة المراجعة','Export review draft')}</button></div>}
 </section>;
}
