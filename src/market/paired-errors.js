'use strict';
// Keep source identifiers out of per-case output. Integer halalas remove
// floating-point ambiguity at the inclusive 10% and 20% boundaries.
function errorAt(predicted,actual,row){
 const p=Math.round(predicted*100),a=Math.round(actual*100);
 const money=Number.isSafeInteger(p)&&Number.isSafeInteger(a)&&a>0&&p/100===predicted&&a/100===actual;
 const delta=money?p-a:predicted-actual,base=money?a:actual;
 const apePct=100*Math.abs(delta)/base;
 if(!Number.isFinite(apePct))throw Error('HOLDOUT_METRIC_VALUES_INVALID');
 return {row,signedErrorSar:money?delta/100:delta,apePct,
  within10:Math.abs(delta)*10<=base,within20:Math.abs(delta)*5<=base};
}
function summarize(errors){
 const count=errors.length;
 if(!count)return null;
 const ape=errors.map(x=>x.apePct).sort((a,b)=>a-b);
 const mean=f=>errors.reduce((s,x)=>s+f(x),0)/count;
 const within10Count=errors.filter(x=>x.within10).length;
 const mapePct=mean(x=>x.apePct);
 if(!Number.isFinite(mapePct))throw Error('HOLDOUT_METRIC_VALUES_INVALID');
 return {count,maeSar:mean(x=>Math.abs(x.signedErrorSar)),biasSar:mean(x=>x.signedErrorSar),mapePct,
  medianApePct:(ape[Math.floor((count-1)/2)]+ape[Math.floor(count/2)])/2,
  within10Count,outside10Count:count-within10Count,within10Pct:100*within10Count/count,
  within20Pct:100*errors.filter(x=>x.within20).length/count};
}
function segments(rows,errors,minimum){
 const groups=new Map();
 rows.forEach((r,i)=>{
  const dimensions=[r.assetType??r.kind,r.city,r.rightType,(r.executionDate??r.executedAt).slice(0,7)]
   .map(x=>typeof x==='string'&&x.trim()?x.trim():null);
  const key=JSON.stringify(dimensions);
  if(!groups.has(key))groups.set(key,{dimensions,values:[]});
  groups.get(key).values.push(errors[i]);
 });
 return [...groups.values()].map(({dimensions:[assetType,city,rightType,month],values})=>({
  assetType,city,rightType,month,...summarize(values),
  sufficientCoverage:Boolean(assetType&&city&&rightType&&values.length>=minimum)
 }));
}
const propertyKey=x=>String(x).normalize('NFKC').trim().toLowerCase()
 .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
module.exports={errorAt,summarize,segments,propertyKey};
