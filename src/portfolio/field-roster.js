'use strict';
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {roster,scenario}=require('../lifecycle/academy');
const {marketReview,validProjectRef:valid}=require('../lifecycle/price-value-cost');
const {key,dated}=require('../lifecycle/study-scope');
const {portfolioLinks}=require('./asset-capital');
const {checkDeed,registryHolds,sharedLeaseHolds}=require('./field-evidence');
const {replacementReview,emptyStudy,radar}=require('./replacement-review');
const MAX_BYTES=4*1024*1024;
const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const reference=v=>typeof v==='string'&&v.length<=160&&valid(v);
const issue=(list,name,ok)=>{if(!ok&&!list.includes(name))list.push(name);};
function check(ok){if(!ok)throw Error('ROSTER');}
function template(includeReplacement=false){
 const base=()=>({...(includeReplacement===true?{replacement:emptyStudy()}:{}),propertyRef:null,title:null,kind:null,use:null,source:null,sourceDate:null,asOf:null,area:null,
  proof:null,identityChecked:false,rightsChecked:false,locationEvidence:null,useEvidence:null,incomeEvidence:null,
  annualExpensesEvidence:null,actualRef:null,valueRef:null,market:{location:null,right:null,sales:[]}});
 const plan=()=>({name:null,basis:null,method:null,months:null,delay:null,capacity:null,rate:null,occupancy:null,
  works:null,reserve:null,expenses:null,exit:null,conflict:null});
 return {caseId:null,assets:Array.from({length:22},base),taiba:{...base(),kind:'land',first:1200,second:1000,
  discount:12,limit:null,scenarioSource:null},plans:Array.from({length:5},plan)};
}
function assessMarket(row,reserved){
 const market=row.market;
 if(!plain(market)||!Array.isArray(market.sales)||!market.sales.length)return {reason:'sales',count:0};
 if(market.sales.length>100)return {reason:'size',count:0};
 // A target in this run cannot provide a sale price, even for a different target.
 if(market.sales.some(s=>reserved.has(key(s?.source))||reserved.has(key(s?.propertyRef))))return {reason:'overlap',count:0};
 try{
  const r=marketReview({...row,market:{...market,detailedSales:true}});
  const exclusions={};
  for(const code of r.checks)if(code!=='eligible')exclusions[code]=(exclusions[code]??0)+1;
  const b=r.balance;
  return {count:r.count,exclusions,reason:b.reason,days:b.days?.count??null,projects:b.projects?.count??null,
   divergencePct:b.divergencePct,ordinary:r.datedIndication,byDay:b.days?.value??null,byProject:b.projects?.value??null};
 }catch{return {reason:'invalid',count:0};}
}
function landCases(x,plans,identityClear){
 const names=plans.map(p=>key(p?.name));
 return plans.map((p,i)=>{
  const issues=[];
  issue(issues,'identity',identityClear);
  issue(issues,'assumptions',x.first===1200&&x.second===1000&&x.discount===12&&reference(x.scenarioSource)&&
   (x.limit==null||(Number.isFinite(x.limit)&&x.limit>0)));
  issue(issues,'plan',plain(p)&&reference(p.name)&&names.indexOf(names[i])===names.lastIndexOf(names[i])&&
   reference(p.basis)&&p.conflict===false&&typeof p.method==='string');
  const results=[];
  if(!issues.length)for(const price of [1200,1000]){
   const r=scenario(x,p,price);
   if(r.issues.length){issues.push(...r.issues);break;}
   results.push({price,npv:r.npv,annualIrr:r.annualIrr,target:r.target,negotiation:r.negotiation});
  }
  return {slot:i+1,issues,results:issues.length?[]:results};
 });
}
// Never deserialize a claimed portfolio result. Only live, validated snapshots
// (including replays from the encrypted archive) can corroborate income links.
function inspectRoster(text,scope,assets=[]){
 check(typeof text==='string'&&text.length<=MAX_BYTES&&new TextEncoder().encode(text).length<=MAX_BYTES);
 const input=assertPlainJson(JSON.parse(text),{maxDepth:22,maxNodes:95000});
 check(plain(input)&&Array.isArray(input.assets)&&input.assets.length===22&&plain(input.taiba)&&
  Array.isArray(input.plans)&&input.plans.length===5&&input.assets.every(plain));
 const rows=[...input.assets,input.taiba];
 const common=roster(rows),reserved=new Set(),counts=new Map();
 const caseOk=reference(scope?.caseId)&&dated(scope.asOf)&&input.caseId===scope.caseId;
 const links=assets.length?portfolioLinks(assets):[];
 for(const row of rows)for(const field of ['propertyRef','title']){
  const id=key(row[field]);
  if(!id)continue;
  reserved.add(id);counts.set(id,(counts.get(id)??0)+1);
 }
 const deedCounts=new Map();
 for(const row of rows){
  const id=key(row.proof?.deedRef);
  if(id)deedCounts.set(id,(deedCounts.get(id)??0)+1);
 }
 const conflicts=registryHolds(rows),claimed=new Map();
 const cards=rows.map((row,i)=>{
  const issues=[...common[i].issues];
  const isTaiba=i===22;
  issue(issues,'caseId',caseOk);
  issue(issues,'asOf',dated(row.asOf)&&row.asOf===scope?.asOf);
  issue(issues,'identityChecked',row.identityChecked===true);
  issue(issues,'rightsChecked',row.rightsChecked===true);
  for(const k of ['source','use','propertyRef','title','locationEvidence','useEvidence']){
   issue(issues,k,reference(row[k]));
   if(['propertyRef','title'].includes(k)&&reference(row[k]))issue(issues,'duplicate',counts.get(key(row[k]))===1);
  }
  issue(issues,'kind',typeof row.kind==='string'&&(!isTaiba||row.kind==='land'));
  issue(issues,'area',Number.isFinite(row.area)&&row.area>=.01&&row.area<=1e10);
  const property=key(row.propertyRef),title=key(row.title);
  const matches=links.filter(a=>[key(a.property),key(a.title)].some(k=>k===property||k===title));
  const linked=caseOk&&matches.length===1&&key(matches[0].property)===property&&key(matches[0].title)===title&&
   matches[0].caseId===scope?.caseId&&matches[0].asOf===row.asOf;
  issue(issues,'collision',!matches.length||(!isTaiba&&linked));
  const deed=checkDeed(row)&&deedCounts.get(key(row.proof.deedRef))===1;
  if(row.proof!=null&&!deed)issues.push('deed');
  if(conflicts.has(row))issues.push('registry');
  const identityClear=!issues.some(k=>['caseId','asOf','propertyRef','title','identityChecked','duplicate','collision','deed','registry'].includes(k));
  const market=issues.length?{reason:'scope',count:0}:assessMarket(row,reserved);
  const requested=row.collectionReports!==undefined;
  const collectionReview=requested&&linked&&!isTaiba&&matches[0].statementComplete
   ?matches[0].collectionReports(row.collectionReports):null;
  const fieldRequired=requested||(row.incomeReviewRequired!==undefined&&row.incomeReviewRequired!==false)||row.proof?.fieldTrail!==undefined||key(row.incomeEvidence).endsWith('-review-only');
  const settlementRequested=requested||fieldRequired||row.proof?.settlement!=null;
  const income=!isTaiba&&(row.kind!=='land'||settlementRequested||!!matches.length||reference(row.incomeEvidence)||
   ['leases','entries','costs'].some(k=>row.proof?.[k]!=null));
  if(income){
   for(const k of ['incomeEvidence','annualExpensesEvidence','actualRef','valueRef'])issue(issues,k,reference(row[k]));
   issue(issues,'snapshot',linked);
   if(linked){
    const a=matches[0];
    issue(issues,'actualRef',key(row.actualRef)===key(a.actualRef));
    issue(issues,'valueRef',key(row.valueRef)===key(a.valueRef));
    issue(issues,'statement',a.statementComplete);
   }
  }
  const proofGaps=deed?[]:['deed'];
  if(requested&&(!collectionReview||collectionReview.held)){
   const code=collectionReview?'collectionReport':'collectionSource';
   proofGaps.push(code);issues.push(code);
  }
  if(conflicts.has(row))proofGaps.push('registry');
  if(income)proofGaps.push(...(linked?matches[0].reviewProof(row.proof):['contracts','collections','costs']));
  let settlement;
  if(income&&(row.replacement!=null||settlementRequested)){
   if(key(row.incomeEvidence).endsWith('-review-only'))proofGaps.push('provisionalIncome');
   if(fieldRequired&&(!row.proof?.fieldTrail||(row.incomeReviewRequired!==undefined&&typeof row.incomeReviewRequired!=='boolean')))proofGaps.push('fieldTrail');
   if(fieldRequired){
    if(!row.proof?.fieldTrail?.register)proofGaps.push('leaseStatus');
    if(!row.proof?.fieldTrail?.statement)proofGaps.push('statementPeriod');
    if(!row.proof?.fieldTrail?.schedule?.length)proofGaps.push('scheduleBinding');
    if(!Array.isArray(row.proof?.fieldTrail?.expenseBasis))proofGaps.push('expenseBasis');
    if(!row.proof?.fieldTrail?.cutoffs)proofGaps.push('balanceCutoffs');
   }
   if(!row.proof?.settlement)proofGaps.push('settlement');
   else if(linked&&matches[0].statementComplete){
    const result=matches[0].settlement(row.proof);
    if(result.gap&&!proofGaps.includes(result.gap))proofGaps.push(result.gap);
    if(!result.gap)settlement=result;
   }
  }
  const reconciled=!issues.length&&!proofGaps.length;
  if(row.proof!=null||fieldRequired)for(const code of proofGaps)if(!issues.includes(code))issues.push(code);
  if(income&&linked&&!issues.length)claimed.set(i,matches[0]);
  return {slot:i+1,...(collectionReview?{collectionReview}:{}),...(reconciled&&settlement?{settlement}:{}),proofGaps,reconciled,villa:row.kind==='villa'&&!isTaiba,identityClear,issues,market,income,linked:!!linked&&!isTaiba,methods:issues.length?[]:common[i].methods};
 });
 for(const i of sharedLeaseHolds(rows,cards,links)){
  const card=cards[i];
  card.issues.push('sharedLease');
  card.proofGaps.push('sharedLease');
  card.methods=[];card.reconciled=false;delete card.settlement;
  claimed.delete(i);
 }
 const clear=cards.every(c=>c.identityClear);
 const plans=landCases(input.taiba,input.plans,!cards[22].issues.length&&clear);
 // Evaluate only after deed, bank, shared lease and roster conflict propagation.
 rows.forEach((row,i)=>{
  if(row.replacement==null)return;
  const link=claimed.get(i);
  const snapshot=link?assets[links.indexOf(link)]:null;
  const card=i===22&&!clear?{...cards[i],identityClear:false}:cards[i];
  cards[i].replacement=replacementReview({...row,caseId:scope?.caseId},card,snapshot);
 });
 const countsOut={identified:cards.filter(c=>c.identityClear).length,documented:cards.filter(c=>!c.issues.length).length,
  incomeLinks:cards.filter(c=>c.income&&c.linked&&!c.issues.length).length,unlisted:links.length-claimed.size,
  marketChecks:cards.filter(c=>c.market.reason===null).length,plans:plans.filter(p=>!p.issues.length).length};
 return {cards,plans,radar:radar(cards),controlsMatched:cards.filter(c=>c.reconciled).length,counts:countsOut,transactionAuthorized:false,independentlyVerified:false,finalValue:null};
}
module.exports={template,inspectRoster,MAX_BYTES};
