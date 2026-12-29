import React,{useState} from 'react';
import LeaseIncomeReview from './LeaseIncomeReview.jsx';
const {reviewLeasePeriod,binding}=require('../income/lease-period-review');
const box='block w-full min-w-0 max-w-full rounded border border-slate-600 bg-slate-900 p-2 text-slate-100';

export default function LeasePeriodReview({row,asOf,en,t}){
 const month=asOf.slice(0,8)+'01';
 const [start,from]=useState(row.start>month?row.start:month),[end,to]=useState(asOf);
 const [extra,supplement]=useState('');
 const [text,change]=useState(''),[out,set]=useState(null);
 const edit=write=>e=>{write(e.target.value);set(null);};
 function run(){
  try{set(reviewLeasePeriod(row,asOf,start,end,text,extra));}catch{set('dates');}
 }
 const number=new Intl.NumberFormat(en?'en-SA':'ar-SA',{minimumFractionDigits:2,maximumFractionDigits:2});
 function money(v){
  if(v==null)return '—';
  const amount=BigInt(Math.abs(v));
  const value=number.formatToParts(amount/100n).map(p=>p.type==='fraction'
   ?String(amount%100n).padStart(2,'0').replace(/\d/g,d=>en?d:'٠١٢٣٤٥٦٧٨٩'[d]):p.value).join('');
  return <bdi dir="ltr">{v<0?'−':''}{value}</bdi>;
 }
 const l=out?.ledger;
 const bank={
  ABSENT:t('لم يُرفق كشف','No statement supplied'),
  REVIEW:t('تحتاج المطابقة إلى مراجعة الفترة والحركات والأرصدة','Review statement dates, movements and balances'),
  MOVEMENTS:t('تطابقت الحركات المدخلة فقط','Entered movements match'),
  MOVEMENTS_AND_BALANCES:t('تطابقت الحركات والأرصدة المدخلة حسابيًا','Entered movements and balances reconcile')
 };
 return <details className="rounded-lg border border-slate-600 p-3" data-period-review="">
  <summary className="cursor-pointer font-semibold text-teal-200">{t('إيجار الفترة والتحصيل المسجّل','Period rent and recorded collections')}</summary>
  <p className="my-2">{t('يشمل الحساب يومي البداية والنهاية. يوزع إيجار كل شريحة سنوية على ١٢ شهرًا ثم حسب أيام كل شهر.','Both dates are included. Each annual rent is spread over 12 months, then by days in each month.')}</p>
  <div className="grid gap-2 md:grid-cols-2">
   <label className="min-w-0">{t('من','From')}<input type="date" dir="ltr" className={box} data-period-start="" min={row.start} max={asOf} value={start} onChange={edit(from)}/></label>
   <label className="min-w-0">{t('إلى','Through')}<input type="date" dir="ltr" className={box} data-period-end="" min={start} max={asOf} value={end} onChange={edit(to)}/></label>
  </div>
  <label className="my-2 block">{t('سجل الإيجار وكشف المطابقة اختياريان. استخدم JSON بالهللة دون الضريبة والتأمين.','Optional rent register and statement. Use JSON in halalas excluding tax and deposits.')}
   <textarea className={box} dir="ltr" data-period-data="" rows={3} autoComplete="off" spellCheck={false} maxLength={262144} value={text} onChange={edit(change)}/>
  </label>
  <details className="my-2"><summary>{t('قالب ربط السجل بالعقد','Contract binding template')}</summary>
   <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-all" translate="no" data-user-content="" dir="ltr">{JSON.stringify({...binding(row,asOf),receivablesLedger:{schemaVersion:1,caseId:row.caseId,events:[]}},null,2)}</pre>
  </details>
  <details className="my-2">
   <summary>{t('ملحق الإعفاء والخيارات ومراجعة الدخل','Exemption, options and income review supplement')}</summary>
   <p className="my-2">{t('انسخ هوية العقد أدناه وأضف المراجع والمبالغ بالهللة. أدخل معدل الرسملة بنقاط الأساس. يتطلب الدخل كشفًا مطابقًا ومصروفات تخص هذا العقد فقط.','Use the binding below with references and amounts in halalas. Enter the cap rate in basis points. Income requires a matched statement and lease-specific expenses.')}</p>
   <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-all" translate="no" data-user-content="" dir="ltr">{JSON.stringify({...binding(row,asOf),termsReview:{rentFree:row.terms.incentives.filter(i=>i.type==='RENT_FREE').map(i=>({evidenceRef:i.evidenceRef,start:'',dateSourceRef:''}))},
    incomeReview:{periodStart:start,periodEndExclusive:'',netReceivedMinor:null,expenseMinor:null,reserveMinor:null,expenseRef:'',reviewRef:'',
     stabilization:{asOfDate:asOf,effectiveRentMinor:null,cashAdjustmentMinor:null,basis:'',capRateBps:null,incomeRef:'',rateRef:''}}},null,2)}</pre>
   <label>{t('ملحق محلي بصيغة JSON','Local JSON supplement')}
    <textarea className={box} data-period-supplement="" dir="ltr" rows={4} maxLength={65536} autoComplete="off" spellCheck={false} value={extra} onChange={edit(supplement)}/>
   </label>
  </details>
  <button type="button" data-period-run="" className="rounded bg-teal-800 p-2" onClick={run}>{t('راجع الفترة محليًا','Review period locally')}</button>
  {out==='dates'?<p role="alert">{t('اختر فترة داخل العقد حتى تاريخ القياس.','Use dates within the lease through the review date.')}</p>:out&&
   <div role="status" data-period-result="" className="mt-3 space-y-2">
    <p>{t('أيام الفترة','Days')} {out.days} · {t('بالريال','SAR')}</p>
    <p data-period-accrual="">{out.accrualMinor==null?t('تقدير الفترة محجوب. راجع شروط العقد وقيمة الإيجار.','Period estimate withheld. Review rent and contract terms.'):
     <>{t('تقدير إيجار الفترة','Estimated period rent')} {money(out.accrualMinor)}</>}</p>
    {!l?<p className="text-amber-200" data-period-held="">{out.documents==='ABSENT'?t('التحصيل غير معلوم دون سجل.','Collections unknown without a register.'):
     out.documents==='IDENTITY'?t('هوية السجل أو نسخته أو نطاقه لا يطابق العقد.','Register identity, revision or scope mismatch.'):
     t('تعذرت التسوية. راجع بنية السجل والتواريخ ومراجع الحركات والمبالغ.','Check register structure, dates, references and amounts.')}</p>:<>
     {l.cash?<dl data-period-cash="">{[
      [t('مقبوضات مسجّلة','Recorded receipts'),l.cash.received],
      [t('مبالغ مستردة','Refunds'),l.cash.returned],
      [t('صافي التحصيل المسجّل','Net recorded collections'),l.cash.net]
     ].map(([label,v])=><div className="flex justify-between gap-2" key={label}><dt>{label}</dt><dd>{money(v)}</dd></div>)}</dl>:
      <p>{t('لا توجد حركات نقدية سارية في الفترة.','No active cash movements in this period.')}</p>}
     <div className="overflow-x-auto"><table className="w-full">
      <thead><tr><th>{t('أرصدة السجل','Register')}</th><th>{t('أول الفترة','Opening')}</th><th>{t('آخر الفترة','Closing')}</th></tr></thead>
      <tbody>{[['outstandingMinor',t('ذمم قائمة','Outstanding')],['unallocatedMinor',t('غير مخصص','Unallocated')]].map(([key,title])=>
       <tr key={key} className="text-center"><th>{title}</th><td>{money(l.opening[key])}</td><td>{money(l.closing[key])}</td></tr>)}</tbody>
     </table></div>
     {l.corrections>0&&<p className="text-amber-200">{t('تصحيحات لاحقة تنعكس على النقد. الأرصدة كما كانت في تاريخها.','Later corrections affect cash. Balances reflect their original cutoffs.')} {l.corrections}</p>}
     <p data-period-bank="">{t('كشف البنك','Statement')} · {bank[out.bank]}</p>
    </>}
    <LeaseIncomeReview out={out} t={t} money={money}/>
    <p className="text-amber-200">{t('مراجعة محلية مؤقتة. لا تثبت اكتمال التحصيل أو أصالة الكشف ولا تغيّر التقييم أو صافي الدخل.','Temporary local review. Completeness and authenticity remain unverified. Valuation and NOI are unchanged.')}</p>
   </div>}
 </details>;
}
