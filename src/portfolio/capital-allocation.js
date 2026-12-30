'use strict';
// One mutually exclusive use of capital per asset. No fractional projects,
// cross-subsidies, assumed future sales or expected refinancing proceeds.
function optimizeCapital(groups,budget){
 let best=null,examined=0;
 const selected=[];
 function visit(index,cost,base,stress){
  if(cost>budget)return;
  if(index===groups.length){
   examined++;
   const score=Math.min(base,stress);
   if(!best||score>best.score||score===best.score&&(cost<best.cost||cost===best.cost&&base>best.base)){
    best={score,base,stress,cost,remaining:budget-cost,selected:selected.slice()};
   }
   return;
  }
  for(const item of groups[index]){
   if(item.holds.length||item.cost>budget-cost)continue;
   const a=base+item.baseDelta,b=stress+item.stressDelta;
   if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b))throw Error('RANGE');
   selected.push(item);visit(index+1,cost+item.cost,a,b);selected.pop();
  }
 }
 if(!Array.isArray(groups)||!groups.length||groups.length>8||groups.some(g=>!g.length||g.length>5)||
    !Number.isSafeInteger(budget)||budget<0)throw Error('LIMITS');
 visit(0,0,0,0);
 return {best,examined};
}
module.exports={optimizeCapital};
