import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, promises as fsp, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import {
  canonicalPathIdentity,
  discoverExternalAcpSources,
  isExternalAcpSource,
  isOrcaAcpEnabled,
  isT3AcpEnabled,
  usageDirKey
} from './acp-discovery.mjs';
import { atomicRenameAsync, atomicWriteFile } from './atomic-fs.mjs';
import { DEFAULT_MAX_STAGE_SNAPSHOT_BYTES, readDatabase, walFileStamp } from './database.mjs';
import { distributionProjects, isBufferedTailFlush, projectIdentity, requestRetryErrors, resolveRequestSpeed, summarizeProjects } from './dashboard.mjs';
import { computeEventTsBounds, isAnalyticsStoreSupported, openAnalyticsStore } from './analytics-store.mjs';

export { discoverExternalAcpSources, distributionProjects, isExternalAcpSource, projectIdentity, summarizeProjects };

const DASHBOARD_CACHE_TTL_MS = 30000;
const ACTIVE_DB_AGE_MS = 24 * 60 * 60 * 1000;
const CLI_APP_DIR_NAME = 'antigravity-cli';
const DESKTOP_APP_DIR_NAME = 'antigravity';
const DEFAULT_MAX_SCAN_STAGE_BYTES = 128 * 1024 * 1024;
const AMBIGUOUS_DISPLAY_MODEL_ENUMS = new Set([1525, 1528, 1530, 1531]);

/**
 * Resolve display project name and path for Orca workspaces and external ACP sessions.
 */
function resolveProjectAttribution(workspace, source = '', sourceLabel = '') {
  if (workspace?.path || workspace?.name) {
    const rawPath = String(workspace.path || '').trim().replace(/\\/g, '/');
    const botMatch = rawPath.match(/(?:^|\/)\.orca\/bots\/([^/]+)(?:\/|$)/i);
    if (botMatch) {
      return { projectName: `Orca (${botMatch[1]})`, projectPath: rawPath };
    }
    const acpMatch = rawPath.match(/^(.*\/orca\/acp-tool-free)(?:\/.*)?$/i);
    if (acpMatch) {
      return { projectName: 'Orca (ACP)', projectPath: acpMatch[1] };
    }
    return { projectName: workspace.name || '', projectPath: workspace.path || '' };
  }
  if (source === 'orca') {
    return { projectName: 'Orca (agy)', projectPath: '' };
  }
  if (source === 'acp' && sourceLabel) {
    return { projectName: sourceLabel, projectPath: '' };
  }
  return { projectName: '', projectPath: '' };
}

export function requestEvents(database, conversationId, generationOwners, generationSpeeds, options = {}) {
  const { projectName, projectPath } = resolveProjectAttribution(database?.workspace, options?.source, options?.sourceLabel);
  const generations = (database?.generations || []).filter(g =>
    g.modelName || g.error || g.outputTokens > 0 || g.inputTokens > 0 || g.cacheReadTokens > 0);
  const knownExecutionEnum = generations.find(g => g.executionModelEnum)?.executionModelEnum || null;
  const genEvents = generations.map(g => {
    const times = g.stepIndices.map(index => database.times.get(index)).filter(Boolean);
    const created = times.map(t => t.createdMs).filter(Number.isFinite);
    const timestampMs = created.length ? Math.min(...created) : null;
    const role = g.role || (knownExecutionEnum && g.modelEnum ? (g.modelEnum === knownExecutionEnum ? 'execution' : 'planner') : '');
    // Exclude TTFT for genuine streamed responses so slow prefill/queueing doesn't distort decode speed,
    // while keeping whole-request fallback for buffered providers and extreme short-tail buffered flushes.
    const timing = g.stepIndices.length === 1 && (g.ttftMs == null || g.streamingMs == null) ? times[0] : null;
    const positiveElapsed = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end > start ? end - start : null;
    const start = timing?.createdMs ?? timing?.startedMs;
    const end = timing?.finishedMs ?? timing?.completedMs;
    const ttftMs = g.ttftMs ?? positiveElapsed(start, timing?.viewableMs);
    const streamingMs = g.streamingMs ?? positiveElapsed(timing?.viewableMs, end);
    const stepDurationMs = positiveElapsed(start, end);
    const { isStreamed, ...speed } = resolveRequestSpeed({ outputTokens: g.outputTokens, ttftMs, streamingMs, durationMs: stepDurationMs });
    generationSpeeds?.set(g, { ...speed, ttftMs, streamingMs, stepDurationMs });
    const stepIndex = g.stepIndices.reduce((first, index) => Number.isInteger(index) && (first == null || index < first) ? index : first, null);
    return { stepIndex, ...(generationOwners && { turnStepIndexStart: generationOwners.get(g) ?? null }),
      id: g.requestId || `${conversationId}:${g.executionId}:${g.index}:${timestampMs}:${g.modelName}`, conversationId, projectName, projectPath, timestampMs,
      model: g.modelName,
      ...(g.responseModel ? { responseModel: g.responseModel } : {}),
      ...(g.responseModelFull ? { responseModelFull: g.responseModelFull } : {}),
      ...(g.apiProvider && g.apiProvider !== 24 ? { apiProvider: g.apiProvider } : {}),
      ...(g.serviceTier ? { serviceTier: g.serviceTier } : {}),
      ...(g.modelEnum && AMBIGUOUS_DISPLAY_MODEL_ENUMS.has(g.modelEnum) ? { modelEnum: g.modelEnum } : {}),
      role, inputTokens: g.inputTokens, cacheReadTokens: g.cacheReadTokens, outputTokens: g.outputTokens,
      cacheHitPercent: g.inputTokens + g.cacheReadTokens > 0 ? Number((g.cacheReadTokens / (g.inputTokens + g.cacheReadTokens) * 100).toFixed(1)) : null,
      thinkingTokens: g.thinkingTokens, responseTokens: g.responseTokens, ttftMs, streamingMs,
      ...speed,
      error: g.error || '', status: g.error ? 'error' : g.outputTokens > 0 ? 'success' : 'recorded', retries: g.retries, retryErrors:g.retryErrors||[] };
  });
  const checkpointEvents = (database?.checkpointRequests || []).map(cp => {
    const isCompaction = cp.isCompaction !== false;
    const { durationMs, tpsDurationMs, tps, wholeTps, tpsMode } = resolveRequestSpeed({
      outputTokens: cp.outputTokens,
      ttftMs: null,
      streamingMs: null,
      durationMs: cp.durationMs
    });
    const inputTokens = cp.inputTokens || 0;
    const cacheReadTokens = cp.cacheReadTokens || 0;
    const outputTokens = cp.outputTokens || 0;
    const totalIn = inputTokens + cacheReadTokens;
    return {
      stepIndex: cp.stepIndex,
      id: cp.requestId || `checkpoint:${conversationId}:${cp.stepIndex}:${cp.timestampMs || 0}`,
      conversationId,
      projectName,
      projectPath,
      timestampMs: cp.timestampMs ?? null,
      model: cp.modelName,
      role: isCompaction ? 'compaction' : 'checkpoint',
      kind: isCompaction ? 'compaction' : 'checkpoint',
      inputTokens,
      cacheReadTokens,
      outputTokens,
      cacheHitPercent: totalIn > 0 ? Number((cacheReadTokens / totalIn * 100).toFixed(1)) : null,
      thinkingTokens: cp.thinkingTokens || 0,
      responseTokens: cp.responseTokens || 0,
      ttftMs: null,
      streamingMs: null,
      durationMs,
      tpsDurationMs,
      tps,
      wholeTps,
      tpsMode,
      error: '',
      status: outputTokens > 0 ? 'success' : 'recorded',
      retries: 0,
      retryErrors: []
    };
  });
  if (!checkpointEvents.length) return genEvents;
  return genEvents.concat(checkpointEvents).sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0) || (a.stepIndex ?? 0) - (b.stepIndex ?? 0));
}

function externalCacheDirForCanon(primaryDir, canonKey) {
  const keyHash = createHash('sha256').update(canonKey).digest('hex').slice(0, 16);
  return join(primaryDir, 'plugin_data', 'agy-powertools', 'external', keyHash);
}

function resolveUsageDataSourcesWithMeta(appDataDir, options = {}) {
  const resolvedPrimaryDir = typeof appDataDir === 'string' && appDataDir.trim() ? resolve(appDataDir.trim()) : '';
  if (!resolvedPrimaryDir) return { sources: [], disabledExternalCacheDirs: new Set() };
  const env = options?.env || process.env;
  const configuredCliDir = typeof options?.cliDataDir === 'string' ? options.cliDataDir : env.ANTIGRAVITY_CLI_DATA_DIR;
  const cliDir = typeof configuredCliDir === 'string'
    ? (configuredCliDir.trim() ? resolve(configuredCliDir.trim()) : '')
    : (basename(resolvedPrimaryDir).toLowerCase() === DESKTOP_APP_DIR_NAME
        ? join(dirname(resolvedPrimaryDir), CLI_APP_DIR_NAME)
        : '');
  const cliKey = usageDirKey(cliDir);
  const includeCli = options?.includeCli !== false;
  const candidates = [];
  if (cliDir && includeCli) candidates.push({ dataDir: cliDir, source: 'cli', readOnly: false });

  const discoveredExternal = discoverExternalAcpSources(resolvedPrimaryDir, options);
  const disabledExternalCacheDirs = new Set();
  for (const ext of discoveredExternal) {
    if (!ext.enabled) {
      const extCache = externalCacheDirForCanon(resolvedPrimaryDir, ext.canonPath || usageDirKey(ext.dataDir));
      disabledExternalCacheDirs.add(usageDirKey(extCache));
      continue;
    }
    candidates.push({
      dataDir: ext.dataDir,
      source: ext.source,
      readOnly: true,
      accountEmail: ext.accountEmail || '',
      sourceId: ext.id,
      sourceLabel: ext.label
    });
  }

  if (Array.isArray(options?.extraDirs)) {
    for (const extraDir of options.extraDirs) {
      if (typeof extraDir === 'string' && extraDir.trim()) {
        const resolvedExtra = resolve(extraDir.trim());
        const key = usageDirKey(resolvedExtra);
        if (!includeCli && key === cliKey) continue;
        candidates.push({ dataDir: resolvedExtra, source: key === cliKey ? 'cli' : 'app', readOnly: false });
      }
    }
  }
  const primaryId = canonicalPathIdentity(resolvedPrimaryDir);
  const byKey = new Map();
  const byCanon = new Map();
  const byDevIno = new Map();
  const primaryEntry = { dataDir: resolvedPrimaryDir, source: 'app', readOnly: false, canonKey: primaryId.canonPath };
  const sources = [primaryEntry];
  byKey.set(usageDirKey(resolvedPrimaryDir), primaryEntry);
  byCanon.set(primaryId.canonPath, primaryEntry);
  if (primaryId.devIno) byDevIno.set(primaryId.devIno, primaryEntry);

  for (const candidate of candidates) {
    const key = usageDirKey(candidate.dataDir);
    if (!includeCli && key === cliKey) continue;
    const ident = canonicalPathIdentity(candidate.dataDir);
    const existing = byKey.get(key) || byCanon.get(ident.canonPath) || (ident.devIno ? byDevIno.get(ident.devIno) : null);
    if (existing) {
      if (candidate.readOnly) existing.readOnly = true;
      continue;
    }
    const entry = {
      dataDir: candidate.dataDir,
      source: candidate.source,
      readOnly: candidate.readOnly,
      canonKey: ident.canonPath,
      ...(isExternalAcpSource(candidate.source)
        ? {
            accountEmail: candidate.accountEmail || '',
            sourceId: candidate.sourceId || '',
            sourceLabel: candidate.sourceLabel || ''
          }
        : {})
    };
    sources.push(entry);
    byKey.set(key, entry);
    byCanon.set(ident.canonPath, entry);
    if (ident.devIno) byDevIno.set(ident.devIno, entry);
  }
  return { sources, disabledExternalCacheDirs };
}

function resolveUsageDataSources(appDataDir, options = {}) {
  return resolveUsageDataSourcesWithMeta(appDataDir, options).sources;
}

export function resolveUsageDataDirs(appDataDir, options = {}) {
  return resolveUsageDataSources(appDataDir, options).map(({ dataDir }) => dataDir);
}

const DB_FILE_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}\.db$/;
const DB_CACHE_VERSION = 4;
const DB_CACHE_FLUSH_INTERVAL_MS = 300000;
const ARCHIVE_MEM_TTL_MS = 300000;
const ARCHIVE_FLUSH_INTERVAL_MS = 300000;
const DB_WRITE_CHUNK_FILES = 40;
const ARCHIVE_WRITE_CHUNK_RECORDS = 1000;
const ANALYTICS_IDLE_EVICT_MS = 60_000;

let cache;
let windowCache = null;
let idleEvictTimer = null;
const fileEventsCache = new Map();
let fileCacheKey = '';
const loadedDiskDirs = new Set();
const staleDiskCacheDirs = new Set();
const diskDirtyDirs = new Set();
const dbDirtySeq = new Map();
const diskFlushAt = new Map();
const lastSavedDbCache = new Map();
const archiveMemCache = new Map();
const dbWriteGen = new Map();
const dbWriteInFlight = new Map();
const dbWritePending = new Map();
const dbPostSyncReconcile = new Map();
const archiveWriteGen = new Map();
const archiveWriteInFlight = new Map();
const archiveWritePending = new Map();
const archivePostSyncReconcile = new Map();

function bumpGen(map, key) {
  const next = (map.get(key) || 0) + 1;
  map.set(key, next);
  return next;
}

function invalidateAllAsyncWrites() {
  for (const dir of dbWriteGen.keys()) {
    if (dbWriteInFlight.has(dir)) bumpGen(dbWriteGen, dir);
    else dbWriteGen.delete(dir);
  }
  dbWritePending.clear();

  for (const dir of archiveWriteGen.keys()) {
    if (archiveWriteInFlight.has(dir)) bumpGen(archiveWriteGen, dir);
    else archiveWriteGen.delete(dir);
  }
  archiveWritePending.clear();
}

function markDbCacheDirty(dataDir) {
  diskDirtyDirs.add(dataDir);
  bumpGen(dbDirtySeq, dataDir);
}

function snapshotDbFiles(convDir, activeFileNames) {
  const snapshot = [];
  for (const name of activeFileNames) {
    const entry = fileEventsCache.get(join(convDir, name));
    if (entry) {
      snapshot.push([name, {
        stamp: entry.stamp,
        events: entry.events,
        storeDir: entry.storeDir || '',
        fileName: entry.fileName || name
      }]);
    }
  }
  return snapshot;
}

function resolveEntryEvents(entry, openStores) {
  if (!entry) return null;
  if (Array.isArray(entry.events)) return entry.events;
  if (!entry.storeDir || !entry.fileName) return null;
  let store = openStores.get(entry.storeDir);
  if (store === undefined) {
    store = openAnalyticsStore(entry.storeDir, { readOnly: true });
    openStores.set(entry.storeDir, store);
  }
  return store ? store.readFileEvents(entry.fileName) : null;
}

function closeOpenStores(openStores) {
  for (const store of openStores.values()) {
    try { store?.close(); } catch {}
  }
  openStores.clear();
}

function updateSqliteJsonStamp(cacheDir, jsonStamp) {
  if (!cacheDir || !jsonStamp) return;
  const store = openAnalyticsStore(cacheDir);
  if (!store) return;
  try {
    store.setMeta('jsonStamp', jsonStamp);
  } finally {
    store.close();
  }
}

export function evictAnalyticsIdleCaches() {
  if (idleEvictTimer) {
    clearTimeout(idleEvictTimer);
    idleEvictTimer = null;
  }
  cache = null;
  windowCache = null;
  for (const entry of fileEventsCache.values()) {
    if (entry?.storeDir && entry?.fileName && entry.events !== null) {
      entry.events = null;
    }
  }
  for (const [key, mem] of archiveMemCache.entries()) {
    if (!mem?.dirty) archiveMemCache.delete(key);
  }
}

function scheduleAnalyticsIdleEvict() {
  if (idleEvictTimer) clearTimeout(idleEvictTimer);
  idleEvictTimer = setTimeout(() => {
    idleEvictTimer = null;
    evictAnalyticsIdleCaches();
  }, ANALYTICS_IDLE_EVICT_MS);
  idleEvictTimer.unref?.();
}

function buildFilteredDashboard(fullValue, sinceMs) {
  const requests = fullValue.requests.filter(r => (r.timestampMs || 0) >= sinceMs);
  const days = new Map();
  for (const r of requests) {
    if (!r.timestampMs) continue;
    const date = new Date(r.timestampMs);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (!days.has(key)) days.set(key, { date: key, requests: 0, tokens: 0 });
    const day = days.get(key);
    day.requests++;
    day.tokens += r.inputTokens + r.cacheReadTokens + r.outputTokens;
  }
  const errors = (fullValue.errors || []).filter(r => (r.timestampMs || 0) >= sinceMs);
  return { requests, totalRequests: requests.length, errors, totalErrors: errors.length, days: [...days.values()], updatedAtMs: fullValue.updatedAtMs };
}

function fileStamp(filePath) {
  try {
    const s = statSync(filePath);
    return `${s.mtimeMs}:${s.size}`;
  } catch {
    return '';
  }
}

function usageCacheDir(entry, primaryDir) {
  if (!entry.readOnly) {
    return join(entry.dataDir, 'plugin_data', 'agy-powertools');
  }
  const keyHash = createHash('sha256').update(entry.canonKey || usageDirKey(entry.dataDir)).digest('hex').slice(0, 16);
  return join(primaryDir, 'plugin_data', 'agy-powertools', 'external', keyHash);
}

function loadDbEventsCache(dataDir, convDir, source, cacheDir = join(dataDir, 'plugin_data', 'agy-powertools'), { allowWrite = true, sqliteOnly = false } = {}) {
  if (loadedDiskDirs.has(dataDir)) return;
  loadedDiskDirs.add(dataDir);
  const cachePath = join(cacheDir, 'db-events-cache.json');
  const jsonStamp = sqliteOnly ? '' : fileStamp(cachePath);
  const sqliteStore = openAnalyticsStore(cacheDir, { readOnly: true });
  if (sqliteStore) {
    let needsBackfill = false;
    let readyFromSqlite = false;
    try {
      const metaVersion = sqliteStore.getMeta('version');
      const metaJsonStamp = sqliteStore.getMeta('jsonStamp');
      const metaSqliteReady = sqliteStore.getMeta('sqlite_ready');
      const metaQeReady = sqliteStore.getMeta('quota_events_v2');
      const metaCompactReady = sqliteStore.getMeta('compact_v1');
      const metaArchiveCompressed = sqliteStore.getMeta('archive_compressed_v1');
      const metaArchiveGrouped = sqliteStore.getMeta('archive_grouped_v1');
      const versionOk = metaVersion === String(DB_CACHE_VERSION);
      const stampOk = sqliteOnly
        ? (metaSqliteReady === '1' || (Boolean(metaJsonStamp) && metaJsonStamp === fileStamp(cachePath)))
        : (!jsonStamp || metaJsonStamp === jsonStamp);
      if (versionOk && stampOk) {
        const stamps = sqliteStore.readStamps();
        if (stamps) {
          let hasSourceMismatch = false;
          for (const meta of stamps.values()) {
            if (meta.source !== source) { hasSourceMismatch = true; break; }
          }
          if (!hasSourceMismatch) {
            for (const [name, meta] of stamps.entries()) {
              if (!DB_FILE_NAME_RE.test(name)) continue;
              fileEventsCache.set(join(convDir, name), {
                stamp: meta.stamp.replace(/^(\d+(?:\.\d+)?:\d+\|)\d+(?:\.\d+)?:0$/, '$1'),
                source: meta.source || source,
                minTs: meta.minTs,
                maxTs: meta.maxTs,
                events: null,
                storeDir: cacheDir,
                fileName: name
              });
            }
            readyFromSqlite = true;
            needsBackfill = allowWrite && (metaQeReady !== '1' || (sqliteOnly && (metaSqliteReady !== '1' || metaCompactReady !== '1' || metaArchiveCompressed !== '1' || metaArchiveGrouped !== '1')));
          }
        }
      }
    } catch {
      // Fall back to db-events-cache.json hydration.
    } finally {
      sqliteStore.close();
    }
    if (readyFromSqlite) {
      if (needsBackfill) {
        const rw = openAnalyticsStore(cacheDir);
        if (rw) {
          try {
            rw.ensureQuotaEventsBackfilled();
            if (sqliteOnly) {
              rw.setMeta('sqlite_ready', '1');
              rw.compactStore();
            }
          } finally {
            rw.close();
          }
        }
      }
      return;
    }
  }
  if (!existsSync(cachePath)) return;
  try {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8'));
    if (parsed?.version !== DB_CACHE_VERSION || !parsed.files || typeof parsed.files !== 'object') {
      staleDiskCacheDirs.add(dataDir);
      return;
    }
    const sqliteItems = [];
    for (const [name, entry] of Object.entries(parsed.files)) {
      if (!DB_FILE_NAME_RE.test(name)) continue;
      if (typeof entry?.stamp !== 'string' || !Array.isArray(entry?.events)) continue;
      let valid = true;
      const events = [];
      for (const r of entry.events) {
        if (!r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.conversationId !== 'string' || !Array.isArray(r.retryErrors)) {
          valid = false;
          break;
        }
        events.push(normalizeArchivedEvent(r, source));
      }
      if (!valid) continue;
      if (entry.events.some(event => event.source !== source)) {
        markDbCacheDirty(dataDir);
        staleDiskCacheDirs.add(dataDir);
      }
      const normalizedStamp = entry.stamp.replace(/^(\d+(?:\.\d+)?:\d+\|)\d+(?:\.\d+)?:0$/, '$1');
      const bounds = computeEventTsBounds(events);
      fileEventsCache.set(join(convDir, name), {
        stamp: normalizedStamp,
        source,
        minTs: bounds.minTs,
        maxTs: bounds.maxTs,
        events,
        storeDir: '',
        fileName: name
      });
      sqliteItems.push({ name, stamp: normalizedStamp, source, minTs: bounds.minTs, maxTs: bounds.maxTs, events });
    }
    if (allowWrite && (sqliteItems.length > 0 || sqliteOnly)) {
      const writeStore = openAnalyticsStore(cacheDir);
      if (writeStore) {
        let replaced = false;
        try {
          replaced = writeStore.replaceAll(sqliteItems, {
            version: String(DB_CACHE_VERSION),
            jsonStamp: fileStamp(cachePath),
            sqliteReady: sqliteOnly ? true : undefined
          });
        } finally {
          writeStore.close();
        }
        if (replaced) {
          for (const item of sqliteItems) {
            const cached = fileEventsCache.get(join(convDir, item.name));
            if (cached) {
              cached.events = null;
              cached.storeDir = cacheDir;
            }
          }
        }
      }
    }
  } catch {
    staleDiskCacheDirs.add(dataDir);
    /* Missing or invalid disk cache falls back to cold scan. */
  }
}

function ensureSqliteArchiveMigrated(cacheDir, archivePath, source, nowMs, { allowWrite = true } = {}) {
  if (!allowWrite) return;
  const ro = openAnalyticsStore(cacheDir, { readOnly: true });
  let migrated = false;
  if (ro) {
    try { migrated = ro.getMeta('archive_migrated') === '1'; } finally { ro.close(); }
  }
  if (migrated) return;
  const rw = openAnalyticsStore(cacheDir);
  if (!rw) return;
  try {
    if (rw.getMeta('archive_migrated') === '1') return;
    const cutoffMs = nowMs - ARCHIVE_RETENTION_MS;
    const records = existsSync(archivePath) ? readArchivedEventsFile(archivePath, cutoffMs, source) : [];
    rw.replaceArchivedEvents(records, { maxRecords: ARCHIVE_MAX_REQUESTS, cutoffMs, migrated: true });
  } finally {
    rw.close();
  }
}

function saveDbEventsCache(dataDir, convDir, activeFileNames, cacheDir = join(dataDir, 'plugin_data', 'agy-powertools'), { allowWrite = true } = {}) {
  if (!allowWrite) return;
  const gen = bumpGen(dbWriteGen, dataDir);
  dbWritePending.delete(dataDir);
  const directory = cacheDir;
  const cachePath = join(directory, 'db-events-cache.json');
  const openStores = new Map();
  let files = {};
  try {
    for (const name of activeFileNames) {
      const entry = fileEventsCache.get(join(convDir, name));
      if (!entry) continue;
      const events = resolveEntryEvents(entry, openStores);
      if (events) files[name] = { stamp: entry.stamp, events };
    }
  } finally {
    closeOpenStores(openStores);
  }
  const serialized = JSON.stringify({ version: DB_CACHE_VERSION, files });
  const serializedHash = createHash('sha256').update(serialized).digest('hex');
  if (existsSync(cachePath) && lastSavedDbCache.get(cachePath) === serializedHash) {
    diskDirtyDirs.delete(dataDir);
    staleDiskCacheDirs.delete(dataDir);
    diskFlushAt.set(dataDir, Date.now());
    if (dbWriteInFlight.has(dataDir)) {
      dbPostSyncReconcile.set(dataDir, { cachePath, serialized, gen });
    } else {
      dbPostSyncReconcile.delete(dataDir);
    }
    return;
  }
  try {
    atomicWriteFile(cachePath, serialized, { mode: 0o600, dirMode: 0o700 });
    lastSavedDbCache.set(cachePath, serializedHash);
    updateSqliteJsonStamp(directory, fileStamp(cachePath));
    diskDirtyDirs.delete(dataDir);
    staleDiskCacheDirs.delete(dataDir);
    diskFlushAt.set(dataDir, Date.now());
    if (dbWriteInFlight.has(dataDir)) {
      dbPostSyncReconcile.set(dataDir, { cachePath, serialized, gen });
    } else {
      dbPostSyncReconcile.delete(dataDir);
    }
  } catch { /* Read-only profiles keep using in-memory cache. */ }
}

function scheduleDbEventsCacheWriteAsync(dataDir, snapshot, capturedDirtySeq = dbDirtySeq.get(dataDir), cacheDir = join(dataDir, 'plugin_data', 'agy-powertools')) {
  if (dbWriteInFlight.has(dataDir)) {
    dbWritePending.set(dataDir, { snapshot, capturedDirtySeq, cacheDir, expectedGen: dbWriteGen.get(dataDir) || 0 });
    return;
  }
  const gen = bumpGen(dbWriteGen, dataDir);
  const task = (async () => {
    let fh = null;
    let temp = '';
    let renamed = false;
    const openStores = new Map();
    try {
      await new Promise(resolveImmediate => setImmediate(resolveImmediate));
      if (dbWriteGen.get(dataDir) !== gen) return;
      const directory = cacheDir;
      const cachePath = join(directory, 'db-events-cache.json');
      temp = join(directory, `db-events-cache.${process.pid}.${randomUUID()}.tmp`);
      await fsp.mkdir(directory, { recursive: true, mode: 0o700 });
      if (dbWriteGen.get(dataDir) !== gen) return;
      fh = await fsp.open(temp, 'wx', 0o600);
      await fh.writeFile(`{"version":${DB_CACHE_VERSION},"files":{`);
      let wroteAny = false;
      for (let i = 0; i < snapshot.length; i += DB_WRITE_CHUNK_FILES) {
        if (dbWriteGen.get(dataDir) !== gen) return;
        const end = Math.min(snapshot.length, i + DB_WRITE_CHUNK_FILES);
        let chunk = '';
        for (let j = i; j < end; j++) {
          const [name, entry] = snapshot[j];
          const events = resolveEntryEvents(entry, openStores);
          if (!events) continue;
          chunk += `${wroteAny ? ',' : ''}${JSON.stringify(name)}:${JSON.stringify({ stamp: entry.stamp, events })}`;
          wroteAny = true;
        }
        if (chunk) await fh.writeFile(chunk);
        if (end < snapshot.length) {
          await new Promise(resolveImmediate => setImmediate(resolveImmediate));
        }
      }
      if (dbWriteGen.get(dataDir) !== gen) return;
      await fh.writeFile('}}');
      await fh.close();
      fh = null;
      if (dbWriteGen.get(dataDir) !== gen) return;
      const res = await atomicRenameAsync(temp, cachePath, {
        mode: 0o600,
        shouldAbort: () => dbWriteGen.get(dataDir) !== gen
      });
      renamed = res.renamed;
      if (renamed && dbWriteGen.get(dataDir) === gen) {
        lastSavedDbCache.delete(cachePath);
        updateSqliteJsonStamp(directory, fileStamp(cachePath));
        if (dbDirtySeq.get(dataDir) === capturedDirtySeq) diskDirtyDirs.delete(dataDir);
        staleDiskCacheDirs.delete(dataDir);
        diskFlushAt.set(dataDir, Date.now());
      }
    } catch { /* Read-only profiles or deleted temp dirs keep using in-memory cache. */ }
    finally {
      closeOpenStores(openStores);
      if (fh) { try { await fh.close(); } catch {} }
      if (temp && !renamed) { try { await fsp.rm(temp, { force: true }); } catch {} }
      if (dbWriteInFlight.get(dataDir) === task) {
        dbWriteInFlight.delete(dataDir);
      }
      const reconcile = dbPostSyncReconcile.get(dataDir);
      if (reconcile) {
        dbPostSyncReconcile.delete(dataDir);
        if (renamed && reconcile.gen > gen) {
          try {
            atomicWriteFile(reconcile.cachePath, reconcile.serialized, { mode: 0o600, dirMode: 0o700 });
            updateSqliteJsonStamp(cacheDir, fileStamp(reconcile.cachePath));
          } catch {}
        }
      }
      const pending = dbWritePending.get(dataDir);
      if (pending) {
        dbWritePending.delete(dataDir);
        if (dbWriteGen.get(dataDir) === pending.expectedGen) {
          scheduleDbEventsCacheWriteAsync(dataDir, pending.snapshot, pending.capturedDirtySeq, pending.cacheDir);
        }
      }
    }
  })();
  dbWriteInFlight.set(dataDir, task);
}

function scheduleUsageArchiveWriteAsync(dataDir, memKey, archivePath, records) {
  if (archiveWriteInFlight.has(dataDir)) {
    archiveWritePending.set(dataDir, { memKey, archivePath, records, expectedGen: archiveWriteGen.get(dataDir) || 0 });
    return;
  }
  const gen = bumpGen(archiveWriteGen, dataDir);
  const directory = dirname(archivePath);
  const task = (async () => {
    let fh = null;
    let temp = '';
    let renamed = false;
    try {
      await new Promise(resolveImmediate => setImmediate(resolveImmediate));
      if (archiveWriteGen.get(dataDir) !== gen) return;
      temp = join(directory, `usage-history.${process.pid}.${randomUUID()}.tmp`);
      await fsp.mkdir(directory, { recursive: true, mode: 0o700 });
      if (archiveWriteGen.get(dataDir) !== gen) return;
      fh = await fsp.open(temp, 'wx', 0o600);
      await fh.writeFile('[');
      for (let i = 0; i < records.length; i += ARCHIVE_WRITE_CHUNK_RECORDS) {
        if (archiveWriteGen.get(dataDir) !== gen) return;
        const end = Math.min(records.length, i + ARCHIVE_WRITE_CHUNK_RECORDS);
        let chunk = '';
        for (let j = i; j < end; j++) {
          chunk += `${j > 0 ? ',' : ''}${JSON.stringify(records[j])}`;
        }
        if (chunk) await fh.writeFile(chunk);
        if (end < records.length) {
          await new Promise(resolveImmediate => setImmediate(resolveImmediate));
        }
      }
      if (archiveWriteGen.get(dataDir) !== gen) return;
      await fh.writeFile(']');
      await fh.close();
      fh = null;
      if (archiveWriteGen.get(dataDir) !== gen) return;
      const res = await atomicRenameAsync(temp, archivePath, {
        mode: 0o600,
        shouldAbort: () => archiveWriteGen.get(dataDir) !== gen
      });
      renamed = res.renamed;
      const mem = archiveMemCache.get(memKey);
      if (renamed && mem && archiveWriteGen.get(dataDir) === gen) {
        mem.stamp = fileStamp(archivePath);
      }
    } catch { /* Live statistics remain available on read-only profiles. */ }
    finally {
      if (fh) { try { await fh.close(); } catch {} }
      if (temp && !renamed) { try { await fsp.rm(temp, { force: true }); } catch {} }
      if (archiveWriteInFlight.get(dataDir) === task) {
        archiveWriteInFlight.delete(dataDir);
      }
      const reconcile = archivePostSyncReconcile.get(dataDir);
      if (reconcile) {
        archivePostSyncReconcile.delete(dataDir);
        if (renamed && reconcile.gen > gen) {
          try {
            atomicWriteFile(reconcile.archivePath, reconcile.serialized, { mode: 0o600, dirMode: 0o700 });
            const mem = archiveMemCache.get(reconcile.memKey);
            if (mem && archiveWriteGen.get(dataDir) === reconcile.gen) {
              mem.stamp = fileStamp(reconcile.archivePath);
            }
          } catch {}
        }
      }
      const pending = archiveWritePending.get(dataDir);
      if (pending) {
        archiveWritePending.delete(dataDir);
        if (archiveWriteGen.get(dataDir) === pending.expectedGen) {
          scheduleUsageArchiveWriteAsync(dataDir, pending.memKey, pending.archivePath, pending.records);
        }
      }
    }
  })();
  archiveWriteInFlight.set(dataDir, task);
}

export async function flushPendingAnalyticsWrites({ timeoutMs = 2000 } = {}) {
  const drain = async () => {
    while (dbWriteInFlight.size > 0 || archiveWriteInFlight.size > 0) {
      await Promise.allSettled([...dbWriteInFlight.values(), ...archiveWriteInFlight.values()]);
    }
  };
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    await drain();
    return;
  }
  let timer = null;
  try {
    await Promise.race([
      drain(),
      new Promise(resolve => {
        timer = setTimeout(resolve, timeoutMs);
        timer.unref?.();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const ARCHIVE_RETENTION_MS = 90 * 86400000;
const ARCHIVE_MAX_REQUESTS = 20000;

function applyExternalEventAttribution(event, entry, { allowEmail = true } = {}) {
  const source = entry?.source || event?.source || 'app';
  if (!isExternalAcpSource(source)) {
    return event.source === source ? event : { ...event, source };
  }
  const existingEmail = typeof event?.accountEmail === 'string' ? event.accountEmail.trim().toLowerCase() : '';
  const entryEmail = typeof entry?.accountEmail === 'string' ? entry.accountEmail.trim().toLowerCase() : '';
  const resolvedEmail = allowEmail ? (existingEmail || entryEmail) : '';
  const acpLabel = source === 'acp' ? (entry?.sourceLabel || event?.acpLabel || '') : '';
  const next = { ...event, source };
  if (resolvedEmail) {
    next.accountEmail = resolvedEmail;
    delete next.unattributedExternal;
  } else {
    delete next.accountEmail;
    next.unattributedExternal = true;
  }
  if (acpLabel) next.acpLabel = acpLabel;
  return next;
}

function normalizeArchivedEvent(record, source) {
  if (record.source !== source) record = { ...record, source };
  if (isExternalAcpSource(source)) {
    if (record.accountEmail && record.unattributedExternal) {
      const { unattributedExternal: _drop, ...clean } = record;
      record = clean;
    } else if (!record.accountEmail && record.unattributedExternal !== true) {
      record = { ...record, unattributedExternal: true };
    }
  }
  const isStreamTimed = record.tpsMode === 'stream' || (
    record.tpsMode == null &&
    record.tpsDurationMs != null &&
    record.streamingMs != null &&
    record.tpsDurationMs === record.streamingMs
  );
  if (!isStreamTimed) return record;
  const durationMs = record.durationMs != null
    ? record.durationMs
    : (record.ttftMs != null && record.streamingMs != null ? record.ttftMs + record.streamingMs : null);
  if (!isBufferedTailFlush(record.outputTokens, record.streamingMs, durationMs)) return record;
  const speed = resolveRequestSpeed({
    outputTokens: record.outputTokens,
    ttftMs: record.ttftMs,
    streamingMs: record.streamingMs,
    durationMs
  });
  return {
    ...record,
    durationMs: speed.durationMs,
    tpsDurationMs: speed.tpsDurationMs,
    tps: speed.tps,
    wholeTps: record.wholeTps ?? speed.wholeTps,
    tpsMode: speed.tpsMode
  };
}

function appendEvents(target, items) {
  for (const item of items) target.push(item);
}

function sameCachedEvents(prev, next) {
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return false;
  for (let i = 0; i < next.length; i++) {
    const a = prev[i], b = next[i];
    // A completed generation can acquire routing, timing or retry details without
    // changing its ID or token totals. Compare the flat event fields without serializing.
    const retryCount = a?.retryErrors?.length || 0;
    if (
      a?.id !== b?.id ||
      a?.conversationId !== b?.conversationId ||
      a?.stepIndex !== b?.stepIndex ||
      a?.projectName !== b?.projectName ||
      a?.projectPath !== b?.projectPath ||
      a?.source !== b?.source ||
      a?.timestampMs !== b?.timestampMs ||
      a?.model !== b?.model ||
      a?.responseModel !== b?.responseModel ||
      a?.responseModelFull !== b?.responseModelFull ||
      a?.apiProvider !== b?.apiProvider ||
      a?.serviceTier !== b?.serviceTier ||
      a?.modelEnum !== b?.modelEnum ||
      a?.role !== b?.role ||
      a?.kind !== b?.kind ||
      a?.inputTokens !== b?.inputTokens ||
      a?.cacheReadTokens !== b?.cacheReadTokens ||
      a?.outputTokens !== b?.outputTokens ||
      a?.thinkingTokens !== b?.thinkingTokens ||
      a?.responseTokens !== b?.responseTokens ||
      a?.cacheHitPercent !== b?.cacheHitPercent ||
      a?.ttftMs !== b?.ttftMs ||
      a?.streamingMs !== b?.streamingMs ||
      a?.durationMs !== b?.durationMs ||
      a?.tpsDurationMs !== b?.tpsDurationMs ||
      a?.tps !== b?.tps ||
      a?.wholeTps !== b?.wholeTps ||
      a?.tpsMode !== b?.tpsMode ||
      a?.status !== b?.status ||
      a?.error !== b?.error ||
      a?.retries !== b?.retries ||
      a?.accountEmail !== b?.accountEmail ||
      a?.unattributedExternal !== b?.unattributedExternal ||
      a?.acpLabel !== b?.acpLabel ||
      a?.deviceId !== b?.deviceId ||
      retryCount !== (b?.retryErrors?.length || 0)
    ) {
      return false;
    }
    for (let j = 0; j < retryCount; j++) {
      if (a.retryErrors[j] !== b.retryErrors[j]) return false;
    }
  }
  return true;
}

function readArchivedEventsFile(archivePath, cutoff, source = 't3') {
  try {
    if (!lstatSync(archivePath).isFile()) return [];
    const records = JSON.parse(readFileSync(archivePath, 'utf8'));
    if (!Array.isArray(records)) return [];
    return records
      .filter(r => r && typeof r.id === 'string' && typeof r.conversationId === 'string' && Array.isArray(r.retryErrors))
      .map(r => normalizeArchivedEvent(r, isExternalAcpSource(r.source) ? r.source : source))
      .filter(r => r.timestampMs >= cutoff);
  } catch {
    return [];
  }
}

function loadOrphanedExternalArchives(
  primaryDir,
  activeExternalCacheDirs,
  nowMs,
  force,
  {
    includeT3Acp = false,
    includeOrcaAcp = false,
    includeExternalAcp = false,
    disabledExternalCacheDirs = new Set()
  } = {}
) {
  if (!primaryDir || (!includeT3Acp && !includeOrcaAcp && !includeExternalAcp)) return [];
  const externalRoot = join(primaryDir, 'plugin_data', 'agy-powertools', 'external');
  let entries = [];
  try {
    entries = readdirSync(externalRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  const cutoff = nowMs - ARCHIVE_RETENTION_MS;
  const orphaned = [];
  for (const entry of entries.filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const extCacheDir = join(externalRoot, entry.name);
    const extCacheKey = usageDirKey(extCacheDir);
    if (activeExternalCacheDirs.has(extCacheKey) || disabledExternalCacheDirs.has(extCacheKey)) continue;
    const archivePath = join(extCacheDir, 'usage-history-cache.json');
    const archiveStamp = fileStamp(archivePath);
    if (!archiveStamp) continue;
    const memKey = `orphan:${extCacheDir}`;
    const memArchive = archiveMemCache.get(memKey);
    let events;
    if (!force && memArchive && memArchive.stamp === archiveStamp && nowMs - memArchive.at < ARCHIVE_MEM_TTL_MS) {
      events = memArchive.events.filter(r => r.timestampMs >= cutoff);
    } else {
      events = readArchivedEventsFile(archivePath, cutoff, 't3');
      archiveMemCache.set(memKey, { at: nowMs, stamp: archiveStamp, events });
    }
    for (const event of events) {
      if (
        (event.source === 't3' && (includeT3Acp || includeExternalAcp)) ||
        (event.source === 'orca' && (includeOrcaAcp || includeExternalAcp)) ||
        (event.source === 'acp' && includeExternalAcp)
      ) {
        orphaned.push(event);
      }
    }
  }
  return orphaned;
}

function mergeUsageArchive(dataDir, source, parsedIds, liveEvents, now, {
  force = false,
  dirChanged = false,
  dirDeleted = false,
  removedEvents = [],
  archivePath,
  archiveStamp,
  memArchive,
  memKey,
  allowWrite = true
} = {}) {
  const directory = join(dataDir, 'plugin_data', 'agy-powertools');
  const path = archivePath || join(directory, 'usage-history-cache.json');
  const resolvedMemKey = memKey || `${dataDir}\0${source}`;
  const currentStamp = archiveStamp !== undefined ? archiveStamp : fileStamp(path);
  const cutoff = now - ARCHIVE_RETENTION_MS;
  const canReuseMem = !force && memArchive && memArchive.stamp === currentStamp;
  let previous = '', archived = [], loadedFromDisk = false;
  if (canReuseMem) {
    archived = memArchive.allArchived;
  } else {
    loadedFromDisk = true;
    try {
      previous = readFileSync(path, 'utf8');
      const records = JSON.parse(previous);
      if (Array.isArray(records)) archived = records.filter(r => r && typeof r.id === 'string' &&
        typeof r.conversationId === 'string' && !parsedIds.has(r.conversationId) &&
        (typeof r.timestampMs !== 'number' || r.timestampMs >= cutoff) &&
        Array.isArray(r.retryErrors)).map(r => normalizeArchivedEvent(r, source));
    } catch { /* A missing or invalid archive can be rebuilt from live files. */ }
  }
  const retained = archived.filter(r => r.timestampMs >= cutoff && !parsedIds.has(r.conversationId));
  const mergedArchived = removedEvents.length
    ? (() => {
        const seen = new Set();
        const combined = [];
        for (const r of removedEvents) {
          if (r && r.timestampMs >= cutoff && !parsedIds.has(r.conversationId) && !seen.has(r.id)) {
            seen.add(r.id);
            combined.push(r);
          }
        }
        for (const r of retained) {
          if (!seen.has(r.id)) {
            seen.add(r.id);
            combined.push(r);
          }
        }
        return combined;
      })()
    : retained;
  const records = liveEvents.filter(r => r.timestampMs >= cutoff).concat(mergedArchived)
    .sort((a, b) => b.timestampMs - a.timestampMs).slice(0, ARCHIVE_MAX_REQUESTS);
  const retainedOut = records.filter(r => !parsedIds.has(r.conversationId));

  const mustSyncWrite = force || !currentStamp || dirDeleted || loadedFromDisk;
  const recordsChanged = !canReuseMem || dirChanged || dirDeleted || removedEvents.length > 0 ||
    !sameCachedEvents(memArchive.allArchived, records);
  const archiveDirty = Boolean(memArchive?.dirty) || recordsChanged;
  let nextStamp = currentStamp;
  let nextFlushAt = memArchive?.lastFlushAt || 0;
  let nextDirty = false;
  if (allowWrite && mustSyncWrite) {
    const gen = bumpGen(archiveWriteGen, dataDir);
    archiveWritePending.delete(dataDir);
    const serialized = JSON.stringify(records);
    if ((previous || records.length) && previous !== serialized) {
      try {
        atomicWriteFile(path, serialized, { mode: 0o600, dirMode: 0o700 });
        nextStamp = fileStamp(path);
        nextFlushAt = now;
        if (archiveWriteInFlight.has(dataDir)) {
          archivePostSyncReconcile.set(dataDir, { archivePath: path, serialized, gen, memKey: resolvedMemKey });
        } else {
          archivePostSyncReconcile.delete(dataDir);
        }
      } catch { /* Live statistics remain available on read-only profiles. */ }
    } else {
      nextFlushAt = now;
      if (previous && archiveWriteInFlight.has(dataDir)) {
        // An older rename may already be running even if the disk matches this snapshot now.
        archivePostSyncReconcile.set(dataDir, { archivePath: path, serialized, gen, memKey: resolvedMemKey });
      }
    }
  } else if (allowWrite && archiveDirty && records.length > 0 && now - nextFlushAt >= ARCHIVE_FLUSH_INTERVAL_MS) {
    nextFlushAt = now;
    scheduleUsageArchiveWriteAsync(dataDir, resolvedMemKey, path, records);
  } else {
    nextDirty = archiveDirty;
  }

  archiveMemCache.set(resolvedMemKey, {
    at: now,
    stamp: nextStamp,
    events: retainedOut,
    allArchived: records,
    lastFlushAt: nextFlushAt,
    dirty: nextDirty
  });
  return retainedOut;
}

export function usageDashboard(appDataDir, options = {}) {
  const force = options?.force === true;
  const refreshActive = options?.refreshActive === true;
  const sqliteOnly = options?.sqliteOnly === true && isAnalyticsStoreSupported();
  const sinceMs = Number.isFinite(options?.sinceMs) && options.sinceMs > 0 ? options.sinceMs : 0;
  const ttlMs = Number.isFinite(options?.maxAgeMs) && options.maxAgeMs >= 0 ? options.maxAgeMs : DASHBOARD_CACHE_TTL_MS;
  const includeExternalAcp = options?.includeExternalAcp === true;
  const includeT3Acp = isT3AcpEnabled(options);
  const includeOrcaAcp = isOrcaAcpEnabled(options);
  const allowExternalEmail = options?.readExternalAcpEmail !== false;
  const { sources: dataSources, disabledExternalCacheDirs } = resolveUsageDataSourcesWithMeta(appDataDir, options);
  const primaryDir = dataSources[0]?.dataDir || '';
  const allowPrimaryDiskWrite = Boolean(primaryDir && !dataSources[0]?.readOnly);
  const cacheKey = JSON.stringify([
    dataSources,
    includeT3Acp,
    includeOrcaAcp,
    includeExternalAcp,
    Array.isArray(options?.extraAcpDirs) ? options.extraAcpDirs : [],
    Array.isArray(options?.disabledAcpSourceIds) ? options.disabledAcpSourceIds : [],
    allowExternalEmail
  ]);
  if (!force && !refreshActive && ttlMs > 0 && cache?.dir === cacheKey && Date.now() - cache.at < ttlMs) {
    scheduleAnalyticsIdleEvict();
    return sinceMs > 0 ? buildFilteredDashboard(cache.value, sinceMs) : cache.value;
  }
  const windowCacheKey = sinceMs > 0 ? `${cacheKey}\0${Math.floor(sinceMs / 60_000)}` : '';
  if (sinceMs > 0 && !force && !refreshActive && ttlMs > 0 && windowCache?.key === windowCacheKey && Date.now() - windowCache.at < ttlMs) {
    scheduleAnalyticsIdleEvict();
    return windowCache.value;
  }
  const activeCutoff = Date.now() - ACTIVE_DB_AGE_MS;
  if (fileCacheKey !== cacheKey) {
    invalidateAllAsyncWrites();
    fileEventsCache.clear();
    loadedDiskDirs.clear();
    staleDiskCacheDirs.clear();
    diskDirtyDirs.clear();
    dbDirtySeq.clear();
    diskFlushAt.clear();
    lastSavedDbCache.clear();
    archiveMemCache.clear();
    windowCache = null;
    fileCacheKey = cacheKey;
  }
  const activeFiles = new Set();
  const activeExternalCacheDirs = new Set();
  const seenDbCanonPaths = new Set();
  const seenDbDevInos = new Set();
  const unique = new Map();
  const archivedEvents = [];
  const parsedConversations = { app: new Set(), cli: new Set(), t3: new Set(), orca: new Set(), acp: new Set() };
  const maxStageBytes = Number.isFinite(options?.maxStageBytes) && options.maxStageBytes >= 0
    ? options.maxStageBytes
    : DEFAULT_MAX_STAGE_SNAPSHOT_BYTES;
  const stageBudget = {
    remainingBytes: Number.isFinite(options?.maxTotalStageBytes) && options.maxTotalStageBytes >= 0
      ? options.maxTotalStageBytes
      : DEFAULT_MAX_SCAN_STAGE_BYTES
  };
  const readStores = new Map();
  try {
    for (const entry of dataSources) {
      const { dataDir, source, readOnly } = entry;
      const parsedIds = new Set();
      const liveEvents = [];
      const convDir = join(dataDir, 'conversations');
      const cacheDir = usageCacheDir(entry, primaryDir);
      const allowWrite = readOnly ? allowPrimaryDiskWrite : true;
      if (readOnly) {
        activeExternalCacheDirs.add(usageDirKey(cacheDir));
      }
      loadDbEventsCache(dataDir, convDir, source, cacheDir, { allowWrite, sqliteOnly });
      let entries = [];
      try { entries = readdirSync(convDir); } catch {}
      const files = entries.filter(name => DB_FILE_NAME_RE.test(name));
      const cacheableFiles = [];
      const sqliteUpserts = [];
      const sqliteDeletes = [];
      const coldUpsertPaths = [];
      let dirChanged = false, dirParsedCount = 0;
      const dirActiveFiles = new Set();
      for (const file of files) {
        const databasePath = join(convDir, file);
        const dbId = canonicalPathIdentity(databasePath);
        if (!dbId.isFile) continue;
        if (seenDbCanonPaths.has(dbId.canonPath) || (dbId.devIno && seenDbDevInos.has(dbId.devIno))) {
          continue;
        }
        seenDbCanonPaths.add(dbId.canonPath);
        if (dbId.devIno) seenDbDevInos.add(dbId.devIno);

        activeFiles.add(databasePath);
        dirActiveFiles.add(databasePath);
        const id = file.slice(0, -3);
        const mainStamp = fileStamp(databasePath);
        const walStamp = walFileStamp(`${databasePath}-wal`);
        const stamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;
        const refreshDb = refreshActive && (Boolean(walStamp) || Number.parseFloat(mainStamp) >= activeCutoff);
        const cached = fileEventsCache.get(databasePath);
        const cacheMiss = stamp === null || cached?.stamp !== stamp;
        if (sinceMs > 0 && !force && !cacheMiss && !refreshDb && cached && cached.events === null && cached.maxTs > 0 && cached.maxTs < sinceMs) {
          if (stamp !== null) cacheableFiles.push(file);
          parsedIds.add(id);
          (parsedConversations[source] || (parsedConversations[source] = new Set())).add(id);
          continue;
        }
        let events = cached?.events;
        let effectiveStamp = stamp;
        let needsDbRead = force || cacheMiss || refreshDb;
        if (!needsDbRead && !Array.isArray(events)) {
          events = resolveEntryEvents(cached, readStores);
          if (!Array.isArray(events)) {
            needsDbRead = true;
          }
        }
        if (needsDbRead) {
          const db = readDatabase(dataDir, id, {
            force: force || refreshDb || stamp === null,
            walStamp,
            noSidecarWrites: readOnly,
            ...(readOnly ? { maxStageBytes, stageBudget } : {})
          });
          if (db) {
            const isExternal = isExternalAcpSource(source);
            events = requestEvents(db, id, undefined, undefined, { source, sourceLabel: entry.sourceLabel || '' }).map(event => (
              isExternal
                ? applyExternalEventAttribution(event, entry, { allowEmail: allowExternalEmail })
                : { ...event, source }
            ));
            effectiveStamp = 'snapshotStamp' in db ? db.snapshotStamp : stamp;
            const prevEvents = Array.isArray(cached?.events)
              ? cached.events
              : (cached?.storeDir ? resolveEntryEvents(cached, readStores) : null);
            const unchangedEvents = !force && sameCachedEvents(prevEvents, events);
            if (unchangedEvents && prevEvents) events = prevEvents;
            if (effectiveStamp !== null) {
              const bounds = computeEventTsBounds(events);
              if (!unchangedEvents) {
                fileEventsCache.set(databasePath, {
                  stamp: effectiveStamp,
                  source,
                  minTs: bounds.minTs,
                  maxTs: bounds.maxTs,
                  events,
                  storeDir: '',
                  fileName: file
                });
                sqliteUpserts.push({ name: file, stamp: effectiveStamp, source, minTs: bounds.minTs, maxTs: bounds.maxTs, events });
                if (Number.parseFloat(mainStamp) < activeCutoff) coldUpsertPaths.push(databasePath);
                dirChanged = true;
                dirParsedCount++;
              } else if (cached?.stamp !== effectiveStamp) {
                // Keep the latest WAL stamp in memory so idle polls skip re-parsing without dirtying disk cache.
                fileEventsCache.set(databasePath, {
                  stamp: effectiveStamp,
                  source: cached?.source || source,
                  minTs: cached?.minTs ?? bounds.minTs,
                  maxTs: cached?.maxTs ?? bounds.maxTs,
                  events: cached?.events ?? events,
                  storeDir: cached?.storeDir || '',
                  fileName: file
                });
                if (cached?.storeDir) {
                  sqliteUpserts.push({ name: file, stamp: effectiveStamp, source: cached.source || source, minTs: cached.minTs ?? bounds.minTs, maxTs: cached.maxTs ?? bounds.maxTs, events });
                  if (Number.parseFloat(mainStamp) < activeCutoff) coldUpsertPaths.push(databasePath);
                }
              }
            }
          } else if (force || cacheMiss) continue;
        }
        if (effectiveStamp !== null) cacheableFiles.push(file);
        parsedIds.add(id);
        (parsedConversations[source] || (parsedConversations[source] = new Set())).add(id);
        const isExternal = isExternalAcpSource(source);
        const attributedEvents = isExternal
          ? events.map(event => applyExternalEventAttribution(event, entry, { allowEmail: allowExternalEmail }))
          : events;
        if (isExternal && effectiveStamp !== null && !sameCachedEvents(events, attributedEvents)) {
          const bounds = computeEventTsBounds(attributedEvents);
          fileEventsCache.set(databasePath, {
            stamp: effectiveStamp,
            source,
            minTs: bounds.minTs,
            maxTs: bounds.maxTs,
            events: attributedEvents,
            storeDir: '',
            fileName: file
          });
          sqliteUpserts.push({ name: file, stamp: effectiveStamp, source, minTs: bounds.minTs, maxTs: bounds.maxTs, events: attributedEvents });
          if (Number.parseFloat(mainStamp) < activeCutoff) coldUpsertPaths.push(databasePath);
          dirChanged = true;
        }
        for (const normalizedEvent of attributedEvents) {
          if (sinceMs > 0 && (normalizedEvent.timestampMs || 0) < sinceMs) continue;
          liveEvents.push(normalizedEvent);
          if (!unique.has(normalizedEvent.id)) unique.set(normalizedEvent.id, normalizedEvent);
        }
      }
      const dirPrefix = convDir.endsWith(sep) ? convDir : convDir + sep;
      let dirDeleted = false;
      const removedEvents = [];
      for (const cachedPath of fileEventsCache.keys()) {
        if (cachedPath.startsWith(dirPrefix) && !dirActiveFiles.has(cachedPath)) {
          const dropped = fileEventsCache.get(cachedPath);
          const droppedEvents = dropped?.events ?? (dropped?.storeDir ? resolveEntryEvents(dropped, readStores) : null);
          if (droppedEvents?.length) appendEvents(removedEvents, droppedEvents);
          sqliteDeletes.push(basename(cachedPath));
          fileEventsCache.delete(cachedPath);
          dirChanged = true;
          dirDeleted = true;
        }
      }
      if (allowWrite && (sqliteUpserts.length > 0 || sqliteDeletes.length > 0)) {
        closeOpenStores(readStores);
        const writeStore = openAnalyticsStore(cacheDir);
        if (writeStore) {
          let synced = false;
          try {
            if (sqliteUpserts.length > 0) {
              synced = writeStore.upsertFiles(sqliteUpserts, { version: String(DB_CACHE_VERSION), sqliteReady: sqliteOnly ? true : undefined });
            } else {
              if (sqliteOnly) writeStore.setMeta('sqlite_ready', '1');
              synced = true;
            }
            if (synced && sqliteDeletes.length > 0) {
              writeStore.deleteFiles(sqliteDeletes);
            }
          } finally {
            writeStore.close();
          }
          if (synced) {
            for (const pathKey of coldUpsertPaths) {
              const cached = fileEventsCache.get(pathKey);
              if (cached) {
                cached.events = null;
                cached.storeDir = cacheDir;
              }
            }
          }
        }
      }
      if (dirChanged) {
        markDbCacheDirty(dataDir);
        if (sinceMs > 0) cache = null;
      }
      const nowMs = Date.now();
      const archivePath = join(cacheDir, 'usage-history-cache.json');
      const archiveStamp = sqliteOnly ? '' : fileStamp(archivePath);
      const archiveMemKey = `${dataDir}\0${source}`;
      const memArchive = archiveMemCache.get(archiveMemKey);
      let dirArchived;
      if (sqliteOnly) {
        ensureSqliteArchiveMigrated(cacheDir, archivePath, source, nowMs, { allowWrite });
        const archiveCutoff = sinceMs > 0 ? Math.max(sinceMs, nowMs - ARCHIVE_RETENTION_MS) : nowMs - ARCHIVE_RETENTION_MS;
        if (allowWrite && removedEvents.length > 0) {
          const rw = openAnalyticsStore(cacheDir);
          if (rw) {
            try {
              rw.appendArchivedEvents(removedEvents, { maxRecords: ARCHIVE_MAX_REQUESTS, cutoffMs: nowMs - ARCHIVE_RETENTION_MS });
            } finally {
              rw.close();
            }
          }
        }
        const ro = openAnalyticsStore(cacheDir, { readOnly: true });
        if (ro) {
          try {
            dirArchived = ro.readArchivedEvents(archiveCutoff, { excludeConversationIds: parsedIds });
          } finally {
            ro.close();
          }
        } else {
          dirArchived = [];
        }
        if (dirChanged) diskDirtyDirs.delete(dataDir);
      } else if (sinceMs > 0) {
        const windowCutoff = Math.max(sinceMs, nowMs - ARCHIVE_RETENTION_MS);
        const sourceArchive = (!force && memArchive && memArchive.stamp === archiveStamp)
          ? memArchive.events
          : readArchivedEventsFile(archivePath, windowCutoff, source);
        dirArchived = sourceArchive.filter(r => r.timestampMs >= windowCutoff && !parsedIds.has(r.conversationId));
      } else {
        const archiveHasExpired = Boolean(
          memArchive?.allArchived?.length &&
          memArchive.allArchived[memArchive.allArchived.length - 1].timestampMs < nowMs - ARCHIVE_RETENTION_MS
        );
        const archiveFlushDue = Boolean(
          allowWrite && memArchive?.dirty && nowMs - (memArchive.lastFlushAt || 0) >= ARCHIVE_FLUSH_INTERVAL_MS
        );
        if (!force && !dirChanged && !archiveHasExpired && !archiveFlushDue && memArchive && memArchive.stamp === archiveStamp) {
          memArchive.at = nowMs;
          dirArchived = memArchive.events;
        } else {
          dirArchived = mergeUsageArchive(dataDir, source, parsedIds, liveEvents, nowMs, {
            force,
            dirChanged,
            dirDeleted,
            removedEvents,
            archivePath,
            archiveStamp,
            memArchive,
            memKey: archiveMemKey,
            allowWrite
          });
        }
      }
      const normalizedDirArchived = isExternalAcpSource(source)
        ? dirArchived.map(evt => applyExternalEventAttribution(evt, entry, { allowEmail: allowExternalEmail }))
        : dirArchived;
      appendEvents(archivedEvents, normalizedDirArchived);
      if (!sqliteOnly) {
        const dbCachePath = join(cacheDir, 'db-events-cache.json');
        const dbCacheExists = existsSync(dbCachePath);
        const mustSyncDbCache = force || files.length === 0 || !dbCacheExists || staleDiskCacheDirs.has(dataDir);
        const flushDue = dirParsedCount >= 10 || nowMs - (diskFlushAt.get(dataDir) || 0) >= DB_CACHE_FLUSH_INTERVAL_MS;
        const needsDbWrite = diskDirtyDirs.has(dataDir) || (!dbCacheExists && files.length > 0) || staleDiskCacheDirs.has(dataDir);
        if (allowWrite && needsDbWrite && (files.length > 0 || dbCacheExists) && (mustSyncDbCache || flushDue)) {
          if (mustSyncDbCache) {
            saveDbEventsCache(dataDir, convDir, cacheableFiles, cacheDir, { allowWrite });
          } else {
            scheduleDbEventsCacheWriteAsync(dataDir, snapshotDbFiles(convDir, cacheableFiles), dbDirtySeq.get(dataDir), cacheDir);
          }
        }
      }
    }
    if (includeT3Acp || includeOrcaAcp || includeExternalAcp) {
      const orphaned = loadOrphanedExternalArchives(primaryDir, activeExternalCacheDirs, Date.now(), force, {
        includeT3Acp,
        includeOrcaAcp,
        includeExternalAcp,
        disabledExternalCacheDirs
      });
      appendEvents(archivedEvents, sinceMs > 0 ? orphaned.filter(r => (r.timestampMs || 0) >= sinceMs) : orphaned);
    }
    for (const event of archivedEvents) {
      const sourceSet = parsedConversations[event.source || 'app'];
      if ((!sourceSet || !sourceSet.has(event.conversationId)) && !unique.has(event.id)) {
        if (sinceMs === 0 || (event.timestampMs || 0) >= sinceMs) unique.set(event.id, event);
      }
    }
    for (const cachedPath of fileEventsCache.keys()) {
      if (!activeFiles.has(cachedPath)) fileEventsCache.delete(cachedPath);
    }
    const requests = [...unique.values()].sort((a,b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    const days = new Map();
    for (const r of requests) {
      if (!r.timestampMs) continue;
      const date = new Date(r.timestampMs);
      const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      if (!days.has(key)) days.set(key, { date: key, requests: 0, tokens: 0 });
      const day = days.get(key); day.requests++; day.tokens += r.inputTokens + r.cacheReadTokens + r.outputTokens;
    }
    const errors=requests.flatMap(r=>[...(r.error?[r]:[]),...requestRetryErrors(r).map((error,index)=>({...r,id:`${r.id}:retry:${index}`,status:'error',error}))]);
    const value = { requests, totalRequests: requests.length, errors, totalErrors:errors.length, days:[...days.values()], updatedAtMs:Date.now() };
    if (sinceMs === 0) {
      cache = { dir: cacheKey, at: Date.now(), value };
      windowCache = null;
    } else {
      windowCache = { key: windowCacheKey, at: Date.now(), value };
    }
    scheduleAnalyticsIdleEvict();
    return value;
  } finally {
    closeOpenStores(readStores);
  }
}

function syncSourcesForQuotaStream(appDataDir, options = {}) {
  const force = options?.force === true;
  const refreshActive = options?.refreshActive === true;
  const sqliteOnly = options?.sqliteOnly === true;
  const allowExternalEmail = options?.readExternalAcpEmail !== false;
  const { sources: dataSources } = resolveUsageDataSourcesWithMeta(appDataDir, options);
  const primaryDir = dataSources[0]?.dataDir || '';
  const allowPrimaryDiskWrite = Boolean(primaryDir && !dataSources[0]?.readOnly);
  const activeCutoff = Date.now() - ACTIVE_DB_AGE_MS;
  const maxStageBytes = Number.isFinite(options?.maxStageBytes) && options.maxStageBytes >= 0
    ? options.maxStageBytes
    : DEFAULT_MAX_STAGE_SNAPSHOT_BYTES;
  const stageBudget = {
    remainingBytes: Number.isFinite(options?.maxTotalStageBytes) && options.maxTotalStageBytes >= 0
      ? options.maxTotalStageBytes
      : DEFAULT_MAX_SCAN_STAGE_BYTES
  };
  const synced = [];
  const seenDbCanonPaths = new Set();
  const seenDbDevInos = new Set();
  for (const entry of dataSources) {
    const { dataDir, source, readOnly } = entry;
    const convDir = join(dataDir, 'conversations');
    const cacheDir = usageCacheDir(entry, primaryDir);
    const allowWrite = readOnly ? allowPrimaryDiskWrite : true;
    loadDbEventsCache(dataDir, convDir, source, cacheDir, { allowWrite, sqliteOnly });
    if (allowWrite) {
      const rwCheck = openAnalyticsStore(cacheDir, { readOnly: true });
      let needsBackfill = false;
      let needsCompact = false;
      if (rwCheck) {
        try {
          needsBackfill = rwCheck.getMeta('quota_events_v2') !== '1';
          needsCompact = sqliteOnly && (rwCheck.getMeta('compact_v1') !== '1' || rwCheck.getMeta('archive_compressed_v1') !== '1' || rwCheck.getMeta('archive_grouped_v1') !== '1');
        } finally { rwCheck.close(); }
      }
      if (needsBackfill || needsCompact) {
        const rw = openAnalyticsStore(cacheDir);
        if (rw) {
          try {
            if (needsBackfill) rw.ensureQuotaEventsBackfilled();
            if (sqliteOnly) rw.setMeta('sqlite_ready', '1');
            if (needsCompact) rw.compactStore();
          } finally {
            rw.close();
          }
        }
      }
    }
    const roStore = openAnalyticsStore(cacheDir, { readOnly: true });
    let stampsMap = null;
    if (roStore) {
      try { stampsMap = roStore.readStamps(); } finally { roStore.close(); }
    }
    const parsedIds = new Set();
    const activeNames = new Set();
    let files = [];
    try { files = readdirSync(convDir).filter(name => DB_FILE_NAME_RE.test(name)); } catch {}
    const upserts = [];
    const deletes = [];
    const unpersistedByConvId = new Map();
    for (const file of files) {
      const databasePath = join(convDir, file);
      const dbId = canonicalPathIdentity(databasePath);
      if (!dbId.isFile) continue;
      if (seenDbCanonPaths.has(dbId.canonPath) || (dbId.devIno && seenDbDevInos.has(dbId.devIno))) continue;
      seenDbCanonPaths.add(dbId.canonPath);
      if (dbId.devIno) seenDbDevInos.add(dbId.devIno);
      activeNames.add(file);
      const id = file.slice(0, -3);
      parsedIds.add(id);
      const mainStamp = fileStamp(databasePath);
      const walStamp = walFileStamp(`${databasePath}-wal`);
      const stamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;
      const cachedMeta = stampsMap?.get(file);
      const cacheMiss = stamp === null || cachedMeta?.stamp !== stamp;
      const refreshDb = refreshActive && (Boolean(walStamp) || Number.parseFloat(mainStamp) >= activeCutoff);
      if (!force && !cacheMiss && !refreshDb) continue;
      const db = readDatabase(dataDir, id, {
        force: force || refreshDb || stamp === null,
        walStamp,
        noSidecarWrites: readOnly,
        ...(readOnly ? { maxStageBytes, stageBudget } : {})
      });
      if (!db) continue;
      const isExternal = isExternalAcpSource(source);
      const events = requestEvents(db, id, undefined, undefined, { source, sourceLabel: entry.sourceLabel || '' }).map(ev => (
        isExternal
          ? applyExternalEventAttribution(ev, entry, { allowEmail: allowExternalEmail })
          : { ...ev, source }
      ));
      const effectiveStamp = 'snapshotStamp' in db ? db.snapshotStamp : stamp;
      if (effectiveStamp !== null) {
        const bounds = computeEventTsBounds(events);
        upserts.push({ name: file, stamp: effectiveStamp, source, minTs: bounds.minTs, maxTs: bounds.maxTs, events });
        fileEventsCache.set(databasePath, {
          stamp: effectiveStamp,
          source,
          minTs: bounds.minTs,
          maxTs: bounds.maxTs,
          events: null,
          storeDir: cacheDir,
          fileName: file
        });
      } else {
        unpersistedByConvId.set(id, events);
      }
    }
    const droppedEvents = [];
    if (stampsMap) {
      let readDropStore = null;
      try {
        for (const name of stampsMap.keys()) {
          if (!activeNames.has(name)) {
            deletes.push(name);
            fileEventsCache.delete(join(convDir, name));
            if (sqliteOnly) {
              if (!readDropStore) readDropStore = openAnalyticsStore(cacheDir, { readOnly: true });
              const evs = readDropStore?.readFileEvents(name);
              if (evs?.length) appendEvents(droppedEvents, evs);
            }
          }
        }
      } finally {
        readDropStore?.close();
      }
    }
    if (upserts.length > 0 || deletes.length > 0) {
      cache = null;
      windowCache = null;
      if (!sqliteOnly) markDbCacheDirty(dataDir);
    }
    let persistedUpserts = false;
    if (allowWrite && (upserts.length > 0 || deletes.length > 0)) {
      const rw = openAnalyticsStore(cacheDir);
      if (rw) {
        try {
          if (upserts.length > 0) persistedUpserts = rw.upsertFiles(upserts, { version: String(DB_CACHE_VERSION), sqliteReady: sqliteOnly ? true : undefined });
          if (deletes.length > 0) rw.deleteFiles(deletes);
          if (sqliteOnly && droppedEvents.length > 0) {
            rw.appendArchivedEvents(droppedEvents, { maxRecords: ARCHIVE_MAX_REQUESTS, cutoffMs: Date.now() - ARCHIVE_RETENTION_MS });
          }
        } finally {
          rw.close();
        }
      }
    }
    if (upserts.length > 0 && !persistedUpserts) {
      for (const u of upserts) {
        unpersistedByConvId.set(u.name.slice(0, -3), u.events);
      }
    }
    if (sqliteOnly && allowWrite) {
      ensureSqliteArchiveMigrated(cacheDir, join(cacheDir, 'usage-history-cache.json'), source, Date.now(), { allowWrite });
    }
    synced.push({ entry, cacheDir, source, parsedIds, unpersistedByConvId });
  }
  return synced;
}

export function prepareQuotaStreamSources(appDataDir, options = {}) {
  if (!isAnalyticsStoreSupported()) return null;
  return syncSourcesForQuotaStream(appDataDir, options);
}

export function hasExplicitQuotaEmail(appDataDir, options = {}, minTimestampMs = 0) {
  if (!isAnalyticsStoreSupported()) {
    return usageDashboard(appDataDir, { ...options, sinceMs: minTimestampMs }).requests.some(r => Boolean(r?.accountEmail));
  }
  const sources = Array.isArray(options?._preparedSources)
    ? options._preparedSources
    : syncSourcesForQuotaStream(appDataDir, options);
  for (const s of sources) {
    if (s.unpersistedByConvId?.size) {
      for (const events of s.unpersistedByConvId.values()) {
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          if ((ev?.timestampMs || 0) >= minTimestampMs && Boolean(ev?.accountEmail)) return true;
        }
      }
    }
    const ro = openAnalyticsStore(s.cacheDir, { readOnly: true });
    if (!ro) continue;
    try {
      if (ro.hasExplicitEmailSince(minTimestampMs)) return true;
    } finally {
      ro.close();
    }
  }
  return false;
}

export function forEachQuotaRequest(appDataDir, options = {}, minTimestampMs = 0, visitor) {
  if (typeof visitor !== 'function') return;
  if (!isAnalyticsStoreSupported()) {
    const dash = usageDashboard(appDataDir, { ...options, sinceMs: minTimestampMs });
    for (let i = 0; i < dash.requests.length; i++) visitor(dash.requests[i]);
    return;
  }
  const sqliteOnly = options?.sqliteOnly === true;
  const allowExternalEmail = options?.readExternalAcpEmail !== false;
  const sources = Array.isArray(options?._preparedSources)
    ? options._preparedSources
    : syncSourcesForQuotaStream(appDataDir, options);
  const cutoff = Math.max(Number.isFinite(minTimestampMs) ? minTimestampMs : 0, Date.now() - ARCHIVE_RETENTION_MS);
  for (const s of sources) {
    const wrapVisit = isExternalAcpSource(s.source)
      ? ev => visitor(applyExternalEventAttribution(ev, s.entry, { allowEmail: allowExternalEmail }))
      : visitor;
    const excludeIds = s.unpersistedByConvId?.size ? new Set(s.unpersistedByConvId.keys()) : null;
    const ro = openAnalyticsStore(s.cacheDir, { readOnly: true });
    if (ro) {
      try {
        const ok = ro.forEachQuotaEvent(minTimestampMs, wrapVisit, { excludeConversationIds: excludeIds });
        if (ok) {
          if (sqliteOnly) {
            ro.forEachArchivedQuotaEvent(cutoff, s.parsedIds, wrapVisit);
          } else {
            const archived = readArchivedEventsFile(join(s.cacheDir, 'usage-history-cache.json'), cutoff, s.source);
            for (let i = 0; i < archived.length; i++) {
              const ev = archived[i];
              if (!s.parsedIds.has(ev.conversationId)) wrapVisit(ev);
            }
          }
        }
      } finally {
        ro.close();
      }
    }
    if (s.unpersistedByConvId?.size) {
      for (const events of s.unpersistedByConvId.values()) {
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          if ((ev?.timestampMs || 0) >= minTimestampMs) wrapVisit(ev);
        }
      }
    }
  }
}
