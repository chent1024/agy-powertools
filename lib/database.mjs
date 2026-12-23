import { createRequire } from 'node:module';
import { closeSync, existsSync, lstatSync, mkdtempSync, openSync, readSync, rmSync, statSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fields, first, nested, string, milliseconds } from './protobuf.mjs';

let DatabaseSync;
try {
  ({ DatabaseSync } = process.getBuiltinModule?.('node:sqlite')
    || (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')
      ? createRequire(import.meta.url)('node:sqlite')
      : (typeof require === 'function' ? require('node:sqlite') : {})));
} catch { /* Older Node uses transcript fallback. */ }
export const hasSqlite = typeof DatabaseSync === 'function';
const cache = new Map();
const DATABASE_CACHE_LIMIT = 16;
const DATABASE_CACHE_IDLE_MS = 60_000;
let dbCacheIdleTimer = null;
export function evictDatabaseCache() {
  if (dbCacheIdleTimer) {
    clearTimeout(dbCacheIdleTimer);
    dbCacheIdleTimer = null;
  }
  cache.clear();
}
function scheduleDatabaseCacheIdleEvict() {
  if (dbCacheIdleTimer) clearTimeout(dbCacheIdleTimer);
  dbCacheIdleTimer = setTimeout(() => {
    dbCacheIdleTimer = null;
    cache.clear();
  }, DATABASE_CACHE_IDLE_MS);
  dbCacheIdleTimer.unref?.();
}
// Verified Antigravity model enums, independent of the generations in a conversation.
const KNOWN_MODEL_ENUMS = new Map([
  [342, 'GPT-OSS 120B (Medium)'],
  [1016, 'Gemini 3.1 Pro (High)'],
  [1026, 'Claude Opus 4.6 (Thinking)'],
  [1035, 'Claude Sonnet 4.6 (Thinking)'],
  [1071, 'Gemini 3.6 Flash (High)'],
  [1132, 'Gemini 3.5 Flash (High)'],
  [1298, 'Gemini 3.7 Flash'],
  [1318, 'Gemini 3.8 Flash (High)'],
  [1319, 'Gemini 3.8 Flash (Medium)'],
  [1320, 'Gemini 3.8 Flash'],
  [1401, 'Claude Opus 5.5 (Medium)'],
  [1402, 'Claude Opus 5.5 (High)'],
  [1417, 'Gemini Argon (High)'],
  [1418, 'Gemini Argon (Medium)'],
  [1419, 'Gemini Argon (Low)'],
  [1427, 'Gemini Carbon (High)'],
  [1437, 'Gemini Carbon (Medium)'],
  [1525, 'Gemini Hydrogen (High)'],
  [1526, 'Gemini Hydrogen (Medium)'],
  [1527, 'Gemini Hydrogen (Low)'],
  [1528, 'Gemini Hydrogen (XHigh)'],
  [1530, 'Gemini Hydrogen (High)'],
  [1531, 'Gemini Hydrogen (XHigh)'],
  [1532, 'Gemini Neon (High)'],
  [1533, 'Gemini Neon (Medium)'],
  [1535, 'Gemini Neon (XHigh)'],
  [1537, 'Orchestrator (Neon)'],
  [1667, 'Orchestrator (Carbon)'],
  [1668, 'Orchestrator (Argon)'],
  [1669, 'Gemini Hydrogen (Orchestrator)']
]);

export const knownModelName = modelEnum => KNOWN_MODEL_ENUMS.get(modelEnum) || '';

// Field numbers verified against Antigravity 2.31.0's bundled descriptors.
export function decodeGeneration(bytes) {
  const generation = fields(bytes);
  const chat = nested(generation, 1); // CortexStepGeneratorMetadata.chat_model
  const plannerConfig = nested(generation, 3); // CascadePlannerConfig
  const planExecute = nested(plannerConfig, 60); // PlanExecuteConfig
  const usage = nested(chat, 4); // ChatModelMetadata.usage
  const start = nested(chat, 9);
  const context = nested(start, 10); // ChatStartMetadata.context_window_metadata
  const breakdown = nested(context, 3);
  const modelEnum = first(chat, 3, 0) || null;
  const executionModelEnum = first(planExecute, 1, 0) || null;
  return {
    executionId: string(generation, 4), error: string(generation, 5),
    stepIndices: (generation.get(2) || []).flatMap(value => {
      if (typeof value === 'number') return [value];
      const indices = []; let index = 0, shift = 0;
      for (const byte of value) { index |= (byte & 127) << shift; if (byte & 128) shift += 7; else { indices.push(index); index = 0; shift = 0; } }
      return indices;
    }),
    modelName: string(chat, 21) || string(chat, 19) || KNOWN_MODEL_ENUMS.get(modelEnum) || '',
    responseModel: string(chat, 19),
    responseModelFull: string(chat, 22),
    apiProvider: first(usage, 6, 0) || null,
    serviceTier: string(usage, 13),
    modelEnum,
    executionModelEnum,
    role: executionModelEnum ? (modelEnum === executionModelEnum ? 'execution' : 'planner') : '',
    providerInputTokens: usage.has(2) || usage.has(5) ? first(usage, 2, 0) + first(usage, 5, 0) : null,
    inputTokens: first(usage, 2, 0), cacheReadTokens: first(usage, 5, 0),
    outputTokens: first(usage, 3, 0),
    thinkingTokens: first(usage, 9, 0), responseTokens: first(usage, 10, 0),
    requestId: (() => { for (const bytes of chat.get(20) || []) { const entry = fields(bytes); if (string(entry, 1) === 'request_id') return string(entry, 2); } return ''; })(),
    retries: first(chat, 14, 0),
    retryErrors: (chat.get(17) || []).map(bytes=>string(fields(bytes),3)).filter(Boolean),
    ttftMs: milliseconds(first(chat, 11)), streamingMs: milliseconds(first(chat, 12)),
    context: first(context, 4, 0) > 0 ? {
      usedTokens: first(context, 1, 0), maxTokens: first(context, 4),
      categories: (breakdown.get(1) || []).map((bytes, index) => {
        const group = fields(bytes);
        const children = (group.get(5) || []).map(bytes => {
          const child = fields(bytes);
          return { label: string(child, 1), tokens: first(child, 3, 0) };
        });
        return { key: `group-${index}`, label: string(group, 1), tokens: first(group, 4, 0), children, tone: 'active' };
      })
    } : null
  };
}

function estimateTextTokens(text = '') {
  if (!text) return 0;
  let cjk = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3400 && code <= 0x4DBF) || (code >= 0x3000 && code <= 0x303F) || (code >= 0xFF00 && code <= 0xFFEF)) cjk++;
  }
  const other = text.length - cjk;
  return Math.ceil(cjk * 1.15 + other / 3.8);
}

export function decodeCheckpointTokens(stepPayload) {
  if (!stepPayload || !stepPayload.length) return 0;
  try {
    const payload = fields(stepPayload);
    const cp = nested(payload, 30);
    if (!cp || !cp.size) return 0;
    const summary = string(cp, 5);
    let tokens = estimateTextTokens(summary);
    for (const reqBuf of cp.get(30) || []) {
      if (typeof reqBuf === 'number') continue;
      const reqText = string(fields(reqBuf), 1);
      tokens += estimateTextTokens(reqText);
    }
    const artifactCount = (cp.get(14) || []).length;
    tokens += Math.min(artifactCount, 200) * 35;
    return tokens > 0 ? Math.max(500, tokens) : 0;
  } catch { return 0; }
}

export function classifyCheckpoint(stepPayload, { status = null, hasStatus = false, hasPayload = true } = {}) {
  if (!hasPayload) {
    return { isCompaction: !hasStatus || status === 3 || status === 5, summaryTokens: 0 };
  }
  if (stepPayload && stepPayload.length) {
    try {
      const payload = fields(stepPayload);
      const cp = nested(payload, 30);
      if (cp && cp.size) {
        if (string(cp, 5)) {
          return { isCompaction: true, summaryTokens: decodeCheckpointTokens(stepPayload) };
        }
        // Payload field 30 without field 5 (summary) is a non-compaction checkpoint
        // (e.g. early-turn title/intent summary with field 4).
        return { isCompaction: false, summaryTokens: 0 };
      }
      // Antigravity strips field 30 and marks status = 5 (CLEARED) when a newer compaction
      // supersedes a historical compaction step.
      if (hasStatus && status === 5) {
        return { isCompaction: true, summaryTokens: 0 };
      }
      return { isCompaction: false, summaryTokens: 0 };
    } catch {
      return { isCompaction: false, summaryTokens: 0 };
    }
  }
  if (hasStatus && status === 5) {
    return { isCompaction: true, summaryTokens: 0 };
  }
  return { isCompaction: false, summaryTokens: 0 };
}

function fieldString(map, number) {
  const val = first(map, number);
  return val && typeof val !== 'number' ? Buffer.from(val).toString('utf8') : '';
}

export function parseWorkspaceUri(uri = '') {
  const raw = String(uri || '').trim();
  if (!raw) return null;
  let path = raw;
  if (/^file:\/\//i.test(path)) {
    path = path.replace(/^file:\/\//i, '');
    if (/^localhost\//i.test(path)) path = path.slice('localhost'.length);
  } else if (/^vscode-remote:\/\//i.test(path)) {
    path = path.replace(/^vscode-remote:\/\/[^/]*/i, '');
  }
  try {
    path = decodeURIComponent(path);
  } catch { /* Keep raw path if percent-encoding is malformed. */ }
  path = path.replace(/\\/g, '/');
  if (/^\/[a-zA-Z]:(?:\/|$)/.test(path)) path = path.slice(1);
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (!path) return null;
  const segments = path.split('/').filter(Boolean);
  const name = segments.at(-1) || path;
  return { name, path };
}

export function decodeWorkspaceMetadata(bytes) {
  if (!bytes || !bytes.length) return null;
  try {
    const root = fields(bytes);
    for (const buf of root.get(1) || []) {
      if (!buf || typeof buf === 'number' || !buf.length) continue;
      try {
        const w = fields(buf);
        const parsed = parseWorkspaceUri(fieldString(w, 1) || fieldString(w, 2));
        if (parsed) return parsed;
      } catch { /* Ignore malformed workspace entry. */ }
    }
    for (const buf of root.get(7) || []) {
      if (!buf || typeof buf === 'number' || !buf.length) continue;
      const raw = Buffer.from(buf).toString('utf8').trim();
      if (!/^(?:file:\/\/|vscode-remote:\/\/|[a-zA-Z]:[\\/]|\/)/i.test(raw)) continue;
      const parsed = parseWorkspaceUri(raw);
      if (parsed) return parsed;
    }
  } catch { /* Ignore malformed trajectory metadata blobs. */ }
  return null;
}

export function decodeWorkspaceDetails(bytes) {
  if (!bytes || !bytes.length) return null;
  try {
    const root = fields(bytes);
    const projectId = fieldString(root, 18);
    const worktreeId = fieldString(root, 19);
    const workspaces = [];
    for (const buf of root.get(1) || []) {
      if (!buf || typeof buf === 'number' || !buf.length) continue;
      try {
        const w = fields(buf);
        const folderParsed = parseWorkspaceUri(fieldString(w, 1) || fieldString(w, 2));
        if (!folderParsed) continue;
        const gitRootParsed = parseWorkspaceUri(fieldString(w, 2));
        const repoMeta = nested(w, 3);
        const repoName = repoMeta ? fieldString(repoMeta, 1) : '';
        const recordedBranch = fieldString(w, 4);
        workspaces.push({
          name: folderParsed.name,
          path: folderParsed.path,
          ...(gitRootParsed ? { gitRootPath: gitRootParsed.path } : {}),
          ...(repoName ? { repoName } : {}),
          ...(recordedBranch ? { recordedBranch } : {})
        });
      } catch { /* Ignore malformed workspace entry. */ }
    }
    if (!workspaces.length) {
      for (const buf of root.get(7) || []) {
        if (!buf || typeof buf === 'number' || !buf.length) continue;
        const raw = Buffer.from(buf).toString('utf8').trim();
        if (!/^(?:file:\/\/|vscode-remote:\/\/|[a-zA-Z]:[\\/]|\/)/i.test(raw)) continue;
        const parsed = parseWorkspaceUri(raw);
        if (parsed) workspaces.push({ name: parsed.name, path: parsed.path });
      }
    }
    if (!workspaces.length) return null;
    return {
      ...workspaces[0],
      ...(projectId ? { projectId } : {}),
      ...(worktreeId ? { worktreeId } : {}),
      workspaces
    };
  } catch { /* Ignore malformed trajectory metadata blobs. */ }
  return null;
}

function fileStamp(filePath) {
  try {
    const stat = statSync(filePath);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch { return ''; }
}

export function walFileStamp(walPath) {
  try {
    const stat = statSync(walPath);
    return stat.size > 0 ? `${stat.mtimeMs}:${stat.size}` : '';
  } catch (error) {
    return ['ENOENT', 'ENOTDIR'].includes(error?.code) ? '' : null;
  }
}

const MAX_STAGE_ATTEMPTS = 3;
const ROLLBACK_JOURNAL_HEADER_BYTES = 28;
export const DEFAULT_MAX_STAGE_SNAPSHOT_BYTES = 64 * 1024 * 1024;
const STAGE_COPY_CHUNK_BYTES = 64 * 1024;

function sourceFileState(filePath) {
  try {
    const s = statSync(filePath);
    if (!s.isFile()) return null;
    return {
      sig: `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}`,
      mtimeMs: s.mtimeMs,
      size: s.size
    };
  } catch (error) {
    return ['ENOENT', 'ENOTDIR'].includes(error?.code) ? 'missing' : null;
  }
}

function rollbackJournalState(journalPath) {
  let st;
  try {
    st = lstatSync(journalPath);
  } catch (error) {
    return ['ENOENT', 'ENOTDIR'].includes(error?.code)
      ? { active: false, sig: 'missing' }
      : { active: true, sig: null };
  }
  if (!st.isFile()) return { active: true, sig: null };
  const sig = `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}:${st.ctimeMs}`;
  if (st.size === 0) return { active: false, sig };
  if (st.size < ROLLBACK_JOURNAL_HEADER_BYTES) return { active: true, sig };
  const buf = Buffer.alloc(ROLLBACK_JOURNAL_HEADER_BYTES);
  let fd;
  try {
    fd = openSync(journalPath, 'r');
    if (readSync(fd, buf, 0, ROLLBACK_JOURNAL_HEADER_BYTES, 0) < ROLLBACK_JOURNAL_HEADER_BYTES) {
      return { active: true, sig };
    }
  } catch {
    return { active: true, sig: null };
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
  return { active: buf.some(byte => byte !== 0), sig };
}

function copyFileBounded(src, dest, maxBytes) {
  if (!Number.isFinite(maxBytes) || maxBytes < 0) {
    const err = new Error('Stage snapshot byte budget exceeded');
    err.code = 'STAGE_BUDGET_EXCEEDED';
    throw err;
  }
  let inFd;
  let outFd;
  let copied = 0;
  const buf = Buffer.allocUnsafe(Math.min(STAGE_COPY_CHUNK_BYTES, Math.max(1024, Math.floor(maxBytes) + 1)));
  try {
    inFd = openSync(src, 'r');
    outFd = openSync(dest, 'w', 0o600);
    while (true) {
      const toRead = Math.min(buf.length, Math.max(1, maxBytes - copied + 1));
      const n = readSync(inFd, buf, 0, toRead, null);
      if (n <= 0) break;
      copied += n;
      if (copied > maxBytes) {
        const err = new Error('Stage snapshot byte budget exceeded');
        err.code = 'STAGE_BUDGET_EXCEEDED';
        throw err;
      }
      let offset = 0;
      while (offset < n) {
        offset += writeSync(outFd, buf, offset, n - offset);
      }
    }
    return copied;
  } finally {
    if (inFd !== undefined) { try { closeSync(inFd); } catch {} }
    if (outFd !== undefined) { try { closeSync(outFd); } catch {} }
  }
}

function openReadOnlyDatabase(path, {
  noSidecarWrites = false,
  walStamp = '',
  initialStamp = null,
  maxStageBytes = DEFAULT_MAX_STAGE_SNAPSHOT_BYTES,
  stageBudget = null
} = {}) {
  if (!noSidecarWrites) {
    return {
      db: new DatabaseSync(path, { readOnly: true }),
      cleanup: null,
      verifyConsistent: null,
      snapshotStamp: initialStamp
    };
  }
  const walPath = `${path}-wal`;
  const journalPath = `${path}-journal`;
  const journalInitial = rollbackJournalState(journalPath);
  if (journalInitial.active) {
    throw new Error('Active SQLite rollback journal');
  }
  if (walStamp === '') {
    const dbBefore = sourceFileState(path);
    const walBefore = sourceFileState(walPath);
    if (!dbBefore || dbBefore === 'missing') {
      throw new Error('Unstable SQLite source before immutable open');
    }
    if (walBefore === 'missing' || (walBefore && walBefore.size === 0)) {
      const journalCheck = rollbackJournalState(journalPath);
      if (journalCheck.active || journalCheck.sig !== journalInitial.sig) {
        throw new Error('Unstable SQLite rollback journal before immutable open');
      }
      const snapshotStamp = `${dbBefore.mtimeMs}:${dbBefore.size}|`;
      const uri = `${pathToFileURL(path).href}?mode=ro&immutable=1`;
      return {
        db: new DatabaseSync(uri, { readOnly: true }),
        cleanup: null,
        snapshotStamp,
        verifyConsistent: () => {
          const journalAfter = rollbackJournalState(journalPath);
          if (journalAfter.active || journalAfter.sig !== journalInitial.sig) return false;
          const walAfter = sourceFileState(walPath);
          if (!walAfter || (walAfter !== 'missing' && walAfter.size > 0)) return false;
          const dbAfter = sourceFileState(path);
          return Boolean(dbAfter && dbAfter !== 'missing' && dbAfter.sig === dbBefore.sig);
        }
      };
    }
  }
  const perDbCap = Number.isFinite(maxStageBytes) && maxStageBytes >= 0 ? maxStageBytes : DEFAULT_MAX_STAGE_SNAPSHOT_BYTES;
  const stageDir = mkdtempSync(join(tmpdir(), 'agy-ro-db-'));
  const stagedPath = join(stageDir, 'db.sqlite');
  const stagedWalPath = `${stagedPath}-wal`;
  try {
    for (let attempt = 0; attempt < MAX_STAGE_ATTEMPTS; attempt++) {
      const journalBefore = rollbackJournalState(journalPath);
      if (journalBefore.active) continue;
      const dbBefore = sourceFileState(path);
      const walBefore = sourceFileState(walPath);
      if (!dbBefore || dbBefore === 'missing' || !walBefore) {
        throw new Error('Unstable SQLite source before staging');
      }
      const walSize = walBefore === 'missing' ? 0 : walBefore.size;
      const estimatedBytes = dbBefore.size + walSize;
      const sharedCap = stageBudget && Number.isFinite(stageBudget.remainingBytes) ? stageBudget.remainingBytes : Infinity;
      const effectiveCap = Math.min(perDbCap, sharedCap);
      if (estimatedBytes > effectiveCap) {
        const err = new Error('Stage snapshot byte budget exceeded');
        err.code = 'STAGE_BUDGET_EXCEEDED';
        throw err;
      }
      let attemptBytes = 0;
      try {
        attemptBytes += copyFileBounded(path, stagedPath, effectiveCap);
        if (walBefore !== 'missing') {
          attemptBytes += copyFileBounded(walPath, stagedWalPath, effectiveCap - attemptBytes);
        } else {
          rmSync(stagedWalPath, { force: true });
        }
      } catch (error) {
        rmSync(stagedPath, { force: true });
        rmSync(stagedWalPath, { force: true });
        if (stageBudget && Number.isFinite(stageBudget.remainingBytes)) {
          stageBudget.remainingBytes = Math.max(0, stageBudget.remainingBytes - attemptBytes);
        }
        if (error?.code === 'ENOENT') continue;
        throw error;
      }
      if (stageBudget && Number.isFinite(stageBudget.remainingBytes)) {
        stageBudget.remainingBytes = Math.max(0, stageBudget.remainingBytes - attemptBytes);
      }
      const journalAfter = rollbackJournalState(journalPath);
      const dbAfter = sourceFileState(path);
      const walAfter = sourceFileState(walPath);
      const walMatches = walBefore === 'missing'
        ? walAfter === 'missing'
        : Boolean(walAfter && walAfter !== 'missing' && walBefore.sig === walAfter.sig);
      if (
        !journalAfter.active &&
        journalAfter.sig === journalBefore.sig &&
        dbAfter &&
        dbAfter !== 'missing' &&
        dbBefore.sig === dbAfter.sig &&
        walMatches
      ) {
        const walPart = walBefore !== 'missing' && walBefore.size > 0 ? `${walBefore.mtimeMs}:${walBefore.size}` : '';
        const snapshotStamp = `${dbBefore.mtimeMs}:${dbBefore.size}|${walPart}`;
        return {
          db: new DatabaseSync(stagedPath),
          cleanup: () => { try { rmSync(stageDir, { recursive: true, force: true }); } catch {} },
          verifyConsistent: null,
          snapshotStamp
        };
      }
      rmSync(stagedPath, { force: true });
      rmSync(stagedWalPath, { force: true });
    }
    throw new Error('SQLite source changed during staging');
  } catch (error) {
    try { rmSync(stageDir, { recursive: true, force: true }); } catch {}
    throw error;
  }
}

function parseOpenDatabase(db, toolCallOwnerStepIndices) {
  db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000;');
  const generations = [];
  const coveredSteps = new Set();
  const coveredRequestIds = new Set();
  for (const row of db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx').all()) {
    try {
      const g = { index: row.idx, ...decodeGeneration(row.data) };
      generations.push(g);
      for (const si of g.stepIndices || []) coveredSteps.add(si);
      if (g.requestId) coveredRequestIds.add(g.requestId);
    } catch { /* Incomplete record. */ }
  }
  const genModelsByStep = [];
  for (const g of generations) {
    const resolved = g.modelName || KNOWN_MODEL_ENUMS.get(g.modelEnum);
    if (!resolved) continue;
    const maxStep = Array.isArray(g.stepIndices) && g.stepIndices.length ? Math.max(...g.stepIndices) : -1;
    genModelsByStep.push({ step: maxStep, genIndex: g.index, modelEnum: g.modelEnum || null, modelName: resolved });
  }
  const resolvePrecedingModel = (stepIdx, modelEnum) => {
    let best = null, matchingEnum = null;
    const later = (a, b) => !b || a.step > b.step || (a.step === b.step && a.genIndex > b.genIndex);
    for (const item of genModelsByStep) {
      if (item.step < 0 || item.step >= stepIdx) continue;
      if (later(item, best)) best = item;
      if (modelEnum && item.modelEnum === modelEnum && later(item, matchingEnum)) matchingEnum = item;
    }
    return matchingEnum?.modelName || KNOWN_MODEL_ENUMS.get(modelEnum) || best?.modelName || '';
  };
  const times = new Map();
  const checkpointSteps = [];
  const checkpointRequests = [];
  const checkpointRows = [];
  const cols = db.prepare('PRAGMA table_info(steps)').all().map(col => col.name);
  const hasStepType = cols.includes('step_type');
  const hasStatus = cols.includes('status');
  const hasPayload = cols.includes('step_payload');
  const stepQuery = hasStepType
    ? `SELECT idx, step_type${hasStatus ? ', status' : ''}, metadata FROM steps ORDER BY idx`
    : 'SELECT idx, metadata FROM steps ORDER BY idx';
  for (const row of db.prepare(stepQuery).all()) {
    try {
      const f = fields(row.metadata);
      const createdMs = milliseconds(first(f, 1));
      const viewableMs = milliseconds(first(f, 6));
      const finishedMs = milliseconds(first(f, 7));
      const completedMs = milliseconds(first(f, 8));
      const startedMs = milliseconds(first(f, 32));
      const timing = { createdMs, viewableMs, finishedMs, completedMs, startedMs };
      times.set(row.idx, timing);
      // CortexStepMetadata.tool_call contains the same call ID as the owning planner response.
      if (f.has(4)) timing.toolCallId = string(nested(f, 4), 1);
      if (hasStepType && row.step_type === 23) {
        checkpointRows.push({
          idx: row.idx,
          status: hasStatus ? row.status : null,
          metaFields: f,
          createdMs,
          finishedMs,
          completedMs,
          startedMs
        });
      }
    } catch {
      if (hasStepType && row.step_type === 23) {
        checkpointRows.push({
          idx: row.idx,
          status: hasStatus ? row.status : null,
          metaFields: null,
          createdMs: null,
          finishedMs: null,
          completedMs: null,
          startedMs: null
        });
      }
    }
  }
  let latestCheckpoint = null;
  const payloadStmt = hasPayload && checkpointRows.length
    ? db.prepare('SELECT step_payload FROM steps WHERE idx = ?')
    : null;
  for (const row of checkpointRows) {
    let stepPayload = null;
    if (payloadStmt) {
      try { stepPayload = payloadStmt.get(row.idx)?.step_payload ?? null; } catch {}
    }
    const { isCompaction, summaryTokens } = classifyCheckpoint(stepPayload, {
      status: row.status,
      hasStatus,
      hasPayload
    });
    if (isCompaction) {
      checkpointSteps.push(row.idx);
      if (!hasStatus || row.status === 3) {
        latestCheckpoint = { stepIndex: row.idx, summaryTokens };
      }
    }
    const f = row.metaFields;
    if (f && !coveredSteps.has(row.idx)) {
      // CHECKPOINT LLM calls record token usage in steps.metadata field 9 (mirrored in 28.2)
      // without creating a gen_metadata row. Keep them separate from generations so context
      // window calculations remain unaffected.
      const usage9 = f.has(9) ? nested(f, 9) : null;
      const hasUsage9 = Boolean(
        usage9 && usage9.size &&
        (first(usage9, 2, 0) > 0 || first(usage9, 3, 0) > 0 || first(usage9, 5, 0) > 0)
      );
      const usage = hasUsage9 ? usage9 : nested(nested(f, 28), 2);
      if (usage && usage.size) {
        const modelEnum = first(usage, 1, 0) || null;
        const inputTokens = first(usage, 2, 0);
        const outputTokens = first(usage, 3, 0);
        const cacheReadTokens = first(usage, 5, 0);
        const thinkingTokens = first(usage, 9, 0);
        const responseTokens = first(usage, 10, 0);
        const requestId = string(usage, 7) || string(usage, 11) || string(f, 35) || '';
        if ((inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0) && (!requestId || !coveredRequestIds.has(requestId))) {
          const endMs = row.completedMs ?? row.finishedMs;
          const startAnchorMs = Number.isFinite(row.createdMs) ? row.createdMs : row.startedMs;
          const durationMs = Number.isFinite(startAnchorMs) && Number.isFinite(endMs) && endMs >= startAnchorMs
            ? endMs - startAnchorMs
            : null;
          const modelName = resolvePrecedingModel(row.idx, modelEnum);
          if (requestId) coveredRequestIds.add(requestId);
          checkpointRequests.push({
            stepIndex: row.idx,
            modelEnum,
            modelName,
            requestId,
            timestampMs: Number.isFinite(startAnchorMs) ? startAnchorMs : (Number.isFinite(endMs) ? endMs : null),
            durationMs,
            inputTokens,
            cacheReadTokens,
            outputTokens,
            thinkingTokens,
            responseTokens,
            isCompaction
          });
        }
      }
    }
  }
  let workspace = null;
  let workspaceDetails = null;
  try {
    const metaRow = db.prepare("SELECT data FROM trajectory_metadata_blob WHERE id = 'main'").get();
    if (metaRow?.data) {
      workspace = decodeWorkspaceMetadata(metaRow.data);
      workspaceDetails = decodeWorkspaceDetails(metaRow.data);
    }
  } catch { /* Older or minimal conversation DBs may omit trajectory_metadata_blob. */ }
  const plannerToolCallIds = new Map();
  if (toolCallOwnerStepIndices.length) {
    const plannerPayload = hasStepType && hasPayload
      ? db.prepare('SELECT step_payload FROM steps WHERE idx = ? AND step_type = 15') : null;
    for (const index of toolCallOwnerStepIndices) {
      // CortexStep.planner_response (20) contains the ordered tool_calls (7).
      let ids = [];
      try {
        const row = plannerPayload?.get(index);
        ids = (nested(fields(row?.step_payload), 20).get(7) || []).map(call => string(fields(call), 1));
      } catch { /* A missing or incomplete planner payload cannot verify tool ownership. */ }
      plannerToolCallIds.set(index, ids);
    }
  }
  return { generations, times, checkpointSteps, latestCheckpoint, checkpointRequests, workspace, workspaceDetails, plannerToolCallIds };
}

export function readDatabase(appDataDir, conversationId, {
  force = false,
  walStamp: observedWalStamp,
  noSidecarWrites = false,
  maxStageBytes = DEFAULT_MAX_STAGE_SNAPSHOT_BYTES,
  stageBudget = null,
  toolCallOwnerStepIndices = []
} = {}) {
  const path = join(appDataDir, 'conversations', `${conversationId}.db`);
  if (!hasSqlite || !existsSync(path)) return null;
  const walStamp = observedWalStamp === undefined ? walFileStamp(`${path}-wal`) : observedWalStamp;
  const mainStamp = walStamp === null ? '' : fileStamp(path);
  const stamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;
  const cached = cache.get(path);
  if (!force && stamp !== null && cached?.stamp === stamp &&
      toolCallOwnerStepIndices.every(index => cached.value.plannerToolCallIds.has(index))) {
    cache.delete(path);
    cache.set(path, cached);
    return cached.value;
  }
  const maxReadAttempts = noSidecarWrites ? MAX_STAGE_ATTEMPTS : 1;
  for (let readAttempt = 0; readAttempt < maxReadAttempts; readAttempt++) {
    let db;
    let cleanup = null;
    let verifyConsistent = null;
    let snapshotStamp = null;
    try {
      const attemptWalStamp = readAttempt === 0 ? walStamp : walFileStamp(`${path}-wal`);
      ({ db, cleanup, verifyConsistent, snapshotStamp } = openReadOnlyDatabase(path, {
        noSidecarWrites,
        walStamp: attemptWalStamp,
        initialStamp: stamp,
        maxStageBytes,
        stageBudget
      }));
      const value = parseOpenDatabase(db, toolCallOwnerStepIndices);
      if (verifyConsistent && !verifyConsistent()) {
        continue;
      }
      Object.defineProperty(value, 'snapshotStamp', { value: snapshotStamp });
      if (snapshotStamp !== null) {
        cache.delete(path);
        if (cache.size >= DATABASE_CACHE_LIMIT) cache.delete(cache.keys().next().value);
        cache.set(path, { stamp: snapshotStamp, value });
        scheduleDatabaseCacheIdleEvict();
      }
      return value;
    } catch {
      return null;
    } finally {
      db?.close();
      cleanup?.();
    }
  }
  return null;
}
