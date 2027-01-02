import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import {
  resolveCurrentAccount,
  quotaGroupMeta,
  resolveModelQuotaGroup,
  accountBucketStatus,
  summarizeAccountQuota,
  formatRelativeTime,
  formatResetCountdown,
  formatCompactCountdown,
  accountInitials,
  accountSupportsModel,
  rankAutoSwitchCandidates,
  selectAutoSwitchCandidate
} from '../lib/account-helpers.mjs';
import { createAccountsStore } from '../lib/accounts.mjs';
import { createAiProvidersStore } from '../lib/ai-providers-store.mjs';
import { createSshHostAccountsManager } from '../lib/ssh-accounts-store.mjs';
import { createQuotaTracker } from '../lib/quota.mjs';
import { toZhTw } from '../lib/zh-tw.mjs';
import { getLocalePack, SUPPORTED_LANGUAGES } from '../lib/locales/index.mjs';

function createFakeVault(initial = {}, hashOf = v => `H_${String(v)}`) {
  const slots = new Map(Object.entries(initial));
  return {
    supported: true,
    slots,
    has(target) { return slots.has(target); },
    inspect(target) {
      const value = slots.get(target);
      const owner = ({ 'token-A': 'alpha', 'token-B': 'beta', 'tok-a': 'alpha', 'tok-b': 'beta', 'tok-alpha': 'alpha', 'tok-beta': 'beta' })[value];
      return slots.has(target) ? { exists: true, hash: hashOf(value), ...(owner ? { email: `${owner}@example.com` } : {}) } : { exists: false, hash: '' };
    },
    copy(from, to) {
      if (!slots.has(from)) return { ok: false, error: 'missing source' };
      const val = slots.get(from);
      slots.set(to, val);
      return { ok: true, bytes: 128, hash: hashOf(val) };
    },
    remove(target) { slots.delete(target); return { ok: true }; },
    saveActiveTo(id) { return this.copy('gemini:antigravity', `agy-powertools:account:${id}`); },
    restoreToActive(id) { return this.copy(`agy-powertools:account:${id}`, 'gemini:antigravity'); },
    hasSaved(id) { return this.has(`agy-powertools:account:${id}`); },
    inspectSaved(id) { return this.inspect(`agy-powertools:account:${id}`); },
    inspectActive() { return this.inspect('gemini:antigravity'); },
    removeSaved(id) { return this.remove(`agy-powertools:account:${id}`); }
  };
}

test('automatic switching picks the account with the most quota left, counting the week and the plan', async () => {
  const { planQuotaWeight } = await import('../lib/dashboard.mjs');
  const now = 1_795_700_000_000;
  const acct = (id, fiveHour, weekly, tier = { name: 'Google AI Pro' }) => ({
    id, hasCredential: true, tier,
    groups: [{ displayName: 'Gemini Models', buckets: [
      { bucketId: 'gemini-5h', window: '5h', remainingFraction: fiveHour, resetTimeMs: now + 3600_000 },
      { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: weekly, resetTimeMs: now + 3 * 86400_000 }
    ] }]
  });
  const order = (...list) => rankAutoSwitchCandidates(list, 'active', 'gemini', now, 0.05, { planWeight: planQuotaWeight }).map(item => item.acct.id);
  assert.deepEqual(order(acct('low-week', 0.8, 0.4), acct('full-week', 0.8, 0.9)), ['full-week', 'low-week']);
  assert.deepEqual(order(acct('low-week', 0.81, 0.2), acct('full-week', 0.8, 0.9)), ['full-week', 'low-week']);
  assert.deepEqual(order(acct('nearly-used', 0.2, 0.9), acct('fresh', 0.95, 0.5)), ['fresh', 'nearly-used']);
  assert.deepEqual(order(acct('pro', 0.9, 0.9), acct('ultra5', 0.6, 0.6, { name: 'Google AI Ultra 5x' }), acct('ultra20', 0.4, 0.4, { name: 'Google AI Ultra 20x' })), ['ultra20', 'ultra5', 'pro']);
  assert.deepEqual(order(acct('free', 0.9, 0.9, { id: 'free-tier' }), acct('pro', 0.5, 0.5)), ['pro', 'free']);
  assert.equal(planQuotaWeight(null), 1);
});

test('accountBucketStatus, countdowns, and selectAutoSwitchCandidate work accurately without middle dots', () => {
  const now = 1_700_000_000_000;
  const rawOk = { bucketId: 'g-5h', window: '5h', remainingFraction: 0.72, resetTimeMs: now + 3600_000 };
  const rawWarn = { bucketId: 'g-5h', window: '5h', remainingFraction: 0.18, resetTimeMs: now + 3600_000 };
  const rawCrit = { bucketId: 'c-5h', window: '5h', remainingFraction: 0.05, resetTimeMs: now + 3600_000 };
  const rawReset = { bucketId: 'c-5h', window: '5h', remainingFraction: 0.12, resetTimeMs: now - 60_000 };

  assert.equal(accountBucketStatus(rawOk, now).tone, 'ok');
  assert.equal(accountBucketStatus(rawWarn, now).tone, 'warning');
  assert.equal(accountBucketStatus(rawCrit, now).tone, 'critical');
  const reset = accountBucketStatus(rawReset, now);
  assert.equal(reset.isReset, true);
  assert.equal(reset.effectiveFraction, 1);
  assert.equal(reset.tone, 'ok');

  const summary = summarizeAccountQuota({
    groups: [
      { displayName: 'Gemini Models', buckets: [rawOk] },
      { displayName: 'Claude and GPT models', buckets: [rawCrit, rawReset] },
      { displayName: 'Gemini 4 Argon', buckets: [{ bucketId: 'gemini-argon-wtu-weekly', window: 'weekly', remainingFraction: 1, resetTimeMs: now + 6 * 86400_000 }] }
    ]
  }, now);
  assert.equal(summary.overallTone, 'critical');
  assert.equal(summary.hasResetBucket, true);
  assert.deepEqual(summary.groups.map(g => g.key), ['gemini', 'claude', 'argon']);
  assert.deepEqual(summary.groups.map(g => g.shortName), ['Gemini', 'Claude / GPT', 'Argon']);
  assert.deepEqual(quotaGroupMeta({ displayName: 'Gemini 4 Argon', buckets: [{ bucketId: 'gemini-argon-wtu-weekly' }] }), { key: 'argon', shortName: 'Argon', compactName: 'Argon' });

  assert.equal(formatResetCountdown(now - 1000, now, 'zh-CN'), '');
  assert.equal(formatCompactCountdown(now - 1000, now), '');
  assert.equal(formatCompactCountdown(now + 4 * 3600_000 + 56 * 60_000, now), '4h 56m');
  assert.equal(formatCompactCountdown(now + 3 * 86400_000 + 2 * 3600_000, now), '3d 2h');
  for (const s of [
    formatRelativeTime(now - 20_000, now, 'zh-CN'),
    formatRelativeTime(now - 5 * 60_000, now, 'en'),
    formatResetCountdown(now + 2 * 3600_000 + 15 * 60_000, now, 'zh-CN')
  ]) {
    assert.equal(s.includes('\u00b7'), false);
  }
  assert.equal(accountInitials({ name: 'Alice Chen', alias: '主力', email: 'alice@example.com' }), 'A');

  const candidates = [
    { id: 'active', disabled: false, hasCredential: true, lastUsedAtMs: 10, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 0, resetTimeMs: now + 3600_000 }] }] },
    { id: 'disabled-high', disabled: true, hasCredential: true, lastUsedAtMs: 1, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: now + 3600_000 }] }] },
    { id: 'no-cred', disabled: false, hasCredential: false, lastUsedAtMs: 1, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: now + 3600_000 }] }] },
    { id: 'low', disabled: false, hasCredential: true, lastUsedAtMs: 2, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 0.04, resetTimeMs: now + 3600_000 }] }] },
    { id: 'medium', disabled: false, hasCredential: true, lastUsedAtMs: 3, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 0.65, resetTimeMs: now + 3600_000 }] }] },
    { id: 'expired-full', disabled: false, hasCredential: true, lastUsedAtMs: 4, groups: [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 0.1, resetTimeMs: now - 10_000 }] }] }
  ];
  assert.equal(selectAutoSwitchCandidate(candidates, 'active', 'gemini', now).id, 'expired-full');
});

test('createAccountsStore strips legacy preview seeds, syncs real avatars/profiles, backs up credentials, switches, and enforces auto-switch guards', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-v2-'));
  let clock = 1_700_000_000_000;
  let relaunches = 0;
  const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
  try {
    // Seed legacy preview state and confirm migration discards preview entries cleanly
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify({
      version: 1,
      mode: 'preview',
      activeId: 'preview-ultra-main',
      accounts: [{ id: 'preview-ultra-main', email: 'fake@example.com', source: 'preview' }]
    }));

    const store = createAccountsStore(dir, { now: () => clock, vault, relaunch: () => { relaunches++; } });
    assert.deepEqual(store.list().accounts, []);

    const avatar = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const first = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alice Chen',
      avatarUrl: avatar,
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
      groups: [{ displayName: 'Gemini', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.85, resetTimeMs: clock + 3600_000 }] }]
    });
    assert.equal(first.accounts.length, 1);
    assert.equal(first.accounts[0].name, 'Alice Chen');
    assert.equal(first.accounts[0].avatarUrl, avatar);
    assert.equal(first.accounts[0].hasCredential, true);
    assert.equal(vault.slots.get(`agy-powertools:account:${first.activeId}`), 'token-A');

    // Reject unsafe avatar URLs
    const unsafe = store.syncActive({ email: 'alpha@example.com', avatarUrl: 'javascript:alert(1)' });
    assert.equal(unsafe.accounts[0].avatarUrl, avatar);

    // Prepare add backs up current active account and stores pendingAlias
    const prep = store.prepareAdd({ pendingAlias: '公司备用' });
    assert.equal(prep.backedUpId, first.activeId);

    // Simulate logging into second Google account
    vault.slots.set('gemini:antigravity', 'token-B');
    clock += 10_000;
    const second = store.syncActive({
      email: 'beta@example.com',
      name: 'Beta User',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      groups: [{ displayName: 'Gemini', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.95, resetTimeMs: clock + 3600_000 }] }]
    });
    assert.equal(second.accounts.length, 2);
    const betaAcct = second.accounts.find(a => a.email === 'beta@example.com');
    const alphaAcct = second.accounts.find(a => a.email === 'alpha@example.com');
    assert.equal(betaAcct.alias, '公司备用');
    assert.equal(vault.slots.get(`agy-powertools:account:${betaAcct.id}`), 'token-B');

    // Switch back to alpha -> saves active beta slot, restores alpha slot, sets pendingSwitch lock, triggers relaunch
    const sw = store.switchAccount(alphaAcct.id);
    assert.equal(sw.ok, true);
    assert.equal(sw.relaunching, true);
    assert.equal(relaunches, 1);
    assert.equal(vault.slots.get('gemini:antigravity'), 'token-A');

    // Anti-clobber guard: stale syncActive from the closing old beta UI MUST NOT overwrite beta's vault slot with token-A
    const ignored = store.syncActive({ email: 'beta@example.com', name: 'Beta User' });
    assert.equal(ignored.activeId, alphaAcct.id);
    assert.equal(vault.slots.get(`agy-powertools:account:${betaAcct.id}`), 'token-B');

    // Once relaunched Antigravity boots as alpha, syncActive clears pendingSwitch cleanly
    const confirmed = store.syncActive({ email: 'alpha@example.com', name: 'Alice Chen' });
    assert.equal(confirmed.activeId, alphaAcct.id);

    // Custom account ordering persists across store reloads
    const reordered = store.reorderAccounts([betaAcct.id, alphaAcct.id]);
    assert.deepEqual(reordered.accounts.map(a => a.id), [betaAcct.id, alphaAcct.id]);
    assert.deepEqual(createAccountsStore(dir, { now: () => clock, vault }).list().accounts.map(a => a.id), [betaAcct.id, alphaAcct.id]);

    // Disable beta -> blocks BOTH manual and auto switching
    store.setDisabled(betaAcct.id, true);
    assert.equal(store.pickAutoSwitch('gemini').candidate, null);
    assert.throws(() => store.switchAccount(betaAcct.id), /禁用/);
    assert.throws(() => store.switchAccount(betaAcct.id, { auto: true }), /禁用/);

    // refreshLocalQuotas updates expired reset windows on inactive accounts without dropping active data
    clock += 4_000_000;
    const localRefreshed = store.refreshLocalQuotas({ accountId: betaAcct.id });
    assert.equal(localRefreshed.ok, true);
    assert.equal(localRefreshed.accounts.find(a => a.id === betaAcct.id).groups[0].buckets[0].remainingFraction, 1);

    // refreshCredentials validates OS keyring slots globally and per-account
    const credAll = store.refreshCredentials();
    assert.equal(credAll.ok, true);
    assert.equal(credAll.checked, 2);
    assert.equal(credAll.valid, 2);
    assert.equal(credAll.invalid, 0);
    const credOne = store.refreshCredentials({ accountId: betaAcct.id });
    assert.equal(credOne.ok, true);
    assert.equal(credOne.account.hasCredential, true);

    // Re-enable beta -> auto switch candidate resolves and enforces 120s cooldown
    store.setDisabled(betaAcct.id, false);
    assert.equal(store.pickAutoSwitch('gemini').candidate.id, betaAcct.id);
    store.switchAccount(betaAcct.id, { auto: true });
    assert.ok(store.pickAutoSwitch('gemini').cooldownRemainingMs > 0);
    assert.throws(() => store.switchAccount(alphaAcct.id, { auto: true }), /冷却/);

    // Duplicate credential hash detection rejects switching into a clobbered slot and marks hasCredential false
    vault.slots.set(`agy-powertools:account:${alphaAcct.id}`, 'token-B');
    store.syncActive({ email: 'beta@example.com', name: 'Beta User' });
    assert.throws(() => store.switchAccount(alphaAcct.id), /重新登录/);
    assert.equal(store.list().accounts.find(a => a.id === alphaAcct.id).hasCredential, false);

    // Migrated account without stored credHash whose vault slot matches active hash is flagged immediately on syncActive
    const rawJson = JSON.parse(readFileSync(join(dir, 'accounts.json'), 'utf8'));
    const rawAlpha = rawJson.accounts.find(a => a.id === alphaAcct.id);
    rawAlpha.hasCredential = true;
    rawAlpha.credHash = '';
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify(rawJson, null, 2));
    store.syncActive({ email: 'beta@example.com', name: 'Beta User' });
    assert.equal(store.list().accounts.find(a => a.id === alphaAcct.id).hasCredential, false);

    // Cannot remove active account; removing inactive cleans vault slot too
    assert.throws(() => store.removeAccount(betaAcct.id), /切换/);
    store.removeAccount(alphaAcct.id);
    assert.equal(vault.hasSaved(alphaAcct.id), false);
    assert.equal(store.list().accounts.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('quota tracker isolates cycle samples by accountKey without cross-account bleed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-iso-'));
  try {
    const tracker = createQuotaTracker(dir);
    const now = 1_700_000_000_000;
    const reqs = [{ model: 'gemini-neon', timestampMs: now - 600_000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 500 }];
    const rates = [{ model: 'gemini-neon', input: 3, output: 15, cache: 0.15 }];
    tracker.observe([{ buckets: [{ bucketId: 'gemini-5h', remainingFraction: 0.8, resetTimeMs: now + 3600_000 }] }], reqs, rates, now, 'alpha@example.com');
    tracker.observe([{ buckets: [{ bucketId: 'gemini-5h', remainingFraction: 0.5, resetTimeMs: now + 7200_000 }] }], reqs, rates, now + 1000, 'beta@example.com');

    const saved = JSON.parse(readFileSync(join(dir, 'quota-samples.json'), 'utf8'));
    assert.equal(saved.some(s => s.id === 'alpha@example.com::gemini-5h'), true);
    assert.equal(saved.some(s => s.id === 'beta@example.com::gemini-5h'), true);
    assert.deepEqual(tracker.samples('alpha@example.com', now).map(s => s.resetTimeMs), [now + 3600_000]);
    assert.deepEqual(tracker.samples('beta@example.com', now).map(s => s.resetTimeMs), [now + 7200_000]);
    assert.deepEqual(tracker.samples('charlie@example.com', now), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('QuickPopover portals the risk, add-account and switch-account dialogs and keeps the popover open', () => {
  const body = {};
  const effects = [];
  const keyListeners = new Set();
  const window = {
    addEventListener(type, listener) { if (type === 'keydown') keyListeners.add(listener); },
    removeEventListener(type, listener) { if (type === 'keydown') keyListeners.delete(listener); }
  };
  const Popover = props => ({ type: 'div', props, children: props.children });
  const ui = createPanelHarness({
    activeId: 'first',
    accounts: [{ id: 'first', email: 'first@example.com', groups: [] }, { id: 'second', email: 'second@example.com', groups: [] }]
  }, { multiAccount: false }, {
    document: { body, createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, querySelector: () => null },
    window,
    Popover,
    NativeModal: () => { throw new Error('Native modal stacking should not control the body portal'); },
    ReactDOM: { createPortal: (node, target) => ({ type: 'portal', props: { target }, children: [node] }) },
    useEffect: (fn, deps) => {
      if (deps?.[0] === true && (String(fn).includes('activeModalCount') || String(fn).includes('stopImmediatePropagation'))) effects.push(fn);
    }
  });
  const render = () => ui.renderQuickPopover();
  const popover = () => ui.findAll(render(), n => n.type === Popover)[0];
  popover().props.onOpenChange(true);
  ui.find(render(), 'agy-quick-tab-settings').props.onClick();
  ui.find(render(), 'agy-settings-cat-accounts').props.onClick();

  const checkPortal = id => {
    effects.length = 0;
    const portal = ui.findAll(render(), n => n.type === 'portal').find(n => ui.find(n, id));
    assert.ok(portal, id);
    assert.equal(portal.props.target, body);
    assert.equal(portal.children[0].props.style.zIndex, 2147483647);
    assert.equal(portal.children[0].props['data-agy-modal-root'], '');
    return { backdrop: portal.children[0], cleanup: effects.splice(0).map(fn => fn()) };
  };
  const closeFromBackdrop = ({ backdrop, cleanup }) => {
    backdrop.props.onMouseDown({ target: {}, currentTarget: backdrop });
    const target = { closest: () => null };
    let cancelled = false;
    popover().props.onOpenChange(false, { event: { target }, cancel: () => { cancelled = true; } });
    assert.equal(cancelled, true);
    backdrop.props.onMouseDown({ target: backdrop, currentTarget: backdrop });
    cleanup.forEach(fn => fn?.());
  };

  ui.find(render(), 'agy-setting-multiAccount').props.onCheckedChange(true);
  const risk = checkPortal('agy-multi-account-risk-dialog');
  ui.find(risk.backdrop, 'agy-multi-account-risk-confirm').props.onClick();
  risk.cleanup.forEach(fn => fn?.());
  assert.equal(ui.find(render(), 'agy-multi-account-risk-dialog'), null);

  ui.find(render(), 'agy-quick-tab-quota').props.onClick();
  ui.find(render(), 'agy-add-account').props.onClick();
  closeFromBackdrop(checkPortal('agy-add-account-dialog'));
  assert.equal(ui.find(render(), 'agy-add-account-dialog'), null);

  ui.find(render(), 'agy-switch-account-second').props.onClick();
  const switching = checkPortal('agy-account-switch-dialog');
  let escapeStopped = false;
  for (const listener of keyListeners) listener({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { escapeStopped = true; } });
  switching.cleanup.forEach(fn => fn?.());
  assert.equal(escapeStopped, true);
  assert.equal(ui.find(render(), 'agy-account-switch-dialog'), null);
  assert.ok(ui.find(render(), 'agy-quick-popover'));
});

test('Restart button confirms first, warns about running turns and recovers from a stalled restart', async () => {
  const accountsData = { activeId: 'first', accounts: [{ id: 'first', email: 'first@example.com', groups: [] }] };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  for (const [renderName, buttonId] of [['renderQuickPopover', 'agy-quick-restart'], ['renderPage', 'agy-restart-antigravity']]) {
    let available = true;
    let running = false;
    let calls = 0;
    let restartImpl = async () => {};
    const timers = [];
    const ui = createPanelHarness(accountsData, {}, {
      canRestartAntigravity: () => available,
      isTurnRunning: () => running,
      restartAntigravity: () => { calls += 1; return restartImpl(); },
      setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }
    });
    const render = () => ui[renderName]();
    if (renderName === 'renderQuickPopover') {
      ui.findAll(render(), n => typeof n.props?.onOpenChange === 'function')[0]?.props.onOpenChange(true);
      if (!ui.find(render(), 'agy-quick-refresh')) ui.find(render(), 'agy-titlebar-quick-trigger').props.onClick();
    }

    const button = ui.find(render(), buttonId);
    assert.ok(button, buttonId);
    assert.equal(button.props['aria-label'], '重启 Antigravity');
    available = false;
    assert.equal(ui.find(render(), buttonId), null, `${buttonId} must be hidden when unsupported`);
    available = true;

    let focused = 0;
    button.props.onClick({ currentTarget: { focus: () => { focused += 1; } } });
    assert.ok(ui.find(render(), 'agy-restart-dialog'));
    assert.equal(ui.find(render(), 'agy-restart-running-warning'), null);
    ui.find(render(), 'agy-restart-cancel').props.onClick();
    assert.equal(ui.find(render(), 'agy-restart-dialog'), null);
    assert.equal(focused, 1);
    assert.equal(calls, 0);

    running = true;
    ui.find(render(), buttonId).props.onClick();
    assert.ok(ui.find(render(), 'agy-restart-running-warning'));
    assert.match(ui.collectText(ui.find(render(), 'agy-restart-confirm')), /仍要重启/);

    restartImpl = async () => { throw new Error('restart-denied'); };
    ui.find(render(), 'agy-restart-confirm').props.onClick();
    await flush();
    assert.equal(calls, 1);
    assert.match(ui.collectText(ui.find(render(), 'agy-restart-dialog')), /restart-denied/);
    assert.equal(ui.find(render(), 'agy-restart-confirm').props.disabled, false);

    restartImpl = async () => {};
    ui.find(render(), 'agy-restart-confirm').props.onClick();
    await flush();
    assert.equal(calls, 2);
    assert.equal(ui.find(render(), 'agy-restart-confirm').props.disabled, true);
    assert.equal(ui.find(render(), 'agy-restart-cancel').props.disabled, true);
    timers.findLast(timer => timer.ms === 15000).fn();
    assert.match(ui.collectText(ui.find(render(), 'agy-restart-dialog')), /请手动完全退出/);
    assert.equal(ui.find(render(), 'agy-restart-confirm').props.disabled, false);
  }
});

function createPanelHarness(accountsData, opts = {}, hooks = {}) {
  const componentStates = new Map();
  const prevHookSignatures = new Map();
  const currentHookCalls = new Map();
  let activeComponent = 'default';
  let hookIdx = 0;
  const recordHook = name => {
    if (!hooks.strictHooks) return;
    let list = currentHookCalls.get(activeComponent);
    if (!list) { list = []; currentHookCalls.set(activeComponent, list); }
    list.push(name);
  };
  const React = {
    Component: class Component {
      constructor(props) { this.props = props; this.state = {}; }
    },
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    Fragment: 'fragment',
    useId: () => {
      recordHook('useId');
      return 'tip-1';
    },
    useRef: initial => {
      recordHook('useRef');
      if (!componentStates.has(activeComponent)) componentStates.set(activeComponent, []);
      return componentStates.get(activeComponent)[hookIdx++] ??= { current: initial };
    },
    useState: init => {
      recordHook('useState');
      if (!componentStates.has(activeComponent)) componentStates.set(activeComponent, []);
      const states = componentStates.get(activeComponent);
      const i = hookIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      return [states[i], val => { states[i] = typeof val === 'function' ? val(states[i]) : val; }];
    },
    useEffect: (fn, deps) => {
      recordHook('useEffect');
      if (typeof hooks.useEffect === 'function') hooks.useEffect(fn, deps);
    },
    useSyncExternalStore: (_, getSnap) => {
      recordHook('useSyncExternalStore');
      return getSnap();
    }
  };
  const dashboardCode = readFileSync(new URL('../lib/dashboard.mjs', import.meta.url), 'utf8').replaceAll('export function', 'function');
  const helperCode = readFileSync(new URL('../lib/account-helpers.mjs', import.meta.url), 'utf8').replaceAll('export function', 'function');
  const panelsCode = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  const context = vm.createContext({
    React,
    ReactDOM: hooks.ReactDOM,
    Wz: hooks.NativeModal,
    Intl,
    URL,
    __agyToZhTw: toZhTw,
    ...(hooks.i18n ? { __agyI18n: hooks.i18n } : {}),
    window: hooks.window || { addEventListener() {}, removeEventListener() {} },
    ...hooks.browserGlobals,
    location: { pathname: '/' },
    ...(hooks.localStorage ? { localStorage: hooks.localStorage } : {}),
    document: hooks.document || { createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, querySelector: hooks.querySelector || (() => null) },
    setInterval: hooks.setInterval || (() => 1),
    clearInterval: hooks.clearInterval || (() => {}),
    setTimeout: hooks.setTimeout || (() => 1),
    clearTimeout: hooks.clearTimeout || (() => {}),
    UP: 'row',
    TP: 'card',
    VP: 'section',
    Uy: 'button',
    XP: 'switch',
    k0: hooks.k0 ?? 'disclosure',
    dq: props => ({ type: 'icon', props, children: [] }),
    Sy: 'tooltip',
    navigator: hooks.navigator ?? { clipboard: { writeText: async text => { hooks.onClipboardWrite?.(text); } } },
    HC: hooks.Popover || 'popover',
    IC: 'popover-trigger',
    JC: 'popover-content',
    kT: 'select',
    lT: 'select-trigger',
    mT: 'select-menu',
    nT: 'select-item'
  });
  vm.runInContext(`(() => { ${dashboardCode}\n${helperCode}\nglobalThis.__agyDashboard = { modelIdentity, timestampToMs, resolveWeeklyQuotaWindow, dateRange, summarizeRequests, subscriptionIdentity, distributionModels, summarizeDevices, distributionDevices, projectIdentity, summarizeProjects, distributionProjects }; globalThis.__agyAccounts = { resolveCurrentAccount, quotaGroupMeta, resolveModelQuotaGroup, accountBucketStatus, summarizeAccountQuota, formatRelativeTime, formatResetCountdown, formatCompactCountdown, accountInitials, selectAutoSwitchCandidate, weeklyPaceSummary }; globalThis.__agyQuota = { weeklyPaceSummary }; })();`, context);
  vm.runInContext(panelsCode, context);
  const currentOpts = { enabled: true, language: 'zh-CN', overviewRange: 'weeklyQuota', titlebarQuickPanel: true, multiAccount: true, accountSwitcher: true, accountViewMode: 'list', accountQuotaWindow: '5h', autoSwitchAccount: false, autoSwitchQuotaGroup: 'any', proxyEnabled: false, ...opts };
  const panels = context.__agyPanels({
    version: '2.15.0',
    platform: hooks.platform || '',
    motion: hooks.motion,
    bindings: hooks.bindings || undefined,
    t: v => v,
    defaults: hooks.defaults || currentOpts,
    options: () => currentOpts,
    fxRate: () => (typeof hooks.fxRate === 'function' ? hooks.fxRate() : hooks.fxRate),
    fxRates: () => (typeof hooks.fxRates === 'function' ? hooks.fxRates() : hooks.fxRates),
    settingsError: () => '',
    state: () => (typeof hooks.state === 'function' ? hooks.state() : (hooks.state ?? { contextWindow: { maxTokens: 200000 } })),
    accounts: () => accountsData,
    account: () => hooks.account ?? null,
    accountFetchedAt: () => hooks.accountFetchedAt ?? null,
    dashboard: () => typeof hooks.dashboard === 'function' ? hooks.dashboard() : (hooks.dashboard ?? null),
    proxyStatus: () => typeof hooks.proxyStatus === 'function' ? hooks.proxyStatus() : (hooks.proxyStatus ?? null),
    capabilities: () => hooks.capabilities ?? { plan: 'Google AI Ultra', planId: 'g1-ultra-tier', email: 'alice@example.com', name: 'Alice Chen' },
    estimates: () => hooks.estimates ?? [],
    subscribe: () => () => {},
    revision: () => 0,
    request: (m, p) => (hooks.request ? hooks.request(m, p) : Promise.resolve({ status: 'idle' })),
    change: patch => { Object.assign(currentOpts, patch); hooks.onChange?.(patch); return Promise.resolve(); },
    loadDashboard: force => { hooks.onLoadDashboard?.(force); return Promise.resolve(typeof hooks.dashboard === 'function' ? hooks.dashboard() : hooks.dashboard); },
    loadAccounts: () => { hooks.onLoadAccounts?.(); return Promise.resolve(accountsData); },
    loadProxyStatus: () => { hooks.onLoadProxyStatus?.(); return Promise.resolve(typeof hooks.proxyStatus === 'function' ? hooks.proxyStatus() : hooks.proxyStatus); },
    testProxy: url => (hooks.testProxy ? hooks.testProxy(url) : Promise.resolve({ ok: true, latencyMs: 35 })),
    detectProxies: () => (hooks.detectProxies ? hooks.detectProxies() : Promise.resolve({ ok: true, candidates: [], recommended: null })),
    isRemoteSsh: () => Boolean(typeof hooks.isRemoteSsh === 'function' ? hooks.isRemoteSsh() : hooks.isRemoteSsh),
    beamPreview: () => typeof hooks.beamPreview === 'function' ? hooks.beamPreview() : Boolean(hooks.beamPreview),
    setBeamPreview: v => hooks.onSetBeamPreview?.(v),
    openManagementTab: tab => hooks.onOpenManagementTab?.(tab),
    openNativeSettings: () => hooks.onOpenSettings?.(),
    refreshAccountQuotas: id => {
      hooks.onRefreshQuotas?.(id);
      return hooks.refreshAccountQuotasImpl ? hooks.refreshAccountQuotasImpl(id) : Promise.resolve({ ok: true });
    },
    refreshAccountCredentials: id => { hooks.onRefreshCredentials?.(id); return Promise.resolve({ ok: true }); },
    switchingInProgress: () => Boolean(hooks.switchingInProgress?.()),
    switchAccount: (id, options) => (hooks.switchAccountImpl ? hooks.switchAccountImpl(id, options) : Promise.resolve({ ok: true })),
    startAddAccount: alias => (hooks.startAddAccountImpl ? hooks.startAddAccountImpl(alias) : Promise.resolve({ ok: true })),
    loginSession: () => (hooks.loginSession ? hooks.loginSession() : { active: false, authUrl: '', mode: 'none', canSwitchToAuthCode: false }),
    onLoginSessionChange: cb => (hooks.onLoginSessionChange ? hooks.onLoginSessionChange(cb) : () => {}),
    switchLoginToAuthCode: opts => (hooks.switchLoginToAuthCode ? hooks.switchLoginToAuthCode(opts) : Promise.resolve({ active: false, authUrl: '', mode: 'none', canSwitchToAuthCode: false })),
    submitLoginAuthCode: code => (hooks.submitLoginAuthCode ? hooks.submitLoginAuthCode(code) : Promise.resolve({ accepted: false, retryError: '' })),
    cancelAccountLogin: () => hooks.onCancelAccountLogin?.(),
    updateNotice: () => (typeof hooks.updateNotice === 'function' ? hooks.updateNotice() : (hooks.updateNotice ?? null)),
    updateInstallState: () => (hooks.updateInstallState ?? { status: 'idle' }),
    consumeExpandUpdateNotes: () => Boolean(hooks.expandUpdateNotes),
    consumeScrollToAbout: () => Boolean(hooks.scrollToAbout),
    openUpdateSettings: () => hooks.onOpenUpdateSettings?.(),
    canRestartAntigravity: () => Boolean(hooks.canRestartAntigravity?.()),
    restartAntigravity: () => hooks.restartAntigravity?.(),
    syncUpdateResult: res => hooks.onSyncUpdateResult?.(res),
    isTurnRunning: () => Boolean(hooks.isTurnRunning?.()),
    betaProviders: () => (typeof hooks.betaProviders === 'function' ? hooks.betaProviders() : hooks.betaProviders),
    betaProvidersList: () => (hooks.betaProvidersList ? hooks.betaProvidersList() : Promise.resolve({ ok: true, providers: [] })),
    betaProviderSave: payload => (hooks.betaProviderSave ? hooks.betaProviderSave(payload) : Promise.resolve({ ok: true, provider: payload, providers: [payload] })),
    betaProviderDelete: id => (hooks.betaProviderDelete ? hooks.betaProviderDelete(id) : Promise.resolve({ ok: true, removed: true, providers: [] })),
    betaAiListModels: params => (hooks.betaAiListModels ? hooks.betaAiListModels(params) : Promise.resolve({ ok: true, models: [] })),
    betaAiTest: params => (hooks.betaAiTest ? hooks.betaAiTest(params) : Promise.resolve({ ok: true, latencyMs: 42, model: params?.model || '' })),
    betaClearTranslateCache: () => (hooks.betaClearTranslateCache ? hooks.betaClearTranslateCache() : Promise.resolve({ ok: true })),
    externalWorkers: () => (typeof hooks.externalWorkers === 'function' ? hooks.externalWorkers() : hooks.externalWorkers),
    externalWorkerDetail: id => (typeof hooks.externalWorkerDetail === 'function' ? hooks.externalWorkerDetail(id) : null),
    listExternalWorkers: opts => (hooks.listExternalWorkers ? hooks.listExternalWorkers(opts) : Promise.resolve({ ok: true, enabled: false, codex: { available: false, version: '', source: '', path: '', defaultModel: '', defaultEffort: '', models: [] }, providers: [], activeWorkers: [], recentWorkers: [] })),
    getExternalWorkerStatus: opts => (hooks.getExternalWorkerStatus ? hooks.getExternalWorkerStatus(opts) : Promise.resolve({ ok: true, active: [], recent: [] })),
    getExternalWorkerDetail: id => (hooks.getExternalWorkerDetail ? hooks.getExternalWorkerDetail(id) : Promise.resolve({ ok: true, session: null })),
    sendExternalWorkerMessage: (id, prompt, permission) => (hooks.sendExternalWorkerMessage ? hooks.sendExternalWorkerMessage(id, prompt, permission) : Promise.resolve({ ok: true, started: true, sessionId: id })),
    abortExternalWorker: id => (hooks.abortExternalWorker ? hooks.abortExternalWorker(id) : Promise.resolve({ ok: true, sessionId: id, signaled: true })),
    clearExternalWorkers: opts => (hooks.clearExternalWorkers ? hooks.clearExternalWorkers(opts) : Promise.resolve({ ok: true, cleared: 0 })),
    deleteExternalWorker: id => (hooks.deleteExternalWorker ? hooks.deleteExternalWorker(id) : Promise.resolve({ ok: true, deleted: true })),
    openExternalSubagent: (id, o) => hooks.openExternalSubagent?.(id, o),
    closeExternalSubagent: () => hooks.closeExternalSubagent?.(),
    expandExternalSubagentFullscreen: hooks.expandExternalSubagentFullscreen ? id => hooks.expandExternalSubagentFullscreen(id) : undefined,
    dockExternalSubagent: hooks.dockExternalSubagent ? id => hooks.dockExternalSubagent(id) : undefined,
    selectAuxSubagent: id => hooks.selectAuxSubagent?.(id),
    activeAuxSubagent: () => (typeof hooks.activeAuxSubagent === 'function' ? hooks.activeAuxSubagent() : ''),
    getAuxPaneWidth: () => (typeof hooks.getAuxPaneWidth === 'function' ? hooks.getAuxPaneWidth() : 520),
    setAuxPaneWidth: (w, o) => (typeof hooks.setAuxPaneWidth === 'function' ? hooks.setAuxPaneWidth(w, o) : w),
    consumeRequestedTab: () => (typeof hooks.consumeRequestedTab === 'function' ? hooks.consumeRequestedTab() : ''),
    consumeRequestedExternalSubagent: () => (typeof hooks.consumeRequestedExternalSubagent === 'function' ? hooks.consumeRequestedExternalSubagent() : ''),
    externalReturnPath: () => (typeof hooks.externalReturnPath === 'function' ? hooks.externalReturnPath() : ''),
    returnFromPowertools: () => hooks.returnFromPowertools?.(),
    windowsDirectLauncher: () => (typeof hooks.windowsDirectLauncher === 'function' ? hooks.windowsDirectLauncher() : (hooks.windowsDirectLauncher ?? null)),
    refreshWindowsDirectLauncher: () => (hooks.refreshWindowsDirectLauncher ? hooks.refreshWindowsDirectLauncher() : Promise.resolve(null)),
    createWindowsDirectLauncher: () => (hooks.createWindowsDirectLauncher ? hooks.createWindowsDirectLauncher() : Promise.resolve({ ok: true, exists: true })),
    removeWindowsDirectLauncher: () => (hooks.removeWindowsDirectLauncher ? hooks.removeWindowsDirectLauncher() : Promise.resolve({ ok: true, exists: false })),
    revealWindowsDirectLauncher: () => (hooks.revealWindowsDirectLauncher ? hooks.revealWindowsDirectLauncher() : Promise.resolve({ ok: true }))
  });
  function resolveBoundaryTree(node) {
    if (node == null || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(resolveBoundaryTree);
    if (typeof node.type === 'function') return resolveBoundaryTree(renderChild(node));
    return {
      ...node,
      children: Array.isArray(node.children) ? node.children.map(resolveBoundaryTree) : resolveBoundaryTree(node.children)
    };
  }
  function renderChild(node) {
    const prevComp = activeComponent;
    const prevIdx = hookIdx;
    activeComponent = `${prevComp}>${node.type.name || 'fn'}:${node.props?.key ?? ''}`;
    hookIdx = 0;
    if (hooks.strictHooks) currentHookCalls.set(activeComponent, []);
    try {
      const props = { ...node.props, children: node.children };
      if (node.type.prototype && typeof node.type.prototype.render === 'function') {
        const inst = new node.type(props);
        inst.props = props;
        if (typeof node.type.getDerivedStateFromError === 'function') {
          try {
            return resolveBoundaryTree(inst.render());
          } catch (err) {
            inst.state = { ...(inst.state || {}), ...(node.type.getDerivedStateFromError(err) || {}) };
            inst.componentDidCatch?.(err);
            return inst.render();
          }
        }
        return inst.render();
      }
      const rendered = node.type(props);
      if (hooks.strictHooks) {
        const sig = (currentHookCalls.get(activeComponent) || []).join(',');
        if (prevHookSignatures.has(activeComponent) && prevHookSignatures.get(activeComponent) !== sig) {
          throw new Error(`Minified React error #310 (${activeComponent}): hooks changed from [${prevHookSignatures.get(activeComponent)}] to [${sig}]`);
        }
        prevHookSignatures.set(activeComponent, sig);
      }
      return rendered;
    } finally {
      activeComponent = prevComp;
      hookIdx = prevIdx;
    }
  }
  function collectText(node) {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(collectText).join(' ');
    if (typeof node === 'object') {
      if (typeof node.type === 'function') return collectText(renderChild(node));
      const children = Array.isArray(node.children) ? node.children : [node.children];
      return [collectText(children), collectText(node.props?.label), collectText(node.props?.rightElement), collectText(node.props?.headerRight), collectText(node.props?.extraContent)].filter(Boolean).join(' ');
    }
    return '';
  }
  function find(node, id) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) { for (const item of node) { const r = find(item, id); if (r) return r; } return null; }
    if (node.props?.['data-testid'] === id) return node;
    if (typeof node.type === 'function') return find(renderChild(node), id);
    for (const value of [...(Array.isArray(node.children) ? node.children : [node.children]), node.props?.label, node.props?.rightElement, node.props?.headerRight, node.props?.extraContent]) {
      const r = find(value, id);
      if (r) return r;
    }
    return null;
  }
  function findAll(node, pred, out = []) {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { for (const item of node) findAll(item, pred, out); return out; }
    if (pred(node)) out.push(node);
    if (typeof node.type === 'function') return findAll(renderChild(node), pred, out);
    for (const value of [...(Array.isArray(node.children) ? node.children : [node.children]), node.props?.label, node.props?.rightElement, node.props?.headerRight, node.props?.extraContent]) {
      findAll(value, pred, out);
    }
    return out;
  }
  return {
    renderOverview: dashboard => { activeComponent = 'overview'; hookIdx = 0; return panels.Overview({ dashboard }); },
    renderEventTable: (dashboard, errors = false) => { activeComponent = errors ? 'errors' : 'requests'; hookIdx = 0; return panels.EventTable({ dashboard, errors }); },
    renderSwitcher: () => { activeComponent = 'switcher'; hookIdx = 0; return panels.AccountSwitcher(); },
    renderRecovery: account => { activeComponent = 'recovery'; hookIdx = 0; return resolveBoundaryTree(panels.PreviousAccountRecovery({ account })); },
    renderQuickPopover: () => { activeComponent = 'quick-popover'; hookIdx = 0; return panels.QuickPopover(); },
    renderPage: () => { activeComponent = 'page'; hookIdx = 0; return panels.Page(); },
    renderOverviewQuota: () => { activeComponent = 'overview-quota'; hookIdx = 0; return panels.OverviewQuota(); },
    renderOverviewExternalWorkers: () => { activeComponent = 'overview-external-workers'; hookIdx = 0; return panels.OverviewExternalWorkers(); },
    renderSubagentWorkspace: (props = {}) => { activeComponent = 'subagent-workspace'; hookIdx = 0; return panels.SubagentWorkspaceView(props); },
    renderDockedSubagentPane: (props = {}) => { activeComponent = 'docked-subagent-pane'; hookIdx = 0; return panels.DockedSubagentPane(props); },
    renderQuotas: () => { activeComponent = 'quotas'; hookIdx = 0; return panels.Quotas(); },
    renderPricing: dashboard => { activeComponent = 'pricing'; hookIdx = 0; return panels.Pricing({ dashboard }); },
    renderSettings: () => { activeComponent = 'settings'; hookIdx = 0; return panels.Settings(); },
    setOptions: patch => Object.assign(currentOpts, patch),
    renderSidebar: props => { activeComponent = 'sidebar'; hookIdx = 0; return panels.Sidebar(props); },
    renderProgress: () => { activeComponent = 'progress'; hookIdx = 0; return panels.Progress(); },
    hookSignatures: () => new Map(prevHookSignatures),
    renderAbout: () => { activeComponent = 'about'; hookIdx = 0; return panels.About(); },
    unmountComponent: name => { for (const k of [...componentStates.keys()]) if (k === name || k.startsWith(`${name}>`)) componentStates.delete(k); },
    collectText,
    find,
    findAll
  };
}

test('Issue #275 pauses dashboard polling while hidden or outside dashboard tabs and resumes once when visible', () => {
  const loads = [];
  const intervals = new Set();
  const visibilityListeners = new Set();
  const effects = [];
  const queued = [];
  let requestedSubagent = '';
  const document = {
    hidden: true,
    createElement: () => ({ dataset: {}, remove() {} }),
    head: { append() {} },
    querySelector: () => null,
    addEventListener(type, listener) { if (type === 'visibilitychange') visibilityListeners.add(listener); },
    removeEventListener(type, listener) { if (type === 'visibilitychange') visibilityListeners.delete(listener); }
  };
  const ui = createPanelHarness(null, { externalSubagents: true }, {
    document,
    useEffect: (effect, deps) => queued.push({ effect, deps }),
    consumeRequestedExternalSubagent: () => { const id = requestedSubagent; requestedSubagent = ''; return id; },
    onLoadDashboard: force => loads.push(force),
    setInterval(fn, delay) { const timer = { fn, delay }; intervals.add(timer); return timer; },
    clearInterval: timer => intervals.delete(timer)
  });
  const render = () => {
    queued.length = 0;
    const tree = ui.renderPage();
    queued.forEach(({ effect, deps }, i) => {
      const previous = effects[i];
      if (deps && previous?.deps?.length === deps.length && deps.every((dep, j) => Object.is(dep, previous.deps[j]))) return;
      previous?.cleanup?.();
      effects[i] = { deps, cleanup: effect() };
    });
    return tree;
  };
  const unmount = () => {
    for (const effect of effects.splice(0)) effect.cleanup?.();
    ui.unmountComponent('page');
  };
  const setHidden = hidden => {
    document.hidden = hidden;
    for (const listener of visibilityListeners) listener();
  };
  const assertPaused = listenerCount => {
    assert.equal(intervals.size, 0);
    assert.equal(visibilityListeners.size, listenerCount);
  };
  const activeTimer = () => {
    assert.equal(visibilityListeners.size, 1);
    assert.deepEqual([...intervals].map(timer => timer.delay), [15000]);
    return [...intervals][0];
  };

  let tree = render();
  assertPaused(1);
  assert.deepEqual(loads, []);
  setHidden(false);
  const timer = activeTimer();
  setHidden(false);
  assert.equal(activeTimer(), timer);
  assert.deepEqual(loads, [false]);
  timer.fn();
  assert.deepEqual(loads, [false, false]);

  document.hidden = true;
  timer.fn();
  setHidden(true);
  assertPaused(1);
  assert.equal(loads.length, 2);
  setHidden(false);
  assert.notEqual(activeTimer(), timer);
  assert.equal(loads.length, 3);

  for (const tab of ['settings', 'quota']) {
    ui.find(tree, `agy-tab-${tab}`).props.onClick();
    tree = render();
    setHidden(true);
    setHidden(false);
    assertPaused(0);
    assert.equal(loads.length, 3);
  }
  for (const tab of ['overview', 'requests', 'errors', 'pricing']) {
    const previousTimer = [...intervals][0];
    const previousLoads = loads.length;
    ui.find(tree, `agy-tab-${tab}`).props.onClick();
    tree = render();
    assert.notEqual(activeTimer(), previousTimer);
    assert.equal(loads.length, previousLoads + 1);
  }

  unmount();
  assertPaused(0);
  requestedSubagent = 'sub_no_dashboard';
  const previousLoads = loads.length;
  assert.equal(render().props.initialSessionId, 'sub_no_dashboard');
  assertPaused(0);
  assert.equal(loads.length, previousLoads);
  unmount();
});

test('titlebar quick overview pauses dashboard and proxy polling while hidden, resumes once, and stops on close', () => {
  const document = Object.assign(new EventTarget(), {
    hidden: false, createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, querySelector: () => null
  });
  const timers = new Map(), effects = [], loads = [];
  const ui = createPanelHarness(null, { enabled: true, titlebarQuickPanel: true }, {
    document,
    useEffect: effect => effects.push(effect),
    setInterval: (fn, delay) => { timers.set(fn, delay); return fn; },
    clearInterval: fn => timers.delete(fn),
    onLoadDashboard: () => loads.push('dashboard'),
    onLoadProxyStatus: () => loads.push('proxy')
  });
  const toggle = () => ui.find(ui.renderQuickPopover(), 'agy-titlebar-quick-trigger').props.onClick();
  const mountEffects = () => {
    effects.length = 0;
    ui.renderQuickPopover();
    const cleanups = effects.map(effect => effect());
    return () => cleanups.forEach(cleanup => cleanup?.());
  };
  const setHidden = hidden => { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); };
  const pollTimers = () => [...timers].filter(([, delay]) => delay === 15000).map(([fn]) => fn);

  toggle();
  const cleanupOpen = mountEffects();
  assert.deepEqual(loads, ['dashboard', 'proxy'], 'Opening starts one initial load');
  assert.equal(pollTimers().length, 1);
  const [tick] = pollTimers();
  document.hidden = true;
  tick();
  setHidden(true);
  assert.deepEqual(loads, ['dashboard', 'proxy'], 'Hidden windows do not call the sidecar');
  assert.equal(pollTimers().length, 0);
  setHidden(false);
  setHidden(false);
  assert.deepEqual(loads, ['dashboard', 'proxy', 'dashboard', 'proxy']);
  assert.equal(pollTimers().length, 1);
  toggle();
  cleanupOpen();
  const cleanupClosed = mountEffects();
  setHidden(true);
  setHidden(false);
  assert.equal(pollTimers().length, 0);
  assert.equal(loads.length, 4);
  cleanupClosed();
});

test('AccountSwitcher, Quotas, and Settings implement master switch risk warning, Argon group, integrated native settings, and refresh controls', () => {
  const now = Date.now();
  const realAccounts = [
    {
      id: 'acct-1',
      email: 'alice@example.com',
      name: 'Alice Chen',
      alias: '主力号',
      avatarUrl: 'data:image/jpeg;base64,AAAA',
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
      disabled: false,
      hasCredential: true,
      syncedAtMs: now,
      lastUsedAtMs: now,
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.86, resetTimeMs: now + 3600_000 }, { bucketId: 'g-w', window: 'weekly', remainingFraction: 0.42, resetTimeMs: now + 4 * 86400_000 }] },
        { displayName: 'Claude and GPT models', buckets: [{ bucketId: 'c-5h', window: '5h', remainingFraction: 0.94, resetTimeMs: now + 3600_000 }, { bucketId: 'c-w', window: 'weekly', remainingFraction: 0.77, resetTimeMs: now + 5 * 86400_000 }] }
      ]
    },
    {
      id: 'acct-2',
      email: 'bob@example.com',
      name: 'Bob Lin',
      alias: '',
      avatarUrl: '',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      disabled: false,
      hasCredential: true,
      syncedAtMs: now - 300_000,
      lastUsedAtMs: now - 300_000,
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 1, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Claude and GPT models', buckets: [{ bucketId: 'c-5h', window: '5h', remainingFraction: 1, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Gemini 4 Argon', buckets: [{ bucketId: 'gemini-argon-wtu-weekly', window: 'weekly', remainingFraction: 1, resetTimeMs: now + 6 * 86400_000 }] }
      ]
    },
    {
      id: 'acct-3',
      email: 'backup@example.com',
      name: 'Backup Dev',
      alias: '',
      avatarUrl: '',
      tier: { id: 'g1-plus-tier', name: 'Google AI Plus' },
      disabled: true,
      hasCredential: true,
      syncedAtMs: now - 600_000,
      lastUsedAtMs: now - 600_000,
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.1, resetTimeMs: now - 60_000 }] }
      ]
    }
  ];

  // Master switch OFF: hides switcher & accounts management, Settings opens risk confirmation dialog before enabling
  const changes = [];
  const offUi = createPanelHarness({ activeId: 'acct-1', accounts: realAccounts }, { multiAccount: false }, { onChange: p => changes.push(p) });
  assert.equal(offUi.renderSwitcher(), null);
  assert.equal(offUi.find(offUi.renderQuotas(), 'agy-accounts-overview'), null);
  let settingsTree = offUi.renderSettings();
  offUi.find(settingsTree, 'agy-settings-cat-accounts').props.onClick();
  settingsTree = offUi.renderSettings();
  const masterToggle = offUi.find(settingsTree, 'agy-setting-multiAccount');
  assert.ok(masterToggle);
  assert.equal(offUi.find(settingsTree, 'agy-setting-accountSwitcher'), null);
  masterToggle.props.onCheckedChange(true);
  assert.equal(changes.length, 0);
  settingsTree = offUi.renderSettings();
  const riskDialog = offUi.find(settingsTree, 'agy-multi-account-risk-dialog');
  assert.ok(riskDialog);
  assert.ok(offUi.collectText(riskDialog).includes('Google'));
  offUi.find(riskDialog, 'agy-multi-account-risk-confirm').props.onClick();
  assert.deepEqual(changes.map(c => ({ ...c })), [{ multiAccount: true }]);

  // Master switch ON: test Switcher trigger & popover
  let settingsOpened = 0;
  const refreshedQuotas = [];
  const refreshedCreds = [];
  const listUi = createPanelHarness(
    { activeId: 'acct-1', accounts: realAccounts },
    { multiAccount: true, accountViewMode: 'list' },
    {
      onOpenSettings: () => settingsOpened++,
      onRefreshQuotas: id => refreshedQuotas.push(id),
      onRefreshCredentials: id => refreshedCreds.push(id)
    }
  );
  let swTree = listUi.renderSwitcher();
  const trigger = listUi.find(swTree, 'agy-account-switcher-trigger');
  assert.ok(trigger);
  const triggerImgs = listUi.findAll(trigger, n => n.type === 'img');
  assert.equal(triggerImgs.length, 1);
  assert.equal(triggerImgs[0].props.src, 'data:image/jpeg;base64,AAAA');
  const triggerText = listUi.collectText(trigger);
  assert.ok(triggerText.includes('Alice Chen'));
  assert.ok(triggerText.includes('主力号'));
  assert.equal(/\b周\s*\d+%/.test(triggerText), false);
  assert.equal(triggerText.includes('20x'), false);
  assert.equal(triggerText.includes('\u00b7'), false);

  // Open switcher popover: verify Argon + inline 5h/周 tags, window toggle + icon-only refresh button, native Settings entry, disabled row non-clickable
  trigger.props.onClick();
  swTree = listUi.renderSwitcher();
  const popText = listUi.collectText(swTree);
  assert.ok(popText.includes('Alice Chen'));
  assert.ok(popText.includes('Bob Lin'));
  assert.ok(popText.includes('Argon'));
  assert.ok(popText.includes('5h'));
  assert.ok(popText.includes('周'));
  assert.ok(popText.includes('86%'));
  assert.ok(popText.includes('更新于 '));
  assert.ok(popText.includes('设置'));
  assert.equal(popText.includes('刷新全部额度'), false);
  assert.equal(popText.includes('切换账号'), false);
  assert.equal(popText.includes('5H 限额'), false);
  assert.equal(popText.includes('5 小时限额'), false);
  assert.equal(popText.includes('实时同步'), false);
  assert.equal(popText.includes('已重置'), false);
  assert.equal(listUi.find(swTree, 'agy-account-row-acct-3').props.disabled, true);
  assert.equal(listUi.collectText(listUi.find(swTree, 'agy-account-row-acct-2')).includes('切换'), false);
  const popWinTabs = listUi.find(swTree, 'agy-popover-window-tabs');
  assert.ok(popWinTabs);
  // Switching popover window to weekly updates both popover and list view immediately
  popWinTabs.children[1].props.onClick();
  swTree = listUi.renderSwitcher();
  assert.ok(listUi.collectText(swTree).includes('42%'));
  const weeklyListText = listUi.collectText(listUi.renderQuotas());
  assert.ok(weeklyListText.includes('42%'));
  popWinTabs.children[0].props.onClick();
  swTree = listUi.renderSwitcher();
  assert.ok(listUi.collectText(swTree).includes('86%'));
  const acctSettingsTree = listUi.renderSettings();
  listUi.find(acctSettingsTree, 'agy-settings-cat-accounts').props.onClick();
  const acctTabTree = listUi.renderSettings();
  assert.ok(listUi.find(acctTabTree, 'agy-setting-accountSwitcher'));
  assert.equal(listUi.find(acctTabTree, 'agy-account-quota-window'), null);
  assert.equal(listUi.find(acctTabTree, 'agy-account-view-mode'), null);

  listUi.find(swTree, 'agy-popover-refresh-quotas').props.onClick();
  listUi.find(swTree, 'agy-account-open-settings').props.onClick();
  assert.deepEqual(refreshedQuotas, ['acct-1']);
  assert.equal(settingsOpened, 1);
  assert.equal(listUi.findAll(swTree, n => n.type === 'icon' && (n.props?.name === 'person_add' || n.props?.name === 'tune')).length, 0);

  // Quotas list view: Argon label, disabled hides switch button, active-only quota refresh without redundant cred/inactive refresh buttons
  const listQuotas = listUi.renderQuotas();
  assert.ok(listUi.find(listQuotas, 'agy-accounts-table'));
  assert.equal(listUi.find(listQuotas, 'agy-accounts-cards'), null);
  assert.equal(listUi.find(listQuotas, 'agy-accounts-refresh-quotas'), null);
  assert.equal(listUi.find(listQuotas, 'agy-accounts-refresh-creds'), null);
  assert.ok(listUi.find(listQuotas, 'agy-refresh-quota-acct-1'));
  assert.equal(listUi.find(listQuotas, 'agy-refresh-cred-acct-1'), null);
  assert.equal(listUi.find(listQuotas, 'agy-refresh-quota-acct-2'), null);
  assert.equal(listUi.find(listQuotas, 'agy-refresh-cred-acct-2'), null);
  assert.ok(listUi.find(listQuotas, 'agy-switch-account-acct-2'));
  assert.equal(listUi.find(listQuotas, 'agy-switch-account-acct-3'), null);
  const listText = listUi.collectText(listQuotas);
  assert.ok(listText.indexOf('当前账号额度') < listText.indexOf('账号管理与切换'));
  assert.ok(listText.includes('Argon'));
  assert.ok(listText.includes('Plus 1'));
  assert.ok(listText.includes('账号已禁用'));
  assert.equal(listText.includes('实时同步'), false);
  assert.equal(listText.includes('\u00b7'), false);
  listUi.find(listQuotas, 'agy-refresh-quota-acct-1').props.onClick();
  assert.deepEqual(refreshedQuotas, ['acct-1', 'acct-1']);

  // Quotas card view: icon-only action buttons (no mixed text labels), Argon label, disabled hides switch button, zero middle dots
  const cardUi = createPanelHarness({ activeId: 'acct-1', accounts: realAccounts }, { multiAccount: true, accountViewMode: 'card' });
  const cardQuotas = cardUi.renderQuotas();
  assert.ok(cardUi.find(cardQuotas, 'agy-accounts-cards'));
  assert.equal(cardUi.find(cardQuotas, 'agy-accounts-table'), null);
  assert.ok(cardUi.find(cardQuotas, 'agy-refresh-quota-acct-1'));
  assert.equal(cardUi.find(cardQuotas, 'agy-refresh-quota-acct-2'), null);
  assert.equal(cardUi.find(cardQuotas, 'agy-refresh-cred-acct-2'), null);
  assert.equal(cardUi.find(cardQuotas, 'agy-switch-account-acct-3'), null);
  assert.equal(cardUi.collectText(cardUi.find(cardQuotas, 'agy-switch-account-acct-2')), '');
  assert.equal(cardUi.collectText(cardUi.find(cardQuotas, 'agy-rename-account-acct-2')), '');
  const cardText = cardUi.collectText(cardQuotas);
  assert.ok(cardText.includes('Argon'));
  assert.ok(cardText.includes('更新于 '));
  for (const banned of ['实时同步', '额度充裕', '部分限额接近耗尽', '切入后自动刷新最新额度', '5 小时已回满', '已重置（预计 100%）', '\u00b7']) {
    assert.equal(cardText.includes(banned), false, `Unexpected text: ${banned}`);
  }
});


test('Overview shows expired quota and reconciles request totals with Health tooltips', () => {
  const now = Date.now();
  const day = 86_400_000;
  const rangeStart = now - 4 * day;
  const ui = createPanelHarness(null, { multiAccount: false }, {
    account: { groups: [{ buckets: [{ bucketId: 'gemini-weekly', resetTimeMs: rangeStart, remainingFraction: 0.5 }] }] }
  });
  const request = (id, timestampMs, status, retryErrors = []) => ({ id, timestampMs, model: 'Gemini', status, retryErrors });
  const tree = ui.renderOverview({ requests: [
    request('success', rangeStart + 1000, 'success', ['429', '503']),
    request('recorded-with-success', rangeStart + 2000, 'recorded'),
    request('recorded-alone', rangeStart + day + 60_000, 'recorded')
  ] });
  assert.equal(ui.collectText(ui.find(tree, 'agy-range-summary')), '本轮周限额已过重置时间，待刷新最新周期');
  const [requestsCard] = ui.findAll(tree, node => node.props?.className === 'pt-card pt-metric');
  assert.equal(ui.collectText(ui.findAll(requestsCard, node => node.props?.className === 'pt-value')[0]), '3');
  assert.match(ui.collectText(requestsCard), /1 成功\s+0 错误\s+2 已记录\s+2 重试错误/);

  const [row] = ui.findAll(tree, node => node.props?.className === 'pt-health-row');
  assert.match(ui.collectText(row), /100%/);
  const cells = ui.findAll(row, node => node.props?.className === 'pt-health-cell');
  assert.equal(cells[0].props['data-pt-tip'], '1/1 成功 + 1 已记录 / 2 重试错误');
  assert.equal(cells[8].props['data-pt-tip'], '1 已记录');
  assert.ok(cells[8].props.style.background);
  assert.equal(cells[1].props['data-pt-tip'], '无请求');
  assert.equal(cells[1].props.style, undefined);
});

test('Overview defaults to Current weekly quota (本轮周限额内用量), displays exact reset timestamps without middle dots, and exposes Settings control', () => {
  const now = Date.now();
  const resetSec = Math.floor((now + 6 * 86400_000 + 15 * 3600_000) / 1000);
  const cycleStartMs = resetSec * 1000 - 7 * 86400_000;

  const ui = createPanelHarness(
    null,
    { multiAccount: false },
    {
      account: {
        groups: [
          {
            displayName: 'Gemini Models',
            buckets: [
              { bucketId: 'gemini-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 0.99 }, resetTime: { seconds: BigInt(resetSec), nanos: 0 } }
            ]
          },
          {
            displayName: 'Claude and GPT models',
            buckets: [
              { bucketId: 'claude-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 1 }, resetTime: null }
            ]
          }
        ]
      },
      accountFetchedAt: now
    }
  );

  const overviewTree = ui.renderOverview({
    requests: [
      // Pre-cycle Gemini request -> excluded
      { id: 'pre', model: 'Gemini 4 Carbon (High)', timestampMs: cycleStartMs - 60_000, durationMs: 1000, inputTokens: 9_000_000, cacheReadTokens: 0, outputTokens: 1000, costUsd: 18, status: 'success' },
      // Cycle-triggering request starting 400ms before cycleStartMs -> included & safe in Health buckets
      { id: 'trig', model: 'Gemini 4 Carbon (High)', timestampMs: cycleStartMs - 400, durationMs: 1200, inputTokens: 100_000, cacheReadTokens: 50_000, outputTokens: 50_000, costUsd: 0.71, status: 'success' }
    ]
  });

  const rangeBtn = ui.find(overviewTree, 'agy-range');
  assert.ok(rangeBtn);
  assert.ok(ui.collectText(rangeBtn).includes('本轮周限额内用量'));
  assert.ok(ui.find(overviewTree, 'agy-range-weeklyQuota'));

  const summaryEl = ui.find(overviewTree, 'agy-range-summary');
  const summaryText = ui.collectText(summaryEl);
  assert.ok(summaryText.includes('重置'));
  assert.equal(summaryText.includes('\u00b7'), false);

  const tokenTotal = ui.collectText(ui.find(overviewTree, 'agy-distribution-tokens-total'));
  assert.equal(tokenTotal, '200K');

  const settingsTree = ui.renderSettings();
  // Redundant overviewRange row is removed from Settings (Overview retains its own live range picker)
  assert.equal(ui.find(settingsTree, 'agy-setting-row-overviewRange'), null);
  // User bubble tint defaults to off and hides color swatch row until enabled
  assert.ok(ui.find(settingsTree, 'agy-setting-row-userBubbleTint'));
  assert.equal(ui.find(settingsTree, 'agy-setting-row-userBubbleColor'), null);
  const bubbleUi = createPanelHarness(null, { multiAccount: false, userBubbleTint: true, userBubblePreset: 'ocean' });
  const bubbleSettings = bubbleUi.renderSettings();
  assert.ok(bubbleUi.find(bubbleSettings, 'agy-setting-row-userBubbleColor'));
  assert.ok(bubbleUi.find(bubbleSettings, 'agy-bubble-preset-accent'));
  assert.ok(bubbleUi.find(bubbleSettings, 'agy-bubble-preset-ocean'));
  assert.ok(bubbleUi.find(bubbleSettings, 'agy-bubble-preview'));

  // Untouched 100% weekly quota across all pools renders explicit 100% untouched label
  const untouchedUi = createPanelHarness(
    null,
    { multiAccount: false },
    {
      account: {
        groups: [
          { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 1 }, resetTime: null }] }
        ]
      },
      accountFetchedAt: now
    }
  );
  const untouchedTree = untouchedUi.renderOverview({ requests: [] });
  const untouchedText = untouchedUi.collectText(untouchedUi.find(untouchedTree, 'agy-range-summary'));
  assert.ok(untouchedText.includes('本轮周限额尚未开始消耗（剩余 100%）'));
  assert.equal(untouchedText.includes('\u00b7'), false);

  // Loading state (dashboard === null) shows equal-height skeleton instead of fake zeros or empty text
  const skelOverview = untouchedUi.renderOverview(null);
  assert.ok(untouchedUi.find(skelOverview, 'agy-overview-skeleton'));
  assert.equal(untouchedUi.find(skelOverview, 'agy-usage-heatmap'), null);
  const skelEvents = untouchedUi.renderEventTable(null, false);
  assert.ok(untouchedUi.find(skelEvents, 'agy-events-skeleton'));
  assert.equal(untouchedUi.find(skelEvents, 'agy-requests-table'), null);
});

test('quota tracker account timeline isolates multi-account quota estimates and guards pre-upgrade mixed history', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-timeline-'));
  try {
    const tracker = createQuotaTracker(dir);
    const base = 1_795_000_000_000;
    const rates = [{ model: 'gemini-neon', input: 2, output: 12, cache: 0.2 }];
    const makeReq = (id, ts, inputTokens = 500_000) => ({
      id,
      model: 'Gemini 4 Neon (High)',
      timestampMs: ts,
      durationMs: 1000,
      inputTokens,
      cacheReadTokens: 0,
      outputTokens: 10_000
    });

    // Account A (Ultra) uses 4 large requests in the first hour
    const ultraReqs = [1, 2, 3, 4].map(i => makeReq(`u${i}`, base + i * 60_000, 1_000_000));
    const ultraRes = tracker.observe(
      [{ buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: base + 5 * 3600_000 }] }],
      ultraReqs,
      rates,
      base + 5 * 60_000,
      'ultra@example.com'
    );
    assert.equal(ultraRes.estimates[0].observedRequests, 4);
    assert.equal(tracker.emailAt(base + 60_000), 'ultra@example.com');

    // Switch to Account B (Plus) at base + 10 min; Plus makes 3 small requests
    const switchAt = base + 10 * 60_000;
    tracker.recordAccount('plus@example.com', switchAt);
    const plusReqs = [1, 2, 3].map(i => makeReq(`p${i}`, switchAt + i * 60_000, 100_000));
    const plusRes = tracker.observe(
      [{ buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.8, resetTimeMs: switchAt + 5 * 3600_000 }] }],
      [...ultraReqs, ...plusReqs],
      rates,
      switchAt + 5 * 60_000,
      'plus@example.com'
    );
    // Plus MUST count only its own 3 small requests, NOT Ultra's 4 large requests
    assert.equal(plusRes.estimates[0].observedRequests, 3);
    assert.ok(plusRes.estimates[0].estimateUsd < ultraRes.estimates[0].estimateUsd);
    assert.deepEqual(tracker.accounts(), ['plus@example.com', 'ultra@example.com']);

    // Reload from disk preserves timeline
    const reloaded = createQuotaTracker(dir);
    assert.equal(reloaded.emailAt(base + 60_000), 'ultra@example.com');
    assert.equal(reloaded.emailAt(switchAt + 60_000), 'plus@example.com');

    // Pre-upgrade existing multi-account user (knownAccountCount > 1 on empty timeline) keeps old requests unattributed
    const dirUpgrade = mkdtempSync(join(tmpdir(), 'agy-quota-upgrade-'));
    try {
      const upgraded = createQuotaTracker(dirUpgrade);
      const upgradeNow = base + 30 * 60_000;
      const upRes = upgraded.observe(
        [{ buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: upgradeNow + 5 * 3600_000 }] }],
        ultraReqs,
        rates,
        upgradeNow,
        'plus@example.com',
        { knownAccountCount: 2 }
      );
      assert.equal(upgraded.emailAt(base + 60_000), '');
      assert.equal(upRes.estimates[0].observedRequests, 0);
      assert.equal(upRes.estimates[0].estimateUsd, null);
    } finally {
      rmSync(dirUpgrade, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('EventTable and Overview filter requests by account when multiple accounts exist and stay clean for single account', () => {
  const now = Date.now();
  const accountsData = {
    activeId: 'a1',
    accounts: [
      { id: 'a1', email: 'alice@example.com', name: 'Alice', alias: '主力号' },
      { id: 'a2', email: 'bob@example.com', name: 'Bob', alias: '备用号' }
    ]
  };
  const ui = createPanelHarness(accountsData, { multiAccount: true });
  const multiDash = {
    activeAccountEmail: 'alice@example.com',
    accountEmails: ['alice@example.com', 'bob@example.com'],
    requests: [
      { id: 'r1', model: 'Gemini 4 Neon', timestampMs: now - 20_000, status: 'success', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, costUsd: 0.01, accountEmail: 'alice@example.com' },
      { id: 'r2', model: 'Claude Opus 5.5', timestampMs: now - 10_000, status: 'success', inputTokens: 2000, cacheReadTokens: 0, outputTokens: 300, costUsd: 0.02, accountEmail: 'bob@example.com' }
    ]
  };

  // Defaults to active account (alice@example.com) when active account has rows (hides redundant per-row account subtitle)
  const reqTree = ui.renderEventTable(multiDash, false);
  const acctFilter = ui.find(reqTree, 'agy-account-filter');
  assert.ok(acctFilter);
  assert.ok(ui.collectText(acctFilter).includes('主力号 (alice@example.com)'));
  assert.equal(ui.findAll(reqTree, n => n.type === 'tr' && typeof n.props?.key === 'string' && n.props.key.startsWith('req:')).length, 1);
  assert.equal(ui.findAll(reqTree, n => n.props?.['data-testid'] === 'agy-request-account').length, 0);

  // Switching account filter to all shows both accounts with their aliases
  const allOption = ui.find(reqTree, 'agy-account-filter-all');
  assert.ok(allOption);
  allOption.props.onClick();
  const reqTreeAll = ui.renderEventTable(multiDash, false);
  const badges = ui.findAll(reqTreeAll, n => n.props?.['data-testid'] === 'agy-request-account').map(n => ui.collectText(n));
  assert.deepEqual(badges, ['主力号', '备用号']);

  // Single-account mode hides account filter cleanly
  const singleUi = createPanelHarness(null, { multiAccount: false });
  const singleTree = singleUi.renderEventTable({
    activeAccountEmail: 'alice@example.com',
    accountEmails: ['alice@example.com'],
    requests: [{ id: 'r1', model: 'Gemini 4 Neon', timestampMs: now - 5_000, status: 'success', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 100, accountEmail: 'alice@example.com' }]
  }, false);
  assert.equal(singleUi.find(singleTree, 'agy-account-filter'), null);
});

test('quota tracker backfills multi-account timeline from existing quota-samples.json and accounts.json without affecting single-account users', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-timeline-backfill-'));
  try {
    const tOther = 1_795_200_000_000;
    const tActiveFirst = tOther + 3600_000;
    const tColdStart = tActiveFirst + 24 * 3600_000;
    writeFileSync(join(dir, 'quota-samples.json'), JSON.stringify([
      { id: 'bob@example.com::gemini-5h', resetTimeMs: tOther + 18000_000, active: true, lastAt: tOther + 2000 },
      { id: 'alice@example.com::gemini-5h', resetTimeMs: tActiveFirst + 18000_000, active: true, lastAt: tActiveFirst },
      { id: 'alice@example.com::gemini-weekly', resetTimeMs: tColdStart + 5 * 86400_000, active: true, lastAt: tColdStart - 60_000 }
    ]));
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify({
      activeId: 'a1',
      accounts: [
        { id: 'a1', email: 'alice@example.com', lastUsedAtMs: tColdStart },
        { id: 'a2', email: 'bob@example.com', lastUsedAtMs: tOther }
      ]
    }));
    // Simulate cold-start timeline that only had the post-upgrade timestamp
    writeFileSync(join(dir, 'account-timeline.json'), JSON.stringify([
      { email: 'alice@example.com', sinceMs: tColdStart }
    ]));

    const tracker = createQuotaTracker(dir);
    assert.deepEqual(tracker.timeline(), [
      { email: 'bob@example.com', sinceMs: tOther },
      { email: 'alice@example.com', sinceMs: tActiveFirst }
    ]);
    assert.equal(tracker.emailAt(tOther - 1000), '');
    assert.equal(tracker.emailAt(tOther + 10_000), 'bob@example.com');
    assert.equal(tracker.emailAt(tActiveFirst + 60_000), 'alice@example.com');
    assert.equal(tracker.emailAt(tColdStart - 10_000), 'alice@example.com');

    // Single-account user with quota-samples.json is NOT prematurely bounded
    const singleDir = mkdtempSync(join(tmpdir(), 'agy-timeline-single-'));
    try {
      writeFileSync(join(singleDir, 'quota-samples.json'), JSON.stringify([
        { id: 'solo@example.com::gemini-5h', resetTimeMs: tColdStart + 18000_000, active: true, lastAt: tActiveFirst }
      ]));
      const solo = createQuotaTracker(singleDir);
      assert.deepEqual(solo.timeline(), []);
      solo.recordAccount('solo@example.com', tColdStart, { knownAccountCount: 1 });
      assert.deepEqual(solo.timeline(), [{ email: 'solo@example.com', sinceMs: 0 }]);
      assert.equal(solo.emailAt(tOther - 86400_000), 'solo@example.com');
    } finally {
      rmSync(singleDir, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('quota tracker uses incremental checkpoint calibration when cross-device usage occurs and OverviewQuota renders compact 5h/weekly pills', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-multidev-'));
  try {
    const tracker = createQuotaTracker(dir);
    const base = 1_795_400_000_000;
    const weeklyReset = base + 6 * 86400_000;
    const rates = [{ model: 'gemini-neon', input: 2, output: 12, cache: 0.2 }];
    const mkReq = (id, ts, inputTokens = 1_000_000) => ({
      id, model: 'Gemini 4 Neon (High)', timestampMs: ts, durationMs: 1000,
      inputTokens, cacheReadTokens: 0, outputTokens: 50_000 // cost = $2 + $0.6 = $2.60
    });

    // Step 1: Another device (Mac) already spent 20% of the weekly quota before Windows starts (fraction = 0.80, 0 local requests)
    const first = tracker.observe(
      [{ buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.80, resetTimeMs: weeklyReset }] }],
      [],
      rates,
      base,
      'alice@example.com'
    );
    assert.equal(first.estimates[0].estimateUsd, null);

    // Step 2: Windows runs 4 local requests ($10.40 total) and weekly fraction drops 0.80 -> 0.72 (local delta = 0.08)
    // True 100% weekly budget = $10.40 / 0.08 = $130 (naive whole-cycle would wrongly give $10.40 / 0.28 = $37.14!)
    const winReqs = [1, 2, 3, 4].map(i => mkReq(`w${i}`, base + i * 60_000));
    const second = tracker.observe(
      [{ buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.72, resetTimeMs: weeklyReset }] }],
      winReqs,
      rates,
      base + 10 * 60_000,
      'alice@example.com'
    );
    assert.equal(second.estimates[0].observedRequests, 4);
    assert.ok(Math.abs(second.estimates[0].estimateUsd - 130) < 0.01, `Expected ~$130, got ${second.estimates[0].estimateUsd}`);

    // Step 3: Another device spends 10% more mid-week (0.72 -> 0.62) with ZERO new local requests -> ignored cleanly!
    const third = tracker.observe(
      [{ buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.62, resetTimeMs: weeklyReset }] }],
      winReqs,
      rates,
      base + 3600_000,
      'alice@example.com'
    );
    assert.ok(Math.abs(third.estimates[0].estimateUsd - 130) < 0.01);

    // Step 4: OverviewQuota renders compact 5h + weekly pills when enabled and stays hidden when disabled
    const accountMock = {
      groups: [
        {
          displayName: 'Gemini Models',
          buckets: [
            { bucketId: 'gemini-weekly', window: 'weekly', remaining: { case: 'remainingFraction', value: 0.72 }, resetTime: { seconds: BigInt(Math.floor(weeklyReset / 1000)) } },
            { bucketId: 'gemini-5h', window: '5h', remaining: { case: 'remainingFraction', value: 0.85 }, resetTime: { seconds: BigInt(Math.floor((base + 14400_000) / 1000)) } }
          ]
        }
      ]
    };
    const offUi = createPanelHarness(null, { multiAccount: false, overviewQuota: false }, { account: accountMock });
    assert.equal(offUi.renderOverviewQuota(), null);
    const onUi = createPanelHarness(null, { multiAccount: false, overviewQuota: true }, { account: accountMock });
    const qTree = onUi.renderOverviewQuota();
    assert.ok(qTree);
    const qText = onUi.collectText(qTree);
    assert.ok(qText.includes('Gemini'));
    assert.ok(qText.includes('85%'));
    assert.ok(qText.includes('72%'));
    assert.equal(qText.includes('\u00b7'), false);
    const qToggle = onUi.find(qTree, 'agy-overview-quota-toggle');
    assert.ok(qToggle);
    assert.equal(qToggle.props['aria-expanded'], true);
    qToggle.props.onClick();
    const collapsedTree = onUi.renderOverviewQuota();
    const collapsedToggle = onUi.find(collapsedTree, 'agy-overview-quota-toggle');
    assert.equal(collapsedToggle.props['aria-expanded'], false);
    const collapsedText = onUi.collectText(collapsedTree);
    assert.ok(collapsedText.includes('当前额度'));
    assert.ok(collapsedText.includes('72%'));
    assert.ok(!collapsedText.includes('Gemini'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createAccountsStore blocks cross-account credential clobbering on email mismatch and relaunches cleanly on completeAdd', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-mismatch-'));
  let clock = 1_795_400_000_000;
  let relaunches = 0;
  const makeToken = (email, rev) => JSON.stringify({
    token: { access_token: `acc-${email}-${rev}`, refresh_token: `rt-${email}` },
    auth_method: 'consumer',
    id_token_email: email
  });
  const emailOf = raw => {
    try { return JSON.parse(raw).id_token_email.toLowerCase(); } catch { return ''; }
  };
  const slots = new Map([['gemini:antigravity', makeToken('alpha@example.com', 1)]]);
  const hashOf = v => `H_${String(v)}`;
  const vault = {
    supported: true,
    slots,
    has: t => slots.has(t),
    inspect(t) {
      if (!slots.has(t)) return { exists: false, hash: '' };
      const raw = slots.get(t);
      const email = emailOf(raw);
      return { exists: true, hash: hashOf(raw), ...(email ? { email } : {}) };
    },
    copy(from, to, { expectedEmail = '' } = {}) {
      if (!slots.has(from)) return { ok: false, error: 'missing source' };
      const raw = slots.get(from);
      const actualEmail = emailOf(raw);
      const expected = String(expectedEmail || '').trim().toLowerCase();
      if (expected && actualEmail && actualEmail !== expected) {
        return { ok: false, mismatch: true, actualEmail, expectedEmail: expected, error: 'mismatch' };
      }
      slots.set(to, raw);
      return { ok: true, bytes: raw.length, hash: hashOf(raw), ...(actualEmail ? { email: actualEmail } : {}) };
    },
    remove: t => { slots.delete(t); return { ok: true }; },
    saveActiveTo(id, opts) { return this.copy('gemini:antigravity', `agy-powertools:account:${id}`, opts); },
    restoreToActive(id, opts) { return this.copy(`agy-powertools:account:${id}`, 'gemini:antigravity', opts); },
    hasSaved(id) { return this.has(`agy-powertools:account:${id}`); },
    inspectSaved(id) { return this.inspect(`agy-powertools:account:${id}`); },
    inspectActive() { return this.inspect('gemini:antigravity'); },
    removeSaved(id) { return this.remove(`agy-powertools:account:${id}`); }
  };

  try {
    const store = createAccountsStore(dir, {
      now: () => clock,
      vault,
      relaunch: () => { relaunches++; return { scheduled: true }; }
    });

    // 1. Initial sync of alpha
    const s1 = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.14, resetTimeMs: clock + 86400_000 }] }]
    });
    const alphaId = s1.activeId;

    // 2. prepareAdd -> sign in as beta -> syncActive -> completeAdd triggers relaunch + pendingSwitch lock
    const prep = store.prepareAdd({ pendingAlias: 'Ultra 20X' });
    assert.equal(prep.backedUpId, alphaId);
    assert.ok(prep.prevCredHash);
    slots.set('gemini:antigravity', makeToken('beta@example.com', 1));
    clock += 5_000;
    const s2 = store.syncActive({
      email: 'beta@example.com',
      name: 'Beta',
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.95, resetTimeMs: clock + 7 * 86400_000 }] }]
    });
    const betaId = s2.activeId;
    assert.notEqual(betaId, alphaId);
    assert.equal(s2.accounts.find(a => a.id === betaId).alias, 'Ultra 20X');

    const completed = store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: prep.prevCredHash });
    assert.equal(completed.ok, true);
    assert.equal(completed.relaunching, true);
    assert.equal(completed.manualRestartRequired, false);
    assert.equal(relaunches, 1);

    // Stale alpha UI poll during shutdown is ignored by pendingSwitch
    const duringShutdown = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    assert.equal(duringShutdown.activeId, betaId);
    // Relaunched as beta clears pendingSwitch
    store.syncActive({ email: 'beta@example.com', name: 'Beta' });

    // 3. Simulate stale language_server refresh overwriting active keyring with a NEW alpha token (different hash!) while UI still displays beta
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 2));
    clock += 3000_000;
    const drifted = store.syncActive({
      email: 'beta@example.com',
      name: 'Beta',
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.08, resetTimeMs: clock + 86400_000 }] }]
    });
    assert.deepEqual(drifted.credentialMismatch, { uiEmail: 'beta@example.com', credentialEmail: 'alpha@example.com' });
    // Beta's vault slot and saved 95% quota MUST remain intact!
    assert.equal(emailOf(slots.get(`agy-powertools:account:${betaId}`)), 'beta@example.com');
    assert.equal(drifted.accounts.find(a => a.id === betaId).groups[0].buckets[0].remainingFraction, 0.95);

    // When UI later catches up and flips to alpha, beta's vault slot stays valid (not wiped by duplicate hash!)
    const reverted = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    assert.equal(reverted.accounts.find(a => a.id === betaId).hasCredential, true);
    assert.equal(reverted.accounts.find(a => a.id === alphaId).hasCredential, true);

    // 4. Even if beta's slot was previously corrupted with an alpha token of a DIFFERENT hash, refreshCredentials & switchAccount catch it via id_token_email
    slots.set(`agy-powertools:account:${betaId}`, makeToken('alpha@example.com', 3));
    const check = store.refreshCredentials({ accountId: betaId });
    assert.equal(check.valid, 0);
    assert.equal(check.invalid, 1);
    assert.equal(check.account.hasCredential, false);
    assert.throws(() => store.switchAccount(betaId), /不一致|重新登录/);

    // 5. prepareAdd does not deadlock when active keyring already mismatches displayed account
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 4));
    const prepMismatch = store.prepareAdd();
    assert.equal(prepMismatch.ok, true);

    // 6. completeAdd does NOT relaunch when nothing changed (cancelled login), and DOES relaunch on same-email token rotation
    const unchanged = store.completeAdd({
      email: 'alpha@example.com',
      prevEmail: 'alpha@example.com',
      prevCredHash: vault.inspectActive().hash
    });
    assert.equal(unchanged.relaunching, false);
    assert.equal(relaunches, 1);

    const prevHash = vault.inspectActive().hash;
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 5));
    const rotated = store.completeAdd({
      email: 'alpha@example.com',
      prevEmail: 'alpha@example.com',
      prevCredHash: prevHash
    });
    assert.equal(rotated.relaunching, true);
    assert.equal(relaunches, 2);

    // Clear pendingSwitch from rotation before testing slow-Redux add
    store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });

    // 7. Slow-Redux race: OAuth wrote gamma@example.com to OS keyring before UI capabilities().email left alpha@example.com.
    // completeAdd MUST adopt gamma instead of restoring alpha's backup over gamma's fresh credential.
    const prepSlow = store.prepareAdd({ pendingAlias: 'Slow UI' });
    slots.set('gemini:antigravity', makeToken('gamma@example.com', 1));
    clock += 6_000;
    const slowComplete = store.completeAdd({
      email: 'alpha@example.com',
      prevEmail: 'alpha@example.com',
      prevCredHash: prepSlow.prevCredHash
    });
    assert.equal(slowComplete.ok, true);
    assert.equal(slowComplete.accountChanged, true);
    assert.equal(slowComplete.relaunching, true);
    assert.equal(relaunches, 3);
    assert.equal(slowComplete.account.email, 'gamma@example.com');
    assert.equal(slowComplete.account.alias, 'Slow UI');
    assert.equal(emailOf(slots.get('gemini:antigravity')), 'gamma@example.com');
    assert.equal(emailOf(slots.get(`agy-powertools:account:${slowComplete.activeId}`)), 'gamma@example.com');
    // Relaunching into gamma clears pendingSwitch and hydrates name cleanly
    const gammaSynced = store.syncActive({ email: 'gamma@example.com', name: 'Gamma' });
    assert.equal(gammaSynced.activeId, slowComplete.activeId);

    // 8. Cancelled login while pre-drifted (UI=gamma, keyring=alpha, hash unchanged) MUST NOT throw or clobber keyring, and clears stale pendingAlias
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 6));
    const prepCancel = store.prepareAdd({ pendingAlias: 'Cancelled Alias' });
    const cancelled = store.completeAdd({
      email: 'gamma@example.com',
      prevEmail: 'gamma@example.com',
      prevCredHash: prepCancel.prevCredHash
    });
    assert.equal(cancelled.ok, true);
    assert.equal(cancelled.relaunching, false);
    assert.equal(cancelled.manualRestartRequired, false);
    assert.equal(relaunches, 3);
    assert.equal(emailOf(slots.get('gemini:antigravity')), 'alpha@example.com');
    // Subsequent new account sync does not inherit the cancelled alias
    slots.set('gemini:antigravity', makeToken('delta@example.com', 1));
    const deltaSynced = store.syncActive({ email: 'delta@example.com', name: 'Delta' });
    assert.equal(deltaSynced.accounts.find(a => a.email === 'delta@example.com').alias, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('accountBucketStatus, summarizeAccountQuota, and accounts store guard unknown/active/skewed resets, disabled buckets, and untouched 100% countdowns', () => {
  const now = 1_795_500_000_000;

  // 1. Unknown rawFraction (null) MUST NOT be fabricated as 100% when resetTimeMs has passed
  const unknownExpired = accountBucketStatus({ bucketId: 'g-5h', window: '5h', remainingFraction: null, resetTimeMs: now - 30_000 }, now);
  assert.equal(unknownExpired.isReset, false);
  assert.equal(unknownExpired.effectiveFraction, null);
  assert.equal(unknownExpired.tone, 'unknown');

  // 2. Active account MUST NOT override live fraction to 100% under slight clock/cache skew
  const activeSkewed = accountBucketStatus({ bucketId: 'g-5h', window: '5h', remainingFraction: 0.34, resetTimeMs: now - 15_000 }, now, { isActive: true });
  assert.equal(activeSkewed.isReset, false);
  assert.equal(activeSkewed.effectiveFraction, 0.34);
  assert.equal(activeSkewed.tone, 'ok');

  // 3. Inactive account snapshot captured AFTER resetTimeMs (syncedAtMs >= resetTimeMs) MUST NOT falsely reset
  const inactiveSkewed = accountBucketStatus(
    { bucketId: 'g-5h', window: '5h', remainingFraction: 0.22, resetTimeMs: now - 20_000 },
    now,
    { isActive: false, syncedAtMs: now - 10_000 }
  );
  assert.equal(inactiveSkewed.isReset, false);
  assert.equal(inactiveSkewed.effectiveFraction, 0.22);
  assert.equal(inactiveSkewed.tone, 'warning');

  // 4. Untouched 100% bucket with explicit description: '' strips placeholder resetTimeMs, while legacy fixture without description keeps it
  const untouchedPlaceholder = accountBucketStatus({ bucketId: 'g-5h', window: '5h', remainingFraction: 1, resetTimeMs: now + 18_000_000, description: '' }, now);
  assert.equal(untouchedPlaceholder.resetTimeMs, null);
  const legacyFull = accountBucketStatus({ bucketId: 'g-5h', window: '5h', remainingFraction: 1, resetTimeMs: now + 18_000_000 }, now);
  assert.equal(legacyFull.resetTimeMs, now + 18_000_000);

  // 5. summarizeAccountQuota filters disabled buckets and propagates syncedAtMs
  const summary = summarizeAccountQuota({
    syncedAtMs: now - 5_000,
    groups: [{
      displayName: 'Gemini Models',
      buckets: [
        { bucketId: 'g-disabled', window: '5h', remainingFraction: 0, resetTimeMs: now + 3600_000, disabled: true },
        { bucketId: 'g-5h', window: '5h', remainingFraction: 0.4, resetTimeMs: now - 10_000 }
      ]
    }]
  }, now);
  assert.equal(summary.groups[0].buckets.length, 1);
  assert.equal(summary.groups[0].buckets[0].bucketId, 'g-5h');
  assert.equal(summary.groups[0].buckets[0].isReset, false);
  assert.equal(summary.groups[0].buckets[0].effectiveFraction, 0.4);

  // 6. Store syncActive with empty groups preserves existing groups and syncedAtMs, and refreshLocalQuotas respects syncedAtMs >= resetTimeMs
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-accuracy-'));
  let clock = now;
  const vault = createFakeVault({ 'gemini:antigravity': 'tok-a' });
  try {
    const store = createAccountsStore(dir, { now: () => clock, vault });
    const s1 = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      groups: [{
        displayName: 'Gemini Models',
        buckets: [
          { bucketId: 'g-5h', window: '5h', remainingFraction: 0.55, resetTimeMs: clock - 5_000 },
          { bucketId: 'g-untouched', window: 'weekly', remainingFraction: 1, resetTimeMs: clock + 604_800_000, description: '' },
          { bucketId: 'g-off', window: '5h', remainingFraction: 0, resetTimeMs: clock + 3600_000, disabled: true }
        ]
      }]
    });
    const alpha = s1.accounts[0];
    assert.equal(alpha.syncedAtMs, now);
    assert.equal(alpha.groups[0].buckets.length, 2);
    assert.equal(alpha.groups[0].buckets[1].resetTimeMs, null);

    // Subsequent syncActive with groups: [] (e.g. startAddAccount fallback) preserves groups and syncedAtMs
    clock += 120_000;
    const s2 = store.syncActive({ email: 'alpha@example.com', name: 'Alpha', groups: [] });
    assert.equal(s2.accounts[0].groups[0].buckets[0].remainingFraction, 0.55);
    assert.equal(s2.accounts[0].syncedAtMs, now);
    assert.equal(s2.accounts[0].lastUsedAtMs, clock);

    // Switch to beta so alpha becomes inactive, then run refreshLocalQuotas -> alpha's skewed bucket (syncedAtMs >= resetTimeMs) stays 0.55
    vault.slots.set('gemini:antigravity', 'tok-b');
    store.syncActive({
      email: 'beta@example.com',
      name: 'Beta',
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: clock + 3600_000 }] }]
    });
    clock += 60_000;
    const refreshed = store.refreshLocalQuotas({ accountId: '' });
    assert.equal(refreshed.accounts.find(a => a.email === 'alpha@example.com').groups[0].buckets[0].remainingFraction, 0.55);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Quotas and AccountSwitcher fuse live active data, fix header identity drift, show popover errors, tick countdowns while open, and flag weekly risk on 5H view', async () => {
  const now = Date.now();
  const accountsData = {
    activeId: 'acct-1',
    accounts: [
      {
        id: 'acct-1',
        email: 'alice@example.com',
        name: 'Alice Chen',
        alias: '主力号',
        tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
        disabled: false,
        hasCredential: true,
        syncedAtMs: now - 120_000,
        lastUsedAtMs: now - 120_000,
        // Stale store snapshot has 90%, while live env.account() has 35% with slightly past resetTime
        groups: [
          { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }
        ]
      },
      {
        id: 'acct-2',
        email: 'bob@example.com',
        name: 'Bob Lin',
        alias: '',
        tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
        disabled: false,
        hasCredential: true,
        syncedAtMs: now - 7_200_000,
        lastUsedAtMs: now - 7_200_000,
        // Expired 5h (estimated 100%) but critical weekly (5%)
        groups: [
          {
            displayName: 'Gemini Models',
            buckets: [
              { bucketId: 'g-5h', window: '5h', remainingFraction: 0.1, resetTimeMs: now - 60_000 },
              { bucketId: 'g-weekly', window: 'weekly', remainingFraction: 0.05, resetTimeMs: now + 3 * 86400_000 }
            ]
          }
        ]
      }
    ]
  };

  const liveAccount = {
    groups: [
      {
        displayName: 'Gemini Models',
        buckets: [
          { bucketId: 'gemini-5h', window: '5h', remaining: { case: 'remainingFraction', value: 0.35 }, resetTime: { seconds: BigInt(Math.floor((now - 5_000) / 1000)) } },
          { bucketId: 'gemini-weekly-pool', remainingFraction: 0.62, resetTimeMs: now + 4 * 86400_000 },
          { bucketId: 'gemini-untouched', window: '5h', remainingFraction: 1, resetTimeMs: now + 18_000_000, description: '' },
          { bucketId: 'gemini-disabled', window: '5h', remainingFraction: 0, resetTimeMs: now + 3600_000, disabled: true }
        ]
      }
    ]
  };

  let intervalCount = 0;
  let clearedCount = 0;
  let lastEffectOpen = undefined;
  let activeCleanup = null;
  const ui = createPanelHarness(
    accountsData,
    { multiAccount: true, accountViewMode: 'list', accountQuotaWindow: '5h' },
    {
      account: liveAccount,
      accountFetchedAt: now,
      useEffect: (fn, deps) => {
        if (!Array.isArray(deps) || deps.length !== 1 || typeof deps[0] !== 'boolean') return;
        if (deps[0] === lastEffectOpen) return;
        lastEffectOpen = deps[0];
        activeCleanup?.();
        activeCleanup = fn() || null;
      },
      setInterval: () => ++intervalCount,
      clearInterval: () => { clearedCount++; },
      refreshAccountQuotasImpl: () => Promise.reject(new Error('刷新接口超时'))
    }
  );

  // 1. Quotas top cards filter disabled bucket, classify weekly via bucketId regex, support remainingFraction,
  //    and fuse live 35% (NOT 90% stale store, NOT 100% false reset) into active row!
  const qTree = ui.renderQuotas();
  const qText = ui.collectText(qTree);
  assert.ok(qText.includes('35.0%'));
  assert.ok(qText.includes('62.0%'));
  assert.ok(qText.includes('100.0%'));
  assert.ok(qText.includes('周限额'));
  assert.equal(/(?:^|[^\d])0\.0%/.test(qText), false);
  const quotaBuckets = ui.findAll(qTree, n => n.props?.className === 'pt-quota');
  assert.equal(quotaBuckets.length, 3);
  assert.equal(ui.collectText(quotaBuckets[2]).includes(':'), false);
  const activeRow = ui.find(qTree, 'agy-account-row-acct-1');
  assert.ok(ui.collectText(activeRow).includes('35%'));
  assert.equal(ui.collectText(activeRow).includes('90%'), false);

  // Inactive row in 5H view shows weekly risk escalation (data-weekly-risk="critical") + ≈100% + 周 5% with zero banned words
  const bobRow = ui.find(qTree, 'agy-account-row-acct-2');
  const bobChip = ui.findAll(bobRow, n => n.props?.className === 'pt-acct-quota-chip')[0];
  assert.equal(bobChip.props['data-estimated'], 'true');
  assert.equal(bobChip.props['data-weekly-risk'], 'critical');
  assert.equal(bobChip.props['data-tone'], 'critical');
  assert.ok(ui.collectText(bobChip).includes('≈100%'));
  assert.ok(ui.collectText(bobChip).includes('周 5%'));
  for (const banned of ['实时同步', '额度充裕', '部分限额接近耗尽', '切入后自动刷新最新额度', '5 小时已回满', '已重置（预计 100%）', '已重置', '\u00b7']) {
    assert.equal(qText.includes(banned), false, `Unexpected banned text in Quotas: ${banned}`);
  }

  // 2. AccountSwitcher: live fusion, periodic now timer while open with cleanup, and inline error display on failed refresh
  let swTree = ui.renderSwitcher();
  assert.equal(intervalCount, 0);
  ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
  swTree = ui.renderSwitcher();
  assert.equal(intervalCount, 1);
  const swActiveRow = ui.find(swTree, 'agy-account-row-acct-1');
  assert.ok(ui.collectText(swActiveRow).includes('35%'));
  await ui.find(swTree, 'agy-popover-refresh-quotas').props.onClick();
  await new Promise(r => setTimeout(r, 10));
  swTree = ui.renderSwitcher();
  const popErr = ui.find(swTree, 'agy-popover-error');
  assert.ok(popErr);
  assert.ok(ui.collectText(popErr).includes('刷新接口超时'));
  // Closing popover clears the periodic timer and stale error
  ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
  swTree = ui.renderSwitcher();
  assert.equal(clearedCount, 1);
  assert.equal(ui.find(swTree, 'agy-popover-error'), null);

  // 3. Quotas top header identity follows capabilities().email when store.activeId temporarily drifts,
  //    and does NOT leak live groups into the mismatched store.activeId row.
  const driftUi = createPanelHarness(
    accountsData,
    { multiAccount: true, accountViewMode: 'list' },
    {
      account: liveAccount,
      capabilities: { plan: 'Google AI Pro', planId: 'g1-pro-tier', email: 'bob@example.com', name: 'Bob Lin' }
    }
  );
  const driftQuotas = driftUi.renderQuotas();
  const topPlanRow = driftUi.find(driftQuotas, 'agy-setting-row-current-plan');
  assert.ok(driftUi.collectText(topPlanRow).includes('bob@example.com'));
  assert.equal(driftUi.collectText(topPlanRow).includes('alice@example.com'), false);
  const driftedAcct1Row = driftUi.find(driftQuotas, 'agy-account-row-acct-1');
  assert.ok(driftUi.collectText(driftedAcct1Row).includes('90%'));
  assert.equal(driftUi.collectText(driftedAcct1Row).includes('35%'), false);
});

test('QuickPopover reuses full panels across all 6 tabs with lazy loading, badge guards, tab memory, and zero middle dots', async () => {
  const now = Date.now();
  const dashboardLoads = [];
  let proxyLoads = 0;
  const openedTabs = [];
  const sampleDashboard = {
    activeAccountEmail: 'alice@example.com',
    accountEmails: ['alice@example.com'],
    pricing: { rates: [{ model: 'gemini-neon', input: 2, output: 12, cache: 0.2 }] },
    requests: [
      { id: 'r1', timestampMs: now - 3600_000, model: 'Gemini 4 Neon', inputTokens: 1000, cacheReadTokens: 3000, outputTokens: 500, costUsd: 0.12, status: 'success', tps: 42, ttftMs: 1200, cacheHitPercent: 75, conversationId: 'conv-1', accountEmail: 'alice@example.com' }
    ],
    errors: [
      { id: 'e1', timestampMs: now - 3200_000, model: 'Claude Sonnet 4', error: 'HTTP 429 rate limited', status: 'error', conversationId: 'conv-1', accountEmail: 'alice@example.com' }
    ]
  };
  const accountsData = {
    activeId: 'acct-1',
    accounts: [{
      id: 'acct-1',
      email: 'alice@example.com',
      name: 'Alice Chen',
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
      disabled: false,
      hasCredential: true,
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.82, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Claude and GPT models', buckets: [{ bucketId: 'c-5h', window: '5h', remainingFraction: 0.18, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Disabled Pool', buckets: [{ bucketId: 'd-5h', window: '5h', disabled: true, remainingFraction: 0.01, resetTimeMs: now + 3600_000 }] }
      ]
    }]
  };

  const ui = createPanelHarness(
    accountsData,
    { enabled: true, titlebarQuickPanel: true, multiAccount: true, overviewRange: '24h' },
    {
      dashboard: sampleDashboard,
      proxyStatus: () => ({ reason: 'active', mismatch: false }),
      onLoadDashboard: force => dashboardLoads.push(force),
      onLoadProxyStatus: () => { proxyLoads++; },
      onOpenManagementTab: tab => openedTabs.push(tab)
    }
  );

  // Settings exposes single titlebarQuickPanel toggle on general tab and composerWorkingBeam on beams tab (default off, hides palette row)
  const settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-setting-titlebarQuickPanel'));
  assert.equal(ui.find(settingsTree, 'agy-setting-row-titlebarQuickPanelMode'), null);
  ui.find(settingsTree, 'agy-settings-cat-beams').props.onClick();
  const beamsSettingsTree = ui.renderSettings();
  assert.ok(ui.find(beamsSettingsTree, 'agy-setting-composerWorkingBeam'));
  assert.equal(ui.find(beamsSettingsTree, 'agy-setting-row-composerWorkingBeamPalette'), null);
  let previewOn = false;
  const beamUi = createPanelHarness(
    accountsData,
    { enabled: true, composerWorkingBeam: true, composerWorkingBeamPalette: 'aurora' },
    { beamPreview: () => previewOn, onSetBeamPreview: v => { previewOn = Boolean(v); } }
  );
  let beamSettings = beamUi.renderSettings();
  beamUi.find(beamSettings, 'agy-settings-cat-beams').props.onClick();
  beamSettings = beamUi.renderSettings();
  assert.ok(beamUi.find(beamSettings, 'agy-setting-row-composerWorkingBeamPalette'));
  assert.equal(beamUi.find(beamSettings, 'agy-beam-palette-aurora')?.props?.['aria-pressed'], true);
  const previewBtn = beamUi.find(beamSettings, 'agy-beam-preview-toggle');
  assert.ok(previewBtn);
  assert.equal(previewBtn.props['aria-pressed'], false);
  previewBtn.props.onClick();
  assert.equal(previewOn, true);
  assert.equal(beamUi.find(beamUi.renderSettings(), 'agy-beam-preview-toggle')?.props?.['aria-pressed'], true);
  // Restore ui back to general tab so subsequent quick-badge assertions inspect default tab cleanly
  ui.find(beamsSettingsTree, 'agy-settings-cat-general').props.onClick();

  // Closed by default: zero lazy loads; ignores disabled 1% bucket, warns on 18% active bucket and shows multiline tooltip + first-time alert callout
  let tree = ui.renderQuickPopover();
  const trigger = ui.find(tree, 'agy-titlebar-quick-trigger');
  assert.ok(trigger);
  assert.equal(ui.find(tree, 'agy-quick-trigger-badge')?.props?.['data-tone'], 'warning');
  assert.equal(trigger.props['aria-label'], 'Powertools 快捷概览（低额度：Claude/GPT 5h 18%）');
  const tipNode = ui.find(tree, 'agy-quick-trigger-tooltip');
  assert.ok(tipNode);
  const tipRows = ui.findAll(tipNode, n => n.props?.className === 'pt-qp-tip-row');
  assert.equal(tipRows.length, 1);
  assert.equal(tipRows[0].props['data-tone'], 'warning');
  assert.equal(ui.collectText(tipRows[0]).trim(), '低额度：Claude/GPT 5h 18%');
  assert.ok(ui.find(tree, 'agy-quick-alert-callout'));
  assert.equal(ui.find(tree, 'agy-quick-popover'), null);
  assert.equal(dashboardLoads.length, 0);
  assert.equal(proxyLoads, 0);

  // Clicking "我知道了" hides both the callout and the corner dot for the current alert event
  ui.find(tree, 'agy-quick-alert-ack').props.onClick();
  tree = ui.renderQuickPopover();
  assert.equal(ui.find(tree, 'agy-quick-alert-callout'), null);
  assert.equal(ui.find(tree, 'agy-quick-trigger-badge'), null);
  assert.ok(ui.find(tree, 'agy-quick-trigger-tooltip'));

  // Multiline tooltip covers critical + warning + pending proxy and "不再提醒" mutes until restored in Settings
  const critProxyUi = createPanelHarness(
    {
      activeId: 'acct-1',
      accounts: [{
        id: 'acct-1',
        email: 'alice@example.com',
        name: 'Alice Chen',
        groups: [
          { displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.06 }] },
          { displayName: 'Claude and GPT models', buckets: [{ bucketId: 'c-w', window: 'weekly', remainingFraction: 0.19 }] }
        ]
      }]
    },
    { enabled: true, titlebarQuickPanel: true, language: 'zh-CN' },
    { proxyStatus: () => ({ reason: 'not-applied', mismatch: true }) }
  );
  let critTree = critProxyUi.renderQuickPopover();
  assert.equal(critProxyUi.find(critTree, 'agy-quick-trigger-badge')?.props?.['data-tone'], 'critical');
  assert.ok(critProxyUi.find(critTree, 'agy-quick-alert-callout'));
  const critTipBox = critProxyUi.find(critTree, 'agy-quick-trigger-tooltip');
  const critRows = critProxyUi.findAll(critTipBox, n => n.props?.className === 'pt-qp-tip-row');
  assert.deepEqual(
    critRows.map(r => [r.props['data-tone'], critProxyUi.collectText(r).trim()]),
    [
      ['critical', '额度告急：Gemini 5h 6%'],
      ['warning', '低额度：Claude/GPT 周 19%'],
      ['warning', '独立代理待重启生效']
    ]
  );
  const critText = critProxyUi.collectText(critTipBox);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) assert.equal(critText.includes(forbidden), false);
  assert.equal(critProxyUi.find(critProxyUi.renderSettings(), 'agy-setting-row-quickBadgeMuted'), null);
  critProxyUi.find(critTree, 'agy-quick-alert-mute').props.onClick();
  critTree = critProxyUi.renderQuickPopover();
  assert.equal(critProxyUi.find(critTree, 'agy-quick-alert-callout'), null);
  assert.equal(critProxyUi.find(critTree, 'agy-quick-trigger-badge'), null);
  const unmuteBtn = critProxyUi.find(critProxyUi.renderSettings(), 'agy-quick-badge-unmute');
  assert.ok(unmuteBtn);
  unmuteBtn.props.onClick();
  critTree = critProxyUi.renderQuickPopover();
  assert.equal(critProxyUi.find(critTree, 'agy-quick-trigger-badge')?.props?.['data-tone'], 'critical');
  assert.ok(critProxyUi.find(critTree, 'agy-quick-alert-callout'));

  const healthyUi = createPanelHarness(
    { activeId: 'acct-1', accounts: [{ id: 'acct-1', email: 'alice@example.com', groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.9 }] }] }] },
    { enabled: true, titlebarQuickPanel: true, language: 'zh-CN' },
    { proxyStatus: () => ({ reason: 'disabled', mismatch: false }) }
  );
  const healthyTree = healthyUi.renderQuickPopover();
  assert.equal(healthyUi.find(healthyTree, 'agy-quick-trigger-badge'), null);
  assert.equal(healthyUi.find(healthyTree, 'agy-quick-alert-callout'), null);
  assert.equal(healthyUi.find(healthyTree, 'agy-quick-trigger-tooltip'), null);
  assert.equal(healthyUi.find(healthyTree, 'agy-titlebar-quick-trigger')?.props?.['aria-label'], 'Powertools 快捷概览');

  // Open -> lazy loads once; all 6 full native components render cleanly with zero middle dots
  trigger.props.onClick();
  assert.deepEqual(dashboardLoads, [false]);
  assert.equal(proxyLoads, 1);

  tree = ui.renderQuickPopover();
  assert.ok(ui.find(tree, 'agy-usage-heatmap'));
  for (const [tabKey, expectedTestId] of [
    ['overview', 'agy-usage-heatmap'],
    ['requests', 'agy-requests-table'],
    ['errors', 'agy-errors-table'],
    ['quota', 'agy-accounts-overview'],
    ['pricing', 'agy-price-table'],
    ['settings', 'agy-about-version']
  ]) {
    ui.find(ui.renderQuickPopover(), `agy-quick-tab-${tabKey}`).props.onClick();
    const pop = ui.find(ui.renderQuickPopover(), 'agy-quick-popover');
    assert.ok(ui.find(pop, expectedTestId), `Expected ${expectedTestId} inside QuickPopover tab ${tabKey}`);
    const tabText = ui.collectText(pop);
    for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
      assert.equal(tabText.includes(forbidden), false, `Forbidden middle dot in tab ${tabKey}`);
    }
  }

  // Manual refresh + open full page remembers active tab ('settings')
  await ui.find(ui.renderQuickPopover(), 'agy-quick-refresh').props.onClick();
  assert.deepEqual(dashboardLoads, [false, true]);
  ui.find(ui.renderQuickPopover(), 'agy-quick-open-full').props.onClick();
  assert.deepEqual(openedTabs, ['settings']);
  assert.equal(ui.find(ui.renderQuickPopover(), 'agy-quick-popover'), null);

  // Reopen restores last tab ('settings')
  ui.find(ui.renderQuickPopover(), 'agy-titlebar-quick-trigger').props.onClick();
  assert.ok(ui.find(ui.renderQuickPopover(), 'agy-about-version'));

  // Disabled toggle renders null
  const offUi = createPanelHarness(accountsData, { enabled: true, titlebarQuickPanel: false });
  assert.equal(offUi.renderQuickPopover(), null);
});

test('Pricing provides standard vs API promo basis switch, clean single-row rates, promo expiry badge, and Overview/Settings integration without middle dots', () => {
  const changes = [];
  const futureUntil = '2099-12-01';
  const sampleDash = {
    pricing: {
      mode: 'standard',
      status: 'live',
      checkedAt: '2026-11-24T10:00:00Z',
      rates: [
        { model: 'gemini-carbon', input: 2, output: 10, cache: 0.1, until: futureUntil, next: { input: 4, output: 20, cache: 0.2 }, source: 'https://aistudio.google.com/docs/pricing' },
        { model: 'gemini-neon', input: 3, output: 15, cache: 0.15, source: 'https://aistudio.google.com/docs/pricing' }
      ]
    },
    requests: [
      { id: 'r1', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: Date.now() - 1000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 500, costUsd: 0.014 }
    ],
    errors: []
  };
  const ui = createPanelHarness(
    { activeId: 'acct-1', accounts: [{ id: 'acct-1', email: 'alice@example.com', name: 'Alice Chen', tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra 20x' }, groups: [] }] },
    { enabled: true, language: 'zh-CN', pricingMode: 'standard', overviewRange: '24h' },
    { onChange: patch => changes.push(patch) }
  );

  // 1. Default standard mode: clean toolbar without bloated context banner, single-line standard prices ($4/$20/$0.2), no promo tag noise
  let priceTree = ui.renderPricing(sampleDash);
  assert.equal(ui.find(priceTree, 'agy-price-context'), null);
  assert.equal(ui.find(priceTree, 'agy-pricing-mode-standard')?.props?.['aria-pressed'], true);
  assert.equal(ui.find(priceTree, 'agy-pricing-mode-promo')?.props?.['aria-pressed'], false);

  const carbonRow = ui.findAll(priceTree, n => n.type === 'tr' && n.props?.['data-model'] === 'gemini-carbon')[0];
  const neonRow = ui.findAll(priceTree, n => n.type === 'tr' && n.props?.['data-model'] === 'gemini-neon')[0];
  assert.ok(carbonRow && neonRow);
  const carbonText = ui.collectText(carbonRow);
  assert.equal(ui.find(carbonRow, 'agy-price-promo-tag'), null);
  assert.equal(carbonText.includes('API 优惠至'), false);
  assert.ok(carbonText.includes('$4'));
  assert.ok(carbonText.includes('$20'));
  assert.equal(carbonText.includes('API 优惠 $2'), false);
  assert.equal(ui.find(carbonRow, 'agy-price-alt'), null);
  assert.equal(ui.find(neonRow, 'agy-price-promo-tag'), null);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(priceTree).includes(forbidden), false);
  }

  // 2. The request table retains the pricing tooltip.
  const ovStd = ui.renderOverview(sampleDash);
  assert.equal(ui.find(ovStd, 'agy-overview-cost-basis'), null);
  const costCard = ui.findAll(ovStd, n => n.props?.className === 'pt-card pt-metric' && ui.collectText(n).includes('费用'))[0];
  assert.ok(ui.collectText(costCard).includes('单次均价'));
  assert.equal(costCard.props['data-pt-tip'], undefined);
  const overviewCostHeader = ui.findAll(ovStd, n => n.type === 'th' && ui.collectText(n) === '费用')[0];
  assert.ok(overviewCostHeader);
  assert.equal(overviewCostHeader.props['data-pt-tip'], undefined);
  const reqStd = ui.renderEventTable(sampleDash, false);
  const costTh = ui.findAll(reqStd, n => n.type === 'th' && n.props?.className?.includes('pt-cost-th'))[0];
  assert.ok(costTh?.props?.['data-pt-tip']?.includes('正式标准单价'));
  let settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-settings-cat-features').props.onClick();
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-setting-row-pricingMode'));
  assert.equal(ui.find(settingsTree, 'agy-pricing-mode-select-standard')?.props?.selected, true);
  assert.ok(ui.collectText(ui.find(settingsTree, 'agy-pricing-mode-select')).includes('正式标准价'));

  // 3. Switch to promo mode via segmented control: shows $2/$10/$0.1 single-row values and active expiry tag
  ui.find(priceTree, 'agy-pricing-mode-promo').props.onClick();
  assert.equal(changes.length, 1);
  assert.equal(changes[0].pricingMode, 'promo');
  priceTree = ui.renderPricing({ ...sampleDash, pricing: { ...sampleDash.pricing, mode: 'promo' } });
  assert.equal(ui.find(priceTree, 'agy-pricing-mode-promo')?.props?.['aria-pressed'], true);
  const promoCarbonRow = ui.findAll(priceTree, n => n.type === 'tr' && n.props?.['data-model'] === 'gemini-carbon')[0];
  const promoTag = ui.find(promoCarbonRow, 'agy-price-promo-tag');
  assert.equal(promoTag?.props?.['data-active'], 'true');
  const promoText = ui.collectText(promoCarbonRow);
  assert.ok(promoText.includes('API 优惠至 2099-11-30'));
  assert.ok(promoText.includes('$2'));
  assert.ok(promoText.includes('$10'));
  assert.equal(promoText.includes('正式 $4'), false);
  assert.equal(ui.find(ui.renderOverview(sampleDash), 'agy-overview-cost-basis'), null);

  // 4. English locale in promo mode shows clean expiry badge with zero middle dots (and hides it in standard mode)
  const enUi = createPanelHarness(
    { activeId: 'acct-1', accounts: [{ id: 'acct-1', email: 'alice@example.com', tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }, groups: [] }] },
    { enabled: true, language: 'en', pricingMode: 'promo' }
  );
  const enTree = enUi.renderPricing({ ...sampleDash, pricing: { ...sampleDash.pricing, mode: 'promo' } });
  const enText = enUi.collectText(enTree);
  assert.ok(enText.includes('API promo thru 2099-11-30'));
  assert.equal(enText.includes('API promo $2'), false);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(enText.includes(forbidden), false);
  }
});

test('Overview and EventTable do not hide remote SSH or unattributed requests behind an empty activeAccountEmail filter (Issue #49)', () => {
  const now = Date.now();
  const remoteDash = {
    isRemoteSsh: true,
    activeAccountEmail: 'alice@example.com',
    accountEmails: [],
    requests: [
      { id: 'r1', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: now - 30000, inputTokens: 12000, cacheReadTokens: 0, outputTokens: 1500, costUsd: 0.078, accountEmail: '' },
      { id: 'r2', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: now - 10000, inputTokens: 8000, cacheReadTokens: 0, outputTokens: 1000, costUsd: 0.052, accountEmail: '' }
    ],
    errors: []
  };
  const ui = createPanelHarness(
    { activeId: 'acct-1', accounts: [{ id: 'acct-1', email: 'alice@example.com', tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }, groups: [] }] },
    { enabled: true, language: 'zh-CN', multiAccount: true, overviewRange: 'weeklyQuota' }
  );
  const ovTree = ui.renderOverview(remoteDash);
  // Filter hidden on SSH remote dashboard and both requests are counted instead of showing 0
  assert.equal(ui.find(ovTree, 'agy-overview-account-filter'), null);
  const ovText = ui.collectText(ovTree);
  assert.ok(ovText.includes('2 成功'));
  assert.ok(ovText.includes('$0.13'));

  // Local multi-account with only unattributed history (hasActiveRows=false) also falls back to 'all' instead of empty 0s
  const localUnattributed = { ...remoteDash, isRemoteSsh: false };
  const localOv = ui.renderOverview(localUnattributed);
  assert.ok(ui.find(localOv, 'agy-overview-account-filter'));
  assert.ok(ui.collectText(localOv).includes('2 成功'));

  // Remote SSH dashboard WITH verified remote account displays account badges and remote-only filter while defaulting to 'all'
  const verifiedRemoteDash = {
    isRemoteSsh: true,
    activeAccountEmail: 'remote@example.com',
    accountEmails: ['remote@example.com'],
    requests: [
      { id: 'r-new', model: 'Gemini 4 Hydrogen (Low)', status: 'success', timestampMs: now - 10000, inputTokens: 13800, cacheReadTokens: 0, outputTokens: 42, costUsd: 0.02, accountEmail: 'remote@example.com' },
      { id: 'r-old', model: 'Gemini 4 Hydrogen (Low)', status: 'success', timestampMs: now - 86400000, inputTokens: 5000, cacheReadTokens: 0, outputTokens: 20, costUsd: 0.01, accountEmail: '' }
    ],
    errors: []
  };
  const verifiedOv = ui.renderOverview(verifiedRemoteDash);
  assert.ok(ui.find(verifiedOv, 'agy-overview-account-filter'));
  assert.ok(ui.collectText(verifiedOv).includes('2 成功'));
  const verifiedReq = ui.renderEventTable(verifiedRemoteDash, false);
  const remoteBadges = ui.findAll(verifiedReq, n => n.props?.['data-testid'] === 'agy-request-account').map(n => ui.collectText(n));
  assert.deepEqual(remoteBadges, ['remote', '未归属']);
});


test('accountSupportsModel blocks incompatible Free/model accounts and rankAutoSwitchCandidates prefers active weekly timers over untouched 100% accounts', async () => {
  const { accountSupportsModel, rankAutoSwitchCandidates } = await import('../lib/account-helpers.mjs');
  const now = 1_700_000_000_000;
  const freeAcct = {
    id: 'free-1', email: 'free@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-free-tier', name: 'Free' },
    groups: [{ displayName: 'Gemini Models', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: null }, { window: 'weekly', remainingFraction: 1, resetTimeMs: null }] }]
  };
  const proUntouched = {
    id: 'pro-fresh', email: 'fresh@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Carbon (High)', 'Claude Opus 5.5'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: null }, { window: 'weekly', remainingFraction: 1, resetTimeMs: null }] },
      { displayName: 'Claude and GPT models', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: null }, { window: 'weekly', remainingFraction: 1, resetTimeMs: null }] }
    ]
  };
  const proTicking = {
    id: 'pro-ticking', email: 'ticking@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Carbon (High)', 'Claude Opus 5.5'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ window: '5h', remainingFraction: 0.7, resetTimeMs: now + 3600_000 }, { window: 'weekly', remainingFraction: 0.6, resetTimeMs: now + 3 * 86400_000 }] },
      { displayName: 'Claude and GPT models', buckets: [{ window: '5h', remainingFraction: 0.7, resetTimeMs: now + 3600_000 }, { window: 'weekly', remainingFraction: 0.6, resetTimeMs: now + 3 * 86400_000 }] }
    ]
  };
  const noClaude = {
    id: 'gemini-only', email: 'gonly@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Carbon (High)'],
    groups: [{ displayName: 'Gemini Models', buckets: [{ window: '5h', remainingFraction: 1, resetTimeMs: null }] }]
  };

  assert.equal(accountSupportsModel(freeAcct, 'Claude Opus 5.5', 'claude'), false);
  assert.equal(accountSupportsModel(freeAcct, 'Orchestrator (Claude Opus 5.5)', 'claude'), false);
  assert.equal(accountSupportsModel(freeAcct, 'Gemini 4 Carbon (High)', 'gemini'), false);
  assert.equal(accountSupportsModel(freeAcct, 'Gemini Carbon (High)', 'gemini'), false);
  assert.equal(accountSupportsModel(freeAcct, 'Gemini Neon (XHigh)', 'gemini'), false);
  assert.equal(accountSupportsModel(noClaude, 'Gemini Carbon (High)', 'gemini'), true);
  assert.equal(accountSupportsModel(noClaude, 'Claude Opus 5.5', 'claude'), false);
  assert.equal(accountSupportsModel(proTicking, 'Orchestrator (Claude Opus 5.5)', 'claude'), true);

  // Ranking prefers pro-ticking (active weekly timer, 60% remaining) over pro-fresh (untouched 100%) and excludes freeAcct/noClaude
  const ranked = rankAutoSwitchCandidates([freeAcct, noClaude, proUntouched, proTicking], 'active', 'claude', now, 0.05, { activeModel: 'Claude Opus 5.5' });
  assert.deepEqual(ranked.map(r => r.acct.id), ['pro-ticking', 'pro-fresh']);
});

test('SwitchConfirmModal clarifies cross-tab running turns and AccountSwitcher surfaces manualRestartRequired notice without middle dots', async () => {
  const accountsData = {
    activeId: 'acct-a',
    vaultSupported: true,
    accounts: [
      { id: 'acct-a', email: 'alpha@example.com', name: 'Alpha', hasCredential: true, disabled: false, groups: [] },
      { id: 'acct-b', email: 'beta@example.com', name: 'Beta', hasCredential: true, disabled: false, groups: [] }
    ]
  };
  const ui = createPanelHarness(accountsData, { enabled: true, multiAccount: true, language: 'zh-CN' }, {
    isTurnRunning: () => true,
    switchAccountImpl: async () => ({ ok: true, relaunching: false, manualRestartRequired: true })
  });

  // 1. Open AccountSwitcher popover & click non-active account -> SwitchConfirmModal warns accurately about active or background turns
  let swTree = ui.renderSwitcher();
  const trigger = ui.find(swTree, 'agy-account-switcher-trigger');
  assert.ok(trigger);
  trigger.props.onClick?.();
  swTree = ui.renderSwitcher();
  const rowB = ui.find(swTree, 'agy-account-row-acct-b');
  assert.ok(rowB);
  rowB.props.onClick();
  swTree = ui.renderSwitcher();
  const warn = ui.find(swTree, 'agy-switch-running-warning');
  assert.ok(warn);
  const warnText = ui.collectText(warn);
  assert.ok(warnText.includes('当前或后台仍有会话正在执行'));
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(warnText.includes(forbidden), false);
  }

  // 2. Confirm switch returning manualRestartRequired -> AccountSwitcher displays visible notice inside popover
  const confirmBtn = ui.find(swTree, 'agy-switch-confirm');
  assert.ok(confirmBtn);
  confirmBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  swTree = ui.renderSwitcher();
  const notice = ui.find(swTree, 'agy-popover-manual-restart');
  assert.ok(notice);
  assert.ok(ui.collectText(notice).includes('手动重启 Antigravity'));
});

test('AddAccountModal exposes copyable OAuth login link while sign-in is active and supports cancel (Issue #56)', async () => {
  const oauthUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=agy&state=xyz';
  let resolveLogin = null;
  let cancelled = 0;
  const copied = [];
  const accountsData = {
    activeId: 'acct-a',
    vaultSupported: true,
    accounts: [{ id: 'acct-a', email: 'alpha@example.com', name: 'Alpha', hasCredential: true, disabled: false, groups: [] }]
  };
  const ui = createPanelHarness(accountsData, { enabled: true, multiAccount: true, language: 'zh-CN' }, {
    loginSession: () => ({ active: true, authUrl: oauthUrl, mode: 'redirect' }),
    onCancelAccountLogin: () => { cancelled++; resolveLogin?.({ ok: false, cancelled: true }); },
    onClipboardWrite: text => copied.push(text),
    startAddAccountImpl: () => new Promise(resolve => { resolveLogin = resolve; })
  });

  // Open AddAccountModal from Quotas page and start sign-in
  let qTree = ui.renderQuotas();
  ui.find(qTree, 'agy-add-account').props.onClick();
  qTree = ui.renderQuotas();
  const dialog = ui.find(qTree, 'agy-add-account-dialog');
  assert.ok(dialog);
  const form = ui.findAll(dialog, n => n.type === 'form')[0];
  form.props.onSubmit({ preventDefault() {} });

  // While busy, OAuth URL box & Copy button render cleanly and copy exact raw URL
  qTree = ui.renderQuotas();
  const oauthBox = ui.find(qTree, 'agy-add-account-oauth-box');
  assert.ok(oauthBox);
  assert.equal(ui.collectText(ui.find(oauthBox, 'agy-add-account-oauth-url')), oauthUrl);
  const copyBtn = ui.find(oauthBox, 'agy-add-account-copy-url');
  assert.ok(copyBtn);
  copyBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(copied, [oauthUrl]);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(oauthBox).includes(forbidden), false);
  }

  // Cancel button cancels active login session cleanly
  const cancelBtn = ui.find(qTree, 'agy-add-account-cancel');
  assert.equal(cancelBtn.props.disabled, false);
  cancelBtn.props.onClick();
  assert.equal(cancelled, 1);
});

test('AccountSwitcher and Quotas support Scheme B SSH multi-account management, degrade cleanly to Scheme A on non-file hosts, and prefer live capabilities email', async () => {
  // 1. Scheme A read-only SSH remote store (e.g. macOS Keychain): AccountSwitcher renders current remote card + live quota, hides Add Account; Quotas shows SSH notice and hides overview
  const sshReadOnlyUi = createPanelHarness(
    {
      isRemoteSsh: true,
      sshHost: 'mac-mini',
      sshManaged: false,
      activeId: 'live-current',
      accounts: [{ id: 'live-current', email: 'remote@example.com', name: 'Remote Dev', tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }, groups: [] }],
      vaultSupported: false,
      vaultReason: '远端主机为 macOS（使用系统钥匙串），暂不支持远端切号，当前仅展示实时账号与额度'
    },
    { enabled: true, multiAccount: true, accountSwitcher: true, language: 'zh-CN' },
    { capabilities: { email: 'remote@example.com', name: 'Remote Dev', plan: 'Google AI Pro', planId: 'g1-pro-tier' } }
  );
  let roSwitcher = sshReadOnlyUi.renderSwitcher();
  assert.ok(roSwitcher, 'Scheme A SSH window should still render bottom-left account card');
  const roTrigger = sshReadOnlyUi.find(roSwitcher, 'agy-account-switcher-trigger');
  assert.ok(sshReadOnlyUi.collectText(roTrigger).includes('remote@example.com'));
  roTrigger.props.onClick();
  roSwitcher = sshReadOnlyUi.renderSwitcher();
  assert.ok(sshReadOnlyUi.find(roSwitcher, 'agy-popover-ssh-badge'));
  assert.ok(sshReadOnlyUi.find(roSwitcher, 'agy-popover-ssh-readonly'));
  assert.equal(sshReadOnlyUi.find(roSwitcher, 'agy-account-add-quick'), null);
  assert.ok(sshReadOnlyUi.find(roSwitcher, 'agy-account-open-settings'));
  const sshQuotas = sshReadOnlyUi.renderQuotas();
  assert.ok(sshReadOnlyUi.find(sshQuotas, 'agy-accounts-ssh-notice'));
  assert.equal(sshReadOnlyUi.find(sshQuotas, 'agy-accounts-overview'), null);
  assert.ok(sshReadOnlyUi.collectText(sshQuotas).includes('remote@example.com'));

  // 2. Scheme B managed SSH remote store: full AccountSwitcher + Add Account + Switch modal + manualReconnectRequired notice + Quotas management with SSH host badge
  const sshManagedUi = createPanelHarness(
    {
      isRemoteSsh: true,
      sshHost: 'myserver',
      sshManaged: true,
      sshUsesCustomConfig: true,
      activeId: 'ssh-a',
      accounts: [
        { id: 'ssh-a', email: 'primary@example.com', name: 'Remote Primary', tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }, hasCredential: true, groups: [] },
        { id: 'ssh-b', email: 'backup@example.com', name: 'Remote Backup', tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' }, hasCredential: true, groups: [] }
      ],
      vaultSupported: true
    },
    { enabled: true, multiAccount: true, accountSwitcher: true, language: 'zh-CN' },
    {
      capabilities: { email: 'primary@example.com', name: 'Remote Primary', plan: 'Google AI Pro', planId: 'g1-pro-tier' },
      switchAccountImpl: async () => ({ ok: true, manualReconnectRequired: true })
    }
  );
  let bSwitcher = sshManagedUi.renderSwitcher();
  sshManagedUi.find(bSwitcher, 'agy-account-switcher-trigger').props.onClick();
  bSwitcher = sshManagedUi.renderSwitcher();
  assert.equal(sshManagedUi.collectText(sshManagedUi.find(bSwitcher, 'agy-popover-ssh-badge')), 'SSH: myserver');
  assert.ok(sshManagedUi.find(bSwitcher, 'agy-account-add-quick'));
  assert.ok(sshManagedUi.find(bSwitcher, 'agy-account-row-ssh-b'));
  // Click second account to open SwitchConfirmModal with SSH-specific language_server & reconnect copy (zero middle dots)
  sshManagedUi.find(bSwitcher, 'agy-account-row-ssh-b').props.onClick();
  bSwitcher = sshManagedUi.renderSwitcher();
  const switchDlg = sshManagedUi.find(bSwitcher, 'agy-account-switch-dialog');
  assert.ok(switchDlg);
  const switchDlgText = sshManagedUi.collectText(switchDlg);
  assert.ok(switchDlgText.includes('language_server'));
  assert.ok(switchDlgText.includes('myserver'));
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(switchDlgText.includes(forbidden), false);
  }
  sshManagedUi.find(switchDlg, 'agy-switch-confirm').props.onClick();
  await new Promise(r => setImmediate(r));
  bSwitcher = sshManagedUi.renderSwitcher();
  assert.ok(sshManagedUi.collectText(sshManagedUi.find(bSwitcher, 'agy-popover-manual-restart')).includes('SSH'));

  const managedQuotas = sshManagedUi.renderQuotas();
  assert.equal(sshManagedUi.find(managedQuotas, 'agy-accounts-ssh-notice'), null);
  assert.ok(sshManagedUi.find(managedQuotas, 'agy-accounts-overview'));
  assert.equal(sshManagedUi.collectText(sshManagedUi.find(managedQuotas, 'agy-accounts-ssh-badge')), 'SSH: myserver');

  // 3. Local store: AccountSwitcher prefers live cap.email when store.activeId lags behind
  const localUi = createPanelHarness(
    {
      activeId: 'acct-old',
      accounts: [
        { id: 'acct-old', email: 'old@example.com', name: 'Old Local', groups: [] },
        { id: 'acct-live', email: 'live@example.com', name: 'Live Window', groups: [] }
      ]
    },
    { enabled: true, multiAccount: true, accountSwitcher: true, language: 'zh-CN' },
    { capabilities: { email: 'live@example.com', name: 'Live Window' } }
  );
  const swTree = localUi.renderSwitcher();
  const triggerText = localUi.collectText(localUi.find(swTree, 'agy-account-switcher-trigger'));
  assert.ok(triggerText.includes('Live Window'));
  assert.ok(triggerText.includes('live@example.com'));
});

test('createAccountsStore tracks onboarding acceptance from app_storage.json and passes onboardingSync only for accepted accounts (Issue #59)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-onboarding-59-'));
  try {
    const appStoragePath = join(dir, 'app_storage.json');
    const vault = createFakeVault({ 'gemini:antigravity': 'tok-alpha' });
    const relaunchCalls = [];
    const store = createAccountsStore(dir, {
      vault,
      appStoragePath,
      relaunch: opts => { relaunchCalls.push(opts || null); return { scheduled: true }; }
    });

    // Account A has accepted onboarding in app_storage.json with isGcpTos = false
    writeFileSync(appStoragePath, JSON.stringify({
      'agy.onboarding.lastLoginUsername': 'alpha@example.com',
      'agy.onboarding.lastLoginIsGcpTos': 'false'
    }));
    const s1 = store.syncActive({ email: 'alpha@example.com', name: 'Alpha', groups: [{ displayName: 'Gemini', buckets: [] }] });
    assert.equal(s1.accounts[0].onboardingAccepted, true);
    assert.equal(s1.accounts[0].isGcpTos, false);

    // Prepare add and completeAdd for brand-new account B (not yet accepted in app_storage.json)
    const prep = store.prepareAdd({ pendingAlias: 'NewB' });
    vault.slots.set('gemini:antigravity', 'tok-beta');
    const added = store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: prep.prevCredHash, triggerRelaunch: true });
    assert.equal(added.accountChanged, true);
    // Brand-new account must NOT suppress its first-time ToS dialog
    assert.equal(relaunchCalls.at(-1), null);

    // After user accepts ToS for B (isGcpTos = true) and enters main UI, syncActive captures B's onboarding state
    writeFileSync(appStoragePath, JSON.stringify({
      'agy.onboarding.lastLoginUsername': 'beta@example.com',
      'agy.onboarding.lastLoginIsGcpTos': 'true'
    }));
    const s2 = store.syncActive({ email: 'beta@example.com', name: 'Beta', groups: [{ displayName: 'Gemini', buckets: [] }] });
    const acctA = s2.accounts.find(a => a.email === 'alpha@example.com');
    const acctB = s2.accounts.find(a => a.email === 'beta@example.com');
    assert.equal(acctB.onboardingAccepted, true);
    assert.equal(acctB.isGcpTos, true);

    // Switching from B -> A passes A's saved onboardingSync (isGcpTos: false)
    store.switchAccount(acctA.id, { triggerRelaunch: true });
    assert.deepEqual(relaunchCalls.at(-1), { onboardingSync: { email: 'alpha@example.com', isGcpTos: false } });

    // Simulate A active again and switch A -> B -> passes B's saved onboardingSync (isGcpTos: true)
    writeFileSync(appStoragePath, JSON.stringify({ 'agy.onboarding.lastLoginUsername': 'alpha@example.com', 'agy.onboarding.lastLoginIsGcpTos': 'false' }));
    store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    store.switchAccount(acctB.id, { triggerRelaunch: true });
    assert.deepEqual(relaunchCalls.at(-1), { onboardingSync: { email: 'beta@example.com', isGcpTos: true } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('快捷浮窗内的字体弹层搜索、重新读取及 Escape 不关闭外层', () => {
  let nestedOpen = true;
  const ui = createPanelHarness(null, { multiAccount: false }, {
    Popover: props => ({ type: 'popover', props, children: props.children }),
    querySelector: selector => nestedOpen && selector.includes('[data-testid="agy-font-picker"]') ? {} : null
  });
  const popover = ui.findAll(ui.renderQuickPopover(), node => node.type === 'popover')[0];
  popover.props.onOpenChange(true);
  for (const type of ['pointerdown', 'keydown']) {
    let canceled = false;
    popover.props.onOpenChange(false, { event: { type, key: 'Escape', target: { closest: () => null } }, cancel: () => { canceled = true; } });
    assert.equal(canceled, true);
    assert.equal(ui.findAll(ui.renderQuickPopover(), node => node.type === 'popover')[0].props.open, true);
  }
  nestedOpen = false;
  popover.props.onOpenChange(false, { event: { target: { closest: () => null } } });
  assert.equal(ui.findAll(ui.renderQuickPopover(), node => node.type === 'popover')[0].props.open, false);
});

test('Sidebar badge, QuickPopover info dot, and About toggles reflect discovered updates cleanly without middle dots (Issue #45)', () => {
  const changes = [];
  let openedUpdateSettings = 0;
  const ui = createPanelHarness(
    { activeId: 'a1', accounts: [{ id: 'a1', email: 'alice@example.com', groups: [] }] },
    { enabled: true, titlebarQuickPanel: true, autoCheckUpdates: true, autoInstallUpdates: false, language: 'zh-CN' },
    {
      onChange: p => changes.push(p),
      onOpenUpdateSettings: () => openedUpdateSettings++,
      updateNotice: {
        status: 'available',
        version: '2.17.0',
        releaseUrl: 'https://github.com/WhiteBr1ck/agy-powertools/releases/tag/v2.17.0',
        notes: '## 中文说明\n- **新功能**：自动检查更新',
        canInstall: true,
        dismissedVersion: ''
      }
    }
  );
  // 1. Sidebar displays compact update pill and clicking it jumps directly to Settings -> About
  const sidebarTree = ui.renderSidebar();
  const sideBadge = ui.find(sidebarTree, 'agy-sidebar-update-badge');
  assert.ok(sideBadge);
  assert.equal(ui.collectText(sideBadge), '新版');
  let prevented = false, stopped = false;
  sideBadge.props.onClick({ preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(openedUpdateSettings, 1);

  // 2. QuickPopover displays calm info dot (no top-right callout banner) with update tooltip row
  const qpTree = ui.renderQuickPopover();
  const qpDot = ui.find(qpTree, 'agy-quick-trigger-badge');
  assert.ok(qpDot);
  assert.equal(qpDot.props['data-tone'], 'info');
  assert.equal(ui.find(qpTree, 'agy-quick-alert-callout'), null);
  assert.ok(ui.collectText(ui.find(qpTree, 'agy-quick-trigger-tooltip')).includes('发现新版本 v2.17.0'));

  // 3. About pre-populates discovered release, install button, release notes, and update switches
  const aboutTree = ui.renderAbout();
  assert.ok(ui.find(aboutTree, 'agy-install-update'));
  assert.ok(ui.collectText(ui.find(aboutTree, 'agy-install-update')).includes('更新至 v2.17.0'));
  assert.ok(ui.find(aboutTree, 'agy-setting-autoCheckUpdates'));
  assert.ok(ui.find(aboutTree, 'agy-setting-autoInstallUpdates'));
  ui.find(aboutTree, 'agy-setting-autoInstallUpdates').props.onCheckedChange(true);
  assert.deepEqual(changes.map(c => ({ ...c })), [{ autoInstallUpdates: true }]);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(aboutTree).includes(forbidden), false);
  }

  // 4. Dismissed version hides Sidebar badge and QuickPopover info dot
  const dismissedUi = createPanelHarness(
    { activeId: 'a1', accounts: [{ id: 'a1', email: 'alice@example.com', groups: [] }] },
    { enabled: true, titlebarQuickPanel: true, autoCheckUpdates: true, language: 'zh-CN' },
    {
      updateNotice: { status: 'available', version: '2.17.0', canInstall: true, dismissedVersion: '2.17.0' }
    }
  );
  assert.equal(dismissedUi.find(dismissedUi.renderSidebar(), 'agy-sidebar-update-badge'), null);
  assert.equal(dismissedUi.find(dismissedUi.renderQuickPopover(), 'agy-quick-trigger-badge'), null);
});

test('createAccountsStore blocks chimera refreshHash collisions, self-heals switchMismatch via fromLsAddress, and defers Windows restore to relaunch-worker (Issue #97)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-97-'));
  let clock = 1_796_000_000_000;
  const makeToken = (email, access, refresh) => JSON.stringify({
    token: { access_token: access, refresh_token: refresh },
    auth_method: 'consumer',
    id_token_email: email
  });
  const parseMeta = raw => {
    try {
      const obj = JSON.parse(raw);
      return {
        email: String(obj.id_token_email || '').trim().toLowerCase(),
        refreshHash: obj.token?.refresh_token ? `rf_${obj.token.refresh_token}` : ''
      };
    } catch {
      return { email: '', refreshHash: '' };
    }
  };
  const slots = new Map([['gemini:antigravity', makeToken('alpha@example.com', 'at-a1', 'rt-alpha')]]);
  let restoreCalls = 0;
  const accountHash = (backend, raw) => backend === 'win32-credman'
    ? createHash('sha256').update(raw).digest('hex').slice(0, 12)
    : 'H_' + raw;
  const makeVault = ({ backend = 'linux-secret-service' } = {}) => ({
    supported: true,
    backend,
    slots,
    probe: () => ({ supported: true, backend, reason: '' }),
    has: t => slots.has(t),
    inspect(t) {
      if (!slots.has(t)) return { exists: false, hash: '' };
      const raw = slots.get(t);
      const { email, refreshHash } = parseMeta(raw);
      return { exists: true, hash: accountHash(backend, raw), ...(email ? { email } : {}), ...(refreshHash ? { refreshHash } : {}) };
    },
    copy(from, to, { expectedEmail = '' } = {}) {
      if (!slots.has(from)) return { ok: false, error: 'missing source' };
      const raw = slots.get(from);
      const { email, refreshHash } = parseMeta(raw);
      const expected = String(expectedEmail || '').trim().toLowerCase();
      if (expected && email && email !== expected) {
        return { ok: false, mismatch: true, actualEmail: email, expectedEmail: expected, error: 'mismatch' };
      }
      slots.set(to, raw);
      return { ok: true, bytes: raw.length, hash: accountHash(backend, raw), ...(email ? { email } : {}), ...(refreshHash ? { refreshHash } : {}) };
    },
    remove: t => { slots.delete(t); return { ok: true }; },
    saveActiveTo(id, opts) { return this.copy('gemini:antigravity', `agy-powertools:account:${id}`, opts); },
    restoreToActive(id, opts) { restoreCalls++; return this.copy(`agy-powertools:account:${id}`, 'gemini:antigravity', opts); },
    hasSaved(id) { return this.has(`agy-powertools:account:${id}`); },
    inspectSaved(id) { return this.inspect(`agy-powertools:account:${id}`); },
    inspectActive() { return this.inspect('gemini:antigravity'); },
    removeSaved(id) { return this.remove(`agy-powertools:account:${id}`); }
  });

  try {
    // 1. Chimera detection in syncActive, completeAdd, switchAccount, and refreshCredentials + snapshot stripping
    const env = { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:41001' };
    const vault = makeVault({ backend: 'linux-secret-service' });
    const store = createAccountsStore(dir, {
      now: () => clock,
      vault,
      env,
      appStoragePath: join(dir, 'app_storage.json'),
      relaunch: () => ({ scheduled: true })
    });

    const s1 = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    const alphaId = s1.activeId;
    // Internal hash fields MUST be stripped from snapshotResponse()
    assert.equal('credHash' in s1.accounts[0], false);
    assert.equal('refreshHash' in s1.accounts[0], false);
    assert.equal('invalidCredHash' in s1.accounts[0], false);
    assert.equal('invalidRefreshHash' in s1.accounts[0], false);

    // Chimera #1 in syncActive: UI claims beta, active token has beta email BUT alpha's refresh_token
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-chimera', 'rt-alpha'));
    const chimeraSync = store.syncActive({ email: 'beta@example.com', name: 'Beta' });
    assert.deepEqual(chimeraSync.credentialMismatch, { uiEmail: 'beta@example.com', credentialEmail: 'alpha@example.com' });
    assert.equal(chimeraSync.accounts.length, 1);

    // Restore alpha cleanly, then test completeAdd chimera guards
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 'at-a1', 'rt-alpha'));
    const prep = store.prepareAdd({ pendingAlias: 'Beta' });
    assert.equal(prep.prevRefreshHash, 'rf_rt-alpha');

    // Chimera #2 in completeAdd: refresh_token changed to rt-new, but id_token_email still alpha while UI says beta
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 'at-b1', 'rt-new'));
    assert.throws(
      () => store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: prep.prevCredHash, prevRefreshHash: prep.prevRefreshHash }),
      /混合登录凭据/
    );

    // Chimera #3 in completeAdd: id_token_email says beta, but refresh_token is still rt-alpha
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-b2', 'rt-alpha'));
    assert.throws(
      () => store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: prep.prevCredHash, prevRefreshHash: prep.prevRefreshHash }),
      /刷新令牌/
    );

    // Clean beta login succeeds
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-b3', 'rt-beta'));
    const added = store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: prep.prevCredHash, prevRefreshHash: prep.prevRefreshHash });
    assert.equal(added.ok, true);
    const betaId = added.activeId;
    assert.notEqual(betaId, alphaId);

    // Pre-restart poll with SAME lsAddress returns pendingSwitchIgnored: true
    const preRestart = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    assert.equal(preRestart.pendingSwitchIgnored, true);
    assert.equal(preRestart.activeId, betaId);

    // Post-restart into WRONG account (DIFFERENT lsAddress!) self-heals immediately:
    // clears pendingSwitch, invalidates beta slot with invalidCredHash/invalidRefreshHash, aligns activeId to alpha without overwriting alpha's vault slot
    const alphaBefore = slots.get(`agy-powertools:account:${alphaId}`);
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 'at-a-restarted', 'rt-alpha'));
    env.ANTIGRAVITY_LS_ADDRESS = '127.0.0.1:41002';
    const mismatched = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    assert.deepEqual(mismatched.switchMismatch, { expectedEmail: 'beta@example.com', actualEmail: 'alpha@example.com' });
    assert.equal(mismatched.activeId, alphaId);
    assert.equal(mismatched.accounts.find(a => a.id === betaId).hasCredential, false);
    assert.equal('invalidCredHash' in mismatched.accounts.find(a => a.id === betaId), false);
    assert.equal('invalidRefreshHash' in mismatched.accounts.find(a => a.id === betaId), false);
    assert.equal(slots.get(`agy-powertools:account:${alphaId}`), alphaBefore);

    // refreshCredentials MUST NOT falsely flip the quarantined/poisoned beta slot back to hasCredential: true
    const afterRefresh = store.refreshCredentials();
    assert.equal(afterRefresh.accounts.find(a => a.id === betaId).hasCredential, false);
    assert.throws(() => store.switchAccount(betaId), /隔离|失效|串号|重新登录/);
    // syncActive alone CANNOT clear quarantine on beta even with a new token (must come from fresh completeAdd with matching UI email + new refreshHash)
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-b4', 'rt-beta-fresh'));
    const blockedSyncRecover = store.syncActive({ email: 'beta@example.com', name: 'Beta' });
    assert.ok(blockedSyncRecover.credentialMismatch);
    assert.equal(blockedSyncRecover.canRecordQuota, false);
    assert.equal(blockedSyncRecover.confirmedQuotaEmail, '');
    assert.equal(store.canRecordQuota('beta@example.com'), false);
    // completeAdd with old refresh_token OR non-matching UI email cannot clear quarantine
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-b-same-rt', 'rt-beta'));
    assert.throws(
      () => store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: 'H_old' }),
      /重新登录/
    );
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-b4', 'rt-beta-fresh'));
    assert.throws(
      () => store.completeAdd({ email: 'alpha@example.com', prevEmail: 'alpha@example.com', prevCredHash: 'H_old' }),
      /重新登录/
    );
    // Fresh completeAdd with matching UI email + new hash + new refreshHash clears quarantine cleanly
    const recoveredAdd = store.completeAdd({ email: 'beta@example.com', prevEmail: 'alpha@example.com', prevCredHash: 'H_old', triggerRelaunch: false });
    assert.equal(recoveredAdd.account.hasCredential, true);
    const recovered = store.syncActive({ email: 'beta@example.com', name: 'Beta' });
    assert.equal(recovered.accounts.find(a => a.id === betaId).hasCredential, true);
    assert.equal(recovered.canRecordQuota, true);
    assert.equal(recovered.confirmedQuotaEmail, 'beta@example.com');
    assert.equal(store.canRecordQuota('beta@example.com'), true);
    assert.equal(store.canRecordQuota('alpha@example.com'), false);
    assert.equal(store.canRecordQuota('alpha@example.com', { multiAccountEnabled: false }), true);

    // Different access_token (different credHash) but SAME refresh_token (same refreshHash) on alpha slot is caught by refreshCredentials & switchAccount
    slots.set(`agy-powertools:account:${alphaId}`, makeToken('alpha@example.com', 'at-different', 'rt-beta-fresh'));
    const dupRf = store.refreshCredentials({ accountId: alphaId });
    assert.equal(dupRf.valid, 0);
    assert.equal(dupRf.invalid, 1);
    assert.equal(dupRf.account.hasCredential, false);
    assert.throws(() => store.switchAccount(alphaId), /重复|重新登录/);

    // Mismatch during prepareAdd does NOT auto-backup into ownerAcct's slot (prevents chimera contamination)
    slots.set(`agy-powertools:account:${alphaId}`, makeToken('alpha@example.com', 'at-a-clean', 'rt-alpha'));
    const alphaSlotBeforeMismatch = slots.get(`agy-powertools:account:${alphaId}`);
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 'at-chimera-overwrite', 'rt-alpha-sus'));
    const prepMismatchNoClobber = store.prepareAdd();
    assert.equal(prepMismatchNoClobber.ok, true);
    assert.equal(prepMismatchNoClobber.backedUpId, '');
    assert.equal(slots.get(`agy-powertools:account:${alphaId}`), alphaSlotBeforeMismatch);

    // 2. Native Windows switchAccount defers restoreToActive to relaunch-worker, threads switchId & profileDir,
    //    guards concurrent switches, NEVER falls back to live restoreInPlace() when blocked/manual, and does NOT mutate activeId prematurely
    const winDir = join(dir, 'win-store');
    mkdirSync(winDir, { recursive: true });
    const winScopePath = join(winDir, 'credential-user-scope');
    writeFileSync(winScopePath, 'old-scope');
    slots.set('gemini:antigravity', makeToken('alpha@example.com', 'at-wa1', 'rt-wa'));
    const winVault = makeVault({ backend: 'win32-credman' });
    const winRelaunchOpts = [];
    let nextRelaunchRes = { scheduled: true };
    const winEnv = { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:42001' };
    const winStore = createAccountsStore(winDir, {
      now: () => clock,
      vault: winVault,
      platform: 'win32',
      env: winEnv,
      appStoragePath: join(winDir, 'app_storage.json'),
      scopePath: winScopePath,
      relaunch: async opts => {
        winRelaunchOpts.push(opts);
        return nextRelaunchRes;
      }
    });
    const ws1 = winStore.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    const wAlphaId = ws1.activeId;
    slots.set('gemini:antigravity', makeToken('beta@example.com', 'at-wb1', 'rt-wb'));
    const ws2 = winStore.syncActive({ email: 'beta@example.com', name: 'Beta' });
    const wBetaId = ws2.activeId;

    restoreCalls = 0;
    const swDeferred = await winStore.switchAccount(wAlphaId, { triggerRelaunch: true });
    assert.equal(swDeferred.ok, true);
    assert.equal(swDeferred.relaunching, true);
    assert.equal(swDeferred.activeId, wBetaId, 'native Windows must NOT mutate activeId before relaunch confirms');
    assert.equal(winStore.confirmedQuotaEmail(), '');
    assert.equal(restoreCalls, 0, 'native Windows relaunch must defer restoreToActive to relaunch-worker');
    const lastOpts = winRelaunchOpts.at(-1);
    assert.equal(lastOpts.credentialSwitch.accountId, wAlphaId);
    assert.equal(lastOpts.credentialSwitch.expectedEmail, 'alpha@example.com');
    assert.ok(lastOpts.credentialSwitch.switchId);
    assert.ok(lastOpts.profileDir);
    assert.equal(lastOpts.clearScopePath, join(lastOpts.profileDir, 'credential-user-scope'));
    assert.equal(existsSync(winScopePath), true, 'scope file stays untouched until worker post-exit');

    // Concurrent switch and prepareAdd are rejected while pendingSwitch is live on native Windows
    assert.throws(() => winStore.switchAccount(wAlphaId, { triggerRelaunch: true }), /正在切换账号/);
    assert.throws(() => winStore.prepareAdd(), /正在切换账号/);

    // Worker ACK with failedSwitchId clears pendingSwitch cleanly WITHOUT quarantining target slot
    writeFileSync(join(winDir, 'relaunch-ack.json'), JSON.stringify({
      nonce: '11111111-2222-3333-4444-555555555555',
      state: 'launched',
      failedSwitchId: lastOpts.credentialSwitch.switchId
    }));
    winEnv.ANTIGRAVITY_LS_ADDRESS = '127.0.0.1:42002';
    const afterWorkerFail = winStore.syncActive({ email: 'beta@example.com', name: 'Beta' });
    assert.equal(afterWorkerFail.switchMismatch.restoreFailed, true);
    assert.equal(afterWorkerFail.credentialMismatch.afterSwitch, true);
    assert.equal(afterWorkerFail.canRecordQuota, false);
    assert.equal(winStore.list().accounts.find(a => a.id === wAlphaId).hasCredential, true, 'failedSwitchId must NOT falsely quarantine unapplied target');

    // Blocked or disabled relaunch on native Windows throws without live restoreInPlace(), leaves active cred & scope untouched, and clears pendingSwitch
    nextRelaunchRes = { scheduled: false, manualRestartRequired: true, reason: 'relaunch-blocked' };
    restoreCalls = 0;
    await assert.rejects(() => winStore.switchAccount(wAlphaId, { triggerRelaunch: true }), /未执行凭据切换/);
    assert.throws(() => winStore.switchAccount(wAlphaId, { triggerRelaunch: false }), /未执行凭据切换/);
    assert.equal(restoreCalls, 0, 'blocked native Windows switch must NEVER fall back to live restoreInPlace');
    assert.equal(parseMeta(slots.get('gemini:antigravity')).email, 'beta@example.com');
    assert.equal(existsSync(winScopePath), true, 'blocked native Windows switch must leave scope file untouched');
    assert.equal(winStore.list().activeId, wBetaId);
    assert.equal(JSON.parse(readFileSync(join(winDir, 'accounts.json'), 'utf8')).pendingSwitch, null);

    // 3. P2 #8: publicAccount strips internal hash & quarantine fields across ALL single-account & pickAutoSwitch RPC responses
    const assertPublicOnly = (acct, label) => {
      assert.ok(acct && typeof acct === 'object', `${label}: expected account object`);
      for (const field of ['credHash', 'refreshHash', 'invalidCredHash', 'invalidRefreshHash', 'quarantined']) {
        assert.equal(field in acct, false, `${label}: leaked internal field ${field}`);
      }
    };
    assertPublicOnly(swDeferred.account, 'switchAccount');
    const renamed = store.renameAccount(alphaId, 'Work');
    assertPublicOnly(renamed.account, 'renameAccount');
    const disabled = store.setDisabled(alphaId, true);
    assertPublicOnly(disabled.account, 'setDisabled');
    store.setDisabled(alphaId, false);
    const refreshedSingle = store.refreshCredentials({ accountId: betaId });
    assertPublicOnly(refreshedSingle.account, 'refreshCredentials');
    const unchangedSwitch = store.switchAccount(betaId);
    assertPublicOnly(unchangedSwitch.account, 'switchAccount(unchanged)');
    const prepNoop = store.prepareAdd();
    const noopAdd = store.completeAdd({
      email: 'beta@example.com',
      prevEmail: 'beta@example.com',
      prevCredHash: prepNoop.prevCredHash,
      prevRefreshHash: prepNoop.prevRefreshHash
    });
    assertPublicOnly(noopAdd.account, 'completeAdd(noop)');
    const autoPick = store.pickAutoSwitch('gemini');
    for (const cand of autoPick.candidates) assertPublicOnly(cand, 'pickAutoSwitch');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Settings renders 5 category tabs, live cross-category search, nested subordinate toggles, removes 3 redundant rows, keeps About visible, and hides nav when disabled', () => {
  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      multiAccount: true,
      composerWorkingBeam: true,
      composerQuotaHalo: true,
      sidebarRunningBeam: true,
      sidebarHideNativeSpinner: true,
      timing: true,
      toolDetails: true,
      sidebarFolderDrop: true,
      sidebarFolderDropPin: false,
      proxyEnabled: false
    }
  );

  // 1. All 5 category tabs render with tablist/tab semantics, default to general, and keep About pinned across every tab
  let tree = ui.renderSettings();
  const catNav = ui.find(tree, 'agy-settings-categories');
  assert.ok(catNav);
  assert.equal(catNav.props.role, 'tablist');
  const expectedCats = [
    ['general', '常规与外观', 'agy-setting-row-language'],
    ['beams', '动效与侧栏', 'agy-setting-row-composerWorkingBeam'],
    ['features', '统计与增强', 'agy-setting-row-pricingMode'],
    ['accounts', '账号与网络', 'agy-setting-row-multiAccount'],
    ['system', '系统与维护', 'agy-setting-row-configTransfer']
  ];
  for (const [id, label] of expectedCats) {
    const tabBtn = ui.find(tree, `agy-settings-cat-${id}`);
    assert.ok(tabBtn, `Missing category tab ${id}`);
    assert.equal(tabBtn.props.role, 'tab');
    assert.equal(ui.collectText(tabBtn).trim(), label);
  }
  assert.equal(ui.find(tree, 'agy-settings-cat-general').props['aria-selected'], true);
  assert.equal(ui.find(tree, 'agy-settings-cat-general').props['aria-current'], 'page');
  assert.ok(ui.find(tree, 'agy-setting-enabled'));
  assert.ok(ui.find(tree, 'agy-setting-row-customFont'));
  assert.ok(ui.find(tree, 'agy-setting-row-titlebarQuickPanel'));
  assert.equal(ui.find(tree, 'agy-setting-row-composerWorkingBeam'), null);
  assert.ok(ui.find(tree, 'agy-about-version'));

  for (const [id, , markerTestId] of expectedCats) {
    ui.find(tree, `agy-settings-cat-${id}`).props.onClick();
    tree = ui.renderSettings();
    assert.equal(ui.find(tree, `agy-settings-cat-${id}`).props['aria-selected'], true);
    assert.equal(ui.find(tree, `agy-settings-cat-${id}`).props['aria-current'], 'page');
    assert.ok(ui.find(tree, markerTestId), `Expected ${markerTestId} on category ${id}`);
    assert.ok(ui.find(tree, 'agy-about-version'), `Expected About visible on category ${id}`);
    // The 3 redundant page-level view preferences never render on any Settings category
    assert.equal(ui.find(tree, 'agy-setting-row-overviewRange'), null);
    assert.equal(ui.find(tree, 'agy-setting-row-accountViewMode'), null);
    assert.equal(ui.find(tree, 'agy-setting-row-accountQuotaWindow'), null);
    assert.equal(ui.find(tree, 'agy-account-view-mode'), null);
    assert.equal(ui.find(tree, 'agy-account-quota-window'), null);
    const tabText = ui.collectText(tree);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(tabText), false, `Forbidden dot on category ${id}`);
  }

  // 2. Live cross-category search works from general tab across all 5 categories & preserves nested sub-panels
  ui.find(tree, 'agy-settings-cat-general').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-settings-search-clear'), null);

  // Search '代理' finds NetworkProxySection while activeCat is 'general'
  ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: '代理' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-settings-search-clear'));
  assert.ok(ui.find(tree, 'agy-setting-proxyEnabled'));
  assert.equal(ui.find(tree, 'agy-setting-row-compact'), null);
  assert.ok(ui.find(tree, 'agy-about-version'));

  // Search English 'proxy' also finds NetworkProxySection
  ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: 'proxy' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-proxyEnabled'));

  // Search '流光' finds both composer & sidebar beams with their nested sub-panels intact
  ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: '流光' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-composerWorkingBeam'));
  assert.ok(ui.find(tree, 'agy-setting-row-composerWorkingBeamPalette'));
  assert.ok(ui.find(tree, 'agy-setting-sidebarRunningBeam'));
  assert.ok(ui.find(tree, 'agy-setting-row-sidebarRunningBeamPalette'));
  assert.ok(ui.find(tree, 'agy-setting-sidebarHideNativeSpinner'));

  // Search 'export' finds System config backup/reset row
  ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: 'export' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-export-settings-btn'));
  assert.ok(ui.find(tree, 'agy-import-settings-btn'));

  // Nonsense query shows clean empty state with zero middle dots; clear button restores active category
  ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: 'zzz-nonexistent-setting-xyz' } });
  tree = ui.renderSettings();
  const emptyCard = ui.find(tree, 'agy-settings-search-empty');
  assert.ok(emptyCard);
  assert.ok(ui.collectText(emptyCard).includes('未找到匹配的设置项'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(emptyCard)), false);
  ui.find(tree, 'agy-settings-search-clear').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-settings-search-empty'), null);
  assert.equal(ui.find(tree, 'agy-settings-search-clear'), null);
  assert.ok(ui.find(tree, 'agy-setting-row-language'));

  // 3. Nested subordinate toggles/controls appear inside pt-bubble-panel when parent is ON and disappear when parent is OFF
  ui.find(tree, 'agy-settings-cat-beams').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-composerQuotaHaloWindow'));
  assert.equal(ui.find(tree, 'agy-setting-row-composerQuotaHaloWindow').props.className, 'pt-bubble-panel');
  const sbDrawer = ui.find(tree, 'agy-setting-row-sidebarRunningBeamPalette');
  assert.ok(ui.find(sbDrawer, 'agy-setting-row-sidebarHideNativeSpinner'));
  assert.ok(ui.find(sbDrawer, 'agy-setting-sidebarHideNativeSpinner'));

  ui.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-toolDetails'));
  assert.ok(ui.find(tree, 'agy-setting-toolDetails'));
  assert.ok(ui.find(tree, 'agy-setting-row-sidebarFolderDropPin'));
  assert.ok(ui.find(tree, 'agy-setting-sidebarFolderDropPin'));

  const parentOffUi = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    composerQuotaHalo: false,
    sidebarRunningBeam: false,
    timing: false,
    sidebarFolderDrop: false
  });
  let offTree = parentOffUi.renderSettings();
  parentOffUi.find(offTree, 'agy-settings-cat-beams').props.onClick();
  offTree = parentOffUi.renderSettings();
  assert.equal(parentOffUi.find(offTree, 'agy-setting-row-composerQuotaHaloWindow'), null);
  assert.equal(parentOffUi.find(offTree, 'agy-setting-sidebarHideNativeSpinner'), null);
  parentOffUi.find(offTree, 'agy-settings-cat-features').props.onClick();
  offTree = parentOffUi.renderSettings();
  assert.equal(parentOffUi.find(offTree, 'agy-setting-row-toolDetails'), null);
  assert.equal(parentOffUi.find(offTree, 'agy-setting-toolDetails'), null);
  assert.equal(parentOffUi.find(offTree, 'agy-setting-row-sidebarFolderDropPin'), null);
  assert.equal(parentOffUi.find(offTree, 'agy-setting-sidebarFolderDropPin'), null);

  // 4. Master switch OFF hides pt-settings-nav and renders ONLY master enabled toggle + About
  const disabledUi = createPanelHarness(null, { enabled: false, language: 'zh-CN' });
  const disabledTree = disabledUi.renderSettings();
  assert.equal(disabledUi.find(disabledTree, 'agy-settings-nav'), null);
  assert.equal(disabledUi.find(disabledTree, 'agy-settings-categories'), null);
  assert.equal(disabledUi.find(disabledTree, 'agy-settings-search'), null);
  assert.ok(disabledUi.find(disabledTree, 'agy-setting-enabled'));
  assert.ok(disabledUi.find(disabledTree, 'agy-about-version'));
  assert.equal(disabledUi.find(disabledTree, 'agy-setting-row-language'), null);
});

test('Token unit (compact/zh), silent live FX currency display (USD/CNY with 6.7 fallback), and Settings UI / search work seamlessly', () => {
  const now = Date.now();
  const sampleDash = {
    pricing: {
      mode: 'standard',
      rates: [
        { model: 'gemini-carbon', input: 4, output: 20, cache: 0.2, cacheWrite: 5, until: '2099-01-01', next: { input: 4, output: 20, cache: 0.2, cacheWrite: 5 } }
      ]
    },
    requests: [
      { id: 'r1', model: 'Gemini 4 Carbon', timestampMs: now - 10_000, durationMs: 1500, inputTokens: 1_183_000_000, cacheReadTokens: 237_700, outputTokens: 8_540, costUsd: 10, status: 'success' }
    ]
  };

  // 1. Default compact + USD in Overview and Pricing
  const usdUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', overviewRange: '24h', tokenUnit: 'compact', currency: 'USD', multiAccount: false });
  const usdOv = usdUi.renderOverview(sampleDash);
  const usdOvText = usdUi.collectText(usdOv);
  assert.ok(usdOvText.includes('1.18B'));
  assert.ok(usdOvText.includes('费用 (USD)'));
  assert.ok(usdOvText.includes('$10.00'));
  const smallRequest = { ...sampleDash.requests[0], costUsd: 0.00003 };
  const smallTable = usdUi.renderEventTable({ ...sampleDash, requests: [smallRequest] }, false);
  assert.ok(usdUi.collectText(smallTable).includes('< $0.0001'));
  const usdPrice = usdUi.renderPricing(sampleDash);
  const usdPriceText = usdUi.collectText(usdPrice);
  assert.ok(usdPriceText.includes('每百万 Token 单价 (USD)'));
  assert.equal(usdUi.find(usdPrice, 'agy-price-cny-rate-note'), null);
  assert.ok(usdPriceText.includes('$4'));
  assert.ok(usdPriceText.includes('$20'));

  // 2. zh-CN + zh token unit + CNY with silent live env.fxRate() = 7.5 across Overview, EventTable, and Pricing (no rate note shown!)
  const cnyUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', overviewRange: '24h', tokenUnit: 'zh', currency: 'CNY', multiAccount: false }, { fxRate: 7.5 });
  const cnyOv = cnyUi.renderOverview(sampleDash);
  const cnyOvText = cnyUi.collectText(cnyOv);
  assert.ok(cnyOvText.includes('11.83亿'));
  assert.ok(cnyOvText.includes('23.77万'));
  assert.ok(cnyOvText.includes('8540'));
  assert.ok(cnyOvText.includes('费用 (CNY)'));
  assert.ok(cnyOvText.includes('¥75.00'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(cnyOvText), false);

  const cnyReqText = cnyUi.collectText(cnyUi.renderEventTable(sampleDash, false));
  assert.ok(cnyReqText.includes('11.83亿'));
  assert.ok(cnyReqText.includes('23.77万'));
  assert.ok(cnyReqText.includes('8540'));
  assert.ok(cnyReqText.includes('¥75.00'));

  const cnyPrice = cnyUi.renderPricing(sampleDash);
  const cnyPriceText = cnyUi.collectText(cnyPrice);
  assert.ok(cnyPriceText.includes('每百万 Token 单价 (CNY)'));
  assert.equal(cnyUi.find(cnyPrice, 'agy-price-cny-rate-note'), null);
  assert.equal(cnyPriceText.includes('参考汇率'), false);
  assert.ok(cnyPriceText.includes('¥30.00'));
  assert.ok(cnyPriceText.includes('¥150.00'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(cnyPriceText), false);

  // 3. zh-TW + zh token unit + CNY with absent fxRate uses silent 6.7 fallback
  const twUi = createPanelHarness(null, { enabled: true, language: 'zh-TW', overviewRange: '24h', tokenUnit: 'zh', currency: 'CNY', multiAccount: false });
  const twOvText = twUi.collectText(twUi.renderOverview(sampleDash));
  assert.ok(twOvText.includes('11.83億'));
  assert.ok(twOvText.includes('23.77萬'));
  assert.ok(twOvText.includes('¥67.00'));
  const twPrice = twUi.renderPricing(sampleDash);
  const twPriceText = twUi.collectText(twPrice);
  assert.equal(twUi.find(twPrice, 'agy-price-cny-rate-note'), null);
  assert.ok(twPriceText.includes('¥26.80'));
  assert.ok(twPriceText.includes('¥134.00'));

  // 4. Settings UI: tokenUnit & currency rows in 统计与进度, NO manual cnyRate sub-row even when CNY is selected, and live Settings search
  const changes = [];
  const setUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', tokenUnit: 'compact', currency: 'USD', multiAccount: false }, { onChange: p => changes.push(p) });
  let tree = setUi.renderSettings();
  setUi.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = setUi.renderSettings();
  assert.ok(setUi.find(tree, 'agy-setting-row-tokenUnit'));
  assert.ok(setUi.find(tree, 'agy-token-unit-select'));
  assert.ok(setUi.find(tree, 'agy-setting-row-currency'));
  assert.ok(setUi.find(tree, 'agy-currency-select'));
  assert.equal(setUi.find(tree, 'agy-setting-row-cnyRate'), null);

  // Select CNY -> saves currency and renders NO manual rate panel/input
  setUi.find(tree, 'agy-currency-select-CNY').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { currency: 'CNY' });
  // All 16 global currency options are rendered cleanly with ISO code + symbol labels
  for (const [code, label] of [
    ['USD', 'USD ($)'], ['CNY', 'CNY (¥)'], ['HKD', 'HKD (HK$)'], ['TWD', 'TWD (NT$)'],
    ['EUR', 'EUR (€)'], ['GBP', 'GBP (£)'], ['JPY', 'JPY (¥)'], ['KRW', 'KRW (₩)'],
    ['THB', 'THB (฿)'], ['SGD', 'SGD (S$)'], ['CAD', 'CAD (C$)'], ['AUD', 'AUD (A$)'],
    ['BRL', 'BRL (R$)'], ['TRY', 'TRY (₺)'], ['VND', 'VND (₫)'], ['RUB', 'RUB (₽)']
  ]) {
    const opt = setUi.find(tree, `agy-currency-select-${code}`);
    assert.ok(opt, `missing currency option ${code}`);
    assert.equal(setUi.collectText(opt).trim(), label);
  }
  setUi.find(tree, 'agy-currency-select-JPY').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { currency: 'JPY' });
  tree = setUi.renderSettings();
  assert.equal(setUi.find(tree, 'agy-setting-row-cnyRate'), null);
  assert.equal(setUi.find(tree, 'agy-cny-rate-input'), null);
  assert.equal(setUi.collectText(tree).includes('参考汇率'), false);

  // 5. Multi-currency rendering: zero-decimal JPY & VND (no .00 clutter) + 2-decimal THB & EUR
  const jpyUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', overviewRange: '24h', tokenUnit: 'compact', currency: 'JPY', multiAccount: false }, { fxRates: { JPY: 155 } });
  const jpyOvText = jpyUi.collectText(jpyUi.renderOverview(sampleDash));
  assert.ok(jpyOvText.includes('费用 (JPY)'));
  assert.ok(jpyOvText.includes('¥1,550'));
  assert.equal(jpyOvText.includes('¥1,550.00'), false);
  const jpyPriceText = jpyUi.collectText(jpyUi.renderPricing(sampleDash));
  assert.ok(jpyPriceText.includes('每百万 Token 单价 (JPY)'));
  assert.ok(jpyPriceText.includes('¥620'));
  assert.ok(jpyPriceText.includes('¥3,100'));

  const thbUi = createPanelHarness(null, { enabled: true, language: 'en', overviewRange: '24h', tokenUnit: 'compact', currency: 'THB', multiAccount: false }, { fxRates: { THB: 35 } });
  const thbOvText = thbUi.collectText(thbUi.renderOverview(sampleDash));
  assert.ok(thbOvText.includes('Cost (THB)'));
  assert.ok(thbOvText.includes('฿350.00'));
  const thbPriceText = thbUi.collectText(thbUi.renderPricing(sampleDash));
  assert.ok(thbPriceText.includes('Price per 1M tokens (THB)'));
  assert.ok(thbPriceText.includes('฿140.00'));

  const vndUi = createPanelHarness(null, { enabled: true, language: 'en', overviewRange: '24h', tokenUnit: 'compact', currency: 'VND', multiAccount: false });
  const vndOvText = vndUi.collectText(vndUi.renderOverview(sampleDash));
  assert.ok(vndOvText.includes('₫254,000'));
  assert.equal(vndOvText.includes('₫254,000.00'), false);

  // Live Settings search from default general tab finds both rows via Chinese & English keywords
  setUi.find(tree, 'agy-settings-cat-general').props.onClick();
  tree = setUi.renderSettings();
  setUi.find(tree, 'agy-settings-search').props.onChange({ target: { value: '人民币' } });
  tree = setUi.renderSettings();
  assert.ok(setUi.find(tree, 'agy-setting-row-currency'));
  assert.equal(setUi.find(tree, 'agy-setting-row-cnyRate'), null);
  assert.equal(setUi.find(tree, 'agy-setting-row-tokenUnit'), null);

  for (const query of ['泰铢', '日元', '欧元', 'THB', 'EUR']) {
    setUi.find(tree, 'agy-settings-search').props.onChange({ target: { value: query } });
    tree = setUi.renderSettings();
    assert.ok(setUi.find(tree, 'agy-setting-row-currency'), `search query "${query}" should find currency row`);
  }

  setUi.find(tree, 'agy-settings-search').props.onChange({ target: { value: '亿' } });
  tree = setUi.renderSettings();
  assert.ok(setUi.find(tree, 'agy-setting-row-tokenUnit'));
  assert.equal(setUi.find(tree, 'agy-setting-row-currency'), null);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(setUi.collectText(tree)), false);
});

test('Issues #115/#116: Settings places halo tone, indicator tone/compact, composerQuota + nested composerQuotaWindow, and Motion & Sidebar tab cleanly', () => {
  // 1. Settings UI placement: composerQuotaHaloTone inside composerQuotaHalo sub-drawer; composerIndicatorTone + compact + composerQuota + composerQuotaWindow in 统计与进度
  const changes = [];
  const ui = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    composerQuotaHalo: true,
    composerQuotaHaloTone: 'semantic',
    contextRing: true,
    speedStats: true,
    composerIndicatorTone: 'semantic',
    composerIndicatorCompact: false,
    composerQuota: true,
    composerQuotaWindow: 'auto'
  }, { onChange: p => changes.push(p) });

  let tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-settings-cat-beams')).trim(), '动效与侧栏');
  ui.find(tree, 'agy-settings-cat-beams').props.onClick();
  tree = ui.renderSettings();
  const haloDrawer = ui.find(tree, 'agy-setting-row-composerQuotaHaloWindow');
  assert.ok(haloDrawer);
  assert.equal(haloDrawer.props.className, 'pt-bubble-panel');
  assert.ok(ui.find(haloDrawer, 'agy-setting-row-composerQuotaHaloTone'));
  assert.ok(ui.find(haloDrawer, 'agy-halo-tone-select'));
  assert.equal(ui.find(haloDrawer, 'agy-halo-tone-select-semantic')?.props?.selected, true);
  assert.equal(ui.find(haloDrawer, 'agy-halo-tone-select-monochrome')?.props?.selected, false);
  ui.find(haloDrawer, 'agy-halo-tone-select-monochrome').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { composerQuotaHaloTone: 'monochrome' });

  ui.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = ui.renderSettings();
  const indRow = ui.find(tree, 'agy-setting-row-composerIndicatorTone');
  assert.ok(indRow);
  assert.ok(ui.find(indRow, 'agy-composer-tone-select'));
  assert.equal(ui.find(indRow, 'agy-composer-tone-select-semantic')?.props?.selected, true);
  assert.equal(ui.find(indRow, 'agy-composer-tone-select-muted')?.props?.selected, false);
  ui.find(indRow, 'agy-composer-tone-select-muted').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { composerIndicatorTone: 'muted' });
  const compactToggle = ui.find(indRow, 'agy-setting-composerIndicatorCompact');
  assert.ok(compactToggle);
  compactToggle.props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { composerIndicatorCompact: true });
  assert.ok(ui.find(tree, 'agy-setting-row-composerQuota'));
  const quotaWinDrawer = ui.find(tree, 'agy-setting-row-composerQuotaWindow');
  assert.ok(quotaWinDrawer);
  assert.equal(quotaWinDrawer.props.className, 'pt-bubble-panel');
  assert.ok(ui.find(quotaWinDrawer, 'agy-composer-quota-window'));
  ui.find(quotaWinDrawer, 'agy-composer-quota-window-5h').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { composerQuotaWindow: '5h' });
  ui.find(quotaWinDrawer, 'agy-composer-quota-window-weekly').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { composerQuotaWindow: 'weekly' });
  ui.find(quotaWinDrawer, 'agy-composer-quota-window-both').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { composerQuotaWindow: 'both' });
  ui.find(tree, 'agy-setting-composerQuota').props.onCheckedChange(false);
  assert.deepEqual({ ...changes.at(-1) }, { composerQuota: false });
  ui.find(tree, 'agy-setting-composerQuota').props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { composerQuota: true });
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);

  // 2. zh-TW & en render updated Motion & Sidebar tab label cleanly
  const twUi = createPanelHarness(null, { enabled: true, language: 'zh-TW' });
  assert.equal(twUi.collectText(twUi.find(twUi.renderSettings(), 'agy-settings-cat-beams')).trim(), '動效與側欄');
  const enUi = createPanelHarness(null, { enabled: true, language: 'en' });
  assert.equal(enUi.collectText(enUi.find(enUi.renderSettings(), 'agy-settings-cat-beams')).trim(), 'Motion & Sidebar');

  // 3. Indicator style row and composerQuotaWindow drawer hide cleanly when parent toggles are off
  const hiddenUi = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    composerQuotaHalo: false,
    contextRing: false,
    speedStats: false,
    composerQuota: false
  });
  let hTree = hiddenUi.renderSettings();
  hiddenUi.find(hTree, 'agy-settings-cat-beams').props.onClick();
  hTree = hiddenUi.renderSettings();
  assert.equal(hiddenUi.find(hTree, 'agy-setting-row-composerQuotaHaloTone'), null);
  hiddenUi.find(hTree, 'agy-settings-cat-features').props.onClick();
  hTree = hiddenUi.renderSettings();
  assert.equal(hiddenUi.find(hTree, 'agy-setting-row-composerIndicatorTone'), null);
  assert.equal(hiddenUi.find(hTree, 'agy-setting-row-composerQuotaWindow'), null);

  // 4. Cross-category search with bilingual keywords finds all settings immediately
  ui.find(tree, 'agy-settings-cat-general').props.onClick();
  tree = ui.renderSettings();
  for (const [query, expectedTestId] of [
    ['codex', 'agy-setting-row-composerIndicatorTone'],
    ['静谧', 'agy-setting-row-composerIndicatorTone'],
    ['monochrome', 'agy-setting-row-composerQuotaHaloTone'],
    ['图标', 'agy-setting-composerIndicatorCompact'],
    ['composer quota', 'agy-setting-row-composerQuota'],
    ['quota window', 'agy-setting-row-composerQuotaWindow'],
    ['额度周期', 'agy-setting-row-composerQuotaWindow'],
    ['流光速度', 'agy-setting-row-composerWorkingBeam'],
    ['speed', 'agy-setting-row-sidebarRunningBeam']
  ]) {
    ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: query } });
    tree = ui.renderSettings();
    assert.ok(ui.find(tree, expectedTestId), `Search "${query}" must find ${expectedTestId}`);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false, `Search "${query}" must not render middle dots`);
  }
});

test('Custom Providers saves selected catalog metadata and keeps saved overrides on refresh', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-provider-modal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = createAiProvidersStore(dir);
  let discovery = {
    ok: true,
    models: ['deepseek-relay', 'manual-only', 'discarded'],
    modelMeta: {
      'deepseek-relay': { contextWindow: 1_048_576 },
      discarded: { contextWindow: 128_000 }
    }
  };
  const payloads = [];
  const createUi = () => createPanelHarness(null, { enabled: true, language: 'en' }, {
    betaProviders: () => store.list(),
    betaProvidersList: async () => ({ ok: true, providers: store.list() }),
    betaAiListModels: async () => discovery,
    betaProviderSave: async payload => {
      payloads.push(JSON.parse(JSON.stringify(payload)));
      return store.upsert(payload);
    }
  });
  let ui = createUi();
  const dom = id => ui.find(ui.renderSettings(), id);
  const change = (id, value) => dom(id).props.onChange({ target: { value } });
  const click = id => dom(id).props.onClick();
  const fetch = async () => {
    click('agy-provider-fetch-models');
    await new Promise(resolve => setImmediate(resolve));
  };
  const save = async () => {
    const form = ui.findAll(dom('agy-ai-provider-modal'), node => node.type === 'form')[0];
    form.props.onSubmit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(dom('agy-ai-provider-modal'), null);
  };

  click('agy-settings-cat-beta');
  click('agy-ai-provider-add');
  change('agy-provider-name', 'Relay');
  change('agy-provider-base-url', 'https://relay.example/v1');
  await fetch();
  change('agy-provider-models', 'deepseek-relay, manual-only');
  await save();
  assert.deepEqual(payloads.at(-1).modelMeta, { 'deepseek-relay': { contextWindow: 1_048_576 } });
  const [created] = store.list();
  assert.equal(created.modelMeta['deepseek-relay'].contextWindow, 1_048_576);

  const seeded = store.upsert({
    ...created,
    modelMeta: {
      'deepseek-relay': { contextWindow: 900_000 },
      'manual-only': { outputTokenLimit: 8_192 }
    }
  });
  assert.equal(seeded.ok, true);
  ui = createUi();
  click('agy-settings-cat-beta');
  const editId = `agy-ai-provider-edit-${created.id}`;
  const expected = {
    ...seeded.provider.modelMeta,
    'deepseek-relay': { ...seeded.provider.modelMeta['deepseek-relay'], outputTokenLimit: 64_000 }
  };
  const edit = () => click(editId);
  discovery = { ...discovery, modelMeta: {
    ...discovery.modelMeta,
    'deepseek-relay': { contextWindow: 200_000, outputTokenLimit: 64_000 }
  } };
  edit();
  change('agy-provider-base-url', 'https://RELAY.example/v1/');
  await fetch();
  await save();
  assert.deepEqual(payloads.at(-1).modelMeta, expected);
  assert.deepEqual(store.get(created.id).modelMeta, expected);

  discovery = { ...discovery, modelMeta: {} };
  edit();
  await fetch();
  await save();
  assert.deepEqual(store.get(created.id).modelMeta, expected);

  discovery = { ...discovery, modelMeta: { 'deepseek-relay': { contextWindow: 300_000 } } };
  edit();
  await fetch();
  change('agy-provider-base-url', 'https://other.example/v1');
  assert.equal(dom('agy-provider-fetched-list'), null);
  await save();
  assert.equal(Object.hasOwn(payloads.at(-1), 'modelMeta'), false);
  assert.equal(Object.hasOwn(store.get(created.id), 'modelMeta'), false);
});

test('Advanced tab, inline (Beta) tags, uniform Select dropdowns, Custom Providers modal/list, Model Selection pickers, and UI tab persistence work cleanly without middle dots', async () => {
  const changes = [];
  let savedProviders = [];
  const listModelsCalls = [];
  const testConnCalls = [];
  const deletedIds = [];

  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      sidebarRunningBeam: true,
      sidebarRunningBeamStyle: 'sweep',
      betaThinkingTranslate: true,
      betaThinkingEngine: 'free',
      betaThinkingDisplay: 'replace',
      betaThinkingTrigger: 'auto',
      betaComposerPredict: false,
      betaAiModel: '',
      betaAiTranslateModel: '',
      betaAiPredictModel: ''
    },
    {
      onChange: p => changes.push(p),
      betaProviders: () => savedProviders,
      betaProvidersList: async () => ({ ok: true, providers: savedProviders }),
      betaProviderSave: async payload => {
        const provider = { ...payload, id: payload.id || `prov-${savedProviders.length + 1}` };
        const idx = savedProviders.findIndex(p => p.id === provider.id);
        savedProviders = idx >= 0 ? savedProviders.map(p => (p.id === provider.id ? provider : p)) : [...savedProviders, provider];
        return { ok: true, provider, providers: savedProviders };
      },
      betaProviderDelete: async id => {
        deletedIds.push(id);
        savedProviders = savedProviders.filter(p => p.id !== id);
        return { ok: true, removed: true, providers: savedProviders };
      },
      betaAiListModels: async params => {
        listModelsCalls.push(params);
        return { ok: true, models: ['gpt-4o-mini', 'gpt-4.1', 'gemini-2.5-flash'] };
      },
      betaAiTest: async params => {
        testConnCalls.push(params);
        return { ok: true, latencyMs: 128, model: params.model || 'gpt-4o-mini' };
      }
    }
  );

  // 1. 6th category renamed to 高级功能 / 進階功能 / Advanced; sidebar beam style uses Select dropdown
  let tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-settings-cat-beta')).trim(), '高级功能');
  const twAdvUi = createPanelHarness(null, { enabled: true, language: 'zh-TW' });
  assert.equal(twAdvUi.collectText(twAdvUi.find(twAdvUi.renderSettings(), 'agy-settings-cat-beta')).trim(), '進階功能');
  const enAdvUi = createPanelHarness(null, { enabled: true, language: 'en' });
  const enSettings0 = enAdvUi.renderSettings();
  assert.equal(enAdvUi.collectText(enAdvUi.find(enSettings0, 'agy-settings-cat-beta')).trim(), 'Advanced');

  // Sidebar beam style converted to Select dropdown (agy-sb-style-select)
  ui.find(tree, 'agy-settings-cat-beams').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-sb-style-select'));
  assert.equal(ui.find(tree, 'agy-sb-style-select-sweep')?.props?.selected, true);
  ui.find(tree, 'agy-sb-style-select-pulse-inner').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { sidebarRunningBeamStyle: 'pulse-inner' });
  ui.find(tree, 'agy-sb-style-select-pulse-outside').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { sidebarRunningBeamStyle: 'pulse-outside' });

  // 2. Switch to 高级功能 (beta): no notice banner, inline (Beta) on both toggles, updated composer predict copy, and 3 Select dropdowns
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-beta-notice'), null);
  const thinkRow = ui.find(tree, 'agy-setting-row-betaThinkingTranslate');
  const predictRow = ui.find(tree, 'agy-setting-row-betaComposerPredict');
  assert.ok(thinkRow && predictRow);
  assert.equal(ui.collectText(ui.find(thinkRow, 'agy-inline-beta-tag')).trim(), '(Beta)');
  assert.equal(ui.collectText(ui.find(predictRow, 'agy-inline-beta-tag')).trim(), '(Beta)');
  assert.equal(predictRow.props.description, '默认关闭。空闲且输入框为空时在行内显示续写建议，按 Tab 采纳；需在下方配置自定义 AI 模型。');

  // Verify English copy for composer intent prediction too
  enAdvUi.find(enSettings0, 'agy-settings-cat-beta').props.onClick();
  const enBetaTree = enAdvUi.renderSettings();
  assert.equal(
    enAdvUi.find(enBetaTree, 'agy-setting-row-betaComposerPredict').props.description,
    'Disabled by default. Shows an inline continuation suggestion when idle and the composer is empty, accepted via Tab; requires a custom AI model below.'
  );

  // Thinking translation options use Select dropdowns
  assert.ok(ui.find(tree, 'agy-beta-engine-select'));
  assert.ok(ui.find(tree, 'agy-beta-display-select'));
  assert.ok(ui.find(tree, 'agy-beta-trigger-select'));
  ui.find(tree, 'agy-beta-engine-select-ai').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaThinkingEngine: 'ai' });
  ui.find(tree, 'agy-beta-display-select-bilingual').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaThinkingDisplay: 'bilingual' });
  ui.find(tree, 'agy-beta-trigger-select-manual').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaThinkingTrigger: 'manual' });

  // 3. Empty providers list + disabled model assignment triggers
  assert.ok(ui.find(tree, 'agy-ai-providers-empty'));
  assert.equal(ui.find(tree, 'agy-model-assign-trigger-default').props.disabled, true);
  assert.ok(ui.collectText(ui.find(tree, 'agy-model-assign-trigger-default')).includes('未配置模型'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);

  // 4. Open Add Provider modal: 4 protocols reusing .pt-price-mode, eye key toggle, fetch models picker, test connection, and save
  ui.find(tree, 'agy-ai-provider-add').props.onClick();
  tree = ui.renderSettings();
  const modal = ui.find(tree, 'agy-ai-provider-modal');
  assert.ok(modal);
  const protoBar = ui.find(modal, 'agy-provider-protocol');
  assert.ok(protoBar.props.className.includes('pt-price-mode'));
  for (const proto of ['openai', 'openai-responses', 'anthropic', 'gemini']) {
    const btn = ui.find(protoBar, `agy-provider-proto-${proto}`);
    assert.ok(btn, `Missing protocol button ${proto}`);
    assert.ok(btn.props.className.includes('pt-price-mode-btn'));
  }

  // Switch protocol to anthropic & verify Base URL placeholder updates, then to openai-responses
  ui.find(modal, 'agy-provider-proto-anthropic').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-base-url').props.placeholder, 'https://api.anthropic.com/v1');
  ui.find(tree, 'agy-provider-proto-gemini').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-base-url').props.placeholder, 'https://generativelanguage.googleapis.com/v1beta');
  ui.find(tree, 'agy-provider-proto-openai-responses').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-base-url').props.placeholder, 'https://api.openai.com/v1');

  // Fill fields and toggle eye button to reveal/hide API key
  ui.find(tree, 'agy-provider-name').props.onChange({ target: { value: 'My Relay' } });
  ui.find(tree, 'agy-provider-base-url').props.onChange({ target: { value: 'https://relay.example.com/v1' } });
  ui.find(tree, 'agy-provider-api-key').props.onChange({ target: { value: 'sk-live-secret-123' } });
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-api-key').props.type, 'password');
  assert.equal(ui.find(tree, 'agy-provider-key-toggle').props['aria-pressed'], false);
  ui.find(tree, 'agy-provider-key-toggle').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-api-key').props.type, 'text');
  assert.equal(ui.find(tree, 'agy-provider-key-toggle').props['aria-pressed'], true);

  // Fetch models -> searchable picker -> select models & test connection
  ui.find(tree, 'agy-provider-fetch-models').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.equal(listModelsCalls.length, 1);
  assert.equal(listModelsCalls[0].protocol, 'openai-responses');
  assert.equal(listModelsCalls[0].baseUrl, 'https://relay.example.com/v1');
  assert.equal(listModelsCalls[0].apiKey, 'sk-live-secret-123');
  const fetchedList = ui.find(tree, 'agy-provider-fetched-list');
  assert.ok(fetchedList);
  ui.find(fetchedList, 'agy-provider-fetched-search').props.onChange({ target: { value: 'gpt' } });
  tree = ui.renderSettings();
  ui.find(tree, 'agy-provider-fetched-select-all').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-models').props.value, 'gpt-4o-mini, gpt-4.1');

  // Test connection inside modal
  ui.find(tree, 'agy-provider-test-conn').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.equal(testConnCalls.length, 1);
  assert.equal(testConnCalls[0].model, 'gpt-4o-mini');
  assert.ok(ui.collectText(ui.find(tree, 'agy-provider-feedback')).includes('128 ms'));

  // Save provider -> modal closes, provider row appears with hostname + model count badge, zero middle dots
  const modalForm = ui.findAll(ui.find(tree, 'agy-ai-provider-modal'), n => n.type === 'form')[0];
  modalForm.props.onSubmit({ preventDefault() {} });
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-ai-provider-modal'), null);
  const provRow = ui.find(tree, 'agy-ai-provider-row-prov-1');
  assert.ok(provRow);
  const provRowText = ui.collectText(provRow);
  assert.ok(provRowText.includes('My Relay'));
  assert.ok(provRowText.includes('OpenAI Responses'));
  assert.ok(provRowText.includes('relay.example.com'));
  assert.ok(provRowText.includes('2 个模型'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(provRowText), false);

  // 5. Edit existing provider pre-fills API key and reveals it on eye toggle
  ui.find(tree, 'agy-ai-provider-edit-prov-1').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-api-key').props.value, 'sk-live-secret-123');
  assert.equal(ui.find(tree, 'agy-provider-api-key').props.type, 'password');
  ui.find(tree, 'agy-provider-key-toggle').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-provider-api-key').props.type, 'text');
  ui.find(tree, 'agy-provider-cancel').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-ai-provider-modal'), null);

  // 6. Unified Model Selection pickers assign "providerId::modelId" and support "Follow default model"
  const providerSection = ui.find(tree, 'agy-ai-providers-section');
  for (const slot of ['translate', 'predict', 'enhance']) {
    assert.equal(ui.find(providerSection, `agy-model-assign-trigger-${slot}`), null);
  }
  const defTrigger = ui.find(providerSection, 'agy-model-assign-trigger-default');
  assert.equal(defTrigger.props.disabled, false);
  defTrigger.props.onClick();
  tree = ui.renderSettings();
  const defPicker = ui.find(tree, 'agy-model-assign-picker-default');
  assert.ok(defPicker);
  assert.ok(ui.find(defPicker, 'agy-ext-picker-rail-prov-1'));
  assert.equal(ui.find(defPicker, 'agy-ext-picker-rail-codex'), null);
  assert.equal(ui.find(defPicker, 'agy-external-effort-list'), null);
  const defOpts = ui.findAll(defPicker, n => n.props?.['data-testid'] === 'agy-model-assign-option-default');
  assert.equal(defOpts.length, 2);
  defOpts[0].props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaAiModel: 'prov-1::gpt-4o-mini' });

  ui.setOptions({ betaThinkingEngine: 'ai', betaComposerPredict: true, betaPromptEnhance: true });
  tree = ui.renderSettings();
  for (const slot of ['translate', 'predict', 'enhance']) {
    assert.match(ui.collectText(ui.find(tree, `agy-model-assign-trigger-${slot}`)), /跟随默认模型.*gpt-4o-mini/);
  }
  ui.find(tree, 'agy-model-assign-trigger-translate').props.onClick();
  tree = ui.renderSettings();
  const trPicker = ui.find(tree, 'agy-model-assign-picker-translate');
  assert.ok(ui.find(trPicker, 'agy-model-assign-follow-translate'));
  const search = ui.find(trPicker, 'agy-model-assign-search-translate');
  assert.equal(search.props.autoFocus, true);
  search.props.onChange({ target: { value: 'gpt-4.1' } });
  tree = ui.renderSettings();
  assert.equal(ui.findAll(tree, n => n.props?.['data-testid'] === 'agy-model-assign-option-translate').length, 1);
  ui.find(tree, 'agy-model-assign-search-translate').props.onKeyDown({ key: 'Enter', preventDefault() {} });
  assert.deepEqual({ ...changes.at(-1) }, { betaAiTranslateModel: 'prov-1::gpt-4.1' });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-model-assign-picker-translate'));
  ui.find(tree, 'agy-ext-picker-rail-auto').props.onClick();
  tree = ui.renderSettings();
  ui.find(tree, 'agy-model-assign-follow-translate').props.onClick();
  tree = ui.renderSettings();
  assert.equal(changes.at(-1).betaAiTranslateModel, '');
  assert.match(ui.collectText(ui.find(tree, 'agy-model-assign-trigger-translate')), /跟随默认模型.*gpt-4o-mini/);
  const shell = ui.findAll(tree, n => n.props?.['data-agy-powertools-root'] === 'unified-model-picker')[0];
  let stopped = false;
  shell.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped = true; } });
  tree = ui.renderSettings();
  assert.equal(stopped, true);
  assert.equal(ui.find(tree, 'agy-model-assign-picker-translate'), null);
  ui.setOptions({ betaAiTranslateModel: 'prov-1::removed-model' });
  tree = ui.renderSettings();
  assert.match(ui.collectText(ui.find(tree, 'agy-model-assign-warning-translate')), /找不到已配置的模型/);

  // Delete provider updates list cleanly
  tree = ui.renderSettings();
  ui.find(tree, 'agy-ai-provider-delete-prov-1').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.deepEqual(deletedIds, ['prov-1']);
  assert.ok(ui.find(tree, 'agy-ai-providers-empty'));
  for (const slot of ['default', 'translate', 'predict', 'enhance']) {
    assert.ok(ui.find(tree, `agy-model-assign-warning-${slot}`));
  }

  // 7. QuickPopover nested overlay guard protects ai-provider-modal and model-assign-picker
  for (const selectorMatch of ['[data-testid="agy-ai-provider-modal"]', '[data-testid^="agy-model-assign-picker"]']) {
    const guardUi = createPanelHarness(null, { enabled: true, titlebarQuickPanel: true }, {
      Popover: props => ({ type: 'popover', props, children: props.children }),
      querySelector: sel => (sel.includes(selectorMatch) ? {} : null)
    });
    const pop = guardUi.findAll(guardUi.renderQuickPopover(), n => n.type === 'popover')[0];
    pop.props.onOpenChange(true);
    let canceled = false;
    pop.props.onOpenChange(false, { event: { target: { closest: () => null } }, cancel: () => { canceled = true; } });
    assert.equal(canceled, true, `QuickPopover must stay open when ${selectorMatch} is active`);
  }

  // 8. QuickPopover tab, Page tab, and Settings category persist across unmount/remount and across localStorage
  const lsMap = new Map();
  const mockLs = {
    getItem: k => (lsMap.has(k) ? lsMap.get(k) : null),
    setItem: (k, v) => { lsMap.set(k, String(v)); },
    removeItem: k => { lsMap.delete(k); }
  };
  const persistUi = createPanelHarness(null, { enabled: true, titlebarQuickPanel: true, language: 'zh-CN' }, { localStorage: mockLs });
  // Open QuickPopover -> switch to settings -> switch Settings category to beta
  persistUi.find(persistUi.renderQuickPopover(), 'agy-titlebar-quick-trigger').props.onClick();
  persistUi.find(persistUi.renderQuickPopover(), 'agy-quick-tab-settings').props.onClick();
  let qpTree = persistUi.renderQuickPopover();
  persistUi.find(qpTree, 'agy-settings-cat-beta').props.onClick();
  qpTree = persistUi.renderQuickPopover();
  assert.equal(persistUi.find(qpTree, 'agy-settings-cat-beta').props['aria-selected'], true);

  // Switch Page tab to pricing
  let pageTree = persistUi.renderPage();
  persistUi.find(pageTree, 'agy-tab-pricing').props.onClick();
  assert.equal(lsMap.get('agy_powertools_quick_tab'), 'settings');
  assert.equal(lsMap.get('agy_powertools_page_tab'), 'pricing');
  assert.equal(lsMap.get('agy_powertools_settings_cat'), 'beta');

  // Unmount and remount QuickPopover, Settings, and Page in same harness
  persistUi.unmountComponent('quick-popover');
  persistUi.unmountComponent('settings');
  persistUi.unmountComponent('page');
  persistUi.find(persistUi.renderQuickPopover(), 'agy-titlebar-quick-trigger').props.onClick();
  qpTree = persistUi.renderQuickPopover();
  assert.equal(persistUi.find(qpTree, 'agy-quick-tab-settings').props['aria-current'], 'page');
  assert.equal(persistUi.find(qpTree, 'agy-settings-cat-beta').props['aria-selected'], true);
  pageTree = persistUi.renderPage();
  assert.equal(persistUi.find(pageTree, 'agy-tab-pricing').props['aria-current'], 'page');

  // Brand-new harness instance reading from same localStorage also restores all 3 states
  const freshUi = createPanelHarness(null, { enabled: true, titlebarQuickPanel: true, language: 'zh-CN' }, { localStorage: mockLs });
  freshUi.find(freshUi.renderQuickPopover(), 'agy-titlebar-quick-trigger').props.onClick();
  const freshQp = freshUi.renderQuickPopover();
  assert.equal(freshUi.find(freshQp, 'agy-quick-tab-settings').props['aria-current'], 'page');
  assert.equal(freshUi.find(freshQp, 'agy-settings-cat-beta').props['aria-selected'], true);
  assert.equal(freshUi.find(freshUi.renderPage(), 'agy-tab-pricing').props['aria-current'], 'page');
});

test('v2.17.2 UI: Progress supports failed/skipped & stops spinning when idle, NetworkProxySection surfaces autoRelaunchState warnings, and betaActivityTranslate is an independent translation toggle', () => {
  // 1. Progress(): renders complete, running (spinning only when live), failed, skipped, pending
  const allTasks = [
    { status: 'complete', title: 'Done step' },
    { status: 'running', title: 'Active step' },
    { status: 'failed', title: 'Broken step' },
    { status: 'skipped', title: 'Skipped step' },
    { status: 'pending', title: 'Queued step' }
  ];
  const liveProgressUi = createPanelHarness(null, { enabled: true, progress: true, language: 'zh-CN' }, {
    state: {
      conversationId: 'conv-prog-live',
      progress: { status: 'running', phase: 'tool', phaseDetail: 'run_command', tasks: allTasks }
    }
  });
  const liveTree = liveProgressUi.renderProgress();
  const liveTaskRows = liveProgressUi.findAll(liveTree, n => n.props?.className === 'pt-task');
  assert.equal(liveTaskRows.length, 5);
  const iconOf = (ui, row) => ui.findAll(row, n => n.type === 'icon')[0];
  const liveIcons = liveTaskRows.map(row => iconOf(liveProgressUi, row));
  assert.equal(liveIcons[0].props.name, 'check_circle');
  assert.equal(liveIcons[0].props.style?.color, 'var(--muted-foreground)');
  assert.equal(liveIcons[1].props.name, 'progress_activity');
  assert.equal(liveIcons[1].props.className, 'animate-spin');
  assert.equal(liveIcons[1].props.style?.color, 'var(--foreground)');
  assert.equal(liveIcons[2].props.name, 'error');
  assert.equal(liveIcons[2].props.style?.color, 'var(--error)');
  assert.equal(liveIcons[3].props.name, 'block');
  assert.equal(liveIcons[3].props.style?.color, 'var(--muted-foreground)');
  assert.equal(liveIcons[3].props.style?.opacity, 0.65);
  assert.equal(liveIcons[4].props.name, 'circle');
  assert.equal(liveIcons[4].props.style?.color, 'var(--muted-foreground)');
  assert.equal(liveIcons[4].props.style?.opacity, 0.72);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(liveProgressUi.collectText(liveTree)), false);

  // Non-live turn (complete, stopped, or error) MUST switch unfinished running task icon to monochrome pause (no frozen spinner)
  for (const endedStatus of ['complete', 'stopped', 'error']) {
    const idleProgressUi = createPanelHarness(null, { enabled: true, progress: true, language: 'en' }, {
      state: {
        conversationId: `conv-prog-${endedStatus}`,
        progress: { status: endedStatus, tasks: allTasks }
      }
    });
    const idleTree = idleProgressUi.renderProgress();
    const idleRows = idleProgressUi.findAll(idleTree, n => n.props?.className === 'pt-task');
    assert.equal(idleRows[1].props['data-paused'], 'true', `status=${endedStatus} should mark unfinished running task paused`);
    const runningIcon = iconOf(idleProgressUi, idleRows[1]);
    assert.equal(runningIcon.props.name, 'pause', `status=${endedStatus} must render pause icon instead of frozen spinner`);
    assert.equal(runningIcon.props.className, undefined, `status=${endedStatus} must not spin running task icon`);
    assert.equal(runningIcon.props.style?.color, 'var(--muted-foreground)');
  }

  // Verify CSS rules for failed & skipped task statuses in lib/native-panels.js
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(panelsSrc, /\.pt-task\[data-status=failed\]\{color:var\(--pt-error-text,var\(--error\)\)\}/);
  assert.match(panelsSrc, /\.pt-task\[data-status=skipped\]\{color:var\(--muted-foreground\);opacity:\.72;text-decoration:line-through\}/);

  // 2. NetworkProxySection: shows agy-proxy-circuit-warning for circuitOpen and blocked when proxyEnabled
  const circuitCases = [
    {
      lang: 'zh-CN',
      state: { circuitOpen: true },
      expected: '自动代理重启已暂停（连续失败已触发熔断），请检查代理后点击下方重启按钮恢复。'
    },
    {
      lang: 'en',
      state: { circuitOpen: true },
      expected: 'Auto-relaunch paused after repeated failures. Check your proxy and click Relaunch below to resume.'
    },
    {
      lang: 'zh-CN',
      state: { blocked: true },
      expected: '重启触发被系统或安全软件拦截，请手动重启 Antigravity 以应用代理设置。'
    },
    {
      lang: 'en',
      state: { blocked: true },
      expected: 'Automatic relaunch was blocked. Please restart Antigravity manually to apply proxy settings.'
    }
  ];
  for (const c of circuitCases) {
    const proxyUi = createPanelHarness(null, { enabled: true, language: c.lang, proxyEnabled: true, proxyUrl: 'http://127.0.0.1:7897' }, {
      proxyStatus: { configured: true, mismatch: true, reason: 'not-applied', configuredDisplayUrl: 'http://127.0.0.1:7897', autoRelaunchState: c.state }
    });
    let st = proxyUi.renderSettings();
    proxyUi.find(st, 'agy-settings-cat-accounts').props.onClick();
    st = proxyUi.renderSettings();
    const warn = proxyUi.find(st, 'agy-proxy-circuit-warning');
    assert.ok(warn, `Expected agy-proxy-circuit-warning for ${c.lang} ${JSON.stringify(c.state)}`);
    assert.equal(warn.props['data-tone'], 'warning');
    assert.equal(warn.props.className, 'pt-proxy-feedback');
    const warnText = proxyUi.collectText(warn);
    assert.equal(warnText.trim(), c.expected);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(warnText), false);
  }

  // Hidden when proxyEnabled is false or when autoRelaunchState is healthy
  for (const [proxyEnabled, autoRelaunchState] of [[false, { circuitOpen: true }], [true, { circuitOpen: false, blocked: false }], [true, null]]) {
    const cleanProxyUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', proxyEnabled, proxyUrl: 'http://127.0.0.1:7897' }, {
      proxyStatus: { configured: proxyEnabled, mismatch: false, reason: proxyEnabled ? 'active' : 'disabled', autoRelaunchState }
    });
    let st = cleanProxyUi.renderSettings();
    cleanProxyUi.find(st, 'agy-settings-cat-accounts').props.onClick();
    st = cleanProxyUi.renderSettings();
    assert.equal(cleanProxyUi.find(st, 'agy-proxy-circuit-warning'), null);
  }

  // 3. betaActivityTranslate toggle: independent sibling toggle visible in auto/manual modes and when betaThinkingTranslate is off
  const changes = [];
  let clearCacheCalls = 0;
  const autoUi = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingTrigger: 'auto',
    betaActivityTranslate: false
  }, {
    onChange: p => changes.push(p),
    betaClearTranslateCache: async () => { clearCacheCalls++; return { ok: true }; }
  });
  let betaTree = autoUi.renderSettings();
  autoUi.find(betaTree, 'agy-settings-cat-beta').props.onClick();
  betaTree = autoUi.renderSettings();
  const actRow = autoUi.find(betaTree, 'agy-setting-row-betaActivityTranslate');
  const actSwitch = autoUi.find(betaTree, 'agy-setting-betaActivityTranslate');
  assert.ok(actRow && actSwitch, 'betaActivityTranslate must be visible in Translation group');
  const actTextZh = `${autoUi.collectText(actRow.props.label)} ${actRow.props.description || ''}`;
  assert.ok(actTextZh.includes('同步翻译步骤与命令摘要'));
  assert.ok(actTextZh.includes('默认关闭。自动翻译任务步骤、阶段状态与命令摘要，悬停可对照原文；独立于思维过程翻译开关，共享翻译引擎与目标语言。'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(actTextZh), false);
  actSwitch.props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { betaActivityTranslate: true });

  // Switching trigger mode to manual keeps betaActivityTranslate visible and active
  autoUi.find(betaTree, 'agy-beta-trigger-select-manual').props.onClick();
  betaTree = autoUi.renderSettings();
  assert.ok(autoUi.find(betaTree, 'agy-setting-row-betaActivityTranslate'));
  assert.ok(autoUi.find(betaTree, 'agy-setting-betaActivityTranslate'));

  // Turning off betaThinkingTranslate still keeps betaActivityTranslate visible with shared top-level engine, target language & clear cache controls
  autoUi.find(betaTree, 'agy-setting-betaThinkingTranslate').props.onCheckedChange(false);
  betaTree = autoUi.renderSettings();
  assert.equal(autoUi.find(betaTree, 'agy-setting-row-betaThinkingOptions'), null);
  assert.ok(autoUi.find(betaTree, 'agy-setting-row-betaActivityTranslate'));
  assert.ok(autoUi.find(betaTree, 'agy-setting-row-betaActivityOptions'));
  assert.ok(autoUi.find(betaTree, 'agy-beta-engine-select'));
  assert.ok(autoUi.find(betaTree, 'agy-beta-target-lang-select'));
  assert.equal(autoUi.find(betaTree, 'agy-beta-activity-engine-select'), null);
  assert.equal(autoUi.find(betaTree, 'agy-beta-activity-target-lang-select'), null);
  assert.ok(autoUi.find(betaTree, 'agy-beta-activity-clear-cache'));
  autoUi.find(betaTree, 'agy-beta-engine-select-ai').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaThinkingEngine: 'ai' });
  autoUi.find(betaTree, 'agy-beta-target-lang-select-en').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaTranslateTargetLang: 'en' });
  autoUi.find(betaTree, 'agy-beta-activity-clear-cache').props.onClick();
  assert.equal(clearCacheCalls, 1);

  // Verify English strings when betaThinkingTranslate is off and trigger is manual
  const enAutoUi = createPanelHarness(null, {
    enabled: true,
    language: 'en',
    betaThinkingTranslate: false,
    betaThinkingTrigger: 'manual',
    betaActivityTranslate: false
  });
  let enTree = enAutoUi.renderSettings();
  enAutoUi.find(enTree, 'agy-settings-cat-beta').props.onClick();
  enTree = enAutoUi.renderSettings();
  const enActRow = enAutoUi.find(enTree, 'agy-setting-row-betaActivityTranslate');
  const actTextEn = `${enAutoUi.collectText(enActRow.props.label)} ${enActRow.props.description || ''}`;
  assert.ok(actTextEn.includes('Translate steps & command summaries'));
  assert.ok(actTextEn.includes('Disabled by default. Automatically translates task steps, phase status, and command summaries with original text on hover; independent of thinking translation and shares the same engine and target language.'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(actTextEn), false);

  // Search keywords find betaActivityTranslate section from General tab even when betaThinkingTranslate is false
  enAutoUi.find(enTree, 'agy-settings-cat-general').props.onClick();
  enTree = enAutoUi.renderSettings();
  for (const kw of ['活动', '步骤', '命令摘要', 'activity', 'steps', 'command']) {
    enAutoUi.find(enTree, 'agy-settings-search').props.onChange({ target: { value: kw } });
    enTree = enAutoUi.renderSettings();
    assert.ok(enAutoUi.find(enTree, 'agy-setting-row-betaActivityTranslate'), `Search "${kw}" must match betaActivityTranslate`);
  }
});

test('Issue #160: Overview range picker auto-persists non-custom presets and skips persisting custom', () => {
  const now = Date.now();
  const sampleDash = {
    requests: [
      { id: 'r1', model: 'Gemini 3.1 Pro', timestampMs: now - 30_000, durationMs: 1000, inputTokens: 1000, cacheReadTokens: 4000, outputTokens: 200, costUsd: 0.01, status: 'success' }
    ]
  };
  const changes = [];
  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', overviewRange: 'weeklyQuota', multiAccount: false },
    { onChange: p => changes.push({ ...p }) }
  );

  // Settings remains slim without a duplicate overviewRange row
  const settingsTree = ui.renderSettings();
  assert.equal(ui.find(settingsTree, 'agy-setting-row-overviewRange'), null);

  // Selecting non-custom preset '24h' updates selection and persists { overviewRange: '24h' }
  let ovTree = ui.renderOverview(sampleDash);
  ui.find(ovTree, 'agy-range-24h').props.onClick();
  assert.deepEqual(changes, [{ overviewRange: '24h' }]);

  // Re-selecting the already-persisted preset does NOT trigger a redundant write
  ovTree = ui.renderOverview(sampleDash);
  ui.find(ovTree, 'agy-range-24h').props.onClick();
  assert.deepEqual(changes, [{ overviewRange: '24h' }]);

  // Selecting 'custom' switches locally to custom range without persisting overviewRange
  ovTree = ui.renderOverview(sampleDash);
  ui.find(ovTree, 'agy-range-custom').props.onClick();
  assert.deepEqual(changes, [{ overviewRange: '24h' }]);

  // Selecting another non-custom preset 'today' persists it cleanly
  ovTree = ui.renderOverview(sampleDash);
  ui.find(ovTree, 'agy-range-today').props.onClick();
  assert.deepEqual(changes, [{ overviewRange: '24h' }, { overviewRange: 'today' }]);
});

test('Issues #151/#153 & #161: About localizes RATE_LIMITED errors for non-ZH UIs and EventTable styles compaction rows cleanly', async () => {
  // 1. About panel: RATE_LIMITED from updateInstallState or rejected update.install never leaks Chinese in non-ZH UIs
  const enAboutUi = createPanelHarness(
    null,
    { enabled: true, language: 'en' },
    {
      updateInstallState: { status: 'failed', code: 'RATE_LIMITED', error: '检查次数过多，请稍后重试' }
    }
  );
  const enRow = enAboutUi.find(enAboutUi.renderAbout(), 'agy-setting-row-project');
  const enDescText = enAboutUi.collectText(enRow.props.description);
  assert.equal(enDescText.trim(), 'Too many checks. Try again later.');
  assert.equal(/[\u4e00-\u9fff]/.test(enDescText), false, 'English UI must never display Chinese error text');

  // Also test rejected update.install with err.code === 'RATE_LIMITED' in French via __agyI18n
  const frAboutUi = createPanelHarness(
    null,
    { enabled: true, language: 'fr' },
    {
      i18n: {
        uiText: (_zh, en, lang) => (lang === 'fr' && en === 'Too many checks. Try again later.' ? 'Trop de vérifications. Réessayez plus tard.' : en)
      },
      updateNotice: { status: 'available', version: '2.18.0', canInstall: true },
      request: async method => {
        if (method === 'update.install') {
          const err = new Error('检查次数过多，请稍后重试');
          err.code = 'RATE_LIMITED';
          throw err;
        }
        return { status: 'idle' };
      }
    }
  );
  let frTree = frAboutUi.renderAbout();
  frAboutUi.find(frTree, 'agy-install-update').props.onClick();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  frTree = frAboutUi.renderAbout();
  const frDescText = frAboutUi.collectText(frAboutUi.find(frTree, 'agy-setting-row-project').props.description);
  assert.equal(frDescText.trim(), 'Trop de vérifications. Réessayez plus tard.');
  assert.equal(/[\u4e00-\u9fff]/.test(frDescText), false);

  // 2. EventTable: compaction rows render .pt-compaction-tag, tooltip, duration fallback, and throughput/duration speedTip
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(panelsSrc, /\.pt-compaction-tag\{[^}]*font-weight:var\(--agy-fw-medium,500\)/);
  const now = Date.now();
  const compactDash = {
    requests: [
      {
        id: 'cmp-1',
        kind: 'compaction',
        role: 'compaction',
        model: 'Claude Sonnet 4.6',
        timestampMs: now - 10_000,
        durationMs: 4200,
        ttftMs: null,
        tps: 38.4,
        inputTokens: 12000,
        cacheReadTokens: 180000,
        cacheHitPercent: 93.8,
        outputTokens: 640,
        costUsd: 0.08,
        status: 'success'
      },
      {
        id: 'req-normal',
        model: 'Gemini 3.1 Pro',
        timestampMs: now - 5_000,
        durationMs: 1800,
        ttftMs: 400,
        tps: 75,
        inputTokens: 1000,
        cacheReadTokens: 9000,
        cacheHitPercent: 90,
        outputTokens: 300,
        costUsd: 0.01,
        status: 'success'
      }
    ]
  };

  const zhUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', multiAccount: false });
  const zhTable = zhUi.renderEventTable(compactDash, false);
  const zhBadge = zhUi.find(zhTable, 'agy-request-compaction-badge');
  assert.ok(zhBadge);
  assert.equal(zhBadge.props.className, 'pt-compaction-tag');
  assert.equal(zhUi.collectText(zhBadge).trim(), '压缩');
  assert.equal(zhBadge.props['data-pt-tip'], '上下文压缩');
  const zhSpeedCell = zhUi.findAll(zhTable, n => n.type === 'td' && String(n.props?.['data-pt-tip'] || '').includes('压缩总耗时'))[0];
  assert.ok(zhSpeedCell);
  assert.ok(zhSpeedCell.props['data-pt-tip'].includes('压缩总吞吐（含预填充）：38.4 tok/s'));
  assert.ok(zhSpeedCell.props['data-pt-tip'].includes('压缩总耗时：4.2s'));
  assert.ok(zhUi.collectText(zhSpeedCell).includes('4.2s'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(zhUi.collectText(zhTable)), false);

  const enUi = createPanelHarness(null, { enabled: true, language: 'en', multiAccount: false });
  let enTable = enUi.renderEventTable(compactDash, false);
  const enBadge = enUi.find(enTable, 'agy-request-compaction-badge');
  assert.ok(enBadge);
  assert.equal(enUi.collectText(enBadge).trim(), 'Compact');
  assert.equal(enBadge.props['data-pt-tip'], 'Context compaction');
  const enSpeedCell = enUi.findAll(enTable, n => n.type === 'td' && String(n.props?.['data-pt-tip'] || '').includes('Compaction duration'))[0];
  assert.ok(enSpeedCell);
  assert.ok(enSpeedCell.props['data-pt-tip'].includes('Compaction throughput (incl. prefill): 38.4 tok/s'));
  assert.ok(enSpeedCell.props['data-pt-tip'].includes('Compaction duration: 4.2s'));

  // Searching 'compact' filters table rows to compaction rows only
  const searchInput = enUi.findAll(enTable, n => n.type === 'input' && n.props?.type === 'search')[0];
  assert.ok(searchInput);
  searchInput.props.onChange({ target: { value: 'compact' } });
  enTable = enUi.renderEventTable(compactDash, false);
  const filteredBody = enUi.findAll(enTable, n => n.type === 'tbody')[0];
  assert.ok(filteredBody);
  assert.ok(enUi.find(filteredBody, 'agy-request-compaction-badge'));
  assert.equal(enUi.collectText(filteredBody).includes('Gemini 3.1 Pro'), false);
});

test('PR #155 NetworkProxySection auto-detect fills verified candidates, clears authDraft on host:port change, preserves auth on same host:port, warns on needsAuth, and guards SSH windows', async () => {
  // 1. Verified candidate on DIFFERENT host:port MUST clear saved authDraft (security!) and stay draft-only (no auto-save)
  const changes = [];
  let resolveDetect;
  const detectUi = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      proxyEnabled: true,
      proxyUrl: 'http://alice:supersecret@127.0.0.1:7897',
      proxyBypass: 'localhost,127.0.0.1,::1'
    },
    {
      onChange: patch => changes.push({ ...patch }),
      proxyStatus: { configured: true, mismatch: false, reason: 'active', activeDisplayUrl: 'http://***@127.0.0.1:7897', canRelaunch: true },
      detectProxies: () => new Promise(resolve => { resolveDetect = resolve; })
    }
  );
  let tree = detectUi.renderSettings();
  detectUi.find(tree, 'agy-settings-cat-accounts').props.onClick();
  tree = detectUi.renderSettings();

  const detectBtn = detectUi.find(tree, 'agy-proxy-detect');
  assert.ok(detectBtn, 'Expected agy-proxy-detect button');
  assert.equal(detectBtn.props.disabled, false);
  assert.ok(detectUi.collectText(detectBtn).includes('自动检测'));

  // Clicking starts detection: button becomes disabled with spinning progress icon
  detectBtn.props.onClick();
  tree = detectUi.renderSettings();
  const busyBtn = detectUi.find(tree, 'agy-proxy-detect');
  assert.equal(busyBtn.props.disabled, true);
  assert.ok(detectUi.collectText(busyBtn).includes('检测中…'));
  const spinIcon = detectUi.findAll(busyBtn, n => n.type === 'icon')[0];
  assert.equal(spinIcon?.props?.className, 'animate-spin');

  // Resolve with 2 verified candidates (recommended on different port 10808, second on same saved 127.0.0.1:7897) + 1 needsAuth candidate
  resolveDetect({
    ok: true,
    recommended: { url: 'http://127.0.0.1:10808', protocol: 'http', host: '127.0.0.1', port: 10808, source: 'system', verified: true, needsAuth: false, latencyMs: 38 },
    candidates: [
      { url: 'http://127.0.0.1:10808', protocol: 'http', host: '127.0.0.1', port: 10808, source: 'system', verified: true, needsAuth: false, latencyMs: 38 },
      { url: 'socks5://127.0.0.1:7897', protocol: 'socks5', host: '127.0.0.1', port: 7897, source: 'env', verified: true, needsAuth: false, latencyMs: 55 },
      { url: 'http://127.0.0.1:7890', protocol: 'http', host: '127.0.0.1', port: 7890, source: 'port', verified: false, needsAuth: true, latencyMs: 21 }
    ]
  });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  tree = detectUi.renderSettings();

  // Draft-only: no auto-save happened
  assert.equal(changes.length, 0);
  assert.equal(detectUi.find(tree, 'agy-proxy-host-input').props.value, '127.0.0.1');
  assert.equal(detectUi.find(tree, 'agy-proxy-port-input').props.value, '10808');
  const fbVerified = detectUi.find(tree, 'agy-proxy-feedback');
  assert.equal(fbVerified.props['data-tone'], 'ok');
  assert.ok(detectUi.collectText(fbVerified).includes('已填入已验证代理'));

  // Candidate pills render all 3 with source labels & latency/auth tags, zero middle dots
  const candPills = detectUi.findAll(tree, n => n.props?.['data-testid'] === 'agy-proxy-detect-candidate');
  assert.equal(candPills.length, 3);
  assert.ok(detectUi.collectText(candPills[0]).includes('系统代理'));
  assert.ok(detectUi.collectText(candPills[0]).includes('38ms'));
  assert.ok(detectUi.collectText(candPills[1]).includes('环境变量'));
  assert.ok(detectUi.collectText(candPills[1]).includes('55ms'));
  assert.ok(detectUi.collectText(candPills[2]).includes('本地端口'));
  assert.ok(detectUi.collectText(candPills[2]).includes('需鉴权'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(detectUi.collectText(tree)), false);

  // Saving the different host:port candidate MUST NOT carry over alice:supersecret@!
  detectUi.find(tree, 'agy-proxy-save-btn').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].proxyUrl, 'http://127.0.0.1:10808');
  assert.equal(changes[0].proxyUrl.includes('supersecret'), false);

  // 2. Clicking a candidate with the SAME host:port as saved proxy preserves saved authDraft
  const samePortChanges = [];
  const samePortUi = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      proxyEnabled: true,
      proxyUrl: 'http://alice:supersecret@127.0.0.1:7897',
      proxyBypass: 'localhost,127.0.0.1,::1'
    },
    {
      onChange: patch => samePortChanges.push({ ...patch }),
      detectProxies: async () => ({
        ok: true,
        recommended: { url: 'socks5://127.0.0.1:7897', protocol: 'socks5', host: '127.0.0.1', port: 7897, source: 'env', verified: true, needsAuth: false, latencyMs: 44 },
        candidates: [
          { url: 'socks5://127.0.0.1:7897', protocol: 'socks5', host: '127.0.0.1', port: 7897, source: 'env', verified: true, needsAuth: false, latencyMs: 44 },
          { url: 'http://127.0.0.1:7890', protocol: 'http', host: '127.0.0.1', port: 7890, source: 'port', verified: false, needsAuth: true, latencyMs: 18 }
        ]
      })
    }
  );
  let spTree = samePortUi.renderSettings();
  samePortUi.find(spTree, 'agy-settings-cat-accounts').props.onClick();
  spTree = samePortUi.renderSettings();
  samePortUi.find(spTree, 'agy-proxy-detect').props.onClick();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  spTree = samePortUi.renderSettings();
  assert.equal(samePortUi.collectText(spTree).includes('socks5://***@127.0.0.1:7897'), true);
  samePortUi.find(spTree, 'agy-proxy-save-btn').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(samePortChanges.at(-1).proxyUrl, 'socks5://alice:supersecret@127.0.0.1:7897');

  // Clicking needsAuth candidate sets warning tone (NEVER ok!) and clears authDraft since host:port differs
  spTree = samePortUi.renderSettings();
  const spPills = samePortUi.findAll(spTree, n => n.props?.['data-testid'] === 'agy-proxy-detect-candidate');
  spPills[1].props.onClick();
  spTree = samePortUi.renderSettings();
  const authFb = samePortUi.find(spTree, 'agy-proxy-feedback');
  assert.equal(authFb.props['data-tone'], 'warning');
  assert.notEqual(authFb.props['data-tone'], 'ok');
  assert.ok(samePortUi.collectText(authFb).includes('鉴权'));
  samePortUi.find(spTree, 'agy-proxy-save-btn').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(samePortChanges.at(-1).proxyUrl, 'http://127.0.0.1:7890');

  // 3. SSH_UNSUPPORTED response displays localized info message (zero Chinese in English UI)
  const sshRespUi = createPanelHarness(
    null,
    { enabled: true, language: 'en', proxyEnabled: true, proxyUrl: '' },
    { detectProxies: async () => ({ ok: false, code: 'SSH_UNSUPPORTED' }) }
  );
  let sshRespTree = sshRespUi.renderSettings();
  sshRespUi.find(sshRespTree, 'agy-settings-cat-accounts').props.onClick();
  sshRespTree = sshRespUi.renderSettings();
  sshRespUi.find(sshRespTree, 'agy-proxy-detect').props.onClick();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  sshRespTree = sshRespUi.renderSettings();
  const sshFbText = sshRespUi.collectText(sshRespUi.find(sshRespTree, 'agy-proxy-feedback'));
  assert.ok(sshFbText.includes('Local proxy detection is unavailable in SSH remote windows'));
  assert.equal(/[\u4e00-\u9fff]/.test(sshFbText), false);

  // 4. Known SSH remote window disables agy-proxy-detect upfront
  const sshDisabledUi = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', proxyEnabled: true, proxyUrl: '' },
    { isRemoteSsh: true }
  );
  let sshDisTree = sshDisabledUi.renderSettings();
  sshDisabledUi.find(sshDisTree, 'agy-settings-cat-accounts').props.onClick();
  sshDisTree = sshDisabledUi.renderSettings();
  assert.equal(sshDisabledUi.find(sshDisTree, 'agy-proxy-detect').props.disabled, true);

  // 5. Empty candidates displays clean localized no-proxy message
  const emptyUi = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', proxyEnabled: true, proxyUrl: '' },
    { detectProxies: async () => ({ ok: true, candidates: [], recommended: null }) }
  );
  let emptyTree = emptyUi.renderSettings();
  emptyUi.find(emptyTree, 'agy-settings-cat-accounts').props.onClick();
  emptyTree = emptyUi.renderSettings();
  emptyUi.find(emptyTree, 'agy-proxy-detect').props.onClick();
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  emptyTree = emptyUi.renderSettings();
  assert.ok(emptyUi.collectText(emptyUi.find(emptyTree, 'agy-proxy-feedback')).includes('未检测到可用本地代理'));
  assert.equal(emptyUi.find(emptyTree, 'agy-proxy-detect-candidates'), null);
});

test('Issue #135 Settings renders pasteCollapse toggle and subordinate threshold Select drawer with search coverage', () => {
  const changes = [];
  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', pasteCollapse: false, pasteCollapseThreshold: 2000 },
    { onChange: patch => changes.push({ ...patch }) }
  );
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = ui.renderSettings();

  const row = ui.find(tree, 'agy-setting-row-pasteCollapse');
  const toggleSwitch = ui.find(tree, 'agy-setting-pasteCollapse');
  assert.ok(row && toggleSwitch, 'Expected agy-setting-row-pasteCollapse in features tab');
  assert.equal(toggleSwitch.props.checked, false);
  const rowText = `${ui.collectText(row)} ${row.props.description || ''}`;
  assert.ok(rowText.includes('粘贴长文本自动转为附件'));
  assert.ok(rowText.includes('.txt'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(rowText), false);
  // Threshold drawer is hidden while OFF
  assert.equal(ui.find(tree, 'agy-setting-pasteCollapseThreshold'), null);

  // Enable pasteCollapse -> opens subordinate pt-bubble-panel drawer with 1000/2000/4000/8000 Select
  toggleSwitch.props.onCheckedChange(true);
  assert.deepEqual(changes.at(-1), { pasteCollapse: true });
  tree = ui.renderSettings();
  const drawer = ui.find(tree, 'agy-setting-row-pasteCollapseThreshold');
  const selectBtn = ui.find(tree, 'agy-setting-pasteCollapseThreshold');
  assert.ok(drawer && selectBtn);
  assert.equal(drawer.props.className, 'pt-bubble-panel');
  assert.ok(ui.find(tree, 'agy-setting-pasteCollapseThreshold-1000'));
  assert.ok(ui.find(tree, 'agy-setting-pasteCollapseThreshold-2000'));
  assert.ok(ui.find(tree, 'agy-setting-pasteCollapseThreshold-4000'));
  assert.ok(ui.find(tree, 'agy-setting-pasteCollapseThreshold-8000'));
  ui.find(tree, 'agy-setting-pasteCollapseThreshold-4000').props.onClick();
  assert.deepEqual(changes.at(-1), { pasteCollapseThreshold: 4000 });
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(drawer)), false);

  // English UI renders clean labels with zero Chinese leaks
  const enUi = createPanelHarness(null, { enabled: true, language: 'en', pasteCollapse: true, pasteCollapseThreshold: 2000 });
  let enTree = enUi.renderSettings();
  enUi.find(enTree, 'agy-settings-cat-features').props.onClick();
  enTree = enUi.renderSettings();
  const enRow = enUi.find(enTree, 'agy-setting-row-pasteCollapse');
  const enRowText = `${enUi.collectText(enRow)} ${enRow.props.description || ''}`;
  const enDrawerText = enUi.collectText(enUi.find(enTree, 'agy-setting-row-pasteCollapseThreshold'));
  assert.ok(enRowText.includes('Auto-attach long pasted text'));
  assert.ok(enRowText.includes('local Powertools data directory'));
  assert.ok(enRowText.includes('up to 32 MiB'));
  assert.ok(enDrawerText.includes('Threshold'));
  assert.ok(enDrawerText.includes('2,000 chars'));
  assert.equal(/[\u4e00-\u9fff]/.test(enRowText + enDrawerText), false);

  // Cross-category Settings search discovers pasteCollapse from General tab
  enUi.find(enTree, 'agy-settings-cat-general').props.onClick();
  enTree = enUi.renderSettings();
  enUi.find(enTree, 'agy-settings-search').props.onChange({ target: { value: 'paste' } });
  enTree = enUi.renderSettings();
  assert.ok(enUi.find(enTree, 'agy-setting-row-pasteCollapse'));
  assert.ok(enUi.find(enTree, 'agy-setting-pasteCollapseThreshold'));
});

test('v2.18.0 UI: 4-protocol Providers, minimal 3-control Subagents Settings, native 32px Overview rows, and Full-Screen Subagent Workspace View', async () => {
  const changes = [];
  const openedSubagents = [];
  const sentMessages = [];
  const abortWorkerCalls = [];
  const clearWorkerCalls = [];
  let returnCalls = 0;
  let requestedSubagentId = '';
  const intervals = [];

  const providersStore = [
    { id: 'prov-1', name: 'My Relay', protocol: 'openai-responses', baseUrl: 'https://relay.example.com/v1', apiKey: 'sk-test-123', models: ['gpt-6.2-astra', 'gpt-5-mini'] },
    { id: 'prov-2', name: 'Claude Proxy', protocol: 'anthropic', baseUrl: 'https://claude.example.com/v1', apiKey: 'sk-ant-456', models: ['claude-sonnet-4.5'] }
  ];

  const makeWorker = (idx, overrides = {}) => ({
    sessionId: `sub_${idx}`,
    runId: `run_${idx}`,
    role: `Worker Task ${idx}`,
    target: 'prov-1::gpt-6.2-astra',
    providerName: 'My Relay',
    model: 'gpt-6.2-astra',
    cwd: '/workspace/repo',
    permission: 'workspace-write',
    status: 'completed',
    phase: 'completed',
    step: 3,
    maxSteps: 12,
    startedAt: Date.now() - 40_000,
    finishedAt: Date.now() - 5_000,
    durationMs: 35_000,
    usage: { inputTokens: 1200, outputTokens: 600, totalTokens: 1800 },
    touchedFiles: [{ path: 'lib/settings.mjs', added: 12, removed: 4 }],
    totalAdded: 12,
    totalRemoved: 4,
    summary: `Summary for task ${idx}`,
    ...overrides
  });

  const activeWorker = makeWorker(1, {
    sessionId: 'sub_active',
    role: 'Frontend UX Streamlining Engineer',
    status: 'running',
    phase: 'thinking',
    permission: 'workspace-exec',
    usage: { totalTokens: 4200 }
  });
  const recentWorkers = [
    makeWorker(2, { sessionId: 'sub_done_1', role: 'Backend Hardening Reviewer', model: 'claude-sonnet-4.5', providerName: 'Claude Proxy', usage: { totalTokens: 12400 } }),
    makeWorker(3, { sessionId: 'sub_failed', role: 'Broken Test Runner', status: 'failed', error: 'Command exited with code 1' }),
    makeWorker(4, { sessionId: 'sub_aborted', role: 'Canceled Audit', status: 'aborted' }),
    makeWorker(5, { role: 'Task Five' }),
    makeWorker(6, { role: 'Task Six' }),
    makeWorker(7, { role: 'Task Seven' }),
    makeWorker(8, { role: 'Task Eight' })
  ];

  let liveStatusResponse = { ok: true, active: [activeWorker], recent: recentWorkers };
  const sessionDetails = {
    sub_done_1: {
      ...recentWorkers[0],
      turns: [
        {
          id: 'turn-1',
          prompt: 'Review lib/native-panels.js for CSS weight violations',
          startedAt: Date.now() - 30_000,
          finishedAt: Date.now() - 2_000,
          durationMs: 28_000,
          status: 'completed',
          usage: { inputTokens: 9000, outputTokens: 3400, totalTokens: 12400 },
          steps: [
            {
              index: 1,
              thinking: 'Checking font-weight declarations across native-panels.js first.',
              text: '',
              toolCalls: [
                {
                  id: 'tc-1',
                  name: 'read_file',
                  path: 'lib/native-panels.js',
                  args: { path: 'lib/native-panels.js', startLine: 1 },
                  ok: true,
                  summary: 'Read 200 lines',
                  output: 'const R = React;',
                  added: 0,
                  removed: 0,
                  durationMs: 320
                },
                {
                  id: 'tc-2',
                  name: 'edit_file',
                  path: 'lib/native-panels.js',
                  args: { path: 'lib/native-panels.js' },
                  ok: true,
                  summary: 'Updated styles',
                  output: 'Made 1 replacement',
                  added: 18,
                  removed: 6,
                  durationMs: 410
                }
              ]
            },
            {
              index: 2,
              thinking: '',
              text: 'All checks passed in `lib/native-panels.js` with **zero** numeric font-weight rules.',
              toolCalls: []
            }
          ],
          finalText: 'All checks passed in `lib/native-panels.js` with **zero** numeric font-weight rules.',
          touchedFiles: [
            { path: 'lib/native-panels.js', added: 18, removed: 6 },
            { path: 'lib/native-ui.js', added: 10, removed: 4 }
          ]
        }
      ]
    },
    sub_active: {
      ...activeWorker,
      turns: [
        {
          id: 'turn-a1',
          prompt: 'Implement full-screen subagent workspace',
          startedAt: Date.now() - 12_000,
          durationMs: 12_000,
          status: 'running',
          steps: [{ index: 1, thinking: 'Drafting layout', text: '', toolCalls: [] }],
          touchedFiles: []
        }
      ]
    }
  };

  let effectCleanups = [];
  const effectRecords = new Map();
  let effectSeq = 0;
  const runEffects = [];
  let sendFailNext = false;

  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      externalSubagents: false,
      externalWorkerTarget: '',
      externalPermission: 'read-only'
    },
    {
      onChange: patch => changes.push(patch),
      setInterval: (fn, ms) => {
        const entry = { fn, ms, cleared: false };
        intervals.push(entry);
        return entry;
      },
      clearInterval: entry => { if (entry) entry.cleared = true; },
      useEffect: (fn, deps) => {
        const key = `${fn.toString().slice(0, 90)}`;
        const prev = effectRecords.get(key);
        const changed = !prev || !Array.isArray(deps) || !Array.isArray(prev.deps)
          || deps.length !== prev.deps.length
          || deps.some((d, i) => !Object.is(d, prev.deps[i]));
        if (changed) {
          effectRecords.set(key, { deps: Array.isArray(deps) ? [...deps] : null, cleanup: prev?.cleanup, seq: ++effectSeq });
          runEffects.push({ key, fn });
        }
      },
      betaProviders: () => providersStore,
      betaProvidersList: async () => ({ ok: true, providers: providersStore }),
      externalWorkers: () => liveStatusResponse,
      externalWorkerDetail: id => sessionDetails[id] || null,
      listExternalWorkers: async () => ({ ok: true, enabled: true, providers: providersStore, activeWorkers: liveStatusResponse.active, recentWorkers: liveStatusResponse.recent }),
      getExternalWorkerStatus: async () => liveStatusResponse,
      getExternalWorkerDetail: async id => ({ ok: true, session: sessionDetails[id] || null }),
      sendExternalWorkerMessage: async (id, prompt) => {
        sentMessages.push({ id, prompt });
        if (sendFailNext) {
          sendFailNext = false;
          return { ok: false, error: 'Subagent busy' };
        }
        return { ok: true, started: true, sessionId: id };
      },
      abortExternalWorker: async sessionId => {
        abortWorkerCalls.push(sessionId);
        liveStatusResponse = { ok: true, active: [], recent: recentWorkers };
        return { ok: true, sessionId, signaled: true };
      },
      clearExternalWorkers: async () => {
        clearWorkerCalls.push(true);
        liveStatusResponse = { ok: true, active: [], recent: [] };
        return { ok: true, cleared: recentWorkers.length };
      },
      openExternalSubagent: id => openedSubagents.push(id),
      consumeRequestedExternalSubagent: () => {
        const v = requestedSubagentId;
        requestedSubagentId = '';
        return v;
      },
      returnFromPowertools: () => { returnCalls++; }
    }
  );
  const flushEffects = () => {
    const items = runEffects.splice(0, runEffects.length);
    for (const { key, fn } of items) {
      const rec = effectRecords.get(key);
      if (typeof rec?.cleanup === 'function') {
        try { rec.cleanup(); } catch {}
        rec.cleanup = null;
      }
      const cleanup = fn();
      if (typeof cleanup === 'function') {
        if (rec) rec.cleanup = cleanup;
        effectCleanups.push(cleanup);
      }
    }
  };

  // 1. Advanced tab -> Add Provider modal has strictly 4 protocols (ZERO chatgpt-siwc!)
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();
  ui.find(tree, 'agy-ai-provider-add').props.onClick();
  tree = ui.renderSettings();
  const modal = ui.find(tree, 'agy-ai-provider-modal');
  assert.ok(modal);
  for (const proto of ['openai', 'openai-responses', 'anthropic', 'gemini']) {
    assert.ok(ui.find(modal, `agy-provider-proto-${proto}`), `Protocol ${proto} must exist`);
  }
  assert.equal(ui.find(modal, 'agy-provider-proto-chatgpt-siwc'), null, 'SIWC protocol tab must be removed');
  assert.equal(ui.find(modal, 'agy-siwc-auth-box'), null, 'SIWC auth box must be removed');
  ui.find(modal, 'agy-provider-close').props.onClick();
  tree = ui.renderSettings();

  // 2. Minimal 3-control Subagents (Powertools) Settings section
  const subRow = ui.find(tree, 'agy-setting-row-externalSubagents');
  assert.ok(subRow, 'Main externalSubagents toggle row must exist');
  assert.ok(ui.collectText(subRow).includes('子智能体 (Powertools)'));
  assert.equal(ui.collectText(ui.find(subRow, 'agy-inline-beta-tag')).trim(), '(Beta)');
  assert.equal(ui.find(tree, 'agy-setting-row-externalSubagentsOptions'), null, 'Drawer hidden when externalSubagents is false');

  // Toggle ON -> reveals drawer with ONLY Execution model searchable picker + Workspace permission Select
  ui.find(tree, 'agy-setting-externalSubagents').props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { externalSubagents: true });
  runEffects.length = 0;
  tree = ui.renderSettings();
  flushEffects();
  await new Promise(r => setImmediate(r));
  let drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
  assert.ok(drawer, 'Drawer must appear when externalSubagents is true');
  assert.equal(drawer.props.className, 'pt-bubble-panel');
  assert.equal(ui.find(drawer, 'agy-external-cli-bar'), null, 'CLI bar must be removed');
  assert.equal(ui.find(drawer, 'agy-setting-row-externalReasoningEffort'), null, 'Reasoning effort selector must be removed');
  assert.equal(ui.find(drawer, 'agy-setting-row-codexModelOverride'), null, 'Codex override row must be removed');
  assert.equal(ui.find(drawer, 'agy-external-workers-live'), null, 'Live worker dump must not exist in Settings');

  // Searchable Execution model picker lists Auto + custom provider models (searchable by model or provider)
  ui.find(drawer, 'agy-setting-externalWorkerTarget').props.onClick();
  tree = ui.renderSettings();
  drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
  const picker = ui.find(drawer, 'agy-external-target-picker');
  assert.ok(picker);
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-auto'));
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-prov-1::gpt-6.2-astra'));
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-prov-2::claude-sonnet-4.5'));
  assert.equal(ui.find(picker, 'agy-setting-externalWorkerTarget-option-cli::codex'), null);

  ui.find(picker, 'agy-external-target-search').props.onChange({ target: { value: 'Claude Proxy' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-2::claude-sonnet-4.5'));
  assert.equal(ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-1::gpt-6.2-astra'), null);
  ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-2::claude-sonnet-4.5').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'prov-2::claude-sonnet-4.5' });

  // Workspace permission native "本地权限" style HC/IC/JC popover
  tree = ui.renderSettings();
  const permRow = ui.find(tree, 'agy-setting-row-externalPermission');
  assert.ok(permRow);
  const permTrigger = ui.find(permRow, 'agy-setting-externalPermission');
  assert.ok(permTrigger);
  assert.equal(ui.findAll(permTrigger, n => n.type === 'icon')[0].props.name, 'visibility');
  assert.ok(ui.collectText(permTrigger).includes('只读'));
  assert.equal(permTrigger.props['aria-expanded'], false, 'Permission popover starts closed');
  permTrigger.props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-externalPermission').props['aria-expanded'], true);
  const permPop = ui.find(tree, 'agy-external-permission-popover');
  assert.ok(permPop, 'Permission popover opens on trigger click');
  assert.ok(String(permPop.props.className || '').includes('pt-popover-card'));
  assert.ok(ui.collectText(permPop).includes('工作区权限'));
  for (const [val, ico, title, sub] of [
    ['read-only', 'visibility', '只读', '仅读取、搜索与审查，不修改文件。'],
    ['workspace-write', 'edit', '编辑代码', '允许在工作区内读写文件，不运行命令。'],
    ['workspace-exec', 'shield', '编辑与命令', '允许修改工作区代码并运行终端命令。']
  ]) {
    const opt = ui.find(permPop, `agy-setting-externalPermission-${val}`);
    assert.ok(opt, `Permission option ${val} must render`);
    assert.equal(opt.props.role, 'option');
    assert.equal(opt.props['aria-selected'], val === 'read-only');
    assert.equal(ui.findAll(opt, n => n.type === 'icon')[0].props.name, ico);
    const optText = ui.collectText(opt);
    assert.ok(optText.includes(title));
    assert.ok(optText.includes(sub));
    const hasCheck = ui.findAll(opt, n => n.type === 'icon' && n.props.name === 'check').length === 1;
    assert.equal(hasCheck, val === 'read-only');
  }
  ui.find(permPop, 'agy-setting-externalPermission-workspace-exec').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalPermission: 'workspace-exec' });
  tree = ui.renderSettings();
  const updatedTrigger = ui.find(tree, 'agy-setting-externalPermission');
  assert.equal(ui.findAll(updatedTrigger, n => n.type === 'icon')[0].props.name, 'shield');
  assert.ok(ui.collectText(updatedTrigger).includes('编辑与命令'));
  assert.equal(ui.find(tree, 'agy-setting-externalPermission-warning'), null);
  updatedTrigger.props.onClick();
  tree = ui.renderSettings();
  ui.find(tree, 'agy-setting-externalPermission-full-access').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalPermission: 'full-access' });
  tree = ui.renderSettings();
  assert.match(ui.collectText(ui.find(tree, 'agy-setting-externalPermission-warning')), /明确请求.*关闭沙箱/);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);

  // 3. Native-style 32px OverviewExternalWorkers list
  const emptyOvUi = createPanelHarness(null, { enabled: true, externalSubagents: true }, { externalWorkers: () => ({ active: [], recent: [] }) });
  assert.equal(emptyOvUi.renderOverviewExternalWorkers(), null, 'Returns null when no subagents exist');
  const offOvUi = createPanelHarness(null, { enabled: true, externalSubagents: false }, { externalWorkers: () => liveStatusResponse });
  assert.equal(offOvUi.renderOverviewExternalWorkers(), null, 'Returns null when externalSubagents is false');

  intervals.length = 0;
  runEffects.length = 0;
  let ovTree = ui.renderOverviewExternalWorkers();
  flushEffects();
  assert.ok(ovTree);
  assert.equal(ovTree.props['data-testid'], 'agy-external-overview-panel');
  assert.ok(ui.collectText(ovTree).includes('子智能体 (Powertools)'));
  assert.ok(intervals.some(i => i.ms === 2000), 'Polls every 2000ms while any subagent is running');

  // Shows first 6 rows + "显示其余 2 个子智能体" overflow button (8 total = 1 active + 7 recent)
  const initialRows = ui.findAll(ovTree, n => n.props?.className === 'pt-ext-ov-row');
  assert.equal(initialRows.length, 6);
  const moreBtn = ui.find(ovTree, 'agy-external-overview-more');
  assert.ok(moreBtn);
  assert.equal(ui.collectText(moreBtn).trim(), '显示其余 2 个子智能体');

  // Verify icons & pill badges on rows
  const activeRow = ui.find(ovTree, 'agy-external-worker-row-sub_active');
  const activeIcon = ui.findAll(activeRow, n => n.type === 'icon')[0];
  assert.equal(activeIcon.props.name, 'progress_activity');
  assert.equal(activeIcon.props.className, 'animate-spin');
  assert.equal(ui.collectText(ui.find(activeRow, 'agy-external-worker-row-model-sub_active')).trim(), 'gpt-6.2-astra');
  assert.equal(ui.collectText(ui.find(activeRow, 'agy-external-worker-row-tok-sub_active')).trim(), '4.2K');

  const doneRow = ui.find(ovTree, 'agy-external-worker-row-sub_done_1');
  assert.equal(ui.findAll(doneRow, n => n.type === 'icon')[0].props.name, 'check_circle');
  assert.equal(ui.findAll(doneRow, n => n.type === 'icon')[0].props.style?.color, 'var(--muted-foreground)');
  assert.equal(ui.collectText(ui.find(doneRow, 'agy-external-worker-row-model-sub_done_1')).trim(), 'claude-sonnet-4.5');

  const failedRow = ui.find(ovTree, 'agy-external-worker-row-sub_failed');
  assert.equal(ui.findAll(failedRow, n => n.type === 'icon')[0].props.name, 'error');
  const abortedRow = ui.find(ovTree, 'agy-external-worker-row-sub_aborted');
  assert.equal(ui.findAll(abortedRow, n => n.type === 'icon')[0].props.name, 'block');

  // Clicking overflow expands to all 8 rows
  moreBtn.props.onClick();
  ovTree = ui.renderOverviewExternalWorkers();
  assert.equal(ui.findAll(ovTree, n => n.props?.className === 'pt-ext-ov-row').length, 8);
  assert.equal(ui.collectText(ui.find(ovTree, 'agy-external-overview-more')).trim(), '收起子智能体');

  // Clicking a row opens the full-screen SubagentWorkspaceView via openExternalSubagent
  doneRow.props.onClick();
  assert.deepEqual(openedSubagents, ['sub_done_1']);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(ovTree)), false);

  // 4. Full-Screen SubagentWorkspaceView via Page() & direct interactions
  // Regular Page nav keeps ONLY the 6 standard tabs even when externalSubagents === true (no redundant 7th subagents tab)
  let pageTree = ui.renderPage();
  assert.equal(ui.find(pageTree, 'agy-tab-subagents'), null, 'Page nav must NOT render redundant 子智能体 tab even when externalSubagents is enabled');
  const navEl = ui.find(pageTree, 'agy-page-tabs');
  assert.ok(navEl && navEl.props.className.includes('agy-pill'), 'Page tabs nav keeps agy-pill capsule class');
  assert.deepEqual(
    navEl.children.map(btn => btn.props?.['data-testid']),
    ['agy-tab-overview', 'agy-tab-requests', 'agy-tab-errors', 'agy-tab-quota', 'agy-tab-pricing', 'agy-tab-settings']
  );

  // Opening with requestedExternalSubagent enters full-screen SubagentWorkspaceView
  ui.unmountComponent('page');
  requestedSubagentId = 'sub_done_1';
  intervals.length = 0;
  runEffects.length = 0;
  let wsTree = ui.renderPage();
  flushEffects();
  assert.ok(ui.find(wsTree, 'agy-subagent-workspace'), 'Page renders full-screen SubagentWorkspaceView');
  const wsHeader = ui.find(wsTree, 'agy-subws-header');
  assert.equal(ui.collectText(ui.find(wsHeader, 'agy-subws-title')).trim(), 'Backend Hardening Reviewer');
  assert.equal(ui.find(wsHeader, 'agy-subws-model'), null, 'Model pill must not clutter top header');
  assert.equal(ui.find(wsHeader, 'agy-subws-perm'), null, 'Permission pill must not clutter top header');
  assert.equal(ui.find(wsHeader, 'agy-subws-clear'), null, 'Clear completed moved into right sidebar header');
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-ext-subagent-composer-model')).trim(), 'claude-sonnet-4.5');
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-perm')).trim(), '编辑代码');

  // Timeline: summary row, prompt, collapsible thinking, collapsible tool calls, safe markdown, expandable changed files card
  const summaryText = ui.collectText(ui.find(wsTree, 'agy-subws-summary'));
  assert.ok(summaryText.includes('用时 35s'));
  assert.ok(summaryText.includes('2 步'));
  assert.ok(summaryText.includes('12.4K tok'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(summaryText), false);

  assert.equal(ui.find(wsTree, 'agy-subws-thinking-body-0-0'), null, 'Thinking starts collapsed');
  ui.find(wsTree, 'agy-subws-thinking-toggle-0-0').props.onClick();
  wsTree = ui.renderPage();
  assert.ok(ui.collectText(ui.find(wsTree, 'agy-subws-thinking-body-0-0')).includes('font-weight declarations'));

  assert.equal(ui.find(wsTree, 'agy-subws-tool-group-list-0-tg-0'), null, 'Completed tool group starts auto-collapsed like main conversation');
  const groupToggle = ui.find(wsTree, 'agy-subws-tool-group-toggle-0-tg-0');
  assert.ok(groupToggle, 'Completed tool steps are grouped into a single native collapsible');
  assert.ok(ui.collectText(groupToggle).includes('探索文件，编辑文件'), `Unexpected group summary: ${ui.collectText(groupToggle)}`);
  groupToggle.props.onClick();
  wsTree = ui.renderPage();

  assert.equal(ui.find(wsTree, 'agy-subws-tool-detail-0-0-1'), null, 'Tool call detail starts collapsed');
  const toolToggle = ui.find(wsTree, 'agy-subws-tool-toggle-0-0-1');
  assert.ok(ui.collectText(toolToggle).includes('edit_file'));
  assert.ok(ui.collectText(toolToggle).includes('native-panels.js'));
  assert.ok(ui.collectText(toolToggle).includes('+18'));
  assert.ok(ui.collectText(toolToggle).includes('-6'));
  toolToggle.props.onClick();
  wsTree = ui.renderPage();
  assert.ok(ui.collectText(ui.find(wsTree, 'agy-subws-tool-detail-0-0-1')).includes('Made 1 replacement'));

  // Safe markdown renders bold & code elements (no raw HTML)
  const stepMd = ui.find(wsTree, 'agy-subws-step-text-0-1');
  assert.ok(stepMd);
  assert.ok(ui.findAll(stepMd, n => n.type === 'code').length >= 1);
  assert.ok(ui.findAll(stepMd, n => n.type === 'strong').length >= 1);

  // Changed files card ("2 个文件已更改 +28 -10") expands to list touched files
  const filesCard = ui.find(wsTree, 'agy-subws-files-0');
  const filesToggleText = ui.collectText(ui.find(filesCard, 'agy-subws-files-toggle-0'));
  assert.ok(filesToggleText.includes('2 个文件已更改'));
  assert.ok(filesToggleText.includes('+28'));
  assert.ok(filesToggleText.includes('-10'));
  assert.equal(ui.find(wsTree, 'agy-subws-files-list-0'), null);
  ui.find(wsTree, 'agy-subws-files-toggle-0').props.onClick();
  wsTree = ui.renderPage();
  const filesListText = ui.collectText(ui.find(wsTree, 'agy-subws-files-list-0'));
  assert.ok(filesListText.includes('lib/native-panels.js'));
  assert.ok(filesListText.includes('lib/native-ui.js'));

  // Composer sends message & handles error cleanly preserving draft
  sendFailNext = true;
  ui.find(wsTree, 'agy-ext-subagent-input').props.onChange({ target: { value: 'Follow up check' } });
  wsTree = ui.renderPage();
  ui.find(wsTree, 'agy-ext-subagent-send').props.onClick();
  await new Promise(r => setImmediate(r));
  wsTree = ui.renderPage();
  assert.equal(sentMessages.length, 1);
  assert.deepEqual(sentMessages[0], { id: 'sub_done_1', prompt: 'Follow up check' });
  assert.ok(ui.collectText(ui.find(wsTree, 'agy-ext-subagent-error')).includes('Subagent busy'));
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-input').props.value, 'Follow up check', 'Draft preserved on send error');

  // Retry send succeeds & clears draft
  ui.find(wsTree, 'agy-ext-subagent-send').props.onClick();
  await new Promise(r => setImmediate(r));
  wsTree = ui.renderPage();
  assert.equal(sentMessages.length, 2);
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-input').props.value, '');

  // Right sidebar groups 进行中 & 已完成; clicking active row switches session and displays live Stop button
  const sidebar = ui.find(wsTree, 'agy-subws-sidebar');
  assert.ok(ui.find(sidebar, 'agy-subws-group-active'));
  assert.ok(ui.find(sidebar, 'agy-subws-group-recent'));
  assert.equal(ui.find(sidebar, 'agy-subws-side-row-sub_done_1').props['data-active'], 'true');
  ui.find(sidebar, 'agy-subws-side-row-sub_active').props.onClick();
  wsTree = ui.renderPage();
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-title')).trim(), 'Frontend UX Streamlining Engineer');
  assert.ok(ui.find(wsTree, 'agy-subws-live-status'));
  assert.ok(ui.find(wsTree, 'agy-ext-subagent-stop'), 'Stop button appears while running');
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-send'), null, 'Send button hidden while running');

  // Clicking Stop aborts running subagent -> clear completed button appears in right sidebar header next to 已完成
  ui.find(wsTree, 'agy-ext-subagent-stop').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(abortWorkerCalls, ['sub_active']);
  wsTree = ui.renderPage();
  const clearBtn = ui.find(ui.find(wsTree, 'agy-subws-sidebar'), 'agy-subws-clear');
  assert.ok(clearBtn, 'Clear completed button resides in right sidebar header next to Completed');
  clearBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(clearWorkerCalls.length, 1);

  // Fullscreen toggle button shows 停靠侧栏 and returns to regular Page tabs when dockExternalSubagent is absent
  const toggleBtnFs = ui.find(wsTree, 'agy-ext-subagent-toggle-fullscreen');
  assert.ok(ui.collectText(toggleBtnFs).includes('停靠侧栏'));
  toggleBtnFs.props.onClick();
  wsTree = ui.renderPage();
  assert.ok(ui.find(wsTree, 'agy-management-page'), 'Dock/exit fallback returns to regular Powertools tabs when no dockExternalSubagent hook exists');

  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(wsTree)), false);

  for (const cleanup of effectCleanups) cleanup();
  effectCleanups = [];

  // Static CSS & hygiene checks in lib/native-panels.js
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.equal(/font-weight\s*:\s*(?:100|200|300|400|500|600|700|800|900)(?=[;}!])/.test(panelsSrc), false);
  assert.equal(panelsSrc.includes('.pt-siwc-'), false);
  assert.equal(panelsSrc.includes('chatgpt-siwc'), false);
  assert.match(panelsSrc, /\.pt-provider-modal\{max-width:520px/);
});

test('Issue #871: a subagent without a measured context size shows neither 0% nor 100%', () => {
  const worker = (sessionId, usage) => ({
    sessionId,
    role: 'Codex run',
    status: 'completed',
    backend: 'codex',
    model: 'gpt-6.3-astra',
    permission: 'read-only',
    contextWindow: { usedTokens: 0, maxTokens: 1_000_000, usedPercent: 0, cachedTokens: 0, newInputTokens: 0, cacheHitPercent: 0, usageSource: 'unavailable' },
    usage,
    turns: []
  });
  const finished = worker('sub_unknown_1', { inputTokens: 4_220_000, cachedInputTokens: 3_970_000, outputTokens: 0, totalTokens: 4_220_000 });
  const fresh = worker('sub_fresh_1', { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  const status = { ok: true, active: [], recent: [finished, fresh] };
  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    externalWorkers: () => status,
    externalWorkerDetail: id => status.recent.find(item => item.sessionId === id) || null,
    getExternalWorkerStatus: async () => status
  });

  const overview = ui.renderOverviewExternalWorkers();
  assert.equal(ui.find(overview, 'agy-external-worker-row-ctx-sub_unknown_1'), null);
  assert.equal(ui.collectText(ui.find(overview, 'agy-external-worker-row-tok-sub_unknown_1')).trim(), '4.22M');
  assert.equal(ui.collectText(ui.find(overview, 'agy-external-worker-row-ctx-sub_fresh_1')).trim(), '0%');

  let tree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_unknown_1' });
  const trigger = ui.find(tree, 'agy-ext-subagent-ctx-trigger');
  assert.equal(ui.collectText(trigger).trim(), '4.22M');
  assert.equal(trigger.props.style.color, 'var(--muted-foreground)');
  trigger.props.onClick();
  tree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_unknown_1' });
  const popover = ui.collectText(ui.find(tree, 'agy-ext-subagent-ctx-popover'));
  assert.ok(popover.includes('- / 1M'), popover);
  assert.ok(popover.includes('累计输入'));
  assert.equal(popover.includes('%'), false, popover);
  assert.equal(popover.includes('剩余空间'), false);
});

test('SubagentWorkspaceView deduplicates live finalText against earlier steps and keeps running tool groups active', () => {
  const commentary = '已核对阅读模块的 8 个清单服务。我会继续核对这些入口启动了哪些任务。';
  const untruncatedStep = 'B'.repeat(20000);
  const extendedFinal = untruncatedStep + '\nConclusion after tools.';
  const truncatedStep = 'A'.repeat(65536);
  const fullFinal = truncatedStep + 'TAIL_END';
  const workers = [
    {
      sessionId: 'codex_running',
      role: 'Codex Running Worker',
      status: 'running',
      phase: 'tool',
      backend: 'codex',
      model: 'gpt-6.2-astra',
      permission: 'read-only',
      turns: [{
        id: 't-run',
        prompt: 'Audit reader power',
        status: 'running',
        startedAt: Date.now() - 10_000,
        finalText: commentary,
        steps: [
          { index: 1, thinking: '', text: commentary, toolCalls: [] },
          {
            index: 2,
            thinking: '',
            text: '',
            toolCalls: [
              { id: 'c1', name: 'run_command', args: { command: 'rg foo' }, ok: false, summary: 'exit 1' },
              { id: 'c2', name: 'run_command', args: { command: 'rg bar' }, ok: true, summary: 'exit 0' }
            ]
          }
        ]
      }]
    },
    {
      sessionId: 'codex_failed_after_tool',
      role: 'Codex Failed After Tool',
      status: 'failed',
      phase: 'failed',
      backend: 'codex',
      model: 'gpt-6.2-astra',
      permission: 'read-only',
      turns: [{
        id: 't-fail',
        prompt: 'Audit reader power',
        status: 'failed',
        error: 'Timed out',
        finalText: commentary,
        steps: [
          { index: 1, thinking: '', text: commentary, toolCalls: [] },
          { index: 2, thinking: '', text: '', toolCalls: [{ id: 'c1', name: 'run_command', args: { command: 'rg foo' }, ok: false, summary: 'exit 1' }] }
        ]
      }]
    },
    {
      sessionId: 'claude_joined',
      role: 'Claude Multi-Block',
      status: 'completed',
      phase: 'completed',
      backend: 'claude',
      model: 'claude-sonnet-4.5',
      permission: 'read-only',
      turns: [{
        id: 't-claude',
        prompt: 'Check modules',
        status: 'completed',
        finalText: 'First block.\nSecond block.',
        steps: [
          { index: 1, thinking: '', text: 'First block.', toolCalls: [] },
          { index: 2, thinking: '', text: 'Second block.', toolCalls: [] }
        ]
      }]
    },
    {
      sessionId: 'claude_raw_ws',
      role: 'Claude Multi-Block With Whitespace',
      status: 'completed',
      phase: 'completed',
      backend: 'claude',
      model: 'claude-sonnet-4.5',
      permission: 'read-only',
      turns: [{
        id: 't-claude-ws',
        prompt: 'Check modules',
        status: 'completed',
        finalText: 'First block.  \nSecond block.',
        steps: [
          { index: 1, thinking: '', text: 'First block.  ', toolCalls: [] },
          { index: 2, thinking: '', text: 'Second block.', toolCalls: [] }
        ]
      }]
    },
    {
      sessionId: 'codex_untruncated_prefix',
      role: 'Codex Untruncated Prefix',
      status: 'completed',
      phase: 'completed',
      backend: 'codex',
      model: 'gpt-6.2-astra',
      permission: 'read-only',
      turns: [{
        id: 't-untrunc',
        prompt: 'Write report',
        status: 'completed',
        finalText: extendedFinal,
        steps: [
          { index: 1, thinking: '', text: untruncatedStep, toolCalls: [] }
        ]
      }]
    },
    {
      sessionId: 'codex_truncated',
      role: 'Codex Truncated Step',
      status: 'completed',
      phase: 'completed',
      backend: 'codex',
      model: 'gpt-6.2-astra',
      permission: 'read-only',
      turns: [{
        id: 't-trunc',
        prompt: 'Write full report',
        status: 'completed',
        finalText: fullFinal,
        steps: [
          { index: 1, thinking: '', text: truncatedStep, toolCalls: [] }
        ]
      }]
    },
    {
      sessionId: 'api_distinct',
      role: 'API Distinct Final',
      status: 'completed',
      phase: 'completed',
      backend: 'api',
      model: 'gpt-6.2-astra',
      permission: 'read-only',
      turns: [{
        id: 't-distinct',
        prompt: 'Summarize',
        status: 'completed',
        finalText: 'Reached maximum step limit (20) before final completion.',
        steps: []
      }]
    }
  ];
  const byId = Object.fromEntries(workers.map(w => [w.sessionId, w]));
  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', externalSubagents: true },
    {
      externalWorkers: () => ({
        active: [byId.codex_running],
        recent: workers.slice(1)
      }),
      externalWorkerDetail: id => byId[id] || null
    }
  );

  // 1. Running Codex turn: no duplicate final block, active tool group stays active without premature failed badge
  const runTree = ui.renderSubagentWorkspace({ initialSessionId: 'codex_running' });
  assert.equal(ui.find(runTree, 'agy-subws-final-0'), null, 'running turn must not duplicate earlier step text as finalText');
  assert.equal(ui.findAll(runTree, n => n.props?.['data-testid']?.startsWith('agy-subws-step-text-')).length, 1);
  assert.equal(ui.collectText(ui.find(runTree, 'agy-subws-step-text-0-0')).trim(), commentary);
  const runToolGroup = ui.find(runTree, 'agy-subws-tool-group-0-tg-1');
  assert.ok(runToolGroup, 'running tool group must render');
  assert.equal(runToolGroup.props['data-active'], 'true', 'running tool group must stay active when finalText is stale commentary');
  assert.equal(ui.collectText(runToolGroup).includes('项失败'), false, 'running tool group must not show completed failure badge');

  // 2. Failed turn ending on a tool step: earlier step text matches finalText so no duplicate
  const failTree = ui.renderSubagentWorkspace({ initialSessionId: 'codex_failed_after_tool' });
  assert.equal(ui.find(failTree, 'agy-subws-final-0'), null, 'failed turn ending on a tool step must not duplicate earlier text');
  const failToolGroup = ui.find(failTree, 'agy-subws-tool-group-0-tg-1');
  assert.equal(failToolGroup.props['data-active'], 'false');
  assert.equal(ui.collectText(failToolGroup).includes('1 项失败'), true);

  // 3. Claude multi-block turn where finalText equals newline-joined steps (trimmed and raw whitespace)
  const claudeTree = ui.renderSubagentWorkspace({ initialSessionId: 'claude_joined' });
  assert.equal(ui.find(claudeTree, 'agy-subws-final-0'), null, 'joined multi-block finalText must not duplicate step blocks');
  const claudeWsTree = ui.renderSubagentWorkspace({ initialSessionId: 'claude_raw_ws' });
  assert.equal(ui.find(claudeWsTree, 'agy-subws-final-0'), null, 'raw whitespace-preserving joined finalText must not duplicate step blocks');

  // 4. Untruncated 20 KB step that is a prefix of a longer finalText stays untouched and finalText still renders
  const untruncTree = ui.renderSubagentWorkspace({ initialSessionId: 'codex_untruncated_prefix' });
  assert.equal(ui.collectText(ui.find(untruncTree, 'agy-subws-step-text-0-0')), untruncatedStep);
  const untruncFinalNode = ui.find(untruncTree, 'agy-subws-final-0');
  assert.ok(untruncFinalNode, 'untruncated prefix must still render agy-subws-final-0');
  assert.equal(ui.collectText(untruncFinalNode).includes('Conclusion after tools.'), true);
  assert.equal(ui.collectText(untruncFinalNode).startsWith(untruncatedStep), true);

  // 5. Truncated 64 KB step text replaced in place with full finalText (single render, no tail loss)
  const truncTree = ui.renderSubagentWorkspace({ initialSessionId: 'codex_truncated' });
  assert.equal(ui.find(truncTree, 'agy-subws-final-0'), null, 'truncated step matched by full finalText must not render twice');
  assert.equal(ui.collectText(ui.find(truncTree, 'agy-subws-step-text-0-0')), fullFinal);

  // 6. Distinct finalText with no matching step text still renders
  const distinctTree = ui.renderSubagentWorkspace({ initialSessionId: 'api_distinct' });
  const distinctFinal = ui.find(distinctTree, 'agy-subws-final-0');
  assert.ok(distinctFinal, 'distinct finalText must render');
  assert.equal(ui.collectText(distinctFinal).trim(), 'Reached maximum step limit (20) before final completion.');
});

test('Powertools Subagents Context Ring, Context/Speed popovers, Codex terminal resume copy, and dynamic Codex catalog + per-model effort UI', async () => {
  const changes = [];
  const clipboardWrites = [];
  const listCalls = [];
  const timers = [];
  const providersStore = [
    {
      id: 'prov-relay',
      name: 'OpenAI Relay',
      protocol: 'openai-responses',
      baseUrl: 'https://relay.example.com/v1',
      hasKey: true,
      models: ['gpt-6.2-astra', 'claude-sonnet-4.5']
    }
  ];
  let codexCatalog = {
    available: true,
    version: '0.118.0',
    source: 'codex-desktop',
    path: '/usr/local/bin/codex',
    defaultModel: 'cpa/GPT-6.2-Astra',
    defaultEffort: 'high',
    models: [
      {
        model: 'cpa/GPT-6.2-Astra',
        displayName: 'GPT-6.2 Astra',
        description: 'Frontier reasoning model',
        isDefault: true,
        defaultReasoningEffort: 'high',
        supportedReasoningEfforts: [
          { reasoningEffort: 'low', description: 'Quick answers' },
          { reasoningEffort: 'high', description: 'Deep analysis' },
          { reasoningEffort: 'xhigh', description: 'Extended reasoning' },
          { reasoningEffort: 'ultra', description: 'Maximum depth' }
        ],
        contextWindow: 258000
      },
      {
        model: 'fast-No-Effort',
        displayName: 'Fast No Effort',
        description: 'Low-latency model without reasoning controls',
        isDefault: false,
        defaultReasoningEffort: '',
        supportedReasoningEfforts: [],
        contextWindow: 128000
      }
    ]
  };

  const codexWorker = {
    sessionId: 'sub_codex_1',
    role: 'Native Codex Engine & Capabilities Researcher',
    status: 'completed',
    backend: 'codex',
    codexSource: 'codex-desktop',
    model: 'cpa/GPT-6.2-Astra',
    reasoningEffort: 'xhigh',
    permission: 'workspace-exec',
    resumeCommand: '"codex" resume 01a2b3c4-5678-90ab-cdef',
    durationMs: 42000,
    speedTps: 139.5,
    contextWindow: {
      usedTokens: 60114,
      maxTokens: 258000,
      usedPercent: 23.3,
      cachedTokens: 48000,
      newInputTokens: 12114,
      cacheHitPercent: 79.8
    },
    usage: {
      inputTokens: 90000,
      outputTokens: 14500,
      cachedInputTokens: 48000,
      totalTokens: 104500
    },
    turns: [
      {
        id: 't1',
        prompt: 'Audit codex bridge protocol',
        durationMs: 42000,
        status: 'completed',
        usage: { inputTokens: 90000, outputTokens: 14500, totalTokens: 104500 },
        steps: [{ index: 1, thinking: '', text: 'Completed audit.', toolCalls: [] }],
        finalText: 'Completed audit.',
        touchedFiles: []
      }
    ]
  };
  const warningWorker = {
    sessionId: 'sub_warn_1',
    role: 'High Context Warning Reviewer',
    status: 'completed',
    backend: 'api',
    codexSource: '',
    providerName: 'OpenAI Relay',
    model: 'claude-sonnet-4.5',
    reasoningEffort: '',
    permission: 'read-only',
    resumeCommand: '',
    durationMs: 19000,
    speedTps: 52.0,
    contextWindow: {
      usedTokens: 130000,
      maxTokens: 200000,
      usedPercent: 65.0,
      cachedTokens: 65000,
      newInputTokens: 65000,
      cacheHitPercent: 50.0
    },
    usage: { inputTokens: 130000, outputTokens: 8000, totalTokens: 138000 }
  };
  const criticalWorker = {
    sessionId: 'sub_crit_1',
    role: 'Near-Full Context Audit',
    status: 'completed',
    backend: 'api',
    codexSource: '',
    providerName: 'OpenAI Relay',
    model: 'gpt-6.2-astra',
    reasoningEffort: '',
    permission: 'read-only',
    resumeCommand: '',
    durationMs: 31000,
    speedTps: 18.4,
    contextWindow: {
      usedTokens: 169000,
      maxTokens: 200000,
      usedPercent: 84.5,
      cachedTokens: 100000,
      newInputTokens: 69000,
      cacheHitPercent: 59.2
    },
    usage: { inputTokens: 169000, outputTokens: 9000, totalTokens: 178000 }
  };
  const legacyWorker = {
    sessionId: 'sub_legacy_1',
    role: 'Legacy Token-Only Worker',
    status: 'completed',
    backend: 'api',
    providerName: 'OpenAI Relay',
    model: 'gpt-6.2-astra',
    permission: 'read-only',
    resumeCommand: '',
    contextWindow: null,
    speedTps: null,
    usage: { inputTokens: 2400, outputTokens: 1100, totalTokens: 3500 }
  };

  const liveStatus = { ok: true, active: [], recent: [codexWorker, warningWorker, criticalWorker, legacyWorker] };
  const detailsById = {
    sub_codex_1: codexWorker,
    sub_warn_1: warningWorker,
    sub_crit_1: criticalWorker,
    sub_legacy_1: legacyWorker
  };

  const effectRecords = new Map();
  const runEffects = [];
  const flushEffects = () => {
    const items = runEffects.splice(0, runEffects.length);
    for (const { key, fn } of items) {
      const rec = effectRecords.get(key);
      if (typeof rec?.cleanup === 'function') {
        try { rec.cleanup(); } catch {}
        rec.cleanup = null;
      }
      const cleanup = fn();
      if (typeof cleanup === 'function' && rec) rec.cleanup = cleanup;
    }
  };

  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      externalSubagents: true,
      externalWorkerTarget: '',
      externalCodexEffort: '',
      externalPermission: 'read-only'
    },
    {
      onChange: patch => changes.push(patch),
      onClipboardWrite: txt => clipboardWrites.push(txt),
      setTimeout: (fn, ms) => {
        const entry = { fn, ms, cleared: false };
        timers.push(entry);
        return entry;
      },
      clearTimeout: entry => { if (entry) entry.cleared = true; },
      useEffect: (fn, deps) => {
        const key = `${fn.toString().slice(0, 96)}`;
        const prev = effectRecords.get(key);
        const changed = !prev || !Array.isArray(deps) || !Array.isArray(prev.deps)
          || deps.length !== prev.deps.length
          || deps.some((d, i) => !Object.is(d, prev.deps[i]));
        if (changed) {
          effectRecords.set(key, { deps: Array.isArray(deps) ? [...deps] : null, cleanup: prev?.cleanup });
          runEffects.push({ key, fn });
        }
      },
      betaProviders: () => providersStore,
      betaProvidersList: async () => ({ ok: true, providers: providersStore }),
      externalWorkers: () => liveStatus,
      externalWorkerDetail: id => detailsById[id] || null,
      listExternalWorkers: async opts => {
        listCalls.push(opts || {});
        return {
          ok: true,
          enabled: true,
          codex: codexCatalog,
          providers: providersStore,
          activeWorkers: liveStatus.active,
          recentWorkers: liveStatus.recent
        };
      },
      getExternalWorkerStatus: async () => liveStatus,
      getExternalWorkerDetail: async id => ({ ok: true, session: detailsById[id] || null })
    }
  );

  // 1. Overview rows render Context Ring SVG + semantic color + stripped trailing .0 + exact model pill (and fallback for legacy sessions)
  const ovTree = ui.renderOverviewExternalWorkers();
  assert.ok(ovTree);
  const codexRing = ui.find(ovTree, 'agy-external-worker-row-ctx-sub_codex_1');
  assert.ok(codexRing, 'Codex row must render Context Ring');
  assert.equal(codexRing.props.style.color, 'var(--primary)');
  assert.equal(ui.collectText(codexRing).trim(), '23.3%');
  assert.ok(codexRing.props['data-pt-tip'].includes('23.3%'));
  assert.ok(codexRing.props['data-pt-tip'].includes('79.8%'));
  assert.ok(codexRing.props['data-pt-tip'].includes('139.5 tok/s'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(codexRing.props['data-pt-tip']), false);
  const codexSvgCircles = ui.findAll(codexRing, n => n.type === 'circle');
  assert.equal(codexSvgCircles.length, 2, 'Ring renders track + progress arc');
  assert.equal(codexSvgCircles[1].props.stroke, 'var(--primary)');
  assert.equal(codexSvgCircles[1].props.strokeLinecap, 'round');
  assert.equal(codexSvgCircles[1].props.transform, 'rotate(-90 9 9)');
  assert.equal(ui.collectText(ui.find(ovTree, 'agy-external-worker-row-model-sub_codex_1')).trim(), 'cpa/GPT-6.2-Astra');

  const warnRing = ui.find(ovTree, 'agy-external-worker-row-ctx-sub_warn_1');
  assert.equal(warnRing.props.style.color, 'var(--warning)');
  assert.equal(ui.collectText(warnRing).trim(), '65%', 'Trailing .0 stripped cleanly');

  const critRing = ui.find(ovTree, 'agy-external-worker-row-ctx-sub_crit_1');
  assert.equal(critRing.props.style.color, 'var(--error)');
  assert.equal(ui.collectText(critRing).trim(), '84.5%');

  assert.equal(ui.find(ovTree, 'agy-external-worker-row-ctx-sub_legacy_1'), null);
  assert.equal(ui.collectText(ui.find(ovTree, 'agy-external-worker-row-tok-sub_legacy_1')).trim(), '3.5K');

  // 2. Full-Screen SubagentWorkspaceView: Clean title-only header + Right sidebar Context Ring + Composer metadata/effort/perm/resume copy & Context/Speed popovers
  let wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  const codexHeader = ui.find(wsTree, 'agy-subws-header');
  assert.equal(ui.find(codexHeader, 'agy-subws-model'), null);
  assert.equal(ui.find(codexHeader, 'agy-subws-effort'), null);
  assert.equal(ui.find(codexHeader, 'agy-ext-subagent-copy-resume'), null);
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-effort')).trim(), 'xhigh');
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-ext-subagent-backend')).trim(), 'Codex');
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-ext-subagent-composer-model')).trim(), 'cpa/GPT-6.2-Astra');

  // Right sidebar uses identical Context Ring rows
  const sideRing = ui.find(wsTree, 'agy-subws-side-row-ctx-sub_codex_1');
  assert.ok(sideRing, 'Full-screen sidebar must render Context Ring');
  assert.equal(ui.collectText(sideRing).trim(), '23.3%');

  // Codex terminal resume copy icon button in composer copies exact command & flips aria-label/icon to 已复制 for 2s
  const copyResumeBtn = ui.find(wsTree, 'agy-ext-subagent-copy-resume');
  assert.ok(copyResumeBtn, 'Codex session must show Copy resume command button in bottom composer');
  assert.equal(copyResumeBtn.props['aria-label'], '复制终端接管命令');
  copyResumeBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(clipboardWrites, ['"codex" resume 01a2b3c4-5678-90ab-cdef']);
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-copy-resume').props['aria-label'], '已复制');
  assert.equal(timers.at(-1)?.ms, 2000);
  timers.at(-1).fn();
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-copy-resume').props['aria-label'], '复制终端接管命令');

  // Bottom composer Context Ring trigger & clickable Context popover
  const ctxTrigger = ui.find(wsTree, 'agy-ext-subagent-ctx-trigger');
  assert.ok(ctxTrigger);
  assert.equal(ctxTrigger.props.style.color, 'var(--primary)');
  assert.equal(ui.collectText(ctxTrigger).trim(), '23.3%');
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-ctx-popover'), null, 'Context popover starts closed');
  ctxTrigger.props.onClick();
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  const ctxPopover = ui.find(wsTree, 'agy-ext-subagent-ctx-popover');
  assert.ok(ctxPopover, 'Clicking context ring opens Context popover');
  const ctxPopText = ui.collectText(ctxPopover);
  assert.ok(ctxPopText.includes('上下文窗口'));
  assert.ok(ctxPopText.includes('已使用 23.3%'));
  assert.ok(ctxPopText.includes('剩余空间'));
  assert.ok(ctxPopText.includes('缓存复用上下文'));
  assert.ok(ctxPopText.includes('本步新增输入'));
  assert.ok(ctxPopText.includes('79.8%'));
  assert.ok(ctxPopText.includes('累计输入'));
  assert.ok(ctxPopText.includes('累计输出'));
  assert.ok(ctxPopText.includes('累计 Token'));
  assert.ok(ui.find(ctxPopover, 'agy-ext-subagent-cache-bar'));

  // Bottom composer Speed trigger & clickable Speed popover (closes context popover)
  const speedTrigger = ui.find(wsTree, 'agy-ext-subagent-speed-trigger');
  assert.ok(speedTrigger);
  assert.equal(speedTrigger.props.style.color, 'var(--success)');
  assert.equal(ui.collectText(speedTrigger).trim(), '139.5 tok/s');
  speedTrigger.props.onClick();
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-ctx-popover'), null, 'Opening speed popover closes context popover');
  const speedPopover = ui.find(wsTree, 'agy-ext-subagent-speed-popover');
  assert.ok(speedPopover);
  const speedPopText = ui.collectText(speedPopover);
  assert.ok(speedPopText.includes('生成速度'));
  assert.ok(speedPopText.includes('139.5 tok/s'));
  assert.ok(speedPopText.includes('总用时'));
  assert.ok(speedPopText.includes('42s'));
  assert.ok(speedPopText.includes('轮次 / 步数'));
  assert.ok(speedPopText.includes('1 / 1'));
  assert.ok(speedPopText.includes('缓存命中'));
  assert.ok(speedPopText.includes('累计 Token'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(wsTree)), false);

  // Switching to API session hides Copy resume command button & shows API backend tag
  ui.find(wsTree, 'agy-subws-side-row-sub_warn_1').props.onClick();
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_1' });
  assert.equal(ui.find(wsTree, 'agy-ext-subagent-copy-resume'), null, 'Non-Codex API session hides resume copy button');
  assert.equal(ui.find(wsTree, 'agy-subws-effort'), null);
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-ext-subagent-backend')).trim(), 'API');

  // 3. Settings -> ExternalSubagentsSection: Dynamic Codex Catalog, exact-case models, Refresh button & per-model dynamic Reasoning Effort
  runEffects.length = 0;
  let settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-settings-cat-beta').props.onClick();
  settingsTree = ui.renderSettings();
  let drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  assert.ok(drawer);
  flushEffects();
  await new Promise(r => setImmediate(r));
  settingsTree = ui.renderSettings();

  drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  assert.ok(drawer);
  assert.equal(ui.find(drawer, 'agy-setting-row-externalCodexEffort'), null, 'Standalone effort row removed and folded into 3-column picker');
  assert.ok(ui.find(drawer, 'agy-setting-row-externalPermission'), 'Workspace permission stays as its own separate Settings row');

  // Open T3-style 3-column Execution model & Thinking level picker
  ui.find(drawer, 'agy-setting-externalWorkerTarget').props.onClick();
  settingsTree = ui.renderSettings();
  drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  let picker = ui.find(drawer, 'agy-external-target-picker');
  assert.ok(picker);
  assert.equal(ui.find(picker, 'agy-setting-externalPermission'), null, 'Permission selector must NOT appear inside model picker');

  // Left provider rail: Auto + Codex + Custom Provider
  const rail = ui.find(picker, 'agy-ext-picker-rail');
  assert.ok(rail, 'Provider icon rail rendered');
  assert.ok(ui.find(rail, 'agy-ext-picker-rail-auto'));
  assert.ok(ui.find(rail, 'agy-ext-picker-rail-codex'));
  assert.ok(ui.find(rail, 'agy-ext-picker-rail-prov-relay'));

  // Right thinking pane shows calm empty hint when Auto ('') is selected
  assert.ok(ui.find(picker, 'agy-external-effort-pane'));
  assert.ok(ui.find(picker, 'agy-external-effort-empty'));

  // Auto rail shows both Codex and Custom providers sections (no version suffix or local prefix)
  const codexSec = ui.find(picker, 'agy-ext-picker-section-codex');
  assert.ok(codexSec, 'Codex section rendered when codex.available is true');
  assert.equal(ui.collectText(codexSec).trim(), 'Codex Desktop');
  assert.equal(ui.find(rail, 'agy-ext-picker-rail-codex').props['data-pt-tip'], 'Codex Desktop');
  assert.ok(ui.find(picker, 'agy-ext-picker-section-providers'), 'Custom providers section rendered');

  // Exact case-sensitive slug preserved + Codex default present
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::default'));
  const exactCaseOpt = ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::cpa/GPT-6.2-Astra');
  assert.ok(exactCaseOpt, 'Exact case-sensitive Codex slug must be preserved');
  assert.ok(ui.collectText(exactCaseOpt).includes('cpa/GPT-6.2-Astra'));
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::fast-No-Effort'));
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-prov-relay::gpt-6.2-astra'));

  // Clicking provider rail filters middle column to that provider only
  ui.find(rail, 'agy-ext-picker-rail-prov-relay').props.onClick();
  settingsTree = ui.renderSettings();
  picker = ui.find(settingsTree, 'agy-external-target-picker');
  assert.equal(ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::default'), null, 'Provider rail hides Codex entries');
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-prov-relay::gpt-6.2-astra'));
  ui.find(picker, 'agy-ext-picker-rail-codex').props.onClick();
  settingsTree = ui.renderSettings();
  picker = ui.find(settingsTree, 'agy-external-target-picker');
  assert.ok(ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::cpa/GPT-6.2-Astra'));
  assert.equal(ui.find(picker, 'agy-setting-externalWorkerTarget-option-prov-relay::gpt-6.2-astra'), null, 'Codex rail hides provider entries');

  // Clicking Refresh icon triggers listExternalWorkers({ forceCodexCatalog: true })
  const refreshBtn = ui.find(picker, 'agy-ext-catalog-refresh');
  assert.ok(refreshBtn);
  refreshBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual({ ...listCalls.at(-1) }, { forceCodexCatalog: true });

  // Pick codex::cpa/GPT-6.2-Astra -> keeps 3-column popover open & reveals ONLY its 4 declared levels in right Thinking Level pane!
  ui.find(picker, 'agy-setting-externalWorkerTarget-option-codex::cpa/GPT-6.2-Astra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'codex::cpa/GPT-6.2-Astra' });
  settingsTree = ui.renderSettings();
  drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  assert.equal(ui.find(drawer, 'agy-setting-row-externalCodexEffort'), null, 'No separate Codex effort row');
  picker = ui.find(drawer, 'agy-external-target-picker');
  assert.ok(picker, 'Picker stays open after selecting model so user can adjust Thinking Level');
  let effortPane = ui.find(picker, 'agy-external-effort-pane');
  assert.ok(ui.collectText(effortPane).includes('思考级别'));
  assert.ok(ui.collectText(ui.find(effortPane, 'agy-external-effort-model')).includes('cpa/GPT-6.2-Astra'));
  assert.ok(ui.find(effortPane, 'agy-setting-externalWorkerEffort-default'));
  assert.ok(ui.collectText(ui.find(effortPane, 'agy-setting-externalWorkerEffort-default')).includes('high'));
  for (const lvl of ['low', 'high', 'xhigh', 'ultra']) {
    assert.ok(ui.find(effortPane, `agy-setting-externalWorkerEffort-${lvl}`), `Declared Codex effort ${lvl} must appear`);
  }
  for (const absent of ['none', 'minimal', 'medium', 'max']) {
    assert.equal(ui.find(effortPane, `agy-setting-externalWorkerEffort-${absent}`), null, `Undeclared Codex effort ${absent} must NOT appear`);
  }

  // Pick xhigh effort -> updates both externalWorkerEffort & externalCodexEffort and shows subtle trigger badge
  ui.find(effortPane, 'agy-setting-externalWorkerEffort-xhigh').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerEffort: 'xhigh', externalCodexEffort: 'xhigh' });
  settingsTree = ui.renderSettings();
  const codexBadge = ui.find(settingsTree, 'agy-setting-externalWorkerTarget-effort-badge');
  assert.ok(codexBadge);
  assert.equal(ui.collectText(codexBadge).trim(), 'xhigh');

  // Switch to Codex model with empty supportedReasoningEfforts -> clears stale effort & shows unsupported hint in right pane
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::fast-No-Effort').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'codex::fast-No-Effort', externalWorkerEffort: '', externalCodexEffort: '' });
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-external-effort-unsupported'));
  assert.equal(ui.find(settingsTree, 'agy-setting-externalWorkerTarget-effort-badge'), null);

  // Switch back to cpa/GPT-6.2-Astra -> set ultra -> switch to Direct-API model -> clears incompatible ultra AND displays all 6 custom provider thinking levels!
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::cpa/GPT-6.2-Astra').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerEffort-ultra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerEffort: 'ultra', externalCodexEffort: 'ultra' });
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-ext-picker-rail-prov-relay').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-prov-relay::gpt-6.2-astra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'prov-relay::gpt-6.2-astra', externalWorkerEffort: '', externalCodexEffort: '' });
  settingsTree = ui.renderSettings();
  effortPane = ui.find(settingsTree, 'agy-external-effort-pane');
  for (const lvl of ['default', 'none', 'low', 'medium', 'high', 'xhigh']) {
    assert.ok(ui.find(effortPane, `agy-setting-externalWorkerEffort-${lvl}`), `Custom provider effort ${lvl} must appear`);
  }
  ui.find(effortPane, 'agy-setting-externalWorkerEffort-high').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerEffort: 'high' });
  settingsTree = ui.renderSettings();
  const customBadge = ui.find(settingsTree, 'agy-setting-externalWorkerTarget-effort-badge');
  assert.ok(customBadge, 'Outer trigger displays subtle thinking level badge for custom provider');
  assert.equal(ui.collectText(customBadge).trim(), 'High');

  // Switching from custom provider (high) to Codex model that supports high preserves high!
  ui.find(settingsTree, 'agy-ext-picker-rail-codex').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::cpa/GPT-6.2-Astra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'codex::cpa/GPT-6.2-Astra', externalWorkerEffort: 'high', externalCodexEffort: 'high' });

  // When codex.available is false, Codex section & rail hide cleanly after refresh
  codexCatalog = { available: false, version: '', source: '', path: '', defaultModel: '', defaultEffort: '', models: [] };
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-clear').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-ext-catalog-refresh').props.onClick();
  await new Promise(r => setImmediate(r));
  settingsTree = ui.renderSettings();
  assert.equal(ui.find(settingsTree, 'agy-ext-picker-section-codex'), null, 'Codex section hidden when codex.available is false');
  assert.equal(ui.find(settingsTree, 'agy-ext-picker-rail-codex'), null, 'Codex rail icon hidden when codex.available is false and target is not codex');
  assert.ok(ui.find(settingsTree, 'agy-ext-picker-section-providers'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(settingsTree)), false);
});

test('ExternalSubagentsSection shows Codex service tier selector beneath 3-column picker with config.toml precedence, clears on switching away from Codex, and surfaces serviceTier in overview & workspace composer', async () => {
  const changes = [];
  const codexCatalog = {
    available: true,
    version: '0.173.0',
    source: 'codex-cli',
    path: '/opt/homebrew/bin/codex',
    defaultModel: 'gpt-6.2-sol',
    defaultEffort: 'xhigh',
    defaultServiceTier: 'priority',
    models: [
      {
        model: 'gpt-6.2-sol',
        displayName: 'GPT-6.2-Sol',
        isDefault: true,
        defaultReasoningEffort: 'low',
        supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }],
        defaultServiceTier: 'flex',
        supportedServiceTiers: [
          { serviceTier: 'priority', name: 'Fast', description: '2x speed / increased usage' },
          { serviceTier: 'ultrafast', name: 'Ultrafast', description: 'Fastest available responses' }
        ]
      },
      {
        model: 'gpt-6.2-astra',
        displayName: 'GPT-6.2-Astra',
        isDefault: false,
        defaultReasoningEffort: 'low',
        supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }],
        defaultServiceTier: 'priority',
        supportedServiceTiers: [
          { serviceTier: 'priority', name: 'Fast', description: '2x speed / increased usage' }
        ]
      },
      {
        model: 'cpa/qwen-no-tiers',
        displayName: 'Qwen No Tiers',
        isDefault: false,
        defaultReasoningEffort: 'low',
        supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }],
        defaultServiceTier: '',
        supportedServiceTiers: []
      }
    ]
  };
  const providersStore = [
    { id: 'prov-relay', name: 'Relay', protocol: 'openai', baseUrl: 'https://relay.example/v1', models: ['gpt-6.2-astra'] }
  ];
  const recentWorkers = [
    {
      sessionId: 'sub_codex_tier_1',
      backend: 'codex',
      role: 'Codex Tier Worker',
      target: 'codex::gpt-6.2-sol',
      providerName: 'OpenAI Codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      serviceTier: 'priority',
      status: 'completed',
      usage: { inputTokens: 1000, cachedInputTokens: 200, outputTokens: 150, totalTokens: 1150 }
    },
    {
      sessionId: 'sub_codex_bad_tier',
      backend: 'codex',
      role: 'Codex Bad Tier',
      target: 'codex::gpt-6.2-sol',
      providerName: 'OpenAI Codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      serviceTier: 'fast\n',
      status: 'completed',
      usage: { inputTokens: 500, cachedInputTokens: 0, outputTokens: 100, totalTokens: 600 }
    }
  ];

  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      externalSubagents: true,
      externalWorkerTarget: '',
      externalWorkerEffort: '',
      externalCodexEffort: '',
      externalCodexServiceTier: '',
      externalPermission: 'read-only'
    },
    {
      onChange: patch => changes.push(patch),
      betaProviders: () => providersStore,
      externalWorkers: () => ({ codex: codexCatalog, providers: providersStore, active: [], recent: recentWorkers }),
      listExternalWorkers: async () => ({ ok: true, enabled: true, codex: codexCatalog, providers: providersStore, activeWorkers: [], recentWorkers })
    }
  );

  // Hidden when target is Auto (and never rendered as a separate settings row)
  let settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-settings-cat-beta').props.onClick();
  settingsTree = ui.renderSettings();
  let drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  assert.ok(drawer);
  assert.equal(ui.find(drawer, 'agy-setting-row-externalCodexServiceTier'), null, 'Speed tier must live inside 3-column model picker, not as a separate settings row');
  assert.equal(ui.find(drawer, 'agy-external-service-tier-pane'), null, 'Speed tier pane hidden when target is Auto');

  // Pick codex::gpt-6.2-sol in beta 3-column picker -> embeds 速度档位 inside right column with ONLY discovered tiers (no hardcoded flex/fast bloat)
  ui.find(drawer, 'agy-setting-externalWorkerTarget').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::gpt-6.2-sol').props.onClick();
  settingsTree = ui.renderSettings();
  drawer = ui.find(settingsTree, 'agy-setting-row-externalSubagentsOptions');
  const effortPane = ui.find(drawer, 'agy-external-effort-pane');
  assert.ok(effortPane, 'Beta 3-column thinking pane must remain intact');
  assert.ok(ui.find(effortPane, 'agy-setting-externalWorkerEffort-high'), 'Codex thinking level option must remain intact');
  assert.equal(ui.find(drawer, 'agy-setting-row-externalCodexServiceTier'), null, 'No separate speed tier row outside model picker');
  const tierPane = ui.find(effortPane, 'agy-external-service-tier-pane');
  assert.ok(tierPane, 'Speed tier section appears inside the right column for Codex models with tiers');
  assert.ok(ui.collectText(tierPane).includes('速度档位'));
  const defaultTierPill = ui.find(tierPane, 'agy-setting-externalCodexServiceTier-default');
  assert.ok(defaultTierPill);
  assert.equal(defaultTierPill.props['data-pt-tip'], '跟随配置 (Fast)');
  const fastPill = ui.find(tierPane, 'agy-setting-externalCodexServiceTier-priority');
  const ultrafastPill = ui.find(tierPane, 'agy-setting-externalCodexServiceTier-ultrafast');
  assert.ok(fastPill);
  assert.ok(ultrafastPill);
  assert.equal(fastPill.props['data-tier-kind'], 'fast');
  assert.equal(ultrafastPill.props['data-tier-kind'], 'ultrafast');
  assert.equal(ui.findAll(fastPill, n => n.type === 'path').length, 1, 'Fast tier renders single lightning bolt');
  assert.equal(ui.findAll(ultrafastPill, n => n.type === 'path').length, 2, 'Ultrafast tier renders double lightning bolt');
  assert.equal(ui.collectText(fastPill).trim(), 'Fast');
  assert.equal(fastPill.props['data-pt-tip'], '2x speed / increased usage');
  assert.equal(ui.collectText(ultrafastPill).trim(), 'Ultrafast');
  assert.equal(ui.find(tierPane, 'agy-setting-externalCodexServiceTier-fast'), null, 'No hardcoded/duplicate fast preset');
  assert.equal(ui.find(tierPane, 'agy-setting-externalCodexServiceTier-flex'), null, 'No hardcoded flex preset');

  // Pick ultrafast -> persists externalCodexServiceTier and shows Ultrafast double-bolt badge on trigger button
  ultrafastPill.props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalCodexServiceTier: 'ultrafast' });
  settingsTree = ui.renderSettings();
  const triggerTierBadge = ui.find(settingsTree, 'agy-setting-externalWorkerTarget-tier-badge');
  assert.equal(ui.collectText(triggerTierBadge).trim(), 'Ultrafast');
  assert.equal(triggerTierBadge.props['data-tier-kind'], 'ultrafast');
  assert.equal(ui.findAll(triggerTierBadge, n => n.type === 'path').length, 2);

  // Switch to codex::gpt-6.2-astra (supports only Fast, not Ultrafast) -> auto-clears stale ultrafast and shows only 默认 + Fast
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::gpt-6.2-astra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'codex::gpt-6.2-astra', externalCodexServiceTier: '' });
  settingsTree = ui.renderSettings();
  const astraTierPane = ui.find(settingsTree, 'agy-external-service-tier-pane');
  assert.ok(astraTierPane);
  assert.ok(ui.find(astraTierPane, 'agy-setting-externalCodexServiceTier-priority'));
  assert.equal(ui.find(astraTierPane, 'agy-setting-externalCodexServiceTier-ultrafast'), null);

  // Switch to Codex model with empty supportedServiceTiers -> hides speed tier section completely
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::cpa/qwen-no-tiers').props.onClick();
  settingsTree = ui.renderSettings();
  assert.equal(ui.find(settingsTree, 'agy-external-service-tier-pane'), null, 'Speed tier section hidden for models without serviceTiers');

  // Pick Fast on gpt-6.2-sol, then switch to Direct-API model -> clears stale externalCodexServiceTier and hides pane
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-codex::gpt-6.2-sol').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalCodexServiceTier-priority').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalCodexServiceTier: 'priority' });
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-ext-picker-rail-prov-relay').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-externalWorkerTarget-option-prov-relay::gpt-6.2-astra').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'prov-relay::gpt-6.2-astra', externalCodexServiceTier: '' });
  settingsTree = ui.renderSettings();
  assert.equal(ui.find(settingsTree, 'agy-external-service-tier-pane'), null, 'Speed tier section hidden for Direct-API models');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(settingsTree)), false);

  // Overview hover tooltip and workspace composer bar surface active serviceTier cleanly (and ignore invalid serviceTier)
  const ovTree = ui.renderOverviewExternalWorkers();
  const tierPill = ui.find(ovTree, 'agy-external-worker-row-model-sub_codex_tier_1');
  assert.ok(tierPill);
  assert.equal(tierPill.props['data-pt-tip'], 'Codex (high, priority) / gpt-6.2-sol');
  const badTierPill = ui.find(ovTree, 'agy-external-worker-row-model-sub_codex_bad_tier');
  assert.ok(badTierPill);
  assert.equal(badTierPill.props['data-pt-tip'], 'Codex (high) / gpt-6.2-sol');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(ovTree)), false);

  const wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_codex_tier_1' });
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-effort')).trim(), 'high');
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-service-tier')).trim(), 'priority');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(wsTree)), false);
});

test('Issue #228 follow-up: custom provider thinking levels match model capabilities and hide unsupported options', async () => {
  const changes = [];
  const providers = [
    {
      id: 'prov-cpa',
      name: 'CPA',
      protocol: 'openai',
      baseUrl: 'https://relay.example.com/v1',
      hasApiKey: true,
      models: [
        'ais/gemini-3.8-flash',
        'gemini-neon',
        'gemini-3.8-flash-high',
        'gpt-4o',
        'deepseek-v4-flash-vision',
        'custom-meta-model',
        'custom-no-think'
      ],
      modelMeta: {
        'custom-meta-model': { contextWindow: 128000, reasoningEfforts: ['low', 'high'], fetchedAt: 1 },
        'custom-no-think': { contextWindow: 128000, reasoningEfforts: [], fetchedAt: 1 }
      }
    }
  ];
  const ui = createPanelHarness(
    null,
    { enabled: true, externalSubagents: true, externalWorkerTarget: 'prov-cpa::ais/gemini-3.8-flash', externalWorkerEffort: 'xhigh', language: 'zh-CN' },
    {
      onChange: patch => changes.push(patch),
      betaProviders: () => providers,
      externalWorkers: () => ({ available: false, models: [] }),
      listExternalWorkers: async () => ({ ok: true, codex: { available: false, models: [] }, providers })
    }
  );
  ui.find(ui.renderSettings(), 'agy-settings-cat-beta').props.onClick();
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-setting-externalWorkerTarget').props.onClick();
  tree = ui.renderSettings();

  // ais/gemini-3.8-flash: supports default/none/low/medium/high, MUST NOT show xhigh (and stale xhigh badge must be hidden!)
  let pane = ui.find(tree, 'agy-external-effort-pane');
  for (const lvl of ['default', 'none', 'low', 'medium', 'high']) {
    assert.ok(ui.find(pane, `agy-setting-externalWorkerEffort-${lvl}`), `gemini-3.8-flash should expose ${lvl}`);
  }
  assert.equal(ui.find(pane, 'agy-setting-externalWorkerEffort-xhigh'), null, 'gemini-3.8-flash must NOT expose xhigh');
  assert.equal(ui.find(tree, 'agy-setting-externalWorkerTarget-effort-badge'), null, 'stale unsupported xhigh badge must NOT show');

  // Select high on gemini-3.8-flash
  ui.find(pane, 'agy-setting-externalWorkerEffort-high').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-externalWorkerTarget-effort-badge')).trim(), 'High');

  // Gemini 4 Neon keeps High selected and exposes XHigh.
  ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-cpa::gemini-neon').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'prov-cpa::gemini-neon' });
  tree = ui.renderSettings();
  pane = ui.find(tree, 'agy-external-effort-pane');
  for (const lvl of ['default', 'low', 'medium', 'high', 'xhigh']) {
    assert.ok(ui.find(pane, `agy-setting-externalWorkerEffort-${lvl}`), `gemini-neon should expose ${lvl}`);
  }
  assert.equal(ui.find(pane, 'agy-setting-externalWorkerEffort-none'), null);

  // Switch to fixed-effort alias gemini-3.8-flash-high -> clears effort and shows unsupported notice
  ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-cpa::gemini-3.8-flash-high').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { externalWorkerTarget: 'prov-cpa::gemini-3.8-flash-high', externalWorkerEffort: '', externalCodexEffort: '' });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-external-effort-unsupported'));
  assert.equal(ui.find(tree, 'agy-external-effort-list'), null);

  // Non-reasoning gpt-4o and vision-only model -> unsupported
  for (const model of ['gpt-4o', 'deepseek-v4-flash-vision', 'custom-no-think']) {
    ui.find(tree, `agy-setting-externalWorkerTarget-option-prov-cpa::${model}`).props.onClick();
    tree = ui.renderSettings();
    assert.ok(ui.find(tree, 'agy-external-effort-unsupported'), `${model} must show unsupported state`);
    assert.equal(ui.find(tree, 'agy-external-effort-list'), null, `${model} must NOT render effort listbox`);
  }

  // Explicit modelMeta.reasoningEfforts overrides heuristics
  ui.find(tree, 'agy-setting-externalWorkerTarget-option-prov-cpa::custom-meta-model').props.onClick();
  tree = ui.renderSettings();
  pane = ui.find(tree, 'agy-external-effort-pane');
  assert.ok(ui.find(pane, 'agy-setting-externalWorkerEffort-default'));
  assert.ok(ui.find(pane, 'agy-setting-externalWorkerEffort-low'));
  assert.ok(ui.find(pane, 'agy-setting-externalWorkerEffort-high'));
  assert.equal(ui.find(pane, 'agy-setting-externalWorkerEffort-medium'), null);
  assert.equal(ui.find(pane, 'agy-setting-externalWorkerEffort-xhigh'), null);
});

test('Issue #479: Subagent permission selection is immediate, scoped to the session, and bounded by settings', async () => {
  const sessionA = { sessionId: 'perm_a', backend: 'codex', permission: 'read-only', status: 'completed' };
  const sessionB = { sessionId: 'perm_b', backend: 'api', permission: 'workspace-exec', status: 'completed' };
  const changes = [];
  const sends = [];
  let failSend = true;
  const status = () => ({ ok: true, active: [], recent: [sessionA, sessionB] });
  const detail = id => [sessionA, sessionB].find(session => session.sessionId === id);
  const ui = createPanelHarness(null, { externalSubagents: true, externalPermission: 'workspace-write' }, {
    onChange: patch => changes.push(patch),
    externalWorkers: status,
    externalWorkerDetail: detail,
    getExternalWorkerStatus: async () => status(),
    getExternalWorkerDetail: async id => ({ ok: true, session: detail(id) }),
    sendExternalWorkerMessage: async (id, prompt, permission) => {
      sends.push({ id, prompt, permission });
      if (failSend) return { ok: false, error: 'Worker busy' };
      detail(id).permission = permission;
      return { ok: true, started: true };
    }
  });
  let selectedId = sessionA.sessionId;
  const render = () => ui.renderDockedSubagentPane({ initialSessionId: selectedId });
  const badge = tree => ui.collectText(ui.find(tree, 'agy-subws-perm')).trim();
  const openPicker = () => {
    ui.find(render(), 'agy-subws-perm').props.onClick();
    return render();
  };
  const option = (tree, permission) => ui.find(tree, 'agy-subws-perm-option-' + permission);

  assert.equal(badge(render()), '只读');
  let picker = openPicker();
  assert.equal(option(picker, 'read-only').props['aria-selected'], true);
  assert.equal(option(picker, 'workspace-exec').props.disabled, true);
  assert.equal(option(picker, 'full-access').props.disabled, true);
  option(picker, 'full-access').props.onClick();
  assert.equal(badge(render()), '只读');
  option(picker, 'workspace-write').props.onClick();
  assert.equal(badge(render()), '编辑代码');
  picker = openPicker();
  assert.equal(option(picker, 'workspace-write').props['aria-selected'], true);
  assert.equal(option(picker, 'read-only').props['aria-selected'], false);
  ui.find(picker, 'agy-subws-perm').props.onClick();

  selectedId = sessionB.sessionId;
  ui.setOptions({ externalPermission: 'full-access' });
  assert.equal(badge(render()), '编辑与命令');
  picker = openPicker();
  assert.equal(option(picker, 'full-access'), null);
  ui.find(picker, 'agy-subws-perm').props.onClick();
  selectedId = sessionA.sessionId;
  assert.equal(badge(render()), '编辑代码');

  ui.find(render(), 'agy-ext-subagent-input').props.onChange({ target: { value: 'Follow up' } });
  ui.find(render(), 'agy-ext-subagent-send').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(badge(render()), '编辑代码');
  assert.deepEqual(sends, [{ id: 'perm_a', prompt: 'Follow up', permission: 'workspace-write' }]);
  assert.equal(sessionA.permission, 'read-only');

  failSend = false;
  ui.setOptions({ externalPermission: 'read-only' });
  assert.equal(badge(render()), '只读');
  ui.find(render(), 'agy-ext-subagent-send').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sends.at(-1), { id: 'perm_a', prompt: 'Follow up', permission: 'read-only' });
  assert.equal(sessionA.permission, 'read-only');
  ui.setOptions({ externalPermission: 'full-access' });
  assert.equal(badge(render()), '只读');
  assert.deepEqual(changes, []);
});

test('Docked Subagent Pane, Native Markdown/ErrorBoundary fallback, Native k0 Collapsible, Native User Bubble, and Escape handling work cleanly', () => {
  const nativeMdCalls = [];
  const k0Calls = [];
  let closedCount = 0;
  const expandedIds = [];
  const dockedIds = [];
  const switchedIds = [];
  const widthUpdates = [];
  const keyListeners = new Map();
  let mockActiveElement = null;

  const mockWindow = {
    addEventListener: (ev, fn) => {
      if (!keyListeners.has(ev)) keyListeners.set(ev, new Set());
      keyListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => { keyListeners.get(ev)?.delete(fn); }
  };
  const mockDocument = {
    createElement: () => ({ dataset: {}, remove() {} }),
    head: { append() {} },
    querySelector: () => null,
    get activeElement() { return mockActiveElement; }
  };

  const sessionA = {
    sessionId: 'sub_dock_a',
    role: 'Native UI Auditor',
    backend: 'codex',
    model: 'cpa/gpt-6.2-astra',
    reasoningEffort: 'xhigh',
    permission: 'workspace-exec',
    status: 'completed',
    resumeCommand: '"codex" resume 1111-2222',
    durationMs: 18000,
    speedTps: 112.4,
    contextWindow: { usedTokens: 42000, maxTokens: 200000, usedPercent: 21, cachedTokens: 30000, newInputTokens: 12000, cacheHitPercent: 71.4 },
    usage: { inputTokens: 42000, outputTokens: 2800, totalTokens: 44800 },
    turns: [
      {
        id: 't1',
        prompt: 'Inspect native component reuse and CSS hygiene',
        steps: [
          {
            thinking: 'Checking k0 collapsible and c4 markdown bindings',
            toolCalls: [
              { name: 'edit_file', path: 'lib/native-panels.js', added: 12, removed: 4, durationMs: 420, ok: true, args: { path: 'lib/native-panels.js' }, output: 'Updated cleanly' }
            ],
            text: 'Verified **native** `c4` renderer and `k0` disclosures.'
          }
        ],
        touchedFiles: [{ path: 'lib/native-panels.js', added: 12, removed: 4 }]
      }
    ]
  };
  const sessionB = {
    sessionId: 'sub_dock_b',
    role: 'Locale Verifier',
    backend: 'provider',
    providerName: 'Relay',
    model: 'claude-sonnet-4.5',
    permission: 'read-only',
    status: 'completed',
    durationMs: 9000,
    turns: [{ id: 't2', prompt: 'Check all 12 locales', steps: [{ text: 'All **12** locales clean.' }] }]
  };

  const MockNativeMarkdown = props => {
    nativeMdCalls.push(props);
    return { type: 'native-c4-md', props: { ...props, 'data-testid': 'mock-native-c4' }, children: [props.markdown] };
  };
  const MockK0 = props => {
    k0Calls.push({ defaultExpanded: props.defaultExpanded, dataTestId: props.dataTestId, triggerIsFn: typeof props.trigger === 'function' });
    const trig = typeof props.trigger === 'function' ? props.trigger(false) : props.trigger;
    return { type: 'native-k0', props: { 'data-testid': props.dataTestId, defaultExpanded: props.defaultExpanded }, children: [trig, ...(props.children || [])] };
  };

  const effectCleanups = [];
  const runEffects = [];
  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', externalSubagents: true, externalPermission: 'workspace-exec' },
    {
      window: mockWindow,
      document: mockDocument,
      bindings: { markdown: MockNativeMarkdown, k0: MockK0 },
      k0: MockK0,
      useEffect: fn => { runEffects.push(fn); },
      externalWorkers: () => ({ active: [], recent: [sessionA, sessionB] }),
      externalWorkerDetail: id => (id === 'sub_dock_a' ? sessionA : id === 'sub_dock_b' ? sessionB : null),
      activeAuxSubagent: () => 'sub_dock_a',
      closeExternalSubagent: () => { closedCount++; },
      expandExternalSubagentFullscreen: id => expandedIds.push(id),
      dockExternalSubagent: id => dockedIds.push(id),
      selectAuxSubagent: id => switchedIds.push(id),
      getAuxPaneWidth: () => 520,
      setAuxPaneWidth: (w, o) => { widthUpdates.push({ w, o }); return w; }
    }
  );

  // 1. Docked pane renders compact header, switcher, sash, NO 248px right sidebar, native c4 markdown, native k0 collapsibles, native user bubble & Uy send button
  let dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a' });
  assert.ok(ui.find(dockedTree, 'agy-ext-aux-pane'));
  assert.ok(ui.find(dockedTree, 'agy-ext-aux-sash'));
  assert.ok(ui.find(dockedTree, 'agy-subagent-workspace'));
  for (const fn of runEffects.splice(0)) {
    const c = fn();
    if (typeof c === 'function') effectCleanups.push(c);
  }
  assert.ok(ui.find(dockedTree, 'agy-subws-sidebar'), 'Docked mode shows right-side subagent list matching native view');
  const toggleSideBtn = ui.find(dockedTree, 'agy-subws-toggle-sidebar');
  assert.ok(toggleSideBtn, 'Docked mode exposes right-sidebar toggle button');
  assert.equal(ui.findAll(toggleSideBtn, n => n.type === 'icon')[0].props.name, 'dock_to_right');
  toggleSideBtn.props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a' });
  assert.equal(ui.find(dockedTree, 'agy-subws-sidebar'), null, 'Clicking right-sidebar toggle collapses right subagent list');
  ui.find(dockedTree, 'agy-subws-toggle-sidebar').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a' });
  assert.ok(ui.find(dockedTree, 'agy-subws-sidebar'), 'Clicking right-sidebar toggle restores right subagent list');
  const dockedHeader = ui.find(dockedTree, 'agy-subws-header');
  assert.equal(ui.collectText(ui.find(dockedHeader, 'agy-ext-subagent-title')).trim(), 'Native UI Auditor');
  assert.equal(ui.find(dockedHeader, 'agy-ext-subagent-switcher'), null, 'Header removes dropdown switcher chevron');
  assert.equal(ui.find(dockedHeader, 'agy-subws-model'), null, 'Header removes model pill');
  assert.equal(ui.find(dockedHeader, 'agy-subws-effort'), null, 'Header removes effort pill');
  assert.equal(ui.find(dockedHeader, 'agy-subws-perm'), null, 'Header removes perm pill');
  assert.equal(ui.collectText(ui.find(dockedTree, 'agy-ext-subagent-composer-model')).trim(), 'cpa/gpt-6.2-astra');
  assert.equal(ui.collectText(ui.find(dockedTree, 'agy-subws-effort')).trim(), 'xhigh');
  assert.equal(ui.collectText(ui.find(dockedTree, 'agy-subws-perm')).trim(), '编辑与命令');

  // Compact permission popover inside composer updates permission cleanly
  ui.find(dockedTree, 'agy-subws-perm').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a' });
  assert.ok(ui.find(dockedTree, 'agy-subws-perm-popover'), 'Clicking composer permission badge opens compact permission popover');
  ui.find(dockedTree, 'agy-subws-perm-option-workspace-write').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a' });
  assert.equal(ui.find(dockedTree, 'agy-subws-perm-popover'), null);

  // Self-contained user bubble frame & inner classes (no conflicting native agy-user-bubble-frame / p-px / max-w-full)
  const bubbleFrame = ui.find(dockedTree, 'agy-subws-prompt-frame-0');
  assert.ok(bubbleFrame, 'Subagent prompt renders self-contained frame wrapper');
  assert.equal(bubbleFrame.props.className, 'pt-ext-user-bubble-frame');
  assert.equal(ui.find(dockedTree, 'agy-subws-prompt-0').props.className, 'pt-ext-user-bubble-inner');

  // Native c4 markdown was invoked with exact contract
  const nativeMdNode = ui.find(dockedTree, 'mock-native-c4');
  assert.ok(nativeMdNode, 'Native c4 markdown component must be rendered when bindings.markdown is present');
  assert.equal(nativeMdCalls.at(-1).animate, false);
  assert.equal(nativeMdCalls.at(-1).disableBrowserPreview, true);
  assert.equal(nativeMdCalls.at(-1).className, 'pt-ext-native-md');

  // Native k0 collapsible used for Thinking, Tool group, Tool call, and Changed files card
  const k0Ids = k0Calls.map(c => c.dataTestId);
  assert.ok(k0Ids.includes('agy-subws-thinking-toggle-0-0'), 'Thinking uses native k0');
  assert.ok(k0Ids.includes('agy-subws-tool-group-toggle-0-tg-0'), 'Tool group uses native k0 with b0c contract');
  assert.ok(k0Ids.includes('agy-subws-tool-toggle-0-0-0'), 'Tool call uses native k0');
  assert.ok(k0Ids.includes('agy-subws-files-toggle-0'), 'Changed files card uses native k0');
  assert.ok(k0Calls.every(c => c.defaultExpanded === false && c.triggerIsFn === true), 'k0 uses defaultExpanded: false and render-function trigger');

  // Native Uy send button
  assert.equal(ui.find(dockedTree, 'agy-ext-subagent-send').type, 'button');

  // Right sidebar switches sessions in 1 click
  ui.find(ui.find(dockedTree, 'agy-subws-sidebar'), 'agy-subws-side-row-sub_dock_b').props.onClick();
  assert.deepEqual(switchedIds, ['sub_dock_b']);

  // Expand full view (完整视图) & Close buttons (and close hidden when nativeTab === true)
  const toggleBtn = ui.find(dockedTree, 'agy-ext-subagent-toggle-fullscreen');
  assert.equal(ui.findAll(toggleBtn, n => n.type === 'icon')[0].props.name, 'open_in_full');
  assert.ok(ui.collectText(toggleBtn).includes('完整视图'));
  toggleBtn.props.onClick();
  assert.deepEqual(expandedIds, ['sub_dock_b']);

  const closeBtn = ui.find(dockedTree, 'agy-ext-subagent-close');
  assert.equal(ui.findAll(closeBtn, n => n.type === 'icon')[0].props.name, 'close');
  closeBtn.props.onClick();
  assert.equal(closedCount, 1);
  const nativeTabTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_dock_a', nativeTab: true });
  assert.equal(ui.find(nativeTabTree, 'agy-ext-subagent-close'), null, 'Close button hidden when nativeTab === true');

  // Sash keyboard resize & double-click reset
  const sash = ui.find(dockedTree, 'agy-ext-aux-sash');
  sash.props.onKeyDown({ key: 'ArrowLeft', preventDefault() {} });
  sash.props.onDoubleClick();
  assert.equal(widthUpdates[0].w, 544);
  assert.equal(widthUpdates[1].w, 0);

  // Escape closes docked pane only when focus is NOT in non-empty input
  const escHandlers = [...(keyListeners.get('keydown') || [])];
  assert.ok(escHandlers.length >= 1);
  mockActiveElement = { tagName: 'TEXTAREA', value: 'draft in progress', closest: () => null };
  for (const fn of escHandlers) fn({ key: 'Escape', defaultPrevented: false, preventDefault() {} });
  assert.equal(closedCount, 1, 'Escape must NOT close when focus is in non-empty textarea');
  mockActiveElement = { tagName: 'TEXTAREA', value: '', closest: () => null };
  for (const fn of escHandlers) fn({ key: 'Escape', defaultPrevented: false, preventDefault() {} });
  assert.equal(closedCount, 2, 'Escape closes docked pane when input is empty and no popover is open');
  for (const c of effectCleanups) c();

  // 2. Fullscreen mode renders close_fullscreen dock button + 248px sidebar
  const fsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_dock_a', mode: 'fullscreen' });
  const dockBackBtn = ui.find(fsTree, 'agy-ext-subagent-toggle-fullscreen');
  assert.equal(ui.findAll(dockBackBtn, n => n.type === 'icon')[0].props.name, 'close_fullscreen');
  dockBackBtn.props.onClick();
  assert.deepEqual(dockedIds, ['sub_dock_a']);
  assert.ok(ui.find(fsTree, 'agy-subws-sidebar'));

  // 3. NativeMarkdownBoundary catches a throwing native markdown component and silently falls back to safe React Markdown renderer
  const ThrowingNativeMd = () => { throw new Error('Simulated native c4 crash'); };
  const errUi = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', externalSubagents: true },
    {
      bindings: { markdown: ThrowingNativeMd },
      externalWorkers: () => ({ active: [], recent: [sessionA] }),
      externalWorkerDetail: () => sessionA
    }
  );
  const fallbackTree = errUi.renderSubagentWorkspace({ initialSessionId: 'sub_dock_a' });
  const fallbackMd = errUi.find(fallbackTree, 'agy-subws-step-text-0-0');
  assert.ok(fallbackMd, 'Fallback markdown container renders cleanly after native c4 throws');
  assert.ok(errUi.findAll(fallbackMd, n => n.type === 'strong').length >= 1, 'Safe React fallback renders bold');
  assert.ok(errUi.findAll(fallbackMd, n => n.type === 'code').length >= 1, 'Safe React fallback renders inline code');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(errUi.collectText(fallbackTree)), false);
});

test('Overview renders ProjectUsage with donut chart (distributionProjects), usage-sorted heatmap list, and zero middle dots (PR #167)', () => {
  const ui = createPanelHarness(null, { overviewRange: 'today', language: 'zh-CN' });
  const now = Date.now();
  const dash = {
    requests: [
      { id: 'r1', conversationId: 'c1', projectName: 'alpha', projectPath: '/work/alpha', timestampMs: now - 60000, model: 'Gemini 4 Neon (High)', inputTokens: 100, cacheReadTokens: 0, outputTokens: 50, costUsd: 0.05, status: 'success' },
      { id: 'r2', conversationId: 'c2', projectName: 'gamma', projectPath: '/work/gamma', timestampMs: now - 30000, model: 'Gemini 4 Neon (High)', inputTokens: 8000, cacheReadTokens: 2000, outputTokens: 500, costUsd: 0.5, status: 'success' },
      { id: 'r3', conversationId: 'c3', projectName: 'beta', projectPath: '/work/beta', timestampMs: now - 10000, model: 'Gemini 4 Neon (High)', inputTokens: 2000, cacheReadTokens: 0, outputTokens: 100, costUsd: 0.1, status: 'success' },
      { id: 'r4', conversationId: 'c4', projectName: '', projectPath: '', timestampMs: now - 5000, model: 'Gemini 4 Neon (High)', inputTokens: 50, cacheReadTokens: 0, outputTokens: 10, costUsd: 0.01, status: 'success' }
    ]
  };
  let tree = ui.renderOverview(dash);
  const donut = ui.find(tree, 'agy-project-donut');
  assert.ok(donut);
  const segs = ui.findAll(donut, n => n.type === 'circle' && n.props?.['data-project']);
  assert.equal(segs.length, 4);
  assert.equal(segs[0].props.strokeWidth, 12, 'Project donut matches PR #162 thin ring style');
  assert.ok(ui.find(tree, 'agy-project-heatmap-list'));
  assert.equal(ui.find(tree, 'agy-project-row-0').props['data-project-id'], '/work/gamma');
  assert.equal(ui.find(tree, 'agy-project-row-1').props['data-project-id'], '/work/beta');
  assert.equal(ui.find(tree, 'agy-project-row-2').props['data-project-id'], '/work/alpha');
  assert.equal(ui.find(tree, 'agy-project-row-3').props['data-project-id'], '__unassigned__');

  // Verify row tooltips contain zero middle dots
  const tips = ui.findAll(tree, n => typeof n.props?.['data-pt-tip'] === 'string').map(n => n.props['data-pt-tip']);
  assert.ok(tips.some(tip => tip.includes('会话:') && tip.includes('/')), 'Project row tooltip uses clean / separator');
  for (const tip of tips) {
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(tip), false, `Forbidden middle dot in tooltip: ${tip}`);
  }
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);

  // Clicking a project row highlights it on the donut chart and shows clear chip
  ui.find(tree, 'agy-project-row-1').props.onClick();
  tree = ui.renderOverview(dash);
  assert.equal(ui.find(tree, 'agy-project-row-1').props['data-selected'], 'true');
  assert.ok(ui.find(tree, 'agy-project-donut-chip'));
  assert.ok(ui.collectText(ui.find(tree, 'agy-project-donut-chip')).includes('beta'));
});

test('Issues #173 & #174 + PR #162: >3 account popover flex-shrink:0, opt-in beam animations ignore reduced-motion, EventTable filter reset, ProgressOrb blur pause, and 680px subagent layout CSS', () => {
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');

  // Issue #173: .pt-acct-pop-item has flex-shrink:0 so >3 accounts never squash inside scrollable list
  assert.match(panelsSrc, /\.pt-acct-pop-item\{[^}]*flex-shrink:0/);
  const fiveAccounts = Array.from({ length: 5 }, (_, i) => ({
    id: `acct-${i + 1}`,
    email: `user${i + 1}@example.com`,
    name: `Account ${i + 1}`,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    hasCredential: true,
    groups: []
  }));
  const swUi = createPanelHarness(
    { activeId: 'acct-1', accounts: fiveAccounts, vaultSupported: true },
    { enabled: true, multiAccount: true, accountSwitcher: true }
  );
  let swTree = swUi.renderSwitcher();
  swUi.find(swTree, 'agy-account-switcher-trigger').props.onClick();
  swTree = swUi.renderSwitcher();
  for (let i = 1; i <= 5; i++) {
    assert.ok(swUi.find(swTree, `agy-account-row-acct-${i}`), `Account row ${i} rendered`);
  }

  // Issue #174: opt-in beam preview animations run unconditionally (not gated by prefers-reduced-motion)
  assert.match(panelsSrc, /\.pt-beam-sample-slide\{[^}]*animation:pt-beam-stage-sweep/);
  assert.doesNotMatch(panelsSrc, /@media\(prefers-reduced-motion:no-preference\)\{\.pt-beam-sample-slide/);
  assert.doesNotMatch(panelsSrc, /@media\(prefers-reduced-motion:reduce\)\{\s*\.pt-beam-sample/);
  // Non-beam reduced-motion guards remain intact
  assert.match(panelsSrc, /@media\(prefers-reduced-motion:reduce\)\{\.pt-skel,\.pt-skel-ring\{animation:none!important\}\}/);
  assert.match(panelsSrc, /\.pt-popover-card\[data-popover-popup\]/);

  // SubagentWorkspaceView tighter 680px centered layout & named container agy-subws
  assert.match(panelsSrc, /\.pt-subws-page\{[^}]*container:agy-subws\/inline-size/);
  assert.match(panelsSrc, /\.pt-subws-col,\.pt-subws-feed-inner\{max-width:680px;/);
  assert.match(panelsSrc, /\.pt-subws-composer-wrap,\.pt-subws-composer-inner\{max-width:680px;/);
  assert.match(panelsSrc, /@container agy-subws \(max-width:720px\)\{\.pt-subws-side\{display:none\}\}/);

  // PR #162: container breakpoints, sticky filter bar top:0, and EventTable clear-filter reset
  assert.match(panelsSrc, /@container agy-page \(max-width:720px\)/);
  assert.match(panelsSrc, /@container agy-page \(max-width:560px\)/);
  assert.match(panelsSrc, /\.pt-page \.pt-filter-bar\{position:sticky;top:0;z-index:19;/);

  // Restore v2.18.0 capsule pill tab styling (zero --primary blue active tab fill) & 6-tab nav bar
  assert.match(panelsSrc, /\.pt-tabs\{[^}]*border-radius:9999px;[^}]*--pt-tab-active-bg:var\(--secondary\);--pt-tab-active-shadow:none;--pt-tab-radius:9999px/);
  assert.match(panelsSrc, /\.pt-tab\{[^}]*border-radius:9999px;/);
  assert.match(panelsSrc, /\.pt-qp-tabs\{[^}]*border-radius:9999px;[^}]*--pt-tab-active-bg:var\(--card\);--pt-tab-active-shadow:0 1px 2px rgba\(0,0,0,\.14\);--pt-tab-radius:9999px/);
  assert.match(panelsSrc, /\.pt-qp-tab\{[^}]*border-radius:9999px;/);
  assert.doesNotMatch(panelsSrc, /--pt-tab-active-(?:bg|shadow):[^;}]*var\(--primary\)/, 'Tab active pill must NOT use light-blue --primary tint or outline');
  assert.doesNotMatch(panelsSrc, /\.pt-tab\[aria-current=page\][^{]*\{[^}]*var\(--primary\)/);
  assert.doesNotMatch(panelsSrc, /\.pt-qp-tab\[aria-current=page\][^{]*\{[^}]*var\(--primary\)/);

  // 6 standard top nav tabs & QuickPopover tabs even with externalSubagents + multiAccount enabled; agy-pill restored on Tabs & Settings categories
  const tabUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', multiAccount: true, externalSubagents: true, titlebarQuickPanel: true });
  const tabPageTree = tabUi.renderPage();
  const topNav = tabUi.find(tabPageTree, 'agy-page-tabs');
  assert.equal(topNav.props.className, 'agy-pill pt-tabs');
  assert.deepEqual(
    topNav.children.map(btn => btn.props?.['data-testid']),
    ['agy-tab-overview', 'agy-tab-requests', 'agy-tab-errors', 'agy-tab-quota', 'agy-tab-pricing', 'agy-tab-settings']
  );
  assert.deepEqual(
    topNav.children.map(btn => tabUi.collectText(btn).trim()),
    ['概览', '请求事件', '错误事件', '账号与额度', '价格', '设置']
  );
  assert.equal(tabUi.find(tabPageTree, 'agy-tab-subagents'), null);
  for (const btn of topNav.children) {
    assert.equal(btn.props.className, 'agy-pill pt-tab');
  }
  const settingsTabTree = tabUi.renderSettings();
  const catNav = tabUi.find(settingsTabTree, 'agy-settings-categories');
  assert.equal(catNav.props.className, 'agy-pill pt-tabs pt-settings-tabs');
  for (const btn of catNav.children) {
    assert.equal(btn.props.className, 'agy-pill pt-tab');
  }
  let qpTree = tabUi.renderQuickPopover();
  tabUi.find(qpTree, 'agy-titlebar-quick-trigger').props.onClick();
  qpTree = tabUi.renderQuickPopover();
  const qpNav = tabUi.find(qpTree, 'agy-quick-tabs');
  assert.deepEqual(
    qpNav.children.map(btn => btn.props?.['data-testid']),
    ['agy-quick-tab-overview', 'agy-quick-tab-requests', 'agy-quick-tab-errors', 'agy-quick-tab-quota', 'agy-quick-tab-pricing', 'agy-quick-tab-settings']
  );
  assert.equal(tabUi.find(qpTree, 'agy-quick-tab-subagents'), null);

  // Legacy openManagementTab('subagents') gracefully opens SubagentWorkspaceView when enabled, or falls back to overview when disabled
  let legacyReq = 'subagents';
  const legacyEnabledUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    consumeRequestedTab: () => { const v = legacyReq; legacyReq = ''; return v; }
  });
  let legacyTree = legacyEnabledUi.renderPage();
  assert.ok(legacyEnabledUi.find(legacyTree, 'agy-subagent-workspace'), 'Legacy subagents tab request enters SubagentWorkspaceView when enabled');
  legacyEnabledUi.find(legacyTree, 'agy-ext-subagent-toggle-fullscreen').props.onClick();
  legacyTree = legacyEnabledUi.renderPage();
  assert.ok(legacyEnabledUi.find(legacyTree, 'agy-management-page'), 'Exiting SubagentWorkspaceView returns cleanly to 6-tab Page');
  assert.equal(legacyEnabledUi.find(legacyTree, 'agy-tab-overview').props['aria-current'], 'page');

  let legacyReqOff = 'subagents';
  const legacyDisabledUi = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: false }, {
    consumeRequestedTab: () => { const v = legacyReqOff; legacyReqOff = ''; return v; }
  });
  const legacyDisabledTree = legacyDisabledUi.renderPage();
  assert.ok(legacyDisabledUi.find(legacyDisabledTree, 'agy-management-page'), 'Legacy subagents tab request falls back to dashboard when disabled');
  assert.equal(legacyDisabledUi.find(legacyDisabledTree, 'agy-tab-overview').props['aria-current'], 'page');
  assert.equal(legacyDisabledUi.find(legacyDisabledTree, 'agy-tab-subagents'), null);
  const now = Date.now();
  const devDash = {
    devices: [
      { deviceId: 'dev-1', deviceName: 'Desktop', isLocal: true },
      { deviceId: 'dev-2', deviceName: 'Laptop', isLocal: false }
    ],
    requests: [
      { id: 'r1', deviceId: 'dev-1', deviceName: 'Desktop', model: 'Gemini 4 Neon (High)', status: 'success', timestampMs: now - 1000, inputTokens: 100, cacheReadTokens: 0, outputTokens: 20, costUsd: 0.01 },
      { id: 'r2', deviceId: 'dev-2', deviceName: 'Laptop', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: now - 2000, inputTokens: 200, cacheReadTokens: 0, outputTokens: 40, costUsd: 0.02 }
    ]
  };
  const evUi = createPanelHarness(null, { enabled: true, language: 'zh-CN' });
  let evTree = evUi.renderEventTable(devDash, false);
  evUi.find(evTree, 'agy-device-filter-dev-1').props.onClick();
  evTree = evUi.renderEventTable(devDash, false);
  evUi.find(evTree, 'agy-model-filter-Gemini 4 Carbon (High)').props.onClick();
  evTree = evUi.renderEventTable(devDash, false);
  assert.ok(evUi.find(evTree, 'agy-events-empty'), 'Filtered-out EventTable shows empty state');
  evUi.find(evTree, 'agy-events-clear-filter').props.onClick();
  evTree = evUi.renderEventTable(devDash, false);
  assert.equal(evUi.find(evTree, 'agy-events-empty'), null, 'Clear filter restores rows and resets device filter');
  assert.equal(evUi.find(evTree, 'agy-device-filter-all').props.selected, true);

  // PR #162 & Issue #215: ProgressOrb animates under OS prefers-reduced-motion while still pausing RAF on window blur/hidden and waking on focus
  assert.match(panelsSrc, /const inForeground=\(\)=>!document\.hidden&&document\.hasFocus\?\.\(\)!==false;/);
  assert.match(panelsSrc, /globalThis\.window\?\.addEventListener\?\.\('blur',wake\)/);
  const orbSrcMatch = panelsSrc.match(/function ProgressOrb\([\s\S]*?\n    \}\r?\n    const DOT_PROGRESS_COUNT=/);
  assert.ok(orbSrcMatch, 'ProgressOrb source block found');
  assert.doesNotMatch(orbSrcMatch[0], /matchMedia\??\.\(['"`][^'"`]*prefers-reduced-motion/, 'ProgressOrb must not freeze under OS prefers-reduced-motion (Issue #215)');

  // Strict hygiene: zero middle dots, zero raw numeric CSS font-weight, zero personal paths
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(panelsSrc), false, 'lib/native-panels.js must have ZERO forbidden middle dots');
  assert.equal(/font-weight\s*:\s*(?:100|200|300|400|500|600|700|800|900)(?=[;}!])/.test(panelsSrc), false, 'lib/native-panels.js must have ZERO raw numeric CSS font-weight');
  assert.equal(/C:\\Users\\[A-Za-z0-9._-]+\\|\/Users\/[A-Za-z0-9._-]+\//.test(panelsSrc), false, 'lib/native-panels.js must not hardcode personal local paths');
});

test('PR #166 autoAllow, PR #172 sidebarRunningGroupKeepUnread, PR #175 betaSidebarTitleTranslate, and Issue #168 Windows Direct Launcher Settings UI', async () => {
  const changes = [];
  let winExists = false;
  let createCalls = 0, removeCalls = 0, revealCalls = 0;
  const clipboardWrites = [];
  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      sidebarRunningGroup: false,
      sidebarRunningGroupKeepUnread: false,
      autoAllow: false,
      autoAllowScope: 'once',
      autoAllowTurboOnly: true,
      betaSidebarTitleTranslate: false,
      betaThinkingEngine: 'free'
    },
    {
      platform: 'win32',
      onChange: patch => changes.push(patch),
      onClipboardWrite: txt => clipboardWrites.push(txt),
      windowsDirectLauncher: () => ({
        supported: true,
        exists: winExists,
        cliCommand: 'node "%USERPROFILE%\\.gemini\\config\\plugins\\agy-powertools\\scripts\\launch-windows.mjs"'
      }),
      createWindowsDirectLauncher: async () => { createCalls++; winExists = true; return { ok: true, exists: true }; },
      removeWindowsDirectLauncher: async () => { removeCalls++; winExists = false; return { ok: true, exists: false }; },
      revealWindowsDirectLauncher: async () => { revealCalls++; return { ok: true }; }
    }
  );

  // 1. PR #172: sidebarRunningGroupKeepUnread subordinate toggle under Motion & Sidebar
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-beams').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-sidebarRunningGroup'));
  assert.equal(ui.find(tree, 'agy-setting-row-sidebarRunningGroupKeepUnread'), null, 'Subordinate toggle hidden when sidebarRunningGroup is OFF');
  ui.find(tree, 'agy-setting-sidebarRunningGroup').props.onCheckedChange(true);
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-sidebarRunningGroupKeepUnread'), 'Keep unread toggle appears when sidebarRunningGroup is ON');
  ui.find(tree, 'agy-setting-sidebarRunningGroupKeepUnread').props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { sidebarRunningGroupKeepUnread: true });

  // 2. PR #166: autoAllow toggle + subordinate scope & Turbo-only controls under Stats & Chat
  ui.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-autoAllow'));
  assert.equal(ui.find(tree, 'agy-setting-row-autoAllowScope'), null, 'autoAllow drawer hidden when OFF');
  ui.find(tree, 'agy-setting-autoAllow').props.onCheckedChange(true);
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-autoAllowScope'));
  assert.ok(ui.find(tree, 'agy-auto-allow-scope-select-once'));
  assert.ok(ui.find(tree, 'agy-auto-allow-scope-select-session'));
  ui.find(tree, 'agy-auto-allow-scope-select-session').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { autoAllowScope: 'session' });
  ui.find(tree, 'agy-setting-autoAllowTurboOnly').props.onCheckedChange(false);
  assert.deepEqual({ ...changes.at(-1) }, { autoAllowTurboOnly: false });

  // 3. PR #175 + Issue #807: betaSidebarTitleTranslate shows prompt editor drawer only under AI engine
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-betaSidebarTitleTranslate'));
  assert.equal(ui.find(tree, 'agy-setting-row-betaSidebarTitleOptions'), null, 'Title translation options hidden when OFF');
  ui.find(tree, 'agy-setting-betaSidebarTitleTranslate').props.onCheckedChange(true);
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-row-betaSidebarTitleOptions'), null, 'No empty title drawer under non-AI engine');
  ui.find(tree, 'agy-beta-engine-select-ai').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaThinkingEngine: 'ai' });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-betaSidebarTitleOptions'));

  // 4. Issue #168: Windows Direct Launcher inside Network Proxy section when platform === 'win32'
  ui.find(tree, 'agy-settings-cat-accounts').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-windowsDirectLauncher'));
  assert.ok(ui.find(tree, 'agy-win-launcher-create'));
  assert.equal(ui.find(tree, 'agy-win-launcher-reveal'), null);
  assert.equal(ui.find(tree, 'agy-win-launcher-remove'), null);
  ui.find(tree, 'agy-win-launcher-create').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.equal(createCalls, 1);
  assert.ok(ui.find(tree, 'agy-win-launcher-reveal'));
  assert.ok(ui.find(tree, 'agy-win-launcher-remove'));
  assert.ok(ui.collectText(ui.find(tree, 'agy-win-launcher-feedback')).includes('Antigravity (Powertools).lnk'));
  ui.find(tree, 'agy-win-launcher-reveal').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(revealCalls, 1);
  ui.find(tree, 'agy-win-launcher-copy-cli').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.equal(clipboardWrites.length, 1);
  assert.ok(clipboardWrites[0].includes('launch-windows.mjs'));
  ui.find(tree, 'agy-win-launcher-remove').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderSettings();
  assert.equal(removeCalls, 1);
  assert.ok(ui.find(tree, 'agy-win-launcher-create'));

  // Cross-category search discovers all 4 features cleanly
  for (const [q, expectedId] of [
    ['auto-allow', 'agy-setting-row-autoAllow'],
    ['unread', 'agy-setting-row-sidebarRunningGroup'],
    ['conversation titles', 'agy-setting-row-betaSidebarTitleTranslate'],
    ['shortcut', 'agy-setting-row-windowsDirectLauncher']
  ]) {
    ui.find(tree, 'agy-settings-search').props.onChange({ target: { value: q } });
    tree = ui.renderSettings();
    assert.ok(ui.find(tree, expectedId), `Search "${q}" must find ${expectedId}`);
  }
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);

  // Windows Direct Launcher is hidden on non-Windows platforms and in SSH remote windows
  const macUi = createPanelHarness(null, { enabled: true }, { platform: 'darwin' });
  let macTree = macUi.renderSettings();
  macUi.find(macTree, 'agy-settings-cat-accounts').props.onClick();
  macTree = macUi.renderSettings();
  assert.equal(macUi.find(macTree, 'agy-setting-row-windowsDirectLauncher'), null);

  const sshWinUi = createPanelHarness(null, { enabled: true }, { platform: 'win32', isRemoteSsh: true });
  let sshWinTree = sshWinUi.renderSettings();
  sshWinUi.find(sshWinTree, 'agy-settings-cat-accounts').props.onClick();
  sshWinTree = sshWinUi.renderSettings();
  assert.equal(sshWinUi.find(sshWinTree, 'agy-setting-row-windowsDirectLauncher'), null);
});

test('Windows switch distinguishes worker readiness, reload drift, temporary vault errors and desktop confirmation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-acct-verified-switch-'));
  const statePath = join(dir, 'accounts.json');
  const ackPath = join(dir, 'relaunch-ack.json');
  let clock = 1_796_000_000_000;
  const a = { id: 'acct-a', email: 'alpha@example.test', exists: true, hash: 'aaaaaaaaaaaa', refreshHash: '111111111111' };
  const b = { id: 'acct-b', email: 'beta@example.test', exists: true, hash: 'bbbbbbbbbbbb', refreshHash: '222222222222' };
  const slots = new Map([[a.id, a], [b.id, b]]);
  let active = a;
  let unavailable = false;
  const backups = [];
  let launch;
  let failLaunch = false;
  const vault = {
    supported: true,
    backend: 'win32-credman',
    inspectSaved: id => unavailable ? { exists: false, unavailable: true } : slots.get(id),
    inspectActive: () => active,
    saveActiveTo(id) { backups.push(id); slots.set(id, { ...active }); return { ok: true, ...active }; },
    restoreToActive() { assert.fail('host must not do a live restore'); }
  };
  try {
    writeFileSync(statePath, JSON.stringify({ activeId: a.id, accounts: [a, b].map(v => ({
      id: v.id, email: v.email, credHash: v.hash, refreshHash: v.refreshHash, hasCredential: true
    })) }));
    const store = createAccountsStore(dir, {
      platform: 'win32', userDataDir: dir, now: () => clock, vault, env: { ANTIGRAVITY_LS_ADDRESS: 'old-session' },
      relaunch: async opts => {
        launch = opts;
        return failLaunch ? { scheduled: false, reason: 'relaunch-blocked' } : { scheduled: true };
      }
    });
    unavailable = true;
    assert.throws(() => store.switchAccount(b.id), /暂时无法读取/);
    assert.equal(store.list().accounts.find(v => v.id === b.id).hasCredential, true);
    unavailable = false;
    failLaunch = true;
    await assert.rejects(() => store.switchAccount(b.id, { auto: true }), /relaunch-blocked/);
    assert.equal(store.list().switchPending, undefined);
    assert.equal(store.list().lastAutoSwitchAtMs, 0);
    failLaunch = false;
    const scheduled = await store.switchAccount(b.id, { auto: true });
    assert.equal(scheduled.activeId, a.id);
    assert.equal(scheduled.switchPending, true);
    const pendingId = launch.credentialSwitch.switchId;
    assert.equal(launch.credentialSwitch.expectedHash, b.hash);
    active = b;
    writeFileSync(ackPath, JSON.stringify({ state: 'ready', switchId: pendingId, at: clock }));
    let backupsBefore = backups.length;
    assert.equal(store.syncActive({ email: b.email, lsAddress: 'different' }).pendingSwitchIgnored, true);
    assert.equal(backups.length, backupsBefore);
    assert.equal(store.list().activeId, a.id);

    writeFileSync(ackPath, JSON.stringify({ state: 'restored', appliedSwitchId: pendingId, at: clock }));
    assert.equal(store.syncActive({ email: b.email, lsAddress: 'different' }).pendingSwitchIgnored, true);
    writeFileSync(ackPath, JSON.stringify({ state: 'launched', ok: true, appliedSwitchId: pendingId, at: clock }));
    assert.equal(store.syncActive({ email: a.email, lsAddress: 'different' }).pendingSwitchIgnored, true);
    active = a; // An external writer overwrote the restored credential.
    clock += 21_000;
    const cached = store.syncActive({ email: a.email, lsAddress: 'different' });
    assert.equal(cached.switchMismatch.reason, 'desktop-account-mismatch');
    assert.equal(cached.activeId, a.id);
    assert.equal(cached.accounts.find(v => v.id === b.id).hasCredential, true);
    assert.equal(cached.switchPending, undefined);
    assert.equal(cached.manualSwitchConfirmed, undefined);
    assert.equal(backups.length, backupsBefore);
    assert.throws(() => store.switchAccount(b.id, { auto: true }), /冷却中/);

    await store.switchAccount(b.id);
    active = { ...b, hash: 'bbbbbbbbbbb1' }; // Legitimate access-token rotation preserves the account owner.
    writeFileSync(ackPath, JSON.stringify({ state: 'launched', ok: true, appliedSwitchId: launch.credentialSwitch.switchId, at: clock }));
    const confirmed = store.syncActive({ email: b.email.toUpperCase(), lsAddress: 'old-session' });
    assert.equal(confirmed.activeId, b.id);
    assert.equal(confirmed.canRecordQuota, true);
    assert.equal(confirmed.switchPending, undefined);
    assert.equal(confirmed.manualSwitchConfirmed, true);
    assert.equal(store.syncActive({ email: b.email }).manualSwitchConfirmed, undefined);
    assert.equal(backups.at(-1), b.id);

    await store.switchAccount(a.id);
    writeFileSync(ackPath, JSON.stringify({ state: 'launched', ok: false, failedSwitchId: launch.credentialSwitch.switchId, reason: 'credential-readback-mismatch', at: clock }));
    const failed = store.syncActive({ email: '' });
    assert.equal(failed.switchMismatch.reason, 'credential-readback-mismatch');
    assert.equal(failed.switchPending, undefined);
    assert.equal(failed.accounts.find(v => v.id === a.id).hasCredential, true);
    await store.switchAccount(a.id);
    clock += 5 * 60 * 1000;
    assert.equal(store.syncActive({ email: '' }).switchMismatch.reason, 'switch-confirmation-timeout');
    assert.equal(store.list().activeId, b.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #405: native deferred switches quarantine the restored slot only when its owner and fingerprint still match', async t => {
  for (const [platform, backend] of [['win32', 'win32-credman'], ['darwin', 'darwin-keychain']]) {
    for (const scenario of ['chimera', 'external-owner', 'external-fingerprint', 'no-restart']) {
      await t.test(`${platform}: ${scenario}`, async t => {
        const dir = mkdtempSync(join(tmpdir(), 'agy-deferred-quarantine-'));
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        const path = join(dir, 'accounts.json');
        const a = { id: 'acct-a', email: 'alpha@example.com', hash: 'aaaaaaaaaaaa', refreshHash: '111111111111', exists: true };
        const b = { id: 'acct-b', email: 'beta@example.com', hash: 'bbbbbbbbbbbb', refreshHash: '222222222222', exists: true };
        const c = { id: 'acct-c', email: 'gamma@example.com', hash: 'cccccccccccc', refreshHash: '333333333333', exists: true };
        const slots = new Map([a, b, c].map(info => [info.id, info]));
        writeFileSync(path, JSON.stringify({ activeId: a.id, accounts: [a, b, c].map(info => ({
          id: info.id, email: info.email, credHash: info.hash, refreshHash: info.refreshHash, hasCredential: true
        })) }));
        let clock = 1_796_000_000_000;
        let active = a;
        let launch;
        let backups = 0;
        const activeTarget = 'gemini:antigravity';
        const vault = {
          supported: true,
          backend,
          targetFor: id => id,
          inspectSaved: id => slots.get(id),
          inspectActive: () => active,
          async inspectManyAsync(targets) {
            return new Map(targets.map(id => [id, id === activeTarget ? active : slots.get(id)]));
          },
          saveActiveTo(id) { backups++; slots.set(id, { ...active }); return { ok: true, ...active }; },
          restoreToActive() { assert.fail('Host must defer restoration to the relaunch worker'); }
        };
        const store = createAccountsStore(dir, {
          vault, platform, userDataDir: dir, now: () => clock, lsAddress: 'old-session',
          relaunch(opts) { launch = opts; return { scheduled: true }; }
        });
        assert.equal(store.switchAccount(b.id).switchPending, true);
        const backupsBefore = backups;
        const receipt = { state: 'launched', ok: true, appliedSwitchId: launch.credentialSwitch.switchId };
        if (platform === 'darwin' && scenario !== 'no-restart') receipt.at = clock;
        writeFileSync(join(dir, 'relaunch-ack.json'), JSON.stringify(receipt));
        active = scenario === 'external-owner' ? c
          : scenario === 'external-fingerprint' ? { ...b, hash: 'dddddddddddd', refreshHash: '444444444444' }
          : platform === 'darwin' ? { ...b, hash: 'eeeeeeeeeeee' } : b;

        const snapshot = { email: c.email, lsAddress: scenario === 'no-restart' || platform === 'darwin' ? 'old-session' : 'new-session' };
        clock += 19_999;
        assert.equal((await store.syncActiveAsync(snapshot)).pendingSwitchIgnored, true);
        clock++;
        const result = await store.syncActiveAsync(snapshot);
        assert.equal(result.switchPending, undefined);
        assert.equal(result.canRecordQuota, false);
        assert.equal(backups, backupsBefore);
        assert.equal(slots.get(b.id), b);
        const stored = JSON.parse(readFileSync(path, 'utf8')).accounts.find(account => account.id === b.id);
        const target = result.accounts.find(account => account.id === b.id);
        if (scenario !== 'chimera') {
          assert.equal(result.switchMismatch.reason, 'desktop-account-mismatch');
          assert.equal(target.hasCredential, true);
          assert.equal(stored.quarantined, false);
          assert.equal(stored.invalidCredHash, '');
          assert.equal(stored.invalidRefreshHash, '');
          return;
        }
        assert.deepEqual(result.switchMismatch, {
          reason: 'desktop-chimera-credential', expectedEmail: b.email, actualEmail: c.email, restoreFailed: false
        });
        assert.equal(result.credentialMismatch.quarantined, true);
        assert.equal(result.activeId, c.id);
        assert.equal(target.hasCredential, false);
        assert.equal(stored.quarantined, true);
        assert.equal(stored.invalidCredHash, b.hash);
        assert.equal(stored.invalidRefreshHash, b.refreshHash);
        assert.throws(() => store.switchAccount(b.id), /已隔离/);
        assert.equal(store.refreshCredentials({ accountId: b.id }).account.hasCredential, false);
        assert.equal((await store.syncActiveAsync({ email: b.email })).canRecordQuota, false);
        active = { ...b, hash: 'ffffffffffff' };
        assert.throws(() => store.completeAdd({ email: b.email }), /重新登录/);
        assert.equal(backups, backupsBefore);

        active = { ...active, refreshHash: '555555555555' };
        assert.equal(store.completeAdd({ email: b.email }).account.hasCredential, true);
        assert.equal(store.syncActive({ email: b.email }).canRecordQuota, true);
      });
    }
  }
});

test('OverviewExternalWorkers, DockedSubagentPane, and Settings isolate subagents per Antigravity conversation with optional All-chats toggle', async () => {
  let currentConvId = 'conv-a';
  const statusRequests = [];
  const clearRequests = [];
  const openedTabs = [];
  const runEffects = [];
  const cleanups = [];
  const flushEffects = () => {
    for (const fn of runEffects.splice(0)) {
      const cleanup = fn();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    }
  };

  const workerA = { sessionId: 'sub_a1', parentConversationId: 'conv-a', role: 'Alpha Worker', backend: 'api', model: 'gpt-test', status: 'running', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 } };
  const workerC = { sessionId: 'sub_c1', parentConversationId: 'conv-c', role: 'Gamma Worker', backend: 'codex', model: 'gpt-5.4', status: 'completed', usage: { inputTokens: 2000, outputTokens: 400, totalTokens: 2400 } };
  const workerLegacy = { sessionId: 'sub_legacy', role: 'Legacy Unscoped', backend: 'api', model: 'gpt-test', status: 'running', usage: { inputTokens: 500, outputTokens: 100, totalTokens: 600 } };
  const allWorkers = [workerA, workerC, workerLegacy];

  const scopedResponse = opts => {
    const cid = opts?.conversationId || '';
    const inScope = w => !cid || w.parentConversationId === cid || (opts?.includeUnscoped && !w.parentConversationId);
    const active = allWorkers.filter(w => w.status === 'running' && inScope(w));
    const recent = allWorkers.filter(w => w.status !== 'running' && inScope(w));
    return {
      ok: true,
      ...(cid ? { conversationId: cid } : {}),
      active,
      recent,
      totalActiveCount: allWorkers.filter(w => w.status === 'running').length,
      totalRecentCount: allWorkers.filter(w => w.status !== 'running').length
    };
  };

  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', externalSubagents: true },
    {
      state: () => ({ conversationId: currentConvId, contextWindow: { maxTokens: 200000 } }),
      useEffect: fn => runEffects.push(fn),
      externalWorkers: () => ({ active: [workerA, workerLegacy], recent: [workerC], totalActiveCount: 2, totalRecentCount: 1 }),
      externalWorkerDetail: id => allWorkers.find(w => w.sessionId === id) || null,
      getExternalWorkerStatus: async opts => {
        statusRequests.push(opts || {});
        return scopedResponse(opts);
      },
      clearExternalWorkers: async opts => {
        clearRequests.push(opts || {});
        return { ok: true, clearedCount: 1 };
      },
      onOpenManagementTab: tab => openedTabs.push(tab)
    }
  );

  // 1. Overview groups unattributed workers separately and excludes conv-c.
  let ovTree = ui.renderOverviewExternalWorkers();
  flushEffects();
  await new Promise(r => setImmediate(r));
  ovTree = ui.renderOverviewExternalWorkers();
  assert.ok(ovTree, 'conv-a renders OverviewExternalWorkers');
  assert.ok(ui.find(ovTree, 'agy-external-worker-row-sub_a1'));
  assert.equal(ui.find(ovTree, 'agy-external-worker-row-sub_c1'), null);
  assert.ok(ui.find(ui.find(ovTree, 'agy-external-overview-unattributed'), 'agy-external-worker-row-sub_legacy'));
  assert.equal(statusRequests.at(-1)?.conversationId, 'conv-a');

  // 2. Switching to conv-b keeps only the unattributed worker visible.
  currentConvId = 'conv-b';
  ovTree = ui.renderOverviewExternalWorkers();
  assert.ok(ui.find(ui.find(ovTree, 'agy-external-overview-unattributed'), 'agy-external-worker-row-sub_legacy'));
  assert.equal(ui.find(ovTree, 'agy-external-worker-row-sub_a1'), null);

  // 3. Conv-c shows its own worker and the unattributed group.
  currentConvId = 'conv-c';
  ovTree = ui.renderOverviewExternalWorkers();
  assert.ok(ovTree);
  assert.ok(ui.find(ovTree, 'agy-external-worker-row-sub_c1'));
  assert.equal(ui.find(ovTree, 'agy-external-worker-row-sub_a1'), null);
  assert.ok(ui.find(ui.find(ovTree, 'agy-external-overview-unattributed'), 'agy-external-worker-row-sub_legacy'));

  // 4. DockedSubagentPane on conv-c scopes right sidebar to conv-c by default and exposes All-chats toggle
  let dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_c1', conversationId: 'conv-c' });
  const dockedSide = ui.find(dockedTree, 'agy-subws-sidebar');
  assert.ok(dockedSide);
  assert.ok(ui.find(dockedSide, 'agy-subws-scope-toggle'));
  assert.equal(ui.find(dockedSide, 'agy-subws-scope-session').props['aria-pressed'], true);
  assert.ok(ui.find(dockedSide, 'agy-subws-side-row-sub_c1'));
  assert.equal(ui.find(dockedSide, 'agy-subws-side-row-sub_a1'), null);
  assert.ok(ui.find(ui.find(dockedSide, 'agy-subws-group-unattributed'), 'agy-subws-side-row-sub_legacy'));

  // Scoped Clear completed passes conversationId: 'conv-c'
  ui.find(dockedSide, 'agy-subws-clear').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual({ ...clearRequests.at(-1) }, { conversationId: 'conv-c' });
  const afterClear = ui.renderDockedSubagentPane({ initialSessionId: 'sub_c1', conversationId: 'conv-c' });
  assert.ok(ui.find(ui.find(afterClear, 'agy-subws-group-unattributed'), 'agy-subws-side-row-sub_legacy'));

  // Clicking "全部会话" reveals all/legacy sessions; switching conversation resets back to "当前会话"
  ui.find(dockedSide, 'agy-subws-scope-all').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_c1', conversationId: 'conv-c' });
  const allSide = ui.find(dockedTree, 'agy-subws-sidebar');
  assert.equal(ui.find(allSide, 'agy-subws-scope-all').props['aria-pressed'], true);
  assert.ok(ui.find(allSide, 'agy-subws-side-row-sub_a1'));
  assert.ok(ui.find(allSide, 'agy-subws-side-row-sub_c1'));
  assert.ok(ui.find(allSide, 'agy-subws-side-row-sub_legacy'));

  currentConvId = 'conv-a';
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_a1', conversationId: 'conv-a' });
  const resetSide = ui.find(dockedTree, 'agy-subws-sidebar');
  assert.equal(ui.find(resetSide, 'agy-subws-scope-session').props['aria-pressed'], true, 'Conversation change must reset docked scope back to current session');
  assert.ok(ui.find(resetSide, 'agy-subws-side-row-sub_a1'));
  assert.equal(ui.find(resetSide, 'agy-subws-side-row-sub_c1'), null);

  // 5. Fullscreen SubagentWorkspaceView shows ALL sessions including legacy unscoped
  const fsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_a1', mode: 'fullscreen' });
  const fsSide = ui.find(fsTree, 'agy-subws-sidebar');
  assert.ok(ui.find(fsSide, 'agy-subws-side-row-sub_a1'));
  assert.ok(ui.find(fsSide, 'agy-subws-side-row-sub_c1'));
  assert.ok(ui.find(fsSide, 'agy-subws-side-row-sub_legacy'));

  // 6. Settings -> Subagents (Powertools) exposes "查看全部" entry opening fullscreen subagents view
  let settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-settings-cat-beta').props.onClick();
  settingsTree = ui.renderSettings();
  const openAllBtn = ui.find(settingsTree, 'agy-setting-open-all-subagents');
  assert.ok(openAllBtn, 'Settings must expose entry to inspect all/legacy subagents');
  openAllBtn.props.onClick();
  assert.deepEqual(openedTabs, ['subagents']);

  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(dockedTree)), false);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(settingsTree)), false);
  for (const c of cleanups) c();
});

test('SubagentWorkspaceView merges consecutive silent tool steps into native k0 b0c tool groups with live auto-expand/auto-collapse and native thought duration', () => {
  const k0Records = [];
  const MockK0 = props => {
    k0Records.push({
      dataTestId: props.dataTestId,
      defaultExpanded: props.defaultExpanded,
      isActive: props.isActive,
      maxHeight: props.maxHeight,
      autoScroll: props.autoScroll,
      smoothScroll: props.smoothScroll
    });
    const trig = typeof props.trigger === 'function' ? props.trigger(Boolean(props.isActive)) : props.trigger;
    return { type: 'native-k0', props: { 'data-testid': props.dataTestId, isActive: props.isActive }, children: [trig, ...(props.children || [])] };
  };

  const nowTs = Date.now();
  let currentSession = {
    sessionId: 'sub_grp_live',
    role: 'Custom UI Author',
    backend: 'api',
    providerName: 'Magpie',
    model: 'ar/gpt-6.2-sol',
    permission: 'workspace-exec',
    status: 'running',
    phase: 'tool',
    startedAt: nowTs - 80_000,
    durationMs: 80_000,
    turns: [
      {
        id: 't_live',
        prompt: 'Inspect files and run tests',
        status: 'running',
        startedAt: nowTs - 80_000,
        steps: [
          {
            index: 1,
            startedAt: nowTs - 80_000,
            thinking: 'Planning read order',
            thinkingDurationMs: 8000,
            toolCalls: [
              { name: 'read_file', path: 'lib/native-ui.js', durationMs: 100, ok: true },
              { name: 'search_files', path: 'lib', durationMs: 120, ok: true }
            ],
            text: ''
          },
          {
            index: 2,
            startedAt: nowTs - 50_000,
            thinking: '',
            toolCalls: [
              { name: 'run_command', summary: 'exit 0', durationMs: 1400, ok: true },
              { name: 'edit_file', path: 'lib/native-panels.js', added: 5, removed: 2, durationMs: 80, ok: false }
            ],
            text: ''
          }
        ]
      }
    ]
  };

  const ui = createPanelHarness(
    null,
    { enabled: true, language: 'zh-CN', externalSubagents: true, externalPermission: 'workspace-exec' },
    {
      bindings: { k0: MockK0 },
      k0: MockK0,
      // Simulate the status list lagging behind the detail response.
      externalWorkers: () => ({ active: [{ ...currentSession, status: 'running' }], recent: [] }),
      externalWorkerDetail: () => currentSession
    }
  );

  // 1. Running multi-step silent exploration merges into 1 native k0 group with isActive: true, maxHeight: 500, autoScroll: true, and elapsed timer
  k0Records.length = 0;
  let tree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_grp_live', mode: 'docked' });
  const liveText = ui.collectText(tree);
  assert.ok(liveText.includes('思考了 8 秒'), `Expected native thought duration, got: ${liveText}`);
  const groupCalls = k0Records.filter(r => r.dataTestId === 'agy-subws-tool-group-toggle-0-tg-0');
  assert.equal(groupCalls.length, 1, 'Consecutive silent steps must merge into 1 single tool group');
  assert.equal(groupCalls[0].isActive, true, 'Running trailing tool group passes isActive: true for native auto-expand');
  assert.equal(groupCalls[0].maxHeight, 500);
  assert.equal(groupCalls[0].autoScroll, true);
  assert.equal(groupCalls[0].smoothScroll, false);
  const elapsedNode = ui.find(tree, 'tool-group-elapsed');
  assert.ok(elapsedNode, 'Running tool group renders native tool-group-elapsed timer');

  // 2. Completing the turn flips isActive to false (native auto-collapse), shows combined summary and failure count badge
  currentSession = {
    ...currentSession,
    status: 'completed',
    phase: 'completed',
    turns: [{
      ...currentSession.turns[0],
      status: 'completed'
    }]
  };
  ui.unmountComponent('subagent-workspace');
  k0Records.length = 0;
  tree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_grp_live', mode: 'docked' });
  const doneFullText = ui.collectText(tree);
  const doneGroup = k0Records.find(r => r.dataTestId === 'agy-subws-tool-group-toggle-0-tg-0');
  assert.equal(doneGroup.isActive, false, 'Completed tool group flips isActive to false for native auto-collapse');
  assert.ok(doneFullText.includes('探索文件，运行命令，编辑文件'), `Expected combined label, got: ${doneFullText}`);
  assert.ok(doneFullText.includes('1 项失败'), `Expected failure badge on collapsed group, got: ${doneFullText}`);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(doneFullText), false);
});

test('Subagent drawer keeps its in-flight detail across a status flip and restores cached sessions on switch', async t => {
  const a = { sessionId: 'sub_cache_a', role: 'A', status: 'running', phase: 'thinking' };
  const b = { sessionId: 'sub_cache_b', role: 'B', status: 'completed' };
  const requests = [];
  let finishStatus, detailSeed = null;
  const freshStatus = new Promise(resolve => { finishStatus = resolve; });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const effects = [];
  const intervals = new Set();
  let queued = [];
  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    useEffect: (effect, deps) => queued.push({ effect, deps }),
    setInterval(fn, delay) { const timer = { fn, delay }; intervals.add(timer); return timer; },
    clearInterval: timer => intervals.delete(timer),
    externalWorkers: () => ({ active: [], recent: [{ ...a, status: 'completed', durationMs: 900_000 }, b] }),
    externalWorkerDetail: () => detailSeed,
    getExternalWorkerStatus: () => freshStatus,
    getExternalWorkerDetail: sid => new Promise(resolve => { requests.push({ sid, resolve }); })
  });
  const unmount = () => {
    for (const entry of effects.splice(0)) entry.cleanup?.();
    ui.unmountComponent('subagent-workspace');
  };
  t.after(unmount);
  const render = (initialSessionId = a.sessionId) => {
    queued = [];
    const tree = ui.renderSubagentWorkspace({ initialSessionId });
    queued.forEach(({ effect, deps }, i) => {
      const prev = effects[i];
      if (deps && prev?.deps?.length === deps.length && deps.every((dep, j) => Object.is(dep, prev.deps[j]))) return;
      prev?.cleanup?.();
      effects[i] = { deps, cleanup: effect() };
    });
    return tree;
  };
  let tree = render();
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-loading')), '正在加载对话记录…');
  assert.deepEqual(requests.map(req => req.sid), [a.sessionId]);
  assert.deepEqual([...intervals].map(timer => timer.delay), [8000]);

  finishStatus({ ok: true, active: [a], recent: [b] });
  await settle();
  tree = render();
  assert.match(ui.collectText(tree), /停止/, 'new status takes effect while detail is pending');
  assert.deepEqual([...intervals].map(timer => timer.delay), [1200, 1000]);
  assert.deepEqual(requests.map(req => req.sid), [a.sessionId], 'the running cadence must not restart detail');

  const detailFor = row => ({
    ...row,
    role: `${row.role} conversation title`,
    turns: [{ prompt: `Prompt ${row.role}`, steps: [{ text: `Step ${row.role}` }] }]
  });
  requests[0].resolve({ ok: true, session: detailFor(a) });
  await settle();
  tree = render();
  assert.equal(ui.find(tree, 'agy-subws-loading'), null);
  assert.match(ui.collectText(tree), /A conversation title/);
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-prompt-0')), 'Prompt A');
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-step-text-0-0')), 'Step A');

  tree = render(b.sessionId);
  assert.doesNotMatch(ui.collectText(tree), /A conversation title|Prompt A|Step A/, 'the first render for B cannot show conversation A');
  assert.ok(ui.find(tree, 'agy-subws-loading'));
  assert.equal(requests[1].sid, b.sessionId);
  requests[1].resolve({ ok: true, session: detailFor(b) });
  await settle();
  tree = render(b.sessionId);
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-prompt-0')), 'Prompt B');

  tree = render();
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-prompt-0')), 'Prompt A', 'the cached detail renders before its new request resolves');
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-step-text-0-0')), 'Step A');

  unmount();
  detailSeed = detailFor({ ...a, role: 'Stale snapshot', status: 'completed' });
  tree = render();
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-prompt-0')), 'Prompt A', 'reopening prefers the cached detail to the stale seed');

  assert.deepEqual(requests.slice(2).map(req => req.sid), [a.sessionId, a.sessionId]);
  const [slow, fast] = requests.slice(2); // The slow request started before unmount.
  fast.resolve({ ok: true, session: detailFor({ ...a, role: 'New snapshot' }) });
  await settle();
  slow.resolve({ ok: true, session: detailSeed });
  await settle();

  unmount();
  tree = render();
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-prompt-0')), 'Prompt New snapshot', 'the unmounted drawer cannot replace newer cached detail');
});

test('Subagent drawer does not repeat a commentary message that precedes a tool call', () => {
  const session = {
    sessionId: 'sub_commentary',
    role: 'Reader',
    backend: 'codex',
    status: 'running',
    turns: [{
      prompt: 'Check the files',
      status: 'running',
      steps: [
        { text: 'I will read the files first.', toolCalls: [] },
        { text: '', toolCalls: [{ id: 'tc-1', name: 'run_command', args: { command: 'ls' }, ok: true }] }
      ],
      finalText: 'I will read the files first.'
    }]
  };
  const ui = createPanelHarness(null, { enabled: true, language: 'en-US', externalSubagents: true }, {
    useEffect: () => {},
    externalWorkers: () => ({ active: [session], recent: [] }),
    externalWorkerDetail: () => session
  });
  const tree = ui.renderSubagentWorkspace({ initialSessionId: session.sessionId });
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-step-text-0-0')), 'I will read the files first.');
  assert.equal(ui.find(tree, 'agy-subws-final-0'), null);
});

test('Subagent drawer shows loading on the first frame for a known session without list or detail', () => {
  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    useEffect: () => {},
    externalWorkers: () => ({ active: [], recent: [] }),
    externalWorkerDetail: () => null
  });
  const tree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_pending' });
  assert.equal(ui.find(tree, 'agy-subws-empty'), null);
  assert.equal(ui.collectText(ui.find(tree, 'agy-subws-loading')), '正在加载对话记录…');

  ui.unmountComponent('subagent-workspace');
  const empty = ui.renderSubagentWorkspace({});
  assert.ok(ui.find(empty, 'agy-subws-empty'));
  assert.equal(ui.find(empty, 'agy-subws-loading'), null);
});

test('Overview and workspace share clear state, preserve the running selection, and ignore late polls', async () => {
  const first = { sessionId: 'sub_first', role: 'First running', status: 'running' };
  const live = { sessionId: 'sub_live', role: 'Keep running', status: 'running' };
  const active = [first, live];
  const stale = { sessionId: 'sub_stale', role: 'Stale history', status: 'stale' };
  const old = { ok: true, active, recent: [stale] };
  const late = Promise.withResolvers();
  let nextClear = Promise.withResolvers();
  let clearCalls = 0;
  const effects = [];
  const ui = createPanelHarness(null, { externalSubagents: true }, {
    useEffect: effect => { effects.push(effect); },
    externalWorkers: () => old,
    getExternalWorkerStatus: () => late.promise,
    clearExternalWorkers: () => { clearCalls++; return nextClear.promise; }
  });
  const overview = () => ui.renderOverviewExternalWorkers();
  const workspace = () => ui.renderSubagentWorkspace({ initialSessionId: live.sessionId });
  const findOv = id => ui.find(overview(), `agy-external-overview-${id}`);
  const findWs = id => ui.find(workspace(), `agy-subws-${id}`);
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const click = node => node.props.onClick();
  click(findOv('toggle'));
  const collapsed = overview();
  const clean = ui.find(collapsed, 'agy-external-overview-clear');
  const toggle = ui.find(collapsed, 'agy-external-overview-toggle');
  assert.equal(toggle.props['aria-expanded'], false);
  assert.ok(ui.findAll(collapsed, n => n.children?.includes(clean) && n.children?.includes(toggle)).length);
  assert.ok(findWs('clear'), 'Running work never blocks clearing history');
  const cleanups = effects.splice(0).map(effect => effect()).filter(fn => typeof fn === 'function');
  try {
    click(clean);
    click(findWs('clear'));
    assert.equal(clearCalls, 1);
    assert.equal(findOv('clear').props.disabled, true);
    assert.equal(findWs('clear').props.disabled, true);
    nextClear.resolve({ ok: false, error: 'Could not read snapshot' });
    await tick();
    assert.ok(findOv('clear-error'));
    assert.ok(findWs('clear-error'));
    assert.ok(findWs('side-row-sub_stale'));
    assert.equal(findOv('toggle').props['aria-expanded'], false);

    nextClear = Promise.withResolvers();
    click(findOv('clear'));
    nextClear.resolve({ ok: true, active });
    await tick();
    late.resolve(old);
    await tick();
    assert.equal(clearCalls, 2);
    assert.equal(findOv('toggle').props['aria-expanded'], false);
    assert.equal(findOv('clear'), null);
    assert.equal(findWs('clear'), null);
    assert.equal(findWs('side-row-sub_stale'), null);
    assert.equal(findWs('side-row-sub_live').props['data-active'], 'true');
    assert.ok(ui.find(workspace(), 'agy-ext-subagent-stop'));
  } finally { cleanups.forEach(fn => fn()); }

  const staleUi = createPanelHarness(null, { externalSubagents: true }, {
    externalWorkers: () => ({ active: [], recent: [stale] }),
    clearExternalWorkers: async () => ({ ok: true, active: [] }),
    externalWorkerDetail: () => ({ ...stale, status: 'running', turns: [{ status: 'running', prompt: 'Saved prompt' }] })
  });
  const history = staleUi.renderSubagentWorkspace({ initialSessionId: stale.sessionId });
  assert.ok(staleUi.find(history, 'agy-subws-clear'));
  assert.ok(staleUi.find(history, 'agy-subws-prompt-0'));
  assert.equal(staleUi.find(history, 'agy-ext-subagent-stop'), null);
  click(staleUi.find(history, 'agy-subws-clear'));
  await tick();
  assert.equal(staleUi.renderOverviewExternalWorkers(), null);
});

test('clearing history retains the selected stale session and accepts its pending detail', async t => {
  const stale = { sessionId: 'sub_retained', role: 'Retained stale', status: 'stale' };
  const done = { sessionId: 'sub_deleted', role: 'Removed completion', status: 'completed' };
  const pending = Promise.withResolvers();
  const effects = [];
  let queued = [];
  let requests = 0;
  const ui = createPanelHarness(null, { enabled: true, externalSubagents: true }, {
    useEffect: (effect, deps) => queued.push({ effect, deps }),
    externalWorkers: () => ({ active: [], recent: [stale, done] }),
    getExternalWorkerDetail: () => { requests++; return pending.promise; },
    clearExternalWorkers: async () => ({ ok: true, active: [], recent: [stale] })
  });
  t.after(() => effects.forEach(entry => entry.cleanup?.()));
  const render = () => {
    queued = [];
    const tree = ui.renderSubagentWorkspace({ initialSessionId: stale.sessionId });
    queued.forEach(({ effect, deps }, i) => {
      const prev = effects[i];
      if (deps && prev?.deps?.length === deps.length && deps.every((dep, j) => Object.is(dep, prev.deps[j]))) return;
      prev?.cleanup?.();
      effects[i] = { deps, cleanup: effect() };
    });
    return tree;
  };
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const tree = render();
  assert.equal(requests, 1);
  ui.find(tree, 'agy-subws-clear').props.onClick();
  await tick();
  render(); // Apply the selection effect for the clear response.
  const cleared = render();
  assert.equal(ui.find(cleared, 'agy-subws-side-row-sub_deleted'), null);
  assert.equal(ui.find(cleared, 'agy-subws-side-row-sub_retained').props['data-active'], 'true');
  pending.resolve({ ok: true, session: { ...stale, turns: [{ prompt: 'Retained prompt' }] } });
  await tick();
  assert.equal(ui.collectText(ui.find(render(), 'agy-subws-prompt-0')), 'Retained prompt');
  ui.unmountComponent('subagent-workspace');
  const reopened = ui.renderSubagentWorkspace({ initialSessionId: stale.sessionId });
  assert.equal(ui.collectText(ui.find(reopened, 'agy-subws-prompt-0')), 'Retained prompt');
  assert.ok(ui.find(ui.renderOverviewExternalWorkers(), 'agy-external-worker-row-sub_retained'));
});

test('opening a new session from Overview does not replay an earlier clear', async t => {
  const a = { sessionId: 'sub_retained_a', role: 'Retained A', status: 'stale' };
  const b = { sessionId: 'sub_new_b', role: 'New B', status: 'running' };
  let status = { ok: true, active: [], recent: [a] };
  let openedId;
  const effects = [];
  const cleanups = [];
  const ui = createPanelHarness(null, { enabled: true, externalSubagents: true }, {
    useEffect: effect => effects.push(effect),
    externalWorkers: () => status,
    getExternalWorkerStatus: async () => status,
    clearExternalWorkers: async () => status,
    openExternalSubagent: id => { openedId = id; }
  });
  t.after(() => cleanups.reverse().forEach(cleanup => cleanup()));
  const flushEffects = () => {
    for (const effect of effects.splice(0)) {
      const cleanup = effect();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    }
  };
  const tick = () => new Promise(resolve => setImmediate(resolve));
  ui.find(ui.renderOverviewExternalWorkers(), 'agy-external-overview-clear').props.onClick();
  await tick();

  status = { ...status, active: [b] };
  ui.renderOverviewExternalWorkers();
  flushEffects();
  await tick();
  ui.find(ui.renderOverviewExternalWorkers(), `agy-external-worker-row-${b.sessionId}`).props.onClick();
  assert.equal(openedId, b.sessionId);
  effects.length = 0;

  const workspace = () => ui.renderSubagentWorkspace({ initialSessionId: openedId });
  assert.equal(ui.find(workspace(), `agy-subws-side-row-${b.sessionId}`).props['data-active'], 'true');
  flushEffects();
  assert.equal(ui.find(workspace(), `agy-subws-side-row-${b.sessionId}`).props['data-active'], 'true');
});

test('Subagent drawer isolates manual tool groups across sessions with NativeK0 and details', () => {
  for (const native of [true, false]) {
    const a = { sessionId: 'sub_ui_a', role: 'Worker A', status: 'running' };
    const b = { sessionId: 'sub_ui_b', role: 'Worker B', status: 'running' };
    const nativeGroups = new Map();
    const MockK0 = ({ key, dataTestId, defaultExpanded, isActive, trigger, children }) => {
      let group = nativeGroups.get(dataTestId);
      if (!group || group.key !== key) {
        group = { key, open: defaultExpanded };
        nativeGroups.set(dataTestId, group);
      }
      return {
        type: 'native-k0',
        props: { 'data-testid': dataTestId, 'aria-expanded': group.open, isActive, onClick: () => { group.open = !group.open; } },
        children: [trigger(group.open), group.open && children]
      };
    };
    const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
      ...(native ? { bindings: { k0: MockK0 }, k0: MockK0 } : {}),
      externalWorkers: () => ({ active: [a, b], recent: [] }),
      externalWorkerDetail: sid => ({ ...(sid === a.sessionId ? a : b), turns: [{
        id: 'same-turn', status: 'running', steps: [
          { toolCalls: [{ name: 'run_command', status: 'running', ok: null }, { name: 'read_file', ok: false }] },
          { thinking: 'Streaming the next step' }
        ]
      }] })
    });
    const render = () => ui.renderSubagentWorkspace({ initialSessionId: a.sessionId });
    const toggle = tree => ui.find(tree, 'agy-subws-tool-group-toggle-0-tg-0');
    const click = node => node.props.onClick({ preventDefault() {} });
    const switchTo = (tree, role) => {
      const sidebar = ui.find(tree, 'agy-subws-sidebar');
      return click(ui.findAll(sidebar, n => typeof n.props?.onClick === 'function' && ui.collectText(n).includes(role))[0]);
    };

    let tree = render();
    assert.equal(toggle(tree).props['aria-expanded'], true);
    const list = ui.find(tree, 'agy-subws-tool-group-list-0-tg-0');
    assert.ok(ui.find(list, 'agy-subws-thinking-toggle-0-1'), 'streaming thinking stays in the active tool group');
    const row = ui.find(list, 'agy-subws-tool-0-0-0');
    assert.notEqual(row.props['data-ok'], 'false');
    const icons = ui.findAll(row, n => n.type === 'icon');
    assert.deepEqual(icons.map(n => n.props.name), ['progress_activity']);
    assert.equal(icons[0].props.style.color, 'var(--muted-foreground)');
    const failed = ui.find(list, 'agy-subws-tool-0-0-1');
    assert.equal(failed.props['data-ok'], 'false');
    assert.equal(ui.findAll(failed, n => n.type === 'icon')[0].props.name, 'error');

    click(toggle(tree));
    tree = render();
    assert.equal(toggle(tree).props['aria-expanded'], false, 'manual collapse in A takes effect');
    switchTo(tree, b.role);
    tree = render();
    assert.equal(toggle(tree).props['aria-expanded'], true, `A must not collapse B (${native ? 'NativeK0' : 'details'})`);
    switchTo(tree, a.role);
    assert.equal(toggle(render()).props['aria-expanded'], true, 'A also starts fresh when reselected');
    ui.unmountComponent('subagent-workspace');
  }
});

test('per-session Overview clear and LRU detail cache isolate conversations cleanly while syncing shared Overview and Docked clear state', async t => {
  let currentConvId = 'conv-a';
  const aLive = { sessionId: 'sub_a_live', parentConversationId: 'conv-a', role: 'A Live', status: 'running' };
  const aDone = { sessionId: 'sub_a_done', parentConversationId: 'conv-a', role: 'A Done', status: 'completed' };
  const cDone = { sessionId: 'sub_c_done', parentConversationId: 'conv-c', role: 'C Done', status: 'completed' };
  const clearPayloads = [];
  const detailReqs = [];
  let clearResult = { ok: false, error: 'Disk locked' };
  const effects = [];
  let queued = [];
  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    state: () => ({ conversationId: currentConvId }),
    useEffect: (effect, deps) => queued.push({ effect, deps }),
    externalWorkers: () => ({
      active: [aLive],
      recent: [aDone, cDone],
      totalActiveCount: 1,
      totalRecentCount: 2
    }),
    getExternalWorkerDetail: sid => new Promise(resolve => { detailReqs.push({ sid, resolve }); }),
    clearExternalWorkers: async opts => {
      clearPayloads.push(opts ? { ...opts } : {});
      return clearResult;
    }
  });
  t.after(() => effects.forEach(entry => entry.cleanup?.()));
  const flush = () => {
    queued.forEach(({ effect, deps }, i) => {
      const prev = effects[i];
      if (deps && prev?.deps?.length === deps.length && deps.every((dep, j) => Object.is(dep, prev.deps[j]))) return;
      prev?.cleanup?.();
      effects[i] = { deps, cleanup: effect() };
    });
    queued = [];
  };
  const tick = () => new Promise(resolve => setImmediate(resolve));

  // Warm LRU detail cache for conv-c worker first
  currentConvId = 'conv-c';
  ui.renderSubagentWorkspace({ initialSessionId: cDone.sessionId, conversationId: 'conv-c', mode: 'docked' });
  flush();
  assert.equal(detailReqs.at(-1)?.sid, cDone.sessionId);
  detailReqs.at(-1).resolve({ ok: true, session: { ...cDone, turns: [{ prompt: 'Cached C Prompt', steps: [] }] } });
  await tick();

  // Switch to conv-a: Overview and Docked pane share scoped clear button & error state even while aLive is running
  currentConvId = 'conv-a';
  const ovA = ui.renderOverviewExternalWorkers();
  const dockA = ui.renderSubagentWorkspace({ initialSessionId: aLive.sessionId, conversationId: 'conv-a', mode: 'docked' });
  assert.ok(ui.find(ovA, 'agy-external-overview-clear'), 'Overview shows clear button for conv-a even while aLive is running');
  assert.ok(ui.find(dockA, 'agy-subws-clear'), 'Docked pane shows clear button for conv-a even while aLive is running');

  // Failed clear surfaces shared error in conv-a Overview + Docked, but does NOT bleed into conv-c
  ui.find(ovA, 'agy-external-overview-clear').props.onClick();
  await tick();
  assert.deepEqual(clearPayloads.at(-1), { conversationId: 'conv-a' });
  assert.ok(ui.find(ui.renderOverviewExternalWorkers(), 'agy-external-overview-clear-error'));
  assert.ok(ui.find(ui.renderSubagentWorkspace({ initialSessionId: aLive.sessionId, conversationId: 'conv-a', mode: 'docked' }), 'agy-subws-clear-error'));
  currentConvId = 'conv-c';
  assert.equal(ui.find(ui.renderOverviewExternalWorkers(), 'agy-external-overview-clear-error'), null, 'conv-a clear error must not bleed into conv-c');

  // Successful scoped clear in conv-a keeps aLive selected, clears aDone, and leaves conv-c's cached LRU detail warm!
  currentConvId = 'conv-a';
  clearResult = { ok: true, active: [aLive], recent: [] };
  ui.find(ui.renderOverviewExternalWorkers(), 'agy-external-overview-clear').props.onClick();
  await tick();
  const ovAfter = ui.renderOverviewExternalWorkers();
  const dockAfter = ui.renderSubagentWorkspace({ initialSessionId: aLive.sessionId, conversationId: 'conv-a', mode: 'docked' });
  assert.equal(ui.find(ovAfter, 'agy-external-worker-row-sub_a_done'), null);
  assert.ok(ui.find(ovAfter, 'agy-external-worker-row-sub_a_live'));
  assert.equal(ui.find(dockAfter, 'agy-subws-side-row-sub_a_done'), null);
  assert.equal(ui.find(dockAfter, 'agy-subws-side-row-sub_a_live').props['data-active'], 'true');

  // Switching back to conv-c immediately renders Cached C Prompt from LRU cache without loading flash
  currentConvId = 'conv-c';
  const dockC = ui.renderSubagentWorkspace({ initialSessionId: cDone.sessionId, conversationId: 'conv-c', mode: 'docked' });
  assert.equal(ui.collectText(ui.find(dockC, 'agy-subws-prompt-0')), 'Cached C Prompt', 'Clearing conv-a must not evict conv-c cached detail');
  assert.equal(ui.find(dockC, 'agy-subws-loading'), null);
});

test('Scoped panels open unattributed session details and all-conversation history can clear them', async () => {
  const workerA = { sessionId: 'sub_scoped_a', parentConversationId: 'conv-a', role: 'Scoped A', status: 'completed', turns: [{ prompt: 'Scoped A prompt', steps: [] }] };
  const workerLegacy = { sessionId: 'sub_legacy_unscoped', role: 'Legacy Unscoped', status: 'completed', turns: [{ prompt: 'Legacy prompt', steps: [] }] };
  const clearCalls = [];
  let legacyCleared = false;
  const runEffects = [];

  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    state: () => ({ conversationId: 'conv-a', contextWindow: { maxTokens: 200000 } }),
    useEffect: fn => runEffects.push(fn),
    // Simulate a server-scoped seed whose conversationId matches 'conv-a' yet contains an unscoped legacy record
    externalWorkers: () => ({
      conversationId: 'conv-a',
      active: [],
      recent: legacyCleared ? [workerA] : [workerA, workerLegacy],
      totalActiveCount: 0,
      totalRecentCount: legacyCleared ? 1 : 2
    }),
    externalWorkerDetail: id => (id === workerA.sessionId ? workerA : id === workerLegacy.sessionId ? workerLegacy : null),
    getExternalWorkerStatus: async opts => {
      const cid = String(opts?.conversationId || '').trim();
      const recent = legacyCleared ? [workerA] : [workerA, workerLegacy];
      return cid
        ? { ok: true, conversationId: cid, active: [], recent, totalActiveCount: 0, totalRecentCount: recent.length }
        : { ok: true, active: [], recent, totalActiveCount: 0, totalRecentCount: recent.length };
    },
    clearExternalWorkers: async opts => {
      clearCalls.push(opts ? { ...opts } : {});
      if (!opts?.conversationId) legacyCleared = true;
      return { ok: true, clearedCount: 1, active: [], recent: [] };
    }
  });

  // Finished unattributed history stays out of conversation-scoped Overview, while remaining visible & clearable in DockedSubagentPane.
  const ovTree = ui.renderOverviewExternalWorkers();
  assert.ok(ui.find(ovTree, 'agy-external-worker-row-sub_scoped_a'));
  assert.equal(ui.find(ovTree, 'agy-external-overview-unattributed'), null);

  let dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_legacy_unscoped', conversationId: 'conv-a' });
  const scopedSide = ui.find(dockedTree, 'agy-subws-sidebar');
  assert.ok(ui.find(scopedSide, 'agy-subws-side-row-sub_scoped_a'));
  const unattrGroup = ui.find(scopedSide, 'agy-subws-group-unattributed');
  assert.ok(ui.find(unattrGroup, 'agy-subws-side-row-sub_legacy_unscoped'));
  const clearUnattrBtn = ui.find(unattrGroup, 'agy-subws-clear-unattributed');
  assert.ok(clearUnattrBtn, 'Unattributed group exposes Clear unattributed action');
  assert.equal(ui.collectText(ui.find(dockedTree, 'agy-subws-prompt-0')), 'Legacy prompt');

  // 2. Switching to "全部会话" shows legacy unscoped record cleanly alongside conv-a
  ui.find(scopedSide, 'agy-subws-scope-all').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_legacy_unscoped', conversationId: 'conv-a' });
  const allSide = ui.find(dockedTree, 'agy-subws-sidebar');
  assert.ok(ui.find(allSide, 'agy-subws-side-row-sub_scoped_a'));
  assert.ok(ui.find(allSide, 'agy-subws-side-row-sub_legacy_unscoped'));
  assert.equal(ui.collectText(ui.find(dockedTree, 'agy-subws-prompt-0')), 'Legacy prompt');

  // 3. Switching back to scoped view and clicking "清空未归属" clears only finished unattributed entries without touching conv-a workers.
  ui.find(allSide, 'agy-subws-scope-session').props.onClick();
  dockedTree = ui.renderDockedSubagentPane({ initialSessionId: 'sub_legacy_unscoped', conversationId: 'conv-a' });
  const scopedAgain = ui.find(dockedTree, 'agy-subws-sidebar');
  ui.find(ui.find(scopedAgain, 'agy-subws-group-unattributed'), 'agy-subws-clear-unattributed').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(clearCalls.at(-1), { unattributedOnly: true });
  const afterUnattrClear = ui.renderDockedSubagentPane({ initialSessionId: 'sub_scoped_a', conversationId: 'conv-a' });
  const sideAfterUnattr = ui.find(afterUnattrClear, 'agy-subws-sidebar');
  assert.ok(ui.find(sideAfterUnattr, 'agy-subws-side-row-sub_scoped_a'));
  assert.equal(ui.find(sideAfterUnattr, 'agy-subws-group-unattributed'), null);

  // 4. Clearing remaining completed worker in conv-a sends conversation-scoped clear request.
  ui.find(sideAfterUnattr, 'agy-subws-clear').props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(clearCalls.at(-1), { conversationId: 'conv-a' });
});

test('Search inputs match native pill styling without inner focus outlines', () => {
  const src = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(src, /\.pt-search\{[^}]*border-radius:9999px/);
  assert.match(src, /\.pt-search input,\.pt-search input:focus,\.pt-search input:focus-visible,\.pt-search input:active[^{]*\{[^}]*outline:0 none!important[^}]*box-shadow:none!important/);
  assert.match(src, /@layer theme\s*\{[^}]*\.pt-search input:focus-visible[^}]*outline:0 none!important/);
});

test('Issue #553: subagent composer textarea focus ring is suppressed inside the host theme layer', () => {
  const src = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  // Unlayered !important loses to !important declared inside @layer, so the host focus ring
  // must be overridden from the same layer for the inner textarea.
  assert.match(src, /@layer theme\s*\{[^}]*\.pt-subws-input:focus-visible[^}]*outline:0 none!important[^}]*box-shadow:none!important/);
  assert.match(src, /\.pt-subws-composer:focus-within/);
});

test('Settings section heading shows compact reset icon only when modified and resets only that section', () => {
  const changes = [];
  const ui = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: false,
    betaActivityTranslate: false,
    composerWorkingBeam: false
  }, {
    onChange: patch => changes.push(patch)
  });
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();
  // Clean default section hides the reset icon button
  assert.equal(ui.find(tree, 'agy-section-reset-beta-translate'), null);

  // Modify a setting in Translation AND an unrelated setting in Beams
  const uiDirty = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    composerWorkingBeam: true
  }, {
    defaults: {
      enabled: true,
      language: 'zh-CN',
      betaThinkingTranslate: false,
      betaActivityTranslate: false,
      composerWorkingBeam: false
    },
    onChange: patch => changes.push(patch)
  });
  tree = uiDirty.renderSettings();
  uiDirty.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = uiDirty.renderSettings();
  const resetBtn = uiDirty.find(tree, 'agy-section-reset-beta-translate');
  assert.ok(resetBtn, 'modified section must expose compact reset icon button in VP headerRight');
  assert.equal(uiDirty.collectText(resetBtn).trim(), '', 'reset control must be icon-only without text');
  resetBtn.props.onClick();
  assert.equal(changes.length, 1);
  assert.equal(changes[0].betaThinkingTranslate, false);
  assert.equal(Object.hasOwn(changes[0], 'composerWorkingBeam'), false, 'must NOT reset settings from other sections');
});

test('AddAccountModal supports manual OAuth authorization code fallback login, Enter guard, retry errors, and capability gating (#195)', async () => {
  const loopbackUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=agy&redirect_uri=http%3A%2F%2Flocalhost%3A43123%2Fauth%2Fcallback';
  const authCodeUrl = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=agy&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback';
  const accountsData = {
    activeId: 'acct-a',
    vaultSupported: true,
    accounts: [{ id: 'acct-a', email: 'alpha@example.com', name: 'Alpha', hasCredential: true, disabled: false, groups: [] }]
  };

  // 1. When canSwitchToAuthCode is false, toggle and auth-code panel stay hidden
  const legacyUi = createPanelHarness(accountsData, { enabled: true, multiAccount: true, language: 'zh-CN' }, {
    loginSession: () => ({ active: true, authUrl: loopbackUrl, mode: 'loopback', canSwitchToAuthCode: false }),
    startAddAccountImpl: () => new Promise(() => {})
  });
  let legacyTree = legacyUi.renderQuotas();
  legacyUi.find(legacyTree, 'agy-add-account').props.onClick();
  legacyTree = legacyUi.renderQuotas();
  legacyUi.findAll(legacyUi.find(legacyTree, 'agy-add-account-dialog'), n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  legacyTree = legacyUi.renderQuotas();
  assert.ok(legacyUi.find(legacyTree, 'agy-add-account-oauth-box'));
  assert.equal(legacyUi.find(legacyTree, 'agy-add-account-switch-auth-code'), null);
  assert.equal(legacyUi.find(legacyTree, 'agy-add-account-auth-code-panel'), null);

  // 2. Full auth-code switch, SSH-safe openBrowser=false, window.open, Enter guard, retryError, and accepted flow
  let currentSession = { active: true, authUrl: loopbackUrl, mode: 'loopback', canSwitchToAuthCode: true };
  let startAddCalls = 0;
  let resolveAdd = null;
  let failNextSwitch = true;
  const switchArgs = [];
  const submittedCodes = [];
  const openedWindows = [];
  const copied = [];

  const ui = createPanelHarness(accountsData, { enabled: true, multiAccount: true, language: 'zh-CN' }, {
    window: {
      addEventListener() {},
      removeEventListener() {},
      open: (url, target, features) => openedWindows.push({ url, target, features })
    },
    onClipboardWrite: text => copied.push(text),
    loginSession: () => currentSession,
    startAddAccountImpl: alias => {
      startAddCalls++;
      return new Promise(resolve => { resolveAdd = val => resolve({ ok: true, alias, ...val }); });
    },
    switchLoginToAuthCode: async opts => {
      switchArgs.push({ ...opts });
      if (failNextSwitch) {
        failNextSwitch = false;
        throw new Error('Switch temporarily unavailable');
      }
      currentSession = { active: true, authUrl: authCodeUrl, mode: 'authCode', canSwitchToAuthCode: true };
      return currentSession;
    },
    submitLoginAuthCode: async raw => {
      submittedCodes.push(raw);
      if (raw === 'bad-code') {
        return { accepted: false, retryError: 'Invalid authorization code' };
      }
      return { accepted: true, retryError: '' };
    }
  });

  let tree = ui.renderQuotas();
  ui.find(tree, 'agy-add-account').props.onClick();
  tree = ui.renderQuotas();
  const dialog = ui.find(tree, 'agy-add-account-dialog');
  ui.find(dialog, 'agy-add-account-alias').props.onChange({ target: { value: 'WSL2 账号' } });
  ui.findAll(dialog, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  assert.equal(startAddCalls, 1);

  // Loopback mode shows switch button
  tree = ui.renderQuotas();
  const switchBtn = ui.find(tree, 'agy-add-account-switch-auth-code');
  assert.ok(switchBtn);
  assert.ok(ui.collectText(switchBtn).includes('改用授权码登录'));
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-panel'), null);

  // First click surfaces switch error without entering authCode mode
  switchBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderQuotas();
  assert.deepEqual(switchArgs, [{ openBrowser: false }]);
  assert.equal(ui.collectText(ui.find(tree, 'agy-add-account-switch-error')), 'Switch temporarily unavailable');
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-panel'), null);

  // Second click switches to authCode mode with openBrowser: false
  ui.find(tree, 'agy-add-account-switch-auth-code').props.onClick();
  await new Promise(r => setImmediate(r));
  tree = ui.renderQuotas();
  assert.deepEqual(switchArgs, [{ openBrowser: false }, { openBrowser: false }]);
  assert.equal(ui.find(tree, 'agy-add-account-switch-auth-code'), null);
  assert.equal(ui.collectText(ui.find(tree, 'agy-add-account-oauth-url')), authCodeUrl);

  // Open auth page uses window.open with noopener,noreferrer and Copy auth link copies updated URL
  const openBtn = ui.find(tree, 'agy-add-account-open-url');
  const copyBtn = ui.find(tree, 'agy-add-account-copy-url');
  assert.ok(openBtn);
  assert.ok(copyBtn);
  assert.ok(ui.collectText(openBtn).includes('打开授权页'));
  assert.ok(ui.collectText(copyBtn).includes('复制授权链接'));
  openBtn.props.onClick();
  copyBtn.props.onClick();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(openedWindows, [{ url: authCodeUrl, target: '_blank', features: 'noopener,noreferrer' }]);
  assert.deepEqual(copied, [authCodeUrl]);

  // Auth code panel renders input + disabled submit while empty
  const panel = ui.find(tree, 'agy-add-account-auth-code-panel');
  assert.ok(panel);
  const codeInput = ui.find(panel, 'agy-add-account-auth-code-input');
  const codeSubmit = ui.find(panel, 'agy-add-account-auth-code-submit');
  assert.equal(codeInput.props.autoComplete, 'off');
  assert.equal(codeInput.props.spellCheck, false);
  assert.equal(codeSubmit.props.disabled, true);

  // Pressing Enter on empty input prevents outer form re-submission and skips RPC
  let preventedEmpty = false, stoppedEmpty = false;
  codeInput.props.onKeyDown({
    key: 'Enter',
    preventDefault() { preventedEmpty = true; },
    stopPropagation() { stoppedEmpty = true; }
  });
  await new Promise(r => setImmediate(r));
  assert.equal(preventedEmpty, true);
  assert.equal(stoppedEmpty, true);
  assert.equal(startAddCalls, 1);
  assert.equal(submittedCodes.length, 0);

  // Enter bad code and press Enter -> prevents outer form submit, calls submitLoginAuthCode, shows inline retryError
  codeInput.props.onChange({ target: { value: '  bad-code  ' } });
  tree = ui.renderQuotas();
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-submit').props.disabled, false);
  let preventedBad = false, stoppedBad = false;
  ui.find(tree, 'agy-add-account-auth-code-input').props.onKeyDown({
    key: 'Enter',
    preventDefault() { preventedBad = true; },
    stopPropagation() { stoppedBad = true; }
  });
  // Even if outer form onSubmit were invoked while busy, outer form guard also blocks duplicate startAddAccount
  ui.findAll(ui.find(tree, 'agy-add-account-dialog'), n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  await new Promise(r => setImmediate(r));
  assert.equal(preventedBad, true);
  assert.equal(stoppedBad, true);
  assert.equal(startAddCalls, 1);
  assert.deepEqual(submittedCodes, ['bad-code']);

  tree = ui.renderQuotas();
  const errAlert = ui.find(tree, 'agy-add-account-auth-code-error');
  assert.ok(errAlert);
  assert.equal(ui.collectText(errAlert), 'Invalid authorization code');

  // Typing valid callback URL clears inline error; clicking submit shows pending verification state until startAddAccount finishes
  const fullCallback = 'https://antigravity.google/oauth-callback?code=4%2F0AeanS0good&scope=email';
  ui.find(tree, 'agy-add-account-auth-code-input').props.onChange({ target: { value: fullCallback } });
  tree = ui.renderQuotas();
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-error'), null);
  ui.find(tree, 'agy-add-account-auth-code-submit').props.onClick();
  await new Promise(r => setImmediate(r));

  tree = ui.renderQuotas();
  assert.deepEqual(submittedCodes, ['bad-code', fullCallback]);
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-error'), null);
  const pendingMsg = ui.find(tree, 'agy-add-account-auth-code-pending');
  assert.ok(pendingMsg);
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-input').props.disabled, true);
  assert.equal(ui.find(tree, 'agy-add-account-auth-code-submit').props.disabled, true);
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(ui.find(tree, 'agy-add-account-dialog')).includes(forbidden), false);
  }

  // Resolve outer startAddAccount -> modal closes cleanly
  resolveAdd({ manualRestartRequired: true });
  await new Promise(r => setImmediate(r));
  tree = ui.renderQuotas();
  assert.equal(ui.find(tree, 'agy-add-account-dialog'), null);
});

test('Issue #208 CLI source badges/filters/search & includeCliUsage toggle and hardened PR #196 Settings & model assignment UI', async () => {
  const now = Date.now();
  const changes = [];
  const mixedDash = {
    activeAccountEmail: 'alice@example.com',
    requests: [
      { id: 'req-app-1', source: 'app', accountEmail: 'alice@example.com', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: now - 1000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, costUsd: 0.04 },
      { id: 'req-cli-1', source: 'cli', accountEmail: 'alice@example.com', model: 'Claude Sonnet 4.6', status: 'success', timestampMs: now - 2000, inputTokens: 500, cacheReadTokens: 0, outputTokens: 100, costUsd: 0.02 }
    ],
    errors: [
      { id: 'err-cli-1', source: 'cli', accountEmail: 'alice@example.com', model: 'Claude Sonnet 4.6', error: 'Rate limit exceeded', timestampMs: now - 1500 }
    ]
  };
  const appOnlyDash = {
    activeAccountEmail: 'alice@example.com',
    requests: [
      { id: 'req-only-app', source: 'app', accountEmail: 'alice@example.com', model: 'Gemini 4 Carbon (High)', status: 'success', timestampMs: now - 1000, inputTokens: 200, cacheReadTokens: 0, outputTokens: 50, costUsd: 0.01 }
    ],
    errors: []
  };

  const providers = [
    { id: 'prov_enh', name: 'Enhance Gateway', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', models: ['gpt-5.4-mini'] }
  ];
  const pendingEffects = [];
  const flushEffects = () => { for (const fn of pendingEffects.splice(0)) fn(); };
  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      overviewRange: 'all',
      includeCliUsage: true,
      betaPromptEnhance: false,
      betaPromptEnhanceContext: true,
      betaPromptEnhanceHistory: false,
      betaPromptEnhanceGlobalRules: false,
      betaPromptEnhanceInstructions: '',
      betaAiModel: '',
      betaAiEnhanceModel: ''
    },
    {
      useEffect: fn => pendingEffects.push(fn),
      onChange: patch => changes.push(patch),
      betaProviders: () => providers,
      betaProvidersList: async () => ({ ok: true, providers })
    }
  );

  // App-only requests omit both source controls.
  const appOnlyTree = ui.renderEventTable(appOnlyDash, false);
  assert.equal(ui.find(appOnlyTree, 'agy-source-filter'), null);
  assert.equal(ui.find(appOnlyTree, 'agy-request-source-badge'), null);

  // 2. Mixed App + CLI dataset: renders App & CLI pills, source filter selector, and search matching 'cli' / 'app'
  let reqTree = ui.renderEventTable(mixedDash, false);
  assert.ok(ui.find(reqTree, 'agy-source-filter'));
  let badges = ui.findAll(reqTree, n => n.props?.['data-testid'] === 'agy-request-source-badge');
  assert.deepEqual(badges.map(b => [b.props['data-source'], ui.collectText(b)]), [['app', 'App'], ['cli', 'CLI']]);

  // Filter by CLI only
  ui.find(reqTree, 'agy-source-filter-cli').props.onClick();
  reqTree = ui.renderEventTable(mixedDash, false);
  badges = ui.findAll(reqTree, n => n.props?.['data-testid'] === 'agy-request-source-badge');
  assert.equal(badges.length, 1);
  assert.equal(badges[0].props['data-source'], 'cli');

  // Filter by App + search 'cli' -> empty state -> Clear filter resets source filter & query
  ui.find(reqTree, 'agy-source-filter-app').props.onClick();
  reqTree = ui.renderEventTable(mixedDash, false);
  const searchInput = ui.findAll(reqTree, n => n.type === 'input' && n.props?.type === 'search')[0];
  searchInput.props.onChange({ target: { value: 'cli' } });
  reqTree = ui.renderEventTable(mixedDash, false);
  assert.ok(ui.find(reqTree, 'agy-events-empty'));
  ui.find(reqTree, 'agy-events-clear-filter').props.onClick();
  reqTree = ui.renderEventTable(mixedDash, false);
  assert.equal(ui.find(reqTree, 'agy-events-empty'), null);
  assert.equal(ui.findAll(reqTree, n => n.props?.['data-testid'] === 'agy-request-source-badge').length, 2);

  // Search box matches 'cli' directly when source filter is 'all'
  ui.findAll(reqTree, n => n.type === 'input' && n.props?.type === 'search')[0].props.onChange({ target: { value: 'CLI' } });
  reqTree = ui.renderEventTable(mixedDash, false);
  badges = ui.findAll(reqTree, n => n.props?.['data-testid'] === 'agy-request-source-badge');
  assert.equal(badges.length, 1);
  assert.equal(badges[0].props['data-source'], 'cli');

  // Errors table also shows CLI source badge and source filter
  const errTree = ui.renderEventTable(mixedDash, true);
  assert.ok(ui.find(errTree, 'agy-source-filter'));
  const errBadges = ui.findAll(errTree, n => n.props?.['data-testid'] === 'agy-request-source-badge');
  assert.equal(errBadges.length, 1);
  assert.equal(errBadges[0].props['data-source'], 'cli');

  // Overview shows agy-overview-source-filter when CLI requests exist and scopes summary metrics
  let ovTree = ui.renderOverview(mixedDash);
  assert.ok(ui.find(ovTree, 'agy-overview-source-filter'));
  ui.find(ovTree, 'agy-overview-source-filter-cli').props.onClick();
  ovTree = ui.renderOverview(mixedDash);
  assert.ok(ui.collectText(ovTree).includes('claude-sonnet-4-6'));
  assert.equal(ui.collectText(ovTree).includes('gemini-carbon'), false);

  // 3. Settings -> Stats & Chat: includeCliUsage toggle
  let settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-settings-cat-features').props.onClick();
  settingsTree = ui.renderSettings();
  const cliRow = ui.find(settingsTree, 'agy-setting-row-includeCliUsage');
  assert.ok(cliRow);
  assert.ok(ui.collectText(cliRow).includes('合并统计 Antigravity CLI 用量'));
  assert.equal(ui.find(settingsTree, 'agy-setting-includeCliUsage').props.checked, true);
  ui.find(settingsTree, 'agy-setting-includeCliUsage').props.onCheckedChange(false);
  assert.deepEqual({ ...changes.at(-1) }, { includeCliUsage: false });

  // 4. Settings -> Advanced (Beta): hardened PR #196 prompt enhancer controls & nested history toggle + model assignment
  ui.find(settingsTree, 'agy-settings-cat-beta').props.onClick();
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhance'));
  assert.equal(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceOptions'), null, 'Prompt enhancer sub-options hidden when OFF');

  ui.find(settingsTree, 'agy-setting-betaPromptEnhance').props.onCheckedChange(true);
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceOptions'));
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceContext'));
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceHistory'), 'History toggle shown when context is ON');
  assert.equal(ui.find(settingsTree, 'agy-setting-betaPromptEnhanceHistory').props.checked, false);
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceGlobalRules'));
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceInstructions'));

  // Disabling workspace context hides the nested history toggle
  ui.find(settingsTree, 'agy-setting-betaPromptEnhanceContext').props.onCheckedChange(false);
  settingsTree = ui.renderSettings();
  assert.equal(ui.find(settingsTree, 'agy-setting-row-betaPromptEnhanceHistory'), null, 'History toggle gated under workspace context');
  ui.find(settingsTree, 'agy-setting-betaPromptEnhanceContext').props.onCheckedChange(true);
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-setting-betaPromptEnhanceHistory').props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { betaPromptEnhanceHistory: true });

  // Custom instructions textarea + save button
  const instrTextarea = ui.find(settingsTree, 'agy-setting-betaPromptEnhanceInstructions');
  instrTextarea.props.onChange({ target: { value: 'Keep code identifiers in English' } });
  settingsTree = ui.renderSettings();
  const saveInstrBtn = ui.find(settingsTree, 'agy-setting-betaPromptEnhanceInstructions-save');
  assert.equal(saveInstrBtn.props.disabled, false);
  saveInstrBtn.props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaPromptEnhanceInstructions: 'Keep code identifiers in English' });

  // Model assignment selector for betaAiEnhanceModel
  flushEffects();
  await new Promise(r => setImmediate(r));
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-setting-row-betaAiEnhanceModel'));
  ui.find(settingsTree, 'agy-model-assign-trigger-enhance').props.onClick();
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-model-assign-follow-enhance'));
  const enhModelItem = ui.findAll(settingsTree, n => n.props?.['data-testid'] === 'agy-model-assign-option-enhance' && n.props?.['data-model-ref'] === 'prov_enh::gpt-5.4-mini')[0];
  assert.ok(enhModelItem);
  enhModelItem.props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaAiEnhanceModel: 'prov_enh::gpt-5.4-mini' });
  settingsTree = ui.renderSettings();
  assert.ok(ui.find(settingsTree, 'agy-model-assign-picker-enhance'));
  ui.find(settingsTree, 'agy-ext-picker-rail-auto').props.onClick();
  settingsTree = ui.renderSettings();
  ui.find(settingsTree, 'agy-model-assign-follow-enhance').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaAiEnhanceModel: '' });

  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(settingsTree).includes(forbidden), false);
  }
});

test('a model setting opened directly through search loads the shared provider catalog', async () => {
  const effects = [];
  let catalogLoads = 0;
  const provider = { id: 'relay', name: 'Relay', protocol: 'openai', models: ['example-model'] };
  const ui = createPanelHarness(null, { language: 'en', betaThinkingEngine: 'ai' }, {
    useEffect: (fn, deps) => {
      if (deps?.[0] === true && String(fn).includes('providerLoad')) effects.push(fn);
    },
    betaProvidersList: async () => {
      catalogLoads++;
      return { ok: true, providers: [provider] };
    }
  });
  const general = ui.renderSettings();
  assert.equal(catalogLoads, 0);
  ui.find(general, 'agy-settings-search').props.onChange({ target: { value: 'Translation model' } });
  ui.renderSettings();
  effects.splice(0).forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  const results = ui.renderSettings();
  assert.equal(catalogLoads, 1);
  assert.equal(ui.find(results, 'agy-ai-providers-section'), null);
  ui.find(results, 'agy-model-assign-trigger-translate').props.onClick();
  const picker = ui.find(ui.renderSettings(), 'agy-model-assign-picker-translate');
  assert.equal(ui.find(picker, 'agy-model-assign-option-translate').props['data-model-ref'], 'relay::example-model');
});

test('Safety request and error events display estimates and stay scoped to their local device', () => {
  const ui = createPanelHarness(null, { language: 'en', overviewRange: 'all', includeSafetyMonitor: true });
  const localDevice = { deviceId: 'local', deviceName: 'Desktop', isLocal: true };
  const remoteDevice = { deviceId: 'peer', deviceName: 'Peer' };
  const safety = {
    id: 'safety-1', timestampMs: Date.now() - 1000, model: 'sir_flash_lite', source: 'safety',
    estimated: true, inputTokens: 101, outputTokens: 0, cacheReadTokens: 0, costUsd: 0,
    safetyStage: 'stage2', safetyReason: 'unsupported_tool', safetyTool: 'example_tool', trajectoryLength: 402,
    status: 'error', error: 'RESOURCE_EXHAUSTED (429)', ...localDevice
  };
  const app = { id: 'peer-1', timestampMs: safety.timestampMs, model: 'peer-model', inputTokens: 20, status: 'success', ...remoteDevice };
  const dashboard = { requests: [safety, app], errors: [safety], localDevice, devices: [localDevice, remoteDevice] };
  const requestTree = ui.renderEventTable(dashboard);
  assert.equal(ui.collectText(ui.find(requestTree, 'agy-request-source-badge')), 'Safety');
  assert.equal(ui.collectText(ui.find(requestTree, 'agy-estimated-tokens')), 'est.');
  assert.match(ui.collectText(ui.find(requestTree, 'agy-safety-event-details')), /Stage 2.*unsupported_tool.*example_tool.*402/);
  ui.find(requestTree, 'agy-source-filter-safety').props.onClick();
  assert.doesNotMatch(ui.collectText(ui.find(ui.renderEventTable(dashboard), 'agy-requests-table')), /peer-model/);
  const errors = ui.renderEventTable(dashboard, true);
  assert.equal(ui.collectText(ui.find(errors, 'agy-request-source-badge')), 'Safety');
  assert.ok(ui.find(errors, 'agy-source-filter-safety'));
  assert.match(ui.collectText(ui.find(errors, 'agy-errors-table')), /RESOURCE_EXHAUSTED \(429\)/);

  let overview = ui.renderOverview(dashboard);
  assert.equal(ui.find(overview, 'agy-safety-monitor'), null);
  assert.ok(ui.find(overview, 'agy-estimated-tokens'));
  assert.ok(ui.find(overview, 'agy-overview-source-filter-safety'));
  ui.find(overview, 'agy-overview-device-filter-peer').props.onClick();
  overview = ui.renderOverview(dashboard);
  assert.equal(ui.find(overview, 'agy-estimated-tokens'), null);
  ui.find(ui.renderEventTable(dashboard), 'agy-device-filter-peer').props.onClick();
  assert.equal(ui.find(ui.renderEventTable(dashboard), 'agy-estimated-tokens'), null);

  const empty = { requests: [], errors: [] };
  assert.ok(ui.find(ui.renderEventTable(empty), 'agy-source-filter-safety'));
  ui.setOptions({ includeSafetyMonitor: false });
  assert.equal(ui.find(ui.renderEventTable(empty), 'agy-source-filter-safety'), null);
});

test('Issue #218 / PR #219: autoCollapseMcpTools renders subordinate autoCollapseMcpMode selector when enabled', () => {
  const changes = [];
  let opts = {
    enabled: true,
    language: 'zh-CN',
    autoExpandThinking: false,
    autoCollapseMcpTools: false,
    autoCollapseMcpMode: 'done'
  };
  const ui = createPanelHarness(null, opts, {
    onChange: patch => {
      changes.push(patch);
      opts = { ...opts, ...patch };
    }
  });

  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-features').props.onClick();
  tree = ui.renderSettings();

  assert.ok(ui.find(tree, 'agy-setting-row-autoExpandThinking'));
  assert.ok(ui.find(tree, 'agy-setting-row-autoCollapseMcpTools'));
  assert.equal(ui.find(tree, 'agy-setting-row-autoCollapseMcpMode'), null, 'subordinate mode drawer hidden when OFF');

  ui.find(tree, 'agy-setting-autoCollapseMcpTools').props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { autoCollapseMcpTools: true });
  tree = ui.renderSettings();

  assert.ok(ui.find(tree, 'agy-setting-row-autoCollapseMcpMode'), 'subordinate mode drawer visible when ON');
  const doneItem = ui.find(tree, 'agy-setting-autoCollapseMcpMode-done');
  const alwaysItem = ui.find(tree, 'agy-setting-autoCollapseMcpMode-always');
  assert.ok(doneItem && alwaysItem);
  assert.equal(ui.collectText(doneItem).trim(), '完成后自动收起');
  assert.equal(ui.collectText(alwaysItem).trim(), '默认立即收起');

  alwaysItem.props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { autoCollapseMcpMode: 'always' });
  doneItem.props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { autoCollapseMcpMode: 'done' });

  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(tree).includes(forbidden), false);
  }
});

test('macOS animation FPS is selectable from Motion & sidebar', () => {
  const changes = [];
  const ui = createPanelHarness(null, { animationFps: 30 }, {
    platform: 'darwin',
    motion: { fpsOptions: [15, 24, 30, 45, 60, 0] },
    onChange: patch => changes.push(patch),
  });
  let tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-row-animationFps'), null);
  ui.find(tree, 'agy-settings-cat-beams').props.onClick();
  tree = ui.renderSettings();
  const row = ui.find(tree, 'agy-setting-row-animationFps');
  assert.equal(row.props.label, '动画帧率');
  assert.equal(row.props.description, '状态动画和 3D 小球');
  assert.equal(row.props.rightElement.props.testId, 'agy-setting-animationFps');
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-animationFps')).trim(), '30 FPS');
  assert.ok(ui.find(tree, 'agy-setting-animationFps-30').props.selected);
  ui.find(tree, 'agy-setting-animationFps-45').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-animationFps')).trim(), '45 FPS');
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-animationFps-0')).trim(), '跟随屏幕');
  ui.find(tree, 'agy-setting-animationFps-0').props.onClick();
  assert.deepEqual(JSON.parse(JSON.stringify(changes)), [{ animationFps: 45 }, { animationFps: 0 }]);

  const other = createPanelHarness(null, { animationFps: 30 }, { platform: 'win32' });
  other.find(other.renderSettings(), 'agy-settings-cat-beams').props.onClick();
  assert.equal(other.find(other.renderSettings(), 'agy-setting-row-animationFps'), null);
});

test('Issue #225: unified Settings typography keeps sub-settings and slider labels at 13px/400 (never heavier than native UP rows) with clean spacing and zero raw numeric font-weight', () => {
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  const styleStart = panelsSrc.indexOf('style.textContent=`');
  const styleEnd = panelsSrc.indexOf('`;document.head.append(style);', styleStart);
  assert.ok(styleStart > 0 && styleEnd > styleStart, 'Expected panel CSS block');
  const css = panelsSrc.slice(styleStart, styleEnd);

  const extractRule = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`(?:^|[}\\n\\s])${escaped}\\{([^}]*)\\}`));
    assert.ok(match, `Expected CSS rule for ${selector}`);
    return match[1];
  };

  // Page title & section headings scale
  const h1Rule = extractRule('.pt-header h1');
  assert.match(h1Rule, /font-size:20px/);
  assert.match(h1Rule, /font-weight:var\(--agy-fw-semibold,600\)/);
  assert.match(h1Rule, /line-height:1\.25/);

  const pageSecRule = extractRule('.pt-page h3,.pt-section-title');
  assert.match(pageSecRule, /font-size:15px/);
  assert.match(pageSecRule, /font-weight:var\(--agy-fw-semibold,600\)!important/);
  assert.match(pageSecRule, /line-height:1\.35/);

  const qpSecRule = extractRule('.pt-qp h3,.pt-qp .pt-section-title');
  assert.match(qpSecRule, /font-size:14px/);
  assert.match(qpSecRule, /font-weight:var\(--agy-fw-semibold,600\)!important/);
  assert.match(qpSecRule, /line-height:1\.35/);

  // Sub-settings, proxy/sync/modal field labels, and slider labels MUST use 13px / var(--agy-fw-normal,400) / line-height:1.45 / var(--foreground)
  for (const sel of ['.pt-bubble-title', '.pt-proxy-field-label', '.pt-bubble-strength-label']) {
    const rule = extractRule(sel);
    assert.match(rule, /font-size:13px/, `${sel} must be 13px`);
    assert.match(rule, /font-weight:var\(--agy-fw-normal,400\)/, `${sel} must use --agy-fw-normal,400`);
    assert.doesNotMatch(rule, /agy-fw-(?:medium|semibold|bold)|(?:500|600|700)/, `${sel} must never be heavier than native UP rows`);
    assert.match(rule, /line-height:1\.45/, `${sel} must use line-height:1.45`);
    assert.match(rule, /color:var\(--foreground\)/, `${sel} must use var(--foreground)`);
  }

  // Descriptions & meta spacing inside sub-drawers / proxy panels
  const metaRule = extractRule('.pt-bubble-meta');
  assert.match(metaRule, /gap:4px/);

  const descRule = extractRule('.pt-bubble-panel .pt-muted,.pt-bubble-meta .pt-muted,.pt-proxy-fields .pt-muted');
  assert.match(descRule, /font-size:12px/);
  assert.match(descRule, /font-weight:var\(--agy-fw-normal,400\)/);
  assert.match(descRule, /line-height:1\.5/);
  assert.match(descRule, /color:var\(--muted-foreground\)/);

  // Slider sub-row divider keeps full 10px top spacing and selected chips never outweigh sibling sub-row labels
  assert.match(extractRule('.pt-bubble-strength-row.pt-beam-subrow'), /padding-top:10px/);
  assert.doesNotMatch(extractRule('.pt-bubble-pill[aria-pressed=true]'), /font-weight:var\(--agy-fw-(?:medium|semibold|bold)/);

  // Card headings, provider/account names, table headers, modal titles, and strong tags follow unified weights with zero raw numeric font-weight
  assert.match(extractRule('.pt-card-head h2'), /font-size:14px;font-weight:var\(--agy-fw-medium,500\);line-height:1\.35/);
  assert.match(extractRule('.pt-provider-name'), /font-size:14px;font-weight:var\(--agy-fw-medium,500\);line-height:1\.4/);
  assert.match(extractRule('.pt-acct-cell-name'), /font-weight:var\(--agy-fw-medium,500\);font-size:13px;line-height:1\.4/);
  assert.match(extractRule('.pt-acct-table th'), /font-size:12px;color:var\(--muted-foreground\);font-weight:var\(--agy-fw-normal,400\)/);
  assert.match(extractRule('.pt-acct-chip-meta strong'), /font-weight:var\(--agy-fw-medium,500\)/);
  assert.match(extractRule('.pt-provider-modal-title'), /font-size:15px;font-weight:var\(--agy-fw-semibold,600\);line-height:1\.35/);
  assert.match(extractRule('.pt-perm-title'), /font-size:13px;line-height:1\.4;font-weight:var\(--agy-fw-medium,500\)/);

  // Zero raw numeric font-weight declarations and zero forbidden separator dots
  assert.equal(/font-weight\s*:\s*(?:100|200|300|400|500|600|700|800|900)(?=[;}!])/.test(panelsSrc), false);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(panelsSrc), false);

  // Render Settings with bubble, beam, and proxy panels active to confirm live JSX classes align with unified rules
  const ui = createPanelHarness(null, {
    enabled: true,
    language: 'zh-CN',
    userBubbleTint: true,
    composerWorkingBeam: true,
    proxyEnabled: true
  });
  let tree = ui.renderSettings();
  const bubblePanel = ui.find(tree, 'agy-setting-row-userBubbleColor');
  assert.ok(bubblePanel);
  assert.equal(ui.findAll(bubblePanel, n => n.props?.className === 'pt-bubble-title').length, 1);
  assert.equal(ui.findAll(bubblePanel, n => n.props?.className === 'pt-bubble-strength-label').length, 1);

  ui.find(tree, 'agy-settings-cat-accounts').props.onClick();
  tree = ui.renderSettings();
  assert.ok(ui.findAll(tree, n => n.props?.className === 'pt-proxy-field-label').length >= 2);
});

test('createAccountsStore preserves availableModels across reload for auto-switch capability filtering', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-models-'));
  try {
    const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
    const store1 = createAccountsStore(dir, { vault });
    store1.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      availableModels: ['Gemini 4 Carbon (High)', 'Claude Opus 5.5', 'Gemini 4 Carbon (High)']
    });

    // Reload from disk via a fresh store instance
    const store2 = createAccountsStore(dir, { vault });
    const listed = store2.list();
    assert.equal(listed.accounts.length, 1);
    assert.deepEqual(listed.accounts[0].availableModels, ['Gemini 4 Carbon (High)', 'Claude Opus 5.5']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #250: resolveModelQuotaGroup, strict target group matching, and autoSwitchQuotaGroup ranking work across any/active/gemini/claude', async () => {
  const { rankAutoSwitchCandidates } = await import('../lib/account-helpers.mjs');
  const now = 1_700_000_000_000;

  // 1. resolveModelQuotaGroup maps Gemini, Claude/GPT/OpenAI/3p, and Argon accurately
  assert.equal(resolveModelQuotaGroup('Gemini 4 Neon (High)'), 'gemini');
  assert.equal(resolveModelQuotaGroup('Orchestrator (Gemini 4 Carbon)'), 'gemini');
  assert.equal(resolveModelQuotaGroup('Orchestrator'), 'gemini');
  assert.equal(resolveModelQuotaGroup('Claude Opus 5.5'), 'claude');
  assert.equal(resolveModelQuotaGroup('Orchestrator (Claude Sonnet 4.6)'), 'claude');
  assert.equal(resolveModelQuotaGroup('GPT-5.4'), 'claude');
  assert.equal(resolveModelQuotaGroup('OpenAI o3'), 'claude');
  assert.equal(resolveModelQuotaGroup('3p-5h'), 'claude');
  assert.equal(resolveModelQuotaGroup('Gemini 4 Argon'), 'argon');
  assert.equal(resolveModelQuotaGroup('Gemini 4 Argon', [{ displayName: 'Gemini Models' }, { displayName: 'Gemini 4 Argon' }]), 'argon');
  assert.equal(resolveModelQuotaGroup('Gemini 4 Argon', [{ displayName: 'Gemini Models' }, { displayName: 'Claude and GPT models' }]), 'gemini');
  assert.equal(resolveModelQuotaGroup(''), '');
  assert.equal(resolveModelQuotaGroup('Unknown Custom Model'), '');

  const claudeOnlyAcct = {
    id: 'claude-only', email: 'claude@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Claude Opus 5.5'],
    groups: [
      { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 1, resetTimeMs: null }] }
    ]
  };
  const geminiOnlyAcct = {
    id: 'gemini-only', email: 'gemini@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Neon (High)'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.85, resetTimeMs: now + 3600_000 }] }
    ]
  };
  const geminiDepletedClaudeFull = {
    id: 'g0-c100', email: 'g0c100@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Neon (High)', 'Claude Opus 5.5'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.02, resetTimeMs: now + 3600_000 }] },
      { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.95, resetTimeMs: now + 3600_000 }] }
    ]
  };
  const geminiFullClaudeDepleted = {
    id: 'g90-c0', email: 'g90c0@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Neon (High)', 'Claude Opus 5.5'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] },
      { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.01, resetTimeMs: now + 3600_000 }] }
    ]
  };
  const unsyncedFresh = {
    id: 'fresh-unsynced', email: 'fresh@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    groups: []
  };

  // 2. Bug fix: explicit depletedGroupKey MUST NOT silently fall back to summary.groups[0] when missing that group
  const strictGemini = rankAutoSwitchCandidates([claudeOnlyAcct, unsyncedFresh], 'active', 'gemini', now, 0.05);
  assert.deepEqual(strictGemini.map(r => r.acct.id), ['fresh-unsynced']);

  // 3. autoSwitchQuotaGroup === 'gemini' ranks strictly on Gemini even when activeModel is Claude!
  const geminiMode = rankAutoSwitchCandidates(
    [claudeOnlyAcct, geminiOnlyAcct, geminiDepletedClaudeFull, geminiFullClaudeDepleted],
    'active',
    'gemini',
    now,
    0.05,
    { activeModel: 'Claude Opus 5.5', autoSwitchQuotaGroup: 'gemini' }
  );
  assert.deepEqual(geminiMode.map(r => r.acct.id), ['g90-c0', 'gemini-only']);

  // 4. autoSwitchQuotaGroup === 'claude' ranks strictly on Claude even when activeModel is Gemini!
  const claudeMode = rankAutoSwitchCandidates(
    [claudeOnlyAcct, geminiOnlyAcct, geminiDepletedClaudeFull, geminiFullClaudeDepleted],
    'active',
    'claude',
    now,
    0.05,
    { activeModel: 'Gemini 4 Neon (High)', autoSwitchQuotaGroup: 'claude' }
  );
  assert.deepEqual(claudeMode.map(r => r.acct.id), ['claude-only', 'g0-c100']);

  // 5. autoSwitchQuotaGroup === 'active' derives target group from activeModel and enforces model compatibility
  const activeClaude = rankAutoSwitchCandidates(
    [claudeOnlyAcct, geminiOnlyAcct, geminiDepletedClaudeFull, geminiFullClaudeDepleted],
    'active',
    '',
    now,
    0.05,
    { activeModel: 'Claude Opus 5.5', autoSwitchQuotaGroup: 'active' }
  );
  assert.deepEqual(activeClaude.map(r => r.acct.id), ['claude-only', 'g0-c100']);

  const activeGemini = rankAutoSwitchCandidates(
    [claudeOnlyAcct, geminiOnlyAcct, geminiDepletedClaudeFull, geminiFullClaudeDepleted],
    'active',
    '',
    now,
    0.05,
    { activeModel: 'Gemini 4 Neon (High)', autoSwitchQuotaGroup: 'active' }
  );
  assert.deepEqual(activeGemini.map(r => r.acct.id), ['g90-c0', 'gemini-only']);

  // 6. createAccountsStore.pickAutoSwitch threads autoSwitchQuotaGroup through to rankAutoSwitchCandidates
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-qgroup-'));
  try {
    const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
    const store = createAccountsStore(dir, { now: () => now, vault });
    store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }
      ]
    });
    vault.slots.set('gemini:antigravity', 'token-B');
    store.syncActive({
      email: 'beta@example.com',
      name: 'Beta',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      availableModels: ['Gemini 4 Neon (High)'],
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }
      ]
    });
    vault.slots.set('gemini:antigravity', 'token-A');
    store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      groups: [
        { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0, resetTimeMs: now + 3600_000 }] },
        { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }
      ]
    });
    const pickedGemini = store.pickAutoSwitch('gemini', { activeModel: 'Claude Opus 5.5', autoSwitchQuotaGroup: 'gemini' });
    assert.equal(pickedGemini.candidate?.email, 'beta@example.com');
    const pickedClaude = store.pickAutoSwitch('claude', { activeModel: 'Gemini 4 Neon (High)', autoSwitchQuotaGroup: 'claude' });
    assert.equal(pickedClaude.candidate, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #250: Settings renders autoSwitchQuotaGroup sub-row conditionally under autoSwitchAccount, indexes search keywords, and Quotas toolbar tooltip reflects non-default filter', () => {
  const changes = [];
  const accountsData = {
    activeId: 'acct-a',
    vaultSupported: true,
    accounts: [
      { id: 'acct-a', email: 'alpha@example.com', name: 'Alpha', hasCredential: true, disabled: false, groups: [] }
    ]
  };
  const ui = createPanelHarness(accountsData, { enabled: true, language: 'zh-CN', multiAccount: true, autoSwitchAccount: false, autoSwitchQuotaGroup: 'any' }, {
    onChange: patch => changes.push({ ...patch })
  });

  // 1. Navigate to Accounts tab in Settings: sub-row hidden when autoSwitchAccount is false
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-accounts').props.onClick();
  tree = ui.renderSettings();
  const toggleSwitch = ui.find(tree, 'agy-setting-autoSwitchAccount');
  assert.ok(toggleSwitch);
  assert.equal(ui.find(tree, 'agy-setting-row-autoSwitchQuotaGroup'), null);

  // 2. Enable autoSwitchAccount -> sub-row renders with pt-bubble-panel, pt-bubble-title, and 4-option Select
  toggleSwitch.props.onCheckedChange(true);
  assert.deepEqual(changes.at(-1), { autoSwitchAccount: true });
  tree = ui.renderSettings();
  const drawer = ui.find(tree, 'agy-setting-row-autoSwitchQuotaGroup');
  const selectEl = ui.find(tree, 'agy-setting-autoSwitchQuotaGroup');
  assert.ok(drawer && selectEl);
  assert.equal(drawer.props.className, 'pt-bubble-panel');
  assert.equal(ui.findAll(drawer, n => n.props?.className === 'pt-bubble-title').length, 1);
  const drawerText = ui.collectText(drawer);
  assert.ok(drawerText.includes('触发额度分组'));
  assert.ok(drawerText.includes('控制哪组 5 小时或周额度耗尽时触发自动切号'));
  assert.ok(ui.find(tree, 'agy-setting-autoSwitchQuotaGroup-any'));
  assert.ok(ui.find(tree, 'agy-setting-autoSwitchQuotaGroup-active'));
  assert.ok(ui.find(tree, 'agy-setting-autoSwitchQuotaGroup-gemini'));
  assert.ok(ui.find(tree, 'agy-setting-autoSwitchQuotaGroup-claude'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(drawerText), false);

  // Changing dropdown updates autoSwitchQuotaGroup
  ui.find(tree, 'agy-setting-autoSwitchQuotaGroup-gemini').props.onClick();
  assert.deepEqual(changes.at(-1), { autoSwitchQuotaGroup: 'gemini' });

  // 3. Quotas toolbar tooltip omits group suffix on default 'any' and shows localized suffix on non-default
  let quotasTree = ui.renderQuotas();
  const autoCtrl = ui.find(quotasTree, 'agy-autoswitch-control');
  assert.ok(autoCtrl);
  assert.ok(autoCtrl.props['data-pt-tip'].includes('触发额度分组: 仅 Gemini 额度'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(autoCtrl.props['data-pt-tip']), false);

  const defaultQuotasUi = createPanelHarness(accountsData, { enabled: true, language: 'zh-CN', multiAccount: true, autoSwitchAccount: true, autoSwitchQuotaGroup: 'any' });
  const defaultCtrl = defaultQuotasUi.find(defaultQuotasUi.renderQuotas(), 'agy-autoswitch-control');
  assert.ok(defaultCtrl);
  assert.equal(defaultCtrl.props['data-pt-tip'].includes('触发额度分组'), false);

  // 4. English Settings + cross-category search discovery + English Quotas tooltip
  const enUi = createPanelHarness(accountsData, { enabled: true, language: 'en', multiAccount: true, autoSwitchAccount: true, autoSwitchQuotaGroup: 'active' });
  let enTree = enUi.renderSettings();
  enUi.find(enTree, 'agy-settings-search').props.onChange({ target: { value: 'Trigger quota group' } });
  enTree = enUi.renderSettings();
  const enDrawer = enUi.find(enTree, 'agy-setting-row-autoSwitchQuotaGroup');
  assert.ok(enDrawer);
  const enDrawerText = enUi.collectText(enDrawer);
  assert.ok(enDrawerText.includes('Trigger quota group'));
  assert.ok(enDrawerText.includes('Follow active model group'));
  assert.equal(/[\u4e00-\u9fff]/.test(enDrawerText), false);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(enDrawerText), false);

  const enCtrl = enUi.find(enUi.renderQuotas(), 'agy-autoswitch-control');
  assert.ok(enCtrl.props['data-pt-tip'].includes('Trigger quota group: Follow active model group'));
  assert.equal(/[\u4e00-\u9fff\u00b7\u2022\u2027\u30fb]/.test(enCtrl.props['data-pt-tip']), false);
});

test('PR #255: ExternalSubagentsSection preserves saved Codex effort, warns on unconfigured Codex model for non-degraded catalogs, and suppresses false positives on config-toml fallback', async () => {
  const buildSettingsHarness = ({ language = 'zh-CN', workerTarget, savedEffort, codexCatalog }) => {
    const runEffects = [];
    const ui = createPanelHarness(
      null,
      {
        enabled: true,
        language,
        externalSubagents: true,
        externalWorkerTarget: workerTarget,
        externalCodexEffort: savedEffort,
        externalPermission: 'read-only'
      },
      {
        useEffect: fn => runEffects.push(fn),
        externalWorkers: () => ({ codex: codexCatalog, active: [], recent: [] }),
        listExternalWorkers: async () => ({ ok: true, enabled: true, codex: codexCatalog, providers: [], activeWorkers: [], recentWorkers: [] }),
        betaProviders: () => [],
        betaProvidersList: async () => ({ ok: true, providers: [] })
      }
    );
    let tree = ui.renderSettings();
    ui.find(tree, 'agy-settings-cat-beta').props.onClick();
    tree = ui.renderSettings();
    for (const fn of runEffects.splice(0)) fn();
    return { ui };
  };

  // 1. Non-degraded catalog ('app-server' & 'models-cache'): missing Codex model shows warning AND keeps saved effort visible
  for (const catalogSource of ['app-server', 'models-cache']) {
    const { ui } = buildSettingsHarness({
      language: 'zh-CN',
      workerTarget: 'codex::legacy-removed-model',
      savedEffort: 'xhigh',
      codexCatalog: {
        available: true,
        source: 'codex-cli',
        catalogSource,
        defaultModel: 'gpt-5.4',
        defaultEffort: 'high',
        models: [
          { model: 'gpt-5.4', defaultReasoningEffort: 'high', supportedReasoningEfforts: [{ reasoningEffort: 'medium', description: '' }, { reasoningEffort: 'high', description: '' }] }
        ]
      }
    });
    await new Promise(r => setImmediate(r));
    let tree = ui.renderSettings();
    let drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
    assert.ok(drawer, `${catalogSource}: drawer must render`);

    const targetRow = ui.find(drawer, 'agy-setting-row-externalWorkerTarget');
    const warning = ui.find(targetRow, 'agy-setting-externalWorkerTarget-warning');
    assert.ok(warning, `${catalogSource}: unconfigured Codex model warning must render`);
    const warningText = ui.collectText(warning);
    assert.equal(warningText, '当前所选模型不在本机 Codex 已配置模型列表中，请重新选择或刷新目录。');
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(warningText), false);

    const trigger = ui.find(targetRow, 'agy-setting-externalWorkerTarget');
    assert.ok(ui.collectText(trigger).includes('xhigh'), `${catalogSource}: trigger badge must retain saved effort`);
    trigger.props.onClick();
    tree = ui.renderSettings();
    const effortPane = ui.find(tree, 'agy-external-effort-pane');
    assert.ok(effortPane, `${catalogSource}: thinking effort pane must remain visible via fallbackCodexEfforts`);
    assert.equal(ui.find(effortPane, 'agy-setting-externalWorkerEffort-xhigh')?.props['aria-selected'], true);
    assert.ok(ui.find(effortPane, 'agy-setting-externalWorkerEffort-high'));
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(tree)), false);
  }

  // 1b. Deduplicates fallbackCodexEfforts when savedEffort === codexInfo.defaultEffort, and verifies English copy
  {
    const { ui } = buildSettingsHarness({
      language: 'en',
      workerTarget: 'codex::legacy-removed-model',
      savedEffort: 'high',
      codexCatalog: {
        available: true,
        source: 'codex-desktop',
        catalogSource: 'app-server',
        defaultModel: 'gpt-5.4',
        defaultEffort: 'high',
        models: [{ model: 'gpt-5.4', defaultReasoningEffort: 'high', supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }] }]
      }
    });
    await new Promise(r => setImmediate(r));
    let tree = ui.renderSettings();
    const drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
    const warning = ui.find(drawer, 'agy-setting-externalWorkerTarget-warning');
    assert.ok(warning);
    assert.equal(ui.collectText(warning), 'Selected model is not in local configured Codex models; re-select or refresh catalog.');
    ui.find(drawer, 'agy-setting-externalWorkerTarget').props.onClick();
    tree = ui.renderSettings();
    const effortPane = ui.find(tree, 'agy-external-effort-pane');
    assert.ok(effortPane);
    const highOpts = ui.findAll(effortPane, n => n.props?.['data-testid'] === 'agy-setting-externalWorkerEffort-high');
    assert.equal(highOpts.length, 1, 'fallbackCodexEfforts must deduplicate identical savedEffort and defaultEffort');
    assert.equal(/[\u4e00-\u9fff\u00b7\u2022\u2027\u30fb]/.test(ui.collectText(drawer)), false);
  }

  // 2. Degraded 1-model fallback (catalogSource === 'config-toml'): NO false-positive warning, saved effort STILL preserved
  {
    const { ui } = buildSettingsHarness({
      language: 'zh-CN',
      workerTarget: 'codex::secondary-valid-model',
      savedEffort: 'xhigh',
      codexCatalog: {
        available: true,
        source: 'codex-cli',
        catalogSource: 'config-toml',
        defaultModel: 'gpt-5.4',
        defaultEffort: 'medium',
        models: [{ model: 'gpt-5.4', defaultReasoningEffort: 'medium', supportedReasoningEfforts: [{ reasoningEffort: 'medium', description: '' }] }]
      }
    });
    await new Promise(r => setImmediate(r));
    let tree = ui.renderSettings();
    const drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
    assert.ok(drawer);
    assert.equal(ui.find(drawer, 'agy-setting-externalWorkerTarget-warning'), null, 'config-toml fallback must NOT show false-positive unconfigured warning');
    const trigger = ui.find(drawer, 'agy-setting-externalWorkerTarget');
    assert.ok(ui.collectText(trigger).includes('xhigh'), 'Saved Codex effort must remain visible even under config-toml fallback');
    trigger.props.onClick();
    tree = ui.renderSettings();
    const effortPane = ui.find(tree, 'agy-external-effort-pane');
    assert.ok(effortPane);
    assert.equal(ui.find(effortPane, 'agy-setting-externalWorkerEffort-xhigh')?.props['aria-selected'], true);
    assert.ok(ui.find(effortPane, 'agy-setting-externalWorkerEffort-medium'));
  }

  // 3. codex::default never triggers unconfigured warning even if defaultModel is absent from catalog
  {
    const { ui } = buildSettingsHarness({
      language: 'zh-CN',
      workerTarget: 'codex::default',
      savedEffort: 'xhigh',
      codexCatalog: {
        available: true,
        source: 'codex-cli',
        catalogSource: 'app-server',
        defaultModel: 'custom-unlisted',
        defaultEffort: 'high',
        models: [{ model: 'gpt-5.4', defaultReasoningEffort: 'high', supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }] }]
      }
    });
    await new Promise(r => setImmediate(r));
    let tree = ui.renderSettings();
    const drawer = ui.find(tree, 'agy-setting-row-externalSubagentsOptions');
    assert.equal(ui.find(drawer, 'agy-setting-externalWorkerTarget-warning'), null, 'codex::default must never trigger unconfigured model warning');
    const trigger = ui.find(drawer, 'agy-setting-externalWorkerTarget');
    assert.ok(ui.collectText(trigger).includes('xhigh'), 'codex::default retains saved Codex effort via fallbackCodexEfforts');
    trigger.props.onClick();
    tree = ui.renderSettings();
    const effortPane = ui.find(tree, 'agy-external-effort-pane');
    assert.ok(effortPane);
    assert.equal(ui.find(effortPane, 'agy-setting-externalWorkerEffort-xhigh')?.props['aria-selected'], true);
  }

  // 4. PR #255 CSS fix: .pt-enhance-meta sets flex:none so flex-direction:column parent does not inflate 220px vertical whitespace
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(panelsSrc, /\.pt-enhance-meta\{[^}]*flex:none/);
});

test('PR #255: SubagentWorkspaceView merges live selectedSummary.phase while running and preserves selectedDetail phase otherwise', async () => {
  let liveStatus = {
    active: [{ sessionId: 'sub_phase_1', role: 'Live Worker', status: 'running', phase: 'tool', parentConversationId: 'conv-1' }],
    recent: [],
    totalActiveCount: 1,
    totalRecentCount: 0
  };
  const detailRecord = {
    sessionId: 'sub_phase_1',
    parentConversationId: 'conv-1',
    role: 'Live Worker',
    status: 'running',
    phase: 'starting',
    turns: [{ prompt: 'Check live phase merge', steps: [] }]
  };

  const ui = createPanelHarness(null, { enabled: true, language: 'zh-CN', externalSubagents: true }, {
    externalWorkers: () => liveStatus,
    externalWorkerDetail: id => (id === 'sub_phase_1' ? detailRecord : null),
    getExternalWorkerStatus: async () => ({ ok: true, ...liveStatus }),
    getExternalWorkerDetail: async id => ({ ok: true, session: id === 'sub_phase_1' ? detailRecord : null })
  });

  // 1. Live summary phase ('tool') immediately overrides stale detail phase ('starting') while running
  let wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_phase_1' });
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-live-status')).trim(), '正在执行工具…');

  // 2. Live summary phase updates to 'thinking' without detail cache refresh
  liveStatus = {
    ...liveStatus,
    active: [{ sessionId: 'sub_phase_1', role: 'Live Worker', status: 'running', phase: 'thinking', parentConversationId: 'conv-1' }]
  };
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_phase_1' });
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-live-status')).trim(), '正在思考…');

  // 3. When running summary omits own 'phase' property, detail's phase ('starting') is preserved
  liveStatus = {
    ...liveStatus,
    active: [{ sessionId: 'sub_phase_1', role: 'Live Worker', status: 'running', parentConversationId: 'conv-1' }]
  };
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_phase_1' });
  assert.equal(ui.collectText(ui.find(wsTree, 'agy-subws-live-status')).trim(), '正在启动…');

  // 4. Once completed, summary phase is ignored and live status banner hides
  liveStatus = {
    active: [],
    recent: [{ sessionId: 'sub_phase_1', role: 'Live Worker', status: 'completed', phase: 'tool', parentConversationId: 'conv-1' }],
    totalActiveCount: 0,
    totalRecentCount: 1
  };
  wsTree = ui.renderSubagentWorkspace({ initialSessionId: 'sub_phase_1' });
  assert.equal(ui.find(wsTree, 'agy-subws-live-status'), null);
});

test('Overview charts fix sub-dollar cost sparkline, yearly heatmap future/peak bounds, project unpriced/other/time tooltips, distribution empty/unknown model, and range summaries', () => {
  const day = 86_400_000;
  const now = Date.now();

  // 1. Sub-dollar cost sparkline scales to peak instead of clamping max to 1, and USD donut tip is formatted cleanly
  {
    const ui = createPanelHarness(null, { overviewRange: '24h', language: 'zh-CN', currency: 'USD', pricingMode: 'standard' });
    const dash = {
      requests: [
        { id: 'c1', conversationId: 'cv1', projectName: 'p1', projectPath: '/work/p1', timestampMs: now - 10_000, model: 'Gemini 4 Neon (High)', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, ttftMs: 1200, streamingMs: 1000, durationMs: 2200, costUsd: 0.01, status: 'success' },
        { id: 'c2', conversationId: 'cv1', projectName: 'p1', projectPath: '/work/p1', timestampMs: now - 5_000, model: 'Gemini 4 Neon (High)', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, ttftMs: 3600, streamingMs: 1000, durationMs: 4600, costUsd: 0.02, status: 'success' }
      ]
    };
    const tree = ui.renderOverview(dash);
    const metrics = ui.findAll(tree, n => n.props?.className === 'pt-card pt-metric');
    assert.equal(metrics.length, 3);
    // Sub-dollar cost sparkline scales to peak (y=4) instead of clamping max to 1
    const costPoly = ui.findAll(metrics[2], n => n.type === 'polyline')[0];
    assert.ok(costPoly?.props?.points.includes(',4'), `Expected sub-dollar cost sparkline peak at y=4, got: ${costPoly?.props?.points}`);
    // Donut cost total tooltip uses formatted currency rather than raw IEEE-754 String(0.01 + 0.02)
    const costDonutTotal = ui.find(tree, 'agy-distribution-cost-total');
    assert.equal(costDonutTotal.props['data-pt-tip'], '$0.03');
  }

  // 2. Range summary labels for yesterday and 24h are distinct and accurate
  {
    const uiYest = createPanelHarness(null, { overviewRange: 'yesterday', language: 'zh-CN' });
    const yestTree = uiYest.renderOverview({ requests: [] });
    const yestSummary = uiYest.collectText(uiYest.find(yestTree, 'agy-range-summary'));
    assert.match(yestSummary, /00:00 - 24:00$/);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(yestSummary), false);

    const ui24h = createPanelHarness(null, { overviewRange: '24h', language: 'zh-CN' });
    const tree24h = ui24h.renderOverview({ requests: [] });
    const summary24h = ui24h.collectText(ui24h.find(tree24h, 'agy-range-summary'));
    assert.match(summary24h, /\d{2}:\d{2}\s*-\s*现在$/);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(summary24h), false);
    assert.notEqual(yestSummary, summary24h);
  }

  // 3. Yearly heatmap (>=365d) stops at today (no future dates) and scales max using visible window only
  {
    const ui = createPanelHarness(null, { overviewRange: 'all', language: 'zh-CN' });
    const todayDate = new Date(now);
    const todayStart = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate()).getTime();
    const todayTs = Math.max(todayStart, now - 1000);
    const pad2 = v => String(v).padStart(2, '0');
    const todayKey = `${todayDate.getFullYear()}-${pad2(todayDate.getMonth() + 1)}-${pad2(todayDate.getDate())}`;
    const dash = {
      requests: [
        // Huge spike 420 days ago (outside visible 365+dow window)
        { id: 'old-huge', conversationId: 'c0', timestampMs: now - 420 * day, model: 'Gemini 4 Neon', inputTokens: 10_000_000, cacheReadTokens: 0, outputTokens: 1_000_000, costUsd: 50, status: 'success' },
        // Moderate usage today
        { id: 'today-mod', conversationId: 'c1', timestampMs: todayTs, model: 'Gemini 4 Neon', inputTokens: 10_000, cacheReadTokens: 0, outputTokens: 1_000, costUsd: 0.05, status: 'success' }
      ]
    };
    const tree = ui.renderOverview(dash);
    const grid = ui.find(tree, 'agy-usage-heatmap');
    const cells = ui.findAll(grid, n => n.props?.className === 'pt-heat-cell');
    const lastCell = cells[cells.length - 1];
    assert.ok(lastCell.props['data-pt-tip'].startsWith(`${todayKey}:`), `Last yearly heatmap cell should be today (${todayKey}), got: ${lastCell.props['data-pt-tip']}`);
    // Today's cell should be max opacity (1) rather than diluted by 420-day-old spike
    assert.equal(lastCell.props.style?.opacity, 1);
  }

  // 4. ProjectUsage: unpriced cost shows '-', selecting 6th project highlights '__other__', and 7d bucket tips include HH:MM
  {
    const ui = createPanelHarness(null, { overviewRange: 'weeklyQuota', language: 'zh-CN' });
    const reqs = Array.from({ length: 6 }, (_, i) => ({
      id: `p-${i}`,
      conversationId: `pc-${i}`,
      projectName: `proj${i}`,
      projectPath: `/work/proj${i}`,
      timestampMs: now - (i + 1) * 3600_000,
      model: 'Custom Unpriced Model',
      inputTokens: (6 - i) * 1000,
      cacheReadTokens: 0,
      outputTokens: 100,
      costUsd: null,
      status: 'success'
    }));
    let tree = ui.renderOverview({ requests: reqs });
    // Project 7d bucket tooltips include time (HH:MM) when stepMs < 1 day
    const heatCells = ui.findAll(ui.find(tree, 'agy-project-row-0'), n => n.props?.className === 'pt-project-heat-cell');
    assert.ok(heatCells.some(c => /\d{2}\/\d{2} \d{2}:\d{2} - \d{2}\/\d{2} \d{2}:\d{2}/.test(c.props['data-pt-tip'] || '')));
    // Selecting 6th project (index 5, collapsed into __other__) keeps __other__ undimmed
    ui.find(tree, 'agy-project-row-5').props.onClick();
    tree = ui.renderOverview({ requests: reqs });
    const donut = ui.find(tree, 'agy-project-donut');
    const otherSeg = ui.findAll(donut, n => n.type === 'circle' && n.props?.['data-project'] === '__other__')[0];
    const topSeg = ui.findAll(donut, n => n.type === 'circle' && n.props?.['data-project'] === '/work/proj0')[0];
    assert.equal(otherSeg.props['data-dim'], undefined);
    assert.equal(topSeg.props['data-dim'], 'true');
    // Switch ProjectUsage tab to cost -> unpriced projects show '-' instead of '$0.00'
    const projectCard = ui.findAll(tree, n => n.type === 'section' && ui.collectText(n).includes('项目用量统计'))[0];
    const costTabBtn = ui.findAll(projectCard, n => n.type === 'button' && ui.collectText(n).trim() === '费用')[0];
    costTabBtn.props.onClick();
    tree = ui.renderOverview({ requests: reqs });
    assert.equal(ui.collectText(ui.find(tree, 'agy-project-donut-total')).trim(), '-');
    const row0Text = ui.collectText(ui.find(tree, 'agy-project-row-0'));
    assert.equal(row0Text.includes('$0.00'), false);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(row0Text), false);
  }

  // 5. Distribution shows empty state for 0-token error-only requests & empty model id falls back to '未知模型'
  {
    const ui = createPanelHarness(null, { overviewRange: '24h', language: 'zh-CN' });
    const tree = ui.renderOverview({
      requests: [
        { id: 'err-only', conversationId: 'ce1', timestampMs: now - 5_000, model: '', inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, costUsd: null, status: 'error', error: '503' }
      ]
    });
    assert.ok(ui.find(tree, 'agy-distribution-empty'));
    assert.equal(ui.find(tree, 'agy-distribution-legend'), null);
    assert.ok(ui.collectText(ui.find(tree, 'agy-model-statistics')).includes('未知模型'));
  }
});

test('Overview and EventTable validate stale accountFilter, preserve alias/device names from i18n, and handle >130k requests without Math.min stack overflow', () => {
  const now = Date.now();
  // 1. Stale selected account falls back to 'all' instead of stranding Overview / EventTable at 0 requests
  {
    const ui = createPanelHarness(
      {
        activeId: 'a1',
        accounts: [
          { id: 'a1', email: 'alice@example.com', alias: 'Settings' },
          { id: 'a2', email: 'bob@example.com', alias: 'Work' }
        ]
      },
      { overviewRange: 'today', language: 'zh-CN', multiAccount: true }
    );
    const initialDash = {
      activeAccountEmail: 'alice@example.com',
      accountEmails: ['alice@example.com', 'bob@example.com', 'gone@example.com'],
      devices: [
        { deviceId: 'dev-1', deviceName: 'Settings', isLocal: true },
        { deviceId: 'dev-2', deviceName: 'Overview', isLocal: false }
      ],
      requests: [
        { id: 'r1', conversationId: 'c1', timestampMs: now - 5_000, model: 'Gemini 4 Neon', inputTokens: 100, cacheReadTokens: 0, outputTokens: 50, costUsd: 0.01, status: 'success', accountEmail: 'alice@example.com', deviceId: 'dev-1', deviceName: 'Settings' },
        { id: 'r2', conversationId: 'c2', timestampMs: now - 4_000, model: 'Gemini 4 Neon', inputTokens: 100, cacheReadTokens: 0, outputTokens: 50, costUsd: 0.01, status: 'success', accountEmail: 'gone@example.com', deviceId: 'dev-2', deviceName: 'Overview' }
      ]
    };
    let tree = ui.renderOverview(initialDash);
    // Device names matching i18n keys ('Overview') are preserved instead of translated to '概览'
    assert.equal(ui.collectText(ui.find(tree, 'agy-overview-device-filter-dev-2')).trim(), 'Overview');
    // Manually select 'gone@example.com'
    ui.find(tree, 'agy-overview-account-filter-gone@example.com').props.onClick();
    tree = ui.renderOverview(initialDash);
    assert.equal(ui.find(tree, 'agy-overview-account-filter-gone@example.com').props.selected, true);
    // Account disappears (e.g., peer sync disabled): must fall back to 'all' and still show remaining requests
    const shrunkDash = {
      activeAccountEmail: 'alice@example.com',
      accountEmails: ['alice@example.com', 'bob@example.com'],
      requests: [initialDash.requests[0]]
    };
    tree = ui.renderOverview(shrunkDash);
    assert.equal(ui.find(tree, 'agy-overview-account-filter-all').props.selected, true);
    assert.ok(ui.find(tree, 'agy-model-statistics'));

    // EventTable preserves device names from i18n and falls back to 'all' when selected account disappears
    let evTree = ui.renderEventTable(initialDash, false);
    assert.equal(ui.collectText(ui.find(evTree, 'agy-device-filter-dev-2')).trim(), 'Overview');
    ui.find(evTree, 'agy-account-filter-gone@example.com').props.onClick();
    evTree = ui.renderEventTable(initialDash, false);
    assert.equal(ui.find(evTree, 'agy-account-filter-gone@example.com').props.selected, true);
    evTree = ui.renderEventTable(shrunkDash, false);
    assert.equal(ui.find(evTree, 'agy-account-filter-all').props.selected, true);
    assert.ok(ui.collectText(ui.find(evTree, 'agy-requests-table')).includes('Gemini 4 Neon'));
  }

  // 2. Huge request array (>130k) does not throw RangeError in oldestTimestamp calculation
  {
    const ui = createPanelHarness(null, { overviewRange: 'today', language: 'zh-CN' });
    const huge = new Array(130_000);
    const oldTs = now - 10 * 86_400_000;
    for (let i = 0; i < huge.length; i++) {
      huge[i] = { id: `h-${i}`, conversationId: 'ch', timestampMs: oldTs + i, model: 'Gemini 4 Neon', inputTokens: 1, cacheReadTokens: 0, outputTokens: 1, costUsd: 0, status: 'success' };
    }
    assert.doesNotThrow(() => ui.renderOverview({ requests: huge }));
  }
});

test('Issue #285: Quotas panel renders linear-pace tick mark and pace tooltip on active weekly buckets only', () => {
  const DAY = 86_400_000;
  const now = Date.now();
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/;
  const liveAccount = {
    groups: [
      {
        displayName: 'Gemini Models',
        buckets: [
          { bucketId: 'g-5h', window: '5h', remainingFraction: 0.72, resetTimeMs: now + 3_600_000 },
          { bucketId: 'g-weekly', window: 'weekly', remainingFraction: 0.42, resetTimeMs: now + 2 * DAY }
        ]
      },
      {
        displayName: 'Claude / GPT',
        buckets: [
          { bucketId: 'c-weekly-untouched', window: 'weekly', remainingFraction: 1, resetTimeMs: now + 6 * DAY }
        ]
      },
      {
        displayName: 'Argon',
        buckets: [
          { bucketId: 'a-weekly-zero', window: 'weekly', remainingFraction: 0, resetTimeMs: now + DAY + 4 * 3_600_000 }
        ]
      }
    ]
  };

  const ui = createPanelHarness(null, { multiAccount: false, language: 'zh-CN' }, { account: liveAccount });
  const tree = ui.renderQuotas();
  const ticks = ui.findAll(tree, n => n.props?.['data-testid'] === 'agy-quota-pace-tick');
  assert.equal(ticks.length, 2, 'Only active weekly buckets should render linear-pace ticks');
  assert.equal(ticks[0].props['data-expected-percent'], '29');
  assert.equal(ticks[0].props.style.left, '28.57%');
  assert.equal(ticks[0].props['data-pt-tip'], '7 天匀速参考剩余 29%');

  const weeklyHeader = ui.find(tree, 'agy-quota-panel-weekly-row-0');
  assert.ok(weeklyHeader);
  const tip = weeklyHeader.props['data-pt-tip'] || '';
  assert.ok(tip.includes('第 6 / 7 天'));
  assert.ok(tip.includes('结余 +13%'));
  assert.ok(tip.includes('7 天匀速参考剩余 29%'));
  assert.ok(tip.includes('后续日均 21%/天'));
  assert.ok(tip.includes('预计可撑至重置'));
  assert.equal(forbiddenDot.test(tip), false);

  const untouchedHeader = ui.find(tree, 'agy-quota-panel-weekly-row-1');
  assert.ok(untouchedHeader);
  assert.equal(untouchedHeader.props['data-pt-tip'], undefined, 'Untouched 100% weekly bucket must not show pace tooltip');

  const zeroHeader = ui.find(tree, 'agy-quota-panel-weekly-row-2');
  assert.ok(zeroHeader);
  const zeroTip = zeroHeader.props['data-pt-tip'] || '';
  assert.ok(zeroTip.includes('后续日均 0%/天'));
  assert.ok(zeroTip.includes('预计可撑 0.0 天'));
  assert.equal(forbiddenDot.test(zeroTip), false);
  assert.equal(forbiddenDot.test(ui.collectText(tree)), false);

  // English localization parity in Quotas panel
  const uiEn = createPanelHarness(null, { multiAccount: false, language: 'en' }, { account: liveAccount });
  const treeEn = uiEn.renderQuotas();
  const tickEn = uiEn.find(treeEn, 'agy-quota-pace-tick');
  assert.equal(tickEn.props['data-pt-tip'], '7-day linear pace target: 29% remaining');
  const tipEn = uiEn.find(treeEn, 'agy-quota-panel-weekly-row-0').props['data-pt-tip'] || '';
  assert.ok(tipEn.includes('Day 6 / 7'));
  assert.ok(tipEn.includes('+13% surplus'));
  assert.ok(tipEn.includes('Avg 21%/day left'));
  assert.ok(tipEn.includes('Lasts until reset'));
  const zeroTipEn = uiEn.find(treeEn, 'agy-quota-panel-weekly-row-2').props['data-pt-tip'] || '';
  assert.ok(zeroTipEn.includes('Avg 0%/day left'));
  assert.ok(zeroTipEn.includes('Est. 0.0d left'));
  assert.equal(forbiddenDot.test(tipEn), false);
  assert.equal(forbiddenDot.test(zeroTipEn), false);
});

test('Issue #292: Settings UI renders Prompt Enhancer shortcut capture row, captures valid combos, rejects invalid combos inline, resets/disables cleanly, and indexes search keywords', () => {
  const changes = [];
  const ui = createPanelHarness(
    null,
    {
      enabled: true,
      language: 'zh-CN',
      betaPromptEnhance: true,
      betaPromptEnhanceContext: true,
      betaPromptEnhanceHistory: false,
      betaPromptEnhanceGlobalRules: false,
      betaPromptEnhanceInstructions: '',
      betaPromptEnhanceHotkey: 'Alt+Shift+E'
    },
    {
      platform: 'win32',
      onChange: patch => changes.push(patch)
    }
  );

  // Switch to Advanced (Beta) tab
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();

  const row = ui.find(tree, 'agy-setting-row-betaPromptEnhanceHotkey');
  assert.ok(row, 'Shortcut row must render under betaPromptEnhance');
  let captureBtn = ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture');
  let resetBtn = ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-reset');
  let disableBtn = ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-disable');
  assert.ok(captureBtn && resetBtn && disableBtn);
  assert.equal(ui.collectText(captureBtn), 'Alt+Shift+E');
  assert.equal(captureBtn.props['data-recording'], 'false');
  assert.equal(resetBtn.props.disabled, true, 'Reset is disabled when already at default');
  assert.equal(disableBtn.props.disabled, false);

  // Click capture -> recording state
  captureBtn.props.onClick();
  tree = ui.renderSettings();
  captureBtn = ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture');
  assert.equal(captureBtn.props['data-recording'], 'true');
  assert.equal(ui.collectText(captureBtn), '请按下快捷键…（Esc 取消）');

  // Modifier-only keydown stays in recording state with no error
  let prevented = false;
  captureBtn.props.onKeyDown({ key: 'Control', code: 'ControlLeft', ctrlKey: true, preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, true);
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props['data-recording'], 'true');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error'), null);

  // Escape cancels recording cleanly
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onKeyDown({ key: 'Escape', code: 'Escape', preventDefault() {}, stopPropagation() {} });
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props['data-recording'], 'false');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error'), null);
  assert.equal(changes.length, 0);

  // Re-enter recording and press reserved combo (Ctrl+C) -> inline error, no setting change
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onClick();
  tree = ui.renderSettings();
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onKeyDown({
    key: 'c', code: 'KeyC', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, preventDefault() {}, stopPropagation() {}
  });
  tree = ui.renderSettings();
  const reservedErr = ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error');
  assert.ok(reservedErr, 'Reserved combo must surface inline validation error');
  assert.match(ui.collectText(reservedErr), /保留组合/);
  assert.equal(changes.length, 0);

  // Bare unmodified key (E) -> inline error, no setting change
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onKeyDown({
    key: 'e', code: 'KeyE', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, preventDefault() {}, stopPropagation() {}
  });
  tree = ui.renderSettings();
  assert.match(ui.collectText(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error')), /修饰键/);
  assert.equal(changes.length, 0);

  // Unsupported key (Ctrl+Enter) -> inline error, no setting change
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onKeyDown({
    key: 'Enter', code: 'Enter', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, preventDefault() {}, stopPropagation() {}
  });
  tree = ui.renderSettings();
  assert.match(ui.collectText(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error')), /不支持该按键/);
  assert.equal(changes.length, 0);

  // Valid combo (Ctrl+Shift+K) -> saves canonical shortcut, exits recording, clears error
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props.onKeyDown({
    key: 'K', code: 'KeyK', ctrlKey: true, altKey: false, shiftKey: true, metaKey: false, preventDefault() {}, stopPropagation() {}
  });
  assert.deepEqual({ ...changes.at(-1) }, { betaPromptEnhanceHotkey: 'Ctrl+Shift+K' });
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-error'), null);
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props['data-recording'], 'false');
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture')), 'Ctrl+Shift+K');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-reset').props.disabled, false);

  // Disable button sets '' and updates label to 已禁用
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-disable').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaPromptEnhanceHotkey: '' });
  tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture')), '已禁用');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture').props['data-disabled'], 'true');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-disable').props.disabled, true);
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-reset').props.disabled, false);

  // Reset button restores Alt+Shift+E
  ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-reset').props.onClick();
  assert.deepEqual({ ...changes.at(-1) }, { betaPromptEnhanceHotkey: 'Alt+Shift+E' });
  tree = ui.renderSettings();
  assert.equal(ui.collectText(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-capture')), 'Alt+Shift+E');
  assert.equal(ui.find(tree, 'agy-setting-betaPromptEnhanceHotkey-reset').props.disabled, true);

  // Search keywords find betaPromptEnhance via '快捷键' and 'hotkey'
  const searchInput = ui.findAll(tree, n => n.type === 'input' && n.props?.type === 'search')[0];
  searchInput.props.onChange({ target: { value: 'hotkey' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-betaPromptEnhance'));
  assert.ok(ui.find(tree, 'agy-setting-row-betaPromptEnhanceHotkey'));
  searchInput.props.onChange({ target: { value: '快捷键' } });
  tree = ui.renderSettings();
  assert.ok(ui.find(tree, 'agy-setting-row-betaPromptEnhanceHotkey'));

  // Zero forbidden middle dots
  for (const forbidden of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
    assert.equal(ui.collectText(tree).includes(forbidden), false);
  }

  // macOS platform displays Option+Shift+E / Cmd+Shift+K naturally
  const macUi = createPanelHarness(
    null,
    { enabled: true, language: 'en', betaPromptEnhance: true, betaPromptEnhanceHotkey: 'Alt+Shift+E' },
    { platform: 'darwin' }
  );
  let macTree = macUi.renderSettings();
  macUi.find(macTree, 'agy-settings-cat-beta').props.onClick();
  macTree = macUi.renderSettings();
  assert.equal(macUi.collectText(macUi.find(macTree, 'agy-setting-betaPromptEnhanceHotkey-capture')), 'Option+Shift+E');
});


test('PR #296: Quotas, AccountSwitcher, QuickPopover, and POSIX switchAccount stay aligned with live capabilities and recover from external credential drift', async () => {
  const now = Date.now();
  const driftedAccounts = {
    activeId: 'acct-a',
    vaultSupported: true,
    credentialMismatch: { uiEmail: 'bob@example.com', credentialEmail: 'alice@example.com' },
    accounts: [
      {
        id: 'acct-a',
        email: 'alice@example.com',
        name: 'Alice',
        hasCredential: true,
        tier: { id: 'free-tier', name: 'Free' },
        syncedAtMs: now - 60_000,
        lastUsedAtMs: now - 60_000,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }]
      },
      {
        id: 'acct-b',
        email: 'bob@example.com',
        name: 'Bob',
        hasCredential: true,
        tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
        syncedAtMs: now - 120_000,
        lastUsedAtMs: now - 120_000,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'g-5h', window: '5h', remainingFraction: 0.05, resetTimeMs: now + 3600_000 }] }]
      }
    ]
  };
  const ui = createPanelHarness(
    driftedAccounts,
    { enabled: true, multiAccount: true, accountViewMode: 'list', titlebarQuickPanel: true, language: 'zh-CN' },
    {
      capabilities: { email: 'bob@example.com', name: 'Bob', planId: 'g1-ultra-tier', plan: 'Google AI Ultra' }
    }
  );
  const quotasTree = ui.renderQuotas();
  const mismatchBanner = ui.find(quotasTree, 'agy-credential-mismatch');
  assert.ok(mismatchBanner, 'Quotas must surface credentialMismatch banner');
  const mismatchText = ui.collectText(mismatchBanner);
  assert.ok(mismatchText.includes('alice@example.com'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(mismatchText), false);

  const rowA = ui.find(quotasTree, 'agy-account-row-acct-a');
  const rowB = ui.find(quotasTree, 'agy-account-row-acct-b');
  assert.equal(rowB.props['data-active'], 'true', 'Row matching live capabilities.email must be marked active even when store.activeId lags');
  assert.equal(rowA.props['data-active'], undefined, 'Stale store.activeId row must not falsely show active');
  assert.ok(ui.find(quotasTree, 'agy-switch-account-acct-a'), 'Switch button must remain available for drifted stored activeId');
  assert.ok(ui.find(quotasTree, 'agy-switch-account-acct-b'), 'Reapply button must be available on mismatched window account for one-click recovery');
  assert.ok(ui.find(quotasTree, 'agy-refresh-quota-acct-b'));

  let swTree = ui.renderSwitcher();
  ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
  swTree = ui.renderSwitcher();
  const popMismatch = ui.find(swTree, 'agy-popover-credential-mismatch');
  assert.ok(popMismatch, 'AccountSwitcher must surface credentialMismatch banner');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(ui.collectText(popMismatch)), false);

  // Under active mismatch, QuickPopover pauses unverified low-quota alerts; without mismatch, activeId lag still alerts from capabilities-matched acct-b
  assert.equal(ui.find(ui.renderQuickPopover(), 'agy-quick-trigger-tooltip'), null);
  const { credentialMismatch: _cleared, ...verifiedLagAccounts } = driftedAccounts;
  const lagUi = createPanelHarness(
    verifiedLagAccounts,
    { enabled: true, multiAccount: true, accountViewMode: 'list', titlebarQuickPanel: true, language: 'zh-CN' },
    { capabilities: { email: 'bob@example.com', name: 'Bob', planId: 'g1-ultra-tier', plan: 'Google AI Ultra' } }
  );
  assert.equal(lagUi.find(lagUi.renderQuotas(), 'agy-switch-account-acct-b'), null);
  const qpTree = lagUi.renderQuickPopover();
  const qpTip = lagUi.find(qpTree, 'agy-quick-trigger-tooltip');
  assert.ok(qpTip && lagUi.collectText(qpTip).includes('5%'), 'QuickPopover must evaluate quota alert from capabilities-matched acct-b instead of stale acct-a');

  // Linux/POSIX switchAccount must NOT short-circuit unchanged:true when the active keyring was externally overwritten OR UI drifted
  const dir = mkdtempSync(join(tmpdir(), 'agy-posix-drift-'));
  try {
    let clock = 1_700_000_000_000;
    const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
    let relaunches = 0;
    const store = createAccountsStore(dir, {
      platform: 'linux',
      now: () => clock,
      vault,
      relaunch: () => {
        relaunches++;
        return { scheduled: true };
      }
    });
    const s1 = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    const alphaId = s1.activeId;
    vault.slots.set('gemini:antigravity', 'token-B');
    store.syncActive({ email: 'beta@example.com', name: 'Beta' });
    store.switchAccount(alphaId);
    store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    relaunches = 0;

    // External CLI overwrites gemini:antigravity with beta's token while accounts.json activeId stays alphaId
    vault.slots.set('gemini:antigravity', 'token-B');
    const recover = store.switchAccount(alphaId);
    assert.equal(recover.ok, true);
    assert.equal(recover.unchanged, undefined, 'POSIX switchAccount must bypass unchanged short-circuit when active keyring email drifted');
    assert.equal(recover.relaunching, true);
    assert.equal(relaunches, 1);
    assert.equal(vault.slots.get('gemini:antigravity'), 'token-A');
    assert.equal(vault.slots.get(`agy-powertools:account:${alphaId}`), 'token-A');

    // UI stuck on beta while activeId and keychain both say alpha must STILL bypass unchanged:true
    store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    const uiDrift = store.syncActive({ email: 'beta@example.com', name: 'Beta' });
    assert.ok(uiDrift.credentialMismatch);
    assert.equal(store.confirmedQuotaEmail(), '');
    const relaunchForAlpha = store.switchAccount(alphaId);
    assert.equal(relaunchForAlpha.ok, true);
    assert.equal(relaunchForAlpha.unchanged, undefined, 'POSIX switchAccount must bypass unchanged short-circuit when confirmedQuotaEmail is cleared by UI drift');
    assert.equal(relaunchForAlpha.relaunching, true);

    // Once active keyring and UI confirm alpha@example.com, switching to alphaId is a no-op again
    store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
    const steady = store.switchAccount(alphaId);
    assert.equal(steady.ok, true);
    assert.equal(steady.unchanged, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('Issue #297: Overview Progress shows read-only silence warning after 90s and EventTable badges stream stall errors without middle dots', () => {
  const now = Date.now();
  const baseState = {
    conversationId: 'conv-297',
    turns: [{ turnNumber: 1, status: 'running' }],
    progress: {
      status: 'running',
      phase: 'streaming',
      phaseDetail: '',
      startedAtMs: now - 140_000,
      elapsedMs: 140_000,
      phaseStartedAtMs: now - 120_000,
      phaseElapsedMs: 120_000,
      silentSinceMs: now - 105_000,
      silentMs: 105_000,
      tasks: [],
      completed: 0,
      total: 0,
      toolCount: 0,
      recentActivity: []
    }
  };
  const ui = createPanelHarness(null, { enabled: true, progress: true, language: 'zh-CN' }, { state: baseState });
  const progTree = ui.renderProgress();
  const stallHint = ui.find(progTree, 'agy-progress-stall-hint');
  assert.ok(stallHint, 'Progress must surface read-only silence hint when silent >= 90s');
  assert.ok(ui.collectText(stallHint).includes('疑似静默断流'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(ui.collectText(progTree)), false);

  // Under 90s must NOT trigger false stall hint
  const uiFresh = createPanelHarness(null, { enabled: true, progress: true, language: 'zh-CN' }, {
    state: {
      ...baseState,
      progress: { ...baseState.progress, silentSinceMs: now - 45_000, silentMs: 45_000 }
    }
  });
  assert.equal(uiFresh.find(uiFresh.renderProgress(), 'agy-progress-stall-hint'), null);

  // EventTable errors view tags stream idle timeout & unexpected EOF errors cleanly
  const errDashboard = {
    requests: [],
    errors: [
      { id: 'e1', conversationId: 'conv-297', timestampMs: now - 5000, model: 'Gemini 4 Neon', error: 'stream reading error: stream idle timeout (10m0s): context deadline exceeded' },
      { id: 'e2', conversationId: 'conv-297', timestampMs: now - 4000, model: 'Gemini 4 Neon', error: 'rate limit 429' }
    ]
  };
  const uiErr = createPanelHarness(null, { enabled: true, language: 'zh-CN' }, { dashboard: errDashboard });
  const errTree = uiErr.renderEventTable(errDashboard, true);
  const badges = uiErr.findAll(errTree, n => n.props?.['data-testid'] === 'agy-error-stream-stall-badge');
  assert.equal(badges.length, 1);
  assert.equal(uiErr.collectText(badges[0]), '断流超时');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(uiErr.collectText(errTree)), false);
});

test('PR #300: macOS deferred switch confirms only on receipt + keychain + desktop match and preserves slots on failure', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-mac-drift-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const vault = createFakeVault({ 'gemini:antigravity': 'token-B' }, value => createHash('sha256').update(value).digest('hex').slice(0, 12));
  const launches = [];
  const store = createAccountsStore(dir, {
    platform: 'darwin', userDataDir: dir, vault,
    relaunch(opts) { launches.push(opts); return { scheduled: true }; }
  });
  const beta = { email: 'beta@example.com' };
  const { activeId } = store.syncActive(beta);
  assert.equal(store.switchAccount(activeId).unchanged, true);

  vault.slots.set('gemini:antigravity', 'token-A');
  assert.equal(store.switchAccount(activeId).relaunching, true);
  assert.equal(vault.slots.get('gemini:antigravity'), 'token-A');
  assert.equal(launches.length, 1);
  const confirmLaunch = () => {
    const { accountId, expectedHash, switchId } = launches.at(-1).credentialSwitch;
    assert.equal(accountId, activeId);
    assert.equal(expectedHash, vault.inspectSaved(accountId).hash);
    vault.restoreToActive(accountId);
    writeFileSync(join(dir, 'relaunch-ack.json'), JSON.stringify({ appliedSwitchId: switchId, state: 'launched', ok: true, at: Date.now() }));
    assert.equal(store.syncActive(beta).manualSwitchConfirmed, true);
  };
  confirmLaunch();

  const drift = store.syncActive({ email: 'alpha@example.com' });
  assert.ok(drift.credentialMismatch);
  assert.equal(store.confirmedQuotaEmail(), '');
  assert.equal(store.switchAccount(activeId).relaunching, true);
  assert.equal(launches.length, 2);
  confirmLaunch();
  assert.equal(store.switchAccount(activeId).unchanged, true);

  const dir2 = mkdtempSync(join(tmpdir(), 'agy-mac-switch-confirm-'));
  t.after(() => rmSync(dir2, { recursive: true, force: true }));
  const vault2 = createFakeVault({ 'gemini:antigravity': 'token-B' }, value => createHash('sha256').update(value).digest('hex').slice(0, 12));
  let clock = 1_700_000_000_000, launch;
  const store2 = createAccountsStore(dir2, {
    platform: 'darwin', userDataDir: dir2, vault: vault2, now: () => clock,
    relaunch(opts) { launch = opts; return { scheduled: true }; }
  });
  const alpha = { email: 'alpha@example.com' };
  const betaId = store2.syncActive(beta).activeId;
  vault2.slots.set('gemini:antigravity', 'token-A');
  const alphaId = store2.syncActive(alpha).activeId;

  assert.throws(() => store2.switchAccount(betaId, { triggerRelaunch: false }), /未能安全重启/);
  assert.equal(store2.list().switchPending, undefined);
  assert.equal(vault2.slots.get('gemini:antigravity'), 'token-A');
  assert.equal(store2.switchAccount(betaId).activeId, alphaId);
  assert.throws(() => store2.prepareAdd(), /正在切换账号/);
  assert.equal(store2.syncActive(beta).pendingSwitchIgnored, true);
  writeFileSync(join(dir2, 'relaunch-ack.json'), JSON.stringify({ appliedSwitchId: launch.credentialSwitch.switchId, state: 'launched', ok: true, at: clock }));
  clock += 21000;
  const mismatch = store2.syncActive(beta);
  assert.equal(mismatch.switchMismatch.reason, 'desktop-credential-mismatch');
  assert.equal(mismatch.activeId, alphaId);
  assert.equal(mismatch.accounts.find(a => a.id === betaId).hasCredential, true);
  assert.equal(vault2.slots.get(`agy-powertools:account:${betaId}`), 'token-B');

  store2.switchAccount(betaId);
  writeFileSync(join(dir2, 'relaunch-ack.json'), JSON.stringify({ failedSwitchId: launch.credentialSwitch.switchId, ok: false, reason: 'writers-still-running' }));
  const failed = store2.syncActive(alpha);
  assert.equal(failed.switchMismatch.reason, 'writers-still-running');
  assert.equal(failed.switchPending, undefined);
  assert.equal(failed.activeId, alphaId);
  assert.equal(failed.accounts.find(a => a.id === betaId).hasCredential, true);
});

test('A mismatch offers to restore the current window account and shows exactly which account will be used', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-account-identity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const accounts = [{ id: 'acct-a', email: 'a@example.com' }];
  const store = createAccountsStore(dir, { vault: createFakeVault() });
  for (const activeId of [undefined, 'removed-id']) {
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify({ activeId, accounts }));
    assert.equal(store.list().activeId, '');
    assert.equal(resolveCurrentAccount(store.list(), {}), null);
  }
  assert.equal(resolveCurrentAccount({ activeId: 'acct-a', accounts, switchPending: true }, {}), null);
  assert.equal(resolveCurrentAccount({ activeId: 'acct-a', accounts }, {}), accounts[0]);

  const savedOnly = [{ id: 'saved', name: 'Saved User', email: 'saved@example.com' }];
  for (const [activeId, capabilities] of [
    ['saved', { email: 'new@example.com', name: 'New User' }],
    ['', {}]
  ]) {
    const ui = createPanelHarness({ activeId, accounts: savedOnly }, {}, { capabilities });
    const trigger = ui.find(ui.renderSwitcher(), 'agy-account-switcher-trigger');
    assert.doesNotMatch(ui.collectText(trigger), /Saved User/);
    const quotas = ui.renderQuotas();
    assert.ok(!ui.find(quotas, 'agy-account-row-saved').props['data-active']);
    const header = ui.find(quotas, 'agy-setting-row-current-plan');
    if (capabilities.email) {
      assert.match(ui.collectText(trigger), /New User/);
      assert.match(ui.collectText(header), /new@example\.com/);
    }
  }

  // The mismatch actions in both panels restore the account currently shown in the window.
  const pair = [
    { id: 'live', email: 'live@example.com', name: 'Live User', hasCredential: true, groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.04 }] }] },
    { id: 'other', email: 'other@example.com', name: 'Other User', hasCredential: true }
  ];
  const mismatchStore = {
    accounts: pair, activeId: 'other', canRecordQuota: false,
    credentialMismatch: { uiEmail: pair[0].email, credentialEmail: pair[1].email }
  };
  const targets = [];
  const mui = createPanelHarness(mismatchStore, { language: 'en' }, {
    capabilities: pair[0],
    switchAccountImpl(id) { targets.push(id); return Promise.resolve({ ok: true }); }
  });
  const label = 'Use current account';
  const tooltip = 'Write the current window account’s saved credentials to the system';
  const confirm = 'This replaces the system credential with the saved credentials for the current window account.';
  mui.find(mui.renderSwitcher(), 'agy-account-switcher-trigger').props.onClick();
  const popover = mui.renderSwitcher();
  assert.ok(mui.find(popover, 'agy-popover-credential-mismatch'));
  const currentRow = mui.find(popover, 'agy-account-row-live');
  assert.ok(mui.collectText(currentRow).includes(label));
  assert.equal(currentRow.props['data-pt-tip'], tooltip);
  currentRow.props.onClick();
  const popDialog = mui.find(mui.renderSwitcher(), 'agy-account-switch-dialog');
  assert.match(mui.collectText(popDialog), /live@example\.com/);
  assert.ok(mui.collectText(popDialog).includes(confirm));
  const popConfirm = mui.find(popDialog, 'agy-switch-confirm');
  assert.equal(mui.collectText(popConfirm), label);
  popConfirm.props.onClick();

  const quotas = mui.renderQuotas();
  assert.ok(mui.find(quotas, 'agy-credential-mismatch'));
  assert.equal(mui.find(quotas, 'agy-account-row-live').props['data-active'], 'true');
  const currentButton = mui.find(quotas, 'agy-switch-account-live');
  assert.equal(currentButton.props['aria-label'], label);
  assert.equal(currentButton.props.tooltip, tooltip);
  currentButton.props.onClick();
  const quotaDialog = mui.find(mui.renderQuotas(), 'agy-account-switch-dialog');
  assert.ok(mui.collectText(quotaDialog).includes(confirm));
  const quotaConfirm = mui.find(quotaDialog, 'agy-switch-confirm');
  assert.equal(mui.collectText(quotaConfirm), label);
  quotaConfirm.props.onClick();
  assert.deepEqual(targets, ['live', 'live']);

  const qpTree = mui.renderQuickPopover();
  assert.equal(mui.find(qpTree, 'agy-quick-trigger-tooltip'), null, 'QuickPopover must pause low-quota alerts while credentialMismatch is active');

  const quarantinedStore = {
    ...mismatchStore,
    accounts: [pair[0], { ...pair[1], hasCredential: false }],
    activeId: pair[0].id,
    credentialMismatch: { uiEmail: pair[0].email, targetEmail: pair[1].email, afterSwitch: true, quarantined: true }
  };
  const qui = createPanelHarness(quarantinedStore, { language: 'en' }, { capabilities: pair[0] });
  const quarantinePanel = qui.renderQuotas();
  const banner = qui.collectText(qui.find(quarantinePanel, 'agy-credential-mismatch'));
  assert.match(banner, /automatically quarantined.*sign in again.*other@example\.com/);
  qui.find(quarantinePanel, 'agy-switch-account-other').props.onClick();
  assert.ok(qui.find(qui.renderQuotas(), 'agy-add-account-dialog'));
});

test('async credential prefetch discards stale active slot and pending-switch state before backing up', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-prefetch-'));
  try {
    const active = 'gemini:antigravity';
    const vault = createFakeVault({ [active]: 'token-A' });
    vault.targetFor = id => `agy-powertools:account:${id}`;
    const store = createAccountsStore(dir, { vault, platform: 'linux' });
    const alpha = store.syncActive({ email: 'alpha@example.com' }).activeId;
    vault.slots.set(active, 'token-B');
    const beta = store.syncActive({ email: 'beta@example.com' }).activeId;
    vault.slots.set(active, 'token-A');
    store.syncActive({ email: 'alpha@example.com' });
    let release;
    let started;
    const began = new Promise(resolve => { started = resolve; });
    const paused = new Promise(resolve => { release = resolve; });
    vault.inspectManyAsync = async targets => {
      const snapshot = new Map(targets.map(target => [target, vault.inspect(target)]));
      started();
      await paused;
      return snapshot;
    };
    let backups = 0;
    vault.saveActiveToAsync = async (...args) => { backups++; return vault.saveActiveTo(...args); };
    const refresh = store.refreshCredentialsAsync();
    const rejected = assert.rejects(refresh, /账号状态已更改/);
    await began;
    const switched = await store.switchAccount(beta, { triggerRelaunch: false });
    assert.equal(switched.activeId, beta);
    release();
    await rejected;
    assert.equal(backups, 0);
    assert.equal(vault.slots.get(active), 'token-B');
    assert.equal(vault.slots.get(vault.targetFor(alpha)), 'token-A');
    assert.equal(store.list().activeId, beta);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('async account sync reuses a matching slot and passes identity and hash guards when it rotates', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-accounts-batch-'));
  try {
    const active = 'gemini:antigravity';
    const vault = createFakeVault({ [active]: 'token-A' });
    vault.targetFor = id => `agy-powertools:account:${id}`;
    const store = createAccountsStore(dir, { vault });
    const accountId = store.syncActive({ email: 'alpha@example.com' }).activeId;
    vault.inspectManyAsync = async targets => new Map(targets.map(target => [target, vault.inspect(target)]));
    const copies = [];
    vault.saveActiveToAsync = async (id, opts) => { copies.push({ id, opts }); return vault.saveActiveTo(id); };
    assert.equal((await store.syncActiveAsync({ email: 'alpha@example.com' })).canRecordQuota, true);
    assert.equal(copies.length, 0);
    vault.slots.set(active, 'tok-alpha');
    assert.equal((await store.syncActiveAsync({ email: 'alpha@example.com' })).canRecordQuota, true);
    assert.deepEqual(copies, [{ id: accountId, opts: { expectedEmail: 'alpha@example.com', expectedHash: 'H_tok-alpha' } }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('the sidebar remeasures native alignment after resize, font readiness, and anchor replacement', async () => {
  let mount;
  let resize;
  let mutation;
  let resizeDisconnected = false;
  let mutationDisconnected = false;
  const observed = new Set();
  const { promise: ready, resolve: fontsReady } = Promise.withResolvers();
  const box = { left: 18, right: 36, width: 18, height: 18 };
  const icon = { getBoundingClientRect: () => box, contains: () => false };
  const makeAnchor = height => ({
    isConnected: true, matches: () => true, querySelector: () => icon,
    getBoundingClientRect: () => ({ width: 180, height })
  });
  const source = makeAnchor(32);
  let anchor = source;
  const container = { querySelector: () => anchor };
  const ui = createPanelHarness(null, {}, {
    useEffect: fn => { mount = fn; },
    document: {
      createElement: () => ({ dataset: {}, remove() {} }), head: { append() {} }, fonts: { ready },
      createTreeWalker() { let node = { nodeValue: 'Automations' }; return { nextNode() { const current = node; node = null; return current; } }; },
      createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ width: 85, left: box.right + 7 }) })
    },
    browserGlobals: {
      NodeFilter: { SHOW_TEXT: 4 }, getComputedStyle: () => ({ fontSize: '13px', lineHeight: '20px' }),
      requestAnimationFrame: () => 1, cancelAnimationFrame() {},
      ResizeObserver: class {
        constructor(callback) { resize = callback; }
        observe(target) { observed.add(target); }
        unobserve(target) { observed.delete(target); }
        disconnect() { resizeDisconnected = true; }
      },
      MutationObserver: class {
        constructor(callback) { mutation = callback; }
        observe() {}
        disconnect() { mutationDisconnected = true; }
      }
    }
  });
  const render = () => ui.renderSidebar({ source, container });
  render().props.ref.current = { isConnected: true, getBoundingClientRect: () => ({ width: 180, left: 10 }) };
  const dispose = mount();
  assert.deepEqual([...observed], [container, source]);
  assert.deepEqual({ ...render().props.style }, { paddingLeft: 8, gap: 7, height: 32, fontSize: '13px', lineHeight: '20px' });
  Object.assign(box, { left: 22, right: 42, width: 20, height: 20 });
  resize();
  assert.equal(render().props.style.paddingLeft, 12);
  assert.equal(render().children[0].props.style.width, 20);
  box.left += 1;
  fontsReady();
  await ready;
  assert.equal(render().props.style.paddingLeft, 13);
  source.isConnected = false;
  anchor = makeAnchor(38);
  mutation();
  assert.deepEqual([...observed], [container, anchor]);
  assert.equal(render().props.style.height, 38);
  dispose();
  assert.equal(resizeDisconnected && mutationDisconnected, true);
});

test('pricing and error tables apply fixed height styles to all of their data rows', () => {
  const styles = [];
  const ui = createPanelHarness(null, { language: 'en' }, {
    document: { createElement: () => ({ dataset: {}, remove() {} }), head: { append: item => styles.push(item.textContent) } },
    capabilities: { models: [
      { modelId: 'gemini-neon-high' }, { modelId: 'gemini-neon-low' }, { modelId: 'gemini-argon' }, { modelId: 'Orchestrator (Neon)' }
    ] }
  });
  const priceTree = ui.renderPricing({ pricing: { rates: [
    { model: 'gemini-argon', input: 1, output: 2 },
    { model: 'gemini-3.6-flash', input: 0.5, output: 1 }
  ] } });
  const prices = ui.find(priceTree, 'agy-price-table');
  assert.match(prices.props.className, /\bpt-pricing\b/);
  const renderedModels = ui.findAll(prices, row => row.type === 'tr' && row.props['data-model']).map(row => row.props['data-model']);
  assert.equal(renderedModels.length, 3);
  assert.equal(renderedModels.includes('gemini-3.6-flash'), false, 'retired models absent from live catalog must be filtered out of Pricing table');
  assert.equal(ui.findAll(prices, item => item.props?.className === 'pt-effort').length, 2);
  assert.ok(ui.findAll(prices, cell => cell.props?.colSpan === 5).length);
  const errors = ['context canceled', 'request failed: Post https://example.com/v1/chat/completions after multiple attempts'];
  const errorTree = ui.renderEventTable({ requests: [], errors: errors.map((error, index) => ({ id: index + 1, timestampMs: Date.now(), model: 'Model', error })) }, true);
  const table = ui.find(errorTree, 'agy-errors-table');
  assert.match(table.props.className, /\bpt-errors\b/);
  assert.equal(ui.findAll(table, item => item.props?.['data-testid'] === 'agy-copy-error').length, 2);
  assert.deepEqual(ui.findAll(table, item => errors.includes(item.props?.title)).map(item => item.props.title).sort(), errors);
  const css = styles.join('\n');
  assert.match(css, /\.pt-pricing tbody tr,\.pt-pricing tbody td\{height:60px;box-sizing:border-box\}/);
  assert.match(css, /\.pt-errors tbody tr,\.pt-errors tbody td\{height:58px;box-sizing:border-box\}/);
  assert.match(css, /\.pt-error-text\{[^}]*-webkit-line-clamp:2/);
  assert.match(css, /\.pt-table-wrap\{overflow:auto;max-width:100%\}/);
  assert.match(css, /\.pt-price-mode\{[^}]*border-radius:9999px/);
  assert.match(css, /@layer theme\s*\{[^}]*\.pt-search input:focus-visible/);
});


test('JWT metadata can match a saved credential but cannot overwrite a different slot', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-jwt-slots-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const active = 'gemini:antigravity';
  const vault = createFakeVault({ [active]: 'token-A' });
  const store = createAccountsStore(dir, { vault, appStoragePath: null });
  const alpha = store.syncActive({ email: 'alpha@example.com' }).activeId;
  vault.slots.set(active, 'token-B');
  const beta = store.syncActive({ email: 'beta@example.com' }).activeId;
  const inspect = vault.inspectActive.bind(vault);
  let jwtEmail = 'beta@example.com';
  vault.inspectActive = () => ({ ...inspect(), email: jwtEmail, emailSource: 'unverified-jwt' });
  const same = store.syncActive({ email: 'beta@example.com' });
  assert.equal(same.credentialMismatch, undefined);
  assert.equal(same.accounts.find(a => a.id === beta).hasCredential, true);
  jwtEmail = 'alpha@example.com';
  const spoofed = store.syncActive({ email: 'alpha@example.com' });
  assert.equal(spoofed.credentialMismatch, undefined);
  assert.equal(spoofed.canRecordQuota, false);
  assert.equal(vault.slots.get(`agy-powertools:account:${alpha}`), 'token-A');
  assert.equal(vault.slots.get(`agy-powertools:account:${beta}`), 'token-B');
});

test('previous account recovery pins the verified backup and observes the pending switch lock', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-previous-account-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const active = 'gemini:antigravity';
  const vault = createFakeVault({ [active]: 'token-A' }, v => createHash('sha256').update(v).digest('hex').slice(0, 12));
  let clock = Date.now();
  let relaunches = 0;
  const store = createAccountsStore(dir, { vault, now: () => clock, appStoragePath: null, relaunch: () => { relaunches++; } });
  const alpha = store.syncActive({ email: 'alpha@example.com' }).activeId;
  vault.slots.set(active, 'token-B');
  const beta = store.syncActive({ email: 'beta@example.com' }).activeId;
  assert.equal(store.previousWorkingAccount(), null);
  store.switchAccount(alpha);
  assert.equal(store.previousWorkingAccount().id, beta);
  assert.throws(() => store.restorePreviousAccount(beta));
  assert.equal(relaunches, 1);
  clock += 5 * 60 * 1000 + 1;
  assert.equal(store.restorePreviousAccount(alpha).ok, false);
  vault.slots.set(`agy-powertools:account:${beta}`, 'token-A');
  assert.equal(store.previousWorkingAccount(), null);
  vault.slots.set(`agy-powertools:account:${beta}`, 'token-B');
  assert.equal(store.restorePreviousAccount(beta).ok, true);
  assert.equal(relaunches, 2);
  assert.equal(vault.slots.get(active), 'token-B');
});

test('previous account recovery requires confirmation and has a label in every language', async () => {
  const account = { id: 'prior', email: 'prior@example.com' };
  const switches = [];
  let locked = true;
  const ui = createPanelHarness(null, { language: 'en' }, {
    switchingInProgress: () => locked,
    switchAccountImpl: (id, options) => { switches.push({ id, restorePrevious: options.restorePrevious }); }
  });
  const button = tree => ui.find(tree, 'agy-restore-previous-account');
  let tree = ui.renderRecovery(account);
  assert.equal(button(tree).props.disabled, true);
  assert.equal(ui.collectText(button(tree)), 'Restore previous account');
  locked = false;
  tree = ui.renderRecovery(account);
  assert.equal(ui.find(tree, 'agy-account-switch-dialog'), null);
  button(tree).props.onClick();
  tree = ui.renderRecovery(account);
  assert.ok(ui.find(tree, 'agy-account-switch-dialog'));
  assert.deepEqual(switches, []);
  ui.find(tree, 'agy-switch-cancel').props.onClick();
  assert.equal(ui.find(ui.renderRecovery(account), 'agy-account-switch-dialog'), null);
  button(ui.renderRecovery(account)).props.onClick();
  await ui.find(ui.renderRecovery(account), 'agy-switch-confirm').props.onClick();
  assert.deepEqual(switches, [{ id: account.id, restorePrevious: true }]);
  const zh = ui.collectText(button(createPanelHarness(null).renderRecovery(account)));
  const tw = ui.collectText(button(createPanelHarness(null, { language: 'zh-TW' }).renderRecovery(account)));
  assert.equal(zh, '恢复上一正常账号');
  assert.equal(tw, toZhTw(zh));
  for (const language of SUPPORTED_LANGUAGES.filter(lang => !['en', 'zh-CN', 'zh-TW'].includes(lang))) {
    assert.ok(getLocalePack(language).uiEntries['Restore previous account'], language);
  }
});

test('Linux account switch preserves the active credential when dictation cleanup fails', t => {
  const home = mkdtempSync(join(tmpdir(), 'agy-linux-dictation-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.gemini', 'jetski-standalone-oauth-token'), { recursive: true });
  const active = 'gemini:antigravity';
  const vault = createFakeVault({ [active]: 'token-A' });
  vault.backend = 'linux-secret-service';
  const store = createAccountsStore(join(home, 'data'), { home, platform: 'linux', wsl: false, vault, appStoragePath: null });
  const alpha = store.syncActive({ email: 'alpha@example.com' }).activeId;
  vault.slots.set(active, 'token-B');
  const beta = store.syncActive({ email: 'beta@example.com' }).activeId;
  assert.throws(() => store.switchAccount(alpha), /invalid-dictation-token-file/);
  assert.equal(vault.slots.get(active), 'token-B');
  assert.equal(store.list().activeId, beta);
});

test('Issue #393 & hideClaudeQuota: sidebar switcher shows compact reset countdowns and dual-window Gemini mode hides Claude/GPT across views', () => {
  const now = Date.now();
  const makeGroups = (g5, gw, c5, cw, { resetInPast = false, untouchedClaude = false } = {}) => ([
    {
      displayName: 'Gemini Models',
      buckets: [
        { bucketId: 'gemini-5h', window: '5h', remainingFraction: g5, resetTimeMs: resetInPast ? now - 60_000 : now + 3 * 3600_000 + 12 * 60_000 },
        { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: gw, resetTimeMs: now + (5 * 86400_000 + 18 * 3600_000) }
      ]
    },
    {
      displayName: 'Claude and GPT Models',
      buckets: [
        { bucketId: 'claude-5h', window: '5h', remainingFraction: c5, resetTimeMs: untouchedClaude ? null : now + 2 * 3600_000, description: untouchedClaude ? '' : 'active' },
        { bucketId: 'claude-weekly', window: 'weekly', remainingFraction: cw, resetTimeMs: untouchedClaude ? null : now + 6 * 86400_000, description: untouchedClaude ? '' : 'active' }
      ]
    }
  ]);

  const accounts = [
    {
      id: 'acct-a', email: 'alice@example.com', name: 'Alice',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      syncedAtMs: now - 30_000,
      groups: makeGroups(0.82, 0.46, 1.0, 1.0, { untouchedClaude: true })
    },
    {
      id: 'acct-b', email: 'bob@example.com', name: 'Bob',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
      syncedAtMs: now - 4 * 3600_000,
      groups: makeGroups(0.20, 0.65, 0.50, 0.80, { resetInPast: true })
    }
  ];

  // 1. Default mode (hideClaudeQuota: false): AccountSwitcher displays compact reset countdown under ticking bars and "已重置" for offline reset bars (#393)
  const ui = createPanelHarness(
    { activeId: 'acct-a', accounts },
    { multiAccount: true, accountViewMode: 'list', accountQuotaWindow: '5h', hideClaudeQuota: false, overviewQuota: true, language: 'zh-CN' },
    { account: { groups: accounts[0].groups }, capabilities: { email: 'alice@example.com', name: 'Alice', planId: 'g1-pro-tier', plan: 'Google AI Pro' } }
  );
  let swTree = ui.renderSwitcher();
  ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
  swTree = ui.renderSwitcher();
  assert.ok(ui.find(swTree, 'agy-popover-window-tabs'));
  assert.equal(ui.find(swTree, 'agy-popover-dual-window-tag'), null);

  const rowA = ui.find(swTree, 'agy-account-row-acct-a');
  const rowAResets = ui.findAll(rowA, n => n.props?.['data-testid'] === 'agy-acct-mini-reset').map(n => ui.collectText(n).trim());
  assert.deepEqual(rowAResets, ['3h 12m'], 'Ticking Gemini 5h shows compact countdown while untouched 100% Claude stays clean');
  assert.ok(ui.collectText(rowA).includes('Claude/GPT'));

  const rowB = ui.find(swTree, 'agy-account-row-acct-b');
  const rowBResets = ui.findAll(rowB, n => n.props?.['data-testid'] === 'agy-acct-mini-reset').map(n => ui.collectText(n).trim());
  assert.deepEqual(rowBResets, ['2h'], 'Offline bucket past reset omits countdown (shows ≈100% instead of claiming confirmed reset), while ticking Claude shows 2h');
  assert.ok(ui.collectText(rowB).includes('≈100%'));
  assert.ok(ui.find(rowB, 'agy-popover-updated-acct-b'), 'Offline updated timestamp sits inline on the right of the email row');
  assert.equal(ui.find(rowA, 'agy-popover-updated-acct-a'), null, 'Active account omits offline updated timestamp');

  // 2. Toggle hideClaudeQuota on from popover: icon-only Gemini button hides Claude/GPT and expands Gemini into 5h + Weekly dual columns with both countdowns!
  const popToggle = ui.find(swTree, 'agy-popover-hide-claude-toggle');
  assert.ok(popToggle);
  assert.equal(popToggle.props['aria-pressed'], false);
  assert.equal(popToggle.props['aria-label'], '仅 Gemini');
  assert.equal(ui.collectText(popToggle).trim(), '', 'Popover Gemini-only toggle renders as icon-only button');
  popToggle.props.onClick();

  swTree = ui.renderSwitcher();
  assert.equal(ui.find(swTree, 'agy-popover-window-tabs'), null, 'Redundant 5H|W tabs replaced by dual-window tag');
  assert.ok(ui.find(swTree, 'agy-popover-dual-window-tag'));
  assert.equal(ui.find(swTree, 'agy-popover-hide-claude-toggle').props['aria-pressed'], true);

  const dualRowA = ui.find(swTree, 'agy-account-row-acct-a');
  const dualRowAText = ui.collectText(dualRowA);
  assert.equal(dualRowAText.includes('Claude'), false, 'Claude/GPT hidden in switcher');
  assert.ok(dualRowAText.includes('82%'), 'Gemini 5h % shown');
  assert.ok(dualRowAText.includes('46%'), 'Gemini weekly % shown simultaneously');
  const dualRowAResets = ui.findAll(dualRowA, n => n.props?.['data-testid'] === 'agy-acct-mini-reset').map(n => ui.collectText(n).trim());
  assert.deepEqual(dualRowAResets, ['3h 12m', '5d 18h'], 'Both 5h and weekly reset countdowns visible simultaneously');

  // 3. Quotas list view: hides top Claude card, hides Claude row chips, shows Gemini 5h + Weekly stacked chips with burn-curve triggers
  const listQuotas = ui.renderQuotas();
  const listText = ui.collectText(listQuotas);
  assert.equal(listText.includes('Claude and GPT'), false);
  assert.ok(ui.find(listQuotas, 'agy-account-dual-window-tag'));
  assert.equal(ui.find(listQuotas, 'agy-account-window-tabs'), null);
  assert.equal(ui.find(listQuotas, 'agy-hide-claude-quota-toggle').props['aria-pressed'], true);
  assert.ok(ui.find(listQuotas, 'agy-quota-burn-trigger-list-acct-a-gemini-5h'));
  assert.ok(ui.find(listQuotas, 'agy-quota-burn-trigger-list-acct-a-gemini-weekly'));
  const listRowAText = ui.collectText(ui.find(listQuotas, 'agy-account-row-acct-a'));
  assert.ok(listRowAText.includes('82%') && listRowAText.includes('46%'));
  assert.ok(listRowAText.includes('3h 12m') && listRowAText.includes('5d 18h'));
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(listText), false);

  // 4. Quotas card view: hides Claude box and collapses grid to data-cols="1"
  const cardUi = createPanelHarness(
    { activeId: 'acct-a', accounts },
    { multiAccount: true, accountViewMode: 'card', hideClaudeQuota: true, overviewQuota: true, language: 'zh-CN' },
    { account: { groups: accounts[0].groups }, capabilities: { email: 'alice@example.com', name: 'Alice', planId: 'g1-pro-tier', plan: 'Google AI Pro' } }
  );
  const cardQuotas = cardUi.renderQuotas();
  const cardA = cardUi.find(cardQuotas, 'agy-account-card-acct-a');
  assert.equal(cardUi.collectText(cardA).includes('Claude'), false);
  const cardQuotaGrid = cardUi.findAll(cardA, n => n.props?.className === 'pt-acct-card-quotas')[0];
  assert.equal(cardQuotaGrid?.props?.['data-cols'], '1');

  // 5. OverviewQuota hides Claude/GPT row cleanly
  const ovTree = cardUi.renderOverviewQuota();
  const ovText = cardUi.collectText(ovTree);
  assert.ok(ovText.includes('Gemini'));
  assert.equal(ovText.includes('Claude'), false);

  // 6. All 13 locales translate the new keys without middle dots
  const newKeys = [
    'Gemini only',
    'Hide Claude / GPT quota',
    'Hide Claude / GPT quota bars across quota panels and account views; multi-account views use the freed slot to show Gemini 5H and weekly quotas side by side.',
    'Hide Claude / GPT quota and show Gemini 5H + weekly together',
    'Gemini only active (click to show all quotas)',
    '5H + 7d'
  ];
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === 'en' || lang === 'zh-CN' || lang === 'zh-TW') continue;
    const pack = getLocalePack(lang);
    for (const key of newKeys) {
      const val = pack?.uiEntries?.[key];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${lang} translation for ${key}`);
      assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(val), false, `Forbidden middle dot in ${lang}: ${val}`);
    }
  }
});

test('QuickPopover skips rendering heavy Overview/Heatmap subtree while closed under native Popover (HC), preserves content during dismissal animation, and unmounts after exit', () => {
  let dashboardReads = 0;
  let closeTimerFn = null;
  const now = Date.now();
  const sampleDash = {
    requests: [{ id: 'q-1', conversationId: 'c1', timestampMs: now - 5000, model: 'Gemini 4 Neon (High)', inputTokens: 500, cacheReadTokens: 1500, outputTokens: 120, costUsd: 0.01, status: 'success' }]
  };
  const Popover = props => ({ type: 'native-popover', props, children: props.children });
  const ui = createPanelHarness(null, { multiAccount: false, titlebarQuickPanel: true, language: 'zh-CN' }, {
    Popover,
    dashboard: () => { dashboardReads++; return sampleDash; },
    setTimeout: (fn, ms) => { if (ms === 220) closeTimerFn = fn; return 77; }
  });

  const closedTree = ui.renderQuickPopover();
  assert.ok(ui.find(closedTree, 'agy-quick-popover'), 'JC shell stays mounted for native Popover anchor');
  assert.equal(ui.find(closedTree, 'agy-usage-heatmap'), null, 'Cold-closed QuickPopover must not render Overview/Heatmap');
  assert.equal(dashboardReads, 0, 'Cold-closed QuickPopover must not read or summarize dashboard rows on background ticks');

  const rootPopover = ui.findAll(closedTree, n => n.type === 'native-popover')[0];
  rootPopover.props.onOpenChange(true);
  const openTree = ui.renderQuickPopover();
  assert.ok(ui.find(openTree, 'agy-usage-heatmap'), 'Open QuickPopover renders Overview and Heatmap');
  assert.ok(dashboardReads > 0);

  // During 220ms dismissal exit animation, content stays mounted so card width/height do not collapse
  ui.findAll(openTree, n => n.type === 'native-popover')[0].props.onOpenChange(false);
  const dismissingTree = ui.renderQuickPopover();
  assert.ok(ui.find(dismissingTree, 'agy-usage-heatmap'), 'Dismissing QuickPopover keeps content mounted until exit animation finishes');

  // Once exit timer fires, background ticks stop re-rendering Overview/Heatmap again
  assert.equal(typeof closeTimerFn, 'function');
  closeTimerFn();
  dashboardReads = 0;
  const postExitTree = ui.renderQuickPopover();
  assert.equal(ui.find(postExitTree, 'agy-usage-heatmap'), null, 'Post-exit QuickPopover unmounts heavy body');
  assert.equal(dashboardReads, 0, 'Post-exit closed QuickPopover skips background dashboard reads');
});

test('accountPrivacyMode & Ultra 5x/20x tier persistence: eye toggles mask emails/aliases/notes on left & right and distinguish Ultra 5x vs Ultra 20x', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-privacy-ultra-'));
  try {
    const file = join(dir, 'accounts.json');
    const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
    const store = createAccountsStore(file, { vault });
    store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha User',
      tier: {
        id: 'g1-ultra-tier',
        name: 'Google AI Ultra',
        upgradeSubscriptionText: 'You are subscribed to the best Google AI plan.'
      }
    });
    const reloaded = createAccountsStore(file, { vault }).list();
    assert.equal(reloaded.accounts[0].tier.upgradeSubscriptionText, 'You are subscribed to the best Google AI plan.');

    const now = Date.now();
    const accounts = [
      {
        id: 'acct-u20',
        email: 'baipiaoshisange13@gmail.com',
        name: '九方辰',
        alias: '主力大号',
        note: '项目专用勿动',
        // Legacy saved Ultra entry without upgradeSubscriptionText — fused live via capabilities.tier!
        tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
        syncedAtMs: now - 15_000,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }]
      },
      {
        id: 'acct-u5',
        email: 'tstarlitf@gmail.com',
        name: 'tstarlitf',
        alias: '五倍小号',
        note: '备用额度池',
        tier: {
          id: 'g1-ultra-tier',
          name: 'Google AI Ultra',
          upgradeSubscriptionText: 'You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.',
          upgradeSubscriptionUri: 'https://one.google.com/explore-plan/gemini-advanced'
        },
        syncedAtMs: now - 120_000,
        groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.75, resetTimeMs: now + 3600_000 }] }]
      }
    ];

    const liveTier = {
      id: 'g1-ultra-tier',
      name: 'Google AI Ultra',
      upgradeSubscriptionText: 'You are subscribed to the best Google AI plan.'
    };
    const ui = createPanelHarness(
      { activeId: 'acct-u20', accounts },
      { multiAccount: true, accountViewMode: 'list', accountPrivacyMode: false, language: 'zh-CN' },
      {
        account: { groups: accounts[0].groups },
        capabilities: {
          email: 'baipiaoshisange13@gmail.com',
          name: '九方辰',
          planId: 'g1-ultra-tier',
          plan: 'Google AI Ultra',
          tier: liveTier
        }
      }
    );

    // 1. Ultra 20x (fused live) and Ultra 5x (persisted) render distinct labels & filter tabs
    let swTree = ui.renderSwitcher();
    ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
    swTree = ui.renderSwitcher();
    assert.ok(ui.collectText(ui.find(swTree, 'agy-account-row-acct-u20')).includes('Ultra 20x'));
    assert.ok(ui.collectText(ui.find(swTree, 'agy-account-row-acct-u5')).includes('Ultra 5x'));

    let quotasTree = ui.renderQuotas();
    assert.equal(ui.collectText(ui.find(quotasTree, 'agy-subscription-badge')).trim(), 'Google AI Ultra 20x');
    const tierTabsText = ui.collectText(ui.find(quotasTree, 'agy-account-tier-tabs'));
    assert.ok(tierTabsText.includes('Ultra 2'));
    assert.ok(tierTabsText.includes('Ultra 20x 1'));
    assert.ok(tierTabsText.includes('Ultra 5x 1'));

    // 2. Left eye button toggles accountPrivacyMode ON -> masks emails, email-derived names, aliases, and notes on both sides
    const leftEye = ui.find(swTree, 'agy-popover-privacy-toggle');
    assert.ok(leftEye);
    assert.equal(leftEye.props['aria-pressed'], false);
    leftEye.props.onClick();

    swTree = ui.renderSwitcher();
    assert.equal(ui.find(swTree, 'agy-popover-privacy-toggle').props['aria-pressed'], true);
    const swFullText = ui.collectText(swTree);
    assert.equal(swFullText.includes('baipiaoshisange13@gmail.com'), false);
    assert.equal(swFullText.includes('tstarlitf@gmail.com'), false);
    assert.equal(swFullText.includes('主力大号'), false);
    assert.equal(swFullText.includes('五倍小号'), false);
    assert.ok(swFullText.includes('ba***@gmail.com'));
    assert.ok(swFullText.includes('ts***@gmail.com'));
    assert.ok(swFullText.includes('九方辰'), 'Distinct profile display name remains readable');
    assert.ok(swFullText.includes('ts***'), 'Email-derived fallback display name is masked');

    quotasTree = ui.renderQuotas();
    const rightEye = ui.find(quotasTree, 'agy-account-privacy-toggle');
    assert.ok(rightEye);
    assert.equal(rightEye.props['aria-pressed'], true);
    const quotasText = ui.collectText(quotasTree);
    assert.equal(quotasText.includes('baipiaoshisange13@gmail.com'), false);
    assert.equal(quotasText.includes('tstarlitf@gmail.com'), false);
    assert.equal(quotasText.includes('主力大号'), false);
    assert.equal(quotasText.includes('项目专用勿动'), false);
    assert.equal(quotasText.includes('备用额度池'), false);
    assert.ok(quotasText.includes('ba***@gmail.com'));
    assert.ok(quotasText.includes('ts***@gmail.com'));
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/u.test(quotasText), false);
    // Ensure tooltips do not leak raw alias/note/email when masked
    const notePill = ui.find(quotasTree, 'agy-account-note-pill-acct-u20');
    assert.equal(String(notePill.props['data-pt-tip'] || '').includes('项目专用勿动'), false);
    for (const aliasNode of ui.findAll(quotasTree, n => n.props?.['data-testid'] === 'agy-account-alias-tag')) {
      assert.equal(aliasNode.props['data-pt-tip'], undefined);
    }

    // 3. Right eye button toggles accountPrivacyMode back OFF -> restores emails and notes
    rightEye.props.onClick();
    quotasTree = ui.renderQuotas();
    assert.equal(ui.find(quotasTree, 'agy-account-privacy-toggle').props['aria-pressed'], false);
    const restoredText = ui.collectText(quotasTree);
    assert.ok(restoredText.includes('baipiaoshisange13@gmail.com'));
    assert.ok(restoredText.includes('主力大号'));
    assert.ok(restoredText.includes('项目专用勿动'));

    // 4. Locale pack coverage for new privacy keys
    const privacyKeys = [
      'Mask emails and notes',
      'Show emails and notes',
      'Privacy masking mode',
      'Mask account emails, aliases, and notes across account switchers, quota views, and filters.'
    ];
    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang === 'en' || lang === 'zh-CN' || lang === 'zh-TW') continue;
      const pack = getLocalePack(lang);
      for (const key of privacyKeys) {
        const val = pack?.uiEntries?.[key];
        assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${lang} translation for ${key}`);
        assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(val), false, `Forbidden dot in ${lang}: ${val}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #436: GeminiSparkleIcon keeps identical hook count and order before and after img onError fallback', () => {
  const now = Date.now();
  const accounts = [{
    id: 'acct-1',
    email: 'alpha@example.com',
    name: 'Alpha',
    tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' },
    groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }]
  }];
  const ui = createPanelHarness(
    { activeId: 'acct-1', accounts },
    { multiAccount: true, accountViewMode: 'list', language: 'zh-CN' },
    { strictHooks: true, account: { groups: accounts[0].groups } }
  );

  // Render 1: renders gstatic <img> and invokes [useState, useId]
  const tree1 = ui.renderQuotas();
  const toggleBtn1 = ui.find(tree1, 'agy-hide-claude-quota-toggle');
  assert.ok(toggleBtn1);
  const img1 = ui.findAll(toggleBtn1, n => n.type === 'img')[0];
  assert.ok(img1, 'Initial GeminiSparkleIcon render must emit <img>');
  assert.equal(typeof img1.props.onError, 'function');
  const iconSigKey = [...ui.hookSignatures().keys()].find(k => k.includes('GeminiSparkleIcon'));
  assert.ok(iconSigKey, 'Strict hook tracker must record GeminiSparkleIcon');
  assert.equal(ui.hookSignatures().get(iconSigKey), 'useState,useId');

  // Trigger image load failure (e.g. offline/SSH window without gstatic access)
  img1.props.onError();

  // Render 2: switches to inline <svg> fallback with identical [useState, useId] hooks (no React Error #310)
  const tree2 = ui.renderQuotas();
  const toggleBtn2 = ui.find(tree2, 'agy-hide-claude-quota-toggle');
  const svg2 = ui.findAll(toggleBtn2, n => n.type === 'svg')[0];
  assert.ok(svg2, 'Fallback GeminiSparkleIcon render must emit <svg>');
  const clipPath = ui.findAll(svg2, n => n.type === 'clipPath')[0];
  assert.ok(clipPath?.props?.id && clipPath.props.id.startsWith('pt-gem-c-'));
  assert.equal(ui.hookSignatures().get(iconSigKey), 'useState,useId');
});

test('PR #433 audit edge cases: partial syncActive preserves enrichment, 5x->20x fuseActiveAccount/activePlanContext clears stale 5x fields, and agy-request-account hides email tooltip under privacy mode', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-pr433-audit-'));
  try {
    // 1. Local accounts store: partial syncActive preserves enrichment; new enrichment or changed tier replaces it cleanly
    const vault = createFakeVault({ 'gemini:antigravity': 'token-A' });
    const store = createAccountsStore(dir, { vault });
    store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: {
        id: 'g1-ultra-tier',
        name: 'Google AI Ultra',
        upgradeSubscriptionText: 'You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.',
        upgradeSubscriptionUri: 'https://one.google.com/explore-plan/gemini-advanced',
        multiplier: 5
      }
    });
    // Partial update omitting enrichment fields must preserve existing enrichment
    const afterPartial = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' }
    });
    assert.equal(afterPartial.accounts[0].tier.upgradeSubscriptionUri, 'https://one.google.com/explore-plan/gemini-advanced');
    assert.equal(afterPartial.accounts[0].tier.multiplier, 5);
    assert.match(afterPartial.accounts[0].tier.upgradeSubscriptionText, /upgrade to a higher/i);

    // Upgrade 5x -> 20x provides new enrichment without uri/multiplier -> must replace stale 5x fields
    const afterUpgrade = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: {
        id: 'g1-ultra-tier',
        name: 'Google AI Ultra',
        upgradeSubscriptionText: 'You are subscribed to the best Google AI plan.'
      }
    });
    assert.equal(afterUpgrade.accounts[0].tier.upgradeSubscriptionText, 'You are subscribed to the best Google AI plan.');
    assert.equal(afterUpgrade.accounts[0].tier.upgradeSubscriptionUri, undefined);
    assert.equal(afterUpgrade.accounts[0].tier.multiplier, undefined);

    // Plan downgrade to Pro changes id/name -> must clear old Ultra enrichment
    const afterPlanChange = store.syncActive({
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }
    });
    assert.deepEqual(afterPlanChange.accounts[0].tier, { id: 'g1-pro-tier', name: 'Google AI Pro' });

    // 2. SSH accounts store (Scheme B managed + Scheme A unmanaged): same tier enrichment merge semantics
    const sshSlots = new Map();
    const sshVault = {
      supported: true,
      backend: 'win32-credman',
      probe: () => ({ supported: true, backend: 'win32-credman', reason: '' }),
      sshTargetFor: (h, id) => `ssh:${h}:${id}`,
      has: t => sshSlots.has(t),
      inspect: t => sshSlots.has(t) ? { exists: true, hash: 'H_SSH_A', email: 'alpha@example.com', refreshHash: 'R_SSH_A' } : { exists: false, hash: '' },
      writeTargetEnvelope: (t, env) => { sshSlots.set(t, env); return { ok: true, hash: 'H_SSH_A', email: 'alpha@example.com', refreshHash: 'R_SSH_A' }; }
    };
    const sshRemote = {
      accountInspect: async () => ({
        exists: true,
        fileSupported: true,
        safeToSwitch: true,
        platform: 'linux',
        email: 'alpha@example.com',
        hash: 'H_SSH_A',
        refreshHash: 'R_SSH_A',
        lsPids: [101]
      }),
      accountReadEnvelope: async () => ({ ok: true, envelope: '{}', hash: 'H_SSH_A', refreshHash: 'R_SSH_A' })
    };
    const sshStore = createSshHostAccountsManager(dir, { vault: sshVault, remote: sshRemote });
    await sshStore.syncActive('devbox', {
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: {
        id: 'g1-ultra-tier',
        name: 'Google AI Ultra',
        upgradeSubscriptionText: 'You are subscribed to the best Google AI plan.'
      }
    });
    const sshAfterPartial = await sshStore.syncActive('devbox', {
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' }
    });
    assert.equal(sshAfterPartial.accounts[0].tier.upgradeSubscriptionText, 'You are subscribed to the best Google AI plan.');
    // Scheme A unmanaged fallback also preserves enrichment on partial syncActive
    const sshUnmanaged = createSshHostAccountsManager(dir, { vault: { supported: false, probe: () => ({ supported: false, reason: 'no-vault' }) } });
    const schemeAPartial = await sshUnmanaged.syncActive('devbox', {
      email: 'alpha@example.com',
      name: 'Alpha',
      tier: { id: 'g1-ultra-tier', name: 'Google AI Ultra' }
    });
    assert.equal(schemeAPartial.accounts[0].tier.upgradeSubscriptionText, 'You are subscribed to the best Google AI plan.');

    // 3. fuseActiveAccount & activePlanContext: upgrading persisted Ultra 5x -> live Ultra 20x clears stale 5x uri/multiplier
    const now = Date.now();
    const stale5xAcct = {
      id: 'acct-upgraded',
      email: 'upgraded@example.com',
      name: 'Upgraded User',
      alias: '主力大号',
      tier: {
        id: 'g1-ultra-tier',
        name: 'Google AI Ultra',
        upgradeSubscriptionText: 'You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.',
        upgradeSubscriptionUri: 'https://one.google.com/explore-plan/gemini-advanced',
        multiplier: 5
      },
      syncedAtMs: now - 10_000,
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] }]
    };
    const live20xTier = {
      id: 'g1-ultra-tier',
      name: 'Google AI Ultra',
      upgradeSubscriptionText: 'You are subscribed to the best Google AI plan.'
    };
    const ui = createPanelHarness(
      {
        activeId: 'acct-upgraded',
        accounts: [
          stale5xAcct,
          { id: 'acct-other', email: 'other@example.com', name: 'Other', alias: '小号', tier: { id: 'g1-pro-tier', name: 'Google AI Pro' }, groups: [] }
        ]
      },
      { multiAccount: true, accountViewMode: 'list', accountPrivacyMode: false, language: 'zh-CN' },
      {
        account: { groups: stale5xAcct.groups },
        capabilities: {
          email: 'upgraded@example.com',
          name: 'Upgraded User',
          planId: 'g1-ultra-tier',
          plan: 'Google AI Ultra',
          tier: live20xTier
        }
      }
    );
    let swTree = ui.renderSwitcher();
    ui.find(swTree, 'agy-account-switcher-trigger').props.onClick();
    swTree = ui.renderSwitcher();
    const rowText = ui.collectText(ui.find(swTree, 'agy-account-row-acct-upgraded'));
    assert.ok(rowText.includes('Ultra 20x'), `Expected fused account row to show Ultra 20x, got: ${rowText}`);
    assert.equal(rowText.includes('Ultra 5x'), false, `Stale Ultra 5x must be cleared on upgrade, got: ${rowText}`);

    const quotasTree = ui.renderQuotas();
    assert.equal(ui.collectText(ui.find(quotasTree, 'agy-subscription-badge')).trim(), 'Google AI Ultra 20x');
    const tabsText = ui.collectText(ui.find(quotasTree, 'agy-account-tier-tabs'));
    assert.ok(tabsText.includes('Ultra 20x 1'));
    assert.equal(tabsText.includes('Ultra 5x'), false);

    // activePlanContext() in EventTable cost header tooltip reflects live Ultra 20x over stale persisted 5x
    const dash = {
      activeAccountEmail: 'upgraded@example.com',
      accountEmails: ['upgraded@example.com', 'other@example.com'],
      requests: [
        { id: 'r1', model: 'Gemini 4 Neon', timestampMs: now - 20_000, status: 'success', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, costUsd: 0.01, accountEmail: 'upgraded@example.com' },
        { id: 'r2', model: 'Claude Opus 5.5', timestampMs: now - 10_000, status: 'error', error: 'timeout', inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, accountEmail: 'other@example.com' },
        { id: 'r3', model: 'Gemini 4 Neon', timestampMs: now - 5_000, status: 'success', inputTokens: 500, cacheReadTokens: 0, outputTokens: 100, costUsd: 0.005, accountEmail: '' }
      ]
    };
    const reqTreeInitial = ui.renderEventTable(dash, false);
    const costHeader = ui.findAll(reqTreeInitial, n => n.type === 'th' && typeof n.props?.className === 'string' && n.props.className.includes('pt-cost-th'))[0];
    assert.ok(String(costHeader?.props?.['data-pt-tip'] || '').includes('Google AI Ultra 20x'), 'activePlanContext must prefer live Ultra 20x over stale persisted Ultra 5x');

    // 4. EventTable agy-request-account tooltip omits raw email under accountPrivacyMode=true
    ui.find(reqTreeInitial, 'agy-account-filter-all').props.onClick();
    const reqAllPublic = ui.renderEventTable(dash, false);
    const publicBadges = ui.findAll(reqAllPublic, n => n.props?.['data-testid'] === 'agy-request-account');
    assert.equal(publicBadges.length, 3);
    assert.equal(publicBadges[0].props['data-pt-tip'], 'upgraded@example.com');
    assert.equal(publicBadges[1].props['data-pt-tip'], 'other@example.com');
    assert.ok(String(publicBadges[2].props['data-pt-tip'] || '').includes('历史请求'));

    ui.setOptions({ accountPrivacyMode: true });
    const reqAllPrivate = ui.renderEventTable(dash, false);
    const privateBadges = ui.findAll(reqAllPrivate, n => n.props?.['data-testid'] === 'agy-request-account');
    assert.equal(privateBadges.length, 3);
    assert.equal(privateBadges[0].props['data-pt-tip'], undefined, 'Attributed request row must not leak raw email in data-pt-tip under privacy mode');
    assert.equal(privateBadges[1].props['data-pt-tip'], undefined, 'Attributed error/request row must not leak raw email in data-pt-tip under privacy mode');
    assert.ok(String(privateBadges[2].props['data-pt-tip'] || '').includes('历史请求'), 'Unattributed historical tooltip remains intact');
    assert.equal(ui.collectText(reqAllPrivate).includes('upgraded@example.com'), false);
    assert.equal(ui.collectText(reqAllPrivate).includes('other@example.com'), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #836: Settings renders the forced permission switch, saves it, resets it, and warns with full access', () => {
  const defaults = { enabled: true, language: 'zh-CN', externalSubagents: false, externalWorkerTarget: '', externalPermission: 'read-only', externalForcePermission: false, externalAllowModelOverride: false };
  const changes = [];
  const ui = createPanelHarness(null, { ...defaults, externalSubagents: true, externalPermission: 'full-access' }, { defaults, onChange: patch => changes.push(patch) });
  ui.find(ui.renderSettings(), 'agy-settings-cat-beta').props.onClick();
  const sw = ui.find(ui.renderSettings(), 'agy-setting-externalForcePermission');
  assert.equal(sw.props.checked, false);
  assert.ok(ui.find(ui.renderSettings(), 'agy-setting-externalPermission-warning'));
  sw.props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { externalForcePermission: true });
  const tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-externalForcePermission').props.checked, true);
  assert.equal(ui.find(tree, 'agy-setting-externalPermission-warning'), null, 'the old note about explicit requests no longer applies');
  const row = ui.find(tree, 'agy-setting-row-externalForcePermission');
  assert.ok(ui.collectText(row).includes('始终使用上方权限'));
  assert.ok(ui.collectText(row).includes('访问本机文件和网络并运行命令'));

  ui.setOptions({ externalSubagents: false, externalPermission: 'read-only' });
  changes.length = 0;
  ui.find(ui.renderSettings(), 'agy-section-reset-beta-assist').props.onClick();
  assert.deepEqual(changes.map(c => ({ ...c })), [{ externalForcePermission: false }]);

  const panels = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  const keys = [/forceLabel=text\('[^']+','([^']+)'\)/, /forceDesc=text\('[^']+','([^']+)'\)/].map(re => re.exec(panels)[1]).concat('Remove this local record');
  for (const lang of SUPPORTED_LANGUAGES.filter(item => !['en', 'zh-CN', 'zh-TW'].includes(item))) for (const key of keys) {
    const value = getLocalePack(lang).uiEntries[key];
    assert.ok(value && value !== key, `${lang}: ${key}`);
    assert.doesNotMatch(value, /[\u00b7\u2022\u2027\u30fb]/);
  }
});

test('Issue #422: Settings renders externalAllowModelOverride toggle under ExternalSubagentsSection, updates option, resets via beta-assist, and localizes across all 13 languages', () => {
  const changes = [];
  const defaults = {
    enabled: true,
    language: 'zh-CN',
    externalSubagents: false,
    externalWorkerTarget: '',
    externalPermission: 'read-only',
    externalAllowModelOverride: false,
    externalWorkerEffort: '',
    externalCodexEffort: '',
    externalClaudeEffort: '',
    externalCodexServiceTier: ''
  };
  const ui = createPanelHarness(null, { ...defaults, externalSubagents: false }, {
    defaults,
    onChange: patch => changes.push(patch)
  });

  // Hidden when externalSubagents is off
  let tree = ui.renderSettings();
  ui.find(tree, 'agy-settings-cat-beta').props.onClick();
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-row-externalAllowModelOverride'), null);

  // Visible right under externalPermission when externalSubagents is on
  ui.setOptions({ externalSubagents: true });
  tree = ui.renderSettings();
  const row = ui.find(tree, 'agy-setting-row-externalAllowModelOverride');
  const sw = ui.find(tree, 'agy-setting-externalAllowModelOverride');
  assert.ok(row, 'externalAllowModelOverride row must render inside ExternalSubagentsSection');
  assert.ok(sw, 'externalAllowModelOverride switch must render');
  assert.equal(sw.props.checked, false);
  assert.ok(ui.collectText(row).includes('允许主会话覆写模型与挡位'));
  assert.ok(ui.collectText(row).includes('关闭时锁定上方所选模型与挡位'));

  // Toggle ON invokes env.change({ externalAllowModelOverride: true })
  sw.props.onCheckedChange(true);
  assert.deepEqual({ ...changes.at(-1) }, { externalAllowModelOverride: true });
  tree = ui.renderSettings();
  assert.equal(ui.find(tree, 'agy-setting-externalAllowModelOverride').props.checked, true);

  // Section reset button on Assistance & agents resets externalAllowModelOverride back to false
  changes.length = 0;
  ui.setOptions({ externalSubagents: false, externalAllowModelOverride: true });
  tree = ui.renderSettings();
  const resetBtn = ui.find(tree, 'agy-section-reset-beta-assist');
  assert.ok(resetBtn, 'Assistance & agents section must detect externalAllowModelOverride as dirty');
  resetBtn.props.onClick();
  assert.deepEqual(changes.map(c => ({ ...c })), [{ externalAllowModelOverride: false }]);

  // All 13 languages translate both new keys without forbidden middle dots
  const titleZh = '允许主会话覆写模型与挡位';
  const descZh = '关闭时锁定上方所选模型与挡位，防止主会话擅自切换其他模型；开启后允许主会话按任务动态指定。';
  assert.equal(toZhTw(titleZh), '允許主會話覆寫模型與擋位');
  assert.equal(toZhTw(descZh), '關閉時鎖定上方所選模型與擋位，防止主會話擅自切換其他模型；開啟後允許主會話按任務動態指定。');
  const keys = [
    'Allow main chat to override model & effort',
    'When off, locks the selected model and effort above so the main chat cannot switch models on its own; turn on to let it choose dynamically.'
  ];
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === 'en' || lang === 'zh-CN' || lang === 'zh-TW') continue;
    const pack = getLocalePack(lang);
    for (const key of keys) {
      const val = pack?.uiEntries?.[key];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${lang} translation for ${key}`);
      assert.notEqual(val, key, `Untranslated ${lang} key: ${key}`);
      assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(val), false, `Forbidden dot in ${lang}: ${val}`);
    }
  }
});

test('account switch failure reasons propagate from relaunch-ack to credentialMismatch banners across all locales', async () => {
  const cases = [
    ['credential-writers-still-running', '外部凭据进程', 'another process may update your credentials'],
    ['profile-cleanup-failed', 'app_storage.json', 'app_storage.json'],
    ['elevated-process-running', '管理员权限', 'Administrator'],
    ['credential-readback-mismatch', '校验不一致', 'could not verify the credentials']
  ];

  for (const [reason, zhSnippet, enSnippet] of cases) {
    const dir = mkdtempSync(join(tmpdir(), 'agy-switch-reason-'));
    try {
      const scopePath = join(dir, 'credential-user-scope');
      writeFileSync(scopePath, 'scope');
      const appStoragePath = join(dir, 'app_storage.json');
      writeFileSync(appStoragePath, '{}\n', 'utf8');
      let clock = 1_700_000_000_000;
      const slots = new Map();
      const makeTok = (email, at, rt) => JSON.stringify({ email, access_token: at, refresh_token: rt });
      const hashOf = raw => createHash('sha256').update(raw).digest('hex').slice(0, 12);
      const parseMeta = raw => {
        try {
          const obj = JSON.parse(raw);
          return { email: String(obj.email || '').toLowerCase(), refreshHash: hashOf(String(obj.refresh_token || '')) };
        } catch { return { email: '', refreshHash: '' }; }
      };
      const vault = {
        supported: true,
        backend: 'win32-credman',
        probe: () => ({ supported: true, backend: 'win32-credman', reason: '' }),
        has: t => slots.has(t),
        inspect(t) {
          if (!slots.has(t)) return { exists: false, hash: '' };
          const raw = slots.get(t);
          const { email, refreshHash } = parseMeta(raw);
          return { exists: true, hash: hashOf(raw), ...(email ? { email } : {}), ...(refreshHash ? { refreshHash } : {}) };
        },
        copy(from, to) {
          if (!slots.has(from)) return { ok: false, error: 'missing' };
          const raw = slots.get(from);
          const { email, refreshHash } = parseMeta(raw);
          slots.set(to, raw);
          return { ok: true, bytes: raw.length, hash: hashOf(raw), ...(email ? { email } : {}), ...(refreshHash ? { refreshHash } : {}) };
        },
        remove: t => { slots.delete(t); return { ok: true }; },
        saveActiveTo(id, opts) { return this.copy('gemini:antigravity', `agy-powertools:account:${id}`, opts); },
        restoreToActive(id, opts) { return this.copy(`agy-powertools:account:${id}`, 'gemini:antigravity', opts); },
        hasSaved(id) { return this.has(`agy-powertools:account:${id}`); },
        inspectSaved(id) { return this.inspect(`agy-powertools:account:${id}`); },
        inspectActive() { return this.inspect('gemini:antigravity'); },
        removeSaved(id) { return this.remove(`agy-powertools:account:${id}`); }
      };
      const winEnv = { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:43001' };
      const relaunchOpts = [];
      const store = createAccountsStore(dir, {
        vault,
        platform: 'win32',
        env: winEnv,
        appStoragePath,
        scopePath,
        now: () => clock,
        relaunch: async opts => { relaunchOpts.push(opts); return { scheduled: true }; }
      });
      slots.set('gemini:antigravity', makeTok('target@example.com', 'at-t', 'rt-t'));
      const targetSnap = store.syncActive({ email: 'target@example.com', name: 'Target' });
      const targetId = targetSnap.activeId;
      slots.set('gemini:antigravity', makeTok('alpha@example.com', 'at-a', 'rt-a'));
      store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });

      // Attempt switching to targetId, and simulate relaunch-worker writing failedSwitchId with specific reason
      await store.switchAccount(targetId, { triggerRelaunch: true });
      const switchId = relaunchOpts.at(-1).credentialSwitch.switchId;
      writeFileSync(join(dir, 'relaunch-ack.json'), JSON.stringify({
        ok: false,
        state: 'launched',
        failedSwitchId: switchId,
        reason,
        at: clock + 800
      }));
      winEnv.ANTIGRAVITY_LS_ADDRESS = '127.0.0.1:43002';
      clock += 2000;
      const failedSnap = store.syncActive({ email: 'alpha@example.com', name: 'Alpha' });
      assert.equal(failedSnap.switchMismatch?.reason, reason);
      assert.equal(failedSnap.credentialMismatch?.reason, reason);
      assert.equal(failedSnap.credentialMismatch?.afterSwitch, true);

      // Verify UI banners in both zh-CN (with privacy masking) and en
      const zhUi = createPanelHarness(failedSnap, { enabled: true, multiAccount: true, accountPrivacyMode: true, language: 'zh-CN' }, {
        capabilities: { email: 'alpha@example.com', name: 'Alpha' }
      });
      let sw = zhUi.renderSwitcher();
      zhUi.find(sw, 'agy-account-switcher-trigger').props.onClick();
      sw = zhUi.renderSwitcher();
      const popTextZh = zhUi.collectText(zhUi.find(sw, 'agy-popover-credential-mismatch'));
      const pageTextZh = zhUi.collectText(zhUi.find(zhUi.renderQuotas(), 'agy-credential-mismatch'));
      assert.ok(popTextZh.includes(zhSnippet), `Popover zh-CN banner should include ${zhSnippet}: ${popTextZh}`);
      assert.ok(pageTextZh.includes(zhSnippet), `Overview zh-CN banner should include ${zhSnippet}: ${pageTextZh}`);
      assert.ok(popTextZh.includes('ta***@example.com'), 'Privacy mode must mask targetEmail in diagnostic banner');
      assert.equal(popTextZh.includes('target@example.com'), false);

      const enUi = createPanelHarness(failedSnap, { enabled: true, multiAccount: true, accountPrivacyMode: false, language: 'en' }, {
        capabilities: { email: 'alpha@example.com', name: 'Alpha' }
      });
      const pageTextEn = enUi.collectText(enUi.find(enUi.renderQuotas(), 'agy-credential-mismatch'));
      assert.ok(pageTextEn.includes(enSnippet), `Overview en banner should include ${enSnippet}: ${pageTextEn}`);
      assert.ok(pageTextEn.includes('target@example.com'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const newKeys = [
    'Powertools stopped the account switch because another process may update your credentials. Close the process (for example, the agy CLI or another editor’s language_server) and try again.',
    'Powertools could not switch accounts because another process locked app_storage.json or the credential scope files. Close the application using those files and try again.',
    'Powertools could not close Antigravity or language_server because it was running as Administrator. Close it manually and try switching accounts again.',
    'Powertools could not verify the credentials it just saved. Another tool may have overwritten them. Close any tools that manage these credentials and try again.'
  ];
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang === 'en' || lang === 'zh-CN' || lang === 'zh-TW') continue;
    const pack = getLocalePack(lang);
    for (const key of newKeys) {
      const val = pack?.uiEntries?.[key];
      assert.ok(typeof val === 'string' && val.trim().length > 0, `Missing ${lang} translation for ${key}`);
      assert.notEqual(val, key, `Untranslated ${lang} key: ${key}`);
      assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(val), false, `Forbidden dot in ${lang}: ${val}`);
    }
  }
});

test('Issue #496: Overview and SubagentWorkspace demote non-running entries from active to recent and disable running controls', () => {
  const staleActive = {
    sessionId: 'codex_ui_stale',
    role: 'Stale Codex Worker',
    backend: 'codex',
    status: 'stale',
    startedAt: Date.now() - 60_000,
    durationMs: 4000
  };
  const ui = createPanelHarness(null, { enabled: true, externalSubagents: true }, {
    externalWorkers: () => ({ ok: true, active: [staleActive], recent: [] }),
    externalWorkerDetail: () => ({
      ...staleActive,
      turns: [{ status: 'stale', prompt: 'Investigate deadlock', durationMs: 4000 }]
    }),
    clearExternalWorkers: async () => ({ ok: true, active: [], recent: [] }),
    abortExternalWorker: async () => ({ ok: true })
  });

  const ov = ui.renderOverviewExternalWorkers();
  assert.ok(ui.find(ov, `agy-external-worker-row-${staleActive.sessionId}`));
  assert.ok(ui.find(ov, 'agy-external-overview-clear'), 'demoted stale worker must be clearable in Overview');

  const ws = ui.renderSubagentWorkspace({ initialSessionId: staleActive.sessionId });
  assert.ok(ui.find(ws, 'agy-subws-clear'), 'demoted stale worker must appear in Completed/recent with Clear button');
  assert.equal(ui.find(ws, 'agy-ext-subagent-stop'), null, 'Stop button must not render for stale worker');
  assert.equal(ui.find(ws, 'agy-subws-live-status'), null, 'live running indicator must not render for stale worker');
  assert.ok(ui.find(ws, 'agy-ext-subagent-send'), 'Send button must stay available when selected worker is stale');
});

test('accountSupportsModel and rankAutoSwitchCandidates allow paid accounts where Argon shares the Gemini quota group while still blocking Free tier', () => {
  const now = 1_700_000_000_000;
  const sharedArgonPro = {
    id: 'pro-shared-argon', email: 'pro@example.com', disabled: false, hasCredential: true,
    tier: { id: 'g1-pro-tier', name: 'Google AI Pro' },
    availableModels: ['Gemini 4 Argon (High)', 'Gemini 4 Neon (High)'],
    groups: [
      { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] },
      { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: now + 3600_000 }] },
    ],
  };
  const freeGeminiOnly = {
    ...sharedArgonPro,
    id: 'free-gemini', email: 'free@example.com',
    tier: { id: 'g1-free-tier', name: 'Free' },
    availableModels: [],
  };
  assert.equal(accountSupportsModel(sharedArgonPro, 'Gemini 4 Argon (High)', 'gemini'), true);
  assert.equal(accountSupportsModel(freeGeminiOnly, 'Gemini 4 Argon (High)', 'gemini'), false);
  assert.equal(accountSupportsModel(freeGeminiOnly, 'Orchestrator (Argon)', 'gemini'), false);
  assert.deepEqual(
    rankAutoSwitchCandidates([sharedArgonPro, freeGeminiOnly], 'active', 'gemini', now, 0.05, {
      activeModel: 'Gemini 4 Argon (High)',
      autoSwitchQuotaGroup: 'active',
    }).map(r => r.acct.id),
    ['pro-shared-argon']
  );
  assert.deepEqual(
    rankAutoSwitchCandidates([sharedArgonPro, freeGeminiOnly], 'active', 'gemini', now, 0.05, {
      activeModel: 'Gemini 4 Argon (High)',
      autoSwitchQuotaGroup: 'any',
    }).map(r => r.acct.id),
    ['pro-shared-argon']
  );
});

test('Issue #833: auto-switch matches orchestrators, ignores disabled models, and falls back to quota for external models', async () => {
  const { accountSupportsModel, rankAutoSwitchCandidates, resolveModelQuotaGroup } = await import('../lib/account-helpers.mjs');
  const groups = [
    { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9 }] },
    { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.9 }] }
  ];
  const account = (id, availableModels, tier = 'Google AI Pro') => ({ id, email: `${id}@example.com`, hasCredential: true, tier: { name: tier }, groups, availableModels });
  const pro = account('pro', ['gemini-4-neon-high', 'gemini-4-carbon-high', 'gemini-pro-orchestrator-neon', 'gemini-pro-orchestrator', 'claude-opus-5-5-high']);
  const trial = account('trial', ['gemini-4-hydrogen-high', 'gemini-4-neon-disabled', 'gemini-4-carbon-disabled', 'gemini-pro-orchestrator-neon-disabled', 'claude-opus-5-5-disabled']);
  const carbonOnly = account('carbon', ['gemini-4-neon-high', 'gemini-4-carbon-high', 'gemini-pro-orchestrator']);
  const free = account('free', undefined, 'Free');

  for (const model of ['Orchestrator (Neon)', 'Orchestrator (Carbon)', 'Orchestrator']) {
    assert.equal(resolveModelQuotaGroup(model), 'gemini', model);
    assert.equal(accountSupportsModel(pro, model, 'gemini'), true, model);
    assert.equal(accountSupportsModel(trial, model, 'gemini'), false, model);
    assert.equal(accountSupportsModel(free, model, 'gemini'), false, model);
  }
  assert.equal(accountSupportsModel(carbonOnly, 'Orchestrator (Carbon)', 'gemini'), true);
  assert.equal(accountSupportsModel(carbonOnly, 'Orchestrator (Neon)', 'gemini'), false);
  for (const model of ['Gemini Neon (High)', 'Gemini 4 Carbon (High)', 'Claude Opus 5.5']) {
    assert.equal(accountSupportsModel(pro, model), true, model);
    assert.equal(accountSupportsModel(trial, model), false, model);
  }
  assert.equal(accountSupportsModel(trial, 'Gemini Hydrogen (High)', 'gemini'), true);
  // A list with only disabled models supports none of them.
  assert.equal(accountSupportsModel(account('none', ['gemini-4-neon-disabled']), 'Gemini Neon (High)', 'gemini'), false);

  const rank = (activeModel, options = {}) => rankAutoSwitchCandidates([{ ...pro, id: 'active' }, pro, trial], 'active', 'gemini', Date.now(), 0.05, { activeModel, ...options }).map(row => row.acct.id);
  assert.deepEqual(rank('Orchestrator (Neon)'), ['pro']);
  assert.deepEqual(rank('Orchestrator (Neon)', { autoSwitchQuotaGroup: 'active' }), ['pro']);
  assert.deepEqual(rank('Gemini Neon (High)'), ['pro']);
  assert.deepEqual(rank('DeepSeek V4').sort(), ['pro', 'trial']);
});
