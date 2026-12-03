import {parseMonetaryInteger as parseConfiguredInteger} from './_money-budget.mjs';
import { sha256Hex } from './_guardrails.mjs';

import { readBoundedText } from './_bounded-body.mjs';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 5000;
const TURNSTILE_ACTION = 'riai_ai_assist';
const MAX_TURNSTILE_TOKEN_LENGTH = 4096;
const DEFAULT_BUDGET_TTL_SECONDS = 90000;

function trim(value, max = 4096) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function validateSameOriginRequest(request) {
  let requestUrl;
  try { requestUrl = new URL(request.url); }
  catch (_) { return Object.freeze({ ok: false, status: 400, code: 'AI_REQUEST_URL_INVALID' }); }

  const origin = request.headers.get('origin');
  if (origin && origin !== requestUrl.origin) {
    return Object.freeze({ ok: false, status: 403, code: 'AI_CROSS_ORIGIN_REQUEST_BLOCKED' });
  }
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return Object.freeze({ ok: false, status: 403, code: 'AI_CROSS_SITE_REQUEST_BLOCKED' });
  }
  return Object.freeze({ ok: true, requestUrl });
}

function publicAiEnabled(env = {}) {
  return String(env.RIAI_PUBLIC_AI_ENABLED || '').toLowerCase() === 'true';
}

async function verifyTurnstile({ request, env = {}, token, fetchImpl = fetch } = {}) {
  const secret = trim(env.RIAI_TURNSTILE_SECRET_KEY, 4096);
  if (!secret) return Object.freeze({ ok: false, status: 503, code: 'AI_TURNSTILE_NOT_CONFIGURED' });

  const responseToken = trim(token, MAX_TURNSTILE_TOKEN_LENGTH + 1);
  if (!responseToken) return Object.freeze({ ok: false, status: 401, code: 'AI_TURNSTILE_REQUIRED' });
  if (responseToken.length > MAX_TURNSTILE_TOKEN_LENGTH) {
    return Object.freeze({ ok: false, status: 400, code: 'AI_TURNSTILE_TOKEN_INVALID' });
  }

  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('TURNSTILE_DEADLINE_EXCEEDED'));
    }, TURNSTILE_TIMEOUT_MS);
  });
  let response;
  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', responseToken);
    const pending = Promise.resolve().then(() => fetchImpl(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: controller.signal,
      redirect: 'error',
    })).then(result => {
      // A non-cooperative adapter may finish after the request deadline.
      // Discard its response rather than authorize a timed-out request.
      if (controller.signal.aborted) {
        void result?.body?.cancel().catch(() => {});
        throw new Error('TURNSTILE_DEADLINE_EXCEEDED');
      }
      return result;
    });
    response = await Promise.race([pending, deadline]);
  } catch (_) {
    clearTimeout(timer);
    return Object.freeze({ ok: false, status: 503, code: 'AI_TURNSTILE_UNAVAILABLE' });
  }
  if (!response.ok) {
    clearTimeout(timer);
    void response.body?.cancel().catch(() => {});
    return Object.freeze({ ok: false, status: 503, code: 'AI_TURNSTILE_UNAVAILABLE' });
  }

  let payload;
  try { payload = JSON.parse(await Promise.race([readBoundedText(response, {maxBytes:16384,timeoutMs:TURNSTILE_TIMEOUT_MS,signal:controller.signal}), deadline])); }
  catch (_) { return Object.freeze({ ok: false, status: 503, code: 'AI_TURNSTILE_RESPONSE_INVALID' }); }
  finally { clearTimeout(timer); }

  if (!payload || payload.success !== true) {
    return Object.freeze({ ok: false, status: 403, code: 'AI_TURNSTILE_FAILED' });
  }
  if (payload.action !== TURNSTILE_ACTION) {
    return Object.freeze({ ok: false, status: 403, code: 'AI_TURNSTILE_ACTION_INVALID' });
  }

  const requestHost = new URL(request.url).hostname.toLowerCase();
  const verifiedHost = trim(payload.hostname, 253).toLowerCase();
  if (!verifiedHost || verifiedHost !== requestHost) {
    return Object.freeze({ ok: false, status: 403, code: 'AI_TURNSTILE_HOSTNAME_INVALID' });
  }

  return Object.freeze({ ok: true, mode: 'CLOUDFLARE_TURNSTILE' });
}

async function createPublicAccessIdentity(request, env = {}) {
  const salt = trim(env.RIAI_AUDIT_SUBJECT_SALT, 4096);
  if (!salt) return Object.freeze({ ok: false, status: 503, code: 'AI_PUBLIC_SUBJECT_SALT_NOT_CONFIGURED' });

  const connectingIp = trim(request.headers.get('cf-connecting-ip'), 128);
  if (!connectingIp) return Object.freeze({ ok: false, status: 503, code: 'AI_PUBLIC_SUBJECT_UNAVAILABLE' });

  const digest = await sha256Hex(`${salt}:${connectingIp}`);
  return Object.freeze({
    ok: true,
    mode: 'CLOUDFLARE_TURNSTILE',
    subjectPresent: true,
    subject: `PUBLIC:${digest}`,
  });
}

function resolveTokenBudgetConfig(env = {}) {
  const raw = parseConfiguredInteger(env.RIAI_AI_GLOBAL_TOKEN_BUDGET_PER_DAY);
  const ttlRaw = parseConfiguredInteger(env.RIAI_AI_TOKEN_BUDGET_TTL_SECONDS);
  return Object.freeze({
    globalPerDay: Number.isInteger(raw) && raw > 0 ? raw : null,
    ttlSeconds: Number.isInteger(ttlRaw) && ttlRaw >= 86400 ? ttlRaw : DEFAULT_BUDGET_TTL_SECONDS,
  });
}

function estimateProviderTokenReservation(snapshot, maxOutputTokens) {
  const serialized = JSON.stringify(snapshot === undefined ? null : snapshot);
  const inputBytes = new TextEncoder().encode(serialized).length;
  const conservativeInputTokens = Math.ceil(inputBytes / 3);
  const outputTokens = Number.isInteger(maxOutputTokens) && maxOutputTokens > 0 ? maxOutputTokens : 0;
  return Math.max(1, conservativeInputTokens + outputTokens);
}

function dayBucket(now) {
  return Math.floor(now / 86400000);
}

// Compatibility export only; non-atomic KV admission must never authorize traffic.
async function checkAndReserveGlobalTokenBudget() {
  return Object.freeze({allowed:false,status:503,code:'AI_ATOMIC_QUOTA_REQUIRED'});
}

export {
  TURNSTILE_VERIFY_URL,
  TURNSTILE_ACTION,
  validateSameOriginRequest,
  publicAiEnabled,
  verifyTurnstile,
  createPublicAccessIdentity,
  resolveTokenBudgetConfig,
  estimateProviderTokenReservation,
  checkAndReserveGlobalTokenBudget,
};
