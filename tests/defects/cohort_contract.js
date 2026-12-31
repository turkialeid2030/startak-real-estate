'use strict';
// Schema and tamper tests only. No files, observed transactions or valuation benchmark.
const assert=require('node:assert/strict');
const {freezeCohort,reviewCohort}=require('../../src/market/frozen-cohort-review');
const slots=Array.from({length:100},(_,i)=>i);
const x={revision:'a'.repeat(40),trainingRefs:['training'],closedRefs:slots.map(i=>'excluded'+i),
 rows:slots.map(i=>({propertyRef:'slot'+i,transactionRef:'tx'+i,assetType:'type',rightType:'right',
 city:'city',district:'district',predictedAsOf:'2025-03-01',lastEvidenceDate:'2025-01-31',
 predictedValueSar:null,abstention:'INSUFFICIENT'}))};
const digest=freezeCohort(x);
const edit=v=>({...x,rows:[{...x.rows[0],...v},...x.rows.slice(1)]});
for(const patch of [{executedPriceSar:1},{district:'another'},{propertyRef:'slot١'},{transactionRef:'TX１'},
 {propertyRef:'EXCLUDED٠'},{propertyRef:'training'},{lastEvidenceDate:'2025-03-01'},{abstention:null}])
 assert.throws(()=>freezeCohort(edit(patch)),/COHORT/);
assert.throws(()=>reviewCohort(edit({abstention:'CONFLICT'}),digest,[]),/COHORT/);
assert.notEqual(freezeCohort(edit({abstention:'CONFLICT'})),digest);
assert.throws(()=>reviewCohort(x,digest,[]),/COHORT/);
console.log('Empty-slot contract and invalidation only. No sample scored.');
for(const patch of [{transactionRef:'training'},{transactionRef:'excluded９９'},
 {transactionRef:'tx\u200b1'},{transactionRef:'slot1'},{propertyRef:'tx2'}])
 assert.throws(()=>freezeCohort(edit(patch)),/COHORT/);
const extended={...x,closedRefs:[...x.closedRefs,'prior_cohort']};
assert.notEqual(freezeCohort(extended),digest);
assert.throws(()=>freezeCohort({...extended,rows:edit({transactionRef:'PRIOR_COHORT'}).rows}),/COHORT/);
// Isolated label and threshold boundary checks. No unblinding or cohort scoring.
const {outcomeMatches,researchTargets}=require('../../src/market/frozen-cohort-review');
const one=x.rows[0],label={...one,executionDate:'2025-03-02',propertyCount:1,executedPriceSar:1,
 armLengthConfirmed:true,executedTransactionConfirmed:true,independentlyVerified:true,reuseRightsVerified:true};
assert(outcomeMatches(one,label));
for(const change of [{armLengthConfirmed:false},{propertyCount:2},{rightType:'other'},{district:'another'},
 {executionDate:one.predictedAsOf},{reuseRightsVerified:false}])assert(!outcomeMatches(one,{...label,...change}));
assert.equal(researchTargets(null,0),null);
const bounds={count:90,mapePct:10,medianApePct:7,within10Count:72};
assert(Object.values(researchTargets(bounds,81)).every(Boolean));
assert(!researchTargets({...bounds,count:89},81).coverage);
assert(!researchTargets(bounds,80).within20);
// Isolated arithmetic and seal tests only. No market outcome batch.
const {wilson95,intervalSummary}=require('../../src/market/field-intervals');
const band={lowerSar:80,upperSar:120};
assert.notEqual(freezeCohort(edit(band)),digest);
assert.notEqual(freezeCohort(edit(band)),freezeCohort(edit({...band,upperSar:121})));
for(const change of [{lowerSar:80},{upperSar:90},{...band,lowerSar:121},{...band,upperSar:120.001},
 {...band,abstention:'DISPERSION'},{...band,predictedValueSar:121,abstention:null}])
 assert.throws(()=>freezeCohort(edit(change)),/COHORT/);
assert(freezeCohort(edit({...band,predictedValueSar:80,abstention:null})));
assert.equal(intervalSummary([],100).hitPct,null);
assert.equal(wilson95(0,0),null);
assert.throws(()=>wilson95(2,1));
assert.equal(wilson95(0,10).lowPct,0);
assert.equal(wilson95(10,10).highPct,100);
const stats=intervalSummary([79,80,120,121].map(actual=>({low:80,high:120,actual})),5);
assert.deepEqual([stats.below,stats.above,stats.hits,stats.missing,stats.hitPct,stats.availabilityPct],[1,1,2,1,50,80]);
assert(Math.abs(stats.hitWilson95.lowPct-15.0039)<.001);
assert(Math.abs(stats.hitWilson95.highPct-84.9961)<.001);
assert.equal(intervalSummary([{low:80,high:120,actual:100}],1).meanWidthPctOfActual,40);
console.log('Frozen bounds, missingness, inclusive endpoints and Wilson limits verified.');
for(const patch of [{outcomes:[]},{trainingRefs:['TRAINING','training']},{trainingRefs:['EXCLUDED٠']}])
 assert.throws(()=>freezeCohort({...x,...patch}),/COHORT/);
const unread={...x};
Object.defineProperty(unread,'rows',{get(){throw Error('Accessed before validation');}});
assert.throws(()=>freezeCohort(unread),/COHORT/);

// Pure in-memory arithmetic fixtures, not transaction evidence. No custody files.
const {prepareRangeTrial,reviewRangeTrial}=require('../../src/market/frozen-cohort-review');
const prior={...x,rows:x.rows.map(r=>({...r,...band}))};
const later={...x,rows:x.rows.map((r,i)=>({...r,propertyRef:'new'+i,transactionRef:'next'+i,
 predictedAsOf:'2025-05-01',...(i?band:{})}))};
const labelsFor=(set,date)=>set.rows.map((r,i)=>({...label,propertyRef:r.propertyRef,
 transactionRef:r.transactionRef,executionDate:date,executedPriceSar:i<90?100:150}));
const earlier=labelsFor(prior,'2025-04-30'),w=freezeCohort(prior);
const trial=prepareRangeTrial(prior,w,earlier,later);
assert.equal(trial.rank,91);
assert.equal(trial.factor,1.25);
assert.equal(trial.adjusted.rows[1].lowerSar,64);
assert.equal(trial.adjusted.rows[1].upperSar,150);
assert(!('lowerSar' in trial.adjusted.rows[0]));
const outcome=labelsFor(later,'2025-06-01').reverse();
const comparison=reviewRangeTrial(prior,w,earlier,later,trial.digest,outcome);
assert.equal(comparison.trial.additionalHits,10);
assert.equal(comparison.trial.fullCoverageOfSample,false);
assert.equal(comparison.trial.calibratedScoreSar,86);
assert.equal(comparison.trial.originalScoreSar,40+6000/99);
assert.equal(comparison.metrics,null);
assert.equal(comparison.publishableAccuracyClaim,false);
for(const patch of [{transactionRef:'SLOT٠'},{propertyRef:'ＴＸ１'}])
 assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,rows:[{...later.rows[0],...patch},...later.rows.slice(1)]}),/COHORT/);
for(const patch of [{executionDate:'2025-05-01'},{reuseRightsVerified:false},{executedPriceSar:101}])
 assert.throws(()=>reviewRangeTrial(prior,w,[{...earlier[0],...patch},...earlier.slice(1)],later,trial.digest,outcome),/COHORT/);
assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,revision:'b'.repeat(40)}),/COHORT/);
assert.throws(()=>prepareRangeTrial(prior,w,earlier,{...later,trainingRefs:['other']}),/COHORT/);
assert.throws(()=>reviewRangeTrial(prior,w,earlier,later,w,outcome),/COHORT/);
console.log('Synthetic arithmetic only. Paired range score, order statistic, missingness, time and separation controls verified.');

// Synthetic identity contracts. No prices, registered titles or field claims.
const {stageIdentityCohort,bindIdentityCohort,bindIdentityTrial}=require('../../src/market/frozen-cohort-review');
const stage=stageIdentityCohort;
function registry(prefix,month){
 const city='جدة',district='الصفا',assetType='APARTMENT',predictedAsOf='2025-0'+month+'-12';
 return {revision:x.revision,trainingRefs:x.trainingRefs,closedRefs:x.closedRefs,city,district,assetType,predictedAsOf,
  sourceRef:'mock-source',reviewRef:'mock-review',ledgerRef:'mock-ledger',
  rows:slots.map(i=>({city,district,assetType,propertyCount:1,assetClass:'RESIDENTIAL',areaSqm:100,
   propertyRef:prefix+'property'+i,transactionRef:prefix+'sale'+i,rightType:'FULL_OWNERSHIP',
   identityProof:'title'+i,rightProof:'right'+i,locationProof:'location'+i,predictionSealRef:'seal'+i,
   lastEvidenceDate:'2025-01-01',executionDate:'2025-0'+month+'-18',
   armLengthConfirmed:true,independentlyVerified:true,reuseRightsVerified:true}))};
}
function link(input){
 const s=stage(input);
 return {input,witness:s.identityDigest,forecasts:{revision:input.revision,trainingRefs:input.trainingRefs,
  closedRefs:input.closedRefs,rows:s.selected.map(r=>({...r,predictedValueSar:null,abstention:'INSUFFICIENT'}))}};
}
const reg=registry('group',3),linked=link(reg),baseStage=stage(reg);
const change=patch=>({...reg,rows:[{...reg.rows[0],...patch},...reg.rows.slice(1)]});
assert.equal(baseStage.selected.length,100);
assert.deepEqual(stage({...reg,rows:reg.rows.slice().reverse()}).selected,baseStage.selected);
assert.equal(stage(change({aliases:['GROUPproperty١']})).counts.COLLISION,2);
for(const patch of [{aliases:['EXCLUDED１']},{aliases:['training']},{propertyRef:null},{identityProof:''},{district:'other'},
 {assetType:'VILLA'},{rightType:'USUFRUCT'},{locationProof:null},{lastEvidenceDate:reg.predictedAsOf},
 {executionDate:'2099-01-01'},{predictionSealRef:''},{armLengthConfirmed:false},{areaSqm:0},{propertyCount:2}])
 assert.equal(stage(change(patch)).selected,null);
assert.equal(stage({...reg,closedRefs:[]}).selected,null);
for(const patch of [{executedPriceSar:1},{price:1},{aliases:[{price:1}]},{rightProof:{price:1}}])
 assert.throws(()=>stage(change(patch)),/COHORT/);
assert.throws(()=>bindIdentityCohort(change({areaSqm:101}),linked.witness,linked.forecasts),/COHORT/);
const priorLink=link(registry('old',2));
assert.equal(bindIdentityTrial(priorLink,linked).length,64);
assert.throws(()=>bindIdentityTrial(priorLink,link(change({aliases:['OLDproperty٠']}))),/COHORT/);
assert.throws(()=>bindIdentityTrial(link(registry('old',4)),linked),/COHORT/);
console.log('Identity, alias separation, time, scope, sealed mapping and price boundary verified on schema fixtures.');

// Prospective schema fixtures only. Never unblind prices or use the closed cohort.
{
 const {sealProspective,matchProspective}=require('../../src/market/frozen-cohort-review');
 const city='جدة',district='الصفا',assetType='APARTMENT',location='21.58,39.21';
 const common={city,district,region:'مكة',date:'2025-01-10',area:500,plan:'٥٠',parcel:'٢٣'};
 const prospective={revision:x.revision,closedRefs:x.closedRefs,trainingRefs:x.trainingRefs,
  city,district,assetType,predictedAsOf:'2025-02-01',ledgerRef:'fixture-ledger',
  sourceRef:'fixture-source',reviewRef:'fixture-review',rows:slots.map(i=>{
   const propertyRef='apt'+i,unit=String(i+1);
   return {propertyRef,aliases:['alias'+i],unit,areaSqm:90,landArea:500,location,
    lastEvidenceDate:'2025-01-31',reuseRightsVerified:true,independentlyVerified:true,
    deed:{...common,propertyRef,assetType,unit,unitArea:90,ref:'doc'+i,rightType:'FULL_OWNERSHIP',
     source:'REAL_ESTATE_REGISTRY',origin:'https://www.rer.sa'},
    survey:{...common,plan:'50',parcel:'23',point:location,ref:'survey'+i,
     source:'REGA_GEOSPATIAL_REAL_ESTATE_PORTAL',origin:'https://rega.gov.sa'},
    forecast:{predictedValueSar:null,abstention:'INSUFFICIENT'}};
  })};
 const before=new Date('2025-01-31T21:10:00Z'),after=new Date('2025-02-05T00:00:00Z');
 const seal=sealProspective(prospective,before);
 const events=slots.map(i=>({propertyRef:'apt'+i,transactionRef:'later'+i,executionDate:'2025-02-02',
  propertyCount:1,executionProof:'receipt'+i,armLengthConfirmed:true,independentlyVerified:true,reuseRightsVerified:true}));
 const first=prospective.rows[0],patch=v=>({...prospective,rows:[{...first,...v},...prospective.rows.slice(1)]});
 const match=(e,subject=prospective,witness=seal.digest)=>matchProspective(subject,seal,witness,e,after);
 assert.equal(seal.officialTitleVerified,false);
 assert.throws(()=>sealProspective(prospective,after),/COHORT/);
 for(const v of [{executionDate:'2025-02-02'},{transactionRef:'later0'},{aliases:['alias١']},
  {aliases:['EXCLUDED١']},{areaSqm:500},{landArea:90},{location:'21.581,39.21'},
  {unit:'٢',deed:{...first.deed,unit:'2'}},{deed:{...first.deed,unit:'4'}},
  {deed:{...first.deed,price:10}},{survey:{...first.survey,parcel:'92'}},
  {survey:{...first.survey,origin:'https://rega.gov.sa.invalid'}},
  {survey:{...first.survey,origin:'https://rega.gov.sa/?ref=fixture'}},
  {deed:{...first.deed,date:'2025-02-01'}},{forecast:{...first.forecast,actual:1}}])
  assert.throws(()=>sealProspective(patch(v),before),/COHORT/);
 assert.deepEqual(match(events.slice(1)),{matched:99,pending:1,publishableAccuracyClaim:false});
 assert.throws(()=>match([],prospective,'wrong'),/COHORT/);
 assert.throws(()=>match([],patch({forecast:{predictedValueSar:1}})),/COHORT/);
 for(const v of [{executionDate:'2025-02-01'},{executionDate:'2025-02-06'},
  {transactionRef:'alias١'},{transactionRef:'later1'},{propertyRef:'absent'},
  {executedPriceSar:1},{armLengthConfirmed:false},{propertyCount:2}])
  assert.throws(()=>match([events[1],{...events[0],...v}]),/COHORT/);
 const result=match(events.slice().reverse());
 assert.equal(result.pending,0);
 assert.equal(result.forecasts.rows.length,100);
 assert(result.forecasts.rows.every(r=>r.transactionRef==='later'+r.propertyRef.slice(3)&&r.predictedValueSar===null));
 const {mobileFollowup}=require('../../src/market/frozen-cohort-review');
 const {readDashboard}=require('../../src/market/prospective-dashboard');
 const {sha256Hex}=require('../../src/crypto/sha256');
 const scope={head:x.revision,propertyRef:'APT٧',asOf:prospective.predictedAsOf};
 const snap=mobileFollowup(prospective,seal,seal.digest,events.slice(0,99));
 const status=readDashboard(snap.data,snap.fingerprint,scope);
 assert.equal(status.index,7);assert.equal(status.matched,99);
 assert(!/apt7|later7|propertyRef|survey7|executedPriceSar|transactionRef|21.58/.test(JSON.stringify(snap.data)));
 const all=mobileFollowup(prospective,seal,seal.digest,events);
 const final=readDashboard(all.data,all.fingerprint,scope,status);
 assert.equal(final.matched,100);
 assert.throws(()=>readDashboard(snap.data,snap.fingerprint,scope,final));
 assert.throws(()=>readDashboard(snap.data,'0'.repeat(64),scope));
 for(const change of [{asOf:'2025-02-02'},{head:'b'.repeat(40)},{propertyRef:'unknown'}])
  assert.throws(()=>readDashboard(snap.data,snap.fingerprint,{...scope,...change}));
 for(const change of [{slots:snap.data.slots.slice(1)},{sales:[]},{report:{}},
  {slots:[snap.data.slots[1],...snap.data.slots.slice(1)]}]){
  const data={...snap.data,...change};
  assert.throws(()=>readDashboard(data,sha256Hex(JSON.stringify(data)),scope));
 }
 console.log('Prospective pre-sale identity, source scope, unit separation, witnessed follow-up and incomplete cohort holds verified.');
}
{
 // A correct file fingerprint cannot substitute for the registered sample seal.
 const {example}=require('./field_summary');
 const {sha256Hex}=require('../../src/crypto/sha256');
 const {readDashboard,propertyTag}=require('../../src/market/prospective-dashboard');
 const report=example(),seal='1'.repeat(64);
 const scope={head:report.head,propertyRef:'demo-0',asOf:'2025-02-01'};
 const data={head:scope.head,asOf:scope.asOf,version:1,seal,utc:'2025-02-01T11:00:00.000Z',
  slots:Array.from({length:100},(_,i)=>({tag:propertyTag(seal,'demo-'+i),matched:true,range:!i,state:i?'INSUFFICIENT':'POINT'})),
  report:{...report,cohort:{enrollment:seal,match:'2'.repeat(64)}}};
 const open=(payload,prev)=>readDashboard(payload,sha256Hex(JSON.stringify(payload)),scope,prev);
 const active=open({...data,report:null});
 assert.equal(open(data,active).points,1);
 assert.throws(()=>open({...data,report}));
 assert.throws(()=>open({...data,report:{...data.report,cohort:{...data.report.cohort,enrollment:'3'.repeat(64)}}}));
 assert.throws(()=>open({...data,utc:'2025-02-01T12:00:00.000Z'},active));
 console.log('Dashboard rejects same-size foreign summaries, unbound reports and timestamp drift.');
}
