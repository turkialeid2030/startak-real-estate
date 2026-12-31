'use strict';
// Descriptive coverage only. The bounds are not a nominal prediction interval.
function wilson95(hits,n){
 if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(hits)||hits<0||hits>n)
  throw Error('FIELD_INVALID_COUNTS');
 if(!n)return null;
 const z=1.959963984540054,p=hits/n,den=1+z*z/n;
 const mid=p+z*z/(2*n),radius=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n);
 return {lowPct:hits===0?0:100*(mid-radius)/den,highPct:hits===n?100:100*(mid+radius)/den};
}
function intervalSummary(rows,total){
 if(!Number.isSafeInteger(total)||total<rows.length||total<=0)throw Error('FIELD_INVALID_COUNTS');
 let below=0,above=0,width=0;
 for(const {low,high,actual} of rows){
  if(![low,high,actual].every(n=>Number.isFinite(n)&&n>0&&n<=1e13)||low>high)
   throw Error('FIELD_INVALID_BOUNDS');
  if(actual<low)below++;
  if(actual>high)above++;
  width+=100*(high-low)/actual;
 }
 const count=rows.length,hits=count-below-above;
 return {count,missing:total-count,availabilityPct:100*count/total,hits,below,above,
  hitPct:count?100*hits/count:null,hitWilson95:wilson95(hits,count),
  meanWidthPctOfActual:count?width/count:null};
}
function researchTargets(metrics,within20Count){
 if(!metrics)return null;
 return {coverage:metrics.count>=90,mean:metrics.mapePct<=10,median:metrics.medianApePct<=7,
  within10:metrics.within10Count*10>=8*metrics.count,within20:within20Count*10>=9*metrics.count};
}
module.exports={wilson95,intervalSummary,researchTargets};
