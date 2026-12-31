import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { decodeCompactRows } from './dashboard.mjs';
import { antigravityUserDataDir } from './paths.mjs';

const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const PROTOCOL_PREFIX = '__AGY_PT__:';
export const MAX_STDOUT_BUFFER_BYTES = 32 * 1024 * 1024;
export const MAX_DECOMPRESSED_DASHBOARD_BYTES = 128 * 1024 * 1024;
const WORKER_FILES = [
  './atomic-fs.mjs',
  './protobuf.mjs',
  './database.mjs',
  './context.mjs',
  './progress.mjs',
  './dashboard.mjs',
  './ssh-account.mjs',
  './acp-discovery.mjs',
  './analytics-store.mjs',
  './analytics.mjs',
  './sensitive-text.mjs',
  './remote-trajectory.mjs',
  './session-parser.mjs'
];
const REMOTE_LOADER_JS =
  'const z=require("node:zlib");let b="";process.stdin.setEncoding("utf8");' +
  'function f(){const i=b.indexOf("\\n");if(i<0)return;process.stdin.removeListener("data",d);process.stdin.pause();' +
  'const l=b.slice(0,i).trim();globalThis.__agyBootRest=b.slice(i+1);b="";' +
  'try{const c=z.gunzipSync(Buffer.from(l,"base64")).toString("utf8");new Function("require",c)(require);}' +
  'catch(e){process.stdout.write("\\n__AGY_PT__:"+JSON.stringify({type:"error",code:"BOOT_FAILED",message:String(e&&e.message||e)})+"\\n");process.exit(1);}}' +
  'function d(c){b+=c;f();}' +
  'process.stdin.on("data",d);process.stdin.on("end",()=>{if(!globalThis.__agyBootRest&&b.indexOf("\\n")<0)process.exit(0);});' +
  'process.stdin.resume();process.stdout.write("\\n__AGY_PT__:{\\"type\\":\\"boot\\"}\\n");';

let cachedWorkerCode = '';

export function validateSshDestination(host) {
  if (typeof host !== 'string') throw new Error('无效的 SSH 主机标识');
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 255 || trimmed.startsWith('-') || /[\x00-\x20\x7f`'"\\;$|&<>]/.test(trimmed)) {
    throw new Error('无效的 SSH 主机标识');
  }
  return trimmed;
}

export function parseSshWindowTitle(title = '') {
  const clean = String(title || '').replace(/^\(\d+\)\s+/, '').trim();
  const match = clean.match(/\((?:SSH|ssh):\s*([^)]+)\)\s*$/) || clean.match(/\[(?:SSH|ssh):\s*([^\]]+)\]\s*$/);
  if (!match) return '';
  try {
    return validateSshDestination(match[1]);
  } catch {
    return '';
  }
}

function isValidConfigFile(filePath) {
  if (typeof filePath !== 'string') return '';
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.startsWith('-') || /[\x00-\x1f\x7f]/.test(trimmed) || !isAbsolute(trimmed)) return '';
  return existsSync(trimmed) ? trimmed : '';
}

export function resolveSshWindowConfig(host, { userDataDir = antigravityUserDataDir(), liveWindow = false } = {}) {
  const validHost = validateSshDestination(host?.host ?? host);
  const connection = file => {
    if (file == null || file === '') return { host: validHost, configFile: '' };
    const configFile = isValidConfigFile(file);
    if (!configFile) throw new Error('SSH 配置文件无效或已移除');
    return { host: validHost, configFile };
  };
  if (typeof host === 'object') return connection(host.configFile);
  const configs = new Set();
  const collect = entries => {
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (typeof entry?.host === 'string' && entry.host.trim() === validHost) configs.add(entry.configFile ?? '');
    }
  };
  try {
    const winState = JSON.parse(readFileSync(join(userDataDir, 'ssh_windows.json'), 'utf8'));
    collect(winState?.windows);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw new Error('无法读取 SSH 窗口配置');
  }
  if (liveWindow && !configs.size) throw new Error('尚未确认当前 SSH 窗口使用的配置，请稍候重试');
  try {
    const storage = JSON.parse(readFileSync(join(userDataDir, 'app_storage.json'), 'utf8'));
    const rawRecent = storage?.['ssh.recentConnections'];
    const recent = typeof rawRecent === 'string' ? JSON.parse(rawRecent) : rawRecent;
    collect(recent);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw new Error('无法读取 SSH 连接配置');
  }
  if (configs.size > 1) throw new Error('多个 SSH 配置使用相同主机别名，请为这些连接设置不同的别名');
  return connection([...configs][0]);
}

export function discoverKnownSshHosts({ userDataDir = antigravityUserDataDir(), home = homedir(), maxHosts = 12 } = {}) {
  const seen = new Set();
  const hosts = [];
  const add = raw => {
    if (hosts.length >= maxHosts || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || /[*?!]/.test(trimmed)) return;
    try {
      const valid = validateSshDestination(trimmed);
      if (!seen.has(valid)) {
        seen.add(valid);
        hosts.push(valid);
      }
    } catch { /* Ignore invalid SSH host entry. */ }
  };

  try {
    const winState = JSON.parse(readFileSync(join(userDataDir, 'ssh_windows.json'), 'utf8'));
    for (const entry of Array.isArray(winState?.windows) ? winState.windows : []) add(entry?.host);
  } catch { /* Optional ssh_windows.json metadata. */ }

  try {
    const storage = JSON.parse(readFileSync(join(userDataDir, 'app_storage.json'), 'utf8'));
    const rawRecent = storage?.['ssh.recentConnections'];
    const recent = typeof rawRecent === 'string' ? JSON.parse(rawRecent) : rawRecent;
    for (const entry of Array.isArray(recent) ? recent : []) add(entry?.host);
  } catch { /* Optional app_storage.json metadata. */ }

  try {
    const sshCfgPath = join(home, '.ssh', 'config');
    const st = statSync(sshCfgPath);
    if (st.isFile() && st.size > 0 && st.size <= 256 * 1024) {
      const lines = readFileSync(sshCfgPath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const stripped = line.replace(/#.*$/, '');
        const match = stripped.match(/^\s*Host\s+(.+)$/i);
        if (!match) continue;
        for (const token of match[1].trim().split(/\s+/)) add(token);
      }
    }
  } catch { /* Optional ~/.ssh/config file. */ }

  return hosts;
}

const COLON_LINE_SUFFIX_RE = /(?::|%3a)(\d+)(?:(?::|%3a)(\d+))?(?:-(\d+)(?:(?::|%3a)(\d+))?)?$/i;

function splitTrailingColonLineSuffix(uriWithoutFragment) {
  const queryIdx = uriWithoutFragment.indexOf('?');
  const pathPart = queryIdx >= 0 ? uriWithoutFragment.slice(0, queryIdx) : uriWithoutFragment;
  const queryPart = queryIdx >= 0 ? uriWithoutFragment.slice(queryIdx) : '';
  const slashIdx = Math.max(pathPart.lastIndexOf('/'), pathPart.lastIndexOf('\\'));
  const dirPart = slashIdx >= 0 ? pathPart.slice(0, slashIdx + 1) : '';
  const basePart = slashIdx >= 0 ? pathPart.slice(slashIdx + 1) : pathPart;
  const match = basePart.match(COLON_LINE_SUFFIX_RE);
  if (!match || match.index <= 0) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  const line = Number(match[1]);
  const col = match[2] !== undefined ? Number(match[2]) : null;
  const endLine = match[3] !== undefined ? Number(match[3]) : null;
  const endCol = match[4] !== undefined ? Number(match[4]) : null;
  if (!(Number.isInteger(line) && line > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (col !== null && !(Number.isInteger(col) && col > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (endLine !== null && !(Number.isInteger(endLine) && endLine > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  if (endCol !== null && !(Number.isInteger(endCol) && endCol > 0)) {
    return { uri: uriWithoutFragment, line: null, column: null };
  }
  const strippedBase = basePart.slice(0, match.index);
  return {
    uri: `${dirPart}${strippedBase}${queryPart}`,
    line,
    column: col
  };
}

function normalizeRemoteFileUri(uri) {
  let s = String(uri || '').trim();
  let hasHashLineAnchor = false;
  const hashIdx = s.indexOf('#');
  if (hashIdx >= 0) {
    const before = s.slice(0, hashIdx);
    const rawFrag = s.slice(hashIdx + 1);
    const decodedFragSep = rawFrag.replace(/%2f/gi, '/').replace(/%5c/gi, '/');
    let decodedForAnchor = rawFrag;
    try { decodedForAnchor = decodeURIComponent(rawFrag); } catch { /* Keep raw fragment. */ }
    const lineAnchorExactRe = /^(?:L\d+(?:(?:C|:)\d+)?(?:-L?\d+(?:(?:C|:)\d+)?)?|\d+(?:-\d+)?)$/i;
    const isLineAnchor = lineAnchorExactRe.test(decodedFragSep) || lineAnchorExactRe.test(decodedForAnchor);
    const beforeWithoutColon = splitTrailingColonLineSuffix(before).uri;
    const isDocHeading = /\.(?:md|markdown|html?|rst|adoc|pdf)$/i.test(beforeWithoutColon) && /^[^/\\#?.]+$/.test(decodedFragSep);
    if (isLineAnchor) {
      hasHashLineAnchor = true;
      s = before;
    } else if (isDocHeading) {
      s = before;
    } else {
      const lineAnchorRe = /(?:#|%23)(?:L\d+(?:(?:C|:|%3a)\d+)?(?:-L?\d+(?:(?:C|:|%3a)\d+)?)?|\d+(?:-\d+)?)$/i;
      const docHeadingRe = /(\.(?:md|markdown|html?|rst|adoc|pdf)(?:(?::|%3a)\d+(?:(?::|%3a)\d+)?(?:-\d+(?:(?::|%3a)\d+)?)?)?)(?:#|%23)[^/\\#?.]+$/i;
      let tail = decodedFragSep;
      if (lineAnchorRe.test(tail)) {
        hasHashLineAnchor = true;
        tail = tail.replace(lineAnchorRe, '');
      } else if (docHeadingRe.test(tail)) {
        tail = tail.replace(docHeadingRe, '$1');
      }
      s = `${before}%23${tail.replaceAll('#', '%23')}`;
    }
  }
  return hasHashLineAnchor ? s : splitTrailingColonLineSuffix(s).uri;
}

export function resolveRemotePosixPath(uri) {
  if (typeof uri !== 'string' || !uri.trim()) throw new Error('文件路径无效');
  let parsed;
  try {
    parsed = new URL(normalizeRemoteFileUri(uri));
  } catch {
    throw new Error('文件路径格式无效');
  }
  if (parsed.protocol !== 'file:') throw new Error('仅支持文件链接');
  if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') throw new Error('仅支持当前主机文件路径');
  parsed.hash = '';
  parsed.search = '';
  let decoded;
  try {
    decoded = decodeURIComponent(parsed.pathname || '');
  } catch {
    throw new Error('文件路径编码无效');
  }
  if (!decoded.startsWith('/') || decoded.includes('\0')) throw new Error('远端文件路径无效');
  return decoded;
}

function transformEsmToCjsFactory(source) {
  let code = String(source || '');
  code = code.replace(/\bimport\.meta(?:\?\.|\.)url\b/g, '""');
  code = code.replace(/^\s*import\s*\{([^}]+)\}\s*from\s*(['"][^'"]+['"])\s*;?/gm, (_, specifiers, mod) => {
    const mapped = specifiers.split(',').map(part => {
      const m = part.trim().match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      return m ? (m[2] ? `${m[1]}: ${m[2]}` : m[1]) : part.trim();
    }).filter(Boolean).join(', ');
    return `const { ${mapped} } = __req(${mod});`;
  });
  code = code.replace(/^\s*import\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\s*(['"][^'"]+['"])\s*;?/gm,
    'const $1 = __req($2);');
  code = code.replace(/^\s*import\s+([A-Za-z_$][\w$]*)\s+from\s*(['"][^'"]+['"])\s*;?/gm,
    'const $1 = __req($2).default ?? __req($2);');
  code = code.replace(/^\s*export\s+(async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm,
    'exports.$2 = $2; $1function $2(');
  code = code.replace(/^\s*export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm,
    '$1 $2 = exports.$2 =');
  code = code.replace(/^\s*export\s*\{([^}]+)\}\s*;?/gm, (_, specifiers) => {
    return specifiers.split(',').map(part => {
      const m = part.trim().match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      return m ? `exports.${m[2] || m[1]} = ${m[1]};` : '';
    }).filter(Boolean).join(' ');
  });
  return `((exports, __req) => {\n${code}\n})`;
}

export function buildRemoteWorkerCode() {
  if (cachedWorkerCode) return cachedWorkerCode;
  const entries = WORKER_FILES.map(spec => {
    const filePath = join(LIB_DIR, spec.slice(2));
    const source = readFileSync(filePath, 'utf8');
    return `${JSON.stringify(spec)}: ${transformEsmToCjsFactory(source)}`;
  });

  cachedWorkerCode = `'use strict';
const __factories = {
${entries.join(',\n')}
};
const __loaded = Object.create(null);
function __req(spec) {
  if (spec.startsWith('./')) {
    if (!__loaded[spec]) {
      if (!__factories[spec]) throw new Error('Unknown worker module: ' + spec);
      const exports = {};
      __loaded[spec] = exports;
      __factories[spec](exports, __req);
    }
    return __loaded[spec];
  }
  return require(spec);
}
const PREFIX = ${JSON.stringify(PROTOCOL_PREFIX)};
const { hasSqlite: sqlite } = __req('./database.mjs');
const { getAppDataDir, parseSessionData, parseTurnToolDetails, sessionFileSnapshot, conversationStateFilesStamp, exportConversationMarkdown, resolveConversationTranscriptPath } = __req('./session-parser.mjs');
const { usageDashboard } = __req('./analytics.mjs');
const {
  readStandaloneOAuthAccount,
  recordRemoteAccountObservation,
  inspectStandaloneOAuthState,
  readStandaloneOAuthEnvelope,
  applyStandaloneOAuthEnvelope,
  recoverStandaloneOAuthCommit
} = __req('./ssh-account.mjs');
const VALID_ID = /^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/;
let cachedAcct = null;
let cachedAcctAt = 0;
function readRemoteAccountState(appDataDir, allowCache) {
  const now = Date.now();
  if (allowCache && cachedAcct && now - cachedAcctAt < 10000) return cachedAcct;
  try {
    const account = readStandaloneOAuthAccount();
    const res = recordRemoteAccountObservation(appDataDir, account, { now });
    cachedAcct = res;
    cachedAcctAt = now;
    return res;
  } catch {
    return { account: null, timeline: [] };
  }
}
const { createHash } = require('node:crypto');
const { gzipSync: workerGzipSync } = require('node:zlib');
const { encodeCompactRows } = __req('./dashboard.mjs');
const EMPTY_FILES_STAMP = '0:0|0:0|0:0|0:0|0:0|0:0';
const stateCache = new Map();
const subagentCache = new Map();
function stableExecution(execution) {
  if (!execution || typeof execution !== 'object') return null;
  if (execution.live && typeof execution.live === 'object' && 'lastActivityAtMs' in execution.live) {
    const { lastActivityAtMs, ...restLive } = execution.live;
    return { ...execution, live: { ...restLive, hasLastActivity: Number.isFinite(lastActivityAtMs) } };
  }
  return execution;
}
function revisionReply(method, params, result) {
  let snapshot = result;
  if (method === 'dashboard') {
    const { updatedAtMs, ...stable } = result;
    snapshot = stable;
  }
  if (method === 'state') {
    let progress = result.progress;
    if (['running', 'canceling'].includes(progress?.status)) {
      const { elapsedMs, phaseElapsedMs, phaseStartedAtMs, silentMs, silentSinceMs, ...stable } = progress;
      progress = stable;
    }
    snapshot = { ...result, progress, execution: stableExecution(params.execution) };
  }
  const rev = createHash('sha256').update(JSON.stringify(snapshot)).digest('base64url');
  return params.knownRev === rev ? { unchanged: true, rev } : { ...result, rev };
}
const send = obj => {
  try {
    process.stdout.write(PREFIX + JSON.stringify(obj) + '\\n');
  } catch {
    process.exit(0);
  }
};
process.stdout.on('error', () => process.exit(0));
process.stdin.on('error', () => process.exit(0));
async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch { return; }
  if (!req || (typeof req.id !== 'number' && typeof req.id !== 'string')) return;
  try {
    let result;
    let handledRevision = false;
    const params = req.params && typeof req.params === 'object' ? req.params : {};
    if (req.method === 'ping') {
      result = { ok: true, node: process.versions.node, pid: process.pid };
    } else if (req.method === 'state') {
      const appDataDir = getAppDataDir();
      const cid = typeof params.conversationId === 'string' ? params.conversationId : '';
      const includeToolDetails = params.includeToolDetails !== false;
      const cacheKey = cid + '\\0' + (includeToolDetails ? '1' : '0');
      const filesStamp = conversationStateFilesStamp(cid, appDataDir);
      const hasRealFiles = Boolean(filesStamp && filesStamp !== EMPTY_FILES_STAMP);
      const acct = readRemoteAccountState(appDataDir, true);
      const acctKey = JSON.stringify(acct);
      const stableExecKey = JSON.stringify(stableExecution(params.execution));
      const cached = hasRealFiles ? stateCache.get(cacheKey) : null;
      if (cached && cached.filesStamp === filesStamp && cached.stableExecKey === stableExecKey && cached.acctKey === acctKey) {
        stateCache.delete(cacheKey);
        stateCache.set(cacheKey, cached);
        if (params.knownRev === cached.rev) {
          result = { unchanged: true, rev: cached.rev };
          handledRevision = true;
        } else if (!cached.isRunning && cached.result) {
          result = { ...cached.result, rev: cached.rev };
          handledRevision = true;
        }
      }
      if (!handledRevision) {
        const resolve = (cached && cached.filesStamp === filesStamp && cached.resolve)
          ? cached.resolve
          : sessionFileSnapshot(cid, { includeSessions: false, strict: true, includeToolDetails, appDataDir });
        const parsed = resolve(params.execution || null);
        const fullResult = {
          ...parsed,
          sqlite,
          ...(acct.account ? { remoteAccount: acct.account } : {}),
          ...(acct.timeline.length ? { remoteAccountTimeline: acct.timeline } : {})
        };
        const revReply = revisionReply('state', params, fullResult);
        const isRunning = ['running', 'canceling'].includes(fullResult.progress?.status);
        if (hasRealFiles && conversationStateFilesStamp(cid, appDataDir) === filesStamp) {
          stateCache.delete(cacheKey);
          stateCache.set(cacheKey, {
            filesStamp,
            resolve,
            stableExecKey,
            acctKey,
            rev: revReply.rev,
            isRunning,
            result: isRunning ? null : fullResult
          });
          if (stateCache.size > 16) stateCache.delete(stateCache.keys().next().value);
        }
        result = revReply;
        handledRevision = true;
      }
    } else if (req.method === 'turn.toolDetails') {
      if (typeof params.stepIndexStart !== 'number' || !Number.isInteger(params.stepIndexStart) || params.stepIndexStart < 0) {
        throw Object.assign(new Error('无效的轮次起始索引'), { code: 'INVALID_STEP_INDEX' });
      }
      result = parseTurnToolDetails(params.conversationId, params.stepIndexStart, {
        appDataDir: getAppDataDir()
      });
    } else if (req.method === 'subagents') {
      const appDataDir = getAppDataDir();
      const ids = Array.isArray(params.conversationIds)
        ? [...new Set(params.conversationIds.filter(id => typeof id === 'string' && VALID_ID.test(id)))].slice(0, 64)
        : [];
      const sessions = {};
      for (const id of ids) {
        try {
          const stamp = conversationStateFilesStamp(id, appDataDir);
          const hasRealFiles = Boolean(stamp && stamp !== EMPTY_FILES_STAMP);
          const cachedSub = hasRealFiles ? subagentCache.get(id) : null;
          if (cachedSub && cachedSub.stamp === stamp) {
            subagentCache.delete(id);
            subagentCache.set(id, cachedSub);
            sessions[id] = cachedSub.summary;
            continue;
          }
          const { conversationId, modelName, latestResponseModel, responseModels, variantSwitched, contextWindow, telemetry, requests } =
            parseSessionData(id, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir });
          const summary = { conversationId, modelName,
            ...(latestResponseModel ? { latestResponseModel, responseModels, variantSwitched } : {}),
            contextWindow, telemetry,
            requests: (requests || []).map(({ model, responseModel, responseModelFull, apiProvider, serviceTier, modelEnum, kind, role, timestampMs, inputTokens, cacheReadTokens, outputTokens,
              ttftMs, streamingMs, durationMs, tpsDurationMs, tps, wholeTps, tpsMode }) =>
              ({ model,
                ...(responseModel ? { responseModel } : {}),
                ...(responseModelFull ? { responseModelFull } : {}),
                ...(apiProvider ? { apiProvider } : {}),
                ...(serviceTier ? { serviceTier } : {}),
                ...(modelEnum ? { modelEnum } : {}),
                kind, role, timestampMs, inputTokens, cacheReadTokens, outputTokens,
                ttftMs, streamingMs, durationMs, tpsDurationMs, tps, wholeTps, tpsMode })) };
          sessions[id] = summary;
          if (hasRealFiles && conversationStateFilesStamp(id, appDataDir) === stamp) {
            subagentCache.delete(id);
            subagentCache.set(id, { stamp, summary });
            if (subagentCache.size > 64) subagentCache.delete(subagentCache.keys().next().value);
          }
        } catch { /* Skip unreadable subagent session. */ }
      }
      result = { sessions };
    } else if (req.method === 'dashboard') {
      const appDataDir = getAppDataDir();
      const dash = usageDashboard(appDataDir, {
        refreshActive: params.force === true,
        includeCli: params.includeCli !== false,
        includeT3Acp: params.includeT3Acp === true,
        includeOrcaAcp: params.includeOrcaAcp === true,
        includeExternalAcp: params.includeExternalAcp === true,
        ...(Array.isArray(params.extraAcpDirs) ? { extraAcpDirs: params.extraAcpDirs } : {}),
        ...(Array.isArray(params.disabledAcpSourceIds) ? { disabledAcpSourceIds: params.disabledAcpSourceIds } : {})
      });
      const acct = readRemoteAccountState(appDataDir, false);
      if (params.compress === true) {
        const { requests: rawRequests, errors: rawErrors, ...dashRest } = dash;
        const packedDash = {
          ...dashRest,
          compactRequests: encodeCompactRows(rawRequests || []),
          compactErrors: encodeCompactRows(rawErrors || []),
          ...(acct.account ? { remoteAccount: acct.account } : {}),
          ...(acct.timeline.length ? { remoteAccountTimeline: acct.timeline } : {})
        };
        const { updatedAtMs: _omitUpdatedAt, ...stableDash } = packedDash;
        const rev = createHash('sha256').update(JSON.stringify(stableDash)).digest('base64url');
        if (params.knownRev === rev) {
          result = { unchanged: true, rev };
        } else {
          result = {
            compressedDashboard: workerGzipSync(Buffer.from(JSON.stringify(packedDash), 'utf8')).toString('base64'),
            rev
          };
        }
        handledRevision = true;
      } else {
        result = {
          ...dash,
          ...(acct.account ? { remoteAccount: acct.account } : {}),
          ...(acct.timeline.length ? { remoteAccountTimeline: acct.timeline } : {})
        };
      }
    } else if (req.method === 'quotaRequests') {
      const appDataDir = getAppDataDir();
      const dash = usageDashboard(appDataDir, {
        refreshActive: params.force === true,
        includeCli: params.includeCli !== false,
        includeT3Acp: params.includeT3Acp === true,
        includeOrcaAcp: params.includeOrcaAcp === true,
        includeExternalAcp: params.includeExternalAcp === true,
        ...(Array.isArray(params.extraAcpDirs) ? { extraAcpDirs: params.extraAcpDirs } : {}),
        ...(Array.isArray(params.disabledAcpSourceIds) ? { disabledAcpSourceIds: params.disabledAcpSourceIds } : {})
      });
      const sinceMs = Number.isFinite(params.sinceMs) && params.sinceMs > 0 ? params.sinceMs : 0;
      const requests = [];
      for (const r of (Array.isArray(dash?.requests) ? dash.requests : [])) {
        if (!Number.isFinite(r?.timestampMs)) continue;
        const durationMs = Number.isFinite(r.durationMs) && r.durationMs > 0 ? r.durationMs : 0;
        if (sinceMs > 0 && r.timestampMs + durationMs < sinceMs) continue;
        requests.push({
          id: r.id,
          model: r.model,
          ...(r.role ? { role: r.role } : {}),
          timestampMs: r.timestampMs,
          ...(durationMs > 0 ? { durationMs } : {}),
          inputTokens: r.inputTokens,
          cacheReadTokens: r.cacheReadTokens,
          outputTokens: r.outputTokens,
          ...(r.source && r.source !== 'app' ? { source: r.source } : {}),
          ...(r.unattributedExternal ? { unattributedExternal: true } : {}),
          ...(r.accountEmail ? { accountEmail: r.accountEmail } : {})
        });
      }
      const acct = readRemoteAccountState(appDataDir, false);
      result = {
        requests,
        ...(acct.account ? { remoteAccount: acct.account } : {}),
        ...(acct.timeline.length ? { remoteAccountTimeline: acct.timeline } : {})
      };
    } else if (req.method === 'conversationPath') {
      const path = resolveConversationTranscriptPath(params.conversationId);
      result = { ok: true, path: process.platform === 'win32' ? path.split(require('node:path').sep).join('/') : path };
    } else if (req.method === 'exportMarkdown') {
      result = exportConversationMarkdown(params.conversationId, {
        includeTools: params.includeTools === true,
        includeThinking: params.includeThinking === true,
        title: typeof params.title === 'string' ? params.title : ''
      });
    } else if (req.method === 'account.inspect') {
      await recoverStandaloneOAuthCommit();
      result = inspectStandaloneOAuthState();
    } else if (req.method === 'account.readEnvelope') {
      await recoverStandaloneOAuthCommit();
      result = readStandaloneOAuthEnvelope({
        expectedEmail: typeof params.expectedEmail === 'string' ? params.expectedEmail : '',
        expectedHash: typeof params.expectedHash === 'string' ? params.expectedHash : ''
      });
    } else if (req.method === 'account.switchApply') {
      result = await applyStandaloneOAuthEnvelope(params.envelope, {
        expectedCurrentHash: typeof params.expectedCurrentHash === 'string' ? params.expectedCurrentHash : '',
        expectedEmail: typeof params.expectedEmail === 'string' ? params.expectedEmail : '',
        expectedHash: typeof params.expectedHash === 'string' ? params.expectedHash : '',
        stopLanguageServers: params.stopLanguageServers !== false,
        automatic: params.automatic === true
      });
      if (result && result.ok) {
        cachedAcct = null;
        cachedAcctAt = 0;
        if (result.email) {
          try {
            recordRemoteAccountObservation(getAppDataDir(), {
              email: result.email,
              refreshHash: result.refreshHash || '',
              tokenMtimeMs: Date.now(),
              source: 'standalone-oauth-file'
            });
          } catch {}
        }
      }
    } else {
      throw new Error('不支持的远端操作: ' + String(req.method || ''));
    }
    if (!handledRevision && ['state', 'subagents', 'dashboard', 'quotaRequests'].includes(req.method)) result = revisionReply(req.method, params, result);
    send({ type: 'res', id: req.id, result });
  } catch (err) {
    send({ type: 'res', id: req.id, error: err?.message || String(err) });
  }
}
let buf = typeof globalThis.__agyBootRest === 'string' ? globalThis.__agyBootRest : '';
delete globalThis.__agyBootRest;
function drain() {
  for (;;) {
    const idx = buf.indexOf('\\n');
    if (idx < 0) break;
    const line = buf.slice(0, idx);
    buf = buf.slice(idx + 1);
    handleLine(line);
  }
}
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { buf += chunk; drain(); });
process.stdin.on('end', () => process.exit(0));
process.stdin.on('close', () => process.exit(0));
process.stdin.resume();
send({ type: 'ready', node: process.versions.node, pid: process.pid, sqlite });
if (buf) drain();
`;
  return cachedWorkerCode;
}

export function buildShellBootstrap({ systemCandidates = ['/usr/local/bin/node', '/opt/homebrew/bin/node'] } = {}) {
  const candidates = [
    '"$HOME"/.nvm/versions/node/*/bin/node',
    '"$HOME"/.volta/bin/node',
    '"$HOME"/.local/share/fnm/node-versions/*/installation/bin/node',
    '"$HOME"/.fnm/node-versions/*/installation/bin/node',
    '"$HOME"/.local/share/mise/installs/node/*/bin/node',
    '"$HOME"/.asdf/installs/nodejs/*/bin/node',
    ...systemCandidates.map(path => `'${path.replaceAll("'", "'\"'\"'")}'`),
    '"$HOME"/.local/bin/node',
    '"$HOME"/.antigravity-server/bin/*/node',
    '"$HOME"/.antigravity-hub-server/bin/*/node',
    '"$HOME"/.antigravity-server/bin/node',
    '"$HOME"/.antigravity-hub-server/bin/node',
    '"$HOME"/.gemini/antigravity/bin/node'
  ].join(' ');
  const requireSqlite = 'if(typeof require("node:sqlite").DatabaseSync!=="function")process.exit(1)';
  const probeSqlite = `"$p" --no-warnings -e '${requireSqlite}' >/dev/null 2>&1`;
  const rankSqlite = `"$p" --no-warnings -e '${requireSqlite};const[a=0,b=0,c=0]=process.versions.node.split(".").map(n=>parseInt(n,10)||0);process.stdout.write(String(a*1000000+b*1000+c))' 2>/dev/null || true`;
  const skipOldNode = 'case "$p" in */versions/node/*/bin/node|*/node-versions/*/installation/bin/node|*/installs/node/*/bin/node|*/installs/nodejs/*/bin/node) d="${p%/bin/node}"; d="${d%/installation}"; d="${d##*/}"; case "$d" in v[0-9].[0-9]*|v1[0-9].[0-9]*|v2[01].[0-9]*|[0-9].[0-9]*|1[0-9].[0-9]*|2[01].[0-9]*) continue ;; esac ;; esac';
  return [
    'NODE=""',
    'FALLBACK=""',
    'BEST=0',
    `for p in "$HOME/.gemini/antigravity/bin/agy-node" "$HOME/.antigravity-hub-server/bin/agy-node" "$(command -v node 2>/dev/null || true)"; do if [ -n "$p" ] && [ -f "$p" ] && [ -x "$p" ]; then if [ -z "$FALLBACK" ]; then FALLBACK="$p"; fi; if ${probeSqlite}; then NODE="$p"; break; fi; fi; done`,
    `if [ -z "$NODE" ]; then for p in ${candidates}; do if [ -f "$p" ] && [ -x "$p" ]; then if [ -z "$FALLBACK" ]; then FALLBACK="$p"; fi; ${skipOldNode}; v=$(${rankSqlite}); if [ -n "$v" ] && [ "$v" -gt "$BEST" ] 2>/dev/null; then BEST="$v"; NODE="$p"; fi; fi; done; fi`,
    'if [ -z "$NODE" ]; then NODE="$FALLBACK"; fi',
    `if [ -z "$NODE" ]; then printf '\\n${PROTOCOL_PREFIX}{"type":"error","code":"NO_NODE","message":"远端主机未找到 Node.js"}\\n'; exit 1; fi`,
    `exec "$NODE" --no-warnings -e '${REMOTE_LOADER_JS}'`
  ].join('; ') + '\n';
}

export function createRemoteTelemetryBridge({
  spawnProcess = spawn,
  env = process.env,
  platform = process.platform,
  userDataDir,
  connectTimeoutMs = 10000,
  requestTimeoutMs = 8000,
  backoffMs = 15000,
  authBackoffMs = Math.max(backoffMs, 5 * 60 * 1000),
  idleTimeoutMs = 300000,
  maxStdoutBufferBytes = MAX_STDOUT_BUFFER_BYTES,
  maxDecompressedBytes = MAX_DECOMPRESSED_DASHBOARD_BYTES,
  onStatus = () => {}
} = {}) {
  function unpackDashboardResult(rawResult) {
    if (!rawResult || typeof rawResult !== 'object' || typeof rawResult.compressedDashboard !== 'string') {
      return rawResult;
    }
    let jsonText;
    try {
      const compressed = Buffer.from(rawResult.compressedDashboard, 'base64');
      jsonText = gunzipSync(compressed, { maxOutputLength: maxDecompressedBytes }).toString('utf8');
    } catch (error) {
      if (error?.code === 'ERR_BUFFER_TOO_LARGE') {
        throw new Error('SSH 远端概览解压数据超限');
      }
      throw new Error(`SSH 远端概览解压失败: ${error?.message || error}`);
    }
    try {
      const unpacked = JSON.parse(jsonText);
      if (!unpacked || typeof unpacked !== 'object' || Array.isArray(unpacked)) {
        throw new Error('响应格式无效');
      }
      const { compactRequests, compactErrors, ...rest } = unpacked;
      return {
        ...rest,
        ...(compactRequests !== undefined ? { requests: decodeCompactRows(compactRequests) } : {}),
        ...(compactErrors !== undefined ? { errors: decodeCompactRows(compactErrors) } : {}),
        ...(rawResult.rev ? { rev: rawResult.rev } : {})
      };
    } catch (error) {
      throw new Error(`SSH 远端概览解析失败: ${error?.message || error}`);
    }
  }
  const SSH_AUTH_FAILURE_RE = /\bPermission denied\b|Too many authentication failures|No more authentication methods to try/i;
  const sessions = new Map();
  const failures = new Map();
  let closed = false;
  let nextSeq = 0;

  const sshCommand = env.ANTIGRAVITY_SSH_BIN || (platform === 'win32' ? 'ssh.exe' : 'ssh');

  function dropSession(key, session, error) {
    if (sessions.get(key) === session) sessions.delete(key);
    if (session.idleTimer) { clearTimeout(session.idleTimer); session.idleTimer = null; }
    if (session.connectTimer) { clearTimeout(session.connectTimer); session.connectTimer = null; }
    for (const entry of session.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    session.pending.clear();
  }

  function touchIdle(key, session) {
    if (session.idleTimer) clearTimeout(session.idleTimer);
    if (!(idleTimeoutMs > 0)) return;
    session.idleTimer = setTimeout(() => {
      void terminateSession(key, session);
    }, idleTimeoutMs);
    session.idleTimer.unref?.();
  }

  function terminateSession(key, session) {
    if (session.closingPromise) return session.closingPromise;
    session.closing = true;
    dropSession(key, session, new Error('SSH 远端连接已关闭'));
    session.closingPromise = new Promise(resolve => {
      const child = session.child;
      if (!child || child.exitCode !== null || child.signalCode !== null) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        clearTimeout(endTimer);
        resolve();
      };
      const killTimer = setTimeout(() => {
        try { child.kill?.(); } catch {}
      }, 300);
      killTimer.unref?.();
      const endTimer = setTimeout(done, 1500);
      endTimer.unref?.();
      child.once?.('close', done);
      child.once?.('exit', done);
      try { child.stdin?.end?.(); } catch {}
    });
    return session.closingPromise;
  }

  function ensureSession(key, host, configFile, { force = false } = {}) {
    if (closed) return Promise.reject(new Error('SSH 远端桥接已关闭'));
    const existing = sessions.get(key);
    if (existing && !existing.closing) return existing.readyPromise;
    if (!force) {
      const failure = failures.get(key);
      if (failure && failure.until > Date.now()) {
        return Promise.reject(new Error(failure.message));
      }
    }

    const args = [
      '-T',
      '-o', 'Compression=yes',
      '-o', 'BatchMode=yes',
      '-o', 'ConnectTimeout=8',
      '-o', 'ServerAliveInterval=15',
      '-o', 'ServerAliveCountMax=3',
      '-o', 'ForwardAgent=no',
      '-o', 'ForwardX11=no',
      '-o', 'ForwardX11Trusted=no',
      '-o', 'RemoteCommand=none',
      '-o', 'ControlMaster=no',
      '-o', 'ControlPath=none',
      '-o', 'LogLevel=ERROR',
      ...(configFile ? ['-F', configFile] : []),
      '--',
      host,
      'sh',
      '-s'
    ];

    let child;
    try {
      child = spawnProcess(sshCommand, args, {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env
      });
    } catch (error) {
      const message = `SSH 启动失败: ${error.message}`;
      failures.set(key, { until: Date.now() + backoffMs, message });
      return Promise.reject(new Error(message));
    }

    const session = {
      key,
      host,
      child,
      ready: false,
      closing: false,
      closingPromise: null,
      connectTimer: null,
      idleTimer: null,
      pending: new Map(),
      snapshots: new Map(),
      dashboards: new Map(),
      readyPromise: null
    };
    sessions.set(key, session);

    session.readyPromise = new Promise((resolveReady, rejectReady) => {
      let handshakeSettled = false;
      let stdoutBuf = '';
      let stderrText = '';

      const failHandshake = (error, { backoff = backoffMs } = {}) => {
        if (handshakeSettled) return;
        handshakeSettled = true;
        if (!session.closing && !closed) {
          failures.set(key, { until: Date.now() + backoff, message: error.message });
          onStatus(`[ssh:${host}] ${error.message}`);
        }
        dropSession(key, session, error);
        try { child.stdin?.end?.(); } catch {}
        try { child.kill?.(); } catch {}
        rejectReady(error);
      };

      session.connectTimer = setTimeout(() => {
        failHandshake(new Error(`连接 ${host} 超时`));
      }, connectTimeoutMs);
      session.connectTimer.unref?.();

      child.stderr?.setEncoding?.('utf8');
      child.stderr?.on?.('data', chunk => {
        if (stderrText.length < 2048) stderrText += String(chunk);
      });
      child.stdin?.on?.('error', () => {});

      const handleProtocolLine = line => {
        if (!line.startsWith(PROTOCOL_PREFIX)) return;
        let msg;
        try {
          msg = JSON.parse(line.slice(PROTOCOL_PREFIX.length));
        } catch {
          return;
        }
        if (msg.type === 'boot') {
          try {
            const payload = gzipSync(Buffer.from(buildRemoteWorkerCode(), 'utf8')).toString('base64');
            child.stdin.write(`${payload}\n`);
          } catch (error) {
            failHandshake(new Error(`远端加载失败: ${error.message}`));
          }
          return;
        }
        if (msg.type === 'ready') {
          if (!handshakeSettled) {
            handshakeSettled = true;
            session.ready = true;
            failures.delete(key);
            if (session.connectTimer) { clearTimeout(session.connectTimer); session.connectTimer = null; }
            touchIdle(key, session);
            onStatus(`已接入 SSH 远端主机 (${host})`);
            resolveReady(session);
          }
          return;
        }
        if (msg.type === 'error') {
          failHandshake(new Error(msg.message || `SSH 远端错误 (${msg.code || 'ERROR'})`));
          return;
        }
        if (msg.type === 'res') {
          touchIdle(key, session);
          const pending = session.pending.get(msg.id);
          if (!pending) return;
          session.pending.delete(msg.id);
          clearTimeout(pending.timer);
          if (msg.error) pending.reject(new Error(msg.error));
          else pending.resolve(msg.result);
        }
      };

      child.stdout?.setEncoding?.('utf8');
      child.stdout?.on?.('data', chunk => {
        stdoutBuf += String(chunk);
        if (stdoutBuf.length > maxStdoutBufferBytes) {
          stdoutBuf = '';
          const msg = new Error('SSH 远端输出缓冲区超限');
          if (!handshakeSettled) failHandshake(msg);
          else {
            if (!session.closing && !closed) failures.set(key, { until: Date.now() + backoffMs, message: msg.message });
            dropSession(key, session, msg);
            try { child.stdin?.end?.(); } catch {}
            try { child.kill?.(); } catch {}
          }
          return;
        }
        for (;;) {
          const idx = stdoutBuf.indexOf('\n');
          if (idx < 0) break;
          const line = stdoutBuf.slice(0, idx).replace(/\r$/, '');
          stdoutBuf = stdoutBuf.slice(idx + 1);
          handleProtocolLine(line);
        }
      });

      child.on?.('error', error => {
        const msg = new Error(`SSH 连接异常: ${error.message}`);
        if (!handshakeSettled) failHandshake(msg);
        else {
          if (!session.closing && !closed) failures.set(key, { until: Date.now() + backoffMs, message: msg.message });
          dropSession(key, session, msg);
        }
      });

      child.on?.('close', code => {
        const detail = stderrText.trim().split(/\r?\n/)[0] || `exit ${code ?? 'unknown'}`;
        const isAuthFailure = SSH_AUTH_FAILURE_RE.test(stderrText);
        const msg = new Error(
          isAuthFailure
            ? `SSH 远端免密认证失败 (${detail}) - 后台统计需非交互式认证，请将密钥加入 ssh-agent（如 ssh-add）或在 ~/.ssh/config 中配置免密 IdentityFile，完成后点击刷新重试`
            : `SSH 远端会话已断开 (${detail})`
        );
        const retryAfter = isAuthFailure ? authBackoffMs : backoffMs;
        if (!handshakeSettled) failHandshake(msg, { backoff: retryAfter });
        else {
          if (!session.closing && !closed) failures.set(key, { until: Date.now() + retryAfter, message: msg.message });
          dropSession(key, session, msg);
        }
      });

      try {
        child.stdin.write(buildShellBootstrap());
      } catch (error) {
        failHandshake(new Error(`无法写入 SSH 启动脚本: ${error.message}`));
      }
    });

    return session.readyPromise;
  }

  async function call(host, method, params = {}, { force = false, timeoutMs = requestTimeoutMs, snapshotKey } = {}) {
    const started = Date.now();
    const { host: validHost, configFile } = resolveSshWindowConfig(host, { userDataDir });
    const key = `${validHost}\0${configFile}`;
    const session = await ensureSession(key, validHost, configFile, { force });
    if (closed || session.closing) throw new Error('SSH 远端连接已关闭');
    touchIdle(key, session);
    if (method !== 'dashboard') return send(session, method, params, timeoutMs, snapshotKey);

    // Session identity already includes the resolved host and SSH config.
    const requestKey = JSON.stringify({ ...params, force },
      (_, value) => value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
    const existing = session.dashboards.get(requestKey);
    if (existing) return existing;
    // Leave room for the handshake and renderer delivery within the UI's 30s budget.
    const remaining = Math.max(1, Math.min(23000, 28000 - (Date.now() - started)));
    const request = send(session, method, params, remaining, snapshotKey);
    session.dashboards.set(requestKey, request);
    let timedOut = false;
    try {
      return await request;
    } catch (error) {
      timedOut = error.code === 'ETIMEDOUT';
      if (!timedOut) throw error;
      // The remote scan may still be running. Share the timeout briefly on retries.
      setTimeout(() => session.dashboards.delete(requestKey), 5000).unref?.();
      throw error;
    } finally {
      if (!timedOut) session.dashboards.delete(requestKey);
    }
  }

  async function send(session, method, params, timeoutMs, snapshotKey) {
    const cached = snapshotKey && session.snapshots.get(snapshotKey)?.result;
    if (cached) params = { ...params, knownRev: cached.rev };
    if (method === 'dashboard') params = { ...params, compress: true };
    const id = ++nextSeq;
    const wireResult = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        session.pending.delete(id);
        reject(Object.assign(new Error(`SSH 远端请求 ${method} 超时`), { code: 'ETIMEDOUT' }));
      }, timeoutMs);
      timer.unref?.();
      session.pending.set(id, { resolve, reject, timer });
      try {
        session.child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
      } catch (error) {
        session.pending.delete(id);
        clearTimeout(timer);
        reject(new Error(`SSH 远端发送失败: ${error.message}`));
      }
    });
    const result = method === 'dashboard' ? unpackDashboardResult(wireResult) : wireResult;
    if (!snapshotKey) return result;
    if (result?.unchanged) {
      if (cached?.rev !== result.rev) throw new Error('SSH 远端响应版本无效');
      return cached;
    }
    if (result?.rev && (session.snapshots.get(snapshotKey)?.id ?? 0) < id) {
      session.snapshots.delete(snapshotKey);
      session.snapshots.set(snapshotKey, { id, result });
      if (session.snapshots.size > 8) session.snapshots.delete(session.snapshots.keys().next().value);
    }
    return result;
  }

  return {
    resolveConnection(host, { liveWindow = false } = {}) {
      return resolveSshWindowConfig(host, { userDataDir, liveWindow });
    },
    state(host, params = {}) {
      return call(host, 'state', params);
    },
    turnToolDetails(host, params = {}) {
      return call(host, 'turn.toolDetails', params, { timeoutMs: Math.max(requestTimeoutMs, 15000) });
    },
    subagents(host, params = {}) {
      const snapshotKey = params.knownRev === undefined ? JSON.stringify(['subagents', params.conversationIds]) : undefined;
      return call(host, 'subagents', params, { snapshotKey });
    },
    dashboard(host, params = {}) {
      const extraKey = Array.isArray(params.extraAcpDirs) && params.extraAcpDirs.length ? JSON.stringify(params.extraAcpDirs) : '';
      const disabledKey = Array.isArray(params.disabledAcpSourceIds) && params.disabledAcpSourceIds.length ? JSON.stringify(params.disabledAcpSourceIds) : '';
      const snapshotKey = params.knownRev === undefined
        ? `dashboard:${params.includeCli !== false}:${params.includeT3Acp === true}:${params.includeOrcaAcp === true}:${params.includeExternalAcp === true}:${extraKey}:${disabledKey}`
        : undefined;
      return call(host, 'dashboard', params, { force: params.force === true, snapshotKey });
    },
    quotaRequests(host, params = {}) {
      const extraKey = Array.isArray(params.extraAcpDirs) && params.extraAcpDirs.length ? JSON.stringify(params.extraAcpDirs) : '';
      const disabledKey = Array.isArray(params.disabledAcpSourceIds) && params.disabledAcpSourceIds.length ? JSON.stringify(params.disabledAcpSourceIds) : '';
      const snapshotKey = params.knownRev === undefined
        ? `quotaRequests:${params.includeCli !== false}:${params.includeT3Acp === true}:${params.includeOrcaAcp === true}:${params.includeExternalAcp === true}:${extraKey}:${disabledKey}`
        : undefined;
      return call(host, 'quotaRequests', params, { force: params.force === true, snapshotKey });
    },
    conversationPath(host, params = {}) {
      return call(host, 'conversationPath', params);
    },
    exportMarkdown(host, params = {}) {
      return call(host, 'exportMarkdown', params, { timeoutMs: Math.max(requestTimeoutMs, 15000) });
    },
    accountInspect(host, params = {}) {
      return call(host, 'account.inspect', params, { force: params?.force === true });
    },
    accountReadEnvelope(host, params = {}) {
      return call(host, 'account.readEnvelope', params, { force: true });
    },
    accountSwitchApply(host, params = {}) {
      return call(host, 'account.switchApply', params, { force: true, timeoutMs: Math.max(requestTimeoutMs, 15000) });
    },
    async close() {
      closed = true;
      const active = [...sessions.entries()];
      await Promise.all(active.map(([key, session]) => terminateSession(key, session)));
      sessions.clear();
      failures.clear();
    }
  };
}
