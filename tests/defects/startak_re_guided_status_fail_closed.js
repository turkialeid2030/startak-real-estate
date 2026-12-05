'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {buildGuidedUiStatus}=require('../../src/decision-governance/guided-ui-status');
const runtime={stage:{status:'READY',readyForDecisionControl:true,evidenceGaps:[]}};
const valuationCase={evidence:{synthetic:{}}};
for (const input of [undefined,false,null,0,1,'true','false',{},[]]) {
 const status=buildGuidedUiStatus({runtime,valuationCase,financialResultPresent:input});
 assert.equal(status.financialResultPresent,false);
 assert.equal(status.basicInputsComplete,false);
 assert.equal(status.financialResultAllowed,false);
 assert.equal(status.nextStep,'ASSET');
 assert.equal(status.readiness.FINANCIAL_RESULT,false);
 assert.equal(status.buyRejectDecisionAllowed,false);
}
const yes=buildGuidedUiStatus({runtime,valuationCase,financialResultPresent:true});
assert.equal(yes.financialResultPresent,true);
assert.equal(yes.basicInputsComplete,true);
assert.equal(yes.readiness.FINANCIAL_RESULT,true);
assert.equal(yes.buyRejectDecisionAllowed,false);
const panel=fs.readFileSync(path.join(__dirname,'../../src/components/GuidedDecisionStatusPanel.jsx'),'utf8');
assert.match(panel,/financialResultPresent = false/);
assert.ok(panel.includes('buildGuidedUiStatus({ runtime, valuationCase, financialResultPresent })'));
assert.ok(panel.includes('[runtime, valuationCase, financialResultPresent]'));
assert.ok(panel.includes('status.financialResultPresent ? copy.financial : copy.financialUnavailable'));
console.log('GUIDED_STATUS_FAIL_CLOSED=PASS negative=9 positive=1 source_contract=4');
