'use strict';
const assert=require('node:assert/strict');
const {assess,blank}=require('../../src/lifecycle/review');
const {reviewLifecycle}=require('../../src/ai/lifecycle-review');
const {lifecycleDraft}=require('../../src/engines/financial/monthly-draft');
const {deal}=require('./monthly_case_workspace');
function fixture(){
 const x=blank('test');
 return {...x,asOf:'2026-01-01',propertyRef:'asset',price:1e6,works:100000,purchaseFees:20000,other:0,total:1120000,sales:1600000,salesDrop:10,overrun:15,rent:120000,occupancy:80,collection:100,expenses:20000,reserve:0,rentGrowth:0,expenseGrowth:0,leverage:50,interest:5,tenor:10,years:5,discount:8,equityDiscount:10,exitFee:2,exitCap:8,valueGrowth:0,area:1000,cap:8,targetCap:8,targetNoi:120000,targetOccupancy:90,downtime:0,improvement:100000,increment:10000,months:x.months.map(m=>({...m,plan:8000})),leases:[{id:'1',tenant:'T',area:800,rent:120000,marketRent:140000,end:'2029-01-01'}],ownerCapital:400000,developerCapital:220000,ownership:50,votes:50,ownerProfit:40,cash:820000,claims:0,retained:0,duration:12,quorum:75,support:80};
}
module.exports={fixture};
async function test(){
 const x=fixture(),run=p=>assess({...x,...p},x.caseId);
 const r=run({});
 const {cashAudit}=require('../../src/lifecycle/cash-audit');
 assert.equal(r.reconciliation.balanced,true);
 const changed=structuredClone(r.study);
 changed.equity[1]+=1;
 changed.project[2]-=1;
 changed.annual[0].service+=1;
 const audit=cashAudit(x,changed,{...r.partnership,ownerPaid:r.partnership.ownerPaid+1});
 for(const code of ['NPV','SERVICE','NOI','WATERFALL'])assert(audit.issues.includes(code));
 const {portfolio}=require('../../src/lifecycle/portfolio');
 assert.throws(()=>portfolio([x,x],x.caseId));
 const second={...x,propertyRef:'second'};
 const {decisionFile}=require('../../src/lifecycle/decision-file');
 const subject={caseId:x.caseId,propertyRef:x.propertyRef,asOf:x.asOf,kind:'land',use:'warehouse',
  source:'property-register',sourceDate:'2025-12-31',termsSource:'finance-terms',area:1200,
  first:110,second:100,scenarioSource:'offer-source',discount:12};
 const alternative={name:'development',basis:'estimate',method:'sale',months:12,delay:0,
  works:10000,reserve:1000,exit:200000,expenses:100,legalRef:'plan-1',physicalRef:'survey-1'};
 const file=decisionFile(x,subject,[alternative],x.caseId);
 assert.deepEqual(file.reconciliation,r.reconciliation);
 // Recover present values independently from the exported, unpadded series.
 const discounted=({cash,discountPct})=>cash.reduce((sum,v,m)=>sum+v/(1+discountPct/100)**(m/12),0);
 for(const result of [file.holding,...file.cases.map(c=>c.alternatives[0].analysis)]){
  for(const key of ['project','equity']){
   const series=result.ledger[key],holding=result===file.holding;
   assert.equal(series.cash.length,holding?61:13);
   assert.equal(series.discountPct,holding?(key==='project'?8:10):12);
   assert(Math.abs(discounted(series)-result[key+'Npv'])<.005);
  }
 }
 assert.deepEqual(file.holding.ledger.project.cash.slice(0,1),[-1120000]);
 assert.equal(file.cases[0].alternatives[0].analysis.assumptions.annualExpenses,100);
 assert.equal(file.holding.annualCoverage.length,5);
 for(const row of file.holding.annualCoverage)
  assert(Math.abs((row.noi-row.reserve)/row.service-row.afterReserve)<1e-8);
 const unlevered=decisionFile({...x,leverage:0,reserve:100.456},subject,[alternative],x.caseId);
 assert.equal(unlevered.holding.minimumCoverageAfterReserve,null);
 assert(unlevered.holding.annualCoverage.every(row=>row.afterReserve===null&&row.reserve===100.46));
 assert.equal(file.holding.rentableArea,1000);
 assert.equal(file.acquisitionArea,1200);
 assert.equal(file.holding.observed,null);
 assert.equal(file.holding.loan,500000);
 assert.equal(file.contribution.annualContractRent,120000);
 assert.equal(file.cases[0].alternatives[0].analysis.loan,66000);
 assert.equal(file.cases[1].alternatives[0].analysis.loan,60000);
 assert.equal(file.transactionAuthorized,false);
 assert.equal(file.finalValue,null);
 assert(file.holds.includes('AUTH_PENDING'));
 assert.equal(file.fingerprint,r.fingerprint);
 for(const patch of [{propertyRef:'other'},{asOf:'2026-01-02'},{termsSource:123},{caseId:'other'}])
  assert.throws(()=>decisionFile(x,{...subject,...patch},[alternative],x.caseId));
 const incomplete=decisionFile({...x,leases:[]},subject,[{...alternative,conflict:true}],x.caseId);
 assert.equal(incomplete.contribution,null);
 assert.equal(incomplete.cases[0].alternatives[0].analysis,null);
 const arabic={...x,propertyRef:'عقار-١'};
 assert.throws(()=>portfolio([arabic,{...x,propertyRef:'عقار-1'}],x.caseId),/DUPLICATE_PROPERTY/);
 const mixed=portfolio([arabic,{...second,leases:[{...second.leases[0],tenant:' t '}]}],x.caseId);
 assert.equal(mixed.summary.assetCount,2);
 assert.equal(mixed.summary.largestTenant,1);
 assert.equal(mixed.summary.annualContractRent,240000);
 assert(Math.abs(mixed.summary.projectNpv-2*r.study.projectReturn.npv)<.02);
 const riskRow={name:'market',owner:'team',remedy:'review',due:x.asOf,probability:5,impact:5,residualProbability:5,residualImpact:5};
 const proposal={sales:0,proposal:'go',card:'combined',scores:Array(7).fill(0),risks:[riskRow],
  evidence:Object.fromEntries([...require('../../src/lifecycle/partnership').clauses,'financial','technical','legal','reputation','market','permits','alternatives','terms','budget','incomeSource',...Array.from({length:7},(_,i)=>'score'+i)].map(k=>[k,'X']))};
 const flagged=run(proposal);
 for(const h of ['SCORE','RISK','EVIDENCE','DEVELOPMENT'])assert(flagged.holds.includes(h));
 const hold=run({...proposal,scenario:'hold',sales:null});
 assert(!hold.holds.includes('DEVELOPMENT'));
 assert.deepEqual(hold.study.project,flagged.study.project);
 assert.throws(()=>run({scenario:'other'}));
 const exportData=portfolio([x,{...second,...proposal}],x.caseId).workspace;
 const prepared=require('../../src/engines/financial/monthly-workspace').prepareWorkspace(exportData,x.caseId);
 assert.deepEqual(prepared[1].reviewHolds,flagged.holds);
 assert(prepared[2].reviewHolds.includes('DEVELOPMENT'));
 const {governance,compareLocal,readiness,monitorLocal}=require('../../src/ai/model-governance');
 const dataClass='PUBLIC_SYNTHETIC';
 for(const c of Object.values(require('../../src/ai/real-estate-model-candidates').DATA_CLASS)){
  const board=readiness(c);
  assert.equal(board.rows.length,16);
  assert.equal(board.modelCount,12);
  assert.equal(board.matches,101);
  assert.equal(board.blocked,board.matches);
  assert.equal(new Set(board.rows.flatMap(a=>a.candidates)).size,12);
 }
 for(const agent of require('../../src/ai/specialists').specialists){
  const matrix=governance(agent.id,dataClass);
  assert.equal(matrix.models.length,12);
  assert(matrix.models.every(m=>m.policy.externalProviderCallAuthorized===false));
  const runs=matrix.models.filter(m=>m.matched).slice(0,2).map(m=>({modelId:m.id,task:agent.task,dataClass,
   referenceId:'fixture',cases:[{id:'1',expected:'ABSTAIN'}],outputs:[{id:'1',answer:'SUPPORTED',confidence:1,costMicros:0}]}));
  const offline=compareLocal(agent.id,runs);
  assert(offline.scores.every(s=>s.insufficientSample&&s.answeredLower95===0));
  assert.equal(offline.pair.status,'ABSTAIN');
  assert.equal(offline.scores[0].unsafeAnswers,1);
  const prior=runs.map(r=>({...r,outputs:[{...r.outputs[0],answer:'ABSTAIN'}]}));
  const trend=monitorLocal(agent.id,prior,[...runs].reverse());
  assert.equal(trend.flagged,2);
  assert(trend.rows.every(r=>r.changed===1&&r.accuracyDeltaPp===-100&&r.unsafeDelta===1&&r.issues.includes('safety')&&r.latencyDeltaMs===null));
  assert.equal(trend.externalProviderCallAuthorized,false);
  assert.equal(monitorLocal(agent.id,prior,prior).flagged,0);
  assert.throws(()=>monitorLocal(agent.id,prior,runs.map(r=>({...r,referenceId:'other'}))),/MONITOR_SAMPLE/);
  assert.throws(()=>monitorLocal(agent.id,prior,runs.map(r=>({...r,cases:[{id:'1',expected:'SUPPORTED'}]}))),/MONITOR_SAMPLE/);
  assert.throws(()=>monitorLocal(agent.id,prior,[runs[0],{...runs[1],modelId:matrix.models.filter(m=>m.matched)[2].id}]),/MONITOR_MODEL/);
  assert.throws(()=>compareLocal(agent.id,[runs[0],runs[0]]));
 }
 assert.equal(portfolio([x,second],x.caseId).largestTenant,1);
 assert.throws(()=>portfolio([x,{...second,discount:9}],x.caseId));
 const m={plan:8000,due:11000,receipts:10000,arrearsCollected:700,advance:500,expenses:2000,capex:1500,occupied:80,collected:80};
 const a=run({months:[m,...x.months.slice(1)]}).asset.months[0];
 assert.deepEqual([a.actual,a.variance,a.unpaid,a.net,a.collectionMismatch],[9000,1000,2200,6500,false]);
 const observed=run({months:[m,...x.months.slice(1)]}).asset.observed;
 const stressed={...x,exitCap:40,cashBasis:'exit',cash:4000000};
 const exit=run(stressed);
 assert.deepEqual([exit.study.exitGap,exit.study.finalEquity,exit.partnership.available],[36024.04,-32993.99,0]);
 assert.equal(run({cashBasis:'exit'}).partnership.available,943975.96);
 assert.throws(()=>run({cashBasis:'unsupported'}));
 assert(r.holds.includes('CASH_SOURCE'));
 assert(!exit.holds.includes('CASH_SOURCE'));
 const merged=portfolio([stressed,second],x.caseId).workspace;
 const combined=require('../../src/engines/financial/monthly-workspace').prepareWorkspace(merged,x.caseId);
 for(const code of ['EXIT_GAP','FINAL_EQUITY','AUTH_PENDING']){
  assert(exit.holds.includes(code)&&combined[2].reviewHolds.includes(code));
 }
 const priority=run({method:'priority',preference:40,cashBasis:'independent',duration:60});
 assert.equal(priority.partnership.unpaidPreference,600000);
 assert(priority.holds.includes('PREFERENCE'));
 const duplicate=run({minutes:'ABC',consent:' abc ',evidence:{terms:'ABC',sale:'ＡＢＣ'}});
 assert(duplicate.holds.includes('REFERENCE_SCOPE')&&duplicate.holds.includes('VOTE'));
 assert(!duplicate.transactionAuthorized&&!duplicate.evidenceAuthenticated);
 const advance={...m,due:1000,receipts:50000,arrearsCollected:0,advance:49000,expenses:100,capex:0,collected:100};
 const current=run({months:[advance,...x.months.slice(1)]});
 assert.equal(current.asset.observed.afterService,44596.72);
 assert.equal(current.asset.observed.currentAfterService,-4403.28);
 assert.deepEqual(current.asset.observed.currentShortfallMonths,[1]);
 assert(current.holds.includes('CURRENT_RENT')&&!current.holds.includes('LIQUIDITY'));
 assert.equal(observed.count,1);
 assert.equal(observed.plan,8000);
 assert.equal(observed.unpaid,2200);
 assert.equal(observed.afterService,1196.72);
 assert.equal(r.asset.observed,null);
 const negative={...m,capex:10000};
 const short=run({months:[m,negative,...x.months.slice(2)]});
 assert(short.holds.includes('LIQUIDITY'));
 assert.deepEqual(short.asset.observed.shortfallMonths,[2]);
 assert.equal(short.asset.observed.net,4500);
 const outside=run({years:1,months:[...x.months.slice(0,12),m,...x.months.slice(13)]});
 assert(outside.holds.includes('HORIZON'));
 assert.equal(outside.asset.observed,null);
 const leap=run({asOf:'2028-02-29',years:1,leases:[{...x.leases[0],end:'2029-02-28'}]});
 assert(leap.asset.leases[0].expiresOnSale&&leap.holds.includes('ROLLOVER'));
 assert.equal(run({exitFee:5}).study.loan,r.study.loan);
 assert.equal(r.asset.complete,true);
 assert.equal(r.study.annual[0].noi,100000);
 assert.equal(r.study.bridge.cases[3].profit,305000);
 assert.equal(r.study.net,1225000);
 assert.equal(r.study.loan,500000);
 assert(r.study.balance>0&&r.study.balance<r.study.loan);
 assert.equal(run({loanBasis:'cost'}).study.loan,560000);
 assert.equal(run({purchaseFees:30000}).study.net,r.study.net);
 assert.equal(run({rentBasis:'potential'}).study.annual[0].noi,76000);
 assert.equal(r.asset.gap,5000);
 assert.equal(r.asset.uplift,250000);
 assert.equal(r.asset.netCreation,25000);
 assert(r.holds.includes('EVIDENCE')&&r.holds.includes('VOTE'));
 assert(run({total:1200000}).holds.includes('COST'));
 assert.throws(()=>run({months:x.months.map(m=>({...m,receipts:9000}))}));
 assert.throws(()=>run({leases:x.leases.concat(x.leases)}));
 assert.equal(run({cash:200000}).partnership.unrecovered,420000);
 assert.equal(run({cash:0,claims:100}).partnership.shortfall,100);
 const w=run({method:'tiered',preference:10,hurdle:60000,incentive:20}).partnership;
 assert.deepEqual([w.priority,w.promote,w.ownerPaid+w.developerPaid],[40000,20000,820000]);
 for(const [v,b] of [[85,'strong'],[70,'conditional'],[69,'review']])assert.equal(run({scores:Array(8).fill(v)}).partnership.band,b);
 assert.equal(run({card:'combined',scores:Array(7).fill(90)}).partnership.band,null);
const scope={caseId:'test',projectId:'project',tenantId:'tenant',propertyRef:'asset',contextVersionId:'1',asOf:'2026-01-01'};
const ids={caseId:scope.caseId,projectId:scope.projectId};
const context={query:'test',financialModelStatus:'VALID',dossier:{...ids,dossierStatus:'READY_ANALYTICAL_CASE'},decisionQuality:{...ids,status:'READY_FOR_HUMAN_REVIEW'}};
const variableKeys=['stabilizedNoiSar','marketCapRate'];
const risk={iterations:200,seed:7,distributions:variableKeys.map((key,j)=>({key,type:'TRIANGULAR',min:j?.045:90,mode:j?.05:100,max:j?.055:110})),correlationModel:{variableKeys,matrix:[[1,.25],[.25,1]]}};
 const out=reviewLifecycle(scope,context,x,{risk});
 assert.equal(out.reviews.length,16);
 const stressReviews=reviewLifecycle(scope,context,stressed,{risk}).reviews;
 assert(stressReviews.every(v=>v.reviewHolds.includes("EXIT_GAP")&&v.evidenceAuthenticated===false));
 assert.equal(out.reviews.filter(r=>r.binding).length,1);
 assert.equal(out.review.transactionAuthorized,false);
 assert.throws(()=>reviewLifecycle({...scope,propertyRef:'other'},context,x,{}));
 const draft={...x,caseId:deal.id};
 const data=new Map([['deal:'+deal.id,JSON.stringify(deal)],['deals-index',JSON.stringify([deal])]]);
 const storage={get:async k=>data.get(k)??null,set:async(k,v)=>data.set(k,v)};
 const opts={draft,linkedCase:{caseId:deal.id,name:deal.name,mode:deal.mode},passphrase:'test-only-draft-pass',isCurrent:()=>true,action:'save',storage,confirmed:true};
 const call=x=>lifecycleDraft({...opts,...x});
 await assert.rejects(call({confirmed:false}));
 await assert.rejects(call({isCurrent:()=>false}));
 await call({});
 const key='lifecycle:v1:'+deal.id,raw=data.get(key);
 assert(raw&&!raw.includes(x.propertyRef)&&!raw.includes(opts.passphrase));
 await assert.rejects(call({}));
 await assert.rejects(call({overwrite:true,passphrase:'not-the-original-pass'}));
 assert.equal(data.get(key),raw);
 const load={action:'load'};
 assert.deepEqual(await call(load),draft);
 await assert.rejects(call({...load,passphrase:'another-test-only'}));
 await assert.rejects(call({overwrite:true,draft:x}));
}
if(require.main===module)test().catch(e=>{console.error(e);process.exitCode=1;});

if(require.main===module){
 const {catalog,benchmark,evidenceReview}=require('../../src/ai/local-research');
 const {scoreReview}=require('../../src/ai/offline-model-scoring');
 for(const {id} of require('../../src/ai/specialists').specialists){
  const {models,agent}=catalog(id);
  assert.equal(new Set(models.map(m=>m.id)).size,20);
  assert.equal(models.find(m=>m.license==='cc-by-nc-4.0').matched,false);
  const reference={agent:id,task:agent.task,referenceId:'unit',dataClass:'PUBLIC_SYNTHETIC',cases:[{id:'A',expected:'ABSTAIN'}]};
  const runs=models.filter(m=>m.matched).map(m=>({agent:id,referenceId:'unit',modelId:m.id,
   ...(m.revision?{revision:m.revision}:{}),outputs:[{id:'A',answer:'SUPPORTED',costMicros:0,confidence:1}]}));
  const report=benchmark(id,reference,runs);
  assert.equal(report.productionAuthorized,false);
  assert.equal(report.rows.length,runs.length);
  assert(report.rows.every(r=>r.unsafe===1&&r.accuracy===0));
  const extra=runs.find(r=>r.revision);
  assert(extra);
  assert.throws(()=>benchmark(id,{...reference,outputs:[]},runs));
  assert.throws(()=>benchmark(id,{...reference,cases:[{...reference.cases[0],answer:'SUPPORTED'}]},runs));
  assert.throws(()=>benchmark(id,reference,[{...runs[0],revision:'unverified'},extra]));
  assert.throws(()=>benchmark(id,reference,[runs[0],{...extra,outputs:[{...extra.outputs[0],expected:'ABSTAIN'}]}]));
  assert.throws(()=>scoreReview({...reference,...extra}));
  assert.throws(()=>benchmark(id,reference,[runs[0],{...extra,revision:'wrong'}]));
  assert.throws(()=>benchmark(id,reference,[runs[0],{...extra,cases:[]}]));
  assert.throws(()=>benchmark(id,reference,[runs[0],{...extra,outputs:[{...extra.outputs[0],costMicros:1}]}]));
 }
 const page={ref:'P',kind:'page',page:1,text:'مساحة القطعة ١٢٠٠ متر'};
 const clip={ref:'A',kind:'audio',start:6,end:15,text:'قسط كل شهر'};
 assert(evidenceReview([page,clip],'مساحة','مساحة القطعة 1200 متر').review.exact);
 assert(evidenceReview([page],'مساحة','مساحة القطعة 1000 متر').review.numberConflict);
 assert.equal(evidenceReview([clip],'قسط','قسط كل سنة').review.wordErrorRate,1/3);
 assert.equal(evidenceReview([page,{...page,page:2}],'مساحة','مساحة').review,null);
 assert.throws(()=>evidenceReview([clip,clip],'قسط','قسط'));
 assert.throws(()=>evidenceReview([{...clip,end:6}],'قسط','قسط'));
}
