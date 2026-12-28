import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { connectCdp, declaredNativeNames } from '../lib/native-host.mjs';
import { createNativeDeclarationCache } from '../lib/native-cache.mjs';
import { exportClosedBundleScope, installClosedBundleHooks } from '../lib/native-scope-bridge.mjs';

const bindingsSource = readFileSync(new URL('../lib/native-bindings.js', import.meta.url), 'utf8');

async function launchInspectChild(script) {
  const readyMessage = '__agy_inspector_fixture_ready__';
  const child = spawn(process.execPath, ['--inspect=0', '-e', `${script}\nconsole.log(${JSON.stringify(readyMessage)});`], {
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    let stdout = '';
    let url;
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error(`Timed out waiting for inspector fixture: ${stderr}`));
    }, 10000);
    const finish = () => {
      if (!url || !stdout.includes(readyMessage)) return;
      clearTimeout(timer);
      resolve(url);
    };
    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
      url = stderr.match(/ws:\/\/127\.0\.0\.1:\d+\/[^\s]+(?=\s)/)?.[0];
      finish();
    });
    child.stdout.on('data', chunk => { stdout += chunk.toString(); finish(); });
    child.on('exit', code => {
      clearTimeout(timer);
      reject(new Error(`Inspector child exited (${code}): ${stderr}`));
    });
  });
  const client = await connectCdp(wsUrl);
  return {
    client,
    close() {
      try { client.socket.close(); } catch {}
      try { child.kill(); } catch {}
    }
  };
}

test('Antigravity 2.39.0 Closure-IIFE bridge: exports closure bindings, resolves all signatures, hooks 4 IIFE functions, and survives hot-reload', async t => {
  const childScript = `
    globalThis.React = { forwardRef: fn => ({ $$typeof: Symbol.for('react.forward_ref'), render: fn }), memo: fn => ({ $$typeof: Symbol.for('react.memo'), type: fn }) };
    globalThis.ReactDOM = { createRoot: () => ({ render() {}, unmount() {} }) };
    ${bindingsSource}

    // Exact Closure-Compiler wrapped IIFE matching Antigravity 2.39.0 main.js
    (function(){'use strict';
      var M = { CascadeConfigSchema: { typeName: 'CascadeConfig' }, CheckpointConfigSchema: { typeName: 'CheckpointConfig' } };
      var M_alias = M; // verify schema identity deduplication
      var ag = { ConversationAnnotationsSchema: { typeName: 'ConversationAnnotations' } };
      function hd(schema, base) { return { ...base, cloned: schema.typeName }; }
      function Dc(schema, init) { var d = Object.create({}); d.$typeName=schema.typeName; var m = schema.members; var o = 'oneof'; return { ...init, $typeName: d.$typeName, _m: m, _o: o }; }
      function kS({defaultOpen:a,matchTriggerWidth:b,disableMobileSheet:c}) { return [a, b, c]; }
      function lS({asChild:a}) { var x = {startDragTracking:1,cls:'popover-trigger-element'}; return [a, x]; }
      function mS({arrowNavigable:a,matchTriggerWidth:b,collisionAvoidance:c}) { return [a, b, c]; }
      function nS({asChild:a}) { var x = {isMobile:1,setIsOpen:1}; return [a, x]; }
      var jS = globalThis.React.forwardRef(({tooltipPlace:a,secondaryAction:b}) => ({cls:'main-row-trigger',a,b}));
      var $G = globalThis.React.forwardRef(({paddingClassName:a,asChild:b}) => ({computedAriaLabel:a,b}));
      var GT = ({onCheckedChange:a}) => ({role:"switch",'aria-describedby':a});
      var DT = ({label:a,rightElement:b,extraContent:c,descriptionId:d}) => [a, b, c, d];
      var CT = ({children:a}) => ({className:"agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border",a});
      var ET = ({headerRight:a,defaultCollapsed:b,forceExpanded:c}) => [a, b, c];
      var ky = ({name:a}) => ({className:'google-symbols',icon:'Icon',a});
      var y2 = ({trigger:a,triggerVisible:b,onCollapseComplete:c,defaultExpanded:d}) => [a, b, c, d];
      var YG = globalThis.React.memo(() => null); YG.displayName = 'CompactTooltipBaseUi';
      function MK({ownsHighlight:a,onHighlightExit:b,onSearchQueryChange:c}) { return [a, b, c]; }
      function NK({asChild:a,openOnHover:b,closeDelay:c}) { return ["data-no-drag", a, b, c]; }
      function OK({collisionBoundary:a,pad:b,alignOffset:c,keepMounted:d}) { return [a, b, c, d]; }
      function PK({highlighted:a,selected:b,action:c,description:d,managedHighlight:f}) { return [a, b, c, d, f]; }
      function IM(a) { return a?.sourceTrajectoryStepInfo?.stepIndex ?? -1; }
      function hid(a) {
        var b = a.config, c = a.modelConfigOverride; a = a.lookupCustomModelInfo;
        if (!c) return b;
        b=hd(M.CascadeConfigSchema,b);
        b.customModelInfoOverride=a;
        b.checkpointConfig=void 0;
        return b;
      }
      function xsd(a) {
        var {getStepRendererConfig:g,hasBeenCollapsed:k} = a;
        return {leadingSteps:[],body:{type:'collapsible',g,k}};
      }
      function VId(a,{onRenameClick:b,onRestoreClick:c,onCreateGroup:d}) {
        return [{ id: 'native-item', a, b, c, d }];
      }
      function m5c(args) {
        var x = args?.onlyShowFirstFewConvos;
        return [{ type: 'show-more', id: 'show-more-1', label: 'See all (5)', x }];
      }
      function Wu(a, b) {
        b = typeof b === 'string' ? JSON.parse(b) : b;
        a._dirtyElements=1; a._dirtyLeaves=1; a._parsed=!0;
        return b;
      }
      var rz = (a) => JSON.stringify({version:1,mode:'singleParagraph',type:"root",a});
      function Lwa(path) { return function(opts) { return { path, opts }; }; }

      // Capture all symbols in a closure so V8 allocates them in the IIFE context (just like main.js components do)
      function __appRoot() {
        return [M, M_alias, ag, hd, Dc, kS, lS, mS, nS, jS, $G, GT, DT, CT, ET, ky, y2, YG, MK, NK, OK, PK, IM, hid, xsd, VId, m5c, Wu, rz];
      }
      globalThis.createFileRoute = Lwa;
      globalThis.__callInternalHooks = function() {
        return {
          resolved: hid({ config: { base: 1 }, modelConfigOverride: { ok: 1 } }),
          segment: xsd({ getStepRendererConfig: 1, hasBeenCollapsed: false }),
          menu: VId('conv-1', { onRenameClick: 1, onRestoreClick: 1, onCreateGroup: 1 }),
          sidebar: m5c({ onlyShowFirstFewConvos: {} }),
          appRootLen: __appRoot().length
        };
      };
    }).call(this);
    setInterval(() => {}, 10000);
  `;

  const harness = await launchInspectChild(childScript);
  t.after(() => harness.close());
  const { client } = harness;

  // 1. Without bridging, __agyResolveNativeBindings fails (reproducing Antigravity 2.39.0 outage)
  const beforeRes = await client.send('Runtime.evaluate', {
    expression: `(() => { try { __agyResolveNativeBindings(['kS','hid','VId']); return 'OK'; } catch (e) { return e.message; } })()`,
    returnByValue: true
  });
  assert.match(beforeRes.result.value, /^Antigravity compatibility:/);
  assert.match(beforeRes.result.value, /HC \(missing\)/);

  // 2. exportClosedBundleScope with declaredNames uses the Node-24-safe callFrame fast path and ignores reserved keywords
  const extractedNames = declaredNativeNames(childScript);
  assert.ok(extractedNames.includes('kS') && extractedNames.includes('hid') && extractedNames.includes('VId') && extractedNames.includes('m5c') && extractedNames.includes('hd'));
  const exported = await exportClosedBundleScope(client, { declaredNames: [...extractedNames, 'return', 'if', 'class', '__agyInternal'] });
  assert.equal(exported.ok, true);
  assert.equal(exported.mode, 'scopes');
  assert.ok(exported.exported >= 25, `expected >=25 exported bindings, got ${exported.exported}`);

  // Also verify empty-declaredNames fallback path (Runtime.getProperties [[Scopes]])
  const fallbackExported = await exportClosedBundleScope(client);
  assert.equal(fallbackExported.ok, true);
  assert.equal(fallbackExported.mode, 'scopes');
  assert.ok(fallbackExported.exported >= 25, `expected >=25 fallback exported bindings, got ${fallbackExported.exported}`);

  // Re-run callFrame path so __agyScopeExports comes from primary production path before resolving
  const primaryExported = await exportClosedBundleScope(client, { declaredNames: extractedNames });
  assert.equal(primaryExported.ok, true);
  assert.equal(primaryExported.mode, 'scopes');

  // 3. __agyResolveNativeBindings now succeeds with ZERO missing symbols
  const resolvedRes = await client.send('Runtime.evaluate', {
    expression: `(() => {
      const r = __agyResolveNativeBindings([]);
      return { names: r.names, hasI: Boolean(r.bindings.I?.CascadeConfigSchema), hasYF: Boolean(r.bindings.YF?.ConversationAnnotationsSchema), hasClone: typeof r.bindings.tc === 'function' };
    })()`,
    returnByValue: true
  });
  assert.equal(resolvedRes.exceptionDetails, undefined, resolvedRes.exceptionDetails?.exception?.description || resolvedRes.exceptionDetails?.text);
  const resolved = resolvedRes.result.value;
  assert.equal(resolved.hasI, true);
  assert.equal(resolved.hasYF, true);
  assert.equal(resolved.hasClone, true);
  assert.equal(resolved.names.resolve, 'hid');
  assert.equal(resolved.names.segment, 'xsd');
  assert.equal(resolved.names.menu, 'VId');
  assert.equal(resolved.names.sidebarItems, 'm5c');
  assert.equal(resolved.names.tc, 'hd');

  // 4. installClosedBundleHooks installs trampolines into the 'use strict' IIFE closure
  const hookNames = [resolved.names.resolve, resolved.names.segment, resolved.names.menu, resolved.names.sidebarItems];
  const hookRes = await installClosedBundleHooks(client, hookNames);
  assert.equal(hookRes.ok, true);
  assert.deepEqual(hookRes.hooked.sort(), ['VId', 'hid', 'm5c', 'xsd']);
  assert.deepEqual(hookRes.failed, []);

  // Delete temporary __agyScopeExports just like boot() does after finishing
  await client.send('Runtime.evaluate', { expression: 'delete globalThis.__agyScopeExports;' });

  // 5. Mutating globalThis.__agyScopeHooks intercepts calls originating INSIDE the closed IIFE!
  const hookedCall = await client.send('Runtime.evaluate', {
    expression: `(() => {
      const origHid = globalThis.__agyScopeHooks.hid;
      globalThis.__agyScopeHooks.hid = arg => ({ ...origHid(arg), hookedByPowertools: true });
      const origVId = globalThis.__agyScopeHooks.VId;
      globalThis.__agyScopeHooks.VId = (id, opts) => [...origVId(id, opts), { id: 'agy-export-md' }];
      const origM5c = globalThis.__agyScopeHooks.m5c;
      globalThis.__agyScopeHooks.m5c = args => [...origM5c(args), { type: 'custom-limit' }];
      const origXsd = globalThis.__agyScopeHooks.xsd;
      globalThis.__agyScopeHooks.xsd = arg => ({ ...origXsd(arg), body: { type: 'inline' } });
      return globalThis.__callInternalHooks();
    })()`,
    returnByValue: true
  });
  assert.equal(hookedCall.result.value.resolved.hookedByPowertools, true);
  assert.equal(hookedCall.result.value.segment.body.type, 'inline');
  assert.equal(hookedCall.result.value.menu.at(-1).id, 'agy-export-md');
  assert.equal(hookedCall.result.value.sidebar.at(-1).type, 'custom-limit');

  // 6. Hot-reload / re-attach on the SAME window reuses originals (never fooled by trampolines) & reuses trampolines without re-pausing!
  const reExport = await exportClosedBundleScope(client, { declaredNames: extractedNames });
  assert.equal(reExport.ok, true);
  assert.equal(reExport.mode, 'scopes');
  const reResolve = await client.send('Runtime.evaluate', {
    expression: `(() => __agyResolveNativeBindings([]).names)()`,
    returnByValue: true
  });
  assert.equal(reResolve.result.value.resolve, 'hid');
  assert.equal(reResolve.result.value.segment, 'xsd');
  assert.equal(reResolve.result.value.menu, 'VId');
  assert.equal(reResolve.result.value.sidebarItems, 'm5c');

  const reHook = await installClosedBundleHooks(client, hookNames);
  assert.equal(reHook.ok, true);
  assert.deepEqual(reHook.hooked, []);
  assert.deepEqual(reHook.reused.sort(), ['VId', 'hid', 'm5c', 'xsd']);

  // After re-attach resets __agyScopeHooks back to originals, internal calls return original unhooked output!
  const restoredCall = await client.send('Runtime.evaluate', {
    expression: 'globalThis.__callInternalHooks()',
    returnByValue: true
  });
  assert.equal(restoredCall.result.value.resolved.hookedByPowertools, undefined);
  assert.equal(restoredCall.result.value.segment.body.type, 'collapsible');
  assert.equal(restoredCall.result.value.menu.length, 1);
  assert.equal(restoredCall.result.value.sidebar.length, 1);
});

test('exportClosedBundleScope and installClosedBundleHooks degrade safely when anchor or Debugger is unavailable', async () => {
  const mockClient = {
    async send(method) {
      if (method === 'Runtime.evaluate') return { result: { type: 'object', subtype: 'null', value: null } };
      return {};
    }
  };
  const exported = await exportClosedBundleScope(mockClient);
  assert.equal(exported.ok, false);
  assert.equal(exported.reason, 'anchor_missing');

  const hooked = await installClosedBundleHooks(mockClient, ['hid']);
  assert.equal(hooked.ok, true);
  assert.deepEqual(hooked.hooked, []);
});

test('scope export reads the scopes without a debugger pause, falls back to the call frame and reports both failures (#858)', async t => {
  const { client, close } = await launchInspectChild(`
    (() => {
      function helper() { return 42; }
      globalThis.createFileRoute = path => () => [path, helper()];
    })();
    setInterval(() => {}, 10000);
  `);
  t.after(close);
  const opts = { declaredNames: ['helper'] };
  const run = async ({ scopes = true, debug = true } = {}) => {
    const calls = [];
    const wrapped = {
      onEvent: client.onEvent,
      async send(method, params) {
        calls.push(method);
        if (method === 'Debugger.enable') {
          assert.equal(params.maxScriptsCacheSize, 1);
          if (!debug) throw new Error('debugger setup failed');
        }
        if (!scopes && method === 'Runtime.evaluate' && params.expression.includes('createLazyFileRoute')) {
          if (scopes === null) throw new Error('scopes lookup failed');
          return { result: { value: null } };
        }
        return client.send(method, params);
      }
    };
    return { calls, result: await exportClosedBundleScope(wrapped, opts) };
  };
  const helper = async () => (await client.send('Runtime.evaluate', { expression: '__agyScopeExports.helper()', returnByValue: true })).result.value;

  const fast = await run();
  assert.equal(fast.result.mode, 'scopes');
  assert.equal(fast.calls.some(method => method.startsWith('Debugger.')), false);
  assert.equal(await helper(), 42);

  await client.send('Runtime.evaluate', { expression: 'delete globalThis.__agyScopeExports' });
  const fallback = await run({ scopes: false });
  assert.deepEqual([fallback.result.ok, fallback.result.mode], [true, 'callFrame']);
  assert.equal(fallback.calls.filter(method => method === 'Debugger.disable').length, 1);
  assert.equal(await helper(), 42);

  await assert.rejects(run({ scopes: null, debug: false }), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors.map(item => item.message), ['scopes lookup failed', 'debugger setup failed']);
    return true;
  });
});

test('hook install rolls back failed prefetch and pause setup without losing a previously patched binding', async t => {
  const { client, close } = await launchInspectChild(`
    (() => {
      function keep() { return 'original'; }
      function prefetchRetry() { return 'original'; }
      function pauseRetry() { return 'original'; }
      globalThis.createFileRoute = path => () => [path, keep(), prefetchRetry(), pauseRetry()];
    })();
    setInterval(() => {}, 10000);
  `);
  t.after(close);
  const names = ['keep', 'prefetchRetry', 'pauseRetry'];
  assert.equal((await exportClosedBundleScope(client, { declaredNames: names })).mode, 'scopes');
  assert.deepEqual((await installClosedBundleHooks(client, ['keep'])).hooked, ['keep']);

  for (const [name, method] of [['prefetchRetry', 'Runtime.evaluate'], ['pauseRetry', 'Debugger.setBreakpoint']]) {
    const failingClient = {
      onEvent: client.onEvent,
      async send(command, params) {
        if (command === method && (method !== 'Runtime.evaluate' || params.expression === `globalThis.__agyScopeTrampolines["${name}"]`)) {
          throw new Error('injected install failure');
        }
        return client.send(command, params);
      }
    };
    await assert.rejects(installClosedBundleHooks(failingClient, ['keep', name]), /injected install failure/);
    const bags = await client.send('Runtime.evaluate', {
      expression: '[__agyScopeOriginals, __agyScopeHooks, __agyScopeTrampolines].map(Object.keys)', returnByValue: true
    });
    assert.ok(bags.result.value.every(keys => keys.includes('keep') && !keys.includes(name)));

    const retry = await installClosedBundleHooks(client, ['keep', name]);
    assert.deepEqual(retry, { ok: true, hooked: [name], reused: ['keep'], failed: [] });
    const internal = await client.send('Runtime.evaluate', {
      expression: `__agyScopeHooks[${JSON.stringify(name)}] = () => 'patched'; createFileRoute('test')()`, returnByValue: true
    });
    assert.equal(internal.result.value[names.indexOf(name) + 1], 'patched');
  }
});

test('scope pause requires the resolved breakpoint coordinates or ID and resumes only its matched pause', { timeout: 5000 }, async () => {
  const original = { scriptId: '1', lineNumber: 10, columnNumber: 3 };
  const target = { scriptId: '1', lineNumber: 10, columnNumber: 11 };
  const otherLine = { ...target, lineNumber: 11 };
  for (const [location, hitBreakpoints, matched] of [
    [otherLine, [], false], [original, [], false], [target, ['user-bp'], false],
    [target, [], true], [otherLine, ['scope-bp'], true], [target, ['scope-bp', 'user-bp'], false]
  ]) {
    const calls = [];
    let listener;
    const client = {
      onEvent(fn) { listener = fn; return () => { listener = null; }; },
      async send(method, params = {}) {
        calls.push(method);
        if (method === 'Runtime.evaluate') {
          if (params.expression.includes('__agy_scope_export_probe')) {
            listener({ method: 'Debugger.paused', params: { hitBreakpoints, callFrames: [{ location, callFrameId: 'frame' }] } });
            if (!matched) return new Promise(() => {});
          } else if (!params.expression.includes('createLazyFileRoute')) {
            return { result: { objectId: 'route' } };
          }
        }
        if (method === 'Runtime.getProperties') return { internalProperties: [{ name: '[[FunctionLocation]]', value: { value: original } }] };
        if (method === 'Debugger.setBreakpoint') return { breakpointId: 'scope-bp', actualLocation: target };
        if (method === 'Debugger.evaluateOnCallFrame') return { result: { value: 1 } };
        return {};
      }
    };
    const result = await exportClosedBundleScope(client, { declaredNames: ['helper'], pauseTimeoutMs: 200 });
    assert.equal(result.ok, matched);
    if (!matched) assert.deepEqual([result.reason, result.fastPathError], ['pause_timeout', 'anchor_missing']);
    assert.equal(calls.filter(method => method === 'Debugger.evaluateOnCallFrame').length, Number(matched));
    assert.equal(calls.filter(method => method === 'Debugger.resume').length, Number(matched));
    assert.equal(calls.filter(method => method === 'Debugger.removeBreakpoint').length, 1);
    assert.equal(listener, null);
  }
});

test('startNativeIntegration exposes native.bridgeScope and native.installScopeHooks even when settings.enabled is false', async t => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { startNativeIntegration, nativeSource } = await import('../lib/native-host.mjs');

  const dir = mkdtempSync(join(tmpdir(), 'agy-scope-rpc-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'conversations'), { recursive: true });
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ enabled: false }));
  const portFile = join(dir, 'port');
  writeFileSync(portFile, '19239\n');

  const origin = 'https://127.0.0.1:5039';
  t.mock.method(globalThis, 'fetch', async () => ({
    json: async () => [{ id: 'local-239', type: 'page', title: 'Antigravity', url: origin, webSocketDebuggerUrl: 'ws://127.0.0.1:19239/devtools/page/1' }]
  }));

  let bindingHandler = null;
  const replies = new Map();
  const mockClient = {
    socket: { addEventListener() {}, close() {} },
    onEvent(fn) { bindingHandler = fn; return () => {}; },
    async send(method, params = {}) {
      if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'f1' } } };
      if (method === 'Runtime.evaluate') {
        const expr = String(params.expression || '');
        if (expr.includes('navigator.userAgent')) return { result: { value: { ua: 'Mozilla/5.0 Antigravity/2.39.0', isHub: true, sshKind: 'local', sshHost: '', title: 'Antigravity' } } };
        const m = expr.match(/__agyPowertoolsReceive\?\.\((-?\d+),([\s\S]+)\)$/);
        if (m) replies.set(Number(m[1]), JSON.parse(m[2]));
        return { result: { value: null } };
      }
      if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 's1' };
      return {};
    }
  };

  const stop = startNativeIntegration({
    portFile,
    dataDir: dir,
    onStatus() {},
    discover: async () => ['kS'],
    connect: async () => mockClient
  });
  t.after(() => stop());
  await stop.ready;

  // Register execution context and fire boot RPCs while enabled: false
  bindingHandler({ method: 'Runtime.executionContextCreated', params: { context: { id: 7, origin, auxData: { frameId: 'f1', isDefault: true } } } });
  await bindingHandler({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 7, payload: JSON.stringify({ id: -101, method: 'native.bridgeScope' }) } });
  await bindingHandler({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 7, payload: JSON.stringify({ id: -102, method: 'native.installScopeHooks', names: ['hid'] }) } });

  assert.equal(replies.get(-101)?.error, undefined, 'native.bridgeScope must NOT be blocked when enabled === false');
  assert.equal(replies.get(-101)?.reason, 'createFileRoute_missing');
  assert.equal(replies.get(-102)?.error, undefined, 'native.installScopeHooks must NOT be blocked when enabled === false');
  assert.equal(replies.get(-102)?.ok, true);

  // Verify nativeSource includes async boot fallback calling native.bridgeScope & native.installScopeHooks
  const src = nativeSource(origin, ['kS'], { dataDir: dir });
  assert.ok(src.includes("callBootHost('native.bridgeScope')"));
  assert.ok(src.includes("callBootHost('native.installScopeHooks'"));
});

test('declaredNativeNames captures function declarations and cache format v2 invalidates stale v1 caches', async t => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { createHash } = await import('node:crypto');

  const sample = 'var M={};function kS(a){return a;}async function hid(a){return a;}function* genFn(){yield 1;}';
  assert.deepEqual(declaredNativeNames(sample), ['M', 'kS', 'hid', 'genFn']);

  const dir = mkdtempSync(join(tmpdir(), 'agy-cache-v2-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const key = createHash('sha256').update(`${process.platform}:2.39.0`).digest('hex');
  const oldNames = ['M'];
  writeFileSync(join(dir, `${key}.json`), JSON.stringify({
    format: 1,
    version: '2.39.0',
    sourceHash: createHash('sha256').update(sample).digest('hex'),
    names: oldNames,
    namesHash: createHash('sha256').update(JSON.stringify(oldNames)).digest('hex'),
    etag: '"v239"'
  }));

  let receivedHeaders = null;
  const discover = createNativeDeclarationCache({
    directory: dir,
    request: async (_origin, headers) => {
      receivedHeaders = headers;
      return { status: 200, source: sample, headers: { etag: '"v239"' } };
    }
  });
  const fresh = await discover('https://127.0.0.1:53606', { version: '2.39.0' });
  assert.deepEqual(receivedHeaders, {}, 'stale v1 cache must not send If-None-Match');
  assert.deepEqual(fresh, ['M', 'kS', 'hid', 'genFn']);
});

test('Antigravity 2.39.0 quota adapter falls back from conversationService to core.cloudCodeService(boolean) and Redux modelQuotaApi', async () => {
  const vm = await import('node:vm');
  const clientSource = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');

  const cloudCalls = [];
  const sampleGroup = {
    displayName: 'Gemini Models',
    buckets: [{ bucketId: 'gemini-5h', window: '5h', remaining: { case: 'remainingFraction', value: 0.75 } }]
  };
  let cloudCodeSvc = {
    async retrieveUserQuotaSummary(forceRefresh) {
      cloudCalls.push(forceRefresh);
      return { response: { groups: [sampleGroup] } };
    }
  };
  let legacySvc = { forkConversation() {} }; // Antigravity 2.39.0 conversationService without retrieveUserQuotaSummary
  let reduxState = {
    modelQuotaApi: {
      queries: { all: { data: { groups: [{ displayName: 'Fallback', buckets: [] }] } } }
    }
  };

  const fiberRoot = {
    tag: 10,
    type: { _context: 'store' },
    memoizedProps: { value: { store: { getState: () => reduxState, dispatch() {} } } },
    return: {
      tag: 10,
      type: { _context: 'core' },
      memoizedProps: { value: { core: { get cloudCodeService() { return cloudCodeSvc; } } } },
      return: {
        tag: 10,
        type: { _context: 'conv' },
        memoizedProps: { value: legacySvc },
        return: null
      }
    }
  };
  const fakeEl = { __reactFiber$test: fiberRoot };
  const sandbox = {
    document: { querySelector: () => fakeEl },
    location: { pathname: '/' },
    B: { createElement: () => null },
    console,
    setTimeout,
    clearTimeout,
    URL,
    Promise
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(clientSource, sandbox);
  const adapter = sandbox.__agyNativeAdapter;

  // 1. 2.39.0 core.cloudCodeService receives strict boolean (false, then true)
  const r1 = await adapter.retrieveUserQuotaSummary({});
  assert.equal(r1.response.groups[0].displayName, 'Gemini Models');
  const r2 = await adapter.retrieveUserQuotaSummary({ forceRefresh: true });
  assert.equal(r2.response.groups[0].displayName, 'Gemini Models');
  assert.deepEqual(cloudCalls, [false, true]);

  // 2. Redux modelQuotaApi fallback when cloudCodeService is momentarily absent
  cloudCodeSvc = null;
  const r3 = await adapter.retrieveUserQuotaSummary({});
  assert.equal(r3.response.groups[0].displayName, 'Fallback');

  // 3. Legacy <= 2.38.0 conversationService.retrieveUserQuotaSummary({ forceRefresh }) still wins when present
  const legacyCalls = [];
  legacySvc.retrieveUserQuotaSummary = async opts => {
    legacyCalls.push(opts);
    return { response: { groups: [{ displayName: 'Legacy', buckets: [] }] } };
  };
  const r4 = await adapter.retrieveUserQuotaSummary({ forceRefresh: true });
  assert.equal(r4.response.groups[0].displayName, 'Legacy');
  assert.equal(legacyCalls.length, 1);
  assert.equal(legacyCalls[0].forceRefresh, true);
});
