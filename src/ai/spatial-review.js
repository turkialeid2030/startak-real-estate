'use strict';
const {reviewLifecycle}=require('./lifecycle-review');
const {spatialLandReview,compareEstimate}=require('../market/spatial-land-review');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {sha256Hex}=require('../crypto/sha256');

// Trusted host binds the submitted evidence to one asset, case and valuation day.
function reviewSpatialCase(scope,context,study,packets,evidence){
 assertPlainJson(evidence);
 if(evidence.caseId!==scope.caseId||evidence.propertyRef!==scope.propertyRef||
    evidence.date!==scope.asOf||evidence.tenantId!==scope.tenantId||
    !scope.tenantId||evidence.projectId!==scope.projectId||!scope.projectId)
  throw Error('LAND_SCOPE_MISMATCH');
 const spatial=spatialLandReview(evidence);
 const lifecycle=reviewLifecycle(scope,context,study,packets);
 const comparisons={purchase:compareEstimate(spatial.total,study.price)};
 const reviews=lifecycle.reviews.map(r=>({...r,spatialBinding:r.binding&&spatial.total!==null?
  sha256Hex(JSON.stringify([r.binding,spatial.fingerprint,spatial.avm,spatial.parcel,comparisons])):null}));
 return {...lifecycle,reviews,spatial,comparisons,independentlyVerified:false,transactionAuthorized:false};
}
module.exports={reviewSpatialCase};
