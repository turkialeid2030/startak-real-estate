import React,{useState,useRef,useLayoutEffect} from 'react';
const {sealPortfolio,restorePortfolio,MAX_FILE}=require('../portfolio/portfolio-archive');
const btn='rounded border border-teal-600 px-3 py-2 disabled:opacity-50';
const input='w-full min-w-0 rounded border border-slate-600 bg-slate-900 p-2';
const ref=s=><bdi className="break-all" translate="no" data-user-content="">{s}</bdi>;
function Fields({value,set,labels,path}){
 return <div className="grid gap-2 sm:grid-cols-2">{Object.entries(labels).map(([k,label])=>
  <label key={k} className="min-w-0">{label}
   <input className={input} data-fund={path+'-'+k} value={value[k]??''} autoComplete="off" maxLength={160}
    type={k==='sourceDate'?'date':'text'} onChange={e=>set({...value,[k]:e.target.value})}/>
  </label>)}</div>;
}
function toggle(text,value,change,initial){
 return <label className="block"><input type="checkbox" checked={!!value} onChange={e=>change(e.target.checked?initial:undefined)}/> {text}</label>;
}
export function Ownership({form,edit,t}){
 const {terms,shared}=form;
 const set=(k,v)=>{const next={...form,confirmed:false};if(v===undefined)delete next[k];else next[k]=v;edit(next);};
 const setTerms=v=>set('terms',v);
 const change=partners=>setTerms({...terms,partners});
 return <>
  {toggle(t('ملكية جزئية وشراكة','Fractional ownership'),terms,setTerms,{partners:[{},{}]})}
  {terms&&<div className="space-y-3 border-s-2 border-teal-700 ps-2">
   <p>{t('وحّد رمز الشريك بين العقارات. مجموع الملكية ومجموع الأرباح ١٠٠٪ لكل منهما. يتحمل كل شريك التمويل والخسارة بنسبة الملكية.','Use consistent partner IDs. Ownership and profit must each total 100%. Funding and losses follow ownership.')}</p>
   <Fields path="terms" value={terms} set={setTerms} labels={{agreement:t('مرجع الاتفاق','Agreement reference'),capital:t('رأس المال المتبقي لردّه بالريال','Unreturned capital in SAR')}}/>
   {terms.partners.map((p,i)=><fieldset key={i} className="min-w-0">
    <legend>{t('الشريك','Partner')} {i+1}</legend>
    <Fields path={'partner-'+i} value={p} set={v=>change(terms.partners.map((x,j)=>j===i?v:x))}
     labels={{id:t('الرمز','ID'),ownership:t('الملكية ٪','Ownership %'),profit:t('الربح ٪','Profit %')}}/>
    {terms.partners.length>2&&<button type="button" className={btn} onClick={()=>change(terms.partners.filter((_,j)=>j!==i))}>{t('حذف الشريك','Remove partner')}</button>}
   </fieldset>)}
   {terms.partners.length<12&&<button className={btn} type="button" onClick={()=>change([...terms.partners,{}])}>{t('إضافة شريك','Add partner')}</button>}
  </div>}
  {toggle(t('حساب تحصيل مشترك','Shared collections account'),shared,v=>set('shared',v),{})}
  {shared&&<>
   <p>{t('أدخل إجماليات كشف الإيجارات الكامل للحساب نفسه في كل أصل. خصص كل حركة كاملة بعلامة مرجعية فريدة لأصل واحد.','Repeat the full account rent statement totals for each property. Assign each movement and its unique reference to one property only.')}</p>
   <Fields path="bank" value={shared} set={v=>set('shared',v)} labels={{ref:t('مرجع الكشف','Statement reference'),count:t('عدد الحركات','Movement count'),
    opening:t('الرصيد الافتتاحي','Opening balance'),credit:t('إجمالي الدائن','Total credits'),debit:t('إجمالي المدين','Total debits'),closing:t('الرصيد الختامي','Closing balance')}}/>
  </>}
 </>;
}
export function PortfolioArchive({assets,scope,t,form,replace}){
 const [pass,setPass]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[message,show]=useState('');
 const file=useRef(null),epoch=useRef(0);
 useLayoutEffect(()=>{
  setPass('');setConfirm('');setBusy(false);show('');if(file.current)file.current.value='';
  return ()=>{epoch.current++;};
 },[assets,form,scope.caseId,scope.asOf]);
 const saving=assets.length>0;
 const run=async()=>{
  const id=++epoch.current,current=()=>epoch.current===id;
  setBusy(true);show('');
  try{
   if(saving){
    if(pass!==confirm)throw Error();
    const bytes=await sealPortfolio(assets,form,scope,pass);
    if(!current())return;
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
    const a=document.createElement('a');a.href=url;a.download='portfolio.startak';document.body.appendChild(a);
    try{a.click();show(t('تحقق من حفظ الملف المشفّر على جهازك.','Check your device for the encrypted file.'));}
    finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
   }else{
    const f=file.current.files[0];
    if(!f||f.size>MAX_FILE)throw Error();
    const result=await restorePortfolio(new Uint8Array(await f.arrayBuffer()),scope,pass,current);
    if(current())replace(result);
   }
  }catch{if(current())show(t('تعذر الإجراء. راجع الملف والعبارة والحالة والتاريخ وسلامة البيانات.','Check file, passphrase, case, date and source records.'));}
  finally{if(current()){setBusy(false);setPass('');setConfirm('');}}
 };
 return <details className="space-y-2 text-xs" data-portfolio-archive="">
  <summary>{saving?t('حفظ نسخة مشفّرة','Save encrypted copy'):t('استعادة محفظة مشفّرة','Restore encrypted portfolio')}</summary>
  <p>{t('ملف محلي يشمل بيانات العقود والسجل والحركات والمدخلات. استخدم عبارة مستقلة من 12 حرفًا على الأقل واحتفظ بها بأمان. لا يمكن استعادتها. الاستعادة لمحفظة فارغة بنفس الحالة والتاريخ.','Local file includes leases, ledger, bank movements and inputs. Keep a separate passphrase of 12+ characters safe. No recovery. Restore into an empty portfolio with matching case and date.')}</p>
  {!saving&&<input aria-label={t('ملف المحفظة','Portfolio file')} className={input} type="file" ref={file} accept=".startak" disabled={busy}/>}
  <label className="block">{t('عبارة التشفير','Passphrase')}<input className={input} type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={pass} onChange={e=>setPass(e.target.value)}/></label>
  {saving&&<label className="block">{t('تأكيد العبارة','Repeat passphrase')}<input className={input} type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>}
  <button type="button" className={btn} disabled={busy||pass.trim().length<12||(saving&&pass!==confirm)} onClick={run}>{busy?'…':saving?t('تشفير وتنزيل','Encrypt and download'):t('فك التشفير وإعادة الفحص','Unlock and recheck')}</button>
  <p role="status">{message}</p>
 </details>;
}
export function LandInput({value,set,t}){
 const template=()=>JSON.stringify(['lease','pallet','sale','lease','pallet'].map(method=>({name:'',basis:'',method,months:null,works:null,reserve:null,expenses:null,delay:null,exit:null,
  ...(method==='sale'?{}:{capacity:null,rate:null,occupancy:null})})),null,2);
 return <>
  {toggle(t('دراسة أرض طيبة منفصلة','Separate Taiba land study'),value,set,{plans:template()})}
  {value&&<>
   <Fields path="land" value={value} set={set} labels={{propertyRef:t('مرجع الأرض','Land reference'),title:t('معرّف الملكية','Title ID'),use:t('الاستخدام','Use'),
    source:t('المصدر','Source'),sourceDate:t('تاريخ المصدر','Source date'),scenarioSource:t('مصدر البدائل','Plan reference'),area:t('مساحة الأرض م²','Area m²'),limit:t('سقف التفاوض للمتر','Negotiation cap per m²')}}/>
   <p>{t('خمسة بدائل افتراضية عند ١٢٠٠ و١٠٠٠ ريال للمتر وخصم ١٢٪. lease سنوي للمتر، pallet شهري للطبلية، sale بيع. المدة والتعطل بالأشهر، الإشغال ٪، المصروف سنوي والتخارج صافٍ. لا تُضاف للمحفظة المدرة.','Five scenarios at SAR 1,200 and 1,000 per m², discounted at 12%. Annual lease per m², monthly pallet or sale. Duration and delay in months, occupancy %, annual expenses, net exit. Outside income totals.')}</p>
   <label>{t('مدخلات البدائل بالريال','Scenario inputs in SAR')}<textarea dir="ltr" className={input} rows={9} maxLength={16384} value={value.plans??''} onChange={e=>set({...value,plans:e.target.value})}/></label>
  </>}
 </>;
}
export function PartnerReport({report:r,t,money,pct}){
 const tables=r.partnership.after??r.partnership.baseline;
 const row=p=><p>{t('القيمة','Value')} {money(p.value)} · {t('الدين','Debt')} {money(p.debt)} · {t('خدمته ضمن التدفقات','Service included in flows')} {money(p.service)} · {t('تمويل فوري','Upfront')} {money(p.upfront)} · {t('احتياطي','Reserve')} {money(p.reserve)} · {t('مطالبات إضافية','Additional calls')} {money(p.calls)} · {t('رأس مال مردود','Capital returned')} {money(p.returned)} · {t('ربح موزّع','Profit')} {money(p.profitPaid)} · {t('إجمالي مستلم','Paid')} {money(p.paid)} · {t('غير مسترد','Unrecovered')} {money(p.unrecovered)}</p>;
 return <>
  {r.statements.map(x=><p key={x.properties[0]}>{t('تطابقت حركات الكشف المدخلة','Entered statement matched')} {ref(x.control.ref)} · {x.count} · {money(x.credit-x.debit)}</p>)}
  {tables.totals.length>0&&<details data-partner-report="">
   <summary>{t('توزيعات الشراكات','Partner distributions')} · {r.best?t('بعد التخصيص','After allocation'):t('احتفاظ فقط','Hold only')}</summary>
   <p>{t('الميزانية لكل الأصول مجتمعة. التوزيعات للشراكات المسجلة فقط، بعد ردّ رأس المال لكل أصل. لا تشمل أولوية أو حوافز أو كفالات.','Budget covers all assets. Only registered partnerships are split, after capital return by asset. Excludes preferences, promotes and guarantees.')}</p>
   {tables.totals.map(p=><div className="my-3" key={p.id}><b>{ref(p.id)}</b><p>{t('الأساس','Base')}</p>{row(p.base)}<p>{t('الأزمة','Stress')}</p>{row(p.stress)}</div>)}
   {tables.details.map(x=><details key={x.base.property}><summary>{ref(x.base.property)} · {ref(x.base.agreement)}</summary>
    {['base','stress'].map(k=><div key={k}>{k==='base'?t('الأساس','Base'):t('الأزمة','Stress')}
     {x[k].partners.map(p=><div className="my-2" key={p.id}>{ref(p.id)} · {t('ملكية','Ownership')} {pct(p.ownership/10000)} · {t('ربح','Profit')} {pct(p.profit/10000)}
      {row(p)}{p.years.map(y=><p key={y.date}>{y.date} · {t('استلام','Paid')} {money(y.paid)} · {t('مطالبة','Call')} {money(y.calls)}</p>)}</div>)}
    </div>)}
   </details>)}
  </details>}
  {r.land&&<details data-capital-land=""><summary>{t('طيبة خارج المجاميع','Taiba outside totals')} · {ref(r.land.property)}</summary>
   {r.land.issues.length>0&&<p>{t('استكمل المدخلات المعلقة في البدائل الخمسة','Complete missing inputs in the five plans')}</p>}
   {r.land.plans.map((p,i)=><div key={i}>{ref(p.name)} · {ref(p.method)} {ref(p.issues.join(' · '))}
    {p.results?.map(v=><p key={v.price}>{v.price} · NPV {money(Math.round(v.npv*100))} · IRR {pct(v.annualIrr)} · {t('سعر الهدف للمتر','Target per m²')} {v.target??'—'} · {t('سقف التفاوض','Negotiation ceiling')} {v.negotiation??'—'}</p>)}
   </div>)}
  </details>}
 </>;
}
