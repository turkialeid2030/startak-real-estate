import AssetPerformance from './AssetPerformance.jsx';
import AcquisitionFinancing from './AcquisitionFinancing.jsx';
import React,{useState} from 'react';
const {reviewProperty,propertyTemplate}=require('../income/multi-tenant-review');

function Ref({value}){
 return <bdi translate="no" data-user-content="" className="break-all">{value}</bdi>;
}
function List({items}){
 return <dl className="space-y-1">{items.map(([name,v])=><div className="flex justify-between gap-2" key={name}>
  <dt>{name}</dt><dd className="text-end font-medium tabular-nums">{v}</dd>
 </div>)}</dl>;
}
export default function MultiTenantReview({rows,result,asOf,en,t}){
 const [text,change]=useState(''),[out,set]=useState(null);
 const fmt=new Intl.NumberFormat(en?'en-SA':'ar-SA',{minimumFractionDigits:2,maximumFractionDigits:2});
 const pct=new Intl.NumberFormat(en?'en-SA':'ar-SA',{style:'percent',maximumFractionDigits:2});
 const money=v=>v==null?'—':<bdi dir="ltr">{fmt.format(v/100)}</bdi>;
 const update=v=>{set(null);change(v);};
 const labels={
  IDENTITY:t('راجع هوية العقار والبصمات وتفرّد الوحدات والعقود ومرجعي المصدر والمراجعة.','Check IDs, hashes, distinct units and leases, source and review references.'),
  PERIOD:t('ابدأ الفترة بعد سريان جميع العقود أو في يوم سريان آخر عقد، وحتى تاريخ القياس.','Start on or after the latest lease commencement and through the review date.'),
  TERMS:t('راجع شروط العقود المعلقة قبل جمع الاستحقاق.','Resolve the held lease terms before totaling rent.'),
  COSTS:t('راجع مبالغ التشغيل والاحتياطي ومراجع البنود غير المكررة.','Check operating expenses, reserve and distinct cost references.'),
  COLLECTIONS:t('المطابقة غير مكتملة. راجع مطالبات ومقبوضات كل عقد والحركات والأرصدة البنكية.','Incomplete reconciliation. Check charges and receipts per lease, statement movements and balances.'),
  FORECAST:t('راجع مصادر التوقع وتكاليف كل سنة والمعدلات وأساس العقود.','Check forecast sources, annual costs, rates and contract basis.')
 };
 const f=out?.forecast,base=f?.scenarios[0];
 const names={BASE:t('الأساس','Base'),TENANT:t('تعثر أكبر مستأجر في السنة الأولى','Largest tenant defaults in year one'),
  VACANCY:t('زيادة الشغور','Higher vacancy'),EXIT:t('ارتفاع معدل التخارج','Higher exit cap')};
 return <details data-property-review="" className="rounded-lg border border-teal-800 p-3">
  <summary className="cursor-pointer font-semibold text-teal-200">{t('العقار متعدد المستأجرين وسقف الشراء','Multi-tenant review and purchase ceiling')}</summary>
  <p className="my-2">{t('تُراجع العقود السارية معًا حتى تاريخ القياس. أدخل المبالغ بالهللة والمعدلات بنقاط الأساس. القالب محلي ولا يحفظ بياناتك.','Review all active leases through the measurement date. Use halalas and basis points. Local entries are temporary.')}</p>
  <button type="button" disabled={!!text} className="rounded bg-slate-700 p-2 disabled:opacity-50" data-property-template=""
   onClick={()=>update(JSON.stringify(propertyTemplate(rows,result,asOf),null,2))}>{t('أدرج قالب العقار','Insert property template')}</button>
  <details className="my-2"><summary>{t('طريقة تعبئة القالب','Input guide')}</summary>
   <p>{t('أدخل بداية الفترة نفسها في السجل والكشف. أرفق سجل ذمم واحدًا للعقار، ومصدرًا ومراجعًا مختلفين. اترك معرّف العقد فارغًا بقيمة null للبند المشترك ليشمل حصة المساحة الشاغرة.','Use matching start dates and one property ledger. Use distinct source and review references. A null lease ID allocates a shared cost by area, including vacancy.')}</p>
   <p>{t('أضف سطرًا لكل سنة بحد أقصى عشر سنوات. أدخل إيجار المتر السنوي للمساحة المتاحة ومصروفات العقار لكل سنة، والدخل المحتمل المستقر ولدخل التخارج قبل الخسائر. لتأكيد الاستمرار حتى نهاية العقود دون تجديد، استخدم قيمة أساس العقود التالية.','Use one row per year, up to ten. Supply annual rent per available square metre, property costs, and stabilized and exit gross potential. Confirm that leases run to expiry without renewal using the following contractBasis value.')}</p>
   <code translate="no" data-user-content="" className="break-all">THROUGH_EXPIRY_NO_RENEWAL</code>
  </details>
  <label>{t('سجل العقار وافتراضات الدراسة','Register and scenario assumptions')}
   <textarea className="my-2 block w-full min-w-0 rounded border border-slate-600 bg-slate-900 p-2" dir="ltr" rows={5}
    spellCheck={false} autoComplete="off" data-property-input="" maxLength={2097152} value={text} onChange={e=>update(e.target.value)}/>
  </label>
  <div className="flex gap-2">
   <button type="button" className="rounded bg-teal-800 p-2" data-property-run="" onClick={()=>set(reviewProperty(rows,result,asOf,text))}>{t('راجع العقار','Review property')}</button>
   <button type="button" className="rounded bg-slate-700 p-2" onClick={()=>update('')}>{t('مسح','Clear')}</button>
  </div>
  {out&&<div role="status" data-property-result="" className="mt-3 space-y-3">
   {out.blockers.map(b=><p key={b} className="text-amber-200">{labels[b]}</p>)}
   {out.status==='REVIEW'&&<>
    <p>{t('الفترة بالريال','Period in SAR')} · <bdi dir="ltr">{out.period.periodStart} – {asOf}</bdi></p>
    <List items={[
     [t('الاستحقاق التقديري','Estimated rent'),money(out.rents)],
     [t('صافي التحصيل المطابق','Matched net cash'),money(out.cash?.matched?out.cash.cash:null)],
     [t('المتأخرات المسجّلة','Recorded arrears'),money(out.cash?.overdue)],
     [t('مصروفات التشغيل','Operating costs'),money(out.costs?.operating)],
     [t('احتياطي الإحلال','Replacement reserve'),money(out.costs?.reserve)],
     [t('صافي الدخل بعد الاحتياطي','NOI after reserve'),money(out.income?.after)],
     [t('النقد بعد التكاليف','Cash after costs'),money(out.netCash)],
     [t('الحصة السنوية لأكبر مستأجر','Largest annual rent share'),<><Ref value={out.largestTenant}/> · {pct.format(result.metrics.topTenantRentShare)}</>]
    ]}/>
    <details data-property-lines=""><summary>{t('العقود وتوزيع التكاليف','Leases and cost allocations')}</summary>
     {out.lines.map((l,i)=><div className="border-t border-slate-700 py-2" key={i}>
      <p>{l.leaseId?<><Ref value={l.tenantId}/> · <Ref value={l.leaseId}/></>:t('حصة الشاغر','Vacant share')} · {l.units/1e6} {t('م²','m²')}</p>
      {l.leaseId&&<p>{t('الاستحقاق','Rent')} {money(l.rent)} · {t('المسجّل نقدًا','Recorded cash')} {money(out.cash?.totals[i].cash)}</p>}
      <p>{t('التشغيل','Expenses')} {money(out.costs?.slots[i].operating)} · {t('الاحتياطي','Reserve')} {money(out.costs?.slots[i].reserve)}</p>
     </div>)}
    </details>
    {f&&<section data-property-projection="" className="space-y-3 border-t border-teal-800 pt-2">
     <h5 className="font-semibold text-teal-200">{t('توقعات افتراضية دون تمويل','Illustrative unlevered forecast')}</h5>
     <p>{t('تنتهي العقود دون تجديد. يطبق الشغور على المساحة المتاحة والتعثر على الدخل المتبقي.','Leases expire without renewal. Vacancy affects available space and credit loss applies to remaining income.')}</p>
     <List items={[
      [t('الرسملة المباشرة','Direct capitalization'),money(base.direct)],
      [t('التدفقات المخصومة','Discounted cash flows'),money(base.dcf)],
      [t('سعر العرض','Asking price'),money(f.offer)],
      [t('إجمالي تكلفة الشراء','All-in purchase cost'),money(f.initial)],
      [t('العائد الداخلي المؤرخ','Dated IRR'),base.xirr==null?'—':pct.format(base.xirr)],
      [t('صافي القيمة عند العائد المستهدف','NPV at target return'),money(base.npv)],
      [t('سقف الشراء عند ','Ceiling at ')+pct.format(f.targetBps/10000),money(base.limit?.price)]
     ]}/>
     <p>{t('معدل الخصم','Discount rate')} {pct.format(f.discountBps/10000)} · {t('معدل الرسملة','Cap rate')} {pct.format(f.capBps/10000)}</p>
     <details><summary>{t('التدفقات السنوية والتخارج','Annual flows and exit')}</summary>
      {base.years.map(y=><div className="border-t border-slate-700 py-2" key={y.year}>
       <p>{y.date} · <Ref value={y.sourceRef||f.annual[y.year-1].sourceRef}/></p>
       <List items={[[t('تعاقدي','Contract'),money(y.contract)],[t('متاح محتمل','Available potential'),money(y.unlet)],
        [t('شغور','Vacancy'),money(y.vacancy)],[t('تعثر','Credit loss'),money(y.credit)],
        [t('الدخل الصافي','NOI'),money(y.noi)],[t('تدفق بعد الإنفاق الرأسمالي','Cash after capex'),money(y.flow)]]}/>
      </div>)}
      <p>{t('صافي البيع','Net sale')} {money(base.sale)}</p>
     </details>
     <details data-property-stress=""><summary>{t('حساسية القيمة وسقف الشراء','Value and ceiling sensitivity')}</summary>
      {f.scenarios.slice(1).map(s=><div className="border-t border-slate-700 py-2" key={s.code}>
       <p>{names[s.code]} {s.code==='TENANT'?null:'+'+(s.code==='EXIT'?f.exitShockBps:f.vacancyShockBps)/100+t(' نقطة مئوية',' pp')}</p>
       <p>{t('القيمة المخصومة','DCF')} {money(s.dcf)} · {t('السقف','Ceiling')} {money(s.limit?.price)}</p>
      </div>)}
     </details>
     <p className="text-amber-200">{t('السقف يخص العائد المفترض وحده. لا يمثل اعتمادًا للشراء أو تقييمًا معتمدًا. الشرطة تعني أن الحساب محجوب.','Ceiling reflects the target return alone. No purchase authorization or certified value. A dash indicates a withheld result.')}</p>
     <AcquisitionFinancing out={out} t={t} en={en} money={money} List={List}/>
    </section>}
    <AssetPerformance register={text} out={out} rows={rows} en={en} t={t} money={money} List={List}/>
    <details><summary>{t('سجل الحساب بالهللة','Calculation trace in halalas')}</summary>
     <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all" translate="no" data-user-content="" dir="ltr">{JSON.stringify(out,null,2)}</pre>
    </details>
   </>}
  </div>}
 </details>;
}
