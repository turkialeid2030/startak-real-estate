'use strict';
const {money,preciseNPV}=require('../engines/financial/precision');

// Never guess whether a single comma is a decimal point or repair OCR letters.
function numericCell(text){
 if(typeof text!=='string'||text.length>48)return null;
 const s=text.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15))
  .replace(/٬/g,',').replace(/٫/g,'.').replace(/٪/g,'%');
 const m=/^(-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,4})?)(?: *(%))?$/.exec(s);
 if(!m)return null;
 const value=Number(m[1].replace(/,/g,''));
 if(Math.abs(value)>1e12||(!m[2]&&/\.\d{3,}/.test(s)))return null;
 return {value,percent:!!m[2]};
}
const cents=n=>Number.isFinite(n)&&Math.abs(n)<=1e12&&money(n)===n;
const rate=n=>Number.isFinite(n)&&n>0&&n<=100;
function reconcileReport(item){
 const {start,annual,terminal,amount,discount,discountCheck}=item;
 if(![0,1].includes(start)||!Array.isArray(annual)||annual.length<1||annual.length>10||
  !Array.from(annual).every(cents)||!cents(terminal)||terminal<0||!cents(amount)||amount<=0||
  !rate(discount)||!rate(discountCheck))return null;
 const last=start+annual.length-1;
 if(last<1)return null;
 const series=start?[0,...annual]:[...annual];
 series[last]=money(series[last]+terminal);
 function calculate(pct){
  const factor=1+pct/100;
  const exit=terminal/factor**last;
  const direct=annual.reduce((sum,v,i)=>sum+v/factor**(i+start),exit);
  const engine=preciseNPV(pct/100,series);
  return {value:money(direct),exitPV:money(exit),gap:money(direct-amount),
   engine,consistent:Math.abs(direct-engine)<=(annual.length+1)*.005+.0001};
 }
 return {start,annual:[...annual],terminal,last,table:calculate(discount),summary:calculate(discountCheck)};
}
const fields=['peer','amount','discount','discountCheck','cap','capCheck','terminal'];
function auditReport(item,issues){
 const cells={};
 for(const [k,v] of Object.entries(item.cells||{})){
  const annual=/^year[0-9]$/.test(k);
  if(!annual&&!fields.includes(k))continue;
  const value=annual?item.annual?.[Number(k.slice(4))]:item[k];
  if(!v||!/^([0-9a-f]{64})-p[1-9]\d{0,2}-n\d{1,5}$/.test(v.ref)||!Number.isFinite(value)||
   v.text!==value||v.image!==value||v.date!==item.date||v.percent!==['discount','discountCheck','cap','capCheck'].includes(k))
   issues.push('cellConflict');
  else cells[k]={ref:v.ref,text:v.text,image:v.image,percent:v.percent,date:v.date};
 }
 for(const key of ['discount','cap']){
  if(cells[key]&&cells[key].ref===cells[key+'Check']?.ref)issues.push('sameCell');
 }
 let comparison=null;
 if(item.peer!=null){
  if(!cells.amount||!cells.peer||cells.peer.ref.slice(0,64)===cells.amount.ref.slice(0,64)||
   item.peer<=0||item.amount<=0||item.peerDate!==item.date||!item.date)issues.push('peerScope');
  else{
   const gap=money(item.peer-item.amount);
   comparison={peer:item.peer,date:item.peerDate,gap,gapPct:100*gap/item.amount};
   if(gap!==0)issues.push('peerConflict');
  }
 }
 let reconciliation=null;
 if(item.annual!=null){
  reconciliation=reconcileReport(item);
  if(!reconciliation)issues.push('flowMissing');
  else if([reconciliation.table,reconciliation.summary].some(a=>!a.consistent||a.gap!==0))issues.push('flowConflict');
 }
 return {cells,comparison,reconciliation};
}
module.exports={numericCell,reconcileReport,auditReport};
