'use strict';
const {governance}=require('./model-governance');
const {researchCards}=require('./research-cards');
const {researchScores}=require('./offline-model-scoring');
const {DATA_CLASS}=require('./real-estate-model-candidates');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {propertyKey}=require('../market/paired-errors');
const hold={independentlyVerified:false,productionAuthorized:false,externalProviderCallAuthorized:false};
function check(ok){if(!ok)throw Error('LOCAL_RESEARCH_INPUT');}
function catalog(id){
 const {agent,models}=governance(id,DATA_CLASS.PUBLIC_SYNTHETIC);
 return {agent,models:[...models,...researchCards.map(card=>({...card,matched:card.tasks.includes(agent.task)}))],...hold};
}
// Reference labels are entered separately from model responses.
function benchmark(id,reference,responses){
 assertPlainJson(reference);assertPlainJson(responses);
 const {agent,models}=catalog(id);
 const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
 // Keep answer keys out of response rows and provider output out of labels.
 const fields=(row,keys)=>row&&Object.keys(row).every(k=>keys.includes(k));
 check(fields(reference,['agent','task','referenceId','dataClass','cases']));
 check(reference.agent===id&&reference.task===agent.task&&token(reference.referenceId)&&
   reference.dataClass===DATA_CLASS.PUBLIC_SYNTHETIC&&Array.isArray(reference.cases)&&
   reference.cases.length>0&&reference.cases.length<=2000&&reference.cases.every(c=>fields(c,['id','expected'])&&token(c.id))&&
   new Set(reference.cases.map(c=>c.id.toLowerCase())).size===reference.cases.length);
 check(Array.isArray(responses)&&responses.length>=2&&responses.length<=models.length);
 const runs=responses.map(r=>{
  const m=models.find(x=>x.id===r.modelId&&x.matched);
  check(m&&r.referenceId===reference.referenceId&&r.agent===id&&
    (m.revision?r.revision===m.revision:!Object.hasOwn(r,'revision'))&&Array.isArray(r.outputs)&&
    r.outputs.every(o=>fields(o,['id','answer','confidence','costMicros'])&&o.costMicros===0)&&Object.keys(r).every(k=>
     ['agent','referenceId','modelId','revision','outputs'].includes(k)));
  return {...r,task:agent.task,cases:reference.cases,dataClass:reference.dataClass};
 });
 const result=researchScores({runs,maxCostMicros:0,minimumAccuracy:.9,maximumBrier:.1,
  minimumAnsweredLowerBound:.8,minimumPerClass:10,minimumClassRecall:.8});
 return {...hold,disagreements:result.disagreements.length,rows:result.details.map(({score,screening})=>({
  model:score.modelId,count:score.count,accuracy:score.accuracy,unsafe:score.unsafeAnswers,
  brier:score.confidenceBrier,screen:screening.status}))};
}

function words(s){
 check(typeof s==='string'&&s.length<=10000);
 const list=propertyKey(s).replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/٫/g,'.')
  .replace(/٬/g,',').match(/[+-]?\d+(?:[.,/-]\d+)*|[\p{L}]+|[%٪]/gu)||[];
 check(list.length>0&&list.length<=1000);
 return list;
}
function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i);
 for(const x of a){
  const next=[row[0]+1];
  for(let j=0;j<b.length;j++)next.push(Math.min(row[j+1]+1,next[j]+1,row[j]+Number(x!==b[j])));
  row=next;
 }
 return row[b.length];
}
// Local retrieval from numbered pages or time-coded transcript segments.
// Keep units and numeral order. No generated text is treated as a source.
function evidenceReview(sources,query,output){
 check(Array.isArray(sources)&&sources.length>0&&sources.length<=500);
 const terms=new Set(words(query)),seen=new Set();
 const hits=[];
 for(const s of sources){
  check(typeof s.ref==='string'&&/^[A-Za-z0-9_-]{1,50}$/.test(s.ref));
  const audio=s.kind==='audio';
  check(audio?Number.isSafeInteger(s.start)&&s.start>=0&&Number.isSafeInteger(s.end)&&s.end>s.start:
   s.kind==='page'&&Number.isSafeInteger(s.page)&&s.page>0);
  const locator=audio?s.start+'–'+s.end+'s':'p'+s.page;
  const key=s.ref.toLowerCase()+'/'+locator;
  check(!seen.has(key));seen.add(key);
  const tokens=words(s.text),set=new Set(tokens);
  if([...terms].every(t=>set.has(t)))hits.push({ref:s.ref,locator,tokens});
 }
 if(hits.length!==1)return {...hold,count:hits.length,review:null};
 const {ref,locator,tokens}=hits[0],actual=words(output);
 const numbers=list=>list.filter(x=>/\d/.test(x)).join('|');
 const errors=distance(tokens,actual);
 return {...hold,count:1,review:{ref,locator,errors,wordErrorRate:errors/tokens.length,
  numberConflict:numbers(tokens)!==numbers(actual),exact:errors===0}};
}
module.exports={catalog,benchmark,evidenceReview};
