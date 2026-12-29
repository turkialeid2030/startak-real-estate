import MultiTenantReview from './MultiTenantReview.jsx';
import LeasePeriodReview from './LeasePeriodReview.jsx';
import React,{useMemo,useState} from 'react';
const {activeLeases,reviewSelectedLease}=require('./lease-review-control');
const box='block w-full min-w-0 rounded border border-slate-600 bg-slate-900 p-2 text-slate-100';
const empty={years:'',grace:'0',step:'0',interval:'1',cap:'',term:'',discount:'',evidence:''};

export default function LeaseReview({text,result,asOf,en}){
 const rows=useMemo(()=>activeLeases(text,result),[text,result]);
 const [id,select]=useState('');
 const row=rows.find(r=>r.leaseId===id);
 const t=(ar,english)=>en?english:ar;
 if(!rows.length)return null;
 return <section data-testid="lease-review-host" className="my-3 space-y-3 bg-slate-950 text-slate-100 rounded-xl border border-slate-600 p-3 text-xs">
  <h4 className="font-semibold">{t('ملاءة المستأجر وتدفقات العقد','Tenant capacity and lease flows')}</h4>
  <MultiTenantReview key={result.incomeEvidencePacketHashSha256} rows={rows} result={result} asOf={asOf} en={en} t={t}/>
  <label className="block">{t('اختر عقدًا ساريًا للمحاكاة المحلية','Select an active lease for local simulation')}
   <select className={box+" appearance-none"} data-lease-select="" value={id} onChange={e=>select(e.target.value)}>
    <option value="">{t("اختر العقد ▾","Select lease ▾")}</option>
    {rows.map(r=><option translate="no" data-user-content="" key={r.leaseId} value={r.leaseId}>{r.tenantId} / {r.leaseId} ▾</option>)}
   </select>
  </label>
  {row&&<LeasePeriodReview key={JSON.stringify([row.leaseEvidenceHashSha256,asOf])} row={row} asOf={asOf} en={en} t={t}/>}
  {row&&<Simulation key={id} row={row} asOf={asOf} en={en} t={t}/>}
 </section>;
}

function Simulation({row,asOf,en,t}){
 const [inputs,edit]=useState(empty),[output,set]=useState(null);
 const n=v=>v==null?'—':new Intl.NumberFormat(en?'en-SA':'ar-SA',{maximumFractionDigits:2}).format(v);
 const update=k=>e=>{
  const v=e.target.value;
  edit({...inputs,[k]:k==='evidence'?v:v.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15)).replace(/٫/g,'.')});
  set(null);
 };
 const label=code=>({
  HOLD_EVIDENCE:t('معلّق لاستكمال الأدلة','Evidence required'),HOLD_POLICY:t('معلّق لمراجعة السياسة','Policy review required'),
  LEGAL_REVIEW_REQUIRED:t('مراجعة قانونية مطلوبة','Legal review required'),TENANT_HIGH_RISK:t('مخاطر مرتفعة','High risk'),
  ESCALATE:t('يتطلب التصعيد','Escalation required'),LIMITS_REQUIRED:t('أدخل حدّي المبلغ والمدة','Amount and term limits required'),
  OTHER_LIMITS_UNCHECKED:t('بقية القيود لم تُفحص','Other limits unchecked'),
  TOTAL:t('المبلغ','Amount'),TERM:t('المدة','Term'),CASH_SHORTFALL:t('عجز نقدي','Cash shortfall'),
  STRESS_BREACH:t('تجاوز في اختبار الضغط','Stress breach'),RENT_BREACH:t('تجاوز نسبة الإيجار','Rent threshold exceeded')
 })[code]||code;
 function run(){
  try{set(reviewSelectedLease(row,asOf,inputs));}catch{set('invalid');}
 }
 const fields=[
  ['years','سنوات المحاكاة من البداية','Years from start'],['grace','سنوات الإعفاء الأولى','Initial free years'],
  ['step','الزيادة الثابتة بالريال','Fixed step in SAR'],['interval','فاصل الزيادة بالسنوات','Step interval in years'],
  ['cap','حد التفويض بالريال','Delegated cap in SAR'],['term','حد المدة بالسنوات','Delegated years'],
  ['discount','الخصم السنوي للأقساط ٪','Annual discount for instalments %']
 ];
 const r=output?.leaseReview,pv=r?.timing?.presentValue;
 return <>
  <p>{t('الإيجار السنوي بالريال','Annual rent in SAR')} <b>{n(row.annualRent)}</b> · <bdi dir="ltr">{row.start} – {row.expiry}</bdi></p>
  <p className="text-amber-200">{t('محاكاة لسنوات كاملة من بداية العقد باستخدام إيجار تاريخ القياس. قد تختلف عن مدة العقد الفعلية. لا تحفظ المدخلات الإضافية ولا تصدر موافقة أو أمر تحصيل.','Whole years from inception using rent at review date. Actual term may differ. Extra inputs are temporary. No approval or collection order.')}</p>
  <div className="grid grid-cols-2 gap-2 md:grid-cols-3">{fields.map(([k,ar,english])=>
   <label key={k} className="min-w-0">{t(ar,english)}<input className={box} dir="ltr" data-lease-input={k}
    inputMode={k==='discount'?'decimal':'numeric'} maxLength={16} value={inputs[k]} onChange={update(k)}/></label>)}</div>
  <label className="block">{t('أدلة اختيارية بصيغة JSON. أدرج قائمة facts ومعرّفات الحالة والعقار والمستأجر والعقد بالترتيب الآتي','Optional evidence JSON. Include facts and the matching case, property, tenant and lease IDs')}
   <code className="block break-all" translate="no" data-user-content="" dir="ltr">{JSON.stringify({caseId:row.caseId,propertyRef:row.propertyRef,tenantId:row.tenantId,leaseId:row.leaseId,facts:[]})}</code>
   <textarea dir="ltr" className={box} spellCheck={false} autoComplete="off" data-lease-input="evidence" maxLength={131072} rows={3} value={inputs.evidence} onChange={update('evidence')}/>
  </label>
  <button type="button" data-lease-run="" className="rounded bg-teal-800 p-2" onClick={run}>{t('راجع المحاكاة','Review simulation')}</button>
  {output==='invalid'&&<p role="alert" data-lease-error="">{t('تعذرت المحاكاة. راجع السنوات والمبالغ الصحيحة وحدّي التفويض معًا وهوية الأدلة وجدول الأقساط قبل الخصم.','Check whole years and amounts, paired limits, evidence IDs and the dated plan before discounting.')}</p>}
  {r&&<div data-lease-result="" role="status" className="space-y-2 break-words">
   <p className="text-amber-200">{t('المراجعة في','Review on')} {asOf} · {label(output.status)} · {t('الدرجة','Score')} {n(output.score)}</p>
   <p>{t('نواقص الأدلة','Evidence gaps')} {output.evidenceGaps.length} · {t('التعارضات','Conflicts')} {output.conflicts.length} · {t('نواقص السياسة','Policy gaps')} {output.policyGaps.length}</p>
   <p>{t('التفويض','Delegation')} {label(r.delegation.status)} {r.delegation.reasons.map(label).join(' / ')}</p>
   <p>{t('إجمالي الإيجار الاسمي بالريال','Nominal total in SAR')} {n(r.nominalSAR)}</p>
   <div className="overflow-x-auto"><table className="w-full text-start">
    <thead><tr>{[['السنة','Year'],['الإيجار','Rent'],['صافي الأقساط','Net due'],['شامل الضريبة','Gross due'],['تغطية النقد','Cash cover']].map(([a,b])=><th key={b} className="p-1">{t(a,b)}</th>)}</tr></thead>
    <tbody>{r.schedule.map(y=><tr className="border-t border-slate-700 text-center" key={y.year}>
     {[y.year,y.annualSAR,y.cashDue?.netSAR,y.cashDue?.grossSAR,y.cashCoverage].map((v,i)=><td className="p-1" key={i}>{n(v)}</td>)}
    </tr>)}</tbody>
   </table></div>
   {pv&&<p data-lease-pv="">{t('القيمة الحالية للأقساط بالريال عند بداية العقد','Instalment PV at inception in SAR')} {pv.asOf} · {n(pv.rate*100)}% · {t('أيام فعلية على ٣٦٥٫٢٤٢٥',pv.dayBasis)}<br/>
    {t('قبل الضريبة','Net')} {n(pv.netSAR)} · {t('شامل الضريبة','Gross')} {n(pv.grossSAR)}</p>}
   {r.opening&&<p>{t('مطابقة المستندات الافتتاحية','Opening evidence match')} {r.opening.supported?t('متسقة داخليًا','Internally consistent'):t('معلّقة','Held')} · {t('رصيد القسط المفترض بعد الائتمان','Simulated balance after credit')} {n(r.opening.scenarioOnly.balanceSAR)}</p>}
   {r.ratios?<p>{t('السيولة الجارية','Current ratio')} {n(r.ratios.currentRatio)} · {t('الدين إلى حقوق الملكية','Debt to equity')} {n(r.ratios.debtToEquity)} · {t('تغطية الفوائد','Interest cover')} {n(r.ratios.interestCoverage)}</p>:<p>{t('النسب محجوبة حتى تتطابق أدلة الفترة المالية.','Ratios withheld pending matched annual evidence.')}</p>}
   {r.warnings.length>0&&<p>{r.warnings.map(label).join(' / ')}</p>}
   <details><summary>{t('تفاصيل المراجعة واختبارات الضغط','Review details and stress tests')}</summary>
    <pre className="whitespace-pre-wrap break-all" dir="ltr" translate="no" data-user-content="">{JSON.stringify({gaps:output.evidenceGaps,policy:output.policyGaps,conflicts:output.conflicts,receipts:r.opening?.receiptChecks,stress:r.schedule.filter(y=>y.scenarios.length).map(y=>({year:y.year,scenarios:y.scenarios}))},null,2)}</pre>
   </details>
  </div>}
 </>;
}
