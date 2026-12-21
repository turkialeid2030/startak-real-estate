'use strict';
// npm.cmd is not a native executable. Do not use shell=true or interpolate
// arguments into cmd.exe. On Windows use the CLI shipped beside Node itself.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
function npmInvocation(args,{platform=process.platform,execPath=process.execPath,isFile=p=>{try{return fs.statSync(p).isFile();}catch{return false;}}}={}){
 if(!Array.isArray(args)||args.some(x=>typeof x!=='string'))throw TypeError('NPM_ARGUMENTS_INVALID');
 if(platform!=='win32')return {command:'npm',args:[...args]};
 if(typeof execPath!=='string'||!path.win32.isAbsolute(execPath))throw Error('NPM_NODE_PATH_INVALID');
 const cli=path.win32.join(path.win32.dirname(execPath),'node_modules','npm','bin','npm-cli.js');
 if(!isFile(cli))throw Error('NPM_CLI_UNAVAILABLE');
 return {command:execPath,args:[cli,...args]};
}
function runNpmSync(args,options={}){
 const invocation=npmInvocation(args);
 return execFileSync(invocation.command,invocation.args,{...options,shell:false});
}
module.exports={npmInvocation,runNpmSync};
