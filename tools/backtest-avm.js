'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {parseQuarter}=require('../src/market/saudi-open-data-research');
const {backtest,researchWindow}=require('../src/market/avm-research');
const dir=process.argv[2];
if(!dir)throw Error('Provide authorized directory containing YYYY-Qn.csv files');
const window=process.argv[3]??'2026-Q1';
const {quarters}=researchWindow(window);
const sources=[],rows=[];
for(const quarter of quarters){
 const bytes=readFileSync(join(dir,quarter+'.csv'));
 const {records,totalLines,excludedInvalid}=parseQuarter(bytes.toString('utf8'),{quarter,asOf:new Date('2026-04-01T00:00:00Z')});
 sources.push({quarter,totalLines,excludedInvalid,sha256:createHash('sha256').update(bytes).digest('hex')});
 for(const r of records)rows.push(r);
}
console.log(JSON.stringify({attribution:'Saudi Ministry of Justice, Saudi Open Data License, civillizard mirror (unverified)',sources,result:backtest(rows,window,{reviewParcels:true})},null,2));
