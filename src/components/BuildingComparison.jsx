import React,{useMemo,useState} from 'react';
const {supported,buildingCandidates,reviewBuilding}=require('../market/building-comparison');
const reasons={
 SCOPE:['حدد تاريخ تقييم صالحًا','Choose a valid valuation date'],
 SOURCE:['راجع هوية الأصل والإحداثيات والمساحة وتعارضات المصدر','Review identity, coordinates, area and source conflicts'],
 COLLISION:['تطابق موقع وتاريخ ومساحة صفقات مختلفة. راجع المراجع','Multiple sales share location, date and size. Reconcile references'],
 RANGE:['سعر الوحدة خارج النطاق','Unit price outside range'],
 SUBJECT:['أكمل خصائص الأصل ومرجعها','Complete subject attributes and reference'],
 SAMPLE:['أقل من خمس مطابقات، حُجب الوسيط','Fewer than five matches. Median withheld']
};
export default function BuildingComparison({subject,sales,date,en}){
 const scope=useMemo(()=>({subject,sales,date}),[subject,sales,date]);
 const source=useMemo(()=>buildingCandidates(subject,sales,date),[subject,sales,date]);
 const [state,set]=useState({scope,profiles:{},page:0});
 if(!supported(subject.assetType))return null;
 // Never carry a temporary profile into a different subject, row order or valuation day.
 if(state.scope!==scope){set({scope,profiles:{},page:0});return null;}
 const {profiles,page,result}=state;
 const t=(ar,english)=>en?english:ar;
 const fmt=n=>new Intl.NumberFormat(en?'en':'ar-SA',{maximumFractionDigits:2}).format(n);
 function form(id,title){
  return <fieldset key={id} className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2" data-profile={id}>
   <legend>{title}</legend>
   {[['use','رمز الاستعمال','Use code'],['built','سنة البناء الميلادية','Year built (Gregorian)'],
    ['streetWidth','عرض الشارع م','Street width (m)'],['frontage','طول الواجهة م','Frontage (m)'],
    ['reference','مرجع الخصائص دون بيانات شخصية','Attribute reference without personal data']].map(([k,a,b])=>
    <label key={k} className="min-w-0">{t(a,b)}
     <input className="block w-full rounded bg-slate-800 p-2" autoComplete="off" maxLength={k==='reference'?100:80}
      data-attribute={k} value={profiles[id]?.[k]??''} onChange={e=>set({scope,page,profiles:{...profiles,[id]:{...profiles[id],[k]:e.target.value}}})}/>
    </label>)}
  </fieldset>;
 }
 const {points,reason}=source;
 return <details data-testid="building-comparison" className="mt-3 rounded-xl border border-teal-700 p-3">
 <summary>{t('مقارنة المباني بالخصائص وتاريخ البيع','Compare buildings by attributes and sale date')}</summary>
 <p>{t('صفقات مؤهلة بإحداثيات ومعرّف مصدر','Eligible sales with coordinates and a source ID')} · {points.length}</p>
 {reason?<p role="status">{t(...reasons[reason])}</p>:points.length<5?<p>{t(...reasons.SAMPLE)}</p>:<>
 <p>{t('فحص بحثي مؤقت. يلزم تطابق الاستعمال وفارق عمر لا يتجاوز خمس سنوات عند كل بيع، وعرض شارع وطول واجهة ضمن 20% من الأصل. لا تتحقق المراجع آليًا. تُمسح الحقول بتغيير الأصل أو المبيعات أو التاريخ ولا تُصدّر.',
 'Temporary research comparison. Match use, age at sale within five years, and street width and frontage within 20% of the subject. References remain unverified. Editing subject, sales or date clears these fields. They are not exported.')}</p>
 {form('subject',t('الأصل عند التقييم','Subject at valuation'))}
 {points.slice(page*5,page*5+5).map(p=>form(p.index,t('صفقة','Sale')+' '+(p.index+1)+' · '+sales[p.index].date+' · '+fmt(p.km)+t(' كم',' km')))}
 {points.length>5&&<div className="my-3 flex gap-4">
 <button type="button" disabled={!page} onClick={()=>set({...state,page:page-1})}>{t('السابق','Previous')}</button>
 {page+1} / {Math.ceil(points.length/5)}
 <button type="button" disabled={(page+1)*5>=points.length} onClick={()=>set({...state,page:page+1})}>{t('التالي','Next')}</button></div>}
 <button type="button" className="my-3 rounded bg-teal-800 p-2" onClick={()=>set({...state,result:reviewBuilding({...scope,profiles})})}>
 {t('فحص تطابق خصائص المباني','Check building matches')}</button>
 {result&&<div role="status">
 {result.hold&&<p>{t(...reasons[result.hold])}</p>}
 <p>{t('المطابقة','Matches')} {result.matched} / {result.candidates}</p>
 {result.hold!=='SUBJECT'&&<p>{t('أول سبب للاستبعاد لكل صفقة','First exclusion per sale')} · {t('نقص','Missing')} {result.rejected.missing} · {t('استعمال','Use')} {result.rejected.use} · {t('عمر','Age')} {result.rejected.age} · {t('شارع','Street')} {result.rejected.street} · {t('واجهة','Frontage')} {result.rejected.frontage}</p>}
 {result.bands.map(b=><p key={b.radius}>{b.days}{t(' يومًا',' days')} · {b.radius}{t(' كم',' km')} · {b.count}{t(' صفقات',' sales')} · {t('وسيط ريال لكل م² مبني','Median SAR per built m²')} {b.medianSarPerSqm===null?'—':fmt(b.medianSarPerSqm)}
  {b.sensitivity&&<span> · {t('نطاق الوسيط عند حذف صفقة واحدة','Leave-one-out median range')} {fmt(b.sensitivity.low)} – {fmt(b.sensitivity.high)}</span>}</p>)}
 </div>}
 </>}
 </details>;
}
