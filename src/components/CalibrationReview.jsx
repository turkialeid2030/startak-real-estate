import React,{useState} from 'react';
const {calibrationReview}=require('../lifecycle/calibration-review');
const {factors}=require('../lifecycle/sale-influence');
const titles={
 time:['تغير السوق','Market change'],size:['المساحة','Area'],location:['الموقع','Location'],age:['عمر المبنى','Age'],frontage:['الواجهة','Frontage'],use:['الاستخدام','Use'],
 scope:['حدد انتقالًا واحدًا وأكد تجانس بقية الخصائص.','Specify one transition and confirm other attributes match.'],
 reuse:['اختر ثلاث مجموعات مستقلة دون تكرار أي صفقة.','Choose three pairs without reusing any sale.'],
 proof:['يلزم لكل زوج مرجع مختلف متاح بعد توفر الصفقتين وقبل القياس.','Use distinct evidence available for each pair after both sales are known and before valuation.'],
 date:['طابق تواريخ البيع إلا عند قياس انتقال زمني محدد.','Match sale dates except for a specified time transition.'],
 sizeHold:['طابق المساحات إلا عند قياس انتقال مساحة محدد.','Match areas except for a specified size transition.'],
 outlier:['راجع الصفقة الشاذة قبل المعايرة.','Review the outlier before calibration.'],
 material:['فرق يتجاوز 20% في أحد الأزواج.','A pair differs by over 20%.'],
 direction:['تعارض اتجاه الفروق.','Pair effects have conflicting signs.'],
 income:['استكمل نطاق السوق والدخل وعالج مخاطر التشغيل.','Complete the market and income review and resolve operating risks.'],
 cost:['يلزم مبنى قائم وتكلفة إحلال مؤرخة تطابق المساحة في سعر البناء وإهلاك موثق دون تحذيرات.','Requires an existing building, dated replacement cost matching area times rate, and supported depreciation without warnings.'],
 refs:['راجع استقلال مراجع التكلفة والأرض والإهلاك.','Check independence of building, land and depreciation references.'],
 dispersion:['حُجب النطاق لتباعد المناهج.','Range withheld due to dispersion.'],
 market:['السوق','Market'],incomeName:['الدخل','Income'],costName:['التكلفة','Cost']
};
const style='block w-full min-w-0 rounded bg-slate-900 p-2 text-white';
export function CalibrationReview({x,t,fmt}){
 const [p,setP]=useState({factor:'location',pairs:[{},{},{}]}),[c,setC]=useState({});
 const [records,setRecords]=useState([]);
 const review=calibrationReview(x,p,c);
 if(!review.weighted)return null;
 const label=k=>t(...titles[k]),w=review.weighted,m=review.methods;
 const {stability:s,pairs:entry}=review;
 const duplicate=records.some(r=>r.id===entry.id);
 const amount=v=>v===null?'—':fmt(v);
 const raw=v=><bdi translate="no" data-user-content="">{v}</bdi>;
 const method=k=>label(k==='market'?k:k+'Name');
 const field=(obj,set,k,title,type='text')=><label className="block">{title}
  <input data-cal={k} className={style} type={type} autoComplete="off" maxLength={140} step="any" value={obj[k]??''}
   onChange={e=>set({...obj,confirmed:false,[k]:e.target.value})}/></label>;
 const confirm=(obj,set,title)=><label className="block my-2"><input data-confirm="" type="checkbox" checked={!!obj.confirmed} onChange={e=>set({...obj,confirmed:e.target.checked})}/> {title}</label>;
 const type=p.factor==='time'?'date':['size','age'].includes(p.factor)?'number':'text';
 return <details data-testid="calibration" className="my-3 rounded border border-teal-700 p-3 text-sm">
  <summary>{t('معايرة المقارنات ومراجعة المناهج','Comparable calibration and method review')}</summary>
  <p>{t('تجربة محلية مؤقتة. لا تُعتمد المراجع تلقائيًا ولا تنتقل النتائج إلى القرار أو التصدير.','Temporary local review. References are unverified. Results do not feed the decision or export.')}</p>
  <p>{t('الوسيط المرجح بالريال','Weighted median in SAR')} <bdi data-weighted="">{fmt(w.value)}</bdi></p>
  <p>{t('الوسيط التقليدي بالريال','Ordinary median in SAR')} <bdi>{fmt(s.base)}</bdi> · {t('المرجح ناقص التقليدي','Weighted minus ordinary')} <bdi>{fmt(s.difference)}</bdi></p>
  <details data-stability=""><summary>{t('استقرار التقدير عند استبعاد صفقة','Stability when omitting one sale')}</summary>
   <p>{t('التغير بالريال عن كل وسيط بعد إعادة الترجيح. الترتيب تقليدي ثم مرجح. الشرطة تعني نقص العدد أو اتساع التشتت. الاستقرار لا يثبت الدقة.','Change in SAR from each baseline after reweighting, ordinary then weighted. Dashes indicate insufficient count or excessive spread. Stability does not establish accuracy.')}</p>
   <p>{t('أكبر تغير مطلق','Largest absolute change')} <bdi dir="ltr">{amount(s.maxOrdinary)} / {amount(s.maxWeighted)}</bdi></p>
   <p>{t('حالات محجوبة','Withheld cases')} {s.held}</p>
   {s.omissions.map(o=><p data-omit={o.index} key={o.index}>{t('استبعاد الصفقة','Omit sale')} {o.index+1} · <bdi dir="ltr">{amount(o.ordinary)} / {amount(o.weighted)}</bdi></p>)}
  </details>
  <details><summary>{t('أوزان الحداثة وقرب المساحة','Recency and area weights')}</summary>
   <p>{t('وزن نسبي تجريبي يساوي مقلوب مجموع واحد وعمر الصفقة بالأيام على 365 وفرق المساحة المطلق بالنسبة المئوية على 25.','Relative research weight = 1 / (1 + days / 365 + absolute area gap in percent / 25).')}</p>
   {w.entries.map(e=><p key={e.index}>{t('صفقة','Sale')} {e.index+1} · <bdi>{fmt(e.weight*100)}%</bdi></p>)}
  </details>
  <details className="my-2" data-pairs=""><summary>{t('معامل من ثلاثة أزواج','Three-pair coefficient')}</summary>
   <p>{t('اختر ست صفقات متجانسة. لكل زوج أدخل الانتقال نفسه من أ إلى ب. احسب فرق سعر المتر نسبة إلى أ. يجب تطابق التاريخ والمساحة إلا في العامل المقاس.','Use six comparable sales with the same A to B change. Unit price changes are relative to A. Dates and areas must match unless being studied.')}</p>
   <select aria-label={t('عامل التسوية','Adjustment factor')} className={style} value={p.factor} onChange={e=>setP({factor:e.target.value,pairs:[{},{},{}]})}>{factors.map(k=><option key={k} value={k}>{label(k)}</option>)}</select>
   {field(p,setP,'from',t('أ — من','A — from'),type)}{field(p,setP,'to',t('ب — إلى','B — to'),type)}
   {p.pairs.map((pair,i)=>{
    const edit=next=>setP({...p,confirmed:false,pairs:p.pairs.map((a,j)=>i===j?next:a)});
    return <fieldset data-pair={i} key={i} className="min-w-0 mt-2"><legend>{t('الزوج','Pair')} {i+1}</legend>
     {['a','b'].map(k=><label key={k}>{k==='a'?t('الصفقة أ','Sale A'):t('الصفقة ب','Sale B')}
      <select className={style} value={pair[k]??''} onChange={e=>edit({...pair,[k]:e.target.value===''?null:Number(e.target.value)})}>
       <option value="">—</option>{w.entries.map(row=><option key={row.index} value={row.index}>{row.index+1}</option>)}
      </select></label>)}
     {field(pair,edit,'source',t('مرجع التجانس','Matching evidence'))}{field(pair,edit,'date',t('تاريخ إتاحة الدليل','Available on'),'date')}
    </fieldset>;
   })}
   {confirm(p,setP,t('راجعت الحقوق والتجانس وعزل العامل المحدد لكل زوج.','I checked rights, comparability and isolation of the chosen factor for each pair.'))}
   {review.pairs.reason?<p>{label(review.pairs.reason==='size'?'sizeHold':review.pairs.reason)}</p>:
    <p>{t('الفروق النسبية','Pair changes')} <bdi>{review.pairs.changes.map(v=>fmt(v)+'%').join(' / ')}</bdi> · {t('الوسيط التجريبي','Research median')} <bdi data-coefficient="">{fmt(review.pairs.coefficient)}%</bdi></p>}
   {entry.id&&<button className={style} type="button" data-register="" disabled={duplicate} onClick={()=>setRecords([...records,entry])}>
    {duplicate?t('الانتقال مسجل. احذفه أولًا لاستبداله.','Already recorded. Remove before replacing.'):t('إضافة لسجل الجلسة','Add to session register')}
   </button>}
  </details>
  <details data-ledger="" style={{overflowWrap:'anywhere'}}><summary>{t('سجل معاملات الجلسة','Session coefficient register')} ({records.length})</summary>
   <p>{t('يمسح السجل عند تغيير نطاق الدراسة أو المقارنات أو مغادرة اللوحة. نهاية نافذة الصفقات لا تثبت صلاحية الأدلة.','Changing study scope or comparables or leaving the panel clears records. The sales cutoff does not establish evidence validity.')}</p>
   {records.map(r=><article data-record="" key={r.id} className="my-2">
    <strong>{label(r.factor)} · {raw(r.from)} {t('إلى','to')} {raw(r.to)} · <bdi>{fmt(r.coefficient)}%</bdi></strong>
    <p>{t('القياس','As of')} {r.asOf} · {t('آخر يوم ضمن 365 يومًا','Last day within 365 days')} {r.windowEnd}</p>
    {r.proofs.map((proof,i)=><details key={i}><summary>{t('الزوج','Pair')} {i+1} · <bdi>{fmt(proof.change)}%</bdi></summary>
     <p>{t('مرجع التجانس','Matching evidence')} {raw(proof.source)} · {proof.date}</p>
     {[proof.a,proof.b].map(a=><p key={a.index}>{t('صفقة','Sale')} {a.index+1} · {raw(a.source)} · {a.date} · {t('متاحة','Known on')} {a.knownOn}</p>)}
    </details>)}
    <button type="button" className={style} onClick={()=>setRecords(records.filter(v=>v.id!==r.id))}>{t('حذف من السجل','Remove from register')}</button>
   </article>)}
  </details>
  <details data-methods=""><summary>{t('السوق والدخل والتكلفة','Market, income and cost')}</summary>
   <p>{t('أدخل تكلفة إحلال المبنى دون الأرض في لوحة التكلفة أولًا. أدخل هنا بيانات المبنى والأرض في تاريخ القياس.','Enter building replacement cost excluding land above. Use same-date land and building evidence here.')}</p>
   {field(c,setC,'landArea',t('مساحة الأرض م²','Land area m²'),'number')}
   {field(c,setC,'landRate',t('ريال لمتر الأرض','Land SAR/m²'),'number')}
   {field(c,setC,'buildingArea',t('مساحة البناء م²','Building area m²'),'number')}
   {field(c,setC,'buildingRate',t('إحلال شامل ريال لمتر البناء','All-in replacement SAR/m²'),'number')}
   {field(c,setC,'depreciation',t('الإهلاك %','Depreciation %'),'number')}
   {field(c,setC,'landRef',t('مرجع الأرض','Land reference'))}{field(c,setC,'depreciationRef',t('مرجع الإهلاك','Depreciation reference'))}
   {field(c,setC,'date',t('تاريخ القياس','Effective date'),'date')}
   {confirm(c,setC,t('راجعت تطابق الأصل والحقوق واستقلال المراجع وعدم تكرار الأرض.','I checked asset scope, rights, independent sources and no double counting of land.'))}
   {m.methods&&Object.entries(m.methods).map(([k,v])=><p key={k}>{method(k)} <bdi>{fmt(v)}</bdi></p>)}
   {m.differences?.map(d=><p key={d.first+d.second}>{method(d.first)} / {method(d.second)} · <bdi>{fmt(d.absoluteGapSar)} {t('ريال','SAR')} · {fmt(d.gapPctOfHigher)}%</bdi></p>)}
   {m.bridge&&<details><summary>{t('ما الذي يساوي مؤشر السوق؟','What would match the market indication?')}</summary>
    <p>{t('تغيير افتراضي لعامل واحد مع تثبيت البقية دون تعديل المدخلات.','Hypothetical one-input changes holding other inputs constant. Inputs remain unchanged.')}</p>
    <p>{t('صافي الدخل السنوي بالريال عند الرسملة الحالية','Annual NOI in SAR at current cap rate')} <bdi>{fmt(m.bridge.noi)}</bdi></p>
    <p>{t('الرسملة عند الدخل الحالي','Cap rate at current NOI')} <bdi>{fmt(m.bridge.cap)}%</bdi></p>
    <p>{t('ريال لمتر الأرض بعد طرح صافي المبنى','Land SAR/m² after deducting net building value')} {m.bridge.landRate===null?t('صافي المبنى يتجاوز السوق','Net building value exceeds market'):fmt(m.bridge.landRate)}</p>
   </details>}
   {m.gap!=null&&<p>{t('تباعد النطاق مع الحساسية','Spread including sensitivity')} <bdi>{fmt(m.gap)}%</bdi></p>}
   {m.bounds&&<p>{m.gap>=10?t('ثقة محدودة بسبب التباعد','Limited confidence due to spread'):t('تقارب حسابي يحتاج تحققًا مستقلًا','Numerical agreement requires independent verification')}</p>}
   {m.reason?<p>{label(m.reason)}</p>:<p>{t('نطاق مراجعة بالريال دون قيمة نهائية','Diagnostic range in SAR without a final value')} <bdi>{fmt(m.bounds.low)} – {fmt(m.bounds.high)}</bdi></p>}
  </details>
 </details>;
}
