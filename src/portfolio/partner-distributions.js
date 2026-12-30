'use strict';
const {digits}=require('../income/acquisition-financing');
function check(v){if(!v)throw Error('PARTNERS');}
function safe(v){check(Number.isSafeInteger(v));return v;}
function terms(data,key,parse){
 if(data===undefined)return null;
 const {agreement,capital,partners}=data;
 check(Array.isArray(partners)&&partners.length>=2&&partners.length<=12);
 const rows=partners.map(p=>({id:key(p.id),ownership:parse(digits(p.ownership),'PARTNERS'),
  profit:parse(digits(p.profit),'PARTNERS',false)})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 check(new Set(rows.map(x=>x.id)).size===rows.length);
 for(const k of ['ownership','profit'])check(rows.reduce((n,x)=>n+x[k],0)===10000);
 return {agreement:key(agreement),capital:parse(capital,'PARTNERS',false),rows};
}
// Integer halalas. Remainders go to the largest fractional claims, then ID order.
function apportion(amount,weights){
 const total=BigInt(weights.reduce((a,b)=>safe(a+b),0));
 if(!amount)return weights.map(()=>0);
 check(total>0n&&amount>0);
 const products=weights.map(w=>BigInt(safe(amount))*BigInt(w));
 const parts=products.map(x=>Number(x/total));
 const order=products.map((x,i)=>({i,r:x%total})).sort((a,b)=>Number(b.r-a.r)||a.i-b.i);
 const extra=amount-parts.reduce((a,b)=>a+b,0);
 for(let i=0;i<extra;i++)parts[order[i].i]++;
 return parts;
}
function distribute(asset,project,path){
 const {agreement,capital,rows}=asset.terms;
 const shares=rows.map(p=>p.ownership),profits=rows.map(p=>p.profit);
 const initial=apportion(capital,shares),debt=apportion(asset.debt,shares),values=apportion(asset.value,shares);
 const upfront=apportion(project.upfront,shares),reserve=apportion(project.reserve,shares);
 const outstanding=initial.map((v,i)=>safe(v+upfront[i]+reserve[i]));
 const partners=rows.map((p,i)=>({...p,opening:initial[i],value:values[i],debt:debt[i],upfront:upfront[i],reserve:reserve[i],
  calls:0,returned:0,profitPaid:0,paid:0,service:0,years:[]}));
 for(const y of project[path].years){
  const payable=Math.max(0,y.flow),returning=Math.min(payable,outstanding.reduce((n,x)=>safe(n+x),0));
  const returned=apportion(returning,outstanding),profit=apportion(payable-returning,profits);
  const calls=apportion(Math.max(0,-y.flow),shares),service=apportion(y.service,shares);
  partners.forEach((p,i)=>{
   outstanding[i]=safe(outstanding[i]-returned[i]+calls[i]);
   const entry={date:y.date,service:service[i],calls:calls[i],returned:returned[i],profitPaid:profit[i],paid:returned[i]+profit[i]};
   for(const k of ['service','calls','returned','profitPaid','paid'])p[k]=safe(p[k]+entry[k]);
   p.years.push(entry);
  });
 }
 partners.forEach((p,i)=>{p.unrecovered=outstanding[i];});
 return {property:asset.property,agreement,project:project.code,partners};
}
function allocations(assets,selection){
 const totals=new Map(),details=[];
 for(const [i,a] of assets.entries()){
  if(!a.terms)continue;
  const base=distribute(a,selection[i],'base'),stress=distribute(a,selection[i],'stress');
  details.push({base,stress});
  for(const [j,p] of base.partners.entries()){
   const total=totals.get(p.id)??{id:p.id,base:{},stress:{}};
   for(const [k,v] of [['base',p],['stress',stress.partners[j]]]){
    for(const field of ['value','debt','opening','upfront','reserve','service','calls','returned','profitPaid','paid','unrecovered'])
     total[k][field]=safe((total[k][field]??0)+v[field]);
   }
   totals.set(p.id,total);
  }
 }
 return {details,totals:[...totals.values()]};
}
module.exports={terms,allocations};
