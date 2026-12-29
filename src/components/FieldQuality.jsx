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
 const rows=[
  [t('تقديرات نقطية من 100','Point estimates out of 100'),s.coveragePct],
  [t('امتناع لنقص البيانات / تعارض / تشتت','Missing / conflicting / dispersed'),['INSUFFICIENT','CONFLICT','DISPERSION'].map(k=>s.exclusions[k]??0).join(' / ')],
  [t('متوسط الخطأ المطلق النسبي','Mean absolute percentage error'),pct(m?.mapePct)],
  [t('وسيط الخطأ المطلق النسبي','Median absolute percentage error'),pct(m?.medianApePct)],
  [t('الانحياز الموقّع','Signed bias'),pct(s.biasPct)],
  [t('أعلى / أقل / مطابق','Over / under / exact'),[d.over,d.under,d.exact].join(' / ')],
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
   [t('درجة النطاق بالريال قبل المعايرة ثم بعدها، الأقل أفضل','Range score in SAR before and after, lower is better'),fmt.format(k.originalScoreSar)+' / '+fmt.format(k.calibratedScoreSar)]);
 }
 return <div data-field-summary="">
  <strong data-summary-origin="">{linked?t('ملخص مرتبط بدفعة المتابعة، غير معتمد','Linked follow-up summary, unverified'):t('عينة منفصلة غير معتمدة','Separate unverified sample')}</strong>
  {s.head!==head&&<p role="alert" className="text-amber-200">{t('لم يتطابق إصدار الملخص مع إصدار التطبيق. للرجوع التاريخي فقط.','Summary revision not matched to this build. Historical reference only.')}</p>}
  {s.targets&&<p data-research-targets="" className="mt-2 text-sm">{t('أهداف البحث المتحققة','Research targets met')} <bdi>{Object.values(s.targets).filter(Boolean).length} / 5</bdi> · {t('تغطية 90% فأكثر، متوسط خطأ حتى 10% ووسيط حتى 7%، و80% من التقديرات ضمن 10% و90% ضمن 20%.','At least 90% coverage, mean error at most 10%, median at most 7%, and at least 80% within 10% and 90% within 20%.')}</p>}
  <p data-user-content translate="no">{[g.city,g.district,assetNames.get(g.assetType)||g.assetType,g.rightType==='FULL_OWNERSHIP'?t('ملكية كاملة','Full ownership'):g.rightType].join(' · ')}</p>
  <p>{t('إصدار العينة','Sample revision')} <code dir="ltr" translate="no">{s.head.slice(0,12)}</code></p>
  <p>{t('تحقق من تطابق الشريحة والإصدار لدى المراجع. لا يغيّر الملخص قيمة العقار أو سقف الشراء.','Verify segment and revision with the reviewer. This summary cannot change value or purchase limits.')}</p>
  <dl>{rows.map(([label,v])=><div key={label} className="flex flex-wrap justify-between gap-1 border-b border-slate-600 py-2"><dt>{label}</dt><dd dir="ltr">{v}</dd></div>)}</dl>
  <p>{t('الانحياز الموجب يعني مبالغة في المتوسط. اتساع النطاق قد يرفع الإصابة. فواصل 95% تصف النسب عند استقلال الصفقات ولا تضمن سعر العقار.','Positive bias means average overvaluation. Wider ranges can raise hit rates. The 95% intervals describe proportions assuming independent sales, without guaranteeing a price.')}</p>
 </div>;
}
