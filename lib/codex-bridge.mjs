import { spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  fstatSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  statSync
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, win32 } from 'node:path';
import { MILLION_CONTEXT_MODEL_RE } from './model-context.mjs';
import { cachedSystemProxyUrls, hasProxyEnv, resolveEffectiveProxyConfig } from './proxy.mjs';
import { manageWorkerTermination } from './worker-process.mjs';

export const CODEX_BINARY_CACHE_TTL_MS = 120_000;
export const CODEX_MODELS_CACHE_TTL_MS = 300_000;
export const CODEX_APPX_TIMEOUT_CODE = 'windows-store-detection-timeout';

const CODEX_MODELS_DEGRADED_CACHE_TTL_MS = 15_000;
const CODEX_MODELS_CACHE_MAX_BYTES = 4 * 1024 * 1024;
const CODEX_PROBE_TIMEOUT_MS = 2_000;
const CODEX_APPX_TIMEOUT_MS = 10_000;
const CODEX_APPX_TIMEOUT_CACHE_TTL_MS = 15_000;
const CODEX_APP_SERVER_TIMEOUT_MS = 5_000;
const CODEX_DEBUG_MODELS_TIMEOUT_MS = 2_500;
const CODEX_CONFIG_WAIT_GRACE_MS = 400;
const CODEX_SHUTDOWN_GRACE_MS = 300;
const MAX_PROBE_BYTES = 512 * 1024;
const MAX_DEBUG_MODELS_BYTES = 32 * 1024 * 1024;
const ROLLOUT_TAIL_BYTES = 256 * 1024;
const ROLLOUT_MAX_TAIL_BYTES = 2 * 1024 * 1024;
const ROLLOUT_MAX_YEAR_DIRS = 5;
const ROLLOUT_MAX_DAY_DIRS = 90;
const ROLLOUT_SCAN_THROTTLE_MS = 250;
const MAX_TOOL_OUTPUT_PREVIEW_CHARS = 12 * 1024;
const MAX_THINKING_CHARS = 24 * 1024;
const MAX_STEP_TEXT_CHARS = 64 * 1024;
const MAX_STDERR_CHARS = 8 * 1024;

const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const SAFE_REASONING_EFFORT_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const SAFE_SERVICE_TIER_RE = /^[a-zA-Z0-9_-]{0,32}$/;
const SAFE_CODEX_SESSION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{3,127}$/;
const SEMVER_RE = /\b\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\b/;

const binaryCache = new Map();
const modelsCache = new Map();

export function clearCodexCaches() {
  binaryCache.clear();
  modelsCache.clear();
}

function makeCodedError(code, message, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

function createAbortError(reason) {
  if (reason instanceof Error && reason.name === 'AbortError') return reason;
  const err = new Error(typeof reason === 'string' && reason ? reason : 'Operation aborted');
  err.name = 'AbortError';
  err.code = 'ABORT_ERR';
  return err;
}

function truncateText(value, maxChars) {
  const str = typeof value === 'string' ? value : String(value ?? '');
  if (str.length <= maxChars) return str;
  return str.slice(0, maxChars);
}

export function isValidCodexModel(model) {
  if (typeof model !== 'string') return false;
  const trimmed = model.trim();
  return Boolean(trimmed)
    && trimmed.length <= 200
    && !trimmed.startsWith('-')
    && !CONTROL_CHARS_RE.test(trimmed);
}

export function isValidReasoningEffort(effort) {
  if (typeof effort !== 'string') return false;
  return SAFE_REASONING_EFFORT_RE.test(effort.trim());
}

export function isValidServiceTier(tier) {
  return Boolean(normalizeOptionalServiceTier(tier));
}

// Empty means no override. Null means an invalid explicit value.
export function normalizeOptionalServiceTier(tier) {
  if (tier == null) return '';
  if (typeof tier !== 'string' || CONTROL_CHARS_RE.test(tier)) return null;
  const clean = tier.trim();
  return SAFE_SERVICE_TIER_RE.test(clean) ? clean : null;
}

export function isValidCodexSessionId(sessionId) {
  if (typeof sessionId !== 'string') return false;
  return SAFE_CODEX_SESSION_ID_RE.test(sessionId.trim());
}

export async function buildCodexChildEnv(baseEnv = process.env, options) {
  return resolveCodexChildEnv(baseEnv, options);
}

function resolveCodexChildEnv(baseEnv, { home, readSystemProxies } = {}) {
  const out = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    if (value === undefined || value === null) continue;
    const upper = key.toUpperCase();
    if (upper === 'CODEX_THREAD_ID' || upper === 'CODEX_SESSION_ID') continue;
    out[key] = String(value);
  }
  out.NO_COLOR = '1';
  if (hasProxyEnv(out)) return out;
  const config = resolveEffectiveProxyConfig({ home, env: out });
  const applyProxy = proxyUrl => {
    if (!proxyUrl) return out;
    if (/^socks5h?:/.test(proxyUrl)) out.ALL_PROXY = proxyUrl;
    else out.HTTPS_PROXY = out.HTTP_PROXY = proxyUrl;
    out.NO_PROXY = config.bypass;
    if (Object.hasOwn(out, 'no_proxy')) out.no_proxy = config.bypass;
    return out;
  };
  if (config.proxyUrl) return applyProxy(config.proxyUrl);
  const urls = cachedSystemProxyUrls(readSystemProxies);
  return Array.isArray(urls) ? applyProxy(urls[0]) : urls.then(([url]) => applyProxy(url));
}

function redactProxyCredentials(value) {
  return String(value).replace(/((?:https?|socks5h?):\/\/)[^/?#\s]*@/gi, '$1***@');
}

function resolveCodexHome({ home = homedir(), env = process.env } = {}) {
  const fromEnv = typeof env?.CODEX_HOME === 'string' ? env.CODEX_HOME.trim() : '';
  return fromEnv || join(home, '.codex');
}

function buildCacheKey({ platform = process.platform, arch = process.arch, home = homedir(), env = process.env } = {}) {
  const pathVal = env?.PATH || env?.Path || '';
  const localAppData = env?.LOCALAPPDATA || '';
  const appData = env?.APPDATA || '';
  const codexHome = env?.CODEX_HOME || '';
  return `${platform}\0${arch}\0${home}\0${codexHome}\0${localAppData}\0${appData}\0${pathVal}`;
}

function isDesktopBundlePath(binPath) {
  const normalized = String(binPath || '').replaceAll('\\', '/').toLowerCase();
  return normalized.includes('openai.codex')
    || normalized.includes('/programs/codex/resources/')
    || normalized.includes('/codex.app/contents/resources/');
}

function safeExists(existsFn, targetPath) {
  if (!targetPath) return false;
  try {
    return Boolean(existsFn(targetPath));
  } catch {
    return false;
  }
}

function parseVersionString(stdout, stderr) {
  const combined = `${stdout || ''}\n${stderr || ''}`;
  const firstLine = combined
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(Boolean) || '';
  if (!firstLine) return '';
  const match = SEMVER_RE.exec(firstLine);
  return match ? match[0] : firstLine.slice(0, 120);
}

function execProcess(cmd, args, { env = process.env, cwd, timeoutMs = CODEX_PROBE_TIMEOUT_MS, maxBytes = MAX_PROBE_BYTES, spawnFn = spawn } = {}) {
  return new Promise(resolvePromise => {
    let settled = false;
    let timedOut = false;
    let stdout = '';
    let stderr = '';
    let timer = null;
    let killTimer = null;

    const finish = result => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      resolvePromise(result);
    };

    let child;
    try {
      child = spawnFn(cmd, args, {
        ...(cwd ? { cwd } : {}),
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false
      });
    } catch (err) {
      finish({
        ok: false,
        exitCode: -1,
        stdout: '',
        stderr: '',
        timedOut: false,
        error: err?.message || String(err),
        ...(typeof err?.code === 'string' && err.code ? { errorCode: err.code } : {})
      });
      return;
    }

    const terminate = () => {
      if (!child || child.killed || child.exitCode !== null) return;
      try { child.kill('SIGTERM'); } catch {}
      if (!killTimer) {
        killTimer = setTimeout(() => {
          if (child.exitCode === null) {
            try { child.kill('SIGKILL'); } catch {}
          }
        }, CODEX_SHUTDOWN_GRACE_MS);
        if (typeof killTimer.unref === 'function') killTimer.unref();
      }
    };

    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        terminate();
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    if (child.stdout) {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        if (stdout.length < maxBytes) {
          stdout += chunk.slice(0, maxBytes - stdout.length);
        }
      });
    }
    if (child.stderr) {
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => {
        if (stderr.length < MAX_STDERR_CHARS) {
          stderr += chunk.slice(0, MAX_STDERR_CHARS - stderr.length);
        }
      });
    }

    child.once('error', err => {
      finish({
        ok: false,
        exitCode: -1,
        stdout,
        stderr,
        timedOut,
        error: err?.message || String(err),
        ...(typeof err?.code === 'string' && err.code ? { errorCode: err.code } : {})
      });
    });

    child.once('close', code => {
      const exitCode = typeof code === 'number' ? code : -1;
      finish({
        ok: !timedOut && exitCode === 0,
        exitCode,
        stdout,
        stderr,
        timedOut,
        error: timedOut ? `Timed out after ${timeoutMs}ms` : ''
      });
    });
  });
}

function stripTomlInlineComment(raw) {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inDouble) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inDouble = false;
      }
    } else if (inSingle) {
      if (ch === '\'') {
        inSingle = false;
      }
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '\'') {
      inSingle = true;
    } else if (ch === '#') {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseTomlStringValue(raw) {
  const trimmed = stripTomlInlineComment(raw);
  if (!trimmed) return '';
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
  }
  if (trimmed.startsWith('\'') && trimmed.endsWith('\'') && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }
  return '';
}

function parseTomlPositiveInt(raw) {
  const trimmed = stripTomlInlineComment(raw);
  if (!trimmed) return null;
  const clean = trimmed.replaceAll('_', '');
  if (!/^\d+$/.test(clean)) return null;
  const num = Number(clean);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export function readCodexConfigDefaults({
  home = homedir(),
  env = process.env,
  existsFn = existsSync,
  readFileFn = readFileSync
} = {}) {
  const result = {
    model: '',
    reasoningEffort: '',
    serviceTier: '',
    contextWindow: null
  };
  const configPath = join(resolveCodexHome({ home, env }), 'config.toml');
  if (!safeExists(existsFn, configPath)) return result;

  let content = '';
  try {
    content = String(readFileFn(configPath, 'utf8') || '');
  } catch {
    return result;
  }

  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    // Stop immediately at any [section] or [[array]] header.
    if (line.startsWith('[')) break;

    const match = /^([A-Za-z0-9_-]+)\s*=\s*(.+)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const valuePart = match[2];

    // Strictly whitelist ONLY model, model_reasoning_effort, service_tier, and model_context_window.
    if (key === 'model') {
      const parsed = parseTomlStringValue(valuePart).trim();
      if (isValidCodexModel(parsed)) {
        result.model = parsed;
      }
    } else if (key === 'model_reasoning_effort') {
      const parsed = parseTomlStringValue(valuePart).trim();
      if (isValidReasoningEffort(parsed)) {
        result.reasoningEffort = parsed;
      }
    } else if (key === 'service_tier') {
      const parsed = normalizeOptionalServiceTier(parseTomlStringValue(valuePart));
      if (parsed) {
        result.serviceTier = parsed;
      }
    } else if (key === 'model_context_window') {
      const parsed = parseTomlPositiveInt(valuePart);
      if (parsed !== null) {
        result.contextWindow = parsed;
      }
    }
  }

  return result;
}

export function readCodexDesktopEnabledEfforts({
  home = homedir(),
  env = process.env,
  existsFn = existsSync,
  readFileFn = readFileSync
} = {}) {
  let content;
  try {
    const configPath = join(resolveCodexHome({ home, env }), 'config.toml');
    if (!safeExists(existsFn, configPath)) return [];
    content = String(readFileFn(configPath, 'utf8') || '').replace(/^\uFEFF/, '');
  } catch {
    return [];
  }

  let inDesktop = false;
  const parts = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = stripTomlInlineComment(rawLine);
    if (!line) continue;
    if (line.startsWith('[')) {
      if (parts.length > 0) return [];
      inDesktop = /^\[\s*desktop\s*\]$/.test(line);
      continue;
    }
    if (!inDesktop) continue;

    if (parts.length === 0) {
      const match = /^enabled-reasoning-efforts\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      if (!match[1].startsWith('[')) return [];
      parts.push(match[1]);
    } else {
      parts.push(line);
    }
    if (line.endsWith(']')) break;
  }

  if (!parts.at(-1)?.endsWith(']')) return [];
  const array = parts.join('\n').slice(1, -1).trim();
  const efforts = new Set();
  // Match complete values so commas and brackets inside quoted strings stay in the value.
  const token = /\s*("(?:[^"\\\r\n]|\\.)*"|'[^'\r\n]*'|[^\s,\[\]"']+)\s*(?:,|$)/y;
  while (token.lastIndex < array.length) {
    const match = token.exec(array);
    if (!match) return [];
    const effort = parseTomlStringValue(match[1]).trim();
    if (isValidReasoningEffort(effort)) efforts.add(effort);
  }
  return [...efforts];
}

const WINDOWS_NPM_CODEX_TARGETS = {
  x64: { pkg: 'codex-win32-x64', triple: 'x86_64-pc-windows-msvc' },
  arm64: { pkg: 'codex-win32-arm64', triple: 'aarch64-pc-windows-msvc' }
};

const WINDOWS_STORE_CODEX_ACCESS_DENIED_CODE = 'windows-store-access-denied';
const WINDOWS_STORE_CODEX_ACCESS_DENIED_MESSAGE =
  'Detected Microsoft Store OpenAI.Codex under WindowsApps, but Windows blocked external execution (Access is denied / EACCES). Install Codex CLI via npm (`npm install -g @openai/codex`) or the standalone installer instead.';
const CODEX_APPX_TIMEOUT_MESSAGE = 'Detection of Microsoft Store OpenAI Codex timed out. Try again shortly.';

function isWindowsAppsCodexPath(targetPath) {
  const normalized = String(targetPath || '').replaceAll('\\', '/').toLowerCase();
  return normalized.includes('/windowsapps/') && normalized.includes('openai.codex');
}

function isAccessDeniedProbe(probe) {
  if (!probe || typeof probe !== 'object' || probe.ok === true) return false;
  const code = String(probe.errorCode || probe.code || '').trim().toUpperCase();
  if (code === 'EACCES' || code === 'EPERM') return true;
  const combined = `${probe.error || ''}\n${probe.stderr || ''}\n${probe.stdout || ''}`;
  return /\b(?:EACCES|EPERM)\b|access is denied|permission denied/i.test(combined);
}

function addWindowsNpmCodexCandidates(baseDir, { arch = process.arch, fromPath = false, addCandidate }) {
  if (!baseDir) return;
  const order = arch === 'arm64'
    ? [WINDOWS_NPM_CODEX_TARGETS.arm64, WINDOWS_NPM_CODEX_TARGETS.x64]
    : [WINDOWS_NPM_CODEX_TARGETS.x64, WINDOWS_NPM_CODEX_TARGETS.arm64];
  for (const { pkg, triple } of order) {
    addCandidate(
      join(baseDir, 'node_modules', '@openai', 'codex', 'node_modules', '@openai', pkg, 'vendor', triple, 'bin', 'codex.exe'),
      'codex-cli',
      fromPath,
      true
    );
    addCandidate(
      join(baseDir, 'node_modules', '@openai', pkg, 'vendor', triple, 'bin', 'codex.exe'),
      'codex-cli',
      fromPath,
      true
    );
    addCandidate(
      join(baseDir, 'node_modules', '@openai', 'codex', 'vendor', triple, 'bin', 'codex.exe'),
      'codex-cli',
      fromPath,
      true
    );
  }
}

export async function detectCodexBinary(opts = {}) {
  const {
    force = false,
    home = homedir(),
    env = process.env,
    platform = process.platform,
    arch = process.arch,
    existsFn = existsSync,
    execFn = execProcess,
    spawnFn = spawn,
    now = () => Date.now()
  } = opts;

  const cacheKey = buildCacheKey({ platform, arch, home, env });
  if (!force) {
    const cached = binaryCache.get(cacheKey);
    if (cached && now() - cached.at < (cached.ttlMs ?? CODEX_BINARY_CACHE_TTL_MS)) {
      return { ...cached.value };
    }
  }

  const codexHome = resolveCodexHome({ home, env });
  const hasCodexHome = safeExists(existsFn, codexHome);
  const childEnv = await buildCodexChildEnv(env, { home });
  const runCmd = (cmd, args, cmdOpts = {}) => execFn(cmd, args, {
    env: childEnv,
    spawnFn,
    ...cmdOpts
  });

  const candidates = [];
  const seen = new Set();
  const addCandidate = (binPath, source, fromPath, checkExists) => {
    const trimmed = typeof binPath === 'string' ? binPath.trim() : '';
    if (!trimmed) return;
    const dedupKey = platform === 'win32' ? trimmed.toLowerCase() : trimmed;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    candidates.push({ path: trimmed, source, fromPath, checkExists });
  };

  let blockedStorePath = '';
  const probeCandidate = async cand => {
    if (cand.checkExists && !safeExists(existsFn, cand.path)) return null;
    const probe = await runCmd(cand.path, ['--version'], { timeoutMs: CODEX_PROBE_TIMEOUT_MS });
    // Strictly require exit code 0 (ok === true)
    if (probe && probe.ok === true && probe.exitCode === 0) {
      const detected = {
        available: true,
        path: cand.path,
        version: parseVersionString(probe.stdout, probe.stderr),
        source: cand.source,
        fromPath: cand.fromPath,
        hasCodexHome
      };
      binaryCache.set(cacheKey, { at: now(), value: detected });
      return { ...detected };
    }
    if (platform === 'win32' && !blockedStorePath && isWindowsAppsCodexPath(cand.path) && isAccessDeniedProbe(probe)) {
      blockedStorePath = cand.path;
    }
    return null;
  };

  let appxTimedOut = false;
  // 1. Check PATH first
  if (platform === 'win32') {
    const whereRes = await runCmd('where.exe', ['codex'], { timeoutMs: CODEX_PROBE_TIMEOUT_MS });
    if (whereRes?.ok && whereRes.stdout) {
      const lines = whereRes.stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      // Prefer native .exe over wrapper shims on Windows
      lines.sort((a, b) => {
        const aExe = a.toLowerCase().endsWith('.exe') ? 0 : 1;
        const bExe = b.toLowerCase().endsWith('.exe') ? 0 : 1;
        return aExe - bExe;
      });
      for (const line of lines) {
        const lower = line.toLowerCase();
        if (lower.endsWith('.exe') || lower.endsWith('.com')) {
          addCandidate(line, isDesktopBundlePath(line) ? 'codex-desktop' : 'codex-cli', true, false);
          continue;
        }
        // Node spawn(..., { shell: false }) cannot run .cmd/.bat/.ps1 or extensionless npm shims on Windows;
        // resolve the bundled native codex.exe from the shim's prefix directory instead.
        const shimDir = line.includes('\\') ? win32.dirname(line) : dirname(line);
        addWindowsNpmCodexCandidates(shimDir, { arch, fromPath: true, addCandidate });
      }
      // Fast-path: skip the PowerShell MSIX probe if a PATH candidate passes --version.
      while (candidates.length) {
        const hit = await probeCandidate(candidates.shift());
        if (hit) return hit;
      }
    }

    // 2. Windows Store MSIX (OpenAI.Codex -> app\resources\codex.exe)
    const appxRes = await runCmd(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "(Get-AppxPackage -Name 'OpenAI.Codex' | Select-Object -First 1).InstallLocation"],
      { timeoutMs: CODEX_APPX_TIMEOUT_MS }
    );
    appxTimedOut = appxRes?.timedOut === true;
    if (appxRes?.ok && appxRes.stdout) {
      const installLocation = appxRes.stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .find(Boolean) || '';
      if (installLocation) {
        addCandidate(join(installLocation, 'app', 'resources', 'codex.exe'), 'codex-desktop', false, true);
      }
    }

    // 3. Windows %LOCALAPPDATA%\Programs\Codex\resources\codex.exe and default %APPDATA%\npm global install
    const localAppData = (typeof env?.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim())
      ? env.LOCALAPPDATA.trim()
      : join(home, 'AppData', 'Local');
    addCandidate(join(localAppData, 'Programs', 'Codex', 'resources', 'codex.exe'), 'codex-desktop', false, true);
    const appData = (typeof env?.APPDATA === 'string' && env.APPDATA.trim())
      ? env.APPDATA.trim()
      : join(home, 'AppData', 'Roaming');
    addWindowsNpmCodexCandidates(join(appData, 'npm'), { arch, fromPath: false, addCandidate });
  } else {
    const whichRes = await runCmd('which', ['codex'], { timeoutMs: CODEX_PROBE_TIMEOUT_MS });
    if (whichRes?.ok && whichRes.stdout) {
      const lines = whichRes.stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);
      for (const line of lines) {
        addCandidate(line, isDesktopBundlePath(line) ? 'codex-desktop' : 'codex-cli', true, false);
      }
    }

    if (platform === 'darwin') {
      addCandidate('/Applications/Codex.app/Contents/Resources/codex', 'codex-desktop', false, true);
      addCandidate(join(home, 'Applications', 'Codex.app', 'Contents', 'Resources', 'codex'), 'codex-desktop', false, true);
    } else {
      addCandidate(join(home, '.local', 'bin', 'codex'), 'codex-cli', false, true);
      addCandidate(join(home, '.npm-global', 'bin', 'codex'), 'codex-cli', false, true);
    }
  }

  for (const cand of candidates) {
    const hit = await probeCandidate(cand);
    if (hit) return hit;
  }

  const unavailable = {
    available: false,
    path: '',
    version: '',
    source: '',
    fromPath: false,
    hasCodexHome,
    ...(blockedStorePath ? { blockedPath: blockedStorePath } : {}),
    ...(appxTimedOut ? {
      statusCode: CODEX_APPX_TIMEOUT_CODE,
      statusMessage: CODEX_APPX_TIMEOUT_MESSAGE
    } : blockedStorePath ? {
      statusCode: WINDOWS_STORE_CODEX_ACCESS_DENIED_CODE,
      statusMessage: WINDOWS_STORE_CODEX_ACCESS_DENIED_MESSAGE
    } : {})
  };
  const ttlMs = appxTimedOut ? CODEX_APPX_TIMEOUT_CACHE_TTL_MS : CODEX_BINARY_CACHE_TTL_MS;
  binaryCache.set(cacheKey, { at: now(), ttlMs, value: unavailable });
  return { ...unavailable };
}

export function normalizeCodexModelEntry(m) {
  if (!m || typeof m !== 'object') return null;
  // Preserve EXACT case-sensitive model slug (fallback id / slug)
  const exactSlug = (typeof m.model === 'string' && m.model.trim())
    ? m.model.trim()
    : ((typeof m.id === 'string' && m.id.trim())
      ? m.id.trim()
      : ((typeof m.slug === 'string' && m.slug.trim()) ? m.slug.trim() : ''));
  if (!exactSlug || !isValidCodexModel(exactSlug)) return null;

  const rawDisplayName = (typeof m.displayName === 'string' && m.displayName.trim())
    ? m.displayName.trim()
    : ((typeof m.display_name === 'string' && m.display_name.trim()) ? m.display_name.trim() : exactSlug);
  const displayName = rawDisplayName.replace(/\s*[\u00B7\u2022\u2027\u30FB]\s*/g, ' / ').trim() || exactSlug;
  const description = typeof m.description === 'string' ? m.description.trim() : '';
  const isDefault = Boolean(m.isDefault ?? m.is_default);

  const rawDefaultEffort = typeof m.defaultReasoningEffort === 'string'
    ? m.defaultReasoningEffort.trim()
    : (typeof m.default_reasoning_level === 'string'
      ? m.default_reasoning_level.trim()
      : (typeof m.default_reasoning_effort === 'string' ? m.default_reasoning_effort.trim() : ''));
  const defaultReasoningEffort = isValidReasoningEffort(rawDefaultEffort) ? rawDefaultEffort : '';

  const rawEfforts = Array.isArray(m.supportedReasoningEfforts)
    ? m.supportedReasoningEfforts
    : (Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels : []);
  const seenEfforts = new Set();
  const supportedReasoningEfforts = [];
  for (const item of rawEfforts) {
    const effort = typeof item === 'string'
      ? item.trim()
      : String(item?.reasoningEffort ?? item?.effort ?? '').trim();
    if (!effort || !isValidReasoningEffort(effort) || seenEfforts.has(effort)) continue;
    seenEfforts.add(effort);
    const desc = (item && typeof item === 'object' && typeof item.description === 'string')
      ? item.description.trim()
      : '';
    supportedReasoningEfforts.push({ reasoningEffort: effort, description: desc });
  }

  const defaultServiceTier = normalizeOptionalServiceTier(m.defaultServiceTier ?? m.default_service_tier) ?? '';

  const hasExplicitServiceTiers = Array.isArray(m.supportedServiceTiers)
    || Array.isArray(m.serviceTiers)
    || Array.isArray(m.service_tiers);
  const rawServiceTiers = Array.isArray(m.supportedServiceTiers)
    ? m.supportedServiceTiers
    : (Array.isArray(m.serviceTiers)
      ? m.serviceTiers
      : (Array.isArray(m.service_tiers) ? m.service_tiers : []));
  const seenServiceTiers = new Set();
  const supportedServiceTiers = [];
  for (const item of rawServiceTiers) {
    const tier = normalizeOptionalServiceTier(typeof item === 'string' ? item : item?.serviceTier ?? item?.id ?? item?.tier);
    if (!tier || seenServiceTiers.has(tier)) continue;
    seenServiceTiers.add(tier);
    const rawName = (item && typeof item === 'object' && typeof item.name === 'string')
      ? item.name.trim()
      : '';
    const name = rawName ? rawName.replace(/\s*[\u00B7\u2022\u2027\u30FB]\s*/g, ' / ').trim() : '';
    const rawDesc = (item && typeof item === 'object' && typeof item.description === 'string')
      ? item.description.trim()
      : '';
    const desc = rawDesc ? rawDesc.replace(/\s*[\u00B7\u2022\u2027\u30FB]\s*/g, ' / ').trim() : '';
    supportedServiceTiers.push({ serviceTier: tier, name, description: desc });
  }
  // `additionalSpeedTiers` is deprecated in Codex CLI in favor of `serviceTiers`
  // (e.g. legacy `fast` duplicates `{ id: "priority", name: "Fast" }`). Only fall
  // back to it when the model payload omits `serviceTiers` altogether.
  if (!hasExplicitServiceTiers) {
    const rawAdditionalSpeedTiers = Array.isArray(m.additionalSpeedTiers)
      ? m.additionalSpeedTiers
      : (Array.isArray(m.additional_speed_tiers) ? m.additional_speed_tiers : []);
    for (const item of rawAdditionalSpeedTiers) {
      const tier = normalizeOptionalServiceTier(typeof item === 'string' ? item : item?.id ?? item?.serviceTier);
      if (!tier || seenServiceTiers.has(tier)) continue;
      seenServiceTiers.add(tier);
      supportedServiceTiers.push({ serviceTier: tier, name: '', description: '' });
    }
  }

  let contextWindow = null;
  for (const rawCtx of [m.contextWindow, m.modelContextWindow, m.context_window, m.max_context_window]) {
    if (typeof rawCtx === 'number' && Number.isFinite(rawCtx) && rawCtx > 0) {
      contextWindow = Math.floor(rawCtx);
      break;
    }
  }

  return {
    model: exactSlug,
    displayName,
    description,
    isDefault,
    defaultReasoningEffort,
    supportedReasoningEfforts,
    defaultServiceTier,
    supportedServiceTiers,
    contextWindow
  };
}

function queryCodexAppServer({
  binPath,
  env,
  spawnFn = spawn,
  quotaOnly = false,
  timeoutMs = CODEX_APP_SERVER_TIMEOUT_MS
}) {
  return new Promise(resolvePromise => {
    let settled = false;
    let shuttingDown = false;
    let buf = '';
    let modelsReceived = false;
    let configReceived = false;
    let rawModels = null;
    let rawConfig = null;
    let quota = null;
    const result = () => quotaOnly ? quota : { ok: Array.isArray(rawModels), models: rawModels || [], config: rawConfig };
    let timeoutTimer = null;
    let configGraceTimer = null;
    let shutdownTimer = null;
    let killTimer = null;
    let child = null;

    const clearKillTimer = () => {
      if (killTimer) { clearTimeout(killTimer); killTimer = null; }
    };

    const cleanupTimers = () => {
      if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null; }
      if (configGraceTimer) { clearTimeout(configGraceTimer); configGraceTimer = null; }
      if (shutdownTimer) { clearTimeout(shutdownTimer); shutdownTimer = null; }
      if (!child || child.exitCode !== null || child.signalCode !== null) clearKillTimer();
    };

    const finish = result => {
      if (settled) return;
      settled = true;
      cleanupTimers();
      resolvePromise(result);
    };

    const forceKillChild = () => {
      if (!child || child.killed || child.exitCode !== null || child.signalCode !== null) return;
      clearKillTimer();
      try { child.kill('SIGTERM'); } catch {}
      killTimer = setTimeout(() => {
        killTimer = null;
        if (child && child.exitCode === null && child.signalCode === null) {
          try { child.kill('SIGKILL'); } catch {}
        }
      }, 250);
      if (typeof killTimer.unref === 'function') killTimer.unref();
    };

    const beginShutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      if (configGraceTimer) { clearTimeout(configGraceTimer); configGraceTimer = null; }
      try { child?.stdin?.end(); } catch {}
      shutdownTimer = setTimeout(() => {
        forceKillChild();
        finish(result());
      }, CODEX_SHUTDOWN_GRACE_MS);
      if (typeof shutdownTimer.unref === 'function') shutdownTimer.unref();
    };

    try {
      child = spawnFn(binPath, ['app-server', '--listen', 'stdio://'], {
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false
      });
    } catch {
      finish(result());
      return;
    }

    const safeWrite = obj => {
      try {
        if (child?.stdin && !child.stdin.destroyed && child.stdin.writable) {
          child.stdin.write(JSON.stringify(obj) + '\n');
        }
      } catch {}
    };

    child.stdin?.on('error', () => {
      // Ignore benign EPIPE during rapid teardown
    });

    timeoutTimer = setTimeout(() => {
      forceKillChild();
      finish(result());
    }, timeoutMs);
    if (typeof timeoutTimer.unref === 'function') timeoutTimer.unref();

    const handleLine = line => {
      if (!line || shuttingDown) return;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.id === 1) {
        if (msg.error) {
          beginShutdown();
          return;
        }
        safeWrite({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
        if (quotaOnly) {
          safeWrite({ jsonrpc: '2.0', id: 2, method: 'account/rateLimits/read' });
          return;
        }
        safeWrite({ jsonrpc: '2.0', id: 2, method: 'model/list', params: { limit: 100, includeHidden: false } });
        safeWrite({ jsonrpc: '2.0', id: 3, method: 'config/read', params: {} });
        return;
      }

      if (msg.id === 2) {
        if (quotaOnly) {
          if (!msg.error) {
            const { rateLimits, rateLimitsByLimitId } = msg.result || {};
            const legacy = rateLimits?.limitId == null || rateLimits.limitId === 'codex' ? rateLimits : null;
            quota = normalizeCodexRateLimits(rateLimitsByLimitId?.codex ?? legacy);
          }
          beginShutdown();
          return;
        }
        modelsReceived = true;
        if (!msg.error && msg.result) {
          const list = Array.isArray(msg.result.data)
            ? msg.result.data
            : (Array.isArray(msg.result.models) ? msg.result.models : (Array.isArray(msg.result) ? msg.result : null));
          if (list) rawModels = list;
        }
        if (configReceived) {
          beginShutdown();
        } else {
          configGraceTimer = setTimeout(() => beginShutdown(), CODEX_CONFIG_WAIT_GRACE_MS);
          if (typeof configGraceTimer.unref === 'function') configGraceTimer.unref();
        }
        return;
      }

      if (msg.id === 3) {
        configReceived = true;
        if (!msg.error && msg.result && typeof msg.result === 'object') {
          rawConfig = msg.result.config && typeof msg.result.config === 'object'
            ? msg.result.config
            : msg.result;
        }
        if (modelsReceived) {
          beginShutdown();
        }
      }
    };

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', chunk => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        handleLine(line.trim());
      }
    });

    child.stderr?.on('data', () => {
      // Drain stderr so the child cannot block on a full pipe buffer.
    });

    child.once('exit', () => {
      clearKillTimer();
    });

    child.once('error', () => {
      clearKillTimer();
      finish(result());
    });

    child.once('close', () => {
      clearKillTimer();
      const trailing = buf.trim();
      if (trailing && !shuttingDown) handleLine(trailing);
      finish(result());
    });

    safeWrite({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        clientInfo: { name: 'agy-powertools', version: '2.18.0' },
        capabilities: { experimentalApi: true }
      }
    });
  });
}

function extractSafeRpcConfig(rawConfig) {
  if (!rawConfig || typeof rawConfig !== 'object') {
    return { model: '', reasoningEffort: '', serviceTier: '', contextWindow: null };
  }
  const model = (typeof rawConfig.model === 'string' && isValidCodexModel(rawConfig.model))
    ? rawConfig.model.trim()
    : '';
  const reasoningEffort = (typeof rawConfig.model_reasoning_effort === 'string' && isValidReasoningEffort(rawConfig.model_reasoning_effort))
    ? rawConfig.model_reasoning_effort.trim()
    : '';
  const serviceTier = normalizeOptionalServiceTier(rawConfig.service_tier) ?? '';
  const rawCtx = rawConfig.model_context_window;
  const contextWindow = (typeof rawCtx === 'number' && Number.isFinite(rawCtx) && rawCtx > 0)
    ? Math.floor(rawCtx)
    : null;
  return { model, reasoningEffort, serviceTier, contextWindow };
}

function deduplicateModels(rawList) {
  const seen = new Set();
  const out = [];
  for (const item of rawList || []) {
    const normalized = normalizeCodexModelEntry(item);
    if (!normalized) continue;
    // Exact case-sensitive deduplication
    if (seen.has(normalized.model)) continue;
    seen.add(normalized.model);
    out.push(normalized);
  }
  return out;
}

function parseVisibleCodexModels(raw) {
  const parsed = JSON.parse(raw);
  const rawList = Array.isArray(parsed?.models)
    ? parsed.models
    : (Array.isArray(parsed?.data) ? parsed.data : (Array.isArray(parsed) ? parsed : []));
  const visibleList = rawList.filter(item => item && item.hidden !== true && item.visibility !== 'hide' && item.visibility !== 'hidden');
  return deduplicateModels(visibleList);
}

export function readCodexModelsCache({
  home = homedir(),
  env = process.env,
  existsFn = existsSync,
  readFileFn = readFileSync,
  statFn
} = {}) {
  try {
    const cachePath = join(resolveCodexHome({ home, env }), 'models_cache.json');
    if (!safeExists(existsFn, cachePath)) return { ok: false, models: [] };
    if (typeof statFn === 'function' || readFileFn === readFileSync) {
      const stat = typeof statFn === 'function' ? statFn : statSync;
      if (stat(cachePath).size > CODEX_MODELS_CACHE_MAX_BYTES) return { ok: false, models: [] };
    }

    const raw = String(readFileFn(cachePath, 'utf8') || '');
    if (raw.length > CODEX_MODELS_CACHE_MAX_BYTES || Buffer.byteLength(raw, 'utf8') > CODEX_MODELS_CACHE_MAX_BYTES) {
      return { ok: false, models: [] };
    }
    const models = parseVisibleCodexModels(raw);
    return { ok: models.length > 0, models };
  } catch {
    return { ok: false, models: [] };
  }
}

export async function listCodexModels(opts = {}) {
  const {
    force = false,
    home = homedir(),
    env = process.env,
    platform = process.platform,
    arch = process.arch,
    existsFn = existsSync,
    readFileFn = readFileSync,
    statFn,
    execFn = execProcess,
    spawnFn = spawn,
    detectFn,
    now = () => Date.now()
  } = opts;

  const cacheKey = buildCacheKey({ platform, arch, home, env });
  if (!force) {
    const cached = modelsCache.get(cacheKey);
    const ttl = cached?.ttlMs || CODEX_MODELS_CACHE_TTL_MS;
    if (cached && now() - cached.at < ttl) {
      return structuredClone(cached.value);
    }
  }

  const detected = typeof detectFn === 'function'
    ? await detectFn({ force, home, env, platform, arch, existsFn, execFn, spawnFn, now })
    : await detectCodexBinary({ force, home, env, platform, arch, existsFn, execFn, spawnFn, now });

  if (!detected?.available) {
    const unavailable = {
      available: false,
      path: '',
      version: '',
      source: '',
      fromPath: false,
      hasCodexHome: Boolean(detected?.hasCodexHome),
      catalogSource: '',
      defaultModel: '',
      defaultEffort: '',
      defaultServiceTier: '',
      defaultContextWindow: null,
      models: [],
      ...(typeof detected?.blockedPath === 'string' && detected.blockedPath ? { blockedPath: detected.blockedPath } : {}),
      ...(typeof detected?.statusCode === 'string' && detected.statusCode ? { statusCode: detected.statusCode } : {}),
      ...(typeof detected?.statusMessage === 'string' && detected.statusMessage ? { statusMessage: detected.statusMessage } : {})
    };
    if (unavailable.statusCode === CODEX_APPX_TIMEOUT_CODE) {
      // Let the binary cache control when the next request retries detection.
      modelsCache.delete(cacheKey);
    } else {
      modelsCache.set(cacheKey, { at: now(), ttlMs: CODEX_MODELS_CACHE_TTL_MS, value: unavailable });
    }
    return structuredClone(unavailable);
  }

  const configDefaults = readCodexConfigDefaults({ home, env, existsFn, readFileFn });
  let models = [];
  let catalogSource = '';
  let rpcConfig = { model: '', reasoningEffort: '', serviceTier: '', contextWindow: null };
  const childEnv = await buildCodexChildEnv(env, { home });

  // Primary discovery: short-lived app-server JSON-RPC 2.0 over stdio
  const appServerRes = await queryCodexAppServer({
    binPath: detected.path,
    env: childEnv,
    spawnFn,
    timeoutMs: CODEX_APP_SERVER_TIMEOUT_MS
  });
  rpcConfig = extractSafeRpcConfig(appServerRes.config);
  if (appServerRes.ok && appServerRes.models.length > 0) {
    models = deduplicateModels(appServerRes.models);
    if (models.length > 0) catalogSource = 'app-server';
  }

  // Fast fallback: `codex debug models`
  if (models.length === 0) {
    const debugRes = await execFn(detected.path, ['debug', 'models'], {
      env: childEnv,
      timeoutMs: CODEX_DEBUG_MODELS_TIMEOUT_MS,
      maxBytes: MAX_DEBUG_MODELS_BYTES,
      spawnFn
    });
    if (debugRes?.ok && debugRes.stdout) {
      try {
        models = parseVisibleCodexModels(debugRes.stdout);
        if (models.length > 0) catalogSource = 'debug-models';
      } catch {
        // Ignore parse failure and fall through to the local cache.
      }
    }
  }

  if (models.length === 0) {
    const localCache = readCodexModelsCache({ home, env, existsFn, readFileFn, statFn });
    if (localCache.ok) {
      models = localCache.models;
      catalogSource = 'models-cache';
    }
  }

  const flaggedDefault = models.find(m => m.isDefault);
  const defaultModel = rpcConfig.model || configDefaults.model || flaggedDefault?.model || '';
  const matchedDefault = defaultModel
    ? (models.find(m => m.model === defaultModel)
      || models.find(m => m.model.toLowerCase() === defaultModel.toLowerCase()))
    : flaggedDefault;
  const defaultEffort = rpcConfig.reasoningEffort
    || configDefaults.reasoningEffort
    || matchedDefault?.defaultReasoningEffort
    || flaggedDefault?.defaultReasoningEffort
    || '';
  const defaultServiceTier = rpcConfig.serviceTier
    || configDefaults.serviceTier
    || matchedDefault?.defaultServiceTier
    || flaggedDefault?.defaultServiceTier
    || '';
  const defaultContextWindow = rpcConfig.contextWindow
    || configDefaults.contextWindow
    || matchedDefault?.contextWindow
    || flaggedDefault?.contextWindow
    || null;

  // Static fallback: report the configured model and its desktop effort options.
  if (models.length === 0 && defaultModel) {
    const effortTokens = readCodexDesktopEnabledEfforts({ home, env, existsFn, readFileFn });
    if (defaultEffort && !effortTokens.includes(defaultEffort)) {
      effortTokens.unshift(defaultEffort);
    }
    models.push({
      model: defaultModel,
      displayName: defaultModel,
      description: '',
      isDefault: true,
      defaultReasoningEffort: defaultEffort,
      supportedReasoningEfforts: effortTokens.map(effort => ({ reasoningEffort: effort, description: '' })),
      defaultServiceTier,
      supportedServiceTiers: defaultServiceTier ? [{ serviceTier: defaultServiceTier, name: '', description: '' }] : [],
      contextWindow: defaultContextWindow
    });
    catalogSource = 'config-toml';
  }

  const payload = {
    available: true,
    path: detected.path,
    version: detected.version,
    source: detected.source,
    fromPath: Boolean(detected.fromPath),
    hasCodexHome: Boolean(detected.hasCodexHome),
    catalogSource,
    defaultModel,
    defaultEffort,
    defaultServiceTier,
    defaultContextWindow,
    models
  };
  const ttlMs = catalogSource === 'config-toml' ? CODEX_MODELS_DEGRADED_CACHE_TTL_MS : CODEX_MODELS_CACHE_TTL_MS;
  modelsCache.set(cacheKey, { at: now(), ttlMs, value: payload });
  return structuredClone(payload);
}

export function buildCodexResumeCommand({ binPath = '', fromPath = false, sessionId = '' } = {}) {
  const cleanId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanId || !isValidCodexSessionId(cleanId)) return '';
  if (fromPath) {
    return `codex resume ${cleanId}`;
  }
  const cleanBin = typeof binPath === 'string' ? binPath.trim() : '';
  if (!cleanBin) {
    return `codex resume ${cleanId}`;
  }
  return `"${cleanBin.replaceAll('"', '\\"')}" resume ${cleanId}`;
}

function mapPermissionToSandbox(permission) {
  if (permission === 'full-access') return 'danger-full-access';
  if (permission === 'workspace-write' || permission === 'workspace-exec') {
    return 'workspace-write';
  }
  return 'read-only';
}

function normalizeRelativeFilePath(cwd, filePath) {
  const raw = typeof filePath === 'string' ? filePath.trim() : '';
  if (!raw) return '';
  if (isAbsolute(raw) && cwd) {
    try {
      const rel = relative(resolve(cwd), resolve(raw)).replaceAll('\\', '/');
      if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel;
    } catch {}
  }
  return raw.replaceAll('\\', '/').replace(/^\.\//, '');
}

function parseOptionalNonNegInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

function countContentLines(text) {
  if (typeof text !== 'string' || !text) return 0;
  const normalized = text.endsWith('\r\n')
    ? text.slice(0, -2)
    : (text.endsWith('\n') ? text.slice(0, -1) : text);
  if (!normalized) return 1;
  return normalized.split(/\r?\n/).length;
}

function formatSyntheticPatchDiff(content, prefix) {
  if (typeof content !== 'string' || !content) return '';
  const preview = content.length > MAX_TOOL_OUTPUT_PREVIEW_CHARS
    ? content.slice(0, MAX_TOOL_OUTPUT_PREVIEW_CHARS)
    : content;
  const normalized = preview.endsWith('\r\n')
    ? preview.slice(0, -2)
    : (preview.endsWith('\n') ? preview.slice(0, -1) : preview);
  return normalized.split(/\r?\n/).map(line => `${prefix}${line}`).join('\n');
}

function countDiffLines(diffText) {
  if (typeof diffText !== 'string' || !diffText) return { added: 0, removed: 0 };
  let added = 0;
  let removed = 0;
  let inHunk = false;
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    if (line.startsWith('*** ')) continue;
    if (/^(?:\+\+\+|---)(?:\s|$)/.test(line)) {
      if (!inHunk || /^(?:\+\+\+|---)\s/.test(line)) {
        inHunk = false;
        continue;
      }
    }
    if (line.startsWith('+')) added += 1;
    else if (line.startsWith('-')) removed += 1;
  }
  return { added, removed };
}

function normalizeFileChangeKind(rawKind) {
  const k = typeof rawKind === 'string' ? rawKind.trim().toLowerCase() : '';
  if (k === 'add' || k === 'added' || k === 'create' || k === 'created') return 'add';
  if (k === 'delete' || k === 'deleted' || k === 'remove' || k === 'removed') return 'delete';
  if (k === 'update' || k === 'updated' || k === 'modify' || k === 'modified' || k === 'edit' || k === 'edited') return 'update';
  return k;
}

function fileChangePathKey(relPath) {
  const norm = typeof relPath === 'string' ? relPath.trim().replaceAll('\\', '/').replace(/^\.\//, '') : '';
  if (!norm) return '';
  return (process.platform === 'win32' || /^[A-Za-z]:\//.test(norm)) ? norm.toLowerCase() : norm;
}

function formatFileChangeSummary(relPath, { hasCounts = false, added = 0, removed = 0, kind = '' } = {}) {
  const label = relPath || 'file';
  if (hasCounts) return `${label} (+${added} -${removed})`;
  const cleanKind = typeof kind === 'string' ? kind.trim() : '';
  return cleanKind ? `${label} (${cleanKind})` : label;
}

function parseApplyPatchInput(patchText, cwd = '', callId = '') {
  if (typeof patchText !== 'string' || !patchText.includes('*** ')) return [];
  const entries = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    const diff = current.lines.join('\n').trimEnd();
    let added = 0;
    let removed = 0;
    let hasCounts = false;
    if (current.kind === 'add') {
      const counted = countDiffLines(diff);
      added = counted.added;
      removed = 0;
      hasCounts = diff.length > 0;
    } else if (current.kind === 'update') {
      if (diff.length > 0) {
        const counted = countDiffLines(diff);
        added = counted.added;
        removed = counted.removed;
        hasCounts = true;
      }
    }
    const relPath = normalizeRelativeFilePath(cwd, current.rawPath);
    const moveRel = current.movePath ? normalizeRelativeFilePath(cwd, current.movePath) : '';
    const keys = [fileChangePathKey(relPath), moveRel ? fileChangePathKey(moveRel) : ''].filter(Boolean);
    if (keys.length > 0 && (hasCounts || diff)) {
      entries.push({
        id: callId,
        kind: current.kind,
        keys,
        added,
        removed,
        hasCounts,
        diff,
        consumed: false
      });
    }
    current = null;
  };
  for (const line of patchText.split(/\r?\n/)) {
    if (line.startsWith('*** Begin Patch') || line.startsWith('*** End Patch')) {
      flush();
      continue;
    }
    if (line.startsWith('*** Update File:')) {
      flush();
      current = { kind: 'update', rawPath: line.slice('*** Update File:'.length).trim(), movePath: '', lines: [] };
      continue;
    }
    if (line.startsWith('*** Add File:')) {
      flush();
      current = { kind: 'add', rawPath: line.slice('*** Add File:'.length).trim(), movePath: '', lines: [] };
      continue;
    }
    if (line.startsWith('*** Delete File:')) {
      flush();
      current = { kind: 'delete', rawPath: line.slice('*** Delete File:'.length).trim(), movePath: '', lines: [] };
      continue;
    }
    if (current && line.startsWith('*** Move to:')) {
      current.movePath = line.slice('*** Move to:'.length).trim();
      continue;
    }
    if (current && line.startsWith('*** End of File')) continue;
    if (current) current.lines.push(line);
  }
  flush();
  return entries;
}

function parseRolloutFileChangeMap(changesMap, { cwd = '', itemId = '' } = {}) {
  if (!changesMap || typeof changesMap !== 'object' || Array.isArray(changesMap)) return [];
  const entries = [];
  for (const [rawPath, rawDetail] of Object.entries(changesMap)) {
    if (!rawDetail || typeof rawDetail !== 'object') continue;
    // Support both { type: 'update', unified_diff } and nested { update: { unified_diff } } / { add: { content } }
    let kind = normalizeFileChangeKind(rawDetail.type || rawDetail.kind || '');
    let detail = rawDetail;
    if (!kind) {
      if (rawDetail.update && typeof rawDetail.update === 'object') { kind = 'update'; detail = rawDetail.update; }
      else if (rawDetail.add && typeof rawDetail.add === 'object') { kind = 'add'; detail = rawDetail.add; }
      else if (rawDetail.delete && typeof rawDetail.delete === 'object') { kind = 'delete'; detail = rawDetail.delete; }
    }
    let added = parseOptionalNonNegInt(detail.added ?? detail.added_lines ?? detail.addedLines);
    let removed = parseOptionalNonNegInt(detail.removed ?? detail.removed_lines ?? detail.removedLines);
    let diff = typeof detail.unified_diff === 'string'
      ? detail.unified_diff
      : (typeof detail.unifiedDiff === 'string'
        ? detail.unifiedDiff
        : (typeof detail.diff === 'string' ? detail.diff : ''));
    let hasCounts = added !== null && removed !== null;
    if (!hasCounts) {
      if (diff) {
        const counted = countDiffLines(diff);
        added = added ?? counted.added;
        removed = removed ?? counted.removed;
        hasCounts = true;
      } else if (kind === 'add' && typeof detail.content === 'string') {
        added = added ?? countContentLines(detail.content);
        removed = removed ?? 0;
        hasCounts = true;
        diff = formatSyntheticPatchDiff(detail.content, '+');
      } else if (kind === 'delete' && typeof detail.content === 'string') {
        added = added ?? 0;
        removed = removed ?? countContentLines(detail.content);
        hasCounts = true;
        diff = formatSyntheticPatchDiff(detail.content, '-');
      }
    }
    const relPath = normalizeRelativeFilePath(cwd, rawPath);
    const moveRaw = typeof detail.move_path === 'string'
      ? detail.move_path
      : (typeof detail.movePath === 'string' ? detail.movePath : '');
    const moveRel = moveRaw ? normalizeRelativeFilePath(cwd, moveRaw) : '';
    const keys = [fileChangePathKey(relPath), moveRel ? fileChangePathKey(moveRel) : ''].filter(Boolean);
    if (keys.length > 0 && (hasCounts || diff)) {
      entries.push({
        id: itemId,
        kind,
        keys,
        added: Math.max(0, added ?? 0),
        removed: Math.max(0, removed ?? 0),
        hasCounts,
        diff,
        consumed: false
      });
    }
  }
  return entries;
}

export function parseRolloutFileChangesChunk(text, cwd = '') {
  const fileChangeEntries = [];
  const applyPatchEntries = [];
  if (typeof text !== 'string' || !text) return { fileChangeEntries, applyPatchEntries };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const maybeFileChange = line.includes('FileChange') || line.includes('patch_apply');
    const maybeApplyPatch = line.includes('apply_patch') && line.includes('Begin Patch');
    if (!maybeFileChange && !maybeApplyPatch) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const payload = obj?.payload;
    if (!payload || typeof payload !== 'object') continue;
    if (payload.type === 'item_completed' && payload.item?.type === 'FileChange' && payload.item.changes) {
      const itemId = typeof payload.item.id === 'string' ? payload.item.id : '';
      fileChangeEntries.push(...parseRolloutFileChangeMap(payload.item.changes, { cwd, itemId }));
      continue;
    }
    if (payload.type === 'patch_apply_end' && payload.changes && typeof payload.changes === 'object') {
      const callId = typeof payload.call_id === 'string' ? payload.call_id : '';
      fileChangeEntries.push(...parseRolloutFileChangeMap(payload.changes, { cwd, itemId: callId }));
      continue;
    }
    if (
      (payload.type === 'custom_tool_call' || payload.type === 'function_call')
      && payload.name === 'apply_patch'
    ) {
      const callId = typeof payload.call_id === 'string' ? payload.call_id : (typeof payload.id === 'string' ? payload.id : '');
      let patchInput = typeof payload.input === 'string' ? payload.input : '';
      if (!patchInput && typeof payload.arguments === 'string') {
        try {
          const parsedArgs = JSON.parse(payload.arguments);
          patchInput = typeof parsedArgs?.input === 'string'
            ? parsedArgs.input
            : (typeof parsedArgs?.patch === 'string' ? parsedArgs.patch : '');
        } catch {
          patchInput = payload.arguments;
        }
      }
      if (patchInput) {
        applyPatchEntries.push(...parseApplyPatchInput(patchInput, cwd, callId));
      }
    }
  }
  return { fileChangeEntries, applyPatchEntries };
}

function readFileChunkFromOffset(targetPath, offset, { maxBytes = ROLLOUT_MAX_TAIL_BYTES, eofFlush = false } = {}) {
  let fd = null;
  try {
    fd = openSync(targetPath, 'r');
    const size = fstatSync(fd).size;
    let startOffset = Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
    if (size < startOffset) startOffset = 0;
    if (size <= startOffset) return { text: '', nextOffset: startOffset, size };
    const toRead = Math.min(size - startOffset, maxBytes);
    const buf = Buffer.allocUnsafe(toRead);
    let totalRead = 0;
    while (totalRead < toRead) {
      const n = readSync(fd, buf, totalRead, toRead - totalRead, startOffset + totalRead);
      if (n <= 0) break;
      totalRead += n;
    }
    if (totalRead <= 0) return { text: '', nextOffset: startOffset, size };
    const slice = buf.subarray(0, totalRead);
    const lastNl = slice.lastIndexOf(0x0a);
    if (lastNl >= 0) {
      return {
        text: slice.subarray(0, lastNl + 1).toString('utf8'),
        nextOffset: startOffset + lastNl + 1,
        size
      };
    }
    if (eofFlush || totalRead >= maxBytes) {
      return {
        text: slice.toString('utf8'),
        nextOffset: startOffset + totalRead,
        size
      };
    }
    return { text: '', nextOffset: startOffset, size };
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try { closeSync(fd); } catch {}
    }
  }
}

function extractItemText(item) {
  if (!item || typeof item !== 'object') return '';
  if (typeof item.text === 'string' && item.text) return item.text;
  const parts = [];
  for (const field of [item.summary, item.content]) {
    if (typeof field === 'string' && field) {
      parts.push(field);
    } else if (Array.isArray(field)) {
      for (const entry of field) {
        if (typeof entry === 'string' && entry) parts.push(entry);
        else if (entry && typeof entry === 'object' && typeof entry.text === 'string' && entry.text) {
          parts.push(entry.text);
        }
      }
    }
  }
  return parts.join('\n').trim();
}

function extractContextWindowFromEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;
  for (const candidate of [
    ev.model_context_window,
    ev.modelContextWindow,
    ev.context_window,
    ev.contextWindow,
    ev.payload?.model_context_window,
    ev.payload?.modelContextWindow,
    ev.payload?.info?.model_context_window,
    ev.payload?.info?.modelContextWindow,
    ev.info?.model_context_window,
    ev.info?.modelContextWindow,
    ev.info?.context_window,
    ev.info?.contextWindow
  ]) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
      return Math.floor(candidate);
    }
  }
  return null;
}

export function inferContextWindowLimit(model = '') {
  const raw = typeof model === 'string' ? model.trim() : String(model ?? '').trim();
  if (!raw) return 200_000;
  const slug = raw.includes('::') ? raw.slice(raw.lastIndexOf('::') + 2).trim() : raw;
  const m = slug.toLowerCase();
  if (!m) return 200_000;
  if (MILLION_CONTEXT_MODEL_RE.test(m.split('/').at(-1))) return 1_000_000;
  if (/gemini/.test(m)) return 1_000_000;
  if (/gpt[-_ ]?4\.1/.test(m)) return 1_000_000;
  if (/gpt[-_ ]?[56]|codex|(?:\b|[-_/:])o[34](?:$|[-_.:/])/.test(m)) return 258_400;
  if (/gpt[-_ ]?4o/.test(m)) return 128_000;
  if (/claude/.test(m)) return 200_000;
  if (/glm[-_ ]?5|qwen3|kimi/.test(m)) return 200_000;
  if (/deepseek|glm|qwen|minimax/.test(m)) return 128_000;
  return 200_000;
}

const CODEX_NON_TOOL_ITEMS = new Set(['reasoning', 'agent_message', 'user_message', 'error']);

function isCodexToolItem(type) {
  return Boolean(type) && !CODEX_NON_TOOL_ITEMS.has(type);
}

function normalizeCodexTokenUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inputTokens = Math.max(0, Math.round(Number(raw.input_tokens ?? raw.inputTokens ?? 0) || 0));
  const cachedInputTokens = Math.max(0, Math.round(Number(raw.cached_input_tokens ?? raw.cachedInputTokens ?? 0) || 0));
  const outputTokens = Math.max(0, Math.round(Number(raw.output_tokens ?? raw.outputTokens ?? 0) || 0));
  const rawTotal = Math.max(0, Math.round(Number(raw.total_tokens ?? raw.totalTokens ?? 0) || 0));
  const totalTokens = rawTotal > 0 ? rawTotal : (inputTokens + outputTokens);
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    totalTokens
  };
}

function parseTokenCountEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;
  let info = null;
  if (ev.type === 'event_msg' && ev.payload?.type === 'token_count') {
    info = ev.payload.info;
  } else if (ev.type === 'token_count') {
    info = ev.info ?? ev.payload?.info ?? null;
  }
  if (!info || typeof info !== 'object') return null;

  const lastRaw = info.last_token_usage ?? info.lastTokenUsage;
  const totalRaw = info.total_token_usage ?? info.totalTokenUsage;
  const maxRaw = info.model_context_window
    ?? info.modelContextWindow
    ?? info.context_window
    ?? info.contextWindow;
  const maxTokens = (typeof maxRaw === 'number' && Number.isFinite(maxRaw) && maxRaw > 0)
    ? Math.floor(maxRaw)
    : null;
  const lastUsage = normalizeCodexTokenUsage(lastRaw);
  const totalUsage = normalizeCodexTokenUsage(totalRaw);
  return { lastUsage, totalUsage, maxTokens };
}

function buildRolloutContextResult({ path = '', lastUsage, totalUsage = null, maxTokens = null }) {
  if (!lastUsage || lastUsage.inputTokens <= 0) return null;
  const usedTokens = lastUsage.inputTokens;
  const cachedTokens = Math.min(usedTokens, lastUsage.cachedInputTokens);
  const newInputTokens = Math.max(0, usedTokens - cachedTokens);
  const resolvedMax = (typeof maxTokens === 'number' && Number.isFinite(maxTokens) && maxTokens > 0)
    ? Math.floor(maxTokens)
    : null;
  const usedPercent = (resolvedMax && resolvedMax > 0)
    ? Math.min(100, Math.round((usedTokens / resolvedMax) * 1000) / 10)
    : 0;
  const cacheHitPercent = (usedTokens > 0 && cachedTokens > 0)
    ? Math.min(100, Math.round((cachedTokens / usedTokens) * 1000) / 10)
    : 0;
  return {
    path,
    usedTokens,
    cachedTokens,
    newInputTokens,
    maxTokens: resolvedMax,
    cacheHitPercent,
    usedPercent,
    totalUsage
  };
}

function listDirEntriesDesc(dirPath) {
  try {
    return readdirSync(dirPath, { withFileTypes: true })
      .sort((a, b) => b.name.localeCompare(a.name));
  } catch {
    return [];
  }
}

function isRolloutFileForThread(name, threadId) {
  if (typeof name !== 'string' || !name.endsWith('.jsonl')) return false;
  return name.endsWith(`-${threadId}.jsonl`) || name.includes(`${threadId}.jsonl`);
}

function resolveCodexSessionsDir({ codexHome, home, env }) {
  const resolvedHome = (typeof codexHome === 'string' && codexHome.trim())
    ? codexHome.trim()
    : resolveCodexHome({ home, env });
  return join(resolvedHome, 'sessions');
}

function findCodexRolloutFile({ threadId, sessionsDir }) {
  if (!sessionsDir || !safeExists(existsSync, sessionsDir)) return '';
  const topEntries = listDirEntriesDesc(sessionsDir);
  if (!topEntries.length) return '';

  const yearDirs = topEntries
    .filter(e => e.isDirectory() && /^\d{4}$/.test(e.name))
    .slice(0, ROLLOUT_MAX_YEAR_DIRS);
  let daysScanned = 0;

  for (const yearEntry of yearDirs) {
    if (daysScanned >= ROLLOUT_MAX_DAY_DIRS) break;
    const yearDir = join(sessionsDir, yearEntry.name);
    const monthEntries = listDirEntriesDesc(yearDir).filter(e => e.isDirectory());
    for (const monthEntry of monthEntries) {
      if (daysScanned >= ROLLOUT_MAX_DAY_DIRS) break;
      const monthDir = join(yearDir, monthEntry.name);
      const monthChildren = listDirEntriesDesc(monthDir);
      const dayEntries = monthChildren.filter(e => e.isDirectory());
      for (const dayEntry of dayEntries) {
        if (daysScanned >= ROLLOUT_MAX_DAY_DIRS) break;
        daysScanned += 1;
        const dayDir = join(monthDir, dayEntry.name);
        const files = listDirEntriesDesc(dayDir);
        for (const fileEntry of files) {
          if (!fileEntry.isDirectory() && isRolloutFileForThread(fileEntry.name, threadId)) {
            return join(dayDir, fileEntry.name);
          }
        }
      }
      for (const fileEntry of monthChildren) {
        if (!fileEntry.isDirectory() && isRolloutFileForThread(fileEntry.name, threadId)) {
          return join(monthDir, fileEntry.name);
        }
      }
    }
  }

  for (const entry of topEntries) {
    if (!entry.isDirectory() && isRolloutFileForThread(entry.name, threadId)) {
      return join(sessionsDir, entry.name);
    }
  }

  return '';
}

function readFileTailUtf8(filePath, maxBytes) {
  let fd;
  try {
    fd = openSync(filePath, 'r');
    const st = fstatSync(fd);
    if (!st.isFile() || st.size <= 0) {
      return { text: '', truncated: false, size: 0 };
    }
    const size = st.size;
    const startOffset = size > maxBytes ? size - maxBytes : 0;
    const readLen = size - startOffset;
    const buf = Buffer.allocUnsafe(readLen);
    let offset = 0;
    while (offset < readLen) {
      const bytesRead = readSync(fd, buf, offset, readLen - offset, startOffset + offset);
      if (bytesRead <= 0) break;
      offset += bytesRead;
    }
    let text = buf.subarray(0, offset).toString('utf8');
    const truncated = startOffset > 0;
    if (truncated) {
      const firstNewline = text.indexOf('\n');
      text = firstNewline >= 0 ? text.slice(firstNewline + 1) : '';
    }
    return { text, truncated, size };
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
}

function normalizeCodexRateLimits(limits) {
  if (!limits) return null;
  const quota = {};
  for (const window of [limits.primary, limits.secondary]) {
    const minutes = window?.window_minutes ?? window?.windowDurationMins;
    const used = window?.used_percent ?? window?.usedPercent;
    const resetsAt = window?.resets_at ?? window?.resetsAt;
    const key = minutes === 300 ? 'fiveHour' : minutes === 10080 ? 'weekly' : '';
    if (!key || !Number.isFinite(used) || quota[key]) continue;
    quota[key] = {
      remainingFraction: Math.max(0, Math.min(1, 1 - used / 100)),
      resetsAt: Number.isFinite(resetsAt) && resetsAt > 0 ? resetsAt : null
    };
  }
  return quota.fiveHour || quota.weekly ? quota : null;
}

export function parseCodexRolloutQuota(text) {
  let latest = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('rate_limits')) continue;
    try {
      const event = JSON.parse(line);
      const limits = event?.payload?.rate_limits;
      const observedAt = Date.parse(event?.timestamp);
      if (!limits || (limits.limit_id != null && limits.limit_id !== 'codex') || !Number.isFinite(observedAt) || observedAt < (latest?.observedAt ?? 0)) continue;
      const quota = normalizeCodexRateLimits(limits);
      if (quota) latest = { quota, observedAt };
    } catch { /* A rollout can end with a partially written line. */ }
  }
  return latest;
}

function readRecentCodexQuota({ home, env, now }) {
  const sessions = resolveCodexSessionsDir({ home, env });
  const date = new Date(now);
  let latest = null;
  // Rollout directories use the local date. Include yesterday across midnight.
  for (let day = 0; day < 2; day++) {
    const folder = join(sessions, String(date.getFullYear()), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0'));
    const paths = listDirEntriesDesc(folder)
      .filter(entry => entry.isFile() && /^rollout-.*\.jsonl$/.test(entry.name))
      .slice(0, 12);
    for (const entry of paths) {
      const tail = readFileTailUtf8(join(folder, entry.name), ROLLOUT_TAIL_BYTES);
      const sample = tail && parseCodexRolloutQuota(tail.text);
      if (sample && sample.observedAt > (latest?.observedAt ?? 0)) latest = sample;
    }
    date.setDate(date.getDate() - 1);
  }
  return latest;
}

export function createCodexQuotaReader({
  home = homedir(), env = process.env, platform = process.platform, now = Date.now,
  detectBinary = detectCodexBinary, spawnFn = spawn
} = {}) {
  const staleMs = 5 * 60_000;
  const rpcIntervalMs = 3 * 60_000;
  let lastScan = -Infinity;
  let lastRpc = -Infinity;
  let sample = null;
  let inFlight = null;

  function current(time) {
    if (!sample || time - sample.observedAt >= staleMs) return null;
    const live = Object.entries(sample.quota).filter(([, window]) => !window.resetsAt || window.resetsAt * 1000 > time);
    return live.length ? Object.fromEntries(live) : null;
  }

  async function refresh({ force, finishedAt, ephemeral }) {
    const time = now();
    if (force || finishedAt || time - lastScan >= 60_000) {
      lastScan = time;
      const rollout = readRecentCodexQuota({ home, env, now: time });
      if (rollout && rollout.observedAt > (sample?.observedAt ?? 0)) sample = rollout;
    }
    const quota = current(time);
    const expired = sample && Object.keys(sample.quota).length > Object.keys(quota || {}).length;
    const missingWorkerSample = finishedAt && lastRpc < finishedAt && (sample?.observedAt ?? 0) < finishedAt - 30_000;
    if ((force || ephemeral || !quota || expired || missingWorkerSample) && time - lastRpc >= rpcIntervalMs) {
      lastRpc = time;
      const binary = await detectBinary({ home, env, platform });
      if (binary?.available && binary.path) {
        const childEnv = await buildCodexChildEnv(env, { home });
        const fetched = await queryCodexAppServer({ binPath: binary.path, env: childEnv, spawnFn, quotaOnly: true });
        if (fetched) sample = { quota: fetched, observedAt: now() };
      }
    }
    return current(now());
  }

  return function readCodexQuota(opts = {}) {
    if (inFlight) {
      return opts.finishedAt && opts.finishedAt > lastScan
        ? inFlight.then(() => readCodexQuota(opts))
        : inFlight;
    }
    inFlight = refresh(opts).catch(() => current(now())).finally(() => { inFlight = null; });
    return inFlight;
  };
}

function parseRolloutTailForTokenCount(text, targetPath) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  let foundLastUsage = null;
  let foundTotalUsage = null;
  let foundMaxTokens = null;

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (!line) continue;
    const hasTokenCount = line.includes('token_count');
    const hasContextWindow = line.includes('model_context_window') || line.includes('context_window');
    if (!hasTokenCount && !hasContextWindow) continue;

    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    let parsed = null;
    if (hasTokenCount) {
      parsed = parseTokenCountEvent(obj);
      if (parsed) {
        if (parsed.maxTokens !== null && foundMaxTokens === null) {
          foundMaxTokens = parsed.maxTokens;
        }
        if (!foundLastUsage && parsed.lastUsage && parsed.lastUsage.inputTokens > 0) {
          foundLastUsage = parsed.lastUsage;
          foundTotalUsage = parsed.totalUsage;
        }
        if (foundLastUsage && foundMaxTokens !== null) {
          break;
        }
      }
    }
    if (!parsed && foundMaxTokens === null) {
      const evCtx = extractContextWindowFromEvent(obj);
      if (evCtx !== null) {
        foundMaxTokens = evCtx;
        if (foundLastUsage) break;
      }
    }
  }

  return buildRolloutContextResult({
    path: targetPath,
    lastUsage: foundLastUsage,
    totalUsage: foundTotalUsage,
    maxTokens: foundMaxTokens
  });
}

export function readCodexRolloutContext({
  threadId,
  home = homedir(),
  env = process.env,
  codexHome,
  cachedPath = ''
} = {}) {
  const cleanThreadId = typeof threadId === 'string' ? threadId.trim() : '';
  if (!isValidCodexSessionId(cleanThreadId)) return null;

  let targetPath = '';
  const cleanCached = typeof cachedPath === 'string' ? cachedPath.trim() : '';
  if (cleanCached && !CONTROL_CHARS_RE.test(cleanCached) && safeExists(existsSync, cleanCached)) {
    targetPath = cleanCached;
  } else {
    targetPath = findCodexRolloutFile({
      threadId: cleanThreadId,
      sessionsDir: resolveCodexSessionsDir({ codexHome, home, env })
    });
  }
  if (!targetPath) return null;

  const firstTail = readFileTailUtf8(targetPath, ROLLOUT_TAIL_BYTES);
  if (!firstTail) return null;
  const firstMatch = parseRolloutTailForTokenCount(firstTail.text, targetPath);
  if (firstMatch) return firstMatch;

  if (firstTail.truncated && firstTail.size > ROLLOUT_TAIL_BYTES) {
    const widerTail = readFileTailUtf8(targetPath, ROLLOUT_MAX_TAIL_BYTES);
    if (widerTail) {
      return parseRolloutTailForTokenCount(widerTail.text, targetPath);
    }
  }

  return null;
}

export function normalizeOptionalCodexImages(rawImages, { cwd = process.cwd(), checkExists = true } = {}) {
  if (rawImages === undefined || rawImages === null) return { ok: true, images: [] };
  if (!Array.isArray(rawImages)) {
    return { ok: false, code: 'invalid-image', error: 'images must be an array of local file paths' };
  }
  if (rawImages.length > 16) {
    return { ok: false, code: 'invalid-image', error: 'At most 16 image paths may be attached per request' };
  }
  const seen = new Set();
  const resolved = [];
  for (const raw of rawImages) {
    if (typeof raw !== 'string') {
      return { ok: false, code: 'invalid-image', error: 'Each image entry must be a non-empty file path string' };
    }
    if (CONTROL_CHARS_RE.test(raw)) {
      return { ok: false, code: 'invalid-image', error: 'Image path contains forbidden control characters' };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: false, code: 'invalid-image', error: 'Each image entry must be a non-empty file path string' };
    }
    const fullPath = isAbsolute(trimmed) ? resolve(trimmed) : resolve(cwd, trimmed);
    if (checkExists) {
      let st;
      try {
        st = statSync(fullPath);
      } catch {
        return { ok: false, code: 'invalid-image', error: `Image file not found: ${trimmed}` };
      }
      if (!st.isFile()) {
        return { ok: false, code: 'invalid-image', error: `Image path is not a regular file: ${trimmed}` };
      }
    }
    if (!seen.has(fullPath)) {
      seen.add(fullPath);
      resolved.push(fullPath);
    }
  }
  return { ok: true, images: resolved };
}

export function normalizeOptionalEphemeral(raw) {
  if (raw === undefined || raw === null) return false;
  if (typeof raw === 'boolean') return raw;
  return null;
}

export async function runCodexExec({
  binPath,
  fromPath = false,
  prompt,
  cwd = process.cwd(),
  permission = 'read-only',
  model = '',
  reasoningEffort = '',
  serviceTier = '',
  images = [],
  ephemeral = false,
  sessionId = '',
  timeoutMs = 1_800_000,
  idleTimeoutMs = 900_000,
  signal,
  onStepUpdate,
  home = homedir(),
  env = process.env,
  codexHome,
  platform = process.platform,
  spawnFn = spawn,
  now = () => Date.now(),
  monotonicNow = () => performance.now()
} = {}) {
  if (typeof binPath !== 'string' || !binPath.trim() || CONTROL_CHARS_RE.test(binPath)) {
    throw makeCodedError('invalid-codex-binary', 'Valid Codex binary path is required');
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw makeCodedError('prompt-required', 'Prompt must be a non-empty string');
  }

  const cleanBin = binPath.trim();
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  if (cleanModel && !isValidCodexModel(cleanModel)) {
    throw makeCodedError('invalid-model', `Invalid Codex model slug: ${cleanModel}`);
  }

  const cleanEffort = typeof reasoningEffort === 'string' ? reasoningEffort.trim() : '';
  if (cleanEffort && !isValidReasoningEffort(cleanEffort)) {
    throw makeCodedError('invalid-reasoning-effort', `Invalid reasoning effort: ${cleanEffort}`);
  }

  const cleanServiceTier = normalizeOptionalServiceTier(serviceTier);
  if (cleanServiceTier === null) {
    throw makeCodedError('invalid-service-tier', 'Invalid Codex service tier');
  }

  const isEphemeral = normalizeOptionalEphemeral(ephemeral);
  if (isEphemeral === null) {
    throw makeCodedError('invalid-ephemeral', 'ephemeral must be a boolean');
  }

  const normalizedImages = normalizeOptionalCodexImages(images, { cwd });
  if (!normalizedImages.ok) {
    throw makeCodedError(normalizedImages.code || 'invalid-image', normalizedImages.error || 'Invalid image path');
  }
  const cleanImages = normalizedImages.images;

  const cleanSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (cleanSessionId && !isValidCodexSessionId(cleanSessionId)) {
    throw makeCodedError('invalid-session-id', `Invalid Codex session ID: ${cleanSessionId}`);
  }

  const sandboxMode = mapPermissionToSandbox(permission);
  // Headless `codex exec` runs with windowsHide: true and cannot complete interactive UAC
  // prompts from Codex Desktop's `[windows] sandbox = "elevated"` setting (which otherwise
  // stalls `exec_command` or exits with orchestrator_helper_exit_nonzero). Use Codex's
  // built-in restricted-token `unelevated` sandbox on Windows to keep full sandbox isolation
  // without hanging.
  const winSandboxArgs = platform === 'win32' ? ['-c', 'windows.sandbox="unelevated"'] : [];
  const imageArgs = cleanImages.flatMap(img => ['--image', img]);
  const ephemeralArgs = isEphemeral ? ['--ephemeral'] : [];
  const args = cleanSessionId
    ? [
        'exec', 'resume', '--json', '--skip-git-repo-check',
        ...ephemeralArgs,
        '-c', `sandbox_mode="${sandboxMode}"`,
        ...winSandboxArgs,
        ...(cleanModel ? ['-m', cleanModel] : []),
        ...(cleanEffort ? ['-c', `model_reasoning_effort="${cleanEffort}"`] : []),
        ...(cleanServiceTier ? ['-c', `service_tier="${cleanServiceTier}"`] : []),
        ...imageArgs,
        cleanSessionId,
        '-'
      ]
    : [
        'exec', '--json', '--skip-git-repo-check',
        ...ephemeralArgs,
        '-C', cwd,
        '-s', sandboxMode,
        ...winSandboxArgs,
        ...(cleanModel ? ['-m', cleanModel] : []),
        ...(cleanEffort ? ['-c', `model_reasoning_effort="${cleanEffort}"`] : []),
        ...(cleanServiceTier ? ['-c', `service_tier="${cleanServiceTier}"`] : []),
        ...imageArgs,
        '-'
      ];

  if (signal?.aborted) throw createAbortError(signal.reason);
  const pendingEnv = resolveCodexChildEnv(env, { home });
  const childEnv = pendingEnv instanceof Promise ? await pendingEnv : pendingEnv;
  return await new Promise((resolvePromise, rejectPromise) => {
    if (signal?.aborted) {
      rejectPromise(createAbortError(signal.reason));
      return;
    }

    const startedAt = now();
    let threadReadyAt, turnReadyAt, firstWorkAt, lastWorkAt, turnFinishedAt;
    const localToolStarts = new Map();
    const localToolIntervals = [];
    const localToolTypes = new Set(['command_execution', 'file_change']);
    const localToolKey = item => localToolTypes.has(item?.type) && typeof item.id === 'string' && item.id
      ? item.type + ':' + item.id : '';
    const generationDurationAt = () => {
      const start = turnReadyAt ?? threadReadyAt ?? firstWorkAt;
      const end = turnFinishedAt ?? lastWorkAt;
      if (!(end > start)) return 0;
      let cursor = start;
      let excluded = 0;
      // Union bounded local tool intervals so overlapping parallel tools do not double-subtract.
      for (const [a, b] of [...localToolIntervals].sort((x, y) => x[0] - y[0])) {
        const from = Math.max(start, cursor, a);
        const to = Math.min(end, b);
        if (to > from) { excluded += to - from; cursor = to; }
      }
      return Math.max(0, end - start - excluded);
    };
    let settled = false;
    let timedOut = false;
    let stalledOut = false;
    let aborted = false;
    let timer = null;
    let idleTimer = null;
    let termination;
    let stdinWriteError = null;
    let stdoutBuf = '';
    let stderrText = '';

    let threadId = cleanSessionId;
    let resumeCommand = (!isEphemeral && threadId) ? buildCodexResumeCommand({ binPath: cleanBin, fromPath, sessionId: threadId }) : '';
    let finalText = '';
    let phase = 'starting';
    let turnCompleted = false;
    let turnFailedError = '';
    const nonFatalWarnings = [];
    let eventContextWindow = null;
    let sawToolItem = false;
    let fallbackLastInputTokens = 0;
    let fallbackLastCachedTokens = 0;
    let completedUsage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, totalTokens: 0 };

    let rolloutPath = '';
    let lastRolloutSize = -1;
    let lastRolloutMtimeMs = -1;
    let lastRolloutScanAt = 0;
    let rolloutScanMisses = 0;
    let rolloutContext = null;
    let baselineRolloutTotal = null;
    let rolloutPatchOffset = 0;
    const rolloutFileChangeQueue = new Map();
    const rolloutFileChangeById = new Map();
    const rolloutApplyPatchQueue = new Map();
    const pendingUnresolvedFileChanges = [];
    const locateRollout = () => findCodexRolloutFile({
      threadId,
      sessionsDir: resolveCodexSessionsDir({ codexHome, home, env })
    });

    if (cleanSessionId) {
      rolloutPath = locateRollout();
      if (rolloutPath) {
        try {
          const st = statSync(rolloutPath);
          lastRolloutSize = st.size;
          lastRolloutMtimeMs = st.mtimeMs;
          rolloutPatchOffset = st.size > 0 ? st.size : 0;
        } catch {}
        rolloutContext = readCodexRolloutContext({ threadId, home, env, codexHome, cachedPath: rolloutPath });
        baselineRolloutTotal = rolloutContext?.totalUsage ? { ...rolloutContext.totalUsage } : null;
      }
    }

    const steps = [];
    const touchedMap = new Map();
    let toolCounter = 0;

    const enqueueRolloutEntries = (queueMap, entries, { indexById = false, pruneApplyPatchIds = false } = {}) => {
      for (const entry of entries) {
        if (pruneApplyPatchIds && entry.id) {
          for (const list of rolloutApplyPatchQueue.values()) {
            for (const candidate of list) {
              if (!candidate.consumed && candidate.id === entry.id) candidate.consumed = true;
            }
          }
        }
        for (const key of entry.keys) {
          let list = queueMap.get(key);
          if (!list) {
            list = [];
            queueMap.set(key, list);
          }
          list.push(entry);
          if (indexById && entry.id) {
            let byPath = rolloutFileChangeById.get(entry.id);
            if (!byPath) {
              byPath = new Map();
              rolloutFileChangeById.set(entry.id, byPath);
            }
            byPath.set(key, entry);
          }
        }
      }
    };

    const ingestRolloutFileChanges = ({ eofFlush = false } = {}) => {
      if (isEphemeral) return false;
      if (!threadId || !isValidCodexSessionId(threadId)) return false;
      if (!rolloutPath) {
        rolloutPath = locateRollout();
        if (!rolloutPath) return false;
      }
      let addedAny = false;
      for (let pass = 0; pass < 4; pass++) {
        const chunk = readFileChunkFromOffset(rolloutPath, rolloutPatchOffset, { eofFlush });
        if (!chunk || chunk.nextOffset === rolloutPatchOffset) break;
        rolloutPatchOffset = chunk.nextOffset;
        if (chunk.text) {
          const { fileChangeEntries, applyPatchEntries } = parseRolloutFileChangesChunk(chunk.text, cwd);
          if (applyPatchEntries.length > 0) {
            enqueueRolloutEntries(rolloutApplyPatchQueue, applyPatchEntries);
            addedAny = true;
          }
          if (fileChangeEntries.length > 0) {
            enqueueRolloutEntries(rolloutFileChangeQueue, fileChangeEntries, { indexById: true, pruneApplyPatchIds: true });
            addedAny = true;
          }
        }
        if (chunk.nextOffset >= chunk.size) break;
      }
      return addedAny;
    };

    const consumeRolloutFileChange = ({ pathKey, itemId = '', kind = '' }) => {
      if (!pathKey) return null;
      if (itemId) {
        const byPath = rolloutFileChangeById.get(itemId);
        const exact = byPath?.get(pathKey);
        if (exact && !exact.consumed) {
          exact.consumed = true;
          return exact;
        }
      }
      const normKind = normalizeFileChangeKind(kind);
      const takeFromQueue = queueMap => {
        const list = queueMap.get(pathKey);
        if (!list || list.length === 0) return null;
        let pick = null;
        if (normKind) {
          pick = list.find(e => !e.consumed && e.kind === normKind) || null;
        }
        if (!pick) {
          pick = list.find(e => !e.consumed) || null;
        }
        if (pick) pick.consumed = true;
        // Prune consumed head items to keep lookup O(1)
        while (list.length > 0 && list[0].consumed) list.shift();
        if (list.length === 0) queueMap.delete(pathKey);
        return pick;
      };
      return takeFromQueue(rolloutFileChangeQueue) || takeFromQueue(rolloutApplyPatchQueue);
    };

    const backfillPendingFileChanges = ({ eofFlush = false } = {}) => {
      if (pendingUnresolvedFileChanges.length === 0) return false;
      ingestRolloutFileChanges({ eofFlush });
      let updated = false;
      for (let i = 0; i < pendingUnresolvedFileChanges.length; ) {
        const pending = pendingUnresolvedFileChanges[i];
        const match = consumeRolloutFileChange({
          pathKey: pending.pathKey,
          itemId: pending.itemId,
          kind: pending.kind
        });
        if (!match) {
          i += 1;
          continue;
        }
        const added = Math.max(0, match.added || 0);
        const removed = Math.max(0, match.removed || 0);
        const nextSummary = formatFileChangeSummary(pending.relPath, {
          hasCounts: match.hasCounts,
          added,
          removed,
          kind: pending.kind
        });
        pending.toolCall.added = added;
        pending.toolCall.removed = removed;
        pending.toolCall.summary = nextSummary;
        pending.toolCall.output = truncateText(match.diff || nextSummary, MAX_TOOL_OUTPUT_PREVIEW_CHARS);
        if (pending.relPath && (added > 0 || removed > 0)) {
          recordTouched(pending.relPath, added, removed);
        }
        pendingUnresolvedFileChanges.splice(i, 1);
        updated = true;
      }
      return updated;
    };

    const refreshRolloutContext = ({ force = false, eofFlush = false } = {}) => {
      if (isEphemeral) return false;
      if (!threadId || !isValidCodexSessionId(threadId)) return false;

      if (rolloutPath) {
        try {
          const st = statSync(rolloutPath);
          const hasUnconsumedPatchBytes = pendingUnresolvedFileChanges.length > 0 && st.size > rolloutPatchOffset;
          if (!force && !hasUnconsumedPatchBytes && st.size === lastRolloutSize && st.mtimeMs === lastRolloutMtimeMs) {
            return false;
          }
          lastRolloutSize = st.size;
          lastRolloutMtimeMs = st.mtimeMs;
        } catch {
          rolloutPath = '';
          lastRolloutSize = -1;
          lastRolloutMtimeMs = -1;
        }
      } else if (!force) {
        const wallNow = Date.now();
        if (rolloutScanMisses >= 5 && wallNow - lastRolloutScanAt < ROLLOUT_SCAN_THROTTLE_MS) {
          return false;
        }
        lastRolloutScanAt = wallNow;
      }

      const parsed = readCodexRolloutContext({
        threadId,
        home,
        env,
        codexHome,
        cachedPath: rolloutPath
      });
      if (parsed) {
        rolloutPath = parsed.path;
        rolloutScanMisses = 0;
        try {
          const st = statSync(rolloutPath);
          lastRolloutSize = st.size;
          lastRolloutMtimeMs = st.mtimeMs;
        } catch {}
        rolloutContext = parsed;
        backfillPendingFileChanges({ eofFlush });
        return true;
      }
      if (backfillPendingFileChanges({ eofFlush })) {
        return true;
      }
      if (!rolloutPath) {
        rolloutScanMisses += 1;
      }
      return false;
    };

    const computeRolloutTurnUsage = () => {
      const tot = rolloutContext?.totalUsage;
      if (!tot) return null;
      if (!baselineRolloutTotal) return { ...tot };
      if (tot.inputTokens >= baselineRolloutTotal.inputTokens
        && tot.outputTokens >= baselineRolloutTotal.outputTokens) {
        const inputTokens = Math.max(0, tot.inputTokens - baselineRolloutTotal.inputTokens);
        const cachedInputTokens = Math.max(0, tot.cachedInputTokens - baselineRolloutTotal.cachedInputTokens);
        const outputTokens = Math.max(0, tot.outputTokens - baselineRolloutTotal.outputTokens);
        const totalTokens = Math.max(inputTokens + outputTokens, tot.totalTokens - baselineRolloutTotal.totalTokens);
        return { inputTokens, cachedInputTokens, outputTokens, totalTokens };
      }
      return { ...tot };
    };

    const getTelemetryFields = () => {
      const hasCompletedUsage = completedUsage.inputTokens > 0 || completedUsage.outputTokens > 0;
      const rolloutTurnUsage = computeRolloutTurnUsage();
      const hasRolloutDelta = Boolean(rolloutTurnUsage && (rolloutTurnUsage.inputTokens > 0 || rolloutTurnUsage.outputTokens > 0));
      let effectiveUsage;
      if (baselineRolloutTotal && hasRolloutDelta) {
        effectiveUsage = { ...rolloutTurnUsage };
      } else if (
        baselineRolloutTotal
        && hasCompletedUsage
        && completedUsage.inputTokens >= baselineRolloutTotal.inputTokens
        && completedUsage.outputTokens >= baselineRolloutTotal.outputTokens
      ) {
        const inputTokens = Math.max(0, completedUsage.inputTokens - baselineRolloutTotal.inputTokens);
        const cachedInputTokens = Math.max(0, completedUsage.cachedInputTokens - baselineRolloutTotal.cachedInputTokens);
        const outputTokens = Math.max(0, completedUsage.outputTokens - baselineRolloutTotal.outputTokens);
        const totalTokens = Math.max(inputTokens + outputTokens, completedUsage.totalTokens - baselineRolloutTotal.totalTokens);
        effectiveUsage = { inputTokens, cachedInputTokens, outputTokens, totalTokens };
      } else if (baselineRolloutTotal && rolloutTurnUsage) {
        effectiveUsage = { ...rolloutTurnUsage };
      } else {
        effectiveUsage = hasCompletedUsage
          ? { ...completedUsage }
          : (rolloutTurnUsage ? { ...rolloutTurnUsage } : { ...completedUsage });
      }

      const resolvedMax = (typeof rolloutContext?.maxTokens === 'number' && rolloutContext.maxTokens > 0)
        ? rolloutContext.maxTokens
        : eventContextWindow;

      let effectiveLastInput = fallbackLastInputTokens;
      let effectiveLastCached = fallbackLastCachedTokens;
      let codexContextWindow = null;

      if (rolloutContext && rolloutContext.usedTokens > 0) {
        effectiveLastInput = rolloutContext.usedTokens;
        effectiveLastCached = rolloutContext.cachedTokens;
        const usedPercent = (resolvedMax && resolvedMax > 0)
          ? Math.min(100, Math.round((rolloutContext.usedTokens / resolvedMax) * 1000) / 10)
          : rolloutContext.usedPercent;
        codexContextWindow = {
          usedTokens: rolloutContext.usedTokens,
          cachedTokens: rolloutContext.cachedTokens,
          newInputTokens: rolloutContext.newInputTokens,
          maxTokens: resolvedMax,
          usedPercent,
          cacheHitPercent: rolloutContext.cacheHitPercent
        };
      }

      const generationDurationMs = generationDurationAt();
      const effectiveSpeedTps = (generationDurationMs > 0 && effectiveUsage.outputTokens > 0)
        ? Math.round((effectiveUsage.outputTokens / (generationDurationMs / 1000)) * 10) / 10
        : null;

      return {
        usage: effectiveUsage,
        lastInputTokens: effectiveLastInput,
        lastCachedTokens: effectiveLastCached,
        contextWindow: resolvedMax,
        codexContextWindow,
        speedTps: effectiveSpeedTps
      };
    };

    const getOrCreateStep = ({ startNew = false } = {}) => {
      if (startNew || steps.length === 0) {
        const next = { index: steps.length + 1, thinking: '', text: '', toolCalls: [] };
        steps.push(next);
        return next;
      }
      return steps[steps.length - 1];
    };

    const recordTouched = (relPath, added = 0, removed = 0) => {
      if (!relPath) return;
      const prev = touchedMap.get(relPath) || { path: relPath, added: 0, removed: 0 };
      touchedMap.set(relPath, {
        path: relPath,
        added: prev.added + (Number(added) || 0),
        removed: prev.removed + (Number(removed) || 0)
      });
    };

    const buildTouchedSummary = () => {
      const touchedFiles = [];
      let totalAdded = 0;
      let totalRemoved = 0;
      for (const entry of touchedMap.values()) {
        touchedFiles.push({ ...entry });
        totalAdded += entry.added;
        totalRemoved += entry.removed;
      }
      return { touchedFiles, totalAdded, totalRemoved };
    };

    const emitUpdate = eventType => {
      if (typeof onStepUpdate !== 'function') return;
      const touch = buildTouchedSummary();
      const durationMs = Math.max(0, now() - startedAt);
      const tel = getTelemetryFields();
      try {
        onStepUpdate({
          eventType,
          threadId,
          resumeCommand,
          phase,
          steps: steps.map(s => ({
            index: s.index,
            thinking: s.thinking,
            text: s.text,
            toolCalls: s.toolCalls.map(tc => ({ ...tc }))
          })),
          finalText,
          usage: tel.usage,
          lastInputTokens: tel.lastInputTokens,
          lastCachedTokens: tel.lastCachedTokens,
          contextWindow: tel.contextWindow,
          codexContextWindow: tel.codexContextWindow,
          speedTps: tel.speedTps,
          touchedFiles: touch.touchedFiles,
          totalAdded: touch.totalAdded,
          totalRemoved: touch.totalRemoved,
          durationMs
        });
      } catch {}
    };

    const handleEvent = ev => {
      if (!ev || typeof ev !== 'object') return;
      const evType = typeof ev.type === 'string' ? ev.type : '';

      const evCtx = extractContextWindowFromEvent(ev);
      if (evCtx !== null) eventContextWindow = evCtx;

      const stdoutTokenCount = parseTokenCountEvent(ev);
      if (stdoutTokenCount) {
        if (stdoutTokenCount.maxTokens !== null) {
          eventContextWindow = stdoutTokenCount.maxTokens;
        }
        const built = buildRolloutContextResult({
          path: rolloutPath,
          lastUsage: stdoutTokenCount.lastUsage,
          totalUsage: stdoutTokenCount.totalUsage,
          maxTokens: stdoutTokenCount.maxTokens ?? eventContextWindow
        });
        if (built) {
          rolloutContext = built;
          emitUpdate(evType || 'token_count');
          return;
        }
      }

      if (evType === 'thread.started') {
        threadReadyAt ??= monotonicNow();
        const tid = ev.thread_id || ev.threadId || ev.session_id || ev.sessionId || '';
        if (typeof tid === 'string' && isValidCodexSessionId(tid)) {
          threadId = tid.trim();
          resumeCommand = isEphemeral ? '' : buildCodexResumeCommand({ binPath: cleanBin, fromPath, sessionId: threadId });
        }
        refreshRolloutContext({ force: true });
        phase = 'thinking';
        emitUpdate(evType);
        return;
      }

      if (evType === 'turn.started' || evType === 'task_started') {
        turnReadyAt ??= monotonicNow();
        phase = 'thinking';
        emitUpdate(evType);
        return;
      }

      if (evType === 'item.started') {
        const itemType = ev.item?.type || '';
        if (isCodexToolItem(itemType)) sawToolItem = true;
        const toolKey = localToolKey(ev.item);
        if (toolKey || itemType === 'reasoning' || itemType === 'agent_message') {
          lastWorkAt = monotonicNow();
          firstWorkAt ??= lastWorkAt;
          if (toolKey && !localToolStarts.has(toolKey)) localToolStarts.set(toolKey, lastWorkAt);
        }
        if (itemType === 'reasoning') phase = 'thinking';
        else if (itemType && itemType !== 'agent_message') phase = 'tool';
        emitUpdate(evType);
        return;
      }

      if (evType === 'item.completed') {
        const item = ev.item && typeof ev.item === 'object' ? ev.item : ev;
        const itemType = typeof item.type === 'string' ? item.type : '';
        if (isCodexToolItem(itemType)) sawToolItem = true;
        const toolKey = localToolKey(item);
        if (toolKey || itemType === 'reasoning' || itemType === 'agent_message') {
          lastWorkAt = monotonicNow();
          firstWorkAt ??= lastWorkAt;
          if (toolKey && localToolStarts.has(toolKey)) {
            localToolIntervals.push([localToolStarts.get(toolKey), lastWorkAt]);
            localToolStarts.delete(toolKey);
          }
        }

        if (itemType === 'reasoning') {
          const text = extractItemText(item);
          if (text) {
            const prev = steps[steps.length - 1];
            const startNew = Boolean(prev && (prev.toolCalls.length > 0 || prev.text));
            const step = getOrCreateStep({ startNew });
            step.thinking = truncateText(
              step.thinking ? `${step.thinking}\n\n${text}` : text,
              MAX_THINKING_CHARS
            );
          }
          refreshRolloutContext();
          phase = 'thinking';
          emitUpdate(evType);
          return;
        }

        if (itemType === 'command_execution') {
          toolCounter += 1;
          const command = typeof item.command === 'string'
            ? item.command
            : (typeof item.cmd === 'string' ? item.cmd : '');
          const exitCode = Number.isInteger(item.exit_code)
            ? item.exit_code
            : (Number.isInteger(item.exitCode) ? item.exitCode : (item.status === 'failed' ? 1 : 0));
          const ok = item.status === 'failed' ? false : exitCode === 0;
          const durationMs = Math.max(0, Number(item.duration_ms ?? item.durationMs ?? 0) || 0);
          const rawOutput = item.aggregated_output ?? item.output ?? item.stdout ?? '';
          const summary = `exit ${exitCode} (${durationMs}ms)`;

          const prev = steps[steps.length - 1];
          const step = getOrCreateStep({ startNew: Boolean(prev && prev.text) });
          step.toolCalls.push({
            id: String(item.id || `codex_cmd_${toolCounter}`),
            name: 'run_command',
            args: { command: truncateText(command, 4096) },
            ok,
            summary,
            output: truncateText(rawOutput, MAX_TOOL_OUTPUT_PREVIEW_CHARS),
            path: '',
            added: 0,
            removed: 0,
            durationMs
          });
          refreshRolloutContext();
          phase = 'tool';
          emitUpdate(evType);
          return;
        }

        if (itemType === 'file_change') {
          const changes = Array.isArray(item.changes) && item.changes.length > 0
            ? item.changes
            : (item.path ? [item] : []);
          const prev = steps[steps.length - 1];
          const step = getOrCreateStep({ startNew: Boolean(prev && prev.text) });
          const itemOk = item.status !== 'failed';
          const itemId = typeof item.id === 'string' ? item.id : '';

          if (itemOk && changes.length > 0) {
            ingestRolloutFileChanges();
          }

          for (const change of changes) {
            if (!change || typeof change !== 'object') continue;
            toolCounter += 1;
            const relPath = normalizeRelativeFilePath(cwd, change.path || '');
            const pathKey = fileChangePathKey(relPath);
            const rawKind = typeof change.kind === 'string' ? change.kind.trim() : '';
            const normKind = normalizeFileChangeKind(rawKind);
            let added = parseOptionalNonNegInt(change.added ?? change.added_lines ?? change.addedLines);
            let removed = parseOptionalNonNegInt(change.removed ?? change.removed_lines ?? change.removedLines);
            let diffText = typeof change.diff === 'string'
              ? change.diff
              : (typeof change.unified_diff === 'string'
                ? change.unified_diff
                : (typeof change.unifiedDiff === 'string'
                  ? change.unifiedDiff
                  : (typeof item.diff === 'string'
                    ? item.diff
                    : (typeof item.unified_diff === 'string'
                      ? item.unified_diff
                      : (typeof item.unifiedDiff === 'string' ? item.unifiedDiff : '')))));
            let hasCounts = added !== null || removed !== null;
            if (hasCounts) {
              added = added ?? 0;
              removed = removed ?? 0;
            }
            if (!hasCounts && diffText) {
              const counted = countDiffLines(diffText);
              added = added ?? counted.added;
              removed = removed ?? counted.removed;
              hasCounts = true;
            }
            if (!hasCounts && typeof change.content === 'string') {
              if (normKind === 'add') {
                added = added ?? countContentLines(change.content);
                removed = removed ?? 0;
                hasCounts = true;
                if (!diffText) diffText = formatSyntheticPatchDiff(change.content, '+');
              } else if (normKind === 'delete') {
                added = added ?? 0;
                removed = removed ?? countContentLines(change.content);
                hasCounts = true;
                if (!diffText) diffText = formatSyntheticPatchDiff(change.content, '-');
              }
            }
            if (!hasCounts && itemOk && pathKey) {
              const rolloutMatch = consumeRolloutFileChange({
                pathKey,
                itemId: String(change.id || itemId),
                kind: rawKind
              });
              if (rolloutMatch) {
                added = added ?? rolloutMatch.added;
                removed = removed ?? rolloutMatch.removed;
                hasCounts = rolloutMatch.hasCounts;
                if (!diffText && rolloutMatch.diff) diffText = rolloutMatch.diff;
              }
            }

            const finalAdded = Math.max(0, added ?? 0);
            const finalRemoved = Math.max(0, removed ?? 0);
            const summary = formatFileChangeSummary(relPath, {
              hasCounts,
              added: finalAdded,
              removed: finalRemoved,
              kind: rawKind
            });

            const toolCall = {
              id: String(change.id || item.id || `codex_patch_${toolCounter}`),
              name: 'apply_patch',
              args: {
                path: relPath,
                ...(rawKind ? { kind: rawKind } : {})
              },
              path: relPath,
              added: finalAdded,
              removed: finalRemoved,
              ok: itemOk,
              summary,
              output: truncateText(diffText || summary, MAX_TOOL_OUTPUT_PREVIEW_CHARS),
              durationMs: Math.max(0, Number(item.duration_ms ?? item.durationMs ?? 0) || 0)
            };
            step.toolCalls.push(toolCall);
            if (!hasCounts && itemOk && pathKey && !isEphemeral) {
              pendingUnresolvedFileChanges.push({
                toolCall,
                relPath,
                pathKey,
                kind: rawKind,
                itemId: String(change.id || itemId)
              });
            }
            if (relPath) {
              recordTouched(relPath, finalAdded, finalRemoved);
            }
          }
          refreshRolloutContext();
          phase = 'tool';
          emitUpdate(evType);
          return;
        }

        if (itemType === 'agent_message') {
          const msgText = extractItemText(item);
          if (msgText) {
            finalText = msgText;
            const prev = steps[steps.length - 1];
            const step = getOrCreateStep({ startNew: Boolean(prev && prev.text) });
            step.text = truncateText(msgText, MAX_STEP_TEXT_CHARS);
          }
          refreshRolloutContext();
          emitUpdate(evType);
          return;
        }

        if (itemType === 'error') {
          const msg = item.message || item.error?.message || (typeof item.error === 'string' ? item.error : '');
          // Codex emits non-fatal startup/config notices (e.g. unrecognized config.toml keys)
          // as item.completed { type: "error" } before executing the turn cleanly. Keep as a
          // warning instead of poisoning turnFailedError when turn.completed + exit 0 arrive.
          if (msg) nonFatalWarnings.push(redactProxyCredentials(msg));
          emitUpdate(evType);
          return;
        }

        // mcp_tool_call, web_search, or any other tool item
        if (itemType && itemType !== 'user_message') {
          toolCounter += 1;
          const toolName = itemType === 'mcp_tool_call'
            ? (item.server && item.tool ? `${item.server}/${item.tool}` : (item.tool || item.name || 'mcp_tool_call'))
            : (item.name || item.tool || itemType);
          const toolArgs = (item.arguments && typeof item.arguments === 'object')
            ? item.arguments
            : ((item.args && typeof item.args === 'object')
              ? item.args
              : (item.query ? { query: String(item.query) } : {}));
          const errMsg = item.error?.message || (typeof item.error === 'string' ? item.error : '');
          const ok = item.status !== 'failed' && !errMsg;
          const unwrapToolResult = res => {
            if (typeof res === 'string') return res;
            if (res && typeof res === 'object' && Array.isArray(res.content)) {
              const parts = res.content
                .map(part => (part && typeof part === 'object' && typeof part.text === 'string' ? part.text : ''))
                .filter(Boolean);
              if (parts.length > 0) return parts.join('\n');
            }
            return res !== undefined ? JSON.stringify(res) : '';
          };
          const rawOut = !ok
            ? (errMsg || 'Tool call failed')
            : (item.result !== undefined
              ? unwrapToolResult(item.result)
              : (item.output || item.text || ''));
          const summary = !ok
            ? truncateText(errMsg || 'Tool call failed', 200)
            : truncateText(item.summary || item.query || toolName, 200);

          const prev = steps[steps.length - 1];
          const step = getOrCreateStep({ startNew: Boolean(prev && prev.text) });
          step.toolCalls.push({
            id: String(item.id || `codex_tool_${toolCounter}`),
            name: String(toolName),
            args: toolArgs,
            ok,
            summary,
            output: truncateText(rawOut, MAX_TOOL_OUTPUT_PREVIEW_CHARS),
            path: '',
            added: 0,
            removed: 0,
            durationMs: Math.max(0, Number(item.duration_ms ?? item.durationMs ?? 0) || 0)
          });
          refreshRolloutContext();
          phase = 'tool';
          emitUpdate(evType);
          return;
        }
      }

      if (evType === 'turn.completed') {
        turnFinishedAt = monotonicNow();
        const rawUsage = ev.usage || ev.token_usage || {};
        const inputTokens = Math.max(0, Number(rawUsage.input_tokens ?? rawUsage.inputTokens ?? 0) || 0);
        const cachedInputTokens = Math.max(0, Number(rawUsage.cached_input_tokens ?? rawUsage.cachedInputTokens ?? 0) || 0);
        const outputTokens = Math.max(0, Number(rawUsage.output_tokens ?? rawUsage.outputTokens ?? 0) || 0);
        const nextInput = completedUsage.inputTokens + inputTokens;
        const nextCached = completedUsage.cachedInputTokens + cachedInputTokens;
        const nextOutput = completedUsage.outputTokens + outputTokens;
        const rawTotal = Number(rawUsage.total_tokens ?? rawUsage.totalTokens ?? 0) || (inputTokens + outputTokens);
        completedUsage = {
          inputTokens: nextInput,
          cachedInputTokens: nextCached,
          outputTokens: nextOutput,
          totalTokens: completedUsage.totalTokens + rawTotal
        };
        // This usage adds up every model request (and earlier turns after a resume), so it only
        // equals the context size when a fresh turn made a single request (#871).
        if (inputTokens > 0 && !cleanSessionId && !sawToolItem && steps.length <= 1) {
          fallbackLastInputTokens = inputTokens;
          fallbackLastCachedTokens = cachedInputTokens;
        }
        refreshRolloutContext({ force: true });
        turnCompleted = true;
        phase = 'completed';
        emitUpdate(evType);
        return;
      }

      if (evType === 'turn.failed') {
        const errMsg = ev.error?.message || ev.message || (typeof ev.error === 'string' ? ev.error : 'Codex turn failed');
        turnFailedError = redactProxyCredentials(errMsg);
        phase = 'failed';
        emitUpdate(evType);
        return;
      }

      if (evType === 'error') {
        const errMsg = ev.error?.message || ev.message || (typeof ev.error === 'string' ? ev.error : 'Codex error');
        nonFatalWarnings.push(redactProxyCredentials(errMsg));
        emitUpdate(evType);
      }
    };

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (idleTimer) clearTimeout(idleTimer);
      termination?.dispose();
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      if (err) rejectPromise(err);
      else resolvePromise(val);
    };

    const onAbort = () => {
      aborted = true;
      termination.terminate();
    };
    let child;
    try {
      child = spawnFn(cleanBin, args, {
        cwd,
        env: childEnv,
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
        windowsHide: true,
        shell: false
      });
    } catch (err) {
      finish(makeCodedError(err?.code || 'codex-spawn-failed', `Failed to spawn Codex: ${redactProxyCredentials(err?.message || err)}`));
      return;
    }

    termination = manageWorkerTermination(child, completeChild, { settleAfterExit: true });
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        termination.terminate();
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    const useIdleWatchdog = Number.isFinite(idleTimeoutMs)
      && idleTimeoutMs > 0
      && (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || idleTimeoutMs < timeoutMs);
    const hasRolloutActivity = () => {
      if (!threadId) return false;
      const path = rolloutPath || locateRollout();
      if (!path) return false;
      let stat;
      try {
        stat = statSync(path);
      } catch {
        rolloutPath = '';
        return false;
      }
      if (stat.size <= lastRolloutSize && stat.mtimeMs <= lastRolloutMtimeMs) return false;
      rolloutPath = path;
      lastRolloutSize = stat.size;
      lastRolloutMtimeMs = stat.mtimeMs;
      // The file can show activity before it contains any complete token_count event.
      refreshRolloutContext({ force: true });
      return true;
    };
    const resetIdleTimer = () => {
      if (!useIdleWatchdog || settled || timedOut || aborted || stalledOut) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (timedOut || aborted) return;
        if (hasRolloutActivity()) {
          resetIdleTimer();
          return;
        }
        stalledOut = true;
        termination.terminate();
      }, idleTimeoutMs);
      if (typeof idleTimer.unref === 'function') idleTimer.unref();
    };
    resetIdleTimer();

    // Explicit child.stdin error handling: reject/fail on non-benign write errors;
    // only ignore EPIPE after a clean exit (code === 0).
    if (child.stdin) {
      child.stdin.on('error', err => {
        if (!stdinWriteError) stdinWriteError = err;
        if (err?.code !== 'EPIPE') {
          termination.terminate();
        }
      });
      try {
        child.stdin.end(String(prompt), 'utf8', err => {
          if (err && !stdinWriteError) {
            stdinWriteError = err;
            if (err.code !== 'EPIPE') termination.terminate();
          }
        });
      } catch (err) {
        if (!stdinWriteError) stdinWriteError = err;
        if (err?.code !== 'EPIPE') termination.terminate();
      }
    }

    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', chunk => {
      resetIdleTimer();
      stdoutBuf += chunk;
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          handleEvent(JSON.parse(line));
        } catch {
          // Ignore non-JSON log lines
        }
      }
    });

    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', chunk => {
      resetIdleTimer();
      if (stderrText.length < MAX_STDERR_CHARS) {
        stderrText += chunk.slice(0, MAX_STDERR_CHARS - stderrText.length);
      }
    });

    child.once('error', err => {
      finish(makeCodedError(err?.code || 'codex-spawn-failed', `Codex process error: ${redactProxyCredentials(err?.message || err)}`));
    });

    child.once('close', completeChild);
    function completeChild(code) {
      if (settled) return;
      const trailing = stdoutBuf.trim();
      if (trailing) {
        try {
          handleEvent(JSON.parse(trailing));
        } catch {}
      }

      const durationMs = Math.max(0, now() - startedAt);
      if (aborted) {
        finish(createAbortError(signal?.reason));
        return;
      }
      if (stalledOut) {
        finish(makeCodedError('TIMEOUT', `Codex stalled with no activity for ${idleTimeoutMs}ms`));
        return;
      }
      if (timedOut) {
        finish(makeCodedError('TIMEOUT', `Codex timed out after ${timeoutMs}ms`));
        return;
      }

      const exitCode = typeof code === 'number' ? code : 1;
      if (stdinWriteError && !(stdinWriteError.code === 'EPIPE' && exitCode === 0)) {
        finish(makeCodedError(
          stdinWriteError.code || 'STDIN_WRITE_ERROR',
          `Failed writing prompt to Codex stdin: ${stdinWriteError.message || stdinWriteError}`
        ));
        return;
      }

      const succeeded = exitCode === 0
        && !turnFailedError
        && (turnCompleted || Boolean(finalText.trim()) || nonFatalWarnings.length === 0);
      if (!succeeded) {
        const detail = turnFailedError
          || nonFatalWarnings[nonFatalWarnings.length - 1]
          || stderrText.trim()
          || `Codex exited with code ${exitCode}`;
        finish(makeCodedError('codex-exec-failed', truncateText(redactProxyCredentials(detail), 500), { exitCode }));
        return;
      }

      refreshRolloutContext({ force: true, eofFlush: true });
      if (backfillPendingFileChanges({ eofFlush: true })) {
        emitUpdate('turn.completed');
      }
      const finalTel = getTelemetryFields();

      const touch = buildTouchedSummary();
      finish(null, {
        ok: true,
        threadId,
        resumeCommand,
        ...(isEphemeral ? { ephemeral: true, resumable: false } : {}),
        text: finalText.trim(),
        steps,
        usage: finalTel.usage,
        lastInputTokens: finalTel.lastInputTokens,
        lastCachedTokens: finalTel.lastCachedTokens,
        contextWindow: finalTel.contextWindow,
        codexContextWindow: finalTel.codexContextWindow,
        speedTps: finalTel.speedTps,
        touchedFiles: touch.touchedFiles,
        totalAdded: touch.totalAdded,
        totalRemoved: touch.totalRemoved,
        warnings: nonFatalWarnings,
        durationMs
      });
    }
  });
}
