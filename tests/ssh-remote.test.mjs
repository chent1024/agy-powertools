import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import {
  MAX_DECOMPRESSED_DASHBOARD_BYTES,
  validateSshDestination,
  parseSshWindowTitle,
  resolveSshWindowConfig,
  resolveRemotePosixPath,
  buildRemoteWorkerCode,
  buildShellBootstrap,
  createRemoteTelemetryBridge
} from '../lib/ssh-remote.mjs';
import { parseSessionData } from '../lib/session-parser.mjs';
import { startNativeIntegration, isHubTarget, nativeBundleHash } from '../lib/native-host.mjs';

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
const duration = seconds => concat(integer(1, seconds));
const timestamp = seconds => concat(integer(1, seconds));

function seedConversationFixture(appDataDir, id, promptText) {
  const logsDir = join(appDataDir, 'brain', id, '.system_generated', 'logs');
  mkdirSync(logsDir, { recursive: true });
  mkdirSync(join(appDataDir, 'conversations'), { recursive: true });

  const steps = [
    { step_index: 0, type: 'USER_INPUT', created_at: '2026-11-22T01:00:00Z', content: `<USER_REQUEST>${promptText}</USER_REQUEST>` },
    { step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-11-22T01:00:01Z', input_tokens: 400, cache_read_tokens: 1600, output_tokens: 120, content: 'Done inspecting.' }
  ];
  writeFileSync(join(logsDir, 'transcript.jsonl'), steps.map(s => JSON.stringify(s)).join('\n') + '\n', 'utf8');
  writeFileSync(join(appDataDir, 'brain', id, 'task.md'), '- [x] Inspect remote telemetry\n- [ ] Verify panel\n', 'utf8');

  const db = new DatabaseSync(join(appDataDir, 'conversations', `${id}.db`));
  try {
    db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
    const context = concat(integer(1, 2000), integer(4, 200000), bytesField(3, bytesField(1, concat(bytesField(1, 'Chat Messages'), integer(4, 2000)))));
    const generation = bytesField(1, concat(
      bytesField(4, concat(integer(2, 400), integer(3, 120), integer(5, 1600))),
      bytesField(9, bytesField(10, context)),
      bytesField(11, duration(1)),
      bytesField(12, duration(3)),
      bytesField(19, 'gemini-hydrogen')
    ));
    const genWithSteps = concat(generation, integer(2, 1), bytesField(4, id));
    db.prepare('INSERT INTO gen_metadata(idx, data) VALUES (?, ?)').run(0, genWithSteps);
    const t0 = concat(bytesField(1, timestamp(1795309200)), bytesField(8, timestamp(1795309200)));
    const t1 = concat(bytesField(1, timestamp(1795309201)), bytesField(6, timestamp(1795309202)), bytesField(7, timestamp(1795309205)), bytesField(8, timestamp(1795309205)));
    db.prepare('INSERT INTO steps(idx, step_type, metadata) VALUES (?, ?, ?)').run(0, 1, t0);
    db.prepare('INSERT INTO steps(idx, step_type, metadata) VALUES (?, ?, ?)').run(1, 2, t1);
  } finally {
    db.close();
  }
}

test('validateSshDestination and parseSshWindowTitle accept safe hosts and reject unsafe inputs', () => {
  assert.equal(validateSshDestination('  homelab  '), 'homelab');
  assert.equal(validateSshDestination('alice@203.0.113.10'), 'alice@203.0.113.10');
  assert.equal(validateSshDestination('alice@[::1]:2222'), 'alice@[::1]:2222');
  assert.equal(validateSshDestination('ssh://bob@devbox:2222'), 'ssh://bob@devbox:2222');

  for (const bad of ['', '   ', '-oProxyCommand=calc', 'host name', 'host\nwhoami', 'host;id', 'host`id`', null, undefined]) {
    assert.throws(() => validateSshDestination(bad), /SSH/);
  }

  assert.equal(parseSshWindowTitle('grave-arsenal - Antigravity (SSH: homelab)'), 'homelab');
  assert.equal(parseSshWindowTitle('(2) Title - Antigravity (SSH: homelab)'), 'homelab');
  assert.equal(parseSshWindowTitle('proj - Antigravity [SSH: alice@devbox:2222]'), 'alice@devbox:2222');
  assert.equal(parseSshWindowTitle('Local - Antigravity'), '');
  assert.equal(parseSshWindowTitle('Evil - Antigravity (SSH: -oProxyCommand=calc)'), '');

  assert.equal(isHubTarget({ type: 'page', title: 'Grave Arsenal Development... (SSH: homelab)', url: 'https://127.0.0.1:37743/c/abc' }), true);
  assert.equal(isHubTarget({ type: 'page', title: '(1) Grave Arsenal Develop... (SSH: homelab)', url: 'https://127.0.0.1:37743/c/abc' }), true);
  assert.equal(isHubTarget({ type: 'page', title: 'Long Conversation Title... (WSL: Ubuntu)', url: 'https://127.0.0.1:37743/c/abc' }), true);
  assert.equal(isHubTarget({ type: 'page', title: '先阅读项目根目录的 `README.md`', url: 'https://127.0.0.1:37743/c/3f88b06e-1234-5678-9abc-def012345678' }), true);
  assert.equal(isHubTarget({ type: 'page', title: '(1) 重构远程会话统计模块', url: 'https://127.0.0.1:37743/c/7a4c798f-1234-5678-9abc-def012345678' }), true);
  assert.equal(isHubTarget({ type: 'page', title: 'Antigravity Docs', url: 'https://127.0.0.1:1234/' }), false);
  assert.equal(isHubTarget({ type: 'page', title: 'Local Dev App', url: 'https://127.0.0.1:3000/' }), false);
});

test('resolveSshWindowConfig and resolveRemotePosixPath resolve metadata and POSIX file URIs safely', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-cfg-'));
  try {
    const customCfgA = join(dir, 'ssh_a.conf');
    const customCfgB = join(dir, 'ssh_b.conf');
    writeFileSync(customCfgA, 'Host homelab\n');
    writeFileSync(customCfgB, 'Host backup\n');
    writeFileSync(join(dir, 'ssh_windows.json'), JSON.stringify({
      version: 1,
      windows: [
        { host: 'homelab', configFile: customCfgA },
        { host: 'missing-cfg', configFile: join(dir, 'does-not-exist.conf') }
      ]
    }));
    writeFileSync(join(dir, 'app_storage.json'), JSON.stringify({
      'ssh.recentConnections': JSON.stringify([
        { host: 'backup', configFile: customCfgB },
        { host: 'evil', configFile: '-oBad' }
      ])
    }));

    assert.deepEqual(resolveSshWindowConfig('homelab', { userDataDir: dir }), { host: 'homelab', configFile: customCfgA });
    assert.deepEqual(resolveSshWindowConfig('backup', { userDataDir: dir }), { host: 'backup', configFile: customCfgB });
    assert.throws(() => resolveSshWindowConfig('backup', { userDataDir: dir, liveWindow: true }), /尚未确认/);
    assert.throws(() => resolveSshWindowConfig('missing-cfg', { userDataDir: dir }), /配置文件/);
    assert.throws(() => resolveSshWindowConfig('evil', { userDataDir: dir }), /配置文件/);
    writeFileSync(join(dir, 'ssh_windows.json'), JSON.stringify({ windows: [
      { host: 'shared', configFile: customCfgA }, { host: 'shared', configFile: customCfgB }
    ] }));
    assert.throws(() => resolveSshWindowConfig('shared', { userDataDir: dir }), /相同主机别名/);
    assert.deepEqual(resolveSshWindowConfig({ host: 'shared', configFile: customCfgB }, { userDataDir: dir }), { host: 'shared', configFile: customCfgB });

    assert.equal(resolveRemotePosixPath('file:///data/projects/a%20b.gd#L10'), '/data/projects/a b.gd');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#/src/app.cs#L10-L20'), '/data/project-C#/src/app.cs');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#%2Fsrc%2Fapp.cs%23L10-L20'), '/data/project-C#/src/app.cs');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#/README.md#overview'), '/data/project-C#/README.md');
    assert.equal(resolveRemotePosixPath('file://localhost/home/user/test.txt?foo=bar'), '/home/user/test.txt');
    // PR #98 parity: trailing :line[:col] / range / %3A-encoded suffixes, skipping :0, handling # dirs, and preserving #L10 precedence
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go:371'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go:371:12'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go:2386-2446'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go:371:12-380:4'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go%3A371'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/get_search_suggest.go%3a371%3A12-380%3a4'), '/data/projects/get_search_suggest.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/app.go:42?foo=bar'), '/data/projects/app.go');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#/src/app.cs:42:5'), '/data/project-C#/src/app.cs');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#%2Fsrc%2Fapp.cs:42'), '/data/project-C#/src/app.cs');
    assert.equal(resolveRemotePosixPath('file:///data/projects/file:0'), '/data/projects/file:0');
    assert.equal(resolveRemotePosixPath('file:///data/projects/file:0:12'), '/data/projects/file:0:12');
    assert.equal(resolveRemotePosixPath('file:///data/projects/file:12:0'), '/data/projects/file:12:0');
    assert.equal(resolveRemotePosixPath('file:///data/projects/log:12:00'), '/data/projects/log:12:00');
    assert.equal(resolveRemotePosixPath('file:///data/projects/file:12-0'), '/data/projects/file:12-0');
    assert.equal(resolveRemotePosixPath('file:///data/projects/:42'), '/data/projects/:42');
    assert.equal(resolveRemotePosixPath('file:///data/dir:42/app.go'), '/data/dir:42/app.go');
    assert.equal(resolveRemotePosixPath('file:///data/projects/server:8080#L10'), '/data/projects/server:8080');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#/src/server:8080#L10'), '/data/project-C#/src/server:8080');
    assert.equal(resolveRemotePosixPath('file:///data/projects/README.md:10#heading'), '/data/projects/README.md');
    assert.equal(resolveRemotePosixPath('file:///data/project-C#/README.md:10#heading'), '/data/project-C#/README.md');
    assert.throws(() => resolveRemotePosixPath('file://remote-host/etc/passwd'));
    assert.throws(() => resolveRemotePosixPath('https://example.com/a'));
    assert.throws(() => resolveRemotePosixPath('file:///a%00b'));
    assert.throws(() => resolveRemotePosixPath(''));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createRemoteTelemetryBridge runs in-memory worker over child stdio, tolerates MOTD noise, multiplexes requests, and backs off on failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-worker-'));
  const userDataDir = join(dir, 'userdata');
  const appDataDir = join(dir, 'remote-appdata');
  mkdirSync(userDataDir, { recursive: true });
  seedConversationFixture(appDataDir, 'conv-main', 'Analyze homelab performance');
  seedConversationFixture(appDataDir, 'sub-1', 'Subagent inspect');

  const cfgPath = join(userDataDir, 'custom.ssh');
  writeFileSync(cfgPath, 'Host homelab\n');
  writeFileSync(join(userDataDir, 'ssh_windows.json'), JSON.stringify({
    version: 1,
    windows: [{ host: 'homelab', configFile: cfgPath }]
  }));

  const spawnCalls = [];
  const childRefs = [];
  const harnessScript = `
    process.stdout.write("Welcome to Ubuntu 24.04 MOTD\\n");
    let buf = "";
    process.stdin.setEncoding("utf8");
    const onBoot = chunk => {
      buf += chunk;
      const idx = buf.indexOf("\\n");
      if (idx < 0) return;
      process.stdin.removeListener("data", onBoot);
      process.stdin.pause();
      const line = buf.slice(0, idx);
      const m = line.match(/exec "\\$NODE" --no-warnings -e '([^']+)'/);
      if (!m) { console.error("bad bootstrap:", line); process.exit(2); }
      new Function("require", m[1])(require);
    };
    process.stdin.on("data", onBoot);
    process.stdin.resume();
  `;

  const bridge = createRemoteTelemetryBridge({
    userDataDir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    backoffMs: 60000,
    spawnProcess: (command, args, opts) => {
      spawnCalls.push({ command, args });
      const child = spawn(process.execPath, ['--no-warnings', '-e', harnessScript], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...opts.env, ANTIGRAVITY_APP_DATA_DIR: appDataDir }
      });
      childRefs.push(child);
      return child;
    }
  });

  try {
    const [remoteState, remoteSubagents, remoteDash] = await Promise.all([
      bridge.state('homelab', { conversationId: 'conv-main' }),
      bridge.subagents('homelab', { conversationIds: ['sub-1', 'missing-sub'] }),
      bridge.dashboard('homelab', { force: true })
    ]);

    assert.equal(spawnCalls.length, 1);
    const args = spawnCalls[0].args;
    assert.ok(args.includes('-T'));
    assert.ok(args.includes('BatchMode=yes'));
    assert.ok(args.includes('Compression=yes'));
    assert.ok(args.includes('ForwardAgent=no'));
    assert.ok(args.includes('-F'));
    assert.ok(args.includes(cfgPath));
    assert.deepEqual(args.slice(-3), ['homelab', 'sh', '-s']);

    const expected = parseSessionData('conv-main', { includeSessions: false, strict: true, appDataDir });
    assert.equal(remoteState.sqlite, true);
    assert.deepEqual(remoteState.contextWindow, expected.contextWindow);
    assert.deepEqual(remoteState.telemetry, expected.telemetry);
    assert.deepEqual(remoteState.turns, expected.turns);
    assert.deepEqual(remoteState.requests, expected.requests);
    assert.deepEqual(remoteState.progress, expected.progress);

    const subagent = remoteSubagents.sessions['sub-1'];
    const expectedSubagent = parseSessionData('sub-1', { includeSessions: false, strict: true, appDataDir });
    assert.equal(subagent.conversationId, 'sub-1');
    assert.ok(expectedSubagent.requests[0].tps > 0);
    for (const field of ['ttftMs', 'streamingMs', 'durationMs', 'tpsDurationMs', 'tps', 'wholeTps', 'tpsMode']) {
      assert.equal(subagent.requests[0][field], expectedSubagent.requests[0][field], field);
    }
    assert.equal(remoteSubagents.sessions['missing-sub'].conversationId, '');
    assert.equal(remoteDash.totalRequests, 2);

    const stateParams = { conversationId: 'conv-main', knownRev: remoteState.rev };
    assert.deepEqual(await bridge.state('homelab', stateParams), { unchanged: true, rev: remoteState.rev });
    const subagentParams = { conversationIds: ['sub-1', 'missing-sub'] };
    assert.deepEqual(await bridge.subagents('homelab', { ...subagentParams, knownRev: remoteSubagents.rev }),
      { unchanged: true, rev: remoteSubagents.rev });
    assert.equal(await bridge.subagents('homelab', subagentParams), remoteSubagents);
    assert.equal(remoteSubagents.sessions['sub-1'].turns, undefined);
    assert.deepEqual(await bridge.dashboard('homelab', { force: true, knownRev: remoteDash.rev }),
      { unchanged: true, rev: remoteDash.rev });
    assert.equal(await bridge.dashboard('homelab'), remoteDash);
    const execution = { status: 'running', isRunning: true };
    const running = await bridge.state('homelab', { ...stateParams, execution });
    assert.notEqual(running.rev, remoteState.rev);
    assert.deepEqual(await bridge.state('homelab', { ...stateParams, execution, knownRev: running.rev }),
      { unchanged: true, rev: running.rev });

    const logsPath = id => join(appDataDir, 'brain', id, '.system_generated', 'logs', 'transcript.jsonl');
    for (const id of ['conv-main', 'sub-1']) {
      const path = logsPath(id);
      writeFileSync(path, readFileSync(path, 'utf8') + JSON.stringify({
        step_index: 2, type: 'USER_INPUT', created_at: '2026-11-22T01:00:09Z', content: '<USER_REQUEST>Follow up</USER_REQUEST>'
      }) + '\n');
    }
    assert.notEqual((await bridge.state('homelab', stateParams)).rev, remoteState.rev);
    assert.notEqual((await bridge.subagents('homelab', subagentParams)).rev, remoteSubagents.rev);
    const timelineDir = join(appDataDir, 'plugin_data', 'agy-powertools');
    writeFileSync(join(timelineDir, 'account-timeline.json'), JSON.stringify([{ email: 'ssh@example.test', sinceMs: Date.now() - 1000 }]));
    const withAccount = await bridge.dashboard('homelab', { force: true, knownRev: remoteDash.rev });
    assert.notEqual(withAccount.rev, remoteDash.rev);
    assert.equal(withAccount.remoteAccountTimeline.at(-1).email, 'ssh@example.test');

  } finally {
    await bridge.close();
  }

  // Verify remote worker also merges ~/.gemini/antigravity-cli when ANTIGRAVITY_APP_DATA_DIR points to ~/.gemini/antigravity
  const remoteGeminiAppDir = join(dir, '.gemini', 'antigravity');
  const remoteGeminiCliDir = join(dir, '.gemini', 'antigravity-cli');
  seedConversationFixture(remoteGeminiAppDir, 'remote-app-conv', 'Remote desktop prompt');
  seedConversationFixture(remoteGeminiCliDir, 'remote-cli-conv', 'Remote CLI prompt');
  const cliBridge = createRemoteTelemetryBridge({
    userDataDir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    spawnProcess: (_command, _args, opts) => {
      const child = spawn(process.execPath, ['--no-warnings', '-e', harnessScript], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...opts.env, ANTIGRAVITY_APP_DATA_DIR: remoteGeminiAppDir }
      });
      childRefs.push(child);
      return child;
    }
  });
  try {
    const mergedDash = await cliBridge.dashboard('homelab', { force: true });
    assert.equal(mergedDash.totalRequests, 2);
    assert.deepEqual(Object.fromEntries(mergedDash.requests.map(r => [r.conversationId, r.source])), {
      'remote-app-conv': 'app',
      'remote-cli-conv': 'cli'
    });
    const desktopOnly = await cliBridge.dashboard('homelab', { includeCli: false });
    assert.deepEqual(desktopOnly.requests.map(r => [r.conversationId, r.source]), [['remote-app-conv', 'app']]);
    assert.equal((await cliBridge.dashboard('homelab')).totalRequests, 2);
  } finally {
    await cliBridge.close();
  }

  for (const child of childRefs) {
    assert.ok(child.exitCode !== null || child.signalCode !== null, 'worker child should exit cleanly on close()');
  }

  let failSpawns = 0;
  const failingBridge = createRemoteTelemetryBridge({
    userDataDir,
    backoffMs: 60000,
    spawnProcess: () => {
      failSpawns++;
      return spawn(process.execPath, ['-e', 'process.stderr.write("Permission denied\\n"); process.exit(255);'], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
    }
  });
  try {
    await assert.rejects(() => failingBridge.state('homelab', { conversationId: 'conv-main' }), /Permission denied|exit 255/);
    assert.equal(failSpawns, 1);
    await assert.rejects(() => failingBridge.state('homelab', { conversationId: 'conv-main' }), /Permission denied|exit 255/);
    assert.equal(failSpawns, 1, 'non-forced call within backoff must not spawn another ssh');
    await assert.rejects(() => failingBridge.dashboard('homelab', { force: true }), /Permission denied|exit 255/);
    assert.equal(failSpawns, 2, 'forced call should bypass backoff');
  } finally {
    await failingBridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('remote worker reports missing SQLite and still reads transcript statistics', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-no-sqlite-'));
  try {
    const conversationId = 'conv-transcript';
    seedConversationFixture(dir, conversationId, 'Inspect fallback statistics');
    const workerPath = join(dir, 'worker.cjs');
    writeFileSync(workerPath, buildRemoteWorkerCode());
    const output = execFileSync(process.execPath, [
      '--no-experimental-sqlite', '-e',
      'new Function("require", require("node:fs").readFileSync(process.argv[1], "utf8"))(require)',
      workerPath
    ], {
      env: { ...process.env, ANTIGRAVITY_APP_DATA_DIR: dir },
      input: JSON.stringify({ id: 1, method: 'state', params: { conversationId } }) + '\n',
      encoding: 'utf8'
    });
    const prefix = '__AGY_PT__:';
    const [ready, reply] = output.trim().split('\n').map(line => JSON.parse(line.slice(prefix.length)));
    assert.equal(ready.type, 'ready');
    assert.equal(ready.sqlite, false);
    assert.equal(reply.type, 'res');
    assert.equal(reply.error, undefined);
    assert.equal(reply.result.sqlite, false);
    assert.equal(reply.result.conversationId, conversationId);
    assert.equal(reply.result.telemetry.outputTokens, 120);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('startNativeIntegration routes SSH windows to remoteTelemetry, isolates discovery cache, and reports per-window health', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-native-ssh-'));
  const portFile = join(dir, 'port');
  writeFileSync(portFile, '12345\n');

  const originalFetch = globalThis.fetch;
  const targets = [
    { id: 'local-1', type: 'page', title: 'Local - Antigravity', url: 'https://127.0.0.1:5001/c/c-local', webSocketDebuggerUrl: 'ws://127.0.0.1:12345/devtools/page/local' },
    { id: 'ssh-1', type: 'page', title: 'Proj - Antigravity (SSH: homelab)', url: 'https://127.0.0.1:5002/c/c-remote', webSocketDebuggerUrl: 'ws://127.0.0.1:12345/devtools/page/ssh' }
  ];
  globalThis.fetch = async () => ({ json: async () => targets });

  const localCalls = [];
  const remoteCalls = [];
  const discoverCalls = [];
  const clientsByEndpoint = new Map();

  let stop;
  try {
    stop = startNativeIntegration({
      portFile,
      dataDir: join(dir, 'plugin-data'),
      home: dir,
      onStatus: () => {},
      parseSessionData: (id, opts) => {
        localCalls.push({ id, opts });
        return {
          conversationId: id,
          modelName: 'local-model',
          contextWindow: { usedTokens: 100, maxTokens: 1000, models: [] },
          telemetry: { stepCount: 1, requestCount: 1, totalTokens: 100, inputTokens: 100, cacheReadTokens: 0, outputTokens: 10 },
          turns: [],
          requests: [],
          errors: [],
          progress: { status: 'complete', tasks: [] }
        };
      },
      remoteTelemetry: {
        async state(host, params) {
          remoteCalls.push({ method: 'state', host, params });
          return {
            conversationId: params.conversationId,
            sqlite: false,
            modelName: 'remote-model',
            contextWindow: { usedTokens: 2000, maxTokens: 100000, models: [] },
            telemetry: { stepCount: 3, requestCount: 2, totalTokens: 2000, inputTokens: 500, cacheReadTokens: 1500, outputTokens: 200 },
            turns: [],
            requests: [],
            errors: [],
            progress: { status: 'running', tasks: [] }
          };
        },
        async subagents(host, params) {
          remoteCalls.push({ method: 'subagents', host, params });
          return {
            sessions: {
              'sub-r1': {
                conversationId: 'sub-r1',
                modelName: 'gemini-hydrogen',
                contextWindow: { usedTokens: 500, maxTokens: 100000, models: [] },
                telemetry: { stepCount: 2, requestCount: 1, totalTokens: 500, inputTokens: 100, cacheReadTokens: 400, outputTokens: 50 },
                requests: []
              }
            }
          };
        },
        async dashboard(host, params) {
          remoteCalls.push({ method: 'dashboard', host, params });
          return { requests: [{ id: 'r1', model: 'gemini-hydrogen', inputTokens: 100, cacheReadTokens: 0, outputTokens: 20, timestampMs: 1 }], totalRequests: 1, errors: [], totalErrors: 0, days: [], updatedAtMs: 1 };
        },
        async close() {
          remoteCalls.push({ method: 'close' });
        }
      },
      discover: async (origin, opts) => {
        discoverCalls.push({ origin, cacheScope: opts.cacheScope, preferFallback: opts.preferFallback });
        return ['sampleNativeName'];
      },
      connect: async endpoint => {
        const isSsh = endpoint.endsWith('/ssh');
        const listeners = new Set();
        const replies = [];
        const client = {
          endpoint,
          listeners,
          replies,
          onEvent(fn) { listeners.add(fn); },
          emit(event) { return Promise.all([...listeners].map(fn => fn(event))); },
          socket: { addEventListener() {}, close() {} },
          async send(method, params = {}) {
            if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'main-frame' } } };
            if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script-1' };
            if (method === 'Runtime.evaluate') {
              const expr = String(params.expression || '');
              if (expr.includes('compatibilityError')) {
                return {
                  result: {
                    value: {
                      version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version,
                      bundleHash: nativeBundleHash(),
                      healthy: true,
                      mounted: isSsh ? 2 : 1,
                      conversationId: isSsh ? 'c-remote' : 'c-local',
                      compatibilityError: '',
                      clientVersion: '2.34.0'
                    }
                  }
                };
              }
              if (expr.includes('navigator.userAgent')) {
                return {
                  result: {
                    value: {
                      ua: 'Mozilla/5.0 Antigravity/2.34.0', isHub: true,
                      sshKind: isSsh ? 'ssh' : '',
                      sshHost: isSsh ? 'homelab' : '',
                      title: isSsh ? 'Proj - Antigravity (SSH: homelab)' : 'Local - Antigravity'
                    }
                  }
                };
              }
              if (expr.includes('globalThis.__agyPowertoolsReceive')) {
                const match = expr.match(/globalThis\.__agyPowertoolsReceive\?\.\((\d+),([\s\S]+)\)$/);
                if (match) replies.push({ id: Number(match[1]), payload: JSON.parse(match[2]) });
                return { result: { value: true } };
              }
              return { result: { value: false } };
            }
            return {};
          }
        };
        clientsByEndpoint.set(endpoint, client);
        return client;
      }
    });

    await stop.ready;
    assert.equal(discoverCalls.length, 2);
    const localDiscover = discoverCalls.find(d => d.origin === 'https://127.0.0.1:5001');
    const sshDiscover = discoverCalls.find(d => d.origin === 'https://127.0.0.1:5002');
    assert.equal(localDiscover.preferFallback, undefined);
    assert.equal(sshDiscover.cacheScope, 'ssh');
    assert.equal(sshDiscover.preferFallback, true);

    const localClient = clientsByEndpoint.get('ws://127.0.0.1:12345/devtools/page/local');
    const sshClient = clientsByEndpoint.get('ws://127.0.0.1:12345/devtools/page/ssh');
    for (const [c, orig] of [[localClient, 'https://127.0.0.1:5001'], [sshClient, 'https://127.0.0.1:5002']]) {
      await c.emit({ method: 'Runtime.executionContextCreated', params: { context: { id: 10, origin: orig, auxData: { isDefault: true, frameId: 'main-frame' } } } });
    }

    const sendRpc = (client, id, body) => client.emit({
      method: 'Runtime.bindingCalled',
      params: { name: '__agyPowertoolsHost', executionContextId: 10, payload: JSON.stringify({ id, ...body }) }
    });

    await sendRpc(localClient, 1, { method: 'state', conversationId: 'c-local' });
    await sendRpc(sshClient, 2, { method: 'state', conversationId: 'c-remote' });
    await sendRpc(sshClient, 3, { method: 'subagents.stats', conversationIds: ['sub-r1'] });
    await sendRpc(sshClient, 4, { method: 'dashboard', force: true });
    await sendRpc(sshClient, 5, { method: 'file.path', uri: 'file:///data/projects/foo%20bar.gd' });
    await sendRpc(sshClient, 6, { method: 'file.open', uri: 'file:///data/projects/foo.gd' });

    assert.equal(localCalls.length, 1);
    assert.equal(localCalls[0].id, 'c-local');
    assert.equal(localClient.replies.find(r => r.id === 1).payload.modelName, 'local-model');
    assert.equal(Object.hasOwn(localClient.replies.find(r => r.id === 1).payload, 'sqlite'), false);

    assert.equal(sshClient.replies.find(r => r.id === 2).payload.modelName, 'remote-model');
    assert.equal(sshClient.replies.find(r => r.id === 2).payload.sqlite, false);
    assert.equal(sshClient.replies.find(r => r.id === 3).payload.items['sub-r1'].shortModel, 'Hydrogen');
    assert.equal(sshClient.replies.find(r => r.id === 4).payload.totalRequests, 1);
    assert.equal(sshClient.replies.find(r => r.id === 5).payload.path, '/data/projects/foo bar.gd');
    assert.match(sshClient.replies.find(r => r.id === 6).payload.error, /SSH/);

    assert.deepEqual(remoteCalls.map(c => c.method), ['state', 'subagents', 'dashboard']);
    assert.deepEqual(remoteCalls[2].params, { force: true, includeCli: true });
    await sendRpc(sshClient, 7, { method: 'settings.set', settings: { includeCliUsage: false } });
    await sendRpc(sshClient, 8, { method: 'dashboard' });
    assert.deepEqual(remoteCalls[3].params, { force: false, includeCli: false });

    const health = await stop.health();
    assert.equal(health.healthy, true);
    assert.equal(health.connected, true);
    assert.equal(health.bundleHash, nativeBundleHash());
    assert.deepEqual(health.windows, [
      { sshHost: null, healthy: true, bundleHash: nativeBundleHash(), mounted: 1, conversationId: 'c-local' },
      { sshHost: 'homelab', healthy: true, bundleHash: nativeBundleHash(), mounted: 2, conversationId: 'c-remote' }
    ]);

    targets[1].title = 'Bare Title On Settings';
    targets[1].url = 'https://127.0.0.1:5002/settings';
    await stop.check();
    const persistedHealth = await stop.health();
    assert.equal(persistedHealth.connected, true);
    assert.deepEqual(persistedHealth.windows, health.windows);
  } finally {
    await stop?.();
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('local state cache invalidates on task.md edits, execution.live/subagent title changes, and single-rate pricing edits, and settings.reset restores backend defaults', async () => {
  const { DEFAULT_SETTINGS } = await import('../lib/settings.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'agy-cache-inv-'));
  const appDataDir = join(dir, 'app');
  const dataDir = join(dir, 'data');
  mkdirSync(dataDir, { recursive: true });
  const cid = 'conv-cache-62';
  seedConversationFixture(appDataDir, cid, 'Verify cache invalidation');

  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '12346\n/devtools/browser/test\n');
  const originalFetch = globalThis.fetch;
  const originalAppData = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDataDir;

  const target = { id: 'local-cache', type: 'page', title: 'Local - Antigravity', url: 'https://127.0.0.1:5011/c/conv-cache-62', webSocketDebuggerUrl: 'ws://127.0.0.1:12346/devtools/page/local-cache' };
  globalThis.fetch = async () => ({ ok: true, json: async () => [target] });

  let parseCalls = 0;
  let capturedClient = null;
  let stop;
  try {
    stop = startNativeIntegration({
      portFile,
      dataDir,
      wsl: false,
      onStatus() {},
      parseSessionData: (id, opts) => {
        parseCalls++;
        return parseSessionData(id, { ...opts, appDataDir });
      },
      discover: async () => ['sampleNativeName'],
      connect: async () => {
        const listeners = new Set();
        const replies = [];
        const client = {
          listeners,
          replies,
          onEvent(fn) { listeners.add(fn); },
          emit(event) { return Promise.all([...listeners].map(fn => fn(event))); },
          socket: { addEventListener() {}, close() {} },
          async send(method, params = {}) {
            if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'main-frame' } } };
            if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script-1' };
            if (method === 'Runtime.evaluate') {
              const expr = String(params.expression || '');
              if (expr.includes('navigator.userAgent')) return { result: { value: { ua: 'Antigravity/2.35.2', isHub: true, sshKind: '', sshHost: '', title: target.title } } };
              if (expr.includes('globalThis.__agyPowertoolsReceive')) {
                const match = expr.match(/globalThis\.__agyPowertoolsReceive\?\.\((\d+),([\s\S]+)\)$/);
                if (match) replies.push({ id: Number(match[1]), payload: JSON.parse(match[2]) });
                return { result: { value: true } };
              }
              return { result: { value: false } };
            }
            return {};
          }
        };
        capturedClient = client;
        return client;
      }
    });

    await stop.ready;
    await capturedClient.emit({ method: 'Runtime.executionContextCreated', params: { context: { id: 10, origin: 'https://127.0.0.1:5011', auxData: { isDefault: true, frameId: 'main-frame' } } } });
    const rpc = async (id, body) => {
      await capturedClient.emit({
        method: 'Runtime.bindingCalled',
        params: { name: '__agyPowertoolsHost', executionContextId: 10, payload: JSON.stringify({ id, ...body }) }
      });
      return capturedClient.replies.find(r => r.id === id)?.payload;
    };

    // 1. Initial idle poll caches payload; second poll with matching knownRev returns unchanged without re-parsing
    const r1 = await rpc(1, { method: 'state', conversationId: cid });
    assert.equal(parseCalls, 1);
    assert.equal(r1.unchanged, undefined);
    assert.equal(r1.progress.completed, 1);
    const rev1 = r1.stateRev;

    const r2 = await rpc(2, { method: 'state', conversationId: cid, knownRev: rev1 });
    assert.equal(parseCalls, 1);
    assert.equal(r2.unchanged, true);
    assert.equal(r2.stateRev, rev1);

    // 2. Updating ONLY brain/<id>/task.md MUST invalidate cache even when transcript/db/telemetry are untouched
    writeFileSync(join(appDataDir, 'brain', cid, 'task.md'), '- [x] Inspect remote telemetry\n- [x] Verify panel completely\n', 'utf8');
    const r3 = await rpc(3, { method: 'state', conversationId: cid, knownRev: rev1 });
    assert.equal(parseCalls, 2);
    assert.equal(r3.unchanged, undefined);
    assert.equal(r3.progress.completed, 2);
    assert.notEqual(r3.stateRev, rev1);

    // 3. Updating ONLY pricing.json single model price (same rates length, same checkedAt) MUST invalidate cache and recompute costUsd
    const baseCost = r3.costUsd;
    writeFileSync(join(dataDir, 'pricing.json'), JSON.stringify({
      checkedAt: '2026-11-26T00:00:00.000Z',
      source: 'test',
      status: 'live',
      rates: [{ model: 'gemini-hydrogen', input: 100, output: 200, cache: 50 }]
    }), 'utf8');
    const r4 = await rpc(4, { method: 'state', conversationId: cid, knownRev: r3.stateRev });
    assert.equal(parseCalls, 3);
    assert.equal(r4.unchanged, undefined);
    assert.ok(r4.costUsd > baseCost, `expected higher cost after rate increase (${r4.costUsd} vs ${baseCost})`);

    writeFileSync(join(dataDir, 'pricing.json'), JSON.stringify({
      checkedAt: '2026-11-26T00:00:00.000Z',
      source: 'test',
      status: 'live',
      rates: [{ model: 'gemini-hydrogen', input: 500, output: 1000, cache: 250 }]
    }), 'utf8');
    const r5 = await rpc(5, { method: 'state', conversationId: cid, knownRev: r4.stateRev });
    assert.equal(parseCalls, 4);
    assert.equal(r5.unchanged, undefined);
    assert.ok(r5.costUsd > r4.costUsd, 'editing single model price with same checkedAt and rates.length must invalidate cache');

    // 4. Keeping all files fixed, toggling ONLY execution.live.waiting MUST invalidate cache and update progress.phase
    const baseExec = {
      conversationId: cid,
      status: 2,
      turnStartStepIndex: 0,
      userTurnStartStepIndex: 0,
      isSystemTurn: false,
      notFullyIdle: false,
      activeSubagents: [],
      live: { waiting: false, lastCase: 'plannerResponse', lastStatus: 2, hasThinking: true, hasResponse: false, toolCallCount: 0, toolName: '' }
    };
    const r6 = await rpc(6, { method: 'state', conversationId: cid, execution: baseExec, knownRev: r5.stateRev });
    assert.equal(parseCalls, 5);
    assert.equal(r6.progress.phase, 'thinking');

    const waitingExec = { ...baseExec, live: { ...baseExec.live, waiting: true, toolName: 'run_command' } };
    const r7 = await rpc(7, { method: 'state', conversationId: cid, execution: waitingExec, knownRev: r6.stateRev });
    assert.equal(parseCalls, 6);
    assert.equal(r7.unchanged, undefined);
    assert.equal(r7.progress.phase, 'waiting');
    assert.equal(r7.progress.phaseDetail, 'run_command');

    assert.ok(Number.isFinite(r7.progress.phaseStartedAtMs));
    const steady = await rpc(70, { method: 'state', conversationId: cid, execution: waitingExec, knownRev: r7.stateRev });
    assert.deepEqual(steady, { unchanged: true, conversationId: cid, stateRev: r7.stateRev });
    assert.ok(Buffer.byteLength(JSON.stringify(steady)) < 128);
    assert.equal(parseCalls, 6);
    const freshWindow = await rpc(71, { method: 'state', conversationId: cid, execution: waitingExec });
    assert.deepEqual(freshWindow, r7);

    // 5. Keeping activeSubagents.length identical (1) while changing subagent title MUST invalidate cache
    const subA = { ...baseExec, status: 1, notFullyIdle: true, activeSubagents: [{ id: 's1', title: 'Researcher A' }], live: null };
    const r8 = await rpc(8, { method: 'state', conversationId: cid, execution: subA, knownRev: r7.stateRev });
    assert.equal(r8.progress.phase, 'subagent');
    assert.equal(r8.progress.phaseDetail, 'Researcher A');
    const subB = { ...subA, activeSubagents: [{ id: 's1', title: 'Debugger B' }] };
    const r9 = await rpc(9, { method: 'state', conversationId: cid, execution: subB, knownRev: r8.stateRev });
    assert.equal(r9.unchanged, undefined);
    assert.equal(r9.progress.phaseDetail, 'Debugger B');

    // 6. settings.reset restores backend DEFAULT_SETTINGS (including OS-detected language)
    const flippedLang = DEFAULT_SETTINGS.language === 'en' ? 'zh-CN' : 'en';
    const setRes = await rpc(10, { method: 'settings.set', settings: { language: flippedLang, compact: false } });
    assert.equal(setRes.language, flippedLang);
    assert.equal(setRes.compact, false);
    const resetRes = await rpc(11, { method: 'settings.reset' });
    assert.deepEqual(resetRes, DEFAULT_SETTINGS);
  } finally {
    await stop?.();
    globalThis.fetch = originalFetch;
    if (originalAppData === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = originalAppData;
    rmSync(dir, { recursive: true, force: true });
  }
});

function resolvePosixShell() {
  if (process.platform !== 'win32') {
    return existsSync('/bin/sh') ? { sh: '/bin/sh', toPosix: p => p } : null;
  }
  const roots = [
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'Git', 'usr', 'bin'),
    process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Git', 'usr', 'bin'),
    'C:\\Program Files\\Git\\usr\\bin'
  ].filter(Boolean);
  for (const binDir of roots) {
    const sh = join(binDir, 'sh.exe');
    const cygpath = join(binDir, 'cygpath.exe');
    if (existsSync(sh) && existsSync(cygpath)) {
      return {
        sh,
        toPosix: p => execFileSync(cygpath, ['-u', p], { encoding: 'utf8' }).trim()
      };
    }
  }
  return null;
}

const POSIX_SHELL = resolvePosixShell();

test('buildShellBootstrap emits a single-line hardened POSIX script without duplicate agy-node probes', () => {
  const bootstrap = buildShellBootstrap();
  assert.equal(bootstrap.trim().includes('\n'), false, 'bootstrap must remain a single line');
  assert.match(bootstrap, /exec "\$NODE" --no-warnings -e '[^']+'/);
  assert.equal(bootstrap.split('.gemini/antigravity/bin/agy-node').length - 1, 1, 'agy-node must only be probed in loop 1');
  assert.equal(bootstrap.split('.antigravity-hub-server/bin/agy-node').length - 1, 1, 'hub-server agy-node must only be probed in loop 1');
  assert.ok(bootstrap.includes('"$HOME"/.antigravity-server/bin/*/node'));
  assert.ok(bootstrap.includes('"$HOME"/.antigravity-hub-server/bin/*/node'));
  assert.ok(bootstrap.includes('"$HOME"/.antigravity-hub-server/bin/node'));
  assert.match(bootstrap, /\[ -f "\$p" \] && \[ -x "\$p" \]/);
  assert.match(bootstrap, /if \[ -z "\$FALLBACK" \]; then FALLBACK="\$p"; fi/);
  assert.doesNotMatch(bootstrap, /\[ -z "\$FALLBACK" \] && FALLBACK="\$p"/);
});

test('buildShellBootstrap prefers highest node:sqlite-capable Node over older PATH node, handles /v2.dev/ HOME, guards dirs, and falls back cleanly', { skip: !POSIX_SHELL }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-boot-'));
  const home = join(dir, "user's home");
  const sysBin = join(dir, 'usr-bin');
  const probeLog = join(dir, 'probes.log');
  mkdirSync(sysBin, { recursive: true });

  const makeMockNode = (targetPath, { label, sqlite, rank, logProbes = false }) => {
    mkdirSync(join(targetPath, '..'), { recursive: true });
    const logLine = logProbes
      ? `printf '%s\\n' '${label}' >> '${POSIX_SHELL.toPosix(probeLog)}'`
      : '';
    const script = [
      '#!/bin/sh',
      'for arg in "$@"; do',
      '  case "$arg" in',
      '    *1000000*)',
      logLine ? `      ${logLine}` : '',
      sqlite ? `      printf '%s' '${rank}'; exit 0 ;;` : '      exit 1 ;;',
      '    *node:sqlite*)',
      logLine ? `      ${logLine}` : '',
      sqlite ? '      exit 0 ;;' : '      exit 1 ;;',
      '    *__AGY_PT__*)',
      `      printf 'SELECTED:%s\\n' '${label}'; exit 0 ;;`,
      '  esac',
      'done',
      'exit 1',
      ''
    ].filter(Boolean).join('\n');
    writeFileSync(targetPath, script, { mode: 0o755 });
  };

  const runBootstrap = ({ homeDir = home, pathBin = sysBin, setE = true } = {}) => new Promise((resolve, reject) => {
    const args = setE ? ['-e', '-s'] : ['-s'];
    const child = spawn(POSIX_SHELL.sh, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        HOME: POSIX_SHELL.toPosix(homeDir),
        PATH: `${POSIX_SHELL.toPosix(pathBin)}:/usr/bin:/bin`
      }
    });
    let out = '', err = '';
    child.stdout.on('data', c => { out += String(c); });
    child.stderr.on('data', c => { err += String(c); });
    child.on('error', reject);
    child.on('close', code => resolve({ code, out, err }));
    child.stdin.end(buildShellBootstrap({ systemCandidates: [] }));
  });

  try {
    // 1. Only legacy Node v18 in PATH + executable directory at ~/.local/bin/node -> ignores directory and falls back cleanly to legacy PATH node
    mkdirSync(join(home, '.local/bin/node'), { recursive: true, mode: 0o755 });
    makeMockNode(join(sysBin, 'node'), { label: 'path-v18', sqlite: false, rank: 18020008 });
    const fallbackRes = await runBootstrap();
    assert.equal(fallbackRes.code, 0, fallbackRes.err);
    assert.match(fallbackRes.out, /SELECTED:path-v18/);

    // 2. Legacy v18 in PATH + non-sqlite agy-node binaries + nvm v8 (lexicographically > v22), v16, v22.22.0, v22.23.3
    //    -> probes each agy-node only once, skips pre-v22 nvm versions, and picks highest sqlite-capable v22.23.3
    makeMockNode(join(home, '.gemini/antigravity/bin/agy-node'), { label: 'agy-legacy', sqlite: false, rank: 20018000, logProbes: true });
    makeMockNode(join(home, '.antigravity-hub-server/bin/agy-node'), { label: 'hub-legacy', sqlite: false, rank: 20018000, logProbes: true });
    makeMockNode(join(home, '.nvm/versions/node/v8.17.0/bin/node'), { label: 'nvm-v8', sqlite: false, rank: 8017000, logProbes: true });
    makeMockNode(join(home, '.nvm/versions/node/v16.20.2/bin/node'), { label: 'nvm-v16', sqlite: false, rank: 16020002, logProbes: true });
    makeMockNode(join(home, '.nvm/versions/node/v22.22.0/bin/node'), { label: 'nvm-v22.22.0', sqlite: true, rank: 22022000 });
    makeMockNode(join(home, '.nvm/versions/node/v22.23.3/bin/node'), { label: 'nvm-v22.23.3', sqlite: true, rank: 22023003 });
    const upgradedRes = await runBootstrap();
    assert.equal(upgradedRes.code, 0, upgradedRes.err);
    assert.match(upgradedRes.out, /SELECTED:nvm-v22\.23\.3/);
    const probed = readFileSync(probeLog, 'utf8').trim().split(/\r?\n/);
    assert.deepEqual(probed, ['agy-legacy', 'hub-legacy'], 'agy-node candidates must be probed once and pre-v22 nvm dirs skipped');

    // 3. $HOME containing /v2.dev/ (and /16.04/) must NOT skip valid Node 22 binaries under nvm or fnm
    const devHome = join(dir, 'v2.dev', '16.04', 'home');
    makeMockNode(join(devHome, '.nvm/versions/node/v22.14.0/bin/node'), { label: 'dev-nvm-v22.14.0', sqlite: true, rank: 22014000 });
    makeMockNode(join(devHome, '.local/share/fnm/node-versions/v22.23.3/installation/bin/node'), { label: 'dev-fnm-v22.23.3', sqlite: true, rank: 22023003 });
    makeMockNode(join(devHome, '.local/share/fnm/node-versions/v20.11.0/installation/bin/node'), { label: 'dev-fnm-v20', sqlite: false, rank: 20011000 });
    const devHomeRes = await runBootstrap({ homeDir: devHome });
    assert.equal(devHomeRes.code, 0, devHomeRes.err);
    assert.match(devHomeRes.out, /SELECTED:dev-fnm-v22\.23\.3/);

    // Server releases can use commit directory names or put node next to language_server in bin.
    makeMockNode(join(home, '.antigravity-server/bin/abc/node'), { label: 'server-v24', sqlite: true, rank: 24001000 });
    makeMockNode(join(home, '.antigravity-hub-server/bin/def/node'), { label: 'hub-v25', sqlite: true, rank: 25001000 });
    makeMockNode(join(home, '.antigravity-hub-server/bin/node'), { label: 'hub-v23', sqlite: true, rank: 23001000 });
    const bundledRes = await runBootstrap();
    assert.equal(bundledRes.code, 0, bundledRes.err);
    assert.match(bundledRes.out, /SELECTED:hub-v25/);
    rmSync(join(home, '.antigravity-hub-server/bin/def/node'));
    const serverRes = await runBootstrap();
    assert.equal(serverRes.code, 0, serverRes.err);
    assert.match(serverRes.out, /SELECTED:server-v24/);
    rmSync(join(home, '.antigravity-server/bin/abc/node'));
    const flatRes = await runBootstrap();
    assert.equal(flatRes.code, 0, flatRes.err);
    assert.match(flatRes.out, /SELECTED:hub-v23/);

    // A compatible PATH node skips the ranked candidates.
    makeMockNode(join(home, '.antigravity-server/bin/abc/node'), { label: 'server-v24', sqlite: true, rank: 24001000 });
    rmSync(join(home, '.gemini'), { recursive: true, force: true });
    rmSync(join(home, '.antigravity-hub-server'), { recursive: true, force: true });
    makeMockNode(join(sysBin, 'node'), { label: 'path-v22', sqlite: true, rank: 22014000 });
    const fastRes = await runBootstrap();
    assert.equal(fastRes.code, 0, fastRes.err);
    assert.match(fastRes.out, /SELECTED:path-v22/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createRemoteTelemetryBridge drops session cleanly when stdout exceeds maxStdoutBufferBytes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-overflow-'));
  const userDataDir = join(dir, 'user-data');
  mkdirSync(userDataDir, { recursive: true });
  const childRefs = [];
  const bridge = createRemoteTelemetryBridge({
    userDataDir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    maxStdoutBufferBytes: 1024,
    spawnProcess: () => {
      const child = spawn(process.execPath, ['-e', 'process.stdout.write("A".repeat(4096)); setInterval(() => {}, 1000);'], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
      childRefs.push(child);
      return child;
    }
  });
  try {
    await assert.rejects(() => bridge.dashboard('homelab'), /输出缓冲区超限/);
  } finally {
    await bridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #398: remote worker stabilizes streaming state knownRev, caches unchanged files, and serves windowed minimal quotaRequests', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-398-'));
  const userDataDir = join(dir, 'userdata');
  const appDataDir = join(dir, 'remote-appdata');
  mkdirSync(userDataDir, { recursive: true });
  seedConversationFixture(appDataDir, 'conv-stream', 'Long streaming conversation');
  // Seed an old (30d ago) conversation and a recent (2h ago) conversation into SQLite for quotaRequests windowing
  const seedTimedConv = (id, epochSec) => {
    const logsDir = join(appDataDir, 'brain', id, '.system_generated', 'logs');
    mkdirSync(logsDir, { recursive: true });
    writeFileSync(join(logsDir, 'transcript.jsonl'),
      JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: new Date(epochSec * 1000).toISOString(), content: `<USER_REQUEST>Prompt ${id}</USER_REQUEST>` }) + '\n' +
      JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: new Date((epochSec + 1) * 1000).toISOString(), input_tokens: 1000, cache_read_tokens: 500, output_tokens: 250, content: `Reply ${id}` }) + '\n'
    );
    const db = new DatabaseSync(join(appDataDir, 'conversations', `${id}.db`));
    try {
      db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
      const context = concat(integer(1, 1500), integer(4, 200000), bytesField(3, bytesField(1, concat(bytesField(1, 'Chat Messages'), integer(4, 1500)))));
      const generation = bytesField(1, concat(
        bytesField(4, concat(integer(2, 1000), integer(3, 250), integer(5, 500))),
        bytesField(9, bytesField(10, context)),
        bytesField(11, duration(1)),
        bytesField(12, duration(3)),
        bytesField(19, 'gemini-neon')
      ));
      const genWithSteps = concat(generation, integer(2, 1), bytesField(4, `req-${id}`));
      db.prepare('INSERT INTO gen_metadata(idx, data) VALUES (?, ?)').run(0, genWithSteps);
      const t0 = concat(bytesField(1, timestamp(epochSec)), bytesField(8, timestamp(epochSec)));
      const t1 = concat(bytesField(1, timestamp(epochSec + 1)), bytesField(6, timestamp(epochSec + 2)), bytesField(7, timestamp(epochSec + 4)), bytesField(8, timestamp(epochSec + 4)));
      db.prepare('INSERT INTO steps(idx, step_type, metadata) VALUES (?, ?, ?)').run(0, 1, t0);
      db.prepare('INSERT INTO steps(idx, step_type, metadata) VALUES (?, ?, ?)').run(1, 2, t1);
    } finally {
      db.close();
    }
  };
  const nowSec = Math.floor(Date.now() / 1000);
  seedTimedConv('conv-old', nowSec - 30 * 86400);
  seedTimedConv('conv-recent', nowSec - 7200);

  const cfgPath = join(userDataDir, 'custom.ssh');
  writeFileSync(cfgPath, 'Host homelab\n');
  writeFileSync(join(userDataDir, 'ssh_windows.json'), JSON.stringify({
    version: 1,
    windows: [{ host: 'homelab', configFile: cfgPath }]
  }));

  const harnessScript = `
    let buf = "";
    process.stdin.setEncoding("utf8");
    const onBoot = chunk => {
      buf += chunk;
      const idx = buf.indexOf("\\n");
      if (idx < 0) return;
      process.stdin.removeListener("data", onBoot);
      process.stdin.pause();
      const line = buf.slice(0, idx);
      const m = line.match(/exec "\\$NODE" --no-warnings -e '([^']+)'/);
      if (!m) process.exit(2);
      new Function("require", m[1])(require);
    };
    process.stdin.on("data", onBoot);
    process.stdin.resume();
  `;

  const bridge = createRemoteTelemetryBridge({
    userDataDir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    spawnProcess: (_cmd, _args, opts) => spawn(process.execPath, ['--no-warnings', '-e', harnessScript], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...opts.env, ANTIGRAVITY_APP_DATA_DIR: appDataDir }
    })
  });

  try {
    const t0 = Date.now() - 4000;
    const baseExec = {
      conversationId: 'conv-stream',
      status: 2,
      turnStartStepIndex: 0,
      userTurnStartStepIndex: 0,
      isSystemTurn: false,
      notFullyIdle: false,
      activeSubagents: [],
      live: { waiting: false, lastCase: 'plannerResponse', lastStatus: 2, hasThinking: false, hasResponse: true, toolCallCount: 0, toolName: '', lastActivityAtMs: t0 }
    };
    const r1 = await bridge.state('homelab', { conversationId: 'conv-stream', execution: baseExec });
    assert.ok(r1.rev);
    assert.equal(r1.progress.status, 'running');
    assert.equal(r1.progress.phase, 'streaming');

    // Advancing ONLY live.lastActivityAtMs across polls MUST hit unchanged:true with the exact same rev
    const r2 = await bridge.state('homelab', {
      conversationId: 'conv-stream',
      execution: { ...baseExec, live: { ...baseExec.live, lastActivityAtMs: t0 + 2000 } },
      knownRev: r1.rev
    });
    assert.deepEqual(r2, { unchanged: true, rev: r1.rev });

    const r3 = await bridge.state('homelab', {
      conversationId: 'conv-stream',
      execution: { ...baseExec, live: { ...baseExec.live, lastActivityAtMs: t0 + 60000 } },
      knownRev: r1.rev
    });
    assert.deepEqual(r3, { unchanged: true, rev: r1.rev });

    // Toggling hasLastActivity (finite -> undefined) MUST invalidate rev
    const { lastActivityAtMs: _drop, ...liveNoAct } = baseExec.live;
    const rNoAct = await bridge.state('homelab', {
      conversationId: 'conv-stream',
      execution: { ...baseExec, live: liveNoAct },
      knownRev: r1.rev
    });
    assert.equal(rNoAct.unchanged, undefined);
    assert.notEqual(rNoAct.rev, r1.rev);

    // Changing execution phase (streaming -> thinking) MUST invalidate rev
    const rThink = await bridge.state('homelab', {
      conversationId: 'conv-stream',
      execution: { ...baseExec, live: { ...baseExec.live, hasResponse: false, hasThinking: true } },
      knownRev: r1.rev
    });
    assert.equal(rThink.unchanged, undefined);
    assert.equal(rThink.progress.phase, 'thinking');

    // Modifying task.md on disk MUST invalidate the file-stamp stateCache
    writeFileSync(join(appDataDir, 'brain', 'conv-stream', 'task.md'), '- [x] Step 1\n- [ ] Step 2\n');
    const rDisk = await bridge.state('homelab', {
      conversationId: 'conv-stream',
      execution: baseExec,
      knownRev: r1.rev
    });
    assert.equal(rDisk.unchanged, undefined);
    assert.equal(rDisk.progress.total, 2);
    assert.equal(rDisk.progress.completed, 1);

    // quotaRequests filters old rows (> sinceMs), omits errors/days, and strips non-quota fields
    const sinceMs = Date.now() - 6 * 3600_000;
    const q1 = await bridge.quotaRequests('homelab', { force: true, sinceMs });
    assert.equal(q1.errors, undefined);
    assert.equal(q1.days, undefined);
    assert.ok(Array.isArray(q1.requests));
    const ids = q1.requests.map(r => r.id);
    assert.ok(ids.some(id => id.includes('conv-recent')), `recent request within window must be included; got ${JSON.stringify(ids)}`);
    assert.equal(ids.some(id => id.includes('conv-old')), false, '30d old request must be excluded by sinceMs');
    const recentRow = q1.requests.find(r => r.id.includes('conv-recent'));
    assert.equal(recentRow.projectPath, undefined);
    assert.equal(recentRow.retryErrors, undefined);
    assert.equal(recentRow.inputTokens, 1000);
    assert.equal(recentRow.outputTokens, 250);

    // Second quotaRequests call hits unchanged:true snapshot cache on bridge
    const q2 = await bridge.quotaRequests('homelab', { sinceMs });
    assert.deepEqual(q2.requests, q1.requests);
  } finally {
    await bridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #398: host anchors SSH silentSinceMs in local clock, keeps local/SSH streaming unchanged, and routes quota.observe to quotaRequests', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-host-398-'));
  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '19222\n/devtools/browser/test\n');
  const originalFetch = globalThis.fetch;
  const originalAppData = process.env.ANTIGRAVITY_APP_DATA_DIR;
  process.env.ANTIGRAVITY_APP_DATA_DIR = dir;
  seedConversationFixture(dir, 'local-stream', 'Local streaming test');

  const clientsByEndpoint = new Map();
  let sshQuotaCalls = [];
  let sshDashboardCalls = 0;
  const remoteTelemetry = {
    resolveConnection: () => ({ host: 'homelab', configFile: '' }),
    state: async (_host, params) => {
      if (params.knownRev === 'rev-ssh-1') return { unchanged: true, rev: 'rev-ssh-1' };
      return {
        rev: 'rev-ssh-1',
        conversationId: params.conversationId,
        modelName: 'Gemini 4 Neon',
        requests: [],
        turns: [],
        telemetry: {},
        contextWindow: {},
        progress: {
          status: 'running',
          phase: 'streaming',
          elapsedMs: 12000,
          phaseElapsedMs: 8000,
          // Simulate remote clock +180s ahead (would falsely fire #297 stall without local clock anchoring!)
          silentMs: 180000,
          silentSinceMs: Date.now() - 180000
        }
      };
    },
    quotaRequests: async (_host, params) => {
      sshQuotaCalls.push(params);
      return { requests: [] };
    },
    dashboard: async () => {
      sshDashboardCalls++;
      return { requests: [], errors: [], days: [] };
    },
    close: async () => {}
  };

  let stop;
  try {
    globalThis.fetch = async () => ({
      json: async () => [
        { id: 'ssh-page', type: 'page', title: 'app - Antigravity (SSH: homelab)', url: 'https://127.0.0.1:4200/c/ssh-1', webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/ssh-1' },
        { id: 'local-page', type: 'page', title: 'app - Antigravity', url: 'https://127.0.0.1:4200/c/local-1', webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/local-1' }
      ]
    });
    stop = startNativeIntegration({
      portFile,
      dataDir: join(dir, 'plugin-data'),
      home: dir,
      wsl: false,
      remoteTelemetry,
      onStatus: () => {},
      discover: async () => ['sampleNativeName'],
      connect: async endpoint => {
        const isSsh = endpoint.endsWith('/ssh-1');
        const listeners = new Set();
        const replies = new Map();
        const waiters = new Map();
        const client = {
          endpoint,
          onEvent(fn) { listeners.add(fn); },
          emit(event) { return Promise.all([...listeners].map(fn => fn(event))); },
          socket: { addEventListener() {}, close() {} },
          waitReply(id) {
            if (replies.has(id)) return Promise.resolve(replies.get(id));
            return new Promise((res, rej) => {
              const t = setTimeout(() => rej(new Error(`RPC ${id} timed out`)), 4000);
              waiters.set(id, payload => { clearTimeout(t); res(payload); });
            });
          },
          async send(method, params = {}) {
            if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'main-frame' } } };
            if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script-1' };
            if (method === 'Runtime.evaluate') {
              const expr = String(params.expression || '');
              if (expr.includes('compatibilityError')) {
                return {
                  result: {
                    value: {
                      version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version,
                      bundleHash: nativeBundleHash(),
                      healthy: true,
                      mounted: 1,
                      conversationId: isSsh ? 'ssh-conv' : 'local-stream',
                      compatibilityError: '',
                      clientVersion: '2.38.0'
                    }
                  }
                };
              }
              if (expr.includes('navigator.userAgent')) {
                return {
                  result: {
                    value: {
                      ua: 'Mozilla/5.0 Antigravity/2.38.0', isHub: true,
                      sshKind: isSsh ? 'ssh' : '',
                      sshHost: isSsh ? 'homelab' : '',
                      title: isSsh ? 'app - Antigravity (SSH: homelab)' : 'app - Antigravity'
                    }
                  }
                };
              }
              if (expr.includes('globalThis.__agyPowertoolsReceive')) {
                const match = expr.match(/globalThis\.__agyPowertoolsReceive\?\.\((\d+),([\s\S]+)\)$/);
                if (match) {
                  const id = Number(match[1]);
                  const payload = JSON.parse(match[2]);
                  replies.set(id, payload);
                  const w = waiters.get(id);
                  if (w) { waiters.delete(id); w(payload); }
                }
                return { result: { value: true } };
              }
              return { result: { value: false } };
            }
            return {};
          }
        };
        clientsByEndpoint.set(endpoint, client);
        return client;
      }
    });
    await stop.ready;
    const sshClient = clientsByEndpoint.get('ws://127.0.0.1:19222/devtools/page/ssh-1');
    const localClient = clientsByEndpoint.get('ws://127.0.0.1:19222/devtools/page/local-1');
    assert.ok(sshClient && localClient, 'both SSH and local CDP clients must connect');
    for (const c of [sshClient, localClient]) {
      await c.emit({ method: 'Runtime.executionContextCreated', params: { context: { id: 10, origin: 'https://127.0.0.1:4200', auxData: { isDefault: true, frameId: 'main-frame' } } } });
    }
    const rpc = async (client, id, payload) => {
      const p = client.waitReply(id);
      await client.emit({
        method: 'Runtime.bindingCalled',
        params: { name: '__agyPowertoolsHost', executionContextId: 10, payload: JSON.stringify({ id, ...payload }) }
      });
      return await p;
    };

    const act1 = Date.now() - 1000;
    const sshExec1 = { status: 2, live: { hasResponse: true, hasThinking: false, waiting: false, lastActivityAtMs: act1 } };
    const sr1 = await rpc(sshClient, 1, { method: 'state', conversationId: 'ssh-conv', execution: sshExec1 });
    assert.equal(sr1.progress.silentSinceMs, act1, 'must anchor silentSinceMs in local clock domain despite +180s remote skew');
    assert.ok(sr1.progress.silentMs < 5000, 'silentMs must reflect local clock (<5s), not +180s skew');

    // Second SSH poll with advancing lastActivityAtMs returns tiny unchanged:true without bumping stateRev
    const act2 = Date.now();
    const sr2 = await rpc(sshClient, 2, {
      method: 'state', conversationId: 'ssh-conv',
      execution: { ...sshExec1, live: { ...sshExec1.live, lastActivityAtMs: act2 } },
      knownRev: sr1.stateRev
    });
    assert.deepEqual(sr2, { unchanged: true, conversationId: 'ssh-conv', stateRev: sr1.stateRev });

    // A fresh window without knownRev sees the updated local silentSinceMs
    const srFresh = await rpc(sshClient, 3, {
      method: 'state', conversationId: 'ssh-conv',
      execution: { ...sshExec1, live: { ...sshExec1.live, lastActivityAtMs: act2 } }
    });
    assert.equal(srFresh.progress.silentSinceMs, act2);

    // Future bogus lastActivityAtMs must NOT overwrite silentSinceMs and mask #297 stall warnings
    const srBogus = await rpc(sshClient, 10, {
      method: 'state', conversationId: 'conv-ssh',
      execution: { ...sshExec1, live: { ...sshExec1.live, lastActivityAtMs: Date.now() + 60_000 } }
    });
    assert.notEqual(srBogus.progress.silentSinceMs, Date.now() + 60_000);
    assert.ok(srBogus.progress.silentSinceMs <= Date.now());

    // Local streaming state also keeps unchanged:true as lastActivityAtMs advances
    const locExec1 = { conversationId: 'local-stream', status: 2, turnStartStepIndex: 0, userTurnStartStepIndex: 0, live: { hasResponse: true, hasThinking: false, waiting: false, lastActivityAtMs: act1 } };
    const lr1 = await rpc(localClient, 4, { method: 'state', conversationId: 'local-stream', execution: locExec1 });
    const lr2 = await rpc(localClient, 5, {
      method: 'state', conversationId: 'local-stream',
      execution: { ...locExec1, live: { ...locExec1.live, lastActivityAtMs: act2 } },
      knownRev: lr1.stateRev
    });
    assert.deepEqual(lr2, { unchanged: true, conversationId: 'local-stream', stateRev: lr1.stateRev });

    // SSH quota.observe uses remote.quotaRequests with windowed sinceMs for REAL nested group.buckets shape
    const now = Date.now();
    await rpc(sshClient, 6, {
      method: 'quota.observe',
      accountKey: '',
      groups: [{
        displayName: 'Gemini',
        buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.7, resetTimeMs: now + 3 * 3600_000 }]
      }]
    });
    assert.equal(sshDashboardCalls, 0, 'quota.observe must not pull full dashboard when quotaRequests is available');
    assert.equal(sshQuotaCalls.length, 1);
    const fiveHExpected = now - 5 * 3600_000;
    assert.ok(sshQuotaCalls[0].sinceMs <= fiveHExpected && sshQuotaCalls[0].sinceMs >= now - 36 * 3600_000, `unexpected 5h sinceMs: ${now - sshQuotaCalls[0].sinceMs}ms ago`);

    await rpc(sshClient, 7, {
      method: 'quota.observe',
      accountKey: '',
      groups: [{
        displayName: 'Gemini',
        buckets: [{ bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.5, resetTimeMs: now + 4 * 86400_000 }]
      }]
    });
    assert.equal(sshQuotaCalls.length, 2);
    assert.ok(sshQuotaCalls[1].sinceMs <= now - 7 * 86400_000 && sshQuotaCalls[1].sinceMs >= now - 10 * 86400_000, `unexpected weekly sinceMs: ${now - sshQuotaCalls[1].sinceMs}ms ago`);
  } finally {
    await stop?.();
    globalThis.fetch = originalFetch;
    if (originalAppData === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = originalAppData;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SSH remote worker supports includeToolDetails:false on state and serves turn.toolDetails on demand', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-turn-tools-'));
  const appDataDir = join(dir, 'appdata');
  const logs = join(appDataDir, 'brain', 'conv-ssh-tools', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  writeFileSync(join(logs, 'transcript.jsonl'), [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-06T10:00:00Z', content: 'Run check' }),
    JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:01Z', content: '', tool_calls: [{ name: 'run_command', args: { CommandLine: 'ls -la', toolSummary: 'List files' } }] }),
    JSON.stringify({ step_index: 2, type: 'GENERIC', content: 'Created At: 2026-12-06T10:00:01Z\nCompleted At: 2026-12-06T10:00:02Z\ntotal 42' }),
    JSON.stringify({ step_index: 3, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:03Z', content: 'Listed' })
  ].join('\n') + '\n');

  const harnessScript = `
    process.stdin.setEncoding("utf8");
    let buf = "";
    const onBoot = chunk => {
      buf += chunk;
      const idx = buf.indexOf("\\n");
      if (idx < 0) return;
      process.stdin.removeListener("data", onBoot);
      process.stdin.pause();
      const line = buf.slice(0, idx);
      const m = line.match(/exec "\\$NODE" --no-warnings -e '([^']+)'/);
      if (!m) { console.error("bad bootstrap:", line); process.exit(2); }
      new Function("require", m[1])(require);
    };
    process.stdin.on("data", onBoot);
    process.stdin.resume();
  `;
  const bridge = createRemoteTelemetryBridge({
    userDataDir: dir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    backoffMs: 60000,
    spawnProcess: (_command, _args, opts) => spawn(process.execPath, ['--no-warnings', '-e', harnessScript], {
      env: { ...opts.env, ANTIGRAVITY_APP_DATA_DIR: appDataDir },
      stdio: ['pipe', 'pipe', 'pipe']
    })
  });
  try {
    const slimState = await bridge.state('toolbox', { conversationId: 'conv-ssh-tools', includeToolDetails: false });
    assert.equal(slimState.turns[0].toolCallCount, 1);
    assert.deepEqual(slimState.turns[0].toolCalls, []);
    assert.deepEqual(slimState.turns[0].toolGroups, []);

    const fullState = await bridge.state('toolbox', { conversationId: 'conv-ssh-tools', includeToolDetails: true });
    assert.equal(fullState.turns[0].toolCalls.length, 1);
    assert.equal(fullState.turns[0].toolGroups.length, 1);

    const details = await bridge.turnToolDetails('toolbox', { conversationId: 'conv-ssh-tools', stepIndexStart: 0 });
    assert.equal(details.ok, true);
    assert.equal(details.toolCount, 1);
    assert.deepEqual(details.toolGroups, fullState.turns[0].toolGroups);

    await assert.rejects(() => bridge.turnToolDetails('toolbox', { conversationId: 'conv-ssh-tools', stepIndexStart: null }), /无效的轮次起始索引/);
    await assert.rejects(() => bridge.turnToolDetails('toolbox', { conversationId: 'conv-ssh-tools', stepIndexStart: '' }), /无效的轮次起始索引/);
    await assert.rejects(() => bridge.turnToolDetails('toolbox', { conversationId: '../bad', stepIndexStart: 0 }), /无效的会话 ID/);
  } finally {
    await bridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #463: SSH non-interactive auth failures surface actionable ssh-agent guidance and back off longer than transient disconnects', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-463-'));
  let authSpawns = 0;
  let transientSpawns = 0;

  const authBridge = createRemoteTelemetryBridge({
    userDataDir: dir,
    backoffMs: 25,
    authBackoffMs: 60000,
    spawnProcess: () => {
      authSpawns++;
      return spawn(process.execPath, ['-e', 'process.stderr.write("root@example.com: Permission denied (publickey).\\n"); process.exit(255);'], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
    }
  });
  const transientBridge = createRemoteTelemetryBridge({
    userDataDir: dir,
    backoffMs: 25,
    authBackoffMs: 60000,
    spawnProcess: () => {
      transientSpawns++;
      return spawn(process.execPath, ['-e', 'process.stderr.write("ssh: connect to host example.com: Connection reset\\n"); process.exit(255);'], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
    }
  });

  try {
    await assert.rejects(
      () => authBridge.state('box-auth', { conversationId: 'conv-1' }),
      err => {
        assert.match(err.message, /SSH 远端免密认证失败/);
        assert.match(err.message, /Permission denied \(publickey\)\./);
        assert.match(err.message, /ssh-agent|ssh-add/);
        assert.doesNotMatch(err.message, /[\u00b7\u2022\u2027\u30fb]/u);
        return true;
      }
    );
    await assert.rejects(() => transientBridge.state('box-net', { conversationId: 'conv-1' }), /SSH 远端会话已断开.*Connection reset/);

    await new Promise(r => setTimeout(r, 45));

    // Transient failure backoff (25ms) has expired and retries; auth failure backoff (60s) still suppresses automatic retries
    await assert.rejects(() => authBridge.state('box-auth', { conversationId: 'conv-1' }), /SSH 远端免密认证失败/);
    assert.equal(authSpawns, 1, 'auth failure must stay in extended authBackoffMs to avoid fail2ban retry storms');
    await assert.rejects(() => transientBridge.state('box-net', { conversationId: 'conv-1' }), /SSH 远端会话已断开/);
    assert.equal(transientSpawns, 2, 'transient disconnect retries after short backoffMs');

    // Manual forced refresh still bypasses authBackoffMs immediately
    await assert.rejects(() => authBridge.dashboard('box-auth', { force: true }), /SSH 远端免密认证失败/);
    assert.equal(authSpawns, 2, 'force:true must bypass extended authBackoffMs');
  } finally {
    await authBridge.close();
    await transientBridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

function dashboardHarness(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const requests = [];
  const children = [];
  const bridge = createRemoteTelemetryBridge({
    maxStdoutBufferBytes: 1024,
    spawnProcess() {
      const child = new EventEmitter();
      children.push(child);
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.send = msg => child.stdout.emit('data', `__AGY_PT__:${JSON.stringify(msg)}\n`);
      child.stdin = { write(line) {
        if (!line.startsWith('{')) return;
        const req = JSON.parse(line);
        requests.push({ ...req, reply: result => child.send({ type: 'res', id: req.id, result }) });
      } };
      queueMicrotask(() => child.send({ type: 'ready' }));
      return child;
    }
  });
  t.after(() => bridge.close());
  return { bridge, requests, children, flush: () => new Promise(resolve => setImmediate(resolve)) };
}

test('SSH dashboard succeeds after 12s while state still times out at 8s', async t => {
  const { bridge, requests, flush } = dashboardHarness(t);
  const host = { host: 'box' };
  const dashboard = bridge.dashboard(host);
  const state = assert.rejects(bridge.state(host), /state 超时/);
  await flush();
  t.mock.timers.tick(8000);
  await state;
  t.mock.timers.tick(4000);
  requests[0].reply({ rev: 'slow' });
  assert.deepEqual(await dashboard, { rev: 'slow' });
});

test('SSH dashboard coalesces per connection and options, keeping force separate and the newest revision', async t => {
  const { bridge, requests, flush } = dashboardHarness(t);
  const host = { host: 'box' };
  const options = { includeCli: true, includeT3Acp: true };
  const normal = bridge.dashboard(host, options);
  const duplicate = bridge.dashboard(host, { includeT3Acp: true, includeCli: true, force: false });
  const force = bridge.dashboard(host, { ...options, force: true });
  const others = [bridge.dashboard(host, { includeCli: false }), bridge.dashboard({ host: 'other' }, options),
    bridge.dashboard({ ...host, configFile: process.execPath }, options), bridge.dashboard(host, { ...options, knownRev: 'v1' })];
  await flush();
  assert.equal(requests.length, 6);
  assert.equal(requests[1].params.force, true);
  requests[1].reply({ rev: 'new' });
  await force;
  requests[0].reply({ rev: 'old' });
  assert.equal(await normal, await duplicate);
  for (const req of requests.slice(2)) req.reply({ rev: 'other' });
  await Promise.all(others);
  const next = bridge.dashboard(host, options);
  await flush();
  assert.equal(requests.at(-1).params.knownRev, 'new');
  requests.at(-1).reply({ unchanged: true, rev: 'new' });
  assert.deepEqual(await next, { rev: 'new' });
});

test('SSH dashboard timeout suppresses immediate retries and discards late responses', async t => {
  const { bridge, requests, flush } = dashboardHarness(t);
  const host = { host: 'box' };
  const expired = assert.rejects(bridge.dashboard(host), /dashboard 超时/);
  await flush();
  t.mock.timers.tick(23000);
  await expired;
  await assert.rejects(bridge.dashboard(host), /dashboard 超时/);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(5000);
  const retry = bridge.dashboard(host);
  await flush();
  requests[1].reply({ rev: 'fresh' });
  await retry;
  requests[0].reply({ rev: 'stale' });
  const next = bridge.dashboard(host);
  await flush();
  assert.equal(requests[2].params.knownRev, 'fresh');
  requests[2].reply({ unchanged: true, rev: 'fresh' });
  assert.deepEqual(await next, { rev: 'fresh' });
});

for (const [failure, pattern] of [['crash', /exit 42/], ['auth', /免密认证失败.*Permission denied/], ['overflow', /输出缓冲区超限/]]) {
  test(`SSH dashboard reports ${failure} to every waiting caller`, async t => {
    const { bridge, children, requests, flush } = dashboardHarness(t);
    const replies = [1, 2].map(() => assert.rejects(bridge.dashboard({ host: 'box' }), pattern));
    await flush();
    assert.equal(requests.length, 1);
    if (failure === 'auth') children[0].stderr.emit('data', 'Permission denied (publickey)');
    if (failure === 'overflow') children[0].stdout.emit('data', 'x'.repeat(1025));
    else children[0].emit('close', 42);
    await Promise.all(replies);
  });
}

test('remote worker compresses dashboard wire payload with compact rows and gzip while preserving unpacked snapshot identity and knownRev', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ssh-gz-dash-'));
  const userDataDir = join(dir, 'userdata');
  const appDataDir = join(dir, 'remote-appdata');
  mkdirSync(userDataDir, { recursive: true });
  seedConversationFixture(appDataDir, 'conv-gz-1', 'Compress dashboard one');
  seedConversationFixture(appDataDir, 'conv-gz-2', 'Compress dashboard two');

  const cfgPath = join(userDataDir, 'custom.ssh');
  writeFileSync(cfgPath, 'Host homelab\n');
  writeFileSync(join(userDataDir, 'ssh_windows.json'), JSON.stringify({
    version: 1,
    windows: [{ host: 'homelab', configFile: cfgPath }]
  }));

  const stdoutFrames = [];
  const harnessScript = `
    let buf = "";
    process.stdin.setEncoding("utf8");
    const onBoot = chunk => {
      buf += chunk;
      const idx = buf.indexOf("\\n");
      if (idx < 0) return;
      process.stdin.removeListener("data", onBoot);
      process.stdin.pause();
      const line = buf.slice(0, idx);
      const m = line.match(/exec "\\$NODE" --no-warnings -e '([^']+)'/);
      if (!m) { console.error("bad bootstrap:", line); process.exit(2); }
      new Function("require", m[1])(require);
    };
    process.stdin.on("data", onBoot);
    process.stdin.resume();
  `;

  const bridge = createRemoteTelemetryBridge({
    userDataDir,
    connectTimeoutMs: 5000,
    requestTimeoutMs: 5000,
    spawnProcess: (_command, _args, opts) => {
      const child = spawn(process.execPath, ['--no-warnings', '-e', harnessScript], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...opts.env, ANTIGRAVITY_APP_DATA_DIR: appDataDir }
      });
      child.stdout.on('data', chunk => stdoutFrames.push(String(chunk)));
      return child;
    }
  });

  try {
    const dash = await bridge.dashboard('homelab', { force: true });
    const rawStdout = stdoutFrames.join('');
    assert.ok(rawStdout.includes('"compressedDashboard":'), 'expected compressedDashboard wire payload');
    assert.equal(rawStdout.includes('"requests":['), false, 'expected plain requests array to be omitted from wire payload');

    assert.equal(Array.isArray(dash.requests), true);
    assert.equal(dash.requests.length, 2);
    assert.equal(Array.isArray(dash.errors), true);
    assert.equal(Array.isArray(dash.days), true);
    assert.equal(dash.totalRequests, 2);
    assert.equal(typeof dash.rev, 'string');
    assert.ok(dash.rev.length > 0);

    assert.deepEqual(
      await bridge.dashboard('homelab', { force: true, knownRev: dash.rev }),
      { unchanged: true, rev: dash.rev }
    );
    assert.equal(await bridge.dashboard('homelab'), dash);
  } finally {
    await bridge.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('createRemoteTelemetryBridge rejects compressedDashboard exceeding maxDecompressedBytes', async t => {
  assert.ok(MAX_DECOMPRESSED_DASHBOARD_BYTES > 1024);
  const requests = [];
  const bridge = createRemoteTelemetryBridge({
    maxDecompressedBytes: 1024,
    spawnProcess() {
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.send = msg => child.stdout.emit('data', `__AGY_PT__:${JSON.stringify(msg)}\n`);
      child.stdin = {
        write(line) {
          if (!line.startsWith('{')) return;
          const req = JSON.parse(line);
          requests.push({ ...req, reply: result => child.send({ type: 'res', id: req.id, result }) });
        }
      };
      queueMicrotask(() => child.send({ type: 'ready' }));
      return child;
    }
  });
  t.after(() => bridge.close());

  const pending = assert.rejects(bridge.dashboard({ host: 'box' }), /解压数据超限/);
  await new Promise(resolve => setImmediate(resolve));
  requests[0].reply({
    compressedDashboard: gzipSync(Buffer.alloc(4096, 0x61)).toString('base64'),
    rev: 'bomb'
  });
  await pending;

  const badPending = assert.rejects(bridge.dashboard({ host: 'box', force: true }), /解析失败/);
  await new Promise(resolve => setImmediate(resolve));
  requests[1].reply({
    compressedDashboard: gzipSync(Buffer.from('[]', 'utf8')).toString('base64'),
    rev: 'bad-shape'
  });
  await badPending;
});
