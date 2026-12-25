import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { createQuotaTracker } from '../lib/quota.mjs';
import { createAccountsStore, sanitizeAccountNote } from '../lib/accounts.mjs';
import { createSshHostAccountsManager } from '../lib/ssh-accounts-store.mjs';
import { buildBurnCurveSparkline, formatBurnSpan } from '../lib/account-helpers.mjs';
import { startNativeIntegration } from '../lib/native-host.mjs';
import { getLocalePack, SUPPORTED_LANGUAGES } from '../lib/locales/index.mjs';
import { wave3UiEntries } from '../lib/locales/wave3.mjs';
import { toZhTw } from '../lib/zh-tw.mjs';

const FORBIDDEN_DOTS = /[\u00b7\u2022\u2027\u30fb]/;

function createFakeVault(initial = {}, ownerMap = { 'tok-alpha': 'alpha@example.com', 'tok-a': 'alice@example.com' }) {
  const slots = new Map(Object.entries(initial));
  return {
    supported: true,
    has: k => slots.has(k),
    inspect: k => {
      const val = slots.get(k);
      const email = ownerMap[val] || '';
      return slots.has(k) ? { exists: true, hash: `H_${val}`, ...(email ? { email } : {}) } : { exists: false, hash: '' };
    },
    copy: (from, to) => {
      if (!slots.has(from)) return { ok: false, error: 'missing' };
      slots.set(to, slots.get(from));
      return { ok: true, bytes: 64, hash: `H_${slots.get(to)}` };
    },
    remove: k => { slots.delete(k); return { ok: true }; },
    saveActiveTo(id) { return this.copy('gemini:antigravity', `agy-powertools:account:${id}`); },
    restoreToActive(id) { return this.copy(`agy-powertools:account:${id}`, 'gemini:antigravity'); },
    hasSaved(id) { return this.has(`agy-powertools:account:${id}`); },
    inspectSaved(id) { return this.inspect(`agy-powertools:account:${id}`); },
    inspectActive() { return this.inspect('gemini:antigravity'); },
    removeSaved(id) { return this.remove(`agy-powertools:account:${id}`); }
  };
}

function createQuotaPanelHarness({
  accountsData = null,
  account = null,
  quotaSnapshots = {},
  quotaHistory = {},
  opts = {},
  onSetAccountNote,
  onRemoveSnapshot
} = {}) {
  const states = new Map();
  let activeKey = 'root';
  let hookIdx = 0;
  const React = {
    Component: class Component { constructor(props) { this.props = props; this.state = {}; } },
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'fragment',
    useId: () => 'grad-w3',
    useRef: init => {
      if (!states.has(activeKey)) states.set(activeKey, []);
      return states.get(activeKey)[hookIdx++] ??= { current: init };
    },
    useState: init => {
      if (!states.has(activeKey)) states.set(activeKey, []);
      const arr = states.get(activeKey);
      const i = hookIdx++;
      if (!(i in arr)) arr[i] = typeof init === 'function' ? init() : init;
      return [arr[i], val => { arr[i] = typeof val === 'function' ? val(arr[i]) : val; }];
    },
    useEffect() {},
    useSyncExternalStore: (_, snap) => snap()
  };
  const dashboardCode = readFileSync(new URL('../lib/dashboard.mjs', import.meta.url), 'utf8').replaceAll('export function', 'function');
  const helperCode = readFileSync(new URL('../lib/account-helpers.mjs', import.meta.url), 'utf8').replaceAll('export function', 'function');
  const panelsCode = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  const currentOpts = {
    enabled: true,
    language: 'zh-CN',
    multiAccount: true,
    accountViewMode: 'card',
    accountQuotaWindow: '5h',
    autoSwitchAccount: false,
    ...opts
  };
  const context = vm.createContext({
    React,
    Intl,
    URL,
    innerWidth: 1280,
    innerHeight: 800,
    __agyToZhTw: toZhTw,
    window: { addEventListener() {}, removeEventListener() {} },
    location: { pathname: '/' },
    document: { createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, querySelector: () => null },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    UP: 'row', TP: 'card', VP: 'section', Uy: 'button', XP: 'switch', k0: 'disclosure',
    dq: props => ({ type: 'icon', props, children: [] }),
    Sy: 'tooltip', HC: 'popover', IC: 'popover-trigger', JC: 'popover-content',
    kT: 'select', lT: 'select-trigger', mT: 'select-menu', nT: 'select-item'
  });
  vm.runInContext(`(() => { ${dashboardCode}\n${helperCode}\nglobalThis.__agyDashboard = { modelIdentity, timestampToMs, resolveWeeklyQuotaWindow, dateRange, summarizeRequests, subscriptionIdentity, distributionModels, summarizeDevices, distributionDevices, projectIdentity, summarizeProjects, distributionProjects }; globalThis.__agyAccounts = { resolveCurrentAccount, quotaGroupMeta, resolveModelQuotaGroup, accountBucketStatus, summarizeAccountQuota, formatRelativeTime, formatResetCountdown, formatCompactCountdown, accountInitials, selectAutoSwitchCandidate, buildBurnCurveSparkline, formatBurnSpan }; })();`, context);
  vm.runInContext(panelsCode, context);
  const panels = context.__agyPanels({
    version: '2.38.0',
    t: v => v,
    defaults: currentOpts,
    options: () => currentOpts,
    settingsError: () => '',
    state: () => ({}),
    accounts: () => accountsData,
    account: () => account,
    accountFetchedAt: () => Date.now() - 60_000,
    quotaSnapshots: () => quotaSnapshots,
    quotaHistory: () => quotaHistory,
    loadQuotaHistory: async () => ({ snapshots: quotaSnapshots, history: quotaHistory }),
    setAccountNote: (id, note) => (onSetAccountNote ? onSetAccountNote(id, note) : Promise.resolve({ ok: true })),
    removeQuotaSnapshot: email => onRemoveSnapshot(email),
    dashboard: () => null,
    capabilities: () => ({ plan: 'Google AI Pro', email: 'alice@example.com', name: 'Alice' }),
    estimates: () => [],
    subscribe: () => () => {},
    revision: () => 0,
    request: async () => ({}),
    change: patch => { Object.assign(currentOpts, patch); return Promise.resolve(); },
    loadDashboard: async () => null,
    loadAccounts: async () => accountsData
  });
  const expand = (node, prefix = 'root') => {
    if (node == null || typeof node === 'boolean') return null;
    if (Array.isArray(node)) return node.map((c, idx) => expand(c, `${prefix}.${idx}`));
    if (typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      const prevK = activeKey, prevI = hookIdx;
      activeKey = `${prefix}:${node.type.name || 'fn'}`;
      hookIdx = 0;
      const out = node.type({ ...node.props, children: node.children });
      activeKey = prevK;
      hookIdx = prevI;
      return expand(out, activeKey);
    }
    return { ...node, children: (node.children || []).map((c, idx) => expand(c, `${prefix}.${idx}`)) };
  };
  const findAll = (tree, pred, out = []) => {
    if (!tree || typeof tree !== 'object') return out;
    if (Array.isArray(tree)) { for (const c of tree) findAll(c, pred, out); return out; }
    if (pred(tree)) out.push(tree);
    for (const c of tree.children || []) findAll(c, pred, out);
    return out;
  };
  const find = (tree, testId) => findAll(tree, n => n?.props?.['data-testid'] === testId)[0] || null;
  const textOf = tree => {
    if (tree == null || typeof tree === 'boolean') return '';
    if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
    if (Array.isArray(tree)) return tree.map(textOf).join('');
    return (tree.children || []).map(textOf).join('');
  };
  return {
    renderQuotas: () => { activeKey = 'quotas'; hookIdx = 0; return expand(panels.Quotas(), 'quotas'); },
    find,
    findAll,
    textOf,
    currentOpts
  };
}

test('Issue #375 Part A: offline quota snapshots persist locally with zero network requests and flag likelyReset accurately', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-w3-snap-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tracker = createQuotaTracker(dir);
  const now = 1_796_500_000_000;
  const futureReset = now + 3 * 3600_000;
  const pastReset = now - 5 * 60_000;
  const rates = [{ model: 'gemini-neon', input: 2, output: 12, cache: 0.2 }];

  tracker.observe([
    {
      displayName: 'Gemini Models',
      buckets: [
        { bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.62, resetTimeMs: futureReset },
        { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.84, resetTimeMs: now + 4 * 86400_000 }
      ]
    },
    {
      displayName: 'Claude and GPT models',
      buckets: [
        { bucketId: 'claude-5h', window: '5h', remainingFraction: 0.15, resetTimeMs: pastReset }
      ]
    }
  ], [], rates, now - 10 * 60_000, 'alpha@example.com');

  assert.equal(existsSync(join(dir, 'quota-snapshots.json')), true);
  const snaps = tracker.snapshots(now);
  assert.ok(snaps['alpha@example.com']);
  assert.equal(snaps['alpha@example.com'].observedAt, now - 10 * 60_000);
  const gem5h = snaps['alpha@example.com'].groups[0].buckets.find(b => b.bucketId === 'gemini-5h');
  const claude5h = snaps['alpha@example.com'].groups[1].buckets.find(b => b.bucketId === 'claude-5h');
  assert.equal(gem5h.remainingFraction, 0.62);
  assert.equal(gem5h.likelyReset, false);
  // Expired resetAt MUST keep observed fraction (0.15) while marking likelyReset = true instead of faking live 100%!
  assert.equal(claude5h.remainingFraction, 0.15);
  assert.equal(claude5h.likelyReset, true);

  // Accounts store recordQuotaSnapshot persists passively for matched accounts.
  const vault = createFakeVault({ 'gemini:antigravity': 'tok-alpha' });
  const accounts = createAccountsStore(dir, { now: () => now, vault });
  accounts.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
  const rec = accounts.recordQuotaSnapshot('alpha@example.com', [
    { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.55, resetTimeMs: futureReset }] }
  ], now);
  assert.equal(rec, true);
  const stored = createAccountsStore(dir, { now: () => now, vault }).list().accounts[0];
  assert.equal(stored.quotaObservedAtMs, now);
  assert.equal(stored.groups[0].buckets[0].remainingFraction, 0.55);
});

test('Issue #375 Part B: sanitizeAccountNote, local & SSH stores, and host accounts.setNote RPC validate and persist safely', async t => {
  assert.equal(sanitizeAccountNote('  主力开发\t\n账号\u0000\u001b  '), '主力开发 账号');
  const longEmoji = '🚀'.repeat(95);
  assert.equal(Array.from(sanitizeAccountNote(longEmoji)).length, 80);
  assert.equal(sanitizeAccountNote(''), '');

  const dir = mkdtempSync(join(tmpdir(), 'agy-w3-note-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const vault = createFakeVault({ 'gemini:antigravity': 'tok-a' });
  const store = createAccountsStore(dir, { vault });
  const synced = store.syncActive({ email: 'alice@example.com', name: 'Alice' });
  const acctId = synced.accounts[0].id;

  const updated = store.setAccountNote(acctId, '  用于  代码审查\u0007  ');
  assert.equal(updated.ok, true);
  assert.equal(updated.account.note, '用于 代码审查');
  assert.equal(createAccountsStore(dir, { vault }).list().accounts[0].note, '用于 代码审查');
  assert.throws(() => store.setAccountNote('missing-id', 'ok'), /账号/);
  assert.throws(() => store.setAccountNote(acctId, 12345), /备注/);

  // SSH store note persistence
  const sshVault = createFakeVault();
  sshVault.writeTargetEnvelope = () => ({ ok: true, hash: 'H_ssh', refreshHash: 'R_ssh', email: 'ssh-user@example.com' });
  sshVault.readTargetEnvelope = () => ({ ok: true, envelope: { data: 'enc' }, hash: 'H_ssh', refreshHash: 'R_ssh', email: 'ssh-user@example.com' });
  const sshMgr = createSshHostAccountsManager(dir, {
    vault: sshVault,
    remote: {
      accountInspect: async () => ({
        ok: true, exists: true, fileSupported: true, safeToSwitch: true,
        platform: 'linux', email: 'ssh-user@example.com', hash: 'H_ssh', refreshHash: 'R_ssh',
        credentialScopes: ['a'.repeat(64)], lsPids: [101]
      }),
      accountReadEnvelope: async () => ({ ok: true, envelope: { data: 'enc' }, hash: 'H_ssh', refreshHash: 'R_ssh', email: 'ssh-user@example.com' })
    }
  });
  const sshState = await sshMgr.syncActive('dev-box', { email: 'ssh-user@example.com', name: 'SSH User' });
  const sshId = sshState.accounts[0].id;
  const sshNote = await sshMgr.setAccountNote('dev-box', sshId, '  远端构建节点  ');
  assert.equal(sshNote.ok, true);
  assert.equal(sshNote.account.note, '远端构建节点');
  const reloadedSsh = await sshMgr.list('dev-box');
  assert.equal(reloadedSsh.accounts.find(a => a.id === sshId).note, '远端构建节点');

  // Native host RPC validation & zero network calls
  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '54998');
  const origin = 'https://127.0.0.1:54998';
  const target = { id: 'hub', type: 'page', url: origin, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54998/devtools/page/hub' };
  let fetchCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    fetchCalls++;
    return { json: async () => [target] };
  });
  let receive;
  let reqId = 0;
  const replies = new Map();
  const host = startNativeIntegration({
    dataDir: dir,
    portFile,
    wsl: false,
    settings: { get: () => ({ enabled: true, multiAccount: true }) },
    accounts: store,
    parseSessionData: () => ({}),
    onStatus() {},
    discover: async () => [],
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(fn) { receive = fn; },
      async send(method, params = {}) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'f1' } } };
        if (method === 'Runtime.enable') {
          await receive({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'f1' } } } });
        }
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 's1' };
        if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) return { result: { value: { isHub: true } } };
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          vm.runInNewContext(params.expression, {
            __agyPowertoolsReceive: (id, value, error) => replies.set(id, error ? { error } : JSON.parse(JSON.stringify(value)))
          });
        }
        return { result: { value: false } };
      }
    })
  });
  t.after(async () => { await host(); });
  await host.ready;
  const fetchBefore = fetchCalls;
  const rpc = async (method, payload = {}) => {
    const id = ++reqId;
    await receive({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 1, payload: JSON.stringify({ ...payload, id, method }) } });
    return replies.get(id);
  };

  const badType = await rpc('accounts.setNote', { accountId: acctId, note: { invalid: true } });
  assert.ok(badType.error);
  const badId = await rpc('accounts.setNote', { accountId: '', note: 'hello' });
  assert.ok(badId.error);

  const okRes = await rpc('accounts.setNote', { accountId: acctId, note: '主力 Pro 账号' });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.account.note, '主力 Pro 账号');
  assert.equal(fetchCalls, fetchBefore, 'accounts.setNote must trigger zero network calls');
});

test('Issue #375 Part C: buildBurnCurveSparkline handles 0, 1, 2, many, same-timestamp, and NaN points without broken SVG', t => {
  const base = 1_796_500_000_000;
  for (const pts of [[], null, [{ atMs: NaN, fraction: 0.5 }], [{ atMs: base, fraction: 0.8 }]]) {
    const c = buildBurnCurveSparkline(pts, { width: 200, height: 56 });
    assert.equal(c.hasCurve, false);
    assert.equal(c.linePath, '');
    assert.equal(c.areaPath, '');
    assert.equal(c.refLines.length, 3);
    assert.equal(Number.isNaN(c.deltaPercent), false);
  }

  // 2 samples with burn
  const two = buildBurnCurveSparkline([
    { atMs: base, fraction: 0.9 },
    { atMs: base + 30 * 60_000, fraction: 0.65 }
  ], { width: 200, height: 56 });
  assert.equal(two.hasCurve, true);
  assert.equal(two.sampleCount, 2);
  assert.equal(two.consumedPercent, 25);
  assert.equal(two.deltaPercent, -25);
  assert.equal(two.linePath.includes('NaN'), false);
  assert.equal(two.areaPath.includes('NaN'), false);
  assert.ok(two.linePath.startsWith('M '));
  assert.ok(two.areaPath.endsWith(' Z'));
  assert.ok(two.latestPoint && Number.isFinite(two.latestPoint.x) && Number.isFinite(two.latestPoint.y));

  // Many samples including identical timestamps and clamped out-of-range values
  const many = buildBurnCurveSparkline([
    { atMs: base, fraction: 1.2 },
    { atMs: base, fraction: 0.95 },
    { atMs: base + 60_000, fraction: 0.72 },
    { atMs: base + 120_000, fraction: 0.78 },
    { atMs: base + 180_000, fraction: 0.08 }
  ], { width: 200, height: 56 });
  assert.equal(many.hasCurve, true);
  assert.equal(many.tone, 'critical');
  assert.equal(many.linePath.includes('NaN'), false);
  assert.equal(many.areaPath.includes('NaN'), false);
  assert.equal(many.polylinePoints.includes('NaN'), false);

  // Reset jump (>= +15% upward spike from cross-cycle mixing) slices to post-reset segment only
  const crossCycle = buildBurnCurveSparkline([
    { atMs: base, fraction: 0.0 },
    { atMs: base + 3 * 86400_000, fraction: 1.0 }
  ], { width: 200, height: 56 });
  assert.equal(crossCycle.hasCurve, false, 'cross-cycle 0% -> 100% jump must not draw upward rocket curve');
  assert.equal(crossCycle.sampleCount, 1);

  const postResetBurn = buildBurnCurveSparkline([
    { atMs: base, fraction: 0.05 },
    { atMs: base + 86400_000, fraction: 1.0 },
    { atMs: base + 86400_000 + 3600_000, fraction: 0.82 }
  ], { width: 200, height: 56 });
  assert.equal(postResetBurn.hasCurve, true);
  assert.equal(postResetBurn.sampleCount, 2);
  assert.equal(postResetBurn.consumedPercent, 18);

  // formatBurnSpan never contains forbidden middle dots
  for (const span of [90_000, 45 * 60_000, 3 * 3600_000 + 20 * 60_000, 2 * 86400_000 + 4 * 3600_000]) {
    assert.equal(FORBIDDEN_DOTS.test(formatBurnSpan(span, 'zh-CN')), false);
    assert.equal(FORBIDDEN_DOTS.test(formatBurnSpan(span, 'en')), false);
  }

  // Quota tracker burnHistory records compact curve points and caps length cleanly
  const dir = mkdtempSync(join(tmpdir(), 'agy-w3-curve-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tracker = createQuotaTracker(dir);
  const reset = base + 5 * 3600_000;
  for (let i = 0; i < 40; i++) {
    tracker.observe(
      [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: Math.max(0.1, 1 - i * 0.02), resetTimeMs: reset }] }],
      [], [], base + i * 2 * 60_000, 'alice@example.com'
    );
  }
  const hist = tracker.burnHistory('alice@example.com', base + 90 * 60_000);
  assert.ok(Array.isArray(hist['gemini-5h']?.points));
  assert.ok(hist['gemini-5h'].points.length >= 2 && hist['gemini-5h'].points.length <= 32);

  // Weekly burnHistory compacts into 2-hour buckets and retains up to 84 points across 7 days (preserving baseline)
  const weeklyDir = mkdtempSync(join(tmpdir(), 'agy-w3-weekly-curve-'));
  t.after(() => rmSync(weeklyDir, { recursive: true, force: true }));
  const weeklyTracker = createQuotaTracker(weeklyDir);
  const weekReset = base + 7 * 86400_000;
  for (let i = 0; i < 7 * 48; i++) {
    weeklyTracker.observe(
      [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: Math.max(0.2, 0.99 - i * 0.002), resetTimeMs: weekReset }] }],
      [], [], base + i * 30 * 60_000, 'alice@example.com'
    );
  }
  const weeklyHist = weeklyTracker.burnHistory('alice@example.com', base + 7 * 86400_000);
  const weeklyPts = weeklyHist['gemini-weekly']?.points || [];
  assert.equal(weeklyPts[0].atMs, base, 'weekly baseline point must remain pinned');
  assert.ok(weeklyPts.length >= 80 && weeklyPts.length <= 84, `expected ~84 2h-bucketed points, got ${weeklyPts.length}`);
  assert.ok(weeklyPts.at(-1).atMs - weeklyPts[0].atMs >= 6 * 86400_000, 'weekly curve must cover full multi-day span');

  // buildBurnCurveSparkline uses straight line segments for dense (>36) curves and supports padLeft/padRight
  const dense = buildBurnCurveSparkline(weeklyPts, { width: 256, height: 76, padLeft: 30, padRight: 6, padY: 6, smooth: 'auto' });
  assert.equal(dense.hasCurve, true);
  assert.ok(dense.linePath.includes(' L ') && !dense.linePath.includes(' C '), 'dense curve should use polyline segments');
  assert.ok(Math.abs(dense.points[0].x - 30) < 0.01);
  assert.ok(Math.abs(dense.latestPoint.x - 250) < 0.01);
});

test('Issue #375 UI: card view shows offline likely-reset badge, inline note edit (Enter/Escape/blur), burn sparkline popover, and standalone offline section', async () => {
  const now = Date.now();
  const savedNotes = [];
  const accountsData = {
    activeId: 'a1',
    accounts: [
      {
        id: 'a1', email: 'alice@example.com', name: 'Alice', note: '主力号', hasCredential: true,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.72, resetTimeMs: now + 2 * 3600_000 }] }],
        syncedAtMs: now - 30_000
      },
      {
        id: 'a2', email: 'bob@example.com', name: 'Bob', note: '', hasCredential: true,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.18, resetTimeMs: now - 15 * 60_000 }] }],
        syncedAtMs: now - 2 * 3600_000
      }
    ]
  };
  const quotaHistory = {
    'alice@example.com': {
      'gemini-5h': {
        bucketId: 'gemini-5h',
        window: '5h',
        points: [
          { atMs: now - 90 * 60_000, fraction: 0.96 },
          { atMs: now - 45 * 60_000, fraction: 0.84 },
          { atMs: now - 60_000, fraction: 0.72 }
        ]
      }
    },
    'bob@example.com': {
      'gemini-5h': {
        bucketId: 'gemini-5h',
        window: '5h',
        points: [{ atMs: now - 2 * 3600_000, fraction: 0.18 }]
      }
    }
  };
  const ui = createQuotaPanelHarness({
    accountsData,
    account: { groups: accountsData.accounts[0].groups },
    quotaHistory,
    opts: { multiAccount: true, accountViewMode: 'card' },
    onSetAccountNote: (id, note) => {
      savedNotes.push([id, note]);
      const target = accountsData.accounts.find(a => a.id === id);
      if (target) target.note = note;
      return Promise.resolve({ ok: true });
    }
  });

  let tree = ui.renderQuotas();
  assert.equal(FORBIDDEN_DOTS.test(ui.textOf(tree)), false);

  // Inactive Bob card displays muted '预计已重置' badge rather than claiming live 100%.
  const bobCard = ui.find(tree, 'agy-account-card-a2');
  assert.ok(bobCard);
  const resetBadge = ui.find(bobCard, 'agy-quota-likely-reset');
  assert.ok(resetBadge);
  assert.equal(ui.textOf(resetBadge), '预计已重置');
  assert.match(ui.textOf(bobCard), /18\.0%/);

  // Alice displays note pill; Bob displays subtle hover add-note button.
  assert.equal(ui.textOf(ui.find(tree, 'agy-account-note-pill-a1')), '主力号');
  const bobAddBtn = ui.find(tree, 'agy-account-note-add-a2');
  assert.ok(bobAddBtn);

  // Click add-note -> Escape cancels without saving.
  bobAddBtn.props.onClick({ stopPropagation() {} });
  tree = ui.renderQuotas();
  let noteInput = ui.find(tree, 'agy-account-note-input-a2');
  assert.ok(noteInput);
  noteInput.props.onChange({ target: { value: '临时备注' } });
  noteInput.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  tree = ui.renderQuotas();
  assert.equal(ui.find(tree, 'agy-account-note-input-a2'), null);
  assert.equal(savedNotes.length, 0);

  // Re-open -> type note -> Enter saves cleanly.
  ui.find(tree, 'agy-account-note-add-a2').props.onClick({ stopPropagation() {} });
  tree = ui.renderQuotas();
  noteInput = ui.find(tree, 'agy-account-note-input-a2');
  noteInput.props.onChange({ target: { value: '备用测试号' } });
  tree = ui.renderQuotas();
  ui.find(tree, 'agy-account-note-input-a2').props.onKeyDown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  await Promise.resolve();
  assert.deepEqual(savedNotes, [['a2', '备用测试号']]);

  // Burn curve opens ONLY when clicking the chart icon button (no hover auto-popup colliding with tooltips).
  const aliceCard = ui.find(ui.renderQuotas(), 'agy-account-card-a1');
  const aliceBucket = ui.findAll(aliceCard, n => n?.props?.className === 'pt-acct-bucket-item')[0];
  assert.equal(aliceBucket.props.onMouseEnter, undefined, 'quota bucket must not auto-pop burn curve on hover');
  assert.equal(ui.find(ui.renderQuotas(), 'agy-quota-burn-popover'), null);
  const aliceTrigger = ui.find(aliceCard, 'agy-quota-burn-trigger-a1-gemini-5h');
  assert.ok(aliceTrigger);
  aliceTrigger.props.onClick({ stopPropagation() {} });
  tree = ui.renderQuotas();
  const burnPop = ui.find(tree, 'agy-quota-burn-popover');
  assert.ok(burnPop);
  assert.ok(ui.find(burnPop, 'agy-quota-burn-svg'));
  assert.ok(ui.find(burnPop, 'agy-quota-burn-line'));
  assert.ok(ui.find(burnPop, 'agy-quota-burn-area'));
  assert.ok(ui.find(burnPop, 'agy-quota-burn-dot'));
  assert.match(ui.textOf(ui.find(burnPop, 'agy-quota-burn-footer')), /净消耗 24\.0%/);
  assert.equal(FORBIDDEN_DOTS.test(ui.textOf(burnPop)), false);

  // Hovering SVG snaps to the nearest real sample point and updates top summary
  const svgNode = ui.find(burnPop, 'agy-quota-burn-svg');
  assert.equal(typeof svgNode.props.onPointerMove, 'function');
  svgNode.props.onPointerMove({ clientX: 30, currentTarget: { getBoundingClientRect: () => ({ left: 0, width: 256 }) } });
  tree = ui.renderQuotas();
  const hoveredPop = ui.find(tree, 'agy-quota-burn-popover');
  assert.ok(ui.find(hoveredPop, 'agy-quota-burn-crosshair'));
  assert.equal(ui.textOf(ui.find(hoveredPop, 'agy-burn-head-pct')), '96.0%');
  assert.equal(ui.textOf(ui.find(hoveredPop, 'agy-burn-reset-at')), '周期起点');
  assert.equal(FORBIDDEN_DOTS.test(ui.textOf(hoveredPop)), false);

  ui.find(hoveredPop, 'agy-quota-burn-svg').props.onPointerLeave();
  tree = ui.renderQuotas();
  const restoredPop = ui.find(tree, 'agy-quota-burn-popover');
  assert.equal(ui.find(restoredPop, 'agy-quota-burn-crosshair'), null);
  assert.equal(ui.textOf(ui.find(restoredPop, 'agy-burn-head-pct')), '72.0%');

  // Clicking Bob's chart icon (< 2 samples) switches popover and shows clean empty state without broken SVG.
  const bobTrigger = ui.find(ui.find(tree, 'agy-account-card-a2'), 'agy-quota-burn-trigger-a2-gemini-5h');
  assert.ok(bobTrigger);
  bobTrigger.props.onClick({ stopPropagation() {} });
  tree = ui.renderQuotas();
  const bobPop = ui.find(tree, 'agy-quota-burn-popover');
  assert.ok(bobPop);
  assert.equal(ui.find(bobPop, 'agy-quota-burn-svg'), null);
  assert.ok(ui.find(bobPop, 'agy-quota-burn-empty'));
  assert.ok(ui.find(bobPop, 'agy-burn-likely-reset'));

  // Clicking Bob's trigger again toggles popover closed.
  ui.find(ui.find(tree, 'agy-account-card-a2'), 'agy-quota-burn-trigger-a2-gemini-5h').props.onClick({ stopPropagation() {} });
  tree = ui.renderQuotas();
  assert.equal(ui.find(tree, 'agy-quota-burn-popover'), null);

  // Expired previous cycle history must NOT mix with a freshly reset 100% bucket to form an upward curve.
  const freshResetUi = createQuotaPanelHarness({
    accountsData: null,
    account: { groups: [{ displayName: 'Claude and GPT models', buckets: [{ bucketId: 'claude-weekly', window: 'weekly', remainingFraction: 1.0, resetTimeMs: null }] }] },
    quotaHistory: {
      'alice@example.com': {
        'claude-weekly': {
          bucketId: 'claude-weekly',
          window: 'weekly',
          resetTimeMs: now - 3 * 86400_000,
          points: [{ atMs: now - 3 * 86400_000 - 3600_000, fraction: 0.0 }]
        }
      }
    },
    opts: { multiAccount: false }
  });
  let freshTree = freshResetUi.renderQuotas();
  const freshBtn = freshResetUi.find(freshTree, 'agy-quota-burn-trigger-active-0-0');
  assert.ok(freshBtn);
  freshBtn.props.onClick({ stopPropagation() {} });
  freshTree = freshResetUi.renderQuotas();
  const freshPop = freshResetUi.find(freshTree, 'agy-quota-burn-popover');
  assert.ok(freshPop);
  assert.equal(freshResetUi.find(freshPop, 'agy-quota-burn-svg'), null, 'freshly reset 100% bucket must not combine expired cycle into an upward curve');
  assert.ok(freshResetUi.find(freshPop, 'agy-quota-burn-empty'));

  // Standalone offline snapshots render when multiAccount is false.
  const removedSnapshots = [];
  const singleUi = createQuotaPanelHarness({
    accountsData: null,
    account: { groups: accountsData.accounts[0].groups },
    quotaSnapshots: {
      'alice@example.com': { email: 'alice@example.com', observedAt: now - 30_000, groups: accountsData.accounts[0].groups },
      'offline@example.com': {
        email: 'offline@example.com',
        observedAt: now - 3 * 3600_000,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.4, resetTimeMs: now - 10_000, likelyReset: true }] }]
      }
    },
    opts: { multiAccount: false },
    onRemoveSnapshot: async email => { removedSnapshots.push(email); throw new Error('disk full'); }
  });
  const singleTree = singleUi.renderQuotas();
  const offlineSection = singleUi.find(singleTree, 'agy-offline-quota-snapshots');
  assert.ok(offlineSection);
  assert.ok(singleUi.find(offlineSection, 'agy-offline-snapshot-offline@example.com'));
  assert.equal(singleUi.find(offlineSection, 'agy-offline-snapshot-alice@example.com'), null, 'Active account should not be duplicated in offline list');
  assert.equal(FORBIDDEN_DOTS.test(singleUi.textOf(offlineSection)), false);

  // #842: each offline record can be removed, and a failure is shown.
  const removeBtn = singleUi.find(offlineSection, 'agy-remove-offline-snapshot-offline@example.com');
  assert.equal(removeBtn.props['aria-label'], '移除这条本机记录');
  removeBtn.props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(removedSnapshots, ['offline@example.com']);
  assert.ok(singleUi.textOf(singleUi.find(singleUi.renderQuotas(), 'agy-offline-quota-snapshots')).includes('disk full'));
});

test('Wave 3 13-language locales cover every new string with zero forbidden middle dots', () => {
  const keys = Object.keys(wave3UiEntries('ja'));
  assert.ok(keys.length >= 25);
  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === 'zh-CN' || lang === 'en') continue;
    if (lang === 'zh-TW') {
      for (const k of keys) {
        const converted = toZhTw(k);
        assert.equal(FORBIDDEN_DOTS.test(converted), false, `zh-TW contains forbidden dot for: ${k}`);
      }
      continue;
    }
    const pack = getLocalePack(lang);
    const uiMap = pack?.uiEntries || {};
    for (const k of keys) {
      assert.equal(typeof uiMap[k], 'string', `Missing key "${k}" in locale ${lang}`);
      assert.ok(uiMap[k].length > 0, `Empty key "${k}" in locale ${lang}`);
      assert.equal(FORBIDDEN_DOTS.test(uiMap[k]), false, `Forbidden middle dot in ${lang}["${k}"]: ${uiMap[k]}`);
    }
  }
});
