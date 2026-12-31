'use strict';
// Diagnostic on the original engine's eligible executed leases only. Never
// infer a sampling distribution from a district aggregate or an asking price.
function medianReview(segment){
 if(!segment?.result||!Array.isArray(segment.executed))return null;
 const leases=segment.executed,n=leases.length;
 if(n!==segment.executedCount||n<3||n>500||new Set(leases.map(c=>c.contractRef)).size!==n||
  leases.some(c=>c.status!=='EXECUTED'||!Number.isFinite(c.adjustedRateSar)||c.adjustedRateSar<=0||
   !Number.isFinite(c.rawRateSar)||c.rawRateSar<=0))return null;
 const sort=k=>leases.map(c=>c[k]).sort((a,b)=>a-b);
 const values=sort('adjustedRateSar'),raw=sort('rawRateSar');
 const median=v=>(v[(v.length-1)>>1]+v[v.length>>1])/2;
 // Extremes over all one-deletion medians occur at the two endpoints.
 const sensitivity=[median(values.slice(0,-1)),median(values.slice(1))];
 // Exact two-sided sign interval. Compare the tail to 1/40 without rounding.
 let term=1n,tail=0n,k=0;
 const mass=1n<<BigInt(n);
 while((tail+term)*40n<=mass){
  tail+=term;
  term=term*BigInt(n-k)/BigInt(k+1);
  k++;
 }
 return {n,rawMedian:median(raw),adjustedMedian:median(values),sensitivity,
  interval:k?[values[k-1],values[n-k]]:null,
  independentSamplingVerified:false,transactionAuthorized:false};
}
module.exports={medianReview};
