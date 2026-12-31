'use strict';
const {amount}=require('./contract-workspace');
function requireValue(ok,code){if(!ok)throw Error(code);}
function text(value){
  requireValue(typeof value==='string'&&value.trim()&&value.length<=160,'REFERENCE');
  return value.trim();
}
function decimal(value){
  requireValue(typeof value==='string','NUMBER');
  const n=value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace('٫','.');
  requireValue(/^-?\d+(\.\d{1,2})?$/.test(n),'NUMBER');
  return n.startsWith('-')?-amount(n.slice(1)):amount(n);
}
function terminal(data){
  const flow=decimal(data.flow),wacc=decimal(data.wacc),growth=decimal(data.growth);
  requireValue(growth>-10000&&wacc>growth,'SPREAD');
  // Signed cash flow is for the first period after the explicit forecast.
  // Round only once, to the nearest halala, with ties away from zero.
  const spread=BigInt(wacc)-BigInt(growth);
  const magnitude=(BigInt(Math.abs(flow))*20000n+spread)/(spread*2n);
  const value=Number(flow<0?-magnitude:magnitude);
  requireValue(Number.isSafeInteger(value),'OVERFLOW');
  return {flowHalalas:flow,waccBps:wacc,growthBps:growth,terminalHalalas:value};
}
function items(list,parse){
  requireValue(Array.isArray(list)&&list.length>=1&&list.length<=100,'COUNT');
  const seen=new Set(),result=[];
  for(const row of list){
    const id=text(row.id);
    requireValue(!seen.has(id),'DUPLICATE');
    seen.add(id);
    result.push({id,...parse(row)});
  }
  return result;
}
function exposure(rows){
  const parties=items(rows,r=>({halalas:amount(r.value)}));
  const total=parties.reduce((sum,r)=>sum+r.halalas,0);
  requireValue(Number.isSafeInteger(total),'OVERFLOW');
  for(const p of parties)p.share=total?p.halalas/total:null;
  return {parties,totalHalalas:total,largest:total?Math.max(...parties.map(p=>p.share)):null,
    hhi:total?parties.reduce((sum,r)=>sum+r.share**2,0):null};
}
function risks(rows){
  let weight=0,points=0;
  const components=items(rows,r=>{
    const bps=decimal(r.weight),score=decimal(r.score);
    requireValue(bps>=0&&bps<=10000&&score>=0&&score<=10000,'RANGE');
    weight+=bps;points+=bps*score;
    return {bps,score:score/100,contribution:bps*score/1000000,reason:text(r.reason)};
  });
  requireValue(weight===10000,'WEIGHTS');
  return {components,score:points/1000000};
}
function freeze(obj){
  if(obj&&typeof obj==='object'){Object.values(obj).forEach(freeze);Object.freeze(obj);}
  return obj;
}
function snapshot({kind,caseId,period,source,data}){
  const context={caseId:text(caseId),period:text(period),source:text(source)};
  let results;
  if(kind==='terminal')results=terminal(data);
  else if(kind==='exposure')results={customers:exposure(data.customers),suppliers:exposure(data.suppliers)};
  else if(kind==='risk')results=risks(data.components);
  else throw Error('METHOD');
  return freeze({schema:'research-review/v1',kind,currency:'SAR',...context,results,
    notice:{ar:'حساب بحثي بناء على مدخلات المستخدم. المصادر غير متحقق منها ولا يجيز التنفيذ.',
      en:'Research calculation based on user input. Sources are unverified. No execution authority.'},
    independentlyVerified:false,transactionAuthorized:false});
}
module.exports={terminal,exposure,risks,snapshot};
