'use strict';

const GOLDEN_VALIDATION_VERSION='GOLDEN_VALIDATION_V2';
const GOLDEN_STATUS=Object.freeze({PASS:'PASS',REVIEW_REQUIRED:'REVIEW_REQUIRED',HOLD:'HOLD'});
function freeze(v){if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.freeze(v);Object.values(v).forEach(freeze);}return v;}
function finite(v){return typeof v==='number'&&Number.isFinite(v);}

const nonblank=v=>typeof v==='string'&&v.trim().length>0;
const identity=id=>id.normalize('NFKC').trim().toLowerCase().replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
function validateGoldenCorpus({cases,tolerancePct}={}){
  if(!Array.isArray(cases)||!cases.length) return freeze({version:GOLDEN_VALIDATION_VERSION,status:GOLDEN_STATUS.HOLD,blockers:['GOLDEN_CASES_REQUIRED'],results:[]});
  if(!finite(tolerancePct)||tolerancePct<0||tolerancePct>1) return freeze({version:GOLDEN_VALIDATION_VERSION,status:GOLDEN_STATUS.HOLD,blockers:['TOLERANCE_REQUIRED'],results:[]});
  const results=[],seen=new Set();let review=false;
  for(const c of cases){
    if(!c||!nonblank(c.id)||seen.has(identity(c.id))||!finite(c.independentValueSar)||c.independentValueSar<=0||!finite(c.modelValueSar)||c.modelValueSar<=0||!nonblank(c.sourceRef)){
      return freeze({version:GOLDEN_VALIDATION_VERSION,status:GOLDEN_STATUS.HOLD,blockers:[`INVALID_GOLDEN_CASE:${nonblank(c?.id)?c.id.trim():'UNKNOWN'}`],results});
    }
    seen.add(identity(c.id));
    const varianceSar=c.modelValueSar-c.independentValueSar;
    const variancePct=varianceSar/c.independentValueSar;
    if(!finite(variancePct))return freeze({version:GOLDEN_VALIDATION_VERSION,status:GOLDEN_STATUS.HOLD,blockers:['INVALID_VARIANCE'],results});
    const withinTolerance=Math.abs(variancePct)<=tolerancePct;
    if(!withinTolerance) review=true;
    results.push({id:c.id,assetType:c.assetType||null,sourceRef:c.sourceRef.trim(),independentValueSar:c.independentValueSar,modelValueSar:c.modelValueSar,varianceSar,variancePct,withinTolerance});
  }
  return freeze({version:GOLDEN_VALIDATION_VERSION,status:review?GOLDEN_STATUS.REVIEW_REQUIRED:GOLDEN_STATUS.PASS,blockers:[],tolerancePct,results,semantics:'Golden validation measures model variance against independent cases; it does not assert that either value is certified or universally correct.'});
}
module.exports={GOLDEN_VALIDATION_VERSION,GOLDEN_STATUS,validateGoldenCorpus};
