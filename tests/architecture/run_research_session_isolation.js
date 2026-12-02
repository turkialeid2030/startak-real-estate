'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{JSDOM}=require('jsdom'),React=require('react'),{createRoot}=require('react-dom/client');
const {bindReview,evaluateBoundReview}=require('../../src/market/appraisal-study-binding');
async function load(name){
 const file=path.resolve(__dirname,'../../src/components',name+'.jsx');
 const source=fs.readFileSync(file,'utf8').replace(/import React,\{([^}]+)\} from 'react';/,'const React=require("react");const {$1}=React;').replace(/export function /g,'function ');
 const {transformWithOxc}=await import('vite');const {code}=await transformWithOxc(source,file,{jsx:{runtime:'classic'}});
 return new Function('require',code+'\nreturn {Provider:'+name.replace('Context','Provider')+',useSession:use'+name.replace('Context','')+'};')(createRequire(file));
}
(async()=>{
 const dom=new JSDOM('<div id="root"></div>');global.window=dom.window;global.document=dom.window.document;global.IS_REACT_ACT_ENVIRONMENT=true;
 const root=createRoot(document.getElementById('root'));let current,checks=0;
 const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};
 const {Provider,useSession}=await load('PersonalCaseSessionContext');
 function Probe(){current=useSession();return null;}
 await React.act(async()=>root.render(React.createElement(Provider,null,React.createElement(Probe))));
 const a={caseId:'A',name:'A',mode:'building'},b={caseId:'B',name:'B',mode:'land'};
 const payload={caseId:'A',marketScopeRef:'scope-A',asOfDate:'2026-12-02'};
 await React.act(async()=>current.setLinkedCase(a));const old=current.publishResearchScope;
 await React.act(async()=>eq(old(payload),true));eq(current.researchScope,payload);
 await React.act(async()=>{current.setLinkedCase(b);eq(old(payload),false);current.setLinkedCase(a);eq(old(payload),false);});
 eq(current.linkedCase.caseId,'A');eq(current.researchScope,null);
 await React.act(async()=>eq(current.publishResearchScope(payload),true));eq(current.researchScope,payload);
 const prior=current.publishResearchScope;
 await React.act(async()=>{current.setLinkedCase(a);eq(prior(payload),false);});eq(current.researchScope,null);
 const stale=current.publishResearchScope;await React.act(async()=>current.setLinkedCase(null));
 eq(stale(payload),false);eq(current.researchScope,null);
 const appraisal=await load('AppraisalReviewSessionContext');function Review(){current=appraisal.useSession();return null;}
 await React.act(async()=>root.render(React.createElement(appraisal.Provider,null,React.createElement(Review))));
 const subject={name:'Property A',assetType:'OFFICE',landArea:100,valuationDate:'2026-12-02'};
 const other={...subject,name:'Property B'};
 const linked=bindReview({subject,appraisal:{reportId:'report-A',property:{name:subject.name,assetType:subject.assetType,areaSqm:100},valuationDate:subject.valuationDate},documentDigest:'a'.repeat(64),review:{status:'REVIEW_REQUIRED',issues:[]},confirmed:true}).link;
 assert.ok(linked);
 await React.act(async()=>{current.setSubject(subject);current.setLink(linked);});
 eq(evaluateBoundReview(current).status,'LINKED_REVIEW_REQUIRED');
 await React.act(async()=>{current.setSubject(other);current.setSubject(subject);});
 eq(current.link.invalidated,true);eq(evaluateBoundReview(current).blockExport,true);
 await React.act(async()=>current.setLink(linked));eq(current.link.invalidated,undefined);
 await React.act(async()=>{current.setSubject(null);current.setSubject(subject);});
 eq(current.link.invalidated,true);
 await React.act(async()=>{current.setSubject(other);current.setLink(linked);current.setSubject(subject);});
 eq(current.link.invalidated,true);eq(evaluateBoundReview(current).blockExport,true);
 await React.act(async()=>root.unmount());dom.window.close();
 console.log('RESEARCH_SESSION_ISOLATION=PASS checks='+checks+' synthetic_local_context=true');
})().catch(e=>{console.error(e);process.exitCode=1;});
