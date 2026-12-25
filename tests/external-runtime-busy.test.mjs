import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  EXTERNAL_WORKERS_ACTIVE_REASON,
  LIVE_WORKER_NO_PID_STALE_MS,
  WAKEUP_ARMED_GRACE_MS,
  WAKEUP_BATCH_MAX_AGE_MS,
  WAKEUP_DISPATCH_STALE_MS,
  WAKEUP_SENT_GRACE_MS,
  inspectExternalRuntimeBusy,
  isExternalRuntimeBusy
} from '../lib/external-runtime-busy.mjs';

function writeJson(filePath, value) {
  mkdirSync(join(filePath, '..'), { recursive: true });
  writeFileSync(filePath, JSON.stringify(value));
}

function snapshotTree(root) {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else out.push(`${full}:${st.size}:${readFileSync(full, 'utf8')}`);
    }
  };
  walk(root);
  return out;
}

test('external-runtime-busy detects alive live-status and legacy workers without modifying files', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ext-busy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const nowMs = 1_800_000_000_000;

  assert.deepEqual(inspectExternalRuntimeBusy(dir, { now: nowMs }), {
    busy: false,
    activeWorkerCount: 0,
    activeBatchCount: 0,
    sentGraceBatchCount: 0,
    reason: ''
  });

  // 存活 PID 的新格式 live-status 记录阻塞更新。
  writeJson(join(dir, 'external-workers', 'live-status', 'codex_alive_1.json'), {
    updatedAt: nowMs - 1000,
    record: { sessionId: 'codex_alive_1', runId: 'run_1', status: 'running', pid: 12345, startedAt: nowMs - 2000, updatedAt: nowMs - 1000 }
  });
  const before = snapshotTree(dir);
  const aliveRes = inspectExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: pid => pid === 12345 });
  assert.deepEqual(aliveRes, {
    busy: true,
    activeWorkerCount: 1,
    activeBatchCount: 0,
    sentGraceBatchCount: 0,
    reason: EXTERNAL_WORKERS_ACTIVE_REASON
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: pid => pid === 12345 }), true);
  assert.deepEqual(snapshotTree(dir), before, '检测函数必须严格只读');

  // 进程异常退出（死 PID）不永久阻塞。
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: () => false }), false);

  // 同一次运行的 session 已终态时，即使 live-status 仍为 running 也不阻塞。
  writeJson(join(dir, 'external-workers', 'sessions', 'codex_alive_1.json'), {
    sessionId: 'codex_alive_1',
    runId: 'run_1',
    status: 'completed',
    startedAt: nowMs - 2000,
    finishedAt: nowMs - 500
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: () => true }), false);

  // 兼容文件 live-status.json 中存活 worker 生效，且可被 live-status/*.json 设为 null 屏蔽。
  writeJson(join(dir, 'external-workers', 'live-status.json'), {
    updatedAt: nowMs - 500,
    active: [{ sessionId: 'legacy_worker_1', runId: 'run_legacy', status: 'running', pid: 23456, startedAt: nowMs - 1000, updatedAt: nowMs - 500 }],
    recent: []
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: pid => pid === 23456 }), true);

  writeJson(join(dir, 'external-workers', 'live-status', 'legacy_worker_1.json'), {
    updatedAt: nowMs,
    record: null
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs, isPidAlive: () => true }), false);
});

test('external-runtime-busy handles workers without pid using stale heartbeat threshold', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ext-busy-nopid-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const nowMs = 1_800_000_000_000;

  writeJson(join(dir, 'external-workers', 'live-status', 'api_worker_1.json'), {
    updatedAt: nowMs - LIVE_WORKER_NO_PID_STALE_MS + 1000,
    record: { sessionId: 'api_worker_1', status: 'running', startedAt: nowMs - 5000, updatedAt: nowMs - LIVE_WORKER_NO_PID_STALE_MS + 1000 }
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), true);

  writeJson(join(dir, 'external-workers', 'live-status', 'api_worker_1.json'), {
    updatedAt: nowMs - LIVE_WORKER_NO_PID_STALE_MS - 1000,
    record: { sessionId: 'api_worker_1', status: 'running', startedAt: nowMs - LIVE_WORKER_NO_PID_STALE_MS - 5000, updatedAt: nowMs - LIVE_WORKER_NO_PID_STALE_MS - 1000 }
  });
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), false);
});

test('external-runtime-busy protects armed, dispatching, and sent grace wakeup batches while ignoring stale/acked/suppressed ones', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ext-busy-wake-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const nowMs = 1_800_000_000_000;
  const batchPath = id => join(dir, 'external-wakeup', 'batches', `${id}.json`);
  const baseBatch = (id, overrides = {}) => ({
    version: 1,
    batchId: id,
    ownerConversationId: 'conv_parent_1',
    ownerVerified: true,
    notifyOnComplete: true,
    members: [{ sessionId: 'worker_done_1', runId: 'run_w1' }],
    createdAt: nowMs - 1000,
    updatedAt: nowMs - 1000,
    ...overrides
  });

  // 1. 刚创建的 armed 批次（成员文件尚未落盘）在宽限期内阻塞。
  writeJson(batchPath('batch_new'), baseBatch('batch_new', { state: 'armed', updatedAt: nowMs - 1000 }));
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), true);
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs + WAKEUP_ARMED_GRACE_MS + 1 }), false);

  // 2. 成员刚正常完成（completed），armed 批次在宽限期内仍保护唤醒投递空窗。
  rmSync(batchPath('batch_new'));
  writeJson(join(dir, 'external-workers', 'live-status', 'worker_done_1.json'), {
    updatedAt: nowMs - 2000,
    record: { sessionId: 'worker_done_1', runId: 'run_w1', status: 'completed', finishedAt: nowMs - 2000, updatedAt: nowMs - 2000 }
  });
  writeJson(batchPath('batch_completed_grace'), baseBatch('batch_completed_grace', { state: 'armed', updatedAt: nowMs - 5000 }));
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), true);
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs + WAKEUP_ARMED_GRACE_MS + 1 }), false);

  // 3. 成员已 stale（宿主崩溃）且无存活进程时，armed 批次不永久阻塞。
  rmSync(batchPath('batch_completed_grace'));
  writeJson(join(dir, 'external-workers', 'live-status', 'worker_done_1.json'), {
    updatedAt: nowMs - 1000,
    record: { sessionId: 'worker_done_1', runId: 'run_w1', status: 'stale', finishedAt: nowMs - 1000, updatedAt: nowMs - 1000 }
  });
  writeJson(batchPath('batch_stale_member'), baseBatch('batch_stale_member', { state: 'armed', updatedAt: nowMs - 1000 }));
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), false);

  // 4. claimed / dispatching（含 question）在超时窗口内阻塞，超时后放行。
  rmSync(batchPath('batch_stale_member'));
  writeJson(batchPath('batch_q_1'), baseBatch('batch_q_1', {
    kind: 'question',
    state: 'dispatching',
    dispatchedAt: nowMs - 1000,
    updatedAt: nowMs - 1000
  }));
  assert.equal(inspectExternalRuntimeBusy(dir, { now: nowMs }).activeBatchCount, 1);
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs + WAKEUP_DISPATCH_STALE_MS + 1 }), false);

  // 5. sent 且未 acked 批次在 sentGraceMs（15s）内阻塞，超时后放行。
  rmSync(batchPath('batch_q_1'));
  writeJson(batchPath('batch_sent'), baseBatch('batch_sent', {
    state: 'sent',
    sentAt: nowMs - 2000,
    updatedAt: nowMs - 2000
  }));
  assert.equal(inspectExternalRuntimeBusy(dir, { now: nowMs }).sentGraceBatchCount, 1);
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs + WAKEUP_SENT_GRACE_MS }), false);

  // 6. acked / suppressed / 超过 24h 的批次不阻塞。
  writeJson(batchPath('batch_sent'), baseBatch('batch_sent', { state: 'acked', sentAt: nowMs - 1000, updatedAt: nowMs - 1000 }));
  writeJson(batchPath('batch_sup'), baseBatch('batch_sup', { state: 'suppressed', updatedAt: nowMs - 1000 }));
  writeJson(batchPath('batch_old'), baseBatch('batch_old', { state: 'dispatching', dispatchedAt: nowMs - WAKEUP_BATCH_MAX_AGE_MS - 1000, updatedAt: nowMs - WAKEUP_BATCH_MAX_AGE_MS - 1000 }));
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), false);

  // 7. 损坏的 JSON 和未校验 owner 的批次不会抛错也不阻塞。
  writeFileSync(batchPath('batch_corrupt'), '{bad json');
  writeJson(batchPath('batch_unverified'), baseBatch('batch_unverified', { state: 'dispatching', ownerVerified: false }));
  assert.equal(isExternalRuntimeBusy(dir, { now: nowMs }), false);
});
