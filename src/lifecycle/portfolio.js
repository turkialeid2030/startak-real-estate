'use strict';
const {key}=require('./study-scope');
const {sha256Hex}=require('../crypto/sha256');
const {assess}=require('./review');
const {check}=require('./investment');
const {moneyAdd:add}=require('../engines/financial/precision');
const {prepareWorkspace}=require('../engines/financial/monthly-workspace');

// Rebuild only the unlevered series. No liabilities, partner cash or reserve pools are shared.
function portfolio(inputs,caseId){
 check(Array.isArray(inputs)&&inputs.length>0&&inputs.length<=32,'SIZE');
 let rent=0;
 const properties=new Set();
 const tenants=new Map(),asOf=inputs[0].asOf;
 const assets=inputs.map(x=>{
  const r=assess(x,caseId);
  check(x.asOf===asOf&&r.asset.complete&&r.reconciliation.balanced&&!r.holds.includes('COST'),'UNRECONCILED');
  const normalized=key(x.propertyRef);
  check(normalized&&!properties.has(normalized),'DUPLICATE_PROPERTY');
  properties.add(normalized);
  // The monthly workspace permits only ASCII identifiers, including the -project suffix.
  const assetId=/^[a-z0-9_-]{1,56}$/.test(normalized)?normalized:'asset-'+sha256Hex(normalized).slice(0,48);
  for(const l of x.leases){
   const id=key(l.tenant);
   tenants.set(id,add(tenants.get(id)||0,l.rent));rent=add(rent,l.rent);
  }
  return {assetId,reviewHolds:r.holds,sourceRef:r.fingerprint,flow:{id:assetId+'-project',rate:x.discount/100,cf:r.study.project},
   plan:{basis:'UNLEVERED_BEFORE_LISTED_CHARGES',contracts:[],charges:[],units:1}};
 });
 const workspace={schema:'LOCAL_MONTHLY_ASSETS_1',caseId,currency:'SAR',asOf,assets};
 const rows=prepareWorkspace(workspace,caseId);
 const largestTenant=rent?Math.max(...tenants.values())/rent:null;
 const combined=rows[rows.length-1];
 const summary={assetCount:assets.length,annualContractRent:rent,largestTenant,
  projectNpv:combined.base.npv,holds:[...new Set(assets.flatMap(a=>a.reviewHolds))],
  transactionAuthorized:false,finalValue:null};
 return {workspace,largestTenant,summary};
}
module.exports={portfolio};
