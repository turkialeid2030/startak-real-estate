import MonthlyLiquidity from './MonthlyLiquidity.jsx';
import React,{useState} from 'react';
const {reviewFinancing}=require('../income/acquisition-financing');

export default function AcquisitionFinancing({out,t,en,money,List}){
 const [terms,setTerms]=useState({}),[result,setResult]=useState(null);
 const fields={
  quoteRef:t('مرجع شروط التمويل','Financing terms reference'),
  valueRef:t('مرجع قيمة الضمان','Collateral value reference'),
  value:t('قيمة الضمان بالريال','Collateral value in SAR'),
  loan:t('القرض المطلوب بالريال','Requested loan in SAR'),
  budget:t('حقوق الملكية المتاحة بالريال','Equity budget in SAR'),
  years:t('أجل التمويل بالسنوات الكاملة','Loan term in whole years'),
  rate:t('معدل التمويل السنوي الاسمي ٪','Annual nominal rate (%)'),
  shock:t('زيادة المعدل بالنقاط المئوية','Rate increase in percentage points'),
  ltv:t('الحد الأعلى للتمويل ٪','Maximum financing ratio (%)'),
  dscr:t('أدنى تغطية لخدمة الدين (مرة)','Minimum DSCR (multiple)'),
  origination:t('رسوم المنح من القرض ٪','Origination fee (% of loan)'),
  fixedFee:t('رسوم تمويل ثابتة بالريال','Fixed financing fees in SAR'),
  payoff:t('رسوم السداد المبكر من الرصيد ٪','Early payoff fee (% of balance)'),
  target:t('العائد المستهدف لحقوق الملكية ٪','Target equity return (%)')
 };
 const names={BASE:t('الأساس','Base'),TENANT:t('تعثر أكبر مستأجر','Largest tenant defaults'),
  VACANCY:t('زيادة الشغور','Higher vacancy'),EXIT:t('ارتفاع معدل التخارج','Higher exit cap'),
  RATE:t('ارتفاع تكلفة التمويل','Higher financing rate'),COMBINED:t('زيادة الشغور وتكلفة التمويل معًا','Higher vacancy and rate')};
 const reasons={
  DSCR:t('تغطية خدمة الدين غير كافية','Insufficient debt coverage'),
  CASH:t('عجز نقدي سنوي بعد الإنفاق الرأسمالي','Annual cash shortfall after capex'),
  EXIT:t('صافي البيع غائب أو لا يكفي للسداد','Missing or insufficient sale proceeds'),
  LTV:t('تجاوز حد التمويل عند العرض','Financing ratio exceeded at offer'),
  VALUE:t('تجاوز حد الضمان','Collateral limit exceeded'),
  BUDGET:t('الميزانية','Budget'),RETURN:t('العائد المستهدف','Target return'),
  NO_RANGE:t('لا سعر يجمع حدود التمويل والعائد والميزانية','No price meets leverage, return and budget limits')
 };
 const n=new Intl.NumberFormat(en?'en-SA':'ar-SA',{minimumFractionDigits:2,maximumFractionDigits:2});
 const ratio=v=>v==null?'—':<bdi>{n.format(v)}×</bdi>;
 const pct=v=>v==null?'—':<bdi>{n.format(v*100)}%</bdi>;
 const f=result?.status==='REVIEW'?result:null,base=f?.scenarios[0];
 const commonHolds=base?.offerHolds.filter(k=>f.scenarios.every(s=>s.offerHolds.includes(k)))??[];
 const notices=f?.scenarios.map(s=>({...s,offerHolds:s.offerHolds.filter(k=>!commonHolds.includes(k))}))??[];
 const label=k=>fields[k]||t('المدخلات وحدود الحساب','Inputs and calculation limits');
 return <details className="border-t border-teal-700 pt-3" data-financing="">
  <summary className="cursor-pointer font-semibold text-teal-200">{t('الاستحواذ المموّل وعائد حقوق الملكية','Financed acquisition and equity returns')}</summary>
  <p className="my-2">{t('قرض بأقساط شهرية ومعدل ثابت. أدخل رسوم التمويل الإضافية فقط، واكتب صفرًا للرسوم المعدومة. أدخل النسبة مثل 5.5 والغطاء مثل 1.25.','Fixed rate, monthly amortization. Enter only additional financing fees, including explicit zeros. Use 5.5 for a percentage and 1.25 for coverage.')}</p>
  <div className="grid gap-2 sm:grid-cols-2">{Object.entries(fields).map(([k,name])=>{
   const ref=k.endsWith('Ref');
   return <label className="min-w-0" key={k}>{name}
    <input data-finance-field={k} className="block w-full min-w-0 rounded border border-slate-600 bg-slate-900 p-2 text-slate-100"
     dir={ref?'auto':'ltr'} inputMode={ref?'text':'decimal'} maxLength={ref?160:18} autoComplete="off" spellCheck={false}
     value={terms[k]??''} aria-invalid={result?.field===k} onChange={e=>{setResult(null);setTerms({...terms,[k]:e.target.value});}}/>
   </label>;
  })}</div>
  <div className="my-2 flex flex-wrap gap-2">
   <button type="button" className="rounded bg-teal-800 p-2" data-finance-run="" onClick={()=>setResult(reviewFinancing(out,terms))}>{t('احسب التمويل','Calculate financing')}</button>
   <button type="button" className="rounded bg-slate-700 p-2" onClick={()=>{setResult(null);setTerms({});}}>{t('مسح التمويل','Clear financing')}</button>
  </div>
  {result?.status==='HOLD'&&<p role="alert" data-finance-hold="" className="text-amber-200">{result.field==='FEES'?t('الرسوم تستنفد القرض.','Fees exhaust the loan.'):t('راجع ','Check ')+label(result.field)}</p>}
  {f&&<div data-finance-results="" role="status" className="space-y-3">
   <h6 className="font-semibold text-teal-200">{t('التمويل عند سعر العرض بالريال','Financing at the offer in SAR')}</h6>
   <List items={[
    [t('رسوم التمويل عند الشراء','Upfront financing fees'),money(f.fees)],
    [t('المساهمة المطلوبة','Initial equity'),money(f.equity)],
    [t('القرض إلى قيمة الضمان','Loan to value'),pct(f.loanToValue)],
    [t('نسبة التمويل إلى الأقل من السعر والقيمة','Loan to lower of price and value'),pct(f.ltv)],
    [t('حد التمويل بحسب النسبة','Leverage limit'),money(f.ltvCap)],
    [t('القسط الشهري المعتاد','Scheduled monthly payment'),money(base.monthly)],
    [t('أدنى تغطية سنوية','Minimum annual DSCR'),ratio(base.minDscr)],
    [t('الرصيد عند البيع','Balance at sale'),money(base.balance)],
    [t('رسوم السداد المبكر','Early payoff fee'),money(base.prepaymentFee)],
    [t('عائد حقوق الملكية المؤرخ','Equity XIRR'),pct(base.xirr)],
    [t('صافي القيمة عند هدف المالك','Equity NPV at target'),money(base.npv)]
   ]}/>
   <p>{t('التغطية محسوبة لسنوات الدين ضمن الدراسة فقط','Coverage measured for debt years within the forecast only')} · {f.coverageYears}</p>
   <div className="rounded border border-teal-700 p-2 space-y-2">
    <List items={[
     [t('أدنى سعر بحسب نسبة التمويل','Price floor from leverage'),money(f.priceFloor)],
     [t('سقف الشراء المموّل في الأساس','Base financed ceiling'),money(base.limit?.price)],
     [t('السقف المشترك للسيناريوهات الستة','Ceiling across all six scenarios'),money(f.resilientPrice)]
    ]}/>
    <p>{f.binding?t('السيناريو المقيّد','Binding scenario')+' · '+names[f.binding]:t('تعذر إيجاد سقف مشترك. راجع القيود أدناه.','No common ceiling. Review constraints below.')}</p>
   </div>
   <p>{t('تُجمع الأقساط الشهرية لكل سنة ويُحسب عائد الملكية بتدفقات نهاية السنوات. التغطية من الدخل بعد الاحتياطي وقبل الإنفاق الرأسمالي. لا يدخل البيع في التغطية.','Monthly payments are summed by year. Equity returns use year-end flows. Coverage uses income after reserve, before capex, excluding sale proceeds.')}</p>
   {f.scenarios.map(s=><details key={s.code} data-finance-scenario={s.code} className="border-t border-slate-700 py-2">
    <summary>{names[s.code]} · {money(s.limit?.price)}</summary>
    <List items={[
     [t('معدل التمويل','Rate'),pct(s.rate/10000)],
     [t('تمويل إرشادي عند العرض قبل اختبار العائد والميزانية','Indicative loan before return and budget tests'),money(s.indicativeLoan)],
     [t('أدنى تغطية','Minimum DSCR'),ratio(s.minDscr)],
     [t('عائد الملكية','Equity XIRR'),pct(s.xirr)],
     [t('صافي القيمة للمالك','Equity NPV'),money(s.npv)],
     [t('سداد الرصيد والرسوم','Exit settlement'),money(s.settlement)],
     [t('قيد السقف','Ceiling driver'),reasons[s.limit?.binding]??'—']
    ]}/>
    {s.years.map(y=><div key={y.date} className="my-2 border-t border-slate-700 pt-1">
     <bdi>{y.date}</bdi>
     <List items={[
      [t('خدمة الدين','Debt service'),money(y.service)],[t('تكلفة التمويل','Interest'),money(y.interest)],
      [t('أصل مسدد','Principal repaid'),money(y.principal)],[t('رصيد','Balance'),money(y.balance)],
      [t('تغطية','DSCR'),ratio(y.dscr)],[t('نقد بعد الإنفاق والدين','After capex and debt'),money(y.operatingCash)],
      [t('صافي التخارج للمالك','Net sale to equity'),money(y.saleEquity)],[t('تدفق الملكية','Equity flow'),money(y.distribution)]
     ]}/>
    </div>)}
   </details>)}
   {!!commonHolds.length&&<p className="text-amber-200">
    {t('لم يتحقق عند سعر العرض في السيناريوهات الستة','Unmet at the offer in all six scenarios')} · {commonHolds.map(k=>reasons[k]).join(' · ')}
   </p>}
   {notices.filter(s=>s.held.length||s.offerHolds.length).map(s=><p key={s.code} className="text-amber-200">
    {names[s.code]} · {s.held.map(k=>reasons[k]).join(' · ')}
    {!!s.offerHolds.length&&t(' لم يتحقق عند العرض ',' Unmet at offer ')}{s.offerHolds.map(k=>reasons[k]).join(' · ')}
   </p>)}
   <p>{t('يفترض السقف ثبات مبلغ القرض. لا يثبت سيولة كل شهر أو موافقة جهة تمويل أو إذن شراء. الشرطة تعني غياب نتيجة مؤهلة.','The loan stays fixed at the ceiling. Monthly liquidity, lender approval and purchase authorization are unverified. A dash marks an unavailable result.')}</p>
   <MonthlyLiquidity out={out} base={f} t={t} money={money} List={List} pct={pct} ratio={ratio} names={names} reasons={reasons}/>
   <details><summary>{t('سجل التمويل بالهللة','Financing trace in halalas')}</summary>
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all" dir="ltr" translate="no" data-user-content="">{JSON.stringify(f,null,2)}</pre>
   </details>
  </div>}
 </details>;
}
