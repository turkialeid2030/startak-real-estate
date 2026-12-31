import React,{useState} from 'react';
const {searchResearch}=require('../market/deep-research');
const topics=[['','كل المحاور','All topics'],['market','السوق','Market'],['project','المشروعات','Projects'],
 ['planning','التنظيم','Planning'],['rent','الإيجار','Rent'],['finance','التمويل','Finance']];
const alerts=[['invalid','سجل أو رابط أو تاريخ غير مؤهل','Invalid entry, URL or date'],
 ['scope','خارج النطاق أو بعد التاريخ','Outside scope or after date'],['stale','تجاوز المدة','Older than window'],
 ['duplicates','تكرار','Duplicates'],['possibleCopies','تكرار محتمل بين المصادر','Possible cross-source repeats'],
 ['conflicts','تعارض يستلزم مراجعة','Conflicts requiring review']];
const field='block w-full min-w-0 rounded bg-slate-800 p-2 my-2';
export default function DeepResearch({en,subject,feeds,asOf}){
 const t=(a,b)=>en?b:a;
 const [form,set]=useState({query:'',topic:'',days:180,listedOnly:false,raw:''});
 const [saved,save]=useState(null);
 const result=saved?.subject===subject&&saved?.feeds===feeds&&saved?.asOf===asOf?saved.result:null;
 function change(k,v){save(null);set({...form,[k]:v});}
 function run(){
  try{
   const sources=form.raw.trim()?JSON.parse(form.raw):[];
   save({subject,feeds,asOf,result:searchResearch({...form,subject,feeds,asOf,sources})});
  }catch{save({subject,feeds,asOf,result:false});}
 }
 return <details className="my-3 rounded border border-teal-700 p-3" data-testid="deep-research">
  <summary>{t('بحث الأدلة والمشروعات والتنبيهات','Evidence, projects and alerts')}</summary>
  <p>{t('بحث محلي في سجلات الحي والمقتطفات العامة المصرح بها. لا طلبات ويب. تطابق النطاق لا يثبت المصدر أو أثر الخبر في السعر.',
   'Local search over district records and permitted public excerpts. No web requests. Domain matches do not verify sources or impact on price.')}</p>
  <label>{t('جميع كلمات البحث','All search terms')}<input className={field} maxLength={180} value={form.query} onChange={e=>change('query',e.target.value)}/></label>
  <label>{t('المحور','Topic')}<select className={field} value={form.topic} onChange={e=>change('topic',e.target.value)}>
   {topics.map(([v,a,b])=><option key={v} value={v}>{t(a,b)}</option>)}</select></label>
  <label>{t('حد التقادم بالأيام من تاريخ الدراسة','Age threshold in days as of study date')}<select className={field}
   value={form.days} onChange={e=>change('days',Number(e.target.value))}>{[30,90,180,365].map(n=><option key={n}>{n}</option>)}</select></label>
  <label><input type="checkbox" checked={form.listedOnly} onChange={e=>change('listedOnly',e.target.checked)}/> {t('نطاقات الجهات الرسمية المدرجة فقط','Listed official domains only')}</label>
  <p>{t('مقتطفات اختيارية بصيغة JSON. استخدم عبارة موحدة لكل ادعاء وموقف المصدر منه. اترك الحي فارغًا لخبر المدينة. أدخل رابطًا عامًا بلا معلمات ولا بيانات شخصية.',
   'Optional JSON excerpts. Use the same claim for opposing positions. Leave district empty for city news. Public URLs without parameters or personal data only.')}</p>
  <details className="my-2">
   <summary>{t('أسماء الحقول وقيمها البرمجية','Field names and accepted values')}</summary>
   <p>{t('الرابط والعنوان والمقتطف وتاريخ النشر وتاريخ الرصد والمدينة والحي والادعاء والمحور والموقف والإذن بالاستخدام العام',
    'URL, title, excerpt, publication date, observation date, city, district, claim, topic, position and public use permission')}</p>
   <code dir="ltr" className="block break-words">url, title, snippet, date, observedOn, city, district, claim, topic, position, publicUse</code>
   <p>{t('صيغة التاريخ','Date format')} · <code>YYYY-MM-DD</code></p>
   {topics.slice(1).map(([v,a,b])=><span key={v}>{t(a,b)} <code>{v}</code> · </span>)}
   <p>{t('مؤيد','Supports')} <code>supports</code> · {t('معارض','Disputes')} <code>disputes</code> · {t('سياق','Context')} <code>context</code></p>
   <p>{t('عند ثبوت حق الاستخدام العام فقط','Only with public use rights')} · <code>publicUse = true</code></p>
  </details>
  <label>{t('مصفوفة سجلات البحث','Search result array')}<textarea className={field} dir="auto" autoComplete="off" spellCheck={false} maxLength={500000}
   value={form.raw} onChange={e=>change('raw',e.target.value)}/></label>
  <button type="button" className="rounded bg-teal-800 p-2" onClick={run}>{t('ابحث محليًا','Search locally')}</button>
  {result===false&&<p role="alert">{t('تحقق من المدينة والحي والتاريخ وصيغة المدخلات','Check city, district, date and input format')}</p>}
  {result&&<div className="break-words" role="status">
   <p>{t('النتائج','Matches')} {result.matches} · {t('النطاقات','Domains')} {result.domains} · {t('المعروض','Shown')} {result.citations.length}</p>
   <p>{t('تنبيهات جميع المدخلات قبل التصفية','All input alerts before filters')}</p>
   {alerts.map(([k,a,b])=>result.alerts[k]>0?<p className="text-amber-200" key={k}>{t(a,b)} · {result.alerts[k]}</p>:null)}
   <p>{t('جهات المراجعة المقترحة دون تشغيل الوكلاء','Suggested reviews, agents not invoked')} · {result.routes.map(r=>t(r.ar,r.en)).join(' • ')}</p>
   {result.citations.map((r,i)=><article key={i} className="my-2 border-t border-slate-600 py-2">
    <b data-user-content="" translate="no">[{i+1}] {r.title}</b>
    <p>{r.scope==='city'?t('المدينة فقط','City only'):t('نطاق الحي','District scope')} · {r.listed?t('نطاق رسمي مدرج','Listed domain'):t('مصدر آخر','Other domain')}</p>
    <p>{t('النشر أو الحدث','Published or event')} {r.date} · {t('الرصد','Observed')} {r.observedOn}</p>
    <p data-user-content="" translate="no">{r.claim} · {r.snippet}</p>
    <p>{t(...({supports:['مؤيد','Supports'],disputes:['معارض','Disputes'],context:['سياق','Context']}[r.position]))}
     {r.conflict&&t(' • متعارض',' • Conflict')}{r.stale&&t(' • متقادم',' • Stale')}</p>
    <bdi className="break-all" translate="no">{r.url}</bdi>
   </article>)}
  </div>}
 </details>;
}
