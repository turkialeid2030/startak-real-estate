import React,{useState,useRef} from 'react';
const {reconcileFlows,scenario}=require('../engines/financial/monthly-scenario');

export default function MonthlyScenarios({en}){
 const [rows,setRows]=useState([]),[index,select]=useState(0),[invalid,reject]=useState(false);
 const [values,edit]=useState(['0','','0','0']);
 const version=useRef(0);
 const t=(ar,eng)=>en?eng:ar;
 const row=rows[index];
 async function load(event){
   const file=event.target.files[0],ticket=++version.current;
   setRows([]);select(0);reject(false);edit(['0','','0','0']);
   if(!file)return;
   try{
     if(file.size>1000000)throw Error();
     const parsed=JSON.parse(await file.text());
     if(ticket===version.current)setRows(reconcileFlows(parsed));
   }catch{if(ticket===version.current)reject(true);}
 }
 const [loss,liquidity,preference,sponsorShare]=values.map(Number);
 const terms={loss:loss/100,liquidity,preference:preference/100,sponsorShare:sponsorShare/100};
 let result;
 if(row&&values.every(v=>v.trim())){
   try{result=scenario(row,terms);}catch{result=null;}
 }
 const fmt=(v,p=false)=>v===null?'—':new Intl.NumberFormat(en?'en':'ar-SA',{style:p?'percent':'decimal',maximumFractionDigits:2}).format(v);
 function save(){
   const data={schema:'LOCAL_MONTHLY_REVIEW_1',unit:'SAR',id:row.id,annualRate:row.rate,
     comparison:row.comparison,base:row.base,terms,result,independentlyVerified:false};
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
   const link=document.createElement('a');link.href=url;link.download='monthly-review.json';link.click();
   setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 return <details data-monthly-review className="rounded-2xl border border-teal-700 bg-slate-900 p-4 text-slate-100">
 <summary className="cursor-pointer font-bold text-teal-200">{t('اختبار التدفقات والسيولة وتوزيع الأرباح','Cash flow, liquidity and waterfall')}</summary>
 <p className="my-3">{t('ملف محلي من الشهر صفر حتى ١٢٠ بالريال. المقارنة بالأرقام المرفقة لا تثبت صحتها.','Local SAR flows for months 0–120. Comparison with supplied figures is unverified.')}</p>
 <label>ILLUSTRATIVE_FLOWS.json<input className="block max-w-full" type="file" accept=".json" onChange={load}/></label>
 {invalid&&<p role="alert">{t('تعذر حساب الملف. تحقق من القيم والفترات.','Check values and periods.')}</p>}
 {row&&<div className="space-y-3 break-words">
 <select aria-label={t('التدفق','Flow')} className="mt-3 max-w-full bg-slate-800 p-2" value={index} onChange={e=>select(Number(e.target.value))}>
 {rows.map((r,i)=><option key={r.id} value={i}>{r.id}</option>)}</select>
 <p>NPV {fmt(row.base.npv)} SAR · IRR {fmt(row.base.annualIrr,true)} · {row.comparison}</p>
 <p>{t('يشمل الخفض كل تدفق موجب بما فيه البيع. يمول المستثمر العجز ويسترد رأس المال ثم عائدًا بسيطًا على رصيد أول الشهر. يحصل المدير على حصة من الفائض.','Haircut includes sale proceeds. Investor funds calls, recovers capital then simple preference on opening capital. Sponsor shares excess.')}</p>
 <div className="grid gap-2 md:grid-cols-2">
 {[t('خفض التدفقات الموجبة %','Positive flow reduction %'),t('السيولة بالريال','Liquidity SAR'),t('العائد المفضل السنوي %','Annual preference %'),t('حصة المدير %','Sponsor share %')].map((name,i)=>
 <label key={i}>{name}<input className="block w-full rounded bg-slate-800 p-2" type="number" min="0" step="any" max={i===1?1e12:100} value={values[i]} onChange={e=>edit(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
 {result?<div aria-live="polite">
 <p>{t('بعد الخفض','Stressed')} · NPV {fmt(result.stressed.npv)} · IRR {fmt(result.stressed.annualIrr,true)}</p>
 <p>{t('المستثمر','Investor')} · NPV {fmt(result.investor.npv)} · IRR {fmt(result.investor.annualIrr,true)}</p>
 <p>{t('فجوة السيولة','Liquidity gap')} {fmt(result.gap)} SAR · {t('أول شهر عجز','First shortfall')} {fmt(result.firstGap)}</p>
 <p>{t('حصة المدير','Sponsor')} {fmt(result.sponsor)} SAR · {t('رأس مال غير مسترد','Unreturned capital')} {fmt(result.capital)} SAR</p>
 <p className="text-amber-200">{result.decision}</p>
 <button type="button" className="rounded bg-teal-800 p-2" onClick={save}>{t('حفظ تقرير محلي','Save local report')}</button>
 </div>:<p>{t('أدخل السيولة ونسبًا بين صفر و١٠٠.','Enter liquidity and percentages from 0 to 100.')}</p>}
 </div>}
 </details>;
}
