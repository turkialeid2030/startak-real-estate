'use strict';
const assert=require('node:assert/strict');
const {
 OPEN_QUARTERS,parseQuarter,deriveDistrictSnapshot,readOpenQuarters,
 isoDate,splitCsv,
}=require('../../src/market/saudi-open-data-research');
const asOf=new Date('2026-10-27T12:00:00Z');
const csv=[
 '\uFEFFالمنطقة,المدينة,المدينة / الحي,الرقم المرجعي للصفقة,تاريخ الصفقة ميلادي,تصنيف العقار,عدد العقارات,السعر,المساحة',
 'منطقة الرياض,الرياض,الرياض/الملقا,76001,2026/02/15,سكني,1,"1,800,000",600',
 'منطقة الرياض,الرياض,الرياض/الملقا,76002,2026/02/16,سكني,1,"2,000,000",500',
 'منطقة الرياض,الرياض,الرياض/الملقا,76003,2026/02/18,سكني,1,"3,000,000",600',
 'منطقة الرياض,الرياض,الرياض/الملقا,76003,2026/02/18,سكني,1,"3,000,000",600',
 'منطقة الرياض,الرياض,الرياض/الندى,77001,2026/02/19,سكني,1,"6,000,000",600',
 'منطقة مكة المكرمة,جدة,جدة/الصفا,78001,2026/02/20,تجاري,1,"4,000,000",200',
 'منطقة مكة المكرمة,مكة المكرمة,مكة المكرمة/العزيزية,79001,2026/02/20,سكني,1,"6,000,000",600',
 'المنطقة الشرقية,الخبر,الخبر/العقربية,80001,2026/02/20,سكني,1,"6,000,000",600',
 'منطقة الرياض,الرياض,الرياض/الملقا,90000,2028/02/20,سكني,1,"6,000,000",600',
 'منطقة الرياض,الرياض,الرياض/الملقا,91000,2026/02/20,سكني,1,0,600',
 ].join('\r\n');
assert.deepEqual(splitCsv('a,"one,two",c'),['a','one,two','c']);
assert.equal(isoDate('2026/2/5'),'2026-02-05');
assert.equal(isoDate('2026/13/1'),null);
assert.throws(()=>parseQuarter(csv,{quarter:['2026-Q1'],asOf}),/QUARTER_INVALID/);
assert.throws(()=>parseQuarter(csv,{quarter:'2025-Q1',asOf}),/DATASET_QUARTER_MISMATCH/);
const mixed=csv.replace('2026/02/16','2026/04/01');
assert.throws(()=>parseQuarter(mixed,{quarter:'2026-Q1',asOf}),/DATASET_QUARTER_MISMATCH/);
const data=parseQuarter(csv,{quarter:'2026-Q1',asOf});
assert.equal(data.records.length,8,'future and invalid prices excluded');
assert.equal(data.excludedInvalid,2);
const sample=data.records.find(x=>x.reference==='76001');
assert.equal(sample.city,'الرياض');
assert.equal(sample.district,'الملقا');
assert.equal(sample.price,1800000);
assert.equal(sample.priceSqm,3000);
assert.equal(sample.propertyType,'');
assert.equal(sample.subtypeVerified,false);
// An open data mirror is not trusted just because its CSV is machine readable.
// Strict grouping is mandatory for correct money, area and unit prices.
const badCsv=[
 'المدينة,المدينة / الحي,تاريخ الصفقة ميلادي,الرقم المرجعي للصفقة,السعر,المساحة',
 'الرياض,الرياض/الملقا,2026/02/15,BAD-COMMA,"1,2",600',
 'الرياض,الرياض/الملقا,2026/02/16,BAD-SPACE,1 2,600',
 'الرياض,الرياض/الملقا,2026/02/17,BAD-AREA,1800000,"6,0"',
 'الرياض,الرياض/الملقا,2026/02/18,GOOD-ARABIC,"١٬٨٠٠٬٠٠٠",٦٠٠',
].join('\n');
const bounded=parseQuarter(badCsv,{quarter:'2026-Q1',asOf});
assert.equal(bounded.records.length,1);
assert.equal(bounded.excludedInvalid,3);
assert.equal(bounded.records[0].reference,'GOOD-ARABIC');
assert.equal(bounded.records[0].price,1800000);
assert.equal(bounded.records[0].area,600);

const result=deriveDistrictSnapshot(data.records,{city:'الرياض',district:'الملقا',classification:'سكني',asOf});
assert.equal(result.count,3,'deduplicate registration id');
assert.equal(result.medianPriceSqm,4000);
assert.equal(result.status,'HISTORIC_NEIGHBORHOOD_CONTEXT');
assert.equal(result.subtypeSuitableForSubject,false);
assert.equal(result.marketValueCertified,false);
assert.equal(deriveDistrictSnapshot(data.records,{city:'جدة',district:'الصفا',classification:'تجاري',asOf}).count,1);
assert.equal(deriveDistrictSnapshot(data.records,{city:'مكة المكرمة',district:'العزيزية',asOf}).count,1);
assert.equal(deriveDistrictSnapshot(data.records,{city:'الخبر',district:'العقربية',asOf}).count,1);
assert.equal(deriveDistrictSnapshot(data.records,{city:'الرياض',district:'',asOf}).status,'LOCATION_REQUIRED');
const calls=[];
const fakeFetch=async(url)=>{calls.push(url);return {ok:true,headers:{get:()=>null},text:async()=>csv};};
readOpenQuarters({fetchImpl:fakeFetch,quarters:['2026-Q1'],asOf}).then(snapshot=>{
 assert.equal(snapshot.records.length,8);
 assert.equal(snapshot.sources.length,1);
 assert.equal(snapshot.errors.length,0);
 assert.equal(snapshot.incomplete,false);
 assert.equal(snapshot.noLicensedRealTimeFeed,true);
 assert.equal(snapshot.notParcelComps,true);
 assert.equal(calls[0].includes('civillizard'),true);
 return readOpenQuarters({fetchImpl:fakeFetch,quarters:['2025-Q1','2026-Q1'],asOf});
}).then(snapshot=>{
 assert.equal(snapshot.incomplete,true);
 assert.deepEqual(snapshot.errors,[{quarter:'2025-Q1',code:'DATASET_QUARTER_MISMATCH'}]);
 assert.deepEqual(snapshot.records,data.records);
 assert.deepEqual(snapshot.sources.map(s=>s.quarter),['2026-Q1']);
 return readOpenQuarters({fetchImpl:async()=>{throw Error('CORS_DENIED');},quarters:['2026-Q1'],asOf});
}).then(snapshot=>{
 assert.equal(snapshot.incomplete,true);
 assert.equal(snapshot.sources.length,0);
 assert.equal(snapshot.errors[0].code,'CORS_DENIED');
 assert.equal(OPEN_QUARTERS.length,3);
 return verifyTransientMirror();
}).then(()=>{
 console.log('OPEN_LICENSED_MOJ_DATA_RESEARCH: PASS');
}).catch(error=>{console.error(error);process.exitCode=1;});

const neighborhood=rows=>deriveDistrictSnapshot(rows,{city:sample.city,district:sample.district,asOf});
assert.equal(result.exclusions.duplicateRows,1);
const conflict={...sample,reference:'٧٦٠٠١',price:2000000,district:'other'};
for(const records of [[...data.records,conflict],[conflict,...data.records]]){
 const snapshot=neighborhood(records);
 assert.equal(snapshot.exclusions.conflictingRows,1);
 assert.equal(snapshot.count,2);
 assert.equal(snapshot.medianPriceSqm,null);
}
assert.equal(neighborhood([...data.records,{...conflict,date:'2099-01-01'}]).count,3);
const flagged=neighborhood([{...sample,reference:''},{...sample,reference:'B',propertyCount:'2'},
 {...sample,reference:'C',propertyCount:undefined}]);
assert.equal(flagged.exclusions.missingReference,1);
assert.equal(flagged.exclusions.notSingle,2);
assert.equal(flagged.count,0);
assert.throws(()=>parseQuarter(csv.replace('السعر','السعر,price'),{quarter:'2026-Q1',asOf}),/DATASET_AMBIGUOUS_price/);
assert.equal(parseQuarter(csv.replace('1,800,000",600','1,800,000",600,900'),{quarter:'2026-Q1',asOf}).excludedInvalid,3);
const {districtClass}=require('../../src/market/saudi-open-data-research');
assert.equal(districtClass('HOTEL'),'');
assert.equal(districtClass('MIXED_USE'),'');
assert.equal(districtClass('COMMERCIAL_MALL'),'تجاري');
assert.equal(districtClass('RESIDENTIAL_VILLA'),'سكني');
assert.equal(result.typeMissing,3);
const overlap=neighborhood([...data.records,{...sample,region:'another',reference:'9012'}]);
assert.equal(overlap.status,'AMBIGUOUS_REGION');
assert.equal(overlap.medianPriceSqm,null);
assert.equal(overlap.referenceExamples.length,0);
assert.equal(neighborhood([{...sample,date:'2025-10-27'}]).count,1);
assert.equal(neighborhood([{...sample,date:'2025-10-26'}]).count,0);
const annotated=csv.replace('تصنيف العقار,','تصنيف العقار,نوع العقار,').replaceAll(',سكني,',',سكني,فيلا,').replaceAll(',تجاري,',',تجاري,مكتب,');
const reported=parseQuarter(annotated,{quarter:'2026-Q1',asOf}).records;
assert.equal(reported[0].subtypeReported,true);
assert.equal(reported[0].subtypeVerified,false);
assert.equal(neighborhood(reported).typeMissing,0);


async function verifyTransientMirror(){
 for(const [status,hint,recover,expected] of [[503,null,true,2],[503,null,false,3],[429,'3600',false,1],[403,null,false,1]]){
  let attempts=0,discarded=0;
  const out=await readOpenQuarters({asOf,quarters:['2026-Q1'],fetchImpl:async(url,opts)=>{
   assert.equal(url,calls[0]);
   assert.equal(opts.credentials,'omit');
   if(++attempts>1&&recover)return fakeFetch(url);
   return {ok:false,status,headers:{get:()=>hint},body:{cancel(){discarded++;}}};
  }});
  assert.equal(attempts,expected);
  assert.equal(discarded,expected-1);
  assert.equal(out.incomplete,!recover);
  if(recover)assert.deepEqual(out.records,data.records);
  else assert.deepEqual(out.errors,[{quarter:'2026-Q1',code:'HTTP_'+status}]);
 }
}
