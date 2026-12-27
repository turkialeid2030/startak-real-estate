'use strict';
// Local search over approved feeds and manually attributed public excerpts.
// Domain recognition does not establish authenticity or rights.
const {fromResearchFeeds,compareCandidates}=require('./research-evidence-fusion');
const {OFFICIAL_MARKET_SOURCE_REGISTRY}=require('./official-market-source-registry');
const {specialists}=require('../ai/specialists');
const {propertyKey}=require('./paired-errors');
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const domains=new Set([...Object.values(OFFICIAL_MARKET_SOURCE_REGISTRY).flatMap(s=>s.officialDomains),
 'www.rcrc.gov.sa','rcrc.gov.sa','www.spa.gov.sa','balady.gov.sa','www.sama.gov.sa','www.stats.gov.sa',
 'www.moj.gov.sa','srem.moj.gov.sa','rei.rega.gov.sa','www.rega.gov.sa']);
const routes={
 market:['market','valuation','auction'],planning:['planning','title','hbu','development'],
 project:['geo','risk','portfolio'],rent:['income','contracts'],finance:['investment','financing']
};
const text=v=>typeof v==='string'?propertyKey(v).replace(/[\u064b-\u065f\u0640\u200b-\u200f]/gu,'')
 .replace(/[أإآٱ]/gu,'ا').replace(/\s+/gu,' ').trim():'';
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(strictCalendarDateMs(d));
function check(ok){if(!ok)throw Error('RESEARCH_INPUT');}
function urlInfo(raw){
 try{
  if(typeof raw!=='string'||raw.length>1800||!/^https:\/\//i.test(raw))return null;
  const u=new URL(raw);
  if(u.username||u.password||u.port||u.search||u.hash||!u.hostname.includes('.')||
    /[\\\s]/u.test(raw)||!/[a-z]$/i.test(u.hostname))return null;
  return {url:u.href,domain:u.hostname,listed:domains.has(u.hostname)};
 }catch{return null;}
}
function publicRow(item,asOf){
 if(!item||!Object.hasOwn(routes,item.topic)||typeof item.topic!=='string'||
    !['supports','disputes','context'].includes(item.position)||item.publicUse!==true||
    !day(item.date)||!day(item.observedOn)||item.date>item.observedOn||item.observedOn>asOf||
    ![item.claim,item.title,item.city,item.snippet].every(x=>text(x)&&x.length<=800)||
    (item.district!=null&&typeof item.district!=='string'))return null;
 const link=urlInfo(item.url);
 if(!link)return null;
 return {...link,city:item.city,district:item.district||'',topic:item.topic,position:item.position,
  claim:item.claim,title:item.title,snippet:item.snippet,date:item.date,observedOn:item.observedOn};
}
function searchResearch({subject,feeds={},asOf,query='',sources=[],topic='',listedOnly=false,days=180}){
 check(day(asOf)&&text(subject?.city)&&text(subject?.district)&&typeof query==='string'&&query.length<=180&&
  Array.isArray(sources)&&sources.length<=200&&[30,90,180,365].includes(days)&&
  (!topic||Object.hasOwn(routes,topic)));
 assertPlainJson(sources);
 const terms=[...new Set(text(query).split(' ').filter(Boolean))];
 const {records,errors}=fromResearchFeeds(feeds);
 const area=records.filter(r=>r.observedOn<=asOf&&text(r.city)===text(subject.city)&&text(r.district)===text(subject.district));
 const links=compareCandidates(area);
 const alerts={invalid:errors.length,scope:records.length-area.length,stale:0,duplicates:links.duplicates.length,
  possibleCopies:links.crossSources.length,conflicts:links.conflicts.length};
 const pool=[],seen=new Set(),stances=new Map();
 function insert(row){
  const scope=row.district?'district':'city';
  if(text(row.city)!==text(subject.city)||(row.district&&text(row.district)!==text(subject.district))){
   alerts.scope++;return;
  }
  const group=JSON.stringify([scope,row.topic,text(row.claim)]);
  const identity=JSON.stringify([group,row.url,row.position,text(row.snippet),row.date]);
  if(seen.has(identity)){alerts.duplicates++;return;}
  seen.add(identity);
  const stale=(Date.parse(asOf)-Date.parse(row.date))/86400000>days;
  if(stale)alerts.stale++;
  if(!stances.has(group))stances.set(group,new Set());
  stances.get(group).add(row.position);
  pool.push({...row,scope,stale,group});
 }
 for(const item of sources){
  const r=publicRow(item,asOf);
  if(!r){alerts.invalid++;continue;}
  insert(r);
 }
 for(const r of area){
  const link=urlInfo(r.sourceUrl);
  if(!link){alerts.invalid++;continue;}
  insert({...link,city:r.city,district:r.district,topic:/RENT/.test(r.type)?'rent':'market',
   position:'context',claim:r.type,title:r.origin+' · '+r.type,snippet:r.ref,date:r.eventDate||r.observedOn,
   observedOn:r.observedOn,evidenceId:r.evidenceId});
 }
 const disputed=new Set([...stances].filter(([,v])=>v.has('supports')&&v.has('disputes')).map(([k])=>k));
 alerts.conflicts+=disputed.size;
 const hits=[];
 for(const row of pool){
  if((topic&&topic!==row.topic)||(listedOnly&&!row.listed))continue;
  const title=text(row.title),body=text([row.claim,row.snippet,row.domain,row.city,row.district].join(' '));
  if(!terms.every(term=>title.includes(term)||body.includes(term)))continue;
  const rank=terms.filter(term=>title.includes(term)).length;
  const {group,...citation}=row;
  hits.push({...citation,rank,conflict:disputed.has(group)});
 }
 hits.sort((a,b)=>Number(a.stale)-Number(b.stale)||b.rank-a.rank||Number(b.listed)-Number(a.listed)||
  b.date.localeCompare(a.date)||a.url.localeCompare(b.url));
 const tasks=new Set(['audit','report',...hits.flatMap(h=>routes[h.topic])]);
 return {asOf,alerts,matches:hits.length,domains:new Set(hits.map(h=>h.domain)).size,
  citations:hits.slice(0,50),routes:specialists.filter(s=>tasks.has(s.id)),reviewRequired:true,
  independentSourcesVerified:false,eligibleForFinancialCalculation:false,externalProviderCallAuthorized:false,
  transactionAuthorized:false,finalValue:null};
}
module.exports={searchResearch};
