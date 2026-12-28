import test from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  statSync,
  truncateSync,
  utimesSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { setImmediate as nextTurn, setTimeout as delay } from 'node:timers/promises';
import { completeText } from '../lib/ai-provider.mjs';
import {
  computeLineDiffStats,
  computeTelemetrySnapshot,
  createExternalAgentService,
  DEFAULT_WORKER_TIMEOUT_MS,
  estimateModelContextWindow,
  executeWorkspaceTool,
  getWorkspaceToolDefinitions,
  globToRegExp,
  MAX_WORKER_TIMEOUT_MS,
  parseExternalTarget,
  readActiveConversationContext,
  readExternalSubagentSettings,
  resolveEffectivePermission,
  resolveParentConversationId,
  resolveSafeWorkspacePath,
  runCodexWorker,
  writeActiveConversationContext
} from '../lib/external-agent.mjs';
import { runCodexExec } from '../lib/codex-bridge.mjs';
import {
  createExternalAgentMcpServer,
  TOOLS as EXTERNAL_MCP_TOOLS
} from '../scripts/external-agent-mcp.mjs';

function makeTempDir(prefix = 'agy-ext-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return {
    dir,
    clean: () => rmSync(dir, { recursive: true, force: true })
  };
}

test('run_command timeout terminates a grandchild holding inherited stdio', { timeout: 8000 }, async t => {
  const tmp = makeTempDir();
  t.after(tmp.clean);
  const pidPath = join(tmp.dir, 'grandchild.pid');
  const script = [
    'const { spawn } = require("node:child_process")',
    'const { writeFileSync } = require("node:fs")',
    'const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: ["ignore", "inherit", "inherit"], windowsHide: true })',
    'child.once("spawn", () => { writeFileSync(process.argv[1], String(child.pid)); console.log("grandchild started"); })',
    'setInterval(() => {}, 1000)'
  ].join('; ');
  let pid;
  t.after(() => {
    if (pid) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
  });
  const result = await executeWorkspaceTool({
    name: 'run_command',
    args: { command: process.execPath, args: ['-e', script, pidPath], timeoutMs: 2000 },
    workspaceRoot: tmp.dir,
    permission: 'workspace-exec'
  });
  pid = Number(readFileSync(pidPath, 'utf8'));
  assert.equal(result.timedOut, true);
  assert.match(result.output, /grandchild started/);
  if (process.platform === 'win32') {
    const isAlive = () => {
      try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
    };
    for (let i = 0; i < 20 && isAlive(); i++) await delay(50);
    assert.equal(isAlive(), false);
    pid = undefined;
  }
});

test('computeLineDiffStats and globToRegExp handle edge cases accurately', () => {
  assert.deepEqual(computeLineDiffStats('', ''), { addedLines: 0, removedLines: 0 });
  assert.deepEqual(computeLineDiffStats('', 'a\nb\n'), { addedLines: 2, removedLines: 0 });
  assert.deepEqual(computeLineDiffStats('a\nb\n', ''), { addedLines: 0, removedLines: 2 });
  assert.deepEqual(computeLineDiffStats('a\nb\n', 'a\nb\nc\n'), { addedLines: 1, removedLines: 0 });
  assert.deepEqual(computeLineDiffStats('a\nb\nc\n', 'a\nc\n'), { addedLines: 0, removedLines: 1 });
  assert.deepEqual(computeLineDiffStats('line1\nold\nline3\n', 'line1\nnew1\nnew2\nline3\n'), { addedLines: 2, removedLines: 1 });

  const r1 = globToRegExp('**/*.mjs');
  assert.equal(r1.test('root.mjs'), true);
  assert.equal(r1.test('lib/a.mjs'), true);
  assert.equal(r1.test('lib/sub/b.mjs'), true);
  assert.equal(r1.test('lib/a.js'), false);

  const r2 = globToRegExp('src/*.{js,ts}');
  assert.equal(r2.test('src/app.js'), true);
  assert.equal(r2.test('src/app.ts'), true);
  assert.equal(r2.test('src/nested/app.ts'), false);

  const r3 = globToRegExp('file?.txt');
  assert.equal(r3.test('file1.txt'), true);
  assert.equal(r3.test('file10.txt'), false);
});

test('workspace sandbox enforces containment, glob_files, bounded read_file, accurate edit/write diffs, and scrubbed run_command', async () => {
  const root = makeTempDir('agy-sandbox-');
  try {
    const ws = join(root.dir, 'workspace');
    const outside = join(root.dir, 'outside');
    mkdirSync(join(ws, 'src', 'nested'), { recursive: true });
    mkdirSync(join(ws, '.git'), { recursive: true });
    mkdirSync(join(ws, 'node_modules', 'pkg'), { recursive: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(ws, 'hello.txt'), 'line1\nprice is $100\nline3\n', 'utf8');
    writeFileSync(join(ws, 'src', 'index.mjs'), 'export const a = 1;\n', 'utf8');
    writeFileSync(join(ws, 'src', 'nested', 'helper.ts'), 'export const b = 2;\n', 'utf8');
    writeFileSync(join(ws, '.git', 'HEAD'), 'ref: refs/heads/main\n', 'utf8');
    writeFileSync(join(ws, 'node_modules', 'pkg', 'index.mjs'), 'needle\n', 'utf8');
    writeFileSync(join(outside, 'secret.txt'), 'top-secret', 'utf8');

    const escapeLink = join(ws, 'escape-dir');
    symlinkSync(outside, escapeLink, process.platform === 'win32' ? 'junction' : 'dir');

    // Path escape checks
    assert.throws(() => resolveSafeWorkspacePath(ws, '../outside/secret.txt'), err => err.code === 'PATH_ESCAPE');
    assert.throws(() => resolveSafeWorkspacePath(ws, join(outside, 'secret.txt')), err => err.code === 'PATH_ESCAPE');
    assert.throws(() => resolveSafeWorkspacePath(ws, 'escape-dir/secret.txt'), err => err.code === 'PATH_ESCAPE');
    assert.throws(() => resolveSafeWorkspacePath(ws, 'escape-dir/new-file.txt'), err => err.code === 'PATH_ESCAPE');
    assert.throws(() => resolveSafeWorkspacePath(ws, '\\\\.\\PhysicalDrive0'), err => err.code === 'PATH_ESCAPE');
    assert.throws(() => resolveSafeWorkspacePath(ws, '\\\\?\\C:\\Windows\\System32'), err => err.code === 'PATH_ESCAPE');

    // Tool definitions by permission tier
    assert.deepEqual(
      getWorkspaceToolDefinitions('read-only').map(t => t.name),
      ['list_dir', 'glob_files', 'search_files', 'read_file']
    );
    assert.deepEqual(
      getWorkspaceToolDefinitions('workspace-write').map(t => t.name),
      ['list_dir', 'glob_files', 'search_files', 'read_file', 'edit_file', 'write_file']
    );
    assert.deepEqual(
      getWorkspaceToolDefinitions('workspace-exec').map(t => t.name),
      ['list_dir', 'glob_files', 'search_files', 'read_file', 'edit_file', 'write_file', 'run_command']
    );

    // list_dir skips .git and node_modules
    const listed = await executeWorkspaceTool({ name: 'list_dir', args: {}, workspaceRoot: ws, permission: 'read-only' });
    assert.equal(listed.ok, true);
    assert.equal(listed.entries.some(e => e.name === '.git' || e.name === 'node_modules'), false);

    // glob_files finds matching files, skips .git / node_modules / external symlinks
    const globAll = await executeWorkspaceTool({
      name: 'glob_files',
      args: { pattern: '**/*.{mjs,ts}' },
      workspaceRoot: ws,
      permission: 'read-only'
    });
    assert.equal(globAll.ok, true);
    assert.deepEqual(globAll.files, ['src/index.mjs', 'src/nested/helper.ts']);

    const globScoped = await executeWorkspaceTool({
      name: 'glob_files',
      args: { pattern: '*.mjs', path: 'src' },
      workspaceRoot: ws,
      permission: 'read-only'
    });
    assert.equal(globScoped.ok, true);
    assert.deepEqual(globScoped.files, ['src/index.mjs']);

    // search_files skips node_modules and returns relPath:line: content
    const searchMiss = await executeWorkspaceTool({ name: 'search_files', args: { query: 'needle' }, workspaceRoot: ws, permission: 'read-only' });
    assert.equal(searchMiss.ok, true);
    assert.equal(searchMiss.count, 0);

    const searchHit = await executeWorkspaceTool({ name: 'search_files', args: { query: 'export const' }, workspaceRoot: ws, permission: 'read-only' });
    assert.equal(searchHit.ok, true);
    assert.equal(searchHit.count, 2);
    assert.ok(searchHit.matches[0].startsWith('src/index.mjs:1: '));

    // read_file returns 1-indexed lines and caps at 400 lines / 48KB
    const longLines = Array.from({ length: 450 }, (_, i) => `row-${i + 1}`).join('\n');
    writeFileSync(join(ws, 'long.txt'), longLines, 'utf8');
    const readCapped = await executeWorkspaceTool({
      name: 'read_file',
      args: { path: 'long.txt', startLine: 1 },
      workspaceRoot: ws,
      permission: 'read-only'
    });
    assert.equal(readCapped.ok, true);
    assert.equal(readCapped.totalLines, 450);
    assert.equal(readCapped.startLine, 1);
    assert.equal(readCapped.endLine, 400);
    assert.equal(readCapped.truncated, true);
    assert.ok(readCapped.content.startsWith('1: row-1\n'));
    assert.ok(readCapped.content.includes('400: row-400\n'));
    assert.equal(readCapped.content.includes('401: row-401'), false);

    // read-only blocks writes
    const blockedWrite = await executeWorkspaceTool({
      name: 'write_file',
      args: { path: 'x.txt', content: 'nope' },
      workspaceRoot: ws,
      permission: 'read-only'
    });
    assert.equal(blockedWrite.ok, false);
    assert.equal(blockedWrite.code, 'permission-denied');

    // workspace-write returns accurate addedLines/removedLines, preserves literal $, blocks .git
    const touchedMap = new Map();
    const wRes = await executeWorkspaceTool({
      name: 'write_file',
      args: { path: 'sub/created.txt', content: 'alpha\nbeta\ngamma\n' },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: touchedMap
    });
    assert.equal(wRes.ok, true);
    assert.equal(wRes.addedLines, 3);
    assert.equal(wRes.removedLines, 0);

    const eRes = await executeWorkspaceTool({
      name: 'edit_file',
      args: { path: 'hello.txt', target: 'price is $100', replacement: 'price is $& $200\nbonus line' },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: touchedMap
    });
    assert.equal(eRes.ok, true);
    assert.equal(eRes.addedLines, 2);
    assert.equal(eRes.removedLines, 1);
    assert.ok(readFileSync(join(ws, 'hello.txt'), 'utf8').includes('price is $& $200'));
    assert.deepEqual(touchedMap.get('sub/created.txt'), { path: 'sub/created.txt', added: 3, removed: 0 });
    assert.deepEqual(touchedMap.get('hello.txt'), { path: 'hello.txt', added: 2, removed: 1 });

    const gitBlocked = await executeWorkspaceTool({
      name: 'write_file',
      args: { path: '.git/config', content: 'evil' },
      workspaceRoot: ws,
      permission: 'workspace-write'
    });
    assert.equal(gitBlocked.ok, false);
    assert.equal(gitBlocked.code, 'blocked-path');

    // workspace-exec scrubs sensitive env vars, runs shell commands safely without shell:true, and blocks destructive commands
    const prevOpenAi = process.env.OPENAI_API_KEY;
    const prevAws = process.env.AWS_SECRET_ACCESS_KEY;
    process.env.OPENAI_API_KEY = 'sk-should-not-leak';
    process.env.AWS_SECRET_ACCESS_KEY = 'aws-should-not-leak';
    try {
      const cmdDirect = await executeWorkspaceTool({
        name: 'run_command',
        args: {
          command: process.execPath,
          args: ['-e', 'console.log(JSON.stringify({ openai: !!process.env.OPENAI_API_KEY, aws: !!process.env.AWS_SECRET_ACCESS_KEY }))']
        },
        workspaceRoot: ws,
        permission: 'workspace-exec'
      });
      assert.equal(cmdDirect.ok, true);
      const parsed = JSON.parse(cmdDirect.output.trim());
      assert.equal(parsed.openai, false);
      assert.equal(parsed.aws, false);

      // Command string executed cleanly via pwsh/powershell on Windows or /bin/sh on POSIX
      const cmdString = await executeWorkspaceTool({
        name: 'run_command',
        args: { command: 'node -e "console.log(1+1)"' },
        workspaceRoot: ws,
        permission: 'workspace-exec'
      });
      assert.equal(cmdString.ok, true);
      assert.equal(cmdString.output.trim(), '2');

      const destructive = await executeWorkspaceTool({
        name: 'run_command',
        args: { command: 'rm -rf /' },
        workspaceRoot: ws,
        permission: 'workspace-exec'
      });
      assert.equal(destructive.ok, false);
      assert.equal(destructive.code, 'command-blocked');
    } finally {
      if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevOpenAi;
      if (prevAws === undefined) delete process.env.AWS_SECRET_ACCESS_KEY;
      else process.env.AWS_SECRET_ACCESS_KEY = prevAws;
    }
  } finally {
    root.clean();
  }
});

test('workspace reads, edits and overwrites reject oversized existing files before loading them', async t => {
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'agy-workspace-file-cap-'));
  t.after(() => rmSync(workspaceRoot, { recursive: true, force: true }));
  const path = 'large.txt';
  const targetFile = join(workspaceRoot, path);
  const maxBytes = 10 * 1024 * 1024;
  writeFileSync(targetFile, 'existing');
  truncateSync(targetFile, maxBytes + 1);
  const touchedFiles = new Map();

  for (const [name, args] of [
    ['read_file', { path }],
    ['write_file', { path, content: 'new content' }],
    ['edit_file', { path, target: 'existing', replacement: 'changed' }]
  ]) {
    const result = await executeWorkspaceTool({ name, args, workspaceRoot, permission: 'workspace-write', touchedFiles });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'file-too-large');
    assert.equal(result.sizeBytes, maxBytes + 1);
    assert.equal(result.maxBytes, maxBytes);
  }
  assert.equal(statSync(targetFile).size, maxBytes + 1);
  assert.equal(touchedFiles.size, 0);
});

test('workspace search preserves regex matches, rejects oversized patterns, and handles cancellation and deadlines', async t => {
  const workspaceRoot = mkdtempSync(join(tmpdir(), 'agy-workspace-search-'));
  t.after(() => rmSync(workspaceRoot, { recursive: true, force: true }));
  mkdirSync(join(workspaceRoot, 'nested'));
  writeFileSync(join(workspaceRoot, 'nested', 'input.txt'), 'entry 12\nEntry 34\nsomething else');
  const search = (args, signal) => executeWorkspaceTool({ name: 'search_files', args, workspaceRoot, signal });

  const match = await search({ query: String.raw`^entry \d+$`, isRegex: true, maxResults: 1 });
  assert.equal(match.ok, true, match.error);
  assert.equal(match.truncated, true);
  assert.deepEqual(match.matches, ['nested/input.txt:1: entry 12']);
  assert.match((await search({ query: 'x'.repeat(1025), isRegex: true })).error, /1024 character limit/);
  assert.match((await search({ query: '[', isRegex: true })).error, /Invalid regex/);

  const controller = new AbortController();
  const pending = search({ query: 'entry' }, controller.signal);
  controller.abort();
  assert.equal((await pending).code, 'aborted');
  assert.equal((await search({ query: 'entry', isRegex: true }, controller.signal)).code, 'aborted');

  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort(new DOMException('Deadline reached', 'TimeoutError')));
  const timedOut = await search({ query: '^entry', isRegex: true });
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.code, 'regex-timeout');
});

test('Direct-API worker gates disabled setting, executes parallel read-only tools, persists v2 timeline with thinking & diffs, supports continueWorker/sendMessage/deleteSession/clearRecentWorkers/abort', async () => {
  const tmp = makeTempDir('agy-direct-worker-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, 'a.txt'), 'alpha\n', 'utf8');
    writeFileSync(join(ws, 'b.txt'), 'beta\n', 'utf8');

    const providerStore = {
      list: () => [{ id: 'prov_cpa', name: 'CPA', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-cpa', models: ['gpt-6.2-astra'] }],
      get: id => (id === 'prov_cpa' ? { id: 'prov_cpa', name: 'CPA', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-cpa', models: ['gpt-6.2-astra'] } : null),
      resolveModel: ref => {
        const [pid, model] = ref.split('::');
        if (pid !== 'prov_cpa') return { ok: false, code: 'provider-not-found', error: 'Not found' };
        return {
          ok: true,
          provider: { id: 'prov_cpa', name: 'CPA', protocol: 'openai' },
          protocol: 'openai',
          baseUrl: 'https://api.example.com/v1',
          apiKey: 'sk-cpa',
          model
        };
      },
      resolveModelAsync: async ref => providerStore.resolveModel(ref)
    };

    // 1. Disabled by default when settings.json missing or externalSubagents !== true
    assert.deepEqual(readExternalSubagentSettings(dataDir), {
      enabled: true,
      externalSubagents: false,
      externalWorkerTarget: '',
      externalAllowModelOverride: false,
      externalPermission: 'read-only',
      externalForcePermission: false,
      externalWorkerEffort: '',
      externalCodexEffort: '',
      externalClaudeEffort: '',
      externalCodexServiceTier: '',
      trustedCompanionAdapters: []
    });

    let clock = 2_000_000;
    let turnCallCount = 0;
    const seenToolNames = [];
    let midRunDetailSnapshot = null;

    const service = createExternalAgentService({
      dataDir,
      providerStore,
      now: () => clock,
      listCodexModelsFn: async () => ({
        available: false,
        path: '',
        version: '',
        source: '',
        fromPath: false,
        hasCodexHome: false,
        defaultModel: '',
        defaultEffort: '',
        defaultContextWindow: null,
        models: []
      }),
      completeAgentTurnFn: async callOpts => {
        turnCallCount += 1;
        seenToolNames.push(callOpts.tools.map(t => t.name));

        if (turnCallCount === 1) {
          clock += 2000;
          // Turn 1 Step 1: issue 2 read-only tools + 1 write tool in a single step
          return {
            ok: true,
            thinking: 'Read both files in parallel, then update a.txt.',
            text: 'Checking a.txt and b.txt first.',
            toolCalls: [
              { id: 'tc_r1', name: 'read_file', arguments: { path: 'a.txt' } },
              { id: 'tc_r2', name: 'read_file', arguments: { path: 'b.txt' } },
              { id: 'tc_e1', name: 'edit_file', arguments: { path: 'a.txt', target: 'alpha', replacement: 'alpha-updated\nsecond-line' } }
            ],
            usage: { inputTokens: 40000, outputTokens: 200, cachedInputTokens: 10000 }
          };
        }
        if (turnCallCount === 2) {
          // Verify session file was ALREADY updated after Step 1!
          const live = service.getWorkerStatus();
          assert.equal(live.active.length, 1);
          assert.equal(live.active[0].contextWindow.usedTokens, 40000);
          midRunDetailSnapshot = service.getSessionDetail({ sessionId: live.active[0].sessionId });
          clock += 1000;
          return {
            ok: true,
            thinking: 'All edits verified.',
            text: 'Updated a.txt successfully.',
            toolCalls: [],
            usage: { inputTokens: 60200, outputTokens: 218, cachedInputTokens: 30100 }
          };
        }
        // Turn 2 (continueWorker / sendMessage): verify full prior message history was passed
        assert.ok(callOpts.messages.length >= 6, `expected prior history in messages, got ${callOpts.messages.length}`);
        clock += 500;
        return {
          ok: true,
          thinking: 'Writing follow-up file.',
          text: 'Follow-up complete.',
          toolCalls: callOpts.messages.some(m => m.role === 'tool' && m.name === 'write_file')
            ? []
            : [{ id: 'tc_w2', name: 'write_file', arguments: { path: 'c.txt', content: 'created\n' } }],
          usage: { inputTokens: 70000, outputTokens: 50, cachedInputTokens: 35000 }
        };
      }
    });

    const disabledList = await service.listWorkers();
    assert.equal(disabledList.ok, true);
    assert.equal(disabledList.enabled, false);
    const disabledAsk = await service.ask({ target: 'prov_cpa::gpt-6.2-astra', prompt: 'Hi' });
    assert.equal(disabledAsk.ok, false);
    assert.equal(disabledAsk.code, 'disabled');
    const disabledRun = await service.runWorker({ target: 'prov_cpa::gpt-6.2-astra', prompt: 'Inspect', cwd: ws });
    assert.equal(disabledRun.ok, false);
    assert.equal(disabledRun.code, 'disabled');

    // 2. Enable externalSubagents with workspace-write ceiling; request workspace-exec -> clamped to workspace-write
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_cpa::gpt-6.2-astra',
      externalPermission: 'workspace-write'
    }), 'utf8');

    const enabledList = await service.listWorkers();
    assert.equal(enabledList.ok, true);
    assert.equal(enabledList.enabled, true);
    assert.equal(enabledList.providers.length, 1);
    assert.equal(enabledList.providers[0].hasApiKey, true);
    assert.equal(Object.hasOwn(enabledList.providers[0], 'apiKey'), false);

    const runRes = await service.runWorker({
      prompt: 'Inspect a.txt and b.txt and update a.txt',
      role: 'Code Editor',
      cwd: ws,
      permission: 'workspace-exec'
    });
    assert.equal(runRes.ok, true);
    assert.equal(runRes.permission, 'workspace-write');
    assert.equal(runRes.effectivePermission, 'workspace-write');
    assert.equal(runRes.permissionClamped, true);
    assert.equal(runRes.providerName, 'CPA');
    assert.equal(runRes.model, 'gpt-6.2-astra');
    assert.equal(runRes.totalAdded, 2);
    assert.equal(runRes.totalRemoved, 1);
    assert.deepEqual(runRes.touchedFiles, [{ path: 'a.txt', added: 2, removed: 1 }]);
    assert.equal(runRes.usage.inputTokens, 100200);
    assert.equal(runRes.usage.outputTokens, 418);
    assert.equal(runRes.usage.cachedInputTokens, 40100);
    assert.equal(runRes.usage.totalTokens, 100618);
    // Real contextWindow uses MOST RECENT LLM call input tokens (60200, NOT cumulative 100200)
    assert.deepEqual(runRes.contextWindow, {
      usedTokens: 60200,
      maxTokens: 1000000,
      usedPercent: 6,
      cachedTokens: 30100,
      newInputTokens: 30100,
      cacheHitPercent: 50,
      maxSource: 'estimate',
      limitKind: 'total',
      usageSource: 'measured'
    });
    assert.equal(runRes.speedTps, 139.3);
    assert.deepEqual(seenToolNames[0], ['list_dir', 'glob_files', 'search_files', 'read_file', 'edit_file', 'write_file']);

    // Verify live-status.json persisted contextWindow & speedTps
    const liveAfterRun = service.getWorkerStatus({ sessionId: runRes.sessionId });
    assert.equal(liveAfterRun.worker.contextWindow.usedPercent, 6);
    assert.equal(liveAfterRun.worker.speedTps, 139.3);

    // Verify live mid-run session snapshot already captured Step 1 thinking & toolCalls
    assert.equal(midRunDetailSnapshot.ok, true);
    assert.equal(midRunDetailSnapshot.session.version, 2);
    assert.equal(midRunDetailSnapshot.session.status, 'running');
    assert.equal(midRunDetailSnapshot.session.turns[0].steps.length, 1);
    assert.equal(midRunDetailSnapshot.session.turns[0].steps[0].thinking, 'Read both files in parallel, then update a.txt.');
    assert.equal(midRunDetailSnapshot.session.turns[0].steps[0].toolCalls.length, 3);
    assert.equal(Object.hasOwn(midRunDetailSnapshot.session, 'messages'), false);

    // Verify completed session detail strips raw messages array and preserves full timeline & telemetry
    const detailAfterRun = service.getSessionDetail({ sessionId: runRes.sessionId });
    assert.equal(detailAfterRun.ok, true);
    assert.equal(Object.hasOwn(detailAfterRun.session, 'messages'), false);
    assert.equal(detailAfterRun.session.version, 2);
    assert.equal(detailAfterRun.session.backend, 'api');
    assert.equal(detailAfterRun.session.providerName, 'CPA');
    assert.equal(detailAfterRun.session.model, 'gpt-6.2-astra');
    assert.equal(detailAfterRun.session.contextWindow.usedPercent, 6);
    assert.equal(detailAfterRun.session.speedTps, 139.3);
    assert.equal(detailAfterRun.session.turns.length, 1);
    assert.equal(detailAfterRun.session.turns[0].steps.length, 2);
    assert.equal(detailAfterRun.session.turns[0].steps[0].toolCalls[2].added, 2);
    assert.equal(detailAfterRun.session.turns[0].steps[0].toolCalls[2].removed, 1);
    assert.equal(detailAfterRun.session.turns[0].finalText, 'Updated a.txt successfully.');

    // Verify raw persisted session JSON on disk keeps messages[] for continuation
    const diskSession = JSON.parse(readFileSync(join(dataDir, 'external-workers', 'sessions', `${runRes.sessionId}.json`), 'utf8'));
    assert.ok(Array.isArray(diskSession.messages) && diskSession.messages.length >= 5);

    // 3. Multi-turn continuation via sendMessage (UI composer alias) preserves cumulative diffs & usage
    const contRes = await service.sendMessage({
      sessionId: runRes.sessionId,
      prompt: 'Now create c.txt'
    });
    assert.equal(contRes.ok, true);
    assert.equal(contRes.sessionId, runRes.sessionId);
    assert.equal(contRes.totalAdded, 3);
    assert.equal(contRes.totalRemoved, 1);
    assert.deepEqual(contRes.touchedFiles, [
      { path: 'a.txt', added: 2, removed: 1 },
      { path: 'c.txt', added: 1, removed: 0 }
    ]);
    assert.equal(contRes.contextWindow.usedTokens, 70000);
    assert.equal(contRes.speedTps, 100);
    const detailAfterTurn2 = service.getSessionDetail({ sessionId: runRes.sessionId });
    assert.equal(detailAfterTurn2.session.turns.length, 2);
    assert.equal(detailAfterTurn2.session.usage.inputTokens, 100200 + 140000);
    const wsReal = realpathSync(ws);
    assert.equal(service.getSessionDetail({ sessionId: runRes.sessionId }).session.cwd, wsReal);

    const resumedViaRunWorker = await service.runWorker({
      sessionId: runRes.sessionId,
      prompt: 'Resume through runWorker'
    });
    assert.equal(resumedViaRunWorker.ok, true);
    assert.equal(service.getSessionDetail({ sessionId: runRes.sessionId }).session.cwd, wsReal);

    const overrideWs = join(tmp.dir, 'override-ws');
    mkdirSync(overrideWs, { recursive: true });
    const resumedWithOverride = await service.runWorker({
      sessionId: runRes.sessionId,
      prompt: 'Resume with an explicit workspace',
      cwd: overrideWs
    });
    assert.equal(resumedWithOverride.ok, true);
    assert.equal(service.getSessionDetail({ sessionId: runRes.sessionId }).session.cwd, realpathSync(overrideWs));

    // 4. Slow running worker: deleteSession rejects active, clearRecentWorkers preserves active & deletes finished files, cross-process abort works
    let releaseTurn;
    const slowService = createExternalAgentService({
      dataDir,
      providerStore,
      listCodexModelsFn: async () => ({
        available: false,
        path: '',
        version: '',
        source: '',
        fromPath: false,
        hasCodexHome: false,
        defaultModel: '',
        defaultEffort: '',
        defaultContextWindow: null,
        models: []
      }),
      completeAgentTurnFn: async ({ signal }) => new Promise((resolvePromise, rejectPromise) => {
        // Keep a ref'd handle while this simulated network turn is in flight so Node 22's
        // test runner does not trigger beforeExit while waiting for the unref'd abort poller.
        const keepAlive = setTimeout(() => {
          resolvePromise({ ok: true, text: 'timeout-fallback', thinking: '', toolCalls: [] });
        }, 15_000);
        const onAbort = () => {
          clearTimeout(keepAlive);
          const err = new Error('Aborted');
          err.name = 'AbortError';
          err.code = 'ABORT_ERR';
          rejectPromise(err);
        };
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
        releaseTurn = () => {
          clearTimeout(keepAlive);
          resolvePromise({ ok: true, text: 'done', thinking: '', toolCalls: [] });
        };
      })
    });

    const slowPromise = slowService.runWorker({ prompt: 'Long task', cwd: ws });
    await new Promise(r => setTimeout(r, 80));
    const statusWhileRunning = service.getWorkerStatus();
    assert.equal(statusWhileRunning.active.length, 1);
    const activeSid = statusWhileRunning.active[0].sessionId;

    const delActive = service.deleteSession({ sessionId: activeSid });
    assert.equal(delActive.ok, false);
    assert.equal(delActive.code, 'session-active');

    // clearRecentWorkers clears recent[] and deletes finished session files while preserving active session
    const cleared = service.clearRecentWorkers();
    assert.equal(cleared.ok, true);
    assert.equal(cleared.active.length, 1);
    assert.deepEqual(cleared.recent, []);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${runRes.sessionId}.json`)), false);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${activeSid}.json`)), true);

    // Cross-process abort marker cancels running worker
    const abortRes = service.abortWorker({ sessionId: activeSid });
    assert.equal(abortRes.ok, true);
    const slowResult = await slowPromise;
    assert.equal(slowResult.ok, false);
    assert.equal(slowResult.status, 'aborted');
    if (releaseTurn) releaseTurn();

    // deleteSession removes the finished aborted session cleanly from recent & disk
    const delFinished = service.deleteSession({ sessionId: activeSid });
    assert.equal(delFinished.ok, true);
    assert.equal(delFinished.deleted, true);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${activeSid}.json`)), false);
    assert.equal(service.getWorkerStatus().recent.some(r => r.sessionId === activeSid), false);
  } finally {
    tmp.clean();
  }
});

test('ask supports ignoreDisabled for tests, rejects CLI targets, and enforces 60s cooldown on 429', async () => {
  const tmp = makeTempDir('agy-ask-');
  try {
    let clock = 1_000_000;
    const callCounts = { m1: 0, rateLimited: 0 };

    const providerStore = {
      list: () => [{ id: 'p', name: 'OpenAI API', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'k', models: ['m1', 'rateLimited'] }],
      get: id => (id === 'p' ? { id: 'p', name: 'OpenAI API', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'k', models: ['m1', 'rateLimited'] } : null),
      resolveModelAsync: async ref => {
        const [, model] = ref.split('::');
        return { ok: true, provider: { id: 'p', name: 'OpenAI API' }, protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'k', model };
      }
    };

    const service = createExternalAgentService({
      dataDir: tmp.dir,
      providerStore,
      now: () => clock,
      cooldownMs: 60_000,
      completeTextFn: async ({ model }) => {
        callCounts[model] = (callCounts[model] || 0) + 1;
        if (model === 'rateLimited') {
          const err = new Error('HTTP 429: Too Many Requests');
          err.code = 'http-error';
          err.status = 429;
          throw err;
        }
        return `Answer from ${model}`;
      }
    });

    // Disabled by default, bypassable with ignoreDisabled: true
    assert.equal((await service.ask({ target: 'p::m1', prompt: 'Hi' })).code, 'disabled');

    const apiAsk = await service.ask({ target: 'p::m1', prompt: 'Hello', ignoreDisabled: true });
    assert.equal(apiAsk.ok, true);
    assert.equal(apiAsk.providerName, 'OpenAI API');
    assert.equal(apiAsk.model, 'm1');
    assert.equal(apiAsk.text, 'Answer from m1');

    // Legacy cli:: targets are rejected cleanly
    const cliRejected = await service.ask({ target: 'cli::codex', prompt: 'Hi', ignoreDisabled: true });
    assert.equal(cliRejected.ok, false);
    assert.equal(cliRejected.code, 'invalid-target');

    // Trigger 429 cooldown on p::rateLimited
    const rl1 = await service.ask({ target: 'p::rateLimited', prompt: 'Ping 1', ignoreDisabled: true });
    assert.equal(rl1.ok, false);
    assert.equal(callCounts.rateLimited, 1);

    clock += 10_000;
    const rl2 = await service.ask({ target: 'p::rateLimited', prompt: 'Ping 2', ignoreDisabled: true });
    assert.equal(rl2.ok, false);
    assert.equal(rl2.code, 'cooldown');
    assert.equal(callCounts.rateLimited, 1);

    clock += 55_000;
    const rl3 = await service.ask({ target: 'p::rateLimited', prompt: 'Ping 3', ignoreDisabled: true });
    assert.equal(rl3.ok, false);
    assert.equal(callCounts.rateLimited, 2);
  } finally {
    tmp.clean();
  }
});

test('scripts/external-agent-mcp.mjs exposes exact 5 clean Direct-API tools and enforces disabled state over stdio JSON-RPC', async () => {
  const tmp = makeTempDir('agy-mcp-');
  try {
    writeFileSync(join(tmp.dir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: false,
      externalWorkerTarget: 'prov_1::gpt-5.4',
      externalPermission: 'read-only'
    }), 'utf8');

    const child = spawn(process.execPath, [resolve('scripts/external-agent-mcp.mjs')], {
      env: { ...process.env, PLUGIN_DATA: tmp.dir },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });

    let buf = '';
    const waiters = new Map();
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (Object.hasOwn(msg, 'id') && waiters.has(msg.id)) {
          const resFn = waiters.get(msg.id);
          waiters.delete(msg.id);
          resFn(msg);
        }
      }
    });

    const sendRpc = msg => new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => rejectPromise(new Error(`RPC timeout for ${msg.method}`)), 8000);
      if (Object.hasOwn(msg, 'id')) {
        waiters.set(msg.id, reply => {
          clearTimeout(timer);
          resolvePromise(reply);
        });
      } else {
        clearTimeout(timer);
        resolvePromise(null);
      }
      child.stdin.write(JSON.stringify(msg) + '\n');
    });

    try {
      const initRes = await sendRpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } }
      });
      assert.equal(initRes.result.serverInfo.name, 'agy-powertools_external');

      await sendRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });
      assert.deepEqual((await sendRpc({ jsonrpc: '2.0', id: 2, method: 'ping' })).result, {});

      const listToolsRes = await sendRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
      const toolNames = listToolsRes.result.tools.map(t => t.name);
      assert.deepEqual(toolNames, [
        'external_list_workers',
        'external_ask',
        'external_worker_run',
        'external_wait_workers',
        'external_stop_worker'
      ]);
      const listTool = listToolsRes.result.tools.find(t => t.name === 'external_list_workers');
      const askTool = listToolsRes.result.tools.find(t => t.name === 'external_ask');
      const runTool = listToolsRes.result.tools.find(t => t.name === 'external_worker_run');
      assert.equal(Object.hasOwn(listTool.inputSchema.properties, 'forceCliDetect'), false);
      assert.ok(listTool.inputSchema.properties.forceCodexCatalog);
      assert.ok(askTool.inputSchema.properties.reasoningEffort);
      assert.ok(runTool.inputSchema.properties.reasoningEffort);
      assert.ok(runTool.inputSchema.properties.sessionId);
      assert.ok(runTool.inputSchema.properties.waitMs);
      assert.equal(runTool.inputSchema.properties.async.type, 'boolean');
      assert.ok(runTool.inputSchema.properties.waitOnly);
      assert.equal(Array.isArray(runTool.inputSchema.required) && runTool.inputSchema.required.includes('prompt'), false);

      // When disabled in Settings: list reports enabled=false, ask & worker_run return clean disabled notice
      const listCallDisabled = await sendRpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'external_list_workers', arguments: {} }
      });
      assert.equal(listCallDisabled.result.isError, false);
      const disabledPayload = JSON.parse(listCallDisabled.result.content[0].text);
      assert.equal(disabledPayload.ok, true);
      assert.equal(disabledPayload.enabled, false);

      const askDisabled = await sendRpc({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'external_ask', arguments: { prompt: 'hello' } }
      });
      assert.equal(askDisabled.result.isError, true);
      assert.equal(JSON.parse(askDisabled.result.content[0].text).code, 'disabled');

      const runDisabled = await sendRpc({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'external_worker_run', arguments: { prompt: 'hello', waitMs: 0 } }
      });
      assert.equal(runDisabled.result.isError, true);
      assert.equal(JSON.parse(runDisabled.result.content[0].text).code, 'disabled');

      // Enable in Settings -> list reports enabled=true dynamically
      writeFileSync(join(tmp.dir, 'settings.json'), JSON.stringify({
        enabled: true,
        externalSubagents: true,
        externalWorkerTarget: 'prov_1::gpt-5.4',
        externalPermission: 'workspace-write'
      }), 'utf8');

      const listCallEnabled = await sendRpc({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'external_list_workers', arguments: {} }
      });
      const enabledPayload = JSON.parse(listCallEnabled.result.content[0].text);
      assert.equal(enabledPayload.ok, true);
      assert.equal(enabledPayload.enabled, true);
      assert.equal(enabledPayload.settings.externalSubagents, true);
      assert.equal(enabledPayload.settings.externalWorkerTarget, 'prov_1::gpt-5.4');
      assert.equal(enabledPayload.settings.externalPermission, 'workspace-write');
      assert.ok(Array.isArray(enabledPayload.providers));
      assert.ok(enabledPayload.codex && typeof enabledPayload.codex === 'object');
      assert.ok(Array.isArray(enabledPayload.activeWorkers));
      assert.ok(Array.isArray(enabledPayload.recentWorkers));
      assert.ok(typeof enabledPayload.backgroundWaitHint === 'string' && enabledPayload.backgroundWaitHint.includes('waitOnly: true'));
    } finally {
      child.stdin.end();
      child.kill();
    }
  } finally {
    tmp.clean();
  }
});

test('Native Codex target routing, case-sensitive slugs, continueWorker auto-routing, and contextWindow/speedTps telemetry', async () => {
  assert.equal(estimateModelContextWindow('gemini-2.5-pro'), 1_000_000);
  assert.equal(estimateModelContextWindow('gpt-4.1'), 1_000_000);
  assert.equal(estimateModelContextWindow('cpa/gpt-6.2-astra'), 1_000_000);
  assert.equal(estimateModelContextWindow('cpa/GPT-6.2-Astra'), 1_000_000);
  assert.equal(estimateModelContextWindow('CPA/GPT-6.2-ASTRA'), 1_000_000);
  assert.equal(estimateModelContextWindow('openai/GPT-5.4'), 1_000_000);
  assert.equal(estimateModelContextWindow('codex::cpa/GPT-6.2-Astra'), 1_000_000);
  assert.equal(estimateModelContextWindow('gemini-proxy::cpa/GPT-6.2-Astra'), 1_000_000);
  assert.equal(estimateModelContextWindow('gpt-5-codex'), 400_000);
  assert.equal(estimateModelContextWindow('gpt-4o'), 128_000);
  assert.equal(estimateModelContextWindow('claude-sonnet-4'), 200_000);
  assert.equal(estimateModelContextWindow('glm-5-plus'), 200_000);
  assert.equal(estimateModelContextWindow('deepseek-chat'), 128_000);
  assert.equal(estimateModelContextWindow('custom-unknown'), 200_000);

  const snap = computeTelemetrySnapshot({
    lastInputTokens: 60_200,
    lastCachedTokens: 30_100,
    model: 'cpa/gpt-6.2-astra',
    outputTokens: 279,
    generationDurationMs: 2000
  });
  assert.deepEqual(snap, {
    contextWindow: {
      usedTokens: 60200,
      maxTokens: 1000000,
      usedPercent: 6,
      cachedTokens: 30100,
      newInputTokens: 30100,
      cacheHitPercent: 50,
      maxSource: 'estimate',
      limitKind: 'total',
      usageSource: 'measured'
    },
    speedTps: 139.5
  });

  // Exact case-sensitive Codex target parsing
  assert.deepEqual(parseExternalTarget('codex::default'), {
    kind: 'codex',
    providerId: 'codex',
    model: '',
    isDefault: true,
    raw: 'codex::default',
    canonical: 'codex::default'
  });
  const slugParsed = parseExternalTarget('codex::cpa/GPT-6.2-Astra');
  assert.equal(slugParsed.kind, 'codex');
  assert.equal(slugParsed.model, 'cpa/GPT-6.2-Astra');
  assert.equal(slugParsed.canonical, 'codex::cpa/GPT-6.2-Astra');

  const tmp = makeTempDir('agy-codex-service-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'codex::default',
      externalPermission: 'workspace-write',
      externalCodexEffort: 'xhigh'
    }), 'utf8');

    const codexCalls = [];
    let listForceSeen = null;
    const service = createExternalAgentService({
      dataDir,
      providerStore: { list: () => [], get: () => null },
      listCodexModelsFn: async ({ force }) => {
        listForceSeen = force;
        return {
          available: true,
          path: 'C:\\Codex\\codex.exe',
          version: '0.171.0',
          source: 'codex-desktop',
          fromPath: false,
          hasCodexHome: true,
          defaultModel: 'cpa/GPT-6.2-Astra',
          defaultEffort: 'xhigh',
          defaultContextWindow: 500000,
          models: [
            {
              model: 'cpa/gpt-6.2-astra',
              displayName: 'Astra',
              description: 'Exact case slug',
              isDefault: false,
              defaultReasoningEffort: 'high',
              supportedReasoningEfforts: [
                { reasoningEffort: 'low', description: 'Fast' },
                { reasoningEffort: 'ultra', description: 'Ultra' }
              ],
              contextWindow: 500000
            }
          ]
        };
      },
      runCodexExecFn: async callOpts => {
        codexCalls.push(callOpts);
        const isResume = Boolean(callOpts.sessionId);
        const tid = callOpts.sessionId || 'thr_codex_9876';
        callOpts.onStepUpdate?.({
          eventType: 'item.completed',
          threadId: tid,
          resumeCommand: `"C:\\Codex\\codex.exe" resume ${tid}`,
          phase: 'tool',
          steps: [{
            index: 1,
            thinking: 'Checking files',
            text: '',
            toolCalls: [{ id: 'p1', name: 'apply_patch', path: 'index.mjs', added: 4, removed: 1, ok: true, summary: 'index.mjs (+4 -1)', output: '' }]
          }],
          finalText: '',
          usage: { inputTokens: isResume ? 150000 : 116500, cachedInputTokens: 50000, outputTokens: 279, totalTokens: isResume ? 150279 : 116779 },
          lastInputTokens: isResume ? 150000 : 116500,
          lastCachedTokens: 50000,
          contextWindow: 500000,
          speedTps: 139.5,
          touchedFiles: [{ path: isResume ? 'extra.mjs' : 'index.mjs', added: isResume ? 2 : 4, removed: isResume ? 0 : 1 }],
          totalAdded: isResume ? 2 : 4,
          totalRemoved: isResume ? 0 : 1,
          durationMs: 2000
        });
        return {
          ok: true,
          threadId: tid,
          resumeCommand: `"C:\\Codex\\codex.exe" resume ${tid}`,
          text: isResume ? 'Codex resumed ok.' : 'Codex run ok.',
          steps: [{
            index: 1,
            thinking: 'Checking files',
            text: isResume ? 'Codex resumed ok.' : 'Codex run ok.',
            toolCalls: [{ id: 'p1', name: 'apply_patch', path: isResume ? 'extra.mjs' : 'index.mjs', added: isResume ? 2 : 4, removed: isResume ? 0 : 1, ok: true, summary: 'patched', output: '' }]
          }],
          usage: { inputTokens: isResume ? 150000 : 116500, cachedInputTokens: 50000, outputTokens: 279, totalTokens: isResume ? 150279 : 116779 },
          lastInputTokens: isResume ? 150000 : 116500,
          lastCachedTokens: 50000,
          contextWindow: 500000,
          speedTps: 139.5,
          touchedFiles: [{ path: isResume ? 'extra.mjs' : 'index.mjs', added: isResume ? 2 : 4, removed: isResume ? 0 : 1 }],
          totalAdded: isResume ? 2 : 4,
          totalRemoved: isResume ? 0 : 1,
          durationMs: 2000
        };
      }
    });

    const listed = await service.listWorkers({ forceCodexCatalog: true });
    assert.equal(listed.ok, true);
    assert.equal(listForceSeen, true);
    assert.equal(listed.codex.available, true);
    assert.equal(listed.codex.defaultModel, 'cpa/GPT-6.2-Astra');
    assert.equal(listed.configured.backend, 'codex');
    assert.equal(listed.configured.model, 'cpa/GPT-6.2-Astra');

    // 1. codex::default omits -m (model === '') and resolves displayModel from defaultModel
    const defRun = await service.runWorker({
      prompt: 'Audit workspace',
      cwd: ws,
      permission: 'workspace-exec'
    });
    assert.equal(defRun.ok, true);
    assert.equal(defRun.backend, 'codex');
    assert.equal(defRun.codexSource, 'codex-desktop');
    assert.equal(defRun.model, 'cpa/GPT-6.2-Astra');
    assert.equal(defRun.reasoningEffort, 'xhigh');
    assert.equal(defRun.permission, 'workspace-write');
    assert.equal(defRun.permissionClamped, true);
    assert.equal(defRun.resumeCommand, '"C:\\Codex\\codex.exe" resume thr_codex_9876');
    assert.equal(defRun.contextWindow.usedPercent, 23.3);
    assert.equal(defRun.contextWindow.maxTokens, 500000);
    assert.equal(defRun.speedTps, 139.5);
    assert.equal(codexCalls[0].model, '');
    assert.equal(codexCalls[0].reasoningEffort, 'xhigh');
    assert.equal(codexCalls[0].sessionId, '');

    // Verify live-status.json and persisted session both contain Codex metadata + telemetry
    const liveStatus = service.getWorkerStatus({ sessionId: defRun.sessionId });
    assert.equal(liveStatus.worker.backend, 'codex');
    assert.equal(liveStatus.worker.codexSource, 'codex-desktop');
    assert.equal(liveStatus.worker.contextWindow.usedPercent, 23.3);
    assert.equal(liveStatus.worker.speedTps, 139.5);
    assert.equal(liveStatus.worker.resumeCommand, '"C:\\Codex\\codex.exe" resume thr_codex_9876');

    const detail1 = service.getSessionDetail({ sessionId: defRun.sessionId });
    assert.equal(detail1.session.backend, 'codex');
    assert.equal(detail1.session.codexThreadId, 'thr_codex_9876');
    assert.equal(detail1.session.contextWindow.usedPercent, 23.3);
    assert.equal(detail1.session.speedTps, 139.5);

    // 2. continueWorker auto-routes to runCodexExec with persisted codexThreadId
    const cont = await service.continueWorker({
      sessionId: defRun.sessionId,
      prompt: 'Now add extra.mjs'
    });
    assert.equal(cont.ok, true);
    assert.equal(cont.backend, 'codex');
    assert.equal(cont.text, 'Codex resumed ok.');
    assert.equal(codexCalls[1].sessionId, 'thr_codex_9876');
    assert.equal(cont.contextWindow.usedTokens, 150000);
    assert.equal(cont.contextWindow.usedPercent, 30);
    assert.deepEqual(cont.touchedFiles, [
      { path: 'index.mjs', added: 4, removed: 1 },
      { path: 'extra.mjs', added: 2, removed: 0 }
    ]);
    const wsReal = realpathSync(ws);
    assert.equal(codexCalls[1].cwd, wsReal);

    const resumedViaRunWorker = await service.runWorker({
      sessionId: defRun.sessionId,
      prompt: 'Resume through runWorker'
    });
    assert.equal(resumedViaRunWorker.ok, true);
    assert.equal(codexCalls[2].cwd, wsReal);

    const codexOverrideWs = join(tmp.dir, 'codex-override-ws');
    mkdirSync(codexOverrideWs, { recursive: true });
    const resumedWithOverride = await service.runWorker({
      sessionId: defRun.sessionId,
      prompt: 'Resume with an explicit workspace',
      cwd: codexOverrideWs
    });
    assert.equal(resumedWithOverride.ok, true);
    assert.equal(codexCalls[3].cwd, realpathSync(codexOverrideWs));

    // 3. Explicit exact-case Codex model slug + explicit reasoningEffort override (when opt-in override enabled)
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'codex::default',
      externalAllowModelOverride: true,
      externalPermission: 'workspace-write',
      externalCodexEffort: 'xhigh'
    }), 'utf8');
    const slugRun = await service.runWorker({
      target: 'codex::cpa/gpt-6.2-astra',
      prompt: 'Check slug casing',
      cwd: ws,
      reasoningEffort: 'ultra'
    });
    assert.equal(slugRun.ok, true);
    assert.equal(slugRun.model, 'cpa/gpt-6.2-astra');
    assert.equal(codexCalls[4].model, 'cpa/gpt-6.2-astra');
    assert.equal(codexCalls[4].reasoningEffort, 'ultra');

    // 4. ask() also supports Native Codex targets in read-only mode
    const askCodex = await service.ask({
      target: 'codex::cpa/gpt-6.2-astra',
      prompt: 'Explain this architecture',
      reasoningEffort: 'max'
    });
    assert.equal(askCodex.ok, true);
    assert.equal(askCodex.backend, 'codex');
    assert.equal(askCodex.model, 'cpa/gpt-6.2-astra');
    assert.equal(askCodex.reasoningEffort, 'max');
    assert.equal(codexCalls[5].permission, 'read-only');
    assert.equal(codexCalls[5].model, 'cpa/gpt-6.2-astra');
    assert.equal(codexCalls[5].reasoningEffort, 'max');
  } finally {
    tmp.clean();
  }
});

test('Direct-API ask, runWorker, and continueWorker enable provider web search by default, support overrides, and persist serverToolCalls into v2 session steps', async () => {
  const tmp = makeTempDir('agy-websearch-worker-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, 'notes.txt'), 'local workspace note\n', 'utf8');
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_ws::gpt-4.1',
      externalPermission: 'read-only'
    }), 'utf8');

    const providerStore = {
      list: () => [{ id: 'prov_ws', name: 'Responses API', protocol: 'openai-responses', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-ws', models: ['gpt-4.1'] }],
      get: id => (id === 'prov_ws' ? { id: 'prov_ws', name: 'Responses API', protocol: 'openai-responses', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-ws', models: ['gpt-4.1'] } : null),
      resolveModel: ref => {
        const [pid, model] = ref.split('::');
        if (pid !== 'prov_ws') return { ok: false, code: 'provider-not-found', error: 'Not found' };
        return {
          ok: true,
          provider: { id: 'prov_ws', name: 'Responses API', protocol: 'openai-responses' },
          protocol: 'openai-responses',
          baseUrl: 'https://api.example.com/v1',
          apiKey: 'sk-ws',
          model
        };
      },
      resolveModelAsync: async ref => providerStore.resolveModel(ref)
    };

    const recordedCalls = [];
    let callSeq = 0;

    const service = createExternalAgentService({
      dataDir,
      providerStore,
      completeAgentTurnFn: async callOpts => {
        callSeq += 1;
        recordedCalls.push({
          enableProviderWebSearch: callOpts.enableProviderWebSearch,
          systemPrompt: callOpts.systemPrompt,
          toolCount: callOpts.tools.length,
          messages: structuredClone(callOpts.messages)
        });

        // 1. ask() with default web search
        if (callSeq === 1) {
          return {
            ok: true,
            text: 'Latest release is v2.0.',
            thinking: '',
            toolCalls: [],
            serverToolCalls: [{
              id: 'ws_ask_1',
              name: 'web_search',
              args: { query: 'latest release version' },
              ok: true,
              summary: 'latest release version',
              output: 'Release Notes - https://example.com/releases'
            }],
            usage: { inputTokens: 120, outputTokens: 25, cachedInputTokens: 0 }
          };
        }

        // 2. ask() with explicit enableProviderWebSearch: false
        if (callSeq === 2) {
          return {
            ok: true,
            text: 'Offline reply.',
            thinking: '',
            toolCalls: [],
            serverToolCalls: [],
            usage: { inputTokens: 50, outputTokens: 10, cachedInputTokens: 0 }
          };
        }

        // 3. runWorker() Step 1: BOTH serverToolCalls (web_search) AND client workspace toolCall (read_file)
        if (callSeq === 3) {
          return {
            ok: true,
            thinking: 'Search external docs and inspect local notes.txt.',
            text: 'Checking docs and notes.',
            toolCalls: [{ id: 'tc_local_1', name: 'read_file', arguments: { path: 'notes.txt' } }],
            serverToolCalls: [{
              id: 'ws_step_1',
              name: 'web_search',
              args: { query: 'example spec' },
              ok: true,
              summary: 'example spec',
              output: 'Spec - https://docs.example.com/spec'
            }],
            usage: { inputTokens: 300, outputTokens: 40, cachedInputTokens: 0 }
          };
        }

        // 4. runWorker() Step 2: ONLY serverToolCalls (web_search) and final text (no client toolCalls)
        if (callSeq === 4) {
          return {
            ok: true,
            thinking: 'Verify one more detail online before answering.',
            text: 'Combined local notes with online spec.',
            toolCalls: [],
            serverToolCalls: [{
              id: 'ws_step_2',
              name: 'web_search',
              args: { query: 'example spec changelog' },
              ok: true,
              summary: 'example spec changelog',
              output: 'Changelog - https://docs.example.com/changelog'
            }],
            usage: { inputTokens: 420, outputTokens: 60, cachedInputTokens: 100 }
          };
        }

        // 5. continueWorker() with explicit enableProviderWebSearch: false
        return {
          ok: true,
          thinking: '',
          text: 'Continued without web search.',
          toolCalls: [],
          serverToolCalls: [],
          usage: { inputTokens: 500, outputTokens: 20, cachedInputTokens: 200 }
        };
      }
    });

    // 1. ask() enables provider web search by default and returns normalized serverToolCalls
    const askRes = await service.ask({ prompt: 'What is the latest release?' });
    assert.equal(askRes.ok, true);
    assert.equal(askRes.text, 'Latest release is v2.0.');
    assert.equal(recordedCalls[0].enableProviderWebSearch, true);
    assert.equal(recordedCalls[0].toolCount, 0);
    assert.deepEqual(askRes.serverToolCalls, [{
      id: 'ws_ask_1',
      name: 'web_search',
      args: { query: 'latest release version' },
      ok: true,
      summary: 'latest release version',
      output: 'Release Notes - https://example.com/releases',
      path: '',
      added: 0,
      removed: 0,
      durationMs: 0
    }]);

    // 2. ask() allows overriding enableProviderWebSearch: false
    const askOff = await service.ask({ prompt: 'No search', enableProviderWebSearch: false });
    assert.equal(askOff.ok, true);
    assert.equal(recordedCalls[1].enableProviderWebSearch, false);

    // 3. runWorker() passes enableProviderWebSearch: true, updates system prompt, persists serverToolCalls in both mixed and final steps
    const runRes = await service.runWorker({
      prompt: 'Compare notes.txt against online spec',
      cwd: ws
    });
    assert.equal(runRes.ok, true);
    assert.equal(recordedCalls[2].enableProviderWebSearch, true);
    assert.match(recordedCalls[2].systemPrompt, /web search/i);
    assert.match(recordedCalls[2].systemPrompt, /fabricat/i);

    // Verify step 2 did NOT send ws_step_1 as a client tool_call in messages[]
    const assistantHistoryMsg = recordedCalls[3].messages.find(m => m.role === 'assistant');
    assert.deepEqual(assistantHistoryMsg.toolCalls.map(c => c.name), ['read_file']);

    // Verify persisted v2 session timeline includes normalized serverToolCalls alongside local toolCalls
    const detail = service.getSessionDetail({ sessionId: runRes.sessionId });
    assert.equal(detail.ok, true);
    assert.equal(detail.session.turns.length, 1);
    assert.equal(detail.session.turns[0].steps.length, 2);

    const step1Calls = detail.session.turns[0].steps[0].toolCalls;
    assert.equal(step1Calls.length, 2);
    assert.deepEqual(step1Calls[0], {
      id: 'ws_step_1',
      name: 'web_search',
      args: { query: 'example spec' },
      ok: true,
      summary: 'example spec',
      output: 'Spec - https://docs.example.com/spec',
      path: '',
      added: 0,
      removed: 0,
      durationMs: 0
    });
    assert.equal(step1Calls[1].name, 'read_file');
    assert.equal(step1Calls[1].ok, true);

    const step2Calls = detail.session.turns[0].steps[1].toolCalls;
    assert.deepEqual(step2Calls, [{
      id: 'ws_step_2',
      name: 'web_search',
      args: { query: 'example spec changelog' },
      ok: true,
      summary: 'example spec changelog',
      output: 'Changelog - https://docs.example.com/changelog',
      path: '',
      added: 0,
      removed: 0,
      durationMs: 0
    }]);

    // 4. continueWorker() forwards enableProviderWebSearch override cleanly
    const contRes = await service.continueWorker({
      sessionId: runRes.sessionId,
      prompt: 'Follow up offline',
      enableProviderWebSearch: false
    });
    assert.equal(contRes.ok, true);
    assert.equal(recordedCalls[4].enableProviderWebSearch, false);

    // 5. Real end-to-end ask() via default aiProvider.completeAgentTurn + custom fetcher sends web_search_preview
    let wirePayload = null;
    const wiredService = createExternalAgentService({
      dataDir,
      providerStore,
      fetcher: async (_url, init) => {
        wirePayload = JSON.parse(init.body);
        const body = JSON.stringify({
          id: 'resp_live_1',
          status: 'completed',
          output: [
            { id: 'ws_live_1', type: 'web_search_call', status: 'completed', action: { type: 'search', query: 'live query' } },
            {
              type: 'message',
              content: [{
                type: 'output_text',
                text: 'Live web answer.',
                annotations: [{ type: 'url_citation', url: 'https://example.com/live', title: 'Live Source' }]
              }]
            }
          ],
          usage: { input_tokens: 80, output_tokens: 15 }
        });
        return new Response(body, { headers: { 'content-type': 'application/json' } });
      }
    });
    const wiredAsk = await wiredService.ask({ prompt: 'Search live' });
    assert.equal(wiredAsk.ok, true);
    assert.equal(wiredAsk.text, 'Live web answer.');
    assert.deepEqual(wirePayload.tools, [{ type: 'web_search_preview' }]);
    assert.equal(wiredAsk.serverToolCalls.length, 1);
    assert.equal(wiredAsk.serverToolCalls[0].name, 'web_search');
    assert.equal(wiredAsk.serverToolCalls[0].summary, 'live query');
    assert.equal(wiredAsk.serverToolCalls[0].output, 'Live Source - https://example.com/live');
  } finally {
    tmp.clean();
  }
});

test('Codex worker and ask use live rollout contextWindow (overriding 500k defaultContextWindow) while preserving cumulative usage', async () => {
  const tmp = makeTempDir('agy-codex-rollout-worker-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    const codexHome = join(tmp.dir, '.codex');
    const sessionDayDir = join(codexHome, 'sessions', '2026', '11', '29');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    mkdirSync(sessionDayDir, { recursive: true });

    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'codex::default',
      externalPermission: 'read-only',
      externalCodexEffort: 'high'
    }), 'utf8');

    const threadId = 'thr_live_astra_001';
    const rolloutFile = join(sessionDayDir, `rollout-2026-11-29T17-20-00-${threadId}.jsonl`);
    const mockCodex = join(tmp.dir, 'mock-codex-service.mjs');
    writeFileSync(mockCodex, `
      import { appendFileSync, writeFileSync } from 'node:fs';
      const rolloutFile = ${JSON.stringify(rolloutFile)};
      const threadId = ${JSON.stringify(threadId)};
      const emit = obj => process.stdout.write(JSON.stringify(obj) + '\\n');
      process.stdin.resume();
      process.stdin.on('end', () => {
        emit({ type: 'thread.started', thread_id: threadId });
        writeFileSync(rolloutFile, JSON.stringify({
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              total_token_usage: { input_tokens: 80000, cached_input_tokens: 60000, output_tokens: 250, total_tokens: 80250 },
              last_token_usage: { input_tokens: 80000, cached_input_tokens: 60000, output_tokens: 250, total_tokens: 80250 },
              model_context_window: 258400
            }
          }
        }) + '\\n', 'utf8');
        emit({ type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'echo ok', exit_code: 0, aggregated_output: 'ok\\n', duration_ms: 10 } });
        setTimeout(() => {
          appendFileSync(rolloutFile, JSON.stringify({
            type: 'event_msg',
            payload: {
              type: 'token_count',
              info: {
                total_token_usage: { input_tokens: 1103465, cached_input_tokens: 799744, output_tokens: 1679, total_tokens: 1105144 },
                last_token_usage: { input_tokens: 149663, cached_input_tokens: 141056, output_tokens: 527, reasoning_output_tokens: 28, total_tokens: 150190 },
                model_context_window: 258400
              }
            }
          }) + '\\n', 'utf8');
          emit({ type: 'item.completed', item: { id: 'a1', type: 'agent_message', text: 'Audit complete.' } });
          emit({ type: 'turn.completed', usage: { input_tokens: 1103465, cached_input_tokens: 799744, output_tokens: 1679 } });
          process.exit(0);
        }, 40);
      });
    `, 'utf8');

    const fakeBin = join(tmp.dir, 'codex-fake');
    const observedLiveContexts = [];
    let serviceRef;

    const service = createExternalAgentService({
      dataDir,
      home: tmp.dir,
      env: { ...process.env, CODEX_HOME: codexHome },
      providerStore: { list: () => [], get: () => null },
      listCodexModelsFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-cli',
        fromPath: true,
        hasCodexHome: true,
        defaultModel: 'cpa/GPT-6.2-Astra',
        defaultEffort: 'high',
        defaultContextWindow: 500000,
        models: [
          {
            model: 'cpa/GPT-6.2-Astra',
            displayName: 'GPT-6.2-Astra',
            description: 'Codex default',
            isDefault: true,
            defaultReasoningEffort: 'high',
            supportedReasoningEfforts: [{ reasoningEffort: 'high', description: 'High' }],
            contextWindow: null
          }
        ]
      }),
      runCodexExecFn: opts => runCodexExec({
        ...opts,
        spawnFn: (_cmd, args, spawnOpts) => spawn(process.execPath, [mockCodex, ...args], {
          ...spawnOpts,
          shell: false,
          windowsHide: true
        })
      })
    });
    serviceRef = service;

    const res = await service.runWorker({
      prompt: 'Inspect repository',
      cwd: ws,
      onProgress: evt => {
        const live = serviceRef.getWorkerStatus({ sessionId: evt.sessionId });
        if (live.found && live.worker?.contextWindow?.usedTokens > 0) {
          observedLiveContexts.push(structuredClone(live.worker.contextWindow));
        }
      }
    });

    assert.equal(res.ok, true);
    assert.equal(res.model, 'cpa/GPT-6.2-Astra');
    // Cumulative usage stays 1,103,465
    assert.equal(res.usage.inputTokens, 1103465);
    assert.equal(res.usage.cachedInputTokens, 799744);
    assert.equal(res.usage.outputTokens, 1679);
    // Real single-step contextWindow wins over 500,000 defaultContextWindow
    assert.deepEqual(res.contextWindow, {
      usedTokens: 149663,
      maxTokens: 258400,
      usedPercent: 57.9,
      cachedTokens: 141056,
      newInputTokens: 8607,
      cacheHitPercent: 94.2,
      maxSource: 'runtime',
      limitKind: 'total',
      usageSource: 'measured'
    });

    // Live progress observed step 1 (80,000 / 258,400) before step 2 (149,663 / 258,400)
    assert.ok(observedLiveContexts.some(cw => cw.usedTokens === 80000 && cw.maxTokens === 258400 && cw.usedPercent === 31));
    assert.ok(observedLiveContexts.some(cw => cw.usedTokens === 149663 && cw.maxTokens === 258400 && cw.usedPercent === 57.9));

    // Persisted session detail & live-status.json match exact rollout context window
    const detail = service.getSessionDetail({ sessionId: res.sessionId });
    assert.deepEqual(detail.session.contextWindow, res.contextWindow);
    const status = service.getWorkerStatus({ sessionId: res.sessionId });
    assert.deepEqual(status.worker.contextWindow, res.contextWindow);

    // Explicit non-default Codex slug without rollout uses 258,400 estimate, never unrelated 500,000 defaultContextWindow,
    // and ask() with lastCachedTokens === 0 must not fall back to cumulative cachedInputTokens
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'codex::default',
      externalAllowModelOverride: true,
      externalPermission: 'read-only',
      externalCodexEffort: 'high'
    }), 'utf8');
    const noRolloutService = createExternalAgentService({
      dataDir,
      home: tmp.dir,
      providerStore: { list: () => [], get: () => null },
      listCodexModelsFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-cli',
        fromPath: true,
        hasCodexHome: true,
        defaultModel: 'other-500k-model',
        defaultEffort: 'high',
        defaultContextWindow: 500000,
        models: []
      }),
      runCodexExecFn: async ({ prompt }) => ({
        ok: true,
        threadId: 'thr_norollout_1',
        resumeCommand: 'codex resume thr_norollout_1',
        text: 'Done',
        steps: [],
        usage: { inputTokens: 300000, cachedInputTokens: 200000, outputTokens: 100, totalTokens: 300100 },
        lastInputTokens: prompt === 'Several steps' ? 0 : 50000,
        lastCachedTokens: 0,
        contextWindow: null,
        codexContextWindow: null,
        speedTps: 50,
        touchedFiles: [],
        totalAdded: 0,
        totalRemoved: 0,
        durationMs: 2000
      })
    });

    const askNoRollout = await noRolloutService.ask({
      target: 'codex::cpa/GPT-6.2-Astra',
      prompt: 'Quick check'
    });
    assert.equal(askNoRollout.ok, true);
    assert.deepEqual(askNoRollout.contextWindow, {
      usedTokens: 50000,
      maxTokens: 1000000,
      usedPercent: 5,
      cachedTokens: 0,
      newInputTokens: 50000,
      cacheHitPercent: 0,
      maxSource: 'estimate',
      limitKind: 'total',
      usageSource: 'measured'
    });

    const askSeveralSteps = await noRolloutService.ask({ target: 'codex::cpa/GPT-6.2-Astra', prompt: 'Several steps' });
    assert.equal(askSeveralSteps.usage.inputTokens, 300000);
    assert.equal(askSeveralSteps.contextWindow.usedTokens, 0);
    assert.equal(askSeveralSteps.contextWindow.usageSource, 'unavailable');
  } finally {
    tmp.clean();
  }
});

test('Direct-API Anthropic worker sums separated cache_read_input_tokens into single-step contextWindow and updates live per step', async () => {
  const tmp = makeTempDir('agy-anthropic-cw-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, 'sample.txt'), 'hello anthropic\n', 'utf8');
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_anth::claude-sonnet-4',
      externalPermission: 'read-only'
    }), 'utf8');

    const providerStore = {
      list: () => [{ id: 'prov_anth', name: 'Anthropic', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', apiKey: 'sk-ant', models: ['claude-sonnet-4'] }],
      get: id => (id === 'prov_anth' ? { id: 'prov_anth', name: 'Anthropic', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', apiKey: 'sk-ant', models: ['claude-sonnet-4'] } : null),
      resolveModel: ref => {
        const [, model] = ref.split('::');
        return {
          ok: true,
          provider: { id: 'prov_anth', name: 'Anthropic', protocol: 'anthropic' },
          protocol: 'anthropic',
          baseUrl: 'https://api.anthropic.com/v1',
          apiKey: 'sk-ant',
          model
        };
      },
      resolveModelAsync: async ref => providerStore.resolveModel(ref)
    };

    let fetchStep = 0;
    const midStepSnapshots = [];
    let serviceRef;

    const service = createExternalAgentService({
      dataDir,
      providerStore,
      fetcher: async () => {
        fetchStep += 1;
        if (fetchStep === 1) {
          const body = JSON.stringify({
            id: 'msg_1',
            content: [
              { type: 'tool_use', id: 'toolu_1', name: 'read_file', input: { path: 'sample.txt' } }
            ],
            // Anthropic separates non-cached input_tokens (2000) from cache_read_input_tokens (48000)
            usage: { input_tokens: 2000, cache_read_input_tokens: 48000, output_tokens: 150 }
          });
          return {
            ok: true,
            status: 200,
            headers: { 'content-type': 'application/json' },
            async json() { return JSON.parse(body); },
            async text() { return body; }
          };
        }
        // Before Step 2 completes, verify live status already shows Step 1's full prompt size (50,000, not 2,000!)
        const live = serviceRef.getWorkerStatus();
        if (live.active[0]?.contextWindow) {
          midStepSnapshots.push(structuredClone(live.active[0].contextWindow));
        }
        const body = JSON.stringify({
          id: 'msg_2',
          content: [{ type: 'text', text: 'Read sample.txt cleanly.' }],
          usage: { input_tokens: 1500, cache_read_input_tokens: 60000, output_tokens: 200 }
        });
        return {
          ok: true,
          status: 200,
          headers: { 'content-type': 'application/json' },
          async json() { return JSON.parse(body); },
          async text() { return body; }
        };
      }
    });
    serviceRef = service;

    const res = await service.runWorker({
      prompt: 'Read sample.txt',
      cwd: ws,
      enableProviderWebSearch: false
    });
    assert.equal(res.ok, true);
    // Live Step 1 snapshot: 2,000 + 48,000 = 50,000 total prompt tokens, cached 48,000, new 2,000
    assert.equal(midStepSnapshots.length, 1);
    assert.deepEqual(midStepSnapshots[0], {
      usedTokens: 50000,
      maxTokens: 200000,
      usedPercent: 25,
      cachedTokens: 48000,
      newInputTokens: 2000,
      cacheHitPercent: 96,
      maxSource: 'estimate',
      limitKind: 'total',
      usageSource: 'measured'
    });
    // Final contextWindow is Step 2 ONLY (61,500), NEVER cumulative (111,500)
    assert.deepEqual(res.contextWindow, {
      usedTokens: 61500,
      maxTokens: 200000,
      usedPercent: 30.8,
      cachedTokens: 60000,
      newInputTokens: 1500,
      cacheHitPercent: 97.6,
      maxSource: 'estimate',
      limitKind: 'total',
      usageSource: 'measured'
    });
    assert.equal(res.usage.inputTokens, 111500);
    assert.equal(res.usage.cachedInputTokens, 108000);
    assert.equal(res.usage.outputTokens, 350);
  } finally {
    tmp.clean();
  }
});

test('scripts/external-agent-mcp.mjs real stdio JSON-RPC supports fast 1-call completion, non-aborting background yield, waitOnly attachment, post-completion waitOnly, and follow-up turns', async () => {
  const tmp = makeTempDir('agy-mcp-bg-stdio-');
  const dataDir = join(tmp.dir, 'data');
  const ws = join(tmp.dir, 'ws');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(ws, { recursive: true });

  let slowGateReachedResolve;
  const slowGateReached = new Promise(r => { slowGateReachedResolve = r; });
  let releaseSlowStep;
  const slowStepReleased = new Promise(r => { releaseSlowStep = r; });

  let slowRequestCount = 0;
  let followUpSeen = false;

  const httpServer = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const hasToolReply = messages.some(m => m.role === 'tool');

    const sendChatJson = (messageObj, usage = { prompt_tokens: 1200, completion_tokens: 40, total_tokens: 1240 }) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: 'chatcmpl_test',
        object: 'chat.completion',
        choices: [{ index: 0, message: messageObj, finish_reason: messageObj.tool_calls ? 'tool_calls' : 'stop' }],
        usage
      }));
    };

    if (String(lastUser).includes('FAST_TASK')) {
      sendChatJson({ role: 'assistant', content: 'Fast task done.' });
      return;
    }

    if (String(lastUser).includes('FOLLOW_UP_TASK')) {
      followUpSeen = true;
      sendChatJson({ role: 'assistant', content: 'Follow-up turn completed.' });
      return;
    }

    if (String(lastUser).includes('SLOW_TASK')) {
      if (!hasToolReply) {
        slowRequestCount += 1;
        slowGateReachedResolve();
        await slowStepReleased;
        sendChatJson({
          role: 'assistant',
          content: 'Writing output file now.',
          tool_calls: [{
            id: 'call_write_1',
            type: 'function',
            function: {
              name: 'write_file',
              arguments: JSON.stringify({ path: 'result.txt', content: 'line-a\nline-b\n' })
            }
          }]
        });
        return;
      }
      sendChatJson({ role: 'assistant', content: 'Slow task finished cleanly.' });
      return;
    }

    sendChatJson({ role: 'assistant', content: 'Default reply.' });
  });

  await new Promise(r => httpServer.listen(0, '127.0.0.1', r));
  const { port } = httpServer.address();

  try {
    writeFileSync(join(dataDir, 'ai-providers.json'), JSON.stringify({
      providers: [{
        id: 'prov_local',
        name: 'Local Mock',
        protocol: 'openai',
        baseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: 'sk-local-test',
        models: ['gpt-6.2-astra']
      }]
    }), 'utf8');

    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_local::gpt-6.2-astra',
      externalPermission: 'workspace-write'
    }), 'utf8');

    const child = spawn(process.execPath, [resolve('scripts/external-agent-mcp.mjs')], {
      env: { ...process.env, PLUGIN_DATA: dataDir },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });

    let stderrText = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderrText += chunk; });

    let buf = '';
    const waiters = new Map();
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (Object.hasOwn(msg, 'id') && waiters.has(msg.id)) {
          const resolveFn = waiters.get(msg.id);
          waiters.delete(msg.id);
          resolveFn(msg);
        }
      }
    });

    const sendRpc = msg => new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => rejectPromise(new Error(`RPC timeout for ${msg.method}`)), 8000);
      if (Object.hasOwn(msg, 'id')) {
        waiters.set(msg.id, reply => {
          clearTimeout(timer);
          resolvePromise(reply);
        });
      } else {
        clearTimeout(timer);
        resolvePromise(null);
      }
      child.stdin.write(JSON.stringify(msg) + '\n');
    });

    try {
      await sendRpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } }
      });

      // 1. Verify exact 5 tools
      const listTools = await sendRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      assert.deepEqual(listTools.result.tools.map(t => t.name), [
        'external_list_workers',
        'external_ask',
        'external_worker_run',
        'external_wait_workers',
        'external_stop_worker'
      ]);

      // 2. Fast worker completes in 1 call before waitMs
      const fastCall = await sendRpc({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'external_worker_run',
          arguments: { prompt: 'FAST_TASK', cwd: ws, role: 'Fast Worker' }
        }
      });
      assert.equal(fastCall.result.isError, false);
      const fastPayload = JSON.parse(fastCall.result.content[0].text);
      assert.equal(fastPayload.ok, true);
      assert.equal(fastPayload.status, 'completed');
      assert.equal(fastPayload.stillRunning, undefined);
      assert.equal(fastPayload.text, 'Fast task done.');

      // 3. Slow worker exceeds waitMs -> yields stillRunning: true WITHOUT aborting
      const slowCall = await sendRpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'external_worker_run',
          arguments: {
            prompt: 'SLOW_TASK',
            cwd: ws,
            role: 'Deep Coder',
            permission: 'workspace-write',
            waitMs: 0
          }
        }
      });
      assert.equal(slowCall.result.isError, false);
      const yieldPayload = JSON.parse(slowCall.result.content[0].text);
      assert.equal(yieldPayload.ok, true);
      assert.equal(yieldPayload.status, 'running');
      assert.equal(yieldPayload.stillRunning, true);
      assert.ok(typeof yieldPayload.sessionId === 'string' && yieldPayload.sessionId.startsWith('ext_'));
      assert.match(yieldPayload.runId, /^run_/);
      assert.equal(yieldPayload.role, 'Deep Coder');
      assert.equal(yieldPayload.backend, 'api');
      assert.equal(yieldPayload.model, 'gpt-6.2-astra');
      assert.ok(Array.isArray(yieldPayload.touchedFiles));
      assert.ok(yieldPayload.message.includes('external_worker_run({ sessionId, waitOnly: true })'));

      await slowGateReached;

      // 4. external_list_workers reports active worker with stillRunning: true
      const listWhileRunning = await sendRpc({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'external_list_workers', arguments: {} }
      });
      const listPayload = JSON.parse(listWhileRunning.result.content[0].text);
      const activeEntry = listPayload.activeWorkers.find(w => w.sessionId === yieldPayload.sessionId);
      assert.ok(activeEntry, 'Expected running session in activeWorkers');
      assert.equal(activeEntry.stillRunning, true);
      assert.ok(listPayload.backgroundWaitHint.includes('waitOnly: true'));

      // 5. Attach with waitOnly: true (no prompt!) and release worker -> full completed result
      const waitCallPromise = sendRpc({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'external_worker_run',
          arguments: { sessionId: yieldPayload.sessionId, waitOnly: true, waitMs: 5000 }
        }
      });
      await new Promise(r => setTimeout(r, 30));
      releaseSlowStep();

      const waitCall = await waitCallPromise;
      assert.equal(waitCall.result.isError, false);
      const finalPayload = JSON.parse(waitCall.result.content[0].text);
      assert.equal(finalPayload.ok, true);
      assert.equal(finalPayload.status, 'completed');
      assert.equal(finalPayload.sessionId, yieldPayload.sessionId);
      assert.equal(finalPayload.text, 'Slow task finished cleanly.');
      assert.deepEqual(finalPayload.touchedFiles, [{ path: 'result.txt', added: 2, removed: 0 }]);
      assert.equal(readFileSync(join(ws, 'result.txt'), 'utf8'), 'line-a\nline-b\n');
      assert.equal(slowRequestCount, 1, 'Slow worker must NOT be restarted');

      // 6. waitOnly: true called AFTER background worker already finished returns result immediately
      const postDoneCall = await sendRpc({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'external_worker_run',
          arguments: { sessionId: yieldPayload.sessionId, waitOnly: true, waitMs: 0 }
        }
      });
      assert.equal(postDoneCall.result.isError, false);
      const postDonePayload = JSON.parse(postDoneCall.result.content[0].text);
      assert.equal(postDonePayload.ok, true);
      assert.equal(postDonePayload.status, 'completed');
      assert.equal(postDonePayload.text, 'Slow task finished cleanly.');

      // 7. Multi-turn follow-up on the same finished sessionId starts a new turn cleanly
      const followUpCall = await sendRpc({
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: {
          name: 'external_worker_run',
          arguments: { sessionId: yieldPayload.sessionId, prompt: 'FOLLOW_UP_TASK', waitMs: 5000 }
        }
      });
      assert.equal(followUpCall.result.isError, false);
      const followUpPayload = JSON.parse(followUpCall.result.content[0].text);
      assert.equal(followUpPayload.ok, true);
      assert.equal(followUpPayload.status, 'completed');
      assert.equal(followUpPayload.text, 'Follow-up turn completed.');
      assert.equal(followUpSeen, true);

      // 8. Clean stdin EOF shutdown
      const exitPromise = new Promise(resolveExit => child.once('close', code => resolveExit(code)));
      child.stdin.end();
      const exitCode = await exitPromise;
      assert.equal(exitCode, 0);
      assert.equal(stderrText.trim(), '');
    } finally {
      try { releaseSlowStep(); } catch {}
      try { child.stdin.end(); } catch {}
      try { child.kill(); } catch {}
    }
  } finally {
    await new Promise(r => httpServer.close(r));
    tmp.clean();
  }
});

test('serial MCP calls launch multiple background workers and check their status without timers', async t => {
  const tmp = makeTempDir('agy-mcp-parallel-');
  t.after(() => tmp.clean());
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const replies = new Map();
  const pending = new Map();
  const mcp = createExternalAgentMcpServer({
    dataDir: tmp.dir,
    env: {},
    writeMessage: msg => replies.set(msg.id, msg.result),
    service: {
      runWorker({ prompt, initialSessionId }) {
        const result = { ok: true, status: 'completed', sessionId: initialSessionId, text: prompt };
        if (prompt === 'immediate') return result;
        if (prompt === 'startup error') throw new Error('Worker could not start');
        return new Promise(resolveJob => pending.set(initialSessionId, () => {
          resolveJob(prompt === 'delayed startup error' ? { ok: false, code: 'invalid-target' } : result);
        }));
      }
    }
  });
  let id = 0;
  const call = async args => {
    const callId = ++id;
    await mcp.dispatchMessage({
      jsonrpc: '2.0',
      id: callId,
      method: 'tools/call',
      params: { name: 'external_worker_run', arguments: args }
    });
    return JSON.parse(replies.get(callId).content[0].text);
  };
  const immediateCall = args => Promise.race([
    call(args),
    nextTurn().then(() => assert.fail('Worker call waited beyond the current event loop turn'))
  ]);

  const ids = [];
  for (const [index, options] of [{ waitMs: 0 }, { async: true }, { async: true, waitMs: 0 }].entries()) {
    const started = await immediateCall({ prompt: `Task ${index}`, cwd: tmp.dir, ...options });
    assert.equal(started.ok, true);
    assert.equal(started.status, 'running');
    assert.equal(started.stillRunning, true);
    assert.ok(pending.has(started.sessionId));
    ids.push(started.sessionId);
  }
  assert.equal(new Set(ids).size, 3);
  assert.equal(pending.size, 3);

  const checked = await immediateCall({ sessionId: ids[0], waitOnly: true, waitMs: 0 });
  assert.equal(checked.sessionId, ids[0]);
  assert.equal(checked.stillRunning, true);

  const wait = call({ sessionId: ids[0], waitOnly: true });
  for (const release of pending.values()) release();
  assert.equal((await wait).text, 'Task 0');
  for (const sessionId of ids.slice(1)) {
    const finished = await immediateCall({ sessionId, waitOnly: true, waitMs: 0 });
    assert.equal(finished.sessionId, sessionId);
    assert.equal(finished.status, 'completed');
  }

  const fast = await immediateCall({ prompt: 'immediate', cwd: tmp.dir, waitMs: 0 });
  assert.equal(fast.status, 'completed');
  const failed = await immediateCall({ prompt: 'startup error', cwd: tmp.dir, async: true });
  assert.equal(failed.ok, false);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.error, 'Worker could not start');

  const delayedFailure = await immediateCall({ prompt: 'delayed startup error', cwd: tmp.dir, waitMs: 0 });
  assert.equal(delayedFailure.stillRunning, true);
  pending.get(delayedFailure.sessionId)();
  assert.equal((await immediateCall({
    sessionId: delayedFailure.sessionId, waitOnly: true, waitMs: 0
  })).code, 'invalid-target');

  for (const [options, expectedWaitMs] of [[{ async: true, waitMs: 100 }, 100], [{}, 120_000]]) {
    let yielded = false;
    const result = call({ prompt: 'Timed task', cwd: tmp.dir, ...options }).then(value => {
      yielded = true;
      return value;
    });
    t.mock.timers.tick(expectedWaitMs - 1);
    await nextTurn();
    assert.equal(yielded, false);
    t.mock.timers.tick(1);
    await nextTurn();
    assert.equal(yielded, true);
    const running = await result;
    assert.equal(running.stillRunning, true);
    pending.get(running.sessionId)();
    assert.equal((await immediateCall({ sessionId: running.sessionId, waitOnly: true, async: true })).text, 'Timed task');
  }
});

test('createExternalAgentMcpServer handles timeout decoupling, request cancellation safety, duplicate-call coalescing, cross-process disk polling, UI abort, progress scoping, and job pruning', async () => {
  const tmp = makeTempDir('agy-mcp-unit-');
  const dataDir = join(tmp.dir, 'data');
  const ws = join(tmp.dir, 'ws');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(ws, { recursive: true });

  const providerStore = {
    list: () => [{ id: 'prov_u', name: 'Unit API', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-u', models: ['gpt-6.2-astra'] }],
    get: id => (id === 'prov_u' ? { id: 'prov_u', name: 'Unit API', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-u', models: ['gpt-6.2-astra'] } : null),
    resolveModel: ref => {
      const [, model] = ref.split('::');
      return { ok: true, provider: { id: 'prov_u', name: 'Unit API', protocol: 'openai' }, protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-u', model };
    },
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };

  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_u::gpt-6.2-astra',
    externalPermission: 'workspace-write'
  }), 'utf8');

  try {
    // Verify exported TOOLS has exact 5 entries
    assert.deepEqual(EXTERNAL_MCP_TOOLS.map(t => t.name), [
      'external_list_workers',
      'external_ask',
      'external_worker_run',
      'external_wait_workers',
      'external_stop_worker'
    ]);

    // 1. Mock service tests: timeout defaults/clamping, detached signal, duplicate call coalescing, progress scoping, pruning
    const seenRunCalls = [];
    const notifications = [];
    let releaseSlowJob;
    let emitSlowProgress;

    const mockService = {
      allocateSessionId: () => `ext_mock_${String(seenRunCalls.length + 1).padStart(4, '0')}`,
      listWorkers: async () => ({
        ok: true,
        enabled: true,
        settings: { enabled: true, externalSubagents: true },
        providers: [],
        codex: { available: false, models: [] },
        activeWorkers: [],
        recentWorkers: []
      }),
      getWorkerStatus: ({ sessionId }) => ({
        ok: true,
        found: true,
        worker: {
          sessionId,
          backend: 'api',
          role: 'Mock Role',
          target: 'prov_u::gpt-6.2-astra',
          model: 'gpt-6.2-astra',
          status: 'running',
          phase: 'thinking',
          step: 2,
          startedAt: Date.now() - 100,
          durationMs: 100,
          contextWindow: { usedTokens: 1000, maxTokens: 258400, usedPercent: 0.4, cachedTokens: 0, newInputTokens: 1000, cacheHitPercent: 0 },
          usage: { inputTokens: 1000, outputTokens: 50, cachedInputTokens: 0, totalTokens: 1050 },
          touchedFiles: [{ path: 'draft.mjs', added: 5, removed: 1 }],
          resumeCommand: ''
        }
      }),
      getSessionDetail: () => ({ ok: false, code: 'session-not-found', error: 'Not found' }),
      runWorker: async opts => {
        seenRunCalls.push(opts);
        const sid = opts.sessionId || opts.initialSessionId;
        if (opts.prompt === 'SLOW_MOCK') {
          emitSlowProgress = evt => opts.onProgress?.(evt);
          await new Promise(resolveJob => { releaseSlowJob = resolveJob; });
          return {
            ok: true,
            status: 'completed',
            backend: 'api',
            sessionId: sid,
            text: 'Slow mock completed',
            touchedFiles: [{ path: 'draft.mjs', added: 5, removed: 1 }]
          };
        }
        return {
          ok: true,
          status: 'completed',
          backend: 'api',
          sessionId: sid,
          text: `Done:${opts.prompt}`,
          touchedFiles: []
        };
      }
    };

    const mcp = createExternalAgentMcpServer({
      service: mockService,
      dataDir,
      env: {},
      maxFinishedJobs: 3,
      writeMessage: msg => notifications.push(msg)
    });

    const callTool = async (name, args, { signal, progressToken } = {}) => {
      const res = await mcp.handleToolCall({
        name,
        arguments: args,
        ...(progressToken !== undefined ? { _meta: { progressToken } } : {})
      }, signal);
      return { isError: res.isError, payload: JSON.parse(res.content[0].text) };
    };

    // Validation checks
    const missingSid = await callTool('external_worker_run', { waitOnly: true });
    assert.equal(missingSid.isError, true);
    assert.equal(missingSid.payload.code, 'session-id-required');

    const missingPrompt = await callTool('external_worker_run', {});
    assert.equal(missingPrompt.isError, true);
    assert.equal(missingPrompt.payload.code, 'prompt-required');

    // Default worker timeoutMs is 600_000 and huge timeoutMs clamps to 1_800_000; no per-request signal passed
    await callTool('external_worker_run', { prompt: 'QUICK_1', waitMs: 500 });
    assert.equal(seenRunCalls[0].timeoutMs, DEFAULT_WORKER_TIMEOUT_MS);
    assert.equal(seenRunCalls[0].signal, undefined);

    await callTool('external_worker_run', { prompt: 'QUICK_2', timeoutMs: 9_999_999, waitMs: 500 });
    assert.equal(seenRunCalls[1].timeoutMs, MAX_WORKER_TIMEOUT_MS);

    // Start slow job with progressToken 'tok-1' and cancel the MCP request wait early -> worker MUST NOT be aborted
    const req1Controller = new AbortController();
    const slowStartPromise = callTool('external_worker_run', {
      prompt: 'SLOW_MOCK',
      waitMs: 5000
    }, { signal: req1Controller.signal, progressToken: 'tok-1' });
    await new Promise(r => setTimeout(r, 20));
    emitSlowProgress({ phase: 'thinking', step: 1, maxSteps: 4, detail: 'Step 1' });
    req1Controller.abort(new Error('Client cancelled wait'));

    const cancelledYield = await slowStartPromise;
    assert.equal(cancelledYield.isError, false);
    assert.equal(cancelledYield.payload.ok, true);
    assert.equal(cancelledYield.payload.status, 'running');
    assert.equal(cancelledYield.payload.stillRunning, true);
    const slowSid = cancelledYield.payload.sessionId;

    // Progress emitted after Call #1 yielded MUST NOT leak to tok-1
    const tok1CountBefore = notifications.filter(n => n.params?.progressToken === 'tok-1').length;
    assert.equal(tok1CountBefore, 1);
    emitSlowProgress({ phase: 'tool', step: 2, maxSteps: 4, detail: 'Between polls' });
    assert.equal(notifications.filter(n => n.params?.progressToken === 'tok-1').length, 1);

    // Duplicate call with same running sessionId + prompt MUST NOT spawn a second worker
    const callCountBeforeDup = seenRunCalls.length;
    const dupRes = await callTool('external_worker_run', {
      sessionId: slowSid,
      prompt: 'DUPLICATE_PROMPT',
      waitMs: 60
    });
    assert.equal(seenRunCalls.length, callCountBeforeDup);
    assert.equal(dupRes.payload.stillRunning, true);
    assert.equal(dupRes.payload.sessionId, slowSid);

    // Pruning keeps active slow job while capping finished entries to maxFinishedJobs (3)
    await callTool('external_worker_run', { prompt: 'QUICK_3', waitMs: 500 });
    await callTool('external_worker_run', { prompt: 'QUICK_4', waitMs: 500 });
    await callTool('external_worker_run', { prompt: 'QUICK_5', waitMs: 500 });
    const finishedInMap = [...mcp.backgroundJobs.values()].filter(j => j.done).length;
    assert.equal(finishedInMap, 3);
    assert.equal(mcp.backgroundJobs.has(slowSid), true, 'Active job must never be pruned');

    // Re-attach with waitOnly: true and progressToken 'tok-2' -> receives new progress + completion
    const wait2Promise = callTool('external_worker_run', {
      sessionId: slowSid,
      waitOnly: true,
      waitMs: 5000
    }, { progressToken: 'tok-2' });
    await new Promise(r => setTimeout(r, 20));
    emitSlowProgress({ phase: 'tool', step: 3, maxSteps: 4, detail: 'Step 3' });
    releaseSlowJob();

    const wait2Res = await wait2Promise;
    assert.equal(wait2Res.isError, false);
    assert.equal(wait2Res.payload.ok, true);
    assert.equal(wait2Res.payload.status, 'completed');
    assert.equal(wait2Res.payload.text, 'Slow mock completed');
    assert.equal(notifications.filter(n => n.params?.progressToken === 'tok-2').length, 1);
    assert.equal(notifications.filter(n => n.params?.progressToken === 'tok-1').length, 1);

    // 2. Real service cross-process disk polling + disk completed/aborted fallback + explicit UI abort
    let releaseCrossProc;
    const otherProcessService = createExternalAgentService({
      dataDir,
      providerStore,
      listCodexModelsFn: async () => ({ available: false, models: [] }),
      completeAgentTurnFn: async ({ messages, signal }) => {
        const promptText = String(messages?.[0]?.content || '');
        if (promptText === 'CROSS_PROC_DONE') {
          return { ok: true, text: 'Cross-process disk result.', thinking: '', toolCalls: [], usage: { inputTokens: 2000, outputTokens: 80 } };
        }
        return await new Promise((resolveTurn, rejectTurn) => {
          const keepAlive = setTimeout(() => resolveTurn({ ok: true, text: 'Fallback', thinking: '', toolCalls: [] }), 15_000);
          const onAbort = () => {
            clearTimeout(keepAlive);
            const err = new Error('Aborted by user');
            err.name = 'AbortError';
            err.code = 'ABORT_ERR';
            rejectTurn(err);
          };
          if (signal.aborted) { onAbort(); return; }
          signal.addEventListener('abort', onAbort, { once: true });
          releaseCrossProc = () => {
            clearTimeout(keepAlive);
            resolveTurn({ ok: true, text: 'Cross-process finished after poll.', thinking: '', toolCalls: [], usage: { inputTokens: 3000, outputTokens: 90 } });
          };
        });
      }
    });

    // Separate MCP server instance with empty backgroundJobs (simulates another process / restarted server)
    const mcpReaderService = createExternalAgentService({
      dataDir,
      providerStore,
      listCodexModelsFn: async () => ({ available: false, models: [] }),
      completeAgentTurnFn: async ({ signal }) => new Promise((resolveTurn, rejectTurn) => {
        const keepAlive = setTimeout(() => resolveTurn({ ok: true, text: 'Fallback', thinking: '', toolCalls: [] }), 15_000);
        const onAbort = () => {
          clearTimeout(keepAlive);
          const err = new Error('Aborted by user');
          err.name = 'AbortError';
          err.code = 'ABORT_ERR';
          rejectTurn(err);
        };
        if (signal.aborted) { onAbort(); return; }
        signal.addEventListener('abort', onAbort, { once: true });
      })
    });
    const mcpDisk = createExternalAgentMcpServer({ service: mcpReaderService, dataDir, env: {}, writeMessage: () => {} });
    const callDiskTool = async (name, args) => {
      const res = await mcpDisk.handleToolCall({ name, arguments: args });
      return { isError: res.isError, payload: JSON.parse(res.content[0].text) };
    };

    // Unknown sessionId on waitOnly: true -> session-not-found
    const unknownRes = await callDiskTool('external_worker_run', { sessionId: 'ext_does_not_exist', waitOnly: true });
    assert.equal(unknownRes.isError, true);
    assert.equal(unknownRes.payload.code, 'session-not-found');

    // Completed session on disk (never in mcpDisk.backgroundJobs) -> normalized completed result
    const diskCompletedRun = await otherProcessService.runWorker({ prompt: 'CROSS_PROC_DONE', cwd: ws });
    assert.equal(diskCompletedRun.ok, true);
    const diskReadRes = await callDiskTool('external_worker_run', { sessionId: diskCompletedRun.sessionId, waitOnly: true, waitMs: 0 });
    assert.equal(diskReadRes.isError, false);
    assert.equal(diskReadRes.payload.ok, true);
    assert.equal(diskReadRes.payload.status, 'completed');
    assert.equal(diskReadRes.payload.text, 'Cross-process disk result.');
    assert.equal(diskReadRes.payload.finalText, 'Cross-process disk result.');
    assert.equal(diskReadRes.payload.usage.inputTokens, 2000);

    // Active session in otherProcessService -> mcpDisk polls cleanly and observes completion
    const otherActivePromise = otherProcessService.runWorker({ prompt: 'CROSS_PROC_SLOW', cwd: ws });
    await new Promise(r => setTimeout(r, 40));
    const otherSid = mcpReaderService.getWorkerStatus().active[0].sessionId;

    const immediatePoll = await Promise.race([
      callDiskTool('external_worker_run', { sessionId: otherSid, waitOnly: true, waitMs: 0 }),
      nextTurn().then(() => assert.fail('Disk status check did not return immediately'))
    ]);
    assert.equal(immediatePoll.payload.sessionId, otherSid);
    assert.equal(immediatePoll.payload.stillRunning, true);

    const shortPollRes = await callDiskTool('external_worker_run', { sessionId: otherSid, waitOnly: true, waitMs: 60 });
    assert.equal(shortPollRes.isError, false);
    assert.equal(shortPollRes.payload.stillRunning, true);
    assert.equal(shortPollRes.payload.status, 'running');

    const longPollPromise = callDiskTool('external_worker_run', { sessionId: otherSid, waitOnly: true, waitMs: 3000 });
    await new Promise(r => setTimeout(r, 40));
    releaseCrossProc();
    await otherActivePromise;
    const longPollRes = await longPollPromise;
    assert.equal(longPollRes.isError, false);
    assert.equal(longPollRes.payload.ok, true);
    assert.equal(longPollRes.payload.status, 'completed');
    assert.equal(longPollRes.payload.text, 'Cross-process finished after poll.');

    // Explicit Powertools UI abortWorker still terminates an in-process background worker cleanly
    const abortStart = await callDiskTool('external_worker_run', { prompt: 'ABORT_ME', cwd: ws, waitMs: 60 });
    assert.equal(abortStart.payload.stillRunning, true);
    const abortSid = abortStart.payload.sessionId;
    const stopRes = mcpReaderService.abortWorker({ sessionId: abortSid });
    assert.equal(stopRes.ok, true);
    const afterAbort = await callDiskTool('external_worker_run', { sessionId: abortSid, waitOnly: true, waitMs: 3000 });
    assert.equal(afterAbort.isError, true);
    assert.equal(afterAbort.payload.ok, false);
    assert.equal(afterAbort.payload.status, 'aborted');
    assert.equal(afterAbort.payload.code, 'ABORT_ERR');

    // Fresh MCP instance (empty backgroundJobs) reading aborted session from disk returns normalized aborted result
    const mcpFresh = createExternalAgentMcpServer({ service: mcpReaderService, writeMessage: () => {} });
    const diskAbortRes = await mcpFresh.handleToolCall({
      name: 'external_worker_run',
      arguments: { sessionId: abortSid, waitOnly: true }
    });
    assert.equal(diskAbortRes.isError, true);
    const diskAbortPayload = JSON.parse(diskAbortRes.content[0].text);
    assert.equal(diskAbortPayload.ok, false);
    assert.equal(diskAbortPayload.status, 'aborted');
    assert.equal(diskAbortPayload.code, 'ABORT_ERR');
    assert.ok(typeof diskAbortPayload.error === 'string' && diskAbortPayload.error.length > 0);
    await mcpFresh.shutdown();

    await mcpDisk.shutdown();
    await mcp.shutdown();
  } finally {
    tmp.clean();
  }
});

test('per-session attribution resolves parentConversationId via explicit, transcript tool-call, active-context, and env fallback, and isolates status/clear per session', async () => {
  const tmp = makeTempDir('agy-ext-session-scope-');
  try {
    const appDataDir = join(tmp.dir, 'app');
    const dataDir = join(appDataDir, 'plugin_data', 'agy-powertools');
    const wsAlpha = join(tmp.dir, 'repo-alpha');
    const wsBeta = join(tmp.dir, 'repo-beta');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(wsAlpha, { recursive: true });
    mkdirSync(wsBeta, { recursive: true });

    // 1. Layer priority verification for resolveParentConversationId
    const nowMs = Date.now();
    // Explicit ID wins over everything
    assert.equal(
      resolveParentConversationId({ explicitId: 'conv-explicit', meta: { conversationId: 'conv-meta' }, dataDir, appDataDir, now: () => nowMs }),
      'conv-explicit'
    );
    // MCP _meta wins when explicit omitted
    assert.equal(
      resolveParentConversationId({ meta: { conversationId: 'conv-meta' }, dataDir, appDataDir, now: () => nowMs }),
      'conv-meta'
    );

    // Concurrent in-flight transcripts: conv-alpha calling via direct MCP name, conv-beta via call_mcp_tool wrapper
    const writeTranscript = (convId, steps, ageMs = 0) => {
      const logDir = join(appDataDir, 'brain', convId, '.system_generated', 'logs');
      mkdirSync(logDir, { recursive: true });
      const fp = join(logDir, 'transcript.jsonl');
      writeFileSync(fp, steps.map(s => JSON.stringify(s)).join('\n') + '\n', 'utf8');
      if (ageMs > 0) {
        const ts = new Date(nowMs - ageMs);
        utimesSync(fp, ts, ts);
      }
    };

    writeTranscript('conv-alpha', [
      { step_index: 0, type: 'USER_INPUT', content: 'Audit alpha' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'mcp_agy-powertools_external_external_worker_run', args: { prompt: 'Inspect alpha router', role: 'Alpha Auditor', cwd: wsAlpha } }]
      }
    ], 1000);

    writeTranscript('conv-beta', [
      { step_index: 0, type: 'USER_INPUT', content: 'Audit beta' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{
          name: 'call_mcp_tool',
          args: {
            ServerName: 'agy-powertools_external',
            ToolName: 'external_worker_run',
            Arguments: JSON.stringify({ prompt: 'Inspect beta parser', role: 'Beta Parser', cwd: wsBeta })
          }
        }]
      }
    ], 500);

    // Old completed transcript from 3 minutes ago with identical prompt must NOT steal from active-context
    writeTranscript('conv-stale-done', [
      { step_index: 0, type: 'USER_INPUT', content: 'Old run' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Repeated prompt task', role: 'Old' } }]
      },
      { step_index: 2, type: 'GENERIC', content: 'done' }
    ], 180_000);

    // Native subagent transcript remaps to root conversation via subagentParents
    writeTranscript('native-sub-7', [
      { step_index: 0, type: 'USER_INPUT', content: 'Sub work' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Nested subagent task', role: 'Nested' } }]
      }
    ], 200);

    writeActiveConversationContext(dataDir, {
      activeConversationId: 'conv-idle-focused',
      runningConversationIds: ['conv-bg-runner'],
      subagentParents: { 'native-sub-7': 'conv-root-parent' },
      windows: [
        { targetId: 'w1', conversationId: 'conv-idle-focused', focused: true, cwd: wsBeta, updatedAt: nowMs },
        { targetId: 'w2', conversationId: 'conv-bg-runner', focused: false, cwd: wsAlpha, updatedAt: nowMs - 100 }
      ],
      updatedAt: nowMs
    });

    const roundTripCtx = readActiveConversationContext(dataDir);
    assert.equal(roundTripCtx.activeConversationId, 'conv-idle-focused');
    assert.deepEqual(roundTripCtx.runningConversationIds, ['conv-bg-runner']);

    // Direct transcript match picks conv-alpha despite conv-idle-focused being focused
    assert.equal(
      resolveParentConversationId({ prompt: 'Inspect alpha router', role: 'Alpha Auditor', cwd: wsAlpha, dataDir, appDataDir, now: () => nowMs }),
      'conv-alpha'
    );
    // call_mcp_tool wrapper transcript match picks conv-beta
    assert.equal(
      resolveParentConversationId({ prompt: 'Inspect beta parser', role: 'Beta Parser', cwd: wsBeta, dataDir, appDataDir, now: () => nowMs }),
      'conv-beta'
    );
    // Native subagent remaps to its owning root conversation
    assert.equal(
      resolveParentConversationId({ prompt: 'Nested subagent task', role: 'Nested', dataDir, appDataDir, now: () => nowMs }),
      'conv-root-parent'
    );
    // Old completed transcript ignored -> falls through to single running conversation conv-bg-runner (not idle focused window)
    assert.equal(
      resolveParentConversationId({ prompt: 'Repeated prompt task', dataDir, appDataDir, now: () => nowMs }),
      'conv-bg-runner'
    );

    // When no active running conversations, falls back to focused window (or cwd-matching window)
    writeActiveConversationContext(dataDir, {
      activeConversationId: 'conv-idle-focused',
      runningConversationIds: [],
      windows: [
        { targetId: 'w1', conversationId: 'conv-idle-focused', focused: true, cwd: wsBeta, updatedAt: nowMs },
        { targetId: 'w2', conversationId: 'conv-alpha-win', focused: false, cwd: wsAlpha, updatedAt: nowMs - 50 }
      ],
      updatedAt: nowMs
    });
    assert.equal(
      resolveParentConversationId({ prompt: 'Unmatched prompt', cwd: wsAlpha, dataDir, appDataDir, now: () => nowMs }),
      'conv-alpha-win'
    );
    assert.equal(
      resolveParentConversationId({ prompt: 'Unmatched prompt', dataDir, appDataDir, now: () => nowMs }),
      'conv-idle-focused'
    );

    // Isolated temp dir without active-context uses ANTIGRAVITY_CONVERSATION_ID env fallback
    const isolatedTmp = makeTempDir('agy-ext-env-only-');
    try {
      assert.equal(
        resolveParentConversationId({
          prompt: 'Env test',
          dataDir: isolatedTmp.dir,
          env: { ANTIGRAVITY_CONVERSATION_ID: 'conv-from-env' },
          now: () => nowMs
        }),
        'conv-from-env'
      );
    } finally {
      isolatedTmp.clean();
    }

    // 2. End-to-end service persistence, filtering, continuation, scoped clear, and MCP scoping
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_scope::gpt-test',
      externalPermission: 'read-only'
    }), 'utf8');

    const mockStore = {
      list: () => [{ id: 'prov_scope', name: 'ScopeRelay', protocol: 'openai', baseUrl: 'https://scope.example/v1', apiKey: 'sk-test', models: ['gpt-test'] }],
      get: id => (id === 'prov_scope' ? { id: 'prov_scope', name: 'ScopeRelay', protocol: 'openai', baseUrl: 'https://scope.example/v1', apiKey: 'sk-test', models: ['gpt-test'] } : null),
      resolveModel: () => ({ ok: true, protocol: 'openai', baseUrl: 'https://scope.example/v1', apiKey: 'sk-test', model: 'gpt-test', provider: { id: 'prov_scope', name: 'ScopeRelay' } })
    };

    const service = createExternalAgentService({
      dataDir,
      appDataDir,
      providerStore: mockStore,
      completeAgentTurnFn: async ({ messages }) => ({
        ok: true,
        text: `Done: ${messages.at(-1)?.content || ''}`,
        usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 }
      }),
      listCodexModelsFn: async () => ({ available: false, path: '', version: '', source: '', fromPath: false, hasCodexHome: false, defaultModel: '', defaultEffort: '', defaultContextWindow: null, models: [] })
    });

    const runA = await service.runWorker({ prompt: 'Task for A', role: 'Alpha Worker', cwd: wsAlpha, parentConversationId: 'conv-session-a' });
    assert.equal(runA.ok, true);
    assert.equal(runA.parentConversationId, 'conv-session-a');

    const runC = await service.runWorker({ prompt: 'Task for C', role: 'Gamma Worker', cwd: wsBeta, parentConversationId: 'conv-session-c' });
    assert.equal(runC.ok, true);
    assert.equal(runC.parentConversationId, 'conv-session-c');

    // Inject a legacy unscoped session record into live-status.json
    const livePath = join(dataDir, 'external-workers', 'live-status.json');
    const liveSnap = { version: 2, updatedAt: Date.now(), active: [], recent: [] };
    liveSnap.recent.push({
      sessionId: 'ext_legacy_unscoped',
      role: 'Legacy Worker',
      backend: 'api',
      model: 'gpt-test',
      status: 'completed',
      updatedAt: Date.now() - 5000
    });
    writeFileSync(livePath, JSON.stringify(liveSnap, null, 2), 'utf8');

    // Per-session getWorkerStatus isolates strictly by conversationId
    const statusA = service.getWorkerStatus({ conversationId: 'conv-session-a' });
    assert.equal(statusA.ok, true);
    assert.equal(statusA.conversationId, 'conv-session-a');
    assert.deepEqual(statusA.recent.map(w => w.sessionId), [runA.sessionId]);
    assert.equal(statusA.totalRecentCount, 3);

    const statusB = service.getWorkerStatus({ conversationId: 'conv-session-b' });
    assert.equal(statusB.ok, true);
    assert.deepEqual(statusB.active, []);
    assert.deepEqual(statusB.recent, []);
    assert.equal(statusB.totalRecentCount, 3);

    const statusAWithLegacy = service.getWorkerStatus({ conversationId: 'conv-session-a', includeUnscoped: true });
    assert.deepEqual(statusAWithLegacy.recent.map(w => w.sessionId), [runA.sessionId, 'ext_legacy_unscoped']);

    const statusAll = service.getWorkerStatus();
    assert.equal(statusAll.recent.length, 3);
    assert.equal(service.deleteSession({ sessionId: 'ext_legacy_unscoped' }).deleted, true);
    assert.equal(service.getWorkerStatus({ sessionId: 'ext_legacy_unscoped' }).found, false);

    // continueWorker preserves original parentConversationId even when active-context points elsewhere
    const contA = await service.continueWorker({ sessionId: runA.sessionId, prompt: 'Follow-up for A' });
    assert.equal(contA.ok, true);
    assert.equal(contA.parentConversationId, 'conv-session-a');
    const detailA = service.getSessionDetail({ sessionId: runA.sessionId });
    assert.equal(detailA.session.parentConversationId, 'conv-session-a');

    // MCP server respects _meta.conversationId and filters external_list_workers by conversationId
    const mcp = createExternalAgentMcpServer({ service, dataDir });
    const mcpRunRes = await mcp.handleToolCall({
      name: 'external_worker_run',
      arguments: { prompt: 'MCP attributed task', role: 'MCP Worker', cwd: wsAlpha, waitMs: 5000 },
      _meta: { conversationId: 'conv-session-c' }
    });
    const mcpRunPayload = JSON.parse(mcpRunRes.content[0].text);
    assert.equal(mcpRunPayload.ok, true);
    assert.equal(mcpRunPayload.parentConversationId, 'conv-session-c');

    const mcpListC = await mcp.handleToolCall({
      name: 'external_list_workers',
      arguments: { conversationId: 'conv-session-c' }
    });
    const mcpListCPayload = JSON.parse(mcpListC.content[0].text);
    assert.deepEqual(mcpListCPayload.recentWorkers.map(w => w.sessionId).sort(), [runC.sessionId, mcpRunPayload.sessionId].sort());

    // Scoped clearRecentWorkers({ conversationId: 'conv-session-a' }) removes ONLY conv-session-a
    const clearedA = service.clearRecentWorkers({ conversationId: 'conv-session-a' });
    assert.equal(clearedA.ok, true);
    assert.equal(clearedA.clearedCount, 1);
    assert.equal(service.getWorkerStatus({ conversationId: 'conv-session-a' }).recent.length, 0);
    assert.equal(service.getWorkerStatus({ conversationId: 'conv-session-c' }).recent.length, 2);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${runA.sessionId}.json`)), false);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${runC.sessionId}.json`)), true);

    // clearRecentWorkers({ unattributedOnly: true }) removes ONLY finished unattributed entries, preserving conv-session-c
    const liveWithUnattr = JSON.parse(readFileSync(livePath, 'utf8'));
    liveWithUnattr.recent = Array.isArray(liveWithUnattr.recent) ? liveWithUnattr.recent : [];
    liveWithUnattr.recent.push({
      sessionId: 'ext_legacy_clear_only',
      role: 'Legacy Clear Target',
      backend: 'api',
      model: 'gpt-test',
      status: 'completed',
      updatedAt: Date.now() - 4000
    });
    writeFileSync(livePath, JSON.stringify(liveWithUnattr, null, 2), 'utf8');
    const unattrSessionFile = join(dataDir, 'external-workers', 'sessions', 'ext_legacy_clear_only.json');
    writeFileSync(unattrSessionFile, JSON.stringify({ sessionId: 'ext_legacy_clear_only', status: 'completed' }), 'utf8');

    const clearedUnattr = service.clearRecentWorkers({ unattributedOnly: true });
    assert.equal(clearedUnattr.ok, true);
    assert.equal(clearedUnattr.unattributedOnly, true);
    assert.equal(clearedUnattr.clearedCount, 1);
    assert.equal(existsSync(unattrSessionFile), false);
    assert.equal(service.getWorkerStatus({ conversationId: 'conv-session-c', includeUnscoped: true }).recent.length, 2);
    assert.equal(existsSync(join(dataDir, 'external-workers', 'sessions', `${runC.sessionId}.json`)), true);
  } finally {
    tmp.clean();
  }
});

test('resolveParentConversationId disambiguates concurrent identical requests cleanly and prefers live active-context over completed/stale transcripts', () => {
  const tmp = makeTempDir('agy-ext-concurrent-scope-');
  try {
    const appDataDir = join(tmp.dir, 'app');
    const dataDir = join(appDataDir, 'plugin_data', 'agy-powertools');
    const wsShared = join(tmp.dir, 'repo-shared');
    const wsOther = join(tmp.dir, 'repo-other');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(wsShared, { recursive: true });
    mkdirSync(wsOther, { recursive: true });

    const nowMs = Date.now();
    const writeTranscript = (convId, steps, ageMs = 0) => {
      const logDir = join(appDataDir, 'brain', convId, '.system_generated', 'logs');
      mkdirSync(logDir, { recursive: true });
      const fp = join(logDir, 'transcript.jsonl');
      writeFileSync(fp, steps.map(s => JSON.stringify(s)).join('\n') + '\n', 'utf8');
      if (ageMs > 0) {
        const ts = new Date(nowMs - ageMs);
        utimesSync(fp, ts, ts);
      }
    };

    // 1. Two concurrent conversations invoke identical prompt/role/cwd in-flight (different mtimes: 500ms vs 200ms)
    writeTranscript('conv-conc-a', [
      { step_index: 0, type: 'USER_INPUT', content: 'Run check' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Run identical lint check', role: 'Linter', cwd: wsShared } }]
      }
    ], 500);
    writeTranscript('conv-conc-b', [
      { step_index: 0, type: 'USER_INPUT', content: 'Run check' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Run identical lint check', role: 'Linter', cwd: wsShared } }]
      }
    ], 200);

    // Without active-context: equal content score tie must return '' (unscoped), never newer mtime conv-conc-b
    assert.equal(
      resolveParentConversationId({ prompt: 'Run identical lint check', role: 'Linter', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      '',
      'Concurrent identical in-flight requests must return unscoped instead of guessing newer transcript'
    );

    // With active-context listing BOTH conversations running (one focused): still ambiguous -> return ''
    writeActiveConversationContext(dataDir, {
      activeConversationId: 'conv-conc-b',
      runningConversationIds: ['conv-conc-a', 'conv-conc-b'],
      windows: [
        { targetId: 'w1', conversationId: 'conv-conc-a', focused: false, cwd: wsShared, updatedAt: nowMs - 100 },
        { targetId: 'w2', conversationId: 'conv-conc-b', focused: true, cwd: wsShared, updatedAt: nowMs }
      ],
      updatedAt: nowMs
    });
    assert.equal(
      resolveParentConversationId({ prompt: 'Run identical lint check', role: 'Linter', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      '',
      'Concurrent identical requests across two running conversations must return unscoped'
    );

    // Explicit _meta / arg still resolves cleanly even during concurrent identical requests
    assert.equal(
      resolveParentConversationId({ meta: { conversationId: 'conv-conc-a' }, prompt: 'Run identical lint check', role: 'Linter', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      'conv-conc-a'
    );

    // 2. Two concurrently running conversations in the SAME workspace without transcript match must NOT guess focused window
    assert.equal(
      resolveParentConversationId({ prompt: 'Unflushed prompt', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      '',
      'Conflicting concurrent running conversations in the same cwd must return unscoped'
    );

    // 3. Two concurrently running conversations in DIFFERENT workspaces disambiguate cleanly by cwd when all running windows have known cwds
    writeActiveConversationContext(dataDir, {
      activeConversationId: 'conv-conc-b',
      runningConversationIds: ['conv-conc-a', 'conv-conc-b'],
      windows: [
        { targetId: 'w1', conversationId: 'conv-conc-a', focused: false, cwd: wsOther, updatedAt: nowMs - 100 },
        { targetId: 'w2', conversationId: 'conv-conc-b', focused: true, cwd: wsShared, updatedAt: nowMs }
      ],
      updatedAt: nowMs
    });
    assert.equal(
      resolveParentConversationId({ prompt: 'Unflushed prompt', cwd: wsOther, dataDir, appDataDir, now: () => nowMs }),
      'conv-conc-a'
    );

    // 4. Live active-context single running conversation takes precedence over recent completed (!isInFlight) or stale orphaned in-flight transcripts
    writeTranscript('conv-recent-done', [
      { step_index: 0, type: 'USER_INPUT', content: 'Done earlier' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Run build suite', role: 'Builder', cwd: wsShared } }]
      },
      { step_index: 2, type: 'GENERIC', content: 'finished' }
    ], 4000);
    writeTranscript('conv-stale-orphan', [
      { step_index: 0, type: 'USER_INPUT', content: 'Orphaned run' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_run', args: { prompt: 'Run orphan task', role: 'Orphan', cwd: wsShared } }]
      }
    ], 60_000);
    writeActiveConversationContext(dataDir, {
      activeConversationId: 'conv-live-single',
      runningConversationIds: ['conv-live-single'],
      windows: [{ targetId: 'w1', conversationId: 'conv-live-single', focused: true, cwd: wsShared, updatedAt: nowMs }],
      updatedAt: nowMs
    });
    assert.equal(
      resolveParentConversationId({ prompt: 'Run build suite', role: 'Builder', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      'conv-live-single',
      'Live single running active-context must beat recently completed transcript with same prompt'
    );
    assert.equal(
      resolveParentConversationId({ prompt: 'Run orphan task', role: 'Orphan', cwd: wsShared, dataDir, appDataDir, now: () => nowMs }),
      'conv-live-single',
      'Live single running active-context must beat stale orphaned in-flight transcript'
    );

    // 5. Unique sessionId match in transcript resolves directly (e.g. external_worker_continue)
    writeTranscript('conv-sid-owner', [
      { step_index: 0, type: 'USER_INPUT', content: 'Continue' },
      {
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        content: '',
        tool_calls: [{ name: 'external_worker_continue', args: { sessionId: 'ext_unique_sid_42', prompt: 'Follow up' } }]
      }
    ], 1000);
    assert.equal(
      resolveParentConversationId({ toolName: 'external_worker_continue', sessionId: 'ext_unique_sid_42', prompt: 'Follow up', dataDir, appDataDir, now: () => nowMs }),
      'conv-sid-owner'
    );
  } finally {
    tmp.clean();
  }
});

test('cleanup invariants: deleted files gone, zero-hook hooks.json, clean mcp_config key, zero middle dots, zero shell-true, zero local paths', () => {
  for (const deleted of [
    'lib/chatgpt-siwc.mjs',
    'tests/chatgpt-siwc.test.mjs',
    'lib/external-cli.mjs',
    'scripts/collab-hook.mjs'
  ]) {
    assert.equal(existsSync(resolve(deleted)), false, `Expected ${deleted} to be deleted`);
  }

  assert.equal(parseExternalTarget('prov_1::gpt-5.4').kind, 'api');
  assert.equal(parseExternalTarget('cli::codex').kind, 'invalid');
  assert.equal(resolveEffectivePermission('workspace-exec', 'read-only'), 'read-only');
  assert.equal(resolveEffectivePermission('read-only', 'workspace-exec'), 'read-only');
  assert.equal(resolveEffectivePermission(undefined, 'read-only'), 'read-only');
  assert.equal(resolveEffectivePermission(undefined, 'workspace-write'), 'workspace-write');
  assert.equal(resolveEffectivePermission(undefined, 'full-access'), 'workspace-write');
  assert.equal(resolveEffectivePermission('full-access', 'full-access'), 'full-access');
  assert.equal(resolveEffectivePermission('full-access', 'workspace-write'), 'workspace-write');

  const hooksCfg = JSON.parse(readFileSync(resolve('hooks.json'), 'utf8'));
  assert.equal(Object.hasOwn(hooksCfg, 'agy-powertools-external-collab'), false);
  assert.equal(hooksCfg['agy-powertools-telemetry']?.enabled, false);

  const mcpCfg = JSON.parse(readFileSync(resolve('mcp_config.json'), 'utf8'));
  assert.ok(mcpCfg.mcpServers.external, 'mcp_config.json server key must be "external"');

  const files = [
    'lib/ai-provider.mjs',
    'lib/ai-providers-store.mjs',
    'lib/model-context.mjs',
    'lib/external-compaction.mjs',
    'lib/codex-bridge.mjs',
    'lib/translator.mjs',
    'lib/intent-predictor.mjs',
    'lib/settings.mjs',
    'lib/external-agent.mjs',
    'lib/external-wakeup.mjs',
    'scripts/external-agent-mcp.mjs',
    'scripts/external-worker-hook.mjs',
    'mcp_config.json',
    'hooks.json',
    'skills/external-subagent/SKILL.md',
    'lib/package.mjs',
    'tests/codex-bridge.test.mjs',
    'tests/model-context.test.mjs',
    'tests/external-compaction.test.mjs',
    'tests/external-agent.test.mjs',
    'tests/external-wakeup.test.mjs'
  ];
  const forbiddenMiddleDotRe = /[\u00b7\u2022\u2027\u30fb]/;
  const forbiddenLocalPathRe = new RegExp(['1', 'Sync|Users[/\\\\]Y', 'OU'].join(''), 'i');
  for (const rel of files) {
    const content = readFileSync(resolve(rel), 'utf8');
    assert.equal(forbiddenMiddleDotRe.test(content), false, `Forbidden middle dot found in ${rel}`);
    assert.equal(forbiddenLocalPathRe.test(content), false, `Forbidden local path found in ${rel}`);
    if (rel === 'lib/external-agent.mjs' || rel === 'lib/codex-bridge.mjs') {
      assert.equal(new RegExp('shell\\s*:\\s*tr' + 'ue').test(content), false, `shell-true found in ${rel}`);
    }
  }
});

test('Direct-API external workers and ask omit hardcoded maxTokens cap and fail loudly on empty reasoning exhaustion', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-ext-maxtok-'));
  try {
    const dataDir = join(root, 'data');
    const ws = join(root, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_r::gpt-6.2-sol',
      externalPermission: 'read-only'
    }), 'utf8');

    const providerStore = {
      list: () => [{ id: 'prov_r', name: 'Responses', protocol: 'openai-responses', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-6.2-sol'] }],
      get: id => (id === 'prov_r' ? { id: 'prov_r', name: 'Responses', protocol: 'openai-responses', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-6.2-sol'] } : null),
      resolveModel: ref => ({
        ok: true,
        provider: { id: 'prov_r', name: 'Responses', protocol: 'openai-responses' },
        protocol: 'openai-responses',
        baseUrl: 'https://api.example.com/v1',
        apiKey: 'sk-test',
        model: ref.split('::')[1]
      }),
      resolveModelAsync: async ref => providerStore.resolveModel(ref)
    };

    for (const completeTextFn of [undefined, completeText]) {
      const bodies = [];
      const replies = [];
      const service = createExternalAgentService({
        dataDir,
        providerStore,
        completeTextFn,
        fetcher: async (_url, init) => {
          bodies.push(JSON.parse(init.body));
          assert.ok(replies.length, 'Unexpected model request');
          return new Response(JSON.stringify(replies.shift()), {
            headers: { 'content-type': 'application/json' }
          });
        }
      });
      const ask = () => service.ask({ prompt: 'Explain architecture', enableProviderWebSearch: false });
      const run = () => service.runWorker({ prompt: 'Inspect repository', cwd: ws, enableProviderWebSearch: false });

      const withText = { status: 'completed', output_text: 'Complete untruncated response.' };
      replies.push(withText, withText);
      const askRes = await ask();
      const runRes = await run();
      assert.equal(askRes.text, withText.output_text, askRes.error);
      assert.equal(runRes.text, withText.output_text, runRes.error);

      const reasoningOnly = {
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [{ type: 'reasoning', summary: [{ type: 'summary_text', text: 'No final answer generated.' }] }],
        usage: { input_tokens: 1000, output_tokens: 4096 }
      };
      replies.push(reasoningOnly, reasoningOnly);
      const emptyAsk = await ask();
      const emptyRes = await run();
      for (const result of [emptyAsk, emptyRes]) {
        assert.equal(result.ok, false);
        assert.equal(result.code, 'EMPTY_RESPONSE');
        assert.match(result.error, /stop reason: max_output_tokens/);
      }
      assert.equal(emptyRes.status, 'failed');
      const detail = service.getSessionDetail({ sessionId: emptyRes.sessionId });
      assert.equal(detail.ok, true);
      assert.equal(detail.session.status, 'failed');
      assert.equal(detail.session.turns[0].error, emptyRes.error);
      assert.equal(detail.session.turns[0].steps[0].finishReason, 'max_output_tokens');

      replies.push(completeTextFn
        ? { output_text: '{"tool_call":{"name":"list_dir","arguments":{"path":"."}}}' }
        : { status: 'completed', output: [{ type: 'function_call', call_id: 'call_list', name: 'list_dir', arguments: '{"path":"."}' }] }, withText);
      const toolRes = await run();
      assert.equal(toolRes.ok, true, toolRes.error);
      assert.equal(toolRes.steps, 2);
      assert.equal(toolRes.text, withText.output_text);
      assert.equal(replies.length, 0);
      assert.equal(bodies.length, 6);
      for (const body of bodies) assert.equal(Object.hasOwn(body, 'max_output_tokens'), false);
    }

    const cases = [
      [{ text: '', stopReason: 'content_filter', usage: { outputTokens: 30 } }, /stop reason: content_filter/],
      [{ text: '', finishReason: 'length', stopReason: 'stop' }, /stop reason: length/],
      [{ text: '', thinking: 'Reasoning only.' }, /after generating output or reasoning tokens/],
      [{ text: '', usage: { outputTokens: 30 } }, /after generating output or reasoning tokens/],
      [' \t\n', /^Model returned no visible text response$/]
    ];
    for (const providerMethod of ['completeAgentTurnFn', 'completeTextFn']) {
      let reply;
      const service = createExternalAgentService({ dataDir, providerStore, [providerMethod]: async () => reply });
      for (const [payload, error] of cases) {
        reply = payload;
        const result = await service.runWorker({ prompt: 'Inspect repository', cwd: ws });
        assert.equal(result.status, 'failed');
        assert.equal(result.code, 'EMPTY_RESPONSE');
        assert.match(result.error, error);
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Direct-API Gemini worker preserves thoughtSignature (including pendingThoughtSig), genuine native IDs (including call_1), and omits synthetic IDs across continueWorker', async () => {
  const tmp = makeTempDir('agy-gemini-thought-sig-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, 'alpha.txt'), 'alpha content\n', 'utf8');
    writeFileSync(join(ws, 'beta.txt'), 'beta content\n', 'utf8');
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'prov_gem::gemini-2.5-pro',
      externalPermission: 'read-only'
    }), 'utf8');

    const providerStore = {
      list: () => [{
        id: 'prov_gem',
        name: 'Google AI Studio',
        protocol: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        apiKey: 'gm-test-key',
        models: ['gemini-2.5-pro']
      }],
      get: id => (id === 'prov_gem' ? providerStore.list()[0] : null),
      resolveModel: ref => {
        const [pid, model] = ref.split('::');
        if (pid !== 'prov_gem') return { ok: false, code: 'provider-not-found', error: 'Not found' };
        return {
          ok: true,
          provider: { id: 'prov_gem', name: 'Google AI Studio', protocol: 'gemini' },
          protocol: 'gemini',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
          apiKey: 'gm-test-key',
          model
        };
      },
      resolveModelAsync: async ref => providerStore.resolveModel(ref)
    };

    const requests = [];
    const responses = [
      // Turn 1, step 1: parallel calls where first carries thoughtSignature and second uses genuine upstream "call_1"
      {
        candidates: [{
          content: {
            role: 'model',
            parts: [
              { thought: true, text: 'Inspect both files in parallel.' },
              {
                functionCall: { id: 'fc_native_1', name: 'read_file', args: { path: 'alpha.txt' } },
                thoughtSignature: 'SIG_PRIMARY_PARALLEL'
              },
              {
                functionCall: { id: 'call_1', name: 'read_file', args: { path: 'beta.txt' } }
              }
            ]
          }
        }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 30 }
      },
      // Turn 1, step 2: final answer
      {
        candidates: [{
          content: {
            role: 'model',
            parts: [{ text: 'Read alpha and beta.' }]
          }
        }],
        usageMetadata: { promptTokenCount: 160, candidatesTokenCount: 12 }
      },
      // Turn 2 (continueWorker), step 1: thoughtSignature on preceding thought part, no native call id
      {
        candidates: [{
          content: {
            role: 'model',
            parts: [
              { thought: true, text: 'List workspace files.', thoughtSignature: 'SIG_FROM_THOUGHT_PART' },
              { functionCall: { name: 'list_dir', args: { path: '.' } } }
            ]
          }
        }],
        usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 20 }
      },
      // Turn 2, step 2: final answer
      {
        candidates: [{
          content: {
            role: 'model',
            parts: [{ text: 'Listed workspace.' }]
          }
        }],
        usageMetadata: { promptTokenCount: 240, candidatesTokenCount: 10 }
      }
    ];

    const service = createExternalAgentService({
      dataDir,
      providerStore,
      fetcher: async (_url, init) => {
        const parsed = JSON.parse(init.body);
        requests.push(parsed);
        const next = responses.shift();
        assert.ok(next, 'Unexpected extra Gemini API request');
        return Response.json(next);
      }
    });

    const runRes = await service.runWorker({
      prompt: 'Read alpha.txt and beta.txt',
      cwd: ws,
      permission: 'read-only',
      enableProviderWebSearch: false
    });
    assert.equal(runRes.ok, true, runRes.error);
    assert.equal(runRes.text, 'Read alpha and beta.');
    assert.equal(requests.length, 2);

    // Inspect step 2 replay payload for turn 1: both fc_native_1 and genuine call_1 are preserved!
    const step2Contents = requests[1].contents;
    const modelParts1 = step2Contents.find(c => c.role === 'model')?.parts || [];
    assert.equal(modelParts1.length, 2);
    assert.equal(modelParts1[0].functionCall.id, 'fc_native_1');
    assert.equal(modelParts1[0].functionCall.name, 'read_file');
    assert.equal(modelParts1[0].thoughtSignature, 'SIG_PRIMARY_PARALLEL');
    assert.equal(modelParts1[1].functionCall.id, 'call_1');
    assert.equal(modelParts1[1].functionCall.name, 'read_file');
    assert.equal(Object.hasOwn(modelParts1[1], 'thoughtSignature'), false);

    const toolParts1 = step2Contents[step2Contents.length - 1]?.parts || [];
    assert.equal(toolParts1.length, 2);
    assert.equal(toolParts1[0].functionResponse.id, 'fc_native_1');
    assert.equal(toolParts1[0].functionResponse.name, 'read_file');
    assert.equal(toolParts1[1].functionResponse.id, 'call_1');
    assert.equal(toolParts1[1].functionResponse.name, 'read_file');

    // Continue session and verify persisted metadata survives reload + synthetic ids are omitted
    const contRes = await service.continueWorker({
      sessionId: runRes.sessionId,
      prompt: 'Now list the workspace',
      enableProviderWebSearch: false
    });
    assert.equal(contRes.ok, true, contRes.error);
    assert.equal(contRes.text, 'Listed workspace.');
    assert.equal(requests.length, 4);

    const step4Contents = requests[3].contents;
    const allModelTurns = step4Contents.filter(c => c.role === 'model');
    assert.equal(allModelTurns[0].parts[0].thoughtSignature, 'SIG_PRIMARY_PARALLEL');
    assert.equal(allModelTurns[0].parts[0].functionCall.id, 'fc_native_1');
    assert.equal(allModelTurns[0].parts[1].functionCall.id, 'call_1');

    // Turn 2 tool call carries signature captured from thought part, without fabricating functionCall.id
    const lastModelParts = allModelTurns[allModelTurns.length - 1].parts;
    assert.equal(lastModelParts[0].functionCall.name, 'list_dir');
    assert.equal(lastModelParts[0].thoughtSignature, 'SIG_FROM_THOUGHT_PART');
    assert.equal(Object.hasOwn(lastModelParts[0].functionCall, 'id'), false);

    const lastUserParts = step4Contents[step4Contents.length - 1].parts;
    assert.equal(lastUserParts[0].functionResponse.name, 'list_dir');
    assert.equal(Object.hasOwn(lastUserParts[0].functionResponse, 'id'), false);
  } finally {
    tmp.clean();
  }
});

function makeDirectWorkerFixture(t, {
  protocol = 'openai',
  model = 'gpt-6.2-sol',
  baseUrl = 'https://relay.example/v1',
  permission = 'read-only',
  completeAgentTurnFn,
  fetcher,
  appDataDir
} = {}) {
  const tmp = makeTempDir('agy-direct-fix-');
  t.after(() => tmp.clean());
  const dataDir = join(tmp.dir, 'data');
  const cwd = join(tmp.dir, 'ws');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: `prov_fix::${model}`,
    externalPermission: permission
  }), 'utf8');
  const providerStore = {
    list: () => [{ id: 'prov_fix', name: 'FixtureRelay', protocol, baseUrl, apiKey: 'sk-fix', models: [model] }],
    get: id => (id === 'prov_fix' ? providerStore.list()[0] : null),
    resolveModel: ref => {
      const [pid, resolvedModel] = ref.split('::');
      if (pid !== 'prov_fix') return { ok: false, code: 'provider-not-found', error: 'Not found' };
      return {
        ok: true,
        provider: { id: 'prov_fix', name: 'FixtureRelay', protocol },
        protocol,
        baseUrl,
        apiKey: 'sk-fix',
        model: resolvedModel
      };
    },
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };
  const service = createExternalAgentService({ dataDir, providerStore, completeAgentTurnFn, fetcher, appDataDir });
  const sessionPath = sid => join(dataDir, 'external-workers', 'sessions', `${sid}.json`);
  const readSession = sid => JSON.parse(readFileSync(sessionPath(sid), 'utf8'));
  return { dataDir, cwd, providerStore, service, sessionPath, readSession };
}

for (const [provider, baseUrl, header] of [
  ['OpenCode Go', 'https://opencode.ai/inference/go/openai/v1', 'x-opencode-session'],
  ['CommandCode', 'https://api.commandcode.ai/provider/v1', 'commandcode-session-id']
]) test(`${provider} Direct API workers reuse their session through tool calls and persisted resumes`, async t => {
  const sessionIds = [];
  const fetcher = async (_url, init) => {
    sessionIds.push(new Headers(init.headers).get(header));
    const message = sessionIds.length === 1
      ? { tool_calls: [{ id: 'list-1', type: 'function', function: { name: 'list_dir', arguments: '{"path":"."}' } }] }
      : { content: 'Done' };
    return Response.json({ choices: [{ message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }] });
  };
  const { cwd, dataDir, providerStore, service, readSession, sessionPath } = makeDirectWorkerFixture(t, {
    baseUrl, model: 'kimi-k3', fetcher
  });
  const worker = await service.runWorker({ prompt: 'List the workspace', cwd, enableProviderWebSearch: false });
  assert.equal(worker.ok, true, worker.error);
  assert.equal(worker.steps, 2);
  const saved = readSession(worker.sessionId);
  assert.match(saved.openCodeSessionId, /^ses_[a-f0-9]{32}$/);

  const coldService = createExternalAgentService({ dataDir, providerStore, fetcher });
  const resume = () => coldService.continueWorker({ sessionId: worker.sessionId, prompt: 'Continue', cwd, enableProviderWebSearch: false });
  const continued = await resume();
  assert.equal(continued.ok, true, continued.error);
  assert.deepEqual(sessionIds, Array(3).fill(saved.openCodeSessionId));

  const ask = await service.ask({ prompt: 'One-off question', enableProviderWebSearch: false });
  assert.equal(ask.ok, true, ask.error);
  assert.match(sessionIds[3], /^ses_[a-f0-9]{32}$/);
  assert.notEqual(sessionIds[3], saved.openCodeSessionId);

  const oldRecord = readSession(worker.sessionId);
  delete oldRecord.openCodeSessionId;
  writeFileSync(sessionPath(worker.sessionId), JSON.stringify(oldRecord));
  const fromOldRecord = await resume();
  assert.equal(fromOldRecord.ok, true, fromOldRecord.error);
  const upgraded = readSession(worker.sessionId);
  assert.match(upgraded.openCodeSessionId, /^ses_[a-f0-9]{32}$/);
  assert.equal(sessionIds[4], upgraded.openCodeSessionId);
  assert.notEqual(upgraded.openCodeSessionId, saved.openCodeSessionId);
});
test('Issue #325 attributes MCP workers using bounded full transcript recovery and retains ambiguous live workers', async t => {
  const tmp = makeTempDir('agy-full-transcript-');
  t.after(() => tmp.clean());
  let started, finish;
  let startedSignal;
  const { cwd, dataDir, service, readSession } = makeDirectWorkerFixture(t, {
    appDataDir: tmp.dir,
    completeAgentTurnFn: () => new Promise(resolve => { finish = resolve; started(); })
  });
  const a = 'conv-full-a', b = 'conv-full-b';
  writeActiveConversationContext(dataDir, {
    activeConversationId: a,
    runningConversationIds: [a, b],
    windows: [{ conversationId: a, cwd, focused: true }, { conversationId: b, cwd }]
  });
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const prompt = 'Inspect the shared workspace. '.repeat(500);
  const call = (text, name = 'external_worker_run') => ({ name, args: { prompt: text, cwd } });
  const wrapped = text => ({ name: 'call_mcp_tool', args: { ToolName: 'external_worker_run', Arguments: JSON.stringify({ prompt: text, cwd }) } });
  const created_at = new Date().toISOString();
  const planner = (tool_calls, step_index = 7) => ({ type: 'PLANNER_RESPONSE', step_index, created_at, tool_calls });
  const complete = planner([call('Another tool call', 'other_tool'), wrapped(prompt)]);
  const truncated = { ...planner([wrapped('')]), truncated_fields: ['tool_calls'] };
  const generic = { type: 'GENERIC', step_index: 8 };
  function write(id, name, entries, suffix = '') {
    const logs = join(tmp.dir, 'brain', id, '.system_generated', 'logs');
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, name), entries.map(row => JSON.stringify(row) + '\n').join('') + suffix);
  }
  write(a, 'transcript.jsonl', [planner([call('Different task')])]);
  write(b, 'transcript.jsonl', [truncated, generic]);
  const parent = options => resolveParentConversationId({ cwd, prompt, dataDir, appDataDir: tmp.dir, env: {}, ...options });
  assert.equal(parent(), '', 'missing full transcript');
  write(b, 'transcript_full.jsonl', [], JSON.stringify(complete).slice(0, -6));
  assert.equal(parent(), '', 'incomplete full transcript');
  write(b, 'transcript_full.jsonl', [complete], '{"type":"GENERIC"');
  assert.equal(parent(), b, 'complete matching record followed by an incomplete line');

  async function verifyRunningWorker(expected) {
    startedSignal = new Promise(resolve => { started = resolve; });
    const request = mcp.handleToolCall({ name: 'external_worker_run', arguments: { prompt, cwd } });
    try {
      await Promise.race([startedSignal, request.then(() => assert.fail('Worker finished before starting'))]);
      const getActive = (conversationId, includeUnscoped = false) => service.getWorkerStatus({ conversationId, includeUnscoped }).active;
      assert.equal(getActive(a).length, 0);
      assert.equal(getActive(b).length, expected ? 1 : 0);
      const live = getActive(b, true);
      assert.equal(live.length, 1);
      assert.equal(live[0].parentConversationId, expected);
      assert.equal(getActive(a, true).some(worker => worker.sessionId === live[0].sessionId), !expected);
    } finally {
      finish?.({ ok: true, text: 'Done' });
    }
    const result = JSON.parse((await request).content[0].text);
    assert.equal(result.ok, true, result.error);
    assert.equal(readSession(result.sessionId).parentConversationId, expected);
  }
  await verifyRunningWorker(b);

  const byTime = { ...planner([{ name: 'call_mcp_tool', args: { ToolName: 'external_worker_run', Arguments: '{"prompt":"[truncated' } }]), step_index: undefined };
  write(b, 'transcript.jsonl', [byTime]);
  assert.equal(parent(), b, 'nested arguments without a marker use unique timestamp and type');
  write(b, 'transcript_full.jsonl', [complete, { ...complete, step_index: 6 }]);
  assert.equal(parent(), '', 'nonunique timestamp');
  write(b, 'transcript_full.jsonl', [complete], ' '.repeat(512 * 1024));
  assert.equal(parent(), '', 'matching line lies outside the bounded tail');
  write(b, 'transcript_full.jsonl', [complete]);
  write(a, 'transcript.jsonl', [planner([wrapped(prompt)])]);
  assert.equal(parent(), '', 'identical in-flight prompts remain ambiguous');
  assert.equal(parent({ explicitId: b }), b, 'explicit IDs take precedence');
  await verifyRunningWorker(undefined);
});

test('MCP worker uses explicit or unambiguous workspace cwd and rejects unsafe omissions', async t => {
  let workerCalls = 0;
  const { cwd, dataDir, service, sessionPath, readSession } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      workerCalls += 1;
      return { ok: true, text: 'Done' };
    }
  });
  const ownerId = 'conv-workspace-owner';
  const otherId = 'conv-other-workspace';
  const childId = 'conv-owner-subagent';
  const otherCwd = join(cwd, 'other');
  mkdirSync(otherCwd);
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const call = async (args = {}, meta) => {
    const response = await mcp.handleToolCall({
      name: 'external_worker_run',
      arguments: { prompt: 'Inspect project', ...args },
      _meta: meta
    });
    return { isError: response.isError, payload: JSON.parse(response.content[0].text) };
  };
  const assertCwdRequired = async (args, meta) => {
    const callsBefore = workerCalls;
    const result = await call(args, meta);
    assert.equal(result.isError, true, JSON.stringify(result.payload));
    assert.equal(result.payload.code, 'cwd-required');
    assert.match(result.payload.error, /Pass an explicit cwd/);
    assert.equal(workerCalls, callsBefore);
  };

  await assertCwdRequired({ waitMs: 0 });
  await assertCwdRequired({ cwd: '   ', async: true });
  assert.equal(mcp.backgroundJobs.size, 0);

  const ownerWindow = { conversationId: ownerId, cwd };
  const otherWindow = { conversationId: otherId, cwd: otherCwd };
  writeActiveConversationContext(dataDir, {
    activeConversationId: otherId,
    runningConversationIds: [ownerId, otherId],
    windows: [ownerWindow, { ...otherWindow, cwd, focused: true }]
  });
  const ambiguous = (await call({ cwd })).payload;
  assert.equal(ambiguous.ok, true, ambiguous.error);
  assert.equal(ambiguous.parentConversationId, undefined);
  assert.equal(readSession(ambiguous.sessionId).parentConversationId, undefined);
  const attributed = (await call({ cwd, parentConversationId: ownerId })).payload;
  assert.equal(attributed.ok, true, attributed.error);
  assert.equal(attributed.parentConversationId, ownerId);
  assert.equal(readSession(attributed.sessionId).parentConversationId, ownerId);
  const strictStatus = service.getWorkerStatus({ conversationId: ownerId });
  assert.deepEqual(strictStatus.recent.map(w => w.sessionId), [attributed.sessionId]);
  const groupedStatus = service.getWorkerStatus({ conversationId: ownerId, includeUnscoped: true });
  assert.deepEqual(new Set(groupedStatus.recent.map(w => w.sessionId)), new Set([attributed.sessionId, ambiguous.sessionId]));

  const settingsPath = join(dataDir, 'settings.json');
  const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
  writeFileSync(settingsPath, JSON.stringify({ ...settings, externalPermission: 'full-access' }));
  assert.equal((await call({ cwd })).payload.effectivePermission, 'workspace-write');
  assert.equal((await call({ cwd, sessionId: attributed.sessionId, permission: 'full-access' })).payload.code, 'unsupported-permission');
  writeFileSync(settingsPath, JSON.stringify(settings));

  writeActiveConversationContext(dataDir, {
    activeConversationId: otherId,
    runningConversationIds: [childId],
    subagentParents: { [childId]: ownerId },
    windows: [ownerWindow, { ...otherWindow, focused: true }]
  });
  const inferred = (await call()).payload;
  assert.equal(inferred.ok, true, inferred.error);
  assert.equal(inferred.parentConversationId, ownerId);
  assert.equal(inferred.cwd, realpathSync(cwd));

  writeActiveConversationContext(dataDir, {
    activeConversationId: otherId,
    windows: [ownerWindow, otherWindow]
  });
  await assertCwdRequired();
  const fromMeta = (await call({ cwd: '' }, { conversationId: ownerId })).payload;
  assert.equal(fromMeta.ok, true, fromMeta.error);
  assert.equal(fromMeta.cwd, realpathSync(cwd));

  writeActiveConversationContext(dataDir, {
    subagentParents: { [childId]: ownerId },
    windows: [ownerWindow, { ...otherWindow, conversationId: childId }]
  });
  await assertCwdRequired({ parentConversationId: ownerId });

  for (const unusableCwd of ['.', join(cwd, 'missing'), resolve('skills')]) {
    writeActiveConversationContext(dataDir, { windows: [{ ...ownerWindow, cwd: unusableCwd }] });
    await assertCwdRequired({ parentConversationId: ownerId });
  }
  writeActiveConversationContext(dataDir, {
    updatedAt: Date.now() - 31 * 60_000,
    windows: [ownerWindow]
  });
  await assertCwdRequired({ parentConversationId: ownerId });

  const explicit = (await call({ cwd: resolve('skills') })).payload;
  assert.equal(explicit.ok, true, explicit.error);
  assert.equal(explicit.cwd, realpathSync(resolve('skills')));

  const sessionId = inferred.sessionId;
  writeActiveConversationContext(dataDir, { windows: [{ ...otherWindow, focused: true }] });
  const resumed = (await call({ sessionId })).payload;
  assert.equal(resumed.ok, true, resumed.error);
  assert.equal(resumed.cwd, realpathSync(cwd));

  const saved = readSession(sessionId);
  for (const legacyCwd of ['', resolve('.')]) {
    writeFileSync(sessionPath(sessionId), JSON.stringify({ ...saved, cwd: legacyCwd }));
    await assertCwdRequired({ sessionId });
  }
  const repaired = (await call({ sessionId, cwd })).payload;
  assert.equal(repaired.ok, true, repaired.error);
  assert.equal(repaired.cwd, realpathSync(cwd));
});

test('Direct-API worker passes full remaining timeout with idleTimeoutMs, retries transient 502/TIMEOUT errors, and repairs dangling toolCalls on abort', async t => {
  const seenRequests = [];
  let attemptCount = 0;
  const { cwd, dataDir, providerStore, service } = makeDirectWorkerFixture(t, {
    protocol: 'openai-responses',
    permission: 'workspace-exec',
    completeAgentTurnFn: async req => {
      seenRequests.push({
        timeoutMs: req.timeoutMs,
        firstByteTimeoutMs: req.firstByteTimeoutMs,
        idleTimeoutMs: req.idleTimeoutMs,
        stream: req.stream
      });
      attemptCount += 1;
      if (attemptCount === 1) {
        return { ok: false, code: 'http-error', status: 502, retryAfterMs: 5, error: 'HTTP 502: Bad Gateway' };
      }
      if (attemptCount === 2) {
        return { ok: false, code: 'TIMEOUT', retryAfterMs: 5, error: 'Request timed out after 120000ms of inactivity' };
      }
      req.onThinkingDelta?.('Analyzing ', 'Analyzing ');
      req.onDelta?.('Recovered ', 'Recovered ');
      return {
        ok: true,
        thinking: 'Analyzing carefully',
        text: 'Recovered cleanly after transient errors.',
        toolCalls: [],
        usage: { inputTokens: 100, outputTokens: 25, cachedInputTokens: 50 }
      };
    }
  });

  const res = await service.runWorker({
    prompt: 'Write large module',
    cwd,
    timeoutMs: 480_000
  });
  assert.equal(res.ok, true, res.error);
  assert.equal(attemptCount, 3);
  assert.equal(res.text, 'Recovered cleanly after transient errors.');
  assert.ok(seenRequests[0].timeoutMs > 400_000, `Expected full remaining timeout (>400s), got ${seenRequests[0].timeoutMs}`);
  assert.equal(seenRequests[0].firstByteTimeoutMs, 300_000);
  assert.equal(seenRequests[0].idleTimeoutMs, 180_000);
  assert.equal(seenRequests[0].stream, true);

  let badReqAttempts = 0;
  const badService = createExternalAgentService({
    dataDir,
    providerStore,
    completeAgentTurnFn: async () => {
      badReqAttempts += 1;
      return { ok: false, code: 'http-error', status: 400, error: 'HTTP 400: invalid schema' };
    }
  });
  const badRes = await badService.runWorker({ prompt: 'Trigger 400', cwd, timeoutMs: 300_000 });
  assert.equal(badRes.ok, false);
  assert.equal(badReqAttempts, 1);

  const abortCtrl = new AbortController();
  let abortCall = 0;
  const abortService = createExternalAgentService({
    dataDir,
    providerStore,
    completeAgentTurnFn: async () => {
      abortCall += 1;
      if (abortCall === 1) {
        setTimeout(() => abortCtrl.abort(new Error('Stop now')), 5);
        return {
          ok: true,
          text: '',
          toolCalls: [{ id: 'tc_abort_1', name: 'run_command', arguments: { command: process.execPath, args: ['-e', 'setTimeout(() => {}, 5000)'] } }]
        };
      }
      return { ok: true, text: 'Resumed safely without 400.' };
    }
  });
  const aborted = await abortService.runWorker({
    prompt: 'Run slow command',
    cwd,
    permission: 'workspace-exec',
    signal: abortCtrl.signal
  });
  assert.equal(aborted.ok, false);
  const diskRec = JSON.parse(readFileSync(join(dataDir, 'external-workers', 'sessions', `${aborted.sessionId}.json`), 'utf8'));
  const hasDangling = diskRec.messages.some((m, idx) =>
    m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0
    && diskRec.messages[idx + 1]?.role !== 'tool'
  );
  assert.equal(hasDangling, false, 'Aborted session must not retain dangling assistant.toolCalls');
});

test('continueWorker repairs each dangling tool call ID from a crashed session on disk', async t => {
  let history;
  const { cwd, service, sessionPath, readSession } = makeDirectWorkerFixture(t, {
    fetcher: async (_url, init) => {
      history = JSON.parse(init.body).messages.filter(msg => msg.role !== 'system');
      return Response.json({ choices: [{ message: { content: 'Continuation succeeded' } }] });
    }
  });
  const start = await service.runWorker({ prompt: 'Initial turn', cwd, enableProviderWebSearch: false });
  assert.equal(start.ok, true, start.error);
  const crashed = readSession(start.sessionId);
  const calls = (...ids) => ids.map(id => ({ id, name: 'read_file', arguments: { path: `${id}.txt` } }));
  const savedResult = JSON.stringify({ ok: true, content: 'preserved' });
  crashed.messages.push(
    { role: 'user', content: 'Partially executed' },
    { role: 'assistant', content: '', toolCalls: calls('one', 'two', 'three') },
    { role: 'tool', tool_call_id: 'two', name: 'read_file', content: savedResult },
    { role: 'user', content: 'Never executed' },
    { role: 'assistant', content: '', toolCalls: calls('four', 'five') },
    { role: 'user', content: 'Crashed immediately' },
    { role: 'assistant', content: '', toolCalls: calls('remove-this') }
  );
  crashed.status = 'running';
  writeFileSync(sessionPath(start.sessionId), JSON.stringify(crashed));

  const resumed = await service.continueWorker({ sessionId: start.sessionId, prompt: 'Resume', enableProviderWebSearch: false });
  assert.equal(resumed.ok, true, resumed.error);
  assert.equal(resumed.text, 'Continuation succeeded');
  const repairedIds = [];
  for (let i = 0; i < history.length; i++) {
    const msg = history[i];
    const toolCalls = msg.tool_calls;
    if (!toolCalls?.length) continue;
    const results = history.slice(i + 1, i + 1 + toolCalls.length);
    assert.deepEqual(results.map(m => [m.role, m.tool_call_id]), toolCalls.map(tc => ['tool', tc.id]));
    assert.notEqual(history[i + 1 + toolCalls.length]?.role, 'tool');
    for (const [j, tc] of toolCalls.entries()) {
      repairedIds.push(tc.id);
      assert.deepEqual(JSON.parse(results[j].content), tc.id === 'two'
        ? JSON.parse(savedResult)
        : { ok: false, error: 'Tool execution interrupted before completion' });
    }
  }
  assert.deepEqual(repairedIds, ['one', 'two', 'three', 'four', 'five']);
  assert.deepEqual(history.at(-1), { role: 'user', content: 'Resume' });
  assert.deepEqual(readSession(start.sessionId).messages.slice(0, crashed.messages.length), crashed.messages);
});

test('a cold continuation matches repeated tool call IDs one result at a time', async t => {
  const { cwd, dataDir, providerStore, service, sessionPath, readSession } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => ({ text: 'First turn completed' })
  });
  const initial = await service.runWorker({ prompt: 'Prepare history', cwd });
  assert.equal(initial.ok, true, initial.error);
  const crashed = readSession(initial.sessionId);
  const saved = { role: 'tool', tool_call_id: 'same-id', name: 'read_file', content: JSON.stringify({ ok: true, content: 'persisted' }) };
  const calls = [
    { id: 'same-id', name: 'read_file', arguments: { path: 'one.txt' } },
    { id: 'same-id', name: 'glob_files', arguments: { pattern: '*.txt' } }
  ];
  crashed.messages.push({ role: 'assistant', content: '', toolCalls: calls }, saved);
  crashed.status = 'running';
  writeFileSync(sessionPath(initial.sessionId), JSON.stringify(crashed));

  let history;
  const cold = createExternalAgentService({
    dataDir,
    providerStore,
    fetcher: async (_url, init) => {
      history = JSON.parse(init.body).messages;
      return Response.json({ choices: [{ message: { content: 'Recovered' } }] });
    }
  });
  const resumed = await cold.continueWorker({ sessionId: initial.sessionId, prompt: 'Continue', enableProviderWebSearch: false });
  assert.equal(resumed.ok, true, resumed.error);
  assert.equal(resumed.text, 'Recovered');
  const at = history.findIndex(message => message.tool_calls?.length === 2);
  assert.notEqual(at, -1);
  assert.deepEqual(history[at].tool_calls.map(call => [call.id, call.function.name]), [
    ['same-id', 'read_file'], ['same-id', 'glob_files']
  ]);
  const results = history.slice(at + 1, at + 3);
  assert.deepEqual(results.map(msg => [msg.role, msg.tool_call_id]), [['tool', 'same-id'], ['tool', 'same-id']]);
  assert.equal(results[0].content, saved.content);
  assert.deepEqual(JSON.parse(results[1].content), { ok: false, error: 'Tool execution interrupted before completion' });
  assert.equal(history[at + 3].role, 'user');
  assert.deepEqual(readSession(initial.sessionId).messages.slice(0, crashed.messages.length), crashed.messages);
});

test('malformed tool-call parse errors retry at most twice, then succeed or fail without unbounded retries', async t => {
  const malformed = 'the model returned a tool call that could not be parsed; retry the request or try a different model';
  const failure = { ok: false, code: 'provider-error', status: 400, error: malformed, retryAfterMs: 0 };

  let recoverCalls = 0;
  const recovered = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      recoverCalls += 1;
      if (recoverCalls < 3) return failure;
      return { ok: true, text: 'Recovered after a malformed tool call', thinking: '', toolCalls: [], usage: { inputTokens: 10, outputTokens: 4 } };
    }
  });
  const recoveredResult = await recovered.service.runWorker({ prompt: 'Retry a malformed tool call', cwd: recovered.cwd });
  assert.equal(recoverCalls, 3);
  assert.equal(recoveredResult.ok, true, recoveredResult.error);

  let failCalls = 0;
  const failed = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      failCalls += 1;
      return { ...failure, error: 'HTTP 400: Failed to call a function.' };
    }
  });
  const failedResult = await failed.service.runWorker({ prompt: 'Break on a malformed tool call', cwd: failed.cwd });
  assert.equal(failCalls, 3, 'Two retries plus the initial attempt, then a clean failure');
  assert.equal(failedResult.ok, false);
  assert.equal(failedResult.code, 'provider-error');
  assert.match(failedResult.error, /Failed to call a function/);

  // A request schema error is not a malformed model-generated call.
  let plainCalls = 0;
  const plain = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      plainCalls += 1;
      return { ok: false, code: 'http-error', status: 400, error: 'HTTP 400: Failed to parse tool definitions: invalid request schema', retryAfterMs: 0 };
    }
  });
  const plainResult = await plain.service.runWorker({ prompt: 'Fail fast on a schema 400', cwd: plain.cwd });
  assert.equal(plainCalls, 1);
  assert.equal(plainResult.ok, false);
});

test('worker uses at most three provider requests for malformed tool calls with web search enabled', async t => {
  const requests = [];
  const { cwd, service } = makeDirectWorkerFixture(t, {
    protocol: 'openai-responses',
    fetcher: async (_url, init) => {
      requests.push(JSON.parse(init.body));
      return Response.json({ error: { code: 'tool_use_failed', message: 'Failed to call a function' } }, {
        status: 400, headers: { 'retry-after': '0' }
      });
    }
  });
  const result = await service.runWorker({ prompt: 'Inspect the workspace', cwd, enableProviderWebSearch: true });
  assert.equal(result.ok, false);
  assert.match(result.error, /Failed to call a function/);
  assert.equal(requests.length, 3);
  assert.ok(requests[0].tools.some(tool => tool.type === 'web_search_preview'));
  assert.deepEqual(requests, Array(3).fill(requests[0]), 'A tool-call decode failure does not trigger the web search fallback');
});

test('a stream compatibility fallback is reused across malformed tool-call retries', async t => {
  const bodies = [];
  const { cwd, service } = makeDirectWorkerFixture(t, {
    model: 'provider-model',
    fetcher: async (_url, init) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      return Response.json(body.stream
        ? { error: { message: 'streaming is unsupported' } }
        : { error: { code: 'tool_use_failed', message: 'Malformed tool call' } },
      { status: 400, headers: { 'retry-after': '0' } });
    }
  });
  const result = await service.runWorker({ prompt: 'Inspect the workspace', cwd, enableProviderWebSearch: false });
  assert.equal(result.ok, false);
  assert.match(result.error, /Malformed tool call/);
  assert.deepEqual(bodies.map(body => body.stream === true), [true, false, false, false]);
});

test('a native Gemini malformed-call finish is retried before any tools run', async t => {
  let requests = 0;
  const { cwd, service } = makeDirectWorkerFixture(t, {
    protocol: 'gemini', model: 'gemini-2.5-flash',
    fetcher: async () => {
      requests++;
      const finishReason = requests === 1 ? 'MALFORMED_FUNCTION_CALL' : 'STOP';
      const payload = { candidates: [{ finishReason, content: { parts: requests === 1 ? [] : [{ text: 'Recovered' }] } }] };
      return requests === 1
        ? new Response(`data: ${JSON.stringify(payload)}\n\n`, { headers: { 'content-type': 'text/event-stream', 'retry-after': '0' } })
        : Response.json(payload);
    }
  });
  const result = await service.runWorker({ prompt: 'Inspect the workspace', cwd, enableProviderWebSearch: false });
  assert.equal(result.ok, true, result.error);
  assert.equal(requests, 2);
});

test('one-off text asks do not opt into malformed worker tool-call retries', async t => {
  let requests = 0;
  const { service } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      requests++;
      return { ok: false, code: 'http-error', status: 400, providerCode: 'tool_use_failed', error: 'Failed to call a function', retryAfterMs: 0 };
    }
  });
  const result = await service.ask({ prompt: 'Answer directly', enableProviderWebSearch: false });
  assert.equal(result.ok, false);
  assert.equal(requests, 1);
});

test('HTTP 529 retries and clears stale partial draft while HTTP 400 fails immediately without retry', async t => {
  let attempt529 = 0;
  const { cwd, service: svc529 } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async ({ onDelta, onThinkingDelta }) => {
      attempt529 += 1;
      if (attempt529 === 1) {
        onThinkingDelta?.('stale thought', 'stale thought');
        onDelta?.('stale draft', 'stale draft');
        return { ok: false, code: 'http-error', status: 529, retryAfterMs: 5, error: 'HTTP 529: overloaded' };
      }
      return {
        ok: true,
        text: 'Fresh final answer',
        thinking: '',
        toolCalls: [],
        serverToolCalls: [],
        usage: { inputTokens: 40, outputTokens: 12, cachedInputTokens: 0 }
      };
    }
  });

  const res529 = await svc529.runWorker({
    prompt: 'Retry 529 cleanly',
    cwd,
    permission: 'read-only',
    enableProviderWebSearch: false
  });
  assert.equal(res529.ok, true, res529.error);
  assert.equal(attempt529, 2);
  assert.equal(res529.text, 'Fresh final answer');
  const finalDetail = svc529.getSessionDetail({ sessionId: res529.sessionId }).session;
  assert.equal(finalDetail.turns[0].steps[0].text, 'Fresh final answer');
  assert.equal(finalDetail.turns[0].steps[0].thinking, '');

  let attempt400 = 0;
  const { cwd: cwd400, service: svc400 } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => {
      attempt400 += 1;
      return { ok: false, code: 'http-error', status: 400, error: 'HTTP 400: invalid schema' };
    }
  });
  const res400 = await svc400.runWorker({
    prompt: 'Fail fast on 400',
    cwd: cwd400,
    permission: 'read-only',
    enableProviderWebSearch: false
  });
  assert.equal(res400.ok, false);
  assert.equal(attempt400, 1, 'Permanent HTTP 400 must fail fast with zero retries');
});

for (const status of [429, 503]) {
  test(`HTTP ${status} with an excessive Retry-After fails immediately`, async t => {
    let requests = 0;
    const { cwd, service } = makeDirectWorkerFixture(t, {
      fetcher: async () => {
        requests++;
        return Response.json({ error: { message: 'Try again tomorrow' } }, {
          status,
          headers: { 'Retry-After': '86400' }
        });
      }
    });
    const result = await service.runWorker({
      prompt: 'Check rate limit response',
      cwd,
      enableProviderWebSearch: false,
      signal: AbortSignal.timeout(3000)
    });
    assert.equal(result.code, 'http-error', result.error);
    assert.match(result.error, /Try again tomorrow/);
    assert.equal(requests, 1);
  });
}

test('Direct worker actually retries a terminated response with UND_ERR_SOCKET', async t => {
  let calls = 0;
  const { service, cwd } = makeDirectWorkerFixture(t, {
    completeAgentTurnFn: async () => ++calls === 1
      ? { ok: false, code: 'request-failed', transportCode: 'UND_ERR_SOCKET', error: 'terminated', retryAfterMs: 0 }
      : { ok: true, text: 'Recovered after socket interruption' }
  });
  const result = await service.runWorker({ prompt: 'Retry transient socket failure', cwd });
  assert.equal(calls, 2);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, 'Recovered after socket interruption');
});

test('Issue #228: Direct-API subagents honor externalWorkerEffort across ask, runWorker, continueWorker, listWorkers, and persist reasoningEffort cleanly', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-ext-worker-effort-'));
  const cwd = join(dir, 'ws');
  mkdirSync(cwd, { recursive: true });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const providerStore = {
    list: () => [{ id: 'prov_ds', name: 'DeepSeek', protocol: 'openai', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-ds', models: ['deepseek-r1'] }],
    resolveModel: ref => ({
      ok: true,
      provider: { id: 'prov_ds', name: 'DeepSeek', protocol: 'openai' },
      protocol: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-ds',
      model: ref.split('::')[1]
    }),
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };

  // Legacy Codex-only externalCodexEffort does NOT leak onto a custom provider target
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true,
    externalWorkerTarget: 'prov_ds::deepseek-r1',
    externalPermission: 'read-only',
    externalCodexEffort: 'ultra'
  }));
  const noLeak = readExternalSubagentSettings(dir);
  assert.equal(noLeak.externalWorkerEffort, '');
  assert.equal(noLeak.externalCodexEffort, 'ultra');

  // Legacy Codex target inherits externalCodexEffort when externalWorkerEffort is absent
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true,
    externalWorkerTarget: 'codex::default',
    externalPermission: 'read-only',
    externalCodexEffort: 'high'
  }));
  assert.equal(readExternalSubagentSettings(dir).externalWorkerEffort, 'high');

  // Custom provider with externalWorkerEffort: 'high'
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true,
    externalWorkerTarget: 'prov_ds::deepseek-r1',
    externalPermission: 'read-only',
    externalWorkerEffort: 'high'
  }));

  const receivedCalls = [];
  const service = createExternalAgentService({
    dataDir: dir,
    providerStore,
    listCodexModelsFn: async () => ({ available: false, models: [], path: '', version: '', source: '', fromPath: false, hasCodexHome: false, defaultModel: '', defaultEffort: '' }),
    completeAgentTurnFn: async req => {
      receivedCalls.push(req);
      return { ok: true, text: `done:${req.reasoningEffort || 'default'}`, thinking: '', toolCalls: [], usage: { inputTokens: 10, outputTokens: 5 } };
    }
  });

  // listWorkers reports configured reasoningEffort for custom provider
  const listed = await service.listWorkers();
  assert.equal(listed.configured.backend, 'api');
  assert.equal(listed.configured.reasoningEffort, 'high');

  // ask forwards externalWorkerEffort and supports explicit override when externalAllowModelOverride is enabled
  const askDefault = await service.ask({ prompt: 'Quick check' });
  assert.equal(askDefault.ok, true, askDefault.error);
  assert.equal(askDefault.reasoningEffort, 'high');
  assert.equal(receivedCalls.at(-1).reasoningEffort, 'high');

  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true,
    externalWorkerTarget: 'prov_ds::deepseek-r1',
    externalAllowModelOverride: true,
    externalPermission: 'read-only',
    externalWorkerEffort: 'high'
  }));
  const askOverride = await service.ask({ prompt: 'No thinking', reasoningEffort: 'none' });
  assert.equal(askOverride.ok, true, askOverride.error);
  assert.equal(askOverride.reasoningEffort, 'none');
  assert.equal(receivedCalls.at(-1).reasoningEffort, 'none');

  // runWorker forwards externalWorkerEffort, persists it in session & status, and continueWorker preserves it
  const runRes = await service.runWorker({ prompt: 'Inspect files', cwd, permission: 'read-only' });
  assert.equal(runRes.ok, true, runRes.error);
  assert.equal(runRes.reasoningEffort, 'high');
  assert.equal(receivedCalls.at(-1).reasoningEffort, 'high');

  const detail = service.getSessionDetail({ sessionId: runRes.sessionId }).session;
  assert.equal(detail.reasoningEffort, 'high');

  const contRes = await service.continueWorker({ sessionId: runRes.sessionId, prompt: 'Follow up', cwd });
  assert.equal(contRes.ok, true, contRes.error);
  assert.equal(contRes.reasoningEffort, 'high');
  assert.equal(receivedCalls.at(-1).reasoningEffort, 'high');

  // Explicit invalid reasoningEffort fails cleanly
  const badRes = await service.runWorker({ prompt: 'Bad', cwd, reasoningEffort: 'high;rm' });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.code, 'invalid-reasoning-effort');

  // When externalWorkerEffort is '', reasoningEffort is NOT passed to completeAgentTurn
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true,
    externalWorkerTarget: 'prov_ds::deepseek-r1',
    externalPermission: 'read-only',
    externalWorkerEffort: ''
  }));
  const defaultRun = await service.runWorker({ prompt: 'Default effort run', cwd });
  assert.equal(defaultRun.ok, true, defaultRun.error);
  assert.equal(Object.hasOwn(receivedCalls.at(-1), 'reasoningEffort'), false);
  assert.equal(Object.hasOwn(defaultRun, 'reasoningEffort'), false);
});

test('Codex grants full access only with opt-in, rechecks the resume ceiling, and inherits externalCodexServiceTier, supports per-call overrides across ask/runWorker/continueWorker, persists in session, and rejects invalid values', async t => {
  const tmp = makeTempDir('agy-ext-service-tier-');
  t.after(tmp.clean);
  const dataDir = join(tmp.dir, 'data');
  const wsDir = join(tmp.dir, 'workspace');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(wsDir, { recursive: true });
  const settingsPath = join(dataDir, 'settings.json');
  const settings = {
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'codex::gpt-6.2-sol',
    externalPermission: 'workspace-write',
    externalCodexEffort: 'high',
    externalCodexServiceTier: 'priority'
  };
  writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');

  const recordedExecCalls = [];
  const serviceOptions = {
    dataDir,
    listCodexModelsFn: async () => ({
      available: true,
      path: '/usr/local/bin/codex',
      version: '0.173.0',
      source: 'codex-cli',
      fromPath: true,
      hasCodexHome: true,
      defaultModel: 'gpt-6.2-sol',
      defaultEffort: 'xhigh',
      defaultServiceTier: 'priority',
      defaultContextWindow: 250000,
      models: [{
        model: 'gpt-6.2-sol',
        displayName: 'GPT-6.2-Sol',
        description: '',
        isDefault: true,
        defaultReasoningEffort: 'low',
        supportedReasoningEfforts: [{ reasoningEffort: 'high', description: '' }],
        defaultServiceTier: '',
        supportedServiceTiers: [{ serviceTier: 'priority', name: 'Fast', description: '2x speed' }],
        contextWindow: 250000
      }]
    }),
    runCodexExecFn: async opts => {
      recordedExecCalls.push({
        model: opts.model,
        permission: opts.permission,
        reasoningEffort: opts.reasoningEffort,
        serviceTier: opts.serviceTier,
        sessionId: opts.sessionId || ''
      });
      return {
        threadId: opts.sessionId || 'thread_service_tier_1',
        resumeCommand: 'codex resume thread_service_tier_1',
        text: `tier=${opts.serviceTier || 'none'}`,
        steps: [],
        touchedFiles: [],
        usage: { inputTokens: 100, cachedInputTokens: 50, outputTokens: 20, totalTokens: 120 },
        speedTps: 60
      };
    }
  };
  const service = createExternalAgentService(serviceOptions);

  const listed = await service.listWorkers();
  assert.equal(listed.configured.serviceTier, 'priority');

  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const runThroughMcp = async args => {
    const response = await mcp.handleToolCall({
      name: 'external_worker_run',
      arguments: { prompt: 'Check worker permission', cwd: wsDir, ...args }
    });
    return JSON.parse(response.content[0].text);
  };
  assert.equal((await runThroughMcp({ permission: 'full-access' })).permissionClamped, true);
  settings.externalPermission = 'full-access';
  writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');
  assert.equal((await runThroughMcp({})).effectivePermission, 'workspace-write');
  assert.equal(recordedExecCalls.at(-1).permission, 'workspace-write');
  const full = await runThroughMcp({ permission: 'full-access' });
  assert.equal(full.effectivePermission, 'full-access');
  assert.equal(full.permissionClamped, false);
  assert.equal(recordedExecCalls.at(-1).permission, 'full-access');
  const fullResume = await service.continueWorker({ sessionId: full.sessionId, prompt: 'Continue' });
  assert.equal(fullResume.effectivePermission, 'full-access');
  assert.equal(recordedExecCalls.at(-1).sessionId, 'thread_service_tier_1');
  const readOnly = await runThroughMcp({ permission: 'read-only' });
  const settingsBeforeOverride = readFileSync(settingsPath, 'utf8');
  for (const permission of ['workspace-write', 'workspace-exec', 'full-access', 'read-only']) {
    const continued = await service.continueWorker({ sessionId: readOnly.sessionId, prompt: 'Use follow-up permission', permission });
    assert.equal(continued.effectivePermission, permission);
    assert.equal(continued.permissionClamped, false);
    assert.equal(recordedExecCalls.at(-1).permission, permission);
    assert.equal(service.getSessionDetail({ sessionId: readOnly.sessionId }).session.permission, permission);
    assert.equal(service.getWorkerStatus({ sessionId: readOnly.sessionId }).recent[0].permission, permission);
  }
  for (const permission of ['unrestricted', ['full-access']]) {
    const callsBefore = recordedExecCalls.length;
    const invalid = await service.continueWorker({ sessionId: readOnly.sessionId, prompt: 'Reject invalid permission', permission });
    assert.equal(invalid.code, 'invalid-permission');
    assert.equal(recordedExecCalls.length, callsBefore);
  }
  assert.equal(readFileSync(settingsPath, 'utf8'), settingsBeforeOverride);
  writeFileSync(settingsPath, JSON.stringify({ ...settings, externalAllowModelOverride: true }), 'utf8');
  assert.equal((await runThroughMcp({ target: 'provider1::gpt-test', permission: 'full-access' })).code, 'unsupported-permission');
  writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');
  assert.ok(!getWorkspaceToolDefinitions('full-access').some(tool => tool.name === 'run_command'));

  for (const ceiling of ['workspace-write', 'read-only']) {
    const session = await runThroughMcp({ permission: 'full-access' });
    settings.externalPermission = ceiling;
    writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');
    for (const permission of [undefined, 'full-access']) {
      const resumed = await service.continueWorker({ sessionId: session.sessionId, prompt: 'Continue under lower ceiling', permission });
      assert.equal(resumed.effectivePermission, ceiling);
      assert.equal(resumed.permissionClamped, true);
      assert.equal(recordedExecCalls.at(-1).permission, ceiling);
      assert.equal(service.getSessionDetail({ sessionId: session.sessionId }).session.permission, ceiling);
    }
    settings.externalPermission = 'full-access';
    writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');
  }

  // 1. ask inherits settings.externalCodexServiceTier
  const askDefault = await service.ask({ prompt: 'Quick check' });
  assert.equal(askDefault.ok, true);
  assert.equal(askDefault.serviceTier, 'priority');
  assert.equal(recordedExecCalls.at(-1).permission, 'read-only');
  assert.equal(recordedExecCalls.at(-1).serviceTier, 'priority');

  // 2. ask supports per-call override
  const askOverride = await service.ask({ prompt: 'Fast check', serviceTier: ' ultrafast ' });
  assert.equal(askOverride.ok, true);
  assert.equal(askOverride.serviceTier, 'ultrafast');
  assert.equal(recordedExecCalls.at(-1).serviceTier, 'ultrafast');

  // 3. runWorker inherits setting and persists serviceTier on session
  const run1 = await service.runWorker({ prompt: 'Do work', cwd: wsDir, role: 'Codex Tier Worker' });
  assert.equal(run1.ok, true);
  assert.equal(run1.serviceTier, 'priority');
  assert.equal(recordedExecCalls.at(-1).serviceTier, 'priority');
  const detail1 = service.getSessionDetail({ sessionId: run1.sessionId });
  assert.equal(detail1.session.serviceTier, 'priority');

  // 4. continueWorker reuses session serviceTier and supports override
  const run2 = await service.continueWorker({ sessionId: run1.sessionId, prompt: 'Continue', cwd: wsDir });
  assert.equal(run2.ok, true);
  assert.equal(run2.serviceTier, 'priority');
  assert.equal(recordedExecCalls.at(-1).serviceTier, 'priority');

  const run3 = await service.continueWorker({ sessionId: run1.sessionId, prompt: 'Override', cwd: wsDir, serviceTier: 'default' });
  assert.equal(run3.ok, true);
  assert.equal(run3.serviceTier, 'default');
  assert.equal(recordedExecCalls.at(-1).serviceTier, 'default');

  for (const [name, args] of [
    ['external_ask', { prompt: 'MCP override', serviceTier: 'flex' }],
    ['external_worker_run', { prompt: 'MCP resume override', serviceTier: 'flex', cwd: wsDir, sessionId: run1.sessionId }]
  ]) {
    const result = await mcp.handleToolCall({ name, arguments: args });
    assert.equal(result.isError, false);
    assert.equal(JSON.parse(result.content[0].text).serviceTier, 'flex');
    assert.equal(recordedExecCalls.at(-1).serviceTier, 'flex');
  }
  const beforeInvalidCalls = recordedExecCalls.length;
  for (const serviceTier of ['fast;rm', 'fast tier', 'fast\n', '\t', 42, {}]) {
    const args = { prompt: 'Bad', cwd: wsDir, serviceTier };
    for (const result of [
      await service.ask(args),
      await service.runWorker(args),
      await service.continueWorker({ ...args, sessionId: run1.sessionId })
    ]) {
      assert.equal(result.ok, false);
      assert.equal(result.code, 'invalid-service-tier');
    }
    await assert.rejects(runCodexWorker({
      ...serviceOptions,
      ...args,
      target: settings.externalWorkerTarget
    }), { code: 'invalid-service-tier' });
    for (const [name, toolArgs] of [
      ['external_ask', args],
      ['external_worker_run', { ...args, async: true }],
      ['external_worker_run', { ...args, async: true, sessionId: run1.sessionId }]
    ]) {
      const result = await mcp.handleToolCall({ name, arguments: toolArgs });
      assert.equal(result.isError, true);
      assert.equal(JSON.parse(result.content[0].text).code, 'invalid-service-tier');
    }
  }
  assert.equal(recordedExecCalls.length, beforeInvalidCalls);

  const sessionPath = join(dataDir, 'external-workers', 'sessions', run1.sessionId + '.json');
  const savedSession = JSON.parse(readFileSync(sessionPath, 'utf8'));
  for (const corruptedTier of ['fast\n', 42, {}]) {
    writeFileSync(sessionPath, JSON.stringify({ ...savedSession, serviceTier: corruptedTier }), 'utf8');
    assert.equal(service.getSessionDetail({ sessionId: run1.sessionId }).session.serviceTier, undefined);

    const fallback = await service.continueWorker({ sessionId: run1.sessionId, prompt: 'Resume from disk', cwd: wsDir });
    assert.equal(fallback.ok, true);
    assert.equal(fallback.serviceTier, 'priority');
    assert.equal(recordedExecCalls.at(-1).serviceTier, 'priority');
    assert.equal(recordedExecCalls.at(-1).sessionId, savedSession.codexThreadId);

    writeFileSync(settingsPath, JSON.stringify({ ...settings, externalCodexServiceTier: corruptedTier }), 'utf8');
    writeFileSync(sessionPath, JSON.stringify({ ...savedSession, serviceTier: corruptedTier }), 'utf8');
    assert.equal(readExternalSubagentSettings(dataDir).externalCodexServiceTier, '');
    const followConfig = await service.continueWorker({ sessionId: run1.sessionId, prompt: 'Follow config', cwd: wsDir });
    assert.equal(followConfig.ok, true);
    assert.equal(recordedExecCalls.at(-1).serviceTier, '');
    assert.equal(JSON.parse(readFileSync(sessionPath, 'utf8')).serviceTier, '');
    writeFileSync(settingsPath, JSON.stringify(settings), 'utf8');
  }
});


test('direct API workers calibrate saved Gemini 4 Hydrogen none before sending requests', async t => {
  const { dir } = makeTempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = 'hydrogen::gemini-hydrogen';
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true, externalWorkerTarget: target, externalWorkerEffort: 'none'
  }));
  const bodies = [];
  const service = createExternalAgentService({
    dataDir: dir,
    providerStore: {
      list: () => [],
      resolveModel: () => ({ ok: true, protocol: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-hydrogen', apiKey: 'test-key' })
    },
    fetcher: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Done' }] }, finishReason: 'STOP' }] }));
    }
  });
  const legacy = await service.ask({ prompt: 'Check Hydrogen', enableProviderWebSearch: false });
  assert.equal(legacy.ok, true, legacy.error);
  assert.equal(legacy.reasoningEffort, undefined);
  assert.equal(bodies[0].generationConfig?.thinkingConfig, undefined);
  const worker = await service.runWorker({ prompt: 'Check Hydrogen', cwd: dir, enableProviderWebSearch: false });
  assert.equal(worker.ok, true, worker.error);
  assert.equal(worker.reasoningEffort, undefined);
  assert.equal(bodies[1].generationConfig?.thinkingConfig, undefined);
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    externalSubagents: true, externalWorkerTarget: target, externalWorkerEffort: 'none', externalAllowModelOverride: true
  }));
  const explicit = await service.ask({ prompt: 'Check Hydrogen', reasoningEffort: 'xhigh', enableProviderWebSearch: false });
  assert.equal(explicit.ok, true, explicit.error);
  assert.deepEqual(bodies[2].generationConfig.thinkingConfig, { thinkingLevel: 'XHIGH' });
});

test('direct API workers compute speedTps from SSE decode span rather than TTFT wall time and null out coalesced single-chunk streams', async t => {
  const { dir } = makeTempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_sse::gpt-test'
  }));
  writeFileSync(join(dir, 'ai-providers.json'), JSON.stringify({
    providers: [{
      id: 'prov_sse',
      name: 'SSE Fixture',
      protocol: 'openai',
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      models: ['gpt-test']
    }]
  }));

  let callIndex = 0;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const service = createExternalAgentService({
    dataDir: dir,
    fetcher: async () => {
      callIndex += 1;
      const encoder = new TextEncoder();
      if (callIndex === 1) {
        // Simulate TTFT delay before first token, then ~60ms streaming decode span across chunks
        const stream = new ReadableStream({
          async start(controller) {
            await sleep(80);
            controller.enqueue(encoder.encode('data: {"id":"chat_1","choices":[{"delta":{"content":"Hello "}}]}\n\n'));
            await sleep(60);
            controller.enqueue(encoder.encode(
              'data: {"id":"chat_1","choices":[{"delta":{"content":"world"},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":60}}\n\ndata: [DONE]\n\n'
            ));
            controller.close();
          }
        });
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      // Coalesced single-chunk SSE stream: no measurable decode span -> speedTps must be null (not fabricated from wall time)
      const coalesced = [
        'data: {"id":"chat_2","choices":[{"delta":{"content":"Coalesced"},"finish_reason":"stop"}],"usage":{"prompt_tokens":120,"completion_tokens":40}}\n\n',
        'data: [DONE]\n\n'
      ].join('');
      return new Response(coalesced, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
  });

  const streamed = await service.runWorker({ prompt: 'Stream tokens', cwd: dir, enableProviderWebSearch: false });
  assert.equal(streamed.ok, true, streamed.error);
  assert.ok(typeof streamed.speedTps === 'number' && streamed.speedTps > 500, `expected decode-span speedTps excluding 80ms TTFT, got ${streamed.speedTps}`);

  const resumed = await service.continueWorker({ sessionId: streamed.sessionId, prompt: 'Coalesced follow-up', cwd: dir, enableProviderWebSearch: false });
  assert.equal(resumed.ok, true, resumed.error);
  assert.equal(resumed.speedTps, null);
});

test('Issue #435: edit_file handles pure CRLF, pure LF, and mixed CRLF/LF line endings deterministically without ReDoS', async () => {
  const tmp = makeTempDir('agy-edit-eol-');
  try {
    const ws = tmp.dir;

    // 1. Pure CRLF file edited with multi-line LF target/replacement preserves pure CRLF
    const crlfMulti = join(ws, 'crlf-multi.txt');
    writeFileSync(crlfMulti, 'const a = 1;\r\nconst b = 2;\r\nconst c = 3;\r\n', 'utf8');
    const touched1 = new Map();
    const res1 = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'crlf-multi.txt',
        target: 'const a = 1;\nconst b = 2;',
        replacement: 'const a = 10;\nconst b = 20;\nconst b2 = 25;'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: touched1
    });
    assert.equal(res1.ok, true, res1.error);
    assert.equal(res1.replacements, 1);
    assert.equal(res1.addedLines, 3);
    assert.equal(res1.removedLines, 2);
    assert.equal(
      readFileSync(crlfMulti, 'utf8'),
      'const a = 10;\r\nconst b = 20;\r\nconst b2 = 25;\r\nconst c = 3;\r\n'
    );

    // Leading LF in target on pure CRLF must NOT split preceding \r\n or leave orphan \r
    const res1b = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'crlf-multi.txt',
        target: '\nconst c = 3;',
        replacement: '\nconst c = 30;'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: touched1
    });
    assert.equal(res1b.ok, true, res1b.error);
    assert.equal(
      readFileSync(crlfMulti, 'utf8'),
      'const a = 10;\r\nconst b = 20;\r\nconst b2 = 25;\r\nconst c = 30;\r\n'
    );

    // 2. Pure CRLF file single-line exact match inserting multi-line LF normalizes replacement to CRLF
    const crlfSingle = join(ws, 'crlf-single.txt');
    writeFileSync(crlfSingle, 'header\r\nplaceholder\r\nfooter\r\n', 'utf8');
    const res2 = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'crlf-single.txt',
        target: 'placeholder',
        replacement: 'lineA\nlineB\nlineC'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(res2.ok, true, res2.error);
    assert.equal(
      readFileSync(crlfSingle, 'utf8'),
      'header\r\nlineA\r\nlineB\r\nlineC\r\nfooter\r\n'
    );

    // Explicit CRLF target + LF replacement is preserved as caller-intended
    const res2b = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'crlf-single.txt',
        target: 'header\r\nlineA',
        replacement: 'header\nlineA'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(res2b.ok, true, res2b.error);
    assert.equal(
      readFileSync(crlfSingle, 'utf8'),
      'header\nlineA\r\nlineB\r\nlineC\r\nfooter\r\n'
    );

    // 3. Pure LF file edited with CRLF target/replacement normalizes to pure LF
    const lfFile = join(ws, 'pure-lf.txt');
    writeFileSync(lfFile, 'alpha\nbeta\ngamma\n', 'utf8');
    const res3 = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'pure-lf.txt',
        target: 'alpha\r\nbeta',
        replacement: 'ALPHA\r\nBETA\r\nDELTA'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(res3.ok, true, res3.error);
    assert.equal(readFileSync(lfFile, 'utf8'), 'ALPHA\nBETA\nDELTA\ngamma\n');

    // 4. Mixed CRLF/LF file: ambiguous rejection, replaceAll per-span EOL preservation, literal $&, and boundary offsets
    const mixedFile = join(ws, 'mixed.txt');
    const mixedInitial = 'block\r\nend\r\nmiddle\nblock\nend\n';
    writeFileSync(mixedFile, mixedInitial, 'utf8');

    const ambig = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'mixed.txt',
        target: 'block\r\nend\n',
        replacement: 'item $& 1\nitem 2\n'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(ambig.ok, false);
    assert.equal(ambig.error, 'Target text matched 2 locations; provide more context or set replaceAll=true');
    assert.equal(readFileSync(mixedFile, 'utf8'), mixedInitial);

    const mixedReplaceAll = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'mixed.txt',
        target: 'block\r\nend\n',
        replacement: 'item $& 1\nitem 2\n',
        replaceAll: true
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(mixedReplaceAll.ok, true, mixedReplaceAll.error);
    assert.equal(mixedReplaceAll.replacements, 2);
    assert.equal(
      readFileSync(mixedFile, 'utf8'),
      'item $& 1\r\nitem 2\r\nmiddle\nitem $& 1\nitem 2\n'
    );

    // Mixed file boundary offsets: must not swallow trailing \r of following CRLF, and must include leading \r of matched CRLF
    const boundaryFile = join(ws, 'mixed-boundary.txt');
    writeFileSync(boundaryFile, 'ab\r\nc\nde\r\n', 'utf8');
    const boundaryTail = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'mixed-boundary.txt',
        target: 'c\nde',
        replacement: 'C\nDE'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(boundaryTail.ok, true, boundaryTail.error);
    assert.equal(readFileSync(boundaryFile, 'utf8'), 'ab\r\nC\nDE\r\n');

    writeFileSync(boundaryFile, 'ab\r\nc\nde\r\n', 'utf8');
    const boundaryLead = await executeWorkspaceTool({
      name: 'edit_file',
      args: {
        path: 'mixed-boundary.txt',
        target: '\nc\nd',
        replacement: '\nC\nD'
      },
      workspaceRoot: ws,
      permission: 'workspace-write',
      touchedFiles: new Map()
    });
    assert.equal(boundaryLead.ok, true, boundaryLead.error);
    assert.equal(readFileSync(boundaryFile, 'utf8'), 'ab\r\nC\r\nDe\r\n');

    // Non-matching target still returns standard error across all EOL modes
    for (const file of ['crlf-multi.txt', 'pure-lf.txt', 'mixed.txt']) {
      const miss = await executeWorkspaceTool({
        name: 'edit_file',
        args: { path: file, target: 'missing\nlines', replacement: 'nope' },
        workspaceRoot: ws,
        permission: 'workspace-write',
        touchedFiles: new Map()
      });
      assert.equal(miss.ok, false);
      assert.equal(miss.error, 'Target text was not found in file');
    }
  } finally {
    tmp.clean();
  }
});

test('Issue #422: externalAllowModelOverride locks configured target and effort by default and permits overrides only when opted in or unset', async t => {
  const tmp = makeTempDir('agy-ext-lock-422-');
  t.after(tmp.clean);
  const dataDir = join(tmp.dir, 'data');
  const ws = join(tmp.dir, 'ws');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(ws, { recursive: true });
  const settingsPath = join(dataDir, 'settings.json');

  const apiCalls = [];
  const codexCalls = [];
  const claudeCalls = [];

  const providerStore = {
    list: () => [
      { id: 'prov_a', name: 'Provider A', protocol: 'openai', baseUrl: 'https://a.example/v1', apiKey: 'sk-a', models: ['model-a'] },
      { id: 'prov_b', name: 'Provider B', protocol: 'openai', baseUrl: 'https://b.example/v1', apiKey: 'sk-b', models: ['model-b'] }
    ],
    resolveModel: ref => {
      const [providerId, model] = String(ref || '').split('::');
      return {
        ok: true,
        provider: { id: providerId, name: providerId === 'prov_a' ? 'Provider A' : 'Provider B', protocol: 'openai' },
        protocol: 'openai',
        baseUrl: `https://${providerId}.example/v1`,
        apiKey: 'sk-test',
        model
      };
    },
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };

  const service = createExternalAgentService({
    dataDir,
    providerStore,
    listCodexModelsFn: async () => ({
      available: true,
      path: '/usr/local/bin/codex',
      version: '0.175.0',
      source: 'codex-cli',
      fromPath: true,
      hasCodexHome: true,
      defaultModel: 'codex-default-model',
      defaultEffort: 'medium',
      models: []
    }),
    runCodexExecFn: async opts => {
      codexCalls.push(opts);
      return {
        ok: true,
        threadId: opts.sessionId || 'thr_lock_1',
        resumeCommand: 'codex resume thr_lock_1',
        text: `codex:${opts.model || 'default'}:${opts.reasoningEffort || 'none'}`,
        steps: [],
        touchedFiles: [],
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        durationMs: 20
      };
    },
    listClaudeModelsFn: async () => ({
      available: true,
      path: '/usr/local/bin/claude',
      version: '2.1.336',
      source: 'claude-cli',
      fromPath: true,
      capabilities: { permissionPromptsNone: true },
      defaultModel: 'sonnet',
      defaultEffort: 'medium',
      models: [{ model: 'sonnet', isDefault: true, supportedReasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] }]
    }),
    runClaudeExecFn: async opts => {
      claudeCalls.push(opts);
      return {
        text: `claude:${opts.model || 'default'}:${opts.reasoningEffort || 'none'}`,
        model: opts.model || 'sonnet',
        claudeSessionId: opts.sessionId || 'claude_lock_1',
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        durationMs: 20
      };
    },
    completeAgentTurnFn: async opts => {
      apiCalls.push(opts);
      return {
        ok: true,
        text: `api:${opts.model}:${opts.reasoningEffort || 'default'}`,
        thinking: '',
        toolCalls: [],
        usage: { inputTokens: 10, outputTokens: 5 }
      };
    }
  });

  // 1. Direct-API target + effort configured with default externalAllowModelOverride: false
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_a::model-a',
    externalWorkerEffort: 'high',
    externalPermission: 'read-only'
  }), 'utf8');

  assert.equal(readExternalSubagentSettings(dataDir).externalAllowModelOverride, false);
  const listedLocked = await service.listWorkers();
  assert.equal(listedLocked.settings.externalAllowModelOverride, false);
  assert.equal(listedLocked.configured.allowModelOverride, false);
  assert.ok(service.allocateSessionId('codex::other-model').startsWith('ext_'));

  const lockedAsk = await service.ask({
    target: 'prov_b::model-b',
    reasoningEffort: 'low',
    prompt: 'Try overriding target and effort'
  });
  assert.equal(lockedAsk.ok, true, lockedAsk.error);
  assert.equal(lockedAsk.target, 'prov_a::model-a');
  assert.equal(lockedAsk.model, 'model-a');
  assert.equal(lockedAsk.reasoningEffort, 'high');
  assert.equal(lockedAsk.targetLocked, true);
  assert.equal(lockedAsk.requestedTarget, 'prov_b::model-b');
  assert.equal(lockedAsk.effortLocked, true);
  assert.equal(lockedAsk.requestedReasoningEffort, 'low');
  assert.equal(apiCalls.at(-1).model, 'model-a');
  assert.equal(apiCalls.at(-1).reasoningEffort, 'high');

  // Matching configured target and effort does NOT flag targetLocked or effortLocked
  const matchingAsk = await service.ask({
    target: 'prov_a::model-a',
    reasoningEffort: 'high',
    prompt: 'Same as settings'
  });
  assert.equal(matchingAsk.ok, true, matchingAsk.error);
  assert.equal(matchingAsk.targetLocked, undefined);
  assert.equal(matchingAsk.effortLocked, undefined);

  // runWorker locks both target and effort, and continueWorker locks effort
  const lockedRun = await service.runWorker({
    target: 'codex::other-model',
    reasoningEffort: 'low',
    prompt: 'Worker locked test',
    cwd: ws
  });
  assert.equal(lockedRun.ok, true, lockedRun.error);
  assert.equal(lockedRun.backend, 'api');
  assert.equal(lockedRun.target, 'prov_a::model-a');
  assert.equal(lockedRun.reasoningEffort, 'high');
  assert.equal(lockedRun.targetLocked, true);
  assert.equal(lockedRun.requestedTarget, 'codex::other-model');
  assert.equal(lockedRun.effortLocked, true);
  assert.equal(lockedRun.requestedReasoningEffort, 'low');

  const lockedContinue = await service.continueWorker({
    sessionId: lockedRun.sessionId,
    reasoningEffort: 'none',
    prompt: 'Follow up with different effort',
    cwd: ws
  });
  assert.equal(lockedContinue.ok, true, lockedContinue.error);
  assert.equal(lockedContinue.reasoningEffort, 'high');
  assert.equal(lockedContinue.effortLocked, true);
  assert.equal(lockedContinue.requestedReasoningEffort, 'none');
  assert.equal(lockedContinue.targetLocked, undefined);
  assert.equal(apiCalls.at(-1).reasoningEffort, 'high');

  // 2. Codex configured target + effort lock across ask, runWorker, continueWorker
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'codex::default',
    externalCodexEffort: 'xhigh',
    externalPermission: 'read-only'
  }), 'utf8');
  assert.ok(service.allocateSessionId('prov_b::model-b').startsWith('codex_'));

  const lockedCodexAsk = await service.ask({
    target: 'codex::other-slug',
    reasoningEffort: 'low',
    prompt: 'Locked codex ask'
  });
  assert.equal(lockedCodexAsk.ok, true, lockedCodexAsk.error);
  assert.equal(lockedCodexAsk.target, 'codex::default');
  assert.equal(lockedCodexAsk.reasoningEffort, 'xhigh');
  assert.equal(lockedCodexAsk.targetLocked, true);
  assert.equal(lockedCodexAsk.requestedTarget, 'codex::other-slug');
  assert.equal(lockedCodexAsk.effortLocked, true);
  assert.equal(codexCalls.at(-1).model, '');
  assert.equal(codexCalls.at(-1).reasoningEffort, 'xhigh');

  const lockedCodexRun = await service.runWorker({
    target: 'prov_a::model-a',
    reasoningEffort: 'low',
    prompt: 'Locked codex run',
    cwd: ws
  });
  assert.equal(lockedCodexRun.ok, true, lockedCodexRun.error);
  assert.equal(lockedCodexRun.backend, 'codex');
  assert.equal(lockedCodexRun.target, 'codex::default');
  assert.equal(lockedCodexRun.reasoningEffort, 'xhigh');
  assert.equal(lockedCodexRun.targetLocked, true);
  assert.equal(lockedCodexRun.effortLocked, true);

  // 3. Claude configured target + effort locks cleanly even if caller passed a Codex-only effort ('ultra')
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'claude::sonnet',
    externalClaudeEffort: 'high',
    externalPermission: 'read-only'
  }), 'utf8');

  const lockedClaudeAsk = await service.ask({
    target: 'codex::other-slug',
    reasoningEffort: 'ultra',
    prompt: 'Locked claude ask'
  });
  assert.equal(lockedClaudeAsk.ok, true, lockedClaudeAsk.error);
  assert.equal(lockedClaudeAsk.backend, 'claude');
  assert.equal(lockedClaudeAsk.target, 'claude::sonnet');
  assert.equal(lockedClaudeAsk.reasoningEffort, 'high');
  assert.equal(lockedClaudeAsk.targetLocked, true);
  assert.equal(lockedClaudeAsk.effortLocked, true);
  assert.equal(claudeCalls.at(-1).model, 'sonnet');
  assert.equal(claudeCalls.at(-1).reasoningEffort, 'high');

  // 4. Opt-in externalAllowModelOverride: true allows explicit target & effort overrides
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_a::model-a',
    externalWorkerEffort: 'high',
    externalAllowModelOverride: true,
    externalPermission: 'read-only'
  }), 'utf8');

  const listedUnlocked = await service.listWorkers();
  assert.equal(listedUnlocked.settings.externalAllowModelOverride, true);
  assert.equal(listedUnlocked.configured.allowModelOverride, true);
  assert.ok(service.allocateSessionId('codex::other-model').startsWith('codex_'));

  const unlockedAsk = await service.ask({
    target: 'prov_b::model-b',
    reasoningEffort: 'low',
    prompt: 'Override allowed'
  });
  assert.equal(unlockedAsk.ok, true, unlockedAsk.error);
  assert.equal(unlockedAsk.target, 'prov_b::model-b');
  assert.equal(unlockedAsk.reasoningEffort, 'low');
  assert.equal(unlockedAsk.targetLocked, undefined);
  assert.equal(unlockedAsk.effortLocked, undefined);

  const unlockedRun = await service.runWorker({
    target: 'codex::custom-slug',
    reasoningEffort: 'medium',
    prompt: 'Override worker',
    cwd: ws
  });
  assert.equal(unlockedRun.ok, true, unlockedRun.error);
  assert.equal(unlockedRun.backend, 'codex');
  assert.equal(unlockedRun.target, 'codex::custom-slug');
  assert.equal(unlockedRun.reasoningEffort, 'medium');
  assert.equal(unlockedRun.targetLocked, undefined);
  assert.equal(unlockedRun.effortLocked, undefined);

  // 5. When externalWorkerTarget / externalWorkerEffort are unset (Auto), explicit values still work even when externalAllowModelOverride is false
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: '',
    externalWorkerEffort: '',
    externalAllowModelOverride: false,
    externalPermission: 'read-only'
  }), 'utf8');

  const autoAsk = await service.ask({
    target: 'prov_b::model-b',
    reasoningEffort: 'medium',
    prompt: 'Auto target and effort'
  });
  assert.equal(autoAsk.ok, true, autoAsk.error);
  assert.equal(autoAsk.target, 'prov_b::model-b');
  assert.equal(autoAsk.reasoningEffort, 'medium');
  assert.equal(autoAsk.targetLocked, undefined);
  assert.equal(autoAsk.effortLocked, undefined);

  // Target configured but effort unset: target is locked while effort override is respected
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_a::model-a',
    externalWorkerEffort: '',
    externalAllowModelOverride: false,
    externalPermission: 'read-only'
  }), 'utf8');

  const partialLock = await service.ask({
    target: 'prov_b::model-b',
    reasoningEffort: 'low',
    prompt: 'Target locked, effort unset'
  });
  assert.equal(partialLock.ok, true, partialLock.error);
  assert.equal(partialLock.target, 'prov_a::model-a');
  assert.equal(partialLock.reasoningEffort, 'low');
  assert.equal(partialLock.targetLocked, true);
  assert.equal(partialLock.effortLocked, undefined);

  // SKILL.md contains no hardcoded Astra model examples and guides omitting target/reasoningEffort
  const skillText = readFileSync(resolve('skills/external-subagent/SKILL.md'), 'utf8');
  assert.equal(/gpt-6\.2-astra/i.test(skillText), false);
  assert.match(skillText, /omit `target` and `reasoningEffort`/i);
  assert.match(skillText, /Allow main chat to override model & effort/);
});

test('Issue #496: dead host external workers reconcile to disk, unblock abort/clear/delete/continue, and preserve completed sessions', async () => {
  const tmp = makeTempDir('agy-ext-dead-host-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalPermission: 'read-only'
    }), 'utf8');

    const liveDir = join(dataDir, 'external-workers', 'live-status');
    const sessionsDir = join(dataDir, 'external-workers', 'sessions');
    const abortDir = join(dataDir, 'external-workers', 'abort');
    mkdirSync(liveDir, { recursive: true });
    mkdirSync(sessionsDir, { recursive: true });
    mkdirSync(abortDir, { recursive: true });

    const deadPid = 999_991;
    let clock = 5_000_000;
    const service = createExternalAgentService({
      dataDir,
      home: tmp.dir,
      now: () => clock,
      listCodexModelsFn: async () => ({ available: true, path: 'fake-codex', defaultModel: 'gpt-test', models: [] }),
      runCodexExecFn: async () => ({ ok: true, text: 'Resumed ok', threadId: 'thread_resumed', durationMs: 25 })
    });

    const writeZombie = (sessionId, { pid = deadPid, liveStatus = 'running', sessionStatus = 'running', withAbortMarker = false, includeLive = true, includeSession = true, turns } = {}) => {
      const startedAt = clock - 120_000;
      const updatedAt = clock - 110_000;
      if (includeLive) {
        writeFileSync(join(liveDir, `${sessionId}.json`), JSON.stringify({
          updatedAt,
          record: {
            sessionId,
            runId: `run_${sessionId}`,
            pid,
            backend: 'codex',
            role: 'Zombie Codex',
            target: 'codex::gpt-test',
            cwd: ws,
            permission: 'read-only',
            status: liveStatus,
            phase: liveStatus === 'running' ? 'running' : liveStatus,
            step: 1,
            startedAt,
            updatedAt,
            finishedAt: liveStatus === 'running' ? null : updatedAt,
            durationMs: 0,
            error: ''
          }
        }), 'utf8');
      }
      if (includeSession) {
        writeFileSync(join(sessionsDir, `${sessionId}.json`), JSON.stringify({
          version: 2,
          backend: 'codex',
          sessionId,
          runId: `run_${sessionId}`,
          role: 'Zombie Codex',
          target: 'codex::gpt-test',
          codexThreadId: 'thread_existing',
          cwd: ws,
          permission: 'read-only',
          status: sessionStatus,
          phase: sessionStatus === 'running' ? 'running' : sessionStatus,
          step: 1,
          startedAt,
          updatedAt,
          finishedAt: sessionStatus === 'running' ? null : updatedAt,
          durationMs: sessionStatus === 'completed' ? 4200 : 0,
          turns: turns || [
            { status: 'completed', prompt: 'Turn 0', startedAt: startedAt - 3_600_000, finishedAt: startedAt - 3_595_000, durationMs: 5000, finalText: 'Done 0' },
            { status: sessionStatus, prompt: 'Turn 1', startedAt, updatedAt, finishedAt: sessionStatus === 'running' ? null : updatedAt, durationMs: 0, error: '' }
          ]
        }), 'utf8');
      }
      if (withAbortMarker) {
        writeFileSync(join(abortDir, `${sessionId}.abort`), JSON.stringify({ sessionId, abortedAt: updatedAt, byPid: deadPid }), 'utf8');
      }
    };

    // 1. Exact Issue #496 flow: dead PID -> getWorkerStatus reconciles to stale -> abort leaves no orphan marker -> clearRecentWorkers removes both files
    const staleId = 'codex_dead_stale';
    writeZombie(staleId);
    const snap1 = service.getWorkerStatus();
    assert.deepEqual(snap1.active, []);
    assert.equal(snap1.recent.length, 1);
    assert.equal(snap1.recent[0].sessionId, staleId);
    assert.equal(snap1.recent[0].status, 'stale');
    assert.equal(snap1.recent[0].finishedAt, clock);
    assert.equal(snap1.recent[0].durationMs, 15000, 'multi-turn durationMs sums turn durations instead of including idle gaps');

    const persistedLive1 = JSON.parse(readFileSync(join(liveDir, `${staleId}.json`), 'utf8')).record;
    assert.equal(persistedLive1.status, 'stale');
    assert.equal(persistedLive1.finishedAt, clock);

    const detail1 = service.getSessionDetail({ sessionId: staleId });
    assert.equal(detail1.ok, true);
    assert.equal(detail1.session.status, 'stale');
    assert.equal(detail1.session.turns[0].status, 'completed');
    assert.equal(detail1.session.turns[1].status, 'stale');
    assert.equal(detail1.session.turns[1].finishedAt, clock);

    const abortAfterStale = service.abortWorker({ sessionId: staleId });
    assert.equal(abortAfterStale.ok, true);
    assert.equal(existsSync(join(abortDir, `${staleId}.abort`)), false, 'aborting an already terminal worker must not leave an orphan .abort file');

    const cleared1 = service.clearRecentWorkers();
    assert.equal(cleared1.ok, true);
    assert.equal(cleared1.clearedCount, 1);
    assert.equal(cleared1.deletedFiles, 1);
    assert.deepEqual(cleared1.active, []);
    assert.equal(existsSync(join(liveDir, `${staleId}.json`)), false);
    assert.equal(existsSync(join(sessionsDir, `${staleId}.json`)), false);

    // 2. Clicking Stop (abortWorker) directly on a dead-host worker reconciles both files to aborted without leaving an orphan .abort marker
    const directAbortId = 'codex_dead_abort';
    writeZombie(directAbortId, { withAbortMarker: true });
    const abortRes = service.abortWorker({ sessionId: directAbortId });
    assert.equal(abortRes.ok, true);
    assert.equal(abortRes.reconciled, true);
    assert.equal(abortRes.status, 'aborted');
    assert.equal(existsSync(join(abortDir, `${directAbortId}.abort`)), false);
    assert.equal(JSON.parse(readFileSync(join(liveDir, `${directAbortId}.json`), 'utf8')).record.status, 'aborted');
    assert.equal(JSON.parse(readFileSync(join(sessionsDir, `${directAbortId}.json`), 'utf8')).status, 'aborted');
    assert.equal(JSON.parse(readFileSync(join(sessionsDir, `${directAbortId}.json`), 'utf8')).turns[1].status, 'aborted');

    // 3. Pre-existing .abort marker + dead host reconciles to aborted on getWorkerStatus and cleans up the marker
    const markedAbortId = 'codex_marked_abort';
    writeZombie(markedAbortId, { withAbortMarker: true });
    const snap3 = service.getWorkerStatus({ sessionId: markedAbortId });
    assert.equal(snap3.ok, true);
    assert.equal(snap3.worker.status, 'aborted');
    assert.deepEqual(snap3.active, []);
    assert.equal(existsSync(join(abortDir, `${markedAbortId}.abort`)), false);

    // 4. Reused process.pid (without live in-process controller) reconciles cleanly and unblocks deleteSession / continueWorker
    const reusedPidId = 'codex_reused_self_pid';
    writeZombie(reusedPidId, { pid: process.pid });
    const continued = await service.continueWorker({ sessionId: reusedPidId, prompt: 'Continue after crash', cwd: ws });
    assert.equal(continued.ok, true, continued.error);
    assert.equal(continued.status, 'completed');
    assert.equal(service.getSessionDetail({ sessionId: reusedPidId }).session.runId, continued.runId);

    const reusedPidDelId = 'codex_reused_self_pid_del';
    writeZombie(reusedPidDelId, { pid: process.pid });
    const delRes = service.deleteSession({ sessionId: reusedPidDelId });
    assert.equal(delRes.ok, true);
    assert.equal(delRes.deleted, true);

    // 5. Orphan running sessions/<id>.json (no live-status entry) reconciles on getSessionDetail and abortWorker
    const orphanDetailId = 'codex_orphan_detail';
    writeZombie(orphanDetailId, { includeLive: false });
    const orphanDetail = service.getSessionDetail({ sessionId: orphanDetailId });
    assert.equal(orphanDetail.ok, true);
    assert.equal(orphanDetail.session.status, 'stale');
    assert.equal(JSON.parse(readFileSync(join(sessionsDir, `${orphanDetailId}.json`), 'utf8')).status, 'stale');

    const orphanAbortId = 'codex_orphan_abort';
    writeZombie(orphanAbortId, { includeLive: false });
    const orphanAbort = service.abortWorker({ sessionId: orphanAbortId });
    assert.equal(orphanAbort.ok, true);
    assert.equal(orphanAbort.reconciled, true);
    assert.equal(orphanAbort.status, 'aborted');
    assert.equal(JSON.parse(readFileSync(join(sessionsDir, `${orphanAbortId}.json`), 'utf8')).status, 'aborted');

    // 6. Session that already persisted completed right before host crash adopts completed instead of clobbering to stale
    const completedRaceId = 'codex_completed_race';
    writeZombie(completedRaceId, { liveStatus: 'running', sessionStatus: 'completed' });
    const snapRace = service.getWorkerStatus({ sessionId: completedRaceId });
    assert.equal(snapRace.ok, true);
    assert.equal(snapRace.worker.status, 'completed');
    assert.equal(JSON.parse(readFileSync(join(liveDir, `${completedRaceId}.json`), 'utf8')).record.status, 'completed');

    const resumedId = 'codex_crashed_before_persist';
    writeZombie(resumedId, { sessionStatus: 'completed' });
    const oldSessionFile = join(sessionsDir, `${resumedId}.json`);
    const oldSession = readFileSync(oldSessionFile, 'utf8');
    const resumedLiveFile = join(liveDir, `${resumedId}.json`);
    const resumedLive = JSON.parse(readFileSync(resumedLiveFile, 'utf8'));
    resumedLive.record.runId = 'run_second_turn';
    resumedLive.record.updatedAt += 1000;
    writeFileSync(resumedLiveFile, JSON.stringify(resumedLive));

    const deadRun = service.getWorkerStatus({ sessionId: resumedId }).worker;
    assert.equal(deadRun.runId, 'run_second_turn');
    assert.equal(deadRun.status, 'stale');
    assert.match(deadRun.error, /host process exited/);
    assert.equal(JSON.parse(readFileSync(resumedLiveFile, 'utf8')).record.status, 'stale');
    assert.equal(readFileSync(oldSessionFile, 'utf8'), oldSession, 'The prior completed turn is preserved');
  } finally {
    tmp.clean();
  }
});

test('dead host reconciliation skips unsafe IDs in both legacy worker lists before writing', t => {
  const { dir: dataDir, clean } = makeTempDir('agy-ext-legacy-id-');
  t.after(clean);
  const workersDir = join(dataDir, 'external-workers');
  const liveDir = join(workersDir, 'live-status');
  const sessionsDir = join(workersDir, 'sessions');
  mkdirSync(liveDir, { recursive: true });
  mkdirSync(sessionsDir);
  const invalidIds = ['bad id', 'abc', '../invalid', '..\\invalid', 1234, ' padded_id '];
  const validId = 'valid_legacy_worker';
  const record = { status: 'running', pid: process.pid, startedAt: 1000, updatedAt: 2000 };
  const legacy = {
    active: [...invalidIds, validId].map(sessionId => ({ ...record, sessionId })),
    recent: invalidIds.map(sessionId => ({ ...record, status: 'completed', sessionId }))
  };
  writeFileSync(join(workersDir, 'live-status.json'), JSON.stringify(legacy));

  const service = createExternalAgentService({ dataDir, now: () => 3000 });
  const snapshot = service.getWorkerStatus();
  assert.deepEqual(snapshot.active, []);
  assert.deepEqual(snapshot.recent.map(worker => [worker.sessionId, worker.status]), [[validId, 'stale']]);
  assert.deepEqual(readdirSync(liveDir), [`${validId}.json`]);
  assert.deepEqual(readdirSync(sessionsDir), []);
  assert.deepEqual(readdirSync(workersDir).sort(), ['live-status', 'live-status.json', 'sessions']);
});

test('runCompanionWorker resume preserves prior contextWindow across zero-usage init, failure, abort, and runtime maxTokens updates', async t => {
  const tmp = makeTempDir('agy-ext-companion-resume-ctx-');
  t.after(tmp.clean);

  const dataDir = join(tmp.dir, 'data');
  const pluginsDir = join(tmp.dir, 'plugins');
  const workspaceDir = join(tmp.dir, 'workspace');
  const modDir = join(pluginsDir, 'agy-powertools-mods-pi-ctx');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(modDir, { recursive: true });
  mkdirSync(workspaceDir, { recursive: true });

  writeFileSync(join(modDir, 'plugin.json'), JSON.stringify({
    name: 'agy-powertools-mods-pi-ctx',
    displayName: 'Pi Context Fixture',
    version: '1.0.0',
    author: 'tester',
    description: 'Fixture companion mod for contextWindow resume preservation'
  }), 'utf8');
  writeFileSync(join(modDir, 'subagent-adapter.json'), JSON.stringify({
    schemaVersion: 1,
    id: 'pi-ctx',
    displayName: 'Pi Context Fixture',
    runtime: 'node',
    entry: 'adapter.mjs',
    defaultModel: 'pi-model',
    capabilities: {
      streaming: true,
      resume: true,
      permissions: ['read-only', 'workspace-write']
    }
  }), 'utf8');
  writeFileSync(join(modDir, 'adapter.mjs'), 'export {};\n', 'utf8');

  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalPermission: 'workspace-write',
    externalWorkerTarget: 'mod:pi-ctx::default',
    externalAllowModelOverride: true,
    trustedCompanionAdapters: ['agy-powertools-mods-pi-ctx']
  }), 'utf8');

  let scenario = 'turn1';
  let observedInitCtx = null;
  let service;

  service = createExternalAgentService({
    dataDir,
    pluginsDir,
    listCodexModelsFn: async () => ({ available: false, models: [] }),
    listClaudeModelsFn: async () => ({ available: false, models: [] }),
    runCompanionAdapterExecFn: async ({ sessionId, signal, onProgress }) => {
      if (scenario === 'turn1') {
        const cw = {
          usedTokens: 42000,
          maxTokens: 200000,
          cachedTokens: 30000,
          usedPercent: 21,
          maxSource: 'runtime',
          usageSource: 'reported'
        };
        const snap = {
          phase: 'completed',
          eventType: 'done',
          step: 1,
          steps: [{ index: 1, text: 'turn 1 ok' }],
          text: 'turn 1 ok',
          model: 'pi-model',
          sessionId: 'pi_sess_1',
          adapterSessionId: 'pi_sess_1',
          usage: { inputTokens: 120000, outputTokens: 15000, cachedInputTokens: 80000, totalTokens: 135000 },
          lastUsage: { inputTokens: 42000, outputTokens: 3000, cachedInputTokens: 30000, totalTokens: 45000 },
          durationMs: 500,
          touchedFiles: [],
          contextWindow: cw,
          speedTps: 30
        };
        onProgress?.({ ...snap, phase: 'thinking', eventType: 'usage' });
        return snap;
      }

      if (scenario === 'resume-fail-after-init') {
        assert.equal(sessionId, 'pi_sess_1');
        onProgress?.({
          phase: 'starting',
          eventType: 'init',
          step: 0,
          steps: [],
          text: '',
          model: 'pi-model',
          sessionId: 'pi_sess_1',
          adapterSessionId: 'pi_sess_1',
          usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, totalTokens: 0 },
          durationMs: 10,
          touchedFiles: [],
          contextWindow: {
            usedTokens: 0,
            maxTokens: 128000,
            cachedTokens: 0,
            usedPercent: 0,
            maxSource: 'estimate',
            usageSource: 'estimate'
          },
          speedTps: null
        });
        observedInitCtx = service.getSessionDetail({ sessionId: turn1Res.sessionId }).session.contextWindow;
        throw new Error('upstream crashed before first usage');
      }

      if (scenario === 'resume-abort-after-init') {
        onProgress?.({
          phase: 'starting',
          eventType: 'init',
          step: 0,
          steps: [],
          text: '',
          model: 'pi-model',
          sessionId: 'pi_sess_1',
          adapterSessionId: 'pi_sess_1',
          usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, totalTokens: 0 },
          durationMs: 10,
          touchedFiles: [],
          contextWindow: {
            usedTokens: 0,
            maxTokens: 200000,
            cachedTokens: 0,
            usedPercent: 0,
            maxSource: 'estimate',
            usageSource: 'estimate'
          },
          speedTps: null
        });
        const err = new Error('Operation aborted');
        err.name = 'AbortError';
        err.code = 'ABORT_ERR';
        assert.ok(signal);
        throw err;
      }

      if (scenario === 'resume-runtime-max-then-usage') {
        onProgress?.({
          phase: 'starting',
          eventType: 'init',
          step: 0,
          steps: [],
          text: '',
          model: 'pi-model',
          sessionId: 'pi_sess_1',
          adapterSessionId: 'pi_sess_1',
          usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, totalTokens: 0 },
          durationMs: 10,
          touchedFiles: [],
          contextWindow: {
            usedTokens: 0,
            maxTokens: 256000,
            cachedTokens: 0,
            usedPercent: 0,
            maxSource: 'runtime',
            usageSource: 'estimate'
          },
          speedTps: null
        });
        observedInitCtx = service.getSessionDetail({ sessionId: turn1Res.sessionId }).session.contextWindow;
        const nextCw = {
          usedTokens: 64000,
          maxTokens: 256000,
          cachedTokens: 48000,
          usedPercent: 25,
          maxSource: 'runtime',
          usageSource: 'reported'
        };
        return {
          phase: 'completed',
          eventType: 'done',
          step: 1,
          steps: [{ index: 1, text: 'turn 4 ok' }],
          text: 'turn 4 ok',
          model: 'pi-model',
          sessionId: 'pi_sess_1',
          adapterSessionId: 'pi_sess_1',
          usage: { inputTokens: 64000, outputTokens: 4000, cachedInputTokens: 48000, totalTokens: 68000 },
          lastUsage: { inputTokens: 64000, outputTokens: 4000, cachedInputTokens: 48000, totalTokens: 68000 },
          durationMs: 300,
          touchedFiles: [],
          contextWindow: nextCw,
          speedTps: 40
        };
      }
      throw new Error(`Unexpected scenario: ${scenario}`);
    }
  });

  // 1. Initial turn records contextWindow (42000 / 200000, cached 30000)
  const turn1Res = await service.runWorker({
    target: 'mod:pi-ctx::default',
    prompt: 'first turn',
    cwd: workspaceDir
  });
  assert.equal(turn1Res.ok, true, turn1Res.error);
  assert.equal(turn1Res.contextWindow.usedTokens, 42000);
  assert.equal(turn1Res.contextWindow.cachedTokens, 30000);
  assert.equal(turn1Res.contextWindow.newInputTokens, 12000);
  assert.equal(turn1Res.contextWindow.cacheHitPercent, 71.4);
  assert.equal(turn1Res.contextWindow.maxTokens, 200000);
  assert.equal(turn1Res.contextWindow.usageSource, 'reported');

  // 2. Resumed turn emits init(usedTokens: 0, maxSource: 'estimate') and fails before first usage
  scenario = 'resume-fail-after-init';
  observedInitCtx = null;
  const failRes = await service.continueWorker({
    sessionId: turn1Res.sessionId,
    prompt: 'fail before usage',
    cwd: workspaceDir
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.status, 'failed');
  assert.equal(observedInitCtx.usedTokens, 42000);
  assert.equal(observedInitCtx.cachedTokens, 30000);
  assert.equal(observedInitCtx.maxTokens, 200000);
  assert.equal(observedInitCtx.maxSource, 'runtime');
  assert.equal(observedInitCtx.usageSource, 'reported');

  const afterFailSession = service.getSessionDetail({ sessionId: turn1Res.sessionId }).session;
  assert.equal(afterFailSession.contextWindow.usedTokens, 42000);
  assert.equal(afterFailSession.contextWindow.cachedTokens, 30000);
  assert.equal(afterFailSession.contextWindow.maxTokens, 200000);
  assert.equal(afterFailSession.contextWindow.usageSource, 'reported');

  // 3. Resumed turn emits init(usedTokens: 0) and aborts before first usage
  scenario = 'resume-abort-after-init';
  const abortRes = await service.continueWorker({
    sessionId: turn1Res.sessionId,
    prompt: 'abort before usage',
    cwd: workspaceDir
  });
  assert.equal(abortRes.ok, false);
  assert.equal(abortRes.status, 'aborted');
  const afterAbortSession = service.getSessionDetail({ sessionId: turn1Res.sessionId }).session;
  assert.equal(afterAbortSession.contextWindow.usedTokens, 42000);
  assert.equal(afterAbortSession.contextWindow.cachedTokens, 30000);
  assert.equal(afterAbortSession.contextWindow.usageSource, 'reported');

  // 4. Resumed turn emits init(usedTokens: 0, maxTokens: 256000, maxSource: 'runtime'), merges maxTokens while keeping usedTokens, then updates on real usage
  scenario = 'resume-runtime-max-then-usage';
  observedInitCtx = null;
  const okResumeRes = await service.continueWorker({
    sessionId: turn1Res.sessionId,
    prompt: 'succeed with new usage',
    cwd: workspaceDir
  });
  assert.equal(okResumeRes.ok, true, okResumeRes.error);
  assert.equal(observedInitCtx.usedTokens, 42000);
  assert.equal(observedInitCtx.cachedTokens, 30000);
  assert.equal(observedInitCtx.maxTokens, 256000);
  assert.equal(observedInitCtx.maxSource, 'runtime');
  assert.equal(observedInitCtx.usedPercent, 16.4);
  assert.equal(observedInitCtx.usageSource, 'reported');

  assert.equal(okResumeRes.contextWindow.usedTokens, 64000);
  assert.equal(okResumeRes.contextWindow.cachedTokens, 48000);
  assert.equal(okResumeRes.contextWindow.newInputTokens, 16000);
  assert.equal(okResumeRes.contextWindow.cacheHitPercent, 75);
  assert.equal(okResumeRes.contextWindow.maxTokens, 256000);
  assert.equal(okResumeRes.contextWindow.usedPercent, 25);
});

test('Forced permission applies configured tier on launch and resume, caps Direct API at workspace-exec, and lets panel choice win (#836)', async () => {
  const tmp = makeTempDir('agy-ext-force-perm-');
  try {
    const dataDir = join(tmp.dir, 'data');
    const ws = join(tmp.dir, 'ws');
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(ws, { recursive: true });
    const recordedExecCalls = [];
    const settingsPath = join(dataDir, 'settings.json');
    const baseSettings = {
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'codex::gpt-test',
      externalPermission: 'full-access',
      externalForcePermission: false
    };
    writeFileSync(settingsPath, JSON.stringify(baseSettings), 'utf8');
    const service = createExternalAgentService({
      dataDir,
      home: tmp.dir,
      listCodexModelsFn: async () => ({ available: true, path: 'fake-codex', defaultModel: 'gpt-test', models: [] }),
      runCodexExecFn: async opts => {
        recordedExecCalls.push({ permission: opts.permission });
        return { ok: true, text: 'ok', threadId: 'thread_force_1', durationMs: 10 };
      },
      providerStore: {
        list: () => [{ id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] }],
        get: id => (id === 'p1' ? { id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] } : null),
        resolveModel: ref => ({ ok: true, provider: { id: 'p1', name: 'Direct', protocol: 'openai' }, protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', model: String(ref || '').split('::')[1] }),
        resolveModelAsync: async ref => ({ ok: true, provider: { id: 'p1', name: 'Direct', protocol: 'openai' }, protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', model: String(ref || '').split('::')[1] })
      },
      completeAgentTurnFn: async () => ({ text: 'Done', toolCalls: [], stopReason: 'stop' })
    });

    assert.equal((await service.listWorkers()).configured.permissionLocked, false);
    const initial = await service.runWorker({ prompt: 'init', cwd: ws, permission: 'read-only' });
    assert.equal(initial.effectivePermission, 'read-only');

    for (const configured of ['full-access', 'workspace-write', 'read-only']) {
      writeFileSync(settingsPath, JSON.stringify({ ...baseSettings, externalPermission: configured, externalForcePermission: true }), 'utf8');
      assert.equal((await service.listWorkers()).configured.permissionLocked, true);
      const r1 = await service.runWorker({ prompt: 'work', cwd: ws, permission: 'read-only' });
      assert.equal(r1.effectivePermission, configured);
      assert.equal(recordedExecCalls.at(-1).permission, configured);
      const r2 = await service.continueWorker({ sessionId: initial.sessionId, prompt: 'follow', cwd: ws, permission: 'read-only' });
      assert.equal(r2.effectivePermission, configured);
      const picked = await service.continueWorker({ sessionId: initial.sessionId, prompt: 'panel', cwd: ws, permission: 'read-only', permissionFromUser: true });
      assert.equal(picked.effectivePermission, 'read-only');
      const above = await service.continueWorker({ sessionId: initial.sessionId, prompt: 'panel-high', cwd: ws, permission: 'full-access', permissionFromUser: true });
      assert.equal(above.effectivePermission, configured);
    }

    // Direct-API worker caps forced full-access at workspace-exec
    writeFileSync(settingsPath, JSON.stringify({
      enabled: true,
      externalSubagents: true,
      externalWorkerTarget: 'p1::gpt-test',
      externalPermission: 'full-access',
      externalForcePermission: true
    }), 'utf8');
    const apiRun = await service.runWorker({ prompt: 'api work', cwd: ws, permission: 'read-only', enableProviderWebSearch: false });
    assert.equal(apiRun.ok, true, apiRun.error);
    assert.equal(apiRun.effectivePermission, 'workspace-exec');
  } finally {
    tmp.clean();
  }
});
