import React,{useRef,useState} from 'react';
const {compareDecision}=require('../lifecycle/decision-consistency');
const {specialist}=require('../ai/specialists');
const labels={
 QUALITY:['جودة مؤشرات السوق','Market indicator quality'],
 JOURNEY:['تسلسل الأدلة وربطها بالعقار','Evidence and property binding'],
 LIQUIDITY:['فجوة السيولة','Liquidity gap'],
 IRR:['العائد الداخلي السنوي','Annual IRR'],
 ROUTING:['ربط المهام بالمحركات','Task to engine mapping'],
 NPV:['صافي القيمة الحالية','Net present value'],SERVICE:['خدمة الدين','Debt service'],EXIT:['التخارج','Exit'],
 SERIES:['مدة التدفقات أو معدل الخصم','Cash horizon or discount rate'],DEBT:['رصيد التمويل','Financing'],
 FUNDING:['تكاليف الدخول ومساهمات الشركاء','Entry costs and partner funding'],OPERATIONS:['التشغيل والاحتياطي','Operations and reserve'],
 COVERAGE:['تغطية الدين','Debt coverage'],PORTFOLIO:['مساهمة المحفظة','Portfolio contribution'],HELD:['بديل معلّق','Held option'],
 SCENARIO:['تدفقات البدائل','Scenario cash flows'],RANKING:['ترتيب البدائل','Ranking'],STRUCTURE:['بنية البيانات','Data structure'],
 AUTHORITY:['حدود الصلاحية','Authority'],
 invalid:['تعذرت المطابقة. راجع سلامة الملف وحجمه.','Cannot verify. Check the file and size.'],
 legacy:['ملف سابق دون بصمة قرار. أعد تجميعه من مدخلاته.','Earlier file without a decision fingerprint. Reassemble from source inputs.'],
 same:['يطابق القرار المعروض حسابيًا.','Matches the displayed decision.'],
 different:['الملف مختلف عن القرار المعروض. راجع الأصل والتاريخ والفروض.','Decision differs. Check property, date and assumptions.']
};
export default function DecisionConsistency({file,t}){
 const [result,set]=useState(null),version=useRef(0);
 const {seriesCount,analyzed,held,issues}=file.integration;
 async function read(e){
  const f=e.target.files?.[0],id=++version.current;
  e.target.value='';set(null);
  if(!f)return;
  try{
   if(f.size>2097152)throw Error();
   const status=compareDecision(JSON.parse(await f.text()),file);
   if(id===version.current)set(status);
  }catch{if(id===version.current)set('invalid');}
 }
 return <section data-consistency="" className="my-3 rounded-lg border border-teal-700 p-3 space-y-2">
  <h5 className="font-bold">{t('اتساق ملف القرار','Decision consistency')}</h5>
  <p>{t('سلاسل التدفقات المفحوصة','Cash series checked')} · {seriesCount}</p>
  <p data-return-audit="">{t('العوائد الداخلية المفحوصة ثم غير المحسومة منها','IRRs checked and unresolved among them')} · <bdi>{file.integration.returnsChecked} / {file.integration.unresolvedReturns}</bdi></p>
  {file.integration.unresolvedReturns>0&&<p>{t('يبقى العائد غير المحسوم دون رقم. راجع إشارات التدفقات واحتمال تعدد الجذور.','Unresolved returns remain blank. Check cash flow signs and possible multiple roots.')}</p>}
  <p>{t('حالات البدائل المحللة ثم المعلّقة عبر السعرين','Analyzed and held cases across both prices')} · <bdi>{analyzed} / {held}</bdi></p>
  {issues.length?<p role="alert">{t('التنزيل معلّق. راجع','Export on hold. Check')} {issues.map(v=>t(...labels[v])).join(' · ')}</p>:
   <p>{t('تطابقت الفحوص الحسابية. تبقى موانع القرار سارية.','Arithmetic checks agree. Decision holds still apply.')}</p>}
  <details><summary>{t('توجيه المراجعة إلى المحركات','Review routing to engines')} · {file.specialists.length}</summary>
   <p>{t('ربط محلي دون استدعاء النماذج. لا يثبت تأهيلها.','Local mapping without model calls. Qualification remains unverified.')}</p>
   {file.specialists.map(s=><p key={s.id} className="break-words">{t(specialist(s.id).ar,specialist(s.id).en)} · <code dir="ltr" className="break-all">{s.id} → {s.engine}</code></p>)}
  </details>
  <p>{t('بصمة القرار','Decision fingerprint')} · <bdi className="break-all">{file.decisionFingerprint}</bdi></p>
  <p>{t('تُقارن النسخة محليًا دون حفظ أو استبدال. البصمة لا تثبت صحة المصدر أو هوية المراجع.','Local comparison without storage or replacement. The fingerprint does not authenticate the source or reviewer.')}</p>
  <label>{t('قارن ملف قرار سابقًا حتى 2 ميغابايت','Compare a prior decision up to 2 MiB')}
   <input type="file" accept=".json" onChange={read} className="block min-w-0 w-full"/></label>
  <p role="status" data-consistency-status={result||''}>{result?t(...labels[result]):''}</p>
 </section>;
}
