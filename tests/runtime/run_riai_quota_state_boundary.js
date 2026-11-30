'use strict';
const assert = require('node:assert/strict');
(async () => {
  const {reserveQuota,settleQuota}=await import('../../workers/riai-quota/quota.mjs');
  const fixture={id:'synthetic-invocation-001',subjectHash:'a'.repeat(64),now:1800000000000,tokens:10,limits:{minute:10,subjectDay:20,globalDay:100,tokensDay:1000}};
  function storage(){
    const data=new Map();
    return {data,transaction:async fn=>{
      const copy=structuredClone(data);
      const result=await fn({get:async key=>copy.get(key),put:async(key,value)=>copy.set(key,value)});
      data.clear();for(const [key,value] of copy)data.set(key,value);
      return result;
    }};
  }
  let checks=0;
  for(const patch of [{id:[fixture.id]},{id:1234567890123456},{id:{}},{subjectHash:[fixture.subjectHash]},{subjectHash:{}},{subjectHash:123}]){
    const s=storage();
    assert.deepEqual(await reserveQuota(s,{...fixture,...patch}),{allowed:false,code:'INVALID_QUOTA_INPUT'});
    assert.equal(s.data.size,0);
    checks++;
  }
  for(const id of [[fixture.id],1234567890123456,{}]){
    const s=storage();assert.equal((await reserveQuota(s,fixture)).allowed,true);
    const before=structuredClone(s.data);
    assert.deepEqual(await settleQuota(s,{id,actualTokens:0}),{settled:false,code:'INVALID_USAGE'});
    assert.deepEqual(s.data,before);
    checks++;
  }
  for(const patch of [{state:'UNKNOWN'},{day:-1},{day:'20833'},{tokens:0},{tokens:'10'},{id:'different-reservation'}]){
    const s=storage();assert.equal((await reserveQuota(s,fixture)).allowed,true);
    const key='reservation:'+fixture.id;
    s.data.set(key,{...s.data.get(key),...patch});
    const before=structuredClone(s.data);
    assert.deepEqual(await settleQuota(s,{id:fixture.id,actualTokens:0}),{settled:false,code:'CORRUPT_RESERVATION_STATE'});
    assert.deepEqual(s.data,before);
    checks++;
  }
  const s=storage();
  assert.equal((await reserveQuota(s,fixture)).allowed,true);checks++;
  assert.deepEqual(await settleQuota(s,{id:fixture.id,actualTokens:5}),{settled:true,replayed:false,overage:false});checks++;
  const before=structuredClone(s.data);
  assert.deepEqual(await settleQuota(s,{id:fixture.id,actualTokens:5}),{settled:true,replayed:true,overage:false});
  assert.deepEqual(s.data,before);checks++;
  // Persisted null is corruption, not an absent counter or reservation.
  const day=Math.floor(fixture.now/86400000),minute=Math.floor(fixture.now/60000);
  for(const key of ['minute:'+minute+':'+fixture.subjectHash,'subject:'+day+':'+fixture.subjectHash,'global:'+day,'tokens:'+day]){
    for(const value of [null,-1,'0',0.5]){
      const t=storage();t.data.set(key,value);const snapshot=structuredClone(t.data);
      assert.deepEqual(await reserveQuota(t,fixture),{allowed:false,code:'QUOTA_STORAGE_FAILED'});
      assert.deepEqual(t.data,snapshot);checks++;
    }
  }
  for(const value of [null,0,'false',{},[]]){
    const t=storage();t.data.set('blocked:'+day,value);const snapshot=structuredClone(t.data);
    assert.deepEqual(await reserveQuota(t,fixture),{allowed:false,code:'CORRUPT_QUOTA_STATE'});
    assert.deepEqual(t.data,snapshot);checks++;
  }
  for(const value of [null,false,0,[],{id:fixture.id}]){
    const t=storage();t.data.set('reservation:'+fixture.id,value);const snapshot=structuredClone(t.data);
    assert.deepEqual(await reserveQuota(t,fixture),{allowed:false,code:'CORRUPT_RESERVATION_STATE'});
    assert.deepEqual(await settleQuota(t,{id:fixture.id,actualTokens:0}),{settled:false,code:'CORRUPT_RESERVATION_STATE'});
    assert.deepEqual(t.data,snapshot);checks++;
  }
  for(const patch of [{subjectHash:null},{state:'SETTLED',actualTokens:null},{state:'SETTLED'},{actualTokens:0},{reservedUsdMicros:null},{priceModel:'model'},{reservedUsdMicros:5,priceModel:' '} ]){
    const t=storage();assert.equal((await reserveQuota(t,fixture)).allowed,true);
    const key='reservation:'+fixture.id;t.data.set(key,{...t.data.get(key),...patch});
    const snapshot=structuredClone(t.data);
    assert.deepEqual(await reserveQuota(t,fixture),{allowed:false,code:'CORRUPT_RESERVATION_STATE'});
    assert.deepEqual(await settleQuota(t,{id:fixture.id,actualTokens:0}),{settled:false,code:'CORRUPT_RESERVATION_STATE'});
    assert.deepEqual(t.data,snapshot);checks++;
  }
  const t=storage();t.data.set('blocked:'+day,false);
  assert.equal((await reserveQuota(t,fixture)).allowed,true);checks++;
  t.data.set('tokens:'+day,null);const corruptSnapshot=structuredClone(t.data);
  assert.deepEqual(await settleQuota(t,{id:fixture.id,actualTokens:0}),{settled:false,code:'QUOTA_RECONCILIATION_REQUIRED'});
  corruptSnapshot.set('blocked:'+day,true);
  assert.deepEqual(t.data,corruptSnapshot);checks++;
  // Two valid reservations make a safe-integer provider usage report
  // overflow the aggregate counter. The original state must survive while
  // the whole day is blocked, including a different subject's dispatch.
  const overflow=storage(), largeLimits={...fixture.limits,tokensDay:Number.MAX_SAFE_INTEGER};
  const first={...fixture,limits:largeLimits}, second={...first,id:'synthetic-invocation-002'};
  assert.equal((await reserveQuota(overflow,first)).allowed,true);checks++;
  assert.equal((await reserveQuota(overflow,second)).allowed,true);checks++;
  const preOverflow=structuredClone(overflow.data);
  const expectedOverflow=new Map(preOverflow);expectedOverflow.set('blocked:'+day,true);
  for(let attempt=0;attempt<2;attempt++){
    assert.deepEqual(await settleQuota(overflow,{id:first.id,actualTokens:Number.MAX_SAFE_INTEGER}),{settled:false,code:'QUOTA_RECONCILIATION_REQUIRED'});checks++;
    assert.deepEqual(overflow.data,expectedOverflow);checks++;
  }
  assert.deepEqual(await reserveQuota(overflow,{...first,id:'synthetic-invocation-003',subjectHash:'b'.repeat(64)}),{allowed:false,code:'QUOTA_RECONCILIATION_REQUIRED'});checks++;
  assert.deepEqual(overflow.data,expectedOverflow);checks++;
  // Exactly representable maximum must still settle and latch the ordinary
  // overage path (not reject a valid safe integer).
  const edge=storage();
  assert.equal((await reserveQuota(edge,first)).allowed,true);checks++;
  assert.equal((await reserveQuota(edge,second)).allowed,true);checks++;
  assert.deepEqual(await settleQuota(edge,{id:first.id,actualTokens:Number.MAX_SAFE_INTEGER-10}),{settled:true,replayed:false,overage:true});checks++;
  assert.equal(edge.data.get('tokens:'+day),Number.MAX_SAFE_INTEGER);checks++;
  assert.equal(edge.data.get('blocked:'+day),true);checks++;
  console.log('RIAI_QUOTA_OVERFLOW_BLOCK=PASS checks=13 synthetic_storage=true');
  // Corrupt/missing aggregate must not erase a known overage. Preserve
  // the counter and original reservation, including monetary evidence.
  const money={reservedUsdMicros:20,limitUsdMicros:1000,model:'synthetic-model'};
  let corruptOverageChecks=0;
  for(const value of [undefined,null,-1,0,1,9,'10',10.5]){
    const t=storage(),f={...fixture,money};
    assert.equal((await reserveQuota(t,f)).allowed,true);corruptOverageChecks++;
    if(value===undefined)t.data.delete('tokens:'+day);else t.data.set('tokens:'+day,value);
    const pre=structuredClone(t.data);
    const expected=new Map(pre);expected.set('blocked:'+day,true);
    assert.deepEqual(await settleQuota(t,{id:f.id,actualTokens:5}),{settled:false,code:'QUOTA_RECONCILIATION_REQUIRED'});corruptOverageChecks++;
    assert.deepEqual(t.data,expected);corruptOverageChecks++;
    assert.deepEqual(await settleQuota(t,{id:f.id,actualTokens:11}),{settled:false,code:'QUOTA_RECONCILIATION_REQUIRED'});corruptOverageChecks++;
    assert.deepEqual(t.data,expected);corruptOverageChecks++;
    assert.deepEqual(await reserveQuota(t,{...f,id:'synthetic-invocation-005'}),{allowed:false,code:value===null||value===-1||value==='10'||value===10.5?'QUOTA_STORAGE_FAILED':'QUOTA_RECONCILIATION_REQUIRED'});checks++;
    // Simulate correction of the aggregate by a separate operator: a
    // corrected number alone cannot silently clear the persisted block.
    t.data.set('tokens:'+day,10);
    const corrected=structuredClone(t.data);
    assert.deepEqual(await reserveQuota(t,{...f,id:'synthetic-invocation-004',subjectHash:'b'.repeat(64)}),{allowed:false,code:'QUOTA_RECONCILIATION_REQUIRED'});corruptOverageChecks++;
    assert.deepEqual(t.data,corrected);corruptOverageChecks++;
  }
  checks+=corruptOverageChecks;
  console.log('RIAI_QUOTA_CORRUPT_COUNTER_BLOCK=PASS checks='+corruptOverageChecks+' synthetic_storage=true');
  let admissionChecks=0;
  const paid={...fixture,money:{reservedUsdMicros:10,limitUsdMicros:10,model:'synthetic-model'}};
  for(const key of ['tokens:'+day,'usd-micros:'+day,'global:'+day,'subject:'+day+':'+fixture.subjectHash]){
    const t=storage();assert.equal((await reserveQuota(t,paid)).allowed,true);admissionChecks++;
    t.data.delete(key);
    const expected=structuredClone(t.data);expected.set('blocked:'+day,true);
    assert.deepEqual(await reserveQuota(t,{...paid,id:'synthetic-admission-002'}),{allowed:false,code:'QUOTA_RECONCILIATION_REQUIRED'});admissionChecks++;
    assert.deepEqual(t.data,expected);admissionChecks++;
    assert.deepEqual(await reserveQuota(t,{...paid,id:'synthetic-admission-003',subjectHash:'b'.repeat(64)}),{allowed:false,code:'QUOTA_RECONCILIATION_REQUIRED'});admissionChecks++;
    assert.deepEqual(t.data,expected);admissionChecks++;
  }
  // Legitimate zero usage and a fresh subject remain admissible.
  const zero=storage();
  assert.equal((await reserveQuota(zero,fixture)).allowed,true);admissionChecks++;
  assert.equal((await settleQuota(zero,{id:fixture.id,actualTokens:0})).settled,true);admissionChecks++;
  assert.equal(zero.data.get('tokens:'+day),0);admissionChecks++;
  assert.equal((await reserveQuota(zero,{...fixture,id:'synthetic-admission-004',subjectHash:'b'.repeat(64)})).allowed,true);admissionChecks++;
  // A previously unmetered day requires explicit reconciliation before paid
  // traffic; a genuinely fresh UTC day can start with the monetary contract.
  const transition=storage();
  assert.equal((await reserveQuota(transition,fixture)).allowed,true);admissionChecks++;
  assert.deepEqual(await reserveQuota(transition,{...paid,id:'synthetic-admission-005'}),{allowed:false,code:'QUOTA_RECONCILIATION_REQUIRED'});admissionChecks++;
  assert.equal((await reserveQuota(transition,{...paid,id:'synthetic-admission-006',now:fixture.now+86400000})).allowed,true);admissionChecks++;
  checks+=admissionChecks;
  console.log('RIAI_QUOTA_MISSING_AGGREGATE_ADMISSION=PASS checks='+admissionChecks+' synthetic_storage=true');
  console.log('V7_AI_QUOTA_STATE_BOUNDARY=PASS checks='+checks+' synthetic_storage=true');
})().catch(error=>{console.error(error);process.exit(1);});
