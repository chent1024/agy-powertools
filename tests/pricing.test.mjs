import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createExchangeRateStore, createPricingStore, CURRENCIES, CURRENCY_META, DEFAULT_CNY_RATE, DEFAULT_FX_RATES,
  estimateCacheSavingsUsd, estimateCost, formatCurrency, FX_CURRENCIES, isValidFxRate, parseExchangeRate,
  parseExchangeRates, parseOfficialPricing
} from '../lib/pricing.mjs';
import { nativeSource, startNativeIntegration } from '../lib/native-host.mjs';
import { createSettingsStore } from '../lib/settings.mjs';

test('CURRENCIES, CURRENCY_META, and formatCurrency support all 16 global currencies including zero-decimal formatting', () => {
  assert.deepEqual([...CURRENCIES], ['USD', 'CNY', 'HKD', 'TWD', 'EUR', 'GBP', 'JPY', 'KRW', 'THB', 'SGD', 'CAD', 'AUD', 'BRL', 'TRY', 'VND', 'RUB']);
  assert.equal(FX_CURRENCIES.length, 15);
  assert.equal(DEFAULT_CNY_RATE, 6.7);
  assert.equal(DEFAULT_FX_RATES.CNY, 6.7);
  assert.equal(DEFAULT_FX_RATES.THB, 34.5);
  assert.equal(DEFAULT_FX_RATES.JPY, 150);
  assert.equal(DEFAULT_FX_RATES.KRW, 1380);
  assert.equal(DEFAULT_FX_RATES.VND, 25400);

  // Two-decimal currencies
  assert.equal(formatCurrency(10, 'USD'), '$10.00');
  assert.equal(formatCurrency(0.0008, 'USD'), '$0.0008');
  assert.equal(formatCurrency(0, 'USD'), '$0.00');
  assert.equal(formatCurrency(0.00003, 'USD'), '< $0.0001');
  assert.equal(formatCurrency(-0.00003, 'USD'), '> -$0.0001');
  assert.equal(formatCurrency(0.0001, 'USD'), '$0.0001');
  assert.equal(formatCurrency(0.00003, 'CNY', 7), '¥0.0002');
  assert.equal(formatCurrency(10, 'CNY'), '¥67.00');
  assert.equal(formatCurrency(10, 'CNY', 7.5), '¥75.00');
  assert.equal(formatCurrency(10, 'CNY', { CNY: 7.2 }), '¥72.00');
  assert.equal(formatCurrency(10, 'HKD'), 'HK$78.00');
  assert.equal(formatCurrency(10, 'TWD'), 'NT$325.00');
  assert.equal(formatCurrency(10, 'EUR'), '€9.20');
  assert.equal(formatCurrency(10, 'GBP'), '£7.90');
  assert.equal(formatCurrency(10, 'THB'), '฿345.00');
  assert.equal(formatCurrency(10, 'SGD'), 'S$13.40');
  assert.equal(formatCurrency(10, 'CAD'), 'C$13.80');
  assert.equal(formatCurrency(10, 'AUD'), 'A$15.40');
  assert.equal(formatCurrency(10, 'BRL'), 'R$58.00');
  assert.equal(formatCurrency(10, 'TRY'), '₺345.00');
  assert.equal(formatCurrency(10, 'RUB'), '₽960.00');

  // Zero-decimal currencies (JPY, KRW, VND): no .00 clutter for >= 1, clean small values for < 1
  assert.equal(formatCurrency(0, 'JPY'), '¥0');
  assert.equal(formatCurrency(10, 'JPY'), '¥1,500');
  assert.equal(formatCurrency(0.00267, 'JPY'), '¥0.4');
  assert.equal(formatCurrency(0.0008, 'JPY'), '¥0.12');
  assert.equal(formatCurrency(0.00001, 'JPY'), '< ¥0.01');
  assert.equal(formatCurrency(-0.00001, 'JPY'), '> -¥0.01');
  assert.equal(formatCurrency(10, 'KRW'), '₩13,800');
  assert.equal(formatCurrency(10, 'VND'), '₫254,000');
  assert.equal(formatCurrency(10, 'JPY', { JPY: 155 }), '¥1,550');

  // Invalid inputs & fallback behavior
  assert.equal(formatCurrency(null, 'EUR'), '-');
  assert.equal(formatCurrency(10, 'UNKNOWN'), '$10.00');
  assert.equal(formatCurrency(10, 'EUR', { EUR: -5 }), '€9.20');
  assert.equal(isValidFxRate(0.92, 'EUR'), true);
  assert.equal(isValidFxRate(50, 'EUR'), false);
  assert.equal(CURRENCY_META.JPY.decimals, 0);
  assert.equal(CURRENCY_META.KRW.decimals, 0);
  assert.equal(CURRENCY_META.VND.decimals, 0);
});

test('parseExchangeRate and parseExchangeRates validate primary and secondary FX payloads and reject bogus values', () => {
  assert.equal(DEFAULT_CNY_RATE, 6.7);
  assert.equal(parseExchangeRate({ result: 'success', base_code: 'USD', rates: { USD: 1, CNY: 7.1234, EUR: 0.91, JPY: 152.5, THB: 34.2, VND: 25300 } }), 7.1234);
  assert.equal(parseExchangeRate({ result: 'success', rates: { EUR: 0.91 } }, 'EUR'), 0.91);
  assert.equal(parseExchangeRate({ result: 'success', rates: { JPY: 152.5 } }, 'JPY'), 152.5);
  assert.equal(parseExchangeRate({ result: 'success', rates: { THB: 34.2 } }, 'THB'), 34.2);
  assert.equal(parseExchangeRate({ result: 'success', rates: { VND: 25300 } }, 'VND'), 25300);
  assert.equal(parseExchangeRate({ amount: 1, base: 'USD', date: '2026-11-27', rates: { CNY: 7.05 } }), 7.05);
  assert.equal(parseExchangeRate({ rates: { CNY: 3 } }), 3);
  assert.equal(parseExchangeRate({ rates: { CNY: 15 } }), 15);
  assert.deepEqual(
    parseExchangeRates({ result: 'success', rates: { CNY: 7.18, EUR: 0.91, JPY: 151, THB: 34.1, VND: 999999999, RUB: -5 } }),
    { CNY: 7.18, EUR: 0.91, JPY: 151, THB: 34.1 }
  );
  for (const invalid of [
    null,
    undefined,
    '7.2',
    [],
    {},
    { rates: {} },
    { result: 'error', rates: { CNY: 7.1 } },
    { rates: { CNY: '7.1' } },
    { rates: { CNY: Number.NaN } },
    { rates: { CNY: Number.POSITIVE_INFINITY } },
    { rates: { CNY: 0 } },
    { rates: { CNY: -7.1 } },
    { rates: { CNY: 2.99 } },
    { rates: { CNY: 15.01 } }
  ]) {
    assert.equal(parseExchangeRate(invalid), null);
    assert.equal(parseExchangeRates(invalid), null);
  }
});

test('pricing and FX reuse file reads and invalidate on stamp changes, deletion, and refresh', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-price-read-cache-'));
  const pricingPath = join(dir, 'pricing.json');
  const fxPath = join(dir, 'fx-rate.json');
  const readCounts = new Map([[pricingPath, 0], [fxPath, 0]]);
  const fixedStamps = new Map();
  const read = fs.readFileSync;
  const stat = fs.statSync;
  const readMock = t.mock.method(fs, 'readFileSync', (path, ...options) => {
    if (readCounts.has(path)) readCounts.set(path, readCounts.get(path) + 1);
    return read(path, ...options);
  });
  const statMock = t.mock.method(fs, 'statSync', (path, ...options) => fixedStamps.get(path) ?? stat(path, ...options));
  syncBuiltinESMExports();
  try {
    const markdown = [
      '## Gemini 4 Neon {% id="gemini-neon" %}', '{% tab title="Standard" %}',
      '* Input price', '$9', '---', '* Output price', '$20', '---',
      '* Context caching price', '$0.5', '{% /tab %}'
    ].join('\n');
    const pricing = createPricingStore(dir, { fetcher: async () => ({ ok: true, text: async () => markdown }) });
    const fx = createExchangeRateStore(dir, {
      fetcher: async () => ({ ok: true, json: async () => ({ result: 'success', rates: { CNY: 7.3 } }) })
    });
    assert.equal(pricing.get().status, 'snapshot');
    assert.equal(fx.get().rate, DEFAULT_CNY_RATE);

    const noon = new Date('2026-01-01T12:00:00Z');
    const later = new Date('2026-01-01T12:01:00Z');
    const writePrice = (input, mtime) => {
      writeFileSync(pricingPath, JSON.stringify({ rates: [{ model: 'gemini-neon', input }] }));
      utimesSync(pricingPath, mtime, mtime);
    };
    const writeFx = (json, mtime) => {
      writeFileSync(fxPath, json);
      utimesSync(fxPath, mtime, mtime);
    };
    const neonInput = () => pricing.get().rates.find(r => r.model === 'gemini-neon').input;
    writePrice(5, noon);
    writeFx('{"rate":7.1}', noon);
    for (let i = 0; i < 3; i++) {
      assert.equal(neonInput(), 5);
      assert.equal(fx.get().rate, 7.1);
      assert.equal(fx.getRates().CNY, 7.1);
    }
    assert.deepEqual([...readCounts.values()], [1, 1]);

    writePrice(6, later);
    writeFx('{"rate":7.21}', noon);
    assert.equal(neonInput(), 6);
    assert.equal(fx.get().rate, 7.21);
    assert.deepEqual([...readCounts.values()], [2, 2]);

    rmSync(pricingPath);
    rmSync(fxPath);
    assert.equal(pricing.get().status, 'snapshot');
    assert.equal(fx.get().rate, DEFAULT_CNY_RATE);
    writePrice(7, later);
    writeFx('{"rate":7.22}', noon);
    assert.equal(neonInput(), 7);
    assert.equal(fx.get().rate, 7.22);
    assert.deepEqual([...readCounts.values()], [3, 3]);

    // Internal writes must invalidate even when the filesystem reports the same stamp.
    fixedStamps.set(pricingPath, stat(pricingPath));
    fixedStamps.set(fxPath, stat(fxPath));
    await pricing.refresh();
    assert.equal((await fx.refresh({ force: true })).rate, 7.3);
    assert.equal(neonInput(), 9);
    assert.equal(fx.getRates().CNY, 7.3);
    assert.deepEqual([...readCounts.values()], [4, 4]);
  } finally {
    readMock.mock.restore();
    statMock.mock.restore();
    syncBuiltinESMExports();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createExchangeRateStore fetches primary API, caches for 24h, and deduplicates concurrent refreshes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-fx-primary-'));
  try {
    let calls = [];
    let resolvePrimary;
    const store = createExchangeRateStore(dir, {
      fetcher: async (url) => {
        calls.push(url);
        if (calls.length === 1) {
          await new Promise(r => { resolvePrimary = r; });
          return { ok: true, status: 200, text: async () => JSON.stringify({ result: 'success', rates: { CNY: 7.18, HKD: 7.77, TWD: 32.1, EUR: 0.91, GBP: 0.78, JPY: 152, KRW: 1390, THB: 34.2, SGD: 1.33, CAD: 1.39, AUD: 1.53, BRL: 5.75, TRY: 34.8, VND: 25300, RUB: 95 } }) };
        }
        return { ok: true, status: 200, json: async () => ({ result: 'success', rates: { CNY: 7.21, EUR: 0.93, JPY: 154, THB: 34.6 } }) };
      }
    });

    assert.deepEqual(store.get(), { rate: 6.7, source: 'fallback', updatedAt: null });
    assert.equal(store.getRates().EUR, 0.92);
    assert.equal(store.isStale(), true);

    // Concurrent refreshes deduplicate into one network request
    const p1 = store.refresh();
    const p2 = store.refresh();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(calls.length, 1);
    assert.equal(calls[0], 'https://open.er-api.com/v6/latest/USD');
    resolvePrimary();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.rate, 7.18);
    assert.equal(r2.rate, 7.18);
    assert.equal(r1.source, 'https://open.er-api.com/v6/latest/USD');
    assert.ok(Number.isFinite(r1.updatedAt) && r1.updatedAt > 0);

    // Persisted cleanly in fx-rate.json with rate (CNY), usdToCny, and full 15-currency rates map
    const disk = JSON.parse(readFileSync(join(dir, 'fx-rate.json'), 'utf8'));
    assert.equal(disk.rate, 7.18);
    assert.equal(disk.usdToCny, 7.18);
    assert.equal(disk.rates.CNY, 7.18);
    assert.equal(disk.rates.EUR, 0.91);
    assert.equal(disk.rates.JPY, 152);
    assert.equal(disk.rates.THB, 34.2);
    assert.equal(disk.rates.TWD, 32.1);
    assert.equal(disk.rates.VND, 25300);
    assert.equal(disk.rates.RUB, 95);
    assert.equal(Object.keys(disk.rates).length, 15);
    assert.equal(disk.source, 'https://open.er-api.com/v6/latest/USD');
    assert.equal(disk.updatedAt, r1.updatedAt);

    // Within 24h TTL: zero repeat network calls even on a fresh store instance
    const reloaded = createExchangeRateStore(dir, {
      fetcher: async () => { throw new Error('should not fetch while fresh'); }
    });
    assert.equal(reloaded.isStale(), false);
    assert.equal(reloaded.isStale('THB'), false);
    assert.equal(reloaded.get().rate, 7.18);
    assert.equal(reloaded.get('JPY').rate, 152);
    assert.equal(reloaded.getRates().VND, 25300);
    const cached = await reloaded.refresh();
    assert.equal(cached.rate, 7.18);
    assert.equal(calls.length, 1);

    // Force refresh bypasses TTL and preserves unreturned prior cached rates
    const forced = await store.refresh({ force: true });
    assert.equal(forced.rate, 7.21);
    assert.equal(store.get('EUR').rate, 0.93);
    assert.equal(store.get('TWD').rate, 32.1);
    assert.equal(calls.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createExchangeRateStore falls back to secondary ECB API and retains prior cached or fallback rates for non-ECB currencies', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-fx-secondary-'));
  try {
    // Seed a stale cache with prior live TWD/VND/RUB values to verify Frankfurter preserves them
    const staleTs = Date.now() - 48 * 60 * 60 * 1000;
    writeFileSync(join(dir, 'fx-rate.json'), JSON.stringify({
      rate: 7.01,
      rates: { CNY: 7.01, TWD: 31.8, VND: 25100, RUB: 91.5 },
      source: 'https://open.er-api.com/v6/latest/USD',
      updatedAt: staleTs
    }), 'utf8');
    const requested = [];
    const store = createExchangeRateStore(dir, {
      fetcher: async (url) => {
        requested.push(url);
        if (url.includes('open.er-api.com')) throw new Error('network down');
        return { ok: true, status: 200, text: async () => JSON.stringify({ amount: 1, base: 'USD', rates: { CNY: 7.09, HKD: 7.79, EUR: 0.90, GBP: 0.77, JPY: 151, KRW: 1375, THB: 34.1, SGD: 1.32, CAD: 1.37, AUD: 1.52, BRL: 5.7, TRY: 34.4 } }) };
      }
    });
    const res = await store.refresh();
    const expectedSecondary = 'https://api.frankfurter.app/latest?from=USD&to=CNY,HKD,EUR,GBP,JPY,KRW,THB,SGD,CAD,AUD,BRL,TRY';
    assert.deepEqual(requested, [
      'https://open.er-api.com/v6/latest/USD',
      expectedSecondary
    ]);
    assert.equal(res.rate, 7.09);
    assert.equal(res.source, expectedSecondary);
    assert.equal(store.get().rate, 7.09);
    assert.equal(store.get('EUR').rate, 0.90);
    assert.equal(store.get('THB').rate, 34.1);
    // Non-ECB currencies preserved from prior cache
    assert.equal(store.get('TWD').rate, 31.8);
    assert.equal(store.get('VND').rate, 25100);
    assert.equal(store.get('RUB').rate, 91.5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createExchangeRateStore gracefully reads legacy rate-only fx-rate.json and falls back silently on corruption', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-fx-fallback-'));
  try {
    // 1. Both endpoints fail or return bogus rates -> silent fallback without throwing
    const offlineStore = createExchangeRateStore(dir, {
      fetcher: async (url) => {
        if (url.includes('open.er-api.com')) return { ok: true, status: 200, text: async () => JSON.stringify({ rates: { CNY: 999 } }) };
        return { ok: false, status: 503, text: async () => 'unavailable' };
      }
    });
    const offlineRes = await offlineStore.refresh();
    assert.deepEqual(offlineRes, { rate: 6.7, source: 'fallback', updatedAt: null });

    // 2. Corrupted cache file (invalid JSON, then invalid range) -> silent fallback
    writeFileSync(join(dir, 'fx-rate.json'), '{broken json', 'utf8');
    assert.deepEqual(offlineStore.get(), { rate: 6.7, source: 'fallback', updatedAt: null });
    assert.deepEqual(await offlineStore.refresh(), { rate: 6.7, source: 'fallback', updatedAt: null });

    writeFileSync(join(dir, 'fx-rate.json'), JSON.stringify({ usdToCny: 0.5, updatedAt: Date.now(), source: 'bad' }), 'utf8');
    assert.deepEqual(offlineStore.get(), { rate: 6.7, source: 'fallback', updatedAt: null });

    // 3. Legacy { rate } file loads CNY cleanly, fills other 14 with fallbacks, and marks non-CNY stale
    const freshTs = Date.now() - 1000;
    writeFileSync(join(dir, 'fx-rate.json'), JSON.stringify({ rate: 7.14, updatedAt: freshTs, source: 'legacy-rate' }), 'utf8');
    assert.equal(offlineStore.get('CNY').rate, 7.14);
    assert.equal(offlineStore.isStale('CNY'), false);
    assert.equal(offlineStore.get('EUR').rate, 0.92);
    assert.equal(offlineStore.isStale('EUR'), true);
    assert.equal(offlineStore.getRates().CNY, 7.14);
    assert.equal(offlineStore.getRates().THB, 34.5);

    // 4. Stale valid legacy usdToCny cache is preserved silently when a subsequent refresh goes offline
    const staleTs = Date.now() - 48 * 60 * 60 * 1000;
    writeFileSync(join(dir, 'fx-rate.json'), JSON.stringify({ usdToCny: 7.12, updatedAt: staleTs, source: 'https://open.er-api.com/v6/latest/USD' }), 'utf8');
    const kept = await offlineStore.refresh();
    assert.equal(kept.rate, 7.12);
    assert.equal(kept.updatedAt, staleTs);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('nativeSource injects __agyFxRate and startNativeIntegration refreshes and broadcasts live FX silently on CNY', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-fx-host-'));
  const dataDir = join(dir, 'data');
  mkdirSync(dataDir, { recursive: true });
  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '12355\n/devtools/browser/test\n');
  const originalFetch = globalThis.fetch;
  const target = { id: 'fx-win', type: 'page', title: 'Local - Antigravity', url: 'https://127.0.0.1:5055/c/conv-fx', webSocketDebuggerUrl: 'ws://127.0.0.1:12355/devtools/page/fx-win' };
  globalThis.fetch = async () => ({ ok: true, json: async () => [target] });

  let capturedClient = null;
  const evaluatedExprs = [];
  let fxFetchCount = 0;
  let stop;
  try {
    // Default nativeSource without cache injects 6.7, __agyFxRates, and __agyCurrencyMeta
    const bootDefault = nativeSource('https://127.0.0.1:5055', [], { dataDir });
    assert.ok(bootDefault.includes('globalThis.__agyFxRate=6.7;'));
    assert.ok(bootDefault.includes('globalThis.__agyFxRates='));
    assert.ok(bootDefault.includes('globalThis.__agyCurrencyMeta='));

    const settingsStore = createSettingsStore(dataDir);
    settingsStore.set({ enabled: true, currency: 'USD' });

    const fxStore = createExchangeRateStore(dataDir, {
      fetcher: async () => {
        fxFetchCount++;
        return { ok: true, status: 200, text: async () => JSON.stringify({ result: 'success', rates: { CNY: 7.15, EUR: 0.91, JPY: 153, THB: 34.2 } }) };
      }
    });

    stop = startNativeIntegration({
      portFile,
      dataDir,
      home: dir,
      fxStore,
      wsl: false,
      onStatus() {},
      parseSessionData: () => ({ conversationId: 'conv-fx', requests: [], turns: [], errors: [] }),
      discover: async () => ['sampleNativeName'],
      connect: async () => {
        const listeners = new Set();
        const replies = [];
        const chunks = new Map();
        const client = {
          listeners,
          replies,
          onEvent(fn) { listeners.add(fn); },
          emit(event) { return Promise.all([...listeners].map(fn => fn(event))); },
          socket: { addEventListener() {}, close() {} },
          async send(method, params = {}) {
            if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'main-frame' } } };
            if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script-fx' };
            if (method === 'Runtime.evaluate') {
              const expr = String(params.expression || '');
              evaluatedExprs.push(expr);
              if (expr.includes('navigator.userAgent')) return { result: { value: { ua: 'Antigravity/2.35.2', isHub: true, sshKind: '', sshHost: '', title: target.title } } };
              if (expr.includes('globalThis.__agyPowertoolsReceiveChunk')) {
                const match = expr.match(/globalThis\.__agyPowertoolsReceiveChunk\?\.\((\d+),(-?\d+),(\d+),([\s\S]+)\)$/);
                if (match) {
                  const id = Number(match[1]);
                  const idx = Number(match[2]);
                  const total = Number(match[3]);
                  if (idx < 0 || total <= 0) {
                    chunks.delete(id);
                  } else {
                    const part = JSON.parse(match[4]);
                    const buf = chunks.get(id) || Array(total).fill('');
                    buf[idx] = part;
                    chunks.set(id, buf);
                    if (idx === total - 1) {
                      replies.push({ id, payload: JSON.parse(buf.join('')) });
                      chunks.delete(id);
                    }
                  }
                }
                return { result: { value: 'ok' } };
              }
              if (expr.includes('globalThis.__agyPowertoolsReceive')) {
                const match = expr.match(/globalThis\.__agyPowertoolsReceive\?\.\((\d+),([\s\S]+)\)$/);
                if (match) replies.push({ id: Number(match[1]), payload: JSON.parse(match[2]) });
                return { result: { value: true } };
              }
              return { result: { value: false } };
            }
            return {};
          }
        };
        capturedClient = client;
        return client;
      }
    });

    await stop.ready;
    assert.equal(fxFetchCount, 0, 'USD boot must not fetch FX rate');
    await capturedClient.emit({ method: 'Runtime.executionContextCreated', params: { context: { id: 20, origin: 'https://127.0.0.1:5055', auxData: { isDefault: true, frameId: 'main-frame' } } } });
    const rpc = async (id, body) => {
      await capturedClient.emit({
        method: 'Runtime.bindingCalled',
        params: { name: '__agyPowertoolsHost', executionContextId: 20, payload: JSON.stringify({ id, ...body }) }
      });
      return capturedClient.replies.find(r => r.id === id)?.payload;
    };

    // Switch currency to a non-USD currency (JPY) -> triggers non-blocking background fetch + live broadcast with full rates map
    const setReply = await rpc(1, { method: 'settings.set', settings: { currency: 'JPY' } });
    assert.equal(setReply.currency, 'JPY');
    await new Promise(r => setTimeout(r, 30));
    assert.equal(fxFetchCount, 1);
    assert.ok(evaluatedExprs.some(expr => expr.includes('globalThis.__agyPowertoolsSetFxRate?.(7.15,')));

    // Subsequent state and dashboard replies carry live fxRate + fxRates and nativeSource embeds cached rates
    const stateReply = await rpc(2, { method: 'state', conversationId: 'conv-fx' });
    assert.equal(stateReply.fxRate, 7.15);
    assert.equal(stateReply.fxRates.JPY, 153);
    assert.equal(stateReply.fxRates.THB, 34.2);
    const dashReply = await rpc(3, { method: 'dashboard', force: false });
    assert.equal(dashReply.fxRate, 7.15);
    assert.equal(dashReply.fxRates.EUR, 0.91);
    assert.equal(fxFetchCount, 1, 'Fresh cache must not trigger repeat fetches');
    const bootCached = nativeSource('https://127.0.0.1:5055', [], { dataDir });
    assert.ok(bootCached.includes('globalThis.__agyFxRate=7.15;'));
    assert.ok(bootCached.includes('"JPY":153'));
  } finally {
    await stop?.();
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('estimateCost prefers longest model prefix, guards non-finite tokens, and parseOfficialPricing ignores invalid future dates', () => {
  const rates = [
    { model: 'gemini-2.5-flash', input: 0.3, cache: 0.03, output: 2.5 },
    { model: 'gemini-2.5-flash-lite', input: 0.1, cache: 0.01, output: 0.4 }
  ];
  const liteCost = estimateCost(
    { model: 'gemini-2.5-flash-lite-preview-06-17', inputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 1_000_000 },
    rates
  );
  assert.ok(Math.abs(liteCost - 0.5) < 1e-10, `expected flash-lite rate (0.5), got ${liteCost}`);

  const safeCost = estimateCost(
    { model: 'gemini-2.5-flash', inputTokens: Number.NaN, cacheReadTokens: undefined, outputTokens: 1_000_000 },
    rates
  );
  assert.equal(safeCost, 2.5);

  const md = [
    '## Gemini Test',
    'id="gemini-2.5-flash"',
    'tab title="Standard"',
    '* Input price\n$0.30 / $0.50 starting Notamonth 99, 2026\n---',
    '* Output price\n$2.50 / $3.00\n---',
    '* Context caching price\n$0.03 / $0.05\n---',
    '{% /tab %}'
  ].join('\n');
  assert.doesNotThrow(() => parseOfficialPricing(md));
});

test('Issue #264: estimateCacheSavingsUsd computes cache savings respecting pricingMode, request date, unpriced models, and non-negative deltas', () => {
  const rates = [
    { model: 'gemini-carbon', input: 2, cache: 0.1, output: 10, until: '2026-12-01', next: { input: 4, cache: 0.2, output: 20 } },
    { model: 'gemini-neon', input: 3, cache: 0.15, output: 15 },
    { model: 'flat-cache-model', input: 1, cache: 1.5, output: 5 }
  ];
  const promoTs = Date.UTC(2026, 10, 20, 12, 0, 0);
  const postUntilTs = Date.UTC(2026, 11, 2, 12, 0, 0);
  const requests = [
    { model: 'Gemini 4 Carbon (High)', cacheReadTokens: 1_000_000, timestampMs: promoTs },
    { model: 'Gemini 4 Neon (High)', cacheReadTokens: 500_000, timestampMs: promoTs },
    { model: 'Unknown Model', cacheReadTokens: 2_000_000, timestampMs: promoTs },
    { model: 'flat-cache-model', cacheReadTokens: 1_000_000, timestampMs: promoTs },
    { model: 'Gemini 4 Neon (High)', cacheReadTokens: 0, timestampMs: promoTs },
    { model: 'Gemini 4 Neon (High)', cacheReadTokens: Number.NaN, timestampMs: promoTs }
  ];
  // Promo mode before until: Carbon (2 - 0.1) * 1 + Neon (3 - 0.15) * 0.5 = 1.9 + 1.425 = 3.325
  const promoSavings = estimateCacheSavingsUsd(requests, rates, { pricingMode: 'promo' });
  assert.ok(Math.abs(promoSavings - 3.325) < 1e-10, `expected 3.325, got ${promoSavings}`);

  // Standard mode: Carbon (4 - 0.2) * 1 + Neon (3 - 0.15) * 0.5 = 3.8 + 1.425 = 5.225
  const stdSavings = estimateCacheSavingsUsd(requests, rates, { pricingMode: 'standard' });
  assert.ok(Math.abs(stdSavings - 5.225) < 1e-10, `expected 5.225, got ${stdSavings}`);

  // Promo mode on post-until request date uses scheduled next rate (4 - 0.2 = 3.8)
  const postSavings = estimateCacheSavingsUsd(
    [{ model: 'Gemini 4 Carbon (High)', cacheReadTokens: 1_000_000, timestampMs: postUntilTs }],
    rates,
    { pricingMode: 'promo' }
  );
  assert.ok(Math.abs(postSavings - 3.8) < 1e-10, `expected 3.8, got ${postSavings}`);

  // Empty / unpriced / zero-cache requests return 0
  assert.equal(estimateCacheSavingsUsd([], rates), 0);
  assert.equal(estimateCacheSavingsUsd([{ model: 'Unknown', cacheReadTokens: 500_000 }], rates), 0);
  assert.equal(estimateCacheSavingsUsd([{ model: 'Gemini 4 Neon', cacheReadTokens: 0 }], rates), 0);
});

test('estimateCost falls back bidirectionally between gemini-<name> and gemini-4-<name> while preferring direct matches', () => {
  const rates = [
    { model: 'gemini-neon', input: 3, cache: 0.15, output: 15 },
    { model: 'gemini-carbon', input: 4, cache: 0.2, output: 20 },
    { model: 'gemini-hydrogen', input: 1.5, cache: 0.075, output: 7.5 },
    { model: 'gemini-helium', input: 1.5, cache: 0.075, output: 7.5 }
  ];
  const oneMInput = model => ({ model, inputTokens: 1_000_000, cacheReadTokens: 0, outputTokens: 0 });
  assert.equal(estimateCost(oneMInput('Gemini Neon (XHigh)'), rates), 3);
  assert.equal(estimateCost(oneMInput('Gemini Carbon (High)'), rates), 4);
  assert.equal(estimateCost(oneMInput('Gemini Hydrogen (High)'), rates), 1.5);
  assert.equal(estimateCost(oneMInput('Gemini Helium (XHigh)'), rates), 1.5);
  assert.equal(estimateCost(oneMInput('Gemini 4 Helium (XHigh)'), rates), 1.5);
  assert.equal(estimateCost(oneMInput('Orchestrator (Helium)'), rates), 1.5);
  assert.equal(estimateCost(oneMInput('Gemini Krypton (XHigh)'), rates), null);

  // Direct non-4 rate must take precedence over gemini-4-* when both exist.
  const withDirectNeon = [{ model: 'gemini-neon', input: 2, cache: 0.1, output: 10 }, ...rates];
  assert.equal(estimateCost(oneMInput('Gemini Neon (XHigh)'), withDirectNeon), 2);

  // Built-in baseline snapshot must price Gemini Helium out of the box (Issue #763) and non-4 Carbon/Neon/Hydrogen.
  const dir = mkdtempSync(join(tmpdir(), 'agy-helium-baseline-'));
  try {
    const snapRates = createPricingStore(dir).get().rates;
    assert.equal(estimateCost(oneMInput('Gemini Helium (XHigh)'), snapRates), 1.5);
    assert.equal(estimateCost(oneMInput('Gemini 4 Helium (XHigh)'), snapRates), 1.5);
    assert.equal(estimateCost(oneMInput('Gemini Carbon (High)'), snapRates, { pricingMode: 'standard' }), 4);
    assert.equal(estimateCost(oneMInput('Gemini Neon (XHigh)'), snapRates), 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseOfficialPricing parses current AI Studio {#id} HTML table markdown and skips storage, multi-tier, and modality rows', () => {
  const md = [
    '## Gemini Carbon {#gemini-carbon}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Not available</th><th>$4.00</th></tr>',
    '<tr><td>Output price (including thinking tokens)</td><td>Not available</td><td>$20.00</td></tr>',
    '<tr><td>Context caching price</td><td>Not available</td><td>$0.20 Implicit caching only.</td></tr>',
    '</tbody></table>',
    'Batch',
    '<table><tbody><tr><td>Input price</td><td>Not available</td><td>$2.00</td></tr></tbody></table>',
    '',
    '## Gemini Helium {#gemini-helium}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Free</th><th>$1.50</th></tr>',
    '<tr><td>Output price</td><td>Free</td><td>$7.50</td></tr>',
    '<tr><td>Context caching price</td><td>Free</td><td>$0.075 Implicit caching only.</td></tr>',
    '</tbody></table>',
    '',
    '## Gemini 3.8 Flash {#gemini-3.8-flash}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Free</th><th>$0.75 through December 31, 2026. $1.50 starting January 1, 2027.</th></tr>',
    '<tr><td>Output price</td><td>Free</td><td>$3.75 through December 31, 2026. $7.50 starting January 1, 2027.</td></tr>',
    '<tr><td>Context caching price</td><td>Free</td><td>$0.075 through December 31, 2026. $0.15 starting January 1, 2027. $0.50 / 1,000,000 tokens per hour (storage price) through December 31, 2026. $1.00 / 1,000,000 tokens per hour (storage price) starting January 1, 2027.</td></tr>',
    '</tbody></table>',
    '',
    '## Gemini 3.5 Flash-Lite {#gemini-3.5-flash-lite}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Free</th><th>$0.30 (text / image / video / audio)</th></tr>',
    '<tr><td>Output price</td><td>Free</td><td>$2.50</td></tr>',
    '<tr><td>Context caching price</td><td>Not available</td><td>$0.03 $1.00 / 1,000,000 tokens per hour (storage price)</td></tr>',
    '</tbody></table>',
    '',
    '## Gemini 3.1 Pro Preview {#gemini-3.1-pro-preview}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Not available</th><th>$2.00, prompts <= 200k tokens $4.00, prompts > 200k tokens</th></tr>',
    '<tr><td>Output price</td><td>Not available</td><td>$12.00, prompts <= 200k tokens $18.00, prompts > 200k</td></tr>',
    '<tr><td>Context caching price</td><td>Not available</td><td>$0.20, prompts <= 200k tokens $0.40, prompts > 200k $4.50 / 1,000,000 tokens per hour (storage price)</td></tr>',
    '</tbody></table>',
    '',
    '## Gemini 3 Flash Preview {#gemini-3-flash-preview}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Free</th><th>$0.50 (text / image / video) $1.00 (audio)</th></tr>',
    '<tr><td>Output price</td><td>Free</td><td>$3.00</td></tr>',
    '<tr><td>Context caching price</td><td>Free</td><td>$0.05 (text / image / video) $0.10 (audio)</td></tr>',
    '</tbody></table>',
    '',
    '## Gemini Nano Banana 3 {#gemini-nano-banana-3}',
    'Standard',
    '<table><tbody>',
    '<tr><th>Input price</th><th>Not available</th><th>$1.50</th></tr>',
    '<tr><td>Output price</td><td>Not available</td><td>$7.50</td></tr>',
    '<tr><td>Context caching price</td><td>Not available</td><td>$0.15</td></tr>',
    '</tbody></table>'
  ].join('\n');

  const rates = parseOfficialPricing(md, '2026-12-19');
  assert.deepEqual(rates.map(r => r.model), ['gemini-carbon', 'gemini-helium', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']);
  assert.deepEqual({ input: rates[0].input, output: rates[0].output, cache: rates[0].cache }, { input: 4, output: 20, cache: 0.2 });
  assert.deepEqual({ input: rates[1].input, output: rates[1].output, cache: rates[1].cache }, { input: 1.5, output: 7.5, cache: 0.075 });
  assert.equal(rates[2].until, '2027-01-01');
  assert.deepEqual(rates[2].next, { input: 1.5, output: 7.5, cache: 0.15 });
  assert.deepEqual({ input: rates[3].input, output: rates[3].output, cache: rates[3].cache }, { input: 0.3, output: 2.5, cache: 0.03 });
});
