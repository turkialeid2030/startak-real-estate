'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createHash}=require('node:crypto');
const {SPECIALIST_ASSETS,specializeUnsupportedValuationCase:review}=require('../../src/app/specialist-live-hold');
const {emptySpecialistReferenceIntake,normalizeSpecialistReferenceIntake,EVIDENCE_TYPES,HOTEL_TYPES,INDUSTRIAL_TYPES}=require('../../src/app/specialist-reference-intake');
const {fingerprintLocalFile,addDocumentHash,assessLocalDocumentManifest:assess,MAX_BYTES}=require('../../src/app/specialist-document-intake');
const {knownBlockerText}=require('../../src/app/institutional-valuation-reason-presentation');
const file=new File(['%PDF-1.7\nsynthetic metadata fixture'],'ignored.pdf',{type:'application/pdf'});
for(const assetClass of SPECIALIST_ASSETS)test('Local inventory retains hold for '+assetClass,async()=>{
 const intake=emptySpecialistReferenceIntake(assetClass);
 intake.asOf='2026-01-31';intake.propertyRef='SYN-PROPERTY';
 for(const type of EVIDENCE_TYPES)intake.evidenceRefs[type]='SYN-'+type;
 for(const assetSubtype of assetClass==='HOSPITALITY'?HOTEL_TYPES:INDUSTRIAL_TYPES){
  intake.assetSubtype=assetSubtype;
  const evidence={specialistIntake:intake};
  const sample={projectId:'SYN',incomePolicy:{valuationDate:'2026-01-30'},classification:{assetClass},institutionalEvidence:evidence};
  for(const type of EVIDENCE_TYPES){
   const entry=await fingerprintLocalFile(file,intake,type);
   assert.equal(entry.sha256Hex,createHash('sha256').update(await file.text()).digest('hex'));
   evidence.specialistDocumentManifest=addDocumentHash(evidence.specialistDocumentManifest,intake,entry,sample);
  }
  const {specialistRoute:route,institutionalDecision:decision}=review(sample,{caseId:'SYN'});
  assert.equal(route.referenceIntake.submittedReferenceCount,9);
  assert.equal(route.documentFingerprintIntake.hashedControlCount,9);
  assert.equal(route.blockers.length,6);
  for(const code of route.blockers)for(const lang of ['ar-SA','en'])assert.ok(knownBlockerText(code,lang));
  assert.equal(decision.readyForInstitutionalDecision,false);
  assert.equal(decision.finalValueSar,null);
  assert.equal(decision.transactionAuthorized,false);
  assert.equal(decision.publicValuationReportExportAuthorized,false);
  assert.ok(!JSON.stringify(evidence).includes('ignored.pdf'));
  assert.equal(assess({...sample,projectId:'ELSEWHERE'}).invalid,true);
  assert.equal(assess({...sample,incomePolicy:{valuationDate:'2026-01-29'}}).invalid,true);
  const e=evidence.specialistDocumentManifest.entries[0];
  for(const patch of [{referenceId:'OTHER'},{sha256Hex:[e.sha256Hex]},{mediaType:[e.mediaType]},{licensedReviewerApproved:true},{bytesStored:true}]){
   const copy=structuredClone(sample);
   Object.assign(copy.institutionalEvidence.specialistDocumentManifest.entries[0],patch);
   assert.equal(assess(copy).invalid,true);
  }
 }
 for(const x of [false,0,null,[]])assert.throws(()=>normalizeSpecialistReferenceIntake({...intake,evidenceRefs:{zoning:x}},assetClass));
 await assert.rejects(fingerprintLocalFile({size:MAX_BYTES+1,type:'application/pdf',arrayBuffer(){throw Error('READ');}},intake,'zoning'),/SIZE/);
 await assert.rejects(fingerprintLocalFile(new File(['not a PDF'],'bad.pdf',{type:'application/pdf'}),intake,'zoning'),/SIGNATURE/);
});
