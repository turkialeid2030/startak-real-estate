import {FieldQuality} from "./FieldQuality";
import React from 'react';
const labels={
 area:['طابق مساحة الشراء مع مساحة الحيازة','Match purchase and holding areas'],
 sales:['المقارنات','Comparable sales'],income:['رسملة الدخل','Income capitalization'],appraisal:['التقييم الخارجي','External appraisal'],
 contract:['العقود','Contracts'],collection:['التحصيل','Collections'],expenses:['المصروفات','Expenses'],cap:['معدل الرسملة','Capitalization rate'],
 dated:['مرجع مؤرخ','Dated reference'],absent:['غير مستوفى','Insufficient'],observed:['رصد سنة مدخل','Year of observations entered'],
 planned:['خطة فقط','Plan only'],matched:['مطابقة حسابية','Arithmetic match'],
 highIncome:['الدخل المفترض فوق المحصل','Income exceeds collections'],lowExpense:['المصروفات المرصودة أعلى من الخطة','Recorded expenses exceed plan'],
 unpaid:['جزء من المستحق غير محصل','Uncollected rent'],expiry:['عقد ينتهي خلال 180 يومًا','Lease expires within 180 days'],
 shared:['مرجع مستخدم لأكثر من دليل','Reused evidence source'],needPair:['يلزم خمس مقارنات مؤهلة على الأقل ودخل موجب بعقود متطابقة ومعدل موثق','Need five eligible sales, positive income, matched leases and a sourced rate'],
 reportHold:['راجع التقييم المرفق','Review attached appraisal'],needActual:['أكمل أول 12 شهرًا من الرصد والعقود','Complete first 12 observed months and leases'],
 needScope:['وثّق تكافؤ النطاق واستقلال المراجع','Document scope and source independence'],
 dispersion:['تباعد لا يقل عن 20% أو تعارض حسابي','Spread at least 20% or arithmetic conflict'],
 spread:['التباعد بلغ 10%','Spread reached 10%'],fees:['أدخل الرسوم الإضافية حتى إن كانت صفرًا','Enter additional fees, including zero'],
 limits:['يلزم هامش الأمان وسقف التفاوض','Set safety margin and negotiation limit'],lease:['بيانات التجديد ناقصة','Incomplete renewal evidence'],
 scope:['راجع الجواز والإمكان','Check permission and feasibility'],exitHeavy:['التخارج يمثل نصف المتحصلات المخصومة أو أكثر','Exit supplies at least half of net discounted receipts'],
 full:['افتراض إشغال كامل','Full occupancy assumed'],reserve:['لا يوجد مخصص','No reserve'],costs:['لا توجد مصروفات تشغيلية','No operating costs'],
 operating:['راجع مخاطر الدخل والمصروفات والعقود','Review income, costs and lease risk'],noBudget:['لا توجد ميزانية شراء موجبة','No positive budget'],
 aboveLimit:['سعر الفرضية يتجاوز الحد','Scenario above ceiling'],stress:['الميزانية المضغوطة','Stressed budget'],lower:['أدنى النطاق','Range floor'],owner:['سقف المالك','Owner limit']
};
function list(keys,t){return keys.map(k=>t(...labels[k])).join(' · ');}
export function RangeReview({t,fmt,field,m,update,review:r,market,scopeKey}){
 return <section className="my-3 rounded border border-teal-700 p-3" data-range-review="">
  <label><input type="checkbox" checked={r.active} onChange={e=>update({compareIncome:e.target.checked})}/> {t('مصالحة المقارنات والدخل وفحص سقف الشراء','Reconcile sales and income and check acquisition ceiling')}</label>
  {r.active&&<>
   <p>{t('تُستخدم عقود ملف الحيازة ودخل السنة الأولى ومعدل الرسملة فيه. طابق الحق والتاريخ والمساحة واستقلال المصادر قبل الربط.','Uses holding leases, first-year income and cap rate. Match rights, date, area and source independence.')}</p>
   <div className="grid gap-2 my-2 sm:grid-cols-2">
    {field('capRef',t('مرجع معدل الرسملة','Cap rate source'))}
    {field('capDate',t('تاريخ قياس معدل الرسملة','Cap rate valuation date'),'date')}
    {field('independenceRef',t('مرجع مراجعة النطاق والاستقلال','Scope and independence review reference'))}
    {field('fees',t('رسوم شراء إضافية ثابتة بالريال خارج الأعمال والمخصص','Extra fixed purchase fees in SAR outside works and reserve'),'number')}
   </div>
   <dl>{Object.entries(r.evidence).map(([k,v])=><div key={k} className="flex justify-between gap-2"><dt>{t(...labels[k])}</dt><dd>{t(...labels[v])}</dd></div>)}</dl>
   <p>{t('رسملة الدخل بالريال','Income indication in SAR')} · {fmt(r.capValue)} · {t('تباعد النطاق من الأعلى %','Range spread relative to high %')} {fmt(r.gapPct)}</p>
   {r.gaps&&<p>{t('الدخل فوق المحصل، المصروفات فوق الخطة، المستحق غير المحصل بالريال','Income over collections, costs over plan, unpaid rent in SAR')} · {[r.gaps.income,r.gaps.expenses,r.gaps.unpaid].map(v=>fmt(v)).join(' / ')}</p>}
   {r.priority.length>0&&<p>{t('ترتيب فحص الأدلة المتاحة','Review order of available evidence')} · {list(r.priority,t)}</p>}
   <p>{t('تتقدم المقارنات عند تغير الوسيط بأقل من 10% بحذف صفقة. ثم يُنظر في الدخل المرصود دون إشارات خطر. الترتيب للمراجعة فقط.','Sales take priority when the leave-one-out spread is below 10%. Observed income without risk flags follows. Review order only.')}</p>
   {r.bounds&&<p className="font-bold" data-range-bounds="">{t('نطاق بحثي بالريال','Indicative range in SAR')} <bdi>{fmt(r.bounds.low)} – {fmt(r.bounds.high)}</bdi></p>}
   <p>{t('يجمع النطاق حدود حساسية المقارنات ورسملة الدخل والتقييم المرفق المستوفي. لا يثبت استقلال المصادر أو دقة السوق.','Envelope of sale sensitivity, capitalized income and eligible appraisal. Independence and market accuracy remain unverified.')}</p>
   <p role="status">{list([...r.holds,...r.risks],t)}</p>
   <FieldQuality key={scopeKey} review={r} market={market} t={t}/>
  </>}
 </section>;
}
export function Ceiling({c,t,fmt}){
 return <section data-ceiling="" className="rounded border border-teal-700 p-3">
  <h5>{t('سقف مشروط قبل التمويل','Conditional unlevered ceiling')}</h5>
  <p>{t('أدنى صافي قيمة حالية تحت ضغط التخارج والتجديد بالريال','Lowest NPV across exit and renewal stresses in SAR')} · {fmt(c.worst)}</p>
  {c.unit!=null?<><strong>{t('سقف المتر ثم إجمالي الشراء بالريال','Per m² and total purchase limits in SAR')} · {fmt(c.unit)} / {fmt(c.total)}</strong>
   <p>{t('الحد الحاكم','Binding limit')} · {list(c.binding,t)}</p></>:<p>{t('السقف معلّق','Ceiling withheld')}</p>}
  <p>{t('الأدنى بين ميزانية الضغط بعد الرسوم وخصم الأمان، وأدنى النطاق، وسقف المالك. لا يجيز الشراء.','Lowest of stressed budget after fees and haircut, range floor and owner limit. No purchase authorization.')}</p>
  <p role="status">{list([...c.holds,...c.warnings],t)}</p>
 </section>;
}
