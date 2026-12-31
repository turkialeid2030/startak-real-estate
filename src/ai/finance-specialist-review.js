'use strict';
// Trusted local host supplies the authorized case and native packets, never a browser upload.
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {nativeBinding}=require('./specialist-binding');
const {specialists,specialist,candidatesFor}=require('./specialists');
const {reconcileFlows,scenario}=require('../engines/financial/monthly-scenario');
const {overlay}=require('../engines/financial/contractual-overlay');
const {createHash}=require('node:crypto');

function reviewFinanceCase(scope,context,flows,terms,packets,plans={}){
  assertPlainJson({scope,context,flows,terms,packets,plans});
  if(!packets||typeof packets!=='object'||Array.isArray(packets))throw Error('INVALID_PACKETS');
  Object.keys(packets).forEach(specialist);
  const rows=reconcileFlows(flows);
  if(!plans||Array.isArray(plans)||typeof plans!=='object'||
    Object.keys(plans).some(id=>!rows.some(row=>row.id===id)))throw Error('UNKNOWN_PLAN');
  const results=rows.map(row=>{
    const contract=Object.hasOwn(plans,row.id)?overlay(row,plans[row.id]):null;
    return {id:row.id,base:row.base,comparison:row.comparison,contract,
      scenario:scenario(contract?{cf:contract.cf,rate:row.rate}:row,terms)};
  });
  const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const financeHash=digest({scope,flows,terms,plans,results});
  const reviews=specialists.map(({id,engine})=>{
    const entry={id,engine,models:candidatesFor(id).map(model=>model.id)};
    if(!Object.hasOwn(packets,id))return {...entry,state:'MISSING_INPUT'};
    try{
      const nativeHash=nativeBinding({...scope,specialistId:id},{...context,nativePacket:packets[id]});
      return {...entry,state:'LOCAL_REVIEW_ONLY',binding:digest({financeHash,nativeHash,id})};
    }catch{return {...entry,state:'HELD'};}
  });
  return {financeHash,results,reviews,decision:'HOLD_NOT_AUTHORIZED',
    independentlyVerified:false,externalProviderCallAuthorized:false,productionAuthorized:false};
}
module.exports={reviewFinanceCase};
