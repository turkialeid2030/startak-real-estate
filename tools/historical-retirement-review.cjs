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
// These are related local contracts. File presence is not execution evidence.
const alternatives={
 'LEG-033':['crypto/sha256','historical/decision.test','UTF-8 governance digests only. No streaming API claim.'],
 'LEG-034':['market/private-appraisal-evidence-vault','architecture/run_private_appraisal_vault_versioned_keys_restore','Versioned test keys. No managed key custody.'],
 'LEG-035':['market/custody-review','runtime/custody-review.test','P0-G receipt only. No independent approval of all eight external gates.'],
 'LEG-036':['market/signed-witness-checkpoint','architecture/run_signed_witness_checkpoint','Local receipt verification only.'],
 'LEG-037':['market/custody-review','runtime/custody-review.test','Read-only HTTP handler with injected scope. No deployed gateway, writes or external authentication.'],
 'LEG-038':['market/custody-append-coordinator','architecture/run_custody_append_coordinator','Local append coordination only.'],
 'LEG-039':['market/postgres-custody-store','runtime/run_postgres_custody_store_tests','Simulated pool. No live database recovery.'],
 'LEG-040':['market/custody-review','runtime/custody-review.test','Two of three local endorsements for one issuer. No independently managed root lifecycle.'],
 'LEG-041':['market/signed-restore-inventory','architecture/run_signed_restore_inventory','Inventory verification does not prove witness restart.'],
 'LEG-042':['market/signed-evidence-custody','architecture/run_signed_evidence_custody','Local signed chain only.'],
 'LEG-043':['market/custody-review','runtime/custody-review.test','Pinned witness identity and signed challenge response only. No live service authentication.'],
};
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
  const [source,suite,limitation]=alternatives[id];
  const localSource=source&&'src/'+source+'.js';
  const contractTest=suite&&'tests/'+suite+'.js';
  for(const file of [localSource,contractTest]){
   if(file&&!existsSync(resolve(root,file)))throw Error('LOCAL_CONTRACT_MISSING');
  }
  return {id,path,scope,localSource,contractTest,limitation,requests,missing:requests.filter(k=>missing.has(k)),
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
