import DiagnosticText from './DiagnosticText.jsx';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {useAppraisalReviewSession} from './AppraisalReviewSessionContext.jsx';
const {researchActionText}=require('../i18n/research-action-presentation');
const {evaluateBoundReview}=require('../market/appraisal-study-binding');
const {useLocale}=require('../i18n/LocaleContext.js');
const {coreMarketLabel,coreMarketAssetOptions,formatBridgeFields,marketOptionLabel}=
  require('../i18n/market-study-core-labels');
const {proposeFinancialToMarketIdentity,applyFinancialToMarketIdentity}=
  require('../market/financial-to-market-identity');
const { ASSET_TYPES, extractCoordinates, evaluateMarketStudy } = require('../market/instant-market-study');
const {OFFICIAL_SOURCE_REGISTRY}=require('../geospatial/official-source-registry');
const { prepareImportCsv,MAX_CSV_BYTES } = require('../market/public-dataset-import');
const {readOpenQuarters,deriveDistrictSnapshot,districtClass,OPEN_QUARTERS}=require('../market/saudi-open-data-research');
import ProfessionalComparableReviewPanel from './ProfessionalComparableReviewPanel.jsx';
import CrossMethodEvidencePanel from './CrossMethodEvidencePanel.jsx';
import MarketOfferResearchPanel from './MarketOfferResearchPanel.jsx';
import TransactionCohortAndUnitMixPanel from './TransactionCohortAndUnitMixPanel.jsx';
const {reviewAskingVsExecuted,evaluateUnitMixRents}=require('../market/transaction-cohort-unit-mix');
const {MAX_BYTES:MAX_STUDY_BYTES,parsePersonalMarketStudy,encodeNationalStudyRegister,decodeNationalStudyRegister}=require('../market/market-study-state');
const {createStorageProvider}=require('../storage/create-storage-provider');
const {listCanonicalDeals,saveResearchSidecar,loadResearchSidecar}=require('../market/saved-deal-study-sidecar');
const {resolveStudyAsOf}=require('../market/study-asof');
const {auditValuationReadiness}=require('../market/valuation-decision-gate');
const {evaluateAppraisalReportQuality}=require('../market/property-report-quality');
import ValuationQualityPanel from './ValuationQualityPanel.jsx';
import SuhailNationalResearchPanel from './SuhailNationalResearchPanel.jsx';
import SaudiListingSourcesResearchPanel from './SaudiListingSourcesResearchPanel.jsx';
import AvmResearch from './AvmResearch.jsx';
import BuildingComparison from './BuildingComparison.jsx';
import SpatialLandReview from './SpatialLandReview.jsx';
import EarthNationalResearchPanel from './EarthNationalResearchPanel.jsx';
import SaudiNationalIntelligenceSourcesPanel from './SaudiNationalIntelligenceSourcesPanel.jsx';
import ResearchEvidenceFusionPanel from './ResearchEvidenceFusionPanel.jsx';
import ChallengerBenchmarkResearchPanel from './ChallengerBenchmarkResearchPanel.jsx';
const {toPublicSample}=require('../market/suhail-national-neighborhood-research');
const {encodeSupplementalStudyRegister,decodeSupplementalStudyRegister}=require('../market/supplemental-study-register');
const {createInitialMarketSubject}=require('../market/initial-market-subject');
const {marketIdentityGate}=require('../market/owner-market-identity-gate');
const {ownerMarketEvidenceGuidance}=require('../market/owner-market-evidence-guidance');
const {marketEvidenceSubjectKey,hasEnteredComparable,hasResearchComparables,hasCapturedOwnerResearch}=require('../market/owner-market-evidence-scope');

const INPUT = 'w-full rounded-lg border border-slate-600 bg-[#101c30] px-3 py-2 text-sm text-slate-100';
const createRow = () => ({ assetType:'',landSubtype:'',sourceRecordId:'', status:'ASKING', price:'', annualRent:'', builtArea:'', landArea:'',
  rentableArea:'', date:'', location:'', sourceUrl:'' });
const blankProject = () => ({ name:'', status:'PLANNED', location:'', sourceUrl:'', impactPct:'' });
const fixed = n => Number.isFinite(n) ? n.toFixed(2) : '—';
const labelMap = {
  ASSET_TYPE_REQUIRED:'نوع العقار غير محدد', COORDINATES_REQUIRED:'أدخل رابط خرائط يتضمن إحداثيات أو ألصق خط العرض والطول',
  COMPARISON_AREA_REQUIRED:'المساحة المبنية الإجمالية أو مساحة الأرض غير مكتملة',
  RENTABLE_AREA_REQUIRED:'المساحة التأجيرية غير مكتملة',
  BUILDING_COUNT_REQUIRED:'عدد المباني غير مكتمل',
  UNIT_COUNT_REQUIRED:'عدد الوحدات غير مكتمل',
  OCCUPANCY_INVALID:'نسبة الإشغال يجب أن تكون بين 0 و1',
  EXPENSE_RATIO_INVALID:'نسبة المصروفات يجب أن تكون بين 0 و1',
  CAP_RATE_INVALID:'معدل الرسملة يجب أن يكون أكبر من صفر وأقل من 1',
  LAND_AREA_REQUIRED:'مساحة الأرض مطلوبة',BUILT_AREA_REQUIRED:'المساحة المبنية مطلوبة',
  HOTEL_ROOM_COUNT_REQUIRED:'عدد غرف الفندق مطلوب',
  SPECIALIST_ASSET_REQUIRES_SECTOR_UNDERWRITING:'الأصل متخصص: يلزم منهج دخل قطاعي مستقل ولا يمكن اعتماد نموذج الإيجار العام',
  MATERIAL_MARKET_INCOME_GAP_REQUIRES_RECONCILIATION:'فارق جوهري بين السوق والدخل (20% أو أكثر): أوقفت القيمة الموحدة حتى تسوية الافتراضات والمقارنات',
};
function Field({ title, value, onChange, type='text', placeholder='' }) {
  const {locale}=useLocale();
  return <label className="block min-w-0 text-xs text-slate-300">{coreMarketLabel(title,locale)}
    <input className={INPUT+' mt-1'} type={type} value={value} placeholder={placeholder}
      onChange={e => onChange(e.target.value)} dir={type==='date'?'ltr':'auto'}/>
  </label>;
}
function Select({ title, value, onChange, options, testId }) {
  const {locale}=useLocale();
  return <label className="block min-w-0 text-xs text-slate-300">{coreMarketLabel(title,locale)}
    <select data-testid={testId} className={INPUT+' mt-1'} value={value} onChange={e=>onChange(e.target.value)}>
      {options.map(([v,t])=><option key={v} value={v}>{marketOptionLabel(v,t,locale)}</option>)}
    </select>
  </label>;
}
const assetOptions = [['','اختر نوع العقار'],...Object.entries(ASSET_TYPES).map(([id,ar])=>[id,ar])];
const statusOptions = [['ASKING','عرض/طلب غير منفّذ — مستبعد'],['EXECUTED','صفقة أو عقد منفّذ — إقرار المستخدم']];
function ComparisonTable({ title, kind, rows, setRows, assetType }) {
  const {locale}=useLocale();
  const en=locale==='en';
  const L=v=>coreMarketLabel(v,locale);
  const isSale = kind==='sale';
  const update=(i,key,value)=>setRows(old=>old.map((r,j)=>j===i?{...r,[key]:value}:r));
  return <section tabIndex={-1} data-testid={"market-comparables-"+kind} className="rounded-xl border border-slate-700 p-3 focus:outline-2 focus:outline-offset-2 focus:outline-amber-400">
    <h4 className="font-semibold text-sm text-amber-200">{L(title)}</h4>
    <p className="text-xs text-slate-400 mt-1">{en
      ? 'At least three user-declared executed comparables of the same asset type within 365 days, within 5 km or explicitly matching the district. The comparable area must be 50%–200% of the subject on the same area basis. Identical records from the same source count once; conflicting records sharing a source transaction ID are excluded. Asking listings are excluded. Matching type and location does not independently verify title or source.'
      : 'يلزم ثلاث مقارنات منفّذة على الأقل من نفس نوع العقار، خلال آخر 365 يومًا، بموقع يبعد 5 كم كحد أقصى أو تطابق معلن على مستوى الحي فقط. يشترط أن تكون مساحة المقارنة بين 50% و200% من مساحة الأصل على أساس المساحة نفسه. تُحتسب السجلات المطابقة لدى المصدر نفسه مرة واحدة، وتُستبعد السجلات المتعارضة ذات معرّف الصفقة نفسه. ولا تدخل عروض الأسعار في الحساب. تطابق النوع والموقع لا يُثبت الصك أو صحة المصدر مستقلاً.'}</p>
    {rows.map((row,i)=><div key={i} data-testid={"market-comparable-"+kind+"-"+i} className="border-b border-slate-700 py-3">
      <div className="flex items-center justify-between mb-2">
        <strong className="text-xs text-slate-200">{en?'Comparable ':'المقارنة '}{i+1}</strong>
        {rows.length>3&&<button type="button" className="text-xs text-rose-300" onClick={()=>setRows(old=>old.filter((_,j)=>j!==i))}>{en?'Remove':'حذف'}</button>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        <Select title="نوع العقار المقارن" value={row.assetType} onChange={v=>update(i,'assetType',v)} options={assetOptions}/>
        <Select title="طبيعة السعر" value={row.status} onChange={v=>update(i,'status',v)} options={statusOptions}/>
        {isSale&&assetType==='LAND'&&<Select title="تصنيف الأرض المقارنة"
          value={row.landSubtype||''} onChange={v=>update(i,'landSubtype',v)}
          options={[['','غير محدد — لا يعتمد عند تحديد تصنيف للأرض'],
            ['RAW','أرض خام غير مخدومة'],['SERVICED','أرض مخدومة ومخططة'],
            ['RESIDENTIAL','قطعة أرض سكنية'],['COMMERCIAL','قطعة أرض تجارية'],
            ['AGRICULTURAL','أرض زراعية']]}/>}
        <Field title="معرّف الصفقة/العقد لدى المصدر (إن توفر)" value={row.sourceRecordId||''}
          onChange={v=>update(i,'sourceRecordId',v)}/>

        <Field title={isSale?'قيمة البيع الفعلية (ر.س)':'الإيجار السنوي المتعاقد عليه (ر.س)'}
          value={isSale?row.price:row.annualRent} onChange={v=>update(i,isSale?'price':'annualRent',v)}/>
        <Field title={isSale?(assetType==='LAND'?'مساحة أرض المقارنة م²':'مساحة البناء الإجمالية للمقارنة م²'):'المساحة التأجيرية للمقارنة م²'}
          value={isSale?(assetType==='LAND'?row.landArea:row.builtArea):row.rentableArea}
          onChange={v=>update(i,isSale?(assetType==='LAND'?'landArea':'builtArea'):'rentableArea',v)}/>
        <Field title="تاريخ الصفقة/العقد" type="date" value={row.date} onChange={v=>update(i,'date',v)}/>
        <Field title="موقع المقارنة (رابط أو إحداثيات)" value={row.location} onChange={v=>update(i,'location',v)} placeholder="24.7,46.7"/>
        <div className="sm:col-span-2 lg:col-span-3">
          <Field title="رابط مصدر الصفقة أو العقد (رابط آمن)" value={row.sourceUrl} onChange={v=>update(i,'sourceUrl',v)} placeholder="https://..."/>
        </div>
      </div>
    </div>)}
    <button type="button" className="mt-3 rounded-lg border border-amber-600 px-3 py-2 text-xs text-amber-100" onClick={()=>setRows(old=>old.length>=15?old:[...old,createRow()])}>{en?'+ Add comparable':'+ إضافة مقارنة'}</button>
  </section>;
}
export default function PropertyMarketLocationPanel({
  districtMonths=null,financialStudy=null,ownerSubject=null,onOwnerSubjectChange=null,onOwnerMarketSummaryChange=null
}) {
  const {locale}=useLocale();
  const english=locale==='en';
  const L=value=>coreMarketLabel(value,locale);
  const money=n=>Number.isFinite(n)?new Intl.NumberFormat(english?'en-US':'ar-SA',{maximumFractionDigits:0}).format(n)+(english?' SAR':' ر.س'):(english?'Not calculable':'غير قابل للحساب');
  const {setSubject:setSessionSubject,link:appraisalLink,invalidateLink}=useAppraisalReviewSession();
  // Keep legacy standalone mounting unchanged, while the owner wizard and
  // detailed market study share one canonical source when controlled by App.
  const [localSubject,setLocalSubject]=useState(createInitialMarketSubject);
  const controlledOwner=ownerSubject!==null&&typeof onOwnerSubjectChange==='function';
  const subject=controlledOwner?ownerSubject:localSubject;
  const setSubject=controlledOwner?onOwnerSubjectChange:setLocalSubject;
  const [assumptions,setAssumptions]=useState({occupancy:'0.9',expenseRatio:'0.20',capRate:'0.075'});
  const [evidenceBoundSubjectKey,setEvidenceBoundSubjectKey]=useState(null);
  const [sales,setSales]=useState(Array.from({length:3},createRow));
  const [rentals,setRentals]=useState(Array.from({length:3},createRow));
  const [projects,setProjects]=useState([blankProject()]);
  const [marketOffers,setMarketOffers]=useState([]);
  const [unitMix,setUnitMix]=useState([]);
  const [leaseComparables,setLeaseComparables]=useState([]);
  const [rentAssumptions,setRentAssumptions]=useState({expenseRatio:'0.20',stabilizedOccupancy:'0.90'});
  const [importedSales,setImportedSales]=useState([]);
  const [importedRentals,setImportedRentals]=useState([]);
  const [importSource,setImportSource]=useState('');
  const [rightsConfirmed,setRightsConfirmed]=useState(false);
  const [importStatus,setImportStatus]=useState('');
  const [publicRecords,setPublicRecords]=useState([]);
  const [publicLoadStatus,setPublicLoadStatus]=useState('');
  const [publicLoadMeta,setPublicLoadMeta]=useState(null);
  const [publicLoading,setPublicLoading]=useState(false);
  const [researchFeeds,setResearchFeeds]=useState(()=>({suhail:toPublicSample(),listings:[],earth:[],national:[]}));
  const [nationalRegister,setNationalRegister]=useState(null);
  const changeNationalRegister=useCallback(register=>{
    setNationalRegister(register);
    setResearchFeeds(f=>({...f,national:register?.records||[]}));
  },[]);
  const [researchSessionEpoch,setResearchSessionEpoch]=useState(0);
  const liveResearchSessionEpoch=useRef(0);
  const updateSupplementalFeed=(feed,rows)=>{
    // Async CSV readers from an unmounted previous study cannot repopulate the current one.
    if(liveResearchSessionEpoch.current!==researchSessionEpoch)return;
    setResearchFeeds(f=>({...f,[feed]:rows}));
  };


  const [bridgeConfirmed,setBridgeConfirmed]=useState(false);
  const [bridgeAssetType,setBridgeAssetType]=useState('');
  const bridgeProposal=useMemo(()=>proposeFinancialToMarketIdentity(financialStudy||{}),[financialStudy]);
  const [message,setMessage]=useState('');
  const [savedDeals,setSavedDeals]=useState([]);
  const [selectedSavedDealId,setSelectedSavedDealId]=useState('');
  const [savedDealStudyStatus,setSavedDealStudyStatus]=useState('');
  const [replaceLinkedStudy,setReplaceLinkedStudy]=useState(false);
  const [linkedStudyBusy,setLinkedStudyBusy]=useState(false);
  const [linkedSaveBusy,setLinkedSaveBusy]=useState(false);
  const [linkedDealIdentityAcknowledged,setLinkedDealIdentityAcknowledged]=useState(false);
  // Each asynchronous read belongs to the current inputs and latest selection.
  // Layout effects revoke old operations before another browser event can run.
  const readIds=useRef({sale:0,rent:0,public:0,restore:0,sidecar:0,dealList:0});
  const readMounted=useRef(true);
  const beginRead=kind=>({kind,id:++readIds.current[kind]});
  const currentRead=token=>readMounted.current&&readIds.current[token.kind]===token.id;
  const revokeReads=(...kinds)=>{for(const kind of kinds)readIds.current[kind]++;};
  useLayoutEffect(()=>{
    readMounted.current=true;
    return ()=>{readMounted.current=false;for(const kind of Object.keys(readIds.current))readIds.current[kind]++;};
  },[]);
  useLayoutEffect(()=>{
    revokeReads('sale','rent');
    setImportStatus('');
  },[subject,importSource,rightsConfirmed,researchSessionEpoch]);
  useLayoutEffect(()=>{
    // Revoking reuse permission or declaring a different source removes the
    // previously imported rows as well as cancelling any outstanding reads.
    setImportedSales([]);setImportedRentals([]);
  },[importSource,rightsConfirmed]);
  useLayoutEffect(()=>{
    revokeReads('public');
    setPublicRecords([]);setPublicLoadMeta(null);setPublicLoadStatus('');
    setPublicLoading(false);
  },[subject.valuationDate,researchSessionEpoch]);
  useLayoutEffect(()=>{
    revokeReads('restore','sidecar');
    setLinkedStudyBusy(false);
  },[subject,assumptions,sales,rentals,projects,marketOffers,unitMix,
    leaseComparables,rentAssumptions,importedSales,importedRentals,
    importSource,rightsConfirmed,selectedSavedDealId,researchSessionEpoch,nationalRegister,researchFeeds]);
  useLayoutEffect(()=>{
    setLinkedDealIdentityAcknowledged(false);setReplaceLinkedStudy(false);
  },[subject,selectedSavedDealId,researchSessionEpoch]);
  useEffect(()=>{setSessionSubject(subject);},[subject,setSessionSubject]);
  const appraisalBinding=useMemo(()=>evaluateBoundReview({subject,link:appraisalLink}),[subject,appraisalLink]);
  const selectedDeal=useMemo(()=>savedDeals.find(deal=>deal.id===selectedSavedDealId)||null,[savedDeals,selectedSavedDealId]);
  const linkedDealNameConflict=Boolean(selectedDeal&&
    String(selectedDeal.name).trim().replace(/\s+/g,' ').toLocaleLowerCase('ar')!==
    String(subject.name).trim().replace(/\s+/g,' ').toLocaleLowerCase('ar'));
  const updateSubject=(key,value)=>setSubject(current=>({...current,[key]:value}));
  const updateAssumption=(key,value)=>setAssumptions(current=>({...current,[key]:value}));
  const studyAsOf=resolveStudyAsOf(subject.valuationDate);
  const asOfMs=studyAsOf.asOf.getTime();
  const allSales=useMemo(()=>[...sales,...importedSales],[sales,importedSales]);
  const allRentals=useMemo(()=>[...rentals,...importedRentals],[rentals,importedRentals]);
  // Editor defaults are not rejected transactions. Keep all original
  // inputs in the calculator and count only entered records for display.
  const enteredSales=allSales.filter(hasEnteredComparable).length;
  const enteredRentals=allRentals.filter(hasEnteredComparable).length;
  const evidenceSubjectKey=useMemo(()=>marketEvidenceSubjectKey(subject),[subject]);
  // Subject binding covers supplementary owner-entered research, not only
  // the canonical sale/rental table. No empty editor defaults count as evidence.
  const hasCompared=useMemo(()=>hasResearchComparables(
    [...allSales,...marketOffers,...leaseComparables],allRentals)||
    unitMix.some(row=>row&&['unitType','unitCount','areaPerUnitSqm'].some(
      k=>String(row[k]??'').trim()!==''))||
    projects.some(row=>row&&['name','location','sourceUrl','impactPct'].some(
      k=>String(row[k]??'').trim()!==''))||
    hasCapturedOwnerResearch(researchFeeds),
  [allSales,allRentals,marketOffers,leaseComparables,unitMix,projects,researchFeeds]);
  // A row must remain attributed to its original subject. Changing name,
  // property interest, classification or parcel identity never transfers an
  // already entered comparable silently to another subject, even at the same
  // coordinates. A deliberate user reconfirmation is required.
  useLayoutEffect(()=>{
    if(!hasCompared){if(evidenceBoundSubjectKey!==null)setEvidenceBoundSubjectKey(null);}
    else if(evidenceBoundSubjectKey===null)setEvidenceBoundSubjectKey(evidenceSubjectKey);
  },[hasCompared,evidenceBoundSubjectKey,evidenceSubjectKey]);
  const evidenceScopeHold=hasCompared&&evidenceBoundSubjectKey!==evidenceSubjectKey;
  const nationalRegisterHold=Boolean(nationalRegister&&nationalRegister.subjectKey!==evidenceSubjectKey);
  const report=useMemo(()=>evaluateMarketStudy({subject,sales:allSales,rentals:allRentals,projects,assumptions,asOf:new Date(asOfMs)}),
    [subject,allSales,allRentals,projects,assumptions,asOfMs]);
  const askingVsExecutedCohorts=useMemo(()=>reviewAskingVsExecuted({
    subject,askingOffers:marketOffers,executedSales:allSales,asOf:new Date(asOfMs),
  }),[subject,marketOffers,allSales,asOfMs]);
  const segmentedMarketRents=useMemo(()=>evaluateUnitMixRents({
    subject,unitMix,leaseComparables,...rentAssumptions,asOf:new Date(asOfMs),
  }),[subject,unitMix,leaseComparables,rentAssumptions,asOfMs]);
  const valuationReadiness=useMemo(()=>auditValuationReadiness({
    subject,report,segmentedRent:segmentedMarketRents,sales:allSales,rentals:allRentals,appraisalReview:appraisalBinding.appraisalReview,asOf:new Date(asOfMs),
  }),[subject,report,segmentedMarketRents,allSales,allRentals,appraisalBinding,asOfMs]);
  const appraisalQuality=useMemo(()=>evaluateAppraisalReportQuality({
    subject,marketReport:report,readiness:valuationReadiness,asOf:new Date(asOfMs),
  }),[subject,report,valuationReadiness,asOfMs]);
  // No single-market-study output is shown as an owner result until the
  // personal research purpose, valuation date, right and name are explicit.
  // Declaring an interest does NOT certify the underlying property right.
  const ownerIdentityGate=useMemo(()=>marketIdentityGate(subject),[subject]);
  // The general whole-property formula does not price a term-limited or
  // otherwise restricted interest. Quarantine all owner-facing figures and
  // results exports even when the user reconfirms the same comparables.
  const interestScopeHold=ownerIdentityGate.issues.includes('SPECIAL_INTEREST_VALUATION_REQUIRED');
  const presentationScopeHold=evidenceScopeHold||interestScopeHold;
  // Read-only bridge; figures come exclusively from the existing governed
  // market engine. A linked appraisal HOLD must never leak stale indications
  // into the simplified result screen.
  const ownerMarketSummary=useMemo(()=>({
    // Prevent old results flashing after a subject edit before React effects run.
    subjectKey:JSON.stringify(subject),
    saleIndicationSar:appraisalBinding.blockExport||!ownerIdentityGate.allow||evidenceScopeHold?null:
      (Number.isFinite(valuationReadiness.preliminaryValueSar)?valuationReadiness.preliminaryValueSar:null),
    annualRentIndicationSar:appraisalBinding.blockExport||!ownerIdentityGate.allow||evidenceScopeHold?null:
      (Number.isFinite(valuationReadiness.newAnnualMarketRentSar)?valuationReadiness.newAnnualMarketRentSar:null),
    status:!ownerIdentityGate.allow?'HOLD_INCOMPLETE_OWNER_IDENTITY':evidenceScopeHold?'HOLD_COMPARABLE_SUBJECT_CHANGED':(valuationReadiness.status||'UNVERIFIED'),
    evidenceScopeHold,
    identityHold:!ownerIdentityGate.allow,
    identityIssues:ownerIdentityGate.issues,
    linkedReviewStatus:appraisalBinding.status,
    blocked:Boolean(appraisalBinding.blockExport),
    eligibleSalesCount:report.eligibleSalesCount,
    eligibleRentalsCount:report.eligibleRentalsCount,
    // Pass through the existing governance gate's reason codes, never
    // synthesize evidence status from the wizard or infer verification.
    issues:[...valuationReadiness.issues],
    notices:[...valuationReadiness.notices],
    rentSource:valuationReadiness.rentSource,
    marketDataIndependentlyVerified:false,
  }),[subject,ownerIdentityGate,evidenceScopeHold,valuationReadiness,appraisalBinding,report]);
  useEffect(()=>{
    if(typeof onOwnerMarketSummaryChange==='function')onOwnerMarketSummaryChange(ownerMarketSummary);
  },[onOwnerMarketSummaryChange,ownerMarketSummary]);
  const coords=extractCoordinates(subject.location);
  const publicNeighborhood=useMemo(()=>deriveDistrictSnapshot(publicRecords,{
    city:subject.city,district:subject.district,
    classification:districtClass(subject.assetType),
    asOf:new Date(asOfMs),
  }),[publicRecords,subject.city,subject.district,subject.assetType,asOfMs]);
  const quarterLabel=value=>{const m=String(value).match(/^([0-9]{4})-Q([1-4])$/);return english?(m?'Q'+m[2]+' '+m[1]:'Historical quarter'):(m?'الربع '+['الأول','الثاني','الثالث','الرابع'][Number(m[2])-1]+L(' من ')+m[1]:'فصل تاريخي');};
  const fetchOpenData=async()=>{
    if(publicLoading)return;
    const token=beginRead('public');
    setPublicLoading(true);setPublicLoadStatus({kind:'OPEN_LOADING'});
    try{
      const data=await readOpenQuarters({asOf:new Date(asOfMs),onProgress:p=>{if(currentRead(token))setPublicLoadStatus({
        kind:p.state==='FETCHING'?'OPEN_FETCHING':p.state==='IMPORTED'?'OPEN_IMPORTED':'OPEN_QUARTER_FAILED',
        params:{quarter:p.quarter,count:p.count},
      });}});
      if(!currentRead(token))return;
      setPublicRecords(data.records);
      setPublicLoadMeta(data);
      setPublicLoadStatus({kind:data.incomplete?'OPEN_PARTIAL':'OPEN_LOADED'});
    }catch(error){
      if(currentRead(token))setPublicLoadStatus({kind:'OPEN_FAILED',params:{code:String(error.message||'NETWORK_FAILED')}});
    }finally{if(currentRead(token))setPublicLoading(false);}
  };

  const updateProject=(i,key,v)=>setProjects(old=>old.map((r,j)=>j===i?{...r,[key]:v}:r));
  const importLocalCsv=async (file,kind)=>{
    if(!file)return;
    const token=beginRead(kind);setImportStatus('');
    try {
      if(file.size>MAX_CSV_BYTES)throw new Error('CSV_SIZE_LIMIT');
      const text=await file.text();
      if(!currentRead(token))return;
      const data=prepareImportCsv(text,{kind,datasetUrl:importSource,rightsConfirmed});
      if(kind==='sale')setImportedSales(data.rows);
      else setImportedRentals(data.rows);
      setImportStatus({kind:'CSV_IMPORTED',params:{count:data.rows.length,skipped:data.skipped}});
    }catch(error){if(currentRead(token))setImportStatus({kind:'CSV_FAILED',params:{code:error.message||'CSV_INVALID'}});}

  };
  const makeResearchInputJson=()=>JSON.stringify({
    kind:'STARTAK_PERSONAL_MARKET_STUDY',subject,assumptions,
    sales:allSales,rentals:allRentals,projects,marketOffers,unitMix,leaseComparables,rentAssumptions,
    nationalResearch:encodeNationalStudyRegister(subject,nationalRegister),
    supplementalResearch:encodeSupplementalStudyRegister(subject,researchFeeds,evidenceBoundSubjectKey),
  });
  const applyResearchStudy=restored=>{
    const restoredRegister=decodeNationalStudyRegister(restored.subject,restored.nationalResearch);
    const restoredSupplemental=decodeSupplementalStudyRegister(restored.subject,restored.supplementalResearch);
    revokeReads('sale','rent','public','restore','sidecar');
    setPublicLoading(false);setLinkedStudyBusy(false);
    // Loading/importing a study is a new review event, even when the identity fields match.
    invalidateLink();
    setSubject(restored.subject);
    setAssumptions(restored.assumptions);
    setSales(restored.sales);
    setRentals(restored.rentals);
    setImportedSales([]);
    setImportedRentals([]);
    setProjects(restored.projects);
    setMarketOffers(restored.marketOffers);
    setUnitMix(restored.unitMix);
    setLeaseComparables(restored.leaseComparables);
    setRentAssumptions(restored.rentAssumptions);
    setPublicRecords([]);setPublicLoadMeta(null);setPublicLoadStatus('');
    // Restored study is a new case context. Quarantine old source imports:
    // the UI must not implicitly carry previous case-specific research across deals.
    setNationalRegister(restoredRegister);
    setResearchFeeds({...restoredSupplemental,national:restoredRegister?.records||[]});
    setEvidenceBoundSubjectKey(marketEvidenceSubjectKey(restored.subject));
    liveResearchSessionEpoch.current++;
    setResearchSessionEpoch(liveResearchSessionEpoch.current);
    setImportSource('');setRightsConfirmed(false);setImportStatus('');
  };
  const refreshCanonicalDeals=async()=>{
    const token=beginRead('dealList');setSavedDealStudyStatus('');
    try{
      const deals=await listCanonicalDeals(createStorageProvider());
      if(!currentRead(token))return;
      setSavedDeals(deals);
      setSelectedSavedDealId(current=>deals.some(x=>x.id===current)?current:'');
      setSavedDealStudyStatus({kind:deals.length?'DEAL_SELECT':'DEAL_NONE'});
    }catch(error){if(currentRead(token))setSavedDealStudyStatus({kind:'DEAL_LIST_FAILED',params:{code:String(error.code||error.message)}});}
  };

  const saveLinkedStudy=async()=>{
    if(linkedSaveBusy)return;
    if(evidenceScopeHold||nationalRegisterHold){setSavedDealStudyStatus({kind:'SIDECAR_SCOPE_HOLD'});return;}
    if(appraisalBinding.blockExport){setSavedDealStudyStatus({kind:'SIDECAR_BLOCKED'});return;}
    if(linkedDealNameConflict){setSavedDealStudyStatus({kind:'SIDECAR_NAME_MISMATCH'});return;}
    if(!selectedSavedDealId){setSavedDealStudyStatus({kind:'DEAL_REQUIRED'});return;}
    if(!linkedDealIdentityAcknowledged){setSavedDealStudyStatus({kind:'IDENTITY_CONFIRM_REQUIRED'});return;}
    const token=beginRead('sidecar');setLinkedSaveBusy(true);
    try{
      const saved=await saveResearchSidecar({
        storage:createStorageProvider(),dealId:selectedSavedDealId,
        studyJson:makeResearchInputJson(),identityConfirmed:linkedDealIdentityAcknowledged,
        overwrite:replaceLinkedStudy,appraisalLink,
      });
      if(!currentRead(token))return;
      setSavedDealStudyStatus({kind:'SIDECAR_SAVED',params:{dealId:saved.dealId}});
      setReplaceLinkedStudy(false);
    }catch(error){
      if(!currentRead(token))return;
      const reason=String(error.code||error.message);
      setSavedDealStudyStatus({kind:reason==='SIDECAR_EXISTS_CONFIRM_OVERWRITE'?'SIDECAR_OVERWRITE_REQUIRED':/^(SAVED_DEAL_INDEX_RECORD_NAME_MISMATCH|SAVED_DEAL_INDEX_DUPLICATE_ID)$/.test(reason)?'SIDECAR_INDEX_CONFLICT':'SIDECAR_SAVE_FAILED',params:{code:reason}});
    }finally{if(readMounted.current)setLinkedSaveBusy(false);}
  };
  const loadLinkedStudy=async()=>{
    if(!selectedSavedDealId){setSavedDealStudyStatus({kind:'DEAL_REQUIRED'});return;}
    const token=beginRead('sidecar');revokeReads('restore');setLinkedStudyBusy(true);
    try{
      const result=await loadResearchSidecar({storage:createStorageProvider(),dealId:selectedSavedDealId});
      if(!currentRead(token))return;
      if(!result.found){setSavedDealStudyStatus({kind:'SIDECAR_NOT_FOUND'});return;}
      applyResearchStudy(result.study);
      setSavedDealStudyStatus({kind:'SIDECAR_RESTORED',params:{dealId:result.dealId}});
      setReplaceLinkedStudy(false);
    }catch(error){if(currentRead(token)){const reason=String(error.code||error.message);setSavedDealStudyStatus({kind:/^(SAVED_DEAL_INDEX_RECORD_NAME_MISMATCH|SAVED_DEAL_INDEX_DUPLICATE_ID)$/.test(reason)?'SIDECAR_INDEX_CONFLICT':'SIDECAR_RESTORE_FAILED',params:{code:reason}});}}
    finally{if(currentRead(token))setLinkedStudyBusy(false);}
  };
  const restoreJson=async file=>{
    if(!file)return;
    const token=beginRead('restore');revokeReads('sidecar');setLinkedStudyBusy(false);setMessage('');
    try{
      if(file.size>MAX_STUDY_BYTES)throw Error('STUDY_SIZE_LIMIT');
      const text=await file.text();
      if(!currentRead(token))return;
      const restored=parsePersonalMarketStudy(text).study;
      applyResearchStudy(restored);
      setMessage({kind:'STUDY_RESTORED'});
    }catch(error){if(currentRead(token))setMessage({kind:'STUDY_RESTORE_FAILED',params:{code:String(error.message||'STUDY_INVALID')}});}
  };
  const exportJson=()=>{
    if(evidenceScopeHold||nationalRegisterHold){setMessage({kind:'STUDY_EXPORT_SCOPE_HOLD'});return;}
    if(interestScopeHold){setMessage({kind:'STUDY_EXPORT_SPECIAL_INTEREST_HOLD'});return;}
    if(valuationReadiness.permittedExport==='HOLD_SOURCE_RECORD_CONFLICT'){setMessage({kind:'STUDY_EXPORT_SOURCE_CONFLICT_HOLD'});return;}
    if(appraisalBinding.blockExport){
      setMessage({kind:'STUDY_EXPORT_BLOCKED'});
      return;
    }
    try {
      const blob=new Blob([JSON.stringify({...JSON.parse(makeResearchInputJson()),
        askingVsExecutedCohorts,segmentedMarketRents,valuationReadiness,appraisalQuality,
        studyAsOf:{date:studyAsOf.date,origin:studyAsOf.origin,issues:studyAsOf.issues},report,
        exportedAt:new Date().toISOString()},null,2)],{type:'application/json'});
      if(blob.size>MAX_STUDY_BYTES)throw Error('STUDY_SIZE_LIMIT');
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='startak-location-market-personal-study.json';
      a.style.display='none';
      document.body.appendChild(a);
      a.click();
      // Do not revoke a blob immediately: asynchronous Chromium downloads
      // may be delayed by other CI tasks or operating-system scheduling.
      setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},60000);
      setMessage({kind:'STUDY_EXPORT_REQUESTED'});
    } catch(error) {
      console.error('STARTAK_PERSONAL_STUDY_EXPORT_ERROR',error);
      setMessage({kind:'STUDY_EXPORT_FAILED',params:{code:String(error?.name||'UNKNOWN')}});
    }
  };
  const latestWindow=L('آخر 365 يومًا من تاريخ الحساب، وليست بالضرورة معاملات نُفذت اليوم');
  return <section dir={english?'ltr':'rtl'} data-testid="location-market-study" className="mt-6 rounded-2xl border border-[#4B607A] bg-[#141F35] p-4 md:p-6 text-slate-100">
    <h2 className="text-lg font-bold text-amber-100">{L('موقع العقار والقيمة السوقية والإيجار المستهدف — دراسة شخصية')}</h2>
    <p className="text-xs text-slate-300 leading-6 mt-2">
      {english
        ? 'Enter an unshortened Google Maps coordinate link or coordinates. This tool does not fetch live executed transactions and uses only manually supplied comparables; outputs are unverified research scenarios.'
        : 'أدخل رابط خرائط جوجل غير المختصر المتضمن إحداثيات العقار أو الإحداثيات مباشرة. هذه الحاسبة لا تجلب معاملات حية تلقائيًا؛ تعالج فقط مقارنات مثبتة المصدر يضيفها المستخدم وتُظهر نتائج سيناريو غير معتمدة.'}
    </p>
    {evidenceScopeHold&&<section role="alert" data-testid="market-evidence-scope-hold" className="mt-3 rounded-xl border border-rose-500 p-3 text-sm">
      <p className="text-rose-200">{english?
        'The property identity changed after market comparables were entered. Previous rows are retained for review, but market figures and valuation-result export are blocked until you confirm they apply to this property. This does not verify their sources.':
        'تغيّرت هوية العقار بعد إدخال مقارنات السوق. بقيت الصفوف للمراجعة، لكن مؤشرات القيمة والإيجار وتصدير نتائج الدراسة محجوبة حتى تؤكد أن المقارنات تخص العقار الحالي. التأكيد لا يوثّق صحة المصادر.'}</p>
      <button type="button" data-testid="market-evidence-subject-reconfirm"
        className="mt-2 min-h-[44px] rounded-lg border border-amber-400 px-3 text-amber-100"
        onClick={()=>setEvidenceBoundSubjectKey(evidenceSubjectKey)}>{english?
          'I reviewed these comparables and confirm they relate to this property':
          'راجعت المقارنات وأؤكد ارتباطها بهذا العقار'}</button>
    </section>}
    <div data-testid="market-financial-identity-bridge" className="mt-4 rounded-xl border border-amber-800 p-3 text-xs">
      <h3 className="font-semibold text-amber-100"><code translate="no">D06</code> — {english?'Optional property identity link from the financial study':'ربط اختياري لهوية العقار من الدراسة المالية'}</h3>
      <p className="mt-2 text-slate-300">
        {english
          ? 'Copying requires your explicit consent and does not authenticate ownership, property type or location. City, district, title and comparables are not copied; all fields remain editable.'
          : 'النقل عند إقرارك فقط، ولا يثبت ملكية العقار أو صحة نوعه أو موقعه. لا تُنقل المدينة أو الحي أو الصك ولا المقارنات؛ وتبقى قابلة للمراجعة والتحرير.'}
      </p>
      <p className="mt-2" data-testid="market-financial-bridge-status">
        {L('حالة النقل:')} <DiagnosticText code={bridgeProposal.status} locale={locale}/>
      </p>
      {bridgeProposal.status==='USER_CONFIRMATION_REQUIRED'&&<>
        <p className="mt-2 text-slate-300">
          {L('الحقول المقترحة:')} {Object.entries(bridgeProposal.subjectPatch).map(([key,value],i)=><React.Fragment key={key}>{i?' | ':''}{({name:english?'Property name':'اسم العقار',landArea:english?'Land area (sqm)':'مساحة الأرض (م²)',builtArea:english?'Built area (sqm)':'مساحة البناء (م²)',rentableArea:english?'Rentable area (sqm)':'المساحة التأجيرية (م²)',assetType:english?'Asset type':'نوع العقار'})[key]} = <span data-user-content translate="no">{String(value)}</span></React.Fragment>)}
        </p>
        {bridgeProposal.assetTypeMustBeSelectedByUser&&<Select
          title="اختر نوع العقار صراحةً؛ لا نستخدم النوع الافتراضي أو اسم المشروع"
          value={bridgeAssetType} onChange={v=>setBridgeAssetType(v)}
          options={assetOptions.filter(x=>x[0]!=='LAND')}/>}
        <label className="mt-2 flex items-center gap-2">
          <input type="checkbox" checked={bridgeConfirmed}
            onChange={e=>setBridgeConfirmed(e.target.checked)} />
          {L('أوافق على نسخ الحقول المقترحة واستبدال قيم هذه الحقول فقط بعد مراجعتها')}
        </label>
        <button type="button" data-testid="market-financial-bridge-apply"
          disabled={!bridgeConfirmed||bridgeProposal.assetTypeMustBeSelectedByUser&&!bridgeAssetType}
          className="mt-2 rounded border border-amber-600 px-3 py-2 disabled:opacity-50"
          onClick={()=>{
            const updated=applyFinancialToMarketIdentity({
              proposal:bridgeProposal,subject,confirmed:bridgeConfirmed,
              selectedAssetType:bridgeAssetType,
            });
            if(updated.status!=='COPIED_USER_CONFIRMED_NOT_VERIFIED'){
              setMessage({kind:'BRIDGE_FAILED',params:{code:updated.status}});return;
            }
            invalidateLink();
            setSubject(updated.subject);
            setBridgeConfirmed(false);
            setMessage({kind:'BRIDGE_COPIED'});
          }}>
          {L('اعتماد نسخ بيانات العقار إلى البحث السوقي')}
        </button>
      </>}
    </div>
    {english&&<p data-testid="market-partial-locale-notice" role="note" className="mt-2 text-xs text-amber-200">
      Identity, selected research panels, appraisal review and evidence quality are translated. Other analytical sections are not fully localized. Original source content retains its original language.
    </p>}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
      <Field title="اسم العقار" value={subject.name} onChange={v=>updateSubject('name',v)} />
      <Select title="غرض دراسة التقييم" value={subject.valuationPurpose}
        onChange={v=>updateSubject('valuationPurpose',v)}
        options={ [['','اختر الغرض'],['ACQUISITION','دراسة شراء أو استحواذ'],['SALE_STUDY','دراسة بيع أو تخارج — بحث غير معتمد'],
         ['PORTFOLIO_REVIEW','مراجعة محفظة أصول'],['RENT_STUDY','دراسة أجرة سوقية'],
         ['FINANCING_REVIEW','مراجعة تمويلية غير رسمية'],['OTHER','دراسة شخصية أخرى']] }/>
      <Field title="تاريخ القيمة المطلوب دراستها" type="date" value={subject.valuationDate}
        onChange={v=>updateSubject('valuationDate',v)}/>
      <Select title="نوع الحق العقاري (يحتاج تحقق)" value={subject.propertyRight}
        onChange={v=>updateSubject('propertyRight',v)}
        options={ [['UNKNOWN','غير متحقق'],['FULL_OWNERSHIP','ملكية كاملة'],['USUFRUCT','حق انتفاع'],
         ['LONG_LEASE','حق تأجير طويل المدة'],['OTHER','حق آخر']] }/>
      <Field title="التصنيف التنظيمي أو الاستعمال المسموح (حسب الدليل)" value={subject.zoningClassification}
        onChange={v=>updateSubject('zoningClassification',v)}/>
      <Select title="حالة المعاينة الفعلية" value={subject.inspectionStatus}
        onChange={v=>updateSubject('inspectionStatus',v)}
        options={ [['NOT_INSPECTED','لم تتم المعاينة'],['REMOTE_ONLY','مراجعة صور أو موقع فقط'],['ON_SITE','تمت معاينة ميدانية — إقرار المستخدم']] }/>
      <Field title="تاريخ المعاينة الميدانية" type="date" value={subject.inspectionDate}
        onChange={v=>updateSubject('inspectionDate',v)}/>
      <Select title="نوع العقار" value={subject.assetType} onChange={v=>updateSubject('assetType',v)} options={assetOptions} testId="market-subject-asset-type"/>
      {subject.assetType==='LAND'&&<Select title="تصنيف الأرض للمقارنات"
        value={subject.landSubtype} onChange={v=>updateSubject('landSubtype',v)}
        options={ [['','اختر حالة الأرض'],['RAW','أرض خام غير مخدومة'],['SERVICED','أرض مخدومة ومخططة'],
         ['RESIDENTIAL','قطعة أرض سكنية'],['COMMERCIAL','قطعة أرض تجارية'],
         ['AGRICULTURAL','أرض زراعية']] }/>}
      <Field title="المدينة" value={subject.city} onChange={v=>updateSubject('city',v)}/>
      <Field title="الحي" value={subject.district} onChange={v=>updateSubject('district',v)}/>
      <div className="md:col-span-2"><Field title="رابط موقع العقار من خرائط جوجل أو الإحداثيات" value={subject.location}
        onChange={v=>updateSubject('location',v)} placeholder="https://www.google.com/maps/@24.7,46.7,17z"/>
        <div className="mt-2 text-xs text-slate-300" data-testid="market-umaps-official-reference">
          <a className="inline-flex min-h-[40px] items-center rounded px-2 underline text-sky-300 hover:text-sky-200"
            href={OFFICIAL_SOURCE_REGISTRY.BALADY_URBAN_MAPS.publicReferenceUrl}
            target="_blank" rel="noopener noreferrer" data-testid="market-open-umaps">
            {L('فتح الخرائط الحضرية الرسمية')}
          </a>
          <span className="ms-2">{L('للمراجعة البلدية اليدوية للاستعمالات والاشتراطات. قد يلزم تسجيل الدخول؛ لا يُرسل الرابط بيانات العقار ولا يُعد العرض اعتمادًا تنظيميًا.')}</span>
        </div>
      </div>
      <Field title="مساحة الأرض (م²)" value={subject.landArea} onChange={v=>updateSubject('landArea',v)}/>
      <Field title="إجمالي المساحات المبنية لكل المباني (م²)" value={subject.builtArea} onChange={v=>updateSubject('builtArea',v)}/>
      <Field title="إجمالي المساحة القابلة للتأجير (م²)" value={subject.rentableArea} onChange={v=>updateSubject('rentableArea',v)}/>
      <Field title="عدد العمائر/المباني" value={subject.buildingCount} onChange={v=>updateSubject('buildingCount',v)}/>
      <Field title="عدد الوحدات (شقق/مكاتب/معارض)" value={subject.unitCount} onChange={v=>updateSubject('unitCount',v)}/>
      <Field title="عدد الأدوار (للتوثيق)" value={subject.floorCount} onChange={v=>updateSubject('floorCount',v)}/>
      {(subject.assetType==='HOTEL')&&<Field title="عدد الغرف والمفاتيح الفندقية" value={subject.roomCount} onChange={v=>updateSubject('roomCount',v)}/>}
      {(['COMMERCIAL_MALL','COMMERCIAL_COMPLEX','MIXED_USE'].includes(subject.assetType))&&<Field title="عدد المحلات والمعارض التجارية" value={subject.shopCount} onChange={v=>updateSubject('shopCount',v)}/>}
      {(['WAREHOUSE','LOGISTICS_PARK','INDUSTRIAL_PROPERTY'].includes(subject.assetType))&&<>
        <Field title="عدد المستودعات أو الوحدات اللوجستية" value={subject.warehouseCount} onChange={v=>updateSubject('warehouseCount',v)}/>
        <Field title="الارتفاع الصافي الداخلي بالمتر" value={subject.clearHeight} onChange={v=>updateSubject('clearHeight',v)}/>
        <Field title="عدد بوابات التحميل والتفريغ" value={subject.loadingDocks} onChange={v=>updateSubject('loadingDocks',v)}/>
      </>}
      <Field title="مواقف السيارات" value={subject.parkingCount} onChange={v=>updateSubject('parkingCount',v)}/>
      <Field title="الإيجار السنوي السابق (مرجع نظامي فقط)" value={subject.historicalAnnualRent} onChange={v=>updateSubject('historicalAnnualRent',v)}/>
      <Select title="تاريخ إشغال/تأجير الوحدة" value={subject.leaseHistory} onChange={v=>updateSubject('leaseHistory',v)}
        options={ [['UNKNOWN','غير معروف'],['PREVIOUSLY_LEASED','سبق تأجيرها'],['FIRST_LEASE','أول تأجير']] }/>
      <Select title="داخل النطاق العمراني للرياض؟" value={subject.urbanBoundary} onChange={v=>updateSubject('urbanBoundary',v)}
        options={ [['UNKNOWN','لم يتم التحقق'],['YES','نعم — بحاجة لإثبات'],['NO','لا']] }/>
    </div>
    <p className="text-xs text-slate-300 mt-3" role="status">
      {coords ? <>{L("الإحداثيات المستخرجة:")} {fixed(coords.lat)}{english?', ':'، '}{fixed(coords.lng)} — <a target="_blank" rel="noopener noreferrer" className="underline text-sky-300"
        href={`https://www.google.com/maps/search/?api=1&query=${coords.lat}%2C${coords.lng}`}>{L("عرض النقطة على الخريطة")}</a></>
        : english?'No coordinates extracted. Short map links are insufficient; open the link and copy the coordinates.':'لم تُستخرج إحداثيات بعد. روابط خرائط جوجل المختصرة لا تكفي؛ افتح الرابط وانسخ الإحداثيات.'}
    </p>
    <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Field title="الإشغال المتوقع ككسر (0.9 = 90%)" value={assumptions.occupancy} onChange={v=>updateAssumption('occupancy',v)} />
      <Field title="مصروفات المالك من الإيراد ككسر" value={assumptions.expenseRatio} onChange={v=>updateAssumption('expenseRatio',v)}/>
      <Field title="معدل الرسملة ككسر" value={assumptions.capRate} onChange={v=>updateAssumption('capRate',v)}/>
    </div>
    <p className="text-xs text-amber-200 mt-2">{L("النسب الموضوعة مبدئيًا أمثلة قابلة للتعديل وليست تقديرات سوقية للحي أو العقار.")}</p>
    <section className="mt-5 rounded-xl border border-slate-600 bg-[#1A2942] p-3" data-testid="public-moJ-research">
      <h3 className="text-sm font-semibold text-amber-100">{L("البحث التلقائي التجريبي في صفقات وزارة العدل المنشورة كبيانات مفتوحة")}</h3>
      <p className="mt-2 text-xs leading-6 text-slate-300">{L("دون اتصال رسمي مباشر أو تسجيل دخول: عند الضغط، تقرأ المنصة ملفات الفصول التاريخية المتاحة")} {OPEN_QUARTERS.map(quarterLabel).join(english?', ':'، ')} {L("من مستودع عام ينسب البيانات الأصلية لوزارة العدل ورخصة البيانات المفتوحة السعودية. البحث يغطي جميع مدن المملكة التي تظهر في الملفات، وليس الرياض وحدها. وبيانات الأحياء والأسعار هنا")} <strong>{L("مؤشر تاريخي للحي")}</strong> {L("وليست صفقات مؤكدة لمجمعات أو فنادق أو أبراج.")}</p>
      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button type="button" data-testid="market-open-data-load" disabled={publicLoading} onClick={fetchOpenData}
          className="min-h-[40px] rounded-lg bg-[#C9A24C] px-4 py-2 text-xs font-semibold text-[#141F35] disabled:opacity-50">
          {publicLoading?L('جارٍ جلب البيانات المفتوحة…'):L('جلب الصفقات المفتوحة الآن وتحليل الحي')}
        </button>
        <a href="https://github.com/civillizard/Saudi-Real-Estate-Data" target="_blank" rel="noopener noreferrer"
          className="min-h-[40px] inline-flex items-center text-xs underline text-sky-200">{L("بيانات وزارة العدل المعاد نشرها — ومعلومات الترخيص")}</a>
      </div>
      <p data-testid="open-data-action-notice" data-diagnostic-content translate="no" className="mt-2 text-xs text-slate-300" role="status">{researchActionText(publicLoadStatus,locale)}</p>
      {publicLoadMeta&&<div className="mt-3 rounded-lg border border-slate-600 p-3 text-xs text-slate-200">
        <p>{L("إجمالي السجلات التي اجتازت سلامة الملف:")} {publicLoadMeta.records.length.toLocaleString(english?'en-US':'ar-SA')}{L("، الفصول المكتملة:")} {publicLoadMeta.sources.map(s=>s.quarter).join(english?', ':'، ')||L('لا شيء')}.
          {publicLoadMeta.incomplete?L(' يوجد نقص في بعض الفصول.'):''}
        </p>
        <p className="mt-2">{L("المدينة:")} <span data-user-content translate="no">{subject.city||L('غير مدخلة')}</span> {L("— الحي:")} <span data-user-content translate="no">{subject.district||L('غير مدخل')}</span></p>
        <p className="mt-2">{L("صفقات الحي المؤهلة حسب التصنيف العام:")} {publicNeighborhood.count}{L("، الوسيط التاريخي المسجل للمتر:")} {money(publicNeighborhood.medianPriceSqm)} {L("/م²")}
          {publicNeighborhood.count<3?L(' — لا توجد مقارنات كافية'):''}.
        </p>
        <p className="mt-2 text-amber-200">{L("لا تُحوَّل مؤشرات الحي تلقائيًا إلى قيمة مجمع سكني أو برج أو فندق؛ قد تتضمن السجلات صفقات أراضٍ مختلفة تمامًا. ولا تعد البيانات أحدث من الفصول المنشورة.")}</p>
        {publicNeighborhood.status==='AMBIGUOUS_REGION'&&<p role="status">{english?'Multiple regions share this city and district. Median withheld.':'المدينة والحي مطابقان لأكثر من منطقة. حُجب الوسيط لحين تحديد المنطقة.'}</p>}
        {publicNeighborhood.count>0&&<p data-testid="district-type-coverage">
          {english?'Missing detailed property type':'صفقات بلا نوع عقاري تفصيلي'} · {publicNeighborhood.typeMissing} / {publicNeighborhood.count}
          {!districtClass(subject.assetType)&&(english?' · All classes, neighborhood context only':' · جميع التصنيفات لسياق الحي فقط')}
        </p>}
        {publicNeighborhood.exclusions&&<p data-testid="district-exclusions" className="mt-2">
          {english?'Excluded rows · Missing reference':'صفوف مستبعدة · مرجع مفقود'} {publicNeighborhood.exclusions.missingReference}
          {english?' · Conflicting reference':' · مرجع متعارض'} {publicNeighborhood.exclusions.conflictingRows}
          {english?' · Single property unconfirmed':' · عدد العقارات غير مثبت بواحد'} {publicNeighborhood.exclusions.notSingle}
          {english?' · Identical duplicate':' · تكرار مطابق'} {publicNeighborhood.exclusions.duplicateRows}
        </p>}
        {!!publicNeighborhood.referenceExamples?.length&&<details className="mt-2">
          <summary className="min-h-[28px] cursor-pointer text-sky-200">{L("عرض أمثلة الصفقات المنشورة مع المصادر")}</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table className="w-full text-xs text-slate-200">
              <thead><tr><th>{L("التاريخ")}</th><th>{L("السعر")}</th><th>{L("المساحة")}</th><th>{L("السعر/م²")}</th><th>{L("المصدر")}</th></tr></thead>
              <tbody>{publicNeighborhood.referenceExamples.map((x,i)=><tr key={i}>
                <td className="px-2 py-2">{x.date}</td><td className="px-2 py-2">{money(x.price)}</td>
                <td className="px-2 py-2">{x.area}</td><td className="px-2 py-2">{money(x.priceSqm)}</td>
                <td className="px-2 py-2"><a className="underline text-sky-200" href={x.sourceUrl} target="_blank" rel="noopener noreferrer">CSV</a></td>
              </tr>)}</tbody>
            </table>
          </div>
        </details>}
        {!studyAsOf.issues.length&&<AvmResearch data={publicLoadMeta} date={studyAsOf.date} en={english}/>}
        {publicLoadMeta.errors.length>0&&<p className="mt-2 text-rose-200">{L("تعذر جلب:")} {publicLoadMeta.errors.map(e=>e.quarter).join(english?', ':'، ')}{L(". المخرجات لا تمثل تغطية كاملة.")}</p>}
      </div>}
    </section>
    <section className="mt-5 rounded-xl border border-slate-600 bg-[#1A2942] p-3" data-testid="public-csv-import">
      <h3 className="text-sm font-semibold text-amber-100">{L("استيراد مقارنات من ملفات بيانات مصرح بها — بدون API")}</h3>
      <p className="mt-2 text-xs leading-6 text-slate-300">{L("يمكن فتح مواقع البيانات العامة، ثم تنزيل ملف CSV مرخص وإدخاله محليًا. لا تسحب المنصة محتوى سهيل أو المؤشرات العقارية آليًا ولا تتجاوز تسجيل الدخول. تُعرض الصفقة كمقارنة منفذة فقط إذا صرّح عمود الحالة بذلك. يُشترط تاريخ، نوع عقار، سعر، مساحة، مصدر، وموقع أو مدينة وحي متطابقان.")}</p>
      <p className="mt-1 text-xs text-amber-200">{L("رؤوس أعمدة CSV المدعومة: نوع العقار، حالة الصفقة، تاريخ الصفقة، قيمة الصفقة أو الإيجار السنوي، المساحة المبنية أو التأجيرية، المدينة، الحي، الإحداثيات، رابط المصدر، رقم الصفقة. يدعم المستورد كذلك أسماء أعمدة إنجليزية مكافئة. لا تُعد إحصاءات متوسط الحي ثلاث صفقات منفذة مستقلة.")}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        <Field title={L("رابط مجموعة البيانات المفتوحة أو المصدر المرخّص (رابط آمن)")} value={importSource}
          onChange={v=>{setImportSource(v);setRightsConfirmed(false);}} placeholder="https://..."/>
        <label className="flex items-center gap-2 text-xs text-slate-200 min-h-[44px]">
          <input className="w-7 h-7 flex-shrink-0" type="checkbox" checked={rightsConfirmed} onChange={e=>setRightsConfirmed(e.target.checked)}/>
          {L("أؤكد أن لي حق استخدام هذه البيانات وإعادة تحليلها")}
        </label>
        <label className="block text-xs text-slate-200">{L("تحميل CSV لصفقات بيع منفّذة")}
          <input className={INPUT+' mt-1'} type="file" accept=".csv,text/csv,text/plain"
            onChange={async e=>{const file=e.target.files?.[0];e.target.value='';await importLocalCsv(file,'sale');}}/>
        </label>
        <label className="block text-xs text-slate-200">{L("تحميل CSV لعقود الإيجار المنفّذة")}
          <input className={INPUT+' mt-1'} type="file" accept=".csv,text/csv,text/plain"
            onChange={async e=>{const file=e.target.files?.[0];e.target.value='';await importLocalCsv(file,'rent');}}/>
        </label>
      </div>
      <p data-testid="market-import-action-notice" data-diagnostic-content translate="no" role="status" className="mt-2 text-xs text-amber-200">{researchActionText(importStatus,locale)}</p>
      <p data-testid="market-import-counts" className="mt-2 text-xs text-slate-300">{L("سجلات البيع المستوردة:")} {importedSales.length} {L("| سجلات الإيجار المستوردة:")} {importedRentals.length}</p>
      <div className="flex gap-3 mt-2">
        <button type="button" className="text-xs text-rose-200 underline min-h-[36px] py-2 px-2"
          onClick={()=>{revokeReads('sale','rent','restore','sidecar');setLinkedStudyBusy(false);setImportedSales([]);setImportedRentals([]);setImportStatus({kind:'CSV_CLEARED'});}}>
          {L("مسح المقارنات المستوردة")}
        </button>
        <a className="text-xs text-sky-200 underline min-h-[36px] inline-flex items-center py-2 px-2" target="_blank" rel="noopener noreferrer"
          href="https://www.moj.gov.sa/ar/opendata/Pages/reports.aspx">{L("تقارير الصفقات العقارية — وزارة العدل")}</a>
      </div>
    </section>
    <div className="mt-5 space-y-4">
      <ComparisonTable title="مقارنات البيع — لإنشاء مؤشر القيمة" kind="sale" rows={sales} setRows={setSales} assetType={subject.assetType}/>
      <ComparisonTable title="مقارنات الإيجار الجديد — مستقل عن الإيجار السابق" kind="rent" rows={rentals} setRows={setRentals} assetType={subject.assetType}/>
    </div>
    <section className="mt-5 rounded-xl border border-slate-700 p-3">
      <h4 className="text-sm font-semibold text-amber-100">{L("المشروعات المحيطة ومحفزات القيمة")}</h4>
      <p className="text-xs text-slate-300 mt-1">{L("أدخل مشروعات موثقة على مسافة 10 كم. لا يطبق أي أثر سعري تلقائي؛ نسبة الأثر افتراض منفصل قد يؤدي إلى احتساب مزدوج إذا انعكس سابقًا في المقارنات.")}</p>
      {projects.map((row,i)=><div key={i} className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border-b border-slate-700 pb-3">
        <Field title="اسم المشروع/المرفق" value={row.name} onChange={v=>updateProject(i,'name',v)}/>
        <Select title="مرحلة المشروع" value={row.status} onChange={v=>updateProject(i,'status',v)}
          options={ [['PLANNED','معلن/مخطط'],['UNDER_CONSTRUCTION','تحت الإنشاء'],['OPERATING','تشغيل فعلي'],['UNKNOWN','غير متحقق']] }/>
        <Field title="رابط موقعه أو إحداثياته" value={row.location} onChange={v=>updateProject(i,'location',v)}/>
        <Field title="رابط مصدر المشروع الرسمي" value={row.sourceUrl} onChange={v=>updateProject(i,'sourceUrl',v)}/>
        <Field title="أثر افتراضي موثق (0.03 = 3%)" value={row.impactPct} onChange={v=>updateProject(i,'impactPct',v)}/>
        {projects.length>1&&<button type="button" onClick={()=>setProjects(old=>old.filter((_,j)=>j!==i))} className="text-xs text-rose-300">{L("حذف المشروع")}</button>}
      </div>)}
      <button type="button" className="mt-3 rounded-lg border border-amber-600 px-3 py-2 text-xs text-amber-100"
        onClick={()=>setProjects(old=>old.length>=10?old:[...old,blankProject()])}>{L("+ إضافة مشروع محيط")}</button>
    </section>
    <div className="mt-5 rounded-xl border border-amber-700/60 bg-[#1B2B43] p-4">
      <h3 className="font-bold text-amber-100">{L("نتيجة الحساب وقت الطلب — ليست تثمينًا مهنيًا")}</h3>
      <p className="text-xs text-slate-300 mt-1">{latestWindow}{L(". وقت الحساب:")} {report.asOf.slice(0,19).replace('T',' ')} {L("بالتوقيت العالمي")}</p>
      {interestScopeHold&&<p data-testid="market-limited-interest-hold" role="alert" className="mt-2 text-xs text-rose-200">{L('المؤشرات العامة محجوبة لهذا الحق: يلزم نموذج متخصص لحق الانتفاع أو الإيجار طويل المدة أو الحق الآخر، مع التحقق من المدة والحقوق والالتزامات.')}</p>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
        <div><span className="text-xs text-slate-400">{L("القيمة التقديرية الحسابية اليوم")}</span><strong data-testid="market-canonical-capital-indication" className="block text-lg">{money(presentationScopeHold?null:valuationReadiness.preliminaryValueSar)}</strong></div>
        <div><span className="text-xs text-slate-400">{L("الإيجار السوقي السنوي المحتمل")}</span><strong data-testid="market-canonical-rent-indication" className="block text-lg">{money(presentationScopeHold?null:valuationReadiness.newAnnualMarketRentSar)}</strong></div>
        <div><span className="text-xs text-slate-400">{L("الإيجار السنوي المتوقع تحصيله بعد الإشغال")}</span><strong className="block text-lg">{money(presentationScopeHold?null:report.expectedCollectedAnnualRentSar)}</strong></div>
        <div><span className="text-xs text-slate-400">{L("مؤشر البيع بالمقارنات")}</span><strong className="block">{money(presentationScopeHold?null:report.saleIndicationSar)}</strong></div>
        <div><span className="text-xs text-slate-400">{L("مؤشر الدخل بالرسملة")}</span><strong className="block">{money(presentationScopeHold?null:report.incomeIndicationSar)}</strong></div>
        <div><span className="text-xs text-slate-400">{L("متوسط الإيجار السوقي لكل وحدة (تقريبي)")}</span><strong className="block">{money(presentationScopeHold?null:report.averageMarketAnnualRentPerUnitSar)}</strong></div>
      </div>
      <p className="mt-2 text-xs text-amber-200">{L("مستوى الثقة:")} {report.confidence==='INVALID_MARKET_INPUT_STRUCTURE'?
        (locale==='en'?'Invalid market-study data; primary indication withheld':'مدخلات الدراسة السوقية غير صالحة؛ القيمة الموحدة محجوبة') :
        report.confidence==='MARKET_CALCULATION_OUT_OF_RANGE'?
        (locale==='en'?'Out-of-range market arithmetic; primary indication withheld':'نتائج حسابية خارج النطاق؛ القيمة السوقية الموحدة محجوبة') :
        report.confidence==='UNRESOLVED_SOURCE_RECORD_CONFLICT'?
        (english?'Unresolved comparable source conflict; combined value withheld':'تعارض غير محسوم في مصادر المقارنات؛ القيمة الموحدة محجوبة') :
        report.confidence==='NO_SUPPORTED_PRIMARY_VALUE'?
        L('لا توجد قيمة أولية مؤهلة') :report.confidence==='UNRECONCILED_METHODS_NO_PRIMARY_VALUE'?
        L('إيقاف النتيجة الموحدة بسبب اختلاف جوهري بين المنهجيات') : L('مؤشر أولي غير متحقق مهنيًا')}.
        {report.specialistReason?L(' يلزم نموذج قطاعي متكامل للأصل المتخصص قبل إنتاج سعر رئيسي.'):''}
      </p>
      {!presentationScopeHold&&report.methodGapPct!==null&&<p className="mt-2 text-xs text-slate-300">
        {L("فارق مؤشري السوق والدخل:")} {report.methodGapPct.toFixed(1)}{L("% من الأكبر؛")}
        {report.materialMethodGap?L(' لا يُسمح باحتساب المتوسط كقيمة واحدة حتى تفسير الفرق ومراجعته.'):L(' للتوثيق والتحقق من ملاءمة المنهجين.')}
      </p>}
      {!presentationScopeHold&&report.saleDispersion&&<p className="mt-1 text-xs text-slate-300">
        {L("مدى أسعار بيع المتر المقبولة:")} {money(report.saleDispersion.min)} {L("إلى")} {money(report.saleDispersion.max)}{L(". الاتساع النسبي للمدى:")} {(report.saleDispersion.spreadToMedian*100).toFixed(1)}{L("% — لا يمثل حد ثقة إحصائيًا.")}
      </p>}
      <p className="text-xs text-slate-300 mt-3">{L("مقارنات البيع المقبولة:")} {report.eligibleSalesCount} {L("من")} {enteredSales} {L("(مستبعد")} {enteredSales-report.eligibleSalesCount}{L(") | عقود الإيجار المقبولة:")} {report.eligibleRentalsCount} {L("من")} {enteredRentals} {L("(مستبعد")} {enteredRentals-report.eligibleRentalsCount}{L(") | مشروعات قريبة بمصدر معلن:")} {report.nearbyProjects.length}</p>
      <p data-testid="market-evidence-district-only" className="text-xs text-slate-300 mt-2">{L("مقارنات بلا إحداثيات للقطعة، قُبلت فقط على أساس تطابق الحي والمدينة: بيع")} {report.districtOnlySalesCount}{L("، إيجار")} {report.districtOnlyRentalsCount}{L(". تقريبي ولا يثبت البعد الحقيقي عن العقار.")}</p>
      <p className="text-xs text-amber-200 mt-2">{L("الأثر الافتراضي للمشروعات على القيمة، منفصل عن الأساس:")} {money(presentationScopeHold?null:report.projectScenarioSar)}{L(". يتطلب إثباتًا مستقلًا لعلاقة التأثير وليس مجرد قرب المشروع.")}</p>
      <p className="text-xs text-rose-200 mt-2">
        {L("الإيجار المسموح نظاميًا: غير محسوب آليًا.")} {report.rentRegulation==='EXISTING_RENT_FREEZE_REQUIRES_EJAR_REVIEW'
          ? L('راجع قيمة آخر عقد إيجار والضوابط الخاصة بالرياض قبل التسعير التعاقدي.')
          : L('يلزم التحقق من النطاق العمراني وتاريخ التأجير وضوابط العلاقة الإيجارية.')}
      </p>
      {!!report.issues.length&&<p data-testid="market-research-issues" role="status" className="mt-2 text-xs text-amber-300">{L("بيانات بحاجة لاستكمال:")} {report.issues.map(x=>['SALE_SOURCE_RECORD_CONFLICT','RENT_SOURCE_RECORD_CONFLICT'].includes(x)?ownerMarketEvidenceGuidance({issues:[x],notices:[]},locale).items[0].description:L(labelMap[x]||x)).join(english?'; ':'؛ ')}.</p>}
      <p className="mt-2 text-xs text-slate-400">{L("بيانات مقارنة يُقر بها المستخدم ولم يُتحقق منها مستقلاً. لا توجد تغذية لحظية مرخّصة متصلة. لا تستعمل هذه النتيجة كتقييم رسمي أو أساس قرار شراء ملزم.")}</p>
    </div>
    <div data-testid="appraisal-market-link-status" data-status={appraisalBinding.status} role="status" className="mt-3 rounded border border-slate-600 p-3 text-xs text-slate-200">
      {L("ربط تدقيق تقرير التقييم بدراسة السوق:")} {appraisalBinding.status==='NOT_LINKED'?L('غير مرتبط — لا يجوز افتراض اعتماد التقرير'):
      appraisalBinding.status==='LINKED_REVIEW_REQUIRED'?L('تم الربط بإقرار المستخدم — مراجعة غير معتمدة'):
      L('HOLD — تعارض تدقيق أو تغيير بيانات الهوية؛ تمنع القيمة الموحدة والتصدير البحثي حتى التسوية')}.
    </div>
    <section data-testid="study-quality-control" className="mt-4 rounded-xl border border-slate-600 bg-slate-950/40 p-4 text-sm">
      <h3 className="font-bold text-amber-100">{english?'Study quality control':'مركز الرقابة وجودة الدراسة'}</h3>
      <p className="my-2">{english?'For review only. Confidence has not been independently measured.':'للمراجعة فقط. لم تُقَس الثقة بصورة مستقلة.'}</p>
      {districtMonths&&!presentationScopeHold&&String(subject.city??"").trim()===districtMonths.city&&String(subject.district??"").trim()===districtMonths.district&&
       <p data-testid="district-month-review" className="mb-2 rounded border border-slate-600 p-2">
        {english?'District commercial context only. Excluded from valuation.':'سياق تجاري للحي فقط. لا يدخل في التقييم.'} <bdi dir="ltr" translate="no" data-user-content="">{districtMonths.period}</bdi> ·
        {english?' Types with matching monthly sums ':' الأنواع المتطابقة شهريًا '}<bdi>{districtMonths.matched} / {districtMonths.total}</bdi> ·
        {english?' Last share below both prior months ':' نسبة الشهر الأخير أقل من سابقيه في '}{districtMonths.lower}
       </p>}
      <ul className="list-disc space-y-1 ps-5">
        {!ownerIdentityGate.allow&&<li>{english?'Review name, purpose, date and property right.':'راجع اسم العقار والغرض والتاريخ والحق العقاري.'}</li>}
        {evidenceScopeHold&&<li>{english?'Reconfirm evidence for the changed property.':'أعد مطابقة الأدلة مع هوية العقار بعد التعديل.'}</li>}
        {appraisalBinding.blockExport&&<li>{english?'Resolve the linked appraisal before export.':'عالج تعارض التقرير المرتبط قبل التصدير.'}</li>}
        {!presentationScopeHold&&<>
          <li>{english?'Eligible sales / leases':'مقارنات البيع والإيجار المؤهلة'} <bdi>{report.eligibleSalesCount} / {report.eligibleRentalsCount}</bdi></li>
          <li>{english?'Excluded sales / leases':'مقارنات البيع والإيجار المستبعدة'} <bdi>{enteredSales-report.eligibleSalesCount} / {enteredRentals-report.eligibleRentalsCount}</bdi></li>
          <li>{english?'Missing or unverified / external review':'ناقص أو غير متحقق منه / يتطلب مراجعة خارجية'} <bdi>{appraisalQuality.missingOrUnverified} / {appraisalQuality.requiresExternalReview}</bdi></li>
          <li data-method-review={appraisalQuality.comparison}>{({
            INCOMPLETE:english?'Market and income indications are both needed to compare methods.':'تحتاج مقارنة المنهجين إلى مؤشري السوق والدخل معًا.',
            CONFLICT:english?'Review inconsistent method inputs.':'راجع تناقض مدخلات المقارنة بين المنهجين.',
            MATERIAL:english?'Explain the material difference before combining methods.':'فسّر الفرق الجوهري قبل الجمع بين المنهجين.',
            WITHIN_LIMIT:english?'The spread is below the materiality threshold.':'الفارق بين المنهجين دون حد الاختلاف الجوهري.'
          })[appraisalQuality.comparison]}</li>
        </>}
      </ul>
    </section>
    {!presentationScopeHold&&<ValuationQualityPanel readiness={valuationReadiness} quality={appraisalQuality} studyAsOf={studyAsOf}/>}
    {!presentationScopeHold&&!studyAsOf.issues.length&&<BuildingComparison en={english} subject={subject} sales={allSales} date={studyAsOf.userSelected?studyAsOf.date:null}/>}
    {subject.assetType==="LAND"&&!presentationScopeHold&&!studyAsOf.issues.length&&<SpatialLandReview key={evidenceSubjectKey+studyAsOf.date} en={english} subject={subject} sales={allSales} date={studyAsOf.date}/> }
    <MarketOfferResearchPanel subject={subject} offers={marketOffers} setOffers={setMarketOffers} asOf={studyAsOf.asOf} subjectScopeHold={presentationScopeHold}/>
    <div className={presentationScopeHold?'hidden':''} aria-hidden={presentationScopeHold}>
    <TransactionCohortAndUnitMixPanel subject={subject} sales={allSales} askingOffers={marketOffers} asOf={studyAsOf.asOf}
       unitMix={unitMix} setUnitMix={setUnitMix} leaseComparables={leaseComparables}
       setLeaseComparables={setLeaseComparables} rentAssumptions={rentAssumptions}
       setRentAssumptions={setRentAssumptions}/>
    </div>
    <div className={presentationScopeHold?'hidden':''} aria-hidden={presentationScopeHold}>
    <ProfessionalComparableReviewPanel key={evidenceSubjectKey} subject={subject} sales={allSales}/>
    </div>
    <CrossMethodEvidencePanel key={evidenceSubjectKey} subject={subject} report={report} resultScopeHold={presentationScopeHold}/>
    <section data-testid="saved-deal-market-study-link"
      className="mt-5 rounded-xl border border-slate-600 bg-[#14263C] p-4">
      <h3 className="text-sm font-semibold text-amber-100">{L("ربط الدراسة البحثية بصفقة محفوظة في STARTAK")}</h3>
      <p className="mt-2 text-xs leading-6 text-slate-300">
        {L("يحفظ هذا المسار نسخة من مدخلات الدراسة كملحق مستقل للصفقة التي تحددها، ولا يعدل أرقام المدخلات المالية الأساسية أو السجل المعياري أو الموافقات. حفظ محلي حسب موفر التخزين المتاح، وقد لا تتاح النسخة من جهاز آخر؛ احتفظ أيضًا بنسخة JSON خاصة.")}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <button type="button" disabled={linkedSaveBusy||linkedStudyBusy} onClick={refreshCanonicalDeals}
          className="min-h-[40px] rounded-lg border border-amber-600 px-3 py-2 text-xs text-amber-100">
          {L("تحديث قائمة الصفقات المحفوظة")}
        </button>
        <label className="text-xs text-slate-300 flex-1 min-w-[220px]">
          {L("اختر الصفقة المراد ربط الدراسة بها (اختيار صريح)")}
          <select className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-600 bg-[#101c30] px-3 py-2"
            aria-label={L("اختيار الصفقة لربط دراسة السوق")}
            value={selectedSavedDealId}
            onChange={e=>{setSelectedSavedDealId(e.target.value);setReplaceLinkedStudy(false);setLinkedDealIdentityAcknowledged(false);}}>
            <option value="">{L("— اختر صفقة محفوظة —")}</option>
            {savedDeals.map(deal=><option data-user-content translate="no" key={deal.id} value={deal.id}>{deal.name} ({deal.id})</option>)}
          </select>
        </label>
      </div>
      {linkedDealNameConflict&&<p data-testid="appraisal-sidecar-name-mismatch" role="alert" className="mt-2 text-xs text-rose-200">{L("لا يمكن حفظ ملحق الدراسة لهذه الصفقة: اسم الصفقة المحفوظة يختلف عن اسم عقار الدراسة. راجع الهوية وصحح الاسم قبل الربط؛ الإقرار وحده لا يثبت ملكية الأصل.")}</p>}
      <label className="mt-3 min-h-[40px] inline-flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" className="h-6 w-6" checked={linkedDealIdentityAcknowledged}
          onChange={e=>setLinkedDealIdentityAcknowledged(e.target.checked)}/>
        {L("أؤكد أن الدراسة تخص العقار نفسه في الصفقة المختارة (إقرار مستخدم وليس تحققًا من الصك).")}
      </label>
      <label className="mt-3 min-h-[40px] inline-flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" className="h-6 w-6" checked={replaceLinkedStudy}
          onChange={e=>setReplaceLinkedStudy(e.target.checked)}/>
        {L("أوافق على استبدال ملحق دراسة محفوظ سابقًا لهذه الصفقة")}
      </label>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" disabled={linkedSaveBusy||linkedStudyBusy||!selectedSavedDealId||!linkedDealIdentityAcknowledged||appraisalBinding.blockExport||linkedDealNameConflict}
          onClick={saveLinkedStudy} className="min-h-[40px] rounded-lg bg-[#C9A24C] px-4 py-2 text-xs font-semibold text-[#141F35] disabled:opacity-50">
          {L("حفظ ملحق الدراسة للصفقة المختارة")}
        </button>
        <button type="button" disabled={linkedSaveBusy||linkedStudyBusy||!selectedSavedDealId}
          onClick={loadLinkedStudy} className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs text-slate-100 disabled:opacity-50">
          {L("استعادة ملحق الدراسة المرتبط")}
        </button>
      </div>
      <p data-testid="market-sidecar-action-notice" data-diagnostic-content translate="no" role="status" className="mt-3 text-xs text-amber-200">{researchActionText(savedDealStudyStatus,locale)}</p>
    </section>
    <div className="flex flex-wrap gap-3 mt-4">
      <button type="button" data-testid="personal-market-study-export" onClick={exportJson} className="rounded-lg bg-[#C9A24C] px-4 py-2 text-xs font-semibold text-[#141F35]">{L("تصدير الدراسة الأولية JSON")}</button>
      <label className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-100">
        {L("استعادة دراسة محفوظة JSON")}
        <input data-testid="personal-market-study-import" aria-label={L("استيراد دراسة STARTAK الشخصية JSON")} className="min-h-[40px] max-w-[220px] text-xs"
          type="file" accept=".json,application/json"
          onChange={async e=>{const f=e.target.files?.[0];e.target.value='';await restoreJson(f);}}/>
      </label>
      <a className="rounded-lg border border-slate-600 px-4 py-2 text-xs text-sky-300" target="_blank" rel="noopener noreferrer" href="https://rei.rega.gov.sa/">{L("المؤشرات العقارية الرسمية")}</a>
      <a className="rounded-lg border border-slate-600 px-4 py-2 text-xs text-sky-300" target="_blank" rel="noopener noreferrer" href="https://www.suhail.ai/">{L("منصة سهيل — جميع مناطق المملكة")}</a>
      <a className="rounded-lg border border-slate-600 px-4 py-2 text-xs text-sky-300" target="_blank" rel="noopener noreferrer" href="https://srem.moj.gov.sa/">{L("الصفقات المسجلة — وزارة العدل")}</a>
      <a className="rounded-lg border border-slate-600 px-4 py-2 text-xs text-sky-300" target="_blank" rel="noopener noreferrer" href="https://opendata.rcrc.gov.sa/">{L("بيانات ومشاريع مدينة الرياض المكانية")}</a>
    </div>
    <ResearchEvidenceFusionPanel subject={subject} feeds={researchFeeds} limitedInterestHold={interestScopeHold} evidenceScopeHold={evidenceScopeHold||nationalRegisterHold}
      asOf={studyAsOf.asOf.toISOString().slice(0,10)}
      marketReport={report} readiness={valuationReadiness}
      publicNeighborhood={publicNeighborhood} publicLoadMeta={publicLoadMeta}
      readinessStatus={valuationReadiness.status}/>
    <ChallengerBenchmarkResearchPanel/>
    <SuhailNationalResearchPanel key={'suhail-'+researchSessionEpoch} initialRecords={researchFeeds.suhail} subjectKey={evidenceSubjectKey} onResearchChange={rows=>updateSupplementalFeed('suhail',rows)}/>
    <SaudiListingSourcesResearchPanel key={'listings-'+researchSessionEpoch} initialRecords={researchFeeds.listings} subjectKey={evidenceSubjectKey} onResearchChange={rows=>updateSupplementalFeed('listings',rows)}/>
    <EarthNationalResearchPanel subject={presentationScopeHold?null:subject} publicRecords={publicRecords} key={'earth-'+researchSessionEpoch} initialRecords={researchFeeds.earth} subjectKey={evidenceSubjectKey} onResearchChange={rows=>updateSupplementalFeed('earth',rows)}/>
    <SaudiNationalIntelligenceSourcesPanel key={'national-'+researchSessionEpoch} subject={subject} initialRegister={nationalRegister} onRegisterChange={changeNationalRegister}/>
    {message&&<p data-testid="market-study-action-notice" data-diagnostic-content translate="no" role="status" className="text-xs text-slate-200 mt-2">{researchActionText(message,locale)}</p>}
  </section>;
}
