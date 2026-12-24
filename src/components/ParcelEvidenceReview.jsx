import React,{useLayoutEffect,useRef,useState} from 'react';
const {parcelEvidence}=require('../market/parcel-evidence');
const {parseQuarter,MAX_DOWNLOAD_BYTES}=require('../market/saudi-open-data-research');
const messages={
 SCOPE:['حدد تاريخ قيمة صالحًا','Set a valid valuation date'],
 SUBJECT:['أكمل المدينة والحي ومساحة الأرض','Provide city, district and land area'],
 DOCUMENT:['أكمل بيانات المستندين حتى يوم التقييم. يلزم رقم في كل من معرف المخطط والقطعة','Complete both documents by the valuation date. Plan and parcel identifiers each need a digit'],
 REFERENCE:['يلزم مرجعان مختلفان','Use distinct references'],
 LOCATION:['اختلاف المنطقة أو المدينة أو الحي','Region, city or district differs'],
 AREA:['مساحة المستند لا تطابق الأرض','Document area differs from subject land'],
 PLAN:['اختلاف المخطط','Plan mismatch'],PARCEL:['اختلاف القطعة','Parcel mismatch'],
 POINT:['أدخل إحداثيات رقمية مباشرة للأصل والرفع','Enter explicit coordinates for subject and survey'],
 OFFSET:['موقع الأصل يختلف عن نقطة الرفع','Subject and survey points differ'],
 SALE_AREA:['مساحة الصفقة تحتاج إلى مطابقة','Sale area requires reconciliation'],
 CONFLICT:['مرجع متعارض أو قيم مختلفة في يوم واحد','Conflicting reference or different values on one date'],
 NO_EVENT:['لا توجد صفقة مكتملة الحقول مطابقة','No matching sale with complete fields']
};
export default function ParcelEvidenceReview({subject,earth,publicRecords,en}){
 const t=(ar,eng)=>en?eng:ar;
 const [data,write]=useState({deed:{},survey:{}});
 const [file,choose]=useState(null),[notice,setNotice]=useState('');
 const [result,set]=useState(null),epoch=useRef(0);
 useLayoutEffect(()=>()=>{epoch.current++;},[]);
 function reset(){epoch.current++;set(null);setNotice('');}
 function fields(key,title){
  const entries=[['ref','رمز محلي للمستند','Local document alias'],['date','تاريخ المستند','Document date'],
   ['region','المنطقة','Region'],['city','المدينة','City'],['district','الحي','District'],
   ['plan','رقم المخطط','Plan number'],['parcel','رقم القطعة','Parcel number'],['area','مساحة الأرض م²','Land area m²']];
  if(key==='survey')entries.push(['point','إحداثيات الرفع','Survey coordinates']);
  return <fieldset className="min-w-0 grid gap-2 sm:grid-cols-2" key={key}>
   <legend className="my-2 font-semibold">{title}</legend>
   {entries.map(([id,a,b])=><label key={id} className="min-w-0">{title} · {t(a,b)}
    <input type={id==='date'?'date':'text'} autoComplete="off" maxLength={130}
     data-parcel-field={key+'-'+id} className="block w-full rounded bg-slate-800 p-2"
     value={data[key][id]||''} onChange={e=>{reset();write({...data,[key]:{...data[key],[id]:e.target.value}});}}/>
   </label>)}
  </fieldset>;
 }
 async function compare(){
  reset();const token=epoch.current;
  try{
   let sales=publicRecords;
   if(file){
    const match=/^(?:MOJ-Sales-)?(\d{4}-Q[1-4])\.csv$/i.exec(file.name);
    if(!match||file.size>MAX_DOWNLOAD_BYTES)throw Error('FILE');
    setNotice(t('قراءة محلية…','Reading locally…'));
    const csv=await file.text();
    if(token!==epoch.current)return;
    const rows=parseQuarter(csv,{quarter:match[1].toUpperCase(),asOf:new Date(subject.valuationDate+'T00:00:00Z')});
    if(!rows.records.length)throw Error('EMPTY');
    sales=[...sales,...rows.records];
    setNotice(t('سجلات الملف المقروءة / المستبعدة','File rows read / excluded')+' '+rows.records.length+' / '+rows.excludedInvalid);
   }
   set(parcelEvidence({...data,date:subject.valuationDate,subject,earth,sales}));
  }catch{if(token===epoch.current)setNotice(t('تعذرت المطابقة. راجع البيانات واسم الملف وتاريخه.','Review the fields, file name and date.'));}
 }
 return <details className="mt-3 rounded border border-teal-700 p-3" data-testid="parcel-evidence">
 <summary>{t('مطابقة الصك والرفع مع صفقات القطعة','Compare deed and survey with parcel sales')}</summary>
 <p>{t('انقل الحقول من مستندين مصرح بهما. استخدم رموزًا محلية دون بيانات شخصية. المدخلات مؤقتة ولا تدخل في التصدير. المطابقة لا تثبت الملكية أو صحة الوثائق ولا تعطي سعرًا.',
 'Transcribe two authorized documents. Use local aliases without personal data. Inputs are temporary and excluded from export. Matching does not authenticate documents, verify ownership or price the parcel.')}</p>
 {fields('deed',t('الصك','Deed'))}{fields('survey',t('الرفع المساحي','Survey'))}
 <p>{t('تُفحص صفقات أرض المحملة وملفات السوق المفتوحة في هذه الدراسة فقط. يمكنك إضافة ملف صفقات ربع سنوي محلي مصرح به بصيغة القيم المفصولة بفواصل. اكتب السنة ثم شرطة ثم حرف كيو الإنجليزي ورقم الربع قبل امتداد الملف. لا ترفع مستندات الملكية.',
 'Checks loaded Earth sales and open market records in this study. Optionally add one authorized local quarterly sales CSV such as 2023-Q1.csv. Do not select title documents.')}</p>
 <label>{t('ملف الصفقات الاختياري','Optional sales file')}
 <input type="file" accept=".csv" className="block max-w-full" onChange={e=>{reset();choose(e.target.files[0]||null);}}/></label>
 <button type="button" className="my-2 rounded bg-teal-800 p-2" onClick={compare}>{t('فحص الاتساق','Check consistency')}</button>
 <div role="status">{notice}
 {result&&<>
 <p>{result.status==='HOLD'?t('المطابقة معلقة','Match on hold'):t('اتساق مبدئي دون توثيق مستقل','Consistent, not independently verified')}</p>
 {result.issues.map(code=><p key={code}>{t(...messages[code])}</p>)}
 {result.distanceMetres!==null&&<p>{t('فرق الموقع التقريبي بالمتر','Approximate point separation in metres')} · {result.distanceMetres}</p>}
 <p>{t('سجلات النطاق','In scope')} {result.scopeRows} · {t('ناقصة','Incomplete')} {result.incomplete} · {t('قطعة مختلفة','Other parcel')} {result.different} · {t('تكرار محتمل','Possible repeats')} {result.duplicates} · {t('تعارضات','Conflicts')} {result.conflicts} · {t('أيام بيع متسقة','Consistent sale dates')} {result.events}</p>
 </>}
 </div>
 </details>;
}
