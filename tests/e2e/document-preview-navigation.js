'use strict';
const assert=require('node:assert/strict');

// Never replay an upload or a completed assertion. Only a fresh navigation
// to the temporary TLS bridge, before selecting any file, can be repeated.
async function openDocumentPreview(page,url,local,policy){
 if(!local)return page.goto(url,{waitUntil:'domcontentloaded'});
 const target=new URL(url);
 assert.equal(target.origin,'https://127.0.0.1:'+target.port);
 for(let attempt=1;attempt<=2;attempt++){
  let transportFailure=false;
  const observe=request=>{
   if(request.resourceType()==='stylesheet'&&request.failure()?.errorText==='net::ERR_TOO_MANY_RETRIES'&&
      new URL(request.url()).origin===target.origin)transportFailure=true;
  };
  page.on('requestfailed',observe);
  try{
   const response=await page.goto(url,{waitUntil:'load'});
   assert.equal(response?.headers()['content-security-policy'],policy,'local document preview CSP mismatch');
   if(!transportFailure){
    const ready=await page.evaluate(()=>{
     const links=Array.from(document.querySelectorAll('link[rel~="stylesheet"]'));
     return links.length>0&&links.every(link=>link.sheet&&!link.sheet.disabled&&link.sheet.cssRules.length>0);
    });
    assert.ok(ready,'local document preview must load real CSS before processing any file');
    return response;
   }
   console.warn('DOCUMENT_PREVIEW_STYLESHEET_TRANSPORT=ERR_TOO_MANY_RETRIES attempt='+attempt);
  }finally{page.off('requestfailed',observe);}
 }
 throw Error('DOCUMENT_PREVIEW_STYLESHEET_UNAVAILABLE');
}
module.exports={openDocumentPreview};
