import { spawn, execFile } from 'node:child_process';
import { accessSync, constants, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { estimateModelContextWindow } from './model-context.mjs';
import { manageWorkerTermination } from './worker-process.mjs';

const execFileAsync = promisify(execFile);

export const CLAUDE_BINARY_CACHE_TTL_MS = 120_000;
export const CLAUDE_MIN_PERMISSION_PROMPTS_VERSION = '2.1.259';
export const CLAUDE_EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']);
export const MAX_NDJSON_LINE = 16 * 1024 * 1024;

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
const SEMVER_CAPTURE_RE = /\bv?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?\b/;
const PERMISSION_RANK = Object.freeze({
  'read-only': 0,
  'workspace-write': 1,
  'workspace-exec': 2,
  'full-access': 3
});
const PERMISSION_ARGS = Object.freeze({
  'read-only': ['--permission-mode', 'plan', '--disallowedTools', 'Bash', 'Edit', 'Write', 'NotebookEdit'],
  'workspace-write': ['--permission-mode', 'acceptEdits', '--disallowedTools', 'Bash'],
  'workspace-exec': ['--permission-mode', 'acceptEdits', '--permission-prompts', 'none'],
  'full-access': ['--dangerously-skip-permissions']
});
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);
const MAX_DIAGNOSTIC = 4000;
const PROBE_TIMEOUT_MS = 2500;
const MIN_PERMISSION_PROMPTS_SEMVER = parseClaudeSemver(CLAUDE_MIN_PERMISSION_PROMPTS_VERSION);

let binaryCache;

export function parseClaudeSemver(raw) {
  if (typeof raw !== 'string') return null;
  const match = SEMVER_CAPTURE_RE.exec(raw);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  const prerelease = match[4] || '';
  const version = prerelease ? `${major}.${minor}.${patch}-${prerelease}` : `${major}.${minor}.${patch}`;
  return { major, minor, patch, prerelease, version };
}

function comparePrerelease(a, b) {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const aParts = a.split('.');
  const bParts = b.split('.');
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    if (i >= aParts.length) return -1;
    if (i >= bParts.length) return 1;
    const ap = aParts[i];
    const bp = bParts[i];
    if (ap === bp) continue;
    const aNum = /^\d+$/.test(ap);
    const bNum = /^\d+$/.test(bp);
    if (aNum && bNum) return Number(ap) < Number(bp) ? -1 : 1;
    if (aNum) return -1;
    if (bNum) return 1;
    return ap < bp ? -1 : 1;
  }
  return 0;
}

export function compareClaudeSemver(a, b) {
  const pa = typeof a === 'object' && a !== null ? a : parseClaudeSemver(a);
  const pb = typeof b === 'object' && b !== null ? b : parseClaudeSemver(b);
  if (!pa || !pb) return null;
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return comparePrerelease(pa.prerelease, pb.prerelease);
}

export function supportsClaudePermissionPromptsNone(version) {
  const cmp = compareClaudeSemver(version, MIN_PERMISSION_PROMPTS_SEMVER);
  return cmp !== null && cmp >= 0;
}

export function isValidClaudeModel(model) {
  return typeof model === 'string' && model.length <= 200 && Boolean(model.trim())
    && !model.trimStart().startsWith('-') && !CONTROL_CHARS.test(model);
}

export function isValidClaudeEffort(effort) {
  return typeof effort === 'string' && CLAUDE_EFFORTS.includes(effort.trim());
}

export function isValidClaudeSessionId(sessionId) {
  return typeof sessionId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(sessionId)
    && !CONTROL_CHARS.test(sessionId);
}

export function buildClaudeChildEnv(baseEnv = process.env) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv || {})) {
    if (value === undefined || value === null) continue;
    const upper = key.toUpperCase();
    if (upper === 'CLAUDECODE' || upper === 'CLAUDE_CODE_ENTRYPOINT' || upper === 'NO_COLOR') continue;
    env[key] = String(value);
  }
  env.NO_COLOR = '1';
  return env;
}

export function clearClaudeCaches() {
  binaryCache = undefined;
}

function defaultIsRunnable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function defaultIsExistingFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function claudeInvocation(binPath, env, {
  platform = process.platform,
  isRunnableFn = defaultIsRunnable,
  isExistingFileFn = defaultIsExistingFile
} = {}) {
  if (platform !== 'win32' || !/\.cmd$/i.test(binPath)) {
    return { command: binPath, prefixArgs: [], env };
  }
  // npm's batch shim points to a native executable in current packages and
  // cli.js in older packages. Run the entry directly with shell disabled.
  const npmPackage = join(dirname(binPath), 'node_modules', '@anthropic-ai', 'claude-code');
  const executable = join(npmPackage, 'bin', 'claude.exe');
  if (isRunnableFn(executable)) return { command: executable, prefixArgs: [], env };
  const cliJs = join(npmPackage, 'cli.js');
  if (isExistingFileFn(cliJs)) {
    return {
      command: process.execPath,
      prefixArgs: [cliJs],
      env: { ...env, ELECTRON_RUN_AS_NODE: '1' }
    };
  }
  return {
    command: process.execPath,
    prefixArgs: [cliJs],
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' }
  };
}

function makeUnavailableResult() {
  return {
    available: false,
    path: '',
    version: '',
    source: '',
    fromPath: false,
    capabilities: { permissionPromptsNone: false }
  };
}

async function probeBinaryVersion(binPath, env, {
  platform = process.platform,
  execFileFn = execFileAsync,
  isRunnableFn = defaultIsRunnable,
  isExistingFileFn = defaultIsExistingFile,
  timeout = PROBE_TIMEOUT_MS
} = {}) {
  const { command, prefixArgs, env: invocationEnv } = claudeInvocation(binPath, env, {
    platform,
    isRunnableFn,
    isExistingFileFn
  });
  const res = await execFileFn(command, [...prefixArgs, '--version'], {
    shell: false,
    windowsHide: true,
    env: invocationEnv,
    timeout,
    maxBuffer: 64 * 1024
  });
  const stdout = typeof res === 'string' ? res : `${res?.stdout || ''}\n${res?.stderr || ''}`;
  const parsed = parseClaudeSemver(stdout);
  return parsed ? parsed.version : '';
}

export async function detectClaudeBinary({
  home = homedir(),
  env = process.env,
  force = false,
  platform = process.platform,
  isRunnableFn = defaultIsRunnable,
  isExistingFileFn = defaultIsExistingFile,
  execFileFn = execFileAsync,
  now = () => Date.now()
} = {}) {
  const windows = platform === 'win32';
  const pathEnv = env?.PATH ?? (windows ? Object.entries(env || {}).find(([key]) => key.toUpperCase() === 'PATH')?.[1] : '') ?? '';
  const appLocal = env?.LOCALAPPDATA || join(home, 'AppData', 'Local');
  const appRoaming = env?.APPDATA || join(home, 'AppData', 'Roaming');
  const candidates = new Map();
  const pathDelimiter = windows ? ';' : delimiter;
  const addDirectory = (dir, fromPath) => {
    const cleanDir = typeof dir === 'string' ? dir.trim() : '';
    if (!cleanDir) return;
    for (const name of (windows ? ['claude.exe', 'claude.cmd'] : ['claude'])) {
      const file = resolve(cleanDir, name);
      const dedupKey = windows ? file.toLowerCase() : file;
      if (!candidates.has(dedupKey)) candidates.set(dedupKey, { file, fromPath });
    }
  };
  for (const directory of String(pathEnv).split(pathDelimiter).filter(Boolean)) addDirectory(directory, true);
  addDirectory(join(home, '.local', 'bin'), false);
  if (windows) {
    addDirectory(join(appLocal, 'Microsoft', 'WinGet', 'Links'), false);
    addDirectory(join(appLocal, 'Programs', 'Claude'), false);
    addDirectory(join(appLocal, 'Claude'), false);
    addDirectory(appLocal, false);
    addDirectory(join(appRoaming, 'npm'), false);
    if (env?.npm_config_prefix) addDirectory(env.npm_config_prefix, false);
  } else {
    addDirectory('/opt/homebrew/bin', false);
    addDirectory('/usr/local/bin', false);
  }

  const key = JSON.stringify([platform, [...candidates.keys()]]);
  if (!force && binaryCache?.key === key && now() < binaryCache.expiresAt) {
    const cached = await binaryCache.result;
    return { ...cached, capabilities: { ...cached.capabilities } };
  }
  const cache = { key, expiresAt: now() + CLAUDE_BINARY_CACHE_TTL_MS };
  cache.result = (async () => {
    const childEnv = buildClaudeChildEnv(env);
    for (const { file, fromPath } of candidates.values()) {
      if (!isRunnableFn(file)) continue;
      try {
        const version = await probeBinaryVersion(file, childEnv, {
          platform,
          execFileFn,
          isRunnableFn,
          isExistingFileFn
        });
        if (version) {
          return {
            available: true,
            path: file,
            version,
            source: 'claude-cli',
            fromPath,
            capabilities: {
              permissionPromptsNone: supportsClaudePermissionPromptsNone(version)
            }
          };
        }
      } catch {
        // A stale shim or nonworking installation can precede a usable binary.
      }
    }
    return makeUnavailableResult();
  })();
  binaryCache = cache;
  const resolved = await cache.result;
  return { ...resolved, capabilities: { ...resolved.capabilities } };
}

export async function listClaudeModels({
  home = homedir(),
  env = process.env,
  force = false,
  platform = process.platform,
  isRunnableFn = defaultIsRunnable,
  isExistingFileFn = defaultIsExistingFile,
  execFileFn = execFileAsync,
  readFileFn = readFileSync,
  now = () => Date.now()
} = {}) {
  const binary = await detectClaudeBinary({
    home,
    env,
    force,
    platform,
    isRunnableFn,
    isExistingFileFn,
    execFileFn,
    now
  });
  if (!binary.available) {
    return { ...binary, defaultModel: '', defaultEffort: '', models: [] };
  }
  const defaultModelIds = ['default', 'opus', 'sonnet', 'haiku'];
  let defaultModel = '';
  let defaultEffort = '';
  try {
    // Only project the model preferences. Never open authentication files.
    const configDir = (typeof env?.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR.trim())
      ? env.CLAUDE_CONFIG_DIR.trim()
      : join(home, '.claude');
    const preferences = JSON.parse(String(readFileFn(join(configDir, 'settings.json'), 'utf8') || ''));
    if (isValidClaudeModel(preferences?.model)) defaultModel = preferences.model.trim();
    if (isValidClaudeEffort(preferences?.effortLevel)) defaultEffort = preferences.effortLevel.trim();
  } catch {
    // Settings are optional, and Claude may be replacing the file.
  }
  if (defaultModel && !defaultModelIds.includes(defaultModel)) defaultModelIds.push(defaultModel);
  const models = defaultModelIds.map(model => ({
    model,
    isDefault: model === 'default',
    supportedReasoningEfforts: [...CLAUDE_EFFORTS]
  }));
  return { ...binary, defaultModel, defaultEffort, models };
}

export function buildClaudeResumeCommand(sessionId, { binPath, fromPath = true, platform = process.platform } = {}) {
  if (!isValidClaudeSessionId(sessionId)) return '';
  if (fromPath || !binPath || CONTROL_CHARS.test(binPath)) return `claude --resume ${sessionId}`;
  const command = platform === 'win32'
    ? `& '${binPath.replaceAll("'", "''")}'`
    : `'${binPath.replaceAll("'", "'\"'\"'")}'`;
  return `${command} --resume ${sessionId}`;
}

function claudeError(code, message, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

function createAbortError(message = 'Claude execution aborted') {
  return claudeError('ABORT_ERR', message, { name: 'AbortError' });
}

function createTimeoutError(message = 'Claude execution timed out') {
  return claudeError('TIMEOUT', message, { name: 'TimeoutError' });
}

function toSafeCount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

function claudeUsageEntry(raw) {
  const rawInputTokens = toSafeCount(raw?.input_tokens);
  const cachedInputTokens = toSafeCount(raw?.cache_read_input_tokens);
  const cacheCreationInputTokens = toSafeCount(raw?.cache_creation_input_tokens);
  const inputTokens = rawInputTokens + cachedInputTokens + cacheCreationInputTokens;
  const outputTokens = toSafeCount(raw?.output_tokens);
  return {
    rawInputTokens,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheCreationInputTokens,
    totalTokens: inputTokens + outputTokens
  };
}

function toPublicUsage(entry) {
  return {
    inputTokens: entry?.inputTokens || 0,
    outputTokens: entry?.outputTokens || 0,
    cachedInputTokens: entry?.cachedInputTokens || 0,
    cacheCreationInputTokens: entry?.cacheCreationInputTokens || 0,
    totalTokens: entry?.totalTokens || 0
  };
}

function combineClaudeUsage(entries) {
  const total = toPublicUsage();
  for (const entry of entries) {
    total.inputTokens += entry.inputTokens || 0;
    total.outputTokens += entry.outputTokens || 0;
    total.cachedInputTokens += entry.cachedInputTokens || 0;
    total.cacheCreationInputTokens += entry.cacheCreationInputTokens || 0;
    total.totalTokens += entry.totalTokens || 0;
  }
  return total;
}

function mergeDeltaUsage(prevEntry, rawDelta) {
  const merged = {
    input_tokens: prevEntry ? prevEntry.rawInputTokens : 0,
    cache_read_input_tokens: prevEntry ? prevEntry.cachedInputTokens : 0,
    cache_creation_input_tokens: prevEntry ? prevEntry.cacheCreationInputTokens : 0,
    output_tokens: prevEntry ? prevEntry.outputTokens : 0
  };
  if (rawDelta && typeof rawDelta === 'object') {
    for (const key of ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens', 'output_tokens']) {
      if (rawDelta[key] !== undefined && rawDelta[key] !== null) {
        merged[key] = rawDelta[key];
      }
    }
  }
  return merged;
}

export async function runClaudeExec({
  binPath,
  fromPath = true,
  cliVersion = '',
  prompt,
  cwd = process.cwd(),
  permission = 'read-only',
  permissionCeiling = 'read-only',
  model = '',
  reasoningEffort = '',
  sessionId = '',
  ephemeral = false,
  timeoutMs = 120_000,
  idleTimeoutMs = 90_000,
  maxLineBytes = MAX_NDJSON_LINE,
  signal,
  env = process.env,
  platform = process.platform,
  now = Date.now,
  spawnFn = spawn,
  execFileFn = execFileAsync,
  isRunnableFn = defaultIsRunnable,
  isExistingFileFn = defaultIsExistingFile,
  onProgress
} = {}) {
  if (typeof binPath !== 'string' || !binPath.trim() || CONTROL_CHARS.test(binPath)) {
    throw claudeError('claude-unavailable', 'Claude Code CLI path is required');
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw claudeError('prompt-required', 'Prompt is required');
  }
  if (model !== '' && !isValidClaudeModel(model)) {
    throw claudeError('invalid-model', 'Invalid Claude model');
  }
  const cleanEffort = typeof reasoningEffort === 'string' ? reasoningEffort.trim() : '';
  if (cleanEffort !== '' && !isValidClaudeEffort(cleanEffort)) {
    throw claudeError('invalid-reasoning-effort', 'Invalid Claude reasoning effort');
  }
  if (sessionId !== '' && !isValidClaudeSessionId(sessionId)) {
    throw claudeError('invalid-session-id', 'Invalid Claude session ID');
  }
  if (typeof ephemeral !== 'boolean') {
    throw claudeError('invalid-ephemeral', 'ephemeral must be a boolean');
  }
  if (!Object.hasOwn(PERMISSION_RANK, permission)
      || !Object.hasOwn(PERMISSION_RANK, permissionCeiling)
      || PERMISSION_RANK[permission] > PERMISSION_RANK[permissionCeiling]) {
    throw claudeError('unsupported-permission', 'Claude permission exceeds the permitted access');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) {
    throw claudeError('invalid-timeout', 'Claude timeouts must be positive numbers');
  }
  const lineCap = Number.isFinite(maxLineBytes) && maxLineBytes > 0 ? Math.floor(maxLineBytes) : MAX_NDJSON_LINE;
  if (signal?.aborted) throw createAbortError();

  const childBaseEnv = buildClaudeChildEnv(env);
  let effectiveVersion = typeof cliVersion === 'string' ? cliVersion.trim() : '';
  if (permission === 'workspace-exec') {
    if (!effectiveVersion) {
      try {
        effectiveVersion = await probeBinaryVersion(binPath, childBaseEnv, {
          platform,
          execFileFn,
          isRunnableFn,
          isExistingFileFn
        });
      } catch {
        effectiveVersion = '';
      }
      if (signal?.aborted) throw createAbortError();
    }
    if (!supportsClaudePermissionPromptsNone(effectiveVersion)) {
      const detail = effectiveVersion
        ? `Claude Code CLI ${effectiveVersion} does not support --permission-prompts none (requires >= ${CLAUDE_MIN_PERMISSION_PROMPTS_VERSION}). Upgrade Claude Code CLI or switch to workspace-write / read-only.`
        : `Could not verify Claude Code CLI version for --permission-prompts none (requires >= ${CLAUDE_MIN_PERMISSION_PROMPTS_VERSION}). Upgrade Claude Code CLI or switch to workspace-write / read-only.`;
      throw claudeError('claude-version-unsupported', detail, {
        requiredVersion: CLAUDE_MIN_PERMISSION_PROMPTS_VERSION,
        detectedVersion: effectiveVersion
      });
    }
  }

  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', ...PERMISSION_ARGS[permission]];
  if (model && model !== 'default') args.push('--model', model);
  if (cleanEffort) args.push('--effort', cleanEffort);
  if (sessionId) args.push('--resume', sessionId);
  if (ephemeral) args.push('--no-session-persistence');

  const { command, prefixArgs, env: childEnv } = claudeInvocation(binPath, childBaseEnv, {
    platform,
    isRunnableFn,
    isExistingFileFn
  });
  const startedAt = now();
  const child = spawnFn(command, [...prefixArgs, ...args], {
    cwd,
    env: childEnv,
    shell: false,
    windowsHide: true,
    detached: platform !== 'win32',
    stdio: ['pipe', 'pipe', 'pipe']
  });

  return await new Promise((resolveExec, rejectExec) => {
    let buffer = '';
    let stderr = '';
    let failure;
    let finished = false;
    let result;
    let activeModel = model;
    let claudeSessionId = ephemeral ? '' : sessionId;
    let lastUsage = toPublicUsage();
    let aggregateUsage = toPublicUsage();
    let hasMainMessageUsage = false;
    let partialOutputTokens = 0;
    let text = '';
    let firstOutputAt;
    let partialChars = 0;
    let nextPartialUpdateAt = startedAt;
    const streamStateByScope = new Map();
    const messageUsageByKey = new Map();
    const steps = [];
    const tools = new Map();
    const touched = new Set();
    let idleTimer;

    const getScopeState = scopeKey => {
      let state = streamStateByScope.get(scopeKey);
      if (!state) {
        state = { activeMessageId: '' };
        streamStateByScope.set(scopeKey, state);
      }
      return state;
    };

    const snapshot = (phase, eventType) => {
      const modelUsage = result?.modelUsage;
      const runtimeWindow = modelUsage?.[activeModel]?.contextWindow
        ?? (modelUsage && Object.keys(modelUsage).length === 1 ? Object.values(modelUsage)[0]?.contextWindow : null);
      const maxTokens = runtimeWindow || estimateModelContextWindow(activeModel);
      const usedTokens = lastUsage.inputTokens + lastUsage.outputTokens;
      const durationMs = result?.duration_ms ?? Math.max(0, now() - startedAt);
      const outputDuration = Math.max(0, now() - (firstOutputAt ?? startedAt));
      const speedDuration = result?.duration_api_ms || outputDuration || durationMs;
      const speedTokens = result ? aggregateUsage.outputTokens : Math.max(aggregateUsage.outputTokens, partialOutputTokens);
      const effectiveSessionId = ephemeral ? '' : claudeSessionId;
      return {
        phase,
        eventType,
        step: steps.length,
        steps: steps.map(step => ({ ...step, toolCalls: step.toolCalls?.map(call => ({ ...call })) })),
        text,
        model: activeModel,
        sessionId: effectiveSessionId,
        claudeSessionId: effectiveSessionId,
        ...(ephemeral ? { ephemeral: true, resumable: false } : {}),
        resumeCommand: ephemeral ? '' : buildClaudeResumeCommand(effectiveSessionId, { binPath, fromPath, platform }),
        usage: { ...aggregateUsage },
        lastUsage: { ...lastUsage },
        durationMs,
        touchedFiles: [...touched].map(path => ({ path, added: 0, removed: 0 })),
        contextWindow: {
          usedTokens,
          maxTokens,
          cachedTokens: lastUsage.cachedInputTokens,
          usedPercent: Math.min(100, Math.round(usedTokens / maxTokens * 1000) / 10),
          maxSource: runtimeWindow ? 'runtime' : 'estimate',
          usageSource: 'reported'
        },
        speedTps: speedDuration > 0 && speedTokens > 0 ? Math.round(speedTokens * 10_000 / speedDuration) / 10 : null
      };
    };

    const appendStep = step => {
      steps.push({ index: steps.length + 1, startedAt: now(), ...step });
    };

    const updateMessageUsage = (scopeKey, messageId, rawUsage, isMainSession) => {
      if (!messageId) return;
      const compositeKey = `${scopeKey}\0${messageId}`;
      const entry = claudeUsageEntry(rawUsage);
      messageUsageByKey.set(compositeKey, entry);
      if (isMainSession) {
        hasMainMessageUsage = true;
        lastUsage = toPublicUsage(entry);
      }
      aggregateUsage = combineClaudeUsage(messageUsageByKey.values());
    };

    const readEvent = line => {
      let event;
      try { event = JSON.parse(line); } catch { return; } // Stream may include non-JSON diagnostics.
      if (!event || typeof event !== 'object') return;
      const scopeKey = typeof event.parent_tool_use_id === 'string' && event.parent_tool_use_id.trim()
        ? event.parent_tool_use_id.trim()
        : '__main__';
      const isMainSession = scopeKey === '__main__';
      if (!ephemeral && isMainSession && isValidClaudeSessionId(event.session_id)) {
        claudeSessionId = event.session_id;
      }
      let phase = isMainSession ? 'thinking' : 'tool';

      if (event.type === 'system' && event.subtype === 'init') {
        if (isMainSession && isValidClaudeModel(event.model)) activeModel = event.model;
        phase = 'starting';
      } else if (event.type === 'stream_event') {
        const partial = event.event;
        const scopeState = getScopeState(scopeKey);
        if (partial?.type === 'message_start') {
          const msgId = typeof partial.message?.id === 'string' ? partial.message.id : '';
          scopeState.activeMessageId = msgId;
          if (isMainSession && isValidClaudeModel(partial.message?.model)) {
            activeModel = partial.message.model;
          }
          if (msgId && partial.message?.usage) {
            updateMessageUsage(scopeKey, msgId, partial.message.usage, isMainSession);
          }
        } else if (partial?.type === 'content_block_delta') {
          if (isMainSession) {
            firstOutputAt ??= now();
            if (partial.delta?.type === 'text_delta') {
              partialChars += partial.delta.text?.length || 0;
              phase = 'answering';
            } else if (partial.delta?.type === 'thinking_delta') {
              partialChars += partial.delta.thinking?.length || 0;
            }
            partialOutputTokens = Math.ceil(partialChars / 4);
          } else {
            phase = 'tool';
          }
        } else if (partial?.type === 'message_delta') {
          const msgId = scopeState.activeMessageId;
          if (msgId && partial.usage) {
            const prevEntry = messageUsageByKey.get(`${scopeKey}\0${msgId}`);
            updateMessageUsage(scopeKey, msgId, mergeDeltaUsage(prevEntry, partial.usage), isMainSession);
          }
        } else if (partial?.type === 'message_stop') {
          scopeState.activeMessageId = '';
        }
      } else if (event.type === 'assistant') {
        const message = event.message;
        const scopeState = getScopeState(scopeKey);
        if (isMainSession && isValidClaudeModel(message?.model)) {
          activeModel = message.model;
        }
        if (message?.usage) {
          const msgId = (typeof message.id === 'string' && message.id)
            ? message.id
            : (scopeState.activeMessageId || `anon_${steps.length}`);
          updateMessageUsage(scopeKey, msgId, message.usage, isMainSession);
        }
        for (const block of Array.isArray(message?.content) ? message.content : []) {
          if (block.type === 'text' && typeof block.text === 'string') {
            if (isMainSession) {
              firstOutputAt ??= now();
              text += (text ? '\n' : '') + block.text;
              phase = 'answering';
              appendStep({ text: block.text });
            }
          } else if (block.type === 'thinking') {
            if (isMainSession) {
              firstOutputAt ??= now();
              appendStep({ thinking: String(block.thinking ?? '').slice(0, MAX_DIAGNOSTIC) });
            }
          } else if (block.type === 'tool_use' && block.id && !tools.has(block.id)) {
            phase = 'tool';
            const tool = { id: block.id, name: block.name, startedAt: now(), status: 'running' };
            const path = block.input?.file_path || block.input?.notebook_path;
            if (EDIT_TOOLS.has(block.name) && typeof path === 'string' && path && !CONTROL_CHARS.test(path)) {
              tool.path = relative(cwd, resolve(cwd, path));
              tool.args = { path: tool.path };
            }
            tools.set(block.id, tool);
            appendStep({ toolCalls: [tool] });
          }
        }
      } else if (event.type === 'user') {
        phase = 'tool';
        for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
          if (block.type !== 'tool_result') continue;
          const tool = tools.get(block.tool_use_id);
          if (!tool) continue;
          tool.status = block.is_error ? 'failed' : 'completed';
          tool.ok = !block.is_error;
          tool.durationMs = Math.max(0, now() - tool.startedAt);
          if (block.is_error && typeof block.content === 'string') {
            tool.output = block.content.slice(0, MAX_DIAGNOSTIC);
          }
          if (tool.ok && tool.path) touched.add(tool.path);
        }
      } else if (event.type === 'tool_progress') {
        phase = 'tool';
      } else if (event.type === 'result') {
        result = event;
        if (event.usage) aggregateUsage = toPublicUsage(claudeUsageEntry(event.usage));
        if (!hasMainMessageUsage) lastUsage = { ...aggregateUsage };
        if (!event.is_error && typeof event.result === 'string') text = event.result;
        phase = 'finishing';
      } else {
        return;
      }

      if (event.type === 'stream_event') {
        const ts = now();
        if (ts < nextPartialUpdateAt) return;
        nextPartialUpdateAt = ts + 250;
      }
      onProgress?.(snapshot(phase, event.type));
    };

    const completeChild = code => {
      if (finished) return;
      if (!failure && buffer.trim()) {
        if (Buffer.byteLength(buffer, 'utf8') > lineCap) {
          failure = claudeError('claude-output-too-large', 'Claude output line is too large');
        } else {
          try { readEvent(buffer); } catch (err) { failure = err; }
        }
      }
      finished = true;
      clearTimeout(timeoutTimer);
      clearTimeout(idleTimer);
      signal?.removeEventListener('abort', onAbort);
      termination.dispose();
      if (failure) return rejectExec(failure);
      if (result?.is_error || (result && result.subtype && result.subtype !== 'success')) {
        const detail = (Array.isArray(result.errors) ? result.errors.join('\n') : '') || result.result || result.subtype;
        return rejectExec(claudeError('claude-error', String(detail).slice(0, MAX_DIAGNOSTIC)));
      }
      if (code !== 0 || !result) {
        return rejectExec(claudeError('claude-exit', stderr.trim() || `Claude exited with code ${code} without a successful result`));
      }
      resolveExec(snapshot('completed', 'result'));
    };

    const termination = manageWorkerTermination(child, completeChild, { settleAfterExit: true });
    const fail = error => {
      if (failure || finished) return;
      failure = error;
      termination.terminate();
    };
    const onAbort = () => fail(createAbortError());
    const timeoutTimer = setTimeout(() => fail(createTimeoutError('Claude execution timed out')), timeoutMs);
    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => fail(createTimeoutError('Claude execution stopped producing output')), idleTimeoutMs);
    };
    resetIdleTimer();
    signal?.addEventListener('abort', onAbort, { once: true });

    child.once('error', fail);
    child.once('close', completeChild);
    child.stdout.setEncoding('utf8').on('data', chunk => {
      if (failure) return;
      resetIdleTimer();
      buffer += chunk;
      let newline;
      try {
        while (!failure && (newline = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (Buffer.byteLength(line, 'utf8') > lineCap) {
            throw claudeError('claude-output-too-large', 'Claude output line is too large');
          }
          readEvent(line);
        }
        if (Buffer.byteLength(buffer, 'utf8') > lineCap) {
          throw claudeError('claude-output-too-large', 'Claude output line is too large');
        }
      } catch (err) {
        fail(err);
      }
    });
    child.stderr.setEncoding('utf8').on('data', chunk => {
      if (!failure) resetIdleTimer();
      stderr = (stderr + chunk).slice(-MAX_DIAGNOSTIC);
    });
    child.stdin.once('error', err => {
      if (err.code !== 'EPIPE') fail(err);
    });
    child.stdin.end(prompt, 'utf8');
    if (signal?.aborted) onAbort();
  });
}
