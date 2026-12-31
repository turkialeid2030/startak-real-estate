'use strict';
const assert=require('node:assert/strict');
const {unzipSync,strFromU8}=require('fflate');
const {snapshot}=require('../../src/engines/financial/research-snapshot');
const {rows,printable,workbook}=require('../../src/reporting/research-exports');
const {compareReviews}=require('../../src/ai/offline-model-scoring');
const {CANDIDATES}=require('../../src/ai/real-estate-model-candidates');
const context={caseId:'0001',period:'2026',source:'اسم & Source <test>'};
for(const [kind,data,amount] of [
  ['terminal',{flow:'120',wacc:'10',growth:'2'},'1500.00'],
  ['exposure',{customers:[{id:'A',value:'1'}],suppliers:[{id:'B',value:'0'}]},'1.0000'],
  ['risk',{components:[{id:'X',weight:'100',score:'35',reason:'sample'}]},'35.0000']
]){
  const report=snapshot({...context,kind,data});
  const html=printable(report);
  const xml=strFromU8(unzipSync(workbook(report))['xl/worksheets/sheet1.xml']);
  for(const value of [amount,'0001','اسم &amp; Source &lt;test&gt;',report.notice.ar,report.notice.en]){
    assert.ok(html.includes(value));assert.ok(xml.includes(value));
  }
  assert.equal((xml.match(/<row /g)||[]).length,rows(report).length);
  assert.throws(()=>workbook({...report,transactionAuthorized:true}),/RESEARCH_ONLY/);
}
const task=CANDIDATES[0].tasks[0];
const runs=CANDIDATES.filter(c=>c.tasks.includes(task)).slice(0,2).map((m,i)=>({
  modelId:m.id,task,dataClass:'PUBLIC_SYNTHETIC',referenceId:'example',
  cases:[{id:'a',expected:'SUPPORTED'},{id:'b',expected:'ABSTAIN'}],
  outputs:[{id:'b',answer:i?'ABSTAIN':'SUPPORTED',confidence:1,costMicros:i?1:10},
    {id:'a',answer:'SUPPORTED',confidence:0.8,costMicros:1}]
}));
const opts={runs,maxCostMicros:2,minimumAccuracy:1,maximumBrier:0.1};
const result=compareReviews(opts);
assert.deepEqual(result.pairs,[{left:runs[0].modelId,right:runs[1].modelId,
  bothCorrect:1,leftOnly:0,rightOnly:1,bothWrong:0}]);
runs[0].outputs.reverse();
assert.deepEqual(compareReviews(opts).pairs,result.pairs);
assert.equal(result.eligible.length,1);
assert.deepEqual(result.details[0].excluded,['MISSED_ABSTENTION','COST','ACCURACY','CALIBRATION']);
assert.equal(result.details[1].calibration[4].count,2);
assert.equal(result.details[1].calibration[0].accuracy,null);
assert.deepEqual(result.disagreements.map(c=>c.id),['b']);
assert.equal(result.productionAuthorized,false);
assert.equal(result.externalProviderCallAuthorized,false);
runs[1].cases[0].expected='CONTRADICTED';
assert.throws(()=>compareReviews(opts),/INCOMPARABLE_RUNS/);
console.log('RESEARCH_EXPORTS_PASS');
