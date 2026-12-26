'use strict';
const assert=require('node:assert/strict');
const {spatialLandReview,compareEstimate}=require('../../src/market/spatial-land-review');
const {evaluateMarketStudy}=require('../../src/market/instant-market-study');
const {reviewSpatialCase}=require('../../src/ai/spatial-review');
const {fixture}=require('./lifecycle_review');
function sample(scope){
 const subject={assetType:'LAND',landSubtype:'RAW',landArea:500,city:'city',district:'district',location:'24.7,46.7'};
 const sales=[100,200,300,400].map((unit,i)=>({...subject,price:500*unit,location:(24.701+i*.005)+',46.7',
  date:scope.asOf,status:'EXECUTED',sourceUrl:'https://example.org/sales',sourceRecordId:'sale'+i}));
 return {...scope,subject,date:scope.asOf,sales};
}
module.exports={sample};
if(require.main===module){
 const x=fixture();
const scope={caseId:'test',projectId:'project',tenantId:'tenant',propertyRef:'asset',contextVersionId:'1',asOf:'2026-01-01'};
const ids={caseId:scope.caseId,projectId:scope.projectId};
const context={query:'test',financialModelStatus:'VALID',dossier:{...ids,dossierStatus:'READY_ANALYTICAL_CASE'},decisionQuality:{...ids,status:'READY_FOR_HUMAN_REVIEW'}};
const variableKeys=['stabilizedNoiSar','marketCapRate'];
const risk={iterations:200,seed:7,distributions:variableKeys.map((key,j)=>({key,type:'TRIANGULAR',min:j?.045:90,mode:j?.05:100,max:j?.055:110})),correlationModel:{variableKeys,matrix:[[1,.25],[.25,1]]}};
 const input=sample(scope),{subject,sales}=input;
 const run=rows=>spatialLandReview({...input,sales:rows});
 const out=run(sales);
 assert.deepEqual(out.bands.map(b=>b.count),[2,4,4,2,4,4]);
 assert.equal(out.total,125000);
 assert.deepEqual(out.sensitivity,{low:100000,high:150000});
 assert.equal(run(sales.slice(1)).sensitivity,null);
 assert.equal(run(sales.slice(2)).total,null);
 const extra=values=>run([...sales,{...sales[0],sourceRecordId:'extra',...values}]);
 for(const bad of [{location:''},{sourceRecordId:''},{location:'25,47'},{status:'ASKING'},{landSubtype:'SERVICED'},
   {date:'2026-01-02'},{date:'2024-12-31'},{sourceUrl:'https://map.earthapp.com.sa/value'}])
  assert.equal(extra(bad).total,out.total);
 assert.equal(extra({date:'2025-04-05'}).bands[2].count,4);
 assert.equal(extra({date:'2025-04-05'}).bands[5].count,5);
 assert.equal(extra({sourceRecordId:'sale0',price:10}).total,null);
 assert.equal(extra({sourceUrl:'https://other.example/sale'}).total,null);
 assert.equal(run([...sales,sales[0]]).total,out.total);
 for(const url of ['https://tathmin.online/#/valuation','https://tathmin.online/valuation','https://www.tathmin.online/']){
  const rows=[sales[0],sales[1],{...sales[2],sourceUrl:url}];
  assert.equal(run(rows).total,null);
  assert.equal(evaluateMarketStudy({subject,sales:rows,asOf:new Date(scope.asOf)}).eligibleSalesCount,2);
 }
 const earth={...sales[2],sourceUrl:'https://map.earthapp.com.sa/value?x=1'};
 assert.equal(evaluateMarketStudy({subject,sales:[sales[0],sales[1],earth],asOf:new Date(scope.asOf)}).saleIndicationSar,null);
 assert.equal(compareEstimate(out.total,'١٥٠٬٠٠٠').gapPct,20);
 assert.equal(compareEstimate(out.total,'15,00'),null);
 assert.equal(compareEstimate(out.total,100000).reviewRequired,true);
 assert.equal(compareEstimate(out.total,100001).reviewRequired,false);
 assert.throws(()=>spatialLandReview({...input,date:'2026-02-31'}));
 const host=e=>reviewSpatialCase(scope,context,x,{risk},e);
 const result=host(input);
 assert.equal(result.reviews.length,16);
 assert.equal(result.reviews.filter(r=>r.spatialBinding).length,1);
 assert.equal(result.transactionAuthorized,false);
 assert.throws(()=>host({...input,tenantId:'other'}));
 assert.equal(host({...input,sales:[]}).reviews.some(r=>r.spatialBinding),false);
 assert.notDeepEqual(result.reviews,host({...input,sales:sales.slice(1)}).reviews);
 console.log('Synthetic spatial review and scope checks passed');
}
