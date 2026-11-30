// tests/verify_package.js -- npm run verify:package
// Proves the package is fully self-contained: builds, runs every regression
// test, confirms zero external /mnt/user-data dependency, and verifies the
// source-bound release manifest emitted into the built artifact.
const {runNpmSync}=require('../tools/portable-npm');
const {runRegressionScript}=require('../tools/regression-process-boundary');
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const pkg = require('../package.json');
const ROOT = path.resolve(__dirname, '..');
const { discoverRegressionTests } = require('../tools/regression-test-discovery');

// Accept only exact discovered test identifiers, never arbitrary child output.
function safePackageFailureEvidence(output, discovered) {
  const known=new Set(discovered.map(file=>file.split(path.sep).join('/')));
  const results=new Set();
  for(const line of String(output||'').split(/\r?\n/)){
    const match=/^(REGRESSION_FAILED_FILE|REGRESSION_TIMEOUT)=(tests\/[A-Za-z0-9._/-]+\.js)$/.exec(line);
    if(match&&known.has(match[2]))results.add(line);
  }
  return [...results];
}

function verifyPackage({reuseExistingBuild=false}={}) {
if(typeof reuseExistingBuild!=='boolean')throw Error('PACKAGE_BUILD_MODE_INVALID');
// Standalone invocation always builds. Only the canonical release orchestrator
// calls this internal function after its own successful fresh production build.
console.log('=== STEP 1: build ===');
if(!reuseExistingBuild)runNpmSync(['run','build'], { cwd: ROOT, stdio: 'inherit' });
else {
 if(!fs.existsSync(path.join(ROOT,'dist','assets'))||!fs.existsSync(path.join(ROOT,'dist','release-manifest.json'))||!fs.existsSync(path.join(ROOT,'dist','asset-manifest.json')))throw Error('PACKAGE_EXISTING_BUILD_MISSING');
 console.log('PACKAGE_BUILD_REUSED_IN_CANONICAL_PROCESS=true');
}

console.log('');
console.log('=== STEP 2: full regression ===');
const tests = discoverRegressionTests(ROOT);
const total = tests.length;
let passed = 0;
const failures = [];
for (const file of tests) {
  try { runRegressionScript(ROOT,file); passed++; }
  catch (error) { failures.push(file); console.log('REGRESSION_FAILED_FILE='+file.split(path.sep).join('/')); if(error?.code==='ETIMEDOUT')console.log('REGRESSION_TIMEOUT='+file.split(path.sep).join('/')); }
}
console.log(`REGRESSION_TOTAL=${total} PASSED=${passed} FAILED=${total - passed}`);
if (failures.length) console.log('FAILED_FILES:', failures.join(', '));

console.log('');
console.log('=== STEP 3: external dependency check ===');
let externalFiles = 0;
const scanDirs = ['src', 'tests', 'tools'];
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(full);
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      const content = fs.readFileSync(full, 'utf8');
      if (/\/mnt\/user-data/.test(content.replace(/\/\/.*$/gm, ''))) { externalFiles++; console.log('  EXTERNAL_REF:', full); }
    }
  }
}
for (const d of scanDirs) if (fs.existsSync(d)) scan(d);
console.log(`HARD_CODED_UPLOAD_PATHS=${externalFiles}`);

console.log('');
console.log('=== STEP 4: release manifest traceability ===');
let manifestOk = true;
const manifestPath = path.join('dist', 'release-manifest.json');
if (!fs.existsSync(manifestPath)) {
  manifestOk = false;
  console.log('RELEASE_MANIFEST_PRESENT=false');
} else {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const expectedCommit = /^[0-9a-f]{40}$/i.test(String(process.env.STARTAK_SOURCE_COMMIT || process.env.CF_PAGES_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || ''))
    ? String(process.env.STARTAK_SOURCE_COMMIT || process.env.CF_PAGES_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA).toLowerCase()
    : null;
  manifestOk = manifest.schemaVersion === 1
    && manifest.appVersion === pkg.version
    && typeof manifest.buildId === 'string'
    && manifest.buildId.length > 0
    && manifest.deploymentVerified === false
    && manifest.productionDeploymentAuthorized === false
    && manifest.evidenceBoundary === 'BUILD_TRACE_ONLY_NOT_DEPLOYMENT_PROOF'
    && (expectedCommit === null || (manifest.sourceCommit === expectedCommit && manifest.sourceCommitBound === true));
  console.log(`RELEASE_MANIFEST_PRESENT=true`);
  console.log(`RELEASE_MANIFEST_BUILD_ID=${manifest.buildId}`);
  console.log(`RELEASE_MANIFEST_SOURCE_BOUND=${manifest.sourceCommitBound}`);
  console.log(`RELEASE_MANIFEST_ENV=${manifest.buildEnvironment}`);
  console.log(`RELEASE_MANIFEST_VALID=${manifestOk}`);
}

console.log('');
console.log('=== STEP 5: final asset byte manifest ===');
let assetManifestOk = false;
try {
  const assetManifest = JSON.parse(fs.readFileSync('dist/asset-manifest.json', 'utf8'));
  const releaseManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const listed = new Set();
  if (assetManifest.schemaVersion !== 1 || assetManifest.sourceCommit !== releaseManifest.sourceCommit || !Array.isArray(assetManifest.assets) || !assetManifest.assets.length) throw Error('Invalid asset manifest');
  for (const item of assetManifest.assets) {
    if (!/^assets\/[A-Za-z0-9._/-]+$/.test(item.path) || item.path.split('/').some(x => !x || x === '.' || x === '..') || listed.has(item.path)) throw Error('Unsafe or duplicate asset path');
    listed.add(item.path);
    const bytes = fs.readFileSync(path.join('dist', item.path));
    if (bytes.length !== item.sizeBytes || createHash('sha256').update(bytes).digest('hex') !== item.sha256) throw Error('Final asset bytes mismatch: ' + item.path);
  }
  const written = [];
  const walk = directory => { for (const entry of fs.readdirSync(directory, {withFileTypes:true})) { const name = path.join(directory, entry.name); if (entry.isDirectory()) walk(name); else written.push(name.replaceAll('\\', '/').slice(5)); } };
  walk('dist/assets');
  if (written.length !== listed.size || written.some(file => !listed.has(file)) || !fs.existsSync('dist/404.html')) throw Error('Incomplete asset inventory or missing 404');
  assetManifestOk = true;
  console.log(`FINAL_ASSET_MANIFEST=PASS assets=${listed.size}`);
} catch (error) { console.log('FINAL_ASSET_MANIFEST=FAIL ' + error.message); }
const ok = (total - passed === 0) && externalFiles === 0 && manifestOk && assetManifestOk;
console.log(ok ? 'VERIFY_PACKAGE=PASS' : 'VERIFY_PACKAGE=FAIL');
return ok;
}
if(require.main===module)process.exit(verifyPackage()?0:1);
module.exports={verifyPackage,safePackageFailureEvidence};
