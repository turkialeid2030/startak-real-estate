import React,{useState} from 'react';
const {spatialLandReview}=require('../market/spatial-land-review');

const messages={
 SUBJECT:['أكمل بيانات الأرض الفضاء ومصدرها قبل تاريخ القيمة','Complete vacant subject data and source before valuation'],
 FIELDS:['خصائص أو توثيق ناقص','Missing attributes or evidence'],
 SELF:['القطعة نفسها أو موقع مطابق','Same parcel or point'],
 REPEAT:['تكرار المرجع أو القطعة أو الموقع','Repeated reference, parcel or point'],
 SALE:['يلزم بيع مستقل لأرض فضاء','Independent vacant land sale required'],
 DATE:['تاريخ البيع أو توفر الدليل غير صالح','Ineligible sale or evidence date'],
 TYPE:['اختلاف المخطط أو الاستعمال أو الواجهات','Plan, zoning or frontage mismatch'],
 FIT:['خارج حدود المسافة أو العمر أو الأبعاد','Outside distance, age or dimension limits'],
 BASIS:['راجع معاملات التسوية ومرجعها المشترك','Check adjustment factors and common basis'],
 SAMPLE:['أقل من خمس مقارنات مؤهلة','Fewer than five eligible sales'],
 COMPRESSION:['تباعد الأسعار الخام يتطلب تدقيق التسويات','Raw price dispersion requires adjustment review'],
 SPREAD:['تشتت مرتفع بعد التسوية','High adjusted dispersion'],
 ERROR:['تعذر التحقق من المدخلات','Could not validate input']
};
export default function ParcelComparison({subject,sales,date,en}){
 const [details,write]=useState({});
 const [result,set]=useState(null);
 const t=(ar,english)=>en?english:ar;
 const fmt=n=>new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(n);
 function profile(i,title){
  const fields=[['zoning','رمز الاستعمال التنظيمي','Zoning code'],['frontage','طول الواجهة بالمتر','Frontage in metres'],
   ['streetWidth','عرض الشارع بالمتر','Street width in metres'],['sides','عدد الواجهات','Frontage count'],
   ['depth','العمق بالمتر','Depth in metres'],['plan','رقم المخطط','Plan number'],['parcel','رقم القطعة','Parcel number'],
   ['known','تاريخ توفر الأدلة','Evidence available on'],['evidence','رمز الدليل المحلي','Local evidence alias'],
   ['basis','مرجع التسويات المشترك','Common adjustment reference'],
   ['corner','الموقع','Position',[['CORNER','زاوية','Corner'],['OTHER','غير زاوية','Non-corner']]],
   ['condition','حالة الأرض','Land condition',[['VACANT','فضاء','Vacant'],['BUILT','مبنية','Built'],['DEVELOPED','مطورة','Developed']]]];
  if(i!=='subject')fields.push(['saleKind','طبيعة البيع','Sale nature',[['INDEPENDENT','بين أطراف مستقلة','Arm’s length'],['OTHER','أخرى','Other']]],
   ['timeFactor','معامل الزمن','Time factor'],['spaceFactor','معامل الموقع','Location factor']);
  return <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2 my-3" key={i}><legend>{title}</legend>
   {fields.map(([key,ar,english,options])=>{
    const props={'data-attribute':key,className:'block w-full min-w-0 rounded bg-slate-800 p-2',
     value:details[i]?.[key]||'',onChange:e=>{
      set(null);write({...details,[i]:{...details[i],[key]:e.target.value}});
     }};
    return <label key={key} className="min-w-0">{t(ar,english)}
     {options?<select {...props}><option value="">—</option>{options.map(([v,a,b])=>
      <option key={v} value={v}>{t(a,b)}</option>)}</select>:
      <input {...props} type={key==='known'?'date':'text'} autoComplete="off" maxLength={80}/>}
    </label>;
   })}
  </fieldset>;
 }
 function run(){
  const extra={review:true,subject:details.subject||{},sales:sales.map((_,i)=>details[i]||{})};
  try{set(spatialLandReview({subject,sales,date,details:extra}).parcel.review);}
  catch{set({hold:'ERROR',matched:0,rows:[]});}
 }
 return <section data-testid="parcel-comparison" className="my-3 rounded-xl border border-teal-700 p-3">
 <details><summary>{t('مقارنة تجريبية بخصائص القطعة','Experimental parcel comparison')}</summary>
 <p>{t('للأرض الفضاء فقط. استخدم أدلة مصرحًا بها قبل تاريخ القيمة ورموزًا محلية دون بيانات شخصية. الحقول مؤقتة لأول ١٥ سجلًا. لا يتحقق النظام من المستندات.',
 'Vacant land only. Use authorized evidence available before valuation and local aliases without personal data. Temporary fields for the first 15 records. Documents are not authenticated.')}</p>
 <p>{t('نضرب سعر المتر في معاملي الزمن والموقع ومساحة الأصل. أدخل ١ فقط إذا أثبت المرجع عدم الحاجة لتسوية. نعرض أصغر وأكبر ناتج لخمس مقارنات فأكثر في المخطط نفسه خلال ١٨٠ يومًا و٣ كم. يشترط أن تكون نسب المساحة والأبعاد وعرض الشارع بين ٨٠٪ و١٢٥٪ وألا يتجاوز الأعلى مرة ونصف الأدنى.',
 'Unit price × time factor × location factor × subject area. Use 1 only for documented parity. Min–max for at least five sales within the same plan, 180 days and 3 km. Area, dimensions and street width ratios must be 80–125%, maximum at most 1.5 times minimum.')}</p>
 {profile('subject',t('الأرض محل الدراسة','Subject land'))}
 {sales.slice(0,15).map((r,i)=>r?.assetType==='LAND'&&r.status==='EXECUTED'?profile(i,t('مقارنة ','Comparable ')+(i+1)):null)}
 <button className="rounded bg-teal-800 p-2" type="button" onClick={run}>{t('فحص خصائص القطع','Check parcel attributes')}</button>
 {result&&<div role="status">
 <p>{t('المؤهلة','Eligible')} {result.matched} · {result.hold?t('امتناع عن التقدير','Withheld')+' · '+t(...messages[result.hold]):
 t('نطاق بحثي بالريال دون اعتماد','Unverified research range in SAR')+' '+fmt(result.range.low)+' – '+fmt(result.range.high)}</p>
 {result.rawRatio!=null&&<p>{t('نسبة الأعلى للأدنى قبل التسوية وبعدها','Max/min before and after adjustment')} · {fmt(result.rawRatio)} / {fmt(result.adjustedRatio)}</p>}
 {result.rows.filter(r=>r.index<15).map(r=><p key={r.index}>{r.index+1} · {r.reason?t(...messages[r.reason]):fmt(r.adjusted)+' '+t('ريال','SAR')}</p>)}
 </div>}
 </details></section>;
}
