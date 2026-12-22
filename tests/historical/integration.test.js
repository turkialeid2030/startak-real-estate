'use strict';

const assert=require('assert');
const crypto=require('crypto');
const {RESULT,STATUS,TECHNICAL_GATE,EXTERNAL_GATE,createQualificationCheck,evaluateIntegrationQualification}=require('../../src/qualification/governed-integration-qualification');

const hash=(v)=>crypto.createHash('sha256').update(String(v)).digest('hex');
const H=(c)=>c.repeat(64);
const G=(c)=>c.repeat(40);
const AS_OF='2026-10-01T19:00:00Z';
const HEAD=G('c');let i=0;
const technicalChecks=Object.values(TECHNICAL_GATE).map(g=>createQualificationCheck({checkId:`TECH-${++i}`,gate:g,result:RESULT.PASS,candidateHeadSha:HEAD,evidenceRef:`EVIDENCE-${g}`,evidenceHashSha256:hash(`evidence:${g}`),observedAt:'2026-10-01T18:45:00Z'}));
const externalChecks=Object.values(EXTERNAL_GATE).map(g=>createQualificationCheck({checkId:`EXT-${++i}`,gate:g,result:RESULT.NOT_EVALUATED,candidateHeadSha:HEAD,reasonCode:`${g}_EVIDENCE_NOT_SUPPLIED`}));
const qualified=evaluateIntegrationQualification({qualificationId:'QUAL-C28',candidateHeadSha:HEAD,checks:[...technicalChecks,...externalChecks],evaluatedAt:AS_OF});
assert.strictEqual(qualified.status,STATUS.TECHNICALLY_QUALIFIED_EXTERNAL_ITEMS_OPEN);assert.strictEqual(qualified.technicalQualificationReached,true);assert.strictEqual(qualified.productionAuthorized,false);assert.strictEqual(qualified.publicAiAuthorized,false);assert.strictEqual(qualified.commercialGoLive,'HOLD');

const missing=evaluateIntegrationQualification({qualificationId:'QUAL-C28-MISSING',candidateHeadSha:HEAD,checks:technicalChecks.slice(1),evaluatedAt:AS_OF});
assert.strictEqual(missing.status,STATUS.HOLD_EVIDENCE);assert.strictEqual(missing.technicalQualificationReached,false);
const failedChecks=technicalChecks.map((c,idx)=>idx===0?createQualificationCheck({checkId:'TECH-FAIL',gate:c.gate,result:RESULT.FAIL,candidateHeadSha:HEAD,evidenceRef:'FAIL-EVIDENCE',evidenceHashSha256:H('d'),observedAt:'2026-10-01T18:45:00Z'}):c);
const failed=evaluateIntegrationQualification({qualificationId:'QUAL-C28-FAIL',candidateHeadSha:HEAD,checks:failedChecks,evaluatedAt:AS_OF});assert.strictEqual(failed.status,STATUS.HOLD_FAILURE);
const tampered=[{...technicalChecks[0],evidenceRef:'TAMPERED'},...technicalChecks.slice(1)];
const integrity=evaluateIntegrationQualification({qualificationId:'QUAL-C28-TAMPER',candidateHeadSha:HEAD,checks:tampered,evaluatedAt:AS_OF});assert.strictEqual(integrity.status,STATUS.HOLD_INTEGRITY);
assert.throws(()=>createQualificationCheck({checkId:'BAD-EXT',gate:EXTERNAL_GATE.UAT_PROFESSIONAL_REVIEW,result:RESULT.NOT_EVALUATED,candidateHeadSha:HEAD,reasonCode:'NOT_SUPPLIED',evidenceRef:'FAKE'}),/C28_NOT_EVALUATED_MUST_NOT_FABRICATE_EVIDENCE/);
assert.throws(()=>createQualificationCheck({checkId:'BAD-HEAD',gate:TECHNICAL_GATE.FULL_REGRESSION,result:RESULT.PASS,candidateHeadSha:H('e'),evidenceRef:'E',evidenceHashSha256:H('f'),observedAt:'2026-10-01T18:45:00Z'}),/C28_CANDIDATE_HEAD_INVALID/);
const alpha=require('../../src/release/private-alpha-operating-mode');
const release=require('../../src/qualification/independent-release');
for (const blockerRegister of [[],[{source:'EXTERNAL',id:alpha.EXTERNAL_C30_GATES[0]}],[{decisionEffect:'NO_GO'}]]) {
 const result=alpha.evaluatePrivateAlphaOperatingMode({operatingMode:'PRIVATE_ALPHA',c30Pack:{blockerRegister}});
 assert.equal(result.privateAlphaDeployAuthorized,false);
 assert.equal(result.privateAlphaMergeAuthorized,false);
 assert.notEqual(result.decision,alpha.PRIVATE_ALPHA_DECISION.ALLOW_PRIVATE_ALPHA);
}
const packet=release.buildIndependentReleaseQualification({qualificationId:'local',exactCommitSha:HEAD,
 securityQualification:{},performanceQualification:{},releaseEvidence:{},assessedAt:AS_OF,preparedBy:'owner',reviewedBy:'second'});
assert.equal(packet.status,release.INDEPENDENT_RELEASE_STATUS.HOLD_INTEGRITY);
assert.equal(packet.releaseApproved,false);
assert.equal(packet.deploymentAuthorized,false);
assert.equal(packet.mergeAuthorized,false);
