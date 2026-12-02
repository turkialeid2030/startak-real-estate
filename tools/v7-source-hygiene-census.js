'use strict';
// Read-only, exact-commit lexical inventory. Absence of a literal reference
// never establishes dead code: aliases, generated wiring, routes and external
// consumers remain outside this diagnostic. No source content is emitted.
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {posix:path}=require('node:path');
const SHA=/^[a-f0-9]{40}$/;
const EXT=['.js','.jsx','.mjs','.cjs','.ts','.tsx'];
const code=p=>EXT.some(e=>p.endsWith(e));
const runtime=p=>/^(src|functions)\//.test(p)&&code(p);
const support=p=>/^(tests|tools)\//.test(p)&&code(p);
const config=p=>!p.includes('/')&&(code(p)||p==='index.html');
const digest=x=>createHash('sha256').update(x).digest('hex');
function inventory(entries,commit){
 if(!SHA.test(commit)||!Array.isArray(entries)||!entries.length||entries.length>15000)throw Error('SOURCE_CENSUS_INPUT_INVALID');
 const all=new Map();
 for(const e of entries){
  if(!e||typeof e.path!=='string'||e.path.startsWith('/')||e.path.includes('\\')||e.path.split('/').some(x=>!x||x==='.'||x==='..')||typeof e.text!=='string'||all.has(e.path))throw Error('SOURCE_CENSUS_ENTRY_INVALID');
  all.set(e.path,e.text);
 }
 const sources=[...all.keys()].filter(runtime).sort();
 const targets=new Set(sources),inbound=new Map(sources.map(p=>[p,{runtime:new Set(),support:new Set(),config:new Set()}]));
 let unresolvedRelative=0,nonliteralCalls=0;
 for(const [from,text] of all){
  const group=runtime(from)?'runtime':support(from)?'support':config(from)?'config':null;
  if(!group)continue;
  const specs=[];
  const re=/(?:\brequire\s*\(\s*|\bimport\s*\(\s*|\bfrom\s+|\bimport\s+)["'](\.[^"'\r\n]+)["']/g;
  for(const m of text.matchAll(re))specs.push(m[1]);
  if(from==='index.html')for(const m of text.matchAll(/\bsrc\s*=\s*["'](\/src\/[^"']+)["']/g))specs.push(m[1]);
  nonliteralCalls+=[...text.matchAll(/\b(?:require|import)\s*\(\s*(?!\s|["'])[^)]/g)].length;
  for(const spec of specs){
   const clean=spec.split(/[?#]/,1)[0];
   const base=clean.startsWith('/src/')?clean.slice(1):path.normalize(path.join(path.dirname(from),clean));
   const target=[base,...EXT.map(e=>base+e),...EXT.map(e=>path.join(base,'index'+e))].find(p=>targets.has(p));
   if(target&&target!==from)inbound.get(target)[group].add(from);
   else if(!target)unresolvedRelative++;
  }
 }
 const rows=sources.map(p=>({path:p,runtimeRefs:inbound.get(p).runtime.size,supportRefs:inbound.get(p).support.size,configRefs:inbound.get(p).config.size}));
 const candidates=rows.filter(r=>r.runtimeRefs+r.configRefs===0).map(r=>({...r,classification:'REVIEW_REQUIRED_NOT_PROVEN_UNUSED'}));
 return {sourceCommit:commit,sourceFiles:sources.length,scannedTextFiles:all.size,withRuntimeOrConfigReference:sources.length-candidates.length,candidateCount:candidates.length,candidatesWithoutSupportReference:candidates.filter(r=>!r.supportRefs).length,unresolvedRelative,nonliteralCalls,candidateDigestSha256:digest(JSON.stringify(candidates)),candidates,method:'LEXICAL_LITERAL_REFERENCE_ONLY',deletionAuthorized:false,releaseAuthorized:false};
}
function census(commit,cwd=process.cwd()){
 if(!SHA.test(commit))throw Error('EXACT_COMMIT_REQUIRED');
 const git=(args,input)=>execFileSync('git',args,{cwd,input,maxBuffer:128*1024*1024,stdio:['pipe','pipe','pipe']});
 if(git(['rev-parse','--verify',commit+'^{commit}']).toString().trim()!==commit)throw Error('COMMIT_MISMATCH');
 const raw=git(['ls-tree','-r','-z','--full-tree',commit]);
 const files=[];
 for(const line of raw.toString('utf8').split('\0').filter(Boolean)){
  const tab=line.indexOf('\t'),meta=line.slice(0,tab).split(' '),p=line.slice(tab+1);
  if(tab<0||!SHA.test(meta[2]||''))throw Error('TREE_RECORD_INVALID');
  if((runtime(p)||support(p)||config(p))&&['100644','100755'].includes(meta[0])&&meta[1]==='blob')files.push({path:p,sha:meta[2]});
 }
 if(!files.length||files.length>15000)throw Error('SOURCE_CENSUS_FILE_LIMIT');
 const batch=git(['cat-file','--batch'],Buffer.from(files.map(f=>f.sha).join('\n')+'\n'));
 let offset=0;const entries=[];
 for(const file of files){
  const eol=batch.indexOf(10,offset);if(eol<0)throw Error('BLOB_HEADER_INVALID');
  const [sha,type,size]=batch.subarray(offset,eol).toString('ascii').split(' '),n=Number(size);
  if(sha!==file.sha||type!=='blob'||!Number.isSafeInteger(n)||n<0||eol+1+n>=batch.length||batch[eol+1+n]!==10)throw Error('BLOB_RECORD_INVALID');
  entries.push({path:file.path,text:batch.subarray(eol+1,eol+1+n).toString('utf8')});offset=eol+2+n;
 }
 if(offset!==batch.length)throw Error('BLOB_BATCH_TRAILING_DATA');
 return inventory(entries,commit);
}
function printSummary(result){const {candidates,...summary}=result;console.log('V7_SOURCE_HYGIENE_CENSUS='+JSON.stringify(summary));console.log('V7_SOURCE_HYGIENE_CANDIDATES='+JSON.stringify(candidates));}
if(require.main===module){try{if(process.argv.length!==3)throw Error('EXACT_COMMIT_REQUIRED');printSummary(census(process.argv[2]));}catch{console.error('V7_SOURCE_HYGIENE_CENSUS=FAIL');process.exitCode=1;}}
module.exports={inventory,census,printSummary};
