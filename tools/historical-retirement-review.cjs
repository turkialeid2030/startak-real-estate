'use strict';
// Evidence routing only. Matching local metadata is never an authorization.
const {execFileSync}=require('node:child_process');
const {readFileSync,existsSync}=require('node:fs');
const {resolve}=require('node:path');
const {MANIFEST,verifyLegacyManifest}=require('./verify-legacy-57-manifest.cjs');
const root=resolve(__dirname,'..');
const custody='Q05:encryptedVaultCustody',identity='Q05:identityRbacIsolation';
const recovery='Q08:independentRecoveryDrill',dr='Q05:penetrationAndDrReport';
const controls=[
 ['Browser replacement and owner retirement decision', 'Q12:scopeAndRollbackPolicy','Q08:realDeviceAccessibility'],
 ['Tenant-bound storage and managed key rotation',custody,identity],
 ['External custody approval and accountable reviewer',custody,'Q12:signedDecisionMinutes'],
 ['Independent witness receipts and continuity',custody,dr],
 ['Authorized gateway identity and tenant separation',identity,custody],
 ['End-to-end custody and restoration exercise',custody,recovery],
 ['Durable transactional storage and backup recovery',custody,recovery],
 ['Quorum governance and issuer lifecycle',identity,custody],
 ['Witness restart continuity and recovery timing',dr,recovery],
 ['Document custody and signed inventory reconciliation',custody,recovery],
 ['Witness service identity and role separation',identity,dr],
];
function retirementReview(report,revision){
 if(!report||report.checkoutHead!==revision||!/^[a-f0-9]{40}$/.test(revision)||
    !Array.isArray(report.missingEvidenceIds))throw Error('REVIEW_REVISION_OR_REPORT');
 const csv=readFileSync(resolve(root,MANIFEST),'utf8');
 verifyLegacyManifest(csv,{fileExists:p=>existsSync(resolve(root,p))});
 const missing=new Set(report.missingEvidenceIds);
 const items=controls.map(([scope,...requests],index)=>{
  const id='LEG-0'+(33+index);
  const line=csv.split(/\r?\n/).find(r=>r.startsWith('"'+id+'",'));
  const path=line.split('"')[3];
  if(!line.includes(index===0?'"SAFE_RETIREMENT_REVIEW"':'"OLD_STAGING_CONTRACT_NOT_PRODUCTION_VAULT"')||
     existsSync(resolve(root,path)))throw Error('RETIREMENT_BOUNDARY');
  return {id,path,scope,requests,missing:requests.filter(k=>missing.has(k)),
   disposition:index===0?'OWNER_REVIEW_REQUIRED':'STAGING_EXCLUDED',functionalParity:false};
 });
 return {revision,items,decision:'HOLD',custodyCertified:false,retirementApproved:false,productionAuthorized:false};
}
module.exports={retirementReview};
if(require.main===module){
 const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const report=JSON.parse(execFileSync(process.execPath,['tools/qualification-program-report.js'],{cwd:root,encoding:'utf8'}));
 console.log(JSON.stringify(retirementReview(report,revision),null,2));
}
