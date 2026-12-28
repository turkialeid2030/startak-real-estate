'use strict';
const {marketReview}=require('./price-value-cost');
const {median}=require('../market/instant-market-study');
const {key,dated,ref}=require('./study-scope');
const {money,moneyAdd}=require('../engines/financial/precision');
const factors=['time','location','size','age','frontage','use'];
const blank=v=>v===undefined||v==='';
function adjustment(values,asOf,sale){
 let net=0,gross=0,largest=0,used=false;
 for(const k of factors){
  const a=values?.[k];
  if(!a||[a.pct,a.source,a.date].every(blank))continue;
  used=true;
  if(!ref(a.source)||key(a.source)===key(sale.source)||!dated(a.date)||a.date>=asOf||
    !/^-?\d{1,3}(?:\.\d{1,4})?$/.test(String(a.pct)))return {hold:'evidence'};
  // Four decimals of a percentage point. All deltas share the original base.
  const n=Math.round(Number(a.pct)*10000);
  net+=n;gross+=Math.abs(n);largest=Math.max(largest,Math.abs(n));
 }
 // Same materiality limits as comparable-adjustments. Withhold the scenario
 // for manual review rather than silently capping the adjustment.
 const hold=largest>200000||Math.abs(net)>250000||gross>400000?'material':null;
 return {used,hold,net:net/10000,gross:gross/10000};
}
function distribution(rows,field,area){
 const rates=rows.map(r=>r[field]).sort((a,b)=>a-b);
 const low=rates[Math.ceil(rates.length*.25)-1],high=rates[Math.ceil(rates.length*.75)-1];
 const fence=1.5*(high-low);
 return {value:high/low>=2?null:money(median(rates)*area),
  unusual:v=>v<low-fence||v>high+fence};
}
function saleInfluence(x,edits={}){
 const review=marketReview(x);
 const boundary={transactionAuthorized:false,finalValue:null,sourceAuthenticated:false};
 if(review.datedIndication===null)return {...boundary,rows:[],base:null,scenario:null};
 const rows=[];
 review.checks.forEach((status,index)=>{
  if(status!=='eligible')return;
  const sale=x.market.sales[index],rate=sale.amount/sale.area;
  const a=adjustment(edits[index],x.asOf,sale);
  rows.push({index,rate,adjusted:a.hold?null:rate*(1+a.net/100),...a,
   days:(Date.parse(x.asOf)-Date.parse(sale.date))/86400000,
   sizeGap:100*Math.abs(sale.area-x.area)/x.area});
 });
 const original=distribution(rows,'rate',x.area);
 const candidate=rows.some(r=>r.used)&&!rows.some(r=>r.hold)?distribution(rows,'adjusted',x.area):null;
 for(const row of rows){
  const rest=rows.filter(r=>r!==row);
  row.unusual=original.unusual(row.rate);
  row.adjustedUnusual=candidate?.unusual(row.adjusted)??null;
  row.dominatedBy=rest.filter(r=>r.days<=row.days&&r.sizeGap<=row.sizeGap&&
   (r.days<row.days||r.sizeGap<row.sizeGap)).length;
  const impact=(field,base)=>{
   if(rest.length<5||base==null)return null;
   const value=distribution(rest,field,x.area).value;
   return value===null?null:moneyAdd(value,-base);
  };
  row.removalDelta=impact('rate',review.datedIndication);
  row.scenarioRemovalDelta=impact('adjusted',candidate?.value);
 }
 rows.sort((a,b)=>a.dominatedBy-b.dominatedBy||a.sizeGap-b.sizeGap||a.days-b.days||a.index-b.index);
 return {...boundary,rows,base:review.datedIndication,scenario:candidate?.value??null,
  wide:candidate?.value===null};
}
module.exports={saleInfluence,factors};
