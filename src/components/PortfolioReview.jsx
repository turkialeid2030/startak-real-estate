import {Ownership,PortfolioArchive,LandInput,PartnerReport} from './PortfolioPartners.jsx';
import React,{createContext,useContext,useState,useLayoutEffect} from 'react';
const {captureAsset,reviewPortfolio}=require('../portfolio/asset-capital');
const {remember}=require('../portfolio/portfolio-archive');
export const PortfolioContext=createContext(null);
const button='rounded border border-teal-500 px-3 py-2 text-teal-100';
const source=s=><bdi data-user-content="" translate="no" className="break-all">{s}</bdi>;
function Inputs({labels,form,change}){
 return <div className="grid gap-2 sm:grid-cols-2">{Object.entries(labels).map(([k,label])=>
  <label className="min-w-0" key={k}>{label}
   <input data-capital-field={k} className="mt-1 block w-full rounded bg-slate-900 p-2 text-white border border-slate-600"
    maxLength={160} inputMode={['ref','title','valueRef','cityName','sectorName'].includes(k)?'text':'decimal'}
    value={form[k]??''} onChange={e=>change({...form,[k]:e.target.value})}/>
  </label>)}</div>;
}
export function AddToPortfolio({raw,register,out,report,rows,t}){
 const ctx=useContext(PortfolioContext);
 const [form,set]=useState({}),[error,fail]=useState('');
 if(!ctx)return null;
 const {assets,setAssets}=ctx;
 const labels={title:t('معرّف ملكية فريد','Unique title ID'),cityName:t('المدينة','City'),sectorName:t('القطاع','Sector'),
  value:t('القيمة الحالية بالريال','Current value in SAR'),valueRef:t('مرجع القيمة بتاريخ التحليل','As-of valuation reference')};
 const add=()=>{
  const meta={...form,city:form.cityName,sector:form.sectorName};
  const v=captureAsset(assets,out,report,rows,meta);
  if(v.status==='REVIEW'){
   remember(v.snapshot,{source:ctx.source,register,raw,meta});
   setAssets([...assets,v.snapshot]);set({});fail('');
  }else fail(v.field);
 };
 const reasons={
  SOURCE:t('يلزم كشف مطابق وتوقع احتفاظ قابل للمراجعة','Reconcile the bank statement and complete hold projections'),
  PERIOD:t('وحّد الحالة والتواريخ والأفق وأساس القياس','Align case, dates, horizon and accounting basis'),
  VALUE:labels.value,SIZE:t('الحد ٢٣ أصلًا','Maximum 23 assets'),
  PARTNERS:t('راجع عقد الشراكة ومجاميع النسب ورموز الشركاء','Check agreement, shares and partner IDs'),
  STATEMENT:t('راجع أرصدة الكشف وحركاته وإجمالياته','Check statement balances, movements and totals'),
  MOVEMENT:t('مرجع حركة مكرر في الحساب','Duplicate bank movement'),CONFIRM:t('أكّد النطاق','Confirm scope'),
  REFERENCE:t('أكمل المراجع والتصنيف','Complete references and classification'),
  account:t('الحساب مشترك ويحتاج فصلًا','Separate the shared bank account'),loan:t('قرض مكرر','Duplicate debt'),
  actualRef:t('تقرير مالي مكرر','Duplicate financial report'),title:t('ملكية مكررة','Duplicate title')};
 return <details data-capital-add="" className="space-y-2">
  <summary>{t('إضافة نسخة ثابتة للمحفظة','Add a snapshot to the portfolio')}</summary>
  {assets.some(a=>a.property===out.identity.propertyRef)?<p>{t('محفوظ في هذه الجلسة. احذف النسخة من المحفظة قبل تحديثها.','In this session. Remove the snapshot before replacing it.')}</p>:<>
   <Inputs labels={labels} form={form} change={v=>{set({...v,confirmed:false});fail('');}}/>
   <Ownership form={form} edit={v=>{set(v);fail('');}} t={t}/>
   <label className="block"><input type="checkbox" checked={!!form.confirmed} onChange={e=>set({...form,confirmed:e.target.checked})}/> {t('أؤكد اكتمال حصص الملكية وصحة القسمة والكشف وقيمة اليوم واستقلال الدين وتوحيد المعرفات. دون شراكة أو كشف مشترك أفترض الملكية الكاملة والحساب المستقل.','I confirm complete shares, distribution terms, statements, as-of value, separate debt and consistent IDs. Unmarked assets are wholly owned with separate accounts.')}</label>
   <button type="button" className={button} onClick={add}>{t('أضف للمحفظة أعلى التحليل','Add to portfolio above')}</button>
   {error&&<p role="alert">{reasons[error]??t('راجع تكرار العقار أو أدلة الدخل','Check for duplicate property or income evidence')}</p>}
  </>}
 </details>;
}
export function PortfolioReview({scope,assets,setAssets,t,en}){
 const [form,set]=useState({}),[saved,save]=useState(null);
 useLayoutEffect(()=>{save(null);if(!assets.length)set({});},[assets]);
 const archive=<PortfolioArchive assets={assets} form={form} scope={scope} t={t}
  replace={v=>{set(v.form);setAssets(v.assets);save(null);}}/>;
 if(!assets.length)return archive;
 const r=saved?.items===assets?saved.result:null;
 const labels={ref:t('مرجع سياسة الاستثمار','Policy reference'),capital:t('السيولة الحرة بالريال','Free cash in SAR'),
  floor:t('حد نقدي محمي بالريال','Protected cash floor in SAR'),discount:t('العائد المطلوب ٪','Required return %'),
  incomeLoss:t('هبوط الإيراد وصافي دخل التخارج ٪','Revenue and terminal NOI drop %'),
  costRise:t('زيادة مصاريف التشغيل ٪','Operating cost increase %'),exitRise:t('ارتفاع الرسملة بنقاط مئوية','Exit cap rise in percentage points'),
  asset:t('حد الأصل ٪','Single asset limit %'),city:t('حد المدينة ٪','City limit %'),sector:t('حد القطاع ٪','Sector limit %'),
  tenant:t('حد المستأجر من الإيجار ٪','Tenant rent limit %'),dscr:t('أدنى تغطية دين لكل أصل (مرة)','Minimum DSCR per asset (×)')};
 const names={LAND:t('راجع هوية الأرض وتاريخ المصدر والاستخدام','Check land identity, source date and use'),
  LAND_DUPLICATE:t('الأرض مكررة في المحفظة','Duplicate land identity'),SIZE:t('الحد ٢٣ أصلًا بما فيها الأرض','Maximum 23 including land'),
  COMPLEXITY:t('تجاوزت المفاضلة حد الحساب الآمن. قلل البدائل.','Calculation limit reached. Reduce alternatives.'),
  INCOMPLETE:t('كشف مشترك غير مكتمل. راجع عدد الحركات والدائن والمدين.','Incomplete shared statement. Check count, credits and debits.'),
  HOLD:t('احتفاظ','Hold'),RENOVATE:t('ترميم','Renovate'),REHAB:t('تأهيل','Rehabilitate'),
  EXPAND:t('توسعة','Expand'),REDEVELOP:t('إعادة تطوير','Redevelop'),DSCR:t('ضعف التغطية','Coverage breach'),
  EXIT:t('عجز عند التخارج','Exit shortfall'),RETURN:t('لا تحسن في أحد السيناريوهين','No gain in one or both scenarios'),
  COCKPIT:t('تعليق مراجعة المحفظة','Portfolio review on hold'),INFEASIBLE:t('لا بديل يفي بالتمويل والقيود','No feasible funded combination'),...labels};
 const fmt=new Intl.NumberFormat(en?'en-SA':'ar-SA',{minimumFractionDigits:2,maximumFractionDigits:2});
 const money=n=>fmt.format(n/100),pct=n=>n==null?'—':fmt.format(100*n)+'%',ratio=n=>n==null?'—':fmt.format(n);
 const metrics=(label,pair)=><div className="space-y-2 border-t border-slate-600 pt-2">
  <h5 className="font-bold text-teal-200">{label}</h5>
  {['base','stress'].map(k=>{
   const x=pair[k];
   return <details key={k}><summary>{k==='base'?t('أساسي','Base'):t('أزمة متزامنة','Joint stress')} · NPV {money(x.npv)} · XIRR {pct(x.xirr)}</summary>
    <p>{t('حقوق الملكية مع المخصصات','Equity plus commitments')} {money(x.initial)}</p>
    {x.years.map(y=><p key={y.date} className="my-2"><bdi>{y.date}</bdi> · NOI {money(y.noi)} · {t('خدمة الدين','Debt service')} {money(y.service)} · DSCR {ratio(y.dscr)} · {t('النقد بعد الدين والإنفاق','Cash after service and capex')} {money(y.cash)} · {t('للمالك مع التخارج','Owner flow incl. exit')} {money(y.flow)}</p>)}
   </details>;
  })}
 </div>;
 const option=m=><div key={m.property+'-'+m.code} className="border-s-2 border-teal-700 ps-2 my-2">
  {source(m.property)} · {names[m.code]} · {source(m.ref)}
  <p>{t('فوري','Upfront')} {money(m.upfront)} · {t('احتياطي عجز','Shortfall reserve')} {money(m.reserve)} · {t('أدنى تغطية تحت الضغط','Stress min DSCR')} {ratio(m.stress.dscr)}</p>
  {m.code!=='HOLD'&&<p>{t('فرق القيمة الحالية الأساسي ثم المضغوط','Base then stressed PV gain')} {money(m.baseDelta)} / {money(m.stressDelta)}</p>}
  <p className="text-amber-200">{m.holds.map(k=>names[k]).join(' · ')}</p>
 </div>;
 const s=r?.summary;
 return <section data-portfolio="" className="mt-3 space-y-3 rounded-lg border border-teal-700 bg-slate-950 p-3 text-xs leading-relaxed">
  <h4 className="text-sm font-bold text-teal-200">{t('المحفظة وتخصيص رأس المال','Portfolio and capital allocation')} · {assets.length+(form.land?1:0)}/23</h4>
  <p>{t('نسخ مؤقتة حتى الحفظ المشفر. غيّر مرجع العقار لإضافة أصل آخر. تغيير الحالة أو التاريخ أو مسح التحليل يفرغ المحفظة.','Temporary until encrypted export. Change property reference to add another. Changing case or date, or clearing review, empties the portfolio.')}</p>
  {archive}
  {assets.map(a=><div key={a.property} className="flex items-center justify-between gap-2">
   <div className="min-w-0">{source(a.property)} · {source(a.city)} · {source(a.sector)}<br/>{money(a.value)} · {source(a.valueRef)}</div>
   <button type="button" className={button} onClick={()=>setAssets(assets.filter(x=>x!==a))}>{t('حذف','Remove')}</button>
  </div>)}
  <details><summary>{t('السيولة والحدود واختبار الضغط','Liquidity, limits and stress assumptions')}</summary>
   <Inputs labels={labels} form={form} change={v=>{set(v);save(null);}}/>
   <LandInput t={t} value={form.land} set={v=>{const next={...form};if(v)next.land=v;else delete next.land;set(next);save(null);}}/>
  </details>
  <button type="button" data-capital-run="" className={button} onClick={()=>save({items:assets,result:reviewPortfolio(assets,form)})}>{t('راجع التخصيص','Review allocation')}</button>
  {r?.status==='HOLD'&&<p role="alert">{t('راجع المدخلات','Check inputs')} · {names[r.field]??(r.field==='REFERENCE'?labels.ref:t('النطاق والمبالغ','Scope and amounts'))}</p>}
  {r?.status==='HOLD'&&r.statements?.filter(x=>!x.complete).map(x=><p key={x.properties[0]}>{source(x.control.ref)} · {x.count}/{x.control.count} · {t('دائن متبقٍ','Missing credits')} {money(x.control.credit-x.credit)} · {t('مدين متبقٍ','Missing debits')} {money(x.control.debit-x.debit)} · {t('فرق الافتتاح','Opening gap')} {money(x.control.opening-x.opening)} · {t('فرق الإقفال','Closing gap')} {money(x.control.closing-x.closing)}</p>)}
  {s&&<div data-capital-result="" className="space-y-3">
   <p>{source(r.policy.ref)} · {r.asOf} · {t('جميع المبالغ بالريال','All amounts in SAR')}</p>
   <p>{t('القيمة','Value')} {money(s.value)} · {t('الدين','Debt')} {money(s.debt)} · LTV {pct(s.ltv)} · {t('حقوق الملكية','Equity')} {money(s.equity)}</p>
   <p>{t('فائض الفترة المسجل','Reported surplus')} {money(s.actual)} · {t('تحصيل مطابق','Matched receipts')} {money(s.cash)} · {t('إيجار تعاقدي سنوي','Annual contract rent')} {money(s.annualRent)}</p>
   <details><summary>{t('التركز بالقيمة وبإيجار المستأجرين','Value and tenant rent concentrations')}</summary>
    {Object.entries(r.weights).map(([k,list])=><div key={k}>{labels[k]} · {form[k]}
     {list.map(x=><p key={x.name}>{source(x.name)} · {money(x.amount)} · {pct(x.weight)}</p>)}</div>)}
   </details>
   {metrics(t('الاحتفاظ بالجميع','Hold all'),r.baseline)}
   <p>{t('المتاح بعد حماية الحد النقدي','Available above cash floor')} {money(r.budget)}</p>
   {r.best?<div data-capital-selection="">
    <p className="text-teal-200">{t('تخصيص للمراجعة','Allocation for review')} · {money(r.best.cost)} · {t('متبقٍ فوق الحد','Remaining above floor')} {money(r.best.remaining)}</p>
    {r.best.selected.map(option)}
    {metrics(t('بعد التخصيص المقترح','After proposed allocation'),r.after)}
    {r.after.stress.npv<0&&<p className="text-amber-200">{t('حتى مع التخصيص، العائد المضغوط دون المطلوب.','Even with allocation, stressed returns fall short of target.')}</p>}
   </div>:<p className="text-amber-200">{t('التخصيص معلق','Allocation held')} · {r.gates.map(k=>names[k]).join(' · ')}</p>}
   <PartnerReport report={r} t={t} money={money} pct={pct}/>
   <details><summary>{t('مراجعة التحسين والتخارج حسب الأصل','Improvement and exit review by asset')}</summary>
    {r.flags.map(a=><div key={a.property}>{option(a.hold)}
     <p>{t('مرجع الفترة','Actuals reference')} {source(a.actualRef)} · {t('الدين','Debt')} {source(a.loan)} · {money(a.debt)}</p>
     <p>{t('تنبيهات الأداء','Performance alerts')} {a.flags.length} · {t('بدائل معلقة','Held options')} {a.excluded.map(k=>names[k]??k).join(' · ')||'—'}</p>
     <p>{t('صافي البيع الآن ناقص قيمة الاحتفاظ الحالية','Net sale now less hold PV')} {a.saleDelta==null?'—':money(a.saleDelta)} {a.saleDelta>0&&t('مرشح لمراجعة التخارج','Review for exit')}</p></div>)}
   </details>
   <details><summary>{t('بدائل التحسين حسب أقل زيادة في القيمة الحالية','Projects by lower PV gain across scenarios')}</summary>{r.options.map(option)}</details>
   <p>{t('الضغط على جميع الأصول مع ثبات الدين. احتياطي منفصل لكل أصل. لا تدخل حصيلة البيع أو إعادة التمويل في السيولة. المدخلات محلية ولم تُتحقق خارجيًا. لا اعتماد للبيع أو الإنفاق.','All assets stressed together with unchanged debt. Separate reserves per asset. No sale or refinancing funds assumed. Local inputs without external verification. No sale or spending authority.')}</p>
  </div>}
 </section>;
}
