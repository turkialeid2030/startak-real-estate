import React from 'react';
import WorkspaceErrorBoundary from '../components/WorkspaceErrorBoundary.jsx';
import FinancialChartFallback from './FinancialChartFallback.jsx';
const {useLocale}=require('../i18n/LocaleContext.js');
const {checkFinancialChartDelivery}=require('./financial-chart-delivery.js');

const primary=importer=>React.lazy(importer);
const charts={
 cashflow:primary(()=>import('./FinancialChartPrimary.jsx').then(m=>({default:m.PrimaryCashFlowChart}))),
 sensitivity:primary(()=>import('./FinancialChartPrimary.jsx').then(m=>({default:m.PrimarySensitivityChart}))),
};
const recovery={
 cashflow:primary(()=>import('./FinancialChartRecovery.jsx').then(m=>({default:m.RecoveryCashFlowChart}))),
 sensitivity:primary(()=>import('./FinancialChartRecovery.jsx').then(m=>({default:m.RecoverySensitivityChart}))),
};
// A user may request one independent recovery per mounted chart. No automatic
// retry, remote script URL, page reload or modification of financial data.
export default function FinancialChartLoader({kind,values,colors,format,chartProps}){
 const {locale}=useLocale(),en=locale==='en';
 const [retry,setRetry]=React.useState(false);
 const [delivery,setDelivery]=React.useState('idle');
 const checkDelivery=async()=>{
  setDelivery('checking');
  const ok=await checkFinancialChartDelivery();
  setDelivery(ok?'verified':'failed');
 };
 const Chart=(retry?recovery:charts)[kind];
 const fallback=<><FinancialChartFallback kind={kind} values={values} colors={colors} format={format}/>
   {!retry&&<button type="button" data-testid={'retry-financial-chart-'+kind} className="mt-3 rounded border px-3 py-2 text-xs" onClick={()=>setRetry(true)}>{en?'Retry advanced chart':'إعادة محاولة عرض الرسم المتقدم'}</button>}
   <button type="button" data-testid={'check-chart-delivery-'+kind} disabled={delivery==='checking'} className="mt-3 mx-2 rounded border px-3 py-2 text-xs" onClick={checkDelivery}>{en?'Check chart files':'تحقق من ملفات الرسم'}</button>
   {delivery!=='idle'&&<p role="status" data-testid={'chart-delivery-status-'+kind} data-delivery={delivery} className="mt-2 text-xs">{delivery==='checking'?(en?'Checking chart file delivery…':'جارٍ التحقق من تسليم ملفات الرسم…'):delivery==='verified'?(en?'Chart file bytes match the current build manifest. The advanced chart is not yet restored. Save your work before reloading.':'ملفات الرسم مطابقة لبصمات البناء الحالي. لم تتم استعادة الرسم المتقدم بعد. احفظ عملك قبل إعادة التحميل.'):(en?'Chart file delivery could not be verified. Continue using the basic chart and numerical results.':'تعذر التحقق من تسليم ملفات الرسم. يمكنك متابعة الرسم المبسط والنتائج الرقمية.')}</p>}</>;
 return <WorkspaceErrorBoundary key={kind+':'+retry} surface={kind+'-chart'} fallback={fallback}>
   <React.Suspense fallback={<p role="status" className="text-xs">…</p>}><Chart {...chartProps}/></React.Suspense>
 </WorkspaceErrorBoundary>;
}
