'use strict';
const {prepareAcquisitionIncidenceReview}=require('../migrations/acquisition-incidence-review');
const {buildPersonalFinancialStudy,verifyPersonalFinancialStudy,digest}=require('./personal-financial-study');
// Review-only packet. No storage writes, adoption, or authorization.
function buildAcquisitionIncidenceReviewPacket(args){
 // The report path does not evaluate historical assumption overrides. Do not
 // create a seemingly adopted proposal that bypasses that separate gate.
 if(args.record?.assumptionRegistry!=null&&(!Array.isArray(args.record.assumptionRegistry)||args.record.assumptionRegistry.length))throw Object.assign(Error('INCIDENCE_ASSUMPTION_REGISTRY_REVIEW_REQUIRED'),{code:'INCIDENCE_ASSUMPTION_REGISTRY_REVIEW_REQUIRED'});
 const review=prepareAcquisitionIncidenceReview(args);
 const reportArgs=record=>({mode:record.mode,inputs:record.inputs,assumptionModelVersion:record.assumptionModelVersion||'LEGACY',inputProvenance:record.inputProvenance??null,dealName:record.name||'',generatedAt:new Date(args.recordedAt)});
 const originalReport=buildPersonalFinancialStudy(reportArgs(args.record));
 const proposedReport=buildPersonalFinancialStudy(reportArgs(review.proposedRecord));
 if(!verifyPersonalFinancialStudy(originalReport)||!verifyPersonalFinancialStudy(proposedReport)||originalReport.financial.results!==null||originalReport.financial.error?.code!=='ACQUISITION_INCIDENCE_MIGRATION_REQUIRED')throw Error('INCIDENCE_REVIEW_REPORT_BOUNDARY_FAILED');
 const core={format:'STARTAK_ACQUISITION_INCIDENCE_REVIEW_V1',status:'REVIEW_REQUIRED',review,originalReport,proposedReport,analyticalPreviewOnly:true,automaticAdoption:false,transactionAuthorized:false};
 return {...core,packetHashSha256:digest(core)};
}
// Rebuild from the current record and evidence, never trust a supplied packet.
function prepareAcquisitionResearchCopy({args,expectedPacketHash,confirmed,name,id}={}){
 const reject=code=>{throw Object.assign(Error(code),{code});};
 if(confirmed!==true)reject('INCIDENCE_EXPLICIT_COPY_CONFIRMATION_REQUIRED');
 if(typeof name!=='string'||!name.trim()||name.length>160||typeof id!=='string'||!id||id===args?.record?.id)reject('INCIDENCE_COPY_ID_OR_NAME_INVALID');
 const packet=buildAcquisitionIncidenceReviewPacket(args);
 if(packet.packetHashSha256!==expectedPacketHash)reject('INCIDENCE_REVIEW_STALE');
 if(!packet.proposedReport.financial.results)reject('INCIDENCE_REVIEW_CALCULATION_UNAVAILABLE');
 const r=packet.review.proposedRecord;
 // Deliberately a separate analytical copy of inputs, not a migration of the
 // associated operating, valuation, Zakat or other case-specific extensions.
 const record={id,name:name.trim(),mode:r.mode,inputs:r.inputs,savedAt:args.recordedAt,assumptionModelVersion:r.assumptionModelVersion||'LEGACY',inputProvenance:r.inputProvenance};
 if(r.workspaceOrigin || r.provenance) record.workspaceOrigin=require('./workspace-origin').workspaceOrigin(r);
 require('../validation/saved-deal-schema').validateSavedDealRecord(record);
 return {record,packetHashSha256:packet.packetHashSha256,originalPreserved:true,transactionAuthorized:false};
}
module.exports={buildAcquisitionIncidenceReviewPacket,prepareAcquisitionResearchCopy};
