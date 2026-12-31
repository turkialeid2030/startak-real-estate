import React,{useState} from 'react';
const {snapshot}=require('../engines/financial/research-snapshot');
const field='block w-full min-w-0 rounded-lg border border-slate-500 bg-slate-950 px-3 py-2 mt-1';
const button='rounded-lg border border-slate-500 py-2 px-3 disabled:opacity-40';
const grid='grid gap-3 sm:grid-cols-2 lg:grid-cols-3';
const empty={terminal:{flow:'',wacc:'',growth:''},exposure:{customers:[{id:'',value:''}],suppliers:[{id:'',value:''}]},
  risk:{components:[{id:'',score:'',weight:'',reason:''}]}};
const messages={
  REFERENCE:['أكمل المرجع والفترة والمصدر وكل الأسماء والمبررات المطلوبة.','Complete all references, period, source, names and reasons.'],
  DUPLICATE:['استخدم معرّفًا مختلفًا لكل صف في المجموعة.','Use unique IDs within a group.'],
  SPREAD:['يجب أن تتجاوز تكلفة رأس المال النمو وأن يتجاوز النمو سالب 100٪.','WACC must exceed growth and growth must exceed −100%.'],
  RANGE:['الدرجات والأوزان بين صفر و100.','Scores and weights must be between 0 and 100.'],
  WEIGHTS:['يجب أن يساوي مجموع الأوزان 100٪.','Weights must total 100%.'],
  OVERFLOW:['القيمة تتجاوز دقة الحساب المتاحة.','Value exceeds supported precision.']
};
const {sar,workbook,printable}=require('../reporting/research-exports');
const {dispatchLocalHtmlDownload}=require('../reporting/local-html-download');
export default function ResearchReview({t,linkedCase,download}){
  const [kind,setKind]=useState('terminal');
  const [forms,setForms]=useState(empty);
  const [context,setContext]=useState({caseId:linkedCase?.caseId||'',period:'',source:''});
  const [saved,setSaved]=useState(null);
  const [attempts,setAttempts]=useState([]);
  function send(format){
    const name='research-'+saved.kind+'.'+format;
    let dispatched=false;
    try{
      if(format==='html')dispatchLocalHtmlDownload(printable(saved),name);
      else download(format==='xlsx'?workbook(saved):JSON.stringify(saved,null,2),name);
      dispatched=true;
    }catch{/* Keep the same captured data available for retry. */}
    setAttempts(previous=>[...previous.slice(-9),{format,dispatched}]);
  }
  const data=forms[kind];
  const labels={
    caseId:t('مرجع الدراسة','Study reference'),period:t('الفترة','Reporting period'),source:t('مرجع الدليل أو المنهج','Evidence or method reference'),
    flow:t('التدفق الحر للسنة التالية بالريال','Next year free cash flow (SAR)'),wacc:t('متوسط تكلفة رأس المال ٪','WACC %'),growth:t('النمو السنوي ٪','Annual growth %'),
    id:t('المعرّف','ID'),score:t('درجة الخطر من 100','Risk score out of 100'),weight:t('الوزن ٪','Weight %'),reason:t('المبرر','Reason'),
    customers:t('العملاء','Customers'),suppliers:t('الموردون','Suppliers'),components:t('عناصر المخاطر','Risk components'),
    terminal:t('القيمة النهائية','Terminal value'),exposure:t('تركّز الأطراف','Concentration'),risk:t('المخاطر','Risk')
  };
  function clear(){setSaved(null);setAttempts([]);}
  function change(next){clear();setForms({...forms,[kind]:{...data,...next}});}
  function input(id,title,value,update,locked=false){
    return <label key={id}>{title}<input className={field} data-study={id} maxLength={160} readOnly={locked}
      value={value} onChange={e=>update(e.target.value)}/></label>;
  }
  let report,error;
  try{report=snapshot({...context,kind,data});}
  catch(e){error=t(...(messages[e.message]||['راجع المبالغ والنسب وأدخل منزلتين عشريتين كحد أقصى.','Check amounts and rates. Enter up to two decimals.']));}
  const result=report?.results;
  const fmt=n=>n===null?t('غير معرّف','Undefined'):n.toFixed(4);
  return <section className="space-y-4">
    <p>{t('حساب مستقل لا يعدّل الصفقة. استخدم بيانات تجريبية. تُمسح المدخلات بتغيير الحالة أو إعادة تحميل الصفحة.','Standalone calculation. Use synthetic data. Switching cases or reloading clears these entries.')}</p>
    <label>{t('نوع المراجعة','Review method')}<select data-study="kind" className={field} value={kind} onChange={e=>{clear();setKind(e.target.value);}}>
      {Object.keys(empty).map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
    <div className={grid}>{Object.keys(context).map(k=>input(k,labels[k],context[k],v=>{clear();setContext({...context,[k]:v});},k==='caseId'&&!!linkedCase?.caseId))}</div>
    {kind==='terminal'?<div className={grid}>{Object.keys(data).map(k=>input(k,labels[k],data[k],v=>change({[k]:v})))}</div>:
      Object.entries(data).map(([group,rows])=><fieldset key={group} className="min-w-0 space-y-3 rounded-xl border border-slate-600 p-3">
        <legend>{labels[group]}</legend>
        {rows.map((row,index)=><div className={grid} key={index}>
          {Object.keys(row).map(k=>input(group+'-'+index+'-'+k,k==='value'?(group==='customers'?t('الإيراد بالريال','Revenue (SAR)'):t('الإنفاق بالريال','Spend (SAR)')):labels[k],row[k],
            v=>change({[group]:rows.map((r,i)=>i===index?{...r,[k]:v}:r)})))}
          <button type="button" className={button} disabled={rows.length===1} onClick={()=>change({[group]:rows.filter((_,i)=>i!==index)})}>{t('حذف الصف','Remove row')} {index+1}</button>
        </div>)}
        <button type="button" data-study={'add-'+group} className={button} disabled={rows.length===100}
          onClick={()=>change({[group]:[...rows,empty[kind][group][0]]})}>{t('إضافة صف','Add row')}</button>
      </fieldset>)}
    {error?<p role="status" className="text-amber-200">{error}</p>:<div role="status" data-study="result" className="rounded-xl bg-teal-950 p-4 break-words">
      {kind==='terminal'?<p>{labels.terminal} · <bdi>{sar(result.terminalHalalas)} {t('ر.س','SAR')}</bdi></p>:kind==='risk'?<>
        <p>{labels.risk} · {fmt(result.score)} / 100</p>
        {result.components.map(c=><p key={c.id}><bdi data-user-content="">{c.id}</bdi> · {c.score} × {c.bps/100}% = {fmt(c.contribution)} · <bdi data-user-content="">{c.reason}</bdi></p>)}</>:
        ['customers','suppliers'].map(g=><div key={g}><p>{labels[g]} · <bdi>{sar(result[g].totalHalalas)} {t('ر.س','SAR')}</bdi> · {t('مؤشر التركّز','HHI')} {fmt(result[g].hhi)}</p>
          {result[g].parties.map(p=><p key={p.id}><bdi data-user-content="">{p.id}</bdi> · {fmt(p.share)}</p>)}</div>)}
    </div>}
    <p>{t('الملف البحثي غير مشفّر ويشمل المدخلات ومرجع المصدر. لا يثبت اعتمادًا.','The unencrypted research file includes inputs and source reference. It carries no approval.')}</p>
    <button className={button} type="button" data-study="freeze" disabled={!report} onClick={()=>{setSaved(report);setAttempts([]);}}>{t('تثبيت نسخة للمراجعة','Capture review snapshot')}</button>
    {saved&&<div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {Object.entries({json:t('تنزيل النسخة بصيغة جيسون','Download snapshot JSON'),xlsx:t('جدول إكسل','Excel workbook'),
          html:t('تقرير للطباعة','Printable report')}).map(([format,title])=>
          <button className={button} key={format} type="button" data-study={format==='json'?'export':format}
            onClick={()=>send(format)}>{title}</button>)}
      </div>
      <small>{t('افتح تقرير الطباعة واختر حفظ بصيغة بي دي إف من قائمة الطباعة. الأرقام في الجدول نصوص للحفاظ على الدقة.',
        'Open the printable report and use Print to save as PDF. Workbook values use text to preserve precision.')}</small>
      {attempts.length>0&&<div role="status" data-study="attempts">
        {attempts.map((a,i)=><p key={i}>{a.dispatched?t('أُرسل طلب التنزيل','Download requested'):t('تعذر بدء التنزيل','Download could not start')} · <bdi translate="no">{a.format}</bdi></p>)}
        {!attempts.at(-1).dispatched&&<button type="button" data-study="retry" className={button}
          onClick={()=>send(attempts.at(-1).format)}>{t('إعادة المحاولة','Retry')}</button>}
      </div>}
    </div>}
  </section>;
}
