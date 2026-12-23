import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

export const ANALYTICS_SQLITE_FILENAME = 'db-events-index.sqlite';
export const QUOTA_EVENTS_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

let sqliteModuleLoaded = false;
let DatabaseSyncCtor = null;

function getDatabaseSync() {
  if (!sqliteModuleLoaded) {
    sqliteModuleLoaded = true;
    try {
      const mod = process.getBuiltinModule?.('node:sqlite')
        || (typeof import.meta?.url === 'string' && import.meta.url.startsWith('file:')
          ? createRequire(import.meta.url)('node:sqlite')
          : (typeof require === 'function' ? require('node:sqlite') : null));
      DatabaseSyncCtor = typeof mod?.DatabaseSync === 'function' ? mod.DatabaseSync : null;
    } catch {
      DatabaseSyncCtor = null;
    }
  }
  return DatabaseSyncCtor;
}

export function isAnalyticsStoreSupported() {
  return Boolean(getDatabaseSync());
}

export function computeEventTsBounds(events) {
  let minTs = Infinity;
  let maxTs = 0;
  if (Array.isArray(events)) {
    for (let i = 0; i < events.length; i++) {
      const ts = events[i]?.timestampMs || 0;
      if (ts > 0) {
        if (ts < minTs) minTs = ts;
        if (ts > maxTs) maxTs = ts;
      }
    }
  }
  return {
    minTs: Number.isFinite(minTs) ? minTs : 0,
    maxTs: maxTs > 0 ? maxTs : 0
  };
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
  name TEXT PRIMARY KEY,
  stamp TEXT NOT NULL,
  source TEXT NOT NULL,
  min_ts INTEGER NOT NULL,
  max_ts INTEGER NOT NULL,
  event_count INTEGER NOT NULL,
  payload BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_max_ts ON files(max_ts);
CREATE TABLE IF NOT EXISTS quota_events (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  source TEXT NOT NULL,
  timestamp_ms INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  model TEXT NOT NULL,
  response_model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  account_email TEXT NOT NULL,
  unattributed_external INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_qe_ts ON quota_events(timestamp_ms);
CREATE INDEX IF NOT EXISTS idx_qe_file ON quota_events(file_name);
CREATE TABLE IF NOT EXISTS archived_events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  timestamp_ms INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ae_ts ON archived_events(timestamp_ms);
CREATE TABLE IF NOT EXISTS archived_conversations (
  conversation_id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  min_ts INTEGER NOT NULL,
  max_ts INTEGER NOT NULL,
  event_count INTEGER NOT NULL,
  has_explicit_email INTEGER NOT NULL DEFAULT 0,
  payload BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ac_max_ts ON archived_conversations(max_ts);
`;

function openDb(dbPath, readOnly) {
  const DatabaseSync = getDatabaseSync();
  if (!DatabaseSync) return null;
  const db = readOnly ? new DatabaseSync(dbPath, { readOnly: true }) : new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 3000;');
  if (!readOnly) {
    db.exec('PRAGMA synchronous = NORMAL; PRAGMA journal_mode = DELETE;');
    db.exec(SCHEMA_SQL);
    const cols = db.prepare('PRAGMA table_info(quota_events)').all();
    if (!cols.some(c => c?.name === 'role')) {
      db.exec("ALTER TABLE quota_events ADD COLUMN role TEXT NOT NULL DEFAULT ''");
    }
  }
  return db;
}

function isCorruptionError(err) {
  const code = Number(err?.errcode);
  if (code === 11 || code === 26) return true; // SQLITE_CORRUPT, SQLITE_NOTADB
  const msg = String(err?.message || err?.errstr || '');
  return /database disk image is malformed|file is not a database|malformed|corrupt|file is encrypted/i.test(msg);
}

function encodeEvents(events) {
  return deflateSync(Buffer.from(JSON.stringify(Array.isArray(events) ? events : []), 'utf8'), { level: 1 });
}

function hasAnyExplicitEmail(events) {
  if (!Array.isArray(events)) return 0;
  for (let i = 0; i < events.length; i++) {
    const email = events[i]?.accountEmail;
    if (typeof email === 'string' && email.trim()) return 1;
  }
  return 0;
}

function decodeArchivedEvent(payload) {
  if (!payload) return null;
  try {
    if (typeof payload === 'string') {
      const parsed = JSON.parse(payload);
      return parsed && typeof parsed === 'object' ? parsed : null;
    }
    const buf = Buffer.isBuffer(payload)
      ? payload
      : Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
    const parsed = JSON.parse(inflateSync(buf).toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function removeDbFile(dbPath) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try { unlinkSync(dbPath + suffix); } catch {}
  }
}

function insertQuotaEventRow(stmt, fileName, defaultSource, ev) {
  if (!ev || typeof ev.id !== 'string' || !ev.id) return;
  stmt.run(
    ev.id,
    fileName,
    typeof ev.conversationId === 'string' ? ev.conversationId : '',
    typeof ev.source === 'string' && ev.source ? ev.source : defaultSource,
    Number.isFinite(ev.timestampMs) ? ev.timestampMs : 0,
    Number.isFinite(ev.durationMs) ? ev.durationMs : 0,
    typeof ev.model === 'string' ? ev.model : '',
    typeof ev.responseModel === 'string' ? ev.responseModel : '',
    Number.isFinite(ev.inputTokens) ? ev.inputTokens : 0,
    Number.isFinite(ev.cacheReadTokens) ? ev.cacheReadTokens : 0,
    Number.isFinite(ev.outputTokens) ? ev.outputTokens : 0,
    typeof ev.accountEmail === 'string' ? ev.accountEmail : '',
    ev.unattributedExternal ? 1 : 0,
    typeof ev.role === 'string' ? ev.role : ''
  );
}

function inflateBlobToArray(payload) {
  if (!payload) return null;
  const buf = Buffer.isBuffer(payload)
    ? payload
    : Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
  const parsed = JSON.parse(inflateSync(buf).toString('utf8'));
  return Array.isArray(parsed) ? parsed : null;
}

function quotaRowToObject(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    source: row.source,
    timestampMs: row.timestamp_ms,
    durationMs: row.duration_ms,
    model: row.model,
    responseModel: row.response_model,
    inputTokens: row.input_tokens,
    cacheReadTokens: row.cache_read_tokens,
    outputTokens: row.output_tokens,
    accountEmail: row.account_email,
    unattributedExternal: row.unattributed_external === 1,
    role: typeof row.role === 'string' ? row.role : ''
  };
}

export function openAnalyticsStore(cacheDir, { readOnly = false } = {}) {
  if (!cacheDir || !isAnalyticsStoreSupported()) return null;
  const dbPath = join(cacheDir, ANALYTICS_SQLITE_FILENAME);
  if (readOnly && !existsSync(dbPath)) return null;

  let db = null;
  try {
    if (!readOnly) mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
    db = openDb(dbPath, readOnly);
    if (!db) return null;
    if (readOnly) {
      db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='files'").get();
    }
  } catch (err) {
    try { db?.close(); } catch {}
    db = null;
    if (readOnly || !isCorruptionError(err)) return null;
    try {
      removeDbFile(dbPath);
      db = openDb(dbPath, false);
    } catch {
      try { db?.close(); } catch {}
      return null;
    }
  }
  if (!db) return null;

  let closed = false;

  const getMetaStmt = () => db.prepare('SELECT value FROM meta WHERE key = ?');
  const setMetaStmt = () => db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
  const upsertFileStmt = () => db.prepare(
    'INSERT OR REPLACE INTO files (name, stamp, source, min_ts, max_ts, event_count, payload) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const deleteFileStmt = () => db.prepare('DELETE FROM files WHERE name = ?');
  const deleteQeByFileStmt = () => db.prepare('DELETE FROM quota_events WHERE file_name = ?');
  const upsertQeStmt = () => db.prepare(
    'INSERT OR REPLACE INTO quota_events (id, file_name, conversation_id, source, timestamp_ms, duration_ms, model, response_model, input_tokens, cache_read_tokens, output_tokens, account_email, unattributed_external, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const upsertArchivedConvStmt = () => db.prepare(
    'INSERT OR REPLACE INTO archived_conversations (conversation_id, source, min_ts, max_ts, event_count, has_explicit_email, payload) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const readArchivedConvStmt = () => db.prepare(
    'SELECT source, payload FROM archived_conversations WHERE conversation_id = ?'
  );
  const mergeWriteArchivedConv = (upsertAc, readAc, convId, defaultSource, incomingEvents, minTs = 0) => {
    const byId = new Map();
    let src = defaultSource || 'app';
    const existing = readAc.get(convId);
    if (existing?.payload) {
      if (typeof existing.source === 'string' && existing.source) src = existing.source;
      let prev = null;
      try { prev = inflateBlobToArray(existing.payload); } catch { prev = null; }
      if (prev) {
        for (let i = 0; i < prev.length; i++) {
          const ev = prev[i];
          if (ev && typeof ev.id === 'string' && (ev.timestampMs || 0) >= minTs) {
            byId.set(ev.id, ev);
          }
        }
      }
    }
    for (let i = 0; i < incomingEvents.length; i++) {
      const ev = incomingEvents[i];
      if (!ev || typeof ev.id !== 'string' || (ev.timestampMs || 0) < minTs) continue;
      byId.set(ev.id, ev);
      if (typeof ev.source === 'string' && ev.source) src = ev.source;
    }
    if (byId.size === 0) return;
    const merged = [...byId.values()].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    const bounds = computeEventTsBounds(merged);
    upsertAc.run(convId, src, bounds.minTs, bounds.maxTs, merged.length, hasAnyExplicitEmail(merged), encodeEvents(merged));
  };
  const enforceArchivedCap = (maxRecords) => {
    const totalRow = db.prepare('SELECT COALESCE(SUM(event_count), 0) AS total FROM archived_conversations').get();
    let excess = Number(totalRow?.total || 0) - maxRecords;
    if (excess <= 0) return;
    const oldest = db.prepare('SELECT conversation_id, source, event_count, payload FROM archived_conversations ORDER BY min_ts ASC, max_ts ASC').all();
    const delAc = db.prepare('DELETE FROM archived_conversations WHERE conversation_id = ?');
    const upsertAc = upsertArchivedConvStmt();
    for (let i = 0; i < oldest.length && excess > 0; i++) {
      const row = oldest[i];
      const count = Number(row.event_count || 0);
      if (count <= excess) {
        delAc.run(row.conversation_id);
        excess -= count;
      } else {
        let evs = null;
        try { evs = inflateBlobToArray(row.payload); } catch { evs = null; }
        if (!evs || evs.length <= excess) {
          delAc.run(row.conversation_id);
          excess -= Math.max(count, evs?.length || 0);
        } else {
          evs.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
          const kept = evs.slice(0, evs.length - excess);
          const bounds = computeEventTsBounds(kept);
          upsertAc.run(row.conversation_id, row.source || 'app', bounds.minTs, bounds.maxTs, kept.length, hasAnyExplicitEmail(kept), encodeEvents(kept));
          excess = 0;
        }
      }
    }
  };
  const hasTable = tableName => {
    try {
      return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?").get(tableName));
    } catch {
      return false;
    }
  };

  const store = {
    path: dbPath,
    getMeta(key) {
      if (closed) return null;
      try {
        const row = getMetaStmt().get(String(key));
        return row && typeof row.value === 'string' ? row.value : null;
      } catch {
        return null;
      }
    },
    setMeta(key, value) {
      if (closed || readOnly) return false;
      try {
        setMetaStmt().run(String(key), String(value));
        return true;
      } catch {
        return false;
      }
    },
    ensureQuotaEventsBackfilled({ nowMs = Date.now(), quotaRetentionMs = QUOTA_EVENTS_RETENTION_MS } = {}) {
      if (closed || readOnly) return false;
      try {
        if (store.getMeta('quota_events_v2') === '1') return true;
        const pruneBefore = quotaRetentionMs > 0 ? Math.max(0, nowMs - quotaRetentionMs) : 0;
        const delAll = db.prepare('DELETE FROM quota_events');
        const upsertQe = upsertQeStmt();
        const setMeta = setMetaStmt();
        const iter = db.prepare('SELECT name, source, payload FROM files').iterate();
        db.exec('BEGIN IMMEDIATE');
        try {
          delAll.run();
          for (const row of iter) {
            if (!row?.name || !row?.payload) continue;
            let events = null;
            try { events = inflateBlobToArray(row.payload); } catch { events = null; }
            if (!events) continue;
            const src = typeof row.source === 'string' && row.source ? row.source : 'app';
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (pruneBefore > 0 && (ev?.timestampMs || 0) < pruneBefore) continue;
              insertQuotaEventRow(upsertQe, row.name, src, ev);
            }
          }
          setMeta.run('quota_events_min_ts', String(pruneBefore));
          setMeta.run('quota_events_v2', '1');
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    compactStore({ nowMs = Date.now(), quotaRetentionMs = QUOTA_EVENTS_RETENTION_MS } = {}) {
      if (closed || readOnly) return false;
      try {
        const setMeta = setMetaStmt();
        let needsVacuum = store.getMeta('compact_v1') !== '1';
        if (store.getMeta('archive_grouped_v1') !== '1') {
          if (hasTable('archived_events')) {
            const upsertAc = upsertArchivedConvStmt();
            const readAc = readArchivedConvStmt();
            const iter = db.prepare('SELECT conversation_id, source, payload FROM archived_events ORDER BY conversation_id').iterate();
            db.exec('BEGIN IMMEDIATE');
            try {
              let curConvId = null;
              let curSource = 'app';
              let curEvents = [];
              const flushGroup = () => {
                if (!curConvId || curEvents.length === 0) return;
                mergeWriteArchivedConv(upsertAc, readAc, curConvId, curSource, curEvents, 0);
                curEvents = [];
              };
              for (const row of iter) {
                const decoded = decodeArchivedEvent(row?.payload);
                if (!decoded || typeof decoded.id !== 'string') continue;
                const convId = typeof row.conversation_id === 'string' && row.conversation_id
                  ? row.conversation_id
                  : (typeof decoded.conversationId === 'string' ? decoded.conversationId : '');
                if (!convId) continue;
                if (convId !== curConvId) {
                  flushGroup();
                  curConvId = convId;
                  curSource = typeof row.source === 'string' && row.source ? row.source : (decoded.source || 'app');
                }
                curEvents.push(decoded);
              }
              flushGroup();
              db.exec('DELETE FROM archived_events');
              setMeta.run('archive_compressed_v1', '1');
              setMeta.run('archive_grouped_v1', '1');
              db.exec('COMMIT');
            } catch (err) {
              try { db.exec('ROLLBACK'); } catch {}
              throw err;
            }
            needsVacuum = true;
          } else {
            setMeta.run('archive_compressed_v1', '1');
            setMeta.run('archive_grouped_v1', '1');
          }
        }
        if (quotaRetentionMs > 0 && hasTable('quota_events')) {
          const pruneBefore = Math.max(0, nowMs - quotaRetentionMs);
          const curMin = Number(store.getMeta('quota_events_min_ts')) || 0;
          if (pruneBefore > curMin) {
            db.exec('BEGIN IMMEDIATE');
            try {
              const res = db.prepare('DELETE FROM quota_events WHERE timestamp_ms < ?').run(pruneBefore);
              setMeta.run('quota_events_min_ts', String(pruneBefore));
              db.exec('COMMIT');
              if (Number(res?.changes || 0) > 0) needsVacuum = true;
            } catch (err) {
              try { db.exec('ROLLBACK'); } catch {}
              throw err;
            }
          }
        }
        const freelist = Number(db.prepare('PRAGMA freelist_count').get()?.freelist_count || 0);
        if (needsVacuum || freelist > 512) {
          db.exec('VACUUM');
        }
        setMeta.run('compact_v1', '1');
        return true;
      } catch {
        return false;
      }
    },
    readStamps() {
      const map = new Map();
      if (closed) return map;
      try {
        const rows = db.prepare('SELECT name, stamp, source, min_ts, max_ts, event_count FROM files').all();
        for (const row of rows) {
          if (typeof row?.name !== 'string' || typeof row?.stamp !== 'string') continue;
          map.set(row.name, {
            stamp: row.stamp,
            source: typeof row.source === 'string' ? row.source : '',
            minTs: Number(row.min_ts) || 0,
            maxTs: Number(row.max_ts) || 0,
            eventCount: Number(row.event_count) || 0
          });
        }
      } catch {
        return null;
      }
      return map;
    },
    readFileEvents(name) {
      if (closed || typeof name !== 'string') return null;
      try {
        const row = db.prepare('SELECT payload FROM files WHERE name = ?').get(name);
        if (!row?.payload) return null;
        return inflateBlobToArray(row.payload);
      } catch {
        return null;
      }
    },
    hasExplicitEmailSince(minTimestampMs = 0) {
      if (closed) return false;
      const minTs = Number.isFinite(minTimestampMs) ? minTimestampMs : 0;
      try {
        const qeMinTs = Number(store.getMeta('quota_events_min_ts')) || 0;
        if (minTs >= qeMinTs && hasTable('quota_events')) {
          const hit = db.prepare("SELECT 1 FROM quota_events WHERE timestamp_ms >= ? AND account_email != '' LIMIT 1").get(minTs);
          if (hit) return true;
        } else {
          const iter = db.prepare('SELECT payload FROM files WHERE max_ts >= ?').iterate(minTs);
          for (const row of iter) {
            let events = null;
            try { events = inflateBlobToArray(row?.payload); } catch { events = null; }
            if (!events) continue;
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if ((ev?.timestampMs || 0) >= minTs && typeof ev?.accountEmail === 'string' && ev.accountEmail.trim()) return true;
            }
          }
        }
        if (hasTable('archived_conversations')) {
          const iter = db.prepare('SELECT payload FROM archived_conversations WHERE max_ts >= ? AND has_explicit_email = 1').iterate(minTs);
          for (const row of iter) {
            let events = null;
            try { events = inflateBlobToArray(row?.payload); } catch { events = null; }
            if (!events) continue;
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if ((ev?.timestampMs || 0) >= minTs && typeof ev?.accountEmail === 'string' && ev.accountEmail.trim()) return true;
            }
          }
        }
        if (store.getMeta('archive_grouped_v1') !== '1' && hasTable('archived_events')) {
          const iter = db.prepare('SELECT payload FROM archived_events WHERE timestamp_ms >= ?').iterate(minTs);
          for (const row of iter) {
            if (typeof row?.payload === 'string' && !row.payload.includes('"accountEmail":"')) continue;
            const parsed = decodeArchivedEvent(row?.payload);
            if (typeof parsed?.accountEmail === 'string' && parsed.accountEmail.trim()) return true;
          }
        }
      } catch {}
      return false;
    },
    forEachQuotaEvent(minTimestampMs, visitor, { excludeConversationIds = null } = {}) {
      if (closed || typeof visitor !== 'function') return false;
      const minTs = Number.isFinite(minTimestampMs) ? minTimestampMs : 0;
      try {
        const qeMinTs = Number(store.getMeta('quota_events_min_ts')) || 0;
        if (minTs < qeMinTs || !hasTable('quota_events')) {
          const iter = db.prepare('SELECT name, source, payload FROM files WHERE max_ts >= ?').iterate(minTs);
          for (const row of iter) {
            let events = null;
            try { events = inflateBlobToArray(row?.payload); } catch { events = null; }
            if (!events) continue;
            const src = typeof row.source === 'string' && row.source ? row.source : 'app';
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (!ev || typeof ev.id !== 'string' || (ev.timestampMs || 0) < minTs) continue;
              const convId = typeof ev.conversationId === 'string' ? ev.conversationId : '';
              if (excludeConversationIds && excludeConversationIds.has(convId)) continue;
              visitor(ev.source ? ev : { ...ev, source: src });
            }
          }
          return true;
        }
        const hasRoleCol = db.prepare('PRAGMA table_info(quota_events)').all().some(c => c?.name === 'role');
        const stmt = db.prepare(
          hasRoleCol
            ? 'SELECT id, conversation_id, source, timestamp_ms, duration_ms, model, response_model, input_tokens, cache_read_tokens, output_tokens, account_email, unattributed_external, role FROM quota_events WHERE timestamp_ms >= ?'
            : 'SELECT id, conversation_id, source, timestamp_ms, duration_ms, model, response_model, input_tokens, cache_read_tokens, output_tokens, account_email, unattributed_external FROM quota_events WHERE timestamp_ms >= ?'
        );
        for (const row of stmt.iterate(minTs)) {
          if (excludeConversationIds && excludeConversationIds.has(row.conversation_id)) continue;
          visitor(quotaRowToObject(row));
        }
        return true;
      } catch {
        return false;
      }
    },
    readArchivedEvents(cutoffMs = 0, { excludeConversationIds = null } = {}) {
      if (closed) return [];
      const minTs = Number.isFinite(cutoffMs) ? cutoffMs : 0;
      const out = [];
      try {
        if (hasTable('archived_conversations')) {
          const stmt = db.prepare('SELECT conversation_id, payload FROM archived_conversations WHERE max_ts >= ?');
          for (const row of stmt.iterate(minTs)) {
            if (excludeConversationIds && excludeConversationIds.has(row.conversation_id)) continue;
            let events = null;
            try { events = inflateBlobToArray(row?.payload); } catch { events = null; }
            if (!events) continue;
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (ev && typeof ev === 'object' && (ev.timestampMs || 0) >= minTs) out.push(ev);
            }
          }
        }
        if (store.getMeta('archive_grouped_v1') !== '1' && hasTable('archived_events')) {
          const stmt = db.prepare('SELECT conversation_id, payload FROM archived_events WHERE timestamp_ms >= ?');
          for (const row of stmt.iterate(minTs)) {
            if (excludeConversationIds && excludeConversationIds.has(row.conversation_id)) continue;
            const parsed = decodeArchivedEvent(row.payload);
            if (parsed) out.push(parsed);
          }
        }
        out.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
      } catch {}
      return out;
    },
    forEachArchivedQuotaEvent(minTimestampMs, excludeConversationIds, visitor) {
      if (closed || typeof visitor !== 'function') return false;
      const minTs = Number.isFinite(minTimestampMs) ? minTimestampMs : 0;
      try {
        if (hasTable('archived_conversations')) {
          const stmt = db.prepare('SELECT conversation_id, payload FROM archived_conversations WHERE max_ts >= ?');
          for (const row of stmt.iterate(minTs)) {
            if (excludeConversationIds && excludeConversationIds.has(row.conversation_id)) continue;
            let events = null;
            try { events = inflateBlobToArray(row?.payload); } catch { events = null; }
            if (!events) continue;
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (ev && typeof ev.id === 'string' && (ev.timestampMs || 0) >= minTs) visitor(ev);
            }
          }
        }
        if (store.getMeta('archive_grouped_v1') !== '1' && hasTable('archived_events')) {
          const stmt = db.prepare('SELECT conversation_id, payload FROM archived_events WHERE timestamp_ms >= ?');
          for (const row of stmt.iterate(minTs)) {
            if (excludeConversationIds && excludeConversationIds.has(row.conversation_id)) continue;
            const parsed = decodeArchivedEvent(row.payload);
            if (parsed && typeof parsed.id === 'string') visitor(parsed);
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    replaceArchivedEvents(records, { maxRecords = 20000, cutoffMs = 0, migrated = true } = {}) {
      if (closed || readOnly) return false;
      try {
        const list = Array.isArray(records) ? records : [];
        const minTs = Number.isFinite(cutoffMs) ? cutoffMs : 0;
        const filtered = list
          .filter(r => r && typeof r.id === 'string' && typeof r.conversationId === 'string' && (r.timestampMs || 0) >= minTs)
          .sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        const capped = filtered.length > maxRecords ? filtered.slice(0, maxRecords) : filtered;
        const grouped = new Map();
        for (let i = 0; i < capped.length; i++) {
          const r = capped[i];
          let bucket = grouped.get(r.conversationId);
          if (!bucket) { bucket = []; grouped.set(r.conversationId, bucket); }
          bucket.push(r);
        }
        const upsertAc = upsertArchivedConvStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec('DELETE FROM archived_conversations');
          if (hasTable('archived_events')) db.exec('DELETE FROM archived_events');
          for (const [convId, evs] of grouped.entries()) {
            const bounds = computeEventTsBounds(evs);
            const src = typeof evs[0]?.source === 'string' && evs[0].source ? evs[0].source : 'app';
            upsertAc.run(convId, src, bounds.minTs, bounds.maxTs, evs.length, hasAnyExplicitEmail(evs), encodeEvents(evs));
          }
          if (migrated) setMeta.run('archive_migrated', '1');
          setMeta.run('archive_compressed_v1', '1');
          setMeta.run('archive_grouped_v1', '1');
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    appendArchivedEvents(events, { maxRecords = 20000, cutoffMs = 0 } = {}) {
      if (closed || readOnly || !Array.isArray(events) || events.length === 0) return true;
      try {
        const minTs = Number.isFinite(cutoffMs) ? cutoffMs : 0;
        const grouped = new Map();
        for (let i = 0; i < events.length; i++) {
          const r = events[i];
          if (!r || typeof r.id !== 'string' || typeof r.conversationId !== 'string') continue;
          if ((r.timestampMs || 0) < minTs) continue;
          let bucket = grouped.get(r.conversationId);
          if (!bucket) { bucket = []; grouped.set(r.conversationId, bucket); }
          bucket.push(r);
        }
        if (grouped.size === 0) return true;
        const upsertAc = upsertArchivedConvStmt();
        const readAc = readArchivedConvStmt();
        const pruneOld = db.prepare('DELETE FROM archived_conversations WHERE max_ts < ?');
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const [convId, evs] of grouped.entries()) {
            const src = typeof evs[0]?.source === 'string' && evs[0].source ? evs[0].source : 'app';
            mergeWriteArchivedConv(upsertAc, readAc, convId, src, evs, minTs);
          }
          if (minTs > 0) pruneOld.run(minTs);
          enforceArchivedCap(maxRecords);
          setMeta.run('archive_compressed_v1', '1');
          setMeta.run('archive_grouped_v1', '1');
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    upsertFiles(items, { version, jsonStamp, sqliteReady, quotaRetentionMs = QUOTA_EVENTS_RETENTION_MS, nowMs = Date.now() } = {}) {
      if (closed || readOnly) return false;
      try {
        const pruneBefore = quotaRetentionMs > 0 ? Math.max(0, nowMs - quotaRetentionMs) : 0;
        const upsert = upsertFileStmt();
        const delQe = deleteQeByFileStmt();
        const upsertQe = upsertQeStmt();
        const setMeta = setMetaStmt();
        const getMeta = getMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          const existingMinTs = Number(getMeta.get('quota_events_min_ts')?.value) || 0;
          let effectiveCutoff = 0;
          if (quotaRetentionMs > 0) {
            if (existingMinTs === 0) {
              effectiveCutoff = pruneBefore;
              setMeta.run('quota_events_min_ts', String(pruneBefore));
            } else if (pruneBefore - existingMinTs >= 86400_000) {
              effectiveCutoff = pruneBefore;
              db.prepare('DELETE FROM quota_events WHERE timestamp_ms < ?').run(pruneBefore);
              setMeta.run('quota_events_min_ts', String(pruneBefore));
            } else {
              effectiveCutoff = existingMinTs;
            }
          }
          for (const item of items || []) {
            if (!item?.name || typeof item.stamp !== 'string') continue;
            const events = Array.isArray(item.events) ? item.events : [];
            const src = typeof item.source === 'string' && item.source ? item.source : 'app';
            const bounds = Number.isFinite(item.minTs) && Number.isFinite(item.maxTs)
              ? { minTs: item.minTs, maxTs: item.maxTs }
              : computeEventTsBounds(events);
            upsert.run(
              item.name,
              item.stamp,
              src,
              bounds.minTs,
              bounds.maxTs,
              events.length,
              encodeEvents(events)
            );
            delQe.run(item.name);
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (effectiveCutoff > 0 && (ev?.timestampMs || 0) < effectiveCutoff) continue;
              insertQuotaEventRow(upsertQe, item.name, src, ev);
            }
          }
          if (version !== undefined) setMeta.run('version', String(version));
          if (jsonStamp !== undefined) setMeta.run('jsonStamp', String(jsonStamp));
          if (sqliteReady !== undefined) setMeta.run('sqlite_ready', sqliteReady ? '1' : '0');
          setMeta.run('quota_events_v2', '1');
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    deleteFiles(names, { jsonStamp } = {}) {
      if (closed || readOnly) return false;
      try {
        const del = deleteFileStmt();
        const delQe = deleteQeByFileStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const name of names || []) {
            if (typeof name === 'string') {
              del.run(name);
              delQe.run(name);
            }
          }
          if (jsonStamp !== undefined) setMeta.run('jsonStamp', String(jsonStamp));
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    replaceAll(items, { version, jsonStamp, sqliteReady, quotaRetentionMs = QUOTA_EVENTS_RETENTION_MS, nowMs = Date.now() } = {}) {
      if (closed || readOnly) return false;
      try {
        const pruneBefore = quotaRetentionMs > 0 ? Math.max(0, nowMs - quotaRetentionMs) : 0;
        const upsert = upsertFileStmt();
        const upsertQe = upsertQeStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec('DELETE FROM files');
          db.exec('DELETE FROM quota_events');
          for (const item of items || []) {
            if (!item?.name || typeof item.stamp !== 'string') continue;
            const events = Array.isArray(item.events) ? item.events : [];
            const src = typeof item.source === 'string' && item.source ? item.source : 'app';
            const bounds = Number.isFinite(item.minTs) && Number.isFinite(item.maxTs)
              ? { minTs: item.minTs, maxTs: item.maxTs }
              : computeEventTsBounds(events);
            upsert.run(
              item.name,
              item.stamp,
              src,
              bounds.minTs,
              bounds.maxTs,
              events.length,
              encodeEvents(events)
            );
            for (let i = 0; i < events.length; i++) {
              const ev = events[i];
              if (pruneBefore > 0 && (ev?.timestampMs || 0) < pruneBefore) continue;
              insertQuotaEventRow(upsertQe, item.name, src, ev);
            }
          }
          if (version !== undefined) setMeta.run('version', String(version));
          if (jsonStamp !== undefined) setMeta.run('jsonStamp', String(jsonStamp));
          if (sqliteReady !== undefined) setMeta.run('sqlite_ready', sqliteReady ? '1' : '0');
          setMeta.run('quota_events_min_ts', String(pruneBefore));
          setMeta.run('quota_events_v2', '1');
          db.exec('COMMIT');
          return true;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      } catch {
        return false;
      }
    },
    close() {
      if (closed) return;
      closed = true;
      try { db.close(); } catch {}
    }
  };
  return store;
}
