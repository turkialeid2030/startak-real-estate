'use strict';
const {property,policy}=require('./synthetic-portfolio');
const {reviewProperty}=require('../../src/income/multi-tenant-review');
const {reviewAsset}=require('../../src/income/asset-performance');
const {captureAsset}=require('../../src/portfolio/asset-capital');
const {remember}=require('../../src/portfolio/portfolio-archive');
const land={propertyRef:'TEST-LAND',title:'TEST-LAND-TITLE',use:'STORAGE',source:'TEST-SOURCE',sourceDate:'2026-10-31',
 scenarioSource:'TEST-PLANS',area:'1000',limit:'1150',plans:JSON.stringify(['lease','pallet','sale','lease','pallet'].map((method,i)=>({
  method,basis:'TEST-'+i,name:'OPTION-'+i,capacity:100,rate:30,occupancy:90,expenses:10,delay:0,works:300+i*100,reserve:50,months:12,exit:1400000})))};
function partnership(i){
 const f=property(i),bank=f.payload.bankRentStatement;
 bank.accountRef='SYNTH-POOL';
 bank.balances.openingMinor+=5000;bank.balances.closingMinor+=5000;
 for(const entry of bank.entries)entry.reference+='-'+i;
 f.meta.shared={ref:'TEST-STATEMENT',count:'6',opening:'100',credit:'1980000',debit:'0',closing:'1980100'};
 f.meta.terms={agreement:'TEST-AGREEMENT-'+i,capital:'4000000.01',partners:[
  {id:'A',ownership:'٣٣٫٣٣',profit:'40'},{id:'B',ownership:'66.67',profit:'60'}]};
 f.add=(items=[])=>{
  const register=JSON.stringify(f.payload);
  const out=reviewProperty(f.rows,f.result,f.asOfDate,register);
  const result=captureAsset(items,out,reviewAsset(out,f.rows,f.raw),f.rows,f.meta);
  if(result.snapshot)remember(result.snapshot,{source:JSON.stringify(f.input),register,raw:f.raw,meta:f.meta});
  return result;
 };
 return f;
}
module.exports={partnership,land,policy};
