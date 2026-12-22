'use strict';
// Audits only completeness of the public, source-index manifest.
// Does NOT close any historical feature parity, source authenticity,
// protected fixture/UAT, vendor licensing or production environment gate.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {verifyLegacyManifest,MANIFEST}=require('../../tools/verify-legacy-57-manifest.cjs');
const root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,MANIFEST),'utf8');
const exists=p=>fs.existsSync(path.join(root,p));
const good=verifyLegacyManifest(source,{fileExists:exists});
assert.equal(good.sourcePaths,57);
assert.equal(good.uniqueSourcePaths,57);
assert.equal(good.modernAnchorsPresent,46);
assert.equal(good.restoredSourcePaths,35);
assert.equal(good.oldStagingNotProduction,10);
assert.equal(good.oldCryptoRequiresRetirement,1);
assert.equal(good.equivalentFeaturesVerified,0);
assert.equal(good.legallyAuthorizedDeployment,false);
const rejects=(text,code)=>assert.throws(
 ()=>verifyLegacyManifest(text,{fileExists:exists}),
 new RegExp('LEGACY_57_'+code));
rejects(source.replace('"LEG-001"','"LEG-002"'),'IDENTITY_INVALID');
rejects(source.replace('372ade6483fb93cbb0cced9ad7977ea49ec419ab','bad-sha'),
 'SOURCE_BLOB_INVALID');
const legacyRow=source.split('\n').find(x=>x.startsWith('"LEG-009",'));
assert.ok(legacyRow);
rejects(source.replace(legacyRow,legacyRow.replace('"src/decision-governance/guided-decision-flow.js"','"src/missing-research-anchor.js"')),'MODERN_ANCHOR_MISSING');
rejects(source.replace('MODERN_ANCHOR_EXISTS_PARITY_UNVERIFIED',
 'UNJUSTIFIED_PARITY_CERTIFIED'),'STATUS_UNRECOGNIZED');
rejects(source.replace('src/acquisition/governed-auction-acquisition.js',
 '../outside/source.js'),'OLD_PATH_NOT_ABSENT_OR_INVALID');
rejects(source.trimEnd().split(/\r?\n/).slice(0,-1).join('\n'),'ROW_COUNT_INVALID');
assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>
 p==='src/components/GovernedDecisionOperationsPanel.jsx'||exists(p)}),
 /LEGACY_57_OLD_PATH_NOT_ABSENT_OR_INVALID/);
assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>p!=='src/app/institutional-valuation-decision-boundary.js'&&exists(p)}),/LEGACY_57_RESTORED_PATH_MISMATCH/);
rejects(source.replace('"LEG-002","src/app/institutional-valuation-decision-boundary.js"','"LEG-002","src/app/unrelated.js"'),'RESTORED_PATH_MISMATCH');
rejects(source.replace('372ade6483fb93cbb0cced9ad7977ea49ec419ab','f'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');
const auctionRow=source.split('\n').find(x=>x.startsWith('"LEG-001",'));
const changedAnchor=auctionRow.replace(',"src/acquisition/governed-auction-acquisition.js","RESTORED_SOURCE_PARITY_UNVERIFIED"',',"src/residential-income-acquisition/acquisition-basis.js","RESTORED_SOURCE_PARITY_UNVERIFIED"');
assert.notEqual(auctionRow,changedAnchor);
rejects(source.replace(auctionRow,changedAnchor),'RESTORED_PATH_MISMATCH');
assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>p!=='src/acquisition/governed-auction-acquisition.js'&&exists(p)}),/LEGACY_57_RESTORED_PATH_MISMATCH/);
assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>p!=='src/regulation/governed-rental-regulation.js'&&exists(p)}),/LEGACY_57_RESTORED_PATH_MISMATCH/);
rejects(source.replace('cd3efdad20d6893ff2362776eaf6054d37ce80ec','a'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');


rejects(source.replace('15daddb534d497c6cf58d336b38083630ec51339','d'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');
assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>p!=='src/app/institutional-valuation-reason-presentation.js'&&exists(p)}),/LEGACY_57_RESTORED_PATH_MISMATCH/);

for(const [file,blob] of [
 ['src/app/land-development-institutional-boundary.js','032cc2b27214403eeb4bdefcd322455fe76000bc'],
 ['src/components/LandDevelopmentInstitutionalNotice.jsx','18f38920bb82cc1f761858711f408a488d7d38f4']
]){
 rejects(source.replace(blob,'a'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');
 assert.throws(()=>verifyLegacyManifest(source,{fileExists:p=>p!==file&&exists(p)}),file.endsWith(".jsx")?/LEGACY_57_MODERN_ANCHOR_MISSING/:/LEGACY_57_RESTORED_PATH_MISMATCH/);
}
const {assessLandDevelopmentInstitutionalBoundary:assessLand}=require('../../src/app/land-development-institutional-boundary');
for(const mode of ['building',null,undefined])assert.equal(assessLand({mode}),null);
for(let i=0;i<8;i++){
 const state=assessLand({mode:'land',sourceApproval:Boolean(i&1),methodReady:Boolean(i&2),reportApproval:Boolean(i&4)});
 assert.ok(Object.isFrozen(state)&&Object.isFrozen(state.blockers));
 assert.equal(state.blockers.length,4);
 assert.equal(state.certifiedValuationSar,null);
 for(const flag of ['professionallyApproved','transactionAuthorized','readyForInstitutionalDecision','officialReportExportAuthorized'])assert.equal(state[flag],false);
}
console.log('LAND_HOLD combinations=8 reasons=4');
for(const blob of ["5ff016ebd8cc1a57fb953b08cc4ea8ed49deda40", "ee4eb137f468f1ae55358356f5f4ca9f57630e81", "0e17f6d4e2037974a525505303528487778a0433", "8327d18fdd2b617926d08d38027cb00f40049ed1", "bc621ec0d0c15f7664ae4d28d99f82abc2c5dccc"]){
 assert.ok(source.includes(blob));
 rejects(source.replace(blob,'e'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');
}
for(const blob of ['b8d0dd612f13f183335e7555251502da8dbb41dd','db382a78ad46327447273edfe9ed4bdacacef963','a066c7b9e443b832fd5909d49e978f7ccd86562e','dc57978c1cca473a50f96c18a58f8762a1f99899']){
 rejects(source.replace(blob,'e'.repeat(40)),'RESTORED_SOURCE_BLOB_MISMATCH');
}
console.log('LEGACY_57_MANIFEST_INTEGRITY=PASS rows=57 modern_anchors=46 restored_unqualified=35 old_staging=10 safe_retire=1 parity_unverified=true land_restoration_negatives=4');
