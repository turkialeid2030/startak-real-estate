import ProspectiveLab from './ProspectiveLab.jsx';
import AcademyStudy from './AcademyStudy.jsx';
import React,{useState,useRef,useLayoutEffect,useMemo} from 'react';
const {blank,assess,matters}=require('../lifecycle/review');
const {investment}=require('../lifecycle/investment');
const {assets}=require('../lifecycle/assets');
const {weights,clauses,partner}=require('../lifecycle/partnership');
const {specialists}=require('../ai/specialists');
const {lifecycleDraft}=require('../engines/financial/monthly-draft');
const storage=require('../storage/browser-local-storage-provider');
const field='block w-full min-w-0 rounded-lg bg-slate-800 p-2 text-slate-100';
const grid='grid gap-3 sm:grid-cols-2 lg:grid-cols-3 my-4';
const button='rounded-lg bg-teal-800 p-2 disabled:opacity-50';
const inputs=[
 ['price','سعر الشراء أو الأرض','Purchase or land price'],['works','التحسين الفوري أو البناء','Immediate works'],['purchaseFees','رسوم الشراء والفحص','Purchase and inspection fees'],['other','تكاليف أخرى مفصلة','Other itemized costs'],['total','التكلفة المعلنة','Declared cost'],['sales','مبيعات اختبار التطوير','Stress case sales'],['salesDrop','انخفاض البيع %','Sales decline %'],['overrun','زيادة تكلفة الأعمال %','Works overrun %'],
 ['rent','الإيجار السنوي','Annual rent'],['occupancy','الإشغال %','Occupancy %'],['collection','التحصيل من المشغول %','Collection on leased rent %'],['expenses','التشغيل السنوي','Annual operating expenses'],['reserve','احتياطي سنوي ثابت','Flat annual reserve'],['rentGrowth','نمو الدخل %','Income growth %'],['expenseGrowth','نمو المصاريف %','Expense growth %'],
 ['leverage','نسبة التمويل %','Loan share %'],['interest','معدل التمويل الاسمي %','Nominal borrowing rate %'],['tenor','أجل القرض بالسنوات','Loan years'],['years','مدة الحيازة بالسنوات من ١ إلى ١٠','Holding years 1 to 10'],['discount','خصم المشروع %','Project discount %'],['equityDiscount','خصم الملكية %','Equity discount %'],['exitFee','تكاليف البيع %','Sale costs %'],['exitCap','رسملة التخارج %','Exit cap %'],['valueGrowth','نمو السعر السنوي %','Annual price growth %']
];
const operating=[['area','المساحة التأجيرية بالمتر المربع','Rentable area in square metres'],['cap','الرسملة الحالية %','Current cap %'],['targetCap','الرسملة المستهدفة %','Target cap %'],['targetNoi','صافي التشغيل المستهدف','Target annual NOI'],['targetOccupancy','الإشغال المستهدف %','Target occupancy %'],['downtime','خسارة التعطل لمرة واحدة','One-time disruption loss'],['improvement','تكلفة مبادرة التحسين','Improvement budget'],['increment','صافي الدخل السنوي الإضافي','Annual NOI uplift']];
const terms=[['ownerCapital','قيمة مساهمة المالك','Owner capital'],['developerCapital','قيمة مساهمة المطور','Developer capital'],['ownership','ملكية المالك %','Owner equity %'],['votes','تصويت المالك %','Owner votes %'],['ownerProfit','حصة المالك من الفائض %','Owner residual share %'],['cash','نقد متاح قبل الالتزامات','Cash before claims'],['claims','التزامات قبل التوزيع','Senior claims'],['retained','احتجاز نقدي','Cash retained'],['duration','مدة الاستثمار بالأشهر','Investment months']];
const labels='الأطراف|الغرض|المساهمات|تقييم الحصص|الملكية|التمويل|التوزيع والخسائر|الإدارة|الصلاحيات|تعارض المصالح|التقارير|التعثر|الإخلال|تعطل القرار|التخارج|تقييم التخارج|حقوق البيع|النزاع|السرية|الإنهاء|الملاءة|الفحص الفني|الفحص القانوني|السمعة|السوق|التراخيص|أفضل استخدام|الشروط|الموازنة|الدخل'.split('|');
const reasons=require('../lifecycle/hold-labels');
function attempt(fn){try{return fn();}catch{return null;}}
export default function LifecycleReview({en,linkedCase}){
 const t=(a,b)=>en?b:a;
 const [x,set]=useState(()=>blank(linkedCase?.caseId||'local'));
 const [password,secret]=useState(''),[busy,lock]=useState(false),[overwrite,allow]=useState(false),[notice,say]=useState('');
 const revision=useRef(0);
 useLayoutEffect(()=>()=>{revision.current++;},[]);
 function update(patch){revision.current++;say('');set({...x,...patch});}
 const study=useMemo(()=>attempt(()=>investment(x)),[x]);
 const asset=useMemo(()=>study&&attempt(()=>assets(x,study)),[study,x]);
 const deal=useMemo(()=>study&&attempt(()=>partner(x,study)),[study,x]);
 const packet=useMemo(()=>study&&asset&&deal&&attempt(()=>assess(x,x.caseId)),[study,asset,deal,x]);
 const exchange=useMemo(()=>packet&&attempt(()=>require('../lifecycle/portfolio').portfolio([x],x.caseId)),[packet,x]);
 const fmt=v=>Number.isFinite(v)?new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(v):'—';
 const show=(a,b,v)=> <div className="rounded-lg bg-slate-800 p-3">{t(a,b)}<strong className="block text-lg text-teal-200" dir="ltr">{typeof v==='string'?v:fmt(v)}</strong></div>;
 const pc=v=>Number.isFinite(v)?fmt(v*100)+'%':'—';
 function control([id,a,b,type='number'],obj=x,write=update){
  return <label key={id} className="min-w-0">{t(a,b)}<input data-life-field={id} className={field} type={type} maxLength={250} step="any" value={obj[id]??''} onChange={e=>write({[id]:type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value})}/></label>;
 }
 function select(id,a,b,keys,ar,eng){
  return <label>{t(a,b)}<select className={field} data-life-field={id} value={x[id]??(id==='scenario'?'development':id==='cashBasis'?'independent':'')} onChange={e=>{const v=e.target.value;
   update({[id]:v,...(id==='card'?{evidence:Object.fromEntries(Object.entries(x.evidence).filter(([k])=>!k.startsWith('score'))),scores:Array(weights[v].length).fill(null)}:{})});}}>
   {keys.map((k,i)=><option key={k} value={k}>{t(ar[i],eng[i])}</option>)}</select></label>;
 }
 function list(name,fields,empty){
  return <div>{x[name].map((r,i)=><div key={i} className={grid}>
   {fields.map(f=>control(f,r,patch=>update({[name]:x[name].map((a,j)=>i===j?{...r,...patch}:a)})))}
   <button type="button" onClick={()=>update({[name]:x[name].filter((_,j)=>i!==j)})}>{t('إزالة الصف','Remove row')} {i+1}</button>
  </div>)}<button type="button" className={button} onClick={()=>update({[name]:[...x[name],empty]})}>{name==='leases'?t('إضافة عقد','Add lease'):t('إضافة خطر','Add risk')}</button></div>;
 }
 function download(data,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 async function persist(action){
  const token=++revision.current;lock(true);say('');
  try{
   const value=await lifecycleDraft({action,linkedCase,storage,passphrase:password,draft:x,overwrite,confirmed:true,isCurrent:()=>token===revision.current});
   if(token!==revision.current)return;
   if(action==='load')set(value);
   say(action==='load'?t('استعيدت الدراسة','Study restored'):t('حفظ مشفر محليًا','Encrypted locally'));
  }catch{say(t('تحقق من الصفقة وعبارة المرور وإذن الاستبدال','Check deal, passphrase and overwrite consent'));}
  finally{lock(false);secret('');allow(false);}
 }
 const criteria=x.card==='combined'?['الملاءة','الخبرة','التنفيذ','السمعة والحوكمة','التمويل','السوق','التوافق']:['الملاءة','الخبرة','التنفيذ','السمعة','الحوكمة','التمويل','التوافق','السوق'];
 const english=x.card==='combined'?['Solvency','Experience','Delivery','Reputation and governance','Funding','Market','Alignment']:['Solvency','Experience','Delivery','Reputation','Governance','Funding','Alignment','Market'];
 return <details data-lifecycle="" className="rounded-2xl border border-teal-700 bg-slate-900 p-4 text-slate-100">
 <summary className="cursor-pointer text-lg font-bold text-teal-200">{t('دراسة الاستثمار وإدارة الأصل والشراكة','Investment, asset and partnership review')}</summary>
 <fieldset disabled={busy} className="min-w-0 space-y-4">
 <p className="my-3 text-amber-200">{t('مراجعة محلية بالريال قبل الضرائب. أدخل النسب بالمئة والأصفار صراحة. لا تصدر موافقة أو تنفذ توزيعًا.','Local pre-tax SAR review. Enter percentages and explicit zeros. No approval or payment.')}</p>
 <div className={grid}>{control(['propertyRef','مرجع الأصل','Asset reference','text'])}{control(['asOf','تاريخ القياس','As of','date'])}</div>
 <ProspectiveLab key={"follow-"+JSON.stringify([x.caseId,x.propertyRef,x.asOf])} caseId={x.caseId} propertyRef={x.propertyRef} asOf={x.asOf} en={en}/>
 <AcademyStudy key={JSON.stringify([x.caseId,x.propertyRef,x.asOf])} record={x} {...{study,asset,deal,packet,en,fmt,download}}/>
 <details><summary>{t('١ • الاستثمار والتمويل والتخارج','1 · Investment, financing and exit')}</summary>
 <div className={grid}>
 {select('rentBasis','أساس الإيجار','Rent basis',['contract','potential'],['تعاقدي للمشغول','محتمل لكامل المساحة'],['Contracted','Full potential'])}
 {select('loanBasis','أساس القرض','Loan basis',['price','cost'],['سعر الشراء','إجمالي التكلفة'],['Price','Total cost'])}
 {select('exitMethod','طريقة البيع','Exit method',['income','growth'],['رسملة الدخل المستقبلي','نمو السعر'],['Forward NOI','Price growth'])}
 {select('scenario','نطاق القرار','Decision scope',['development','hold'],['حيازة واختبار تطوير','حيازة فقط'],['Hold with development stress','Hold only'])}
 {inputs.filter(([id])=>x.scenario!=='hold'||!['sales','salesDrop','overrun'].includes(id)).map(f=>control(f))}</div>
 {study?<><div className={grid}>
 {show('فرق التكلفة','Cost discrepancy',study.bridge.variance)}{show('القرض','Principal',study.loan)}{show('الدين عند البيع','Exit debt',study.balance)}
 {show('صافي قيمة المشروع الحالية','Project NPV',study.projectReturn.npv)}{show('عائد المشروع السنوي','Annual project IRR',pc(study.projectReturn.annualIrr))}
 {show('صافي قيمة الملكية الحالية','Equity NPV',study.equityReturn.npv)}{show('عائد الملكية السنوي','Annual equity IRR',pc(study.equityReturn.annualIrr))}
 {show('صافي البيع قبل الدين','Net sale before debt',study.net)}
 {show('عجز سداد الدين عند البيع','Exit funding gap',study.exitGap)}
 {show('تدفق الملكية في الشهر الأخير','Final equity cash flow',study.finalEquity)}
 {show('قيمة الرسملة','Capitalized sale',study.byIncome)}{show('قيمة النمو البديلة','Growth alternative',study.byGrowth)}
 </div>
 {study.annual.map(a=><p key={a.year}>{t('السنة','Year')} {a.year} · {t('صافي التشغيل','NOI')} {fmt(a.noi)} · {t('تغطية الدين قبل وبعد الاحتياطي','DSCR before and after reserve')} {fmt(a.dscr)} / {fmt(a.afterReserve)}</p>)}
 {study.bridge.cases.length>0&&<h4>{t('اختبار تطوير منفصل عن تدفقات الحيازة','Development sensitivity separate from hold flows')}</h4>}
 {study.bridge.cases.map((r,i)=><p key={i}>{i<4?t('المعلن','Declared'):t('المفصل','Detailed')} · −{r.drop}% / +{r.rise}% · {t('ربح','Profit')} {fmt(r.profit)} · {t('هامش','Margin')} {pc(r.margin)} · {t('عائد التكلفة','ROI')} {pc(r.roi)}</p>)}</>:<p>{t('أكمل القيم وراجع المدة والدخل ومعدل التخارج.','Check amounts, tenor, income and exit assumptions.')}</p>}
 </details>
 <details><summary>{t('٢ • الأصل وتعظيم القيمة','2 · Asset and value creation')}</summary>
 <div className={grid}>{operating.map(f=>control(f))}</div>
 {list('leases',[['id','رمز العقد','Lease ID','text'],['tenant','رمز المستأجر','Tenant ID','text'],['area','المساحة','Area'],['rent','الإيجار السنوي المتعاقد','Contract rent'],['marketRent','إيجار السوق السنوي','Market rent'],['end','الانتهاء','Expiry','date']],{})}
 <p>{t('اترك الفعلي فارغًا للأشهر غير المرصودة. أدخل صافي التشغيل المخطط لكل شهر.','Leave unobserved months blank. Enter each monthly NOI plan.')}</p>
 <button type="button" className={button} disabled={!study||study.annual.length<2} onClick={()=>update({months:x.months.map((m,i)=>({...m,plan:m.plan??require('../engines/financial/precision').allocateMoney(study.annual[Math.floor(i/12)].noi,12)[i%12]}))})}>{t('تعبئة الخطة الفارغة من أول سنتين','Fill missing plans from first two years')}</button>
 {x.months.map((m,i)=><details key={i}><summary>{t('شهر','Month')} {i+1} · {fmt(m.plan)} · {t('صافي النقد','Net cash')} {fmt(asset?.months[i].net)} · {t('غير المحصل','Unpaid')} {fmt(asset?.months[i].unpaid)} · {t('الانحراف','Variance')} {fmt(asset?.months[i].variance)}</summary>
 <div className={grid}>{[['plan','المخطط','Plan'],['due','المستحق','Due'],['arrearsCollected','تحصيل متأخرات','Prior arrears collected'],['advance','مقدم محصل','Advance received'],['receipts','المحصل الإجمالي','Receipts'],['expenses','مصروفات','Expenses'],['capex','رأسمالي','Capex'],['occupied','الإشغال %','Occupied %'],['collected','التحصيل %','Collection %']].map(f=>control(f,m,p=>update({months:x.months.map((r,j)=>j===i?{...m,...p}:r)})))}</div></details>)}
 {asset?.observed&&<section className="my-3" data-testid="asset-reconciliation">
 <h4>{t('مطابقة الأشهر المرصودة داخل الحيازة','Reconciliation for reported months during hold')} · {asset.observed.count}</h4>
 <p>{t('تُستبعد الأشهر الفارغة وما بعد التخارج. القسط المجدول لا يشمل سداد الرصيد عند البيع ولا يثبت الدفع.','Excludes blank and post-exit months. Scheduled service excludes exit payoff and does not verify payment.')}</p>
 <div className={grid}>
 {show('خطة الأشهر المرصودة','Matched plan',asset.observed.plan)}
 {show('صافي التشغيل المستحق','Accrued operating income',asset.observed.accrued)}
 {show('الانحراف عن الخطة','Plan variance',asset.observed.variance)}
 {show('غير المحصل من المستحق','Unpaid current dues',asset.observed.unpaid)}
 {show('متأخرات محصلة','Prior arrears received',asset.observed.arrears)}
 {show('دفعات مقدمة','Advances',asset.observed.advance)}
 {show('إنفاق رأسمالي','Capital expenditure',asset.observed.capex)}
 {show('صافي النقد قبل التمويل','Cash before financing',asset.observed.net)}
 {show('خدمة الدين المجدولة','Scheduled service',asset.observed.service)}
 {show('التحصيل الجاري بعد المصروف والقسط دون المقدمات والمتأخرات والإنفاق الرأسمالي','Current collections after expenses and service, excluding advances, arrears and capex',asset.observed.currentAfterService)}
 <p>{t('أشهر عجز التحصيل الجاري','Current collection shortfall months')} · {asset.observed.currentShortfallMonths.join(' · ')||'—'}</p>
 {show('النقد بعد الأقساط','Cash after instalments',asset.observed.afterService)}
 {show('أشهر العجز','Shortfall months',asset.observed.shortfallMonths.join(' · ')||'—')}
 </div></section>}
 {asset?<><div className={grid}>
 {show('القيمة الحالية','Current value',asset.value)}{show('القيمة المستهدفة','Target value',asset.goal)}{show('أثر التشغيل','Operating uplift',asset.uplift)}{show('أثر تغير الرسملة','Repricing',asset.repricing)}{show('فجوة الدخل بعد الإشغال','Gap after occupancy change',asset.gap)}
 {show('صافي القيمة المضافة للمبادرة','Net initiative value',asset.netCreation)}{show('الاسترداد بالسنوات','Payback years',asset.payback)}{show('عائد التحسين','Improvement yield',pc(asset.incrementalYield))}
 {show('تركز أكبر مستأجر','Top tenant',pc(asset.concentration))}{show('السنوات المرجحة بالإيجار','Rent weighted years',asset.wale)}{show('السنوات المرجحة بالمساحة','Area weighted years',asset.walt)}</div>
 {asset.leases.map((l,i)=><p key={i}>{t('عقد','Lease')} {i+1} · {l.days} {t('يومًا، فرق السوق','days, market gap')} {fmt(l.marketGap)}</p>)}</>:<p>{t('راجع الدراسة والخطة والعقود والمساحة والتواريخ.','Check study, plan, leases, area and dates.')}</p>}
 </details>
 <details><summary>{t('٣ • الشريك وتوزيع النقد','3 · Partner and waterfall')}</summary>
 {select('card','بطاقة التقييم من مئة وتغييرها يمسح الدرجات','Scorecard out of 100, switching resets scores',['combined','separate'],['سباعية','ثمانية'],['Seven','Eight'])}
 <div className={grid}>{criteria.map((a,i)=>control([i,a+' '+weights[x.card][i]+'%',english[i]+' '+weights[x.card][i]+'%'],x.scores,p=>update({scores:x.scores.map((v,j)=>j===i?p[i]:v)})))}</div>
 <div className={grid}>{criteria.map((a,i)=>control(['score'+i,'دليل '+a,english[i]+' evidence','text'],x.evidence,p=>update({evidence:{...x.evidence,...p}})))}</div>
 {select('cashBasis','مصدر نقد الشراكة','Partnership cash basis',['independent','exit'],['نقد مستقل يحتاج مطابقة','صافي البيع بعد سداد القرض'],['Independent cash pending reconciliation','Net sale after loan payoff'])}
 {x.cashBasis==='exit'&&<p>{t('تُستخدم مدة الحيازة. لا تكرر الدين أو تكاليف البيع ضمن الالتزامات. يلزم تمويل أي عجز بصورة مستقلة.','Uses the holding term. Exclude loan payoff and sale costs from claims. Fund any gap separately.')}</p>}
 {select('method','بعد رد رأس المال','After capital return',['fixed','priority','tiered'],['ثابت','أولوية المالك','أولوية ثم حافز المطور'],['Fixed','Owner priority','Priority then promote'])}
 <div className={grid}>{terms.filter(([id])=>x.cashBasis!=='exit'||!['cash','duration'].includes(id)).map(f=>control(f))}
 {x.method!=='fixed'&&control(['preference','أولوية سنوية بسيطة %','Simple annual preference %'])}
 {x.method==='tiered'&&<>{control(['hurdle','عتبة نقدية بعد الأولوية','Cash threshold after preference'])}{control(['incentive','حافز فوق العتبة %','Promote above threshold %'])}</>}</div>
 {deal&&<div className={grid}>{show('الدرجة','Score',deal.score)}{show('فرق التمويل','Capital difference',deal.fundingDifference)}{show('نقد قبل الالتزامات الأخرى','Cash before other claims',deal.cash)}{show('المتاح التقديري','Estimated available',deal.available)}{show('أولوية غير مدفوعة','Unpaid preference',deal.unpaidPreference)}{show('رأس مال غير مسترد','Unrecovered',deal.unrecovered)}{show('الأولوية المدفوعة','Priority',deal.priority)}{show('الحافز','Promote',deal.promote)}{show('إجمالي المالك','Owner payout',deal.ownerPaid)}{show('إجمالي المطور','Developer payout',deal.developerPaid)}</div>}
 </details>
 <details><summary>{t('٤ • الحوكمة ومذكرة اللجنة','4 · Governance and committee memo')}</summary>
 <p>{t('أدخل مراجع الأدلة دون أسرار أو بيانات شخصية.','Enter evidence references without secrets or personal data.')}</p>
 <div className={grid}>{[...clauses,'financial','technical','legal','reputation','market','permits','alternatives','terms','budget','incomeSource'].map((k,i)=>control([k,labels[i],k,'text'],x.evidence,p=>update({evidence:{...x.evidence,...p}})))}</div>
 {list('risks',[['name','الخطر','Risk','text'],['owner','المسؤول','Owner','text'],['remedy','المعالجة','Mitigation','text'],['due','الموعد','Due','date'],['probability','الاحتمال من خمسة','Likelihood of 5'],['impact','الأثر من خمسة','Impact of 5'],['residualProbability','احتمال متبق','Residual likelihood'],['residualImpact','أثر متبق','Residual impact']],{})}
 <div className={grid}>
 {select('matter','موضوع القرار','Matter',matters,['بيع','اقتراض','شريك جديد','تغيير المدير','رأس المال','استراتيجية','عقد جوهري','تشغيل'],matters)}
 {[['conflict','تعارض مصالح','Conflict'],['deadlock','تعطل القرار','Deadlock'],['inBudget','ضمن الميزانية','In budget']].map(([k,a,b])=><label key={k}>{t(a,b)}<select className={field} value={x[k]??''} onChange={e=>update({[k]:e.target.value===''?null:e.target.value==='true'})}><option value="">—</option><option value="true">{t('نعم','Yes')}</option><option value="false">{t('لا','No')}</option></select></label>)}
 {control(['renewal','مرجع افتراض التجديد أو إعادة التأجير','Renewal or reletting basis','text'],x.evidence,p=>update({evidence:{...x.evidence,...p}}))}
 {x.matter==='sale'&&<>{control(['valuationRef','تقييم الحصة عند الخروج','Exit appraisal','text'])}{control(['objection','مرجع حق الاعتراض','Objection terms','text'])}</>}
 {x.matter==='operations'&&<>{control(['authorityLimit','حد التفويض','Delegation limit'])}{control(['commitment','الالتزام','Commitment'])}</>}
 {control(['quorum','حد الموافقة المطلوب %','Required support %'])}{control(['support','التأييد من إجمالي الأصوات %','Support of all votes %'])}
 {control(['minutes','مرجع المحضر','Minutes','text'])}{control(['consent','موافقة خاصة','Reserved consent','text'])}
 {select('proposal','توصية','Proposal',['','go','conditional','decline'],['—','استثمار','مشروط','رفض'],['—','Invest','Conditional','Decline'])}
 {control(['rationale','مبررات','Reasons','text'])}
 {x.proposal==='conditional'&&<>{control(['closure','دليل الإقفال','Closure reference','text'])}{control(['condition','شرط','Condition','text'])}{control(['responsible','مسؤول','Responsible','text'])}{control(['deadline','أجل','Deadline','date'])}</>}
 </div></details>
 {packet?<><p data-testid="cash-audit">{t('مطابقة التدفقات والتمويل وتوزيعات الشركاء','Cash flow, financing and partner reconciliation')} · {packet.reconciliation.months} {t('شهرًا','months')} · {packet.reconciliation.balanced?t('متطابقة حسابيًا','Arithmetic agrees'):packet.reconciliation.issues.join(' / ')}</p><p>{t('المراجع غير موثقة استقلاليًا. يلزم تصنيف البطاقة السباعية يدويًا ومراجعة أي خطر متبقٍ يبلغ 15 من 25 فأكثر.','References are unverified. Review unclassified seven-factor cards and residual risk of 15/25 or higher.')}</p><p role="status">{t('للمراجعة البشرية فقط. نقاط التعليق','Human review only. Holds')} · {packet.holds.map(k=>en?k:reasons[k]).join(' · ')||'—'}</p>
 <details><summary>{t('مسارات المراجعة الستة عشر دون اتصال خارجي','16 review routes, no external calls')}</summary>{specialists.map(s=><p key={s.id}>{en?s.en:s.ar}</p>)}</details>
 {exchange&&<button type="button" className={button} onClick={()=>download(exchange.workspace,'flows')}>{t('تنزيل تدفقات المشروع غير المشفرة لمساحة السيناريوهات الشهرية','Export unencrypted project for monthly scenarios')}</button>}
 <button type="button" className={button} onClick={()=>download({input:x,packet},'study')}>{t('تنزيل الدراسة ومراجعها دون تشفير','Download unencrypted study with references')}</button></>:<p>{t('أكمل المدخلات والأرقام والتاريخ لإعداد المذكرة.','Complete inputs, numbers and date for the memo.')}</p>}
 {linkedCase&&<div className={grid}>
 <label>{t('عبارة مرور محلية','Local passphrase')}<input type="password" className={field} autoComplete="new-password" value={password} onChange={e=>secret(e.target.value)}/></label>
 <label><input type="checkbox" checked={overwrite} onChange={e=>allow(e.target.checked)}/>{t('استبدال الدراسة','Overwrite study')}</label>
 <button className={button} type="button" disabled={!packet} onClick={()=>persist('save')}>{t('حفظ الدراسة مشفرة','Save encrypted study')}</button>
 <button className={button} type="button" onClick={()=>persist('load')}>{t('استعادة الدراسة','Restore study')}</button></div>}
 <p role="status">{notice}</p>
 </fieldset></details>;
}
