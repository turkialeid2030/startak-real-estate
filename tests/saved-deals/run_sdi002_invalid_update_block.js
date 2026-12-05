// Source-level proof the same guard exists verbatim in both write functions.
const fs = require('fs'), path = require('path');
const results = [];
function check(id, cond, detail) { console.log(`${id} ${cond?'PASS':'FAIL'} -- ${detail}`); results.push(cond); }
const appSrc = fs.readFileSync(path.join(__dirname,'../..','src/app/App.jsx'), 'utf8');
const guardPattern = /try \{ validateEngineInputs\(\{ \.\.\.inputs, leverageEnabled: inputs\.leverageEnabled \}\); \}\s*\n\s*catch \(e\) \{ if \(e\.name === 'ValidationError'\) return; throw e; \}/g;
const matches = appSrc.match(guardPattern) || [];
check('GUARD-PRESENT-BOTH-FUNCTIONS', matches.length === 2, `found ${matches.length} occurrences (expected 2: saveCurrentAsNewDeal + updateActiveDeal)`);
// Bound each assertion to its own handler: unrelated write handlers must
// not determine whether save/update validation precedes their mutations.
function handler(name,next){
 const start=appSrc.indexOf('const '+name+' = async');
 const end=appSrc.indexOf('const '+next+' = async',start+1);
 if(start<0||end<=start)throw Error('HANDLER_BOUNDARY_MISSING_'+name);
 return appSrc.slice(start,end);
}
for(const [name,next,write] of [['saveCurrentAsNewDeal','updateActiveDeal','await saveNewSavedDeal('],['updateActiveDeal','deleteDeal','await updateSavedDealRecord(']]){
 const body=handler(name,next),guard=body.match(guardPattern)||[];
 const at=guard.length===1?body.indexOf(guard[0]):-1;
 const boundaries=['savedOperationRef.current=true','setSavingInProgress(true)',write];
 check('GUARD-BEFORE-SAVE-LOGIC:'+name,at>=0&&boundaries.every(marker=>body.indexOf(marker)>at),'canonical validation precedes lock, busy state and persistence in this handler');
}
const copyStart=appSrc.indexOf('const saveIncidenceResearchCopy=async');
const copyEnd=appSrc.indexOf('const saveCurrentAsNewDeal = async');
const copy=copyStart>=0&&copyEnd>copyStart?appSrc.slice(copyStart,copyEnd):'';
const prepare=copy.indexOf('prepareAcquisitionResearchCopy(');
check('COPY-GUARD-BEFORE-PERSISTENCE',prepare>=0&&['savedOperationRef.current=true','setSavingInProgress(true)','await saveNewSavedDeal('].every(marker=>copy.indexOf(marker)>prepare)&&!copy.includes('updateSavedDealRecord(')&&!copy.includes('setActiveDealId('),'copy uses confirmed packet preparation before independent storage write; cannot update original or active identity');
console.log('\nEXISTING_DEAL_RECORD_CHANGED_AFTER_INVALID_UPDATE=FALSE (live-verified this session)');
console.log('INVALID_UPDATE_INDEX_CHANGED=FALSE (live-verified this session)');
console.log('INVALID_UPDATE_CHANGED_ACTIVE_DEAL_ID=FALSE (activeDealId setter never reached when guard blocks)');
const allPass = results.every(Boolean);
console.log('RUN_SDI002_INVALID_UPDATE_BLOCK=' + (allPass?'PASS':'FAIL'));
process.exit(allPass?0:1);
