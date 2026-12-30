import React from 'react';
import ReceivablesPeriodReconciliation from './ReceivablesPeriodReconciliation.jsx';
import {calculateBankRentReconciliation,replaceBankRentStatement} from '../residential-income-acquisition/bank-rent-reconciliation';
import {calculateReceivablesLedger,parseLedgerAmount} from '../residential-income-acquisition/receivables-ledger';
import {formatCashMinor} from '../residential-income-acquisition/cash-scenario';
const cls='w-full min-w-0 rounded border border-slate-600 bg-slate-950 p-2 text-xs';
export default function BankRentReconciliationPanel({operatingCase:c,onReplaceOperatingCase,dir}){
  const t=(a,b)=>dir==='rtl'?a:b,result=calculateBankRentReconciliation(c),ledger=calculateReceivablesLedger(c);
  const choices=entry=>(entry.direction==='CREDIT'?ledger.receiptRows:ledger.refundRows).map(x=><option key={x.id} value={x.id}>{x.id} — {x.date} — {formatCashMinor(x.amountMinor)}</option>);
  const signature=JSON.stringify([c.bankRentStatement||null,c.receivablesLedger||null,c.leases,c.asOfDate]);
  const initial=()=>({periodStart:c.bankRentStatement?.periodStart||'',periodEndExclusive:c.bankRentStatement?.periodEndExclusive||'',accountRef:c.bankRentStatement?.accountRef||'',sourceRef:'',reviewRef:'',confirmed:false,signature:c.bankRentStatement?signature:null,
    balanceControl:!!c.bankRentStatement?.balances,openingAmount:c.bankRentStatement?.balances?formatCashMinor(c.bankRentStatement.balances.openingMinor):'',closingAmount:c.bankRentStatement?.balances?formatCashMinor(c.bankRentStatement.balances.closingMinor):'',
    entries:(c.bankRentStatement?.entries||[]).map(e=>({...e,amount:formatCashMinor(e.amountMinor),allocations:e.allocations?.map(x=>({ledgerEventId:x.ledgerEventId,amount:formatCashMinor(x.amountMinor)}))}))});
  const [draft,setDraft]=React.useState(initial),[feedback,setFeedback]=React.useState(null),[saving,setSaving]=React.useState(false),busy=React.useRef(false);
  const change=patch=>{setDraft(d=>({...d,...patch,confirmed:false,signature:d.signature??signature}));setFeedback(null);};
  const edit=(i,patch)=>change({entries:draft.entries.map((e,n)=>n===i?{...e,...patch}:e)});
  const submit=async e=>{
    e.preventDefault();if(busy.current)return;busy.current=true;setSaving(true);
    try{
      if(draft.signature!==signature)throw new Error('BANK_DRAFT_STALE');
      const entries=draft.entries.map(entry=>({...entry,allocations:entry.allocations?.map(x=>({
        ledgerEventId:x.ledgerEventId,amountMinor:parseLedgerAmount(x.amount)
      }))}));
      const candidate=replaceBankRentStatement(c,{...draft,entries});
      if(typeof onReplaceOperatingCase!=='function')throw new Error('OPERATING_CASE_UPDATE_HANDLER_REQUIRED');
      const response=await onReplaceOperatingCase(candidate,'BANK_RENT_STATEMENT_UPDATED');
      if(response?.ok!==true)throw new Error(response?.code||'OPERATING_CASE_UPDATE_REJECTED');
      setDraft(d=>({...d,confirmed:false,sourceRef:'',reviewRef:'',signature:JSON.stringify([candidate.bankRentStatement,candidate.receivablesLedger||null,candidate.leases,candidate.asOfDate])}));setFeedback({ok:true});
    }catch(error){setFeedback({ok:false,code:String(error.message||error).slice(0,160)});}finally{busy.current=false;setSaving(false);}
  };
  const download=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({format:'STARTAK_BANK_RENT_RECONCILIATION',version:1,sourceOperatingCase:c,result},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='bank-rent-reconciliation.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
  return <section className="rounded border border-slate-700 p-3 text-xs space-y-3">
    <p>{t('مطابقة محلية لحركات إيجارية مدخلة من كشف حساب محدد، مع المقبوضات والمبالغ المردودة في سجل الحالة. يجب أن يتطابق التاريخ والمبلغ والاتجاه لكل حركة. لا اتصال بالبنك، ولا تحقق من أصالة الكشف أو اكتماله أو رصيد الحساب؛ الحركات الأخرى تحتاج مراجعة محاسبية منفصلة.','Local matching of entered rent statement movements against this case’s receipts and refunds. Date, amount and direction must match per movement. No bank connection, statement authentication, completeness or bank balance verification; other movements need separate accounting review.')}</p>
    <form onSubmit={submit}><fieldset disabled={saving} className="space-y-3 min-w-0"><legend>{t('إدخال الكشف والربط','Statement entry and links')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">{[['periodStart',t('بداية الفترة','Period start')],['periodEndExclusive',t('نهاية الفترة غير المشمولة','Exclusive period end')],['accountRef',t('مرجع الحساب المحلي','Local account reference')],['sourceRef',t('مرجع الكشف','Statement source reference')],['reviewRef',t('مرجع المراجعة المحلية','Local review reference')]].map(([key,label])=><label key={key}>{label}<input data-testid={`bank-${key}`} className={cls} required maxLength={500} type={key.startsWith('period')?'date':'text'} value={draft[key]} onChange={e=>change({[key]:e.target.value})}/></label>)}</div>
      <label className="flex gap-2"><input data-testid="bank-balance-control" type="checkbox" checked={draft.balanceControl} onChange={e=>change({balanceControl:e.target.checked})}/>{t('مطابقة الرصيد الافتتاحي والختامي المدخلين','Reconcile entered opening and closing balances')}</label>
      {draft.balanceControl&&<div className="grid gap-2 sm:grid-cols-2">{[['openingAmount',t('رصيد بداية الفترة بالريال','Opening balance in SAR')],['closingAmount',t('رصيد نهاية الفترة بالريال','Closing balance in SAR')]].map(([key,label])=><label key={key}>{label}<input data-testid={`bank-${key}`} className={cls} required inputMode="decimal" maxLength={100} value={draft[key]} onChange={e=>change({[key]:e.target.value})}/></label>)}<p className="sm:col-span-2">{t('أدخل الرصيدين من المصدر نفسه والفترة نفسها. الصفر الصريح مختلف عن عدم الإدخال، والرصيد السالب مسموح. تساوي الأرصدة حسابيًا لا يثبت اكتمال الكشف أو صحة الرصيد المصرفي.','Use the same source and period. Explicit zero differs from missing data; negative balances are allowed. Arithmetic equality does not establish statement completeness or bank balance authenticity.')}</p></div>}
      {draft.entries.map((entry,i)=><div key={i} className="grid gap-2 rounded border border-slate-700 p-2 sm:grid-cols-2">
        {[['id',t('معرف حركة الكشف','Statement movement ID')],['reference',t('مرجع حركة الكشف','Statement movement reference')],['date',t('تاريخ الحركة','Movement date')],['amount',t('المبلغ بالريال','Amount in SAR')]].map(([key,label])=><label key={key}>{label}<input data-testid={`bank-${key}-${i}`} className={cls} required maxLength={500} type={key==='date'?'date':'text'} inputMode={key==='amount'?'decimal':undefined} value={entry[key]} onChange={e=>edit(i,{[key]:e.target.value})}/></label>)}
        <label>{t('الاتجاه','Direction')}<select data-testid={`bank-direction-${i}`} className={cls} value={entry.direction} onChange={e=>edit(i,{direction:e.target.value,ledgerEventId:'',allocations:undefined})}><option value="CREDIT">{t('إيداع / مقبوض','Credit / receipt')}</option><option value="DEBIT">{t('خصم / مبلغ مردود','Debit / refund')}</option></select></label>
        <label className="flex items-center gap-2"><input type="checkbox" data-testid={`bank-split-${i}`} checked={!!entry.allocations}
          onChange={e=>edit(i,{ledgerEventId:'',allocations:e.target.checked?[{ledgerEventId:'',amount:''}]:undefined})}/>
          {t('توزيع حركة أو تجميع دفعات','Split a movement or combine payments')}</label>
        {!entry.allocations?(<label>{t('القيد المقابل','Matching ledger entry')}<select data-testid={`bank-link-${i}`} className={cls} value={entry.ledgerEventId||''} onChange={e=>edit(i,{ledgerEventId:e.target.value})}><option value="">{t('غير مرتبط — للمراجعة','Unlinked — review needed')}</option>{choices(entry)}</select></label>):(
          <fieldset className="sm:col-span-2 min-w-0 space-y-2">
            <legend>{t('حدّد نصيب كل قيد بالريال. لتجزئة سداد قيد واحد، اربطه بكل حركة تخصه في اليوم نفسه. يجب أن تتطابق المجاميع والاتجاهات.','Allocate each amount in SAR. For partial payments, link the same entry across same-day movements. Totals and directions must match.')}</legend>
            {entry.allocations.map((part,j)=>{
              const update=patch=>edit(i,{allocations:entry.allocations.map((v,n)=>n===j?{...v,...patch}:v)});
              return <div key={j} className="grid gap-2 sm:grid-cols-3">
                <label>{t('القيد','Entry')} {j+1}<select className={cls} required data-testid={`bank-part-link-${i}-${j}`} value={part.ledgerEventId} onChange={e=>update({ledgerEventId:e.target.value})}>
                  <option value="">{t('اختر القيد','Choose entry')}</option>{choices(entry)}</select></label>
                <label>{t('المبلغ المخصص','Allocated amount')}<input className={cls} required inputMode="decimal" maxLength={100} data-testid={`bank-part-amount-${i}-${j}`} value={part.amount} onChange={e=>update({amount:e.target.value})}/></label>
                <button type="button" disabled={entry.allocations.length===1} onClick={()=>edit(i,{allocations:entry.allocations.filter((_,n)=>n!==j)})}>{t('حذف التخصيص','Remove allocation')}</button>
              </div>;
            })}
            <button type="button" data-testid={`bank-part-add-${i}`} disabled={entry.allocations.length>=500} onClick={()=>edit(i,{allocations:[...entry.allocations,{ledgerEventId:'',amount:''}]})}>{t('إضافة تخصيص','Add allocation')}</button>
          </fieldset>)}
        <button type="button" onClick={()=>change({entries:draft.entries.filter((_,n)=>n!==i)})}>{t('حذف سطر المسودة','Remove draft row')}</button>
      </div>)}
      <button data-testid="bank-add" type="button" onClick={()=>change({entries:[...draft.entries,{id:'',reference:'',date:'',amount:'',direction:'CREDIT',ledgerEventId:''}]})}>{t('إضافة حركة كشف','Add statement movement')}</button>
      <label className="flex gap-2"><input data-testid="bank-confirm" type="checkbox" checked={draft.confirmed} onChange={e=>setDraft({...draft,confirmed:e.target.checked})}/>{t('راجعت الكشف والفترة والربط وحدود النطاق. الكشف الفارغ يعني تصريحًا بعدم وجود حركات في البيانات المدخلة فقط.','I reviewed the statement, period, links and scope limits. Empty entries declare no movements in supplied data only.')}</label>
      <button data-testid="bank-save" type="submit" className="rounded border p-2">{t('حفظ وإعادة المطابقة','Save and reconcile')}</button> <button type="button" onClick={()=>{setDraft(initial());setFeedback(null);}}>{t('إعادة تحميل المسودة','Reload draft')}</button>
    </fieldset></form>
    {feedback&&<p data-testid="bank-feedback" role="status" data-diagnostic-content translate="no">{feedback.ok?t('تم حفظ الكشف وإعادة المطابقة.','Statement saved and reconciled.'):<>{t('تعذر الحفظ؛ راجع المدخلات والتأكيد أو أعد تحميل المسودة.','Save failed; review inputs and confirmation or reload the draft.')} <code>{feedback.code}</code></>}</p>}
    <p data-testid="bank-status">{result.status==='MATCHED_ENTERED_RENT_MOVEMENTS'?t('مطابقة الحركات الإيجارية المدخلة فقط','Entered rent movements matched'):result.status==='NOT_AVAILABLE'?t('لم يسجل كشف للمطابقة','No statement recorded'):t('فروق أو حركات تحتاج مراجعة','Differences or movements need review')}</p>
    <p data-testid="bank-balance-status">{result.balanceReconciliation.status==='MATCHED_ENTERED_BALANCES'?t('الأرصدة المدخلة متطابقة حسابيًا فقط','Entered balances match arithmetically only'):result.balanceReconciliation.status==='BALANCE_MISMATCH'?t('فرق في مطابقة الأرصدة المدخلة','Entered balance mismatch'):t('الأرصدة غير مدخلة — لم تُجر مطابقتها','Balances not supplied — not reconciled')}</p>
    {result.balanceReconciliation.differenceMinor!==undefined&&<p>{t('الختامي المحسوب / الفرق بالريال','Calculated closing / difference in SAR')}: <span data-testid="bank-balance-calculated">{formatCashMinor(result.balanceReconciliation.calculatedClosingMinor)}</span> / <span data-testid="bank-balance-difference">{formatCashMinor(result.balanceReconciliation.differenceMinor)}</span></p>}
    <div className="overflow-x-auto"><table className="w-full"><thead><tr>{[t('الحركة','Movement'),t('القيد','Ledger entry'),t('الكشف','Statement'),t('السجل','Ledger'),t('الحالة','Status')].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{result.rows.map(row=><tr key={row.id}><td data-user-content translate="no">{row.id}</td><td data-user-content translate="no">{row.allocations?.map(x=>x.ledgerEventId+' ('+formatCashMinor(x.amountMinor)+')').join(' + ')||row.ledgerEventId||'—'}</td><td>{formatCashMinor(row.amountMinor)}</td><td>{row.ledgerAmountMinor===null?'—':formatCashMinor(row.ledgerAmountMinor)}</td><td data-diagnostic-content translate="no"><code>{row.status}</code></td></tr>)}</tbody></table></div>
    {result.totalsMinor&&<p>{t('فرق الإيداعات / فرق المردودات بالهللة','Credit / refund differences in halalas')}: {result.totalsMinor.creditDifference} / {result.totalsMinor.debitDifference}</p>}
    <p>{t('قيود السجل غير المطابقة','Unmatched ledger entries')}: <span data-user-content translate="no">{result.unmatchedLedgerIds.join(', ')||'—'}</span></p>
    <ReceivablesPeriodReconciliation result={result.ledgerPeriodReconciliation} locale={dir==='rtl'?'ar-SA':'en'}/>
    <button data-testid="bank-export" type="button" onClick={download}>{t('تصدير المطابقة ومصادرها','Export reconciliation and sources')}</button>
  </section>;
}
