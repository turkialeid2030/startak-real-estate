'use strict';
// Descriptor-only snapshot for numeric diagnostics: preserve invalid numeric
// values and undefined fields for existing field-specific validation. No getters,
// custom prototypes, sparse arrays, cycles or inherited record properties.
function ownRecord(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw Error('VALUATION_RECORD_INVALID');
 const result=Object.create(null);
 for(const key of Reflect.ownKeys(value)){
  if(typeof key!=='string'||['__proto__','constructor','prototype','toJSON'].includes(key))throw Error('VALUATION_KEY_INVALID');
  const d=Object.getOwnPropertyDescriptor(value,key);
  if(!d?.enumerable||!Object.hasOwn(d,'value'))throw Error('VALUATION_DESCRIPTOR_INVALID');
  result[key]=d.value;
 }
 return result;
}
function snapshotValuationData(value){
 let nodes=0;const active=new Set();
 function walk(v,depth){
  if(++nodes>350000||depth>32)throw Error('VALUATION_INPUT_LIMIT');
  if(v===null||v===undefined||['number','string','boolean'].includes(typeof v))return v;
  if(typeof v!=='object'||active.has(v))throw Error('VALUATION_INPUT_INVALID');
  active.add(v);
  let out;
  if(Array.isArray(v)){
   if(Object.getPrototypeOf(v)!==Array.prototype||v.length>350000||Reflect.ownKeys(v).length!==v.length+1)throw Error('VALUATION_ARRAY_INVALID');
   out=[];
   for(let i=0;i<v.length;i++){
    const d=Object.getOwnPropertyDescriptor(v,String(i));
    if(!d?.enumerable||!Object.hasOwn(d,'value'))throw Error('VALUATION_DESCRIPTOR_INVALID');
    out.push(walk(d.value,depth+1));
   }
  }else{
   out=ownRecord(v);
   for(const k of Object.keys(out))out[k]=walk(out[k],depth+1);
  }
  active.delete(v);return out;
 }
 return walk(value,0);
}
module.exports={ownRecord,snapshotValuationData};
