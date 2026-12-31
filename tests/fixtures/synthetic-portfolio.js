'use strict';
const {incomeAssetFor}=require('./synthetic-income-asset');
const {assetFixture}=require('./synthetic-asset-performance');
const {multiFixture}=require('./synthetic-multi-tenant');
const {reviewAsset}=require('../../src/income/asset-performance');
const {captureAsset}=require('../../src/portfolio/asset-capital');
const policy={ref:'MANDATE',capital:'1100000',floor:'100000',discount:'14',incomeLoss:'10',costRise:'5',
 exitRise:'1',asset:'60',city:'100',sector:'100',tenant:'75',dscr:'1.10'};
function property(i){
 const t=incomeAssetFor('SYNTH-PROPERTY-'+i);
 const {out,rows,raw}=assetFixture(t);
 raw.actual.ref='CLOSED-'+i;
 raw.strategy.ref='DEBT-'+i;
 const meta={title:'Title-'+i,valueRef:'VALUE-'+i,value:'7000000',city:'CITY-'+i,sector:'RETAIL',confirmed:true};
 const capture=(items=[])=>captureAsset(items,out,reviewAsset(out,rows,raw),rows,meta);
 return {...multiFixture(t),out,raw,meta,capture};
}
module.exports={policy,property};
