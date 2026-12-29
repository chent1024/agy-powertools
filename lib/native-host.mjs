import { enrichWorkspaceGit, listWorkspaceBranches, switchWorkspaceBranch } from './git-context.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { get as httpGet } from 'node:http';
import { appendFileSync, closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { atomicWriteFile } from './atomic-fs.mjs';
import {
  BUILTIN_CSS_THEMES,
  CUSTOM_CSS_MAX_BYTES,
  DEFAULT_CSS_THEME_ID,
  createCustomCssTheme,
  deleteCustomCssTheme,
  listCustomCssThemes,
  loadThemeCss,
  resetBuiltinThemeCss,
  resolveCustomCssTheme,
  saveThemeCss,
  themeCssFileStamp
} from './custom-css-themes.mjs';
import { devToolsPortFile } from './paths.mjs';
import {
  conversationStateFilesStamp,
  exportConversationMarkdown,
  getAppDataDir,
  isValidConversationId,
  parseRemoteTrajectorySession,
  parseRemoteTurnToolDetails,
  parseSessionData as defaultParseSessionData,
  parseTurnToolDetails,
  resolveConversationTranscriptPath,
  resolveIntentTurns,
  sessionFileSnapshot
} from './session-parser.mjs';
import { isStreamStallError } from './progress.mjs';
import { checkBundleResponse, createNativeDeclarationCache, isLoopbackHubUrl, NATIVE_BUNDLE_MAX_LENGTH } from './native-cache.mjs';
import { exportClosedBundleScope, installClosedBundleHooks } from './native-scope-bridge.mjs';
import { checkForUpdates, compareVersions, createUpdateCheckStore, isPackageVersion, isSameMajorVersion, projectInfo } from './updates.mjs';
import { startUpdate, updateStatus } from './update-manager.mjs';
import { EXTERNAL_WORKERS_ACTIVE_REASON, isExternalRuntimeBusy } from './external-runtime-busy.mjs';
import { compatNoticeExpression, compatNoticeSyncExpression, disposeCompatNoticeExpression } from './native-compat-notice.mjs';
export { declaredNativeNames } from './native-cache.mjs';
export {
  BUILTIN_CSS_THEMES,
  CUSTOM_CSS_MAX_BYTES,
  createCustomCssTheme,
  deleteCustomCssTheme,
  listCustomCssThemes,
  loadThemeCss,
  resetBuiltinThemeCss,
  resolveCustomCssTheme,
  saveThemeCss,
  themeCssFileStamp
};
import { AUTO_SWITCH_QUOTA_GROUPS, createSettingsStore, DEFAULT_SETTINGS, exportSettingsPayload, resolveHostUiLanguage, resolveTranslateTargetLang, sanitizeImportedSettings, WEBDAV_DEFAULTS } from './settings.mjs';
import { createUsageSyncCoordinator, summarizeDaysAndErrors } from './usage-sync.mjs';
import { discoverExternalAcpSources } from './acp-discovery.mjs';
import { shortModelName } from './context.mjs';
import { createSafetyMonitor } from './safety-monitor.mjs';
import { encodeCompactRows, extractAccountSwitchTimestamps, isBufferedTailFlush, modelIdentity, modelDisplayName, summarizeResponseModels } from './dashboard.mjs';
import { createExchangeRateStore, createPricingStore, CURRENCY_META, DEFAULT_FX_RATES, estimateCacheSavingsUsd, estimateCost, FX_CURRENCIES, isValidFxRate } from './pricing.mjs';
import { createQuotaTracker } from './quota.mjs';
import { createAccountsStore } from './accounts.mjs';
import { installationPaths, updateInstalledComponentSettings } from './lifecycle.mjs';
import { checkProxyPortOpen, inspectProxyRuntime, probeProxyConnectivity } from './proxy.mjs';
import { estimateRequestsCost, summarizeSubagentSession } from './subagents.mjs';
import { copyLocalFile, createMacDirectLauncher, createWindowsDirectLauncher, discoverOpenWithApps, inspectMacDirectLauncher, inspectProxyAutoRelaunchState, inspectWindowsDirectLauncher, isRemoteSshEnvironment, manualLaunchCommand, openFileWithApp, openLocalFile, readClipboardLocalFiles, readLocalFileForAttach, removeMacDirectLauncher, removeWindowsDirectLauncher, resetProxyAutoRelaunchCircuit, resolveVerifiedLocalFilePath, revealMacDirectLauncher, revealWindowsDirectLauncher, scheduleRelaunchWithDebugPort, statLocalComposerPaths, verifyRelaunchStarted } from './launcher.mjs';
import { createRemoteTelemetryBridge, parseSshWindowTitle, resolveRemotePosixPath } from './ssh-remote.mjs';
import { createSshAccountStore } from './ssh-account.mjs';
import { createSshHostAccountsManager } from './ssh-accounts-store.mjs';
import { sshHostScope } from './credential-vault.mjs';
import { isWindowsHostedWsl } from './wsl.mjs';
import { AI_PROTOCOLS, DEFAULT_BASE_URLS, listModels as listAiModels, testConnection as testAiConnection, validateAiEndpoint } from './ai-provider.mjs';
import { createAiProvidersStore } from './ai-providers-store.mjs';
import { createExternalAgentService, normalizeConversationId, writeActiveConversationContext } from './external-agent.mjs';
import { createThinkingTranslator } from './translator.mjs';
import { createConversationTitleAutoRenamer } from './conversation-title-translator.mjs';
import { createIntentPredictor } from './intent-predictor.mjs';
import { redactSensitiveText } from './sensitive-text.mjs';
import { createPromptEnhancer, ENHANCE_TIMEOUT_MS } from './prompt-enhancer.mjs';
import { sanitizeAutoAllowLogEntry } from './native-auto-allow.mjs';
export { sanitizeAutoAllowLogEntry };

const OFFICE_PREVIEW_RPC_METHODS = Object.freeze([
  'office.capabilities', 'office.stat', 'office.parseExcel', 'office.readDocxMeta',
  'office.readDocxChunk'
]);

const isAuxSessionRequest = r => r?.kind === 'compaction' || r?.role === 'compaction' || r?.kind === 'checkpoint' || r?.role === 'checkpoint';

function buildSessionModelBreakdown(requests = [], rates = [], pricingOptions = {}) {
  const nonAux = (Array.isArray(requests) ? requests : []).filter(r => r && !isAuxSessionRequest(r));
  const groups = new Map();
  for (const r of nonAux) {
    const rawModel = typeof r.model === 'string' ? r.model.trim() : '';
    if (!rawModel) continue;
    const identity = modelIdentity(rawModel).id || rawModel.toLowerCase();
    let entry = groups.get(identity);
    if (!entry) {
      entry = {
        id: identity,
        modelName: rawModel,
        shortName: shortModelName(rawModel),
        requests: [],
        requestCount: 0,
        totalTokens: 0,
        streamOut: 0,
        streamDur: 0,
        wholeOut: 0,
        wholeDur: 0,
        tpsSum: 0,
        tpsCount: 0
      };
      groups.set(identity, entry);
    }
    entry.modelName = rawModel;
    entry.requests.push(r);
    entry.requestCount += 1;
    const inTok = Number.isFinite(Number(r.inputTokens)) && Number(r.inputTokens) > 0 ? Number(r.inputTokens) : 0;
    const cacheTok = Number.isFinite(Number(r.cacheReadTokens)) && Number(r.cacheReadTokens) > 0 ? Number(r.cacheReadTokens) : 0;
    const outTok = Number.isFinite(Number(r.outputTokens)) && Number(r.outputTokens) > 0 ? Number(r.outputTokens) : 0;
    entry.totalTokens += inTok + cacheTok + outTok;
    if (outTok > 0) {
      const fullDuration = Number.isFinite(r.durationMs) && r.durationMs > 0
        ? r.durationMs
        : (Number.isFinite(r.ttftMs) && Number.isFinite(r.streamingMs) && (r.ttftMs + r.streamingMs) > 0 ? r.ttftMs + r.streamingMs : null);
      const streamMode = r.tpsMode === 'stream' || (r.tpsMode == null && r.streamingMs > 0 && r.tpsDurationMs === r.streamingMs);
      const bufferedTail = streamMode && isBufferedTailFlush(outTok, r.streamingMs, fullDuration);
      const isStream = streamMode && !bufferedTail;
      const duration = bufferedTail
        ? fullDuration
        : (r.tpsDurationMs > 0 ? r.tpsDurationMs : (isStream && r.streamingMs > 0 ? r.streamingMs : fullDuration));
      if (duration > 0) {
        if (isStream) {
          entry.streamOut += outTok;
          entry.streamDur += duration;
        } else {
          entry.wholeOut += outTok;
          entry.wholeDur += duration;
        }
      }
    }
    if (Number.isFinite(Number(r.tps)) && Number(r.tps) > 0) {
      entry.tpsSum += Number(r.tps);
      entry.tpsCount += 1;
    }
  }
  if (groups.size <= 1) return [];
  const shortCounts = new Map();
  for (const entry of groups.values()) {
    shortCounts.set(entry.shortName, (shortCounts.get(entry.shortName) || 0) + 1);
  }
  return [...groups.values()].map(entry => {
    const shortName = shortCounts.get(entry.shortName) > 1
      ? entry.modelName.replace(/\s*\((?:low|medium|high|xhigh|extra\s+high|max|minimal|thinking)\)\s*/gi, ' ').trim()
      : entry.shortName;
    const weightedDur = entry.streamDur > 0 ? entry.streamDur : entry.wholeDur;
    const weightedOut = entry.streamDur > 0 ? entry.streamOut : entry.wholeOut;
    const avgTps = weightedDur > 0
      ? Number((weightedOut * 1000 / weightedDur).toFixed(1))
      : (entry.tpsCount > 0 ? Number((entry.tpsSum / entry.tpsCount).toFixed(1)) : null);
    const respSummary = summarizeResponseModels(entry.requests);
    return {
      id: entry.id,
      modelName: entry.modelName,
      shortName,
      ...(respSummary.models.length ? { responseModels: respSummary.models } : {}),
      requestCount: entry.requestCount,
      totalTokens: entry.totalTokens,
      avgTps,
      costUsd: estimateRequestsCost(entry.requests, rates, pricingOptions)
    };
  }).sort((a, b) => b.totalTokens - a.totalTokens || b.requestCount - a.requestCount || a.shortName.localeCompare(b.shortName));
}

export function pricedSession(parsed, rates, settings, date) {
  const requests = parsed.requests || [];
  const pricingOptions = { pricingMode: settings?.pricingMode || 'standard', date };
  const cost = list => estimateRequestsCost(list, rates, pricingOptions);
  // Honor the parser's generation owner, including null for requests without a turn.
  // Older payloads and checkpoint requests still use their original step index.
  // Ordinary turns price generation requests only; pure compaction turns price checkpoints only.
  // The session total still prices the original request list exactly once.
  const indexed = requests.map(request => ({ request, index: Object.hasOwn(request, 'turnStepIndexStart') ? request.turnStepIndexStart : request.stepIndex }))
    .filter(({ index }) => Number.isInteger(index)).sort((a, b) => a.index - b.index);
  let next = 0;
  const turns = (parsed.turns || []).map(turn => {
    while (next < indexed.length && indexed[next].index < turn.stepIndexStart) next++;
    const isCompactionTurn = turn.isCompactionTurn === true && !turn.requestCount;
    const turnRequests = [];
    while (next < indexed.length && indexed[next].index <= turn.stepIndexEnd) {
      const { request } = indexed[next++];
      if (isAuxSessionRequest(request) === isCompactionTurn) turnRequests.push(request);
    }
    return { ...turn, costUsd: turnRequests.length ? cost(turnRequests) : null };
  });
  const cacheSavingsUsd = estimateCacheSavingsUsd(requests, rates, pricingOptions);
  const modelBreakdown = buildSessionModelBreakdown(requests, rates, pricingOptions);
  return { ...parsed, turns, costUsd: cost(requests), cacheSavingsUsd, modelBreakdown, settings };
}

export const STATE_RECENT_SPEED_LIMIT = 14;

const finiteNumber = value => (
  typeof value === 'number'
    ? (Number.isFinite(value) ? value : null)
    : (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null)
);

function requestRetryCountForSummary(r) {
  const n = Number(r?.retries);
  if (Number.isInteger(n) && n > 0) return n;
  const errs = Array.isArray(r?.retryErrors)
    ? r.retryErrors.filter(e => typeof e === 'string' && e.trim() && e !== r?.error)
    : [];
  return errs.length;
}

export function compactStateForRenderer(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const rawTurns = Array.isArray(payload.turns) ? payload.turns : null;
  const turns = rawTurns
    ? rawTurns.map(turn => {
        if (!turn || typeof turn !== 'object') return turn;
        const { toolCalls, toolGroups: _omitToolGroups, ...rest } = turn;
        const toolCallCount = Number.isInteger(turn.toolCallCount)
          ? turn.toolCallCount
          : (Array.isArray(toolCalls) ? toolCalls.length : 0);
        return { ...rest, toolCallCount };
      })
    : payload.turns;

  const rawReqs = Array.isArray(payload.requests) ? payload.requests : null;
  if (!rawReqs || (payload.requestSummary && typeof payload.requestSummary === 'object')) {
    return rawTurns ? { ...payload, turns } : payload;
  }

  let totalRetries = 0;
  let streamStallCount = 0;
  const retryErrorSamples = [];
  const seenRetryErrors = new Set();
  const speedPoints = [];

  for (let i = 0; i < rawReqs.length; i++) {
    const r = rawReqs[i];
    const retries = requestRetryCountForSummary(r);
    totalRetries += retries;
    const finalErrNorm = String(r?.error || '').trim().replace(/\s+/g, ' ');
    let countedFinalErr = false;
    if (Array.isArray(r?.retryErrors)) {
      for (const rawErr of r.retryErrors) {
        const cleaned = String(rawErr || '').trim().replace(/\s+/g, ' ');
        if (!cleaned) continue;
        if (isStreamStallError(cleaned)) {
          streamStallCount += 1;
          if (cleaned === finalErrNorm) countedFinalErr = true;
        }
        if (seenRetryErrors.has(cleaned)) continue;
        seenRetryErrors.add(cleaned);
        retryErrorSamples.push(cleaned);
      }
    }
    if (!countedFinalErr && isStreamStallError(finalErrNorm)) streamStallCount += 1;

    const v = finiteNumber(r?.tps);
    if (!isAuxSessionRequest(r) && v !== null && v > 0) {
      const tsMs = finiteNumber(r?.timestampMs);
      const inTok = finiteNumber(r?.inputTokens);
      const cacheTok = finiteNumber(r?.cacheReadTokens);
      const cacheHit = finiteNumber(r?.cacheHitPercent);
      const outTok = finiteNumber(r?.outputTokens);
      const thinkTok = finiteNumber(r?.thinkingTokens);
      speedPoints.push({
        requestIndex: Number.isInteger(r?.requestIndex) && r.requestIndex > 0 ? r.requestIndex : i + 1,
        ...(r?.id ? { id: r.id } : {}),
        ...(typeof r?.model === 'string' && r.model.trim() ? { model: r.model.trim() } : {}),
        ...(tsMs !== null ? { timestampMs: tsMs } : {}),
        ...(inTok !== null ? { inputTokens: inTok } : {}),
        ...(cacheTok !== null ? { cacheReadTokens: cacheTok } : {}),
        ...(cacheHit !== null ? { cacheHitPercent: cacheHit } : {}),
        ...(outTok !== null ? { outputTokens: outTok } : {}),
        ...(thinkTok !== null && thinkTok > 0 ? { thinkingTokens: thinkTok } : {}),
        ...(r?.ttftMs != null ? { ttftMs: r.ttftMs } : {}),
        tps: v,
        ...(r?.tpsMode === 'stream' || r?.tpsMode === 'whole' ? { tpsMode: r.tpsMode } : {}),
        ...(r?.tpsDurationMs != null ? { tpsDurationMs: r.tpsDurationMs } : {}),
        ...(r?.durationMs != null ? { durationMs: r.durationMs } : {}),
        ...(retries > 0 ? { retries } : {})
      });
    }
  }

  const lastReq = rawReqs.at(-1) || null;
  const latestRetrySamples = retryErrorSamples
    .slice(-3)
    .reverse()
    .map(msg => msg.length > 140 ? `${msg.slice(0, 139)}…` : msg);
  const requests = speedPoints.slice(-STATE_RECENT_SPEED_LIMIT);
  const requestSummary = {
    totalCount: rawReqs.length,
    retryTotal: totalRetries,
    streamStallCount,
    latestRetrySamples,
    lastRequestId: lastReq?.id || '',
    lastRequestTimestampMs: finiteNumber(lastReq?.timestampMs),
    lastRequestCacheHitPercent: finiteNumber(lastReq?.cacheHitPercent),
    lastRequestInputTokens: finiteNumber(lastReq?.inputTokens),
    lastRequestCacheReadTokens: finiteNumber(lastReq?.cacheReadTokens)
  };

  return { ...payload, ...(rawTurns ? { turns } : {}), requests, requestSummary };
}

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), 'native-ui.js');
const defaultPluginDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HUB_TITLE_RE = /(?:(?:^| - |\(\d+\) )Antigravity(?:\s*(?:\([^)]+\)|\[[^\]]+\]))?|(?:\s|^)(?:\((?:SSH|WSL):\s*[^)]+\)|\[(?:SSH|WSL):\s*[^\]]+\]))$/;
const HUB_PATH_RE = /^\/(?:c\/[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}|powertools|customizations|automations)(?:\/|$)/;
const AUTH_SCREEN_PATH_RE = /^\/(?:onboarding|login|signin|welcome)(?:\/|$)/;
const SWARM_TARGET_RE = /^plugin:\/\/swarm--swarm_board-/i;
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
    if (!isValidConversationId(decoded)) return '';
    if (i === 0) first = decoded;
  }
  return first;
};
const loopbackPageUrl = target => {
  if (target?.type !== 'page') return null;
  const url = URL.parse(target.url);
  return url && isLoopbackHubUrl(url) ? url : null;
};
const matchesHub = (target, url) => HUB_TITLE_RE.test(target.title || '') ||
  HUB_PATH_RE.test(url.pathname) || Boolean(extractConversationIdFromPath(url.pathname)) || AUTH_SCREEN_PATH_RE.test(url.pathname);
export const isHubTarget = target => {
  const url = loopbackPageUrl(target);
  return Boolean(url && matchesHub(target, url));
};
export const isSwarmTarget = target => target?.type === 'iframe' && SWARM_TARGET_RE.test(target?.url || '');

export function connectCdp(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const pending = new Map();
    let sequence = 0;
    let lastSocketError = null;
    const listeners = new Set();
    const timeout = setTimeout(() => { socket.close(); reject(new Error('调试接口连接超时')); }, 4000);
    const close = event => {
      let detail = '';
      if (lastSocketError) {
        const name = typeof lastSocketError.name === 'string' && lastSocketError.name && lastSocketError.name !== 'Error' ? lastSocketError.name + ': ' : '';
        const message = typeof lastSocketError.message === 'string' && lastSocketError.message ? lastSocketError.message : String(lastSocketError);
        detail = name + message;
      }
      if (event?.code && event.code !== 1000) {
        const closeDetail = 'code ' + event.code + (event.reason ? ' ' + event.reason : '');
        detail = detail ? detail + '; ' + closeDetail : closeDetail;
      }
      const message = detail ? '调试接口已断开 (' + detail + ')' : '调试接口已断开';
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        const error = new Error(message, lastSocketError ? { cause: lastSocketError } : undefined);
        if (typeof event?.code === 'number') error.closeCode = event.code;
        p.reject(error);
      }
      pending.clear();
    };
    socket.addEventListener('error', event => {
      lastSocketError = event?.error || (event?.message ? new Error(event.message) : null);
      clearTimeout(timeout);
      reject(new Error('调试接口不可用'));
    });
    socket.addEventListener('close', close);
    socket.addEventListener('message', event => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      const p = pending.get(message.id);
      if (p) {
        clearTimeout(p.timer); pending.delete(message.id);
        if (message.error) p.reject(new Error(message.error.message)); else p.resolve(message.result);
      } else for (const listener of listeners) listener(message);
    });
    socket.addEventListener('open', () => {
      clearTimeout(timeout);
      resolve({
        socket,
        onEvent: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        send(method, params = {}, remainingMs = Infinity) {
          if (socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error('调试接口已断开'));
          return new Promise((resolve, reject) => {
            const id = ++sequence;
            const timeoutMs = ['Page.captureScreenshot', 'Runtime.evaluate', 'Runtime.getProperties', 'Runtime.callFunctionOn', 'Debugger.evaluateOnCallFrame', 'Debugger.enable', 'Debugger.setBreakpoint'].includes(method) ? (method.startsWith('Debugger.') ? 40000 : 15000) : 5000;
            const timer = setTimeout(() => { pending.delete(id); reject(new Error(`${method} 超时`)); }, Math.min(timeoutMs, remainingMs));
            pending.set(id, { resolve, reject, timer });
            socket.send(JSON.stringify({ id, method, params }));
          });
        }
      });
    });
  });
}

export const NATIVE_BUNDLE_CHUNK_CHARS = 512 * 1024;

function formatCdpException(prefix, exceptionDetails) {
  const raw = exceptionDetails?.exception?.description || exceptionDetails?.exception?.value || exceptionDetails?.text || '';
  const detail = String(raw).split(/\r?\n/, 1)[0].trim();
  return detail ? `${prefix} (${detail})` : prefix;
}

// Serialized into the renderer. Keep this function independent of host bindings.
async function readPageBundle(response, limit) {
  const { status, headers, body } = response;
  const result = { status, source: '', headers: {
    etag: headers.get('etag') || undefined,
    'last-modified': headers.get('last-modified') || undefined
  } };
  if (status !== 200) {
    body?.cancel?.().catch(() => {});
    return result;
  }
  const length = headers.get('content-length')?.trim();
  if (/^[0-9]+$/.test(length) && Number(length) > limit) {
    body?.cancel?.().catch(() => {});
    throw new Error('原生界面组件过大');
  }
  if (!body?.getReader) {
    result.source = await response.text();
    if (result.source.length > limit) throw new Error('原生界面组件过大');
    return result;
  }
  // Content-Length can describe compressed bytes. Bound the decompressed stream too.
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        reader.cancel().catch(() => {});
        throw new Error('原生界面组件过大');
      }
      result.source += decoder.decode(value, { stream: true });
    }
    result.source += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}

export async function fetchBundleFromPage(client, origin, reqHeaders = {}, { chunked = false, chunkChars = NATIVE_BUNDLE_CHUNK_CHARS, maxLength = NATIVE_BUNDLE_MAX_LENGTH, timeoutMs = 25000 } = {}) {
  // A renderer can navigate while the direct bundle request is pending.
  const bundleUrl = new URL('/main.js', origin).href;
  const fetchInit = { headers: reqHeaders, mode: 'same-origin', redirect: 'error' };
  const expression = `fetch(${JSON.stringify(bundleUrl)},${JSON.stringify(fetchInit)}).then(r=>(${readPageBundle})(r,${JSON.stringify(maxLength)}))`;
  if (!chunked) {
    const fetched = await client.send('Runtime.evaluate', {
      expression,
      awaitPromise: true, returnByValue: true
    });
    if (fetched?.exceptionDetails || !fetched?.result?.value) throw new Error(formatCdpException('页面上下文读取原生界面组件失败', fetched?.exceptionDetails));
    return checkBundleResponse(fetched.result.value);
  }
  const deadline = performance.now() + timeoutMs;
  function remaining() {
    const ms = deadline - performance.now();
    if (ms <= 0) throw new Error('读取原生界面组件超时');
    return ms;
  }
  const fetched = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true, returnByValue: false
  }, remaining());
  if (fetched?.exceptionDetails) throw new Error(formatCdpException('页面上下文读取原生界面组件失败', fetched.exceptionDetails));
  const objectId = fetched?.result?.objectId;
  if (!objectId) throw new Error('页面上下文读取原生界面组件失败');
  try {
    const metaRes = await client.send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: 'function(){return{status:this.status,headers:this.headers,length:typeof this.source==="string"?this.source.length:-1};}',
      returnByValue: true
    }, remaining());
    remaining();
    if (metaRes?.exceptionDetails || !metaRes?.result?.value || typeof metaRes.result.value !== 'object') {
      throw new Error(formatCdpException('页面上下文读取原生界面组件失败', metaRes?.exceptionDetails));
    }
    const meta = checkBundleResponse(metaRes.result.value);
    const status = meta.status;
    const headers = meta.headers && typeof meta.headers === 'object' ? meta.headers : {};
    const totalLength = meta.length;
    if (status === 304) return { status: 304, headers, source: '' };
    if (!Number.isInteger(totalLength) || totalLength < 0) throw new Error('页面上下文读取原生界面组件失败');
    if (totalLength > maxLength) throw new Error('原生界面组件过大');
    if (totalLength === 0) return { status: 200, headers, source: '' };
    const parts = [];
    let start = 0;
    while (start < totalLength) {
      const step = Number.isInteger(chunkChars) && chunkChars > 0 ? chunkChars : NATIVE_BUNDLE_CHUNK_CHARS;
      const end = Math.min(start + step, totalLength);
      const expectedLen = end - start;
      const chunkRes = await client.send('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: 'function(s,e){if(e>s&&e<this.source.length){const a=this.source.charCodeAt(e-1),b=this.source.charCodeAt(e);if(a>=0xD800&&a<=0xDBFF&&b>=0xDC00&&b<=0xDFFF)e+=1;}return this.source.slice(s,e);}',
        arguments: [{ value: start }, { value: end }],
        returnByValue: true
      }, remaining());
      remaining();
      if (chunkRes?.exceptionDetails || typeof chunkRes?.result?.value !== 'string') {
        throw new Error(formatCdpException('页面上下文读取原生界面组件失败', chunkRes?.exceptionDetails));
      }
      const chunk = chunkRes.result.value;
      const lastTwo = chunk.length >= 2 ? [chunk.charCodeAt(chunk.length - 2), chunk.charCodeAt(chunk.length - 1)] : null;
      const endsWithSurrogatePair = Boolean(lastTwo && lastTwo[0] >= 0xD800 && lastTwo[0] <= 0xDBFF && lastTwo[1] >= 0xDC00 && lastTwo[1] <= 0xDFFF);
      const validLength = chunk.length === expectedLen || (end < totalLength && chunk.length === expectedLen + 1 && endsWithSurrogatePair);
      if (!validLength) throw new Error(`页面上下文读取原生界面组件失败 (分块长度不匹配: 期望 ${expectedLen}，实际 ${chunk.length})`);
      parts.push(chunk);
      start += chunk.length;
    }
    const source = parts.join('');
    if (source.length !== totalLength) throw new Error('页面上下文读取原生界面组件失败');
    return { status: 200, headers, source };
  } finally {
    await client.send('Runtime.releaseObject', { objectId }, Math.max(1, deadline - performance.now())).catch(() => {});
  }
}

export const CDP_REPLY_CHUNK_CHARS = 4 * 1024 * 1024;
export const COMPACT_DASHBOARD_MIN_ROWS = 256;

export async function sendHostReply(client, contextId, requestId, reply, { chunkChars = CDP_REPLY_CHUNK_CHARS } = {}) {
  const idJson = JSON.stringify(requestId);
  const limit = Number.isInteger(chunkChars) && chunkChars > 0 ? chunkChars : CDP_REPLY_CHUNK_CHARS;
  let serialized;
  try {
    serialized = JSON.stringify(reply);
  } catch (error) {
    serialized = JSON.stringify({ error: error?.message || '响应序列化失败' });
  }
  if (serialized === undefined) serialized = 'undefined';
  if (serialized.length <= limit) {
    await client.send('Runtime.evaluate', {
      expression: `globalThis.__agyPowertoolsReceive?.(${idJson},${serialized})`,
      contextId
    });
    return { chunked: false, chunks: 1, aborted: false };
  }
  const chunks = [];
  for (let offset = 0; offset < serialized.length; ) {
    let end = Math.min(offset + limit, serialized.length);
    if (end < serialized.length) {
      const lastCode = serialized.charCodeAt(end - 1);
      const nextCode = serialized.charCodeAt(end);
      if (lastCode >= 0xD800 && lastCode <= 0xDBFF && nextCode >= 0xDC00 && nextCode <= 0xDFFF) end += 1;
    }
    chunks.push(serialized.slice(offset, end));
    offset = end;
  }
  let sentAny = false;
  try {
    for (let i = 0; i < chunks.length; i += 1) {
      const res = await client.send('Runtime.evaluate', {
        expression: `globalThis.__agyPowertoolsReceiveChunk?.(${idJson},${i},${chunks.length},${JSON.stringify(chunks[i])})`,
        contextId,
        returnByValue: true
      });
      sentAny = true;
      if (res?.result?.value === 'abort') return { chunked: true, chunks: i + 1, aborted: true };
    }
    return { chunked: true, chunks: chunks.length, aborted: false };
  } catch (error) {
    if (sentAny) {
      try {
        await client.send('Runtime.evaluate', {
          expression: `globalThis.__agyPowertoolsReceiveChunk?.(${idJson},-1,0,"")`,
          contextId
        });
      } catch { /* Best-effort cleanup if the context or socket is already gone. */ }
    }
    throw error;
  }
}

export function findIdentifier(result, keys = ['conversationId', 'conversation_id', 'cascadeId', 'cascade_id']) {
  if (!result || typeof result !== 'object') return null;
  for (const key of keys) if (typeof result[key] === 'string' && result[key]) return result[key];
  for (const value of Object.values(result)) {
    if (value && typeof value === 'object') { const id = findIdentifier(value, keys); if (id) return id; }
  }
  return null;
}

const nativeDeclarations=createNativeDeclarationCache();
const pluginVersion=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
const CUSTOM_I18N_MAX_BYTES = 512 * 1024;
const PASTE_HOST_BINDING = '__agyPowertoolsPasteHost';
const PASTE_FILE_MAX_BYTES = 32 * 1024 * 1024;
const PASTE_BASE64_MAX_LENGTH = Math.ceil(PASTE_FILE_MAX_BYTES / 3) * 4;
const PASTE_FILE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const PASTE_FILE_MAX_DIR_BYTES = 256 * 1024 * 1024;

async function prunePastedTextFiles(dir, savedName, savedSize) {
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  let totalBytes = savedSize;
  for (const entry of entries) {
    if (entry.name === savedName || !/^pasted-.*\.txt$/.test(entry.name) || !entry.isFile()) continue;
    const path = join(dir, entry.name);
    const info = await fsp.lstat(path).catch(() => null);
    if (!info?.isFile()) continue;
    files.push({ path, size: info.size, mtimeMs: info.mtimeMs });
    totalBytes += info.size;
  }
  const cutoff = Date.now() - PASTE_FILE_MAX_AGE_MS;
  files.sort((a, b) => a.mtimeMs - b.mtimeMs);
  for (const { path, size, mtimeMs } of files) {
    if (mtimeMs >= cutoff && totalBytes <= PASTE_FILE_MAX_DIR_BYTES) break;
    try {
      await fsp.unlink(path);
      totalBytes -= size;
    } catch { /* Cleanup is best effort. */ }
  }
}

const CUSTOM_I18N_MAX_ENTRIES = 5000;
const CUSTOM_I18N_MAX_ENTRY_CHARS = 2000;

import { getLocalePack, getWebdavMessages, LANGUAGE_LABELS, SUPPORTED_LANGUAGES } from './locales/index.mjs';

export function loadCustomI18n(dataDir = join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools'), language = 'zh-CN', { onWarn = console.warn } = {}) {
  const filePath = join(dataDir, 'custom-i18n.json');
  try {
    const st = statSync(filePath);
    if (!st.isFile() || st.size <= 0) return [];
    if (st.size > CUSTOM_I18N_MAX_BYTES) {
      onWarn?.(`[agy-powertools] custom-i18n.json exceeds ${CUSTOM_I18N_MAX_BYTES} bytes (${st.size} bytes); skipping load.`);
      return [];
    }
    const raw = JSON.parse(readFileSync(filePath, 'utf8'));
    const builtIn = language === 'zh-CN' || language === 'zh-TW';
    const parsed = raw?.[language] || (builtIn ? raw : {});
    const pairs = [];
    let truncatedEntries = 0;
    const pushPair = (k, v) => {
      if (typeof k !== 'string' || typeof v !== 'string') return;
      const cleanK = k.trim(), cleanV = v.trim();
      if (!cleanK || !cleanV || cleanK.length > CUSTOM_I18N_MAX_ENTRY_CHARS || cleanV.length > CUSTOM_I18N_MAX_ENTRY_CHARS) return;
      if (pairs.length >= CUSTOM_I18N_MAX_ENTRIES) {
        truncatedEntries += 1;
        return;
      }
      pairs.push([cleanK, cleanV]);
    };
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (Array.isArray(item)) pushPair(item[0], item[1]);
      }
    } else if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) pushPair(k, v);
    }
    if (truncatedEntries > 0) {
      onWarn?.(`[agy-powertools] custom-i18n.json truncated at ${CUSTOM_I18N_MAX_ENTRIES} entries (${truncatedEntries} extra entries ignored).`);
    }
    return pairs;
  } catch {
    return [];
  }
}

export function loadCustomCss(dataDir, themeId = DEFAULT_CSS_THEME_ID, options) {
  return loadThemeCss(dataDir, themeId, options).css;
}

export function saveCustomCss(dataDir, css, themeId = DEFAULT_CSS_THEME_ID) {
  return saveThemeCss(dataDir, themeId, css);
}

const customCssActive = settings => Boolean(settings?.enabled && settings?.customCssEnabled === true);
const customCssExpression = (css, active, revision, themeId = DEFAULT_CSS_THEME_ID) =>
  `globalThis.__agyApplyCustomCss?.(${JSON.stringify(css)},${JSON.stringify(active)},${JSON.stringify(revision)},${JSON.stringify(typeof themeId === 'string' && themeId ? themeId : DEFAULT_CSS_THEME_ID)});`;

export { conversationStateFilesStamp };

function statStamp(filePath) {
  try {
    const st = statSync(filePath);
    return `${Math.trunc(st.mtimeMs)}:${st.size}`;
  } catch {
    return '0:0';
  }
}

function stableExecutionForCache(execution) {
  if (!execution || typeof execution !== 'object') return null;
  if (execution.live && typeof execution.live === 'object' && 'lastActivityAtMs' in execution.live) {
    const { lastActivityAtMs, ...restLive } = execution.live;
    return { ...execution, live: { ...restLive, hasLastActivity: Number.isFinite(lastActivityAtMs) } };
  }
  return execution;
}

function applyLocalSilentActivity(progress, execution, now) {
  const actMs = execution?.live?.lastActivityAtMs;
  if (
    !Number.isFinite(actMs) ||
    actMs > now + 5000 ||
    progress?.status !== 'running' ||
    (progress.phase !== 'streaming' && progress.phase !== 'thinking') ||
    (!Number.isFinite(progress.silentSinceMs) && !Number.isFinite(progress.silentMs))
  ) {
    return progress;
  }
  const nextSilentMs = Math.max(0, now - actMs);
  if (progress.silentSinceMs === actMs && progress.silentMs === nextSilentMs) return progress;
  return { ...progress, silentSinceMs: actMs, silentMs: nextSilentMs };
}

function quotaObserveSinceMs(groups, now) {
  const HOUR_MS = 3600_000;
  const FIVE_H_MS = 5 * HOUR_MS;
  const SEVEN_D_MS = 7 * 24 * HOUR_MS;
  const SKEW_MARGIN_MS = 24 * HOUR_MS;
  const MAX_LOOKBACK_MS = 14 * 24 * HOUR_MS;
  let earliest = Math.floor((now - HOUR_MS) / HOUR_MS) * HOUR_MS;
  for (const item of (Array.isArray(groups) ? groups : [])) {
    if (!item || typeof item !== 'object') continue;
    const buckets = Array.isArray(item.buckets) ? item.buckets : [item];
    for (const bucket of buckets) {
      if (!bucket || typeof bucket !== 'object' || bucket.disabled) continue;
      if (typeof bucket.remainingFraction !== 'number' || bucket.remainingFraction >= 1) continue;
      const isWeekly = bucket.window === 'weekly' || /weekly/i.test(bucket.bucketId || '');
      const winMs = isWeekly ? SEVEN_D_MS : FIVE_H_MS;
      const resetStart = Number.isFinite(bucket.resetTimeMs) ? bucket.resetTimeMs - winMs : now - winMs;
      const base = Math.min(resetStart, now - winMs) - SKEW_MARGIN_MS;
      const clamped = Math.max(base, now - MAX_LOOKBACK_MS);
      const candidate = Math.floor(clamped / HOUR_MS) * HOUR_MS;
      if (candidate < earliest) earliest = candidate;
    }
  }
  return Math.max(0, earliest);
}

function loadNativeBundle() {
  const dir = dirname(scriptPath);
  const dashboard = readFileSync(join(dir, 'dashboard.mjs'), 'utf8').replaceAll('export function', 'function');
  const cache = readFileSync(join(dir, 'cache.mjs'), 'utf8').replaceAll('export function', 'function');
  const accountHelpers = readFileSync(join(dir, 'account-helpers.mjs'), 'utf8').replaceAll('export function', 'function');
  const zhTw = readFileSync(join(dir, 'zh-tw.mjs'), 'utf8').replaceAll('export function', 'function');
  const promptEnhanceHotkey = readFileSync(join(dir, 'prompt-enhance-hotkey.mjs'), 'utf8')
    .replaceAll('export const', 'const').replaceAll('export function', 'function');
  const bindings = readFileSync(join(dir, 'native-bindings.js'), 'utf8');
  const sshPaste = readFileSync(join(dir, 'native-ssh-paste.mjs'), 'utf8').replaceAll('export function', 'function');
  const sidebarDrop = readFileSync(join(dir, 'native-sidebar-drop.mjs'), 'utf8').replaceAll('export function', 'function');
  const composerDrop = readFileSync(join(dir, 'native-composer-drop.mjs'), 'utf8').replaceAll('export function', 'function');
  const autoAllow = readFileSync(join(dir, 'native-auto-allow.mjs'), 'utf8').replaceAll('export function', 'function');
  const motion = readFileSync(join(dir, 'native-motion.mjs'), 'utf8')
    .replaceAll('export const', 'const').replaceAll('export function', 'function');
  const scripts = [sshPaste, sidebarDrop, composerDrop, autoAllow, motion, ...['native-client.js', 'native-i18n.js', 'native-fonts.js', 'native-sidebar-monitor.js', 'native-ui.js'].map(name => readFileSync(join(dir, name), 'utf8'))].join('\n');
  const panelsDigest = createHash('sha256').update(readFileSync(join(dir, 'native-panels.js'))).digest('hex');
  const bundleHash = createHash('sha256').update([pluginVersion, dashboard, cache, accountHelpers, zhTw, promptEnhanceHotkey, bindings, scripts, panelsDigest].join('\n')).digest('hex').slice(0, 16);
  return { dashboard, cache, accountHelpers, zhTw, promptEnhanceHotkey, bindings, scripts, bundleHash };
}

export function nativeBundleHash() {
  return loadNativeBundle().bundleHash;
}

export function nativeSource(origin,declaredNames=[],{dataDir=join(homedir(),'.gemini','antigravity','plugin_data','agy-powertools'), settingsObj=createSettingsStore(dataDir).get(), fxRate, fxRates, customCss, customCssRevision=0, bundle}={}) {
  const { dashboard, cache, accountHelpers, zhTw, promptEnhanceHotkey, bindings, scripts, bundleHash } = bundle || loadNativeBundle();
  const aliases=['B','HC','IC','JC','KC','GC','Uy','XP','UP','TP','VP','dq','k0','Sy','kT','lT','mT','nT','um','HU','I','tc','Wb','IJ','LN','VD','Wz','YF','MUa','Gy','Shd','createProjectMsg','convActions'];
  const customI18n=loadCustomI18n(dataDir,settingsObj.language);
  const active=customCssActive(settingsObj);
  const resolvedTheme=resolveCustomCssTheme(dataDir,settingsObj?.customCssTheme);
  const resolvedCustomCss=typeof customCss==='string'?customCss:(active?loadThemeCss(dataDir,resolvedTheme.id,{materialize:true}).css:'');
  const storedFx=createExchangeRateStore(dataDir).getRates();
  const resolvedFxRates={};
  for(const cur of FX_CURRENCIES){
    const cand=fxRates&&typeof fxRates==='object'?fxRates[cur]:undefined;
    resolvedFxRates[cur]=isValidFxRate(cand,cur)?cand:storedFx[cur];
  }
  if(isValidFxRate(fxRate,'CNY'))resolvedFxRates.CNY=fxRate;
  const resolvedFxRate=resolvedFxRates.CNY;
  return `if(location.origin===${JSON.stringify(origin)} && window===window.top && (globalThis.__agyPowertools?.version!==${JSON.stringify(pluginVersion)}||globalThis.__agyPowertools?.bundleHash!==${JSON.stringify(bundleHash)}||(globalThis.__agyPowertools?.status?.renderHealthy??globalThis.__agyPowertools?.status?.healthy)===false) && !globalThis.__agyNativeBootPending && !(globalThis.__agyCompatibilityError && globalThis.__agyCompatibilityBlocked!==false && globalThis.__agyCompatibilityErrorVersion===${JSON.stringify(pluginVersion)} && globalThis.__agyCompatibilityErrorBundleHash===${JSON.stringify(bundleHash)})){
globalThis.__agyBundleHash=${JSON.stringify(bundleHash)};
globalThis.__agyDefaultSettings=${JSON.stringify(DEFAULT_SETTINGS)};
globalThis.__agyPasteFileMaxBytes=${PASTE_FILE_MAX_BYTES};
globalThis.__agyInitialSettings=${JSON.stringify(settingsObj)};
globalThis.__agyFxRate=${JSON.stringify(resolvedFxRate)};
globalThis.__agyFxRates=${JSON.stringify(resolvedFxRates)};
globalThis.__agyCurrencyMeta=${JSON.stringify(CURRENCY_META)};
globalThis.__agyLanguages=${JSON.stringify(LANGUAGE_LABELS)};
globalThis.__agyLocalePack=${JSON.stringify(getLocalePack(settingsObj.language))};
globalThis.__agyWebdavStrings=${JSON.stringify(getWebdavMessages(settingsObj.language))};
globalThis.__agyCustomI18n=${JSON.stringify(customI18n)};
globalThis.__agyCustomCss=${JSON.stringify(resolvedCustomCss)};
globalThis.__agyCustomCssTheme=${JSON.stringify(resolvedTheme.id)};
globalThis.__agyCustomCssRevision=${JSON.stringify(customCssRevision)};
globalThis.__agyProject=${JSON.stringify(projectInfo())};\nglobalThis.__agyPlatform=${JSON.stringify(process.platform)};\n(()=>{${dashboard}\n${cache}\n${accountHelpers}\n${zhTw}\n${promptEnhanceHotkey}\nglobalThis.__agyToZhTw=toZhTw;\nglobalThis.__agyPromptEnhanceHotkey={DEFAULT_PROMPT_ENHANCE_HOTKEY,validatePromptEnhanceHotkey,normalizePromptEnhanceHotkey,isValidPromptEnhanceHotkey,parsePromptEnhanceHotkey,formatPromptEnhanceHotkey,capturePromptEnhanceHotkeyEvent,matchPromptEnhanceHotkey};\nglobalThis.__agyDashboard={modelIdentity,modelDisplayName,timestampToMs,resolveWeeklyQuotaWindow,dateRange,summarizeRequests,overviewSummaryRangeKey,subscriptionIdentity,cacheObservation,distributionModels,summarizeDevices,distributionDevices,projectIdentity,summarizeProjects,distributionProjects,annotateCacheAnomalies,isBufferedTailFlush,resolveRequestSpeed,robustPeakTps,classifyModelRouting,extractAccountSwitchTimestamps,annotateModelRoutingSwitches,summarizeResponseModels,summarizeModelVariants,encodeCompactRows,decodeCompactRows};\nglobalThis.__agyAccounts={resolveCurrentAccount,quotaGroupMeta,resolveModelQuotaGroup,accountBucketStatus,summarizeAccountQuota,formatRelativeTime,formatResetCountdown,formatCompactCountdown,accountInitials,selectAutoSwitchCandidate,weeklyPaceSummary,buildBurnCurveSparkline,formatBurnSpan};\nglobalThis.__agyQuota={weeklyPaceSummary};})();\n${bindings}\nglobalThis.__agyNativeBootPending=true;\n
(function boot() {
  if (!document.head || !document.body || !globalThis.ReactDOM?.createRoot || !globalThis.createFileRoute) {
    setTimeout(boot, 100);
    return;
  }
  const finish = (resolved, scopeHookFailure) => {
    globalThis.__agyNativeBindings = resolved.bindings;
    globalThis.__agyNativeBindingNames = resolved.names;
    globalThis.__agyScopeHookFailure = scopeHookFailure;
    delete globalThis.__agyCompatibilityError;
    delete globalThis.__agyCompatibilityErrorVersion;
    delete globalThis.__agyCompatibilityErrorBundleHash;
    delete globalThis.__agyCompatibilityErrorCount;
    delete globalThis.__agyCompatibilityBlocked;
    try { globalThis.__agyCompatNotice?.dispose?.(); } catch {}
    try { delete globalThis.__agyScopeExports; } catch {}
    (function({${aliases.join(',')}}) {
      ${scripts}
    })(resolved.bindings);
  };
  const tryResolve = () => {
    globalThis.__agyPowertools?.dispose();
    return globalThis.__agyResolveNativeBindings(${JSON.stringify(declaredNames)});
  };
  const callBootHost = (method, extra = {}) => new Promise((resolve, reject) => {
    if (typeof globalThis.__agyPowertoolsHost !== 'function') {
      reject(new Error('host unavailable'));
      return;
    }
    const reqId = -Math.floor(Math.random() * 1e9 + 1);
    const prevRecv = globalThis.__agyPowertoolsReceive;
    let done = false;
    const cleanup = () => {
      clearTimeout(timer);
      if (globalThis.__agyPowertoolsReceive === bootRecv) globalThis.__agyPowertoolsReceive = prevRecv;
    };
    const bootRecv = (id, payload) => {
      if (id === reqId) {
        if (done) return;
        done = true;
        cleanup();
        if (payload?.error) reject(new Error(payload.error));
        else resolve(payload);
        return;
      }
      if (typeof prevRecv === 'function') return prevRecv(id, payload);
    };
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        cleanup();
        reject(new Error(method + ' timeout'));
      }
    }, ['native.bridgeScope', 'native.bridgeAndHookFast', 'native.installScopeHooks'].includes(method) ? 60000 : 15000);
    globalThis.__agyPowertoolsReceive = bootRecv;
    try {
      globalThis.__agyPowertoolsHost(JSON.stringify({ id: reqId, method, ...extra }));
    } catch (err) {
      if (!done) {
        done = true;
        cleanup();
        reject(err);
      }
    }
  });
  const installScopeHooks = async names => {
    const required = ['resolve', 'segment', 'menu'].filter(key => names[key]);
    const hookVars = [...required.map(key => names[key]), names.sidebarItems, names.nativeContextMenu, names.convActions].filter(Boolean);
    if (!hookVars.length) return;
    try {
      const result = await callBootHost('native.installScopeHooks', { names: hookVars });
      const installed = new Set([...(result?.hooked || []), ...(result?.reused || [])]);
      const failed = required.filter(key => result?.failed?.includes(names[key]) || !installed.has(names[key]));
      if (failed.length) return { failed, reason: result?.reason || (result?.ok ? 'partial_install' : 'install_failed') };
    } catch (error) {
      if (required.length) return { failed: required, reason: error?.message || String(error) };
    }
  };
  const recordCompatFailure = (message, hard) => {
    const sameTarget = globalThis.__agyCompatibilityErrorVersion === ${JSON.stringify(pluginVersion)} && globalThis.__agyCompatibilityErrorBundleHash === ${JSON.stringify(bundleHash)};
    const nextCount = sameTarget ? (Number(globalThis.__agyCompatibilityErrorCount) || 0) + 1 : 1;
    globalThis.__agyCompatibilityError = message;
    globalThis.__agyCompatibilityErrorVersion = ${JSON.stringify(pluginVersion)};
    globalThis.__agyCompatibilityErrorBundleHash = ${JSON.stringify(bundleHash)};
    globalThis.__agyCompatibilityErrorCount = nextCount;
    globalThis.__agyCompatibilityBlocked = Boolean(hard || nextCount >= 3);
    if (globalThis.__agyCompatibilityBlocked && typeof globalThis.__agyPowertoolsHost === 'function') {
      const clientVersion = typeof navigator === 'object' ? (String(navigator?.userAgent || '').match(/Antigravity\\/([0-9.]+)/)?.[1] || '') : '';
      void callBootHost('native.compatBlocked', { error: message, clientVersion }).catch(() => {});
    }
  };
  try {
    finish(tryResolve());
    delete globalThis.__agyNativeBootPending;
  } catch (firstError) {
    if (typeof globalThis.__agyPowertoolsHost !== 'function') {
      recordCompatFailure(firstError.message, false);
      console.error(firstError);
      delete globalThis.__agyNativeBootPending;
      return;
    }
    let hard = false;
    callBootHost('native.bridgeScope').then(async bridge => {
      let resolved;
      try {
        resolved = tryResolve();
      } catch (error) {
        if (bridge?.ok === false) {
          const details = [bridge.reason, bridge.fastPathError].filter(Boolean).join(', ');
          throw new Error(error.message + (details ? ' (' + details + ')' : ''), { cause: error });
        }
        hard = String(error?.message || '').startsWith('Antigravity compatibility:');
        throw error;
      }
      const scopeHookFailure = await installScopeHooks(resolved.names);
      finish(resolved, scopeHookFailure);
    }).catch(err => {
      try { delete globalThis.__agyScopeExports; } catch {}
      const msg = String(err?.message || '').startsWith('Antigravity compatibility:') ? err.message : firstError.message;
      recordCompatFailure(msg, hard);
      console.error(firstError, err);
    }).finally(() => {
      delete globalThis.__agyNativeBootPending;
    });
  }
})();
true;
}`;
}

export function swarmI18nSource(settingsObj, { dataDir = join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools'), customCss, customCssRevision = 0 } = {}) {
  settingsObj ??= createSettingsStore(dataDir).get();
  const zhTw = readFileSync(join(dirname(scriptPath), 'zh-tw.mjs'), 'utf8').replaceAll('export function', 'function');
  const i18n = readFileSync(join(dirname(scriptPath), 'native-i18n.js'), 'utf8');
  const resolvedTheme = resolveCustomCssTheme(dataDir, settingsObj?.customCssTheme);
  const initial = {
    enabled: settingsObj?.enabled !== false,
    customCssEnabled: settingsObj?.customCssEnabled === true,
    customCssTheme: resolvedTheme.id,
    language: SUPPORTED_LANGUAGES.includes(settingsObj?.language) ? settingsObj.language : DEFAULT_SETTINGS.language,
    localizeHostUi: settingsObj?.localizeHostUi !== false
  };
  const hostLang = resolveHostUiLanguage(initial);
  const customI18n = loadCustomI18n(dataDir,hostLang);
  const active = customCssActive(initial);
  const resolvedCustomCss = typeof customCss === 'string' ? customCss : (active ? loadThemeCss(dataDir, resolvedTheme.id, { materialize: true }).css : '');
  return `if(${SWARM_TARGET_RE}.test(location.href)){
globalThis.__agyInitialSettings=${JSON.stringify(initial)};
globalThis.__agyLanguages=${JSON.stringify(LANGUAGE_LABELS)};
globalThis.__agyLocalePack=${JSON.stringify(getLocalePack(hostLang))};
globalThis.__agyCustomI18n=${JSON.stringify(customI18n)};
globalThis.__agyCustomCssTheme=${JSON.stringify(resolvedTheme.id)};
globalThis.__agyCustomCssRevision=${JSON.stringify(customCssRevision)};
{
  const styleId = 'agy-powertools-custom-css';
  let active = ${JSON.stringify(active)};
  let themeId = ${JSON.stringify(resolvedTheme.id)};
  const syncStyle = () => {
    const css = typeof globalThis.__agyCustomCss === 'string' ? globalThis.__agyCustomCss : '';
    let style = document.getElementById(styleId);
    if (!active || !css) { style?.remove(); return; }
    if (!document.head) return;
    if (!style) {
      style = document.createElement('style');
      style.id = styleId;
    }
    if (style.textContent !== css) style.textContent = css;
    if (style.parentNode !== document.head || style.nextSibling) document.head.append(style);
  };
  const applyCss = (css, enabled, rev = globalThis.__agyCustomCssRevision, nextTheme) => {
    if (typeof rev === 'number' && typeof globalThis.__agyCustomCssRevision === 'number' && rev < globalThis.__agyCustomCssRevision) return;
    if (typeof enabled === 'boolean') active = enabled;
    if (typeof nextTheme === 'string' && nextTheme) themeId = nextTheme;
    globalThis.__agyCustomCss = typeof css === 'string' ? css : '';
    globalThis.__agyCustomCssTheme = themeId;
    syncStyle();
    globalThis.__agyCustomCssRevision = globalThis.__agyCustomCssAppliedRev = rev;
    globalThis.__agyCustomCssAppliedActive = active;
    globalThis.__agyCustomCssAppliedTheme = themeId;
  };
  globalThis.__agyApplyCustomCss = applyCss;
  if (!document.head) document.addEventListener('DOMContentLoaded', () => {
    if (globalThis.__agyApplyCustomCss === applyCss) syncStyle();
  }, { once: true });
  applyCss(${JSON.stringify(resolvedCustomCss)}, active, globalThis.__agyCustomCssRevision, themeId);
}
(()=>{${zhTw}\nglobalThis.__agyToZhTw=toZhTw;})();\n${i18n}\nglobalThis.__agyLocalization?.apply(${JSON.stringify(hostLang)},false);\n}`;
}

const AUTO_ALLOW_LOG_MAX_ENTRIES = 200;
const AUTO_ALLOW_LOG_MAX_BYTES = 128 * 1024;

export function appendAutoAllowLog(dataDir, rawEntry, { maxEntries = AUTO_ALLOW_LOG_MAX_ENTRIES } = {}) {
  const entry = sanitizeAutoAllowLogEntry(rawEntry);
  if (!entry) return null;
  const logPath = join(dataDir, 'auto-allow.jsonl');
  mkdirSync(dataDir, { recursive: true });
  appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
  try {
    const raw = readFileSync(logPath, 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    if (lines.length > maxEntries || Buffer.byteLength(raw, 'utf8') > AUTO_ALLOW_LOG_MAX_BYTES) {
      let keptLines = lines.slice(-maxEntries);
      let kept = keptLines.join('\n') + '\n';
      while (keptLines.length > 1 && Buffer.byteLength(kept, 'utf8') > AUTO_ALLOW_LOG_MAX_BYTES) {
        keptLines = keptLines.slice(1);
        kept = keptLines.join('\n') + '\n';
      }
      atomicWriteFile(logPath, kept, { encoding: 'utf8' });
    }
  } catch { /* Best-effort rotation. */ }
  return entry;
}

export function readAutoAllowLog(dataDir, { limit = 50 } = {}) {
  const logPath = join(dataDir, 'auto-allow.jsonl');
  if (!existsSync(logPath)) return [];
  try {
    const lines = readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean);
    const slice = limit > 0 ? lines.slice(-limit) : lines;
    const out = [];
    for (const line of slice) {
      try { out.push(JSON.parse(line)); } catch {}
    }
    return out;
  } catch { return []; }
}

const isTransientTimeoutError = error => {
  const name = error?.name || '';
  const code = error?.code || error?.cause?.code || '';
  return name === 'TimeoutError' || name === 'AbortError' || code === 'ABORT_ERR' || code === 'UND_ERR_HEADERS_TIMEOUT' || code === 'UND_ERR_BODY_TIMEOUT';
};

export function detectLeakedEnvProxyConfig(env = process.env) {
  const reasons = [];
  const nodeOptions = typeof env?.NODE_OPTIONS === 'string' ? env.NODE_OPTIONS : '';
  if (/(?:^|\s)--use-env-proxy(?:=[^\s]*)?(?=\s|$)/.test(nodeOptions)) {
    reasons.push('NODE_OPTIONS=--use-env-proxy');
  }
  if (String(env?.NODE_USE_ENV_PROXY ?? '').trim() === '1') {
    reasons.push('NODE_USE_ENV_PROXY=1');
  }
  return reasons;
}

export function sanitizePollError(error) {
  if (!error) return '';
  const cause = error?.cause && typeof error.cause === 'object' ? error.cause : null;
  const firstSubError = Array.isArray(cause?.errors)
    ? cause.errors.find(item => item && (item.message || item.code))
    : null;
  const code = String(error?.code || cause?.code || firstSubError?.code || '').trim();
  const rawMessage = typeof error?.message === 'string' && error.message.trim()
    ? error.message.trim()
    : (typeof error === 'string' ? error.trim() : '');
  const causeMessage = typeof cause?.message === 'string' && cause.message.trim()
    ? cause.message.trim()
    : (typeof firstSubError?.message === 'string' ? firstSubError.message.trim() : '');
  let text = (!rawMessage || /^fetch failed$/i.test(rawMessage)) && causeMessage
    ? causeMessage
    : rawMessage;
  if (!text) text = String(error?.name || code || 'unknown error');
  text = text.split(/\r?\n/, 1)[0].trim();
  text = text.replace(/,\s*(?:open|stat|lstat|access|read|scandir)\s+['"][^'"]*['"]\s*$/i, '');
  text = redactSensitiveText(text);
  text = text.replace(/\b([a-z][a-z0-9+.-]*:\/\/[^\s?#"'`<>]+)[?#][^\s"'`<>]*/gi, '$1');
  text = text
    .replace(/\b[A-Za-z]:[\\/][^\s"'`,;)]+/g, '<path>')
    .replace(/\\\\[^\s\\]+\\[^\s"'`,;)]+/g, '<path>')
    .replace(/(^|[\s(['"])(\/(?:Users|home|var|tmp|opt|etc|private|mnt|Volumes|root|Library|Applications|System)\/[^\s"'`,;)]+)/g, '$1<path>');
  if (code && !text.includes(code)) {
    text = `${code}: ${text}`;
  } else if (!code && error?.name && error.name !== 'Error' && error.name !== 'TypeError' && !text.startsWith(error.name)) {
    text = `${error.name}: ${text}`;
  }
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > 200) text = `${text.slice(0, 197)}...`;
  return text;
}

function fetchLoopbackJsonDirect(url, signal) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' || !isLoopbackHubUrl(parsed)) {
    return Promise.reject(new Error('只支持本机调试接口'));
  }
  return new Promise((resolve, reject) => {
    const req = httpGet(parsed, { agent: false, signal }, res => {
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        reject(new Error(`调试接口返回异常 (${res.statusCode})`));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 8 * 1024 * 1024) {
          req.destroy(new Error('调试接口返回过大'));
        }
      });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (err) { reject(err); }
      });
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

function isNonLocalSshKind(kind) {
  const k = String(kind || '').trim().toLowerCase();
  return Boolean(k && k !== 'local');
}

export function startNativeIntegration({ parseSessionData = defaultParseSessionData, portFile, dataDir = join(homedir(),'.gemini','antigravity','plugin_data','agy-powertools'), onStatus = console.log, onMissingDebugPort, onDebugPortReady, onCompatibilityError, onCompatibilityRecovered, connect=connectCdp,discover=nativeDeclarations, remoteTelemetry, wsl: wslOption, createCdpBridge, scheduleRelaunch = scheduleRelaunchWithDebugPort, verifyRelaunch = verifyRelaunchStarted, installUpdate = startUpdate, getUpdateStatus = updateStatus, updateChecks: updateChecksOverride, settings = createSettingsStore(dataDir), accountsStore, accountsVault, sshHostAccountsStore, fxStore, macLauncher, windowsLauncher, detectProxies: detectProxiesOverride, translator: translatorOverride, titleRenamer: titleRenamerOverride, conversationServiceFetcher, intentPredictor: intentPredictorOverride, promptEnhancer: promptEnhancerOverride, aiProvidersStore: aiProvidersStoreOverride, aiProvider: aiProviderOverride, externalAgent: externalAgentOverride, localHtmlPreview, getSidecarOrigin, getAllowedWorkspaceRoots: getAllowedWorkspaceRootsOverride, platform = process.platform, home, env = process.env, pluginDir = defaultPluginDir, forceReload = false, sqliteOnly = false }) {
  const wsl = typeof wslOption === 'boolean' ? wslOption : isWindowsHostedWsl({ platform, env });
  const safetyMonitor = createSafetyMonitor({ platform, env, home, wsl });
  const expectedBundleHash = nativeBundleHash();
  let cachedBootBundle = null;
  let cachedPanelsCode = null;
  let cachedCalendarVendorCode = null;
  let bootBundleIdleTimer = null;
  const BOOT_BUNDLE_IDLE_MS = 30_000;
  const scheduleBootBundleIdleRelease = () => {
    if (bootBundleIdleTimer) clearTimeout(bootBundleIdleTimer);
    bootBundleIdleTimer = setTimeout(() => {
      bootBundleIdleTimer = null;
      cachedBootBundle = null;
      cachedPanelsCode = null;
      cachedCalendarVendorCode = null;
    }, BOOT_BUNDLE_IDLE_MS);
    bootBundleIdleTimer.unref?.();
  };
  const getBootBundle = () => {
    if (!cachedBootBundle) cachedBootBundle = loadNativeBundle();
    scheduleBootBundleIdleRelease();
    return cachedBootBundle;
  };
  const resolvedHome = home || installationPaths().home;
  const LOCAL_EXTERNAL_BUSY_CACHE_MS = 1500;
  let cachedLocalExternalBusy = false;
  let cachedLocalExternalBusyAt = 0;
  const checkLocalExternalRuntimeBusy = () => {
    const homeDataDir = installationPaths(resolvedHome).data;
    const busy = isExternalRuntimeBusy(dataDir) || (homeDataDir !== dataDir && isExternalRuntimeBusy(homeDataDir));
    cachedLocalExternalBusy = busy;
    cachedLocalExternalBusyAt = Date.now();
    return busy;
  };
  const readCachedLocalExternalRuntimeBusy = () => {
    const nowMs = Date.now();
    if (cachedLocalExternalBusyAt > 0 && nowMs >= cachedLocalExternalBusyAt && nowMs - cachedLocalExternalBusyAt < LOCAL_EXTERNAL_BUSY_CACHE_MS) {
      return cachedLocalExternalBusy;
    }
    return checkLocalExternalRuntimeBusy();
  };
  const pricing = createPricingStore(dataDir, { home: resolvedHome, env });
  const fx = fxStore || createExchangeRateStore(dataDir, { home: resolvedHome, env });
  const quota = createQuotaTracker(dataDir);
  const updateChecks = updateChecksOverride || createUpdateCheckStore(dataDir, { check: opts => checkForUpdates({ ...opts, home: resolvedHome }) });
  updateChecks.setChannel(settings.get().updateChannel);
  const thinkingTranslator = translatorOverride || createThinkingTranslator({
    dataDir,
    home: resolvedHome,
    env,
    persistDebounceMs: 1500
  });
  const intentPredictor = intentPredictorOverride || createIntentPredictor();
  const promptEnhancer = promptEnhancerOverride || createPromptEnhancer();
  const aiProviders = aiProvidersStoreOverride || createAiProvidersStore(dataDir);
  let codexQuotaReaderPromise = null;
  const readCodexQuota = async (...args) => {
    const reader = await (codexQuotaReaderPromise ||= import('./codex-bridge.mjs').then(m => m.createCodexQuotaReader({ home: resolvedHome, env, platform })).catch(err => { codexQuotaReaderPromise = null; throw err; }));
    return reader(...args);
  };
  const codexQuotaEnabled = () => {
    const { enabled, overviewQuota, overviewCodexQuota } = settings.get();
    return enabled !== false && overviewQuota === true && overviewCodexQuota === true;
  };
  const externalAgent = externalAgentOverride || createExternalAgentService({ dataDir, home: resolvedHome, providerStore: aiProviders });
  const aiProvider = {
    validateAiEndpoint: aiProviderOverride?.validateAiEndpoint || validateAiEndpoint,
    listModels: aiProviderOverride?.listModels || listAiModels,
    testConnection: aiProviderOverride?.testConnection || testAiConnection
  };
  const redactSecret = (msg, ...secrets) => {
    let text = typeof msg === 'string' ? msg : String(msg || '');
    for (const secret of secrets) {
      const key = typeof secret === 'string' ? secret.trim() : '';
      if (key && key.length >= 4) text = text.split(key).join('[REDACTED]');
    }
    return text;
  };
  const resolveModelConfig = rawModelRef => {
    const found = aiProviders.resolveModel(rawModelRef);
    if (!found.ok) {
      return { ok: false, code: found.code, error: found.error };
    }
    const endpoint = aiProvider.validateAiEndpoint({
      protocol: found.protocol,
      baseUrl: found.baseUrl,
      apiKey: found.apiKey,
      requireKeyForRemote: true
    });
    if (!endpoint.ok) {
      return { ok: false, code: endpoint.code, error: endpoint.error };
    }
    const resolvedProtocol = endpoint.protocol || endpoint.provider || found.protocol;
    return {
      ok: true,
      provider: resolvedProtocol,
      providerId: found.provider?.id,
      protocol: resolvedProtocol,
      baseUrl: endpoint.baseUrl || DEFAULT_BASE_URLS[resolvedProtocol] || found.baseUrl,
      apiKey: found.apiKey,
      model: found.model,
      modelMeta: found.modelMeta
    };
  };
  const updateComponentSettings = (update, options) => updateInstalledComponentSettings({ home, pluginDir, dataDir }, settings, update, options);
  let optionalComponentsMigrated = false;
  const hasTitleSinceSetting = Object.hasOwn(DEFAULT_SETTINGS, 'betaSidebarTitleTranslateSince');
  if (hasTitleSinceSetting && settings.get().betaSidebarTitleTranslate === true && !(settings.get().betaSidebarTitleTranslateSince > 0)) {
    settings.set({ betaSidebarTitleTranslateSince: Date.now() });
  }
  const titleRenamer = titleRenamerOverride || createConversationTitleAutoRenamer({
    getSettings: () => settings.get(),
    translator: thinkingTranslator,
    resolveModelConfig,
    env,
    fetcher: conversationServiceFetcher,
    dataDir,
    conversationsDir: join(env.ANTIGRAVITY_APP_DATA_DIR || join(resolvedHome, '.gemini', 'antigravity'), 'conversations')
  });
  titleRenamer.sync();
  const resolveProviderEndpoint = request => {
    const providerId = typeof request?.providerId === 'string' ? request.providerId.trim() : '';
    let protocol;
    let baseUrl;
    let apiKey;
    if (providerId) {
      const saved = aiProviders.get(providerId);
      if (!saved) {
        return { ok: false, code: 'provider-not-found', error: `AI provider not found: ${providerId}` };
      }
      protocol = (typeof request.protocol === 'string' && request.protocol.trim())
        ? request.protocol
        : ((typeof request.provider === 'string' && request.provider.trim()) ? request.provider : saved.protocol);
      baseUrl = request.baseUrl !== undefined ? request.baseUrl : saved.baseUrl;
      apiKey = request.apiKey !== undefined ? request.apiKey : saved.apiKey;
    } else {
      protocol = request?.protocol || request?.provider || '';
      baseUrl = request?.baseUrl;
      apiKey = typeof request?.apiKey === 'string' ? request.apiKey : '';
    }
    const normalizedProto = String(protocol || '').trim().toLowerCase();
    const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
    const endpoint = aiProvider.validateAiEndpoint({
      protocol,
      baseUrl,
      apiKey: cleanKey,
      requireKeyForRemote: true
    });
    if (!endpoint.ok) {
      return { ok: false, code: endpoint.code, error: endpoint.error };
    }
    const resolvedProtocol = endpoint.protocol || endpoint.provider || (AI_PROTOCOLS.includes(normalizedProto) ? normalizedProto : '');
    return {
      ok: true,
      provider: resolvedProtocol,
      protocol: resolvedProtocol,
      baseUrl: endpoint.baseUrl || DEFAULT_BASE_URLS[resolvedProtocol] || '',
      apiKey: cleanKey
    };
  };
  const abortClientBetaRequests = client => {
    if (!client) return;
    for (const map of [client.translateAborts, client.predictAborts, client.enhanceAborts]) {
      if (!map) continue;
      for (const ctrl of map.values()) {
        try { ctrl.abort(); } catch {}
      }
      map.clear();
    }
    client.activityBatchReqIds?.clear();
  };
  const abortAllBetaMap = mapName => {
    for (const c of clients.values()) {
      const map = c?.[mapName];
      if (!map) continue;
      for (const ctrl of map.values()) {
        try { ctrl.abort(); } catch {}
      }
      map.clear();
      if (mapName === 'translateAborts') c?.activityBatchReqIds?.clear();
    }
  };
  const abortAllActivityBatches = () => {
    for (const c of clients.values()) {
      const map = c?.translateAborts;
      if (!map) continue;
      for (const [reqId, ctrl] of [...map.entries()]) {
        if (c.activityBatchReqIds?.has(reqId) || reqId.startsWith('act-')) {
          map.delete(reqId);
          c.activityBatchReqIds?.delete(reqId);
          try { ctrl.abort(); } catch {}
        }
      }
    }
  };
  const abortAllThinkingTranslates = () => {
    for (const c of clients.values()) {
      const map = c?.translateAborts;
      if (!map) continue;
      for (const [reqId, ctrl] of [...map.entries()]) {
        if (!c.activityBatchReqIds?.has(reqId) && !reqId.startsWith('act-')) {
          map.delete(reqId);
          try { ctrl.abort(); } catch {}
        }
      }
    }
  };
  const hasAnyTranslateConsumer = s => Boolean(
    s && (s.betaThinkingTranslate || s.betaActivityTranslate || s.betaSidebarTitleTranslate)
  );
  const proxySettingsChanged = (a, b) => (
    a?.proxyEnabled !== b?.proxyEnabled ||
    a?.proxyUrl !== b?.proxyUrl ||
    a?.proxyBypass !== b?.proxyBypass ||
    a?.proxyForceHttp1 !== b?.proxyForceHttp1
  );
  const remote = remoteTelemetry ?? createRemoteTelemetryBridge({ onStatus: message => status(message) });
  const sshAccounts = createSshAccountStore(dataDir);
  const sshQuotaTrackers = new Map();
  const sshQuotaFor = host => {
    const scope = sshHostScope(host);
    if (!sshQuotaTrackers.has(scope)) {
      sshQuotaTrackers.set(scope, createQuotaTracker(join(dataDir, 'ssh-quota', scope)));
    }
    return sshQuotaTrackers.get(scope);
  };
  const SESSION_SNAPSHOT_MAX_ENTRIES = 6;
  const SESSION_SNAPSHOT_IDLE_MS = 120_000;
  const REMOTE_TRAJECTORY_MAX_ENTRIES = 8;
  const LOCAL_STATE_CACHE_MAX_ENTRIES = 8;
  const sessionFileSnapshots = new Map();
  let sessionSnapshotIdleTimer = null;
  const scheduleSessionSnapshotSweep = () => {
    if (sessionSnapshotIdleTimer) { clearTimeout(sessionSnapshotIdleTimer); sessionSnapshotIdleTimer = null; }
    if (stopped || !sessionFileSnapshots.size) return;
    const now = Date.now();
    let nextDelay = SESSION_SNAPSHOT_IDLE_MS;
    for (const [key, entry] of sessionFileSnapshots) {
      const remaining = SESSION_SNAPSHOT_IDLE_MS - (now - entry.lastUsedAt);
      if (remaining <= 0) sessionFileSnapshots.delete(key);
      else if (remaining < nextDelay) nextDelay = remaining;
    }
    if (!sessionFileSnapshots.size) return;
    sessionSnapshotIdleTimer = setTimeout(() => {
      sessionSnapshotIdleTimer = null;
      scheduleSessionSnapshotSweep();
    }, nextDelay);
    sessionSnapshotIdleTimer.unref?.();
  };
  const sessionReads = new Map();
  const remoteTrajectorySnapshots = new Map();
  let remoteTrajectoryIngestSeq = 0;
  function rememberRemoteTrajectory(cid, raw) {
    if (!cid || !isValidConversationId(cid) || !raw || typeof raw !== 'object') return null;
    const data = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!Array.isArray(data.steps) && !Array.isArray(data.generatorMetadata)) return null;
    const rev = Number.isInteger(raw.rev) && raw.rev > 0 ? raw.rev : ++remoteTrajectoryIngestSeq;
    const entry = { rev, data };
    remoteTrajectorySnapshots.delete(cid);
    remoteTrajectorySnapshots.set(cid, entry);
    if (remoteTrajectorySnapshots.size > REMOTE_TRAJECTORY_MAX_ENTRIES) {
      remoteTrajectorySnapshots.delete(remoteTrajectorySnapshots.keys().next().value);
    }
    return entry;
  }
  function peekSessionSnapshot(id, stamp, appDataDir = getAppDataDir()) {
    if (!stamp || parseSessionData !== defaultParseSessionData) return null;
    const key = JSON.stringify([appDataDir, id]);
    const cached = sessionFileSnapshots.get(key);
    if (cached?.stamp !== stamp) return null;
    cached.lastUsedAt = Date.now();
    sessionFileSnapshots.delete(key);
    sessionFileSnapshots.set(key, cached);
    scheduleSessionSnapshotSweep();
    return cached.resolve;
  }
  async function loadSessionSnapshot(id, stamp, appDataDir = getAppDataDir()) {
    if (parseSessionData !== defaultParseSessionData) {
      return execution => parseSessionData(id, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir, ...(execution === undefined ? {} : { execution }) });
    }
    const key = JSON.stringify([appDataDir, id]);
    const cached = sessionFileSnapshots.get(key);
    if (stamp && cached?.stamp === stamp) {
      cached.lastUsedAt = Date.now();
      sessionFileSnapshots.delete(key);
      sessionFileSnapshots.set(key, cached);
      scheduleSessionSnapshotSweep();
      return cached.resolve;
    }
    const readKey = JSON.stringify([key, stamp]);
    if (sessionReads.has(readKey)) return sessionReads.get(readKey);
    const reading = Promise.resolve().then(() => {
      const resolve = sessionFileSnapshot(id, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir });
      if (!stopped && stamp && conversationStateFilesStamp(id, appDataDir) === stamp) {
        sessionFileSnapshots.delete(key);
        if (sessionFileSnapshots.size >= SESSION_SNAPSHOT_MAX_ENTRIES) sessionFileSnapshots.delete(sessionFileSnapshots.keys().next().value);
        sessionFileSnapshots.set(key, { stamp, resolve, lastUsedAt: Date.now() });
        scheduleSessionSnapshotSweep();
      }
      return resolve;
    }).finally(() => sessionReads.delete(readKey));
    sessionReads.set(readKey, reading);
    return reading;
  }
  const dashboardResponses = new Map();
  let dashboardResponseIdleTimer = null;
  const DASHBOARD_RESPONSE_IDLE_MS = 60_000;
  const scheduleDashboardResponseIdleEvict = () => {
    if (dashboardResponseIdleTimer) clearTimeout(dashboardResponseIdleTimer);
    dashboardResponseIdleTimer = setTimeout(() => {
      dashboardResponseIdleTimer = null;
      dashboardResponses.clear();
    }, DASHBOARD_RESPONSE_IDLE_MS);
    dashboardResponseIdleTimer.unref?.();
  };
  let dashboardDataVersion = 0;
  const usageSync = createUsageSyncCoordinator({
    dataDir,
    appDataDirGetter: () => env.ANTIGRAVITY_APP_DATA_DIR || join(resolvedHome, '.gemini', 'antigravity'),
    settingsGetter: () => settings.get(),
    quotaTracker: quota,
    remoteBridge: remote,
    sshAccountStore: sshAccounts,
    env,
    home: resolvedHome,
    sqliteOnly
  });
  const macInspect = macLauncher?.inspect || inspectMacDirectLauncher;
  const macCreate = macLauncher?.create || createMacDirectLauncher;
  const macRemove = macLauncher?.remove || removeMacDirectLauncher;
  const macReveal = macLauncher?.reveal || revealMacDirectLauncher;
  const winInspect = windowsLauncher?.inspect || inspectWindowsDirectLauncher;
  const winCreate = windowsLauncher?.create || createWindowsDirectLauncher;
  const winRemove = windowsLauncher?.remove || removeWindowsDirectLauncher;
  const winReveal = windowsLauncher?.reveal || revealWindowsDirectLauncher;
  const runDetectLocalProxies = typeof detectProxiesOverride === 'function'
    ? detectProxiesOverride
    : async (...args) => (await import('./proxy-detect.mjs')).detectLocalProxies(...args);
  let wslBridge = null, usingWslBridge = false;
  let openWithCache = null, openWithCachedAt = 0;
  const listOpenWithApps = () => {
    const nowMs = Date.now();
    if (!openWithCache || nowMs - openWithCachedAt > 60000) {
      openWithCache = discoverOpenWithApps().map(({ id, label, kind, icon }) => ({ id, label, kind, icon }));
      openWithCachedAt = nowMs;
    }
    return openWithCache;
  };
  let switchTail = Promise.resolve();
  let switchRequested = false;
  let relaunchPendingUntil = 0;
  const switchBusyError = () => new Error('正在切换账号或重启 Antigravity，请稍候');
  const runSwitchExclusive = (operation, { switchRequest = false, waitForRelaunch = switchRequest } = {}) => {
    if (switchRequest && switchRequested) return Promise.reject(switchBusyError());
    if (switchRequest) switchRequested = true;
    const run = switchTail.then(() => {
      if (waitForRelaunch && Date.now() < relaunchPendingUntil) throw switchBusyError();
      return operation();
    }).finally(() => {
      if (switchRequest) switchRequested = false;
    });
    switchTail = run.catch(() => {});
    return run;
  };
  const runRelaunch = async (opts = {}) => {
    const scheduled = scheduleRelaunch({ dataDir, home: resolvedHome, env, platform, wsl, pluginDir, ...opts });
    const verified = await verifyRelaunch(scheduled, { dataDir });
    if (!verified?.scheduled || verified?.manualRestartRequired) {
      let manualCommand = '';
      try { manualCommand = manualLaunchCommand({ home: resolvedHome, env, platform, wsl }) || (verified?.target ? `"${verified.target}" --remote-debugging-port=0` : ''); } catch {}
      return {
        ...(verified || {}),
        scheduled: false,
        confirmed: false,
        manualRestartRequired: true,
        reason: verified?.reason || 'relaunch-blocked',
        manualCommand
      };
    }
    relaunchPendingUntil = Date.now() + 10000;
    return verified;
  };
  const triggerRelaunch = (opts = {}) => runSwitchExclusive(() => runRelaunch(opts), { switchRequest: true });
  // Account RPCs hold the lock over both preflight and relaunch. The account
  // store calls the unlocked inner launcher rather than acquiring it twice.
  const accounts = accountsStore || createAccountsStore(dataDir, {
    platform, env, home: resolvedHome, wsl, vault: accountsVault, relaunch: runRelaunch
  });
  let webdavInstance = null;
  let webdavPromise = null;
  const getWebdav = async () => {
    if (webdavInstance) return webdavInstance;
    return await (webdavPromise ||= Promise.all([import('./webdav-sync.mjs'), import('./webdav-keyring.mjs')]).then(([{ createWebdavSync }, { createWebdavKeyring }]) => {
      webdavInstance = createWebdavSync({
        dataDir, settings, accounts, keyring: createWebdavKeyring(dataDir, { platform, env, home: resolvedHome })
      });
      return webdavInstance;
    }).catch(err => { webdavPromise = null; throw err; }));
  };
  const throwWebdavError = async code => {
    const { webdavError } = await import('./webdav-client.mjs');
    throw webdavError(code);
  };
  const sshHostAccounts = sshHostAccountsStore || createSshHostAccountsManager(dataDir, {
    remote,
    sshAccountLedger: sshAccounts
  });
  const activePortFile = devToolsPortFile({ portFile, platform, env, home: resolvedHome, wsl });
  const clients = new Map();
  let pasteSaveTail = Promise.resolve();
  const canAutoSwitchSsh = async (host, credentialScopes) => {
    const windows = [...clients.values()].filter(client => client.sshHost || client.sshKind === 'ssh');
    const blocked = await Promise.all(windows.map(async client => {
      try {
        const result = await client.send('Runtime.evaluate', {
          expression: `(()=>{const adapter=globalThis.__agyNativeAdapter;const summaries=adapter?.store?.()?.getState?.()?.trajectorySummaries?.summaries;return adapter?.active&&summaries?adapter.runningConversationIds().length===0:false;})()`,
          returnByValue: true
        });
        if (result.result?.value === true && !result.exceptionDetails) return false;
      } catch { /* A window with unavailable status could still be running a turn. */ }
      if (!client.sshHost || client.sshHost === (host?.host ?? host) || !credentialScopes?.length) return true;
      try {
        const connection = client.sshConnection ?? remote.resolveConnection?.(client.sshHost, { liveWindow: true }) ?? client.sshHost;
        const other = await remote.accountInspect(connection);
        return !other?.credentialScopes?.length || other.credentialScopes.some(scope => credentialScopes.includes(scope));
      } catch {
        return true;
      }
    }));
    return !blocked.some(Boolean);
  };
  const swarmClients = new Map();
  const localStateCache = new Map();
  const subagentStatsCache = new Map();
  const externalWindowContexts = new Map();
  let lastExternalContextSig = '';
  const flushExternalActiveContext = () => {
    if (!settings.get().externalSubagents) return;
    const windows = [];
    const runningSet = new Set();
    const subagentParents = {};
    for (const ctx of externalWindowContexts.values()) {
      windows.push({
        targetId: ctx.targetId,
        conversationId: ctx.conversationId,
        focused: ctx.focused,
        cwd: ctx.cwd,
        updatedAt: ctx.updatedAt
      });
      for (const rid of ctx.runningConversationIds || []) runningSet.add(rid);
      if (ctx.subagentParents && typeof ctx.subagentParents === 'object') {
        for (const [k, v] of Object.entries(ctx.subagentParents)) {
          if (k && v && k !== v) subagentParents[k] = v;
        }
      }
    }
    windows.sort((a, b) => (Number(b.focused) - Number(a.focused)) || (b.updatedAt - a.updatedAt));
    const activeConversationId = windows.find(w => w.focused && w.conversationId)?.conversationId
      || windows.find(w => w.conversationId)?.conversationId
      || '';
    const runningConversationIds = [...runningSet];
    const sig = JSON.stringify({
      activeConversationId,
      runningConversationIds,
      subagentParents,
      windows: windows.map(w => [w.targetId, w.conversationId, w.focused ? 1 : 0, w.cwd])
    });
    if (sig === lastExternalContextSig) return;
    lastExternalContextSig = sig;
    try {
      writeActiveConversationContext(dataDir, {
        activeConversationId,
        runningConversationIds,
        subagentParents,
        windows,
        updatedAt: Date.now()
      });
    } catch { /* Ignore non-fatal context snapshot write failure. */ }
  };
  const observeExternalWindowContext = (targetId, { conversationId = '', focused, runningConversationIds, subagentParents, cwd = '' } = {}) => {
    const prev = externalWindowContexts.get(targetId);
    const nextConvId = normalizeConversationId(conversationId);
    const nextFocused = typeof focused === 'boolean' ? focused : (prev ? prev.focused : true);
    const nextRunning = Array.isArray(runningConversationIds)
      ? [...new Set(runningConversationIds.map(normalizeConversationId).filter(Boolean))]
      : (prev?.runningConversationIds || []);
    if (nextConvId) titleRenamer.notifyActivity?.(nextConvId);
    for (const rid of nextRunning) titleRenamer.notifyActivity?.(rid);
    const nextParents = (subagentParents && typeof subagentParents === 'object' && !Array.isArray(subagentParents))
      ? Object.fromEntries(
          Object.entries(subagentParents)
            .map(([k, v]) => [normalizeConversationId(k), normalizeConversationId(v)])
            .filter(([k, v]) => k && v && k !== v)
        )
      : (prev?.subagentParents || {});
    const nextCwd = typeof cwd === 'string' && cwd.trim()
      ? cwd.trim()
      : (prev && prev.conversationId === nextConvId ? prev.cwd : '');
    externalWindowContexts.set(targetId, {
      targetId,
      conversationId: nextConvId || (prev?.conversationId || ''),
      focused: nextFocused,
      runningConversationIds: nextRunning,
      subagentParents: nextParents,
      cwd: nextCwd,
      updatedAt: Date.now()
    });
    flushExternalActiveContext();
  };
  let stateRevSeq = 0;
  const customI18nPath = join(dataDir, 'custom-i18n.json');
  const isClientRemoteOrUnknown = async (client, target, resolveHostFn, contextId) => {
    if (!client?.probeResolved && typeof client?.probeHostFn === 'function') {
      await client.probeHostFn(contextId).catch(() => undefined);
    }
    let sshHost = '';
    let hostResolveFailed = false;
    if (typeof resolveHostFn === 'function') {
      try { sshHost = await resolveHostFn(); } catch { hostResolveFailed = true; }
    }
    const windowSshTitle = parseSshWindowTitle(target?.title || '');
    const isRemoteSsh = Boolean(
      isRemoteSshEnvironment() ||
      sshHost ||
      client?.sshHost ||
      client?.sshKind === 'ssh' ||
      windowSshTitle
    );
    const remoteUnknown = Boolean(
      hostResolveFailed ||
      !client?.probeResolved ||
      (isNonLocalSshKind(client?.sshKind) && !sshHost)
    );
    return isRemoteSsh || remoteUnknown;
  };
  const resolveClientWorkspaceRoots = async (client, target, resolveHostFn) => {
    if (await isClientRemoteOrUnknown(client, target, resolveHostFn)) return [];
    if (typeof getAllowedWorkspaceRootsOverride === 'function') {
      const custom = await getAllowedWorkspaceRootsOverride({ client, target });
      return Array.isArray(custom) ? custom : [];
    }
    const roots = new Set();
    const addWorkspaceForCid = cid => {
      const cleanCid = normalizeConversationId(cid);
      if (!cleanCid) return;
      const cachedPath = localStateCache.get(cleanCid)?.payload?.workspace?.path;
      if (typeof cachedPath === 'string' && cachedPath.trim()) {
        roots.add(cachedPath.trim());
        return;
      }
      if (typeof parseSessionData === 'function') {
        try {
          const parsed = parseSessionData(cleanCid, { includeSessions: false, strict: true, includeToolDetails: false });
          if (typeof parsed?.workspace?.path === 'string' && parsed.workspace.path.trim()) {
            roots.add(parsed.workspace.path.trim());
          }
        } catch { /* Conversation DB may not exist yet for brand-new chats. */ }
      }
    };
    const extCtx = target?.id ? externalWindowContexts.get(target.id) : null;
    if (typeof extCtx?.cwd === 'string' && extCtx.cwd.trim()) roots.add(extCtx.cwd.trim());
    if (extCtx?.conversationId) addWorkspaceForCid(extCtx.conversationId);
    try {
      const evalRes = await client.send('Runtime.evaluate', {
        expression: `(()=>{try{const ad=globalThis.__agyNativeAdapter;const uris=typeof ad?.workspaceUris==='function'?ad.workspaceUris():[];const single=(!uris?.length&&typeof ad?.workspaceUri==='function')?ad.workspaceUri():'';const m=/^\\/c\\/([^/?#]+)(?:[/?#]|$)/.exec(String(location.pathname||''));let pathCid='';if(m){try{const d=decodeURIComponent(m[1]);if(/^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/.test(d))pathCid=d;}catch{}}const cid=pathCid||String(ad?.overview?.()?.cascadeId||'');return{cid,uris:Array.isArray(uris)&&uris.length?uris:(single?[single]:[])};}catch{return{cid:'',uris:[]};}})()`,
        returnByValue: true
      });
      const val = evalRes?.result?.value;
      if (val && typeof val === 'object') {
        if (typeof val.cid === 'string' && val.cid.trim()) addWorkspaceForCid(val.cid.trim());
        if (Array.isArray(val.uris)) {
          for (const u of val.uris) {
            if (typeof u === 'string' && u.trim().startsWith('file://')) roots.add(u.trim());
          }
        }
      }
    } catch { /* Ignore transient navigation errors. */ }
    return [...roots];
  };
  const disposeOfficeOnAllClients = () => {
    for (const c of clients.values()) {
      void c.send('Runtime.evaluate', { expression: 'globalThis.__agyOfficePreview?.dispose?.()' }).catch(() => {});
    }
  };
  let customI18nStamp = statStamp(customI18nPath);
  let customCssStamp = customCssActive(settings.get()) ? themeCssFileStamp(dataDir, settings.get().customCssTheme) : '';
  let customCssRevision = 0;
  let stopped = false, polling = false, lastStatus = '', lastLoggedCompatKey = '', debugPortReached = false, lastPollError = null, lastPageTargets = [];
  const leakedEnvProxy = detectLeakedEnvProxyConfig(env);
  if (leakedEnvProxy.length > 0) {
    onStatus(`[native-ui] 检测到环境变量 ${leakedEnvProxy.join(', ')}，本机回环 CDP 与组件请求可能受环境代理影响，已启用本机直连回退`);
  }
  const stopController = new AbortController();
  let activePoll = null;
  const pendingProbes = new Set();
  const closeClientSocket = client => { pendingProbes.delete(client); try { client?.socket?.close?.(); } catch {} };
  const stopFetchSignal = timeoutMs => AbortSignal.any([stopController.signal, AbortSignal.timeout(timeoutMs)]);
  const closeWslBridge = async () => {
    const bridge = wslBridge;
    wslBridge = null;
    usingWslBridge = false;
    if (!bridge) return;
    try { await bridge.close?.(); } catch {}
  };
  const status = message => { if (message !== lastStatus) { lastStatus = message; onStatus(`[native-ui] ${message}`); } };
  let lastCodexWorkerFinishedAt = 0;
  let codexWorkerStatusStamp = '';
  function pollCodexWorkerCompletion() {
    if (!codexQuotaEnabled() || isRemoteSshEnvironment({ platform, env, wsl })) {
      codexWorkerStatusStamp = '';
      return;
    }
    const workerDir = join(dataDir, 'external-workers');
    const stamp = `${statStamp(join(workerDir, 'live-status'))}:${statStamp(join(workerDir, 'live-status.json'))}`;
    if (stamp === codexWorkerStatusStamp) return;
    codexWorkerStatusStamp = stamp;
    // Desktop and MCP workers publish terminal records to the same status directory.
    observeCodexWorkerCompletion(externalAgent.getWorkerStatus?.()?.recent);
  }
  function observeCodexWorkerCompletion(recent) {
    if (!codexQuotaEnabled() || !Array.isArray(recent)) return;
    const worker = recent.reduce((latest, item) => item?.backend === 'codex' && Number.isFinite(item.finishedAt) &&
      item.finishedAt > (latest?.finishedAt ?? lastCodexWorkerFinishedAt) ? item : latest, null);
    if (!worker) return;
    lastCodexWorkerFinishedAt = worker.finishedAt;
    if (Date.now() - worker.finishedAt > 60_000) return;
    void readCodexQuota({ finishedAt: worker.finishedAt, ephemeral: worker.ephemeral === true }).then(codexQuota => {
      if (stopped || !codexQuotaEnabled()) return;
      const expression = `globalThis.__agyPowertoolsSetCodexQuota?.(${JSON.stringify(codexQuota)})`;
      for (const client of clients.values()) {
        if (!client.sshHost && client.sshKind !== 'ssh') void client.send('Runtime.evaluate', { expression }).catch(() => {});
      }
    }).catch(() => {});
  }
  const knownAccountCount = () => { try { return accounts.count?.() ?? accounts.list().accounts.length; } catch { return 0; } };
  const updateSwarmNewDocumentScript = async (swarmClient, curSettings, css) => {
    if (!swarmClient || swarmClient.supportsNewDocScript === false) return;
    const prevId = swarmClient.scriptId;
    const source = swarmI18nSource(curSettings, { dataDir, customCss: css, customCssRevision });
    const seq = (swarmClient.newDocScriptSeq || 0) + 1;
    swarmClient.newDocScriptSeq = seq;
    try {
      const installed = await swarmClient.send('Page.addScriptToEvaluateOnNewDocument', { source });
      const nextId = installed?.identifier || '';
      if (swarmClient.newDocScriptSeq !== seq) {
        if (nextId) void swarmClient.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: nextId }).catch(() => {});
        return;
      }
      swarmClient.scriptId = nextId;
      if (prevId && prevId !== nextId) {
        void swarmClient.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: prevId }).catch(() => {});
      }
    } catch { /* Some iframe targets do not support Page.addScriptToEvaluateOnNewDocument. */ }
  };
  const broadcastCustomCss = (css, { settingsObj = settings.get(), revision = customCssRevision, themeId } = {}) => {
    const active = customCssActive(settingsObj);
    const resolvedId = (typeof themeId === 'string' && themeId) ? themeId : resolveCustomCssTheme(dataDir, settingsObj?.customCssTheme).id;
    const expr = customCssExpression(css, active, revision, resolvedId);
    for (const c of clients.values()) {
      void c.send('Runtime.evaluate', { expression: expr }).catch(() => {});
    }
    for (const sc of swarmClients.values()) {
      void sc.send('Runtime.evaluate', { expression: expr }).catch(() => {});
      void updateSwarmNewDocumentScript(sc, settingsObj, css);
    }
  };
  let autoUpdateSettingsRevision = 0;
  const isUpdateAttemptId = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value);
  const syncWindowSettings = (prevSettings, { cssContentChanged = false } = {}) => {
    const cur = settings.get();
    if (!cur.enabled || !cur.localHtmlPreview) localHtmlPreview?.clear();
    if (cur.animationFps !== prevSettings.animationFps) {
      const expression = `globalThis.__agyPowertools?.setAnimationFps?.(${JSON.stringify(cur.animationFps)})`;
      for (const client of clients.values()) {
        void client.send('Runtime.evaluate', { expression }).catch(() => {});
      }
    }
    const prevLang = resolveHostUiLanguage(prevSettings);
    const lang = resolveHostUiLanguage(cur);
    const uiLangSettingsChanged = cur.enabled !== prevSettings?.enabled
      || cur.language !== prevSettings?.language
      || cur.localizeHostUi !== prevSettings?.localizeHostUi;
    const updateSettingsChanged = cur.autoCheckUpdates !== prevSettings?.autoCheckUpdates
      || cur.autoInstallUpdates !== prevSettings?.autoInstallUpdates
      || cur.updateChannel !== prevSettings?.updateChannel;
    if (updateSettingsChanged || cur.enabled !== prevSettings?.enabled) autoUpdateSettingsRevision += 1;
    if (uiLangSettingsChanged || updateSettingsChanged) {
      const patch = {
        enabled: cur.enabled,
        language: cur.language,
        localizeHostUi: cur.localizeHostUi,
        ...(updateSettingsChanged ? { autoCheckUpdates: cur.autoCheckUpdates, autoInstallUpdates: cur.autoInstallUpdates, updateChannel: cur.updateChannel } : {})
      };
      const syncExpr = `globalThis.__agyPowertools?.syncSettings?.(${JSON.stringify(patch)})`;
      for (const client of clients.values()) {
        void client.send('Runtime.evaluate', { expression: syncExpr }).catch(() => {});
      }
    }
    const active = customCssActive(cur);
    const prevTheme = resolveCustomCssTheme(dataDir, prevSettings?.customCssTheme).id;
    const curTheme = resolveCustomCssTheme(dataDir, cur.customCssTheme).id;
    const activeChanged = active !== customCssActive(prevSettings);
    const themeChanged = curTheme !== prevTheme || cur.customCssTheme !== prevSettings?.customCssTheme;
    const cssChanged = activeChanged || themeChanged || (active && cssContentChanged);
    const loaded = active ? loadThemeCss(dataDir, curTheme, { materialize: true }) : null;
    const css = loaded ? loaded.css : '';
    if (cssChanged) {
      customCssRevision += 1;
      customCssStamp = active ? themeCssFileStamp(dataDir, curTheme) : '';
    }
    const cssExpr = customCssExpression(css, active, customCssRevision, curTheme);
    if (cssChanged) {
      for (const client of clients.values()) {
        void client.send('Runtime.evaluate', { expression: cssExpr }).catch(() => {});
      }
    }
    const swarmNewDocChanged = lang !== prevLang || uiLangSettingsChanged || cssChanged;
    for (const swarmClient of swarmClients.values()) {
      void swarmClient.send('Runtime.evaluate', {
        expression: `globalThis.__agyLocalePack=${JSON.stringify(getLocalePack(lang))};globalThis.__agyCustomI18n=${JSON.stringify(loadCustomI18n(dataDir,lang))};globalThis.__agyLocalization?.apply(${JSON.stringify(lang)},false);${cssChanged ? cssExpr : ''}`
      }).catch(() => {});
      if (swarmNewDocChanged) {
        void updateSwarmNewDocumentScript(swarmClient, cur, css);
      }
    }
  };
  let lastFxAttemptAt = 0;
  const FX_RETRY_COOLDOWN_MS = 5 * 60 * 1000;
  const readFxRates = () => (fx.getRates ? fx.getRates() : { ...DEFAULT_FX_RATES, CNY: fx.get().rate });
  const broadcastFxRate = (rate, rates) => {
    const validCny = isValidFxRate(rate, 'CNY');
    const validRates = Boolean(rates && typeof rates === 'object');
    if (!validCny && !validRates) return;
    const cnyVal = validCny ? rate : (validRates && isValidFxRate(rates.CNY, 'CNY') ? rates.CNY : null);
    for (const client of clients.values()) {
      void client.send('Runtime.evaluate', {
        expression: `globalThis.__agyPowertoolsSetFxRate?.(${JSON.stringify(cnyVal)},${JSON.stringify(validRates ? rates : null)})`
      }).catch(() => {});
    }
  };
  const triggerFxRefresh = ({ forceCooldown = false, force = false } = {}) => {
    const currency = settings.get().currency || 'USD';
    if (currency === 'USD') return;
    if (!force && !fx.isStale?.(currency)) return;
    const nowMs = Date.now();
    if (!force && !forceCooldown && lastFxAttemptAt > 0 && nowMs - lastFxAttemptAt < FX_RETRY_COOLDOWN_MS) return;
    lastFxAttemptAt = nowMs;
    const prevRates = readFxRates();
    void fx.refresh({ force, currency }).then(() => {
      if (stopped) return;
      const nextRates = readFxRates();
      const changed = FX_CURRENCIES.some(cur =>
        typeof nextRates[cur] === 'number' && Math.abs(nextRates[cur] - (prevRates[cur] ?? 0)) > 1e-6
      );
      if (changed) {
        broadcastFxRate(nextRates.CNY, nextRates);
      }
    }).catch(() => {});
  };
  triggerFxRefresh();
  const attachSwarm = async target => {
    if (stopped) return;
    const client = await connect(target.webSocketDebuggerUrl);
    if (stopped) { closeClientSocket(client); return; }
    client.endpoint = target.webSocketDebuggerUrl;
    client.url = target.url;
    swarmClients.set(target.id, client);
    client.socket.addEventListener('close', () => { if (swarmClients.get(target.id) === client) swarmClients.delete(target.id); });
    const cur = settings.get();
    const activeSwarmCss = customCssActive(cur) ? loadThemeCss(dataDir, cur.customCssTheme, { materialize: true }).css : '';
    const source = swarmI18nSource(cur, {dataDir, customCss: activeSwarmCss, customCssRevision});
    try {
      await client.send('Page.enable');
      if (stopped) return;
      client.registration = client.send('Page.addScriptToEvaluateOnNewDocument', { source });
      const installed = await client.registration;
      client.scriptId = installed?.identifier || '';
      client.supportsNewDocScript = true;
    } catch {
      if (stopped) return;
      client.supportsNewDocScript = false;
      /* Some iframe targets do not support Page.addScriptToEvaluateOnNewDocument. */
    }
    if (stopped) return;
    client.registration = null;
    client.evaluation = client.send('Runtime.evaluate', { expression: source });
    const result = await client.evaluation;
    if (stopped) return;
    client.evaluation = null;
    if (result?.exceptionDetails) throw new Error(result.exceptionDetails.text);
  };
  const COMPAT_ERROR_MAX_CHARS = 500;
  const COMPAT_CLIENT_VERSION_RE = /^[0-9.]{1,32}$/;
  const sanitizeCompatError = value => (typeof value === 'string' ? value.slice(0, COMPAT_ERROR_MAX_CHARS) : '');
  const sanitizeCompatClientVersion = value => {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    return COMPAT_CLIENT_VERSION_RE.test(trimmed) ? trimmed : '';
  };
  const compatNoticeChannel = curSettings => (curSettings?.updateChannel === 'beta' ? 'beta' : 'stable');
  const buildCompatNoticePayload = (client, curSettings, snapshot, updateStateValue) => {
    const info = client?.compatBlockedInfo || {};
    const error = sanitizeCompatError(typeof info.error === 'string' ? info.error : (typeof client?.compatError === 'string' ? client.compatError : ''));
    const clientVersion = sanitizeCompatClientVersion(info.clientVersion) || sanitizeCompatClientVersion(client?.clientVersion);
    const snap = snapshot && typeof snapshot === 'object' ? snapshot : {};
    const st = updateStateValue && typeof updateStateValue === 'object' ? updateStateValue : null;
    const channel = compatNoticeChannel(curSettings);
    return {
      pluginVersion,
      clientVersion,
      compatibilityError: error,
      language: curSettings?.language || 'zh-CN',
      updateChannel: channel,
      updateCheck: {
        status: snap.status || 'idle',
        version: snap.version || '',
        channel: snap.channel || channel,
        releaseUrl: snap.releaseUrl || '',
        canInstall: snap.canInstall === true,
        dismissedVersion: snap.dismissedVersion || '',
        checkedAtMs: snap.checkedAtMs || 0
      },
      updateState: st ? {
        status: st.status || 'idle',
        version: st.version || '',
        attemptId: st.attemptId || '',
        error: st.error || '',
        at: st.at || 0
      } : null
    };
  };
  const compatNoticeSignature = payload => JSON.stringify(payload);
  const syncCompatNoticeOnClient = async (client, payload) => {
    const opts = client?.origin ? { origin: client.origin } : {};
    if (client?.compatNoticeInstalled) {
      const quick = await client.send('Runtime.evaluate', {
        expression: compatNoticeSyncExpression(payload, opts),
        returnByValue: true
      });
      if (quick?.exceptionDetails) throw new Error(formatCdpException('兼容提示注入失败', quick.exceptionDetails));
      const quickValue = quick?.result?.value;
      if (quickValue !== undefined && quickValue !== false) return quickValue;
      client.compatNoticeInstalled = false;
    }
    const response = await client.send('Runtime.evaluate', {
      expression: compatNoticeExpression(payload, opts),
      returnByValue: true
    });
    if (response?.exceptionDetails) throw new Error(formatCdpException('兼容提示注入失败', response.exceptionDetails));
    const value = response?.result?.value;
    if (value === true) client.compatNoticeInstalled = true;
    return value;
  };
  const attach = async target => {
    if (stopped) return;
    const client = await connect(target.webSocketDebuggerUrl);
    if (stopped) { closeClientSocket(client); return; }
    pendingProbes.add(client);
    client.socket.addEventListener('close', () => pendingProbes.delete(client), { once: true });
    const origin = new URL(target.url).origin;
    const contexts = new Set();
    let mainFrame;
    let contextRevision = 0;
    let dispatchBinding;
    const invalidateProbe = () => {
      contextRevision += 1;
      client.probeResolved = false;
      if (client.sshHost) {
        client.sshKind = 'ssh';
        client.sshHost = '';
        client.sshConnection = null;
      }
      abortClientBetaRequests(client);
    };
    client.translateAborts = new Map();
    client.activityBatchReqIds = new Set();
    client.predictAborts = new Map();
    client.enhanceAborts = new Map();
    client.probeResolved = false;
    // Runtime.enable emits existing contexts before its response. Track them
    // immediately and install the RPC dispatcher only after verifying the hub.
    client.onEvent(event => {
      if (event.method === 'Runtime.executionContextCreated') {
        const context = event.params.context;
        if (context.origin === origin && context.auxData?.isDefault && context.auxData.frameId === mainFrame) {
          if (contexts.size && !contexts.has(context.id)) {
            contexts.clear();
            invalidateProbe();
          }
          contexts.add(context.id);
        }
        return;
      }
      if (event.method === 'Runtime.executionContextDestroyed') {
        if (contexts.delete(event.params.executionContextId)) invalidateProbe();
        return;
      }
      if (event.method === 'Runtime.executionContextsCleared') {
        contexts.clear();
        invalidateProbe();
        return;
      }
      return dispatchBinding?.(event);
    });
    const probeHost = async (contextId = contexts.values().next().value) => {
      const revision = contextRevision;
      const agent = await client.send('Runtime.evaluate', {
        expression: `(async()=>{const ua=navigator.userAgent||'';const ssh=globalThis.sshRemote;let sshHost='';if(ssh?.kind==='ssh'&&typeof ssh.getState==='function'){try{const st=await ssh.getState();if(typeof st?.currentHost==='string')sshHost=st.currentHost.trim();}catch{}}const isHub=location.origin===${JSON.stringify(origin)}&&Boolean(/Antigravity\\//.test(ua)||globalThis.electronNative||globalThis.sshRemote||globalThis.createFileRoute);return{ua,isHub,sshKind:ssh?.kind||'',sshHost,title:typeof document!=='undefined'?document.title||'':''};})()`,
        awaitPromise: true,
        returnByValue: true,
        ...(contextId === undefined ? {} : { contextId })
      });
      const probe = agent?.result?.value;
      if (agent?.exceptionDetails || probe?.isHub !== true || contextRevision !== revision) return;
      client.sshKind = String(probe.sshKind || '');
      client.sshHost = String(probe.sshHost || '').trim()
        || parseSshWindowTitle(probe.title)
        || parseSshWindowTitle(target.title);
      client.sshConnection = null;
      client.probeResolved = true;
      return probe;
    };
    client.probeHostFn = probeHost;
    let probe;
    try {
      mainFrame = (await client.send('Page.getFrameTree')).frameTree.frame.id;
      if (stopped) return;
      await client.send('Runtime.enable');
      for (let attempt = 0; attempt < 3 && !stopped; attempt += 1) {
        if (attempt) await delay(150);
        if (stopped) return;
        probe = await probeHost().catch(() => undefined);
        if (probe) break;
      }
    } catch (error) {
      closeClientSocket(client);
      throw error;
    }
    if (!probe || !client.probeResolved || stopped) {
      closeClientSocket(client);
      return;
    }
    const isSshWindow = () => Boolean(client.sshHost || client.sshKind === 'ssh');
    const windowConnection = () => {
      if (!client.sshHost) return '';
      if (!client.sshConnection) client.sshConnection = remote.resolveConnection?.(client.sshHost, { liveWindow: true }) ?? client.sshHost;
      return client.sshConnection;
    };
    const resolveHost = async () => {
      if (client.sshHost) return windowConnection();
      if (client.sshKind !== 'ssh') return '';
      try {
        const res = await client.send('Runtime.evaluate', {
          expression: `(async()=>{let sshHost='';const ssh=globalThis.sshRemote;if(ssh?.kind==='ssh'&&typeof ssh.getState==='function'){try{const st=await ssh.getState();if(typeof st?.currentHost==='string')sshHost=st.currentHost.trim();}catch{}}return{sshHost,title:typeof document!=='undefined'?document.title||'':''};})()`,
          awaitPromise: true,
          returnByValue: true
        });
        const v = res.result?.value;
        const found = (v && typeof v === 'object' && v.sshHost ? String(v.sshHost).trim() : '')
          || (v && typeof v === 'object' ? parseSshWindowTitle(v.title) : '');
        if (found) client.sshHost = found;
      } catch { /* Keep unresolved if renderer is navigating. */ }
      return windowConnection();
    };
    const sshStateCache = new Map();
    client.targetInfo = target;
    client.resolveHostFn = resolveHost;
    let officePreviewHandlerPromise = null;
    const handleOfficePreviewRpc = async req => {
      const handler = await (officePreviewHandlerPromise ||= import('./office-preview.mjs').then(m => m.createOfficePreviewRpcHandler({
        getAllowedWorkspaceRoots: () => resolveClientWorkspaceRoots(client, client.targetInfo || target, resolveHost),
        isOfficePreviewEnabled: () => Boolean(settings.get().enabled && settings.get().officePreview)
      })).catch(err => { officePreviewHandlerPromise = null; throw err; }));
      return handler(req);
    };
    pendingProbes.delete(client);
    clients.set(target.id, client);
    client.socket.addEventListener('close', () => {
      abortClientBetaRequests(client);
      if (externalWindowContexts.delete(target.id)) flushExternalActiveContext();
      if(clients.get(target.id)===client) {
        clients.delete(target.id);
        wakePollSoon(500);
      }
    });
    dispatchBinding = async event => {
      if (event.method !== 'Runtime.bindingCalled') return;
      const pasteBinding = event.params.name === PASTE_HOST_BINDING;
      if (!pasteBinding && event.params.name !== '__agyPowertoolsHost') return;
      const contextId = event.params.executionContextId;
      if (!contexts.has(contextId)) return;
      // The larger payload allowance belongs only to the pasted-text save operation.
      const payloadLimit = pasteBinding ? PASTE_BASE64_MAX_LENGTH + 512 : 524288;
      let request;
      try { if (event.params.payload.length > payloadLimit) return; request = JSON.parse(event.params.payload); } catch { return; }
      if (!Number.isInteger(request?.id) || pasteBinding !== (request.method === 'file.savePastedText')) return;
      let reply;
      let afterReply = null;
      try {
        const webdavRequest = typeof request.method === 'string' && request.method.startsWith('webdav.');
        const currentSettings = webdavRequest ? settings.peek?.() : settings.get();
        const updateChannel = currentSettings?.updateChannel === 'beta' ? 'beta' : 'stable';
        if (webdavRequest) {
          const action = request.method.slice('webdav.'.length);
          if (!client.probeResolved || isSshWindow() || isNonLocalSshKind(client.sshKind) ||
              parseSshWindowTitle((client.targetInfo || target).title || '') || isRemoteSshEnvironment({ platform, env, wsl })) await throwWebdavError('webdavSsh');
          const webdav = await getWebdav();
          if (action === 'configure') {
            reply = { settings: await webdav.configure(request.settings) };
          } else {
            reply = await webdav.dispatch(action, request, `${target.id}:${contextId}`);
            if (reply.restored && currentSettings) {
              const css = reply.diff.css;
              syncWindowSettings(currentSettings, { cssContentChanged: Boolean(css?.custom || css?.themes.length) });
              triggerFxRefresh();
            }
          }
        }
        else if(!currentSettings.enabled&&!['native.bridgeScope','native.installScopeHooks','native.compatBlocked','i18n.pack','customCss.get','customCss.set','customCss.resetTheme','customCss.deleteTheme','settings.get','settings.set','settings.reset','settings.export','settings.import','update.check','update.autoCheck','update.dismiss','update.install','update.status','update.localizeNotes','office.ensureLoaded','panels.ensureLoaded'].includes(request.method))throw new Error('Powertools 已关闭');
        else if (request.method === 'native.bridgeScope') {
          const prev = client.scopeBridgeLock || Promise.resolve();
          const job = prev.catch(() => {}).then(() => exportClosedBundleScope(client, { contextId, declaredNames: client.declaredNames }));
          client.scopeBridgeLock = job;
          reply = await job;
        }
        else if (request.method === 'native.installScopeHooks') {
          const prev = client.scopeBridgeLock || Promise.resolve();
          const job = prev.catch(() => {}).then(() => installClosedBundleHooks(client, request.names, { contextId }));
          client.scopeBridgeLock = job;
          reply = await job;
        }
        else if (request.method === 'native.compatBlocked') {
          const error = sanitizeCompatError(request.error);
          const clientVersion = sanitizeCompatClientVersion(request.clientVersion);
          client.compatBlockedInfo = { error, clientVersion };
          reply = { ok: true };
          afterReply = () => {
            void (async () => {
              if (stopped || clients.get(target.id) !== client) return;
              const noticeSettings = settings.get();
              if (noticeSettings.enabled === false) return;
              const compatKey = `${clientVersion}|${error}`;
              if (compatKey !== lastLoggedCompatKey) {
                lastLoggedCompatKey = compatKey;
                const clientLabel = clientVersion ? ` (Antigravity ${clientVersion})` : '';
                status(`界面兼容失败${clientLabel}: ${error}`);
              }
              try { onCompatibilityError?.({ error, clientVersion, targetId: target.id }); } catch {}
              let noticeUpdateState = null;
              try { noticeUpdateState = await getUpdateStatus(resolvedHome, pluginVersion); } catch {}
              if (stopped || clients.get(target.id) !== client) return;
              const latestSettings = settings.get();
              if (latestSettings.enabled === false) return;
              const channel = compatNoticeChannel(latestSettings);
              const payload = buildCompatNoticePayload(client, latestSettings, updateChecks.snapshot(pluginVersion, channel), noticeUpdateState);
              const signature = compatNoticeSignature(payload);
              if (client.compatNoticeInstalled && client.lastCompatNoticeSignature === signature) return;
              try {
                await syncCompatNoticeOnClient(client, payload);
                client.lastCompatNoticeSignature = signature;
              } catch {}
            })().catch(() => {});
          };
        }
        else if (request.method === 'state') {
          if (typeof request.conversationId === 'string' && request.conversationId) {
            titleRenamer.notifyActivity?.(request.conversationId);
          }
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') throw new Error('正在识别 SSH 远端主机，请稍候重试');
          const pricingMode = currentSettings.pricingMode || 'standard';
          triggerFxRefresh();
          const fxRates = readFxRates();
          const fxRate = fxRates.CNY;
          if (sshHost) {
            const cid = request.conversationId;
            const key = JSON.stringify([sshHost, cid]);
            const previous = sshStateCache.get(key);
            const remoteReply = await remote.state(sshHost, {
              conversationId: cid,
              execution: request.execution,
              includeToolDetails: false,
              ...(previous ? { knownRev: previous.parsed.rev } : {})
            });
            if (remoteReply?.unchanged && (!previous || remoteReply.rev !== previous.parsed.rev)) {
              throw new Error('SSH 远端响应版本无效');
            }
            const parsed = remoteReply?.unchanged ? previous.parsed : remoteReply;
            const windowEmail = typeof request.accountKey === 'string' ? request.accountKey.trim().toLowerCase() : '';
            const now = Date.now();
            const observed = sshAccounts.observe(sshHost, {
              remoteAccount: parsed?.remoteAccount || null,
              remoteAccountTimeline: parsed?.remoteAccountTimeline || null,
              windowEmail,
              windowStartedAtMs: request.windowStartedAtMs,
              requests: parsed?.requests || null,
              now
            });
            const rates = pricing.get().rates;
            const date = new Date(now).toISOString().slice(0, 10);
            const fingerprint = JSON.stringify([parsed?.rev, currentSettings, rates, date, fxRates, observed.email]);
            let snapshot = previous;
            if (!previous || !parsed?.rev || previous.fingerprint !== fingerprint) {
              const { remoteAccountTimeline: _omitTimeline, rev: _omitRev, ...cleanParsed } = parsed || {};
              const payload = compactStateForRenderer({
                ...pricedSession(cleanParsed, rates, currentSettings, date),
                fxRate,
                fxRates,
                ...(observed.email ? { remoteAccountEmail: observed.email } : {})
              });
              if (['running', 'canceling'].includes(payload.progress?.status)) {
                let progress = { ...payload.progress };
                const prevProg = remoteReply?.unchanged ? previous?.payload?.progress : null;
                if (prevProg && ['running', 'canceling'].includes(prevProg.status) && Number.isFinite(prevProg.startedAtMs)) {
                  progress.startedAtMs = prevProg.startedAtMs;
                  if (Number.isFinite(prevProg.phaseStartedAtMs)) progress.phaseStartedAtMs = prevProg.phaseStartedAtMs;
                } else {
                  if (Number.isFinite(progress.elapsedMs)) progress.startedAtMs = now - progress.elapsedMs;
                  if (Number.isFinite(progress.phaseElapsedMs)) progress.phaseStartedAtMs = now - progress.phaseElapsedMs;
                }
                const localSynced = applyLocalSilentActivity(progress, request.execution, now);
                if (localSynced !== progress) {
                  progress = localSynced;
                } else if (Number.isFinite(progress.silentMs)) {
                  progress.silentSinceMs = now - progress.silentMs;
                }
                payload.progress = progress;
              }
              snapshot = { parsed, fingerprint, payload, rev: ++stateRevSeq };
            } else if (snapshot?.payload?.progress) {
              const syncedProg = applyLocalSilentActivity(snapshot.payload.progress, request.execution, now);
              if (syncedProg !== snapshot.payload.progress) {
                snapshot = { ...snapshot, payload: { ...snapshot.payload, progress: syncedProg } };
              }
            }
            if (parsed?.rev) {
              sshStateCache.delete(key);
              sshStateCache.set(key, snapshot);
              if (sshStateCache.size > 16) sshStateCache.delete(sshStateCache.keys().next().value);
            }
            reply = request.knownRev === snapshot.rev
              ? { unchanged: true, conversationId: cid, stateRev: snapshot.rev }
              : { ...snapshot.payload, stateRev: snapshot.rev };
          } else {
            const cid = typeof request.conversationId === 'string' ? request.conversationId : '';
            const filesStamp = conversationStateFilesStamp(cid);
            const hasRealFiles = Boolean(filesStamp && filesStamp !== '0:0|0:0|0:0|0:0|0:0|0:0');
            if (!hasRealFiles && cid && request.remoteTrajectory && typeof request.remoteTrajectory === 'object') {
              rememberRemoteTrajectory(cid, request.remoteTrajectory);
            }
            const rcSnap = !hasRealFiles && cid ? remoteTrajectorySnapshots.get(cid) || null : null;
            if (rcSnap) {
              remoteTrajectorySnapshots.delete(cid);
              remoteTrajectorySnapshots.set(cid, rcSnap);
            }
            const hasTelemetrySource = hasRealFiles || Boolean(rcSnap);
            const ex = request.execution && typeof request.execution === 'object' ? request.execution : null;
            const execStamp = ex ? JSON.stringify(stableExecutionForCache(ex)) : '';
            const rates = pricing.get().rates;
            const date = new Date().toISOString().slice(0, 10);
            const sourceStamp = hasRealFiles ? filesStamp : (rcSnap ? `rc:${rcSnap.rev}` : '');
            const fingerprint = hasTelemetrySource
              ? JSON.stringify([sourceStamp, execStamp, pricingMode, date, fxRates])
              : '';
            const cached = hasTelemetrySource ? localStateCache.get(cid) : null;
            if (cid) {
              observeExternalWindowContext(target.id, {
                conversationId: cid,
                focused: typeof request.windowFocused === 'boolean' ? request.windowFocused : undefined,
                runningConversationIds: Array.isArray(request.runningConversationIds) ? request.runningConversationIds : undefined,
                subagentParents: (request.subagentParents && typeof request.subagentParents === 'object') ? request.subagentParents : undefined,
                cwd: (typeof request.cwd === 'string' && request.cwd.trim())
                  ? request.cwd.trim()
                  : (cached?.payload?.workspace?.path || '')
              });
            }
            if (cached && cached.fingerprint === fingerprint && cached.rates === rates) {
              localStateCache.delete(cid);
              localStateCache.set(cid, cached);
              const previousSettings = cached.payload.settings;
              const sameSettingValue = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
              // Settings are normalized scalar or flat-array values. A change needs a new reply revision,
              // even when the priced session itself can be reused.
              const settingsChanged = Object.keys(previousSettings).length !== Object.keys(currentSettings).length ||
                Object.keys(currentSettings).some(key => !sameSettingValue(currentSettings[key], previousSettings[key]));
              if (settingsChanged) {
                cached.rev = ++stateRevSeq;
                cached.payload = { ...cached.payload, settings: currentSettings };
              }
              const syncedProg = applyLocalSilentActivity(cached.payload.progress, ex, Date.now());
              if (syncedProg !== cached.payload.progress) {
                cached.payload = { ...cached.payload, progress: syncedProg };
              }
              if (request.knownRev === cached.rev) {
                reply = { unchanged: true, conversationId: cid, stateRev: cached.rev };
              } else {
                reply = { ...cached.payload, settings: currentSettings, stateRev: cached.rev, fxRate, fxRates };
              }
            } else {
              let parsed;
              if (rcSnap && !hasRealFiles) {
                parsed = parseRemoteTrajectorySession(cid, rcSnap.data, { includeToolDetails: false, execution: request.execution });
              } else {
                const resolve = await loadSessionSnapshot(cid, hasRealFiles ? filesStamp : null);
                parsed = resolve(request.execution);
              }
              if (cid && parsed?.workspace?.path) {
                observeExternalWindowContext(target.id, { conversationId: cid, cwd: parsed.workspace.path });
              }
              const payload = compactStateForRenderer({ ...pricedSession(parsed, rates, currentSettings, date), fxRate, fxRates });
              // Local host and renderer share the same wall clock. Anchor the phase once per snapshot.
              if (payload.progress?.status === 'running' && Number.isFinite(payload.progress.phaseElapsedMs)) {
                payload.progress = { ...payload.progress, phaseStartedAtMs: Date.now() - payload.progress.phaseElapsedMs };
              }
              const rev = ++stateRevSeq;
              if (!stopped && hasTelemetrySource) {
                localStateCache.delete(cid);
                localStateCache.set(cid, { fingerprint, rates, rev, payload });
                if (localStateCache.size > LOCAL_STATE_CACHE_MAX_ENTRIES) localStateCache.delete(localStateCache.keys().next().value);
              }
              reply = { ...payload, stateRev: rev };
            }
          }
          if (reply && typeof reply === 'object' && readCachedLocalExternalRuntimeBusy()) {
            reply = { ...reply, externalRuntimeBusy: true };
          }
        }
        else if (request.method === 'turn.toolDetails') {
          const cid = request.conversationId;
          const stepIndexStart = request.stepIndexStart;
          if (!isValidConversationId(cid)) {
            throw Object.assign(new Error('无效的会话 ID'), { code: 'INVALID_CONVERSATION_ID' });
          }
          if (typeof stepIndexStart !== 'number' || !Number.isInteger(stepIndexStart) || stepIndexStart < 0) {
            throw Object.assign(new Error('无效的轮次起始索引'), { code: 'INVALID_STEP_INDEX' });
          }
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') {
            throw Object.assign(new Error('正在识别 SSH 远端主机，请稍候重试'), { code: 'SSH_HOST_PENDING' });
          }
          if (sshHost) {
            reply = await remote.turnToolDetails(sshHost, { conversationId: cid, stepIndexStart });
          } else {
            const localDetails = parseTurnToolDetails(cid, stepIndexStart);
            if ((localDetails?.toolCount || 0) === 0 && remoteTrajectorySnapshots.has(cid)) {
              reply = parseRemoteTurnToolDetails(cid, stepIndexStart, remoteTrajectorySnapshots.get(cid).data);
            } else {
              reply = localDetails;
            }
          }
        }
        else if (request.method === 'git.context' || request.method === 'git.branches' || request.method === 'git.switch' || request.method === 'git.openFolder') {
          if (currentSettings.composerGitBar !== true) {
            reply = { enabled: false, ok: false, code: 'DISABLED', git: null };
          } else {
            const sshHost = await resolveHost();
            if (sshHost || client.sshKind === 'ssh') {
              reply = { enabled: true, ok: false, sshSkipped: true, code: 'SSH_UNSUPPORTED', git: null };
            } else {
              const cid = typeof request.conversationId === 'string' ? request.conversationId.trim() : '';
              const force = request.force === true || request.method !== 'git.context';
              const cachedPayload = cid ? localStateCache.get(cid)?.payload : null;
              let wsSource = cachedPayload?.workspaceDetails || cachedPayload?.workspace || null;
              if (!wsSource && cid && isValidConversationId(cid)) {
                try {
                  const filesStamp = conversationStateFilesStamp(cid);
                  const hasRealFiles = Boolean(filesStamp && filesStamp !== '0:0|0:0|0:0|0:0|0:0|0:0');
                  if (hasRealFiles) {
                    const resolveSnap = await loadSessionSnapshot(cid, filesStamp);
                    const parsed = resolveSnap(null);
                    wsSource = parsed?.workspaceDetails || parsed?.workspace || null;
                  }
                } catch { /* Missing or unreadable session metadata falls back cleanly. */ }
              }
              if (!wsSource && typeof request.workspacePath === 'string' && request.workspacePath.trim()) {
                wsSource = { path: request.workspacePath.trim() };
              }
              const enriched = wsSource ? await enrichWorkspaceGit(wsSource, { enabled: true, force }) : null;
              if (request.method === 'git.context') {
                reply = {
                  enabled: true,
                  conversationId: cid,
                  workspace: enriched || null,
                  git: enriched?.git || null,
                  gitSig: enriched?.gitSig || ''
                };
              } else if (request.method === 'git.branches') {
                const targetPath = enriched?.git?.path || enriched?.path || '';
                const gitRootPath = enriched?.git?.gitRootPath || '';
                const res = targetPath
                  ? await listWorkspaceBranches(targetPath, { enabled: true, gitRootPath })
                  : { ok: false, code: 'NOT_A_GIT_REPO', branches: [] };
                reply = {
                  enabled: true,
                  conversationId: cid,
                  workspace: enriched || null,
                  ...res
                };
              } else if (request.method === 'git.switch') {
                const targetPath = enriched?.git?.path || enriched?.path || '';
                const gitRootPath = enriched?.git?.gitRootPath || '';
                const branch = typeof request.branch === 'string' ? request.branch.trim() : '';
                const res = targetPath
                  ? await switchWorkspaceBranch(targetPath, branch, { enabled: true, gitRootPath })
                  : { ok: false, code: 'NOT_A_GIT_REPO', error: 'Repository unavailable' };
                const refreshed = res.ok && wsSource
                  ? await enrichWorkspaceGit(wsSource, { enabled: true, force: true })
                  : enriched;
                reply = {
                  enabled: true,
                  conversationId: cid,
                  workspace: refreshed || null,
                  ...res,
                  git: refreshed?.git || res.git || null,
                  gitSig: refreshed?.gitSig || res.gitSig || ''
                };
              } else {
                const allowedPaths = [];
                const addCandidate = p => {
                  const clean = typeof p === 'string' ? p.trim() : '';
                  if (clean) allowedPaths.push(clean);
                };
                addCandidate(enriched?.git?.path);
                addCandidate(enriched?.git?.gitRootPath);
                addCandidate(enriched?.path);
                for (const folder of (Array.isArray(enriched?.folders) ? enriched.folders : [])) {
                  addCandidate(folder?.path);
                  addCandidate(folder?.git?.path);
                }
                const normKey = p => resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
                const requested = typeof request.path === 'string' ? request.path.trim() : '';
                const matched = requested
                  ? allowedPaths.find(candidate => normKey(candidate) === normKey(requested))
                  : allowedPaths[0];
                if (!matched) {
                  reply = { enabled: true, ok: false, code: 'WORKSPACE_NOT_FOUND', error: 'Workspace folder not found' };
                } else {
                  const openRes = await openLocalFile(pathToFileURL(resolve(matched)).href, { action: 'open' });
                  reply = { enabled: true, ok: Boolean(openRes?.ok), path: openRes?.path || matched };
                }
              }
            }
          }
        }
        else if (request.method === 'session.conversationPath' || request.method === 'session.exportMarkdown') {
          const cid = request.conversationId;
          if (!isValidConversationId(cid)) {
            throw Object.assign(new Error('无效的会话 ID'), { code: 'INVALID_CONVERSATION_ID' });
          }
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') {
            throw Object.assign(new Error('正在识别 SSH 远端主机，请稍候重试'), { code: 'SSH_HOST_PENDING' });
          }
          if (request.method === 'session.conversationPath') {
            reply = sshHost
              ? await remote.conversationPath(sshHost, { conversationId: cid })
              : { ok: true, path: resolveConversationTranscriptPath(cid) };
          } else {
            const params = {
              includeTools: request.includeTools === true,
              includeThinking: request.includeThinking === true,
              title: typeof request.title === 'string' ? request.title.trim().slice(0, 200) : ''
            };
            reply = sshHost
              ? await remote.exportMarkdown(sshHost, { conversationId: cid, ...params })
              : exportConversationMarkdown(cid, params);
          }
        }
        else if (request.method === 'subagents.stats') {
          const ids = Array.isArray(request.conversationIds)
            ? [...new Set(request.conversationIds.filter(isValidConversationId))].slice(0, 64)
            : [];
          const rates = pricing.get().rates;
          const pricingMode = settings.get().pricingMode || 'standard';
          const items = {};
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') {
            reply = { items };
          } else {
            const remoteSessions = sshHost && ids.length ? (await remote.subagents(sshHost, { conversationIds: ids }))?.sessions || {} : null;
            const appDataDir = getAppDataDir();
            const pricingStamp = remoteSessions ? '' : JSON.stringify([rates, pricingMode, new Date().toISOString().slice(0, 10)]);
            for (const id of ids) {
              try {
                let summary;
                if (remoteSessions) {
                  summary = summarizeSubagentSession(remoteSessions[id], rates, { pricingMode });
                } else {
                  const stamp = conversationStateFilesStamp(id, appDataDir);
                  const hasRealFiles = Boolean(stamp && stamp !== '0:0|0:0|0:0|0:0|0:0|0:0');
                  const cacheKey = appDataDir + '\0' + id;
                  const cached = subagentStatsCache.get(cacheKey);
                  subagentStatsCache.delete(cacheKey);
                  if (hasRealFiles && cached?.stamp === stamp && cached.pricingStamp === pricingStamp) {
                    summary = cached.summary;
                    subagentStatsCache.set(cacheKey, cached);
                  } else {
                    const warmResolve = hasRealFiles ? peekSessionSnapshot(id, stamp, appDataDir) : null;
                    const reqRc = request.remoteTrajectories && typeof request.remoteTrajectories === 'object'
                      ? request.remoteTrajectories[id]
                      : null;
                    if (!hasRealFiles && reqRc && typeof reqRc === 'object') {
                      rememberRemoteTrajectory(id, reqRc);
                    }
                    const rcSub = !hasRealFiles ? remoteTrajectorySnapshots.get(id) : null;
                    const parsed = rcSub
                      ? parseRemoteTrajectorySession(id, rcSub.data, { includeToolDetails: false })
                      : (warmResolve
                          ? warmResolve()
                          : parseSessionData(id, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir }));
                    summary = summarizeSubagentSession(parsed, rates, { pricingMode });
                    if (summary && hasRealFiles) {
                      if (subagentStatsCache.size >= 1024) subagentStatsCache.delete(subagentStatsCache.keys().next().value);
                      subagentStatsCache.set(cacheKey, { stamp, pricingStamp, summary });
                    }
                  }
                }
                if (summary && (summary.telemetry?.stepCount > 0 || summary.telemetry?.requestCount > 0 || summary.contextWindow?.usedTokens > 0)) {
                  items[id] = summary;
                }
              } catch { /* Skip unreadable or uninitialized subagent. */ }
            }
            reply = { items };
          }
        }
        else if (request.method === 'i18n.pack') reply = {pack:getLocalePack(request.language),custom:loadCustomI18n(dataDir,request.language),webdav:getWebdavMessages(request.language)};
        else if (request.method === 'customCss.get') {
          const cur = settings.get();
          const activeResolved = resolveCustomCssTheme(dataDir, cur.customCssTheme);
          const targetId = typeof request.themeId === 'string' && request.themeId ? request.themeId : activeResolved.id;
          const loaded = loadThemeCss(dataDir, targetId, { materialize: true });
          const isActiveTheme = loaded.themeId === activeResolved.id;
          if (customCssActive(cur) && isActiveTheme) {
            customCssStamp = themeCssFileStamp(dataDir, loaded.themeId);
          }
          reply = {
            ...loaded,
            activeTheme: activeResolved.id,
            isActiveTheme,
            enabled: cur.customCssEnabled === true,
            active: customCssActive(cur),
            revision: customCssRevision
          };
        }
        else if (request.method === 'customCss.set') {
          if (typeof request.css !== 'string') throw new Error('Custom CSS must be a string');
          const cur = settings.get();
          const activeResolved = resolveCustomCssTheme(dataDir, cur.customCssTheme);
          const targetId = typeof request.themeId === 'string' && request.themeId ? request.themeId : activeResolved.id;
          const saved = saveThemeCss(dataDir, targetId, request.css);
          const isActiveTheme = saved.themeId === activeResolved.id;
          if (isActiveTheme) {
            customCssStamp = customCssActive(cur) ? themeCssFileStamp(dataDir, saved.themeId) : '';
            customCssRevision += 1;
            broadcastCustomCss(saved.css, { settingsObj: cur, revision: customCssRevision, themeId: saved.themeId });
          }
          reply = {
            ...saved,
            activeTheme: activeResolved.id,
            isActiveTheme,
            enabled: cur.customCssEnabled === true,
            active: customCssActive(cur),
            revision: customCssRevision
          };
        }
        else if (request.method === 'customCss.createTheme') {
          const created = createCustomCssTheme(dataDir, {
            name: request.name,
            ...(typeof request.css === 'string' ? { css: request.css } : {})
          });
          const cur = settings.set({ customCssTheme: created.themeId });
          const active = customCssActive(cur);
          customCssStamp = active ? themeCssFileStamp(dataDir, created.themeId) : '';
          customCssRevision += 1;
          broadcastCustomCss(created.css, { settingsObj: cur, revision: customCssRevision, themeId: created.themeId });
          reply = {
            ...created,
            activeTheme: created.themeId,
            isActiveTheme: true,
            settings: cur,
            enabled: cur.customCssEnabled === true,
            active,
            revision: customCssRevision
          };
        }
        else if (request.method === 'customCss.deleteTheme') {
          const targetId = typeof request.themeId === 'string' ? request.themeId : '';
          const deleted = deleteCustomCssTheme(dataDir, targetId);
          let cur = settings.get();
          const wasActive = cur.customCssTheme === targetId;
          if (wasActive) {
            cur = settings.set({ customCssTheme: DEFAULT_CSS_THEME_ID });
          }
          const activeResolved = resolveCustomCssTheme(dataDir, cur.customCssTheme);
          const active = customCssActive(cur);
          const loaded = loadThemeCss(dataDir, activeResolved.id, { materialize: active });
          if (wasActive) {
            customCssStamp = active ? themeCssFileStamp(dataDir, activeResolved.id) : '';
            customCssRevision += 1;
            broadcastCustomCss(loaded.css, { settingsObj: cur, revision: customCssRevision, themeId: activeResolved.id });
          }
          reply = {
            ...loaded,
            deletedId: deleted.deletedId,
            switchedToDefault: wasActive,
            activeTheme: activeResolved.id,
            isActiveTheme: true,
            settings: cur,
            enabled: cur.customCssEnabled === true,
            active,
            revision: customCssRevision
          };
        }
        else if (request.method === 'customCss.resetTheme') {
          const cur = settings.get();
          const activeResolved = resolveCustomCssTheme(dataDir, cur.customCssTheme);
          const targetId = typeof request.themeId === 'string' && request.themeId ? request.themeId : activeResolved.id;
          const reset = resetBuiltinThemeCss(dataDir, targetId);
          const isActiveTheme = reset.themeId === activeResolved.id;
          if (isActiveTheme) {
            customCssStamp = customCssActive(cur) ? themeCssFileStamp(dataDir, reset.themeId) : '';
            customCssRevision += 1;
            broadcastCustomCss(reset.css, { settingsObj: cur, revision: customCssRevision, themeId: reset.themeId });
          }
          reply = {
            ...reset,
            activeTheme: activeResolved.id,
            isActiveTheme,
            enabled: cur.customCssEnabled === true,
            active: customCssActive(cur),
            revision: customCssRevision
          };
        }
        else if (request.method === 'settings.get') reply = settings.get();
        else if (request.method === 'settings.set') {
          const prevSettings = settings.get();
          const nextPatch = request.settings && typeof request.settings === 'object' ? { ...request.settings } : request.settings;
          if (nextPatch && Object.keys(WEBDAV_DEFAULTS).some(key => Object.hasOwn(nextPatch, key))) await throwWebdavError('webdavEndpoint');
          if (
            hasTitleSinceSetting &&
            nextPatch &&
            nextPatch.betaSidebarTitleTranslate === true &&
            !prevSettings.betaSidebarTitleTranslate &&
            !(Number(nextPatch.betaSidebarTitleTranslateSince) > 0)
          ) {
            nextPatch.betaSidebarTitleTranslateSince = Date.now();
          }
          reply = await updateComponentSettings(() => settings.set(nextPatch));
          if (prevSettings.enabled !== reply.enabled || prevSettings.updateChannel !== reply.updateChannel) webdavInstance?.invalidate();
          if (customCssActive(reply) && !customCssActive(prevSettings)) wakePollSoon(4000);
          updateChecks.setChannel(reply.updateChannel);
          if (reply.externalSubagents && !prevSettings.externalSubagents) {
            flushExternalActiveContext();
          }
          if (proxySettingsChanged(prevSettings, reply)) {
            resetProxyAutoRelaunchCircuit(dataDir);
          }
          const thinkingTurnedOff = !reply.betaThinkingTranslate && (prevSettings.betaThinkingTranslate || request.settings?.betaThinkingTranslate === false);
          const activityTurnedOff = !reply.betaActivityTranslate && (prevSettings.betaActivityTranslate || request.settings?.betaActivityTranslate === false);
          if (thinkingTurnedOff) {
            abortAllThinkingTranslates();
          }
          if (activityTurnedOff) {
            abortAllActivityBatches();
          }
          if ((thinkingTurnedOff || activityTurnedOff) && !hasAnyTranslateConsumer(reply)) {
            try { thinkingTranslator.purgeCache(); } catch {}
          }
          if (resolveTranslateTargetLang(prevSettings) !== resolveTranslateTargetLang(reply)) {
            if (reply.betaThinkingTranslate) abortAllThinkingTranslates();
            if (reply.betaActivityTranslate) abortAllActivityBatches();
          }
          if (!reply.betaComposerPredict && (prevSettings.betaComposerPredict || request.settings?.betaComposerPredict === false)) {
            abortAllBetaMap('predictAborts');
            try { intentPredictor.clear?.(); } catch {}
          }
          if (
            (!reply.betaPromptEnhance && (prevSettings.betaPromptEnhance || request.settings?.betaPromptEnhance === false)) ||
            (!reply.betaPromptEnhanceContext && prevSettings.betaPromptEnhanceContext) ||
            (!reply.betaPromptEnhanceHistory && prevSettings.betaPromptEnhanceHistory) ||
            (!reply.betaPromptEnhanceGlobalRules && prevSettings.betaPromptEnhanceGlobalRules)
          ) {
            abortAllBetaMap('enhanceAborts');
          }
          if (!reply.enabled && prevSettings.enabled) {
            abortAllBetaMap('translateAborts');
            abortAllBetaMap('predictAborts');
            abortAllBetaMap('enhanceAborts');
          }
          if ((prevSettings.officePreview && !reply.officePreview) || (prevSettings.enabled && !reply.enabled)) {
            disposeOfficeOnAllClients();
          }
          syncWindowSettings(prevSettings);
          titleRenamer.sync();
          if (reply.currency && reply.currency !== 'USD') triggerFxRefresh({ forceCooldown: true });
        }
        else if (request.method === 'settings.reset') {
          const prevSettings = settings.get();
          const reset = () => updateComponentSettings(() => settings.reset());
          reply = prevSettings.webdavUrl
            ? await (await getWebdav()).configure(WEBDAV_DEFAULTS, reset, { resetting: true })
            : await reset();
          webdavInstance?.invalidate();
          updateChecks.setChannel(reply.updateChannel);
          if (proxySettingsChanged(prevSettings, reply)) {
            resetProxyAutoRelaunchCircuit(dataDir);
          }
          if (prevSettings.betaThinkingTranslate || prevSettings.betaActivityTranslate) {
            abortAllBetaMap('translateAborts');
            try { thinkingTranslator.purgeCache(); } catch {}
          }
          if (prevSettings.betaComposerPredict) {
            abortAllBetaMap('predictAborts');
            try { intentPredictor.clear?.(); } catch {}
          }
          if (prevSettings.betaPromptEnhance) {
            abortAllBetaMap('enhanceAborts');
          }
          if ((prevSettings.officePreview && !reply.officePreview) || (prevSettings.enabled && !reply.enabled)) {
            disposeOfficeOnAllClients();
          }
          syncWindowSettings(prevSettings);
          titleRenamer.sync();
        }
        else if (request.method === 'settings.export') {
          reply = exportSettingsPayload(settings.get(), { pluginVersion });
        }
        else if (request.method === 'settings.import') {
          const prevSettings = settings.get();
          const sanitized = sanitizeImportedSettings(request.payload);
          const nextSettings = await updateComponentSettings(() => settings.set(sanitized.patch));
          updateChecks.setChannel(nextSettings.updateChannel);
          if (proxySettingsChanged(prevSettings, nextSettings)) {
            resetProxyAutoRelaunchCircuit(dataDir);
          }
          if ((nextSettings.betaThinkingTranslate || nextSettings.betaActivityTranslate) && resolveTranslateTargetLang(prevSettings) !== resolveTranslateTargetLang(nextSettings)) {
            abortAllBetaMap('translateAborts');
          }
          syncWindowSettings(prevSettings);
          titleRenamer.sync();
          if (nextSettings.currency && nextSettings.currency !== 'USD') triggerFxRefresh({ forceCooldown: true });
          reply = {
            settings: nextSettings,
            appliedCount: sanitized.appliedCount,
            importedKeys: sanitized.importedKeys,
            skippedKeys: sanitized.skippedKeys,
            strippedProxyAuth: sanitized.strippedProxyAuth
          };
        }
        else if (request.method === 'dashboard') {
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') throw new Error('正在识别 SSH 远端主机，请稍候重试');
          const activeEmail = typeof request.accountKey === 'string' ? request.accountKey.trim().toLowerCase() : '';
          const { includeCliUsage, includeSafetyMonitor, includeT3Acp, includeOrcaAcp, includeExternalAcp, extraAcpDirs, disabledAcpSourceIds, multiAccount } = settings.get();
          const normalizedExtraAcpDirs = Array.isArray(extraAcpDirs) ? extraAcpDirs : [];
          const normalizedDisabledAcpIds = Array.isArray(disabledAcpSourceIds) ? disabledAcpSourceIds : [];
          if (!sshHost && activeEmail && accounts.canRecordQuota(activeEmail, { multiAccountEnabled: multiAccount })) {
            quota.recordAccount(activeEmail, Date.now(), { knownAccountCount: knownAccountCount() });
          }
          triggerFxRefresh();
          const force = request.force === true;
          const sinceMs = Number.isFinite(request.sinceMs) && request.sinceMs > 0 ? Math.floor(request.sinceMs) : 0;
          if (!sshHost && force && settings.get().syncEnabled) {
            await usageSync.refreshPeers({ peerReadTimeoutMs: 1500 }).catch(() => {});
          }
          const data = sshHost
            ? await remote.dashboard(sshHost, {
                force,
                ...(sinceMs > 0 ? { sinceMs } : {}),
                includeCli: includeCliUsage !== false,
                ...(includeT3Acp === true ? { includeT3Acp: true } : {}),
                ...(includeOrcaAcp === true ? { includeOrcaAcp: true } : {}),
                ...(includeExternalAcp === true ? { includeExternalAcp: true } : {}),
                ...(normalizedExtraAcpDirs.length ? { extraAcpDirs: normalizedExtraAcpDirs } : {}),
                ...(normalizedDisabledAcpIds.length ? { disabledAcpSourceIds: normalizedDisabledAcpIds } : {})
              })
            : usageSync.mergedDashboard({
                force,
                ...(sinceMs > 0 ? { sinceMs } : {}),
                activeEmail,
                multiAccount: Boolean(multiAccount),
                knownAccountCount: knownAccountCount()
              });
          const safetyDevice = data.localDevice || null;
          const localDeviceSelected = !request.deviceFilter || request.deviceFilter === 'all' || request.deviceFilter === safetyDevice?.deviceId;
          const canReadSafety = includeSafetyMonitor === true && localDeviceSelected && !sshHost && !isSshWindow() &&
            !isNonLocalSshKind(client.sshKind) && !isRemoteSshEnvironment({ platform, env, wsl });
          const safetySnapshot = canReadSafety && settings.get().includeSafetyMonitor === true
            ? await safetyMonitor.requests({ includeCliUsage: includeCliUsage !== false })
            : null;
          const safety = settings.get().includeSafetyMonitor === true ? safetySnapshot : null;
          const remoteAcctOpts = sshHost
            ? {
                remoteAccount: data?.remoteAccount || null,
                remoteAccountTimeline: Array.isArray(data?.remoteAccountTimeline) ? data.remoteAccountTimeline : null,
                now: Date.now()
              }
            : null;
          if (sshHost) {
            sshAccounts.observe(sshHost, {
              ...remoteAcctOpts,
              windowEmail: activeEmail,
              windowStartedAtMs: request.windowStartedAtMs,
              requests: data?.requests || null
            });
          }
          const prices=pricing.get();
          const pricingMode = settings.get().pricingMode || 'standard';
          const resolvedActiveEmail = sshHost
            ? sshAccounts.activeEmail(sshHost)
            : activeEmail;
          const attribution = sshHost ? sshAccounts.revision(sshHost) : JSON.stringify(quota.timeline());
          const fingerprint = JSON.stringify([pricingMode, new Date().toISOString().slice(0, 10), attribution,
            includeSafetyMonitor === true, includeT3Acp === true, includeOrcaAcp === true, includeExternalAcp === true,
            normalizedExtraAcpDirs, normalizedDisabledAcpIds, safety?.revision, safetyDevice?.deviceId, safetyDevice?.deviceName, sinceMs]);
          const cacheKey = `${sshHost || ''}::${sinceMs}`;
          let cached = dashboardResponses.get(cacheKey);
          if (force || cached?.requestSource !== data.requests || cached?.errorSource !== data.errors || cached?.rates !== prices.rates || cached?.fingerprint !== fingerprint) {
            const annotate = item => {
              if (sshHost) {
                const resolved = sshAccounts.resolveRequestEmail(sshHost, item);
                return resolved ? { ...item, accountEmail: resolved } : item;
              }
              return !item?.isRemotePeer
                ? { ...item, accountEmail: item.accountEmail || ((item.unattributedExternal || item.source === 't3' || item.source === 'orca' || item.source === 'acp') ? '' : quota.emailAt(item.timestampMs)) }
                : item;
            };
            const requests = data.requests.map(r => ({ ...annotate(r), costUsd: estimateCost(r, prices.rates, { pricingMode }) }));
            const errors = (data.errors || []).map(annotate);
            let days = data.days;
            let addedErrors = 0;
            if (safety?.events.length) {
              const safetyEvents = safety.events.map(event => ({ ...annotate(event), ...safetyDevice, costUsd: 0 }));
              requests.push(...safetyEvents);
              requests.sort((a, b) => b.timestampMs - a.timestampMs);
              const safetyErrors = safetyEvents.filter(event => event.status === 'error');
              addedErrors = safetyErrors.length;
              errors.push(...safetyErrors);
              errors.sort((a, b) => b.timestampMs - a.timestampMs);
              days = summarizeDaysAndErrors(requests).days;
            }
            const accountEmails = sshHost
              ? [...new Set([...sshAccounts.accounts(sshHost), ...requests.map(r => r.accountEmail).filter(Boolean)])]
              : [...new Set([...quota.accounts(), ...requests.map(r => r.accountEmail).filter(Boolean)])];
            cached = { version: ++dashboardDataVersion, requestSource: data.requests, errorSource: data.errors, rates: prices.rates, fingerprint,
              requests, accountEmails, errors, days, addedErrors };
            dashboardResponses.delete(cacheKey);
            if (dashboardResponses.size >= 8) dashboardResponses.delete(dashboardResponses.keys().next().value);
            dashboardResponses.set(cacheKey, cached);
          }
          const {
            remoteAccountTimeline: _omitRemoteTimeline,
            accountEmails: _omitRawAccountEmails,
            requests: _omitRawRequests,
            errors: _omitRawErrors,
            days: _omitRawDays,
            ...cleanData
          } = data || {};
          const dashFxRates = readFxRates();
          const activeQuotaTracker = sshHost ? sshQuotaFor(sshHost) : quota;
          const accountSwitchTimestamps = extractAccountSwitchTimestamps(sshHost ? data?.remoteAccountTimeline : quota.timeline());
          const reuseClientRows = !force && Number.isInteger(request.knownDataVersion) && request.knownDataVersion === cached.version;
          const useCompactRequests = !reuseClientRows && request.compactRows === true && cached.requests.length >= COMPACT_DASHBOARD_MIN_ROWS;
          const useCompactErrors = !reuseClientRows && request.compactRows === true && cached.errors.length >= COMPACT_DASHBOARD_MIN_ROWS;
          const compactRequests = useCompactRequests ? encodeCompactRows(cached.requests) : null;
          const compactErrors = useCompactErrors ? encodeCompactRows(cached.errors) : null;
          scheduleDashboardResponseIdleEvict();
          reply={
            ...cleanData,
            isRemoteSsh: Boolean(sshHost),
            fxRate: dashFxRates.CNY,
            fxRates: dashFxRates,
            pricing:{...prices,mode:pricingMode},
            quotaSamples:activeQuotaTracker.samples(resolvedActiveEmail),
            quotaHistory:activeQuotaTracker.allBurnHistory(),
            quotaSnapshots:activeQuotaTracker.snapshots(),
            dataVersion:cached.version,
            windowSinceMs:sinceMs,
            accountSwitchTimestamps,
            activeAccountEmail:resolvedActiveEmail,
            devices: data.devices || [],
            localDevice: data.localDevice || null,
            syncStatus: data.syncStatus || null,
            totalRequests:(data.totalRequests ?? data.requests.length) + (safety?.events.length || 0),
            totalErrors:(data.totalErrors ?? data.errors?.length ?? 0) + cached.addedErrors,
            ...(reuseClientRows
              ? { unchanged: true }
              : {
                  accountEmails:cached.accountEmails,
                  ...(useCompactRequests ? { compactRequests } : { requests: cached.requests }),
                  ...(useCompactErrors ? { compactErrors } : { errors: cached.errors }),
                  days:cached.days
                })
          };
        }
        else if (request.method === 'update.check') {
          const started = updateChecks.setChannel(updateChannel);
          reply = await checkForUpdates({ currentVersion: pluginVersion, language: currentSettings.language, channel: updateChannel, home: resolvedHome });
          const active = updateChecks.setChannel(settings.get().updateChannel);
          if (started === active) updateChecks.recordResult(reply, { currentVersion: pluginVersion, channel: updateChannel, clientVersion: request.clientVersion });
          else reply = updateChecks.snapshot(pluginVersion, active.channel);
        }
        else if (request.method === 'update.autoCheck') {
          reply = await updateChecks.autoCheck({
            currentVersion: pluginVersion,
            clientVersion: typeof request.clientVersion === 'string' ? request.clientVersion : '',
            force: request.force === true,
            autoEnabled: currentSettings.autoCheckUpdates !== false,
            channel: updateChannel
          });
        }
        else if (request.method === 'update.localizeNotes') {
          const lang = typeof request.language === 'string' && request.language ? request.language : settings.get().language;
          reply = await updateChecks.localizeNotes({ version: request.version, language: lang, channel: updateChannel, home: resolvedHome });
        }
        else if (request.method === 'update.dismiss') {
          reply = updateChecks.dismiss(typeof request.version === 'string' ? request.version : '', pluginVersion, updateChannel);
        }
        else if (request.method === 'update.install') {
          const started = updateChecks.setChannel(updateChannel);
          const automatic = request.automatic === true;
          const attemptId = request.attemptId;
          const settingsRevision = autoUpdateSettingsRevision;
          const canStart = () => {
            const latest = settings.get();
            return settingsRevision === autoUpdateSettingsRevision && latest.enabled
              && latest.autoCheckUpdates !== false && latest.autoInstallUpdates === true
              && (latest.updateChannel === 'beta' ? 'beta' : 'stable') === updateChannel
              && updateChecks.snapshot(pluginVersion, updateChannel).dismissedVersion !== request.version;
          };
          if (automatic && (!isUpdateAttemptId(attemptId) || (request.channel !== undefined && request.channel !== updateChannel)
            || !isPackageVersion(request.version) || !isSameMajorVersion(pluginVersion, request.version)
            || compareVersions(request.version, pluginVersion) !== 1 || !canStart())) {
            reply = { status: 'skipped' };
          } else if (automatic && checkLocalExternalRuntimeBusy()) {
            reply = { status: 'skipped', reason: EXTERNAL_WORKERS_ACTIVE_REASON };
          } else {
            try {
              reply = await installUpdate({ currentVersion: pluginVersion, expectedVersion: request.version, channel: updateChannel, home: resolvedHome,
                ...(automatic ? { attemptId, canStart, automatic: true } : {}) });
            } catch (err) {
              if (err?.code === 'VERSION_CHANGED' && err.latestRelease) {
                const active = updateChecks.setChannel(settings.get().updateChannel);
                const latest = started === active ? err.latestRelease : updateChecks.snapshot(pluginVersion, active.channel);
                if (started === active) updateChecks.recordResult(latest, {
                  currentVersion: pluginVersion,
                  clientVersion: typeof request.clientVersion === 'string' ? request.clientVersion : '',
                  channel: updateChannel
                });
                reply = { ok: false, status: 'failed', code: 'VERSION_CHANGED', latest, error: err.message };
              } else {
                throw err;
              }
            }
          }
        }
        else if (request.method === 'update.status') {
          const st = request.attemptId === undefined || isUpdateAttemptId(request.attemptId)
            ? await getUpdateStatus(resolvedHome, pluginVersion, request.attemptId)
            : { status: 'idle' };
          reply = (st?.error || st?.status === 'failed' || st?.status === 'rolled-back')
            ? { ok: false, ...st }
            : st;
        }
        else if (request.method === 'pricing.refresh') {
          reply = await pricing.refresh();
          triggerFxRefresh({ force: true });
        }
        else if (request.method === 'quota.history') {
          const sshHost = await resolveHost();
          const tracker = sshHost ? sshQuotaFor(sshHost) : quota;
          reply = {
            history: tracker.allBurnHistory(),
            snapshots: tracker.snapshots()
          };
        }
        else if (request.method === 'quota.removeSnapshot') {
          const sshHost = await resolveHost();
          if (!sshHost && client.sshKind === 'ssh') throw new Error('正在识别 SSH 远端主机，请稍候重试');
          const tracker = sshHost ? sshQuotaFor(sshHost) : quota;
          const removed = tracker.removeSnapshot(request.accountKey);
          reply = { removed, snapshots: tracker.snapshots() };
        }
        else if (request.method === 'quota.observe') {
          const sshHost = await resolveHost();
          const currentSettings = settings.get();
          const multiAccountEnabled = Boolean(currentSettings.multiAccount);
          const includeCli = currentSettings.includeCliUsage !== false;
          const includeT3Acp = currentSettings.includeT3Acp === true;
          const includeOrcaAcp = currentSettings.includeOrcaAcp === true;
          const includeExternalAcp = currentSettings.includeExternalAcp === true;
          const extraAcpDirs = Array.isArray(currentSettings.extraAcpDirs) ? currentSettings.extraAcpDirs : [];
          const disabledAcpSourceIds = Array.isArray(currentSettings.disabledAcpSourceIds) ? currentSettings.disabledAcpSourceIds : [];
          const accountKey = typeof request.accountKey === 'string' ? request.accountKey.trim().toLowerCase() : '';
          if (sshHost || client.sshKind === 'ssh') {
            const canRecord = Boolean(sshHost && sshHostAccounts.canRecordQuota(sshHost, accountKey, { multiAccountEnabled }));
            if (!sshHost || (multiAccountEnabled && !canRecord)) {
              reply = { estimates: [], skipped: true };
            } else {
              const sinceMs = quotaObserveSinceMs(request.groups, Date.now());
              const remoteAcpOpts = {
                ...(includeT3Acp ? { includeT3Acp: true } : {}),
                ...(includeOrcaAcp ? { includeOrcaAcp: true } : {}),
                ...(includeExternalAcp ? { includeExternalAcp: true } : {}),
                ...(extraAcpDirs.length ? { extraAcpDirs } : {}),
                ...(disabledAcpSourceIds.length ? { disabledAcpSourceIds } : {})
              };
              const remoteDash = typeof remote.quotaRequests === 'function'
                ? await remote.quotaRequests(sshHost, { force: request.force === true, sinceMs, includeCli, ...remoteAcpOpts })
                : await remote.dashboard(sshHost, { force: request.force === true, includeCli, ...remoteAcpOpts });
              const remoteRequests = Array.isArray(remoteDash?.requests) ? remoteDash.requests : [];
              const now = Date.now();
              const remoteAccountContext = {
                remoteAccount: remoteDash?.remoteAccount,
                remoteAccountTimeline: remoteDash?.remoteAccountTimeline,
                now
              };
              const observation = (settings.get().includeCliUsage !== false) === includeCli
                ? sshAccounts.observe(sshHost, { ...remoteAccountContext, windowEmail: accountKey, windowStartedAtMs: request.windowStartedAtMs, requests: remoteRequests })
                : null;
              const quotaEmail = observation?.email;
              if (!observation || (accountKey && accountKey !== quotaEmail)) {
                reply = { estimates: [], skipped: true };
              } else {
                const sshTracker = sshQuotaFor(sshHost);
                const observed = sshTracker.observe(
                  request.groups,
                  remoteRequests,
                  pricing.get().rates,
                  now,
                  quotaEmail,
                  {
                    resolveAccountEmail: item => sshAccounts.resolveRequestEmail(sshHost, item),
                    includeCli,
                    includeT3Acp,
                    includeOrcaAcp,
                    includeExternalAcp,
                    pricingMode: currentSettings.pricingMode || 'standard',
                    sharedQuotaPool: Boolean(currentSettings.syncSharedQuotaPool)
                  }
                );
                reply = {
                  ...observed,
                  history: sshTracker.allBurnHistory(now),
                  snapshots: sshTracker.snapshots(now)
                };
              }
            }
          } else {
            const canRecord = accounts.canRecordQuota(accountKey, { multiAccountEnabled });
            if (multiAccountEnabled && !canRecord) {
              reply = { estimates: [], skipped: true };
            } else {
              const observeNow = Date.now();
              const observed = quota.observe(
                request.groups,
                usageSync.quotaRequestSource({
                  force: request.force === true,
                  activeEmail: accountKey,
                  multiAccount: multiAccountEnabled,
                  knownAccountCount: knownAccountCount()
                }),
                pricing.get().rates,
                observeNow,
                canRecord ? accountKey : '',
                {
                  knownAccountCount: knownAccountCount(),
                  includeCli,
                  includeT3Acp,
                  includeOrcaAcp,
                  includeExternalAcp,
                  pricingMode: currentSettings.pricingMode || 'standard',
                  sharedQuotaPool: Boolean(currentSettings.syncSharedQuotaPool)
                }
              );
              if (canRecord && accountKey) {
                try { accounts.recordQuotaSnapshot?.(accountKey, request.groups, observeNow); } catch {}
              }
              reply = {
                ...observed,
                history: quota.allBurnHistory(observeNow),
                snapshots: quota.snapshots(observeNow)
              };
            }
          }
        }
        else if (typeof request.method === 'string' && request.method.startsWith('accounts.')) {
          if (!settings.get().multiAccount) throw new Error('多账号切换未启用');
          let sshHost = '';
          let routingError = '正在识别 SSH 远端主机，请稍候重试';
          try {
            sshHost = await resolveHost();
          } catch (error) {
            if (!client.sshHost && client.sshKind !== 'ssh') throw error;
            routingError = error.message;
          }
          if (sshHost) {
            if (request.method === 'accounts.list') reply = await sshHostAccounts.list(sshHost);
            else if (request.method === 'accounts.syncActive') reply = await sshHostAccounts.syncActive(sshHost, request.snapshot, { windowStartedAtMs: request.windowStartedAtMs });
            else if (request.method === 'accounts.prepareAdd') reply = await sshHostAccounts.prepareAdd(sshHost, { pendingAlias: request.pendingAlias });
            else if (request.method === 'accounts.completeAdd') {
              reply = await sshHostAccounts.completeAdd(sshHost, {
                email: request.email,
                prevEmail: request.prevEmail,
                prevCredHash: request.prevCredHash,
                prevRefreshHash: request.prevRefreshHash,
                triggerRelaunch: request.relaunch !== false
              });
            }
            else if (request.method === 'accounts.switch') {
              reply = await sshHostAccounts.switchAccount(sshHost, request.accountId, {
                auto: request.auto === true,
                triggerRelaunch: request.relaunch !== false,
                canAutoSwitch: scopes => canAutoSwitchSsh(sshHost, scopes)
              });
            }
            else if (request.method === 'accounts.rename') reply = await sshHostAccounts.renameAccount(sshHost, request.accountId, request.alias);
            else if (request.method === 'accounts.setNote') reply = await sshHostAccounts.setAccountNote(sshHost, request.accountId, request.note);
            else if (request.method === 'accounts.setDisabled') reply = await sshHostAccounts.setDisabled(sshHost, request.accountId, request.disabled);
            else if (request.method === 'accounts.reorder') reply = await sshHostAccounts.reorderAccounts(sshHost, request.orderedIds);
            else if (request.method === 'accounts.refreshCredentials') reply = await sshHostAccounts.refreshCredentials(sshHost, { accountId: request.accountId || '' });
            else if (request.method === 'accounts.refreshLocalQuotas') reply = await sshHostAccounts.refreshLocalQuotas(sshHost, { accountId: request.accountId || '' });
            else if (request.method === 'accounts.remove') reply = await sshHostAccounts.removeAccount(sshHost, request.accountId);
            else if (request.method === 'accounts.autoSwitchCandidate') reply = await sshHostAccounts.pickAutoSwitch(sshHost, request.depletedGroupKey, {
              activeModel: typeof request.activeModel === 'string' ? request.activeModel : '',
              autoSwitchQuotaGroup: AUTO_SWITCH_QUOTA_GROUPS.includes(request.autoSwitchQuotaGroup) ? request.autoSwitchQuotaGroup : (settings.get().autoSwitchQuotaGroup || 'any'),
              canAutoSwitch: scopes => canAutoSwitchSsh(sshHost, scopes)
            });
            else throw new Error('不支持的操作');
          } else if (client.sshHost || client.sshKind === 'ssh') {
            if (request.method === 'accounts.list' || request.method === 'accounts.syncActive') {
              reply = { isRemoteSsh: true, sshHost: client.sshHost || '', sshManaged: false, activeId: '', accounts: [], vaultSupported: false, vaultReason: routingError };
            } else if (request.method === 'accounts.autoSwitchCandidate') {
              reply = { candidate: null, candidates: [], cooldownRemainingMs: 0, isRemoteSsh: true, sshHost: '', sshManaged: false };
            } else {
              throw new Error(routingError);
            }
          }
          else if (request.method === 'accounts.previousWorking' || request.method === 'accounts.restorePrevious') {
            const authScreen = async () => {
              const check = await client.send('Runtime.evaluate', {
                contextId,
                expression: `location.origin===${JSON.stringify(origin)}&&${AUTH_SCREEN_PATH_RE}.test(location.pathname)&&typeof globalThis.__agyNativeAdapter?.capabilities==='function'&&!String(globalThis.__agyNativeAdapter.capabilities()?.email||'').trim()`,
                returnByValue: true
              });
              return check?.result?.value === true;
            };
            if (request.method === 'accounts.previousWorking') {
              reply = { account: await authScreen() ? accounts.previousWorkingAccount() : null };
            } else {
              reply = await runSwitchExclusive(async () => await authScreen()
                ? accounts.restorePreviousAccount(request.accountId) : { ok: false }, { switchRequest: true });
            }
          }
          else if (request.method === 'accounts.list') reply = await (accounts.listAsync?.() ?? accounts.list());
          else if (request.method === 'accounts.syncActive') {
            reply = await runSwitchExclusive(async () => {
              const synced = await (accounts.syncActiveAsync?.(request.snapshot) ?? accounts.syncActive(request.snapshot));
              if (synced?.canRecordQuota && synced.confirmedQuotaEmail) {
                quota.recordAccount(synced.confirmedQuotaEmail, Date.now(), { knownAccountCount: synced.accounts?.length || knownAccountCount() });
              }
              return synced;
            });
          }
          else if (request.method === 'accounts.prepareAdd') reply = await runSwitchExclusive(() => accounts.prepareAdd({ pendingAlias: request.pendingAlias }), { waitForRelaunch: true });
          else if (request.method === 'accounts.completeAdd') {
            reply = await runSwitchExclusive(() => accounts.completeAdd({
              email: request.email,
              prevEmail: request.prevEmail,
              prevCredHash: request.prevCredHash,
              prevRefreshHash: request.prevRefreshHash,
              triggerRelaunch: request.relaunch !== false
            }), { switchRequest: true });
          }
          else if (request.method === 'accounts.switch') {
            reply = await runSwitchExclusive(() => accounts.switchAccount(request.accountId, { auto: request.auto === true, triggerRelaunch: request.relaunch !== false }), { switchRequest: true });
          }
          else if (request.method === 'accounts.rename') reply = await runSwitchExclusive(() => accounts.renameAccount(request.accountId, request.alias));
          else if (request.method === 'accounts.setNote') reply = await runSwitchExclusive(() => accounts.setAccountNote(request.accountId, request.note));
          else if (request.method === 'accounts.setDisabled') reply = await runSwitchExclusive(() => accounts.setDisabled(request.accountId, request.disabled));
          else if (request.method === 'accounts.reorder') reply = await runSwitchExclusive(() => accounts.reorderAccounts(request.orderedIds));
          else if (request.method === 'accounts.refreshCredentials') reply = await runSwitchExclusive(() => {
            const opts = { accountId: request.accountId || '' };
            return accounts.refreshCredentialsAsync?.(opts) ?? accounts.refreshCredentials(opts);
          });
          else if (request.method === 'accounts.refreshLocalQuotas') reply = await runSwitchExclusive(() => accounts.refreshLocalQuotas({ accountId: request.accountId || '' }));
          else if (request.method === 'accounts.remove') reply = await runSwitchExclusive(() => accounts.removeAccount(request.accountId));
          else if (request.method === 'accounts.autoSwitchCandidate') reply = accounts.pickAutoSwitch(request.depletedGroupKey, {
            activeModel: typeof request.activeModel === 'string' ? request.activeModel : '',
            autoSwitchQuotaGroup: AUTO_SWITCH_QUOTA_GROUPS.includes(request.autoSwitchQuotaGroup) ? request.autoSwitchQuotaGroup : (settings.get().autoSwitchQuotaGroup || 'any')
          });
          else throw new Error('不支持的操作');
        }
        else if (request.method === 'proxy.status') {
          const remoteSsh = isRemoteSshEnvironment() || isSshWindow();
          reply = {
            ...inspectProxyRuntime(settings.get(), process.env),
            isRemoteSsh: remoteSsh,
            canRelaunch: !remoteSsh,
            relaunching: Date.now() < relaunchPendingUntil,
            autoRelaunchState: inspectProxyAutoRelaunchState(dataDir)
          };
        }
        else if (request.method === 'proxy.detect') {
          if (isRemoteSshEnvironment() || isSshWindow()) {
            reply = { ok: false, code: 'SSH_UNSUPPORTED' };
          } else {
            reply = await runDetectLocalProxies();
          }
        }
        else if (request.method === 'proxy.test') {
          const targetUrl = typeof request.proxyUrl === 'string' ? request.proxyUrl : settings.get().proxyUrl;
          const probed = await probeProxyConnectivity(targetUrl);
          reply = { ok: probed.ok, reachable: probed.reachable, tunnelOk: probed.tunnelOk, latencyMs: probed.latencyMs, statusCode: probed.statusCode, url: probed.url, message: probed.error || '' };
        }
        else if (request.method === 'proxy.relaunch') {
          if (isRemoteSshEnvironment()) throw new Error('SSH 远端模式不支持重启本地客户端');
          const current = settings.get();
          if (current.proxyEnabled && current.proxyUrl && request.force !== true) {
            const portCheck = await checkProxyPortOpen(current.proxyUrl, 900);
            if (!portCheck.ok) {
              reply = { ok: false, portUnreachable: true, message: portCheck.error, host: portCheck.host, port: portCheck.port };
            } else {
              resetProxyAutoRelaunchCircuit(dataDir);
              const res = await triggerRelaunch();
              reply = {
                ok: Boolean(res.scheduled),
                relaunching: Boolean(res.scheduled),
                manualRestartRequired: Boolean(res.manualRestartRequired),
                reason: res.reason || '',
                manualCommand: res.manualCommand || '',
                proxyActive: Boolean(res.proxyActive)
              };
            }
          } else {
            resetProxyAutoRelaunchCircuit(dataDir);
            const res = await triggerRelaunch();
            reply = {
              ok: Boolean(res.scheduled),
              relaunching: Boolean(res.scheduled),
              manualRestartRequired: Boolean(res.manualRestartRequired),
              reason: res.reason || '',
              manualCommand: res.manualCommand || '',
              proxyActive: Boolean(res.proxyActive)
            };
          }
        }
        else if (request.method === 'launcher.macStatus') {
          reply = macInspect({ home: resolvedHome, dataDir, pluginDir, platform });
        }
        else if (request.method === 'launcher.macCreate') {
          reply = macCreate({ home: resolvedHome, dataDir, pluginDir, nodePath: process.execPath, platform });
        }
        else if (request.method === 'launcher.macRemove') {
          reply = macRemove({ home: resolvedHome, dataDir, platform });
        }
        else if (request.method === 'launcher.macReveal') {
          reply = macReveal({ home: resolvedHome, platform });
        }
        else if (request.method === 'launcher.windowsDirectStatus') {
          reply = winInspect({ platform, home: resolvedHome, env, dataDir, pluginDir });
        }
        else if (request.method === 'launcher.windowsDirectCreate') {
          reply = winCreate({ platform, home: resolvedHome, env, dataDir, pluginDir });
        }
        else if (request.method === 'launcher.windowsDirectRemove') {
          reply = winRemove({ platform, home: resolvedHome, env, dataDir });
        }
        else if (request.method === 'launcher.windowsDirectReveal') {
          reply = winReveal({ platform, home: resolvedHome, env, dataDir });
        }
        else if (request.method === 'htmlPreview.register') {
          const checkEnabled = () => {
            const current = settings.get();
            if (!current.enabled || !current.localHtmlPreview) {
              throw Object.assign(new Error('Local HTML preview is disabled'), { code: 'HTML_PREVIEW_DISABLED' });
            }
          };
          checkEnabled();
          if (await isClientRemoteOrUnknown(client, client.targetInfo || target, resolveHost, event.params.executionContextId)) {
            const message = settings.get().language === 'en'
              ? 'Local HTML preview is only available in local windows'
              : '本地 HTML 预览仅适用于本地窗口';
            throw Object.assign(new Error(message), { code: 'HTML_PREVIEW_LOCAL_ONLY' });
          }
          checkEnabled();
          const sidecarOrigin = getSidecarOrigin?.();
          if (!localHtmlPreview || !sidecarOrigin) throw new Error('Local HTML preview server is unavailable');
          const { entryFile, urlPath } = localHtmlPreview.register(request.filePath);
          reply = { ok: true, url: sidecarOrigin + urlPath, fileName: entryFile };
        }
        else if (request.method === 'composer.statPaths' || request.method === 'composer.readClipboardFiles') {
          if (await isClientRemoteOrUnknown(client, client.targetInfo || target, resolveHost, event.params.executionContextId)) throw new Error('远端窗口不读取本机文件');
          reply = request.method === 'composer.statPaths'
            ? { ok: true, entries: await statLocalComposerPaths(request.paths, { platform }) }
            : await readClipboardLocalFiles({ platform, env });
        }
        else if (typeof request.method === 'string' && request.method.startsWith('file.')) {
          if (pasteBinding) {
            if (currentSettings.pasteCollapse !== true) throw new Error('长文本粘贴已关闭');
          } else if (!currentSettings.fileContextMenu) throw new Error('文件右键菜单已关闭');
          if (!client.probeResolved) {
            await probeHost(contextId).catch(() => undefined);
            if (!client.probeResolved || !contexts.has(contextId)) throw new Error('正在识别文件所在的窗口，请稍候重试');
          }
          const remoteFiles = isSshWindow() || isRemoteSshEnvironment({ platform, env, wsl });
          switch (request.method) {
            case 'file.savePastedText': {
              if (remoteFiles) throw new Error('SSH 窗口不支持保存本地粘贴文本');
              const { base64 } = request;
              // The final sextet must have zero padding bits when '=' is present.
              if (typeof base64 !== 'string' || !base64.length || base64.length > PASTE_BASE64_MAX_LENGTH ||
                  base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) ||
                  (base64.endsWith('=') && !/(?:[AQgw]==|[AEIMQUYcgkosw048]=)$/.test(base64))) {
                throw new Error('粘贴文本内容无效或超过 32 MiB');
              }
              const bytes = Buffer.from(base64, 'base64');
              if (!bytes.length || bytes.length > PASTE_FILE_MAX_BYTES) {
                throw new Error('粘贴文本内容无效或超过 32 MiB');
              }
              const dir = join(dataDir, 'pasted-text');
              const name = `pasted-${randomUUID()}.txt`;
              const path = resolve(dir, name);
              // Serialize writes and pruning so overlapping requests see the same directory budget.
              const save = pasteSaveTail.then(async () => {
                await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
                if (!(await fsp.lstat(dir)).isDirectory()) throw new Error('粘贴文本目录无效');
                await fsp.writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
                await prunePastedTextFiles(dir, name, bytes.length);
              });
              pasteSaveTail = save.catch(() => {});
              await save;
              reply = { mode: 'mention', kind: 'file', uri: pathToFileURL(path).href, path, name };
              break;
            }
            case 'file.openWithList':
              reply = remoteFiles ? { ok: true, sshUnsupported: true, apps: [] } : { ok: true, apps: listOpenWithApps() };
              break;
            case 'file.path':
              reply = { ok: true, path: remoteFiles ? resolveRemotePosixPath(request.uri) : await resolveVerifiedLocalFilePath(request.uri) };
              break;
            case 'file.attach': {
              if (!remoteFiles) {
                reply = await readLocalFileForAttach(request.uri);
                break;
              }
              const remotePath = resolveRemotePosixPath(request.uri);
              const name = remotePath.split('/').filter(Boolean).pop() || remotePath;
              const isDirectory = Boolean(request.isDirectory);
              reply = { ok: true, mode: 'mention', kind: isDirectory ? 'directory' : 'file', uri: String(request.uri || '').trim(), path: remotePath, name, isDirectory };
              break;
            }
            default:
              if (remoteFiles) throw new Error('SSH 远端文件暂不支持在本地直接打开，请使用“复制路径”');
              if (request.method === 'file.open') reply = await openLocalFile(request.uri, { action: 'open' });
              else if (request.method === 'file.reveal') reply = await openLocalFile(request.uri, { action: 'reveal', platform, env });
              else if (request.method === 'file.revealUri') {
                let filePath = '';
                if (platform !== 'win32') {
                  const rawPath = await resolveVerifiedLocalFilePath(request.uri, { platform, stripColonLine: false });
                  if (existsSync(rawPath)) filePath = rawPath;
                }
                if (!filePath) {
                  const candidate = await resolveVerifiedLocalFilePath(request.uri, { platform, stripColonLine: true });
                  if (!existsSync(candidate)) throw new Error('文件或文件夹不存在');
                  filePath = candidate;
                }
                reply = { ok: true, path: filePath, uri: wsl ? '' : pathToFileURL(filePath).href };
              }
              else if (request.method === 'file.copy') reply = await copyLocalFile(request.uri);
              else if (request.method === 'file.openWith') {
                reply = await openFileWithApp(request.uri, request.appId, {
                  line: request.line ?? null,
                  column: request.column ?? null
                });
              } else throw new Error('不支持的操作');
          }
        }
        else if (request.method === 'sync.status') {
          if (isSshWindow()) throw new Error('Multi-device sync configuration is not supported in remote SSH windows');
          reply = await usageSync.status({ peerReadTimeoutMs: 3000 });
        }
        else if (request.method === 'sync.run') {
          if (isSshWindow()) throw new Error('Multi-device sync configuration is not supported in remote SSH windows');
          const syncSettings = settings.get();
          reply = await usageSync.syncNow({
            activeEmail: typeof request.accountKey === 'string' ? request.accountKey.trim().toLowerCase() : '',
            forceSsh: request.forceSsh !== false,
            forceDashboard: true,
            multiAccount: Boolean(syncSettings.multiAccount),
            knownAccountCount: knownAccountCount()
          });
        }
        else if (request.method === 'beta.ensureLoaded') {
          const betaPath = join(dirname(scriptPath), 'native-beta-ai.js');
          const betaCode = `const redactSensitiveText = ${redactSensitiveText.toString()};\n${readFileSync(betaPath, 'utf8')}`;
          const betaStamp = createHash('sha256').update(betaCode).digest('hex').slice(0, 12);
          const evalRes = await client.send('Runtime.evaluate', {
            expression: `if(globalThis.__agyBetaAi&&globalThis.__agyBetaAi.__stamp!==${JSON.stringify(betaStamp)})delete globalThis.__agyBetaAi;\nif(!globalThis.__agyBetaAi){\n${betaCode}\nif(globalThis.__agyBetaAi)globalThis.__agyBetaAi.__stamp=${JSON.stringify(betaStamp)};\n}true;`,
            contextId: event.params.executionContextId,
            returnByValue: true
          });
          if (evalRes?.exceptionDetails) {
            throw new Error(evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || '加载 Beta 模块失败');
          }
          reply = { ok: true };
        }
        else if (request.method === 'beta.providersList') {
          reply = { ok: true, providers: aiProviders.list() };
        }
        else if (request.method === 'beta.providerSave') {
          const input = request.provider && typeof request.provider === 'object' && !Array.isArray(request.provider)
            ? request.provider
            : { ...request, id: typeof request.providerId === 'string' ? request.providerId : '' };
          const saved = aiProviders.upsert(input);
          if (saved.ok) titleRenamer.sync();
          reply = saved.ok
            ? { ok: true, provider: saved.provider, providers: saved.providers }
            : { ok: false, code: saved.code, error: saved.error };
        }
        else if (request.method === 'beta.providerDelete') {
          const targetId = typeof request.providerId === 'string'
            ? request.providerId.trim()
            : (typeof request.id === 'string' ? request.id.trim() : '');
          const removedRes = aiProviders.remove(targetId);
          let currentSettings = settings.get();
          if (removedRes.removed && targetId) {
            const prefix = `${targetId}::`;
            const patch = {};
            for (const key of ['betaAiModel', 'betaAiTranslateModel', 'betaAiPredictModel', 'betaAiEnhanceModel', 'externalWorkerTarget']) {
              if (typeof currentSettings[key] === 'string' && currentSettings[key].startsWith(prefix)) {
                patch[key] = '';
                if (/^betaAi(?:Translate|Predict|Enhance)Model$/.test(key)) patch[key.replace(/Model$/, 'Effort')] = '';
              }
            }
            if (Object.keys(patch).length > 0) {
              currentSettings = settings.set(patch);
            }
          }
          titleRenamer.sync();
          reply = {
            ok: true,
            removed: Boolean(removedRes.removed),
            providers: removedRes.providers,
            settings: currentSettings
          };
        }
        else if (request.method === 'external.workers.list') {
          const conversationId = typeof request.conversationId === 'string' ? request.conversationId.trim() : '';
          reply = await externalAgent.listWorkers({
            ...(request.forceCatalog === true ? { forceCatalog: true } : {}),
            forceCodexCatalog: Boolean(request.forceCodexCatalog),
            ...(request.includeClaudeCatalog === true ? { includeClaudeCatalog: true } : {}),
            ...(request.forceClaudeCatalog === true ? { forceClaudeCatalog: true } : {}),
            ...(request.includeCompanionCatalog === true ? { includeCompanionCatalog: true } : {}),
            ...(request.forceCompanionCatalog === true ? { forceCompanionCatalog: true } : {}),
            ...(conversationId ? { conversationId } : {}),
            ...(request.includeUnscoped === true ? { includeUnscoped: true } : {})
          });
        }
        else if (request.method === 'mods.list') {
          const { listCompanionMods } = await import('./companion-mods.mjs');
          reply = listCompanionMods({ home: resolvedHome, pluginDir });
        }
        else if (request.method === 'acpSources.list') {
          const current = settings.get();
          const appDataDir = env.ANTIGRAVITY_APP_DATA_DIR || join(resolvedHome, '.gemini', 'antigravity');
          const force = request.force === true;
          const extraDirs = Array.isArray(current.extraAcpDirs) ? current.extraAcpDirs : [];
          const disabledIds = Array.isArray(current.disabledAcpSourceIds) ? current.disabledAcpSourceIds : [];
          const includeExt = current.includeExternalAcp === true;
          const shouldScan = includeExt || force;
          const sources = discoverExternalAcpSources(appDataDir, {
            includeExternalAcp: includeExt || force,
            includeT3Acp: current.includeT3Acp === true || includeExt || force,
            includeOrcaAcp: current.includeOrcaAcp === true || includeExt || force,
            extraAcpDirs: extraDirs,
            disabledAcpSourceIds: disabledIds,
            scanProcesses: shouldScan,
            forceProcessScan: force,
            force,
            env,
            platform
          });
          reply = { sources };
        }
        else if (request.method === 'codexQuota.read') {
          const allowed = () => !isSshWindow() && !isRemoteSshEnvironment({ platform, env, wsl }) && codexQuotaEnabled();
          const codexQuota = allowed() ? await readCodexQuota({ force: request.force === true }) : null;
          reply = { codexQuota: allowed() ? codexQuota : null };
        }
        else if (request.method === 'external.workers.status') {
          const sessionId = typeof request.sessionId === 'string' ? request.sessionId.trim() : '';
          const conversationId = typeof request.conversationId === 'string' ? request.conversationId.trim() : '';
          if (conversationId && !isSshWindow()) {
            observeExternalWindowContext(target.id, { conversationId });
          }
          const statusOpts = {};
          if (sessionId) statusOpts.sessionId = sessionId;
          if (conversationId) statusOpts.conversationId = conversationId;
          if (request.includeUnscoped === true) statusOpts.includeUnscoped = true;
          reply = externalAgent.getWorkerStatus(statusOpts);
          if (!isSshWindow() && codexQuotaEnabled() && !isRemoteSshEnvironment({ platform, env, wsl })) {
            observeCodexWorkerCompletion(reply?.recent);
          }
        }
        else if (request.method === 'external.workers.detail') {
          const sessionId = typeof request.sessionId === 'string' ? request.sessionId.trim() : '';
          reply = externalAgent.getSessionDetail({ sessionId });
        }
        else if (request.method === 'external.workers.send') {
          const sessionId = typeof request.sessionId === 'string' ? request.sessionId.trim() : '';
          const prompt = typeof request.prompt === 'string' ? request.prompt.trim() : '';
          if (!sessionId) {
            reply = { ok: false, code: 'invalid-session', error: 'sessionId is required' };
          } else if (!prompt) {
            reply = { ok: false, code: 'invalid-prompt', error: 'prompt is required' };
          } else {
            try {
              let settled = false;
              let timer = null;
              const { permission } = request;
              const runPromise = Promise.resolve(externalAgent.continueWorker({
                sessionId,
                prompt,
                // The panel only sends a permission the user picked by hand.
                ...(permission !== undefined ? { permission, permissionFromUser: true } : {})
              }));
              const handledRun = runPromise.then(
                res => ({ kind: 'resolved', res }),
                err => ({ kind: 'rejected', err })
              );
              // Keep background failures observed so unhandledRejection never fires.
              void handledRun.then(outcome => {
                if (!settled) return;
                if (outcome.kind === 'rejected') {
                  try { externalAgent.markSessionError?.({ sessionId, error: outcome.err?.message || 'Subagent execution failed' }); } catch {}
                }
              });
              const raceOutcome = await Promise.race([
                handledRun,
                new Promise(resolve => {
                  timer = setTimeout(() => resolve({ kind: 'running' }), 20);
                  timer.unref?.();
                })
              ]);
              if (timer) { clearTimeout(timer); timer = null; }
              settled = true;
              if (raceOutcome.kind === 'running') {
                reply = { ok: true, started: true, sessionId };
              } else if (raceOutcome.kind === 'rejected') {
                const err = raceOutcome.err;
                reply = { ok: false, code: err?.code || 'worker-send-failed', error: err?.message || 'Failed to send message to subagent' };
              } else if (raceOutcome.res && raceOutcome.res.ok === false) {
                reply = raceOutcome.res;
              } else {
                reply = { ...(raceOutcome.res && typeof raceOutcome.res === 'object' ? raceOutcome.res : {}), ok: true, started: true, sessionId };
              }
            } catch (err) {
              reply = { ok: false, code: err?.code || 'worker-send-failed', error: err?.message || 'Failed to send message to subagent' };
            }
          }
        }
        else if (request.method === 'external.workers.abort') {
          const sessionId = typeof request.sessionId === 'string' ? request.sessionId.trim() : '';
          reply = externalAgent.abortWorker({ sessionId });
        }
        else if (request.method === 'external.workers.clear') {
          const conversationId = typeof request.conversationId === 'string' ? request.conversationId.trim() : '';
          const unattributedOnly = Boolean(request.unattributedOnly);
          reply = typeof externalAgent.clearRecentWorkers === 'function'
            ? (unattributedOnly
              ? externalAgent.clearRecentWorkers({ unattributedOnly: true })
              : (conversationId ? externalAgent.clearRecentWorkers({ conversationId }) : externalAgent.clearRecentWorkers()))
            : { ok: true, cleared: 0 };
        }
        else if (request.method === 'external.workers.delete') {
          const sessionId = typeof request.sessionId === 'string' ? request.sessionId.trim() : '';
          reply = typeof externalAgent.deleteSession === 'function'
            ? externalAgent.deleteSession({ sessionId })
            : { ok: false, code: 'unsupported', error: 'deleteSession is unavailable' };
        }
        else if (request.method === 'beta.aiListModels') {
          const resolved = resolveProviderEndpoint(request);
          if (!resolved.ok) {
            reply = { ok: false, models: [], code: resolved.code, error: resolved.error };
          } else {
            const listed = await aiProvider.listModels({
              protocol: resolved.protocol,
              provider: resolved.protocol,
              baseUrl: resolved.baseUrl,
              apiKey: resolved.apiKey,
              home: resolvedHome,
              env
            });
            reply = {
              ok: Boolean(listed?.ok),
              models: Array.isArray(listed?.models) ? listed.models : [],
              ...(listed?.ok
                ? { modelMeta: listed.modelMeta ?? {} }
                : { code: listed?.code, error: redactSecret(listed?.error || '获取模型列表失败', resolved.apiKey) })
            };
          }
        }
        else if (request.method === 'beta.aiTest') {
          const rawModel = typeof request.model === 'string' ? request.model.trim() : '';
          const useModelRef = !request.providerId && !request.protocol && !request.provider && rawModel.includes('::');
          const resolved = useModelRef ? resolveModelConfig(rawModel) : resolveProviderEndpoint(request);
          if (!resolved.ok) {
            reply = { ok: false, latencyMs: 0, model: '', code: resolved.code, error: resolved.error };
          } else {
            const targetModel = useModelRef ? resolved.model : rawModel;
            const tested = await aiProvider.testConnection({
              protocol: resolved.protocol,
              provider: resolved.protocol,
              baseUrl: resolved.baseUrl,
              model: targetModel,
              apiKey: resolved.apiKey,
              home: resolvedHome,
              env
            });
            reply = {
              ok: Boolean(tested?.ok),
              latencyMs: Number(tested?.latencyMs) || 0,
              model: typeof tested?.model === 'string' ? tested.model : targetModel,
              ...(tested?.ok ? {} : { code: tested?.code, error: redactSecret(tested?.error || '连通性测试失败', resolved.apiKey) })
            };
          }
        }
        else if (request.method === 'beta.translateThinking') {
          const cur = settings.get();
          if (cur.betaThinkingTranslate !== true) {
            reply = { ok: false, text: '', cached: false, engineUsed: '', code: 'disabled', error: '思维过程翻译未启用' };
          } else {
            const reqId = typeof request.reqId === 'string' && request.reqId.trim() ? request.reqId.trim() : `tr-${request.id}`;
            const text = typeof request.text === 'string' ? request.text : '';
            const targetLang = typeof request.targetLang === 'string' && request.targetLang.trim()
              ? request.targetLang.trim()
              : resolveTranslateTargetLang(cur);
            const contextPrev = typeof request.contextPrev === 'string' ? request.contextPrev : '';
            const engine = cur.betaThinkingEngine === 'ai' ? 'ai' : 'free';
            let aiConfig = null;
            let configError = null;
            if (engine === 'ai') {
              const aiModelRef = (cur.betaAiTranslateModel || cur.betaAiModel || '').trim();
              const resolved = resolveModelConfig(aiModelRef);
              if (!resolved.ok) {
                configError = { code: resolved.code, error: resolved.error };
              } else {
                aiConfig = {
                  provider: resolved.protocol,
                  baseUrl: resolved.baseUrl,
                  model: resolved.model,
                  modelMeta: resolved.modelMeta,
                  reasoningEffort: cur.betaAiTranslateEffort,
                  apiKey: resolved.apiKey
                };
              }
            }
            if (configError) {
              reply = { ok: false, text: '', cached: false, engineUsed: engine, code: configError.code, error: configError.error };
            } else {
              const prevCtrl = client.translateAborts.get(reqId);
              if (prevCtrl) { try { prevCtrl.abort(); } catch {} client.translateAborts.delete(reqId); }
              const ctrl = new AbortController();
              client.translateAborts.set(reqId, ctrl);
              let pendingAcc = '';
              let sentAcc = '';
              let deltaTimer = null;
              let lastPushAt = 0;
              const pushDelta = acc => {
                if (ctrl.signal.aborted || stopped || acc === sentAcc) return;
                lastPushAt = Date.now();
                const append = sentAcc.length > 0 && acc.startsWith(sentAcc);
                const delta = append ? acc.slice(sentAcc.length) : acc;
                sentAcc = acc;
                void client.send('Runtime.evaluate', {
                  expression: `globalThis.__agyBetaTranslateDelta?.(${JSON.stringify(reqId)},${JSON.stringify(delta)}${append ? ',"append"' : ''})`,
                  contextId: event.params.executionContextId
                }).catch(() => {});
              };
              const onDelta = (_chunk, acc) => {
                if (ctrl.signal.aborted || stopped || typeof acc !== 'string') return;
                pendingAcc = acc;
                const elapsed = Date.now() - lastPushAt;
                if (elapsed >= 32) {
                  if (deltaTimer) { clearTimeout(deltaTimer); deltaTimer = null; }
                  pushDelta(pendingAcc);
                } else if (!deltaTimer) {
                  deltaTimer = setTimeout(() => {
                    deltaTimer = null;
                    pushDelta(pendingAcc);
                  }, 32 - elapsed);
                }
              };
              const useStream = request.stream !== false;
              try {
                const res = await thinkingTranslator.translate({
                  text,
                  targetLang,
                  engine,
                  aiConfig,
                  conversationId: normalizeConversationId(request.conversationId),
                  contextPrev,
                  useCache: request.useCache !== false,
                  signal: ctrl.signal,
                  onDelta: useStream ? onDelta : undefined
                });
                reply = {
                  ok: Boolean(res?.ok !== false),
                  text: typeof res?.text === 'string' ? res.text : '',
                  cached: Boolean(res?.cached),
                  engineUsed: typeof res?.engine === 'string' && res.engine ? res.engine : engine,
                  ...(res?.skipped ? { skipped: true } : {}),
                  ...(res?.transport ? { transport: res.transport } : {})
                };
              } catch (err) {
                if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR' || ctrl.signal.aborted) {
                  reply = { ok: false, aborted: true, text: '', cached: false, engineUsed: engine, error: 'Request aborted' };
                } else {
                  reply = {
                    ok: false,
                    text: '',
                    cached: false,
                    engineUsed: engine,
                    code: err?.code || 'translate-failed',
                    error: redactSecret(err?.message || '翻译失败', aiConfig?.apiKey || '')
                  };
                }
              } finally {
                if (deltaTimer) { clearTimeout(deltaTimer); deltaTimer = null; }
                if (client.translateAborts.get(reqId) === ctrl) client.translateAborts.delete(reqId);
              }
            }
          }
        }
        else if (request.method === 'beta.translateBatch') {
          const cur = settings.get();
          if (
            cur.enabled !== true ||
            cur.betaActivityTranslate !== true
          ) {
            reply = {
              ok: false,
              items: [],
              results: [],
              engineUsed: '',
              code: 'disabled',
              error: 'Activity translation is disabled'
            };
          } else {
            const reqId = typeof request.reqId === 'string' && request.reqId.trim() ? request.reqId.trim() : `act-${request.id}`;
            const rawItems = Array.isArray(request.items)
              ? request.items
              : (Array.isArray(request.texts) ? request.texts : []);
            const items = rawItems.slice(0, 16).map(item => String(item ?? '').slice(0, 1000));
            const targetLang = typeof request.targetLang === 'string' && request.targetLang.trim()
              ? request.targetLang.trim()
              : resolveTranslateTargetLang(cur);
            const engine = cur.betaThinkingEngine === 'ai' ? 'ai' : 'free';
            let aiConfig = null;
            let configError = null;
            if (engine === 'ai') {
              const aiModelRef = (cur.betaAiTranslateModel || cur.betaAiModel || '').trim();
              const resolved = resolveModelConfig(aiModelRef);
              if (!resolved.ok) {
                configError = { code: resolved.code, error: resolved.error };
              } else {
                aiConfig = {
                  provider: resolved.protocol,
                  baseUrl: resolved.baseUrl,
                  model: resolved.model,
                  modelMeta: resolved.modelMeta,
                  reasoningEffort: cur.betaAiTranslateEffort,
                  apiKey: resolved.apiKey
                };
              }
            }
            if (configError) {
              reply = { ok: false, items: [], results: [], engineUsed: engine, code: configError.code, error: configError.error };
            } else {
              const prevCtrl = client.translateAborts.get(reqId);
              if (prevCtrl) { try { prevCtrl.abort(); } catch {} client.translateAborts.delete(reqId); }
              const ctrl = new AbortController();
              client.translateAborts.set(reqId, ctrl);
              client.activityBatchReqIds.add(reqId);
              try {
                const conversationId = normalizeConversationId(request.conversationId);
                if (typeof thinkingTranslator.translateBatch === 'function') {
                  const res = await thinkingTranslator.translateBatch({
                    texts: items,
                    items,
                    targetLang,
                    engine,
                    aiConfig,
                    conversationId,
                    maxConcurrency: engine === 'ai' ? 2 : 4,
                    signal: ctrl.signal
                  });
                  const outList = Array.isArray(res?.results)
                    ? res.results
                    : (Array.isArray(res?.items) ? res.items : []);
                  reply = {
                    ok: Boolean(res?.ok !== false),
                    items: outList,
                    results: outList,
                    engineUsed: typeof res?.engine === 'string' && res.engine ? res.engine : engine,
                    ...(res?.transport ? { transport: res.transport } : {})
                  };
                } else {
                  const outList = [];
                  for (const item of items) {
                    const res = await thinkingTranslator.translate({ text: item, targetLang, engine, aiConfig, conversationId, signal: ctrl.signal });
                    outList.push({ text: typeof res?.text === 'string' ? res.text : item, cached: Boolean(res?.cached), skipped: Boolean(res?.skipped) });
                  }
                  reply = { ok: true, items: outList, results: outList, engineUsed: engine };
                }
              } catch (err) {
                if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR' || ctrl.signal.aborted) {
                  reply = { ok: false, aborted: true, items: [], results: [], engineUsed: engine, error: 'Request aborted' };
                } else {
                  reply = {
                    ok: false,
                    items: [],
                    results: [],
                    engineUsed: engine,
                    code: err?.code || 'translate-failed',
                    error: redactSecret(err?.message || '翻译失败', aiConfig?.apiKey || '')
                  };
                }
              } finally {
                if (client.translateAborts.get(reqId) === ctrl) {
                  client.translateAborts.delete(reqId);
                  client.activityBatchReqIds.delete(reqId);
                }
              }
            }
          }
        }
        else if (request.method === 'beta.abortTranslate') {
          const reqId = typeof request.reqId === 'string' ? request.reqId.trim() : '';
          let aborted = false;
          if (reqId && client.translateAborts.has(reqId)) {
            const ctrl = client.translateAborts.get(reqId);
            client.translateAborts.delete(reqId);
            client.activityBatchReqIds.delete(reqId);
            try { ctrl.abort(); } catch {}
            aborted = true;
          }
          reply = { ok: true, aborted };
        }
        else if (request.method === 'beta.clearTranslateCache') {
          thinkingTranslator.purgeCache();
          reply = { ok: true };
        }
        else if (request.method === 'beta.retitleConversation') {
          const id = normalizeConversationId(request.conversationId);
          reply = id ? await titleRenamer.retitleConversation(id) : { ok: false, code: 'no-conversation', error: 'No active conversation' };
        }
        else if (request.method === 'beta.predictIntent') {
          const cur = settings.get();
          if (cur.betaComposerPredict !== true) {
            reply = { ok: false, suggestion: '', skipped: true, code: 'disabled', error: '输入框意图预测未启用' };
          } else {
            const reqId = typeof request.reqId === 'string' && request.reqId.trim() ? request.reqId.trim() : `pr-${request.id}`;
            const aiModelRef = (cur.betaAiPredictModel || cur.betaAiModel || '').trim();
            const resolved = resolveModelConfig(aiModelRef);
            if (!resolved.ok) {
              reply = { ok: false, suggestion: '', skipped: true, code: resolved.code, error: resolved.error };
            } else {
              const prevCtrl = client.predictAborts.get(reqId);
              if (prevCtrl) { try { prevCtrl.abort(); } catch {} client.predictAborts.delete(reqId); }
              const ctrl = new AbortController();
              client.predictAborts.set(reqId, ctrl);
              try {
                const conversationId = typeof request.conversationId === 'string' ? request.conversationId : '';
                const domTurns = Array.isArray(request.turns) ? request.turns : [];
                const turns = client.sshHost || client.sshKind === 'ssh' ? domTurns : await resolveIntentTurns(
                  conversationId, domTurns, env.ANTIGRAVITY_APP_DATA_DIR || join(resolvedHome, '.gemini', 'antigravity')
                );
                const forceRefresh = request.forceRefresh === true;
                const previousSuggestion = typeof request.previousSuggestion === 'string'
                  ? request.previousSuggestion.trim().slice(0, 120)
                  : '';
                const res = ctrl.signal.aborted ? { aborted: true } : await intentPredictor.predict({
                  conversationId,
                  turnId: typeof request.turnId === 'string' ? request.turnId : '',
                  turns,
                  forceRefresh,
                  ...(previousSuggestion ? { previousSuggestion } : {}),
                  language: typeof request.language === 'string' ? request.language : '',
                  aiConfig: {
                    provider: resolved.protocol,
                    providerId: resolved.providerId,
                    baseUrl: resolved.baseUrl,
                    model: resolved.model,
                    modelMeta: resolved.modelMeta,
                    reasoningEffort: cur.betaAiPredictEffort,
                    apiKey: resolved.apiKey
                  },
                  home: resolvedHome,
                  env,
                  signal: ctrl.signal
                });
                reply = {
                  ok: Boolean(res?.ok),
                  suggestion: typeof res?.suggestion === 'string' ? res.suggestion : '',
                  skipped: Boolean(res?.skipped),
                  ...(res?.cached ? { cached: true } : {}),
                  ...(res?.aborted ? { aborted: true } : {}),
                  ...(!res?.ok && res?.error ? { code: res.code, error: redactSecret(res.error, resolved.apiKey) } : {})
                };
              } finally {
                if (client.predictAborts.get(reqId) === ctrl) client.predictAborts.delete(reqId);
              }
            }
          }
        }
        else if (request.method === 'beta.abortPredict') {
          const reqId = typeof request.reqId === 'string' ? request.reqId.trim() : '';
          let aborted = false;
          if (reqId && client.predictAborts.has(reqId)) {
            const ctrl = client.predictAborts.get(reqId);
            client.predictAborts.delete(reqId);
            try { ctrl.abort(); } catch {}
            aborted = true;
          }
          reply = { ok: true, aborted };
        }
        else if (request.method === 'beta.enhancePrompt') {
          const cur = settings.get();
          if (cur.enabled !== true || cur.betaPromptEnhance !== true) {
            reply = { ok: false, enhanced: '', code: 'disabled', error: '提示词增强未启用' };
          } else {
            const reqId = typeof request.reqId === 'string' && request.reqId.trim() ? request.reqId.trim() : `en-${request.id}`;
            const aiModelRef = (cur.betaAiEnhanceModel || cur.betaAiModel || '').trim();
            const resolved = resolveModelConfig(aiModelRef);
            if (!resolved.ok) {
              reply = { ok: false, enhanced: '', code: resolved.code, error: resolved.error };
            } else {
              const prevCtrl = client.enhanceAborts.get(reqId);
              if (prevCtrl) { try { prevCtrl.abort(); } catch {} client.enhanceAborts.delete(reqId); }
              const ctrl = new AbortController();
              client.enhanceAborts.set(reqId, ctrl);
              let timedOut = false;
              const timeoutTimer = setTimeout(() => {
                timedOut = true;
                try { ctrl.abort(); } catch {}
              }, ENHANCE_TIMEOUT_MS);
              timeoutTimer.unref?.();
              try {
                let sshHost = '';
                let hostResolveFailed = false;
                if (!client.probeResolved && typeof client.probeHostFn === 'function') {
                  await client.probeHostFn(event.params.executionContextId).catch(() => undefined);
                }
                try {
                  sshHost = await resolveHost();
                } catch {
                  hostResolveFailed = true;
                }
                const liveCur = settings.get();
                if (ctrl.signal.aborted) {
                  reply = timedOut
                    ? { ok: false, enhanced: '', code: 'timeout', error: '提示词增强请求超时' }
                    : { ok: false, aborted: true, enhanced: '', error: 'Request aborted' };
                } else if (liveCur.enabled !== true || liveCur.betaPromptEnhance !== true) {
                  reply = { ok: false, enhanced: '', code: 'disabled', error: '提示词增强未启用' };
                } else {
                  const windowSshTitle = parseSshWindowTitle(target?.title || '');
                  const isRemoteSsh = Boolean(
                    isRemoteSshEnvironment() ||
                    sshHost ||
                    client.sshHost ||
                    client.sshKind === 'ssh' ||
                    windowSshTitle ||
                    request.isRemoteSsh === true
                  );
                  const remoteUnknown = Boolean(
                    hostResolveFailed ||
                    !client.probeResolved ||
                    (isNonLocalSshKind(client.sshKind) && !sshHost) ||
                    request.remoteUnknown === true
                  );
                  const allowContext = liveCur.betaPromptEnhance === true && liveCur.betaPromptEnhanceContext === true && request.includeContext !== false;
                  const allowHistory = allowContext && liveCur.betaPromptEnhanceHistory === true && request.includeHistory === true;
                  const canReadLocalWorkspace = allowContext && !isRemoteSsh && !remoteUnknown;
                  const draftText = typeof request.draft === 'string'
                    ? request.draft
                    : (typeof request.prompt === 'string' ? request.prompt : '');
                  const forwardedTurns = allowHistory && Array.isArray(request.turns) ? request.turns : [];
                  const res = await promptEnhancer.enhance({
                    draft: draftText,
                    prompt: draftText,
                    references: Array.isArray(request.references) ? request.references : [],
                    conversationId: typeof request.conversationId === 'string' ? request.conversationId : '',
                    workspaceUri: canReadLocalWorkspace && typeof request.workspaceUri === 'string' ? request.workspaceUri : '',
                    workspacePath: canReadLocalWorkspace && typeof request.workspacePath === 'string' ? request.workspacePath : '',
                    includeContext: allowContext,
                    includeWorkspaceContext: allowContext,
                    includeHistory: allowHistory,
                    includeGlobalRules: liveCur.betaPromptEnhanceGlobalRules === true,
                    customInstructions: typeof liveCur.betaPromptEnhanceInstructions === 'string' ? liveCur.betaPromptEnhanceInstructions : '',
                    turns: forwardedTurns,
                    recentTurns: forwardedTurns,
                    language: typeof request.language === 'string' && request.language.trim()
                      ? request.language.trim()
                      : (liveCur.language || DEFAULT_SETTINGS.language),
                    isRemoteSsh,
                    remoteUnknown,
                    aiConfig: {
                      provider: resolved.protocol,
                      protocol: resolved.protocol,
                      baseUrl: resolved.baseUrl,
                      model: resolved.model,
                      modelMeta: resolved.modelMeta,
                      reasoningEffort: cur.betaAiEnhanceEffort,
                      apiKey: resolved.apiKey
                    },
                    home: resolvedHome,
                    env,
                    platform,
                    signal: ctrl.signal
                  });
                  if (timedOut && (res?.aborted || ctrl.signal.aborted) && !res?.ok) {
                    reply = { ok: false, enhanced: '', code: 'timeout', error: '提示词增强请求超时' };
                  } else {
                    reply = {
                      ok: Boolean(res?.ok),
                      enhanced: typeof res?.enhanced === 'string' ? res.enhanced : '',
                      ...(res?.contextUsed && typeof res.contextUsed === 'object' ? { contextUsed: res.contextUsed } : {}),
                      ...(res?.contextMeta && typeof res.contextMeta === 'object' ? { contextMeta: res.contextMeta } : {}),
                      ...(res?.aborted ? { aborted: true } : {}),
                      ...(!res?.ok && res?.code ? { code: res.code } : {}),
                      ...(!res?.ok && res?.error ? { error: redactSecret(res.error, resolved.apiKey) } : {})
                    };
                  }
                }
              } catch (err) {
                if (timedOut) {
                  reply = { ok: false, enhanced: '', code: 'timeout', error: '提示词增强请求超时' };
                } else if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR' || ctrl.signal.aborted) {
                  reply = { ok: false, aborted: true, enhanced: '', error: 'Request aborted' };
                } else {
                  reply = {
                    ok: false,
                    enhanced: '',
                    code: err?.code || 'enhance-failed',
                    error: redactSecret(err?.message || '提示词增强失败', resolved.apiKey)
                  };
                }
              } finally {
                clearTimeout(timeoutTimer);
                if (client.enhanceAborts.get(reqId) === ctrl) client.enhanceAborts.delete(reqId);
              }
            }
          }
        }
        else if (request.method === 'beta.abortEnhance') {
          const reqId = typeof request.reqId === 'string' ? request.reqId.trim() : '';
          let aborted = false;
          if (reqId && client.enhanceAborts.has(reqId)) {
            const ctrl = client.enhanceAborts.get(reqId);
            client.enhanceAborts.delete(reqId);
            try { ctrl.abort(); } catch {}
            aborted = true;
          }
          reply = { ok: true, aborted };
        }
        else if (request.method === 'autoAllow.log') {
          const saved = appendAutoAllowLog(dataDir, request.entry);
          reply = { ok: Boolean(saved), entry: saved };
        }
        else if (request.method === 'autoAllow.history') {
          const limit = Number.isInteger(request.limit) && request.limit > 0 ? Math.min(request.limit, AUTO_ALLOW_LOG_MAX_ENTRIES) : 50;
          reply = { ok: true, items: readAutoAllowLog(dataDir, { limit }) };
        }
        else if (request.method === 'panels.ensureLoaded') {
          const panelsPath = join(dirname(scriptPath), 'native-panels.js');
          if (typeof cachedPanelsCode !== 'string') {
            cachedPanelsCode = readFileSync(panelsPath, 'utf8');
          }
          scheduleBootBundleIdleRelease();
          const panelsCode = cachedPanelsCode;
          const evalRes = await client.send('Runtime.evaluate', {
            expression: `if(typeof globalThis.__agyPanels!=='function'){\n${panelsCode}\n}\ntrue;`,
            contextId: event.params.executionContextId,
            returnByValue: true
          });
          if (evalRes?.exceptionDetails) {
            reply = { ok: false, error: evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || '加载面板模块失败' };
          } else {
            reply = { ok: true };
          }
        }
        else if (request.method === 'calendar.ensureLoaded') {
          const cur = settings.get();
          if (!cur.enabled) {
            reply = { ok: false, error: 'Powertools is disabled' };
          } else {
            const calendarPath = join(dirname(scriptPath), 'calendar-vendor.js');
            if (typeof cachedCalendarVendorCode !== 'string') {
              cachedCalendarVendorCode = readFileSync(calendarPath, 'utf8');
            }
            scheduleBootBundleIdleRelease();
            const calendarCode = cachedCalendarVendorCode;
            const evalRes = await client.send('Runtime.evaluate', {
              expression: `if(!globalThis.__agyLoadCalendar){\n${calendarCode}\n}\ntrue;`,
              contextId: event.params.executionContextId,
              returnByValue: true
            });
            if (evalRes?.exceptionDetails) {
              throw new Error(evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || '加载日历模块失败');
            }
            reply = { ok: true };
          }
        }
        else if (request.method === 'office.ensureLoaded') {
          const cur = settings.get();
          if (!cur.enabled || cur.officePreview !== true) {
            reply = { ok: false, error: 'Office preview is disabled' };
          } else if (await isClientRemoteOrUnknown(client, client.targetInfo || target, resolveHost, event.params.executionContextId) || request.isRemoteSsh === true || request.remoteUnknown === true) {
            reply = { ok: false, error: 'Office preview is not supported in remote SSH windows' };
          } else {
            const vendorPath = join(dirname(scriptPath), 'office-preview-vendor.js');
            const uiPath = join(dirname(scriptPath), 'native-office-preview.js');
            const vendorCode = readFileSync(vendorPath, 'utf8');
            const uiCode = readFileSync(uiPath, 'utf8');
            const evalRes = await client.send('Runtime.evaluate', {
              expression: `if(globalThis.__agyPowertools&&globalThis.__agyPowertools.settings?.enabled&&globalThis.__agyPowertools.settings?.officePreview===true){if(!globalThis.__agyLoadOfficeVendor){\n${vendorCode}\n}\nif(!globalThis.__agyOfficePreview){\n${uiCode}\n}\ntrue;}else{false;}`,
              contextId: event.params.executionContextId,
              returnByValue: true
            });
            if (evalRes?.exceptionDetails) {
              throw new Error(evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || '加载 Office 预览模块失败');
            }
            reply = evalRes?.result?.value === false
              ? { ok: false, error: 'Office preview is disabled' }
              : { ok: true };
          }
        }
        else if (OFFICE_PREVIEW_RPC_METHODS.includes(request.method)) {
          if (await isClientRemoteOrUnknown(client, client.targetInfo || target, resolveHost, event.params.executionContextId) || request.isRemoteSsh === true || request.remoteUnknown === true) {
            throw new Error('SSH 远端文件暂不支持内置 Office 预览');
          }
          reply = await handleOfficePreviewRpc(request);
        }
        else throw new Error('不支持的操作');
      } catch (error) { reply = { error: error.message, ...(error?.code ? { errorCode: String(error.code) } : {}) }; }
      let replySent = false;
      try {
        await sendHostReply(client, event.params.executionContextId, request.id, reply);
        replySent = true;
      } catch { /* Navigation invalidates the old context. */ }
      if (afterReply && replySent) setImmediate(afterReply);
    };
    if (stopped) return;
    await Promise.all([
      client.send('Runtime.addBinding', { name: '__agyPowertoolsHost' }),
      client.send('Runtime.addBinding', { name: PASTE_HOST_BINDING }),
      client.send('Page.enable')
    ]);
    if (stopped) return;
    const version = String(probe.ua || '').match(/Antigravity\/([0-9.]+)/)?.[1] || 'unknown';
    client.clientVersion = version === 'unknown' ? '' : version;
    const isRemoteTarget = Boolean(client.sshHost || client.sshKind === 'ssh');
    const fallbackFetch = (_origin, reqHeaders = {}) => fetchBundleFromPage(client, origin, reqHeaders, { chunked: true });
    client.declaredNames = await discover(origin, {
      version,
      fallbackFetch,
      ...(isRemoteTarget ? { cacheScope: 'ssh', preferFallback: true } : usingWslBridge ? { preferFallback: true } : {})
    });
    if (stopped) return;
    const curAttach = settings.get();
    const attachCss = customCssActive(curAttach) ? loadThemeCss(dataDir, curAttach.customCssTheme, { materialize: true }).css : '';
    const attachFxRates = readFxRates();
    const source = nativeSource(origin,client.declaredNames,{dataDir,settingsObj:curAttach,fxRate:attachFxRates.CNY,fxRates:attachFxRates,customCss:attachCss,customCssRevision,bundle:getBootBundle()});
    client.origin = origin;
    client.endpoint=target.webSocketDebuggerUrl;
    if (stopped) return;
    if (forceReload) {
      await client.send('Runtime.evaluate', { expression: 'try { globalThis.__agyCompatNotice?.dispose?.(); } catch {}; try { delete globalThis.__agyNativeBootPending; delete globalThis.__agyCompatibilityError; delete globalThis.__agyCompatibilityErrorVersion; delete globalThis.__agyCompatibilityErrorBundleHash; delete globalThis.__agyCompatibilityErrorCount; delete globalThis.__agyCompatibilityBlocked; globalThis.__agyPowertools?.dispose(); } catch {}' }).catch(() => {});
      if (stopped) return;
    }
    // Once promoted, stop() owns the socket until cleanup settles or times out.
    client.registration = client.send('Page.addScriptToEvaluateOnNewDocument', { source });
    client.evaluation = client.send('Runtime.evaluate', { expression: source });
    const [installed, result] = await Promise.all([client.registration, client.evaluation]);
    if (stopped) return;
    client.scriptId = installed.identifier;
    client.registration = client.evaluation = null;
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    status('已接入原生输入框');
  };
  const pollInternal = async () => {
    if (stopped || polling) return;
    polling = true;
    try {
      pollCodexWorkerCompletion();
      const port = Number(readFileSync(activePortFile, 'utf8').split('\n')[0]);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('调试端口不可用');
      const fetchJsonList = async (url, timeoutMs) => {
        try {
          const res = await fetch(url, { signal: stopFetchSignal(timeoutMs) });
          if (stopped) return null;
          if (res.ok === false) throw new Error(`调试接口返回异常 (${res.status})`);
          const data = await res.json();
          if (stopped) return null;
          return data;
        } catch (fetchErr) {
          if (stopped || !leakedEnvProxy.length) throw fetchErr;
          try {
            const data = await fetchLoopbackJsonDirect(url, stopFetchSignal(timeoutMs));
            if (stopped) return null;
            return data;
          } catch {
            throw fetchErr;
          }
        }
      };
      let targets;
      let directErr = null;
      if (!usingWslBridge) {
        try {
          targets = await fetchJsonList(`http://127.0.0.1:${port}/json/list`, wsl ? 1500 : 5000);
          if (stopped) return;
        } catch (err) {
          directErr = err;
          if (stopped) return;
          if (!wsl) throw err;
        }
      }
      if (!targets && wsl) {
        if (stopped) { await closeWslBridge(); return; }
        try {
          if (!wslBridge) {
            wslBridge = typeof createCdpBridge === 'function'
              ? createCdpBridge()
              : (await import('./wsl.mjs')).createWslCdpBridge();
          }
          if (stopped) { await closeWslBridge(); return; }
          const ep = await wslBridge.endpointFor(port);
          if (stopped) { await closeWslBridge(); return; }
          const rawTargets = await fetchJsonList(`http://${ep.host}:${ep.port}/json/list`, 5000);
          if (stopped) { await closeWslBridge(); return; }
          if (!Array.isArray(rawTargets)) throw new Error('调试接口返回格式异常');
          targets = wslBridge.rewriteTargets(rawTargets, port);
          if (stopped) { await closeWslBridge(); return; }
          usingWslBridge = true;
        } catch (bridgeErr) {
          if (stopped) { await closeWslBridge(); return; }
          usingWslBridge = false;
          throw directErr || bridgeErr;
        }
      }
      if (stopped) return;
      if (!Array.isArray(targets)) throw new Error('调试接口返回格式异常');
      debugPortReached = true;
      lastPollError = null;
      try { onDebugPortReady?.(); } catch {}
      const hubs = [];
      lastPageTargets = [];
      for (const target of targets) {
        const url = loopbackPageUrl(target);
        if (!url) continue;
        const matched = matchesHub(target, url) || clients.get(target.id)?.origin === url.origin;
        if (matched) hubs.push(target);
        lastPageTargets.push({ title: String(target.title || ''), matched });
      }
      let anyHealthyHub = false;
      let compatFailure = null;
      const compatBlockedClients = [];
      let hubError = null;
      for (const target of hubs) {
        if (stopped) return;
        let client = clients.get(target.id);
        try {
          if(client&&(client.origin!==new URL(target.url).origin||client.endpoint!==target.webSocketDebuggerUrl)){
            abortClientBetaRequests(client);
            client.socket.close();clients.delete(target.id);client=null;
          }
          if (!client) {
            await attach(target);
            if (stopped) return;
          } else {
            client.targetInfo = target;
            // A live CDP connection does not guarantee that its renderer survived.
            const result = await client.send('Runtime.evaluate', {
              expression: `location.origin===${JSON.stringify(client.origin)} ? ({restore:(!globalThis.__agyPowertools||globalThis.__agyPowertools.version!==${JSON.stringify(pluginVersion)}||globalThis.__agyPowertools.bundleHash!==${JSON.stringify(expectedBundleHash)}||(globalThis.__agyPowertools.status?.renderHealthy??globalThis.__agyPowertools.status?.healthy)===false) && !globalThis.__agyNativeBootPending && !globalThis.__agyPowertoolsPending && !(globalThis.__agyCompatibilityError && globalThis.__agyCompatibilityBlocked!==false && globalThis.__agyCompatibilityErrorVersion===${JSON.stringify(pluginVersion)} && globalThis.__agyCompatibilityErrorBundleHash===${JSON.stringify(expectedBundleHash)}) && document.readyState!=='loading',healthy:Boolean(globalThis.__agyPowertools?.version===${JSON.stringify(pluginVersion)} && globalThis.__agyPowertools?.bundleHash===${JSON.stringify(expectedBundleHash)} && (globalThis.__agyPowertools?.status?.renderHealthy??globalThis.__agyPowertools?.status?.healthy)===true),compatBlocked:Boolean(globalThis.__agyCompatibilityError && globalThis.__agyCompatibilityBlocked!==false && globalThis.__agyCompatibilityErrorVersion===${JSON.stringify(pluginVersion)} && globalThis.__agyCompatibilityErrorBundleHash===${JSON.stringify(expectedBundleHash)}),compatError:typeof globalThis.__agyCompatibilityError==='string' ? globalThis.__agyCompatibilityError : '',clientVersion:typeof navigator==='object' ? (String(navigator?.userAgent||'').match(/Antigravity\\/([0-9.]+)/)?.[1]||'') : '',compatNoticeActive:Boolean(globalThis.__agyCompatNotice && (globalThis.__agyCompatNotice.isMounted?.() || globalThis.__agyCompatNotice.isDismissed?.())),cssReady:typeof globalThis.__agyApplyCustomCss==='function',cssRev:globalThis.__agyCustomCssAppliedRev,cssActive:globalThis.__agyCustomCssAppliedActive,cssTheme:globalThis.__agyCustomCssAppliedTheme}) : null`,
              returnByValue: true
            });
            if (stopped) return;
            const v = result.result?.value;
            const cur = settings.get();
            client.steadyHealthy = Boolean(v?.healthy);
            if (v?.healthy) anyHealthyHub = true;
            if (v?.healthy || !v?.compatBlocked) {
              client.compatBlockedInfo = null;
            }
            if (v?.healthy || cur.enabled === false) {
              client.lastCompatNoticeSignature = '';
              client.compatNoticeInstalled = false;
              if (v?.compatNoticeActive) {
                try { await client.send('Runtime.evaluate', { expression: disposeCompatNoticeExpression(client.origin ? { origin: client.origin } : {}) }); } catch {}
                if (stopped) return;
              }
            }
            if (v?.compatBlocked) {
              const compatInfo = {
                error: sanitizeCompatError(String(v.compatError || '')),
                clientVersion: sanitizeCompatClientVersion(String(v.clientVersion || client.clientVersion || ''))
              };
              if (!v?.healthy) {
                client.compatBlockedInfo = compatInfo;
                if (cur.enabled !== false) {
                  compatBlockedClients.push({ client, compatNoticeActive: Boolean(v.compatNoticeActive) });
                }
              }
            }
            if (v?.compatBlocked && !compatFailure) {
              compatFailure = {
                error: sanitizeCompatError(String(v.compatError || '')),
                clientVersion: sanitizeCompatClientVersion(String(v.clientVersion || client.clientVersion || '')),
                targetId: target.id
              };
            }
            const active = customCssActive(cur);
            const resolvedTheme = resolveCustomCssTheme(dataDir, cur.customCssTheme);
            if (v?.restore) {
              const restoredCss = active ? loadThemeCss(dataDir, resolvedTheme.id, { materialize: true }).css : '';
              const restoreFxRates = readFxRates();
              const restored = await client.send('Runtime.evaluate', { expression: nativeSource(client.origin,client.declaredNames,{dataDir,settingsObj:cur,fxRate:restoreFxRates.CNY,fxRates:restoreFxRates,customCss:restoredCss,customCssRevision,bundle:getBootBundle()}), returnByValue: true });
              if (stopped) return;
              if (restored.exceptionDetails) throw new Error(restored.exceptionDetails.text);
              if (restored.result?.value === true) status('已恢复原生输入框控件');
            } else if (v?.cssReady && (v.cssRev !== customCssRevision || v.cssActive !== active || (typeof v.cssTheme === 'string' && v.cssTheme !== resolvedTheme.id))) {
              const catchupCss = active ? loadThemeCss(dataDir, resolvedTheme.id, { materialize: true }).css : '';
              await client.send('Runtime.evaluate', { expression: customCssExpression(catchupCss, active, customCssRevision, resolvedTheme.id) });
              if (stopped) return;
            }
          }
        } catch (error) {
          abortClientBetaRequests(clients.get(target.id));
          clients.get(target.id)?.socket.close();
          clients.delete(target.id);
          if (stopped) return;
          const sanitized = sanitizePollError(error);
          if (!hubError) hubError = sanitized || 'unknown error';
          status(sanitized || error.message);
        }
      }
      if (stopped) return;
      if (hubError) lastPollError = hubError;
      if (hubs.length > 0 && !anyHealthyHub && compatFailure) {
        const compatKey = `${compatFailure.clientVersion}|${compatFailure.error}`;
        if (compatKey !== lastLoggedCompatKey) {
          lastLoggedCompatKey = compatKey;
          const clientLabel = compatFailure.clientVersion ? ` (Antigravity ${compatFailure.clientVersion})` : '';
          status(`界面兼容失败${clientLabel}: ${compatFailure.error}`);
        }
        try { onCompatibilityError?.(compatFailure); } catch {}
      } else if (anyHealthyHub) {
        if (lastLoggedCompatKey) lastLoggedCompatKey = '';
        try { onCompatibilityRecovered?.(); } catch {}
      }
      const noticeSettings = settings.get();
      if (compatBlockedClients.length > 0 && noticeSettings.enabled !== false) {
        let noticeUpdateState = null;
        try { noticeUpdateState = await getUpdateStatus(resolvedHome, pluginVersion); } catch {}
        if (stopped) return;
        const noticeChannel = compatNoticeChannel(noticeSettings);
        const noticeSnapshot = updateChecks.snapshot(pluginVersion, noticeChannel);
        for (const entry of compatBlockedClients) {
          if (stopped) return;
          const payload = buildCompatNoticePayload(entry.client, noticeSettings, noticeSnapshot, noticeUpdateState);
          const signature = compatNoticeSignature(payload);
          if (entry.compatNoticeActive && entry.client.lastCompatNoticeSignature === signature) continue;
          if (!entry.compatNoticeActive) entry.client.compatNoticeInstalled = false;
          try {
            await syncCompatNoticeOnClient(entry.client, payload);
            entry.client.lastCompatNoticeSignature = signature;
          } catch { /* Retry on the next poll. */ }
        }
      }
      const ids = new Set(hubs.map(t => t.id));
      for (const [id, client] of clients) if (!ids.has(id)) { abortClientBetaRequests(client); client.socket.close(); clients.delete(id); }
      const swarms = targets.filter(isSwarmTarget);
      for (const target of swarms) {
        if (stopped) return;
        let swarmClient = swarmClients.get(target.id);
        try {
          if (swarmClient && (swarmClient.url !== target.url || swarmClient.endpoint !== target.webSocketDebuggerUrl)) {
            swarmClient.socket.close(); swarmClients.delete(target.id); swarmClient = null;
          }
          if (!swarmClient) {
            await attachSwarm(target);
            if (stopped) return;
          } else {
            const cur = settings.get();
            const wantLang = resolveHostUiLanguage(cur);
            const check = await swarmClient.send('Runtime.evaluate', {
              expression: `(() => {const style=document.getElementById('agy-powertools-custom-css');const active=globalThis.__agyCustomCssAppliedActive;const theme=globalThis.__agyCustomCssAppliedTheme||'default';const hasCss=Boolean(globalThis.__agyCustomCss);return {ready:Boolean(globalThis.__agyLocalization),lang:globalThis.__agyLocalization?.language||'',cssRev:globalThis.__agyCustomCssAppliedRev,cssActive:active,cssTheme:theme,cssStyleOk:active&&hasCss?Boolean(style&&style.parentNode===document.head&&!style.nextSibling):!style};})()`,
              returnByValue: true
            });
            if (stopped) return;
            const v = check?.result?.value;
            const active = customCssActive(cur);
            const resolvedTheme = resolveCustomCssTheme(dataDir, cur.customCssTheme);
            if (!v?.ready) {
              const swarmCss = active ? loadThemeCss(dataDir, resolvedTheme.id, { materialize: true }).css : '';
              await swarmClient.send('Runtime.evaluate', { expression: swarmI18nSource(cur, { dataDir, customCss: swarmCss, customCssRevision }) });
              if (stopped) return;
            } else {
              let expression = v.lang !== wantLang ? `globalThis.__agyLocalePack=${JSON.stringify(getLocalePack(wantLang))};globalThis.__agyCustomI18n=${JSON.stringify(loadCustomI18n(dataDir,wantLang))};globalThis.__agyLocalization?.apply(${JSON.stringify(wantLang)},false);` : '';
              if (v.cssRev !== customCssRevision || v.cssActive !== active || (typeof v.cssTheme === 'string' && v.cssTheme !== resolvedTheme.id) || !v.cssStyleOk) {
                const swarmCss = active ? loadThemeCss(dataDir, resolvedTheme.id, { materialize: true }).css : '';
                expression += customCssExpression(swarmCss, active, customCssRevision, resolvedTheme.id);
              }
              if (expression) await swarmClient.send('Runtime.evaluate', { expression });
              if (stopped) return;
            }
          }
        } catch {
          swarmClients.get(target.id)?.socket.close();
          swarmClients.delete(target.id);
          if (stopped) return;
        }
      }
      if (stopped) return;
      const swarmIds = new Set(swarms.map(t => t.id));
      for (const [id, swarmClient] of swarmClients) if (!swarmIds.has(id)) { swarmClient.socket.close(); swarmClients.delete(id); }
      if (stopped) return;
      const nextCustomStamp = statStamp(customI18nPath);
      if (nextCustomStamp !== customI18nStamp) {
        customI18nStamp = nextCustomStamp;
        const curSettings = settings.get();
        const freshCustom = loadCustomI18n(dataDir, curSettings.language);
        const swarmLang = resolveHostUiLanguage(curSettings);
        const freshSwarmCustom = swarmLang === curSettings.language ? freshCustom : loadCustomI18n(dataDir, swarmLang);
        const hubExpr = `globalThis.__agyCustomI18n=${JSON.stringify(freshCustom)};globalThis.__agyLocalization?.rescan?.();`;
        const swarmExpr = `globalThis.__agyCustomI18n=${JSON.stringify(freshSwarmCustom)};globalThis.__agyLocalization?.rescan?.();`;
        for (const c of clients.values()) {
          void c.send('Runtime.evaluate', { expression: hubExpr }).catch(() => {});
        }
        const swarmCss = customCssActive(curSettings)
          ? loadThemeCss(dataDir, resolveCustomCssTheme(dataDir, curSettings.customCssTheme).id, { materialize: true }).css
          : '';
        for (const sc of swarmClients.values()) {
          void sc.send('Runtime.evaluate', { expression: swarmExpr }).catch(() => {});
          void updateSwarmNewDocumentScript(sc, curSettings, swarmCss);
        }
      }
      const curCssSettings = settings.get();
      if (customCssActive(curCssSettings)) {
        const resolvedTheme = resolveCustomCssTheme(dataDir, curCssSettings.customCssTheme);
        const nextCssStamp = themeCssFileStamp(dataDir, resolvedTheme.id);
        if (nextCssStamp !== customCssStamp) {
          customCssStamp = nextCssStamp;
          customCssRevision += 1;
          const loaded = loadThemeCss(dataDir, resolvedTheme.id, { materialize: true });
          customCssStamp = themeCssFileStamp(dataDir, loaded.themeId);
          broadcastCustomCss(loaded.css, { settingsObj: curCssSettings, revision: customCssRevision, themeId: loaded.themeId });
        }
      }
      if (!hubs.length) status('等待 Antigravity 窗口');
    } catch (error) {
      if (stopped) return;
      const pollError = sanitizePollError(error);
      lastPollError = pollError || 'unknown error';
      status(pollError ? `等待 Antigravity 本地调试接口 (${pollError})` : '等待 Antigravity 本地调试接口');
      if (!debugPortReached && !clients.size && !isTransientTimeoutError(error)) {
        try { onMissingDebugPort?.(); } catch {}
      }
    }
    finally { polling = false; }
  };
  const poll = () => {
    if (stopped || polling) return Promise.resolve();
    const promise = pollInternal().finally(() => { if (activePoll === promise) activePoll = null; });
    activePoll = promise;
    return promise;
  };
  // An older update worker can still deploy a full bundle with a legacy receipt.
  // Retry after it releases the maintenance lock, without holding up sidecar startup.
  const pollAndMigrateComponents = () => {
    if (!optionalComponentsMigrated) {
      void updateComponentSettings(() => settings.get(), { legacyOnly: true })
        .then(() => { optionalComponentsMigrated = true; }, () => {});
    }
    return poll();
  };
  let pollTimer = null;
  let pendingWakeDelayMs = null;
  const nextPollDelayMs = () => {
    if (clients.size > 0 && optionalComponentsMigrated && !lastPollError && !customCssActive(settings.get())) {
      let allSteady = true;
      for (const c of clients.values()) {
        if (!c.steadyHealthy) { allSteady = false; break; }
      }
      if (allSteady) return 12000;
    }
    return 4000;
  };
  const scheduleNextPoll = (ms = nextPollDelayMs()) => {
    if (stopped) return;
    const delay = pendingWakeDelayMs != null ? Math.min(ms, pendingWakeDelayMs) : ms;
    pendingWakeDelayMs = null;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(() => {
      pollTimer = null;
      void pollAndMigrateComponents().finally(() => scheduleNextPoll());
    }, delay);
  };
  const wakePollSoon = (ms = 4000) => {
    if (stopped) return;
    if (polling) {
      pendingWakeDelayMs = pendingWakeDelayMs == null ? ms : Math.min(pendingWakeDelayMs, ms);
      return;
    }
    scheduleNextPoll(ms);
  };
  const initialPoll = pollAndMigrateComponents().finally(() => scheduleNextPoll());
  const stop = async ({purge=false}={}) => {
    stopped = true;
    pendingWakeDelayMs = null;
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    if (dashboardResponseIdleTimer) { clearTimeout(dashboardResponseIdleTimer); dashboardResponseIdleTimer = null; }
    dashboardResponses.clear();
    if (sessionSnapshotIdleTimer) { clearTimeout(sessionSnapshotIdleTimer); sessionSnapshotIdleTimer = null; }
    sessionFileSnapshots.clear();
    remoteTrajectorySnapshots.clear();
    localStateCache.clear();
    subagentStatsCache.clear();
    if (bootBundleIdleTimer) { clearTimeout(bootBundleIdleTimer); bootBundleIdleTimer = null; }
    cachedBootBundle = null;
    cachedPanelsCode = null;
    cachedCalendarVendorCode = null;
    try { stopController.abort(); } catch {}
    for (const client of pendingProbes) closeClientSocket(client);
    titleRenamer.stop();
    for (const client of clients.values()) abortClientBetaRequests(client);
    try { thinkingTranslator.flushCache?.(); } catch {}
    try { quota.flush?.(); } catch {}
    for (const tracker of sshQuotaTrackers.values()) { try { tracker.flush?.(); } catch {} }
    const settleCleanup = (sends, timeoutMs = 2000) => {
      if (!sends.length) return Promise.resolve();
      let cleanupTimer;
      return Promise.race([
        Promise.allSettled(sends),
        new Promise(resolve => { cleanupTimer = setTimeout(resolve, timeoutMs); cleanupTimer.unref?.(); })
      ]).finally(() => clearTimeout(cleanupTimer));
    };
    const removeScript = async client => {
      try {
        const identifier = client.scriptId || (await client.registration)?.identifier;
        if (typeof identifier === 'string' && identifier.trim()) {
          await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
        }
      } catch {}
    };
    const disposePage = async (client, swarm = false) => {
      // Reserve time for dispose even if evaluation or navigation never replies.
      if (client.evaluation) await settleCleanup([client.evaluation], 500);
      if (purge && !swarm) {
        try {
          await settleCleanup([client.send('Runtime.evaluate',{expression:`(async()=>{if(location.pathname==='/powertools')await globalThis.__agyNativeAdapter?.router()?.navigate({to:'/customizations'});localStorage.removeItem('agy-powertools-language');})()`,awaitPromise:true})], 500);
        } catch {}
      }
      if (!swarm && (client.compatBlockedInfo || client.lastCompatNoticeSignature || client.compatNoticeInstalled)) {
        client.compatBlockedInfo = null;
        client.lastCompatNoticeSignature = '';
        client.compatNoticeInstalled = false;
        try { await settleCleanup([client.send('Runtime.evaluate', { expression: disposeCompatNoticeExpression(client.origin ? { origin: client.origin } : {}) })], 500); } catch {}
      }
      const expression = swarm
        ? "globalThis.__agyApplyCustomCss?.('',false);globalThis.__agyLocalization?.dispose()"
        : 'globalThis.__agyPowertools?.dispose()';
      try { await client.send('Runtime.evaluate', { expression }); } catch {}
    };
    const cleanupTracked = async () => {
      const currentClients = [...clients.values()];
      const currentSwarms = [...swarmClients.values()];
      clients.clear();
      swarmClients.clear();
      await settleCleanup([
        // Registration can finish after page execution. Neither should block the other.
        ...currentClients.flatMap(client => [removeScript(client), disposePage(client)]),
        ...currentSwarms.flatMap(client => [removeScript(client), disposePage(client, true)])
      ]);
      for (const client of currentClients) closeClientSocket(client);
      for (const swarmClient of currentSwarms) closeClientSocket(swarmClient);
    };
    await cleanupTracked();
    if (activePoll) {
      let pollTimer;
      try {
        await Promise.race([
          activePoll.catch(() => {}),
          new Promise(resolve => { pollTimer = setTimeout(resolve, 1000); pollTimer.unref?.(); })
        ]);
      } finally {
        clearTimeout(pollTimer);
      }
    }
    await cleanupTracked();
    await closeWslBridge();
    await remote?.close?.();
  };
  stop.fork = async (conversationId, stepIndex = -1) => {
    for (const client of clients.values()) {
      const result = await client.send('Runtime.evaluate', {
        expression: `globalThis.__agyNativeAdapter.fork(${JSON.stringify(conversationId)},${JSON.stringify(stepIndex)})`,
        awaitPromise: true, returnByValue: true
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    }
    throw new Error('请先打开 Antigravity 会话窗口');
  };
  stop.purgeTranslateCache = () => { try { thinkingTranslator.purgeCache(); } catch {} };
  stop.syncTitleRenamer = () => { titleRenamer.sync(); };
  stop.syncCompatNotice = async ({ force = false } = {}) => {
    if (stopped) return;
    const tracked = [...clients.values()].filter(client => client.compatBlockedInfo);
    if (!tracked.length) return;
    const cur = settings.get();
    if (cur.enabled === false) {
      for (const client of tracked) {
        client.lastCompatNoticeSignature = '';
        client.compatNoticeInstalled = false;
        try { await client.send('Runtime.evaluate', { expression: disposeCompatNoticeExpression(client.origin ? { origin: client.origin } : {}) }); } catch {}
      }
      return;
    }
    let noticeUpdateState = null;
    try { noticeUpdateState = await getUpdateStatus(resolvedHome, pluginVersion); } catch {}
    if (stopped) return;
    const latest = settings.get();
    if (latest.enabled === false) {
      for (const client of tracked) {
        client.lastCompatNoticeSignature = '';
        client.compatNoticeInstalled = false;
        try { await client.send('Runtime.evaluate', { expression: disposeCompatNoticeExpression(client.origin ? { origin: client.origin } : {}) }); } catch {}
      }
      return;
    }
    const noticeChannel = compatNoticeChannel(latest);
    const noticeSnapshot = updateChecks.snapshot(pluginVersion, noticeChannel);
    for (const client of [...clients.values()]) {
      if (stopped) return;
      if (!client.compatBlockedInfo) continue;
      const payload = buildCompatNoticePayload(client, latest, noticeSnapshot, noticeUpdateState);
      const signature = compatNoticeSignature(payload);
      if (!force && client.lastCompatNoticeSignature === signature) continue;
      try {
        await syncCompatNoticeOnClient(client, payload);
        client.lastCompatNoticeSignature = signature;
      } catch {}
    }
  };
  stop.pollTitleRenamer = () => titleRenamer.pollOnce();
  stop.disposeOfficePreview = () => { disposeOfficeOnAllClients(); };
  stop.getAllowedWorkspaceRoots = async () => {
    if (isRemoteSshEnvironment()) return [];
    if (typeof getAllowedWorkspaceRootsOverride === 'function') {
      const custom = await getAllowedWorkspaceRootsOverride({ clients });
      return Array.isArray(custom) ? custom : [];
    }
    try { await initialPoll; } catch {}
    const roots = new Set();
    for (const [targetId, client] of clients.entries()) {
      const clientRoots = await resolveClientWorkspaceRoots(client, client.targetInfo || { id: targetId, title: '' }, client.resolveHostFn);
      for (const r of clientRoots) roots.add(r);
    }
    return [...roots];
  };
  stop.ready=initialPoll;
  stop.check=poll;
  stop.health=async()=>{
    await initialPoll;
    let compatibilityError='',clientVersion='',anyHealthy=false;
    const windows=[];
    for(const client of clients.values()){
      try{
        const result=await client.send('Runtime.evaluate',{
          expression:`({version:globalThis.__agyPowertools?.version,bundleHash:globalThis.__agyPowertools?.bundleHash||'',healthy:globalThis.__agyPowertools?.status?.healthy,mounted:globalThis.__agyPowertools?.status?.mounted,conversationId:globalThis.__agyPowertools?.status?.conversationId||'',compatibilityError:globalThis.__agyCompatibilityError||'',scopeHookFailure:globalThis.__agyPowertools?.status?.scopeHookFailure,clientVersion:navigator.userAgent.match(/Antigravity\\/([0-9.]+)/)?.[1]||''})`,
          returnByValue:true
        });
        const v=result.result?.value;
        if(v?.clientVersion&&!clientVersion)clientVersion=String(v.clientVersion);
        const winHealthy=Boolean(v?.version===pluginVersion&&v?.bundleHash===expectedBundleHash&&v?.healthy);
        if(winHealthy)anyHealthy=true;
        else if(v?.compatibilityError&&!compatibilityError)compatibilityError=String(v.compatibilityError);
        windows.push({
          sshHost:client.sshHost||null,
          healthy:winHealthy,
          bundleHash:String(v?.bundleHash||''),
          mounted:Number(v?.mounted)||0,
          conversationId:String(v?.conversationId||''),
          ...(v?.scopeHookFailure ? {scopeHookFailure:v.scopeHookFailure} : {})
        });
      }catch{}
    }
    return{healthy:anyHealthy,bundleHash:expectedBundleHash,compatibilityError:anyHealthy?'':compatibilityError,clientVersion,connected:clients.size>0,debugPortReached,lastPollError,windows,pageTargets:lastPageTargets};
  };
  return stop;
}
