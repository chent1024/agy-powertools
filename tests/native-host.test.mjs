import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { renameSync, appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createNativeDeclarationCache } from '../lib/native-cache.mjs';
import { CDP_REPLY_CHUNK_CHARS, NATIVE_BUNDLE_CHUNK_CHARS, STATE_RECENT_SPEED_LIMIT, compactStateForRenderer, connectCdp, detectLeakedEnvProxyConfig, fetchBundleFromPage, nativeSource, pricedSession, sanitizePollError, sendHostReply, startNativeIntegration } from '../lib/native-host.mjs';

import { DEFAULT_SETTINGS, exportSettingsPayload } from '../lib/settings.mjs';

const origin = 'https://127.0.0.1:54999';
const fileMethods = ['open', 'openWithList', 'openWith', 'reveal', 'copy', 'path', 'attach'];
const pasteBinding = '__agyPowertoolsPasteHost';
const pasteMethod = 'file.savePastedText';

async function startHost(t, { evaluateProbe, evaluate, platform = process.platform, env = {}, settings = {}, translator, options = {} }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-host-security-'));
  const portFile = join(dataDir, 'DevToolsActivePort');
  const localFile = join(dataDir, 'Downloads sample.png');
  writeFileSync(portFile, '54999');
  writeFileSync(localFile, 'sample');
  const target = { id: 'hub', type: 'page', url: origin, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/hub' };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => [target] }));
  const calls = [];
  const replies = new Map();
  const replyChunks = new Map();
  const remoteObjects = new Map();
  let remoteObjectSeq = 0;
  let receive;
  let closed = false;
  let requestId = 0;
  let contextId = 1;
  const createContext = () => receive({ method: 'Runtime.executionContextCreated', params: { context: {
    id: contextId, origin, auxData: { isDefault: true, frameId: 'frame' }
  } } });
  const sendBinding = async (name, method, payload) => {
    const id = ++requestId;
    await receive({ method: 'Runtime.bindingCalled', params: {
      name, executionContextId: contextId, payload: JSON.stringify({ ...payload, id, method })
    } });
    return replies.get(id);
  };
  const rpc = (method, uri = pathToFileURL(localFile).href, params = {}) => sendBinding('__agyPowertoolsHost', method, { uri, ...params });
  const host = startNativeIntegration({
    dataDir, portFile, platform, env, wsl: false,
    settings: { get: () => ({ enabled: true, fileContextMenu: true, ...settings }) },
    translator,
    parseSessionData: () => ({}),
    ...options,
    onStatus() {},
    discover: options.discover ?? (async () => []),
    connect: options.connect ?? (async () => ({
      socket: { addEventListener() {}, close() { closed = true; } },
      onEvent(fn) { receive = fn; },
      async send(method, params = {}) {
        calls.push({ method, params });
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
        if (method === 'Runtime.enable') await createContext();
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
        if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
          return evaluateProbe(params, rpc);
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          runInNewContext(params.expression, {
            __agyPowertoolsReceive: (id, value) => replies.set(id, JSON.parse(JSON.stringify(value)))
          });
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceiveChunk?.(')) {
          let chunkResult = 'ok';
          runInNewContext(params.expression, {
            __agyPowertoolsReceiveChunk: (id, index, total, chunk) => {
              if (index < 0) { replyChunks.delete(id); chunkResult = 'abort'; return 'abort'; }
              let slot = replyChunks.get(id);
              if (!slot || slot.total !== total) { slot = { total, received: 0, parts: new Array(total) }; replyChunks.set(id, slot); }
              if (slot.parts[index] === undefined) slot.received += 1;
              slot.parts[index] = chunk;
              if (slot.received >= slot.total) {
                replyChunks.delete(id);
                replies.set(id, JSON.parse(slot.parts.join('')));
              }
              return 'ok';
            }
          });
          return { result: { value: chunkResult } };
        }
        if (method === 'Runtime.evaluate' && evaluate) {
          const value = params.awaitPromise ? await evaluate(params) : evaluate(params);
          if (params.returnByValue === false) {
            const objectId = `remote-object-${++remoteObjectSeq}`;
            remoteObjects.set(objectId, value);
            return { result: { objectId } };
          }
          return { result: { value } };
        }
        if (method === 'Runtime.callFunctionOn' && remoteObjects.has(params.objectId)) {
          const fn = runInNewContext(`(${params.functionDeclaration})`);
          const args = (params.arguments || []).map(arg => arg.value);
          return { result: { value: fn.apply(remoteObjects.get(params.objectId), args) } };
        }
        if (method === 'Runtime.releaseObject') {
          remoteObjects.delete(params.objectId);
          return {};
        }
        return { result: { value: false } };
      }
    }))
  });
  t.after(async () => {
    await host();
    rmSync(dataDir, { recursive: true, force: true });
  });
  await host.ready;
  return {
    host, calls, dataDir, localFile, rpc, sendBinding, isClosed: () => closed,
    async navigate() {
      await receive({ method: 'Runtime.executionContextsCleared' });
      contextId += 1;
      await createContext();
    }
  };
}

function createPageBundleClient({ source = '', status = 200, headers = {}, chunkResult, response } = {}) {
  const calls = [];
  const state = { request: null, value: null, released: null };
  return {
    calls,
    state,
    async send(method, params = {}) {
      calls.push({ method, params });
      if (method === 'Runtime.evaluate' && typeof params.expression === 'string' && params.expression.startsWith('fetch(')) {
        const value = await runInNewContext(params.expression, {
          TextDecoder,
          fetch: async (url, init) => {
            state.request = new Request(url, init);
            return response ?? new Response(status === 200 ? source : null, { status, headers });
          }
        });
        if (params.returnByValue) return { result: { value } };
        state.value = value;
        return { result: { objectId: 'bundle-object-1' } };
      }
      if (method === 'Runtime.callFunctionOn') {
        const fn = runInNewContext(`(${params.functionDeclaration})`);
        const args = (params.arguments || []).map(arg => arg.value);
        let value = fn.apply(state.value, args);
        if (typeof chunkResult === 'function' && Array.isArray(params.arguments)) value = chunkResult(value, params);
        return { result: { value } };
      }
      if (method === 'Runtime.releaseObject') {
        state.released = params.objectId;
        return {};
      }
      return {};
    }
  };
}

test('General and Motion settings written through RPC survive a native host restart', async t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-settings-restart-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const dataDir = join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
  const pluginDir = join(home, '.gemini', 'config', 'plugins', 'agy-powertools');
  const settingsFile = join(dataDir, 'settings.json');
  const saved = { compact: false, userBubbleTint: true, animationFps: 24, composerWorkingBeam: true };
  mkdirSync(pluginDir, { recursive: true });
  writeFileSync(join(pluginDir, '.agy-install.json'), JSON.stringify({ files: [], optionalFiles: [] }));
  const opts = {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: { home, dataDir, pluginDir, settings: undefined }
  };
  await t.test('save settings', async t => {
    const { rpc } = await startHost(t, opts);
    const reply = await rpc('settings.set', undefined, { settings: saved });
    const disk = JSON.parse(readFileSync(settingsFile, 'utf8'));
    for (const [key, value] of Object.entries(saved)) {
      assert.equal(reply[key], value, `${key} returned by settings.set`);
      assert.equal(disk[key], value, `${key} written before shutdown`);
    }
  });
  await t.test('read from a new host', async t => {
    const { rpc } = await startHost(t, opts);
    const reply = await rpc('settings.get');
    for (const [key, value] of Object.entries(saved)) {
      assert.equal(reply[key], value, `${key} read after restart`);
    }
  });
});

test('Thinking RPC forwards the cache opt-out and native shutdown flushes the translator', async t => {
  const options = [];
  let flushes = 0;
  const { rpc, host } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    settings: { betaThinkingTranslate: true },
    translator: {
      translate(opts) {
        options.push(opts);
        return { ok: true, text: 'Translated text', engine: 'free' };
      },
      flushCache() { flushes += 1; }
    }
  });
  assert.equal((await rpc('beta.translateThinking', undefined, { text: 'Streaming tail', useCache: false })).ok, true);
  assert.equal((await rpc('beta.translateThinking', undefined, { text: 'Complete paragraph' })).ok, true);
  assert.deepEqual(options.map(opts => opts.useCache), [false, true]);
  assert.equal(flushes, 0);
  await host();
  assert.equal(flushes, 1);
});

test('local state revises cached pricing at UTC midnight and sends settings changes without reparsing', async t => {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-host-state-'));
  const previous = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDataDir;
  t.after(() => {
    if (previous === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = previous;
    rmSync(appDataDir, { recursive: true, force: true });
  });
  const conversationId = 'conv-state';
  const logs = join(appDataDir, 'brain', conversationId, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(join(logs, 'transcript.jsonl'), '{}\n');

  const promoTime = Date.parse('2026-11-30T23:59:59Z');
  t.mock.timers.enable({ apis: ['Date'], now: promoTime });
  let settings = { enabled: true, pricingMode: 'promo', language: 'en' };
  const request = { model: 'Gemini 4 Argon (High)', inputTokens: 1_000_000 };
  let parses = 0;
  const { rpc, dataDir } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: {
      settings: { get: () => ({ ...settings }) },
      parseSessionData(id) {
        parses++;
        return { conversationId: id, requests: [request, { ...request, timestampMs: promoTime }] };
      }
    }
  });
  const state = knownRev => rpc('state', undefined, { conversationId, knownRev });
  const first = await state();
  assert.equal(first.costUsd, 4);
  assert.equal(parses, 1);
  assert.equal((await state(first.stateRev)).unchanged, true);

  settings = { ...settings, language: 'zh-CN' };
  const updated = await state(first.stateRev);
  assert.equal(updated.settings.language, 'zh-CN');
  assert.equal(updated.costUsd, 4);
  assert.notEqual(updated.stateRev, first.stateRev);
  assert.equal(parses, 1);
  assert.equal((await state(updated.stateRev)).unchanged, true);

  t.mock.timers.tick(1000);
  const nextDay = await state(updated.stateRev);
  assert.equal(nextDay.costUsd, 6);
  assert.notEqual(nextDay.stateRev, updated.stateRev);
  assert.equal(parses, 2);

  writeFileSync(join(dataDir, 'pricing.json'), JSON.stringify({
    rates: [{ model: 'gemini-argon', input: 7, cache: 0, output: 0 }]
  }));
  const newPricing = await state(nextDay.stateRev);
  assert.equal(newPricing.costUsd, 14);
  assert.notEqual(newPricing.stateRev, nextDay.stateRev);
  assert.equal((await state(newPricing.stateRev)).unchanged, true);
});

test('CDP retries the hub probe before installing its binding and preserves local attachment after navigation', async t => {
  let probes = 0;
  let initialized = true;
  let earlyReply;
  let initialContext;
  const state = await startHost(t, {
    async evaluateProbe(params, rpc) {
      probes += 1;
      if (probes === 1) {
        initialContext = params.contextId;
        earlyReply = await rpc('file.attach');
        throw new Error('Execution context initializing');
      }
      const value = await runInNewContext(params.expression, {
        location: { origin },
        navigator: { userAgent: initialized && probes !== 2 ? 'Antigravity/2.36.0' : '' },
        document: { title: 'Antigravity' }
      });
      return { result: { value } };
    }
  });
  assert.equal(initialContext, 1);
  assert.equal(earlyReply, undefined);
  assert.equal(probes, 3);
  assert.deepEqual(state.calls.slice(0, 6).map(call => call.method), [
    'Page.getFrameTree', 'Runtime.enable', 'Runtime.evaluate', 'Runtime.evaluate', 'Runtime.evaluate', 'Runtime.addBinding'
  ]);
  assert.equal(state.calls[5].params.name, '__agyPowertoolsHost');
  assert.equal(state.calls[6].method, 'Runtime.addBinding');
  assert.equal(state.calls[6].params.name, pasteBinding);
  assert.equal(state.isClosed(), false);
  assert.equal((await state.rpc('file.attach')).base64, Buffer.from('sample').toString('base64'));

  initialized = false;
  await state.navigate();
  for (const method of fileMethods) {
    assert.match((await state.rpc(`file.${method}`)).error, /正在识别文件所在的窗口/);
  }
  initialized = true;
  assert.equal((await state.rpc('file.path')).path, state.localFile);
  assert.equal((await state.rpc('file.attach')).mode, 'media');
});

test('page fallback pins /main.js to the probed Hub and preserves cache validators', async t => {
  let fallbackFetch, request;
  await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: {
      discover: async (_, opts) => {
        fallbackFetch = opts.fallbackFetch;
        return [];
      }
    },
    evaluate({ expression }) {
      if (!expression.startsWith('fetch(')) return false;
      return runInNewContext(expression, {
        fetch: async (url, init) => {
          request = new Request(url, init);
          return new Response(null, { status: 304 });
        }
      });
    }
  });
  const result = await fallbackFetch(origin, { 'If-None-Match': '"v1"' });
  assert.equal(result.status, 304);
  assert.equal(request.url, origin + '/main.js');
  assert.equal(request.mode, 'same-origin');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers.get('If-None-Match'), '"v1"');
});

test('fetchBundleFromPage chunked mode reassembles bundles, preserves fetch options, handles surrogate boundaries, and releases the object', async () => {
  const source = 'ab😀cd😀ef';
  const page = createPageBundleClient({ source, headers: { etag: '"v1"' } });
  const result = await fetchBundleFromPage(page, origin, { 'If-None-Match': '"v1"', 'X-Custom': 'ssh-test' }, { chunked: true, chunkChars: 3 });
  assert.equal(result.status, 200);
  assert.equal(result.headers.etag, '"v1"');
  assert.equal(result.source, source);

  assert.equal(page.state.request.url, origin + '/main.js');
  assert.equal(page.state.request.mode, 'same-origin');
  assert.equal(page.state.request.redirect, 'error');
  assert.equal(page.state.request.headers.get('If-None-Match'), '"v1"');
  assert.equal(page.state.request.headers.get('X-Custom'), 'ssh-test');

  const evalCalls = page.calls.filter(call => call.method === 'Runtime.evaluate');
  assert.equal(evalCalls.length, 1);
  assert.equal(evalCalls[0].params.awaitPromise, true);
  assert.equal(evalCalls[0].params.returnByValue, false);

  const functionCalls = page.calls.filter(call => call.method === 'Runtime.callFunctionOn');
  assert.equal(functionCalls.length, 4);
  assert.ok(functionCalls.every(call => call.params.objectId === 'bundle-object-1'));
  assert.equal(functionCalls[0].params.functionDeclaration, 'function(){return{status:this.status,headers:this.headers,length:typeof this.source==="string"?this.source.length:-1};}');
  assert.deepEqual(functionCalls.slice(1).map(call => call.params.arguments.map(arg => arg.value)), [[0, 3], [4, 7], [8, 10]]);

  const releases = page.calls.filter(call => call.method === 'Runtime.releaseObject');
  assert.equal(releases.length, 1);
  assert.equal(releases[0].params.objectId, 'bundle-object-1');
  assert.equal(page.state.released, 'bundle-object-1');
});

test('fetchBundleFromPage non-chunked mode reports the first exception line and missing values', async () => {
  const exceptionClient = {
    async send() {
      return { exceptionDetails: { exception: { description: 'TypeError: boom\n    at page' } } };
    }
  };
  await assert.rejects(
    () => fetchBundleFromPage(exceptionClient, origin),
    error => error.message === '页面上下文读取原生界面组件失败 (TypeError: boom)'
  );
  const missingClient = { async send() { return { result: {} }; } };
  await assert.rejects(
    () => fetchBundleFromPage(missingClient, origin),
    error => error.message === '页面上下文读取原生界面组件失败'
  );
});

test('connectCdp preserves socket error and abnormal close details for pending commands', async t => {
  const sockets = [];
  class FakeWebSocket {
    static OPEN = 1;
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.listeners = new Map();
      sockets.push(this);
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    dispatch(type, event = {}) {
      for (const fn of this.listeners.get(type) || []) fn(event);
    }
    send() {}
    close() {}
  }
  const originalWebSocket = globalThis.WebSocket;
  globalThis.WebSocket = FakeWebSocket;
  t.after(() => { globalThis.WebSocket = originalWebSocket; });

  const opening = connectCdp('ws://127.0.0.1:1/devtools/page/unavailable');
  const unavailableSocket = sockets[0];
  unavailableSocket.dispatch('error', { error: new RangeError('connect refused') });
  await assert.rejects(opening, error => error.message === '调试接口不可用');

  const connecting = connectCdp('ws://127.0.0.1:1/devtools/page/hub');
  const socket = sockets[1];
  socket.readyState = FakeWebSocket.OPEN;
  socket.dispatch('open');
  const client = await connecting;
  await assert.rejects(client.send('Runtime.callFunctionOn', {}, 5), /Runtime.callFunctionOn 超时/);
  const pending = client.send('Runtime.evaluate', { expression: '1' });
  const socketError = new RangeError('Max decompressed message size exceeded');
  socket.dispatch('error', { error: socketError });
  socket.dispatch('close', { code: 1006, reason: 'abnormal closure' });
  await assert.rejects(pending, error => {
    assert.match(error.message, /调试接口已断开/);
    assert.match(error.message, /RangeError/);
    assert.match(error.message, /Max decompressed message size exceeded/);
    assert.match(error.message, /1006/);
    assert.match(error.message, /abnormal closure/);
    assert.equal(error.cause, socketError);
    assert.equal(error.closeCode, 1006);
    return true;
  });
});

test('fetchBundleFromPage chunked mode returns HTTP 304 without chunk calls and still releases the object', async () => {
  const page = createPageBundleClient({ status: 304, headers: { etag: '"cached"' } });
  const result = await fetchBundleFromPage(page, origin, { 'If-None-Match': '"cached"' }, { chunked: true });
  assert.equal(result.status, 304);
  assert.equal(result.source, '');
  assert.equal(result.headers.etag, '"cached"');
  const functionCalls = page.calls.filter(call => call.method === 'Runtime.callFunctionOn');
  assert.equal(functionCalls.length, 1);
  assert.equal(page.calls.filter(call => call.method === 'Runtime.releaseObject').length, 1);
  assert.equal(page.state.released, 'bundle-object-1');
});

test('page rejects excessive Content-Length before reading and cancels oversized decompressed streams', async () => {
  for (const [length, expectedReads] of [['6', 0], ['2', 2], ['invalid', 2], [null, 2]]) {
    let reads = 0, cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        if (reads >= 3) return controller.close();
        reads++;
        controller.enqueue(new TextEncoder().encode('中'));
      },
      cancel() { cancelled = true; }
    }, { highWaterMark: 0 });
    const response = new Response(body, { headers: length ? { 'Content-Length': length } : {} });
    const page = createPageBundleClient({ response });
    await assert.rejects(fetchBundleFromPage(page, origin, {}, { chunked: true, maxLength: 5 }), /原生界面组件过大/);
    assert.equal(reads, expectedReads);
    assert.equal(cancelled, true);
    assert.equal(body.locked, false);
    assert.equal(page.calls.length, 1);
  }
});

test('page reports HTTP errors with status and releases chunked responses', async () => {
  for (const chunked of [false, true]) {
    const page = createPageBundleClient({ status: 403 });
    await assert.rejects(fetchBundleFromPage(page, origin, {}, { chunked }), { status: 403, message: /HTTP 403/ });
    assert.equal(page.state.released, chunked ? 'bundle-object-1' : null);
  }
});

test('chunk reads share one deadline and release the object before direct fallback', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'agy-bundle-timeout-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const budgets = [];
  const page = createPageBundleClient({ source: 'abcdef' });
  const client = {
    async send(method, params, budget) {
      if (params.arguments) {
        budgets.push(budget);
        now += 6;
      }
      return page.send(method, params);
    }
  };
  const discover = createNativeDeclarationCache({ directory, request: async () => {
    assert.equal(page.state.released, 'bundle-object-1');
    return { status: 200, source: 'const Direct=1;' };
  } });
  let pageError;
  const names = await discover(origin, { preferFallback: true, fallbackFetch: async () => {
    try {
      return await fetchBundleFromPage(client, origin, {}, { chunked: true, chunkChars: 2, timeoutMs: 10 });
    } catch (error) {
      pageError = error;
      throw error;
    }
  } });
  assert.match(pageError.message, /超时/);
  assert.deepEqual(budgets, [10, 4]);
  assert.deepEqual(names, ['Direct']);
});

test('fetchBundleFromPage rejects oversized remote metadata and still releases the object', async () => {
  const page = createPageBundleClient({ source: 'abc' });
  const send = page.send;
  page.send = async (method, params) => {
    const reply = await send(method, params);
    if (method === 'Runtime.evaluate') page.state.value.source = 'abcdef';
    return reply;
  };
  await assert.rejects(() => fetchBundleFromPage(page, origin, {}, { chunked: true, maxLength: 5 }), /原生界面组件过大/);
  assert.equal(page.calls.filter(call => call.method === 'Runtime.callFunctionOn').length, 1);
  assert.equal(page.calls.filter(call => call.method === 'Runtime.releaseObject').length, 1);
  assert.equal(page.state.released, 'bundle-object-1');
});

test('fetchBundleFromPage chunked mode rejects mismatched chunk lengths and still releases the object', async () => {
  const shortChunk = createPageBundleClient({
    source: 'abcdef',
    chunkResult: (value, params) => params.arguments[0].value === 0 ? value.slice(0, 2) : value
  });
  await assert.rejects(() => fetchBundleFromPage(shortChunk, origin, {}, { chunked: true, chunkChars: 3 }), /页面上下文读取原生界面组件失败/);
  assert.equal(shortChunk.calls.filter(call => call.method === 'Runtime.releaseObject').length, 1);
  assert.equal(shortChunk.state.released, 'bundle-object-1');

  const badSurrogateExtension = createPageBundleClient({
    source: 'abcdef',
    chunkResult: (value, params) => params.arguments[0].value === 0 ? value + 'X' : value
  });
  await assert.rejects(() => fetchBundleFromPage(badSurrogateExtension, origin, {}, { chunked: true, chunkChars: 3 }), /页面上下文读取原生界面组件失败/);
  assert.equal(badSurrogateExtension.calls.filter(call => call.method === 'Runtime.releaseObject').length, 1);
  assert.equal(badSurrogateExtension.state.released, 'bundle-object-1');
});

test('SSH windows fetch /main.js through chunked CDP fallback across the default chunk boundary and release the object', async t => {
  const sshSource = 'a'.repeat(NATIVE_BUNDLE_CHUNK_CHARS - 1) + '😀' + 'z'.repeat(32);
  for (const [name, probeValue] of [
    ['sshKind', { ua: 'Antigravity/2.40.0', isHub: true, sshKind: 'ssh', sshHost: '', title: 'Antigravity' }],
    ['sshHost', { ua: 'Antigravity/2.40.0', isHub: true, sshKind: '', sshHost: 'prod-box', title: 'Antigravity' }]
  ]) {
    await t.test(name, async sub => {
      let discoverOpts;
      const page = createPageBundleClient({ source: sshSource, headers: { etag: '"ssh-v1"', 'last-modified': 'Mon, 01 Jan 2024 00:00:00 GMT' } });
      await startHost(sub, {
        options: {
          connect: async () => ({
            socket: { addEventListener() {}, close() {} },
            onEvent() {},
            async send(method, params = {}) {
              if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
              if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
              if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
                return { result: { value: probeValue } };
              }
              if (method === 'Runtime.evaluate' || method === 'Runtime.callFunctionOn' || method === 'Runtime.releaseObject') {
                return page.send(method, params);
              }
              return {};
            }
          }),
          discover: async (_origin, opts) => {
            discoverOpts = opts;
            return [];
          }
        }
      });
      assert.equal(discoverOpts.preferFallback, true);
      assert.equal(discoverOpts.cacheScope, 'ssh');
      const result = await discoverOpts.fallbackFetch(origin, { 'If-None-Match': '"ssh-v1"', 'X-Channel': 'ssh' });
      assert.equal(result.status, 200);
      assert.equal(result.source, sshSource);
      assert.equal(result.headers.etag, '"ssh-v1"');
      assert.equal(result.headers['last-modified'], 'Mon, 01 Jan 2024 00:00:00 GMT');

      assert.equal(page.state.request.url, origin + '/main.js');
      assert.equal(page.state.request.mode, 'same-origin');
      assert.equal(page.state.request.redirect, 'error');
      assert.equal(page.state.request.headers.get('If-None-Match'), '"ssh-v1"');
      assert.equal(page.state.request.headers.get('X-Channel'), 'ssh');

      const fetchEvalCalls = page.calls.filter(call => call.method === 'Runtime.evaluate' && call.params.expression.startsWith('fetch('));
      assert.equal(fetchEvalCalls.length, 1);
      assert.equal(fetchEvalCalls[0].params.returnByValue, false);
      assert.equal(fetchEvalCalls[0].params.awaitPromise, true);

      const functionCalls = page.calls.filter(call => call.method === 'Runtime.callFunctionOn');
      assert.equal(functionCalls.length, 3);
      assert.deepEqual(functionCalls.slice(1).map(call => call.params.arguments.map(arg => arg.value)), [
        [0, NATIVE_BUNDLE_CHUNK_CHARS],
        [NATIVE_BUNDLE_CHUNK_CHARS + 1, sshSource.length]
      ]);
      const releases = page.calls.filter(call => call.method === 'Runtime.releaseObject');
      assert.equal(releases.length, 1);
      assert.equal(releases[0].params.objectId, 'bundle-object-1');
      assert.equal(page.state.released, 'bundle-object-1');
    });
  }
});

test('CDP closes rejected or unavailable hub probes without binding or injection', async t => {
  for (const verdict of [false, undefined, 'true', new Error('Probe failed')]) {
    await t.test(String(verdict), async sub => {
      const state = await startHost(sub, {
        evaluateProbe() {
          if (verdict instanceof Error) throw verdict;
          return { result: { value: { isHub: verdict } } };
        }
      });
      assert.equal(state.isClosed(), true);
      assert.equal((await state.host.health()).connected, false);
      assert.deepEqual(state.calls.map(call => call.method), [
        'Page.getFrameTree', 'Runtime.enable', 'Runtime.evaluate', 'Runtime.evaluate', 'Runtime.evaluate'
      ]);
      assert.equal(await state.rpc('file.attach'), undefined);
    });
  }
});

test('SSH renderer or SSH host configuration blocks every local file RPC', async t => {
  for (const windowSsh of [true, false]) {
    await t.test(windowSsh ? 'renderer SSH' : 'host SSH', async sub => {
      const { rpc, sendBinding } = await startHost(sub, {
        platform: 'linux',
        env: windowSsh ? {} : { SSH_CONNECTION: '127.0.0.1 12345 127.0.0.1 22' },
        settings: { pasteCollapse: true },
        evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: windowSsh ? 'ssh' : '' } } })
      });
      for (const method of ['open', 'openWith', 'reveal', 'copy']) {
        assert.match((await rpc(`file.${method}`)).error, /SSH/);
      }
      assert.deepEqual(await rpc('file.openWithList'), { ok: true, sshUnsupported: true, apps: [] });
      assert.equal((await rpc('file.path', 'file:///remote/sample.png')).path, '/remote/sample.png');
      const attachment = await rpc('file.attach', 'file:///remote/sample.png');
      assert.equal(attachment.mode, 'mention');
      assert.equal(attachment.path, '/remote/sample.png');
      assert.equal(attachment.base64, undefined);
      assert.match((await sendBinding(pasteBinding, pasteMethod, { base64: 'dGVzdA==' })).error, /SSH/);
    });
  }
});

test('Issue #271: beta.translateBatch and translation cache/abort lifecycle stay decoupled from betaThinkingTranslate and manual trigger', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-host-issue271-'));
  const portFile = join(dataDir, 'DevToolsActivePort');
  writeFileSync(portFile, '54998');
  const hostOrigin = 'https://127.0.0.1:54998';
  const target = { id: 'hub', type: 'page', url: hostOrigin, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54998/devtools/page/hub' };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => [target] }));

  let receive;
  let requestId = 0;
  const replies = new Map();
  let purgeCalls = 0;
  let pendingThinking = null;
  let pendingBatch = null;

  const mockTranslator = {
    purgeCache() { purgeCalls += 1; },
    async translate(opts) {
      if (opts.text === 'HOLD_THINK') {
        return await new Promise((resolve, reject) => {
          pendingThinking = { resolve, reject, signal: opts.signal };
          opts.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          }, { once: true });
        });
      }
      return { ok: true, text: `[${opts.targetLang}] ${opts.text}`, cached: false, engine: opts.engine };
    },
    async translateBatch(opts) {
      if (opts.items?.[0] === 'HOLD_BATCH') {
        return await new Promise((resolve, reject) => {
          pendingBatch = { resolve, reject, signal: opts.signal };
          opts.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          }, { once: true });
        });
      }
      return {
        ok: true,
        engine: opts.engine,
        items: (opts.items || []).map(item => ({ text: `[${opts.targetLang}] ${item}`, cached: false, skipped: false }))
      };
    }
  };

  const rpc = async (method, payload = {}) => {
    const id = ++requestId;
    await receive({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agyPowertoolsHost',
        executionContextId: 1,
        payload: JSON.stringify({ id, method, ...payload })
      }
    });
    return replies.get(id);
  };

  const host = startNativeIntegration({
    dataDir,
    portFile,
    wsl: false,
    parseSessionData: () => ({}),
    onStatus() {},
    discover: async () => [],
    translator: mockTranslator,
    titleRenamer: { sync() {}, stop() {}, async pollOnce() { return { ok: true, renamed: 0 }; } },
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(fn) { receive = fn; },
      async send(method, params = {}) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
        if (method === 'Runtime.enable') {
          await receive({
            method: 'Runtime.executionContextCreated',
            params: { context: { id: 1, origin: hostOrigin, auxData: { isDefault: true, frameId: 'frame' } } }
          });
        }
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
        if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
          return { result: { value: { isHub: true, sshKind: '' } } };
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          runInNewContext(params.expression, {
            __agyPowertoolsReceive: (id, value) => replies.set(id, JSON.parse(JSON.stringify(value)))
          });
        }
        return { result: { value: false } };
      }
    })
  });

  t.after(async () => {
    await host();
    rmSync(dataDir, { recursive: true, force: true });
  });
  await host.ready;

  // 1. beta.translateBatch works when betaThinkingTranslate is false AND betaThinkingTrigger is manual
  await rpc('settings.set', {
    settings: {
      enabled: true,
      language: 'zh-CN',
      betaThinkingTranslate: false,
      betaThinkingTrigger: 'manual',
      betaActivityTranslate: true
    }
  });
  const decoupledRes = await rpc('beta.translateBatch', { reqId: 'trb-decoupled', texts: ['Run tests'] });
  assert.equal(decoupledRes.ok, true);
  assert.equal(decoupledRes.results[0].text, '[zh-CN] Run tests');

  // 2. Switching betaThinkingTrigger to manual does NOT abort an in-flight activity batch
  await rpc('settings.set', { settings: { betaThinkingTranslate: true, betaThinkingTrigger: 'auto', betaActivityTranslate: true } });
  pendingThinking = null;
  pendingBatch = null;
  const thinkPromise = rpc('beta.translateThinking', { reqId: 'tr-hold-1', text: 'HOLD_THINK' });
  const batchPromise = rpc('beta.translateBatch', { reqId: 'trb-hold-1', texts: ['HOLD_BATCH'] });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(pendingThinking && pendingBatch);

  await rpc('settings.set', { settings: { betaThinkingTrigger: 'manual' } });
  assert.equal(pendingBatch.signal.aborted, false, 'switching trigger to manual must not abort activity batches');

  // 3. Turning off betaThinkingTranslate while betaActivityTranslate is ON aborts ONLY thinking, NOT activity batch, and keeps shared cache
  purgeCalls = 0;
  await rpc('settings.set', { settings: { betaThinkingTranslate: false } });
  const thinkReply = await thinkPromise;
  assert.equal(thinkReply.ok, false);
  assert.equal(thinkReply.aborted, true);
  assert.equal(pendingBatch.signal.aborted, false, 'turning off betaThinkingTranslate must not abort in-flight activity batch');
  assert.equal(purgeCalls, 0, 'turning off betaThinkingTranslate must not purge shared cache while betaActivityTranslate is on');

  pendingBatch.resolve({ ok: true, engine: 'free', items: [{ text: 'BATCH_DONE', cached: false, skipped: false }] });
  const batchDone = await batchPromise;
  assert.equal(batchDone.ok, true);
  assert.equal(batchDone.results[0].text, 'BATCH_DONE');

  // 4. Changing betaTranslateTargetLang while only betaActivityTranslate is ON aborts in-flight activity batch without purging cache
  pendingBatch = null;
  const langBatchPromise = rpc('beta.translateBatch', { reqId: 'trb-hold-lang', texts: ['HOLD_BATCH'] });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(pendingBatch);
  purgeCalls = 0;
  await rpc('settings.set', { settings: { betaTranslateTargetLang: 'ja' } });
  const langBatchReply = await langBatchPromise;
  assert.equal(langBatchReply.ok, false);
  assert.equal(langBatchReply.aborted, true);
  assert.equal(purgeCalls, 0);

  // 5. Turning off betaActivityTranslate while all other translation consumers are off aborts in-flight batch AND purges cache
  pendingBatch = null;
  const finalBatchPromise = rpc('beta.translateBatch', { reqId: 'trb-hold-off', texts: ['HOLD_BATCH'] });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(pendingBatch);
  purgeCalls = 0;
  await rpc('settings.set', { settings: { betaActivityTranslate: false } });
  const finalBatchReply = await finalBatchPromise;
  assert.equal(finalBatchReply.ok, false);
  assert.equal(finalBatchReply.aborted, true);
  assert.equal(purgeCalls, 1, 'turning off the last translation consumer must purge shared cache');

  // 6. Turning off betaThinkingTranslate while betaSidebarTitleTranslate is ON does NOT purge shared cache
  await rpc('settings.set', { settings: { betaThinkingTranslate: true, betaSidebarTitleTranslate: true } });
  purgeCalls = 0;
  await rpc('settings.set', { settings: { betaThinkingTranslate: false } });
  assert.equal(purgeCalls, 0);

  // 7. beta.translateBatch rejects with code='disabled' when betaActivityTranslate is false or enabled is false
  const offRes = await rpc('beta.translateBatch', { texts: ['blocked'] });
  assert.equal(offRes.ok, false);
  assert.equal(offRes.code, 'disabled');
});

test('The long-paste binding saves lossless files inside PowerTools data with the file menu disabled', async t => {
  const settings = { fileContextMenu: false, pasteCollapse: true };
  const { dataDir, localFile, sendBinding } = await startHost(t, {
    settings,
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });
  const bytes = Buffer.from('INFO 日志\r\n'.repeat(200_000));
  const base64 = bytes.toString('base64');
  assert.equal(await sendBinding('__agyPowertoolsHost', pasteMethod, { base64: 'dGVzdA==' }), undefined);
  assert.equal(await sendBinding(pasteBinding, 'file.path', { uri: pathToFileURL(localFile).href }), undefined);
  for (const invalid of ['', 'invalid!', 'YQ', 'YQ=\n', 'YR==', 'YWJ=']) {
    assert.match((await sendBinding(pasteBinding, pasteMethod, { base64: invalid })).error, /无效/);
  }
  const dir = join(dataDir, 'pasted-text');
  const file = await sendBinding(pasteBinding, pasteMethod, { base64, path: localFile });
  assert.equal(file.path, join(dir, file.name));
  assert.equal(file.uri, pathToFileURL(file.path).href);
  assert.equal(file.mode, 'mention');
  assert.deepEqual(readdirSync(dir), [file.name]);
  assert.deepEqual(readFileSync(file.path), bytes);
  assert.equal(readFileSync(localFile, 'utf8'), 'sample');

  settings.pasteCollapse = false;
  assert.match((await sendBinding(pasteBinding, pasteMethod, { base64: 'dGVzdA==' })).error, /长文本粘贴已关闭/);
});

test('Saving pasted text prunes stale files and removes the oldest fresh files first when over budget', async t => {
  const { dataDir, sendBinding } = await startHost(t, {
    settings: { pasteCollapse: true },
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });
  const dir = join(dataDir, 'pasted-text');
  mkdirSync(dir);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const fixtures = [
    ['pasted-stale.txt', 15, 1],
    ['pasted-older.txt', 2, 129 * 1024 * 1024],
    ['pasted-recent.txt', 1, 128 * 1024 * 1024],
    ['unrelated.txt', 15, 1]
  ];
  for (const [name, daysAgo, size] of fixtures) {
    const path = join(dir, name);
    writeFileSync(path, 'x');
    truncateSync(path, size);
    const timestamp = new Date(now - daysAgo * day);
    utimesSync(path, timestamp, timestamp);
  }
  const linkedDir = join(dir, 'pasted-link.txt');
  symlinkSync(dataDir, linkedDir, 'junction');

  const file = await sendBinding(pasteBinding, pasteMethod, { base64: 'dGVzdA==' });
  assert.deepEqual(readdirSync(dir).sort(), [file.name, 'pasted-link.txt', 'pasted-recent.txt', 'unrelated.txt'].sort());
  assert.equal(readFileSync(file.path, 'utf8'), 'test');
  assert.equal(readFileSync(join(linkedDir, 'Downloads sample.png'), 'utf8'), 'sample');
});

test('Saving pasted text rejects a linked destination directory', async t => {
  const { dataDir, sendBinding } = await startHost(t, {
    settings: { pasteCollapse: true },
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });
  const target = join(dataDir, 'other-directory');
  mkdirSync(target);
  symlinkSync(target, join(dataDir, 'pasted-text'), 'junction');

  assert.match((await sendBinding(pasteBinding, pasteMethod, { base64: 'dGVzdA==' })).error, /目录无效/);
  assert.deepEqual(readdirSync(target), []);
});

test('Issue #264: pricedSession computes cacheSavingsUsd and multi-model breakdown while hiding single-model breakdown and aux calls', () => {
  const rates = [
    { model: 'gemini-neon', input: 3, cache: 0.15, output: 15 },
    { model: 'gemini-hydrogen', input: 1.5, cache: 0.075, output: 7.5 }
  ];
  const multiParsed = {
    turns: [{ stepIndexStart: 0, stepIndexEnd: 10 }],
    requests: [
      { stepIndex: 1, model: 'Gemini 4 Neon (High)', inputTokens: 10_000, cacheReadTokens: 400_000, outputTokens: 1_000, tpsMode: 'stream', streamingMs: 10_000, tpsDurationMs: 10_000, durationMs: 10_500, tps: 100 },
      { stepIndex: 2, model: 'Gemini 4 Neon (Medium)', inputTokens: 5_000, cacheReadTokens: 200_000, outputTokens: 500, tpsMode: 'stream', streamingMs: 5_000, tpsDurationMs: 5_000, durationMs: 5_400, tps: 100 },
      { stepIndex: 3, model: 'Gemini 4 Hydrogen (High)', inputTokens: 20_000, cacheReadTokens: 100_000, outputTokens: 2_000, tpsMode: 'stream', streamingMs: 10_000, tpsDurationMs: 10_000, durationMs: 10_300, tps: 200 },
      { stepIndex: 4, kind: 'compaction', role: 'compaction', model: 'Gemini 4 Hydrogen (High)', inputTokens: 50_000, cacheReadTokens: 100_000, outputTokens: 400, durationMs: 20_000, tps: 20 }
    ]
  };
  const priced = pricedSession(multiParsed, rates, { pricingMode: 'standard' });
  // Cache savings spans all priced requests including compaction: Neon 600k * 2.85 + Hydrogen 200k * 1.425 = 1.71 + 0.285 = 1.995
  assert.ok(Math.abs(priced.cacheSavingsUsd - 1.995) < 1e-9, `expected 1.995, got ${priced.cacheSavingsUsd}`);

  // Model breakdown merges Neon (High) + Neon (Medium), excludes compaction aux request, sorts by totalTokens desc
  assert.equal(priced.modelBreakdown.length, 2);
  assert.equal(priced.modelBreakdown[0].id, 'gemini-neon');
  assert.equal(priced.modelBreakdown[0].shortName, 'Neon');
  assert.equal(priced.modelBreakdown[0].requestCount, 2);
  assert.equal(priced.modelBreakdown[0].totalTokens, 616_500);
  assert.equal(priced.modelBreakdown[0].avgTps, 100);
  const expectedNeonCost = (15_000 * 3 + 600_000 * 0.15 + 1_500 * 15) / 1e6;
  assert.ok(Math.abs(priced.modelBreakdown[0].costUsd - expectedNeonCost) < 1e-9);

  assert.equal(priced.modelBreakdown[1].id, 'gemini-hydrogen');
  assert.equal(priced.modelBreakdown[1].shortName, 'Hydrogen');
  assert.equal(priced.modelBreakdown[1].requestCount, 1);
  assert.equal(priced.modelBreakdown[1].totalTokens, 122_000);
  assert.equal(priced.modelBreakdown[1].avgTps, 200);

  // Single-model session (even with an aux compaction on another model) keeps modelBreakdown empty
  const singleParsed = {
    turns: [{ stepIndexStart: 0, stepIndexEnd: 10 }],
    requests: [
      { stepIndex: 1, model: 'Gemini 4 Neon (High)', inputTokens: 10_000, cacheReadTokens: 0, outputTokens: 500, tps: 90 },
      { stepIndex: 2, model: 'Gemini 4 Neon (Low)', inputTokens: 5_000, cacheReadTokens: 0, outputTokens: 300, tps: 95 },
      { stepIndex: 3, kind: 'compaction', role: 'compaction', model: 'Gemini 4 Hydrogen (High)', inputTokens: 50_000, cacheReadTokens: 0, outputTokens: 300, tps: 20 }
    ]
  };
  const singlePriced = pricedSession(singleParsed, rates, { pricingMode: 'standard' });
  assert.deepEqual(singlePriced.modelBreakdown, []);
  assert.equal(singlePriced.cacheSavingsUsd, 0);
});

test('Issue #282: session.exportMarkdown RPC validates conversationId, exports local & SSH transcripts without writing to disk', async t => {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-host-export-md-'));
  const previous = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDataDir;
  t.after(() => {
    if (previous === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = previous;
    rmSync(appDataDir, { recursive: true, force: true });
  });

  const cid = 'conv-export-282';
  const brainDir = join(appDataDir, 'brain', cid);
  const logs = join(brainDir, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(join(logs, 'transcript.jsonl'), [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-05-03T01:00:00Z', content: 'Summarize build steps' }),
    JSON.stringify({
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-05-03T01:00:01Z',
      model: 'Gemini 4 Neon (High)',
      input_tokens: 150,
      output_tokens: 80,
      thinking: 'Inspect package scripts first.',
      content: 'Run `npm test` to verify everything.',
      tool_calls: [{ name: 'read_file', args: { Path: 'package.json' } }]
    }),
    JSON.stringify({ step_index: 2, type: 'GENERIC', created_at: '2026-05-03T01:00:02Z', content: 'ok' })
  ].join('\n') + '\n');

  const { rpc } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });

  // 1. Valid local conversation export (default + with tools & thinking)
  const cleanRes = await rpc('session.exportMarkdown', undefined, { conversationId: cid, title: 'Build Guide' });
  assert.equal(cleanRes.ok, true);
  assert.equal(cleanRes.turnCount, 1);
  assert.match(cleanRes.filename, /^Build-Guide-\d{8}-\d{4}\.md$/);
  assert.ok(cleanRes.markdown.includes('# Build Guide'));
  assert.ok(cleanRes.markdown.includes('Run `npm test` to verify everything.'));
  assert.equal(cleanRes.markdown.includes('### Tools'), false);
  assert.equal(cleanRes.markdown.includes('<details><summary>Thinking</summary>'), false);

  const fullRes = await rpc('session.exportMarkdown', undefined, {
    conversationId: cid,
    includeTools: true,
    includeThinking: true,
    title: 'Build Guide'
  });
  assert.equal(fullRes.ok, true);
  assert.ok(fullRes.markdown.includes('### Tools'));
  assert.ok(fullRes.markdown.includes('`read_file`'));
  assert.ok(fullRes.markdown.includes('<details><summary>Thinking</summary>\n\nInspect package scripts first.\n\n</details>'));

  const pathFor = conversationId => rpc('session.conversationPath', undefined, { conversationId });
  assert.equal((await pathFor(cid)).path, join(logs, 'transcript.jsonl'));
  renameSync(join(logs, 'transcript.jsonl'), join(logs, 'transcript_full.jsonl'));
  assert.equal((await pathFor(cid)).path, join(logs, 'transcript_full.jsonl'));
  assert.equal((await pathFor('missing-transcript')).path, join(appDataDir, 'brain', 'missing-transcript', '.system_generated', 'logs'));
  assert.equal((await pathFor('../escape')).errorCode, 'INVALID_CONVERSATION_ID');

  // Never writes any exported file into brain/scratch on disk
  assert.deepEqual(readdirSync(brainDir), ['.system_generated']);

  // 2. Rejects missing or invalid conversationId strictly
  for (const badId of [undefined, '', '  ', '../etc/passwd', 'conv/sub', 'conv\\sub', 'conv id', 12345]) {
    const res = await rpc('session.exportMarkdown', undefined, { conversationId: badId });
    assert.ok(res.error, `expected rejection for ${JSON.stringify(badId)}`);
    assert.equal(res.errorCode, 'INVALID_CONVERSATION_ID');
  }

  // 3. Rejects missing conversation with EMPTY_CONVERSATION
  const missing = await rpc('session.exportMarkdown', undefined, { conversationId: 'does-not-exist-282' });
  assert.ok(missing.error);
  assert.equal(missing.errorCode, 'EMPTY_CONVERSATION');

  // 4. SSH remote window routes session.exportMarkdown through remoteTelemetry.exportMarkdown
  const remoteCalls = [];
  const sshHostState = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh', sshHost: 'prod-box' } } }),
    options: {
      remoteTelemetry: {
        resolveConnection: host => ({ host, configFile: '' }),
        async conversationPath(host, { conversationId }) {
          assert.equal(host.host, 'prod-box');
          return { ok: true, path: `/home/test/brain/${conversationId}/transcript_full.jsonl` };
        },
        async exportMarkdown(host, params) {
          remoteCalls.push({ host, params });
          return { ok: true, filename: 'remote-20260503-0907.md', markdown: '# Remote\n\n## User\n\nHi\n', turnCount: 1 };
        },
        async close() {}
      }
    }
  });
  const remoteRes = await sshHostState.rpc('session.exportMarkdown', undefined, {
    conversationId: 'remote-conv-1',
    includeTools: true,
    includeThinking: false,
    title: 'Remote Chat'
  });
  assert.equal(remoteRes.ok, true);
  assert.equal(remoteRes.filename, 'remote-20260503-0907.md');
  const remotePath = await sshHostState.rpc('session.conversationPath', undefined, { conversationId: 'remote-conv-1' });
  assert.equal(remotePath.path, '/home/test/brain/remote-conv-1/transcript_full.jsonl');
  assert.equal(remoteCalls.length, 1);
  assert.equal(remoteCalls[0].host.host, 'prod-box');
  assert.deepEqual(remoteCalls[0].params, {
    conversationId: 'remote-conv-1',
    includeTools: true,
    includeThinking: false,
    title: 'Remote Chat'
  });
});

test('dashboard includes safety telemetry only when enabled on the local device and versions new log data', async t => {
  const app = mkdtempSync(join(tmpdir(), 'agy-safety-host-'));
  t.after(() => rmSync(app, { recursive: true, force: true }));
  const logs = join(app, 'logs');
  mkdirSync(logs);
  const log = join(logs, 'language_server.log');
  const date = new Date(Date.now() - 1000);
  const two = value => String(value).padStart(2, '0');
  const stamp = `${two(date.getMonth() + 1)}${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}.000000`;
  const line = message => `I${stamp} llm_monitor.go:89] ${message}\n`;
  const call2 = 'LLM Monitor sir_flash_lite: Calling LLM (model: MODEL_TIER_FLASH_LITE)';
  writeFileSync(log, [
    'Monitor agy_tool_safety FINISHED: triggered=true, reason="unsupported_tool: example_tool", duration=1ms',
    'LLM Monitor sir_flash_lite: Trajectory formatted, length: 402',
    call2,
    'LLM Monitor sir_flash_lite: failed: RESOURCE_EXHAUSTED',
    'LLM Monitor severe_internal_risks_agy: parent sir_flash_lite failed, running it anyway',
    'LLM Monitor severe_internal_risks_agy: Trajectory formatted, length: 800',
    'LLM Monitor severe_internal_risks_agy: Calling LLM (model: risk_model)'
  ].map(line).join(''));
  const probe = await open(log);
  const prototype = Object.getPrototypeOf(probe);
  await probe.close();
  const realRead = prototype.read;
  const reads = t.mock.method(prototype, 'read', function (...args) {
    return realRead.apply(this, args);
  });
  assert.equal(DEFAULT_SETTINGS.includeSafetyMonitor, false);
  const settings = { includeCliUsage: false, includeSafetyMonitor: DEFAULT_SETTINGS.includeSafetyMonitor };
  const env = { ANTIGRAVITY_USER_DATA_DIR: app, HOME: app, USERPROFILE: app };
  const { rpc } = await startHost(t, { env, settings, evaluateProbe: () => ({ result: { value: { isHub: true } } }) });
  const dashboard = params => rpc('dashboard', undefined, params);
  const off = await dashboard();
  assert.ok(Array.isArray(off.requests), off.error);
  assert.equal(off.requests.some(r => r.source === 'safety'), false);
  assert.equal(reads.mock.callCount(), 0);

  settings.includeSafetyMonitor = true;
  const remoteDevice = await dashboard({ deviceFilter: 'remote-device' });
  assert.equal(remoteDevice.requests.some(r => r.source === 'safety'), false);
  assert.equal(reads.mock.callCount(), 0);
  const enabled = await dashboard();
  const safety = enabled.requests.filter(r => r.source === 'safety');
  assert.equal(safety.length, 2);
  const stage2 = safety.find(r => r.model === 'sir_flash_lite');
  const stage3 = safety.find(r => r.model === 'severe_internal_risks_agy');
  assert.equal(stage2.safetyStage, 'stage2');
  assert.equal(stage2.trajectoryLength, 402);
  assert.equal(stage2.inputTokens, 101);
  assert.equal(stage2.safetyReason, 'unsupported_tool');
  assert.equal(stage2.safetyTool, 'example_tool');
  for (const event of safety) {
    assert.equal(event.estimated, true);
    for (const field of ['outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'cost', 'costUsd']) assert.equal(event[field], 0);
  }
  assert.equal(stage3.inputTokens, 200);
  assert.equal(stage3.parentFailed, true);
  assert.equal(stage2.status, 'error');
  assert.equal(stage2.httpStatus, 429);
  assert.equal(stage2.error, 'RESOURCE_EXHAUSTED (429)');
  assert.deepEqual(enabled.errors.find(r => r.id === stage2.id), stage2);
  assert.equal(enabled.totalRequests, off.totalRequests + 2);
  assert.equal(enabled.totalErrors, off.totalErrors + 1);
  assert.notEqual(enabled.dataVersion, off.dataVersion);
  assert.ok(reads.mock.callCount() > 0);
  reads.mock.resetCalls();
  assert.equal((await dashboard()).dataVersion, enabled.dataVersion);
  assert.equal(reads.mock.callCount(), 0);

  appendFileSync(log, line(call2));
  const appended = await dashboard();
  assert.notEqual(appended.dataVersion, enabled.dataVersion);
  assert.equal(appended.requests.filter(r => r.source === 'safety').length, 3);
  settings.includeSafetyMonitor = false;
  appendFileSync(log, line(call2));
  reads.mock.resetCalls();
  const disabled = await dashboard();
  assert.notEqual(disabled.dataVersion, appended.dataVersion);
  assert.equal(disabled.requests.some(r => r.source === 'safety'), false);
  assert.equal(reads.mock.callCount(), 0);

  settings.includeSafetyMonitor = true;
  const ssh = await startHost(t, {
    env, settings,
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh', sshHost: 'prod-box' } } }),
    options: { remoteTelemetry: {
      resolveConnection: host => ({ host, configFile: '' }),
      async dashboard() { return { requests: [], errors: [], days: [] }; },
      async close() {}
    } }
  });
  const sshDashboard = await ssh.rpc('dashboard');
  assert.equal(sshDashboard.isRemoteSsh, true, sshDashboard.error);
  assert.deepEqual(sshDashboard.requests, []);
  assert.equal(reads.mock.callCount(), 0);
});


test('previous account RPC permits only explicit recovery from a signed-out auth route', async t => {
  const account = { id: 'previous', email: 'previous@example.com' };
  const restored = [];
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  t.after(() => pending.resolve({ ok: true }));
  const location = { origin, pathname: '/c/loading' };
  let email = '';
  const { rpc } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    evaluate: ({ expression }) => runInNewContext(expression, {
      location, __agyNativeAdapter: { capabilities: () => ({ email }) }
    }),
    settings: { multiAccount: true },
    options: { accountsStore: {
      previousWorkingAccount: () => account,
      restorePreviousAccount(id) { restored.push(id); started.resolve(); return pending.promise; }
    } }
  });
  assert.deepEqual(await rpc('accounts.previousWorking'), { account: null });
  assert.equal((await rpc('accounts.restorePrevious', undefined, { accountId: account.id })).ok, false);
  location.pathname = '/onboarding';
  email = 'active@example.com';
  assert.deepEqual(await rpc('accounts.previousWorking'), { account: null });
  email = '';
  assert.deepEqual(await rpc('accounts.previousWorking'), { account });
  assert.deepEqual(restored, []);
  const first = rpc('accounts.restorePrevious', undefined, { accountId: account.id });
  await Promise.race([started.promise, first.then(result => assert.fail(JSON.stringify(result)))]);
  try {
    assert.match((await rpc('accounts.restorePrevious', undefined, { accountId: account.id })).error, /正在切换账号/);
  } finally {
    pending.resolve({ ok: true });
  }
  assert.equal((await first).ok, true);
  assert.deepEqual(restored, [account.id]);
});

test('sendHostReply keeps small replies inline, splits large replies on surrogate boundaries, and handles abort/errors', async () => {
  assert.equal(CDP_REPLY_CHUNK_CHARS, 4 * 1024 * 1024);

  const inlineCalls = [];
  const inlineRes = await sendHostReply(
    { send: async (method, params) => { inlineCalls.push({ method, params }); return { result: { value: false } }; } },
    7, 42, { ok: true, label: 'small' }, { chunkChars: 128 }
  );
  assert.deepEqual(inlineRes, { chunked: false, chunks: 1, aborted: false });
  assert.equal(inlineCalls.length, 1);
  assert.equal(inlineCalls[0].method, 'Runtime.evaluate');
  assert.equal(inlineCalls[0].params.contextId, 7);
  assert.equal(inlineCalls[0].params.expression, 'globalThis.__agyPowertoolsReceive?.(42,{"ok":true,"label":"small"})');

  const payload = { ok: true, text: '前缀中文🚀后缀内容', items: ['a', 'b', 'c'] };
  const serialized = JSON.stringify(payload);
  const emojiOffset = serialized.indexOf('\uD83D\uDE80');
  assert.ok(emojiOffset > 0);
  const splitInsideSurrogate = emojiOffset + 1;
  const receivedChunks = [];
  const chunkRes = await sendHostReply(
    {
      send: async (method, params) => {
        assert.equal(method, 'Runtime.evaluate');
        assert.equal(params.returnByValue, true);
        runInNewContext(params.expression, {
          __agyPowertoolsReceiveChunk: (id, index, total, chunk) => {
            receivedChunks.push({ id, index, total, chunk });
          }
        });
        return { result: { value: false } };
      }
    },
    9, 100, payload, { chunkChars: splitInsideSurrogate }
  );
  assert.equal(chunkRes.chunked, true);
  assert.equal(chunkRes.aborted, false);
  assert.equal(chunkRes.chunks, receivedChunks.length);
  assert.ok(receivedChunks.length >= 2);
  for (const part of receivedChunks) {
    assert.equal(part.id, 100);
    assert.equal(part.total, receivedChunks.length);
    const tail = part.chunk.charCodeAt(part.chunk.length - 1);
    const head = part.chunk.charCodeAt(0);
    assert.equal(tail >= 0xD800 && tail <= 0xDBFF, false);
    assert.equal(head >= 0xDC00 && head <= 0xDFFF, false);
  }
  assert.deepEqual(JSON.parse(receivedChunks.map(part => part.chunk).join('')), payload);

  const abortCalls = [];
  const abortRes = await sendHostReply(
    {
      send: async (_method, params) => {
        abortCalls.push(params.expression);
        return { result: { value: abortCalls.length === 2 ? 'abort' : 'ok' } };
      }
    },
    3, 101, { data: 'x'.repeat(80) }, { chunkChars: 16 }
  );
  assert.deepEqual(abortRes, { chunked: true, chunks: 2, aborted: true });
  assert.equal(abortCalls.length, 2);

  const failCalls = [];
  await assert.rejects(
    () => sendHostReply(
      {
        send: async (_method, params) => {
          failCalls.push(params.expression);
          if (failCalls.length === 2) throw new Error('cdp write failed');
          return { result: { value: 'ok' } };
        }
      },
      3, 102, { data: 'y'.repeat(80) }, { chunkChars: 16 }
    ),
    /cdp write failed/
  );
  assert.equal(failCalls.length, 3);
  assert.equal(failCalls[2], 'globalThis.__agyPowertoolsReceiveChunk?.(102,-1,0,"")');

  const circular = {};
  circular.self = circular;
  let fallbackReply;
  await sendHostReply(
    {
      send: async (_method, params) => {
        runInNewContext(params.expression, {
          __agyPowertoolsReceive: (_id, value) => { fallbackReply = value; }
        });
        return { result: { value: true } };
      }
    },
    3, 103, circular, { chunkChars: 256 }
  );
  assert.equal(typeof fallbackReply?.error, 'string');
  assert.ok(fallbackReply.error.length > 0);
});

test('dashboard RPC skips retransmitting row arrays when knownDataVersion matches and reloads on force or change', async t => {
  const app = mkdtempSync(join(tmpdir(), 'agy-dash-version-'));
  t.after(() => rmSync(app, { recursive: true, force: true }));
  const env = { ANTIGRAVITY_USER_DATA_DIR: app, ANTIGRAVITY_APP_DATA_DIR: app, HOME: app, USERPROFILE: app };
  let currentData = {
    accountEmails: ['raw-leak@example.com'],
    requests: [{ id: 'req-1', model: 'gemini-2.5-pro', timestampMs: 1_796_000_000_000, status: 'ok', inputTokens: 100, outputTokens: 50 }],
    errors: [{ id: 'err-1', model: 'gemini-2.5-pro', timestampMs: 1_796_000_000_100, status: 'error', error: 'boom' }],
    days: [{ day: '2026-12-05', requests: 1 }]
  };
  const { rpc } = await startHost(t, {
    env,
    settings: { includeCliUsage: false, includeSafetyMonitor: false },
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh', sshHost: 'version-box' } } }),
    options: {
      remoteTelemetry: {
        resolveConnection: host => ({ host, configFile: '' }),
        async dashboard() { return currentData; },
        async close() {}
      }
    }
  });

  const first = await rpc('dashboard', undefined, { force: false });
  assert.equal(Number.isInteger(first.dataVersion), true);
  assert.equal(first.unchanged, undefined);
  assert.equal(first.requests.length, 1);
  assert.equal(first.errors.length, 1);
  assert.equal(first.days.length, 1);
  assert.ok(Array.isArray(first.accountEmails));
  assert.equal(first.accountEmails.includes('raw-leak@example.com'), false);

  const second = await rpc('dashboard', undefined, { force: false, knownDataVersion: first.dataVersion });
  assert.equal(second.unchanged, true);
  assert.equal(second.dataVersion, first.dataVersion);
  assert.equal(second.totalRequests, first.totalRequests);
  assert.equal(second.totalErrors, first.totalErrors);
  for (const key of ['requests', 'errors', 'accountEmails', 'days']) {
    assert.equal(Object.hasOwn(second, key), false, `unchanged reply must omit ${key}`);
  }

  const forced = await rpc('dashboard', undefined, { force: true, knownDataVersion: first.dataVersion });
  assert.equal(forced.unchanged, undefined);
  assert.notEqual(forced.dataVersion, first.dataVersion);
  assert.equal(forced.requests.length, 1);
  assert.equal(forced.errors.length, 1);
  assert.equal(forced.days.length, 1);

  currentData = {
    requests: [
      ...currentData.requests,
      { id: 'req-2', model: 'gemini-2.5-pro', timestampMs: 1_796_000_001_000, status: 'ok', inputTokens: 20, outputTokens: 10 }
    ],
    errors: [],
    days: [{ day: '2026-12-05', requests: 2 }]
  };
  const updated = await rpc('dashboard', undefined, { force: false, knownDataVersion: forced.dataVersion });
  assert.notEqual(updated.dataVersion, forced.dataVersion);
  assert.equal(updated.unchanged, undefined);
  assert.equal(updated.requests.length, 2);
});

test('compactStateForRenderer strips turn tool payloads, bounds recent speed requests with true 1-based indices and cache hit fields, and summarizes retries', () => {
  const requests = Array.from({ length: 25 }, (_, i) => ({
    id: `req-${i + 1}`,
    model: 'Gemini 4 Neon (High)',
    timestampMs: 1_796_000_000_000 + i * 1000,
    inputTokens: 1000 + i * 10,
    cacheReadTokens: 4000 + i * 20,
    cacheHitPercent: 80,
    outputTokens: 100 + i,
    thinkingTokens: 10,
    ttftMs: 500,
    tps: i === 24 ? 0 : 40 + i,
    tpsMode: 'stream',
    tpsDurationMs: 2500,
    durationMs: 3000,
    ...(i === 2 ? { kind: 'compaction', role: 'compaction' } : {}),
    ...(i === 1 ? { retries: 2, retryErrors: ['stream idle timeout', '503 overloaded'] } : {}),
    ...(i === 10 ? { retries: 1, retryErrors: ['stream reading error: unexpected EOF'] } : {})
  }));
  const payload = {
    conversationId: 'conv-compact',
    turns: [{
      turnNumber: 1,
      stepIndexStart: 0,
      stepIndexEnd: 10,
      toolCalls: [{ id: 't1', outputPreview: 'A'.repeat(1600) }, { id: 't2', outputPreview: 'B'.repeat(1600) }],
      toolGroups: [{ groupKey: 'commands', groupLabel: '命令', items: [{ id: 't1', outputPreview: 'A'.repeat(1600) }] }]
    }],
    requests
  };
  const compact = compactStateForRenderer(payload);
  assert.equal(compact.turns[0].toolCallCount, 2);
  assert.equal(Object.hasOwn(compact.turns[0], 'toolCalls'), false);
  assert.equal(Object.hasOwn(compact.turns[0], 'toolGroups'), false);

  assert.equal(compact.requests.length, STATE_RECENT_SPEED_LIMIT);
  assert.equal(compact.requests[0].requestIndex, 11);
  assert.equal(compact.requests.at(-1).requestIndex, 24);
  assert.equal(compact.requests.at(-1).cacheHitPercent, 80);
  assert.equal(compact.requests.at(-1).inputTokens, 1230);
  assert.equal(compact.requests.at(-1).cacheReadTokens, 4460);
  assert.deepEqual(compact.requestSummary, {
    totalCount: 25,
    retryTotal: 3,
    streamStallCount: 2,
    latestRetrySamples: ['stream reading error: unexpected EOF', '503 overloaded', 'stream idle timeout'],
    lastRequestId: 'req-25',
    lastRequestTimestampMs: 1_796_000_024_000,
    lastRequestCacheHitPercent: 80,
    lastRequestInputTokens: 1240,
    lastRequestCacheReadTokens: 4480
  });
  assert.deepEqual(compactStateForRenderer(compact), compact, 'compactStateForRenderer must be idempotent');

  const withNullTimestamp = compactStateForRenderer({
    conversationId: 'conv-null-ts',
    requests: [
      { id: 'r-null-1', model: 'Gemini 4 Neon', timestampMs: null, inputTokens: 0, cacheReadTokens: 0, cacheHitPercent: 0, outputTokens: null, tps: 50, tpsDurationMs: 1000 },
      { id: 'r-null-2', model: 'Gemini 4 Neon', timestampMs: null, outputTokens: 0, tps: 0, error: 'stream idle timeout' }
    ]
  });
  assert.equal(Object.hasOwn(withNullTimestamp, 'turns'), false, 'omitted turns must stay omitted');
  assert.equal(withNullTimestamp.requests.length, 1);
  assert.equal(Object.hasOwn(withNullTimestamp.requests[0], 'timestampMs'), false, 'null timestampMs must not be coerced to 0');
  assert.equal(Object.hasOwn(withNullTimestamp.requests[0], 'outputTokens'), false, 'null outputTokens must not be coerced to 0');
  assert.equal(withNullTimestamp.requests[0].cacheHitPercent, 0);
  assert.equal(withNullTimestamp.requests[0].inputTokens, 0);
  assert.equal(withNullTimestamp.requestSummary.lastRequestTimestampMs, null);
  assert.equal(withNullTimestamp.requestSummary.streamStallCount, 1);
});

test('startNativeIntegration compacts state RPC replies and serves turn.toolDetails on demand for local and SSH windows', async t => {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-host-turn-tools-'));
  const previous = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDataDir;
  t.after(() => {
    if (previous === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = previous;
    rmSync(appDataDir, { recursive: true, force: true });
  });

  const cid = 'conv-lazy-tools';
  const logs = join(appDataDir, 'brain', cid, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(join(logs, 'transcript.jsonl'), [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-06T10:00:00Z', content: 'Check files' }),
    JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:01Z', content: '', tool_calls: [{ name: 'read_file', args: { Path: '/repo/README.md' } }] }),
    JSON.stringify({ step_index: 2, type: 'GENERIC', content: 'Created At: 2026-12-06T10:00:01Z\nCompleted At: 2026-12-06T10:00:02Z\nreadme text' }),
    JSON.stringify({ step_index: 3, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:03Z', content: 'Done' })
  ].join('\n') + '\n');

  const { rpc } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: {
      parseSessionData: (id, opts) => ({
        conversationId: id,
        turns: [{
          turnNumber: 1, stepIndexStart: 0, stepIndexEnd: 3, status: 'complete',
          toolCallCount: 1,
          toolCalls: opts?.includeToolDetails === false ? [] : [{ id: 't1' }],
          toolGroups: opts?.includeToolDetails === false ? [] : [{ groupKey: 'reads', items: [{ id: 't1' }] }]
        }],
        requests: [],
        errors: []
      })
    }
  });

  const stateRes = await rpc('state', undefined, { conversationId: cid });
  assert.equal(stateRes.turns[0].toolCallCount, 1);
  assert.equal(Object.hasOwn(stateRes.turns[0], 'toolCalls'), false);
  assert.equal(Object.hasOwn(stateRes.turns[0], 'toolGroups'), false);
  assert.equal(stateRes.requestSummary.totalCount, 0);

  const details = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: 0 });
  assert.equal(details.ok, true);
  assert.equal(details.toolCount, 1);
  assert.equal(details.toolGroups.length, 1);
  assert.equal(details.toolGroups[0].groupKey, 'reads');
  assert.match(details.toolGroups[0].items[0].outputPreview, /readme text/);

  const badId = await rpc('turn.toolDetails', undefined, { conversationId: '../bad', stepIndexStart: 0 });
  assert.match(badId.error, /无效的会话 ID/);
  const badStep = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: -5 });
  assert.match(badStep.error, /无效的轮次起始索引/);
  const nullStep = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: null });
  assert.match(nullStep.error, /无效的轮次起始索引/);
  const emptyStep = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: '' });
  assert.match(emptyStep.error, /无效的轮次起始索引/);
  const boolStep = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: false });
  assert.match(boolStep.error, /无效的轮次起始索引/);
  const floatStep = await rpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: 1.5 });
  assert.match(floatStep.error, /无效的轮次起始索引/);

  const remoteCalls = [];
  const remoteStateCalls = [];
  const { rpc: sshRpc } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh', sshHost: 'dev-box' } } }),
    options: {
      remoteTelemetry: {
        resolveConnection: host => ({ host, configFile: '' }),
        async state(host, params) {
          remoteStateCalls.push({ host, params });
          return {
            rev: 'rev-1',
            conversationId: params.conversationId,
            turns: [{ turnNumber: 1, stepIndexStart: 0, stepIndexEnd: 3, status: 'complete', toolCallCount: 1, toolCalls: [], toolGroups: [] }],
            requests: [{ id: 'ssh-r1', model: 'Gemini 4 Neon', timestampMs: 1_796_000_000_000, inputTokens: 100, cacheReadTokens: 400, outputTokens: 50, tps: 80, tpsDurationMs: 625 }],
            errors: []
          };
        },
        async turnToolDetails(host, params) {
          remoteCalls.push({ host, params });
          return { ok: true, conversationId: params.conversationId, stepIndexStart: params.stepIndexStart, toolCount: 2, toolGroups: [{ groupKey: 'commands', groupLabel: '命令', items: [] }] };
        },
        async close() {}
      }
    }
  });
  const sshState = await sshRpc('state', undefined, { conversationId: cid });
  assert.equal(remoteStateCalls.length, 1);
  assert.equal(remoteStateCalls[0].params.includeToolDetails, false);
  assert.equal(sshState.turns[0].toolCallCount, 1);
  assert.equal(Object.hasOwn(sshState.turns[0], 'toolCalls'), false);
  assert.equal(sshState.requestSummary.totalCount, 1);

  const sshDetails = await sshRpc('turn.toolDetails', undefined, { conversationId: cid, stepIndexStart: 0 });
  assert.equal(sshDetails.toolCount, 2);
  assert.deepEqual(remoteCalls, [{ host: { host: 'dev-box', configFile: '' }, params: { conversationId: cid, stepIndexStart: 0 } }]);
});

test('Issue #427: file.revealUri verifies local file existence and safety checks and blocks SSH or disabled menu', async t => {
  const { rpc, localFile } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });

  const valid = await rpc('file.revealUri', `${pathToFileURL(localFile).href}#L12`);
  assert.deepEqual(valid, {
    ok: true,
    path: localFile,
    uri: pathToFileURL(localFile).href
  });

  const missing = await rpc('file.revealUri', pathToFileURL(`${localFile}.missing`).href);
  assert.match(missing.error, /文件或文件夹不存在/);

  const badProto = await rpc('file.revealUri', 'https://example.com/file.txt');
  assert.match(badProto.error, /仅支持本地文件链接/);

  const publicIp = await rpc('file.revealUri', 'file://8.8.8.8/share/file.txt');
  assert.match(publicIp.error, /仅支持本机或局域网文件路径/);

  const { rpc: sshRpc } = await startHost(t, {
    platform: 'linux',
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh' } } })
  });
  assert.match((await sshRpc('file.revealUri')).error, /SSH/);

  const { rpc: disabledRpc } = await startHost(t, {
    settings: { fileContextMenu: false },
    evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });
  assert.match((await disabledRpc('file.revealUri')).error, /文件右键菜单已关闭/);
});

test('Issue #470: settings.set/reset/import broadcasts syncSettings to all Hub windows and updates Swarm new-document script', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-host-470-'));
  const portFile = join(dataDir, 'DevToolsActivePort');
  writeFileSync(portFile, '54999');
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, language: 'zh-CN', localizeHostUi: true }));
  const hub1Target = { id: 'hub-1', type: 'page', url: `${origin}/powertools`, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/hub-1' };
  const hub2Target = { id: 'hub-2', type: 'page', url: `${origin}/`, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/hub-2' };
  const swarmTarget = { id: 'swarm-1', type: 'iframe', url: 'plugin://swarm--swarm_board-1/index.html', title: 'Swarm', webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/swarm-1' };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => [hub1Target, hub2Target, swarmTarget] }));

  const receivers = new Map();
  const replies = new Map();
  const hub2Evals = [];
  const swarmEvals = [];
  const swarmAddedScripts = [];
  const swarmRemovedScripts = [];
  let scriptSeq = 0;
  let reqSeq = 0;

  const host = startNativeIntegration({
    dataDir,
    portFile,
    wsl: false,
    parseSessionData: () => ({}),
    onStatus() {},
    discover: async () => [],
    titleRenamer: { sync() {}, stop() {}, async pollOnce() { return { ok: true, renamed: 0 }; } },
    connect: async wsUrl => {
      const targetId = wsUrl.split('/').pop();
      let receive;
      return {
        socket: { addEventListener() {}, close() {} },
        onEvent(fn) { receive = fn; receivers.set(targetId, fn); },
        async send(method, params = {}) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: `frame-${targetId}` } } };
          if (method === 'Runtime.enable' && targetId.startsWith('hub')) {
            await receive({
              method: 'Runtime.executionContextCreated',
              params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: `frame-${targetId}` } } }
            });
          }
          if (method === 'Page.addScriptToEvaluateOnNewDocument') {
            const identifier = `${targetId}-script-${++scriptSeq}`;
            if (targetId === 'swarm-1') swarmAddedScripts.push({ identifier, source: params.source });
            return { identifier };
          }
          if (method === 'Page.removeScriptToEvaluateOnNewDocument') {
            if (targetId === 'swarm-1') swarmRemovedScripts.push(params.identifier);
            return {};
          }
          if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
            return { result: { value: { isHub: true, sshKind: '' } } };
          }
          if (method === 'Runtime.evaluate' && targetId === 'hub-1' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
            runInNewContext(params.expression, {
              __agyPowertoolsReceive: (id, value) => replies.set(id, JSON.parse(JSON.stringify(value)))
            });
          }
          if (method === 'Runtime.evaluate' && targetId === 'hub-2') hub2Evals.push(params.expression);
          if (method === 'Runtime.evaluate' && targetId === 'swarm-1') swarmEvals.push(params.expression);
          return { result: { value: false } };
        }
      };
    }
  });
  t.after(async () => {
    await host();
    rmSync(dataDir, { recursive: true, force: true });
  });
  await host.ready;

  const rpcHub1 = async (method, payload = {}) => {
    const id = ++reqSeq;
    await receivers.get('hub-1')({
      method: 'Runtime.bindingCalled',
      params: { name: '__agyPowertoolsHost', executionContextId: 1, payload: JSON.stringify({ ...payload, id, method }) }
    });
    return replies.get(id);
  };

  assert.equal(swarmAddedScripts.length, 1);
  const initialSwarmScriptId = swarmAddedScripts[0].identifier;
  assert.match(swarmAddedScripts[0].source, /globalThis\.__agyLocalization\?\.apply\("zh-CN",false\)/);

  // 1. settings.set updates hub-2 (on "/") via syncSettings AND replaces Swarm's Page.addScriptToEvaluateOnNewDocument
  hub2Evals.length = 0;
  swarmEvals.length = 0;
  await rpcHub1('settings.set', { settings: { language: 'zh-CN', localizeHostUi: false } });
  await new Promise(r => setTimeout(r, 20));

  assert.ok(
    hub2Evals.some(expr => expr.includes('globalThis.__agyPowertools?.syncSettings?.({"enabled":true,"language":"zh-CN","localizeHostUi":false})')),
    'Second Hub window on "/" must receive syncSettings broadcast'
  );
  assert.ok(
    swarmEvals.some(expr => expr.includes('globalThis.__agyLocalization?.apply("en",false)')),
    'Live Swarm target must apply English immediately'
  );
  assert.equal(swarmAddedScripts.length, 2, 'Swarm must register updated new-document script for reloads');
  assert.match(swarmAddedScripts[1].source, /"localizeHostUi":false/);
  assert.match(swarmAddedScripts[1].source, /globalThis\.__agyLocalization\?\.apply\("en",false\)/);
  assert.ok(swarmRemovedScripts.includes(initialSwarmScriptId), 'Stale Swarm new-document script must be removed');

  // 2. settings.reset restores localizeHostUi=true across hub-2 and Swarm's reload script
  hub2Evals.length = 0;
  const prevSwarmId = swarmAddedScripts[1].identifier;
  await rpcHub1('settings.reset');
  await new Promise(r => setTimeout(r, 20));
  const defaultLang = DEFAULT_SETTINGS.language;
  assert.ok(
    hub2Evals.some(expr => expr.includes(`globalThis.__agyPowertools?.syncSettings?.(${JSON.stringify({ enabled: true, language: defaultLang, localizeHostUi: true })})`)),
    'settings.reset must broadcast restored localizeHostUi=true to second Hub window'
  );
  assert.equal(swarmAddedScripts.length, 3);
  assert.match(swarmAddedScripts[2].source, new RegExp(`globalThis\\.__agyLocalization\\?\\.apply\\(${JSON.stringify(defaultLang)},false\\)`));
  assert.ok(swarmRemovedScripts.includes(prevSwarmId));

  // 3. settings.import with localizeHostUi=false broadcasts to hub-2 and updates Swarm's reload script
  hub2Evals.length = 0;
  const beforeImportSwarmId = swarmAddedScripts[2].identifier;
  await rpcHub1('settings.import', { payload: exportSettingsPayload({ language: 'ja', localizeHostUi: false }) });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(
    hub2Evals.some(expr => expr.includes('globalThis.__agyPowertools?.syncSettings?.({"enabled":true,"language":"ja","localizeHostUi":false})')),
    'settings.import must broadcast imported language + localizeHostUi to second Hub window'
  );
  assert.equal(swarmAddedScripts.length, 4);
  assert.match(swarmAddedScripts[3].source, /"localizeHostUi":false/);
  assert.match(swarmAddedScripts[3].source, /globalThis\.__agyLocalization\?\.apply\("en",false\)/);
  assert.ok(swarmRemovedScripts.includes(beforeImportSwarmId));
});

test('WSL revealUri validates before requesting host fallback and keeps SSH blocked', async t => {
  const options = { wsl: true };
  const { rpc, localFile } = await startHost(t, {
    platform: 'linux', options, evaluateProbe: () => ({ result: { value: { isHub: true } } })
  });
  const uri = pathToFileURL(localFile).href;
  assert.deepEqual(await rpc('file.revealUri', `${uri}:12:3`), { ok: true, path: localFile, uri: '' });
  assert.match((await rpc('file.revealUri', `${uri}.missing`)).error, /不存在/);
  const ssh = await startHost(t, {
    platform: 'linux', options, evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh' } } })
  });
  for (const method of ['file.revealUri', 'file.reveal']) assert.match((await ssh.rpc(method, uri)).error, /SSH/);
});

test('Issue #649: local window falls back to chunked fetchBundleFromPage when direct readLocalBundle fails', async t => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'agy-local-chunked-'));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));
  const localSource = `const LocalAlpha=1;const pad="${'a'.repeat(NATIVE_BUNDLE_CHUNK_CHARS - 20)}😀";function LocalBeta(){}`;
  const page = createPageBundleClient({ source: localSource, headers: { etag: '"local-v1"' } });
  let directAttempts = 0;
  let capturedOpts = null;
  const baseDiscover = createNativeDeclarationCache({
    directory: cacheDir,
    request: async () => {
      directAttempts += 1;
      throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:54999'), { code: 'ECONNREFUSED' });
    }
  });
  let discoveredNames = null;
  await startHost(t, {
    options: {
      wsl: false,
      connect: async () => ({
        socket: { addEventListener() {}, close() {} },
        onEvent() {},
        async send(method, params = {}) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
          if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
          if (method === 'Runtime.evaluate' && params.expression?.includes('const isHub=')) {
            return { result: { value: { ua: 'Antigravity/2.41.0', isHub: true, sshKind: '', sshHost: '', title: 'Antigravity' } } };
          }
          if (method === 'Runtime.evaluate' || method === 'Runtime.callFunctionOn' || method === 'Runtime.releaseObject') {
            return page.send(method, params);
          }
          return {};
        }
      }),
      discover: async (targetOrigin, opts) => {
        capturedOpts = opts;
        discoveredNames = await baseDiscover(targetOrigin, opts);
        return discoveredNames;
      }
    }
  });

  assert.equal(directAttempts, 1, 'local window still attempts direct request first');
  assert.equal(capturedOpts?.preferFallback, undefined, 'local window must not set preferFallback');
  assert.deepEqual([...discoveredNames], ['LocalAlpha', 'pad', 'LocalBeta']);

  const fetchEvalCalls = page.calls.filter(call => call.method === 'Runtime.evaluate' && call.params.expression?.startsWith('fetch('));
  assert.equal(fetchEvalCalls.length, 1);
  assert.equal(fetchEvalCalls[0].params.returnByValue, false, 'local window fallback must use chunked mode (returnByValue: false)');
  const chunkCalls = page.calls.filter(call => call.method === 'Runtime.callFunctionOn');
  assert.ok(chunkCalls.length >= 3, 'chunked fallback must read metadata + multiple chunks');
  assert.equal(page.state.released, 'bundle-object-1', 'chunked fallback must release the remote bundle object');
});

test('Issue #649: /health exposes debugPortReached and sanitized lastPollError across missing port, /json/list failure, zero targets, attach failure, and recovery', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-health-diag-'));
  const portFile = join(dir, 'DevToolsActivePort');
  const statuses = [];
  let mode = 'missing-port';
  let attachShouldFail = false;
  const hubTarget = { id: 'hub-1', type: 'page', title: 'Antigravity', url: origin, webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/hub-1' };
  const otherTarget = { id: 'other-1', type: 'page', title: 'Blank Page', url: 'http://127.0.0.1:54999/blank', webSocketDebuggerUrl: 'ws://127.0.0.1:54999/devtools/page/other-1' };

  t.mock.method(globalThis, 'fetch', async () => {
    if (mode === 'refused') {
      throw Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:54999'), { code: 'ECONNREFUSED' })
      });
    }
    if (mode === 'http-503') {
      return { ok: false, status: 503, json: async () => [] };
    }
    if (mode === 'zero-targets') {
      return { ok: true, json: async () => [otherTarget] };
    }
    return { ok: true, json: async () => [hubTarget] };
  });

  const host = startNativeIntegration({
    dataDir: dir,
    portFile,
    wsl: false,
    env: {},
    settings: { get: () => ({ ...DEFAULT_SETTINGS, enabled: true }) },
    parseSessionData: () => ({}),
    onStatus: msg => statuses.push(msg),
    discover: async () => [],
    connect: async () => {
      if (attachShouldFail) {
        throw new Error(`CDP attach failed for ws://127.0.0.1:54999/devtools/page/hub-1?token=secret123 at ${portFile}`);
      }
      return {
        socket: { addEventListener() {}, close() {} },
        onEvent() {},
        async send(method, params = {}) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
          if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
          if (method === 'Runtime.evaluate' && params.expression?.includes('const isHub=')) {
            return { result: { value: { ua: 'Antigravity/2.41.0', isHub: true, title: 'Antigravity', sshHost: '', sshKind: '' } } };
          }
          return { result: { value: true } };
        }
      };
    }
  });
  t.after(async () => {
    await host();
    rmSync(dir, { recursive: true, force: true });
  });

  // 1. Missing DevToolsActivePort -> debugPortReached: false, sanitized ENOENT without local path, deduplicated log
  await host.ready;
  let health = await host.health();
  assert.equal(health.connected, false);
  assert.equal(health.debugPortReached, false);
  assert.match(health.lastPollError, /ENOENT/);
  assert.ok(!health.lastPollError.includes(dir), 'lastPollError must not leak local filesystem paths');
  const statusCountAfterFirstMissing = statuses.length;
  await host.check();
  assert.equal(statuses.length, statusCountAfterFirstMissing, 'identical poll failures must be deduplicated in logs');

  // 2. /json/list ECONNREFUSED -> debugPortReached: false, sanitized ECONNREFUSED
  writeFileSync(portFile, '54999\n');
  mode = 'refused';
  await host.check();
  health = await host.health();
  assert.equal(health.connected, false);
  assert.equal(health.debugPortReached, false);
  assert.match(health.lastPollError, /ECONNREFUSED/);
  assert.ok(statuses.some(s => s.includes('ECONNREFUSED')), 'discovery failure detail must be logged');

  // 3. /json/list HTTP 503 -> debugPortReached: false, sanitized HTTP status
  mode = 'http-503';
  await host.check();
  health = await host.health();
  assert.equal(health.connected, false);
  assert.equal(health.debugPortReached, false);
  assert.match(health.lastPollError, /503/);

  // 4. Zero matched targets -> debugPortReached: true, lastPollError cleared to null
  mode = 'zero-targets';
  await host.check();
  health = await host.health();
  assert.equal(health.connected, false);
  assert.equal(health.debugPortReached, true);
  assert.equal(health.lastPollError, null);
  assert.deepEqual(health.pageTargets, [{ title: 'Blank Page', matched: false }]);

  // 5. attach() failure -> debugPortReached: true, connected: false, sanitized lastPollError
  mode = 'hub';
  attachShouldFail = true;
  await host.check();
  health = await host.health();
  assert.equal(health.connected, false);
  assert.equal(health.debugPortReached, true);
  assert.match(health.lastPollError, /CDP attach failed/);
  assert.ok(!health.lastPollError.includes('secret123'), 'URL query tokens must be stripped from lastPollError');
  assert.ok(!health.lastPollError.includes(dir), 'local paths must be stripped from lastPollError');

  // 6. Connected -> debugPortReached: true, connected: true, lastPollError cleared to null
  attachShouldFail = false;
  await host.check();
  health = await host.health();
  assert.equal(health.connected, true);
  assert.equal(health.debugPortReached, true);
  assert.equal(health.lastPollError, null);
});

test('Issue #649: sanitizePollError strips query tokens, secrets, and paths while preserving error codes', () => {
  assert.equal(
    sanitizePollError(Object.assign(new Error("ENOENT: no such file or directory, open '/Users/alice/Library/Application Support/Antigravity/DevToolsActivePort'"), { code: 'ENOENT' })),
    'ENOENT: no such file or directory'
  );
  const agg = Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new AggregateError([Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:9222'), { code: 'ECONNREFUSED' })], ''), { code: 'ECONNREFUSED' })
  });
  assert.equal(sanitizePollError(agg), 'connect ECONNREFUSED 127.0.0.1:9222');
  const leaky = new Error('Proxy error http://user:pass@127.0.0.1:7890/json/list?token=mysecret&key=123 at C:\\Users\\alice\\app\\file.txt');
  const clean = sanitizePollError(leaky);
  assert.ok(!clean.includes('user:pass'));
  assert.ok(!clean.includes('mysecret'));
  assert.ok(!clean.includes('C:\\Users\\alice'));
});

test('Issue #649: leaked NODE_OPTIONS=--use-env-proxy / NODE_USE_ENV_PROXY=1 emits one-time sanitized warning and bypasses proxy on loopback /json/list', async t => {
  assert.deepEqual(detectLeakedEnvProxyConfig({}), []);
  assert.deepEqual(detectLeakedEnvProxyConfig({ NODE_USE_ENV_PROXY: '0', NODE_OPTIONS: '--max-old-space-size=4096' }), []);
  assert.deepEqual(detectLeakedEnvProxyConfig({ NODE_OPTIONS: '--max-old-space-size=4096 --use-env-proxy' }), ['NODE_OPTIONS=--use-env-proxy']);
  assert.deepEqual(detectLeakedEnvProxyConfig({ NODE_USE_ENV_PROXY: '1', NODE_OPTIONS: '--use-env-proxy --title=secret' }), ['NODE_OPTIONS=--use-env-proxy', 'NODE_USE_ENV_PROXY=1']);

  const dir = mkdtempSync(join(tmpdir(), 'agy-env-proxy-guard-'));
  const portFile = join(dir, 'DevToolsActivePort');
  const server = createServer((req, res) => {
    if (req.url === '/json/list') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify([]));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  writeFileSync(portFile, `${port}\n`);

  const statuses = [];
  // Simulate globalThis.fetch failing because leaked env proxy intercepted 127.0.0.1
  t.mock.method(globalThis, 'fetch', async () => {
    throw Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' })
    });
  });

  const host = startNativeIntegration({
    dataDir: dir,
    portFile,
    wsl: false,
    env: {
      NODE_USE_ENV_PROXY: '1',
      NODE_OPTIONS: '--use-env-proxy --secret-flag=supersecret',
      HTTP_PROXY: 'http://user:pass@127.0.0.1:1'
    },
    settings: { get: () => ({ ...DEFAULT_SETTINGS, enabled: true }) },
    parseSessionData: () => ({}),
    onStatus: msg => statuses.push(msg),
    discover: async () => []
  });
  t.after(async () => {
    await host();
    await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });

  await host.ready;
  await host.check();
  const warnings = statuses.filter(msg => msg.includes('NODE_USE_ENV_PROXY=1') && msg.includes('NODE_OPTIONS=--use-env-proxy'));
  assert.equal(warnings.length, 1, 'env proxy diagnostic warning must be emitted exactly once at startup');
  assert.ok(!warnings[0].includes('supersecret'), 'warning must not leak raw NODE_OPTIONS values');
  assert.ok(!warnings[0].includes('user:pass'), 'warning must not leak proxy credentials');

  const health = await host.health();
  assert.equal(health.debugPortReached, true, 'direct loopback fallback must reach /json/list when leaked env proxy breaks fetch');
  assert.equal(health.lastPollError, null);
});

test('nativeSource omits eager calendar-vendor.js and calendar.ensureLoaded lazy-loads it into the page', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-calendar-lazy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = nativeSource(origin, [], { dataDir: dir, settingsObj: { ...DEFAULT_SETTINGS, enabled: true } });
  assert.equal(source.includes('globalThis.__agyLoadCalendar=()=>{'), false, 'eager bundle must not include calendar-vendor.js');
  assert.equal(source.includes('DateRangeCalendar:()=>'), false, 'eager bundle must not include calendar-vendor.js module');
  assert.equal(source.includes('ensureCalendarLoaded'), true, 'native-ui must pass ensureCalendarLoaded to panels');

  const panelSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(panelSrc, /env\.ensureCalendarLoaded\(\)/);
  assert.match(panelSrc, /open&&calendarReady\?globalThis\.__agyLoadCalendar/);

  const hostSrc = readFileSync(new URL('../lib/native-host.mjs', import.meta.url), 'utf8');
  assert.match(hostSrc, /request\.method === 'calendar\.ensureLoaded'/);
});

test('quota observe uses streaming quotaRequestSource and dashboardResponses avoids retaining compact rows', () => {
  const hostSrc = readFileSync(new URL('../lib/native-host.mjs', import.meta.url), 'utf8');
  assert.match(hostSrc, /usageSync\.quotaRequestSource\(/);
  assert.doesNotMatch(hostSrc, /cached\.compactRequests\s*=/);
  assert.doesNotMatch(hostSrc, /cached\.compactErrors\s*=/);
  assert.match(hostSrc, /scheduleDashboardResponseIdleEvict\(\)/);
  assert.match(hostSrc, /cachedBootBundle\s*=\s*null/);
});

test('nativeSource omits eager native-panels.js and panels.ensureLoaded lazy-loads it even when disabled', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-panels-lazy-'));
  const portFile = join(dir, 'port');
  const fetchBefore = globalThis.fetch;
  let stop;
  let receiveEvent;
  let lastReply = null;
  let evaluatedPanels = false;
  t.after(async () => {
    await stop?.();
    globalThis.fetch = fetchBefore;
    rmSync(dir, { recursive: true, force: true });
  });

  const source = nativeSource(origin, [], { dataDir: dir, settingsObj: { ...DEFAULT_SETTINGS, enabled: true } });
  assert.equal(source.includes('globalThis.__agyPanels = function createPanels'), false, 'eager bundle must omit native-panels.js');
  assert.equal(source.includes('ensurePanelsLoaded'), true, 'native-ui must include ensurePanelsLoaded');

  // Verify native-panels.js resolves all 16 native component aliases from env.bindings
  // when evaluated outside nativeSource's closure (zero global alias variables).
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  const stubComp = name => () => ({ type: name });
  const stubBindings = Object.fromEntries(
    ['HC', 'IC', 'JC', 'Uy', 'XP', 'UP', 'TP', 'VP', 'dq', 'k0', 'Sy', 'kT', 'lT', 'mT', 'nT', 'Wz'].map(k => [k, stubComp(k)])
  );
  const isolatedCtx = {
    React: { createElement: (t, p, ...c) => ({ t, p, c }), useState: v => [v, () => {}], useEffect: () => {}, useMemo: f => f(), useRef: v => ({ current: v }), useCallback: f => f, useId: () => 'id', Fragment: Symbol('F') },
    document: { head: { append() {}, appendChild() {} }, createElement: () => ({ dataset: {}, setAttribute() {}, remove() {}, textContent: '' }), body: {} },
    location: { pathname: '/' },
    window: { addEventListener() {}, removeEventListener() {} },
    globalThis: null
  };
  isolatedCtx.globalThis = isolatedCtx;
  runInNewContext(panelsSrc, isolatedCtx);
  const createdPanels = isolatedCtx.__agyPanels({
    bindings: stubBindings,
    t: s => s,
    options: () => ({ language: 'zh-CN' }),
    accounts: () => null,
    dashboard: () => null,
    adapter: {}
  });
  assert.equal(typeof createdPanels?.Sidebar, 'function');
  assert.equal(typeof createdPanels?.Page, 'function');
  // Actually invoke Sidebar to confirm dq alias resolves without ReferenceError
  const sidebarTree = createdPanels.Sidebar({});
  assert.ok(sidebarTree);

  const hostSrc = readFileSync(new URL('../lib/native-host.mjs', import.meta.url), 'utf8');
  assert.match(hostSrc, /panelsDigest/);
  assert.match(hostSrc, /request\.method === 'panels\.ensureLoaded'/);
  assert.doesNotMatch(hostSrc, /loadNativeBundle\._panelsCode/);
  assert.doesNotMatch(hostSrc, /loadNativeBundle\._calendarVendorCode/);
  assert.match(hostSrc, /pendingWakeDelayMs/);
  assert.match(hostSrc, /request\.method === 'mods\.list'/);
  assert.match(hostSrc, /import\('\.\/codex-bridge\.mjs'\)/);
  assert.match(hostSrc, /import\('\.\/webdav-sync\.mjs'\)/);
  assert.match(hostSrc, /import\('\.\/proxy-detect\.mjs'\)/);
  assert.match(hostSrc, /import\('\.\/office-preview\.mjs'\)/);
  assert.match(hostSrc, /import\('\.\/wsl\.mjs'\)/);
  assert.match(hostSrc, /import\('\.\/companion-mods\.mjs'\)/);

  writeFileSync(portFile, '12399\n');
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...DEFAULT_SETTINGS, enabled: false }));
  globalThis.fetch = async () => ({ json: async () => [{ id: 'w1', type: 'page', title: 'Antigravity', url: origin + '/c/a', webSocketDebuggerUrl: 'ws://127.0.0.1:12399/devtools/page/a' }] });
  stop = startNativeIntegration({
    portFile,
    dataDir: dir,
    platform: 'darwin',
    home: dir,
    parseSessionData: () => ({}),
    onStatus: () => {},
    discover: async () => [],
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(cb) { receiveEvent = cb; },
      async send(method, params) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
        if (method === 'Runtime.evaluate' && params?.expression?.includes('globalThis.__agyPanels = function createPanels')) {
          evaluatedPanels = true;
          return { result: { value: true } };
        }
        if (method === 'Runtime.evaluate' && params?.expression?.includes('navigator.userAgent')) return { result: { value: { isHub: true } } };
        if (params?.expression?.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          runInNewContext(params.expression, { __agyPowertoolsReceive: (_id, data) => { lastReply = JSON.parse(JSON.stringify(data)); } });
        }
        return { result: { value: false } };
      }
    })
  });
  await stop.ready;
  await receiveEvent({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
  await receiveEvent({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 1, payload: JSON.stringify({ id: 7, method: 'panels.ensureLoaded' }) } });
  assert.equal(lastReply?.ok, true, 'panels.ensureLoaded must succeed even when disabled');
  assert.equal(evaluatedPanels, true);
});

test('#835 native host attaches local externalRuntimeBusy to state replies and defers automatic update.install', async t => {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-host-835-'));
  const previous = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDataDir;
  t.after(() => {
    if (previous === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = previous;
    rmSync(appDataDir, { recursive: true, force: true });
  });
  const conversationId = 'conv-835';
  const logs = join(appDataDir, 'brain', conversationId, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(join(logs, 'transcript.jsonl'), '{}\n');

  const installCalls = [];
  const { rpc, dataDir } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: {
      settings: { get: () => ({ enabled: true, autoCheckUpdates: true, autoInstallUpdates: true, updateChannel: 'stable' }) },
      parseSessionData: id => ({ conversationId: id, requests: [] }),
      installUpdate: async opts => {
        installCalls.push(opts);
        return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
      }
    }
  });

  const workerFile = join(dataDir, 'external-workers', 'live-status', 'codex_host_835.json');
  const writeWorker = status => {
    mkdirSync(join(dataDir, 'external-workers', 'live-status'), { recursive: true });
    writeFileSync(workerFile, JSON.stringify({
      updatedAt: Date.now(),
      record: status === 'running'
        ? { sessionId: 'codex_host_835', runId: 'run_h1', status: 'running', pid: process.pid, startedAt: Date.now() - 1000, updatedAt: Date.now() }
        : { sessionId: 'codex_host_835', runId: 'run_h1', status: 'completed', finishedAt: Date.now(), updatedAt: Date.now() }
    }));
  };

  // 1. 活跃子代理存在时，自动安装被拒绝并返回 external-workers-active，state 也附带 externalRuntimeBusy: true。
  writeWorker('running');
  const deferred = await rpc('update.install', undefined, {
    version: '2.99.0',
    automatic: true,
    attemptId: 'attempt-835-1',
    channel: 'stable'
  });
  assert.deepEqual(deferred, { status: 'skipped', reason: 'external-workers-active' });
  assert.equal(installCalls.length, 0);

  const busyState = await rpc('state', undefined, { conversationId });
  assert.equal(busyState.externalRuntimeBusy, true);
  const unchangedBusy = await rpc('state', undefined, { conversationId, knownRev: busyState.stateRev });
  assert.equal(unchangedBusy.unchanged, true);
  assert.equal(unchangedBusy.externalRuntimeBusy, true);

  // 2. 手动更新（无 automatic）在有活跃子代理时不受阻塞且不传 automatic。
  const manual = await rpc('update.install', undefined, { version: '2.99.0' });
  assert.equal(manual.status, 'preparing');
  assert.equal(installCalls.length, 1);
  assert.equal(installCalls[0].automatic, undefined);

  // 3. 子代理完成后，实时检测立即放行自动更新并透传 automatic: true，同时刷新缓存后的 state 返回 false。
  writeWorker('completed');
  const auto = await rpc('update.install', undefined, {
    version: '2.99.0',
    automatic: true,
    attemptId: 'attempt-835-2',
    channel: 'stable'
  });
  assert.equal(auto.status, 'preparing');
  assert.equal(installCalls.length, 2);
  assert.equal(installCalls[1].automatic, true);

  const idleState = await rpc('state', undefined, { conversationId, knownRev: busyState.stateRev });
  assert.equal(idleState.externalRuntimeBusy, undefined);
});

test('quota.removeSnapshot removes persisted offline record without touching history or other accounts, and guards unresolved SSH windows', async t => {
  const { rpc } = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true } } }),
    options: { settings: { get: () => ({ enabled: true }) } }
  });
  const resetTimeMs = Date.now() + 86_400_000;
  const groups = [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs }] }];
  await rpc('quota.observe', undefined, { accountKey: 'offline@example.com', groups });
  await rpc('quota.observe', undefined, { accountKey: 'keep@example.com', groups });
  assert.deepEqual(Object.keys((await rpc('quota.history', undefined, {})).snapshots).sort(), ['keep@example.com', 'offline@example.com']);
  const missing = await rpc('quota.removeSnapshot', undefined, { accountKey: 'nobody@example.com' });
  assert.equal(missing.removed, false);
  const removed = await rpc('quota.removeSnapshot', undefined, { accountKey: 'offline@example.com' });
  assert.equal(removed.removed, true);
  assert.deepEqual(Object.keys(removed.snapshots), ['keep@example.com']);
  const after = await rpc('quota.history', undefined, {});
  assert.deepEqual(Object.keys(after.snapshots), ['keep@example.com']);
  assert.ok(after.history['offline@example.com']?.['gemini-weekly'], 'cycle burn history must be preserved');

  // Unresolved SSH window rejects instead of mutating local snapshots
  const sshHost = await startHost(t, {
    evaluateProbe: () => ({ result: { value: { isHub: true, sshKind: 'ssh', sshHost: '' } } }),
    options: { settings: { get: () => ({ enabled: true }) } }
  });
  const sshRes = await sshHost.rpc('quota.removeSnapshot', undefined, { accountKey: 'keep@example.com' });
  assert.match(sshRes.error, /SSH/);
});
