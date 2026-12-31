'use strict';
const book=require('../engines/financial/contract-workspace');
// One encrypted recovery slot per tab. No identifiers or password in storage.
const slot='startak.contracts.recovery.v1';
function exists(){return sessionStorage.getItem(slot)!==null;}
function clear(){sessionStorage.removeItem(slot);}
async function persist(form,scope,phrase,active){
  const bytes=await book.saveDraft(form,scope,phrase);
  if(!active())return false;
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  sessionStorage.setItem(slot,btoa(text));
  return true;
}
async function recover(scope,phrase){
  const text=sessionStorage.getItem(slot);
  if(!text||text.length>4*Math.ceil(book.LIMIT/3))throw Error('NO_RECOVERY');
  return book.openDraft(Uint8Array.from(atob(text),c=>c.charCodeAt(0)),scope,phrase);
}
module.exports={exists,clear,persist,recover};
