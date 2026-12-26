'use strict';
const {assess}=require('./review');
const {check}=require('./investment');
const {moneyAdd:add}=require('../engines/financial/precision');
const {prepareWorkspace}=require('../engines/financial/monthly-workspace');

// Rebuild only the unlevered series. No liabilities, partner cash or reserve pools are shared.
function portfolio(inputs,caseId){
 check(Array.isArray(inputs)&&inputs.length>0&&inputs.length<=32,'SIZE');
 let rent=0;
 const tenants=new Map(),asOf=inputs[0].asOf;
 const assets=inputs.map(x=>{
  const r=assess(x,caseId);
  check(x.asOf===asOf&&r.asset.complete&&!r.holds.includes('COST'),'UNRECONCILED');
  const assetId=x.propertyRef.trim().toLowerCase();
  for(const l of x.leases){
   const id=l.tenant.trim();
   tenants.set(id,add(tenants.get(id)||0,l.rent));rent=add(rent,l.rent);
  }
  return {assetId,reviewHolds:r.holds,sourceRef:r.fingerprint,flow:{id:assetId+'-project',rate:x.discount/100,cf:r.study.project},
   plan:{basis:'UNLEVERED_BEFORE_LISTED_CHARGES',contracts:[],charges:[],units:1}};
 });
 const workspace={schema:'LOCAL_MONTHLY_ASSETS_1',caseId,currency:'SAR',asOf,assets};
 prepareWorkspace(workspace,caseId);
 return {workspace,largestTenant:rent?Math.max(...tenants.values())/rent:null};
}
module.exports={portfolio};
