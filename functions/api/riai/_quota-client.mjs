import { readBoundedText } from './_bounded-body.mjs';
const ACTOR = 'riai-global-quota-v1';
const codes = { MINUTE_LIMIT:'AI_RATE_LIMIT_EXCEEDED_PER_MINUTE', SUBJECT_DAY_LIMIT:'AI_RATE_LIMIT_EXCEEDED_PER_DAY', GLOBAL_DAY_LIMIT:'AI_SPEND_BUDGET_EXHAUSTED', TOKEN_DAY_LIMIT:'AI_TOKEN_BUDGET_EXCEEDED', MONETARY_DAY_LIMIT:'AI_MONETARY_BUDGET_EXCEEDED' };
async function call(binding, route, body) {
  if (!binding || typeof binding.idFromName !== 'function' || typeof binding.get !== 'function') throw new Error('binding unavailable');
  const controller = new AbortController();
  let timer;
  const cancelBody = response => {
    // Cancellation is best-effort; a non-cooperative adapter must not extend
    // the deadline or turn an uncertain quota transaction into a success.
    try { void response?.body?.cancel().catch(() => {}); } catch (_) {}
  };
  const deadline = new Promise((_,reject)=>{
    timer=setTimeout(()=>{controller.abort();reject(new Error('quota timeout'));},3000);
  });
  try {
    const pending = Promise.resolve().then(()=>binding.get(binding.idFromName(ACTOR)).fetch(`https://quota${route}`, {
      method:'POST', body:JSON.stringify(body), headers:{'content-type':'application/json'}, signal:controller.signal
    })).then(response=>{
      if (controller.signal.aborted) {
        cancelBody(response);
        throw new Error('quota timeout');
      }
      return response;
    });
    const response = await Promise.race([pending,deadline]);
    if (!response?.ok) {
      cancelBody(response);
      throw new Error('quota rejected request');
    }
    const text = await Promise.race([readBoundedText(response, {maxBytes:4096,timeoutMs:3000,signal:controller.signal}),deadline]);
    if (controller.signal.aborted) throw new Error('quota timeout');
    return JSON.parse(text);
    // An aborted call may have committed at the actor. Do not retry or refund
    // an uncertain reservation or settlement here.
  } finally { clearTimeout(timer); }
}
export async function reserveGatewayQuota(binding, input) {
  try {
    const result = await call(binding, '/reserve', input);
    if (result && typeof result === 'object' && !Array.isArray(result) && !Object.hasOwn(result,'code') && result.allowed === true && result.replayed === false && result.id === input.id && result.reservedTokens === input.tokens
      && (!input.money || result.reservedUsdMicros === input.money.reservedUsdMicros)) return {...result,status:200};
    // A repeated reservation is never permission to dispatch again.
    if ((result?.allowed === true && !Object.hasOwn(result,'code') && result.replayed === true && result.id === input.id)
      || (result?.allowed === false && result.code === 'RESERVATION_CONFLICT'))
      return {allowed:false,status:409,code:'AI_REQUEST_ALREADY_RESERVED'};
    const code = result?.allowed === false && typeof result.code === 'string' && Object.hasOwn(codes, result.code)
      ? codes[result.code] : null;
    return {allowed:false,status:code?429:503,code:code||'AI_ATOMIC_QUOTA_REJECTED'};
  } catch (_) { return {allowed:false,status:503,code:'AI_ATOMIC_QUOTA_UNAVAILABLE'}; }
}
export async function settleGatewayQuota(binding, input) {
  try {
    const result = await call(binding, '/settle', input);
    return result && typeof result === 'object' && !Array.isArray(result) && !Object.hasOwn(result,'code') && result.settled === true && result.overage === false ? {ok:true} : {ok:false,code:'AI_QUOTA_SETTLEMENT_REJECTED'};
  } catch (_) { return {ok:false,code:'AI_ATOMIC_QUOTA_UNAVAILABLE'}; }
}
export function verifiedUsage(payload, protocol) {
  // Do not interpret an unknown provider protocol as Chat Completions:
  // usage shape is not proof of an authorized model/billing contract.
  if (protocol!=='CHAT_COMPLETIONS' && protocol!=='OPENAI_RESPONSES') return null;
  const usage=payload?.usage;
  const input=protocol==='OPENAI_RESPONSES'?usage?.input_tokens:usage?.prompt_tokens;
  const output=protocol==='OPENAI_RESPONSES'?usage?.output_tokens:usage?.completion_tokens;
  const total=usage?.total_tokens;
  if (![input,output,total].every(n=>Number.isSafeInteger(n)&&n>=0) || !Number.isSafeInteger(input+output) || input+output!==total) return null;
  return total;
}
