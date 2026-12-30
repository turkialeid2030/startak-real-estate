'use strict';
const {template}=require('../../src/portfolio/field-roster');
const {land}=require('./synthetic-partnership');
const scope={caseId:'SYNTH-C11',asOf:'2026-10-31'};
function sample(){
 const file=template();
 file.caseId=scope.caseId;
 [...file.assets,file.taiba].forEach((row,index)=>{
  const i=index+1;
  Object.assign(row,{propertyRef:'SYNTH-PROPERTY-'+i,title:'Title-'+i,source:'TEST-FILE-'+i,kind:i===23?'land':'commercial',
   use:'TEST-USE',sourceDate:'2026-10-01',asOf:scope.asOf,area:1000,locationEvidence:'TEST-LOCATION',useEvidence:'TEST-USE',
   incomeEvidence:'TEST-INCOME',annualExpensesEvidence:'TEST-COSTS',identityChecked:true,rightsChecked:true,
   actualRef:'CLOSED-'+i,valueRef:'VALUE-'+i});
 });
 file.taiba.scenarioSource='TEST-PLANS';file.taiba.limit=1150;
 file.plans=JSON.parse(land.plans).map(p=>({...p,conflict:false}));
 file.taiba.market={location:'TEST-DISTRICT',right:'TEST-RIGHT',sales:[1000,1005,1010,1015,1020].map((unit,i)=>({
  propertyRef:'COMP-'+i,source:'TRANS-'+i,kind:'sale',date:'2026-09-0'+(i+1),area:1000,amount:unit*1000,
  projectRef:'PROJECT-'+i,saleLocation:'TEST-DISTRICT',saleClass:'land',saleRight:'TEST-RIGHT',saleUse:'TEST-USE',
  knownOn:'2026-09-10',rightsRef:'TEST-CHECK-'+i,rightsOn:'2026-09-12',rightsConfirmed:true,matched:true}))};
 return file;
}
module.exports={scope,sample};
