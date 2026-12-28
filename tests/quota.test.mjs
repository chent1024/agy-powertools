import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { createQuotaTracker, weeklyPaceSummary } from '../lib/quota.mjs';
import { nativeSource } from '../lib/native-host.mjs';

const BASE = 1_796_300_000_000;
const MINUTE = 60_000;
const EMAIL = 'user@example.com';
const RATES = [{ model: 'gemini-neon', input: 2, output: 12, cache: 0.2 }];

function request(timestampMs, isRemotePeer = false) {
  return {
    model: 'Gemini 4 Neon',
    timestampMs,
    durationMs: 1_000,
    inputTokens: 1_000_000,
    outputTokens: 50_000,
    accountEmail: EMAIL,
    isRemotePeer
  };
}

function fixture(t, { bucketId = 'gemini-weekly', resetTimeMs = BASE + 6 * 86_400_000 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-sync-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const observe = (remainingFraction, requests, now = BASE, reset = resetTimeMs) => createQuotaTracker(dir).observe(
    [{ buckets: [{ bucketId, remainingFraction, resetTimeMs: reset }] }],
    requests,
    RATES,
    now,
    EMAIL
  ).estimates[0];
  const sample = () => JSON.parse(readFileSync(join(dir, 'quota-samples.json'), 'utf8'))[0];
  return { observe, sample };
}

test('quota calibration uses the net fraction and cost of the reported 5h bounce trace (#253)', t => {
  const firstAt = Date.parse('2026-12-01T20:58:31+08:00');
  const { observe } = fixture(t, { bucketId: 'gemini-5h', resetTimeMs: firstAt + 4 * 3_600_000 });
  // The report provides cumulative costs at the first, second, and last points.
  // Distribute the remaining spend across the intervening samples, including both rises.
  const trace = [
    [0, 0.97424, 4_168_900],
    [13 * MINUTE + 12_000, 0.95739, 1_558_900],
    [14 * MINUTE + 57_000, 0.96335, 101_250],
    [15 * MINUTE + 58_000, 0.95634, 500_000],
    [22 * MINUTE + 8_000, 0.96335, 107_500],
    [32 * MINUTE + 18_000, 0.95913, 669_350]
  ];
  const requests = [];
  let estimate;
  for (const [offset, fraction, inputTokens] of trace) {
    const now = firstAt + offset;
    requests.push({ ...request(now - 2_000), inputTokens, outputTokens: 0 });
    estimate = observe(fraction, requests, now);
  }

  assert.equal(estimate.observedRequests, 5);
  assert.ok(Math.abs(estimate.observedCostUsd - 5.874) < 1e-9);
  const netFraction = 0.01511;
  assert.ok(Math.abs(estimate.estimateUsd - 5.874 / netFraction) < 1e-9);
  assert.ok(Math.abs(estimate.estimateTokens - 2_937_000 / netFraction) < 1e-5);
});

for (const [label, drop, beforeDrop] of [['remote gap', 2 / 64, 0.90625], ['small unexplained drop', 1 / 64, 0.8984375]]) {
  test(`quota bounce calibration excludes a mid-cycle ${label}`, t => {
    const { observe, sample } = fixture(t);
    const requests = [request(BASE - 10_000)];
    const addRequest = minute => requests.push(request(BASE + minute * MINUTE - 10_000));

    observe(0.9375, requests);
    addRequest(1);
    observe(0.90625, requests, BASE + MINUTE);
    addRequest(2);
    observe(0.921875, requests, BASE + 2 * MINUTE);
    addRequest(3);
    observe(beforeDrop, requests, BASE + 3 * MINUTE);
    const afterDrop = beforeDrop - drop;
    observe(afterDrop, requests, BASE + 4 * MINUTE);

    addRequest(5);
    const estimate = observe(afterDrop - 1 / 64, requests, BASE + 5 * MINUTE);
    assert.equal(sample().hasRemoteGap, drop === 2 / 64 ? true : undefined);
    assert.equal(estimate.observedRequests, 4);
    assert.ok(Math.abs(estimate.observedCostUsd - 10.4) < 1e-9);
    const measuredDelta = 0.9375 - beforeDrop + 1 / 64;
    assert.ok(Math.abs(estimate.estimateUsd - 10.4 / measuredDelta) < 1e-9);
    assert.equal(estimate.estimateTokens, 4_200_000 / measuredDelta);
  });
}

test('upward jitter preserves all checkpoint slots and contributes to the live estimate', t => {
  const { observe, sample } = fixture(t);
  const requests = [request(BASE - 10_000)];
  observe(0.9375, requests);
  for (let i = 1; i <= 15; i++) {
    const now = BASE + i * MINUTE;
    requests.push(request(now - 10_000));
    observe(0.9375 - i / 64, requests, now);
  }
  const checkpoints = sample().checkpoints;
  assert.equal(checkpoints.length, 16);

  let estimate;
  for (let i = 16; i <= 32; i++) {
    const now = BASE + i * MINUTE;
    requests.push(request(now - 10_000));
    estimate = observe(i % 2 ? 0.71875 : 0.7109375, requests, now);
  }
  assert.deepEqual(sample().checkpoints, checkpoints);
  assert.equal(estimate.observedRequests, 32);
  assert.ok(Math.abs(estimate.estimateUsd - (32 * 2.6) / (0.9375 - 0.7109375)) < 1e-9);
});

test('weekly estimates use all observed usage after more than 16 checkpoints (#548)', t => {
  const { observe, sample } = fixture(t);
  const requests = [];
  const fractionAtWindowStart = 0.44627655;
  const finalFraction = 0.3127251;
  let estimate;

  // Match the reported totals at both ends of the retained checkpoint window.
  // Input and cache token counts reproduce the reported costs at the fixture rates.
  const phases = [
    { samples: 3, batch: 300, start: 1, end: fractionAtWindowStart, tokens: 156_083_398, input: 19_628_289 },
    { samples: 15, batch: 10, start: fractionAtWindowStart, end: finalFraction, tokens: 23_478_202, input: 4_946_089 }
  ];
  let now = BASE;
  for (const { samples, batch, start, end, tokens, input } of phases) {
    const share = (total, index) => Math.floor(total * index / (samples * batch));
    for (let i = 1; i <= samples; i++, now += MINUTE) {
      for (let index = (i - 1) * batch; index < i * batch; index++) {
        const inputTokens = share(input, index + 1) - share(input, index);
        const cacheReadTokens = share(tokens - input, index + 1) - share(tokens - input, index);
        requests.push({ ...request(now - 10_000), inputTokens, cacheReadTokens, outputTokens: 0 });
      }
      estimate = observe(i === samples ? end : start + (end - start) * i / samples, requests, now);
    }
  }

  const record = sample();
  assert.equal(record.hasRemoteGap, undefined);
  assert.equal(record.checkpoints.length, 16);
  assert.equal(record.checkpoints[0].fraction, fractionAtWindowStart);
  assert.equal(record.checkpoints[0].observedTokens, 156_083_398);
  assert.ok(Math.abs(record.checkpoints[0].observedCost - 66.5476) < 1e-6);
  const consumedFraction = 1 - finalFraction;
  assert.deepEqual(
    [Math.round(estimate.estimateTokens), Number(estimate.estimateUsd.toFixed(2))],
    [Math.round(179_561_600 / consumedFraction), Number((80.1462 / consumedFraction).toFixed(2))]
  );
  assert.equal(estimate.observedRequests, 1_050);
  assert.ok(Math.abs(estimate.observedCostUsd - 80.1462) < 1e-6);
});

test('a remote gap cannot yield an estimate below observed usage at the consumed fraction', t => {
  const { observe, sample } = fixture(t);
  const prefix = [10_000, 20_000, 30_000].map(offset => ({
    ...request(BASE - offset), inputTokens: 10_000_000
  }));
  observe(0.875, prefix);
  observe(0.8125, prefix, BASE + MINUTE);

  const recent = [10_000, 20_000, 30_000].map(offset => request(BASE + MINUTE + offset));
  const estimate = observe(0.75, [...prefix, ...recent], BASE + 2 * MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(estimate.observedRequests, 6);
  assert.equal(estimate.confidence, 'low');
  assert.ok(Math.abs(estimate.estimateUsd - estimate.observedCostUsd / 0.25) < 1e-6);
  const usedTokens = [...prefix, ...recent].reduce((sum, r) => sum + r.inputTokens + (r.cacheReadTokens || 0) + (r.outputTokens || 0), 0);
  assert.ok(Math.abs(estimate.estimateTokens - usedTokens / 0.25) < 1e-3);
});

test('Issue #896: one drop from another device does not blank the weekly estimate when later usage costs more quota', t => {
  const { observe, sample } = fixture(t);
  const requests = [];
  let fraction = 1, estimate, blank = 0;
  for (let i = 0; i < 60; i++) {
    const now = BASE + i * 20 * MINUTE;
    requests.push(request(now - 10_000));
    fraction -= i < 25 ? 0.004 : 0.009;
    estimate = observe(fraction, requests, now);
    if (i === 15) { fraction -= 0.02; observe(fraction, requests, now + 15 * MINUTE); }
    if (i > 20 && (estimate.estimateUsd == null || estimate.estimateTokens == null)) blank++;
  }
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(blank, 0);
  assert.ok(estimate.estimateUsd >= estimate.observedCostUsd / (1 - fraction) - 1e-6);
});

test('a gap after an uncheckpointed rise can still recover delayed peer usage', t => {
  const { observe, sample } = fixture(t);
  const requests = [request(BASE - 10_000)];
  observe(0.875, requests);
  requests.push(request(BASE + 10_000));
  observe(0.8125, requests, BASE + MINUTE);
  requests.push(request(BASE + MINUTE + 10_000));
  observe(0.828125, requests, BASE + 2 * MINUTE);
  observe(0.828125, requests, BASE + 3 * MINUTE - 5_000);
  assert.equal(sample().checkpoints.length, 2);

  const afterDrop = 0.8046875;
  observe(afterDrop, requests, BASE + 3 * MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.deepEqual(sample().checkpoints.map(cp => cp.fraction), [0.875, 0.8125, 0.828125, afterDrop]);

  requests.push(request(BASE + 2 * MINUTE + 10_000, true));
  const estimate = observe(afterDrop, requests, BASE + 4 * MINUTE);
  assert.equal(sample().hasRemoteGap, undefined);
  assert.equal(estimate.observedRequests, 3);
  assert.ok(Math.abs(estimate.estimateUsd - 7.8 / (0.875 - afterDrop)) < 1e-9);
});

test('quota cycle start keeps new requests when the old reset overlaps the nominal start', t => {
  const { observe } = fixture(t, { bucketId: 'gemini-5h' });
  const reset = BASE + 5 * 3_600_000;
  const requests = [request(BASE - 10_000), ...[1, 2, 3].map(i => request(BASE + i * MINUTE))];
  observe(0.4, requests, BASE + 10 * MINUTE, BASE + 12 * MINUTE);

  const estimate = observe(0.95, requests, BASE + 13 * MINUTE, reset);
  assert.equal(estimate.cycleStartMs, BASE);
  assert.equal(estimate.observedRequests, 3);
  assert.ok(Math.abs(estimate.observedCostUsd - 7.8) < 1e-9);
});

test('quota cycle start ignores same-cycle reset timestamp drift', t => {
  const { observe } = fixture(t, { bucketId: 'gemini-5h' });
  const reset = BASE + 5 * 3_600_000;
  const requests = [1, 2, 3].map(i => request(BASE + i * MINUTE));
  observe(0.95, requests, BASE + MINUTE * 60, reset - 30_000);

  const estimate = observe(0.949, requests, BASE + MINUTE * 61, reset);
  assert.equal(estimate.cycleStartMs, BASE);
  assert.equal(estimate.observedRequests, 3);
  assert.ok(Math.abs(estimate.estimateUsd - 7.8 / 0.051) < 1e-9);
});

test('quota cycle start ignores an old receipt sampled after its own reset', t => {
  const { observe } = fixture(t, { bucketId: 'gemini-5h' });
  const reset = BASE + 5 * 3_600_000;
  const requests = [1, 2, 3].map(i => request(BASE + i * MINUTE));
  observe(0.4, requests, BASE + 41 * MINUTE, BASE + 40 * MINUTE);

  const estimate = observe(0.95, requests, BASE + 42 * MINUTE, reset);
  assert.equal(estimate.cycleStartMs, BASE);
  assert.equal(estimate.observedRequests, 3);
});

test('quota cycle start keeps clipping at the last valid observation on an early reset', t => {
  const { observe } = fixture(t, { bucketId: 'gemini-5h' });
  const oldReset = 100_000;
  const newReset = 200_000;
  const oldRequests = [2_000, 3_000, 4_000].map(billedAt => request(billedAt - 1_000));
  observe(0.98, oldRequests, 5_000, oldReset);

  const estimate = observe(0.97, oldRequests, 6_000, newReset);
  assert.equal(estimate.cycleStartMs, 5_000);
  assert.equal(estimate.observedRequests, 0);
  assert.equal(estimate.estimateUsd, null);
});

test('delayed peer requests fill an unexplained mid-cycle drop after tracker reload', t => {
  const { observe, sample } = fixture(t);
  const local = [10_000, 20_000, 30_000].map(offset => request(BASE - offset));
  const peers = [10_000, 20_000, 30_000].map(offset => request(BASE + offset, true));

  observe(0.875, local);
  const delayed = observe(0.8125, local, BASE + MINUTE);
  assert.equal(delayed.estimateUsd, null);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(sample().remoteGapLocked, undefined);
  assert.deepEqual(sample().checkpoints.map(cp => cp.observedRequests), [3, 3]);

  const recovered = observe(0.8125, [...local, ...peers], BASE + 2 * MINUTE);
  assert.equal(sample().hasRemoteGap, undefined);
  assert.equal(sample().remoteGapLocked, undefined);
  assert.deepEqual(sample().checkpoints.map(cp => cp.observedRequests), [3, 6]);
  assert.equal(recovered.observedRequests, 6);
  assert.ok(Math.abs(recovered.estimateUsd - 83.2) < 1e-9);
  assert.equal(recovered.estimateTokens, 33_600_000);
});

test('successive zero-request checkpoints can recover once both receive delayed peer usage', t => {
  const { observe, sample } = fixture(t);
  observe(0.96875, []);
  observe(0.953125, [], BASE + MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(sample().remoteGapLocked, undefined);

  const prefix = request(BASE - 30_000, true);
  const peers = [10_000, 20_000, 30_000].map(offset => request(BASE + offset, true));
  observe(0.953125, [prefix], BASE + 2 * MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  const recovered = observe(0.953125, [prefix, ...peers], BASE + 3 * MINUTE);
  assert.equal(sample().hasRemoteGap, undefined);
  assert.deepEqual(sample().checkpoints.map(cp => cp.observedRequests), [1, 4]);
  assert.equal(recovered.observedRequests, 3);
  assert.ok(Math.abs(recovered.estimateUsd - 499.2) < 1e-9);
});

test('requests billed after an unexplained drop cannot clear it or calibrate the full cycle', t => {
  const { observe, sample } = fixture(t);
  const local = [10_000, 20_000, 30_000].map(offset => request(BASE - offset));
  observe(0.875, local);
  observe(0.8125, local, BASE + MINUTE);

  const later = [...local, request(BASE + MINUTE + 10_000)];
  const estimate = observe(0.8125, later, BASE + 2 * MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(sample().remoteGapLocked, undefined);
  assert.equal(estimate.estimateUsd, null);
  assert.equal(estimate.estimateTokens, null);
});

test('the gap locks only when the checkpoint needed to explain it is evicted', t => {
  const { observe, sample } = fixture(t);
  const local = [10_000, 20_000, 30_000].map(offset => request(BASE - offset));
  observe(0.9375, local);
  local.push(request(BASE + 10_000));
  observe(0.90625, local, BASE + MINUTE);
  observe(0.8125, local, BASE + 2 * MINUTE);

  for (let i = 1; i <= 14; i++) {
    const now = BASE + (2 + i) * MINUTE;
    local.push(request(now - 10_000));
    observe(0.8125 - i / 32, local, now);
  }
  assert.equal(sample().checkpoints.length, 16);
  assert.equal(sample().checkpoints[0].atMs, BASE + MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(sample().remoteGapLocked, undefined);

  local.push(request(BASE + 17 * MINUTE - 10_000));
  observe(0.8125 - 15 / 32, local, BASE + 17 * MINUTE);
  assert.equal(sample().checkpoints[0].atMs, BASE + 2 * MINUTE);
  assert.equal(sample().remoteGapLocked, true);

  const delayedPeer = request(BASE + MINUTE + 10_000, true);
  const estimate = observe(0.8125 - 15 / 32, [...local, delayedPeer], BASE + 18 * MINUTE);
  assert.equal(sample().hasRemoteGap, true);
  assert.equal(sample().remoteGapLocked, true);
  assert.equal(estimate.observedRequests, 15);
  // Local requests cost 1/32 each, so the other device no longer affects the estimate.
  assert.ok(Math.abs(estimate.estimateUsd - 32 * 2.6) < 1e-9);
});

test('sharedQuotaPool pools multi-email and unattributed SSH peer requests while default false isolates by email (#237)', t => {
  const familyPeer = (timestampMs, extra = {}) => ({
    ...request(timestampMs, true),
    accountEmail: 'family-member@example.com',
    ...extra
  });

  // 1. Default sharedQuotaPool: false continues isolating other-email and unattributed isSshPeer requests
  const isolatedDir = mkdtempSync(join(tmpdir(), 'agy-quota-isolated-'));
  t.after(() => rmSync(isolatedDir, { recursive: true, force: true }));
  const isolatedGroups = remainingFraction => [{
    buckets: [
      { bucketId: 'gemini-5h', window: '5h', remainingFraction, resetTimeMs: BASE + 4 * 3_600_000 },
      { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction, resetTimeMs: BASE + 6 * 86_400_000 }
    ]
  }];
  const local = [10_000, 20_000, 30_000].map(offset => request(BASE - offset));
  const familyPeers = [
    familyPeer(BASE + 10_000),
    familyPeer(BASE + 20_000),
    familyPeer(BASE + 30_000, { accountEmail: '', isSshPeer: true })
  ];
  const isolatedTracker = createQuotaTracker(isolatedDir);
  isolatedTracker.observe(isolatedGroups(0.875), local, RATES, BASE, EMAIL);
  const isolatedSecond = isolatedTracker.observe(isolatedGroups(0.8125), [...local, ...familyPeers], RATES, BASE + MINUTE, EMAIL);
  for (const est of isolatedSecond.estimates) {
    assert.equal(est.estimateUsd, null, 'default isolation must drop other-email and unattributed SSH peer requests');
    assert.equal(est.observedRequests, 0);
  }
  const isolatedSamples = JSON.parse(readFileSync(join(isolatedDir, 'quota-samples.json'), 'utf8'));
  assert.equal(isolatedSamples.every(s => s.hasRemoteGap === true), true);

  // Turning sharedQuotaPool on later backfills checkpoints and clears the family-group remote gap
  const recovered = createQuotaTracker(isolatedDir).observe(
    isolatedGroups(0.8125),
    [...local, ...familyPeers],
    RATES,
    BASE + 2 * MINUTE,
    EMAIL,
    { sharedQuotaPool: true }
  );
  for (const est of recovered.estimates) {
    assert.equal(est.observedRequests, 6);
    assert.ok(Math.abs(est.estimateUsd - 83.2) < 1e-9);
    assert.equal(est.estimateTokens, 33_600_000);
  }
  const recoveredSamples = JSON.parse(readFileSync(join(isolatedDir, 'quota-samples.json'), 'utf8'));
  assert.equal(recoveredSamples.every(s => s.hasRemoteGap === undefined), true);

  // 2. Opt-in sharedQuotaPool: true pools multi-email and unattributed SSH peer requests from the start without remote gap
  const pooledDir = mkdtempSync(join(tmpdir(), 'agy-quota-pooled-'));
  t.after(() => rmSync(pooledDir, { recursive: true, force: true }));
  const pooledTracker = createQuotaTracker(pooledDir);
  const firstPooled = pooledTracker.observe(
    isolatedGroups(0.875),
    local,
    RATES,
    BASE,
    EMAIL,
    { sharedQuotaPool: true }
  );
  assert.equal(firstPooled.estimates[0].observedRequests, 3);
  const secondPooled = pooledTracker.observe(
    isolatedGroups(0.8125),
    [...local, ...familyPeers],
    RATES,
    BASE + MINUTE,
    EMAIL,
    { sharedQuotaPool: true, resolveAccountEmail: req => req.accountEmail || '' }
  );
  for (const est of secondPooled.estimates) {
    assert.equal(est.observedRequests, 6);
    assert.ok(Math.abs(est.observedCostUsd - 15.6) < 1e-9);
    assert.ok(Math.abs(est.estimateUsd - 83.2) < 1e-9);
    assert.equal(est.estimateTokens, 33_600_000);
  }
  const pooledSamples = JSON.parse(readFileSync(join(pooledDir, 'quota-samples.json'), 'utf8'));
  assert.equal(pooledSamples.every(s => s.hasRemoteGap === undefined), true);

  // Turning sharedQuotaPool back off drops pooled checkpoints and isolates cleanly to EMAIL
  const backToIsolated = createQuotaTracker(pooledDir).observe(
    isolatedGroups(0.8125),
    [...local, ...familyPeers],
    RATES,
    BASE + 2 * MINUTE,
    EMAIL,
    { sharedQuotaPool: false }
  );
  for (const est of backToIsolated.estimates) {
    assert.equal(est.observedRequests, 3);
    assert.ok(Math.abs(est.observedCostUsd - 7.8) < 1e-9);
    assert.ok(Math.abs(est.estimateUsd - (7.8 / 0.1875)) < 1e-9);
  }
});

test('weeklyPaceSummary computes local 7-day linear pace across untouched, early, steady, surplus, fast, final-day, and invalid states (#285)', () => {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const now = Date.parse('2026-12-02T12:00:00Z');

  // 1. Non-weekly, missing/expired reset, invalid fraction, or untouched dummy reset -> null
  assert.equal(weeklyPaceSummary(null, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.5, resetTimeMs: now + 2 * HOUR }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', isWeekly: false, remainingFraction: 0.5, resetTimeMs: now + 3 * DAY }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs: null }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs: now - 1000 }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs: now }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: -0.1, resetTimeMs: now + 3 * DAY }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 1.1, resetTimeMs: now + 3 * DAY }, now), null);
  assert.equal(weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 1, resetTimeMs: now + 7 * DAY, description: '' }, now), null);

  // 2. Untouched (100% / >= 0.999) with valid future reset -> status 'untouched', no projection
  const untouched = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 1, resetTimeMs: now + 6 * DAY }, now);
  assert.ok(untouched);
  assert.equal(untouched.status, 'untouched');
  assert.equal(untouched.projectedDaysLeft, null);
  assert.equal(untouched.willLastUntilReset, false);

  // 3. Early (< 6h elapsed) -> status 'early', projectedDaysLeft suppressed even with heavy early spend
  const early = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.82, resetTimeMs: now + 7 * DAY - 3 * HOUR }, now);
  assert.ok(early);
  assert.equal(early.status, 'early');
  assert.equal(early.dayIndex, 1);
  assert.equal(early.totalCycleDays, 7);
  assert.equal(early.projectedDaysLeft, null);
  assert.equal(early.isFinalDay, false);

  // 4. Steady (Day 4/7: 3.5d elapsed, 3.5d left -> expected 50%, actual 48% -> delta -2%)
  const steady = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.48, resetTimeMs: now + 3.5 * DAY }, now);
  assert.ok(steady);
  assert.equal(steady.status, 'steady');
  assert.equal(steady.dayIndex, 4);
  assert.ok(Math.abs(steady.expectedRemainingFraction - 0.5) < 1e-9);
  assert.ok(Math.abs(steady.deltaFraction - (-0.02)) < 1e-9);
  assert.ok(Math.abs(steady.dailyBudgetFraction - (0.48 / 3.5)) < 1e-9);
  assert.equal(steady.isFinalDay, false);
  // used 0.52 in 3.5d -> rate 0.14857/d -> projected 3.23d (< 3.5d)
  assert.ok(Math.abs(steady.projectedDaysLeft - (0.48 / (0.52 / 3.5))) < 1e-9);
  assert.equal(steady.willLastUntilReset, false);

  // 5. Surplus (>= +5%, including exact floating-point boundary 0.35 - 0.30)
  const surplus = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.42, resetTimeMs: now + 2 * DAY }, now);
  assert.equal(surplus.status, 'surplus');
  assert.equal(surplus.dayIndex, 6);
  assert.ok(Math.abs(surplus.expectedRemainingFraction - 2 / 7) < 1e-9);
  assert.ok(surplus.deltaFraction >= 0.05);
  assert.ok(Math.abs(surplus.dailyBudgetFraction - 0.21) < 1e-9);
  assert.equal(surplus.willLastUntilReset, true);

  const surplusBoundary = weeklyPaceSummary({
    bucketId: 'gemini-weekly',
    window: 'weekly',
    remainingFraction: 0.35,
    cycleStartMs: now - 7 * DAY,
    resetTimeMs: now + 3 * DAY
  }, now);
  // 10d cycle, 3d remaining -> expected 0.30, actual 0.35 -> delta 0.35 - 0.30 = 0.04999999999999999 -> still 'surplus'!
  assert.equal(surplusBoundary.status, 'surplus');

  // 6. Fast (<= -10%, including exact floating-point boundary 0.60 - 0.70)
  const fast = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.30, resetTimeMs: now + 5 * DAY }, now);
  assert.equal(fast.status, 'fast');
  assert.equal(fast.dayIndex, 3);
  assert.ok(fast.deltaFraction <= -0.10);
  assert.ok(Math.abs(fast.dailyBudgetFraction - 0.06) < 1e-9);
  assert.ok(Math.abs(fast.projectedDaysLeft - (0.30 / (0.70 / 2))) < 1e-9);
  assert.equal(fast.willLastUntilReset, false);

  const fastBoundary = weeklyPaceSummary({
    bucketId: 'gemini-weekly',
    window: 'weekly',
    remainingFraction: 0.60,
    cycleStartMs: now - 3 * DAY,
    resetTimeMs: now + 7 * DAY
  }, now);
  // 10d cycle, 7d remaining -> expected 0.70, actual 0.60 -> delta 0.60 - 0.70 = -0.09999999999999998 -> still 'fast'!
  assert.equal(fastBoundary.status, 'fast');

  // 7. Final day (< 24h remaining): avoids >100%/day inflation, sets isFinalDay=true & dailyBudgetFraction=remainingFraction
  const finalDay = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.65, resetTimeMs: now + 6 * HOUR }, now);
  assert.equal(finalDay.isFinalDay, true);
  assert.equal(finalDay.dayIndex, 7);
  assert.equal(finalDay.dailyBudgetFraction, 0.65);
  assert.equal(finalDay.status, 'surplus');
  assert.equal(finalDay.willLastUntilReset, true);

  // 8. Low usage (< 2% used) suppresses projectedDaysLeft; tiny >= 2% usage caps projectedDaysLeft at 99
  const lowUse = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.99, resetTimeMs: now + 4 * DAY }, now);
  assert.equal(lowUse.projectedDaysLeft, null);
  const capped = weeklyPaceSummary({ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.98, resetTimeMs: now + 2 * DAY }, now);
  assert.equal(capped.projectedDaysLeft, 99);
  assert.equal(capped.willLastUntilReset, true);

  // 9. nativeSource exposes globalThis.__agyQuota.weeklyPaceSummary cleanly
  const bundle = nativeSource('https://127.0.0.1:5200', []);
  assert.doesNotThrow(() => new vm.Script(bundle));
  assert.match(bundle, /globalThis\.__agyQuota=\{weeklyPaceSummary\}/);
});
test('Issue #617: idle quota.observe polls skip rewriting quota-samples.json and quota-snapshots.json while material changes and flush persist immediately', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-idle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tracker = createQuotaTracker(dir);
  const samplesPath = join(dir, 'quota-samples.json');
  const snapshotsPath = join(dir, 'quota-snapshots.json');
  const base = Date.now();
  const reset = base + 5 * 3_600_000;
  const groups = [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-5h', remainingFraction: 0.85, resetTimeMs: reset }] }];
  const reqs = [request(base - 60_000)];

  // First observation writes initial files.
  tracker.observe(groups, reqs, RATES, base, EMAIL);
  const firstSamplesMtime = statSync(samplesPath).mtimeMs;
  const firstSnapshotsMtime = statSync(snapshotsPath).mtimeMs;

  // Repeated idle polls over 4 minutes with unchanged fraction & requests must not rewrite either file.
  for (let step = 1; step <= 4; step++) {
    await new Promise(r => setTimeout(r, 15));
    tracker.observe(groups, reqs, RATES, base + step * 60_000, EMAIL);
    assert.equal(statSync(samplesPath).mtimeMs, firstSamplesMtime, `quota-samples.json rewritten on idle poll ${step}`);
    assert.equal(statSync(snapshotsPath).mtimeMs, firstSnapshotsMtime, `quota-snapshots.json rewritten on idle poll ${step}`);
  }

  // Explicit flush on shutdown persists pending idle timestamp updates once, then becomes a no-op.
  await new Promise(r => setTimeout(r, 15));
  assert.equal(tracker.flush(base + 240_000), true);
  const flushedSamplesMtime = statSync(samplesPath).mtimeMs;
  assert.notEqual(flushedSamplesMtime, firstSamplesMtime);
  assert.equal(tracker.flush(base + 240_000), false);

  // Material fraction change writes immediately.
  await new Promise(r => setTimeout(r, 15));
  const droppedGroups = [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-5h', remainingFraction: 0.75, resetTimeMs: reset }] }];
  tracker.observe(droppedGroups, [...reqs, request(base + 250_000)], RATES, base + 260_000, EMAIL);
  assert.notEqual(statSync(samplesPath).mtimeMs, flushedSamplesMtime);
  assert.notEqual(statSync(snapshotsPath).mtimeMs, firstSnapshotsMtime);
});

test('weekly quota cycleStartMs ignores small same-cycle resetTimeMs drift without rebound while preserving real early resets', t => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const WEEK = 7 * DAY;
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-weekly-drift-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tracker = createQuotaTracker(dir);
  const nominalStart = BASE;
  const initialReset = nominalStart + WEEK;
  const driftedReset = initialReset + 2 * MINUTE;
  const earlyReqs = [1, 2, 3, 4, 5].map(i => request(nominalStart + i * HOUR));
  const laterReqs = [1, 2].map(i => request(nominalStart + 2 * DAY + i * MINUTE));

  tracker.observe(
    [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.56, resetTimeMs: initialReset }] }],
    earlyReqs,
    RATES,
    nominalStart + 2 * DAY - 30 * MINUTE,
    EMAIL
  );
  const afterDrift = tracker.observe(
    [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.55, resetTimeMs: driftedReset }] }],
    [...earlyReqs, ...laterReqs],
    RATES,
    nominalStart + 2 * DAY + 10 * MINUTE,
    EMAIL
  ).estimates[0];

  assert.equal(afterDrift.cycleStartMs, driftedReset - WEEK);
  assert.equal(afterDrift.observedRequests, 7);
  const samples = JSON.parse(readFileSync(join(dir, 'quota-samples.json'), 'utf8'));
  assert.equal(samples.length, 1);
  assert.equal(samples[0].resetTimeMs, driftedReset);

  // Real quota rebound on a +2h weekly shift still clips at previous.lastAt
  const reboundReset = driftedReset + 2 * HOUR;
  const afterRebound = tracker.observe(
    [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.96, resetTimeMs: reboundReset }] }],
    [...earlyReqs, ...laterReqs, request(nominalStart + 2 * DAY + 15 * MINUTE)],
    RATES,
    nominalStart + 2 * DAY + 20 * MINUTE,
    EMAIL
  ).estimates[0];
  assert.equal(afterRebound.cycleStartMs, nominalStart + 2 * DAY + 10 * MINUTE);
  assert.equal(afterRebound.observedRequests, 1);
});

test('removing an offline quota record is saved, keeps other accounts, and the record returns on the next reading (#842)', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-remove-snapshot-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const groups = [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs: BASE + 86_400_000 }] }];
  const tracker = createQuotaTracker(dir);
  tracker.recordSnapshot('old@example.com', groups, BASE);
  tracker.recordSnapshot('keep@example.com', groups, BASE);
  assert.equal(tracker.removeSnapshot('missing@example.com'), false);
  assert.equal(tracker.removeSnapshot(undefined), false);
  assert.equal(tracker.removeSnapshot('__proto__'), false);
  assert.equal(tracker.removeSnapshot(' OLD@example.com '), true);
  assert.deepEqual(Object.keys(tracker.snapshots(BASE)), ['keep@example.com']);

  const reopened = createQuotaTracker(dir);
  assert.deepEqual(Object.keys(reopened.snapshots(BASE)), ['keep@example.com']);
  reopened.recordSnapshot('old@example.com', groups, BASE + 1000);
  assert.deepEqual(Object.keys(createQuotaTracker(dir).snapshots(BASE)).sort(), ['keep@example.com', 'old@example.com']);
});

// Each request below costs 1% of the quota, so every correct estimate is 100 requests' worth.
const FULL_USD = 100 * 2.6;
const closeTo = (actual, expected, share, label) => assert.ok(actual != null && Math.abs(actual - expected) <= expected * share, `${label}: ${actual} should be near ${expected}`);
function restoreTracker(t) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-restore-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const start = BASE, reset = BASE + 7 * 86_400_000, requests = [];
  let tracker = createQuotaTracker(dir), now = start + 60 * MINUTE, fraction = 1;
  const read = (value = fraction) => tracker.observe(
    [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: Number(value.toFixed(6)), resetTimeMs: reset }] }],
    requests.slice(), RATES, now, EMAIL).estimates[0];
  return {
    read, requests, dir,
    get now() { return now; },
    wait(ms) { now += ms; },
    set(value) { fraction = value; },
    use(count = 1) { let last; for (let i = 0; i < count; i++) { requests.push(request(now)); now += 10 * MINUTE; fraction -= 0.01; last = read(); } return last; },
    reload() { tracker.flush(now); tracker = createQuotaTracker(dir); }
  };
}

test('a mid-cycle quota restore starts a new baseline when the reset time stays the same (#862)', t => {
  const q = restoreTracker(t);
  closeTo(q.use(40).estimateUsd, FULL_USD, 0.01, 'before the restore');
  q.set(1);
  q.wait(8 * 3_600_000);
  for (let used = 1; used <= 40; used++) {
    const estimate = q.use();
    if (used >= 3) closeTo(estimate.estimateUsd, FULL_USD, 0.01, `${used}% after the restore`);
    else assert.ok(estimate.estimateUsd == null || estimate.estimateUsd < FULL_USD * 1.01);
    if (used === 20) q.reload();
  }
});

test('a restore clears an old remote gap instead of hiding the estimate for the rest of the week (#865)', t => {
  const q = restoreTracker(t);
  q.use(10);
  q.set(0.9 - 0.06);
  q.wait(20 * MINUTE);
  q.read();
  q.use(24);
  assert.equal(JSON.parse(readFileSync(join(q.dir, 'quota-samples.json'), 'utf8')).some(row => row.hasRemoteGap), true);
  q.set(0.9966);
  q.wait(3_600_000);
  q.read();
  const estimate = q.use(8);
  closeTo(estimate.estimateUsd, 8 * 2.6 / 0.0834, 0.02, 'after the restore');
});

test('records already affected by a restore recover on the next reading (#862, #865)', t => {
  const q = restoreTracker(t);
  q.use(30);
  q.set(1);
  q.wait(3_600_000);
  q.use(10);
  q.reload();
  // Rebuild what an older version saved: one record whose curve contains the rise, without a restore marker.
  const file = join(q.dir, 'quota-samples.json');
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  const active = rows.filter(row => !row.fullMarker);
  const curve = active.flatMap(row => row.curve).sort((a, b) => a.atMs - b.atMs);
  const oldest = active.reduce((a, b) => (a.lastAt < b.lastAt ? a : b)), newest = active.find(row => row !== oldest) || oldest;
  const { clampedLastFullAt, ...row } = newest;
  writeFileSync(file, JSON.stringify([{ ...row, curve, checkpoints: oldest.checkpoints, hasRemoteGap: true, remoteGapLocked: true }]));
  const affected = createQuotaTracker(q.dir);
  q.requests.push(request(q.now));
  const estimate = affected.observe(
    [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.89, resetTimeMs: BASE + 7 * 86_400_000 }] }],
    q.requests, RATES, q.now + 10 * MINUTE, EMAIL).estimates[0];
  closeTo(estimate.estimateUsd, FULL_USD, 0.02, 'recovered');
});

test('one wrong high reading does not start a new baseline', t => {
  const q = restoreTracker(t);
  q.use(40);
  q.wait(5 * MINUTE);
  q.read(0.97);
  q.wait(5 * MINUTE);
  q.read();
  for (let i = 0; i < 25; i++) closeTo(q.use().estimateUsd, FULL_USD, 0.01, `${i + 1} requests after the wrong reading`);
});

test('quota charged a few minutes late on one device is not treated as another device (#857)', t => {
  const q = restoreTracker(t);
  q.use(20);
  let level = 0.8, estimate;
  // Five requests finish together. Two percent is charged with them, three more percent four minutes later.
  for (let round = 0; round < 12; round++) {
    for (let i = 0; i < 5; i++) q.requests.push(request(q.now + i * 1_000));
    q.wait(MINUTE);
    q.set(level - 0.02);
    q.read();
    q.wait(4 * MINUTE);
    level -= 0.05;
    q.set(level);
    estimate = q.read();
    closeTo(estimate.estimateUsd, FULL_USD, 0.01, `round ${round + 1}`);
    q.wait(20 * MINUTE);
  }
  assert.equal(JSON.parse(readFileSync(join(q.dir, 'quota-samples.json'), 'utf8')).some(row => row.hasRemoteGap || row.remoteGapLocked), false);
  // The same drop without recent local usage still counts as another device.
  q.wait(3_600_000);
  q.read();
  q.wait(4 * MINUTE);
  q.set(level - 0.03);
  q.read();
  assert.equal(JSON.parse(readFileSync(join(q.dir, 'quota-samples.json'), 'utf8')).some(row => row.hasRemoteGap), true);
});

// Readings every minute while requests run back to back and each one is charged a few minutes later.
function chargedLate(t, { delay, minutes = 200, remote = {}, usedPerRequest = 0.004 }) {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-late-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tracker = createQuotaTracker(dir), reset = BASE + 5 * 3_600_000, requests = [];
  let estimate, extra = 0;
  for (let minute = 1; minute <= minutes; minute++) {
    const now = BASE + minute * MINUTE;
    // Work comes in bursts with pauses, so many readings see a charge without a new request.
    if (minute % 5 < 3) requests.push(request(now - 5_000));
    extra += remote[minute] || 0;
    const charged = requests.filter((entry, index) => entry.timestampMs + delay(index) * MINUTE <= now).length;
    const fraction = 1 - charged * usedPerRequest - extra;
    if (fraction >= 1) continue;
    estimate = tracker.observe([{ buckets: [{ bucketId: 'gemini-5h', remainingFraction: Number(fraction.toFixed(6)), resetTimeMs: reset }] }], requests, RATES, now, EMAIL).estimates[0];
  }
  tracker.flush?.(BASE + minutes * MINUTE);
  return { estimate, rows: JSON.parse(readFileSync(join(dir, 'quota-samples.json'), 'utf8')), full: 2.6 / usedPerRequest };
}

test('late charges during steady use are not counted as another device (#885)', t => {
  // Charges arrive in groups, at most six minutes after the request.
  const { estimate, rows, full } = chargedLate(t, { delay: index => 6 - (index % 7), usedPerRequest: 0.007, minutes: 150 });
  assert.equal(rows.some(row => row.hasRemoteGap || row.remoteGapLocked), false);
  closeTo(estimate.estimateUsd, full, 0.06, 'steady use');
});

test('usage from another device is still detected during steady local use (#885)', t => {
  const { rows } = chargedLate(t, { delay: () => 2, remote: { 104: 0.15 } });
  assert.equal(rows.some(row => row.hasRemoteGap), true);
});

test('a restore that left the curve is found through the older checkpoints (#885)', t => {
  const q = restoreTracker(t);
  q.use(30);
  q.reload();
  // An older version missed the restore and kept only recent curve points, all of them after it.
  const file = join(q.dir, 'quota-samples.json');
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  q.wait(20 * 3_600_000);
  const curve = [];
  for (let i = 1; i <= 10; i++) {
    q.requests.push(request(q.now));
    q.wait(10 * MINUTE);
    curve.push({ atMs: q.now, fraction: Number((1 - i * 0.01).toFixed(6)) });
  }
  writeFileSync(file, JSON.stringify(rows.map(row => ({ ...row, curve, lastAt: q.now }))));
  const reopened = createQuotaTracker(q.dir);
  let estimate;
  for (let i = 11; i <= 40; i++) {
    q.requests.push(request(q.now));
    q.wait(10 * MINUTE);
    estimate = reopened.observe([{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: Number((1 - i * 0.01).toFixed(6)), resetTimeMs: BASE + 7 * 86_400_000 }] }],
      q.requests, RATES, q.now, EMAIL).estimates[0];
  }
  closeTo(estimate.estimateUsd, FULL_USD, 0.03, 'after passing the old level');
});
