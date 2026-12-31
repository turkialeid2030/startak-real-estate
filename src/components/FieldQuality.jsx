import React,{useRef,useState} from 'react';
const {fieldSummary}=require('../market/field-summary');

export function FieldQuality({t,review,market}){
 const [s,set]=useState(null);
 const token=useRef(0);
 function clear(){token.current++;set(null);}
 async function read(event){
  const f=event.target.files?.[0];
  event.target.value='';
  clear();
  if(!f)return;
  const id=token.current;
  try{
   if(f.size>16384)throw Error();
   const result=fieldSummary(JSON.parse(await f.text()));
   if(id===token.current)set(result);
  }catch{if(id===token.current)set(false);}
 }
 const evidence=review.evidence;
 const next=!review.bounds?t('النطاق معلّق. عالج النواقص الموضحة أعلاه.','Range withheld. Resolve the gaps above.'):
  review.risks.length?t('راجع إشارات الخطر قبل مقارنة البدائل.','Review risk flags before comparing alternatives.'):
  t('النطاق متاح للدراسة فقط. راجع سقف كل بديل وموانعه.','Research range available. Check each scenario’s ceiling and holds.');
 return <section data-field-quality="" className="mt-3 rounded-lg border border-slate-500 p-3 space-y-2 break-words">
  <h5 className="font-bold">{t('مركز جودة التقييم والقرار','Valuation and decision quality')}</h5>
  <p>{next}</p>
  <p>{t('مقارنات موثقة حسب الإدخال','Sales documented by user')} <bdi>{market.supported} / {market.count}</bdi> · {evidence.collection==='observed'?t('رصد سنة مدخل','Year entered'):t('الرصد السنوي غير مكتمل','Incomplete annual observations')}</p>
  <details>
   <summary className="cursor-pointer py-2">{t('قياس العينة المستقلة','Independent sample metrics')}</summary>
   <p>{t('اختر ملخص المراجع فقط. يُقرأ محليًا دون حفظ. لا تدخل سجلات الصفقات.','Select only the reviewer summary. Read locally without saving. Do not select transaction records.')}</p>
   <label className="block my-2">metrics.json<input type="file" accept=".json" className="block w-full min-w-0" onChange={read}/></label>
   <div role="status">{s===false?t('تعذر التحقق من بنية الملخص أو اتساق الأعداد.','Invalid summary format or inconsistent counts.'):!s?t('لم يُحمّل قياس. دقة السوق غير مثبتة.','No measurement loaded. Market accuracy unverified.'):null}</div>
   {s&&<><Sample s={s} t={t}/><button type="button" className="border rounded p-2" onClick={clear}>{t('مسح الملخص','Clear summary')}</button></>}
  </details>
 </section>;
}

export function Sample({s,t,linked=false}){
 const head=typeof __STARTAK_BUILD_METADATA__==='undefined'?null:__STARTAK_BUILD_METADATA__.sourceCommit;
 const {metrics:m,direction:d,intervals:i,segment:g}=s;
 const assetNames=new Map([
  ['APARTMENT',t('شقة','Apartment')],['VILLA',t('فيلا','Villa')],
  ['RESIDENTIAL_LAND',t('أرض سكنية','Residential land')],['RESIDENTIAL_BUILDING',t('عمارة سكنية','Residential building')]
 ]);
 const fmt=new Intl.NumberFormat(t('ar-SA','en'),{maximumFractionDigits:2});
 const pct=n=>n==null?'—':fmt.format(n)+'%';
 const band=b=>b?pct(b.lowPct)+' – '+pct(b.highPct):'—';
 const groups=items=><span className="flex flex-wrap justify-end gap-x-3 gap-y-1" dir={t('rtl','ltr')}>
  {items.map(([name,value])=><span key={name}>{name} <bdi dir="ltr">{value}</bdi></span>)}
 </span>;
 const targets=[
  ['coverage',t('التغطية','Coverage'),'≥ 90%'],['mean',t('متوسط الخطأ النسبي المطلق','MAPE'),'≤ 10%'],
  ['median',t('وسيط الخطأ النسبي المطلق','Median APE'),'≤ 7%'],['within10',t('ضمن 10%','Within 10%'),'≥ 80%'],
  ['within20',t('ضمن 20%','Within 20%'),'≥ 90%']
 ];
 const rows=[
  [t('تقديرات نقطية من 100','Point estimates out of 100'),s.coveragePct],
  [t('أسباب الامتناع','Reasons for abstention'),groups([[t('نقص','Missing'),s.exclusions.INSUFFICIENT??0],
   [t('تعارض','Conflict'),s.exclusions.CONFLICT??0],[t('تشتت','Dispersion'),s.exclusions.DISPERSION??0]])],
  [t('متوسط الخطأ المطلق النسبي','Mean absolute percentage error'),pct(m?.mapePct)],
  [t('وسيط الخطأ المطلق النسبي','Median absolute percentage error'),pct(m?.medianApePct)],
  [t('الانحياز الموقّع','Signed bias'),pct(s.biasPct)],
  [t('اتجاه التقدير','Estimate direction'),groups([[t('أعلى','Over'),d.over],[t('أقل','Under'),d.under],[t('مطابق','Exact'),d.exact]])],
  [t('ضمن 10% من التقديرات','Within 10% of actual'),m?m.within10Count+' / '+m.count:'—'],
  [t('ضمن 20% من التقديرات','Within 20% of actual'),m?s.within20Count+' / '+m.count:'—'],
  [t('متوسط الخطأ المطلق بالريال','Mean absolute error in SAR'),m?fmt.format(m.maeSar):'—'],
  [t('فاصل ويلسون لنسبة التقديرات ضمن 10%','Wilson interval for share within 10%'),band(s.within10Wilson95)],
  [t('نطاقات متاحة من 100','Ranges out of 100'),i.count],
  [t('التنفيذ داخل النطاق','Inside range'),i.count?i.hits+' / '+i.count+' · '+pct(i.hitPct):'—'],
  [t('فاصل ويلسون لإصابة النطاق','Wilson interval for range hits'),band(i.hitWilson95)],
  [t('التنفيذ دون النطاق / فوقه','Below / above range'),i.count?i.below+' / '+i.above:'—'],
  [t('متوسط العرض نسبة للتنفيذ','Mean width relative to sale'),pct(i.meanWidthPctOfActual)]
 ];
 if(s.trial){
  const k=s.trial;
  rows.push([t('تغيّر درجة النطاق بالريال','Range score change in SAR'),fmt.format(k.scoreChangeSar)],
   [t('الإصابة بعد توسيع النطاق','Hits after expansion'),k.calibrated.hits+' / '+i.count+' · '+pct(k.calibrated.hitPct)],
   [t('متوسط العرض بعد المعايرة','Mean calibrated width'),pct(k.calibrated.meanWidthPctOfActual)],
   [t('درجة النطاق بالريال، الأقل أفضل','Range score in SAR, lower is better'),
    groups([[t('قبل','Before'),fmt.format(k.originalScoreSar)],[t('بعد','After'),fmt.format(k.calibratedScoreSar)]])]);
 }
 return <div data-field-summary="" className="px-1 py-2 text-sm leading-6">
  <strong data-summary-origin="">{linked?t('ملخص مرتبط بدفعة المتابعة، غير معتمد','Linked follow-up summary, unverified'):t('عينة منفصلة غير معتمدة','Separate unverified sample')}</strong>
  {s.head!==head&&<p role="alert" className="text-amber-200">{t('لم يتطابق إصدار الملخص مع إصدار التطبيق. للرجوع التاريخي فقط.','Summary revision not matched to this build. Historical reference only.')}</p>}
  {s.targets&&<div data-research-targets="" className="my-3 rounded-lg bg-slate-800 p-3 text-sm text-slate-100">
   <p className="mb-2 font-bold">{t('أهداف البحث المتحققة','Research targets met')} <bdi dir="ltr">{Object.values(s.targets).filter(Boolean).length} / 5</bdi></p>
   {targets.map(([key,label,threshold])=><div key={key} data-target={key} className="flex flex-wrap justify-between gap-1 py-1">
    <span>{label} <bdi dir="ltr">{threshold}</bdi></span>
    <span className={s.targets[key]?'text-teal-200':'text-amber-200'}>{s.targets[key]?t('تحقق','Met'):t('لم يتحقق','Unmet')}</span>
   </div>)}
  </div>}
  <p data-user-content translate="no">{[g.city,g.district,assetNames.get(g.assetType)||g.assetType,g.rightType==='FULL_OWNERSHIP'?t('ملكية كاملة','Full ownership'):g.rightType].join(' · ')}</p>
  <p>{t('إصدار العينة','Sample revision')} <code dir="ltr" translate="no">{s.head.slice(0,12)}</code></p>
  <p>{t('تحقق من تطابق الشريحة والإصدار لدى المراجع. لا يغيّر الملخص قيمة العقار أو سقف الشراء.','Verify segment and revision with the reviewer. This summary cannot change value or purchase limits.')}</p>
  <dl>{rows.map(([label,v])=><div key={label} className="flex flex-wrap justify-between gap-1 border-b border-slate-600 py-2"><dt>{label}</dt><dd dir="ltr">{v}</dd></div>)}</dl>
  <p>{t('الانحياز الموجب يعني مبالغة في المتوسط. اتساع النطاق قد يرفع الإصابة. فواصل 95% تصف النسب عند استقلال الصفقات ولا تضمن سعر العقار.','Positive bias means average overvaluation. Wider ranges can raise hit rates. The 95% intervals describe proportions assuming independent sales, without guaranteeing a price.')}</p>
 </div>;
}
