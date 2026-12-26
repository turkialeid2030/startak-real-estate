const { getCapabilityView, isCurrentlyUsable } = require('../../src/components/CapabilityInspector');
const registry = require('../../src/registries/capability-registry.json');

const cases = [
  { id: 'CAP-FINANCIAL-ENGINE', expectedStatus: 'VERIFIED_IMPLEMENTED' },
  { id: 'CAP-INVESTMENT-CASE', expectedStatus: 'FOUNDATION_ONLY' },
  { id: 'CAP-GEO', expectedStatus: 'FOUNDATION_ONLY' },
  { id: 'CAP-SAUDI-LIVE-CONNECTORS', expectedStatus: 'NOT_IMPLEMENTED' },
  { id: 'CAP-BIM', expectedStatus: 'NOT_IMPLEMENTED' },
];

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const suite = require('../../tools/regression-test-discovery').discoverRegressionTests(root);
const registered = new Set(suite.map(t => t.split(path.sep).join('/')));
for (const suffix of ["NAVIGATION", "GEO", "DUE-DILIGENCE", "REGULATORY-INTEL", "AI-DECISION", "PORTFOLIO-INTEL", "IC-WORKFLOW", "MONTE-CARLO", "EXCEL-INTEL", "PROD-AUTH", "PROD-DB", "PROD-RLS"]) {
  const id = 'CAP-' + suffix;
  const view = getCapabilityView(id);
  assert.equal(view.implementation_status, 'FOUNDATION_ONLY', id);
  assert.equal(isCurrentlyUsable(id), false, id);
  assert.ok(fs.statSync(path.join(root, view.module)).isFile(), id);
  assert.ok(registered.has(view.test_status), id);
  assert.ok(view.evidence.trim() && view.limitations.trim(), id);
}

let mismatches = 0, availabilityFabrications = 0;
for (const c of cases) {
  const registryRecord = registry.find((r) => r.capability_id === c.id);
  const view = getCapabilityView(c.id);
  const statusMatch = view.implementation_status === registryRecord.implementation_status;
  if (view.implementation_status !== c.expectedStatus) mismatches++;
  if (!statusMatch) mismatches++;
  // FALSE_INSPECTOR_AVAILABILITY_CLAIMS: a NOT_IMPLEMENTED/FOUNDATION_ONLY capability must never report usable=true
  if (view.implementation_status !== 'VERIFIED_IMPLEMENTED' && isCurrentlyUsable(c.id)) availabilityFabrications++;
  console.log(`${c.id}: registry=${registryRecord.implementation_status} inspector=${view.implementation_status} match=${statusMatch} usable=${isCurrentlyUsable(c.id)}`);
}

console.log('');
console.log(`CAPABILITY_INSPECTOR_CASES=${cases.length}`);
console.log(`CAPABILITY_STATUS_MISMATCHES=${mismatches}`);
console.log(`FALSE_INSPECTOR_AVAILABILITY_CLAIMS=${availabilityFabrications}`);
process.exit(mismatches === 0 && availabilityFabrications === 0 ? 0 : 1);
