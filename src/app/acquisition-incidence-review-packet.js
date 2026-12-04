'use strict';
const {prepareAcquisitionIncidenceReview}=require('../migrations/acquisition-incidence-review');
const {buildPersonalFinancialStudy,verifyPersonalFinancialStudy,digest}=require('./personal-financial-study');
// Review-only packet. No storage writes, adoption, or authorization.
function buildAcquisitionIncidenceReviewPacket(args){
 const review=prepareAcquisitionIncidenceReview(args);
 const reportArgs=record=>({mode:record.mode,inputs:record.inputs,assumptionModelVersion:record.assumptionModelVersion||'LEGACY',inputProvenance:record.inputProvenance??null,dealName:record.name||'',generatedAt:new Date(args.recordedAt)});
 const originalReport=buildPersonalFinancialStudy(reportArgs(args.record));
 const proposedReport=buildPersonalFinancialStudy(reportArgs(review.proposedRecord));
 if(!verifyPersonalFinancialStudy(originalReport)||!verifyPersonalFinancialStudy(proposedReport)||originalReport.financial.results!==null||originalReport.financial.error?.code!=='ACQUISITION_INCIDENCE_MIGRATION_REQUIRED')throw Error('INCIDENCE_REVIEW_REPORT_BOUNDARY_FAILED');
 const core={format:'STARTAK_ACQUISITION_INCIDENCE_REVIEW_V1',status:'REVIEW_REQUIRED',review,originalReport,proposedReport,analyticalPreviewOnly:true,automaticAdoption:false,transactionAuthorized:false};
 return {...core,packetHashSha256:digest(core)};
}
module.exports={buildAcquisitionIncidenceReviewPacket};
