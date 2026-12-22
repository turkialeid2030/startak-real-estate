'use strict';
// STARTAK historical source MANIFEST integrity, not functional equivalence.
// Inspecting a modern anchor path is not proof that legacy valuation, title,
// planning, storage or finance behavior has been transplanted or accredited.
const fs=require('node:fs');
const path=require('node:path');
const EXPECTED_HEADER='id,old,source_blob,versions,domain,modern_anchor,status,inspection,priority,acceptance';
const STATUS={
 MODERN_ANCHOR_EXISTS_PARITY_UNVERIFIED:0,
 RESTORED_SOURCE_PARITY_UNVERIFIED:46,
 OLD_STAGING_CONTRACT_NOT_PRODUCTION_VAULT:10,
 SAFE_RETIREMENT_REVIEW:1,
};
// Explicit reviewed restoration allowlist. Historic blob IDs identify
// source origins, not byte identity or functional parity of modern code.
const RESTORED=Object.freeze(Object.fromEntries(Object.entries({
 "LEG-009":{"path":"src/components/GovernedDecisionOperationsPanel.jsx","sourceBlob":"666e7dd5c42b3ccd317110ad574f82bc50ef9882","modernAnchor":"src/decision-governance/guided-decision-flow.js"},
 "LEG-010":{"path":"src/components/GovernedHumanReviewPanel.jsx","sourceBlob":"1b59b5ad831a6f90a7ec7df703983ce4da4bd6c8","modernAnchor":"src/components/IntegratedCaseReviewPanel.jsx"},
 "LEG-022":{"path":"src/planning/governed-plot-feasibility.js","sourceBlob":"360b9387d053035e7c7cd04c35793e4b409c8beb","modernAnchor":"src/planning/guarded-plot-envelope.js"},
 "LEG-023":{"path":"src/property/governed-title-survey-verification.js","sourceBlob":"3688335d0598060ec5bd95cc8ef5671007592f24","modernAnchor":"src/title-intelligence/cross-document-consistency.js"},
 "LEG-024":{"path":"src/qualification/governed-integration-qualification.js","sourceBlob":"e89e389e3c64dbb4888779c1638e3cdc99f81f10","modernAnchor":"src/qualification/final-engineering-release-candidate.js"},
 "LEG-025":{"path":"src/qualification/independent-release.js","sourceBlob":"1839dde6d09701ff180a47361dea503f9e883b51","modernAnchor":"src/qualification/final-engineering-release-candidate.js"},
 "LEG-028":{"path":"src/release/governed-release-candidate.js","sourceBlob":"48728fe55366f76e5addf22dbab0f8c3d0b5b873","modernAnchor":"src/qualification/final-engineering-release-candidate.js"},
 "LEG-029":{"path":"src/release/private-alpha-operating-mode.js","sourceBlob":"f22f28b251e47fa8f8f0b198e77914b8a4727c0a","modernAnchor":"src/source-intelligence/private-alpha-acquisition-runtime.js"},
 "LEG-032":{"path":"src/residential-income-acquisition/strategic-asset-intelligence.js","sourceBlob":"a890e5ff1fe7e56ba3423384d10b39622a4ab770","modernAnchor":"src/residential-income-acquisition/strategic-evidence-governance.js"},
 "LEG-044":{"path":"src/security/security-qualification-envelope.js","sourceBlob":"e71ac0b2c48dcdebcc9e4efdda1be90b323e743f","modernAnchor":"src/security/security-qualification-evidence.js"},
 "LEG-053":{"path":"src/uat/human-uat-readiness.js","sourceBlob":"05026eba248aa0a08ab0b9f93411d309087ba6c7","modernAnchor":"src/qualification/independent-security-uat-evidence-gate.js"},
 "LEG-026":{"path":"src/qualification/performance-resilience.js","sourceBlob":"b8d0dd612f13f183335e7555251502da8dbb41dd","modernAnchor":"src/qualification/performance-resilience-qualification.js"},
 "LEG-016":{"path":"src/financing/governed-financing-optimization.js","sourceBlob":"db382a78ad46327447273edfe9ed4bdacacef963","modernAnchor":"src/financing/quoted-financing-comparison.js"},
 "LEG-030":{"path":"src/replay/historical-replay-readiness.js","sourceBlob":"a066c7b9e443b832fd5909d49e978f7ccd86562e","modernAnchor":"src/market/appraisal-market-validation.js"},
 "LEG-031":{"path":"src/replay/saudi-historical-cohort.js","sourceBlob":"dc57978c1cca473a50f96c18a58f8762a1f99899","modernAnchor":"src/market/appraisal-market-validation.js"},
 "LEG-005":{"path":"src/app/specialist-document-intake.js","sourceBlob":"5ff016ebd8cc1a57fb953b08cc4ea8ed49deda40","modernAnchor":"src/components/SpecialistDocumentHashPanel.jsx"},
 "LEG-006":{"path":"src/app/specialist-live-hold.js","sourceBlob":"ee4eb137f468f1ae55358356f5f4ca9f57630e81","modernAnchor":"src/components/SpecialistEvidenceReview.jsx"},
 "LEG-007":{"path":"src/app/specialist-reference-intake.js","sourceBlob":"0e17f6d4e2037974a525505303528487778a0433","modernAnchor":"src/components/SpecialistEvidenceIntakePanel.jsx"},
 "LEG-012":{"path":"src/components/SpecialistDocumentHashPanel.jsx","sourceBlob":"8327d18fdd2b617926d08d38027cb00f40049ed1","modernAnchor":"src/components/SpecialistEvidenceReview.jsx"},
 "LEG-013":{"path":"src/components/SpecialistEvidenceIntakePanel.jsx","sourceBlob":"bc621ec0d0c15f7664ae4d28d99f82abc2c5dccc","modernAnchor":"src/components/SpecialistEvidenceReview.jsx"},
 "LEG-004":{"path":"src/app/land-development-institutional-boundary.js","sourceBlob":"032cc2b27214403eeb4bdefcd322455fe76000bc","modernAnchor":"src/components/LandDevelopmentInstitutionalNotice.jsx"},
 "LEG-011":{"path":"src/components/LandDevelopmentInstitutionalNotice.jsx","sourceBlob":"18f38920bb82cc1f761858711f408a488d7d38f4","modernAnchor":"src/app/App.jsx"},
 "LEG-003":{"path":"src/app/institutional-valuation-reason-presentation.js","sourceBlob":"15daddb534d497c6cf58d336b38083630ec51339","modernAnchor":"src/components/ValuationIntelligenceBasePanel.jsx"},
 "LEG-027":{"path":"src/regulation/governed-rental-regulation.js","sourceBlob":"cd3efdad20d6893ff2362776eaf6054d37ce80ec","modernAnchor":"src/regulation/governed-rental-regulation.js"},"LEG-021":{"path":"src/observability/governed-operational-telemetry.js","sourceBlob":"7604689c23453ad5a7a8f96074b50dd1dd59acdb","modernAnchor":"src/observability/governed-operational-telemetry.js"},"LEG-045":{"path":"src/source-intelligence/governed-non-api-acquisition.js","sourceBlob":"b63930d895987b2a046223d1548a110da1d8444e","modernAnchor":"src/source-intelligence/governed-non-api-acquisition.js"},"LEG-046":{"path":"src/source-intelligence/governed-source-operational-readiness.js","sourceBlob":"dd03ed1f042f683d9ed76cc7de240975d1cd251a","modernAnchor":"src/source-intelligence/governed-source-operational-readiness.js"},"LEG-048":{"path":"src/sources/official-source-data-rights-readiness.js","sourceBlob":"cd0224327768834fac911e4cf0dcee40a4b04c35","modernAnchor":"src/sources/official-source-data-rights-readiness.js"},"LEG-049":{"path":"src/sources/saudi-official-source-catalog.js","sourceBlob":"5d1792a564b09394e8934aa284232b4d49ff1fe0","modernAnchor":"src/sources/saudi-official-source-catalog.js"},"LEG-050":{"path":"src/strategy/governed-listing-transparency-amenity-utility.js","sourceBlob":"16c83344ae331ebaa809b10b10a820913c5c0737","modernAnchor":"src/strategy/governed-listing-transparency-amenity-utility.js"},"LEG-057":{"path":"src/valuation-reconciliation/valuation-reconciliation-governance.js","sourceBlob":"0e53c641ad4816cc3ef1984140c995c5d4ae16a4","modernAnchor":"src/valuation-reconciliation/valuation-reconciliation-governance.js"},"LEG-055":{"path":"src/valuation-reconciliation/c3i-c2s-governed-reconciliation.js","sourceBlob":"789f42b0da33a437c68c1ceb647306cbec337c3a","modernAnchor":"src/valuation-reconciliation/c3i-c2s-governed-reconciliation.js"},"LEG-047":{"path":"src/source-intelligence/source-provenance-governance.js","sourceBlob":"21e0c241832b9ea00db5e3c972e860e98caa770e","modernAnchor":"src/source-intelligence/source-provenance-governance.js"},"LEG-056":{"path":"src/valuation-reconciliation/sandbox-valuation-reconciliation-draft.js","sourceBlob":"b2b748172bbf1d315e1a33840daea7c294e20617","modernAnchor":"src/valuation-reconciliation/sandbox-valuation-reconciliation-draft.js"},"LEG-019":{"path":"src/market/governed-policy-shock-comparable-impact.js","sourceBlob":"05d9f7a841063651593b57a23cdb097a881be382","modernAnchor":"src/market/governed-policy-shock-comparable-impact.js"},"LEG-018":{"path":"src/market/governed-market-interpretation.js","sourceBlob":"9710f3bc2788121bb18304500b88c45493062cb0","modernAnchor":"src/market/governed-market-interpretation.js"},"LEG-020":{"path":"src/market/governed-urban-growth-accessibility.js","sourceBlob":"44855f0eabea07939df66c9135868b59f339825c","modernAnchor":"src/market/governed-urban-growth-accessibility.js"},"LEG-052":{"path":"src/strategy/governed-subdivision-merge-review.js","sourceBlob":"a18c4d817bcd0dee3c7fc25010cba5ab10721e69","modernAnchor":"src/strategy/governed-subdivision-merge-review.js"},"LEG-051":{"path":"src/strategy/governed-raw-land-strategic-optionality.js","sourceBlob":"a455f03a423e520a60dbe9f6191205e1306be139","modernAnchor":"src/strategy/governed-raw-land-strategic-optionality.js"},"LEG-017":{"path":"src/income/governed-income-asset-intelligence.js","sourceBlob":"fd8356ba7ab7c152000e5bdb4bc4bdd771900b91","modernAnchor":"src/income/governed-income-asset-intelligence.js"},"LEG-015":{"path":"src/cost/governed-regulatory-carry-cost.js","sourceBlob":"a0396322e5a31c1853be290732ce33271cdf5e9c","modernAnchor":"src/cost/governed-regulatory-carry-cost.js"},"LEG-008":{"path":"src/closing/governed-encumbrance-mortgage-closing.js","sourceBlob":"a032ce47f78eb77e788fec3bd74c1e73736768d8","modernAnchor":"src/closing/governed-encumbrance-mortgage-closing.js"},"LEG-001":{"path":"src/acquisition/governed-auction-acquisition.js","sourceBlob":"372ade6483fb93cbb0cced9ad7977ea49ec419ab","modernAnchor":"src/acquisition/governed-auction-acquisition.js"},"LEG-002":{"path":"src/app/institutional-valuation-decision-boundary.js","sourceBlob":"0476e599eecfeb760c739bad374bea90b3c4a873","modernAnchor":"src/market/valuation-decision-gate.js"},"LEG-014":{"path":"src/cost/depreciation-attribution-gate.js","sourceBlob":"7f5f4ec8709ae9e0a5a73760f701e84e7ee12a83","modernAnchor":"src/valuation-intelligence/cost-approach.js"},"LEG-054":{"path":"src/valuation-intelligence/market-rate-provenance.js","sourceBlob":"b1bcee33c3bb1d0ae59ed8a21b2eb244c2ba9e8b","modernAnchor":"src/market/comparable-provenance-chain.js"}}).map(([id,record])=>[id,Object.freeze(record)])));
const MANIFEST='docs/recovery/STARTAK_RE_HISTORIC_SOURCE_CANDIDATES_20261114.csv';
function fail(reason){throw Error('LEGACY_57_'+reason);}
function csvFields(line){
 const fields=[];let i=0;
 while(i<line.length){
  if(line[i]!=='"')fail('CSV_QUOTING_INVALID');
  i++;let current='',closed=false;
  while(i<line.length){
   if(line[i]!=='"'){current+=line[i++];continue;}
   if(line[i+1]==='"'){current+='"';i+=2;continue;}
   i++;closed=true;break;
  }
  if(!closed)fail('CSV_UNCLOSED_QUOTE');
  fields.push(current);
  if(i===line.length)break;
  if(line[i]!==',')fail('CSV_DELIMITER_INVALID');
  i++;
 }
 return fields;
}
function verifyLegacyManifest(csv,{fileExists}){
 if(typeof csv!=='string'||typeof fileExists!=='function')fail('INPUT_INVALID');
 const lines=csv.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
 if(lines[0]!==EXPECTED_HEADER)fail('HEADER_INVALID');
 if(lines.length!==58)fail('ROW_COUNT_INVALID');
 const seenIds=new Set(),seenOld=new Set(),counts={};
 for(const [index,line] of lines.slice(1).entries()){
  const [id,old,sourceBlob,versions,domain,modernAnchor,status,inspection,priority,acceptance,...extras]=csvFields(line);
  if(extras.length||!id||!old||!sourceBlob||!versions||!domain||
     !status||!inspection||!priority||!acceptance)fail('ROW_INVALID');
  if(id!=='LEG-'+String(index+1).padStart(3,'0')||
     seenIds.has(id)||seenOld.has(old))fail('IDENTITY_INVALID');
  seenIds.add(id);seenOld.add(old);
  if(!/^[a-f0-9]{40}$/i.test(sourceBlob))fail('SOURCE_BLOB_INVALID');
  // Never accept traversal, absolute paths or root dot segments from a
  // purported source manifest, even if the caller uses a real fs.existsSync.
  if(!/^src\/[A-Za-z0-9_./-]+\.(?:js|jsx)$/.test(old)||old.includes('..'))fail('OLD_PATH_NOT_ABSENT_OR_INVALID');
  if(status==='RESTORED_SOURCE_PARITY_UNVERIFIED'){
   if(RESTORED[id]?.path!==old||RESTORED[id]?.modernAnchor!==modernAnchor||!fileExists(old))fail('RESTORED_PATH_MISMATCH');
   if(RESTORED[id].sourceBlob!==sourceBlob)fail('RESTORED_SOURCE_BLOB_MISMATCH');
  }else if(Object.hasOwn(RESTORED,id)||fileExists(old))fail('OLD_PATH_NOT_ABSENT_OR_INVALID');
  if(!Object.hasOwn(STATUS,status))fail('STATUS_UNRECOGNIZED');
  counts[status]=(counts[status]||0)+1;
  if(inspection!=='LEGACY_API_INSPECTED')fail('INSPECTION_INVALID');
  if(!['P0','P1','P2'].includes(priority))fail('PRIORITY_INVALID');
  if(['MODERN_ANCHOR_EXISTS_PARITY_UNVERIFIED','RESTORED_SOURCE_PARITY_UNVERIFIED'].includes(status)){
    if(!/^src\/[A-Za-z0-9_./-]+\.(?:js|jsx)$/.test(modernAnchor)||
       modernAnchor.includes('..')||!fileExists(modernAnchor))
      fail('MODERN_ANCHOR_MISSING');
  }
 }
 for(const [k,count] of Object.entries(STATUS)){
  if((counts[k]??0)!==count)fail('DISPOSITION_COUNT_CHANGED');
 }
 return Object.freeze({
  sourcePaths:57,uniqueSourcePaths:seenOld.size,
  modernAnchorsPresent:(counts.MODERN_ANCHOR_EXISTS_PARITY_UNVERIFIED??0)+counts.RESTORED_SOURCE_PARITY_UNVERIFIED,
  restoredSourcePaths:counts.RESTORED_SOURCE_PARITY_UNVERIFIED,
  oldStagingNotProduction:counts.OLD_STAGING_CONTRACT_NOT_PRODUCTION_VAULT,
  oldCryptoRequiresRetirement:counts.SAFE_RETIREMENT_REVIEW,
  equivalentFeaturesVerified:0, // This check has NO capability/functional authority.
  legallyAuthorizedDeployment:false,
 });
}
if(require.main===module){
 const root=path.resolve(__dirname,'..'),file=path.join(root,MANIFEST);
 const text=fs.readFileSync(file,'utf8');
 const result=verifyLegacyManifest(text,{fileExists:p=>fs.existsSync(path.join(root,p))});
 console.log('LEGACY_57_MANIFEST_INTEGRITY=PASS '+JSON.stringify(result));
}
module.exports={verifyLegacyManifest,MANIFEST,RESTORED};
