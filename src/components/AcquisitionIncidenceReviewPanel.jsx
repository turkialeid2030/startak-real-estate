import React,{useState} from 'react';
const {useLocale}=require('../i18n/LocaleContext');
const {buildAcquisitionIncidenceReviewPacket}=require('../app/acquisition-incidence-review-packet');
const empty=()=>({sourceReference:'',sourceDate:'',location:'',reviewerRef:'',documentDigestSha256:''});
const cls='mt-1 w-full min-w-0 rounded border border-slate-600 bg-slate-950 p-2';
export default function AcquisitionIncidenceReviewPanel({record,onSaveResearchCopy}){
 const {locale}=useLocale(),ar=locale==='ar-SA',words=(a,e)=>ar?a:e;
 const [evidence,setEvidence]=useState({rett:empty(),brokerage:empty()}),[result,setResult]=useState(null),[error,setError]=useState(null),[name,setName]=useState(''),[confirmed,setConfirmed]=useState(false),[saving,setSaving]=useState(false),[saved,setSaved]=useState(null);
 const basis=JSON.stringify({record,evidence}),current=result?.basis===basis?result.packet:null;
 const costs=['rett','brokerage'].filter(prefix=>Object.keys(record.inputs).some(k=>k.startsWith(prefix)));
 function prepare(){
  try{
   const recordedAt=new Date().toISOString();
   const packet=buildAcquisitionIncidenceReviewPacket({record,evidenceByCost:evidence,asOf:recordedAt.slice(0,10),recordedAt});
   setResult({basis,packet,recordedAt});setError(null);setConfirmed(false);setSaved(null);
  }catch(e){setResult(null);setError(e.code||'INCIDENCE_REVIEW_INPUT_INVALID');}
 }
 async function saveCopy(){
  if(!current||!confirmed||!name.trim()||saving||saved)return;
  setSaving(true);setError(null);
  try{const outcome=await onSaveResearchCopy({args:{record,evidenceByCost:evidence,asOf:result.recordedAt.slice(0,10),recordedAt:result.recordedAt},expectedPacketHash:current.packetHashSha256,confirmed,name});setSaved(outcome.id);}
  catch(e){setError(e.code||e.reasonCode||'INCIDENCE_COPY_SAVE_FAILED');}
  finally{setSaving(false);}
 }
 function download(){
  if(!current)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='startak-acquisition-incidence-review.json';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 }
 return <details data-testid="acquisition-incidence-review" className="mt-3 min-w-0 rounded-xl border border-amber-600 p-3 text-xs text-slate-200">
  <summary className="cursor-pointer font-semibold">{words('مراجعة أعباء الاستحواذ التاريخية','Review historical acquisition cost allocation')}</summary>
  <p className="my-2">{words('معاينة محلية غير معتمدة للمدخلات الحالية. لا تغيّر الدراسة المحفوظة ولا تعتمد المستند أو القرار. للمبنى يلزم إدخال تكلفة التخارج صراحة عند مراجعة ضريبة الاستحواذ.','Local, unapproved preview of current inputs. Does not change the saved study or verify documents or decisions. For buildings an explicit exit cost is required when reviewing acquisition transfer costs.')}</p>
  {costs.map(cost=><fieldset key={cost} className="my-2 min-w-0 border border-slate-600 p-2"><legend>{cost==='rett'?words('تكلفة التصرف العقاري','Transfer cost'):words('الوساطة','Brokerage')}</legend>
   {[['sourceReference',words('مرجع المستند والصفحة','Document/page reference')],['sourceDate',words('تاريخ المستند','Document date')],['location',words('النطاق','Scope')],['reviewerRef',words('مسجل المرجع','Source recorder')],['documentDigestSha256',words('بصمة المستند SHA-256','Document SHA-256')]].map(([k,label])=><label className="block mt-2" key={k}>{label}<input className={cls} data-testid={'incidence-'+cost+'-'+k} type={k==='sourceDate'?'date':'text'} maxLength={k==='sourceReference'?2000:k==='location'?500:k==='documentDigestSha256'?64:160} value={evidence[cost][k]} onChange={e=>{setEvidence(old=>({...old,[cost]:{...old[cost],[k]:e.target.value}}));setError(null);}}/></label>)}
  </fieldset>)}
  <button type="button" data-testid="prepare-incidence-review" className="rounded border border-sky-600 px-3 py-2" onClick={prepare}>{words('إعداد مقترح للمراجعة','Prepare review proposal')}</button>
  {error?<p role="alert" className="mt-2 break-words">{error==='INCIDENCE_LAND_BASIS_CONFLICT'?
   words('قيمة الأرض المحفوظة ناقصة أو تختلف عن الطول × العرض × سعر المتر. راجع مصدر السعر والمساحة قبل نقل الرسوم. لم يتغير الأصل.',
    'Stored land value is missing or differs from length × width × unit price. Reconcile area and price before transferring costs. The original is unchanged.'):
   error==='INCIDENCE_FIXED_BUYER_COST_REQUIRES_REVIEW'?words('المبلغ الثابت على المشتري يحتاج مراجعة مستقلة؛ لا يمكن تحويله إلى نسبة من سعر الشراء دون أساس موثق.','A fixed buyer cost requires separate review; it cannot be converted to a purchase-price rate without a documented proportional basis.'):words('تعذر إعداد المقترح: تحقق من الحقول والمستند وتكلفة التخارج.','Review could not be prepared: check fields, evidence and exit cost.')} {error}</p>:null}
  {current?<div className="mt-2" data-testid="incidence-review-result"><p role="status">{words('مقترح للمراجعة فقط — لا اعتماد أو حفظ تلقائي.','Review proposal only — no approval or automatic save.')}</p>
   {current.review.allocations.map(a=><p key={a.field}>{a.field}: {(a.buyerRate*100).toFixed(4)}% — {a.buyerAmount.toLocaleString(locale)} SAR</p>)}
   <button type="button" data-testid="download-incidence-review" className="mt-2 rounded border border-sky-600 px-3 py-2" onClick={download}>{words('تصدير حزمة المراجعة','Export review packet')}</button>
   <p className="mt-3">{words('حفظ نسخة تحليلية مستقلة للمدخلات ومصادرها فقط؛ تبقى الدراسة الأصلية كما هي، ولا تنقل ملفات التشغيل أو التقييم أو الزكاة أو السياقات المرتبطة. لا يمثل الحفظ اعتمادًا مهنيًا أو نظاميًا.','Save a separate analytical copy of inputs and sources only. The original remains unchanged; operating, valuation, Zakat and related contexts are not copied. Saving is not professional or legal approval.')}</p>
   <label className="block mt-2">{words('اسم النسخة التحليلية','Research copy name')}<input className={cls} data-testid="incidence-copy-name" maxLength={160} value={name} onChange={e=>{setName(e.target.value);setConfirmed(false);}}/></label>
   <label className="flex gap-2 mt-2"><input type="checkbox" data-testid="incidence-copy-confirm" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{words('أؤكد حفظ نسخة مستقلة غير معتمدة دون تعديل الأصل','I confirm a separate unapproved copy without modifying the original')}</label>
   <button type="button" data-testid="incidence-copy-save" disabled={!confirmed||!name.trim()||saving||Boolean(saved)} className="mt-2 rounded border border-sky-600 px-3 py-2 disabled:opacity-50" onClick={saveCopy}>{words('حفظ النسخة التحليلية','Save research copy')}</button>
   {saved?<p role="status" data-testid="incidence-copy-saved">{words('تم حفظ نسخة مستقلة؛ الأصل لم يتغير.','Separate copy saved; original unchanged.')}</p>:null}
  </div>:null}
 </details>;
}
