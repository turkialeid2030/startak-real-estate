'use strict';
const {TASK, candidateFor, listResearchCandidates}=require('./real-estate-model-candidates');
const {compareReviews}=require('./offline-model-scoring');
const {FINANCIAL_CHALLENGE:F,EVIDENCE_AND_DOCUMENT_REVIEW:E,
  BOUNDED_HIGH_VOLUME_CLASSIFICATION:C,SOURCE_SUMMARIZATION:S}=TASK;

// The task describes the qualitative review of a native result, never its calculation.
const specialists=Object.freeze([
  ['valuation', F,'التقييم بالرسملة المباشرة','Direct capitalization','calculateDirectCapitalizationIndication'],
  ['market', E,'جودة الصفقات المقارنة','Comparable transactions','evaluateComparableSetQuality'],
  ['investment', F,'التحليل الاستثماري','Investment metrics','calculateInvestmentFinancingMetrics'],
  ['development', F,'جدوى التطوير والقيمة المتبقية','Development residual','calculateDevelopmentResidualLandValue'],
  ['hbu', E,'أفضل وأعلى استخدام','Highest and best use','recordMaximallyProductiveDecision'],
  ['planning', E,'اشتراطات القطعة','Plot feasibility','evaluateGovernedPlotFeasibility'],
  ['auction', F,'المزادات وحدود الاستحواذ','Auction limits','evaluateGovernedAuctionAcquisition'],
  ['title', E,'مطابقة الصك والرفع المساحي','Deed and survey consistency','assessTitleCrossDocumentConsistency'],
  ['contracts', E,'العقود وضوابط الإيجار','Rental regulation','evaluateGovernedRentalRegulation'],
  ['income', F,'الإيراد الإيجاري','Rental income','evaluateGovernedIncomeAssetIntelligence'],
  ['portfolio', F,'تركيز المحفظة','Portfolio concentration','createPortfolioSnapshot'],
  ['financing', F,'مقارنة عروض التمويل','Financing offers','evaluateGovernedFinancingOptions'],
  ['risk', C,'تصنيف مخاطر سيناريوهات الرسملة','Capitalization scenario risk','runCorrelatedMonteCarlo'],
  ['geo', E,'النمو العمراني وسهولة الوصول','Urban growth and access','evaluateGovernedUrbanGrowthAccessibility'],
  ['audit', C,'تصنيف نواقص التقرير','Report conformance','assessReportStandardsConformance'],
  ['report', S,'تلخيص الإفصاحات المالية','Disclosure summary','buildFinancialReportingDisclosurePacket']
].map(([id,task,ar,en,engine])=>Object.freeze({id,task,ar,en,engine})));

function specialist(id){
  const found=specialists.find(s=>s.id===id);
  if(!found)throw Error('UNKNOWN_SPECIALIST');
  return found;
}
function candidatesFor(id){return listResearchCandidates(specialist(id).task);}

// Offline pair selection only. Require matched samples, distinct providers and a
// combined cost bound. If timing is constrained, missing measurements exclude a run.
function pairForReview(id,options){
  const {task}=specialist(id);
  const {runs,maxCostMicros,maxLatencyMs}=options;
  if(!Array.isArray(runs)||!runs.length||runs.some(r=>r.task!==task))throw Error('TASK_MISMATCH');
  if(maxLatencyMs!==undefined&&(!Number.isSafeInteger(maxLatencyMs)||maxLatencyMs<0))throw Error('INVALID_LATENCY');
  const result=compareReviews(options);
  const eligible=result.screenedModelIds.filter(modelId=>{
    const model=candidateFor(modelId);
    const time=runs.find(r=>r.modelId===modelId).latencyMs;
    return !model.preview&&!model.zeroDataRetentionNotAvailableByDefault&&
      (maxLatencyMs===undefined||(Number.isSafeInteger(time)&&time>=0&&time<=maxLatencyMs));
  });
  const hold={externalProviderCallAuthorized:false,productionAuthorized:false,independentlyVerified:false,
    humanReviewRequired:true,transactionAuthorized:false};
  for(const primary of eligible)for(const challenger of eligible){
    if(candidateFor(primary).provider===candidateFor(challenger).provider)continue;
    const cost=id=>result.eligible.find(s=>s.modelId===id).costMicros;
    if(cost(primary)>maxCostMicros-cost(challenger))continue;
    const answers=new Map(runs.find(r=>r.modelId===primary).outputs.map(o=>[o.id,o.answer]));
    const disagreements=runs.find(r=>r.modelId===challenger).outputs.filter(o=>answers.get(o.id)!==o.answer).length;
    return {...hold,status:'OFFLINE_PAIR_ONLY',primary,challenger,disagreements,
      combinedCostMicros:cost(primary)+cost(challenger)};
  }
  return {...hold,status:'ABSTAIN'};
}
module.exports={specialists,specialist,candidatesFor,pairForReview};
