'use strict';

const assert = require('assert');
const crypto = require('crypto');
const {
  JWT_VERIFICATION_STATUS,
  verifyOidcJwt,
} = require('../../src/security/oidc-jwt-verifier');
const {
  createRemoteJwksProvider,
} = require('../../src/security/remote-jwks-provider');
const {
  AUTHENTICATION_STATUS,
  extractBearerToken,
  createOidcBearerAuthenticator,
} = require('../../src/security/oidc-bearer-authenticator');
const {
  requireVerifiedIdentityContext,
} = require('../../src/security/verified-identity-context');

const NOW = 1_800_000_000;
const ISSUER = 'https://issuer.example/';
const AUDIENCE = 'startak-real-estate-api';
const TENANT = 'tenant-a';
const KID = 'test-rsa-key-1';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = publicKey.export({ format: 'jwk' });
const trustedJwk = Object.freeze({ ...publicJwk, kid: KID, alg: 'RS256', use: 'sig' });
const jwks = Object.freeze({ keys: Object.freeze([trustedJwk]) });

function b64urlJson(value) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function signJwt(claimOverrides = {}, headerOverrides = {}) {
  const header = { alg: 'RS256', typ: 'JWT', kid: KID, ...headerOverrides };
  const claims = {
    iss: ISSUER,
    aud: AUDIENCE,
    sub: 'actor-123',
    tenant_id: TENANT,
    roles: ['ANALYST'],
    iat: NOW - 30,
    nbf: NOW - 30,
    exp: NOW + 300,
    ...claimOverrides,
  };
  const signingInput = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'ascii'), privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

function verify(token, overrides = {}) {
  return verifyOidcJwt({
    token,
    issuer: ISSUER,
    audience: AUDIENCE,
    jwks,
    requiredTenantId: TENANT,
    nowEpochSeconds: NOW,
    clockToleranceSeconds: 0,
    maxTokenAgeSeconds: 600,
    ...overrides,
  });
}

(async () => {
  let checks = 0;
  function check(fn) { fn(); checks++; }
  async function checkAsync(fn) { await fn(); checks++; }

  const validToken = signJwt();
  const valid = verify(validToken);
  check(() => assert.strictEqual(valid.status, JWT_VERIFICATION_STATUS.VERIFIED_JWT));
  check(() => assert.strictEqual(valid.authorizationReady, true));
  check(() => assert.strictEqual(valid.cryptographicVerificationPerformedHere, true));
  check(() => assert.strictEqual(valid.productionAuthenticationValidated, false));
  check(() => assert.strictEqual(valid.transactionAuthorized, false));
  check(() => assert.strictEqual(valid.tokenMetadata.keyId, KID));
  check(() => assert.strictEqual(valid.tokenMetadata.algorithm, 'RS256'));
  check(() => assert.ok(/^sha256:[0-9a-f]{64}$/.test(valid.tokenMetadata.tokenDigest)));

  const identity = requireVerifiedIdentityContext(valid.identityContext);
  check(() => assert.strictEqual(identity.actorId, 'actor-123'));
  check(() => assert.strictEqual(identity.subject, 'actor-123'));
  check(() => assert.strictEqual(identity.tenantId, TENANT));
  check(() => assert.deepStrictEqual(identity.roles, ['ANALYST']));

  const parts = validToken.split('.');
  const signatureBytes = Buffer.from(parts[2], 'base64url');
  signatureBytes[0] ^= 0x01;
  const tampered = `${parts[0]}.${parts[1]}.${signatureBytes.toString('base64url')}`;
  check(() => assert.strictEqual(verify(tampered).status, JWT_VERIFICATION_STATUS.HOLD_SIGNATURE));

  const noneHeader = b64urlJson({ alg: 'none', kid: KID });
  const nonePayload = b64urlJson({ iss: ISSUER, aud: AUDIENCE, sub: 'actor-123', tenant_id: TENANT, roles: ['ANALYST'], exp: NOW + 300 });
  check(() => assert.strictEqual(verify(`${noneHeader}.${nonePayload}.x`).status, JWT_VERIFICATION_STATUS.HOLD_ALGORITHM));

  check(() => assert.strictEqual(verify(signJwt({}, { kid: 'unknown' })).status, JWT_VERIFICATION_STATUS.HOLD_SIGNING_KEY));
  check(() => assert.strictEqual(verify(signJwt({ iss: 'https://attacker.example/' })).status, JWT_VERIFICATION_STATUS.HOLD_ISSUER));
  check(() => assert.strictEqual(verify(signJwt({ aud: 'different-api' })).status, JWT_VERIFICATION_STATUS.HOLD_AUDIENCE));
  check(() => assert.strictEqual(verify(signJwt({ aud: [AUDIENCE, 'other-api'] })).status, JWT_VERIFICATION_STATUS.HOLD_AUTHORIZED_PARTY));
  check(() => assert.strictEqual(verify(signJwt({ aud: [AUDIENCE, 'other-api'], azp: AUDIENCE })).status, JWT_VERIFICATION_STATUS.VERIFIED_JWT));
  check(() => assert.strictEqual(verify(signJwt({ exp: NOW })).status, JWT_VERIFICATION_STATUS.HOLD_EXPIRY));
  check(() => assert.strictEqual(verify(signJwt({ nbf: NOW + 1 })).status, JWT_VERIFICATION_STATUS.HOLD_NOT_BEFORE));
  check(() => assert.strictEqual(verify(signJwt({ iat: NOW + 1 })).status, JWT_VERIFICATION_STATUS.HOLD_ISSUED_AT));
  check(() => assert.strictEqual(verify(signJwt({ iat: NOW - 1000 })).status, JWT_VERIFICATION_STATUS.HOLD_MAX_TOKEN_AGE));
  check(() => assert.strictEqual(verify(signJwt({ tenant_id: 'tenant-b' })).status, JWT_VERIFICATION_STATUS.HOLD_IDENTITY_CONTEXT));
  check(() => assert.strictEqual(verify(signJwt({ roles: [] })).status, JWT_VERIFICATION_STATUS.HOLD_IDENTITY_CONTEXT));

  check(() => assert.throws(() => verifyOidcJwt({
    token: validToken,
    issuer: ISSUER,
    audience: AUDIENCE,
    jwks,
    allowedAlgorithms: ['HS256'],
  }), /unsupported JWT algorithm/));

  // A correctly signed RSA-1024 JWT is still unacceptable for issuer trust.
  // Verifying its mathematics alone would allow a weak identity signing key.
  const weakKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
  const weakKid = 'weak-test-rsa-1024';
  const weakHeader = b64urlJson({ alg: 'RS256', typ: 'JWT', kid: weakKid });
  const weakPayload = b64urlJson({
    iss: ISSUER, aud: AUDIENCE, sub: 'actor-123', tenant_id: TENANT,
    roles: ['ANALYST'], iat: NOW - 30, nbf: NOW - 30, exp: NOW + 300,
  });
  const weakInput = `${weakHeader}.${weakPayload}`;
  const weakSignature = crypto.sign(
    'RSA-SHA256', Buffer.from(weakInput, 'ascii'), weakKeys.privateKey,
  ).toString('base64url');
  const weakJwks = { keys: [{
    ...weakKeys.publicKey.export({ format: 'jwk' }),
    kid: weakKid, alg: 'RS256', use: 'sig',
  }] };
  const weakJwt = `${weakInput}.${weakSignature}`;
  check(() => assert.strictEqual(
    crypto.verify('RSA-SHA256', Buffer.from(weakInput, 'ascii'), weakKeys.publicKey,
      Buffer.from(weakSignature, 'base64url')), true,
  ));
  check(() => assert.strictEqual(
    verify(weakJwt, { jwks: weakJwks }).status,
    JWT_VERIFICATION_STATUS.HOLD_SIGNATURE,
  ));
  check(() => assert.strictEqual(
    verify(weakJwt, { jwks: weakJwks }).authorizationReady,
    false,
  ));

  const duplicateJwks = { keys: [trustedJwk, { ...trustedJwk }] };
  check(() => assert.strictEqual(verify(validToken, { jwks: duplicateJwks }).status, JWT_VERIFICATION_STATUS.HOLD_SIGNING_KEY));

  check(() => assert.strictEqual(extractBearerToken(`Bearer ${validToken}`), validToken));
  check(() => assert.strictEqual(extractBearerToken(`Basic ${validToken}`), null));
  check(() => assert.strictEqual(extractBearerToken('Bearer token with spaces'), null));

  let fetchCalls = 0;
  let clock = 10_000;
  const fakeFetch = async (url, options) => {
    fetchCalls++;
    assert.strictEqual(url, 'https://issuer.example/.well-known/jwks.json');
    assert.strictEqual(options.redirect, 'error');
    assert.strictEqual(options.method, 'GET');
    return {
      ok: true,
      status: 200,
      headers: { get: (name) => name.toLowerCase() === 'content-type' ? 'application/json; charset=utf-8' : null },
      text: async () => JSON.stringify(jwks),
    };
  };

  const provider = createRemoteJwksProvider({
    issuer: ISSUER,
    jwksUri: 'https://issuer.example/.well-known/jwks.json',
    fetchImpl: fakeFetch,
    cacheTtlMs: 5_000,
    nowMs: () => clock,
  });
  check(() => assert.strictEqual(provider.capabilities.redirectsAllowed, false));
  check(() => assert.strictEqual(provider.capabilities.productionJwksTrustValidated, false));

  await checkAsync(async () => {
    const first = await provider.getJwks();
    const second = await provider.getJwks();
    assert.strictEqual(first, second);
    assert.strictEqual(fetchCalls, 1);
  });

  clock += 5_001;
  await checkAsync(async () => {
    await provider.getJwks();
    assert.strictEqual(fetchCalls, 2);
  });

  const authenticator = createOidcBearerAuthenticator({
    issuer: ISSUER,
    audience: AUDIENCE,
    jwksProvider: provider,
    clockToleranceSeconds: 0,
    maxTokenAgeSeconds: 600,
  });

  await checkAsync(async () => {
    const result = await authenticator.authenticate({
      authorizationHeader: `Bearer ${validToken}`,
      requiredTenantId: TENANT,
      nowEpochSeconds: NOW,
    });
    assert.strictEqual(result.status, AUTHENTICATION_STATUS.AUTHENTICATED);
    assert.strictEqual(result.authorizationReady, true);
    assert.strictEqual(result.cryptographicVerificationPerformedHere, true);
    assert.strictEqual(result.productionAuthenticationValidated, false);
    assert.strictEqual(requireVerifiedIdentityContext(result.identityContext).tenantId, TENANT);
  });

  await checkAsync(async () => {
    const result = await authenticator.authenticate({ authorizationHeader: 'Basic no', requiredTenantId: TENANT, nowEpochSeconds: NOW });
    assert.strictEqual(result.status, AUTHENTICATION_STATUS.HOLD_AUTHORIZATION_HEADER);
    assert.strictEqual(result.authorizationReady, false);
  });

  await checkAsync(async () => {
    const result = await authenticator.authenticate({ authorizationHeader: `Bearer ${signJwt({ tenant_id: 'tenant-b' })}`, requiredTenantId: TENANT, nowEpochSeconds: NOW });
    assert.strictEqual(result.status, AUTHENTICATION_STATUS.HOLD_TOKEN_VERIFICATION);
    assert.strictEqual(result.authorizationReady, false);
  });

  check(() => assert.throws(() => createRemoteJwksProvider({
    issuer: ISSUER,
    jwksUri: 'http://issuer.example/jwks',
    fetchImpl: fakeFetch,
  }), /must use https/));

  check(() => assert.throws(() => createRemoteJwksProvider({
    issuer: 'https://user:pass@issuer.example/',
    jwksUri: 'https://issuer.example/jwks',
    fetchImpl: fakeFetch,
  }), /must not contain credentials/));

  const privateJwk = privateKey.export({ format: 'jwk' });
  const badProvider = createRemoteJwksProvider({
    issuer: ISSUER,
    jwksUri: 'https://issuer.example/private-jwks',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: (name) => name.toLowerCase() === 'content-type' ? 'application/json' : null },
      text: async () => JSON.stringify({ keys: [{ ...privateJwk, kid: 'private', alg: 'RS256' }] }),
    }),
  });
  await checkAsync(async () => {
    await assert.rejects(() => badProvider.getJwks(), /JWKS_PRIVATE_KEY_MATERIAL_REJECTED/);
  });

  for (const [field, value] of [
    ['d', ''], ['p', 'private-prime'], ['q', 'private-prime'],
    ['dp', 'private-exponent'], ['dq', 'private-exponent'], ['qi', 'crt-inverse'],
    ['oth', []], ['k', 'symmetric-material'],
  ]) {
    const privatePartProvider = createRemoteJwksProvider({
      issuer: ISSUER, jwksUri: 'https://issuer.example/private-field-test',
      fetchImpl: async () => ({
        ok: true, status: 200,
        headers: { get: (name) => name.toLowerCase() === 'content-type' ? 'application/json' : null },
        text: async () => JSON.stringify({ keys: [{ ...trustedJwk, [field]: value }] }),
      }),
    });
    await checkAsync(async () => assert.rejects(
      privatePartProvider.getJwks(), /JWKS_PRIVATE_KEY_MATERIAL_REJECTED/,
    ));
  }

  // A content-length header must be enforced before the response body is read.
  const oversizeDeclaredProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/oversized-content-length',
    maxJwksBytes: 1024,
    fetchImpl: async () => ({
      ok: true, status: 200,
      headers: { get: (name) => ({
        'content-type': 'application/json', 'content-length': '2048',
      })[name.toLowerCase()] || null },
      text: async () => { throw new Error('body should not have been read'); },
    }),
  });
  await checkAsync(async () => assert.rejects(
    oversizeDeclaredProvider.getJwks(), /JWKS_RESPONSE_TOO_LARGE/,
  ));

  // Real Web Streams are checked on every chunk; no full text() allocation is
  // required when an adversarial JWKS origin sends more than its allowed cap.
  const oversizeStreamProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/oversized-stream',
    maxJwksBytes: 1024,
    fetchImpl: async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Buffer.from('x'.repeat(700)));
        controller.enqueue(Buffer.from('x'.repeat(700)));
        controller.close();
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  await checkAsync(async () => assert.rejects(
    oversizeStreamProvider.getJwks(), /JWKS_RESPONSE_TOO_LARGE/,
  ));

  const streamedValidProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/valid-stream',
    maxJwksBytes: 1024,
    fetchImpl: async () => new Response(JSON.stringify(jwks), {
      status: 200, headers: { 'content-type': 'application/json' },
    }),
  });
  await checkAsync(async () => assert.strictEqual(
    (await streamedValidProvider.getJwks()).keys[0].kid, KID,
  ));

  // A fetch started before explicit invalidation must not repopulate a
  // revoked signing-key cache or hand its old JWKS to an awaiting verifier.
  const staleResolvers = [];
  const deferredResponse = () => ({
    ok: true, status: 200,
    headers: { get: (name) => name.toLowerCase() === 'content-type' ? 'application/json' : null },
    text: async () => JSON.stringify(jwks),
  });
  const invalidateProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/rotation-jwks',
    fetchImpl: () => new Promise((resolve) => staleResolvers.push(resolve)),
  });
  const staleRequest = invalidateProvider.getJwks();
  const staleRefusal = assert.rejects(staleRequest, /JWKS_FETCH_SUPERSEDED_OR_INVALIDATED/);
  invalidateProvider.invalidate();
  const freshRequest = invalidateProvider.getJwks();
  await checkAsync(async () => {
    assert.strictEqual(staleResolvers.length, 2);
    staleResolvers[1](deferredResponse());
    assert.strictEqual((await freshRequest).keys[0].kid, KID);
    staleResolvers[0](deferredResponse());
    await staleRefusal;
  });

  // A forced key rotation also supersedes older in-flight fetches; old
  // responses may not replace the newer trusted keyset in the cache.
  const refreshResolvers = [];
  const forcedProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/force-refresh-jwks',
    fetchImpl: () => new Promise((resolve) => refreshResolvers.push(resolve)),
  });
  const oldPending = forcedProvider.getJwks();
  const oldRejected = assert.rejects(oldPending, /JWKS_FETCH_SUPERSEDED_OR_INVALIDATED/);
  const rotated = forcedProvider.getJwks({ forceRefresh: true });
  await checkAsync(async () => {
    assert.strictEqual(refreshResolvers.length, 2);
    refreshResolvers[1](deferredResponse());
    assert.strictEqual((await rotated).keys[0].kid, KID);
    refreshResolvers[0](deferredResponse());
    await oldRejected;
    assert.strictEqual((await forcedProvider.getJwks()).keys[0].kid, KID);
    assert.strictEqual(refreshResolvers.length, 2);
  });

  // Rotation with an already-populated cache: readers join the refresh, not old keys.
  let rotationCalls = 0;
  let finishRotation;
  const rotatedJwks = { keys: [{ ...trustedJwk, kid: 'rotated-test-key' }] };
  const rotating = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks',
    fetchImpl: async () => ++rotationCalls === 1 ? deferredResponse()
      : new Promise(resolve => { finishRotation = resolve; }),
  });
  await checkAsync(async () => {
    assert.strictEqual((await rotating.getJwks()).keys[0].kid, KID);
    const refresh = rotating.getJwks({ forceRefresh: true });
    const concurrent = rotating.getJwks();
    finishRotation({ ...deferredResponse(), text: async () => JSON.stringify(rotatedJwks) });
    assert.strictEqual((await refresh).keys[0].kid, 'rotated-test-key');
    assert.strictEqual((await concurrent).keys[0].kid, 'rotated-test-key');
    assert.strictEqual(rotationCalls, 2);
  });
  let timeoutCalls = 0;
  let timedSignal;
  const timeoutProvider = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks', requestTimeoutMs: 30,
    fetchImpl: async (_url, options) => {
      if (++timeoutCalls === 1) { timedSignal = options.signal; return new Promise(() => {}); }
      return deferredResponse();
    },
  });
  await checkAsync(async () => {
    await assert.rejects(timeoutProvider.getJwks(), /JWKS_FETCH_TIMEOUT/);
    assert.strictEqual(timedSignal.aborted, true);
    assert.strictEqual((await timeoutProvider.getJwks()).keys[0].kid, KID);
  });
  const stalledBody = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks', requestTimeoutMs: 30,
    fetchImpl: async () => ({ ...deferredResponse(), text: () => new Promise(() => {}) }),
  });
  await checkAsync(async () => assert.rejects(stalledBody.getJwks(), /JWKS_FETCH_TIMEOUT/));
  let backwardsClock = 100;
  const rollback = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks',
    nowMs: () => backwardsClock, fetchImpl: async () => deferredResponse(),
  });
  await checkAsync(async () => {
    await rollback.getJwks(); backwardsClock = 99;
    await assert.rejects(rollback.getJwks(), /JWKS_CLOCK_REGRESSION/);
    assert.strictEqual((await rollback.getJwks()).keys[0].kid, KID);
  });
  check(() => assert.throws(() => createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks', requestTimeoutMs: 0,
  }), /requestTimeoutMs/));
  let failedRotationCalls = 0;
  const failedRotation = createRemoteJwksProvider({
    issuer: ISSUER, jwksUri: 'https://issuer.example/jwks',
    fetchImpl: async () => { if (++failedRotationCalls > 1) throw Error('rotation unavailable'); return deferredResponse(); },
  });
  await checkAsync(async () => {
    await failedRotation.getJwks();
    await assert.rejects(failedRotation.getJwks({ forceRefresh: true }), /rotation unavailable/);
    await assert.rejects(failedRotation.getJwks(), /rotation unavailable/);
  });
  // Cache expiry must be irreversible even after a failed fetch and rollback.
  let cacheClock=100,cacheFetches=0;
  const expiredCache=createRemoteJwksProvider({issuer:ISSUER,jwksUri:'https://issuer.example/jwks',cacheTtlMs:10,nowMs:()=>cacheClock,
    fetchImpl:async()=>{if(++cacheFetches>1)throw Error('synthetic unavailable');return deferredResponse();}});
  await checkAsync(async()=>{
    await expiredCache.getJwks();cacheClock=120;
    await assert.rejects(expiredCache.getJwks(),/synthetic unavailable/);
    cacheClock=105;
    await assert.rejects(expiredCache.getJwks(),/JWKS_CLOCK_REGRESSION/);
    await assert.rejects(expiredCache.getJwks(),/synthetic unavailable/);
    assert.equal(cacheFetches,3);
  });
  // Separate provider caches cannot share or mutate nested metadata.
  const withOps={keys:[{...trustedJwk,key_ops:['verify'],extension:{nested:['public']}}]};
  let fetchOptions;
  const immutable=createRemoteJwksProvider({issuer:ISSUER,jwksUri:'https://issuer.example/keys-A',
    fetchImpl:async(_url,opts)=>{fetchOptions=opts;return new Response(JSON.stringify(withOps),{headers:{'content-type':'application/jwk-set+json'}});}});
  const other=createRemoteJwksProvider({issuer:'https://other.example/',jwksUri:'https://other.example/keys-B',
    fetchImpl:async()=>new Response(JSON.stringify(rotatedJwks),{headers:{'content-type':'application/json'}})});
  await checkAsync(async()=>{
    const a=await immutable.getJwks(),b=await other.getJwks();
    assert.equal(fetchOptions.credentials,'omit');
    assert.notEqual(a.keys[0].kid,b.keys[0].kid);
    assert.throws(()=>a.keys[0].key_ops.push('sign'),TypeError);
    assert.throws(()=>a.keys[0].extension.nested.push('mutated'),TypeError);
    assert.deepEqual((await immutable.getJwks()).keys[0].key_ops,['verify']);
    assert.equal((await other.getJwks()).keys[0].kid,'rotated-test-key');
  });
  check(()=>assert.throws(()=>createOidcBearerAuthenticator({issuer:ISSUER,audience:AUDIENCE,jwksProvider:other}),/JWKS_PROVIDER_ISSUER_MISMATCH/));
  for(const mime of ['text/html; marker=application/json','text/plain+json','application/jsonp']){
    const invalid=createRemoteJwksProvider({issuer:ISSUER,jwksUri:'https://issuer.example/jwks',
      fetchImpl:async()=>new Response(JSON.stringify(jwks),{headers:{'content-type':mime}})});
    await checkAsync(()=>assert.rejects(invalid.getJwks(),/JWKS_CONTENT_TYPE_INVALID/));
  }
  const algorithms=['RS256'];
  const mutableProvider={getJwks:async()=>jwks};
  const pinned=createOidcBearerAuthenticator({issuer:ISSUER,audience:AUDIENCE,jwksProvider:mutableProvider,allowedAlgorithms:algorithms,clockToleranceSeconds:0});
  algorithms[0]='HS256';mutableProvider.getJwks=async()=>{throw Error('replaced');};
  await checkAsync(async()=>{
    const out=await pinned.authenticate({authorizationHeader:'Bearer '+validToken,requiredTenantId:TENANT,nowEpochSeconds:NOW});
    assert.equal(out.authorizationReady,true);
  });
  // Canonical compact JWTs have exactly one base64url representation.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const signedParts = validToken.split('.');
  const sig = signedParts[2];
  const idx = alphabet.indexOf(sig.at(-1));
  const alternateSig = sig.slice(0,-1) + alphabet[idx ^ 1];
  check(() => assert.deepStrictEqual(Buffer.from(alternateSig,'base64url'), Buffer.from(sig,'base64url')));
  check(() => assert.strictEqual(verify([signedParts[0], signedParts[1], alternateSig].join('.')).status, JWT_VERIFICATION_STATUS.HOLD_SIGNATURE));
  for (const keyOverride of [{d:''},{p:''},{k:''},{key_ops:'verify'},{key_ops:['verify','sign']}]) {
    check(() => assert.strictEqual(verify(validToken,{jwks:{keys:[{...trustedJwk,...keyOverride}]}}).status, JWT_VERIFICATION_STATUS.HOLD_SIGNING_KEY));
  }
  check(() => assert.strictEqual(verify(validToken,{jwks:{keys:[{...trustedJwk,key_ops:['verify']}]}}).authorizationReady,true));
  check(() => assert.strictEqual(verify(signJwt({exp:NOW+10,nbf:NOW+10}),{clockToleranceSeconds:60}).status, JWT_VERIFICATION_STATUS.HOLD_NOT_BEFORE));
  check(() => assert.strictEqual(verify(signJwt({exp:NOW+10,iat:NOW+10}),{clockToleranceSeconds:60}).status, JWT_VERIFICATION_STATUS.HOLD_ISSUED_AT));
  await checkAsync(async () => {
    const originalNow=Date.now;
    let clockMs=NOW*1000;
    try {
      Date.now=()=>clockMs;
      const delayedAuthenticator=createOidcBearerAuthenticator({
        issuer:ISSUER,audience:AUDIENCE,clockToleranceSeconds:0,
        jwksProvider:{getJwks:async()=>{clockMs=(NOW+2)*1000;return jwks;}},
      });
      const result=await delayedAuthenticator.authenticate({authorizationHeader:'Bearer '+signJwt({exp:NOW+1}),requiredTenantId:TENANT});
      assert.strictEqual(result.authorizationReady,false);
      assert.strictEqual(result.tokenVerificationStatus,JWT_VERIFICATION_STATUS.HOLD_EXPIRY);
    } finally { Date.now=originalNow; }
  });
  console.log(`OIDC_JWT_JWKS_AUTHENTICATION_V1: PASS (${checks} checks)`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
