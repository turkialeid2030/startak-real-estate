'use strict';
const {digits}=require('../income/acquisition-financing');
function check(v,code='STATEMENT'){if(!v)throw Error(code);}
function statement(raw,partition,key,parse){
 if(raw===undefined)return null;
 const {entries,openingMinor,closingMinor}=partition??{};
 const count=digits(raw.count);
 check(/^\d{1,6}$/.test(count)&&Number(count)>0&&entries?.length);
 const control={ref:key(raw.ref),count:Number(count)};
 for(const k of ['opening','closing','credit','debit'])control[k]=parse(raw[k],'STATEMENT',false);
 check(control.opening+control.credit-control.debit===control.closing);
 return {control,openingMinor,closingMinor,entries:entries.map(e=>({ref:key(e.reference),amount:e.amountMinor,direction:e.direction}))};
}
function reconcile(items,key){
 const accounts=new Map(),references=new Map();
 for(const a of items){
  const id=key(a.account),prior=accounts.get(id);
  if(prior)check(a.statement&&prior.control,'account');
  if(!a.statement){accounts.set(id,{});continue;}
  const {control,entries,openingMinor,closingMinor}=a.statement;
  check(!references.has(control.ref)||references.get(control.ref)===id);
  references.set(control.ref,id);
  const x=prior??{control,seen:new Set(),credit:0,debit:0,opening:0,closing:0,properties:[]};
  check(JSON.stringify(x.control)===JSON.stringify(control));
  x.properties.push(a.property);
  x.opening+=openingMinor;x.closing+=closingMinor;
  check(Number.isSafeInteger(x.opening)&&Number.isSafeInteger(x.closing));
  for(const e of entries){
   check(!x.seen.has(e.ref),'MOVEMENT');
   x.seen.add(e.ref);
   check(['CREDIT','DEBIT'].includes(e.direction)&&Number.isSafeInteger(e.amount)&&e.amount>0);
   x[e.direction==='CREDIT'?'credit':'debit']+=e.amount;
   check(x.credit<=control.credit&&x.debit<=control.debit&&x.seen.size<=control.count);
  }
  accounts.set(id,x);
 }
 return [...accounts.values()].filter(x=>x.control).map(({control,seen,credit,debit,opening,closing,properties})=>({
  control,properties,opening,closing,count:seen.size,credit,debit,complete:opening===control.opening&&closing===control.closing&&seen.size===control.count&&credit===control.credit&&debit===control.debit
 }));
}
module.exports={statement,reconcile};
