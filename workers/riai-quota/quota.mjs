const positive = value => Number.isSafeInteger(value) && value > 0;
const deny = code => ({ allowed: false, code });
function validReservation(value, id) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || value.id !== id || !Number.isSafeInteger(value.day) || value.day < 0
    || typeof value.subjectHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.subjectHash)
    || !positive(value.tokens) || !['RESERVED', 'SETTLED'].includes(value.state)) return false;
  if (value.state === 'SETTLED' && (!Number.isSafeInteger(value.actualTokens) || value.actualTokens < 0)) return false;
  if (value.state === 'RESERVED' && value.actualTokens !== undefined) return false;
  const monetary = value.reservedUsdMicros !== undefined || value.priceModel !== undefined;
  return !monetary || (positive(value.reservedUsdMicros) && typeof value.priceModel === 'string' && !!value.priceModel.trim() && value.priceModel.length <= 200);
}
async function count(tx, key) {
  const value = await tx.get(key);
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('CORRUPT_QUOTA_STATE');
  return value;
}

// Requires a real, shared, persistent transaction store. No process-local lock.
export async function reserveQuota(storage, input) {
  const { id, subjectHash, now, tokens, limits, money } = input || {};
  if (!storage || typeof storage.transaction !== 'function') return deny('ATOMIC_STORE_REQUIRED');
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(id) || typeof subjectHash !== 'string' || !/^[a-f0-9]{64}$/.test(subjectHash) || !Number.isSafeInteger(now) || now < 0 || !positive(tokens)
    || !limits || !['minute', 'subjectDay', 'globalDay', 'tokensDay'].every(key => positive(limits[key]))) return deny('INVALID_QUOTA_INPUT');
  if (money !== undefined && (!money || !positive(money.reservedUsdMicros) || !positive(money.limitUsdMicros)
    || typeof money.model !== 'string' || !money.model.trim() || money.model.length>200)) return deny('INVALID_MONETARY_INPUT');
  const day = Math.floor(now / 86400000);
  const minute = Math.floor(now / 60000);
  try {
    return await storage.transaction(async tx => {
      const reservationKey = `reservation:${id}`;
      const existing = await tx.get(reservationKey);
      if (existing !== undefined) {
        if (!validReservation(existing, id)) return deny('CORRUPT_RESERVATION_STATE');
        if (existing.subjectHash !== subjectHash || existing.tokens !== tokens || existing.day !== day
          || existing.reservedUsdMicros !== money?.reservedUsdMicros || existing.priceModel !== money?.model) return deny('RESERVATION_CONFLICT');
        return { allowed: true, replayed: true, id, reservedTokens: tokens, reservedUsdMicros:existing.reservedUsdMicros };
      }
      const keys = [`minute:${minute}:${subjectHash}`, `subject:${day}:${subjectHash}`, `global:${day}`, `tokens:${day}`];
      if (money) keys.push(`usd-micros:${day}`);
      const rawValues = await Promise.all(keys.map(key => count(tx, key)));
      const blocked = await tx.get(`blocked:${day}`);
      if (blocked !== undefined && blocked !== true && blocked !== false) return deny('CORRUPT_QUOTA_STATE');
      if (blocked === true) return deny('QUOTA_RECONCILIATION_REQUIRED');
      // A fresh day has no counters. Once any counter exists, the global
      // request and token counters must coexist; zero settled tokens is valid.
      // Money is never refunded, so a paid day must retain its money counter.
      // An old unmetered day cannot silently migrate into a paid budget.
      const [minuteCount, subjectCount, globalCount, tokenCount, moneyCount] = rawValues;
      const activeDay = rawValues.some(value => value !== undefined);
      const inconsistent = activeDay && (
        !positive(globalCount) || tokenCount === undefined
        || (minuteCount !== undefined && (!positive(minuteCount) || !positive(subjectCount) || minuteCount > subjectCount))
        || (subjectCount !== undefined && (!positive(subjectCount) || subjectCount > globalCount))
        || (money && !positive(moneyCount))
      );
      if (inconsistent) {
        await tx.put(`blocked:${day}`, true);
        return deny('QUOTA_RECONCILIATION_REQUIRED');
      }
      const values = rawValues.map(value => value ?? 0);
      const ceilings = [limits.minute, limits.subjectDay, limits.globalDay, limits.tokensDay];
      const increments = [1, 1, 1, tokens];
      if (money) { ceilings.push(money.limitUsdMicros); increments.push(money.reservedUsdMicros); }
      for (let i = 0; i < keys.length; i++) {
        if (values[i] > ceilings[i] - increments[i]) return deny(['MINUTE_LIMIT', 'SUBJECT_DAY_LIMIT', 'GLOBAL_DAY_LIMIT', 'TOKEN_DAY_LIMIT','MONETARY_DAY_LIMIT'][i]);
      }
      for (let i = 0; i < keys.length; i++) await tx.put(keys[i], values[i] + increments[i]);
      await tx.put(reservationKey, { id, day, subjectHash, tokens, state: 'RESERVED',
        ...(money ? {reservedUsdMicros:money.reservedUsdMicros,priceModel:money.model} : {}) });
      return { allowed: true, replayed: false, id, reservedTokens: tokens, reservedUsdMicros:money?.reservedUsdMicros, remainingTokens: limits.tokensDay - values[3] - tokens };
    });
  } catch (_) { return deny('QUOTA_STORAGE_FAILED'); }
}

// Missing/uncertain usage must not be refunded. Settle only server-verified usage.
export async function settleQuota(storage, { id, actualTokens } = {}) {
  if (!storage || typeof storage.transaction !== 'function') return { settled: false, code: 'ATOMIC_STORE_REQUIRED' };
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(id) || !Number.isSafeInteger(actualTokens) || actualTokens < 0) return { settled: false, code: 'INVALID_USAGE' };
  try {
    return await storage.transaction(async tx => {
      const key = `reservation:${id}`;
      const reservation = await tx.get(key);
      if (reservation === undefined) return { settled: false, code: 'RESERVATION_NOT_FOUND' };
      if (!validReservation(reservation, id)) return { settled: false, code: 'CORRUPT_RESERVATION_STATE' };
      if (reservation.state === 'SETTLED') return reservation.actualTokens === actualTokens
        ? { settled: true, replayed: true, overage: actualTokens > reservation.tokens }
        : { settled: false, code: 'SETTLEMENT_CONFLICT' };
      const tokensKey = `tokens:${reservation.day}`;
      const rawCounter = await tx.get(tokensKey);
      const overage = actualTokens > reservation.tokens;
      // A reservation proves that the aggregate must include its tokens.
      // Missing, malformed or undercounted state cannot safely be reconciled.
      // Any corrupt aggregate requires reconciliation, regardless of usage.
      // Preserve evidence; never reconstruct it from one reservation.
      if (!Number.isSafeInteger(rawCounter) || rawCounter < reservation.tokens) {
        await tx.put(`blocked:${reservation.day}`, true);
        return { settled: false, code: 'QUOTA_RECONCILIATION_REQUIRED' };
      }
      const current = rawCounter;
      // An unrepresentable verified overage must also latch the daily block.
      const adjusted = current - reservation.tokens + actualTokens;
      if (!Number.isSafeInteger(adjusted)) {
        if (overage) {
          await tx.put(`blocked:${reservation.day}`, true);
          return { settled: false, code: 'QUOTA_RECONCILIATION_REQUIRED' };
        }
        throw new Error('CORRUPT_QUOTA_STATE');
      }
      if (adjusted < 0) throw new Error('CORRUPT_QUOTA_STATE');
      await tx.put(tokensKey, adjusted);
      // Retain the monetary ceiling even after token settlement: token usage is
      // not an independently reconciled bill. Timeouts and uncertain outcomes
      // also retain it. No refund or currency conversion is inferred here.
      if (overage) await tx.put(`blocked:${reservation.day}`, true);
      await tx.put(key, { ...reservation, state: 'SETTLED', actualTokens });
      return { settled: true, replayed: false, overage };
    });
  } catch (_) { return { settled: false, code: 'QUOTA_STORAGE_FAILED' }; }
}
