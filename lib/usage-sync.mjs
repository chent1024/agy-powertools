import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { isAbsolute, join, parse, resolve } from 'node:path';
import { isExternalAcpSource } from './acp-discovery.mjs';
import { forEachQuotaRequest, hasExplicitQuotaEmail, prepareQuotaStreamSources, usageDashboard } from './analytics.mjs';
import { requestRetryErrors } from './dashboard.mjs';
import { atomicWriteJson } from './atomic-fs.mjs';
import { normalizeUsageSource } from './dashboard.mjs';
import { antigravityUserDataDir } from './paths.mjs';
import { createSshAccountStore, sshConnectionKey } from './ssh-account.mjs';
import { discoverKnownSshHosts, validateSshDestination } from './ssh-remote.mjs';

export const SYNC_FORMAT = 'agy-powertools-usage-sync';
export const SYNC_SCHEMA_VERSION = 1;
export const SYNC_RETENTION_MS = 90 * 86400000;
export const SYNC_MAX_FUTURE_SKEW_MS = 86_400_000;
export const SYNC_MAX_REQUESTS = 20000;
export const SYNC_MAX_FILE_BYTES = 32 * 1024 * 1024;
export const SYNC_MAX_PEER_FILES = 64;
const SYNC_MAX_CACHED_PEER_FILES = 2 * SYNC_MAX_PEER_FILES;
export const SSH_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
export const FOLDER_SYNC_COOLDOWN_MS = 15 * 1000;
// Shared folders are often network drives. Large histories wait longer between automatic syncs,
// so the average stays near 20 KB/s. A manual sync ignores the wait.
const FOLDER_SYNC_BYTES_PER_SECOND = 20 * 1024;
const FOLDER_SYNC_MAX_COOLDOWN_MS = 10 * 60 * 1000;
export function folderSyncWait(bytes, cooldownMs = FOLDER_SYNC_COOLDOWN_MS) {
  return Math.max(cooldownMs, Math.min(FOLDER_SYNC_MAX_COOLDOWN_MS, Math.round(bytes / FOLDER_SYNC_BYTES_PER_SECOND * 1000)));
}

const DEVICE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{3,127}$/;
const PEER_FILE_RE = /^(?:device|ssh)-[a-zA-Z0-9._-]+\.json$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;
const WIN_DEV_NS_RE = /^[\\/]{2}[.?](?:[\\/]|$)/;
const WIN_UNC_RE = /^\\\\[^\\/?*<>|"]+[\\/][^\\/?*<>|"]+/;
const VALID_STATUSES = new Set(['success', 'error', 'recorded']);
const VALID_KINDS = new Set(['compaction', 'checkpoint']);
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function sha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

function normalizeEmail(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase().slice(0, 254) : '';
}

function clampString(value, maxLen, { stripControls = false } = {}) {
  if (typeof value !== 'string') return '';
  const clean = stripControls ? value.replace(CONTROL_CHARS_RE, '') : value;
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean;
}

function finiteNonNeg(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function nullableFiniteNonNeg(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function safeLstat(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

async function safeLstatAsync(targetPath) {
  try {
    return await lstat(targetPath);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
    throw error;
  }
}

function isDarwinSystemLink(prefix) {
  if (process.platform !== 'darwin') return false;
  return prefix === '/tmp' || prefix === '/var' || prefix === '/etc';
}

function collectAncestorChecks(targetPath, { allowRootLinkPath = '' } = {}) {
  const normalizedTarget = WIN_UNC_RE.test(targetPath) ? targetPath : resolve(targetPath);
  const uncMatch = normalizedTarget.match(/^(?:\\\\[^\\/?*<>|"]+[\\/][^\\/?*<>|"]+)/);
  const rootPrefix = uncMatch ? uncMatch[0] : parse(normalizedTarget).root;
  if (!rootPrefix) throw new Error('Sync path must be absolute');
  const rest = normalizedTarget.slice(rootPrefix.length).replace(/^[\\/]+/, '');
  const parts = rest ? rest.split(/[\\/]+/).filter(Boolean) : [];
  if (parts.includes('..')) throw new Error('Sync path cannot contain parent traversal');
  const allowedNorm = allowRootLinkPath ? resolve(allowRootLinkPath) : '';
  const prefixes = [];
  let cur = rootPrefix;
  for (const part of parts) {
    cur = join(cur, part);
    prefixes.push(cur);
  }
  return { prefixes, allowedNorm };
}

function assertNoSymlinkAncestors(targetPath, opts = {}) {
  const { prefixes, allowedNorm } = collectAncestorChecks(targetPath, opts);
  for (const prefix of prefixes) {
    const st = safeLstat(prefix);
    if (!st) break;
    if (st.isSymbolicLink()) {
      if (isDarwinSystemLink(prefix)) continue;
      if (allowedNorm && resolve(prefix) === allowedNorm) {
        const real = realpathSync.native(prefix);
        if (!statSync(real).isDirectory()) throw new Error('Allowed root junction must point to a directory');
        continue;
      }
      throw new Error('Sync target path cannot traverse a symbolic link');
    }
  }
}

async function assertNoSymlinkAncestorsAsync(targetPath, opts = {}) {
  const { prefixes, allowedNorm } = collectAncestorChecks(targetPath, opts);
  for (const prefix of prefixes) {
    const st = await safeLstatAsync(prefix);
    if (!st) break;
    if (st.isSymbolicLink()) {
      if (isDarwinSystemLink(prefix)) continue;
      if (allowedNorm && resolve(prefix) === allowedNorm) {
        const real = await realpath(prefix);
        if (!(await stat(real)).isDirectory()) throw new Error('Allowed root junction must point to a directory');
        continue;
      }
      throw new Error('Sync target path cannot traverse a symbolic link');
    }
  }
}

export function sanitizeDeviceName(raw, fallback = 'local-device') {
  const clean = String(raw || '').replace(CONTROL_CHARS_RE, '').trim().slice(0, 64);
  if (clean) return clean;
  const fb = String(fallback || 'local-device').replace(CONTROL_CHARS_RE, '').trim().slice(0, 64);
  return fb || 'local-device';
}

export function ensureDeviceIdentity(dataDir, { deviceName = '', env = process.env, hostnameFn = hostname, create = true } = {}) {
  const resolvedDataDir = resolve(dataDir);
  const filePath = join(resolvedDataDir, 'device.json');
  let record = null;
  try {
    const st = safeLstat(filePath);
    if (st && st.isFile() && !st.isSymbolicLink()) {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed.deviceId === 'string' && DEVICE_ID_RE.test(parsed.deviceId)) {
        record = {
          deviceId: parsed.deviceId,
          createdAtMs: Number.isFinite(parsed.createdAtMs) ? parsed.createdAtMs : Date.now()
        };
      }
    }
  } catch { /* Regenerate device.json when missing or corrupted. */ }

  if (!record && create) {
    record = { deviceId: randomUUID(), createdAtMs: Date.now() };
    try {
      const geminiRoot = resolve(resolvedDataDir, '..', '..');
      const allowRoot = process.platform === 'win32' && safeLstat(geminiRoot)?.isSymbolicLink() ? geminiRoot : '';
      assertNoSymlinkAncestors(resolvedDataDir, { allowRootLinkPath: allowRoot });
      atomicWriteJson(filePath, record, { mode: 0o600, dirMode: 0o700 });
    } catch { /* Non-fatal if profile directory is read-only. */ }
  }

  let hostDefault = 'local-device';
  try { hostDefault = sanitizeDeviceName(hostnameFn(), 'local-device'); } catch {}
  const envName = typeof env?.AGY_POWERTOOLS_DEVICE_NAME === 'string' ? env.AGY_POWERTOOLS_DEVICE_NAME : '';
  const defaultDeviceName = sanitizeDeviceName(envName || hostDefault, 'local-device');
  const resolvedName = sanitizeDeviceName(deviceName || defaultDeviceName, defaultDeviceName);

  return {
    deviceId: record?.deviceId || '',
    deviceName: resolvedName,
    defaultDeviceName,
    createdAtMs: record?.createdAtMs || 0
  };
}

export function resolveSyncDir(rawSyncDir, { home = homedir(), env = process.env } = {}) {
  const candidate = typeof rawSyncDir === 'string' && rawSyncDir.trim()
    ? rawSyncDir.trim()
    : (typeof env?.AGY_POWERTOOLS_SYNC_DIR === 'string' ? env.AGY_POWERTOOLS_SYNC_DIR.trim() : '');
  if (!candidate || CONTROL_CHARS_RE.test(candidate)) return '';
  if (WIN_DEV_NS_RE.test(candidate)) return '';
  if (candidate.split(/[\\/]+/).includes('..')) return '';

  let expanded = candidate;
  if (candidate === '~') {
    expanded = home;
  } else if (candidate.startsWith('~/') || candidate.startsWith('~\\')) {
    expanded = join(home, candidate.slice(2));
  }
  if (!expanded || CONTROL_CHARS_RE.test(expanded) || WIN_DEV_NS_RE.test(expanded)) return '';
  if (expanded.split(/[\\/]+/).includes('..')) return '';

  if (WIN_UNC_RE.test(expanded)) {
    return expanded.replace(/[\\/]+$/, '') || expanded;
  }
  if (!isAbsolute(expanded)) return '';
  return resolve(expanded);
}

export function parseSyncSshHosts(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const seen = new Set();
  const hosts = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const valid = validateSshDestination(trimmed);
      if (!seen.has(valid)) {
        seen.add(valid);
        hosts.push(valid);
        if (hosts.length >= 16) break;
      }
    } catch { /* Skip invalid SSH host entry. */ }
  }
  return hosts;
}

export function sanitizePeerRequest(r, { deviceId, deviceName, cutoff = 0, maxTimestampMs = Date.now() + SYNC_MAX_FUTURE_SKEW_MS, privacyMode = false } = {}) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const id = clampString(r.id, 160, { stripControls: true }).trim();
  if (!id) return null;
  const upperBound = Number.isFinite(maxTimestampMs) ? maxTimestampMs : Date.now() + SYNC_MAX_FUTURE_SKEW_MS;
  const timestampMs = Number.isFinite(r.timestampMs) && r.timestampMs >= cutoff && r.timestampMs <= upperBound
    ? r.timestampMs
    : null;
  if (timestampMs === null) return null;

  const rawRetryErrors = !privacyMode && Array.isArray(r.retryErrors) ? r.retryErrors : [];
  const retryErrors = [];
  for (const item of rawRetryErrors) {
    if (typeof item !== 'string') continue;
    retryErrors.push(clampString(item, 256));
    if (retryErrors.length >= 8) break;
  }

  const rawCacheHit = Number.isFinite(r.cacheHitPercent) && r.cacheHitPercent >= 0 && r.cacheHitPercent <= 100
    ? Number(r.cacheHitPercent.toFixed(1))
    : null;
  const rawKind = typeof r.kind === 'string' ? r.kind.trim() : '';
  const kind = VALID_KINDS.has(rawKind) ? rawKind : undefined;

  const source = normalizeUsageSource(r.source);
  const accountEmail = normalizeEmail(r.accountEmail);
  const unattributedExternal = !accountEmail && (r.unattributedExternal === true || isExternalAcpSource(source));
  const acpLabel = !privacyMode && source === 'acp' ? clampString(r.acpLabel, 64, { stripControls: true }).trim() : '';

  const responseModel = clampString(r.responseModel, 128, { stripControls: true }).trim();
  const responseModelFull = clampString(r.responseModelFull, 192, { stripControls: true }).trim();
  const serviceTier = clampString(r.serviceTier, 64, { stripControls: true }).trim();
  const apiProvider = Number.isInteger(r.apiProvider) && r.apiProvider > 0 && r.apiProvider <= 1000 && r.apiProvider !== 24 ? r.apiProvider : null;
  const modelEnum = Number.isInteger(r.modelEnum) && r.modelEnum > 0 && r.modelEnum <= 100000 ? r.modelEnum : null;

  return {
    id,
    source,
    conversationId: clampString(r.conversationId, 160, { stripControls: true }).trim(),
    projectName: privacyMode ? '' : clampString(r.projectName, 128, { stripControls: true }).trim(),
    projectPath: privacyMode ? '' : clampString(r.projectPath, 260, { stripControls: true }).trim(),
    stepIndex: Number.isInteger(r.stepIndex) && r.stepIndex >= 0 ? r.stepIndex : null,
    timestampMs,
    model: clampString(r.model, 128, { stripControls: true }).trim(),
    ...(responseModel ? { responseModel } : {}),
    ...(responseModelFull ? { responseModelFull } : {}),
    ...(apiProvider ? { apiProvider } : {}),
    ...(serviceTier ? { serviceTier } : {}),
    ...(modelEnum ? { modelEnum } : {}),
    role: clampString(r.role, 32, { stripControls: true }).trim(),
    ...(kind ? { kind } : {}),
    inputTokens: finiteNonNeg(r.inputTokens, 0),
    cacheReadTokens: finiteNonNeg(r.cacheReadTokens, 0),
    outputTokens: finiteNonNeg(r.outputTokens, 0),
    cacheHitPercent: rawCacheHit,
    thinkingTokens: finiteNonNeg(r.thinkingTokens, 0),
    responseTokens: finiteNonNeg(r.responseTokens, 0),
    ttftMs: nullableFiniteNonNeg(r.ttftMs),
    streamingMs: nullableFiniteNonNeg(r.streamingMs),
    durationMs: nullableFiniteNonNeg(r.durationMs),
    tpsDurationMs: nullableFiniteNonNeg(r.tpsDurationMs),
    tps: nullableFiniteNonNeg(r.tps),
    wholeTps: nullableFiniteNonNeg(r.wholeTps),
    tpsMode: r.tpsMode === 'stream' || r.tpsMode === 'whole' ? r.tpsMode : null,
    error: privacyMode ? '' : clampString(r.error, 512),
    status: VALID_STATUSES.has(r.status) ? r.status : 'recorded',
    retries: Number.isInteger(r.retries) && r.retries >= 0 ? Math.min(r.retries, 1000) : 0,
    retryErrors,
    accountEmail,
    ...(unattributedExternal ? { unattributedExternal: true } : {}),
    ...(acpLabel ? { acpLabel } : {}),
    deviceId: clampString(deviceId, 128, { stripControls: true }),
    deviceName: sanitizeDeviceName(deviceName, deviceId),
    isRemotePeer: true
  };
}

export function preparePeerRequests(requests = [], { deviceId, deviceName, resolveEmail = null, emailAt, fallbackEmail = '', privacyMode = false, now = Date.now() } = {}) {
  const cutoff = now - SYNC_RETENTION_MS;
  const maxTimestampMs = now + SYNC_MAX_FUTURE_SKEW_MS;
  const fallback = normalizeEmail(fallbackEmail);
  const out = [];
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r || typeof r.id !== 'string' || !r.id) continue;
    if (!Number.isFinite(r.timestampMs) || r.timestampMs < cutoff || r.timestampMs > maxTimestampMs) continue;
    const source = normalizeUsageSource(r.source);
    const explicitEmail = normalizeEmail(r.accountEmail);
    const isUnattributedExternal = !explicitEmail && (r.unattributedExternal === true || isExternalAcpSource(source));
    const acpLabel = !privacyMode && source === 'acp' ? clampString(r.acpLabel, 64, { stripControls: true }).trim() : '';
    const resolvedEmail = explicitEmail
      || (isUnattributedExternal ? '' : (
        (typeof resolveEmail === 'function' ? normalizeEmail(resolveEmail(r)) : '')
        || (typeof emailAt === 'function' ? normalizeEmail(emailAt(r.timestampMs)) : '')
        || fallback
      ));
    const rawConvId = typeof r.conversationId === 'string' ? r.conversationId : '';
    const conversationId = privacyMode
      ? (rawConvId ? `anon-${sha256Hex(`conv:${rawConvId}`).slice(0, 16)}` : '')
      : clampString(rawConvId, 160, { stripControls: true }).trim();
    const rawKind = typeof r.kind === 'string' ? r.kind.trim() : '';
    const kind = VALID_KINDS.has(rawKind) ? rawKind : undefined;
    const responseModel = clampString(r.responseModel, 128, { stripControls: true }).trim();
    const responseModelFull = clampString(r.responseModelFull, 192, { stripControls: true }).trim();
    const serviceTier = clampString(r.serviceTier, 64, { stripControls: true }).trim();
    const apiProvider = Number.isInteger(r.apiProvider) && r.apiProvider > 0 && r.apiProvider <= 1000 && r.apiProvider !== 24 ? r.apiProvider : null;
    const modelEnum = Number.isInteger(r.modelEnum) && r.modelEnum > 0 && r.modelEnum <= 100000 ? r.modelEnum : null;
    out.push({
      id: clampString(r.id, 160, { stripControls: true }).trim(),
      source,
      conversationId,
      projectName: privacyMode ? '' : clampString(r.projectName, 128, { stripControls: true }).trim(),
      projectPath: privacyMode ? '' : clampString(r.projectPath, 260, { stripControls: true }).trim(),
      stepIndex: Number.isInteger(r.stepIndex) && r.stepIndex >= 0 ? r.stepIndex : null,
      timestampMs: r.timestampMs,
      model: clampString(r.model, 128, { stripControls: true }).trim(),
      ...(responseModel ? { responseModel } : {}),
      ...(responseModelFull ? { responseModelFull } : {}),
      ...(apiProvider ? { apiProvider } : {}),
      ...(serviceTier ? { serviceTier } : {}),
      ...(modelEnum ? { modelEnum } : {}),
      role: clampString(r.role, 32, { stripControls: true }).trim(),
      ...(kind ? { kind } : {}),
      inputTokens: finiteNonNeg(r.inputTokens, 0),
      cacheReadTokens: finiteNonNeg(r.cacheReadTokens, 0),
      outputTokens: finiteNonNeg(r.outputTokens, 0),
      cacheHitPercent: Number.isFinite(r.cacheHitPercent) ? r.cacheHitPercent : null,
      thinkingTokens: finiteNonNeg(r.thinkingTokens, 0),
      responseTokens: finiteNonNeg(r.responseTokens, 0),
      ttftMs: nullableFiniteNonNeg(r.ttftMs),
      streamingMs: nullableFiniteNonNeg(r.streamingMs),
      durationMs: nullableFiniteNonNeg(r.durationMs),
      tpsDurationMs: nullableFiniteNonNeg(r.tpsDurationMs),
      tps: nullableFiniteNonNeg(r.tps),
      wholeTps: nullableFiniteNonNeg(r.wholeTps),
      tpsMode: r.tpsMode === 'stream' || r.tpsMode === 'whole' ? r.tpsMode : null,
      error: privacyMode ? '' : clampString(r.error, 512),
      status: VALID_STATUSES.has(r.status) ? r.status : 'recorded',
      retries: Number.isInteger(r.retries) && r.retries >= 0 ? Math.min(r.retries, 1000) : 0,
      retryErrors: privacyMode ? [] : (Array.isArray(r.retryErrors) ? r.retryErrors.filter(e => typeof e === 'string').slice(0, 8).map(e => clampString(e, 256)) : []),
      accountEmail: resolvedEmail,
      ...(isUnattributedExternal ? { unattributedExternal: true } : {}),
      ...(acpLabel ? { acpLabel } : {}),
      deviceId,
      deviceName
    });
  }
  return out.sort((a, b) => b.timestampMs - a.timestampMs).slice(0, SYNC_MAX_REQUESTS);
}

export function buildPeerSnapshot({ deviceId, deviceName, kind = 'device', privacyMode = false, requests = [], now = Date.now() }) {
  const cleanRequests = Array.isArray(requests) ? requests : [];
  const contentSig = sha256Hex(JSON.stringify({
    format: SYNC_FORMAT,
    schemaVersion: SYNC_SCHEMA_VERSION,
    kind,
    deviceId,
    deviceName,
    privacyMode: Boolean(privacyMode),
    requests: cleanRequests
  }));
  return {
    format: SYNC_FORMAT,
    schemaVersion: SYNC_SCHEMA_VERSION,
    kind,
    deviceId,
    deviceName,
    privacyMode: Boolean(privacyMode),
    updatedAtMs: now,
    contentSig,
    requests: cleanRequests
  };
}

export function writePeerSnapshot(targetDir, fileName, snapshot, { allowRootLinkPath = '' } = {}) {
  if (!targetDir || !PEER_FILE_RE.test(fileName)) throw new Error('Invalid sync snapshot path');
  assertNoSymlinkAncestors(targetDir, { allowRootLinkPath });
  mkdirSync(targetDir, { recursive: true });
  const dirStat = safeLstat(targetDir);
  if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) {
    throw new Error('Sync target directory cannot be a symbolic link');
  }
  const filePath = join(targetDir, fileName);
  const existingStat = safeLstat(filePath);
  if (existingStat) {
    if (existingStat.isSymbolicLink() || !existingStat.isFile()) {
      throw new Error('Sync snapshot target is not a regular file');
    }
    try {
      const existing = JSON.parse(readFileSync(filePath, 'utf8'));
      if (existing?.contentSig && existing.contentSig === snapshot.contentSig) {
        return { written: false, path: filePath, contentSig: snapshot.contentSig };
      }
    } catch { /* Overwrite unreadable or outdated snapshot. */ }
  }

  try {
    atomicWriteJson(filePath, snapshot, { pretty: false, mode: 0o600 });
  } catch (error) {
    if (!['EPERM', 'EXDEV', 'EACCES'].includes(error?.code)) throw error;
    if (safeLstat(filePath)?.isSymbolicLink()) throw new Error('Sync snapshot target cannot be a symbolic link');
    writeFileSync(filePath, JSON.stringify(snapshot) + '\n', { mode: 0o600 });
  }
  return { written: true, path: filePath, contentSig: snapshot.contentSig };
}

export async function writePeerSnapshotAsync(targetDir, fileName, snapshot, { allowRootLinkPath = '', canPublish = () => true, knownStale = false } = {}) {
  if (!targetDir || !PEER_FILE_RE.test(fileName)) throw new Error('Invalid sync snapshot path');
  await assertNoSymlinkAncestorsAsync(targetDir, { allowRootLinkPath });
  await mkdir(targetDir, { recursive: true });
  const dirStat = await safeLstatAsync(targetDir);
  if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) {
    throw new Error('Sync target directory cannot be a symbolic link');
  }
  const filePath = join(targetDir, fileName);
  const existingStat = await safeLstatAsync(filePath);
  if (existingStat) {
    if (existingStat.isSymbolicLink() || !existingStat.isFile()) {
      throw new Error('Sync snapshot target is not a regular file');
    }
    // Reading the whole file back only helps when this process has not written it yet.
    if (!knownStale) try {
      const existing = JSON.parse(await readFile(filePath, 'utf8'));
      if (existing?.contentSig && existing.contentSig === snapshot.contentSig) {
        return { written: false, path: filePath, contentSig: snapshot.contentSig, bytes: existingStat.size };
      }
    } catch { /* Overwrite unreadable or outdated snapshot. */ }
  }

  if (!canPublish()) return { written: false, skipped: true };
  const serialized = JSON.stringify(snapshot) + '\n';
  const tempPath = join(targetDir, `.${fileName}.${process.pid}.${randomUUID()}.tmp`);
  let renamed = false;
  try {
    await writeFile(tempPath, serialized, { flag: 'wx', mode: 0o600 });
    const maxAttempts = process.platform === 'win32' ? 4 : 1;
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Settings can change while staging the snapshot or waiting to retry a rename.
      if (!canPublish()) return { written: false, skipped: true };
      try {
        await rename(tempPath, filePath);
        renamed = true;
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        if (attempt < maxAttempts && RETRYABLE_RENAME_CODES.has(error?.code)) {
          await new Promise(resolveDelay => setTimeout(resolveDelay, 15 * attempt));
          continue;
        }
        break;
      }
    }
    if (!renamed && lastError) {
      if (!['EPERM', 'EXDEV', 'EACCES'].includes(lastError?.code)) throw lastError;
      if ((await safeLstatAsync(filePath))?.isSymbolicLink()) throw new Error('Sync snapshot target cannot be a symbolic link');
      if (!canPublish()) return { written: false, skipped: true };
      await writeFile(filePath, serialized, { mode: 0o600 });
    }
    return { written: true, path: filePath, contentSig: snapshot.contentSig, bytes: Buffer.byteLength(serialized) };
  } finally {
    if (!renamed) {
      try { await rm(tempPath, { force: true }); } catch {}
    }
  }
}

function parsePeerPayload(payload, fallbackMtimeMs, { excludeDeviceIds, cutoff, maxTimestampMs }) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    payload.format !== SYNC_FORMAT ||
    payload.schemaVersion !== SYNC_SCHEMA_VERSION ||
    typeof payload.deviceId !== 'string' ||
    !DEVICE_ID_RE.test(payload.deviceId) ||
    !Array.isArray(payload.requests)
  ) {
    return null;
  }
  if (excludeDeviceIds.has(payload.deviceId)) return null;
  const rawUpdatedAt = Number.isFinite(payload.updatedAtMs) ? payload.updatedAtMs : fallbackMtimeMs;
  const updatedAtMs = Number.isFinite(maxTimestampMs) ? Math.min(rawUpdatedAt, maxTimestampMs) : rawUpdatedAt;
  const peerName = sanitizeDeviceName(payload.deviceName, payload.deviceId);
  const peerKind = payload.kind === 'ssh' ? 'ssh' : 'device';
  const peerPrivacy = Boolean(payload.privacyMode);
  const validRequests = [];
  for (const r of payload.requests) {
    const clean = sanitizePeerRequest(r, { deviceId: payload.deviceId, deviceName: peerName, cutoff, maxTimestampMs, privacyMode: peerPrivacy });
    if (!clean) continue;
    validRequests.push(clean);
    if (validRequests.length >= SYNC_MAX_REQUESTS) break;
  }
  return {
    deviceId: payload.deviceId,
    deviceName: peerName,
    kind: peerKind,
    isLocal: false,
    privacyMode: Boolean(payload.privacyMode),
    updatedAtMs,
    requestCount: validRequests.length,
    requests: validRequests
  };
}

function buildPeerSummaryResult(byDevice) {
  const peers = [];
  const requests = [];
  const sortedPeers = [...byDevice.values()].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0) || a.deviceName.localeCompare(b.deviceName));
  for (const peer of sortedPeers) {
    peers.push({
      deviceId: peer.deviceId,
      deviceName: peer.deviceName,
      kind: peer.kind,
      isLocal: false,
      privacyMode: peer.privacyMode,
      updatedAtMs: peer.updatedAtMs,
      requestCount: peer.requestCount
    });
    requests.push(...peer.requests);
  }
  return { peers, requests };
}

function selectPeerUsage(peerResult, includeCli, includeT3Acp = false, includeOrcaAcp = false, includeExternalAcp = false, hasExtraAcpDirs = false) {
  const allowT3 = includeT3Acp || includeExternalAcp;
  const allowOrca = includeOrcaAcp || includeExternalAcp;
  const allowAcp = includeExternalAcp || hasExtraAcpDirs;
  if (includeCli && allowT3 && allowOrca && allowAcp) return peerResult;
  const counts = new Map();
  const requests = peerResult.requests.filter(request => {
    if (!includeCli && request.source === 'cli') return false;
    if (!allowT3 && request.source === 't3') return false;
    if (!allowOrca && request.source === 'orca') return false;
    if (!allowAcp && request.source === 'acp') return false;
    counts.set(request.deviceId, (counts.get(request.deviceId) || 0) + 1);
    return true;
  });
  const peers = peerResult.peers.map(peer => ({ ...peer, requestCount: counts.get(peer.deviceId) || 0 }));
  return { peers, requests };
}

function rememberPeer(fileCache, activeFiles, filePath, stamp, peer) {
  if (!fileCache || !peer) return;
  activeFiles.add(filePath);
  fileCache.delete(filePath);
  if (fileCache.size >= SYNC_MAX_CACHED_PEER_FILES) fileCache.delete(fileCache.keys().next().value);
  fileCache.set(filePath, { stamp, peer });
}

function prunePeerFileCache(fileCache, activeFiles) {
  if (!fileCache) return;
  for (const filePath of fileCache.keys()) {
    if (!activeFiles.has(filePath)) fileCache.delete(filePath);
  }
}

export function readPeerSnapshots(dirs = [], { excludeDeviceIds = new Set(), fileCache = null, now = Date.now(), maxFilesPerDir = SYNC_MAX_PEER_FILES } = {}) {
  const cutoff = now - SYNC_RETENTION_MS;
  const maxTimestampMs = now + SYNC_MAX_FUTURE_SKEW_MS;
  const seenDirs = new Set();
  const byDevice = new Map();
  const activeFiles = new Set();

  for (const rawDir of Array.isArray(dirs) ? dirs : []) {
    if (typeof rawDir !== 'string' || !rawDir.trim()) continue;
    const dir = WIN_UNC_RE.test(rawDir.trim()) ? rawDir.trim().replace(/[\\/]+$/, '') : resolve(rawDir.trim());
    const dirKey = process.platform === 'win32' ? dir.toLowerCase() : dir;
    if (seenDirs.has(dirKey)) continue;
    seenDirs.add(dirKey);

    let entries;
    try {
      const dirStat = safeLstat(dir);
      if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) continue;
      entries = readdirSync(dir);
    } catch {
      continue;
    }

    let fileCount = 0;
    for (const fileName of entries) {
      if (!PEER_FILE_RE.test(fileName)) continue;
      if (++fileCount > maxFilesPerDir) break;
      const filePath = join(dir, fileName);
      try {
        const st = safeLstat(filePath);
        if (!st || !st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > SYNC_MAX_FILE_BYTES) continue;
        const stamp = `${st.mtimeMs}:${st.size}`;
        let peer = null;
        const cached = fileCache?.get(filePath);
        if (cached && cached.stamp === stamp) {
          peer = cached.peer;
        } else {
          const payload = JSON.parse(readFileSync(filePath, 'utf8'));
          peer = parsePeerPayload(payload, st.mtimeMs, { excludeDeviceIds, cutoff, maxTimestampMs });
        }
        rememberPeer(fileCache, activeFiles, filePath, stamp, peer);
        if (!peer || excludeDeviceIds.has(peer.deviceId)) continue;
        const existing = byDevice.get(peer.deviceId);
        if (existing && existing.updatedAtMs >= peer.updatedAtMs) continue;
        byDevice.set(peer.deviceId, peer);
      } catch { /* Ignore unreadable or malformed peer snapshot files. */ }
    }
  }

  prunePeerFileCache(fileCache, activeFiles);
  return buildPeerSummaryResult(byDevice);
}

export async function readPeerSnapshotsAsync(dirs = [], { excludeDeviceIds = new Set(), fileCache = null, now = Date.now(), maxFilesPerDir = SYNC_MAX_PEER_FILES, filterEntries } = {}) {
  const cutoff = now - SYNC_RETENTION_MS;
  const maxTimestampMs = now + SYNC_MAX_FUTURE_SKEW_MS;
  const seenDirs = new Set();
  const byDevice = new Map();
  const activeFiles = new Set();

  for (const rawDir of Array.isArray(dirs) ? dirs : []) {
    if (typeof rawDir !== 'string' || !rawDir.trim()) continue;
    const dir = WIN_UNC_RE.test(rawDir.trim()) ? rawDir.trim().replace(/[\\/]+$/, '') : resolve(rawDir.trim());
    const dirKey = process.platform === 'win32' ? dir.toLowerCase() : dir;
    if (seenDirs.has(dirKey)) continue;
    seenDirs.add(dirKey);

    let entries;
    try {
      const dirStat = await safeLstatAsync(dir);
      if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) continue;
      entries = await readdir(dir);
      if (filterEntries) entries = await filterEntries(dirKey, entries);
    } catch {
      continue;
    }

    let fileCount = 0;
    for (const fileName of entries) {
      if (!PEER_FILE_RE.test(fileName)) continue;
      // This device's own upload is never a peer, so do not download it again after every write.
      if (fileName.startsWith('device-') && excludeDeviceIds.has(fileName.slice('device-'.length, -'.json'.length))) continue;
      if (++fileCount > maxFilesPerDir) break;
      const filePath = join(dir, fileName);
      try {
        const st = await safeLstatAsync(filePath);
        if (!st || !st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > SYNC_MAX_FILE_BYTES) continue;
        const stamp = `${st.mtimeMs}:${st.size}`;
        let peer = null;
        const cached = fileCache?.get(filePath);
        if (cached && cached.stamp === stamp) {
          peer = cached.peer;
        } else {
          const payload = JSON.parse(await readFile(filePath, 'utf8'));
          peer = parsePeerPayload(payload, st.mtimeMs, { excludeDeviceIds, cutoff, maxTimestampMs });
        }
        rememberPeer(fileCache, activeFiles, filePath, stamp, peer);
        if (!peer || excludeDeviceIds.has(peer.deviceId)) continue;
        const existing = byDevice.get(peer.deviceId);
        if (existing && existing.updatedAtMs >= peer.updatedAtMs) continue;
        byDevice.set(peer.deviceId, peer);
      } catch { /* Ignore unreadable or malformed peer snapshot files. */ }
    }
  }

  prunePeerFileCache(fileCache, activeFiles);
  return buildPeerSummaryResult(byDevice);
}

export function summarizeDaysAndErrors(requests) {
  const days = new Map();
  for (const r of requests) {
    if (!r.timestampMs) continue;
    const date = new Date(r.timestampMs);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const bucket = days.get(key) || { date: key, tokens: 0, requests: 0 };
    bucket.tokens += (r.inputTokens || 0) + (r.cacheReadTokens || 0) + (r.outputTokens || 0);
    bucket.requests += 1;
    days.set(key, bucket);
  }
  const errors = requests.flatMap(r => {
    const primary = r.error && String(r.error).trim() ? [r] : [];
    const retries = requestRetryErrors(r)
      .map((error, index) => ({ ...r, id: `${r.id}:retry:${index}`, status: 'error', error }));
    return [...primary, ...retries];
  });
  return {
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    errors
  };
}

function sshPeerSlug(host) {
  return String(host || 'ssh')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'host';
}

function sshSnapshotDeviceId(host, connection) {
  const identity = connection?.configFile ? sshConnectionKey(connection) : host;
  return `ssh-${sshPeerSlug(host)}-${sha256Hex(identity).slice(0, 8)}`;
}

export function buildAgentSyncPrompt({ syncDir = '', sshHosts = [], privacyMode = false } = {}) {
  const cleanDir = typeof syncDir === 'string' ? syncDir.trim() : '';
  const cleanHosts = Array.isArray(sshHosts) ? sshHosts.filter(Boolean) : parseSyncSshHosts(String(sshHosts || ''));
  const parts = [
    'Configure Agy Powertools multi-device usage sync on this machine.',
    'First read ~/.gemini/config/plugins/agy-powertools/docs/SYNC_AGENT.md (or docs/SYNC_AGENT.md in the repo).',
    'Then run ~/.gemini/config/plugins/agy-powertools/scripts/sync.mjs init --enable'
  ];
  if (cleanDir) parts.push(`--dir "${cleanDir}"`);
  if (cleanHosts.length) parts.push(`--ssh "${cleanHosts.join(', ')}"`);
  if (privacyMode) parts.push('--privacy on');
  parts.push('using local Node.js (>= 22.13) or Antigravity agy-node.');
  if (!cleanDir) parts.push('Ask me for the shared sync folder path (OneDrive, Syncthing, or NAS SMB share) if needed.');
  parts.push('Keep all other plugins, accounts, and chats intact, verify with sync.mjs status --json, and show me the detected devices.');
  return parts.join(' ');
}

export function formatSyncWriteError(err, dir = '') {
  const code = err?.code;
  const label = dir || 'syncDir';
  if (code === 'EPERM' || code === 'EACCES' || code === 'EROFS') {
    return `Sync folder is read-only (peer reading still active): ${label}`;
  }
  if (code === 'ENOENT' || code === 'ENOTFOUND' || code === 'EHOSTUNREACH' || code === 'ETIMEDOUT' || code === 'ENETUNREACH') {
    return `Sync folder unavailable (offline or unmounted): ${label}`;
  }
  return err?.message || String(err);
}

export function createUsageSyncCoordinator({
  dataDir,
  appDataDirGetter,
  settingsGetter,
  quotaTracker,
  remoteBridge,
  sshAccountStore = null,
  env = process.env,
  hostnameFn = hostname,
  home = homedir(),
  userDataDir = antigravityUserDataDir({ env, home }),
  discoverSshHosts = discoverKnownSshHosts,
  folderSyncCooldownMs = FOLDER_SYNC_COOLDOWN_MS,
  sqliteOnly = false
} = {}) {
  const resolvedDataDir = resolve(dataDir);
  const localPeersDir = join(resolvedDataDir, 'sync-peers');
  let lazySshAccountStore = sshAccountStore;
  const getSshAccountStore = () => {
    if (!lazySshAccountStore) lazySshAccountStore = createSshAccountStore(resolvedDataDir);
    return lazySshAccountStore;
  };
  let allowDataDirRootLinkChecked = false;
  let allowDataDirRootLink = '';
  const getAllowDataDirRootLink = () => {
    if (!allowDataDirRootLinkChecked) {
      allowDataDirRootLinkChecked = true;
      const geminiRoot = resolve(resolvedDataDir, '..', '..');
      allowDataDirRootLink = process.platform === 'win32' && safeLstat(geminiRoot)?.isSymbolicLink() ? geminiRoot : '';
    }
    return allowDataDirRootLink;
  };
  let peerFileCache = new Map();
  let mergedUsage;
  let mergedUsageIdleTimer = null;
  const MERGED_USAGE_IDLE_MS = 60_000;
  const scheduleMergedUsageIdleEvict = () => {
    if (mergedUsageIdleTimer) clearTimeout(mergedUsageIdleTimer);
    mergedUsageIdleTimer = setTimeout(() => {
      mergedUsageIdleTimer = null;
      mergedUsage = null;
    }, MERGED_USAGE_IDLE_MS);
    mergedUsageIdleTimer.unref?.();
  };
  const mergeUsageRequests = (localRequests, peerResult, activeCtx, { allowAttr, activeEmail, sinceMs = 0 }) => {
    const annotatedLocal = localRequests.map(r => {
      const explicitEmail = normalizeEmail(r.accountEmail);
      const isUnattributedExternal = !explicitEmail && (r.unattributedExternal === true || isExternalAcpSource(r.source));
      return {
        ...r,
        accountEmail: explicitEmail || (isUnattributedExternal ? '' : normalizeEmail(quotaTracker?.emailAt?.(r.timestampMs))),
        deviceId: activeCtx.identity.deviceId,
        deviceName: activeCtx.identity.deviceName,
        isRemotePeer: false
      };
    });
    const sshDeviceIds = new Set(peerResult.peers.filter(peer => peer.kind === 'ssh').map(peer => peer.deviceId));
    const byId = new Map();
    for (const r of annotatedLocal) byId.set(r.id, r);
    for (const r of peerResult.requests) {
      if ((sinceMs > 0 && (r.timestampMs || 0) < sinceMs) || byId.has(r.id)) continue;
      let email = normalizeEmail(r.accountEmail);
      if (!email && !r.unattributedExternal && !isExternalAcpSource(r.source) && allowAttr && !sshDeviceIds.has(r.deviceId)) {
        email = normalizeEmail(quotaTracker?.emailAt?.(r.timestampMs)) || normalizeEmail(activeEmail);
      }
      byId.set(r.id, { ...r, accountEmail: email, ...(sshDeviceIds.has(r.deviceId) ? { isSshPeer: true } : {}) });
    }
    const requests = [...byId.values()].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    const { days, errors } = summarizeDaysAndErrors(requests);
    return { annotatedLocal, requests, days, errors };
  };
  let cachedPeerResult = { peers: [], requests: [] };
  let lastSyncedAtMs = 0;
  let lastFolderSyncAtMs = 0;
  let lastSshSyncAtMs = 0;
  let lastError = '';
  let lastExportedKey = '';
  let lastExportedSig = '';
  let lastExportedBytes = 0;
  let localExportQueue = Promise.resolve();
  let sshSyncJob = null;
  let folderSyncJob = null;
  let peerRefreshJob = null;
  let syncConfigKey;
  let peerSourceKey;
  let syncConfigVersion = 0;

  const readSyncSettings = () => {
    const curSettings = typeof settingsGetter === 'function' ? (settingsGetter() || {}) : {};
    const sourceKey = JSON.stringify([
      Boolean(curSettings.syncEnabled), Boolean(curSettings.syncPrivacyMode),
      curSettings.syncDir || '', curSettings.syncSshHosts || '', curSettings.syncDeviceName || ''
    ]);
    const extraAcpDirs = Array.isArray(curSettings.extraAcpDirs) ? curSettings.extraAcpDirs : [];
    const disabledAcpSourceIds = Array.isArray(curSettings.disabledAcpSourceIds) ? curSettings.disabledAcpSourceIds : [];
    const key = JSON.stringify([
      sourceKey,
      curSettings.includeCliUsage !== false,
      curSettings.includeT3Acp === true,
      curSettings.includeOrcaAcp === true,
      curSettings.includeExternalAcp === true,
      extraAcpDirs,
      disabledAcpSourceIds
    ]);
    if (key !== syncConfigKey) {
      syncConfigKey = key;
      syncConfigVersion += 1;
      if (sourceKey !== peerSourceKey) {
        peerSourceKey = sourceKey;
        // An in-flight scan retains its old map and cannot repopulate the new one.
        peerFileCache = new Map();
        cachedPeerResult = { peers: [], requests: [] };
      }
      lastFolderSyncAtMs = 0;
      lastSshSyncAtMs = 0;
    }
    return curSettings;
  };

  const isCurrent = ctx => {
    const curSettings = readSyncSettings();
    return Boolean(curSettings.syncEnabled) && ctx.version === syncConfigVersion;
  };

  const currentContext = ({ createIdentity = true, curSettings = readSyncSettings() } = {}) => {
    const version = syncConfigVersion;
    const enabled = Boolean(curSettings.syncEnabled);
    const identity = ensureDeviceIdentity(resolvedDataDir, {
      deviceName: curSettings.syncDeviceName || '',
      env,
      hostnameFn,
      create: createIdentity && enabled
    });
    const resolvedSyncDir = resolveSyncDir(curSettings.syncDir || '', { home, env });
    const sshHosts = parseSyncSshHosts(curSettings.syncSshHosts || '');
    return {
      version,
      peerFileCache,
      curSettings,
      identity,
      resolvedSyncDir,
      sshHosts,
      enabled,
      includeCli: curSettings.includeCliUsage !== false,
      includeT3Acp: curSettings.includeT3Acp === true,
      includeOrcaAcp: curSettings.includeOrcaAcp === true,
      includeExternalAcp: curSettings.includeExternalAcp === true,
      extraAcpDirs: Array.isArray(curSettings.extraAcpDirs) ? curSettings.extraAcpDirs : [],
      disabledAcpSourceIds: Array.isArray(curSettings.disabledAcpSourceIds) ? curSettings.disabledAcpSourceIds : [],
      privacyMode: Boolean(curSettings.syncPrivacyMode)
    };
  };

  const readConfiguredPeers = (ctx, now = Date.now()) => {
    const localKey = process.platform === 'win32' ? localPeersDir.toLowerCase() : localPeersDir;
    const excludeDeviceIds = ctx.identity.deviceId ? new Set([ctx.identity.deviceId]) : new Set();
    return readPeerSnapshotsAsync([ctx.resolvedSyncDir, localPeersDir], {
      excludeDeviceIds,
      fileCache: ctx.peerFileCache,
      now,
      async filterEntries(dirKey, entries) {
        if (dirKey !== localKey) return entries;
        const expected = new Set();
        const unresolvedSlugs = new Set();
        for (const host of ctx.sshHosts) {
          expected.add(sshSnapshotDeviceId(host) + '.json');
          try {
            const connection = remoteBridge?.resolveConnection?.(host);
            if (connection) expected.add(sshSnapshotDeviceId(host, connection) + '.json');
            else if (!remoteBridge) unresolvedSlugs.add(sshPeerSlug(host));
          } catch {
            unresolvedSlugs.add(sshPeerSlug(host));
          }
        }
        const orphans = new Set(entries.filter(name => {
          if (!name.startsWith('ssh-') || !PEER_FILE_RE.test(name) || expected.has(name)) return false;
          const slug = /^ssh-(.+)-[a-f0-9]{8}\.json$/.exec(name)?.[1];
          return !unresolvedSlugs.has(slug);
        }));
        if (orphans.size && isCurrent(ctx)) {
          try {
            await assertNoSymlinkAncestorsAsync(localPeersDir, { allowRootLinkPath: getAllowDataDirRootLink() });
            for (const name of orphans) {
              const filePath = join(localPeersDir, name);
              try {
                if ((await safeLstatAsync(filePath))?.isFile() && isCurrent(ctx)) await rm(filePath, { force: true });
              } catch { /* A locked or missing snapshot stays excluded. */ }
            }
          } catch { /* A linked or inaccessible path stays excluded. */ }
        }
        return entries.filter(name => !orphans.has(name));
      }
    });
  };

  const prepareLocalSnapshot = ({ localRequests, ctx, fallbackEmail = '', now = Date.now(), forceWrite = false }) => {
    if (!ctx.resolvedSyncDir || !ctx.identity.deviceId) return { skipped: true };
    const prepared = preparePeerRequests(localRequests, {
      deviceId: ctx.identity.deviceId,
      deviceName: ctx.identity.deviceName,
      emailAt: ts => quotaTracker?.emailAt?.(ts) || '',
      fallbackEmail,
      privacyMode: ctx.privacyMode,
      now
    });
    const snapshot = buildPeerSnapshot({
      deviceId: ctx.identity.deviceId,
      deviceName: ctx.identity.deviceName,
      kind: 'device',
      privacyMode: ctx.privacyMode,
      requests: prepared,
      now
    });
    const fileName = `device-${ctx.identity.deviceId}.json`;
    const targetKey = `${ctx.resolvedSyncDir}::${fileName}`;
    if (!forceWrite && targetKey === lastExportedKey && snapshot.contentSig === lastExportedSig) {
      return {
        skipped: true,
        result: { written: false, path: join(ctx.resolvedSyncDir, fileName), contentSig: snapshot.contentSig, cached: true }
      };
    }
    return { skipped: false, fileName, targetKey, snapshot };
  };

  const exportLocalSnapshotAsync = ({ localRequests, ctx, fallbackEmail = '', now = Date.now(), forceWrite = false }) => {
    const canPublish = () => isCurrent(ctx);
    const pending = localExportQueue.then(async () => {
      if (!canPublish()) return { written: false, skipped: true };
      const prep = prepareLocalSnapshot({ localRequests, ctx, fallbackEmail, now, forceWrite });
      if (prep.skipped) return prep.result || { written: false, skipped: true };
      try {
        const res = await writePeerSnapshotAsync(ctx.resolvedSyncDir, prep.fileName, prep.snapshot, {
          canPublish,
          knownStale: prep.targetKey === lastExportedKey && prep.snapshot.contentSig !== lastExportedSig
        });
        if (!res.skipped) {
          lastExportedKey = prep.targetKey;
          lastExportedSig = prep.snapshot.contentSig;
          if (Number.isFinite(res.bytes)) lastExportedBytes = res.bytes;
        }
        return res;
      } catch (err) {
        lastExportedKey = '';
        lastExportedSig = '';
        throw err;
      }
    });
    localExportQueue = pending.catch(() => {});
    return pending;
  };

  const collectSshPeers = async ({ ctx, forceDashboard = true } = {}) => {
    if (!ctx.sshHosts.length || !remoteBridge || typeof remoteBridge.dashboard !== 'function') {
      return { collected: [], errors: [] };
    }
    if (sshSyncJob?.version === ctx.version) return sshSyncJob.promise;
    const previous = sshSyncJob?.promise;
    const canPublish = () => isCurrent(ctx);
    const promise = (async () => {
      if (previous) await previous.catch(() => {});
      const collected = [];
      const errors = [];
      for (const host of ctx.sshHosts) {
        try {
          if (!canPublish()) break;
          const connection = remoteBridge.resolveConnection?.(host) ?? host;
          const remoteDash = await remoteBridge.dashboard(connection, {
            force: forceDashboard,
            includeCli: ctx.includeCli,
            ...(ctx.includeT3Acp ? { includeT3Acp: true } : {}),
            ...(ctx.includeOrcaAcp ? { includeOrcaAcp: true } : {}),
            ...(ctx.includeExternalAcp ? { includeExternalAcp: true } : {}),
            ...(ctx.extraAcpDirs.length ? { extraAcpDirs: ctx.extraAcpDirs } : {}),
            ...(ctx.disabledAcpSourceIds.length ? { disabledAcpSourceIds: ctx.disabledAcpSourceIds } : {})
          });
          if (!canPublish()) break;
          const deviceId = sshSnapshotDeviceId(host, connection);
          const deviceName = sanitizeDeviceName(host, deviceId);
          const now = Date.now();
          const sshAccounts = getSshAccountStore();
          const remoteAccount = remoteDash?.remoteAccount || null;
          const remoteAccountTimeline = Array.isArray(remoteDash?.remoteAccountTimeline) ? remoteDash.remoteAccountTimeline : null;
          const allowT3 = ctx.includeT3Acp || ctx.includeExternalAcp;
          const allowOrca = ctx.includeOrcaAcp || ctx.includeExternalAcp;
          const allowAcp = ctx.includeExternalAcp || ctx.extraAcpDirs.length > 0;
          const remoteRequests = Array.isArray(remoteDash?.requests)
            ? remoteDash.requests.filter(request =>
                (ctx.includeCli || request?.source !== 'cli') &&
                (allowT3 || request?.source !== 't3') &&
                (allowOrca || request?.source !== 'orca') &&
                (allowAcp || request?.source !== 'acp')
              )
            : [];
          sshAccounts.observe(connection, {
            remoteAccount,
            remoteAccountTimeline,
            requests: remoteRequests,
            now
          });
          const remoteActiveEmail = sshAccounts.activeEmail(connection);
          const prepared = preparePeerRequests(remoteRequests, {
            deviceId,
            deviceName,
            resolveEmail: req => sshAccounts.resolveRequestEmail(connection, req),
            privacyMode: ctx.privacyMode,
            now
          });
          const snapshot = buildPeerSnapshot({
            deviceId,
            deviceName,
            kind: 'ssh',
            privacyMode: ctx.privacyMode,
            requests: prepared,
            now
          });
          const fileName = `${deviceId}.json`;
          await writePeerSnapshotAsync(localPeersDir, fileName, snapshot, { allowRootLinkPath: getAllowDataDirRootLink(), canPublish });
          if (!canPublish()) break;
          if (ctx.resolvedSyncDir) {
            await writePeerSnapshotAsync(ctx.resolvedSyncDir, fileName, snapshot, { canPublish });
            if (!canPublish()) break;
          }
          collected.push({
            host,
            deviceId,
            deviceName,
            requestCount: prepared.length,
            ...(remoteActiveEmail ? { accountEmail: remoteActiveEmail } : {})
          });
        } catch (err) {
          errors.push(`${host}: ${err?.message || String(err)}`);
        }
      }
      if (canPublish()) {
        lastSshSyncAtMs = Date.now();
        if (errors.length) lastError = errors.join('; ');
        else if (collected.length) lastError = '';
      }
      return { collected, errors };
    })().finally(() => {
      if (sshSyncJob?.promise === promise) sshSyncJob = null;
    });
    sshSyncJob = { version: ctx.version, promise };
    return promise;
  };

  const refreshFoldersAsync = ({ localRequests, ctx, fallbackEmail = '', now = Date.now() }) => {
    const promise = (async () => {
      let exported = null;
      let writeErrMsg = '';
      try {
        exported = await exportLocalSnapshotAsync({
          localRequests,
          ctx,
          fallbackEmail,
          now,
          forceWrite: false
        });
      } catch (err) {
        writeErrMsg = formatSyncWriteError(err, ctx.resolvedSyncDir);
      }
      if (!isCurrent(ctx)) return;
      const peerResult = await readConfiguredPeers(ctx);
      if (!isCurrent(ctx)) return;
      cachedPeerResult = peerResult;
      lastFolderSyncAtMs = Date.now();
      lastSyncedAtMs = lastFolderSyncAtMs;
      if (writeErrMsg) lastError = writeErrMsg;
      else if (ctx.resolvedSyncDir) lastError = '';
      return { exported, peerResult };
    })().finally(() => {
      if (folderSyncJob?.promise === promise) folderSyncJob = null;
    });
    folderSyncJob = { version: ctx.version, promise };
    return promise;
  };

  const buildStatus = (ctx, peerResult, { includeDiscoveredSsh = false } = {}) => {
    let discoveredSshHosts = [];
    if (includeDiscoveredSsh) {
      try {
        discoveredSshHosts = discoverSshHosts({ userDataDir, home });
      } catch { /* Non-fatal if SSH discovery metadata is unavailable. */ }
    }
    return {
      enabled: ctx.enabled,
      deviceId: ctx.identity.deviceId,
      deviceName: ctx.identity.deviceName,
      defaultDeviceName: ctx.identity.defaultDeviceName,
      syncDir: ctx.curSettings.syncDir || '',
      resolvedSyncDir: ctx.resolvedSyncDir,
      sshHosts: ctx.sshHosts,
      discoveredSshHosts,
      privacyMode: ctx.privacyMode,
      agentPrompt: buildAgentSyncPrompt({
        syncDir: ctx.curSettings.syncDir || '',
        sshHosts: ctx.sshHosts,
        privacyMode: ctx.privacyMode
      }),
      peers: peerResult ? peerResult.peers : [],
      lastSyncedAtMs,
      lastError,
      sshSyncing: sshSyncJob?.version === ctx.version
    };
  };

  const skippedSync = curSettings => {
    const ctx = currentContext({ createIdentity: false, curSettings });
    const status = buildStatus(ctx, null);
    status.lastError = ctx.enabled ? 'Sync settings changed during synchronization' : 'Usage sync is disabled';
    return { ok: false, skipped: true, exported: null, sshCollected: [], localRequestCount: 0, status };
  };

  return {
    identity() {
      return currentContext({ createIdentity: true }).identity;
    },

    async status({ peerReadTimeoutMs = 0 } = {}) {
      const curSettings = readSyncSettings();
      const ctx = currentContext({ createIdentity: false, curSettings });
      if (!ctx.enabled) {
        return buildStatus(ctx, { peers: [], requests: [] }, { includeDiscoveredSsh: false });
      }
      const readPromise = readConfiguredPeers(ctx).then(result => {
        if (isCurrent(ctx)) cachedPeerResult = result;
        return result;
      });
      let peerResult = cachedPeerResult;
      if (Number.isFinite(peerReadTimeoutMs) && peerReadTimeoutMs > 0) {
        readPromise.catch(() => {});
        let timer = null;
        try {
          peerResult = await Promise.race([
            readPromise,
            new Promise(resolveTimeout => {
              timer = setTimeout(() => resolveTimeout(cachedPeerResult), peerReadTimeoutMs);
              timer.unref?.();
            })
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      } else {
        peerResult = await readPromise;
      }
      if (!isCurrent(ctx)) return buildStatus(currentContext({ createIdentity: false }), null);
      return buildStatus(ctx, selectPeerUsage(peerResult, ctx.includeCli, ctx.includeT3Acp, ctx.includeOrcaAcp, ctx.includeExternalAcp, ctx.extraAcpDirs.length > 0), { includeDiscoveredSsh: true });
    },

    async refreshPeers({ peerReadTimeoutMs = 0 } = {}) {
      const curSettings = readSyncSettings();
      if (!Boolean(curSettings.syncEnabled)) return { peers: [], requests: [] };
      const ctx = currentContext({ createIdentity: false, curSettings });
      if (peerRefreshJob?.version !== ctx.version) {
        const scan = folderSyncJob?.version === ctx.version
          ? folderSyncJob.promise.then(result => result?.peerResult)
          : readConfiguredPeers(ctx);
        const promise = scan.then(result => {
          if (!isCurrent(ctx)) return { peers: [], requests: [] };
          if (result) {
            cachedPeerResult = result;
          }
          return selectPeerUsage(cachedPeerResult, ctx.includeCli, ctx.includeT3Acp, ctx.includeOrcaAcp, ctx.includeExternalAcp, ctx.extraAcpDirs.length > 0);
        }).finally(() => {
          if (peerRefreshJob?.promise === promise) peerRefreshJob = null;
        });
        peerRefreshJob = { version: ctx.version, promise };
      }
      const pending = peerRefreshJob.promise;
      if (!(peerReadTimeoutMs > 0)) return pending;
      pending.catch(() => {});
      let timer;
      try {
        return await Promise.race([
          pending,
          new Promise(resolve => {
            timer = setTimeout(() => resolve(selectPeerUsage(cachedPeerResult, ctx.includeCli, ctx.includeT3Acp, ctx.includeOrcaAcp, ctx.includeExternalAcp, ctx.extraAcpDirs.length > 0)), peerReadTimeoutMs);
          })
        ]);
      } finally {
        clearTimeout(timer);
      }
    },

    async flushPendingSync() {
      await Promise.all([folderSyncJob?.promise, peerRefreshJob?.promise, sshSyncJob?.promise]);
    },

    async syncNow({
      activeEmail = '',
      forceSsh = true,
      forceDashboard = true,
      maxAgeMs,
      fallbackEmail = '',
      multiAccount = false,
      knownAccountCount = 0
    } = {}) {
      const curSettings = readSyncSettings();
      if (!curSettings.syncEnabled) return skippedSync(curSettings);
      const ctx = currentContext({ curSettings });
      const appDataDir = typeof appDataDirGetter === 'function' ? appDataDirGetter() : '';
      const dashOpts = {
        env,
        includeCli: ctx.includeCli,
        includeT3Acp: ctx.includeT3Acp,
        includeOrcaAcp: ctx.includeOrcaAcp,
        includeExternalAcp: ctx.includeExternalAcp,
        extraAcpDirs: ctx.extraAcpDirs,
        disabledAcpSourceIds: ctx.disabledAcpSourceIds,
        maxAgeMs: Number.isFinite(maxAgeMs) ? maxAgeMs : 5000,
        refreshActive: forceDashboard === true,
        ...(sqliteOnly ? { sqliteOnly: true } : {})
      };
      const local = appDataDir ? usageDashboard(appDataDir, dashOpts) : { requests: [] };
      const now = Date.now();
      const allowAttr = !multiAccount && knownAccountCount <= 1;
      const resolvedFallbackEmail = fallbackEmail || (allowAttr ? activeEmail : '');

      let exported = null;
      const syncErrors = [];
      try {
        exported = await exportLocalSnapshotAsync({
          localRequests: local.requests,
          ctx,
          fallbackEmail: resolvedFallbackEmail,
          now,
          forceWrite: true
        });
      } catch (err) {
        syncErrors.push(formatSyncWriteError(err, ctx.resolvedSyncDir));
      }
      if (!isCurrent(ctx)) return skippedSync();

      let sshCollected = [];
      if (forceSsh && ctx.sshHosts.length > 0) {
        const sshOutcome = await collectSshPeers({
          ctx,
          forceDashboard
        });
        sshCollected = sshOutcome.collected;
        if (sshOutcome.errors.length) syncErrors.push(sshOutcome.errors.join('; '));
      }

      if (!isCurrent(ctx)) return skippedSync();
      const syncedAtMs = Date.now();
      const peerResult = await readConfiguredPeers(ctx, syncedAtMs);
      if (!isCurrent(ctx)) return skippedSync();
      lastSyncedAtMs = Date.now();
      lastFolderSyncAtMs = lastSyncedAtMs;
      lastError = syncErrors.join('; ');
      cachedPeerResult = peerResult;
      return {
        ok: syncErrors.length === 0,
        exported,
        sshCollected,
        localRequestCount: local.requests.length,
        status: buildStatus(ctx, selectPeerUsage(peerResult, ctx.includeCli, ctx.includeT3Acp, ctx.includeOrcaAcp, ctx.includeExternalAcp, ctx.extraAcpDirs.length > 0), { includeDiscoveredSsh: false })
      };
    },

    quotaRequestSource({ force = false, activeEmail = '', multiAccount = false, knownAccountCount = 0 } = {}) {
      const curSettings = readSyncSettings();
      const dashOpts = {
        env,
        includeCli: curSettings.includeCliUsage !== false,
        includeT3Acp: curSettings.includeT3Acp === true,
        includeOrcaAcp: curSettings.includeOrcaAcp === true,
        includeExternalAcp: curSettings.includeExternalAcp === true,
        extraAcpDirs: Array.isArray(curSettings.extraAcpDirs) ? curSettings.extraAcpDirs : [],
        disabledAcpSourceIds: Array.isArray(curSettings.disabledAcpSourceIds) ? curSettings.disabledAcpSourceIds : [],
        refreshActive: force === true,
        ...(sqliteOnly ? { sqliteOnly: true } : {})
      };
      const appDataDir = typeof appDataDirGetter === 'function' ? appDataDirGetter() : '';
      const syncEnabled = Boolean(curSettings.syncEnabled);
      const activeCtx = syncEnabled ? currentContext({ createIdentity: true, curSettings }) : null;
      const allowAttr = !multiAccount && knownAccountCount <= 1;
      const peerResult = syncEnabled && activeCtx
        ? selectPeerUsage(cachedPeerResult, activeCtx.includeCli, activeCtx.includeT3Acp, activeCtx.includeOrcaAcp, activeCtx.includeExternalAcp, activeCtx.extraAcpDirs.length > 0)
        : null;
      let preparedSources;
      const getOpts = () => {
        if (preparedSources === undefined) {
          preparedSources = appDataDir ? prepareQuotaStreamSources(appDataDir, dashOpts) : null;
        }
        return preparedSources ? { ...dashOpts, _preparedSources: preparedSources } : dashOpts;
      };
      return {
        hasExplicitEmails(minMs = 0) {
          if (appDataDir && hasExplicitQuotaEmail(appDataDir, getOpts(), minMs)) return true;
          if (peerResult?.requests?.length) {
            return peerResult.requests.some(r => (r.timestampMs || 0) >= minMs && Boolean(normalizeEmail(r.accountEmail)));
          }
          return false;
        },
        forEach(minMs, visitor) {
          if (typeof visitor !== 'function') return;
          const seenIds = peerResult?.requests?.length ? new Set() : null;
          if (appDataDir) {
            forEachQuotaRequest(appDataDir, getOpts(), minMs, r => {
              if (seenIds) seenIds.add(r.id);
              const explicitEmail = normalizeEmail(r.accountEmail);
              const isUnattributedExternal = !explicitEmail && (r.unattributedExternal === true || isExternalAcpSource(r.source));
              const resolvedEmail = explicitEmail || (isUnattributedExternal ? '' : normalizeEmail(quotaTracker?.emailAt?.(r.timestampMs)));
              visitor(r.accountEmail === resolvedEmail ? r : { ...r, accountEmail: resolvedEmail });
            });
          }
          if (peerResult?.requests?.length) {
            const sshDeviceIds = new Set(peerResult.peers.filter(peer => peer.kind === 'ssh').map(peer => peer.deviceId));
            for (const r of peerResult.requests) {
              if ((r.timestampMs || 0) < minMs || (seenIds && seenIds.has(r.id))) continue;
              let email = normalizeEmail(r.accountEmail);
              if (!email && !r.unattributedExternal && !isExternalAcpSource(r.source) && allowAttr && !sshDeviceIds.has(r.deviceId)) {
                email = normalizeEmail(quotaTracker?.emailAt?.(r.timestampMs)) || normalizeEmail(activeEmail);
              }
              visitor({ ...r, accountEmail: email, ...(sshDeviceIds.has(r.deviceId) ? { isSshPeer: true } : {}) });
            }
          }
        }
      };
    },

    mergedDashboard({ force = false, maxAgeMs, sinceMs = 0, activeEmail = '', multiAccount = false, knownAccountCount = 0 } = {}) {
      const windowSinceMs = Number.isFinite(sinceMs) && sinceMs > 0 ? sinceMs : 0;
      const curSettings = readSyncSettings();
      const dashOpts = {
        env,
        includeCli: curSettings.includeCliUsage !== false,
        includeT3Acp: curSettings.includeT3Acp === true,
        includeOrcaAcp: curSettings.includeOrcaAcp === true,
        includeExternalAcp: curSettings.includeExternalAcp === true,
        extraAcpDirs: Array.isArray(curSettings.extraAcpDirs) ? curSettings.extraAcpDirs : [],
        disabledAcpSourceIds: Array.isArray(curSettings.disabledAcpSourceIds) ? curSettings.disabledAcpSourceIds : [],
        maxAgeMs,
        ...(windowSinceMs > 0 ? { sinceMs: windowSinceMs } : {}),
        ...(sqliteOnly ? { sqliteOnly: true } : {}),
        refreshActive: force === true
      };
      const appDataDir = typeof appDataDirGetter === 'function' ? appDataDirGetter() : '';
      const local = appDataDir
        ? usageDashboard(appDataDir, dashOpts)
        : { requests: [], totalRequests: 0, errors: [], totalErrors: 0, days: [], updatedAtMs: Date.now() };

      if (!Boolean(curSettings.syncEnabled)) {
        return {
          ...local,
          devices: [],
          localDevice: null,
          syncStatus: null
        };
      }

      const activeCtx = currentContext({ createIdentity: true, curSettings });
      const now = Date.now();
      const allowAttr = !multiAccount && knownAccountCount <= 1;
      const localDevice = {
        deviceId: activeCtx.identity.deviceId,
        deviceName: activeCtx.identity.deviceName,
        kind: 'local',
        isLocal: true,
        requestCount: local.requests.length,
        updatedAtMs: now
      };

      const peerResult = selectPeerUsage(cachedPeerResult, activeCtx.includeCli, activeCtx.includeT3Acp, activeCtx.includeOrcaAcp, activeCtx.includeExternalAcp, activeCtx.extraAcpDirs.length > 0);
      const attribution = JSON.stringify([activeCtx.identity.deviceId, activeCtx.identity.deviceName, activeCtx.includeCli, activeCtx.includeT3Acp, activeCtx.includeOrcaAcp, activeCtx.includeExternalAcp, activeCtx.extraAcpDirs.length > 0,
        allowAttr, activeEmail, quotaTracker?.timeline?.()]);
      let annotatedLocal, requests, days, errors;
      if (windowSinceMs > 0) {
        ({ annotatedLocal, requests, days, errors } = mergeUsageRequests(local.requests, peerResult, activeCtx, {
          allowAttr, activeEmail, sinceMs: windowSinceMs
        }));
      } else {
        if (force || mergedUsage?.local !== local || mergedUsage?.peerSnapshot !== cachedPeerResult || mergedUsage?.attribution !== attribution) {
          const merged = mergeUsageRequests(local.requests, peerResult, activeCtx, { allowAttr, activeEmail });
          mergedUsage = { local, peerSnapshot: cachedPeerResult, attribution, ...merged };
        }
        scheduleMergedUsageIdleEvict();
        ({ annotatedLocal, requests, days, errors } = mergedUsage);
      }

      if (windowSinceMs === 0 && folderSyncJob?.version !== activeCtx.version && peerRefreshJob?.version !== activeCtx.version && (lastFolderSyncAtMs === 0 || now - lastFolderSyncAtMs >= folderSyncWait(lastExportedBytes, folderSyncCooldownMs))) {
        void refreshFoldersAsync({
          localRequests: annotatedLocal,
          ctx: activeCtx,
          fallbackEmail: allowAttr ? activeEmail : '',
          now
        }).catch(() => {});
      }

      if (windowSinceMs === 0 && activeCtx.sshHosts.length > 0 && (force === true || now - lastSshSyncAtMs >= SSH_SYNC_COOLDOWN_MS) && sshSyncJob?.version !== activeCtx.version) {
        void collectSshPeers({
          ctx: activeCtx,
          forceDashboard: force === true
        }).catch(() => {});
      }

      return {
        requests,
        totalRequests: requests.length,
        errors,
        totalErrors: errors.length,
        days,
        updatedAtMs: now,
        localDevice: { deviceId: activeCtx.identity.deviceId, deviceName: activeCtx.identity.deviceName },
        devices: [localDevice, ...peerResult.peers],
        syncStatus: buildStatus(activeCtx, peerResult, { includeDiscoveredSsh: false })
      };
    }
  };
}
