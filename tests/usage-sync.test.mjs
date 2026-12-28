import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import fsPromises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { annotateCacheAnomalies, distributionDevices, summarizeDevices } from '../lib/dashboard.mjs';
import { createQuotaTracker } from '../lib/quota.mjs';
import { createSettingsStore } from '../lib/settings.mjs';
import { discoverKnownSshHosts } from '../lib/ssh-remote.mjs';
import {
  buildPeerSnapshot,
  createUsageSyncCoordinator,
  ensureDeviceIdentity,
  folderSyncWait,
  formatSyncWriteError,
  preparePeerRequests,
  readPeerSnapshots,
  readPeerSnapshotsAsync,
  resolveSyncDir,
  sanitizePeerRequest,
  SYNC_FORMAT,
  SYNC_MAX_FUTURE_SKEW_MS,
  SYNC_MAX_PEER_FILES,
  SYNC_MAX_REQUESTS,
  SYNC_SCHEMA_VERSION,
  writePeerSnapshot,
  writePeerSnapshotAsync
} from '../lib/usage-sync.mjs';
import { runSyncCli } from '../scripts/sync.mjs';

function seedConversationDb(baseDir, convId, { requestId, model, inTok, cacheTok, outTok, sec, error = '', retryError = '' }) {
  const varint = value => {
    const bytes = [];
    let n = BigInt(value);
    do {
      let b = Number(n & 127n);
      n >>= 7n;
      if (n) b |= 128;
      bytes.push(b);
    } while (n);
    return Buffer.from(bytes);
  };
  const integer = (n, value) => Buffer.concat([varint(n * 8), varint(value)]);
  const bytesField = (n, value) => {
    const buf = Buffer.from(value);
    return Buffer.concat([varint(n * 8 + 2), varint(buf.length), buf]);
  };
  const concat = (...parts) => Buffer.concat(parts);

  const convDir = join(baseDir, 'conversations');
  mkdirSync(convDir, { recursive: true });
  const db = new DatabaseSync(join(convDir, `${convId}.db`));
  try {
    db.exec('CREATE TABLE IF NOT EXISTS gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE IF NOT EXISTS steps(idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
    const reqMeta = concat(bytesField(1, 'request_id'), bytesField(2, requestId));
    const retryMeta = retryError ? bytesField(17, bytesField(3, retryError)) : Buffer.alloc(0);
    const chat = concat(
      bytesField(4, concat(integer(2, inTok), integer(3, outTok), integer(5, cacheTok))),
      bytesField(11, integer(1, 1)),
      bytesField(12, integer(1, 2)),
      retryMeta,
      bytesField(20, reqMeta),
      bytesField(21, model)
    );
    const gen = concat(bytesField(1, chat), integer(2, 1), bytesField(4, convId), ...(error ? [bytesField(5, error)] : []));
    db.prepare('INSERT OR REPLACE INTO gen_metadata(idx, data) VALUES (0, ?)').run(gen);
    const stepMeta = concat(bytesField(1, integer(1, sec)), bytesField(8, integer(1, sec + 3)));
    db.prepare('INSERT OR REPLACE INTO steps(idx, step_type, metadata) VALUES (1, 2, ?)').run(stepMeta);
  } finally {
    db.close();
  }
}

test('ensureDeviceIdentity persists stable UUID and resolves name precedence', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-sync-id-'));
  try {
    const first = ensureDeviceIdentity(dir, { env: {}, hostnameFn: () => 'HOST-A' });
    const second = ensureDeviceIdentity(dir, { env: { AGY_POWERTOOLS_DEVICE_NAME: 'ENV-NAME' }, hostnameFn: () => 'HOST-B' });
    const third = ensureDeviceIdentity(dir, { deviceName: 'Custom-PC', env: { AGY_POWERTOOLS_DEVICE_NAME: 'ENV-NAME' }, hostnameFn: () => 'HOST-B' });

    assert.equal(first.deviceId, second.deviceId);
    assert.equal(second.deviceId, third.deviceId);
    assert.equal(first.deviceName, 'HOST-A');
    assert.equal(second.deviceName, 'ENV-NAME');
    assert.equal(third.deviceName, 'Custom-PC');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('multi-machine sync merges 3 machines sharing one accountEmail, deduplicates by id, expands retryErrors, and avoids no-op rewrites', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-3pc-'));
  try {
    const sharedSyncDir = join(root, 'shared-nas-sync');
    const pc1AppDir = join(root, 'pc1', '.gemini', 'antigravity');
    const pc1DataDir = join(pc1AppDir, 'plugin_data', 'agy-powertools');
    const pc2DataDir = join(root, 'pc2', 'plugin_data');
    mkdirSync(sharedSyncDir, { recursive: true });
    mkdirSync(pc1DataDir, { recursive: true });
    mkdirSync(pc2DataDir, { recursive: true });

    const daySec = Math.floor(Date.now() / 1000) - 120;
    const nowMs = Date.now();

    // Machine 1 (PC-Perso): Desktop + CLI SQLite DBs (CLI includes a transient retryError)
    seedConversationDb(pc1AppDir, 'pc1-conv-1', {
      requestId: 'req-pc1-desktop',
      model: 'Gemini 4 Carbon (High)',
      inTok: 1000,
      cacheTok: 2000,
      outTok: 300,
      sec: daySec
    });
    seedConversationDb(join(root, 'pc1', '.gemini', 'antigravity-cli'), 'pc1-cli-1', {
      requestId: 'req-pc1-cli',
      model: 'Gemini 4 Flash',
      inTok: 400,
      cacheTok: 600,
      outTok: 100,
      sec: daySec + 10,
      retryError: '429 transient local'
    });

    // Machine 2 (PC-Boulot): writes its peer snapshot into sharedSyncDir, including one duplicate requestId + retryErrors
    const pc2Identity = ensureDeviceIdentity(pc2DataDir, { deviceName: 'PC-Boulot', env: {} });
    const pc2Requests = preparePeerRequests([
      {
        id: 'req-pc2-work',
        source: 'cli',
        conversationId: 'conv-work-1',
        timestampMs: nowMs - 30000,
        model: 'Gemini 4 Carbon (High)',
        inputTokens: 2000,
        cacheReadTokens: 3000,
        outputTokens: 500,
        status: 'success',
        error: '',
        retryErrors: ['503 peer retry'],
        accountEmail: 'user@example.com'
      },
      {
        id: 'req-pc1-desktop',
        conversationId: 'pc1-conv-1',
        timestampMs: daySec * 1000,
        model: 'Gemini 4 Carbon (High)',
        inputTokens: 9999,
        cacheReadTokens: 0,
        outputTokens: 0,
        status: 'success',
        error: '',
        retryErrors: [],
        accountEmail: 'user@example.com'
      }
    ], {
      deviceId: pc2Identity.deviceId,
      deviceName: 'PC-Boulot',
      now: nowMs
    });
    const pc2Snapshot = buildPeerSnapshot({
      deviceId: pc2Identity.deviceId,
      deviceName: 'PC-Boulot',
      requests: pc2Requests,
      now: nowMs
    });
    const write1 = writePeerSnapshot(sharedSyncDir, `device-${pc2Identity.deviceId}.json`, pc2Snapshot);
    assert.equal(write1.written, true);
    const mtime1 = statSync(write1.path).mtimeMs;
    const write2 = writePeerSnapshot(sharedSyncDir, `device-${pc2Identity.deviceId}.json`, { ...pc2Snapshot, updatedAtMs: nowMs + 5000 });
    assert.equal(write2.written, false);
    assert.equal(statSync(write1.path).mtimeMs, mtime1);

    // Machine 3 (NAS headless): collected via mocked SSH bridge
    const quota = createQuotaTracker(pc1DataDir);
    quota.recordAccount('user@example.com', daySec * 1000 - 60000, { knownAccountCount: 1 });
    const settings = createSettingsStore(pc1DataDir);
    settings.set({
      syncEnabled: true,
      syncDir: sharedSyncDir,
      syncDeviceName: 'PC-Perso',
      syncSshHosts: 'nas'
    });

    const remoteBridge = {
      async dashboard(host, { includeCli }) {
        assert.equal(host, 'nas');
        assert.equal(includeCli, settings.get().includeCliUsage);
        return {
          remoteAccount: { email: 'user@example.com', tokenMtimeMs: nowMs - 60000 },
          requests: [
            {
              id: 'req-nas-1',
              source: 'cli',
              conversationId: 'nas-conv-1',
              timestampMs: nowMs - 15000,
              model: 'Gemini 4 Neon (High)',
              inputTokens: 500,
              cacheReadTokens: 1500,
              outputTokens: 250,
              status: 'error',
              error: 'NAS timeout',
              retryErrors: ['NAS timeout', 'NAS retry 502']
            }
          ]
        };
      }
    };

    const coordinator = createUsageSyncCoordinator({
      dataDir: pc1DataDir,
      appDataDirGetter: () => pc1AppDir,
      settingsGetter: () => settings.get(),
      quotaTracker: quota,
      remoteBridge,
      env: {}
    });

    const syncRes = await coordinator.syncNow({ activeEmail: 'user@example.com', forceSsh: true, forceDashboard: true });
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.sshCollected.length, 1);

    const merged = coordinator.mergedDashboard({ force: true, activeEmail: 'user@example.com', multiAccount: false, knownAccountCount: 1 });
    assert.equal(merged.totalRequests, 4);
    assert.equal(merged.devices.length, 3);
    assert.deepEqual(merged.devices.map(d => d.deviceName).sort(), ['nas', 'PC-Boulot', 'PC-Perso'].sort());

    // Local wins on duplicate request id ('req-pc1-desktop')
    const dupRow = merged.requests.find(r => r.id === 'req-pc1-desktop');
    assert.equal(dupRow.inputTokens, 1000);
    assert.equal(dupRow.isRemotePeer, false);
    assert.equal(dupRow.source, 'app');
    assert.ok(merged.requests.filter(r => r.id !== dupRow.id).every(r => r.source === 'cli'));

    // Every request across all 3 devices keeps accountEmail 'user@example.com'
    for (const r of merged.requests) {
      assert.equal(r.accountEmail, 'user@example.com');
    }
    // Primary error + distinct retryErrors from local, shared folder peer, and SSH peer are all expanded
    assert.equal(merged.totalErrors, 4);
    assert.deepEqual(
      merged.errors.map(e => e.error).sort(),
      ['429 transient local', '503 peer retry', 'NAS retry 502', 'NAS timeout'].sort()
    );
    const peerRetryErr = merged.errors.find(e => e.id === 'req-pc2-work:retry:0');
    assert.ok(peerRetryErr);
    assert.equal(peerRetryErr.status, 'error');
    assert.equal(peerRetryErr.deviceName, 'PC-Boulot');
    assert.ok(merged.errors.every(e => e.source === 'cli'));

    // Local snapshot file was exported to sharedSyncDir without overwriting again when unchanged
    const pc1Id = coordinator.identity().deviceId;
    const localSnapshotPath = join(sharedSyncDir, `device-${pc1Id}.json`);
    const exportedPayload = JSON.parse(readFileSync(localSnapshotPath, 'utf8'));
    assert.equal(exportedPayload.format, SYNC_FORMAT);
    assert.equal(exportedPayload.schemaVersion, SYNC_SCHEMA_VERSION);
    assert.equal(exportedPayload.deviceName, 'PC-Perso');
    assert.equal(exportedPayload.requests.length, 2);
    assert.deepEqual(exportedPayload.requests.map(r => r.source), ['cli', 'app']);

    const localMtime = statSync(localSnapshotPath).mtimeMs;
    coordinator.mergedDashboard({ maxAgeMs: 5000, activeEmail: 'user@example.com' });
    await coordinator.flushPendingSync();
    assert.equal(statSync(localSnapshotPath).mtimeMs, localMtime);

    settings.set({ includeCliUsage: false });
    const desktopOnly = coordinator.mergedDashboard({ maxAgeMs: 5000 });
    assert.deepEqual(desktopOnly.requests.map(r => r.id), ['req-pc1-desktop']);
    assert.equal(desktopOnly.totalErrors, 0);
    assert.equal(desktopOnly.devices.find(d => d.deviceName === 'nas').requestCount, 0);
    await coordinator.flushPendingSync();
    const desktopSync = await coordinator.syncNow();
    assert.equal(desktopSync.localRequestCount, 1);
    assert.equal(desktopSync.sshCollected[0].requestCount, 0);
    assert.deepEqual(JSON.parse(readFileSync(localSnapshotPath, 'utf8')).requests.map(r => r.source), ['app']);
    assert.deepEqual(readPeerSnapshots([sharedSyncDir]).requests.filter(r => r.isRemotePeer && r.deviceName === 'nas'), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('privacy mode strips error messages, clears retryErrors, and hashes conversationId', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-sync-priv-'));
  try {
    const now = Date.now();
    const prepared = preparePeerRequests([
      {
        id: 'req-err-1',
        source: 'cli',
        conversationId: 'secret-company-conv-uuid',
        timestampMs: now - 1000,
        model: 'Gemini 4 Carbon (High)',
        inputTokens: 100,
        cacheReadTokens: 0,
        outputTokens: 20,
        status: 'error',
        error: 'Secret internal path C:\\work\\secret',
        retryErrors: ['Sensitive retry detail']
      }
    ], {
      deviceId: 'dev-priv-1234',
      deviceName: 'Work-PC',
      fallbackEmail: 'user@example.com',
      privacyMode: true,
      now
    });

    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].status, 'error');
    assert.equal(prepared[0].source, 'cli');
    assert.equal(prepared[0].error, '');
    assert.deepEqual(prepared[0].retryErrors, []);
    assert.match(prepared[0].conversationId, /^anon-[0-9a-f]{16}$/);
    assert.equal(prepared[0].conversationId.includes('secret-company'), false);

    const snapshot = buildPeerSnapshot({
      deviceId: 'dev-priv-1234',
      deviceName: 'Work-PC',
      privacyMode: true,
      requests: [{ ...prepared[0], error: 'sensitive existing snapshot error', retryErrors: ['sensitive retry'] }],
      now
    });
    writePeerSnapshot(dir, 'device-dev-priv-1234.json', snapshot);
    const read = readPeerSnapshots([dir], { now });
    assert.equal(read.peers.length, 1);
    assert.equal(read.peers[0].privacyMode, true);
    assert.equal(read.requests[0].source, 'cli');
    assert.equal(read.requests[0].error, '');
    assert.deepEqual(read.requests[0].retryErrors, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('annotateCacheAnomalies isolates requests and compaction resets by deviceId', () => {
  const baseMs = Date.now() - 60000;
  const crossMachine = [
    {
      id: 'm1-req-1',
      deviceId: 'pc-perso',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      timestampMs: baseMs,
      inputTokens: 1000,
      cacheReadTokens: 19000,
      outputTokens: 100,
      status: 'success'
    },
    {
      id: 'm2-req-1',
      deviceId: 'pc-boulot',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      timestampMs: baseMs + 10000,
      inputTokens: 18000,
      cacheReadTokens: 0,
      outputTokens: 100,
      status: 'success'
    }
  ];
  assert.equal(annotateCacheAnomalies(crossMachine).size, 0);

  const sameMachine = [
    crossMachine[0],
    { ...crossMachine[1], id: 'm1-req-2', deviceId: 'pc-perso' }
  ];
  const detected = annotateCacheAnomalies(sameMachine);
  assert.equal(detected.size, 1);
  assert.equal(detected.get('m1-req-2')?.kind, 'cleared');

  // Compaction on pc-perso clears pc-perso cache baseline without resetting pc-boulot
  const compactedCrossDevice = [
    crossMachine[0],
    {
      id: 'm2-warm',
      deviceId: 'pc-boulot',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      timestampMs: baseMs + 1000,
      inputTokens: 1000,
      cacheReadTokens: 19000,
      outputTokens: 100,
      status: 'success'
    },
    {
      id: 'm1-compact',
      deviceId: 'pc-perso',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      kind: 'compaction',
      role: 'compaction',
      timestampMs: baseMs + 5000,
      inputTokens: 12000,
      cacheReadTokens: 0,
      outputTokens: 600,
      status: 'success'
    },
    {
      id: 'm1-after-compact',
      deviceId: 'pc-perso',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      timestampMs: baseMs + 10000,
      inputTokens: 18000,
      cacheReadTokens: 0,
      outputTokens: 100,
      status: 'success'
    },
    {
      id: 'm2-cleared',
      deviceId: 'pc-boulot',
      conversationId: 'same-conv-id',
      model: 'Gemini 4 Carbon (High)',
      timestampMs: baseMs + 12000,
      inputTokens: 18000,
      cacheReadTokens: 0,
      outputTokens: 100,
      status: 'success'
    }
  ];
  const postCompactAnomalies = annotateCacheAnomalies(compactedCrossDevice);
  assert.equal(postCompactAnomalies.has('m1-after-compact'), false, 'pc-perso compaction must reset pc-perso baseline');
  assert.equal(postCompactAnomalies.get('m2-cleared')?.kind, 'cleared', 'pc-perso compaction must not clear pc-boulot baseline');
});

test('scripts/sync.mjs CLI supports init, set-dir, add-ssh, remove-ssh, sync, status --json, and respects multiAccount setting', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-cli-'));
  try {
    const fakeHome = join(root, 'home');
    const syncDir = join(root, 'sync-target');
    const appDataDir = join(fakeHome, '.gemini', 'antigravity');
    mkdirSync(appDataDir, { recursive: true });
    seedConversationDb(appDataDir, 'cli-test-conv', {
      requestId: 'req-cli-host',
      model: 'Gemini 4 Carbon (High)',
      inTok: 800,
      cacheTok: 1200,
      outTok: 200,
      sec: Math.floor(Date.now() / 1000) - 60
    });

    const initRes = await runSyncCli(['init', '--home', fakeHome, '--name', 'Home-PC', '--privacy', 'on', '--json'], { env: {} });
    assert.equal(initRes.payload.ok, true);
    assert.equal(initRes.payload.status.deviceName, 'Home-PC');
    assert.equal(initRes.payload.status.privacyMode, true);

    const setDirRes = await runSyncCli(['set-dir', syncDir, '--home', fakeHome, '--email', 'user@example.com', '--json'], { env: {} });
    assert.equal(setDirRes.payload.ok, true);
    assert.equal(setDirRes.payload.status.enabled, true);
    assert.equal(setDirRes.payload.localRequestCount, 1);

    const addSshRes = await runSyncCli(['add-ssh', 'nas-tailscale', '--home', fakeHome, '--json'], { env: {} }).catch(err => ({ error: err }));
    // Remote SSH won't connect in test, or reports ok:false; either way host is saved in settings
    assert.ok(addSshRes);
    const statusAfterAdd = await runSyncCli(['status', '--home', fakeHome, '--json'], { env: {} });
    assert.deepEqual(statusAfterAdd.payload.status.sshHosts, ['nas-tailscale']);

    const remSshRes = await runSyncCli(['remove-ssh', 'nas-tailscale', '--home', fakeHome, '--json'], { env: {} });
    assert.deepEqual(remSshRes.payload.status.sshHosts, []);

    const syncRes = await runSyncCli(['sync', '--home', fakeHome, '--email', 'user@example.com', '--json'], { env: {} });
    assert.equal(syncRes.payload.ok, true);
    assert.equal(JSON.stringify(syncRes.payload).includes('\u00b7'), false);
    const exportRes = await runSyncCli(['export', '--home', fakeHome, '--email', 'user@example.com', '--json'], { env: {} });
    assert.equal(exportRes.payload.ok, true);
    assert.equal(exportRes.payload.localRequestCount, 1);

    // Multi-account mode enabled in settings must prevent CLI sync from stamping fallback email on unattributed requests
    const dataDir = join(appDataDir, 'plugin_data', 'agy-powertools');
    const cliDataDir = join(root, 'custom-cli-profile');
    seedConversationDb(cliDataDir, 'cli-session', {
      requestId: 'req-agy-cli', model: 'Gemini 4 Flash', inTok: 100, cacheTok: 0, outTok: 20,
      sec: Math.floor(Date.now() / 1000) - 30
    });
    const options = ['export', '--home', fakeHome, '--json'];
    const env = { ANTIGRAVITY_CLI_DATA_DIR: cliDataDir };
    assert.equal((await runSyncCli(options, { env })).payload.localRequestCount, 2);
    const settings = createSettingsStore(dataDir);
    settings.set({ includeCliUsage: false, multiAccount: true });
    const disabledExport = (await runSyncCli(options, { env })).payload;
    assert.equal(disabledExport.localRequestCount, 1);
    assert.deepEqual(JSON.parse(readFileSync(disabledExport.exported.path, 'utf8')).requests.map(r => r.source), ['app']);
    const multiRes = await runSyncCli(['sync', '--home', fakeHome, '--json'], { env: {} });
    assert.equal(multiRes.payload.ok, true);

    const promptRes = await runSyncCli(['prompt', '--home', fakeHome, '--dir', syncDir, '--ssh', 'nas-tailscale', '--privacy', 'on', '--json'], { env: {} });
    assert.equal(promptRes.payload.ok, true);
    assert.match(promptRes.payload.prompt, /SYNC_AGENT\.md/);
    assert.match(promptRes.payload.prompt, /--ssh "nas-tailscale"/);
    assert.match(promptRes.payload.prompt, /--privacy on/);
    assert.equal(promptRes.payload.prompt.includes('\u00b7'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI saves disabled folder and SSH settings without publishing or starting SSH', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-cli-disabled-'));
  const appDataDir = join(root, 'app-data');
  const dataDir = join(root, 'plugin-data');
  const syncDir = join(root, 'shared');
  const settings = createSettingsStore(dataDir);
  const options = ['--home', root, '--data-dir', dataDir, '--app-data-dir', appDataDir, '--json'];
  const spawn = t.mock.method(childProcess, 'spawn', () => { throw new Error('Unexpected SSH spawn'); });
  syncBuiltinESMExports();
  try {
    ensureDeviceIdentity(dataDir);
    settings.set({ syncEnabled: true, syncSshHosts: 'existing-host' });

    const { payload: folder } = await runSyncCli(['set-dir', syncDir, '--disable', ...options], { env: {} });
    assert.deepEqual(Object.keys(folder).sort(), ['command', 'ok', 'status']);
    assert.equal(folder.ok, true);
    assert.equal(folder.command, 'set-dir');
    assert.equal(folder.status.enabled, false);
    assert.equal(settings.get().syncDir, syncDir);
    assert.equal(settings.get().syncEnabled, false);

    settings.set({ syncEnabled: true });
    const { payload: ssh } = await runSyncCli(['add-ssh', 'new-host', '--disable', ...options], { env: {} });
    assert.deepEqual(Object.keys(ssh).sort(), ['command', 'ok', 'status']);
    assert.equal(ssh.ok, true);
    assert.equal(ssh.command, 'add-ssh');
    assert.equal(ssh.status.enabled, false);
    assert.deepEqual(ssh.status.sshHosts, ['existing-host', 'new-host']);
    assert.equal(settings.get().syncSshHosts, 'existing-host, new-host');
    assert.equal(settings.get().syncEnabled, false);

    for (const command of ['sync', 'export']) {
      const { payload } = await runSyncCli([command, ...options], { env: {} });
      assert.equal(payload.command, command);
      assert.equal(payload.ok, false);
      assert.equal(payload.skipped, true);
      assert.equal(payload.status.enabled, false);
      assert.match(payload.status.lastError, /disabled/i);
    }
    assert.equal(spawn.mock.callCount(), 0);
    assert.equal(statSafeExists(syncDir), false);
    assert.equal(statSafeExists(join(dataDir, 'sync-peers')), false);
  } finally {
    spawn.mock.restore();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});

test('syncNow skips disabled sync before reading telemetry or connecting to SSH', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-disabled-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const syncDir = join(root, 'shared');
  const dataDir = join(root, 'plugin-data');
  ensureDeviceIdentity(dataDir);
  const appDataDirGetter = t.mock.fn(() => '');
  const dashboard = t.mock.fn(async () => ({ requests: [] }));
  const coordinator = createUsageSyncCoordinator({
    dataDir,
    appDataDirGetter,
    settingsGetter: () => ({ syncEnabled: false, syncDir, syncSshHosts: 'nas' }),
    remoteBridge: { dashboard },
    env: {},
    home: root
  });

  const result = await coordinator.syncNow();
  assert.equal(result.ok, false);
  assert.equal(result.skipped, true);
  assert.equal(result.status.enabled, false);
  assert.equal(result.status.lastSyncedAtMs, 0);
  assert.deepEqual(result.sshCollected, []);
  assert.equal(appDataDirGetter.mock.callCount(), 0);
  assert.equal(dashboard.mock.callCount(), 0);
  assert.equal(statSafeExists(syncDir), false);
  assert.equal(statSafeExists(join(dataDir, 'sync-peers')), false);
});

for (const change of ['disabling sync', 'enabling privacy', 'excluding CLI usage']) {
  test(`manual and background exports serialize when ${change}`, { timeout: 20000 }, async t => {
    const root = mkdtempSync(join(tmpdir(), 'agy-sync-export-race-'));
    const dataDir = join(root, 'plugin-data');
    const appDataDir = join(root, 'app-data');
    const syncDir = join(root, 'shared');
    const settings = createSettingsStore(dataDir);
    const staged = Promise.withResolvers();
    const releaseWrite = Promise.withResolvers();
    const originalWrite = fsPromises.writeFile;
    const writes = [];
    const rename = t.mock.method(fsPromises, 'rename');
    const deviceFilePrefix = join(syncDir, 'device-');
    const publishedSnapshots = () => rename.mock.calls.filter(({ arguments: [, target] }) =>
      target.startsWith(deviceFilePrefix) && target.endsWith('.json'));
    const write = t.mock.method(fsPromises, 'writeFile', async (path, contents, options) => {
      await originalWrite(path, contents, options);
      if (!path.startsWith(syncDir) || !path.endsWith('.tmp')) return;
      writes.push(JSON.parse(contents));
      if (writes.length === 1) {
        staged.resolve();
        await releaseWrite.promise;
      }
    });
    syncBuiltinESMExports();
    const emailAt = t.mock.fn(() => '');
    const coordinator = createUsageSyncCoordinator({
      dataDir,
      appDataDirGetter: () => appDataDir,
      settingsGetter: () => settings.get(),
      quotaTracker: { emailAt },
      env: { ANTIGRAVITY_CLI_DATA_DIR: join(root, 'cli-data') },
      home: root
    });
    let manual;
    try {
      settings.set({ syncEnabled: true, syncDir });
      seedConversationDb(appDataDir, 'private-conversation', {
        requestId: 'private-request',
        model: 'Gemini 4 Flash',
        inTok: 100,
        cacheTok: 200,
        outTok: 50,
        sec: Math.floor(Date.now() / 1000) - 60
      });
      seedConversationDb(join(root, 'cli-data'), 'cli-conversation', {
        requestId: 'cli-request', model: 'Gemini 4 Flash', inTok: 10, cacheTok: 0, outTok: 10,
        sec: Math.floor(Date.now() / 1000) - 120
      });
      coordinator.mergedDashboard();
      await staged.promise;
      assert.equal(writes[0].requests[0].conversationId, 'private-conversation');
      assert.deepEqual(writes[0].requests.map(r => r.source), ['app', 'cli']);

      if (change === 'enabling privacy') settings.set({ syncPrivacyMode: true });
      if (change === 'excluding CLI usage') settings.set({ includeCliUsage: false });
      const beforeManual = emailAt.mock.callCount();
      manual = coordinator.syncNow();
      await Promise.resolve();
      assert.equal(emailAt.mock.callCount(), beforeManual, 'manual snapshot must wait for the staged background write');
      if (change === 'disabling sync') settings.set({ syncEnabled: false });

      releaseWrite.resolve();
      const result = await manual;
      await coordinator.flushPendingSync();
      const files = readdirSync(syncDir);
      if (change === 'disabling sync') {
        assert.equal(result.skipped, true);
        assert.equal(result.status.enabled, false);
        assert.equal(result.status.lastSyncedAtMs, 0);
        assert.equal(writes.length, 1);
        assert.equal(publishedSnapshots().length, 0);
        assert.deepEqual(files, []);
      } else {
        assert.equal(result.ok, true);
        assert.equal(writes.length, 2);
        assert.equal(publishedSnapshots().length, 1, 'only the snapshot using current settings may be published');
        assert.deepEqual(files, [`device-${result.status.deviceId}.json`]);
        const snapshot = JSON.parse(readFileSync(join(syncDir, files[0]), 'utf8'));
        if (change === 'enabling privacy') {
          assert.equal(snapshot.privacyMode, true);
          assert.match(snapshot.requests[0].conversationId, /^anon-[0-9a-f]{16}$/);
        } else {
          assert.deepEqual(snapshot.requests.map(r => r.source), ['app']);
        }
        assert.equal(statSafeExists(result.exported.path), true);
      }
    } finally {
      releaseWrite.resolve();
      await Promise.allSettled([manual, coordinator.flushPendingSync()]);
      rename.mock.restore();
      write.mock.restore();
      syncBuiltinESMExports();
      rmSync(root, { recursive: true, force: true });
    }
  });
}

test('disabling sync during an SSH collection skips both peer writes and later hosts', { timeout: 5000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-ssh-disabled-'));
  const dataDir = join(root, 'plugin-data');
  const syncDir = join(root, 'shared');
  const settings = createSettingsStore(dataDir);
  settings.set({ syncEnabled: true, syncDir, syncSshHosts: 'nas, later-host' });
  const started = Promise.withResolvers();
  const remoteResult = Promise.withResolvers();
  const dashboard = t.mock.fn(async host => {
    if (host === 'nas') started.resolve();
    return remoteResult.promise;
  });
  const coordinator = createUsageSyncCoordinator({
    dataDir,
    settingsGetter: () => settings.get(),
    remoteBridge: { dashboard },
    env: {},
    home: root
  });
  try {
    coordinator.mergedDashboard();
    await started.promise;
    settings.set({ syncEnabled: false });
    remoteResult.resolve({ requests: [] });
    await coordinator.flushPendingSync();

    assert.deepEqual(dashboard.mock.calls.map(call => call.arguments), [['nas', { force: false, includeCli: true }]]);
    assert.equal(statSafeExists(join(dataDir, 'sync-peers')), false);
    if (statSafeExists(syncDir)) assert.ok(readdirSync(syncDir).every(file => !file.startsWith('ssh-')));
  } finally {
    remoteResult.resolve({ requests: [] });
    await coordinator.flushPendingSync();
    rmSync(root, { recursive: true, force: true });
  }
});

test('manual peer refresh bypasses folder cooldown, bounds the wait and leaves SSH in the background', { timeout: 5000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-manual-refresh-'));
  const syncDir = join(root, 'shared');
  const releaseFolder = Promise.withResolvers();
  const releaseSsh = Promise.withResolvers();
  const remoteDashboard = t.mock.fn(async () => ({ requests: [] }));
  const coordinator = createUsageSyncCoordinator({
    dataDir: join(root, 'plugin-data'),
    settingsGetter: () => ({ syncEnabled: true, syncDir, syncSshHosts: 'nas' }),
    remoteBridge: { dashboard: remoteDashboard },
    folderSyncCooldownMs: 60_000,
    home: root
  });
  let readdir;
  try {
    await coordinator.syncNow();
    const deviceId = 'fresh-peer';
    const requests = [{ id: 'new-request', deviceId, status: 'success', timestampMs: Date.now() - 1000 }];
    writePeerSnapshot(syncDir, `device-${deviceId}.json`, buildPeerSnapshot({ deviceId, deviceName: deviceId, requests }));
    assert.equal(coordinator.mergedDashboard().requests.length, 0);
    assert.equal(remoteDashboard.mock.callCount(), 1);

    const originalReaddir = fsPromises.readdir;
    readdir = t.mock.method(fsPromises, 'readdir', async (path, ...args) => {
      if (path === syncDir) await releaseFolder.promise;
      return originalReaddir(path, ...args);
    });
    syncBuiltinESMExports();
    const timedOut = await coordinator.refreshPeers({ peerReadTimeoutMs: 20 });
    assert.deepEqual(timedOut.requests, []);
    const pending = coordinator.refreshPeers();
    releaseFolder.resolve();
    assert.deepEqual((await pending).requests.map(r => r.id), ['new-request']);
    assert.equal(readdir.mock.calls.filter(call => call.arguments[0] === syncDir).length, 1);

    remoteDashboard.mock.mockImplementation(() => releaseSsh.promise);
    const refreshed = coordinator.mergedDashboard({ force: true });
    assert.deepEqual(refreshed.requests.map(r => r.id), ['new-request']);
    assert.equal(refreshed.syncStatus.sshSyncing, true);
    assert.deepEqual(remoteDashboard.mock.calls.at(-1).arguments, ['nas', { force: true, includeCli: true }]);
  } finally {
    releaseFolder.resolve();
    releaseSsh.resolve({ requests: [] });
    await coordinator.flushPendingSync();
    readdir?.mock.restore();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});

test('forced merged dashboard and syncNow reread recent local conversations with pinned stamps', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-active-refresh-'));
  const appDataDir = join(root, 'app-data');
  const syncDir = join(root, 'shared');
  const coordinator = createUsageSyncCoordinator({
    dataDir: join(root, 'plugin-data'),
    appDataDirGetter: () => appDataDir,
    settingsGetter: () => ({ syncEnabled: true, syncDir }),
    home: root
  });
  t.after(async () => {
    await coordinator.flushPendingSync();
    rmSync(root, { recursive: true, force: true });
  });
  const sec = Math.floor(Date.now() / 1000) - 60;
  const seed = inTok => {
    seedConversationDb(appDataDir, 'conversation', { requestId: 'request', model: 'Gemini', inTok, cacheTok: 0, outTok: 50, sec });
    utimesSync(join(appDataDir, 'conversations', 'conversation.db'), sec, sec);
  };
  seed(100);
  assert.equal(coordinator.mergedDashboard().requests[0].inputTokens, 100);
  seed(110);
  assert.equal(coordinator.mergedDashboard({ force: true }).requests[0].inputTokens, 110);
  seed(120);
  const result = await coordinator.syncNow({ forceDashboard: true, forceSsh: false });
  assert.equal(result.ok, true);
  const snapshot = JSON.parse(readFileSync(result.exported.path, 'utf8'));
  assert.equal(snapshot.requests[0].inputTokens, 120);
});

test('discoverKnownSshHosts collects unique valid hosts from ssh_windows.json, app_storage.json, and ~/.ssh/config', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-ssh-discover-'));
  try {
    const userDataDir = join(root, 'Antigravity');
    const home = join(root, 'home');
    mkdirSync(userDataDir, { recursive: true });
    mkdirSync(join(home, '.ssh'), { recursive: true });

    writeFileSync(join(userDataDir, 'ssh_windows.json'), JSON.stringify({
      windows: [{ host: 'nas-tailscale' }, { host: '-bad-host' }]
    }));
    writeFileSync(join(userDataDir, 'app_storage.json'), JSON.stringify({
      'ssh.recentConnections': JSON.stringify([{ host: 'work-vps' }, { host: 'nas-tailscale' }])
    }));
    writeFileSync(join(home, '.ssh', 'config'), [
      '# Commented host',
      'Host * !bastion *.internal',
      'Host nas-tailscale media-nas # trailing comment',
      '  User macu',
      'Host db;bad'
    ].join('\n'));

    const discovered = discoverKnownSshHosts({ userDataDir, home });
    assert.deepEqual(discovered, ['nas-tailscale', 'work-vps', 'media-nas']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('summarizeDevices and distributionDevices aggregate usage by device, exclude compaction/checkpoint from speed, and group overflow under __other__', () => {
  const devices = [
    { deviceId: 'dev-1', deviceName: 'PC-Maison', isLocal: true },
    { deviceId: 'dev-2', deviceName: 'ZimaOS', isLocal: false }
  ];
  const requests = [
    { id: 'r1', deviceId: 'dev-1', deviceName: 'PC-Maison', inputTokens: 500, cacheReadTokens: 1000, outputTokens: 200, costUsd: 0.5, streamingMs: 4000, durationMs: 4500, tpsDurationMs: 4000, tps: 50, wholeTps: 44.4, tpsMode: 'stream' },
    { id: 'r1-compact', deviceId: 'dev-1', deviceName: 'PC-Maison', kind: 'compaction', role: 'compaction', inputTokens: 1000, cacheReadTokens: 0, outputTokens: 200, costUsd: 0.1, durationMs: 200, tpsDurationMs: 200, tps: 1000, wholeTps: 1000, tpsMode: 'whole' },
    { id: 'r2', deviceId: 'dev-2', deviceName: 'ZimaOS', isRemotePeer: true, inputTokens: 300, cacheReadTokens: 700, outputTokens: 100, costUsd: 0.25 },
    { id: 'r3', deviceId: 'dev-2', deviceName: 'ZimaOS', isRemotePeer: true, inputTokens: 200, cacheReadTokens: 200, outputTokens: 50, costUsd: 0.1 },
    { id: 'r4', deviceId: 'dev-3', deviceName: 'PC-3', inputTokens: 100, cacheReadTokens: 0, outputTokens: 20, costUsd: 0.05 },
    { id: 'r5', deviceId: 'dev-4', deviceName: 'PC-4', inputTokens: 90, cacheReadTokens: 0, outputTokens: 10, costUsd: 0.04 },
    { id: 'r6', deviceId: 'dev-5', deviceName: 'PC-5', inputTokens: 80, cacheReadTokens: 0, outputTokens: 10, costUsd: 0.03 },
    { id: 'r7', deviceId: 'dev-6', deviceName: 'PC-6', inputTokens: 70, cacheReadTokens: 0, outputTokens: 10, costUsd: 0.02 }
  ];

  const stats = summarizeDevices(requests, devices);
  assert.equal(stats.length, 6);
  assert.equal(stats[0].id, 'dev-1');
  assert.equal(stats[0].isLocal, true);
  assert.equal(stats[0].tokens, 2900);
  assert.equal(stats[0].requests, 2);
  // Compaction request (1000 tok/s) must be excluded from avgTps and peakTps
  assert.equal(stats[0].avgTps, 50);
  assert.equal(stats[0].peakTps, 50);
  assert.equal(stats[1].id, 'dev-2');
  assert.equal(stats[1].isLocal, false);
  assert.equal(stats[1].tokens, 1550);
  assert.equal(stats[1].requests, 2);

  const dist = distributionDevices(stats, 5);
  assert.equal(dist.length, 6);
  assert.equal(dist[5].id, '__other__');
  assert.equal(dist[5].tokens, 80);
  assert.equal(dist[5].requests, 1);
  assert.ok(Math.abs(dist[5].cost - 0.02) < 1e-9);
  assert.equal(stats[0].cacheHitPercent, 40);
});

test('formatSyncWriteError, mergedDashboard single-account fallbackEmail, and in-memory export cache work', async () => {
  assert.match(formatSyncWriteError({ code: 'EPERM', message: 'raw eperm' }, 'Y:\\antigravity-sync'), /read-only/i);
  assert.match(formatSyncWriteError({ code: 'ENOENT', message: 'missing' }, 'Y:\\antigravity-sync'), /unavailable/i);

  const root = mkdtempSync(join(tmpdir(), 'agy-sync-cache-'));
  try {
    const syncDir = join(root, 'shared');
    const dataDir = join(root, 'plugin-data');
    const appDataDir = join(root, 'app-data');
    mkdirSync(syncDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(appDataDir, { recursive: true });

    seedConversationDb(appDataDir, 'conv-local', {
      requestId: 'req-local-1',
      model: 'MODEL_PLACEHOLDER_M47',
      inTok: 400,
      cacheTok: 600,
      outTok: 200,
      sec: Math.floor(Date.now() / 1000) - 120
    });

    const settings = createSettingsStore(dataDir);
    settings.set({ syncEnabled: true, syncDir, syncDeviceName: 'Cache-PC' });
    const quota = createQuotaTracker(dataDir);
    const coordinator = createUsageSyncCoordinator({
      dataDir,
      appDataDirGetter: () => appDataDir,
      settingsGetter: () => settings.get(),
      quotaTracker: quota,
      folderSyncCooldownMs: 0,
      env: {},
      home: root
    });

    const first = coordinator.mergedDashboard({
      maxAgeMs: 0,
      activeEmail: 'solo@example.com',
      multiAccount: false,
      knownAccountCount: 1
    });
    assert.equal(first.totalRequests, 1);
    await coordinator.flushPendingSync();
    const afterFlush = coordinator.mergedDashboard({
      maxAgeMs: 5000,
      activeEmail: 'solo@example.com',
      multiAccount: false,
      knownAccountCount: 1
    });
    assert.equal(afterFlush.syncStatus.lastError, '');

    const identity = coordinator.identity();
    const snapPath = join(syncDir, `device-${identity.deviceId}.json`);
    const snap1 = JSON.parse(readFileSync(snapPath, 'utf8'));
    assert.equal(snap1.requests.length, 1);
    assert.equal(snap1.requests[0].accountEmail, 'solo@example.com');

    // Remove exported file on disk and verify passive mergedDashboard hits in-memory contentSig cache without rewriting
    rmSync(snapPath);
    coordinator.mergedDashboard({
      maxAgeMs: 5000,
      activeEmail: 'solo@example.com',
      multiAccount: false,
      knownAccountCount: 1
    });
    await coordinator.flushPendingSync();
    assert.equal(statSafeExists(snapPath), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('disabled sync strict zero-I/O (no hostname, no device.json, no SSH scan), async status, and multi-account isolation', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-zeroio-'));
  try {
    const syncDir = join(root, 'shared');
    const dataDir = join(root, 'plugin-data');
    const appDataDir = join(root, 'app-data');
    mkdirSync(syncDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(appDataDir, { recursive: true });

    seedConversationDb(appDataDir, 'conv-zero', {
      requestId: 'req-zero-1',
      model: 'Gemini 4 Flash',
      inTok: 100,
      cacheTok: 200,
      outTok: 50,
      sec: Math.floor(Date.now() / 1000) - 60
    });

    const settings = createSettingsStore(dataDir);
    const quota = createQuotaTracker(dataDir);
    quota.recordAccount('acct-a@example.com', Date.now() - 120000, { knownAccountCount: 2 });
    quota.recordAccount('acct-b@example.com', Date.now() - 60000, { knownAccountCount: 2 });

    let sshDiscoverCalls = 0;
    let hostnameCalls = 0;
    const coordinator = createUsageSyncCoordinator({
      dataDir,
      appDataDirGetter: () => appDataDir,
      settingsGetter: () => settings.get(),
      quotaTracker: quota,
      hostnameFn: () => { hostnameCalls++; return 'ZERO-IO-HOST'; },
      discoverSshHosts: () => { sshDiscoverCalls++; return ['nas']; },
      folderSyncCooldownMs: 0,
      env: {},
      home: root
    });

    // 1. Disabled: mergedDashboard short-circuits BEFORE ensureDeviceIdentity / hostname / SSH discovery
    const disabledDash = coordinator.mergedDashboard({ maxAgeMs: 5000, activeEmail: 'acct-b@example.com' });
    assert.equal(disabledDash.syncStatus, null);
    assert.equal(statSafeExists(join(dataDir, 'device.json')), false);
    assert.equal(hostnameCalls, 0, 'mergedDashboard must not invoke hostnameFn while disabled');
    assert.equal(sshDiscoverCalls, 0);

    // status() is async and does NOT scan SSH hosts or write device.json while syncEnabled is false
    const stDisabledPromise = coordinator.status();
    assert.ok(stDisabledPromise instanceof Promise, 'status() must be async');
    const stDisabled = await stDisabledPromise;
    assert.equal(stDisabled.enabled, false);
    assert.deepEqual(stDisabled.discoveredSshHosts, []);
    assert.equal(sshDiscoverCalls, 0, 'status() must not scan SSH config while disabled');
    assert.equal(statSafeExists(join(dataDir, 'device.json')), false);

    // 2. Enabled + multiAccount: status() scans SSH on demand, and remote peer with empty accountEmail must NOT inherit local quota.emailAt()
    settings.set({ syncEnabled: true, syncDir, syncDeviceName: 'Local-PC' });
    const now = Date.now();
    const remoteSnap = buildPeerSnapshot({
      deviceId: 'remote-dev-9',
      deviceName: 'Remote-Work',
      requests: [
        {
          id: 'req-remote-unowned',
          conversationId: 'conv-rem-1',
          timestampMs: now - 30000,
          model: 'Gemini 4 Carbon (High)',
          inputTokens: 100,
          cacheReadTokens: 0,
          outputTokens: 10,
          status: 'success',
          accountEmail: ''
        }
      ],
      now
    });
    writePeerSnapshot(syncDir, 'device-remote-dev-9.json', remoteSnap);

    const stEnabled = await coordinator.status({ peerReadTimeoutMs: 3000 });
    assert.equal(stEnabled.enabled, true);
    assert.deepEqual(stEnabled.discoveredSshHosts, ['nas']);
    assert.equal(sshDiscoverCalls, 1);
    assert.equal(stEnabled.peers.length, 1);

    await coordinator.syncNow({ activeEmail: 'acct-b@example.com', forceDashboard: false, multiAccount: true, knownAccountCount: 2 });
    const merged = coordinator.mergedDashboard({
      maxAgeMs: 5000,
      activeEmail: 'acct-b@example.com',
      multiAccount: true,
      knownAccountCount: 2
    });
    assert.equal(sshDiscoverCalls, 1, 'mergedDashboard must not re-run discoverSshHosts');
    const remoteRow = merged.requests.find(r => r.id === 'req-remote-unowned');
    assert.ok(remoteRow);
    assert.equal(remoteRow.accountEmail, '');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('resolveSyncDir, peer sanitization/caps, future timestamp guard, compaction kind preservation, fileCache mtimeMs:size, and symlink ancestor validation harden sync', () => {
  // Path validation
  assert.equal(resolveSyncDir('\\\\.\\C:\\sync', { home: '/tmp/home', env: {} }), '');
  assert.equal(resolveSyncDir('\\\\?\\C:\\sync', { home: '/tmp/home', env: {} }), '');
  assert.equal(resolveSyncDir('~/../escape', { home: '/tmp/home', env: {} }), '');
  assert.equal(resolveSyncDir('C:\\sync\\..\\escape', { home: 'C:\\Users\\test', env: {} }), '');
  assert.equal(resolveSyncDir('bad\x00dir', { home: '/tmp/home', env: {} }), '');
  assert.ok(resolveSyncDir('~/shared-agy', { home: join(tmpdir(), 'custom-home'), env: {} }).endsWith('shared-agy'));

  const now = Date.now();
  // Field allowlist + clamping + kind validation
  const sanitized = sanitizePeerRequest({
    id: 'req-sec-1',
    timestampMs: now - 1000,
    model: 'Gemini 4 Neon',
    kind: 'compaction',
    role: 'compaction',
    inputTokens: 50,
    cacheReadTokens: 100,
    outputTokens: 25,
    status: 'bogus_status',
    tpsMode: 'hacked',
    evilExtraProp: 'should-be-stripped',
    __proto__: { polluted: true }
  }, { deviceId: 'peer-1', deviceName: 'Peer-1', cutoff: 0, maxTimestampMs: now + SYNC_MAX_FUTURE_SKEW_MS });
  assert.equal(sanitized.status, 'recorded');
  assert.equal(sanitized.tpsMode, null);
  assert.equal(sanitized.kind, 'compaction');
  assert.equal(sanitized.role, 'compaction');
  assert.equal(Object.hasOwn(sanitized, 'evilExtraProp'), false);
  assert.equal(Object.hasOwn(sanitized, 'polluted'), false);
  assert.equal(sanitized.isRemotePeer, true);
  assert.equal(sanitized.source, 'app');

  // Bogus kind is omitted; future-dated timestamps beyond max skew are rejected
  const bogusKind = sanitizePeerRequest({
    id: 'req-bogus-kind',
    timestampMs: now - 500,
    model: 'Gemini 4 Neon',
    kind: 'injected',
    source: 'injected'
  }, { deviceId: 'peer-1', deviceName: 'Peer-1', cutoff: 0, maxTimestampMs: now + SYNC_MAX_FUTURE_SKEW_MS });
  assert.equal(Object.hasOwn(bogusKind, 'kind'), false);
  assert.equal(bogusKind.source, 'app');

  const farFuture = sanitizePeerRequest({
    id: 'req-future',
    timestampMs: now + SYNC_MAX_FUTURE_SKEW_MS + 60_000,
    model: 'Gemini 4 Neon',
    inputTokens: 100
  }, { deviceId: 'peer-1', deviceName: 'Peer-1', cutoff: 0, maxTimestampMs: now + SYNC_MAX_FUTURE_SKEW_MS });
  assert.equal(farFuture, null, 'Future-dated peer request must be rejected');

  const preparedFuture = preparePeerRequests([
    { id: 'ok-1', timestampMs: now - 1000, model: 'Gemini 4 Flash', kind: 'checkpoint', role: 'checkpoint', inputTokens: 10, source: 'injected' },
    { id: 'future-1', timestampMs: now + SYNC_MAX_FUTURE_SKEW_MS + 1000, model: 'Gemini 4 Flash', inputTokens: 10 }
  ], { deviceId: 'peer-1', deviceName: 'Peer-1', now });
  assert.equal(preparedFuture.length, 1);
  assert.equal(preparedFuture[0].id, 'ok-1');
  assert.equal(preparedFuture[0].source, 'app');
  assert.equal(preparedFuture[0].kind, 'checkpoint');

  const root = mkdtempSync(join(tmpdir(), 'agy-sync-hard-'));
  try {
    // Peer file count cap + mtimeMs:size cache
    const peerDir = join(root, 'peers');
    mkdirSync(peerDir, { recursive: true });
    for (let i = 0; i < 4; i++) {
      writePeerSnapshot(peerDir, `device-peer-${i}.json`, buildPeerSnapshot({
        deviceId: `peer-id-${i}`,
        deviceName: `Peer-${i}`,
        requests: [{ id: `r-${i}`, timestampMs: now - i * 1000, model: 'Gemini 4 Flash', inputTokens: 10, outputTokens: 5, status: 'success' }],
        now: now - i * 1000
      }));
    }
    const cache = new Map();
    const res1 = readPeerSnapshots([peerDir], { fileCache: cache, maxFilesPerDir: 2, now });
    assert.equal(res1.peers.length, 2);
    assert.equal(cache.size, 2);
    const res2 = readPeerSnapshots([peerDir], { fileCache: cache, maxFilesPerDir: 2, now });
    assert.equal(res2.peers.length, 2);
    assert.ok(SYNC_MAX_PEER_FILES >= 64 && SYNC_MAX_REQUESTS >= 20000);

    // Ancestor symlink check before mkdirSync/write
    const realTarget = join(root, 'real-dir');
    const symParent = join(root, 'link-dir');
    mkdirSync(realTarget, { recursive: true });
    let linkCreated = false;
    try {
      symlinkSync(realTarget, symParent, process.platform === 'win32' ? 'junction' : 'dir');
      linkCreated = true;
    } catch { /* Symlink/junction creation might require privilege on some hosts. */ }
    if (linkCreated) {
      assert.throws(() => writePeerSnapshot(join(symParent, 'nested-child'), 'device-test-1234.json', buildPeerSnapshot({
        deviceId: 'test-1234',
        deviceName: 'Test',
        requests: [],
        now
      })), /symbolic link/i);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('multi-account SSH sync attributes verified remoteAccount requests while keeping pre-token history unattributed and isolating remote account switches', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-ssh-multi-'));
  try {
    const dataDir = join(root, 'plugin-data');
    const appDataDir = join(root, 'app-data');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(appDataDir, { recursive: true });

    const now = Date.now();
    const tokenMtimeMs = now - 2 * 86_400_000;
    const preTokenMs = tokenMtimeMs - 86_400_000;
    const postTokenMs = now - 60_000;

    const settings = createSettingsStore(dataDir);
    settings.set({
      multiAccount: true,
      syncEnabled: true,
      syncSshHosts: 'myserver',
      syncDeviceName: 'Local-Desktop'
    });
    const quota = createQuotaTracker(dataDir);
    quota.recordAccount('acct-a@example.com', now - 10 * 86_400_000, { knownAccountCount: 2 });
    quota.recordAccount('acct-b@example.com', now - 5 * 86_400_000, { knownAccountCount: 2 });

    let remoteAccount = {
      email: 'acct-a@example.com',
      tokenMtimeMs,
      refreshHash: 'aaaaaaaaaaaa',
      source: 'standalone-oauth-file'
    };
    let remoteTimeline = [{ email: 'acct-a@example.com', sinceMs: tokenMtimeMs, refreshHash: 'aaaaaaaaaaaa' }];
    let remoteRequests = [
      {
        id: 'ssh-pre-token',
        conversationId: 'conv-old',
        timestampMs: preTokenMs,
        model: 'Gemini 4 Hydrogen (Low)',
        inputTokens: 1000,
        cacheReadTokens: 0,
        outputTokens: 50,
        status: 'success'
      },
      {
        id: 'ssh-post-token',
        conversationId: 'conv-new',
        timestampMs: postTokenMs,
        model: 'Gemini 4 Hydrogen (Low)',
        inputTokens: 13800,
        cacheReadTokens: 0,
        outputTokens: 42,
        status: 'success'
      }
    ];

    const remoteBridge = {
      async dashboard(host) {
        assert.equal(host, 'myserver');
        return {
          requests: remoteRequests,
          remoteAccount,
          remoteAccountTimeline: remoteTimeline
        };
      }
    };

    const coordinator = createUsageSyncCoordinator({
      dataDir,
      appDataDirGetter: () => appDataDir,
      settingsGetter: () => settings.get(),
      quotaTracker: quota,
      remoteBridge,
      env: {},
      home: root
    });

    // Even though local is in multi-account mode (activeEmail = acct-b, knownAccountCount = 2),
    // verified remoteAccount (acct-a) attributes post-token requests accurately and keeps pre-token unattributed.
    const res1 = await coordinator.syncNow({
      activeEmail: 'acct-b@example.com',
      forceSsh: true,
      forceDashboard: true,
      multiAccount: true,
      knownAccountCount: 2
    });
    assert.equal(res1.ok, true);
    assert.equal(res1.sshCollected[0]?.accountEmail, 'acct-a@example.com');

    const merged1 = coordinator.mergedDashboard({
      maxAgeMs: 5000,
      activeEmail: 'acct-b@example.com',
      multiAccount: true,
      knownAccountCount: 2
    });
    assert.equal(merged1.requests.find(r => r.id === 'ssh-pre-token')?.accountEmail, '');
    assert.equal(merged1.requests.find(r => r.id === 'ssh-post-token')?.accountEmail, 'acct-a@example.com');

    await coordinator.syncNow({ activeEmail: 'acct-b@example.com', forceSsh: true, knownAccountCount: 1 });
    const singleAccount = coordinator.mergedDashboard({ activeEmail: 'acct-b@example.com', knownAccountCount: 1 });
    assert.equal(singleAccount.requests.find(r => r.id === 'ssh-pre-token')?.accountEmail, '');
    assert.equal(singleAccount.requests.find(r => r.id === 'ssh-post-token')?.accountEmail, 'acct-a@example.com');
    const preToken = singleAccount.requests.find(r => r.id === 'ssh-pre-token');
    assert.equal(preToken.isSshPeer, true);
    const groups = [{ displayName: 'Gemini', buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.8, resetTimeMs: now + 60_000 }] }];
    const rates = [{ model: 'gemini-hydrogen', input: 1, output: 2, cache: 0 }];
    // Both a single-account timeline and an isolated multi-account timeline must exclude this row.
    for (const tracker of [createQuotaTracker(join(root, 'single')), quota]) {
      const result = tracker.observe(groups, [preToken], rates, now, 'acct-b@example.com');
      assert.equal(result.estimates[0].observedRequests, 0);
      const verified = tracker.observe(groups, [{ ...preToken, accountEmail: 'acct-b@example.com' }], rates, now, 'acct-b@example.com');
      assert.equal(verified.estimates[0].observedRequests, 1);
    }

    // resolveAccountEmail option isolates remote requests accurately even on a fresh tracker
    const sshTracker = createQuotaTracker(join(root, 'ssh-quota-isolated'));
    const resolvedObs = sshTracker.observe(
      groups,
      [
        { id: 'r-match', model: 'Gemini 4 Hydrogen (Low)', timestampMs: now - 5000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 100 },
        { id: 'r-other', model: 'Gemini 4 Hydrogen (Low)', timestampMs: now - 4000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 100 },
        { id: 'r-unattr', model: 'Gemini 4 Hydrogen (Low)', timestampMs: now - 3000, inputTokens: 1000, cacheReadTokens: 0, outputTokens: 100 }
      ],
      rates,
      now,
      'acct-a@example.com',
      {
        resolveAccountEmail: req => (req.id === 'r-match' ? 'acct-a@example.com' : req.id === 'r-other' ? 'acct-b@example.com' : '')
      }
    );
    assert.equal(resolvedObs.estimates[0].observedRequests, 1);

    // Now the remote host switches to acct-b and sends a new request
    const switchMs = now - 5_000;
    remoteAccount = {
      email: 'acct-b@example.com',
      tokenMtimeMs: switchMs,
      refreshHash: 'bbbbbbbbbbbb',
      source: 'standalone-oauth-file'
    };
    remoteTimeline = [
      { email: 'acct-a@example.com', sinceMs: tokenMtimeMs, refreshHash: 'aaaaaaaaaaaa' },
      { email: 'acct-b@example.com', sinceMs: switchMs, refreshHash: 'bbbbbbbbbbbb' }
    ];
    remoteRequests = [
      ...remoteRequests,
      {
        id: 'ssh-after-switch',
        conversationId: 'conv-switch',
        timestampMs: switchMs + 2000,
        model: 'Gemini 4 Hydrogen (Low)',
        inputTokens: 2000,
        cacheReadTokens: 0,
        outputTokens: 60,
        status: 'success'
      }
    ];

    await coordinator.syncNow({
      activeEmail: 'acct-b@example.com',
      forceSsh: true,
      forceDashboard: true,
      multiAccount: true,
      knownAccountCount: 2
    });
    const merged2 = coordinator.mergedDashboard({
      maxAgeMs: 5000,
      activeEmail: 'acct-b@example.com',
      multiAccount: true,
      knownAccountCount: 2
    });
    assert.equal(merged2.requests.find(r => r.id === 'ssh-pre-token')?.accountEmail, '');
    assert.equal(merged2.requests.find(r => r.id === 'ssh-post-token')?.accountEmail, 'acct-a@example.com');
    assert.equal(merged2.requests.find(r => r.id === 'ssh-after-switch')?.accountEmail, 'acct-b@example.com');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('usage sync preserves and clamps projectName/projectPath and strictly clears both in privacyMode', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-sync-proj-meta-'));
  try {
    const now = Date.now();
    const longName = `  ${'p'.repeat(160)}\u0007\n  `;
    const longPath = `  /work/team/${'x'.repeat(300)}\u0000\t  `;
    const sample = [
      {
        id: 'req-proj-1',
        conversationId: 'conv-proj-1',
        projectName: 'demo-repo',
        projectPath: '/work/org/demo-repo',
        timestampMs: now - 2000,
        model: 'Gemini 4 Neon (High)',
        inputTokens: 500,
        cacheReadTokens: 100,
        outputTokens: 50,
        status: 'success'
      },
      {
        id: 'req-proj-2',
        conversationId: 'conv-proj-2',
        projectName: longName,
        projectPath: longPath,
        timestampMs: now - 1000,
        model: 'Gemini 4 Neon (High)',
        inputTokens: 200,
        cacheReadTokens: 0,
        outputTokens: 20,
        status: 'success'
      }
    ];

    // 1. Standard mode preserves and clamps projectName (<= 128) and projectPath (<= 260) without control chars
    const preparedNormal = preparePeerRequests(sample, {
      deviceId: 'dev-proj-norm',
      deviceName: 'Dev-Box',
      privacyMode: false,
      now
    });
    const r1 = preparedNormal.find(r => r.id === 'req-proj-1');
    const r2 = preparedNormal.find(r => r.id === 'req-proj-2');
    assert.equal(r1.projectName, 'demo-repo');
    assert.equal(r1.projectPath, '/work/org/demo-repo');
    assert.equal(r2.projectName.length <= 128, true);
    assert.equal(r2.projectPath.length <= 260, true);
    assert.equal(/[\u0000-\u001f\u007f]/.test(r2.projectName), false);
    assert.equal(/[\u0000-\u001f\u007f]/.test(r2.projectPath), false);

    // Round-trip through snapshot write/read preserves projectName & projectPath
    const normalSnap = buildPeerSnapshot({
      deviceId: 'dev-proj-norm',
      deviceName: 'Dev-Box',
      privacyMode: false,
      requests: preparedNormal,
      now
    });
    writePeerSnapshot(dir, 'device-dev-proj-norm.json', normalSnap);
    const readNormal = readPeerSnapshots([dir], { now });
    const rr1 = readNormal.requests.find(r => r.id === 'req-proj-1');
    assert.equal(rr1.projectName, 'demo-repo');
    assert.equal(rr1.projectPath, '/work/org/demo-repo');

    // sanitizePeerRequest also clamps to 128 / 260 and strips control chars
    const sanitized = sanitizePeerRequest(sample[1], { deviceId: 'dev-san-1', deviceName: 'San', now });
    assert.equal(sanitized.projectName.length <= 128, true);
    assert.equal(sanitized.projectPath.length <= 260, true);
    assert.equal(/[\u0000-\u001f\u007f]/.test(sanitized.projectName + sanitized.projectPath), false);

    // 2. Privacy mode strictly clears BOTH projectName and projectPath to '' and leaks zero local paths
    const preparedPrivate = preparePeerRequests(sample, {
      deviceId: 'dev-proj-priv',
      deviceName: 'Work-Box',
      privacyMode: true,
      now
    });
    for (const item of preparedPrivate) {
      assert.equal(item.projectName, '');
      assert.equal(item.projectPath, '');
    }
    const privSnap = buildPeerSnapshot({
      deviceId: 'dev-proj-priv',
      deviceName: 'Work-Box',
      privacyMode: true,
      requests: preparedPrivate,
      now
    });
    const privJson = JSON.stringify(privSnap);
    assert.equal(privJson.includes('demo-repo'), false);
    assert.equal(privJson.includes('/work/org'), false);
    assert.equal(privJson.includes('/work/team'), false);

    // Defense-in-depth: even if a peer snapshot file marked privacyMode: true contained project fields, sanitize/read clears them
    const leakySnap = buildPeerSnapshot({
      deviceId: 'dev-proj-leaky',
      deviceName: 'Leaky-Peer',
      privacyMode: true,
      requests: [{ ...preparedPrivate[0], projectName: 'secret-proj', projectPath: '/private/corp/secret-proj' }],
      now
    });
    writePeerSnapshot(dir, 'device-dev-proj-leaky.json', leakySnap);
    const readAll = readPeerSnapshots([dir], { now });
    const leakyRead = readAll.requests.find(r => r.deviceId === 'dev-proj-leaky');
    assert.equal(leakyRead.projectName, '');
    assert.equal(leakyRead.projectPath, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sync peer readers cap cached files and drop snapshots outside the active scan', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-peer-cache-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const other = join(root, 'other');
  mkdirSync(other);
  const maxEntries = 2 * SYNC_MAX_PEER_FILES;
  for (let i = 0; i <= maxEntries; i++) {
    const deviceId = `peer-${String(i).padStart(3, '0')}`;
    writeFileSync(join(root, `device-${deviceId}.json`), JSON.stringify(buildPeerSnapshot({ deviceId, deviceName: deviceId })));
  }
  const options = { maxFilesPerDir: maxEntries + 1 };
  const syncCache = new Map();
  const asyncCache = new Map();
  const first = readPeerSnapshots([root], { ...options, fileCache: syncCache });
  assert.equal(first.peers.length, maxEntries + 1);
  assert.deepEqual(await readPeerSnapshotsAsync([root], { ...options, fileCache: asyncCache }), first);
  for (const cache of [syncCache, asyncCache]) assert.equal(cache.size, maxEntries);

  const removed = syncCache.keys().next().value;
  rmSync(removed);
  await readPeerSnapshotsAsync([root], { ...options, fileCache: asyncCache });
  assert.equal(asyncCache.has(removed), false);
  readPeerSnapshots([other], { ...options, fileCache: syncCache });
  await readPeerSnapshotsAsync([other], { ...options, fileCache: asyncCache });
  assert.equal(syncCache.size, 0);
  assert.equal(asyncCache.size, 0);
});

test('a sync config change drops cached peers immediately and removes only unconfigured local SSH snapshots', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-peer-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dataDir = join(root, 'plugin-data');
  const localPeers = join(dataDir, 'sync-peers');
  const oldDir = join(root, 'old-share');
  const newDir = join(root, 'new-share');
  let settings = { syncEnabled: true, syncDir: oldDir, syncSshHosts: 'keep-host remove-host' };
  let canResolveSshConfig = true;
  const coordinator = createUsageSyncCoordinator({
    dataDir, settingsGetter: () => settings, home: root,
    remoteBridge: {
      resolveConnection: host => {
        if (!canResolveSshConfig) throw new Error('SSH configuration temporarily unavailable');
        return { host, configFile: host === 'keep-host' ? join(root, 'ssh-config') : '' };
      },
      dashboard: async () => ({})
    }
  });
  for (const [dir, deviceId] of [[oldDir, 'old-device'], [newDir, 'new-device'], [localPeers, 'local-peer']]) {
    writePeerSnapshot(dir, `device-${deviceId}.json`, buildPeerSnapshot({ deviceId, deviceName: deviceId }));
  }
  const initial = await coordinator.syncNow();
  assert.equal(initial.ok, true);
  const [kept, removed] = initial.sshCollected;
  const keepFile = join(localPeers, kept.deviceId + '.json');
  const removeFile = join(localPeers, removed.deviceId + '.json');
  assert.equal(statSafeExists(keepFile), true);
  assert.equal(statSafeExists(removeFile), true);
  assert.ok(initial.status.peers.some(peer => peer.deviceId === 'old-device'));

  settings = { ...settings, syncDir: newDir, syncSshHosts: 'keep-host' };
  canResolveSshConfig = false;
  assert.deepEqual(coordinator.mergedDashboard().syncStatus.peers, []);
  await coordinator.flushPendingSync();
  const refreshed = await coordinator.status();
  assert.deepEqual(refreshed.peers.map(peer => peer.deviceId).sort(), [kept.deviceId, 'local-peer', 'new-device'].sort());
  assert.equal(statSafeExists(keepFile), true);
  assert.equal(statSafeExists(removeFile), false);
  assert.equal(statSafeExists(join(oldDir, removed.deviceId + '.json')), true);
});

test('extraAcpDirs retains ACP peer usage across status, refreshPeers, syncNow, mergedDashboard and invalidates merged attribution', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-extra-acp-'));
  const dataDir = join(root, 'plugin-data');
  const appDataDir = join(root, 'app-data');
  const syncDir = join(root, 'shared');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(appDataDir, { recursive: true });
  mkdirSync(syncDir, { recursive: true });
  const now = Date.now();
  const peerRequests = preparePeerRequests([
    {
      id: 'req-acp-1',
      source: 'acp',
      conversationId: 'conv-acp-1',
      timestampMs: now - 5000,
      model: 'ACP Model',
      inputTokens: 100,
      outputTokens: 20,
      acpLabel: 'Claude Code'
    },
    {
      id: 'req-acp-2',
      source: 'acp',
      conversationId: 'conv-acp-2',
      timestampMs: now - 4000,
      model: 'ACP Model 2',
      inputTokens: 80,
      outputTokens: 10,
      acpLabel: 'Custom ACP'
    }
  ], { deviceId: 'peer-acp', deviceName: 'ACP-Peer', now });
  writePeerSnapshot(syncDir, 'device-peer-acp.json', buildPeerSnapshot({
    deviceId: 'peer-acp',
    deviceName: 'ACP-Peer',
    requests: peerRequests,
    now
  }));
  let settings = {
    syncEnabled: true,
    syncDir,
    includeExternalAcp: false,
    extraAcpDirs: [join(root, 'external-acp')]
  };
  const coordinator = createUsageSyncCoordinator({
    dataDir,
    appDataDirGetter: () => appDataDir,
    settingsGetter: () => settings,
    env: {},
    home: root,
    folderSyncCooldownMs: 60_000
  });
  t.after(async () => {
    await coordinator.flushPendingSync().catch(() => {});
    rmSync(root, { recursive: true, force: true });
  });
  const expectedIds = ['req-acp-1', 'req-acp-2'];

  const status = await coordinator.status();
  assert.equal(status.peers.find(peer => peer.deviceId === 'peer-acp')?.requestCount, 2);

  const refreshed = await coordinator.refreshPeers();
  assert.deepEqual(refreshed.requests.map(r => r.id).sort(), expectedIds.slice().sort());
  assert.equal(refreshed.peers.find(peer => peer.deviceId === 'peer-acp')?.requestCount, 2);

  const synced = await coordinator.syncNow({ forceSsh: false, forceDashboard: false });
  assert.equal(synced.ok, true);
  assert.equal(synced.status.peers.find(peer => peer.deviceId === 'peer-acp')?.requestCount, 2);

  const merged = coordinator.mergedDashboard({ maxAgeMs: 0 });
  assert.deepEqual(
    merged.requests.filter(r => r.isRemotePeer).map(r => r.id).sort(),
    expectedIds.slice().sort()
  );
  assert.equal(merged.devices.find(device => device.deviceId === 'peer-acp')?.requestCount, 2);

  settings = { ...settings, extraAcpDirs: [] };
  const hidden = coordinator.mergedDashboard({ maxAgeMs: 0 });
  assert.deepEqual(hidden.requests.filter(r => r.isRemotePeer), []);
  assert.equal(hidden.devices.find(device => device.deviceId === 'peer-acp')?.requestCount, 0);
});

test('refreshPeers does not suppress a subsequent forced mergedDashboard local snapshot export', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-refresh-export-'));
  const dataDir = join(root, 'plugin-data');
  const appDataDir = join(root, 'app-data');
  const syncDir = join(root, 'shared');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(syncDir, { recursive: true });
  seedConversationDb(appDataDir, 'conv-export', {
    requestId: 'req-export',
    model: 'Gemini 4 Flash',
    inTok: 120,
    cacheTok: 30,
    outTok: 40,
    sec: Math.floor(Date.now() / 1000) - 90
  });
  const coordinator = createUsageSyncCoordinator({
    dataDir,
    appDataDirGetter: () => appDataDir,
    settingsGetter: () => ({ syncEnabled: true, syncDir, syncDeviceName: 'Export-PC' }),
    folderSyncCooldownMs: 60_000,
    env: {},
    home: root
  });
  t.after(async () => {
    await coordinator.flushPendingSync().catch(() => {});
    rmSync(root, { recursive: true, force: true });
  });

  await coordinator.refreshPeers();
  const snapshotPath = join(syncDir, `device-${coordinator.identity().deviceId}.json`);
  assert.equal(statSafeExists(snapshotPath), false, 'refreshPeers alone must not export the local snapshot');

  const merged = coordinator.mergedDashboard({ force: true });
  assert.equal(merged.totalRequests, 1);
  await coordinator.flushPendingSync();
  assert.equal(statSafeExists(snapshotPath), true, 'forced mergedDashboard must still run the folder export after refreshPeers');
  const exported = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  assert.equal(exported.requests.length, 1);
});

test('refreshPeers timeout returns cached peers and handles a late peer-read rejection without unhandledRejection', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-sync-refresh-timeout-'));
  const dataDir = join(root, 'plugin-data');
  const syncDir = join(root, 'shared');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(syncDir, { recursive: true });
  const now = Date.now();
  writePeerSnapshot(syncDir, 'device-peer-timeout.json', buildPeerSnapshot({
    deviceId: 'peer-timeout',
    deviceName: 'Timeout-Peer',
    requests: [{
      id: 'cached-peer-req',
      source: 'cli',
      timestampMs: now - 1000,
      model: 'Gemini 4 Flash',
      inputTokens: 10,
      outputTokens: 5
    }],
    now
  }));
  let settings = { syncEnabled: true, syncDir };
  let throwOnSettingsRead = false;
  const coordinator = createUsageSyncCoordinator({
    dataDir,
    settingsGetter: () => {
      if (throwOnSettingsRead) throw new Error('settings read failed');
      return settings;
    },
    env: {},
    home: root
  });
  const releaseRead = Promise.withResolvers();
  let readdirMock = null;
  let unhandled = 0;
  const onUnhandled = () => { unhandled += 1; };
  process.on('unhandledRejection', onUnhandled);
  t.after(async () => {
    process.off('unhandledRejection', onUnhandled);
    throwOnSettingsRead = false;
    releaseRead.resolve();
    await coordinator.flushPendingSync().catch(() => {});
    readdirMock?.mock.restore();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  });

  const initial = await coordinator.status();
  assert.equal(initial.peers.find(peer => peer.deviceId === 'peer-timeout')?.requestCount, 1);

  const nativeReaddir = fsPromises.readdir;
  readdirMock = t.mock.method(fsPromises, 'readdir', async (path, ...args) => {
    if (path === syncDir) await releaseRead.promise;
    return nativeReaddir(path, ...args);
  });
  syncBuiltinESMExports();

  const timedOut = await coordinator.refreshPeers({ peerReadTimeoutMs: 20 });
  assert.deepEqual(timedOut.requests.map(r => r.id), ['cached-peer-req']);

  throwOnSettingsRead = true;
  releaseRead.resolve();
  await new Promise(resolve => setTimeout(resolve, 50));
  throwOnSettingsRead = false;
  assert.equal(unhandled, 0);
});

function statSafeExists(target) {
  try {
    statSync(target);
    return true;
  } catch {
    return false;
  }
}

test('Issue #850: folder sync does not download its own snapshot and waits longer for large histories', async t => {
  assert.equal(folderSyncWait(0), 15_000);
  assert.equal(folderSyncWait(100 * 1024), 15_000);
  assert.equal(folderSyncWait(6 * 1024 * 1024), 307_200);
  assert.equal(folderSyncWait(30 * 1024 * 1024), 600_000);

  const root = mkdtempSync(join(tmpdir(), 'agy-sync-traffic-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = 'device-own.json', target = join(root, name);
  const snapshot = id => buildPeerSnapshot({ deviceId: 'own', deviceName: 'own', requests: [{ id, deviceId: 'own', status: 'success', timestampMs: Date.now() - 1000 }] });
  const readFile = fsPromises.readFile, reads = [];
  const mock = t.mock.method(fsPromises, 'readFile', (path, ...args) => { reads.push(String(path)); return readFile(path, ...args); });
  syncBuiltinESMExports();
  try {
    assert.equal((await writePeerSnapshotAsync(root, name, snapshot('a'))).written, true);
    assert.equal((await writePeerSnapshotAsync(root, name, snapshot('b'), { knownStale: true })).written, true);
    assert.deepEqual(reads, []);
    // The first write after a restart still compares, so an unchanged file is not uploaded again.
    const same = JSON.parse(readFileSync(target, 'utf8'));
    assert.equal((await writePeerSnapshotAsync(root, name, same)).written, false);
    assert.equal(reads.length, 1);

    writePeerSnapshot(root, 'device-peer.json', buildPeerSnapshot({ deviceId: 'peer', deviceName: 'peer', requests: [{ id: 'p', deviceId: 'peer', status: 'success', timestampMs: Date.now() - 1000 }] }));
    reads.length = 0;
    const result = await readPeerSnapshotsAsync([root], { excludeDeviceIds: new Set(['own']) });
    assert.deepEqual(result.peers.map(peer => peer.deviceId), ['peer']);
    assert.deepEqual(reads.map(path => path.split(/[\\/]/).pop()), ['device-peer.json']);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});
