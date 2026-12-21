'use strict';
// Cooperative per-record write serialization. Not a transactional external vault.
const queues=new Map();
async function withEncryptedDraftWriteLock(key,errorCode,task){
 if(globalThis.navigator?.locks?.request)return globalThis.navigator.locks.request(key,{mode:'exclusive'},task);
 if(typeof window!=='undefined')throw Error(errorCode);
 const previous=queues.get(key)||Promise.resolve();
 const current=previous.catch(()=>{}).then(task);queues.set(key,current);
 try{return await current;}finally{if(queues.get(key)===current)queues.delete(key);}
}
module.exports={withEncryptedDraftWriteLock};
