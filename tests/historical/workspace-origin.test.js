'use strict';
const assert = require('node:assert/strict');
const {workspaceOrigin, originForCopy} = require('../../src/app/workspace-origin');
const {validateSavedDealRecord} = require('../../src/validation/saved-deal-schema');
const {saveNewSavedDeal, readSavedDealRecord, buildExportPayload, planRestore, commitRestore} =
  require('../../src/storage/saved-deals-backup');

function store() {
  const data = new Map();
  return { get: async k => data.get(k) ?? null, set: async (k,v) => data.set(k,v), delete: async k => data.delete(k) };
}

(async () => {
  assert.equal(workspaceOrigin({}), 'SAVED');
  assert.equal(workspaceOrigin({provenance:{isDemo:true},workspaceOrigin:'NEW'}), 'DEMO');
  assert.equal(originForCopy('DEMO'), 'DEMO');
  assert.equal(originForCopy('DEMO', true), 'CONVERTED_DEMO');
  assert.throws(() => originForCopy('DEMO', 'true'), /CONFIRMATION_REQUIRED/);
  for (const mode of ['land','building']) {
    const inputs = require('../characterization/fixtures/RE-GOLD-'+(mode==='land'?'001':'002')+'-U.json').input_set;
    const base = {id:'synthetic',name:'Study',mode,inputs,savedAt:'2026-12-04T12:00:00Z'};
    assert.throws(() => validateSavedDealRecord({...base,workspaceOrigin:'AUTHORIZED'}));
    assert.throws(() => validateSavedDealRecord({...base,inputs:{...inputs,workspaceOrigin:'DEMO'}}));
    for (const metadata of [{},{provenance:{kind:'DEMO'}},{workspaceOrigin:'DEMO'},
                            {workspaceOrigin:'CONVERTED_DEMO'},{workspaceOrigin:'NEW'}]) {
      const source = store(), restored = store();
      const record = {...base,...metadata};
      const saved = await saveNewSavedDeal(record,source);
      const payload = await buildExportPayload(saved.index,source);
      await commitRestore(planRestore(JSON.parse(JSON.stringify(payload)),[],new Map()),restored);
      const result = JSON.parse(await readSavedDealRecord(saved.id,restored));
      assert.equal(workspaceOrigin(result),workspaceOrigin(record));
      assert.deepEqual(result.inputs,inputs);
    }
  }
  console.log('Workspace origin verified across 10 backup round trips');
})().catch(e => {console.error(e);process.exitCode=1;});
