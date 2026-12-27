import {loadPdfLibrary} from './pdf-browser-library.mjs';
import client from './ocr-worker-client.js';
import tables from '../../lifecycle/report-tables.js';
import audit from '../../lifecycle/report-audit.js';

export async function openPage(file,number,signal){
 if(!file||file.size>40*1024*1024||!Number.isInteger(number)||number<1||number>200)throw Error();
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(![37,80,68,70,45].every((c,i)=>bytes[i]===c))throw Error();
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(c=>c.toString(16).padStart(2,'0')).join('');
 const lib=await loadPdfLibrary();
 signal.throwIfAborted();
 const task=lib.getDocument({data:bytes,isEvalSupported:false,useWorkerFetch:false,useWasm:false,
  disableFontFace:true,useSystemFonts:false,stopAtErrors:true,enableXfa:false,disableRange:true,
  disableStream:true,disableAutoFetch:true,maxImageSize:20000000,verbosity:0});
 const close=()=>{void task.destroy().catch(()=>{});};
 signal.addEventListener('abort',close,{once:true});
 try{
  const pdf=await task.promise;
  if(pdf.numPages>200||number>pdf.numPages)throw Error();
  const page=await pdf.getPage(number);
  const content=await page.getTextContent();
  if(content.items.length>10000)throw Error();
  const view=page.getViewport({scale:1});
  const cells=[],parts=[];
  for(const [i,it] of content.items.entries()){
   const parsed=audit.numericCell(it.str);
   if(!it.str?.trim())continue;
   const [a,b,c,d,x,y]=lib.Util.transform(view.transform,it.transform);
   if(!(a>0&&d<0&&Math.abs(b)+Math.abs(c)<.001&&it.width>0&&x>=0&&y+d>=0&&
     x+it.width<=view.width&&y<=view.height))continue;
   const part={...parsed,str:it.str,label:it.str.trim(),ref:digest+'-p'+number+'-n'+i,x,y,h:-d,w:it.width};
   parts.push(part);
   if(parsed)cells.push(part);
  }
  if(!cells.length||cells.length>1000)throw Error();
  return {cells,tables:tables.detectTables(parts).map(tables.summarize),async read(index){
   signal.throwIfAborted();
   const {x,y,h,w}=cells[index];
   const scale=Math.min(8,70/h);
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(w*scale)+16;canvas.height=Math.ceil(h*scale*1.22)+8;
   if(canvas.width>2000||canvas.height<20)throw Error();
   const render=page.render({canvasContext:canvas.getContext('2d'),viewport:page.getViewport({scale}),
    transform:[1,0,0,1,8-x*scale,4-(y-h*.99)*scale],background:'white'});
   await render.promise;
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   const result=await client.recognizeBrowserRaster(new Uint8Array(await blob.arrayBuffer()),
    {assetBase:__STARTAK_OCR_ASSET_BASE__,layout:'SINGLE_BLOCK',signal});
   return {preview:canvas.toDataURL(),parsed:audit.numericCell(result.text)};
  }};
 }catch(e){close();throw e;}
}
