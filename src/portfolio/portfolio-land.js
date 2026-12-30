'use strict';
const {scope,scenario}=require('../lifecycle/academy');
const {digits}=require('../income/acquisition-financing');
const {MAX_ASSETS}=require('./capital-allocation');
// Land is a separate acquisition study. Its hypothetical rent, price and
// terminal proceeds never enter the observed portfolio or its free cash.
function landStudy(items,land,key){
 if(land===undefined)return null;
 if(items.length>=MAX_ASSETS)throw Error('SIZE');
 if(!/^\d{1,10}(\.\d{1,2})?$/.test(digits(land.area))||land.limit&&!/^\d{1,10}(\.\d{1,2})?$/.test(digits(land.limit)))throw Error('LAND');
 const title=key(land.title),property=key(land.propertyRef);
 if(items.some(a=>a.title===title||key(a.property)===property))throw Error('LAND_DUPLICATE');
 const x={...land,asOf:items[0].asOf,kind:'land',area:Number(digits(land.area)),discount:12,limit:Number(digits(land.limit??''))};
 if(scope(x).length)throw Error('LAND');
 let plans;
 try{plans=JSON.parse(land.plans);}catch{return {property,issues:['PLANS'],plans:[]};}
 if(!Array.isArray(plans)||plans.length!==5)return {property,issues:['PLANS'],plans:[]};
 const ids=plans.map(p=>typeof p?.name==='string'&&p.name.trim()?key(p.name):null);
 const rows=plans.map((p,i)=>{
  if(typeof p?.method!=='string'||!ids[i]||ids.indexOf(ids[i])!==ids.lastIndexOf(ids[i]))return {issues:['NAME']};
  const results=[1200,1000].map(price=>scenario(x,p,price));
  const issues=[...new Set(results.flatMap(r=>r.issues))];
  return {name:p.name,method:p.method,issues,results:issues.length?[]:results};
 });
 return {property,title,excludedFromCash:true,plans:rows,issues:rows.some(x=>x.issues.length)?['DATA']:[]};
}
module.exports={landStudy};
