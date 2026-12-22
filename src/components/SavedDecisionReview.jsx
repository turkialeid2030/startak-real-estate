import './saved-decision-review.css';
import React, { useEffect, useState } from 'react';
import GovernedDecisionOperationsPanel from './GovernedDecisionOperationsPanel.jsx';
import GovernedHumanReviewPanel from './GovernedHumanReviewPanel.jsx';
const {readSavedDealRecord}=require('../storage/saved-deals-backup');
const {valuationCaseFromSavedDeal}=require('../app/historical-review-bridge');

// Keep the capability bound to the exact object loaded from the saved record.
// Never attach it to a live draft or write a replay recommendation to storage.
export default function SavedDecisionReview({deal,provider,locale,onBack}){
  const [result,setResult]=useState(null);
  const en=locale==='en';
  useEffect(()=>{
    let active=true;
    async function read(){
      const value=await readSavedDealRecord(deal.id,provider);
      if(!value)throw Error('MISSING');
      const record=JSON.parse(value);
      if(record.id!==deal.id||record.mode!=='building'||record.savedAt!==deal.savedAt)
        throw Error('DIFFERENT_RECORD');
      const valuationCase=valuationCaseFromSavedDeal(record);
      return valuationCase&&record.governedDealDecision?{valuationCase}:{empty:true};
    }
    read().then(value=>{if(active)setResult(value);},()=>{if(active)setResult({failed:true});});
    return ()=>{active=false;};
  },[deal,provider]);
  return <section data-testid="saved-decision-review" aria-busy={!result} className="min-w-0 space-y-3 text-sm text-slate-100">
    <button type="button" autoFocus onClick={onBack} data-testid="review-back"
      className="rounded-lg border border-slate-600 px-3 py-2">
      {en?'Back to saved deals':'العودة إلى الصفقات المحفوظة'}
    </button>
    <h2 className="font-bold break-words" data-user-content translate="no" dir="auto">{deal.name}</h2>
    {!result?<p role="status">{en?'Loading saved decision…':'جارٍ تحميل القرار المحفوظ…'}</p>
      :result.failed?<p role="alert">{en?'Unable to verify this saved record. Reopen the deal list.':'تعذر التحقق من السجل المحفوظ. أعد فتح قائمة الصفقات.'}</p>
      :result.empty?<p role="status">{en?'This deal has no saved decision for review.':'لا تحتوي هذه الصفقة على قرار محفوظ للمراجعة.'}</p>
      :<>
        <p className="text-amber-200">{en?
         'You are reviewing the saved snapshot. A new recommendation is temporary. Export it before leaving. The saved deal stays unchanged.':
         'تراجع الآن النسخة المحفوظة. التوصية الجديدة مؤقتة، فصدّرها قبل المغادرة. تبقى الصفقة المحفوظة دون تغيير.'}</p>
        <GovernedDecisionOperationsPanel valuationCase={result.valuationCase} locale={locale}/>
        <GovernedHumanReviewPanel valuationCase={result.valuationCase} locale={locale}/>
      </>}
  </section>;
}
