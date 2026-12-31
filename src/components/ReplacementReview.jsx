import React from 'react';
const {specialists}=require('../ai/specialists');
const {parseNumericText}=require('../validation/numeric-text');
function names(t){
 return {
  hold:t('الاحتفاظ','Hold'),operate:t('تحسين التشغيل','Operations'),contracts:t('تعديل العقود','Leases'),
  rehab:t('التأهيل','Refurbish'),use:t('تغيير الاستخدام','Change use'),phase:t('التطوير المرحلي','Phased works'),
  rebuild:t('إعادة البناء','Rebuild'),partner:t('شراكة تطوير','Joint development'),
  wait:t('تأجيل التطوير','Defer works'),reinvest:t('التخارج وإعادة الاستثمار','Sell and reinvest')
 };
}
function reasons(t){
 return {
  controls:t('استكمل مطابقة الهوية والحقوق والمستندات وحسم التعارضات أولًا','Resolve identity, rights, documents and conflicts first'),
  study:t('يلزم ملف دراسة','Study required'),binding:t('راجع ارتباط الدراسة بالأصل والحالة والتاريخ ومراجع الأدلة','Check asset, case, date and evidence references'),
  period:t('يلزم صافي دخل فترة سنوية وقيمة مرتبطان بالمحفظة','Link annual NOI and value to the portfolio'),
  land:t('وثّق دخل الأرض وقيمتها في حالة الاحتفاظ','Document land income and hold value'),
  life:t('وثّق استمرار الانتفاع بعد نهاية العمر الاقتصادي','Support continuity after remaining economic life'),
  basis:t('راجع الخصم والرسملة وصيانة الاحتفاظ','Check discount, cap and hold repairs'),
  area:t('راجع المساحات والعمر الاقتصادي وإيجار السوق','Check areas, useful life and market rent'),
  funding:t('يلزم رأس المال والاحتياطي وصافي السيولة الأخرى لكل شهر من ١٢٠ شهرًا','Supply capital, reserves and 120 months of other net cash'),
  risk:t('راجع حدود صدمات التكلفة والإيجار والإشغال والتأخير','Check cost, rent, occupancy and delay shocks'),
  codes:t('راجع رموز البدائل','Check alternative codes'),incomplete:t('لا ترتيب حتى حسم البدائل الناقصة','Ranking held for incomplete alternatives'),
  infeasible:t('لا يوجد بديل مستوفٍ','No eligible alternative'),baseline:t('راجع قدرة الاحتفاظ على تغطية المصارف','Review hold liquidity'),
  missing:t('بيانات ناقصة','Missing inputs'),barred:t('مانع نظامي أو وقفي أو فني','Legal, endowment or physical restriction'),
  excluded:t('غير منطبق بمرجع','Excluded with reference'),evidence:t('استكمل الموافقات ومراجع التكلفة والطلب والتاريخ','Check permissions, cost, demand and dates'),
  time:t('راجع التوقيت ونسبة الدخل المستمر','Check timing and retained income'),
  numbers:t('راجع التكلفة ونسب الإنفاق والإشغال والإيراد','Check budget, phasing, occupancy and rent'),
  terms:t('راجع الحصص وشروط العقد وصافي البيع','Check shares, contract terms and sale proceeds'),
  reserve:t('عجز في تغطية المصارف','Distribution shortfall'),capital:t('فجوة تمويل التنفيذ','Capital shortfall'),
  stressFunding:t('عجز عند اجتماع الصدمات','Combined stress shortfall'),audit:t('توقفت النتيجة لمراجعة الحسابات','Calculation check required')
 };
}
export function OpportunityRadar({report,t,show}){
 const n=names(t),cards=report.cards.filter(c=>c.replacement);
 if(!cards.length)return null;
 return <section data-productive-radar="" className="rounded border border-teal-600 p-3 space-y-2">
  <h4 className="font-bold">{t('رادار القيمة الكامنة','Latent value radar')}</h4>
  <p>{t('دراسات مكتملة المقارنة','Compared studies')} {cards.filter(c=>c.replacement.leaders.length).length} / {cards.length}</p>
  <p>{t('فرص ذات قيمة حالية إضافية موجبة، مرتبة حسب المئين العاشر تحت الضغط. رأس المال مشترك فلا تجمع النتائج.','Positive incremental NPV ordered by stressed P10. Do not sum competing uses of capital.')}</p>
  {!report.radar.length&&<p>{t('لا فرص قابلة للترتيب حاليًا','No rankable opportunities yet')}</p>}
  {report.radar.map(r=><p key={r.slot}>{t('الأصل','Asset')} {r.slot} · {r.leaders.map(k=>n[k]).join(' / ')} · {t('صافي القيمة الحالية','NPV')} <bdi>{show(r.npv)}</bdi> · {t('المئين العاشر','P10')} <bdi>{show(r.downside)}</bdi></p>)}
 </section>;
}
function Sensitivity({o,t,simulate,show}){
 const [fields,set]=React.useState(o.inputs),[result,update]=React.useState(null);
 function run(){
  try{
   const numbers={};
   for(const [key,raw] of Object.entries(fields)){
    const n=parseNumericText(raw);
    if(!n.ok)throw Error();
    numbers[key]=n.value;
   }
   update(simulate(o.code,numbers)??{reason:'numbers'});
  }catch{update({reason:'numbers'});}
 }
 return <details data-what-if="" className="my-3 rounded border border-teal-600 p-2">
  <summary>{t('اختبار فرضية دون تغيير السجل','What-if without editing the record')}</summary>
  <p>{t('نتيجة منفصلة لا تغيّر ترتيب البدائل أو المراجع.','Separate simulation. Does not change ranking or evidence.')}</p>
  {Object.entries({cost:t('التكلفة','Cost'),gross:t('إيراد التأجير الكامل','Potential rent'),first:t('إشغال أول سنة ٪','First occupancy %'),occupancy:t('الإشغال المستقر ٪','Stabilized occupancy %')}).map(([k,label])=>
   <label className="block py-1" key={k}>{label}
    <input data-assumption={k} className="block w-full rounded border border-slate-500 bg-slate-900 p-2" inputMode="decimal" maxLength={25}
     value={fields[k]} onChange={e=>{set({...fields,[k]:e.target.value});update(null);}}/>
   </label>)}
  <button className="my-2 min-h-11 rounded bg-teal-800 px-3" type="button" onClick={run}>{t('احسب الفرضية','Calculate scenario')}</button>
  {result&&<p data-simulation="" role="status">{result.reason?reasons(t)[result.reason]:<>{t('صافي القيمة الحالية','NPV')} <bdi>{show(result.npv)}</bdi> · {t('المئين العاشر','P10')} <bdi>{show(result.risk.p10)}</bdi></>}</p>}
 </details>;
}
export function ReplacementReview({review:r,t,show,en,simulate}){
 if(!r)return null;
 const n=names(t),why=reasons(t),x=r.productivity;
 const pct=v=>v==null?'—':show(v*100)+'%';
 const item=(label,v)=><div className="rounded bg-slate-800 p-2">{label}<b className="block text-teal-200"><bdi>{v}</bdi></b></div>;
 return <details data-replacement="" className="my-2 space-y-2 rounded border border-slate-600 p-2">
  <summary className="cursor-pointer font-bold">{t('تعظيم القيمة والإحلال العقاري','Productivity and replacement')}</summary>
  {r.issues.map(k=><p key={k} className="text-amber-200">{why[k]}</p>)}
  {x&&<>
   <p>{t('مقارنة تقديرية لعشر سنوات بالريال قبل التمويل. لا تصريح بالتصرف.','Ten-year illustrative comparison in SAR before financing. No authorization.')}</p>
   <div className="grid grid-cols-2 gap-2">
    {item(t('صافي الدخل','NOI'),show(x.noi))}{item(t('العائد على القيمة','Current yield'),pct(x.yield))}
    {item(t('دخل متر الأرض','NOI / land m²'),show(x.site))}{item(t('دخل متر البناء','NOI / built m²'),show(x.built))}
    {item(t('استغلال البناء','Built / permitted'),pct(x.intensity))}{item(t('العمر المتبقي بالسنوات','Remaining years'),show(x.life))}
    {item(t('الإيجار التعاقدي','Contract rent'),show(x.rent))}{item(t('فجوة الإيجار السنوية','Annual rent gap'),show(x.rentGap))}
   </div>
   {r.leaders.length>0&&<p data-replacement-best="">{t('أعلى قيمة إضافية ضمن القيود المدخلة','Highest incremental value under entered constraints')} · {r.leaders.map(k=>n[k]).join(' / ')} · <bdi>{show(r.best)}</bdi></p>}
   {r.options.map(o=><details key={o.code} data-path={o.code} className="border-t border-slate-600 py-2">
    <summary className="cursor-pointer">{n[o.code]} · {o.reason?why[o.reason]:<>{t('صافي القيمة الحالية','NPV')} <bdi>{show(o.npv)}</bdi></>}</summary>
    {o.reserveNeeded!=null&&<p>{t('احتياطي المصارف المطلوب','Distribution reserve needed')} <bdi>{show(o.reserveNeeded)}</bdi></p>}
    {o.ledger&&<>
     <div className="grid grid-cols-2 gap-2">
      {item(t('صافي القيمة الحالية','NPV'),show(o.npv))}{item(t('العائد الداخلي','IRR'),pct(o.irr))}
      {item(t('فرق صافي الدخل المستقر','Stabilized NOI change'),show(o.annualGain))}{item(t('الدخل المفقود','Foregone NOI'),show(o.lost))}
      {item(t('سقف التكلفة عند التعادل','Break-even cost'),show(o.costLimit))}{item(t('إيراد التعادل','Break-even rent'),show(o.requiredGross))}
      {item(t('إشغال التعادل بنفس نمط التأجير','Break-even occupancy at same ramp'),pct(o.requiredOccupancy))}
      {item(t('القيمة الحالية دون الأثر النهائي','NPV excluding terminal'),show(o.beforeTerminal))}
      {item(t('عجز رأس المال','Capital gap'),show(o.capitalGap))}{item(t('أول شهر عجز','First shortfall month'),show(o.shortMonth))}
      {item(t('احتياطي الضغط','Stress reserve'),show(o.risk.worstReserve))}{item(t('عجز التمويل تحت الضغط','Stress funding gap'),show(o.risk.worstCapitalGap))}
     </div>
     <p>{t('محاكاة ضغط افتراضية من ٢٥٦ سحبًا. نسبة النتائج السالبة','256 hypothetical stress draws. Negative share')} <bdi>{pct(o.risk.lossRate)}</bdi></p>
     <p>{t('المئينات ١٠ و٥٠ و٩٠','P10 / P50 / P90')} · <bdi> {[o.risk.p10,o.risk.median,o.risk.p90].map(show).join(' / ')}</bdi></p>
     <Sensitivity o={o} t={t} simulate={simulate} show={show}/>
     <div className="overflow-x-auto" tabIndex={0}><table className="whitespace-nowrap text-xs">
      <thead><tr>{[t('سنة','Year'),t('احتفاظ','Hold'),t('تشغيل','NOI'),t('إنفاق','Spend'),t('بيع','Sale'),t('فقد المحفظة','Displacement'),t('صيانة متجنبة','Avoided repair'),t('فرق نهائي','Residual'),t('الفرق النقدي','Net delta')].map(k=><th key={k} className="p-2">{k}</th>)}</tr></thead>
      <tbody>{o.ledger.map(y=><tr key={y.year}>{['year','hold','operating','cost','proceeds','displacement','avoidedRepairs','residual','flow'].map(k=><td key={k} className="p-2"><bdi>{show(y[k])}</bdi></td>)}</tr>)}</tbody>
     </table></div>
    </>}
   </details>)}
   <details><summary>{t('مسارات مراجعة الوكلاء محليًا','Local specialist review routes')} ({r.reviews.length})</summary>
    <p>{t('عدد المرشحين حسب المهمة. لم يُستدعَ مزود خارجي ولم تُعتمد النتائج.','Candidates by task. No provider called or results approved.')}</p>
    {r.reviews.map(v=>{const s=specialists.find(a=>a.id===v.id);return <p key={v.id}>{en?s.en:s.ar} · {v.candidates.length}</p>;})}
   </details>
  </>}
 </details>;
}
