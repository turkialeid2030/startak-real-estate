import ParcelEvidenceReview from './ParcelEvidenceReview.jsx';
import React,{useLayoutEffect,useMemo,useRef,useState} from 'react';
const ResearchCsvUpload=require('./ResearchCsvUpload');
const {FEATURES,importEarthResearchCsv,mergeEarthResearch,filterEarthResearch,
 earthResearchSummary}=require('../market/earth-national-research');
const {useLocale}=require('../i18n/LocaleContext.js');
const {researchSourceLabel,researchNumber}=require('../i18n/research-source-presentation');
const {MAX_CSV_BYTES}=require('../market/public-dataset-import');
const LABELS={REPORTED_SALE:'صفقة منشورة غير متحقق منها',
 REPORTED_RENT:'عقد إيجار منشور غير متحقق منه',
 ASKING_OFFER:'عرض معلن',VALUE_INDICATION:'قيمة استرشادية',
 PLANNING_CONTEXT:'معلومات مخطط',MARKET_AGGREGATE:'مؤشر مجمع',
 GEOGRAPHIC_CONTEXT:'معلومات مكانية',REGISTRY_CONTEXT:'بيانات سجل معروضة'};
export default function EarthNationalResearchPanel({onResearchChange,initialRecords,subjectKey,subject,publicRecords}){
 const {locale}=useLocale();const en=locale==='en';
 const L=value=>researchSourceLabel(value,locale);
 const fmt=value=>researchNumber(value,locale);
 const [records,setRecords]=useState(()=>initialRecords||[]);
 const readEpoch=useRef(0);
 const [featureId,setFeatureId]=useState('TRANSACTION_TABLE');
 const [observedOn,setObservedOn]=useState(()=>new Date().toISOString().slice(0,10));
 useLayoutEffect(()=>()=>{readEpoch.current++;},[subjectKey,records,featureId,observedOn]);
 const [city,setCity]=useState(''),[filterFeature,setFilterFeature]=useState('');
 const [location,setLocation]=useState({});
 const [blocked,block]=useState(false);
 const [revision,revise]=useState(0);
 useLayoutEffect(()=>{revise(n=>n+1);},[records,publicRecords,subject]);
 const [notice,setNotice]=useState('');
 const summary=useMemo(()=>earthResearchSummary(records),[records]);
 const filtered=useMemo(()=>filterEarthResearch(records,{city,featureId:filterFeature,...location}),[records,city,filterFeature,location]);
 const onImport=async file=>{
  if(!file)return;
  const token=++readEpoch.current;
  if(file.size>MAX_CSV_BYTES){setNotice({ar:'الملف يتجاوز الحد البحثي',en:'CSV exceeds the research size limit'});return;}
  try{

   const csv=await file.text();
   if(token!==readEpoch.current)return;
   const parsed=importEarthResearchCsv(csv,{featureId,observedOn});
   const merged=mergeEarthResearch(records,parsed.records);
   if(merged.conflicts.length){
    block(true);
    setNotice({ar:'تعارض في دفعة أرض. رُفضت الدفعة كاملة وبقيت البيانات السابقة. راجع الملف قبل إعادة الاستيراد.',
     en:'Conflicting Earth records. The batch was rejected and previous data retained. Review the file before importing again.'});
    return;
   }
   if(parsed.records.length)block(false);
   setRecords(merged.records);onResearchChange?.(merged.records);setCity('');setFilterFeature('');setLocation({});
   setNotice({ar:'أضيف '+merged.added+' سجلًا؛ مكرر '+merged.duplicates+'؛ متعارض '+merged.conflicts.length+'؛ مستبعد '+parsed.rejected.length+'. لا توجد صفقات أو صكوك مؤكدة من هذا الاستيراد.',
    en:'Added '+merged.added+'; duplicates '+merged.duplicates+'; conflicts '+merged.conflicts.length+'; excluded '+parsed.rejected.length+'. No independently confirmed transactions or titles.'});
  }catch{if(token!==readEpoch.current)return;setNotice({ar:'تعذر استيراد الملف؛ تحقق من أعمدة البيانات والتواريخ والقيم.',en:'CSV import failed; check data columns, dates, and values.'});}
 };
 return <section dir={en?'ltr':'rtl'} data-testid="earth-national-research"
  className="mt-5 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-sky-800 bg-slate-950 p-4 text-slate-100">
  <h3 className="font-bold text-base">{L("أرض — صفقات وخرائط ومخططات ومؤشرات جميع مدن المملكة")}</h3>
  <p className="mt-2 text-xs leading-6 text-slate-300">{L("الروابط العشرة المعتمدة للبحث الشخصي. بعض الصفحات خرائط تفاعلية لا تعرض سجلاتها للقراءة المباشرة هنا. بيانات العرض أو التصدير المستوردة تبقى غير محققة من المصدر الرسمي.")}</p>
  <p className="mt-2 text-xs text-slate-300">{en?'Only import records you have permission to use. Check the restrictions on collection and republication. ':'استورد فقط ما يحق لك استخدامه وراجع قيود الجمع وإعادة النشر. '}
   <a href="https://earthapp.com.sa/terms" target="_blank" rel="noopener noreferrer" className="underline text-sky-300">{en?'Earth terms':'شروط أرض'}</a>
  </p>
  <div data-testid="earth-links" className="mt-3 flex flex-wrap gap-2">
   {FEATURES.map(x=><a href={x.url} key={x.id} target="_blank" rel="noopener noreferrer"
    className="rounded border border-slate-600 px-3 py-2 text-xs text-sky-300">{L(x.label)}</a>)}
  </div>
  <p className="mt-3 text-xs text-slate-300 break-all">{en?'CSV fields, UTF-8 encoding: ':'حقول الملف الجدولي، بترميز '}<code translate="no">UTF-8: city,district,recordId,eventDate,amountSar,areaSqm,planNumber,parcelNumber,assetType</code>. {en?'Equivalent Arabic headers are supported. The selected source classification is retained per batch.':'الحقول العربية الموازية مدعومة. تُحفظ صفة المصدر المختارة لكل دفعة.'}</p>
  <div className="mt-3 flex flex-wrap items-end gap-3">
   <label className="text-xs">{L("قسم أرض")}<select value={featureId} onChange={e=>setFeatureId(e.target.value)}
     data-testid="earth-feature" className="mt-1 block max-w-[220px] rounded border border-slate-600 bg-slate-900 p-2">
     {FEATURES.map(x=><option key={x.id} value={x.id}>{L(x.label)}</option>)}
    </select>
   </label>
   <label className="text-xs">{L("تاريخ الاطلاع")}<input type="date" data-testid="earth-observed-on" value={observedOn}
     onChange={e=>setObservedOn(e.target.value)}
     className="mt-1 block rounded border border-slate-600 bg-slate-900 p-2"/>
   </label>
   <div className="rounded border border-slate-600 p-2 text-xs">
    <p className="mb-1 text-slate-200">{L("استيراد CSV بحثي")}</p>
    <ResearchCsvUpload testId="earth-import-csv" locale={locale} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';await onImport(file);}}/>
   </div>
   <label className="text-xs">{L("المدينة")}<select data-testid="earth-city-filter" value={city} onChange={e=>setCity(e.target.value)}
     className="mt-1 block rounded border border-slate-600 bg-slate-900 p-2">
     <option value="">{L("جميع المدن المستوردة")}</option>
     {summary.cities.map(x=><option data-user-content translate="no" key={x} value={x}>{x}</option>)}
    </select>
   </label>
   <label className="text-xs">{L("نوع المصدر")}<select value={filterFeature} data-testid="earth-feature-filter"
     onChange={e=>setFilterFeature(e.target.value)}
     className="mt-1 block max-w-[220px] rounded border border-slate-600 bg-slate-900 p-2">
     <option value="">{L("جميع أقسام أرض")}</option>
     {FEATURES.map(x=><option key={x.id} value={x.id}>{L(x.label)}</option>)}
    </select>
   </label>
  </div>
  <div className="mt-3 flex flex-wrap items-end gap-3">
   {[['district',en?'District':'الحي'],['planNumber',en?'Plan number':'رقم المخطط'],['parcelNumber',en?'Parcel number':'رقم القطعة']].map(([key,label])=>
    <label className="text-xs" key={key}>{label}
     <input data-testid={'earth-filter-'+key} value={location[key]||''} maxLength={130} autoComplete="off"
      onChange={e=>setLocation({...location,[key]:e.target.value})}
      className="mt-1 block w-40 rounded border border-slate-600 bg-slate-900 p-2"/>
    </label>)}
   <button type="button" className="rounded border border-slate-600 p-2 text-xs" data-testid="earth-reset"
    onClick={()=>{setCity('');setFilterFeature('');setLocation({});}}>{en?'Clear filters':'مسح عوامل التصفية'}</button>
  </div>
  <p data-testid="earth-summary" className="mt-3 text-xs text-slate-300">
    {en?'Source features: ':'أقسام المصدر: '}{summary.features} | {en?'Imported research rows: ':'سجلات بحثية مستوردة: '}{summary.rows} | {en?'Sample cities: ':'مدن بالعينة: '}{summary.cities.length} | {en?'Independently verified executed sales: 0':'صفقات منفذة مؤكدة: 0'}
  </p>
  <div className="mt-3 w-full max-w-full min-w-0 overflow-x-auto">
   <table className="min-w-[700px] w-full text-xs" style={{textAlign:en?'left':'right'}}>
    <thead className="border-b border-slate-700 text-slate-300"><tr>
      <th className="p-2">{L("المدينة")}</th><th className="p-2">{L("الحي")}</th><th className="p-2">{en?'Plan':'المخطط'}</th><th className="p-2">{en?'Parcel':'القطعة'}</th><th className="p-2">{L("النوع")}</th>
      <th className="p-2">{L("المرجع")}</th><th className="p-2">{L("التاريخ المنشور")}</th>
      <th className="p-2">{L("المبلغ (ر.س)")}</th><th className="p-2">{L("رابط المصدر")}</th>
    </tr></thead>
    <tbody>{filtered.slice(0,75).map((r,i)=><tr className="border-b border-slate-800"
      key={r.sourceFeatureId+'|'+r.observedOn+'|'+r.recordId+'|'+i}>
      <td data-user-content translate="no" className="p-2">{r.city}</td><td data-user-content translate="no" className="p-2">{r.district}</td>
      <td className="p-2"><bdi>{r.planNumber||'—'}</bdi></td><td className="p-2"><bdi>{r.parcelNumber||'—'}</bdi></td>
      <td className="p-2">{L(LABELS[r.evidenceKind])}</td><td className="p-2">{r.recordId||'—'}</td>
      <td className="p-2">{r.eventDate||'—'}</td><td className="p-2">{fmt(r.amountSar)}</td>
      <td className="p-2"><a href={r.sourceUrl} target="_blank" rel="noopener noreferrer"
       className="text-sky-300 underline">{L("المصدر")}</a></td>
    </tr>)}</tbody>
   </table>
  </div>
  <p className="mt-2 text-xs text-slate-400">
    {en?'Showing ':'المعروض '}{Math.min(filtered.length,75)} {en?'of ':'من '}{filtered.length}. {en?'Earth publications alone do not verify title or qualify a sale price for the valuation model.':'بيانات أرض المنشورة لا تثبت بذاتها صلاحية الصك أو اعتماد سعر صفقة في نموذج التقييم.'}
  </p>
  {subject&&!blocked&&<ParcelEvidenceReview key={revision} subject={subject} earth={records} publicRecords={publicRecords||[]} en={en}/>}
  {notice&&<p data-testid="earth-import-status"  role="status" className="mt-2 text-xs text-sky-200">{en?notice.en:notice.ar}</p>}
 </section>;
}