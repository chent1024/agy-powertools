(() => {
  const version = '2.20.29';
  const bundleHash = typeof globalThis.__agyBundleHash === 'string' ? globalThis.__agyBundleHash : '';
  if (globalThis.__agyPowertools?.version === version && (!bundleHash || globalThis.__agyPowertools?.bundleHash === bundleHash)) return;
  globalThis.__agyPowertools?.dispose();
  if (!document.head || !document.body || !globalThis.ReactDOM?.createRoot || typeof HC !== 'function') {
    if (!globalThis.__agyPowertoolsPending) {
      globalThis.__agyPowertoolsPending = true;
      const retry = () => { delete globalThis.__agyPowertoolsPending; initialize(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', retry, { once: true });
      else setTimeout(retry, 200);
    }
    return;
  }
  initialize();

  function initialize() {
    if (globalThis.__agyPowertools) return;
    if (!document.body || !globalThis.ReactDOM?.createRoot || typeof HC !== 'function') return;
    const R = globalThis.React;
    const h = R.createElement;
    const adapter = globalThis.__agyNativeAdapter;
    if (!adapter) return;
    const scopeHookFailure = globalThis.__agyScopeHookFailure;
    const roots = new Map(), pending = new Map(), changedLabels = new Map(), haloKeys = new WeakMap(), gitBarKeys = new WeakMap(), extWorkersPillKeys = new WeakMap(), subagentExpandKeys = new WeakMap(), proxiedSubagentNodes = new Set(), subagentTipTargets = new Set(), modelFlexAnchors = new WeakMap(), responseDoneCache = new WeakMap();
    const gitContextByConv = new Map(), gitContextInflight = new Map();
    let sequence = 0, state = null, lastId = '', busy = false, disposed = false, lastDocStyleKey = '', gitFocusRefreshTimer = null;
    let notify = null;
    const SAFE_CONVERSATION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/;
    const extractConversationIdFromPath = (raw, { allowComposite = true } = {}) => {
      if (typeof raw !== 'string' || !raw) return '';
      const match = raw.match(/^\/c\/([^/?#]+)(?:[/?#]|$)/);
      if (!match) return '';
      const parts = allowComposite ? match[1].split('+') : [match[1]];
      let first = '';
      for (let i = 0; i < parts.length; i++) {
        if (!parts[i]) return '';
        let decoded;
        try { decoded = decodeURIComponent(parts[i]); } catch { return ''; }
        if (!SAFE_CONVERSATION_ID_RE.test(decoded)) return '';
        if (i === 0) first = decoded;
      }
      return first;
    };
    const defaults = { enabled: true, includeCliUsage: true, includeSafetyMonitor: false, includeT3Acp: false, includeOrcaAcp: false, includeExternalAcp: false, extraAcpDirs: [], disabledAcpSourceIds: [], customCssEnabled: false, customCssTheme: 'default', sshCommandPaste: true, animationFps: 0, pasteCollapse: false, pasteCollapseThreshold: 2000, sidebarFolderDrop: true, sidebarFolderDropPin: false, sidebarTitleContext: false, sidebarHideLocalMachine: false, confirmArchive: false, autoExpandThinking: false, autoCollapseMcpTools: false, autoCollapseMcpMode: 'done', customFont: '', customFontWeight: 0, compact: true, userBubbleTint: false, userBubblePreset: 'accent', userBubbleColor: '#2F75C3', userBubbleStrength: 20, contextRing: true, speedStats: true, composerIndicatorTone: 'semantic', composerIndicatorCompact: false, composerQuota: false, composerQuotaWindow: 'auto', composerGitBar: false, composerHideVoiceButton: false, timing: true, toolDetails: true, turnMeta: false, responseBranch: true, messageEdit: true, fileContextMenu: true, officePreview: false, localHtmlPreview: false, autoAllow: false, autoAllowScope: 'once', autoAllowTurboOnly: true, progress: true, progressOrb: true, overviewQuota: false, overviewCodexQuota: false, titlebarQuickPanel: false, composerQuotaHalo: false, composerQuotaHaloWindow: 'auto', composerQuotaHaloTone: 'semantic', composerWorkingBeam: false, composerWorkingBeamPalette: 'gemini', composerWorkingBeamSpeed: 100, composerWorkingBeamThickness: 100, sidebarRunningBeam: false, sidebarRunningBeamPalette: 'sync', sidebarRunningBeamStyle: 'sweep', sidebarRunningBeamSpeed: 100, sidebarHideNativeSpinner: true, sidebarRunningGroup: false, sidebarRunningGroupKeepUnread: false, sidebarRunningGroupKeepRead: false, subagentTelemetry: true, keepTurnOutline:true, keepOverviewOpen:true, pinOverview:false, taskbarBadge:true, macAutoRelaunch:true, autoCheckUpdates:true, autoInstallUpdates:false, updateChannel:'stable', multiAccount:false, accountSwitcher:true, accountViewMode:'list', accountQuotaWindow:'5h', hideClaudeQuota:false, accountPrivacyMode:false, autoSwitchAccount:false, autoSwitchQuotaGroup:'any', proxyEnabled:false, proxyUrl:'', proxyBypass:'localhost,127.0.0.1,::1', proxyForceHttp1:false, syncEnabled:false, syncDir:'', syncDeviceName:'', syncSshHosts:'', syncPrivacyMode:false, syncSharedQuotaPool:false, stageUpdates:false, efficientIO:false, language: 'zh-CN', localizeHostUi: true, overviewRange: 'weeklyQuota', pricingMode: 'standard', tokenUnit: 'compact', currency: 'USD', contextLimit: 0, sessionContextLimit: false, sidebarProjectLimit: 0, betaThinkingTranslate: false, betaActivityTranslate: false, betaSidebarTitleTranslate: false, betaSidebarTitlePrompt: '', betaThinkingEngine: 'free', betaTranslateTargetLang: '', betaThinkingDisplay: 'replace', betaThinkingTrigger: 'auto', betaComposerPredict: false, betaPromptEnhance: false, betaPromptEnhanceContext: true, betaPromptEnhanceHistory: false, betaPromptEnhanceGlobalRules: false, betaPromptEnhanceInstructions: '', betaPromptEnhanceHotkey: 'Alt+Shift+E', betaAiModel: '', betaAiTranslateModel: '', betaAiPredictModel: '', betaAiEnhanceModel: '', betaAiTranslateEffort: '', betaAiPredictEffort: '', betaAiEnhanceEffort: '', externalSubagents: false, externalWorkerTarget: '', externalWorkerEffort: '', externalCodexEffort: '', externalClaudeEffort: '', externalCodexServiceTier: '', externalPermission: 'read-only', externalForcePermission: false, externalAllowModelOverride: false, trustedCompanionAdapters: [], ...(globalThis.__agyDefaultSettings && typeof globalThis.__agyDefaultSettings === 'object' ? globalThis.__agyDefaultSettings : {}) };
    const FALLBACK_CURRENCY_META = {
      USD: { code: 'USD', symbol: '$', decimals: 2, fallback: 1, min: 1, max: 1, label: 'USD ($)' },
      CNY: { code: 'CNY', symbol: '¥', decimals: 2, fallback: 6.7, min: 3, max: 15, label: 'CNY (¥)' },
      HKD: { code: 'HKD', symbol: 'HK$', decimals: 2, fallback: 7.8, min: 4, max: 16, label: 'HKD (HK$)' },
      TWD: { code: 'TWD', symbol: 'NT$', decimals: 2, fallback: 32.5, min: 15, max: 65, label: 'TWD (NT$)' },
      EUR: { code: 'EUR', symbol: '€', decimals: 2, fallback: 0.92, min: 0.4, max: 2.5, label: 'EUR (€)' },
      GBP: { code: 'GBP', symbol: '£', decimals: 2, fallback: 0.79, min: 0.35, max: 2.0, label: 'GBP (£)' },
      JPY: { code: 'JPY', symbol: '¥', decimals: 0, fallback: 150, min: 50, max: 400, label: 'JPY (¥)' },
      KRW: { code: 'KRW', symbol: '₩', decimals: 0, fallback: 1380, min: 600, max: 3500, label: 'KRW (₩)' },
      THB: { code: 'THB', symbol: '฿', decimals: 2, fallback: 34.5, min: 15, max: 70, label: 'THB (฿)' },
      SGD: { code: 'SGD', symbol: 'S$', decimals: 2, fallback: 1.34, min: 0.6, max: 3.0, label: 'SGD (S$)' },
      CAD: { code: 'CAD', symbol: 'C$', decimals: 2, fallback: 1.38, min: 0.6, max: 3.0, label: 'CAD (C$)' },
      AUD: { code: 'AUD', symbol: 'A$', decimals: 2, fallback: 1.54, min: 0.7, max: 3.5, label: 'AUD (A$)' },
      BRL: { code: 'BRL', symbol: 'R$', decimals: 2, fallback: 5.8, min: 2, max: 15, label: 'BRL (R$)' },
      TRY: { code: 'TRY', symbol: '₺', decimals: 2, fallback: 34.5, min: 5, max: 200, label: 'TRY (₺)' },
      VND: { code: 'VND', symbol: '₫', decimals: 0, fallback: 25400, min: 10000, max: 60000, label: 'VND (₫)' },
      RUB: { code: 'RUB', symbol: '₽', decimals: 2, fallback: 96, min: 20, max: 400, label: 'RUB (₽)' }
    };
    const currencyMeta = (globalThis.__agyCurrencyMeta && typeof globalThis.__agyCurrencyMeta === 'object') ? globalThis.__agyCurrencyMeta : FALLBACK_CURRENCY_META;
    const fxCurrencyCodes = Object.keys(currencyMeta).filter(code => code !== 'USD');
    const validFxRate = (val, cur = 'CNY') => {
      const m = Object.hasOwn(currencyMeta, cur) ? currencyMeta[cur] : null;
      return Boolean(m && typeof val === 'number' && Number.isFinite(val) && val > 0 && val >= m.min && val <= m.max);
    };
    const liveFxRates = {};
    for (const cur of fxCurrencyCodes) {
      const initVal = globalThis.__agyFxRates?.[cur];
      liveFxRates[cur] = validFxRate(initVal, cur) ? initVal : currencyMeta[cur].fallback;
    }
    if (validFxRate(globalThis.__agyFxRate, 'CNY') && !validFxRate(globalThis.__agyFxRates?.CNY, 'CNY')) {
      liveFxRates.CNY = globalThis.__agyFxRate;
    }
    const currentFxRate = () => (validFxRate(liveFxRates.CNY, 'CNY') ? liveFxRates.CNY : currencyMeta.CNY.fallback);
    const currentFxRates = () => ({ ...liveFxRates });
    const activeCurrencyCode = () => (Object.hasOwn(currencyMeta, options.currency) ? options.currency : 'USD');
    const activeFxRateFor = (cur = activeCurrencyCode()) => {
      if (cur === 'USD') return 1;
      const m = Object.hasOwn(currencyMeta, cur) ? currencyMeta[cur] : null;
      if (!m) return 1;
      return validFxRate(liveFxRates[cur], cur) ? liveFxRates[cur] : m.fallback;
    };
    const userBubblePresets = { accent: 'var(--primary)', slate: '#52647A', ocean: '#2F6FB8', sage: '#3D7A64', sand: '#9A6B3C', plum: '#6F5A8E' };
    const bubbleFgFor = (tint, strength) => {
      if (strength < 60) return '';
      if (tint === 'var(--primary)') return 'var(--primary-foreground,#ffffff)';
      const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(String(tint || ''));
      if (!m) return '';
      const lum = 0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16);
      return lum < 150 ? '#ffffff' : '#111827';
    };
    let options = { ...defaults,...globalThis.__agyInitialSettings }, settingsLoaded = false;
    const motion = typeof createMotionController === 'function'
      ? createMotionController(document, globalThis, globalThis.__agyPlatform)
      : null;
    const t = text => globalThis.__agyI18n?.t(text, options.language) || text;
    const toTw = value => options.language === 'zh-TW' && typeof globalThis.__agyToZhTw === 'function' ? globalThis.__agyToZhTw(value) : value;
    const uiText = (zh, en) => globalThis.__agyI18n?.uiText?.(zh, en, options.language) ?? (options.language === 'en' ? en : toTw(zh));
    let settingsRevision = 0;
    let hostCustomCssActive;
    let hostCustomCssActiveSeq = 0;
    let hostCustomCssTheme;
    let hostCustomCssThemeSeq = 0;
    async function acceptSettings(next, { cssActiveSeqBefore = hostCustomCssActiveSeq, cssThemeSeqBefore = hostCustomCssThemeSeq } = {}) {
      const revision = ++settingsRevision;
      const nextLang = next?.language ?? defaults.language;
      const needsPack = nextLang !== options.language ||
        (!['en', 'zh-CN', 'zh-TW'].includes(nextLang) && globalThis.__agyLocalePack?.lang !== nextLang);
      if (needsPack) {
        const res = await request('i18n.pack', { language: nextLang });
        if (revision !== settingsRevision) return;
        globalThis.__agyLocalePack = res?.pack ?? null;
        if (res?.webdav) globalThis.__agyWebdavStrings = res.webdav;
        globalThis.__agyCustomI18n = Array.isArray(res?.custom) ? res.custom : [];
      }
      const safetyChanged = Boolean(next?.includeSafetyMonitor) !== Boolean(options.includeSafetyMonitor);
      const t3Changed = Boolean(next?.includeT3Acp) !== Boolean(options.includeT3Acp);
      const orcaChanged = Boolean(next?.includeOrcaAcp) !== Boolean(options.includeOrcaAcp);
      const extAcpChanged = Boolean(next?.includeExternalAcp) !== Boolean(options.includeExternalAcp)
        || JSON.stringify(next?.extraAcpDirs || []) !== JSON.stringify(options.extraAcpDirs || [])
        || JSON.stringify(next?.disabledAcpSourceIds || []) !== JSON.stringify(options.disabledAcpSourceIds || []);
      const previousOptions = options;
      options = { ...defaults, ...next };
      syncUpdatePreferences(previousOptions);
      if (next && typeof next === 'object' && Object.hasOwn(next, 'accountPrivacyMode')) {
        try { globalThis.localStorage?.setItem?.('agy-powertools-account-privacy', next.accountPrivacyMode ? '1' : '0'); } catch {}
      } else {
        try {
          const cachedPrivacy = globalThis.localStorage?.getItem?.('agy-powertools-account-privacy');
          if (cachedPrivacy === '1' || cachedPrivacy === '0') options.accountPrivacyMode = cachedPrivacy === '1';
        } catch {}
      }
      if ((safetyChanged || t3Changed || orcaChanged || extAcpChanged) && (dashboard || loadingDashboard)) {
        void loadDashboard(t3Changed || orcaChanged || extAcpChanged, { refreshQuota: false, replacePending: true }).catch(() => {});
      }
      if (!options.enabled || !options.composerGitBar) {
        clearTimeout(gitFocusRefreshTimer);
        gitFocusRefreshTimer = null;
        gitContextByConv.clear();
        gitContextInflight.clear();
      }
      if (!options.enabled || !options.overviewQuota || !options.overviewCodexQuota) codexQuota = null;
      if (hostCustomCssActiveSeq === cssActiveSeqBefore) hostCustomCssActive = undefined;
      if (hostCustomCssThemeSeq === cssThemeSeqBefore) hostCustomCssTheme = undefined;
    }
    const localizer = globalThis.__agyLocalization;
    const listeners = new Set(); let revision = 0, dashboard = null, lastConversation = null, lastAccountAt = 0, lastAccountFailAt = 0, accountReqSeq = 0, loadingDashboard = null, loadingDashboardForce = false, loadingDashboardSinceMs = 0, dashboardReqSeq = 0, pageInstalled = false;
    let quotaSnapshot = null, quotaCredentialMismatch = null, quotaHistoryCache = {}, quotaSnapshotsCache = {}, loadingQuotaHistory = null;
    let accountsState = null, loadingAccounts = null, requestedTab = '', requestedExternalSubagentId = '', requestedReturnPath = '', activeAuxSubagentId = '', auxSubagentSelected = false, auxSubagentConvId = '', auxSubagentRole = '', auxSubagentStatus = 'completed', auxOpenedNativePane = false, auxSawNativeOpen = false, auxPaneHostEl = null, auxBodyHostEl = null, auxTabBarEl = null, auxTabStripEl = null, auxTabBarCleanup = null, auxOverviewCleanup = null, auxOpenRetryTimer = null, auxPaneWidth = 0, auxPaneResizeObserver = null, auxPaneNativeWidth = 0, suppressAuxTabDeactivate = false, auxBrowserActivationMode = '', auxBrowserCheckTimer = null, auxBrowserCheckSeq = 0, auxBrowserCheckPending = false, beamPreview = false, sidebarBeamPreview = false, expandUpdateNotes = false, scrollToAbout = false;
    let proxyStatus = null, loadingProxyStatus = null, proxyBannerCleanup = null, dismissedProxyBannerKey = '', proxyBannerKey = '', proxyBannerMode = 'prompt', proxyBannerMessage = '';
    let macDirectLauncher = null, loadingMacDirectLauncher = null;
    let windowsDirectLauncher = null, loadingWindowsDirectLauncher = null;
    let updateNotice = null, loadingUpdateCheck = null, updateCheckSeq = 0, updateBannerCleanup = null, updateBannerKey = '', updateBannerInstallState = null, updateInstallPollTimer = null, updateCheckStartupTimer = null, updateCheckPeriodicTimer = null, autoInstalledVersion = '', updateInstallAttemptId = 0, dismissedInstallingUpdateAttemptId = 0;
    let updateBannerInstallAutomatic = false, autoUpdatePreferenceRevision = 0;
    const AUTO_UPDATE_DEFER_RETRY_MS = 30_000;
    let localExternalRuntimeBusy = false, autoUpdateDeferredUntil = 0, autoUpdateDeferredTimer = null;
    let subagentList = [], subagentStats = new Map(), subagentFetchedSig = new Map(), subagentBatchTimer = null, loadingSubagents = null;
    let externalWorkersSnapshot = null, externalWorkersInFlight = null, globalExternalWorkersInFlight = null, lastGlobalExternalWorkersAt = 0;
    let officeEpoch = 0, officeLoadPromise = null, officeSyncTimer = null, officeSyncFollowupTimer = null;
    let localHtmlController = null, localHtmlToolbarId = 0;
    const localHtmlToolbars = new Map();
    const OFFICE_EXT_RE = /\.(xlsx|csv|tsv|docx)(?:$|[?#])/i;
    const isOfficeFileUri = uri => typeof uri === 'string' && uri.startsWith('file://') && OFFICE_EXT_RE.test(uri);
    const officeKindForUri = uri => /\.docx(?:$|[?#])/i.test(String(uri || '')) ? 'word' : 'excel';
    const isOfficeSshWindow = () => Boolean(
      globalThis.sshRemote?.kind === 'ssh' ||
      /(?:^|\s)(?:\(SSH:\s*[^)]+\)|\[SSH:\s*[^\]]+\])\s*$/i.test(String(document?.title || ''))
    );
    function disposeOfficePreviewRuntime({ unloadGlobals = false } = {}) {
      officeEpoch += 1;
      officeLoadPromise = null;
      if (officeSyncTimer) { clearTimeout(officeSyncTimer); officeSyncTimer = null; }
      if (officeSyncFollowupTimer) { clearTimeout(officeSyncFollowupTimer); officeSyncFollowupTimer = null; }
      try { globalThis.__agyOfficePreview?.dispose?.(); } catch {}
      if (unloadGlobals) {
        delete globalThis.__agyOfficePreview;
        delete globalThis.__agyLoadOfficeVendor;
      }
    }
    const auxSubagentByConv = new Map();
    const externalWorkersByConv = new Map();
    let lastAuxConvId = '', auxConvSwitchSeq = 0;
    const rememberAuxSubagentForConv = (convId, entry) => {
      const cid = String(convId || '').trim();
      if (!cid) return;
      auxSubagentByConv.delete(cid);
      auxSubagentByConv.set(cid, entry);
      if (auxSubagentByConv.size > 48) auxSubagentByConv.delete(auxSubagentByConv.keys().next().value);
    };
    const filterWorkersForConv = (snap, convId, includeUnscoped = false) => {
      const cid = String(convId || '').trim();
      const rawActive = Array.isArray(snap?.active) ? snap.active : (Array.isArray(snap?.activeWorkers) ? snap.activeWorkers : []);
      const rawRecent = Array.isArray(snap?.recent) ? snap.recent : (Array.isArray(snap?.recentWorkers) ? snap.recentWorkers : []);
      if (!cid) {
        return {
          active: rawActive,
          recent: rawRecent,
          totalActiveCount: Number.isFinite(snap?.totalActiveCount) ? snap.totalActiveCount : rawActive.length,
          totalRecentCount: Number.isFinite(snap?.totalRecentCount) ? snap.totalRecentCount : rawRecent.length,
          updatedAt: Number(snap?.updatedAt) || Date.now()
        };
      }
      const matches = w => {
        const parentId = String(w?.parentConversationId || '').trim();
        return parentId === cid || (includeUnscoped && !parentId);
      };
      return {
        active: rawActive.filter(matches),
        recent: rawRecent.filter(matches),
        totalActiveCount: Number.isFinite(snap?.totalActiveCount) ? snap.totalActiveCount : rawActive.length,
        totalRecentCount: Number.isFinite(snap?.totalRecentCount) ? snap.totalRecentCount : rawRecent.length,
        updatedAt: Number(snap?.updatedAt) || Date.now()
      };
    };
    const TERMINAL_EXTERNAL_WORKER_STATUSES = new Set(['completed', 'failed', 'aborted', 'timeout', 'stale']);
    const isExternalWorkerLive = w => {
      if (!w || typeof w !== 'object') return false;
      const st = String(w.status || '').trim();
      if (TERMINAL_EXTERNAL_WORKER_STATUSES.has(st)) return false;
      return !st || st === 'running' || w.stillRunning === true;
    };
    const isExternalWorkerWaiting = w => Boolean(w?.pendingQuestion && typeof w.pendingQuestion === 'object');
    const rememberExternalWorkersForConv = (convId, snap) => {
      const cid = String(convId || '').trim();
      if (!cid || !snap || typeof snap !== 'object') return;
      const prev = externalWorkersByConv.get(cid);
      const next = filterWorkersForConv(snap, cid, true);
      const prevSig = externalWorkersActiveSig(prev);
      const nextSig = externalWorkersActiveSig(next);
      externalWorkersByConv.delete(cid);
      externalWorkersByConv.set(cid, next);
      if (externalWorkersByConv.size > 48) externalWorkersByConv.delete(externalWorkersByConv.keys().next().value);
      if (prevSig !== nextSig && !disposed) {
        mount();
        emit();
      }
    };
    const getExternalWorkersForConv = convId => {
      const cid = String(convId || '').trim();
      if (!cid) return externalWorkersSnapshot;
      const scoped = externalWorkersByConv.get(cid);
      const globalUpdated = Number(externalWorkersSnapshot?.updatedAt) || 0;
      const scopedUpdated = Number(scoped?.updatedAt) || 0;
      if (scoped && scopedUpdated >= globalUpdated) return scoped;
      if (externalWorkersSnapshot) return filterWorkersForConv(externalWorkersSnapshot, cid, true);
      return scoped || null;
    };
    const getActiveExternalWorkersForConv = convId => {
      const cid = String(convId || '').trim();
      if (!cid || !options.enabled || !options.externalSubagents) return [];
      const snap = getExternalWorkersForConv(cid);
      const raw = Array.isArray(snap?.active) ? snap.active : (Array.isArray(snap?.activeWorkers) ? snap.activeWorkers : []);
      const seen = new Set();
      const out = [];
      for (const w of raw) {
        if (!isExternalWorkerLive(w)) continue;
        const parentId = String(w.parentConversationId || '').trim();
        if (parentId && parentId !== cid) continue;
        const sid = String(w.sessionId || w.runId || '').trim();
        if (sid) {
          if (seen.has(sid)) continue;
          seen.add(sid);
        }
        out.push(w);
      }
      if (out.length > 1) {
        out.sort((a, b) => Number(isExternalWorkerWaiting(b)) - Number(isExternalWorkerWaiting(a)));
      }
      return out;
    };
    const externalWorkersActiveSig = snap => {
      const list = Array.isArray(snap?.active) ? snap.active : (Array.isArray(snap?.activeWorkers) ? snap.activeWorkers : []);
      const parts = [];
      for (const w of list) {
        if (!isExternalWorkerLive(w)) continue;
        const parentId = String(w.parentConversationId || '').trim() || '*';
        const st = String(w.status || '').trim() || 'running';
        const sid = String(w.sessionId || w.runId || '').trim();
        const pqState = isExternalWorkerWaiting(w)
          ? (String(w.pendingQuestion.id || '').trim() || 'pending')
          : '';
        const role = String(w.role || '').trim();
        const backend = String(w.backend || '').trim();
        const model = String(w.model || '').trim();
        parts.push(`${sid}:${parentId}:${st}:${pqState}:${backend}:${role}:${model}`);
      }
      parts.sort();
      return parts.join('|');
    };
    const applyGlobalExternalWorkerStatus = res => {
      if (!res?.ok || disposed || !options.enabled || !options.externalSubagents) return false;
      const prevSig = externalWorkersActiveSig(externalWorkersSnapshot);
      const nextActive = Array.isArray(res.active) ? res.active : [];
      const nextRecent = Array.isArray(res.recent) ? res.recent : [];
      externalWorkersSnapshot = {
        ...(externalWorkersSnapshot && typeof externalWorkersSnapshot === 'object' ? externalWorkersSnapshot : {}),
        activeWorkers: nextActive,
        recentWorkers: nextRecent,
        active: nextActive,
        recent: nextRecent,
        totalActiveCount: nextActive.length,
        totalRecentCount: nextRecent.length,
        updatedAt: Number(res.updatedAt) || Date.now(),
        ...(typeof res.configuredPermission === 'string' && res.configuredPermission ? { configuredPermission: res.configuredPermission } : {})
      };
      const nextSig = externalWorkersActiveSig(externalWorkersSnapshot);
      if (nextSig !== prevSig) {
        sidebarMonitor?.sync?.();
        mount();
        emit();
      }
      return true;
    };
    const refreshGlobalExternalWorkers = (force = false) => {
      if (disposed || !options.enabled || !options.externalSubagents) return Promise.resolve(false);
      if (!force && typeof document?.visibilityState === 'string' && document.visibilityState === 'hidden') {
        return Promise.resolve(false);
      }
      if (globalExternalWorkersInFlight) return globalExternalWorkersInFlight;
      const hasActive = Boolean(externalWorkersActiveSig(externalWorkersSnapshot));
      const intervalMs = isRemoteSshWindow() ? (hasActive ? 5000 : 12000) : (hasActive ? 3000 : 6000);
      const nowMs = Date.now();
      if (!force && lastGlobalExternalWorkersAt > 0 && nowMs - lastGlobalExternalWorkersAt < intervalMs) {
        return Promise.resolve(false);
      }
      lastGlobalExternalWorkersAt = nowMs;
      const pending = request('external.workers.status', {}, 10000)
        .then(res => applyGlobalExternalWorkerStatus(res))
        .catch(() => false)
        .finally(() => {
          if (globalExternalWorkersInFlight === pending) globalExternalWorkersInFlight = null;
        });
      globalExternalWorkersInFlight = pending;
      return pending;
    };
    const fetchExternalWorkers = async opts => {
      const forceCodexCatalog = Boolean(opts?.forceCodexCatalog);
      const forceCatalog = Boolean(opts?.forceCatalog);
      const includeClaudeCatalog = Boolean(opts?.includeClaudeCatalog);
      const forceClaudeCatalog = Boolean(opts?.forceClaudeCatalog);
      const includeCompanionCatalog = Boolean(opts?.includeCompanionCatalog);
      const forceCompanionCatalog = Boolean(opts?.forceCompanionCatalog);
      const bypassCache = forceCatalog || forceCodexCatalog || includeClaudeCatalog || forceClaudeCatalog || includeCompanionCatalog || forceCompanionCatalog;
      if (!bypassCache && externalWorkersInFlight) return externalWorkersInFlight;
      const payload = {
        forceCodexCatalog,
        ...(forceCatalog ? { forceCatalog: true } : {}),
        ...(includeClaudeCatalog ? { includeClaudeCatalog: true } : {}),
        ...(forceClaudeCatalog ? { forceClaudeCatalog: true } : {}),
        ...(includeCompanionCatalog ? { includeCompanionCatalog: true } : {}),
        ...(forceCompanionCatalog ? { forceCompanionCatalog: true } : {})
      };
      const pending = request('external.workers.list', payload, 15000)
        .then(res => {
          if (res?.ok && !disposed) {
            const prevClaude = externalWorkersSnapshot?.claude;
            const prevCompanions = Array.isArray(externalWorkersSnapshot?.companions) ? externalWorkersSnapshot.companions : null;
            let merged = (res.claude?.probed === false && prevClaude?.probed === true)
              ? { ...res, claude: prevClaude }
              : res;
            if (!includeCompanionCatalog && !forceCompanionCatalog && !forceCatalog && Array.isArray(merged.companions) && prevCompanions) {
              const prevById = new Map(prevCompanions.map(c => [c.id, c]));
              merged = {
                ...merged,
                companions: merged.companions.map(c => {
                  const prev = prevById.get(c.id);
                  return (c.trusted && !c.probed && prev?.trusted && prev?.probed) ? prev : c;
                })
              };
            }
            const prevSig = externalWorkersActiveSig(externalWorkersSnapshot);
            externalWorkersSnapshot = merged;
            lastGlobalExternalWorkersAt = Date.now();
            sidebarMonitor?.sync?.();
            if (externalWorkersActiveSig(externalWorkersSnapshot) !== prevSig) mount();
            emit();
            return merged;
          }
          return res;
        })
        .finally(() => {
          if (externalWorkersInFlight === pending) externalWorkersInFlight = null;
        });
      if (!bypassCache) externalWorkersInFlight = pending;
      return pending;
    };
    const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
    const useRevision = () => R.useSyncExternalStore ? R.useSyncExternalStore(subscribe, () => revision) : revision;
    const emit = () => { revision++; for (const listener of listeners) listener(); };
    const adoptFxRate = (next, { triggerUpdate = false, rates } = {}) => {
      let changed = false;
      if (rates && typeof rates === 'object') {
        for (const cur of fxCurrencyCodes) {
          const val = rates[cur];
          if (validFxRate(val, cur) && Math.abs(val - liveFxRates[cur]) > 1e-6) {
            liveFxRates[cur] = val;
            changed = true;
          }
        }
      }
      if (validFxRate(next, 'CNY') && !(rates && validFxRate(rates.CNY, 'CNY')) && Math.abs(next - liveFxRates.CNY) > 1e-6) {
        liveFxRates.CNY = next;
        changed = true;
      }
      if (!changed) return false;
      globalThis.__agyFxRate = liveFxRates.CNY;
      globalThis.__agyFxRates = { ...liveFxRates };
      if (triggerUpdate && !disposed) {
        if (activeCurrencyCode() !== 'USD') {
          if (isUserInteracting()) pendingDeferredMount = true;
          else mount();
        }
        emit();
      }
      return true;
    };
    globalThis.__agyPowertoolsSetFxRate = (rate, rates) => { adoptFxRate(rate, { triggerUpdate: true, rates }); };
    let customFontKey = '', customFontError = null, fontSaveError = null, fontSyncSequence = 0;
    let installedFontFamilies = null, customFontAccessError = null;
    const validFontName = name => typeof name === 'string' && name.length <= 128 && !/[;{}\\<>\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(name);
    const fontError = (code, name = '') => Object.assign(new Error(code), { fontCode: code, fontName: name });
    const describeFontError = error => {
      if (!error) return '';
      if (error.fontCode === 'format') return uiText('字体名称格式无效', 'Invalid font family name');
      if (error.fontCode === 'canvas') return uiText('无法检测本地字体：Canvas 2D 不可用', 'Cannot detect local fonts: Canvas 2D unavailable');
      if (error.fontCode === 'missing') {
        const message = uiText(`未检测到本地字体「${error.fontName}」，请重新选择已安装字体`, `Local font "${error.fontName}" was not detected. Check its installation and family name.`);
        return error.cause ? `${message} (${describeFontError(error.cause)})` : message;
      }
      return error?.message || String(error);
    };
    let fontCatalog = new Map();
    let fontLoadPromise = null, fontLocalizeToken = 0, fontEmitTimer = null, fontEmitDirty = false;
    const FONT_QUERY_TIMEOUT_MS = 12000, FONT_LOCALIZE_TIMEOUT_MS = 1500, FONT_LOCALIZE_YIELD_MS = 24, FONT_LOCALIZE_EMIT_MS = 220;
    const fontInfo = family => fontCatalog.get(family) || globalThis.__agyFontTools?.alias(family) || {};
    const flushFontEmit = () => {
      if (fontEmitTimer) { clearTimeout(fontEmitTimer); fontEmitTimer = null; }
      if (!fontEmitDirty || disposed) { fontEmitDirty = false; return; }
      fontEmitDirty = false;
      emit();
    };
    const scheduleFontEmit = () => {
      fontEmitDirty = true;
      if (fontEmitTimer || disposed) return;
      fontEmitTimer = setTimeout(flushFontEmit, FONT_LOCALIZE_EMIT_MS);
      fontEmitTimer?.unref?.();
    };
    const pauseFontLocalization = () => {
      fontLocalizeToken++;
      if (fontEmitTimer) { clearTimeout(fontEmitTimer); fontEmitTimer = null; }
      fontEmitDirty = false;
    };
    const waitFontSlice = () => new Promise(done => {
      if (typeof globalThis.requestIdleCallback === 'function') {
        const id = globalThis.requestIdleCallback(() => done(), { timeout: FONT_LOCALIZE_YIELD_MS });
        if (typeof id === 'number') return;
      }
      const id = setTimeout(done, FONT_LOCALIZE_YIELD_MS);
      id?.unref?.();
    });
    const readLocalizedFontNames = face => new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(Object.assign(new Error('Font localization timeout'), { fontTimeout: true }));
      }, FONT_LOCALIZE_TIMEOUT_MS);
      timer?.unref?.();
      Promise.resolve().then(() => globalThis.__agyFontTools.localizedNames(face)).then(
        value => { if (!settled) { settled = true; clearTimeout(timer); resolve(value); } },
        err => { if (!settled) { settled = true; clearTimeout(timer); reject(err); } }
      );
    });
    async function resolveFontNames(entries, catalog, token) {
      let changed = false;
      for (const entry of entries) {
        await waitFontSlice();
        if (disposed || catalog !== fontCatalog || token !== fontLocalizeToken) return;
        if (entry.localized || entry.cn || typeof entry.face?.blob !== 'function') continue;
        const face = entry.face;
        entry.localized = true;
        entry.face = null;
        try {
          const names = await readLocalizedFontNames(face);
          if (disposed || catalog !== fontCatalog) return;
          if (names && Object.keys(names).length > 0) {
            Object.assign(entry, names);
            changed = true;
            scheduleFontEmit();
          }
        } catch (error) {
          // A read cannot be cancelled. Stop here instead of piling up more large files behind it.
          if (error?.fontTimeout) break;
        }
      }
      if (changed && !disposed && catalog === fontCatalog && token === fontLocalizeToken) flushFontEmit();
    }
    function localizeFonts(families = null, { all = false } = {}) {
      if (disposed || !fontCatalog.size) return;
      const token = ++fontLocalizeToken;
      const targetEntries = [];
      const seen = new Set();
      const pushEntry = entry => {
        // Reading a name means loading the whole font file, so skip families that already use a localized name.
        if (!entry || seen.has(entry) || entry.localized || entry.cn || /[^\x00-\x7f]/.test(entry.family) || typeof entry.face?.blob !== 'function') return;
        seen.add(entry);
        targetEntries.push(entry);
      };
      if (Array.isArray(families)) {
        for (const family of families) pushEntry(fontCatalog.get(family));
      }
      if (all || !Array.isArray(families)) {
        for (const entry of fontCatalog.values()) pushEntry(entry);
      }
      if (targetEntries.length) void resolveFontNames(targetEntries, fontCatalog, token);
    }
    const queryLocalFontsSafe = () => new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(uiText('读取本地字体超时，请稍后重试', 'Timed out reading local fonts. Please retry.')));
      }, FONT_QUERY_TIMEOUT_MS);
      timer?.unref?.();
      Promise.resolve().then(() => globalThis.queryLocalFonts()).then(
        faces => { if (!settled) { settled = true; clearTimeout(timer); resolve(faces); } },
        err => { if (!settled) { settled = true; clearTimeout(timer); reject(err); } }
      );
    });
    const loadLocalFonts = async ({ reuse = false, localize = false } = {}) => {
      if (reuse && installedFontFamilies && fontCatalog.size) {
        if (localize) localizeFonts(null, { all: true });
        return [...fontCatalog.keys()];
      }
      if (typeof globalThis.queryLocalFonts !== 'function') throw new Error(uiText('此客户端不支持读取已安装字体列表', 'This client cannot list installed fonts.'));
      if (!reuse || !fontLoadPromise) {
        const pending = (async () => {
          const faces = await queryLocalFontsSafe();
          const entries = globalThis.__agyFontTools.catalog(faces, validFontName);
          pauseFontLocalization();
          fontCatalog = new Map(entries.map(entry => [entry.family, entry]));
          const families = entries.map(entry => entry.family);
          installedFontFamilies = null;
          if (!families.length) throw new Error(uiText('未读取到已安装字体', 'No installed fonts were returned.'));
          installedFontFamilies = new Set(families.map(name => name.toLowerCase()));
          if (customFontAccessError) { customFontAccessError = null; emit(); }
          return families;
        })().finally(() => { if (fontLoadPromise === pending) fontLoadPromise = null; });
        fontLoadPromise = pending;
      }
      const families = await fontLoadPromise;
      if (localize) localizeFonts(null, { all: true });
      return families;
    };
    const checkCustomFont = async value => {
      if (!validFontName(value)) throw fontError('format');
      const name = value.trim();
      if (!name) return { name, accessError: null };
      // 已授权且页面可见时用系统字体族核验；接口或权限异常不阻断独立的字形检测，原始原因保留在字体行。
      let accessError = null;
      const isVisible = typeof document?.visibilityState !== 'string' || document.visibilityState !== 'hidden';
      if (!installedFontFamilies && isVisible && typeof globalThis.queryLocalFonts === 'function' && typeof globalThis.navigator?.permissions?.query === 'function') {
        try {
          const permission = await navigator.permissions.query({ name: 'local-fonts' });
          if (permission.state === 'granted') await loadLocalFonts({ localize: false });
        } catch (error) { accessError = error; }
      }
      if (installedFontFamilies) {
        if (!installedFontFamilies.has(name.toLowerCase())) throw fontError('missing', name);
        const matched = [...fontCatalog.values()].find(entry => entry.family.toLowerCase() === name.toLowerCase());
        if (matched && !matched.cn && !matched.localized) localizeFonts([matched.family]);
        return { name, accessError: null };
      }
      const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
      if (!context) throw fontError('canvas');
      const sample = 'Maple 中文字体 0123456789 ilMW@#';
      const available = ['monospace', 'serif', 'sans-serif'].some(base => {
        context.font = `64px ${base}`;
        const width = context.measureText(sample).width;
        context.font = `64px ${JSON.stringify(name)}, ${base}`;
        return context.measureText(sample).width !== width;
      });
      if (!available) throw Object.assign(fontError('missing', name), { cause: accessError });
      return { name, accessError };
    };
    const syncCustomFont = async () => {
      const key = JSON.stringify([options.enabled, options.customFont, options.customFontWeight, options.language]);
      if (key === customFontKey) return;
      customFontKey = key;
      const sequence = ++fontSyncSequence;
      const weight = options.enabled && options.customFontWeight;
      if (weight) document.documentElement.style?.setProperty('--agy-custom-weight', String(weight));
      else document.documentElement.style?.removeProperty?.('--agy-custom-weight');
      document.documentElement.toggleAttribute('data-agy-custom-weight', Boolean(weight));
      if (!options.enabled || !options.customFont) {
        customFontError = null; customFontAccessError = null;
        document.documentElement.removeAttribute('data-agy-custom-font');
        document.documentElement.style?.removeProperty?.('--agy-custom-font');
        return;
      }
      let name = '', accessError = null, error = null;
      try { ({ name, accessError } = await checkCustomFont(options.customFont)); }
      catch (cause) { error = cause; }
      if (disposed || sequence !== fontSyncSequence) return;
      customFontError = error; customFontAccessError = accessError;
      if (error || !name) {
        document.documentElement.removeAttribute('data-agy-custom-font');
        document.documentElement.style?.removeProperty?.('--agy-custom-font');
      } else {
        document.documentElement.style.setProperty('--agy-custom-font', JSON.stringify(name));
        document.documentElement.toggleAttribute('data-agy-custom-font', true);
      }
      emit();
    };
    let renderError='';
    const Boundary=R.Component?class extends R.Component{
      constructor(props){super(props);this.state={failed:false,pathKey:typeof location==='object'?`${location.pathname}${location.search}`:''};}
      static getDerivedStateFromError(){return{failed:true};}
      componentDidCatch(error){if(this.props?.page)renderError=error?.message||String(error||'');try{console.error('[agy-powertools] render error:',error);}catch{}}
      componentDidUpdate(){
        if(!this.state.failed)return;
        const curKey=typeof location==='object'?`${location.pathname}${location.search}`:'';
        if(curKey!==this.state.pathKey){if(this.props?.page)renderError='';this.setState({failed:false,pathKey:curKey});}
      }
      render(){
        if(!this.state.failed)return this.props.children;
        if(!this.props.page)return null;
        return h('div',{role:'alert',className:'p-6 text-muted-foreground',style:{display:'flex',alignItems:'center',gap:12}},
          h('span',null,uiText('Powertools 需要更新','Powertools needs an update')),
          h('button',{type:'button','data-testid':'agy-boundary-retry',onClick:()=>{renderError='';this.setState({failed:false,pathKey:typeof location==='object'?`${location.pathname}${location.search}`:''});},style:{padding:'4px 10px',borderRadius:6,border:'1px solid var(--border)',background:'var(--secondary)',color:'var(--foreground)',fontSize:12,cursor:'pointer'}},uiText('重试','Retry')));
      }
    }:null;
    const signalController = new AbortController();
    const autoAllowLog = [];
    let autoAllowController = null;
    let conversationCollapseController = null;
    if (typeof installSshCommandPaste === 'function') installSshCommandPaste(document, { enabled: () => options.enabled && options.sshCommandPaste, text: uiText, signal: signalController.signal });
    if (typeof installSidebarFolderDrop === 'function') {
      installSidebarFolderDrop(document, {
        enabled: () => options.enabled && options.sidebarFolderDrop,
        isSupported: () => !isRemoteSshWindow() && typeof globalThis.electronNative?.getPathForFile === 'function',
        pinProject: () => Boolean(options.sidebarFolderDropPin),
        getPathForFile: file => globalThis.electronNative?.getPathForFile?.(file) || file?.path || '',
        text: uiText,
        createProjects: (entries, opts) => adapter.createProjectsFromDroppedEntries(entries, opts),
        highlightProjects: (targets, opts) => typeof highlightProjectInSidebar === 'function'
          ? highlightProjectInSidebar(document, targets, { ...opts, fiberOf: adapter.fiber, signal: signalController.signal })
          : null,
        notify: payload => notify?.(payload),
        signal: signalController.signal
      });
    }
    if (typeof installComposerOversizedDrop === 'function') {
      installComposerOversizedDrop(document, {
        enabled: () => options.enabled,
        isSupported: () => !isRemoteSshWindow(),
        getPathForFile: file => globalThis.electronNative?.getPathForFile?.(file) || file?.path || '',
        nativeHandlesNonMediaOversized: sourceEl => adapter.composerCanReadLocalPaths?.(sourceEl),
        canInsertReference: sourceEl => typeof adapter.attachFileToComposer === 'function'
          && (typeof adapter.canAttachMention !== 'function' || adapter.canAttachMention(sourceEl)),
        canInsertDirectory: sourceEl => adapter.canAttachDirectoryMention?.(sourceEl) === true,
        getAttachmentCount: sourceEl => adapter.composerAttachments?.(sourceEl)?.length || 0,
        statPaths: async paths => (await request('composer.statPaths', { paths }, 4000))?.entries || [],
        readClipboardFiles: async () => (await request('composer.readClipboardFiles', {}, 5000))?.entries || [],
        insertText: (editable, pasted) => fallbackInsertPastedText(editable, pasted, adapter.findComposer?.(editable)?.editor),
        insertReferences: (entries, sourceEl) => Promise.all(entries.map(entry =>
          adapter.attachFileToComposer?.({
            mode: 'mention',
            kind: entry.isDirectory ? 'directory' : 'file',
            uri: entry.uri,
            path: entry.path,
            name: entry.name,
            size: entry.size,
            oversized: Boolean(entry.oversized),
            ...(entry.overLimit ? { overLimit: true } : {})
          }, sourceEl)
        )),
        forwardNormalFiles: (files, sourceEl) => adapter.attachFilesToComposer?.(files, sourceEl) ?? { ok: false, count: 0 },
        canReplayFiles: sourceEl => {
          const editor = adapter.findComposer?.(sourceEl)?.editor;
          const conversationId = adapter.composerCascadeId?.(sourceEl) || currentId();
          return () => editor === adapter.findComposer?.(sourceEl)?.editor &&
            conversationId === (adapter.composerCascadeId?.(sourceEl) || currentId());
        },
        text: uiText,
        notify: payload => notify?.(payload),
        signal: signalController.signal
      });
    }
    const PASTE_COLLAPSE_MAX_BYTES = 1048576;
    const PASTE_FILE_MAX_BYTES = Number.isFinite(globalThis.__agyPasteFileMaxBytes) && globalThis.__agyPasteFileMaxBytes > 0
      ? globalThis.__agyPasteFileMaxBytes
      : 32 * 1024 * 1024;
    const PASTE_COLLAPSE_MAX_ATTACHMENTS = 5;
    const attachOversizedPaste = async (editable, blob) => {
      const title = uiText('无法自动引用粘贴文本', 'Could not attach pasted text');
      const manualSave = uiText('原文仍在剪贴板，请保存为文件后手动引用。', 'The text is still on your clipboard. Save it as a file and attach it manually.');
      const warn = message => notify?.({ title, message, tag: 'agy-pasted-text' });
      if (!blob || blob.size > PASTE_FILE_MAX_BYTES || isRemoteSshWindow() || !adapter.canAttachMention?.(editable)) {
        warn(manualSave);
        return;
      }
      const editor = adapter.findComposer(editable)?.editor;
      const route = location.pathname;
      const cascadeId = adapter.composerCascadeId?.(editable);
      let file;
      let failure;
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',', 2)[1]);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        file = await request('file.savePastedText', { base64 }, 30000);
        if (!disposed && options.enabled && options.pasteCollapse && editable.isConnected &&
            route === location.pathname && cascadeId === adapter.composerCascadeId?.(editable) &&
            editor === adapter.findComposer(editable)?.editor) {
          await adapter.attachFileToComposer(file, editable);
          return;
        }
      } catch (error) {
        failure = error?.message;
      }
      const message = file
        ? `${uiText('请手动引用已保存的文件。', 'Attach the saved file manually.')}\n${file.path}`
        : manualSave;
      warn(failure ? `${message}\n${failure}` : message);
    };
    const fallbackInsertPastedText = (editable, pasted, lexicalEditor) => {
      try { lexicalEditor?.focus?.(); } catch {}
      try { editable?.focus?.(); } catch {}
      let inserted = false;
      if (typeof document.execCommand === 'function') {
        try { inserted = Boolean(document.execCommand('insertText', false, pasted)); } catch { inserted = false; }
      }
      if (!inserted && typeof editable?.dispatchEvent === 'function') {
        const view = document.defaultView || (typeof window !== 'undefined' ? window : null);
        const InputEventCtor = view?.InputEvent || globalThis.InputEvent;
        let evt = null;
        if (typeof InputEventCtor === 'function') {
          try {
            evt = new InputEventCtor('beforeinput', { inputType: 'insertText', data: pasted, bubbles: true, cancelable: true });
          } catch { evt = null; }
        }
        if (!evt) {
          evt = { type: 'beforeinput', inputType: 'insertText', data: pasted, bubbles: true, cancelable: true };
        }
        try { editable.dispatchEvent(evt); } catch {}
      }
    };
    document.addEventListener('paste', event => {
      if (disposed || options.enabled === false || options.pasteCollapse !== true) return;
      if (!event || event.defaultPrevented) return;
      const editable = typeof findComposerPasteTarget === 'function' ? findComposerPasteTarget(event.target) : null;
      if (!editable) return;
      const clip = event.clipboardData;
      if (!clip) return;
      if (clip.files && clip.files.length > 0) return;
      if (clip.items && Array.from(clip.items).some(item => item?.kind === 'file')) return;
      const pasted = typeof clip.getData === 'function' ? String(clip.getData('text/plain') || '') : '';
      const rawThreshold = Number(options.pasteCollapseThreshold);
      const threshold = Number.isFinite(rawThreshold) ? Math.min(100000, Math.max(200, Math.round(rawThreshold))) : 2000;
      if (!pasted || pasted.length < threshold) return;
      const blob = typeof Blob === 'function' ? new Blob([pasted]) : null;
      const byteLen = blob?.size ?? (typeof TextEncoder === 'function' ? new TextEncoder().encode(pasted).length : pasted.length);
      if (byteLen > PASTE_COLLAPSE_MAX_BYTES) {
        event.preventDefault?.();
        event.stopImmediatePropagation?.();
        void attachOversizedPaste(editable, blob);
        return;
      }
      if (typeof File !== 'function') return;
      const targetComposer = typeof adapter.findComposer === 'function' ? adapter.findComposer(editable) : null;
      const box = targetComposer?.box || null;
      if (!box || typeof box.attachFiles !== 'function') return;
      const allowsPlainText = map => {
        if (!map || typeof map !== 'object') return true;
        if (typeof map.get === 'function') return map.get('text/plain') !== false;
        if (Object.hasOwn(map, 'text/plain')) return map['text/plain'] !== false;
        return true;
      };
      if (!allowsPlainText(box.supportedMimeTypes)) return;
      if (typeof adapter.composerSupportsTextAttach === 'function' && !adapter.composerSupportsTextAttach(editable)) return;
      const existingRaw = typeof box.getMediaAttachments === 'function'
        ? box.getMediaAttachments()
        : (typeof adapter.composerAttachments === 'function' ? adapter.composerAttachments(editable) : []);
      const existing = Array.isArray(existingRaw) ? existingRaw : [];
      if (existing.length >= PASTE_COLLAPSE_MAX_ATTACHMENTS) return;
      const taken = new Set(existing.map(m => String(m?.description || m?.name || m?.fileName || '').trim().toLowerCase()).filter(Boolean));
      let seq = 1;
      while (taken.has(`pasted-${seq}.txt`)) seq++;
      const file = new File([pasted], `pasted-${seq}.txt`, { type: 'text/plain' });
      event.preventDefault?.();
      event.stopImmediatePropagation?.();
      try {
        Promise.resolve(box.attachFiles([file])).catch(() => {
          fallbackInsertPastedText(editable, pasted, targetComposer?.editor);
        });
      } catch {
        fallbackInsertPastedText(editable, pasted, targetComposer?.editor);
      }
    }, { capture: true, signal: signalController.signal });
    const KNOWN_LOCAL_MACHINE_LABELS = [
      'This computer',
      '此计算机',
      '这台电脑',
      '本机',
      '這台電腦',
      '這部電腦',
      'このパソコン',
      'このコンピュータ',
      '이 컴퓨터',
      'Cet ordinateur',
      'Dieser Computer',
      'Este ordenador',
      'Este equipo',
      'Este computador',
      'Этот компьютер',
      'Máy tính này',
      'Bu bilgisayar',
      'คอมพิวเตอร์เครื่องนี้'
    ];
    const readLocalMachineLabels = () => {
      const seen = new Set();
      const labels = [];
      const addLabel = value => {
        const clean = String(value || '').trim();
        if (!clean || clean.length > 64 || /[\u0000-\u001f\u007f"\\]/.test(clean)) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        labels.push(clean);
      };
      for (const preset of KNOWN_LOCAL_MACHINE_LABELS) addLabel(preset);
      try {
        addLabel(globalThis.chrome?.i18n?.getMessage?.('7003307161657259458'));
      } catch {}
      return labels;
    };
    const buildHideLocalMachineCss = labels => labels.map(label => {
      const sel = `[data-testid="conversation-row-sidebar"][data-subtext="${label}" i]`;
      const tailSel = `[data-testid="conversation-row-sidebar"][data-subtext$=" / ${label}" i]`;
      return `html[data-agy-hide-local-machine] ${sel} > div > div.flex-col > span.text-muted-foreground.select-none:has(> span.flex-1.min-w-0.truncate:only-child){display:none!important}
      html[data-agy-hide-local-machine] ${sel}:has(> div > div.flex-col > span.text-muted-foreground.select-none > span.flex-1.min-w-0.truncate:only-child){align-items:center!important}
      html[data-agy-hide-local-machine] ${tailSel} > div > div.flex-col > span.text-muted-foreground.select-none > span.flex-1.min-w-0.truncate:last-child{display:none!important}`;
    }).join('\n      ');
    const localMachineLabels = readLocalMachineLabels();
    const hideLocalMachineSubtitleCss = buildHideLocalMachineCss(localMachineLabels);
    const densityStyle = document.createElement('style');
    densityStyle.dataset.agyDensityStyle = '';
    densityStyle.textContent = `
      [data-agy-powertools-root="local-html"]{position:relative;display:inline-flex;flex:none;align-items:center;margin-inline-start:4px}
      [data-testid="agy-open-local-html-btn"]{min-height:24px;padding-inline:7px;border:1px solid var(--border);border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11px;cursor:pointer}
      @media(hover:hover){[data-testid="agy-open-local-html-btn"]:hover{background:var(--secondary);color:var(--foreground)}}
      .agy-local-html-path{position:fixed;inset:var(--agy-html-path-top) var(--agy-html-path-right) auto auto;margin:0;width:min(300px,calc(100vw - 8px));padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--popover,var(--background));color:var(--foreground);z-index:9999}
      .agy-local-html-path:not([hidden]){display:grid;gap:8px}
      .agy-local-html-path label{display:grid;gap:4px}
      .agy-local-html-path input,.agy-local-html-path button{min-height:26px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:var(--secondary);color:inherit}
      .agy-local-html-path [role="status"]:empty{display:none}
      [data-agy-sidebar-title-prefix]::before{content:attr(data-agy-sidebar-title-prefix);color:var(--muted-foreground);opacity:.78;font-weight:var(--agy-fw-normal,400);font-variant-numeric:tabular-nums;margin-right:6px}
      html[data-agy-custom-weight]{--agy-fw-light:max(100,calc(var(--agy-custom-weight) - 100));--agy-fw-normal:var(--agy-custom-weight);--agy-fw-medium:min(900,calc(var(--agy-custom-weight) + 100));--agy-fw-semibold:min(900,calc(var(--agy-custom-weight) + 200));--agy-fw-bold:min(900,max(700,calc(var(--agy-custom-weight) + 250)))}
      html[data-agy-custom-weight] body{--font-weight-light:var(--agy-fw-light)!important;--font-weight-normal:var(--agy-fw-normal)!important;--font-weight-medium:var(--agy-fw-medium)!important;--font-weight-semibold:var(--agy-fw-semibold)!important;--font-weight-bold:var(--agy-fw-bold)!important}
      html[data-agy-custom-weight] :where(body,.font-normal){font-weight:var(--agy-fw-normal)}
      html[data-agy-custom-weight] :where(.font-light){font-weight:var(--agy-fw-light)}
      html[data-agy-custom-weight] :where(.font-medium){font-weight:var(--agy-fw-medium)}
      html[data-agy-custom-weight] :where(.font-semibold){font-weight:var(--agy-fw-semibold)}
      html[data-agy-custom-weight] :where(b,strong,.font-bold,h1,h2,h3,h4,h5,h6){font-weight:var(--agy-fw-bold)}
      html[data-agy-custom-font] body{--font-sans:var(--agy-custom-font),system-ui,-apple-system,sans-serif!important;--font-mono:var(--agy-custom-font),ui-monospace,monospace!important;--editor-font-family:var(--font-mono)!important;--vscode-editor-font-family:var(--font-mono)!important;font-family:var(--font-sans)!important;font-variation-settings:normal!important}
      html[data-agy-custom-font] :is(.font-sans,button,input,textarea,select,[contenteditable=true]):not(.xterm,.xterm *,.google-symbols,.google-symbols *,.codicon,.codicon *,[class*="material-symbols"],[class*="material-symbols"] *){font-family:var(--font-sans)!important;font-variation-settings:normal!important}
      html[data-agy-custom-font] :is(pre,code,kbd,samp,.font-mono,.code-block):not(.xterm,.xterm *,.google-symbols,.google-symbols *,.codicon,.codicon *,[class*="material-symbols"],[class*="material-symbols"] *){font-family:var(--font-mono)!important;font-variation-settings:normal!important}

      html[data-agy-keep-outline] [data-testid="conversation-navigator"].invisible{visibility:visible!important}
      html[data-agy-keep-outline] [data-testid="conversation-navigator"].invisible :is(ol,button,[role="button"]){pointer-events:auto!important}
      html[data-agy-keep-outline] :is([data-testid="overview-panel-host"],[data-testid="conversation-view"]):has([data-testid="conversation-navigator"].invisible){--conversation-nav-reserve:2rem}
      html[data-agy-keep-outline] [data-testid="overview-panel-host"][style*="--overview-panel-reserve: 336px"],
      html[data-agy-keep-outline] [data-testid="overview-panel-host"][style*="--overview-panel-reserve:336px"],
      html[data-agy-keep-outline][data-agy-pin-overview] [data-testid="overview-panel-host"][style*="--overview-panel-reserve"]:not([style*="--overview-panel-reserve: 0"]):not([style*="--overview-panel-reserve:0"]){--conversation-nav-reserve:3.5rem}
      @media (max-width: 1120px){
        html[data-agy-pin-overview] [data-testid="overview-panel-host"][style*="--overview-panel-reserve"]:not([style*="--overview-panel-reserve: 0"]):not([style*="--overview-panel-reserve:0"]){--overview-panel-reserve:clamp(220px,28vw,320px)!important}
        html[data-agy-pin-overview] [data-testid="overview-panel-host-sibling"]{width:clamp(220px,28vw,320px)!important;max-width:clamp(220px,28vw,320px)!important}
        html[data-agy-pin-overview] [data-testid="overview-panel-host"][style*="--overview-panel-reserve: 0"] [data-testid="overview-panel-host-sibling"],
        html[data-agy-pin-overview] [data-testid="overview-panel-host"][style*="--overview-panel-reserve:0"] [data-testid="overview-panel-host-sibling"],
        html[data-agy-pin-overview] [data-testid="overview-panel-host-sibling"][data-ending-style],
        html[data-agy-pin-overview] [data-testid="overview-panel-host-sibling"][data-agy-ov-closed],
        html[data-agy-pin-overview] [data-testid="overview-panel-host-sibling"]:not(:has([data-testid="overview-panel"])){width:0!important;max-width:0!important;min-width:0!important;pointer-events:none!important;overflow:hidden!important}
      }
      [data-agy-ov-flex]{min-height:0!important}
      [data-agy-ov-native-scroll]{flex:1 1 auto;min-height:0!important;overscroll-behavior:contain}
      [data-agy-ov-scroll]{flex:1 1 auto;min-height:0!important;overflow-y:auto!important;overscroll-behavior:contain}
      [data-agy-ov-floating]{max-block-size:calc(100vh - var(--pt-ov-top,72px) - 16px)}
      [data-agy-ov-unfreeze]{opacity:1!important;transform:none!important;visibility:visible!important;pointer-events:auto!important}
      [data-agy-ov-closed],[data-agy-ov-closed] *,[data-testid="overview-panel-host"] [data-ending-style],[data-testid="overview-panel-host"] [data-ending-style] *{pointer-events:none!important}
      [data-agy-ov-toolbar]{position:sticky;top:0;z-index:2;background:inherit;flex-shrink:0}
      .agy-overview-pin-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;margin-right:2px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);opacity:.55;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,opacity 140ms ease;outline:none}
      .agy-overview-pin-btn:hover{background:color-mix(in srgb,var(--foreground) 8%,transparent);color:var(--foreground)!important;opacity:1!important}
      .agy-overview-pin-btn:focus-visible{box-shadow:0 0 0 1.5px var(--border);opacity:1!important}
      .agy-overview-pin-btn[aria-pressed="true"]{color:var(--foreground);background:transparent;opacity:.85}
      .agy-overview-pin-btn[aria-pressed="true"]:hover{background:color-mix(in srgb,var(--foreground) 8%,transparent);color:var(--foreground)!important;opacity:1!important}
      .agy-overview-pin-btn svg{width:13px;height:13px;display:block;flex-shrink:0;transition:transform 140ms ease}
      @media(prefers-reduced-motion:reduce){.agy-overview-pin-btn,.agy-overview-pin-btn svg{transition:none}}
      [data-testid="agy-composer-quota-popover"]{width:268px!important}
      html[data-agy-account-switcher] [data-testid="settings-button"]{display:none!important}
      html[data-agy-user-bubble] [data-testid="user-input-step"] .agy-user-bubble-frame{background:color-mix(in srgb,var(--agy-bubble-tint,var(--primary)) var(--agy-bubble-border,36%),var(--border))!important}
      html[data-agy-user-bubble] [data-testid="user-input-step"] [data-testid="user-message-bubble"]{background:color-mix(in srgb,var(--agy-bubble-tint,var(--primary)) var(--agy-bubble-bg,20%),var(--card))!important}
      html[data-agy-user-bubble] body[data-agy-theme] [data-testid="user-input-step"] [data-testid="user-message-bubble"]{box-shadow:var(--glass-shadow,none)!important}
      html[data-agy-user-bubble][data-agy-bubble-fg] [data-testid="user-input-step"] [data-testid="user-message-bubble"]{color:var(--agy-bubble-fg)!important}
      html[data-agy-user-bubble][data-agy-bubble-fg] [data-testid="user-input-step"] [data-testid="user-message-bubble"] :is(p,div,li,a):not([data-lexical-decorator]){color:inherit!important}
      html[data-agy-compact] [data-testid="agent-response"]{line-height:1.4}
      html[data-agy-compact] [data-testid="agent-response"] :is([data-markdown-root],p,li,pre,code,button,.text-base){line-height:1.4}
      html[data-agy-compact] [data-testid="agent-response"] :is(.text-sm,.text-compact){line-height:1.4}
      html[data-agy-compact] [data-testid="agent-response"] :is([data-testid="worked-for-collapsible"],[data-testid="agy-completion-tools-toggle"],[data-testid="tool-group-collapsible"],div.group.min-h-8){min-height:24px;padding-block:2px}
      html[data-agy-compact] [data-testid="agent-response"] [data-testid="cascade-system-message-toolbar"]{gap:4px}
      html[data-agy-compact] [data-testid="cascade-system-message-toolbar"]{line-height:1.4;gap:4px}
      html[data-agy-compact] [data-testid="cascade-system-message-toolbar"] :is([data-markdown-root],p,pre,code,button,.text-base){line-height:1.4}
      html[data-agy-compact] [data-testid="cascade-system-message-toolbar"] :is(p,ul,ol){margin-block:.35em}
      html[data-agy-compact] [data-testid="user-input-step"],html[data-agy-compact] [data-testid="user-input-step"] .text-base{line-height:1.4}
      /* Native markdown is a flex column. Keep one source of block spacing,
         including the host's important heading and divider margins. */
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root]{line-height:1.4;gap:0}
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] :is(p,ul,ol,blockquote){margin-block:0}
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] > :not(style) + :not(style){margin-block-start:8px}
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] :is(h1,h2,h3,h4,h5,h6){line-height:1.4}
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] li{margin-block:2px}
      html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] :is(li,blockquote) > :not(style) + :not(style){margin-block-start:6px}
      /* Important native utilities live in a cascade layer. An earlier host
         layer is required to override them, regardless of specificity. */
      @layer theme {
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] :is(h1,h2,h3,h4,h5,h6){margin-block:12px 0!important}
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] blockquote > :first-child{margin-block-start:0!important}
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] hr{margin-block:12px!important}
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] hr + :not(style){margin-block-start:0!important}
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] > :first-child,html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] > style + :not(style){margin-block-start:0!important}
        html[data-agy-compact] [data-testid="agent-response"] [data-markdown-root] > :last-child{margin-block-end:0!important}
      }
      html[data-agy-compact] [data-testid="user-input-step"]{padding-top:.75rem}
      html[data-agy-compact] [data-agy-powertools-root="completion"]{margin-block:.125rem}
      [data-markdown-root] del[data-agy-single-tilde="1"]{text-decoration:none!important}
      [data-markdown-root] del[data-agy-single-tilde="1"]::before,[data-markdown-root] del[data-agy-single-tilde="1"]::after{content:"~"}
      html[data-agy-hide-voice] .surface-composer-card span:has(> [data-testid="voice-live-pill"]:not(.bg-red-600) > [data-testid="voice-start-button"]):not(:has([data-testid="voice-end-button"], [data-testid="voice-error-tip"])),html[data-agy-hide-voice] .surface-composer-card [data-testid="voice-live-pill"]:has(> [data-testid="voice-start-button"]):not(.bg-red-600):not(:has([data-testid="voice-end-button"])),html[data-agy-hide-voice] .surface-composer-card [data-testid="voice-start-button"]{display:none!important}
      html[data-agy-hide-local-machine] [data-testid="project-header"][data-location-id="local"] [data-testid="project-header-machine"]{display:none!important}
      html[data-agy-hide-local-machine] [data-testid="project-header"][data-location-id="local"] [data-testid="project-header-name"]{max-width:none!important;flex-shrink:1!important}
      ${hideLocalMachineSubtitleCss}
      [data-agy-powertools-root="compact-turn-meta"]{display:flex;flex:0 0 auto;align-self:stretch;justify-content:flex-end;margin-block:2px 4px;text-align:right}
      [data-testid="user-input-step"][data-agy-editing-target]{align-items:stretch!important}
      [data-testid="user-input-step"][data-agy-editing-target] > :not([data-agy-editor-slot]){display:none!important}
      [data-agy-editor-slot]{width:100%}
      @keyframes agy-soft-in{from{opacity:0}to{opacity:1}}
      .agy-quota-halo-root{position:absolute;inset:0;pointer-events:none;z-index:2;border-radius:inherit}
      .agy-quota-halo-svg{position:absolute;inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px);pointer-events:none;overflow:visible;transition:opacity 320ms cubic-bezier(.22,1,.36,1)}
      .agy-quota-halo-svg[data-dimmed=true]{opacity:0}
      .agy-quota-halo-track{stroke:color-mix(in srgb,var(--foreground,#888) 12%,transparent);transition:opacity 260ms ease}
      .dark .agy-quota-halo-track{stroke:color-mix(in srgb,var(--foreground,#888) 14%,transparent)}
      .agy-quota-halo-glow{opacity:.22;filter:blur(2.8px);transition:stroke-dasharray 460ms cubic-bezier(.22,1,.36,1),stroke-dashoffset 460ms cubic-bezier(.22,1,.36,1),opacity 260ms ease}
      .dark .agy-quota-halo-glow{opacity:.4}
      .agy-quota-halo-stroke{opacity:.82;transition:stroke-dasharray 460ms cubic-bezier(.22,1,.36,1),stroke-dashoffset 460ms cubic-bezier(.22,1,.36,1),opacity 260ms ease}
      .dark .agy-quota-halo-stroke{opacity:.92}
      .agy-quota-halo-svg[data-halo-tone=monochrome] .agy-quota-halo-glow{opacity:.32}
      .dark .agy-quota-halo-svg[data-halo-tone=monochrome] .agy-quota-halo-glow{opacity:.46}
      .agy-quota-halo-svg[data-halo-tone=monochrome] .agy-quota-halo-stroke{opacity:.92}
      .dark .agy-quota-halo-svg[data-halo-tone=monochrome] .agy-quota-halo-stroke{opacity:1}
      .agy-beam-canvas{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);pointer-events:none;display:block;z-index:3}
      .agy-beam-fallback-svg{position:absolute;inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px);pointer-events:none;overflow:visible;z-index:3;opacity:0;transition:opacity 420ms ease}
      .agy-beam-fallback-svg[data-active=true]{opacity:1}
      @keyframes agy-beam-dash{from{stroke-dashoffset:0}to{stroke-dashoffset:-100}}
      .agy-beam-fallback-arc{animation:agy-beam-dash calc(2.8s / var(--agy-beam-speed,1)) linear infinite}
      .agy-beam-fallback-svg:not([data-active=true]) .agy-beam-fallback-arc{animation-play-state:paused}
      [data-agy-powertools-root="ring"],[data-agy-powertools-root="progress"],[data-agy-powertools-root="overview-quota"],[data-agy-powertools-root="composer-git"],[data-agy-powertools-root="composer-ext-workers"]{animation:agy-soft-in 140ms ease-out both}
      @media(prefers-reduced-motion:reduce){[data-agy-powertools-root="ring"],[data-agy-powertools-root="progress"],[data-agy-powertools-root="overview-quota"],[data-agy-powertools-root="composer-git"],[data-agy-powertools-root="composer-ext-workers"]{animation:none}.agy-quota-halo-svg,.agy-quota-halo-track,.agy-quota-halo-glow,.agy-quota-halo-stroke,.agy-composer-git-item,.agy-composer-git-trigger,.agy-git-branch-row,.agy-composer-ext-trigger,.agy-composer-ext-row{transition:none}.agy-composer-ext-dot{animation:none!important}}
      .agy-composer-ext-root{display:flex;align-items:center;width:100%;box-sizing:border-box;padding:2px 6px 5px;min-width:0;overflow:hidden}
      .surface-composer-card > .agy-composer-ext-root{padding:5px 12px 4px;border-bottom:1px solid color-mix(in srgb,var(--border) 50%,transparent)}
      [data-testid="agy-inline-edit-host"] [data-agy-powertools-root="composer-ext-workers"],[data-agy-editor-slot] [data-agy-powertools-root="composer-ext-workers"]{display:none!important}
      .agy-composer-bar-sep{width:1px;height:12px;flex:0 0 auto;background:color-mix(in srgb,var(--foreground) 14%,transparent);margin:0 -4px}
      @keyframes agy-ext-dot-pulse{0%,100%{opacity:1}50%{opacity:.4}}
      .agy-composer-ext-trigger{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;flex:0 1 auto;overflow:hidden;height:26px;padding:0 6px;margin:0 -6px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1.35;text-align:left;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
      .agy-composer-ext-trigger:hover,.agy-composer-ext-trigger:focus-visible,.agy-composer-ext-trigger[aria-expanded="true"]{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent);outline:none}
      .agy-composer-ext-trigger[aria-expanded="true"]{font-weight:var(--agy-fw-medium,500)}
      .agy-composer-ext-trigger[data-tone="waiting"]{color:var(--warning)}
      .agy-composer-ext-trigger[data-tone="waiting"]:hover,.agy-composer-ext-trigger[data-tone="waiting"]:focus-visible,.agy-composer-ext-trigger[data-tone="waiting"][aria-expanded="true"]{color:var(--warning);background:color-mix(in srgb,var(--warning) 9%,transparent)}
      .agy-composer-ext-ico{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;color:var(--primary)}
      .agy-composer-ext-trigger[data-tone="waiting"] .agy-composer-ext-ico{color:var(--warning)}
      .agy-composer-ext-dot{width:6px;height:6px;border-radius:9999px;flex-shrink:0;background:currentColor;animation:agy-ext-dot-pulse 1.8s ease-in-out infinite}
      .agy-composer-ext-label{min-width:0;flex:0 1 auto;font-size:13px;font-weight:inherit;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-composer-ext-pop{width:308px!important;max-width:min(352px,calc(100vw - 24px))!important;padding:6px!important;overflow:hidden!important}
      .agy-composer-ext-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px 6px;font-size:12px;line-height:1.35;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .agy-composer-ext-pop-list{display:flex;flex-direction:column;gap:1px;max-height:min(260px,46vh);overflow-y:auto}
      .agy-composer-ext-row{display:flex;align-items:center;gap:8px;width:100%;padding:7px 8px;border:0;border-radius:7px;background:transparent;color:var(--foreground);font:inherit;font-size:13px;line-height:1.35;text-align:left;cursor:pointer;transition:background-color 110ms ease;box-sizing:border-box;min-width:0}
      .agy-composer-ext-row:hover,.agy-composer-ext-row:focus-visible{background:var(--secondary);outline:none}
      .agy-composer-ext-row-dot{width:6px;height:6px;border-radius:9999px;flex-shrink:0;background:var(--primary)}
      .agy-composer-ext-row-dot[data-tone="waiting"]{background:var(--warning)}
      .agy-composer-ext-row-main{display:flex;flex-direction:column;min-width:0;flex:1;gap:1px}
      .agy-composer-ext-row-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:var(--agy-fw-medium,500)}
      .agy-composer-ext-row-sub{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--muted-foreground)}
      .agy-composer-ext-row-waiting{display:inline-flex;align-items:center;padding:1px 6px;border-radius:9999px;flex-shrink:0;font-size:11px;line-height:15px;font-weight:var(--agy-fw-medium,500);background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning)}
      .agy-composer-git-root{display:flex;align-items:center;width:100%;box-sizing:border-box;padding:2px 6px 5px;min-width:0;overflow:hidden}
      .surface-composer-card > .agy-composer-git-root{padding:5px 12px 4px;border-bottom:1px solid color-mix(in srgb,var(--border) 50%,transparent)}
      [data-testid="agy-inline-edit-host"] [data-agy-powertools-root="composer-git"],[data-agy-editor-slot] [data-agy-powertools-root="composer-git"]{display:none!important}
      .agy-composer-git-pill{display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;width:100%;box-sizing:border-box;min-width:0;min-height:26px;padding:0 7px;border:0;border-radius:0;background:transparent;font:inherit;font-size:13px;line-height:1.35;color:var(--muted-foreground)}
      .agy-composer-git-item{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;height:26px;padding:0 6px;margin:0 -6px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1.35;text-align:left;transition:background-color 120ms ease,color 120ms ease}
      .agy-composer-git-env{cursor:default;flex:0 0 auto}
      .agy-composer-git-ws{flex:0 1 auto;overflow:hidden}
      .agy-composer-git-item-btn{cursor:pointer}
      .agy-composer-git-item-btn:hover,.agy-composer-git-item-btn:focus-visible,.agy-composer-git-item-btn[aria-expanded="true"]{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent);outline:none}
      .agy-composer-git-trigger{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;flex:0 1 auto;overflow:hidden;height:26px;padding:0 6px;margin:0 -6px;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1.35;text-align:left;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
      .agy-composer-git-trigger:hover,.agy-composer-git-trigger:focus-visible,.agy-composer-git-trigger[aria-expanded="true"]{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent);outline:none}
      .agy-composer-git-trigger[aria-expanded="true"]{font-weight:var(--agy-fw-medium,500)}
      .agy-composer-git-name,.agy-composer-git-branch{min-width:0;font-size:13px;font-weight:inherit;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-composer-git-chev{display:inline-flex;align-items:center;flex-shrink:0;color:currentColor;opacity:.68;margin-inline-start:-2px;transition:opacity 120ms ease}
      .agy-composer-git-trigger:hover .agy-composer-git-chev,.agy-composer-git-trigger[aria-expanded="true"] .agy-composer-git-chev{opacity:.96}
      .agy-composer-git-icon{display:inline-flex;align-items:center;flex-shrink:0;color:currentColor;opacity:.82}
      .agy-composer-git-item-btn:hover .agy-composer-git-icon,.agy-composer-git-trigger:hover .agy-composer-git-icon,.agy-composer-git-trigger[aria-expanded="true"] .agy-composer-git-icon{opacity:.96}
      .agy-composer-git-tag{display:inline-flex;align-items:center;padding:1px 6px;border-radius:9999px;font-size:11px;line-height:15px;font-weight:var(--agy-fw-medium,500);flex-shrink:0;background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--muted-foreground)}
      .agy-composer-git-tag[data-tone="warn"]{background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning)}
      .agy-composer-git-tag[data-tone="error"]{background:color-mix(in srgb,var(--error) 16%,transparent);color:var(--error)}
      .agy-composer-ext-role,.agy-composer-git-tag.agy-composer-ext-role{display:inline-flex;align-items:center;flex:0 4 auto;min-width:0;max-width:min(420px,100%);overflow:hidden}
      .agy-composer-ext-role-text{display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-composer-git-pop{width:344px!important;max-width:min(384px,calc(100vw - 24px))!important;padding:0!important;overflow:hidden!important}
      .agy-git-pop-search{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--border);color:var(--muted-foreground)}
      .agy-git-pop-search input,.agy-git-pop-search input:focus,.agy-git-pop-search input:focus-visible{width:100%;min-width:0;padding:0;margin:0;border:0!important;outline:0 none!important;box-shadow:none!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important;background:transparent!important;color:var(--foreground);font:inherit;font-size:13px;line-height:1.4}
      .agy-git-pop-search input::placeholder{color:var(--muted-foreground);opacity:.8}
      @layer theme{.agy-git-pop-search input,.agy-git-pop-search input:focus,.agy-git-pop-search input:focus-visible{outline:0 none!important;box-shadow:none!important;border:0!important;--tw-ring-shadow:0 0 #0000!important}}
      .agy-git-pop-body{display:flex;flex-direction:column;gap:1px;padding:6px;max-height:min(320px,52vh);overflow-y:auto;box-sizing:border-box}
      .agy-git-pop-repo{display:flex;align-items:center;gap:7px;padding:5px 8px 6px;font-size:12px;line-height:1.35;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground);min-width:0}
      .agy-git-pop-repo-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-git-pop-notice{margin:2px 4px 4px;padding:7px 9px;border-radius:7px;font-size:12px;line-height:1.45;background:color-mix(in srgb,var(--warning) 12%,transparent);color:var(--warning)}
      .agy-git-pop-notice[data-tone="error"]{background:color-mix(in srgb,var(--error) 12%,transparent);color:var(--error)}
      .agy-git-pop-empty{padding:14px 10px;text-align:center;font-size:12.5px;color:var(--muted-foreground)}
      .agy-git-branch-row{display:flex;align-items:flex-start;gap:9px;width:100%;padding:7px 8px;border:0;border-radius:7px;background:transparent;color:var(--foreground);font:inherit;font-size:13px;line-height:1.35;text-align:left;cursor:pointer;transition:background-color 110ms ease;box-sizing:border-box;min-width:0}
      .agy-git-branch-row:hover:not(:disabled),.agy-git-branch-row:focus-visible:not(:disabled){background:var(--secondary);outline:none}
      .agy-git-branch-row[data-current="true"] .agy-git-branch-title{font-weight:var(--agy-fw-semibold,600)}
      .agy-git-branch-row.is-occupied{color:var(--muted-foreground);opacity:.65;cursor:not-allowed}
      .agy-git-branch-row:disabled:not(.is-occupied){opacity:.62;cursor:wait}
      .agy-git-branch-ico{display:inline-flex;align-items:center;flex-shrink:0;margin-top:2px;color:var(--muted-foreground)}
      .agy-git-branch-row[data-current="true"] .agy-git-branch-ico{color:var(--foreground)}
      .agy-git-branch-main{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
      .agy-git-branch-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
      .agy-git-branch-sub{font-size:11.5px;line-height:1.35;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-git-branch-right{display:inline-flex;align-items:center;flex-shrink:0;margin-left:auto;padding-left:6px;margin-top:2px;color:var(--foreground)}
      .agy-git-branch-busy{font-size:11.5px;color:var(--muted-foreground);white-space:nowrap}
      .agy-composer-git-folder-pop{width:300px!important;max-width:min(340px,calc(100vw - 24px))!important;padding:6px!important}
      .agy-composer-footer:has([data-agy-powertools-root="ring"],[data-agy-powertools-root="subagent-composer"]) > :first-child{overflow:hidden}
      /* Reserve the width of a common reading with an invisible copy in the label's own font, so live digits never shrink the footer; longer values still grow it. Zero specificity keeps the narrow-footer hide rules in charge. */
      :where(.agy-composer-label[data-agy-reserve],.agy-composer-label [data-agy-reserve]){display:inline-block;white-space:nowrap;text-align:start}
      :where(.agy-composer-label[data-agy-reserve],.agy-composer-label [data-agy-reserve])::after{content:attr(data-agy-reserve);display:block;height:0;overflow:hidden;visibility:hidden;white-space:nowrap;pointer-events:none}
      @container input-footer (max-width: 500px){
        [data-testid="agy-speed-stats-trigger"],[data-testid="agy-subagent-speed-stats-trigger"],[data-testid="agy-composer-quota-trigger"]{width:28px;min-width:28px;padding-inline:0;gap:0;justify-content:center}
        [data-testid="agy-speed-stats-trigger"] .agy-composer-label,[data-testid="agy-subagent-speed-stats-trigger"] .agy-composer-label,[data-testid="agy-composer-quota-trigger"] .agy-composer-label{display:none}
      }
      @container input-footer (max-width: 400px){
        [data-testid="agy-context-ring-trigger"],[data-testid="agy-subagent-context-ring-trigger"]{width:28px;min-width:28px;padding-inline:0;gap:0;justify-content:center}
        [data-testid="agy-context-ring-trigger"] .agy-composer-label,[data-testid="agy-subagent-context-ring-trigger"] .agy-composer-label{display:none}
      }
      @container input-footer (max-width: 300px){
        [data-testid="agy-subagent-model-chip"]{display:none}
      }
      @container input-footer (max-width: 240px){
        [data-testid="agy-speed-stats-trigger"],[data-testid="agy-subagent-speed-stats-trigger"],[data-testid="agy-composer-quota-trigger"]{display:none}
      }
      [data-agy-subagent-expand-proxied="true"] [data-testid="subagent-node-detail"] [data-testid="subagent-expand"]{display:none!important}
      .agy-subagent-expand-proxy svg{transition:transform 140ms ease}
      /* Use the model picker's type scale, including nested native disclosure rows. */
      .agy-metrics-menu,.agy-composer-label{
        font-family:var(--font-sans);
        font-weight:var(--agy-fw-normal,var(--font-weight-normal));
        font-size:var(--text-sm);
        line-height:var(--text-sm--line-height);
      }
      .agy-metrics-menu{
        --text-compact:var(--text-sm);
        --text-compact--line-height:var(--text-sm--line-height);
      }
      .agy-ctx-seg{transition:opacity 140ms ease,filter 140ms ease;cursor:pointer}
      .agy-ctx-seg[data-active="true"]{filter:brightness(1.14)}
      .agy-ctx-seg[data-dimmed="true"]{opacity:.32}
      .agy-ctx-row{border-radius:6px;padding:4px 6px;margin-inline:-6px;transition:background-color 120ms ease,opacity 140ms ease;cursor:default}
      .agy-ctx-row:hover,.agy-ctx-row[data-active="true"]{background:color-mix(in srgb,var(--foreground) 6%,transparent)}
      .agy-ctx-row[data-dimmed="true"]{opacity:.46}
      .agy-ctx-row-expandable{cursor:pointer;border:0;background:transparent;font-family:inherit;font-weight:inherit;width:calc(100% + 12px);text-align:left}
      .agy-ctx-row-expandable:focus-visible{outline:none;box-shadow:inset 0 0 0 1.5px var(--border)}
      .agy-ctx-chevron{display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;flex-shrink:0;color:var(--muted-foreground);opacity:.72;transition:transform 140ms ease,opacity 140ms ease}
      .agy-ctx-row-expandable:hover .agy-ctx-chevron,.agy-ctx-row-expandable[aria-expanded="true"] .agy-ctx-chevron{opacity:1;color:var(--foreground)}
      .agy-ctx-row-expandable[aria-expanded="true"] .agy-ctx-chevron{transform:rotate(90deg)}
      .agy-ctx-children{margin:1px 0 4px 4px;padding-left:14px;border-left:1px solid color-mix(in srgb,var(--border) 85%,transparent)}
      .agy-ctx-child-row{padding:2px 0;font-size:var(--text-xs);line-height:var(--text-xs--line-height)}
      .agy-ctx-limit-box{display:flex;flex-direction:column;gap:5px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid color-mix(in srgb,var(--border) 82%,transparent)}
      .agy-ctx-limit-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:15px;font-size:var(--text-xs);line-height:var(--text-xs--line-height);min-width:0}
      .agy-ctx-limit-title{color:var(--muted-foreground);white-space:nowrap;flex-shrink:0}
      .agy-ctx-limit-hint{color:var(--muted-foreground);opacity:.82;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:right;font-size:var(--text-xs)}
      .agy-ctx-limit-rail{display:grid;grid-template-columns:1.35fr 1fr 1fr 1fr .82fr;gap:2px;padding:2px;border-radius:8px;background:color-mix(in srgb,var(--secondary) 82%,transparent);border:1px solid color-mix(in srgb,var(--border) 70%,transparent)}
      .agy-ctx-limit-opt{display:inline-flex;align-items:center;justify-content:center;min-width:0;min-height:24px;padding:0 5px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font-family:inherit;font-size:var(--text-xs);font-weight:inherit;line-height:var(--text-xs--line-height);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,box-shadow 120ms ease,opacity 120ms ease}
      .agy-ctx-limit-opt:hover:not(:disabled){color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .agy-ctx-limit-opt[aria-checked="true"]{background:var(--card);color:var(--foreground);font-weight:var(--agy-fw-medium,var(--font-weight-medium));box-shadow:0 1px 2px rgba(0,0,0,.08),inset 0 0 0 1px color-mix(in srgb,var(--border) 78%,transparent)}
      .agy-ctx-limit-opt:focus-visible{outline:none;box-shadow:inset 0 0 0 1.5px var(--border)}
      .agy-ctx-limit-opt:disabled{opacity:.48;cursor:not-allowed}
      .agy-step-cache-bar{display:flex;height:6px;gap:2px;border-radius:9999px;overflow:hidden;background:var(--secondary);margin-bottom:6px}
      [data-testid="aux-pane-split"][data-agy-ext-aux-open="split"]{display:flex!important;min-width:0;overflow:hidden}
      [data-testid="aux-pane-split"][data-agy-ext-aux-open="split"] > :first-child{flex:1 1 0%!important;min-width:0!important;width:auto!important;max-width:none!important}
      [data-testid="aux-pane-split"][data-agy-ext-aux-open="overlay-aux"]{position:relative}
      [data-agy-ext-aux-body="1"]{position:relative!important}
      [data-agy-powertools-root="ext-aux-pane"]{position:relative;display:flex;flex-direction:column;height:100%;min-width:0;max-width:calc(100vw - 300px);box-sizing:border-box;border-left:1px solid var(--border);background:var(--background);z-index:25;overflow:hidden}
      [data-agy-powertools-root="ext-aux-pane"][data-aux-mode="native-tab"]{position:absolute!important;inset:0!important;width:auto!important;max-width:none!important;height:auto!important;flex:none!important;border-left:0!important;z-index:15!important;background:var(--background);overflow:hidden}
      [data-agy-powertools-root="ext-aux-pane"][data-aux-mode="overlay-aux"]{position:absolute;top:0;right:0;bottom:0;flex:none}
      [data-agy-powertools-root="ext-aux-pane"][data-aux-mode="fallback"]{position:fixed;top:36px;right:0;bottom:0;flex:none;box-shadow:-4px 0 20px rgba(0,0,0,.14)}
      [data-agy-powertools-root="ext-aux-tab"]{display:inline-flex;align-items:center;flex:none;max-width:220px;min-width:0}
      [data-agy-ext-tab-active="1"] > :not([data-agy-powertools-root="ext-aux-tab"]){opacity:.65}
      [data-agy-ext-tab-active="1"] > :not([data-agy-powertools-root="ext-aux-tab"]):hover{opacity:1}
      .agy-step-cache-seg{height:100%;transition:width 220ms ease}
      .agy-spark-card{margin:4px 8px 6px;padding:8px 10px 7px;border-radius:8px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 45%,transparent);display:flex;flex-direction:column;gap:5px}
      .agy-spark-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:var(--text-xs);line-height:var(--text-xs--line-height);font-variant-numeric:tabular-nums;min-height:15px}
      .agy-spark-title{color:var(--muted-foreground);white-space:nowrap;flex-shrink:0}
      .agy-spark-val{color:var(--foreground);font-weight:var(--agy-fw-medium,var(--font-weight-medium));white-space:nowrap;flex-shrink:0}
      .agy-spark-speed-val{color:var(--primary);font-weight:var(--agy-fw-medium,var(--font-weight-medium));white-space:nowrap;flex-shrink:0}
      .agy-spark-cache-val{color:var(--success);font-weight:var(--agy-fw-medium,var(--font-weight-medium));white-space:nowrap;flex-shrink:0}
      .agy-spark-meta{color:var(--muted-foreground);flex:1 1 auto;min-width:0;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-spark-legend{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:3px 8px;font-size:var(--text-xs);line-height:var(--text-xs--line-height);color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .agy-spark-legend-item{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
      .agy-spark-legend-swatch{width:8px;height:2.5px;border-radius:9999px;flex-shrink:0}
      .agy-spark-detail{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:18px;padding-top:4px;border-top:1px solid color-mix(in srgb,var(--border) 75%,transparent);font-size:var(--text-xs);line-height:var(--text-xs--line-height);color:var(--muted-foreground);font-variant-numeric:tabular-nums;min-width:0}
      .agy-spark-detail[data-active="true"]{color:var(--secondary-foreground)}
      .agy-spark-detail-left{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0;overflow:hidden}
      .agy-spark-detail-right{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}
      .agy-spark-detail-item{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;flex-shrink:0}
      .agy-spark-tag{display:inline-flex;align-items:center;padding:0 4px;border-radius:4px;background:color-mix(in srgb,var(--foreground) 7%,transparent);color:var(--secondary-foreground);font-size:var(--text-xs);line-height:var(--text-xs--line-height);white-space:nowrap}
      .agy-spark-tag[data-tone="warn"]{background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning)}
      .agy-stats-models-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;cursor:pointer;text-align:left;transition:background-color 120ms ease,color 120ms ease}
      .agy-stats-models-toggle:hover{background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--foreground)}
      .agy-stats-models-toggle:focus-visible{outline:none;box-shadow:inset 0 0 0 1.5px var(--border)}
      .agy-stats-models-toggle[aria-expanded="true"] .agy-ctx-chevron{transform:rotate(90deg);opacity:1;color:var(--foreground)}
      .agy-stats-models-list{display:flex;flex-direction:column;padding-bottom:2px}
      .agy-stats-model-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:3px 8px 3px 16px;font-variant-numeric:tabular-nums;min-width:0}
      .agy-stats-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex-shrink:0;transition:background-color 120ms ease,color 120ms ease}
      .agy-stats-icon-btn:hover{background:color-mix(in srgb,var(--foreground) 7%,transparent);color:var(--foreground)}
      .agy-stats-icon-btn:focus-visible{outline:none;box-shadow:inset 0 0 0 1.5px var(--border)}
      .agy-export-backdrop{position:fixed;inset:0;z-index:99980;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.38);backdrop-filter:blur(2px)}
      .agy-export-modal{width:360px;max-width:calc(100vw - 32px);padding:16px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--foreground);box-shadow:0 18px 44px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.08);display:flex;flex-direction:column;gap:12px}
      .agy-export-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0}
      .agy-export-head-text{display:flex;flex-direction:column;gap:2px;min-width:0}
      .agy-export-title{font-size:14px;font-weight:var(--agy-fw-semibold,600);color:var(--foreground);line-height:1.35}
      .agy-export-sub{font-size:12px;color:var(--muted-foreground);line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .agy-export-checks{display:flex;flex-direction:column;gap:8px}
      .agy-export-check{display:flex;align-items:flex-start;gap:8px;font-size:12.5px;line-height:1.4;color:var(--foreground);cursor:pointer;user-select:none}
      .agy-export-check input{margin:2px 0 0;width:14px;height:14px;accent-color:var(--primary);flex-shrink:0;cursor:pointer}
      .agy-export-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:2px}
      .agy-export-btn{display:inline-flex;align-items:center;justify-content:center;min-height:30px;padding:0 12px;border-radius:7px;font:inherit;font-size:12.5px;font-weight:var(--agy-fw-medium,500);line-height:1.3;white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,opacity 120ms ease,border-color 120ms ease}
      .agy-export-btn:disabled{opacity:.6;cursor:wait}
      .agy-export-btn:focus-visible{outline:none;box-shadow:0 0 0 1.5px var(--border)}
      .agy-export-btn-primary{border:1px solid transparent;background:var(--primary);color:var(--primary-foreground,#ffffff)}
      .agy-export-btn-primary:hover:not(:disabled){filter:brightness(1.06)}
      .agy-export-btn-secondary{border:1px solid var(--border);background:transparent;color:var(--foreground)}
      .agy-export-btn-secondary:hover:not(:disabled){background:color-mix(in srgb,var(--foreground) 6%,transparent)}
      .agy-export-error{font-size:12px;line-height:1.4;color:var(--destructive,#dc2626);overflow-wrap:anywhere}
      @media(prefers-reduced-motion:reduce){.agy-subagent-expand-proxy svg,.agy-ctx-seg,.agy-ctx-row,.agy-ctx-chevron,.agy-ctx-limit-opt,.agy-step-cache-seg,.agy-stats-models-toggle,.agy-stats-icon-btn,.agy-export-btn{transition:none}}
      .pt-tip-pop{position:fixed;top:0;left:0;z-index:99999;width:max-content;max-width:min(360px,calc(100vw - 20px));max-height:min(240px,calc(100vh - 20px));padding:7px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--foreground) 10%,var(--border));background:var(--card);color:var(--foreground);font-size:12px;line-height:1.45;font-weight:var(--agy-fw-normal,400);white-space:pre-line;overflow:hidden;overflow-wrap:anywhere;word-break:break-word;pointer-events:none;visibility:hidden;opacity:0;transform:translate3d(0,2px,0) scale(.985);transition:opacity 110ms ease,transform 110ms cubic-bezier(.16,1,.3,1);box-shadow:0 8px 22px rgba(0,0,0,.12),0 2px 6px rgba(0,0,0,.06)}
      .dark .pt-tip-pop{background:color-mix(in srgb,var(--card) 92%,var(--background));border-color:color-mix(in srgb,var(--foreground) 14%,var(--border));box-shadow:0 12px 30px rgba(0,0,0,.42),0 2px 8px rgba(0,0,0,.22)}
      .pt-tip-pop[data-open=true]{visibility:visible;opacity:1;transform:translate3d(0,0,0) scale(1)}
      .pt-tip-pop[data-mono=true]{font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11px;line-height:1.45}
      .pt-tip-pop-body{display:-webkit-box;-webkit-line-clamp:10;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
      @media(prefers-reduced-motion:reduce){.pt-tip-pop{transition:none}}
      @keyframes agy-project-drop-highlight{0%{background:color-mix(in srgb,var(--primary,#3b82f6) 28%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--primary,#3b82f6) 85%,transparent),0 0 0 3px color-mix(in srgb,var(--primary,#3b82f6) 22%,transparent)}22%{background:color-mix(in srgb,var(--primary,#3b82f6) 14%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--primary,#3b82f6) 55%,transparent),0 0 0 1px color-mix(in srgb,var(--primary,#3b82f6) 10%,transparent)}45%{background:color-mix(in srgb,var(--primary,#3b82f6) 26%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--primary,#3b82f6) 85%,transparent),0 0 0 3px color-mix(in srgb,var(--primary,#3b82f6) 20%,transparent)}75%{background:color-mix(in srgb,var(--primary,#3b82f6) 14%,transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--primary,#3b82f6) 45%,transparent),0 0 0 0 transparent}100%{background:transparent;box-shadow:inset 0 0 0 1.5px transparent,0 0 0 0 transparent}}
      [data-agy-project-highlight="true"]{border-radius:8px;animation:agy-project-drop-highlight 2.4s cubic-bezier(.22,1,.36,1) both!important}
      @media(prefers-reduced-motion:reduce){[data-agy-project-highlight="true"]{animation:none!important;background:color-mix(in srgb,var(--primary,#3b82f6) 20%,transparent)!important;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--primary,#3b82f6) 75%,transparent)!important}}
      [data-testid="agy-update-prompt-banner"],
      [data-testid="agy-proxy-prompt-banner"],
      [data-testid="agy-autoswitch-banner"],
      [data-testid="agy-auth-screen-recovery"],
      [data-agy-modal-root],
      [data-agy-powertools-root="previous-account"],
      [data-agy-powertools-root="file-menu"],
      [data-agy-powertools-root="file-menu-sub"],
      [data-agy-powertools-root="conv-menu"],
      [data-agy-powertools-root="conv-rename-modal"],
      [data-agy-powertools-root="conv-delete-modal"] {
        -webkit-app-region: no-drag;
        app-region: no-drag;
      }
      html[data-agy-linux-viewport],
      html[data-agy-linux-viewport] body,
      html[data-agy-linux-viewport] #root > :first-child {
        width: var(--agy-viewport-width, 100vw) !important;
        max-width: var(--agy-viewport-width, 100vw) !important;
        height: var(--agy-viewport-height, 100vh) !important;
        max-height: var(--agy-viewport-height, 100vh) !important;
      }
      html[data-agy-linux-viewport],
      html[data-agy-linux-viewport] body {
        overflow: hidden !important;
      }
      html[data-agy-linux-viewport] .toast-viewport {
        right: calc(var(--agy-viewport-excess-w, 0px) + 0.75rem) !important;
        bottom: calc(var(--agy-viewport-excess-h, 0px) + 0.75rem) !important;
      }
      html[data-agy-linux-viewport] [data-testid="agy-autoswitch-banner"],
      html[data-agy-linux-viewport] [data-testid="agy-update-prompt-banner"] {
        right: calc(var(--agy-viewport-excess-w, 0px) + 18px) !important;
        bottom: calc(var(--agy-viewport-excess-h, 0px) + 18px) !important;
        max-width: calc(var(--agy-viewport-width, 100vw) - 36px) !important;
      }
      html[data-agy-linux-viewport] [data-agy-ov-floating] {
        max-block-size: calc(var(--agy-viewport-height, 100vh) - var(--pt-ov-top, 72px) - 16px) !important;
      }
      html[data-agy-linux-viewport] .pt-tip-pop {
        max-width: min(360px, calc(var(--agy-viewport-width, 100vw) - 20px)) !important;
        max-height: min(240px, calc(var(--agy-viewport-height, 100vh) - 20px)) !important;
      }
      html[data-agy-linux-viewport] [data-agy-powertools-root="ext-aux-pane"][data-aux-mode="fallback"] {
        right: var(--agy-viewport-excess-w, 0px) !important;
        bottom: var(--agy-viewport-excess-h, 0px) !important;
      }
      html[data-agy-linux-viewport] .pt-provider-modal {
        max-height: calc(var(--agy-viewport-height, 100vh) - 32px) !important;
      }
      html[data-agy-linux-viewport] .pt-qp-pop {
        max-width: calc(var(--agy-viewport-width, 100vw) - 24px) !important;
        height: clamp(420px, calc(var(--agy-viewport-height, 100vh) * 0.76), 760px) !important;
        max-height: calc(var(--agy-viewport-height, 100vh) - 84px) !important;
      }
    `;
    document.head.append(densityStyle);
    const isHostPlatform = (target, match) => {
      if (typeof globalThis.__agyPlatform === 'string' && globalThis.__agyPlatform) return globalThis.__agyPlatform === target;
      const raw = typeof navigator === 'object' ? (navigator.platform || navigator.userAgent || '') : '';
      return match(raw);
    };
    const isLinuxHost = () => isHostPlatform('linux', raw => /Linux/i.test(raw) && !/Android/i.test(raw));
    const createLinuxViewportGuard = () => {
      if (typeof window === 'undefined' || typeof Object?.getOwnPropertyDescriptor !== 'function') return null;
      if (globalThis.__agyLinuxViewportState) return globalThis.__agyLinuxViewportState;
      const elProto = typeof Element !== 'undefined' ? Element.prototype : null;
      const vvProto = typeof VisualViewport !== 'undefined' ? VisualViewport.prototype : null;
      const state = { excessW: 0, excessH: 0, outerW: 0, outerH: 0, patched: false };
      const specs = [
        [window, 'innerWidth', 'W', () => true, 0],
        [window, 'innerHeight', 'H', () => true, 0],
        ...(elProto ? [
          [elProto, 'clientWidth', 'W', self => self === document?.documentElement || self === document?.body, 0],
          [elProto, 'clientHeight', 'H', self => self === document?.documentElement || self === document?.body, 0]
        ] : []),
        ...(vvProto ? [
          [vvProto, 'width', 'W', self => self === window.visualViewport, 1],
          [vvProto, 'height', 'H', self => self === window.visualViewport, 1]
        ] : [])
      ].map(([target, prop, axis, match, scaled]) => ({
        target, prop, axis, match, scaled,
        desc: Object.getOwnPropertyDescriptor(target, prop)
      }));
      state.rawW = () => (specs[0].desc?.get ? specs[0].desc.get.call(window) : window.innerWidth);
      state.rawH = () => (specs[1].desc?.get ? specs[1].desc.get.call(window) : window.innerHeight);
      // Base UI / Floating UI computes portal bounds from visualViewport and documentElement.client*;
      // clamp those layout-viewport getters only on Linux when Electron X11 overstates inner > outer.
      state.apply = () => {
        if (state.patched) return;
        try {
          for (const { target, prop, axis, match, scaled, desc } of specs) {
            if (!desc?.configurable || typeof desc.get !== 'function') continue;
            Object.defineProperty(target, prop, {
              configurable: true,
              enumerable: desc.enumerable,
              get() {
                const v = desc.get.call(this ?? window);
                const excess = axis === 'W' ? state.excessW : state.excessH;
                const outer = axis === 'W' ? state.outerW : state.outerH;
                if (excess > 0 && outer > 0 && match(this)) {
                  return Math.min(v, scaled ? outer / (this.scale || 1) : outer);
                }
                return v;
              }
            });
          }
          state.patched = true;
        } catch {}
      };
      state.restore = () => {
        if (!state.patched) return;
        try {
          for (const { target, prop, desc } of specs) {
            if (desc?.configurable) Object.defineProperty(target, prop, desc);
          }
        } catch {}
        state.patched = false;
        state.excessW = 0;
        state.excessH = 0;
      };
      globalThis.__agyLinuxViewportState = state;
      return state;
    };
    const clearViewportProps = docEl => {
      docEl.removeAttribute?.('data-agy-linux-viewport');
      docEl.style?.removeProperty?.('--agy-viewport-width');
      docEl.style?.removeProperty?.('--agy-viewport-height');
      docEl.style?.removeProperty?.('--agy-viewport-excess-w');
      docEl.style?.removeProperty?.('--agy-viewport-excess-h');
    };
    const syncViewportBounds = () => {
      if (typeof window === 'undefined' || !document?.documentElement) return;
      const docEl = document.documentElement;
      if (!isLinuxHost() || options.enabled === false) {
        globalThis.__agyLinuxViewportState?.restore?.();
        clearViewportProps(docEl);
        return;
      }
      const vpState = createLinuxViewportGuard();
      const rawInnerH = vpState ? vpState.rawH() : window.innerHeight;
      const rawInnerW = vpState ? vpState.rawW() : window.innerWidth;
      const outerH = window.outerHeight;
      const outerW = window.outerWidth;
      const ratioW = outerW > 0 ? rawInnerW / outerW : 0;
      const ratioH = outerH > 0 ? rawInnerH / outerH : 0;
      const isLikelyZoomOut = ratioW >= 1.08 && ratioH >= 1.08 && Math.abs(ratioW - ratioH) <= 0.03;
      const excessH = !isLikelyZoomOut && rawInnerH > outerH && outerH > 0 ? rawInnerH - outerH : 0;
      const excessW = !isLikelyZoomOut && rawInnerW > outerW && outerW > 0 ? rawInnerW - outerW : 0;
      if (vpState) {
        vpState.excessW = excessW;
        vpState.excessH = excessH;
        vpState.outerW = outerW;
        vpState.outerH = outerH;
      }
      if (excessH > 0 || excessW > 0) {
        vpState?.apply?.();
        docEl.setAttribute?.('data-agy-linux-viewport', '');
        docEl.style?.setProperty?.('--agy-viewport-width', `${outerW}px`);
        docEl.style?.setProperty?.('--agy-viewport-height', `${outerH}px`);
        docEl.style?.setProperty?.('--agy-viewport-excess-w', `${excessW}px`);
        docEl.style?.setProperty?.('--agy-viewport-excess-h', `${excessH}px`);
      } else {
        vpState?.restore?.();
        clearViewportProps(docEl);
      }
    };
    syncViewportBounds();
    const CUSTOM_CSS_STYLE_ID = 'agy-powertools-custom-css';
    let customCssStyle = null;
    let liveCustomCss = typeof globalThis.__agyCustomCss === 'string' ? globalThis.__agyCustomCss : '';
    let liveCustomCssTheme = typeof globalThis.__agyCustomCssTheme === 'string' && globalThis.__agyCustomCssTheme
      ? globalThis.__agyCustomCssTheme
      : (typeof options.customCssTheme === 'string' && options.customCssTheme ? options.customCssTheme : 'default');
    let customCssRevision = globalThis.__agyCustomCssRevision;
    const localCustomCssActive = () => Boolean(options.enabled && options.customCssEnabled === true);
    const localCustomCssTheme = () => (typeof options.customCssTheme === 'string' && options.customCssTheme ? options.customCssTheme : 'default');
    const syncCustomCss = () => {
      const existing = customCssStyle || (typeof document.getElementById === 'function' ? document.getElementById(CUSTOM_CSS_STYLE_ID) : null);
      const active = !disposed && (hostCustomCssActive ?? localCustomCssActive());
      const activeTheme = typeof hostCustomCssTheme === 'string' ? hostCustomCssTheme : localCustomCssTheme();
      const css = typeof liveCustomCss === 'string' ? liveCustomCss : '';
      liveCustomCssTheme = activeTheme;
      globalThis.__agyCustomCssAppliedRev = customCssRevision;
      globalThis.__agyCustomCssAppliedActive = active;
      globalThis.__agyCustomCssAppliedTheme = activeTheme;
      if (!active || !css) {
        existing?.remove?.();
        customCssStyle = null;
        return;
      }
      let style = existing;
      if (!style) {
        style = document.createElement('style');
        style.id = CUSTOM_CSS_STYLE_ID;
        if (style.dataset) style.dataset.agyCustomCss = '';
      }
      customCssStyle = style;
      if (style.textContent !== css) style.textContent = css;
      if (document.head && (style.parentNode !== document.head || style.nextSibling)) {
        document.head.append(style);
      }
    };
    const adoptCustomCssReply = (res, { updateSettingsTheme = false } = {}) => {
      if (!res || disposed) return res;
      const revOk = typeof res.revision !== 'number' || typeof customCssRevision !== 'number' || res.revision >= customCssRevision;
      if (!revOk) return res;
      if (typeof res.revision === 'number') globalThis.__agyCustomCssRevision = customCssRevision = res.revision;
      if (typeof res.active === 'boolean') {
        hostCustomCssActive = res.active;
        hostCustomCssActiveSeq += 1;
      }
      const nextTheme = typeof res.activeTheme === 'string' && res.activeTheme
        ? res.activeTheme
        : (typeof res.themeId === 'string' && res.themeId ? res.themeId : '');
      if (nextTheme && (updateSettingsTheme || nextTheme === localCustomCssTheme() || nextTheme === liveCustomCssTheme)) {
        if (updateSettingsTheme) {
          options = { ...options, customCssTheme: nextTheme };
          hostCustomCssTheme = nextTheme;
          hostCustomCssThemeSeq += 1;
        }
        liveCustomCssTheme = nextTheme;
        globalThis.__agyCustomCssTheme = nextTheme;
      }
      const isActiveThemeReply = res.isActiveTheme !== false && (!res.themeId || updateSettingsTheme || res.themeId === (nextTheme || localCustomCssTheme()));
      if (typeof res.css === 'string' && isActiveThemeReply) {
        liveCustomCss = res.css;
        globalThis.__agyCustomCss = liveCustomCss;
      }
      syncCustomCss();
      emit();
      return res;
    };
    globalThis.__agyApplyCustomCss = (css, enabled, rev, themeId) => {
      if (disposed) return;
      if (typeof rev === 'number' && typeof customCssRevision === 'number' && rev < customCssRevision) return;
      if (typeof enabled === 'boolean') {
        hostCustomCssActive = enabled;
        hostCustomCssActiveSeq += 1;
      }
      if (typeof themeId === 'string' && themeId) {
        hostCustomCssTheme = themeId;
        hostCustomCssThemeSeq += 1;
        liveCustomCssTheme = themeId;
        globalThis.__agyCustomCssTheme = themeId;
        options = { ...options, customCssTheme: themeId };
      }
      if (rev !== undefined) globalThis.__agyCustomCssRevision = customCssRevision = rev;
      liveCustomCss = typeof css === 'string' ? css : '';
      globalThis.__agyCustomCss = liveCustomCss;
      syncCustomCss();
      emit();
    };
    const wantsComposerRing = () => Boolean(options.contextRing || options.speedStats || options.composerQuota);
    const hasOverviewEnhancement = () => Boolean(
      options.pinOverview ||
      options.keepOverviewOpen ||
      options.progress ||
      options.overviewQuota ||
      options.externalSubagents
    );
    const shouldPromoteOverviewTitles = () => Boolean(
      options.enabled && (
        (options.localizeHostUi !== false && options.language !== 'en') ||
        hasOverviewEnhancement()
      )
    );
    let restorePromotedNativeTitles = () => {};
    let prunePromotedNativeTitles = () => {};
    let refreshActiveNativeTip = () => {};
    function installThemeTooltips(doc, signal) {
      if (!doc || typeof doc.addEventListener !== 'function') return;
      let pop = null, body = null, activeTarget = null, activeViaFocus = false, showTimer = 0, lastHideAt = 0, describedTarget = null, moveGuardAttached = false;
      const promotedNativeTitles = new Set();
      const TIP_ID = 'agy-pt-tip-pop';
      const prunePromoted = () => {
        for (const host of promotedNativeTitles) {
          if (!host || host.isConnected === false) promotedNativeTitles.delete(host);
        }
      };
      prunePromotedNativeTitles = prunePromoted;
      const restoreNativeTitle = host => {
        if (!host) return;
        try {
          const orig = host.getAttribute?.('data-agy-native-title');
          if (orig != null) host.setAttribute?.('title', orig);
          host.removeAttribute?.('data-agy-native-title');
          host.removeAttribute?.('data-pt-tip');
          host.removeAttribute?.('data-pt-tip-place');
        } catch {}
        promotedNativeTitles.delete(host);
      };
      const translateNativeTip = (origTip, el) => {
        if (!origTip) return '';
        if (options.enabled === false || options.localizeHostUi === false || options.language === 'en') return origTip;
        const lang = options.language || 'zh-CN';
        try {
          const hit = typeof globalThis.__agyI18n?.tAttr === 'function'
            ? globalThis.__agyI18n.tAttr(el, origTip, lang)
            : globalThis.__agyI18n?.t?.(origTip, lang);
          if (hit && hit !== origTip) return hit;
        } catch {}
        return origTip;
      };
      const promoteOverviewTitle = node => {
        if (!shouldPromoteOverviewTitles()) return null;
        prunePromoted();
        const el = node && typeof node.closest === 'function' ? node : node?.parentElement;
        if (!el || typeof el.closest !== 'function') return null;
        let candidate = null;
        try {
          candidate = el.closest('[data-testid="overview-panel"] [title], [data-testid="overview-panel-host-overlay"] [title]');
        } catch {
          candidate = null;
        }
        if (!candidate || candidate.closest?.('[data-agy-powertools-root],[data-agy-ext-root]')) return null;
        const origAttr = String(candidate.getAttribute?.('data-agy-original-title') || '').trim();
        const raw = origAttr || String(candidate.getAttribute?.('title') || '').trim();
        if (!raw) return null;
        candidate.setAttribute?.('data-agy-native-title', raw);
        candidate.removeAttribute?.('title');
        candidate.removeAttribute?.('data-agy-original-title');
        candidate.setAttribute?.('data-pt-tip', raw);
        if (!candidate.hasAttribute?.('data-pt-tip-place')) {
          candidate.setAttribute?.('data-pt-tip-place', 'left');
        }
        promotedNativeTitles.add(candidate);
        return candidate;
      };
      const removeStalePops = keep => {
        if (typeof doc.querySelectorAll !== 'function') return;
        try {
          for (const stale of [...doc.querySelectorAll(`#${TIP_ID}`)]) {
            if (stale && stale !== keep) stale.remove?.();
          }
        } catch {}
      };
      const ensurePop = () => {
        if (pop && pop.isConnected) {
          removeStalePops(pop);
          return pop;
        }
        removeStalePops(null);
        if (!doc.body || typeof doc.createElement !== 'function') return null;
        pop = doc.createElement('div');
        pop.id = TIP_ID;
        pop.className = 'pt-tip-pop';
        pop.setAttribute('role', 'tooltip');
        pop.setAttribute('aria-hidden', 'true');
        pop.dataset.open = 'false';
        body = doc.createElement('div');
        body.className = 'pt-tip-pop-body';
        pop.append(body);
        doc.body.append(pop);
        return pop;
      };
      const clearTimer = () => { if (showTimer) { clearTimeout(showTimer); showTimer = 0; } };
      const detachAria = () => {
        if (!describedTarget) return;
        try {
          if (describedTarget.getAttribute?.('aria-describedby') === TIP_ID) describedTarget.removeAttribute?.('aria-describedby');
        } catch {}
        describedTarget = null;
      };
      const isPointOutsideTarget = (target, x, y, tol = 2) => {
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (typeof target?.getBoundingClientRect !== 'function') return false;
        const rect = target.getBoundingClientRect();
        if (!rect) return false;
        if (!rect.width && !rect.height) return true;
        return x < rect.left - tol || x > rect.right + tol || y < rect.top - tol || y > rect.bottom + tol;
      };
      const onActivePointerMove = e => {
        if (!activeTarget) { detachMoveGuard(); return; }
        if (activeTarget.isConnected === false) { hide(true); return; }
        const x = e?.clientX;
        const y = e?.clientY;
        if (
          typeof x === 'number' && typeof y === 'number' &&
          Number.isFinite(x) && Number.isFinite(y) &&
          isPointOutsideTarget(activeTarget, x, y, 2) &&
          e?.target !== activeTarget &&
          !activeTarget.contains?.(e?.target) &&
          findHost(e?.target) !== activeTarget
        ) {
          hide(true);
        }
      };
      const attachMoveGuard = () => {
        if (moveGuardAttached || signal?.aborted) return;
        moveGuardAttached = true;
        doc.addEventListener('pointermove', onActivePointerMove, { capture: true, passive: true, signal });
      };
      const detachMoveGuard = () => {
        if (!moveGuardAttached) return;
        moveGuardAttached = false;
        doc.removeEventListener?.('pointermove', onActivePointerMove, { capture: true });
      };
      const hide = (recordWarm = true) => {
        clearTimer();
        detachMoveGuard();
        detachAria();
        const wasOpen = pop?.dataset?.open === 'true';
        if (wasOpen && recordWarm) lastHideAt = Date.now();
        if (pop) {
          pop.dataset.open = 'false';
          pop.setAttribute('aria-hidden', 'true');
        }
        activeTarget = null;
        activeViaFocus = false;
        prunePromoted();
      };
      const restoreAllPromotedNativeTitles = () => {
        if (activeTarget && promotedNativeTitles.has(activeTarget)) hide(false);
        for (const host of [...promotedNativeTitles]) {
          if (!host || host.isConnected === false) {
            promotedNativeTitles.delete(host);
            continue;
          }
          restoreNativeTitle(host);
        }
        promotedNativeTitles.clear();
      };
      restorePromotedNativeTitles = restoreAllPromotedNativeTitles;
      refreshActiveNativeTip = () => {
        if (!activeTarget || activeTarget.isConnected === false) return;
        if (pop?.dataset?.open !== 'true' || !body) return;
        if (!activeTarget.hasAttribute?.('data-agy-native-title')) return;
        const origTip = String(activeTarget.getAttribute('data-agy-native-title') || '').trim();
        const textVal = origTip ? translateNativeTip(origTip, activeTarget) : '';
        if (!textVal) { hide(false); return; }
        if (body.textContent !== textVal) {
          body.textContent = textVal;
          position(activeTarget);
        }
      };
      const position = target => {
        if (!pop || !target || typeof target.getBoundingClientRect !== 'function') return;
        const rect = target.getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) return;
        const vw = Math.max(240, Number(globalThis.innerWidth) || doc.documentElement?.clientWidth || 1280);
        const vh = Math.max(180, Number(globalThis.innerHeight) || doc.documentElement?.clientHeight || 800);
        const pr = typeof pop.getBoundingClientRect === 'function' ? pop.getBoundingClientRect() : null;
        const pw = Math.max(24, pr?.width || pop.offsetWidth || 180);
        const ph = Math.max(20, pr?.height || pop.offsetHeight || 28);
        const gap = 8, pad = 10;
        const pref = target.getAttribute?.('data-pt-tip-place') || 'top';
        let left = rect.left + (rect.width - pw) / 2;
        let top = rect.top - ph - gap;
        if (pref === 'right') {
          left = rect.right + gap;
          top = rect.top + (rect.height - ph) / 2;
          if (left + pw > vw - pad && rect.left - pw - gap >= pad) left = rect.left - pw - gap;
        } else if (pref === 'left') {
          left = rect.left - pw - gap;
          top = rect.top + (rect.height - ph) / 2;
          if (left < pad && rect.right + pw + gap <= vw - pad) left = rect.right + gap;
        } else if (pref === 'bottom') {
          top = rect.bottom + gap;
          if (top + ph > vh - pad && rect.top - ph - gap >= pad) top = rect.top - ph - gap;
        } else {
          if (top < pad && rect.bottom + ph + gap <= vh - pad) top = rect.bottom + gap;
        }
        left = Math.max(pad, Math.min(vw - pw - pad, left));
        top = Math.max(pad, Math.min(vh - ph - pad, top));
        if (pop.style) {
          pop.style.left = `${Math.round(left)}px`;
          pop.style.top = `${Math.round(top)}px`;
        }
      };
      const isPointerStillHovering = target => (
        typeof target?.matches === 'function'
          ? (() => { try { return Boolean(target.matches(':hover')); } catch { return true; } })()
          : true
      );
      const showNow = target => {
        if (!target || target.isConnected === false) { hide(false); return; }
        const rawTip = String(target.getAttribute?.('data-pt-tip') || '').trim();
        const origTip = target.hasAttribute?.('data-agy-native-title')
          ? String(target.getAttribute('data-agy-native-title') || '').trim()
          : '';
        const textVal = origTip ? translateNativeTip(origTip, target) : rawTip;
        if (!textVal) { hide(false); return; }
        const el = ensurePop();
        if (!el || !body) return;
        activeTarget = target;
        attachMoveGuard();
        body.textContent = textVal;
        if (target.getAttribute?.('data-pt-tip-mono') === 'true') el.dataset.mono = 'true';
        else delete el.dataset.mono;
        el.setAttribute('aria-hidden', 'false');
        position(target);
        el.dataset.open = 'true';
        detachAria();
        if (!target.getAttribute?.('aria-describedby')) {
          try { target.setAttribute?.('aria-describedby', TIP_ID); describedTarget = target; } catch {}
        }
      };
      const scheduleShow = (target, immediate = false, viaFocus = false) => {
        if (!target) return;
        const textVal = String(target.getAttribute?.('data-pt-tip') || '').trim();
        if (!textVal) { if (activeTarget === target) hide(false); return; }
        clearTimer();
        activeTarget = target;
        activeViaFocus = Boolean(viaFocus);
        attachMoveGuard();
        const warm = pop?.dataset?.open === 'true' || (Date.now() - lastHideAt) < 360;
        if (immediate || warm) { showNow(target); return; }
        showTimer = setTimeout(() => {
          showTimer = 0;
          if (activeTarget !== target || target.isConnected === false) {
            if (activeTarget === target) hide(false);
            return;
          }
          if (!activeViaFocus && !isPointerStillHovering(target)) {
            hide(false);
            return;
          }
          showNow(target);
        }, 180);
      };
      const findHost = node => {
        const promoted = promoteOverviewTitle(node);
        if (promoted) return promoted;
        const el = node && typeof node.closest === 'function' ? node : node?.parentElement;
        if (!el || typeof el.closest !== 'function') return null;
        const host = el.closest('[data-pt-tip]');
        return host && String(host.getAttribute?.('data-pt-tip') || '').trim() ? host : null;
      };
      doc.addEventListener('pointerover', e => {
        const host = findHost(e?.target);
        if (!host) { if (activeTarget) hide(true); return; }
        if (host === activeTarget && (pop?.dataset?.open === 'true' || showTimer)) return;
        scheduleShow(host, false, false);
      }, { signal, capture: true });
      doc.addEventListener('pointerout', e => {
        if (!activeTarget) return;
        const nextHost = findHost(e?.relatedTarget);
        if (nextHost === activeTarget) return;
        if (nextHost) { scheduleShow(nextHost, true, false); return; }
        hide(true);
      }, { signal, capture: true });
      const isKeyboardFocus = (target, host) => {
        const el = target && typeof target.matches === 'function'
          ? target
          : (host && typeof host.matches === 'function' ? host : null);
        if (!el) return true;
        try { return Boolean(el.matches(':focus-visible')); } catch { return true; }
      };
      doc.addEventListener('focusin', e => {
        if (e?.target && typeof e.target.matches === 'function') {
          try { if (!e.target.matches(':focus-visible')) return; } catch {}
        }
        const host = findHost(e?.target);
        if (!host) return;
        if (!isKeyboardFocus(e?.target, host)) return;
        scheduleShow(host, true, true);
      }, { signal, capture: true });
      doc.addEventListener('focusout', e => {
        if (!activeTarget) return;
        const nextHost = findHost(e?.relatedTarget);
        if (nextHost && nextHost !== activeTarget && isKeyboardFocus(e?.relatedTarget, nextHost)) { scheduleShow(nextHost, true, true); return; }
        hide(false);
      }, { signal, capture: true });
      doc.addEventListener('pointerdown', () => hide(false), { signal, capture: true });
      doc.addEventListener('pointercancel', () => { if (activeTarget) hide(false); }, { signal, capture: true });
      doc.documentElement?.addEventListener?.('pointerleave', () => { if (activeTarget) hide(false); }, { signal });
      doc.documentElement?.addEventListener?.('mouseleave', () => { if (activeTarget) hide(false); }, { signal });
      doc.addEventListener('visibilitychange', () => { if (doc.hidden && activeTarget) hide(false); }, { signal });
      doc.addEventListener('scroll', () => { if (activeTarget) hide(false); }, { signal, capture: true, passive: true });
      doc.addEventListener('keydown', e => { if (e?.key === 'Escape' && activeTarget) hide(false); }, { signal, capture: true });
      if (typeof globalThis.addEventListener === 'function') {
        globalThis.addEventListener('blur', () => hide(false), { signal });
        globalThis.addEventListener('resize', () => { if (activeTarget && pop?.dataset?.open === 'true') position(activeTarget); }, { signal });
      }
      signal?.addEventListener?.('abort', () => {
        refreshActiveNativeTip = () => {};
        restoreAllPromotedNativeTitles();
        hide(false);
        pop?.remove?.();
        pop = null;
        body = null;
      }, { once: true });
    }
    installThemeTooltips(document, signalController.signal);
    const requestTimeoutMs = method => {
      if (method === 'accounts.switch' || method === 'accounts.completeAdd' || method === 'accounts.prepareAdd') return 90000;
      if (method === 'proxy.relaunch') return 25000;
      if (method === 'beta.translateBatch') return 60000;
      if (method === 'beta.enhancePrompt') return 48000;
      if (method === 'beta.translateThinking' || method === 'sync.run' || method === 'dashboard') return 30000;
      if (method === 'turn.toolDetails') return 26000;
      if (method === 'beta.aiTest') return 25000;
      if (method === 'beta.aiListModels' || method === 'session.exportMarkdown') return 20000;
      if (['pricing.refresh', 'update.check', 'update.autoCheck', 'update.install'].includes(method)) return 18000;
      if (method === 'external.workers.send' || method === 'external.workers.list' || method === 'office.ensureLoaded' || method === 'calendar.ensureLoaded' || method === 'panels.ensureLoaded') return 15000;
      if (method === 'beta.predictIntent') return 12000;
      return 10000;
    };
    const windowStartedAtMs = Number.isFinite(globalThis.performance?.timeOrigin) ? Math.floor(globalThis.performance.timeOrigin) : Date.now();
    const MAX_RECEIVE_CHUNKS = 512;
    const AUTO_UPDATE_ACK_GRACE_MS = 30000;
    const receiveChunks = new Map();
    const request = (method, payload, timeoutMs, recoverOnTimeout) => new Promise((resolve, reject) => {
      const host = method === 'file.savePastedText' ? globalThis.__agyPowertoolsPasteHost : globalThis.__agyPowertoolsHost;
      if (typeof host !== 'function') throw new Error(t('连接中断'));
      const id = ++sequence;
      const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : requestTimeoutMs(method);
      const expire = () => {
        pending.delete(id);
        receiveChunks.delete(id);
        reject(new Error(t('连接中断')));
      };
      const reconcile = async () => {
        const reply = await recoverOnTimeout().catch(() => null);
        if (reply && pending.get(id) === entry) globalThis.__agyPowertoolsReceive(id, reply);
      };
      const entry = { resolve, reject, timer: setTimeout(() => {
        if (!recoverOnTimeout) { expire(); return; }
        entry.timer = setTimeout(async () => {
          await reconcile();
          if (pending.get(id) === entry) expire();
        }, AUTO_UPDATE_ACK_GRACE_MS);
        void reconcile();
      }, effectiveTimeout) };
      pending.set(id, entry);
      try {
        host(JSON.stringify({ ...payload, windowStartedAtMs, id, method }));
      } catch (error) {
        clearTimeout(entry.timer);
        pending.delete(id);
        receiveChunks.delete(id);
        reject(error);
      }
    });
    globalThis.__agyPowertoolsReceive = (id, reply) => {
      receiveChunks.delete(id);
      const entry = pending.get(id); if (!entry) return;
      clearTimeout(entry.timer); pending.delete(id);
      if (reply?.error && reply.ok !== false && typeof reply.status !== 'string') {
        const err = new Error(reply.error);
        if (reply.errorCode) err.code = reply.errorCode;
        entry.reject(err);
      } else {
        entry.resolve(reply);
      }
    };
    globalThis.__agyPowertoolsReceiveChunk = (id, index, total, chunk) => {
      if (index < 0 || !pending.has(id)) {
        receiveChunks.delete(id);
        return 'abort';
      }
      if (!Number.isInteger(index) || !Number.isInteger(total) || total <= 0 || total > MAX_RECEIVE_CHUNKS || index >= total || typeof chunk !== 'string') {
        receiveChunks.delete(id);
        globalThis.__agyPowertoolsReceive?.(id, { error: t('连接中断') });
        return 'abort';
      }
      let slot = receiveChunks.get(id);
      if (!slot || slot.total !== total) {
        slot = { total, received: 0, parts: new Array(total) };
        receiveChunks.set(id, slot);
      }
      if (slot.parts[index] === undefined) slot.received += 1;
      slot.parts[index] = chunk;
      if (slot.received < slot.total) return 'ok';
      receiveChunks.delete(id);
      const joined = slot.parts.join('');
      slot.parts.length = 0;
      let parsed;
      try {
        parsed = JSON.parse(joined);
      } catch {
        globalThis.__agyPowertoolsReceive?.(id, { error: t('连接中断') });
        return 'abort';
      }
      globalThis.__agyPowertoolsReceive?.(id, parsed);
      return 'ok';
    };
    const SESSION_CONTEXT_LIMITS_KEY = 'agy-powertools:session-context-limits';
    const SESSION_CONTEXT_LIMIT_VALUES = [0, 256000, 400000, 500000, 1000000];
    const SESSION_CONTEXT_LIMIT_MAX_ENTRIES = 200;
    const formatContextLimitShort = limit => limit === 256000 ? '256K' : limit === 400000 ? '400K' : limit === 500000 ? '500K' : limit === 1000000 ? '1M' : '';
    const sessionContextLimits = new Map();
    const pruneSessionContextLimits = () => {
      if (sessionContextLimits.size <= SESSION_CONTEXT_LIMIT_MAX_ENTRIES) return;
      const ordered = [...sessionContextLimits.entries()].sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      sessionContextLimits.clear();
      for (const [id, rec] of ordered.slice(0, SESSION_CONTEXT_LIMIT_MAX_ENTRIES)) sessionContextLimits.set(id, rec);
    };
    const loadSessionContextLimits = () => {
      sessionContextLimits.clear();
      try {
        const raw = globalThis.localStorage?.getItem?.(SESSION_CONTEXT_LIMITS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        const nowMs = Date.now();
        for (const [rawId, entry] of Object.entries(parsed)) {
          const id = typeof rawId === 'string' ? rawId.trim() : '';
          const limit = Number(entry && typeof entry === 'object' ? entry.limit : entry);
          const updatedAt = Number(entry && typeof entry === 'object' ? entry.updatedAt : nowMs);
          if (!id || id.length > 128 || !SESSION_CONTEXT_LIMIT_VALUES.includes(limit) || limit <= 0) continue;
          sessionContextLimits.set(id, { limit, updatedAt: Number.isFinite(updatedAt) ? updatedAt : nowMs });
        }
        pruneSessionContextLimits();
      } catch {}
    };
    const saveSessionContextLimits = () => {
      try {
        if (!globalThis.localStorage?.setItem) return;
        if (!sessionContextLimits.size) {
          globalThis.localStorage.removeItem?.(SESSION_CONTEXT_LIMITS_KEY);
          return;
        }
        const out = {};
        for (const [id, rec] of sessionContextLimits.entries()) out[id] = { limit: rec.limit, updatedAt: rec.updatedAt };
        globalThis.localStorage.setItem(SESSION_CONTEXT_LIMITS_KEY, JSON.stringify(out));
      } catch {}
    };
    const hydrateSessionContextLimitsToAdapter = () => {
      const entries = [];
      for (const [id, rec] of sessionContextLimits.entries()) entries.push([id, rec.limit]);
      adapter.hydrateSessionContextLimits?.(entries);
    };
    const getSessionContextLimit = cid => {
      const cleanId = typeof cid === 'string' ? cid.trim() : '';
      return cleanId ? (sessionContextLimits.get(cleanId)?.limit || 0) : 0;
    };
    const setSessionContextLimit = (cid, limit) => {
      const cleanId = typeof cid === 'string' ? cid.trim() : '';
      const normalized = limit == null ? 0 : Number(limit);
      if (!cleanId || !SESSION_CONTEXT_LIMIT_VALUES.includes(normalized)) return;
      if (normalized > 0) {
        sessionContextLimits.delete(cleanId);
        sessionContextLimits.set(cleanId, { limit: normalized, updatedAt: Date.now() });
        pruneSessionContextLimits();
      } else {
        sessionContextLimits.delete(cleanId);
      }
      saveSessionContextLimits();
      if (options.enabled && options.sessionContextLimit) {
        adapter.setSessionContextLimit?.(cleanId, normalized);
      }
      emit();
    };
    const resolveDisplayContextWindow = (cw = {}, sessionLimit = 0) => {
      const usedTokens = Number(cw?.usedTokens) || 0;
      const effectiveTarget = sessionLimit > 0 ? sessionLimit : 0;
      if (!effectiveTarget) {
        const isOverCapacity = cw?.usedPercent == null && Number(cw?.reportedMaxTokens) > 0 && usedTokens > Number(cw.reportedMaxTokens);
        return {
          usedTokens,
          maxTokens: cw?.maxTokens ?? null,
          usedPercent: cw?.usedPercent ?? null,
          isOverCapacity,
          overTarget: false
        };
      }
      const overTarget = usedTokens > effectiveTarget;
      const usedPercent = usedTokens > 0
        ? Math.min(100, Number((usedTokens / effectiveTarget * 100).toFixed(1)))
        : 0;
      return {
        usedTokens,
        maxTokens: effectiveTarget,
        usedPercent,
        isOverCapacity: overTarget,
        overTarget
      };
    };
    loadSessionContextLimits();
    let settingsError = '';
    // A zero limit on the first paint may be provisional until settings.get resolves.
    const applyOptions=({initialRender=false}={})=>{syncCustomCss();syncLocalHtmlPreview();autoSwitchBannerRefresh?.();motion?.sync(options.enabled, options.animationFps);if(!shouldPromoteOverviewTitles()){restorePromotedNativeTitles();}else{prunePromotedNativeTitles();refreshActiveNativeTip();}if(!options.enabled){closeExportMarkdownModal();}if(!options.enabled||!options.messageEdit){if(adapter.pendingEdit)adapter.cancelEdit?.();adapter.clearSuspendedEdits?.();}if(!options.enabled||!options.fileContextMenu)closeFileContextMenu();if(!options.enabled||!options.confirmArchive)closeArchiveConfirmDialog();if(!options.enabled||!options.sidebarRunningGroup){closeConversationContextMenu();closeConversationRenameDialog();closeConversationDeleteDialog();}if(!options.enabled||options.officePreview!==true||isOfficeSshWindow()){disposeOfficePreviewRuntime();}else if(globalThis.__agyOfficePreview){syncNativeOfficePreview();}adapter.setEnabled?.(options.enabled);adapter.setStageUpdates?.(options.stageUpdates);adapter.setEfficientIO?.(options.efficientIO);adapter.setContextLimit?.(options.contextLimit);if(options.enabled&&options.sessionContextLimit){hydrateSessionContextLimitsToAdapter();}else{adapter.hydrateSessionContextLimits?.([]);}if(!initialRender||options.sidebarProjectLimit)adapter.setSidebarProjectLimit?.(options.sidebarProjectLimit);autoAllowController?.sync?.();conversationCollapseController?.sync?.();};
    const changeSettings = async (patch, { throwOnError = false } = {}) => {
      try {
        if (patch && Object.hasOwn(patch, 'customFont')) {
          if (fontSaveError || customFontError) installedFontFamilies = null;
          try { await checkCustomFont(patch.customFont); }
          catch (error) { fontSaveError = error; emit(); return; }
          fontSaveError = null; customFontError = null;
          customFontKey = '';
        }
        const wasMulti = Boolean(options.multiAccount);
        const cssThemeSeqBefore = hostCustomCssThemeSeq;
        const proxyPatch = patch && typeof patch === 'object' && ('proxyEnabled' in patch || 'proxyUrl' in patch || 'proxyBypass' in patch || 'proxyForceHttp1' in patch);
        const pricingPatch = patch && typeof patch === 'object' && ('pricingMode' in patch);
        const cliUsagePatch = patch && typeof patch === 'object' && ('includeCliUsage' in patch || 'includeT3Acp' in patch || 'includeOrcaAcp' in patch || 'includeExternalAcp' in patch || 'extraAcpDirs' in patch || 'disabledAcpSourceIds' in patch);
        const gitBarPatch = patch && typeof patch === 'object' && ('composerGitBar' in patch);
        const sharedQuotaPatch = patch && typeof patch === 'object' && ('syncSharedQuotaPool' in patch);
        const syncPatch = patch && typeof patch === 'object' && ('syncEnabled' in patch || 'syncDir' in patch || 'syncDeviceName' in patch || 'syncSshHosts' in patch || 'syncPrivacyMode' in patch || 'syncSharedQuotaPool' in patch);
        const next = await request('settings.set', { settings: patch });
        if (next?.ok === false) throw new Error(next.error || 'settings.set failed');
        if (patch && typeof patch === 'object' && Object.hasOwn(patch, 'accountPrivacyMode') && !(next && typeof next === 'object' && Object.hasOwn(next, 'accountPrivacyMode'))) {
          try { globalThis.localStorage?.setItem?.('agy-powertools-account-privacy', patch.accountPrivacyMode ? '1' : '0'); } catch {}
        }
        await acceptSettings(next, { cssThemeSeqBefore });
        applyOptions(); settingsError='';
        if (patch && Object.hasOwn(patch, 'customFont')) await syncCustomFont();
        mount();
        if (wasMulti !== Boolean(options.multiAccount)) {
          quotaSnapshot = null;
          if (options.multiAccount) void loadAccounts().catch(() => {});
          if (options.enabled) void refreshAccount(true, { forceSource: 'account-change' }).catch(() => {});
        } else if (patch && (patch.composerQuota || patch.composerQuotaHalo || patch.overviewQuota) && !currentQuota() && options.enabled) {
          void refreshAccount(false).catch(() => {});
        }
        if (syncPatch || cliUsagePatch) {
          void loadDashboard(true, { refreshQuota: false }).catch(() => {});
        }
        if (pricingPatch || cliUsagePatch || sharedQuotaPatch) {
          if (pricingPatch && !cliUsagePatch) void loadDashboard(false, { refreshQuota: needsBackgroundQuotaSync() }).catch(() => {});
          void observeQuota(currentQuota()).catch(() => {});
          if (pricingPatch) void refresh();
        }
        if (gitBarPatch) {
          if (options.enabled && options.composerGitBar && currentId()) {
            void fetchGitContext(currentId(), { force: true }).catch(() => {});
          } else {
            gitContextByConv.clear();
            gitContextInflight.clear();
          }
        }
        if (proxyPatch) {
          dismissedProxyBannerKey = '';
          void loadProxyStatus().catch(() => {});
        } else if (patch && ('enabled' in patch || 'language' in patch)) {
          syncProxyBanner();
          syncUpdateBanner();
        }
      }
      catch(error){
        settingsError=error.message;
        if (throwOnError) { emit(); throw error; }
      }
      emit();
    };
    let switchingInProgress = false, switchingSafetyTimer = null;
    function setSwitching(active, { awaitingReply = false } = {}) {
      if (switchingSafetyTimer) { clearTimeout(switchingSafetyTimer); switchingSafetyTimer = null; }
      switchingInProgress = Boolean(active);
      if (switchingInProgress && !disposed && !awaitingReply) {
        switchingSafetyTimer = setTimeout(() => {
          switchingSafetyTimer = null;
          if (disposed || !switchingInProgress) return;
          switchingInProgress = false;
          emit();
          syncProxyBanner();
          syncUpdateBanner();
        }, 20000);
      }
    }
    let autoSwitchTimer = null, autoSwitchTarget = null, deferredAutoSwitchGroup = '', deferredAutoSwitchSnoozeKey = '', autoSwitchBannerCleanup = null, autoSwitchBannerRefresh = null, snoozedAutoSwitchKey = '';
    let deferredAutoSwitchRetryAt = 0;
    const AUTO_SWITCH_WAITING = { id: '' };
    const AUTO_SWITCH_BANNER_CSS = 'position:fixed;right:18px;bottom:18px;z-index:9200;width:336px;max-width:calc(100vw - 36px);padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--foreground);box-shadow:0 10px 28px rgba(0,0,0,.22);display:flex;flex-direction:column;gap:9px;font-size:12px;-webkit-app-region:no-drag;app-region:no-drag';
    function cancelAutoSwitch({ snoozeKey = '' } = {}) {
      if (autoSwitchTimer) { clearInterval(autoSwitchTimer); clearTimeout(autoSwitchTimer); autoSwitchTimer = null; }
      autoSwitchTarget = null;
      deferredAutoSwitchGroup = '';
      deferredAutoSwitchSnoozeKey = '';
      deferredAutoSwitchRetryAt = 0;
      if (snoozeKey) snoozedAutoSwitchKey = snoozeKey;
      autoSwitchBannerCleanup?.();
      autoSwitchBannerCleanup = null;
    }
    function deferSshAutoSwitch(depletedGroupKey, snoozeKey) {
      deferredAutoSwitchGroup = depletedGroupKey || 'pending';
      deferredAutoSwitchSnoozeKey = snoozeKey || '';
      deferredAutoSwitchRetryAt = Date.now() + 15_000;
    }
    function executeAutoSwitch(target, { owner, depletedGroupKey = '', snoozeKey = '' } = {}) {
      if (!target || disposed || switchingInProgress || accountsState?.switchPending) return;
      if (!isCurrentQuotaOwner(owner) || !options.enabled || !options.multiAccount || !options.autoSwitchAccount || !stillDepleted(depletedGroupKey)) {
        cancelAutoSwitch();
        return;
      }
      if (isTurnRunning()) {
        const nextGroup = depletedGroupKey || deferredAutoSwitchGroup || 'pending';
        const nextSnooze = snoozeKey || deferredAutoSwitchSnoozeKey || '';
        cancelAutoSwitch();
        deferredAutoSwitchGroup = nextGroup;
        deferredAutoSwitchSnoozeKey = nextSnooze;
        showAutoSwitchWaiting();
        return;
      }
      if (autoSwitchTimer) { clearInterval(autoSwitchTimer); clearTimeout(autoSwitchTimer); autoSwitchTimer = null; }
      autoSwitchTarget = null;
      autoSwitchBannerCleanup?.();
      autoSwitchBannerCleanup = null;
      savePendingComposerDrafts();
      setSwitching(true, { awaitingReply: true });
      void request('accounts.switch', { accountId: target.id, auto: true, relaunch: true }).then(async res => {
        if (disposed) { setSwitching(false); return; }
        if (res?.ok === false) throw new Error(res.error || uiText('切换账号失败', 'Account switch failed'));
        if (res?.autoSwitchDeferred) {
          setSwitching(false);
          deferSshAutoSwitch(depletedGroupKey, snoozeKey);
          return;
        }
        applyAccountsSnapshot(res);
        mount(); emit();
        if (res?.sshReconnectRequired) {
          const reconn = await adapter.reconnectSshWindow?.(res.sshHost || '', { allowHostConnect: !res.sshUsesCustomConfig }).catch(() => ({ reconnected: false, manualReconnectRequired: true }));
          const manualReconnect = !reconn?.reconnected;
          if (manualReconnect) {
            setSwitching(false);
            notify?.({
              title: uiText('远端账号凭证已切换，请重连 SSH 窗口', 'Remote account switched; reconnect required'),
              message: uiText('请重新连接或重开当前 SSH 窗口使新账号生效。', 'Please reconnect or reopen this SSH window for the new account to take effect.'),
              tag: 'agy-autoswitch-manual'
            });
          } else {
            setSwitching(true);
          }
          return;
        }
        if (res?.relaunching && !res.manualRestartRequired) {
          setSwitching(true);
          notifySwitchRestarting(res);
          return;
        }
        if (!res?.relaunching || res?.manualRestartRequired) {
          setSwitching(false);
          if (res?.manualRestartRequired) {
            const fallbackMsg = uiText('自动重启未启动或被安全软件拦截，请手动完全退出 Antigravity 后重新打开。', 'Antigravity could not restart automatically. Your security software may have blocked it. Quit Antigravity completely, then reopen it.');
            notify?.({
              title: uiText('账号凭证已切换，请手动重启', 'Account switched; restart required'),
              message: (res.relaunchReason === 'relaunch-blocked' || !res.relaunchError) ? fallbackMsg : res.relaunchError,
              tag: 'agy-autoswitch-manual'
            });
          }
        }
      }).catch(err => {
        setSwitching(false);
        notify?.({ title: uiText('自动切换账号失败', 'Auto-switch failed'), message: err?.message || '', tag: 'agy-autoswitch-error' });
      });
    }
    const maskAccountEmail = raw => {
      const clean = String(raw || '').trim();
      if (!clean) return '';
      const at = clean.indexOf('@');
      if (at <= 0) return clean.length <= 2 ? '***' : `${clean.slice(0, 2)}***`;
      const local = clean.slice(0, at), domain = clean.slice(at + 1);
      const maskedLocal = local.length >= 3 ? `${local.slice(0, 2)}***` : local.length === 2 ? `${local[0]}***` : '***';
      return domain ? `${maskedLocal}@${domain}` : maskedLocal;
    };
    const maskAccountLabelText = raw => {
      const clean = String(raw || '').trim();
      if (!clean) return '';
      if (clean.includes('@')) return maskAccountEmail(clean);
      return '***';
    };
    const formatToastAccountEmail = raw => options.accountPrivacyMode ? maskAccountEmail(raw) : String(raw || '');
    const formatToastAccountLabel = (acct, fallbackEmail = '') => {
      const rawEmail = String(acct?.email || fallbackEmail || '').trim();
      const rawName = String(acct?.name || '').trim();
      if (options.accountPrivacyMode) {
        const maskedEmail = maskAccountEmail(rawEmail);
        return maskedEmail || maskAccountLabelText(acct?.alias || rawName);
      }
      return rawName ? `${rawName} (${acct?.email ?? ''})` : rawEmail;
    };
    // A switch restarts Antigravity, so it waits for running conversations. Say so instead of hiding the banner.
    function showAutoSwitchWaiting() {
      if (autoSwitchTarget === AUTO_SWITCH_WAITING || typeof document?.createElement !== 'function' || !document.body) return;
      hideProxyBanner();
      autoSwitchBannerCleanup?.();
      autoSwitchTarget = AUTO_SWITCH_WAITING;
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'autoswitch-banner';
      host.dataset.testid = 'agy-autoswitch-waiting';
      host.setAttribute('role', 'status');
      host.style.cssText = AUTO_SWITCH_BANNER_CSS;
      const label = document.createElement('div');
      label.style.cssText = 'line-height:1.45;font-weight:var(--agy-fw-medium,500)';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.dataset.testid = 'agy-autoswitch-cancel';
      cancelBtn.style.cssText = 'align-self:flex-end;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);cursor:pointer;font:inherit';
      cancelBtn.addEventListener('click', () => cancelAutoSwitch({ snoozeKey: deferredAutoSwitchSnoozeKey }));
      const syncText = () => {
        label.textContent = uiText('额度已耗尽，等正在运行的对话结束后自动切换账号', 'Active or background tasks are still running; auto-switch will resume once all tasks finish');
        cancelBtn.textContent = t('取消');
      };
      syncText();
      host.append(label, cancelBtn);
      document.body.append(host);
      autoSwitchBannerRefresh = syncText;
      autoSwitchBannerCleanup = () => { autoSwitchBannerRefresh = null; host.remove(); };
    }
    function syncAutoSwitchWaiting() {
      const waiting = autoSwitchTarget === AUTO_SWITCH_WAITING;
      if (deferredAutoSwitchGroup && options.enabled && options.multiAccount && options.autoSwitchAccount && !switchingInProgress && isTurnRunning()) {
        // While the open conversation itself still runs, there is nothing to explain yet.
        if (!waiting && !autoSwitchTarget && !isExecActive(adapter.executionState?.(currentId()))) showAutoSwitchWaiting();
      } else if (waiting) {
        autoSwitchTarget = null;
        autoSwitchBannerCleanup?.();
        autoSwitchBannerCleanup = null;
      }
    }
    function showAutoSwitchBanner(candidates, seconds = 6, snoozeKey = '', depletedGroupKey = '', ownerArg = null) {
      autoSwitchBannerCleanup?.();
      const list = Array.isArray(candidates) ? candidates.filter(Boolean) : [];
      if (!list.length || typeof document?.createElement !== 'function' || !document.body) return;
      const owner = ownerArg || currentQuota();
      let selected = list[0];
      autoSwitchTarget = selected;
      let remaining = Math.max(1, Math.round(seconds));
      let paused = false;

      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'autoswitch-banner';
      host.dataset.testid = 'agy-autoswitch-banner';
      host.style.cssText = AUTO_SWITCH_BANNER_CSS;

      const textWrap = document.createElement('div');
      textWrap.style.cssText = 'line-height:1.45;font-weight:var(--agy-fw-medium,500)';
      const labelOf = acct => {
        if (options.accountPrivacyMode) {
          const maskedEmail = maskAccountEmail(acct?.email);
          if (acct?.alias) return maskedEmail ? `*** (${maskedEmail})` : '***';
          return maskedEmail || maskAccountLabelText(acct?.name);
        }
        return acct.alias ? `${acct.alias} (${acct.email})` : (acct.name || acct.email);
      };
      const shortOf = acct => {
        if (options.accountPrivacyMode) {
          return maskAccountEmail(acct?.email) || maskAccountLabelText(acct?.alias || acct?.name);
        }
        return acct.alias || acct.name || acct.email;
      };
      const syncText = () => {
        const name = shortOf(selected);
        textWrap.textContent = paused
          ? uiText(`当前账号额度已耗尽，已暂停切换至 ${name}`, `Quota depleted. Switch to ${name} paused`)
          : uiText(`当前账号额度已耗尽，${remaining} 秒后自动切换至 ${name}…`, `Quota depleted. Switching to ${name} in ${remaining}s…`);
      };
      syncText();
      host.append(textWrap);

      let pickerCleanup = null;
      let refreshPickerLabels = null;
      if (list.length > 1) {
        const pickerWrap = document.createElement('div');
        pickerWrap.style.cssText = 'position:relative;width:100%';
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.dataset.testid = 'agy-autoswitch-target-select';
        trigger.setAttribute('aria-label', uiText('选择切换目标账号', 'Choose target account'));
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.style.cssText = 'width:100%;height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);font:inherit;font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;text-align:left';
        const triggerLabel = document.createElement('span');
        triggerLabel.style.cssText = 'min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        triggerLabel.textContent = labelOf(selected);
        const chevron = document.createElement('span');
        chevron.setAttribute('aria-hidden', 'true');
        chevron.style.cssText = 'opacity:.65;font-size:10px;flex-shrink:0';
        chevron.textContent = '▾';
        trigger.append(triggerLabel, chevron);

        const menu = document.createElement('div');
        menu.dataset.testid = 'agy-autoswitch-target-menu';
        menu.style.cssText = 'display:none;position:absolute;left:0;right:0;bottom:calc(100% + 4px);z-index:9300;max-height:190px;overflow-y:auto;padding:4px;border-radius:10px;border:1px solid var(--border);background:var(--card);box-shadow:0 10px 26px rgba(0,0,0,.26);flex-direction:column;gap:2px';
        let menuOpen = false;
        const optionNodes = [];
        const syncOptions = () => {
          triggerLabel.textContent = labelOf(selected);
          for (const { acct, btn } of optionNodes) {
            btn.textContent = labelOf(acct);
            const active = acct.id === selected.id;
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            btn.style.background = active ? 'color-mix(in srgb,var(--primary) 16%,transparent)' : 'transparent';
            btn.style.fontWeight = active ? 'var(--agy-fw-semibold,600)' : 'var(--agy-fw-normal,400)';
          }
        };
        refreshPickerLabels = syncOptions;
        const setMenuOpen = nextOpen => {
          menuOpen = Boolean(nextOpen);
          menu.style.display = menuOpen ? 'flex' : 'none';
          if (menuOpen) menu.setAttribute('role', 'listbox');
          else menu.removeAttribute('role');
          trigger.setAttribute('aria-expanded', menuOpen ? 'true' : 'false');
        };
        const selectAccount = next => {
          if (!next) return;
          selected = next;
          autoSwitchTarget = next;
          syncOptions();
          syncText();
          setMenuOpen(false);
        };
        for (const acct of list) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('role', 'option');
          btn.dataset.testid = `agy-autoswitch-target-option-${acct.id}`;
          btn.dataset.value = acct.id;
          btn.textContent = labelOf(acct);
          btn.style.cssText = 'width:100%;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:var(--foreground);font:inherit;font-size:12px;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
          btn.addEventListener('click', e => { e?.stopPropagation?.(); selectAccount(acct); });
          optionNodes.push({ acct, btn });
          menu.append(btn);
        }
        syncOptions();
        trigger.addEventListener('click', e => { e?.stopPropagation?.(); setMenuOpen(!menuOpen); });
        const onDocDown = e => {
          if (menuOpen && e?.target && !pickerWrap.contains(e.target)) setMenuOpen(false);
        };
        const onDocKey = e => {
          if (menuOpen && e?.key === 'Escape') { setMenuOpen(false); trigger.focus?.(); }
        };
        document.addEventListener?.('pointerdown', onDocDown, true);
        document.addEventListener?.('keydown', onDocKey, true);
        pickerCleanup = () => {
          document.removeEventListener?.('pointerdown', onDocDown, true);
          document.removeEventListener?.('keydown', onDocKey, true);
        };
        pickerWrap.append(menu, trigger);
        host.append(pickerWrap);
      }

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:6px';
      const mkBtn = (label, testId, primary = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.testid = testId;
        b.textContent = label;
        b.style.cssText = primary
          ? 'padding:4px 10px;border-radius:6px;border:0;background:var(--primary);color:var(--primary-foreground,#fff);cursor:pointer;font:inherit;font-weight:var(--agy-fw-medium,500)'
          : 'padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);cursor:pointer;font:inherit';
        return b;
      };
      const cancelBtn = mkBtn(t('取消'), 'agy-autoswitch-cancel', false);
      const pauseBtn = mkBtn(uiText('暂停', 'Pause'), 'agy-autoswitch-pause', false);
      const nowBtn = mkBtn(uiText('立即切换', 'Switch now'), 'agy-autoswitch-now', true);
      cancelBtn.addEventListener('click', () => cancelAutoSwitch({ snoozeKey }));
      pauseBtn.addEventListener('click', () => {
        paused = !paused;
        pauseBtn.textContent = paused ? uiText('继续', 'Resume') : uiText('暂停', 'Pause');
        syncText();
      });
      nowBtn.addEventListener('click', () => executeAutoSwitch(selected, { owner, depletedGroupKey, snoozeKey }));
      actions.append(cancelBtn, pauseBtn, nowBtn);
      host.append(actions);
      document.body.append(host);

      autoSwitchTimer = setInterval(() => {
        if (paused) return;
        remaining -= 1;
        if (remaining <= 0) {
          executeAutoSwitch(selected, { owner, depletedGroupKey, snoozeKey });
          return;
        }
        syncText();
      }, 1000);
      autoSwitchBannerRefresh = () => { syncText(); refreshPickerLabels?.(); };
      autoSwitchBannerCleanup = () => { autoSwitchBannerRefresh = null; pickerCleanup?.(); host.remove(); };
    }
    function scheduleAutoSwitch(candidates, snoozeKey = '', depletedGroupKey = '', owner = null) {
      const list = Array.isArray(candidates) ? candidates.filter(Boolean) : (candidates ? [candidates] : []);
      const first = list[0];
      if (!first || autoSwitchTarget?.id === first.id || disposed || switchingInProgress) return;
      if (snoozeKey && snoozedAutoSwitchKey === snoozeKey) return;
      hideProxyBanner();
      cancelAutoSwitch();
      showAutoSwitchBanner(list, 6, snoozeKey, depletedGroupKey, owner);
    }
    const isRemoteSshWindow = () => Boolean(
      globalThis.sshRemote?.kind === 'ssh'
      || accountsState?.isRemoteSsh
      || dashboard?.isRemoteSsh
      || /\(SSH:\s*[^)]+\)/i.test(String(document?.title || ''))
    );
    let codexQuota = null;
    const codexQuotaEnabled = () => options.enabled && options.overviewQuota && options.overviewCodexQuota && !isRemoteSshWindow();
    const setCodexQuota = next => {
      if (disposed || !codexQuotaEnabled()) return;
      codexQuota = next;
      emit();
    };
    globalThis.__agyPowertoolsSetCodexQuota = setCodexQuota;
    const refreshCodexQuota = (force = false) => {
      if (!codexQuotaEnabled()) return;
      void request('codexQuota.read', { force }, 20000).then(reply => setCodexQuota(reply?.codexQuota ?? null)).catch(() => {});
    };
    const AUTO_SWITCH_QUOTA_GROUPS = ['any', 'active', 'gemini', 'claude'];
    const normalizedAutoSwitchQuotaGroup = () => (
      AUTO_SWITCH_QUOTA_GROUPS.includes(options.autoSwitchQuotaGroup) ? options.autoSwitchQuotaGroup : 'any'
    );
    const autoSwitchGroupKey = group => {
      if (globalThis.__agyAccounts?.quotaGroupMeta) return globalThis.__agyAccounts.quotaGroupMeta(group).key;
      const displayName = String(group?.displayName || '').trim();
      const bucketIds = (Array.isArray(group?.buckets) ? group.buckets : []).map(b => String(b?.bucketId || '')).join(' ');
      const combined = `${displayName} ${bucketIds}`;
      if (/argon/i.test(combined)) return 'argon';
      if (/claude|gpt|openai|\b3p\b/i.test(combined)) return 'claude';
      if (/gemini/i.test(combined)) return 'gemini';
      return displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'group';
    };
    const resolveModelGroupKey = (modelLabel, groups = []) => {
      if (globalThis.__agyAccounts?.resolveModelQuotaGroup) {
        return globalThis.__agyAccounts.resolveModelQuotaGroup(modelLabel, groups);
      }
      let raw = String(modelLabel || '').trim();
      if (!raw) return '';
      const isOrchestrator = /^orchestrator\b/i.test(raw);
      if (isOrchestrator) {
        const inner = raw.match(/\(([^)]+)\)/);
        if (inner?.[1]) raw = inner[1].trim();
      }
      const list = Array.isArray(groups) ? groups : [];
      const hasGroups = list.length > 0;
      const hasArgon = !hasGroups || list.some(g => autoSwitchGroupKey(g) === 'argon');
      if (hasArgon && /argon/i.test(raw)) return 'argon';
      if (/claude|gpt|openai|\b3p\b/i.test(raw)) return 'claude';
      if (isOrchestrator || /gemini|argon/i.test(raw)) return 'gemini';
      return '';
    };
    const currentActiveModelLabel = (cap = null) => (
      (cap && typeof cap.model === 'string' && cap.model)
      || adapter.capabilities?.()?.model
      || state?.modelName
      || ''
    );
    const filterAutoSwitchGroups = (groups, cap = null) => {
      const list = Array.isArray(groups) ? groups : [];
      const mode = normalizedAutoSwitchQuotaGroup();
      if (mode === 'any') return list;
      let targetKey = mode;
      if (mode === 'active') {
        const model = currentActiveModelLabel(cap);
        if (!model && list.length === 1) return list;
        targetKey = resolveModelGroupKey(model, list);
      }
      if (!targetKey) return [];
      return list.filter(group => autoSwitchGroupKey(group) === targetKey);
    };
    const isDepleted = bucket => bucket.remainingFraction != null && bucket.remainingFraction <= 0;
    // The server can refuse a model while the reported quota is still slightly above zero. A turn that
    // just failed that way counts as depleted, but only near zero, so a brief rate limit does not.
    const QUOTA_REACHED_RE = /quota[\s_]+(?:reached|exceeded|exhausted)|exhausted your (?:capacity|quota)/i;
    const NEAR_DEPLETED_FRACTION = 0.05;
    let reachedQuota = null, lastSeenTurnStart = null, lastQuotaErrorForceAt = -Infinity;
    const depletedBucket = group => {
      const empty = group.buckets.find(isDepleted);
      if (empty || !reachedQuota || reachedQuota.email !== quotaEmail(adapter.capabilities?.()?.email)) return empty;
      const groups = serializeQuotaGroups(currentQuota()?.response?.groups);
      if (resolveModelGroupKey(reachedQuota.model, groups) !== autoSwitchGroupKey(group)) return undefined;
      return group.buckets
        .filter(bucket => bucket.remainingFraction != null && bucket.remainingFraction <= NEAR_DEPLETED_FRACTION)
        .sort((a, b) => a.remainingFraction - b.remainingFraction)[0];
    };
    // Returns true once for each turn that ended because the quota ran out.
    const noteTurnQuotaError = (execution, { id, switchedId, isNowRunning, turnJustFinished }) => {
      const current = Boolean(id && execution?.conversationId === id);
      const turnStart = current && Number.isInteger(execution.turnStartStepIndex) ? execution.turnStartStepIndex : null;
      // A refused turn can start and end between two polls. Opening a chat that failed earlier is not a new turn.
      const startedSinceLastPoll = !switchedId && turnStart !== null && lastSeenTurnStart !== null && turnStart > lastSeenTurnStart;
      if (switchedId) lastSeenTurnStart = turnStart;
      else if (turnStart !== null) lastSeenTurnStart = turnStart;
      if (!current || isNowRunning || !(turnJustFinished || startedSinceLastPoll)) return false;
      const refused = execution.live?.quotaExhausted === true || QUOTA_REACHED_RE.test(`${execution.live?.errorText || ''} ${execution.live?.genError || ''}`);
      reachedQuota = refused ? { email: quotaEmail(adapter.capabilities?.()?.email), model: currentActiveModelLabel() } : null;
      return refused;
    };
    function stillDepleted(groupKey, groups = serializeQuotaGroups(currentQuota()?.response?.groups)) {
      return filterAutoSwitchGroups(groups).some(group =>
        (!groupKey || autoSwitchGroupKey(group) === groupKey) && depletedBucket(group)
      );
    }
    const isDeferredAutoSwitchAllowed = groupKey => {
      if (!groupKey || groupKey === 'pending') return true;
      const mode = normalizedAutoSwitchQuotaGroup();
      if (mode === 'any') return true;
      if (mode === 'gemini' || mode === 'claude') return groupKey === mode;
      return filterAutoSwitchGroups(serializeQuotaGroups(currentQuota()?.response?.groups)).some(group => autoSwitchGroupKey(group) === groupKey);
    };
    async function maybeAutoSwitch(depletedGroupKey, snoozeKey = '') {
      if (disposed || (isRemoteSshWindow() && accountsState?.sshManaged !== true) || switchingInProgress || accountsState?.switchPending || !options.enabled || !options.multiAccount || !options.autoSwitchAccount || !accountsState?.accounts || accountsState.accounts.length < 2) return;
      if (snoozeKey && snoozedAutoSwitchKey === snoozeKey) return;
      const autoSwitchQuotaGroup = normalizedAutoSwitchQuotaGroup();
      const rawActiveModel = currentActiveModelLabel();
      const owner = currentQuota();
      if (owner?.cached) return;
      const liveGroups = serializeQuotaGroups(owner?.response?.groups);
      let effectiveGroupKey = depletedGroupKey || '';
      let activeModel = rawActiveModel;
      if (autoSwitchQuotaGroup === 'gemini' || autoSwitchQuotaGroup === 'claude') {
        if (effectiveGroupKey && effectiveGroupKey !== autoSwitchQuotaGroup) return;
        effectiveGroupKey = autoSwitchQuotaGroup;
        activeModel = resolveModelGroupKey(rawActiveModel, liveGroups) === autoSwitchQuotaGroup ? rawActiveModel : '';
      } else if (!effectiveGroupKey) {
        const depletedGroup = filterAutoSwitchGroups(liveGroups).find(depletedBucket);
        if (!depletedGroup) return;
        effectiveGroupKey = autoSwitchGroupKey(depletedGroup);
      }
      if (!stillDepleted(effectiveGroupKey, liveGroups)) return;
      if (isTurnRunning()) {
        deferredAutoSwitchGroup = effectiveGroupKey || 'pending';
        deferredAutoSwitchSnoozeKey = snoozeKey || '';
        return;
      }
      try {
        const res = await request('accounts.autoSwitchCandidate', { depletedGroupKey: effectiveGroupKey, activeModel, autoSwitchQuotaGroup });
        if (switchingInProgress || disposed || accountsState?.switchPending || !options.enabled || !options.multiAccount || !options.autoSwitchAccount || !isCurrentQuotaOwner(owner) || !stillDepleted(effectiveGroupKey)) return;
        if (res?.autoSwitchDeferred) {
          deferSshAutoSwitch(effectiveGroupKey, snoozeKey);
          return;
        }
        const list = Array.isArray(res?.candidates) && res.candidates.length ? res.candidates : (res?.candidate ? [res.candidate] : []);
        if (list.length && res.cooldownRemainingMs <= 0) scheduleAutoSwitch(list, snoozeKey, effectiveGroupKey, owner);
      } catch {}
    }
    let loadingAccount = null;
    const ACCOUNT_POLL_MS = 60000;
    const ACCOUNT_FAIL_BACKOFF_MS = 10000;
    const TURN_FINISH_PASSIVE_MIN_GAP_MS = 15000;
    const MANUAL_FORCE_COOLDOWN_MS = 30000;
    const AUTO_SWITCH_FORCE_COOLDOWN_MS = 300000;
    let lastManualForceAt = -Infinity, lastAutoSwitchForceAt = -Infinity;
    function needsBackgroundQuotaSync() {
      if (!options.enabled) return false;
      const managementOpen = location.pathname === '/powertools';
      const quickPanelOpen = options.titlebarQuickPanel && Boolean(document.querySelector('[data-testid="agy-titlebar-quick-trigger"][aria-expanded="true"]'));
      return Boolean(options.composerQuota || options.composerQuotaHalo || options.overviewQuota ||
        (options.multiAccount && options.autoSwitchAccount) || managementOpen || quickPanelOpen);
    }
    const toResetMs = ts => ts && ts.seconds != null ? Number(ts.seconds) * 1000 + Math.floor((Number(ts.nanos) || 0) / 1e6) : null;
    const quotaEmail = value => String(value || '').trim().toLowerCase();
    const accountScope = store => store?.isRemoteSsh ? 'ssh:' + (store.sshHost || '') : 'local';
    function windowAccounts() {
      if (!accountsState) return accountsState;
      if (quotaCredentialMismatch) {
        const uiEmail = quotaEmail(quotaCredentialMismatch.uiEmail);
        const liveEmail = quotaEmail(adapter.capabilities?.()?.email);
        if ((liveEmail && (!uiEmail || liveEmail === uiEmail)) || (!liveEmail && quotaCredentialMismatch.afterSwitch)) {
          return { ...accountsState, credentialMismatch: quotaCredentialMismatch };
        }
      }
      if (accountsState.credentialMismatch) {
        const { credentialMismatch: _ignored, ...rest } = accountsState;
        return rest;
      }
      return accountsState;
    }
    const applyAccountsSnapshot = (res, { preserveMismatch = false, clearMismatch = false } = {}) => {
      if (!res?.accounts) return;
      if (clearMismatch || accountScope(res) !== accountScope(accountsState) || (res.canRecordQuota && res.confirmedQuotaEmail)) {
        quotaCredentialMismatch = null;
      }
      if (res.credentialMismatch) {
        quotaCredentialMismatch = res.credentialMismatch;
      } else if (!preserveMismatch && res.canRecordQuota === true) {
        quotaCredentialMismatch = null;
      }
      accountsState = {
        activeId: res.activeId,
        accounts: res.accounts,
        vaultSupported: res.vaultSupported,
        ...(res.vaultReason ? { vaultReason: res.vaultReason } : {}),
        lastAutoSwitchAtMs: res.lastAutoSwitchAtMs,
        ...(res.switchPending ? { switchPending: true } : {}),
        ...(res.isRemoteSsh ? { isRemoteSsh: true } : {}),
        ...(typeof res.sshHost === 'string' ? { sshHost: res.sshHost } : {}),
        ...(typeof res.sshManaged === 'boolean' ? { sshManaged: res.sshManaged } : {}),
        ...(typeof res.remoteCredentialMode === 'string' ? { remoteCredentialMode: res.remoteCredentialMode } : {}),
        ...(typeof res.canRecordQuota === 'boolean' ? { canRecordQuota: res.canRecordQuota } : {}),
        ...(typeof res.confirmedQuotaEmail === 'string' ? { confirmedQuotaEmail: res.confirmedQuotaEmail } : {}),
        ...(quotaCredentialMismatch ? { credentialMismatch: quotaCredentialMismatch } : {})
      };
    };
    function serializeQuotaGroups(rawGroups) {
      return (Array.isArray(rawGroups) ? rawGroups : [])
        .filter(g => g && typeof g === 'object')
        .map(g => ({
          displayName: typeof g.displayName === 'string' ? g.displayName : '',
          buckets: (Array.isArray(g.buckets) ? g.buckets : [])
            .filter(b => b && b.disabled !== true)
            .map(b => {
              const rawFrac = b.remaining?.case === 'remainingFraction' ? b.remaining.value : b.remainingFraction;
              const remainingFraction = typeof rawFrac === 'number' && Number.isFinite(rawFrac)
                ? Math.max(0, Math.min(1, rawFrac))
                : null;
              const rawResetMs = toResetMs(b.resetTime) ?? (Number.isFinite(b.resetTimeMs) ? b.resetTimeMs : null);
              const resetTimeMs = (remainingFraction != null && remainingFraction >= 1 && b.description === '') ? null : rawResetMs;
              return {
                bucketId: String(b.bucketId || ''),
                window: b.window === 'weekly' || /weekly/i.test(b.bucketId || '') ? 'weekly' : '5h',
                remainingFraction,
                resetTimeMs
              };
            })
        }));
    }
    let pendingSwitchMismatchToast = null;
    const flushPendingSwitchMismatchToast = () => {
      if (!pendingSwitchMismatchToast || !notify) return;
      const payload = pendingSwitchMismatchToast;
      pendingSwitchMismatchToast = null;
      notify(payload);
    };
    const notifySwitchMismatch = res => {
      if (!res?.switchMismatch && !res?.credentialMismatch?.afterSwitch) return;
      const reason = res.switchMismatch?.reason || res.credentialMismatch?.reason;
      const payload = {
        title: t('切换账号'),
        message: reason === 'desktop-chimera-credential'
          ? uiText('目标账号的凭据登录到了其他账号，已自动隔离。请移除目标账号，或通过“添加账号”重新登录。', 'Powertools automatically quarantined the saved credentials because they matched a different account. Remove the selected account or click "Add account" to sign in again.')
          : reason === 'credential-writers-still-running'
            ? uiText('上次切号已中止：检测到外部凭据进程（如 agy CLI 或其他编辑器插件拉起的 language_server）仍在运行，请关闭后重试', 'Powertools stopped the account switch because another process may update your credentials. Close the process (for example, the agy CLI or another editor’s language_server) and try again.')
            : reason === 'profile-cleanup-failed'
              ? uiText('上次切号未生效：配置文件（app_storage.json 或凭据作用域缓存）被其他进程占用锁定，请关闭占用程序后重试', 'Powertools could not switch accounts because another process locked app_storage.json or the credential scope files. Close the application using those files and try again.')
              : reason === 'elevated-process-running'
                ? uiText('上次切号已中止：存在以管理员权限运行的客户端或 language_server 进程无法自动关闭，请手动退出后重试', 'Powertools could not close Antigravity or language_server because it was running as Administrator. Close it manually and try switching accounts again.')
                : reason === 'credential-readback-mismatch'
                  ? uiText('上次切号未生效：系统凭据写入后立即校验不一致（可能被外部 CLI 或第三方工具覆写），请关闭相关工具后重试', 'Powertools could not verify the credentials it just saved. Another tool may have overwritten them. Close any tools that manage these credentials and try again.')
                  : reason === 'desktop-account-mismatch' || reason === 'desktop-credential-mismatch'
                    ? uiText('重启后未确认目标账号。已保留保存的账号凭据，请检查当前登录后重试。', 'After restarting, Antigravity could not confirm that you were signed in to the selected account. Powertools kept your saved credentials. Check which account is active and try again.')
                    : reason === 'switch-confirmation-timeout'
                      ? uiText('未能在时限内确认目标账号。请检查当前登录后重试。', 'The target account could not be confirmed in time. Check the current login and retry.')
                      : reason
                        ? uiText('重启未完成账号切换，请检查当前登录后重试。', 'The restart did not complete the account switch. Check the current login and retry.') + ' (' + reason + ')'
                        : uiText('切号未生效：当前登录的仍是其他账号，已标记目标凭据失效，请重新登录目标账号。', 'You’re still signed in to a different account. Powertools marked the saved credentials for the selected account as invalid. Sign in to the selected account again.'),
        tag: 'agy-account-switch-mismatch'
      };
      if (notify) notify(payload);
      else pendingSwitchMismatchToast = payload;
    };
    function currentQuota() {
      if (!quotaSnapshot || switchingInProgress || (options.multiAccount && accountsState?.switchPending) ||
          quotaSnapshot.multiAccount !== Boolean(options.multiAccount) || quotaSnapshot.scope !== accountScope(accountsState)) return null;
      return quotaSnapshot.email === quotaEmail(adapter.capabilities?.()?.email) ? quotaSnapshot : null;
    }
    function isCurrentQuotaOwner(snapshot) {
      const current = currentQuota();
      return Boolean(current && snapshot && current.email === snapshot.email && current.scope === snapshot.scope);
    }
    async function observeQuota(snapshot) {
      if (snapshot?.cached || !snapshot?.response?.groups?.length || snapshot !== currentQuota()) return;
      const groups = serializeQuotaGroups(snapshot.response.groups);
      const reply = await request('quota.observe', { groups, accountKey: snapshot.accountKey });
      if (reply?.history && typeof reply.history === 'object') quotaHistoryCache = reply.history;
      if (reply?.snapshots && typeof reply.snapshots === 'object') quotaSnapshotsCache = reply.snapshots;
      if (Array.isArray(reply?.estimates) && reply?.skipped !== true && !disposed && snapshot === currentQuota()) {
        snapshot.estimates = reply.estimates;
        emit();
      }
    }
    async function loadQuotaHistory() {
      if (disposed || !options.enabled) return null;
      if (loadingQuotaHistory) return loadingQuotaHistory;
      const promise = request('quota.history', {}).then(res => {
        if (disposed) return res;
        if (res?.history && typeof res.history === 'object') quotaHistoryCache = res.history;
        if (res?.snapshots && typeof res.snapshots === 'object') quotaSnapshotsCache = res.snapshots;
        emit();
        return res;
      }).catch(() => null).finally(() => {
        if (loadingQuotaHistory === promise) loadingQuotaHistory = null;
      });
      loadingQuotaHistory = promise;
      return promise;
    }
    async function removeQuotaSnapshot(email) {
      const res = await request('quota.removeSnapshot', { accountKey: email });
      if (disposed) return;
      if (res?.snapshots && typeof res.snapshots === 'object') quotaSnapshotsCache = res.snapshots;
      emit();
    }
    function refreshAccount(force = false, { allowAutoSwitch = true, forceSource = 'manual', preferredAutoSwitchGroup = '' } = {}){
      if(disposed || switchingInProgress || (options.multiAccount && accountsState?.switchPending) || (typeof adapter.service !== 'function' && typeof adapter.retrieveUserQuotaSummary !== 'function' && typeof adapter.cloudCodeService !== 'function' && typeof adapter.store !== 'function'))return Promise.resolve({ ok: false, skipped: true, synced: false, credentialMismatch: false });
      if (options.multiAccount && !accountsState && loadingAccounts) {
        return loadingAccounts.then(() => refreshAccount(force, { allowAutoSwitch, forceSource, preferredAutoSwitchGroup }));
      }
      const nowMs = Date.now();
      const onCooldown = (forceSource === 'manual' && nowMs - lastManualForceAt < MANUAL_FORCE_COOLDOWN_MS) ||
        (forceSource === 'auto-switch' && nowMs - lastAutoSwitchForceAt < AUTO_SWITCH_FORCE_COOLDOWN_MS) ||
        (forceSource === 'quota-error' && nowMs - lastQuotaErrorForceAt < MANUAL_FORCE_COOLDOWN_MS);
      const isForce = Boolean(force && !onCooldown);
      if(loadingAccount && !isForce)return loadingAccount;
      if (isForce && forceSource === 'manual') lastManualForceAt = nowMs;
      if (isForce && forceSource === 'auto-switch') lastAutoSwitchForceAt = nowMs;
      if (isForce && forceSource === 'quota-error') lastQuotaErrorForceAt = nowMs;
      const seq = ++accountReqSeq;
      const cap = adapter.capabilities?.() || {};
      const email = quotaEmail(cap.email);
      const multiAccount = Boolean(options.multiAccount);
      let scope = accountsState ? accountScope(accountsState) : '';
      const stale = () => seq !== accountReqSeq || disposed || switchingInProgress ||
        (multiAccount && accountsState?.switchPending) ||
        multiAccount !== Boolean(options.multiAccount) ||
        (scope !== '' && scope !== accountScope(accountsState)) ||
        email !== quotaEmail(adapter.capabilities?.()?.email);
      const staleResult = { ok: false, stale: true, synced: false, credentialMismatch: false };
      const reqPromise = Promise.resolve()
        .then(() => {
          let svc = null;
          try { svc = typeof adapter.service === 'function' ? adapter.service() : null; } catch {}
          if (typeof svc?.retrieveUserQuotaSummary === 'function') {
            return svc.retrieveUserQuotaSummary(isForce ? { forceRefresh: true } : {});
          }
          if (typeof adapter.retrieveUserQuotaSummary === 'function') {
            return adapter.retrieveUserQuotaSummary(isForce ? { forceRefresh: true } : {});
          }
          const ccs = typeof adapter.cloudCodeService === 'function' ? adapter.cloudCodeService() : null;
          if (typeof ccs?.retrieveUserQuotaSummary === 'function') {
            return ccs.retrieveUserQuotaSummary(Boolean(isForce));
          }
          if (typeof readCachedNativeQuotaSummary === 'function') {
            return readCachedNativeQuotaSummary(adapter.store?.()?.getState?.(), isForce);
          }
          throw new Error('Antigravity quota service is unavailable');
        })
        .then(async reply => {
          if (stale()) return staleResult;
          const response = reply?.response;
          if (!Array.isArray(response?.groups)) throw new Error(uiText('暂无可用额度数据', 'No quota data available'));
          if (reply.cached === true) {
            lastAccountFailAt = Date.now();
            const current = currentQuota();
            if (!force && !quotaCredentialMismatch && (!current || (current.cached && reply.fetchedAt > current.fetchedAt))) {
              quotaSnapshot = { response, cached: true, fetchedAt: reply.fetchedAt, email, multiAccount, scope: scope || accountScope(accountsState), accountKey: email, estimates: [] };
              sidebarMonitor?.sync?.();
              if (options.enabled && options.composerQuota) {
                if (isUserInteracting()) pendingDeferredMount = true;
                else mount();
              }
              emit();
            }
            return { ok: false, synced: false, cached: true, credentialMismatch: false };
          }
          const fetchedAt = Date.now();
          const groups = serializeQuotaGroups(response.groups);
          let credentialMismatch = false;
          let credentialMismatchInfo = null;
          let pendingSwitchIgnored = false;
          let synced = false;
          let syncError = '';
          let confirmedQuotaEmail = '';
          if (multiAccount && email && !switchingInProgress) {
            try {
              const next = await request('accounts.syncActive', {
                snapshot: {
                  email: cap.email,
                  name: cap.name || '',
                  avatarUrl: cap.avatarUrl || '',
                  tier: cap.tier && typeof cap.tier === 'object' ? cap.tier : { id: cap.planId || '', name: cap.plan || '' },
                  groups,
                  availableModels: Array.isArray(cap.models) ? cap.models.map(m => m?.modelId || m?.label || '').filter(Boolean) : []
                }
              });
              if (stale()) return staleResult;
              notifySwitchMismatch(next);
              if (next?.syncSkipped || next?.pendingSwitchIgnored) {
                pendingSwitchIgnored = true;
              }
              if (typeof next?.confirmedQuotaEmail === 'string' && next.confirmedQuotaEmail) {
                confirmedQuotaEmail = next.confirmedQuotaEmail;
              }
              if (next?.credentialMismatch) {
                credentialMismatch = true;
                credentialMismatchInfo = next.credentialMismatch;
              } else if (next?.accounts && !pendingSwitchIgnored && next.canRecordQuota !== false && (!next.isRemoteSsh || next.sshHost || next.sshManaged === false)) {
                synced = true;
              }
              if (next?.accounts && !switchingInProgress) {
                applyAccountsSnapshot(next, { clearMismatch: synced });
                if (scope === '') scope = accountScope(accountsState);
                if (!synced) quotaSnapshot = null;
                if (next.isRemoteSsh) mount();
                emit();
              }
            } catch (err) {
              syncError = err?.message || uiText('同步账号额度失败', 'Failed to sync account quota');
            }
          } else {
            synced = !multiAccount;
          }
          if (stale()) return staleResult;
          if (!synced) {
            if (credentialMismatch) {
              lastAccountAt = fetchedAt;
              lastAccountFailAt = 0;
            } else if (syncError) {
              lastAccountFailAt = Date.now();
            }
            quotaSnapshot = null;
            cancelAutoSwitch();
            sidebarMonitor?.sync?.();
            mount(); emit();
            return { ok: false, synced: false, skipped: pendingSwitchIgnored, syncError, credentialMismatch, credentialMismatchInfo };
          }
          lastAccountAt = fetchedAt;
          lastAccountFailAt = 0;
          const nextAccountKey = confirmedQuotaEmail || email;
          const nextResetByBucket = new Map();
          for (const group of groups) {
            for (const bucket of group?.buckets || []) {
              if (bucket && typeof bucket.bucketId === 'string') {
                nextResetByBucket.set(bucket.bucketId, Number.isFinite(bucket.resetTimeMs) ? bucket.resetTimeMs : null);
              }
            }
          }
          const prevQuota = currentQuota();
          const carriedEstimates = prevQuota && prevQuota.accountKey === nextAccountKey && Array.isArray(prevQuota.estimates)
            ? prevQuota.estimates.filter(est => est && typeof est.bucketId === 'string' && nextResetByBucket.has(est.bucketId) && nextResetByBucket.get(est.bucketId) === (Number.isFinite(est.resetTimeMs) ? est.resetTimeMs : null))
            : [];
          const snapshot = { response, fetchedAt, email, multiAccount, scope: scope || accountScope(accountsState), accountKey: nextAccountKey, estimates: carriedEstimates };
          quotaSnapshot = snapshot;
          sidebarMonitor?.sync?.();
          if (options.enabled && options.composerQuota) {
            if (isUserInteracting()) pendingDeferredMount = true;
            else mount();
          }
          emit();
          if (allowAutoSwitch && !pendingSwitchIgnored && options.enabled && options.multiAccount && options.autoSwitchAccount && (!isRemoteSshWindow() || accountsState?.sshManaged === true) && !switchingInProgress && seq === accountReqSeq) {
            const scopedGroups = filterAutoSwitchGroups(groups, cap);
            const depletedGroups = scopedGroups.filter(depletedBucket);
            const depletedGroup = (preferredAutoSwitchGroup && depletedGroups.find(group => autoSwitchGroupKey(group) === preferredAutoSwitchGroup)) || depletedGroups[0];
            if (depletedGroup) {
              const key = autoSwitchGroupKey(depletedGroup);
              const depBucket = depletedBucket(depletedGroup);
              const snoozeKey = `${cap.email || ''}:${key}:${depBucket?.resetTimeMs || ''}`;
              void maybeAutoSwitch(key, snoozeKey);
            }
          }
          await observeQuota(snapshot).catch(() => null);
          if (stale()) return staleResult;
          return { ok: synced, synced, syncError, credentialMismatch: false, estimates: snapshot.estimates };
        })
        .catch(err => {
          if (seq === accountReqSeq) lastAccountFailAt = Date.now();
          throw err;
        })
        .finally(() => {
          if (loadingAccount === reqPromise) loadingAccount = null;
        });
      loadingAccount = reqPromise;
      return reqPromise;
    }
    function loadAccounts(){
      if(loadingAccounts)return loadingAccounts;
      loadingAccounts=request('accounts.list').then(next=>{applyAccountsSnapshot(next);if(next?.isRemoteSsh)mount();emit();return next;}).finally(()=>{loadingAccounts=null;});
      return loadingAccounts;
    }
    const DRAFT_STORAGE_KEY = 'agy-powertools-pending-drafts';
    const DRAFT_TTL_MS = 15 * 60 * 1000;
    const draftScopesSavedHere = new Set();
    function currentDraftScopeKey() {
      const path = typeof location === 'object' && typeof location?.pathname === 'string' ? location.pathname : '';
      const cid = extractConversationIdFromPath(path, { allowComposite: false });
      return cid ? 'conv:' + cid : (path ? 'path:' + path : 'root');
    }
    function savePendingComposerDrafts() {
      try {
        if (typeof localStorage === 'undefined' || typeof document?.querySelectorAll !== 'function') return;
        const cards = [...document.querySelectorAll('.surface-composer-card')];
        if (!cards.length) return;
        const nowMs = Date.now();
        let store = {};
        try {
          const parsed = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || '{}');
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) store = parsed;
        } catch {}
        for (const [k, v] of Object.entries(store)) {
          if (!v || !Number.isFinite(v.atMs) || nowMs - v.atMs > DRAFT_TTL_MS) delete store[k];
        }
        const key = currentDraftScopeKey();
        let foundEditor = false;
        let draft = '';
        for (const card of cards) {
          const editor = card.querySelector('[data-lexical-editor="true"], [contenteditable="true"]');
          if (!editor) continue;
          foundEditor = true;
          const text = String(editor.textContent || '');
          if (text.trim()) { draft = text; break; }
        }
        if (draft) {
          draftScopesSavedHere.add(key);
          store[key] = { text: draft, atMs: nowMs };
        }
        else if (foundEditor) delete store[key];
        if (Object.keys(store).length) localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(store));
        else localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}
    }
    function clearPendingComposerDrafts(scopeKey = '') {
      try {
        if (typeof localStorage === 'undefined') return;
        if (!scopeKey) {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
          return;
        }
        const parsed = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || '{}');
        if (parsed && typeof parsed === 'object' && scopeKey in parsed) {
          delete parsed[scopeKey];
          if (Object.keys(parsed).length) localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(parsed));
          else localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {}
    }
    let lastDraftRestoreAt = 0;
    let lastPeriodicActiveAt = Date.now();
    let lastPeriodicFireAt = 0;
    function restorePendingComposerDrafts() {
      try {
        if (disposed || switchingInProgress || typeof localStorage === 'undefined' || typeof document?.querySelector !== 'function') return;
        const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return;
        const store = JSON.parse(raw);
        if (!store || typeof store !== 'object' || Array.isArray(store)) return;
        const nowMs = Date.now();
        const key = currentDraftScopeKey();
        const legacyKey = key.startsWith('conv:') ? 'path:' + location.pathname : '';
        const backupKey = store[key] || !legacyKey ? key : legacyKey;
        const entry = store[backupKey];
        if (!entry || typeof entry.text !== 'string' || !entry.text.trim()) return;
        if (!Number.isFinite(entry.atMs) || nowMs - entry.atMs > DRAFT_TTL_MS) {
          clearPendingComposerDrafts(backupKey);
          return;
        }
        const editor = document.querySelector('.surface-composer-card [data-lexical-editor="true"], .surface-composer-card [contenteditable="true"]');
        if (!editor) return;
        const live = String(editor.textContent || '');
        // Keep this renderer's backup for the restarted renderer, not for a later empty composer here.
        if (draftScopesSavedHere.has(backupKey)) return;
        if (live === entry.text) { clearPendingComposerDrafts(backupKey); return; }
        if (live.trim()) return;
        const le = editor.__lexicalEditor;
        if (le && typeof le.update === 'function') {
          le.update(() => {
            const root = le.getEditorState?.()?._nodeMap?.get?.('root');
            root?.selectEnd?.()?.insertText?.(entry.text);
          }, { discrete: true });
          if (String(editor.textContent || '') === entry.text) clearPendingComposerDrafts(backupKey);
        }
      } catch {}
    }
    let lastSwitchCheckAt = 0, checkingSwitch = false;
    async function checkPendingAccountSwitch() {
      if (!accountsState?.switchPending || switchingInProgress || disposed || checkingSwitch ||
          !options.multiAccount || (isRemoteSshWindow() && accountsState?.sshManaged !== true) || Date.now() - lastSwitchCheckAt < 2500) return;
      lastSwitchCheckAt = Date.now();
      checkingSwitch = true;
      try {
        // Verify auth identity even if quota RPC is offline or auth has not populated the email yet.
        const cap = adapter.capabilities?.() || {};
        const next = await request('accounts.syncActive', {
          snapshot: { email: cap.email || '', name: cap.name || '', avatarUrl: cap.avatarUrl || '', tier: cap.tier && typeof cap.tier === 'object' ? cap.tier : { id: cap.planId || '', name: cap.plan || '' } }
        }, 60000);
        if (disposed || switchingInProgress || !next?.accounts) return;
        applyAccountsSnapshot(next);
        notifySwitchMismatch(next);
        if (!next.switchPending) {
          lastAccountAt = 0;
          if (next.canRecordQuota) {
            quotaSnapshot = null;
            const email = formatToastAccountEmail(next.confirmedQuotaEmail || '');
            notify?.({ title: t('切换账号'), message: uiText('已确认切换账号', 'Account switch confirmed') + ': ' + email, tag: 'agy-account-switch-confirmed' });
            if (options.enabled && next.manualSwitchConfirmed === true) {
              void refreshAccount(true, { allowAutoSwitch: false, forceSource: 'account-change' }).catch(() => {});
            }
          }
        }
        mount(); emit();
      } catch { /* Retry on the next refresh, without using quota as confirmation. */ }
      finally { checkingSwitch = false; }
    }
    function notifySwitchRestarting(res) {
      const email = formatToastAccountEmail(res?.account?.email || '');
      notify?.({
        title: t('切换账号'),
        message: uiText('正在重启 Antigravity…', 'Restarting Antigravity…') + ' ' +
          uiText('启动后将确认目标账号', 'The target account will be checked after startup') + ': ' + email,
        tag: 'agy-account-switch'
      });
    }
    async function switchAccount(accountId, { restorePrevious = false } = {}){
      hideProxyBanner();
      cancelAutoSwitch();
      if (switchingInProgress || checkingSwitch) throw new Error(uiText('正在切换账号，请稍候', 'An account switch is in progress'));
      savePendingComposerDrafts();
      setSwitching(true, { awaitingReply: true });
      try {
        const res=await request(restorePrevious ? 'accounts.restorePrevious' : 'accounts.switch',{accountId,relaunch:true});
        if (disposed) return res;
        if (res?.ok === false) throw new Error(res.error || uiText('切换账号失败', 'Account switch failed'));
        applyAccountsSnapshot(res);
        mount();emit();
        const acctLabel = formatToastAccountLabel(res?.account);
        if (res?.sshReconnectRequired) {
          const reconn = await adapter.reconnectSshWindow?.(res.sshHost || '', { allowHostConnect: !res.sshUsesCustomConfig }).catch(() => ({ reconnected: false, manualReconnectRequired: true }));
          const manualReconnect = !reconn?.reconnected;
          notify?.({
            title: t('切换账号'),
            message: manualReconnect
              ? uiText(`远端凭据已切换至 ${acctLabel}，请重新连接或重开当前 SSH 窗口生效`, `Remote credentials switched to ${acctLabel}. Please reconnect or reopen this SSH window to apply.`)
              : uiText(`远端凭据已切换至 ${acctLabel}，正在重连 SSH 窗口生效`, `Remote credentials switched to ${acctLabel}. Reconnecting SSH window.`),
            tag: 'agy-account-switch'
          });
          if (manualReconnect) setSwitching(false);
          else setSwitching(true);
          return { ...res, manualReconnectRequired: manualReconnect };
        }
        const needsManual = Boolean(res?.manualRestartRequired);
        if (res?.relaunching && !needsManual) {
          setSwitching(true);
          notifySwitchRestarting(res);
        } else {
          setSwitching(false);
          if (needsManual) {
            notify?.({
              title: t('切换账号'),
              message: uiText(`凭据已切换至 ${acctLabel}，请手动重启 Antigravity 生效`, `Credentials switched to ${acctLabel}. Please restart Antigravity manually.`),
              tag: 'agy-account-switch'
            });
          }
        }
        return res;
      } catch (error) {
        setSwitching(false);
        throw error;
      }
    }
    let addLoginCancelled = false;
    function cancelAccountLogin() {
      addLoginCancelled = true;
      return adapter.cancelAccountLogin?.();
    }
    async function startAddAccount(pendingAlias=''){
      cancelAutoSwitch();
      addLoginCancelled = false;
      const prevEmail = String(adapter.capabilities?.()?.email || '').trim().toLowerCase();
      const prep = await request('accounts.prepareAdd',{pendingAlias});
      const prevCredHash = typeof prep?.prevCredHash === 'string' ? prep.prevCredHash : '';
      const prevRefreshHash = typeof prep?.prevRefreshHash === 'string' ? prep.prevRefreshHash : '';
      if(!adapter.startAccountLogin)throw new Error('当前客户端不支持发起登录');
      try {
        await adapter.startAccountLogin();
      } catch (err) {
        if (addLoginCancelled) return { ok: false, cancelled: true };
        throw err;
      }
      if (addLoginCancelled) return { ok: false, cancelled: true };
      // Wait briefly for Redux userStatus to reflect the newly authenticated Google account before reading quota.
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const nextEmail = String(adapter.capabilities?.()?.email || '').trim().toLowerCase();
        if (nextEmail && nextEmail !== prevEmail) break;
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      await refreshAccount(false, { allowAutoSwitch: false }).catch(()=>{});
      const cap = adapter.capabilities?.() || {};
      const nextEmail = String(cap.email || '').trim().toLowerCase();
      const activeSynced = accountsState?.accounts?.find(a => a.id === accountsState.activeId);
      if (options.multiAccount && nextEmail && (!activeSynced || activeSynced.email.toLowerCase() !== nextEmail || !activeSynced.hasCredential)) {
        const synced = await request('accounts.syncActive', {
          snapshot: { email: cap.email, name: cap.name || '', avatarUrl: cap.avatarUrl || '', tier: cap.tier && typeof cap.tier === 'object' ? cap.tier : { id: cap.planId || '', name: cap.plan || '' }, groups: [] }
        }).catch(() => null);
        notifySwitchMismatch(synced);
        if (synced?.accounts) { applyAccountsSnapshot(synced); emit(); }
      }
      hideProxyBanner();
      cancelAutoSwitch();
      savePendingComposerDrafts();
      setSwitching(true, { awaitingReply: true });
      try {
        const res = await request('accounts.completeAdd', {
          email: cap.email || '',
          prevEmail,
          prevCredHash,
          prevRefreshHash,
          relaunch: true
        });
        if (res?.accounts) {
          applyAccountsSnapshot(res);
        } else {
          await loadAccounts().catch(()=>{});
        }
        mount();emit();
        if (res?.sshReconnectRequired) {
          const reconn = await adapter.reconnectSshWindow?.(res.sshHost || '', { allowHostConnect: !res.sshUsesCustomConfig }).catch(() => ({ reconnected: false, manualReconnectRequired: true }));
          const manualReconnect = !reconn?.reconnected;
          const acctLabel = formatToastAccountLabel(res.account, cap.email || '');
          notify?.({
            title: t('添加账号'),
            message: manualReconnect
              ? uiText(`已保存远端账号 ${acctLabel}，请重新连接或重开当前 SSH 窗口生效`, `Saved remote account ${acctLabel}. Please reconnect or reopen this SSH window to apply.`)
              : uiText(`已保存远端账号 ${acctLabel}，正在重连 SSH 窗口生效`, `Saved remote account ${acctLabel}. Reconnecting SSH window.`),
            tag: 'agy-account-add'
          });
          if (manualReconnect) setSwitching(false);
          else setSwitching(true);
          return { ...res, manualReconnectRequired: manualReconnect };
        }
        if (res?.relaunching || res?.manualRestartRequired) {
          const acctLabel = formatToastAccountLabel(res.account, cap.email || '');
          notify?.({
            title: t('添加账号'),
            message: res.manualRestartRequired
              ? uiText(`已保存 ${acctLabel}，请手动重启 Antigravity 以避免旧账号后台刷新导致回退`, `Saved ${acctLabel}. Please restart Antigravity manually to prevent reverting to the previous account`)
              : uiText(`已保存 ${acctLabel}，正在重启 Antigravity 生效`, `Saved ${acctLabel}. Restarting Antigravity to apply`),
            tag: 'agy-account-add'
          });
        }
        setSwitching(Boolean(res?.relaunching && !res?.manualRestartRequired));
        return res || { ok: true };
      } catch (error) {
        setSwitching(false);
        throw error;
      }
    }
    async function renameAccount(accountId,alias){
      const res=await request('accounts.rename',{accountId,alias});
      applyAccountsSnapshot(res, { preserveMismatch: true });
      mount();emit();return res;
    }
    async function setAccountNote(accountId,note){
      const res=await request('accounts.setNote',{accountId,note});
      applyAccountsSnapshot(res, { preserveMismatch: true });
      mount();emit();return res;
    }
    async function setAccountDisabled(accountId,disabled){
      const res=await request('accounts.setDisabled',{accountId,disabled});
      applyAccountsSnapshot(res, { preserveMismatch: true });
      mount();emit();return res;
    }
    async function reorderAccounts(orderedIds){
      const res=await request('accounts.reorder',{orderedIds});
      applyAccountsSnapshot(res, { preserveMismatch: true });
      mount();emit();return res;
    }
    async function removeAccount(accountId){
      const res=await request('accounts.remove',{accountId});
      applyAccountsSnapshot(res, { preserveMismatch: true });
      mount();emit();return res;
    }
    async function refreshAccountQuotas(accountId=''){
      const cap = adapter.capabilities?.() || {};
      const capEmail = quotaEmail(cap.email);
      const active = globalThis.__agyAccounts?.resolveCurrentAccount
        ? globalThis.__agyAccounts.resolveCurrentAccount(accountsState, cap)
        : (capEmail
            ? (accountsState?.accounts?.find(a => quotaEmail(a.email) === capEmail) || { id: 'live-current', email: cap.email })
            : (!accountsState?.switchPending ? (accountsState?.accounts?.find(a => a.id === accountsState?.activeId) || null) : null));
      const effectiveActiveId = active?.id || '';
      const hasKnownAccount = Boolean(accountId && accountsState?.accounts?.some(a => a.id === accountId));
      const isGlobal = !accountId;
      const isActiveTarget = isGlobal || accountId === 'live-current' || accountId === effectiveActiveId || !hasKnownAccount;
      let syncRes = null;
      if (isActiveTarget) {
        refreshCodexQuota(true);
        syncRes = await refreshAccount(true);
      }
      const localTargetId = isActiveTarget ? '' : accountId;
      const res = await request('accounts.refreshLocalQuotas', { accountId: localTargetId });
      const mismatchRes = res && typeof res === 'object' && isActiveTarget && syncRes?.credentialMismatch && !res.credentialMismatch
        ? { ...res, credentialMismatch: typeof syncRes.credentialMismatchInfo === 'object' && syncRes.credentialMismatchInfo ? syncRes.credentialMismatchInfo : (accountsState?.credentialMismatch || true) }
        : res;
      applyAccountsSnapshot(mismatchRes, { preserveMismatch: !isActiveTarget || Boolean(syncRes?.stale || syncRes?.skipped) });
      mount();emit();
      if (isActiveTarget && syncRes?.credentialMismatch) {
        notify?.({
          title: t('刷新额度'),
          message: uiText('检测到系统凭据与当前显示账号不一致，已跳过同步以保护本地凭据', 'Credential mismatch detected; skipped sync to protect local credentials'),
          tag: 'agy-account-quota-refresh'
        });
        return { ...(res || {}), ok: false, synced: false, credentialMismatch: syncRes.credentialMismatchInfo || true };
      }
      if (isActiveTarget && syncRes && syncRes.synced === false && !syncRes.stale) {
        if (syncRes.syncError) throw new Error(syncRes.syncError);
        return { ...(res || {}), ok: false, synced: false };
      }
      if (!isActiveTarget || !syncRes?.stale) {
        notify?.({
          title: t('刷新额度'),
          message: isGlobal
            ? uiText('已刷新当前账号实时额度，并更新其他账号重置状态', 'Active account quota refreshed and reset windows updated')
            : isActiveTarget
              ? uiText('当前账号实时额度已刷新', 'Active account quota refreshed')
              : uiText('已按重置时间更新该账号状态，实时额度将在切入后同步', 'Reset window status updated; live quota syncs after switching to this account'),
          tag: 'agy-account-quota-refresh'
        });
      }
      return res;
    }
    async function refreshAccountCredentials(accountId=''){
      const res=await request('accounts.refreshCredentials',{accountId});
      applyAccountsSnapshot(res);
      mount();emit();
      const msg=accountId
        ?(res.account?.hasCredential?uiText('系统凭据校验有效','Credential verified'):uiText('未检测到有效凭据，请点击添加账号重新登录','Credential missing or duplicate; please sign in again'))
        :(res.invalid>0
          ?uiText(`已校验 ${res.checked} 个账号：${res.valid} 个有效，${res.invalid} 个需重新登录`,`Checked ${res.checked} ${res.checked === 1 ? 'account' : 'accounts'}: ${res.valid} valid, ${res.invalid} ${res.invalid === 1 ? 'requires' : 'require'} sign-in`)
          :uiText(`全部 ${res.valid} 个账号的系统凭据均有效`,`All ${res.valid} account credentials verified`));
      notify?.({title:uiText('刷新凭据','Refresh credentials'),message:msg,tag:'agy-account-cred-refresh'});
      return res;
    }
    const openNativeSettings=()=>{document.querySelector('[data-testid="settings-button"]')?.click();};
    let managementNavigationRevision=0;
    const openManagementTab=tabName=>{requestedTab=tabName;managementNavigationRevision++;emit();void adapter.router?.()?.navigate?.({to:'/powertools'});};
    const consumeRequestedTab=()=>{const next=requestedTab;requestedTab='';return next;};
    const EXT_AUX_WIDTH_KEY = 'agy_powertools_ext_aux_width';
    const clampExtAuxWidth = (rawPx, containerW) => {
      const cw = Number.isFinite(containerW) && containerW > 0 ? containerW : (globalThis.innerWidth || document?.documentElement?.clientWidth || 1280);
      const maxW = Math.max(360, Math.round(cw * 0.72));
      const fallback = Math.min(maxW, Math.max(360, Math.round(Math.min(cw * 0.5, 640))));
      const parsed = Number(rawPx);
      if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
      return Math.min(maxW, Math.max(360, Math.round(parsed)));
    };
    const readExtAuxWidth = containerW => {
      try {
        const raw = globalThis.localStorage?.getItem?.(EXT_AUX_WIDTH_KEY);
        if (raw != null && raw !== '') return clampExtAuxWidth(Number(raw), containerW);
      } catch {}
      return clampExtAuxWidth(NaN, containerW);
    };
    const writeExtAuxWidth = widthPx => {
      try {
        if (Number.isFinite(widthPx) && widthPx > 0) globalThis.localStorage?.setItem?.(EXT_AUX_WIDTH_KEY, String(Math.round(widthPx)));
        else globalThis.localStorage?.removeItem?.(EXT_AUX_WIDTH_KEY);
      } catch {}
    };
    const clearAuxTabListeners = () => {
      if (auxTabBarCleanup) { try { auxTabBarCleanup(); } catch {} auxTabBarCleanup = null; }
      if (auxOverviewCleanup) { try { auxOverviewCleanup(); } catch {} auxOverviewCleanup = null; }
      if (auxTabStripEl) { auxTabStripEl.removeAttribute?.('data-agy-ext-tab-active'); auxTabStripEl = null; }
      auxTabBarEl = null;
    };
    const clearAuxPaneHostLayout = () => {
      if (auxOpenRetryTimer) { try { clearTimeout(auxOpenRetryTimer); } catch {} auxOpenRetryTimer = null; }
      if (auxPaneHostEl) {
        auxPaneHostEl.removeAttribute?.('data-agy-ext-aux-open');
        auxPaneHostEl.style?.removeProperty?.('--pt-ext-aux-w');
        auxPaneHostEl = null;
      }
      if (auxBodyHostEl) {
        auxBodyHostEl.removeAttribute?.('data-agy-ext-aux-body');
        auxBodyHostEl = null;
      }
      clearAuxTabListeners();
      auxPaneNativeWidth = 0;
      if (auxPaneResizeObserver) {
        try { auxPaneResizeObserver.disconnect(); } catch {}
        auxPaneResizeObserver = null;
      }
    };
    const unmountAuxSubagentBodyOnly = () => {
      const entry = roots.get('ext-aux-pane');
      if (entry) {
        try { entry.root.unmount(); } catch {}
        try { entry.mount.remove(); } catch {}
        roots.delete('ext-aux-pane');
      }
      if (auxBodyHostEl) {
        auxBodyHostEl.removeAttribute?.('data-agy-ext-aux-body');
        auxBodyHostEl = null;
      }
      if (auxTabStripEl) auxTabStripEl.removeAttribute?.('data-agy-ext-tab-active');
    };
    const unmountAuxSubagentPane = () => {
      unmountAuxSubagentBodyOnly();
      const tabEntry = roots.get('ext-aux-tab');
      if (tabEntry) {
        try { tabEntry.root.unmount(); } catch {}
        try { tabEntry.mount.remove(); } catch {}
        roots.delete('ext-aux-tab');
      }
      auxPaneWidth = 0;
      clearAuxPaneHostLayout();
    };
    const findNativeAuxPaneChrome = auxSplit => {
      const info = inspectAuxSplitState(auxSplit);
      const nativeAux = info.nativeAux;
      if (!nativeAux || typeof nativeAux.querySelector !== 'function') {
        return { ...info, tabBar: null, tabStrip: null, auxBody: null };
      }
      const tabBar = nativeAux.querySelector('.agy-layout-vars.border-b') || nativeAux.querySelector('[class*="border-b"]') || null;
      const tabStrip = tabBar?.querySelector?.('.overflow-x-auto') || tabBar || null;
      const auxBody = tabBar?.nextElementSibling || null;
      return { ...info, tabBar, tabStrip, auxBody };
    };
    const countNativeAuxTabs = tabStrip => {
      if (!tabStrip?.children) return 0;
      let count = 0;
      for (const child of tabStrip.children) {
        if (!child || child.dataset?.agyPowertoolsRoot) continue;
        const r = child.getBoundingClientRect?.();
        if (!r || r.width > 0 || child.textContent?.trim()) count += 1;
      }
      return count;
    };
    const safeQuery = (el, sel) => { try { return el?.querySelector?.(sel) || null; } catch { return null; } };
    const safeQueryAll = (el, sel) => { try { return typeof el?.querySelectorAll === 'function' ? [...el.querySelectorAll(sel)] : []; } catch { return []; } };
    const cancelAuxBrowserCheck = () => {
      auxBrowserCheckSeq++;
      auxBrowserCheckPending = false;
      if (auxBrowserCheckTimer) {
        try { clearTimeout(auxBrowserCheckTimer); } catch {}
        auxBrowserCheckTimer = null;
      }
    };
    const isAuxBrowserTabActive = auxBody => Boolean(safeQuery(auxBody, '[data-testid="browser-url-bar"]'));
    const AUX_CLOSE_ATTR_RE = /(?:^|[\s_-])close(?:$|[\s_-])/i;
    const AUX_CLOSE_LABEL_RE = /^\s*(?:close(?:\s+|$)|关闭|關閉)/i;
    const AUX_ACTION_ICON_TEXT_RE = /^(?:close|add|more_horiz|more_vert|menu|chevron_left|chevron_right|dock_to_right|dock_to_left|×|✕|✖|\+)$/i;
    const AUX_ACTION_LABEL_RE = /\b(?:new\s*tab|add\s*tab|open\s*new|more\s*actions?|toggle|split|collapse|expand)\b|新建标签|新建分頁|新增分頁|关闭面板|關閉面板/i;
    const AUX_BROWSER_TESTID_RE = /browser/i;
    const AUX_BROWSER_LABEL_RE = /\bbrowser\b|浏览器|瀏覽器|ブラウザ|브라우저|\bnavigateur\b|\bnavegador\b|браузер|\btaray[ıi]c[ıi]\b|เบราว์เซอร์/i;
    const AUX_BROWSER_EXACT_TEXT_RE = /^(?:browser|built-in browser|浏览器|内置浏览器|瀏覽器|內建瀏覽器|ブラウザ|브라우저|navigateur|navegador|браузер|trình\s+duyệt|taray[ıi]c[ıi]|เบราว์เซอร์|https?:\/\/\S+)$/i;
    const AUX_BROWSER_ICON_RE = /^(?:language|public|web|globe|captive_portal|travel_explore)$/i;
    const AUX_TAB_INACTIVE_CLASS_RE = /(?:^|\s)(?:text-muted-foreground|opacity-(?:50|60|65|70|75|80))(?=\s|$)/;
    const AUX_TAB_ACTIVE_CLASS_RE = /(?:^|\s)(?:bg-background|bg-card|bg-surface|bg-elevated|text-foreground|border-b-2|border-b-primary|active)(?=\s|$)/;
    const AUX_POWERTOOLS_TESTID_RE = /^agy-(?:ext-|powertools)/i;
    const isAuxPowertoolsTestId = testId => {
      const value = String(testId || '').trim();
      return value === 'agy-ext-aux-tab' || value === 'agy-ext-aux-pane' || AUX_POWERTOOLS_TESTID_RE.test(value);
    };
    const isAuxPowertoolsNode = el => {
      if (!el) return true;
      const isPowertoolsEl = node => {
        if (!node) return false;
        const testId = String(node.getAttribute?.('data-testid') || node.dataset?.testid || '');
        return Boolean(
          node.dataset?.agyPowertoolsRoot
          || node.getAttribute?.('data-agy-powertools-root')
          || isAuxPowertoolsTestId(testId)
        );
      };
      if (isPowertoolsEl(el)) return true;
      try {
        if (el.closest?.('[data-agy-powertools-root], [data-testid="agy-ext-aux-tab"]')) return true;
      } catch {}
      let cur = el.parentElement || null;
      for (let depth = 0; cur && depth < 32; depth++, cur = cur.parentElement || null) {
        if (isPowertoolsEl(cur)) return true;
      }
      return false;
    };
    const isAuxCloseOrActionEl = el => {
      if (!el) return true;
      const testId = String(el.getAttribute?.('data-testid') || el.dataset?.testid || '');
      const ariaLabel = String(el.getAttribute?.('aria-label') || '');
      const title = String(el.getAttribute?.('title') || el.getAttribute?.('data-pt-tip') || '');
      const cls = typeof el.className === 'string' ? el.className : '';
      const role = String(el.getAttribute?.('role') || '').toLowerCase();
      const text = String(el.textContent || '').trim();
      if (AUX_CLOSE_ATTR_RE.test(testId) || AUX_CLOSE_ATTR_RE.test(cls)) return true;
      if (role !== 'tab' && (AUX_CLOSE_LABEL_RE.test(ariaLabel) || AUX_CLOSE_LABEL_RE.test(title))) return true;
      if (role !== 'tab' && (AUX_ACTION_LABEL_RE.test(ariaLabel) || AUX_ACTION_LABEL_RE.test(title) || /new-tab|add-tab|toggle-aux|more-actions/i.test(testId))) return true;
      if (role !== 'tab' && text && AUX_ACTION_ICON_TEXT_RE.test(text)) return true;
      if (role !== 'tab' && safeQuery(el, 'svg.lucide-x, [data-icon="x"], [data-icon="close"]') && (!text || AUX_ACTION_ICON_TEXT_RE.test(text))) return true;
      return false;
    };
    const isMarkedActiveTab = el => {
      if (!el) return false;
      const check = node => {
        if (!node?.getAttribute) return false;
        if (node.getAttribute('aria-selected') === 'true') return true;
        if (node.getAttribute('data-state') === 'active') return true;
        if (node.getAttribute('data-active') === 'true' || node.getAttribute('data-active') === '1') return true;
        if (node.getAttribute('data-selected') === 'true' || node.getAttribute('data-selected') === '1') return true;
        const cur = node.getAttribute('aria-current');
        if (cur && cur !== 'false') return true;
        return false;
      };
      if (check(el)) return true;
      if (safeQuery(el, '[aria-selected="true"], [data-state="active"], [data-active="true"], [data-selected="true"], [aria-current]:not([aria-current="false"])')) return true;
      if (Array.isArray(el.children)) {
        for (const ch of el.children) { if (check(ch)) return true; }
      }
      return false;
    };
    const isStrongBrowserAuxTab = item => {
      if (!item) return false;
      const testId = String(item.getAttribute?.('data-testid') || item.dataset?.testid || '');
      if (AUX_BROWSER_TESTID_RE.test(testId)) return true;
      if (safeQuery(item, '[data-testid*="browser"]')) return true;
      if (Array.isArray(item.children)) {
        for (const ch of item.children) {
          const chTestId = String(ch?.getAttribute?.('data-testid') || ch?.dataset?.testid || '');
          if (AUX_BROWSER_TESTID_RE.test(chTestId)) return true;
        }
      }
      const ariaLabel = String(item.getAttribute?.('aria-label') || '');
      if (AUX_BROWSER_LABEL_RE.test(ariaLabel)) return true;
      const title = String(item.getAttribute?.('title') || item.getAttribute?.('data-pt-tip') || '').trim();
      if (title && AUX_BROWSER_EXACT_TEXT_RE.test(title)) return true;
      const cleanedText = String(item.textContent || '').trim().replace(/(?:\s*(?:close|×|✕|✖))+$/i, '').trim();
      if (cleanedText && AUX_BROWSER_EXACT_TEXT_RE.test(cleanedText)) return true;
      return false;
    };
    const isSoftBrowserAuxTab = item => {
      if (!item) return false;
      for (const icon of safeQueryAll(item, '.google-symbols, .material-symbols, .material-icons, [data-icon]')) {
        const iconText = String(icon.textContent || icon.getAttribute?.('data-icon') || '').trim();
        if (AUX_BROWSER_ICON_RE.test(iconText)) return true;
      }
      if (safeQuery(item, 'img[src^="http"], img[src^="data:"], img[alt*="favicon"]')) return true;
      return false;
    };
    const AUX_SIDECAR_TYPE_RE = /^(?:sidecar(?:[-_]?ui)?|sidecar_ui_aux_pane|plugin(?:[-_]?ui)?|webview|webcontents(?:view)?)$/i;
    const AUX_SIDECAR_BODY_TESTID_RE = /(?:sidecar[-_]?(?:ui|web|pane|view|panel|tab|frame|content|host|container|body|mount)|web[-_]?contents[-_]?view|native[-_]?webview|plugin[-_]?(?:ui|webview|pane|view|panel)|aux[-_]?sidecar)/i;
    const AUX_SIDECAR_TAB_TESTID_RE = /sidecar|plugin[-_]?(?:ui|tab|pane|view)|webview|webcontents/i;
    const AUX_SIDECAR_COMPONENT_RE = /Sidecar(?:Ui|UI|Web|Pane|View|Panel|Tab|Content|Host|Container|Browser)|WebContentsView|AuxSidecar|PluginWebview/i;
    const AUX_SIDECAR_LABEL_RE = /(?:^|[\s([:])(?:sidecar\s+(?:ui(?:\s+plugin)?|plugin|panel)|ui\s+plugin|plugin\s+panel)(?:$|[\s)\]:,-])|侧栏插件|侧边栏插件|插件面板|側欄外掛|側邊欄外掛/i;
    const AUX_SIDECAR_ICON_RE = /^(?:extension|puzzle|plug|sidecar|deployed_code)$/i;
    const AUX_SIDECAR_LUCIDE_CLASS_RE = /(?:^|\s)lucide-(?:puzzle|plug|blocks|toy-brick)(?=\s|$)/i;
    const AUX_SIDECAR_MATERIAL_ICON_CLASS_RE = /(?:^|\s)(?:google-symbols|material-symbols(?:-outlined|-rounded|-sharp)?|material-icons(?:-outlined|-round|-sharp|-two-tone)?)(?=\s|$)/i;
    const AUX_SIDECAR_BODY_ATTRS = ['data-sidecar-id', 'data-sidecar-ui', 'data-sidecar-view', 'data-webview-id', 'data-webcontents-id'];
    const AUX_SIDECAR_BODY_TYPE_ATTRS = ['data-pane-type', 'data-tab-type', 'data-view-type'];
    const AUX_SIDECAR_BODY_ATTR_SELECTORS = [
      ...AUX_SIDECAR_BODY_ATTRS.map(attr => `[${attr}]`),
      '[src^="sidecar://"]',
      '[data-src^="sidecar://"]',
      '[data-url^="sidecar://"]'
    ];
    const AUX_SIDECAR_BODY_TYPE_SELECTORS = AUX_SIDECAR_BODY_TYPE_ATTRS.map(attr => `[${attr}]`);
    const AUX_SIDECAR_BODY_TESTID_SELECTORS = [
      '[data-testid*="sidecar"]',
      '[data-testid*="plugin"]',
      '[data-testid*="webview"]',
      '[data-testid*="webcontents"]',
      '[data-testid*="web-contents"]'
    ];
    const AUX_SIDECAR_BODY_SELECTOR = [
      'webview',
      ...AUX_SIDECAR_BODY_ATTR_SELECTORS,
      ...AUX_SIDECAR_BODY_TYPE_SELECTORS,
      ...AUX_SIDECAR_BODY_TESTID_SELECTORS
    ].join(', ');
    const AUX_SIDECAR_BODY_MOCK_SELECTORS = [
      'webview',
      ...AUX_SIDECAR_BODY_ATTR_SELECTORS,
      ...AUX_SIDECAR_BODY_TYPE_SELECTORS,
      ...AUX_SIDECAR_BODY_TESTID_SELECTORS,
      '[data-testid]'
    ];
    const AUX_SIDECAR_TAB_ATTRS = ['data-sidecar-id', 'data-sidecar-ui', 'data-sidecar-view', 'data-plugin-id', 'data-webview-id', 'data-webcontents-id'];
    const AUX_SIDECAR_TAB_TYPE_ATTRS = ['data-tab-type', 'data-tab-kind', 'data-pane-type', 'data-view-type'];
    const AUX_SIDECAR_TAB_ATTR_SELECTORS = [
      ...AUX_SIDECAR_TAB_ATTRS.map(attr => `[${attr}]`),
      '[href^="sidecar://"]',
      '[data-href^="sidecar://"]',
      '[data-url^="sidecar://"]'
    ];
    const AUX_SIDECAR_TAB_TYPE_SELECTORS = AUX_SIDECAR_TAB_TYPE_ATTRS.map(attr => `[${attr}]`);
    const AUX_SIDECAR_TAB_TESTID_SELECTORS = [
      '[data-testid*="sidecar"]',
      '[data-testid*="plugin"]',
      '[data-testid*="webview"]',
      '[data-testid*="webcontents"]'
    ];
    const AUX_SIDECAR_TAB_SELECTOR = [
      ...AUX_SIDECAR_TAB_ATTR_SELECTORS,
      ...AUX_SIDECAR_TAB_TYPE_SELECTORS,
      ...AUX_SIDECAR_TAB_TESTID_SELECTORS
    ].join(', ');
    const AUX_SIDECAR_TAB_MOCK_SELECTORS = [
      ...AUX_SIDECAR_TAB_ATTR_SELECTORS,
      ...AUX_SIDECAR_TAB_TYPE_SELECTORS,
      ...AUX_SIDECAR_TAB_TESTID_SELECTORS,
      '[data-testid]'
    ];
    const AUX_SIDECAR_SOFT_ICON_SELECTORS = ['.google-symbols', '.material-symbols', '.material-icons', '[data-icon]'];
    const AUX_SIDECAR_SOFT_LUCIDE_SELECTORS = ['svg.lucide-puzzle', 'svg.lucide-plug', 'svg.lucide-blocks', 'svg.lucide-toy-brick'];
    const AUX_SIDECAR_SOFT_IMAGE_SELECTORS = ['img[src^="sidecar:"]', 'img[src^="antigravity:"]', 'img[alt*="plugin" i]', 'img[alt*="sidecar" i]'];
    const AUX_SIDECAR_SOFT_SELECTOR = [
      ...AUX_SIDECAR_SOFT_ICON_SELECTORS,
      ...AUX_SIDECAR_SOFT_LUCIDE_SELECTORS,
      ...AUX_SIDECAR_SOFT_IMAGE_SELECTORS
    ].join(', ');
    const AUX_SIDECAR_SOFT_MOCK_SELECTORS = [
      '.google-symbols, .material-symbols, .material-icons, [data-icon]',
      ...AUX_SIDECAR_SOFT_ICON_SELECTORS,
      'svg.lucide-puzzle, svg.lucide-plug, svg.lucide-blocks, svg.lucide-toy-brick',
      ...AUX_SIDECAR_SOFT_LUCIDE_SELECTORS,
      'img[src^="sidecar:"], img[src^="antigravity:"], img[alt*="plugin" i], img[alt*="sidecar" i]',
      ...AUX_SIDECAR_SOFT_IMAGE_SELECTORS
    ];
    const AUX_KNOWN_DOM_TESTID_RE = /^(?:(?:aux|native)(?:[-_]?(?:pane|panel))?[-_]?)?(?:tab[-_]?)?(?:overview|review|changes?|diff|files?|explorer|file[-_]?explorer|terminals?|preview|subagents?|side[-_]?questions?|artifacts?|plans?|outline|new(?:[-_]?tab)?)(?:[-_]?(?:tab|button|panel|view))?$/i;
    const AUX_KNOWN_DOM_LABEL_RE = /^(?:overview|review|code\s+review|changes?|diff|files?|file\s+explorer|explorer|files?\s+changed|modified\s+files|terminals?|preview|code\s+preview|subagents?|side\s+questions?|artifacts?|plans?|outline|new\s+tab|概览|概覽|预览|預覽|代码预览|程式碼預覽|审阅|审查|代码审查|審閱|審查|程式碼審查|更改|变更|變更|修改|已修改文件|已修改檔案|差异|差異|对比|比對|改动|改動|文件|檔案|资源管理器|資源管理器|檔案總管|文件资源管理器|文件檔案總管|终端|終端|終端機|子代理|子智能体|子智慧體|附加问题|附加問題|侧边问题|側邊問題|侧栏问题|側欄問題|侧边对话|側邊對話|产物|產物|工件|制品|製品|计划|計畫|計划|规划|規劃|大纲|大綱|纲要|綱要|新标签页|新標籤頁|新建标签页|新建標籤頁|新分页|新分頁|新增分頁|新标签|新標籤|概要|レビュー|変更|変更されたファイル|差分|ファイル|エクスプローラー|ファイルエクスプローラー|ターミナル|プレビュー|コードプレビュー|サブエージェント|サイド質問|アーティファクト|プラン|アウトライン|新しいタブ|개요|검토|변경|변경\s*사항|변경된\s*파일|수정된\s*파일|차이점|파일|파일\s*탐색기|탐색기|터미널|미리보기|코드\s*미리보기|서브에이전트|하위\s*에이전트|사이드\s*질문|아티팩트|계획|새\s*탭|übersicht|prüfung|änderungen|ändern|geänderte\s+dateien|unterschiede|dateien|datei-explorer|vorschau|code-vorschau|subagenten|nebenfragen?|artefakte?|pläne|gliederung|neuer\s+tab|aperçu|aperçu\s+du\s+code|révision|modifications?|changements?|fichiers(?:\s+modifiés)?|explorateur(?:\s+de\s+fichiers)?|terminaux|sous-agents?|questions?\s+annexes?|artefacts?|structure|nouvel\s+onglet|resumen|revisión|cambios?|diferencias?|archivos(?:\s+modificados)?|explorador(?:\s+de\s+archivos)?|terminales|vista\s+previa(?:\s+de\s+código)?|subagentes?|consultas?\s+laterales?|artefactos?|planes|esquema|nueva\s+pestaña|обзор|проверка|изменения|измен[ёе]нные\s+файлы|файлы|проводник|терминалы?|предпросмотр(?:\s+кода)?|субагенты?|побочны[ей]\s+вопросы?|артефакты?|планы?|структура|новая\s+вкладка|tổng\s+quan|đánh\s+giá|thay\s+đổi|file\s+đã\s+(?:thay\s+đổi|chỉnh\s+sửa)|tệp|trình\s+duyệt\s+file|trình\s+quản\s+lý\s+tệp|xem\s+trước(?:\s+code)?|câu\s+hỏi\s+phụ|tạo\s+phẩm|kế\s+hoạch|dàn\s+ý|tab\s+mới|visão\s+geral|revisão|alterações|mudanças|arquivos(?:\s+(?:alterados|modificados))?|explorador(?:\s+de\s+arquivos)?|terminais|prévia(?:\s+do\s+código)?|perguntas?\s+paralelas?|artefatos?|planos?|nova\s+aba|genel\s+bakış|[İi]nceleme|değişiklikler|değiştirilen\s+dosyalar|fark|dosyalar|dosya\s+gezgini|gezgin|terminaller|önizleme|kod\s+önizleme|alt\s+ajanlar|yan\s+sorular?|çıktılar|planlar|anahat|yeni\s+sekme|ภาพรวม|ตรวจสอบ|การเปลี่ยนแปลง|เปลี่ยน|ไฟล์(?:ที่เปลี่ยนแปลง|ที่แก้ไข)?|ตัวสำรวจไฟล์|เทอร์มินัล|ตัวอย่าง(?:โค้ด)?|เอเจนต์ย่อย|คำถามเสริม|อาร์ติแฟกต์|แผน|โครงร่าง|แท็บใหม่)(?:\s*\(?\d+\)?)?$/i;
    const getAuxAttr = (el, name) => {
      if (!el) return '';
      try {
        if (typeof el.getAttribute === 'function') {
          const value = el.getAttribute(name);
          if (value != null) return String(value);
        }
      } catch {}
      const camel = name.startsWith('data-') ? name.slice(5).replace(/-([a-z])/g, (_, char) => char.toUpperCase()) : name;
      try {
        const data = el.dataset;
        if (data && Object.prototype.hasOwnProperty.call(data, camel) && data[camel] != null) return String(data[camel]);
        if (data && Object.prototype.hasOwnProperty.call(data, name) && data[name] != null) return String(data[name]);
      } catch {}
      return '';
    };
    const hasAuxAttr = (el, name) => {
      if (!el) return false;
      try {
        if (typeof el.hasAttribute === 'function' && el.hasAttribute(name)) {
          return getAuxAttr(el, name).trim().toLowerCase() !== 'false';
        }
      } catch {}
      try {
        if (typeof el.getAttribute === 'function' && el.getAttribute(name) != null) {
          return getAuxAttr(el, name).trim().toLowerCase() !== 'false';
        }
      } catch {}
      const camel = name.startsWith('data-') ? name.slice(5).replace(/-([a-z])/g, (_, char) => char.toUpperCase()) : name;
      try {
        const data = el.dataset;
        if (data && Object.prototype.hasOwnProperty.call(data, camel)) {
          const value = data[camel];
          return value !== undefined && value !== null && value !== false && String(value).trim().toLowerCase() !== 'false';
        }
        if (data && Object.prototype.hasOwnProperty.call(data, name)) {
          const value = data[name];
          return value !== undefined && value !== null && value !== false && String(value).trim().toLowerCase() !== 'false';
        }
      } catch {}
      return false;
    };
    const getAuxTestId = el => getAuxAttr(el, 'data-testid');
    const isAuxSidecarTestId = (testId, re) => {
      const value = String(testId || '').trim();
      return Boolean(value) && !isAuxPowertoolsTestId(value) && re.test(value);
    };
    const isAuxNegativeSidecarNode = node => {
      const testId = String(getAuxTestId(node) || '').trim();
      return Boolean(testId) && (isAuxPowertoolsTestId(testId) || /sidecar[-_]?list[-_]?empty/i.test(testId));
    };
    const getAuxClassString = el => {
      if (!el) return '';
      const parts = [];
      try {
        if (typeof el.className === 'string') parts.push(el.className);
        else if (el.className && typeof el.className.baseVal === 'string') parts.push(el.className.baseVal);
      } catch {}
      try {
        const attr = typeof el.getAttribute === 'function' ? el.getAttribute('class') : null;
        if (attr) parts.push(String(attr));
      } catch {}
      try {
        const list = el.classList;
        if (list && typeof list === 'object') {
          if (typeof list.value === 'string') parts.push(list.value);
          else if (typeof list.length === 'number') {
            for (let i = 0; i < list.length; i++) parts.push(String(list[i] || ''));
          }
        }
      } catch {}
      return parts.join(' ').trim();
    };
    const getAuxTag = el => String(el?.tagName || el?.nodeName || el?.localName || '').toUpperCase();
    const AUX_HIDDEN_CLASS_RE = /(?:^|\s)hidden(?=\s|$)/;
    const AUX_DISPLAY_NONE_STYLE_RE = /(?:^|;)\s*display\s*:\s*none\b/i;
    const isAuxHiddenOrInactiveNode = node => {
      if (!node || typeof node !== 'object') return false;
      if (node.hidden === true || hasAuxAttr(node, 'hidden')) return true;
      if (getAuxAttr(node, 'aria-hidden').trim().toLowerCase() === 'true') return true;
      if (getAuxAttr(node, 'data-state').trim().toLowerCase() === 'inactive') return true;
      try {
        const display = String(node.style?.display || node.style?.getPropertyValue?.('display') || '').trim().toLowerCase();
        if (display === 'none') return true;
      } catch {}
      const styleAttr = getAuxAttr(node, 'style');
      if (styleAttr && AUX_DISPLAY_NONE_STYLE_RE.test(styleAttr)) return true;
      const cls = getAuxClassString(node);
      if (cls && AUX_HIDDEN_CLASS_RE.test(cls)) return true;
      return false;
    };
    const isAuxInHiddenSubtree = (node, stopAt = null) => {
      let cur = node;
      for (let depth = 0; cur && depth < 32; depth++) {
        if (isAuxHiddenOrInactiveNode(cur)) return true;
        if (cur === stopAt) break;
        cur = cur.parentElement || null;
      }
      return false;
    };
    const collectAuxDomNodes = (root, maxNodes = 64, opts = null) => {
      const out = [];
      if (!root || maxNodes <= 0) return out;
      const skipHidden = Boolean(opts?.skipHidden);
      const stack = [root];
      const seen = new Set();
      while (stack.length && out.length < maxNodes) {
        const node = stack.pop();
        if (!node) continue;
        if (node !== root && isAuxPowertoolsNode(node)) continue;
        if (skipHidden && isAuxHiddenOrInactiveNode(node)) continue;
        if (typeof node === 'object') {
          if (seen.has(node)) continue;
          seen.add(node);
        }
        out.push(node);
        if (node === root && isAuxPowertoolsNode(root)) continue;
        const children = node.children;
        if (children && typeof children.length === 'number') {
          for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
        }
      }
      return out;
    };
    const getAuxFiber = el => {
      if (!el) return null;
      try {
        if (typeof adapter?.fiber === 'function') return adapter.fiber(el) || null;
        if (typeof el === 'object') {
          const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
          return key ? el[key] || null : null;
        }
      } catch {}
      return null;
    };
    const getAuxFiberTypeName = fiber => {
      const type = fiber?.type;
      if (!type || typeof type === 'string') return '';
      const name = type.displayName || type.name || type.render?.displayName || type.render?.name || '';
      return typeof name === 'string' ? name : '';
    };
    const isAuxSidecarUrlValue = value => typeof value === 'string' && /^sidecar:\/\//i.test(value.trim());
    const isAuxSidecarTypeValue = value => typeof value === 'string' && AUX_SIDECAR_TYPE_RE.test(value.trim());
    const isAuxSidecarEntrypoint = value => typeof value === 'string' && /SIDECAR_UI/i.test(value);
    const propsObjectIndicatesSidecar = props => {
      if (!props || typeof props !== 'object' || Array.isArray(props)) return false;
      if (typeof props.sidecarId === 'string' && props.sidecarId.trim()) return true;
      if (typeof props.sidecar_id === 'string' && props.sidecar_id.trim()) return true;
      if (isAuxSidecarEntrypoint(props.entrypoint)) return true;
      for (const key of ['url', 'uri', 'src', 'href', 'dataUrl', 'dataSrc', 'dataHref', 'data-url', 'data-src', 'data-href']) {
        if (isAuxSidecarUrlValue(props[key])) return true;
      }
      for (const key of ['type', 'kind', 'tabType', 'paneType', 'viewType', 'tab_type', 'pane_type', 'view_type']) {
        if (isAuxSidecarTypeValue(props[key])) return true;
      }
      return false;
    };
    const fiberPropsIndicateSidecar = props => {
      if (!props || typeof props !== 'object' || Array.isArray(props)) return false;
      if (propsObjectIndicatesSidecar(props)) return true;
      for (const key of ['activeTab', 'selectedTab', 'currentTab']) {
        const value = props[key];
        if (value == null || Array.isArray(value)) continue;
        if (typeof value === 'string') {
          if (isAuxSidecarTypeValue(value) || isAuxSidecarUrlValue(value)) return true;
        } else if (typeof value === 'object' && propsObjectIndicatesSidecar(value)) {
          return true;
        }
      }
      for (const key of ['tab', 'pane', 'view', 'sidecar', 'config']) {
        const value = props[key];
        if (value == null || Array.isArray(value)) continue;
        if (typeof value === 'string') {
          if (isAuxSidecarTypeValue(value) || isAuxSidecarUrlValue(value)) return true;
        } else if (typeof value === 'object' && propsObjectIndicatesSidecar(value)) {
          return true;
        }
      }
      return false;
    };
    const getAuxFiberProps = fiber => (
      fiber?.memoizedProps && typeof fiber.memoizedProps === 'object' ? fiber.memoizedProps : fiber?.pendingProps
    );
    const fiberPropsIndicateHiddenOrInactive = props => {
      if (!props || typeof props !== 'object' || Array.isArray(props)) return false;
      if (props.hidden === true || props.hidden === '' || props.hidden === 'hidden') return true;
      const ariaHidden = props['aria-hidden'];
      if (ariaHidden === true || String(ariaHidden || '').trim().toLowerCase() === 'true') return true;
      const dataState = props['data-state'];
      if (typeof dataState === 'string' && dataState.trim().toLowerCase() === 'inactive') return true;
      const display = props.style?.display;
      if (typeof display === 'string' && display.trim().toLowerCase() === 'none') return true;
      const cls = typeof props.className === 'string' ? props.className : '';
      if (cls && AUX_HIDDEN_CLASS_RE.test(cls)) return true;
      return false;
    };
    const fiberIndicatesSidecar = fiber => {
      if (!fiber || typeof fiber !== 'object') return false;
      const name = getAuxFiberTypeName(fiber);
      if (name && AUX_SIDECAR_COMPONENT_RE.test(name)) return true;
      return fiberPropsIndicateSidecar(getAuxFiberProps(fiber));
    };
    const fiberSubtreeIndicatesSidecar = (startFiber, maxNodes = 64) => {
      if (!startFiber || typeof startFiber !== 'object' || maxNodes <= 0) return false;
      const stack = startFiber.child ? [startFiber.child] : [];
      const seen = new Set();
      let visited = 0;
      while (stack.length && visited < maxNodes) {
        const fiber = stack.pop();
        if (!fiber || typeof fiber !== 'object' || seen.has(fiber)) continue;
        seen.add(fiber);
        visited++;
        const stateNode = fiber.stateNode;
        const props = getAuxFiberProps(fiber);
        const skipSubtree = Boolean(
          (stateNode && typeof stateNode === 'object' && (isAuxPowertoolsNode(stateNode) || isAuxHiddenOrInactiveNode(stateNode)))
          || fiberPropsIndicateHiddenOrInactive(props)
        );
        if (!skipSubtree && !Array.isArray(props?.tabs) && fiberIndicatesSidecar(fiber)) return true;
        if (fiber.sibling) stack.push(fiber.sibling);
        if (!skipSubtree && fiber.child) stack.push(fiber.child);
      }
      return false;
    };
    const fiberShallowChildrenIndicateSidecar = rootFiber => {
      if (!rootFiber || typeof rootFiber !== 'object' || !rootFiber.child) return false;
      const stack = [[rootFiber.child, 0]];
      const seen = new Set();
      let visited = 0;
      while (stack.length && visited < 24) {
        const [fiber, depth] = stack.pop();
        if (!fiber || typeof fiber !== 'object' || seen.has(fiber)) continue;
        seen.add(fiber);
        visited++;
        const stateNode = fiber.stateNode;
        const skipSubtree = Boolean(stateNode && typeof stateNode === 'object' && isAuxPowertoolsNode(stateNode));
        const props = getAuxFiberProps(fiber);
        if (!skipSubtree && !Array.isArray(props?.tabs) && fiberIndicatesSidecar(fiber)) return true;
        if (fiber.sibling) stack.push([fiber.sibling, depth]);
        if (!skipSubtree && fiber.child && depth < 2) stack.push([fiber.child, depth + 1]);
      }
      return false;
    };
    const nodeIndicatesAuxSidecarBody = (node, stopAt = null) => {
      if (!node || isAuxPowertoolsNode(node) || isAuxNegativeSidecarNode(node) || isAuxInHiddenSubtree(node, stopAt)) return false;
      if (getAuxTag(node) === 'WEBVIEW') return true;
      for (const attr of AUX_SIDECAR_BODY_ATTRS) {
        if (hasAuxAttr(node, attr)) return true;
      }
      if (isAuxSidecarUrlValue(getAuxAttr(node, 'src')) || isAuxSidecarUrlValue(getAuxAttr(node, 'data-src')) || isAuxSidecarUrlValue(getAuxAttr(node, 'data-url')) || isAuxSidecarUrlValue(node.src) || isAuxSidecarUrlValue(node.href)) return true;
      const testId = getAuxTestId(node);
      if (isAuxSidecarTestId(testId, AUX_SIDECAR_BODY_TESTID_RE)) return true;
      for (const attr of AUX_SIDECAR_BODY_TYPE_ATTRS) {
        const value = getAuxAttr(node, attr);
        if (value && AUX_SIDECAR_TYPE_RE.test(value.trim())) return true;
      }
      return false;
    };
    const isAuxSidecarBody = auxBody => {
      if (!auxBody || isAuxPowertoolsNode(auxBody) || isAuxHiddenOrInactiveNode(auxBody)) return false;
      const isRealDom = typeof auxBody.matches === 'function';
      let nodes = null;
      if (isRealDom) {
        let matchedSelf = false;
        try { matchedSelf = Boolean(auxBody.matches(AUX_SIDECAR_BODY_SELECTOR)); } catch {}
        if (matchedSelf && nodeIndicatesAuxSidecarBody(auxBody, auxBody)) return true;
        for (const node of safeQueryAll(auxBody, AUX_SIDECAR_BODY_SELECTOR)) {
          if (nodeIndicatesAuxSidecarBody(node, auxBody)) return true;
        }
      } else {
        nodes = collectAuxDomNodes(auxBody, 96, { skipHidden: true });
        for (const node of nodes) {
          if (nodeIndicatesAuxSidecarBody(node, auxBody)) return true;
        }
        for (const selector of AUX_SIDECAR_BODY_MOCK_SELECTORS) {
          if (nodeIndicatesAuxSidecarBody(safeQuery(auxBody, selector), auxBody)) return true;
          for (const node of safeQueryAll(auxBody, selector)) {
            if (nodeIndicatesAuxSidecarBody(node, auxBody)) return true;
          }
        }
      }
      const auxBodyFiber = getAuxFiber(auxBody);
      const seenFibers = new Set();
      if (auxBodyFiber) {
        const auxBodyProps = getAuxFiberProps(auxBodyFiber);
        if (fiberPropsIndicateHiddenOrInactive(auxBodyProps)) return false;
        seenFibers.add(auxBodyFiber);
        if (!Array.isArray(auxBodyProps?.tabs) && fiberIndicatesSidecar(auxBodyFiber)) return true;
        if (fiberSubtreeIndicatesSidecar(auxBodyFiber, 64)) return true;
      }
      const allowChildFiberSubtreeWalk = !auxBodyFiber || !auxBodyFiber.child;
      let childCandidates;
      if (nodes) {
        childCandidates = nodes;
      } else if (allowChildFiberSubtreeWalk) {
        childCandidates = collectAuxDomNodes(auxBody, 32, { skipHidden: true });
      } else {
        childCandidates = auxBody.children && typeof auxBody.children.length === 'number' ? auxBody.children : [];
      }
      let childFiberChecks = 0;
      for (const node of childCandidates) {
        if (!node || node === auxBody || isAuxPowertoolsNode(node) || isAuxHiddenOrInactiveNode(node)) continue;
        if (childFiberChecks >= 32) break;
        const fiber = getAuxFiber(node);
        if (!fiber || seenFibers.has(fiber)) continue;
        seenFibers.add(fiber);
        childFiberChecks++;
        const fiberProps = getAuxFiberProps(fiber);
        if (fiberPropsIndicateHiddenOrInactive(fiberProps)) continue;
        if (!Array.isArray(fiberProps?.tabs) && fiberIndicatesSidecar(fiber)) return true;
        if (allowChildFiberSubtreeWalk && fiberSubtreeIndicatesSidecar(fiber, 16)) return true;
      }
      return false;
    };
    const normalizeAuxTabLabel = raw => String(raw || '').trim().replace(/(?:\s*(?:close|×|✕|✖))+$/i, '').trim();
    const nodeIsStrongSidecarAuxTab = node => {
      if (!node || isAuxPowertoolsNode(node) || isAuxNegativeSidecarNode(node)) return false;
      for (const attr of AUX_SIDECAR_TAB_ATTRS) {
        if (hasAuxAttr(node, attr)) return true;
      }
      if (isAuxSidecarTestId(getAuxTestId(node), AUX_SIDECAR_TAB_TESTID_RE)) return true;
      for (const attr of AUX_SIDECAR_TAB_TYPE_ATTRS) {
        const value = getAuxAttr(node, attr);
        if (value && AUX_SIDECAR_TYPE_RE.test(value.trim())) return true;
      }
      for (const attr of ['href', 'data-href', 'data-url']) {
        if (isAuxSidecarUrlValue(getAuxAttr(node, attr))) return true;
      }
      if (isAuxSidecarUrlValue(node.href)) return true;
      for (const attr of ['aria-label', 'title', 'data-pt-tip']) {
        const value = getAuxAttr(node, attr);
        if (value && AUX_SIDECAR_LABEL_RE.test(value)) return true;
      }
      if (AUX_SIDECAR_LABEL_RE.test(normalizeAuxTabLabel(node.textContent))) return true;
      return false;
    };
    const isStrongSidecarAuxTab = item => {
      if (!item || isAuxPowertoolsNode(item)) return false;
      const nodes = collectAuxDomNodes(item, 64);
      for (const node of nodes) {
        if (nodeIsStrongSidecarAuxTab(node)) return true;
      }
      if (typeof item.matches === 'function') {
        if (nodes.length >= 64) {
          for (const node of safeQueryAll(item, AUX_SIDECAR_TAB_SELECTOR)) {
            if (nodeIsStrongSidecarAuxTab(node)) return true;
          }
        }
      } else {
        for (const selector of AUX_SIDECAR_TAB_MOCK_SELECTORS) {
          if (nodeIsStrongSidecarAuxTab(safeQuery(item, selector))) return true;
          for (const node of safeQueryAll(item, selector)) {
            if (nodeIsStrongSidecarAuxTab(node)) return true;
          }
        }
      }
      const rootFiber = getAuxFiber(item);
      if (rootFiber) {
        let current = rootFiber;
        for (let hop = 0; current && hop <= 3; hop++) {
          const props = getAuxFiberProps(current);
          if (Array.isArray(props?.tabs)) break;
          if (fiberIndicatesSidecar(current)) return true;
          current = current.return;
        }
        if (fiberShallowChildrenIndicateSidecar(rootFiber)) return true;
      }
      return false;
    };
    const isAuxKnownDomLabel = raw => {
      const text = normalizeAuxTabLabel(raw);
      if (!text) return false;
      if (AUX_KNOWN_DOM_LABEL_RE.test(text)) return true;
      const stripped = text.replace(/\s+(?:tab|panel)$/i, '').replace(/(?:标签页|標籤頁|分頁|分页|面板)$/, '').trim();
      return stripped !== text && AUX_KNOWN_DOM_LABEL_RE.test(stripped);
    };
    const isKnownDomNativeAuxTab = item => {
      if (!item || isAuxPowertoolsNode(item)) return false;
      for (const node of collectAuxDomNodes(item, 24)) {
        if (isAuxPowertoolsNode(node)) continue;
        const testId = getAuxTestId(node);
        if (testId && AUX_KNOWN_DOM_TESTID_RE.test(testId.trim())) return true;
        for (const raw of [normalizeAuxTabLabel(node.textContent), getAuxAttr(node, 'aria-label'), getAuxAttr(node, 'title'), getAuxAttr(node, 'data-pt-tip')]) {
          if (isAuxKnownDomLabel(raw)) return true;
        }
      }
      return false;
    };
    const auxIconNodeMatchesSidecar = node => {
      if (!node || isAuxPowertoolsNode(node)) return false;
      for (const raw of [node.textContent, getAuxAttr(node, 'data-icon'), node['data-icon'], node.icon]) {
        const value = String(raw || '').trim();
        if (value && AUX_SIDECAR_ICON_RE.test(value)) return true;
      }
      return false;
    };
    const nodeIsSoftSidecarAuxTab = node => {
      if (!node || isAuxPowertoolsNode(node)) return false;
      const tag = getAuxTag(node);
      const cls = getAuxClassString(node);
      if (hasAuxAttr(node, 'data-icon') || AUX_SIDECAR_MATERIAL_ICON_CLASS_RE.test(cls)) {
        if (auxIconNodeMatchesSidecar(node)) return true;
      }
      if (tag === 'SVG' && AUX_SIDECAR_LUCIDE_CLASS_RE.test(cls)) return true;
      if (tag === 'IMG') {
        const src = String(getAuxAttr(node, 'src') || node.src || '').trim();
        const alt = String(getAuxAttr(node, 'alt') || node.alt || '');
        if (/^(?:sidecar|antigravity):/i.test(src)) return true;
        if (/(?:plugin|sidecar)/i.test(alt)) return true;
      }
      return false;
    };
    const isSoftSidecarAuxTab = item => {
      if (!item || isAuxPowertoolsNode(item)) return false;
      if (isKnownDomNativeAuxTab(item)) return false;
      const nodes = collectAuxDomNodes(item, 48);
      for (const node of nodes) {
        if (nodeIsSoftSidecarAuxTab(node)) return true;
      }
      if (typeof item.matches === 'function') {
        if (nodes.length >= 48) {
          for (const node of safeQueryAll(item, AUX_SIDECAR_SOFT_SELECTOR)) {
            if (nodeIsSoftSidecarAuxTab(node)) return true;
          }
        }
      } else {
        for (const selector of AUX_SIDECAR_SOFT_MOCK_SELECTORS) {
          if (nodeIsSoftSidecarAuxTab(safeQuery(item, selector))) return true;
          for (const node of safeQueryAll(item, selector)) {
            if (nodeIsSoftSidecarAuxTab(node)) return true;
          }
        }
      }
      return false;
    };
    const collectNativeAuxTabItems = tabStrip => {
      if (!tabStrip?.children) return [];
      const items = [];
      for (const child of tabStrip.children) {
        if (!child || isAuxPowertoolsNode(child)) continue;
        const nestedTabs = child.getAttribute?.('role') !== 'tab'
          ? safeQueryAll(child, '[role="tab"]').filter(el => el && !isAuxPowertoolsNode(el))
          : [];
        if (nestedTabs.length >= 2) {
          for (const tab of nestedTabs) items.push(tab);
          continue;
        }
        items.push(child);
      }
      return items;
    };
    const resolveAuxTabClickTarget = item => {
      if (!item || isAuxPowertoolsNode(item) || isAuxCloseOrActionEl(item)) return null;
      const tag = String(item.tagName || '').toUpperCase();
      const role = String(item.getAttribute?.('role') || '').toLowerCase();
      if (tag === 'BUTTON' || tag === 'A' || role === 'tab') {
        return typeof item.click === 'function' ? item : null;
      }
      const descendants = typeof item.querySelectorAll === 'function'
        ? safeQueryAll(item, '[role="tab"], button, a, [tabindex]')
        : (Array.isArray(item.children) ? [...item.children] : []);
      for (const desc of descendants) {
        if (!desc || isAuxPowertoolsNode(desc) || isAuxCloseOrActionEl(desc)) continue;
        const dTag = String(desc.tagName || '').toUpperCase();
        const dRole = String(desc.getAttribute?.('role') || '').toLowerCase();
        const dText = String(desc.textContent || '').trim();
        const dLabel = String(desc.getAttribute?.('aria-label') || desc.getAttribute?.('title') || '').trim();
        const hasTabIndex = Boolean(desc.hasAttribute?.('tabindex') || (typeof desc.tabIndex === 'number' && desc.tabIndex >= 0));
        if (!(dTag === 'BUTTON' || dTag === 'A' || dRole === 'tab' || hasTabIndex)) continue;
        if (dRole !== 'tab' && !dText && !dLabel) continue;
        if (typeof desc.click === 'function') return desc;
      }
      return typeof item.click === 'function' ? item : null;
    };
    const findActiveNativeAuxTab = tabStrip => {
      const items = collectNativeAuxTabItems(tabStrip);
      const candidateItems = [];
      for (const item of items) {
        if (!item || isAuxPowertoolsNode(item) || isAuxCloseOrActionEl(item)) continue;
        candidateItems.push(item);
      }
      if (!candidateItems.length) return null;
      for (const item of candidateItems) {
        if (!isMarkedActiveTab(item)) continue;
        const text = String(item.textContent || '').trim();
        if (text || !isAuxHiddenOrInactiveNode(item)) return item;
      }
      const validTabs = [];
      for (const item of candidateItems) {
        const text = String(item.textContent || '').trim();
        if (!text) {
          const r = item.getBoundingClientRect?.();
          if (r && r.width <= 0) continue;
        }
        validTabs.push(item);
      }
      if (!validTabs.length) return null;
      if (validTabs.length === 1) return validTabs[0];
      const classActive = validTabs.filter(item => {
        const target = resolveAuxTabClickTarget(item) || item;
        const cls = `${typeof item.className === 'string' ? item.className : ''} ${typeof target?.className === 'string' ? target.className : ''}`;
        return !AUX_TAB_INACTIVE_CLASS_RE.test(cls) && AUX_TAB_ACTIVE_CLASS_RE.test(cls);
      });
      return classActive.length === 1 ? classActive[0] : null;
    };
    const isAuxSidecarTabActive = (auxBody, tabStrip) => {
      if (isAuxSidecarBody(auxBody)) return true;
      const activeTab = findActiveNativeAuxTab(tabStrip);
      if (!activeTab) return false;
      return isStrongSidecarAuxTab(activeTab) || isSoftSidecarAuxTab(activeTab);
    };
    const isAuxNativeViewTabActive = (auxBody, tabStrip) => (
      isAuxBrowserTabActive(auxBody) || isAuxSidecarTabActive(auxBody, tabStrip)
    );
    const findAuxNonBrowserSiblingTabs = tabStrip => {
      const items = collectNativeAuxTabItems(tabStrip);
      const validTabs = [];
      for (const item of items) {
        if (!item || isAuxPowertoolsNode(item) || isAuxCloseOrActionEl(item)) continue;
        const text = String(item.textContent || '').trim();
        if (!text) {
          const r = item.getBoundingClientRect?.();
          if (r && r.width <= 0) continue;
        }
        const target = resolveAuxTabClickTarget(item);
        if (!target) continue;
        validTabs.push({ item, target });
      }
      if (validTabs.length <= 1) return [];
      const anyExplicitActive = validTabs.some(t => isMarkedActiveTab(t.item));
      const candidates = [];
      for (const entry of validTabs) {
        if (isMarkedActiveTab(entry.item)) continue;
        if (isStrongBrowserAuxTab(entry.item) || isSoftBrowserAuxTab(entry.item)) continue;
        if (isStrongSidecarAuxTab(entry.item) || isSoftSidecarAuxTab(entry.item)) continue;
        const cls = `${typeof entry.item.className === 'string' ? entry.item.className : ''} ${typeof entry.target.className === 'string' ? entry.target.className : ''}`;
        const looksInactive = AUX_TAB_INACTIVE_CLASS_RE.test(cls);
        const looksActive = !looksInactive && AUX_TAB_ACTIVE_CLASS_RE.test(cls);
        const knownDom = isKnownDomNativeAuxTab(entry.item);
        let score;
        if (anyExplicitActive) score = knownDom ? -2 : 0;
        else if (looksActive) score = 2;
        else score = (looksInactive ? -1 : 0) - (knownDom ? 2 : 0);
        candidates.push({ ...entry, score });
      }
      candidates.sort((a, b) => a.score - b.score);
      return candidates.slice(0, 3).map(c => c.target);
    };
    const clickAuxTabSuppressed = target => {
      if (!target || typeof target.click !== 'function') return false;
      suppressAuxTabDeactivate = true;
      try {
        target.click();
        return true;
      } catch {
        return false;
      } finally {
        suppressAuxTabDeactivate = false;
      }
    };
    const attachAuxTabListeners = (tabBar, tabStrip) => {
      if (auxTabBarEl !== tabBar) {
        if (auxTabBarCleanup) { try { auxTabBarCleanup(); } catch {} auxTabBarCleanup = null; }
        auxTabBarEl = tabBar || null;
        if (tabBar && typeof tabBar.addEventListener === 'function') {
          const onBarClick = event => {
            if (suppressAuxTabDeactivate || !auxSubagentSelected) return;
            const target = event?.target;
            if (target?.closest?.('[data-testid="agy-ext-aux-tab"], [data-agy-powertools-root="ext-aux-tab"]')) return;
            // User clicked a native tab or the native '+' new-tab button -> show native tab, keep our tab pill!
            cancelAuxBrowserCheck();
            auxBrowserActivationMode = '';
            auxSubagentSelected = false;
            if (auxSubagentConvId && activeAuxSubagentId) {
              rememberAuxSubagentForConv(auxSubagentConvId, { sessionId: activeAuxSubagentId, selected: false, role: auxSubagentRole, status: auxSubagentStatus, closedByUser: false });
            }
            mount();
            emit();
          };
          tabBar.addEventListener('click', onBarClick, true);
          auxTabBarCleanup = () => { tabBar.removeEventListener('click', onBarClick, true); };
        }
      }
      auxTabStripEl = tabStrip || null;
      if (!auxOverviewCleanup && typeof document?.addEventListener === 'function') {
        const onDocClick = event => {
          if (suppressAuxTabDeactivate || !auxSubagentSelected) return;
          const target = event?.target;
          if (!target?.closest) return;
          if (target.closest('[data-testid="agy-external-overview-panel"]')) return;
          // Clicking native Overview items (Review/Files/Terminal/Plugins) or native subagent rows switches aux pane to native content
          if (target.closest('[data-testid^="overview-panel-row-"], [data-testid="subagent-group-collapsible"] button, [data-testid="overview-panel"] a')) {
            cancelAuxBrowserCheck();
            auxBrowserActivationMode = '';
            auxSubagentSelected = false;
            if (auxSubagentConvId && activeAuxSubagentId) {
              rememberAuxSubagentForConv(auxSubagentConvId, { sessionId: activeAuxSubagentId, selected: false, role: auxSubagentRole, status: auxSubagentStatus, closedByUser: false });
            }
            mount();
            emit();
          }
        };
        document.addEventListener('click', onDocClick, true);
        auxOverviewCleanup = () => { document.removeEventListener('click', onDocClick, true); };
      }
    };
    const inspectAuxSplitState = auxSplit => {
      const splitRect = auxSplit?.getBoundingClientRect?.();
      const splitW = splitRect && Number.isFinite(splitRect.width) && splitRect.width > 0
        ? splitRect.width
        : (Number(auxSplit?.clientWidth) || globalThis.innerWidth || document?.documentElement?.clientWidth || 1280);
      const nativeChildren = [...(auxSplit?.children || [])].filter(el => el && !el.dataset?.agyPowertoolsRoot);
      const nativeAux = nativeChildren[2] || null;
      let nativeAuxWidth = 0;
      if (nativeAux) {
        const cs = typeof getComputedStyle === 'function' ? (() => { try { return getComputedStyle(nativeAux); } catch { return null; } })() : null;
        const hidden = Boolean(cs && (cs.display === 'none' || cs.visibility === 'hidden'));
        if (!hidden) {
          const r = nativeAux.getBoundingClientRect?.();
          const rawW = r && Number.isFinite(r.width) ? r.width : (Number(nativeAux.offsetWidth) || Number(nativeAux.clientWidth) || 0);
          if (rawW > 4) {
            nativeAuxWidth = splitRect && Number.isFinite(splitRect.right) && r && Number.isFinite(r.left) && splitRect.right - r.left > 4
              ? Math.round(splitRect.right - r.left)
              : Math.round(rawW);
          }
        }
      }
      return { splitW, nativeAux, nativeAuxOpen: nativeAuxWidth > 4, nativeAuxWidth };
    };
    const applyAuxPaneLayout = (host, mountEl, isAuxSplit) => {
      if (!host || !mountEl) return;
      if (auxPaneHostEl && auxPaneHostEl !== host) clearAuxPaneHostLayout();
      auxPaneHostEl = host;
      const info = isAuxSplit
        ? inspectAuxSplitState(host)
        : {
            splitW: globalThis.innerWidth || document?.documentElement?.clientWidth || 1280,
            nativeAux: null,
            nativeAuxOpen: false,
            nativeAuxWidth: 0
          };
      auxPaneNativeWidth = info.nativeAuxOpen ? info.nativeAuxWidth : 0;
      const mode = isAuxSplit ? (info.nativeAuxOpen ? 'overlay-aux' : 'split') : 'fallback';
      const preferredW = auxPaneWidth > 0 ? clampExtAuxWidth(auxPaneWidth, info.splitW) : readExtAuxWidth(info.splitW);
      const widthPx = mode === 'overlay-aux'
        ? Math.max(240, Math.min(info.nativeAuxWidth, Math.round(info.splitW)))
        : preferredW;
      if (isAuxSplit && host.getAttribute?.('data-agy-ext-aux-open') !== mode) host.setAttribute?.('data-agy-ext-aux-open', mode);
      if (mountEl.dataset && mountEl.dataset.auxMode !== mode) mountEl.dataset.auxMode = mode;
      if (mountEl.getAttribute?.('data-aux-mode') !== mode) mountEl.setAttribute?.('data-aux-mode', mode);
      const nextFlex = mode === 'split' ? `0 0 ${widthPx}px` : '';
      const nextWidthStr = `${widthPx}px`;
      if (mountEl.style) {
        if (mountEl.style.flex !== nextFlex) mountEl.style.flex = nextFlex;
        if (mountEl.style.width !== nextWidthStr) mountEl.style.width = nextWidthStr;
      }
      if (host.style?.getPropertyValue?.('--pt-ext-aux-w') !== nextWidthStr) {
        host.style?.setProperty?.('--pt-ext-aux-w', nextWidthStr);
      }
      if (isAuxSplit && typeof globalThis.ResizeObserver === 'function' && !auxPaneResizeObserver) {
        try {
          auxPaneResizeObserver = new globalThis.ResizeObserver(() => {
            if (disposed || !activeAuxSubagentId) return;
            const current = roots.get('ext-aux-pane');
            if (current?.mount?.isConnected && auxPaneHostEl?.isConnected) {
              applyAuxPaneLayout(auxPaneHostEl, current.mount, true);
            }
          });
          auxPaneResizeObserver.observe(host);
          if (info.nativeAux) auxPaneResizeObserver.observe(info.nativeAux);
        } catch {
          auxPaneResizeObserver = null;
        }
      }
    };
    const getAuxPaneWidth = () => {
      const entry = roots.get('ext-aux-pane');
      const rect = entry?.mount?.getBoundingClientRect?.();
      if (rect && Number.isFinite(rect.width) && rect.width > 0) return Math.round(rect.width);
      const inlineW = parseFloat(entry?.mount?.style?.width || '');
      if (Number.isFinite(inlineW) && inlineW > 0) return Math.round(inlineW);
      const hostRect = auxPaneHostEl?.getBoundingClientRect?.();
      const splitW = hostRect && Number.isFinite(hostRect.width) && hostRect.width > 0
        ? hostRect.width
        : (globalThis.innerWidth || document?.documentElement?.clientWidth || 1280);
      return auxPaneWidth > 0 ? clampExtAuxWidth(auxPaneWidth, splitW) : readExtAuxWidth(splitW);
    };
    const setAuxPaneWidth = (nextWidth, { persist = false } = {}) => {
      const host = auxPaneHostEl || document.querySelector('[data-testid="aux-pane-split"]');
      const hostRect = host?.getBoundingClientRect?.();
      const splitW = hostRect && Number.isFinite(hostRect.width) && hostRect.width > 0
        ? hostRect.width
        : (globalThis.innerWidth || document?.documentElement?.clientWidth || 1280);
      const reset = nextWidth === 0 || nextWidth === null;
      let clamped = reset ? clampExtAuxWidth(NaN, splitW) : clampExtAuxWidth(nextWidth, splitW);
      const entry = roots.get('ext-aux-pane');
      const mode = entry?.mount?.dataset?.auxMode || 'split';
      if (mode === 'overlay-aux' && auxPaneNativeWidth > 4) {
        clamped = Math.max(240, Math.min(clamped, auxPaneNativeWidth));
      }
      auxPaneWidth = reset ? 0 : clamped;
      if (persist) writeExtAuxWidth(reset ? 0 : clamped);
      if (entry?.mount?.style) {
        if (mode === 'split') entry.mount.style.flex = `0 0 ${clamped}px`;
        entry.mount.style.width = `${clamped}px`;
      }
      host?.style?.setProperty?.('--pt-ext-aux-w', `${clamped}px`);
      return clamped;
    };
    const clearActiveAuxState = ({ unmount = true } = {}) => {
      cancelAuxBrowserCheck();
      suppressAuxTabDeactivate = false;
      auxBrowserActivationMode = '';
      activeAuxSubagentId = '';
      auxSubagentSelected = false;
      auxSubagentConvId = '';
      auxSubagentRole = '';
      auxSubagentStatus = 'completed';
      auxOpenedNativePane = false;
      auxSawNativeOpen = false;
      if (auxOpenRetryTimer) { try { clearTimeout(auxOpenRetryTimer); } catch {} auxOpenRetryTimer = null; }
      if (unmount) unmountAuxSubagentPane();
    };
    const ensureNativeAuxPaneOpen = () => {
      const auxSplit = document.querySelector('[data-testid="aux-pane-split"]');
      if (!auxSplit) return;
      const chrome = findNativeAuxPaneChrome(auxSplit);
      if (!chrome.nativeAuxOpen && chrome.nativeAux) {
        const toggleBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
        if (toggleBtn && typeof toggleBtn.click === 'function') {
          auxOpenedNativePane = true;
          auxSawNativeOpen = false;
          try { toggleBtn.click(); } catch {}
          if (auxOpenRetryTimer) { try { clearTimeout(auxOpenRetryTimer); } catch {} }
          auxOpenRetryTimer = setTimeout(() => {
            auxOpenRetryTimer = null;
            if (!disposed && activeAuxSubagentId) { mount(); emit(); }
          }, 90);
        }
      }
    };
    const syncCurrentAuxMemory = () => {
      const cid = auxSubagentConvId || currentId();
      if (cid && activeAuxSubagentId) {
        rememberAuxSubagentForConv(cid, {
          sessionId: activeAuxSubagentId,
          selected: auxSubagentSelected,
          role: auxSubagentRole,
          status: auxSubagentStatus,
          closedByUser: false
        });
      }
    };
    const syncAuxSubagentForConversation = curConvRaw => {
      if (disposed || location.pathname === '/powertools' || !options.enabled || !options.externalSubagents) return false;
      const curConv = String(curConvRaw || '').trim();
      const prevConv = lastAuxConvId || auxSubagentConvId || '';
      if (curConv === prevConv) {
        if (activeAuxSubagentId && auxSubagentConvId && auxSubagentConvId !== curConv) {
          clearActiveAuxState({ unmount: true });
          return true;
        }
        return false;
      }
      const wasDockOpen = Boolean(activeAuxSubagentId);
      const wasDockSelected = Boolean(auxSubagentSelected);
      if (prevConv && activeAuxSubagentId && (!auxSubagentConvId || auxSubagentConvId === prevConv)) {
        rememberAuxSubagentForConv(prevConv, {
          sessionId: activeAuxSubagentId,
          selected: auxSubagentSelected,
          role: auxSubagentRole,
          status: auxSubagentStatus,
          closedByUser: false
        });
      }
      lastAuxConvId = curConv;
      const switchSeq = ++auxConvSwitchSeq;
      clearActiveAuxState({ unmount: true });
      if (!curConv) return true;
      const saved = auxSubagentByConv.get(curConv);
      if (saved?.closedByUser === true) return true;

      const pickFirstScopedWorker = snap => {
        const scoped = filterWorkersForConv(snap, curConv);
        return scoped.active[0] || scoped.recent[0] || null;
      };
      const activateForConv = (sid, { selected = true, role = '', status = 'completed' } = {}) => {
        if (!sid) return;
        cancelAuxBrowserCheck();
        activeAuxSubagentId = sid;
        auxSubagentSelected = Boolean(selected);
        auxBrowserActivationMode = auxSubagentSelected ? 'passive' : '';
        auxSubagentConvId = curConv;
        auxSubagentRole = String(role || '').trim();
        auxSubagentStatus = String(status || 'completed').trim() || 'completed';
        rememberAuxSubagentForConv(curConv, {
          sessionId: sid,
          selected: auxSubagentSelected,
          role: auxSubagentRole,
          status: auxSubagentStatus,
          closedByUser: false
        });
        if (auxSubagentSelected) ensureNativeAuxPaneOpen();
      };

      if (saved?.sessionId) {
        activateForConv(saved.sessionId, {
          selected: saved.selected !== false,
          role: saved.role || '',
          status: saved.status || 'completed'
        });
        void request('external.workers.status', { conversationId: curConv, includeUnscoped: true }, 10000).then(res => {
          if (disposed || !res?.ok || (!Array.isArray(res.active) && !Array.isArray(res.recent))) return;
          rememberExternalWorkersForConv(curConv, res);
          if (switchSeq !== auxConvSwitchSeq || currentId() !== curConv || location.pathname === '/powertools') return;
          if (activeAuxSubagentId !== saved.sessionId) return;
          const scoped = filterWorkersForConv(res, curConv, true);
          const all = [...scoped.active, ...scoped.recent];
          const stillThere = all.find(w => String(w?.sessionId || w?.runId || '').trim() === saved.sessionId);
          if (stillThere) {
            const nextRole = String(stillThere.role || stillThere.model || auxSubagentRole || '').trim();
            const nextStatus = String(stillThere.status || auxSubagentStatus || 'completed').trim();
            if (nextRole !== auxSubagentRole || nextStatus !== auxSubagentStatus) {
              auxSubagentRole = nextRole;
              auxSubagentStatus = nextStatus;
              syncCurrentAuxMemory();
              mount();
              emit();
            }
            return;
          }
          const replacement = all[0] || null;
          if (replacement) {
            const nextSid = String(replacement.sessionId || replacement.runId || '').trim();
            activateForConv(nextSid, {
              selected: auxSubagentSelected,
              role: replacement.role || replacement.model || '',
              status: replacement.status || 'completed'
            });
          } else {
            auxSubagentByConv.delete(curConv);
            clearActiveAuxState({ unmount: true });
          }
          mount();
          emit();
        }).catch(() => {});
        return true;
      }

      if (wasDockOpen) {
        const cached = externalWorkersByConv.get(curConv);
        const cachedFirst = cached ? pickFirstScopedWorker(cached) : null;
        if (cachedFirst) {
          const nextSid = String(cachedFirst.sessionId || cachedFirst.runId || '').trim();
          if (nextSid) {
            activateForConv(nextSid, {
              selected: wasDockSelected,
              role: cachedFirst.role || cachedFirst.model || '',
              status: cachedFirst.status || 'completed'
            });
            return true;
          }
        }
        void request('external.workers.status', { conversationId: curConv, includeUnscoped: true }, 10000).then(res => {
          if (disposed || !res?.ok || (!Array.isArray(res.active) && !Array.isArray(res.recent))) return;
          rememberExternalWorkersForConv(curConv, res);
          if (switchSeq !== auxConvSwitchSeq || currentId() !== curConv || location.pathname === '/powertools') return;
          if (activeAuxSubagentId || auxSubagentByConv.get(curConv)?.closedByUser) return;
          const first = pickFirstScopedWorker(res);
          const nextSid = String(first?.sessionId || first?.runId || '').trim();
          if (!nextSid) return;
          activateForConv(nextSid, {
            selected: wasDockSelected,
            role: first.role || first.model || '',
            status: first.status || 'completed'
          });
          mount();
          emit();
        }).catch(() => {});
      }
      return true;
    };
    const openExternalSubagent=(sessionId,opts={})=>{
      const sid=String(sessionId||'').trim();
      const fullscreen=Boolean(opts?.fullscreen)||location.pathname==='/powertools';
      if(fullscreen){
        clearActiveAuxState({ unmount: true });
        requestedExternalSubagentId=sid;
        managementNavigationRevision++;
        if(location.pathname.startsWith('/c/'))requestedReturnPath=location.pathname;
        void adapter.router?.()?.navigate?.({to:'/powertools'});
        emit();
        return;
      }
      const curConv=currentId();
      lastAuxConvId=curConv;
      auxConvSwitchSeq++;
      cancelAuxBrowserCheck();
      activeAuxSubagentId=sid;
      auxSubagentSelected=true;
      auxBrowserActivationMode='explicit';
      auxSubagentConvId=curConv;
      auxSubagentRole=(typeof opts?.role==='string'&&opts.role.trim())?opts.role.trim():'';
      auxSubagentStatus=(typeof opts?.status==='string'&&opts.status.trim())?opts.status.trim():'completed';
      if(location.pathname.startsWith('/c/'))requestedReturnPath=location.pathname;
      if(curConv){
        rememberAuxSubagentForConv(curConv,{
          sessionId:sid,
          selected:true,
          role:auxSubagentRole,
          status:auxSubagentStatus,
          closedByUser:false
        });
      }
      ensureNativeAuxPaneOpen();
      mount();
      emit();
    };
    const applyAuxBrowserTier2Fallback = ({ explicit = false, targetSid = '', convId = '', role = '', status = 'completed' } = {}) => {
      const sid = String(targetSid || activeAuxSubagentId || '').trim();
      const cid = String(convId || auxSubagentConvId || currentId() || '').trim();
      if (explicit && sid) {
        if (cid) {
          rememberAuxSubagentForConv(cid, {
            sessionId: sid,
            selected: false,
            role: String(role || auxSubagentRole || '').trim(),
            status: String(status || auxSubagentStatus || 'completed').trim() || 'completed',
            closedByUser: false
          });
        }
        openExternalSubagent(sid, { fullscreen: true });
        return 'fullscreen';
      }
      cancelAuxBrowserCheck();
      auxBrowserActivationMode = '';
      auxSubagentSelected = false;
      syncCurrentAuxMemory();
      unmountAuxSubagentBodyOnly();
      Promise.resolve().then(() => { if (!disposed) emit(); });
      return 'deactivated';
    };
    const resolveAuxBrowserOcclusion = (chrome, auxSplit) => {
      const nativeViewActive = isAuxNativeViewTabActive(chrome?.auxBody, chrome?.tabStrip);
      const mode = auxBrowserActivationMode;
      auxBrowserActivationMode = '';
      if (!nativeViewActive) {
        if (auxBrowserCheckPending) cancelAuxBrowserCheck();
        return 'ok';
      }
      if (auxBrowserCheckPending && !mode) return 'pending';
      if (!mode) {
        // Steady-state: a native view tab appeared externally on top of an already-mounted docked pane -> avoid broken overlay.
        return applyAuxBrowserTier2Fallback({ explicit: false });
      }
      const explicit = mode === 'explicit';
      const targetSid = activeAuxSubagentId;
      const targetConvId = auxSubagentConvId || currentId();
      const targetRole = auxSubagentRole;
      const targetStatus = auxSubagentStatus;
      const candidates = findAuxNonBrowserSiblingTabs(chrome?.tabStrip);
      if (candidates.length === 0) {
        return applyAuxBrowserTier2Fallback({
          explicit,
          targetSid,
          convId: targetConvId,
          role: targetRole,
          status: targetStatus
        });
      }

      // Tier 1: Click a sibling non-browser native tab while suppressing our capture-phase deactivation handler.
      cancelAuxBrowserCheck();
      clickAuxTabSuppressed(candidates[0]);
      const postChrome = auxSplit ? findNativeAuxPaneChrome(auxSplit) : chrome;
      if (!isAuxNativeViewTabActive(postChrome?.auxBody || chrome?.auxBody, postChrome?.tabStrip || chrome?.tabStrip)) {
        return 'ok';
      }

      // In Electron/React 18+, programmatic .click() inside an outer React event handler can batch Antigravity's
      // tab switch commit until the outer handler returns. Verify asynchronously before triggering Tier 2 fallback.
      const remaining = candidates.slice(1);
      const seq = ++auxBrowserCheckSeq;
      auxBrowserCheckPending = true;
      const isStale = () => (
        disposed
        || seq !== auxBrowserCheckSeq
        || !auxSubagentSelected
        || activeAuxSubagentId !== targetSid
        || location.pathname === '/powertools'
      );
      const checkLatest = allowRetry => {
        if (isStale()) {
          if (seq === auxBrowserCheckSeq) auxBrowserCheckPending = false;
          return;
        }
        const latestSplit = document.querySelector('[data-testid="aux-pane-split"]');
        const latestChrome = latestSplit ? findNativeAuxPaneChrome(latestSplit) : null;
        if (!latestChrome?.nativeAuxOpen || !latestChrome.auxBody || !isAuxNativeViewTabActive(latestChrome.auxBody, latestChrome.tabStrip)) {
          auxBrowserCheckPending = false;
          if (auxBrowserCheckTimer) { try { clearTimeout(auxBrowserCheckTimer); } catch {} auxBrowserCheckTimer = null; }
          mount();
          emit();
          return;
        }
        if (allowRetry && remaining.length > 0) {
          const nextTarget = remaining.shift();
          clickAuxTabSuppressed(nextTarget);
          const afterNext = latestSplit ? findNativeAuxPaneChrome(latestSplit) : latestChrome;
          if (!isAuxNativeViewTabActive(afterNext?.auxBody || latestChrome.auxBody, afterNext?.tabStrip || latestChrome.tabStrip)) {
            auxBrowserCheckPending = false;
            if (auxBrowserCheckTimer) { try { clearTimeout(auxBrowserCheckTimer); } catch {} auxBrowserCheckTimer = null; }
            mount();
            emit();
            return;
          }
          Promise.resolve().then(() => checkLatest(true));
          return;
        }
        if (allowRetry && typeof setTimeout === 'function') {
          auxBrowserCheckTimer = setTimeout(() => {
            auxBrowserCheckTimer = null;
            checkLatest(false);
          }, 80);
          return;
        }
        auxBrowserCheckPending = false;
        const outcome = applyAuxBrowserTier2Fallback({
          explicit,
          targetSid,
          convId: targetConvId,
          role: targetRole,
          status: targetStatus
        });
        if (outcome === 'deactivated') {
          mount();
          emit();
        }
      };
      Promise.resolve().then(() => checkLatest(true));
      return 'pending';
    };
    const closeExternalSubagent=(opts={})=>{
      const closingConv=auxSubagentConvId||currentId();
      if(closingConv&&!opts?.preserveHistory){
        rememberAuxSubagentForConv(closingConv,{
          sessionId:'',
          selected:false,
          role:'',
          status:'completed',
          closedByUser:true
        });
      }
      if(!activeAuxSubagentId&&!roots.has('ext-aux-pane')&&!roots.has('ext-aux-tab'))return;
      const shouldCloseNative=Boolean(!opts?.skipNativeToggle&&auxOpenedNativePane&&auxTabStripEl&&countNativeAuxTabs(auxTabStripEl)===0);
      clearActiveAuxState({ unmount: true });
      if(shouldCloseNative){
        const toggleBtn=document.querySelector('[data-testid="toggle-aux-sidebar"]');
        if(toggleBtn&&typeof toggleBtn.click==='function'){try{toggleBtn.click();}catch{}}
      }
      emit();
    };
    const activateAuxSubagentTab=()=>{
      if(!activeAuxSubagentId)return;
      cancelAuxBrowserCheck();
      auxSubagentSelected=true;
      auxBrowserActivationMode='explicit';
      syncCurrentAuxMemory();
      mount();
      emit();
    };
    const deactivateAuxSubagentTab=()=>{
      cancelAuxBrowserCheck();
      auxBrowserActivationMode='';
      if(!auxSubagentSelected)return;
      auxSubagentSelected=false;
      syncCurrentAuxMemory();
      mount();
      emit();
    };
    const isAuxSubagentSelected=()=>Boolean(activeAuxSubagentId&&auxSubagentSelected);
    const auxSubagentMeta=()=>({sessionId:activeAuxSubagentId,role:auxSubagentRole,status:auxSubagentStatus});
    const setAuxSubagentMeta=meta=>{
      if(!meta||typeof meta!=='object')return;
      let changed=false;
      if(typeof meta.role==='string'&&meta.role.trim()&&meta.role.trim()!==auxSubagentRole){auxSubagentRole=meta.role.trim();changed=true;}
      if(typeof meta.status==='string'&&meta.status.trim()&&meta.status.trim()!==auxSubagentStatus){auxSubagentStatus=meta.status.trim();changed=true;}
      if(changed){syncCurrentAuxMemory();mount();emit();}
    };
    const expandExternalSubagentFullscreen=sessionId=>{
      const sid=String(sessionId||activeAuxSubagentId||'').trim();
      openExternalSubagent(sid,{fullscreen:true});
    };
    const dockExternalSubagent=sessionId=>{
      const sid=String(sessionId||requestedExternalSubagentId||activeAuxSubagentId||'').trim();
      cancelAuxBrowserCheck();
      activeAuxSubagentId=sid;
      auxSubagentSelected=true;
      auxBrowserActivationMode='passive';
      requestedExternalSubagentId='';
      const target=requestedReturnPath||(lastId?`/c/${encodeURIComponent(lastId)}`:'/');
      const targetConv=extractConversationIdFromPath(target);
      auxSubagentConvId=targetConv||lastId||'';
      lastAuxConvId=auxSubagentConvId;
      if(auxSubagentConvId&&sid){
        rememberAuxSubagentForConv(auxSubagentConvId,{
          sessionId:sid,
          selected:true,
          role:auxSubagentRole,
          status:auxSubagentStatus,
          closedByUser:false
        });
      }
      requestedReturnPath='';
      void adapter.router?.()?.navigate?.({to:target});
      mount();
      emit();
    };
    const selectAuxSubagent=sessionId=>{
      const sid=String(sessionId||'').trim();
      if(!sid||!activeAuxSubagentId)return;
      cancelAuxBrowserCheck();
      activeAuxSubagentId=sid;
      auxSubagentSelected=true;
      auxBrowserActivationMode='explicit';
      syncCurrentAuxMemory();
      mount();
      emit();
    };
    const activeAuxSubagent=()=>activeAuxSubagentId;
    const consumeRequestedExternalSubagent=()=>{const v=requestedExternalSubagentId;requestedExternalSubagentId='';return v;};
    const externalReturnPath=()=>requestedReturnPath;
    const returnFromPowertools=()=>{const target=requestedReturnPath||'/';requestedReturnPath='';void adapter.router?.()?.navigate?.({to:target});};
    const isTerminalExecReason=reason=>reason===2||[1,3,6,11].includes(reason);
    const isExecActive=ex=>Boolean(ex&&(ex.status===2||ex.status===4||(ex.status===1&&!isTerminalExecReason(ex.terminationReason)&&(ex.notFullyIdle||ex.activeSubagents?.length))));
    const isComposerBeamExecActive=ex=>{
      if(!ex)return false;
      if(ex.status===2||ex.status===4)return true;
      if(ex.status!==1||isTerminalExecReason(ex.terminationReason))return false;
      const activeSubs=Array.isArray(ex.activeSubagents)?ex.activeSubagents:[];
      if(activeSubs.some(s=>!s?.isSideQuestion))return true;
      const onlySideQuestions=Boolean(
        ex.hasOnlySideQuestions
        ||(activeSubs.length>0&&activeSubs.every(s=>Boolean(s?.isSideQuestion)))
      );
      return Boolean(ex.notFullyIdle&&!onlySideQuestions);
    };
    const isCurrentTurnRunning = () => {
      const cid = currentId();
      if (!cid) return false;
      const ex = adapter.executionState?.(cid);
      if (ex && (!ex.conversationId || ex.conversationId === cid)) return isExecActive(ex);
      const ids = adapter.runningConversationIds?.();
      return Array.isArray(ids) && ids.includes(cid);
    };
    const isTurnRunning=()=>isExecActive(adapter.executionState?.(currentId()))||((adapter.runningConversationIds?.()?.length||0)>0);
    function proxyBannerIdentity(status) {
      if (!status) return '';
      return `${status.reason || ''}:${status.configuredUrl || status.activeUrl || ''}:${status.configuredForceHttp1 ? '1' : '0'}`;
    }
    function hideProxyBanner() {
      proxyBannerCleanup?.();
      proxyBannerCleanup = null;
      proxyBannerKey = '';
      proxyBannerMode = 'prompt';
      proxyBannerMessage = '';
    }
    function dismissProxyBanner() {
      if (proxyStatus) dismissedProxyBannerKey = proxyBannerIdentity(proxyStatus);
      hideProxyBanner();
    }
    async function testProxy(proxyUrl) {
      return request('proxy.test', { proxyUrl });
    }
    async function detectProxies() {
      return request('proxy.detect', {}, 10000);
    }
    // In SSH windows, relaunchApp restarts the remote server instead of the client, so exclude them.
    const canRestartAntigravity = () => !isRemoteSshWindow() && typeof globalThis.electronNative?.relaunchApp === 'function';
    async function restartAntigravity() {
      if (!canRestartAntigravity()) throw new Error(uiText('重启失败，请稍后重试', 'Failed to relaunch.'));
      if (switchingInProgress || checkingSwitch || accountsState?.switchPending) {
        throw new Error(uiText('正在切换账号，请完成后再重启。', 'An account switch is in progress. Restart after it finishes.'));
      }
      cancelAutoSwitch();
      await globalThis.electronNative.relaunchApp();
    }
    async function relaunchWithProxy({ force = false } = {}) {
      const res = await request('proxy.relaunch', { force: force === true });
      if (res?.portUnreachable) {
        setSwitching(false);
        return res;
      }
      if (res?.ok && res?.relaunching && !res?.manualRestartRequired) {
        setSwitching(true);
        cancelAutoSwitch();
        hideProxyBanner();
        return res;
      }
      setSwitching(false);
      const blockedMsg = uiText('自动重启未启动或被安全软件拦截，请手动完全退出 Antigravity 后重新打开。', 'Antigravity could not restart automatically. Your security software may have blocked it. Quit Antigravity completely, then reopen it.');
      if (proxyStatus) {
        dismissedProxyBannerKey = '';
        proxyBannerKey = proxyBannerIdentity(proxyStatus);
      }
      proxyBannerMode = 'error';
      proxyBannerMessage = res?.message || res?.error || blockedMsg;
      if (proxyStatus && proxyStatus.mismatch) syncProxyBanner();
      return {
        ok: false,
        relaunching: false,
        manualRestartRequired: true,
        reason: res?.reason || 'relaunch-blocked',
        manualCommand: res?.manualCommand || '',
        message: proxyBannerMessage
      };
    }
    function syncProxyBanner() {
      if (disposed || !options.enabled || !proxyStatus || !proxyStatus.mismatch || proxyStatus.canRelaunch === false || switchingInProgress || autoSwitchTarget || proxyStatus.relaunching) {
        hideProxyBanner();
        return;
      }
      const key = proxyBannerIdentity(proxyStatus);
      if (dismissedProxyBannerKey === key) {
        hideProxyBanner();
        return;
      }
      if (typeof document?.createElement !== 'function' || !document.body) return;
      if (proxyBannerKey !== key) {
        proxyBannerMode = 'prompt';
        proxyBannerMessage = '';
      }
      proxyBannerCleanup?.();
      proxyBannerCleanup = null;
      proxyBannerKey = key;

      const en = options.language === 'en';
      const urlText = proxyStatus.configuredDisplayUrl || proxyStatus.activeDisplayUrl || '';
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'proxy-prompt-banner';
      host.dataset.testid = 'agy-proxy-prompt-banner';
      host.setAttribute('role', 'status');
      host.setAttribute('style', 'position:fixed;right:18px;bottom:18px;z-index:9150;max-width:380px;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--foreground);box-shadow:0 10px 28px rgba(0,0,0,.22);display:flex;flex-direction:column;gap:10px;font-size:12px;-webkit-app-region:no-drag;app-region:no-drag');

      const msgEl = document.createElement('div');
      msgEl.setAttribute('style', 'line-height:1.5;word-break:break-word');
      if (proxyBannerMode === 'relaunching') {
        msgEl.textContent = uiText('正在重启 Antigravity…', 'Relaunching Antigravity…');
      } else if (proxyBannerMode === 'confirm-running') {
        msgEl.textContent = uiText('当前会话仍有任务正在运行，现在重启会中断本轮生成。', 'A conversation turn is still running. Relaunching now will interrupt generation.');
      } else if (proxyBannerMode === 'unreachable' || proxyBannerMode === 'error') {
        msgEl.textContent = proxyBannerMessage || uiText('代理端口尚未监听，请先启动代理软件。', 'Proxy port is not listening. Start your proxy app first.');
      } else if (proxyStatus.reason === 'needs-disable') {
        msgEl.textContent = uiText('已关闭独立代理，当前窗口仍在使用旧代理，是否重启恢复直连？', 'Proxy was disabled, but this window is still using it. Relaunch to restore direct connection?');
      } else if (proxyStatus.reason === 'config-changed') {
        msgEl.textContent = uiText(`代理配置已变更（${urlText}），是否重启 Antigravity 生效？`, `Proxy settings changed (${urlText}). Relaunch Antigravity to apply?`);
      } else {
        msgEl.textContent = uiText(`已配置独立代理（${urlText}），当前窗口尚未开启，是否重启开启？`, `Proxy (${urlText}) is configured but not active in this window. Relaunch to enable?`);
      }

      const actions = document.createElement('div');
      actions.setAttribute('style', 'display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap');
      const makeBtn = (label, primary, testId, onClick) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.dataset.testid = testId;
        btn.setAttribute('style', primary
          ? 'padding:5px 11px;border-radius:7px;border:1px solid transparent;background:var(--primary);color:var(--primary-foreground,#fff);cursor:pointer;font:inherit;font-weight:var(--agy-fw-medium,500)'
          : 'padding:5px 10px;border-radius:7px;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);cursor:pointer;font:inherit');
        btn.addEventListener('click', onClick);
        return btn;
      };

      const runRestart = async (force = false) => {
        if (!force && proxyBannerMode === 'prompt' && isTurnRunning()) {
          proxyBannerMode = 'confirm-running';
          syncProxyBanner();
          return;
        }
        proxyBannerMode = 'relaunching';
        syncProxyBanner();
        try {
          const res = await relaunchWithProxy({ force });
          if (res?.portUnreachable) {
            proxyBannerMode = 'unreachable';
            proxyBannerMessage = res.message || res.error || uiText('代理端口未监听，请先启动代理软件。', 'Proxy port is not listening. Start your proxy app first.');
            syncProxyBanner();
          } else if (!res?.ok || !res?.relaunching || res?.manualRestartRequired) {
            proxyBannerMode = 'error';
            proxyBannerMessage = res?.message || res?.error || uiText('自动重启未启动或被安全软件拦截，请手动完全退出 Antigravity 后重新打开。', 'Antigravity could not restart automatically. Your security software may have blocked it. Quit Antigravity completely, then reopen it.');
            syncProxyBanner();
          }
        } catch (error) {
          proxyBannerMode = 'error';
          proxyBannerMessage = error?.message || uiText('重启失败，请稍后重试。', 'Failed to relaunch.');
          syncProxyBanner();
        }
      };

      if (proxyBannerMode === 'prompt') {
        const primaryLabel = proxyStatus.reason === 'needs-disable'
          ? uiText('立即重启恢复', 'Relaunch now')
          : proxyStatus.reason === 'config-changed'
            ? uiText('立即重启生效', 'Relaunch to apply')
            : uiText('立即重启开启', 'Relaunch to enable');
        actions.append(
          makeBtn(uiText('本次忽略', 'Ignore for now'), false, 'agy-proxy-banner-dismiss', () => dismissProxyBanner()),
          makeBtn(primaryLabel, true, 'agy-proxy-banner-relaunch', () => { void runRestart(false); })
        );
      } else if (proxyBannerMode === 'confirm-running') {
        actions.append(
          makeBtn(uiText('取消', 'Cancel'), false, 'agy-proxy-banner-cancel', () => { proxyBannerMode = 'prompt'; syncProxyBanner(); }),
          makeBtn(uiText('仍要重启', 'Relaunch anyway'), true, 'agy-proxy-banner-force', () => { void runRestart(false); })
        );
      } else if (proxyBannerMode === 'unreachable') {
        actions.append(
          makeBtn(uiText('忽略', 'Ignore'), false, 'agy-proxy-banner-dismiss', () => dismissProxyBanner()),
          makeBtn(uiText('重试', 'Retry'), false, 'agy-proxy-banner-retry', () => { void runRestart(false); }),
          makeBtn(uiText('仍要重启', 'Relaunch anyway'), true, 'agy-proxy-banner-force', () => { void runRestart(true); })
        );
      } else if (proxyBannerMode === 'error') {
        actions.append(
          makeBtn(uiText('忽略', 'Ignore'), false, 'agy-proxy-banner-dismiss', () => dismissProxyBanner()),
          makeBtn(uiText('重试', 'Retry'), true, 'agy-proxy-banner-retry', () => { void runRestart(false); })
        );
      }

      host.append(msgEl);
      if (proxyBannerMode !== 'relaunching') host.append(actions);
      document.body.append(host);
      proxyBannerCleanup = () => { host.remove(); };
    }
    function loadProxyStatus() {
      if (loadingProxyStatus) return loadingProxyStatus;
      loadingProxyStatus = request('proxy.status').then(next => {
        if (next && typeof next === 'object') {
          proxyStatus = next;
          syncProxyBanner();
          syncUpdateBanner();
          emit();
        }
        return next;
      }).finally(() => { loadingProxyStatus = null; });
      return loadingProxyStatus;
    }
    const isMacHost = () => isHostPlatform('darwin', raw => /Mac/i.test(raw));
    const isWindowsHost = () => isHostPlatform('win32', raw => /Win/i.test(raw));
    function refreshMacDirectLauncher() {
      if (disposed || !isMacHost()) return Promise.resolve(null);
      if (loadingMacDirectLauncher) return loadingMacDirectLauncher;
      loadingMacDirectLauncher = request('launcher.macStatus').then(next => {
        if (!disposed && next && typeof next === 'object') {
          macDirectLauncher = next;
          emit();
        }
        return next;
      }).finally(() => { loadingMacDirectLauncher = null; });
      return loadingMacDirectLauncher;
    }
    async function createMacDirectLauncher() {
      const res = await request('launcher.macCreate');
      if (!disposed && res && typeof res === 'object') {
        macDirectLauncher = { ...(macDirectLauncher || {}), ...res };
        emit();
      }
      return res;
    }
    async function removeMacDirectLauncher() {
      const res = await request('launcher.macRemove');
      if (!disposed && res && typeof res === 'object') {
        macDirectLauncher = { ...(macDirectLauncher || {}), ...res };
        emit();
      }
      return res;
    }
    const localPathToFileUri = rawPath => {
      const raw = String(rawPath || '').trim();
      if (!raw) return '';
      if (/^file:\/\//i.test(raw)) return raw;
      if (/^\\\\[^\\]+\\[^\\]+/.test(raw)) {
        const parts = raw.slice(2).split('\\').filter(Boolean);
        if (parts.length >= 2) {
          return `file://${parts[0]}/${parts.slice(1).map(encodeURIComponent).join('/')}`;
        }
      }
      if (/^[a-zA-Z]:[\\/]/.test(raw)) {
        const parts = raw.replace(/\\/g, '/').split('/');
        return `file:///${parts[0]}/${parts.slice(1).map(encodeURIComponent).join('/')}`;
      }
      if (raw.startsWith('/')) {
        return `file://${raw.split('/').map(encodeURIComponent).join('/')}`;
      }
      return '';
    };
    const canUseNativeReveal = () => !isRemoteSshWindow() && typeof globalThis.electronNative?.revealInFilePicker === 'function';
    async function revealLocalUriViaNative(uri) {
      if (!canUseNativeReveal()) {
        return request('file.reveal', { uri });
      }
      const resolved = await request('file.revealUri', { uri });
      if (resolved?.ok === false) {
        throw new Error(resolved.error || '文件或文件夹不存在');
      }
      const targetUri = typeof resolved?.uri === 'string' && resolved.uri ? resolved.uri : '';
      if (!targetUri) {
        return request('file.reveal', { uri });
      }
      try {
        await globalThis.electronNative.revealInFilePicker(targetUri);
        return { ok: true, path: resolved.path || '' };
      } catch {
        return request('file.reveal', { uri });
      }
    }
    async function revealMacDirectLauncher() {
      const targetPath = typeof macDirectLauncher?.appPath === 'string' ? macDirectLauncher.appPath.trim() : '';
      const targetUri = targetPath ? localPathToFileUri(targetPath) : '';
      if (targetUri && canUseNativeReveal()) {
        try {
          const resolved = await request('file.revealUri', { uri: targetUri });
          if (resolved?.ok !== false && typeof resolved?.uri === 'string' && resolved.uri) {
            await globalThis.electronNative.revealInFilePicker(resolved.uri);
            return { ok: true, supported: true, revealed: true, exists: true, appPath: resolved.path || targetPath };
          }
        } catch {}
      }
      return request('launcher.macReveal');
    }
    function refreshWindowsDirectLauncher() {
      if (disposed || !isWindowsHost()) return Promise.resolve(null);
      if (loadingWindowsDirectLauncher) return loadingWindowsDirectLauncher;
      loadingWindowsDirectLauncher = request('launcher.windowsDirectStatus').then(next => {
        if (!disposed && next && typeof next === 'object') {
          windowsDirectLauncher = next;
          emit();
        }
        return next;
      }).finally(() => { loadingWindowsDirectLauncher = null; });
      return loadingWindowsDirectLauncher;
    }
    async function createWindowsDirectLauncher() {
      const res = await request('launcher.windowsDirectCreate');
      if (!disposed && res && typeof res === 'object') {
        windowsDirectLauncher = { ...(windowsDirectLauncher || {}), ...res };
        emit();
      }
      return res;
    }
    async function removeWindowsDirectLauncher() {
      const res = await request('launcher.windowsDirectRemove');
      if (!disposed && res && typeof res === 'object') {
        windowsDirectLauncher = { ...(windowsDirectLauncher || {}), ...res };
        emit();
      }
      return res;
    }
    async function revealWindowsDirectLauncher() {
      const targetPath = typeof windowsDirectLauncher?.shortcutPath === 'string' && windowsDirectLauncher.shortcutPath.trim()
        ? windowsDirectLauncher.shortcutPath.trim()
        : (typeof windowsDirectLauncher?.appPath === 'string' ? windowsDirectLauncher.appPath.trim() : '');
      const targetUri = targetPath ? localPathToFileUri(targetPath) : '';
      if (targetUri && canUseNativeReveal()) {
        try {
          const resolved = await request('file.revealUri', { uri: targetUri });
          if (resolved?.ok !== false && typeof resolved?.uri === 'string' && resolved.uri) {
            await globalThis.electronNative.revealInFilePicker(resolved.uri);
            const path = resolved.path || targetPath;
            return { ok: true, supported: true, revealed: true, exists: true, shortcutPath: path, appPath: path };
          }
        } catch {}
      }
      return request('launcher.windowsDirectReveal');
    }
    const compareSemver = (a, b) => {
      const parse = value => String(value || '').trim().match(/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i);
      const x = parse(a), y = parse(b);
      if (!x || !y) return null;
      for (let i = 1; i <= 3; i++) {
        const left = Number(x[i]), right = Number(y[i]);
        if (left !== right) return left > right ? 1 : -1;
      }
      if (!x[4] && !y[4]) return 0;
      if (!x[4]) return 1;
      if (!y[4]) return -1;
      const left = x[4].split('.'), right = y[4].split('.');
      for (let i = 0; i < Math.max(left.length, right.length); i++) {
        if (left[i] === undefined) return -1;
        if (right[i] === undefined) return 1;
        if (left[i] === right[i]) continue;
        const ln = /^\d+$/.test(left[i]), rn = /^\d+$/.test(right[i]);
        if (ln && rn) return Number(left[i]) > Number(right[i]) ? 1 : -1;
        if (ln !== rn) return ln ? -1 : 1;
        return left[i] > right[i] ? 1 : -1;
      }
      return 0;
    };
    const isSameMajor = (a, b) => {
      const ma = String(a || '').replace(/^v/i, '').split('.')[0];
      const mb = String(b || '').replace(/^v/i, '').split('.')[0];
      return Boolean(ma && mb && ma === mb);
    };
    const detectClientVersion = () => {
      if (typeof globalThis.navigator !== 'object') return '';
      return String(globalThis.navigator?.userAgent || '').match(/Antigravity\/([0-9.]+)/)?.[1] || '';
    };
    const hasPendingUpdate = () => Boolean(
      updateNotice?.status === 'available'
      && updateNotice.version
      && (!updateNotice.channel || updateNotice.channel === (options.updateChannel === 'beta' ? 'beta' : 'stable'))
      && compareSemver(updateNotice.version, version) === 1
      && updateNotice.version !== updateNotice.dismissedVersion
    );
    const autoUpdateEnabled = (settings = options) => settings.enabled && settings.autoCheckUpdates !== false && settings.autoInstallUpdates === true;
    const clearAutoUpdateDeferRetry = () => {
      if (autoUpdateDeferredTimer) {
        clearTimeout(autoUpdateDeferredTimer);
        autoUpdateDeferredTimer = null;
      }
      autoUpdateDeferredUntil = 0;
    };
    const scheduleAutoUpdateDeferRetry = (delayMs = AUTO_UPDATE_DEFER_RETRY_MS) => {
      clearAutoUpdateDeferRetry();
      if (disposed || !autoUpdateEnabled() || !hasPendingUpdate()) return;
      const waitMs = Math.max(0, Number(delayMs) || AUTO_UPDATE_DEFER_RETRY_MS);
      autoUpdateDeferredUntil = Date.now() + waitMs;
      autoUpdateDeferredTimer = setTimeout(() => {
        autoUpdateDeferredTimer = null;
        autoUpdateDeferredUntil = 0;
        localExternalRuntimeBusy = false;
        if (disposed) return;
        if (typeof document?.visibilityState !== 'string' || document.visibilityState !== 'hidden') {
          void maybeAutoInstallUpdate();
          syncUpdateBanner();
        }
      }, waitMs);
    };
    const adoptLocalExternalRuntimeBusy = reply => {
      if (!reply || typeof reply !== 'object') return;
      localExternalRuntimeBusy = reply.externalRuntimeBusy === true;
    };
    const canAutoInstallUpdate = () => autoUpdateEnabled() && hasPendingUpdate()
      && updateNotice.canInstall && isSameMajor(version, updateNotice.version)
      && !isTurnRunning() && !localExternalRuntimeBusy && Date.now() >= autoUpdateDeferredUntil;
    const updateInProgress = status => ['preparing', 'downloading', 'verifying', 'installing'].includes(status);
    function syncUpdatePreferences(previous) {
      const channelChanged = previous.updateChannel !== options.updateChannel;
      const wasChecking = previous.enabled && previous.autoCheckUpdates;
      const checking = options.enabled && options.autoCheckUpdates;
      const installChanged = autoUpdateEnabled(previous) !== autoUpdateEnabled();
      if (!channelChanged && wasChecking === checking && !installChanged) return;
      autoUpdatePreferenceRevision += 1;
      if (channelChanged) {
        clearAutoUpdateDeferRetry();
        updateCheckSeq += 1;
        loadingUpdateCheck = null;
        updateNotice = null;
        autoInstalledVersion = '';
        if (!updateInProgress(updateBannerInstallState?.status)) updateBannerInstallState = null;
      } else if (!autoUpdateEnabled()) {
        clearAutoUpdateDeferRetry();
      } else if (autoUpdateEnabled() && updateBannerInstallState?.status === 'skipped') {
        autoInstalledVersion = '';
        updateBannerInstallState = null;
      }
      if (checking && (channelChanged || !wasChecking)) void checkForUpdateNotice();
      else if (installChanged && autoUpdateEnabled()) void maybeAutoInstallUpdate();
      syncUpdateBanner();
    }
    const extractUpdateSummary = notes => {
      const lines = String(notes || '').replace(/\r\n?/g, '\n').split('\n');
      const wantEn = !options.language.startsWith('zh-');
      let inSection = !wantEn;
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (/^##\s+English/i.test(line)) { inSection = wantEn; continue; }
        if (/^##\s+中文/.test(line)) { inSection = !wantEn; continue; }
        if (!inSection) continue;
        if (/^[-*+]\s+/.test(line)) {
          const clean = line
            .replace(/^[-*+]\s+/, '')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/[\u00b7\u2022\u2027\u30fb]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (clean) return clean.length > 92 ? `${clean.slice(0, 91)}…` : clean;
        }
      }
      return '';
    };
    function hideUpdateBanner() {
      updateBannerCleanup?.();
      updateBannerCleanup = null;
      updateBannerKey = '';
    }
    function dismissInstallingUpdateBanner() {
      dismissedInstallingUpdateAttemptId = updateInstallAttemptId || 1;
      hideUpdateBanner();
      emit();
    }
    function stopUpdateInstallPoll() {
      if (updateInstallPollTimer) { clearInterval(updateInstallPollTimer); updateInstallPollTimer = null; }
    }
    const matchesUpdateAttempt = (st, attemptId, targetVersion) => st?.attemptId === attemptId && st.version === targetVersion;
    function applyUpdateInstallStatus(st, targetVersion, silent) {
      if (silent && st?.status === 'skipped' && st?.reason === 'external-workers-active') {
        if (autoInstalledVersion === targetVersion) autoInstalledVersion = '';
        updateBannerInstallState = null;
        localExternalRuntimeBusy = true;
        scheduleAutoUpdateDeferRetry();
        syncUpdateBanner();
        emit();
        return;
      }
      updateBannerInstallState = st && typeof st === 'object' && !st.version ? { ...st, version: targetVersion } : st;
      if (st?.status === 'completed') {
        notify?.({
          title: uiText('Powertools 更新完成', 'Powertools updated'),
          message: uiText(`已热更新至 v${targetVersion}，无需重启客户端`, `Updated to v${targetVersion} with no restart needed`),
          tag: 'agy-auto-update'
        });
        if (silent && updateNotice?.version === targetVersion) updateNotice = { ...updateNotice, status: 'current' };
      }
      syncUpdateBanner();
      emit();
    }
    function startUpdateInstallPoll(targetVersion, { silent, attemptId }) {
      stopUpdateInstallPoll();
      let polling = false;
      const checkOnce = async () => {
        if (disposed || polling || updateInstallPollTimer !== timer) return;
        polling = true;
        try {
          const st = await request('update.status', attemptId ? { attemptId } : undefined);
          if (disposed || updateInstallPollTimer !== timer) return;
          if (attemptId && st?.status !== 'idle' && !matchesUpdateAttempt(st, attemptId, targetVersion)) return;
          if (!updateInProgress(st?.status)) stopUpdateInstallPoll();
          applyUpdateInstallStatus(st, targetVersion, silent);
        } catch {} finally { polling = false; }
      };
      const timer = setInterval(() => { void checkOnce(); }, 900);
      updateInstallPollTimer = timer;
    }
    const isUpdateVersionChanged = (reply, error) => Boolean(
      reply?.code === 'VERSION_CHANGED'
      || (reply?.status === 'failed' && /版本信息已变化/.test(String(reply?.error || '')))
      || /版本信息已变化/.test(String(error?.message || ''))
    );
    async function installAvailableUpdate(targetVersion, { silent = false } = {}) {
      const ver = String(targetVersion || updateNotice?.version || '').trim();
      if (!ver || disposed || updateInProgress(updateBannerInstallState?.status)) return null;
      if (!silent) clearAutoUpdateDeferRetry();
      const attempt = ++updateInstallAttemptId;
      const preferenceRevision = autoUpdatePreferenceRevision;
      const attemptId = silent ? (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${attempt}`) : undefined;
      const recover = attemptId ? async () => {
        const st = await request('update.status', { attemptId });
        return matchesUpdateAttempt(st, attemptId, ver) && (updateInProgress(st.status)
          || ['completed', 'failed', 'rolled-back', 'skipped'].includes(st.status)) ? st : null;
      } : undefined;
      dismissedInstallingUpdateAttemptId = 0;
      updateBannerInstallAutomatic = silent;
      updateBannerInstallState = { status: 'preparing', version: ver };
      syncUpdateBanner();
      emit();
      try {
        const res = await request('update.install', {
          version: ver, clientVersion: detectClientVersion(), ...(attemptId ? { automatic: true, attemptId, channel: options.updateChannel } : {})
        }, undefined, recover);
        if (disposed || attempt !== updateInstallAttemptId) return null;
        if (isUpdateVersionChanged(res, null)) {
          autoInstalledVersion = '';
          updateBannerInstallState = null;
          if (res?.latest && typeof res.latest === 'object') {
            updateNotice = res.latest;
            syncUpdateBanner();
            emit();
          } else {
            await checkForUpdateNotice({ force: true });
          }
          return res;
        }
        const status = res || { status: 'preparing', version: ver };
        if (silent && status.status === 'skipped' && preferenceRevision !== autoUpdatePreferenceRevision && autoUpdateEnabled()) {
          autoInstalledVersion = '';
        }
        if (updateInProgress(status.status)) startUpdateInstallPoll(ver, { silent, attemptId });
        applyUpdateInstallStatus(status, ver, silent);
        return res;
      } catch (error) {
        if (disposed || attempt !== updateInstallAttemptId) return null;
        if (isUpdateVersionChanged(null, error)) {
          autoInstalledVersion = '';
          updateBannerInstallState = null;
          await checkForUpdateNotice({ force: true });
          return updateNotice;
        }
        updateBannerInstallState = { status: 'failed', version: ver, error: error?.message || '' };
        syncUpdateBanner();
        emit();
        return updateBannerInstallState;
      }
    }
    async function dismissUpdate(targetVersion) {
      const ver = String(targetVersion || updateNotice?.version || '').trim();
      if (!ver) return null;
      clearAutoUpdateDeferRetry();
      updateNotice = { ...(updateNotice || {}), dismissedVersion: ver };
      dismissedInstallingUpdateAttemptId = 0;
      if (updateBannerInstallState?.status === 'failed' || updateBannerInstallState?.status === 'rolled-back') {
        updateBannerInstallState = null;
      }
      hideUpdateBanner();
      emit();
      try {
        const next = await request('update.dismiss', { version: ver });
        if (next && typeof next === 'object') {
          updateNotice = next;
          syncUpdateBanner();
          emit();
        }
        return next;
      } catch {
        return updateNotice;
      }
    }
    async function maybeAutoInstallUpdate() {
      if (disposed || switchingInProgress || !canAutoInstallUpdate() || autoInstalledVersion === updateNotice.version) return false;
      const st = updateBannerInstallState?.status;
      if (updateInProgress(st) || (st === 'completed' && updateBannerInstallState.version === updateNotice.version)) return false;
      autoInstalledVersion = updateNotice.version;
      await installAvailableUpdate(updateNotice.version, { silent: true });
      return true;
    }
    const isAuthScreenRoute = () => /^\/(?:onboarding|login|signin|welcome)(?:\/|$)/.test(String(location?.pathname || ''));
    const safeExternalHttpsUrl = raw => {
      const value = String(raw || '').trim();
      if (!value) return '';
      if (typeof URL === 'function') {
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : '';
        } catch { return ''; }
      }
      return /^https:\/\/[^/?#@\s]+(?:[/?#][^\s]*)?$/i.test(value) ? value : '';
    };
    const openExternalUrl = url => {
      const safeUrl = safeExternalHttpsUrl(url);
      if (!safeUrl) return;
      const openViaWindow = () => {
        try { window.open(safeUrl, '_blank', 'noopener,noreferrer'); } catch {}
      };
      if (typeof globalThis.electronNative?.openExternal === 'function') {
        try {
          const result = globalThis.electronNative.openExternal(safeUrl);
          if (result && typeof result.then === 'function') {
            void result.catch(() => { openViaWindow(); });
          }
          return;
        } catch {}
      }
      openViaWindow();
    };
    function syncUpdateBanner() {
      if (hasPendingUpdate() && updateBannerInstallState?.version && updateBannerInstallState.version !== updateNotice.version
        && !updateInProgress(updateBannerInstallState.status)) updateBannerInstallState = null;
      const instStatus = updateBannerInstallState?.status || 'idle';
      const isInstalling = updateInProgress(instStatus);
      const isFailedInstall = instStatus === 'failed' || instStatus === 'rolled-back';
      const activeInstall = ['preparing', 'downloading', 'verifying', 'installing', 'failed', 'rolled-back', 'completed'].includes(instStatus)
        && updateBannerInstallState?.version
        && compareSemver(updateBannerInstallState.version, version) === 1;
      const hiddenWhileInstalling = isInstalling
        && dismissedInstallingUpdateAttemptId > 0
        && dismissedInstallingUpdateAttemptId === (updateInstallAttemptId || 1);
      const shouldShow = Boolean(
        !disposed
        && options.enabled
        && !switchingInProgress
        && !autoSwitchTarget
        && !proxyBannerKey
        && location.pathname !== '/powertools'
        && !hiddenWhileInstalling
        && (activeInstall
          ? (!updateBannerInstallAutomatic || !autoUpdateEnabled() || isFailedInstall)
          : (hasPendingUpdate() && (!canAutoInstallUpdate() || autoInstalledVersion === updateNotice.version)))
      );
      if (!shouldShow) {
        hideUpdateBanner();
        return;
      }
      if (typeof document?.createElement !== 'function' || !document.body) return;
      const targetVer = activeInstall ? updateBannerInstallState.version : updateNotice.version;
      const isPrerelease = Boolean(
        updateNotice?.version && updateNotice.version === targetVer
          ? updateNotice.prerelease
          : (updateBannerInstallState?.prerelease ?? updateNotice?.prerelease)
      );
      const onAuthRoute = isAuthScreenRoute();
      const releaseHref = safeExternalHttpsUrl(updateNotice?.releaseUrl);
      const key = `${targetVer}|${isPrerelease ? 1 : 0}|${instStatus}|${updateBannerInstallState?.error || ''}|${options.language}|${updateNotice?.clientUpgraded ? 1 : 0}|${onAuthRoute ? 1 : 0}|${updateNotice?.canInstall ? 1 : 0}|${releaseHref}`;
      if (updateBannerKey === key && updateBannerCleanup) return;
      updateBannerCleanup?.();
      updateBannerCleanup = null;
      updateBannerKey = key;

      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'update-prompt-banner';
      host.dataset.testid = 'agy-update-prompt-banner';
      host.setAttribute('role', 'status');
      host.setAttribute('style', 'position:fixed;right:18px;bottom:18px;z-index:9140;width:368px;max-width:calc(100vw - 36px);padding:13px 14px;border-radius:12px;border:1px solid var(--border);background:var(--card);color:var(--foreground);box-shadow:0 10px 28px rgba(0,0,0,.18);display:flex;flex-direction:column;gap:9px;font-size:12px;-webkit-app-region:no-drag;app-region:no-drag');

      const head = document.createElement('div');
      head.setAttribute('style', 'display:flex;align-items:center;justify-content:space-between;gap:6px 8px;flex-wrap:wrap');
      const titleWrap = document.createElement('div');
      titleWrap.setAttribute('style', 'display:inline-flex;align-items:center;gap:7px;min-width:0;font-weight:var(--agy-fw-semibold,600);font-size:13px');
      const dot = document.createElement('span');
      const dotColor = instStatus === 'completed' ? 'var(--success)' : (instStatus === 'failed' || instStatus === 'rolled-back') ? 'var(--error)' : 'var(--muted-foreground)';
      dot.setAttribute('style', `width:7px;height:7px;border-radius:9999px;flex:none;background:${dotColor}`);
      const titleSpan = document.createElement('span');
      titleSpan.textContent = instStatus === 'completed'
        ? uiText('Powertools 更新完成', 'Powertools updated')
        : updateNotice?.clientUpgraded
          ? uiText('发现客户端适配更新', 'Compatibility update available')
          : uiText('发现 Powertools 新版本', 'Powertools update available');
      titleWrap.append(dot, titleSpan);

      const verPill = document.createElement('span');
      verPill.dataset.testid = 'agy-update-banner-version';
      verPill.setAttribute('style', 'flex:none;font-size:11px;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;padding:1px 7px;border-radius:9999px;background:color-mix(in srgb,var(--secondary) 85%,transparent);color:var(--muted-foreground);border:1px solid color-mix(in srgb,var(--border) 85%,transparent);white-space:nowrap');
      verPill.textContent = `v${version} -> v${targetVer}`;
      if (isPrerelease || isInstalling) {
        const headRight = document.createElement('div');
        headRight.setAttribute('style', 'display:inline-flex;align-items:center;gap:5px;flex:none;margin-left:auto');
        headRight.append(verPill);
        if (isPrerelease) {
          const betaTag = document.createElement('span');
          betaTag.dataset.testid = 'agy-update-banner-beta';
          betaTag.setAttribute('style', 'flex:none;display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:9999px;font-size:10px;line-height:1;font-weight:var(--agy-fw-semibold,600);letter-spacing:.02em;background:color-mix(in srgb,var(--warning) 14%,transparent);color:var(--warning);border:1px solid color-mix(in srgb,var(--warning) 34%,transparent);white-space:nowrap');
          betaTag.textContent = 'Beta';
          headRight.append(betaTag);
        }
        if (isInstalling) {
          const closeLabel = uiText('关闭', 'Close');
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.textContent = '×';
          closeBtn.dataset.testid = 'agy-update-banner-close';
          closeBtn.setAttribute('aria-label', closeLabel);
          closeBtn.setAttribute('title', closeLabel);
          closeBtn.setAttribute('style', 'display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:6px;border:1px solid color-mix(in srgb,var(--border) 85%,transparent);background:color-mix(in srgb,var(--secondary) 65%,transparent);color:var(--muted-foreground);cursor:pointer;font:inherit;font-size:14px;line-height:1');
          closeBtn.addEventListener('click', () => { dismissInstallingUpdateBanner(); });
          headRight.append(closeBtn);
        }
        head.append(titleWrap, headRight);
      } else {
        head.append(titleWrap, verPill);
      }

      const msgEl = document.createElement('div');
      msgEl.setAttribute('style', 'line-height:1.5;color:var(--muted-foreground);word-break:break-word');
      const progressText = {
        preparing: uiText('正在准备更新…', 'Preparing update…'),
        downloading: uiText('正在下载更新包…', 'Downloading package…'),
        verifying: uiText('正在校验文件完整性…', 'Verifying package checksum…'),
        installing: uiText('正在安装新版本…', 'Installing update…')
      };
      if (progressText[instStatus]) {
        msgEl.textContent = progressText[instStatus];
      } else if (instStatus === 'completed') {
        msgEl.textContent = uiText(`已安装 v${targetVer}，伴生进程正在重载生效，无需重启客户端。`, `Installed v${targetVer}. Reloading automatically without restarting the client.`);
      } else if (instStatus === 'failed' || instStatus === 'rolled-back') {
        const baseErr = instStatus === 'rolled-back'
          ? uiText('更新失败，已回滚至当前版本。', 'Update failed and rolled back.')
          : uiText('更新失败，请稍后重试或前往发布页下载。', 'Update failed. Retry or download from the release page.');
        msgEl.textContent = updateBannerInstallState?.error ? `${baseErr} (${updateBannerInstallState.error})` : baseErr;
      } else {
        const summary = extractUpdateSummary(updateNotice?.notes);
        msgEl.textContent = summary || (updateNotice?.canInstall
          ? uiText('包含问题修复与客户端适配更新，支持热更新，无需重启客户端。', 'Includes fixes and client compatibility updates with in-place hot update.')
          : uiText('请前往发布页查看更新说明和安装方法。', 'See the release page for notes and installation instructions.'));
      }

      const actions = document.createElement('div');
      actions.setAttribute('style', 'display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;padding-top:1px');
      const makeBtn = (label, variant, testId, onClick) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = label;
        btn.dataset.testid = testId;
        btn.setAttribute('style', variant === 'primary'
          ? 'padding:5px 11px;border-radius:7px;border:1px solid transparent;background:var(--primary);color:var(--primary-foreground,#fff);cursor:pointer;font:inherit;font-weight:var(--agy-fw-medium,500)'
          : variant === 'secondary'
            ? 'padding:5px 10px;border-radius:7px;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);cursor:pointer;font:inherit'
            : 'padding:5px 8px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--muted-foreground);cursor:pointer;font:inherit');
        btn.addEventListener('click', onClick);
        return btn;
      };

      if (!isInstalling && instStatus !== 'completed') {
        actions.append(
          makeBtn(uiText('忽略此版本', 'Skip version'), 'ghost', 'agy-update-banner-dismiss', () => { void dismissUpdate(targetVer); })
        );
        if (!onAuthRoute || (updateNotice?.canInstall && releaseHref)) {
          actions.append(
            makeBtn(uiText('更新说明', 'Release notes'), 'secondary', 'agy-update-banner-notes', () => { openUpdateSettings(); })
          );
        }
        if (updateNotice?.canInstall) {
          actions.append(
            makeBtn(
              (instStatus === 'failed' || instStatus === 'rolled-back') ? uiText('重试更新', 'Retry') : uiText('立即更新', 'Update now'),
              'primary',
              'agy-update-banner-install',
              () => { void installAvailableUpdate(targetVer); }
            )
          );
        } else if (releaseHref) {
          actions.append(
            makeBtn(uiText('查看发布页', 'View release'), 'primary', 'agy-update-banner-release', () => {
              openExternalUrl(releaseHref);
            })
          );
        }
      } else if (instStatus === 'completed') {
        actions.append(
          makeBtn(uiText('知道了', 'Done'), 'secondary', 'agy-update-banner-done', () => {
            dismissedInstallingUpdateAttemptId = 0;
            updateBannerInstallState = null;
            updateNotice = { ...(updateNotice || {}), status: 'current', version: targetVer };
            hideUpdateBanner();
            emit();
          })
        );
      }

      host.append(head, msgEl);
      if (actions.children.length > 0) host.append(actions);
      document.body.append(host);
      updateBannerCleanup = () => { host.remove(); };
    }
    function checkForUpdateNotice({ force = false } = {}) {
      if (disposed) return Promise.resolve(null);
      if (loadingUpdateCheck && !force) return loadingUpdateCheck;
      const seq = ++updateCheckSeq;
      const reqPromise = request('update.autoCheck', { clientVersion: detectClientVersion(), force: force === true })
        .then(next => {
          if (disposed || seq !== updateCheckSeq || !next || typeof next !== 'object') return next;
          const activeChannel = options.updateChannel === 'beta' ? 'beta' : 'stable';
          if (next.channel && next.channel !== activeChannel) return next;
          updateNotice = next;
          void maybeAutoInstallUpdate();
          syncUpdateBanner();
          emit();
          return next;
        })
        .catch(() => null)
        .finally(() => { if (loadingUpdateCheck === reqPromise) loadingUpdateCheck = null; });
      loadingUpdateCheck = reqPromise;
      return reqPromise;
    }
    const DASHBOARD_QUOTA_STALE_MS = 15000;
    const loadDashboard = (force = false, { refreshQuota = true, replacePending = false, skipKnownVersion = false, sinceMs = 0 } = {}) => {
      const isForce = Boolean(force);
      const reqSinceMs = Number.isFinite(sinceMs) && sinceMs > 0 ? Math.floor(sinceMs) : 0;
      if (isForce && refreshQuota) refreshCodexQuota(true);
      const nowMs = Date.now();
      const shouldForceQuota = Boolean(isForce);
      const shouldRefreshQuota = Boolean(isForce || !currentQuota() || nowMs - lastAccountAt > DASHBOARD_QUOTA_STALE_MS);
      if (options.enabled && refreshQuota && shouldRefreshQuota) {
        void refreshAccount(shouldForceQuota).catch(() => null);
      }
      const needsWiderWindow = reqSinceMs < loadingDashboardSinceMs;
      if (!replacePending && loadingDashboard && (!isForce || loadingDashboardForce) && !needsWiderWindow) return loadingDashboard;
      const seq = ++dashboardReqSeq;
      const cap = adapter.capabilities?.() || {};
      const sameWindow = (dashboard?.windowSinceMs || 0) === reqSinceMs;
      const knownDataVersion = !isForce && !skipKnownVersion && sameWindow && Number.isInteger(dashboard?.dataVersion) && Array.isArray(dashboard?.requests)
        ? dashboard.dataVersion
        : undefined;
      const supportsCompactRows = typeof globalThis.__agyDashboard?.decodeCompactRows === 'function';
      const reqPromise = request('dashboard', {
        force: isForce,
        accountKey: cap.email || '',
        ...(reqSinceMs > 0 ? { sinceMs: reqSinceMs } : {}),
        ...(supportsCompactRows ? { compactRows: true } : {}),
        ...(knownDataVersion != null ? { knownDataVersion } : {})
      }).then(rawData => {
        let data = rawData;
        if (data && (data.compactRequests || data.compactErrors)) {
          const decodeRows = globalThis.__agyDashboard?.decodeCompactRows;
          if (typeof decodeRows !== 'function') throw new Error(t('连接中断'));
          const { compactRequests, compactErrors, ...rest } = data;
          data = {
            ...rest,
            ...(compactRequests ? { requests: decodeRows(compactRequests) } : {}),
            ...(compactErrors ? { errors: decodeRows(compactErrors) } : {})
          };
        }
        if (seq === dashboardReqSeq) {
          const fxChanged = adoptFxRate(data?.fxRate, { rates: data?.fxRates });
          if (data?.unchanged === true) {
            if (data?.dataVersion != null && dashboard?.dataVersion === data.dataVersion && Array.isArray(dashboard?.requests)) {
              const { unchanged: _omitUnchanged, ...meta } = data;
              dashboard = { ...meta, requests: dashboard.requests, errors: dashboard.errors, accountEmails: dashboard.accountEmails, days: dashboard.days };
            } else if (!skipKnownVersion) {
              return loadDashboard(isForce, { refreshQuota: false, replacePending: true, skipKnownVersion: true, sinceMs: reqSinceMs });
            } else {
              throw new Error(t('连接中断'));
            }
          } else {
            dashboard = data?.dataVersion != null && dashboard?.dataVersion === data.dataVersion && Array.isArray(dashboard?.requests)
              ? { ...data, requests: dashboard.requests, errors: dashboard.errors, accountEmails: dashboard.accountEmails, days: data.days ?? dashboard.days }
              : data;
          }
          if (data?.quotaHistory && typeof data.quotaHistory === 'object') quotaHistoryCache = data.quotaHistory;
          if (data?.quotaSnapshots && typeof data.quotaSnapshots === 'object') quotaSnapshotsCache = data.quotaSnapshots;
          if (fxChanged && activeCurrencyCode() !== 'USD') mount();
          emit();
        }
        return dashboard || data;
      }).finally(() => {
        if (loadingDashboard === reqPromise) {
          loadingDashboard = null;
          loadingDashboardForce = false;
          loadingDashboardSinceMs = 0;
        }
      });
      loadingDashboard = reqPromise;
      loadingDashboardForce = isForce;
      loadingDashboardSinceMs = reqSinceMs;
      return reqPromise;
    };
    const setBeamPreview = next => {
      beamPreview = Boolean(next && options.enabled && options.composerWorkingBeam);
      mount();
      emit();
    };
    const setSidebarBeamPreview = next => {
      sidebarBeamPreview = Boolean(next && options.enabled && (options.sidebarRunningBeam || options.sidebarRunningGroup));
      sidebarMonitor?.sync?.(true);
      mount();
      emit();
    };
    const openUpdateSettings = () => {
      if (isAuthScreenRoute()) {
        const releaseHref = safeExternalHttpsUrl(updateNotice?.releaseUrl);
        if (releaseHref) {
          openExternalUrl(releaseHref);
        }
        return;
      }
      expandUpdateNotes = true;
      scrollToAbout = true;
      hideUpdateBanner();
      openManagementTab('settings');
    };
    const activeQuotaTone = () => {
      const q = resolveComposerQuota('', options.composerQuotaHaloWindow);
      if (!q) return '';
      const pct = Math.max(0, Math.min(100, q.fraction * 100));
      return pct < 20 ? 'critical' : pct < 50 ? 'warning' : 'ok';
    };
    const panelBindings = {
      ...(typeof k0 !== 'undefined' ? { k0 } : {}),
      ...(typeof HC !== 'undefined' ? { HC } : {}),
      ...(typeof IC !== 'undefined' ? { IC } : {}),
      ...(typeof JC !== 'undefined' ? { JC } : {}),
      ...(typeof Uy !== 'undefined' ? { Uy } : {}),
      ...(typeof XP !== 'undefined' ? { XP } : {}),
      ...(typeof UP !== 'undefined' ? { UP } : {}),
      ...(typeof TP !== 'undefined' ? { TP } : {}),
      ...(typeof VP !== 'undefined' ? { VP } : {}),
      ...(typeof dq !== 'undefined' ? { dq } : {}),
      ...(typeof Sy !== 'undefined' ? { Sy } : {}),
      ...(typeof kT !== 'undefined' ? { kT } : {}),
      ...(typeof lT !== 'undefined' ? { lT } : {}),
      ...(typeof mT !== 'undefined' ? { mT } : {}),
      ...(typeof nT !== 'undefined' ? { nT } : {}),
      ...(typeof Wz !== 'undefined' ? { Wz } : {}),
      ...(globalThis.__agyNativeBindings && typeof globalThis.__agyNativeBindings === 'object' ? globalThis.__agyNativeBindings : {})
    };
    let webdavSubmitted = 0, webdavAccepted = 0;
    let panels = null;
    let panelsLoadPromise = null;
    let panelsLoadScheduled = false;
    let panelsLoadRetryAfter = 0;
    const createPanelsEnv = () => ({ adapter, motion, bindings: panelBindings, t, version, defaults, project:globalThis.__agyProject, platform:typeof globalThis.__agyPlatform==='string'?globalThis.__agyPlatform:'', state:()=>state||lastConversation, options:()=>options, fxRate:()=>currentFxRate(), fxRates:()=>currentFxRates(), account:()=>currentQuota()?.response||null, codexQuota:()=>codexQuotaEnabled()?codexQuota:null, refreshCodexQuota, accountFetchedAt:()=>currentQuota()?.fetchedAt||null, quotaHistory:()=>quotaHistoryCache, quotaSnapshots:()=>quotaSnapshotsCache, loadQuotaHistory, removeQuotaSnapshot, ensureCalendarLoaded, accounts:windowAccounts, proxyStatus:()=>proxyStatus, macDirectLauncher:()=>macDirectLauncher, windowsDirectLauncher:()=>windowsDirectLauncher,
      currentState:()=>state?.conversationId===currentId()?state:null,
      beamPreview:()=>beamPreview, setBeamPreview,
      sidebarBeamPreview:()=>sidebarBeamPreview, setSidebarBeamPreview,
      quotaTone:activeQuotaTone,
      updateNotice:()=>updateNotice, updateInstallState:()=>updateBannerInstallState,
      consumeExpandUpdateNotes:()=>{const next=expandUpdateNotes;expandUpdateNotes=false;return next;},
      consumeScrollToAbout:()=>{const next=scrollToAbout;scrollToAbout=false;return next;},
      openUpdateSettings,
      syncUpdateNotice:next=>{if(next===null){updateCheckSeq+=1;loadingUpdateCheck=null;updateNotice=null;syncUpdateBanner();emit();}else if(next&&typeof next==='object'){updateNotice=next;syncUpdateBanner();emit();}},
      syncUpdateResult:res=>{if(res&&['available','current'].includes(res.status)){const sameChannel=!res.channel||!updateNotice?.channel||res.channel===updateNotice.channel;updateNotice={...res,prerelease:Boolean(res.prerelease),dismissedVersion:res.dismissedVersion??(sameChannel?(updateNotice?.dismissedVersion||''):'')};syncUpdateBanner();emit();}},
      dismissUpdate, installAvailableUpdate, checkForUpdateNotice,
      loginSession:()=>adapter.loginSession?.()||{active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false},
      onLoginSessionChange:cb=>adapter.onLoginSessionChange?.(cb),
      switchLoginToAuthCode:(opts={openBrowser:false})=>adapter.switchAccountLoginToAuthCode?adapter.switchAccountLoginToAuthCode({openBrowser:Boolean(opts?.openBrowser)}):Promise.resolve({active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false}),
      submitLoginAuthCode:(code='')=>adapter.submitAccountLoginAuthCode?adapter.submitAccountLoginAuthCode(code):Promise.resolve({accepted:false,retryError:''}),
      cancelAccountLogin,
      dashboard:()=>dashboard, estimates:()=>currentQuota()?.estimates||[], capabilities:()=>adapter.capabilities?.(), settingsError:()=>settingsError, customFontError:()=>describeFontError(fontSaveError||customFontError), customFontNotice:()=>customFontAccessError?uiText(`系统字体列表读取失败（${describeFontError(customFontAccessError)}），当前字体已通过字形检测。`,`The system font list could not be read (${describeFontError(customFontAccessError)}); this font passed glyph detection.`):'', loadLocalFonts, localizeFonts, pauseFontLocalization, fontInfo, refreshState:refresh, change:changeSettings, resetSettings: async () => {
        try {
          const prevPricingMode = options.pricingMode;
          const prevIncludeCliUsage = Boolean(options.includeCliUsage);
          const prevIncludeT3Acp = Boolean(options.includeT3Acp);
          const prevIncludeOrcaAcp = Boolean(options.includeOrcaAcp);
          const prevIncludeExternalAcp = Boolean(options.includeExternalAcp);
          const prevExtraAcpKey = `${JSON.stringify(options.extraAcpDirs || [])}|${JSON.stringify(options.disabledAcpSourceIds || [])}`;
          const prevSharedQuotaPool = Boolean(options.syncSharedQuotaPool);
          const prevProxy = `${options.proxyEnabled}|${options.proxyUrl}|${options.proxyBypass}|${options.proxyForceHttp1}`;
          const cssActiveSeqBefore = hostCustomCssActiveSeq;
          const cssThemeSeqBefore = hostCustomCssThemeSeq;
          let next;
          try { next = await request('settings.reset'); } catch { next = await request('settings.set', { settings: defaults }); }
          await acceptSettings(next, { cssActiveSeqBefore, cssThemeSeqBefore });
          fontSaveError = null; customFontKey = '';
          applyOptions(); settingsError = ''; mount();
          const acpUsageResetChanged = Boolean(options.includeCliUsage) !== prevIncludeCliUsage
            || Boolean(options.includeT3Acp) !== prevIncludeT3Acp
            || Boolean(options.includeOrcaAcp) !== prevIncludeOrcaAcp
            || Boolean(options.includeExternalAcp) !== prevIncludeExternalAcp
            || `${JSON.stringify(options.extraAcpDirs || [])}|${JSON.stringify(options.disabledAcpSourceIds || [])}` !== prevExtraAcpKey;
          if (acpUsageResetChanged) {
            void loadDashboard(true, { refreshQuota: false }).catch(() => {});
            void observeQuota(currentQuota()).catch(() => {});
          } else if (options.pricingMode !== prevPricingMode || Boolean(options.syncSharedQuotaPool) !== prevSharedQuotaPool) {
            void loadDashboard(false, { refreshQuota: needsBackgroundQuotaSync() }).catch(() => {});
          }
          if (options.pricingMode !== prevPricingMode || Boolean(options.syncSharedQuotaPool) !== prevSharedQuotaPool) {
            void observeQuota(currentQuota()).catch(() => {});
            void refresh();
          }
          if (`${options.proxyEnabled}|${options.proxyUrl}|${options.proxyBypass}|${options.proxyForceHttp1}` !== prevProxy) {
            void loadProxyStatus().catch(() => {});
          }
          syncTaskbarBadge();
          emit();
        } catch (error) {
          settingsError = error.message;
          emit();
        }
      }, customCssText: () => liveCustomCss, customCssTheme: () => liveCustomCssTheme, loadCustomCss: async themeId => {
        const payload = typeof themeId === 'string' && themeId ? { themeId } : {};
        const res = await request('customCss.get', payload);
        return adoptCustomCssReply(res);
      }, saveCustomCss: async (css, themeId) => {
        const payload = { css: String(css ?? '') };
        if (typeof themeId === 'string' && themeId) payload.themeId = themeId;
        const res = await request('customCss.set', payload);
        return adoptCustomCssReply(res);
      }, createCustomCssTheme: async name => {
        const payload = name && typeof name === 'object'
          ? { name: String(name.name ?? ''), ...(typeof name.css === 'string' ? { css: name.css } : {}) }
          : { name: String(name ?? '') };
        const res = await request('customCss.createTheme', payload);
        return adoptCustomCssReply(res, { updateSettingsTheme: true });
      }, deleteCustomCssTheme: async id => {
        const themeId = id && typeof id === 'object' ? String(id.themeId ?? id.id ?? '') : String(id ?? '');
        const res = await request('customCss.deleteTheme', { themeId });
        return adoptCustomCssReply(res, { updateSettingsTheme: Boolean(res?.switchedToDefault || res?.activeTheme) });
      }, resetCustomCssTheme: async id => {
        const themeId = id && typeof id === 'object' ? String(id.themeId ?? id.id ?? '') : String(id ?? '');
        const payload = themeId ? { themeId } : {};
        const res = await request('customCss.resetTheme', payload);
        return adoptCustomCssReply(res);
      }, webdav: async (action, payload) => {
        const revision = action === 'configure' || action === 'apply' ? ++webdavSubmitted : 0;
        const cssActiveSeqBefore = hostCustomCssActiveSeq;
        const cssThemeSeqBefore = hostCustomCssThemeSeq;
        const result = await request(`webdav.${action}`, payload, action === 'upload' ? 180000 : 60000);
        if (revision && result.settings && revision < webdavAccepted) return result;
        if (revision && result.settings) webdavAccepted = revision;
        if (action === 'configure' && result.settings) {
          const config = Object.fromEntries(Object.entries(result.settings).filter(([key]) => key.startsWith('webdav')));
          options = { ...options, ...config };
          emit();
        } else if (result.settings) {
          await acceptSettings(result.settings, { cssActiveSeqBefore, cssThemeSeqBefore });
          applyOptions();
          mount();
        }
        if (result.restored) {
          if (options.multiAccount && result.diff?.accounts?.length) void loadAccounts().catch(() => {});
          void refresh();
          void loadDashboard(true, { refreshQuota: false }).catch(() => {});
        }
        return result;
      }, exportSettings: async () => {
        const payload = await request('settings.export');
        const json = JSON.stringify({
          format: payload.format,
          schemaVersion: payload.schemaVersion,
          pluginVersion: payload.pluginVersion,
          exportedAt: payload.exportedAt,
          settings: payload.settings
        }, null, 2) + '\n';
        const hasBlob = typeof globalThis.Blob === 'function' && typeof globalThis.URL?.createObjectURL === 'function';
        const url = hasBlob
          ? globalThis.URL.createObjectURL(new globalThis.Blob([json], { type: 'application/json;charset=utf-8' }))
          : `data:application/json;charset=utf-8,${encodeURIComponent(json)}`;
        const link = document.createElement('a');
        link.href = url;
        link.download = 'agy-powertools-settings.json';
        if (link.style) link.style.display = 'none';
        if (document.body?.appendChild) document.body.appendChild(link);
        else document.body?.append?.(link);
        link.click?.();
        link.remove?.();
        if (url.startsWith('blob:')) setTimeout(() => { try { globalThis.URL.revokeObjectURL(url); } catch {} }, 1500);
        return { ok: true, strippedProxyAuth: Boolean(payload.strippedProxyAuth) };
      }, importSettings: async rawText => {
        const describeImportError = error => {
          const code = error?.code || '';
          switch (code) {
            case 'empty-file': return uiText('配置文件内容为空', 'Settings file is empty');
            case 'too-large': return uiText('配置文件过大，最大支持 128 KB', 'Settings file is too large (max 128 KB)');
            case 'invalid-json': return uiText('配置文件 JSON 格式无效', 'Invalid JSON in settings file');
            case 'invalid-data': return uiText('配置数据格式无效', 'Invalid settings data format');
            case 'invalid-format': return uiText('不支持的配置文件格式', 'Unsupported settings file format');
            case 'unsupported-version': return uiText('不支持的配置文件版本', 'Unsupported settings file version');
            case 'missing-settings': return uiText('配置文件缺少有效的设置项', 'Settings file is missing a valid settings object');
            case 'no-applicable-settings': return uiText('未找到可应用的有效设置项', 'No applicable settings found in file');
            default: return toTw(error?.message || '');
          }
        };
        const failImport = code => {
          const err = new Error(describeImportError({ code }));
          err.code = code;
          throw err;
        };
        if (typeof rawText !== 'string' || !rawText.trim()) failImport('empty-file');
        const byteSize = typeof globalThis.TextEncoder === 'function' ? new globalThis.TextEncoder().encode(rawText).length : rawText.length;
        if (byteSize > 128 * 1024) failImport('too-large');
        const prevPricingMode = options.pricingMode;
        const prevSharedQuotaPool = Boolean(options.syncSharedQuotaPool);
        const prevProxy = `${options.proxyEnabled}|${options.proxyUrl}|${options.proxyBypass}|${options.proxyForceHttp1}`;
        const cssActiveSeqBefore = hostCustomCssActiveSeq;
        const cssThemeSeqBefore = hostCustomCssThemeSeq;
        let res;
        try {
          res = await request('settings.import', { payload: rawText });
        } catch (error) {
          const localized = new Error(describeImportError(error));
          if (error?.code) localized.code = error.code;
          throw localized;
        }
        let finalSettings = res?.settings && typeof res.settings === 'object' ? { ...res.settings } : {};
        const importedKeys = Array.isArray(res?.importedKeys) ? res.importedKeys : [];
        const importedCustomFont = importedKeys.includes('customFont');
        let missingFont = '';
        if (importedCustomFont && typeof finalSettings.customFont === 'string' && finalSettings.customFont.trim()) {
          if (fontSaveError || customFontError) installedFontFamilies = null;
          try {
            await checkCustomFont(finalSettings.customFont);
          } catch {
            missingFont = finalSettings.customFont.trim();
            try {
              const cleared = await request('settings.set', { settings: { customFont: '', customFontWeight: 0 } });
              if (cleared && typeof cleared === 'object') finalSettings = cleared;
              else finalSettings = { ...finalSettings, customFont: '', customFontWeight: 0 };
            } catch {
              finalSettings = { ...finalSettings, customFont: '', customFontWeight: 0 };
            }
          }
        }
        await acceptSettings(finalSettings, { cssActiveSeqBefore, cssThemeSeqBefore });
        if (importedCustomFont) {
          fontSaveError = null;
          customFontError = null;
          customFontKey = '';
        }
        applyOptions();
        settingsError = '';
        if (importedCustomFont) await syncCustomFont();
        mount();
        if (options.pricingMode !== prevPricingMode || Boolean(options.syncSharedQuotaPool) !== prevSharedQuotaPool) {
          void loadDashboard(true, { refreshQuota: false }).catch(() => {});
          void observeQuota(currentQuota()).catch(() => {});
          void refresh();
        }
        if (`${options.proxyEnabled}|${options.proxyUrl}|${options.proxyBypass}|${options.proxyForceHttp1}` !== prevProxy) {
          dismissedProxyBannerKey = '';
          void loadProxyStatus().catch(() => {});
        } else {
          syncProxyBanner();
        }
        syncUpdateBanner();
        syncTaskbarBadge();
        sidebarMonitor?.sync?.();
        syncBetaAi();
        emit();
        return {
          ok: true,
          appliedCount: res?.appliedCount || 0,
          skippedKeys: Array.isArray(res?.skippedKeys) ? res.skippedKeys : [],
          strippedProxyAuth: Boolean(res?.strippedProxyAuth),
          missingFont
        };
      }, request, loadDashboard, loadAccounts, switchAccount, switchingInProgress: () => switchingInProgress || checkingSwitch || Boolean(accountsState?.switchPending), startAddAccount, renameAccount, setAccountNote, setAccountDisabled, reorderAccounts, removeAccount, refreshAccountQuotas, refreshAccountCredentials, loadProxyStatus, testProxy, detectProxies, relaunchWithProxy, canRestartAntigravity, restartAntigravity, dismissProxyBanner, isRemoteSsh: isRemoteSshWindow, loadSyncStatus: () => request('sync.status'), runUsageSync: async () => { const cap = adapter.capabilities?.() || {}; const res = await request('sync.run', { accountKey: cap.email || '', forceSsh: true }); await loadDashboard(true, { refreshQuota: false }).catch(() => {}); return res; }, refreshMacDirectLauncher, createMacDirectLauncher, removeMacDirectLauncher, revealMacDirectLauncher, refreshWindowsDirectLauncher, createWindowsDirectLauncher, removeWindowsDirectLauncher, revealWindowsDirectLauncher,
      betaProvidersList: () => request('beta.providersList', {}, 10000),
      betaProviderSave: payload => {
        const raw = payload && typeof payload === 'object' ? payload : {};
        const src = raw.provider && typeof raw.provider === 'object' ? raw.provider : raw;
        const providerId = typeof src.id === 'string' && src.id.trim()
          ? src.id.trim()
          : (typeof raw.providerId === 'string' ? raw.providerId.trim() : '');
        const providerObj = { ...src, ...(providerId ? { id: providerId } : {}) };
        const flat = { ...src };
        delete flat.id;
        return request('beta.providerSave', {
          ...flat,
          ...(providerId ? { providerId } : {}),
          provider: providerObj
        }, 10000);
      },
      betaProviderDelete: async id => {
        const providerId = id && typeof id === 'object'
          ? String(id.providerId ?? id.id ?? '').trim()
          : String(id ?? '').trim();
        const res = await request('beta.providerDelete', { providerId }, 10000);
        if (res?.settings && typeof res.settings === 'object') {
          options = { ...defaults, ...res.settings };
          hostCustomCssActive = undefined;
          syncCustomCss();
          emit();
        }
        return res;
      },
      betaAiListModels: payload => request('beta.aiListModels', payload || {}, 20000),
      betaAiTest: payload => request('beta.aiTest', payload || {}, 25000),
      betaListModels: payload => request('beta.aiListModels', payload || {}, 20000),
      betaTestConnection: payload => request('beta.aiTest', payload || {}, 25000),
      betaClearTranslateCache: () => request('beta.clearTranslateCache', {}, 10000).then(res => {
        if (res?.ok) betaAiCtrl?.clearTranslationMemo?.();
        return res;
      }),
      saveSidebarTitlePrompt: prompt => changeSettings({ betaSidebarTitlePrompt: prompt }, { throwOnError: true }),
      retitleConversation,
      currentConversationId: () => currentId(),
      externalWorkers: () => externalWorkersSnapshot,
      externalWorkersForConversation: getExternalWorkersForConv,
      listExternalWorkers: fetchExternalWorkers,
      listCompanionMods: () => request('mods.list', {}, 10000),
      listAcpSources: (opts = {}) => request('acpSources.list', opts, 10000),
      getExternalWorkerStatus: opts => {
        const payload = opts && typeof opts === 'object' ? { ...opts } : (opts ? { sessionId: String(opts) } : {});
        return request('external.workers.status', payload, 10000).then(res => {
          if (res?.ok && !payload.sessionId) {
            if (payload.conversationId) {
              rememberExternalWorkersForConv(payload.conversationId, res);
            } else {
              applyGlobalExternalWorkerStatus(res);
            }
          }
          return res;
        });
      },
      getExternalWorkerDetail: sessionId => request('external.workers.detail', { sessionId: String(sessionId || '') }, 10000),
      sendExternalWorkerMessage: (sessionId, prompt, permission) => request('external.workers.send', { sessionId: String(sessionId || ''), prompt: String(prompt || ''), ...(permission !== undefined ? { permission } : {}) }, 15000),
      abortExternalWorker: sessionId => {
        const id = sessionId && typeof sessionId === 'object' ? String(sessionId.sessionId ?? '').trim() : String(sessionId ?? '').trim();
        return request('external.workers.abort', { sessionId: id }, 10000);
      },
      clearExternalWorkers: opts => {
        const unattributedOnly = Boolean(opts && typeof opts === 'object' && opts.unattributedOnly);
        const convId = !unattributedOnly && opts && typeof opts === 'object' ? String(opts.conversationId || '').trim() : '';
        const payload = unattributedOnly ? { unattributedOnly: true } : (convId ? { conversationId: convId } : {});
        return request('external.workers.clear', payload, 10000).then(res => {
          if (res?.ok !== false) {
            const retainedRecent = Array.isArray(res?.recent) ? res.recent : [];
            const retainedIds = new Set(retainedRecent.map(w => String(w?.sessionId || '')).filter(Boolean));
            if (unattributedOnly) {
              const keepAfterUnattributedClear = list => (Array.isArray(list) ? list : []).filter(w => {
                const pid = String(w?.parentConversationId || '').trim();
                const sid = String(w?.sessionId || '').trim();
                return Boolean(pid) || retainedIds.has(sid);
              });
              for (const [cidKey, prev] of externalWorkersByConv) {
                if (!prev) continue;
                rememberExternalWorkersForConv(cidKey, {
                  ...prev,
                  recent: keepAfterUnattributedClear(prev.recent)
                });
              }
              if (externalWorkersSnapshot && typeof externalWorkersSnapshot === 'object') {
                const nextRecent = keepAfterUnattributedClear(externalWorkersSnapshot.recent || externalWorkersSnapshot.recentWorkers);
                externalWorkersSnapshot = { ...externalWorkersSnapshot, recent: nextRecent, recentWorkers: nextRecent };
              }
            } else if (convId) {
              const prev = externalWorkersByConv.get(convId);
              if (prev) rememberExternalWorkersForConv(convId, {
                ...prev,
                recent: [...retainedRecent, ...prev.recent.filter(w => !String(w?.parentConversationId || '').trim())]
              });
              if (externalWorkersSnapshot && typeof externalWorkersSnapshot === 'object') {
                const filterOutCleared = list => (Array.isArray(list) ? list : []).filter(w => {
                  const pid = String(w?.parentConversationId || '').trim();
                  const sid = String(w?.sessionId || '').trim();
                  return pid !== convId || retainedIds.has(sid);
                });
                const nextRecent = filterOutCleared(externalWorkersSnapshot.recent || externalWorkersSnapshot.recentWorkers);
                externalWorkersSnapshot = { ...externalWorkersSnapshot, recent: nextRecent, recentWorkers: nextRecent };
              }
            } else {
              externalWorkersByConv.clear();
              if (externalWorkersSnapshot && typeof externalWorkersSnapshot === 'object') {
                const nextActive = Array.isArray(res?.active) ? res.active : (externalWorkersSnapshot.active || externalWorkersSnapshot.activeWorkers || []);
                externalWorkersSnapshot = { ...externalWorkersSnapshot, active: nextActive, activeWorkers: nextActive, recent: retainedRecent, recentWorkers: retainedRecent };
              }
            }
          }
          return res;
        });
      },
      deleteExternalWorker: sessionId => {
        const id = sessionId && typeof sessionId === 'object' ? String(sessionId.sessionId ?? '').trim() : String(sessionId ?? '').trim();
        return request('external.workers.delete', { sessionId: id }, 10000);
      },
      openExternalSubagent, closeExternalSubagent, activateAuxSubagentTab, deactivateAuxSubagentTab, isAuxSubagentSelected, auxSubagentMeta, setAuxSubagentMeta, expandExternalSubagentFullscreen, dockExternalSubagent, selectAuxSubagent, activeAuxSubagent, getAuxPaneWidth, setAuxPaneWidth, consumeRequestedExternalSubagent, externalReturnPath, returnFromPowertools,
      openNativeSettings, cancelAutoSwitch, openManagementTab, consumeRequestedTab, managementNavigationRevision:()=>managementNavigationRevision, isTurnRunning, navigateTurn:turn=>adapter.navigateTurn?.(turn),
      subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener);}, revision:()=>revision });
    const initPanelsIfReady = () => {
      if (!panels && typeof globalThis.__agyPanels === 'function') {
        panels = globalThis.__agyPanels(createPanelsEnv());
        return true;
      }
      return Boolean(panels);
    };
    initPanelsIfReady();
    const currentId = () => extractConversationIdFromPath(location.pathname);
    const isWindowFocused = () => (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
    const unfocusedFinishedIds = new Set();
    const stateCache = new Map();
    const prefetchCooldown = new Map();
    const conversationCacheLimit = 32;
    const rememberState = (id, value) => {
      if (!id || !value) return;
      stateCache.delete(id);
      stateCache.set(id, value);
      if (stateCache.size > conversationCacheLimit) {
        const oldest = stateCache.keys().next().value;
        stateCache.delete(oldest);
        prefetchCooldown.delete(oldest);
      }
    };
    const turnToolCount = t => (Number.isInteger(t?.toolCallCount) ? t.toolCallCount : (Array.isArray(t?.toolCalls) ? t.toolCalls.length : 0));
    const turnToolDetailsCache = new Map();
    const turnToolDetailsInflight = new Map();
    const turnIdentityKey = (cid, turn) => (
      cid && Number.isInteger(turn?.stepIndexStart) ? `${cid}:${turn.stepIndexStart}` : ''
    );
    const turnToolDetailsKey = (cid, turn) => (
      cid && Number.isInteger(turn?.stepIndexStart)
        ? `${cid}:${turn.stepIndexStart}:${turn.stepIndexEnd ?? ''}:${turnToolCount(turn)}`
        : ''
    );
    const loadTurnToolDetails = (cid, turn) => {
      const key = turnToolDetailsKey(cid, turn);
      if (!key || disposed) return Promise.resolve([]);
      if (turnToolDetailsCache.has(key)) {
        const cached = turnToolDetailsCache.get(key);
        turnToolDetailsCache.delete(key);
        turnToolDetailsCache.set(key, cached);
        return Promise.resolve(cached);
      }
      if (turnToolDetailsInflight.has(key)) return turnToolDetailsInflight.get(key);
      const task = request('turn.toolDetails', { conversationId: cid, stepIndexStart: turn.stepIndexStart })
        .then(res => {
          const groups = Array.isArray(res?.toolGroups) ? res.toolGroups : [];
          if (!disposed && (groups.length > 0 || turnToolCount(turn) === 0)) {
            turnToolDetailsCache.delete(key);
            turnToolDetailsCache.set(key, groups);
            if (turnToolDetailsCache.size > 16) turnToolDetailsCache.delete(turnToolDetailsCache.keys().next().value);
          }
          return groups;
        })
        .finally(() => { turnToolDetailsInflight.delete(key); });
      turnToolDetailsInflight.set(key, task);
      return task;
    };
    const extractConversationPreview = reply => {
      if (!reply || typeof reply !== 'object') return null;
      const turns = Array.isArray(reply.turns) ? reply.turns : [];
      const lastTurn = turns.length ? turns[turns.length - 1] : null;
      const prompt = String(lastTurn?.prompt || lastTurn?.promptTitle || '').trim();
      const assistantPreview = String(lastTurn?.assistantPreview || '').trim();
      const progress = reply.progress && typeof reply.progress === 'object' ? reply.progress : null;
      const progressText = progress?.status === 'running'
        ? String(progress.phaseDetail || progress.current || progress.title || '').trim()
        : '';
      const timeMs = Number(lastTurn?.completedAtMs || lastTurn?.startedAtMs || 0);
      if (!prompt && !assistantPreview && !progressText && !turns.length) return null;
      return {
        turnCount: turns.length,
        turnNumber: Number(lastTurn?.turnNumber || turns.length || 0),
        prompt: prompt.slice(0, 220),
        assistantPreview: assistantPreview.slice(0, 320),
        progressText: progressText.slice(0, 180),
        timeMs: Number.isFinite(timeMs) && timeMs > 0 ? timeMs : 0
      };
    };
    const previewInflight = new Map();
    const lastSentRcRev = new Map();
    const rememberSentRcRev = (cid, rev) => {
      if (!cid || !(rev > 0)) return;
      lastSentRcRev.delete(cid);
      lastSentRcRev.set(cid, rev);
      if (lastSentRcRev.size > 64) lastSentRcRev.delete(lastSentRcRev.keys().next().value);
    };
    const attachRemoteTrajectoryIfChanged = (cid, snap) => {
      if (!cid || !snap?.data || snap.data.oversized) return {};
      if (lastSentRcRev.get(cid) === snap.rev) return {};
      rememberSentRcRev(cid, snap.rev);
      return { remoteTrajectory: { rev: snap.rev, data: snap.data } };
    };
    const rollbackSentRcRev = (cid, extra) => {
      const rev = extra?.remoteTrajectory?.rev;
      if (cid && rev > 0 && lastSentRcRev.get(cid) === rev) lastSentRcRev.delete(cid);
    };
    const getCachedConversationPreview = id => {
      if (!id) return null;
      const cached = (state?.conversationId === id ? state : null) || stateCache.get(id) || null;
      return extractConversationPreview(cached);
    };
    const loadConversationPreview = id => {
      if (!id || disposed || !options.enabled) return Promise.resolve(null);
      if (previewInflight.has(id)) return previewInflight.get(id);
      const cached = (state?.conversationId === id ? state : null) || stateCache.get(id) || null;
      const knownRev = Number(cached?.stateRev || 0);
      const sshWindowAccount = isRemoteSshWindow() ? String(adapter.capabilities?.()?.email || '').trim().toLowerCase() : '';
      // Avoid opening full DEBUG remote streams on sidebar hover; rely on host/local cache for rc~ previews.
      const task = request('state', {
        conversationId: id,
        execution: adapter.executionState?.(id),
        ...(knownRev ? { knownRev } : {}),
        ...(sshWindowAccount ? { accountKey: sshWindowAccount } : {})
      }, 6000)
        .then(reply => {
          if (reply && !reply.unchanged) {
            rememberState(id, reply);
            if (id === currentId() && state?.conversationId !== id) {
              state = reply; lastConversation = reply;
            }
            return extractConversationPreview(reply);
          }
          return extractConversationPreview(cached);
        })
        .catch(() => extractConversationPreview(cached))
        .finally(() => previewInflight.delete(id));
      previewInflight.set(id, task);
      return task;
    };
    const consumeUnfocusedFinished = id => {
      if (!id || !unfocusedFinishedIds.delete(id)) return false;
      sidebarMonitor?.noteViewedFinished?.(id);
      return true;
    };
    const sidebarMonitor = typeof globalThis.__agySidebarMonitor === 'function'
      ? globalThis.__agySidebarMonitor({
          document,
          adapter,
          options: () => options,
          currentId,
          isWindowFocused,
          unfocusedFinishedIds: () => [...unfocusedFinishedIds],
          onConversationOpen: id => {
            consumeUnfocusedFinished(id);
            syncTaskbarBadge();
            sidebarMonitor?.sync?.();
          },
          getCachedConversationPreview,
          loadConversationPreview,
          sidebarBeamPreview: () => sidebarBeamPreview,
          quotaTone: activeQuotaTone,
          navigateToConversation,
          icon: (name, size = 14, extra) => (typeof dq === 'function' ? h(dq, { name, size, ...(extra || {}) }) : null)
        })
      : null;
    autoAllowController = typeof installAutoAllow === 'function'
      ? installAutoAllow(document, {
          getOptions: () => options,
          getOriginalText: el => localizer?.originalText?.(el) || '',
          onEvent: info => {
            const entry = { ...info, conversationId: currentId() || '' };
            autoAllowLog.push(entry);
            if (autoAllowLog.length > 50) autoAllowLog.splice(0, autoAllowLog.length - 50);
            try { console.info?.('[agy-powertools][autoAllow]', entry.event, entry.reason || entry.optionKind || '', entry.promptSummary || ''); } catch {}
            void request('autoAllow.log', { entry }).catch(() => {});
          },
          signal: signalController.signal
        })
      : null;
    function createConversationCollapseController() {
      const VIEW_SEL = '[data-testid="conversation-view"]';
      const THINKING_SEL = '[data-testid="thinking-collapsible-trigger"]';
      const THINKING_EXCLUDED_SEL = '[data-testid="subagent-tab-conversation"],[data-testid="side-question-tab-conversation"],[data-agy-powertools-root],[data-agy-ext-root]';
      const MCP_STEP_SEL = '[data-testid="mcp-tool-step"]';
      const MCP_EXCLUDED_SEL = '[data-agy-powertools-root],[data-agy-ext-root]';
      const FOLD_MUTATION_IGNORE_SEL = '[data-agy-powertools-root],[data-agy-ext-root]';
      const MCP_INTERACTIVE_SEL = 'button,a,input,textarea,select,[role="button"]';
      const MCP_ERROR_SEL = '[role="alert"],[data-testid*="error"],[data-status="error"],[data-error="true"],.text-destructive,.text-error,.text-red-500,.text-red-400,.border-destructive,.border-error,.fill-red-200,.stroke-red-600';
      const BLOCKING_OVERLAY_SEL = [
        '[data-testid="agy-quick-popover"]',
        '[data-testid="agy-context-popup"]',
        '[data-testid="agy-stats-popup"]',
        '[data-testid="agy-composer-quota-popover"]',
        '[data-testid="agy-subagent-popover"]',
        '[data-testid="agy-external-target-picker"]',
        '[data-testid="agy-external-permission-popover"]',
        '[data-testid="agy-ext-subagent-switcher-popover"]',
        '[data-testid="agy-ext-subagent-ctx-popover"]',
        '[data-testid="agy-ext-subagent-speed-popover"]',
        '[data-testid="agy-subws-perm-popover"]',
        '[data-testid="agy-account-popover"]',
        '[data-testid="agy-file-context-menu"]',
        '[data-testid="agy-media-context-menu"]',
        '[data-radix-popper-content-wrapper]',
        '[role="dialog"]',
        '[role="menu"]'
      ].join(',');
      const MCP_TERMINAL_STATUSES = new Set([3, 6, 12]);
      const WAITING_TEXT_RE = /^(?:waiting(?:\.\.\.|…)?|等待(?:确认|中)?(?:\.\.\.|…)?)$/i;

      let userCollapsedThinking = new WeakSet();
      let attemptedExpand = new WeakSet();
      let userExpandedMcp = new WeakSet();
      let attemptedCollapse = new WeakSet();
      let programmaticToggle = false;
      let observedView = null;
      let viewObserver = null;
      let pendingViewSync = null;
      let overlayObserver = null;
      let listenerCleanup = null;
      let syncing = false;
      let syncQueued = false;
      let prevThinkingOn = false;
      let prevMcpOn = false;

      const isActivationKey = event => {
        if (!event || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
        return event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar' || event.code === 'Space';
      };

      const hasClassToken = (el, token) => {
        if (!el) return false;
        if (el.classList?.contains?.(token)) return true;
        return typeof el.className === 'string' && el.className.split(/\s+/).includes(token);
      };

      const isElementVisible = el => {
        if (!el || el.isConnected === false) return false;
        for (let cur = el; cur; cur = cur.parentElement) {
          if (cur.isConnected === false || cur.hidden === true || cur.hasAttribute?.('hidden')) return false;
          if (hasClassToken(cur, 'hidden')) return false;
          const style = cur.style;
          if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
          const styleAttr = cur.getAttribute?.('style');
          if (typeof styleAttr === 'string' && /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(styleAttr)) return false;
          if (typeof globalThis.getComputedStyle === 'function') {
            try {
              const cs = globalThis.getComputedStyle(cur);
              if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
            } catch {}
          }
        }
        return true;
      };

      const isOverlayVisible = el => {
        if (!isElementVisible(el)) return false;
        for (let cur = el; cur; cur = cur.parentElement) {
          if (cur.getAttribute?.('aria-hidden') === 'true') return false;
          if (cur === el && cur.getAttribute?.('data-state') === 'closed') return false;
        }
        if (el.matches?.('[data-radix-popper-content-wrapper]')) {
          const closedChild = el.querySelector?.('[data-state="closed"]');
          if (closedChild && !el.querySelector?.('[data-state="open"]')) return false;
        }
        return true;
      };

      const hasBlockingOverlay = () => {
        if (typeof document.querySelectorAll !== 'function') return false;
        const overlays = document.querySelectorAll(BLOCKING_OVERLAY_SEL) || [];
        for (const el of overlays) {
          if (isOverlayVisible(el)) return true;
        }
        return false;
      };

      const isDisabled = el => Boolean(
        !el || el.disabled === true || el.getAttribute?.('aria-disabled') === 'true' || el.hasAttribute?.('disabled')
      );

      const findReactProps = el => {
        if (!el || typeof el !== 'object') return null;
        try {
          for (const key of Object.keys(el)) {
            if (key.startsWith('__reactProps$')) {
              const props = el[key];
              if (props && typeof props === 'object' && typeof props.onClick === 'function') return props;
            }
          }
        } catch {}
        return null;
      };

      // Prefer React's direct onClick handler with a non-bubbling synthetic event so
      // Radix DismissableLayer / document outside-click listeners never close open overlays.
      const invokeToggle = el => {
        if (!el) return false;
        programmaticToggle = true;
        try {
          const reactProps = findReactProps(el);
          if (reactProps && typeof reactProps.onClick === 'function') {
            const nativeEvent = {
              type: 'click',
              target: el,
              currentTarget: el,
              bubbles: false,
              cancelable: true,
              defaultPrevented: false,
              isTrusted: false,
              preventDefault() { this.defaultPrevented = true; },
              stopPropagation() {},
              stopImmediatePropagation() {}
            };
            reactProps.onClick({
              type: 'click',
              target: el,
              currentTarget: el,
              bubbles: false,
              cancelable: true,
              defaultPrevented: false,
              isTrusted: false,
              preventDefault() { this.defaultPrevented = true; nativeEvent.defaultPrevented = true; },
              isDefaultPrevented() { return this.defaultPrevented; },
              stopPropagation() {},
              stopImmediatePropagation() {},
              isPropagationStopped() { return true; },
              nativeEvent
            });
            return true;
          }
          if (typeof el.click === 'function') {
            el.click();
            return true;
          }
          return false;
        } catch {
          return false;
        } finally {
          programmaticToggle = false;
        }
      };

      const isThinkingTarget = trigger => {
        if (!trigger || trigger.isConnected === false) return false;
        if (observedView && typeof observedView.contains === 'function' && !observedView.contains(trigger)) return false;
        if (trigger.closest?.(THINKING_EXCLUDED_SEL)) return false;
        return true;
      };

      const getMcpHeader = stepEl => {
        if (!stepEl) return null;
        if (typeof stepEl.querySelector === 'function') {
          try {
            const direct = stepEl.querySelector(':scope > [role="button"][aria-expanded]');
            if (direct) return direct;
          } catch {}
        }
        if (stepEl.children) {
          for (const child of stepEl.children) {
            if (child?.getAttribute?.('role') === 'button' && child.getAttribute?.('aria-expanded') != null) return child;
          }
        }
        return null;
      };

      const inspectMcpFiberState = stepEl => {
        if (typeof adapter.fiber !== 'function') return null;
        let node;
        try { node = adapter.fiber(stepEl); } catch { return null; }
        let found = false;
        let status = null;
        let loading = false;
        let error = false;
        let requestedInteraction = false;
        for (let depth = 0; node && depth <= 4; node = node.return, depth++) {
          const p = node.memoizedProps;
          if (!p || typeof p !== 'object') continue;
          for (const src of [p, p.step]) {
            if (!src || typeof src !== 'object') continue;
            if (status === null && typeof src.status === 'number') {
              status = src.status;
              found = true;
            }
            if ('loading' in src) {
              if (src.loading) loading = true;
              found = true;
            }
            if ('error' in src) {
              if (src.error) error = true;
              found = true;
            }
            if ('requestedInteraction' in src) {
              if (src.requestedInteraction) requestedInteraction = true;
              found = true;
            }
          }
          if (status !== null && (loading || error || requestedInteraction)) break;
        }
        return found ? { status, loading, error, requestedInteraction } : null;
      };

      const isMcpStepProtected = (stepEl, header, fiberState) => {
        if (fiberState) {
          return fiberState.status === 9
            || fiberState.status === 7
            || Boolean(fiberState.error)
            || Boolean(fiberState.requestedInteraction);
        }
        if (!header) return true;
        const stepStatus = String(stepEl.getAttribute?.('data-status') || '').trim().toLowerCase();
        if (stepStatus === 'waiting' || stepStatus === 'error' || stepStatus === 'failed') return true;
        if (stepEl.querySelector?.('input,textarea,select,form,[data-testid*="waiting"],[data-status="waiting"]')) return true;
        if (stepEl.getAttribute?.('data-error') === 'true' || header.getAttribute?.('data-error') === 'true') return true;
        if (hasClassToken(header, 'text-destructive') || hasClassToken(header, 'text-error') || stepEl.querySelector?.(MCP_ERROR_SEL)) return true;
        const descendants = stepEl.querySelectorAll?.('*') || [];
        for (const el of descendants) {
          if (!el || el === header || (header.contains?.(el) && el !== header)) continue;
          const raw = String(localizer?.originalText?.(el) || el.textContent || '').trim();
          if (raw && raw.length <= 40 && WAITING_TEXT_RE.test(raw)) return true;
        }
        return false;
      };

      const shouldAutoCollapseMcpStep = (stepEl, header) => {
        if (!header) return false;
        const fiberState = inspectMcpFiberState(stepEl);
        if (isMcpStepProtected(stepEl, header, fiberState)) return false;
        const mode = options.autoCollapseMcpMode === 'always' ? 'always' : 'done';
        if (mode === 'always') return true;
        if (fiberState) {
          return MCP_TERMINAL_STATUSES.has(fiberState.status) && !fiberState.loading;
        }
        if (hasClassToken(header, 'animate-shimmer-text') || header.querySelector?.('.animate-shimmer-text')) return false;
        const stepStatus = String(stepEl.getAttribute?.('data-status') || '').trim().toLowerCase();
        if (stepStatus === 'running' || stepStatus === 'loading') return false;
        return true;
      };

      const stopOverlayWatch = () => {
        if (overlayObserver) {
          try { overlayObserver.disconnect(); } catch {}
          overlayObserver = null;
        }
      };

      const watchOverlayDismissal = () => {
        if (overlayObserver || disposed || !observedView || typeof MutationObserver !== 'function') return;
        const root = document.body || document.documentElement;
        if (!root) return;
        overlayObserver = new MutationObserver(() => {
          if (disposed || !observedView) {
            stopOverlayWatch();
            return;
          }
          if (!hasBlockingOverlay()) {
            stopOverlayWatch();
            syncElements();
          }
        });
        overlayObserver.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['hidden', 'style', 'class', 'aria-hidden', 'data-state']
        });
      };

      const recordUserInteraction = event => {
        if (disposed || programmaticToggle || event?.isTrusted !== true) return;
        if (event.type === 'keydown' && !isActivationKey(event)) return;
        if (event.type === 'click' && (event.defaultPrevented || (typeof event.button === 'number' && event.button !== 0))) return;
        const rawTarget = event.target;
        const targetEl = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentElement : rawTarget;
        if (!targetEl || typeof targetEl.closest !== 'function') return;

        if (options.enabled && options.autoExpandThinking) {
          const trigger = targetEl.closest(THINKING_SEL);
          if (trigger && isThinkingTarget(trigger)) {
            const expanded = trigger.getAttribute?.('aria-expanded');
            if (expanded === 'true') userCollapsedThinking.add(trigger);
            else if (expanded === 'false') userCollapsedThinking.delete(trigger);
          }
        }

        if (options.enabled && options.autoCollapseMcpTools) {
          const stepEl = targetEl.closest(MCP_STEP_SEL);
          if (stepEl && !stepEl.closest?.(MCP_EXCLUDED_SEL)) {
            const header = getMcpHeader(stepEl);
            if (header && (targetEl === header || header.contains?.(targetEl))) {
              const nestedInteractive = targetEl.closest(MCP_INTERACTIVE_SEL);
              if (nestedInteractive && nestedInteractive !== header) return;
              const expanded = header.getAttribute?.('aria-expanded');
              if (expanded === 'false') userExpandedMcp.add(stepEl);
              else if (expanded === 'true') userExpandedMcp.delete(stepEl);
            }
          }
        }
      };

      const runSyncPass = () => {
        if (disposed || !observedView || observedView.isConnected === false) return;
        if (hasBlockingOverlay()) {
          watchOverlayDismissal();
          return;
        }
        stopOverlayWatch();
        if (options.enabled && options.autoExpandThinking) {
          const triggers = observedView.querySelectorAll?.(THINKING_SEL) || [];
          for (const trigger of triggers) {
            if (!isThinkingTarget(trigger)) continue;
            const expanded = trigger.getAttribute?.('aria-expanded');
            if (expanded === 'true') {
              attemptedExpand.delete(trigger);
            } else if (expanded === 'false' && !userCollapsedThinking.has(trigger) && !attemptedExpand.has(trigger) &&
                       !isDisabled(trigger) && isElementVisible(trigger)) {
              attemptedExpand.add(trigger);
              invokeToggle(trigger);
              if (trigger.getAttribute?.('aria-expanded') === 'true') attemptedExpand.delete(trigger);
            }
          }
        }
        if (options.enabled && options.autoCollapseMcpTools) {
          const steps = observedView.querySelectorAll?.(MCP_STEP_SEL) || [];
          for (const stepEl of steps) {
            if (!stepEl || stepEl.isConnected === false) continue;
            if (stepEl.closest?.(MCP_EXCLUDED_SEL)) continue;
            const header = getMcpHeader(stepEl);
            if (!header) continue;
            const expanded = header.getAttribute?.('aria-expanded');
            if (expanded === 'false') {
              attemptedCollapse.delete(stepEl);
            } else if (expanded === 'true' && !userExpandedMcp.has(stepEl) && !attemptedCollapse.has(stepEl) &&
                       !isDisabled(header) && shouldAutoCollapseMcpStep(stepEl, header) && isElementVisible(header)) {
              attemptedCollapse.add(stepEl);
              invokeToggle(header);
              if (header.getAttribute?.('aria-expanded') === 'false') attemptedCollapse.delete(stepEl);
            }
          }
        }
      };

      const syncElements = () => {
        if (syncing) { syncQueued = true; return; }
        syncing = true;
        try {
          do {
            syncQueued = false;
            runSyncPass();
          } while (syncQueued && !disposed && observedView);
        } finally {
          syncing = false;
        }
      };

      const clearThinkingState = () => {
        userCollapsedThinking = new WeakSet();
        attemptedExpand = new WeakSet();
      };

      const clearMcpState = () => {
        userExpandedMcp = new WeakSet();
        attemptedCollapse = new WeakSet();
      };

      const disconnect = () => {
        stopOverlayWatch();
        pendingViewSync = null;
        if (viewObserver) {
          try { viewObserver.disconnect(); } catch {}
          viewObserver = null;
        }
        if (listenerCleanup) {
          try { listenerCleanup(); } catch {}
          listenerCleanup = null;
        }
        observedView = null;
        clearThinkingState();
        clearMcpState();
      };

      const isIgnoredFoldRecord = record => {
        if (!record) return true;
        const target = record.target;
        if (target && typeof target.closest === 'function' && target.closest(FOLD_MUTATION_IGNORE_SEL)) return true;
        if (record.type === 'childList') {
          const nodes = [...(record.addedNodes || []), ...(record.removedNodes || [])];
          if (nodes.length > 0 && nodes.every(n => n?.nodeType === 1 && n.matches?.(FOLD_MUTATION_IGNORE_SEL))) return true;
        }
        return false;
      };

      const attach = view => {
        if (observedView === view && viewObserver && listenerCleanup) return;
        disconnect();
        if (!view || typeof MutationObserver !== 'function') return;
        observedView = view;
        view.addEventListener?.('click', recordUserInteraction, true);
        view.addEventListener?.('keydown', recordUserInteraction, true);
        listenerCleanup = () => {
          view.removeEventListener?.('click', recordUserInteraction, true);
          view.removeEventListener?.('keydown', recordUserInteraction, true);
        };
        viewObserver = new MutationObserver(records => {
          if (disposed || !observedView) return;
          if (Array.isArray(records) && records.length > 0 && records.every(isIgnoredFoldRecord)) return;
          if (pendingViewSync) return;
          const ticket = pendingViewSync = {};
          Promise.resolve().then(() => {
            if (pendingViewSync !== ticket) return;
            pendingViewSync = null;
            syncElements();
          });
        });
        viewObserver.observe(view, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['aria-expanded']
        });
      };

      return {
        sync() {
          if (disposed) { disconnect(); return; }
          const thinkingOn = Boolean(options.enabled && options.autoExpandThinking);
          const mcpOn = Boolean(options.enabled && options.autoCollapseMcpTools);
          if (!thinkingOn && prevThinkingOn) clearThinkingState();
          if (!mcpOn && prevMcpOn) clearMcpState();
          prevThinkingOn = thinkingOn;
          prevMcpOn = mcpOn;
          if (!thinkingOn && !mcpOn) {
            if (observedView || viewObserver || overlayObserver || listenerCleanup) disconnect();
            return;
          }
          const view = document.querySelector?.(VIEW_SEL) || null;
          if (!view) {
            if (observedView || viewObserver || overlayObserver || listenerCleanup) disconnect();
            return;
          }
          attach(view);
          syncElements();
        },
        reset() {
          disconnect();
        },
        dispose() {
          disconnect();
        }
      };
    }
    conversationCollapseController = createConversationCollapseController();
    let betaAiCtrl = null, betaAiLoading = null, betaAiLoadEpoch = 0;
    function disposeBetaAi() {
      betaAiLoadEpoch++;
      betaAiLoading = null;
      if (betaAiCtrl) {
        try { betaAiCtrl.dispose?.(); } catch {}
        betaAiCtrl = null;
      }
    }
    function syncBetaAi() {
      if (!disposed && options.enabled && options.externalSubagents && !externalWorkersSnapshot && !externalWorkersInFlight) {
        void fetchExternalWorkers({ forceCodexCatalog: false }).catch(() => {});
      }
      if (disposed || !options.enabled || (!options.betaThinkingTranslate && !options.betaActivityTranslate && !options.betaComposerPredict && !options.betaPromptEnhance)) {
        disposeBetaAi();
        return;
      }
      if (betaAiCtrl) {
        try { betaAiCtrl.sync?.(); } catch {}
        return;
      }
      const mountLoaded = () => {
        if (disposed || !options.enabled || (!options.betaThinkingTranslate && !options.betaActivityTranslate && !options.betaComposerPredict && !options.betaPromptEnhance)) return;
        if (betaAiCtrl) { try { betaAiCtrl.sync?.(); } catch {} return; }
        if (typeof globalThis.__agyBetaAi?.mountBetaAi === 'function') {
          betaAiCtrl = globalThis.__agyBetaAi.mountBetaAi({
            document,
            window: typeof window !== 'undefined' ? window : globalThis,
            platform: typeof globalThis.__agyPlatform === 'string' ? globalThis.__agyPlatform : '',
            adapter,
            options: () => options,
            currentId,
            isTurnRunning: isCurrentTurnRunning,
            subscribe,
            request,
            enhancePrompt: params => request('beta.enhancePrompt', params || {}, 48000),
            abortEnhance: reqId => request('beta.abortEnhance', typeof reqId === 'object' && reqId ? reqId : { reqId }, 5000),
            workspaceUri: cid => adapter.workspaceUri?.(cid) || '',
            readComposerDraft: el => adapter.readComposerDraft?.(el),
            replaceComposerText: (text, el) => adapter.replaceComposerText?.(text, el) === true,
            composerReferences: snapshot => adapter.composerReferences?.(snapshot) ?? null,
            applyComposerRewrite: (text, references, el) => adapter.applyComposerRewrite?.(text, references, el) ?? null,
            restoreComposerSnapshot: (snap, el) => adapter.restoreComposerSnapshot?.(snap, el) === true,
            uiText,
            t
          });
          try { betaAiCtrl?.sync?.(); } catch {}
        }
      };
      if (typeof globalThis.__agyBetaAi?.mountBetaAi === 'function') {
        mountLoaded();
        return;
      }
      if (betaAiLoading) return;
      const epoch = ++betaAiLoadEpoch;
      betaAiLoading = request('beta.ensureLoaded')
        .then(() => {
          if (disposed || epoch !== betaAiLoadEpoch) return;
          mountLoaded();
        })
        .catch(() => {})
        .finally(() => {
          if (epoch === betaAiLoadEpoch) betaAiLoading = null;
        });
    }
    const composerConversationId = (model, card) =>
      adapter.composerCascadeId?.(model) || adapter.composerCascadeId?.(card) || currentId();
    const stateForConversation = cid =>
      !cid ? null : (cid === currentId() ? (state?.conversationId === cid ? state : (stateCache.get(cid) || null)) : (stateCache.get(cid) || null));
    const prefetching = new Set();
    const canFetchExtra = id => !prefetching.has(id) && Date.now() >= (prefetchCooldown.get(id)?.retryAt || 0);
    async function fetchExtraState(id, params) {
      prefetching.add(id);
      let reply;
      try {
        let rcExtra = {};
        if (!isRemoteSshWindow() && adapter.isRemoteControlConversationId?.(id) && typeof adapter.fetchRemoteTrajectory === 'function') {
          const rcSnap = await adapter.fetchRemoteTrajectory(id, { timeoutMs: 2500 }).catch(() => null);
          rcExtra = attachRemoteTrajectoryIfChanged(id, rcSnap);
        }
        try {
          reply = await request('state', { conversationId: id, ...params, ...rcExtra });
        } catch (err) {
          rollbackSentRcRev(id, rcExtra);
          throw err;
        }
        if (!reply || (reply.unchanged ? !stateCache.has(id) : reply.conversationId !== id)) reply = null;
        return reply;
      } catch { return null; }
      finally {
        prefetching.delete(id);
        const failures = reply ? 0 : Math.min(5, (prefetchCooldown.get(id)?.failures || 0) + 1);
        prefetchCooldown.delete(id);
        prefetchCooldown.set(id, { failures, retryAt: Date.now() + 1500 * 2 ** failures });
        if (prefetchCooldown.size > conversationCacheLimit) prefetchCooldown.delete(prefetchCooldown.keys().next().value);
      }
    }
    const prefetchConversation = (id, { force = false } = {}) => {
      if (!id || disposed || !options.enabled || !canFetchExtra(id)) return;
      if (!force && stateCache.has(id)) return;
      const sshWindowAccount = isRemoteSshWindow() ? String(adapter.capabilities?.()?.email || '').trim().toLowerCase() : '';
      const knownRev = force ? (stateCache.get(id)?.stateRev || 0) : 0;
      void fetchExtraState(id, { execution: adapter.executionState?.(id), ...(knownRev ? { knownRev } : {}), ...(sshWindowAccount ? { accountKey: sshWindowAccount } : {}) })
        .then(reply => {
          if (reply && !reply.unchanged) {
            rememberState(id, reply);
            if (id === currentId() && state?.conversationId !== id) {
              state = reply; lastConversation = reply;
            }
            mount(); emit();
          }
        })
        .catch(() => {});
    };
    let overviewSnapshot=null, overviewNavigation=null, mountedConversationId='', outlineReadyAt=0, outlineGraceTimer=null;
    const clearOutlineGraceTimer = () => { if (outlineGraceTimer) { clearTimeout(outlineGraceTimer); outlineGraceTimer = null; } };
    let outlineAttrObserver = null, outlineResizeObserver = null, observedNativeOutline = null, observedNativeOutlineParent = null, observedOutlineView = null;
    const nativeOutlineTipHosts = new Set();
    const clearNativeOutlineTips = () => {
      for (const btn of nativeOutlineTipHosts) {
        try {
          if (btn?.getAttribute?.('data-agy-native-outline-tip') === '1') {
            btn.removeAttribute?.('data-pt-tip');
            btn.removeAttribute?.('data-pt-tip-place');
            btn.removeAttribute?.('data-agy-native-outline-tip');
          }
        } catch {}
      }
      nativeOutlineTipHosts.clear();
    };
    const isNativeOutlineTooltipDisabled = (nav, btn) => Boolean(
      nav && (
        nav.classList?.contains?.('invisible') ||
        (typeof nav.className === 'string' && /(?:^|\s)invisible(?:\s|$)/.test(nav.className)) ||
        nav.getAttribute?.('data-fits') === 'false' ||
        btn?.hasAttribute?.('data-trigger-disabled')
      )
    );
    const resolveNativeOutlineButtonTip = (btn, idx, totalBtns, turns) => {
      const aria = String(btn?.getAttribute?.('aria-label') || '').trim();
      const testId = String(btn?.getAttribute?.('data-testid') || '').trim();
      const groupKey = String(btn?.getAttribute?.('data-group-key') || '').trim();
      const list = Array.isArray(turns) ? turns : [];
      const stepOf = item => item?.stepIndexStart ?? item?.stepIndex;
      if (testId === 'conversation-navigator-group' || groupKey.startsWith('chapter:')) {
        const startMatch = groupKey.match(/^chapter:(\d+)$/);
        const startStep = startMatch ? Number(startMatch[1]) : NaN;
        const matchedTurn = Number.isFinite(startStep)
          ? (list.find(item => stepOf(item) === startStep) || list.find(item => Number.isFinite(stepOf(item)) && stepOf(item) >= startStep))
          : null;
        const preview = String(matchedTurn?.promptTitle || '').trim();
        if (aria && preview && !aria.includes(preview)) return `${aria}\n${preview}`;
        return aria || (preview && matchedTurn ? `${matchedTurn.turnNumber}. ${preview}` : '');
      }
      const stepAttr = btn?.getAttribute?.('data-step-index') ?? btn?.getAttribute?.('data-step');
      const turnNumberAttr = btn?.getAttribute?.('data-turn-number');
      const turnIndexAttr = btn?.getAttribute?.('data-turn-index');
      let matchedTurn = null;
      if (stepAttr !== null && stepAttr !== undefined && stepAttr !== '') {
        const stepNum = Number(stepAttr);
        if (Number.isFinite(stepNum)) matchedTurn = list.find(item => stepOf(item) === stepNum) || null;
      }
      if (!matchedTurn && turnNumberAttr !== null && turnNumberAttr !== undefined && turnNumberAttr !== '') {
        const turnNum = Number(turnNumberAttr);
        if (Number.isFinite(turnNum)) matchedTurn = list.find(item => item?.turnNumber === turnNum) || null;
      }
      if (!matchedTurn && turnIndexAttr !== null && turnIndexAttr !== undefined && turnIndexAttr !== '') {
        const turnIdx = Number(turnIndexAttr);
        if (Number.isInteger(turnIdx)) matchedTurn = list[turnIdx] || null;
      }
      if (!matchedTurn && list.length > 0 && totalBtns === list.length) {
        matchedTurn = list[idx] || null;
      }
      const promptTitle = String(matchedTurn?.promptTitle || '').trim();
      if (matchedTurn && promptTitle) {
        const genericAria = !aria || /^(?:turn|message|step|第)\s*\d+/i.test(aria);
        if (genericAria || aria.length < promptTitle.length) {
          return `${matchedTurn.turnNumber}. ${promptTitle}`;
        }
      }
      return aria || (matchedTurn && promptTitle ? `${matchedTurn.turnNumber}. ${promptTitle}` : '');
    };
    const syncNativeOutlineTips = (nativeOutline, turns) => {
      if (!options.enabled || !options.keepTurnOutline || !nativeOutline || nativeOutline.isConnected === false) {
        clearNativeOutlineTips();
        return;
      }
      const btns = typeof nativeOutline.querySelectorAll === 'function'
        ? [...nativeOutline.querySelectorAll('button,[role="button"]')]
        : [];
      const activeSet = new Set();
      for (let i = 0; i < btns.length; i++) {
        const btn = btns[i];
        if (!isNativeOutlineTooltipDisabled(nativeOutline, btn)) continue;
        const tip = resolveNativeOutlineButtonTip(btn, i, btns.length, turns);
        if (!tip) continue;
        if (btn.getAttribute?.('data-pt-tip') !== tip) btn.setAttribute?.('data-pt-tip', tip);
        if (btn.getAttribute?.('data-pt-tip-place') !== 'right') btn.setAttribute?.('data-pt-tip-place', 'right');
        if (btn.getAttribute?.('data-agy-native-outline-tip') !== '1') btn.setAttribute?.('data-agy-native-outline-tip', '1');
        nativeOutlineTipHosts.add(btn);
        activeSet.add(btn);
      }
      for (const prev of [...nativeOutlineTipHosts]) {
        if (activeSet.has(prev)) continue;
        try {
          if (prev?.getAttribute?.('data-agy-native-outline-tip') === '1') {
            prev.removeAttribute?.('data-pt-tip');
            prev.removeAttribute?.('data-pt-tip-place');
            prev.removeAttribute?.('data-agy-native-outline-tip');
          }
        } catch {}
        nativeOutlineTipHosts.delete(prev);
      }
    };
    const clearOutlineAttrObserver = () => {
      clearNativeOutlineTips();
      try { outlineAttrObserver?.disconnect?.(); } catch {}
      try { outlineResizeObserver?.disconnect?.(); } catch {}
      outlineAttrObserver = null;
      outlineResizeObserver = null;
      observedNativeOutline = null;
      observedNativeOutlineParent = null;
      observedOutlineView = null;
    };
    const isElementVisuallyHidden = el => {
      if (!el || el.isConnected === false) return true;
      if (el.hidden === true || el.hasAttribute?.('hidden') === true) return true;
      let style = null;
      try {
        style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
      } catch {}
      const visibility = style?.visibility || el.style?.visibility || '';
      const display = style?.display || el.style?.display || '';
      const rawOpacity = (style?.opacity !== undefined && style.opacity !== '') ? style.opacity : el.style?.opacity;
      if (visibility === 'hidden' || visibility === 'collapse' || display === 'none') return true;
      if (!visibility && (el.classList?.contains?.('invisible') || (typeof el.className === 'string' && /(?:^|\s)invisible(?:\s|$)/.test(el.className)))) return true;
      if (!display && (el.classList?.contains?.('hidden') || (typeof el.className === 'string' && /(?:^|\s)hidden(?:\s|$)/.test(el.className)))) return true;
      if (rawOpacity !== undefined && rawOpacity !== null && String(rawOpacity).trim() !== '' && Number(rawOpacity) === 0) return true;
      if (display !== 'contents' && typeof el.getBoundingClientRect === 'function') {
        try {
          const rect = el.getBoundingClientRect();
          if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height) && (rect.width === 0 || rect.height === 0)) {
            return true;
          }
        } catch {}
      }
      return false;
    };
    const syncOutlineAttrObserver = (target, view) => {
      const next = (options.enabled && options.keepTurnOutline && target) ? target : null;
      const nextParent = next?.parentElement && next.parentElement !== view && next.parentElement !== document.body && next.parentElement !== document.documentElement
        ? next.parentElement
        : null;
      const nextView = next && view ? view : null;
      if (observedNativeOutline === next && observedNativeOutlineParent === nextParent && observedOutlineView === nextView) return;
      clearOutlineAttrObserver();
      if (!next) return;
      if (typeof MutationObserver === 'function') {
        try {
          const obs = new MutationObserver(() => scheduleMount(40));
          obs.observe(next, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'data-fits', 'data-mode'], childList: true, subtree: true });
          if (nextParent) {
            try { obs.observe(nextParent, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] }); } catch {}
          }
          outlineAttrObserver = obs;
        } catch {}
      }
      if (typeof ResizeObserver === 'function') {
        try {
          const ro = new ResizeObserver(() => scheduleMount(80));
          ro.observe(next);
          if (nextView && nextView !== next) {
            try { ro.observe(nextView); } catch {}
          }
          outlineResizeObserver = ro;
        } catch {}
      }
      if (outlineAttrObserver || outlineResizeObserver) {
        observedNativeOutline = next;
        observedNativeOutlineParent = nextParent;
        observedOutlineView = nextView;
      }
    };
    const isOverlayOnlyOverview = panel => Boolean(panel && (panel.presentation === 'dropdown' || (panel.breakpoint === 'small' && !(options.pinOverview && typeof panel.setBreakpoint === 'function'))));
    const effectiveOverviewOpen = (panel, previousOpen = false) => {
      if (!panel) return false;
      if (panel.isPanelVisible) return true;
      if (options.pinOverview && panel.isOpen !== false && panel.hasContent !== false && panel.presentation !== 'dropdown') return true;
      return Boolean(previousOpen && isOverlayOnlyOverview(panel));
    };
    const rememberOverview = event => {
      const link=event.target.closest?.('a[href^="/c/"]');
      if(!link||!options.enabled)return;
      const nextId=extractConversationIdFromPath(link.getAttribute('href'));
      if(nextId&&event.type==='pointerdown'&&!adapter.isRemoteControlConversationId?.(nextId))prefetchConversation(nextId);
      if(!options.keepOverviewOpen)return;
      const panel=adapter.overview?.();
      if(nextId&&nextId!==currentId()&&panel?.cascadeId===currentId()){
        // Capture before the native outside-click handler dismisses an overlay.
        // Preserve the pointerdown snapshot through the following click event.
        const open=effectiveOverviewOpen(panel,overviewSnapshot?.id===currentId()&&overviewSnapshot.open);
        if(overviewNavigation?.id!==nextId)overviewNavigation={id:nextId,open,at:Date.now()};
      }
    };
    document.addEventListener('pointerdown',rememberOverview,{capture:true,signal:signalController.signal});
    document.addEventListener('click',rememberOverview,{capture:true,signal:signalController.signal});
    let resumeEditTimer = null, resumeEditTargetId = '';
    const clearResumeEditTimer = () => { if (resumeEditTimer) { clearTimeout(resumeEditTimer); resumeEditTimer = null; } resumeEditTargetId = ''; };
    const stopOverviewNavigation=adapter.router?.()?.subscribe?.('onBeforeNavigate',event=>{
      clearResumeEditTimer();
      if(adapter.pendingEdit)adapter.suspendEdit?.();
      const id=extractConversationIdFromPath(event.toLocation?.pathname);
      if(id&&!adapter.isRemoteControlConversationId?.(id))prefetchConversation(id);
      if(!options.enabled||!options.keepOverviewOpen)return;
      const panel=adapter.overview?.();
      if(id&&panel&&panel.cascadeId!==id&&!(overviewNavigation?.id===id&&Date.now()-overviewNavigation.at<5000)){
        const open=effectiveOverviewOpen(panel,overviewSnapshot?.id===panel.cascadeId&&overviewSnapshot.open);
        overviewNavigation={id,open,at:Date.now()};
      }
    });
    const stopResolvedNavigation=adapter.router?.()?.subscribe?.('onResolved',()=>{
      const id=currentId();
      if(id&&stateCache.has(id)){state=stateCache.get(id);lastId=id;}
      mount();
      void refresh();
    });
    let lastOverviewPinKey = '', lastOverviewPinAt = 0, overviewPinBurstCount = 0;
    let overviewPinResizeTimer = null, overviewPinSettleTimer = null, overviewPinLateTimer = null, overviewPinRetryTimer = null, overviewReopenTimer = null;
    let lastOverviewPinResizeAt = 0, userClosedOverviewId = '', userCloseObservedHidden = false, userClosedOverviewAt = 0, lastOpenOverviewId = '';
    let overviewPinHostObserver = null, observedOverviewPinHost = null;
    let overviewHostStyleObserver = null, observedOverviewStyleHost = null, lastObservedHostReserve = '';
    let overviewPinDprMql = null, overviewPinDprHandler = null;
    const unfrozenOverviewNodes = new Set();
    const closedOverviewNodes = new Set();
    const clearOverviewUnfreeze = () => {
      for (const node of unfrozenOverviewNodes) {
        try { node?.removeAttribute?.('data-agy-ov-unfreeze'); } catch {}
      }
      unfrozenOverviewNodes.clear();
    };
    const clearOverviewClosed = () => {
      for (const node of closedOverviewNodes) {
        try { node?.removeAttribute?.('data-agy-ov-closed'); } catch {}
      }
      closedOverviewNodes.clear();
    };
    const clearUserClosedOverview = () => {
      userClosedOverviewId = '';
      userCloseObservedHidden = false;
      userClosedOverviewAt = 0;
    };
    const clearOverviewPinResizeTimer = () => {
      if (overviewPinResizeTimer) { clearTimeout(overviewPinResizeTimer); overviewPinResizeTimer = null; }
      if (overviewPinSettleTimer) { clearTimeout(overviewPinSettleTimer); overviewPinSettleTimer = null; }
      if (overviewPinLateTimer) { clearTimeout(overviewPinLateTimer); overviewPinLateTimer = null; }
      if (overviewPinRetryTimer) { clearTimeout(overviewPinRetryTimer); overviewPinRetryTimer = null; }
      if (overviewReopenTimer) { clearTimeout(overviewReopenTimer); overviewReopenTimer = null; }
    };
    const readHostOverviewReserve = host => {
      const prop = String(host?.style?.getPropertyValue?.('--overview-panel-reserve') || '').trim();
      if (prop) return prop;
      const raw = String(host?.getAttribute?.('style') || '');
      const m = raw.match(/--overview-panel-reserve\s*:\s*([^;]+)/);
      return m ? m[1].trim() : '';
    };
    const clearOverviewHostStyleObserver = () => {
      try { overviewHostStyleObserver?.disconnect?.(); } catch {}
      overviewHostStyleObserver = null;
      observedOverviewStyleHost = null;
      lastObservedHostReserve = '';
    };
    const syncOverviewHostStyleObserver = () => {
      if (disposed || !options.enabled || (!options.pinOverview && !unfrozenOverviewNodes.size && !closedOverviewNodes.size)) {
        clearOverviewHostStyleObserver();
        return;
      }
      const host = document?.querySelector?.('[data-testid="overview-panel-host"]') || null;
      if (observedOverviewStyleHost === host) return;
      clearOverviewHostStyleObserver();
      if (!host || typeof MutationObserver !== 'function') return;
      try {
        lastObservedHostReserve = readHostOverviewReserve(host);
        const mo = new MutationObserver(() => {
          if (disposed || !options.enabled) return;
          const nextReserve = readHostOverviewReserve(host);
          if (nextReserve === lastObservedHostReserve) return;
          lastObservedHostReserve = nextReserve;
          if (options.pinOverview) syncOverviewPin();
          else syncOverviewVisibility();
        });
        mo.observe(host, { attributes: true, attributeFilter: ['style'] });
        overviewHostStyleObserver = mo;
        observedOverviewStyleHost = host;
      } catch {}
    };
    const clearOverviewPinHostObserver = () => {
      try { overviewPinHostObserver?.disconnect?.(); } catch {}
      overviewPinHostObserver = null;
      observedOverviewPinHost = null;
    };
    const clearOverviewPinDprWatcher = () => {
      if (overviewPinDprMql && overviewPinDprHandler) {
        try {
          if (typeof overviewPinDprMql.removeEventListener === 'function') overviewPinDprMql.removeEventListener('change', overviewPinDprHandler);
          else overviewPinDprMql.removeListener?.(overviewPinDprHandler);
        } catch {}
      }
      overviewPinDprMql = null;
      overviewPinDprHandler = null;
    };
    const syncOverviewPinHostObserver = () => {
      if (disposed || !options.enabled || !options.pinOverview) {
        clearOverviewPinHostObserver();
        return;
      }
      const host = document?.querySelector?.('[data-testid="overview-panel-host"]')
        || document?.querySelector?.('[data-testid="conversation-view"]')
        || null;
      if (observedOverviewPinHost === host) return;
      clearOverviewPinHostObserver();
      if (!host || typeof ResizeObserver !== 'function') return;
      try {
        const initW = host.getBoundingClientRect?.().width;
        let lastWidth = Number.isFinite(initW) && initW > 0 ? Math.round(initW) : null;
        const ro = new ResizeObserver(entries => {
          const rawW = entries?.[0]?.contentRect?.width;
          if (Number.isFinite(rawW)) {
            const width = Math.round(rawW);
            if (lastWidth === null) { lastWidth = width; return; }
            if (width === lastWidth) return;
            lastWidth = width;
          }
          onOverviewPinResize();
        });
        ro.observe(host);
        overviewPinHostObserver = ro;
        observedOverviewPinHost = host;
      } catch {}
    };
    const syncOverviewPinDprWatcher = (force = false) => {
      if (disposed || !options.enabled || !options.pinOverview) {
        clearOverviewPinDprWatcher();
        return;
      }
      if (!force && overviewPinDprMql) return;
      clearOverviewPinDprWatcher();
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const dpr = Number(window.devicePixelRatio);
      if (!Number.isFinite(dpr) || dpr <= 0) return;
      try {
        const mql = window.matchMedia(`(resolution: ${dpr}dppx)`);
        if (!mql) return;
        const onDprChange = () => {
          if (disposed) return;
          syncOverviewPinDprWatcher(true);
          onWindowResize();
        };
        if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onDprChange, { once: true });
        else if (typeof mql.addListener === 'function') mql.addListener(onDprChange);
        else return;
        overviewPinDprMql = mql;
        overviewPinDprHandler = onDprChange;
      } catch {}
    };
    const syncOverviewCloseState = ov => {
      const cid = ov?.cascadeId || '';
      if (!cid) return;
      if (userClosedOverviewId && userClosedOverviewId !== cid) {
        clearUserClosedOverview();
      }
      if (ov.isPanelVisible === true && ov.isOpen !== false) {
        if (userClosedOverviewId === cid) {
          if (userCloseObservedHidden || Date.now() - userClosedOverviewAt > 250) {
            clearUserClosedOverview();
            lastOpenOverviewId = cid;
          }
        } else {
          lastOpenOverviewId = cid;
        }
        return;
      }
      if (userClosedOverviewId === cid && ov.isPanelVisible === false) {
        userCloseObservedHidden = true;
        return;
      }
      if (lastOpenOverviewId === cid && ov.breakpoint !== 'small' && ov.isOpen === false && ov.isPanelVisible === false) {
        userClosedOverviewId = cid;
        userCloseObservedHidden = true;
        userClosedOverviewAt = Date.now();
        lastOpenOverviewId = '';
      }
    };
    const syncOverviewVisibility = ovArg => {
      if (disposed || !options.enabled) {
        clearOverviewUnfreeze();
        clearOverviewClosed();
        clearOverviewHostStyleObserver();
        return false;
      }
      const ov = ovArg || adapter.overview?.();
      if (ov) syncOverviewCloseState(ov);
      const panel = document?.querySelector?.('[data-testid="overview-panel"]');
      const inOverlay = Boolean(panel?.closest?.('[data-testid="overview-panel-host-overlay"]'));
      const userClosed = Boolean(ov?.cascadeId && userClosedOverviewId && userClosedOverviewId === ov.cascadeId);
      const shouldBeVisible = Boolean(
        panel && ov && ov.isPanelVisible === true && ov.isOpen !== false &&
        ov.presentation !== 'dropdown' &&
        !userClosed &&
        !inOverlay
      );
      if (!shouldBeVisible) {
        clearOverviewUnfreeze();
        const shouldInertDockedGhost = Boolean(
          ov && ov.cascadeId && ov.presentation !== 'dropdown' && ov.overlayOpen !== true &&
          (ov.isPanelVisible === false || ov.isOpen === false || userClosed)
        );
        if (shouldInertDockedGhost) {
          const nextClosed = new Set();
          if (panel && !inOverlay) nextClosed.add(panel);
          const sib = (panel && !inOverlay ? panel.closest?.('[data-testid="overview-panel-host-sibling"]') : null)
            || document?.querySelector?.('[data-testid="overview-panel-host"] [data-testid="overview-panel-host-sibling"]')
            || document?.querySelector?.('[data-testid="overview-panel-host-sibling"]')
            || null;
          if (sib) nextClosed.add(sib);
          for (const node of nextClosed) {
            try {
              if (!node.hasAttribute?.('data-agy-ov-closed')) node.setAttribute?.('data-agy-ov-closed', '');
              closedOverviewNodes.add(node);
            } catch {}
          }
          for (const prev of [...closedOverviewNodes]) {
            if (!nextClosed.has(prev) || prev?.isConnected === false) {
              try { prev?.removeAttribute?.('data-agy-ov-closed'); } catch {}
              closedOverviewNodes.delete(prev);
            }
          }
        } else {
          clearOverviewClosed();
        }
        syncOverviewHostStyleObserver();
        return false;
      }
      clearOverviewClosed();
      const host = document?.querySelector?.('[data-testid="overview-panel-host"]')
        || document?.querySelector?.('[data-testid="conversation-view"]')
        || null;
      let fixed = false;
      const liveNodes = new Set();
      for (let cur = panel, depth = 0; cur && depth < 6 && cur !== host && cur !== document.body && cur !== document.documentElement; cur = cur.parentElement, depth++) {
        if (unfrozenOverviewNodes.has(cur)) { liveNodes.add(cur); continue; }
        let cs = null;
        try { cs = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null; } catch {}
        const rawOpacity = cs?.opacity !== undefined && cs.opacity !== '' ? Number(cs.opacity) : 1;
        const stuckHidden = (Number.isFinite(rawOpacity) && rawOpacity < 0.99) || cs?.visibility === 'hidden';
        if (!stuckHidden) continue;
        try {
          for (const anim of cur.getAnimations?.() || []) {
            try { anim.cancel?.(); } catch {}
          }
        } catch {}
        try { cur.setAttribute?.('data-agy-ov-unfreeze', ''); } catch {}
        unfrozenOverviewNodes.add(cur);
        liveNodes.add(cur);
        fixed = true;
      }
      for (const prev of [...unfrozenOverviewNodes]) {
        if (!liveNodes.has(prev) || prev?.isConnected === false) {
          try { prev?.removeAttribute?.('data-agy-ov-unfreeze'); } catch {}
          unfrozenOverviewNodes.delete(prev);
        }
      }
      syncOverviewHostStyleObserver();
      return fixed;
    };
    const onOverviewAnimEnd = e => {
      if (disposed || !options.enabled) return;
      const panel = document?.querySelector?.('[data-testid="overview-panel"]');
      if (panel && (e?.target === panel || e?.target?.contains?.(panel))) {
        syncOverviewVisibility();
      }
    };
    document?.addEventListener?.('transitionend', onOverviewAnimEnd, { passive: true, signal: signalController.signal });
    document?.addEventListener?.('animationend', onOverviewAnimEnd, { passive: true, signal: signalController.signal });
    const handleExplicitOverviewToggle = () => {
      const ov = adapter.overview?.();
      const cid = ov?.cascadeId || currentId() || '';
      if (!cid) return;
      if (ov?.isPanelVisible) {
        userClosedOverviewId = cid;
        userCloseObservedHidden = false;
        userClosedOverviewAt = Date.now();
        if (lastOpenOverviewId === cid) lastOpenOverviewId = '';
        clearOverviewUnfreeze();
      } else if (userClosedOverviewId === cid) {
        clearUserClosedOverview();
        clearOverviewClosed();
        if (options.enabled && options.pinOverview && ov?.breakpoint === 'small') {
          if (overviewReopenTimer) clearTimeout(overviewReopenTimer);
          overviewReopenTimer = setTimeout(() => {
            overviewReopenTimer = null;
            if (disposed || !options.enabled || !options.pinOverview || userClosedOverviewId) return;
            const nextOv = adapter.overview?.();
            if (!nextOv || nextOv.cascadeId !== cid || nextOv.presentation === 'dropdown') return;
            if (nextOv.breakpoint === 'small') {
              syncOverviewPin(nextOv);
              if (nextOv.isOpen === false) nextOv.togglePanel?.();
            }
          }, 0);
        }
      }
    };
    document.addEventListener?.('click', e => {
      const toggleBtn = e?.target?.closest?.('[data-testid="toggle-overview-panel"]');
      if (!toggleBtn) return;
      handleExplicitOverviewToggle();
    }, { capture: true, signal: signalController.signal });
    document.addEventListener?.('keydown', e => {
      if (!options.enabled || !e || e.defaultPrevented || e.repeat || e.isComposing || e.shiftKey || !e.altKey) return;
      // AltGr also reports Ctrl+Alt on Windows, for example when typing a Polish o with an accent.
      if (e.getModifierState?.('AltGraph')) return;
      const isMac = globalThis.__agyPlatform === 'darwin';
      if (isMac ? (!e.metaKey || e.ctrlKey) : (!e.ctrlKey || e.metaKey)) return;
      const code = typeof e.code === 'string' ? e.code : '';
      const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
      if (code !== 'KeyO' && key !== 'o') return;
      handleExplicitOverviewToggle();
    }, { capture: true, signal: signalController.signal });
    function syncOverviewPin(ovArg) {
      if (disposed || !options.enabled || !options.pinOverview) {
        lastOverviewPinKey = '';
        lastOverviewPinAt = 0;
        overviewPinBurstCount = 0;
        clearUserClosedOverview();
        lastOpenOverviewId = '';
        if (overviewPinRetryTimer) { clearTimeout(overviewPinRetryTimer); overviewPinRetryTimer = null; }
        if (disposed || !options.enabled || !options.keepOverviewOpen) clearOverviewPinResizeTimer();
        clearOverviewPinHostObserver();
        clearOverviewPinDprWatcher();
        if (disposed || !options.enabled) {
          clearOverviewUnfreeze();
          clearOverviewClosed();
          clearOverviewHostStyleObserver();
        } else {
          syncOverviewVisibility(ovArg);
        }
        return false;
      }
      syncOverviewPinHostObserver();
      syncOverviewPinDprWatcher();
      syncOverviewHostStyleObserver();
      const ov = ovArg || adapter.overview?.();
      if (ov) syncOverviewCloseState(ov);
      if (!ov || !ov.cascadeId || ov.hostMounted === false || ov.presentation === 'dropdown' || typeof ov.setBreakpoint !== 'function') {
        syncOverviewVisibility(ov);
        return false;
      }
      if (ov.breakpoint !== 'small') {
        overviewPinBurstCount = 0;
        if (overviewPinRetryTimer) { clearTimeout(overviewPinRetryTimer); overviewPinRetryTimer = null; }
        syncOverviewVisibility(ov);
        return false;
      }
      if (userClosedOverviewId && userClosedOverviewId === ov.cascadeId) {
        syncOverviewVisibility(ov);
        return false;
      }
      const now = Date.now();
      const pinKey = `${ov.cascadeId || ''}|${ov.breakpoint}`;
      const elapsed = now - lastOverviewPinAt;
      if (pinKey === lastOverviewPinKey && elapsed < 60) {
        if (!overviewPinRetryTimer && overviewPinBurstCount < 6) {
          overviewPinRetryTimer = setTimeout(() => {
            overviewPinRetryTimer = null;
            if (disposed || !options.enabled || !options.pinOverview) return;
            syncOverviewPin();
          }, Math.max(20, 65 - elapsed));
        }
        return false;
      }
      if (pinKey === lastOverviewPinKey && elapsed < 500) {
        overviewPinBurstCount += 1;
        if (overviewPinBurstCount > 6) return false;
      } else {
        overviewPinBurstCount = 1;
      }
      lastOverviewPinKey = pinKey;
      lastOverviewPinAt = now;
      try {
        ov.setBreakpoint('medium', ov.cascadeId);
        if (ov.overlayOpen === true && typeof ov.setOverlayOpen === 'function') {
          ov.setOverlayOpen(false);
        }
        return true;
      } catch {
        return false;
      }
    }
    let overviewLayoutMarks = [];
    let floatingOverview = null;
    const onOverviewPinResize = () => {
      updateOverviewLimit();
      if (disposed || !options.enabled) return;
      if (options.keepTurnOutline) scheduleMount(80);
      if (!options.pinOverview && !options.keepOverviewOpen) return;
      const now = Date.now();
      if (now - lastOverviewPinResizeAt >= 80) {
        lastOverviewPinResizeAt = now;
        if (options.pinOverview) syncOverviewPin();
        else syncOverviewVisibility();
      }
      clearOverviewPinResizeTimer();
      overviewPinResizeTimer = setTimeout(() => {
        overviewPinResizeTimer = null;
        if (disposed || !options.enabled) return;
        lastOverviewPinResizeAt = Date.now();
        if (options.pinOverview) syncOverviewPin();
        else syncOverviewVisibility();
      }, 140);
      overviewPinSettleTimer = setTimeout(() => {
        overviewPinSettleTimer = null;
        if (disposed || !options.enabled) return;
        lastOverviewPinResizeAt = Date.now();
        if (options.pinOverview) syncOverviewPin();
        else syncOverviewVisibility();
      }, 420);
      overviewPinLateTimer = setTimeout(() => {
        overviewPinLateTimer = null;
        if (disposed || !options.enabled) return;
        lastOverviewPinResizeAt = Date.now();
        if (options.pinOverview) syncOverviewPin();
        else syncOverviewVisibility();
      }, 900);
    };
    const onWindowResize = () => {
      syncViewportBounds();
      onOverviewPinResize();
    };
    const overviewPinResizeTarget = typeof window !== 'undefined' && typeof window.addEventListener === 'function'
      ? window
      : (typeof globalThis.addEventListener === 'function' ? globalThis : null);
    if (overviewPinResizeTarget) {
      overviewPinResizeTarget.addEventListener('resize', onWindowResize, { passive: true, signal: signalController.signal });
    }
    function followOverview(){
      const id=currentId(),panel=adapter.overview?.();
      if(!id||panel?.cascadeId!==id){syncOverviewPin(panel);return;}
      if(!options.enabled||!options.keepOverviewOpen){overviewNavigation=null;overviewSnapshot={id,open:panel.isPanelVisible};syncOverviewPin(panel);return;}
      let carryOpen=overviewSnapshot?.id===id?overviewSnapshot.open:false;
      if((overviewNavigation?.id===id||overviewSnapshot&&overviewSnapshot.id!==id)&&options.keepOverviewOpen){
        const carry=overviewNavigation?.id===id&&Date.now()-overviewNavigation.at<5000?overviewNavigation.open:overviewSnapshot?.open;
        overviewNavigation=null;
        carryOpen=Boolean(carry);
        if(carry&&!panel.isPanelVisible&&!isOverlayOnlyOverview(panel)){
          if(panel.breakpoint==='small'){
            if(panel.isOpen===false){
              panel.setBreakpoint('medium',panel.cascadeId);
              panel.togglePanel?.();
            }else{
              syncOverviewPin(panel);
            }
          }
          else panel.togglePanel();
        }
      }
      syncOverviewPin(panel);
      overviewSnapshot={id,open:effectiveOverviewOpen(panel,carryOpen)};
    }
    const stripTrailingZero = str => str.replace(/\.0+$|(\.\d*[1-9])0+$/, '$1');
    // Footer speed always keeps one decimal so 10 -> 9.8 or 12.0 -> 12 never changes the label length.
    const footerTpsText = v => {
      const n = Number(v);
      return `${Number.isFinite(n) ? n.toFixed(1) : '-'} tok/s`;
    };
    // Common readings whose width the footer labels keep reserved (digits are tabular, so any digit works).
    const FOOTER_LABEL_RESERVE = Object.freeze({ speed: '999.9 tok/s', context: '99.9%', quota: '100%' });
    const tokens = n => {
      if (n == null || !Number.isFinite(Number(n))) return '-';
      const v = Number(n);
      const abs = Math.abs(v);
      if (options.tokenUnit === 'zh') {
        const wan = options.language === 'zh-TW' ? '萬' : '万';
        const yi = options.language === 'zh-TW' ? '億' : '亿';
        if (abs >= 1e8) return `${stripTrailingZero((v / 1e8).toFixed(2))}${yi}`;
        if (abs >= 1e4) return `${stripTrailingZero((v / 1e4).toFixed(abs >= 1e6 ? 1 : 2))}${wan}`;
        return String(Math.round(v));
      }
      return abs >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : abs >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : abs >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : String(v);
    };
    const duration = (ms, lang = options.language) => {
      if (ms == null || !Number.isFinite(Number(ms))) return '-';
      const totalSec = Math.max(0, Math.round(Number(ms) / 1000));
      const hours = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      if (lang === 'tr') {
        return hours > 0 ? `${hours}sa ${mins}dk ${secs}sn` : mins > 0 ? `${mins}dk ${secs}sn` : `${secs}sn`;
      }
      if (lang === 'th') {
        return hours > 0 ? `${hours} ชม. ${mins} น. ${secs} วิ` : mins > 0 ? `${mins} น. ${secs} วิ` : `${secs} วิ`;
      }
      if (!String(lang || '').startsWith('zh-')) {
        return hours > 0 ? `${hours}h ${mins}m ${secs}s` : mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
      }
      const hourUnit = lang === 'zh-TW' ? '小時' : '小时';
      return hours > 0 ? `${hours}${hourUnit}${mins}分${secs}秒` : mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`;
    };
    const formatLatency = ms => {
      if (ms == null || !Number.isFinite(Number(ms))) return '-';
      const num = Math.max(0, Number(ms));
      if (num < 1000) return `${Math.round(num)}ms`;
      if (num < 10000) {
        const sec = stripTrailingZero((num / 1000).toFixed(1));
        if (options.language === 'tr') return `${sec}sn`;
        if (options.language === 'th') return `${sec} วิ`;
        if (String(options.language || '').startsWith('zh-')) return `${sec}秒`;
        return `${sec}s`;
      }
      return duration(num);
    };
    const completed = iso => `${uiText('完成于','Completed at')} ${new Date(iso).toLocaleString(options.language, { hour12: false })}`;
    const row = (label, value, key) => h('div', { key, className: 'flex items-center justify-between gap-3 px-2 py-1 text-compact tabular-nums' },
      h('span', { className: 'text-muted-foreground' }, t(label)), h('span', { className: 'text-foreground whitespace-nowrap' }, value));
    const separator = key => h('div', { key, className: 'h-px bg-border my-2 -mx-1' });
    const contextPalette = {
      'Chat Messages': '#2563eb',
      'System Prompt': '#ea580c',
      'Tools': '#0d9488',
      'MCP Tools': '#64748b',
      'MCP tools': '#64748b',
      'Skills': '#78716c',
      'Subagents': '#6366f1',
      'Plugins': '#8b5cf6',
      'Rules': '#94a3b8',
      'Memories': '#a1a1aa',
      'Memory files': '#a1a1aa',
      'Unspecified': '#9ca3af',
      '输入上下文': '#2563eb'
    };
    const fallbackSwatches = ['#64748b', '#78716c', '#94a3b8', '#a1a1aa'];
    const contextCategoryName = raw => {
      const isZh = String(options.language || '').startsWith('zh-');
      const map = !isZh
        ? { 'Chat Messages': 'Messages', 'System Prompt': 'System prompt', 'Tools': 'System tools', 'MCP Tools': 'MCP tools', 'MCP tools': 'MCP tools', 'Skills': 'Skills', 'Subagents': 'Subagents', 'Plugins': 'Plugins', 'Rules': 'Rules', 'Memories': 'Memory files', 'Memory files': 'Memory files', 'Unspecified': 'Other', '输入上下文': 'Input context', '剩余空间': 'Free space' }
        : { 'Chat Messages': '消息', 'System Prompt': '系统提示', 'Tools': '系统工具', 'MCP Tools': 'MCP 工具', 'MCP tools': 'MCP 工具', 'Skills': '技能', 'Subagents': '子智能体', 'Plugins': '插件', 'Rules': '规则', 'Memories': '记忆文件', 'Memory files': '记忆文件', 'Unspecified': '其他开销', '输入上下文': '输入上下文', '剩余空间': '剩余空间' };
      const label = map[raw] || (isZh ? t(raw) : raw);
      return isZh ? toTw(label) : t(label);
    };
    const contextChildName = raw => {
      const text = String(raw || '').trim();
      const norm = text.toLowerCase().replace(/[\s-]+/g, '_');
      const categoryAliases = {
        chat_messages: 'Chat Messages',
        messages: 'Chat Messages',
        system_prompt: 'System Prompt',
        tools: 'Tools',
        system_tools: 'Tools',
        mcp_tools: 'MCP Tools',
        skills: 'Skills',
        subagents: 'Subagents',
        plugins: 'Plugins',
        rules: 'Rules',
        memories: 'Memories',
        memory_files: 'Memory files',
        unspecified: 'Unspecified'
      };
      if (Object.hasOwn(categoryAliases, norm)) return contextCategoryName(categoryAliases[norm]);
      if (norm === 'tool_calls') return t('工具调用');
      return text;
    };
    const validLatencyMs = value => value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
    const buildTtftMeta = tel => {
      const lastMs = validLatencyMs(tel?.lastTtftMs);
      const p50Ms = validLatencyMs(tel?.p50TtftMs);
      const p90Ms = validLatencyMs(tel?.p90TtftMs);
      const avgMs = validLatencyMs(tel?.avgTtftMs);
      const hasDistribution = lastMs != null || p50Ms != null || p90Ms != null;
      const tipParts = [];
      if (hasDistribution) {
        if (lastMs != null) tipParts.push(`${uiText('最近', 'Last')} ${formatLatency(lastMs)}`);
        if (p50Ms != null) tipParts.push(`P50 ${formatLatency(p50Ms)}`);
        if (p90Ms != null) tipParts.push(`P90 ${formatLatency(p90Ms)}`);
        if (avgMs != null) tipParts.push(`${uiText('均值', 'Avg')} ${formatLatency(avgMs)}`);
      }
      const distParts = [];
      if (p50Ms != null) distParts.push(`P50 ${formatLatency(p50Ms)}`);
      if (p90Ms != null) distParts.push(`P90 ${formatLatency(p90Ms)}`);
      return {
        tooltip: tipParts.length ? tipParts.join(' | ') : undefined,
        subText: distParts.length ? distParts.join(' / ') : ''
      };
    };
    const ChevronIcon = () => h('svg', {
      width: 10, height: 10, viewBox: '0 0 12 12', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': true
    }, h('path', { d: 'M4.25 2.5L7.75 6L4.25 9.5' }));
    const categoryRank = label => {
      if (label === 'Chat Messages' || label === '输入上下文') return 0;
      if (label === 'System Prompt') return 1;
      if (label === 'Tools') return 2;
      if (label === '剩余空间') return 99;
      return 10;
    };

    function Ring({ percent, size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 18 18', className: 'shrink-0 -rotate-90', 'aria-hidden': true },
        h('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.2, strokeWidth: 2 }),
        h('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeDasharray: 40.84,
          strokeDashoffset: 40.84 * (1 - Math.min(100, Math.max(0, percent || 0)) / 100) }));
    }

    const moneyText = value => {
      if (value == null || !Number.isFinite(Number(value))) return '-';
      const cur = activeCurrencyCode();
      const meta = currencyMeta[cur] || currencyMeta.USD;
      const amt = Number(value) * activeFxRateFor(cur);
      const abs = Math.abs(amt);
      const sign = amt < 0 ? '-' : '';
      const sym = meta.symbol;
      const displayFloor = meta.decimals === 0 ? 0.01 : 0.0001;
      if (abs > 0 && abs < displayFloor) {
        return amt < 0 ? `> -${sym}${displayFloor}` : `< ${sym}${displayFloor}`;
      }
      if (meta.decimals === 0) {
        if (abs === 0) return `${sym}0`;
        if (abs >= 1) return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
        return `${sign}${sym}${stripTrailingZero(abs.toFixed(2))}`;
      }
      return `${sign}${sym}${abs.toFixed(abs !== 0 && abs < 0.01 ? 4 : 2)}`;
    };
    function SubagentSectionHeader({ label, count, testId }) {
      return h('div', { className: 'flex items-center gap-1.5 text-compact text-muted-foreground leading-none', style: { height: 18 }, 'data-testid': testId },
        typeof dq === 'function' ? h('span', { className: 'inline-flex items-center justify-center shrink-0 opacity-85 leading-none', style: { transform: 'translateY(-1px)' } }, h(dq, { name: 'smart_toy', size: 14 })) : null,
        h('span', { className: 'font-medium leading-none' }, label),
        count > 0 && h('span', {
          className: 'inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-secondary text-secondary-foreground tabular-nums leading-none',
          style: { fontSize: 10.5 }
        }, String(count)));
    }
    function syncSubagents(conversationId) {
      if (disposed || !options.enabled || !options.subagentTelemetry) {
        clearTimeout(subagentBatchTimer);
        subagentBatchTimer = null;
        if (subagentList.length) { subagentList = []; emit(); }
        return;
      }
      const fromStore = conversationId ? (adapter.subagents?.(conversationId) || []) : [];
      const seen = new Map(fromStore.map(item => [item.id, item]));
      const visibleDomIds = [];
      for (const node of document.querySelectorAll('[data-testid="subagent-node"][data-cascade-id]')) {
        const subId = node.dataset?.cascadeId;
        if (!subId || subId === conversationId) continue;
        visibleDomIds.push(subId);
        if (!seen.has(subId)) {
          seen.set(subId, { id: subId, parentId: conversationId, depth: 1, typeName: '', role: '', title: (node.textContent || '').trim().slice(0, 48) || 'Subagent', status: 'done', stepCount: 0, createdAtMs: null, lastModifiedAtMs: null });
        }
      }
      const extraFetchIds = [];
      const extraSet = new Set();
      for (const card of document.querySelectorAll('.surface-composer-card')) {
        if (card.querySelector('[data-testid="model-selector-trigger"]')) continue;
        const subId = adapter.composerCascadeId?.(card);
        if (subId && !extraSet.has(subId)) {
          extraSet.add(subId);
          extraFetchIds.push(subId);
        }
      }
      const list = [...seen.values()];
      const listChanged = list.length !== subagentList.length || list.some((s, i) => s.id !== subagentList[i]?.id || s.status !== subagentList[i]?.status || s.stepCount !== subagentList[i]?.stepCount);
      subagentList = list;
      if (listChanged) emit();

      const SUBAGENT_MAX_TRACKED = 4096;
      const SUBAGENT_CACHE_BASE_LIMIT = 400;
      const SUBAGENT_CACHE_TRIM_TARGET = 320;
      const byNewest = [...list].sort((a, b) =>
        ((b.lastModifiedAtMs || b.createdAtMs || 0) - (a.lastModifiedAtMs || a.createdAtMs || 0)) || b.id.localeCompare(a.id)
      );
      const activeIds = byNewest.filter(s => s.status === 'running' || s.status === 'stopping').map(s => s.id);
      const orderedIds = [...new Set([...extraFetchIds, ...visibleDomIds, ...activeIds, ...byNewest.map(s => s.id)])].slice(0, SUBAGENT_MAX_TRACKED);
      if (!orderedIds.length) return;
      const currentOrderedSet = new Set(orderedIds);

      const sigFor = id => {
        const meta = seen.get(id);
        return meta ? `${meta.status}:${meta.stepCount}` : 'dom';
      };
      const pendingIds = [];
      for (const id of orderedIds) {
        const meta = seen.get(id);
        const isActive = Boolean(meta && (meta.status === 'running' || meta.status === 'stopping'));
        const sig = sigFor(id);
        if (!subagentFetchedSig.has(id) || subagentFetchedSig.get(id) !== sig || isActive || (extraSet.has(id) && !subagentStats.has(id))) {
          pendingIds.push(id);
        }
      }
      if (!pendingIds.length || loadingSubagents) return;
      if (conversationId && adapter.isRemoteTrajectoryWaitingForNative?.(conversationId)) return;
      const batch = pendingIds.slice(0, 64);
      const hasMoreBackfill = pendingIds.length > batch.length;
      const batchSigs = new Map(batch.map(id => [id, sigFor(id)]));
      clearTimeout(subagentBatchTimer);
      subagentBatchTimer = null;
      const rcSubIds = (!isRemoteSshWindow() && typeof adapter.fetchRemoteTrajectory === 'function')
        ? batch.filter(subId => adapter.isRemoteControlConversationId?.(subId))
        : [];
      const deferredRcSubs = new Set();
      const prepareRcSubs = rcSubIds.length
        ? (async () => {
            const out = {};
            // All snapshots share one request, so together they must fit the host payload limit.
            // Fetch rc~ subagents serially and stop early on consecutive failures to avoid congesting
            // the Remote Control tunnel used by native conversation loading and pagination.
            let budget = 480000;
            let consecutiveFailures = 0;
            for (let i = 0; i < rcSubIds.length; i++) {
              if (disposed || currentId() !== conversationId) break;
              if (adapter.isRemoteTrajectoryWaitingForNative?.(conversationId)) {
                for (let k = i; k < rcSubIds.length; k++) deferredRcSubs.add(rcSubIds[k]);
                break;
              }
              const subId = rcSubIds[i];
              const snap = await adapter.fetchRemoteTrajectory(subId, { timeoutMs: 2500 }).catch(() => null);
              if (!snap?.data) {
                consecutiveFailures++;
                if (consecutiveFailures >= 2) {
                  for (let k = i + 1; k < rcSubIds.length; k++) deferredRcSubs.add(rcSubIds[k]);
                  break;
                }
                continue;
              }
              consecutiveFailures = 0;
              if (snap.data.oversized) continue;
              const size = JSON.stringify(snap.data).length;
              if (size > budget) { deferredRcSubs.add(subId); continue; }
              budget -= size;
              out[subId] = { rev: snap.rev, data: snap.data };
            }
            return Object.keys(out).length ? out : null;
          })()
        : Promise.resolve(null);
      loadingSubagents = prepareRcSubs.then(remoteTrajectories => request('subagents.stats', {
        conversationIds: batch,
        ...(remoteTrajectories ? { remoteTrajectories } : {})
      })).then(res => {
        if (disposed || !res?.items) return;
        let updated = false;
        for (const id of batch) {
          subagentFetchedSig.delete(id);
          // Left out of this request for size, so the next sync has to ask again.
          if (deferredRcSubs.has(id)) continue;
          subagentFetchedSig.set(id, batchSigs.get(id));
        }
        const sigLimit = Math.max(SUBAGENT_CACHE_BASE_LIMIT, currentOrderedSet.size + 64);
        const trimTarget = Math.max(SUBAGENT_CACHE_TRIM_TARGET, currentOrderedSet.size);
        if (subagentFetchedSig.size > sigLimit) {
          for (const oldKey of subagentFetchedSig.keys()) {
            if (currentOrderedSet.has(oldKey)) continue;
            subagentFetchedSig.delete(oldKey);
            subagentStats.delete(oldKey);
            if (subagentFetchedSig.size <= trimTarget) break;
          }
        }
        for (const [id, item] of Object.entries(res.items)) {
          subagentStats.set(id, item);
          updated = true;
        }
        if (updated) emit();
        if (hasMoreBackfill && !disposed && conversationId === currentId()) {
          subagentBatchTimer = setTimeout(() => {
            subagentBatchTimer = null;
            if (!disposed && conversationId === currentId()) syncSubagents(conversationId);
          }, 120);
        }
      }).catch(() => {}).finally(() => { loadingSubagents = null; });
    }

    function SubagentStatsBody({ stats }) {
      const en = options.language === 'en';
      const tel = stats?.telemetry || {};
      return h(R.Fragment, null,
        row('累计 Token', tokens(tel.totalTokens), 'sub-tokens'),
        stats.costUsd != null && row('API 参考费用', moneyText(stats.costUsd), 'sub-cost'),
        row('输入', tokens(tel.inputTokens), 'sub-in'),
        row('缓存读取', tokens(tel.cacheReadTokens), 'sub-cache-read'),
        row('输出', tokens(tel.outputTokens), 'sub-out'),
        row('缓存命中', tel.cacheHitPercent == null ? tokens(null) : `${tel.cacheHitPercent}%`, 'sub-cache-hit'),
        tel.thinkingTokens > 0 && row('思考 Token', tokens(tel.thinkingTokens), 'sub-think'),
        row('请求次数', `${tel.requestCount || 0}${tel.errorCount > 0 ? ` (${tel.errorCount} ${t('错误')})` : ''}`, 'sub-reqs'),
        row('工具调用', String(tel.toolCount || 0), 'sub-tools'),
        row('平均速度', tel.tps == null ? tokens(null) : `${tel.tps} tok/s`, 'sub-tps'),
        tel.peakTps != null && row('峰值速度', `${tel.peakTps} tok/s`, 'sub-peak'),
        h('div', { key: 'sub-ttft', 'data-pt-tip': buildTtftMeta(tel).tooltip }, row('首 Token 延迟', formatLatency(tel.avgTtftMs), 'sub-ttft-row')),
        row('模型用时', duration(tel.modelTimeMs), 'sub-model-time'),
        tel.toolTimeMs != null && row('工具用时', duration(tel.toolTimeMs), 'sub-tool-time'));
    }

    function SubagentPopoverDetails({ meta, stats, showOpenButton = true }) {
      const statusText = meta?.status === 'running' ? uiText('运行中', 'Running') : meta?.status === 'killed' ? uiText('已中止', 'Stopped') : uiText('已完成', 'Done');
      return h('div', { className: 'flex flex-col pb-0.5', 'data-testid': 'agy-subagent-details' },
        h('div', { className: 'px-2 pt-1.5 pb-1 flex items-center justify-between gap-2' },
          h('div', { className: 'min-w-0 flex-1' },
            h('div', { className: 'text-sm font-medium text-foreground truncate', 'data-pt-tip': meta?.title || stats.conversationId }, meta?.title || stats.conversationId),
            h('div', { className: 'text-compact text-muted-foreground truncate', 'data-pt-tip': stats.modelName || undefined }, `${meta?.typeName ? `${meta.typeName} / ` : ''}${stats.modelName || t('未知模型')}`)),
          h('span', {
            style: { fontSize: 11, padding: '1px 7px', borderRadius: 9999, flexShrink: 0, background: meta?.status === 'running' ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'var(--secondary)', color: meta?.status === 'running' ? 'var(--primary)' : 'var(--muted-foreground)' }
          }, statusText)),
        separator('sub-ctx-sep'),
        h(ContextDetails, { data: stats, isSubagent: true }),
        separator('sub-stats-sep'),
        h('div', { className: 'px-2 pt-1 pb-0.5 text-xs text-muted-foreground' }, uiText('子智能体统计', 'Subagent telemetry')),
        h(SubagentStatsBody, { stats }),
        showOpenButton && h('div', { className: 'px-2 pt-2 pb-1 flex justify-end' },
          h(Uy, { variant: 'secondary', size: 'sm', type: 'button', 'data-testid': 'agy-subagent-open-btn', onClick: () => { adapter.openSubagent?.(stats.conversationId); } }, uiText('查看子智能体', 'Open subagent'))));
    }

    function readSubagentExpanded(node) {
      if (!node) return false;
      const aria = node.getAttribute?.('aria-expanded');
      if (aria === 'true') return true;
      if (aria === 'false') return false;
      const iconText = String(node.querySelector?.('[data-testid="subagent-node-detail"] [data-testid="subagent-expand"]')?.textContent || '').trim();
      return /(?:down|expand_more|arrow_drop_down)/i.test(iconText);
    }
    function readSubagentChildCount(node, subId) {
      const detail = node?.querySelector?.('[data-testid="subagent-node-detail"]');
      const text = String(detail?.textContent || '');
      const m = text.match(/\((\d+)\b/);
      if (m) return Number(m[1]);
      if (subId && Array.isArray(subagentList) && subagentList.length) {
        return subagentList.filter(s => s && s.parentId === subId).length;
      }
      return 0;
    }
    function readCleanSubagentText(el, skipExpand = false) {
      if (!el) return '';
      if (el.childNodes && el.childNodes.length) {
        const parts = [];
        const walk = n => {
          if (!n) return;
          if (n.nodeType === 3) { parts.push(String(n.nodeValue ?? n.textContent ?? '')); return; }
          if (n.nodeType !== 1 && !n.tagName) return;
          if (n.dataset?.agyPowertoolsRoot || n.getAttribute?.('data-agy-powertools-root')) return;
          if (skipExpand && n.getAttribute?.('data-testid') === 'subagent-expand') return;
          const cls = typeof n.className === 'string' ? n.className : '';
          if (/\bagy-hover-actions\b|\bgoogle-symbols\b|material-symbols/.test(cls)) return;
          const tag = String(n.tagName || '').toUpperCase();
          if (tag === 'SVG' || tag === 'STYLE' || tag === 'SCRIPT') return;
          if (n.childNodes && n.childNodes.length) {
            for (const c of n.childNodes) walk(c);
          } else {
            parts.push(String(n.textContent || ''));
          }
        };
        walk(el);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
      }
      let raw = String(el.textContent || '');
      if (skipExpand) {
        const exp = el.querySelector?.('[data-testid="subagent-expand"]');
        const expText = String(exp?.textContent || '').trim();
        if (expText) raw = raw.split(expText).join(' ');
      }
      return raw.replace(/\s+/g, ' ').trim();
    }
    function readSubagentFullTitle(node, subId) {
      if (!node) return '';
      const labelEl = node.querySelector?.('.agy-hover-label') || null;
      const detailEl = node.querySelector?.('[data-testid="subagent-node-detail"]') || null;
      const labelText = readCleanSubagentText(labelEl, false);
      const detailText = readCleanSubagentText(detailEl, true);
      if (labelText && detailText) {
        return labelText.includes(detailText) ? labelText : `${labelText} ${detailText}`;
      }
      if (labelText) return labelText;
      if (detailText) return detailText;
      const kids = node.children ? [...node.children] : [];
      const childParts = [];
      for (const child of kids) {
        if (!child) continue;
        if (child.dataset?.agyPowertoolsRoot || child.getAttribute?.('data-agy-powertools-root')) continue;
        if (child.getAttribute?.('data-testid') === 'subagent-expand') continue;
        const cls = typeof child.className === 'string' ? child.className : '';
        if (/\bagy-hover-actions\b|\bgoogle-symbols\b|material-symbols/.test(cls)) continue;
        const txt = readCleanSubagentText(child, true);
        if (txt) childParts.push(txt);
      }
      if (childParts.length) return childParts.join(' ').replace(/\s+/g, ' ').trim();
      const meta = subId ? subagentList.find(s => s && s.id === subId) : null;
      return String(meta?.title || '').trim();
    }
    function syncSubagentRowTitleTip(node, subId) {
      if (!node) return;
      const fullTitle = readSubagentFullTitle(node, subId);
      const detailEl = node.querySelector?.('[data-testid="subagent-node-detail"]') || null;
      const labelEl = node.querySelector?.('.agy-hover-label') || null;
      const targets = [];
      if (detailEl) targets.push(detailEl);
      if (labelEl && labelEl !== detailEl) targets.push(labelEl);
      if (!targets.length && node.children) {
        const titleChild = [...node.children].find(child => {
          if (!child) return false;
          if (child.dataset?.agyPowertoolsRoot || child.getAttribute?.('data-agy-powertools-root')) return false;
          if (child.getAttribute?.('data-testid') === 'subagent-expand') return false;
          const cls = typeof child.className === 'string' ? child.className : '';
          if (/\bagy-hover-actions\b|\bgoogle-symbols\b|material-symbols/.test(cls)) return false;
          return Boolean(readCleanSubagentText(child, true));
        });
        if (titleChild) targets.push(titleChild);
      }
      for (const el of targets) {
        if (!fullTitle) {
          if (el.getAttribute?.('data-agy-subagent-tip') === 'true') {
            el.removeAttribute?.('data-pt-tip');
            el.removeAttribute?.('data-pt-tip-place');
            el.removeAttribute?.('data-agy-subagent-tip');
            subagentTipTargets.delete(el);
          }
          continue;
        }
        if (el.hasAttribute?.('data-agy-native-title')) continue;
        if (el.getAttribute?.('data-pt-tip') !== fullTitle) {
          el.setAttribute?.('data-pt-tip', fullTitle);
        }
        if (el.getAttribute?.('data-pt-tip-place') !== 'left') {
          el.setAttribute?.('data-pt-tip-place', 'left');
        }
        el.setAttribute?.('data-agy-subagent-tip', 'true');
        subagentTipTargets.add(el);
      }
    }
    function clearSubagentRowDecorations() {
      for (const el of [...subagentTipTargets]) {
        try {
          if (el?.getAttribute?.('data-agy-subagent-tip') === 'true') {
            el.removeAttribute?.('data-pt-tip');
            el.removeAttribute?.('data-pt-tip-place');
            el.removeAttribute?.('data-agy-subagent-tip');
          }
        } catch {}
      }
      subagentTipTargets.clear();
      for (const node of [...proxiedSubagentNodes]) {
        try { node?.removeAttribute?.('data-agy-subagent-expand-proxied'); } catch {}
      }
      proxiedSubagentNodes.clear();
    }
    function SubagentExpandProxy({ node, subId }) {
      useRevision();
      const [, setTick] = R.useState ? R.useState(0) : [0, () => {}];
      R.useEffect?.(() => {
        if (!node || typeof MutationObserver !== 'function') return;
        const mo = new MutationObserver(() => {
          syncSubagentRowTitleTip(node, subId);
          setTick(n => n + 1);
        });
        try { mo.observe(node, { attributes: true, attributeFilter: ['aria-expanded'] }); } catch {}
        const detail = node.querySelector?.('[data-testid="subagent-node-detail"]');
        if (detail) {
          try { mo.observe(detail, { characterData: true, childList: true, subtree: true }); } catch {}
        }
        return () => mo.disconnect();
      }, [node, subId]);
      if (!options.enabled || !options.subagentTelemetry) return null;
      const nativeExpand = node?.querySelector?.('[data-testid="subagent-node-detail"] [data-testid="subagent-expand"]');
      if (!nativeExpand) return null;
      const isExpanded = readSubagentExpanded(node);
      const childCount = readSubagentChildCount(node, subId);
      const baseLabel = isExpanded
        ? uiText('折叠子智能体', 'Collapse subagents')
        : uiText('展开子智能体', 'Expand subagents');
      const tip = childCount > 0 ? `${baseLabel} (${childCount})` : baseLabel;
      const triggerExpand = e => {
        e.stopPropagation();
        e.preventDefault();
        const target = node?.querySelector?.('[data-testid="subagent-node-detail"] [data-testid="subagent-expand"]');
        target?.click?.();
      };
      return h('span', {
        role: 'button',
        tabIndex: 0,
        'data-testid': 'agy-subagent-expand-proxy',
        'data-subagent-id': subId,
        'aria-label': tip,
        'aria-expanded': isExpanded ? 'true' : 'false',
        'data-pt-tip': tip,
        'data-pt-tip-place': 'left',
        className: 'agy-subagent-expand-proxy shrink-0 inline-flex items-center justify-center gap-0.5 px-1 py-0.5 rounded text-[11px] leading-none tabular-nums text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer align-middle',
        onMouseDown: e => { e.stopPropagation(); },
        onAuxClick: e => { e.stopPropagation(); },
        onClick: triggerExpand,
        onKeyDown: e => {
          if (e.key === 'Enter' || e.key === ' ') triggerExpand(e);
        }
      },
        childCount > 0 && h('span', { className: 'leading-none' }, String(childCount)),
        h('svg', {
          width: 13,
          height: 13,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          style: { display: 'block', flexShrink: 0, transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }
        }, h('path', { d: 'M6 4.25L10 8L6 11.75' })));
    }

    function SubagentNodeBadge({ subId }) {
      useRevision();
      if (!options.enabled || !options.subagentTelemetry) return null;
      const stats = subagentStats.get(subId);
      if (!stats) return null;
      const meta = subagentList.find(s => s.id === subId) || { id: subId, title: 'Subagent', status: 'done' };
      const cw = stats.contextWindow || {};
      const pctText = cw.usedPercent != null ? `${cw.usedPercent}%` : (cw.usedTokens > 0 ? tokens(cw.usedTokens) : '');
      const ringColor = cw.usedPercent >= 95 ? 'var(--error)' : cw.usedPercent >= 80 ? 'var(--warning)' : 'var(--primary)';
      const tip = `${stats.modelName || ''}${cw.maxTokens ? ` (${tokens(cw.usedTokens)} / ${tokens(cw.maxTokens)})` : ''}`;
      return h('div', {
        className: 'inline-flex items-center shrink-0',
        onClick: e => e.stopPropagation(),
        onMouseDown: e => e.stopPropagation()
      },
        h(HC, { placement: 'left-start', disableMobileSheet: false },
          h(IC, { asChild: true },
            h('button', {
              type: 'button',
              'data-testid': 'agy-subagent-badge',
              'data-subagent-id': subId,
              'data-pt-tip': tip || uiText('查看子智能体上下文与统计', 'View subagent context & telemetry'),
              'data-pt-tip-place': 'left',
              className: 'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] leading-4 text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors cursor-pointer tabular-nums whitespace-nowrap'
            },
              h('span', { className: 'inline-flex items-center gap-1 font-medium', style: { color: ringColor } },
                h(Ring, { percent: cw.usedPercent, size: 13 }),
                pctText && h('span', null, pctText)),
              stats.shortModel && h('span', { className: 'px-1 rounded bg-secondary text-secondary-foreground' }, stats.shortModel))),
          h(JC, { className: '!w-80 max-h-[80vh] overflow-y-auto pt-popover-card agy-metrics-menu', 'data-testid': 'agy-subagent-popover', 'aria-label': uiText('子智能体详情', 'Subagent details'), role: 'dialog' },
            h(SubagentPopoverDetails, { meta, stats }))));
    }

    function SubagentComposerEntry({ subId }) {
      useRevision();
      if (!options.enabled || !options.subagentTelemetry || (!options.contextRing && !options.speedStats)) return null;
      const stats = subagentStats.get(subId);
      if (!stats) return null;
      const cw = stats.contextWindow || {}, tel = stats.telemetry || {};
      const mutedIndicators = options.composerIndicatorTone === 'muted';
      const compactIndicators = Boolean(options.composerIndicatorCompact);
      const compactPrefix = cw.compactedPending ? '≈' : '';
      const ringText = cw.usedPercent == null
        ? ((cw.usedTokens || 0) > 0 ? `${compactPrefix}${tokens(cw.usedTokens)}` : '')
        : (cw.usedPercent > 0 ? `${compactPrefix}${cw.usedPercent}%` : ((cw.usedTokens || 0) > 0 ? `${compactPrefix}<0.1%` : ''));
      const showRingLabel = Boolean(ringText && !compactIndicators);
      const isOverCapacity = cw.usedPercent == null && Number(cw.reportedMaxTokens) > 0 && (cw.usedTokens || 0) > Number(cw.reportedMaxTokens);
      const ringPercent = isOverCapacity ? 100 : cw.usedPercent;
      const ringColor = mutedIndicators ? undefined : ((isOverCapacity || cw.usedPercent >= 95) ? 'var(--error)' : cw.usedPercent >= 80 ? 'var(--warning)' : undefined);
      const liveSpeed = tel.latestTps ?? tel.tps ?? null;
      const showSpeedLabel = Boolean(liveSpeed != null && !compactIndicators);
      const speedColor = (mutedIndicators || liveSpeed == null) ? undefined : liveSpeed >= 60 ? 'var(--success)' : liveSpeed < 25 ? 'var(--warning)' : undefined;
      return h('span', { className: 'inline-flex items-center gap-0.5 ml-0.5' },
        stats.shortModel && h('span', {
          'data-testid': 'agy-subagent-model-chip',
          'data-pt-tip': stats.modelName || stats.shortModel,
          className: 'text-xs px-1.5 py-0.5 rounded-md bg-secondary text-secondary-foreground whitespace-nowrap shrink-0'
        }, stats.shortModel),
        options.contextRing && h(HC, { placement: 'top-end', disableMobileSheet: false },
          h(IC, { asChild: true }, h(Uy, {
            variant: 'ghost', size: showRingLabel ? 'sm' : 'icon', type: 'button',
            'aria-label': t('上下文窗口'), 'data-testid': 'agy-subagent-context-ring-trigger',
            'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
            'data-indicator-compact': compactIndicators ? 'true' : undefined,
            className: `${showRingLabel ? 'gap-1.5 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`,
            style: { color: ringColor }
          }, h(Ring, { percent: ringPercent }), showRingLabel ? h('span', { className: 'text-sm tabular-nums agy-composer-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.context }, ringText) : null)),
          h(JC, { className: '!w-80 max-h-[80vh] overflow-y-auto pt-popover-card agy-metrics-menu', 'data-testid': 'agy-subagent-popover', 'aria-label': t('上下文窗口'), role: 'dialog' },
            h(ContextDetails, { data: stats, isSubagent: true }))),
        options.speedStats && h(HC, { placement: 'top-end', disableMobileSheet: false },
          h(IC, { asChild: true }, h(Uy, {
            variant: 'ghost', size: showSpeedLabel ? 'sm' : 'icon', type: 'button',
            'aria-label': uiText('子智能体统计', 'Subagent telemetry'), 'data-testid': 'agy-subagent-speed-stats-trigger',
            'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
            'data-indicator-compact': compactIndicators ? 'true' : undefined,
            'data-pt-tip': liveSpeed == null ? uiText('子智能体统计', 'Subagent telemetry') : `${uiText('子智能体统计', 'Subagent telemetry')} ${footerTpsText(liveSpeed)}`,
            className: `${showSpeedLabel ? 'gap-1.5 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`
          }, h('span', { style: { color: speedColor, display: 'inline-flex', alignItems: 'center', flexShrink: 0 } }, h(SpeedIcon, { tps: liveSpeed })),
            showSpeedLabel && h('span', { className: 'text-sm tabular-nums agy-composer-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.speed, style: { color: speedColor } }, footerTpsText(liveSpeed)))),
          h(JC, { className: '!w-72 max-h-[80vh] overflow-y-auto pt-popover-card agy-metrics-menu', 'data-testid': 'agy-subagent-popover', 'aria-label': uiText('子智能体统计', 'Subagent telemetry'), role: 'dialog' },
            h('div', { className: 'flex flex-col pb-0.5' },
              h('div', { className: 'px-2 pt-1.5 pb-1 text-compact font-medium text-muted-foreground truncate', 'data-pt-tip': stats.modelName || undefined }, `${uiText('子智能体统计', 'Subagent telemetry')}${stats.shortModel ? ` (${stats.shortModel})` : ''}`),
              h(SubagentStatsBody, { stats })))));
    }

    function ContextDetails({ data, isSubagent = false }) {
      useRevision();
      const [hoveredKey, setHoveredKey] = typeof R.useState === 'function' ? R.useState(null) : [null, () => {}];
      const [expandedKeys, setExpandedKeys] = typeof R.useState === 'function' ? R.useState({}) : [{}, () => {}];
      const liveData = (!isSubagent && data?.conversationId ? stateForConversation(data.conversationId) : null) || data;
      const cw = liveData?.contextWindow || {};
      const convId = !isSubagent ? String(liveData?.conversationId || data?.conversationId || '').trim() : '';
      const showSessionLimitControl = Boolean(!isSubagent && options.sessionContextLimit);
      const sessionLimit = (showSessionLimitControl && convId) ? getSessionContextLimit(convId) : 0;
      const globalLimit = Number(options.contextLimit) || 0;
      const displayCw = resolveDisplayContextWindow(cw, 0);
      const categories = [...(Array.isArray(cw.categories) ? cw.categories : [])].sort((a, b) => {
        const ra = categoryRank(a.label), rb = categoryRank(b.label);
        if (ra !== rb) return ra - rb;
        return (b.tokens || 0) - (a.tokens || 0);
      });
      const nonFreeCategories = categories
        .map((c, origIdx) => ({ c, origIdx }))
        .filter(({ c }) => c.key !== 'free');
      const usedCategoryTotal = nonFreeCategories.reduce((sum, { c }) => sum + Math.max(0, Number(c.tokens) || 0), 0);
      const segmentWidthPct = c => {
        if (c.percent != null && Number.isFinite(Number(c.percent))) return Number(c.percent);
        if (usedCategoryTotal > 0 && (Number(c.tokens) || 0) > 0) return (Number(c.tokens) / usedCategoryTotal) * 100;
        return 0;
      };
      const colorFor = (c, idx) => c.key === 'free' ? 'var(--secondary)' : (contextPalette[c.label] || fallbackSwatches[idx % fallbackSwatches.length]);
      const usedHeadline = displayCw.usedPercent == null
        ? `${cw.compactedPending ? '≈' : ''}${tokens(displayCw.usedTokens)}`
        : uiText(`${cw.compactedPending ? '约已使用 ' : '已使用 '}${displayCw.usedPercent}%`, `${cw.compactedPending ? '~' : ''}${displayCw.usedPercent}% used`);
      const capacityRight = displayCw.maxTokens == null
        ? `${cw.compactedPending ? '≈' : ''}${tokens(displayCw.usedTokens)}`
        : `${cw.compactedPending ? '≈' : ''}${tokens(displayCw.usedTokens)} / ${tokens(displayCw.maxTokens)}`;
      const globalLimitLabel = globalLimit > 0
        ? `${uiText('全局', 'Global')} (${formatContextLimitShort(globalLimit)})`
        : uiText('全局 (默认)', 'Global (Default)');
      const sessionLimitHint = !convId
        ? uiText('发送首条消息后可设置', 'Send first message to set')
        : (sessionLimit > 0
          ? uiText('下次发消息生效', 'Applies on next message')
          : '');
      const sectionTip = cw.compactedPending
        ? uiText(
            `刚完成上下文压缩${cw.preCompactPercent != null && cw.usedPercent != null ? `（原 ${cw.preCompactPercent}% -> 约 ${cw.usedPercent}%）` : ''}，下次发消息后将自动更新为服务端精确值。`,
            `Context just compacted${cw.preCompactPercent != null && cw.usedPercent != null ? ` (${cw.preCompactPercent}% -> ~${cw.usedPercent}%)` : ''}; exact provider tokens will update on your next message.`
          )
        : uiText('总用量来自最近一次模型请求，各分类占比按客户端估算折算。', 'Total usage comes from the latest model request; category shares follow client-side estimation.');
      const stepTotalIn = (cw.cacheReadTokens || 0) + (cw.inputTokens || 0);
      const stepCacheNum = stepTotalIn > 0 ? Math.min(100, Math.max(0, cw.cacheReadTokens / stepTotalIn * 100)) : 0;
      const stepNewNum = stepTotalIn > 0 ? Math.max(0, 100 - stepCacheNum) : 0;
      const stepCachePct = stepTotalIn > 0 ? `${stepCacheNum.toFixed(1)}%` : null;
      const stepNewPct = stepTotalIn > 0 ? `${stepNewNum.toFixed(1)}%` : null;
      const multiModels = Array.isArray(cw.models) ? cw.models : [];
      const showOrchestrator = Boolean(cw.hasOrchestrator) && multiModels.length > 1;
      const subEntries = !isSubagent && options.subagentTelemetry && liveData?.conversationId === currentId()
        ? subagentList.map(meta => ({ meta, stats: subagentStats.get(meta.id) })).filter(item => item.stats)
        : [];
      return h(R.Fragment, null,
        h('div', { className: 'flex flex-col px-2 pt-1.5 pb-1', 'data-testid': 'agy-context-breakdown' },
          showSessionLimitControl && h('div', { className: 'agy-ctx-limit-box', 'data-testid': 'agy-session-context-limit-box' },
            h('div', { className: 'agy-ctx-limit-head' },
              h('span', { className: 'agy-ctx-limit-title' }, uiText('当前会话上限', 'Session context target')),
              sessionLimitHint && h('span', {
                className: 'agy-ctx-limit-hint',
                'data-testid': 'agy-session-context-limit-hint'
              }, sessionLimitHint)),
            h('div', {
              className: 'agy-ctx-limit-rail',
              role: 'radiogroup',
              'aria-label': uiText('当前会话上限', 'Session context target'),
              'data-testid': 'agy-session-context-limit'
            },
              ...SESSION_CONTEXT_LIMIT_VALUES.map(opt => {
                const selected = sessionLimit === opt;
                const key = opt === 0 ? 'global' : formatContextLimitShort(opt).toLowerCase();
                const optLabel = opt === 0 ? globalLimitLabel : formatContextLimitShort(opt);
                return h('button', {
                  key,
                  type: 'button',
                  role: 'radio',
                  'aria-checked': selected,
                  disabled: !convId,
                  className: 'agy-ctx-limit-opt',
                  'data-testid': `agy-session-context-limit-${key}`,
                  translate: opt > 0 ? 'no' : undefined,
                  onClick: () => { if (convId) setSessionContextLimit(convId, opt); }
                }, optLabel);
              }))),
          h('div', { className: 'flex items-center justify-between gap-2 mb-1.5', 'data-pt-tip': sectionTip },
            h('span', { className: 'text-xs text-muted-foreground' }, uiText('上下文窗口', 'Context')),
            cw.compactedPending
              ? h('span', {
                  'data-testid': 'agy-compact-pending-badge',
                  style: { fontSize: 'var(--text-xs)', padding: '1px 6px', borderRadius: 9999, background: 'color-mix(in srgb, var(--primary) 14%, transparent)', color: 'var(--primary)' }
                }, uiText('刚完成压缩（估）', 'Compacted (est.)'))
              : cw.compactions > 0 && h('span', {
                  style: { fontSize: 'var(--text-xs)', padding: '1px 6px', borderRadius: 9999, background: 'var(--secondary)', color: 'var(--muted-foreground)' }
                }, uiText(`已压缩 ${cw.compactions} 次`, `Compacted ${cw.compactions}x`))),
          h('div', { className: 'flex items-baseline justify-between gap-3 mb-2 tabular-nums', 'data-pt-tip': sectionTip },
            h('span', { className: 'text-sm font-medium text-foreground' }, usedHeadline),
            h('span', { className: 'text-compact text-muted-foreground whitespace-nowrap' }, capacityRight)),
          h('div', {
            style: { display: 'flex', height: 7, gap: 1, borderRadius: 9999, overflow: 'hidden', background: 'var(--secondary)', marginBottom: 8 },
            role: displayCw.usedPercent == null ? 'img' : 'meter',
            'aria-label': t('上下文用量'),
            'aria-valuenow': displayCw.usedPercent ?? undefined,
            'aria-valuemin': 0,
            'aria-valuemax': 100
          },
            nonFreeCategories.filter(({ c }) => segmentWidthPct(c) > 0).map(({ c, origIdx }) => {
              const segKey = c.key || c.label;
              return h('span', {
                key: segKey,
                className: 'agy-ctx-seg',
                'data-testid': `agy-ctx-seg-${segKey}`,
                'data-active': hoveredKey === segKey ? 'true' : undefined,
                'data-dimmed': hoveredKey && hoveredKey !== segKey ? 'true' : undefined,
                onMouseEnter: () => setHoveredKey(segKey),
                onMouseLeave: () => setHoveredKey(null),
                style: { width: `${Math.max(0.4, segmentWidthPct(c))}%`, background: colorFor(c, origIdx), height: '100%' }
              });
            })),
          h('div', { className: 'flex flex-col gap-0.5' },
            ...categories.map((c, i) => {
              const rowKey = c.key || c.label;
              const parentNorm = String(c.label || '').trim().toLowerCase();
              const rawKids = c.key === 'free' || !Array.isArray(c.children)
                ? []
                : c.children.filter(ch => ch && String(ch.label || '').trim() && Number.isFinite(Number(ch.tokens)) && Number(ch.tokens) > 0);
              const childItems = rawKids.length === 1 && String(rawKids[0].label || '').trim().toLowerCase() === parentNorm
                ? []
                : rawKids;
              const expandable = childItems.length > 0;
              const isExpanded = expandable && Boolean(expandedKeys?.[rowKey]);
              const rowContent = [
                h('span', {
                  key: 'swatch',
                  style: {
                    width: 10,
                    height: 10,
                    borderRadius: 2.5,
                    flexShrink: 0,
                    background: colorFor(c, i),
                    boxShadow: c.key === 'free' ? 'inset 0 0 0 1px var(--border)' : 'none'
                  }
                }),
                expandable
                  ? h('span', { key: 'label', className: 'flex-1 min-w-0 inline-flex items-center gap-1' },
                      h('span', { className: 'truncate text-secondary-foreground' }, contextCategoryName(c.label)),
                      h('span', { className: 'agy-ctx-chevron', 'aria-hidden': true }, ChevronIcon()))
                  : h('span', { key: 'label', className: 'flex-1 min-w-0 truncate text-secondary-foreground' }, contextCategoryName(c.label)),
                h('span', { key: 'tokens', className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(c.tokens)),
                h('span', { key: 'pct', className: 'text-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, c.percent == null ? '-' : `${Number(c.percent).toFixed(1)}%`)
              ];
              const rowProps = {
                key: expandable ? `${rowKey}-btn` : rowKey,
                className: `agy-ctx-row${expandable ? ' agy-ctx-row-expandable' : ''} flex items-center gap-2.5 text-compact tabular-nums`,
                'data-testid': `agy-ctx-row-${rowKey}`,
                'data-active': hoveredKey === rowKey ? 'true' : undefined,
                'data-dimmed': hoveredKey && hoveredKey !== rowKey ? 'true' : undefined,
                onMouseEnter: () => setHoveredKey(rowKey),
                onMouseLeave: () => setHoveredKey(null),
                ...(expandable ? {
                  type: 'button',
                  'aria-expanded': isExpanded,
                  onClick: () => setExpandedKeys(prev => ({ ...(prev || {}), [rowKey]: !prev?.[rowKey] }))
                } : {})
              };
              const rowEl = h(expandable ? 'button' : 'div', rowProps, ...rowContent);
              if (!expandable) return rowEl;
              return h(R.Fragment, { key: rowKey },
                rowEl,
                isExpanded && h('div', {
                  className: 'agy-ctx-children flex flex-col gap-0.5',
                  'data-testid': `agy-ctx-children-${rowKey}`
                }, ...childItems.map((child, childIdx) => h('div', {
                  key: `${rowKey}-child-${childIdx}-${child.label}`,
                  className: 'agy-ctx-child-row flex items-center gap-2.5 tabular-nums',
                  'data-testid': `agy-ctx-child-${rowKey}-${childIdx}`
                },
                  h('span', { className: 'flex-1 min-w-0 truncate text-muted-foreground', 'data-pt-tip': child.label }, contextChildName(child.label)),
                  h('span', { className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(child.tokens)),
                  h('span', { className: 'text-muted-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, child.percent == null ? '-' : `${Number(child.percent).toFixed(1)}%`)))));
            })),
          !cw.compactedPending && stepTotalIn > 0 && h('div', { className: 'flex flex-col gap-0.5 mt-2 pt-2 border-t border-border', 'data-testid': 'agy-step-cache-breakdown' },
            h('div', {
              className: 'agy-step-cache-bar',
              'data-testid': 'agy-step-cache-bar',
              role: 'img',
              'aria-label': uiText(`本步输入缓存复用 ${stepCachePct}，新增 ${stepNewPct}`, `Step input: ${stepCachePct} cached, ${stepNewPct} new`)
            },
              stepCacheNum > 0 && h('span', {
                className: 'agy-step-cache-seg',
                'data-testid': 'agy-step-cache-bar-cached',
                style: {
                  width: `${stepCacheNum.toFixed(2)}%`,
                  background: 'var(--primary)',
                  borderRadius: stepNewNum > 0 ? '9999px 2px 2px 9999px' : '9999px'
                }
              }),
              stepNewNum > 0 && h('span', {
                className: 'agy-step-cache-seg',
                'data-testid': 'agy-step-cache-bar-new',
                style: {
                  width: `${stepNewNum.toFixed(2)}%`,
                  background: 'var(--chart-2, var(--warning))',
                  borderRadius: stepCacheNum > 0 ? '2px 9999px 9999px 2px' : '9999px'
                }
              })),
            h('div', { className: 'flex items-center gap-2.5 py-0.5 text-compact tabular-nums', 'data-pt-tip': uiText('最近一次请求中命中服务端缓存直接复用的上下文 Token', 'Prompt tokens served from server cache in the latest request') },
              h('span', { style: { width: 8, height: 8, borderRadius: 9999, flexShrink: 0, background: 'var(--primary)' } }),
              h('span', { className: 'flex-1 min-w-0 truncate text-secondary-foreground' }, uiText('缓存复用上下文', 'Cached context')),
              h('span', { className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(cw.cacheReadTokens)),
              h('span', { className: 'text-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, stepCachePct)),
            h('div', { className: 'flex items-center gap-2.5 py-0.5 text-compact tabular-nums', 'data-pt-tip': uiText('最近一次请求中新发送或未命中缓存的输入 Token', 'Fresh non-cached input tokens sent in the latest request') },
              h('span', { style: { width: 8, height: 8, borderRadius: 9999, flexShrink: 0, background: 'var(--chart-2, var(--warning))' } }),
              h('span', { className: 'flex-1 min-w-0 truncate text-secondary-foreground' }, uiText('本步新增输入', 'New input')),
              h('span', { className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(cw.inputTokens)),
              h('span', { className: 'text-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, stepNewPct)))),
        showOrchestrator && h(R.Fragment, null,
          separator('models-separator'),
          h('div', { className: 'flex flex-col px-2 pt-1 pb-1.5 gap-2', 'data-testid': 'agy-model-contexts' },
            h('div', { className: 'text-xs text-muted-foreground' }, uiText('Orchestrator 上下文', 'Orchestrator context')),
            ...multiModels.map(entry => {
              const roleText = entry.role === 'execution' ? uiText('执行', 'Exec') : entry.role === 'planner' ? uiText('规划', 'Plan') : '';
              const barPct = Math.min(100, Math.max(0, entry.usedPercent ?? 0));
              const barColor = entry.usedPercent >= 95 ? 'var(--error)' : entry.usedPercent >= 80 ? 'var(--warning)' : entry.isCurrent ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 60%, transparent)';
              return h('div', { key: entry.key, className: 'flex flex-col gap-1', 'data-pt-tip': entry.fullName || undefined },
                h('div', { className: 'flex items-center justify-between gap-2 text-compact tabular-nums' },
                  h('div', { className: 'flex items-center gap-1.5 min-w-0' },
                    h('span', {
                      style: {
                        width: 7,
                        height: 7,
                        borderRadius: 9999,
                        flexShrink: 0,
                        background: entry.isCurrent ? 'var(--primary)' : 'transparent',
                        border: entry.isCurrent ? 'none' : '1.5px solid var(--muted-foreground)'
                      }
                    }),
                    roleText && h('span', {
                      style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 4, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 }
                    }, roleText),
                    h('span', { className: `truncate ${entry.isCurrent ? 'font-medium text-foreground' : 'text-secondary-foreground'}` }, entry.shortName),
                    entry.isCurrent && h('span', {
                      style: { fontSize: 'var(--text-xs)', padding: '0 5px', borderRadius: 4, background: 'color-mix(in srgb, var(--primary) 14%, transparent)', color: 'var(--primary)', flexShrink: 0 }
                    }, uiText('当前', 'Active')),
                    entry.compactions > 0 && h('span', {
                      style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 9999, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 },
                      'data-pt-tip': uiText(`已压缩 ${entry.compactions} 次`, `Compacted ${entry.compactions} time(s)`)
                    }, `${entry.compactions}`)),
                  h('div', { className: 'flex items-center gap-1.5 whitespace-nowrap shrink-0' },
                    entry.usedPercent != null && h('span', { className: 'font-medium text-foreground' }, `${entry.usedPercent.toFixed(1)}%`))),
                h('div', { className: 'flex items-center gap-2 tabular-nums' },
                  h('div', { style: { flex: 1, height: 4, borderRadius: 9999, overflow: 'hidden', background: 'var(--secondary)' } },
                    h('div', { style: { width: `${barPct}%`, height: '100%', background: barColor, borderRadius: 9999 } })),
                  h('span', { style: { fontSize: 'var(--text-xs)' }, className: 'text-muted-foreground whitespace-nowrap shrink-0' }, entry.maxTokens ? `${tokens(entry.usedTokens)} / ${tokens(entry.maxTokens)}` : tokens(entry.usedTokens))));
            }))),
        subEntries.length > 0 && h(R.Fragment, null,
          separator('subagents-separator'),
          h('div', { className: 'flex flex-col px-2 pt-1 pb-1.5 gap-2', 'data-testid': 'agy-subagent-contexts' },
            h(SubagentSectionHeader, { label: uiText('子智能体上下文', 'Subagents'), count: subEntries.length }),
            h('div', { className: 'flex flex-col gap-2 max-h-48 overflow-y-auto' },
              ...subEntries.map(({ meta, stats: s }) => {
                const scw = s.contextWindow || {}, stel = s.telemetry || {};
                const pct = Math.min(100, Math.max(0, scw.usedPercent ?? 0));
                const barColor = scw.usedPercent >= 95 ? 'var(--error)' : scw.usedPercent >= 80 ? 'var(--warning)' : 'var(--primary)';
                const dotColor = meta.status === 'running' ? 'var(--primary)' : meta.status === 'killed' ? 'var(--muted-foreground)' : 'var(--success)';
                const subRouting = resolveRoutingInfo(s.modelName, s.responseModel, s.routingKind, s.routingBadge);
                const subTip = `${meta.title}${s.modelName ? ` (${s.modelName})` : ''}${s.responseModel ? `\n${uiText('实际返回', 'Actual response')}: ${s.responseModel}` : ''}`;
                return h('button', {
                  key: meta.id, type: 'button',
                  'data-testid': `agy-subagent-ctx-${meta.id}`,
                  onClick: () => { adapter.openSubagent?.(meta.id); },
                  className: 'flex flex-col gap-1 w-full text-left rounded-md px-1.5 py-1 hover:bg-secondary/70 transition-colors cursor-pointer'
                },
                  h('div', { className: 'flex items-center justify-between gap-2 text-compact tabular-nums' },
                    h('div', { className: 'flex items-center gap-1.5 min-w-0' },
                      h('span', { style: { width: 6, height: 6, borderRadius: 9999, flexShrink: 0, background: dotColor } }),
                      h('span', { className: 'truncate font-medium text-foreground', 'data-pt-tip': subTip }, meta.title),
                      s.shortModel && h('span', {
                        className: 'inline-flex items-center',
                        style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 4, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 },
                        'data-pt-tip': s.responseModel ? `${uiText('实际返回', 'Actual response')}: ${s.responseModel}${subRouting.kind === 'variant' ? `\n${uiText('同族路由变体（多为灰度或分档）', 'Same-family routing variant (often rollout or tiering)')}` : ''}` : undefined
                      },
                        s.shortModel,
                        subRouting.kind === 'variant' && h('span', {
                          'data-testid': 'agy-subagent-routing-badge',
                          'data-routing': 'variant',
                          className: 'font-mono',
                          style: { marginLeft: 4, paddingLeft: 4, borderLeft: '1px solid color-mix(in srgb, currentColor 22%, transparent)', fontSize: 9.5, opacity: 0.78 }
                        }, subRouting.badge)),
                      subRouting.kind === 'mismatch' && h('span', {
                        'data-testid': 'agy-subagent-routing-badge',
                        'data-routing': 'mismatch',
                        'data-pt-tip': `${uiText('实际返回', 'Actual response')}: ${s.responseModel}`,
                        style: { fontSize: 9.5, padding: '0 4px', borderRadius: 4, background: 'color-mix(in srgb, var(--warning) 16%, transparent)', color: 'var(--warning)', flexShrink: 0 }
                      }, uiText('异族返回', 'Cross-family model')),
                      scw.compactions > 0 && h('span', { style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 9999, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 }, 'data-pt-tip': uiText(`已压缩 ${scw.compactions} 次`, `Compacted ${scw.compactions}x`) }, `${scw.compactions}`)),
                    scw.usedPercent != null && h('span', { className: 'font-medium text-foreground whitespace-nowrap shrink-0' }, `${scw.usedPercent}%`)),
                  h('div', { className: 'flex items-center gap-2 tabular-nums' },
                    h('div', { style: { flex: 1, height: 4, borderRadius: 9999, overflow: 'hidden', background: 'var(--secondary)' } },
                      h('div', { style: { width: `${pct}%`, height: '100%', background: barColor, borderRadius: 9999 } })),
                    h('span', { style: { fontSize: 'var(--text-xs)' }, className: 'text-muted-foreground whitespace-nowrap shrink-0' }, scw.maxTokens ? `${tokens(scw.usedTokens)} / ${tokens(scw.maxTokens)}` : tokens(scw.usedTokens))),
                  h('div', { className: 'flex items-center flex-wrap gap-x-2.5 gap-y-0.5 tabular-nums text-muted-foreground', style: { fontSize: 'var(--text-xs)' } },
                    stel.totalTokens > 0 && h('span', null, `${uiText('总 ', 'Total ')}${tokens(stel.totalTokens)}`),
                    stel.cacheHitPercent != null && h('span', null, `${uiText('缓存 ', 'Cache ')}${stel.cacheHitPercent}%`),
                    stel.tps != null && h('span', null, `${stel.tps} tok/s`),
                    s.costUsd != null && s.costUsd > 0 && h('span', null, moneyText(s.costUsd))));
              })))));
    }

    let sparklineIdSeq = 0;

    function CloseSmallIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 6l12 12' }),
        h('path', { d: 'M18 6L6 18' }));
    }

    function ExportMarkdownModal({ conversationId, title, onClose }) {
      useRevision();
      const [includeTools, setIncludeTools] = typeof R.useState === 'function' ? R.useState(false) : [false, () => {}];
      const [includeThinking, setIncludeThinking] = typeof R.useState === 'function' ? R.useState(false) : [false, () => {}];
      const [exportBusy, setExportBusy] = typeof R.useState === 'function' ? R.useState('') : ['', () => {}];
      const [exportFeedback, setExportFeedback] = typeof R.useState === 'function' ? R.useState('') : ['', () => {}];
      const [exportError, setExportError] = typeof R.useState === 'function' ? R.useState('') : ['', () => {}];
      const exportStateRef = typeof R.useRef === 'function' ? R.useRef(null) : null;
      if (exportStateRef && !exportStateRef.current) exportStateRef.current = { seq: 0, timer: null, unmounted: false };
      const exportCid = typeof conversationId === 'string' ? conversationId.trim() : '';
      const exportTitle = typeof title === 'string' ? title.trim() : '';
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          if (exportStateRef?.current) exportStateRef.current.unmounted = false;
          return () => {
            if (exportStateRef?.current) {
              exportStateRef.current.unmounted = true;
              if (exportStateRef.current.timer) {
                clearTimeout(exportStateRef.current.timer);
                exportStateRef.current.timer = null;
              }
            }
          };
        }, []);
        R.useEffect(() => {
          const onKeyDown = e => {
            if (e?.key === 'Escape') {
              e.preventDefault?.();
              e.stopPropagation?.();
              onClose?.();
            }
          };
          const target = typeof window !== 'undefined' && typeof window.addEventListener === 'function'
            ? window
            : (typeof document !== 'undefined' && typeof document.addEventListener === 'function' ? document : null);
          target?.addEventListener?.('keydown', onKeyDown, true);
          return () => {
            target?.removeEventListener?.('keydown', onKeyDown, true);
          };
        }, [onClose]);
        R.useEffect(() => {
          setExportError('');
          setExportFeedback('');
          setExportBusy('');
        }, [exportCid]);
      }
      const describeExportError = err => {
        const code = err?.code || '';
        if (code === 'EMPTY_CONVERSATION') return uiText('当前会话暂无可导出的内容', 'No exportable conversation content yet');
        if (code === 'INVALID_CONVERSATION_ID') return uiText('当前会话暂不支持导出', 'Current conversation cannot be exported');
        if (code === 'SSH_HOST_PENDING') return uiText('正在识别 SSH 远端主机，请稍候重试', 'Detecting the remote SSH host. Try again in a moment.');
        if (code === 'CLIPBOARD_UNAVAILABLE') return uiText('无法访问剪贴板', 'Clipboard is unavailable');
        return toTw(err?.message || '') || uiText('导出失败，请稍后重试', 'Export failed. Please try again.');
      };
      const downloadMarkdownFile = (filename, markdown) => {
        const safeName = typeof filename === 'string' && filename.trim() ? filename.trim() : 'conversation.md';
        const hasBlob = typeof globalThis.Blob === 'function' && typeof globalThis.URL?.createObjectURL === 'function';
        const url = hasBlob
          ? globalThis.URL.createObjectURL(new globalThis.Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
          : `data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`;
        const link = document.createElement('a');
        link.href = url;
        link.download = safeName;
        if (link.style) link.style.display = 'none';
        if (document.body?.appendChild) document.body.appendChild(link);
        else document.body?.append?.(link);
        link.click?.();
        link.remove?.();
        if (url.startsWith('blob:')) {
          setTimeout(() => { try { globalThis.URL.revokeObjectURL(url); } catch {} }, 1500);
        }
      };
      const copyMarkdownText = async text => {
        const clip = globalThis.navigator?.clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
        if (typeof clip?.writeText === 'function') {
          await clip.writeText(text);
          return;
        }
        if (typeof document?.execCommand === 'function' && document.body) {
          const area = document.createElement('textarea');
          area.value = text;
          if (area.style) {
            area.style.position = 'fixed';
            area.style.opacity = '0';
            area.style.pointerEvents = 'none';
          }
          if (document.body.appendChild) document.body.appendChild(area);
          else document.body.append?.(area);
          try {
            area.focus?.();
            area.select?.();
            if (document.execCommand('copy')) return;
          } finally {
            area.remove?.();
          }
        }
        throw Object.assign(new Error(uiText('无法访问剪贴板', 'Clipboard is unavailable')), { code: 'CLIPBOARD_UNAVAILABLE' });
      };
      const runExportAction = async mode => {
        if (exportBusy) return;
        if (!exportCid) {
          setExportFeedback('');
          setExportError(uiText('当前会话暂无可导出的内容', 'No exportable conversation content yet'));
          return;
        }
        const refState = exportStateRef?.current;
        const seq = refState ? ++refState.seq : 0;
        if (refState?.timer) { clearTimeout(refState.timer); refState.timer = null; }
        setExportError('');
        setExportFeedback('');
        setExportBusy(mode);
        try {
          const res = await request('session.exportMarkdown', {
            conversationId: exportCid,
            includeTools: Boolean(includeTools),
            includeThinking: Boolean(includeThinking),
            ...(exportTitle ? { title: exportTitle } : {})
          });
          if (disposed || refState?.unmounted || (refState && refState.seq !== seq)) return;
          if (!res || res.ok === false || typeof res.markdown !== 'string' || !res.markdown.trim()) {
            const err = new Error(res?.error || '');
            err.code = res?.code || 'EMPTY_CONVERSATION';
            throw err;
          }
          if (mode === 'copy') {
            await copyMarkdownText(res.markdown);
            if (disposed || refState?.unmounted || (refState && refState.seq !== seq)) return;
            setExportFeedback('copied');
          } else {
            downloadMarkdownFile(res.filename, res.markdown);
            setExportFeedback('downloaded');
          }
          const timer = setTimeout(() => {
            if (!disposed && !refState?.unmounted && (!refState || refState.seq === seq)) {
              onClose?.();
            }
          }, 450);
          if (refState) refState.timer = timer;
        } catch (err) {
          if (disposed || refState?.unmounted || (refState && refState.seq !== seq)) return;
          setExportError(describeExportError(err));
        } finally {
          if (!disposed && !refState?.unmounted && (!refState || refState.seq === seq)) {
            setExportBusy('');
          }
        }
      };
      return h('div', {
        className: 'agy-export-backdrop',
        'data-testid': 'agy-export-md-backdrop',
        onClick: e => {
          if (e?.target === e?.currentTarget) onClose?.();
        }
      },
      h('div', {
        className: 'agy-export-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': uiText('导出 Markdown', 'Export Markdown'),
        'data-testid': 'agy-export-md-panel',
        onClick: e => { e?.stopPropagation?.(); }
      },
        h('div', { className: 'agy-export-head' },
          h('div', { className: 'agy-export-head-text' },
            h('div', { className: 'agy-export-title' }, uiText('导出 Markdown', 'Export Markdown')),
            exportTitle ? h('div', { className: 'agy-export-sub', 'data-testid': 'agy-export-md-conv-title', title: exportTitle }, exportTitle) : null),
          h('button', {
            type: 'button',
            className: 'agy-stats-icon-btn',
            'data-testid': 'agy-export-md-close',
            'aria-label': uiText('关闭', 'Close'),
            onClick: () => onClose?.()
          }, h(CloseSmallIcon))),
        h('div', { className: 'agy-export-checks' },
          h('label', { className: 'agy-export-check' },
            h('input', {
              type: 'checkbox',
              'data-testid': 'agy-export-opt-tools',
              checked: includeTools,
              disabled: Boolean(exportBusy),
              onChange: e => { setIncludeTools(Boolean(e?.target?.checked)); setExportError(''); }
            }),
            h('span', null, uiText('附带工具调用摘要与轮次统计', 'Include tool summaries & turn stats'))),
          h('label', { className: 'agy-export-check' },
            h('input', {
              type: 'checkbox',
              'data-testid': 'agy-export-opt-thinking',
              checked: includeThinking,
              disabled: Boolean(exportBusy),
              onChange: e => { setIncludeThinking(Boolean(e?.target?.checked)); setExportError(''); }
            }),
            h('span', null, uiText('包含思考过程 (Thinking)', 'Include thinking process')))),
        exportError ? h('div', { className: 'agy-export-error', 'data-testid': 'agy-export-md-error' }, exportError) : null,
        h('div', { className: 'agy-export-actions' },
          h('button', {
            type: 'button',
            className: 'agy-export-btn agy-export-btn-secondary',
            'data-testid': 'agy-export-md-copy',
            disabled: Boolean(exportBusy),
            onClick: () => { void runExportAction('copy'); }
          }, exportBusy === 'copy'
            ? uiText('正在复制…', 'Copying…')
            : (exportFeedback === 'copied'
              ? uiText('已复制', 'Copied')
              : uiText('复制 Markdown', 'Copy Markdown'))),
          h('button', {
            type: 'button',
            className: 'agy-export-btn agy-export-btn-primary',
            'data-testid': 'agy-export-md-download',
            disabled: Boolean(exportBusy),
            onClick: () => { void runExportAction('download'); }
          }, exportBusy === 'download'
            ? uiText('正在导出…', 'Exporting…')
            : (exportFeedback === 'downloaded'
              ? uiText('已导出', 'Exported')
              : uiText('下载 .md', 'Download .md'))))));
    }

    function SessionStatsDetails({ data }) {
      useRevision();
      const [hoveredReqIdx, setHoveredReqIdx] = typeof R.useState === 'function' ? R.useState(null) : [null, () => {}];
      const [modelsExpanded, setModelsExpanded] = typeof R.useState === 'function' ? R.useState(false) : [false, () => {}];
      const fallbackSparkIdRef = typeof R.useRef === 'function' ? R.useRef(null) : null;
      if (fallbackSparkIdRef && !fallbackSparkIdRef.current) fallbackSparkIdRef.current = `s${++sparklineIdSeq}`;
      const rawSparkUid = typeof R.useId === 'function' ? R.useId() : (fallbackSparkIdRef?.current || `s${++sparklineIdSeq}`);
      const sparkGradId = `agy-spark-grad-${String(rawSparkUid).replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const liveData = (data?.conversationId ? stateForConversation(data.conversationId) : null) || data;
      const stats = liveData?.telemetry || {};
      const rawReqs = Array.isArray(liveData?.requests) ? liveData.requests : [];
      const resolveReqCacheHit = r => {
        if (r?.cacheHitPercent != null && Number.isFinite(Number(r.cacheHitPercent))) {
          return Math.min(100, Math.max(0, Number(Number(r.cacheHitPercent).toFixed(1))));
        }
        const inTok = Number(r?.inputTokens);
        const cacheTok = Number(r?.cacheReadTokens);
        const validIn = Number.isFinite(inTok) && inTok > 0 ? inTok : 0;
        const validCache = Number.isFinite(cacheTok) && cacheTok > 0 ? cacheTok : 0;
        const totalIn = validIn + validCache;
        return totalIn > 0 ? Math.min(100, Math.max(0, Number((validCache / totalIn * 100).toFixed(1)))) : null;
      };
      const buildSmoothPath = pts => {
        if (!pts.length) return '';
        let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i], p1 = pts[i + 1];
          const cx = (p0.x + p1.x) / 2;
          d += ` C${cx.toFixed(1)},${p0.y.toFixed(1)} ${cx.toFixed(1)},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
        }
        return d;
      };
      const isAuxSparkReq = r => r?.kind === 'compaction' || r?.role === 'compaction' || r?.kind === 'checkpoint' || r?.role === 'checkpoint';
      const requestRetryCount = r => {
        const n = Number(r?.retries);
        if (Number.isInteger(n) && n > 0) return n;
        const errs = Array.isArray(r?.retryErrors)
          ? r.retryErrors.filter(e => typeof e === 'string' && e.trim() && e !== r?.error)
          : [];
        return errs.length;
      };
      const speedSeries = rawReqs
        .map((r, i) => ({
          v: Number(r?.tps),
          outTok: Number(r?.outputTokens),
          thinkingTok: Number.isFinite(Number(r?.thinkingTokens)) && Number(r.thinkingTokens) > 0 ? Number(r.thinkingTokens) : 0,
          ttftMs: validLatencyMs(r?.ttftMs),
          tpsMode: r?.tpsMode === 'stream' || r?.tpsMode === 'whole' ? r.tpsMode : null,
          retries: requestRetryCount(r),
          durMs: Number(r?.tpsDurationMs > 0 ? r.tpsDurationMs : r?.durationMs),
          aux: isAuxSparkReq(r),
          cacheHit: resolveReqCacheHit(r),
          idx: Number.isInteger(r?.requestIndex) && r.requestIndex > 0 ? r.requestIndex : i + 1,
          model: typeof r?.model === 'string' ? r.model.trim() : '',
          timestampMs: r?.timestampMs != null && r.timestampMs !== '' && Number.isFinite(Number(r.timestampMs)) ? Number(r.timestampMs) : null
        }))
        .filter(x => !x.aux && Number.isFinite(x.v) && x.v > 0)
        .slice(-14);
      const speedAvg = (() => {
        if (!speedSeries.length) return stats?.tps != null && Number.isFinite(Number(stats.tps)) ? Number(stats.tps) : null;
        const weighted = speedSeries.filter(x => Number.isFinite(x.outTok) && x.outTok > 0 && Number.isFinite(x.durMs) && x.durMs > 0);
        if (weighted.length === speedSeries.length) {
          const sumOut = weighted.reduce((n, x) => n + x.outTok, 0);
          const sumDur = weighted.reduce((n, x) => n + x.durMs, 0);
          if (sumDur > 0) return Number((sumOut * 1000 / sumDur).toFixed(1));
        }
        return Number((speedSeries.reduce((n, x) => n + x.v, 0) / speedSeries.length).toFixed(1));
      })();
      const hasCacheSeries = speedSeries.filter(x => x.cacheHit != null).length >= 2;
      const cwW = 244, cwH = 52, padX = 5, padTop = 7, padBot = 5;
      const plotW = cwW - padX * 2;
      let chartCoords = [], chartLinePath = '', chartAreaPath = '', chartAvgY = null, chartLastCoord = null;
      let cacheLinePath = '', cacheIsolatedPts = [], cacheLastCoord = null;
      if (speedSeries.length >= 2) {
        const vals = speedSeries.map(x => x.v);
        const maxVal = Math.max(...vals, speedAvg ?? 0, 1) * 1.08;
        const minVal = Math.max(0, Math.min(...vals, speedAvg ?? vals[0]) * 0.72);
        const span = Math.max(maxVal - minVal, 1);
        const toY = v => cwH - padBot - ((v - minVal) / span) * (cwH - padTop - padBot);
        const cacheToY = pct => cwH - padBot - (Math.min(100, Math.max(0, pct)) / 100) * (cwH - padTop - padBot);
        chartCoords = speedSeries.map((pt, i) => ({
          x: padX + (i / Math.max(speedSeries.length - 1, 1)) * plotW,
          y: toY(pt.v),
          cacheY: pt.cacheHit != null ? cacheToY(pt.cacheHit) : null,
          ...pt
        }));
        chartLinePath = buildSmoothPath(chartCoords);
        chartAreaPath = `${chartLinePath} L${chartCoords[chartCoords.length - 1].x.toFixed(1)},${cwH - 2} L${chartCoords[0].x.toFixed(1)},${cwH - 2} Z`;
        chartLastCoord = chartCoords[chartCoords.length - 1];
        if (speedAvg != null) chartAvgY = toY(speedAvg);
        if (hasCacheSeries) {
          const cacheSegments = [];
          let currentSeg = [];
          for (const c of chartCoords) {
            if (c.cacheY != null) {
              currentSeg.push({ x: c.x, y: c.cacheY });
            } else if (currentSeg.length) {
              cacheSegments.push(currentSeg);
              currentSeg = [];
            }
          }
          if (currentSeg.length) cacheSegments.push(currentSeg);
          cacheLinePath = cacheSegments.filter(seg => seg.length >= 2).map(buildSmoothPath).join(' ');
          cacheIsolatedPts = cacheSegments.filter(seg => seg.length === 1).map(seg => seg[0]);
          cacheLastCoord = [...chartCoords].reverse().find(c => c.cacheY != null) || null;
        }
      }
      const hoveredPt = hoveredReqIdx != null ? chartCoords.find(c => c.idx === hoveredReqIdx) || null : null;
      const fmtSparkTime = ms => {
        if (!Number.isFinite(ms)) return '';
        try { return new Date(ms).toLocaleTimeString(options.language || 'zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); } catch { return ''; }
      };
      const hoverMeta = hoveredPt ? [hoveredPt.model, fmtSparkTime(hoveredPt.timestampMs)].filter(Boolean).join(' ') : '';
      const ptHasDetails = pt => Boolean(
        pt && (
          (Number.isFinite(pt.outTok) && pt.outTok > 0) ||
          pt.ttftMs != null ||
          pt.tpsMode === 'stream' ||
          pt.tpsMode === 'whole' ||
          pt.retries > 0
        )
      );
      const anySparkDetails = chartCoords.some(ptHasDetails);
      const detailPt = hoveredPt || (anySparkDetails ? (ptHasDetails(chartLastCoord) ? chartLastCoord : [...chartCoords].reverse().find(ptHasDetails) || null) : null);
      const sparkDetailModeLabel = detailPt?.tpsMode === 'stream'
        ? uiText('流式', 'Stream')
        : detailPt?.tpsMode === 'whole'
          ? uiText('整包', 'End-to-end')
          : '';
      const sparkDetailTip = ptHasDetails(detailPt)
        ? [
            `#${detailPt.idx} ${detailPt.v} tok/s`,
            detailPt.cacheHit != null ? `${t('缓存命中')} ${detailPt.cacheHit}%` : '',
            Number.isFinite(detailPt.outTok) && detailPt.outTok > 0 ? `${t('输出')} ${tokens(detailPt.outTok)}` : '',
            detailPt.thinkingTok > 0 ? `${t('思考 Token')} ${tokens(detailPt.thinkingTok)}` : '',
            detailPt.ttftMs != null ? `TTFT ${formatLatency(detailPt.ttftMs)}` : '',
            sparkDetailModeLabel,
            detailPt.retries > 0 ? `${uiText('重试', 'Retries')} ${detailPt.retries}` : ''
          ].filter(Boolean).join(' | ')
        : undefined;
      const cacheSavingsUsd = Number(liveData?.cacheSavingsUsd);
      const hasCacheSavings = Number.isFinite(cacheSavingsUsd) && cacheSavingsUsd > 0;
      const cacheSavingsFormatted = hasCacheSavings ? moneyText(cacheSavingsUsd) : '';
      const cacheSavingsTip = hasCacheSavings
        ? `${uiText('缓存预估节省', 'Est. cache savings')}: ${cacheSavingsFormatted}`
        : undefined;
      const reqSummary = liveData?.requestSummary && typeof liveData.requestSummary === 'object' ? liveData.requestSummary : null;
      let totalRetries = 0;
      let streamStallCount = 0;
      let latestRetrySamples = [];
      if (reqSummary) {
        totalRetries = Number.isInteger(reqSummary.retryTotal) && reqSummary.retryTotal > 0 ? reqSummary.retryTotal : 0;
        streamStallCount = Number.isInteger(reqSummary.streamStallCount) && reqSummary.streamStallCount > 0 ? reqSummary.streamStallCount : 0;
        latestRetrySamples = Array.isArray(reqSummary.latestRetrySamples) ? reqSummary.latestRetrySamples : [];
      } else {
        const isStreamStallText = msg => /stream\s+idle\s+timeout|stream\s+reading\s+error\b.*(?:unexpected\s+eof|context\s+deadline\s+exceeded|idle\s+timeout)/i.test(String(msg || ''));
        const retryErrorSamples = [];
        const seenRetryErrors = new Set();
        for (const r of rawReqs) {
          totalRetries += requestRetryCount(r);
          const finalErrNorm = String(r?.error || '').trim().replace(/\s+/g, ' ');
          let countedFinalErr = false;
          if (Array.isArray(r?.retryErrors)) {
            for (const rawErr of r.retryErrors) {
              const cleaned = String(rawErr || '').trim().replace(/\s+/g, ' ');
              if (!cleaned) continue;
              if (isStreamStallText(cleaned)) {
                streamStallCount += 1;
                if (cleaned === finalErrNorm) countedFinalErr = true;
              }
              if (seenRetryErrors.has(cleaned)) continue;
              seenRetryErrors.add(cleaned);
              retryErrorSamples.push(cleaned);
            }
          }
          if (!countedFinalErr && isStreamStallText(finalErrNorm)) streamStallCount += 1;
        }
        latestRetrySamples = retryErrorSamples
          .slice(-3)
          .reverse()
          .map(msg => msg.length > 140 ? `${msg.slice(0, 139)}…` : msg);
      }
      if (totalRetries === 0 && Number.isInteger(stats?.retryCount) && stats.retryCount > 0) {
        totalRetries = stats.retryCount;
      }
      const stallSummaryLine = streamStallCount > 0
        ? `${uiText('流式断流超时', 'Stream stall events')}: ${streamStallCount}`
        : '';
      const retryTip = totalRetries > 0
        ? (latestRetrySamples.length === 1
            ? [stallSummaryLine, `${uiText('最近重试错误', 'Latest retry error')}: ${latestRetrySamples[0]}`].filter(Boolean).join('\n')
            : latestRetrySamples.length > 1
              ? [stallSummaryLine, uiText('重试错误摘要', 'Retry error summary'), ...latestRetrySamples].filter(Boolean).join('\n')
              : [stallSummaryLine, uiText('模型请求在最终完成前触发的自动重试次数。', 'Automatic retries performed before requests completed.')].filter(Boolean).join('\n'))
        : undefined;
      const shortModelFallback = name => {
        const clean = String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
        if (!clean) return 'Unknown';
        const g4 = clean.match(/^gemini[\s-]+(?:4[\s-]+([a-z0-9]+)|(neon|carbon|argon|hydrogen|helium)\b)/i);
        if (g4) { const v = g4[1] || g4[2]; return v.charAt(0).toUpperCase() + v.slice(1).toLowerCase(); }
        const gVer = clean.match(/^gemini[\s-]+(\d+(?:\.\d+)?)[\s-]+(pro|flash)/i);
        if (gVer) return `${gVer[1]} ${gVer[2].charAt(0).toUpperCase()}${gVer[2].slice(1).toLowerCase()}`;
        return clean.replace(/-(?:high|xhigh|medium|low|trial|n)$/i, '');
      };
      const modelBreakdown = (() => {
        if (Array.isArray(liveData?.modelBreakdown)) {
          return liveData.modelBreakdown.length > 1 ? liveData.modelBreakdown : [];
        }
        const D = globalThis.__agyDashboard;
        const groups = new Map();
        for (const r of rawReqs) {
          if (!r || isAuxSparkReq(r)) continue;
          const rawModel = typeof r.model === 'string' ? r.model.trim() : '';
          if (!rawModel) continue;
          const id = D?.modelIdentity ? (D.modelIdentity(rawModel).id || rawModel.toLowerCase()) : rawModel.toLowerCase();
          let entry = groups.get(id);
          if (!entry) {
            entry = {
              id, modelName: rawModel, shortName: shortModelFallback(rawModel),
              requestCount: 0, totalTokens: 0,
              weightedOut: 0, weightedDur: 0, tpsSum: 0, tpsCount: 0,
              costSum: 0, pricedCount: 0
            };
            groups.set(id, entry);
          }
          entry.modelName = rawModel;
          entry.requestCount += 1;
          const inTok = Number.isFinite(Number(r.inputTokens)) && Number(r.inputTokens) > 0 ? Number(r.inputTokens) : 0;
          const cacheTok = Number.isFinite(Number(r.cacheReadTokens)) && Number(r.cacheReadTokens) > 0 ? Number(r.cacheReadTokens) : 0;
          const outTok = Number.isFinite(Number(r.outputTokens)) && Number(r.outputTokens) > 0 ? Number(r.outputTokens) : 0;
          entry.totalTokens += inTok + cacheTok + outTok;
          const durMs = Number(r.tpsDurationMs > 0 ? r.tpsDurationMs : r.durationMs);
          if (outTok > 0 && Number.isFinite(durMs) && durMs > 0) {
            entry.weightedOut += outTok;
            entry.weightedDur += durMs;
          }
          if (Number.isFinite(Number(r.tps)) && Number(r.tps) > 0) {
            entry.tpsSum += Number(r.tps);
            entry.tpsCount += 1;
          }
          if (r.costUsd != null && Number.isFinite(Number(r.costUsd))) {
            entry.costSum += Number(r.costUsd);
            entry.pricedCount += 1;
          }
        }
        if (groups.size <= 1) return [];
        const shortCounts = new Map();
        for (const entry of groups.values()) {
          shortCounts.set(entry.shortName, (shortCounts.get(entry.shortName) || 0) + 1);
        }
        return [...groups.values()].map(entry => ({
          id: entry.id,
          modelName: entry.modelName,
          shortName: shortCounts.get(entry.shortName) > 1
            ? entry.modelName.replace(/\s*\((?:low|medium|high|xhigh|extra\s+high|max|minimal|thinking)\)\s*/gi, ' ').trim()
            : entry.shortName,
          requestCount: entry.requestCount,
          totalTokens: entry.totalTokens,
          avgTps: entry.weightedDur > 0
            ? Number((entry.weightedOut * 1000 / entry.weightedDur).toFixed(1))
            : (entry.tpsCount > 0 ? Number((entry.tpsSum / entry.tpsCount).toFixed(1)) : null),
          costUsd: entry.pricedCount > 0 ? entry.costSum : null
        })).sort((a, b) => b.totalTokens - a.totalTokens || b.requestCount - a.requestCount || a.shortName.localeCompare(b.shortName));
      })();
      const ttftMeta = buildTtftMeta(stats);
      const subItems = options.subagentTelemetry && liveData?.conversationId === currentId()
        ? subagentList.map(meta => subagentStats.get(meta.id)).filter(Boolean)
        : [];
      let subTokens = 0, subIn = 0, subCache = 0, subReqs = 0, subTools = 0, subCost = 0, subPriced = 0;
      for (const s of subItems) {
        const st = s.telemetry || {};
        subTokens += st.totalTokens || 0;
        subIn += st.inputTokens || 0;
        subCache += st.cacheReadTokens || 0;
        subReqs += st.requestCount || 0;
        subTools += st.toolCount || 0;
        if (typeof s.costUsd === 'number' && Number.isFinite(s.costUsd)) { subCost += s.costUsd; subPriced++; }
      }
      const subCachePct = subIn + subCache > 0 ? Number((subCache / (subIn + subCache) * 100).toFixed(1)) : null;
      const latestRespModel = String(liveData.latestResponseModel || (Array.isArray(liveData.responseModels) ? liveData.responseModels.at(-1) : '') || '').trim();
      const sessionRouting = resolveRoutingInfo(liveData.modelName, latestRespModel, liveData.routingKind, liveData.routingBadge);
      const respCounts = Array.isArray(liveData.responseModelCounts) ? liveData.responseModelCounts : [];
      const actualModelTip = latestRespModel ? [
        `${uiText('实际返回', 'Actual response')}: ${latestRespModel}`,
        sessionRouting.kind === 'mismatch'
          ? uiText('异族返回', 'Cross-family model')
          : sessionRouting.kind === 'variant'
            ? uiText('同族路由变体（多为灰度或分档）', 'Same-family routing variant (often rollout or tiering)')
            : sessionRouting.kind === 'matched'
              ? uiText('一致', 'Matched')
              : '',
        liveData.variantSwitched ? uiText('会话内切换', 'Switched in session') : '',
        respCounts.length > 1 ? respCounts.map(item => `${item.responseModel}: ${item.count}`).join(' / ') : ''
      ].filter(Boolean).join('\n') : '';
      return h('div', { className: 'flex flex-col pb-0.5', 'data-testid': 'agy-session-stats' },
        h('div', { className: 'px-2 pt-1.5 pb-1 text-xs text-muted-foreground' }, t('会话统计')),
        liveData?.sqlite === false && h('p', { className: 'px-2 py-1 text-xs text-muted-foreground' },
          uiText('部分统计无法显示。请在远端服务器上安装 Node.js 22.13 或更高版本。',
            'Some statistics are unavailable. Install Node.js 22.13 or later on the remote server.')),
        row('轮次 / 步数', `${stats.turnCount} / ${stats.stepCount}`, 'turns'),
        latestRespModel && h('div', {
          key: 'actual-model',
          className: 'flex items-center justify-between gap-2 px-2 py-1 text-compact',
          'data-testid': 'agy-stats-actual-model-row',
          'data-routing': sessionRouting.kind,
          'data-pt-tip': actualModelTip || undefined
        },
          h('span', { className: 'text-muted-foreground whitespace-nowrap shrink-0' }, uiText('实际模型', 'Actual model')),
          h('span', { className: 'inline-flex items-center gap-1 min-w-0 justify-end' },
            h('span', {
              className: 'truncate tabular-nums',
              style: { maxWidth: 168, color: sessionRouting.kind === 'mismatch' ? 'var(--warning)' : 'var(--foreground)' }
            }, latestRespModel),
            liveData.variantSwitched && h('span', {
              style: { fontSize: 'var(--text-xs)', padding: '0 3px', borderRadius: 4, border: '1px solid var(--border)', color: 'var(--muted-foreground)', flexShrink: 0 }
            }, '⇄'))),
        row('累计 Token', tokens(stats.totalTokens), 'tokens'),
        liveData.costUsd != null && h('div', {
          key: 'cost',
          className: 'flex items-center justify-between gap-3 px-2 py-1 text-compact tabular-nums',
          'data-testid': 'agy-stats-cost-row',
          'data-pt-tip': cacheSavingsTip
        },
          h('span', { className: 'text-muted-foreground' }, t('API 参考费用')),
          h('span', { className: 'text-foreground whitespace-nowrap' }, moneyText(liveData.costUsd))),
        row('平均速度', stats.tps == null ? tokens(null) : `${stats.tps} tok/s`, 'speed'),
        h('div',{'data-pt-tip':t('峰值为单次请求的最高平均速度。')},row('峰值速度', stats.peakTps == null ? tokens(null) : `${stats.peakTps} tok/s`, 'peak')),
        row('最近速度', stats.latestTps == null ? tokens(null) : `${stats.latestTps} tok/s`, 'latest'),
        speedSeries.length >= 2 && h('div', { className: 'agy-spark-card', 'data-testid': 'agy-throughput-sparkline' },
          h('div', { className: 'agy-spark-head' },
            hoveredPt
              ? (hasCacheSeries
                  ? h('span', { className: 'agy-spark-val', 'data-testid': 'agy-spark-req' }, `#${hoveredPt.idx}`)
                  : h('span', { className: 'agy-spark-val', 'data-testid': 'agy-spark-readout' }, `#${hoveredPt.idx} ${hoveredPt.v} tok/s`))
              : h('span', { className: 'agy-spark-title' },
                  hasCacheSeries ? uiText('近期吞吐与缓存', 'Throughput & cache') : uiText('近期吞吐趋势', 'Recent throughput')),
            h('span', { className: 'agy-spark-meta', 'data-testid': 'agy-spark-meta' },
              hoveredPt
                ? (hoverMeta || uiText('单次请求', 'Single request'))
                : (speedAvg != null
                    ? uiText(`近 ${speedSeries.length} 次 均值 ${speedAvg} tok/s`, `Last ${speedSeries.length} avg ${speedAvg} tok/s`)
                    : uiText(`近 ${speedSeries.length} 次`, `Last ${speedSeries.length}`)))),
          h('svg', {
            viewBox: `0 0 ${cwW} ${cwH}`,
            'data-testid': 'agy-spark-svg',
            role: 'img',
            'aria-label': hasCacheSeries
              ? uiText('近期请求吞吐与缓存命中率曲线', 'Recent request throughput and cache hit rate chart')
              : uiText('近期请求吞吐曲线', 'Recent request throughput sparkline'),
            style: { width: '100%', height: cwH, display: 'block', overflow: 'visible', cursor: 'crosshair' },
            onMouseMove: ev => {
              if (!chartCoords.length) return;
              const rect = ev.currentTarget?.getBoundingClientRect?.();
              const width = rect && rect.width > 0 ? rect.width : cwW;
              const height = rect && rect.height > 0 ? rect.height : null;
              const left = rect ? rect.left : 0;
              // Account for SVG xMidYMid meet letterboxing when rendered aspect ratio differs from viewBox.
              const scale = height ? Math.min(width / cwW, height / cwH) : (width / cwW);
              const renderedW = cwW * scale;
              const offsetX = (width - renderedW) / 2;
              const relX = renderedW > 0 ? ((ev.clientX - left - offsetX) / renderedW) * cwW : 0;
              let best = chartCoords[0], bestDist = Infinity;
              for (const c of chartCoords) {
                const d = Math.abs(c.x - relX);
                if (d < bestDist) { bestDist = d; best = c; }
              }
              setHoveredReqIdx(best.idx);
            },
            onMouseLeave: () => setHoveredReqIdx(null)
          },
            h('defs', null,
              h('linearGradient', { id: sparkGradId, x1: '0', y1: '0', x2: '0', y2: '1' },
                h('stop', { offset: '0%', stopColor: 'var(--primary)', stopOpacity: '0.24' }),
                h('stop', { offset: '100%', stopColor: 'var(--primary)', stopOpacity: '0' }))),
            chartAvgY != null && h('line', {
              'data-testid': 'agy-spark-avg-line',
              x1: padX, y1: chartAvgY.toFixed(1), x2: cwW - padX, y2: chartAvgY.toFixed(1),
              stroke: 'var(--muted-foreground)', strokeWidth: 1, strokeDasharray: '3 3', opacity: 0.55
            }),
            h('path', { d: chartAreaPath, fill: `url(#${sparkGradId})` }),
            h('path', { d: chartLinePath, fill: 'none', stroke: 'var(--primary)', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
            hasCacheSeries && cacheLinePath && h('path', {
              'data-testid': 'agy-spark-cache-line',
              d: cacheLinePath, fill: 'none', stroke: 'var(--success)', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.92
            }),
            hasCacheSeries && cacheIsolatedPts.map((pt, i) => h('circle', {
              key: `iso-${i}`, cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), r: 1.8, fill: 'var(--success)', opacity: 0.9
            })),
            chartLastCoord && !hoveredPt && h(R.Fragment, null,
              h('circle', { cx: chartLastCoord.x.toFixed(1), cy: chartLastCoord.y.toFixed(1), r: 4.5, fill: 'var(--primary)', opacity: 0.22 }),
              h('circle', { cx: chartLastCoord.x.toFixed(1), cy: chartLastCoord.y.toFixed(1), r: 2.5, fill: 'var(--primary)' }),
              cacheLastCoord && h(R.Fragment, null,
                h('circle', { cx: cacheLastCoord.x.toFixed(1), cy: cacheLastCoord.cacheY.toFixed(1), r: 3.5, fill: 'var(--success)', opacity: 0.2 }),
                h('circle', { cx: cacheLastCoord.x.toFixed(1), cy: cacheLastCoord.cacheY.toFixed(1), r: 2, fill: 'var(--success)' }))),
            hoveredPt && h(R.Fragment, null,
              h('line', {
                'data-testid': 'agy-spark-crosshair',
                x1: hoveredPt.x.toFixed(1), y1: 2, x2: hoveredPt.x.toFixed(1), y2: cwH - 2,
                stroke: 'var(--foreground)', strokeWidth: 1, strokeDasharray: '2 2', opacity: 0.35
              }),
              h('circle', {
                'data-testid': 'agy-spark-dot',
                cx: hoveredPt.x.toFixed(1), cy: hoveredPt.y.toFixed(1), r: 3.5,
                fill: 'var(--card, var(--background))', stroke: 'var(--primary)', strokeWidth: 2
              }),
              hoveredPt.cacheY != null && h('circle', {
                'data-testid': 'agy-spark-cache-dot',
                cx: hoveredPt.x.toFixed(1), cy: hoveredPt.cacheY.toFixed(1), r: 3,
                fill: 'var(--card, var(--background))', stroke: 'var(--success)', strokeWidth: 1.8
              }))),
          hasCacheSeries && h('div', { className: 'agy-spark-legend', 'data-testid': 'agy-spark-legend' },
            h('span', { className: 'agy-spark-legend-item' },
              h('span', { className: 'agy-spark-legend-swatch', style: { background: 'var(--primary)' } }),
              hoveredPt
                ? h(R.Fragment, null,
                    h('span', null, uiText('速度', 'Speed')),
                    h('span', { className: 'agy-spark-speed-val', 'data-testid': 'agy-spark-readout' }, `${hoveredPt.v} tok/s`))
                : h('span', null, uiText('速度 (tok/s)', 'Speed (tok/s)'))),
            h('span', { className: 'agy-spark-legend-item' },
              h('span', { className: 'agy-spark-legend-swatch', style: { background: 'var(--success)' } }),
              hoveredPt && hoveredPt.cacheHit != null
                ? h(R.Fragment, null,
                    h('span', null, uiText('缓存命中', 'Cache hit')),
                    h('span', { className: 'agy-spark-cache-val', 'data-testid': 'agy-spark-cache-readout' }, `${hoveredPt.cacheHit}%`))
                : h('span', null, uiText('缓存命中率 (%)', 'Cache hit rate (%)')))),
          anySparkDetails && h('div', {
            className: 'agy-spark-detail',
            'data-testid': 'agy-spark-detail',
            'data-active': hoveredPt ? 'true' : undefined,
            'data-pt-tip': sparkDetailTip
          },
            h('span', { className: 'agy-spark-detail-left', 'data-testid': 'agy-spark-detail-left' },
              detailPt && Number.isFinite(detailPt.outTok) && detailPt.outTok > 0 && h('span', {
                className: 'agy-spark-detail-item',
                'data-testid': 'agy-spark-detail-output'
              }, `${t('输出')} ${tokens(detailPt.outTok)}`),
              detailPt && detailPt.ttftMs != null && h('span', {
                className: 'agy-spark-detail-item',
                'data-testid': 'agy-spark-detail-ttft'
              }, `TTFT ${formatLatency(detailPt.ttftMs)}`)),
            h('span', { className: 'agy-spark-detail-right', 'data-testid': 'agy-spark-detail-right' },
              detailPt && detailPt.retries > 0 && h('span', {
                className: 'agy-spark-tag',
                'data-tone': 'warn',
                'data-testid': 'agy-spark-detail-retries'
              }, `${uiText('重试', 'Retries')} ${detailPt.retries}`),
              sparkDetailModeLabel && h('span', {
                className: 'agy-spark-tag',
                'data-testid': 'agy-spark-detail-mode'
              }, sparkDetailModeLabel)))),
        h('div', {
          key: 'cache',
          className: 'flex items-center justify-between gap-3 px-2 py-1 text-compact tabular-nums',
          'data-testid': 'agy-stats-cache-row',
          'data-pt-tip': cacheSavingsTip
        },
          h('span', { className: 'text-muted-foreground' }, t('缓存命中')),
          h('span', { className: 'text-foreground whitespace-nowrap' }, stats.cacheHitPercent == null ? tokens(null) : `${stats.cacheHitPercent}%`)),
        h(k0,{trigger:uiText('更多统计','More statistics'),defaultExpanded:false},
          row('输入',tokens(stats.inputTokens),'input'),row('缓存读取',tokens(stats.cacheReadTokens),'cache-tokens'),row('输出',tokens(stats.outputTokens),'output'),
          h('div', {
            key: 'thinking',
            className: 'flex items-center justify-between gap-3 pl-4 pr-2 py-1 text-compact tabular-nums',
            'data-testid': 'agy-stats-thinking-row',
            'data-pt-tip': uiText('思考 Token 已计入上方「输出」总量中，不会重复累加到累计 Token。', 'Thinking tokens are already included in Output above and are not double-counted in Total tokens.')
          },
            h('span', { className: 'text-muted-foreground' }, t('思考 Token')),
            h('span', { className: 'text-foreground whitespace-nowrap' },
              stats.outputTokens > 0 && stats.thinkingTokens > 0
                ? `${tokens(stats.thinkingTokens)} (${Math.min(100, Math.round(stats.thinkingTokens / stats.outputTokens * 100))}%)`
                : tokens(stats.thinkingTokens))),
          row('请求次数',String(stats.requestCount),'requests'),row('错误次数',String(stats.errorCount),'errors'),
          totalRetries > 0 && h('div', {
            key: 'retries',
            className: 'flex items-center justify-between gap-3 px-2 py-1 text-compact tabular-nums',
            'data-testid': 'agy-stats-retries-row',
            'data-pt-tip': retryTip
          },
            h('span', { className: 'text-muted-foreground' }, uiText('自动重试', 'Auto retries')),
            h('span', { className: 'text-foreground whitespace-nowrap' }, String(totalRetries))),
          row('工具调用',String(stats.toolCount),'tool-count'),
          modelBreakdown.length > 1 && h('div', { key: 'by-model', className: 'flex flex-col', 'data-testid': 'agy-stats-models-section' },
            h('button', {
              type: 'button',
              className: 'agy-stats-models-toggle',
              'data-testid': 'agy-stats-models-toggle',
              'aria-expanded': modelsExpanded,
              onClick: () => setModelsExpanded(prev => !prev)
            },
              h('span', { className: 'inline-flex items-center gap-1 min-w-0' },
                h('span', { className: 'agy-ctx-chevron', 'aria-hidden': true }, ChevronIcon()),
                h('span', { className: 'truncate' }, uiText('按模型分布', 'By model'))),
              h('span', { className: 'text-muted-foreground tabular-nums whitespace-nowrap', style: { fontSize: 'var(--text-xs)' } }, String(modelBreakdown.length))),
            modelsExpanded && h('div', { className: 'agy-stats-models-list', 'data-testid': 'agy-stats-models-list' },
              ...modelBreakdown.map(m => {
                const modelTip = [
                  m.modelName || m.shortName,
                  m.responseModels?.length ? `${uiText('实际返回', 'Actual response')}: ${m.responseModels.join(', ')}` : '',
                  `${m.requestCount} ${uiText('次请求', m.requestCount === 1 ? 'req' : 'reqs')}`,
                  `${tokens(m.totalTokens)} Token`,
                  m.avgTps != null ? `${m.avgTps} tok/s` : '',
                  m.costUsd != null ? moneyText(m.costUsd) : ''
                ].filter(Boolean).join(' | ');
                return h('div', {
                  key: m.id,
                  className: 'agy-stats-model-row text-compact',
                  'data-testid': `agy-stats-model-row-${m.id}`,
                  'data-pt-tip': modelTip
                },
                  h('span', { className: 'text-muted-foreground truncate min-w-0' }, m.shortName),
                  h('span', { className: 'text-foreground whitespace-nowrap shrink-0' }, m.costUsd != null ? moneyText(m.costUsd) : tokens(m.totalTokens)));
              })))),
        separator('time-separator'),
        row('模型用时', duration(stats.modelTimeMs), 'model'), row('工具用时', duration(stats.toolTimeMs), 'tools'),
        h('div', {
          key: 'ttft',
          className: 'flex items-center justify-between gap-3 px-2 py-1 text-compact tabular-nums',
          'data-testid': 'agy-stats-ttft-row',
          'data-pt-tip': ttftMeta.tooltip
        },
          h('span', { className: 'text-muted-foreground' }, t('首 Token 延迟')),
          h('span', { className: 'text-foreground whitespace-nowrap' }, formatLatency(stats.avgTtftMs))),
        subItems.length > 0 && h(R.Fragment, null,
          separator('subagent-stats-separator'),
          h('div', { className: 'px-2 pt-1 pb-0.5' }, h(SubagentSectionHeader, { label: uiText('子智能体汇总', 'Subagents'), count: subItems.length, testId: 'agy-subagent-stats-summary' })),
          row(uiText('子智能体 Token', 'Subagent tokens'), tokens(subTokens), 'sub-total-tokens'),
          row(uiText('含子智能体总计', 'Combined total'), tokens((stats.totalTokens || 0) + subTokens), 'combined-tokens'),
          row(uiText('请求 / 工具调用', 'Requests / tools'), `${subReqs} / ${subTools}`, 'sub-reqs-tools'),
          subCachePct != null && row(uiText('子智能体缓存命中', 'Subagent cache'), `${subCachePct}%`, 'sub-cache-pct'),
          subPriced > 0 && row(uiText('子智能体参考费用', 'Subagent est. cost'), moneyText(subCost), 'sub-cost-total'),
          subPriced > 0 && liveData.costUsd != null && row(uiText('含子智能体总费用', 'Combined est. cost'), moneyText(liveData.costUsd + subCost), 'combined-cost')));
    }

    function SpeedIcon({ tps }) {
      // Circular dashboard dial inspired by Remix Icon dashboard-2-line, matched 1:1 to Ring (16x16 circle).
      // Logarithmic scale keeps ~47 tok/s near center (0 deg) while still differentiating 100-240+ tok/s models.
      const deg = tps == null
        ? -80
        : Math.round(Math.max(-105, Math.min(105, -105 + (Math.log1p(Math.max(0, Number(tps)) / 15) / Math.log1p(240 / 15)) * 210)));
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', className: 'shrink-0', 'aria-hidden': true },
        h('circle', { cx: 12, cy: 12, r: 9.1, strokeWidth: 2.15 }),
        h('path', { d: 'M7.7 16.3a6.1 6.1 0 1 1 8.6 0', strokeWidth: 1.55, strokeOpacity: 0.35 }),
        h('line', { x1: 12, y1: 12.2, x2: 12, y2: 6.4, strokeWidth: 2, style: { transformOrigin: '12px 12.2px', transform: `rotate(${deg}deg)`, transition: 'transform 220ms ease-out' } }),
        h('circle', { cx: 12, cy: 12.2, r: 1.5, fill: 'currentColor', stroke: 'none' }));
    }

    function QuotaRing({ percent, size = 16 }) {
      const clamped = Math.min(100, Math.max(0, percent ?? 0));
      return h('svg', { width: size, height: size, viewBox: '0 0 18 18', className: 'shrink-0', 'aria-hidden': true },
        h('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.2, strokeWidth: 1.9 }),
        h('circle', {
          cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.9,
          strokeLinecap: 'round',
          strokeDasharray: 40.84,
          strokeDashoffset: 40.84 * (1 - clamped / 100),
          transform: 'rotate(-90 9 9)'
        }),
        h('path', { d: 'M9.6 5.5L7.1 9.4H9.1L8.4 12.5L10.9 8.6H8.9Z', fill: 'currentColor' }));
    }

    function DualQuotaRing({ outerPercent, innerPercent, outerColor, innerColor, muted = false, size = 17 }) {
      const outerClamped = Math.min(100, Math.max(0, outerPercent ?? 0));
      const innerClamped = Math.min(100, Math.max(0, innerPercent ?? 0));
      const outerStroke = outerColor || 'currentColor';
      const innerStroke = innerColor || 'currentColor';
      const outerCirc = 46.5; // 2 * pi * 7.4
      const innerCirc = 25.76; // 2 * pi * 4.1
      return h('svg', { width: size, height: size, viewBox: '0 0 18 18', className: 'shrink-0', 'data-testid': 'agy-dual-quota-ring', 'aria-hidden': true },
        h('circle', { cx: 9, cy: 9, r: 7.4, fill: 'none', stroke: outerStroke, strokeOpacity: 0.2, strokeWidth: 2 }),
        outerClamped > 0 && h('circle', {
          cx: 9, cy: 9, r: 7.4, fill: 'none', stroke: outerStroke, strokeWidth: 2,
          strokeLinecap: 'round',
          strokeDasharray: outerCirc,
          strokeDashoffset: outerCirc * (1 - outerClamped / 100),
          transform: 'rotate(-90 9 9)',
          'data-ring': '5h'
        }),
        h('circle', { cx: 9, cy: 9, r: 4.1, fill: 'none', stroke: innerStroke, strokeOpacity: muted ? 0.16 : 0.22, strokeWidth: 2 }),
        innerClamped > 0 && h('circle', {
          cx: 9, cy: 9, r: 4.1, fill: 'none', stroke: innerStroke, strokeOpacity: muted ? 0.72 : 1, strokeWidth: 2,
          strokeLinecap: 'round',
          strokeDasharray: innerCirc,
          strokeDashoffset: innerCirc * (1 - innerClamped / 100),
          transform: 'rotate(-90 9 9)',
          'data-ring': 'weekly'
        }));
    }

    function readQuotaResetMs(b, frac) {
      if (frac != null && frac >= 1 && b?.description === '') return null;
      const D = globalThis.__agyDashboard;
      if (D?.timestampToMs) return D.timestampToMs(b?.resetTime ?? b?.resetTimeMs);
      if (Number.isFinite(b?.resetTimeMs)) return b.resetTimeMs;
      if (b?.resetTime?.seconds != null) return Number(b.resetTime.seconds) * 1000 + Math.floor((Number(b.resetTime.nanos) || 0) / 1e6);
      return null;
    }

    function readWeeklyPace(bucket, now = Date.now()) {
      const fn = globalThis.__agyQuota?.weeklyPaceSummary || globalThis.__agyAccounts?.weeklyPaceSummary;
      if (typeof fn === 'function') return fn(bucket, now);
      if (!bucket || typeof bucket !== 'object' || !Number.isFinite(now)) return null;
      const isWeekly = bucket.isWeekly === true
        || (bucket.isWeekly !== false && (bucket.window === 'weekly' || bucket.win === 'weekly' || /weekly/i.test(String(bucket.bucketId || bucket.id || ''))));
      if (!isWeekly) return null;
      const rawFrac = bucket.remaining?.case === 'remainingFraction'
        ? bucket.remaining.value
        : (typeof bucket.remainingFraction === 'number' ? bucket.remainingFraction : bucket.fraction);
      if (typeof rawFrac !== 'number' || !Number.isFinite(rawFrac) || rawFrac < 0 || rawFrac > 1) return null;
      const rawResetMs = Number.isFinite(bucket.resetTimeMs) ? bucket.resetTimeMs : (Number.isFinite(bucket.resetMs) ? bucket.resetMs : null);
      const resetTimeMs = (rawFrac >= 1 && bucket.description === '') ? null : rawResetMs;
      if (resetTimeMs == null || resetTimeMs <= now) return null;
      const DAY_MS = 86_400_000, SEVEN_DAYS_MS = 7 * DAY_MS, EARLY_MS = 6 * 3_600_000, EPS = 1e-9;
      const cycleStartMs = Number.isFinite(bucket.cycleStartMs) && bucket.cycleStartMs > 0 && bucket.cycleStartMs < resetTimeMs
        ? bucket.cycleStartMs
        : (resetTimeMs - SEVEN_DAYS_MS);
      const cycleDurationMs = Math.max(DAY_MS, resetTimeMs - cycleStartMs);
      const elapsedMs = Math.max(0, Math.min(cycleDurationMs, now - cycleStartMs));
      const remainingMs = Math.max(0, resetTimeMs - now);
      const elapsedDays = elapsedMs / DAY_MS, totalDays = cycleDurationMs / DAY_MS, remainingDays = remainingMs / DAY_MS;
      const totalCycleDays = Math.max(1, Math.round(totalDays));
      const dayIndex = Math.min(totalCycleDays, Math.max(1, Math.floor(elapsedDays) + 1));
      const expectedRemainingFraction = Math.max(0, Math.min(1, remainingMs / cycleDurationMs));
      const usedFraction = Math.max(0, Math.min(1, 1 - rawFrac));
      const deltaFraction = rawFrac - expectedRemainingFraction;
      let status = 'steady';
      if (rawFrac >= 0.999) status = 'untouched';
      else if (elapsedMs < EARLY_MS) status = 'early';
      else if (deltaFraction <= -0.10 + EPS) status = 'fast';
      else if (deltaFraction >= 0.05 - EPS) status = 'surplus';
      const isFinalDay = remainingDays > 0 && remainingDays < 1;
      const dailyBudgetFraction = remainingDays >= 1 ? rawFrac / remainingDays : (remainingDays > 0 ? rawFrac : 0);
      let projectedDaysLeft = null;
      if (elapsedMs >= EARLY_MS && usedFraction >= 0.02 - EPS && elapsedDays > 0) {
        const usedRatePerDay = usedFraction / elapsedDays;
        if (usedRatePerDay > 0) projectedDaysLeft = Math.min(99, rawFrac / usedRatePerDay);
      }
      return {
        cycleStartMs, resetTimeMs, cycleDurationMs, elapsedMs, remainingMs,
        elapsedDays, totalDays, remainingDays, dayIndex, totalCycleDays,
        remainingFraction: rawFrac, usedFraction, expectedRemainingFraction, deltaFraction,
        status, dailyBudgetFraction, isFinalDay, projectedDaysLeft,
        willLastUntilReset: projectedDaysLeft != null && projectedDaysLeft >= remainingDays - EPS
      };
    }

    function QuotaProgressBar({ pct, color, expectedPct = null, paceTip = '' }) {
      const clamped = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
      const hasTick = typeof expectedPct === 'number' && Number.isFinite(expectedPct);
      const tickPos = hasTick ? Number(Math.min(98, Math.max(2, expectedPct)).toFixed(2)) : null;
      return h('div', {
        style: {
          position: 'relative',
          width: '100%',
          height: 6,
          borderRadius: 9999,
          background: 'color-mix(in srgb, var(--foreground) 11%, transparent)',
          overflow: hasTick ? 'visible' : 'hidden'
        },
        'aria-hidden': hasTick ? undefined : true,
        'aria-label': hasTick && paceTip ? paceTip : undefined,
        'data-pt-tip': hasTick && paceTip ? paceTip : undefined,
        'data-testid': 'agy-quota-progress-bar',
        'data-percent': String(Math.round(clamped))
      },
        clamped > 0 && h('div', {
          'data-testid': 'agy-quota-progress-fill',
          style: {
            width: `${clamped}%`,
            minWidth: 4,
            height: '100%',
            borderRadius: 9999,
            background: color,
            transition: 'width 200ms ease'
          }
        }),
        hasTick && h('span', {
          'data-testid': 'agy-quota-pace-tick',
          'data-expected-percent': String(Math.round(expectedPct)),
          'data-pt-tip': paceTip || undefined,
          'aria-hidden': true,
          style: {
            position: 'absolute',
            left: `${tickPos}%`,
            top: -1.5,
            bottom: -1.5,
            width: 1.5,
            borderRadius: 1,
            transform: 'translateX(-50%)',
            background: 'color-mix(in srgb, var(--foreground) 55%, transparent)',
            zIndex: 2
          }
        }));
    }

    function ComposerQuotaDetails({ modelLabel }) {
      useRevision();
      const [refreshing, setRefreshing] = R.useState ? R.useState(false) : [false, () => {}];
      const activeSnapshot = currentQuota();
      const rawGroups = activeSnapshot?.response?.groups;
      const groups = Array.isArray(rawGroups) ? rawGroups : [];
      const currentEstimates = Array.isArray(activeSnapshot?.estimates) ? activeSnapshot.estimates : [];
      const activeQuota = resolveComposerQuota(modelLabel, options.composerQuotaWindow);
      const H = globalThis.__agyAccounts || null;
      const lang = options.language || 'zh-CN';
      const now = Date.now();
      const shortLabel = g => {
        const m = H?.quotaGroupMeta?.(g);
        if (m?.compactName) return m.compactName;
        const name = g?.displayName || '';
        return /argon/i.test(name) ? 'Argon' : /claude|gpt/i.test(name) ? 'Claude/GPT' : /gemini/i.test(name) ? 'Gemini' : name || '-';
      };
      const fmtCompactReset = ms => {
        if (!Number.isFinite(ms)) return '';
        const diffMs = ms - now;
        if (diffMs <= 0) return '';
        const totalMin = Math.max(1, Math.ceil(diffMs / 60000));
        const days = Math.floor(totalMin / 1440);
        const hours = Math.floor((totalMin % 1440) / 60);
        const mins = totalMin % 60;
        if (lang.startsWith('zh-')) {
          const text = days > 0
            ? (hours > 0 ? `${days}天${hours}小时后` : `${days}天后`)
            : hours > 0
              ? (mins > 0 ? `${hours}小时${mins}分后` : `${hours}小时后`)
              : `${mins}分后`;
          return toTw(text);
        }
        if (lang === 'tr') {
          if (days > 0) return hours > 0 ? `${days}g ${hours}sa` : `${days}g`;
          if (hours > 0) return mins > 0 ? `${hours}sa ${mins}dk` : `${hours}sa`;
          return `${mins}dk`;
        }
        if (lang === 'th') {
          if (days > 0) return hours > 0 ? `${days} วัน ${hours} ชม.` : `${days} วัน`;
          if (hours > 0) return mins > 0 ? `${hours} ชม. ${mins} น.` : `${hours} ชม.`;
          return `${mins} น.`;
        }
        if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
        if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
        return `${mins}m`;
      };
      const fmtResetTip = ms => {
        if (!Number.isFinite(ms) || ms <= now) return '';
        if (H?.formatResetCountdown) return H.formatResetCountdown(ms, now, lang);
        return '';
      };
      const rows = groups.map((group, idx) => {
        const buckets = (Array.isArray(group?.buckets) ? group.buckets : [])
          .filter(b => b && b.disabled !== true)
          .map(b => {
            const raw = b?.remaining?.case === 'remainingFraction' ? b.remaining.value : b?.remainingFraction;
            const frac = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : null;
            if (frac == null) return null;
            const win = b?.window === 'weekly' || /weekly/i.test(b?.bucketId || '') ? 'weekly' : '5h';
            const pct = Math.round(frac * 100);
            const resetMs = readQuotaResetMs(b, frac);
            const est = currentEstimates.find(e => e && e.bucketId === b?.bucketId) || null;
            const cycleStartMs = est && Number.isFinite(est.cycleStartMs) && est.resetTimeMs === resetMs ? est.cycleStartMs : undefined;
            const pace = win === 'weekly'
              ? readWeeklyPace({ bucketId: b?.bucketId || `${idx}-${win}`, window: 'weekly', remainingFraction: frac, resetTimeMs: resetMs, cycleStartMs, description: b?.description }, now)
              : null;
            return { id: b?.bucketId || `${idx}-${win}`, win, pct, frac, resetMs, pace };
          })
          .filter(Boolean);
        const ordered = [...buckets.filter(b => b.win === '5h'), ...buckets.filter(b => b.win === 'weekly')];
        if (!ordered.length) return null;
        const isCurrent = Boolean(activeQuota?.groupName && group?.displayName === activeQuota.groupName);
        return { group, idx, ordered, isCurrent };
      }).filter(Boolean);
      const isClaudeQuotaGroup = g => (H?.quotaGroupMeta?.(g)?.key === 'claude') || /claude|gpt|openai|\b3p\b/i.test(String(g?.displayName || ''));
      const displayRows = options.hideClaudeQuota
        ? (() => { const kept = rows.filter(r => r.isCurrent || !isClaudeQuotaGroup(r.group)); return kept.length ? kept : rows; })()
        : rows;
      const fmtDailyPct = frac => {
        const p = frac * 100;
        if (p > 0 && p < 1) return '<1';
        return String(Math.round(p));
      };
      const hairlineStyle = { borderTop: '1px solid color-mix(in srgb, var(--border) 60%, transparent)' };
      const openBtn = h('button', {
        type: 'button',
        className: 'flex items-center justify-between w-full text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-0 p-0',
        style: { fontSize: 12, fontWeight: 'var(--agy-fw-medium, 500)', lineHeight: 1.3 },
        'data-testid': 'agy-composer-quota-open-tab',
        onClick: () => { openManagementTab('quota'); }
      },
        h('span', null, uiText('查看账号与额度', 'View accounts & quota')),
        h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'shrink-0 opacity-70', 'aria-hidden': true },
          h('path', { d: 'M9 6l6 6-6 6' })));
      return h('div', { className: 'flex flex-col', 'data-testid': 'agy-composer-quota-details' },
        h('div', {
          className: 'px-3 pt-2.5 pb-2 flex items-center justify-between text-xs font-medium text-muted-foreground',
          style: { fontSize: 12, lineHeight: 1.3 }
        },
          h('span', null, uiText('账号额度', 'Account quota')),
          typeof dq === 'function' && h(Uy, {
            variant: 'ghost', size: 'icon', type: 'button',
            className: 'h-5 w-5 rounded text-muted-foreground hover:text-foreground',
            style: { width: 20, height: 20, padding: 0, border: 0 },
            disabled: refreshing,
            'aria-label': uiText('刷新当前账号额度', 'Refresh current account quota'),
            'data-testid': 'agy-composer-quota-refresh',
            onClick: () => {
              if (refreshing) return;
              setRefreshing(true);
              void Promise.resolve(refreshAccount(true)).catch(() => {}).finally(() => { if (!disposed) setRefreshing(false); });
            }
          }, h(dq, { name: 'refresh', size: 13, className: refreshing ? 'animate-spin' : '' }))),
        displayRows.length > 0
          ? displayRows.map(({ group, idx, ordered, isCurrent }) => h('div', {
              key: group.displayName || idx,
              className: 'border-t border-border/60 px-3 py-2.5 flex flex-col gap-2',
              style: hairlineStyle,
              'data-testid': `agy-composer-quota-group-${idx}`,
              'data-active': isCurrent ? 'true' : undefined
            },
              h('div', { className: 'flex items-center gap-1.5 min-w-0' },
                h('span', {
                  className: 'w-1.5 h-1.5 rounded-full shrink-0',
                  style: {
                    width: 6,
                    height: 6,
                    borderRadius: 9999,
                    flexShrink: 0,
                    background: isCurrent ? 'var(--primary)' : 'color-mix(in srgb, var(--muted-foreground) 45%, transparent)'
                  },
                  'aria-hidden': true
                }),
                h('span', {
                  className: 'truncate',
                  'data-testid': `agy-composer-quota-group-title-${idx}`,
                  style: {
                    fontSize: 13,
                    fontWeight: 'var(--agy-fw-semibold, 600)',
                    lineHeight: 1.3,
                    color: isCurrent ? 'var(--foreground)' : 'color-mix(in srgb, var(--foreground) 84%, transparent)'
                  }
                }, shortLabel(group))),
              ...ordered.map(b => {
                const winLabel = b.win === 'weekly' ? uiText('周', 'Weekly') : '5h';
                const resetText = fmtCompactReset(b.resetMs);
                const resetTip = fmtResetTip(b.resetMs);
                const pctColor = b.pct < 10
                  ? 'var(--error)'
                  : b.pct < 25
                    ? 'var(--warning)'
                    : isCurrent
                      ? 'var(--foreground)'
                      : 'color-mix(in srgb, var(--foreground) 84%, transparent)';
                const barColor = b.pct < 10
                  ? 'var(--error)'
                  : b.pct < 25
                    ? 'var(--warning)'
                    : isCurrent
                      ? 'var(--primary)'
                      : 'color-mix(in srgb, var(--primary) 52%, var(--muted-foreground))';
                const activePace = b.win === 'weekly' && b.pace && b.pace.status !== 'untouched' ? b.pace : null;
                const expectedPctRaw = activePace ? activePace.expectedRemainingFraction * 100 : null;
                const expectedPct = activePace ? Math.round(expectedPctRaw) : null;
                const paceTip = activePace
                  ? uiText(`${activePace.totalCycleDays} 天匀速参考剩余 ${expectedPct}%`, `${activePace.totalCycleDays}-day linear pace target: ${expectedPct}% remaining`)
                  : '';
                const dayLabel = activePace
                  ? uiText(`第 ${activePace.dayIndex} / ${activePace.totalCycleDays} 天`, `Day ${activePace.dayIndex} / ${activePace.totalCycleDays}`)
                  : '';
                const deltaPct = activePace ? Math.round(Math.abs(activePace.deltaFraction) * 100) : 0;
                const paceStatusText = !activePace
                  ? ''
                  : activePace.status === 'early'
                    ? uiText('周期刚开始', 'Cycle started')
                    : activePace.status === 'surplus'
                      ? uiText(`结余 +${deltaPct}%`, `+${deltaPct}% surplus`)
                      : activePace.status === 'fast'
                        ? uiText(`超前 ${deltaPct}%`, `${deltaPct}% over pace`)
                        : uiText('节奏平稳', 'Steady pace');
                const paceStatusColor = !activePace
                  ? 'var(--muted-foreground)'
                  : activePace.status === 'surplus'
                    ? 'var(--success)'
                    : activePace.status === 'fast'
                      ? 'var(--warning)'
                      : 'var(--muted-foreground)';
                const showPaceRow2 = Boolean(activePace && activePace.status !== 'early');
                const budgetText = showPaceRow2
                  ? (activePace.isFinalDay
                    ? uiText(`最后一天剩余 ${b.pct}%`, `Final day: ${b.pct}% left`)
                    : uiText(`后续日均 ${fmtDailyPct(activePace.dailyBudgetFraction)}%/天`, `Avg ${fmtDailyPct(activePace.dailyBudgetFraction)}%/day left`))
                  : '';
                const projectionText = showPaceRow2 && activePace.projectedDaysLeft != null
                  ? (activePace.willLastUntilReset
                    ? uiText('预计可撑至重置', 'Lasts until reset')
                    : uiText(`预计可撑 ${activePace.projectedDaysLeft.toFixed(1)} 天`, `Est. ${activePace.projectedDaysLeft.toFixed(1)}d left`))
                  : '';
                return h('div', { key: b.id, className: 'flex flex-col gap-1 tabular-nums', 'data-testid': `agy-composer-quota-bucket-${idx}-${b.win}` },
                  h('div', { className: 'flex items-center justify-between gap-2' },
                    h('span', {
                      className: 'shrink-0',
                      style: {
                        fontSize: 11.5,
                        fontWeight: 'var(--agy-fw-medium, 500)',
                        lineHeight: 1.3,
                        color: 'var(--muted-foreground)'
                      }
                    }, winLabel),
                    h('span', { className: 'flex items-center gap-2 min-w-0' },
                      resetText && h('span', {
                        className: 'tabular-nums truncate',
                        style: {
                          fontSize: 11,
                          lineHeight: 1.3,
                          color: 'color-mix(in srgb, var(--muted-foreground) 86%, transparent)'
                        },
                        'data-pt-tip': resetTip || undefined
                      }, resetText),
                      h('span', {
                        className: 'tabular-nums shrink-0',
                        style: {
                          fontSize: 12,
                          fontWeight: 'var(--agy-fw-semibold, 600)',
                          lineHeight: 1.3,
                          color: pctColor,
                          minWidth: '2.6em',
                          textAlign: 'right'
                        }
                      }, `${b.pct}%`))),
                  h(QuotaProgressBar, { pct: b.pct, color: barColor, expectedPct: expectedPctRaw, paceTip }),
                  activePace && h('div', {
                    className: 'flex flex-col tabular-nums',
                    style: { gap: 2, paddingTop: 2 },
                    'data-testid': `agy-composer-quota-pace-${idx}`
                  },
                    h('div', {
                      className: 'flex items-center justify-between gap-2',
                      style: { fontSize: 11, lineHeight: 1.35 },
                      'data-testid': `agy-composer-quota-pace-row1-${idx}`,
                      'data-pace-status': activePace.status,
                      'data-pt-tip': paceTip
                    },
                      h('span', {
                        className: 'truncate min-w-0',
                        style: { color: 'color-mix(in srgb, var(--muted-foreground) 90%, transparent)' }
                      }, dayLabel),
                      h('span', {
                        className: 'shrink-0 whitespace-nowrap',
                        style: { color: paceStatusColor, fontWeight: 'var(--agy-fw-medium, 500)' },
                        'data-testid': `agy-composer-quota-pace-status-${idx}`
                      }, paceStatusText)),
                    showPaceRow2 && h('div', {
                      className: 'flex items-center justify-between gap-2',
                      style: {
                        fontSize: 11,
                        lineHeight: 1.35,
                        color: 'color-mix(in srgb, var(--muted-foreground) 86%, transparent)'
                      },
                      'data-testid': `agy-composer-quota-pace-row2-${idx}`
                    },
                      h('span', { className: 'truncate min-w-0' }, budgetText),
                      projectionText && h('span', { className: 'shrink-0 whitespace-nowrap' }, projectionText))));
              })))
          : h('div', { className: 'border-t border-border/60 px-3 py-2.5 text-muted-foreground', style: { ...hairlineStyle, fontSize: 12 } }, uiText('暂无可用额度数据', 'No quota data available')),
        h('div', { className: 'border-t border-border/60 mt-0.5 px-3 py-2', style: hairlineStyle },
          typeof KC === 'function' ? h(KC, { asChild: true }, openBtn) : openBtn));
    }

    function SidebarEntry({source,container}) {
      let toast = null;
      try { toast = typeof um === 'function' ? um() : null; } catch {}
      R.useEffect?.(() => { if (toast) { notify = toast; flushPendingSwitchMismatchToast(); } }, [toast]);
      return panels?.Sidebar ? h(panels.Sidebar,{source,container}) : null;
    }

    function NativeEntry({ data, modelLabel = '', quotaInfo = null, quotaItems = null }) {
      // Use the exact same providers, components, portals and motion as Antigravity.
      let toast = null;
      try { toast = typeof um === 'function' ? um() : null; } catch {}
      R.useEffect(() => { if (toast) { notify = toast; flushPendingSwitchMismatchToast(); } }, [toast]);
      const hasConversation = Boolean(data?.conversationId);
      const showContext = Boolean(hasConversation && options.contextRing);
      const showSpeed = Boolean(hasConversation && options.speedStats);
      const resolvedQuotaItems = Array.isArray(quotaItems) && quotaItems.length ? quotaItems : (quotaInfo ? [quotaInfo] : []);
      const showQuota = Boolean(options.composerQuota && resolvedQuotaItems.length);
      if (!showContext && !showSpeed && !showQuota) return null;
      const mutedIndicators = options.composerIndicatorTone === 'muted';
      const compactIndicators = Boolean(options.composerIndicatorCompact);
      const cw = data?.contextWindow || {}, stats = data?.telemetry || {};
      const displayCw = resolveDisplayContextWindow(cw, 0);
      const compactPrefix = cw.compactedPending ? '≈' : '';
      const ringText = displayCw.usedPercent == null
        ? ((displayCw.usedTokens || 0) > 0 ? `${compactPrefix}${tokens(displayCw.usedTokens)}` : '')
        : (displayCw.usedPercent > 0 ? `${compactPrefix}${displayCw.usedPercent}%` : ((displayCw.usedTokens || 0) > 0 ? `${compactPrefix}<0.1%` : ''));
      const showRingLabel = Boolean(ringText && !compactIndicators);
      const isOverCapacity = displayCw.isOverCapacity;
      const ringPercent = isOverCapacity ? 100 : displayCw.usedPercent;
      const ringColor = mutedIndicators ? undefined : ((isOverCapacity || (displayCw.usedPercent != null && displayCw.usedPercent >= 95)) ? 'var(--error)' : (displayCw.usedPercent != null && displayCw.usedPercent >= 80) ? 'var(--warning)' : undefined);
      const liveSpeed = stats?.latestTps ?? stats?.tps ?? null;
      const showSpeedLabel = Boolean(liveSpeed != null && !compactIndicators);
      const speedColor = (mutedIndicators || liveSpeed == null) ? undefined : liveSpeed >= 60 ? 'var(--success)' : liveSpeed < 25 ? 'var(--warning)' : undefined;
      const isDualQuota = resolvedQuotaItems.length > 1;
      return h('span', { className: 'inline-flex items-center gap-0.5' },
        showContext && h(HC, { placement: 'top-end', disableMobileSheet: false },
          h(IC, { asChild: true }, h(Uy, {
            variant: 'ghost', size: showRingLabel ? 'sm' : 'icon', type: 'button',
            'aria-label': t('上下文窗口'), 'data-testid': 'agy-context-ring-trigger',
            'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
            'data-indicator-compact': compactIndicators ? 'true' : undefined,
            className: `${showRingLabel ? 'gap-1.5 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`,
            style: { color: ringColor }
          },
            h(Ring, { percent: ringPercent }),
            showRingLabel ? h('span', { className: 'text-sm tabular-nums agy-composer-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.context }, ringText) : null)),
          h(JC, { className: '!w-80 max-h-[80vh] overflow-y-auto pt-popover-card agy-metrics-menu', 'data-testid': 'agy-context-popup', 'aria-label': t('上下文窗口'), role: 'dialog' }, h(ContextDetails, { data }))),
        showSpeed && h(HC, { placement: 'top-end', disableMobileSheet: false },
          h(IC, { asChild: true }, h(Uy, {
            variant: 'ghost', size: showSpeedLabel ? 'sm' : 'icon', type: 'button',
            'aria-label': t('会话统计'), 'data-testid': 'agy-speed-stats-trigger',
            'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
            'data-indicator-compact': compactIndicators ? 'true' : undefined,
            className: `${showSpeedLabel ? 'gap-1 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`,
            style: { color: speedColor }
          }, h(SpeedIcon, { tps: liveSpeed }), showSpeedLabel ? h('span', { className: 'text-sm tabular-nums agy-composer-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.speed }, footerTpsText(liveSpeed)) : null)),
          h(JC, { className: '!w-72 max-h-[80vh] overflow-y-auto pt-popover-card agy-metrics-menu', 'data-testid': 'agy-stats-popup', 'aria-label': t('会话统计'), role: 'dialog' }, h(SessionStatsDetails, { data }))),
        showQuota && (() => {
          const quotaToneColor = pct => mutedIndicators ? undefined : (pct < 20 ? 'var(--error)' : pct < 50 ? 'var(--warning)' : 'var(--success)');
          const showItemLabel = !compactIndicators;
          if (isDualQuota) {
            const fiveHItem = resolvedQuotaItems.find(it => it.window === '5h') || resolvedQuotaItems[0];
            const weeklyItem = resolvedQuotaItems.find(it => it.window === 'weekly') || resolvedQuotaItems[1];
            const fiveHPct = Math.round(Math.max(0, Math.min(1, fiveHItem.fraction)) * 100);
            const weeklyPct = Math.round(Math.max(0, Math.min(1, weeklyItem.fraction)) * 100);
            const fiveHColor = quotaToneColor(fiveHPct);
            const weeklyColor = quotaToneColor(weeklyPct);
            return h(HC, { key: 'quota-both', placement: 'top-end', disableMobileSheet: false },
              h(IC, { asChild: true }, h(Uy, {
                variant: 'ghost', size: showItemLabel ? 'sm' : 'icon', type: 'button',
                'aria-label': `${uiText('5 小时限额', '5-hour limit')} ${fiveHPct}%, ${uiText('周限额', 'Weekly limit')} ${weeklyPct}%`,
                'data-testid': 'agy-composer-quota-trigger',
                'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
                'data-indicator-compact': compactIndicators ? 'true' : undefined,
                'data-window': 'both',
                'data-percent': `${fiveHPct}/${weeklyPct}`,
                'data-percent-5h': String(fiveHPct),
                'data-percent-weekly': String(weeklyPct),
                className: `${showItemLabel ? 'gap-1.5 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`
              },
                h(DualQuotaRing, { outerPercent: fiveHPct, innerPercent: weeklyPct, outerColor: fiveHColor, innerColor: weeklyColor, muted: mutedIndicators }),
                showItemLabel ? h('span', { className: 'inline-flex items-center gap-1 text-sm tabular-nums agy-composer-label' },
                  h('span', { style: fiveHColor ? { color: fiveHColor } : undefined, 'data-testid': 'agy-composer-quota-5h-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.quota }, `${fiveHPct}%`),
                  h('span', { style: { color: 'color-mix(in srgb, var(--muted-foreground) 50%, transparent)', fontSize: '0.85em' }, 'aria-hidden': true }, '/'),
                  h('span', { style: weeklyColor ? { color: weeklyColor } : undefined, 'data-testid': 'agy-composer-quota-weekly-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.quota }, `${weeklyPct}%`)) : null)),
              h(JC, { className: '!w-[268px] max-h-[80vh] overflow-y-auto pt-popover-card', 'data-testid': 'agy-composer-quota-popover', 'aria-label': uiText('账号额度', 'Account quota'), role: 'dialog' }, h(ComposerQuotaDetails, { modelLabel })));
          }
          const item = resolvedQuotaItems[0];
          const itemPct = Math.round(Math.max(0, Math.min(1, item.fraction)) * 100);
          const itemColor = quotaToneColor(itemPct);
          return h(HC, { key: `quota-${item.window}`, placement: 'top-end', disableMobileSheet: false },
            h(IC, { asChild: true }, h(Uy, {
              variant: 'ghost', size: showItemLabel ? 'sm' : 'icon', type: 'button',
              'aria-label': `${uiText('剩余额度', 'Remaining quota')} ${itemPct}%`,
              'data-testid': 'agy-composer-quota-trigger',
              'data-indicator-tone': mutedIndicators ? 'muted' : 'semantic',
              'data-indicator-compact': compactIndicators ? 'true' : undefined,
              'data-window': item.window,
              'data-percent': String(itemPct),
              className: `${showItemLabel ? 'gap-1 ' : ''}text-muted-foreground${mutedIndicators ? ' hover:text-foreground' : ''}`,
              style: { color: itemColor }
            }, h(QuotaRing, { percent: itemPct }), showItemLabel ? h('span', { className: 'text-sm tabular-nums agy-composer-label', 'data-agy-reserve': FOOTER_LABEL_RESERVE.quota }, `${itemPct}%`) : null)),
            h(JC, { className: '!w-[268px] max-h-[80vh] overflow-y-auto pt-popover-card', 'data-testid': 'agy-composer-quota-popover', 'aria-label': uiText('账号额度', 'Account quota'), role: 'dialog' }, h(ComposerQuotaDetails, { modelLabel })));
        })());
    }

    function ToolDetails({ turn, conversationId, loadRequested, retrySeq = 0, onRetry }) {
      const inlineGroups = Array.isArray(turn?.toolGroups) && turn.toolGroups.length > 0 ? turn.toolGroups : null;
      const hasInlineGroups = Boolean(inlineGroups);
      const expectedTools = turnToolCount(turn);
      const cacheKey = hasInlineGroups ? '' : turnToolDetailsKey(conversationId, turn);
      const cachedGroups = cacheKey ? (turnToolDetailsCache.get(cacheKey) || null) : null;
      const [fetchState, setFetchState] = typeof R.useState === 'function'
        ? R.useState(() => ({ key: '', loading: false, error: '', groups: null }))
        : [{ key: '', loading: false, error: '', groups: null }, () => {}];
      const activeFetch = fetchState.key === cacheKey ? fetchState : null;
      const groups = inlineGroups || cachedGroups || activeFetch?.groups || null;
      const loading = Boolean(activeFetch ? activeFetch.loading : (loadRequested && cacheKey && !groups));
      const loadErr = activeFetch?.error || '';
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          if (hasInlineGroups || !loadRequested || !cacheKey) return;
          if (turnToolDetailsCache.has(cacheKey)) {
            setFetchState({ key: cacheKey, loading: false, error: '', groups: turnToolDetailsCache.get(cacheKey) });
            return;
          }
          let cancelled = false;
          setFetchState({ key: cacheKey, loading: true, error: '', groups: null });
          loadTurnToolDetails(conversationId, turn)
            .then(res => {
              if (cancelled) return;
              if (res.length === 0 && expectedTools > 0) {
                setFetchState({ key: cacheKey, loading: false, error: uiText('暂未获取到工具详情', 'Tool details unavailable'), groups: null });
                return;
              }
              setFetchState({ key: cacheKey, loading: false, error: '', groups: res });
            })
            .catch(err => {
              if (cancelled) return;
              setFetchState({ key: cacheKey, loading: false, error: String(err?.message || err || uiText('加载失败', 'Failed to load')), groups: null });
            });
          return () => { cancelled = true; };
        }, [hasInlineGroups, loadRequested, cacheKey, retrySeq]);
      }
      if (!inlineGroups && !loadRequested && !groups) return null;
      if (loading && !groups) {
        return h('div', { className: 'px-3 py-1 text-xs text-muted-foreground', 'data-testid': 'agy-tool-details-loading' }, uiText('正在加载工具详情…', 'Loading tool details…'));
      }
      if (loadErr && !groups) {
        return h('div', { className: 'flex items-center gap-2 px-3 py-1 text-xs text-muted-foreground', 'data-testid': 'agy-tool-details-error' },
          h('span', null, loadErr),
          typeof onRetry === 'function' && h('button', {
            type: 'button',
            className: 'underline hover:text-foreground cursor-pointer',
            'data-testid': 'agy-tool-details-retry',
            onClick: e => { e?.stopPropagation?.(); onRetry(); }
          }, uiText('重试', 'Retry')));
      }
      const list = Array.isArray(groups) ? groups : [];
      return h('div', { className: 'flex flex-col pl-3', 'data-testid': 'agy-tool-details' }, ...list.map(group =>
        h(k0, { key: group.groupKey, trigger: `${group.groupLabel} (${group.items.length})`, defaultExpanded: true },
          ...group.items.map(item => h(k0, { key: item.id, trigger: h('span', { className: 'truncate text-sm' }, item.itemLabel) },
            h('div', { className: 'px-2 py-1 text-sm text-muted-foreground' },
              h('pre', { className: 'whitespace-pre-wrap break-words rounded-md bg-secondary p-2 overflow-auto max-h-52' }, item.detailTitle),
              item.outputPreview && h('pre', { className: 'whitespace-pre-wrap break-words rounded-md bg-secondary p-2 overflow-auto max-h-52' }, item.outputPreview)))))));
    }

    const GIT_CONTEXT_CLIENT_TTL_MS = 12_000;
    const NATIVE_NEW_CHAT_HEADER_SELECTOR = '[data-testid="new-chat-header"],[data-testid="new-conversation-header"],[data-testid="composer-context-bar"],[data-testid="composer-environment-bar"],[data-testid="workspace-selector-trigger"],[data-testid="worktree-selector-trigger"],[data-testid="branch-selector-trigger"],[data-testid*="new-chat-context"],[data-testid*="worktree-picker"],[data-testid*="branch-picker"]';

    function isNodeVisible(el) {
      if (!el || el.isConnected === false || el.hidden === true) return false;
      if (el.getAttribute?.('aria-hidden') === 'true') return false;
      try {
        const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) return false;
      } catch {}
      return true;
    }

    function hasVisibleNativeNewChatHeader(card) {
      if (!card) return false;
      const pane = card.closest?.('[data-testid="conversation-view"],[data-testid="chat-pane"],main,section') || card.parentElement?.parentElement || card.parentElement;
      if (pane && typeof pane.querySelectorAll === 'function') {
        for (const el of pane.querySelectorAll(NATIVE_NEW_CHAT_HEADER_SELECTOR)) {
          if (el.closest?.('[data-agy-powertools-root="composer-git"]')) continue;
          if (isNodeVisible(el)) return true;
        }
      }
      let prev = card.previousElementSibling || null;
      for (let step = 0; step < 3 && prev; step++, prev = prev.previousElementSibling || null) {
        if (prev.dataset?.agyPowertoolsRoot === 'composer-git') continue;
        if (prev.matches?.(NATIVE_NEW_CHAT_HEADER_SELECTOR) && isNodeVisible(prev)) return true;
        if (typeof prev.querySelector === 'function') {
          const inner = prev.querySelector(NATIVE_NEW_CHAT_HEADER_SELECTOR);
          if (inner && !inner.closest?.('[data-agy-powertools-root="composer-git"]') && isNodeVisible(inner)) return true;
        }
      }
      return false;
    }

    async function fetchGitContext(cid, { force = false } = {}) {
      if (disposed || !options.enabled || !options.composerGitBar || !cid || isRemoteSshWindow()) return null;
      const existing = gitContextByConv.get(cid);
      if (!force && existing && Date.now() - existing.fetchedAt < GIT_CONTEXT_CLIENT_TTL_MS) {
        return existing;
      }
      if (!force && gitContextInflight.has(cid)) return gitContextInflight.get(cid);
      const workspacePath = stateForConversation(cid)?.workspace?.path || '';
      const task = request('git.context', {
        conversationId: cid,
        ...(workspacePath ? { workspacePath } : {}),
        ...(force ? { force: true } : {})
      }).then(res => {
        if (disposed || !options.composerGitBar) return null;
        const entry = {
          workspace: res?.workspace || null,
          git: res?.git || null,
          gitSig: typeof res?.gitSig === 'string' ? res.gitSig : '',
          fetchedAt: Date.now()
        };
        const prevSig = gitContextByConv.get(cid)?.gitSig || '';
        gitContextByConv.delete(cid);
        if (gitContextByConv.size >= 32) gitContextByConv.delete(gitContextByConv.keys().next().value);
        gitContextByConv.set(cid, entry);
        if (entry.gitSig !== prevSig || force) {
          mount();
          emit();
        }
        return entry;
      }).catch(() => null).finally(() => {
        if (gitContextInflight.get(cid) === task) gitContextInflight.delete(cid);
      });
      gitContextInflight.set(cid, task);
      return task;
    }

    function MonitorIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('rect', { x: '2', y: '2.75', width: '12', height: '8.5', rx: '1.5', stroke: 'currentColor', strokeWidth: '1.4' }),
        h('path', { d: 'M5.5 13.5h5M8 11.25v2.25', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }));
    }

    function WorktreeIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 4.5C2 3.67 2.67 3 3.5 3h2.6c.35 0 .68.14.92.39l.79.82c.19.19.44.29.71.29H12.5c.83 0 1.5.67 1.5 1.5v5.5c0 .83-.67 1.5-1.5 1.5h-9C2.67 13 2 12.33 2 11.5v-7Z', stroke: 'currentColor', strokeWidth: '1.4', strokeLinejoin: 'round' }),
        h('path', { d: 'M6 10.5V7m0 2c1.2 0 2.2-.4 3.2-1.4', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }),
        h('circle', { cx: '6', cy: '6.8', r: '1', fill: 'currentColor' }),
        h('circle', { cx: '9.8', cy: '7.4', r: '1', fill: 'currentColor' }));
    }

    function FolderIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 4.5C2 3.67 2.67 3 3.5 3h2.6c.35 0 .68.14.92.39l.79.82c.19.19.44.29.71.29H12.5c.83 0 1.5.67 1.5 1.5v5.5c0 .83-.67 1.5-1.5 1.5h-9C2.67 13 2 12.33 2 11.5v-7Z', stroke: 'currentColor', strokeWidth: '1.4', strokeLinejoin: 'round' }));
    }

    function GitBranchIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M5 5.5v5m6-4.5v1a2 2 0 0 1-2 2H5', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('circle', { cx: '5', cy: '4', r: '1.5', stroke: 'currentColor', strokeWidth: '1.4' }),
        h('circle', { cx: '5', cy: '12', r: '1.5', stroke: 'currentColor', strokeWidth: '1.4' }),
        h('circle', { cx: '11', cy: '4.5', r: '1.5', stroke: 'currentColor', strokeWidth: '1.4' }));
    }

    function GitChevronIcon({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4.5 6.25 8 9.75l3.5-3.5', stroke: 'currentColor', strokeWidth: '1.45', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function GitSearchIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: '7.25', cy: '7.25', r: '4.75', stroke: 'currentColor', strokeWidth: '1.4' }),
        h('path', { d: 'M10.8 10.8 13.75 13.75', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }));
    }

    function GitCheckIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3.5 8.5 6.5 11.5 12.75 4.75', stroke: 'currentColor', strokeWidth: '1.65', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function formatGitBranchDisplay(git) {
      if (!git || typeof git !== 'object') return '';
      if (git.detached) return git.headSha ? `detached @${git.headSha}` : 'detached';
      return git.branch || git.recordedBranch || '';
    }

    function ComposerGitBranchPopover({ workspace, conversationId, open, onClose }) {
      const [query, setQuery] = R.useState('');
      const [loading, setLoading] = R.useState(false);
      const [branches, setBranches] = R.useState(null);
      const [repoLabel, setRepoLabel] = R.useState('');
      const [operation, setOperation] = R.useState('');
      const [switching, setSwitching] = R.useState('');
      const [errorMsg, setErrorMsg] = R.useState('');
      const searchRef = R.useRef(null);
      const mountedRef = R.useRef(true);
      const git = workspace?.git;

      const loadBranches = async () => {
        if (!conversationId) return;
        setLoading(true);
        setErrorMsg('');
        try {
          const res = await request('git.branches', {
            conversationId,
            ...(git?.path ? { workspacePath: git.path } : {})
          });
          if (!mountedRef.current) return;
          if (res?.ok && Array.isArray(res.branches)) {
            setBranches(res.branches);
            setRepoLabel(res.repoName || res.folderName || git?.repoName || git?.folderName || '');
            setOperation(res.operation || '');
            if (res.git && res.workspace) {
              const prevSig = gitContextByConv.get(conversationId)?.gitSig || '';
              gitContextByConv.set(conversationId, {
                workspace: res.workspace,
                git: res.git,
                gitSig: res.gitSig || '',
                fetchedAt: Date.now()
              });
              if ((res.gitSig || '') !== prevSig) {
                mount();
                emit();
              }
            }
          } else {
            setBranches([]);
            setErrorMsg(res?.error || uiText('未能读取分支列表', 'Failed to load branches'));
          }
        } catch {
          if (mountedRef.current) {
            setBranches([]);
            setErrorMsg(uiText('未能读取分支列表', 'Failed to load branches'));
          }
        } finally {
          if (mountedRef.current) setLoading(false);
        }
      };

      R.useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
      }, []);

      R.useEffect(() => {
        if (!open) return;
        setQuery('');
        setErrorMsg('');
        void loadBranches();
        const timer = setTimeout(() => { searchRef.current?.focus?.(); }, 20);
        return () => clearTimeout(timer);
      }, [open, conversationId, git?.path]);

      const formatSwitchError = res => {
        if (res?.code === 'CHECKOUT_CONFLICT') {
          const base = uiText('本地未提交的更改与目标分支冲突，无法切换分支', 'Uncommitted local changes conflict with that branch');
          return res.error ? `${base}: ${res.error}` : base;
        }
        if (res?.code === 'OPERATION_IN_PROGRESS') {
          return uiText('请等待当前 Git 操作完成后再切换分支', 'Cannot switch branches while a Git operation is in progress');
        }
        if (res?.code === 'CHECKED_OUT_IN_WORKTREE') {
          return `${uiText('此分支已被占用：', 'Checked out in')} ${res.checkedOutPath || ''}`.trim();
        }
        return res?.error || uiText('切换分支失败', 'Failed to switch branch');
      };

      const handleSwitch = async item => {
        if (!item || item.checkedOutPath || switching || operation) return;
        if (item.current) {
          onClose?.();
          return;
        }
        setSwitching(item.name);
        setErrorMsg('');
        try {
          const res = await request('git.switch', {
            conversationId,
            ...(git?.path ? { workspacePath: git.path } : {}),
            branch: item.name
          });
          if (!mountedRef.current) return;
          if (res?.ok) {
            if (res.git || res.workspace) {
              gitContextByConv.set(conversationId, {
                workspace: res.workspace || workspace,
                git: res.git || git,
                gitSig: res.gitSig || '',
                fetchedAt: Date.now()
              });
              mount();
              emit();
            }
            onClose?.();
          } else {
            setErrorMsg(formatSwitchError(res));
            void loadBranches();
          }
        } catch {
          if (mountedRef.current) setErrorMsg(uiText('切换分支失败', 'Failed to switch branch'));
        } finally {
          if (mountedRef.current) setSwitching('');
        }
      };

      const q = query.trim().toLowerCase();
      const list = Array.isArray(branches) ? branches : [];
      const filtered = q ? list.filter(b => b.name.toLowerCase().includes(q) || (b.checkedOutPath && b.checkedOutPath.toLowerCase().includes(q))) : list;
      const effectiveRepo = repoLabel || git?.repoName || git?.folderName || '';
      const activeOp = operation || git?.operation || '';

      return h('div', { 'data-testid': 'agy-composer-git-popover-body', 'data-agy-powertools-root': 'composer-git-popover' },
        h('div', { className: 'agy-git-pop-search' },
          h(GitSearchIcon, { size: 14 }),
          h('input', {
            ref: searchRef,
            type: 'text',
            value: query,
            'data-testid': 'agy-composer-git-search',
            placeholder: uiText('搜索分支', 'Search branches'),
            'aria-label': uiText('搜索分支', 'Search branches'),
            onChange: e => setQuery(e.target.value),
            onKeyDown: e => { if (e.key === 'Escape') onClose?.(); }
          })),
        h('div', { className: 'agy-git-pop-body', role: 'listbox', 'aria-label': uiText('工作树与分支', 'Worktree & branch') },
          effectiveRepo && h('div', { className: 'agy-git-pop-repo' },
            h('span', { className: 'agy-composer-git-icon' }, h(FolderIcon, { size: 13 })),
            h('span', { className: 'agy-git-pop-repo-name', title: git?.path || effectiveRepo }, effectiveRepo)),
          activeOp && h('div', { className: 'agy-git-pop-notice' },
            `${uiText('请等待当前 Git 操作完成后再切换分支', 'Cannot switch branches while a Git operation is in progress')} (${activeOp})`),
          errorMsg && h('div', { className: 'agy-git-pop-notice', 'data-tone': 'error', role: 'alert', 'data-testid': 'agy-composer-git-error' }, errorMsg),
          loading && branches === null && h('div', { className: 'agy-git-pop-empty' }, uiText('正在读取分支…', 'Loading branches…')),
          !loading && branches !== null && filtered.length === 0 && h('div', { className: 'agy-git-pop-empty' }, uiText('没有匹配的分支', 'No matching branches')),
          ...filtered.map(item => {
            const occupied = Boolean(item.checkedOutPath);
            const busy = switching === item.name;
            const disabled = occupied || Boolean(switching) || Boolean(activeOp && !item.current);
            const subText = occupied ? `${uiText('此分支已被占用：', 'Checked out in')} ${item.checkedOutPath}` : '';
            return h('button', {
              key: item.name,
              type: 'button',
              role: 'option',
              'aria-selected': item.current ? 'true' : 'false',
              disabled,
              className: `agy-git-branch-row${occupied ? ' is-occupied' : ''}`,
              'data-current': item.current ? 'true' : 'false',
              'data-testid': `agy-composer-git-branch-${item.name}`,
              onClick: () => { void handleSwitch(item); }
            },
              h('span', { className: 'agy-git-branch-ico' }, h(GitBranchIcon, { size: 14 })),
              h('span', { className: 'agy-git-branch-main' },
                h('span', { className: 'agy-git-branch-title', title: item.name }, item.name),
                occupied && h('span', { className: 'agy-git-branch-sub', title: item.checkedOutPath }, subText)),
              busy
                ? h('span', { className: 'agy-git-branch-right agy-git-branch-busy' }, uiText('切换中…', 'Switching…'))
                : item.current && h('span', { className: 'agy-git-branch-right' }, h(GitCheckIcon, { size: 14 })));
          })));
    }

    const externalWorkerProviderLabel = w => {
      if (!w || typeof w !== 'object') return '';
      if (w.backend === 'claude') return 'Claude Code';
      if (w.backend === 'codex') return 'Codex';
      if (w.backend === 'companion') return String(w.providerName || w.adapterId || uiText('伴生插件', 'Companion mod')).trim();
      return String(w.providerName || '').trim();
    };
    const externalWorkerDisplayTitle = w => {
      if (!w || typeof w !== 'object') return '';
      const role = String(w.role || '').trim();
      if (role) return role;
      const model = String(w.model || '').trim();
      if (model) return model;
      return String(w.sessionId || w.runId || '').trim();
    };
    function ComposerExternalWorkersItem({ conversationId }) {
      useRevision();
      const [menuOpen, setMenuOpen] = R.useState ? R.useState(false) : [false, () => {}];
      if (!options.enabled || !options.externalSubagents || !conversationId) return null;
      const workers = getActiveExternalWorkersForConv(conversationId);
      if (!workers.length) return null;
      const waitingWorkers = workers.filter(isExternalWorkerWaiting);
      const waitingCount = waitingWorkers.length;
      const hasWaiting = waitingCount > 0;
      const openWorker = item => {
        const sid = String(item?.sessionId || item?.runId || '').trim();
        if (!sid) return;
        setMenuOpen(false);
        openExternalSubagent(sid, {
          role: String(item?.role || item?.model || '').trim(),
          status: String(item?.status || 'running')
        });
      };
      const statusIcon = hasWaiting
        ? h('span', { className: 'agy-composer-ext-ico', 'aria-hidden': true }, h('span', { className: 'agy-composer-ext-dot' }))
        : h('span', { className: 'agy-composer-ext-ico', 'aria-hidden': true }, h(dq, { name: 'progress_activity', size: 14, className: 'animate-spin' }));

      if (workers.length === 1) {
        const w = workers[0];
        const provider = externalWorkerProviderLabel(w);
        const role = String(w.role || '').trim();
        const model = String(w.model || '').trim();
        const secondary = role || (model && model !== provider ? model : '');
        const label = provider
          ? `${provider} ${hasWaiting ? uiText('子智能体等待回复', 'subagent waiting for reply') : uiText('子智能体运行中', 'subagent running')}`
          : (hasWaiting ? uiText('外部子智能体等待回复', 'External subagent waiting for reply') : uiText('外部子智能体运行中', 'External subagent running'));
        const tip = uiText('点击查看子智能体实时输出', 'Click to view live subagent output');
        return h('button', {
          type: 'button',
          className: 'agy-composer-ext-trigger',
          'data-testid': 'agy-composer-ext-workers-pill',
          'data-tone': hasWaiting ? 'waiting' : 'running',
          'data-count': '1',
          'data-pt-tip': tip,
          'data-pt-tip-place': 'top',
          'aria-label': secondary ? `${label} (${secondary})` : label,
          onClick: () => openWorker(w)
        },
          statusIcon,
          h('span', { className: 'agy-composer-ext-label' }, label),
          secondary && h('span', { className: 'agy-composer-git-tag agy-composer-ext-role', 'data-tone': hasWaiting ? 'warn' : undefined, title: secondary },
            h('span', { className: 'agy-composer-ext-role-text' }, secondary)));
      }
      const multiLabel = hasWaiting
        ? (waitingCount === 1
          ? uiText('外部子智能体等待回复', 'External subagent waiting for reply')
          : uiText('{n} 个外部子智能体等待回复', '{n} external subagents waiting for reply').replace('{n}', String(waitingCount)))
        : uiText('{n} 个外部子智能体运行中', '{n} external subagents running').replace('{n}', String(workers.length));
      const totalBadge = hasWaiting
        ? uiText('共 {n} 个', '{n} active').replace('{n}', String(workers.length))
        : '';
      return h(HC, { open: menuOpen, onOpenChange: setMenuOpen, placement: 'top-start', disableMobileSheet: false },
        h(IC, { asChild: true }, h('button', {
          type: 'button',
          className: 'agy-composer-ext-trigger',
          'data-testid': 'agy-composer-ext-workers-pill',
          'data-tone': hasWaiting ? 'waiting' : 'running',
          'data-count': String(workers.length),
          'aria-expanded': menuOpen ? 'true' : 'false',
          'aria-label': multiLabel
        },
          statusIcon,
          h('span', { className: 'agy-composer-ext-label' }, multiLabel),
          totalBadge && h('span', { className: 'agy-composer-git-tag', 'data-tone': 'warn' }, totalBadge),
          h('span', { className: 'agy-composer-git-chev', 'aria-hidden': true }, h(GitChevronIcon, { size: 12 })))),
        h(JC, {
          className: 'agy-composer-ext-pop pt-popover-card',
          'data-testid': 'agy-composer-ext-popover',
          'aria-label': uiText('运行中的外部子智能体', 'Running external subagents'),
          role: 'dialog'
        },
          h('div', { className: 'agy-composer-ext-pop-head' },
            h('span', null, uiText('运行中的外部子智能体', 'Running external subagents')),
            h('span', null, String(workers.length))),
          h('div', { className: 'agy-composer-ext-pop-list' },
            ...workers.map((item, idx) => {
              const sid = String(item?.sessionId || item?.runId || `ext-${idx}`).trim();
              const waiting = isExternalWorkerWaiting(item);
              const title = externalWorkerDisplayTitle(item);
              const provider = externalWorkerProviderLabel(item);
              const model = String(item?.model || '').trim();
              const meta = [provider, model && model !== title && model !== provider ? model : ''].filter(Boolean).join(' / ');
              return h('button', {
                key: sid,
                type: 'button',
                className: 'agy-composer-ext-row',
                'data-testid': `agy-composer-ext-row-${sid}`,
                onClick: () => openWorker(item)
              },
                h('span', { className: 'agy-composer-ext-row-dot', 'data-tone': waiting ? 'waiting' : 'running', 'aria-hidden': true }),
                h('span', { className: 'agy-composer-ext-row-main' },
                  h('span', { className: 'agy-composer-ext-row-title', title }, title),
                  meta && h('span', { className: 'agy-composer-ext-row-sub', title: meta }, meta)),
                waiting && h('span', { className: 'agy-composer-ext-row-waiting' }, uiText('等待回复', 'Waiting for reply')));
            }))));
    }

    function ComposerExternalWorkersBar({ conversationId }) {
      useRevision();
      if (!options.enabled || !options.externalSubagents || !conversationId) return null;
      if (!getActiveExternalWorkersForConv(conversationId).length) return null;
      return h('div', { className: 'agy-composer-git-pill', 'data-testid': 'agy-composer-ext-bar' },
        h(ComposerExternalWorkersItem, { conversationId }));
    }

    function ComposerGitPill({ workspace, conversationId, showExternalWorkers = false }) {
      useRevision();
      const [branchOpen, setBranchOpen] = R.useState(false);
      const git = workspace?.git;
      if (!options.enabled || !options.composerGitBar || !conversationId || !git) return null;
      const workspaceLabel = git.isWorktree ? (git.worktreeName || git.folderName || git.repoName) : (git.folderName || git.repoName);
      const branchLabel = formatGitBranchDisplay(git);
      if (!workspaceLabel && !branchLabel) return null;
      const hasInlineExt = Boolean(showExternalWorkers && options.externalSubagents && getActiveExternalWorkersForConv(conversationId).length > 0);
      const folders = Array.isArray(workspace?.folders) ? workspace.folders : [];
      const extraFolders = Math.max(0, folders.length - 1);
      const openFolder = targetPath => {
        if (!targetPath || git.missing) return;
        void request('git.openFolder', { conversationId, path: targetPath }).catch(() => {});
      };
      const folderTip = git.path
        ? (git.missing ? git.path : `${git.path}\n${uiText('点击打开目录', 'Click to open folder')}`)
        : undefined;
      const wsButton = workspaceLabel && h('button', {
        type: 'button',
        className: `agy-composer-git-item agy-composer-git-ws${git.missing ? '' : ' agy-composer-git-item-btn'}`,
        disabled: Boolean(git.missing),
        'data-testid': 'agy-composer-git-folder',
        'data-pt-tip': extraFolders === 0 ? folderTip : undefined,
        onClick: extraFolders === 0 ? () => openFolder(git.path) : undefined
      },
        h('span', { className: 'agy-composer-git-icon' },
          git.isWorktree ? h(WorktreeIcon, { size: 14 }) : h(FolderIcon, { size: 14 })),
        h('span', { className: 'agy-composer-git-name' }, workspaceLabel),
        git.isWorktree && h('span', { className: 'agy-composer-git-tag', 'data-testid': 'agy-composer-git-wt-tag' }, uiText('工作树', 'Worktree')),
        git.missing && h('span', { className: 'agy-composer-git-tag', 'data-tone': 'error' }, uiText('已删除', 'Deleted')),
        extraFolders > 0 && h('span', { className: 'agy-composer-git-tag' }, `+${extraFolders}`));

      const wsNode = extraFolders > 0 && wsButton
        ? h(HC, { placement: 'top-start', disableMobileSheet: false },
            h(IC, { asChild: true }, wsButton),
            h(JC, { className: 'agy-composer-git-folder-pop pt-popover-card', role: 'dialog', 'aria-label': uiText('项目目录', 'Project folders') },
              h('div', { className: 'agy-git-pop-body', style: { padding: 0 } },
                ...folders.map((folder, index) => {
                  const fg = folder?.git;
                  const fPath = folder?.path || fg?.path || '';
                  const fBranch = formatGitBranchDisplay(fg);
                  return h('button', {
                    key: fPath || index,
                    type: 'button',
                    className: 'agy-git-branch-row',
                    disabled: Boolean(fg?.missing || !fPath),
                    onClick: () => openFolder(fPath)
                  },
                    h('span', { className: 'agy-git-branch-ico' }, fg?.isWorktree ? h(WorktreeIcon, { size: 14 }) : h(FolderIcon, { size: 14 })),
                    h('span', { className: 'agy-git-branch-main' },
                      h('span', { className: 'agy-git-branch-title' }, folder?.name || fg?.folderName || ''),
                      fPath && h('span', { className: 'agy-git-branch-sub', title: fPath }, fBranch ? `${fBranch} - ${fPath}` : fPath)));
                }))))
        : wsButton;

      return h('div', { className: 'agy-composer-git-pill', 'data-testid': 'agy-composer-git-pill' },
        h('span', { className: 'agy-composer-git-item agy-composer-git-env', 'data-testid': 'agy-composer-git-env' },
          h('span', { className: 'agy-composer-git-icon' }, h(MonitorIcon, { size: 14 })),
          h('span', { className: 'agy-composer-git-name' }, uiText('本机', 'Local'))),
        wsNode,
        branchLabel && h(HC, { open: branchOpen, onOpenChange: setBranchOpen, placement: 'top-start', disableMobileSheet: false },
          h(IC, { asChild: true }, h('button', {
            type: 'button',
            className: 'agy-composer-git-trigger',
            'data-testid': 'agy-composer-git-trigger',
            'aria-expanded': branchOpen ? 'true' : 'false',
            'aria-label': uiText('工作树与分支', 'Worktree & branch')
          },
            h('span', { className: 'agy-composer-git-icon' }, h(GitBranchIcon, { size: 14 })),
            h('span', { className: 'agy-composer-git-branch', title: branchLabel }, branchLabel),
            git.operation && h('span', { className: 'agy-composer-git-tag', 'data-tone': 'warn' }, git.operation),
            h('span', { className: 'agy-composer-git-chev' }, h(GitChevronIcon, { size: 12 })))),
          h(JC, {
            className: 'agy-composer-git-pop pt-popover-card',
            'data-testid': 'agy-composer-git-popover',
            'aria-label': uiText('工作树与分支', 'Worktree & branch'),
            role: 'dialog'
          }, h(ComposerGitBranchPopover, { workspace, conversationId, open: branchOpen, onClose: () => setBranchOpen(false) }))),
        hasInlineExt && h('span', { className: 'agy-composer-bar-sep', 'aria-hidden': true }),
        hasInlineExt && h(ComposerExternalWorkersItem, { conversationId }));
    }

    function Completion({ turn, tooltipOnly, tooltipId, conversationId }) {
      const identityKey = turnIdentityKey(conversationId, turn);
      const [requested, setRequested] = typeof R.useState === 'function' ? R.useState(() => ({ key: '', seq: 0 })) : [{ key: '', seq: 0 }, () => {}];
      if (typeof R.useEffect === 'function') {
        R.useEffect(() => {
          setRequested(prev => (prev.key && (prev.key !== identityKey || !options.toolDetails) ? { key: '', seq: prev.seq } : prev));
        }, [identityKey, options.toolDetails]);
      }
      const hasTools = turnToolCount(turn) > 0;
      const loadRequested = Boolean(identityKey && requested.key === identityKey);
      const requestDetails = () => {
        if (!identityKey) return;
        setRequested(prev => (prev.key === identityKey ? prev : { key: identityKey, seq: prev.seq + 1 }));
      };
      const retryDetails = () => {
        if (!identityKey) return;
        setRequested(prev => ({ key: identityKey, seq: prev.seq + 1 }));
      };
      return h(R.Fragment, null,
        !tooltipOnly && (options.toolDetails && hasTools ? h('div', {
          style: { display: 'contents' },
          onClickCapture: requestDetails,
          onKeyDownCapture: e => { if (e.key === 'Enter' || e.key === ' ') requestDetails(); }
        }, h(k0, {
          key: identityKey || undefined,
          trigger: h('span', { className: 'text-sm text-muted-foreground', 'data-tooltip-id': tooltipId }, `${uiText('用时','Worked for')} ${duration(turn.durationMs)}`),
          defaultExpanded: false, dataTestId: 'agy-completion-tools-toggle'
        }, h(ToolDetails, { turn, conversationId, loadRequested, retrySeq: requested.seq, onRetry: retryDetails }))) : h('span', { className: 'inline-flex items-center gap-1 text-sm text-muted-foreground tabular-nums px-2 py-1', tabIndex: 0, 'data-tooltip-id': tooltipId, 'data-testid': 'agy-completion-time' }, `${uiText('用时','Worked for')} ${duration(turn.durationMs)}`)),
        h(Sy, { id: tooltipId, place: 'right' }, completed(turn.completedAtIso)));
    }

    function ResponseActions({ turn, conversationId }) {
      return h(HC, { placement: 'top-end' },
        h(IC, { asChild: true }, h(Uy, { variant: 'ghost', size: 'icon', 'aria-label': `${t('回答操作')} (Powertools)`, 'data-testid': 'agy-response-actions' }, h(dq, { name: 'more_horiz', size: 16 }))),
        h(JC, { className: '!w-56', arrowNavigable: true },
          h(KC, { asChild: true }, h(GC, { icon: h(dq, { name: 'fork_left', size: 16 }), 'data-testid': 'agy-fork-response', onClick: () => { void branchAndNavigate(conversationId, turn.stepIndexEnd); } }, `${t('从此处新建会话')} (Powertools)`))));
    }

    function resolveRoutingInfo(modelName, responseModel, fallbackKind, fallbackBadge) {
      const resp = typeof responseModel === 'string' ? responseModel.trim() : '';
      if (!resp) return { kind: 'unknown', badge: '' };
      if (typeof globalThis.__agyDashboard?.classifyModelRouting === 'function') {
        return globalThis.__agyDashboard.classifyModelRouting({ model: modelName || '', responseModel: resp });
      }
      return { kind: fallbackKind || 'unknown', badge: fallbackBadge || '' };
    }

    const turnValueSig = t => t ? JSON.stringify([t.turnNumber, t.status, t.stepIndexStart, t.stepIndexEnd,
      t.durationMs, t.completedAtIso, Number.isInteger(t.toolCallCount) ? t.toolCallCount : t.toolCalls?.length, t.modelName, t.models, t.shortModel,
      t.latestResponseModel, t.responseModels, t.variantSwitched, t.routingKind, t.routingBadge,
      t.newInputTokens, t.cacheReadTokens, t.totalInputTokens, t.outputTokens, t.thinkingTokens,
      t.cacheHitPercent, t.requestCount, t.tps, t.costUsd, t.isCompactionTurn, t.compactionCount, t.compactionDurationMs]) : '';
    function ResponseTurnMeta({ turn, standalone = false }) {
      const fmtCost = Number.isFinite(turn?.costUsd) && turn.costUsd >= 0 ? moneyText(turn.costUsd) : '';
      if (!turn || (!turn.isCompactionTurn && !fmtCost && !turn.shortModel && !turn.totalInputTokens && !turn.outputTokens && turn.cacheHitPercent == null)) return null;
      const compact = turn.isCompactionTurn === true;
      const tipLines = compact ? [uiText('上下文压缩', 'Context compaction')] : [];
      const modelFull = turn.models?.length ? turn.models.join(' → ') : turn.modelName;
      if (modelFull) tipLines.push(`${uiText('模型', 'Model')}: ${modelFull}`);
      const latestTurnResp = compact ? '' : String(turn.latestResponseModel || (Array.isArray(turn.responseModels) ? turn.responseModels.at(-1) : '') || '').trim();
      const respFull = compact ? '' : (Array.isArray(turn.responseModels) && turn.responseModels.length ? turn.responseModels.join(' → ') : latestTurnResp);
      const turnRouting = resolveRoutingInfo(turn.modelName, latestTurnResp, turn.routingKind, turn.routingBadge);
      if (respFull) {
        tipLines.push(`${uiText('实际返回', 'Actual response')}: ${respFull}`);
        if (turnRouting.kind === 'mismatch') tipLines.push(uiText('异族返回', 'Cross-family model'));
        else if (turnRouting.kind === 'variant') tipLines.push(uiText('同族路由变体（多为灰度或分档）', 'Same-family routing variant (often rollout or tiering)'));
      }
      if (!compact && turn.variantSwitched) tipLines.push(uiText('本轮切换', 'Switched in turn'));
      if (turn.totalInputTokens > 0) {
        tipLines.push(`${uiText('总输入', 'Total input')}: ${tokens(turn.totalInputTokens)} (${uiText('新增', 'New')} ${tokens(turn.newInputTokens)} / ${uiText('缓存', 'Cached')} ${tokens(turn.cacheReadTokens)})`);
      }
      if (turn.cacheHitPercent != null) tipLines.push(`${uiText('缓存命中', 'Cache hit')}: ${turn.cacheHitPercent}%`);
      if (turn.outputTokens > 0) tipLines.push(`${uiText('输出', 'Output')}: ${tokens(turn.outputTokens)}`);
      if (turn.thinkingTokens > 0) tipLines.push(`${uiText('思考', 'Thinking')}: ${tokens(turn.thinkingTokens)}`);
      if (turn.tps != null) tipLines.push(`${uiText('速度', 'Speed')}: ${turn.tps} tok/s`);
      const count = compact ? turn.compactionCount : turn.requestCount;
      if (count > 0) tipLines.push(`${uiText('请求', 'Requests')}: ${count}${uiText(' 次', '')}`);
      if (compact && turn.durationMs != null) {
        const time = duration(turn.durationMs);
        tipLines.push(uiText(`压缩总耗时：${time}`, `Compaction duration: ${time}`));
      }
      if (fmtCost) tipLines.push(`${uiText('费用', 'Cost')}: ${fmtCost}`);
      const hasIo = turn.totalInputTokens > 0 || turn.outputTokens > 0;
      return h('span', {
        className: `inline-flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums select-text ${compact ? 'justify-end' : (standalone ? 'mt-1.5' : 'ml-2')}`,
        'data-testid': 'agy-turn-meta',
        'data-pt-tip': tipLines.join('\n') || undefined
      },
      compact && h('span', { className: 'font-medium' }, uiText('压缩', 'Compact')),
      (turn.shortModel || compact) && h('span', {
        className: 'inline-flex items-center px-1.5 py-0.5 rounded bg-secondary/70 text-secondary-foreground font-medium',
        style: { fontSize: '11px', lineHeight: 1.2 }
      },
        turn.shortModel || uiText('未知模型', 'Unknown model'),
        !compact && (turnRouting.kind === 'variant' || (turn.variantSwitched && turnRouting.kind !== 'mismatch')) && h('span', {
          'data-testid': 'agy-turn-routing-badge',
          'data-routing': turnRouting.kind === 'variant' ? 'variant' : 'switched',
          className: 'font-mono font-normal',
          style: {
            marginLeft: '5px',
            paddingLeft: '5px',
            borderLeft: '1px solid color-mix(in srgb, currentColor 20%, transparent)',
            fontSize: '10px',
            lineHeight: 1.15,
            opacity: 0.72
          }
        }, turnRouting.kind === 'variant'
          ? (turn.variantSwitched ? `${turnRouting.badge} ⇄` : turnRouting.badge)
          : '⇄')),
      !compact && turnRouting.kind === 'mismatch' && h('span', {
        'data-testid': 'agy-turn-routing-badge',
        'data-routing': 'mismatch',
        className: 'px-1.5 py-0.5 rounded font-medium',
        style: { fontSize: '10px', lineHeight: 1.2, background: 'color-mix(in srgb, var(--warning) 16%, transparent)', color: 'var(--warning)', border: '1px solid color-mix(in srgb, var(--warning) 35%, transparent)' }
      }, turn.variantSwitched ? `${uiText('异族返回', 'Cross-family model')} ⇄` : uiText('异族返回', 'Cross-family model')),
      turn.cacheHitPercent != null && h('span', null, `${uiText('缓存', 'Cache')} ${turn.cacheHitPercent}%`),
      hasIo && h('span', null, `${uiText('输入', 'In')} ${tokens(turn.totalInputTokens)} / ${uiText('输出', 'Out')} ${tokens(turn.outputTokens)}`),
      fmtCost && h('span', null, fmtCost));
    }

    function MessageEdit({ user }) {
      const message = adapter.userMessage(user);
      R.useEffect(() => () => { if (adapter.pendingEdit?.element === user) adapter.suspendEdit?.(); }, [user]);
      if (!message) return null;
      const viewOnly = adapter.providers(user).find(p => p.value?.stepHandler)?.value?.stepHandler?.isViewOnlyMode?.();
      if (viewOnly || message.status === I.CortexStepStatus.CLEARED) return null;
      return h(Uy, {
        variant: 'ghost', size: 'icon',
        tooltip: t('编辑消息'),
        'aria-label': t('编辑消息'),
        'data-testid': 'agy-edit-message',
        onClick: async event => {
          event.stopPropagation();
          const onFeedback = message => notify?.({ title: t('编辑消息'), message, tag: 'agy-edit-error' });
          if (adapter.isMessageEditBusy?.(message.cascadeId, user)) {
            onFeedback(adapter.editBusyMessage());
            return;
          }
          try {
            await adapter.beginEdit(user, {
              label: uiText('正在编辑此条消息（发送后将从此处重新生成）', 'Editing message (sending will regenerate from this turn)'),
              cancelLabel: t('取消'),
              onFeedback
            });
          } catch (failure) { onFeedback(failure.message); }
        }
      }, h(dq, { name: 'edit', size: 16 }));
    }

    function resolveComposerQuotaBuckets(modelLabel) {
      const groups = currentQuota()?.response?.groups;
      if (!Array.isArray(groups) || !groups.length) return null;
      const label = String(modelLabel || adapter.capabilities?.()?.model || '');
      const hasArgon = groups.some(g => /argon/i.test(g?.displayName || '') || (g?.buckets || []).some(b => /argon/i.test(b?.bucketId || '')));
      const wantKey = /claude|gpt/i.test(label) ? 'claude' : (hasArgon && /argon/i.test(label)) ? 'argon' : 'gemini';
      const matchGroup = groups.find(g => {
        const text = `${g?.displayName || ''} ${(g?.buckets || []).map(b => b?.bucketId || '').join(' ')}`;
        if (wantKey === 'claude') return /claude|gpt|\b3p\b/i.test(text);
        if (wantKey === 'argon') return /argon/i.test(text);
        return /gemini/i.test(text);
      }) || groups[0];
      if (!matchGroup) return null;
      const readFrac = b => {
        const raw = b?.remaining?.case === 'remainingFraction' ? b.remaining.value : b?.remainingFraction;
        return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : null;
      };
      const buckets = (Array.isArray(matchGroup.buckets) ? matchGroup.buckets : []).filter(b => b && b.disabled !== true).map(b => ({
        window: b?.window === 'weekly' || /weekly/i.test(b?.bucketId || '') ? 'weekly' : '5h',
        fraction: readFrac(b)
      })).filter(b => b.fraction != null);
      if (!buckets.length) return null;
      return {
        fiveH: buckets.find(b => b.window === '5h') || null,
        weekly: buckets.find(b => b.window === 'weekly') || null,
        groupName: matchGroup.displayName || ''
      };
    }

    function resolveComposerQuota(modelLabel, winMode) {
      const resolved = resolveComposerQuotaBuckets(modelLabel);
      if (!resolved) return null;
      const { fiveH, weekly, groupName } = resolved;
      const mode = winMode || options.composerQuotaHaloWindow || 'auto';
      const active = mode === 'weekly'
        ? (weekly || fiveH)
        : (mode === '5h' || mode === 'both')
          ? (fiveH || weekly)
          : (fiveH && weekly) ? (weekly.fraction < fiveH.fraction ? weekly : fiveH) : (fiveH || weekly);
      return active ? { fraction: active.fraction, window: active.window, groupName } : null;
    }

    function resolveComposerQuotaItems(modelLabel, winMode) {
      const mode = winMode || options.composerQuotaWindow || 'auto';
      if (mode === 'both') {
        const resolved = resolveComposerQuotaBuckets(modelLabel);
        if (!resolved) return [];
        return [resolved.fiveH, resolved.weekly]
          .filter(Boolean)
          .map(b => ({ fraction: b.fraction, window: b.window, groupName: resolved.groupName }));
      }
      const single = resolveComposerQuota(modelLabel, mode);
      return single ? [single] : [];
    }

    const BEAM_PALETTES = {
      gemini: [
        [0.26, 0.52, 0.96, 1],
        [0.61, 0.45, 0.80, 1],
        [0.92, 0.26, 0.21, 1],
        [0.98, 0.55, 0.20, 1],
        [0.98, 0.74, 0.02, 1],
        [0.20, 0.66, 0.33, 1]
      ],
      aurora: [
        [0.16, 0.88, 0.62, 1],
        [0.15, 0.74, 0.98, 1],
        [0.46, 0.38, 0.98, 1],
        [0.86, 0.44, 0.98, 1]
      ],
      colorful: [
        [0.20, 0.82, 0.44, 1],
        [0.18, 0.58, 0.95, 1],
        [0.68, 0.34, 0.95, 1],
        [0.98, 0.34, 0.64, 1],
        [0.98, 0.62, 0.22, 1]
      ],
      neon: [
        [0.00, 0.84, 0.98, 1],
        [0.28, 0.40, 1.00, 1],
        [0.82, 0.20, 0.98, 1],
        [0.98, 0.20, 0.58, 1]
      ]
    };
    const BEAM_QUOTA_PALETTES = {
      ok: [[0.05, 0.58, 0.53, 0.45], [0.06, 0.73, 0.51, 1], [0.20, 0.83, 0.60, 1], [0.06, 0.73, 0.51, 0.45]],
      warning: [[0.85, 0.47, 0.02, 0.45], [0.96, 0.62, 0.04, 1], [0.98, 0.75, 0.14, 1], [0.96, 0.62, 0.04, 0.45]],
      critical: [[0.86, 0.15, 0.15, 0.45], [0.94, 0.27, 0.27, 1], [0.97, 0.44, 0.44, 1], [0.94, 0.27, 0.27, 0.45]]
    };
    const BEAM_VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';
    const BEAM_FRAG_SRC = `
      precision highp float;
      const float PI = 3.14159265359;
      uniform vec2 u_res;
      uniform float u_dpr;
      uniform vec2 u_size;
      uniform float u_pad;
      uniform float u_radius;
      uniform float u_phase;
      uniform float u_arc;
      uniform float u_glow;
      uniform float u_thickness;
      uniform float u_intensity;
      uniform float u_fade;
      uniform float u_dark;
      uniform vec4 u_colors[8];
      uniform int u_count;
      float sdRoundedBox(vec2 p, vec2 hs, float r) {
        vec2 q = abs(p) - (hs - r);
        return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
      }
      float perimeterParam(vec2 p, vec2 hs, float r) {
        vec2 ih = max(hs - r, vec2(0.0));
        float q = PI * r * 0.5;
        float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
        float baseBL = ih.y + q + 2.0 * ih.x;
        float baseL = baseBL + q;
        float baseTL = baseL + 2.0 * ih.y;
        float baseTR = baseTL + q + 2.0 * ih.x;
        vec2 ap = abs(p);
        float s;
        if (ap.x > ih.x && ap.y > ih.y) {
          vec2 v = ap - ih;
          float ang = atan(v.y, v.x);
          if (p.x >= 0.0 && p.y >= 0.0) s = ih.y + r * ang;
          else if (p.x < 0.0 && p.y >= 0.0) s = baseBL + r * (PI * 0.5 - ang);
          else if (p.x < 0.0) s = baseTL + r * ang;
          else s = baseTR + r * (PI * 0.5 - ang);
        } else if ((hs.x - ap.x) < (hs.y - ap.y)) {
          if (p.x >= 0.0) s = p.y >= 0.0 ? p.y : L + p.y;
          else s = baseL + (ih.y - p.y);
        } else {
          if (p.y >= 0.0) s = ih.y + q + (ih.x - p.x);
          else s = baseTL + q + (p.x + ih.x);
        }
        return fract(s / max(L, 0.001));
      }
      vec4 getColor(int idx) {
        if (idx <= 0) return u_colors[0];
        if (idx == 1) return u_colors[1];
        if (idx == 2) return u_colors[2];
        if (idx == 3) return u_colors[3];
        if (idx == 4) return u_colors[4];
        if (idx == 5) return u_colors[5];
        if (idx == 6) return u_colors[6];
        return u_colors[7];
      }
      vec4 samplePalette(float t) {
        if (u_count <= 1) return u_colors[0];
        float x = clamp(t, 0.0, 1.0) * float(u_count - 1);
        int i = int(floor(x));
        if (i > u_count - 2) i = u_count - 2;
        float f = x - float(i);
        return mix(getColor(i), getColor(i + 1), f);
      }
      vec2 boundaryPoint(float s, vec2 hs, float r) {
        vec2 ih = max(hs - r, vec2(0.0));
        float q = PI * r * 0.5;
        float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
        float rr = max(r, 0.001);
        s = s - L * floor(s / max(L, 0.001));
        float l = ih.y;
        if (s < l) return vec2(hs.x, s); s -= l;
        l = q; if (s < l) { float a = s / rr; return vec2(ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
        l = 2.0 * ih.x; if (s < l) return vec2(ih.x - s, hs.y); s -= l;
        l = q; if (s < l) { float a = PI * 0.5 + s / rr; return vec2(-ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
        l = 2.0 * ih.y; if (s < l) return vec2(-hs.x, ih.y - s); s -= l;
        l = q; if (s < l) { float a = PI + s / rr; return vec2(-ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
        l = 2.0 * ih.x; if (s < l) return vec2(-ih.x + s, -hs.y); s -= l;
        l = q; if (s < l) { float a = PI * 1.5 + s / rr; return vec2(ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
        return vec2(hs.x, -ih.y + s);
      }
      vec4 orbitGlowBlobs(vec2 p, float absSd, vec2 hs, float r, float sigmaBase) {
        vec2 ih = max(hs - r, vec2(0.0));
        float q = PI * r * 0.5;
        float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
        float delta = u_arc * L / 48.0;
        float sigmaN = max(sigmaBase, 0.5);
        float sigmaT = max(sigmaN, 0.72 * delta);
        if (absSd > 3.0 * sigmaN) return vec4(0.0);
        float inv2t2 = 0.5 / (sigmaT * sigmaT);
        float inv2n2 = 0.5 / (sigmaN * sigmaN);
        float norm = delta / (sigmaT * 2.50663);
        float start = 1.0 - u_arc;
        vec4 acc = vec4(0.0);
        float dn2 = absSd * absSd;
        for (int k = 0; k < 48; k++) {
          float t = (float(k) + 0.5) / 48.0;
          float sp = fract(start + t * u_arc + u_phase);
          vec2 pt = boundaryPoint(sp * L, hs, r);
          vec2 dv = p - pt;
          float d2 = dot(dv, dv);
          float dt2 = max(0.0, d2 - dn2);
          float g = exp(-(dt2 * inv2t2 + dn2 * inv2n2));
          if (g < 0.003) continue;
          float bell = pow(sin(PI * t), 1.6);
          vec4 c4 = samplePalette(t);
          float v = g * norm * bell * clamp(c4.a, 0.0, 1.0);
          acc += vec4(c4.rgb * v, v);
        }
        return acc;
      }
      void main() {
        if (u_fade <= 0.001) { gl_FragColor = vec4(0.0); return; }
        vec2 pos = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
        vec2 hs = u_size * 0.5;
        float r = min(u_radius, min(hs.x, hs.y));
        vec2 p = pos - (vec2(u_pad) + hs);
        float thickness = clamp(u_thickness, 0.25, 2.0);
        float sd = sdRoundedBox(p, hs, r);
        if (sd > u_pad) { gl_FragColor = vec4(0.0); return; }
        float distIn = max(0.0, -sd);
        float outsideFade = min(max(u_pad - 0.4, 0.5), 4.4 * thickness);
        float outsideMask = 1.0 - smoothstep(0.0, outsideFade, max(0.0, sd));
        float insideMask = smoothstep(min(u_pad, 2.4 * thickness), -0.4 * thickness, sd);
        vec4 acc = vec4(0.0);
        float aParam = perimeterParam(p, hs, r);
        float tt = (fract(aParam - u_phase) - (1.0 - u_arc)) / u_arc;
        if (tt >= 0.0) {
          float profile = pow(sin(PI * clamp(tt, 0.0, 1.0)), 1.2);
          float crispBoost = mix(1.12, 1.0, u_dark);
          float crispInner = 0.45 * thickness;
          float crispOuter = max(crispInner + 0.55, 2.05 * thickness);
          float crisp = crispBoost * (1.0 - smoothstep(crispInner, crispOuter, abs(sd))) * smoothstep(max(0.75, 2.1 * thickness), -0.2 * thickness, sd);
          float haloWt = mix(0.46, 0.62, u_dark);
          float halo = haloWt * exp(-distIn / max(u_glow * 0.14, 0.25)) * outsideMask;
          vec4 c4 = samplePalette(tt);
          float w = (crisp + halo) * profile * clamp(c4.a, 0.0, 1.0);
          acc += vec4(c4.rgb * w, w);
        }
        vec4 blobs = orbitGlowBlobs(p, abs(sd), hs, r, max(u_glow, 0.001) * 0.72);
        float blobGain = mix(0.32, 0.54, u_dark) * max(insideMask, 0.24 * outsideMask);
        acc += blobGain * blobs;
        float total = acc.a;
        if (total <= 0.0001) { gl_FragColor = vec4(0.0); return; }
        vec3 rgb = acc.rgb / total;
        float alpha = clamp(total * u_intensity * u_fade, 0.0, 1.0);
        gl_FragColor = vec4(rgb * alpha, alpha);
      }
    `;
    let cachedAccentProbe = null;
    let persistentAccentEl = null;
    function resolveAccentRgb() {
      try {
        const doc = document.documentElement;
        if (!doc || typeof document.createElement !== 'function') return [0.26, 0.52, 0.96];
        if (!cachedAccentProbe) {
          const canvas = document.createElement('canvas');
          canvas.width = 1; canvas.height = 1;
          cachedAccentProbe = canvas.getContext?.('2d', { willReadFrequently: true }) || null;
        }
        const readCanvasRgb = colorStr => {
          if (!cachedAccentProbe || !colorStr) return null;
          cachedAccentProbe.clearRect(0, 0, 1, 1);
          cachedAccentProbe.fillStyle = 'rgba(0,0,0,0)';
          cachedAccentProbe.fillStyle = colorStr;
          cachedAccentProbe.fillRect(0, 0, 1, 1);
          const d = cachedAccentProbe.getImageData(0, 0, 1, 1).data;
          return d[3] > 0 ? [d[0] / 255, d[1] / 255, d[2] / 255] : null;
        };
        for (const el of [document.body, doc]) {
          const rawPrimary = el && typeof getComputedStyle === 'function'
            ? (getComputedStyle(el)?.getPropertyValue?.('--primary') || '').trim()
            : '';
          const direct = readCanvasRgb(rawPrimary);
          if (direct) return direct;
        }
        if (!persistentAccentEl || persistentAccentEl.isConnected === false) {
          const probe = document.createElement('span');
          probe.setAttribute?.('data-agy-powertools-root', 'accent-probe');
          probe.setAttribute?.('aria-hidden', 'true');
          probe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;color:var(--primary,#4285F4);pointer-events:none;visibility:hidden';
          (document.head || document.body)?.append?.(probe);
          persistentAccentEl = probe;
        }
        const cssColor = typeof getComputedStyle === 'function' ? getComputedStyle(persistentAccentEl).color : '';
        const computed = readCanvasRgb(cssColor);
        if (computed) return computed;
      } catch {}
      return [0.26, 0.52, 0.96];
    }
    function resolveBeamColors(paletteKey, quotaTone) {
      if (paletteKey === 'waiting') {
        return BEAM_QUOTA_PALETTES.warning;
      }
      if (paletteKey === 'quota' && quotaTone && BEAM_QUOTA_PALETTES[quotaTone]) {
        return BEAM_QUOTA_PALETTES[quotaTone];
      }
      if (paletteKey === 'accent' || (paletteKey === 'quota' && !quotaTone)) {
        const [r, g, b] = resolveAccentRgb();
        const hi = [Math.min(1, r * 1.18 + 0.12), Math.min(1, g * 1.18 + 0.12), Math.min(1, b * 1.18 + 0.12)];
        return [[r, g, b, 0.32], [r, g, b, 1], [hi[0], hi[1], hi[2], 1], [r, g, b, 0.32]];
      }
      return BEAM_PALETTES[paletteKey] || BEAM_PALETTES.gemini;
    }
    function initBeamGl(canvas) {
      const gl = canvas.getContext?.('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false, preserveDrawingBuffer: false })
        || canvas.getContext?.('experimental-webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false });
      if (!gl) return null;
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
        return sh;
      };
      const vs = compile(gl.VERTEX_SHADER, BEAM_VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, BEAM_FRAG_SRC);
      if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); return null; }
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.useProgram(prog);
      const u = name => gl.getUniformLocation(prog, name);
      return {
        gl, prog, buf,
        loc: {
          res: u('u_res'), dpr: u('u_dpr'), size: u('u_size'), pad: u('u_pad'), radius: u('u_radius'),
          phase: u('u_phase'), arc: u('u_arc'), glow: u('u_glow'), thickness: u('u_thickness'), intensity: u('u_intensity'),
          fade: u('u_fade'), dark: u('u_dark'), colors: u('u_colors[0]'), count: u('u_count')
        }
      };
    }

    function isComposerBeamTargetVisible(el, inViewport = true) {
      if (document.hidden) return false;
      if (!el || el.isConnected === false || inViewport === false) return false;
      if (typeof el.checkVisibility === 'function') {
        try {
          if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        } catch {}
      }
      const rect = el.getBoundingClientRect?.();
      if (!rect || rect.width < 20 || rect.height < 20) return false;
      const vw = globalThis.innerWidth || document.documentElement?.clientWidth || 0;
      const vh = globalThis.innerHeight || document.documentElement?.clientHeight || 0;
      if (vw > 0 && vh > 0 && Number.isFinite(rect.top) && Number.isFinite(rect.left) && Number.isFinite(rect.bottom) && Number.isFinite(rect.right) && (rect.bottom <= 0 || rect.right <= 0 || rect.top >= vh || rect.left >= vw)) return false;
      return true;
    }

    function ComposerWorkingBeam({ frame, box, active, paletteKey, quotaTone, speedScale = 1, thicknessScale = 1 }) {
      const canvasRef = R.useRef(null);
      const [fallback, setFallback] = R.useState(false);
      const clampedSpeed = Math.max(0.25, Math.min(2, Number(speedScale) || 1));
      const clampedThickness = Math.max(0.25, Math.min(2, Number(thicknessScale) || 1));
      const canvasPad = Math.max(6, Math.ceil(4.4 * clampedThickness + 1.6));
      const animRef = R.useRef({
        phase: 0.62, fade: 0, lastTs: 0, raf: 0, timer: 0, cancelMotion: null, glState: null, glFailed: false,
        active: false, box: { w: 0, h: 0, r: 20 }, paletteKey: 'gemini', quotaTone: '', speedScale: 1, thicknessScale: 1, pad: 6
      });
      animRef.current.active = Boolean(active);
      animRef.current.box = box;
      animRef.current.paletteKey = paletteKey || 'gemini';
      animRef.current.quotaTone = quotaTone || '';
      animRef.current.speedScale = clampedSpeed;
      animRef.current.thicknessScale = clampedThickness;
      animRef.current.pad = canvasPad;

      R.useEffect(() => {
        const st = animRef.current;
        if (st.glFailed) return;
        const shouldRun = st.active || st.fade > 0.001;
        if (!shouldRun || st.box.w < 20 || st.box.h < 20) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const BLUR_FRAME_MS = 50;
        const targetEl = frame || canvas;
        let inViewport = true;
        const isVisible = () => isComposerBeamTargetVisible(targetEl, inViewport);
        const isFocused = () => document.hasFocus?.() !== false;
        const shouldRunNow = () => isVisible() && (isFocused() || !motion?.active);
        if (!st.glState) {
          st.glState = initBeamGl(canvas);
          if (!st.glState) { st.glFailed = true; setFallback(true); return; }
        }
        // Pause when element is hidden/offscreen or (when animationFps > 0) unfocused to avoid wasted WebGL/WindowServer compositing.
        // Keep 20fps blur throttling when animationFps === 0 so dual-monitor/built-in browser workflows keep working (#254).
        let scheduleGen = 0;
        const clearScheduled = () => {
          scheduleGen += 1;
          if (st.cancelMotion) { try { st.cancelMotion(); } catch {} st.cancelMotion = null; }
          if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
          if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
        };
        const clearCanvas = () => {
          const gl = st.glState?.gl;
          if (!gl || gl.isContextLost?.()) return;
          try {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          } catch {}
        };
        const scheduleNext = (visible = isVisible()) => {
          const focused = isFocused();
          const motionActive = Boolean(motion?.active);
          if (!visible || (!focused && motionActive) || !(st.active || st.fade > 0.001)) return;
          if (focused) {
            if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
            if (motionActive) {
              if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
              if (!st.cancelMotion) {
                const gen = scheduleGen;
                st.cancelMotion = motion.requestFrame(now => {
                  if (gen !== scheduleGen) return;
                  st.cancelMotion = null;
                  drawFrame(now);
                });
              }
              return;
            }
            if (st.cancelMotion) {
              scheduleGen += 1;
              try { st.cancelMotion(); } catch {}
              st.cancelMotion = null;
            }
            if (!st.raf) {
              const gen = scheduleGen;
              st.raf = requestAnimationFrame(now => {
                if (gen !== scheduleGen) return;
                st.raf = 0;
                drawFrame(now);
              });
            }
          } else {
            if (st.cancelMotion) {
              scheduleGen += 1;
              try { st.cancelMotion(); } catch {}
              st.cancelMotion = null;
            }
            if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
            if (!st.timer) {
              const gen = scheduleGen;
              st.timer = setTimeout(() => {
                if (gen !== scheduleGen) return;
                st.timer = 0;
                const vis = isVisible();
                if (!vis || (!isFocused() && Boolean(motion?.active)) || !(st.active || st.fade > 0.001)) {
                  pause(!vis);
                  return;
                }
                if (!st.raf) {
                  const rafGen = scheduleGen;
                  st.raf = requestAnimationFrame(now => {
                    if (rafGen !== scheduleGen) return;
                    st.raf = 0;
                    drawFrame(now);
                  });
                }
              }, BLUR_FRAME_MS);
            }
          }
        };
        const flat = new Float32Array(32);
        const followsAccent = st.paletteKey === 'accent' || (st.paletteKey === 'quota' && !st.quotaTone);
        let count = 0, paletteAt = -Infinity, lastDark, uploaded;
        const drawFrame = now => {
          const visible = isVisible();
          if (!visible || (!isFocused() && Boolean(motion?.active))) {
            pause(!visible);
            return;
          }
          const dt = st.lastTs ? Math.min(0.1, Math.max(0, (now - st.lastTs) / 1000)) : 0.016;
          st.lastTs = now;
          if (st.active) st.fade = Math.min(1, st.fade + dt / 0.32);
          else st.fade = Math.max(0, st.fade - dt / 0.55);
          st.phase = (st.phase + (dt * (st.speedScale || 1)) / 2.8) % 1;
          const glState = st.glState;
          if (!glState) return;
          const { gl, loc } = glState;
          if (gl.isContextLost?.()) {
            st.glState = null;
            st.glFailed = true;
            st.lastTs = 0;
            setFallback(true);
            return;
          }
          const pad = st.pad || 6;
          const thickness = st.thicknessScale || 1;
          const dpr = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
          const cssW = st.box.w + pad * 2, cssH = st.box.h + pad * 2;
          const pxW = Math.max(1, Math.round(cssW * dpr)), pxH = Math.max(1, Math.round(cssH * dpr));
          const resized = canvas.width !== pxW || canvas.height !== pxH;
          if (resized) {
            canvas.width = pxW;
            canvas.height = pxH;
            gl.viewport(0, 0, pxW, pxH);
          }
          if (st.fade <= 0.001) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            st.lastTs = 0;
            return;
          }
          const isDark = Boolean(document.documentElement?.classList?.contains('dark'));
          let paletteChanged = false;
          if (!count || lastDark !== isDark || (followsAccent && now - paletteAt >= 500)) {
            const colors = resolveBeamColors(st.paletteKey, st.quotaTone);
            const nextCount = Math.min(8, colors.length);
            paletteChanged = nextCount !== count;
            count = nextCount;
            for (let i = 0; i < count; i++) {
              for (let channel = 0; channel < 4; channel++) {
                const value = Math.fround(colors[i][channel] ?? 1);
                const index = i * 4 + channel;
                paletteChanged ||= flat[index] !== value;
                flat[index] = value;
              }
            }
            lastDark = isDark;
            paletteAt = now;
          }
          const easedFade = st.fade * st.fade * (3 - 2 * st.fade);
          gl.useProgram(glState.prog);
          const { w, h, r } = st.box;
          if (!uploaded || resized || uploaded.dpr !== dpr || uploaded.w !== w || uploaded.h !== h || uploaded.r !== r || uploaded.pad !== pad || uploaded.isDark !== isDark || uploaded.thickness !== thickness || paletteChanged) {
            gl.uniform2f(loc.res, pxW, pxH);
            gl.uniform1f(loc.dpr, dpr);
            gl.uniform2f(loc.size, w, h);
            gl.uniform1f(loc.pad, pad);
            gl.uniform1f(loc.radius, Math.max(4, Math.min(r, w / 2, h / 2)));
            gl.uniform1f(loc.arc, 0.34);
            gl.uniform1f(loc.glow, (isDark ? 12.5 : 9.0) * thickness);
            gl.uniform1f(loc.thickness, thickness);
            gl.uniform1f(loc.intensity, isDark ? 0.96 : 0.90);
            gl.uniform1f(loc.dark, isDark ? 1.0 : 0.0);
            gl.uniform4fv(loc.colors, flat);
            gl.uniform1i(loc.count, count);
            uploaded = { dpr, w, h, r, pad, isDark, thickness };
          }
          gl.uniform1f(loc.phase, st.phase);
          gl.uniform1f(loc.fade, easedFade);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          const keepGoing = st.active || st.fade > 0.001;
          if (keepGoing) scheduleNext(visible);
          else st.lastTs = 0;
        };
        const pause = (shouldClear = false) => {
          clearScheduled();
          st.lastTs = 0;
          if (shouldClear) clearCanvas();
        };
        const wake = () => {
          const visible = isVisible();
          if (!visible || (!isFocused() && Boolean(motion?.active))) {
            pause(!visible);
            return;
          }
          if (st.active || st.fade > 0.001) scheduleNext(visible);
        };
        st.wake = wake;
        const onContextLost = e => {
          e?.preventDefault?.();
          pause();
          st.glState = null;
          st.glFailed = true;
          setFallback(true);
        };
        let io = null;
        if (typeof IntersectionObserver === 'function' && targetEl) {
          io = new IntersectionObserver(entries => {
            const latest = entries[entries.length - 1];
            if (!latest) return;
            inViewport = Boolean(latest.isIntersecting);
            wake();
          }, { threshold: 0 });
          io.observe(targetEl);
        }
        wake();
        const win = globalThis.window || globalThis;
        canvas.addEventListener?.('webglcontextlost', onContextLost, false);
        document.addEventListener?.('visibilitychange', wake);
        win?.addEventListener?.('focus', wake);
        win?.addEventListener?.('blur', wake);
        win?.addEventListener?.('resize', wake);
        return () => {
          st.wake = null;
          pause();
          io?.disconnect?.();
          canvas.removeEventListener?.('webglcontextlost', onContextLost, false);
          document.removeEventListener?.('visibilitychange', wake);
          win?.removeEventListener?.('focus', wake);
          win?.removeEventListener?.('blur', wake);
          win?.removeEventListener?.('resize', wake);
        };
      }, [frame, active, box.w, box.h, box.r, paletteKey, quotaTone]);

      R.useEffect(() => {
        const st = animRef.current;
        const motionActive = Boolean(motion?.active);
        const modeChanged = st.lastMotionActive !== motionActive;
        st.lastMotionActive = motionActive;
        if (!st.glFailed && (st.active || st.fade > 0.001) && (modeChanged || (!st.raf && !st.cancelMotion && !st.timer))) {
          st.wake?.();
        }
      });

      R.useEffect(() => () => {
        const st = animRef.current;
        if (st.cancelMotion) { try { st.cancelMotion(); } catch {} st.cancelMotion = null; }
        if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
        if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
        if (st.glState) {
          try {
            const { gl, prog, buf } = st.glState;
            gl.deleteBuffer(buf);
            gl.deleteProgram(prog);
            gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
          } catch {}
          st.glState = null;
        }
      }, []);

      if (box.w < 20 || box.h < 20) return null;
      if (fallback) {
        const pad = Math.max(5, Math.ceil(3.5 * clampedThickness + 1.5)), inset = 0.5;
        const r = Math.max(4, Math.min(box.r, (box.w - inset * 2) / 2, (box.h - inset * 2) / 2));
        const left = pad + inset, top = pad + inset, right = pad + box.w - inset, bottom = pad + box.h - inset;
        const d = `M ${left + r} ${top} H ${right - r} A ${r} ${r} 0 0 1 ${right} ${top + r} V ${bottom - r} A ${r} ${r} 0 0 1 ${right - r} ${bottom} H ${left + r} A ${r} ${r} 0 0 1 ${left} ${bottom - r} V ${top + r} A ${r} ${r} 0 0 1 ${left + r} ${top} Z`;
        const cols = resolveBeamColors(paletteKey, quotaTone);
        const toHex = c => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
        const gradId = `agy-beam-fb-${paletteKey || 'gemini'}`;
        const svgStyle = {
          '--agy-beam-speed': String(clampedSpeed),
          ...(pad === 5 ? {} : {
            inset: `-${pad}px`,
            width: `calc(100% + ${pad * 2}px)`,
            height: `calc(100% + ${pad * 2}px)`
          })
        };
        return h('svg', {
          className: 'agy-beam-fallback-svg',
          'data-testid': 'agy-composer-working-beam',
          'data-active': active ? 'true' : 'false',
          'data-palette': paletteKey || 'gemini',
          'data-speed': String(Math.round(clampedSpeed * 100)),
          'data-thickness': String(Math.round(clampedThickness * 100)),
          style: svgStyle,
          viewBox: `0 0 ${(box.w + pad * 2).toFixed(1)} ${(box.h + pad * 2).toFixed(1)}`,
          preserveAspectRatio: 'none',
          fill: 'none',
          'aria-hidden': true
        },
          h('defs', null,
            h('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
              h('stop', { offset: '0%', stopColor: toHex(cols[0]) }),
              h('stop', { offset: '50%', stopColor: toHex(cols[Math.floor(cols.length / 2)]) }),
              h('stop', { offset: '100%', stopColor: toHex(cols[cols.length - 1]) }))),
          h('path', {
            className: 'agy-beam-fallback-arc',
            d, pathLength: 100, stroke: `url(#${gradId})`, strokeWidth: Number((2 * clampedThickness).toFixed(2)), strokeLinecap: 'round', strokeDasharray: '32 68'
          }));
      }
      const canvasStyle = canvasPad === 6 ? undefined : {
        inset: `-${canvasPad}px`,
        width: `calc(100% + ${canvasPad * 2}px)`,
        height: `calc(100% + ${canvasPad * 2}px)`
      };
      return h('canvas', {
        ref: canvasRef,
        className: 'agy-beam-canvas',
        'data-testid': 'agy-composer-working-beam',
        'data-active': active ? 'true' : 'false',
        'data-palette': paletteKey || 'gemini',
        'data-speed': String(Math.round(clampedSpeed * 100)),
        'data-thickness': String(Math.round(clampedThickness * 100)),
        ...(canvasStyle ? { style: canvasStyle } : {}),
        'aria-hidden': true
      });
    }

    function ComposerHalo({ frame, modelLabel, conversationId, running, allowExternalBeam = true }) {
      useRevision();
      const gradId = R.useId ? `agy-halo-${R.useId().replace(/[^a-zA-Z0-9_-]/g, '')}` : 'agy-halo-grad';
      const [box, setBox] = R.useState(() => ({ w: 0, h: 0, r: 20 }));
      R.useEffect(() => {
        if (!frame) return;
        const measure = () => {
          const rect = frame.getBoundingClientRect?.();
          if (frame.isConnected === false || !rect || rect.width < 20 || rect.height < 20) {
            setBox(prev => (prev.w === 0 && prev.h === 0 ? prev : { w: 0, h: 0, r: 20 }));
            return;
          }
          const radius = parseFloat(getComputedStyle(frame).borderRadius) || 20;
          setBox(prev => (Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5 && Math.abs(prev.r - radius) < 0.5)
            ? prev
            : { w: rect.width, h: rect.height, r: radius });
        };
        measure();
        if (typeof ResizeObserver === 'function') {
          const ro = new ResizeObserver(measure);
          ro.observe(frame);
          return () => ro.disconnect();
        }
      }, [frame]);
      const showQuota = Boolean(options.composerQuotaHalo);
      const showBeam = Boolean(options.composerWorkingBeam);
      if ((!showQuota && !showBeam) || box.w < 20 || box.h < 20) return null;
      const quotaInfo = (showQuota || options.composerWorkingBeamPalette === 'quota') ? resolveComposerQuota(modelLabel, options.composerQuotaHaloWindow) : null;
      const pct = quotaInfo ? Math.max(0, Math.min(100, quotaInfo.fraction * 100)) : null;
      const tone = pct == null ? '' : pct < 20 ? 'critical' : pct < 50 ? 'warning' : 'ok';
      const exec = conversationId ? adapter.executionState?.(conversationId) : null;
      const mainBeamActive = Boolean(showBeam && (
        beamPreview
        || (conversationId && exec?.conversationId === conversationId && isComposerBeamExecActive(exec))
        || (!exec && running)
      ));
      const activeExtWorkers = (showBeam && allowExternalBeam && options.externalSubagents && conversationId)
        ? getActiveExternalWorkersForConv(conversationId)
        : [];
      const extBeamActive = activeExtWorkers.length > 0;
      const extBeamWaiting = activeExtWorkers.some(isExternalWorkerWaiting);
      const beamActive = Boolean(mainBeamActive || extBeamActive);
      const effectiveBeamPalette = (!mainBeamActive && extBeamWaiting)
        ? 'waiting'
        : (options.composerWorkingBeamPalette || 'gemini');
      let quotaSvg = null;
      if (showQuota && quotaInfo) {
        const pad = 5;
        const w = box.w, hPx = box.h;
        const inset = 0.5;
        const r = Math.max(4, Math.min(box.r, (w - inset * 2) / 2, (hPx - inset * 2) / 2));
        const left = pad + inset, top = pad + inset, right = pad + w - inset, bottom = pad + hPx - inset;
        const openPath = `M ${left + r} ${top} H ${right - r} A ${r} ${r} 0 0 1 ${right} ${top + r} V ${bottom - r} A ${r} ${r} 0 0 1 ${right - r} ${bottom} H ${left + r} A ${r} ${r} 0 0 1 ${left} ${bottom - r} V ${top + r} A ${r} ${r} 0 0 1 ${left + r} ${top}`;
        const closedPath = `${openPath} Z`;
        const full = pct >= 99.8, empty = pct <= 0.4;
        const d = full || empty ? closedPath : openPath;
        const isMono = options.composerQuotaHaloTone === 'monochrome';
        const stops = tone === 'critical'
          ? ['#DC2626', '#EF4444', '#F87171']
          : tone === 'warning'
            ? ['#D97706', '#F59E0B', '#FBBF24']
            : ['#0D9488', '#10B981', '#34D399'];
        const glowStroke = isMono ? 'color-mix(in srgb, var(--foreground) 20%, transparent)' : `url(#${gradId})`;
        const arcStroke = isMono ? 'color-mix(in srgb, var(--foreground) 38%, transparent)' : `url(#${gradId})`;
        const dash = full ? undefined : empty ? '0.01 100' : `${pct.toFixed(2)} 100`;
        const dashOffset = full || empty ? undefined : -(100 - pct);
        quotaSvg = h('svg', {
          className: 'agy-quota-halo-svg',
          'data-testid': 'agy-composer-quota-halo',
          'data-tone': tone,
          'data-halo-tone': isMono ? 'monochrome' : 'semantic',
          'data-window': quotaInfo.window,
          'data-percent': String(Math.round(pct)),
          'data-dimmed': beamActive ? 'true' : undefined,
          viewBox: `0 0 ${(w + pad * 2).toFixed(1)} ${(hPx + pad * 2).toFixed(1)}`,
          preserveAspectRatio: 'none',
          fill: 'none',
          'aria-hidden': true
        },
          !isMono && h('defs', null,
            h('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
              h('stop', { offset: '0%', stopColor: stops[0] }),
              h('stop', { offset: '55%', stopColor: stops[1] }),
              h('stop', { offset: '100%', stopColor: stops[2] }))),
          !full && h('path', {
            className: 'agy-quota-halo-track',
            d: closedPath, fill: 'none', strokeWidth: 1.65
          }),
          !empty && h('path', {
            className: 'agy-quota-halo-glow',
            d, pathLength: 100, stroke: glowStroke, strokeWidth: 4.2, strokeLinecap: 'round', strokeDasharray: dash, strokeDashoffset: dashOffset
          }),
          h('path', {
            className: 'agy-quota-halo-stroke',
            d, pathLength: 100, stroke: arcStroke, strokeWidth: 1.65, strokeLinecap: 'round',
            strokeDasharray: empty ? '4 4' : dash,
            strokeDashoffset: dashOffset
          }));
      }
      const beamSpeed = Math.max(0.25, Math.min(2, (Number(options.composerWorkingBeamSpeed) || 100) / 100));
      const beamThickness = Math.max(0.25, Math.min(2, (Number(options.composerWorkingBeamThickness) || 100) / 100));
      return h(R.Fragment, null,
        quotaSvg,
        showBeam && h(ComposerWorkingBeam, { frame, box, active: beamActive, paletteKey: effectiveBeamPalette, quotaTone: tone, speedScale: beamSpeed, thicknessScale: beamThickness }));
    }

    function OverviewPinButton() {
      useRevision();
      if (!options.enabled || !hasOverviewEnhancement()) return null;
      const pinned = Boolean(options.pinOverview);
      const label = pinned
        ? uiText('取消固定概览面板', 'Unpin Overview panel')
        : uiText('固定概览面板（窄窗口不自动隐藏）', 'Pin Overview in narrow windows');
      return h('button', {
        type: 'button',
        className: 'agy-overview-pin-btn',
        'data-testid': 'agy-overview-pin-btn',
        'aria-pressed': pinned,
        'aria-label': label,
        'data-pt-tip': label,
        'data-pt-tip-place': 'left',
        style: pinned
          ? { color: 'var(--foreground)', background: 'transparent', opacity: 0.85 }
          : { color: 'var(--muted-foreground)', background: 'transparent', opacity: 0.55 },
        onClick: e => {
          e?.stopPropagation?.();
          void changeSettings({ pinOverview: !options.pinOverview });
        }
      }, h('svg', {
        viewBox: '0 0 24 24',
        fill: pinned ? 'currentColor' : 'none',
        stroke: 'currentColor',
        strokeWidth: pinned ? 1.2 : 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        style: { transform: pinned ? 'rotate(0deg)' : 'rotate(35deg)' },
        'aria-hidden': true
      },
      h('path', { d: 'M12 17v5' }),
      h('path', { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' })));
    }

    function isHorizontalSidebarRow(element) {
      const style = globalThis.getComputedStyle?.(element);
      if (style) return /^(inline-)?flex$/.test(style.display) && /^row(-reverse)?$/.test(style.flexDirection);
      const classes = typeof element.className === 'string' ? element.className.split(/\s+/) : [];
      return classes.includes('group/plugin-row') ||
        (classes.some(name => /^(inline-)?flex$/.test(name)) && !classes.some(name => /^flex-col(-reverse)?$/.test(name)));
    }

    function resolveBeforeAfterAnchor(parent, anchor) {
      const existingMgmtMount = roots.get('management-nav')?.mount || null;
      let cursor = anchor.nextSibling || null;
      while (cursor) {
        if (cursor === existingMgmtMount) return cursor;
        if (cursor.nodeType === 1
          && !cursor.dataset?.agyPowertoolsRoot
          && !cursor.matches?.('a[href]')
          && !cursor.querySelector?.('a[href]')
          && !(typeof cursor.getAttribute === 'function' && /^sidebar-/.test(cursor.getAttribute('data-testid') || ''))) {
          cursor = cursor.nextSibling || null;
          continue;
        }
        break;
      }
      return cursor || null;
    }

    function resolveSidebarNavTarget() {
      const selector = '[data-testid="sidebar-navigation-items"]';
      const customizations = document.querySelector('a[href="/customizations"]');
      const navContainer = customizations?.closest?.(selector) || document.querySelector(selector);
      for (let anchor = customizations; anchor?.parentElement && navContainer; anchor = anchor.parentElement) {
        if (anchor.parentElement === navContainer) {
          return { parent: navContainer, before: resolveBeforeAfterAnchor(navContainer, anchor), source: customizations };
        }
      }
      if (customizations?.parentElement) {
        let anchor = customizations;
        // The plugins row can appear before the sidebar navigation marker is added.
        let row = anchor.parentElement;
        while (row?.parentElement && row.parentElement !== document.body &&
          row.parentElement !== document.documentElement && isHorizontalSidebarRow(row)) {
          anchor = row;
          row = anchor.parentElement;
        }
        return { parent: anchor.parentElement, before: resolveBeforeAfterAnchor(anchor.parentElement, anchor), source: customizations };
      }
      return navContainer ? { parent: navContainer, before: null, source: navContainer } : null;
    }

    const overviewCardKinds = ['progress', 'overview-external-workers', 'overview-quota'];

    function shouldMoveOverviewCard(entry, parent, before) {
      if (entry.parent !== parent || entry.mount.parentElement !== parent) {
        entry.overviewOrderRepair = null;
        return true;
      }
      // Share the scroll host with native and companion content. Only the relative
      // order of our own cards matters, even for the last card in the group.
      if (!before) return false;
      for (let sibling = entry.mount.nextSibling; sibling; sibling = sibling.nextSibling) {
        if (sibling === before) return false;
      }
      // If another writer actively reorders our cards, yield until a later refresh.
      const now = Date.now();
      if (entry.overviewOrderRepair?.before === before && now - entry.overviewOrderRepair.at < 2000) return false;
      entry.overviewOrderRepair = { before, at: now };
      return true;
    }

    function renderRoot(key, parent, before, source, createElement, kind, sig) {
      let entry = roots.get(key);
      let created = false;
      if (!entry || !entry.mount.isConnected) {
        if (entry) { entry.root.unmount(); entry.mount.remove(); }
        const mount = document.createElement(['ext-aux-pane', 'composer-git', 'composer-ext-workers'].includes(kind) ? 'div' : 'span');
        mount.dataset.agyPowertoolsRoot = kind;
        if (kind === 'ext-aux-pane') mount.setAttribute?.('data-testid', 'agy-ext-aux-pane');
        mount.className = kind === 'outline' ? 'contents' : kind === 'ext-aux-pane' ? 'pt-ext-aux-root' : kind === 'ext-aux-tab' ? 'pt-ext-aux-tab-root' : kind === 'quota-halo' ? 'agy-quota-halo-root' : kind === 'composer-git' ? 'agy-composer-git-root' : kind === 'composer-ext-workers' ? 'agy-composer-ext-root' : kind === 'completion' ? 'block' : kind === 'subagent-badge' ? 'inline-flex items-center shrink-0 ml-auto' : kind === 'subagent-expand' ? 'inline-flex items-center shrink-0' : overviewCardKinds.includes(kind) ? 'block w-full shrink-0' : ['management','account-switcher','sidebar-running-group'].includes(kind) ? 'block w-full' : 'inline-flex items-center shrink-0';
        parent.insertBefore(mount, before || null);
        entry = { root: ReactDOM.createRoot(mount), mount, parent, source, kind, sig: undefined };
        roots.set(key, entry);
        created = true;
      } else if (overviewCardKinds.includes(kind) ? shouldMoveOverviewCard(entry, parent, before)
        : entry.parent !== parent || (before ? (before !== entry.mount && entry.mount.nextSibling !== before) : entry.mount.nextSibling !== null)) {
        parent.insertBefore(entry.mount, before || null);
        entry.parent = parent;
      }
      if (entry.source !== source) {
        entry.source = source;
        entry.sig = undefined;
      }
      if (!created && sig !== undefined && entry.sig === sig) return;
      entry.sig = sig;
      const tree=adapter.wrap(createElement(), source);
      entry.root.render(Boundary?h(Boundary,null,tree):tree);
    }

    function updateOverviewLimit() {
      const top = floatingOverview?.getBoundingClientRect?.().top;
      if (Number.isFinite(top)) {
        const value = `${Math.max(0, top)}px`;
        if (floatingOverview.style?.getPropertyValue?.('--pt-ov-top') !== value) {
          floatingOverview.style?.setProperty?.('--pt-ov-top', value);
        }
      }
    }

    function resolveOverviewHost(panel) {
      const marks = [];
      const mark = (node, attr) => marks.push([node, `data-agy-ov-${attr}`]);
      const customize = '[data-testid="overview-panel-customize-trigger"]';
      const row = '[data-testid^="overview-panel-row-"], [data-testid="subagent-group-collapsible"]';
      const handle = '[role="separator"], [data-testid*="sash"], [data-testid*="resize-handle"], [data-testid*="drag-handle"]';
      const trigger = panel?.querySelector?.(customize);
      const rows = [...(panel?.querySelectorAll?.(row) || [])];
      const computed = el => typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
      let contentHost = panel;
      let floating = null;
      if (panel) {
        // Use native overflow intent, not current scrollHeight, so a short list uses the same host.
        const isNativeScroll = node => !(trigger && node.contains?.(trigger)) && !node.querySelector?.(handle)
          && (/^(auto|scroll|overlay)$/.test(computed(node)?.overflowY || '')
            || /(?:^|\s)overflow(?:-y)?-(?:auto|scroll)(?:\s|$)/.test(node.className || ''));
        let toolbar = null;
        if (rows.length) {
          for (let node = rows[0].parentElement; node && node !== panel; node = node.parentElement) {
            if (rows.every(item => node.contains?.(item)) && isNativeScroll(node)) contentHost = node;
          }
        } else {
          const findBody = node => {
            if (node.matches?.(handle) || node.dataset?.agyPowertoolsRoot || node === trigger) return null;
            if (isNativeScroll(node)) return node;
            for (const child of node.children || []) {
              const body = findBody(child);
              if (body) return body;
            }
            return null;
          };
          for (const child of panel.children || []) {
            const body = findBody(child);
            if (body) { contentHost = body; break; }
          }
        }
        if (contentHost === panel) {
          mark(panel, 'scroll');
          for (let node = trigger?.parentElement; node && node !== panel; node = node.parentElement) {
            if (rows.some(item => node.contains?.(item)) || node.querySelector?.(`${row}, ${handle}`)) break;
            toolbar = node;
          }
          if (toolbar) mark(toolbar, 'toolbar');
        } else mark(contentHost, 'native-scroll');
        const overlayHost = panel.closest?.('[data-testid="overview-panel-host-overlay"]');
        const dockHost = panel.closest?.('[data-testid="overview-panel-host"]');
        const presentation = adapter.overview?.();
        if (overlayHost || presentation?.presentation === 'dropdown' || (!dockHost && presentation?.overlayOpen)) {
          mark(panel, 'floating');
          floating = panel;
        }
        for (let node = contentHost.parentElement; node && (panel.contains?.(node) ||
          (overlayHost || dockHost)?.contains?.(node)); node = node.parentElement) {
          const css = computed(node);
          if ((css?.display?.includes('flex') && css.flexDirection?.startsWith('column')) ||
              /(?:^|\s)flex-col(?:\s|$)/.test(node.className || '')) mark(node, 'flex');
        }
      }
      for (const [node, attr] of overviewLayoutMarks) {
        if (!marks.some(([next, name]) => next === node && name === attr)) node.removeAttribute?.(attr);
      }
      for (const [node, attr] of marks) if (!node.hasAttribute?.(attr)) node.setAttribute?.(attr, '');
      overviewLayoutMarks = marks;
      if (floatingOverview !== floating) floatingOverview?.style?.removeProperty?.('--pt-ov-top');
      floatingOverview = floating;
      updateOverviewLimit();
      return { panel, contentHost };
    }

    const SIDE_CONV_TAB_SEL = '[data-testid="side-question-tab-conversation"],[data-testid="subagent-tab-conversation"]';

    function sideConversationId(sideTab) {
      const attrId = sideTab.getAttribute?.('data-cascade-id')?.trim();
      if (attrId) return attrId;
      const card = sideTab.querySelector?.('.surface-composer-card');
      if (!card || card.closest?.(SIDE_CONV_TAB_SEL) !== sideTab) return '';
      return adapter.composerCascadeId?.(card, sideTab) || '';
    }

    function responseConversationId(response, sideTab, fallbackId) {
      if (sideTab) return sideConversationId(sideTab);
      return adapter.composerCascadeId?.(response) || fallbackId || currentId();
    }

    function turnFor(response, convData = state, sideTab = null) {
      const turns = convData?.turns;
      if (!Array.isArray(turns) || !turns.length) return null;
      let sawSteps = false;
      const boundary = sideTab && adapter.fiber(sideTab);
      for (let f = adapter.fiber(response); f; f = f.return) {
        if (sideTab && (f === boundary || f === boundary?.alternate || f.stateNode === sideTab)) break;
        const steps = f.memoizedProps?.container?.steps;
        if (Array.isArray(steps)) {
          sawSteps = true;
          const input = steps.find(s => s.step?.case === 'userInput');
          if (input) return turns.find(t => t.stepIndexStart === HU(input.metadata)) || null;
          const index = HU(steps.at(-1)?.metadata);
          const turn = turns.find(t => t.stepIndexStart <= index && t.stepIndexEnd >= index);
          if (turn) return turn;
        }
      }
      if (sideTab && !sawSteps) {
        const regularTurns = turns.filter(t => !t.isCompactionTurn);
        const sideResponses = [...(sideTab.querySelectorAll?.('[data-testid="agent-response"]') || [])];
        const idx = sideResponses.indexOf(response);
        if (idx >= 0 && regularTurns.length === sideResponses.length) return regularTurns[idx] || null;
      }
      return null;
    }

    const ACTION_EXCLUDED = '[data-testid="user-input-step"],[data-markdown-root],[data-agy-powertools-root],[data-agy-ext-root],.surface-composer-card';
    const ACTION_BOUNDARY = '[data-markdown-root],[data-testid="agent-response"],[data-testid="user-input-step"],[data-testid="worked-for-collapsible"]';
    function findResponseActionRow(response, scope, adapterRef = adapter, sideTab = null) {
      const allowed = el => {
        if (!el || el.closest?.(ACTION_EXCLUDED) || (sideTab && el.closest?.(SIDE_CONV_TAB_SEL) !== sideTab)) return false;
        const owner = el.closest?.('[data-testid="agent-response"]');
        return !owner || owner === response;
      };
      const rank = (v, icons) => {
        const s = String(v || '').trim();
        if (!s) return 0;
        if (/^(?:Bad response|Good response|无帮助|有帮助|無幫助|有幫助)$/i.test(s) || (icons && /^(?:thumb_down|thumb_up)$/i.test(s))) return 2;
        return (/^(?:Copy|复制|複製)$/i.test(s) || (icons && /^content_copy$/i.test(s))) ? 1 : 0;
      };
      const attrRank = b => Math.max(...['aria-label', 'data-agy-original-aria-label', 'title', 'data-agy-original-title'].map(a => rank(b.getAttribute?.(a))));
      const fallbackRank = b => {
        const p = b.parentElement;
        const tipId = b.getAttribute?.('data-tooltip-id') || (p?.getAttribute?.('data-tooltip-id') && p.querySelectorAll?.('button,[role="button"]').length === 1 ? p.getAttribute('data-tooltip-id') : '');
        let best = Math.max(rank(tipId && document.getElementById?.(tipId)?.textContent), rank(b.getAttribute?.('data-tooltip-content')), rank(b.textContent, 1), ...[...(b.querySelectorAll?.('span,i') || [])].map(n => rank(n.textContent, 1)));
        if (best === 2) return 2;
        const root = adapterRef?.fiber?.(b) || b?.[Object.keys(b).find(k => k.startsWith('__reactFiber$'))];
        for (let f = root, i = 0; f && i < 4 && best < 2; f = f.return, i++) {
          const m = f.memoizedProps;
          best = Math.max(best, rank(m?.tooltip), rank(m?.['aria-label']), rank(m?.title), rank(m?.name, 1));
        }
        for (let stack = root?.child ? [[root.child, 0]] : [], n = 0; stack.length && n < 16 && best < 2; n++) {
          const [f, d] = stack.pop();
          best = Math.max(best, rank(f.memoizedProps?.name, 1), rank(f.memoizedProps?.tooltip));
          if (d < 3 && f.child) stack.push([f.child, d + 1]);
          if (f.sibling) stack.push([f.sibling, d]);
        }
        return best;
      };
      const unwrapRow = btn => {
        const count = el => [...(el?.querySelectorAll?.('button,[role="button"]') || [])].filter(b => !b.closest?.('[data-agy-powertools-root],[data-agy-ext-root]')).length;
        for (let cur = btn.parentElement || null, i = 0; i < 3 && cur?.parentElement && count(cur) === 1; i++) {
          const outer = cur.parentElement;
          if (cur === sideTab || outer === document.body || outer === document.documentElement || outer.matches?.(ACTION_BOUNDARY) || outer.querySelector?.(ACTION_BOUNDARY)) break;
          const n = count(outer);
          if (n >= 2) return outer;
          if (n === 1) cur = outer; else break;
        }
        return btn.parentElement || null;
      };
      const isTurnBox = el => Boolean(el && (!sideTab || el.closest?.(SIDE_CONV_TAB_SEL) === sideTab) && el !== document.body && el !== document.documentElement
        && !el.matches?.('[data-testid="conversation-view"],.surface-composer-card')
        && !el.querySelector?.('[data-testid="agent-input-box"],.surface-composer-card,[data-testid="model-selector-trigger"]'));
      const validScope = isTurnBox(scope) && (scope.querySelectorAll?.('[data-testid="agent-response"]').length ?? 1) <= 1 ? scope : null;
      const containers = validScope ? [validScope] : [];
      for (let el = response?.parentElement; isTurnBox(el) && el.querySelectorAll?.('[data-testid="agent-response"]').length === 1; el = el.parentElement) {
        if (el !== validScope) containers.push(el);
      }
      if (!containers.length && response) containers.push(response);
      let attrCopy = null, fbCopy = null;
      for (const box of containers) {
        for (const s of ['[aria-label="Bad response"]', '[aria-label="Good response"]']) { const hit = box.querySelector?.(s); if (allowed(hit)) return unwrapRow(hit); }
        const btns = [...(box.querySelectorAll?.('button,[role="button"]') || [])].filter(allowed);
        for (const b of btns) { const r = attrRank(b); if (r === 2) return unwrapRow(b); if (r === 1 && !attrCopy) attrCopy = b; }
        for (const b of btns) { const r = fallbackRank(b); if (r === 2) return unwrapRow(b); if (r === 1 && !fbCopy) fbCopy = b; }
      }
      return (attrCopy || fbCopy) ? unwrapRow(attrCopy || fbCopy) : null;
    }

    let recoveryStatus = null;
    let mountedPath;
    function mount(dirty) {
      if (disposed || adapter.isAutoCommitConversation?.(currentId())) return;
      if (dirty && options.enabled && mountedPath === location.pathname && mountedConversationId === currentId()) {
        if (dirty.sidebar) sidebarMonitor?.sync?.();
        if (dirty.responses.size) {
          for (const [key, entry] of roots) {
            if (entry.mount.isConnected && entry.source.isConnected) continue;
            entry.root.unmount(); entry.mount.remove(); roots.delete(key);
          }
          const data = state?.conversationId === currentId() ? state : null;
          syncResponses(data, dirty.responses);
          fixSingleTildeInScope(document);
        }
        return;
      }
      mountedPath = location.pathname;
      syncViewportBounds();
      syncLocalHtmlPreview();
      fixSingleTildeInScope(document);
      motion?.sync(options.enabled, options.animationFps);
      void syncCustomFont();
      if(adapter.pendingEdit?.element&&adapter.pendingEdit.element.isConnected===false)adapter.suspendEdit?.();
      const activeId = currentId();
      if(mountedConversationId!==activeId){
        const switchingFromChat = Boolean(mountedConversationId && activeId);
        if (mountedConversationId) conversationCollapseController?.reset?.();
        clearResumeEditTimer();
        clearOutlineGraceTimer();
        if(adapter.pendingEdit&&adapter.pendingEdit.cascadeId!==activeId)adapter.suspendEdit?.();
        mountedConversationId=activeId;
        if(switchingFromChat){
          outlineReadyAt = Date.now() + 220;
          const prevView = document.querySelector('[data-testid="conversation-view"]');
          if(prevView){
            const prevOutline = roots.get(prevView);
            if(prevOutline?.kind==='outline'){ prevOutline.root.unmount(); prevOutline.mount.remove(); roots.delete(prevView); }
          }
          outlineGraceTimer = setTimeout(() => {
            outlineGraceTimer = null;
            if (!disposed) scheduleMount(0);
          }, 230);
        } else {
          outlineReadyAt = 0;
        }
        if(activeId&&stateCache.has(activeId)){state=stateCache.get(activeId);lastId=activeId;}
        emit();
        if(activeId&&state?.conversationId!==activeId)void refresh();
      }
      adapter.retryComposerRecoveries?.();
      if(options.enabled&&options.messageEdit&&activeId&&!adapter.isMessageEditBusy?.(activeId)&&!adapter.pendingEdit&&adapter.getSuspendedEdit?.(activeId)&&resumeEditTargetId!==activeId){
        const suspended=adapter.getSuspendedEdit(activeId);
        const matchEl=[...document.querySelectorAll('[data-testid="user-input-step"]')].find(el=>{
          const msg=adapter.userMessage?.(el);
          return msg&&msg.cascadeId===activeId&&typeof HU==='function'&&HU(msg.metadata)===suspended.stepIndex;
        });
        if(matchEl&&matchEl.closest?.('[data-testid="conversation-view"]')?.querySelector?.('[data-testid="agent-input-box"]')){
          resumeEditTargetId=activeId;
          resumeEditTimer=setTimeout(()=>{
            resumeEditTimer=null;
            resumeEditTargetId='';
            if(disposed||!options.enabled||!options.messageEdit||currentId()!==activeId||adapter.pendingEdit||!matchEl.isConnected)return;
            adapter.resumeEdit?.(matchEl);
          },40);
        }
      }
      const switcherActive = Boolean(options.enabled && options.multiAccount && options.accountSwitcher);
      const quickPanelActive = Boolean(options.enabled && options.titlebarQuickPanel);
      if (!options.enabled || !options.composerWorkingBeam) beamPreview = false;
      if (!options.enabled || (!options.sidebarRunningBeam && !options.sidebarRunningGroup)) sidebarBeamPreview = false;
      const bubbleActive = Boolean(options.enabled && options.userBubbleTint);
      const bubbleTint = bubbleActive
        ? (options.userBubblePreset === 'custom'
          ? (/^#[0-9a-fA-F]{6}$/.test(options.userBubbleColor || '') ? options.userBubbleColor : '#2F75C3')
          : (userBubblePresets[options.userBubblePreset] || 'var(--primary)'))
        : '';
      const bubbleStrength = bubbleActive && Number.isInteger(options.userBubbleStrength) && options.userBubbleStrength >= 10 && options.userBubbleStrength <= 100 ? options.userBubbleStrength : 20;
      const bubbleFg = bubbleActive ? bubbleFgFor(bubbleTint, bubbleStrength) : '';
      const sbBeamStyle = options.enabled && options.sidebarRunningBeam
        ? (['sweep', 'pulse-inner', 'pulse-outside'].includes(options.sidebarRunningBeamStyle) ? options.sidebarRunningBeamStyle : 'sweep')
        : '';
      const sbBeamSpeed = options.enabled && options.sidebarRunningBeam
        ? String(Math.max(0.25, Math.min(2, (Number(options.sidebarRunningBeamSpeed) || 100) / 100)))
        : '';
      const pinOverviewActive = Boolean(options.enabled && options.pinOverview);
      const hideVoiceActive = Boolean(options.enabled && options.composerHideVoiceButton);
      const hideLocalMachineActive = Boolean(options.enabled && options.sidebarHideLocalMachine);
      const docStyleKey = `${options.enabled && options.compact ? 1 : 0}|${options.enabled && options.keepTurnOutline ? 1 : 0}|${pinOverviewActive ? 1 : 0}|${hideVoiceActive ? 1 : 0}|${hideLocalMachineActive ? 1 : 0}|${switcherActive ? 1 : 0}|${bubbleActive ? 1 : 0}|${bubbleTint}|${bubbleStrength}|${bubbleFg}|${sbBeamStyle}|${sbBeamSpeed}`;
      if (docStyleKey !== lastDocStyleKey) {
        lastDocStyleKey = docStyleKey;
        document.documentElement.toggleAttribute('data-agy-compact', options.enabled&&options.compact);
        document.documentElement.toggleAttribute('data-agy-keep-outline', options.enabled&&options.keepTurnOutline);
        document.documentElement.toggleAttribute('data-agy-pin-overview', pinOverviewActive);
        document.documentElement.toggleAttribute('data-agy-hide-voice', hideVoiceActive);
        document.documentElement.toggleAttribute('data-agy-hide-local-machine', hideLocalMachineActive);
        document.documentElement.toggleAttribute('data-agy-account-switcher', switcherActive);
        document.documentElement.toggleAttribute('data-agy-user-bubble', bubbleActive);
        if (sbBeamStyle) document.documentElement.setAttribute?.('data-agy-sb-style', sbBeamStyle);
        else document.documentElement.removeAttribute?.('data-agy-sb-style');
        if (sbBeamSpeed) document.documentElement.style?.setProperty?.('--agy-sb-beam-speed', sbBeamSpeed);
        else document.documentElement.style?.removeProperty?.('--agy-sb-beam-speed');
        if (bubbleActive) {
          document.documentElement.style?.setProperty?.('--agy-bubble-tint', bubbleTint);
          document.documentElement.style?.setProperty?.('--agy-bubble-bg', `${bubbleStrength}%`);
          document.documentElement.style?.setProperty?.('--agy-bubble-border', `${Math.min(100, bubbleStrength + 16)}%`);
          document.documentElement.toggleAttribute('data-agy-bubble-fg', Boolean(bubbleFg));
          if (bubbleFg) document.documentElement.style?.setProperty?.('--agy-bubble-fg', bubbleFg);
          else document.documentElement.style?.removeProperty?.('--agy-bubble-fg');
        } else {
          document.documentElement.removeAttribute?.('data-agy-bubble-fg');
          document.documentElement.style?.removeProperty?.('--agy-bubble-tint');
          document.documentElement.style?.removeProperty?.('--agy-bubble-bg');
          document.documentElement.style?.removeProperty?.('--agy-bubble-border');
          document.documentElement.style?.removeProperty?.('--agy-bubble-fg');
        }
      }
      followOverview();
      syncOverviewPin();
      localizer?.apply(options.enabled&&options.localizeHostUi!==false?options.language:'en',options.enabled&&options.localizeHostUi!==false);
      if (!options.externalSubagents) {
        auxSubagentByConv.clear();
        externalWorkersByConv.clear();
        lastAuxConvId = '';
        auxConvSwitchSeq++;
        clearActiveAuxState({ unmount: true });
      } else {
        // Scope docked external subagent state per main conversation:
        // hide previous conversation's subagent immediately on switch, switch/restore target conversation's subagents cleanly.
        if (syncAuxSubagentForConversation(currentId())) {
          Promise.resolve().then(() => { if (!disposed) emit(); });
        }
      }
      for (const [key, entry] of roots) if (!entry.mount.isConnected || !entry.source.isConnected || (entry.kind === 'ring' && !wantsComposerRing()) || (entry.kind === 'overview-pin' && !hasOverviewEnhancement()) || (entry.kind === 'completion' && !options.timing) || (entry.kind === 'response-actions' && !options.responseBranch) || (entry.kind === 'turn-meta' && !options.turnMeta) || (entry.kind === 'message-edit' && !options.messageEdit) || (entry.kind === 'progress' && !options.progress) || (entry.kind === 'overview-quota' && !options.overviewQuota) || (entry.kind === 'overview-external-workers' && !options.externalSubagents) || ((entry.kind === 'ext-aux-pane' || entry.kind === 'ext-aux-tab') && (!options.externalSubagents || !activeAuxSubagentId || location.pathname === '/powertools')) || (entry.kind === 'quota-halo' && !options.composerQuotaHalo && !options.composerWorkingBeam) || (entry.kind === 'composer-git' && (!options.composerGitBar || isRemoteSshWindow())) || (entry.kind === 'composer-ext-workers' && !options.externalSubagents) || (entry.kind === 'subagent-badge' && !options.subagentTelemetry) || (entry.kind === 'subagent-expand' && (!options.subagentTelemetry || !entry.source.querySelector?.('[data-testid="subagent-node-detail"] [data-testid="subagent-expand"]'))) || (entry.kind === 'subagent-composer' && (!options.subagentTelemetry || entry.source.querySelector?.('[data-testid="model-selector-trigger"]') || (entry.subId && adapter.composerCascadeId?.(entry.source) !== entry.subId))) || (entry.kind === 'outline' && !options.keepTurnOutline) || (entry.kind === 'account-switcher' && !switcherActive) || (entry.kind === 'titlebar-quick' && !quickPanelActive) || (entry.kind === 'sidebar-running-group' && !options.sidebarRunningGroup)) {
        if (entry.kind === 'subagent-expand') {
          entry.source?.removeAttribute?.('data-agy-subagent-expand-proxied');
          proxiedSubagentNodes.delete(entry.source);
        }
        if (entry.kind === 'ext-aux-pane' || entry.kind === 'ext-aux-tab') clearAuxPaneHostLayout();
        entry.root.unmount(); entry.mount.remove(); roots.delete(key);
      }
      for (const [label, record] of changedLabels) {
        if (!label.isConnected || (record.response && !record.response.isConnected)) {
          restoreLabel(label, record);
          responseDoneCache.delete(record.response);
        }
      }
      if (!options.timing) restoreLabels();
      if (!options.enabled || !options.subagentTelemetry) clearSubagentRowDecorations();
      if (!options.enabled || !options.keepTurnOutline) clearOutlineAttrObserver();
      if(!options.enabled){
        restoreLabels();
        clearAuxPaneHostLayout();
        resolveOverviewHost(null);
        for(const [key,entry]of roots)if(entry.kind!=='management'){entry.root.unmount();entry.mount.remove();roots.delete(key);}
      }
      sidebarMonitor?.sync?.();
      conversationCollapseController?.sync?.();
      syncBetaAi();
      const navTarget = resolveSidebarNavTarget();
      if (!panels && (location.pathname === '/powertools' || navTarget || options.enabled)) {
        if (location.pathname === '/powertools') {
          if (!panelsLoadPromise) void ensurePanelsLoaded();
        } else if (Date.now() >= panelsLoadRetryAfter) {
          if (navTarget) {
            if (!panelsLoadPromise) void ensurePanelsLoaded();
          } else if (!panelsLoadPromise && !panelsLoadScheduled) {
            panelsLoadScheduled = true;
            const triggerPanelsLoad = () => {
              panelsLoadScheduled = false;
              if (!disposed && !panels && Date.now() >= panelsLoadRetryAfter) void ensurePanelsLoaded();
            };
            setTimeout(triggerPanelsLoad, 0);
          }
        }
      }
      if (!pageInstalled && panels) pageInstalled = adapter.installPage(Boundary?()=>h(Boundary,{page:true},h(panels.Page)):panels.Page);
      if (navTarget && panels) renderRoot('management-nav', navTarget.parent, navTarget.before, navTarget.source, ()=>h(SidebarEntry,{source:navTarget.source,container:navTarget.parent}), 'management', location.pathname);
      if(!options.enabled)return;
      const mgmtMount = roots.get('management-nav')?.mount;
      const runningParent = mgmtMount?.parentElement || navTarget?.parent;
      const runningBefore = mgmtMount?.isConnected ? mgmtMount.nextSibling : navTarget?.before;
      const runningSource = navTarget?.source;
      if (sidebarMonitor && options.sidebarRunningGroup && runningParent && runningSource) {
        renderRoot('sidebar-running-group', runningParent, runningBefore, runningSource, ()=>h(sidebarMonitor.RunningGroup), 'sidebar-running-group', 'mounted');
      } else {
        const staleRunning = roots.get('sidebar-running-group');
        if (staleRunning) { staleRunning.root.unmount(); staleRunning.mount.remove(); roots.delete('sidebar-running-group'); }
      }
      adapter.ensureRequestHook?.();
      const settingsBtn = document.querySelector('[data-testid="settings-button"]');
      if (settingsBtn?.parentElement && panels?.AccountSwitcher && switcherActive) {
        renderRoot(settingsBtn, settingsBtn.parentElement, settingsBtn, settingsBtn, ()=>h(panels.AccountSwitcher), 'account-switcher', 'mounted');
      }
      const authScreen = options.multiAccount && panels?.PreviousAccountRecovery && !isRemoteSshWindow() &&
        isAuthScreenRoute() &&
        !String(adapter.capabilities?.()?.email || '').trim();
      if (!authScreen) recoveryStatus = null;
      else if (!recoveryStatus) {
        const status = recoveryStatus = { account: null };
        void request('accounts.previousWorking').then(result => {
          if (disposed || recoveryStatus !== status) return;
          status.account = result?.account;
          mount();
        }).catch(() => {});
      }
      const previousAccount = recoveryStatus?.account;
      if (previousAccount && document.body) {
        renderRoot('previous-account', document.body, null, document.body,
          () => h(panels.PreviousAccountRecovery, { account: previousAccount }), 'previous-account', previousAccount.id);
      } else {
        const stale = roots.get('previous-account');
        if (stale) { stale.root.unmount(); stale.mount.remove(); roots.delete('previous-account'); }
      }
      const titlebarAnchor = document.querySelector('[data-testid="titlebar-more-actions"]')
        || document.querySelector('[data-testid="toggle-overview-panel"]')
        || document.querySelector('[data-testid="toggle-aux-sidebar"]');
      if (titlebarAnchor?.parentElement && panels?.QuickPopover && quickPanelActive) {
        renderRoot('titlebar-quick', titlebarAnchor.parentElement, titlebarAnchor, titlebarAnchor, ()=>h(panels.QuickPopover), 'titlebar-quick', 'mounted');
      } else {
        const staleQuick = roots.get('titlebar-quick');
        if (staleQuick) { staleQuick.root.unmount(); staleQuick.mount.remove(); roots.delete('titlebar-quick'); }
      }
      const overviewHostPanel = document.querySelector('[data-testid="overview-panel"]');
      const overviewCustomizeTrigger = overviewHostPanel?.querySelector?.('[data-testid="overview-panel-customize-trigger"]') || null;
      if (overviewHostPanel && overviewCustomizeTrigger?.parentElement && hasOverviewEnhancement()) {
        const pinSig = `${options.pinOverview ? 1 : 0}|${options.language || ''}`;
        renderRoot('overview-pin', overviewCustomizeTrigger.parentElement, overviewCustomizeTrigger, overviewCustomizeTrigger, ()=>h(OverviewPinButton), 'overview-pin', pinSig);
      } else {
        const stalePin = roots.get('overview-pin');
        if (stalePin) { stalePin.root.unmount(); stalePin.mount.remove(); roots.delete('overview-pin'); }
      }
      const shouldDockAux = Boolean(options.enabled && options.externalSubagents && activeAuxSubagentId && location.pathname !== '/powertools' && (panels?.DockedSubagentPane || panels?.SubagentWorkspaceView));
      if (shouldDockAux) {
        const auxSplit = document.querySelector('[data-testid="aux-pane-split"]');
        const chrome = auxSplit ? findNativeAuxPaneChrome(auxSplit) : { nativeAux: null, nativeAuxOpen: false, tabBar: null, tabStrip: null, auxBody: null };
        if (auxSawNativeOpen && auxSplit && chrome.nativeAux && !chrome.nativeAuxOpen) {
          // User closed Antigravity's native auxiliary pane -> cleanly close our external subagent state and remember manual close for this conversation
          const closingConv = auxSubagentConvId || currentId();
          if (closingConv) {
            rememberAuxSubagentForConv(closingConv, {
              sessionId: '',
              selected: false,
              role: '',
              status: 'completed',
              closedByUser: true
            });
          }
          clearActiveAuxState({ unmount: true });
        } else if (chrome.nativeAuxOpen && chrome.tabStrip && chrome.auxBody && panels?.AuxSubagentTab) {
          // Native Aux-Pane Tab Integration: mount our tab pill right inside Antigravity's native tab bar
          // and mount our subagent workspace cleanly inside the native aux-pane body (zero overflow!)
          auxSawNativeOpen = true;
          if (auxPaneHostEl) {
            auxPaneHostEl.removeAttribute?.('data-agy-ext-aux-open');
            auxPaneHostEl.style?.removeProperty?.('--pt-ext-aux-w');
            auxPaneHostEl = null;
          }
          attachAuxTabListeners(chrome.tabBar, chrome.tabStrip);
          const occlusionAction = auxSubagentSelected ? resolveAuxBrowserOcclusion(chrome, auxSplit) : (auxBrowserActivationMode = '', 'ok');
          if (occlusionAction !== 'fullscreen' && activeAuxSubagentId && location.pathname !== '/powertools') {
            const latestChrome = auxSplit ? findNativeAuxPaneChrome(auxSplit) : chrome;
            const activeTabBar = latestChrome?.tabBar || chrome.tabBar;
            const activeTabStrip = latestChrome?.tabStrip || chrome.tabStrip;
            const activeAuxBody = latestChrome?.auxBody || chrome.auxBody;
            const activeNativeAux = latestChrome?.nativeAux || chrome.nativeAux;
            if (activeTabBar !== chrome.tabBar || activeTabStrip !== chrome.tabStrip) {
              attachAuxTabListeners(activeTabBar, activeTabStrip);
            }
            const tabSig = `${activeAuxSubagentId}|${auxSubagentSelected ? 1 : 0}|${auxSubagentRole}|${auxSubagentStatus}|${auxSubagentConvId}|${options.language || ''}`;
            renderRoot('ext-aux-tab', activeTabStrip, null, activeTabStrip, ()=>h(panels.AuxSubagentTab, { sessionId: activeAuxSubagentId }), 'ext-aux-tab', tabSig);
            if (auxSubagentSelected) {
              if (auxBodyHostEl && auxBodyHostEl !== activeAuxBody) auxBodyHostEl.removeAttribute?.('data-agy-ext-aux-body');
              auxBodyHostEl = activeAuxBody;
              activeAuxBody.setAttribute?.('data-agy-ext-aux-body', '1');
              activeTabStrip.setAttribute?.('data-agy-ext-tab-active', '1');
              const PaneComp = panels.DockedSubagentPane || panels.SubagentWorkspaceView;
              const dockConvId = auxSubagentConvId || currentId();
              renderRoot('ext-aux-pane', activeAuxBody, null, activeAuxBody, ()=>h(PaneComp, { initialSessionId: activeAuxSubagentId, conversationId: dockConvId, mode: 'docked', embedded: true, nativeTab: true }), 'ext-aux-pane', `native-tab|${activeAuxSubagentId}|${dockConvId}`);
              const mountedAux = roots.get('ext-aux-pane');
              if (mountedAux?.mount) {
                if (mountedAux.mount.dataset) mountedAux.mount.dataset.auxMode = 'native-tab';
                mountedAux.mount.setAttribute?.('data-aux-mode', 'native-tab');
                if (mountedAux.mount.style) {
                  mountedAux.mount.style.flex = '';
                  mountedAux.mount.style.width = '';
                }
              }
            } else {
              unmountAuxSubagentBodyOnly();
            }
            if (typeof globalThis.ResizeObserver === 'function' && !auxPaneResizeObserver && activeNativeAux) {
              try {
                auxPaneResizeObserver = new globalThis.ResizeObserver(() => {
                  if (disposed || !activeAuxSubagentId) return;
                  const latest = findNativeAuxPaneChrome(auxSplit);
                  if (auxSawNativeOpen && latest.nativeAux && !latest.nativeAuxOpen) {
                    closeExternalSubagent({ skipNativeToggle: true });
                  }
                });
                auxPaneResizeObserver.observe(activeNativeAux);
              } catch {
                auxPaneResizeObserver = null;
              }
            }
          }
        } else if (auxOpenedNativePane && auxSplit && chrome.nativeAux && !chrome.nativeAuxOpen) {
          // Wait briefly for Antigravity's native aux pane open animation (~140ms) before falling back
          if (!auxOpenRetryTimer) {
            auxOpenRetryTimer = setTimeout(() => {
              auxOpenRetryTimer = null;
              if (disposed || !activeAuxSubagentId) return;
              const check = findNativeAuxPaneChrome(document.querySelector('[data-testid="aux-pane-split"]'));
              if (!check.nativeAuxOpen) auxOpenedNativePane = false;
              mount();
              emit();
            }, 140);
          }
        } else {
          // Fallback split/overlay host (used in minimal DOM environments or unit tests without native aux tab bar)
          auxBrowserActivationMode = '';
          const auxHost = auxSplit || document.querySelector('[data-testid="conversation-view"]')?.parentElement || document.querySelector('main') || document.body;
          if (auxHost) {
            const PaneComp = panels.DockedSubagentPane || panels.SubagentWorkspaceView;
            const dockConvId = auxSubagentConvId || currentId();
            renderRoot('ext-aux-pane', auxHost, null, auxHost, ()=>h(PaneComp, { initialSessionId: activeAuxSubagentId, conversationId: dockConvId, mode: 'docked', embedded: true }), 'ext-aux-pane', `${activeAuxSubagentId}|${dockConvId}`);
            const mountedAux = roots.get('ext-aux-pane');
            if (mountedAux?.mount) applyAuxPaneLayout(auxHost, mountedAux.mount, Boolean(auxSplit));
          }
        }
      } else {
        unmountAuxSubagentPane();
      }
      scanNativeOfficeFileView();
      const data = state?.conversationId === currentId() ? state : null;
      const composerRingSig = (d, quotaItems) => {
        const tone = options.composerIndicatorTone === 'muted' ? 'muted' : 'semantic';
        const compact = options.composerIndicatorCompact ? 1 : 0;
        const quotaWin = options.composerQuotaWindow || 'auto';
        const qList = Array.isArray(quotaItems) ? quotaItems : (quotaItems ? [quotaItems] : []);
        const quotaSig = options.composerQuota && qList.length
          ? `${quotaWin}:${qList.map(q => `${Math.round(q.fraction * 100)}:${q.window}:${q.groupName || ''}`).join(',')}`
          : quotaWin;
        if (!d?.conversationId) return `none|${options.contextRing ? 1 : 0}|${options.sessionContextLimit ? 1 : 0}|${options.speedStats ? 1 : 0}|${options.composerQuota ? 1 : 0}|${tone}|${compact}|${quotaSig}|${options.language || ''}|${options.tokenUnit || 'compact'}|${activeCurrencyCode()}|${activeFxRateFor()}`;
        const cw = d.contextWindow || {}, tel = d.telemetry || {};
        return [
          d.conversationId,
          options.contextRing ? 1 : 0,
          options.sessionContextLimit ? 1 : 0,
          options.speedStats ? 1 : 0,
          options.composerQuota ? 1 : 0,
          tone,
          compact,
          quotaSig,
          options.language || '',
          options.tokenUnit || 'compact',
          activeCurrencyCode(),
          activeFxRateFor(),
          options.contextRing ? (cw.usedPercent === 0 && (cw.usedTokens || 0) > 0 ? '<0.1' : (cw.usedPercent ?? '')) : '',
          options.contextRing && cw.usedPercent == null ? ((cw.usedTokens || 0) > 0 ? `${tokens(cw.usedTokens)}:${Number(cw.reportedMaxTokens) > 0 && (cw.usedTokens || 0) > Number(cw.reportedMaxTokens) ? 1 : 0}` : '') : '',
          options.contextRing && cw.compactedPending ? 1 : 0,
          options.contextRing ? `${Number(options.contextLimit) || 0}` : '',
          options.speedStats ? (tel.latestTps ?? tel.tps ?? '') : ''
        ].join('|');
      };
      const mountComposerRing = wantsComposerRing();
      const needsComposerScan = Boolean(
        mountComposerRing || options.composerGitBar || options.composerQuotaHalo || options.composerWorkingBeam || options.externalSubagents
      );
      if (needsComposerScan) for (const model of document.querySelectorAll('[data-testid="model-selector-trigger"]')) {
        const card = model.closest('.surface-composer-card');
        if (!card) continue;
        const cid = composerConversationId(model, card);
        const composerData = stateForConversation(cid);
        if (cid && cid !== activeId && !composerData) prefetchConversation(cid);
        const label = (mountComposerRing || options.composerQuotaHalo || options.composerWorkingBeam) ? (model.textContent || '').trim() : '';
        if (mountComposerRing) {
          let anchor = modelFlexAnchors.get(model);
          if (!anchor || !anchor.isConnected || !anchor.parentElement) {
            anchor = model;
            while (anchor.parentElement && getComputedStyle(anchor.parentElement).display !== 'flex') anchor = anchor.parentElement;
            modelFlexAnchors.set(model, anchor);
          }
          const composerQuotaItems = options.composerQuota ? resolveComposerQuotaItems(label, options.composerQuotaWindow) : [];
          renderRoot(model, anchor.parentElement, anchor.nextSibling,
            model, () => h(NativeEntry, { data: composerData, modelLabel: label, quotaInfo: composerQuotaItems[0] || null, quotaItems: composerQuotaItems, placement: 'composer' }),
            'ring', composerRingSig(composerData, composerQuotaItems));
        }
        const inSideQuestion = Boolean(card.closest?.('[data-testid="side-question-tab-conversation"]'));
        const inInlineEdit = Boolean(card.closest?.('[data-testid="agy-inline-edit-host"],[data-agy-editor-slot]'));
        const parentStyle = card.parentElement && typeof getComputedStyle === 'function' ? getComputedStyle(card.parentElement) : null;
        const parentIsRowFlex = Boolean(parentStyle?.display?.includes('flex') && (!parentStyle.flexDirection || parentStyle.flexDirection === 'row' || parentStyle.flexDirection === 'row-reverse'));
        const composerTopParent = (card.parentElement && typeof card.parentElement.insertBefore === 'function' && !parentIsRowFlex) ? card.parentElement : card;
        const haloMount = haloKeys.get(card) ? roots.get(haloKeys.get(card))?.mount : null;
        const firstNativeCardChild = composerTopParent === card
          ? ([...(card.childNodes || [])].find(n => n !== haloMount && !['quota-halo', 'composer-git', 'composer-ext-workers'].includes(n?.dataset?.agyPowertoolsRoot)) || null)
          : card;
        const activeExtWorkers = (!inSideQuestion && !inInlineEdit && options.externalSubagents && cid)
          ? getActiveExternalWorkersForConv(cid)
          : [];
        const extPillSig = activeExtWorkers.length > 0
          ? `${cid}|${options.language || ''}|${activeExtWorkers.map(w => `${w.sessionId || w.runId || ''}:${w.backend || ''}:${w.providerName || ''}:${w.role || ''}:${w.model || ''}:${isExternalWorkerWaiting(w) ? 1 : 0}`).join(',')}`
          : '';
        const nativeHeaderVisible = options.composerGitBar && !inSideQuestion && !inInlineEdit ? hasVisibleNativeNewChatHeader(card) : false;
        let gitBarKey = gitBarKeys.get(card);
        let gitBarMounted = false;
        if (options.composerGitBar && !isRemoteSshWindow() && !inSideQuestion && !inInlineEdit && !nativeHeaderVisible && cid) {
          const cachedGit = gitContextByConv.get(cid);
          if (!cachedGit || Date.now() - cachedGit.fetchedAt >= GIT_CONTEXT_CLIENT_TTL_MS) {
            void fetchGitContext(cid);
          }
          const g = cachedGit?.git;
          const hasGitContent = Boolean(g && cachedGit?.workspace && ((g.isWorktree ? (g.worktreeName || g.folderName || g.repoName) : (g.folderName || g.repoName)) || formatGitBranchDisplay(g)));
          if (hasGitContent) {
            gitBarMounted = true;
            if (!gitBarKey) { gitBarKey = Symbol('composer-git'); gitBarKeys.set(card, gitBarKey); }
            const gitSig = `${cid}|${cachedGit.gitSig || ''}|${options.language || ''}|${options.composerGitBar ? 1 : 0}|${extPillSig}`;
            renderRoot(gitBarKey, composerTopParent, firstNativeCardChild, card, () => h(ComposerGitPill, { workspace: cachedGit.workspace, conversationId: cid, showExternalWorkers: activeExtWorkers.length > 0 }), 'composer-git', gitSig);
          } else if (gitBarKey) {
            const staleGit = roots.get(gitBarKey);
            if (staleGit) { staleGit.root.unmount(); staleGit.mount.remove(); roots.delete(gitBarKey); }
          }
        } else if (gitBarKey) {
          const staleGit = roots.get(gitBarKey);
          if (staleGit) { staleGit.root.unmount(); staleGit.mount.remove(); roots.delete(gitBarKey); }
        }
        let extPillKey = extWorkersPillKeys.get(card);
        if (!gitBarMounted && activeExtWorkers.length > 0) {
          if (!extPillKey) { extPillKey = Symbol('composer-ext-workers'); extWorkersPillKeys.set(card, extPillKey); }
          renderRoot(extPillKey, composerTopParent, firstNativeCardChild, card, () => h(ComposerExternalWorkersBar, { conversationId: cid }), 'composer-ext-workers', extPillSig);
        } else if (extPillKey) {
          const staleExt = roots.get(extPillKey);
          if (staleExt) { staleExt.root.unmount(); staleExt.mount.remove(); roots.delete(extPillKey); }
        }
        if (options.composerQuotaHalo || options.composerWorkingBeam) {
          let haloKey = haloKeys.get(card);
          if (!haloKey) { haloKey = Symbol('halo'); haloKeys.set(card, haloKey); }
          const running = Boolean(composerData?.turns?.at(-1)?.status === 'running');
          const haloExec = options.composerWorkingBeam && cid ? adapter.executionState?.(cid) : null;
          const haloBeamActive = Boolean(haloExec?.conversationId === cid && isComposerBeamExecActive(haloExec));
          const extBeamTone = activeExtWorkers.length > 0 ? (activeExtWorkers.some(isExternalWorkerWaiting) ? 2 : 1) : 0;
          const haloSig = `${cid}|${label}|${running ? 1 : 0}|${haloBeamActive ? 1 : 0}|${extBeamTone}|${options.composerQuotaHalo ? 1 : 0}|${options.composerQuotaHaloWindow || 'auto'}|${options.composerQuotaHaloTone || 'semantic'}|${options.composerWorkingBeam ? 1 : 0}|${options.composerWorkingBeamPalette || ''}|${options.composerWorkingBeamSpeed || 100}|${options.composerWorkingBeamThickness || 100}|${beamPreview ? 1 : 0}`;
          renderRoot(haloKey, card, card.firstChild, card, ()=>h(ComposerHalo, { frame: card, modelLabel: label, conversationId: cid, running, allowExternalBeam: !inSideQuestion && !inInlineEdit }), 'quota-halo', haloSig);
        }
      }
      if (options.subagentTelemetry) {
        for (const el of subagentTipTargets) if (!el || el.isConnected === false) subagentTipTargets.delete(el);
        for (const n of proxiedSubagentNodes) if (!n || n.isConnected === false) proxiedSubagentNodes.delete(n);
        for (const card of document.querySelectorAll('.surface-composer-card')) {
          if (card.querySelector('[data-testid="model-selector-trigger"]')) {
            const stale = roots.get(card);
            if (stale?.kind === 'subagent-composer') { stale.root.unmount(); stale.mount.remove(); roots.delete(card); }
            continue;
          }
          const subId = adapter.composerCascadeId?.(card);
          const leftRow = card.querySelector('.agy-composer-footer > div:first-child > div:last-child') || card.querySelector('.agy-composer-footer > div:first-child');
          if (subId && leftRow) {
            renderRoot(card, leftRow, null, card, () => h(SubagentComposerEntry, { subId }), 'subagent-composer', subId);
            const mounted = roots.get(card);
            if (mounted) mounted.subId = subId;
          }
        }
        for (const node of document.querySelectorAll('[data-testid="subagent-node"][data-cascade-id]')) {
          const subId = node.dataset?.cascadeId;
          if (!subId) continue;
          syncSubagentRowTitleTip(node, subId);
          const detailEl = node.querySelector?.('[data-testid="subagent-node-detail"]') || null;
          const nativeExpand = detailEl?.querySelector?.('[data-testid="subagent-expand"]') || null;
          if (detailEl && nativeExpand) {
            node.setAttribute?.('data-agy-subagent-expand-proxied', 'true');
            proxiedSubagentNodes.add(node);
            let expandKey = subagentExpandKeys.get(node);
            if (!expandKey) { expandKey = Symbol('subagent-expand'); subagentExpandKeys.set(node, expandKey); }
            const expandSig = `${subId}|${readSubagentExpanded(node) ? 1 : 0}|${readSubagentChildCount(node, subId)}|${options.language || ''}`;
            renderRoot(expandKey, node, detailEl.nextSibling || null, node, ()=>h(SubagentExpandProxy, { node, subId }), 'subagent-expand', expandSig);
          } else {
            node.removeAttribute?.('data-agy-subagent-expand-proxied');
            proxiedSubagentNodes.delete(node);
            const expandKey = subagentExpandKeys.get(node);
            const staleExpand = expandKey ? roots.get(expandKey) : null;
            if (staleExpand) { staleExpand.root.unmount(); staleExpand.mount.remove(); roots.delete(expandKey); }
          }
          renderRoot(node, node, null, node, ()=>h(SubagentNodeBadge, { subId }), 'subagent-badge', subId);
        }
        syncSubagents(activeId);
      }
      const compactMounts = new Set();
      if (options.turnMeta && data?.turns?.some(t => t.isCompactionTurn)) {
        const byStart = new Map(data.turns.filter(t => t.isCompactionTurn).map(t => [t.stepIndexStart, t]));
        for (const turn of byStart.values()) {
          const key = `turn-meta:${data.conversationId}:${turn.turnNumber}`;
          const entry = roots.get(key);
          if (entry) { entry.root.unmount(); entry.mount.remove(); roots.delete(key); }
        }
        for (const user of document.querySelectorAll('[data-testid="user-input-step"]')) {
          const message = adapter.userMessage?.(user);
          if (message?.cascadeId !== data.conversationId || !user.parentElement) continue;
          const turn = byStart.get(HU(message.metadata));
          if (!turn) continue;
          const key = `compact-turn-meta:${data.conversationId}:${turn.stepIndexStart}`;
          if (compactMounts.has(key)) continue;
          compactMounts.add(key);
          const entry = roots.get(key);
          if (entry && entry.source !== user) {
            entry.root.unmount(); entry.mount.remove(); roots.delete(key);
          }
          const sig = `${turnValueSig(turn)}|${options.language}|${options.tokenUnit}|${activeCurrencyCode()}|${activeFxRateFor()}`;
          // The user step survives even when native removes the entire response footer.
          renderRoot(key, user.parentElement, user.nextSibling, user, ()=>h(ResponseTurnMeta, { turn }), 'compact-turn-meta', sig);
        }
      }
      for (const [key, entry] of roots) if (entry.kind === 'compact-turn-meta' && !compactMounts.has(key)) {
        entry.root.unmount(); entry.mount.remove(); roots.delete(key);
      }
      if (!data) {
        syncResponses(null, document.querySelectorAll('[data-testid="agent-response"]'));
        return;
      }
      const { panel: overview, contentHost } = resolveOverviewHost(
        panels && (options.progress || options.externalSubagents || options.overviewQuota) ? overviewHostPanel : null);
      for (const kind of overviewCardKinds) {
        const entry = roots.get(kind);
        if (entry && entry.source !== overview) {
          entry.root.unmount(); entry.mount.remove(); roots.delete(kind);
        }
      }
      if (contentHost && panels?.OverviewQuota && options.overviewQuota) renderRoot('overview-quota',contentHost,null,overview,()=>h(panels.OverviewQuota),'overview-quota','mounted');
      const quotaEntry = options.overviewQuota ? roots.get('overview-quota') : null;
      const beforeQuota = quotaEntry?.parent === contentHost && quotaEntry.mount.isConnected ? quotaEntry.mount : null;
      if (contentHost && panels?.OverviewExternalWorkers && options.externalSubagents) {
        renderRoot('overview-external-workers',contentHost,beforeQuota,overview,()=>h(panels.OverviewExternalWorkers),'overview-external-workers',activeId||'mounted');
      }
      if (contentHost && panels?.Progress && options.progress) {
        const extEntry = options.externalSubagents ? roots.get('overview-external-workers') : null;
        const progressBefore = (extEntry?.parent === contentHost && extEntry.mount.isConnected ? extEntry.mount : null) || beforeQuota;
        renderRoot('progress',contentHost,progressBefore,overview,()=>h(panels.Progress),'progress','mounted');
      }
      const view = document.querySelector('[data-testid="conversation-view"]');
      const nativeOutline = view?.querySelector?.('[data-testid="conversation-navigator"]') || null;
      syncOutlineAttrObserver(nativeOutline, view);
      const nativeOutlineVisible = Boolean(nativeOutline && !isElementVisuallyHidden(nativeOutline));
      syncNativeOutlineTips(nativeOutlineVisible ? nativeOutline : null, data?.turns);
      if (nativeOutlineVisible) {
        clearOutlineGraceTimer();
        outlineReadyAt = 0;
      }
      const outlineGracePending = Boolean(outlineReadyAt && Date.now() < outlineReadyAt);
      if (view && panels?.Outline && options.keepTurnOutline && !nativeOutlineVisible && !outlineGracePending && data.turns.length > 1) {
        renderRoot(view, view, null, view, ()=>h(panels.Outline), 'outline', 'mounted');
      } else if (view) {
        const entry = roots.get(view);
        if (entry?.kind === 'outline') { entry.root.unmount(); entry.mount.remove(); roots.delete(view); }
      }
      if (options.messageEdit) for (const user of document.querySelectorAll('[data-testid="user-input-step"]')) {
        const actions = user.querySelector('[data-testid="user-message-actions"]');
        if (actions) renderRoot(actions, actions, null, user, ()=>h(MessageEdit, { user }), 'message-edit', user);
      }
      syncResponses(data, document.querySelectorAll('[data-testid="agent-response"]'));
    }

    function clearResponse(response, cached) {
      for (const key of [response, cached?.metaKey, cached?.actionRow]) {
        const entry = key && roots.get(key);
        if (entry?.source !== response) continue;
        entry.root.unmount(); entry.mount.remove(); roots.delete(key);
      }
      if (cached?.hasCompletion) restoreLabels(response);
      responseDoneCache.delete(response);
    }

    function syncResponses(data, responses) {
      const WORKED_RE = /^(?:Worked for\b|用时(?:\s|$)|用時(?:\s|$)|处理用时(?:\s|$)|已工作(?:\s|$)|已處理(?:\s|$)|已執行(?:\s|$)|Durée\s*:|Traitement\s+(?:terminé\s+en|pendant)\b|作業時間(?::|\s|$)|.+\s*作業しました|작업 시간(?:\s|$)|.+\s*동안 작업함|Bearbeitungszeit(?:\s|$)|.+\s+(?:lang\s+bearbeitet|gearbeitet)\b|Trabalhou por(?:\s|$)|Tempo de trabalho(?:\s|$)|Tiempo de trabajo(?:\s|$)|Ha trabajado durante(?:\s|$)|Время работы(?:\s|$)|Выполнено за(?:\s|$)|Работа заняла(?:\s|$)|Đã xử lý(?:\s|$)|Đã làm việc(?:\s|$)|Çalışma\s*:|.+\s+boyunca çalıştı(?=$|\s|[\u00b7\u2022\-])|ทำงาน(?:ไป|เป็นเวลา)(?:\s|$))/;
      const UPDATES_RE = /(?:[\u00b7\u2022\-]\s*)?(\d+)\s+(?:updates?\b|条进度|條進度|étapes?\b|件の更新|개 업데이트|Aktualisierung(?:en)?\b|atualiza\u00e7(?:\u00e3o|\u00f5es)|actualizaci[oó]n(?:es)?\b|обновлени\S*|cập nhật\b|(?:adım|güncelleme)\b|อัปเดต)/i;
      const turnScope = (response, sideTab) => {
        let scope = response.closest?.('[data-turn-content]') || null;
        if (!scope) {
          for (let parent = response.parentElement; parent && (!sideTab || parent.closest?.(SIDE_CONV_TAB_SEL) === sideTab) && parent.querySelectorAll?.('[data-testid="agent-response"]').length === 1; parent = parent.parentElement) {
            if ([...(parent.querySelectorAll?.('button[aria-label="Copy"],button[data-agy-original-aria-label="Copy"]') || [])].some(button => !button.closest?.('[data-testid="user-input-step"]')) ||
                parent.querySelector?.('[data-testid="cascade-system-message-toolbar"],[data-testid="worked-for-collapsible"]')) { scope = parent; break; }
          }
        }
        return sideTab && scope?.closest?.(SIDE_CONV_TAB_SEL) !== sideTab ? null : scope;
      };
      const findWorkedCollapsible = (response, scope) => {
        const belongs = el => {
          if (!el || el.closest?.('[data-agy-powertools-root],[data-agy-ext-root],[data-markdown-root],[data-testid="user-input-step"],[data-testid="planner-response-text"]')) return false;
          const owner = el.closest?.('[data-testid="agent-response"]');
          return !owner || owner === response;
        };
        let trigger = response.querySelector?.('[data-testid="worked-for-collapsible"]') || null;
        if (trigger && !belongs(trigger)) trigger = null;
        if (!trigger && scope) trigger = [...(scope.querySelectorAll?.('[data-testid="worked-for-collapsible"]') || [])].find(belongs) || null;
        if (!trigger) {
          const rootsToSearch = scope && scope !== response ? [response, scope] : [response];
          for (const root of rootsToSearch) {
            trigger = [...(root.querySelectorAll?.('button,[role="button"]') || [])].find(btn => belongs(btn) && WORKED_RE.test(String(btn.textContent || '').trim())) || null;
            if (trigger) break;
          }
        }
        if (!trigger) return null;
        const spans = [...(trigger.querySelectorAll?.('span') || [])];
        const label = spans.find(el => WORKED_RE.test(String(el.textContent || '').trim())) || null;
        const extraUpdateSpans = label
          ? spans.filter(el => el !== label && !label.contains?.(el) && !el.contains?.(label) && UPDATES_RE.test(String(el.textContent || '').trim()))
          : [];
        return { trigger, label, extraUpdateSpans };
      };
      const workedLang = options.enabled && options.localizeHostUi !== false ? options.language : 'en';
      const workedUiText = (zh, en) => workedLang === options.language
        ? uiText(zh, en)
        : (globalThis.__agyI18n?.uiText?.(zh, en, workedLang) ?? en);
      const formatWorkedLabel = (originalText, durationMs) => {
        const m = String(originalText || '').match(UPDATES_RE);
        const count = m ? m[1] : '';
        const base = `${workedUiText('用时', 'Worked for')} ${duration(durationMs, workedLang)}`;
        if (!count) return base;
        if (String(workedLang || '').startsWith('zh-')) return `${base} ${count} ${workedUiText('条进度', 'updates')}`;
        return `${base} ${count} ${count === '1' ? workedUiText('条进度', 'update') : workedUiText('条进度', 'updates')}`;
      };
      for (const response of responses) {
        if (response.isConnected === false) continue;
        const sideTab = response.closest?.(SIDE_CONV_TAB_SEL) || null;
        if (!data && !sideTab) {
          clearResponse(response, responseDoneCache.get(response));
          continue;
        }
        const respCid = responseConversationId(response, sideTab, data?.conversationId);
        let cached = responseDoneCache.get(response);
        if (cached && (cached.cid !== respCid || cached.sideTab !== sideTab)) {
          clearResponse(response, cached);
          cached = null;
        }
        const respData = respCid ? (respCid === data?.conversationId ? data : stateForConversation(respCid)) : null;
        if (!respData || respData.conversationId !== respCid) {
          clearResponse(response, cached);
          if (respCid && respCid !== currentId()) prefetchConversation(respCid);
          continue;
        }
        let scope, actionRow = null, metaParent = null;
        const resolveLayout = () => {
          scope = turnScope(response, sideTab);
          if (!options.turnMeta && (!options.responseBranch || sideTab)) return;
          actionRow = findResponseActionRow(response, scope, adapter, sideTab);
          const parentFlex = actionRow !== sideTab && actionRow?.parentElement && actionRow.nextElementSibling && typeof getComputedStyle === 'function'
            && String(getComputedStyle(actionRow.parentElement)?.display || '').includes('flex');
          metaParent = parentFlex ? actionRow.parentElement : actionRow || (sideTab ? response : null);
        };
        if (sideTab && cached?.fastKey) resolveLayout();
        const fastKey = `${respData.conversationId}|${options.language}|${workedLang}|${options.tokenUnit || 'compact'}|${activeCurrencyCode()}|${activeFxRateFor()}|${options.timing ? 1 : 0}|${options.toolDetails ? 1 : 0}|${options.responseBranch ? 1 : 0}|${options.turnMeta ? 1 : 0}`;
        const cachedTurn = cached && cached.turnIndex >= 0 ? respData.turns?.[cached.turnIndex] : null;
        if (cached && cached.fastKey === fastKey
          && (!sideTab || (cached.actionRow === actionRow && cached.metaParent === metaParent))
          && cachedTurn && turnValueSig(cachedTurn) === cached.turnSig
          && (!options.responseBranch || sideTab || (cached.actionRow && roots.get(cached.actionRow)?.mount?.isConnected))
          && (!options.turnMeta || !cached.metaKey || roots.get(cached.metaKey)?.mount?.isConnected)
          && (!options.timing || !cached.hasCompletion || roots.get(response)?.mount?.isConnected)) {
          continue;
        }
        const turn = turnFor(response, respData, sideTab);
        if (!turn) {
          clearResponse(response, cached);
          if (sideTab && respCid && respCid !== data?.conversationId) prefetchConversation(respCid, { force: true });
          continue;
        }
        if (scope === undefined && turn.status !== 'running') resolveLayout();
        const footerKey = 'turn-meta:' + respData.conversationId + ':' + turn.turnNumber;
        const hasCompletion = Boolean(options.timing && turn.completedAtIso && turn.durationMs != null && turn.status !== 'running');
        if (cached && (cached.footerKey !== footerKey || turn.status === 'running' || cached.actionRow !== actionRow ||
          (cached.hasCompletion && !hasCompletion) || (cached.metaKey && (!metaParent || turn.isCompactionTurn)))) {
          clearResponse(response, cached);
        }
        let metaKey = '';
        if (turn.status !== 'running' && (options.responseBranch || options.turnMeta)) {
          if (options.responseBranch && !sideTab && actionRow) {
            renderRoot(actionRow, actionRow, null, response, ()=>h(ResponseActions, { turn, conversationId: respData.conversationId }), 'response-actions', `${respData.conversationId}|${turn.turnNumber}|${turn.status}|${turn.stepIndexEnd}`);
          }
          if (options.turnMeta && !turn.isCompactionTurn) {
            if (metaParent) {
              metaKey = footerKey;
              const metaSig = `${turnValueSig(turn)}|${options.language}|${options.tokenUnit || 'compact'}|${activeCurrencyCode()}|${activeFxRateFor()}|${actionRow ? 1 : 0}`;
              renderRoot(metaKey, metaParent, null, response, ()=>h(ResponseTurnMeta, { turn, standalone: !actionRow }), 'turn-meta', metaSig);
            }
          }
        }
        if (hasCompletion) {
          const tooltipId = `agy-completed-${respData.conversationId}-${turn.turnNumber}`;
          const worked = findWorkedCollapsible(response, scope);
          const compSig = `${respData.conversationId}|${turn.turnNumber}|${turn.stepIndexStart}|${turn.stepIndexEnd}|${turn.durationMs}|${turn.completedAtIso}|${turnToolCount(turn)}|${options.toolDetails ? 1 : 0}|${worked ? 1 : 0}|${tooltipId}|${options.language}|${workedLang}`;
          if (worked) {
            const { trigger: nativeWorked, label, extraUpdateSpans } = worked;
            if (label) {
              if (!changedLabels.has(label)) {
                const combined = [label.textContent, ...extraUpdateSpans.map(s => s.textContent)].filter(Boolean).join(' ');
                changedLabels.set(label, { response, text: label.textContent, combined, target: nativeWorked, tooltip: nativeWorked.getAttribute?.('data-tooltip-id') ?? null });
              }
              const origRecord = changedLabels.get(label);
              const text = formatWorkedLabel(origRecord.combined || origRecord.text, turn.durationMs);
              origRecord.rendered = text;
              origRecord.renderedTooltip = tooltipId;
              if (label.textContent !== text) label.textContent = text;
              for (const extra of extraUpdateSpans) {
                if (!changedLabels.has(extra)) changedLabels.set(extra, { response, text: extra.textContent, target: extra, tooltip: null, hideExtra: true, rendered: '' });
                if (extra.textContent !== '') extra.textContent = '';
              }
            }
            if (nativeWorked.getAttribute?.('data-tooltip-id') !== tooltipId) nativeWorked.setAttribute?.('data-tooltip-id', tooltipId);
            renderRoot(response, response, response.firstChild, response, ()=>h(Completion, { turn, tooltipOnly: true, tooltipId, conversationId: respData.conversationId }), 'completion', compSig);
          } else renderRoot(response, response, response.querySelector('[data-testid="planner-response-text"]')?.closest('[data-quotable]') === response ? response.children[1] : response.firstChild, response, ()=>h(Completion, { turn, tooltipId, conversationId: respData.conversationId }), 'completion', compSig);
        }
        if (turn.status === 'running') {
          responseDoneCache.delete(response);
          continue;
        }
        const cacheable = (!options.responseBranch && !options.turnMeta) || actionRow || (sideTab && metaKey);
        responseDoneCache.set(response, {
          cid: respCid, sideTab, footerKey, actionRow, metaParent, metaKey, hasCompletion,
          fastKey: cacheable ? fastKey : null, turnIndex: respData.turns.indexOf(turn), turnSig: turnValueSig(turn)
        });
      }
    }

    function restoreLabel(label, original) {
      // Detached nodes can be mounted again. Only undo our own last write.
      if (label.textContent === original.rendered) label.textContent = original.text;
      const target = original.target;
      if (!original.hideExtra && target?.getAttribute?.('data-tooltip-id') === original.renderedTooltip) {
        if (original.tooltip == null) target.removeAttribute?.('data-tooltip-id');
        else target.setAttribute?.('data-tooltip-id', original.tooltip);
      }
      changedLabels.delete(label);
    }

    function restoreLabels(response = null) {
      for (const [label, original] of changedLabels) {
        if (response && original.response !== response) continue;
        restoreLabel(label, original);
      }
    }

    async function navigateToConversation(newId, projectId = '') {
      const r = adapter.router?.();
      if (typeof r?.navigate === 'function') {
        try {
          await r.navigate({
            to: '/c/$cascadeId',
            params: { cascadeId: newId },
            ...(projectId ? { search: { project: projectId } } : {})
          });
          return;
        } catch {}
      }
      location.assign(`/c/${encodeURIComponent(newId)}`);
    }

    async function branchAndNavigate(id, stepIndex = -1) {
      try {
        const result = await adapter.fork(id, stepIndex, { autoRename: false });
        if (result?.warnings?.length) {
          notify?.({ title: t('会话分支提醒'), message: result.warnings.map(w => t(w)).join('\n'), tag: 'agy-branch-warning' });
        }
        if (result?.conversationId) {
          void adapter.renameForkedConversation?.(id, result.conversationId, state?.conversationId === id ? state?.turns?.[0]?.promptTitle : '');
          await navigateToConversation(result.conversationId, result.projectId);
        }
        return result?.conversationId || null;
      } catch (error) {
        notify?.({ title: uiText('无法创建会话分支', 'Unable to branch conversation'), message: t(error.message), tag: 'agy-branch-error' });
      }
    }
    let exportModalRoot = null;
    let exportModalHost = null;
    function closeExportMarkdownModal() {
      try { exportModalRoot?.unmount?.(); } catch {}
      try { exportModalHost?.remove?.(); } catch {}
      exportModalRoot = null;
      exportModalHost = null;
    }
    function openExportMarkdownModal(id) {
      if (disposed || !id || !document.body || !globalThis.ReactDOM?.createRoot) return;
      closeExportMarkdownModal();
      const summaryTitle = adapter.conversationSummary?.(id)?.title || adapter.conversationDirectory?.()?.byId?.[id]?.title || '';
      const cleanSummary = typeof summaryTitle === 'string' && summaryTitle.trim() && summaryTitle.trim() !== id ? summaryTitle.trim() : '';
      const fallbackTitle = typeof stateForConversation(id)?.turns?.[0]?.promptTitle === 'string' ? stateForConversation(id).turns[0].promptTitle.trim() : '';
      const title = cleanSummary || fallbackTitle;
      const mount = document.createElement('div');
      if (mount.dataset) mount.dataset.agyPowertoolsRoot = 'export-markdown-modal';
      if (document.body.appendChild) document.body.appendChild(mount);
      else document.body.append?.(mount);
      const root = globalThis.ReactDOM.createRoot(mount);
      exportModalHost = mount;
      exportModalRoot = root;
      root.render(h(ExportMarkdownModal, { conversationId: id, title, onClose: closeExportMarkdownModal }));
    }
    function retitleConversation(conversationId) {
      return request('beta.retitleConversation', { conversationId }, 60000);
    }
    function retitleMenuItem(id, { archived = false, pinned = false } = {}) {
      if (!options.enabled || !options.betaSidebarTitleTranslate || options.betaThinkingEngine !== 'ai' || archived || pinned) return null;
      return {
        id: 'agy-native-retitle',
        testId: 'agy-retitle-conversation-menu-item',
        label: uiText('用 AI 重命名', 'Retitle with AI'),
        icon: h(dq, { name: 'edit', size: 16, className: 'shrink-0 text-secondary-foreground' }),
        onClick: async () => {
          let result;
          try { result = await retitleConversation(id); } catch {}
          if (result?.ok) {
            sidebarMonitor?.sync?.(true);
            notify?.({ title: result.unchanged ? uiText('会话标题未更改', 'Conversation title unchanged') : uiText('已重命名会话', 'Conversation retitled'), message: result.title || '', tag: 'agy-conv-retitle' });
            return;
          }
          const title = result?.code === 'busy'
            ? uiText('该会话标题正在处理中', 'Title formatting is already in progress')
            : result?.code === 'ai-unconfigured'
              ? uiText('请先选择可用 AI 模型', 'Select an AI model first')
              : uiText('无法重命名会话', 'Could not retitle conversation');
          notify?.({ title, tag: 'agy-conv-retitle-error' });
        }
      };
    }
    async function copyText(value) {
      let copied = false;
      try {
        await navigator.clipboard.writeText(value);
        copied = true;
      } catch {
        let ta;
        try {
          ta = document.createElement('textarea');
          ta.value = String(value ?? '');
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
          document.body?.appendChild(ta);
          ta.select();
          copied = Boolean(document.execCommand?.('copy'));
        } catch {} finally {
          ta?.remove();
        }
      }
      if (copied) notify?.({ title: uiText('已复制', 'Copied'), message: value, tag: 'agy-conv-copy-ok' });
    }
    function conversationPathMenuItem(conversationId) {
      return {
        id: 'agy-copy-conversation-path',
        testId: 'agy-copy-conversation-path-menu-item',
        label: uiText('复制对话路径', 'Copy conversation path'),
        icon: h(dq, { name: 'content_copy', size: 16, className: 'shrink-0 text-secondary-foreground' }),
        onClick: async () => {
          let result;
          try { result = await request('session.conversationPath', { conversationId }); } catch {}
          if (result?.ok && result.path) await copyText(result.path);
          else notify?.({ title: uiText('复制路径失败', 'Failed to copy path'), tag: 'agy-conv-copy-error' });
        }
      };
    }
    const readNativeHook = name => (name && globalThis.__agyScopeHooks && Object.hasOwn(globalThis.__agyScopeHooks, name))
      ? globalThis.__agyScopeHooks[name]
      : (name ? globalThis[name] : undefined);
    const writeNativeHook = (name, fn) => {
      if (!name) return;
      if (globalThis.__agyScopeHooks && Object.hasOwn(globalThis.__agyScopeHooks, name)) globalThis.__agyScopeHooks[name] = fn;
      else globalThis[name] = fn;
    };
    let archiveBypassDepth = 0;
    const guardedArchiveCallbacks = new WeakSet();
    const archiveHandlerWrapCache = new WeakMap();
    let lastArchiveContextTarget = null;
    let lastArchiveProjectLabel = '';
    let lastArchiveConversationId = '';
    const isConfirmArchiveActive = () => Boolean(!disposed && options.enabled && options.confirmArchive && archiveBypassDepth === 0);
    const runWithArchiveBypass = async fn => {
      archiveBypassDepth += 1;
      try {
        return await fn();
      } finally {
        archiveBypassDepth = Math.max(0, archiveBypassDepth - 1);
      }
    };
    const readReactPropsOnClick = el => {
      if (!el || typeof el !== 'object') return null;
      try {
        const key = Object.keys(el).find(k => k.startsWith('__reactProps$'));
        const fn = key ? el[key]?.onClick : null;
        return typeof fn === 'function' ? fn : null;
      } catch {
        return null;
      }
    };
    const findCascadeIdFromTrigger = el => {
      const fromAttr = el?.closest?.('[data-cascade-id]')?.getAttribute?.('data-cascade-id')?.trim?.() || '';
      if (fromAttr) return fromAttr;
      try {
        let f = adapter.fiber?.(el);
        for (let i = 0; i < 18 && f; i++) {
          const cid = f.memoizedProps?.cascadeId;
          if (typeof cid === 'string' && cid.trim()) return cid.trim();
          f = f.return;
        }
      } catch {}
      return lastArchiveConversationId || '';
    };
    const resolveArchiveConversationTitle = (id, fallbackEl) => {
      const fromSummary = id ? String(adapter.conversationSummary?.(id)?.title || '').trim() : '';
      if (fromSummary) return fromSummary;
      const row = fallbackEl?.closest?.('[data-testid^="conversation-row-"]');
      const linkLabel = row?.querySelector?.('a[aria-label]')?.getAttribute?.('aria-label')?.trim?.() || '';
      if (linkLabel) return linkLabel;
      return '';
    };
    const resolveArchiveProjectTitle = fallbackEl => {
      const fromTarget = fallbackEl?.closest?.('[data-testid="project-header-container"]')?.querySelector?.('[data-testid="project-header"]')?.getAttribute?.('data-project-label')?.trim?.() || '';
      if (fromTarget) return fromTarget;
      try {
        const expanded = document.querySelector?.('[data-testid="project-header-container"]:has([aria-expanded="true"]) [data-testid="project-header"]')?.getAttribute?.('data-project-label')?.trim?.() || '';
        if (expanded) return expanded;
      } catch {}
      return lastArchiveProjectLabel || '';
    };
    const convActionsName = globalThis.__agyNativeBindings?.names?.convActions || '';
    const originalConvActions = readNativeHook(convActionsName);
    const guardedConvActions = function (cascadeId, ...rest) {
      const res = originalConvActions.apply(this, [cascadeId, ...rest]);
      if (!res || typeof res.handleArchive !== 'function') return res;
      const origHandleArchive = res.handleArchive;
      let wrapped = archiveHandlerWrapCache.get(origHandleArchive);
      if (!wrapped) {
        wrapped = function (event) {
          if (!isConfirmArchiveActive()) return origHandleArchive.call(this, event);
          event?.stopPropagation?.();
          event?.preventDefault?.();
          const id = typeof cascadeId === 'string' ? cascadeId : '';
          const sourceEl = (event?.currentTarget && event.currentTarget.nodeType === 1) ? event.currentTarget : undefined;
          openArchiveConfirmDialog({
            kind: 'conversation',
            id,
            title: resolveArchiveConversationTitle(id, sourceEl || event?.target),
            source: sourceEl,
            onConfirm: () => runWithArchiveBypass(() => origHandleArchive.call(this, { stopPropagation() {}, preventDefault() {} }))
          });
          return false;
        };
        guardedArchiveCallbacks.add(wrapped);
        archiveHandlerWrapCache.set(origHandleArchive, wrapped);
      }
      return wrapped === origHandleArchive ? res : { ...res, handleArchive: wrapped };
    };
    if (typeof originalConvActions === 'function') writeNativeHook(convActionsName, guardedConvActions);
    const menuName=globalThis.__agyNativeBindings?.names?.menu||'lHc';
    const originalMenu = readNativeHook(menuName);
    const extendedMenu = function (id, menuOptions) {
      const items = originalMenu(id, menuOptions);
      if (!options.enabled || !id || !Array.isArray(items)) return items;
      const additions = [];
      const retitle = retitleMenuItem(id, { archived: menuOptions?.isArchived, pinned: adapter.conversationSummary?.(id)?.pinned });
      if (retitle && !items.some(item => item.id === retitle.id)) additions.push(retitle);
      if (options.responseBranch && !menuOptions?.isArchived && !items.some(item => item.id === 'agy-native-fork')) {
        additions.push({ id: 'agy-native-fork', label: `${t('分支会话')} (Powertools)`, icon: h(dq, { name: 'fork_left', size: 16, className: 'shrink-0 text-secondary-foreground' }), testId: 'agy-fork-session-menu-item', onClick: () => { void branchAndNavigate(id); } });
      }
      if (!items.some(item => item.id === 'agy-native-export-md')) {
        additions.push({ id: 'agy-native-export-md', label: uiText('导出 Markdown', 'Export Markdown'), icon: h(dq, { name: 'download', size: 16, className: 'shrink-0 text-secondary-foreground' }), testId: 'agy-export-markdown-menu-item', onClick: () => { openExportMarkdownModal(id); } });
      }
      const index = items.findIndex(item => item.id === 'split');
      const insertAt = index < 0 ? Math.min(3, items.length) : index;
      const result = [...items.slice(0, insertAt), ...additions, ...items.slice(insertAt)];
      const copyId = result.findIndex(item => /^(?:copy[-_ ]?(?:(?:conversation|cascade)[-_ ]?)?id|复制会话 ID|複製會話 ID)$/i.test(item.id || '')
        || /^(?:Copy (?:Conversation )?ID|复制会话 ID|複製會話 ID)$/i.test(item.label || ''));
      if (!result.some(item => item.id === 'agy-copy-conversation-path')) {
        result.splice(copyId < 0 ? insertAt + additions.length : copyId + 1, 0, conversationPathMenuItem(id));
      }
      return result.map(item => {
        if (!item || typeof item !== 'object' || typeof item.onClick !== 'function') return item;
        if (item.id !== 'archive' && item.testId !== 'conversation-archive-menu-item') return item;
        if (guardedArchiveCallbacks.has(item.onClick)) return item;
        const origOnClick = item.onClick;
        const wrappedOnClick = (...args) => {
          if (!isConfirmArchiveActive()) return origOnClick(...args);
          openArchiveConfirmDialog({
            kind: 'conversation',
            id,
            title: resolveArchiveConversationTitle(id),
            onConfirm: () => runWithArchiveBypass(() => origOnClick(...args))
          });
        };
        guardedArchiveCallbacks.add(wrappedOnClick);
        return { ...item, onClick: wrappedOnClick };
      });
    };
    if (typeof originalMenu === 'function') writeNativeHook(menuName, extendedMenu);
    const nativeContextMenuName = globalThis.__agyNativeBindings?.names?.nativeContextMenu || '';
    const originalNativeContextMenu = readNativeHook(nativeContextMenuName);
    const localizeNativeMenuItems = (list, translate, language, depth = 0) => {
      if (depth > 8 || !Array.isArray(list) || !list.length) return list;
      let changed = false;
      const mapped = list.map(entry => {
        if (!entry || typeof entry !== 'object') return entry;
        let next = entry;
        const label = entry.label;
        if (typeof label === 'string' && label) {
          const tr = translate(label, language);
          if (typeof tr === 'string' && tr && tr !== label) {
            const safeLabel = (!label.includes('&') && tr.includes('&')) ? tr.replaceAll('&', '&&') : tr;
            next = { ...next, label: safeLabel };
          }
        }
        for (const key of ['items', 'submenu', 'subItems']) {
          const children = entry[key];
          const localized = localizeNativeMenuItems(children, translate, language, depth + 1);
          if (localized !== children) {
            next = { ...next, [key]: localized };
          }
        }
        if (next !== entry) changed = true;
        return next;
      });
      return changed ? mapped : list;
    };
    const guardNativeArchiveMenuItems = (list, ctxTarget, depth = 0) => {
      if (depth > 8 || !Array.isArray(list) || !list.length) return list;
      let changed = false;
      const mapped = list.map(entry => {
        if (!entry || typeof entry !== 'object') return entry;
        let next = entry;
        const isProjectArchive = entry.testId === 'group-header-archive-item';
        const isConvArchive = entry.testId === 'conversation-archive-menu-item'
          || (entry.id === 'archive' && !isProjectArchive && !/restore|unarchive/i.test(`${entry.id || ''} ${entry.testId || ''}`));
        if ((isProjectArchive || isConvArchive) && typeof entry.onClick === 'function' && !guardedArchiveCallbacks.has(entry.onClick)) {
          const origOnClick = entry.onClick;
          const treatAsProject = isProjectArchive || Boolean(ctxTarget?.closest?.('[data-testid="project-header-container"]'));
          const wrappedOnClick = (...args) => {
            if (!isConfirmArchiveActive()) return origOnClick(...args);
            const cascadeId = treatAsProject ? '' : (ctxTarget?.closest?.('[data-cascade-id]')?.getAttribute?.('data-cascade-id')?.trim?.() || lastArchiveConversationId || '');
            const title = treatAsProject
              ? resolveArchiveProjectTitle(ctxTarget)
              : resolveArchiveConversationTitle(cascadeId, ctxTarget);
            openArchiveConfirmDialog({
              kind: treatAsProject ? 'project' : 'conversation',
              id: cascadeId,
              title,
              onConfirm: () => runWithArchiveBypass(() => origOnClick(...args))
            });
          };
          guardedArchiveCallbacks.add(wrappedOnClick);
          next = { ...next, onClick: wrappedOnClick };
        }
        for (const key of ['items', 'submenu', 'subItems']) {
          const children = entry[key];
          const guardedChildren = guardNativeArchiveMenuItems(children, ctxTarget, depth + 1);
          if (guardedChildren !== children) {
            next = { ...next, [key]: guardedChildren };
          }
        }
        if (next !== entry) changed = true;
        return next;
      });
      return changed ? mapped : list;
    };
    const localizedNativeContextMenu = function (items, ...rest) {
      let localized = items;
      const ctxTarget = lastArchiveContextTarget;
      try {
        const { enabled, localizeHostUi, language } = options;
        if (enabled && localizeHostUi !== false && language !== 'en') {
          const translate = globalThis.__agyI18n?.t;
          if (typeof translate === 'function') localized = localizeNativeMenuItems(items, translate, language);
        }
      } catch {
        // Forward the original descriptors when any translation fails.
      }
      try {
        if (isConfirmArchiveActive()) localized = guardNativeArchiveMenuItems(localized, ctxTarget);
      } catch {
        // Keep menu functional if archive wrapping encounters unexpected descriptor shapes.
      }
      return originalNativeContextMenu.call(this, localized, ...rest);
    };
    if (typeof originalNativeContextMenu === 'function') writeNativeHook(nativeContextMenuName, localizedNativeContextMenu);
    let activeFileMenuCleanup = null;
    let activeConvMenuCleanup = null;
    let activeConvRenameCleanup = null;
    let activeConvDeleteCleanup = null;
    let activeArchiveConfirmCleanup = null;
    function closeFileContextMenu() {
      activeFileMenuCleanup?.();
      activeFileMenuCleanup = null;
    }
    function closeConversationContextMenu() {
      activeConvMenuCleanup?.();
      activeConvMenuCleanup = null;
    }
    function closeConversationRenameDialog() {
      activeConvRenameCleanup?.();
      activeConvRenameCleanup = null;
    }
    function closeConversationDeleteDialog() {
      activeConvDeleteCleanup?.();
      activeConvDeleteCleanup = null;
    }
    function closeArchiveConfirmDialog() {
      activeArchiveConfirmCleanup?.();
      activeArchiveConfirmCleanup = null;
    }
    function OpenWithAppIcon({ icon }) {
      const s = { width: 15, height: 15, flexShrink: 0, display: 'inline-block' };
      if (icon === 'vscode') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M17.5 2.5L9 10.6 4.4 7.1 2.5 8.1v7.8l1.9 1L9 13.4l8.5 8.1 4-1.9V4.4l-4-1.9zm0 4.5v10l-5.6-5 5.6-5z', fill: '#007ACC' }));
      if (icon === 'visualstudio') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M17 2.5L8.6 10.5 4.2 7.2 2.5 8.3v7.4l1.7 1.1 4.4-3.3L17 21.5l4.5-2.1V4.6L17 2.5zm0 4.8v9.4L11.8 12 17 7.3z', fill: '#8661C5' }));
      if (icon === 'cursor') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M12 2L20.5 7v10L12 22 3.5 17V7L12 2z', stroke: 'currentColor', strokeWidth: 1.8, fill: 'color-mix(in srgb,currentColor 12%,transparent)' }),
        h('path', { d: 'M9 8.5l7.5 3.5-4.2 1.2L11 17.5 9 8.5z', fill: 'currentColor' }));
      if (icon === 'antigravity') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M12 3.5L5 19.5c1.5 1.2 3.6-.8 7-3.4 3.4 2.6 5.5 4.6 7 3.4L12 3.5z', fill: '#4285F4' }));
      if (icon === 'windsurf') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M4 17c3.5-8 8.5-11 16-12-2.5 4.5-4 8-4 12-4-.5-8 0-12 0z', fill: '#09B6A2' }));
      if (icon === 'zed') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M5 6h14L5 18h14', stroke: '#3B82F6', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }));
      if (icon === 'jetbrains') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('rect', { x: 3.5, y: 3.5, width: 17, height: 17, rx: 3.5, fill: '#27282C', stroke: 'currentColor', strokeWidth: 1.2 }),
        h('line', { x1: 7.5, y1: 16.5, x2: 14.5, y2: 16.5, stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round' }));
      if (icon === 'sublime') return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: s, 'aria-hidden': true },
        h('path', { d: 'M18 5L6 9.2v3.6l12-4.2V5zm0 6.2L6 15.4V19l12-4.2v-3.6z', fill: '#FF9800' }));
      if (icon === 'terminal' || icon === 'gitbash' || icon === 'wsl') return h(dq, { name: 'terminal', size: 15, className: 'shrink-0 text-secondary-foreground' });
      if (icon === 'explorer') return h(dq, { name: 'folder_open', size: 15, className: 'shrink-0 text-secondary-foreground' });
      if (icon === 'default') return h(dq, { name: 'open_in_new', size: 15, className: 'shrink-0 text-secondary-foreground' });
      return h(dq, { name: 'code', size: 15, className: 'shrink-0 text-secondary-foreground' });
    }
    let calendarLoadPromise = null;
    function ensurePanelsLoaded() {
      if (disposed) return Promise.resolve(false);
      if (initPanelsIfReady()) {
        panelsLoadRetryAfter = 0;
        return Promise.resolve(true);
      }
      if (!panelsLoadPromise) {
        const pendingLoad = request('panels.ensureLoaded')
          .then(res => {
            if (panelsLoadPromise === pendingLoad) panelsLoadPromise = null;
            if (disposed) return false;
            if (res?.ok === false) {
              panelsLoadRetryAfter = Date.now() + 3000;
              return false;
            }
            const ready = initPanelsIfReady();
            if (ready) {
              panelsLoadRetryAfter = 0;
              scheduleMount(0);
              emit();
            } else {
              panelsLoadRetryAfter = Date.now() + 3000;
            }
            return ready;
          })
          .catch(() => {
            if (panelsLoadPromise === pendingLoad) panelsLoadPromise = null;
            panelsLoadRetryAfter = Date.now() + 3000;
            return false;
          });
        panelsLoadPromise = pendingLoad;
      }
      return panelsLoadPromise;
    }
    function ensureCalendarLoaded() {
      if (disposed || !options.enabled) return Promise.resolve(false);
      if (typeof globalThis.__agyLoadCalendar === 'function') return Promise.resolve(true);
      if (!calendarLoadPromise) {
        const pendingLoad = request('calendar.ensureLoaded')
          .then(res => {
            if (calendarLoadPromise === pendingLoad) calendarLoadPromise = null;
            return !disposed && res?.ok !== false && typeof globalThis.__agyLoadCalendar === 'function';
          })
          .catch(() => {
            if (calendarLoadPromise === pendingLoad) calendarLoadPromise = null;
            return false;
          });
        calendarLoadPromise = pendingLoad;
      }
      return calendarLoadPromise;
    }
    function ensureOfficeLoaded() {
      if (disposed || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) {
        return Promise.resolve(false);
      }
      if (globalThis.__agyOfficePreview) return Promise.resolve(true);
      if (!officeLoadPromise) {
        const epoch = officeEpoch;
        const pendingLoad = request('office.ensureLoaded')
          .then(res => {
            if (officeLoadPromise === pendingLoad) officeLoadPromise = null;
            if (
              disposed ||
              epoch !== officeEpoch ||
              !options.enabled ||
              options.officePreview !== true ||
              isOfficeSshWindow() ||
              res?.ok === false
            ) {
              try { globalThis.__agyOfficePreview?.dispose?.(); } catch {}
              if (disposed) {
                delete globalThis.__agyOfficePreview;
                delete globalThis.__agyLoadOfficeVendor;
              }
              return false;
            }
            return Boolean(globalThis.__agyOfficePreview);
          })
          .catch(err => {
            if (officeLoadPromise === pendingLoad) officeLoadPromise = null;
            if (disposed || epoch !== officeEpoch || !options.enabled || options.officePreview !== true) {
              try { globalThis.__agyOfficePreview?.dispose?.(); } catch {}
              if (disposed) {
                delete globalThis.__agyOfficePreview;
                delete globalThis.__agyLoadOfficeVendor;
              }
            }
            throw err;
          });
        officeLoadPromise = pendingLoad;
      }
      return officeLoadPromise;
    }
    function syncNativeOfficePreview() {
      if (disposed || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) {
        try { globalThis.__agyOfficePreview?.dispose?.(); } catch {}
        return false;
      }
      return Boolean(globalThis.__agyOfficePreview?.sync?.({
        options,
        request,
        revealFile: revealLocalUriViaNative,
        text: uiText,
        adapter,
        notify
      }));
    }
    function scheduleOfficePreviewSync(delay = 60) {
      if (disposed || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) return;
      if (officeSyncTimer) { clearTimeout(officeSyncTimer); officeSyncTimer = null; }
      if (officeSyncFollowupTimer) { clearTimeout(officeSyncFollowupTimer); officeSyncFollowupTimer = null; }
      const epoch = officeEpoch;
      const syncAndFollowup = () => {
        syncNativeOfficePreview();
        if (officeSyncFollowupTimer) clearTimeout(officeSyncFollowupTimer);
        officeSyncFollowupTimer = setTimeout(() => {
          officeSyncFollowupTimer = null;
          if (!disposed && epoch === officeEpoch && options.enabled && options.officePreview === true && !isOfficeSshWindow()) {
            syncNativeOfficePreview();
          }
        }, 200);
      };
      officeSyncTimer = setTimeout(() => {
        officeSyncTimer = null;
        if (disposed || epoch !== officeEpoch || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) return;
        if (globalThis.__agyOfficePreview) {
          syncAndFollowup();
          return;
        }
        void ensureOfficeLoaded().then(ok => {
          if (ok && !disposed && epoch === officeEpoch && options.enabled && options.officePreview === true && !isOfficeSshWindow()) {
            syncAndFollowup();
          }
        }).catch(() => {});
      }, delay);
    }
    async function openOfficePreview(uri, source) {
      if (disposed || !options.enabled || options.officePreview !== true || isOfficeSshWindow() || !isOfficeFileUri(uri)) return;
      const epoch = officeEpoch;
      try {
        const ok = await ensureOfficeLoaded();
        if (!ok || disposed || epoch !== officeEpoch || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) return;
        await globalThis.__agyOfficePreview?.openNativeTabOrSync?.({
          uri,
          source,
          options,
          request,
          revealFile: revealLocalUriViaNative,
          text: uiText,
          adapter,
          notify
        });
      } catch (error) {
        if (!disposed && epoch === officeEpoch) {
          notify?.({ title: uiText('加载文档失败', 'Failed to load document'), message: error?.message || '', tag: 'agy-office-error' });
        }
      }
    }
    function isOfficeTabId(raw) {
      const value = String(raw || '').trim();
      if (!value.startsWith('file__')) return false;
      const tail = value.slice(6);
      if (OFFICE_EXT_RE.test(tail)) return true;
      try {
        return OFFICE_EXT_RE.test(decodeURIComponent(tail));
      } catch {
        return false;
      }
    }
    function hasActiveOfficeTabCandidate() {
      try {
        const queryTab = new URLSearchParams(globalThis.location?.search || '').get('tab') || '';
        if (isOfficeTabId(queryTab)) return true;
      } catch {}
      for (const node of document.querySelectorAll?.('[data-active-tab-id^="file__"]') || []) {
        if (isOfficeTabId(node.getAttribute?.('data-active-tab-id'))) return true;
      }
      for (const tab of document.querySelectorAll?.('button[data-tab-id^="file__"]') || []) {
        const tabId = String(tab.getAttribute?.('data-tab-id') || '');
        if (!isOfficeTabId(tabId)) continue;
        const hostActive = String(tab.closest?.('[data-active-tab-id]')?.getAttribute?.('data-active-tab-id') || '');
        if (hostActive) {
          if (tabId === hostActive) return true;
          continue;
        }
        const isActive = tab.getAttribute?.('aria-selected') === 'true' ||
          tab.getAttribute?.('data-active') === 'true' ||
          (tab.classList ? tab.classList.contains('bg-secondary') : /(?:^|\s)bg-secondary(?:\s|$)/.test(String(tab.className || '')));
        if (isActive) return true;
      }
      for (const tab of document.querySelectorAll?.('[role="tab"][aria-selected="true"], [role="tab"][data-state="active"]') || []) {
        const tid = String(tab.getAttribute?.('data-testid') || '');
        if (tid.startsWith('tab-file__')) {
          const p = tid.slice('tab-file__'.length);
          if (OFFICE_EXT_RE.test(p)) return true;
        }
        const label = String(tab.textContent || '').trim();
        if (OFFICE_EXT_RE.test(label)) return true;
      }
      const fileView = document.querySelector?.('[data-testid="file-view"]');
      if (!fileView) return false;
      const probe = fileView.querySelector?.('[data-uri^="file://"], a[href^="file://"]');
      const u = probe?.getAttribute?.('data-uri') || probe?.getAttribute?.('href') || '';
      return isOfficeFileUri(u);
    }
    function scanNativeOfficeFileView() {
      if (disposed || !options.enabled || options.officePreview !== true || isOfficeSshWindow()) {
        if (globalThis.__agyOfficePreview?.isActive?.()) {
          try { globalThis.__agyOfficePreview.dispose(); } catch {}
        }
        return;
      }
      if (globalThis.__agyOfficePreview) {
        syncNativeOfficePreview();
        return;
      }
      if (!hasActiveOfficeTabCandidate()) return;
      const epoch = officeEpoch;
      void ensureOfficeLoaded().then(ok => {
        if (ok && !disposed && epoch === officeEpoch && options.enabled && options.officePreview === true && !isOfficeSshWindow()) {
          syncNativeOfficePreview();
        }
      }).catch(() => {});
    }
    function OfficeFileMenuIcon({ kind }) {
      const color = kind === 'word' ? '#2563EB' : '#16A34A';
      return h('svg', { viewBox: '0 0 24 24', fill: 'none', style: { width: 16, height: 16, flexShrink: 0, display: 'inline-block' }, 'aria-hidden': true },
        h('rect', { x: 3.5, y: 3, width: 17, height: 18, rx: 3, stroke: color, strokeWidth: 1.8, fill: `color-mix(in srgb,${color} 12%,transparent)` }),
        kind === 'word'
          ? [
              h('line', { key: 'l1', x1: 7.5, y1: 8.5, x2: 16.5, y2: 8.5, stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' }),
              h('line', { key: 'l2', x1: 7.5, y1: 12.5, x2: 16.5, y2: 12.5, stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' }),
              h('line', { key: 'l3', x1: 7.5, y1: 16.5, x2: 13, y2: 16.5, stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' })
            ]
          : [
              h('line', { key: 'h1', x1: 3.5, y1: 9.5, x2: 20.5, y2: 9.5, stroke: color, strokeWidth: 1.5 }),
              h('line', { key: 'h2', x1: 3.5, y1: 15, x2: 20.5, y2: 15, stroke: color, strokeWidth: 1.5 }),
              h('line', { key: 'v1', x1: 10.5, y1: 9.5, x2: 10.5, y2: 21, stroke: color, strokeWidth: 1.5 })
            ]);
    }
    const localHtmlBarSelector = '[data-testid="browser-url-bar"]';
    const localHtmlEnabled = () => !disposed && options.enabled && options.localHtmlPreview === true &&
      !isRemoteSshWindow() && !isOfficeSshWindow();

    function isLocalHtmlPath(value) {
      if (typeof value !== 'string') return false;
      if (/^file:\/\//i.test(value)) {
        try {
          const uri = new URL(value);
          return !uri.hostname && /\.html?$/i.test(decodeURIComponent(uri.pathname));
        } catch { return false; }
      }
      return /^(?:\/(?!\/)|[a-z]:[\\/])/i.test(value) && /\.html?$/i.test(value);
    }

    async function openLocalHtml(filePath) {
      const signal = localHtmlController?.signal;
      const active = () => signal && !signal.aborted && localHtmlEnabled();
      if (!active()) return false;
      try {
        const result = await request('htmlPreview.register', { filePath });
        if (!active()) return false;
        if (result?.ok && await adapter.openUrlInBrowserPane?.(result.url)) return true;
      } catch (error) {
        if (!active()) return false;
        if (error?.code === 'HTML_PREVIEW_LOCAL_ONLY') {
          notify?.({ title: uiText('本地 HTML 预览仅适用于本地窗口', 'Local HTML preview is only available in local windows'), tag: 'agy-local-html-error' });
          return false;
        }
      }
      if (active()) notify?.({
        title: uiText('无法打开本地 HTML', 'Could not open local HTML'),
        message: uiText('请检查文件路径和大小（最大 25 MB），然后重试。', 'Check the file path and size (up to 25 MB), then try again.'),
        tag: 'agy-local-html-error'
      });
      return false;
    }

    function mountLocalHtmlToolbar(bar) {
      const root = document.createElement('span');
      root.setAttribute('data-agy-powertools-root', 'local-html');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'HTML';
      button.setAttribute('data-testid', 'agy-open-local-html-btn');
      button.setAttribute('data-agy-powertools-root', 'local-html-button');
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.html,.htm,text/html';
      picker.hidden = true;
      const form = document.createElement('form');
      form.className = 'agy-local-html-path';
      form.hidden = true;
      form.setAttribute('popover', 'auto');
      const label = document.createElement('label');
      const caption = document.createElement('span');
      const pathInput = document.createElement('input');
      pathInput.type = 'text';
      pathInput.name = 'filePath';
      pathInput.autocomplete = 'off';
      pathInput.spellcheck = false;
      const submit = document.createElement('button');
      submit.type = 'submit';
      const hint = document.createElement('div');
      hint.id = 'agy-local-html-path-message-' + ++localHtmlToolbarId;
      hint.setAttribute('role', 'status');
      pathInput.setAttribute('aria-describedby', hint.id);
      label.append(caption, pathInput);
      form.append(label, submit, hint);
      root.append(button, picker, form);
      bar.after(root);

      const controller = new AbortController();
      const listener = { signal: controller.signal };
      const hidePath = () => {
        if (form.hidden) return;
        const restoreFocus = form.contains(document.activeElement);
        if (typeof form.hidePopover === 'function' && form.matches(':popover-open')) form.hidePopover();
        form.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (restoreFocus) button.focus();
      };
      const showPath = () => {
        hint.textContent = '';
        form.hidden = false;
        const { bottom, right } = button.getBoundingClientRect();
        form.style.setProperty('--agy-html-path-top', Math.round(bottom + 4) + 'px');
        form.style.setProperty('--agy-html-path-right', Math.max(4, window.innerWidth - right) + 'px');
        form.showPopover?.();
        button.setAttribute('aria-expanded', 'true');
        pathInput.focus();
      };
      button.addEventListener('click', () => {
        if (!form.hidden) { hidePath(); return; }
        if (typeof globalThis.electronNative?.getPathForFile !== 'function') { showPath(); return; }
        picker.value = '';
        picker.click();
      }, listener);
      picker.addEventListener('change', () => {
        const file = picker.files?.[0];
        if (!file) return;
        let filePath;
        try { filePath = globalThis.electronNative?.getPathForFile?.(file); } catch {}
        if (filePath) void openLocalHtml(filePath);
        else showPath();
      }, listener);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const filePath = pathInput.value.trim();
        if (!isLocalHtmlPath(filePath)) {
          hint.textContent = uiText('请输入 .html 或 .htm 文件的绝对路径。', 'Enter the full path to an .html or .htm file.');
          pathInput.setAttribute('aria-invalid', 'true');
          pathInput.focus();
          return;
        }
        hint.textContent = '';
        pathInput.removeAttribute('aria-invalid');
        submit.disabled = true;
        const opened = await openLocalHtml(filePath);
        submit.disabled = false;
        if (opened && root.isConnected) hidePath();
      }, listener);
      form.addEventListener('toggle', event => { if (event.newState === 'closed') hidePath(); }, listener);
      root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !form.hidden) {
          event.preventDefault();
          event.stopPropagation();
          hidePath();
        }
      }, listener);
      return {
        root,
        dispose() { controller.abort(); root.remove(); },
        updateLabels() {
          const title = uiText('打开本地 HTML', 'Open local HTML');
          if (button.title === title) return;
          button.title = title;
          button.setAttribute('aria-label', title);
          button.setAttribute('aria-expanded', String(!form.hidden));
          caption.textContent = uiText('本地 HTML 路径', 'Local HTML path');
          submit.textContent = title;
        }
      };
    }

    function syncLocalHtmlPreview() {
      if (!localHtmlEnabled()) {
        if (localHtmlController) closeFileContextMenu();
        localHtmlController?.abort();
        localHtmlController = null;
        for (const toolbar of localHtmlToolbars.values()) toolbar.dispose();
        localHtmlToolbars.clear();
        return;
      }
      if (!localHtmlController) {
        localHtmlController = new AbortController();
        document.addEventListener('submit', event => {
          if (!event.target?.matches?.(localHtmlBarSelector) || !localHtmlEnabled()) return;
          const filePath = event.target.querySelector('[data-testid="browser-url-input"]')?.value?.trim();
          if (!isLocalHtmlPath(filePath) || !adapter.isBrowserPaneAvailable?.()) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          void openLocalHtml(filePath);
        }, { capture: true, signal: localHtmlController.signal });
      }
      for (const [bar, toolbar] of localHtmlToolbars) {
        if (bar.isConnected && toolbar.root.isConnected && toolbar.root.previousElementSibling === bar) continue;
        toolbar.dispose();
        localHtmlToolbars.delete(bar);
      }
      for (const bar of document.querySelectorAll(localHtmlBarSelector)) {
        if (!localHtmlToolbars.has(bar) && adapter.isBrowserPaneAvailable?.()) {
          localHtmlToolbars.set(bar, mountLocalHtmlToolbar(bar));
        }
        localHtmlToolbars.get(bar)?.updateLabels();
      }
    }

    let openWithAppsCache = null;
    function FileContextMenu({ x, y, uri, isDirectory = false, source, onClose }) {
      const [open, setOpen] = R.useState(false);
      const [subOpen, setSubOpen] = R.useState(false);
      const [subPos, setSubPos] = R.useState(null);
      const [apps, setApps] = R.useState(() => openWithAppsCache);
      const subTimerRef = R.useRef(null);
      const subHoverRef = R.useRef(false);
      const rowRef = R.useRef(null);
      R.useLayoutEffect(() => { setOpen(true); }, []);
      R.useEffect(() => {
        let alive = true;
        void request('file.openWithList').then(res => {
          if (!alive) return;
          const list = Array.isArray(res?.apps) ? res.apps : [];
          if (!res?.sshUnsupported) openWithAppsCache = list;
          setApps(list);
        }).catch(() => { if (alive && !apps) setApps([]); });
        return () => { alive = false; clearTimeout(subTimerRef.current); };
      }, []);
      const attachToChat = async () => {
        onClose();
        try {
          const res = await request('file.attach', { uri, isDirectory: Boolean(isDirectory) });
          await adapter.attachFileToComposer?.(res, source);
        } catch (error) {
          notify?.({ title: t('引用到输入框失败'), message: error.message, tag: 'agy-file-action-error' });
        }
      };
      const runAction = async (method, errorKey, successKey, extra = {}) => {
        onClose();
        try {
          const res = method === 'file.reveal'
            ? await revealLocalUriViaNative(uri)
            : (method === 'file.openWith' && extra?.appId === 'explorer' && canUseNativeReveal())
              ? await revealLocalUriViaNative(uri)
              : await request(method, { uri, ...extra });
          if (successKey) notify?.({ title: t(successKey), message: res?.path || '', tag: 'agy-file-action-ok' });
        } catch (error) {
          notify?.({ title: t(errorKey), message: error.message, tag: 'agy-file-action-error' });
        }
      };
      const copyPath = async () => {
        onClose();
        try {
          const res = await request('file.path', { uri });
          await navigator.clipboard.writeText(res.path);
          notify?.({ title: uiText('已复制文件路径', 'File path copied'), message: res.path, tag: 'agy-file-action-ok' });
        } catch (error) {
          notify?.({ title: t('复制路径失败'), message: error.message, tag: 'agy-file-action-error' });
        }
      };
      const appLabel = app => app.id === 'default' ? uiText('默认应用', 'Default app')
        : app.id === 'explorer' ? (app.label === 'Finder' ? uiText('访达', 'Finder') : app.label === 'File Explorer' ? uiText('文件资源管理器', 'File Explorer') : uiText('文件管理器', 'File Manager'))
        : app.id === 'terminal' && app.label === 'Terminal' ? uiText('终端', 'Terminal')
        : app.label;
      const openSubmenu = () => {
        clearTimeout(subTimerRef.current);
        const rect = rowRef.current?.getBoundingClientRect?.();
        if (rect) {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const subW = 204;
          const estH = Math.min(340, ((apps?.length || 4) * 32) + 18);
          const left = rect.right + 4 + subW <= vw ? rect.right + 4 : Math.max(8, rect.left - subW - 4);
          const top = Math.max(8, Math.min(rect.top - 4, vh - estH - 8));
          setSubPos({ left, top });
        }
        setSubOpen(true);
      };
      const scheduleCloseSubmenu = () => {
        subHoverRef.current = false;
        clearTimeout(subTimerRef.current);
        subTimerRef.current = setTimeout(() => setSubOpen(false), 160);
      };
      const keepSubmenu = () => { subHoverRef.current = true; clearTimeout(subTimerRef.current); };
      const list = Array.isArray(apps) ? apps : [];
      const editors = list.filter(a => a.kind === 'editor');
      const others = list.filter(a => a.kind !== 'editor');
      const canOfficePreview = Boolean(options.officePreview === true && !isDirectory && !isOfficeSshWindow() && isOfficeFileUri(uri));
      const canLocalHtmlPreview = !isDirectory && localHtmlEnabled() && isLocalHtmlPath(uri) && adapter.isBrowserPaneAvailable?.();
      const officeKind = canOfficePreview ? officeKindForUri(uri) : '';
      const renderAppBtn = app => h('button', {
        key: app.id,
        type: 'button',
        role: 'menuitem',
        'data-testid': `agy-file-open-with-${app.id}`,
        style: { display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '6px 10px', border: 0, borderRadius: 6, background: 'transparent', color: 'var(--foreground)', font: 'inherit', fontSize: 13, lineHeight: '18px', textAlign: 'left', cursor: 'pointer', whiteSpace: 'nowrap' },
        onMouseEnter: e => { e.currentTarget.style.background = 'var(--secondary)'; },
        onMouseLeave: e => { e.currentTarget.style.background = 'transparent'; },
        onClick: () => { subHoverRef.current = false; void runAction('file.openWith', '打开文件失败', '', { appId: app.id }); }
      }, h(OpenWithAppIcon, { icon: app.icon }), h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, appLabel(app)));
      return h(R.Fragment, null,
        h(HC, {
          open,
          onOpenChange: next => { if (!next && !subHoverRef.current) onClose(); },
          placement: 'bottom-start',
          disableMobileSheet: true
        },
          h(IC, { asChild: true }, h('span', {
            'aria-hidden': true,
            style: { position: 'fixed', left: x, top: y, width: 1, height: 1, pointerEvents: 'none' }
          })),
          h(JC, { className: '!w-52', arrowNavigable: true, 'data-testid': 'agy-file-context-menu', role: 'menu' },
            canLocalHtmlPreview && h(KC, { asChild: true }, h(GC, {
              icon: h(dq, { name: 'language', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-local-html-preview',
              onClick: () => { onClose(); void openLocalHtml(uri); }
            }, uiText('在内置浏览器中打开', 'Open in built-in browser'))),
            canOfficePreview && h(KC, { asChild: true }, h(GC, {
              icon: h(OfficeFileMenuIcon, { kind: officeKind }),
              'data-testid': 'agy-file-office-preview',
              onClick: () => { onClose(); void openOfficePreview(uri, source); }
            }, officeKind === 'word' ? uiText('预览文档', 'Preview document') : uiText('预览表格', 'Preview spreadsheet'))),
            h(KC, { asChild: true }, h(GC, {
              icon: h(dq, { name: 'attach_file', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-attach-chat',
              onClick: () => { void attachToChat(); }
            }, t('引用到输入框'))),
            h('div', {
              ref: rowRef,
              onMouseEnter: openSubmenu,
              onMouseLeave: scheduleCloseSubmenu
            }, h(GC, {
              icon: h(dq, { name: 'open_in_new', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-open-with',
              onClick: e => { e?.preventDefault?.(); e?.stopPropagation?.(); openSubmenu(); }
            }, h('span', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8 } },
              h('span', null, uiText('打开方式', 'Open with')),
              h(dq, { name: 'chevron_right', size: 15, className: 'shrink-0 text-muted-foreground' })))),
            h(KC, { asChild: true }, h(GC, {
              icon: h(dq, { name: 'folder_open', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-open-folder',
              onClick: () => { void runAction('file.reveal', '打开文件夹失败'); }
            }, t('打开所在文件夹'))),
            h(KC, { asChild: true }, h(GC, {
              icon: h(dq, { name: 'file_copy', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-copy-file',
              onClick: () => { void runAction('file.copy', '复制文件失败', '已复制文件'); }
            }, t('复制文件'))),
            h(KC, { asChild: true }, h(GC, {
              icon: h(dq, { name: 'link', size: 16, className: 'shrink-0 text-secondary-foreground' }),
              'data-testid': 'agy-file-copy-path',
              onClick: () => { void copyPath(); }
            }, t('复制路径'))))),
        subOpen && subPos && h('div', {
          role: 'menu',
          'data-testid': 'agy-file-open-with-submenu',
          'data-agy-powertools-root': 'file-menu-sub',
          onMouseEnter: keepSubmenu,
          onPointerEnter: keepSubmenu,
          onPointerDown: keepSubmenu,
          onMouseLeave: scheduleCloseSubmenu,
          onMouseDown: e => { keepSubmenu(); e.stopPropagation(); },
          style: {
            position: 'fixed', left: subPos.left, top: subPos.top, zIndex: 6200,
            minWidth: 188, maxWidth: 240, maxHeight: 340, overflowY: 'auto',
            padding: 4, borderRadius: 10, border: '1px solid var(--border)',
            background: 'var(--card)', color: 'var(--foreground)',
            boxShadow: '0 10px 28px rgba(0,0,0,.22)',
            display: 'flex', flexDirection: 'column', gap: 1
          }
        },
          apps === null
            ? h('div', { style: { padding: '6px 10px', fontSize: 12, color: 'var(--muted-foreground)' } }, uiText('正在探测本机应用…', 'Detecting installed apps…'))
            : !list.length
              ? h('div', { style: { padding: '6px 10px', fontSize: 12, color: 'var(--muted-foreground)' } }, uiText('当前窗口不支持本地打开', 'Cannot open locally in this window'))
              : [
                  ...editors.map(renderAppBtn),
                  editors.length > 0 && others.length > 0 && h('div', { key: 'sep', style: { height: 1, margin: '4px 6px', background: 'var(--border)' } }),
                  ...others.map(renderAppBtn)
                ]));
    }
    function showFileContextMenu({ x, y, uri, isDirectory = false, source }) {
      closeConversationContextMenu();
      closeFileContextMenu();
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'file-menu';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      const menuController = new AbortController();
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        menuController.abort();
        if (activeFileMenuCleanup === cleanup) activeFileMenuCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeFileMenuCleanup = cleanup;
      document.addEventListener('keydown', e => { if (e.key === 'Escape') cleanup(); }, { capture: true, signal: menuController.signal });
      document.addEventListener('scroll', e => { if (!e.target?.closest?.('[data-testid="agy-file-context-menu"],[data-testid="agy-file-open-with-submenu"]')) cleanup(); }, { capture: true, signal: menuController.signal });
      window.addEventListener('resize', cleanup, { signal: menuController.signal });
      window.addEventListener('blur', cleanup, { signal: menuController.signal });
      const menu = h(FileContextMenu, { x, y, uri, isDirectory, source, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(menu, sourceEl) : menu;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    const detectImageMime = (bytes, fallback = 'image/png') => {
      if (bytes && bytes.length >= 12) {
        if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
        if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
        if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
        if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
      }
      return /^image\/[a-z0-9.+-]+$/i.test(String(fallback || '')) ? String(fallback).toLowerCase() : 'image/png';
    };
    const imageExtForMime = mime => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' })[mime] || 'png';
    const bytesToBase64 = bytes => {
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      return btoa(binary);
    };
    const imageFilename = (img, mime) => {
      const ext = imageExtForMime(mime);
      const src = String(img?.currentSrc || img?.getAttribute?.('src') || img?.src || '');
      if (src && !src.startsWith('data:') && !src.startsWith('blob:')) {
        try {
          const base = decodeURIComponent(new URL(src, location?.href || 'http://127.0.0.1').pathname.split('/').pop() || '').replace(/[\\/:*?"<>|]+/g, '').trim();
          if (base && /\.[a-z0-9]{2,5}$/i.test(base)) return base;
        } catch {}
      }
      const alt = String(img?.alt || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 48);
      if (alt && !/^user-uploaded-media/i.test(alt)) return /\.[a-z0-9]{2,5}$/i.test(alt) ? alt : `${alt}.${ext}`;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      return `image-${stamp}.${ext}`;
    };
    const renderImgToCanvasBlob = (img, mime = 'image/png') => new Promise((resolve, reject) => {
      try {
        const w = img?.naturalWidth || img?.width || 0;
        const h = img?.naturalHeight || img?.height || 0;
        if (!w || !h) { reject(new Error(uiText('图片尚未加载完成', 'Image not loaded'))); return; }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx2d = canvas.getContext('2d');
        if (!ctx2d) { reject(new Error(uiText('无法读取图像数据', 'Canvas unavailable'))); return; }
        ctx2d.drawImage(img, 0, 0, w, h);
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(uiText('图像导出失败', 'Failed to export image'))), mime);
      } catch (err) { reject(err); }
    });
    const extractImagePayload = async img => {
      const src = String(img?.currentSrc || img?.getAttribute?.('src') || img?.src || '').trim();
      if (!src) throw new Error(uiText('未找到图片来源', 'Image source unavailable'));
      const dataMatch = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/i.exec(src);
      if (dataMatch) {
        const declared = dataMatch[1] || 'image/png';
        let bytes;
        if (dataMatch[2]) {
          const raw = atob(dataMatch[3].replace(/\s+/g, ''));
          bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        } else {
          const decoded = decodeURIComponent(dataMatch[3]);
          bytes = new TextEncoder().encode(decoded);
        }
        const mimeType = detectImageMime(bytes, declared);
        const blob = typeof Blob === 'function' ? new Blob([bytes], { type: mimeType }) : null;
        return { bytes, blob, mimeType, base64: bytesToBase64(bytes), name: imageFilename(img, mimeType) };
      }
      try {
        const resp = await fetch(src);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const mimeType = detectImageMime(bytes, resp.headers?.get?.('content-type')?.split(';')[0] || 'image/png');
        const blob = typeof Blob === 'function' ? new Blob([bytes], { type: mimeType }) : null;
        return { bytes, blob, mimeType, base64: bytesToBase64(bytes), name: imageFilename(img, mimeType) };
      } catch {
        const blob = await renderImgToCanvasBlob(img, 'image/png');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return { bytes, blob, mimeType: 'image/png', base64: bytesToBase64(bytes), name: imageFilename(img, 'image/png') };
      }
    };
    const ensurePngBlob = async (payload, img) => {
      if (payload.mimeType === 'image/png' && payload.blob) return payload.blob;
      if (typeof createImageBitmap === 'function' && payload.blob) {
        try {
          const bmp = await createImageBitmap(payload.blob);
          const canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          canvas.getContext('2d').drawImage(bmp, 0, 0);
          bmp.close?.();
          return await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNG encode failed')), 'image/png'));
        } catch {}
      }
      return renderImgToCanvasBlob(img, 'image/png');
    };
    const findChatMediaImage = target => {
      if (!target || typeof target.closest !== 'function') return null;
      const step = target.closest('[data-testid="user-input-step"],[data-testid="agent-response"]');
      if (!step) return null;
      if (target.closest('[data-uri^="file://"],a[href^="file://"]')) return null;
      let img = target.closest('img');
      if (!img) {
        const mediaBtn = target.closest('[data-testid="user-message-media-scroll"] button');
        img = mediaBtn?.querySelector?.('img') || null;
      }
      if (!img) return null;
      if (img.closest?.('[data-uri^="file://"],a[href^="file://"]')) return null;
      const src = String(img.currentSrc || img.getAttribute?.('src') || img.src || '').trim();
      if (!src || src.includes('/symbols-icons/')) return null;
      return img;
    };
    function MediaContextMenu({ x, y, img, source, onClose }) {
      const [open, setOpen] = R.useState(false);
      R.useLayoutEffect(() => { setOpen(true); }, []);
      const attachToChat = async () => {
        onClose();
        try {
          const payload = await extractImagePayload(img);
          const file = typeof File === 'function' && payload.blob
            ? new File([payload.blob], payload.name, { type: payload.mimeType })
            : null;
          await adapter.attachFileToComposer?.({
            mode: 'media',
            file,
            base64: payload.base64,
            name: payload.name,
            mimeType: payload.mimeType
          }, source);
        } catch (error) {
          notify?.({ title: t('引用到输入框失败'), message: error?.message || '', tag: 'agy-file-action-error' });
        }
      };
      const copyImage = async () => {
        onClose();
        try {
          const payload = await extractImagePayload(img);
          const pngBlob = await ensurePngBlob(payload, img);
          if (typeof navigator?.clipboard?.write !== 'function' || typeof ClipboardItem !== 'function') {
            throw new Error(uiText('当前环境不支持写入剪贴板图片', 'Copying images to the clipboard is not supported in this environment'));
          }
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
          notify?.({ title: t('已复制图片'), message: '', tag: 'agy-file-action-ok' });
        } catch (error) {
          notify?.({ title: t('复制图片失败'), message: error?.message || '', tag: 'agy-file-action-error' });
        }
      };
      const saveImage = async () => {
        onClose();
        try {
          const payload = await extractImagePayload(img);
          const url = payload.blob && typeof URL?.createObjectURL === 'function'
            ? URL.createObjectURL(payload.blob)
            : `data:${payload.mimeType};base64,${payload.base64}`;
          const link = document.createElement('a');
          link.href = url;
          link.download = payload.name;
          link.style.display = 'none';
          document.body.appendChild(link);
          link.click();
          link.remove();
          if (url.startsWith('blob:')) setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 1500);
          notify?.({ title: t('已保存图片'), message: payload.name, tag: 'agy-file-action-ok' });
        } catch (error) {
          notify?.({ title: t('保存图片失败'), message: error?.message || '', tag: 'agy-file-action-error' });
        }
      };
      return h(HC, {
        open,
        onOpenChange: next => { if (!next) onClose(); },
        placement: 'bottom-start',
        disableMobileSheet: true
      },
        h(IC, { asChild: true }, h('span', {
          'aria-hidden': true,
          style: { position: 'fixed', left: x, top: y, width: 1, height: 1, pointerEvents: 'none' }
        })),
        h(JC, { className: '!w-52', arrowNavigable: true, 'data-testid': 'agy-media-context-menu', role: 'menu' },
          h(KC, { asChild: true }, h(GC, {
            icon: h(dq, { name: 'attach_file', size: 16, className: 'shrink-0 text-secondary-foreground' }),
            'data-testid': 'agy-media-attach-chat',
            onClick: () => { void attachToChat(); }
          }, t('引用到输入框'))),
          h(KC, { asChild: true }, h(GC, {
            icon: h(dq, { name: 'content_copy', size: 16, className: 'shrink-0 text-secondary-foreground' }),
            'data-testid': 'agy-media-copy-image',
            onClick: () => { void copyImage(); }
          }, t('复制图片'))),
          h(KC, { asChild: true }, h(GC, {
            icon: h(dq, { name: 'download', size: 16, className: 'shrink-0 text-secondary-foreground' }),
            'data-testid': 'agy-media-save-image',
            onClick: () => { void saveImage(); }
          }, t('保存图片')))));
    }
    function showMediaContextMenu({ x, y, img, source }) {
      closeConversationContextMenu();
      closeFileContextMenu();
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'file-menu';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      const menuController = new AbortController();
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        menuController.abort();
        if (activeFileMenuCleanup === cleanup) activeFileMenuCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeFileMenuCleanup = cleanup;
      document.addEventListener('keydown', e => { if (e.key === 'Escape') cleanup(); }, { capture: true, signal: menuController.signal });
      document.addEventListener('scroll', e => { if (!e.target?.closest?.('[data-testid="agy-media-context-menu"]')) cleanup(); }, { capture: true, signal: menuController.signal });
      window.addEventListener('resize', cleanup, { signal: menuController.signal });
      window.addEventListener('blur', cleanup, { signal: menuController.signal });
      const menu = h(MediaContextMenu, { x, y, img, source, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(menu, sourceEl) : menu;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    function ConversationRenameDialog({ conversationId, initialTitle, onRenameHandler, onClose }) {
      const [val, setVal] = R.useState(initialTitle || '');
      const [saving, setSaving] = R.useState(false);
      const [errorMsg, setErrorMsg] = R.useState('');
      const inputRef = R.useRef(null);
      const aliveRef = R.useRef(true);
      R.useEffect(() => {
        aliveRef.current = true;
        const el = inputRef.current;
        if (el) {
          el.focus?.();
          el.select?.();
        }
        const tId = setTimeout(() => {
          if (!aliveRef.current) return;
          inputRef.current?.focus?.();
          inputRef.current?.select?.();
        }, 25);
        return () => { aliveRef.current = false; clearTimeout(tId); };
      }, []);
      R.useEffect(() => {
        const onEsc = e => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          if (!saving) onClose();
        };
        document.addEventListener('keydown', onEsc, { capture: true });
        return () => document.removeEventListener('keydown', onEsc, { capture: true });
      }, [saving, onClose]);
      const submit = async e => {
        e?.preventDefault?.();
        const trimmed = String(val || '').trim();
        if (!trimmed || saving) return;
        if (trimmed === String(initialTitle || '').trim()) { onClose(); return; }
        setSaving(true);
        setErrorMsg('');
        try {
          if (typeof onRenameHandler === 'function') {
            await onRenameHandler(trimmed);
            await adapter.renameConversation?.(conversationId, trimmed).catch(() => {});
          } else {
            const res = await adapter.renameConversation?.(conversationId, trimmed);
            if (!res || res.ok === false) throw new Error(res?.error || uiText('重命名会话失败', 'Failed to rename conversation'));
          }
          sidebarMonitor?.sync?.(true);
          setTimeout(() => { if (!disposed) sidebarMonitor?.sync?.(true); }, 250);
          onClose();
        } catch (err) {
          if (!aliveRef.current) return;
          const msg = err?.message || uiText('重命名会话失败', 'Failed to rename conversation');
          setErrorMsg(msg);
          setSaving(false);
        }
      };
      return h('div', {
        'data-testid': 'agy-conv-rename-dialog',
        style: {
          position: 'fixed', top: 0, left: 0,
          width: 'var(--agy-viewport-width, 100vw)', height: 'var(--agy-viewport-height, 100vh)',
          zIndex: 99980, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.42)', padding: 16, boxSizing: 'border-box'
        },
        onMouseDown: e => { if (e.target === e.currentTarget && !saving) onClose(); }
      },
        h('form', {
          onSubmit: submit,
          style: {
            width: 'min(400px, calc(var(--agy-viewport-width, 100vw) - 32px))',
            background: 'var(--card)', color: 'var(--foreground)',
            border: '1px solid var(--border)', borderRadius: 12,
            boxShadow: '0 16px 40px rgba(0,0,0,0.28)', padding: 16,
            display: 'flex', flexDirection: 'column', gap: 12
          },
          onMouseDown: e => e.stopPropagation()
        },
          h('div', { style: { fontSize: 14, fontWeight: 600 } }, uiText('重命名会话', 'Rename conversation')),
          h('input', {
            ref: inputRef,
            type: 'text',
            autoFocus: true,
            value: val,
            disabled: saving,
            'data-testid': 'agy-conv-rename-input',
            onChange: e => setVal(e.target.value),
            onKeyDown: e => { if (e.key !== 'Escape') e.stopPropagation(); },
            style: {
              width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8,
              border: '1px solid var(--border)', background: 'var(--background)',
              color: 'var(--foreground)', fontSize: 13, outline: 'none'
            }
          }),
          errorMsg && h('div', { style: { fontSize: 12, color: 'var(--destructive, var(--error, #ef4444))', overflowWrap: 'anywhere', wordBreak: 'break-word' } }, errorMsg),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } },
            h('button', {
              type: 'button',
              disabled: saving,
              onClick: onClose,
              style: {
                padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
                background: 'var(--secondary)', color: 'var(--foreground)', fontSize: 12.5, cursor: saving ? 'default' : 'pointer'
              }
            }, uiText('取消', 'Cancel')),
            h('button', {
              type: 'submit',
              disabled: saving || !String(val || '').trim(),
              'data-testid': 'agy-conv-rename-submit',
              style: {
                padding: '6px 12px', borderRadius: 8, border: 'none',
                background: 'var(--primary)', color: 'var(--primary-foreground, #fff)',
                fontSize: 12.5, fontWeight: 500,
                opacity: (saving || !String(val || '').trim()) ? 0.55 : 1,
                cursor: (saving || !String(val || '').trim()) ? 'default' : 'pointer'
              }
            }, uiText('保存', 'Save')))));
    }
    function openConversationRenameDialog({ conversationId, initialTitle, onRenameHandler, source }) {
      closeConversationRenameDialog();
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'conv-rename-modal';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (activeConvRenameCleanup === cleanup) activeConvRenameCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeConvRenameCleanup = cleanup;
      const dialog = h(ConversationRenameDialog, { conversationId, initialTitle, onRenameHandler, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(dialog, sourceEl) : dialog;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    function ConversationDeleteDialog({ conversationId, title, onDeleteHandler, onClose }) {
      const [deleting, setDeleting] = R.useState(false);
      const [errorMsg, setErrorMsg] = R.useState('');
      const aliveRef = R.useRef(true);
      R.useEffect(() => {
        aliveRef.current = true;
        const onEsc = e => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          if (!deleting) onClose();
        };
        document.addEventListener('keydown', onEsc, { capture: true });
        return () => { aliveRef.current = false; document.removeEventListener('keydown', onEsc, { capture: true }); };
      }, [deleting, onClose]);
      const confirmDelete = async () => {
        if (deleting) return;
        setDeleting(true);
        setErrorMsg('');
        try {
          if (typeof onDeleteHandler === 'function') {
            await onDeleteHandler();
          } else {
            const res = await adapter.deleteConversation?.(conversationId);
            if (!res || res.ok === false) throw new Error(res?.error || uiText('删除会话失败', 'Failed to delete conversation'));
          }
          unfocusedFinishedIds.delete(conversationId);
          sidebarMonitor?.clearRetained?.(conversationId);
          sidebarMonitor?.sync?.(true);
          syncTaskbarBadge();
          onClose();
        } catch (err) {
          if (!aliveRef.current) return;
          setErrorMsg(err?.message || uiText('删除会话失败', 'Failed to delete conversation'));
          setDeleting(false);
        }
      };
      return h('div', {
        'data-testid': 'agy-conv-delete-dialog',
        style: {
          position: 'fixed', top: 0, left: 0,
          width: 'var(--agy-viewport-width, 100vw)', height: 'var(--agy-viewport-height, 100vh)',
          zIndex: 99980, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.42)', padding: 16, boxSizing: 'border-box'
        },
        onMouseDown: e => { if (e.target === e.currentTarget && !deleting) onClose(); }
      },
        h('div', {
          style: {
            width: 'min(400px, calc(var(--agy-viewport-width, 100vw) - 32px))',
            background: 'var(--card)', color: 'var(--foreground)',
            border: '1px solid var(--border)', borderRadius: 12,
            boxShadow: '0 16px 40px rgba(0,0,0,0.28)', padding: 16,
            display: 'flex', flexDirection: 'column', gap: 12
          },
          onMouseDown: e => e.stopPropagation()
        },
          h('div', { style: { fontSize: 14, fontWeight: 600 } }, uiText('删除会话', 'Delete conversation')),
          title && h('div', { style: { fontSize: 12.5, color: 'var(--muted-foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, title),
          h('div', { style: { fontSize: 12.5, color: 'var(--foreground)' } }, uiText('永久删除此会话？此操作不可撤销。', 'Delete this conversation permanently? This action cannot be undone.')),
          errorMsg && h('div', { style: { fontSize: 12, color: 'var(--destructive, var(--error, #ef4444))', overflowWrap: 'anywhere', wordBreak: 'break-word' } }, errorMsg),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } },
            h('button', {
              type: 'button',
              disabled: deleting,
              onClick: onClose,
              style: {
                padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
                background: 'var(--secondary)', color: 'var(--foreground)', fontSize: 12.5, cursor: deleting ? 'default' : 'pointer'
              }
            }, uiText('取消', 'Cancel')),
            h('button', {
              type: 'button',
              disabled: deleting,
              'data-testid': 'agy-conv-delete-confirm',
              onClick: () => { void confirmDelete(); },
              style: {
                padding: '6px 12px', borderRadius: 8, border: 'none',
                background: 'var(--destructive, var(--error, #ef4444))', color: '#fff',
                fontSize: 12.5, fontWeight: 500, opacity: deleting ? 0.55 : 1, cursor: deleting ? 'default' : 'pointer'
              }
            }, uiText('删除', 'Delete')))));
    }
    function openConversationDeleteDialog({ conversationId, title, onDeleteHandler, source }) {
      closeConversationDeleteDialog();
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'conv-delete-modal';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (activeConvDeleteCleanup === cleanup) activeConvDeleteCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeConvDeleteCleanup = cleanup;
      const dialog = h(ConversationDeleteDialog, { conversationId, title, onDeleteHandler, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(dialog, sourceEl) : dialog;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    function ArchiveConfirmDialog({ kind = 'conversation', id = '', title = '', onConfirm, onClose }) {
      const [archiving, setArchiving] = R.useState(false);
      const [errorMsg, setErrorMsg] = R.useState('');
      const aliveRef = R.useRef(true);
      const cancelRef = R.useRef(null);
      const isProject = kind === 'project';
      R.useEffect(() => {
        aliveRef.current = true;
        try { cancelRef.current?.focus?.(); } catch {}
        const onEsc = e => {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          if (!archiving) onClose();
        };
        document.addEventListener?.('keydown', onEsc, { capture: true });
        return () => { aliveRef.current = false; document.removeEventListener?.('keydown', onEsc, { capture: true }); };
      }, [archiving, onClose]);
      const confirmArchive = async () => {
        if (archiving) return;
        setArchiving(true);
        setErrorMsg('');
        try {
          if (typeof onConfirm === 'function') {
            const res = await onConfirm();
            if (res && typeof res === 'object' && res.ok === false) {
              throw new Error(res.error || (isProject ? uiText('归档项目失败', 'Failed to archive project') : uiText('归档会话失败', 'Failed to archive conversation')));
            }
          }
          if (!isProject && id) {
            unfocusedFinishedIds.delete(id);
            sidebarMonitor?.clearRetained?.(id);
            sidebarMonitor?.sync?.(true);
            syncTaskbarBadge();
          }
          onClose();
        } catch (err) {
          if (!aliveRef.current) return;
          setErrorMsg(err?.message || (isProject ? uiText('归档项目失败', 'Failed to archive project') : uiText('归档会话失败', 'Failed to archive conversation')));
          setArchiving(false);
        }
      };
      return h('div', {
        'data-testid': 'agy-archive-confirm-dialog',
        'data-archive-kind': isProject ? 'project' : 'conversation',
        style: {
          position: 'fixed', top: 0, left: 0,
          width: 'var(--agy-viewport-width, 100vw)', height: 'var(--agy-viewport-height, 100vh)',
          zIndex: 99980, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.42)', padding: 16, boxSizing: 'border-box'
        },
        onMouseDown: e => { if (e.target === e.currentTarget && !archiving) onClose(); }
      },
        h('div', {
          role: 'dialog',
          'aria-modal': 'true',
          style: {
            width: 'min(400px, calc(var(--agy-viewport-width, 100vw) - 32px))',
            background: 'var(--card)', color: 'var(--foreground)',
            border: '1px solid var(--border)', borderRadius: 12,
            boxShadow: '0 16px 40px rgba(0,0,0,0.28)', padding: 16,
            display: 'flex', flexDirection: 'column', gap: 12
          },
          onMouseDown: e => e.stopPropagation()
        },
          h('div', { style: { fontSize: 14, fontWeight: 600 } }, isProject ? uiText('归档项目', 'Archive project') : uiText('归档会话', 'Archive conversation')),
          title && h('div', { 'data-testid': 'agy-archive-confirm-title', style: { fontSize: 12.5, color: 'var(--muted-foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, title),
          h('div', { style: { fontSize: 12.5, color: 'var(--foreground)' } }, isProject
            ? uiText('确定要归档此项目吗？归档后可在已归档项目中恢复。', 'Archive this project? You can restore it later from archived projects.')
            : uiText('确定要归档此会话吗？归档后可在归档列表中恢复。', 'Archive this conversation? You can restore it later from archived conversations.')),
          errorMsg && h('div', { style: { fontSize: 12, color: 'var(--destructive, var(--error, #ef4444))', overflowWrap: 'anywhere', wordBreak: 'break-word' } }, errorMsg),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } },
            h('button', {
              ref: cancelRef,
              type: 'button',
              disabled: archiving,
              'data-testid': 'agy-archive-confirm-cancel',
              onClick: onClose,
              style: {
                padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
                background: 'var(--secondary)', color: 'var(--foreground)', fontSize: 12.5, cursor: archiving ? 'default' : 'pointer'
              }
            }, uiText('取消', 'Cancel')),
            h('button', {
              type: 'button',
              disabled: archiving,
              'data-testid': 'agy-archive-confirm-ok',
              onClick: () => { void confirmArchive(); },
              style: {
                padding: '6px 12px', borderRadius: 8, border: 'none',
                background: 'var(--primary, #2563eb)', color: 'var(--primary-foreground, #fff)',
                fontSize: 12.5, fontWeight: 500, opacity: archiving ? 0.55 : 1, cursor: archiving ? 'default' : 'pointer'
              }
            }, uiText('归档', 'Archive')))));
    }
    function openArchiveConfirmDialog({ kind = 'conversation', id = '', title = '', onConfirm, source }) {
      closeArchiveConfirmDialog();
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'archive-confirm-modal';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (activeArchiveConfirmCleanup === cleanup) activeArchiveConfirmCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeArchiveConfirmCleanup = cleanup;
      const dialog = h(ArchiveConfirmDialog, { kind, id, title, onConfirm, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(dialog, sourceEl) : dialog;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    const ARCHIVE_TRIGGER_SEL = '[data-testid="conversation-archive-button"],[data-testid="palette-archive-button"],[data-testid="conversation-archive-menu-item"],[data-testid="group-header-archive-item"]';
    const rememberArchiveTargetContext = target => {
      const projLabel = target?.closest?.('[data-testid="project-header-container"]')?.querySelector?.('[data-testid="project-header"]')?.getAttribute?.('data-project-label')?.trim?.() || '';
      if (projLabel) lastArchiveProjectLabel = projLabel;
      const convId = target?.closest?.('[data-cascade-id]')?.getAttribute?.('data-cascade-id')?.trim?.() || '';
      if (convId) lastArchiveConversationId = convId;
    };
    const interceptArchiveTrigger = (event, trigger) => {
      if (!trigger || !isConfirmArchiveActive()) return false;
      if (trigger.disabled || trigger.getAttribute?.('aria-disabled') === 'true') return false;
      event.preventDefault?.();
      event.stopPropagation?.();
      event.stopImmediatePropagation?.();
      const testId = trigger.getAttribute?.('data-testid') || '';
      const isProject = testId === 'group-header-archive-item';
      const reactOnClick = readReactPropsOnClick(trigger);
      const cascadeId = isProject ? '' : findCascadeIdFromTrigger(trigger);
      const title = isProject ? resolveArchiveProjectTitle(trigger) : resolveArchiveConversationTitle(cascadeId, trigger);
      if (trigger.closest?.('[role="menu"]')) {
        try { trigger.dispatchEvent?.(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); } catch {}
      }
      openArchiveConfirmDialog({
        kind: isProject ? 'project' : 'conversation',
        id: cascadeId,
        title,
        source: trigger,
        onConfirm: () => runWithArchiveBypass(async () => {
          if (typeof reactOnClick === 'function') {
            return await reactOnClick({ stopPropagation() {}, preventDefault() {}, currentTarget: trigger, target: trigger });
          }
          if (trigger.isConnected && typeof trigger.click === 'function') {
            trigger.click();
            return;
          }
          if (!isProject && cascadeId) {
            return await adapter.setConversationArchived?.(cascadeId, true);
          }
        })
      });
      return true;
    };
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('pointerdown', event => {
        rememberArchiveTargetContext(event.target);
      }, { capture: true, signal: signalController.signal });
      document.addEventListener('keydown', event => {
        if (!isConfirmArchiveActive()) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const trigger = event.target?.closest?.(ARCHIVE_TRIGGER_SEL);
        if (trigger) interceptArchiveTrigger(event, trigger);
      }, { capture: true, signal: signalController.signal });
    }
    const ConvMenuBoundary = typeof R.Component === 'function'
      ? class ConvMenuBoundary extends R.Component {
          constructor(props) { super(props); this.state = { failed: false }; }
          static getDerivedStateFromError() { return { failed: true }; }
          componentDidCatch() {}
          render() { return this.state.failed ? this.props.fallback() : this.props.children; }
        }
      : ({ children }) => children;
    const localizeConvMenuLabel = label => {
      if (typeof label !== 'string' || !label) return label;
      if (!options.enabled || options.localizeHostUi === false || options.language === 'en') return label;
      if (typeof globalThis.__agyI18n?.t === 'function') {
        const tr = globalThis.__agyI18n.t(label, options.language);
        if (typeof tr === 'string' && tr) return tr;
      }
      return t(label);
    };
    function ConversationMenuList({ items, onClose, onOpenSub, onCloseSub, activeSubKey, afterAction }) {
      const rendered = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        if (!entry) continue;
        if (entry.render !== undefined) {
          rendered.push(h(R.Fragment, { key: entry.id || `render-${i}` }, entry.render));
          continue;
        }
        if (entry.type === 'separator') {
          if (rendered.length > 0 && rendered[rendered.length - 1]?.props?.['data-agy-sep'] !== 'true') {
            rendered.push(h('div', { key: `sep-${i}`, 'data-agy-sep': 'true', style: { height: 1, margin: '4px 6px', background: 'var(--border)' } }));
          }
          continue;
        }
        if (entry.type === 'label') {
          rendered.push(h('div', {
            key: entry.id || `label-${i}`,
            'data-testid': entry.testId,
            style: { padding: '4px 8px', fontSize: 12, color: 'var(--muted-foreground)', userSelect: 'none', pointerEvents: 'none' }
          }, localizeConvMenuLabel(entry.label)));
          continue;
        }
        const subItems = Array.isArray(entry.items) ? entry.items : (Array.isArray(entry.subItems) ? entry.subItems : null);
        if (entry.type === 'submenu' && subItems && subItems.length > 0) {
          const itemKey = entry.id || `sub-${i}`;
          const isOpenSub = activeSubKey === itemKey;
          rendered.push(h('div', {
            key: itemKey,
            'data-agy-sub-active': isOpenSub ? 'true' : undefined,
            style: isOpenSub ? { background: 'var(--secondary)', borderRadius: 6 } : undefined,
            onMouseEnter: e => onOpenSub(itemKey, subItems, e.currentTarget),
            onMouseLeave: () => onCloseSub()
          }, h(GC, {
            icon: entry.icon || h(dq, { name: 'chevron_right', size: 16, className: 'shrink-0 text-secondary-foreground' }),
            disabled: Boolean(entry.disabled),
            'data-testid': entry.testId || `agy-conv-sub-${itemKey}`,
            onClick: e => { e.preventDefault?.(); e.stopPropagation?.(); onOpenSub(itemKey, subItems, e.currentTarget); }
          }, h('span', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 12 } },
            h('span', null, localizeConvMenuLabel(entry.label)),
            h(dq, { name: 'chevron_right', size: 14, className: 'shrink-0 text-muted-foreground' })))));
          continue;
        }
        const handler = typeof entry.onClick === 'function' ? entry.onClick : (typeof entry.action === 'function' ? entry.action : null);
        const isDisabled = Boolean(entry.disabled || !handler);
        const isDestructive = Boolean(entry.destructive || entry.id === 'delete');
        rendered.push(h(KC, { key: entry.id || `item-${i}`, asChild: true }, h(GC, {
          icon: entry.icon,
          disabled: isDisabled,
          selected: entry.checked,
          className: isDestructive ? 'text-destructive focus:text-destructive' : undefined,
          'data-testid': entry.testId || (entry.id ? `agy-conv-item-${entry.id}` : undefined),
          onMouseEnter: () => onCloseSub(true),
          onClick: e => {
            if (isDisabled) return;
            onClose();
            try { handler(e); } catch {}
            afterAction();
          }
        }, h('span', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 12 } },
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, localizeConvMenuLabel(entry.label)),
          typeof entry.accelerator === 'string' && entry.accelerator && h('span', { style: { fontSize: 11.5, color: 'var(--muted-foreground)', flexShrink: 0 } }, entry.accelerator)))));
      }
      while (rendered.length > 0 && rendered[rendered.length - 1]?.props?.['data-agy-sep'] === 'true') rendered.pop();
      return rendered;
    }
    function NativeConversationMenuItems({
      conversationId, summary, isUnread, isRunning, isArchived,
      onClose, onOpenRename, onOpenDelete, onToggleUnread, onTogglePin, onArchiveToggle, onStop,
      onOpenSub, onCloseSub, activeSubKey, afterAction, fallback
    }) {
      const useConvActions = (typeof convActions === 'function' ? convActions : null) || globalThis.__agyNativeBindings?.convActions || (typeof globalThis.convActions === 'function' ? globalThis.convActions : null) || globalThis.__agyNativeBindings?.bindings?.convActions || null;
      const nativeActions = typeof useConvActions === 'function' ? useConvActions(conversationId) : null;
      const builder = readNativeHook(menuName);
      if (typeof builder !== 'function') return fallback();
      const rawItems = builder(conversationId, {
        isArchived: Boolean(isArchived),
        isUnread: Boolean(isUnread),
        onRenameClick: () => { onClose(); onOpenRename(nativeActions?.handleRename || null); },
        onPinClick: e => { void onTogglePin(nativeActions, e); },
        onMarkAsReadClick: e => { void onToggleUnread(!isUnread, nativeActions, e); },
        onArchiveClick: !isArchived ? (e => { void onArchiveToggle(true, nativeActions, e); }) : undefined,
        onRestoreClick: isArchived ? (e => { void onArchiveToggle(false, nativeActions, e); }) : undefined,
        onStopClick: isRunning ? (e => { void onStop(nativeActions, e); }) : undefined,
        onDeleteClick: () => { onClose(); onOpenDelete(nativeActions?.handleDelete || null); },
        onCreateGroup: undefined
      });
      if (!Array.isArray(rawItems) || rawItems.length === 0) return fallback();
      return h(ConversationMenuList, {
        items: rawItems,
        onClose,
        onOpenSub,
        onCloseSub,
        activeSubKey,
        afterAction
      });
    }
    function ConversationContextMenu({ x, y, conversationId, source, onClose }) {
      const [open, setOpen] = R.useState(false);
      const [subState, setSubState] = R.useState(null);
      const subTimerRef = R.useRef(null);
      const subHoverRef = R.useRef(false);
      const subActionStartedRef = R.useRef(false);
      R.useLayoutEffect(() => { setOpen(true); }, []);
      R.useEffect(() => () => clearTimeout(subTimerRef.current), []);
      const summary = adapter.conversationSummary?.(conversationId, currentId(), isWindowFocused(), unfocusedFinishedIds) || null;
      const title = summary?.title || conversationId;
      const isArchived = Boolean(summary?.archived);
      const isPinned = Boolean(summary?.pinned);
      const isRunning = summary?.status === 'running' || summary?.status === 'waiting' || summary?.status === 'stopping';
      const isUnread = Boolean(
        summary?.status === 'unread'
        || summary?.markedAsUnread
        || unfocusedFinishedIds.has(conversationId)
        || (adapter.unreadConversations?.(currentId(), isWindowFocused(), unfocusedFinishedIds) || []).some(item => item.id === conversationId)
      );
      const afterAction = () => {
        sidebarMonitor?.sync?.(true);
        syncTaskbarBadge();
        setTimeout(() => { if (!disposed) { sidebarMonitor?.sync?.(true); syncTaskbarBadge(); } }, 180);
      };
      const openSub = (key, items, anchorEl) => {
        clearTimeout(subTimerRef.current);
        const rect = anchorEl?.getBoundingClientRect?.();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const subW = 240;
        const estH = Math.min(320, Math.max(44, items.length * 34 + 12));
        const left = rect
          ? ((rect.right + 4 + subW <= vw - 8) ? rect.right + 4 : Math.max(8, rect.left - subW - 4))
          : Math.max(8, Math.min(vw - subW - 8, x + 210));
        const top = rect
          ? Math.max(8, Math.min(vh - estH - 8, rect.top - 4))
          : Math.max(8, Math.min(vh - estH - 8, y));
        setSubState({ key, items, left, top });
      };
      const closeSub = (immediate = false) => {
        clearTimeout(subTimerRef.current);
        if (immediate) { setSubState(null); return; }
        subTimerRef.current = setTimeout(() => { if (!subHoverRef.current) setSubState(null); }, 130);
      };
      const onOpenRename = nativeHandleRename => {
        openConversationRenameDialog({ conversationId, initialTitle: title, onRenameHandler: nativeHandleRename, source });
      };
      const onOpenDelete = nativeHandleDelete => {
        openConversationDeleteDialog({ conversationId, title, onDeleteHandler: nativeHandleDelete, source });
      };
      const onToggleUnread = async (nextUnread, nativeActions, e) => {
        try {
          if (nativeActions && (nextUnread ? typeof nativeActions.handleMarkAsUnread === 'function' : typeof nativeActions.handleMarkAsRead === 'function')) {
            await (nextUnread ? nativeActions.handleMarkAsUnread(e) : nativeActions.handleMarkAsRead(e));
          } else {
            const res = await adapter.setConversationUnread?.(conversationId, nextUnread);
            if (!res || res.ok === false) throw new Error(res?.error || uiText('更新未读状态失败', 'Failed to update unread status'));
          }
          if (!nextUnread) {
            unfocusedFinishedIds.delete(conversationId);
            sidebarMonitor?.clearRetained?.(conversationId);
          }
          afterAction();
        } catch (err) {
          notify?.({ title: uiText('更新未读状态失败', 'Failed to update unread status'), message: err?.message || '', tag: 'agy-conv-unread-error' });
        }
      };
      const onTogglePin = async (nativeActions, e) => {
        try {
          if (nativeActions && (nativeActions.isPinned ? typeof nativeActions.handleUnpin === 'function' : typeof nativeActions.handlePin === 'function')) {
            await (nativeActions.isPinned ? nativeActions.handleUnpin(e) : nativeActions.handlePin(e));
          } else {
            await adapter.setConversationPinned?.(conversationId, !isPinned);
          }
          afterAction();
        } catch {}
      };
      const onArchiveToggle = async (archive, nativeActions, e) => {
        if (archive && isConfirmArchiveActive()) {
          openArchiveConfirmDialog({
            kind: 'conversation',
            id: conversationId,
            title: resolveArchiveConversationTitle(conversationId) || title,
            source,
            onConfirm: () => runWithArchiveBypass(() => onArchiveToggle(true, nativeActions, e))
          });
          return;
        }
        try {
          if (nativeActions && (archive ? typeof nativeActions.handleArchive === 'function' : typeof nativeActions.handleRestore === 'function')) {
            await (archive ? nativeActions.handleArchive(e) : nativeActions.handleRestore(e));
          } else {
            await adapter.setConversationArchived?.(conversationId, archive);
          }
          if (archive) {
            unfocusedFinishedIds.delete(conversationId);
            sidebarMonitor?.clearRetained?.(conversationId);
          }
          afterAction();
        } catch {}
      };
      const onStop = async (nativeActions, e) => {
        try {
          if (nativeActions && typeof nativeActions.handleStop === 'function') {
            await nativeActions.handleStop(e);
          } else {
            const res = await adapter.stopConversation?.(conversationId);
            if (!res || res.ok === false) throw new Error(res?.error || uiText('停止任务失败', 'Failed to stop conversation'));
          }
          afterAction();
        } catch (err) {
          notify?.({ title: uiText('停止任务失败', 'Failed to stop conversation'), message: err?.message || '', tag: 'agy-conv-stop-error' });
        }
      };
      const renderFallback = () => {
        const retitle = retitleMenuItem(conversationId, { archived: isArchived, pinned: isPinned });
        const fbItems = isArchived
          ? [
              { id: 'restore', label: uiText('恢复', 'Restore'), icon: h(dq, { name: 'unarchive', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void onArchiveToggle(false, null); } },
              { id: 'agy-native-export-md', label: uiText('导出 Markdown', 'Export Markdown'), icon: h(dq, { name: 'download', size: 16, className: 'shrink-0 text-secondary-foreground' }), testId: 'agy-export-markdown-menu-item', onClick: () => { openExportMarkdownModal(conversationId); } },
              conversationPathMenuItem(conversationId),
              { type: 'separator' },
              { id: 'delete', label: uiText('删除', 'Delete'), icon: h(dq, { name: 'delete', size: 16, className: 'shrink-0 text-destructive' }), destructive: true, onClick: () => { onOpenDelete(null); } }
            ]
          : [
              { id: 'rename', label: uiText('重命名', 'Rename'), icon: h(dq, { name: 'edit', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { onOpenRename(null); } },
              ...(retitle ? [retitle] : []),
              { id: 'pin', label: isPinned ? uiText('取消置顶', 'Unpin') : uiText('置顶', 'Pin'), icon: h(dq, { name: isPinned ? 'keep_off' : 'keep', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void onTogglePin(null); } },
              { id: 'mark-read', label: isUnread ? uiText('标为已读', 'Mark Read') : uiText('标为未读', 'Mark Unread'), icon: h(dq, { name: isUnread ? 'mark_chat_read' : 'mark_chat_unread', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void onToggleUnread(!isUnread, null); } },
              { type: 'separator' },
              ...(options.responseBranch ? [{ id: 'agy-native-fork', label: `${t('分支会话')} (Powertools)`, icon: h(dq, { name: 'fork_left', size: 16, className: 'shrink-0 text-secondary-foreground' }), testId: 'agy-fork-session-menu-item', onClick: () => { void branchAndNavigate(conversationId); } }] : []),
              { id: 'agy-native-export-md', label: uiText('导出 Markdown', 'Export Markdown'), icon: h(dq, { name: 'download', size: 16, className: 'shrink-0 text-secondary-foreground' }), testId: 'agy-export-markdown-menu-item', onClick: () => { openExportMarkdownModal(conversationId); } },
              { type: 'separator' },
              { id: 'copy-name', label: uiText('复制会话名称', 'Copy conversation name'), icon: h(dq, { name: 'content_copy', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void copyText(title); } },
              { id: 'copy-id', label: uiText('复制会话 ID', 'Copy conversation ID'), icon: h(dq, { name: 'content_copy', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void copyText(conversationId); } },
              conversationPathMenuItem(conversationId),
              { type: 'separator' },
              ...(isRunning ? [{ id: 'stop', label: uiText('停止', 'Stop'), icon: h(dq, { name: 'stop_circle', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void onStop(null); } }] : []),
              { id: 'archive', label: uiText('归档', 'Archive'), icon: h(dq, { name: 'archive', size: 16, className: 'shrink-0 text-secondary-foreground' }), onClick: () => { void onArchiveToggle(true, null); } },
              { id: 'delete', label: uiText('删除', 'Delete'), icon: h(dq, { name: 'delete', size: 16, className: 'shrink-0 text-destructive' }), destructive: true, onClick: () => { onOpenDelete(null); } }
            ];
        return h(ConversationMenuList, {
          items: fbItems,
          onClose,
          onOpenSub: openSub,
          onCloseSub: closeSub,
          activeSubKey: subState?.key || '',
          afterAction
        });
      };
      const keepSub = () => { subHoverRef.current = true; clearTimeout(subTimerRef.current); };
      return h(R.Fragment, null,
        h(HC, {
          open,
          onOpenChange: (next, details) => {
            if (!next) {
              if (subHoverRef.current) { details?.cancel?.(); return; }
              onClose();
            }
          },
          disableMobileSheet: true
        },
          h(IC, { asChild: true }, h('span', { style: { position: 'fixed', left: x, top: y, width: 1, height: 1, pointerEvents: 'none' } })),
          h(JC, { side: 'bottom', align: 'start', sideOffset: 2, className: 'min-w-[200px] p-1', 'data-testid': 'agy-conv-context-menu' },
            h(ConvMenuBoundary, { fallback: renderFallback },
              h(NativeConversationMenuItems, {
                conversationId, summary, isUnread, isRunning, isArchived,
                onClose, onOpenRename, onOpenDelete, onToggleUnread, onTogglePin, onArchiveToggle, onStop,
                onOpenSub: openSub, onCloseSub: closeSub, activeSubKey: subState?.key || '', afterAction,
                fallback: renderFallback
              })))),
        subState && h('div', {
          role: 'menu',
          'data-testid': 'agy-conv-context-submenu',
          onMouseEnter: keepSub,
          onPointerEnter: keepSub,
          onPointerDown: e => { keepSub(); e.stopPropagation?.(); },
          onMouseLeave: () => { subHoverRef.current = false; closeSub(); },
          onMouseDown: e => { keepSub(); e.preventDefault?.(); e.stopPropagation?.(); },
          style: {
            position: 'fixed', left: subState.left, top: subState.top, zIndex: 99960,
            minWidth: 180, maxWidth: 240, maxHeight: 320, overflowY: 'auto',
            padding: 4, borderRadius: 10, border: '1px solid var(--border)',
            background: 'var(--card)', color: 'var(--foreground)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08)'
          }
        }, ...subState.items.map((sub, idx) => {
          if (!sub) return null;
          if (sub.type === 'separator') return h('div', { key: `ssep-${idx}`, style: { height: 1, margin: '4px 6px', background: 'var(--border)' } });
          if (sub.type === 'label') return h('div', { key: `slabel-${idx}`, style: { padding: '4px 8px', fontSize: 12, color: 'var(--muted-foreground)' } }, localizeConvMenuLabel(sub.label));
          const subHandler = typeof sub.onClick === 'function' ? sub.onClick : (typeof sub.action === 'function' ? sub.action : null);
          const subDisabled = Boolean(sub.disabled || !subHandler);
          const subDestructive = Boolean(sub.destructive);
          return h('button', {
            key: sub.id || `subitem-${idx}`,
            type: 'button',
            role: 'menuitem',
            disabled: subDisabled,
            'data-testid': sub.testId || (sub.id ? `agy-conv-subitem-${sub.id}` : undefined),
            onMouseDown: e => { keepSub(); e.preventDefault?.(); e.stopPropagation?.(); },
            onMouseEnter: e => { if (!subDisabled && e?.currentTarget?.style) e.currentTarget.style.background = 'var(--secondary)'; },
            onMouseLeave: e => { if (e?.currentTarget?.style) e.currentTarget.style.background = 'transparent'; },
            onClick: e => {
              if (subDisabled || subActionStartedRef.current) return;
              subActionStartedRef.current = true;
              subHoverRef.current = false;
              let res;
              try { res = subHandler(e); } catch {}
              onClose();
              Promise.resolve(res).then(afterAction, afterAction);
            },
            style: {
              display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 8px',
              borderRadius: 6, border: 'none', background: 'transparent',
              color: subDestructive ? 'var(--destructive, var(--error, #ef4444))' : 'var(--foreground)',
              fontSize: 13, textAlign: 'left', cursor: subDisabled ? 'default' : 'pointer',
              opacity: subDisabled ? 0.5 : 1
            }
          }, sub.icon, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, localizeConvMenuLabel(sub.label)));
        })));
    }
    function showConversationContextMenu({ x, y, conversationId, source }) {
      closeFileContextMenu();
      closeConversationContextMenu();
      sidebarMonitor?.hideHoverCard?.(false);
      const host = document.createElement('div');
      host.dataset.agyPowertoolsRoot = 'conv-menu';
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);
      const menuController = new AbortController();
      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        menuController.abort();
        if (activeConvMenuCleanup === cleanup) activeConvMenuCleanup = null;
        setTimeout(() => { root.unmount(); host.remove(); }, 0);
      };
      activeConvMenuCleanup = cleanup;
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cleanup(); }
      }, { capture: true, signal: menuController.signal });
      document.addEventListener('scroll', e => {
        if (!e.target?.closest?.('[data-testid="agy-conv-context-menu"],[data-testid="agy-conv-context-submenu"]')) cleanup();
      }, { capture: true, signal: menuController.signal });
      window.addEventListener('resize', cleanup, { signal: menuController.signal });
      window.addEventListener('blur', cleanup, { signal: menuController.signal });
      const menu = h(ConversationContextMenu, { x, y, conversationId, source, onClose: cleanup });
      const sourceEl = source || document.querySelector('[data-testid="conversation-view"],a[href="/customizations"]') || document.body.firstElementChild;
      const tree = sourceEl ? adapter.wrap(menu, sourceEl) : menu;
      root.render(Boundary ? h(Boundary, null, tree) : tree);
    }
    document.addEventListener('contextmenu', event => {
      lastArchiveContextTarget = event.target;
      rememberArchiveTargetContext(event.target);
      if(!options.enabled)return;
      const runItem = event.target.closest?.('.pt-run-item[data-conversation-id]');
      const runConvId = runItem?.getAttribute?.('data-conversation-id') || '';
      if (runConvId && runConvId !== '__preview__') {
        event.preventDefault(); event.stopPropagation();
        showConversationContextMenu({ x: event.clientX, y: event.clientY, conversationId: runConvId, source: runItem });
        return;
      }
      const row = event.target.closest?.('.agy-sidebar-row');
      const link = row?.querySelector('a[href^="/c/"]');
      const button = row?.querySelector('[data-testid="conversation-kebab"], button[aria-label="More options"], button[data-agy-original-aria-label="More options"]');
      if (link && button) {
        closeConversationContextMenu();
        event.preventDefault(); event.stopPropagation();
        if (button.getAttribute('aria-expanded') !== 'true') button.click();
        return;
      }
      if (!options.fileContextMenu) return;
      const fileTarget = event.target.closest?.('[data-testid="agent-response"] [data-uri^="file://"], [data-testid="agent-response"] a[href^="file://"], [data-testid="user-input-step"] [data-uri^="file://"], [data-testid="user-input-step"] a[href^="file://"]');
      const fileUri = fileTarget?.getAttribute('data-uri') || fileTarget?.getAttribute('href') || '';
      if (fileUri.startsWith('file://')) {
        event.preventDefault(); event.stopPropagation();
        showFileContextMenu({ x: event.clientX, y: event.clientY, uri: fileUri, source: fileTarget });
        return;
      }
      const mediaImg = findChatMediaImage(event.target);
      if (mediaImg) {
        event.preventDefault(); event.stopPropagation();
        showMediaContextMenu({ x: event.clientX, y: event.clientY, img: mediaImg, source: mediaImg });
        return;
      }
      const treeEntry = adapter.fileTreeEntry?.(event.target);
      if (treeEntry?.uri) {
        event.preventDefault(); event.stopPropagation();
        showFileContextMenu({ x: event.clientX, y: event.clientY, uri: treeEntry.uri, isDirectory: treeEntry.isDirectory, source: event.target });
      }
    }, { capture: true, signal: signalController.signal });

    // Issue #50: intercept response toolbar Copy button to copy only the final answer (filtering stage updates & tool summaries)
    let pendingFinalCopy = null;
    const clipObj = typeof globalThis.navigator === 'object' ? globalThis.navigator?.clipboard : null;
    const hadOwnWriteText = Boolean(clipObj && Object.prototype.hasOwnProperty.call(clipObj, 'writeText'));
    const origClipboardWriteText = typeof clipObj?.writeText === 'function' ? clipObj.writeText : null;
    let wrappedClipboardWriteText = null;
    if (origClipboardWriteText && clipObj) {
      wrappedClipboardWriteText = function writeText(value) {
        if (pendingFinalCopy && Date.now() <= pendingFinalCopy.until) {
          const override = pendingFinalCopy.text;
          pendingFinalCopy = null;
          return origClipboardWriteText.call(this, override);
        }
        pendingFinalCopy = null;
        return origClipboardWriteText.call(this, value);
      };
      try { clipObj.writeText = wrappedClipboardWriteText; } catch {}
    }
    document.addEventListener('click', event => {
      if (!options.enabled) return;
      if (isConfirmArchiveActive()) {
        const archiveTrigger = event.target?.closest?.(ARCHIVE_TRIGGER_SEL);
        if (archiveTrigger && interceptArchiveTrigger(event, archiveTrigger)) return;
      }
      if (options.officePreview === true && !isOfficeSshWindow() && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        if (!event.target?.closest?.('[data-testid="agy-file-context-menu"],[data-testid="agy-file-open-with-submenu"],[data-agy-office-preview],[data-agy-powertools-root],[data-agy-ext-root]')) {
          const fileLink = event.target?.closest?.('[data-testid="agent-response"] [data-uri^="file://"], [data-testid="agent-response"] a[href^="file://"], [data-testid="user-input-step"] [data-uri^="file://"], [data-testid="user-input-step"] a[href^="file://"]');
          const linkUri = fileLink?.getAttribute?.('data-uri') || fileLink?.getAttribute?.('href') || '';
          if (isOfficeFileUri(linkUri)) {
            scheduleOfficePreviewSync(60);
            return;
          }
          const treeEntry = adapter.fileTreeEntry?.(event.target);
          if (treeEntry?.uri && !treeEntry.isDirectory && isOfficeFileUri(treeEntry.uri)) {
            scheduleOfficePreviewSync(60);
          } else {
            const tabBtn = event.target?.closest?.('button[data-tab-id], [role="tab"]');
            if (tabBtn && (globalThis.__agyOfficePreview || isOfficeTabId(tabBtn.getAttribute?.('data-tab-id')) || OFFICE_EXT_RE.test(String(tabBtn.textContent || '').trim()))) {
              scheduleOfficePreviewSync(40);
            }
          }
        }
      }
      const copyBtn = event.target?.closest?.('[data-testid="cascade-system-message-toolbar"] button[aria-label="Copy"], [data-testid="cascade-system-message-toolbar"] button[aria-label="复制"], [data-testid="cascade-system-message-toolbar"] button[aria-label="複製"], [data-testid="cascade-system-message-toolbar"] button[data-agy-original-aria-label="Copy"]')
        || (() => {
          const btn = event.target?.closest?.('[data-testid="cascade-system-message-toolbar"] button');
          if (!btn) return null;
          if (/^content_copy$/i.test(String(btn.textContent || '').trim())) return btn;
          try {
            const localizedCopy = String(globalThis.chrome?.i18n?.getMessage?.('3588112138426458264') || '').trim();
            if (localizedCopy && btn.getAttribute?.('aria-label') === localizedCopy) return btn;
          } catch {}
          return null;
        })();
      if (!copyBtn) return;
      const extracted = adapter.finalResponseText?.(copyBtn);
      if (extracted?.finalText) {
        pendingFinalCopy = { text: extracted.finalText, until: Date.now() + 250 };
      }
    }, { capture: true, signal: signalController.signal });

    let activeRunningId = '', titleSyncing = false;
    const stripTitleBadge = value => String(value || '').replace(/^\(\d+\)\s+/, '');
    function syncTaskbarBadge(execution = null) {
      if (disposed) return;
      const id = currentId();
      const focused = isWindowFocused();
      const prevUnfocusedSize = unfocusedFinishedIds.size;
      let monitorNotified = false;
      if (focused && id && consumeUnfocusedFinished(id)) monitorNotified = true;
      const exec = execution || (id ? adapter.executionState?.(id) : null);
      if (exec?.conversationId === id) {
        if (isExecActive(exec)) activeRunningId = id;
        else if (exec.status === 1 && activeRunningId === id) {
          activeRunningId = '';
          if (!focused) unfocusedFinishedIds.add(id);
          else if (sidebarMonitor?.noteViewedFinished?.(id)) monitorNotified = true;
        }
      }
      if (unfocusedFinishedIds.size !== prevUnfocusedSize || monitorNotified) sidebarMonitor?.sync?.();
      const badgeActive = options.enabled && options.taskbarBadge;
      const count = badgeActive
        ? (typeof adapter.unreadCount === 'function'
            ? (adapter.unreadCount(id, focused, unfocusedFinishedIds) || 0)
            : unfocusedFinishedIds.size)
        : 0;
      if (typeof document.title === 'string' && document.title) {
        const clean = stripTitleBadge(document.title);
        const nextTitle = count > 0 ? `(${count}) ${clean}` : clean;
        if (document.title !== nextTitle) {
          titleSyncing = true;
          try { document.title = nextTitle; } finally { titleSyncing = false; }
        }
      }
    }
    const titleElement = document.querySelector?.('title');
    const titleObserver = titleElement ? new MutationObserver(() => { if (!titleSyncing) syncTaskbarBadge(); }) : null;
    if (titleObserver && titleElement) titleObserver.observe(titleElement, { childList: true, characterData: true, subtree: true });
    const scheduleGitFocusRefresh = () => {
      if (disposed || !options.enabled || !options.composerGitBar || isRemoteSshWindow()) return;
      clearTimeout(gitFocusRefreshTimer);
      gitFocusRefreshTimer = setTimeout(() => {
        gitFocusRefreshTimer = null;
        if (disposed || !options.enabled || !options.composerGitBar || isRemoteSshWindow()) return;
        const activeCid = currentId();
        if (activeCid) void fetchGitContext(activeCid, { force: true });
      }, 200);
    };
    const focusTarget = typeof window !== 'undefined' ? window : globalThis;
    if (typeof focusTarget?.addEventListener === 'function') {
      focusTarget.addEventListener('focus', () => { const id = currentId(); consumeUnfocusedFinished(id); syncTaskbarBadge(); sidebarMonitor?.sync?.(); scheduleGitFocusRefresh(); }, { signal: signalController.signal });
      focusTarget.addEventListener('blur', () => { syncTaskbarBadge(); sidebarMonitor?.sync?.(); }, { signal: signalController.signal });
    }
    document.addEventListener('visibilitychange', () => { syncTaskbarBadge(); sidebarMonitor?.sync?.(); if (typeof document.visibilityState !== 'string' || document.visibilityState !== 'hidden') { scheduleGitFocusRefresh(); if (hasPendingUpdate() && autoUpdateEnabled()) { if (!autoUpdateDeferredTimer && Date.now() >= autoUpdateDeferredUntil) localExternalRuntimeBusy = false; void refresh(); } } }, { signal: signalController.signal });

    let lastExtraIds = [];
    let refreshQueued = false, lastRunningConvId = '', lastBeamRunningConvId = '', lastStateFetchedAt = 0;
    const stateValueSig = r => {
      if (!r || typeof r !== 'object') return '';
      const cw = r.contextWindow || {}, tel = r.telemetry || {}, prog = r.progress || {};
      const turns = Array.isArray(r.turns) ? r.turns : [];
      const reqs = Array.isArray(r.requests) ? r.requests : [];
      const reqSummary = r.requestSummary && typeof r.requestSummary === 'object' ? r.requestSummary : null;
      const lastReq = reqs.at(-1) || null;
      const retryTotal = reqSummary
        ? (Number.isInteger(reqSummary.retryTotal) && reqSummary.retryTotal > 0 ? reqSummary.retryTotal : 0)
        : reqs.reduce((sum, req) => sum + (Number.isInteger(req?.retries) && req.retries > 0 ? req.retries : 0), 0);
      const stallCount = reqSummary && Number.isInteger(reqSummary.streamStallCount) && reqSummary.streamStallCount > 0 ? reqSummary.streamStallCount : 0;
      const lastReqId = reqSummary ? (reqSummary.lastRequestId || '') : (lastReq?.id || '');
      const lastReqTs = reqSummary ? (reqSummary.lastRequestTimestampMs || '') : (lastReq?.timestampMs || '');
      const lastReqCacheHit = reqSummary ? (reqSummary.lastRequestCacheHitPercent ?? '') : (lastReq?.cacheHitPercent ?? '');
      const lastReqInput = reqSummary ? (reqSummary.lastRequestInputTokens ?? '') : (lastReq?.inputTokens ?? '');
      const lastReqCacheRead = reqSummary ? (reqSummary.lastRequestCacheReadTokens ?? '') : (lastReq?.cacheReadTokens ?? '');
      const reqCount = reqSummary && Number.isInteger(reqSummary.totalCount) ? reqSummary.totalCount : reqs.length;
      const tasks = Array.isArray(prog.tasks) ? prog.tasks : [];
      const tasksSig = tasks.map(t => `${t?.status || ''}:${t?.title || t?.text || ''}`).join(',');
      return [
        r.conversationId || '', r.modelName || '', r.latestResponseModel || '',
        r.sqlite === false ? 1 : 0,
        Array.isArray(r.responseModels) ? r.responseModels.join(',') : '',
        r.variantSwitched ? 1 : 0, r.routingKind || '',
        r.costUsd ?? '', r.cacheSavingsUsd ?? '',
        Array.isArray(r.modelBreakdown) ? r.modelBreakdown.map(m => `${m?.id || ''}:${Array.isArray(m?.responseModels) ? m.responseModels.join(',') : ''}`).join(';') : '',
        cw.usedTokens ?? '', cw.maxTokens ?? '', cw.usedPercent ?? '',
        cw.compactedPending ? 1 : 0, cw.compactions || 0,
        cw.inputTokens ?? '', cw.cacheReadTokens ?? '',
        tel.turnCount ?? '', tel.stepCount ?? '', tel.totalTokens ?? '',
        tel.requestCount ?? '', tel.errorCount ?? '', tel.toolCount ?? '',
        tel.tps ?? '', tel.peakTps ?? '', tel.latestTps ?? '', tel.cacheHitPercent ?? '',
        tel.avgTtftMs ?? '', tel.p50TtftMs ?? '', tel.p90TtftMs ?? '', tel.lastTtftMs ?? '',
        retryTotal, stallCount,
        prog.status || '', prog.phase || '', prog.phaseDetail || '', prog.phaseElapsedMs ?? '',
        prog.focus || '',
        prog.retryCount ?? '', prog.activeSubagentCount ?? '', prog.toolCount ?? '',
        Array.isArray(prog.recentActivity) ? prog.recentActivity.map(a => `${a?.id || ''}:${a?.status || ''}`).join(',') : '',
        tasks.length, tasksSig,
        turns.length,
        turns.map(turnValueSig).join('|'),
        lastReqId, lastReqTs,
        lastReqCacheHit, lastReqInput, lastReqCacheRead,
        reqCount,
        Array.isArray(r.errors) ? r.errors.length : 0
      ].join('|');
    };
    async function refresh(fromInterval = false) {
      if (disposed) return;
      if (busy) { if (!fromInterval) refreshQueued = true; return; }
      busy = true;
      if (!fromInterval) lastPeriodicActiveAt = Date.now();
      const id = currentId();
      let checkPendingUpdate = false;
      try {
        if (adapter.isAutoCommitConversation?.(id)) return;
        if (!settingsLoaded) {
          const rev = settingsRevision;
          const initial = await request('settings.get');
          if (disposed) return;
          if (settingsRevision === rev) await acceptSettings(initial);
          if (disposed) return;
          applyOptions(); settingsLoaded = true; mount(); syncTaskbarBadge(); emit();
        }
        if(!options.enabled){ syncTaskbarBadge(); return; }
        const switchedId = id !== lastId;
        if (switchedId) {
          state = id ? (stateCache.get(id) || null) : null;
          lastId = id;
          lastStateFetchedAt = 0;
          if (id && isWindowFocused()) consumeUnfocusedFinished(id);
          if (id && options.composerGitBar && !isRemoteSshWindow()) void fetchGitContext(id);
          mount();
          emit();
        }
        if (options.multiAccount && !accountsState && !loadingAccounts) void loadAccounts().catch(() => {});
        if (Date.now() - lastDraftRestoreAt >= 2500) {
          lastDraftRestoreAt = Date.now();
          restorePendingComposerDrafts();
        }
        if (!proxyStatus && !loadingProxyStatus) void loadProxyStatus().catch(() => {});
        const execution = id ? adapter.executionState?.(id) : null;
        const isNowRunning = Boolean(id && execution?.conversationId === id && isExecActive(execution));
        const wasRunning = Boolean(lastRunningConvId && lastRunningConvId === id);
        const isBeamNowRunning = Boolean(id && execution?.conversationId === id && isComposerBeamExecActive(execution));
        const wasBeamRunning = Boolean(lastBeamRunningConvId && lastBeamRunningConvId === id);
        const turnJustFinished = Boolean(wasRunning && execution?.conversationId === id && !isNowRunning);
        if (switchedId || isNowRunning || isBeamNowRunning || turnJustFinished) {
          lastPeriodicActiveAt = Date.now();
        }
        if (isNowRunning) lastRunningConvId = id;
        else if (wasRunning) lastRunningConvId = '';
        if (isBeamNowRunning) lastBeamRunningConvId = id;
        else if (wasBeamRunning) lastBeamRunningConvId = '';
        adapter.retryComposerRecoveries?.();
        if (id && adapter.getSuspendedEdit?.(id) && !adapter.isMessageEditBusy?.(id)) scheduleMount(0);
        if (isNowRunning !== wasRunning || isBeamNowRunning !== wasBeamRunning) emit();
        const nowMs = Date.now();
        const turnHitQuota = noteTurnQuotaError(execution, { id, switchedId, isNowRunning, turnJustFinished });
        if (quotaSnapshot && !currentQuota()) {
          quotaSnapshot = null;
          lastAccountAt = 0;
          cancelAutoSwitch();
          emit();
        }
        const canRetryFail = !lastAccountFailAt || nowMs - lastAccountFailAt > ACCOUNT_FAIL_BACKOFF_MS;
        const autoSwitchReady = options.multiAccount && options.autoSwitchAccount &&
          !switchingInProgress && !accountsState?.switchPending && (!isRemoteSshWindow() || accountsState?.sshManaged === true) &&
          (turnJustFinished || deferredAutoSwitchGroup) && !isTurnRunning();
        const deferredAllowed = isDeferredAutoSwitchAllowed(deferredAutoSwitchGroup);
        const deferredReady = Boolean(deferredAutoSwitchGroup && deferredAllowed && autoSwitchReady && nowMs >= deferredAutoSwitchRetryAt);
        const shouldVerifyAutoSwitch = canRetryFail && autoSwitchReady && (turnJustFinished || deferredReady) &&
          nowMs - lastAutoSwitchForceAt >= AUTO_SWITCH_FORCE_COOLDOWN_MS &&
          (deferredReady || filterAutoSwitchGroups(serializeQuotaGroups(currentQuota()?.response?.groups)).some(g => g.buckets.some(b => b.remainingFraction != null && b.remainingFraction <= 0.05)));
        if (options.multiAccount && accountsState?.switchPending) {
          void checkPendingAccountSwitch();
        } else if (turnHitQuota && options.multiAccount && options.autoSwitchAccount && !switchingInProgress &&
          (!isRemoteSshWindow() || accountsState?.sshManaged === true)) {
          void refreshAccount(true, { forceSource: 'quota-error' }).catch(() => {});
        } else if (shouldVerifyAutoSwitch) {
          const preferredAutoSwitchGroup = deferredReady && deferredAutoSwitchGroup !== 'pending' ? deferredAutoSwitchGroup : '';
          void refreshAccount(true, { forceSource: 'auto-switch', preferredAutoSwitchGroup }).catch(() => {});
        } else if (needsBackgroundQuotaSync() && canRetryFail &&
          nowMs - lastAccountAt >= (turnJustFinished ? TURN_FINISH_PASSIVE_MIN_GAP_MS : ACCOUNT_POLL_MS)) {
          void refreshAccount(false).catch(() => {});
        }
        if (deferredReady) {
          const pendingGroup = deferredAutoSwitchGroup === 'pending' ? '' : deferredAutoSwitchGroup;
          const pendingSnooze = deferredAutoSwitchSnoozeKey;
          deferredAutoSwitchGroup = '';
          deferredAutoSwitchSnoozeKey = '';
          deferredAutoSwitchRetryAt = 0;
          if (!shouldVerifyAutoSwitch) void maybeAutoSwitch(pendingGroup, pendingSnooze);
        } else if (deferredAutoSwitchGroup && !deferredAllowed && autoSwitchReady) {
          deferredAutoSwitchGroup = '';
          deferredAutoSwitchSnoozeKey = '';
          deferredAutoSwitchRetryAt = 0;
        }
        syncAutoSwitchWaiting();
        checkPendingUpdate = true;
        syncTaskbarBadge(execution);
        sidebarMonitor?.sync?.();
        if (options.enabled && options.externalSubagents) void refreshGlobalExternalWorkers(false);
        syncBetaAi();
        const hasRunningExtra = lastExtraIds.some(cid => canFetchExtra(cid) && stateCache.get(cid)?.turns?.at(-1)?.status === 'running');
        if (fromInterval && !switchedId && !isNowRunning && !wasRunning && !turnJustFinished && !hasRunningExtra && id && state?.conversationId === id && lastStateFetchedAt > 0 && nowMs - lastStateFetchedAt < 6000) {
          return;
        }
        lastExtraIds = [...new Set([
          ...[...document.querySelectorAll('[data-testid="model-selector-trigger"]')]
            .map(el => {
              const card = el.closest('.surface-composer-card');
              return card && !card.closest?.(SIDE_CONV_TAB_SEL) ? composerConversationId(el, card) : '';
            }),
          ...[...document.querySelectorAll(SIDE_CONV_TAB_SEL)]
            .map(sideConversationId)
        ].filter(cid => cid && cid !== id))].slice(0, 6);
        const extraIds = lastExtraIds.filter(canFetchExtra);
        syncSubagents(id);
        if (!id && !extraIds.length) return;
        const mainKnownRev = (state?.conversationId === id ? state?.stateRev : stateCache.get(id)?.stateRev) || 0;
        const settingsRevBeforeFetch = settingsRevision;
        const cssActiveSeqBeforeFetch = hostCustomCssActiveSeq;
        const cssThemeSeqBeforeFetch = hostCustomCssThemeSeq;
        const sshWindowAccount = isRemoteSshWindow() ? String(adapter.capabilities?.()?.email || '').trim().toLowerCase() : '';
        let extStateMeta = null;
        if (options.externalSubagents && !isRemoteSshWindow()) {
          let runningIds = [];
          try {
            const rawRunning = adapter.runningConversationIds?.();
            if (Array.isArray(rawRunning)) runningIds = rawRunning.filter(v => typeof v === 'string' && v.trim()).slice(0, 32);
          } catch {}
          const subParents = {};
          try {
            const subs = Array.isArray(subagentList) && subagentList.length ? subagentList : (id ? adapter.subagents?.(id) : []);
            if (Array.isArray(subs)) {
              for (const s of subs) {
                const sid = typeof s?.id === 'string' ? s.id.trim() : '';
                if (sid && id && sid !== id) subParents[sid] = id;
              }
            }
          } catch {}
          extStateMeta = {
            windowFocused: isWindowFocused(),
            runningConversationIds: runningIds,
            ...(Object.keys(subParents).length ? { subagentParents: subParents } : {})
          };
        }
        let mainRcExtra = {};
        let mainRcSnap = null;
        if (!isRemoteSshWindow() && id && adapter.isRemoteControlConversationId?.(id)) {
          mainRcSnap = adapter.ensureRemoteTrajectory?.(id, () => {
            if (!disposed && currentId() === id) void refresh(false);
          }) || null;
          mainRcExtra = attachRemoteTrajectoryIfChanged(id, mainRcSnap);
        } else {
          adapter.stopRemoteTrajectory?.();
        }
        const [mainReply, ...extraReplies] = await Promise.all([
          id ? request('state', { conversationId: id, execution, ...(mainKnownRev ? { knownRev: mainKnownRev } : {}), ...(sshWindowAccount ? { accountKey: sshWindowAccount } : {}), ...(extStateMeta || {}), ...mainRcExtra }).catch(err => {
            rollbackSentRcRev(id, mainRcExtra);
            throw err;
          }) : Promise.resolve(null),
          ...extraIds.map(extraId => {
            const extraKnownRev = stateCache.get(extraId)?.stateRev || 0;
            return fetchExtraState(extraId, { ...(extraKnownRev ? { knownRev: extraKnownRev } : {}), ...(sshWindowAccount ? { accountKey: sshWindowAccount } : {}) }).then(reply => ({ extraId, reply }));
          })
        ]);
        if (id && mainRcSnap?.data?.steps?.length > 0 && mainReply && !mainReply.unchanged && !(mainReply.telemetry?.stepCount > 0) && !(mainReply.telemetry?.requestCount > 0)) {
          lastSentRcRev.delete(id);
        }
        let updatedAny = false;
        // An answer that lost the conversation must not replace known data for it.
        if (id && mainReply && !mainReply.unchanged && !mainReply.conversationId &&
            (state?.conversationId === id || stateCache.get(id)?.conversationId === id)) return;
        adoptLocalExternalRuntimeBusy(mainReply);
        if (mainReply && adoptFxRate(mainReply.fxRate, { rates: mainReply.fxRates }) && activeCurrencyCode() !== 'USD') updatedAny = true;
        for (const item of extraReplies) {
          adoptLocalExternalRuntimeBusy(item?.reply);
          if (item?.reply && adoptFxRate(item.reply.fxRate, { rates: item.reply.fxRates }) && activeCurrencyCode() !== 'USD') updatedAny = true;
          if (item?.reply && !item.reply.unchanged) {
            const prevExtra = stateCache.get(item.extraId);
            const changed = !prevExtra || stateValueSig(prevExtra) !== stateValueSig(item.reply);
            rememberState(item.extraId, item.reply);
            if (changed) updatedAny = true;
          }
        }
        if (id && mainReply && !mainReply.unchanged) {
          const prevMain = (state?.conversationId === id ? state : null) || stateCache.get(id);
          const mainChanged = !prevMain || stateValueSig(prevMain) !== stateValueSig(mainReply);
          let settingsChanged = false;
          if (mainReply.settings && typeof mainReply.settings === 'object' && settingsRevision === settingsRevBeforeFetch) {
            const merged = { ...defaults, ...mainReply.settings };
            const sameSettingVal = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
            for (const k of Object.keys(merged)) {
              if (!sameSettingVal(options[k], merged[k])) { settingsChanged = true; break; }
            }
            const needsPack = !['en', 'zh-CN', 'zh-TW'].includes(merged.language) && globalThis.__agyLocalePack?.lang !== merged.language;
            if (settingsChanged || needsPack) {
              const revBeforeAccept = settingsRevision;
              try {
                await acceptSettings(merged, { cssActiveSeqBefore: cssActiveSeqBeforeFetch, cssThemeSeqBefore: cssThemeSeqBeforeFetch });
              } catch {
                if (settingsRevision === revBeforeAccept + 1) {
                  options = merged;
                  if (hostCustomCssActiveSeq === cssActiveSeqBeforeFetch) hostCustomCssActive = undefined;
                  if (hostCustomCssThemeSeq === cssThemeSeqBeforeFetch) hostCustomCssTheme = undefined;
                }
              }
              applyOptions();
              if (needsPack) settingsChanged = true;
            }
          }
          rememberState(id, mainReply);
          if (id === currentId()) {
            const switchedToMain = state?.conversationId !== mainReply.conversationId;
            const hadState = Boolean(state);
            // Always adopt the latest server snapshot and stateRev so subsequent polls send the updated knownRev;
            // only trigger a UI remount/emit when visible values or settings actually changed.
            state = mainReply;
            lastConversation = mainReply;
            if (switchedToMain || mainChanged || !hadState || settingsChanged) {
              updatedAny = true;
            }
          }
        } else if (id && mainReply?.unchanged) {
          const actMs = execution?.live?.lastActivityAtMs;
          const prevMain = (state?.conversationId === id ? state : null) || stateCache.get(id);
          const prog = prevMain?.progress;
          const syncNow = Date.now();
          if (
            Number.isFinite(actMs) &&
            actMs <= syncNow + 5000 &&
            prog?.status === 'running' &&
            (prog.phase === 'streaming' || prog.phase === 'thinking') &&
            Number.isFinite(prog.silentSinceMs) &&
            prog.silentSinceMs !== actMs
          ) {
            const prevSilentMs = Math.max(prog.silentMs || 0, syncNow - prog.silentSinceMs);
            const nextSilentMs = Math.max(0, syncNow - actMs);
            const updated = { ...prevMain, progress: { ...prog, silentSinceMs: actMs, silentMs: nextSilentMs } };
            rememberState(id, updated);
            if (id === currentId()) {
              state = updated;
              lastConversation = updated;
              if (prevSilentMs >= 90000 && nextSilentMs < 90000) updatedAny = true;
            }
          }
        }
        lastStateFetchedAt = Date.now();
        if (updatedAny) { if (isUserInteracting()) pendingDeferredMount = true; else mount(); syncTaskbarBadge(); emit(); }
      } catch { /* Keep the last confirmed data during a transient host reconnect. */ }
      finally {
        busy = false;
        if (checkPendingUpdate && !disposed) {
          void maybeAutoInstallUpdate();
          syncUpdateBanner();
        }
        if (refreshQueued && !disposed) { refreshQueued = false; void refresh(); }
      }
    }
    let mountTimer, touchReleaseTimer, scrollReleaseTimer, pendingDeferredMount = false, touchDragging = false, scrollActive = false, imeComposing = false;
    const isUserInteracting = () => touchDragging || scrollActive || imeComposing;
    let pendingMountRegions;
    const scheduleMount = (delay = 80, dirty = null) => {
      if (disposed) return;
      if (dirty === null || pendingMountRegions === undefined) pendingMountRegions = dirty;
      else if (pendingMountRegions) {
        pendingMountRegions.sidebar ||= dirty.sidebar;
        for (const response of dirty.responses) pendingMountRegions.responses.add(response);
      }
      if (isUserInteracting()) { pendingDeferredMount = true; return; }
      if (mountTimer) return;
      mountTimer = setTimeout(() => {
        mountTimer = null;
        if (disposed) return;
        if (isUserInteracting()) { pendingDeferredMount = true; return; }
        pendingDeferredMount = false;
        const dirty = pendingMountRegions;
        pendingMountRegions = undefined;
        mount(dirty);
      }, delay);
    };
    const flushDeferredMount = () => {
      if (pendingDeferredMount && !isUserInteracting() && !disposed) {
        pendingDeferredMount = false;
        scheduleMount(40);
      }
    };
    if (typeof document.addEventListener === 'function') {
      const passiveOpts = { capture: true, passive: true, signal: signalController.signal };
      const onTouchActive = () => {
        touchDragging = true;
        clearTimeout(touchReleaseTimer);
        touchReleaseTimer = setTimeout(() => { touchDragging = false; flushDeferredMount(); }, 600);
      };
      const onTouchEnd = () => {
        clearTimeout(touchReleaseTimer);
        touchReleaseTimer = setTimeout(() => { touchDragging = false; flushDeferredMount(); }, 180);
      };
      const onScrollActive = () => {
        scrollActive = true;
        clearTimeout(scrollReleaseTimer);
        scrollReleaseTimer = setTimeout(() => { scrollActive = false; flushDeferredMount(); }, 220);
      };
      document.addEventListener('touchstart', onTouchActive, passiveOpts);
      document.addEventListener('touchmove', onTouchActive, passiveOpts);
      document.addEventListener('touchend', onTouchEnd, passiveOpts);
      document.addEventListener('touchcancel', onTouchEnd, passiveOpts);
      document.addEventListener('wheel', onScrollActive, passiveOpts);
      document.addEventListener('scroll', onScrollActive, passiveOpts);
      document.addEventListener('compositionstart', () => { imeComposing = true; }, passiveOpts);
      document.addEventListener('compositionend', () => { imeComposing = false; flushDeferredMount(); }, passiveOpts);
    }
    const singleTildeCache = new WeakMap();
    const pendingSingleTildeRoots = new Set();
    let singleTildeTimer = null;
    function normalizeSingleTildeText(raw) {
      return String(raw || '')
        .replace(/\\([\\`*_{}[\]()#+\-.!~<>])/g, '$1')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/(\*\*|__|\*|_)([\s\S]*?)\1/g, '$2')
        .replace(/\s+/g, ' ')
        .trim();
    }
    function scanMarkdownDelSpans(markdown) {
      const src = String(markdown || '');
      if (!src.includes('~') && !/<del\b/i.test(src)) return [];
      const spans = [];
      const stack = [];
      const n = src.length;
      const isSpace = ch => !ch || /\s/.test(ch);
      const isPunct = ch => Boolean(ch && /[\p{P}\p{S}]/u.test(ch));
      const isCjk = ch => Boolean(ch && /[\u3000-\u9fff\uf900-\ufaff\uac00-\ud7af]/u.test(ch));
      const isTableDelimLine = line => /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)+\|?\s*$/.test(line);
      let i = 0;
      let atLineStart = true;
      let fenceChar = '';
      let fenceLen = 0;
      let quoteDepth = 0;
      let lineIsHeading = false;
      let inTableRow = false;
      while (i < n) {
        const ch = src[i];
        if (atLineStart) {
          let j = i;
          let qDepth = 0;
          while (j < n && (src[j] === ' ' || src[j] === '\t' || src[j] === '>')) {
            if (src[j] === '>') qDepth++;
            j++;
          }
          if (fenceChar) {
            let k = j;
            while (k < n && src[k] === fenceChar) k++;
            let rest = k;
            while (rest < n && (src[rest] === ' ' || src[rest] === '\t')) rest++;
            if (k - j >= fenceLen && (rest === n || src[rest] === '\n' || src[rest] === '\r')) {
              fenceChar = '';
              fenceLen = 0;
            }
            const nl = src.indexOf('\n', i);
            i = nl === -1 ? n : nl + 1;
            continue;
          }
          if (src[j] === '`' || src[j] === '~') {
            let k = j;
            while (k < n && src[k] === src[j]) k++;
            if (k - j >= 3) {
              const nl = src.indexOf('\n', k);
              const info = src.slice(k, nl === -1 ? n : nl);
              if (src[j] === '~' || !info.includes('`')) {
                fenceChar = src[j];
                fenceLen = k - j;
                stack.length = 0;
                lineIsHeading = false;
                inTableRow = false;
                i = nl === -1 ? n : nl + 1;
                continue;
              }
            }
          }
          const nl = src.indexOf('\n', j);
          const lineRest = src.slice(j, nl === -1 ? n : nl).replace(/\r$/, '');
          if (qDepth !== quoteDepth) {
            stack.length = 0;
            quoteDepth = qDepth;
          }
          if (!lineRest.trim()) {
            stack.length = 0;
            lineIsHeading = false;
            inTableRow = false;
          } else if (/^#{1,6}(?:\s|$)/.test(lineRest)) {
            stack.length = 0;
            lineIsHeading = true;
            inTableRow = false;
          } else if (/^(?:[-*+]\s|\d{1,9}[.)]\s)/.test(lineRest)) {
            stack.length = 0;
            lineIsHeading = false;
            inTableRow = false;
          } else if (/^([-*_])(?:\s*\1){2,}\s*$/.test(lineRest)) {
            stack.length = 0;
            lineIsHeading = false;
            inTableRow = false;
          } else if (lineRest.startsWith('|') || (inTableRow && lineRest.includes('|'))) {
            stack.length = 0;
            lineIsHeading = false;
            inTableRow = true;
          } else if (lineRest.includes('|') && nl !== -1) {
            const nextNl = src.indexOf('\n', nl + 1);
            const nextLine = src.slice(nl + 1, nextNl === -1 ? n : nextNl).replace(/\r$/, '').replace(/^[\s>]+/, '');
            if (isTableDelimLine(nextLine)) {
              stack.length = 0;
              lineIsHeading = false;
              inTableRow = true;
            } else if (lineIsHeading || inTableRow) {
              stack.length = 0;
              lineIsHeading = false;
              inTableRow = false;
            }
          } else if (lineIsHeading || inTableRow) {
            stack.length = 0;
            lineIsHeading = false;
            inTableRow = false;
          }
          atLineStart = false;
        }
        if (fenceChar) {
          const nl = src.indexOf('\n', i);
          i = nl === -1 ? n : nl + 1;
          atLineStart = true;
          continue;
        }
        if (ch === '\n') {
          if (lineIsHeading || inTableRow) stack.length = 0;
          let k = i + 1;
          while (k < n && (src[k] === ' ' || src[k] === '\t' || src[k] === '\r')) k++;
          if (k < n && src[k] === '\n') stack.length = 0;
          atLineStart = true;
          i++;
          continue;
        }
        if (ch === '\\' && i + 1 < n) { i += 2; continue; }
        if (inTableRow && ch === '|') { stack.length = 0; i++; continue; }
        if (ch === '`') {
          let k = i;
          while (k < n && src[k] === '`') k++;
          const tickLen = k - i;
          let close = k;
          let found = -1;
          while (close < n) {
            if (src[close] === '`') {
              let end = close;
              while (end < n && src[end] === '`') end++;
              if (end - close === tickLen) { found = end; break; }
              close = end;
            } else {
              close++;
            }
          }
          i = found !== -1 ? found : k;
          continue;
        }
        if (ch === '$') {
          let k = i;
          while (k < n && src[k] === '$') k++;
          const dollarLen = k - i;
          if (dollarLen === 1 || dollarLen === 2) {
            let close = k;
            let found = -1;
            while (close < n) {
              if (src[close] === '\\' && close + 1 < n) { close += 2; continue; }
              if (dollarLen === 1 && src[close] === '\n') {
                let bn = close + 1;
                while (bn < n && (src[bn] === ' ' || src[bn] === '\t' || src[bn] === '\r')) bn++;
                if (bn < n && src[bn] === '\n') break;
              }
              if (src[close] === '$') {
                let end = close;
                while (end < n && src[end] === '$') end++;
                if (end - close === dollarLen) { found = end; break; }
                close = end;
              } else {
                close++;
              }
            }
            i = found !== -1 ? found : k;
            continue;
          }
          i = k;
          continue;
        }
        if (ch === ']' && src[i + 1] === '(') {
          let p = i + 2;
          let depth = 1;
          while (p < n && depth > 0) {
            if (src[p] === '\\' && p + 1 < n) { p += 2; continue; }
            if (src[p] === '\n') {
              let bn = p + 1;
              while (bn < n && (src[bn] === ' ' || src[bn] === '\t' || src[bn] === '\r')) bn++;
              if (bn < n && src[bn] === '\n') break;
            }
            if (src[p] === '(') depth++;
            else if (src[p] === ')') depth--;
            p++;
          }
          if (depth === 0) { i = p; continue; }
        }
        if (ch === '<') {
          if (/^<del(?:\s[^>]*)?>/i.test(src.slice(i, i + 64))) {
            const openMatch = /^<del(?:\s[^>]*)?>/i.exec(src.slice(i));
            const closeIdx = openMatch ? src.slice(i + openMatch[0].length).search(/<\/del\s*>/i) : -1;
            if (openMatch && closeIdx !== -1) {
              const inner = src.slice(i + openMatch[0].length, i + openMatch[0].length + closeIdx);
              const closeEnd = src.indexOf('>', i + openMatch[0].length + closeIdx) + 1;
              spans.push({ kind: 'html', text: normalizeSingleTildeText(inner) });
              i = closeEnd > i ? closeEnd : i + openMatch[0].length;
              continue;
            }
          } else {
            const autoMatch = /^<[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*>/.exec(src.slice(i, i + 512));
            if (autoMatch) { i += autoMatch[0].length; continue; }
          }
        }
        if (ch === '~') {
          let k = i;
          while (k < n && src[k] === '~') k++;
          const runLen = k - i;
          if (runLen === 1 || runLen === 2) {
            const prev = i > 0 ? src[i - 1] : '';
            const next = k < n ? src[k] : '';
            const allowCjk = runLen === 2;
            const canOpen = !isSpace(next) && (!isPunct(next) || isSpace(prev) || isPunct(prev) || (allowCjk && isCjk(prev)));
            const canClose = !isSpace(prev) && (!isPunct(prev) || isSpace(next) || isPunct(next) || (allowCjk && isCjk(next)));
            let matchedIdx = -1;
            if (canClose) {
              for (let s = stack.length - 1; s >= 0; s--) {
                if (stack[s].len === runLen && i > stack[s].bodyStart) { matchedIdx = s; break; }
              }
            }
            if (matchedIdx !== -1) {
              const opener = stack[matchedIdx];
              stack.length = matchedIdx;
              const inner = src.slice(opener.bodyStart, i);
              spans.push({ kind: runLen === 1 ? 'single' : 'double', text: normalizeSingleTildeText(inner) });
            } else if (canOpen) {
              stack.push({ len: runLen, bodyStart: k });
            }
          }
          i = k;
          continue;
        }
        i++;
      }
      return spans;
    }
    function readMarkdownSourceForRoot(root) {
      if (!root) return null;
      try {
        const key = Object.keys(root).find(k => k.startsWith('__reactFiber'));
        let fiber = key ? root[key] : null;
        for (let depth = 0; fiber && depth < 8; depth++, fiber = fiber.return) {
          if (typeof fiber.memoizedProps?.markdown === 'string') return fiber.memoizedProps.markdown;
        }
      } catch {}
      return null;
    }
    function fixSingleTildeInRoot(root) {
      if (!root || typeof root.querySelectorAll !== 'function') return;
      const dels = [...root.querySelectorAll('del')].filter(el => !el.closest?.('code, pre'));
      if (!dels.length) {
        const prev = singleTildeCache.get(root);
        if (prev) prev.applied = false;
        return;
      }
      if (!options.enabled || disposed) {
        for (const del of dels) del.removeAttribute?.('data-agy-single-tilde');
        const prev = singleTildeCache.get(root);
        if (prev) prev.applied = false;
        return;
      }
      const markdown = readMarkdownSourceForRoot(root);
      if (typeof markdown !== 'string') return;
      let cached = singleTildeCache.get(root);
      if (cached && cached.markdown === markdown && cached.applied && cached.dels?.length === dels.length && dels.every((el, idx) => el === cached.dels[idx])) {
        return;
      }
      if (!cached || cached.markdown !== markdown) {
        cached = { markdown, spans: scanMarkdownDelSpans(markdown), dels: [], applied: false };
        singleTildeCache.set(root, cached);
      }
      const spans = cached.spans;
      if (!spans.length) {
        for (const del of dels) del.removeAttribute?.('data-agy-single-tilde');
        cached.dels = dels;
        cached.applied = true;
        return;
      }
      let cursor = 0;
      const exactCount = spans.length === dels.length;
      for (let idx = 0; idx < dels.length; idx++) {
        const del = dels[idx];
        const domText = normalizeSingleTildeText(del.textContent);
        let matched = null;
        for (let s = cursor; s < spans.length; s++) {
          if (spans[s].text === domText) {
            matched = spans[s];
            cursor = s + 1;
            break;
          }
        }
        if (!matched && exactCount && cursor === idx) {
          matched = spans[idx];
          cursor = idx + 1;
        }
        if (matched?.kind === 'single') del.setAttribute?.('data-agy-single-tilde', '1');
        else del.removeAttribute?.('data-agy-single-tilde');
      }
      cached.dels = dels;
      cached.applied = true;
    }
    function fixSingleTildeInScope(scope = document) {
      if (!scope || typeof scope.querySelectorAll !== 'function') return;
      if (!options.enabled || disposed) {
        for (const del of scope.querySelectorAll('[data-agy-single-tilde]')) {
          del.removeAttribute?.('data-agy-single-tilde');
          const mdRoot = del.closest?.('[data-markdown-root]');
          const prev = mdRoot && singleTildeCache.get(mdRoot);
          if (prev) prev.applied = false;
        }
        return;
      }
      const rootsSet = new Set();
      if (scope.matches?.('[data-markdown-root]')) rootsSet.add(scope);
      for (const del of scope.querySelectorAll('[data-markdown-root] del')) {
        const mdRoot = del.closest?.('[data-markdown-root]');
        if (mdRoot) rootsSet.add(mdRoot);
      }
      for (const mdRoot of rootsSet) fixSingleTildeInRoot(mdRoot);
    }
    function queueSingleTildeRoot(target) {
      if (!target || disposed) return;
      pendingSingleTildeRoots.add(target);
      if (singleTildeTimer !== null) return;
      singleTildeTimer = setTimeout(() => {
        singleTildeTimer = null;
        const targets = [...pendingSingleTildeRoots];
        pendingSingleTildeRoots.clear();
        if (disposed || !options.enabled) return;
        for (const t of targets) {
          if (t === document) fixSingleTildeInScope(document);
          else if (t.isConnected !== false) fixSingleTildeInRoot(t);
        }
      }, 0);
    }
    const OBSERVER_IGNORE_SELECTOR = '[data-agy-modal-root],[data-agy-powertools-root],[data-agy-ext-root],[data-agy-beta-root],[data-agy-office-preview],[data-agy-editor-slot],[contenteditable],[data-markdown-root],[data-testid="planner-response-text"],[data-testid="agy-edit-banner"],[data-testid="agy-context-popup"],[data-testid="agy-stats-popup"],[data-testid="agy-composer-quota-popover"],[data-testid="agy-composer-git-popover"],[data-testid="agy-composer-ext-popover"],[data-testid="agy-quota-burn-popover"],[data-testid="agy-subagent-popover"],[data-testid="agy-external-target-picker"],[data-testid="agy-external-permission-popover"],[data-testid="agy-ext-subagent-switcher-popover"],[data-testid="agy-ext-subagent-ctx-popover"],[data-testid="agy-ext-subagent-speed-popover"],[data-testid="agy-file-context-menu"],[data-testid="agy-media-context-menu"],[data-testid="agy-conv-context-menu"],[data-testid="agy-conv-context-submenu"],[data-testid="agy-conv-rename-dialog"],[data-testid="agy-conv-delete-dialog"],[data-testid="agy-account-popover"],[data-testid="agy-account-switch-dialog"],[data-testid="agy-add-account-dialog"],[data-testid="agy-multi-account-risk-dialog"],[data-testid="agy-autoswitch-banner"],[data-testid="agy-proxy-prompt-banner"],[data-testid="agy-update-prompt-banner"],[data-testid="agy-sidebar-drop-overlay"],.react-tooltip,.pt-tip-pop';
    const isIgnoredObserverRecord = record => {
      if (record.target?.closest?.(OBSERVER_IGNORE_SELECTOR)) return true;
      if (record.type === 'childList') {
        const nodes = [...(record.addedNodes || []), ...(record.removedNodes || [])];
        if (nodes.length > 0 && nodes.every(n => n?.nodeType === 1 && n.matches?.('[data-agy-ext-root],[data-agy-modal-root]'))) return true;
      }
      return false;
    };
    const observer = new MutationObserver(records => {
      const dirty = { sidebar: false, responses: new Set() };
      let needsFullMount = false;
      for (const record of records) {
        if (options.enabled && !disposed && record.type === 'childList') {
          const mdRoot = record.target?.closest?.('[data-markdown-root]');
          if (mdRoot) {
            if (singleTildeCache.has(mdRoot)) {
              queueSingleTildeRoot(mdRoot);
            } else {
              for (const node of record.addedNodes || []) {
                if (node?.nodeType === 1 && (node.tagName === 'DEL' || node.querySelector?.('del'))) {
                  queueSingleTildeRoot(mdRoot);
                  break;
                }
              }
            }
          } else {
            for (const node of record.addedNodes || []) {
              if (node?.nodeType === 1 && (node.matches?.('[data-markdown-root]') || node.querySelector?.('[data-markdown-root] del'))) {
                queueSingleTildeRoot(node.matches?.('[data-markdown-root]') ? node : document);
                break;
              }
            }
          }
        }
        const target = record.target;
        const cached = responseDoneCache.get(target);
        if (cached?.sideTab) cached.fastKey = null;
        if (needsFullMount || isIgnoredObserverRecord(record)) continue;
        const response = target?.closest?.('[data-testid="agent-response"]');
        if (response && target !== response && target?.closest?.('[data-testid="worked-for-collapsible"]')) {
          dirty.responses.add(response);
        } else if (target?.closest?.('.agy-sidebar-row') && !target?.closest?.('[data-testid="sidebar-navigation-items"]')) {
          dirty.sidebar = true;
        } else {
          needsFullMount = true;
        }
      }
      if (needsFullMount) { scheduleMount(80); return; }
      if (dirty.sidebar || dirty.responses.size) scheduleMount(80, dirty);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id'] });
    const IDLE_REFRESH_ACTIVE_HOLD_MS = 15000;
    const IDLE_REFRESH_INTERVAL_MS = 6000;
    const periodicRefresh = () => {
      if (disposed) return;
      if (typeof document?.visibilityState === 'string' && document.visibilityState === 'hidden') return;
      if (isUserInteracting()) return;
      if (options.enabled) {
        if (options.pinOverview && (!document?.querySelector?.('[data-testid="overview-panel"]') || document?.querySelector?.('[data-testid="overview-panel-host-overlay"]'))) {
          syncOverviewPin();
        }
        syncOverviewVisibility();
      }
      if (busy) return;
      const nowMs = Date.now();
      const isIdle = settingsLoaded && !isTurnRunning() && !lastRunningConvId && !lastBeamRunningConvId &&
        !accountsState?.switchPending && !deferredAutoSwitchGroup &&
        nowMs - lastPeriodicActiveAt >= IDLE_REFRESH_ACTIVE_HOLD_MS;
      if (isIdle && lastPeriodicFireAt > 0 && nowMs - lastPeriodicFireAt < IDLE_REFRESH_INTERVAL_MS) return;
      lastPeriodicFireAt = nowMs;
      void refresh(true);
    };
    const timer = setInterval(periodicRefresh, 2000);
    updateCheckStartupTimer = setTimeout(() => {
      updateCheckStartupTimer = null;
      if (!disposed && options.enabled && options.autoCheckUpdates) void checkForUpdateNotice({ force: false }).catch(() => {});
    }, 15000);
    updateCheckPeriodicTimer = setInterval(() => {
      if (!disposed && options.enabled && options.autoCheckUpdates) void checkForUpdateNotice({ force: false }).catch(() => {});
    }, 6 * 3600_000);
    globalThis.__agyPowertools = {
      version,
      bundleHash,
      get status() {
        const expectedRings = (options.enabled && options.contextRing)
          ? [...document.querySelectorAll('[data-testid="model-selector-trigger"]')].filter(el => {
              const card = el.closest('.surface-composer-card');
              if (!card) return false;
              const cid = composerConversationId(el, card);
              return Boolean(stateForConversation(cid)?.conversationId);
            }).length
          : 0;
        const actualRings = document.querySelectorAll('[data-testid="agy-context-ring-trigger"]').length;
        const managementExpected=document.querySelector('a[href="/customizations"],[data-testid="sidebar-navigation-items"]');
        const panelsLoading = !panels && Boolean(panelsLoadPromise || panelsLoadScheduled);
        const renderHealthy=!disposed&&!renderError&&(!expectedRings||actualRings===expectedRings)&&(!managementExpected||panelsLoading||!!document.querySelector('[data-testid="agy-management-trigger"]'));
        return {conversationId:state?.conversationId||'',mounted:[...roots.values()].filter(r=>r.kind==='ring'&&r.mount.isConnected).length,healthy:renderHealthy&&!scopeHookFailure,renderHealthy,nativeComponents:true,error:renderError||undefined,...(scopeHookFailure ? {scopeHookFailure} : {})};
      },
      fork: adapter.fork,
      get settings() { return { ...options }; },
      setAnimationFps(fps) {
        if (options.animationFps === fps) return;
        settingsRevision += 1;
        options = { ...options, animationFps: fps };
        motion?.sync(options.enabled, fps);
        emit();
      },
      async syncSettings(patch) {
        if (disposed || !patch || typeof patch !== 'object') return;
        const merged = { ...defaults, ...options, ...patch };
        const sameSettingVal = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
        let changed = false;
        for (const k of Object.keys(patch)) {
          if (!sameSettingVal(options[k], merged[k])) { changed = true; break; }
        }
        const needsPack = !['en', 'zh-CN', 'zh-TW'].includes(merged.language) && globalThis.__agyLocalePack?.lang !== merged.language;
        if (!changed && !needsPack) return;
        const cssActiveSeqBefore = hostCustomCssActiveSeq;
        const cssThemeSeqBefore = hostCustomCssThemeSeq;
        const revBefore = settingsRevision;
        try {
          await acceptSettings(merged, { cssActiveSeqBefore, cssThemeSeqBefore });
          if (settingsRevision !== revBefore + 1) return;
        } catch {
          if (settingsRevision === revBefore + 1) {
            options = merged;
            if (hostCustomCssActiveSeq === cssActiveSeqBefore) hostCustomCssActive = undefined;
            if (hostCustomCssThemeSeq === cssThemeSeqBefore) hostCustomCssTheme = undefined;
          } else {
            return;
          }
        }
        if (disposed) return;
        applyOptions();
        mount();
        fixSingleTildeInScope(document);
        syncProxyBanner();
        syncUpdateBanner();
        syncTaskbarBadge();
        emit();
      },
      get autoAllowLog() { return autoAllowLog.slice(); },
      get fxRate() { return currentFxRate(); },
      get fxRates() { return currentFxRates(); },
      get account() {return currentQuota()?.response||null;},
      get accounts() {return windowAccounts();},
      get proxyStatus() {return proxyStatus;},
      get updateNotice() {return updateNotice;},
      get subagents() { return subagentList.map(meta => ({ ...meta, stats: subagentStats.get(meta.id) || null })); },
      get dashboard(){return dashboard;},
      dispose() {
        disposed = true;
        pauseFontLocalization();
        clearTimeout(singleTildeTimer); singleTildeTimer = null; pendingSingleTildeRoots.clear();
        try { for (const del of document.querySelectorAll('[data-agy-single-tilde]')) del.removeAttribute?.('data-agy-single-tilde'); } catch {}
        clearTimeout(gitFocusRefreshTimer); gitFocusRefreshTimer = null; gitContextByConv.clear(); gitContextInflight.clear(); loadingQuotaHistory = null;
        syncLocalHtmlPreview();
        auxSubagentByConv.clear(); externalWorkersByConv.clear(); externalWorkersSnapshot = null; globalExternalWorkersInFlight = null; lastGlobalExternalWorkersAt = 0; lastAuxConvId = ''; auxConvSwitchSeq++; clearActiveAuxState({ unmount: true }); auxPaneWidth = 0; setSwitching(false); pendingSwitchMismatchToast = null; macDirectLauncher = null; loadingMacDirectLauncher = null; windowsDirectLauncher = null; loadingWindowsDirectLauncher = null; beamPreview = false; sidebarBeamPreview = false; lastDocStyleKey = ''; lastOverviewPinKey = ''; lastOverviewPinAt = 0; overviewPinBurstCount = 0; clearUserClosedOverview(); lastOpenOverviewId = ''; lastOverviewPinResizeAt = 0; touchDragging = false; scrollActive = false; imeComposing = false; pendingDeferredMount = false; pendingFinalCopy = null; if (wrappedClipboardWriteText && clipObj?.writeText === wrappedClipboardWriteText) { try { if (hadOwnWriteText) clipObj.writeText = origClipboardWriteText; else delete clipObj.writeText; } catch {} } clearResumeEditTimer(); clearOutlineGraceTimer(); clearOutlineAttrObserver(); clearOverviewPinResizeTimer(); clearOverviewPinHostObserver(); clearOverviewPinDprWatcher(); clearOverviewUnfreeze(); clearOverviewHostStyleObserver(); clearOverviewClosed(); hideProxyBanner(); hideUpdateBanner(); stopUpdateInstallPoll(); clearAutoUpdateDeferRetry(); localExternalRuntimeBusy = false; clearTimeout(updateCheckStartupTimer); clearInterval(updateCheckPeriodicTimer); cancelAutoSwitch(); titleObserver?.disconnect(); if (typeof document.title === 'string') document.title = stripTitleBadge(document.title); closeFileContextMenu(); autoAllowController?.dispose?.(); conversationCollapseController?.dispose?.(); signalController.abort(); stopOverviewNavigation?.(); stopResolvedNavigation?.(); observer.disconnect(); clearInterval(timer); clearTimeout(mountTimer); clearTimeout(touchReleaseTimer); clearTimeout(scrollReleaseTimer); clearTimeout(subagentBatchTimer); subagentBatchTimer = null; unfocusedFinishedIds.clear(); previewInflight.clear(); lastSentRcRev.clear(); stateCache.clear(); turnToolDetailsCache.clear(); turnToolDetailsInflight.clear(); subagentStats.clear(); subagentFetchedSig.clear(); subagentList = [];
        if (readNativeHook(menuName) === extendedMenu) writeNativeHook(menuName, originalMenu);
        if (convActionsName && readNativeHook(convActionsName) === guardedConvActions) writeNativeHook(convActionsName, originalConvActions);
        if (nativeContextMenuName && readNativeHook(nativeContextMenuName) === localizedNativeContextMenu) writeNativeHook(nativeContextMenuName, originalNativeContextMenu);
        closeExportMarkdownModal();
        closeConversationContextMenu();
        closeConversationRenameDialog();
        closeConversationDeleteDialog();
        closeArchiveConfirmDialog();
        lastArchiveContextTarget = null;
        lastArchiveProjectLabel = '';
        lastArchiveConversationId = '';
        resolveOverviewHost(null);
        for (const entry of roots.values()) { entry.root.unmount(); entry.mount.remove(); } roots.clear();
        motion?.dispose();
        disposeBetaAi(); delete globalThis.__agyBetaAi; disposeOfficePreviewRuntime({ unloadGlobals: true }); sidebarMonitor?.dispose?.(); clearSubagentRowDecorations(); restoreLabels(); localizer?.dispose(); panels?.dispose(); panels = null; panelsLoadScheduled = false; panelsLoadRetryAfter = 0; delete globalThis.__agyPanels; adapter.dispose?.(); densityStyle.remove(); globalThis.__agyLinuxViewportState?.restore?.(); delete globalThis.__agyLinuxViewportState; clearViewportProps(document.documentElement); persistentAccentEl?.remove?.(); persistentAccentEl = null; customCssStyle?.remove?.(); customCssStyle = null; if (typeof document.getElementById === 'function') document.getElementById(CUSTOM_CSS_STYLE_ID)?.remove?.(); globalThis.__agyCustomCssAppliedActive = false; globalThis.__agyCustomCssAppliedTheme = 'default'; document.documentElement.removeAttribute('data-agy-sb-style'); document.documentElement.style?.removeProperty?.('--agy-sb-beam-speed'); document.documentElement.removeAttribute('data-agy-custom-weight'); document.documentElement.style?.removeProperty?.('--agy-custom-weight'); document.documentElement.removeAttribute('data-agy-custom-font'); document.documentElement.style?.removeProperty?.('--agy-custom-font'); document.documentElement.removeAttribute('data-agy-compact'); document.documentElement.removeAttribute('data-agy-keep-outline'); document.documentElement.removeAttribute('data-agy-pin-overview'); document.documentElement.removeAttribute('data-agy-hide-voice'); document.documentElement.removeAttribute('data-agy-hide-local-machine'); document.documentElement.removeAttribute('data-agy-account-switcher'); document.documentElement.removeAttribute('data-agy-user-bubble'); document.documentElement.removeAttribute('data-agy-bubble-fg'); document.documentElement.style?.removeProperty?.('--agy-bubble-tint'); document.documentElement.style?.removeProperty?.('--agy-bubble-bg'); document.documentElement.style?.removeProperty?.('--agy-bubble-border'); document.documentElement.style?.removeProperty?.('--agy-bubble-fg'); listeners.clear();
        for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error('已断开')); } pending.clear(); receiveChunks.clear();
        delete globalThis.__agyPowertools; delete globalThis.__agyPowertoolsReceive; delete globalThis.__agyPowertoolsReceiveChunk; delete globalThis.__agyPowertoolsSetCodexQuota; delete globalThis.__agyPowertoolsSetFxRate; delete globalThis.__agyApplyCustomCss;
      }
    };
    try { applyOptions({initialRender:true}); } catch {}
    mount(); fixSingleTildeInScope(document); void refresh();
    setTimeout(restorePendingComposerDrafts, 600);
    setTimeout(restorePendingComposerDrafts, 2200);
  }
})();
