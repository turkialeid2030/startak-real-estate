'use strict';
const MAX_ASSETS=23;
const LIMIT=12000;
function safe(n){if(!Number.isSafeInteger(n))throw Error('RANGE');return n;}
// Sort by cost ascending, breaking ties by both gains descending. A prior
// state can dominate only if it also matches or beats both gains. Query the
// maximum stress gain at all higher or equal base gains with a Fenwick tree.
function frontier(rows){
 rows.sort((a,b)=>a.cost-b.cost||b.base-a.base||b.stress-a.stress);
 const ranks=new Map([...new Set(rows.map(x=>x.base))].sort((a,b)=>b-a).map((v,i)=>[v,i+1]));
 const peak=new Array(ranks.size+1).fill(-Infinity),kept=[];
 for(const x of rows){
  const rank=ranks.get(x.base);
  let prior=-Infinity;
  for(let i=rank;i;i-=i&-i)prior=Math.max(prior,peak[i]);
  if(prior>=x.stress)continue;
  for(let i=rank;i<peak.length;i+=i&-i)peak[i]=Math.max(peak[i],x.stress);
  kept.push(x);
  if(kept.length>LIMIT)throw Error('COMPLEXITY');
 }
 return kept;
}
// Only combinations with one complete alternative per property are eligible.
// No partial result is returned on exceeding the state bound.
function optimizeCapital(groups,budget){
 if(!Array.isArray(groups)||!groups.length||groups.length>MAX_ASSETS||groups.some(g=>!g.length||g.length>5)||
    !Number.isSafeInteger(budget)||budget<0)throw Error('LIMITS');
 let states=[{cost:0,base:0,stress:0,selected:[]}],examined=0;
 for(const group of groups){
  const rows=[];
  for(const x of states)for(const item of group){
   if(item.holds.length||item.cost>budget-x.cost)continue;
   rows.push({cost:x.cost+item.cost,base:safe(x.base+item.baseDelta),
    stress:safe(x.stress+item.stressDelta),selected:[...x.selected,item]});
  }
  examined+=rows.length;
  states=frontier(rows);
 }
 let best=null;
 for(const x of states){
  const score=Math.min(x.base,x.stress);
  if(!best||score>best.score||score===best.score&&(x.cost<best.cost||x.cost===best.cost&&x.base>best.base))
   best={...x,score,remaining:budget-x.cost};
 }
 return {best,examined};
}
module.exports={optimizeCapital,MAX_ASSETS};
