'use strict';
const assert = require('node:assert/strict');
const {getLeaseCalibrationReadiness} = require('../../src/tenant-intelligence');
const {predictHoldout,scoreHoldout} = require('../../src/tenant-intelligence/blind-evaluation');
const readiness=getLeaseCalibrationReadiness();
assert.equal(readiness.predictiveReady,false);
assert.equal(readiness.reason,'OWNER_CALIBRATION_REQUIRED');
assert.equal(readiness.policyId,'REFERENCE_LEASE_REVIEW_V3');
// Test that no real record or reference is accessed before readiness.
const sealed=new Proxy({}, {get(){throw Error('sealed input accessed')}});
const prediction=predictHoldout(sealed);
assert.equal(prediction.predictionReady,false);
assert.equal(prediction.accuracy,null);
assert.equal(Object.hasOwn(prediction,'predictions'),false);
assert.deepEqual(prediction.errors,['OWNER_CALIBRATION_REQUIRED']);
assert.throws(()=>scoreHoldout(sealed,'',sealed),/OWNER_CALIBRATION_REQUIRED/);
console.log('8 calibration-readiness controls passed; sealed records and references untouched');
