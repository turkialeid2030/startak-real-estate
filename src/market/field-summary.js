'use strict';
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {wilson95,researchTargets}=require('./field-intervals');
const check=b=>{if(!b)throw Error('FIELD_SUMMARY_INVALID');};
function keys(v,names){
 check(v&&typeof v==='object'&&!Array.isArray(v));
 const fields=names.split(' ');
 check(Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k)));
}
const count=v=>Number.isInteger(v)&&v>=0&&v<=100;
const nonnegative=v=>Number.isFinite(v)&&v>=0;
const eq=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8;
// Only the offline custodian's aggregate. No case rows, labels or authority.
function fieldSummary(s){
 assertPlainJson(s,{maxDepth:4,maxNodes:180});
 if(Object.hasOwn(s,'cohort')){
  const {cohort,...base}=s;
  keys(cohort,'enrollment match');
  check(Object.values(cohort).every(v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)));
  fieldSummary(base);
  return s;
 }
 if(Object.hasOwn(s,'trial')){
  const {trial:t,...base}=s;
  fieldSummary(base);
  keys(t,'nominalPct rank factor calibrated additionalHits originalScoreSar calibratedScoreSar scoreChangeSar fullCoverageOfSample guaranteed');
  const i=s.intervals,c=t.calibrated;
  fieldSummary({...base,intervals:c});
  check(t.nominalPct===90&&t.rank===91&&Number.isFinite(t.factor)&&t.factor>=1&&t.guaranteed===false);
  check(i.count>0&&i.count===c.count&&t.fullCoverageOfSample===(i.count===100));
  check(c.below<=i.below&&c.above<=i.above&&c.meanWidthPctOfActual>=i.meanWidthPctOfActual&&t.additionalHits===c.hits-i.hits);
  if(t.factor===1)check(c.hits===i.hits&&eq(c.meanWidthPctOfActual,i.meanWidthPctOfActual)&&
   t.originalScoreSar===t.calibratedScoreSar&&t.scoreChangeSar===0);
  check(nonnegative(t.originalScoreSar)&&nonnegative(t.calibratedScoreSar)&&eq(t.scoreChangeSar,t.calibratedScoreSar-t.originalScoreSar));
  return s;
 }
 keys(s,'head digest segment coveragePct exclusions metrics targets biasPct within20Count intervals within10Wilson95 direction certified publishableAccuracyClaim independentCustodyVerified');
 check(typeof s.head==='string'&&/^[a-f0-9]{40}$/.test(s.head)&&typeof s.digest==='string'&&/^[a-f0-9]{64}$/.test(s.digest));
 check(s.certified===false&&s.publishableAccuracyClaim===false&&s.independentCustodyVerified===false);
 keys(s.segment,'city district assetType rightType');
 for(const v of Object.values(s.segment))check(typeof v==='string'&&v.trim().length>=2&&v.length<=128&&
  /[\p{L}\p{N}]/u.test(v)&&!/[\p{Cc}\p{Cf}]/u.test(v));
 const {coveragePct:n,metrics:m,intervals:i,direction:d,within20Count:w,exclusions:e}=s;
 keys(d,'over under exact');
 check(count(n)&&Object.values(d).every(count)&&d.over+d.under+d.exact===n&&count(w)&&w<=n);
 check(e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).every(k=>['INSUFFICIENT','CONFLICT','DISPERSION'].includes(k)&&count(e[k])&&e[k]>0));
 check(Object.values(e).reduce((a,b)=>a+b,n)===100);
 if(n){
  keys(m,'count maeSar biasSar mapePct medianApePct within10Count outside10Count within10Pct within20Pct');
  check(m.count===n&&count(m.within10Count)&&m.within10Count>=d.exact&&m.within10Count<=w&&
   m.outside10Count===n-m.within10Count&&eq(m.within10Pct,100*m.within10Count/n)&&eq(m.within20Pct,100*w/n));
  check([m.maeSar,m.mapePct,m.medianApePct].every(nonnegative)&&Number.isFinite(m.biasSar)&&Number.isFinite(s.biasPct)&&
   Math.abs(m.biasSar)<=m.maeSar+1e-8&&Math.abs(s.biasPct)<=m.mapePct+1e-8);
  keys(s.targets,'coverage mean median within10 within20');
  check(Object.entries(researchTargets(m,w)).every(([k,v])=>s.targets[k]===v));
  // With one-sided errors, signed and absolute means have the same magnitude.
  if(!d.under||!d.over){
   const sign=d.under?-1:1;
   check(eq(m.biasSar,sign*m.maeSar)&&(eq(s.biasPct,sign*m.mapePct)||Math.abs(s.biasPct-sign*m.mapePct)<=m.mapePct*1e-13));
   if(d.exact<n)check(sign*m.biasSar>0&&sign*s.biasPct>0);
  }
  // Strict majorities constrain the median, including even-sized subsets.
  for(const [hits,threshold] of [[d.exact,0],[m.within10Count,10],[w,20]]){
   if(hits*2>n)check(m.medianApePct<=threshold+1e-10);
   if(hits*2<n)check(m.medianApePct>=threshold-1e-10);
  }
  check(n*m.mapePct+1e-8>=10*(n-m.within10Count)+10*(n-w));
  if(n===1)check(eq(m.medianApePct,m.mapePct));
  if(m.within10Count===n)check(m.mapePct<=10+1e-10);
  if(w===n)check(m.mapePct<=20+1e-10);
  check(d.exact===n?m.maeSar===0&&m.mapePct===0:m.maeSar>0&&m.mapePct>0);
 }else check(m===null&&s.biasPct===null&&s.targets===null);
 keys(i,'count missing availabilityPct hits below above hitPct hitWilson95 meanWidthPctOfActual');
 check([i.count,i.hits,i.below,i.above,i.missing].every(count)&&i.count+i.missing===100&&i.count===i.availabilityPct&&
  i.hits+i.below+i.above===i.count&&i.count<=n+(e.INSUFFICIENT||0)&&n+i.count>0);
 check(i.count?eq(i.hitPct,100*i.hits/i.count)&&nonnegative(i.meanWidthPctOfActual):i.hitPct===null&&i.meanWidthPctOfActual===null);
 for(const [band,hits,total] of [[s.within10Wilson95,m?.within10Count??0,n],[i.hitWilson95,i.hits,i.count]]){
  const expected=wilson95(hits,total);
  if(!expected){check(band===null);continue;}
  keys(band,'lowPct highPct');
  check(eq(band.lowPct,expected.lowPct)&&eq(band.highPct,expected.highPct));
 }
 return s;
}
module.exports={fieldSummary};
