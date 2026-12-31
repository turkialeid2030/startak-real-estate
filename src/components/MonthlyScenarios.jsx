import React,{useState,useRef,useLayoutEffect} from 'react';
const {prepareWorkspace,evaluateRow}=require('../engines/financial/monthly-workspace');
const {monthlyDraft}=require('../engines/financial/monthly-draft');
const storage=require('../storage/browser-local-storage-provider');

export default function MonthlyScenarios({en,linkedCase}){
 const [rows,setRows]=useState([]),[index,select]=useState(0),[invalid,reject]=useState(false);
 const [values,edit]=useState(['0','','0','0']);
 const [input,assign]=useState(null),[busy,lock]=useState(false),[message,notify]=useState('');
 const [pass,setPass]=useState(''),[overwrite,allow]=useState(false);
 const version=useRef(0),fileInput=useRef(null);
 useLayoutEffect(()=>()=>{version.current++;},[]);
 const scoped=input&&!Array.isArray(input);
 async function persist(action){
   const ticket=++version.current;
   lock(true);notify('');
   try{
     const restored=await monthlyDraft({storage,linkedCase,action,passphrase:pass,confirmed:action==='save',
       overwrite,isCurrent:()=>ticket===version.current,draft:{input,values,index}});
     if(ticket!==version.current)return;
     if(action==='load'){
       fileInput.current.value='';
       setRows(prepareWorkspace(restored.input,linkedCase.caseId));assign(restored.input);
       select(restored.index);edit(restored.values);reject(false);
     }
     notify(action==='save'?t('حُفظت المسودة المشفرة محليًا','Encrypted draft saved locally'):t('استعيدت المسودة وأعيد الحساب','Restored and recalculated'));
   }catch{
     if(ticket===version.current)notify(t('تعذرت العملية. تحقق من الصفقة وكلمة المرور وإذن الاستبدال.','Check deal, passphrase and overwrite permission.'));
   }finally{if(ticket===version.current){lock(false);setPass('');allow(false);}}
 }
 const t=(ar,eng)=>en?eng:ar;
 const row=rows[index];
 async function load(event){
   const file=event.target.files[0],ticket=++version.current;
   assign(null);notify('');allow(false);setPass('');setRows([]);select(0);reject(false);edit(['0','','0','0']);
   if(!file)return;
   try{
     if(file.size>1000000)throw Error();
     const parsed=JSON.parse(await file.text());
     if(ticket===version.current){
       setRows(prepareWorkspace(parsed,linkedCase?.caseId));assign(parsed);
     }
   }catch{if(ticket===version.current)reject(true);}
 }
 let review;
 if(row){try{review=evaluateRow(row,values);}catch{review=null;}}
 const result=review?.result;
 const fmt=(v,p=false)=>v===null?'—':new Intl.NumberFormat(en?'en':'ar-SA',{style:p?'percent':'decimal',maximumFractionDigits:2}).format(v);
 function template(){
   const data={schema:'LOCAL_MONTHLY_ASSETS_1',caseId:linkedCase.caseId,currency:'SAR',asOf:'YYYY-MM-DD',
     assets:[{assetId:'asset1',sourceRef:'',flow:{id:'asset1-project',rate:null,cf:Array(121).fill(null)},
       plan:{basis:'UNLEVERED_BEFORE_LISTED_CHARGES',units:1,contracts:[],charges:[]}}]};
   download(data,'monthly-assets-template.json');
 }
 function save(){
   const data={schema:'LOCAL_MONTHLY_REVIEW_1',unit:'SAR',id:row.id,annualRate:row.rate,
     comparison:row.comparison,base:row.base,...review,independentlyVerified:false,
     asOf:scoped?input.asOf:null,flowBasis:row.contract?'FINANCED':scoped?'POOLED_FINANCED':'AS_SUPPLIED',
     financing:row.contract?{...row.contract,cf:undefined}:null};
   download(data,'monthly-review.json');
 }
 function download(data,name){
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
   const link=document.createElement('a');link.href=url;link.download=name;link.click();
   setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 return <details data-monthly-review className="rounded-2xl border border-teal-700 bg-slate-900 p-4 text-slate-100">
 <summary className="cursor-pointer font-bold text-teal-200">{t('اختبار التدفقات والسيولة وتوزيع الأرباح','Cash flow, liquidity and waterfall')}</summary>
 <p className="my-3">{t('ملف محلي من الشهر صفر حتى ١٢٠ بالريال. المقارنة بالأرقام المرفقة لا تثبت صحتها.','Local SAR flows for months 0–120. Comparison with supplied figures is unverified.')}</p>
 <fieldset disabled={busy} className="min-w-0">
 {linkedCase&&<div>
 <button type="button" className="rounded bg-teal-800 p-2" onClick={template}>{t('تنزيل قالب أصول الصفقة','Download deal asset template')}</button>
 <p>{t('يتضمن القالب معرّف الصفقة. أدخل تاريخًا ومرجعًا لكل أصل وتدفقاته قبل التمويل ومعدل خصم سنويًا موحدًا ككسر عشري. اجمع الأصول المستقلة فقط.','Template includes deal ID. Provide an as-of date, a source per asset, unlevered flows and a common annual decimal rate. Pool distinct assets only.')}</p></div>}
 <label>{t('اختر ملف التدفقات الشهرية أو ملف أصول الصفقة','Choose a monthly flow or deal asset file')}<input ref={fileInput} className="block max-w-full" type="file" accept=".json" onChange={load}/></label>
 {invalid&&<p role="alert">{t('تعذر حساب الملف. تحقق من القيم والفترات.','Check values and periods.')}</p>}
 {row&&<div className="space-y-3 break-words">
 <select aria-label={t('التدفق','Flow')} className="mt-3 max-w-full bg-slate-800 p-2" value={index} onChange={e=>select(Number(e.target.value))}>
 {rows.map((r,i)=><option key={r.id} value={i}>{r.id}</option>)}</select>
 <p>NPV {fmt(row.base.npv)} SAR · IRR {fmt(row.base.annualIrr,true)} · {row.comparison}</p>
 {scoped&&rows.filter(r=>r.reviewHolds?.length).map(r=><p key={r.id} className="text-amber-200">{t('تحفظات المصدر','Source holds')} · <bdi translate="no">{r.id}</bdi> · {r.reviewHolds.map(k=>en?k:require('../lifecycle/hold-labels')[k]||'مراجعة إضافية').join(' · ')}</p>)}
 {scoped&&<p>{input.asOf} · {t('عدد الأصول','Assets')} {input.assets.length} · {t('تحتاج المبالغ والعقود لمراجعة مستقلة','Independent contract review required')}</p>}
 {row.contract&&<div>
 <p>{t('صافي القيمة بعد التمويل','Financed NPV')} {fmt(row.contract.equity.npv)} SAR · IRR {fmt(row.contract.equity.annualIrr,true)}</p>
 <p>{t('تكلفة التمويل','Finance cost')} {fmt(row.contract.financingCost)} · {t('رسوم مضافة','Added charges')} {fmt(row.contract.chargeTotal)} SAR</p>
 <p>{t('صافي القيمة لكل وحدة','NPV per unit')} {fmt(row.contract.npvPerUnit)} SAR</p></div>}
 <p>{t('يشمل الخفض كل تدفق موجب بما فيه البيع. يمول المستثمر العجز ويسترد رأس المال ثم عائدًا بسيطًا على رصيد أول الشهر. يحصل المدير على حصة من الفائض.','Haircut includes sale proceeds. Investor funds calls, recovers capital then simple preference on opening capital. Sponsor shares excess.')}</p>
 <div className="grid gap-2 md:grid-cols-2">
 {[t('خفض التدفقات الموجبة %','Positive flow reduction %'),t('السيولة بالريال','Liquidity SAR'),t('العائد المفضل السنوي %','Annual preference %'),t('حصة المدير %','Sponsor share %')].map((name,i)=>
 <label key={i}>{name}<input className="block w-full rounded bg-slate-800 p-2" type="number" min="0" step="any" max={i===1?1e12:100} value={values[i]} onChange={e=>edit(values.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
 {result?<div aria-live="polite">
 <p>{t('بعد الخفض','Stressed')} · NPV {fmt(result.stressed.npv)} · IRR {fmt(result.stressed.annualIrr,true)}</p>
 <p>{t('المستثمر','Investor')} · NPV {fmt(result.investor.npv)} · IRR {fmt(result.investor.annualIrr,true)}</p>
 <p>{t('فجوة السيولة','Liquidity gap')} {fmt(result.gap)} SAR · {t('أول شهر عجز','First shortfall')} {fmt(result.firstGap)}</p>
 <p>{t('حصة المدير','Sponsor')} {fmt(result.sponsor)} SAR · {t('رأس مال غير مسترد','Unreturned capital')} {fmt(result.capital)} SAR</p>
 <p className="text-amber-200">{result.decision}</p>
 <details><summary>{t('التدفقات السنوية قبل الخفض','Annual net flows before stress')} · SAR</summary>
 { [review.openingSar,...review.annualNetSar].map((v,i)=><p key={i}>{i} · {fmt(v)}</p>)}</details>
 <p>{t('التقرير المنزّل غير مشفّر','Downloaded report is not encrypted')}</p>
 <button type="button" className="rounded bg-teal-800 p-2" onClick={save}>{t('حفظ تقرير محلي','Save local report')}</button>
 </div>:<p>{t('أدخل السيولة ونسبًا بين صفر و١٠٠.','Enter liquidity and percentages from 0 to 100.')}</p>}
 </div>}
 {linkedCase&&<div className="mt-4 space-y-3" data-finance-draft>
 <p>{t('مسودة محلية لملف أصول الصفقة فقط','Local asset file draft only')} · <bdi data-user-content="" translate="no">{linkedCase.caseId}</bdi></p>
 <label>{t('عبارة مرور محلية من ١٢ حرفًا على الأقل','Local passphrase, at least 12 characters')}
 <input className="block max-w-full bg-slate-800 p-2" type="password" autoComplete="new-password" maxLength={256} value={pass} onChange={e=>setPass(e.target.value)}/></label>
 <button type="button" disabled={pass.trim().length<12} onClick={()=>persist('load')}>{t('استرجاع وإعادة الحساب','Restore and recalculate')}</button>
 {scoped&&result&&<div><label><input type="checkbox" checked={overwrite} onChange={e=>allow(e.target.checked)}/> {t('السماح باستبدال مسودة الصفقة الحالية','Allow replacing the existing draft')}</label>
 <button type="button" className="block rounded bg-teal-800 p-2" disabled={pass.trim().length<12} onClick={()=>persist('save')}>{t('تشفير وحفظ على هذا المتصفح','Encrypt and save in this browser')}</button></div>}
 <p role="status">{message}</p></div>}
 </fieldset>
 </details>;
}
