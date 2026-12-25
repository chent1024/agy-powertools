import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWriteJson } from './atomic-fs.mjs';
import { estimateCost } from './pricing.mjs';
import { readAccountFile } from './account-file.mjs';
export { weeklyPaceSummary } from './account-helpers.mjs';

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_TIMELINE_ENTRIES = 256;
const MAX_CHECKPOINTS = 16;
const MIN_ESTIMATE_DELTA = 0.01;
const MIN_ESTIMATE_REQUESTS = 3;
const MAX_CURVE_POINTS = 32;
const MAX_WEEKLY_CURVE_POINTS = 84;
const WEEKLY_CURVE_BUCKET_MS = 2 * 60 * 60_000;
const MAX_OFFLINE_SNAPSHOTS = 32;
const CURVE_MIN_INTERVAL_MS = 10 * 60_000;
const SNAPSHOT_MIN_WRITE_GAP_MS = 5 * 60_000;
const QUOTA_FULL_MARKER_FLUSH_MS = 30 * 60_000;
const RESET_TIME_JITTER_MS = 60_000;
const CYCLE_START_OVERLAP_MS = 15 * 60_000;
const WEEKLY_SAME_CYCLE_DRIFT_MS = 6 * 60 * 60 * 1000;
const RESET_REBOUND_THRESHOLD = 0.01;

function normalizeEmail(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : '';
}

function clampFraction(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : null;
}

function lastRecordedFraction(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (Array.isArray(entry.curve) && entry.curve.length) {
    const frac = clampFraction(entry.curve[entry.curve.length - 1]?.fraction);
    if (frac != null) return frac;
  }
  if (Array.isArray(entry.checkpoints) && entry.checkpoints.length) {
    const frac = clampFraction(entry.checkpoints[entry.checkpoints.length - 1]?.fraction);
    if (frac != null) return frac;
  }
  return null;
}

function sanitizeCurvePoints(points, { maxPoints = MAX_CURVE_POINTS } = {}) {
  if (!Array.isArray(points)) return [];
  const cap = Number.isFinite(maxPoints) && maxPoints >= 1 ? Math.floor(maxPoints) : MAX_CURVE_POINTS;
  const clean = [];
  for (const pt of points) {
    const atMs = Number(pt?.atMs ?? pt?.timestampMs);
    const fraction = clampFraction(pt?.fraction);
    if (!Number.isFinite(atMs) || atMs <= 0 || fraction == null) continue;
    clean.push({ atMs: Math.floor(atMs), fraction: Number(fraction.toFixed(4)) });
  }
  clean.sort((a, b) => a.atMs - b.atMs);
  const deduped = [];
  for (const pt of clean) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.atMs === pt.atMs) deduped[deduped.length - 1] = pt;
    else deduped.push(pt);
  }
  if (deduped.length <= cap) return deduped;
  return [deduped[0], ...deduped.slice(-(cap - 1))];
}

function appendCurvePoint(existing, atMs, fraction, { isWeekly = false } = {}) {
  const maxPoints = isWeekly ? MAX_WEEKLY_CURVE_POINTS : MAX_CURVE_POINTS;
  const frac = clampFraction(fraction);
  if (!Number.isFinite(atMs) || atMs <= 0 || frac == null) return sanitizeCurvePoints(existing, { maxPoints });
  const ts = Math.floor(atMs);
  const cleanFrac = Number(frac.toFixed(4));
  const points = sanitizeCurvePoints(existing, { maxPoints });
  if (!points.length) return [{ atMs: ts, fraction: cleanFrac }];
  const last = points[points.length - 1];
  if (ts < last.atMs) return points;
  if (ts === last.atMs) {
    points[points.length - 1] = { atMs: ts, fraction: cleanFrac };
    return points;
  }
  if (isWeekly) {
    // Keep the earliest cycle baseline point intact; compact subsequent samples into 2-hour buckets.
    const compacted = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const pt = points[i];
      const bucket = Math.floor(pt.atMs / WEEKLY_CURVE_BUCKET_MS);
      const tail = compacted[compacted.length - 1];
      if (compacted.length >= 2 && Math.floor(tail.atMs / WEEKLY_CURVE_BUCKET_MS) === bucket) {
        compacted[compacted.length - 1] = pt;
      } else {
        compacted.push(pt);
      }
    }
    const nextBucket = Math.floor(ts / WEEKLY_CURVE_BUCKET_MS);
    const tail = compacted[compacted.length - 1];
    if (compacted.length >= 2 && Math.floor(tail.atMs / WEEKLY_CURVE_BUCKET_MS) === nextBucket) {
      compacted[compacted.length - 1] = { atMs: ts, fraction: cleanFrac };
    } else {
      compacted.push({ atMs: ts, fraction: cleanFrac });
    }
    if (compacted.length <= maxPoints) return compacted;
    return [compacted[0], ...compacted.slice(-(maxPoints - 1))];
  }
  const changed = Math.abs(last.fraction - cleanFrac) >= 0.001;
  if (changed || ts - last.atMs >= CURVE_MIN_INTERVAL_MS) {
    points.push({ atMs: ts, fraction: cleanFrac });
  } else if (points.length >= 2 && Math.abs(points[points.length - 2].fraction - last.fraction) < 0.001 && Math.abs(last.fraction - cleanFrac) < 0.001) {
    points[points.length - 1] = { atMs: ts, fraction: cleanFrac };
  } else {
    points.push({ atMs: ts, fraction: cleanFrac });
  }
  if (points.length <= maxPoints) return points;
  // Always keep the earliest baseline point plus the most recent tail.
  return [points[0], ...points.slice(-(maxPoints - 1))];
}

function sanitizeSnapshotGroups(groups) {
  if (!Array.isArray(groups)) return [];
  const out = [];
  for (const group of groups) {
    if (!group || typeof group !== 'object') continue;
    const displayName = typeof group.displayName === 'string' ? group.displayName.trim().slice(0, 120) : '';
    const buckets = [];
    for (const bucket of Array.isArray(group.buckets) ? group.buckets : []) {
      if (!bucket || bucket.disabled === true || typeof bucket.bucketId !== 'string' || !bucket.bucketId) continue;
      const fraction = clampFraction(bucket.remainingFraction);
      if (fraction == null) continue;
      const rawResetMs = Number.isFinite(bucket.resetTimeMs) ? Math.floor(bucket.resetTimeMs) : null;
      const resetTimeMs = (fraction >= 1 && bucket.description === '') ? null : rawResetMs;
      const win = bucket.window === 'weekly' || /weekly/i.test(bucket.bucketId) ? 'weekly' : '5h';
      buckets.push({
        bucketId: bucket.bucketId.slice(0, 120),
        window: win,
        remainingFraction: Number(fraction.toFixed(4)),
        remainingPercent: Number((fraction * 100).toFixed(1)),
        resetTimeMs,
        resetAt: resetTimeMs
      });
    }
    if (buckets.length) {
      out.push({
        displayName,
        buckets
      });
    }
  }
  return out;
}

function quotaBucketPoolKey(groupName = '', bucketId = '') {
  const combined = `${groupName} ${bucketId}`;
  if (/argon/i.test(combined)) return 'argon';
  if (/claude|gpt|\b3p\b/i.test(combined)) return 'claude';
  if (/gemini/i.test(combined)) return 'gemini';
  return '';
}

function requestQuotaPoolKey(modelLabel = '', hasArgonPool = false) {
  const raw = String(modelLabel || '');
  if (/claude|gpt/i.test(raw)) return 'claude';
  if (hasArgonPool && /argon/i.test(raw)) return 'argon';
  if (/gemini|orchestrator/i.test(raw)) return 'gemini';
  return '';
}

function hasUnmeasuredDrop(prev, cur) {
  if (cur.observedRequests !== prev.observedRequests || cur.observedTokens < prev.observedTokens) return false;
  const drop = prev.fraction - cur.fraction;
  return (drop > 0.005 && (cur.observedRequests === 0 || cur.zeroRequestDrop === true))
    || (drop >= 0.02 && cur.atMs - prev.atMs >= 60_000);
}

function sameQuotaRecordMaterial(prev, next) {
  if (!prev || !next) return false;
  if (
    prev.id !== next.id ||
    prev.resetTimeMs !== next.resetTimeMs ||
    Boolean(prev.active) !== Boolean(next.active) ||
    (prev.includeCli !== false) !== (next.includeCli !== false) ||
    Boolean(prev.includeT3Acp) !== Boolean(next.includeT3Acp) ||
    Boolean(prev.includeOrcaAcp) !== Boolean(next.includeOrcaAcp) ||
    Boolean(prev.includeExternalAcp) !== Boolean(next.includeExternalAcp) ||
    Boolean(prev.hasRemoteGap) !== Boolean(next.hasRemoteGap) ||
    Boolean(prev.remoteGapLocked) !== Boolean(next.remoteGapLocked)
  ) return false;
  const prevLastFrac = prev.curve?.length ? prev.curve[prev.curve.length - 1]?.fraction : null;
  const nextLastFrac = next.curve?.length ? next.curve[next.curve.length - 1]?.fraction : null;
  if (prevLastFrac !== nextLastFrac) return false;
  if (JSON.stringify(prev.checkpoints || []) !== JSON.stringify(next.checkpoints || [])) return false;
  if (JSON.stringify(prev.pendingCheckpoint ?? null) !== JSON.stringify(next.pendingCheckpoint ?? null)) return false;
  return true;
}
export function createQuotaTracker(directory) {
  const path = join(directory, 'quota-samples.json');
  const timelinePath = join(directory, 'account-timeline.json');
  const snapshotsPath = join(directory, 'quota-snapshots.json');
  let history = [];
  let timeline = [];
  let offlineSnapshots = {};
  let lastSavedHistoryJson = '';
  let lastHistoryWriteAt = 0;
  let historyDirty = false;
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    if (Array.isArray(parsed)) {
      history = parsed.filter(s => s && typeof s.id === 'string' && Number.isFinite(s.resetTimeMs));
      if (history.length === parsed.length) lastSavedHistoryJson = JSON.stringify(history);
    }
  } catch {}
  try {
    const parsed = JSON.parse(readFileSync(snapshotsPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const clean = {};
      for (const [rawEmail, snap] of Object.entries(parsed)) {
        const email = normalizeEmail(snap?.email || rawEmail);
        const observedAt = Number(snap?.observedAt);
        const cleanGroups = sanitizeSnapshotGroups(snap?.groups);
        if (!email || !Number.isFinite(observedAt) || observedAt <= 0 || !cleanGroups.length) continue;
        clean[email] = {
          email,
          observedAt: Math.floor(observedAt),
          groups: cleanGroups,
          buckets: cleanGroups.flatMap(g => g.buckets.map(b => ({
            groupName: g.displayName,
            groupKey: quotaBucketPoolKey(g.displayName, b.bucketId),
            ...b
          })))
        };
      }
      offlineSnapshots = clean;
    }
  } catch {}
  try {
    const parsed = JSON.parse(readFileSync(timelinePath, 'utf8'));
    if (Array.isArray(parsed)) {
      const sorted = parsed
        .map(entry => ({ email: normalizeEmail(entry?.email), sinceMs: Number(entry?.sinceMs) }))
        .filter(entry => entry.email && Number.isFinite(entry.sinceMs) && entry.sinceMs >= 0)
        .sort((a, b) => a.sinceMs - b.sinceMs);
      for (const entry of sorted) {
        if (!timeline.length || timeline[timeline.length - 1].email !== entry.email) timeline.push(entry);
      }
      timeline = timeline.slice(-MAX_TIMELINE_ENTRIES);
    }
  } catch {}

  const saveTimeline = () => {
    atomicWriteJson(timelinePath, timeline);
  };

  const persistHistory = (nowTs = Date.now()) => {
    const serialized = JSON.stringify(history);
    if (serialized === lastSavedHistoryJson) {
      historyDirty = false;
      return false;
    }
    atomicWriteJson(path, history);
    lastSavedHistoryJson = serialized;
    lastHistoryWriteAt = nowTs;
    historyDirty = false;
    return true;
  };

  const saveSnapshots = () => {
    const entries = Object.values(offlineSnapshots)
      .sort((a, b) => (b.observedAt || 0) - (a.observedAt || 0))
      .slice(0, MAX_OFFLINE_SNAPSHOTS);
    const pruned = {};
    for (const entry of entries) pruned[entry.email] = entry;
    offlineSnapshots = pruned;
    atomicWriteJson(snapshotsPath, pruned);
  };

  function recordSnapshot(accountKey, groups, now = Date.now()) {
    const email = normalizeEmail(accountKey);
    if (!email) return null;
    const cleanGroups = sanitizeSnapshotGroups(groups);
    if (!cleanGroups.length) return null;
    const ts = Number.isFinite(now) && now > 0 ? Math.floor(now) : Date.now();
    const prev = offlineSnapshots[email];
    const nextBuckets = cleanGroups.flatMap(g => g.buckets.map(b => ({
      groupName: g.displayName,
      groupKey: quotaBucketPoolKey(g.displayName, b.bucketId),
      ...b
    })));
    const next = {
      email,
      observedAt: ts,
      groups: cleanGroups,
      buckets: nextBuckets
    };
    const sameGroups = prev && JSON.stringify(prev.groups) === JSON.stringify(next.groups);
    offlineSnapshots[email] = next;
    if (!sameGroups || !prev || ts - prev.observedAt >= SNAPSHOT_MIN_WRITE_GAP_MS) {
      saveSnapshots();
    }
    return next;
  }

  function snapshotWithStatus(snap, now = Date.now()) {
    const ts = Number.isFinite(now) ? now : Date.now();
    const decorateBucket = b => {
      const snapshotAfterReset = b.resetTimeMs != null && snap.observedAt >= b.resetTimeMs;
      const likelyReset = Boolean(
        !snapshotAfterReset &&
        b.resetTimeMs != null &&
        ts >= b.resetTimeMs &&
        b.remainingFraction != null &&
        b.remainingFraction < 1
      );
      return { ...b, likelyReset };
    };
    const groups = (snap.groups || []).map(g => ({
      ...g,
      buckets: (g.buckets || []).map(decorateBucket)
    }));
    const buckets = (snap.buckets || []).map(decorateBucket);
    return {
      email: snap.email,
      observedAt: snap.observedAt,
      groups,
      buckets
    };
  }

  function extractCurvePoints(entry) {
    const bucketId = typeof entry?.id === 'string' && entry.id.includes('::')
      ? entry.id.slice(entry.id.indexOf('::') + 2)
      : (entry?.id || '');
    const isWeekly = /weekly/i.test(bucketId) || entry?.cycleSummary?.window === 'weekly';
    const maxPoints = isWeekly ? MAX_WEEKLY_CURVE_POINTS : MAX_CURVE_POINTS;
    const fromCurve = sanitizeCurvePoints(entry?.curve, { maxPoints });
    if (fromCurve.length) return fromCurve;
    if (Array.isArray(entry?.checkpoints) && entry.checkpoints.length) {
      return sanitizeCurvePoints(entry.checkpoints.map(cp => ({ atMs: cp?.atMs, fraction: cp?.fraction })), { maxPoints });
    }
    return [];
  }

  function burnHistoryForEntries(entries) {
    const latestByBucket = new Map();
    for (const entry of entries) {
      if (!entry || typeof entry.id !== 'string' || !Number.isFinite(entry.resetTimeMs)) continue;
      const bucketId = entry.id.includes('::') ? entry.id.slice(entry.id.indexOf('::') + 2) : entry.id;
      if (!bucketId) continue;
      const points = extractCurvePoints(entry);
      const curLastAt = Number.isFinite(entry.lastAt) ? entry.lastAt : (points.at(-1)?.atMs || 0);
      const prev = latestByBucket.get(bucketId);
      const prevLastAt = Number.isFinite(prev?.lastAt) ? prev.lastAt : 0;
      if (!prev || curLastAt > prevLastAt || (curLastAt === prevLastAt && entry.resetTimeMs > prev.resetTimeMs)) {
        latestByBucket.set(bucketId, {
          bucketId,
          window: /weekly/i.test(bucketId) ? 'weekly' : '5h',
          resetTimeMs: entry.resetTimeMs,
          lastAt: curLastAt || null,
          points
        });
      }
    }
    return Object.fromEntries(latestByBucket.entries());
  }

  function collapseTimeline(entries) {
    const out = [];
    for (const entry of entries) {
      if (!entry?.email || !Number.isFinite(entry.sinceMs) || entry.sinceMs < 0) continue;
      if (!out.length || out[out.length - 1].email !== entry.email) {
        out.push({ email: entry.email, sinceMs: entry.sinceMs });
      }
    }
    return out.slice(-MAX_TIMELINE_ENTRIES);
  }

  function backfillHistoricalTimeline() {
    if (timeline.length > 0 && timeline[0].sinceMs === 0) return;
    const obs = [];
    let savedAccountCount = 0;
    for (const entry of history) {
      if (!entry || typeof entry.id !== 'string' || !entry.id.includes('::')) continue;
      const email = normalizeEmail(entry.id.slice(0, entry.id.indexOf('::')));
      const atMs = Number(entry.lastAt);
      if (email && Number.isFinite(atMs) && atMs > 0) obs.push({ email, atMs });
    }
    try {
      const parsed = readAccountFile(join(directory, 'accounts.json'));
      if (parsed) {
        const real = parsed.accounts.filter(a => a.source !== 'preview' && !a.id.startsWith('preview-'));
        savedAccountCount = real.length;
        for (const acct of real) {
          const email = normalizeEmail(acct.email);
          for (const ts of [acct.lastUsedAtMs, acct.syncedAtMs]) {
            if (Number.isFinite(ts) && ts > 0) obs.push({ email, atMs: ts });
          }
        }
      }
    } catch {}
    if (!obs.length) return;
    const distinctEmails = new Set(obs.map(o => o.email));
    for (const entry of timeline) distinctEmails.add(entry.email);
    if (distinctEmails.size <= 1 && savedAccountCount <= 1) return;
    const cutoff = timeline.length ? timeline[0].sinceMs : Infinity;
    const earlier = obs.filter(o => o.atMs < cutoff).sort((a, b) => a.atMs - b.atMs);
    if (!earlier.length) return;
    const merged = collapseTimeline([
      ...earlier.map(o => ({ email: o.email, sinceMs: o.atMs })),
      ...timeline
    ]);
    if (merged.length && (merged.length !== timeline.length || merged[0].sinceMs !== timeline[0]?.sinceMs || merged[0].email !== timeline[0]?.email)) {
      timeline = merged;
      saveTimeline();
    }
  }
  backfillHistoricalTimeline();

  function recordAccount(email, now = Date.now(), { knownAccountCount = 0 } = {}) {
    const normalized = normalizeEmail(email);
    if (!normalized) return timeline.slice();
    const ts = Number.isFinite(now) ? now : Date.now();
    if (!timeline.length) {
      timeline.push({ email: normalized, sinceMs: knownAccountCount > 1 ? ts : 0 });
      saveTimeline();
      return timeline.slice();
    }
    const last = timeline[timeline.length - 1];
    if (last.email === normalized) return timeline.slice();
    const sinceMs = ts > last.sinceMs ? ts : last.sinceMs + 1;
    timeline.push({ email: normalized, sinceMs });
    if (timeline.length > MAX_TIMELINE_ENTRIES) timeline = timeline.slice(-MAX_TIMELINE_ENTRIES);
    saveTimeline();
    return timeline.slice();
  }

  function emailAt(timestampMs) {
    if (!Number.isFinite(timestampMs) || !timeline.length) return '';
    for (let i = timeline.length - 1; i >= 0; i--) {
      if (timestampMs >= timeline[i].sinceMs) return timeline[i].email;
    }
    return '';
  }

  function accounts() {
    const seen = new Set();
    const out = [];
    for (let i = timeline.length - 1; i >= 0; i--) {
      const email = timeline[i].email;
      if (email && !seen.has(email)) {
        seen.add(email);
        out.push(email);
      }
    }
    return out;
  }

  return {
    recordAccount,
    emailAt,
    accounts,
    timeline() {
      return timeline.map(entry => ({ ...entry }));
    },
    observe(groups, requests, rates, now = Date.now(), accountKey = '', options = {}) {
      if (!Array.isArray(groups) || groups.length > 10) throw Error('额度数据无效');
      const scope = normalizeEmail(accountKey);
      if (scope) recordAccount(scope, now, { knownAccountCount: Number(options?.knownAccountCount) || 0 });
      const distinctEmails = new Set(timeline.map(entry => entry.email));
      const isStream = Boolean(requests && !Array.isArray(requests) && typeof requests.forEach === 'function');
      const resolveAccountEmail = typeof options?.resolveAccountEmail === 'function' ? options.resolveAccountEmail : null;
      const sharedQuotaPool = Boolean(options?.sharedQuotaPool);
      const pricingMode = options?.pricingMode === 'standard' ? 'standard' : 'promo';
      const includeCli = options?.includeCli !== false;
      const includeT3Acp = options?.includeT3Acp === true;
      const includeOrcaAcp = options?.includeOrcaAcp === true;
      const includeExternalAcp = options?.includeExternalAcp === true;
      if (scope) recordSnapshot(scope, groups, now);
      const hasArgonPool = groups.some(g =>
        Array.isArray(g?.buckets) && g.buckets.some(b => b && b.disabled !== true && quotaBucketPoolKey(g?.displayName || '', b?.bucketId || '') === 'argon')
      );
      const result = [];
      let historyMaterialChanged = false;
      let fullMarkerAdvanced = false;
      const bucketPlans = [];
      let minCycleStartMs = Infinity;
      for (const group of groups) {
        for (const bucket of group.buckets || []) {
          const fraction = bucket.remainingFraction;
          if (typeof fraction !== 'number' || fraction < 0 || fraction > 1 || typeof bucket.bucketId !== 'string') continue;
          const id = bucket.bucketId, historyId = scope ? `${scope}::${id}` : id, resetTimeMs = bucket.resetTimeMs;
          const poolKey = quotaBucketPoolKey(group?.displayName || '', id);
          const isWeekly = bucket.window === 'weekly' || /weekly/i.test(id);
          const windowMs = isWeekly ? SEVEN_DAYS_MS : FIVE_HOURS_MS;
          let cycleStartMs = Number.isFinite(resetTimeMs) ? resetTimeMs - windowMs : now - windowMs;
          const isSameCycleDrift = s => {
            if (!Number.isFinite(resetTimeMs) || !Number.isFinite(s?.resetTimeMs)) return false;
            const driftMs = Math.abs(resetTimeMs - s.resetTimeMs);
            if (driftMs <= RESET_TIME_JITTER_MS) return true;
            if (!isWeekly || driftMs >= WEEKLY_SAME_CYCLE_DRIFT_MS) return false;
            const prevFrac = lastRecordedFraction(s);
            return prevFrac != null && fraction <= prevFrac + RESET_REBOUND_THRESHOLD;
          };
          if (Number.isFinite(resetTimeMs) && fraction < 1) {
            const previous = history
              .filter(s => s && !s.fullMarker && s.id === historyId && s.active &&
                s.resetTimeMs > cycleStartMs + CYCLE_START_OVERLAP_MS &&
                s.resetTimeMs < resetTimeMs - RESET_TIME_JITTER_MS &&
                !isSameCycleDrift(s) &&
                Number.isFinite(s.lastAt) && s.lastAt > cycleStartMs &&
                s.lastAt < s.resetTimeMs && s.lastAt <= now)
              .sort((a, b) => b.resetTimeMs - a.resetTimeMs)[0];
            if (previous) cycleStartMs = previous.lastAt;
          }
          const delta = 1 - fraction;
          const active = delta > 0 && Boolean(poolKey);
          if (active && cycleStartMs < minCycleStartMs) minCycleStartMs = cycleStartMs;
          bucketPlans.push({
            group, bucket, fraction, id, historyId, resetTimeMs, poolKey, isWeekly, windowMs, cycleStartMs, delta, isSameCycleDrift, active,
            observedCost: 0, observedTokens: 0, count: 0, unpricedRequests: 0, cycleEntries: []
          });
        }
      }
      const activeBuckets = bucketPlans.filter(p => p.active);
      if (activeBuckets.length > 0) {
        const queryMinMs = Number.isFinite(minCycleStartMs) ? Math.max(0, minCycleStartMs - 300_000) : now;
        const knownIsolate = Boolean(resolveAccountEmail || distinctEmails.size > 1 || (timeline.length > 0 && timeline[0].sinceMs > 0));
        const hasExplicitEmails = (!sharedQuotaPool && Boolean(scope) && !knownIsolate)
          ? (isStream
            ? (typeof requests.hasExplicitEmails === 'function' ? Boolean(requests.hasExplicitEmails(queryMinMs)) : Boolean(requests.hasExplicitEmails))
            : (Array.isArray(requests) && requests.some(req => Boolean(normalizeEmail(req?.accountEmail)))))
          : false;
        const isolateByAccount = !sharedQuotaPool && Boolean(scope && (knownIsolate || hasExplicitEmails));
        const visitRequest = request => {
          if (!request) return;
          const billedAt = Number.isFinite(request.timestampMs)
            ? request.timestampMs + (Number.isFinite(request.durationMs) && request.durationMs > 0 ? request.durationMs : 0)
            : null;
          if (billedAt == null || billedAt <= minCycleStartMs || billedAt > now) return;
          const reqPoolKey = requestQuotaPoolKey(request.model, hasArgonPool);
          if (!reqPoolKey) return;
          const explicitReqEmail = normalizeEmail(request.accountEmail);
          if (!explicitReqEmail && (request.unattributedExternal || request.source === 't3' || request.source === 'orca' || request.source === 'acp')) return;
          if (!sharedQuotaPool && scope && request.isSshPeer && !explicitReqEmail) return;
          if (isolateByAccount) {
            const reqEmail = explicitReqEmail
              || (resolveAccountEmail ? normalizeEmail(resolveAccountEmail(request)) : emailAt(billedAt));
            if (reqEmail !== scope) return;
          }
          let matchedAny = false;
          for (let i = 0; i < activeBuckets.length; i++) {
            const bp = activeBuckets[i];
            if (bp.poolKey === reqPoolKey && billedAt > bp.cycleStartMs) { matchedAny = true; break; }
          }
          if (!matchedAny) return;
          const estimatedCost = estimateCost(request, rates, { pricingMode });
          const cost = Number.isFinite(estimatedCost) ? estimatedCost : null;
          const tokens = (request.inputTokens || 0) + (request.cacheReadTokens || 0) + (request.outputTokens || 0);
          const entry = { billedAt, cost, tokens };
          for (let i = 0; i < activeBuckets.length; i++) {
            const bp = activeBuckets[i];
            if (bp.poolKey !== reqPoolKey || billedAt <= bp.cycleStartMs) continue;
            bp.cycleEntries.push(entry);
            bp.observedCost += cost ?? 0;
            bp.observedTokens += tokens;
            bp.count++;
            if (cost == null) bp.unpricedRequests++;
          }
        };
        if (isStream) {
          requests.forEach(queryMinMs, visitRequest);
        } else if (Array.isArray(requests)) {
          for (let i = 0; i < requests.length; i++) visitRequest(requests[i]);
        }
      }
      for (const plan of bucketPlans) {
        const { bucket, fraction, id, historyId, resetTimeMs, poolKey, isWeekly, windowMs, cycleStartMs, delta, isSameCycleDrift, observedCost, observedTokens, count, unpricedRequests, cycleEntries } = plan;
        {
          let estimateUsd = null, estimateTokens = null;
          const measureUntil = limitMs => {
            let cpCost = 0, cpTokens = 0, cpCount = 0, cpUnpriced = 0;
            for (const entry of cycleEntries) {
              if (entry.billedAt <= limitMs) {
                cpCost += entry.cost ?? 0;
                cpTokens += entry.tokens;
                cpCount++;
                if (entry.cost == null) cpUnpriced++;
              }
            }
            return { observedCost: cpCost, observedTokens: cpTokens, observedRequests: cpCount, unpricedRequests: cpUnpriced };
          };

          const currentCp = {
            atMs: now,
            fraction,
            observedCost,
            observedTokens,
            observedRequests: count,
            unpricedRequests,
            pricingMode,
            ...(sharedQuotaPool ? { sharedQuotaPool: true } : {})
          };

          let checkpoints = [];
          let pendingCheckpoint = null;
          let remoteGapLocked = false;
          let currentIdx = -1;
          let curvePoints = [];
          const incompleteCheckpoints = new Set();
          if (Number.isFinite(resetTimeMs) && fraction < 1) {
            currentIdx = history.findIndex(s => s && !s.fullMarker && s.id === historyId && s.resetTimeMs === resetTimeMs);
            if (currentIdx < 0) {
              currentIdx = history.findIndex(s => s && !s.fullMarker && s.id === historyId && s.active && isSameCycleDrift(s));
            }
            const previous = currentIdx >= 0 ? history[currentIdx] : null;
            curvePoints = appendCurvePoint(previous ? extractCurvePoints(previous) : [], now, fraction, { isWeekly });
            // A change in usage sources invalidates the sampled counts and gap flags.
            const existing = (previous?.includeCli !== false) === includeCli &&
              Boolean(previous?.includeT3Acp) === includeT3Acp &&
              Boolean(previous?.includeOrcaAcp) === includeOrcaAcp &&
              Boolean(previous?.includeExternalAcp) === includeExternalAcp
              ? previous
              : null;
            const storedCheckpoints = Array.isArray(existing?.checkpoints) ? existing.checkpoints : [];
            const compatibleCheckpoint = cp => cp && Number.isFinite(cp.atMs) && Number.isFinite(cp.fraction) && Number.isFinite(cp.observedCost) && Number.isFinite(cp.observedTokens) && Number.isFinite(cp.observedRequests) && (cp.pricingMode || 'promo') === pricingMode && (!cp.sharedQuotaPool || sharedQuotaPool);
            const rawPrev = storedCheckpoints.filter(compatibleCheckpoint);
            // A pricing-mode change can also discard the checkpoints that recorded a gap.
            remoteGapLocked = Boolean(existing?.remoteGapLocked ||
              (existing?.hasRemoteGap && (rawPrev.length === 0 || rawPrev.length < storedCheckpoints.length)));
            const recoverCheckpoint = cp => {
              const recomputed = measureUntil(cp.atMs);
              if (recomputed.observedTokens < cp.observedTokens || recomputed.observedRequests < cp.observedRequests) {
                incompleteCheckpoints.add(cp);
                return cp;
              }
              const recovered = recomputed.observedRequests > cp.observedRequests ||
                Math.abs(recomputed.observedCost - cp.observedCost) > 1e-9 ||
                recomputed.unpricedRequests !== (cp.unpricedRequests ?? 0);
              return recovered
                ? { ...cp, ...recomputed, ...(sharedQuotaPool ? { sharedQuotaPool: true } : {}) }
                : cp;
            };
            checkpoints = rawPrev.map(recoverCheckpoint);
            const lastCp = checkpoints[checkpoints.length - 1];
            // Keep the most recent skipped reading outside the history buffer. It can
            // become a boundary if the next reading reveals an actual remote drop.
            const storedPending = existing?.pendingCheckpoint;
            const pending = lastCp && compatibleCheckpoint(storedPending) && storedPending.atMs > lastCp.atMs && storedPending.atMs < now
              ? recoverCheckpoint(storedPending)
              : null;
            const pendingGap = pending && hasUnmeasuredDrop(pending, currentCp);
            if (!lastCp) {
              checkpoints.push(currentCp);
            } else if (pendingGap || hasUnmeasuredDrop(lastCp, currentCp)) {
              // Keep both boundaries so late requests can be attributed to this drop.
              // Preserve the smaller zero-request threshold if only the prefix is backfilled.
              if (pendingGap) checkpoints.push(pending);
              checkpoints.push(count === 0 ? { ...currentCp, zeroRequestDrop: true } : currentCp);
            } else if (
              count > 0 && count >= lastCp.observedRequests && observedTokens >= lastCp.observedTokens &&
              (lastCp.fraction - fraction >= 0.005 ||
                (fraction < lastCp.fraction && count > lastCp.observedRequests))
            ) {
              checkpoints.push(currentCp);
            } else if (count > 0 && count >= lastCp.observedRequests && observedTokens >= lastCp.observedTokens) {
              // Repeated identical readings retain the original timestamp for the gap threshold.
              pendingCheckpoint = pending && pending.fraction === fraction &&
                pending.observedRequests === count && pending.observedTokens === observedTokens
                ? pending
                : currentCp;
            }
          }

          const evictedCount = Math.max(0, checkpoints.length - MAX_CHECKPOINTS);
          const activeCheckpoints = checkpoints.slice(evictedCount);
          let effectiveObservedRequests = count;
          let effectiveObservedCost = observedCost;
          let effectiveDelta = delta;
          let hasRemoteGap = remoteGapLocked;
          if (delta > 0) {
            // Check the backfilled history before trimming, so only lost gap evidence locks the cycle.
            const points = checkpoints.slice();
            const lastPoint = points[points.length - 1];
            if (!lastPoint || lastPoint.atMs < now || lastPoint.fraction !== fraction || lastPoint.observedRequests !== count || lastPoint.observedTokens !== observedTokens) {
              points.push(currentCp);
            }
            if (points[0].fraction < 0.995 && points[0].observedRequests === 0) {
              hasRemoteGap = true;
              if (evictedCount > 0) remoteGapLocked = true;
            }
            let historyRegressed = false;
            for (let i = 1; i < points.length; i++) {
              const prev = points[i - 1], cur = points[i];
              if (i > evictedCount && (cur.observedRequests < prev.observedRequests || cur.observedTokens < prev.observedTokens)) {
                historyRegressed = true;
              }
              if (hasUnmeasuredDrop(prev, cur)) {
                hasRemoteGap = true;
                if (i <= evictedCount) remoteGapLocked = true;
              }
            }
            points.splice(0, evictedCount);

            let segDelta = 0, segCost = 0, segTokens = 0, segReqs = 0;
            let segCostComplete = true;
            // Preserve the measured prefix when a later scan loses local history (without a known remote gap).
            if (historyRegressed && !hasRemoteGap && points[0].observedRequests > 0) {
              segDelta = 1 - points[0].fraction;
              segCost = points[0].observedCost;
              segTokens = points[0].observedTokens;
              segReqs = points[0].observedRequests;
              segCostComplete = (points[0].unpricedRequests ?? 0) === 0;
            }
            let runStart = points[0];
            for (let i = 1; i <= points.length; i++) {
              const runEnd = points[i - 1], next = points[i];
              // Split on history regression and every zero-request drop, including known remote gaps.
              if (next && next.observedRequests >= runEnd.observedRequests && next.observedTokens >= runEnd.observedTokens &&
                (next.observedRequests > runEnd.observedRequests || next.fraction >= runEnd.fraction)) continue;

              // Net the whole run so intermediate bounces cancel and local spend stays included.
              const dFrac = runStart.fraction - runEnd.fraction;
              const dCost = runEnd.observedCost - runStart.observedCost;
              const dTok = runEnd.observedTokens - runStart.observedTokens;
              const dReqs = runEnd.observedRequests - runStart.observedRequests;
              if (dFrac > 0 && dReqs > 0 && dTok > 0) {
                segDelta += dFrac;
                segCost += dCost;
                segTokens += dTok;
                segReqs += dReqs;
                // A change in pricing coverage makes the cost delta unsafe to extrapolate.
                const dUnpriced = (runEnd.unpricedRequests ?? 0) - (runStart.unpricedRequests ?? 0);
                if (dUnpriced !== 0 || dCost < 0) segCostComplete = false;
              }
              runStart = next;
            }
            const hasValidSegment = segDelta >= MIN_ESTIMATE_DELTA && segReqs >= MIN_ESTIMATE_REQUESTS && segTokens > 0;
            const coversObservedUsage = (segmentUsage, cycleUsage) =>
              segmentUsage * delta >= cycleUsage * segDelta * (1 - 1e-12);
            const canEstimateSegmentTokens = hasValidSegment && coversObservedUsage(segTokens, observedTokens);
            const canEstimateSegmentUsd = hasValidSegment && segCostComplete && segCost > 0 && coversObservedUsage(segCost, observedCost);
            // A spent reading with too few local requests can hide usage from before tracking.
            const firstPoint = points[0];
            const mayHavePriorSpend = firstPoint.observedRequests < MIN_ESTIMATE_REQUESTS &&
              1 - firstPoint.fraction >= MIN_ESTIMATE_DELTA && canEstimateSegmentTokens;
            const needsSegment = hasRemoteGap || historyRegressed || mayHavePriorSpend ||
              points.some(cp => incompleteCheckpoints.has(cp));

            if (!needsSegment && delta >= MIN_ESTIMATE_DELTA && count >= MIN_ESTIMATE_REQUESTS && observedTokens > 0) {
              estimateTokens = observedTokens / delta;
              if (unpricedRequests === 0 && observedCost > 0) estimateUsd = observedCost / delta;
            }

            if (needsSegment || (estimateUsd == null && canEstimateSegmentUsd)) {
              effectiveObservedRequests = segReqs;
              effectiveObservedCost = segCost;
              effectiveDelta = segDelta;
              if (estimateUsd == null && canEstimateSegmentUsd) estimateUsd = segCost / segDelta;
              if (needsSegment && canEstimateSegmentTokens) estimateTokens = segTokens / segDelta;
            }
          }

          if (Number.isFinite(resetTimeMs) && fraction < 1) {
            const record = {
              id: historyId,
              resetTimeMs,
              active: true,
              lastAt: now,
              checkpoints: activeCheckpoints,
              curve: curvePoints,
              ...(!includeCli ? { includeCli: false } : {}),
              ...(includeT3Acp ? { includeT3Acp: true } : {}),
              ...(includeOrcaAcp ? { includeOrcaAcp: true } : {}),
              ...(includeExternalAcp ? { includeExternalAcp: true } : {}),
              ...(pendingCheckpoint ? { pendingCheckpoint } : {}),
              ...(hasRemoteGap ? { hasRemoteGap: true } : {}),
              ...(remoteGapLocked ? { remoteGapLocked: true } : {})
            };
            const prevRecord = currentIdx >= 0 ? history[currentIdx] : null;
            if (!sameQuotaRecordMaterial(prevRecord, record)) historyMaterialChanged = true;
            historyDirty = true;
            if (currentIdx >= 0) history[currentIdx] = record;
            else history.push(record);
            const beforeLen = history.length;
            history = history.filter(row => row === record || !(row && !row.fullMarker && row.id === historyId && row.active && isSameCycleDrift(row)));
            if (history.length !== beforeLen) historyMaterialChanged = true;
          }

          const confidence = estimateUsd == null ? 'unknown' : (effectiveDelta >= 0.05 && effectiveObservedRequests >= 8 ? 'medium' : 'low');
          result.push({
            bucketId: id,
            cycleStartMs,
            resetTimeMs: Number.isFinite(resetTimeMs) ? resetTimeMs : null,
            estimateUsd,
            estimateTokens,
            remainingTokens: estimateTokens == null ? null : estimateTokens * fraction,
            remainingUsd: estimateUsd == null ? null : estimateUsd * fraction,
            confidence,
            observedRequests: effectiveObservedRequests,
            observedCostUsd: effectiveObservedCost
          });
        }
      }
      const nextHistory = history.filter(s => s.resetTimeMs > now - SEVEN_DAYS_MS).slice(-96);
      if (nextHistory.length !== history.length) {
        history = nextHistory;
        historyMaterialChanged = true;
        historyDirty = true;
      }
      const shouldFlushFullMarker = fullMarkerAdvanced &&
        (!lastHistoryWriteAt || now - lastHistoryWriteAt >= QUOTA_FULL_MARKER_FLUSH_MS);
      if (historyMaterialChanged || shouldFlushFullMarker || (!lastSavedHistoryJson && history.length > 0)) {
        persistHistory(now);
      }
      return { estimates: result };
    },
    flush(now = Date.now()) {
      return historyDirty ? persistHistory(now) : false;
    },
    samples(accountKey = '', now = Date.now()) {
      const scope = normalizeEmail(accountKey);
      const active = history.filter(s => s && s.active && Number.isFinite(s.resetTimeMs) && s.resetTimeMs > now - SEVEN_DAYS_MS);
      const hasScopedEntries = active.some(s => s.id.includes('::'));
      const scoped = scope ? active.filter(s => s.id.startsWith(`${scope}::`)) : [];
      const chosen = scoped.length ? scoped : (!scope || !hasScopedEntries ? active.filter(s => !s.id.includes('::')) : []);
      const latestByBucket = new Map();
      for (const entry of chosen) {
        const bucketId = entry.id.includes('::') ? entry.id.slice(entry.id.indexOf('::') + 2) : entry.id;
        if (!bucketId) continue;
        const prev = latestByBucket.get(bucketId);
        const curLastAt = Number.isFinite(entry.lastAt) ? entry.lastAt : 0;
        const prevLastAt = Number.isFinite(prev?.lastAt) ? prev.lastAt : 0;
        if (!prev || curLastAt > prevLastAt || (curLastAt === prevLastAt && entry.resetTimeMs > prev.resetTimeMs)) {
          latestByBucket.set(bucketId, {
            bucketId,
            resetTimeMs: entry.resetTimeMs,
            lastAt: Number.isFinite(entry.lastAt) ? entry.lastAt : null
          });
        }
      }
      return [...latestByBucket.values()];
    },
    recordSnapshot,
    // Only the offline list entry goes. Cycle history stays, so signing in again picks up where it left off.
    removeSnapshot(accountKey) {
      const email = normalizeEmail(accountKey);
      if (!email || !Object.hasOwn(offlineSnapshots, email)) return false;
      const { [email]: removed, ...rest } = offlineSnapshots;
      offlineSnapshots = rest;
      try { saveSnapshots(); } catch (error) {
        offlineSnapshots = { ...rest, [email]: removed };
        throw error;
      }
      return true;
    },
    snapshots(now = Date.now()) {
      const out = {};
      for (const [email, snap] of Object.entries(offlineSnapshots)) {
        out[email] = snapshotWithStatus(snap, now);
      }
      return out;
    },
    burnHistory(accountKey = '', now = Date.now()) {
      const scope = normalizeEmail(accountKey);
      const active = history.filter(s => s && s.active && Number.isFinite(s.resetTimeMs) && s.resetTimeMs > now - SEVEN_DAYS_MS);
      const hasScopedEntries = active.some(s => s.id.includes('::'));
      const scoped = scope ? active.filter(s => s.id.startsWith(`${scope}::`)) : [];
      const chosen = scoped.length ? scoped : (!scope || !hasScopedEntries ? active.filter(s => !s.id.includes('::')) : []);
      return burnHistoryForEntries(chosen);
    },
    allBurnHistory(now = Date.now()) {
      const active = history.filter(s => s && s.active && Number.isFinite(s.resetTimeMs) && s.resetTimeMs > now - SEVEN_DAYS_MS);
      const grouped = new Map();
      for (const entry of active) {
        const key = entry.id.includes('::') ? normalizeEmail(entry.id.slice(0, entry.id.indexOf('::'))) : '';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(entry);
      }
      const out = {};
      for (const [emailKey, entries] of grouped.entries()) {
        out[emailKey || '__default__'] = burnHistoryForEntries(entries);
      }
      return out;
    }
  };
}
