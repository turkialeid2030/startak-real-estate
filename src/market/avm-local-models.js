'use strict';
const {median}=require('./instant-market-study');
const check=v=>{if(!v)throw Error('LOCAL_MODEL_DATA');};
const positive=n=>Number.isFinite(n)&&n>0&&n<=1e15;

// Fit only on earlier sales in one market, class, property type and area band.
function localFit(points){
 check(Array.isArray(points)&&points.length>=5&&points.length<=160000);
 const rows=points.map(({unit,area})=>{
  check(positive(unit)&&positive(area));
  return {x:Math.log(area),y:Math.log(unit),unit};
 }).sort((a,b)=>a.x-b.x||a.y-b.y);
 const n=rows.length,center=median(rows.map(r=>r.y));
 const width=3*median(rows.map(r=>Math.abs(r.y-center)));
 const mean=rows.reduce((s,r)=>s+r.x,0)/n;
 let cov=0,variance=0;
 for(const {x,y} of rows){
  cov+=(x-mean)*Math.max(-width,Math.min(width,y-center));
  variance+=(x-mean)**2;
 }
 // Penalize unstable slopes and restrict extrapolation outside the training support.
 const slope=cov/(variance+0.1);
 const intercept=median(rows.map(r=>r.y-slope*(r.x-mean)));
 return area=>{
  check(positive(area));
  const x=Math.log(area),bounded=Math.max(rows[0].x,Math.min(x,rows[n-1].x));
  const regression=Math.exp(intercept+slope*(bounded-mean))*area;
  let low=0,high=n;
  while(low<high){
   const mid=(low+high)>>1;
   if(rows[mid].x<x)low=mid+1;else high=mid;
  }
  // Select the nearest nine by log area and include all equal-distance ties.
  let l=low-1,r=low,distance=0;
  for(let i=0;i<Math.min(n,9);i++){
   const dl=l>=0?x-rows[l].x:Infinity,dr=r<n?rows[r].x-x:Infinity;
   distance=Math.min(dl,dr);
   if(dl<dr)l--;else r++;
  }
  while(l>=0&&x-rows[l].x<=distance+1e-12)l--;
  while(r<n&&rows[r].x-x<=distance+1e-12)r++;
  const neighbors=median(rows.slice(l+1,r).map(v=>v.unit))*area;
  check(positive(regression)&&positive(neighbors));
  return {regression,neighbors};
 };
}
module.exports={localFit};
