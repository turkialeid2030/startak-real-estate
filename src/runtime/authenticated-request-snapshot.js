'use strict';
const {assertPlainJson}=require('../validation/plain-json-boundary');
// Detach the caller's packet before the first asynchronous boundary. Optional
// top-level undefined values retain destructuring defaults; nested artifacts
// must be ordinary JSON. Accessor properties are never evaluated.
function snapshotAuthenticatedRequest(input){
 try{
  if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw Error('INVALID_RECORD');
  const packet=Object.create(null);
  for(const key of Reflect.ownKeys(input)){
   if(typeof key!=='string'||['__proto__','prototype','constructor','toJSON'].includes(key))throw Error('INVALID_KEY');
   const d=Object.getOwnPropertyDescriptor(input,key);
   if(!d?.enumerable||!Object.hasOwn(d,'value'))throw Error('INVALID_DESCRIPTOR');
   if(d.value!==undefined)packet[key]=d.value;
  }
  assertPlainJson(packet,{maxNodes:350000});
  return structuredClone(packet);
 }catch{
  const e=new Error('AUTHENTICATED_REQUEST_INVALID');e.code='AUTHENTICATED_REQUEST_INVALID';throw e;
 }
}
module.exports={snapshotAuthenticatedRequest};
