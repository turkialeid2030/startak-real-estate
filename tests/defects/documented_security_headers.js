'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.resolve(__dirname, '../..', name), 'utf8').replace(/\r\n/g, '\n');
const policy = read('CSP_POLICY.md');
const headers = read('public/_headers').split('\n');
assert.equal(headers[0], '/*');
const documented = policy.split('```text\n')[1].split('\n```')[0].split('\n');
const configured = headers.slice(1, headers.findIndex((s, i) => i > 0 && !s.startsWith('  '))).map(s => s.trim());
assert.deepEqual(documented, configured);
assert.equal(configured.filter(s => s.startsWith('Content-Security-Policy:')).length, 1);
const csp = configured.find(s => s.startsWith('Content-Security-Policy:')).split(': ')[1];
const directives = new Map();
for (const part of csp.split(';')) {
  const [key, ...values] = part.trim().split(/\s+/);
  assert(!directives.has(key));
  directives.set(key, values);
}
assert.deepEqual(directives.get('script-src'), ["'self'", 'https://challenges.cloudflare.com', "'wasm-unsafe-eval'"]);
assert.deepEqual(directives.get('worker-src'), ["'self'"]);
assert.deepEqual(directives.get('frame-src'), ['https://challenges.cloudflare.com']);
for (const key of ['frame-ancestors','object-src']) assert.deepEqual(directives.get(key), ["'none'"]);
assert.deepEqual(directives.get('form-action'), ["'self'"]);
assert.match(policy, /^LIVE_EDGE_HEADER_ENFORCEMENT_VERIFIED = FALSE$/m);
console.log('Documented artifact headers match. Live enforcement unverified.');

const workflow = read('.github/workflows/wave17a-security-qualification-evidence-verify.yml');
assert.match(workflow, /^permissions:\n  contents: read\n\njobs:/m);
const actions = workflow.split('\n').filter(line => /^\s*-?\s*uses:/.test(line));
assert(actions.length >= 2);
for (const action of actions) assert.match(action, /@[a-f0-9]{40}$/);
assert.match(workflow, /actions\/checkout@[a-f0-9]{40}\n\s+with:\n\s+persist-credentials: false/);
