import React,{useState,useRef} from 'react';
const {sha256Hex}=require('../crypto/sha256');
// Only this audited illustrative snapshot. No network, storage, approval or write actions.
const expected='b6390244923ef9fb4ca2dda3157ae8bdc5a8606ef495fc72123478fb736772b9';
const labels=['شراء قائم','تطوير نقدي','مساهمة أرض','احتفاظ','ترميم محدود','تأهيل شامل','إعادة تموضع','هدم وتطوير'];
const english=['Acquisition','Cash land','Land JV','Hold','Light','Full','Reposition','Redevelop'];
const focus=['economic_cost_sar','cash_cost_sar','rehab_capex_sar','all_in_construction_sar','base_noi_before_reserve_sar','base_noi_after_reserve_sar','stabilized_forward_noi_sar','project_irr','equity_irr','project_npv_sar','equity_npv_sar','dscr_stabilized','ltv_stabilized','ltc_initial','incremental_project_npv_sar','incremental_equity_npv_after_tax_sar','peak_funding_sar','funding_gap_sar','decision'];
export default function FinanceV2Review({en}){
 const [items,set]=useState([]),[error,fail]=useState(false),[index,choose]=useState(0);
 const d=items[index],t=(ar,eng)=>en?eng:ar;
 const version=useRef(0);
 async function load(e){
   const ticket=++version.current,file=e.target.files[0];set([]);fail(false);choose(0);
   if(!file)return;
   try{
     if(file.size>1000000)throw Error();
     const text=await file.text();
     if(sha256Hex(text)!==expected)throw Error();
     if(ticket===version.current)set(JSON.parse(text));
   }catch{if(ticket===version.current)fail(true);}
 }
 const fmt=(n,u)=>n===null?'n.a.':typeof n==='number'?new Intl.NumberFormat(en?'en':'ar-SA',{style:u==='ratio'?'percent':'decimal',maximumFractionDigits:2}).format(n):n;
 return <details data-finance-v2 className="rounded-2xl border border-teal-700 bg-slate-900 p-4 text-slate-100">
  <summary className="cursor-pointer text-lg font-bold text-teal-200">{t('مراجعة النماذج المالية الثلاثة','Financial model review')} · V2.1</summary>
  <p className="my-3 text-amber-200">{t('أمثلة تعليمية مختلفة. لا ترتيب استثماري. افحص التمويل والسلامة والأدلة قبل أي قرار.','Different illustrative cases. No ranking. Review funding, safety and evidence.')}</p>
  <label>{t('اختر ملف المراجعة المحلي','Choose local review file')} RE_FINANCE_V2.json
   <input type="file" accept=".json" className="block my-3 max-w-full" onChange={load}/></label>
  {error&&<p role="alert">{t('الملف لا يطابق بصمة المراجعة','Review file mismatch')}</p>}
  {d&&<div className="space-y-3 break-words">
   <select className="bg-slate-800 p-2" aria-label={t('الحالة','Scenario')} value={index} onChange={e=>choose(Number(e.target.value))}>{items.map((x,i)=><option key={x.scenario_id} value={i}>{(en?english:labels)[i]}</option>)}</select>
   <p>{d.model_variant} · {d.as_of} · {d.data_quality} · {d.market_status}</p>
   <p>{t('قيمة الأصل أو الأرض في المدخلات','Input asset or land basis')} {fmt(d.asset_basis_sar)} SAR · Inputs!C6</p>
   <p>STARTAK · LOCAL ONLY | REVA / Zovo · NO LIVE ACK | OWNER_REVIEW_REQUIRED</p>
   <div className="grid gap-2 md:grid-cols-2">{focus.map(id=>d.metrics.find(m=>m.metric_id===id)).filter(Boolean).map(m=>
    <div className="rounded-lg bg-slate-800 p-3" key={m.metric_id}><span className="break-all text-sm">{m.metric_id}</span>
     <div className="text-xl font-bold text-teal-200">{fmt(m.value,m.unit)} <small>{m.unit}</small></div>
     <small>{m.source} · {m.definition}</small></div>)}</div>
   <p className="break-all text-xs">SHA-256 {d.source_sha256}</p>
  </div>}
 </details>;
}
