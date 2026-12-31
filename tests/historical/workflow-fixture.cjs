// The browser suite reuses the same synthetic inputs as the engine tests.
const offline=require('../../tools/offline-qualification-review.cjs');
let capture;
function review(input,revision){
 const result=offline.review(input,revision);
 if(capture)capture.cases.push({input:JSON.stringify(input),result});
 return result;
}
function collect(revision){
 capture={revision,cases:[]};
 try{
  for(const name of ['plot','strategic','control-evidence','uat'])require('./'+name+'.test.js');
  return capture.cases;
 }finally{capture=null;}
}
module.exports={review,collect,revision:fallback=>capture?.revision??fallback};
