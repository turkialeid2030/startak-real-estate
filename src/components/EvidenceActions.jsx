import React,{useState} from 'react';
const {actionsFor,snapshot,changes}=require('../lifecycle/evidence-actions');
const {specialist}=require('../ai/specialists');
const advice={
 identity:['طابق الصك والمخطط والمساحة والحق وتاريخ المصدر.','Match title, plan, area, right and source date.'],
 sales:['راجع الصفقات المنفذة المرخصة خلال السنة السابقة. راجع سبب استبعاد كل صف أدناه.','Check licensed prior-year transfers and the row exclusions below.'],
 rights:['وثّق حق الاستخدام وتاريخ الإتاحة من سجل المصدر بعد التنفيذ أو يومه وقبل التقييم.','Check reuse permission and availability on or after execution and before valuation.'],
 outlier:['راجع سعر المتر في مستند التنفيذ. يتجاوز حدود الربيعين بمقدار 1.5 من المدى الربيعي. لم يُحذف.','Verify unit price against execution evidence. Outside 1.5 IQR fences, retained.'],
 reading:['طابق مبلغ التقرير ومعدلاته مع قراءة مستقلة من الجدول الأصلي.','Recheck amount and rates against the original table independently.'],
 income:['طابق العقود مع كشف التحصيل والمصروفات لأول 12 شهرًا.','Match leases to first-year collections and expenses.'],
 yield:['وثّق صافي الدخل وعائد الرسملة من مصدر مستقل بتاريخ الدراسة.','Verify NOI and document an independent cap rate as of valuation.'],
 operation:['راجع المتأخرات والتجديدات والمصروفات مقابل الفرضيات.','Reconcile arrears, renewals and expenses against assumptions.'],
 access:['طابق منفذ الطريق مع المخطط المعتمد والمعاينة.','Verify road access against the approved plan and site inspection.'],
 services:['راجع اتصالات المرافق وخطابات توفر الخدمات.','Check utility connections and service availability letters.'],
 zoning:['راجع الاستعمالات المجاورة وضوابط البناء لدى البلدية.','Check adjacent uses and municipal planning controls.'],
 budget:['راجع حد المالك والرسوم وهامش الأمان وميزانية الضغط.','Verify owner limit, fees, safety margin and stressed budget.'],
 reconcile:['افصل مصادر المقارنات والدخل والتقييم وافحص سبب التباعد.','Separate sales, income and appraisal sources and investigate divergence.'],
 funding:['طابق التمويل ومساهمات الشركاء وتغطية خدمة الدين.','Reconcile debt funding, partner contributions and debt service coverage.'],
 cost:['طابق جدول الكميات مع التكلفة والمخصص دون ازدواج.','Reconcile quantities, cost and reserve without double counting.'],
 price:['صنّف مرجع السعر كعرض أو مزايدة أو صفقة منفذة.','Classify price evidence as offer, bid or executed sale.'],
 contract:['راجع عقود الإيجار وانتهاءها مع سجل الوحدات.','Review lease expiries against unit records.'],
 documents:['اطلب سندين مستقلين للجواز والإمكان الفني.','Obtain independent legal and technical feasibility evidence.'],
 risk:['اختبر التجديد وصافي القيمة والعائد قبل الترتيب.','Check renewal, NPV and return before ranking.'],
 cash:['طابق دفتر التدفقات الشهري مع التكاليف والتخارج.','Reconcile monthly cash flows with costs and exit.']
};
const fields={
 sales:['مؤشر الصفقات','Sale indication'],income:['رسملة الدخل','Income capitalization'],low:['أدنى النطاق','Range low'],high:['أعلى النطاق','Range high'],
 spread:['التباعد %','Spread %'],supported:['عدد الصفقات الموثقة','Supported sales'],npv:['صافي القيمة الحالية','NPV'],irr:['العائد الداخلي %','IRR %'],ceiling:['سقف المتر','Ceiling per m²']
};
export function EvidenceActions({x,r,t,packet,report,field,fmt}){
 const [base,set]=useState(null);
 const audit=actionsFor(x,r,packet,report);
 const now=snapshot(r,report);
 const num=n=>Number.isFinite(n)?fmt(n):'—';
 const diff=(a,b)=>changes(a,b).filter(c=>Object.hasOwn(fields,c.key)).map(c=><div key={c.key} className="py-1 border-b border-slate-600"><dt>{t(...fields[c.key])}</dt><dd dir="ltr">{num(c.before)} → {num(c.after)} | Δ {num(c.delta)}</dd></div>);
 return <details data-actions="" className="my-3 rounded-lg border border-teal-700 p-3">
  <summary className="font-bold cursor-pointer">{t('استكمال الأدلة وأثر التعديل','Evidence actions and change impact')} · {audit.items.length}</summary>
  <p>{t('الصفقات الموثقة المتبقية لبلوغ خمس','Additional supported sales to reach five')} · {audit.additionalSalesNeeded}</p>
  <p>{t('توجيه محلي فقط. استخدم مصادر مصرحًا بها. لا يُرسل شيء للوكلاء.','Local guidance only. Use authorized evidence. Nothing is sent to agents.')}</p>
  <ol>{audit.items.map(a=><li key={a.code} data-action={a.code} className="border-b border-slate-600 py-2">
   <strong>{[null,t('أولوية قصوى','High priority'),t('تحقق','Verify'),t('استكمال','Complete')][a.priority]}</strong> · {t(...advice[a.code])}
   {a.rows.length>0&&<p>{t('صفوف المقارنات','Sale rows')} <bdi>{a.rows.join(', ')}</bdi></p>}
   <small>{a.agents.map(id=>{const v=specialist(id);return t(v.ar,v.en);}).join(' · ')}</small>
  </li>)}</ol>
  {audit.cashCheck&&<p data-cash-check="">{t('فحص 12 شهرًا بالريال. صافي التحصيل بعد المصروفات، الفرق عن صافي الدخل المخطط، وأثر الفرق عند ثبات الرسملة','12-month SAR check. Collections net of expenses, difference from planned NOI, and change at constant cap rate')} <bdi>{[audit.cashCheck.net,audit.cashCheck.difference,audit.cashCheck.capitalizationSensitivity].map(num).join(' / ')}</bdi>. {t('حساسية نقدية فقط. راجع توقيت السداد قبل تعديل الخطة.','Cash sensitivity only. Check timing before revising the plan.')}</p>}
  <h5 className="font-bold mt-3">{t('الطريق والخدمات والاستعمالات','Access, services and land use')}</h5>
  <p>{t('القيد المبلغ عنه يعلّق الترتيب. نقص المرجع يستدعي التحقق. لا تُضاف علاوة سعرية.','Reported restrictions hold ranking. Missing evidence needs review. No price uplift.')}</p>
  {Object.keys(audit.site).map(k=><fieldset key={k} className="my-2">
   <legend>{t(...advice[k])}</legend>
   <div className="grid gap-2 sm:grid-cols-3">{field(k+'State',t('حالة المراجعة','Review status'),['checked','restricted'])}
    {field(k+'Source',t('مرجع الإثبات','Evidence reference'))}{field(k+'Date',t('تاريخ الدليل','Evidence date'),'date')}</div>
  </fieldset>)}
  <button type="button" className="rounded border p-2 my-2" onClick={()=>set(now)}>{base?t('تحديث خط الأساس','Replace baseline'):t('تثبيت للمقارنة','Capture baseline')}</button>
  {base&&<div data-impact="">
   <p>{t('قبل ← بعد والتغير. المبالغ بالريال والنسب تتغير بنقاط مئوية. غيّر مدخلًا واحدًا لعزل أثره.','Before → after and change. SAR and percentage points. Edit one input to isolate its effect.')}</p>
   <dl>{diff(base.points,now.points)}</dl>
   {(!base.scenarios.length||!now.scenarios.length)&&<p>{t('للمقارنة المالية احسب البدائل قبل التثبيت وبعد التعديل.','Calculate scenarios before capture and again after editing for financial comparison.')}</p>}
   {now.scenarios.map(s=>{
    const old=base.scenarios.find(v=>v.index===s.index&&v.caseIndex===s.caseIndex&&v.price===s.price);
    return old?<section key={s.index+'-'+s.caseIndex}>
     <h5>{t('البديل','Option')} {s.index+1} · {t('سعر المتر','Unit price')} {num(s.price)}</h5>
     <p>{t('تعليق الترتيب قبل وبعد','Ranking held before and after')} · {[old,s].map(v=>v.held?t('نعم','Yes'):t('لا','No')).join(' / ')}</p>
     <dl>{diff(old,s)}</dl>
    </section>:null;
   })}
   <button type="button" className="underline" onClick={()=>set(null)}>{t('مسح المقارنة','Clear comparison')}</button>
  </div>}
 </details>;
}
