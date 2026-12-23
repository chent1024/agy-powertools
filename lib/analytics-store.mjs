import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

export const ANALYTICS_SQLITE_FILENAME = 'db-events-index.sqlite';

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
`;

function openDb(dbPath, readOnly) {
  const DatabaseSync = getDatabaseSync();
  if (!DatabaseSync) return null;
  const db = readOnly ? new DatabaseSync(dbPath, { readOnly: true }) : new DatabaseSync(dbPath);
  if (!readOnly) {
    db.exec('PRAGMA synchronous = NORMAL; PRAGMA journal_mode = DELETE;');
    db.exec(SCHEMA_SQL);
  }
  return db;
}

function encodeEvents(events) {
  return deflateSync(Buffer.from(JSON.stringify(Array.isArray(events) ? events : []), 'utf8'), { level: 1 });
}

function removeDbFile(dbPath) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try { unlinkSync(dbPath + suffix); } catch {}
  }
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
      // Quick sanity check that schema exists and file is readable.
      db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='files'").get();
    }
  } catch {
    try { db?.close(); } catch {}
    db = null;
    if (readOnly) return null;
    // Recreate cleanly on corrupt sqlite file.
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
        const buf = Buffer.isBuffer(row.payload)
          ? row.payload
          : Buffer.from(row.payload.buffer, row.payload.byteOffset, row.payload.byteLength);
        const parsed = JSON.parse(inflateSync(buf).toString('utf8'));
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    upsertFiles(items, { version, jsonStamp } = {}) {
      if (closed || readOnly) return false;
      try {
        const upsert = upsertFileStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const item of items || []) {
            if (!item?.name || typeof item.stamp !== 'string') continue;
            const events = Array.isArray(item.events) ? item.events : [];
            const bounds = Number.isFinite(item.minTs) && Number.isFinite(item.maxTs)
              ? { minTs: item.minTs, maxTs: item.maxTs }
              : computeEventTsBounds(events);
            upsert.run(
              item.name,
              item.stamp,
              typeof item.source === 'string' ? item.source : 'app',
              bounds.minTs,
              bounds.maxTs,
              events.length,
              encodeEvents(events)
            );
          }
          if (version !== undefined) setMeta.run('version', String(version));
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
    deleteFiles(names, { jsonStamp } = {}) {
      if (closed || readOnly) return false;
      try {
        const del = deleteFileStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const name of names || []) {
            if (typeof name === 'string') del.run(name);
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
    replaceAll(items, { version, jsonStamp } = {}) {
      if (closed || readOnly) return false;
      try {
        const upsert = upsertFileStmt();
        const setMeta = setMetaStmt();
        db.exec('BEGIN IMMEDIATE');
        try {
          db.exec('DELETE FROM files');
          for (const item of items || []) {
            if (!item?.name || typeof item.stamp !== 'string') continue;
            const events = Array.isArray(item.events) ? item.events : [];
            const bounds = Number.isFinite(item.minTs) && Number.isFinite(item.maxTs)
              ? { minTs: item.minTs, maxTs: item.maxTs }
              : computeEventTsBounds(events);
            upsert.run(
              item.name,
              item.stamp,
              typeof item.source === 'string' ? item.source : 'app',
              bounds.minTs,
              bounds.maxTs,
              events.length,
              encodeEvents(events)
            );
          }
          if (version !== undefined) setMeta.run('version', String(version));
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
    close() {
      if (closed) return;
      closed = true;
      try { db.close(); } catch {}
    }
  };
  return store;
}
