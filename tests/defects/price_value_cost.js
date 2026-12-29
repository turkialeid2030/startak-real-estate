'use strict';
// Controlled arithmetic examples only. No accuracy cohort is loaded.
const assert=require('node:assert/strict');
const {marketReview}=require('../../src/lifecycle/price-value-cost');
const {compare}=require('../../src/lifecycle/academy');
const asOf='2025-03-01';
const item=(kind,amount)=>({source:kind,amount,date:asOf,kind});
const sales=[9,10,11,12,13].map((v,i)=>({
 kind:'sale',date:'2025-02-28',area:100,amount:100*v,propertyRef:'asset-'+i,source:'transfer-'+i,matched:true
}));
const market={price:item('sale',19000000),value:{...item('market',18000000),checkRef:'cell-2',readback:18000000},cost:item('construction',15000000),
 location:'district',right:'freehold',safety:0,sales};
const x={asOf,propertyRef:'case01',kind:'land',use:'storage',source:'file',sourceDate:'2025-01-01',
 area:100,scenarioSource:'study',discount:12,first:1150,second:1050,limit:1100,market};
const review=patch=>marketReview({...x,market:{...market,...patch}});
const r=review({});
assert.deepEqual(r.issues,[]);
assert.deepEqual([r.priceGap,r.valueCost,r.priceCost],[1e6,3e6,4e6]);
assert.equal(r.premiumPct,100/18);
assert.deepEqual([r.count,r.low,r.high,r.indication],[5,10,12,1100]);
assert.equal(review({price:{...market.price,source:'Market'}}).priceGap,null);
assert.equal(review({price:{...market.price,date:'2025-02-29'}}).valueCost,3e6);
assert.equal(review({cost:item('rent',55)}).cost,null);
assert.equal(review({value:item('offer',22)}).value,null);
assert.equal(review({right:''}).price,null);
assert.equal(review({sales:sales.slice(0,4)}).indication,null);
const wide=review({sales:sales.map((s,i)=>i<3?s:{...s,amount:2000})});
assert.equal(wide.spread,2);
assert.equal(wide.indication,null);
const extra=patch=>review({sales:[...sales,{...sales[0],source:'another',propertyRef:'more',...patch}]});
for(const [patch,reason] of [[{kind:'offer'},'notSale'],[{date:asOf},'date'],[{date:'2023-01-01'},'date'],
 [{date:'2025-03-02'},'date'],[{area:126},'match'],[{matched:false},'match'],[{amount:null},'missing'],
 [{propertyRef:'CASE٠١'},'self'],[{source:'sale'},'self'],[{source:'TRANSFER-١'},'duplicate'],
 [{propertyRef:'Asset-۲'},'duplicate']])assert.equal(extra(patch).checks.at(-1),reason);
assert.equal(extra({area:75}).count,6);
assert.equal(extra({area:125}).count,6);
const p={name:'plan1',basis:'training',method:'lease',capacity:10,rate:5,occupancy:80,months:12,
 delay:0,works:10,reserve:5,expenses:20,exit:140000};
const plans=[p,{...p,name:'plan2',method:'pallet'},...['3','4','5'].map(n=>({...p,name:'plan'+n,method:'sale'}))];
const result=compare(x,plans);
assert.equal(result.flatMap(o=>o.results).length,10);
const [a,b]=result[0].results;
assert.equal(a.decision.total,115015);
assert.equal(a.decision.safeUnit,a.target);
assert.equal(a.decision.pallet,null);
assert.equal(result[1].results[0].decision.pallet,11501.5);
assert.equal(a.decision.holds.includes('owner'),true);
assert.equal(b.decision.holds.includes('owner'),false);
assert.ok(Math.abs(b.npv-a.npv-100*x.area)<.01);
assert.equal(a.decision.budget,b.decision.budget);
assert.equal(a.decision.finalValue,null);
assert.equal(a.decision.transactionAuthorized,false);
assert.equal(compare({...x,market:{}},[p])[0].results[0].npv,a.npv);
assert.ok(compare({...x,market:{...market,safety:10}},[p])[0].results[0].decision.safeUnit<a.target);
assert.equal(compare(x,[{...p,conflict:true},plans[1]])[1].results.length,2);
console.log('PVC arithmetic, exclusions, dispersion, 5 x 2 scenarios, unit separation and holds OK');
const {scenario}=require('../../src/lifecycle/academy');
const exit=a.decision.exitBreakEven;
assert.ok(scenario(x,{...p,exit},x.first).npv>=0);
assert.ok(scenario(x,{...p,exit:exit-.01},x.first).npv<0);
console.log('Minimum net exit verified to one halala');

// Independent reading, discrepant rates and timing of renewal.
const {screenUses}=require('../../src/lifecycle/use-screen');
const checked={...market.value,dcf:true,discount:10,discountCheck:10,cap:8,capCheck:8};
const lease={...p,remaining:6,renewRate:10,renewRef:'renewal',legalRef:'legal',physicalRef:'physical'};
// An audited appraisal alone cannot clear undated comparable evidence.
const unverified=screenUses({...x,discount:0,market:{...market,value:checked}},[lease]);
assert.deepEqual(unverified.cases[0].alternatives[0].holds,['salesHold']);
const cleared=sales.map(s=>({...s,rightsConfirmed:true,knownOn:s.date}));
const screen=(value,plan=lease)=>screenUses({...x,discount:0,market:{...market,value,sales:cleared}},[plan]);
for(const [patch,reason] of [
 [{readback:null},'reading'],[{checkRef:' MARKET '},'reading'],[{readback:17999999.99},'amountConflict'],
 [{discountCheck:10.25},'discountConflict'],[{capCheck:8.25},'capConflict'],[{capCheck:null},'rateMissing']
]){
 const v={...checked,...patch};
 assert(review({value:v}).audit.issues.includes(reason));
 assert(screen(v).cases.every(c=>c.alternatives[0].holds.includes('valuation')));
}
const audited=screen(checked);
const flat=audited.rows[0].results[0],risk=flat.decision.risk;
assert.deepEqual(audited.cases[0].alternatives[0].holds,[]);
assert.equal(risk.renewal,flat.npv+20);
assert.equal(risk.combined,flat.npv+20-14000);
assert.equal(risk.noExit,flat.npv-140000);
assert.equal(risk.exitPV,140000);
assert.equal(screen(checked,{...lease,remaining:12}).rows[0].results[0].decision.risk.renewal,undefined);
const delayed=screen(checked,{...lease,delay:9}).rows[0].results[0];
assert.equal(Math.round((delayed.decision.risk.renewal-delayed.npv)*100),999);
assert(screen(checked,{...lease,renewRef:''}).cases[0].alternatives[0].holds.includes('renewal'));
assert.equal(flat.decision.transactionAuthorized,false);

// Document controls are local and do not constitute independent appraisal.
const {numericCell,reconcileReport}=require('../../src/lifecycle/report-audit');
const {readings}=require('../../src/lifecycle/valuation-controls');
assert.deepEqual(numericCell('١٢٬٣٤٥٫٦٧'),{value:12345.67,percent:false});
assert.deepEqual(numericCell('۹٫۲۵٪'),{value:9.25,percent:true});
for(const s of ['1O0','1,23','2.3.4','10 20','1e3','1,2,333','١٢٣ ريال','-','12.349'])assert.equal(numericCell(s),null);
const packet={...checked,amount:110,readback:110,annual:[11,11],discount:10,discountCheck:10,terminal:110,start:1};
assert.deepEqual(readings(packet).issues,[]);
assert.equal(reconcileReport(packet).table.value,110);
assert.equal(reconcileReport({...packet,start:0}).table.value,121);
assert.equal(reconcileReport({...packet,annual:[11,null]}),null);
assert.equal(reconcileReport({...packet,start:0,annual:[1]}),null);
assert.equal(reconcileReport({...packet,annual:Array(11).fill(11)}),null);
assert.equal(reconcileReport({...packet,terminal:-1}),null);
assert(readings({...packet,terminal:111}).issues.includes('flowConflict'));
assert(screen({...packet,terminal:111}).cases[0].alternatives[0].holds.includes('valuation'));
const cell={text:11,image:11,ref:'a'.repeat(64)+'-p2-n4',percent:false,date:asOf};
const imported={...packet,cells:{year1:cell}};
assert.equal(readings(imported).cells.year1.ref,cell.ref);
for(const v of [{image:12},{date:'2024-02-03'},{ref:'unknown'},{percent:true}])
 assert(readings({...packet,cells:{year1:{...cell,...v}}}).issues.includes('cellConflict'));
assert(readings({...imported,annual:[11,12]}).issues.includes('cellConflict'));
console.log('Report cells, provenance, dual discounting and held ranking verified');
const pair={...packet,peer:120,peerDate:asOf,cells:{
 amount:{...cell,text:110,image:110},peer:{...cell,ref:'b'.repeat(64)+'-p3-n1',text:120,image:120}}};
assert.equal(readings(pair).comparison.gap,10);
assert(readings(pair).issues.includes('peerConflict'));
assert(readings({...pair,peerDate:'2022-01-02'}).issues.includes('peerScope'));
assert(readings({...pair,cells:{...pair.cells,peer:{...pair.cells.peer,ref:'a'.repeat(64)+'-p5-n2'}}}).issues.includes('peerScope'));
const pctCell={...cell,text:10,image:10,percent:true};
assert(readings({...packet,cells:{discount:pctCell,discountCheck:pctCell}}).issues.includes('sameCell'));

// Aligned tables are evidence proposals, not financial inputs.
const {reportDate,detectTables,summarize,basis,explain,crossReview}=require('../../src/lifecycle/report-tables');
assert.equal(reportDate('Date of Valuation: 31 February 2025'),null);
assert.equal(reportDate('Date of Valuation: 1 March 2025'),asOf);
assert.equal(reportDate('تاريخ التقييم 2025-03-01'),asOf);
const rows=[
 ['Date of Valuation: 1 March 2025'],['Year','1','2','Exit Value'],
 ['Gross Passing Rent','120','140'],['Operational Cost','20','30'],
 ['Net Current Rent','100','110','1000'],['Exit Yield','8%'],
 ['Discount Rate','10%'],['Fair Value (SAR)','1000']
];
const parts=rs=>rs.flatMap((r,y)=>r.map((str,i)=>({str,x:i*80,y:y*10,ref:'a'.repeat(64)+'-p1-n'+(y*10+i),...numericCell(str)})));
const auditTable=summarize(detectTables(parts(rows))[0]);
assert.equal(auditTable.start,1);
assert.equal(detectTables(parts([...rows,...rows])).length,2);
assert.equal(detectTables(parts(rows.filter(r=>r[0]!=='Discount Rate'))).length,0);
assert.equal(detectTables(parts(rows.map(r=>r[0]==='Year'?['Year','1','3','Exit Value']:r))).length,0);
assert.equal(detectTables(parts(rows.map(r=>r[0]==='Operational Cost'?['Operational Cost','-','30']:r)))[0].expenses,null);
const months=Array.from({length:12},()=>({due:10,receipts:13,advance:1,arrearsCollected:2,expenses:2}));
const baseFor=(ms,complete=true)=>basis({months:ms,leases:[{rent:120}],asOf,expenses:20},{base:{egiSar:120},annual:[{noi:100}]},{complete});
assert.equal(baseFor(months.slice(1)).observed,null);
assert.equal(baseFor(months,false).contract,null);
const controls={table:auditTable,cells:{amount:{ref:auditTable.amountRef}},date:asOf,amount:1000};
const flags=[];
const link=crossReview(controls,baseFor(months),flags);
assert.equal(link.gaps.current,0);
assert.equal(link.gaps.paid,-4);
assert.deepEqual(flags,['tableGap']);
const invalid=[];
crossReview({...controls,date:'2024-02-29'},baseFor(months),invalid);
assert.deepEqual(invalid,['tableScope']);
const change=explain(auditTable,{...auditTable,net:[120,130],terminal:1100,amount:1100,discount:11});
assert.equal(Math.round(100*(change.income+change.disposal+change.discount+change.residual)),10000);
assert.equal(explain(auditTable,{...auditTable,start:0}),null);
assert.equal(explain(auditTable,{...auditTable,date:'2025-04-01'}),null);
console.log('Table boundaries, dates, incomplete costs, current collections and appraisal differences verified');

// Diagnostic evidence envelope with no implicit investment authority.
const {ceiling}=require('../../src/lifecycle/evidence-range');
const sourced=sales.map((s,i)=>({...s,amount:980+10*i,rightsConfirmed:true,knownOn:s.date}));
const evidence={location:'test',right:'freehold',sales:sourced,safety:5,compareIncome:true,capRef:'yield-1',
 capDate:asOf,independenceRef:'scope-1',fees:10};
const recordBasis={date:asOf,area:100,contract:120,cap:10,income:120,expenses:20,noi:100,observed:{due:120,current:120,expenses:20}};
const envelope=(patch={},b={})=>marketReview({...x,market:{...evidence,...patch},recordBasis:{...recordBasis,...b}}).range;
const qualified=envelope();
assert.equal(qualified.capValue,1000);
assert.deepEqual(qualified.bounds,{low:995,high:1005});
assert.equal(qualified.finalValue,null);
for(const patch of [{capDate:'2024-01-01'},{capRef:'TRANSFER-٠'},{fees:-1,independenceRef:null},
 {sales:sourced.slice(1)},{sales:sourced.map(s=>({...s,knownOn:asOf}))}])assert.equal(envelope(patch).bounds,null);
for(const patch of [{observed:null},{contract:null},{cap:0},{area:99},{noi:150}])assert.equal(envelope({},patch).bounds,null);
const lower=(review,patch={})=>ceiling({...x,market:{...evidence,...patch}},lease,{initial:900,npv:200,negotiation:11,price:10},
 {issues:[],lowerExit:100,combined:80,exitShare:80},review);
assert.equal(lower(qualified).unit,9.21);
assert.equal(lower(qualified).total,921);
assert(lower(qualified).holds.includes('aboveLimit'));
assert.equal(lower(qualified,{fees:null}).unit,null);
assert.equal(lower(qualified,{fees:1000}).unit,null);
assert.equal(lower(envelope({},{observed:{current:119,due:120,expenses:20}})).unit,null);
assert.equal(lower(envelope({},{expiring:true})).unit,null);
assert.equal(reportDate('تاريخ القيمة ٠١/٠٣/٢٠٢٥ م'),asOf);
assert.equal(reportDate('تاريخ التقييم ٢٩/٠٢/٢٠٢٥'),null);
const names=['تاريخ التقدير ٠١/٠٣/٢٠٢٥','العام','إجمالي الدخل الإيجاري','المصاريف التشغيلية','صافي الدخل من التشغيل','معدل الرسملة عند التخارج','نسبة الخصم','القيمة السوقية ريال'];
const rtl=parts(rows.map((row,i)=>[names[i],...row.slice(1).map(n=>n==='Exit Value'?'القيمة النهائية':n)]))
 .map(v=>({...v,x:500-v.x}));
const Arabic=summarize(detectTables(rtl)[0]);
assert.equal(Arabic.date,asOf);
assert.deepEqual(Arabic.net,[100,110]);
assert.equal(Arabic.terminal,1000);
console.log('Evidence eligibility, scope, affordability, stress, Arabic dates and RTL columns verified');

{
 const {saleInfluence}=require('../../src/lifecycle/sale-influence');
 const sample=[...sales,{...sales[0],source:'transfer-6',propertyRef:'asset-6',amount:10000}].map(s=>({...s,knownOn:s.date,rightsConfirmed:true}));
 const study={...x,market:{...market,sales:sample}};
 const ref={source:'index-test',date:'2025-02-28',pct:'10'};
 const test=values=>saleInfluence(study,{2:values});
 const original=JSON.stringify(study);
 assert.equal(saleInfluence(x).rows.length,0);
 const audit=test({time:ref});
 assert.equal(audit.base,1150);
 assert.equal(audit.groups.outliers.delta,-50);
 assert.equal(audit.groups.missing,6);
 assert.equal(audit.scenario,1205);
 assert.equal(audit.rows[0].removalDelta,50);
 assert.equal(audit.rows[5].removalDelta,-50);
 assert.equal(audit.rows[5].unusual,true);
 assert.equal(audit.rows[2].scenarioRemovalDelta,-5);
 assert.equal(audit.transactionAuthorized,false);
 assert.equal(audit.finalValue,null);
 assert.equal(test({size:ref,time:{...ref,pct:'-10'}}).scenario,1150);
 for(const patch of [{source:''},{source:'transfer-2'},{date:asOf},{pct:'12%'},{pct:'20.01'},{pct:'-100'}])
  assert.equal(test({location:{...ref,...patch}}).scenario,null);
 assert.equal(test({age:ref,use:ref,frontage:ref}).scenario,null);
 assert.equal(test({time:{...ref,pct:20},location:{...ref,pct:-20},age:ref}).scenario,null);
 const subset=saleInfluence({...study,market:{...market,sales:sample.slice(0,5)}});
 assert.equal(subset.base,1100);
 assert(subset.rows.every(r=>r.removalDelta===null));
 assert.equal(JSON.stringify(study),original);
 const ranked=saleInfluence({...study,market:{...market,sales:sample.map((s,i)=>i?s:{...s,area:90,date:'2025-02-01'})}});
 assert.equal(ranked.rows.at(-1).index,0);
 assert.equal(ranked.rows.at(-1).dominatedBy,5);
 console.log('Dated sales ranking, omission, outlier and adjustment holds verified.');
}

{
 const {calibrationReview}=require('../../src/lifecycle/calibration-review');
 const six=[980,990,1000,1010,1020,1030].map((amount,i)=>({...sourced[0],amount,source:'sale-'+i,propertyRef:'unit-'+i}));
 const study={...x,kind:'commercial',market:{...evidence,sales:six,cost:item('replacement',500)},recordBasis};
 const p={factor:'location',confirmed:true,from:'district A',to:'district B',
  pairs:[0,2,4].map(i=>({a:i,b:i+1,source:'pair-'+i,date:'2025-02-28'}))};
 const c={landArea:100,landRate:6,buildingArea:100,buildingRate:5,depreciation:20,confirmed:true,date:asOf,landRef:'land-1',depreciationRef:'loss-1'};
 const calibrated=(a={},b={},y=study)=>calibrationReview(y,{...p,...a},{...c,...b});
 const before=JSON.stringify(study),v=calibrated();
 assert.equal(v.weighted.value,1005);
 assert.equal(v.stability.maxOrdinary,5);
 assert.equal(v.stability.maxWeighted,5);
 assert.equal(v.stability.held,0);
 assert.equal(v.pairs.windowEnd,'2026-02-28');
 assert.equal(v.pairs.id,calibrated({from:' DISTRICT   A '}).pairs.id);
 assert.notEqual(v.pairs.id,calibrated({from:p.to,to:p.from}).pairs.id);
 assert.equal(v.pairs.proofs[1].a.source,'sale-2');
 assert.equal(v.methods.bridge.noi,100.5);
 assert.equal(v.methods.bridge.landRate,6.05);
 assert.equal(v.methods.bridge.cap,10000/1005);
 const five=calibrated({},{},{...study,market:{...study.market,sales:six.slice(1)}});
 assert.equal(five.stability.held,5);
 assert.equal(five.stability.maxWeighted,null);
 assert(five.stability.omissions.every(o=>o.weighted===null&&o.ordinary===null));
 assert(Math.abs(v.pairs.coefficient-1)<1e-8);
 assert.equal(v.methods.cost.valueSar,1000);
 assert.deepEqual(v.methods.bounds,{low:1000,high:1010});
 assert.equal(v.finalValue,null);assert.equal(v.transactionAuthorized,false);
 for(const to of ['0','5',5])assert(Math.abs(calibrated({factor:'age',from:'10',to}).pairs.coefficient-1)<1e-8);
 for(const to of ['','10','010','-1','501',null,'1.5'])assert.equal(calibrated({factor:'age',from:'10',to}).pairs.coefficient,null);
 assert.equal(calibrated({confirmed:false}).pairs.coefficient,null);
 for(const patch of [{source:'SALE-٠'},{a:1},{date:asOf},{source:'pair-2'},{b:2}])
  assert.equal(calibrated({pairs:[{...p.pairs[0],...patch},...p.pairs.slice(1)]}).pairs.coefficient,null);
 for(const patch of [{landRef:'sale-0'},{buildingRate:6},{date:'2025-02-20'},{landRate:11},{depreciation:60},{confirmed:false},{depreciation:''}])
  assert.equal(calibrated({},patch).methods.bounds,null);
 assert.equal(calibrated({}, {},{...study,kind:'land'}).methods.bounds,null);
 const changed=calibrated({},{},{...study,market:{...study.market,sales:six.map((s,i)=>i===0?{...s,date:'2024-06-15'}:s)}});
 assert.equal(changed.pairs.reason,'date');
 assert(changed.weighted.entries.find(r=>r.index===0).weight<1/6);
 assert.equal(changed.weighted.value,1010);
 assert.equal(changed.stability.difference,5);
 assert.equal(changed.stability.maxWeighted,10);
 assert.equal(changed.stability.omissions.find(o=>o.index===0).weighted,0);
 assert.equal(JSON.stringify(study),before);
 console.log('Pair isolation, weighted median and three-method cost reconciliation verified.');
}

{
 const rows=sourced.map((s,i)=>({...s,saleLocation:' DISTRICT ',saleClass:'land',saleUse:x.use,
  saleRight:market.right,rightsRef:'review-'+i,rightsOn:s.knownOn}));
 const assess=(patch={},extra={})=>review({sales:[{...rows[0],...patch},...rows.slice(1)],...extra});
 assert.equal(assess().datedIndication,1000);
 assert.equal(assess().detailed,true);
 assert.equal(review({sales:sourced}).detailed,false);
 assert.equal(review({sales:sourced,detailedSales:true}).count,0);
 assert.equal(assess({}, {sales:[rows[0],...sourced.slice(1)]}).count,1);
 for(const [reason,patch] of Object.entries({
  saleLocation:{saleLocation:'elsewhere'},saleClass:{saleClass:'warehouse'},saleUse:{saleUse:'other'},
  saleRight:{saleRight:'lease'},rightsRef:{rightsRef:'TRANSFER-٠'},rightsOn:{rightsOn:asOf},
  rightsReview:{rightsConfirmed:false},duplicate:{source:'asset-١'},self:{source:x.propertyRef}
 })){
  const result=assess(patch);
  assert.equal(result.checks[0],reason);
  assert.equal(result.datedIndication,null);
 }
 for(const rightsOn of ['','2025-02-27','2025-02-29'])assert.equal(assess({rightsOn}).count,4);
 assert.equal(assess({kind:'offer'}).checks[0],'notSale');
 assert.equal(assess().closeDays,1);
 assert.equal(assess({area:110,date:'2024-09-02'}).closeDays,2);
 assert.deepEqual(assess({area:110,date:'2024-09-02'}).proximity[0],{days:180,gapPct:10,near:true,recent:true});
 const far=assess({area:111,date:'2024-09-01'}).proximity[0];
 assert(!far.near&&!far.recent);
 assert.equal(assess({linkRef:'unknown'}).checks[0],'linkInvalid');
 const linked=rows.map((s,i)=>({...s,linkRef:i===0?'Group-١':i===1?' group-1 ':''}));
 assert.deepEqual(review({sales:linked}).checks.slice(0,2),['linked','linked']);
 const same=assess({amount:rows[1].amount});
 assert.deepEqual(same.checks.slice(0,2),['sameEvent','sameEvent']);
 assert.equal(same.count,3);
 assert.equal(same.proximity[0],null);
 assert.equal(assess({amount:rows[1].amount,kind:'offer'}).checks[1],'eligible');
 assert.equal(assess({amount:rows[1].amount,date:'2025-02-27'}).checks[1],'eligible');
 assert.equal(review({sales:sourced}).proximity,null);
 const base=assess().cluster;
 assert.deepEqual(base.day,{distinct:1,largest:5,remaining:0});
 assert.equal(base.project,null);
 assert.equal(base.unknown,5);
 const mix=rows.map((r,i)=>({...r,projectRef:['Block-١',' block-1 ','block-2','unknown',''][i]}));
 const checked=review({sales:mix});
 assert.deepEqual(checked.cluster.project,{distinct:2,largest:2,remaining:1});
 assert.equal(checked.cluster.unknown,2);
 assert.equal(checked.datedIndication,assess().datedIndication);
 assert.deepEqual(checked.cluster,review({sales:mix.slice().reverse()}).cluster);
 assert.equal(assess({area:111}).cluster.count,4);
 assert.equal(assess({area:110}).cluster.area.remaining,1);
 assert.equal(assess({date:'2024-09-01'}).cluster.count,4);
 assert.equal(same.cluster.count,3);
 assert.equal(review({sales:sourced}).cluster,null);
 assert.equal(review({location:'City/ أخرى',sales:rows.map(r=>({...r,saleLocation:'City/ أخرى'}))}).count,0);
 console.log('Detailed sale scope, independent evidence reference and review chronology checked.');
}

{
 const {saleInfluence}=require('../../src/lifecycle/sale-influence');
 const salesByProject=[90,95,98,100,102,105,110,160,170].map((amount,i)=>({...sourced[0],
  amount,propertyRef:'asset-'+i,source:'trade-'+i,projectRef:['AA','aa','CC','DD','EE','FF','GG','BB','bb'][i],
  saleLocation:market.location,saleClass:x.kind,saleUse:x.use,saleRight:market.right,rightsRef:'record-'+i,rightsOn:'2025-02-28'}));
 const run=list=>saleInfluence({...x,market:{...market,sales:list}});
 const a=run(salesByProject),b=run(salesByProject.slice().reverse());
 assert.deepEqual(a.groups.outliers,{indices:[7,8],remaining:7,reason:null,delta:-2});
 assert.equal(a.groups.projects.length,2);
 assert.deepEqual(a.groups.projects.map(g=>g.delta),[3,-2]);
 assert.deepEqual(b.groups.projects.map(g=>g.delta),[-2,3]);
 const partial=run(salesByProject.map((r,i)=>i?r:{...r,projectRef:'unknown'}));
 assert.equal(partial.groups.missing,1);
 assert.equal(partial.groups.projects.length,0);
 assert.equal(partial.base,a.base);
 assert.equal(run(salesByProject.slice(0,6)).groups.projects[0].reason,'thin');
 const wide=run(salesByProject.map((r,i)=>({...r,amount:[10,11,80,90,95,96,98,100,101][i],projectRef:i>=7?'ZZ':'single-'+i})));
 assert.equal(wide.groups.projects[0].reason,'wide');
 assert.equal(wide.groups.projects[0].delta,null);
 console.log('Joint outliers, tied project omissions, missing coverage and dispersion verified.');
}

// V12.3. Closed-form sale: no interim flows, 10% stressed exit, 12-month term.
{
 const terms={...x,first:11,second:9,limit:12,discount:12,recordBasis,market:{...evidence,fees:10,safety:5}};
 const plan={...lease,method:'sale',exit:1120,works:0,reserve:0,expenses:0};
 const run=(patch={},change={})=>compare({...terms,...patch},[{...plan,...change}])[0].results[0].decision.ceiling;
 const c=run();
 assert.deepEqual(qualified.scenarios,{conservative:995,central:1000,optimistic:1005,salesWeight:.5,incomeWeight:.5});
 assert.equal(envelope({capRef:''}).scenarios,null);
 assert.equal(envelope({},{noi:102}).scenarios.central,1010);
 assert.deepEqual(c.binding,['stress']);
 assert.equal(c.target.baseAfterFees,-110);
 assert.equal(c.target.stressLoss,100);
 assert.equal(c.target.stressedAfterFees,-210);
 assert.equal(c.unit,8.45);assert.equal(c.total,845);
 assert.equal(c.aboveRange,95);assert.equal(c.requiredReduction,255);
 assert.equal(c.target.atLimitNpv,45);
 assert.deepEqual(c.sensitivity.map(v=>v.rate),[11,12,13]);
 for(const v of c.sensitivity){
  const budget=(.9*1120/(1+v.rate/100)-10)*.95;
  assert(v.total<=budget+1e-6&&v.total+1>budget);
  assert(v.atLimitNpv>=0);
 }
 assert.equal(run({limit:7}).unit,7);
 assert.equal(run({first:9}).unit,c.unit);
 assert.equal(run({discount:0}).sensitivity.length,2);
 assert.equal(run({discount:100}).sensitivity.length,2);
 assert.equal(run({market:{...terms.market,accessState:'restricted'}}).unit,null);
 assert.equal(run({market:{...terms.market,indicator:{}}},lease).unit,null);
 assert.equal(run({}, {exit:0}).unit,null);
 assert.equal(run({}, {exit:3000}).unit,9.95);
 const {saleInfluence}=require('../../src/lifecycle/sale-influence');
 assert.equal(saleInfluence(terms).priority.unavailable,5);
 const sixth={...sourced[0],source:'sale-6',propertyRef:'property-6',amount:1030};
 const influence=saleInfluence({...terms,market:{...evidence,sales:[...sourced,sixth]}});
 assert.equal(influence.priority.maximum,5);assert.equal(influence.priority.indices.length,6);
 console.log('Uncertainty, discounted stress, binding constraints, site holds and omission ties verified');
}
