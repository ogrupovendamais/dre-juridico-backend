import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const apiClientMod = require('../../web/modules/api-client.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

// 1. isGuardedFinancialRequest
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/entries'), true);
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/bills'), true);
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/bills/42/settle'), true);
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/bank/match'), true);
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/finance/close'), true);
assert.equal(apiClientMod.isGuardedFinancialRequest('GET', '/entries'), false);
assert.equal(apiClientMod.isGuardedFinancialRequest('POST', '/contracts'), false);

// 2. Idempotency key lifecycle: 500 preserves key, 200 clears key
const storage = createMemoryStorage();
storage.setItem('other_key', 'keep_me');
let nextStatus = 500;
let lastHeaders = null;
let unauthorizedCalls = 0;

const client = apiClientMod.createApiClient({
  getToken: () => 'tok_abc',
  getApiBase: () => 'https://example.test',
  onUnauthorized: () => { unauthorizedCalls += 1; },
  sha256hex28: async () => 'deadbeef01',
  storageImpl: storage,
  cryptoImpl: { subtle: {}, randomUUID: () => '11111111-2222-3333-4444-555555555555' },
  fetchImpl: async (_url, opts) => {
    lastHeaders = opts.headers;
    if (nextStatus === 500) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (nextStatus === 401) {
      return { ok: false, status: 401, json: async () => ({ detail: 'Token expirado' }) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: 99 }) };
  }
});

await assert.rejects(
  () => client.api('/entries', { method: 'POST', body: '{"valor":100}' }),
  /Servidor temporariamente indisponível/
);
const idemKey = lastHeaders['Idempotency-Key'];
assert.equal(idemKey, 'pwa_11111111222233334444555555555555');
assert.equal(storage.getItem('dre_idem_v28_deadbeef01'), idemKey);

// Retry succeeds -> key is cleared, same Idempotency-Key reused
nextStatus = 200;
const okRes = await client.api('/entries', { method: 'POST', body: '{"valor":100}' });
assert.deepEqual(okRes, { id: 99 });
assert.equal(lastHeaders['Idempotency-Key'], idemKey);
assert.equal(lastHeaders.Authorization, 'Bearer tok_abc');
assert.equal(storage.getItem('dre_idem_v28_deadbeef01'), null);

// 3. 401 calls onUnauthorized except for /login
nextStatus = 401;
await assert.rejects(() => client.api('/login', { method: 'POST', body: '{}' }), /Token expirado/);
assert.equal(unauthorizedCalls, 0);

await assert.rejects(() => client.api('/entries'), /Token expirado/);
assert.equal(unauthorizedCalls, 1);

// 4. clearPendingFinancial28 removes only dre_idem_v28_* keys
storage.setItem('dre_idem_v28_abc', 'k1');
client.clearPendingFinancial28();
assert.equal(storage.getItem('dre_idem_v28_abc'), null);
assert.equal(storage.getItem('other_key'), 'keep_me');

console.log('OK: api-client unit tests passed (4 suites)');
