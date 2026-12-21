import React from 'react';
const {useLocale}=require('../i18n/LocaleContext.js');

// Presentation only. Use the same canonical values as the detailed table.
// Normalize before calculating the span to avoid overflow on finite extremes.
function normalizedDomain(values){
 const magnitude=values.reduce((m,v)=>Math.max(m,Math.abs(v)),1);
 const scaled=values.map(v=>v/magnitude);
 const lo=Math.min(0,...scaled),hi=Math.max(0,...scaled);
 const width=hi-lo;
 return v=>width===0?50:100*(v/magnitude-lo)/width;
}
export default function FinancialChartFallback({kind,values,colors,format}){
 const {locale,t}=useLocale(),en=locale==='en';
 const cash=kind==='cashflow';
 const rows=cash?values.map((v,i)=>({label:t('cashFlow.chartYearTick',{value:i}),lo:Math.min(0,v),hi:Math.max(0,v),value:Number.isFinite(v)?format(v)+' '+t('units.sar'):'—',negative:v<0,valid:Number.isFinite(v)})):
   values.map(d=>({label:d.label,lo:Math.min(d.lo,d.hi),hi:Math.max(d.lo,d.hi),value:format(d.lo)+' — '+format(d.hi),negative:false,valid:Number.isFinite(d.lo)&&Number.isFinite(d.hi)}));
 if(!rows.length)return null;
 const position=normalizedDomain(rows.filter(r=>r.valid).flatMap(r=>[r.lo,r.hi]));
 return <section data-testid={'financial-chart-fallback-'+kind} className="space-y-2" aria-label={en?'Basic financial chart':'رسم مالي مبسط'}>
   <p className="text-xs" style={{color:colors.parchment}}>{en?'Basic chart from the current numerical results; advanced chart unavailable.':'رسم مبسط من النتائج الرقمية الحالية؛ الرسم المتقدم غير متاح.'}</p>
   {rows.map((r,i)=><div key={i} data-testid="fallback-chart-row" className="space-y-1">
    <div className="flex flex-wrap justify-between gap-2 text-xs"><span>{r.label}</span><span data-testid="fallback-chart-value" className="rf-num">{r.value}</span></div>
    <div dir="ltr" aria-hidden="true" className="relative h-3 rounded" style={{background:colors.hairlineSoft}}>
     <span className="absolute h-full" style={{left:position(0)+'%',width:1,background:colors.parchment}}/>
     {r.valid&&<span className="absolute h-full rounded" style={{left:position(r.lo)+'%',width:Math.max(0,position(r.hi)-position(r.lo))+'%',background:r.negative?colors.negative:colors.brass}}/>}
    </div>
   </div>)}
 </section>;
}
