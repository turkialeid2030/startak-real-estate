import React from 'react';
import WorkspaceErrorBoundary from '../components/WorkspaceErrorBoundary.jsx';
import FinancialChartFallback from './FinancialChartFallback.jsx';
const {useLocale}=require('../i18n/LocaleContext.js');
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
 const Chart=(retry?recovery:charts)[kind];
 const fallback=<><FinancialChartFallback kind={kind} values={values} colors={colors} format={format}/>
   {!retry&&<button type="button" data-testid={'retry-financial-chart-'+kind} className="mt-3 rounded border px-3 py-2 text-xs" onClick={()=>setRetry(true)}>{en?'Retry advanced chart':'إعادة محاولة عرض الرسم المتقدم'}</button>}</>;
 return <WorkspaceErrorBoundary key={kind+':'+retry} surface={kind+'-chart'} fallback={fallback}>
   <React.Suspense fallback={<p role="status" className="text-xs">…</p>}><Chart {...chartProps}/></React.Suspense>
 </WorkspaceErrorBoundary>;
}
