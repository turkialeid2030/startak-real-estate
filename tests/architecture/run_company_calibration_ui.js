'use strict';
// DOM contract fixture only; no real tenants, no blind data and no network.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {row,h}=require('./run_company_calibration');
const {mountLeaseReview}=require('../../src/components/lease-review-control');
const {qualifyAuditedEvidence}=require('../../src/tenant-intelligence/audit-evidence');
const {sha256Hex}=require('../../src/crypto/sha256');
class Element {
  constructor(tag) {this.tag=tag;this.children=[];this.value='';this.textContent='';}
  append(el){this.children.push(el);el.parent=this;}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
  setAttribute(k,v){this[k]=v;}
}
global.document={createElement:tag=>new Element(tag)};
const tree=(node,tag)=>[...(node.tag===tag?[node]:[]),...node.children.flatMap(c=>tree(c,tag))];
const upload=(data)=>({size:Buffer.byteLength(JSON.stringify(data)),text:async()=>JSON.stringify(data)});
(async()=>{
 const actual=row(101,2);
 assert.equal(qualifyAuditedEvidence(actual),true);
 assert.equal(qualifyAuditedEvidence({...actual,auditEvidence:undefined}),false);
 assert.equal(qualifyAuditedEvidence({...actual,auditEvidence:actual.auditEvidence.map((a,i)=>i===1?{...a,entityHash:h('OTHER')}:a)}),false);
 assert.equal(qualifyAuditedEvidence({...actual,auditEvidence:actual.auditEvidence.map((a,i)=>i===1?{...a,issuedOn:'2027-01-01'}:a)}),false);
 assert.equal(qualifyAuditedEvidence({...actual,auditEvidence:actual.auditEvidence.map((a,i)=>i===1?{...a,auditorReportHash:actual.auditEvidence[0].auditorReportHash}:a)}),false);
 assert.equal(qualifyAuditedEvidence({...actual,auditEvidence:actual.auditEvidence.map((a,i)=>i===1?{...a,periodEnd:'2021-12-31'}:a)}),false);
 assert.equal(sha256Hex('ملاءة 🧾'),crypto.createHash('sha256').update('ملاءة 🧾').digest('hex'));
 const training=Array.from({length:30},(_,i)=>row(i,i%3));
 const validation=Array.from({length:30},(_,i)=>row(i+30,i%3));
 const data={training,validation,referenceDefinitionHash:h('definition'),referenceCustodianHash:h('custodian')};
 const host=new Element('div');
 const unmount=mountLeaseReview(host,[{tenantRef:actual.tenantHash,leaseIds:['test-lease'],annualContractRentSar:500000}],'2025-12-01',true);
 const [result,quality]=tree(host,'output'), [review,clear]=tree(host,'button');
 const inputs=tree(host,'input');const file=inputs.find(el=>el.type==='file');
 const [years,step,interval,cap,term,grace]=inputs.filter(el=>el.type==='number');
 const select=tree(host,'select')[0], evidence=tree(host,'textarea')[0];
 assert.match(quality.textContent,/unavailable/);
 file.files=[upload({...data,holdout:[]})];await file.onchange();
 assert.match(quality.textContent,/File rejected/);
 file.files=[upload(data)];await file.onchange();
 assert.match(quality.textContent,/Research profile available/);
 assert.match(quality.textContent,/no blind holdout/);
 select.value='0';select.onchange();years.value='1';step.value='0';interval.value='1';cap.value='10000000';term.value='5';grace.value='0';
 evidence.value=JSON.stringify({tenantId:actual.tenantHash,leaseId:'test-lease',annualRevenue:20000000,tenantClass:'LARGE',facts:actual.input.facts});
 review.onclick();
 assert.match(result.textContent,/Research calibration class: Analytically favourable/);
 assert.match(result.textContent,/Policy hold/);
 assert.match(result.textContent,/not a blind-holdout result/);
 clear.onclick();review.onclick();
 assert.doesNotMatch(result.textContent,/Research calibration class/);
 let release;file.files=[{size:100,text:()=>new Promise(resolve=>{release=resolve;})}];
 const pending=file.onchange();clear.onclick();release(JSON.stringify(data));await pending;
 assert.match(quality.textContent,/unavailable/);
 file.files=[{size:4*1024*1024+1,text:async()=>{throw Error('should not read');}}];await file.onchange();assert.match(quality.textContent,/File rejected/);
 unmount();assert.equal(host.children.length,0);
 const ar=new Element('div');mountLeaseReview(ar,[],'2025-12-01',false);
 assert.match(tree(ar,'output')[1].textContent,/الاختبار المحجوب مغلق/);
 console.log('Company UI/audit delta passed: local file, 3-year entity and audit gate, hash parity, calibrated display, policy hold, clear, stale import, size limit and Arabic initial state. Synthetic fixtures only.');
})().catch(e=>{console.error(e);process.exitCode=1;});
