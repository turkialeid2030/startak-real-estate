'use strict';
const assert=require('node:assert/strict');
const {example,scope}=require('../fixtures/synthetic-replacement');
const {inspectRoster,template}=require('../../src/portfolio/field-roster');
const {property}=require('../fixtures/synthetic-portfolio');
const {codes}=require('../../src/portfolio/replacement-review');
const check=(edit=()=>{})=>{
 const file=example(),s=file.taiba.replacement;
 edit(s,s.options.rebuild,file);
 return inspectRoster(JSON.stringify(file),scope);
};
const review=fn=>check(fn).cards[22].replacement;
const plan=fn=>review(fn).options.find(p=>p.code==='rebuild');
assert.equal(template(true).assets[0].replacement.monthlyNet.length,120);
const baseline=review();
assert.deepEqual(baseline.issues,[]);
assert.deepEqual(baseline.leaders,['hold']);
assert.equal(baseline.reviews.length,16);
assert(!baseline.externalProviderCallAuthorized&&!baseline.transactionAuthorized&&!baseline.productionAuthorized);
assert(!JSON.stringify(baseline).includes('TEST-'));
const result=plan();
assert.equal(result.ledger.length,11);
assert.deepEqual(result.ledger.map(l=>l.flow),[-10000000,-10540000,-540000,...Array(7).fill(1755000),23692500]);
assert.equal(result.npv,-5827809.23);
assert.equal(result.costLimit,13842314.78);
assert(Math.abs(result.requiredGross-3954064.66)<.02);
assert(result.requiredOccupancy>100);
assert(Math.abs(result.irr-.06988489145)<1e-9);
assert.equal(result.lost,1080000);
assert.equal(result.risk.draws,256);
assert.deepEqual(result.risk,plan().risk);
assert(result.risk.p10<=result.risk.median&&result.risk.median<=result.risk.p90);
const stress=plan((s,p)=>Object.assign(p,{works:3,first:65,displaced:100000,cap:7}));
assert(Math.abs(stress.npv+6795961.75)<.02);
assert(plan((s,p)=>p.first=60).npv<result.npv);
assert.equal(plan((s,p)=>p.waqf=false).reason,'barred');
assert.equal(plan((s,p)=>p.legal=false).npv,undefined);
assert.equal(plan((s,p)=>p.physical=null).reason,'evidence');
assert.equal(plan((s,p)=>p.sourceDate='2027-10-31').reason,'evidence');
assert.equal(plan((s,p)=>p.cost=-1).reason,'numbers');
assert.equal(plan((s,p)=>p.works=9).reason,'time');
assert.equal(plan((s,p)=>p.share=50).reason,'terms');
assert.equal(plan((s,p)=>p.netSale=1).reason,'terms');
assert.equal(plan((s,p)=>p.retained=1).reason,'time');
assert.equal(plan((s,p)=>p.occupancy=85).reason,'numbers');
for(const fn of [s=>s.capital=null,s=>s.stress.cost=null,s=>s.siteArea++,s=>s.caseId='STALE',
 s=>s.monthlyNet.pop(),s=>s.monthlyNet[7]=null,s=>s.landNOI=null,s=>s.options.extra={},
 (s,p,f)=>f.assets[1].identityConflict=true,(s,p,f)=>f.taiba.proof=null]){
 assert.equal(review(fn).options.length,0);
}
assert.deepEqual(review(s=>delete s.options.phase).leaders,[]);
assert.equal(plan(s=>s.capital=1000000).reason,'capital');
assert.equal(plan(s=>s.capital=20000000).reason,'stressFunding');
const cash=plan(s=>{s.reserve=0;s.monthlyNet[0]=-500;s.monthlyNet[1]=500;});
assert.equal(cash.shortMonth,1);
assert.equal(cash.reserveNeeded,500);
assert.equal(cash.reason,'reserve');
assert.equal(plan(s=>{s.reserve=0;s.monthlyNet[24]=-500;}).reason,'stressFunding');
const positive=check((s,p)=>p.cost=10000000);
assert.deepEqual(positive.radar.map(r=>r.slot),[23]);
assert.deepEqual(positive.radar[0].leaders,['rebuild']);
const all=review((s,p)=>{
 for(const code of codes)if(code!=='rebuild')s.options[code]={...p,works:0,upfront:100,termsRef:'TEST-TERMS'};
 s.options.wait.wait=2;
 Object.assign(s.options.phase,{works:2,retained:50});
 s.options.partner.share=50;
 s.options.reinvest.netSale=6750000;
});
assert.equal(all.options.length,10);
assert(all.options.every(p=>!p.reason));
const by=k=>all.options.find(o=>o.code===k);
assert.equal(by('phase').lost,540000);
assert.equal(by('partner').stable,1147500);
assert.equal(by('reinvest').ledger[0].flow,-13250000);
assert.equal(by('wait').ledger[2].flow,-20000000);
assert.equal(by('wait').ledger[1].flow,0);
assert.equal(by('operate').firstOperationalYear,1);
const repairs=plan(s=>s.repairs=100000);
assert.equal(repairs.ledger[1].avoidedRepairs,100000);
assert(repairs.npv>result.npv);
const file=example(),r=file.assets[0],fixture=property(1);
fixture.raw.actual.expenses='150000.01';
const {bankRentStatement:bank,costs,periodStart}=fixture.payload;
r.proof={title:r.title,propertyRef:r.propertyRef,areaSqm:r.area,recordedOn:r.asOf,deedRef:'DEED-A',reviewRef:'REVIEW-A',
 bankRef:'BANK-A',costRef:'COST-A',asOf:r.asOf,currency:'SAR',costs,periodStart,...bank.balances,entries:bank.entries,
 leases:fixture.rows.map(l=>({leaseId:l.leaseId,hash:l.leaseEvidenceHashSha256}))};
r.replacement={...file.taiba.replacement,propertyRef:r.propertyRef,landNOI:1,landValue:1};
const snapshot=fixture.capture().snapshot;
r.proof.bankRef=bank.sourceRef;
r.proof.entries=r.proof.entries.map((e,i)=>({...e,evidenceRef:'SYNTH-RECEIPT-'+i}));
const settlement=r.proof.settlement={basis:'ACCRUAL',periodStart,asOf:r.asOf,actualRef:r.actualRef,
 accountRef:snapshot.account,statementRef:bank.sourceRef,reviewRef:'SYNTH-SETTLEMENT',
 exceptions:[],exceptionCount:0,adjustments:[{kind:'CONCESSION',sourceRef:'SYNTH-REDUCTION',date:r.asOf,amountMinor:4000000}]};
const incomeCard=()=>inspectRoster(JSON.stringify(file),scope,[snapshot]).cards[0];
assert.equal(incomeCard().settlement?.noi,80999999,JSON.stringify(incomeCard().issues));
assert.equal(incomeCard().settlement.billed,100000000);
assert.equal(incomeCard().settlement.net,99000000);
assert(!JSON.stringify(incomeCard()).includes('SYNTH-RECEIPT'));
for(const mutate of [
 p=>delete p.settlement,p=>p.settlement.adjustments[0].amountMinor--,
 p=>p.settlement.adjustments[0].kind='UNKNOWN',p=>p.settlement.accountRef='UNRELATED',
 p=>p.settlement.exceptionCount++,p=>p.settlement.reviewRef=bank.reviewRef,
 p=>p.entries[0].ledgerEventId='WRONG',p=>p.entries[0].evidenceRef=p.entries[1].evidenceRef,
 p=>p.settlement.exceptions.push({status:'PENDING'}),
 p=>p.settlement.adjustments[0].date='2020-01-01',p=>p.entries[0].amountMinor++,
 p=>p.settlement.adjustments[0].amountMinor=-1
]){
 const before=r.proof;r.proof=structuredClone(before);mutate(r.proof);
 const held=incomeCard();
 assert(!held.reconciled&&!held.settlement&&!held.replacement.productivity,String(mutate));
 r.proof=before;
}
{
 r.incomeReviewRequired=true;
 assert(!incomeCard().settlement&&incomeCard().proofGaps.includes('fieldTrail'));
 const hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
 const trail=r.proof.fieldTrail={
  propertyRef:r.propertyRef,title:r.title,areaSqm:r.area,periodStart,asOf:r.asOf,
  rightsRef:'SYNTH-RIGHTS',parcelRef:'SYNTH-PARCEL',planRef:'SYNTH-PLAN',reviewRef:'SYNTH-CONTROL',
  statementSha256:hash('bank'),deedSha256:hash('title'),
  contracts:r.proof.leases.map(l=>({...l,propertyRef:r.propertyRef,title:r.title,signedContractRef:'SIGNED-'+l.leaseId})),
  expenses:costs.filter(x=>x.kind==='OPERATING').map(e=>({...e,invoiceLineRef:'LINE-'+e.ref,date:r.asOf})),
  receipts:fixture.payload.receivablesLedger.events.filter(v=>v.type==='RECEIPT')
   .map(e=>({...e,receiptSha256:hash(e.id)}))
 };
 const reg=trail.register={propertyRef:trail.propertyRef,title:trail.title,asOf:trail.asOf,deedSha256:trail.deedSha256,parcelRef:trail.parcelRef,planRef:trail.planRef,rightsRef:trail.rightsRef,areaSqm:trail.areaSqm,rightToLease:true,extractRef:'REGISTRY-A',reviewRef:'REGISTRY-B',recordCount:4,contracts:fixture.rows.map(l=>({title:trail.title,leaseId:l.leaseId,unitRef:l.unitRef,start:l.start,expiry:l.expiry,hash:l.leaseEvidenceHashSha256,sealedOn:l.start,status:'ACTIVE',statusRef:'STATUS-'+l.leaseId}))};
 reg.contracts.push({...reg.contracts[0],leaseId:'OLD-LEASE',status:'NOT_EFFECTIVE',statusRef:'STATUS-OLD',dispositionRef:'VOID-CERT',disposedOn:trail.periodStart});
 trail.statement={statementSha256:trail.statementSha256,sourceRef:bank.sourceRef,accountRef:bank.accountRef,currency:'SAR',periodStart,asOf:trail.asOf,reviewRef:'BANK-REVIEW-SEPARATE',rowCount:4,openingMinor:0,closingMinor:98999999,creditMinor:99000000,debitMinor:1,rows:[...bank.entries.map(e=>({...e,kind:'RENT'})),{reference:'NON-RENT',kind:'EXCLUDED',direction:'DEBIT',amountMinor:1,date:trail.asOf,reasonRef:'DOC-OTHER'}]};
 for(const item of trail.receipts)item.scheduledMinor=item.feeBasisMinor=item.amountMinor;
 trail.receipts[0].scheduledMinor+=100;
 trail.receipts[0].difference={status:'RESOLVED',scheduleDeltaMinor:100,feeBasisDeltaMinor:0,sourceRef:'SERVICE-A',resolutionRef:'SERVICE-B'};
 const events=fixture.payload.receivablesLedger.events;
 trail.schedule=events.filter(e=>e.type==='CHARGE').map((e,i)=>{
  const part=events.find(v=>v.type==='ALLOCATION'&&v.chargeId===e.id);
  const serviceMinor=i===0?100:0;
  return {chargeId:e.id,leaseId:e.leaseId,reference:e.reference,contractHash:reg.contracts[i].hash,
   page:2,installment:1,sourceRef:'SIGNED-SCHEDULE-'+i,periodStart:e.periodStart,
   periodEndExclusive:e.periodEndExclusive,dueDate:e.dueDate,rentMinor:e.amountMinor,
   taxMinor:0,serviceMinor,grossMinor:e.amountMinor+serviceMinor,
   parts:[{allocationId:part.id,receiptId:part.receiptId,rentMinor:part.amountMinor,taxMinor:0,serviceMinor}]};
 });
 trail.cutoffs={propertyRef:trail.propertyRef,accountRef:bank.accountRef,periodStart,asOf:trail.asOf,
  openingRef:'OPENING-BOOK',closingRef:'CLOSING-BOOK',reviewRef:'BALANCE-REVIEW',
  leases:fixture.rows.map(l=>({leaseId:l.leaseId,contractHash:l.leaseEvidenceHashSha256,sourceRef:'BOOK-'+l.leaseId,
   opening:{outstandingMinor:0,unallocatedMinor:0,deferredMinor:0},
   closing:{outstandingMinor:l.leaseId==='L2'?1000000:0,unallocatedMinor:0,deferredMinor:0}}))};
 const grossLine=trail.statement.rows[0];
 grossLine.componentsRef='SYNTH-COMPONENT-A';
 grossLine.components=[{receiptId:trail.receipts[0].id,rentMinor:grossLine.amountMinor,taxMinor:0,serviceMinor:100}];
 grossLine.amountMinor+=100;trail.statement.creditMinor+=100;trail.statement.closingMinor+=100;
 trail.expenseBasis=trail.expenses.map((e,i)=>({
  costRef:e.ref,invoiceLineRef:e.invoiceLineRef,invoiceRef:'SYNTH-INVOICE',
  invoiceSha256:hash('invoice'),line:i+1,basisRef:'SYNTH-BASIS-'+i,
  kind:'OPERATING',netMinor:e.amountMinor+300,taxMinor:100,grossMinor:e.amountMinor+400,
  recoverableMinor:100,otherShareMinor:200,outsidePeriodMinor:100
 }));
 const report={propertyRef:r.propertyRef,sourceRef:'SYNTH-MONTH',currency:'SAR',periodStart,
  leaseId:'L2',contractHash:fixture.rows.find(l=>l.leaseId==='L2').leaseEvidenceHashSha256,
  monthStart:'2026-10-01',monthEnd:'2026-10-31',dataThrough:'2026-10-31',generatedOn:'2026-10-31',
  dateBasis:'FIXED',latestDueDate:'2026-10-01',balanceBasis:'DUE',annualMinor:10000000,dueMinor:10000000,
  monthlyMinor:9000000,cumulativeMinor:9000000,remainingMinor:1000000};
 r.collectionReports=[report];
 const checked=incomeCard();
 assert.equal(checked.collectionReview.rows[0]?.overdue,1000000,JSON.stringify(checked.collectionReview));
 assert.equal(checked.settlement?.noi,80999999);
 assert(!JSON.stringify(checked).includes('SYNTH-MONTH'));
 for(const patch of [{monthlyMinor:1},{latestDueDate:'2026-11-01'},{dataThrough:'2026-09-30'},
  {dateBasis:'DYNAMIC'},{annualMinor:1},{dueMinor:1},{cumulativeMinor:1},{remainingMinor:0},
  {currency:'USD'},{generatedOn:'2026-11-01'},{contractHash:'other'},{monthEnd:'2026-10-30'},
  {propertyRef:'other'},{periodStart:'2026-01-01'},{monthStart:'2026-02-30'},{monthlyMinor:null}]){
  r.collectionReports=[{...report,...patch}];
  const card=incomeCard();
  assert(card.collectionReview.held&&card.proofGaps.includes('collectionReport')&&!card.reconciled&&
   !card.settlement&&!card.replacement.productivity,JSON.stringify(patch));
 }
 r.collectionReports=[report,{...report,sourceRef:'ANOTHER'}];
 assert(incomeCard().collectionReview.invalid);
 assert(inspectRoster(JSON.stringify(file),scope).cards[0].issues.includes('collectionSource'));
 delete r.collectionReports;
 const matched=incomeCard();
 assert.deepEqual(matched.settlement?.expenseBasis,{gross:15000801,recoverable:200,otherShare:400,outsidePeriod:200,owner:15000001,fees:0});
 assert(!JSON.stringify(matched).includes('SYNTH-INVOICE'));
 assert.deepEqual(matched.settlement?.collections,{gross:99000100,rent:99000000,tax:0,service:100,transfers:3});
 assert.equal(matched.settlement.noi,80999999);
 assert.deepEqual(matched.settlement?.trail,{receipts:3,expenseLines:2,register:{records:4,active:3},statementRows:4,differences:1,scheduleRows:3},JSON.stringify(matched.issues));
 for(const [gap,changes] of Object.entries({
  leaseStatus:[t=>delete t.register,t=>t.register.contracts.pop(),t=>t.register.rightToLease=false,
   t=>t.register.areaSqm++,t=>t.register.contracts[0].hash='other',t=>t.register.contracts[0].unitRef='other',
   t=>t.register.contracts[0].expiry='2025-02-01',t=>t.register.contracts[3].status='ACTIVE',
   t=>delete t.register.contracts[3].dispositionRef,t=>t.register.contracts[3].statusRef=t.register.reviewRef,
   t=>Object.assign(t.register.contracts[3],{status:'ENDED',endedOn:t.periodStart})],
  statementPeriod:[t=>t.statement.rows[0].ledgerEventId=t.receipts[1].id,
   t=>t.statement.rows[3].components=[],t=>t.statement.rows[0].allocations=[],t=>delete t.statement,t=>t.statement.periodStart='2023-01-01',t=>t.statement.rows.pop(),
   t=>t.statement.closingMinor++,t=>t.statement.creditMinor++,t=>t.statement.rows[0].amountMinor++,
   t=>delete t.statement.rows[3].reasonRef,t=>t.statement.rows[3].reference=t.statement.rows[0].reference,
   t=>t.statement.rows[0].kind='EXCLUDED',t=>t.statement.rows[3].date='2021-01-01'],
  expenseBasis:[t=>delete t.expenseBasis,t=>t.expenseBasis.pop(),t=>t.expenseBasis[0].line=2,
   t=>t.expenseBasis[1].invoiceRef='ALIAS',t=>t.expenseBasis[0].invoiceSha256=hash('changed'),
   t=>t.expenseBasis[0].invoiceSha256=t.statementSha256,t=>t.expenseBasis[0].basisRef=t.reviewRef,
   t=>t.expenseBasis[1].invoiceLineRef=t.expenseBasis[0].invoiceLineRef,t=>t.expenseBasis[1].costRef='RESERVE',
   t=>t.expenseBasis[1].grossMinor++,t=>t.expenseBasis[0].recoverableMinor++,
   t=>t.expenseBasis[0].otherShareMinor--,t=>t.expenseBasis[0].outsidePeriodMinor++,
   t=>t.expenseBasis[0].kind='FINANCE',t=>t.expenseBasis[0].kind='COLLECTION_FEE',
   t=>t.expenseBasis[0].otherShareMinor=-1,t=>t.expenseBasis[0].basisMinor=100],
  bankComponents:[t=>t.statement.rows[0].components[0].taxMinor++,
   t=>t.statement.rows[0].componentsRef=t.statement.reviewRef,
   t=>t.statement.rows[0].components[0].receiptId=t.receipts[1].id,
   t=>{const p=t.statement.rows[0].components[0];p.taxMinor=100;p.serviceMinor=0;},
   t=>{const l=t.statement.rows[0];delete l.components;delete l.componentsRef;
    l.amountMinor-=100;t.statement.creditMinor-=100;t.statement.closingMinor-=100;}],
  balanceCutoffs:[t=>delete t.cutoffs,t=>t.cutoffs.periodStart=t.asOf,t=>t.cutoffs.leases.pop(),
   t=>t.cutoffs.leases[0].opening.outstandingMinor++,t=>t.cutoffs.leases[1].closing.unallocatedMinor++,
   t=>t.cutoffs.leases[0].contractHash=hash('prior'),t=>t.cutoffs.openingRef=t.cutoffs.closingRef,
   t=>t.cutoffs.leases[0].closing.deferredMinor++,t=>t.cutoffs.leases.reverse()[0].leaseId=t.cutoffs.leases[1].leaseId,
   t=>{t.cutoffs.leases[0].closing.outstandingMinor++;t.cutoffs.leases[1].closing.outstandingMinor--;}],
  scheduleBinding:[t=>delete t.schedule,t=>t.schedule.pop(),t=>t.schedule[0].contractHash=hash('previous'),
   t=>t.schedule[0].dueDate='2026-10-02',t=>t.schedule[0].page=0,t=>t.schedule[0].periodEndExclusive=t.asOf,
   t=>t.schedule[0].reference=t.schedule[1].reference,t=>t.schedule[0].grossMinor++,
   t=>t.schedule[0].rentMinor++,t=>t.schedule[0].taxMinor--,t=>t.schedule[0].parts.pop(),
   t=>t.schedule[0].parts[0].receiptId=t.schedule[1].parts[0].receiptId,
   t=>t.schedule[0].parts[0].serviceMinor--,t=>t.schedule[1].parts[0].rentMinor++,
   t=>t.schedule[1].parts[0].allocationId=t.schedule[0].parts[0].allocationId,
   t=>{t.receipts[0].scheduledMinor--;t.receipts[0].difference.scheduleDeltaMinor--; }],
  serviceReview:[t=>delete t.receipts[0].difference,t=>delete t.receipts[1].feeBasisMinor,
   t=>t.receipts[0].scheduledMinor++,t=>t.receipts[0].difference.status='OPEN',
   t=>t.receipts[0].difference.scheduleDeltaMinor=-100,t=>t.receipts[1].feeBasisMinor--]
 })){
  for(const change of changes){
   const v=r.proof.fieldTrail=structuredClone(trail);change(v);
   const card=incomeCard();
   assert(!card.reconciled&&!card.settlement&&!card.replacement.productivity&&card.issues.includes(gap),String(change));
  }
 }
 // A signed credit must reduce the gross schedule, never rental income.
 const credit=r.proof.fieldTrail=structuredClone(trail);
 credit.schedule[0].parts[0].serviceMinor=credit.schedule[0].serviceMinor=-900;
 credit.schedule[0].grossMinor=credit.schedule[0].rentMinor-900;
 credit.receipts[0].scheduledMinor=credit.receipts[0].amountMinor-900;
 credit.receipts[0].difference.scheduleDeltaMinor=-900;
 credit.statement.rows[0].components[0].serviceMinor=-900;
 credit.statement.rows[0].amountMinor-=1000;credit.statement.creditMinor-=1000;credit.statement.closingMinor-=1000;
 assert.equal(incomeCard().settlement?.noi,matched.settlement.noi);
 assert(!JSON.stringify(matched).includes(trail.statementSha256));
 for(const change of [
  t=>t.title='ANOTHER',t=>t.areaSqm++,t=>t.contracts[0].propertyRef='OTHER',t=>t.contracts[0].hash='bad',
  t=>t.receipts.pop(),t=>t.receipts[1].sourceRef=t.receipts[0].sourceRef,t=>t.receipts[0].amountMinor++,t=>t.receipts[0].date='2026-10-30',
  t=>t.receipts[0].reference=t.receipts[1].reference,t=>t.receipts[0].leaseId=t.receipts[1].leaseId,
  t=>t.receipts[0].receiptSha256=t.receipts[1].receiptSha256,t=>t.statementSha256=t.deedSha256,
  t=>t.expenses[0].date='2020-01-01',t=>t.expenses.pop(),t=>t.expenses[0].amountMinor--,
  t=>t.expenses[0].invoiceLineRef=t.expenses[1].invoiceLineRef,t=>t.reviewRef=r.proof.reviewRef
 ]){
  const v=r.proof.fieldTrail=structuredClone(trail);change(v);
  const card=incomeCard();
  assert(!card.reconciled&&!card.settlement&&!card.replacement.productivity&&card.issues.includes('fieldTrail'),String(change));
 }
 delete r.proof.fieldTrail;delete r.incomeReviewRequired;
 console.log('Synthetic deed, signed lease, receipt, bank document and invoice trail verified');
}
console.log('Synthetic accrual, bank movement, receipt reference and exception controls verified');
const linked=()=>inspectRoster(JSON.stringify(file),scope,[snapshot]).cards[0].replacement;
assert.equal(linked().productivity.noi,snapshot.actual/100);
assert.equal(linked().productivity.value,snapshot.value/100);
assert.equal(linked().productivity.rentGap,-220000);
r.proof.entries[0].amountMinor++;
assert.deepEqual(linked().issues,['controls']);
console.log('Synthetic replacement checks: incremental flows, stress, 10 paths, 120 months, identity and live portfolio controls');
{
 const {reviewReplacement}=require('../../src/ai/replacement-handoff');
 const data=example(),scopeFor={...scope,propertyRef:data.taiba.propertyRef};
 const handoff=(s=scopeFor)=>reviewReplacement(s,JSON.stringify(data),[],23,'rebuild',{}, {});
 const one=handoff();
 assert.equal(one.reviews.length,16);
 assert(one.reviews.every(v=>v.state==='MISSING_INPUT'&&!v.binding));
 assert.equal(one.decision,'HOLD_NOT_AUTHORIZED');
 assert.throws(()=>handoff({...scopeFor,propertyRef:'OTHER'}));
 data.taiba.replacement.reserve++;
 assert.notEqual(handoff().studyHash,one.studyHash);
 data.taiba.replacement.options.rebuild.waqf=false;
 assert.throws(()=>handoff());
}
assert.deepEqual(review(s=>s.life=5).issues,['life']);
assert.deepEqual(review(s=>{s.life=5;s.continuityRef='TEST-REPAIRS';}).issues,[]);
assert.deepEqual(review((s,p)=>{p.legal=false;delete p.legalRef;}).issues,['incomplete']);
console.log('Synthetic handoff: 16 specialist routes, withheld missing packets, study binding and economic life checks');

{
 const d=example(),land=d.assets[8];
 land.kind='land';
 land.incomeEvidence='PENDING-REVIEW-ONLY';
 const checkLand=()=>inspectRoster(JSON.stringify(d),scope).cards[8];
 assert(checkLand().income&&checkLand().proofGaps.includes('provisionalIncome'));
 land.incomeEvidence=null;
 land.incomeReviewRequired=true;
 assert(checkLand().income&&checkLand().proofGaps.includes('settlement'));
 assert(!checkLand().reconciled);
}

// Equal opening and closing balances must not cancel the evidence for either leg.
{
 const {reconcileCutoffs}=require('../../src/portfolio/income-cutoffs');
 const zero={outstandingMinor:0,unallocatedMinor:0};
 const term={leaseId:'LEASE',hash:'SYNTH-CONTRACT',opening:zero,closing:zero,cash:120000,rent:120000,
  segments:[{start:'2025-01-01',through:'2027-12-31',annualMinor:120000}]};
 const dates=['2025-09-01','2026-03-01','2026-09-01','2027-03-01'];
 const charges=dates.slice(0,3).map((date,i)=>({id:'C'+i,date,leaseId:term.leaseId,amountMinor:60000,
  periodStart:date,periodEndExclusive:dates[i+1],creditedMinor:0}));
 const c={terms:[term],charges};
 const balances={...zero,deferredMinor:20000};
 const p={propertyRef:'TEST',periodStart:'2026-01-01',asOf:'2026-12-31',
  fieldTrail:{cutoffs:{periodStart:'2026-01-01',asOf:'2026-12-31',propertyRef:'TEST',accountRef:'RENT',
   openingRef:'OPEN',closingRef:'CLOSE',reviewRef:'REVIEW',
   periodSplits:[
    {chargeId:'C0',leaseId:'LEASE',contractHash:term.hash,priorMinor:40000,periodMinor:20000,futureMinor:0,
     journalLineRef:'J0',priorRecognitionRef:'PRIOR'},
    {chargeId:'C2',leaseId:'LEASE',contractHash:term.hash,priorMinor:0,periodMinor:40000,futureMinor:20000,
     journalLineRef:'J2'}],
   leases:[{leaseId:'LEASE',contractHash:term.hash,
    sourceRef:'BOOK',opening:balances,closing:balances}]}},
  settlement:{accountRef:'RENT',adjustments:[{kind:'RELEASED',date:'2026-02-28',chargeId:'C0',leaseId:'LEASE',amountMinor:20000},
   {kind:'DEFERRED',date:'2026-09-01',chargeId:'C2',leaseId:'LEASE',amountMinor:20000}]}};
 const run=(data,controls)=>reconcileCutoffs(data,controls,()=>{});
 assert.deepEqual(run(p,c),{openingDeferred:20000,released:20000,deferred:20000,closingDeferred:20000});
 const monthly=structuredClone(p);
 monthly.settlement.adjustments[0].amountMinor=10000;
 monthly.settlement.adjustments.push({...monthly.settlement.adjustments[0],date:'2026-01-31'});
 assert.equal(run(monthly,c).released,20000);
 monthly.settlement.adjustments[2].amountMinor++;
 monthly.settlement.adjustments[0].amountMinor--;
 assert.throws(()=>run(monthly,c));
 for(const mutate of [
  a=>delete a.fieldTrail.cutoffs.periodSplits,
  a=>a.fieldTrail.cutoffs.periodSplits[0].priorMinor++,
  a=>a.fieldTrail.cutoffs.periodSplits[1].contractHash='OTHER',
  a=>a.fieldTrail.cutoffs.periodSplits.push(a.fieldTrail.cutoffs.periodSplits[0]),
  a=>{const t=a.fieldTrail.cutoffs.periodSplits[1];t.periodMinor++;t.futureMinor--;},
  a=>a.settlement.adjustments[0].date='2026-02-27',
  a=>a.settlement.adjustments[1].date='2026-08-31',
  (a,b)=>a.settlement.adjustments.splice(0),
  (a,b)=>a.settlement.adjustments.reverse()[0].chargeId='C1',
  (a,b)=>a.settlement.adjustments[1].leaseId='OTHER',
  (a,b)=>a.settlement.adjustments.forEach(x=>x.amountMinor++),
  (a,b)=>b.charges[0].creditedMinor=1,
  (a,b)=>b.charges[2].amountMinor++,
  (a,b)=>b.terms[0].segments[0].through='2026-12-31'
 ]){
  const data=structuredClone(p),controls=structuredClone(c);
  mutate(data,controls);assert.throws(()=>run(data,controls));
 }
 console.log('Synthetic equal carry-over: both movements required, mismatched lease, timing and amount held');
}

{
 const {reconcileComponents}=require('../../src/portfolio/bank-components');
 // One pooled bank credit and one partial receipt. Same gross total is
 // insufficient when tax is shifted from one receipt to another.
 const entries=[
  {reference:'G-1',amountMinor:3000,direction:'CREDIT',allocations:[
   {ledgerEventId:'A',amountMinor:1000},{ledgerEventId:'B',amountMinor:2000}]},
  {reference:'G-2',amountMinor:1000,direction:'CREDIT',ledgerEventId:'B'}];
 const f={receipts:[{id:'A',amountMinor:1000},{id:'B',amountMinor:3000}],schedule:[{parts:[
  {receiptId:'A',taxMinor:150,serviceMinor:20},{receiptId:'B',taxMinor:450,serviceMinor:-20}]}],
  statement:{rows:[
   {reference:'G-1',amountMinor:3450,componentsRef:'TRACE-1',components:[
    {receiptId:'B',rentMinor:2000,taxMinor:300,serviceMinor:-20},
    {receiptId:'A',rentMinor:1000,taxMinor:150,serviceMinor:20}]},
   {reference:'G-2',amountMinor:1150,componentsRef:'TRACE-2',components:[
    {receiptId:'B',rentMinor:1000,taxMinor:150,serviceMinor:0}]}]}};
 const review=x=>reconcileComponents(x,entries,()=>{});
 assert.deepEqual(review(f),{gross:4600,rent:4000,tax:600,service:0,transfers:2});
 for(const change of [
  ([a,b])=>{a.taxMinor--;b.taxMinor++;},
  ([a,b])=>{a.serviceMinor=b.serviceMinor=0;},
  ([a,b])=>{a.rentMinor++;b.rentMinor--;},
  ([a,b])=>{a.receiptId=b.receiptId;}
 ]){
  const copy=structuredClone(f);
  change(copy.statement.rows[0].components);
  assert.throws(()=>review(copy),/BANK_COMPONENTS/);
 }
 console.log('Synthetic split credits, mixed VAT and signed services verified');
}

{
 const {reconcileExpenses}=require('../../src/portfolio/expense-basis');
 const f={receipts:[{id:'R',leaseId:'L',feeBasisMinor:10050}],expenses:[{ref:'C',invoiceLineRef:'I',leaseId:'L',amountMinor:101}],
  expenseBasis:[{kind:'COLLECTION_FEE',receiptId:'R',costRef:'C',invoiceLineRef:'I',line:1,invoiceRef:'SYNTH-INVOICE',
   invoiceSha256:'ab'.repeat(32),basisRef:'B',agreementLineRef:'A',basisMinor:10050,rateBps:100,
   netMinor:101,taxMinor:15,grossMinor:116,recoverableMinor:15,outsidePeriodMinor:0,otherShareMinor:0}]};
 const check=(x,amount=101)=>reconcileExpenses(x,amount,()=>{});
 assert.equal(check(f).fees,101);
 for(const change of [t=>t.rateBps=101,t=>t.basisMinor++,t=>t.receiptId='OTHER',t=>t.rateBps=1.5,t=>t.kind='OPERATING']){
  const x=structuredClone(f);change(x.expenseBasis[0]);assert.throws(()=>check(x));
 }
 const duplicate=structuredClone(f);
 duplicate.expenses.push({...f.expenses[0],ref:'C2',invoiceLineRef:'I2'});
 duplicate.expenseBasis.push({...f.expenseBasis[0],line:2,costRef:'C2',invoiceLineRef:'I2'});
 assert.throws(()=>check(duplicate,202));
 console.log('Synthetic invoice exclusions, fee rounding and duplicate fee hold verified');
}

// The next instalment is not overdue. A later reversal cannot rewrite June.
{
 const {collectionReader,reviewReports}=require('../../src/portfolio/collection-reports');
 const leaseId='LEASE',caseId='CASE',start='2026-01-01',june='2026-06-30';
 const event=(type,id,date,amountMinor,fields)=>({caseId,type,id,date,amountMinor,
  sourceRef:'DOC-'+id,reviewRef:'AUDIT-'+id,reference:id,leaseId,reason:'TEST',...fields});
 const events=[
  event('CHARGE','D1',start,600,{dueDate:start,periodStart:start,periodEndExclusive:'2026-07-01'}),
  event('RECEIPT','R1',start,650),
  event('ALLOCATION','A1',start,600,{receiptId:'R1',chargeId:'D1'}),
  event('REFUND','F1','2026-02-02',50,{receiptId:'R1'}),
  event('CHARGE','D2','2026-05-01',600,{dueDate:'2026-07-31',periodStart:'2026-07-01',periodEndExclusive:'2027-01-01'}),
  event('REVERSAL','V1','2026-07-01',null,{targetId:'A1'}),
  event('CREDIT','K1','2026-07-02',100,{chargeId:'D1'})
 ];
 const snapshot={property:'PROP',start,asOf:'2026-12-31',leases:[{hash:'H',rent:1200}]};
 const controls={terms:[{leaseId,hash:'H',start,expiry:snapshot.asOf}],collectionAt:collectionReader({
  caseId,leases:[{leaseId,startDate:start,endDate:'2027-01-01'}]},events)};
 const report={leaseId,propertyRef:'PROP',sourceRef:'JUNE',currency:'SAR',contractHash:'H',periodStart:start,
  monthStart:'2026-06-01',monthEnd:june,dataThrough:june,generatedOn:june,dateBasis:'FIXED',latestDueDate:start,
  balanceBasis:'ANNUAL',annualMinor:1200,dueMinor:600,monthlyMinor:0,cumulativeMinor:600,remainingMinor:600};
 const july={...report,sourceRef:'JULY',monthStart:'2026-07-01',monthEnd:'2026-07-31',generatedOn:'2026-07-31',
  latestDueDate:'2026-07-31',dataThrough:'2026-07-31',balanceBasis:'DUE',dueMinor:1100,remainingMinor:1100};
 const result=reviewReports([july,report],snapshot,controls);
 assert.equal(result.held,false,JSON.stringify(result));
 assert.deepEqual(result.rows.map(v=>[v.annualRemainder,v.remaining,v.overdue]),[[600,1100,500],[600,0,0]]);
 assert.deepEqual(reviewReports([{...report,monthlyMinor:600}],snapshot,controls).rows[0].errors,['monthly']);
 assert(reviewReports([{...report,balanceBasis:'DUE'}],snapshot,controls).held);
 assert(reviewReports([report,{...july,sourceRef:' june '}],snapshot,controls).invalid);
}
