'use strict';
// Only the trusted host supplies the scope and specialist packets. No provider calls.
const {assess}=require('../lifecycle/review');
const {reviewFinanceCase}=require('./finance-specialist-review');
const {createHash}=require('node:crypto');
const {assertPlainJson}=require('../validation/plain-json-boundary');
function reviewLifecycle(scope,context,input,packets){
 assertPlainJson({scope,context,input,packets});
 if(scope.propertyRef!==input.propertyRef||scope.asOf!==input.asOf)throw Error('LIFECYCLE_SCOPE');
 const review=assess(input,scope.caseId);
 const finance=reviewFinanceCase(scope,context,[
  {id:'asset-project',cf:review.study.project,rate:input.discount/100},
  {id:'asset-equity',cf:review.study.equity,rate:input.equityDiscount/100}
 ],{loss:0,liquidity:0,preference:0,sponsorShare:0},packets);
 const reviews=finance.reviews.map(r=>{
  const {topic}=review.specialists.find(s=>s.id===r.id);
  const binding=r.binding?createHash('sha256').update(JSON.stringify([scope,review.fingerprint,topic,r.binding])).digest('hex'):null;
  return {...r,topic,binding,reviewHolds:[...review.holds],evidenceAuthenticated:review.evidenceAuthenticated};
 });
 return {review,reviews,decision:review.decision,externalProviderCallAuthorized:false};
}
module.exports={reviewLifecycle};
