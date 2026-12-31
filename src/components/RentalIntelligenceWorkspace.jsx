import React,{useState,useRef,useEffect,useMemo} from 'react';
import {Quality} from './IndicatorQuality';
const {medianReview}=require('../reporting/rental-median-review');
const {commercialGap,commercialReview,incomeImpact}=require('../reporting/commercial-rent-gap');
const {qualityIndex}=require('../reporting/indicator-quality');
import RentalComplianceScreen from './RentalComplianceScreen.jsx';
import {useAppraisalReviewSession} from './AppraisalReviewSessionContext.jsx';
const {evaluatePersonalReportExport,assertPersonalReportExportAllowed}=require('../market/appraisal-report-export-gate');
const {KINDS,ADJUSTMENTS}=require('../reporting/saudi-rental-intelligence');
const {buildRentalWorkspaceInput,parseLocalRentalJson}=require('../reporting/rental-workspace-input');
const {SOURCES,reviewRentIndicator}=require('../reporting/saudi-rent-indicator-snapshot');
const {emptyHistory,appendIndicator,importHistory,reviewHistory,MAX_BYTES}=require('../reporting/saudi-rent-indicator-history');
const {COLUMNS,prepareIndicatorImport}=require('../reporting/saudi-rent-offline-import');
const {readRentSnapshot,selectPublicRents}=require('../reporting/public-rent-reference');
const {buildRentalTrend}=require('../reporting/public-rent-trend');
const officialMarketContext=require('../reporting/official-market-context-q2-2026.json');
const {forecastAggregate}=require('../reporting/public-rent-aggregate-backtest');
const {buildDistrictRentMatrix}=require('../reporting/public-rent-district-matrix');
const {joinDistrictGeometry,svgDistrictPaths}=require('../reporting/public-rent-geography');
const {dispatchLocalHtmlDownload}=require('../reporting/local-html-download');
const {renderExternalReview,issueLabel}=require('../reporting/reporting-studio');
const kindNames={APARTMENT:'شقة',VILLA:'فيلا',RESIDENTIAL_BUILDING:'عمارة سكنية',RESIDENTIAL_COMPOUND:'مجمع سكني',OFFICE:'مكتب',RETAIL_SHOP:'محل تجاري',SHOWROOM:'معرض',MALL_UNIT:'وحدة مول',MALL_WHOLE:'مول كامل',WAREHOUSE:'مستودع',LOGISTICS:'مجمع لوجستي',FACTORY:'مصنع',LAND:'أرض',HOTEL_PROPERTY:'عقار فندقي',FUEL_STATION_PROPERTY:'عقار محطة وقود',SCHOOL_PROPERTY:'عقار مدرسة',HEALTHCARE_PROPERTY:'عقار صحي',DATA_CENTER_PROPERTY:'عقار مركز بيانات',PARKING_PROPERTY:'مواقف',OTHER_PROPERTY:'عقار آخر'};
const sourceNames={REGA:['الهيئة العامة للعقار','REGA'],KITE_REGISTERED:['كايت — الإيجارات المسجلة','Kite — registered rents'],KITE_COMMERCIAL:['كايت — الإيجارات التجارية المعروضة','Kite — commercial asking rents']};
const metricNames={MEAN_ANNUAL_SAR_PER_UNIT:['متوسط الإيجار السنوي للوحدة','Mean annual rent per unit'],MEAN_ANNUAL_SAR_PER_SQM:['متوسط الإيجار السنوي للمتر','Mean annual rent per sqm'],MEDIAN_ANNUAL_SAR_PER_SQM:['وسيط الإيجار السنوي للمتر','Median annual rent per sqm']};
const flagNames={SCOPE_MISMATCH:['اختلاف النطاق','Scope mismatch'],FUTURE_EVIDENCE:['دليل لاحق لتاريخ التقدير','Future evidence'],STALE_PERIOD_REVIEW:['فترة قديمة تتطلب مراجعة','Stale period'],NOT_REGISTERED_AGGREGATE:['ليس مؤشر عقود مسجلة','Not registered aggregate'],SMALL_SAMPLE_REVIEW:['عينة صغيرة تتطلب مراجعة','Small sample'],VAT_UNKNOWN:['حالة الضريبة غير معلومة','Unknown VAT basis']};
const vatNames={INCLUDED:['شامل الضريبة','VAT included'],EXCLUDED:['غير شامل الضريبة','VAT excluded'],UNKNOWN:['حالة الضريبة غير معلومة','Unknown VAT basis']};
const adjustmentNames={TIME:'الزمن',LOCATION:'الموقع',SIZE:'المساحة',CONDITION:'الحالة',QUALITY:'الجودة',FRONTAGE:'الواجهة',ACCESS:'الوصول',PARKING:'المواقف',LEASE_TERMS:'شروط التأجير',SERVICES:'الخدمات',TECHNICAL_SPECIFICATION:'المواصفات الفنية',USE_RIGHTS:'حقوق الاستخدام'};
const segment=()=>({id:'',kind:'',subtype:'',areaBasis:'',areaPerUnitSqm:'',unitCount:'',occupancy:'',collection:'',contractAnnualExVatSar:'',contractRef:''});
const comparable=()=>({sourceUrl:'',sourceRecordId:'',contractRef:'',status:'UNKNOWN',kind:'',subtype:'',city:'',district:'',lat:'',lng:'',areaBasis:'',areaSqm:'',date:'',observedDate:'',rentAmountSar:'',periodMonths:'',vatBasis:'UNKNOWN',declaredVatRate:'',vatRef:'',rentOnly:false,usageRightsDeclared:false,adjustments:[]});
const blank=()=>({propertyRef:'',valuationDate:'',city:'',district:'',lat:'',lng:'',segmentsNonOverlapping:false,segments:[segment()],comparables:[]});
const className='block w-full min-w-0 rounded border border-slate-400 bg-white text-slate-900 p-2 text-sm';
const button='rounded border border-slate-400 bg-slate-100 text-slate-900 px-3 py-2 text-sm disabled:opacity-50';
function Field({label,value,onChange,options,type='text',id}){
 return <label className="block min-w-0 text-xs">{label}{options?<select className={className} data-testid={id} value={value} onChange={e=>onChange(e.target.value)}>{options.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select>:<input className={className} type={type} data-testid={id} value={value} onChange={e=>onChange(e.target.value)} maxLength={500}/>}</label>;
}
function Check({label,value,onChange,id}){return <label className="flex gap-2 items-start text-xs"><input type="checkbox" data-testid={id} checked={value} onChange={e=>onChange(e.target.checked)}/>{label}</label>;}
export default function RentalIntelligenceWorkspace({locale='ar-SA',onDistrictMonths=null}){
 const ar=locale!=='en',t=(a,b)=>ar?a:b,[state,setState]=useState(blank),[prepared,setPrepared]=useState(null),[error,setError]=useState(false),[indicatorRaw,setIndicatorRaw]=useState(''),[indicator,setIndicator]=useState(null),[indicatorError,setIndicatorError]=useState(false),[segmentIndex,setSegmentIndex]=useState('0');
 const [history,setHistory]=useState(emptyHistory),[historyRaw,setHistoryRaw]=useState(''),[historyView,setHistoryView]=useState(null),[historyError,setHistoryError]=useState(false);
 const [offlineRaw,setOfflineRaw]=useState(''),[offlineDelimiter,setOfflineDelimiter]=useState(','),[offlineAuthorized,setOfflineAuthorized]=useState(false),[offlinePreview,setOfflinePreview]=useState(null),[offlineError,setOfflineError]=useState(false);
 const offlineReadSequence=useRef(0);
 const [comparisonText,setComparisonText]=useState('');
 const comparison=useMemo(()=>{
  if(!comparisonText.trim())return null;
  try{return commercialReview(comparisonText);}catch{return false;}
 },[comparisonText]);
 const [publicRows,setPublicRows]=useState(null),[publicError,setPublicError]=useState(false);
 const [publicManifest,setPublicManifest]=useState(null),[publicPeriod,setPublicPeriod]=useState('');
 const publicRoot=import.meta.env.BASE_URL+'market-data/';
 useEffect(()=>{const controller=new AbortController();
 fetch(publicRoot+'rental-manifest.json',{signal:controller.signal,credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('PUBLIC_MANIFEST');return r.json();}).then(m=>{if(m.version!==1||!Array.isArray(m.files)||!m.files.length||m.files.length>260||m.errors?.length)throw Error('PUBLIC_MANIFEST');const ids=new Set();for(const f of m.files){const id=f.region.toLowerCase()+':'+f.year+':'+f.quarter;if(ids.has(id)||!Number.isSafeInteger(f.rows)||f.rows<1||!Number.isInteger(f.year)||f.year<2000||f.year>2099||![1,2,3,4].includes(f.quarter)||!/^[A-Za-z0-9-]+\.csv$/.test(f.filename))throw Error('PUBLIC_FILE');ids.add(id);}if(!controller.signal.aborted){setPublicManifest(m);setPublicPeriod(m.files.map(f=>f.year+'-Q'+f.quarter).sort().at(-1));}}).catch(()=>{if(!controller.signal.aborted)setPublicError(true);});return ()=>controller.abort();},[publicRoot]);
 useEffect(()=>{if(!publicManifest||!publicPeriod)return;const controller=new AbortController();setPublicRows(null);setPublicError(false);
 const files=publicManifest.files.filter(f=>f.year+'-Q'+f.quarter===publicPeriod);
 Promise.all(files.map(async f=>{const response=await fetch(publicRoot+f.filename,{signal:controller.signal,credentials:'same-origin'});if(!response.ok)throw Error('PUBLIC_DATA');const rows=await readRentSnapshot(await response.arrayBuffer(),f);return rows.map(r=>({...r,sourceFilename:f.filename,sourcePath:f.sourcePath}));})).then(batches=>{if(!controller.signal.aborted)setPublicRows(batches.flat());}).catch(()=>{if(!controller.signal.aborted)setPublicError(true);});return ()=>controller.abort();},[publicRoot,publicManifest,publicPeriod]);
 const quality=useMemo(()=>publicRows&&qualityIndex(publicRows),[publicRows]);
 const publicMatches=useMemo(()=>selectPublicRents(publicRows||[],state.city,state.district),[publicRows,state.city,state.district]);
 useEffect(()=>{
  if(!onDistrictMonths)return;
  const items=comparison?publicMatches.filter(r=>r.year+'-Q'+r.quarter===publicPeriod)
   .map(r=>comparison(r)?.monthly).filter(Boolean):[];
  onDistrictMonths(items.length?{city:state.city.trim(),district:state.district.trim(),period:publicPeriod,
   total:items.length,matched:items.filter(x=>x.status==='MATCH').length,lower:items.filter(x=>x.lastLowest).length}:null);
  return ()=>onDistrictMonths(null);
 },[onDistrictMonths,comparison,publicMatches,publicPeriod,state.city,state.district]);
 const [trendScope,setTrendScope]=useState(null),[trendResult,setTrendResult]=useState(null),[trendError,setTrendError]=useState(false),[aggregateForecast,setAggregateForecast]=useState(null);
 const trendActive=!!publicRows&&trendScope&&trendScope.period===publicPeriod&&trendScope.inputCity===state.city&&trendScope.inputDistrict===state.district;
 useEffect(()=>{if(!trendActive||!publicManifest)return;const controller=new AbortController();
 setTrendResult(null);setTrendError(false);setAggregateForecast(null);
 const files=publicManifest.files.filter(f=>f.region.toLowerCase()===trendScope.regionId&&f.year+'-Q'+f.quarter<=publicPeriod);
 Promise.all(files.map(async f=>{const r=await fetch(publicRoot+f.filename,{signal:controller.signal,credentials:'same-origin'});if(!r.ok)throw Error('TREND_FILE');const rows=await readRentSnapshot(await r.arrayBuffer(),f);return rows;})).then(batches=>{if(!controller.signal.aborted){const data=batches.flat(),series=buildRentalTrend(data,trendScope);setTrendResult(series);const last=series.at(-1);if(last&&last.period===publicPeriod){const [y,q]=last.period.split('-Q').map(Number);const year=q===4?y+1:y,quarter=q===4?1:q+1;setAggregateForecast(forecastAggregate(data,trendScope,{year,quarter,metric:'reportedRentPerSqmSar'}));}}}).catch(()=>{if(!controller.signal.aborted)setTrendError(true);});return ()=>controller.abort();},[publicRoot,publicManifest,trendScope,trendActive,publicPeriod]);
 const districtMatrix=useMemo(()=>{if(!trendActive||!publicRows||!publicPeriod||!['region','city','kind','classification'].every(k=>typeof trendScope[k]==='string'&&trendScope[k].trim()))return null;const [year,q]=publicPeriod.split('-Q');return buildDistrictRentMatrix(publicRows,{region:trendScope.region,city:trendScope.city,kind:trendScope.kind,classification:trendScope.classification,year:Number(year),quarter:Number(q)});},[trendActive,publicRows,publicPeriod,trendScope]);
 const [geoBundle,setGeoBundle]=useState(null),[geoUnavailable,setGeoUnavailable]=useState(false);
 const geoRiyadh=!!districtMatrix&&districtMatrix.scope.region==='الرياض'&&districtMatrix.scope.city==='الرياض';
 useEffect(()=>{if(!geoRiyadh)return;const controller=new AbortController();setGeoBundle(null);setGeoUnavailable(false);
 (async()=>{const r=await fetch(publicRoot+'geography/riyadh-approved-manifest.json',{signal:controller.signal,credentials:'same-origin'});if(!r.ok)throw Error('GEO_APPROVAL');const m=await r.json();if(m.version!==1||m.status!=='APPROVED'||m.sourceRightsVerified!==true||typeof m.approvalRef!=='string'||!m.approvalRef.trim()||typeof m.attribution!=='string'||!m.attribution.trim()||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('GEO_APPROVAL');
 const file=await fetch(publicRoot+'geography/riyadh-districts.geojson',{signal:controller.signal,credentials:'same-origin'});if(!file.ok)throw Error('GEO_FILE');const bytes=await file.arrayBuffer();if(bytes.byteLength>4*1024*1024)throw Error('GEO_SIZE');const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');if(digest!==m.sha256)throw Error('GEO_DIGEST');const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!controller.signal.aborted)setGeoBundle({doc,attribution:m.attribution});})().catch(()=>{if(!controller.signal.aborted)setGeoUnavailable(true);});return ()=>controller.abort();},[publicRoot,geoRiyadh]);
 const geoView=useMemo(()=>{if(!geoRiyadh||!geoBundle||!districtMatrix)return null;try{const joined=joinDistrictGeometry(geoBundle.doc,districtMatrix);return {...joined,paths:svgDistrictPaths(joined.items),attribution:geoBundle.attribution};}catch{return null;}},[geoRiyadh,geoBundle,districtMatrix]);
 const chooseTrend=r=>{const f=publicManifest.files.find(x=>x.filename===r.sourceFilename);if(!f)return;setTrendResult(null);setTrendError(false);setTrendScope({period:publicPeriod,region:r.region,city:r.city,district:r.district,kind:r.kind,classification:r.classification,regionId:f.region.toLowerCase(),inputCity:state.city,inputDistrict:state.district});};
 const {subject,link}=useAppraisalReviewSession(),gate=evaluatePersonalReportExport({subject,link});
 const localized=(dict,k)=>dict[k]?.[ar?0:1]||t('تصنيف غير معروف','Unknown classification');
 const clear=()=>{setPrepared(null);setError(false);setIndicator(null);setIndicatorError(false);setHistoryView(null);setHistoryError(false);};
 const change=(fn)=>{clear();setState(fn);};
 const top=(k,v)=>{if(k==="city"||k==="district")setTrendScope(null);change(s=>({...s,[k]:v}));};
 const row=(key,i,k,v)=>change(s=>({...s,[key]:s[key].map((a,j)=>i===j?{...a,[k]:v}:a)}));
 const add=(key,newRow)=>change(s=>({...s,[key]:[...s[key],newRow]}));
 const remove=(key,i)=>{change(s=>({...s,[key]:s[key].filter((_,j)=>j!==i)}));setSegmentIndex('0');};
 const choose=[[ '',t('حدد','Select')],...KINDS.map(k=>[k,ar?kindNames[k]:k.replaceAll('_',' ')])];
 const bases=[['',t('حدد أساس المساحة','Select area basis')],['NLA',t('صافي المساحة التأجيرية','Net lettable area')],['LAND_AREA',t('مساحة الأرض','Land area')],['WHOLE_LEASE_AREA',t('مساحة التأجير الكلي المصرح بها','Declared whole lease area')]];
 const f=(obj,k,a,b,changeField,id,options,type)=><Field key={k} label={t(a,b)} value={obj[k]} onChange={v=>changeField(k,v)} id={id} options={options} type={type}/>;
 const amount=v=>v===null||v===undefined?'—':Number(v).toLocaleString(ar?'ar-SA':'en-US',{maximumFractionDigits:2});
 const calculate=()=>{setPrepared(null);setError(false);try{const input=buildRentalWorkspaceInput(state),out=renderExternalReview(input,{locale});setPrepared({input,hash:out.report.reviewHashSha256,report:out.report});}catch{setError(true);}};
 const exportReport=()=>{try{assertPersonalReportExportAllowed({subject,link});if(!prepared)throw Error('REQUIRED');const input=buildRentalWorkspaceInput(state),out=renderExternalReview(input,{locale});if(out.report.reviewHashSha256!==prepared.hash)throw Error('STALE');dispatchLocalHtmlDownload(out.html,'startak-rental-research.html');}catch{setError(true);}};
 const reviewIndicator=()=>{setIndicator(null);setIndicatorError(false);try{const s=state.segments[Number(segmentIndex)];if(!s)throw Error('SEGMENT');setIndicator(reviewRentIndicator(parseLocalRentalJson(indicatorRaw),{city:state.city,district:state.district,kind:s.kind,subtype:s.subtype,areaBasis:s.areaBasis,asOf:state.valuationDate}));}catch{setIndicatorError(true);}};
 const invalidateImport=()=>{setOfflinePreview(null);setOfflineError(false);};
 const readOffline=async e=>{const request=++offlineReadSequence.current,file=e.target.files?.[0];e.target.value='';setOfflineRaw('');invalidateImport();try{if(!file||file.size>MAX_BYTES)throw Error('SIZE');const raw=await file.text();if(request===offlineReadSequence.current){setOfflineRaw(raw);invalidateImport();}}catch{if(request===offlineReadSequence.current)setOfflineError(true);}};
 const previewOffline=()=>{invalidateImport();try{setOfflinePreview({...prepareIndicatorImport(offlineRaw,offlineDelimiter,history,offlineAuthorized),baseHash:history.archiveHashSha256});}catch{setOfflineError(true);}};
 const commitOffline=()=>{try{if(!offlinePreview||!offlineAuthorized||offlinePreview.baseHash!==history.archiveHashSha256)throw Error('STALE');setHistory(offlinePreview.archive);setHistoryView(null);setHistoryRaw('');setOfflineRaw('');setOfflineAuthorized(false);invalidateImport();}catch{setOfflineError(true);}};
 const archiveContext=()=>{const s=state.segments[Number(segmentIndex)];if(!s)throw Error('SEGMENT');return {city:state.city,district:state.district,kind:s.kind,subtype:s.subtype,areaBasis:s.areaBasis,asOf:state.valuationDate};};
 const historyAction=fn=>{setHistoryError(false);setHistoryView(null);try{fn();}catch{setHistoryError(true);}};
 const sampleIndicator={version:'SAUDI_RENT_INDICATOR_SNAPSHOT_V1',sourceId:'REGA',sourceUrl:SOURCES.REGA.url,sourceRef:'SYNTH-REFERENCE',attribution:'SYNTHETIC EXAMPLE ONLY',city:'SYNTH-CITY',district:'SYNTH-DISTRICT',kind:'OFFICE',subtype:'SYNTH-GRADE',areaBasis:'NLA',periodStart:'2025-10-01',periodEnd:'2025-12-31',publishedDate:'2026-01-02',observedDate:'2026-01-03',priceSource:'REGISTERED',metric:'MEAN_ANNUAL_SAR_PER_SQM',valueSar:100,sampleCount:10,vatBasis:'EXCLUDED',declaredVatRate:null,vatRef:null};
 return <section dir={ar?'rtl':'ltr'} data-testid="rental-workspace" className="bg-slate-950 text-slate-100 mt-4 rounded-xl border border-slate-600 p-4">
 <h3 className="font-semibold">{t('محرك القيمة الإيجارية — مساحة عمل مستقلة','Rental Intelligence — independent workspace')}</h3>
 <p className="text-xs mt-2">{t('بحث محلي لعقار مملوك ملكية كاملة ومؤجر كعقار فقط. لا يوجد اتصال حي بالمصادر أو اعتماد للقيمة أو الأجرة النظامية. لا تستخدم بيانات شخصية للمستأجرين.','Local research for freehold property-only leases. No live data connection, certified value or legal rent determination. Do not enter tenant personal data.')}</p>
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
 {f(state,'propertyRef','مرجع العقار','Property reference',top,'rental-property')}
 {f(state,'valuationDate','تاريخ التقدير','As-of date',top,'rental-date',null,'date')}
 {f(state,'city','المدينة','City',top,'rental-city')}
 {f(state,'district','الحي','District',top,'rental-district')}
 {f(state,'lat','خط العرض (اختياري)','Latitude (optional)',top,'rental-lat')}
 {f(state,'lng','خط الطول (اختياري)','Longitude (optional)',top,'rental-lng')}
 </div>
 <div className="mt-3"><Check id="rental-disjoint" label={t('أصرح بأن جميع المساحات والوحدات منفصلة دون تداخل، وأن المقارنة لحقوق تأجير العقار المملوك بالكامل.','I declare disjoint areas/units and freehold property lease rights.')} value={state.segmentsNonOverlapping} onChange={v=>top('segmentsNonOverlapping',v)}/></div>
 <h4 className="mt-4 font-medium">{t('مكونات العقار والاستخدامات','Property segments and uses')}</h4>
 {state.segments.map((s,i)=>{const changeField=(k,v)=>row('segments',i,k,v),id=k=>'rental-seg-'+i+'-'+k;return <fieldset key={i} className="border rounded p-3 mt-2 min-w-0"><legend className="text-xs">{t('مكون','Segment')} {i+1}</legend><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
 {f(s,'id','معرف المكون','Segment ID',changeField,id('id'))}
 {f(s,'kind','نوع العقار','Property type',changeField,id('kind'),choose)}
 {f(s,'subtype','التصنيف التفصيلي','Subtype',changeField,id('subtype'))}
 {f(s,'areaBasis','أساس المساحة','Area basis',changeField,id('areaBasis'),bases)}
 {f(s,'areaPerUnitSqm','مساحة الوحدة م²','Area per unit sqm',changeField,id('areaPerUnitSqm'))}
 {f(s,'unitCount','عدد الوحدات','Unit count',changeField,id('unitCount'))}
 {f(s,'occupancy','الإشغال المتوقع %','Expected occupancy %',changeField,id('occupancy'))}
 {f(s,'collection','التحصيل المتوقع %','Expected collection %',changeField,id('collection'))}
 {f(s,'contractAnnualExVatSar','الإيجار السنوي التعاقدي دون الضريبة (اختياري)','Current annual rent ex VAT (optional)',changeField,id('contractAnnualExVatSar'))}
 {f(s,'contractRef','مرجع العقد الحالي (اختياري)','Current contract reference (optional)',changeField,id('contractRef'))}
 </div><button type="button" className={button+' mt-2'} disabled={state.segments.length===1} onClick={()=>remove('segments',i)}>{t('حذف المكون','Remove segment')}</button></fieldset>;})}
 <button type="button" className={button+' mt-2'} data-testid="rental-add-segment" disabled={state.segments.length>=20} onClick={()=>add('segments',segment())}>{t('إضافة مكون','Add segment')}</button>
 <h4 className="mt-4 font-medium">{t('المقارنات الإيجارية الفردية','Individual lease comparables')}</h4>
 <p className="text-xs">{t('أدخل ثلاث مقارنات منفذة مستقلة على الأقل لكل استخدام؛ العروض لا تُعامل كعقود منفذة. التواريخ والأسعار ومصادرها يجب أن تكون مدخلة صراحة.','Enter at least three distinct declared executed comparables per use; asking offers are not executed leases. Dates, amounts and sources must be explicit.')}</p>
 {state.comparables.map((c,i)=>{const changeField=(k,v)=>row('comparables',i,k,v),id=k=>'rental-comp-'+i+'-'+k;return <fieldset key={i} className="border rounded p-3 mt-2 min-w-0"><legend className="text-xs">{t('مقارنة','Comparable')} {i+1}</legend><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
 {f(c,'sourceUrl','رابط المصدر HTTPS دون معلمات','Source HTTPS URL without query',changeField,id('sourceUrl'))}
 {f(c,'sourceRecordId','رقم سجل المصدر','Source record ID',changeField,id('sourceRecordId'))}
 {f(c,'contractRef','معرف المقارنة المستقل','Independent comparison reference',changeField,id('contractRef'))}
 {f(c,'status','حالة السجل','Record status',changeField,id('status'),[['UNKNOWN',t('غير معلوم','Unknown')],['EXECUTED',t('منفذ وفق التصريح','Declared executed')],['ASKING',t('عرض','Asking')]])}
 {f(c,'kind','نوع العقار','Property type',changeField,id('kind'),choose)}
 {f(c,'subtype','التصنيف التفصيلي','Subtype',changeField,id('subtype'))}
 {f(c,'city','المدينة','City',changeField,id('city'))}
 {f(c,'district','الحي','District',changeField,id('district'))}
 {f(c,'lat','خط العرض (اختياري)','Latitude (optional)',changeField,id('lat'))}
 {f(c,'lng','خط الطول (اختياري)','Longitude (optional)',changeField,id('lng'))}
 {f(c,'areaBasis','أساس المساحة','Area basis',changeField,id('areaBasis'),bases)}
 {f(c,'areaSqm','مساحة المقارنة م²','Comparable area sqm',changeField,id('areaSqm'))}
 {f(c,'date','تاريخ العقد أو العرض','Lease or offer date',changeField,id('date'),null,'date')}
 {f(c,'observedDate','تاريخ الرصد','Observation date',changeField,id('observedDate'),null,'date')}
 {f(c,'rentAmountSar','الأجرة المعلنة بالريال','Declared rent SAR',changeField,id('rentAmountSar'))}
 {f(c,'periodMonths','مدة مبلغ الأجرة بالأشهر','Rent amount period months',changeField,id('periodMonths'),[['',t('حدد','Select')],...['1','3','6','12'].map(v=>[v,v])])}
 {f(c,'vatBasis','حالة الضريبة','VAT basis',changeField,id('vatBasis'),[['UNKNOWN',t('غير معلوم','Unknown')],['EXCLUDED',t('غير شامل','Excluded')],['INCLUDED',t('شامل','Included')]])}
 {c.vatBasis==='INCLUDED'&&<>{f(c,'declaredVatRate','نسبة الضريبة المصرح بها %','Declared VAT %',changeField,id('declaredVatRate'))}{f(c,'vatRef','مرجع الضريبة','VAT reference',changeField,id('vatRef'))}</>}
 </div><div className="grid gap-2 mt-2"><Check id={id('rentOnly')} label={t('أجرة العقار فقط دون إيرادات النشاط أو الخدمات','Property rent only; excludes business and service revenue')} value={c.rentOnly} onChange={v=>changeField('rentOnly',v)}/><Check id={id('usageRightsDeclared')} label={t('حقوق الاستخدام والتأجير مماثلة وفق التصريح','Comparable use and lease rights declared')} value={c.usageRightsDeclared} onChange={v=>changeField('usageRightsDeclared',v)}/></div>
 <details className="mt-2 text-xs"><summary>{t('التسويات المدعومة بدليل','Evidence-backed adjustments')}</summary>{c.adjustments.map((a,j)=>{const set=(k,v)=>changeField('adjustments',c.adjustments.map((old,n)=>n===j?{...old,[k]:v}:old));return <div key={j} className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">{f(a,'category','فئة التسوية','Adjustment category',set,id('adjust-'+j+'-category'),[['',t('حدد','Select')],...ADJUSTMENTS.map(k=>[k,ar?adjustmentNames[k]:k.replaceAll('_',' ')])])}{f(a,'percent','نسبة التسوية %','Adjustment %',set,id('adjust-'+j+'-percent'))}{f(a,'evidenceRef','مرجع الدليل','Evidence reference',set,id('adjust-'+j+'-ref'))}<button type="button" className={button} onClick={()=>changeField('adjustments',c.adjustments.filter((_,n)=>n!==j))}>{t('حذف التسوية','Remove adjustment')}</button></div>;})}<button type="button" className={button+' mt-2'} disabled={c.adjustments.length>=12} onClick={()=>changeField('adjustments',[...c.adjustments,{category:'',percent:'',evidenceRef:''}])}>{t('إضافة تسوية','Add adjustment')}</button></details>
 <button type="button" className={button+' mt-2'} onClick={()=>remove('comparables',i)}>{t('حذف المقارنة','Remove comparable')}</button></fieldset>;})}
 <div className="flex flex-wrap gap-2 mt-3"><button type="button" data-testid="rental-add-comparable" className={button} disabled={state.comparables.length>=100} onClick={()=>add('comparables',comparable())}>{t('إضافة مقارنة','Add comparable')}</button><button type="button" data-testid="rental-calculate" className={button} onClick={calculate}>{t('احتساب المؤشر الإيجاري','Calculate rental indication')}</button><button type="button" data-testid="rental-export" className={button} disabled={!prepared||gate.blocked} onClick={exportReport}>{t('تصدير التقرير البحثي','Export research report')}</button><button type="button" className={button} onClick={()=>{clear();setState(blank());setIndicatorRaw('');setSegmentIndex('0');}}>{t('مسح الدراسة','Clear study')}</button></div>
 {error&&<p role="alert" className="mt-2 text-xs" data-testid="rental-error">{t('المدخلات ناقصة أو غير صالحة. راجع الحقول والتواريخ والمقارنات.','Incomplete or invalid input. Review fields, dates and comparable records.')}</p>}
 {gate.blocked&&<p role="alert" className="mt-2 text-xs">{t('التصدير معلق وفق بوابة التقرير المرتبط','Export held by linked appraisal gate')}</p>}
 {prepared&&<div data-testid="rental-result" className="mt-3 border rounded p-3 text-sm"><p>{prepared.report.total?t('مؤشر بحثي غير متحقق مستقلًا','Independently unverified research indication'):t('معلق: أدلة غير كافية أو متعارضة','Held: insufficient or conflicting evidence')}</p><p>{t('الإيجار السنوي دون الضريبة','Annual rent ex VAT')}: {amount(prepared.report.total?.annualRentExVatSar)}</p><p>{t('ريال/م²/سنة','SAR/sqm/year')}: {amount(prepared.report.total?.rateSarPerSqmYear)}</p><p>{t('التحصيل المتوقع','Expected collections')}: {amount(prepared.report.total?.expectedCollectionsSar)}</p>{prepared.report.segments.map(s=><div key={s.id}><p>{s.id} — {amount(s.result?.annualRentExVatSar)} — {t('العقود','Leases')}: {s.executedCount} / {t('العروض','Offers')}: {s.askingCount}</p><MedianReview segment={s} t={t} amount={amount}/></div>)}<ul>{prepared.report.issues.map((a,i)=><li key={i}>{issueLabel(a.code,locale)} — {a.ref}</li>)}</ul></div>}
 <h4 className="mt-4 font-medium">{t('مؤشرات الحي الرسمية والتجارية — مرجع منفصل','Official and commercial neighborhood indicators — separate reference')}</h4>
 <p className="text-xs">{t('روابط مرجعية فقط. لا تُحوّل المؤشرات المجمعة إلى عقود فردية ولا تُستخدم لإنتاج قيمة عقار تلقائيًا.','Reference links only. Aggregate indicators never become individual leases or automatically estimate property rent.')}</p>
 <div className="flex flex-wrap gap-3 text-sm mt-2">{Object.entries(SOURCES).map(([k,v])=><a key={k} href={v.url} target="_blank" rel="noreferrer noopener" className="underline">{localized(sourceNames,k)}</a>)}</div>
 <Field label={t('المكون المراد مقارنة المؤشر به','Segment for indicator scope')} value={segmentIndex} onChange={v=>{setSegmentIndex(v);setIndicator(null);setIndicatorError(false);setHistoryView(null);setHistoryError(false);}} options={state.segments.map((s,i)=>[String(i),s.id||String(i+1)])}/>
 <details className="mt-2 text-xs"><summary>{t('مخطط إدخال مؤشر مجمع (مثال اصطناعي)','Aggregate input schema (synthetic example)')}</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify(sampleIndicator,null,2)}</pre></details>
 <label className="block mt-2 text-xs">{t('ألصق سجل المؤشر المجمع مع الإسناد للمصدر','Paste aggregate indicator record with attribution')}<textarea className={className} data-testid="rental-indicator-input" rows={5} maxLength={65536} value={indicatorRaw} onChange={e=>{setIndicatorRaw(e.target.value);setIndicator(null);setIndicatorError(false);}}/></label>
 <button type="button" className={button+' mt-2'} data-testid="rental-indicator-review" onClick={reviewIndicator}>{t('مراجعة المؤشر المرجعي','Review reference indicator')}</button>
 {indicatorError&&<p role="alert" data-testid="rental-indicator-error">{t('تعذر التحقق من بنية المؤشر أو نطاقه','Invalid indicator schema or scope')}</p>}
 {indicator&&<div data-testid="rental-indicator-result" className="mt-2 text-xs"><p>{t('المؤشر المرجعي دون الضريبة','Reference metric ex VAT')}: {amount(indicator.referenceMetricExVatSar)} — {localized(metricNames,indicator.input.metric)}</p><p>{t('العينة','Sample')}: {indicator.input.sampleCount} — {indicator.input.periodStart} / {indicator.input.periodEnd}</p><p>{t('القيمة المعلنة (دون اعتماد)','Declared value (unverified)')}: {amount(indicator.input.valueSar)} — {indicator.input.priceSource==='ASKING'?t('عرض إيجاري','Asking rent'):indicator.input.priceSource==='REGISTERED'?t('مسجل وفق التصريح','Declared registered'):t('غير معلوم','Unknown')} — {localized(vatNames,indicator.input.vatBasis)}</p><p>{indicator.input.attribution}</p><p>{indicator.flags.map(k=>localized(flagNames,k)).join(' / ')||t('لا ملاحظات على البنية؛ المصدر غير متحقق مستقلًا','No schema flags; source independently unverified')}</p><p>{t('لا يمثل هذا المؤشر قيمة إيجارية للعقار','Not a property rental estimate')}</p></div>}
 <details className="mt-3 text-xs" data-testid="commercial-review">
  <summary>{t('مقارنة المؤشرات التجارية حسب المدينة والحي','Compare commercial indicators by city and district')}</summary>
  <label>{t('ألصق ملف المقارنة المجمع دون بيانات خاصة','Paste aggregate review JSON without private information')}
   <textarea rows={3} maxLength={131072} className={className} value={comparisonText} onChange={e=>setComparisonText(e.target.value)}/>
  </label>
  <p>{t('للمراجعة بتاريخ محدد، أضف لكل صف توثيق الفترة بحدود ميلادية شاملة وتاريخ النشر والرصد ومرجع المصدر. لا تستنتج التواريخ من اسم الربع.','For dated review, supply inclusive calendar dates, publication, observation and a source reference per row. Do not infer dates from the quarter label.')}</p>
  <p>{t('للمقارنة الشهرية أضف لكل نوع ثلاثة سجلات مرتبة بحسب أشهر الربع. أدخل الشهر وبصمة الاستجابة وحدهما للصف المفقود.','For monthly review add three ordered monthly entries per type. For a missing row provide only the month and response digest.')}</p>
  <code dir="ltr" className="block break-words" translate="no">monthly · month · source · sumDeals · sumMaxCount · sumRent</code>
  <code dir="ltr" className="block break-words" translate="no">periodEvidence · periodStart · periodEnd · publishedDate · observedDate · sourceRef</code>
  <button type="button" className={button} onClick={()=>setComparisonText('')}>{t('مسح المقارنة','Clear comparison')}</button>
  {comparison===false&&<p role="alert">{t('تعذر التحقق من حقول الملف أو حساب المتوسط أو عدم التكرار.','Check file fields, mean calculation and duplicates.')}</p>}
  {comparison&&<p>{t('تظهر المطابقات في بطاقات الحي والربع المحددين فقط.','Matches appear only in the selected district and quarter cards.')}</p>}
 </details>
 <h4 className="mt-4 font-medium">{t('بيانات السوق المنشورة — تحميل تلقائي','Published market data — automatic loading')}</h4>
 <p className="text-xs">{t('نسخة مجتمعية من بيانات الهيئة العامة للعقار؛ الفترة المتاحة وفق فهرس الملفات. قيم المصدر كما نُشرت، أساس الضريبة غير معلوم. لا تمثل عقودًا فردية ولا تقديرًا للعقار.','Community mirror of REGA data, available period according to the file catalog. Source-reported values, VAT basis unknown. Not individual contracts or a property estimate.')}</p>
 <a className="underline text-xs" href="https://github.com/civillizard/Saudi-Real-Estate-Data/tree/main/rega/quarterlies/rental" target="_blank" rel="noopener noreferrer">{t('ملف البيانات المصدر','Source data file')}</a>
 {publicManifest&&<><Field label={t('الفترة الإيجارية','Rental period')} value={publicPeriod} onChange={v=>{if(v!==publicPeriod){setPublicRows(null);setTrendScope(null);setTrendResult(null);setAggregateForecast(null);setPublicPeriod(v);}}} options={[...new Set(publicManifest.files.map(f=>f.year+'-Q'+f.quarter))].sort().reverse().map(v=>[v,v.slice(0,4)+' — '+t('الربع','Quarter')+' '+v.slice(-1)])}/><p className="text-xs">{t('المناطق المتاحة للفترة','Regions available for period')}: {publicManifest.files.filter(f=>f.year+'-Q'+f.quarter===publicPeriod).length} / 13 — {t('تاريخ رصد الفهرس','Catalog observation date')}: {publicManifest.observedDate}</p></>}
 {publicError?<p role="alert">{t('تعذر تحميل البيانات المنشورة','Published data unavailable')}</p>:publicRows===null?<p>{t('جاري قراءة الملف المنشور','Loading published file')}</p>:<div data-testid="rental-public-reference" className="text-xs"><p>{t('عدد سجلات الملف','File records')}: {amount(publicRows.length)} — {t('مطابقات المدينة والحي','City and district matches')}: {amount(publicMatches.length)}</p>{!publicMatches.length&&<p>{t('أدخل المدينة والحي بالاسم العربي المطابق للملف؛ عدم وجود نتيجة لا يعني انعدام الإيجارات.','Enter matching Arabic city and district names; no match does not mean no rentals.')}</p>}
 <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  {publicMatches.slice(0,50).map(r=><li key={r.sourceFilename+':'+r.sourceRow}
    className="min-w-0 rounded-lg border border-slate-600 bg-slate-900 p-3 text-sm text-slate-100">
   <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
    <strong>{r.kind}</strong><bdi className="text-xs text-slate-300">{t('الربع','Quarter')} {amount(r.quarter)} · {r.year}</bdi>
   </div>
   <dl className="space-y-2">
    {[
     [t('عدد العقود المعلن','Reported count'),r.count],
     [t('متوسط الإيجار المعلن (ريال)','Reported average rent (SAR)'),r.reportedRentSar],
     [t('متوسط إيجار المتر (ريال)','Reported rent per m² (SAR)'),r.reportedRentPerSqmSar]
    ].map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-x-2">
     <dt className="text-slate-300">{label}</dt>
     <dd className={value===null?'text-amber-200':'font-semibold tabular-nums'}>
      {value===null?t('غير متاح','Unavailable'):<bdi>{amount(value)}</bdi>}
     </dd>
    </div>)}
   </dl>
   <Quality value={quality(r)} t={t}/>
   {comparison&&<CommercialComparison match={comparison(r,{asOf:state.valuationDate,fileObserved:publicManifest?.observedDate})} amount={amount} t={t}/>}
   <CommercialGap row={r} history={history} segment={state.segments[Number(segmentIndex)]} asOf={state.valuationDate} t={t} amount={amount}/>
   <button type="button" className={button+' mt-3 w-full'} onClick={()=>chooseTrend(r)}>
    {t('تحليل الاتجاه التاريخي','Historical trend')}<span className="sr-only"> {r.kind}</span>
   </button>
  </li>)}
 </ul>{publicMatches.length>50&&<p>{t('يعرض أول خمسين سجلًا','First fifty records displayed')}</p>}</div>}
 {trendActive&&<section data-testid="rental-public-trend" className="mt-3 border rounded p-2 text-xs"><h4>{t('الاتجاه التاريخي للمؤشر المنشور','Historical reported indicator trend')} — {trendScope.kind}</h4><p>{t('مقارنة الربع نفسه من العام السابق فقط، دون ملء الفترات المفقودة أو افتراض أساس الضريبة أو المساحة. الحد الأدنى ثلاث صفقات معلنة؛ ليست معايرة لقيمة العقار.','Same quarter year-on-year only; no imputation or assumed VAT/area basis. Minimum three reported contracts; not property valuation calibration.')}</p>{trendError?<p role="alert">{t('تعذر تحميل سلسلة المؤشر','Trend unavailable')}</p>:trendResult===null?<p>{t('جاري قراءة الفترات','Loading periods')}</p>:<ul>{trendResult.map(p=><li key={p.period}>{p.period.slice(0,4)} — {t('الربع','Quarter')} {p.period.slice(-1)} — {t('العينة','Sample')}: {amount(p.count)} — {t('الإيجار المعلن','Reported rent')}: {amount(p.rentSar)} — {t('إيجار المتر','Rent per sqm')}: {amount(p.rentPerSqmSar)} — {t('التغير السنوي للإيجار','Rent YoY')}: {amount(p.rentYoYPct)}{p.rentYoYPct!==null?'%':''} — {t('التغير السنوي للمتر','Per sqm YoY')}: {amount(p.rentPerSqmYoYPct)}{p.rentPerSqmYoYPct!==null?'%':''}</li>)}</ul>}</section>}
 {districtMatrix&&<section data-testid="rental-district-matrix" className="mt-3 border rounded p-2 text-xs"><h4>{t('مصفوفة مقارنة الأحياء','District comparison matrix')} — {trendScope.kind}</h4><p>{t('مقارنة وصفية لإيجار المتر المعلن في المدينة ونوع العقار والفترة نفسها. الألوان خمس فئات نسبية بين أدنى وأعلى قيمة متاحة، وليست خريطة جغرافية أو تقييمًا.','Descriptive same-city, type and period reported rent per sqm comparison. Five relative min–max bands, not a geographic map or valuation.')}</p><p>{t('الأحياء ذات البيانات الكافية','Districts with sufficient reported data')}: {amount(districtMatrix.comparableDistricts)}</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-1 max-h-96 overflow-auto">{districtMatrix.districts.map(d=><div key={d.district} className="border rounded p-2" style={{backgroundColor:d.relativeBand===null?'transparent':['#164e63','#155e75','#0f766e','#854d0e','#9a3412'][d.relativeBand],color:d.relativeBand===null?'inherit':'#fff'}}><strong>{d.district}</strong><p>{t('إيجار المتر المعلن','Reported rent per sqm')}: {amount(d.reportedRentPerSqmSar)}</p><p>{t('العينة','Sample')}: {amount(d.count)}</p></div>)}</div></section>}
 {districtMatrix&&<section className="mt-3 border rounded p-2 text-xs" data-testid="rental-geographic-map"><h4>{t('الخريطة الجغرافية الإيجارية','Geographic rental map')}</h4>{geoView?<><p>{t('الأحياء المطابقة بالاسم والنطاق','Exact scoped name matches')}: {amount(geoView.matched)} / {amount(geoView.items.length)} — {t('أحياء المؤشر غير المطابقة','Unmatched indicator districts')}: {amount(geoView.unmatchedMetricDistricts.length)}</p><svg viewBox="0 0 640 400" role="img" aria-label={t('حدود الأحياء ومؤشر إيجار المتر','District boundaries and reported rent per sqm')} className="w-full h-auto">{geoView.paths.map(d=><path key={d.id} d={d.path} fill={d.metric?.relativeBand==null?'#64748b':['#164e63','#155e75','#0f766e','#854d0e','#9a3412'][d.metric.relativeBand]} fillRule="evenodd" stroke="#cbd5e1" strokeWidth=".6"><title>{d.district} — {amount(d.metric?.reportedRentPerSqmSar??null)}</title></path>)}</svg><p>{geoView.attribution}</p><p>{t('رسم محلي تقريبي للعرض وليس خريطة مساحية معتمدة؛ المطابقة الاسمية ليست تحققًا من الهوية العقارية.','Approximate local display, not a certified survey; name matching does not verify property identity.')}</p></>:<p>{!geoRiyadh||geoUnavailable||geoBundle?t('لا تتوفر طبقة حدود معتمدة لهذا النطاق؛ تبقى مصفوفة المقارنة متاحة.','No approved boundary layer for this scope; the comparison matrix remains available.'):t('جاري فحص طبقة الحدود','Checking boundary layer')}</p>}</section>}
 {trendActive&&aggregateForecast&&<section data-testid="rental-aggregate-forecast" className="mt-3 border rounded p-2 text-xs"><h4>{t('توقع بحثي للمؤشر المجمع','Aggregate research forecast')} — {aggregateForecast.period}</h4><p>{t('ثلاث طرق مرجعية تستخدم الفترات السابقة فقط. ليست قيمة إيجارية لعقار، ولا تدخل الحساب المالي. غياب فترة لازمة يمنع التوقع لتلك الطريقة.','Three baselines use only prior periods. Not a property rent or financial input. Missing required periods suppress the relevant forecast.')}</p><ul>{[['PRIOR_QUARTER',t('الربع السابق','Prior quarter')],['SEASONAL_NAIVE',t('الربع المماثل من العام السابق','Same quarter prior year')],['FOUR_QUARTER_MEDIAN',t('وسيط أربعة أرباع','Four-quarter median')]].map(([k,label])=><li key={k}>{label}: {amount(aggregateForecast.predictions[k])}</li>)}</ul></section>}
 <section className="mt-3 border rounded p-2 text-xs" data-testid="official-market-context"><h4>{t('السياق الاقتصادي المنشور — الربع الثاني 2026','Published economic context — Q2 2026')}</h4><p>{t('تغير أسعار العقارات على أساس سنوي، وليس تغير الإيجار أو قيمة العقار الفردي. لقطة تاريخية وليست أحدث مؤشر آلي.','Year-on-year property price changes, not rent changes or individual property values. Historical snapshot, not a live latest reading.')}</p><ul>{[['ALL',t('المؤشر العام','Overall index')],['RESIDENTIAL',t('السكني','Residential')],['COMMERCIAL',t('التجاري','Commercial')],['AGRICULTURAL',t('الزراعي','Agricultural')]].map(([k,label])=>{const r=officialMarketContext.records.find(x=>x.period==='2026-Q2'&&x.level==='NATIONAL'&&x.scope===k);return <li key={k}>{label}: {amount(r?.valuePct??null)}%</li>;})}</ul><a href={officialMarketContext.sourceUrl} target="_blank" rel="noreferrer">{t('تقرير البنك المركزي — ص 12، المصدر الإحصائي: الهيئة العامة للإحصاء','SAMA report — p.12, statistical source: GASTAT')}</a></section>
 <RentalComplianceScreen locale={locale}/>
 <h4 className="mt-4 font-medium">{t('استيراد بيانات السوق دون اتصال برمجي','Offline market data import')}</h4>
 <p className="text-xs">{t('استورد ملفًا موحد الأعمدة من مصدر منشور ومصرح باستخدامه. لا تعني المؤشرات المجمعة وجود عقود فردية. بيانات المدينة الكلية لا تقبل في أرشيف الحي.','Import normalized columns from a published, authorized source. Aggregates are not individual contracts. City-wide records are not accepted in the neighborhood archive.')}</p>
 <a className="underline text-sm" href="https://rega.gov.sa/البيانات-المفتوحة/أحدث-البيانات-المفتوحة/" target="_blank" rel="noopener noreferrer">{t('بوابة الهيئة العامة للعقار — البيانات المفتوحة','REGA — open data portal')}</a>
 <details className="text-xs mt-2"><summary>{t('ترتيب أعمدة الملف الموحد','Normalized file columns')}</summary><pre className="whitespace-pre-wrap break-all">{COLUMNS.join(',')}</pre><p>{t('التواريخ ميلادية، الأرقام دون فواصل آلاف، والضريبة ككسر عشري عند شمولها. لا تستورد بيانات غير مصرح بها.','ISO dates, numbers without grouping, decimal VAT fraction when included. Only authorized data.')}</p></details>
 <label className="block text-xs mt-2">{t('اختر ملف بيانات نصيًا','Choose a text data file')}<input type="file" accept=".csv,.tsv,.txt" className={className} data-testid="rental-offline-file" onChange={readOffline}/></label>
 <Field label={t('الفاصل','Delimiter')} value={offlineDelimiter} onChange={v=>{setOfflineDelimiter(v);invalidateImport();}} options={[[',',t('فاصلة','Comma')],[';',t('فاصلة منقوطة','Semicolon')],['\t',t('جدولة','Tab')]]}/>
 <label className="block text-xs mt-2">{t('أو ألصق الجدول الموحد','Or paste normalized table')}<textarea data-testid="rental-offline-raw" className={className} rows={4} maxLength={MAX_BYTES} value={offlineRaw} onChange={e=>{offlineReadSequence.current++;setOfflineRaw(e.target.value);invalidateImport();}}/></label>
 <Check id="rental-offline-authorized" label={t('أصرح بأن لدي حق استخدام هذه البيانات ولا تتضمن بيانات شخصية أو سرية.','I declare authorization to use these data and no personal or confidential information.')} value={offlineAuthorized} onChange={v=>{setOfflineAuthorized(v);invalidateImport();}}/>
 <button type="button" className={button} data-testid="rental-offline-preview" disabled={!offlineRaw||!offlineAuthorized} onClick={previewOffline}>{t('فحص الاستيراد','Validate import')}</button>
 <button type="button" className={button} data-testid="rental-offline-commit" disabled={!offlinePreview||offlinePreview.baseHash!==history.archiveHashSha256||!offlineAuthorized} onClick={commitOffline}>{t('إضافة السجلات إلى الأرشيف','Append records to archive')}</button>
 {offlineError&&<p role="alert" data-testid="rental-offline-error">{t('رُفض الاستيراد بالكامل. تحقق من الأعمدة والأرقام والنطاق والمصدر والتكرار.','Import rejected in full. Check columns, numbers, scope, source and duplicates.')}</p>}
 {offlinePreview&&<p data-testid="rental-offline-result" className="text-xs">{t('سجلات صالحة','Valid records')}: {offlinePreview.inputRows} — {t('جديدة','New')}: {offlinePreview.addedRows} — {t('مكررة','Duplicates')}: {offlinePreview.duplicateRows}</p>}
 <h4 className="mt-4 font-medium">{t('أرشيف المؤشرات التاريخية — محلي','Historical indicator archive — local')}</h4>
 <p className="text-xs">{t('السجلات المصرح بها غير مصادق عليها. الأرشيف في ذاكرة الجلسة فقط؛ انسخ النص لحفظه خارج المنصة. لا تدخل بيانات شخصية أو سرية. بصمة الملف تكشف التغيير ولا تثبت أصالة المصدر.','Declared, unauthenticated records. Session memory only; copy the archive text for external retention. Do not enter personal or confidential data. A hash detects changes, not source authenticity.')}</p>
 <p data-testid="rental-history-count" className="text-sm">{t('السجلات','Records')}: {history.records.length}</p>
 <div className="flex flex-wrap gap-2 mt-2">
 <button type="button" data-testid="rental-history-add" className={button} disabled={!indicator} onClick={()=>historyAction(()=>{setHistory(appendIndicator(history,indicator.input));setHistoryRaw('');})}>{t('حفظ المؤشر في الأرشيف','Archive reviewed indicator')}</button>
 <button type="button" data-testid="rental-history-review" className={button} onClick={()=>historyAction(()=>setHistoryView(reviewHistory(history,archiveContext())))}>{t('عرض تاريخ النطاق الحالي','Review current scope history')}</button>
 <button type="button" className={button} onClick={()=>historyAction(()=>setHistoryRaw(JSON.stringify(history)))}>{t('إعداد نص الأرشيف للنسخ','Prepare archive text for copying')}</button>
 <button type="button" className={button} disabled={!historyRaw} onClick={()=>historyAction(()=>{if(history.records.length)throw Error('CLEAR_FIRST');setHistory(importHistory(historyRaw));setHistoryRaw('');})}>{t('استعادة إلى أرشيف فارغ','Restore into empty archive')}</button>
 <button type="button" className={button} onClick={()=>{setHistory(emptyHistory());setHistoryRaw('');setHistoryView(null);setHistoryError(false);}}>{t('مسح الأرشيف المحلي','Clear local archive')}</button>
 </div>
 <label className="block mt-2 text-xs">{t('نص الأرشيف المحلي','Local archive text')}<textarea className={className} rows={4} maxLength={MAX_BYTES} value={historyRaw} onChange={e=>setHistoryRaw(e.target.value)}/></label>
 {historyError&&<p role="alert" data-testid="rental-history-error">{t('تعذر إكمال العملية: تحقق من السجل والنطاق والبصمة، أو امسح الأرشيف قبل الاستعادة.','Operation failed: check record, scope and hash, or clear archive before restoring.')}</p>}
 {historyView&&<div data-testid="rental-history-result" className="mt-2 text-xs"><p>{t('عدد الرصدات ضمن النطاق','Observations in scope')}: {historyView.observations.length}</p><ul>{historyView.observations.map((r,i)=><li key={i}>{localized(sourceNames,r.input.sourceId)} — {r.input.periodStart} / {r.input.periodEnd} — {r.input.observedDate} — {localized(metricNames,r.input.metric)} — {t('معلن','Declared')}: {amount(r.input.valueSar)} ({r.input.priceSource==='ASKING'?t('عرض','Asking'):r.input.priceSource==='REGISTERED'?t('مسجل وفق التصريح','Declared registered'):t('غير معلوم','Unknown')}) — {t('مرجع دون الضريبة','Ex-VAT reference')}: {amount(r.referenceMetricExVatSar)} — {r.flags.map(k=>localized(flagNames,k)).join(' / ')||t('غير مصادق عليه','Unauthenticated')}</li>)}</ul></div>}
 </section>;
}

function CommercialGap({row,history,segment,asOf,t,amount}){
 const gap=useMemo(()=>commercialGap(row,history,segment,asOf),[row,history,segment,asOf]);
 if(!gap)return null;
 const labels={
  SCOPE:t('اختر مكونًا مطابقًا وحدد نوعه الفرعي وتاريخ التقييم.','Select a matching segment, subtype and valuation date.'),
  INVALID:t('تحقق من الأرشيف وتاريخ التقييم.','Check archive and valuation date.'),
  CONFLICT:t('تعارض المرجع أو العدد أو المتوسط. عُلقت المقارنة.','Conflicting reference, count or mean. Comparison withheld.'),
  ABSENT:t('لا يوجد متوسط مسجل مطابق.','No matching registered mean.'),
  PARTIAL:t('تغطية جزئية','Partial coverage'),
  CONTEXT:t('متوسطان للمراجعة فقط','Both means for review only')
 };
 return <details className="mt-2 text-xs break-words" data-commercial-gap={gap.status}>
  <summary>{t('مطابقة أرشيف الإيجار التجاري','Commercial rent archive match')}</summary>
  <p>{labels[gap.status]}</p>
  <p>{t('يلزم متوسطان سنويان مسجلان للحي والنوع والربع نفسه بعد استبعاد الضريبة. لا تُستخدم العروض أو تُعدّل القيم المنشورة.','Requires both registered annual means for this district, type and quarter excluding VAT. Asking rents are excluded and published values stay unchanged.')}</p>
  {gap.status!=='CONFLICT'&&gap.metrics.map((m,i)=>m.status==='DECLARED'&&<p key={i}>
   {i?t('ريال للمتر سنويًا','SAR/m²/year'):t('ريال للوحدة سنويًا','SAR/unit/year')} <bdi>{amount(m.value)}</bdi> · <bdi translate="no" data-user-content="">{m.ref}</bdi> · <bdi>{m.observed}</bdi>
  </p>)}
  {gap.rejected>0&&<p>{t('سجلات مستبعدة','Excluded records')} {amount(gap.rejected)}</p>}
  <p>{t('الأرشيف المحلي غير مصادق عليه ولا يرفع الثقة تلقائيًا.','Local records are unauthenticated and cannot raise confidence automatically.')}</p>
 </details>;
}

const countPatterns={
 BETWEEN:['عدد الملف بين المقام وعدد الخدمة','File count lies between denominator and service total'],
 ALL_EQUAL:['تساوت الأعداد الثلاثة فقط','All three counts agree numerically'],
 DEALS_ONLY:['يطابق عدد الملف عدد الخدمة فقط','File count matches only the service total'],
 DENOMINATOR_ONLY:['يطابق عدد الملف المقام فقط','File count matches only the denominator'],
 ABOVE_DEALS:['عدد الملف أعلى من عدد الخدمة','File count exceeds the service total'],
 BELOW_BOTH:['عدد الملف أقل من المقام وعدد الخدمة','File count is below both service figures'],
 UNKNOWN:['عدد الملف غير متاح','File count unavailable']
};
const periodLabels={
 UNDATED:['استعراض دون تاريخ تقدير. لم تثبت مطابقة الفترة.','Undated preview. Period alignment is unverified.'],
 OPEN:['لم ينته الربع عند التقدير','Quarter not over at valuation'],
 INVALID:['تحقق من مرجع الفترة وتسلسل التواريخ','Check period reference and date order'],
 MISMATCH:['حدود المصدر تختلف عن الربع المعلن','Source dates differ from the labeled quarter'],
 MISSING:['ينقص توثيق حدود الربع والنشر والرصد','Quarter boundaries, publication and observation need evidence'],
 FUTURE:['رُصد أحد المصدرين بعد التقدير','A source was observed after valuation'],
 STALE:['مرّ أكثر من 365 يومًا على نهاية الربع','Quarter ended more than 365 days earlier'],
 ALIGNED:['التواريخ متسقة حسب الإدخال فقط','Dates consistent by declaration only']
};
function IncomeSensitivity({amount,t}){
 const [values,setValues]=useState(['','','']);
 const result=incomeImpact(...values.map(v=>v.trim()===''?null:Number(v)));
 return <details className="mt-2 rounded border border-slate-600 p-2" data-testid="rent-impact">
  <summary>{t('حساسية القيمة والعائد لتغير الدخل','Value and yield sensitivity to income')}</summary>
  <p>{t('افتراض مستقل عند ثبات الرسملة والتكلفة. لا نستنتج تغير الدخل من نسبة المقام.','Independent assumption at fixed capitalization rate and cost. The count ratio does not determine income.')}</p>
  {[t('تغير صافي الدخل السنوي بالريال','Annual NOI change in SAR'),t('معدل الرسملة ٪','Cap rate %'),t('تكلفة الاستثمار بالريال','Investment cost in SAR')].map((label,i)=>
   <label className="block mt-2" key={i}>{label}<input dir="ltr" className="block w-full my-2 rounded border border-slate-500 bg-slate-900 p-2" type="number" step="any" value={values[i]}
    onChange={e=>setValues(values.map((v,j)=>j===i?e.target.value:v))}/></label>)}
  {result?<output className="block mt-2">{t('فرق القيمة بالريال','Value change in SAR')} {amount(result.valueDelta)} · {t('تغير عائد الدخل بالنقاط المئوية','Income yield change in percentage points')} {amount(result.yieldPoints)}</output>:
   <p>{t('أدخل التغير والتكلفة الموجبة والرسملة من 0.01 إلى 100٪.','Enter the change, a positive cost and a cap rate from 0.01 to 100%.')}</p>}
 </details>;
}
function CommercialComparison({match:m,amount,t}){
 if(!m)return null;
 const c=m.reconciliation;
 return <div data-testid="commercial-match" className="mt-2 text-xs break-words">
  {m.monthly&&<div data-month-review={m.monthly.status} className="mb-2 rounded border border-slate-600 p-2">
   <p>{t('نسبة المقام إلى عدد الخدمة بترتيب أشهر الربع','Denominator share by month in quarter order')}</p>
   <div dir="ltr" className="flex justify-between gap-1 my-2">{m.monthly.ratios.map((v,i)=>
    <bdi key={i} dir="ltr" className="rounded bg-slate-800 px-1 py-1">{v===null?'—':amount(v)+'%'}</bdi>)}</div>
   {m.monthly.status==='MATCH'?<>
    <p>{t('تطابقت المجاميع مع الخدمة. المدى بالنقاط المئوية','Service sums match. Spread in percentage points')} {amount(m.monthly.spread)}</p>
    {m.monthly.lastLowest&&<p className="text-amber-200">{t('نسبة الشهر الأخير أقل من الشهرين السابقين. راجع تعريف المقام.','Last share below both earlier months. Check denominator rules.')}</p>}
   </>:<p>{m.monthly.status==='CONFLICT'?t('مجاميع الأشهر تتعارض مع الربع.','Monthly totals conflict with the quarter.'):t('بيانات شهرية ناقصة. لم تُستبدل الأرقام الغائبة بأصفار.','Missing monthly data. Absent values are not zero.')}</p>}
   <IncomeSensitivity key={m.reference} t={t} amount={amount}/>
  </div>}
  <div data-period-status={m.period.status} className="mb-2 rounded border border-slate-600 p-2">
   <p>{t('الربع الميلادي المتوقع','Expected calendar quarter')} · <bdi>{m.period.start} – {m.period.end}</bdi></p>
   {m.period.days!==null&&<p>{t('أيام منذ نهاية الربع','Days since quarter end')} · {amount(m.period.days)}</p>}
   <p>{t(...periodLabels[m.period.status])}</p>
   {m.checks.includes('POPULATION')&&<p>{t('طابق نطاق العقود وتاريخ الاستخراج في الملف والخدمة.','Match contract populations and extraction dates across both sources.')}</p>}
   {m.checks.includes('DENOMINATOR')&&<p>{t('اطلب تعريف مقام المتوسط وشروط إدراج العقود من الناشر.','Obtain the mean denominator definition and inclusion rules from the publisher.')}</p>}
  </div>
  <p>{t('متوسط الخدمة للمتر المربع','Service average per m²')} · {m.displayedPerSqm===null?(m.checks.includes('MONTHS')?t('محجوب للمراجعة الشهرية','Withheld for monthly review'):m.denominator<3?t('عينة صغيرة','Small sample'):m.period.status==='ALIGNED'?t('محجوب لاختلاف الأعداد','Withheld pending count reconciliation'):t('محجوب زمنيًا','Withheld by date check')):amount(m.displayedPerSqm)}</p>
  <p>{t('عدد الصفقات','Deal count')} {amount(m.deals)} · {t('مقام المتوسط','Mean denominator')} {amount(m.denominator)}</p>
  <p>{m.delta===null?t('عدد الملف غير متاح','File count unavailable'):m.delta===0?t('العددان متساويان','Counts agree'):t('فرق العدد عن الملف','Count difference from file')+' '+amount(m.delta)}</p>
  {m.relativeDeltaPct!==null&&<p>{t('فرق العدد نسبة إلى الملف','Count difference relative to file')} <bdi>{amount(m.relativeDeltaPct)}%</bdi></p>}
  <p>{t('نسبة المقام إلى عدد الصفقات','Denominator as share of deal count')} <bdi>{amount(m.denominatorPct)}%</bdi></p>
  <details data-count-pattern={c.pattern} className="my-2 rounded border border-teal-700 p-2">
   <summary>{t('مصالحة الأعداد','Count reconciliation')} · {t(...countPatterns[c.pattern])}</summary>
   {c.file!==null&&<p>{t('عدد الملف','File count')} · <bdi>{amount(c.file)}</bdi></p>}
   <p>{t('عدد الخدمة ناقص المقام','Service total minus denominator')} · <bdi>{amount(c.dealsLessDenominator)}</bdi></p>
   {c.file!==null&&<p>{t('عدد الملف ناقص المقام','File count minus denominator')} · <bdi>{amount(c.fileLessDenominator)}</bdi></p>}
   <p>{t('هذه فروق حسابية. لا نعرف عدد العقود المستبعدة أو سبب الفرق. راجع تاريخ الاستخراج وشروط احتساب المتوسط واستقلال المصدر قبل الاستخدام.','Arithmetic differences only. Excluded contracts and causes are unknown. Check extraction dates, inclusion criteria and source independence before use.')}</p>
  </details>
  <p>{t('لا يكفي المتوسط المجمع لتحديد نطاق الثقة. تساوي الأعداد لا يثبت تطابق العقود.','An aggregate mean cannot establish a confidence interval. Equal counts do not establish matching leases.')}</p>
  <p>{t('للمراجعة فقط. لم يثبت أساس الضريبة أو التحويل السنوي أو أصالة الملف. لا يدخل في التقييم.','Review only. VAT, annual basis and authenticity unverified. Excluded from valuation.')}</p>
  <bdi className="break-all" translate="no" data-user-content="">{m.reference}</bdi>
 </div>;
}

function MedianReview({segment,t,amount}){
 const review=medianReview(segment);
 if(!review)return null;
 const range=v=><bdi>{amount(v[0])} – {amount(v[1])}</bdi>;
 return <details className="my-2 text-xs" data-testid="rental-median-review">
  <summary>{t('حساسية وسيط إيجارات العقود المنفذة','Executed lease median sensitivity')}</summary>
  <p>{t('ريال للمتر المربع سنويًا دون الضريبة','SAR per m² per year excluding VAT')}</p>
  <p>{t('الوسيط قبل التسويات','Median before adjustments')} {amount(review.rawMedian)} · {t('بعدها','After adjustments')} {amount(review.adjustedMedian)}</p>
  <p>{t('مدى الوسيط عند حذف عقد واحد','Median range when omitting one lease')} {range(review.sensitivity)}</p>
  {review.interval?<p>{t('نطاق ثقة مشروط للوسيط بمستوى 95% على الأقل','Conditional median interval at 95% confidence or higher')} {range(review.interval)}</p>:
   <p>{t('يتطلب نطاق 95% ستة عقود على الأقل.','A 95% interval requires at least six leases.')}</p>}
  <p>{t('يفترض عينة مستقلة من سوق متجانس. لم يثبت هذا الافتراض، ولا يمتد النطاق إلى سعر عقار بعينه.','Assumes independent sampling from one distribution. This is unverified. The interval does not predict an individual property price.')}</p>
 </details>;
}
