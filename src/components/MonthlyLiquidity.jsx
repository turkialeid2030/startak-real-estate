import React,{useState} from 'react';
const {reviewLiquidity}=require('../income/monthly-liquidity');

export default function MonthlyLiquidity({out,base,t,money,List,pct,ratio,names,reasons}){
 const leases=out.lines.filter(x=>x.leaseId);
 const blank=()=>({cycles:leases.map(l=>({leaseId:l.leaseId,months:0,when:''}))});
 const [raw,setRaw]=useState(blank),[result,show]=useState(null);
 const [option,choose]=useState(0),[scenario,select]=useState(0);
 const edit=patch=>{show(null);choose(0);select(0);setRaw({...raw,...patch});};
 const fields={
  ref:t('مرجع فرضيات التوقيت','Timing reference'),
  delay:t('تأخر التحصيل بالأشهر','Collection delay in months'),
  repair:t('صيانة طارئة إضافية بالريال','Extra emergency repairs in SAR'),
  repairMonth:t('شهر الصيانة من بداية الدراسة','Repair month from study start'),
  capexMonth:t('شهر الإنفاق الرأسمالي من كل سنة','Capex month each year'),
  quoteRef:t('مرجع العرض','Quote reference'),rate:t('المعدل السنوي ٪','Annual rate (%)'),
  years:t('الأجل بالسنوات','Term in years'),origination:t('رسم المنح ٪','Origination fee (%)'),
  fixedFee:t('الرسوم الثابتة بالريال','Fixed fees in SAR'),payoff:t('رسم السداد المبكر ٪','Early payoff fee (%)'),
  after:t('بعد القسط رقم','After payment number'),value:t('الضمان الجديد بالريال','New collateral in SAR'),
  valueRef:t('مرجع الضمان الجديد','New collateral reference')
 };
 const alternatives={CURRENT:t('التمويل الحالي','Current loan'),OFFER:t('عرض بديل','Alternative offer'),REFI:t('إعادة التمويل','Refinancing')};
 const labels={...names,DELAY:t('تأخر التحصيل','Delayed collections'),REPAIR:t('الصيانة الطارئة','Emergency repair'),
  STRESS:t('الشغور والمعدل والتأخر والصيانة','Vacancy, rate, delay and repair')};
 const error=k=>fields[k]||({
  cycles:t('دورية كل عقد وتوقيت الدفع','Each lease cycle and timing'),
  QUOTE:t('اكتمال العرض وتفرّد مرجعه','Complete terms and unique reference'),
  COLLATERAL:t('كفاية الضمان الجديد لتغطية الرصيد','Replacement collateral coverage'),
  REFI:t('توقيت السداد والرصيد القائم','Payoff timing and balance')
 })[k]||t('توافق المواعيد وحدود الحساب','Schedule and calculation limits');
 const box='block w-full min-w-0 rounded border border-slate-600 bg-slate-900 text-slate-100 p-2';
 const input=(k,prefix='')=>{
  const text=k==='ref'||k.endsWith('Ref');
  return <label key={k} className="min-w-0">{fields[k]}
   <input data-liquidity-field={prefix+k} value={(prefix?raw[prefix]:raw)?.[k]??''} dir={text?'auto':'ltr'}
    onChange={e=>edit(prefix?{[prefix]:{...raw[prefix],[k]:e.target.value}}:{[k]:e.target.value})}
    autoComplete="off" spellCheck={false} className={box} maxLength={text?160:16} inputMode={text?'text':'decimal'}/>
  </label>;
 };
 const options=result?.options,active=options?.[option],s=active?.scenarios[scenario];
 const selected=s?.rows[(s.firstShortfall??s.peakMonth??1)-1];
 const baseline=options?.[0].scenarios[0].npv;
 return <details className="space-y-3 rounded border border-teal-800 p-2" data-liquidity="">
  <summary className="cursor-pointer font-semibold text-teal-200">{t('السيولة الشهرية ومقارنة التمويل','Monthly liquidity and loan comparison')}</summary>
  <p>{t('اختر دورية قبض كل عقد من بداية الدراسة. التوقيت افتراضي. تُدفع التكاليف أول الشهر والقسط قبل تحصيل نهاية الشهر. يُحصّل إيجار المساحة المتاحة في نهاية كل شهر.','Choose a collection cycle from the study start for each lease. Timing is illustrative. Costs precede opening receipts and debt precedes closing receipts. Market rent arrives at month end.')}</p>
  {raw.cycles.map((c,i)=>{
   const change=patch=>edit({cycles:raw.cycles.map((v,j)=>i===j?{...v,...patch}:v)});
   return <div key={c.leaseId} className="space-y-1">
    <bdi className="break-all" translate="no" data-user-content="">{c.leaseId}</bdi>
    <label className="block">{t('الفاصل بالأشهر','Interval in months')}
     <select data-cycle={i} className={box+' appearance-none'} value={c.months} onChange={e=>change({months:Number(e.target.value)})}>
      <option value="0">{t('اختر الدورية','Choose interval')}</option>
      {[1,3,6,12].map(n=><option key={n} value={n}>{n}</option>)}
     </select>
    </label>
    <label className="block">{t('توقيت القبض','Receipt timing')}
     <select data-when={i} className={box+' appearance-none'} value={c.when} onChange={e=>change({when:e.target.value})}>
      <option value="">{t('اختر التوقيت','Choose timing')}</option>
      <option value="START">{t('أول الفترة','Period start')}</option><option value="END">{t('آخر الفترة','Period end')}</option>
     </select>
    </label>
   </div>;
  })}
  <div className="grid gap-2 sm:grid-cols-2">{['ref','delay','repair','repairMonth','capexMonth'].map(k=>input(k))}</div>
  <p>{t('التأخر من شهر إلى 12. أدخل شهر الصيانة من 1 إلى ','Delay from 1 to 12 months. Repair month from 1 to ')}{out.forecast.annual.length*12}
   {t(' وشهر الإنفاق من 1 إلى 12. كلاهما من بداية الفترة.',' and capex month from 1 to 12, relative to the study period.')}</p>
  <p>{t('يُقارن العرض البديل بالمبلغ نفسه. تستبدل إعادة التمويل الرصيد فقط بعد سداد القسط المحدد. تظل حدود النسبة والتغطية والعائد كما أُدخلت.','Alternative offer uses the same principal. Refinancing replaces the outstanding balance after the selected payment. Leverage, coverage and return thresholds stay fixed.')}</p>
  {['offer','refinance'].map(k=><div key={k}>
   <label className="flex items-center gap-2"><input type="checkbox" data-enable={k} checked={!!raw[k]}
    onChange={e=>edit({[k]:e.target.checked?{}:null})}/>{alternatives[k==='offer'?'OFFER':'REFI']}</label>
   {raw[k]&&<div className="grid gap-2 sm:grid-cols-2">{['quoteRef','rate','years','origination','fixedFee','payoff',
    ...(k==='refinance'?['after','value','valueRef']:[])].map(f=>input(f,k))}</div>}
  </div>)}
  <div className="flex flex-wrap gap-2">
   <button type="button" className="rounded bg-teal-800 p-2" data-liquidity-run="" onClick={()=>show(reviewLiquidity(out,base,raw))}>{t('اختبر السيولة','Test liquidity')}</button>
   <button type="button" className="rounded bg-slate-700 p-2" onClick={()=>{edit({});setRaw(blank());}}>{t('مسح السيولة','Clear liquidity')}</button>
  </div>
  {result?.status==='HOLD'&&<p className="text-amber-200" role="alert">{t('راجع ','Check ')}{error(result.field)}</p>}
  {options&&<section data-liquidity-results="" className="space-y-3" aria-live="polite">
   <h6 className="text-teal-200">{t('مقارنة البدائل بالريال','Comparison in SAR')}</h6>
   {options.map((o,i)=><div className="border-t border-slate-700 pt-2" key={o.code}>
    <p className="font-semibold">{alternatives[o.code]}</p>
    {o.status==='HOLD'?<p className="text-amber-200">{t('معلّق. راجع ','Held. Check ')}{error(o.field)}</p>:<>
     <List items={[
      [t('احتياطي السيولة المطلوب','Required cash buffer'),money(o.buffer)],
      [t('المساهمة مع الاحتياطي','Equity with buffer'),money(o.initial)],
      [t('نقص الميزانية عند العرض','Budget gap at offer'),money(o.additionalEquity)],
      [t('صافي القيمة في الأساس','Base equity NPV'),money(o.scenarios[0].npv)],
      ...(i?[[t('الفرق عن التمويل الحالي','Change from current loan'),money(baseline==null||o.scenarios[0].npv==null?null:o.scenarios[0].npv-baseline)]]:[]),
      [t('السقف المشترك بعد السيولة','Common ceiling after liquidity'),money(o.price)]
     ]}/>
     <button className="mt-1 rounded bg-slate-700 p-2" type="button" data-option={o.code} aria-pressed={option===i} onClick={()=>{choose(i);select(0);}}>
      {option===i?t('معروض أدناه','Shown below'):t('عرض تفاصيل البديل','View details')}</button>
    </>}
   </div>)}
   <p>{alternatives[active.code]} · {t('أعلى احتياج','Peak reserve')} · {labels[active.reserveDriver]}</p>
   <p>{active.priceDriver?t('قيد السعر','Price driver')+' · '+labels[active.priceDriver]:t('تعذر تحديد سقف مشترك','No common price ceiling')}</p>
   <label className="block">{t('سيناريو السيولة','Liquidity scenario')}
    <select className={box+' appearance-none'} data-liquidity-scenario="" value={scenario} onChange={e=>select(Number(e.target.value))}>
     {active.scenarios.map((v,i)=><option value={i} key={v.code}>{labels[v.code]}{v.holds.length?' *':''}</option>)}
    </select>
   </label>
   <List items={[
    [t('الاحتياطي لهذا السيناريو','Scenario buffer'),money(s.required)],
    [t('المتاح بعد الشراء','Remaining budget'),money(active.available)],
    [t('عجز السيولة','Liquidity shortfall'),money(s.shortfall)],
    [t('أول عجز بعد استخدام المتاح','First uncovered month'),s.firstShortfall??t('لا يوجد','None')],
    [t('شهر ذروة الاحتياج','Peak month'),s.peakMonth??'—'],
    [t('قبض مؤجل بعد البيع','Collections beyond exit'),money(s.outside)],
    ...(active.code==='REFI'?[[t('رصيد مستبدل','Replaced balance'),money(s.rolled)],[t('رسوم التحويل والسداد','Switch and payoff costs'),money(s.refiCost)]]:[]),
    [t('أدنى تغطية سنوية','Minimum annual DSCR'),ratio(s.minDscr)],
    [t('عائد الملكية مع الاحتياطي','Equity XIRR with buffer'),pct(s.xirr)],
    [t('سقف السيناريو','Scenario ceiling'),money(s.limit?.price)]
   ]}/>
   {s.holds.length>0&&<p className="text-amber-200">{s.holds.map(k=>reasons[k]).join(' · ')}</p>}
   <details key={option+'-'+scenario}><summary>{t('حركة الأشهر','Monthly movements')}</summary>
    {s.rows.map(m=><details key={m.month} open={m===selected} className="my-1 border-t border-slate-700">
     <summary><bdi>{m.month} · {m.through}</bdi></summary>
     <List items={[
      [t('المستحق بعد الخسائر','Net due'),money(m.due)],
      [t('قبض أول الشهر','Opening receipts'),money(m.advance)],[t('قبض آخر الشهر','Closing receipts'),money(m.arrears)],
      [t('التكاليف والإحلال والإنفاق','Costs, reserve and capex'),money(m.costs)],
      [t('طارئ','Emergency'),money(m.emergency)],[t('قسط','Payment'),money(m.payment)],
      [t('رسوم التحويل','Switch fees'),money(m.refinance)],[t('رصيد الدين','Debt balance'),money(m.balance)],
      [t('أدنى نقد مع الاحتياطي المشترك','Low with common buffer'),money(active.buffer+m.trough)],
      [t('توزيع','Payout'),money(m.distribution)],[t('نقد قبل البيع بعد التوزيع','Closing cash before sale'),money(active.buffer+m.cash)]
     ]}/>
    </details>)}
   </details>
   <p>{t('تُوزّع الزيادة فوق الاحتياطي في نهاية السنة ويُرد المتبقي عند البيع. النجمة تعني حجب السقف. الدراسة افتراضية ولا تمنح موافقة تمويل أو شراء.','Surplus over the buffer is paid annually. Remaining cash is released on sale. An asterisk marks a withheld ceiling. Illustrative only, without lending or purchase approval.')}</p>
   <details><summary>{t('سجل السيولة بالهللة','Liquidity trace in halalas')}</summary>
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all" dir="ltr" translate="no" data-user-content="">{JSON.stringify(result,null,2)}</pre>
   </details>
  </section>}
 </details>;
}
