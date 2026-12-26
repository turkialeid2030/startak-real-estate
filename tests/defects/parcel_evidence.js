'use strict';
const assert=require('node:assert/strict');
const {parcelEvidence}=require('../../src/market/parcel-evidence');
const {importEarthResearchCsv}=require('../../src/market/earth-national-research');
const {parseQuarter,deriveDistrictSnapshot}=require('../../src/market/saudi-open-data-research');
const date='2026-06-01',location='24.7,46.7';
const subject={city:'الرياض',district:'الملقا',location,landArea:500,valuationDate:date};
const deed={city:subject.city,district:subject.district,region:'الرياض',ref:'D1',date:'2025-01-01',plan:'٠١-٢',parcel:'۰۱۲/۳',area:'٥٠٠'};
const survey={...deed,ref:'S1',plan:'01-2',parcel:'012/3',point:location};
const quarter='2026-Q1',asOf=new Date(date);
const header='المنطقة,المدينة,الحي,رقم المخطط,رقم القطعة,الرقم المرجعي,تاريخ الصفقة,المساحة,السعر,عدد العقارات';
const data='الرياض,الرياض,الملقا,01-2,012/3,R1,2026-01-01,500,1000000,1';
const sales=parseQuarter(header+'\n'+data,{quarter,asOf}).records;
const read=(csv,featureId='TRANSACTION_TABLE')=>importEarthResearchCsv(csv,{featureId,observedOn:date,asOf}).records;
const csv=header.replace('الرقم المرجعي','رقم الصفقة')+'\n'+data;
const earth=read(csv);
assert.equal(earth.length,1);
assert.equal(sales[0].parcelNumber,'012/3');
const run=extra=>parcelEvidence({subject,date,deed,survey,sales,earth,...extra});
const good=run({});
assert.equal(good.status,'CONSISTENT_UNVERIFIED');
assert.equal(good.events,1);assert.equal(good.duplicates,1);
assert(!good.transactionAuthorized&&!good.officialTitleVerified&&!good.valuationEligible);
assert(!JSON.stringify(good).includes(survey.parcel));
for(const [field,value,issue] of [['plan','دون مخطط','DOCUMENT'],['plan','012','PLAN'],['parcel','12/3','PARCEL'],['area','501','AREA'],
 ['region','other','LOCATION'],['date','2026-02-30','DOCUMENT'],['date','2027-01-01','DOCUMENT'],
 ['ref','D١','REFERENCE'],['point','24.701,46.7','OFFSET'],['point','invalid','POINT']]){
 const r=run({survey:{...survey,[field]:value}});
 assert(r.issues.includes(issue));assert.equal(r.events,0);
}
assert.equal(run({date:'2026-05-01'}).status,'HOLD');
const other={...sales[0],parcelNumber:'13'};
for(const rows of [[...sales,other],[other,...sales]]){
 const r=run({sales:rows});assert(r.issues.includes('CONFLICT'));assert.equal(r.events,0);
 assert.equal(deriveDistrictSnapshot(rows,{city:subject.city,district:subject.district,asOf}).count,0);
}
assert(run({earth:read(csv.replace('1000000','1100000'))}).issues.includes('CONFLICT'));
assert.equal(run({earth:read(csv.replace('1000000','1100000').replace('2026-01-01','2026-01-02'))}).events,2);
assert.equal(run({sales:[],earth:read(csv,'OFFERS')}).events,0);
assert.equal(run({sales:[],earth:[{...earth[0],observedOn:'2026-06-02'}]}).events,0);
assert.equal(run({sales:[{...sales[0],propertyCount:'2'}],earth:[]}).events,0);
assert.equal(run({sales:[{...sales[0],planNumber:null}],earth:[]}).incomplete,1);
assert.throws(()=>read(csv.replace('رقم القطعة','رقم القطعة,parcelNumber')),/DUPLICATED_HEADERS/);
assert.throws(()=>parseQuarter(header.replace('رقم المخطط','رقم المخطط,المخطط')+'\n'+data,{quarter,asOf}),/AMBIGUOUS/);
console.log('Deed, survey, public data and Earth parcel consistency verified on synthetic cases');
