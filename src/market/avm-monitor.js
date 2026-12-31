'use strict';
// Summarize paired results only. The previous month determined the candidate;
// these holdout diagnostics must never influence that selection.
function monitorMarkets(lab,targets){
 if(!Number.isSafeInteger(targets)||!Number.isSafeInteger(lab.scored)||
  lab.scored<0||targets<lab.scored)throw Error('AVM_COVERAGE');
 let represented=0,eligible=0;
 const rows=lab.markets.map(m=>{
  const {baseline:b,selected:s}=m;
  if(!Number.isSafeInteger(s.count)||s.count<30||b.count!==s.count||
    !Number.isSafeInteger(m.targets)||m.targets<s.count)throw Error('AVM_PAIR');
  represented+=s.count;eligible+=m.targets;
  const issues=[];
  for(const k of ['mapePct','medianApePct','within10Pct']){
   if(!Number.isFinite(b[k])||!Number.isFinite(s[k]))throw Error('AVM_METRIC');
   if(k==='within10Pct'?s[k]<b[k]:s[k]>b[k])issues.push(k);
  }
  return {region:m.region,city:m.city,classification:m.classification,type:m.type,
   targets:m.targets,scored:s.count,coveragePct:100*s.count/m.targets,issues,
   medianChange:s.medianApePct-b.medianApePct,meanChange:s.mapePct-b.mapePct,
   within10Change:s.within10Pct-b.within10Pct};
 });
 if(represented>lab.scored||eligible>targets||eligible-represented>targets-lab.scored)
  throw Error('AVM_SEGMENT_TOTAL');
 const flagged=rows.filter(r=>r.issues.length).sort((a,b)=>b.scored-a.scored);
 return {flagged,marketCount:rows.length,unrepresented:lab.scored-represented,
  coveragePct:targets?100*lab.scored/targets:null,productionAuthorized:false,finalValue:null};
}
module.exports={monitorMarkets};
