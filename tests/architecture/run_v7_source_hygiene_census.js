'use strict';
const assert=require('node:assert/strict');
const {inventory,census}=require('../../tools/v7-source-hygiene-census');
const fs=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path'),{execFileSync}=require('node:child_process');
const sha='a'.repeat(40);let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};
const entries=[{path:'index.html',text:'<script src="/src/main.jsx"></script>'},{path:'src/main.jsx',text:'import x from "./lib"; import("./lazy.js?raw"); import(variable);'},{path:'src/lib/index.js',text:'module.exports={};'},{path:'src/lazy.js',text:''},{path:'src/test-only.js',text:''},{path:'src/orphan.js',text:'require("./orphan.js")'},{path:'functions/api/entry.js',text:'require("../../src/lib")'},{path:'tests/a.js',text:'require("../src/test-only")'}];
const a=inventory(entries,sha);eq(a.sourceFiles,6);eq(a.withRuntimeOrConfigReference,3);eq(a.candidateCount,3);eq(a.candidatesWithoutSupportReference,2);eq(a.nonliteralCalls,1);eq(a.deletionAuthorized,false);eq(a.releaseAuthorized,false);eq(a.candidates.map(r=>r.path),['functions/api/entry.js','src/orphan.js','src/test-only.js']);eq(a.candidateDigestSha256,inventory([...entries].reverse(),sha).candidateDigestSha256);
assert.throws(()=>inventory([...entries,entries[0]],sha));checks++;
assert.throws(()=>inventory(entries,'main'));checks++;
const dir=fs.mkdtempSync(join(tmpdir(),'startak-hygiene-'));
try{
 const git=(...args)=>execFileSync('git',args,{cwd:dir,stdio:['ignore','pipe','pipe']}).toString().trim();
 git('init','-q');git('config','user.name','Synthetic Test');git('config','user.email','synthetic@example.invalid');git('config','commit.gpgsign','false');
 for(const e of entries){const p=join(dir,e.path);fs.mkdirSync(require('node:path').dirname(p),{recursive:true});fs.writeFileSync(p,e.text);}
 git('add','.');git('commit','-qm','fixture');const head=git('rev-parse','HEAD');
 fs.writeFileSync(join(dir,'src','new.js'),'');fs.writeFileSync(join(dir,'src','main.jsx'),'');
 const b=census(head,dir);eq(b.sourceCommit,head);eq(b.candidateCount,a.candidateCount);eq(b.candidateDigestSha256,a.candidateDigestSha256);eq(b.sourceFiles,a.sourceFiles);
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('V7_SOURCE_HYGIENE_CENSUS_CONTRACT=PASS checks='+checks+' synthetic_git=true release_authorized=false');
