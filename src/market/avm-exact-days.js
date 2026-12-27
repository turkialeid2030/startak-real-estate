'use strict';
const {median}=require('./instant-market-study');
const {money}=require('../engines/financial/precision');

// Parent fixes location, use, reported type and the earlier observation window.
// Do not let a batch of equal-size transfers on one day dominate the estimate.
function exactDays(points){
 const byArea=new Map();
 for(const {age,area,unit} of points){
  if(!Number.isInteger(age)||age<1||!Number.isFinite(area)||area<=0||
    !Number.isFinite(unit)||unit<=0)throw Error('AVM_INVALID_EARLIER_SALE');
  if(!byArea.has(area))byArea.set(area,new Map());
  const days=byArea.get(area);
  if(!days.has(age))days.set(age,[]);
  days.get(age).push(unit);
 }
 const estimates=new Map();
 for(const [area,days] of byArea){
  if(days.size<10)continue;
  const recent=[...days.keys()].sort((a,b)=>a-b).slice(0,30);
  const rates=recent.map(age=>median(days.get(age)));
  const estimate=money(area*median(rates));
  if(estimate>0)estimates.set(area,Object.freeze({estimate,days:recent.length,
   nearestAge:recent[0],oldestAge:recent[recent.length-1],
   sales:recent.reduce((n,age)=>n+days.get(age).length,0)}));
 }
 return area=>estimates.get(area)??null;
}
module.exports={exactDays};
