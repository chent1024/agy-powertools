import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAppDataDir, listRecentConversations, resolveConversationId, parseSessionData, exportTranscript } from '../../lib/session-parser.mjs';
import { flushPendingAnalyticsWrites } from '../../lib/analytics.mjs';
import { startNativeIntegration } from '../../lib/native-host.mjs';
import { serveRuntime } from '../../lib/runtime-control.mjs';
import { handleSidecarExternalWake, isAgentApiWakeAvailable, reconcileDeadWorkerBatches } from '../../lib/external-wakeup.mjs';
import { installationPaths, repairInstalledWakeupHook, markHostManagedSidecar, inspectPendingInstallRecovery } from '../../lib/lifecycle.mjs';
import { createSettingsStore, DEFAULT_SETTINGS } from '../../lib/settings.mjs';
import { createExchangeRateStore } from '../../lib/pricing.mjs';
import { configureLaunchers, createColdStartRelaunchCoordinator, isRemoteSshEnvironment, manualLaunchCommand, maybePromptPostUpdateRelaunch, recordDebugPortReady, recordProxyReady, resetProxyAutoRelaunchCircuit, scheduleRelaunchWithDebugPort, verifyRelaunchStarted } from '../../lib/launcher.mjs';
import { checkProxyPortOpen, destroyProxyPools, inspectProxyRuntime } from '../../lib/proxy.mjs';
import { startSidecarWebUi } from '../../lib/sidecar-ui.mjs';
import { createLocalHtmlPreviewStore } from '../../lib/local-html-preview.mjs';
import { checkForUpdates, createUpdateCheckStore } from '../../lib/updates.mjs';
import { createCompatibilityRecoveryCoordinator, startUpdate, updateStatus } from '../../lib/update-manager.mjs';

export { getAppDataDir, listRecentConversations, resolveConversationId, parseSessionData, exportTranscript };

const PLUGIN_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

function readOnDiskInstalledVersion(installDir) {
  let pluginVersion = null;
  let packageVersion = null;
  try {
    const parsed = JSON.parse(readFileSync(join(installDir, 'plugin.json'), 'utf8'));
    if (typeof parsed?.version === 'string' && parsed.version) pluginVersion = parsed.version;
  } catch {}
  try {
    const parsed = JSON.parse(readFileSync(join(installDir, 'package.json'), 'utf8'));
    if (typeof parsed?.version === 'string' && parsed.version) packageVersion = parsed.version;
  } catch {}
  if (pluginVersion && packageVersion && pluginVersion !== packageVersion) return null;
  return pluginVersion || packageVersion;
}

function isPluginEnabledInConfig(configPath) {
  try {
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    return parsed?.plugins?.['agy-powertools']?.enabled === true;
  } catch {
    return false;
  }
}

export async function waitForStartupInstallRecovery(paths, {
  loadedVersion = PLUGIN_VERSION,
  timeoutMs = 4000,
  pollIntervalMs = 100,
  inspectRecovery = inspectPendingInstallRecovery,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  now = Date.now
} = {}) {
  const deadline = now() + timeoutMs;
  while (now() < deadline && inspectRecovery(paths).needsRollback) {
    await sleep(pollIntervalMs);
  }
  const stillPending = inspectRecovery(paths).needsRollback;
  if (!isPluginEnabledInConfig(paths.config)) {
    return { shouldExit: true, reason: 'disabled', stillPending };
  }
  const diskVersion = readOnDiskInstalledVersion(paths.installed);
  if (!diskVersion || diskVersion !== loadedVersion) {
    return { shouldExit: true, reason: 'version-mismatch', diskVersion, loadedVersion, stillPending };
  }
  return { shouldExit: false, reason: 'ok', diskVersion, loadedVersion, stillPending };
}

const isDirectRun = (() => {
  if (!process.argv[1]) return false;
  const norm = p => {
    let resolved = p;
    try { resolved = realpathSync(p); } catch {}
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  return norm(fileURLToPath(import.meta.url)) === norm(process.argv[1]);
})();

if (isDirectRun) {
  const paths = installationPaths();
  markHostManagedSidecar(true);
  let recoveryScheduled = false;
  await updateStatus(paths.home, '', undefined, {
    onRecoveryScheduled: () => { recoveryScheduled = true; }
  });
  if (recoveryScheduled) {
    const recoveryCheck = await waitForStartupInstallRecovery(paths, { loadedVersion: PLUGIN_VERSION });
    if (recoveryCheck.shouldExit) process.exit(0);
  }
  const repairWakeup = attempts => {
    try {
      const result = repairInstalledWakeupHook({ installDir: fileURLToPath(new URL('../../', import.meta.url)) });
      if (result.reason === 'busy' && attempts > 0) setTimeout(() => repairWakeup(attempts - 1), 5000).unref();
    } catch (error) { console.warn('[wakeup]', error.message); }
  };
  repairWakeup(12);
  const settings = createSettingsStore(paths.data);
  const fxStore = createExchangeRateStore(paths.data, { home: paths.home, env: process.env });
  const initCurrency = settings.get().currency;
  if (initCurrency && initCurrency !== 'USD') void fxStore.refresh({ currency: initCurrency }).catch(() => {});
  const remoteSsh = isRemoteSshEnvironment();
  const localHtmlPreview = createLocalHtmlPreviewStore();
  const isLocalHtmlPreviewEnabled = () => {
    const current = settings.get();
    return !remoteSsh && current.enabled === true && current.localHtmlPreview === true;
  };
  let sidecarOrigin = '';
  let missingPortPolls = 0, shortcutsHealed = false, everConnectedDebugPort = false;
  const relaunchCoordinator = createColdStartRelaunchCoordinator({
    dataDir: paths.data,
    home: paths.home,
    checkPort: checkProxyPortOpen
  });
  // Cold-start proxy auto-relaunch (non-TUN mode): runs locally before renderer/network mount,
  // with short retries if the local proxy client is still starting up on boot.
  const proxyRetryTimers = [];
  let deferredProxyAfterDebugPort = false;
  let bootProxyLastReason = '';
  const needsBootProxyRelaunch = runtime =>
    Boolean(runtime?.configured && (runtime.reason === 'not-applied' || (!runtime.managedByPowertools && runtime.reason === 'config-changed')));
  const attemptBootProxy = async (attempt = 0) => {
    if (remoteSsh || relaunchCoordinator.isScheduled()) return;
    const cur = settings.get();
    const runtime = inspectProxyRuntime(cur, process.env);
    if (cur.enabled === false || !needsBootProxyRelaunch(runtime)) return;
    const res = await relaunchCoordinator.attemptProxy({
      enabled: cur.enabled !== false,
      proxyEnabled: cur.proxyEnabled,
      proxyUrl: cur.proxyUrl,
      runtimeProxyReason: runtime.reason,
      runtimeProxyManaged: runtime.managedByPowertools
    }).catch(() => null);
    if (res?.reason && res.reason !== 'probe-in-flight') bootProxyLastReason = res.reason;
    if (res?.reason === 'proxy-unreachable' && attempt < 2 && !relaunchCoordinator.isScheduled()) {
      const t = setTimeout(() => { void attemptBootProxy(attempt + 1); }, attempt === 0 ? 4000 : 10000);
      t.unref?.();
      proxyRetryTimers.push(t);
    }
  };
  const scheduleHealLaunchers = () => {
    if (shortcutsHealed) return;
    shortcutsHealed = true;
    const run = () => {
      if (settings.get().enabled === false) return;
      if (relaunchCoordinator.isScheduled()) return;
      if (relaunchCoordinator.isProxyProbeInFlight()) {
        const waitTimer = setTimeout(run, 250);
        waitTimer.unref?.();
        return;
      }
      try { configureLaunchers({ home: paths.home, dataDir: paths.data }); } catch {}
    };
    const t = setTimeout(run, 0);
    t.unref?.();
  };
  if (!remoteSsh) {
    const bootSettings = settings.get();
    const bootProxy = inspectProxyRuntime(bootSettings, process.env);
    if (bootProxy.reason === 'active') {
      try { recordProxyReady({ dataDir: paths.data }); } catch {}
    } else if (bootSettings.enabled !== false && needsBootProxyRelaunch(bootProxy)) {
      void attemptBootProxy(0);
    }
  }
  const version = PLUGIN_VERSION;
  const updateChecks = createUpdateCheckStore(paths.data, { check: opts => checkForUpdates({ ...opts, home: paths.home }) });
  updateChecks.setChannel(settings.get().updateChannel);
  const compatRecovery = createCompatibilityRecoveryCoordinator({
    currentVersion: version,
    home: paths.home,
    settings,
    updateChecks,
    remoteSsh,
    onStatus: message => console.log(`[${new Date().toISOString()}] ${message}`)
  });
  const stop = startNativeIntegration({
    parseSessionData,
    settings,
    updateChecks,
    localHtmlPreview,
    getSidecarOrigin: () => sidecarOrigin,
    dataDir: paths.data,
    fxStore,
    home: paths.home,
    sqliteOnly: process.env.AGY_POWERTOOLS_SQLITE_ONLY !== '0',
    onStatus: message => console.log(`[${new Date().toISOString()}] ${message}`),
    onCompatibilityError(info) {
      void compatRecovery.report(info).then(res => {
        if (res && res.action && res.action !== 'skip') {
          void stop.syncCompatNotice?.().catch(() => {});
        }
      }, () => {});
    },
    onCompatibilityRecovered() {
      compatRecovery.reset();
    },
    onDebugPortReady() {
      const wasConnected = everConnectedDebugPort;
      everConnectedDebugPort = true;
      missingPortPolls = 0;
      const cur = !remoteSsh ? settings.get() : null;
      const runtime = cur ? inspectProxyRuntime(cur, process.env) : null;
      const needsProxy = Boolean(runtime && needsBootProxyRelaunch(runtime));
      if (!wasConnected) {
        try { recordDebugPortReady({ dataDir: paths.data, preserveBlocked: needsProxy }); } catch {}
      }
      if (
        !remoteSsh &&
        !deferredProxyAfterDebugPort &&
        !relaunchCoordinator.isScheduled() &&
        bootProxyLastReason !== 'relaunch-blocked' &&
        bootProxyLastReason !== 'circuit-open' &&
        cur?.enabled !== false &&
        needsProxy
      ) {
        deferredProxyAfterDebugPort = true;
        const t = setTimeout(() => { void attemptBootProxy(0); }, 0);
        t.unref?.();
        proxyRetryTimers.push(t);
      }
    },
    onMissingDebugPort() {
      if (remoteSsh || everConnectedDebugPort) return;
      const current = settings.get();
      if (current.enabled === false) return;
      missingPortPolls++;
      scheduleHealLaunchers();
      if (current.enabled !== false && missingPortPolls >= 2) {
        if (process.platform === 'darwin' && current.macAutoRelaunch !== false) {
          const autoRes = relaunchCoordinator.attemptMac({
            enabled: current.enabled !== false,
            macAutoRelaunch: current.macAutoRelaunch !== false
          });
          if (autoRes.relaunched || autoRes.reason === 'already-attempted-session' || autoRes.reason === 'cooldown' || autoRes.reason === 'deferred-for-proxy-probe') return;
        }
        maybePromptPostUpdateRelaunch({
          dataDir: paths.data,
          installDir: paths.installed,
          language: current.language || DEFAULT_SETTINGS.language,
          home: paths.home
        });
      }
    }
  });
  const closeWebUi = await startSidecarWebUi({
    version,
    getStatus: async () => {
      const health = await stop.health();
      const current = settings.get();
      return {
        healthy: health.healthy,
        compatibilityError: health.compatibilityError || '',
        clientVersion: health.clientVersion || '',
        connected: Boolean(health.connected),
        enabled: current.enabled !== false,
        language: current.language || DEFAULT_SETTINGS.language,
        platform: process.platform,
        macAutoRelaunch: current.macAutoRelaunch !== false,
        officePreview: !remoteSsh && current.enabled !== false && current.officePreview === true,
        mode: remoteSsh ? 'ssh-remote' : 'local',
        manualCommand: remoteSsh ? '' : manualLaunchCommand({ home: paths.home }),
        proxy: remoteSsh ? null : inspectProxyRuntime(current, process.env),
        update: await updateStatus(paths.home, version)
      };
    },
    onRelaunch: async () => {
      if (remoteSsh) return { scheduled: false, reason: 'ssh-remote' };
      try { resetProxyAutoRelaunchCircuit(paths.data); } catch {}
      const scheduled = scheduleRelaunchWithDebugPort({ dataDir: paths.data, home: paths.home });
      return verifyRelaunchStarted(scheduled, { dataDir: paths.data });
    },
    onSetSettings: patch => {
      const prev = settings.get();
      const nextPatch = patch && typeof patch === 'object' && !Array.isArray(patch) ? { ...patch } : patch;
      if (
        Object.hasOwn(DEFAULT_SETTINGS, 'betaSidebarTitleTranslateSince') &&
        nextPatch &&
        nextPatch.betaSidebarTitleTranslate === true &&
        !prev.betaSidebarTitleTranslate &&
        !(Number(nextPatch.betaSidebarTitleTranslateSince) > 0)
      ) {
        nextPatch.betaSidebarTitleTranslateSince = Date.now();
      }
      const next = settings.set(nextPatch);
      if (!next.enabled || !next.localHtmlPreview) localHtmlPreview.clear();
      if (prev.betaThinkingTranslate && !next.betaThinkingTranslate) stop.purgeTranslateCache?.();
      if ((prev.officePreview && !next.officePreview) || (prev.enabled && !next.enabled)) stop.disposeOfficePreview?.();
      stop.syncTitleRenamer?.();
      if (prev.enabled !== next.enabled || prev.language !== next.language || prev.updateChannel !== next.updateChannel) {
        void stop.syncCompatNotice?.().catch(() => {});
      }
      if (next.currency && next.currency !== 'USD') void fxStore.refresh({ currency: next.currency }).catch(() => {});
      return next;
    },
    onCheckUpdate: () => {
      const current = settings.get();
      return checkForUpdates({ currentVersion: version, channel: current.updateChannel, language: current.language, home: paths.home });
    },
    onInstallUpdate: ({ version: expectedVersion } = {}) => startUpdate({ currentVersion: version, expectedVersion, channel: settings.get().updateChannel, home: paths.home }),
    onUpdateStatus: () => updateStatus(paths.home, version),
    handleLocalHtmlPreviewRequest: (req, res) => localHtmlPreview.handleRequest(req, res, isLocalHtmlPreviewEnabled),
    getAllowedWorkspaceRoots: () => remoteSsh ? [] : stop.getAllowedWorkspaceRoots(),
    isOfficePreviewEnabled: () => !remoteSsh && Boolean(settings.get().enabled && settings.get().officePreview)
  }).catch(() => async () => {});
  sidecarOrigin = closeWebUi.origin || '';
  let shuttingDown = false;
  // Crash recovery: a worker host that died without reporting a result would leave an
  // armed completion batch pending forever, so the parent conversation would never be
  // woken again. This lightweight sweep reconciles dead hosts and fires the wake.
  let reconcilingBatches = false;
  const deadWorkerReconcileTimer = remoteSsh ? null : setInterval(() => {
    if (shuttingDown || reconcilingBatches) return;
    const current = settings.get();
    if (current.enabled === false || current.externalSubagents !== true) return;
    reconcilingBatches = true;
    Promise.resolve()
      .then(() => reconcileDeadWorkerBatches({
        dataDir: paths.data,
        env: process.env,
        canContinue: () => !shuttingDown
      }))
      .catch(() => {})
      .finally(() => { reconcilingBatches = false; });
  }, 15_000);
  // Never keep the process alive just for the watchdog.
  deadWorkerReconcileTimer?.unref?.();
  const stopWatchdog = () => {
    if (deadWorkerReconcileTimer) clearInterval(deadWorkerReconcileTimer);
  };
  const stopWithFlush = async opts => {
    // Stop new watchdog work while the Sidecar drains.
    shuttingDown = true;
    compatRecovery.dispose();
    stopWatchdog();
    try {
      await stop(opts);
    } finally {
      destroyProxyPools();
      await flushPendingAnalyticsWrites({ timeoutMs: 2000 });
    }
  };
  const runtimeHealth = async () => ({
    ...(await stop.health()),
    externalWakeCapable: isAgentApiWakeAvailable(process.env)
  });
  const close = await serveRuntime({
    directory: join(paths.data, 'runtime'),
    version,
    stop: stopWithFlush,
    health: runtimeHealth,
    onExternalWake: ({ batchId, generation, wakeToken }) => handleSidecarExternalWake({
      dataDir: paths.data,
      batchId,
      generation,
      wakeToken,
      env: process.env
    })
  });
  for (const event of ['SIGINT', 'SIGTERM']) {
    process.on(event, async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      try {
        await stopWithFlush();
        await closeWebUi();
        await close();
      } finally {
        stopWatchdog();
        process.exit(0);
      }
    });
  }
}
