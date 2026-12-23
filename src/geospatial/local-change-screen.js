'use strict';
// Compare two pre-registered grayscale observations. No file upload, external
// tiles, inference of boundaries or classification of a pixel as development.
const {strictCalendarDateMs:time}=require('../validation/strict-calendar-instant');
function screenLocalChange({earlier,later,mask,minimumDelta,asOf}={}){
  const hold={status:'HOLD_IMAGE_SCOPE',reviewRequired:true,productionAuthorized:false,
    sourceAuthenticityVerified:false,valuationInputEligible:false,transactionAuthorized:false};
  if(!earlier||!later||!['tenantId','caseId','propertyRef','gridRef','bandRef','methodRef'].every(k=>
    typeof earlier[k]==='string'&&earlier[k].trim()&&earlier[k]===later[k])||
    !Number.isInteger(minimumDelta)||minimumDelta<1||minimumDelta>255)return hold;
  const {width,height}=earlier;
  const size=width*height;
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||size>6000000||
    later.width!==width||later.height!==height||!(mask instanceof Uint8Array)||mask.length!==size||
    !(time(earlier.observedAt)<time(later.observedAt)&&time(later.observedAt)<=time(asOf)))return hold;
  for(const item of [earlier,later]){
    if(!(item.pixels instanceof Uint8Array)||item.pixels.length!==size||
       item.localAnalysisPermitted!==true||item.coregistrationReviewed!==true||
       !(time(item.knownAt)>=time(item.observedAt)&&time(item.knownAt)<=time(asOf)&&
         time(asOf)<=time(item.validUntil)))return hold;
  }
  let count=0,changed=0,absolute=0;
  const quadrants=[0,0,0,0];
  for(let i=0;i<size;i++){
    if(mask[i]===0)continue;
    if(mask[i]!==1)return hold;
    count++;
    const difference=Math.abs(later.pixels[i]-earlier.pixels[i]);
    absolute+=difference;
    if(difference<minimumDelta)continue;
    changed++;
    const column=i%width,row=Math.floor(i/width);
    quadrants[(column>=width/2?1:0)+(row>=height/2?2:0)]++;
  }
  if(!count)return hold;
  return {...hold,status:'LOCAL_PIXEL_REVIEW_ONLY',comparedPixels:count,changedPixels:changed,
    changedFraction:changed/count,meanAbsoluteDelta:absolute/count,changedByQuadrant:quadrants,
    minimumDelta,automaticGrowthScore:false};
}
module.exports={screenLocalChange};
