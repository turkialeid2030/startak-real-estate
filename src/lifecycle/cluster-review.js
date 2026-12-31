'use strict';
const {key}=require('./study-scope');
const {money}=require('../engines/financial/precision');
const {median}=require('../market/instant-market-study');

// Collapse repeated sales inside each project/day first. Give each outer
// group one vote, then swap the axes to expose dependence on the grouping.
function grouped(points,outer,inner,area){
 const groups=new Map();
 for(const row of points){
  const cells=groups.get(row[outer])??new Map();
  const cell=cells.get(row[inner])??[];
  cell.push(row.rate);
  cells.set(row[inner],cell);groups.set(row[outer],cells);
 }
 const rates=Array.from(groups.values(),cells=>median([...cells.values()].map(median))).sort((a,b)=>a-b);
 const n=rates.length,largest=Math.max(0,...Array.from(groups.values(),cells=>
  [...cells.values()].reduce((count,list)=>count+list.length,0)));
 if(n<5)return {count:n,largest,value:null,reason:'thin'};
 const low=rates[Math.ceil(n/4)-1],high=rates[Math.ceil(3*n/4)-1];
 if(high>=2*low)return {count:n,largest,value:null,reason:'wide'};
 return {count:n,largest,value:money(area*median(rates)),reason:null};
}
function clusterReview(x,review,validRef){
 const points=[];
 let missing=0;
 review.checks.forEach((state,i)=>{
  if(state!=='eligible')return;
  const r=x.market.sales[i];
  if(!validRef(r.projectRef)){missing++;return;}
  points.push({project:key(r.projectRef),day:r.date,rate:r.amount/r.area});
 });
 const result={missing,projects:null,days:null,lower:null,upper:null,divergencePct:null,finalValue:null,transactionAuthorized:false};
 if(!review.detailed||review.datedIndication===null)return {...result,reason:'evidence'};
 if(missing)return {...result,reason:'project'};
 const projects=grouped(points,'project','day',x.area);
 const days=grouped(points,'day','project',x.area);
 const reason=projects.reason??days.reason;
 if(reason)return {...result,projects,days,reason};
 const values=[review.datedIndication,projects.value,days.value];
 const lower=Math.min(...values),upper=Math.max(...values);
 const divergencePct=100*(upper-lower)/upper;
 return {...result,projects,days,lower,upper,divergencePct,reason:divergencePct>=10?'unstable':null};
}
module.exports={clusterReview};
