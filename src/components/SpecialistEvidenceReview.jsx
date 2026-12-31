import React,{useState} from 'react';
import SpecialistEvidenceIntakePanel from './SpecialistEvidenceIntakePanel.jsx';
import SpecialistDocumentHashPanel from './SpecialistDocumentHashPanel.jsx';
const {SPECIALIST_ASSETS,specializeUnsupportedValuationCase}=require('../app/specialist-live-hold');
const {knownBlockerText}=require('../app/institutional-valuation-reason-presentation');

// Deliberately session-local. No deal writer, report exporter or provider receives this state.
export default function SpecialistEvidenceReview({assetClass,locale}){
 const [current,setCurrent]=useState(null);
 const [draft,setDraft]=useState({id:'',date:''});
 const [dirty,setDirty]=useState(false);
 const [error,setError]=useState(false);
 if(!SPECIALIST_ASSETS.includes(assetClass))return null;
 const ar=locale!=='en';
 const label=(a,e)=>ar?a:e;
 const start=()=>{
  const {id,date}=draft;
  if(!/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,79}$/u.test(id)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
     !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){
   setError(true);return;
  }
  setError(false);
  setCurrent({projectId:id,classification:{assetClass},incomePolicy:{valuationDate:date}});
 };
 const runtime=current&&specializeUnsupportedValuationCase(current,{caseId:current.projectId});
 const save=next=>{
  const intake=next.institutionalEvidence.specialistIntake;
  if(!intake.assetSubtype||!intake.propertyRef||!intake.asOf||intake.asOf<current.incomePolicy.valuationDate)
   throw Error('SPECIALIST_CONTEXT_INCOMPLETE');
  const prior=current.institutionalEvidence?.specialistIntake;
  const changed=JSON.stringify(prior)!==JSON.stringify(intake);
  setCurrent(changed?{...current,institutionalEvidence:{specialistIntake:intake}}:next);
  setDirty(false);
 };
 const style='rounded-lg border border-slate-500 bg-slate-900 px-3 py-2 text-sm text-slate-100 max-w-full';
 return <details className="mt-4 rounded-xl border border-slate-600 p-3 text-sm text-slate-200 break-words" data-testid="specialist-review">
  <summary className="cursor-pointer font-semibold">{label('مراجعة مراجع العقار وبصمات المستندات','Review property references and document fingerprints')}</summary>
  <p className="my-3">{label('استخدم رموزًا غير شخصية. تبقى البيانات في ذاكرة هذه الجلسة وتُمسح بتغيير القطاع أو إعادة تحميل الصفحة. تعديل المراجع وحفظها يمسح البصمات المرتبطة بها.','Use non-personal IDs. Records stay in memory and clear on sector change or page reload. Saving changed references clears the fingerprints.')}</p>
  {!current?<div className="flex flex-wrap items-end gap-3">
    <label>{label('رمز المشروع','Project ID')}<input className={style+' block'} maxLength={80} data-testid="specialist-project" autoComplete="off" value={draft.id} onChange={e=>setDraft({...draft,id:e.target.value})}/></label>
    <label>{label('تاريخ التقييم','Valuation date')}<input className={style+' block'} data-testid="specialist-date" type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
    <button type="button" className={style} data-testid="specialist-start" onClick={start}>{label('بدء المراجعة','Begin review')}</button>
    {error&&<p role="alert">{label('أدخل رمزًا وتاريخًا صالحين.','Enter a valid project ID and date.')}</p>}
  </div>:<>
    <p><bdi>{current.projectId}</bdi> · <bdi>{current.incomePolicy.valuationDate}</bdi></p>
    <p className="my-2 font-semibold text-amber-200">{label('التقييم المتخصص معلّق','Specialist valuation on hold')}</p>
    <ul className="list-disc ps-4" data-testid="specialist-blockers">{runtime.specialistRoute.blockers.map(code=><li key={code}>{knownBlockerText(code,locale)}</li>)}</ul>
    <p className="mt-2">{label('حدّد نوع العقار ومرجعه وتاريخ الحصر في يوم التقييم أو بعده. احفظ المرجع قبل اختيار المستند.','Specify the subtype, property ID and inventory date on or after the valuation date. Save the reference before selecting a file.')}</p>
    <div onChangeCapture={()=>setDirty(true)}>
     <SpecialistEvidenceIntakePanel locale={locale} valuationCase={current} runtime={runtime} onChangeValuationCase={save}/>
    </div>
    {!dirty&&current.institutionalEvidence?.specialistIntake&&
     <SpecialistDocumentHashPanel locale={locale} valuationCase={current} runtime={runtime} onChangeValuationCase={setCurrent}/>}
    <button type="button" className={style+' mt-3'} data-testid="specialist-reset" onClick={()=>{setDirty(false);setCurrent(null);setDraft({id:'',date:''});}}>
     {label('مسح جلسة المراجعة','Clear review session')}
    </button>
  </>}
 </details>;
}
