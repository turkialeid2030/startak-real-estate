'use strict';

const crypto = require('crypto');
const {
  ACCESS_MODE,
  ACQUISITION_METHOD,
  createPrivateAlphaAcquisitionPlan,
  validateAcquisitionExecutionSafety,
} = require('./private-alpha-acquisition-orchestrator');
const { sourceUrlMatchesProvider, getCanonicalSourceProvider } = require('./source-provider-registry');

const CAPABILITY = 'C53_PRIVATE_ALPHA_SOURCE_ACQUISITION_RUNTIME_V1';
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_REDIRECTS = 5;

const ALLOWED_CONTENT_TYPES = Object.freeze([
  'text/html',
  'text/plain',
  'text/csv',
  'application/json',
  'application/xml',
  'text/xml',
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
]);

class AcquisitionRuntimeError extends Error {
  constructor(code, message, details = {}) {
    super(message || code);
    this.name = 'AcquisitionRuntimeError';
    this.code = code;
    this.details = Object.freeze({ ...details });
  }
}

function sha256Bytes(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function normalizeContentType(value) {
  return String(value || '').split(';')[0].trim().toLowerCase();
}

function assertAllowedFinalUrl(provider, urlText) {
  if (!sourceUrlMatchesProvider(provider, urlText)) {
    throw new AcquisitionRuntimeError('C53_FINAL_URL_PROVIDER_MISMATCH', 'Final URL left the governed provider domain.', { finalUrl: urlText });
  }
}

function buildEvidence({ plan, method, sourceUrl, finalUrl, bytes, contentType, retrievedAt, metadata = {} }) {
  const artifactHashSha256 = sha256Bytes(bytes);
  const textLike = contentType.startsWith('text/') || ['application/json', 'application/xml'].includes(contentType);
  return Object.freeze({
    capability: CAPABILITY,
    operatingMode: 'PRIVATE_ALPHA',
    sourceProvider: plan.sourceProvider,
    sourceTier: plan.sourceTier,
    accessMode: plan.accessMode,
    acquisitionMethod: method,
    sourceUrl,
    finalUrl,
    retrievedAt,
    contentType,
    byteLength: bytes.length,
    artifactHashSha256,
    text: textLike ? bytes.toString('utf8') : null,
    artifactBase64: textLike ? null : bytes.toString('base64'),
    metadata: Object.freeze({ ...metadata }),
    provenance: Object.freeze({
      sourceUrl,
      finalUrl,
      retrievedAt,
      acquisitionMethod: method,
      artifactHashSha256,
      sourceProvider: plan.sourceProvider,
      handoff: 'C2N/C2S',
    }),
    rightsApprovalEstablished: false,
    commercialUseAuthorized: false,
    publicDeploymentAuthorized: false,
    transactionAuthorized: false,
    approvalAuthorized: false,
  });
}

// A single acquisition deadline covers headers, redirects and body reads.
// Abort races also bound injected adapters that do not cooperate with signal.
function boundedAwait(start, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) { onAbort(); return; }
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve().then(() => { signal.throwIfAborted(); return start(); }).then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', onAbort));
  });
}
function cancelBody(response) {
  try { Promise.resolve(response?.body?.cancel?.()).catch(() => {}); } catch (_) {}
}
async function readResponseBodyBounded(response, maxBytes, signal) {
  const rawLength = response.headers?.get?.('content-length');
  const declared = rawLength === null || rawLength === undefined ? null : Number(rawLength);
  if (declared !== null && Number.isFinite(declared) && declared > maxBytes) {
    cancelBody(response);
    throw new AcquisitionRuntimeError('C53_ARTIFACT_TOO_LARGE', 'Declared response size exceeds configured limit.', { declared, maxBytes });
  }
  if (typeof response.body?.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const part = await boundedAwait(() => reader.read(), signal);
        signal.throwIfAborted();
        if (part.done) break;
        if (!(part.value instanceof Uint8Array)) {
          throw new AcquisitionRuntimeError('C53_RESPONSE_CHUNK_INVALID', 'Unexpected source response chunk.');
        }
        total += part.value.byteLength;
        if (total > maxBytes) {
          throw new AcquisitionRuntimeError('C53_ARTIFACT_TOO_LARGE', 'Response stream exceeded configured limit.', { maxBytes });
        }
        chunks.push(Buffer.from(part.value));
      }
    } catch (error) {
      // Cancellation is best effort; a stalled cancellation must not defeat
      // the original timeout or byte limit.
      try { Promise.resolve(reader.cancel()).catch(() => {}); } catch (_) {}
      throw error;
    } finally {
      try { reader.releaseLock(); } catch (_) {}
    }
    return Buffer.concat(chunks, total);
  }
  // Only injected test doubles normally use this fallback.
  const bytes = Buffer.from(await boundedAwait(() => response.arrayBuffer(), signal));
  signal.throwIfAborted();
  if (bytes.length > maxBytes) {
    throw new AcquisitionRuntimeError('C53_ARTIFACT_TOO_LARGE', 'Response size exceeds configured limit.', { actual: bytes.length, maxBytes });
  }
  return bytes;
}
async function fetchWithGovernedRedirects({ provider, url, fetchImpl, signal, maxRedirects, headers }) {
  let currentUrl = url;
  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    signal.throwIfAborted();
    assertAllowedFinalUrl(provider, currentUrl);
    let response;
    try {
      response = await boundedAwait(async () => {
        const res = await fetchImpl(currentUrl, {
          method: 'GET', redirect: 'manual', signal, headers,
        });
        if (signal.aborted) { cancelBody(res); signal.throwIfAborted(); }
        return res;
      }, signal);
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (error?.name === 'AbortError') {
        throw new AcquisitionRuntimeError('C53_FETCH_TIMEOUT', 'Source retrieval timed out.');
      }
      throw new AcquisitionRuntimeError('C53_FETCH_FAILED', 'Source retrieval failed.');
    }
    if (signal.aborted) { cancelBody(response); signal.throwIfAborted(); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers?.get?.('location');
      cancelBody(response);
      if (!location) throw new AcquisitionRuntimeError('C53_REDIRECT_WITHOUT_LOCATION', 'Redirect had no Location header.');
      if (redirectCount === maxRedirects) throw new AcquisitionRuntimeError('C53_TOO_MANY_REDIRECTS', 'Redirect limit exceeded.');
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    if (!response.ok) {
      cancelBody(response);
      throw new AcquisitionRuntimeError('C53_HTTP_STATUS_REJECTED', `Source returned HTTP ${response.status}.`, { status: response.status });
    }
    return { response, finalUrl: currentUrl };
  }
  throw new AcquisitionRuntimeError('C53_TOO_MANY_REDIRECTS', 'Redirect limit exceeded.');
}

async function acquirePublicArtifact({
  sourceProvider,
  sourceUrl,
  method = ACQUISITION_METHOD.DIRECT_HTTPS_FETCH,
  contentHints = [],
  fetchImpl = globalThis.fetch,
  maxBytes = DEFAULT_MAX_BYTES,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxRedirects = DEFAULT_MAX_REDIRECTS,
  now = () => new Date().toISOString(),
} = {}) {
  if (typeof fetchImpl !== 'function') throw new AcquisitionRuntimeError('C53_FETCH_IMPLEMENTATION_REQUIRED');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > DEFAULT_MAX_BYTES ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
      !Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > DEFAULT_MAX_REDIRECTS) {
    throw new AcquisitionRuntimeError('C53_ACQUISITION_BOUNDS_INVALID', 'Invalid source size/time/redirect bounds.');
  }
  if (![ACQUISITION_METHOD.DIRECT_HTTPS_FETCH, ACQUISITION_METHOD.OFFICIAL_FILE_DOWNLOAD, ACQUISITION_METHOD.SITEMAP_RSS_DISCOVERY].includes(method)) {
    throw new AcquisitionRuntimeError('C53_PUBLIC_FETCH_METHOD_NOT_ALLOWED');
  }
  const accessMode = method === ACQUISITION_METHOD.OFFICIAL_FILE_DOWNLOAD ? ACCESS_MODE.DOCUMENT_OR_FILE : ACCESS_MODE.PUBLIC_WEB;
  const plan = createPrivateAlphaAcquisitionPlan({ sourceProvider, sourceUrl, accessMode, contentHints });
  if (!plan.ready || !plan.methods.includes(method)) {
    throw new AcquisitionRuntimeError('C53_ACQUISITION_PLAN_NOT_READY', 'Governed acquisition plan rejected source/method.', { blockers: plan.blockers });
  }
  const provider = getCanonicalSourceProvider(sourceProvider);
  const headers = Object.freeze({
    'user-agent': 'Startak-Private-Alpha/1.0 (+owner-only research)',
    accept: '*/*',
  });
  const controller = new AbortController();
  const signal = controller.signal;
  const timer = setTimeout(() => controller.abort(new AcquisitionRuntimeError('C53_FETCH_TIMEOUT', 'Source acquisition exceeded its complete deadline.', { timeoutMs })), timeoutMs);
  try {
    const { response, finalUrl } = await fetchWithGovernedRedirects({ provider, url: sourceUrl, fetchImpl, signal, maxRedirects, headers });
    const contentType = normalizeContentType(response.headers?.get?.('content-type')) || 'application/octet-stream';
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      cancelBody(response);
      throw new AcquisitionRuntimeError('C53_CONTENT_TYPE_NOT_ALLOWED', 'Response content type is outside the private-alpha acquisition allowlist.', { contentType });
    }
    const bytes = await readResponseBodyBounded(response, maxBytes, signal);
    signal.throwIfAborted();
    return buildEvidence({
      plan, method, sourceUrl, finalUrl, bytes, contentType, retrievedAt: now(),
      metadata: { httpStatus: response.status, apiUsed: false, credentialsSent: false },
    });
  } finally {
    clearTimeout(timer);
  }
}

function validateArtifactLimit(maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > DEFAULT_MAX_BYTES) {
    throw new AcquisitionRuntimeError('C53_ACQUISITION_BOUNDS_INVALID');
  }
}
function validateArtifactContentType(value, fallback) {
  if (value != null && typeof value !== 'string') throw new AcquisitionRuntimeError('C53_CONTENT_TYPE_NOT_ALLOWED');
  const type = normalizeContentType(value) || fallback;
  if (!ALLOWED_CONTENT_TYPES.includes(type)) throw new AcquisitionRuntimeError('C53_CONTENT_TYPE_NOT_ALLOWED');
  return type;
}
function boundedArtifactBytes(value, maxBytes) {
  if (value == null) throw new AcquisitionRuntimeError('C53_EMPTY_ARTIFACT');
  if (typeof value !== 'string' && !(value instanceof Uint8Array)) throw new AcquisitionRuntimeError('C53_ARTIFACT_BYTES_INVALID');
  const length = typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : value.byteLength;
  if (!length) throw new AcquisitionRuntimeError('C53_EMPTY_ARTIFACT');
  if (length > maxBytes) throw new AcquisitionRuntimeError('C53_ARTIFACT_TOO_LARGE', 'Artifact exceeds configured size.', { actual: length, maxBytes });
  return Buffer.from(value);
}

async function acquireWithBrowserAdapter({
  sourceProvider,
  sourceUrl,
  accessMode = ACCESS_MODE.PUBLIC_WEB,
  browserAdapter,
  userAuthorizedSession = false,
  maxBytes = DEFAULT_MAX_BYTES,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = () => new Date().toISOString(),
} = {}) {
  if (typeof browserAdapter !== 'function') throw new AcquisitionRuntimeError('C53_BROWSER_ADAPTER_REQUIRED');
  validateArtifactLimit(maxBytes);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000) throw new AcquisitionRuntimeError('C53_ACQUISITION_BOUNDS_INVALID');
  const method = accessMode === ACCESS_MODE.USER_AUTHENTICATED
    ? ACQUISITION_METHOD.USER_AUTHORIZED_BROWSER_SESSION
    : ACQUISITION_METHOD.PUBLIC_BROWSER_RENDER;
  const plan = createPrivateAlphaAcquisitionPlan({ sourceProvider, sourceUrl, accessMode });
  if (!plan.ready || !plan.methods.includes(method)) {
    throw new AcquisitionRuntimeError('C53_ACQUISITION_PLAN_NOT_READY', 'Governed browser acquisition plan rejected source/method.', { blockers: plan.blockers });
  }
  const safety = validateAcquisitionExecutionSafety({ accessMode, userAuthorizedSession });
  if (!safety.safe) throw new AcquisitionRuntimeError('C53_BROWSER_EXECUTION_UNSAFE', 'Browser acquisition safety contract failed.', { blockers: safety.blockers });

  const controller = new AbortController();
  const signal = controller.signal;
  const timer = setTimeout(() => controller.abort(new AcquisitionRuntimeError('C53_FETCH_TIMEOUT', 'Browser acquisition deadline exceeded.', { timeoutMs })), timeoutMs);
  let result;
  try {
    result = await boundedAwait(() => browserAdapter(Object.freeze({
      sourceUrl, sourceProvider, userAuthorizedSession, signal, timeoutMs, maxBytes,
      captchaBypassAllowed: false, credentialBypassAllowed: false,
      accessControlEvasionAllowed: false, rateLimitEvasionAllowed: false,
    })), signal);
    signal.throwIfAborted();
  } finally {
    clearTimeout(timer);
  }
  if (!result || typeof result !== 'object') throw new AcquisitionRuntimeError('C53_BROWSER_RESULT_REQUIRED');
  const provider = getCanonicalSourceProvider(sourceProvider);
  const finalUrl = result.finalUrl || sourceUrl;
  assertAllowedFinalUrl(provider, finalUrl);
  const postSafety = validateAcquisitionExecutionSafety({
    accessMode,
    userAuthorizedSession,
    credentialBypassUsed: result.credentialBypassUsed === true,
    captchaBypassUsed: result.captchaBypassUsed === true,
    accessControlEvasionUsed: result.accessControlEvasionUsed === true,
    rateLimitEvasionUsed: result.rateLimitEvasionUsed === true,
  });
  if (!postSafety.safe) throw new AcquisitionRuntimeError('C53_BROWSER_RESULT_UNSAFE', 'Browser adapter reported a forbidden bypass/evasion.', { blockers: postSafety.blockers });
  const contentType = validateArtifactContentType(result.contentType, 'text/html');
  const bytes = boundedArtifactBytes(result.bytes ?? result.html ?? result.text, maxBytes);
  return buildEvidence({
    plan,
    method,
    sourceUrl,
    finalUrl,
    bytes,
    contentType,
    retrievedAt: now(),
    metadata: {
      browserRendered: true,
      apiUsed: false,
      authenticatedSession: accessMode === ACCESS_MODE.USER_AUTHENTICATED,
      userAuthorizedSession: accessMode === ACCESS_MODE.USER_AUTHENTICATED ? true : false,
    },
  });
}

function acquireManualArtifact({
  sourceProvider,
  sourceUrl,
  bytes,
  contentType = 'application/octet-stream',
  method = ACQUISITION_METHOD.MANUAL_UPLOAD,
  now = () => new Date().toISOString(),
  maxBytes = DEFAULT_MAX_BYTES,
} = {}) {
  validateArtifactLimit(maxBytes);
  if (![ACQUISITION_METHOD.MANUAL_UPLOAD, ACQUISITION_METHOD.MANUAL_ASSISTED_CAPTURE, ACQUISITION_METHOD.USER_AUTHORIZED_EXPORT].includes(method)) {
    throw new AcquisitionRuntimeError('C53_MANUAL_METHOD_NOT_ALLOWED');
  }
  const accessMode = method === ACQUISITION_METHOD.USER_AUTHORIZED_EXPORT ? ACCESS_MODE.USER_AUTHENTICATED : ACCESS_MODE.DOCUMENT_OR_FILE;
  const plan = createPrivateAlphaAcquisitionPlan({ sourceProvider, sourceUrl, accessMode });
  if (!plan.ready || !plan.methods.includes(method)) throw new AcquisitionRuntimeError('C53_ACQUISITION_PLAN_NOT_READY', 'Manual acquisition plan rejected source/method.', { blockers: plan.blockers });
  const normalizedContentType = validateArtifactContentType(contentType, 'application/octet-stream');
  const buffer = boundedArtifactBytes(bytes, maxBytes);
  return buildEvidence({
    plan,
    method,
    sourceUrl,
    finalUrl: sourceUrl,
    bytes: buffer,
    contentType: normalizedContentType,
    retrievedAt: now(),
    metadata: { manualOrUserExport: true, apiUsed: false },
  });
}

module.exports = Object.freeze({
  CAPABILITY,
  DEFAULT_MAX_BYTES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_REDIRECTS,
  ALLOWED_CONTENT_TYPES,
  AcquisitionRuntimeError,
  acquirePublicArtifact,
  acquireWithBrowserAdapter,
  acquireManualArtifact,
  sha256Bytes,
});
