import React,{useState} from 'react';

export default function TreeReview({review,en}){
 const [filter,change]=useState('');
 const [joint,setJoint]=useState(false);
 const t=(ar,eng)=>en?eng:ar;
 const pct=n=>n==null?'—':new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(n)+'%';
 const labels={city:t('مدينة','City'),district:t('حي','District'),class:t('تصنيف','Class'),type:t('نوع','Type')};
 const groups=(joint?review.cells:review.segments).filter(s=>s.path.join(' ').toLowerCase().includes(filter.trim().toLowerCase()));
 return <details data-testid="tree-review" className="my-3 rounded-lg bg-slate-900 p-3">
 <summary className="cursor-pointer font-bold text-teal-200">{t('شجرة القرار ونطاقات التقدير','Decision tree and prediction intervals')}</summary>
 <p className="my-2">{t('اختبار منفصل. أربعة أشهر للتدريب، وشهر لتصحيح الانحياز المحلي، وشهر لضبط النطاق. قارن الطرق داخل هذا الجدول فقط.','Separate test. Four months for fitting, one for local bias and one for interval calibration. Compare methods within this table only.')}</p>
 <p>{t('تقديرات','Estimates')} {review.count} · {t('امتناع','Abstentions')} {review.abstained} · {t('نطاقات','Intervals')} {review.intervals}</p>
 <p>{t('التغطية الفعلية لهدف ٩٠٪','Observed coverage against 90% target')} {pct(review.coveragePct)} · {t('وسيط عرض النطاق نسبة إلى التقدير','Median width relative to estimate')} {pct(review.medianWidthPct)}</p>
 <p>{t('النطاقات تخص الشجرة المصححة فقط. يستخدم مرجع الستة أشهر ومقارن المساحة الفترة السابقة كاملة. تشترط الشريحة الضيقة خمس صفقات وإلا يعود المقارن إلى مرجع الستة أشهر.','Intervals apply only to the adjusted tree. Six-month median and area peers use all prior six months. Narrow bands need five sales, otherwise the six-month median applies.')}</p>
 <p data-testid="area-pattern">{t('اختبار بحثي يستخدم خمسة أنماط مختلفة على الأقل في شريحة المساحة، ثم وسيط الأنماط العام للشريحة الأصلية عند نقصها. عدد التقديرات الضيقة','Research only. Five distinct patterns required per narrow area band, otherwise use the parent pattern estimate. Narrow estimates')} {review.areaPatternCount} · {t('ضمن 10%','Within 10%')} {pct(review.areaPattern?.within10Pct)} · {t('ضمن 20%','Within 20%')} {pct(review.areaPattern?.within20Pct)}</p>
 <p data-testid="area-coverage">{t('تقديرات ضمن الشريحة الضيقة','Narrow-band estimates')} {review.fineAreaCount} / {review.count} · {t('ضمن هامش عشرة بالمئة لمقارن المساحة','Area peers within 10%')} {pct(review.areaPeer?.within10Pct)}</p>
 <p data-testid="pattern-review">{t('اختبار حساسية على ستة أشهر. الصفوف الإضافية المتطابقة في التاريخ والمساحة والسعر داخل المجموعة','Six-month sensitivity. Additional rows sharing date, area and price within group')} {review.repeatedTrainingRows} · {t('يُحتسب كل نمط مرة واحدة دون حذف صفقات. عند غياب خمسة أنماط يُستخدم وسيط الستة أشهر. عدد حالات الرجوع','Each pattern receives one vote without removing sales. Under five patterns the six-month median applies. Fallback count')} {review.patternFallback}</p>
 <p data-testid="same-area">{t('عند توفر خمسة أنماط سابقة للمساحة نفسها نستخدم وسيطها، وإلا نعود إلى أنماط المساحة السابقة. عدد المطابقات','Five prior patterns at the recorded area are required, otherwise the area pattern estimate applies. Exact matches')} {review.sameAreaCount} / {review.count} · {t('ضمن 10%','Within 10%')} {pct(review.sameArea?.within10Pct)} · {t('ضمن 20%','Within 20%')} {pct(review.sameArea?.within20Pct)}</p>
 <p>{t('دخلت هامش 10% مقارنة بأنماط المساحة','Entered 10% band versus area patterns')} {review.gained10} · {t('خرجت منه','Left band')} {review.lost10}</p>
 <p data-testid="guarded-area">{t('اختيار مشروط بنتائج الشهر السابق للمدينة والتصنيف والنوع. يلزم 30 نمطًا مختلفًا وتحسن هامش 10% دون تراجع هامش 20%. عدد مرات استخدام المطابقة','Prior-month screening by city, class and type requires 30 distinct patterns, improved 10% accuracy and no decline at 20%. Exact matches used')} {review.guardedCount} · {t('ضمن 10%','Within 10%')} {pct(review.guarded?.within10Pct)} · {t('ضمن 20%','Within 20%')} {pct(review.guarded?.within20Pct)}</p>
 <label className="block my-3">{t('بحث في المنطقة والمدينة والحي والتصنيف','Search region, city, district or class')}
 <input className="block w-full rounded bg-slate-800 p-2" maxLength={80} value={filter} onChange={e=>change(e.target.value)}/></label>
 <p>{t('وسيط الخطأ النسبي المطلق لكل طريقة. تعرض الشرائح من ثلاثين تقديرًا، والتغطية من ثلاثين نطاقًا. لا تثبت التغطية التاريخية دقة عقار بعينه.','Median absolute percentage errors. Slices need 30 estimates and coverage needs 30 intervals. Historical coverage does not establish individual accuracy.')}</p>
 <label className="block my-2"><input type="checkbox" data-testid="joint-market" checked={joint} onChange={e=>setJoint(e.target.checked)}/> {t('قارن حسب المدينة والحي والتصنيف والنوع والمساحة معًا','Compare by city, district, class, type and area together')}</label>
 {joint?<div className="max-h-80 overflow-auto" data-testid="joint-results">
 <p>{t('حد المساحة الأدنى مشمول والأعلى غير مشمول. الفرق بعدد التقديرات داخل هامش 10% مقارنة بأنماط المساحة.','Area range includes the lower bound only. Change counts estimates within 10% relative to area patterns.')}</p>
 <table className="w-full text-center">
 <thead className="sticky top-0 bg-slate-800"><tr>
 {[t('الشريحة','Market'),t('المساحة م²','Area m²'),t('المقاسة','Scored'),t('المطابقة','Exact'),t('السابق ضمن 10%','Prior within 10%'),t('الجديد ضمن 10%','New within 10%'),t('الفرق','Change'),t('الجديد ضمن 20%','New within 20%'),t('وسيط الخطأ الجديد','New median error'),t('المشروط ضمن 10%','Screened within 10%'),t('المشروط ضمن 20%','Screened within 20%')].map(v=><th key={v} className="p-2">{v}</th>)}
 </tr></thead>
 <tbody>{groups.map((r,i)=><tr key={i} className="border-t border-slate-700">
 <th className="p-2 text-start">{r.path.map(x=>x||t('نوع غير مسجل','Type unavailable')).join(' / ')}</th>
 <td dir="ltr">{r.areaFrom} – {r.areaTo}</td><td>{r.count}</td><td>{r.sameAreaCount}</td>
 <td>{pct(r.areaPattern.within10Pct)}</td><td>{pct(r.sameArea.within10Pct)}</td><td dir="ltr">{r.gained10-r.lost10}</td>
 <td>{pct(r.sameArea.within20Pct)}</td><td>{pct(r.sameArea.medianApePct)}</td><td>{pct(r.guarded.within10Pct)}</td><td>{pct(r.guarded.within20Pct)}</td></tr>)}</tbody>
 </table>
 {!groups.length&&<p>{t('لا توجد شرائح مطابقة تضم ثلاثين تقديرًا على الأقل.','No matching cells with at least 30 estimates.')}</p>}
 </div>:<div className="max-h-80 overflow-auto"><table className="w-full text-center">
 <thead className="sticky top-0 bg-slate-800"><tr>
 {[t('السوق','Market'),t('العدد','Count'),t('الوسيط','Median'),t('الشجرة','Tree'),t('بعد التصحيح','Adjusted'),t('الاختيار المحلي','Local selection'),t('وسيط ستة أشهر','Six-month median'),t('مقارن المساحة','Area peers'),t('عدد الشريحة الضيقة','Narrow count'),t('وسيط الأنماط','Pattern median'),t('أنماط المساحة','Area patterns'),t('النطاقات','Intervals'),t('التغطية','Coverage')].map(v=><th key={v} className="p-2">{v}</th>)}
 </tr></thead><tbody>
 {[review,...groups].map((r,i)=><tr key={i} className="border-t border-slate-700">
 <th className="p-2 text-start">{i?labels[r.level]+' · '+r.path.join(' / '):t('كامل العينة','All')}</th>
 <td>{r.count}</td><td>{pct(r.baseline?.medianApePct)}</td><td>{pct(r.tree?.medianApePct)}</td>
 <td>{pct(r.adjusted?.medianApePct)}</td><td>{pct(r.selected?.medianApePct)}</td><td>{pct(r.sixMonth?.medianApePct)}</td>
 <td>{pct(r.areaPeer?.medianApePct)}</td><td>{r.fineAreaCount}</td><td>{pct(r.patternMedian?.medianApePct)}</td><td>{pct(r.areaPattern?.medianApePct)}</td><td>{r.intervals}</td><td>{pct(r.coveragePct)}</td></tr>)}
 </tbody></table></div>}</details>;
}
