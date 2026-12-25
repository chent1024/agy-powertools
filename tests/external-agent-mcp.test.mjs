import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExternalAgentService } from '../lib/external-agent.mjs';
import { createOrUpdateBatch, evaluateBatchWakeup, readBatch, reconcileDeadWorkerBatches, recordOwnerClaim } from '../lib/external-wakeup.mjs';
import { createExternalAgentMcpServer } from '../scripts/external-agent-mcp.mjs';

function isolatedChildEnv(dataDir) {
  const env = { ...process.env, PLUGIN_DATA: dataDir };
  for (const key of [
    'ANTIGRAVITY_CONVERSATION_ID',
    'ANTIGRAVITY_AGENTAPI_EXE',
    'ANTIGRAVITY_LS_ADDRESS',
    'ANTIGRAVITY_CSRF_TOKEN',
    'ANTIGRAVITY_TRAJECTORY_ID'
  ]) {
    delete env[key];
  }
  return env;
}

test('MCP stdio shutdown cancels an in-flight call and its worker without clobbering another process', { timeout: 10_000 }, async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-shutdown-'));
  const cwd = join(dataDir, 'workspace');
  mkdirSync(cwd);
  const children = [];
  const requests = [];
  const upstream = createServer((req, res) => {
    req.resume();
    requests.push(res);
    upstream.emit('worker-request');
  });
  t.after(async () => {
    for (const child of children) {
      child.stdin.destroy();
      if (child.exitCode === null && child.signalCode === null) {
        const closed = once(child, 'close');
        child.kill('SIGKILL');
        await closed;
      }
    }
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
    rmSync(dataDir, { recursive: true, force: true });
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');

  writeFileSync(join(dataDir, 'ai-providers.json'), JSON.stringify({
    providers: [{
      id: 'prov_local',
      name: 'Local fixture',
      protocol: 'openai',
      baseUrl: 'http://127.0.0.1:' + upstream.address().port + '/v1',
      apiKey: 'fixture',
      models: ['gpt-test']
    }]
  }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'prov_local::gpt-test'
  }));

  const startWorker = waitMs => {
    const entry = fileURLToPath(new URL('../scripts/external-agent-mcp.mjs', import.meta.url));
    const child = spawn(process.execPath, [entry], {
      env: isolatedChildEnv(dataDir),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
    children.push(child);
    child.stdout.resume();
    child.stderr.resume();
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'external_worker_run', arguments: { prompt: 'Wait for provider', cwd, waitMs } }
    }) + '\n');
    return child;
  };
  const reader = createExternalAgentService({ dataDir });
  const waiting = startWorker(150_000);
  await once(upstream, 'worker-request');
  const background = startWorker(0);
  await once(upstream, 'worker-request');

  const active = reader.getWorkerStatus().active;
  assert.equal(active.length, 2);
  assert.deepEqual(new Set(active.map(worker => worker.pid)), new Set([waiting.pid, background.pid]));
  const waitingClosed = once(waiting, 'close');
  waiting.stdin.end();
  assert.deepEqual(await waitingClosed, [0, null]);
  const statusFiles = readdirSync(join(dataDir, 'external-workers', 'live-status'));
  assert.deepEqual(statusFiles.sort(), active.map(worker => worker.sessionId + '.json').sort());
  const afterClose = reader.getWorkerStatus();
  assert.deepEqual(afterClose.active.map(worker => worker.pid), [background.pid]);
  assert.deepEqual(afterClose.recent.map(worker => [worker.pid, worker.status]), [[waiting.pid, 'aborted']]);
  assert.equal(reader.getSessionDetail({ sessionId: afterClose.recent[0].sessionId }).session.status, 'aborted');

  const backgroundClosed = once(background, 'close');
  if (process.platform === 'win32') background.stdin.end();
  else background.kill('SIGTERM');
  assert.deepEqual(await backgroundClosed, [0, null]);
  const finished = reader.getWorkerStatus();
  assert.deepEqual(finished.active, []);
  assert.deepEqual(finished.recent.map(worker => worker.status), ['aborted', 'aborted']);
  assert.ok(requests.every(res => res.destroyed));

  await t.test('the watchdog recovers an armed batch after an abrupt MCP host exit', async () => {
    const host = startWorker(0);
    await once(upstream, 'worker-request');
    const [worker] = reader.getWorkerStatus().active;
    assert.equal(worker.pid, host.pid);
    const batchId = 'batch_mcp_crash_hardening';
    const batch = createOrUpdateBatch({
      dataDir,
      batchId,
      members: [{ sessionId: worker.sessionId, runId: worker.runId }],
      ownerConversationId: 'conv-crash-hardening',
      ownerVerified: true,
      notifyOnComplete: true
    });
    assert.equal(batch.state, 'armed');

    const closed = once(host, 'close');
    assert.equal(host.kill('SIGKILL'), true);
    await closed;
    assert.equal(readBatch({ dataDir, batchId }).state, 'armed');
    const recovered = await reconcileDeadWorkerBatches({ dataDir, env: {} });
    assert.deepEqual(recovered.recorded, [{ batchId, sessionId: worker.sessionId, status: 'stale' }]);
  });
});

test('external_worker_run exposes and forwards Codex idleTimeoutMs for launches and follow-ups', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-idle-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));
  const calls = [];
  const service = createExternalAgentService({
    dataDir,
    listCodexModelsFn: async () => ({ available: true, path: 'fake-codex', defaultModel: 'gpt-test', models: [] }),
    runCodexExecFn: async options => {
      calls.push(options);
      return { ok: true, text: 'Done', threadId: 'thread_idle_mcp', durationMs: 1 };
    }
  });
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const tool = mcp.tools.find(tool => tool.name === 'external_worker_run');
  assert.equal(tool.inputSchema.properties.idleTimeoutMs.type, 'integer');
  assert.match(tool.description, /15-minute.*idleTimeoutMs/);
  const run = async args => {
    const result = await mcp.handleToolCall({
      name: 'external_worker_run',
      arguments: { target: 'codex::default', prompt: 'Do work', cwd: dataDir, ...args }
    });
    const payload = JSON.parse(result.content[0].text);
    assert.equal(payload.ok, true, payload.error);
    return payload.sessionId;
  };

  const sessionId = await run({ idleTimeoutMs: 60_000 });
  await run({ sessionId, idleTimeoutMs: 1 });
  await run({ sessionId, idleTimeoutMs: 2_000_000, timeoutMs: 90_000 });
  await run({ idleTimeoutMs: 10_000, timeoutMs: 1000 });
  await run({});
  assert.deepEqual(calls.map(options => options.idleTimeoutMs), [60_000, 30_000, 90_000, 1000, undefined]);
  assert.deepEqual(calls.map(options => options.sessionId), ['', 'thread_idle_mcp', 'thread_idle_mcp', '', '']);
});

test('Issue #307: MCP tools expose and forward Codex images & ephemeral, block resuming ephemeral sessions, and reject images on Direct-API targets', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-307-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const imgPath = join(dataDir, 'ui.png');
  writeFileSync(imgPath, 'pngdata');
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));
  writeFileSync(join(dataDir, 'ai-providers.json'), JSON.stringify({
    providers: [{ id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] }]
  }));

  const calls = [];
  const service = createExternalAgentService({
    dataDir,
    listCodexModelsFn: async () => ({ available: true, path: 'fake-codex', defaultModel: 'gpt-test', models: [] }),
    runCodexExecFn: async options => {
      calls.push(options);
      return {
        ok: true,
        text: 'Analyzed image',
        threadId: 'thread_ephem_mcp',
        resumeCommand: options.ephemeral ? '' : 'codex resume thread_ephem_mcp',
        ...(options.ephemeral ? { ephemeral: true, resumable: false } : {}),
        durationMs: 1
      };
    }
  });
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  for (const name of ['external_ask', 'external_worker_run']) {
    const tool = mcp.tools.find(item => item.name === name);
    assert.equal(tool.inputSchema.properties.images.type, 'array');
    assert.equal(tool.inputSchema.properties.ephemeral.type, 'boolean');
  }

  // 1. external_ask forwards images & ephemeral to Codex
  const askRes = await mcp.handleToolCall({
    name: 'external_ask',
    arguments: { target: 'codex::default', prompt: 'check image', images: [imgPath], ephemeral: true }
  });
  const askPayload = JSON.parse(askRes.content[0].text);
  assert.equal(askPayload.ok, true);
  assert.equal(askPayload.ephemeral, true);
  assert.equal(askPayload.resumable, false);
  assert.equal(askPayload.resumeCommand, '');
  assert.deepEqual(calls[0].images, [imgPath]);
  assert.equal(calls[0].ephemeral, true);

  // 2. external_worker_run forwards images & ephemeral, and refuses resuming that ephemeral session
  const runRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { target: 'codex::default', prompt: 'check layout', cwd: dataDir, images: ['ui.png'], ephemeral: true }
  });
  const runPayload = JSON.parse(runRes.content[0].text);
  assert.equal(runPayload.ok, true);
  assert.equal(runPayload.ephemeral, true);
  assert.equal(runPayload.resumable, false);
  assert.equal(runPayload.resumeCommand, '');
  assert.deepEqual(calls[1].images, [imgPath]);
  assert.equal(calls[1].ephemeral, true);

  const resumeRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { sessionId: runPayload.sessionId, prompt: 'continue', cwd: dataDir }
  });
  const resumePayload = JSON.parse(resumeRes.content[0].text);
  assert.equal(resumePayload.ok, false);
  assert.equal(resumePayload.code, 'ephemeral-session-not-resumable');

  // 3. Direct-API target rejects images with a clear coded error
  const apiImgRes = await mcp.handleToolCall({
    name: 'external_ask',
    arguments: { target: 'p1::gpt-test', prompt: 'check', images: [imgPath] }
  });
  const apiImgPayload = JSON.parse(apiImgRes.content[0].text);
  assert.equal(apiImgPayload.ok, false);
  assert.equal(apiImgPayload.code, 'unsupported-images');
});

test('Issue #422: MCP server exposes lock guidance and enforces configured target and effort unless override is enabled', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-422-'));
  const cwd = join(dataDir, 'ws');
  mkdirSync(cwd, { recursive: true });
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));

  const settingsPath = join(dataDir, 'settings.json');
  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'p1::model-configured',
    externalWorkerEffort: 'high',
    externalPermission: 'read-only'
  }), 'utf8');

  const seenCalls = [];
  const providerStore = {
    list: () => [{ id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['model-configured', 'model-other'] }],
    resolveModel: ref => ({
      ok: true,
      provider: { id: 'p1', name: 'Direct', protocol: 'openai' },
      protocol: 'openai',
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: String(ref || '').split('::')[1]
    }),
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };
  const service = createExternalAgentService({
    dataDir,
    providerStore,
    listCodexModelsFn: async () => ({ available: false, path: '', defaultModel: '', models: [] }),
    completeAgentTurnFn: async opts => {
      seenCalls.push({ model: opts.model, reasoningEffort: opts.reasoningEffort });
      return { ok: true, text: 'done', thinking: '', toolCalls: [], usage: { inputTokens: 10, outputTokens: 5 } };
    }
  });
  const mcp = createExternalAgentMcpServer({ service, dataDir });

  // Tool descriptions document lock and omit-by-default guidance
  const listTool = mcp.tools.find(item => item.name === 'external_list_workers');
  const askTool = mcp.tools.find(item => item.name === 'external_ask');
  const runTool = mcp.tools.find(item => item.name === 'external_worker_run');
  assert.match(listTool.description, /allowModelOverride/);
  assert.match(askTool.description, /Omit target and reasoningEffort/i);
  assert.match(runTool.description, /Omit target and reasoningEffort/i);
  assert.match(askTool.inputSchema.properties.target.description, /locked/i);
  assert.match(askTool.inputSchema.properties.reasoningEffort.description, /locked/i);
  assert.match(runTool.inputSchema.properties.target.description, /locked/i);
  assert.match(runTool.inputSchema.properties.reasoningEffort.description, /locked/i);

  const listPayload = JSON.parse((await mcp.handleToolCall({ name: 'external_list_workers', arguments: {} })).content[0].text);
  assert.equal(listPayload.configured.allowModelOverride, false);

  const askPayload = JSON.parse((await mcp.handleToolCall({
    name: 'external_ask',
    arguments: { target: 'p1::model-other', reasoningEffort: 'low', prompt: 'Hello' }
  })).content[0].text);
  assert.equal(askPayload.ok, true);
  assert.equal(askPayload.target, 'p1::model-configured');
  assert.equal(askPayload.reasoningEffort, 'high');
  assert.equal(askPayload.targetLocked, true);
  assert.equal(askPayload.effortLocked, true);

  const runPayload = JSON.parse((await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { target: 'codex::other', reasoningEffort: 'low', prompt: 'Work', cwd }
  })).content[0].text);
  assert.equal(runPayload.ok, true);
  assert.ok(runPayload.sessionId.startsWith('ext_'));
  assert.equal(runPayload.target, 'p1::model-configured');
  assert.equal(runPayload.reasoningEffort, 'high');
  assert.equal(runPayload.targetLocked, true);
  assert.equal(runPayload.effortLocked, true);

  writeFileSync(settingsPath, JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'p1::model-configured',
    externalWorkerEffort: 'high',
    externalAllowModelOverride: true,
    externalPermission: 'read-only'
  }), 'utf8');

  const unlockedPayload = JSON.parse((await mcp.handleToolCall({
    name: 'external_ask',
    arguments: { target: 'p1::model-other', reasoningEffort: 'low', prompt: 'Hello override' }
  })).content[0].text);
  assert.equal(unlockedPayload.ok, true);
  assert.equal(unlockedPayload.target, 'p1::model-other');
  assert.equal(unlockedPayload.reasoningEffort, 'low');
  assert.equal(unlockedPayload.targetLocked, undefined);
  assert.equal(unlockedPayload.effortLocked, undefined);
  assert.deepEqual(seenCalls.at(-1), { model: 'model-other', reasoningEffort: 'low' });
});

test('external_worker_run exposes and forwards contextWindow overrides and reset on launch and resume', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-ctx-window-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));
  writeFileSync(join(dataDir, 'ai-providers.json'), JSON.stringify({
    providers: [{
      id: 'p1',
      name: 'Direct',
      protocol: 'openai',
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      models: ['gpt-test'],
      modelMeta: { 'gpt-test': { contextWindow: 1_000_000 } }
    }]
  }));

  const service = createExternalAgentService({
    dataDir,
    completeAgentTurnFn: async () => ({
      ok: true,
      text: 'Completed turn',
      finishReason: 'stop',
      toolCalls: [],
      usage: { inputTokens: 1200, outputTokens: 80, cachedInputTokens: 0, totalTokens: 1280 }
    })
  });
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const tool = mcp.tools.find(item => item.name === 'external_worker_run');
  assert.deepEqual(tool.inputSchema.properties.contextWindow.anyOf, [
    { type: 'integer', minimum: 0 },
    { type: 'string' }
  ]);

  const launchRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { target: 'p1::gpt-test', prompt: 'First turn', cwd: dataDir, contextWindow: '512k' }
  });
  const launchPayload = JSON.parse(launchRes.content[0].text);
  assert.equal(launchPayload.ok, true, launchPayload.error);
  assert.equal(launchPayload.contextWindow?.maxTokens, 512_000);

  const inheritRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { sessionId: launchPayload.sessionId, prompt: 'Second turn inherits override', cwd: dataDir }
  });
  const inheritPayload = JSON.parse(inheritRes.content[0].text);
  assert.equal(inheritPayload.ok, true, inheritPayload.error);
  assert.equal(inheritPayload.contextWindow?.maxTokens, 512_000);

  const resetRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { sessionId: launchPayload.sessionId, prompt: 'Third turn resets to model default', cwd: dataDir, contextWindow: 0 }
  });
  const resetPayload = JSON.parse(resetRes.content[0].text);
  assert.equal(resetPayload.ok, true, resetPayload.error);
  assert.equal(resetPayload.contextWindow?.maxTokens, 1_000_000);

  const invalidRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { target: 'p1::gpt-test', prompt: 'Invalid window', cwd: dataDir, contextWindow: 'not-a-window' }
  });
  const invalidPayload = JSON.parse(invalidRes.content[0].text);
  assert.equal(invalidRes.isError, true);
  assert.equal(invalidPayload.ok, false);
  assert.equal(invalidPayload.code, 'INVALID_CONTEXT_WINDOW');
});

test('Issue #496: MCP external_worker_run waitOnly and external_list_workers report dead-host sessions as stale instead of running', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-dead-host-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));

  const liveDir = join(dataDir, 'external-workers', 'live-status');
  const sessionsDir = join(dataDir, 'external-workers', 'sessions');
  mkdirSync(liveDir, { recursive: true });
  mkdirSync(sessionsDir, { recursive: true });

  const deadSid = 'codex_mcp_dead_496';
  const startedAt = Date.now() - 30_000;
  writeFileSync(join(liveDir, `${deadSid}.json`), JSON.stringify({
    updatedAt: startedAt + 1000,
    record: {
      sessionId: deadSid,
      runId: 'run_mcp_dead_496',
      pid: 999_991,
      backend: 'codex',
      role: 'Dead MCP Worker',
      target: 'codex::gpt-test',
      cwd: dataDir,
      permission: 'read-only',
      status: 'running',
      phase: 'running',
      step: 1,
      startedAt,
      updatedAt: startedAt + 1000,
      finishedAt: null,
      durationMs: 0
    }
  }));
  writeFileSync(join(sessionsDir, `${deadSid}.json`), JSON.stringify({
    version: 2,
    backend: 'codex',
    sessionId: deadSid,
    runId: 'run_mcp_dead_496',
    role: 'Dead MCP Worker',
    target: 'codex::gpt-test',
    cwd: dataDir,
    permission: 'read-only',
    status: 'running',
    phase: 'running',
    step: 1,
    startedAt,
    updatedAt: startedAt + 1000,
    finishedAt: null,
    durationMs: 0,
    turns: [{ status: 'running', prompt: 'Inspect repo', startedAt, finishedAt: null, durationMs: 0 }]
  }));

  const service = createExternalAgentService({ dataDir });
  const mcp = createExternalAgentMcpServer({ service, dataDir });

  const waitRes = await mcp.handleToolCall({
    name: 'external_worker_run',
    arguments: { sessionId: deadSid, waitOnly: true, waitMs: 0 }
  });
  const waitPayload = JSON.parse(waitRes.content[0].text);
  assert.equal(waitRes.isError, true);
  assert.equal(waitPayload.ok, false);
  assert.equal(waitPayload.status, 'stale');
  assert.equal(waitPayload.code, 'worker-stale');

  const listRes = await mcp.handleToolCall({ name: 'external_list_workers', arguments: {} });
  const listPayload = JSON.parse(listRes.content[0].text);
  assert.equal(listPayload.ok, true);
  assert.deepEqual(listPayload.activeWorkers, []);
  assert.equal(listPayload.recentWorkers.some(w => w.sessionId === deadSid && w.status === 'stale'), true);
});

test('MCP waitOnly reports the dead second run without using the first run result', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-resumed-dead-host-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));
  const liveDir = join(dataDir, 'external-workers', 'live-status');
  const sessionsDir = join(dataDir, 'external-workers', 'sessions');
  mkdirSync(liveDir, { recursive: true });
  mkdirSync(sessionsDir);
  const sessionId = 'codex_resumed_dead';
  const startedAt = Date.now() - 10_000;
  const oldResult = {
    sessionId, runId: 'run_completed_first', status: 'completed', backend: 'codex',
    startedAt, finishedAt: startedAt + 1000, updatedAt: startedAt + 1000,
    turns: [{ status: 'completed', startedAt, finishedAt: startedAt + 1000, finalText: 'First run output' }]
  };
  writeFileSync(join(sessionsDir, `${sessionId}.json`), JSON.stringify(oldResult));
  writeFileSync(join(liveDir, `${sessionId}.json`), JSON.stringify({ record: {
    sessionId, runId: 'run_crashed_second', status: 'running', backend: 'codex', pid: process.pid,
    startedAt, updatedAt: startedAt + 2000
  } }));
  const service = createExternalAgentService({ dataDir });
  const mcp = createExternalAgentMcpServer({ service, dataDir });
  const waitRes = await mcp.handleToolCall({
    name: 'external_worker_run', arguments: { sessionId, waitOnly: true, waitMs: 0 }
  });
  const result = JSON.parse(waitRes.content[0].text);
  assert.equal(waitRes.isError, true);
  assert.equal(result.status, 'stale');
  assert.equal(result.runId, 'run_crashed_second');
  assert.equal(result.code, 'worker-stale');
  assert.match(result.error, /host process exited/);
  assert.doesNotMatch(waitRes.content[0].text, /First run output/);
  assert.equal(service.getSessionDetail({ sessionId }).session.runId, 'run_completed_first');
});

test('external_stop_worker: schema, sessionId validation, real abort of a hanging worker, and idempotent repeat', { timeout: 30_000 }, async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-stop-'));
  const cwd = join(dataDir, 'ws');
  mkdirSync(cwd, { recursive: true });
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({
    enabled: true,
    externalSubagents: true,
    externalWorkerTarget: 'p1::gpt-test',
    externalPermission: 'workspace-write'
  }));
  writeFileSync(join(dataDir, 'ai-providers.json'), JSON.stringify({
    providers: [{ id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] }]
  }));

  const providerStore = {
    list: () => [{ id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] }],
    get: id => (id === 'p1' ? { id: 'p1', name: 'Direct', protocol: 'openai', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test', models: ['gpt-test'] } : null),
    resolveModel: ref => ({
      ok: true,
      provider: { id: 'p1', name: 'Direct', protocol: 'openai' },
      protocol: 'openai',
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: String(ref || '').split('::')[1]
    }),
    resolveModelAsync: async ref => providerStore.resolveModel(ref)
  };

  let observedSignal = null;
  let turnStarted = 0;
  const service = createExternalAgentService({
    dataDir,
    providerStore,
    listCodexModelsFn: async () => ({ available: false, path: '', defaultModel: '', models: [] }),
    completeAgentTurnFn: async ({ messages, signal }) => {
      turnStarted += 1;
      observedSignal = signal;
      if (String(messages?.[0]?.content || '') !== 'HANG_FOREVER') {
        return { ok: true, text: 'Quick task done.', thinking: '', toolCalls: [], usage: { inputTokens: 10, outputTokens: 5 } };
      }
      return await new Promise((resolveTurn, rejectTurn) => {
        const keepAlive = setTimeout(() => {
          resolveTurn({ ok: true, text: 'Hanging fallback', thinking: '', toolCalls: [] });
        }, 20_000);
        const onAbort = () => {
          clearTimeout(keepAlive);
          const err = new Error('Aborted by user');
          err.name = 'AbortError';
          err.code = 'ABORT_ERR';
          rejectTurn(err);
        };
        if (signal?.aborted) { onAbort(); return; }
        signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
  });

  const env = { ANTIGRAVITY_CONVERSATION_ID: 'conv-stop-owner' };
  const mcp = createExternalAgentMcpServer({ service, dataDir, env });
  t.after(async () => { await mcp.shutdown({ abortActive: true, graceMs: 0, settleTimeoutMs: 500 }); });

  const callTool = async (name, args) => {
    const res = await mcp.handleToolCall({ name, arguments: args });
    return { isError: res.isError, payload: JSON.parse(res.content[0].text) };
  };

  const stopTool = mcp.tools.find(item => item.name === 'external_stop_worker');
  assert.ok(stopTool, 'external_stop_worker must be exported in TOOLS');
  assert.deepEqual(stopTool.inputSchema.required, ['sessionId']);
  assert.equal(stopTool.inputSchema.additionalProperties, false);

  assert.equal((await callTool('external_stop_worker', {})).payload.code, 'invalid-session-id');
  assert.equal((await callTool('external_stop_worker', { sessionId: 'bad id!!/../x' })).payload.code, 'invalid-session-id');
  const unknown = await callTool('external_stop_worker', { sessionId: 'ext_not_a_real_session' });
  assert.equal(unknown.isError, false);
  assert.equal(unknown.payload.aborted, false);
  assert.equal(unknown.payload.status, 'not-running');

  const launch = await callTool('external_worker_run', { prompt: 'HANG_FOREVER', cwd, role: 'Hanging Worker', async: true });
  assert.equal(launch.payload.stillRunning, true);
  const sessionId = launch.payload.sessionId;
  assert.equal(turnStarted, 1);

  const other = createExternalAgentMcpServer({ service, dataDir, env: { ANTIGRAVITY_CONVERSATION_ID: 'conv-stop-other' } });
  const attempted = await other.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId }, _meta: { conversationId: 'conv-stop-owner' } });
  assert.equal(JSON.parse(attempted.content[0].text).status, 'not-running');
  assert.equal(observedSignal.aborted, false);

  const stop = await callTool('external_stop_worker', { sessionId, reason: 'no longer needed' });
  assert.equal(stop.isError, false, stop.payload.error);
  assert.equal(stop.payload.aborted, true);
  assert.equal(stop.payload.status, 'aborted');
  assert.equal(stop.payload.reason, 'no longer needed');
  assert.equal(observedSignal?.aborted, true);

  const stopAgain = await callTool('external_stop_worker', { sessionId });
  assert.equal(stopAgain.payload.ok, true);
  assert.equal(stopAgain.payload.aborted, false);
  assert.equal(stopAgain.payload.status, 'aborted');

  const cross = await callTool('external_worker_run', { prompt: 'HANG_FOREVER', cwd, async: true });
  const crossSessionId = cross.payload.sessionId;
  const reader = createExternalAgentService({ dataDir });
  assert.equal(reader.abortWorker({ sessionId: crossSessionId, expectedRunId: 'run_previous', ownerConversationId: 'conv-stop-owner' }).signaled, false);
  const crossMcp = createExternalAgentMcpServer({ service: reader, dataDir, env });
  const crossStop = await crossMcp.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId: crossSessionId } });
  assert.equal(JSON.parse(crossStop.content[0].text).aborted, true);
  assert.deepEqual(readdirSync(join(dataDir, 'external-workers', 'abort')), []);
});

test('external_stop_worker acknowledges only the stopped member and verifies PreToolUse claims by sessionId', { timeout: 20_000 }, async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-mcp-stop-wake-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, externalSubagents: true }));

  const soloSid = 'ext_stop_solo';
  const peerSid = 'ext_stop_peer';
  const pending = new Map();
  const live = new Map();
  const service = {
    allocateSessionId: () => soloSid,
    listWorkers: async () => ({ ok: true, enabled: true, activeWorkers: [], recentWorkers: [] }),
    getWorkerStatus: ({ sessionId } = {}) => (sessionId === peerSid
      ? { ok: true, found: true, worker: { sessionId, runId: 'run_stop_peer', status: 'running', phase: 'running', role: 'Peer' } }
      : { ok: true, found: live.has(sessionId), worker: live.get(sessionId) }),
    getSessionDetail: () => ({ ok: false }),
    runWorker({ initialSessionId, parentConversationId, onProgress }) {
      const runId = 'run_stop_solo';
      live.set(initialSessionId, { sessionId: initialSessionId, runId, parentConversationId, status: 'running' });
      onProgress({ runId });
      return new Promise(resolveJob => {
        pending.set(initialSessionId, () => resolveJob({ ok: false, status: 'aborted', sessionId: initialSessionId, code: 'ABORT_ERR', error: 'Aborted by user' }));
      });
    },
    abortWorker({ sessionId, expectedRunId, ownerConversationId }) {
      const worker = live.get(sessionId);
      assert.equal(expectedRunId, worker.runId);
      assert.equal(ownerConversationId, worker.parentConversationId);
      const release = pending.get(sessionId);
      if (!release) return { ok: true, sessionId, signaled: false, inProcess: false };
      pending.delete(sessionId);
      worker.status = 'aborted';
      release();
      return { ok: true, sessionId, signaled: true, inProcess: true };
    }
  };

  const mcp = createExternalAgentMcpServer({ service, dataDir, env: {} });
  recordOwnerClaim({ dataDir, toolName: 'external_worker_run', prompt: 'WORKER_TO_STOP', conversationId: 'conv-stop-owner' });
  const launch = JSON.parse((await mcp.handleToolCall({ name: 'external_worker_run', arguments: { prompt: 'WORKER_TO_STOP', cwd: dataDir, role: 'Solo', async: true, notifyOnComplete: false } })).content[0].text);
  const runId = launch.runId || '';
  createOrUpdateBatch({ dataDir, batchId: 'batch_stop_solo', members: [{ sessionId: soloSid, runId, role: 'Solo' }], until: 'all', ownerConversationId: 'conv-stop-owner', ownerVerified: true, notifyOnComplete: true });
  createOrUpdateBatch({ dataDir, batchId: 'batch_stop_multi', members: [{ sessionId: soloSid, runId, role: 'Solo' }, { sessionId: peerSid, runId: 'run_stop_peer', role: 'Peer' }], until: 'all', ownerConversationId: 'conv-stop-owner', ownerVerified: true, notifyOnComplete: true });

  recordOwnerClaim({ dataDir, toolName: 'external_stop_worker', toolCallId: 'tc_stop_owner', sessionId: soloSid, conversationId: 'conv-stop-owner' });
  const wrongCall = JSON.parse((await mcp.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId: soloSid }, _meta: { toolCallId: 'tc_other' } })).content[0].text);
  assert.equal(wrongCall.code, 'worker-owner-unverified');

  // Missing _meta.toolCallId must NOT consume a claim carrying a non-empty toolCallId
  const missingCallId = JSON.parse((await mcp.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId: soloSid } })).content[0].text);
  assert.equal(missingCallId.code, 'worker-owner-unverified');

  const okStop = JSON.parse((await mcp.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId: soloSid, reason: 'cancelled' }, _meta: { toolCallId: 'tc_stop_owner' } })).content[0].text);
  assert.equal(okStop.aborted, true);
  assert.equal(readBatch({ dataDir, batchId: 'batch_stop_solo' }).state, 'acked');
  assert.equal(readBatch({ dataDir, batchId: 'batch_stop_multi' }).state, 'armed');
  assert.deepEqual(readBatch({ dataDir, batchId: 'batch_stop_multi' }).ackedSessionIds, [soloSid]);
  assert.equal(evaluateBatchWakeup({ dataDir, batchId: 'batch_stop_solo', memberStatuses: { [soloSid]: { status: 'aborted', runId } } }).shouldDispatch, false);

  // When neither hook nor MCP provides a toolCallId, a unique sessionId-only claim still verifies
  const peerSid2 = 'ext_stop_peer_single';
  live.set(peerSid2, { sessionId: peerSid2, runId: 'run_peer_2', parentConversationId: 'conv-stop-owner', status: 'running' });
  pending.set(peerSid2, () => {});
  recordOwnerClaim({ dataDir, toolName: 'external_stop_worker', sessionId: peerSid2, conversationId: 'conv-stop-owner' });
  const hookNoCallIdStop = JSON.parse((await mcp.handleToolCall({ name: 'external_stop_worker', arguments: { sessionId: peerSid2 } })).content[0].text);
  assert.equal(hookNoCallIdStop.aborted, true);
  assert.equal(hookNoCallIdStop.status, 'aborted');
  await mcp.shutdown({ abortActive: true, graceMs: 0, settleTimeoutMs: 500 });
});
