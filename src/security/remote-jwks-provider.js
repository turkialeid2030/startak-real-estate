'use strict';

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_JWKS_BYTES = 256 * 1024;
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${field} must be a non-empty string`);
  return value.trim();
}

function validateHttpsUrl(value, field) {
  const text = requiredString(value, field);
  let url;
  try {
    url = new URL(text);
  } catch (_) {
    throw new TypeError(`${field} must be a valid URL`);
  }
  if (url.protocol !== 'https:') throw new TypeError(`${field} must use https`);
  if (url.username || url.password) throw new TypeError(`${field} must not contain credentials`);
  if (url.hash) throw new TypeError(`${field} must not contain a fragment`);
  return url.toString();
}

// JSON-decoded metadata may include arrays (key_ops, x5c) or extensions.
 // Freeze every nested object before exposing the shared cached keyset.
function freezeJsonTree(root){
 const stack=[root];
 while(stack.length){
  const value=stack.pop();
  if(!value||typeof value!=='object'||Object.isFrozen(value))continue;
  for(const child of Object.values(value))if(child&&typeof child==='object')stack.push(child);
  Object.freeze(value);
 }
 return root;
}
function normalizeJwks(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.keys)) {
    throw new Error('JWKS_DOCUMENT_INVALID');
  }
  const keys = value.keys.map((key, index) => {
    if (!key || typeof key !== 'object' || Array.isArray(key)) throw new Error(`JWKS_KEY_INVALID:${index}`);
    // A public JWKS may contain only public JWK parameters. Refuse any
    // RSA private component, including an empty-valued "d" or p/q factors,
    // rather than relying on the truthiness of just the private exponent.
    const privateFields = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth', 'k'];
    if (privateFields.some((field) => Object.prototype.hasOwnProperty.call(key, field))) {
      throw new Error(`JWKS_PRIVATE_KEY_MATERIAL_REJECTED:${index}`);
    }
    if (typeof key.kid !== 'string' || key.kid.trim() === '') throw new Error(`JWKS_KID_REQUIRED:${index}`);
    return freezeJsonTree({ ...key });
  });
  if (keys.length === 0) throw new Error('JWKS_KEYS_REQUIRED');
  return Object.freeze({ keys: Object.freeze(keys) });
}

// Enforce a streaming byte cap when the transport supports Web Streams.
// Checking the size *after* response.text() is too late to prevent a hostile
// oversized JWKS response from consuming substantial server memory.
async function readBoundedJwksResponse(response, maxBytes) {
  const rawLength = typeof response.headers?.get === 'function'
    ? response.headers.get('content-length')
    : null;
  if (rawLength != null && String(rawLength).trim() !== '') {
    const declaredLength = Number(rawLength);
    if (!Number.isSafeInteger(declaredLength) || declaredLength < 0) {
      throw new Error('JWKS_CONTENT_LENGTH_INVALID');
    }
    if (declaredLength > maxBytes) throw new Error('JWKS_RESPONSE_TOO_LARGE');
  }
  if (!response.body || typeof response.body.getReader !== 'function') {
    // Compatibility for injected deterministic test transports that provide
    // only text(). Production Fetch responses use the bounded stream below.
    const result = await response.text();
    if (typeof result !== 'string' || !result.length) throw new Error('JWKS_EMPTY_RESPONSE');
    if (Buffer.byteLength(result, 'utf8') > maxBytes) throw new Error('JWKS_RESPONSE_TOO_LARGE');
    return result;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new Error('JWKS_RESPONSE_CHUNK_INVALID');
      total += value.byteLength;
      if (total > maxBytes) throw new Error('JWKS_RESPONSE_TOO_LARGE');
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new Error('JWKS_EMPTY_RESPONSE');
  return Buffer.concat(chunks, total).toString('utf8');
}

/**
 * Creates a pinned remote JWKS provider. The JWKS URI is configuration, not token-
 * controlled input. Redirects are rejected to avoid silently moving the trust root.
 * The provider validates transport shape and public-key-only JSON, then caches the
 * document for a bounded interval.
 *
 * This provider does not perform OIDC discovery, certificate pinning, revocation,
 * production secret management, or independent TLS/IdP qualification.
 */
function createRemoteJwksProvider({
  issuer,
  jwksUri,
  fetchImpl = globalThis.fetch,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  nowMs = () => Date.now(),
  maxJwksBytes = MAX_JWKS_BYTES,
  requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
} = {}) {
  const configuredIssuer = validateHttpsUrl(issuer, 'issuer');
  const configuredJwksUri = validateHttpsUrl(jwksUri, 'jwksUri');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
  if (!Number.isFinite(cacheTtlMs) || cacheTtlMs < 0 || cacheTtlMs > 24 * 60 * 60 * 1000) {
    throw new TypeError('cacheTtlMs must be between 0 and 86400000');
  }
  if (typeof nowMs !== 'function') throw new TypeError('nowMs must be a function');
  if (!Number.isInteger(maxJwksBytes) || maxJwksBytes < 1024 || maxJwksBytes > 1024 * 1024) {
    throw new TypeError('maxJwksBytes must be an integer between 1024 and 1048576');
  }

  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 10 || requestTimeoutMs > 60_000) {
    throw new TypeError('requestTimeoutMs must be an integer between 10 and 60000');
  }

  let cached = null;
  let cachedAt = 0;
  let lastObservedAt = null;
  let inFlight = null;
  // Monotonic epoch prevents a previously started HTTP response from
  // restoring keys after invalidation or an explicit key rotation refresh.
  let cacheEpoch = 0;

  async function fetchJwks(signal) {
    const response = await fetchImpl(configuredJwksUri, {
      method: 'GET',
      headers: { accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal,
    });
    if (!response || response.ok !== true || response.status !== 200) throw new Error('JWKS_FETCH_FAILED');

    const contentType = typeof response.headers?.get === 'function'
      ? String(response.headers.get('content-type') || '').toLowerCase()
      : '';
    if (contentType && !/^application\/(?:json|[a-z0-9!#$&^_.+-]+\+json)(?:\s*;.*)?$/.test(contentType.trim())) {
      throw new Error('JWKS_CONTENT_TYPE_INVALID');
    }

    const text = await readBoundedJwksResponse(response, maxJwksBytes);

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      throw new Error('JWKS_JSON_INVALID');
    }
    return normalizeJwks(parsed);
  }

  // Bound both headers and body, including injected transports that ignore abort.
  function fetchWithDeadline() {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('JWKS_FETCH_TIMEOUT'));
        controller.abort();
      }, requestTimeoutMs);
    });
    return Promise.race([fetchJwks(controller.signal), deadline]).finally(() => clearTimeout(timer));
  }

  function observeClock(){
    const current=nowMs();
    if(!Number.isFinite(current)){invalidate();throw new Error('JWKS_CLOCK_INVALID');}
    if(lastObservedAt!==null&&current<lastObservedAt){
      invalidate();lastObservedAt=current;throw new Error('JWKS_CLOCK_REGRESSION');
    }
    lastObservedAt=current;return current;
  }
  async function getJwks({ forceRefresh = false } = {}) {
    const current=observeClock();
    if (!forceRefresh && inFlight) return inFlight;
    if (!forceRefresh && cached && current - cachedAt < cacheTtlMs) return cached;
    // Never serve the previous keyset while rotation is pending or has failed.
    // Once expired or explicitly refreshed, old keys cannot be resurrected
    // after a failed fetch even if the wall clock subsequently moves back.
    cached = null; cachedAt = 0;

    const requestEpoch = ++cacheEpoch;
    const request = fetchWithDeadline()
      .then((jwks) => {
        if (cacheEpoch !== requestEpoch) {
          throw new Error('JWKS_FETCH_SUPERSEDED_OR_INVALIDATED');
        }
        const completedAt = observeClock();
        cached = jwks;
        cachedAt = completedAt;
        return jwks;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });
    inFlight = request;
    return request;
  }

  function invalidate() {
    // A pending response is never trusted after revocation/invalidation:
    // the original getJwks() promise rejects rather than issuing old keys.
    cacheEpoch++;
    cached = null;
    cachedAt = 0;
    inFlight = null;
  }

  return Object.freeze({
    issuer: configuredIssuer,
    jwksUri: configuredJwksUri,
    getJwks,
    invalidate,
    capabilities: Object.freeze({
      pinnedJwksUri: true,
      redirectsAllowed: false,
      boundedCache: true,
      boundedRequestDeadline: true,
      privateJwkMaterialRejected: true,
      productionJwksTrustValidated: false,
    }),
    semantics: 'JWKS is fetched only from the configured HTTPS URI with redirects rejected and bounded caching. This does not independently certify the issuer, TLS path, DNS, key lifecycle, revocation process, or production IdP configuration.',
  });
}

module.exports = {
  DEFAULT_CACHE_TTL_MS,
  MAX_JWKS_BYTES,
  DEFAULT_REQUEST_TIMEOUT_MS,
  createRemoteJwksProvider,
};
