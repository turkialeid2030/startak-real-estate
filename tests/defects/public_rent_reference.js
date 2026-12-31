'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {parsePublicRentCsv,selectPublicRents}=require('../../src/reporting/public-rent-reference');
const raw=fs.readFileSync('public/market-data/rega-riyadh-q1-2026.csv');
assert.equal(crypto.createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'be8c22ec87c7688cdaefeec86538fb1bab8bc254');
const rows=parsePublicRentCsv(raw.toString('utf8'));
assert.equal(rows.length,3534);
assert.ok(rows.every(r=>r.year===2026&&r.quarter===1&&r.vatBasis==='UNKNOWN'));
const malqa=selectPublicRents(rows,'الرياض','الملقا');
assert.ok(malqa.length>=3);
assert.equal(malqa.find(r=>r.kind==='شقة').count,3330);
assert.equal(malqa.find(r=>r.kind==='شقة').reportedRentSar,53921.96);
assert.equal(malqa.find(r=>r.kind==='مكتب').reportedRentSar,null);
assert.equal(selectPublicRents(rows,'الرياض','').length,0);
assert.equal(selectPublicRents(rows,'جدة','الملقا').length,0);
assert.throws(()=>parsePublicRentCsv('bad'));
console.log('PUBLIC_RENT_REAL_DATA=PASS rows='+rows.length+' districtRows='+malqa.length);

const manifest=JSON.parse(fs.readFileSync('public/market-data/rental-manifest.json','utf8'));
assert.ok(manifest.files.length>=65&&manifest.files.length<=260);
assert.equal(new Set(manifest.files.map(f=>f.region.toLowerCase())).size,13);
let total=0;const periods=new Set();let historicalRiyadh=0;
for(const f of manifest.files){
 const id=f.region.toLowerCase()+':'+f.year+':'+f.quarter;assert.ok(!periods.has(id));periods.add(id);
 const raw=fs.readFileSync('public/market-data/'+f.filename);
 assert.equal(crypto.createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),f.gitBlobSha);
 const records=parsePublicRentCsv(raw.toString('utf8'));
 assert.equal(records.length,f.rows);
 assert.ok(records.every(r=>r.year===f.year&&r.quarter===f.quarter&&r.vatBasis==='UNKNOWN'));
 total+=records.length;if(f.region.toLowerCase()==='riyadh'&&f.year===2025)historicalRiyadh+=records.length;
}
assert.ok(total>=90497);assert.ok(historicalRiyadh>=12495);
for(const year of [2025,2026])for(const quarter of (year===2025?[1,2,3,4]:[1]))assert.equal(new Set(manifest.files.filter(f=>f.year===year&&f.quarter===quarter).map(f=>f.region.toLowerCase())).size,13);
assert.equal(manifest.files.filter(f=>f.derivation?.method==='EXACT_PERIOD_ROW_FILTER_V1'&&f.year===2025).length,4);
console.log('PUBLIC_RENT_NATIONAL=PASS regions=13 rows='+total);

const {buildRentalTrend}=require('../../src/reporting/public-rent-trend');
const scope={region:'الرياض',city:'الرياض',district:'الملقا',kind:'شقة',classification:'سكني'};
const historical=parsePublicRentCsv(fs.readFileSync('public/market-data/Rental-indicators-in-Riyadh-region-1st-Q-2025.csv','utf8'));
const series=buildRentalTrend([...historical,...rows],scope);
assert.equal(series.length,2);
assert.equal(series[0].rentSar,53248.04);assert.equal(series[1].rentSar,53921.96);
assert.equal(series[1].rentYoYPct,1.27);assert.equal(series[1].rentPerSqmYoYPct,.23);
const row=rows.find(r=>r.city===scope.city&&r.district===scope.district&&r.kind===scope.kind&&r.classification===scope.classification);
assert.equal(buildRentalTrend([row,row],scope)[0].status,'AMBIGUOUS');
assert.equal(buildRentalTrend([{...row,count:2}],scope)[0].rentSar,null);
assert.equal(buildRentalTrend([{...row,reportedRentSar:null,reportedRentPerSqmSar:null}],scope)[0].status,'NO_PRICE');
assert.equal(buildRentalTrend([row],scope)[0].rentYoYPct,null);
assert.equal(buildRentalTrend([row],{...scope,city:'جدة'}).length,0);
assert.throws(()=>buildRentalTrend([row],{...scope,kind:''}),/SCOPE_REQUIRED/);
console.log('PUBLIC_RENT_TREND=PASS real source comparison and guarded scenarios');

const {buildDistrictRentMatrix}=require('../../src/reporting/public-rent-district-matrix');
const matrixScope={region:'الرياض',city:'الرياض',kind:'شقة',classification:'سكني',year:2026,quarter:1};
const matrix=buildDistrictRentMatrix(rows,matrixScope);
assert.ok(matrix.comparableDistricts>=3);
assert.equal(matrix.geometryAvailable,false);assert.equal(matrix.valuationEligible,false);
assert.equal(matrix.districts.find(d=>d.district==='الملقا').reportedRentPerSqmSar,433.73);
assert.ok(matrix.districts.every(d=>d.relativeBand===null||[0,1,2,3,4].includes(d.relativeBand)));
assert.equal(buildDistrictRentMatrix([row,row],matrixScope).districts[0].status,'AMBIGUOUS');
assert.equal(buildDistrictRentMatrix([{...row,count:1}],matrixScope).districts[0].relativeBand,null);
assert.equal(buildDistrictRentMatrix([row],{...matrixScope,quarter:2}).districts.length,0);
console.log('PUBLIC_RENT_DISTRICT_MATRIX=PASS real district comparison and guarded bands');

{
 const {qualityIndex}=require('../../src/reporting/indicator-quality');
 const olaya=selectPublicRents(rows,'الرياض','العليا');
 const shop=olaya.find(r=>r.kind==='محل'),flat=olaya.find(r=>r.kind==='شقة');
 const classify=qualityIndex(rows);
 assert.equal(classify(shop).status,'MISSING');
 assert.equal(classify(flat).status,'COMPLETE');
 assert.equal(classify(flat).coverage[2].total,8);
 assert.equal(classify(flat).coverage[2].complete,5);
 assert.equal(qualityIndex([flat,{...flat,district:' '+flat.district}])(flat).status,'DUPLICATE');
 for(const [change,status] of [[{count:2},'THIN'],[{count:null},'THIN'],[{reportedRentPerSqmSar:null},'PARTIAL'],[{district:''},'SCOPE']]){
  const one={...flat,...change};
  assert.equal(qualityIndex([one])(one).status,status);
 }
 const distinct=qualityIndex([flat,{...flat,region:'another'},{...flat,quarter:2}]);
 assert.equal(distinct(flat).coverage[0].total,1);
}
{
 const {matchesUse,qualityIndex}=require('../../src/reporting/indicator-quality');
 assert(!matchesUse({kind:'commercial',use:'apartment'},'شقة','سكني'));
 assert(matchesUse({kind:'complex',use:'apartment'},'شقة','سكني'));
 const q=qualityIndex(rows)(rows.find(r=>r.kind==='محل'&&r.district==='العليا'));
 assert.equal(q.coverage[4].complete,0);
}

{
 const {commercialGap}=require('../../src/reporting/commercial-rent-gap');
 const {emptyHistory,appendIndicator}=require('../../src/reporting/saudi-rent-indicator-history');
 const {VERSION,SOURCES}=require('../../src/reporting/saudi-rent-indicator-snapshot');
 const r=rows.find(x=>x.kind==='محل'&&x.district==='العليا');
 const segment={kind:'RETAIL_SHOP',subtype:'retail',areaBasis:'NLA'};
 const x={...segment,version:VERSION,city:r.city,district:r.district,sourceId:'REGA',sourceUrl:SOURCES.REGA.url,
  attribution:'test only',sourceRef:'fixture',periodStart:'2026-01-01',periodEnd:'2026-03-31',publishedDate:'2026-04-20',
  observedDate:'2026-05-01',priceSource:'REGISTERED',metric:'MEAN_ANNUAL_SAR_PER_UNIT',valueSar:12000,
  sampleCount:r.count,vatBasis:'EXCLUDED',declaredVatRate:null,vatRef:null};
 const y={...x,metric:'MEAN_ANNUAL_SAR_PER_SQM',valueSar:240};
 const gap=(...inputs)=>commercialGap(r,inputs.reduce(appendIndicator,emptyHistory()),segment,'2026-06-01');
 assert.equal(gap().status,'ABSENT');
 assert.equal(gap(x).status,'PARTIAL');
 assert.equal(gap(x,y).status,'CONTEXT');
 assert.equal(gap(y,x).transactionAuthorized,false);
 assert.equal(gap(x,{...y,sourceRef:'other'}).status,'CONFLICT');
 assert.equal(gap(x,{...x,valueSar:8000,observedDate:'2026-05-02'}).status,'CONFLICT');
 assert.equal(gap({...x,sampleCount:4}).status,'CONFLICT');
 for(const change of [{priceSource:'ASKING'},{sampleCount:1},{vatBasis:'UNKNOWN'},{periodStart:'2026-01-02'},
  {district:'other'},{subtype:'other'},{areaBasis:'WHOLE_LEASE_AREA'},{observedDate:'2026-07-01'}])
  assert.equal(gap({...x,...change}).status,'ABSENT');
 assert.equal(commercialGap(r,{},segment,'2026-06-01').status,'INVALID');
 assert.equal(r.reportedRentSar,null);
 console.log('Commercial archive scope, conflicts, VAT, dated evidence and missing rent checks passed.');
}

{
 const {commercialReview}=require('../../src/reporting/commercial-rent-gap');
 const r=rows.find(x=>x.kind==='محل'&&x.district==='العليا');
 const record={city:r.city,district:r.district,districtId:1,year:r.year,quarter:r.quarter,
  unitName:'shop',digest:'a'.repeat(64),avg:50,sumRent:200,sumMaxCount:4,sumDeals:7};
 const review=(...records)=>commercialReview(JSON.stringify({schema:'REGA_COMMERCIAL_REVIEW_1',rows:records}));
 const pick=review(record),matched=pick(r);
 assert.equal(matched.deals,7);
 assert.equal(matched.denominator,4);
 assert.equal(matched.delta,7-r.count);
 assert.equal(matched.displayedPerSqm,50);
 assert.equal(matched.transactionAuthorized,false);
 assert.equal(matched.sourceAuthenticated,false);
 assert.equal(review({...record,sumMaxCount:2,sumRent:100})(r).displayedPerSqm,null);
 for(const change of [{quarter:2},{district:'other'},{city:'other'},{region:'other'},{classification:'سكني'},{kind:'مكتب'}])
  assert.equal(pick({...r,...change}),null);
 for(const change of [{sumDeals:3},{avg:51},{unitName:'floor'},{quarter:0},{digest:''},{sumMaxCount:0}])
  assert.throws(()=>review({...record,...change}));
 assert.throws(()=>review(record,record));
 assert.throws(()=>review(record,{...record,unitName:'office_space',digest:'b'.repeat(64)}));
 assert.throws(()=>review(record,{...record,district:'other',districtId:2}));
 console.log('Commercial denominator, count delta, source scope and valuation exclusion verified.');
}
{
 const {commercialReview}=require('../../src/reporting/commercial-rent-gap');
 const x={city:'جدة',cityId:18394,district:'العزيزية',districtId:1,year:2026,quarter:1,unitName:'shop',
  digest:'a'.repeat(64),avg:100,sumRent:400,sumMaxCount:4,sumDeals:8};
 const y={...x,city:'مكة المكرمة',cityId:15423,digest:'b'.repeat(64),sumDeals:6};
 const parse=(...data)=>commercialReview(JSON.stringify({schema:'REGA_COMMERCIAL_REVIEW_1',rows:data}));
 const pick=parse(x,y),row={...x,region:'مكة المكرمة',classification:'تجاري',kind:'محل',count:10};
 for(const [count,pattern] of [[0,'UNKNOWN'],[3,'BELOW_BOTH'],[4,'DENOMINATOR_ONLY'],[5,'BETWEEN'],[8,'DEALS_ONLY'],[9,'ABOVE_DEALS']]){
  const value=pick({...row,count}),c=value.reconciliation;
  assert.equal(c.pattern,pattern);
  assert.equal(c.causeVerified,false);
  assert.equal(c.independenceVerified,false);
  assert.equal(c.dealsLessDenominator,4);
  if(count)assert.equal(value.delta+c.fileLessDenominator,c.dealsLessDenominator);
  else assert.equal(c.fileLessDenominator,null);
 }
 assert.equal(parse({...x,sumDeals:4})({...row,count:4}).reconciliation.pattern,'ALL_EQUAL');
 assert.equal(pick({...row,district:' العزيزية  '}).deals,8);
 assert.throws(()=>parse({...x,district:'أخرى'}));
 assert.throws(()=>parse(x,{...x,district:'  العزيزية '}));
 assert.equal(pick(row).relativeDeltaPct,-20);
 assert.equal(pick(row).denominatorPct,50);
 assert.equal(pick({...row,city:y.city}).deals,6);
 assert.equal(pick({...row,count:0}).relativeDeltaPct,null);
 assert.equal(pick({...row,count:8}).agreement,'COUNT_ONLY');
 assert.equal(pick(row).valuationEligible,false);
 assert.equal(pick(row).confidenceInterval,null);
 assert.equal(pick({...row,region:'الرياض'}),null);
 assert.throws(()=>parse({...x,cityId:y.cityId}));
 console.log('Commercial district and city separation verified.');
}

(async()=>{
 const {readRentSnapshot}=require('../../src/reporting/public-rent-reference');
 const manifest=JSON.parse(fs.readFileSync('public/market-data/rental-manifest.json','utf8'));
 const file=manifest.files.find(f=>f.filename==='rega-riyadh-q1-2026.csv');
 const bytes=Uint8Array.from(raw).buffer;
 assert.equal((await readRentSnapshot(bytes,file)).length,file.rows);
 await assert.rejects(readRentSnapshot(bytes,{...file,quarter:2}),/PUBLIC_RENT_SCOPE/);
 new Uint8Array(bytes)[bytes.byteLength-1]^=1;
 await assert.rejects(readRentSnapshot(bytes,file),/PUBLIC_RENT_BLOB/);
 console.log('Catalog scope and modified file rejection verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});

{
 const {commercialReview}=require('../../src/reporting/commercial-rent-gap');
 const row=rows.find(x=>x.kind==='محل'&&x.district==='العليا');
 const item={city:row.city,district:row.district,districtId:1,year:2026,quarter:1,
  unitName:'shop',digest:'c'.repeat(64),avg:50,sumRent:200,sumMaxCount:4,sumDeals:7};
 const dates={periodStart:'2026-01-01',periodEnd:'2026-03-31',publishedDate:'2026-04-01',observedDate:'2026-04-02',sourceRef:'TEST-ONLY'};
 const parse=(...items)=>commercialReview(JSON.stringify({schema:'REGA_COMMERCIAL_REVIEW_1',rows:items}));
 const test=(asOf,patch={},fileObserved='2026-04-03')=>parse({...item,periodEvidence:{...dates,...patch}})(row,{asOf,fileObserved});
 assert.equal(parse(item)(row).period.status,'UNDATED');
 assert.equal(parse(item)(row,{asOf:'2026-04-04'}).period.status,'MISSING');
 for(const [a,p,f,expected] of [
  ['2026-03-30',{},undefined,'OPEN'],['2026-04-02',{},undefined,'FUTURE'],
  ['2026-04-01',{},'2026-04-01','FUTURE'],['2026-04-04',{observedDate:'2026-03-31'},undefined,'INVALID'],
  ['2026-04-04',{periodStart:'2026-02-01'},undefined,'MISMATCH'],
  ['2026-04-04',{periodEnd:'2026-02-29'},undefined,'INVALID'],
  ['2026-04-04',{sourceRef:''},undefined,'INVALID'],['2026-04-04',{},'','INVALID'],
  ['2027-04-01',{},undefined,'STALE']]){
   const r=test(a,p,f);assert.equal(r.period.status,expected);assert.equal(r.displayedPerSqm,null);
   assert.equal(r.valuationEligible,false);assert.equal(r.deals,7);
 }
 assert.equal(test('2027-03-31').period.days,365);
 assert.equal(test('2027-03-31').period.status,'ALIGNED');
 const datedReview=(count,deals)=>parse({...item,sumDeals:deals,periodEvidence:dates})({...row,count},{asOf:'2026-04-03',fileObserved:'2026-04-03'});
 for(const [count,deals,checks] of [[4,4,[]],[7,7,['DENOMINATOR']],[5,4,['POPULATION']],[null,7,['POPULATION','DENOMINATOR']]]){
  const reviewed=datedReview(count,deals);
  assert.deepEqual(reviewed.checks,checks);
  assert.equal(reviewed.displayedPerSqm,checks.length?null:50);
  assert.equal(reviewed.valuationEligible,false);
 }
 assert.throws(()=>parse(item,{...item,unitName:'office_space',periodEvidence:dates}),/REVIEW_PERIOD_CONFLICT/);
 assert.equal(parse({...item,quarter:4})( {...row,quarter:4}).period.end,'2026-12-31');
 console.log('Quarter scope, chronology, observation cutoff, expiry and legacy review verified.');
}

{
 const {commercialReview,incomeImpact}=require('../../src/reporting/commercial-rent-gap');
 const row=rows.find(x=>x.kind==='محل'&&x.district==='العليا');
 const monthly=[1,2,3].map(month=>({month,source:String(month).repeat(64),sumDeals:10,sumMaxCount:month===3?2:5,sumRent:month===3?20:100}));
 const review=(months,patch={})=>commercialReview(JSON.stringify({schema:'REGA_COMMERCIAL_REVIEW_1',rows:[
  {city:row.city,district:row.district,districtId:1,year:2026,quarter:1,unitName:'shop',digest:'f'.repeat(64),
   avg:220/12,sumRent:220,sumDeals:30,sumMaxCount:12,monthly:months,...patch}
 ]}))(row);
 const m=review(monthly);
 assert.deepEqual(m.monthly,{status:'MATCH',ratios:[50,50,20],spread:30,lastLowest:true});
 assert.equal(m.valuationEligible,false);
 assert.equal(review(undefined).monthly,null);
 const replace=patch=>[...monthly.slice(0,2),{...monthly[2],...patch}];
 for(const change of [{sumDeals:11},{sumMaxCount:1},{sumRent:21}]){
  const c=review(replace(change));assert.equal(c.monthly.status,'CONFLICT');assert.equal(c.displayedPerSqm,null);
 }
 const incomplete=review([monthly[0],monthly[1],{month:3,source:monthly[2].source}]);
 assert.equal(incomplete.monthly.status,'INCOMPLETE');assert.equal(incomplete.monthly.ratios[2],null);
 assert.equal(incomplete.displayedPerSqm,null);assert.equal(incomplete.monthly.spread,null);
 for(const change of [{month:4},{source:monthly[1].source},{sumDeals:0},{sumRent:null},{sumMaxCount:11}])
  assert.throws(()=>review(replace(change)),/REVIEW_MONTH/);
 assert.deepEqual(incomeImpact(-5000,5,500000),{valueDelta:-100000,yieldPoints:-1,valuationEligible:false});
 for(const a of [[null,5,20],[100,0,2],[1,3,-1],[1,Infinity,3]])assert.equal(incomeImpact(...a),null);
 console.log('Monthly reconciliation, missingness, source reuse and NOI sensitivity verified.');
}
