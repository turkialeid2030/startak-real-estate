import React from 'react';
const button='rounded bg-teal-800 p-2 disabled:opacity-50';
export function ReportTables({source,item,save,audit,t,fmt,pick,busy}){
 const cross=audit.cross;
 const labels={
  contract:t('الإجمالي مقابل الإيجار التعاقدي','Gross vs contract rent'),
  income:t('الإجمالي مقابل الدخل الفعلي المتوقع','Gross vs projected effective income'),
  expense:t('المصروفات مقابل الخطة','Expenses vs plan'),
  noi:t('الصافي مقابل الخطة','Net income vs plan'),
  due:t('الإجمالي مقابل المستحق','Gross vs rent due'),
  current:t('الإجمالي مقابل المحصل للفترة','Gross vs current collections'),
  paid:t('المصروفات مقابل المرصود','Expenses vs recorded'),
  gap:t('فرق التقييمين','Appraisal difference'),
  disposal:t('أثر تغير مبلغ التخارج','Exit amount effect'),
  discount:t('أثر تغير الخصم','Discount effect'),
  residual:t('فرق غير مفسر وتقريب','Residual and rounding')
 };
 function metrics(values,bridge=false){
  return <dl>{Object.entries(values).map(([k,v])=><div key={k} className="flex justify-between gap-2">
   <dt>{bridge&&k==='income'?t('أثر تغير الدخل','Income effect'):labels[k]}</dt>
   <dd dir="ltr">{v==null?'—':fmt(v)}</dd></div>)}</dl>;
 }
 return <section data-table-review="">
  {source&&<p>{t('جداول تدفقات مقترحة من طبقة النص، تحقق من نطاق الأصل والعملة قبل الربط','Suggested cash flow tables from text. Check asset scope and currency before linking')} · {source.tables.length}</p>}
  {source?.tables.map((a,i)=>{
   const ref=a.amountRef;
   const id=source.cells.findIndex(c=>c.ref===ref);
   const peer=item.cells?.peer?.ref===ref,linked=item.cells?.amount?.ref===ref;
   return <details className="my-2 rounded border p-2" data-proposal={i} key={ref}>
    <summary>{t('جدول','Table')} {i+1} · {a.date||'—'} · {fmt(a.amount)} {t('ريال','SAR')}</summary>
    <p>{t('الخصم','Discount')} {a.discount}% · {t('عائد التخارج','Exit yield')} {a.cap}% · {t('صافي التخارج','Net exit')} {fmt(a.terminal)}</p>
    <div className="grid gap-2 my-2 lg:grid-cols-2">{a.net.map((v,j)=><div key={j} className="rounded border border-slate-600 p-2">
     <strong>{t('السنة','Year')} {j+a.start}</strong>
     <dl>{[[a.estimated?t('إيجار تقديري','Estimated rent'):t('الإجمالي','Gross'),a.gross[j]],
      [t('المصروفات','Expenses'),a.expenses?.[j]],[t('الصافي','Net'),v]].map(([label,n])=>
      <div key={label} className="flex flex-wrap justify-between gap-x-2"><dt>{label}</dt>
       <dd dir="ltr">{n==null?'—':fmt(n)}</dd></div>)}</dl>
    </div>)}</div>
    <p>{t('الشرطة تعني أن المصروفات غير مكتملة. افحص صورة القيمة المنشورة ثم انقلها قبل الربط.','A dash indicates incomplete cost data. Check and apply the reported value image before linking.')}</p>
    <button type="button" className={button} disabled={busy||id<0} onClick={()=>pick(id)}>{t('اختيار خلية القيمة','Select value cell')}</button>
    <button type="button" data-link-table="" className={button} disabled={busy||!a.date||a.date!==item.date||(!linked&&!(peer&&item.table))}
     onClick={()=>save(linked?{...item,table:a}:{...item,otherTable:a})}>
     {t('راجعت النطاق، اربط للمراجعة فقط','Scope checked, link for review only')}</button>
   </details>;
  })}
  {cross&&<div data-linked-table="" className="my-2 border p-2">
   <h5>{t('فروق أول عمود عن ملف الحيازة بالريال','First column less holding inputs in SAR')}</h5>
   <p>{cross.table.date} · {fmt(cross.table.amount)} {t('ريال','SAR')}</p>
   {cross.gaps&&metrics(cross.gaps)}
   {cross.gaps?.due==null&&<p>{t('مقارنة التحصيل تتطلب بداية في السنة الأولى واثني عشر شهرًا مرصودًا.','Collections comparison needs year one and twelve observed months.')}</p>}
   {cross.differences&&<p>{t('الإجمالي ناقص المصروفات والصافي حسب السنة','Gross less expenses and net by year')} · {cross.differences.map(n=>fmt(n)).join(' / ')}</p>}
   {cross.bridge&&<><h5>{t('التقييم الثاني ناقص الأول، بتغيير الدخل ثم التخارج ثم الخصم','Second minus first, varying income then exit then discount')}</h5>
    {metrics(cross.bridge,true)}</>}
   <button type="button" className="underline" onClick={()=>save({...item,table:null,otherTable:null})}>{t('فك ربط الجداول','Unlink tables')}</button>
  </div>}
 </section>;
}
