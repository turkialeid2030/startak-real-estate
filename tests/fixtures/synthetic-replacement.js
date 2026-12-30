'use strict';
const {sample,scope}=require('./synthetic-field-roster');
const {emptyStudy,codes}=require('../../src/portfolio/replacement-review');
function example(){
 const file=sample(),row=file.taiba;
 row.proof={propertyRef:row.propertyRef,title:row.title,areaSqm:row.area,
  recordedOn:row.asOf,deedRef:'TEST-DEED',reviewRef:'TEST-DEED-REVIEW'};
 const study=row.replacement={...emptyStudy(),...scope,propertyRef:row.propertyRef,
  basisRef:'TEST-BASIS',reviewRef:'TEST-CHECK',landRef:'TEST-LAND',landNOI:540000,landValue:6750000,
  holdCap:8,discount:12,repairs:0,repairYear:1,life:20,siteArea:1000,built:800,permitted:2000,
  lettable:650,marketRent:1200,cashRef:'TEST-CASH',capital:30000000,reserve:2000000,
  monthlyNet:Array(120).fill(0),stress:{ref:'TEST-STRESS',cost:10,rent:10,vacancy:10,delay:1}};
 for(const code of codes)study.options[code]={excludedRef:'TEST-OUT-'+code};
 study.options.rebuild={legal:true,physical:true,waqf:true,legalRef:'TEST-LEGAL',physicalRef:'TEST-SITE',
  waqfRef:'TEST-WAQF',sourceRef:'TEST-SOURCE',sourceDate:row.asOf,costRef:'TEST-COST',demandRef:'TEST-DEMAND',
  wait:0,works:2,retained:0,cost:20000000,upfront:50,share:100,netSale:0,
  gross:3000000,occupancy:90,first:90,expenses:15,cap:8,displaced:0};
 return file;
}
module.exports={example,scope};
