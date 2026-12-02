import React from 'react';
import WorkspaceErrorBoundary from '../components/WorkspaceErrorBoundary.jsx';
import FinancialChartFallback from './FinancialChartFallback.jsx';
const {useLocale}=require('../i18n/LocaleContext.js');
// User-initiated same-origin check; downloaded bytes are never executed.
const {getBuildMetadata}=require('../runtime/build-metadata.js');
async function checkFinancialChartDelivery(){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const options={credentials:'omit',redirect:'error',signal:controller.signal};
  const metadata=getBuildMetadata();
  const readJson=async path=>{
   const response=await fetch(path,{...options,cache:'no-store'});
   if(!response.ok||!/^application\/json\b/i.test(response.headers.get('content-type')||''))throw Error('MANIFEST_UNAVAILABLE');
   return response.json();
  };
  const [release,manifest]=await Promise.all([readJson('/release-manifest.json'),readJson('/asset-manifest.json')]);
  if(release.schemaVersion!==1||manifest.schemaVersion!==1||release.buildId!==metadata.buildId||
    release.sourceCommit!==metadata.sourceCommit||manifest.sourceCommit!==metadata.sourceCommit||
    !Array.isArray(manifest.assets))throw Error('RELEASE_MISMATCH');
  for(const kind of ['FinancialCharts','FinancialChartPrimary','FinancialChartRecovery']){
   const pattern=new RegExp('^assets/'+kind+'-[A-Za-z0-9_-]+\\.js$');
   const matches=manifest.assets.filter(a=>a&&typeof a.path==='string'&&pattern.test(a.path));
   if(matches.length!==1)throw Error('CHART_MANIFEST_MISMATCH');
   const asset=matches[0];
   if(!Number.isSafeInteger(asset.sizeBytes)||asset.sizeBytes<=0||asset.sizeBytes>20000000||
      !/^[a-f0-9]{64}$/.test(asset.sha256))throw Error('CHART_MANIFEST_INVALID');
   const response=await fetch('/'+asset.path,{...options,cache:'reload'});
   if(!response.ok||!/(?:javascript|ecmascript)/i.test(response.headers.get('content-type')||''))throw Error('CHART_DELIVERY_INVALID');
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength!==asset.sizeBytes)throw Error('CHART_SIZE_MISMATCH');
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==asset.sha256)throw Error('CHART_DIGEST_MISMATCH');
  }
  return true;
 }catch(_){return false;}finally{clearTimeout(timeout);}
}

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
