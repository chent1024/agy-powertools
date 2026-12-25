import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const EXTERNAL_WORKERS_ACTIVE_REASON = 'external-workers-active';
export const LIVE_WORKER_NO_PID_STALE_MS = 10 * 60 * 1000;
export const WAKEUP_ARMED_GRACE_MS = 30_000;
export const WAKEUP_DISPATCH_STALE_MS = 60_000;
export const WAKEUP_SENT_GRACE_MS = 15_000;
export const WAKEUP_BATCH_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const SAFE_SESSION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{3,127}$/;
const FUTURE_CLOCK_SKEW_MS = 60_000;
const TERMINAL_WORKER_STATUSES = new Set(['completed', 'failed', 'aborted', 'timeout', 'stale']);
const NORMAL_TERMINAL_STATUSES = new Set(['completed', 'failed', 'aborted', 'timeout']);

function resolveNowMs(now) {
  if (typeof now === 'function') {
    const value = Number(now());
    return Number.isFinite(value) ? value : Date.now();
  }
  if (typeof now === 'number' && Number.isFinite(now)) return now;
  return Date.now();
}

function isValidSessionId(value) {
  return typeof value === 'string' && value === value.trim() && SAFE_SESSION_ID_RE.test(value);
}

function readJsonSafe(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function parseHostPid(record) {
  const pid = Number(record?.pid ?? record?.hostPid ?? record?.hostPID);
  return Number.isInteger(pid) && pid > 0 && pid <= 0x7fffffff ? pid : 0;
}

function isFreshTimestamp(ts, nowMs, maxAgeMs) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return false;
  if (value > nowMs + FUTURE_CLOCK_SKEW_MS) return false;
  return nowMs - value <= maxAgeMs;
}

function isSameWorkerRun(liveRecord, sessionRecord) {
  if (!liveRecord || !sessionRecord) return false;
  const liveRunId = typeof liveRecord.runId === 'string' ? liveRecord.runId.trim() : '';
  const sessionRunId = typeof sessionRecord.runId === 'string' ? sessionRecord.runId.trim() : '';
  if (liveRunId && sessionRunId) return liveRunId === sessionRunId;
  const startedAt = Number(liveRecord.startedAt) || 0;
  const finishedAt = Number(sessionRecord.finishedAt) || 0;
  if (startedAt > 0 && finishedAt > 0) return finishedAt >= startedAt;
  return false;
}

export function isHostPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid > 0x7fffffff) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // 只有 ESRCH 能证明进程已退出；EPERM 说明进程仍在运行。
    return err?.code !== 'ESRCH';
  }
}

function readLiveRecords(dataDir) {
  const workersDir = join(dataDir, 'external-workers');
  const records = new Map();

  // 先读兼容文件 live-status.json，再用 live-status/*.json 逐条覆盖或屏蔽。
  const legacy = readJsonSafe(join(workersDir, 'live-status.json'));
  const legacyUpdatedAt = Number(legacy?.updatedAt) || 0;
  for (const list of [legacy?.recent, legacy?.active]) {
    if (!Array.isArray(list)) continue;
    for (const record of list) {
      if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
      if (!isValidSessionId(record.sessionId)) continue;
      records.set(record.sessionId, { record, wrapperUpdatedAt: legacyUpdatedAt });
    }
  }

  const liveDir = join(workersDir, 'live-status');
  let names = [];
  try {
    names = readdirSync(liveDir);
  } catch {}
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const sessionId = name.slice(0, -5);
    if (!isValidSessionId(sessionId)) continue;
    const entry = readJsonSafe(join(liveDir, name));
    if (!entry) continue;
    if (entry.record === null) {
      records.delete(sessionId);
      continue;
    }
    const record = entry.record;
    if (record && typeof record === 'object' && !Array.isArray(record) && record.sessionId === sessionId) {
      records.set(sessionId, { record, wrapperUpdatedAt: Number(entry.updatedAt) || 0 });
    }
  }

  return records;
}

function createSessionReader(dataDir) {
  const sessionsDir = join(dataDir, 'external-workers', 'sessions');
  const cache = new Map();
  return sessionId => {
    if (cache.has(sessionId)) return cache.get(sessionId);
    const parsed = readJsonSafe(join(sessionsDir, `${sessionId}.json`));
    cache.set(sessionId, parsed);
    return parsed;
  };
}

function isRunningEntryAlive(entry, sessionRecord, nowMs, isPidAlive, noPidStaleMs) {
  const record = entry?.record;
  if (!record || record.status !== 'running') return false;
  if (sessionRecord && TERMINAL_WORKER_STATUSES.has(sessionRecord.status) && isSameWorkerRun(record, sessionRecord)) {
    return false;
  }
  const pid = parseHostPid(record);
  if (pid > 0) {
    try {
      return isPidAlive(pid) !== false;
    } catch {
      return true;
    }
  }
  const lastTs = Number(record.updatedAt) || Number(entry.wrapperUpdatedAt) || Number(record.startedAt) || 0;
  return isFreshTimestamp(lastTs, nowMs, noPidStaleMs);
}

function isArmedMemberProtectingBatch({
  member,
  activeWorkerIds,
  liveRecords,
  readSession,
  batchUpdatedAt,
  nowMs,
  armedGraceMs
}) {
  const sessionId = typeof member?.sessionId === 'string' ? member.sessionId.trim() : '';
  if (!isValidSessionId(sessionId)) return false;
  if (activeWorkerIds.has(sessionId)) return true;

  const pinnedRunId = typeof member?.runId === 'string' ? member.runId.trim() : '';
  const liveEntry = liveRecords.get(sessionId);
  const liveRecord = liveEntry?.record || null;
  const sessionRecord = readSession(sessionId);

  const liveMatchesRun = liveRecord && (!pinnedRunId || !liveRecord.runId || liveRecord.runId === pinnedRunId);
  const sessionMatchesRun = sessionRecord && (!pinnedRunId || !sessionRecord.runId || sessionRecord.runId === pinnedRunId);

  if (!liveMatchesRun && !sessionMatchesRun) {
    // 刚创建的批次可能还未落盘 live-status/session 文件，短宽限期内先保护。
    return isFreshTimestamp(batchUpdatedAt, nowMs, armedGraceMs);
  }

  if (liveMatchesRun && NORMAL_TERMINAL_STATUSES.has(liveRecord.status)) {
    const doneTs = Number(liveRecord.finishedAt) || Number(liveRecord.updatedAt) || Number(liveEntry.wrapperUpdatedAt) || 0;
    if (isFreshTimestamp(doneTs, nowMs, armedGraceMs)) return true;
  }

  if (sessionMatchesRun && NORMAL_TERMINAL_STATUSES.has(sessionRecord.status)) {
    const doneTs = Number(sessionRecord.finishedAt) || Number(sessionRecord.updatedAt) || 0;
    if (isFreshTimestamp(doneTs, nowMs, armedGraceMs)) return true;
  }

  return false;
}

/**
 * 只读检查本机是否存在活跃的外部子代理或尚未完结/处于投递宽限期的唤醒批次。
 * 仅依赖 Node 内置模块，确保独立更新进程 bootstrap 环境中可零风险加载。
 */
export function inspectExternalRuntimeBusy(dataDir, {
  now = Date.now,
  isPidAlive = isHostPidAlive,
  noPidStaleMs = LIVE_WORKER_NO_PID_STALE_MS,
  armedGraceMs = WAKEUP_ARMED_GRACE_MS,
  dispatchStaleMs = WAKEUP_DISPATCH_STALE_MS,
  sentGraceMs = WAKEUP_SENT_GRACE_MS,
  batchMaxAgeMs = WAKEUP_BATCH_MAX_AGE_MS
} = {}) {
  if (typeof dataDir !== 'string' || !dataDir.trim()) {
    return { busy: false, activeWorkerCount: 0, activeBatchCount: 0, sentGraceBatchCount: 0, reason: '' };
  }

  const nowMs = resolveNowMs(now);
  const liveRecords = readLiveRecords(dataDir);
  const readSession = createSessionReader(dataDir);
  const activeWorkerIds = new Set();

  for (const [sessionId, entry] of liveRecords.entries()) {
    if (entry?.record?.status !== 'running') continue;
    const sessionRecord = readSession(sessionId);
    if (isRunningEntryAlive(entry, sessionRecord, nowMs, isPidAlive, noPidStaleMs)) {
      activeWorkerIds.add(sessionId);
    }
  }

  const activeWorkerCount = activeWorkerIds.size;
  let activeBatchCount = 0;
  let sentGraceBatchCount = 0;

  const batchesDir = join(dataDir, 'external-wakeup', 'batches');
  let batchNames = [];
  try {
    batchNames = readdirSync(batchesDir);
  } catch {}

  for (const name of batchNames) {
    if (!name.endsWith('.json')) continue;
    const batch = readJsonSafe(join(batchesDir, name));
    if (!batch) continue;
    const ownerConversationId = typeof batch.ownerConversationId === 'string' ? batch.ownerConversationId.trim() : '';
    if (!ownerConversationId || batch.ownerVerified !== true || batch.notifyOnComplete === false) continue;

    const batchUpdatedAt = Number(batch.updatedAt) || Number(batch.createdAt) || 0;
    if (!isFreshTimestamp(batchUpdatedAt, nowMs, batchMaxAgeMs)) continue;

    const state = batch.state;
    if (state === 'claimed' || state === 'dispatching') {
      const dispatchTs = Number(batch.dispatchedAt) || Number(batch.claimedAt) || batchUpdatedAt;
      if (isFreshTimestamp(dispatchTs, nowMs, dispatchStaleMs)) {
        activeBatchCount += 1;
      }
      continue;
    }

    if (state === 'sent') {
      const sentTs = Number(batch.sentAt) || Number(batch.updatedAt) || 0;
      if (isFreshTimestamp(sentTs, nowMs, sentGraceMs)) {
        sentGraceBatchCount += 1;
      }
      continue;
    }

    if (state === 'armed' && batch.kind !== 'question' && Array.isArray(batch.members) && batch.members.length > 0) {
      const protectedByMember = batch.members.some(member => isArmedMemberProtectingBatch({
        member,
        activeWorkerIds,
        liveRecords,
        readSession,
        batchUpdatedAt,
        nowMs,
        armedGraceMs
      }));
      if (protectedByMember) {
        activeBatchCount += 1;
      }
    }
  }

  const busy = activeWorkerCount > 0 || activeBatchCount > 0 || sentGraceBatchCount > 0;
  return {
    busy,
    activeWorkerCount,
    activeBatchCount,
    sentGraceBatchCount,
    reason: busy ? EXTERNAL_WORKERS_ACTIVE_REASON : ''
  };
}

export function isExternalRuntimeBusy(dataDir, options) {
  return inspectExternalRuntimeBusy(dataDir, options).busy;
}
