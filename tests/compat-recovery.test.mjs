import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { createSettingsStore } from '../lib/settings.mjs';
import { createUpdateCheckStore } from '../lib/updates.mjs';
import { createCompatibilityRecoveryCoordinator, updateStatus } from '../lib/update-manager.mjs';
import { installationPaths } from '../lib/lifecycle.mjs';
import { nativeBundleHash, startNativeIntegration } from '../lib/native-host.mjs';

function makeHarness({
  dir = mkdtempSync(join(tmpdir(), 'agy-compat-recovery-')),
  currentVersion = '2.20.6',
  initialSettings = { enabled: true, autoCheckUpdates: true, autoInstallUpdates: true, updateChannel: 'stable' },
  remoteSsh = false,
  startNow = 1_700_000_000_000,
  check,
  getUpdateStatus = async () => ({ status: 'idle' }),
  installUpdate = async ({ expectedVersion, attemptId }) => ({ status: 'preparing', version: expectedVersion, attemptId }),
  retryIntervalMs = 30 * 60 * 1000,
  rateLimitBackoffMs = 60 * 60 * 1000,
  errorBackoffMs = 5 * 60 * 1000
} = {}) {
  let clock = startNow;
  const now = () => clock;
  const advance = ms => { clock += ms; };
  const settings = createSettingsStore(dir);
  settings.set(initialSettings);
  const checkCalls = [];
  const updateChecks = createUpdateCheckStore(dir, {
    now,
    check: async opts => {
      checkCalls.push(opts);
      return check ? check(opts) : { status: 'current', version: currentVersion, channel: opts.channel || 'stable' };
    }
  });
  updateChecks.setChannel(settings.get().updateChannel);
  const installCalls = [];
  const statuses = [];
  const coordinator = createCompatibilityRecoveryCoordinator({
    currentVersion,
    home: dir,
    settings,
    updateChecks,
    remoteSsh,
    now,
    getUpdateStatus,
    installUpdate: async opts => {
      installCalls.push(opts);
      return installUpdate(opts);
    },
    onStatus: msg => statuses.push(msg),
    retryIntervalMs,
    rateLimitBackoffMs,
    errorBackoffMs
  });
  return {
    dir,
    settings,
    updateChecks,
    coordinator,
    checkCalls,
    installCalls,
    statuses,
    now,
    advance,
    cleanup: () => rmSync(dir, { recursive: true, force: true })
  };
}

test('createCompatibilityRecoveryCoordinator auto-installs same-major fix when compatibility fails and avoids duplicate attempts', async () => {
  const h = makeHarness({
    currentVersion: '2.20.6',
    check: async ({ channel }) => ({
      status: 'available',
      version: '2.20.7',
      channel,
      canInstall: true,
      releaseUrl: 'https://github.com/WhiteBr1ck/agy-powertools/releases/tag/v2.20.7',
      notes: 'Support Antigravity 2.41.1'
    })
  });
  try {
    const first = await h.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
    assert.equal(first.action, 'installing');
    assert.equal(first.version, '2.20.7');
    assert.match(first.attemptId, /^compat-/);
    assert.equal(h.checkCalls.length, 1);
    assert.equal(h.installCalls.length, 1);
    assert.equal(h.installCalls[0].expectedVersion, '2.20.7');
    assert.equal(h.installCalls[0].channel, 'stable');
    assert.equal(h.installCalls[0].canStart(), true);
    assert.ok(h.statuses.some(line => line.includes('v2.20.7')));

    // Immediate next poll is inside cooldown and already attempted
    const second = await h.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
    assert.equal(second.action, 'skip');
    assert.equal(second.reason, 'cooldown');
    assert.equal(h.checkCalls.length, 1);
    assert.equal(h.installCalls.length, 1);

    // Even after retry interval elapses, the exact same attempted version is not auto-installed again
    h.advance(31 * 60 * 1000);
    const third = await h.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
    assert.equal(third.action, 'skip');
    assert.equal(third.reason, 'already-attempted');
    assert.equal(h.checkCalls.length, 2);
    assert.equal(h.installCalls.length, 1);
  } finally {
    h.cleanup();
  }
});

test('install rate limiting blocks cached retries for a full hour even across client changes', async t => {
  let limited = true;
  const h = makeHarness({
    check: async () => ({ status: 'available', version: '2.20.7', canInstall: true }),
    installUpdate: async () => {
      if (limited) throw Object.assign(new Error('limited'), { code: 'RATE_LIMITED' });
      return { status: 'preparing' };
    }
  });
  t.after(h.cleanup);
  assert.equal((await h.coordinator.report({ clientVersion: '2.41.1' })).reason, 'rate-limited');
  limited = false;
  for (const elapsed of [0, 1800000, 1799999]) {
    h.advance(elapsed);
    assert.equal((await h.coordinator.report({ clientVersion: '2.41.2' })).reason, 'cooldown');
    assert.equal(h.installCalls.length, 1);
    assert.equal(h.checkCalls.length, 1);
  }
  h.advance(1);
  assert.equal((await h.coordinator.report()).action, 'installing');
  assert.equal(h.installCalls.length, 2);
});

for (const status of ['failed', 'rolled-back']) {
  test(`recovery survives restart after ${status} status expires and accepts a newer release`, async t => {
    let version = '2.20.7';
    const check = async () => ({ status: 'available', version, canInstall: true });
    const first = makeHarness({ check, startNow: Date.now() - 31 * 60000 });
    t.after(first.cleanup);
    const { attemptId } = await first.coordinator.report();
    assert.ok(attemptId);
    first.coordinator.dispose();
    const state = join(installationPaths(first.dir).data, 'update-state.json');
    writeFileSync(state, JSON.stringify({ status, version, attemptId, at: first.now() }));
    assert.equal((await updateStatus(first.dir, '2.20.6')).status, 'idle');
    const restarted = makeHarness({ dir: first.dir, check, startNow: Date.now(), getUpdateStatus: updateStatus });
    assert.equal((await restarted.coordinator.report()).reason, 'already-attempted');
    assert.equal(restarted.installCalls.length, 0);
    version = '2.20.8';
    restarted.advance(31 * 60000);
    assert.equal((await restarted.coordinator.report()).action, 'installing');
    assert.deepEqual(restarted.installCalls.map(call => call.expectedVersion), [version]);
  });
}

test('recovery attempts expire after a day and a healthy restart clears persisted protection', async t => {
  const check = async () => ({ status: 'available', version: '2.20.7', canInstall: true });
  const h = makeHarness({ check, installUpdate: async () => { throw new Error('failed'); } });
  t.after(h.cleanup);
  assert.equal((await h.coordinator.report()).reason, 'install-error');
  h.advance(24 * 3600000);
  assert.equal((await h.coordinator.report()).reason, 'install-error');
  h.coordinator.dispose();
  const restart = () => makeHarness({ dir: h.dir, check, startNow: h.now() });
  const healthy = restart();
  healthy.coordinator.reset();
  healthy.coordinator.dispose();
  assert.equal((await restart().coordinator.report()).action, 'installing');
});

test('createCompatibilityRecoveryCoordinator respects enabled, autoCheckUpdates, autoInstallUpdates, remoteSsh, dismissedVersion, and cross-major guards', async () => {
  const h = makeHarness({
    currentVersion: '2.20.6',
    initialSettings: { enabled: true, autoCheckUpdates: true, autoInstallUpdates: false, updateChannel: 'stable' },
    check: async ({ channel }) => ({
      status: 'available',
      version: '2.20.7',
      channel,
      canInstall: true
    })
  });
  try {
    // autoInstallUpdates=false checks & logs once, does NOT install
    const avail = await h.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
    assert.equal(avail.action, 'available');
    assert.equal(avail.version, '2.20.7');
    assert.equal(h.installCalls.length, 0);
    assert.equal(h.statuses.filter(s => s.includes('v2.20.7')).length, 1);
    assert.match(h.statuses[0], /尚未确认.*下载并运行安装程序.*重启 Antigravity/);
    assert.doesNotMatch(h.statuses[0], /面板|兼容更新/);

    // Turning autoInstallUpdates=true installs immediately from cached update-check.json without waiting for cooldown
    h.settings.set({ autoInstallUpdates: true });
    const installed = await h.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
    assert.equal(installed.action, 'installing');
    assert.equal(installed.version, '2.20.7');
    assert.equal(h.checkCalls.length, 1);
    assert.equal(h.installCalls.length, 1);
  } finally {
    h.cleanup();
  }

  // Disabled / autoCheckUpdates=false / remoteSsh perform zero checks
  for (const [label, opts, expectedReason] of [
    ['remoteSsh', { remoteSsh: true }, 'ssh-remote'],
    ['disabled', { initialSettings: { enabled: false, autoCheckUpdates: true, autoInstallUpdates: true } }, 'disabled'],
    ['autoCheckUpdates=false', { initialSettings: { enabled: true, autoCheckUpdates: false, autoInstallUpdates: true } }, 'auto-check-disabled']
  ]) {
    const sub = makeHarness(opts);
    try {
      const res = await sub.coordinator.report({ error: 'Antigravity compatibility: Sy (missing)', clientVersion: '2.41.1' });
      assert.equal(res.action, 'skip', label);
      assert.equal(res.reason, expectedReason, label);
      assert.equal(sub.checkCalls.length, 0, label);
      assert.equal(sub.installCalls.length, 0, label);
    } finally {
      sub.cleanup();
    }
  }

  // Cross-major update is refused
  const cross = makeHarness({
    currentVersion: '2.20.6',
    check: async ({ channel }) => ({ status: 'available', version: '3.0.0', channel, canInstall: true })
  });
  try {
    const res = await cross.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(res.action, 'skip');
    assert.equal(res.reason, 'cross-major');
    assert.equal(cross.installCalls.length, 0);
  } finally {
    cross.cleanup();
  }

  // Dismissed version is refused
  const dismissed = makeHarness({
    currentVersion: '2.20.6',
    check: async ({ channel }) => ({ status: 'available', version: '2.20.7', channel, canInstall: true })
  });
  try {
    dismissed.updateChecks.dismiss('2.20.7', '2.20.6', 'stable');
    const res = await dismissed.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(res.action, 'skip');
    assert.equal(res.reason, 'dismissed');
    assert.equal(dismissed.installCalls.length, 0);
  } finally {
    dismissed.cleanup();
  }
});

test('createCompatibilityRecoveryCoordinator retries periodically until a fix is released, honors rate-limit/error backoff, and blocks rolled-back loops', async () => {
  let latestResponse = { status: 'current', version: '2.20.6', channel: 'stable' };
  let persistedStatus = { status: 'idle' };
  const h = makeHarness({
    currentVersion: '2.20.6',
    check: async () => latestResponse,
    getUpdateStatus: async () => persistedStatus
  });
  try {
    // 1. No fix released yet -> checks once, enters 30m cooldown
    const first = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(first.action, 'checked');
    assert.equal(first.status, 'current');
    assert.equal(h.checkCalls.length, 1);

    h.advance(10 * 60 * 1000);
    assert.equal((await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' })).reason, 'cooldown');
    assert.equal(h.checkCalls.length, 1);

    // 2. Rate limited -> 60m backoff
    h.advance(21 * 60 * 1000);
    latestResponse = { status: 'rate-limited' };
    const limited = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(limited.status, 'rate-limited');
    assert.equal(h.checkCalls.length, 2);

    h.advance(45 * 60 * 1000);
    assert.equal((await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' })).reason, 'cooldown');
    assert.equal(h.checkCalls.length, 2);

    // 3. Transient network error -> 5m backoff
    h.advance(20 * 60 * 1000);
    latestResponse = Promise.reject(new Error('network down'));
    // Avoid unhandled rejection before check() consumes it
    latestResponse.catch(() => {});
    const errRes = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(errRes.status, 'error');
    assert.equal(h.checkCalls.length, 3);

    h.advance(4 * 60 * 1000);
    assert.equal((await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' })).reason, 'cooldown');

    // 4. Fix 2.20.7 published, but persisted update-state says 2.20.7 rolled back -> skip loop!
    h.advance(2 * 60 * 1000);
    latestResponse = { status: 'available', version: '2.20.7', channel: 'stable', canInstall: true };
    persistedStatus = { status: 'rolled-back', version: '2.20.7', at: h.now() };
    const rolledBack = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(rolledBack.action, 'skip');
    assert.equal(rolledBack.reason, 'previous-rolled-back');
    assert.equal(h.installCalls.length, 0);

    // 5. Newer fix 2.20.8 published -> installs 2.20.8!
    h.advance(31 * 60 * 1000);
    latestResponse = { status: 'available', version: '2.20.8', channel: 'stable', canInstall: true };
    const fixed = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(fixed.action, 'installing');
    assert.equal(fixed.version, '2.20.8');
    assert.equal(h.installCalls.length, 1);
  } finally {
    h.cleanup();
  }
});

test('createCompatibilityRecoveryCoordinator bypasses cold-start cooldown on client upgrade, channel switch, and handles VERSION_CHANGED / reset epoch', async () => {
  let versionChangedOnce = true;
  let releaseForChannel = channel => (channel === 'beta'
    ? { status: 'available', version: '2.21.0-beta.10', channel: 'beta', canInstall: true }
    : { status: 'current', version: '2.20.6', channel: 'stable' });
  const h = makeHarness({
    currentVersion: '2.20.6',
    check: async ({ channel }) => releaseForChannel(channel),
    installUpdate: async opts => {
      if (opts.expectedVersion === '2.20.7' && versionChangedOnce) {
        versionChangedOnce = false;
        const err = new Error('版本信息已变化，请重新检查');
        err.code = 'VERSION_CHANGED';
        err.latestRelease = { status: 'available', version: '2.20.8', channel: 'stable', canInstall: true };
        throw err;
      }
      return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
    }
  });
  try {
    // Seed a fresh 2-minute-old check from previous Antigravity 2.40.1
    h.updateChecks.recordResult({ status: 'current', version: '2.20.6', channel: 'stable' }, {
      currentVersion: '2.20.6',
      clientVersion: '2.40.1',
      channel: 'stable'
    });
    h.advance(2 * 60 * 1000);

    // Cold-start on upgraded Antigravity 2.41.1 bypasses the 30m cooldown immediately
    const upgraded = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(upgraded.action, 'checked');
    assert.equal(h.checkCalls.length, 1);

    // Switching channel to beta resets cooldown and immediately installs beta fix
    h.settings.set({ updateChannel: 'beta' });
    const betaRes = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(betaRes.action, 'installing');
    assert.equal(betaRes.version, '2.21.0-beta.10');
    assert.equal(h.installCalls[0].canStart(), true);

    // Recovery reset() invalidates the previous job's canStart() even if compat fails again later
    h.coordinator.reset();
    assert.equal(h.installCalls[0].canStart(), false);

    // Switch back to stable with 2.20.7 -> VERSION_CHANGED refreshes to 2.20.8 -> next report installs 2.20.8
    releaseForChannel = () => ({ status: 'available', version: '2.20.7', channel: 'stable', canInstall: true });
    h.settings.set({ updateChannel: 'stable' });
    const stale = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(stale.action, 'retry');
    assert.equal(stale.reason, 'version-changed');
    assert.equal(stale.latestVersion, '2.20.8');

    const refreshed = await h.coordinator.report({ error: 'compat', clientVersion: '2.41.1' });
    assert.equal(refreshed.action, 'installing');
    assert.equal(refreshed.version, '2.20.8');
  } finally {
    h.cleanup();
  }
});

test('startNativeIntegration reports blocked compatibility errors once to onStatus/onCompatibilityError and recovers cleanly when a hub becomes healthy', async () => {
  const pkgVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const expectedHash = nativeBundleHash();
  const origin = 'http://127.0.0.1:41997';
  const dir = mkdtempSync(join(tmpdir(), 'agy-compat-e2e-'));
  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '12458\n/devtools/browser/test\n');
  const originalFetch = globalThis.fetch;

  const settings = createSettingsStore(dir);
  settings.set({ enabled: true, autoCheckUpdates: true, autoInstallUpdates: true, updateChannel: 'stable' });
  const updateChecks = createUpdateCheckStore(dir, {
    check: async ({ channel }) => ({
      status: 'available',
      version: '2.99.0',
      channel,
      canInstall: true
    })
  });
  const installs = [];
  const statuses = [];
  let recoveryCalls = 0;
  const recovery = createCompatibilityRecoveryCoordinator({
    currentVersion: pkgVersion,
    home: dir,
    settings,
    updateChecks,
    getUpdateStatus: async () => ({ status: 'idle' }),
    installUpdate: async opts => {
      installs.push(opts);
      return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
    },
    onStatus: msg => statuses.push(msg)
  });

  const rendererGlobals = {
    location: { origin },
    document: { readyState: 'complete', head: {}, body: {} },
    ReactDOM: { createRoot() {} },
    createFileRoute: () => () => ({}),
    console: { error() {} },
    navigator: { userAgent: 'Mozilla/5.0 Antigravity/2.41.1' },
    setTimeout,
    clearTimeout,
    __agyPowertoolsHost(raw) {
      const msg = JSON.parse(raw);
      if (msg.method === 'native.bridgeScope' || msg.method === 'native.compatBlocked') {
        queueMicrotask(() => rendererGlobals.__agyPowertoolsReceive?.(msg.id, { ok: true }));
      }
    }
  };
  rendererGlobals.window = rendererGlobals;
  rendererGlobals.top = rendererGlobals;
  rendererGlobals.globalThis = rendererGlobals;
  const rendererCtx = vm.createContext(rendererGlobals);

  let stop;
  let pendingReport = Promise.resolve();
  try {
    globalThis.fetch = async url => {
      if (String(url).includes('/json/list')) {
        return {
          ok: true,
          async json() {
            return [{
              id: 'win-compat-e2e',
              type: 'page',
              title: 'Antigravity',
              url: `${origin}/workspace`,
              webSocketDebuggerUrl: 'ws://127.0.0.1:12458/devtools/page/win-compat-e2e'
            }];
          }
        };
      }
      throw new Error(`unexpected fetch: ${url}`);
    };
    stop = startNativeIntegration({
      parseSessionData: () => ({}),
      portFile,
      dataDir: dir,
      home: dir,
      settings,
      updateChecks,
      onStatus: msg => statuses.push(msg),
      onCompatibilityError: info => {
        pendingReport = recovery.report(info);
      },
      onCompatibilityRecovered: () => {
        recoveryCalls += 1;
        recovery.reset();
      },
      discover: async () => [],
      connect: async () => ({
        socket: { addEventListener() {}, close() {} },
        onEvent() {},
        async send(method, params = {}) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame-1' } } };
          if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script-1' };
          if (method === 'Runtime.evaluate') {
            const expr = String(params.expression || '');
            if (expr.includes('navigator.userAgent') && expr.includes('isHub')) {
              return { result: { value: { ua: 'Mozilla/5.0 Antigravity/2.41.1', isHub: true, sshKind: '', sshHost: '', title: 'Antigravity' } } };
            }
            if (expr.includes(`globalThis.__agyBundleHash=${JSON.stringify(expectedHash)};`)) {
              return { result: { value: vm.runInContext(expr, rendererCtx) } };
            }
            if (expr.includes('__agyPowertoolsPending') || expr.includes('compatibilityError')) {
              return { result: { value: vm.runInContext(`(${expr})`, rendererCtx) } };
            }
          }
          return {};
        }
      })
    });
    await stop.ready;
    for (let i = 0; i < 20 && rendererGlobals.__agyNativeBootPending; i++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    // First poll sees compatBlocked=true -> logs once and triggers sidecar auto-update
    await stop.check();
    const reportRes = await pendingReport;
    assert.equal(reportRes.action, 'installing');
    assert.equal(reportRes.version, '2.99.0');
    assert.equal(installs.length, 1);
    assert.equal(statuses.filter(msg => msg.includes('界面兼容失败 (Antigravity 2.41.1)')).length, 1);

    // Second poll does not duplicate status log or re-install
    await stop.check();
    await pendingReport;
    assert.equal(installs.length, 1);
    assert.equal(statuses.filter(msg => msg.includes('界面兼容失败 (Antigravity 2.41.1)')).length, 1);

    // Once the renderer becomes healthy, onCompatibilityRecovered fires and invalidates the old canStart()
    rendererGlobals.__agyPowertools = {
      version: pkgVersion,
      bundleHash: expectedHash,
      status: { healthy: true, renderHealthy: true }
    };
    delete rendererGlobals.__agyCompatibilityError;
    delete rendererGlobals.__agyCompatibilityBlocked;
    await stop.check();
    assert.equal(recoveryCalls, 1);
    assert.equal(installs[0].canStart(), false);
  } finally {
    recovery.dispose();
    await stop?.();
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('#835 compatibility recovery clears persisted attempt after sync and async external-worker deferrals while preserving failure cooldown', async t => {
  const check = async () => ({ status: 'available', version: '2.20.7', canInstall: true });
  let mode = 'sync-defer';
  const h = makeHarness({
    check,
    getUpdateStatus: updateStatus,
    installUpdate: async opts => {
      assert.equal(opts.automatic, true);
      if (mode === 'sync-defer') return { status: 'skipped', reason: 'external-workers-active' };
      if (mode === 'async-defer') {
        const statePath = join(installationPaths(h.dir).data, 'update-state.json');
        writeFileSync(statePath, JSON.stringify({
          status: 'skipped',
          reason: 'external-workers-active',
          version: opts.expectedVersion,
          attemptId: opts.attemptId,
          at: Date.now()
        }));
        return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
      }
      if (mode === 'fail') throw new Error('disk full');
      return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
    }
  });
  t.after(h.cleanup);

  // 1. 同步延后：撤销尝试记录，进入 30s 短退避，到期后可重试。
  const syncRes = await h.coordinator.report({ error: 'compat', clientVersion: '2.43.0' });
  assert.equal(syncRes.action, 'skip');
  assert.equal(syncRes.reason, 'external-workers-active');
  assert.equal((await h.coordinator.report({ error: 'compat', clientVersion: '2.43.0' })).reason, 'cooldown');
  h.advance(30_000);

  // 2. 异步延后：worker 稍后才将 update-state.json 写为 skipped/external-workers-active。
  mode = 'async-defer';
  const started = await h.coordinator.report({ error: 'compat', clientVersion: '2.43.0' });
  assert.equal(started.action, 'installing');
  const persisted = JSON.parse(readFileSync(join(installationPaths(h.dir).data, 'compat-recovery.json'), 'utf8'));
  assert.equal(persisted[0].attemptId, started.attemptId);

  // 31 分钟后不应被 24h already-attempted 拦住，继续发起第二次并再次异步延后以验证重启恢复。
  h.advance(31 * 60 * 1000);
  const deferredAgain = await h.coordinator.report({ error: 'compat', clientVersion: '2.43.0' });
  assert.equal(deferredAgain.action, 'installing');
  assert.notEqual(deferredAgain.attemptId, started.attemptId);
  h.coordinator.dispose();

  // 模拟进程重启后重建协调器：读取 compat-recovery.json 中的 attemptId，核对 update-state.json 后撤销并重新安装。
  const restarted = makeHarness({
    dir: h.dir,
    check,
    startNow: h.now() + 31 * 60 * 1000,
    getUpdateStatus: updateStatus,
    installUpdate: async opts => {
      assert.equal(opts.automatic, true);
      return { status: 'preparing', version: opts.expectedVersion, attemptId: opts.attemptId };
    }
  });
  const recovered = await restarted.coordinator.report({ error: 'compat', clientVersion: '2.43.0' });
  assert.equal(recovered.action, 'installing');
  assert.notEqual(recovered.attemptId, deferredAgain.attemptId);
  // 若该次尝试未写 skipped/external-workers-active，防重复保护依然生效。
  restarted.advance(31 * 60 * 1000);
  assert.equal((await restarted.coordinator.report({ error: 'compat', clientVersion: '2.43.0' })).reason, 'already-attempted');
  restarted.coordinator.dispose();

  // 3. 真正的安装失败仍保留 24h 防重复冷却。
  const failDir = mkdtempSync(join(tmpdir(), 'agy-compat-fail-835-'));
  const failing = makeHarness({
    dir: failDir,
    check,
    getUpdateStatus: updateStatus,
    installUpdate: async () => { throw new Error('disk full'); }
  });
  t.after(failing.cleanup);
  assert.equal((await failing.coordinator.report()).reason, 'install-error');
  failing.advance(31 * 60 * 1000);
  assert.equal((await failing.coordinator.report()).reason, 'already-attempted');
});

test('sidecar main wires createCompatibilityRecoveryCoordinator cleanly without forbidden middle dots', () => {
  const mainSrc = readFileSync(new URL('../sidecars/inspector/main.mjs', import.meta.url), 'utf8');
  assert.match(mainSrc, /createCompatibilityRecoveryCoordinator\(/);
  assert.match(mainSrc, /onCompatibilityError\(/);
  assert.match(mainSrc, /onCompatibilityRecovered\(/);
  assert.match(mainSrc, /compatRecovery\.dispose\(\)/);
  assert.match(mainSrc, /syncCompatNotice/);
  assert.match(mainSrc, /action\s*!==\s*['"]skip['"]/);

  for (const rel of ['lib/native-host.mjs', 'lib/native-compat-notice.mjs', 'lib/update-manager.mjs', 'sidecars/inspector/main.mjs']) {
    const content = readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    for (const dot of ['\u00b7', '\u2022', '\u2027', '\u30fb']) {
      assert.equal(content.includes(dot), false, `${rel} must not contain forbidden middle dot`);
    }
  }
});
