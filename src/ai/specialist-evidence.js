'use strict';
const {verifyRequestIntegrity,DATA_CLASS}=require('./governed-generative-intelligence');
const {strictCalendarDateMs:time}=require('../validation/strict-calendar-instant');
const {assertPlainJson}=require('../validation/plain-json-boundary');
const {sha256Hex}=require('../crypto/sha256');
const {specialist}=require('./specialists');
const tokens=text=>new Set(text.normalize('NFKC').toLowerCase().replace(/[\p{M}ـ]/gu,'')
  .replace(/[آإأٱ]/g,'ا').replace(/ى/g,'ي').match(/[\p{L}\p{N}]+/gu)||[]);

// Local lexical retrieval over an already scoped, authorized public corpus.
// The trusted host supplies scope and permitted hashes separately. A matching
// C22 request digest alone never proves license rights or actor identity.
function retrieveForReview(scope,request,documents,query){
  assertPlainJson({scope,request,documents});
  const role=specialist(scope.specialistId);
  const now=time(scope.asOf);
  if(typeof scope.tenantId!=='string'||!scope.tenantId.trim()||
    scope.requestHashSha256!==request.requestHashSha256||!verifyRequestIntegrity(request)||request.caseId!==scope.caseId||request.propertyRef!==scope.propertyRef||
    !Number.isFinite(now)||now<time(request.createdAt)||now>time(request.validUntil)||
    !Array.isArray(scope.permittedHashes)||!Array.isArray(documents)||documents.length>500||
    typeof query!=='string'||query.length>500)throw Error('INVALID_RETRIEVAL_SCOPE');
  const allowed=new Set(scope.permittedHashes);
  const terms=tokens(query);
  if(!terms.size)throw Error('EMPTY_QUERY');
  const index=new Map(request.retrievalItems.map(item=>[item.evidenceHashSha256,item]));
  const hits=[];
  let total=0;
  for(const doc of documents){
    if(doc.tenantId!==scope.tenantId||doc.caseId!==scope.caseId||doc.propertyRef!==scope.propertyRef||doc.specialistId!==role.id)continue;
    if(typeof doc.text!=='string'||(total+=doc.text.length)>2000000)throw Error('INVALID_DOCUMENT');
    const hash=sha256Hex(doc.text);
    const item=index.get(hash);
    if(!item||!allowed.has(hash)||item.dataClass!==DATA_CLASS.PUBLIC||item.instructionLikeContentDetected||
      item.untrustedContent||now<time(item.knownAt)||now>time(item.validUntil))continue;
    index.delete(hash);
    const words=tokens(doc.text);
    const matches=[...terms].filter(word=>words.has(word)).length;
    if(matches)hits.push({evidenceId:item.evidenceId,sourceReference:item.sourceReference,
      evidenceHashSha256:hash,knownAt:item.knownAt,validUntil:item.validUntil,matches});
  }
  hits.sort((a,b)=>b.matches-a.matches||b.knownAt.localeCompare(a.knownAt)||a.evidenceId.localeCompare(b.evidenceId));
  return {specialistId:role.id,engine:role.engine,status:hits.length?'LOCAL_REFERENCES_ONLY':'ABSTAIN',
    citations:hits.slice(0,5),externalProviderCallAuthorized:false,independentlyVerified:false,decision:'HOLD_NOT_AUTHORIZED'};
}
module.exports={retrieveForReview};
