'use strict';
const assert=require('node:assert/strict');
const {expect}=require('@playwright/test');
// A separate page in the same browser context holds the actual native Web Lock.
async function assertCancelledQueuedSave({page,key,lockKey=key,namespace,prefix,passphrase,custodyHiddenOnReset=false}){
 const peer=await page.context().newPage(),url=new URL('/__synthetic_custody_peer__',page.url()).href;
 const el=id=>page.getByTestId(prefix+'-'+id);
 const read=()=>page.evaluate(k=>localStorage.getItem(k),namespace+key);
 const original=await read();assert.ok(original);
 let checks=1;
 try{
  await peer.route(url,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Synthetic lock peer</title>'}));
  await peer.goto(url);
  assert.equal(await peer.evaluate(k=>localStorage.getItem(k),namespace+key),original);checks++;
  await peer.evaluate(async key=>{
   if(!navigator.locks?.request||!navigator.locks?.query)throw Error('NATIVE_WEB_LOCKS_REQUIRED');
   let acquired;
   const ready=new Promise(resolve=>{acquired=resolve;});
   window.__custodyLockDone=navigator.locks.request(key,{mode:'exclusive'},async()=>{
    await new Promise(resolve=>{window.__releaseCustodyLock=resolve;acquired();});
   });
   await ready;
  },lockKey);
  await expect.poll(()=>page.evaluate(async key=>(await navigator.locks.query()).held.some(l=>l.name===key),lockKey)).toBe(true);checks++;
  await el('passphrase').fill(passphrase);await el('consent').check();await el('overwrite').check();
  await el('encrypted-save').click();
  await expect.poll(()=>page.evaluate(async key=>(await navigator.locks.query()).pending.some(l=>l.name===key),lockKey),{timeout:15000}).toBe(true);checks++;
  await expect(el('encrypted-save')).toBeDisabled();checks++;
  assert.equal(await read(),original);checks++;
  await el('reset').click();
  await expect(el('result')).toHaveCount(0);checks++;
  await expect(el('report')).toHaveCount(0);checks++;
  if(custodyHiddenOnReset)await expect(el('local-custody')).toHaveCount(0);else await expect(el('passphrase')).toHaveValue('');checks++;
  await peer.evaluate(async()=>{window.__releaseCustodyLock();await window.__custodyLockDone;});
  await expect.poll(()=>page.evaluate(async key=>{const q=await navigator.locks.query();return [...q.held,...q.pending].some(l=>l.name===key);},lockKey),{timeout:15000}).toBe(false);checks++;
  assert.equal(await read(),original);checks++;
  await expect(el('result')).toHaveCount(0);checks++;
  if(custodyHiddenOnReset)await expect(el('storage-notice')).toHaveCount(0);else await expect(el('storage-notice')).toBeEmpty();checks++;
  console.log('REAL_CROSS_TAB_CANCELLED_SAVE=PASS panel='+prefix+' checks='+checks);
  return checks;
 }finally{await peer.close();}
}
module.exports={assertCancelledQueuedSave};
