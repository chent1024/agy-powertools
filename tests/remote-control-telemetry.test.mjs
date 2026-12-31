import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { isRemoteControlConversationId, normalizeRemoteTrajectoryPayload } from '../lib/remote-trajectory.mjs';
import { parseRemoteTrajectorySession, parseRemoteTurnToolDetails } from '../lib/session-parser.mjs';
import { startNativeIntegration } from '../lib/native-host.mjs';

const clientSrc = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
const uiSrc = readFileSync(new URL('../lib/native-ui.js', import.meta.url), 'utf8');

const RC_ID = 'rc~inst123~550e8400-e29b-41d4-a716-446655440000';
const RC_SUB_ID = 'rc~inst123~660e8400-e29b-41d4-a716-446655440000';

test('isRemoteControlConversationId validates strict rc~<instance>~<nativeId> format', () => {
  assert.equal(isRemoteControlConversationId(RC_ID), true);
  assert.equal(isRemoteControlConversationId('rc~host_1~conv-99'), true);
  assert.equal(isRemoteControlConversationId('550e8400-e29b-41d4-a716-446655440000'), false);
  assert.equal(isRemoteControlConversationId('rc~~missing'), false);
  assert.equal(isRemoteControlConversationId('rc~inst~../escape'), false);
  assert.equal(isRemoteControlConversationId(''), false);
  assert.equal(isRemoteControlConversationId(null), false);
});

test('parseRemoteTrajectorySession builds complete contextWindow, speed, turns, compaction, progress, and toolDetails from remote trajectory', () => {
  const t0 = 1797155654000;
  const raw = {
    conversationId: RC_ID,
    projectId: 'proj-rc',
    workspaces: [{
      folderUri: 'file:///home/dev/remote-repo',
      gitRootUri: 'file:///home/dev/remote-repo',
      repoName: 'remote-repo',
      recordedBranch: 'main'
    }],
    taskMarkdown: '- [x] Inspect telemetry\n- [/] Implement stream\n- [ ] Ship fix\n',
    taskUpdatedAtMs: t0 + 9000,
    steps: [
      { stepIndex: 0, type: 'USER_INPUT', content: 'Analyze Remote Control performance', createdMs: t0 },
      {
        stepIndex: 1,
        type: 'PLANNER_RESPONSE',
        content: 'Reading files first.',
        generatorModel: 1532,
        createdMs: t0 + 200,
        viewableMs: t0 + 1700,
        finishedMs: t0 + 3700,
        completedMs: t0 + 3700,
        toolCalls: [
          { id: 'call_1', name: 'read_file', argumentsJson: JSON.stringify({ Path: '/home/dev/remote-repo/index.js' }) },
          { id: 'call_2', name: 'update_steps', argumentsJson: JSON.stringify({ steps: [{ title: 'Inspect telemetry', status: 'done' }, { title: 'Implement stream', status: 'in_progress' }] }) }
        ]
      },
      { stepIndex: 2, type: 'GENERIC', status: 3, toolCallId: 'call_1', toolName: 'read_file', content: 'Analyzed index.js', startedMs: t0 + 3710, completedMs: t0 + 3910 },
      { stepIndex: 3, type: 'GENERIC', status: 3, toolCallId: 'call_2', toolName: 'update_steps', content: 'OK', startedMs: t0 + 3910, completedMs: t0 + 3920 },
      {
        stepIndex: 4,
        type: 'PLANNER_RESPONSE',
        content: 'All done with the analysis.',
        generatorModel: 1532,
        createdMs: t0 + 4000,
        viewableMs: t0 + 5000,
        finishedMs: t0 + 7000,
        completedMs: t0 + 7000
      }
    ],
    generatorMetadata: [
      {
        executionId: 'exec-1',
        stepIndices: [1, 2, 3],
        modelEnum: 1532,
        modelDisplayName: 'Gemini Neon (High)',
        responseModel: 'gemini-4-neon-high',
        inputTokens: 12000,
        cacheReadTokens: 8000,
        outputTokens: 400,
        thinkingTokens: 120,
        responseTokens: 280,
        apiProvider: 24,
        requestId: 'req-1',
        retries: 0,
        ttftMs: 1500,
        streamingMs: 2000,
        context: {
          usedTokens: 20000,
          maxTokens: 1000000,
          categories: [{ key: 'group-0', label: 'System', tokens: 8000, children: [{ label: 'Rules', tokens: 8000 }] }]
        }
      },
      {
        executionId: 'exec-1',
        stepIndices: [4],
        modelEnum: 1532,
        modelDisplayName: 'Gemini Neon (High)',
        responseModel: 'gemini-4-neon-high',
        inputTokens: 2000,
        cacheReadTokens: 20400,
        outputTokens: 600,
        thinkingTokens: 100,
        responseTokens: 500,
        apiProvider: 24,
        requestId: 'req-2',
        retries: 1,
        retryErrors: ['stream idle timeout'],
        ttftMs: 1000,
        streamingMs: 2000,
        context: {
          usedTokens: 22400,
          maxTokens: 1000000,
          categories: [{ key: 'group-0', label: 'System', tokens: 8000, children: [] }]
        }
      }
    ]
  };

  const parsed = parseRemoteTrajectorySession(RC_ID, raw);
  assert.equal(parsed.conversationId, RC_ID);
  assert.equal(parsed.modelName, 'Gemini Neon (High)');
  assert.equal(parsed.workspace?.name, 'remote-repo');
  assert.equal(parsed.workspaceDetails?.recordedBranch, 'main');
  assert.equal(parsed.turns.length, 1);
  assert.equal(parsed.turns[0].status, 'complete');
  assert.equal(parsed.turns[0].toolCallCount, 2);
  assert.equal(parsed.telemetry.requestCount, 2);
  assert.equal(parsed.telemetry.inputTokens, 14000);
  assert.equal(parsed.telemetry.cacheReadTokens, 28400);
  assert.equal(parsed.telemetry.outputTokens, 1000);
  assert.equal(parsed.telemetry.thinkingTokens, 220);
  assert.ok(parsed.telemetry.tps > 200, `expected realistic TPS > 200, got ${parsed.telemetry.tps}`);
  assert.ok(parsed.telemetry.latestTps > 200);
  assert.equal(parsed.contextWindow.usedTokens, 22400);
  assert.equal(parsed.contextWindow.maxTokens, 1000000);
  assert.equal(parsed.contextWindow.categories[0].label, 'System');
  assert.equal(parsed.progress.tasks.length, 3);
  assert.equal(parsed.progress.completed, 1);

  const details = parseRemoteTurnToolDetails(RC_ID, 0, raw);
  assert.equal(details.ok, true);
  assert.equal(details.toolCount, 2);
  assert.ok(details.toolGroups.length >= 1);
});

test('Issue #936: a remote request without its own metadata keeps its place among the others', () => {
  const planner = stepIndex => ({ stepIndex, type: 'PLANNER_RESPONSE', content: 'Answer', modelUsage: { model: 1530, inputTokens: stepIndex * 100, outputTokens: 10, requestId: `req-${stepIndex}` } });
  const { database } = normalizeRemoteTrajectoryPayload(RC_ID, {
    conversationId: RC_ID,
    steps: [planner(2), planner(6), planner(9)],
    generatorMetadata: [{ stepIndices: [6], modelEnum: 1530, inputTokens: 600, outputTokens: 10, requestId: 'req-6' }]
  });
  assert.deepEqual(database.generations.map(gen => gen.stepIndices), [[2], [6], [9]]);
});

test('normalizeRemoteTrajectoryPayload falls back cleanly when chatModel metadata is stripped (PROD_UI) and handles compaction checkpoints', () => {
  const t0 = 1797155700000;
  const raw = {
    conversationId: RC_ID,
    steps: [
      { stepIndex: 0, type: 'USER_INPUT', content: 'First prompt', createdMs: t0 },
      {
        stepIndex: 1,
        type: 'PLANNER_RESPONSE',
        content: 'First answer',
        generatorModel: 1530,
        createdMs: t0 + 100,
        viewableMs: t0 + 600,
        finishedMs: t0 + 1600,
        completedMs: t0 + 1600,
        modelUsage: {
          model: 1530,
          inputTokens: 15000,
          cacheReadTokens: 5000,
          outputTokens: 300,
          thinkingOutputTokens: 50,
          responseOutputTokens: 250,
          apiProvider: 24,
          requestId: 'msg-fallback-1'
        }
      },
      { stepIndex: 2, type: 'CHECKPOINT', status: 3, isCompaction: true, summaryTokens: 1800, createdMs: t0 + 2000, completedMs: t0 + 3000 }
    ],
    // Stripped PROD_UI generatorMetadata with no chatModel token fields
    generatorMetadata: [
      { executionId: 'e1', stepIndices: [1], modelEnum: 1530 }
    ]
  };

  const { database } = normalizeRemoteTrajectoryPayload(RC_ID, raw);
  assert.equal(database.generations.length, 1);
  assert.equal(database.generations[0].inputTokens, 15000);
  assert.equal(database.generations[0].cacheReadTokens, 5000);
  assert.equal(database.generations[0].outputTokens, 300);
  assert.equal(database.generations[0].ttftMs, 500);
  assert.equal(database.generations[0].streamingMs, 1000);
  assert.deepEqual(database.checkpointSteps, [2]);
  assert.deepEqual(database.latestCheckpoint, { stepIndex: 2, summaryTokens: 1800 });

  const parsed = parseRemoteTrajectorySession(RC_ID, raw);
  assert.equal(parsed.telemetry.outputTokens, 300);
  assert.equal(parsed.telemetry.tps, 300);
  assert.equal(parsed.contextWindow.compactedPending, true);
  assert.equal(parsed.contextWindow.preCompactUsedTokens, 20000);
});

test('native-client ensureRemoteTrajectory and fetchRemoteTrajectory stream BigInt protobuf snapshots, debounce updates, and dispose cleanly', async () => {
  const createdStreams = [];
  const summaries = {
    [RC_ID]: {
      status: 2,
      stepCount: 2,
      lastModifiedTime: { seconds: 1797155660n },
      trajectoryMetadata: {
        projectId: 'proj-rc',
        workspaces: [{ workspaceFolderAbsoluteUri: 'file:///srv/app', branchName: 'feat/rc' }]
      }
    },
    [RC_SUB_ID]: {
      status: 1,
      stepCount: 2,
      parentConversationId: RC_ID,
      lastModifiedTime: { seconds: 1797155665n }
    }
  };
  const makeState = (cid, outTokens) => ({
    status: 2,
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        {
          type: 14,
          status: 3,
          metadata: { createdAt: { seconds: 1797155654n, nanos: 0 }, sourceTrajectoryStepInfo: { stepIndex: 0 } },
          step: { case: 'userInput', value: { userResponse: `Run on ${cid}` } }
        },
        {
          type: 15,
          status: 3,
          metadata: {
            createdAt: { seconds: 1797155655n, nanos: 0 },
            viewableAt: { seconds: 1797155656n, nanos: 0 },
            finishedGeneratingAt: { seconds: 1797155658n, nanos: 0 },
            completedAt: { seconds: 1797155658n, nanos: 0 },
            generatorModel: 1532,
            sourceTrajectoryStepInfo: { stepIndex: 1 }
          },
          step: { case: 'plannerResponse', value: { response: 'Done!', toolCalls: [] } }
        }
      ],
      generatorMetadatasInSlice: [
        {
          executionId: 'ex-1',
          stepIndices: [1],
          metadata: {
            case: 'chatModel',
            value: {
              model: 1532,
              modelDisplayName: 'Gemini Neon (High)',
              responseModel: 'gemini-4-neon-high',
              retries: 0,
              retryInfos: [],
              customMetadata: { request_id: `req-${cid}-${outTokens}` },
              usage: {
                model: 1532,
                inputTokens: 10000n,
                cacheReadTokens: 5000n,
                outputTokens: BigInt(outTokens),
                thinkingOutputTokens: 50n,
                responseOutputTokens: BigInt(outTokens - 50),
                apiProvider: 24
              },
              chatStartMetadata: {
                contextWindowMetadata: {
                  estimatedTokensUsed: 15000n,
                  maxContextTokens: 1000000n
                }
              },
              timeToFirstToken: { seconds: 1n, nanos: 0 },
              streamingDuration: { seconds: 2n, nanos: 0 }
            }
          }
        }
      ]
    }
  });

  const service = {
    forkConversation: async () => ({}),
    createAgentStateProviderForConvo(cid, opts) {
      let currentState = null;
      const listeners = new Set();
      const record = { cid, opts, disposed: false, emit(st) { currentState = st; for (const fn of listeners) fn(st); } };
      createdStreams.push(record);
      return {
        getState: () => currentState,
        onDidChange: fn => {
          listeners.add(fn);
          return { dispose: () => listeners.delete(fn) };
        },
        dispose: () => { record.disposed = true; listeners.clear(); }
      };
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = {
    '__reactFiber$rc': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
    }
  };
  const ctx = vm.createContext({
    location: { pathname: `/c/${RC_ID}`, search: '' },
    document: { querySelector: () => rootEl, querySelectorAll: () => [] },
    setTimeout,
    clearTimeout
  });
  vm.runInContext(clientSrc, ctx);
  const adapter = ctx.__agyNativeAdapter;

  let notifyCount = 0;
  assert.equal(adapter.ensureRemoteTrajectory(RC_ID, () => { notifyCount++; }), null);
  assert.equal(createdStreams.length, 1);
  assert.equal(createdStreams[0].cid, RC_ID);
  assert.equal(createdStreams[0].opts.trajectoryVerbosity, 1);
  assert.equal(createdStreams[0].opts.initialStepsSlice.startIndex, 0);
  assert.equal(createdStreams[0].opts.initialGeneratorMetadatasSlice.startIndex, 0);

  // First emitted state publishes immediately and parses cleanly via parseRemoteTrajectorySession
  createdStreams[0].emit(makeState(RC_ID, 250));
  assert.equal(notifyCount, 1);
  const snap1 = adapter.ensureRemoteTrajectory(RC_ID);
  assert.ok(snap1?.rev > 0);
  const parsed = parseRemoteTrajectorySession(RC_ID, snap1.data);
  assert.equal(parsed.contextWindow.usedTokens, 15000);
  assert.equal(parsed.contextWindow.maxTokens, 1000000);
  assert.equal(parsed.telemetry.outputTokens, 250);
  assert.equal(parsed.workspace?.name, 'app');
  assert.equal(parsed.workspaceDetails?.recordedBranch, 'feat/rc');

  // One-shot fetchRemoteTrajectory for a child rc~ subagent resolves and immediately disposes its stream
  const subPromise = adapter.fetchRemoteTrajectory(RC_SUB_ID, { timeoutMs: 1000 });
  assert.equal(createdStreams.length, 2);
  createdStreams[1].emit(makeState(RC_SUB_ID, 120));
  const subSnap = await subPromise;
  assert.equal(createdStreams[1].disposed, true);
  assert.equal(parseRemoteTrajectorySession(RC_SUB_ID, subSnap.data).telemetry.outputTokens, 120);

  // Switching away to a local UUID disposes the active remote stream
  adapter.stopRemoteTrajectory();
  assert.equal(createdStreams[0].disposed, true);

  adapter.dispose();
});

test('startNativeIntegration ingests Remote Control trajectory for state, rev caching, turn.toolDetails, and subagents.stats without local files', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-rc-host-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const portFile = join(dataDir, 'DevToolsActivePort');
  writeFileSync(portFile, '54998');
  const origin = 'https://127.0.0.1:54998';
  const target = { id: 'hub', type: 'page', url: `${origin}/c/${RC_ID}`, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54998/devtools/page/hub' };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => [target] }));

  let receive;
  let reqSeq = 0;
  const replies = new Map();
  const replyChunks = new Map();
  const sendRpc = async (method, payload) => {
    const id = ++reqSeq;
    await receive({
      method: 'Runtime.bindingCalled',
      params: { name: '__agyPowertoolsHost', executionContextId: 1, payload: JSON.stringify({ ...payload, id, method }) }
    });
    return replies.get(id);
  };

  const host = startNativeIntegration({
    dataDir,
    portFile,
    wsl: false,
    settings: { get: () => ({ enabled: true, pricingMode: 'standard' }) },
    onStatus() {},
    discover: async () => [],
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(fn) { receive = fn; },
      async send(method, params = {}) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
        if (method === 'Runtime.enable') {
          await receive({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
        }
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 's1' };
        if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
          return { result: { value: { isHub: true, hasRoot: true } } };
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          vm.runInNewContext(params.expression, { __agyPowertoolsReceive: (id, value) => replies.set(id, JSON.parse(JSON.stringify(value))) });
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceiveChunk?.(')) {
          vm.runInNewContext(params.expression, {
            __agyPowertoolsReceiveChunk: (id, index, total, chunk) => {
              let slot = replyChunks.get(id);
              if (!slot || slot.total !== total) { slot = { total, received: 0, parts: new Array(total) }; replyChunks.set(id, slot); }
              slot.parts[index] = chunk;
              slot.received += 1;
              if (slot.received >= slot.total) {
                replyChunks.delete(id);
                replies.set(id, JSON.parse(slot.parts.join('')));
              }
              return 'ok';
            }
          });
          return { result: { value: 'ok' } };
        }
        return { result: { value: null } };
      }
    })
  });
  t.after(() => host());
  await host.ready;

  const t0 = 1797155800000;
  const rcPayload = {
    rev: 1,
    data: {
      conversationId: RC_ID,
      workspaces: [{ folderUri: 'file:///srv/remote-app', recordedBranch: 'main' }],
      steps: [
        { stepIndex: 0, type: 'USER_INPUT', content: 'Check remote status', createdMs: t0 },
        {
          stepIndex: 1,
          type: 'PLANNER_RESPONSE',
          content: 'Checking remote files.',
          generatorModel: 1532,
          createdMs: t0 + 100,
          viewableMs: t0 + 600,
          finishedMs: t0 + 1600,
          completedMs: t0 + 1600,
          toolCalls: [{ id: 'tc-1', name: 'read_file', argumentsJson: JSON.stringify({ Path: '/srv/remote-app/README.md' }) }]
        },
        { stepIndex: 2, type: 'GENERIC', status: 3, toolCallId: 'tc-1', toolName: 'read_file', content: 'Read README.md', startedMs: t0 + 1610, completedMs: t0 + 1710 }
      ],
      generatorMetadata: [{
        executionId: 'e1',
        stepIndices: [1, 2],
        modelEnum: 1532,
        modelDisplayName: 'Gemini Neon (High)',
        responseModel: 'gemini-4-neon-high',
        inputTokens: 8000,
        cacheReadTokens: 4000,
        outputTokens: 350,
        thinkingTokens: 50,
        responseTokens: 300,
        ttftMs: 500,
        streamingMs: 1000,
        context: { usedTokens: 12000, maxTokens: 1000000, categories: [] }
      }]
    }
  };

  // 1. First state RPC ingests remoteTrajectory and returns full telemetry + priced cost
  const st1 = await sendRpc('state', { conversationId: RC_ID, remoteTrajectory: rcPayload });
  assert.equal(st1.conversationId, RC_ID);
  assert.equal(st1.modelName, 'Gemini Neon (High)');
  assert.equal(st1.contextWindow.usedTokens, 12000);
  assert.equal(st1.contextWindow.maxTokens, 1000000);
  assert.equal(st1.telemetry.outputTokens, 350);
  assert.equal(st1.turns.length, 1);
  assert.equal(st1.turns[0].toolCallCount, 1);
  assert.ok(st1.stateRev > 0);

  // 2. Second state RPC with knownRev and no remoteTrajectory hits cached remote snapshot -> unchanged
  const st2 = await sendRpc('state', { conversationId: RC_ID, knownRev: st1.stateRev });
  assert.equal(st2.unchanged, true);
  assert.equal(st2.stateRev, st1.stateRev);

  // 3. turn.toolDetails serves from cached remote trajectory snapshot
  const td = await sendRpc('turn.toolDetails', { conversationId: RC_ID, stepIndexStart: 0 });
  assert.equal(td.ok, true);
  assert.equal(td.toolCount, 1);
  assert.ok(td.toolGroups.length >= 1);

  // 4. subagents.stats parses rc~ child trajectories passed via remoteTrajectories
  const subStats = await sendRpc('subagents.stats', {
    conversationIds: [RC_SUB_ID],
    remoteTrajectories: { [RC_SUB_ID]: { rev: 1, data: { ...rcPayload.data, conversationId: RC_SUB_ID } } }
  });
  assert.ok(subStats.items[RC_SUB_ID], 'expected subagent stats for rc~ subagent');
  assert.equal(subStats.items[RC_SUB_ID].contextWindow.usedTokens, 12000);
  assert.equal(subStats.items[RC_SUB_ID].telemetry.outputTokens, 350);
});

test('native-client fits huge long Remote Control trajectories under the 512KB host binding budget without losing telemetry or progress', () => {
  const summaries = {
    [RC_ID]: {
      status: 1,
      stepCount: 900,
      lastModifiedTime: { seconds: 1797159999n }
    }
  };
  const bigText = 'x'.repeat(5000);
  const stepsInSlice = [];
  const generatorMetadatasInSlice = [];
  const tBase = 1797150000n;
  for (let turn = 0; turn < 180; turn++) {
    const baseIdx = turn * 4;
    stepsInSlice.push(
      {
        type: 14,
        status: 3,
        metadata: { createdAt: { seconds: tBase + BigInt(turn * 10), nanos: 0 }, sourceTrajectoryStepInfo: { stepIndex: baseIdx } },
        step: { case: 'userInput', value: { userResponse: `Turn ${turn}: ${bigText}` } }
      },
      {
        type: 15,
        status: 3,
        metadata: {
          createdAt: { seconds: tBase + BigInt(turn * 10 + 1), nanos: 0 },
          viewableAt: { seconds: tBase + BigInt(turn * 10 + 2), nanos: 0 },
          finishedGeneratingAt: { seconds: tBase + BigInt(turn * 10 + 4), nanos: 0 },
          completedAt: { seconds: tBase + BigInt(turn * 10 + 4), nanos: 0 },
          generatorModel: 1532,
          sourceTrajectoryStepInfo: { stepIndex: baseIdx + 1 }
        },
        step: {
          case: 'plannerResponse',
          value: {
            response: `Answer ${turn}: ${bigText}`,
            toolCalls: [
              { id: `w-${turn}`, name: 'write_file', argumentsJson: JSON.stringify({ Path: `/srv/repo/file_${turn}.py`, Content: bigText }) },
              ...(turn === 179 ? [{ id: 'steps-final', name: 'update_steps', argumentsJson: JSON.stringify({ steps: [{ title: 'Keep long RC telemetry alive', status: 'done' }] }) }] : [])
            ]
          }
        }
      },
      {
        type: 3,
        status: 3,
        metadata: {
          toolCall: { id: `w-${turn}`, name: 'write_file' },
          toolSummary: `Wrote file_${turn}.py`,
          startedAt: { seconds: tBase + BigInt(turn * 10 + 4), nanos: 0 },
          completedAt: { seconds: tBase + BigInt(turn * 10 + 5), nanos: 0 },
          sourceTrajectoryStepInfo: { stepIndex: baseIdx + 2 }
        },
        step: { case: 'generic', value: {} }
      }
    );
    generatorMetadatasInSlice.push({
      executionId: `ex-${turn}`,
      stepIndices: [baseIdx + 1, baseIdx + 2],
      metadata: {
        case: 'chatModel',
        value: {
          model: 1532,
          modelDisplayName: 'Gemini Neon (High)',
          responseModel: 'gemini-4-neon-high',
          retries: 0,
          retryInfos: [],
          customMetadata: { request_id: `req-long-${turn}` },
          usage: {
            model: 1532,
            inputTokens: 1000n,
            cacheReadTokens: BigInt(9000 + turn * 500),
            outputTokens: 200n,
            thinkingOutputTokens: 50n,
            responseOutputTokens: 150n,
            apiProvider: 24
          },
          chatStartMetadata: {
            contextWindowMetadata: {
              estimatedTokensUsed: BigInt(10000 + turn * 500),
              maxContextTokens: 1000000n,
              tokenBreakdown: { groups: [{ name: 'Messages', estimatedTokens: BigInt(10000 + turn * 500), items: [] }] }
            }
          },
          timeToFirstToken: { seconds: 1n, nanos: 0 },
          streamingDuration: { seconds: 2n, nanos: 0 }
        }
      }
    });
  }

  let emitState;
  const service = {
    forkConversation: async () => ({}),
    createAgentStateProviderForConvo() {
      let current = null;
      const listeners = new Set();
      emitState = st => { current = st; for (const fn of listeners) fn(st); };
      return {
        getState: () => current,
        onDidChange: fn => { listeners.add(fn); return { dispose: () => listeners.delete(fn) }; },
        dispose() { listeners.clear(); }
      };
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = {
    '__reactFiber$rc': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
    }
  };
  const ctx = vm.createContext({
    location: { pathname: `/c/${RC_ID}`, search: '' },
    document: { querySelector: () => rootEl, querySelectorAll: () => [] },
    setTimeout,
    clearTimeout
  });
  vm.runInContext(clientSrc, ctx);
  const adapter = ctx.__agyNativeAdapter;

  adapter.ensureRemoteTrajectory(RC_ID);
  emitState({ status: 1, trajectorySlice: { stepsSlice: { startIndex: 0 }, stepsInSlice, generatorMetadatasInSlice } });
  const snap = adapter.ensureRemoteTrajectory(RC_ID);
  assert.ok(snap?.data, 'expected serialized remote trajectory snapshot');

  const serializedLen = JSON.stringify({ id: 1, method: 'state', conversationId: RC_ID, remoteTrajectory: { rev: snap.rev, data: snap.data } }).length;
  assert.ok(serializedLen <= 524288, `expected RPC payload <= 524288 chars, got ${serializedLen}`);

  const parsed = parseRemoteTrajectorySession(RC_ID, snap.data);
  assert.equal(parsed.turns.length, 180);
  assert.equal(parsed.telemetry.requestCount, 180);
  assert.equal(parsed.telemetry.outputTokens, 180 * 200);
  assert.equal(parsed.telemetry.cacheReadTokens, 180 * 9000 + (179 * 180 / 2) * 500);
  assert.equal(parsed.contextWindow.usedTokens, 10000 + 179 * 500);
  assert.equal(parsed.contextWindow.maxTokens, 1000000);
  assert.equal(parsed.progress.tasks.length, 1);
  assert.equal(parsed.progress.tasks[0].title, 'Keep long RC telemetry alive');

  adapter.dispose();
});

function longRemoteState(turns, replyText) {
  const at = s => ({ seconds: 1797150000n + BigInt(s), nanos: 0 });
  const stepsInSlice = [];
  const generatorMetadatasInSlice = [];
  for (let turn = 0; turn < turns; turn++) {
    stepsInSlice.push(
      { type: 14, status: 3, metadata: { createdAt: at(turn * 10), sourceTrajectoryStepInfo: { stepIndex: turn * 2 } }, step: { case: 'userInput', value: { userResponse: `Turn ${turn}: ${'q'.repeat(300)}` } } },
      { type: 15, status: 3, metadata: { createdAt: at(turn * 10 + 1), completedAt: at(turn * 10 + 4), generatorModel: 1532, sourceTrajectoryStepInfo: { stepIndex: turn * 2 + 1 } }, step: { case: 'plannerResponse', value: { response: replyText } } }
    );
    generatorMetadatasInSlice.push({
      executionId: `ex-${turn}`,
      stepIndices: [turn * 2 + 1],
      metadata: { case: 'chatModel', value: {
        model: 1532, modelDisplayName: 'Gemini Neon (High)', responseModel: 'gemini-4-neon-high', customMetadata: { request_id: `req-${turn}` },
        usage: { model: 1532, inputTokens: 1000n, cacheReadTokens: 9000n, outputTokens: 200n, apiProvider: 24 },
        chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 10000n, maxContextTokens: 1000000n, tokenBreakdown: { groups: [{ name: 'Messages', estimatedTokens: 10000n, items: [] }] } } }
      } }
    });
  }
  return { status: 1, trajectorySlice: { stepsSlice: { startIndex: 0 }, stepsInSlice, generatorMetadatasInSlice } };
}

function serializeLongRemote(state) {
  const provider = { getState: () => state, onDidChange: () => ({ dispose() {} }), dispose() {} };
  const service = { forkConversation: async () => ({}), createAgentStateProviderForConvo: () => provider };
  const store = { getState: () => ({ trajectorySummaries: { summaries: { [RC_ID]: { status: 1 } } }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = { '__reactFiber$rc': { tag: 10, type: {}, memoizedProps: { value: { store } }, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } } };
  const ctx = vm.createContext({ location: { pathname: `/c/${RC_ID}`, search: '' }, document: { querySelector: () => rootEl, querySelectorAll: () => [] }, setTimeout, clearTimeout });
  vm.runInContext(clientSrc, ctx);
  const { data } = ctx.__agyNativeAdapter.ensureRemoteTrajectory(RC_ID);
  ctx.__agyNativeAdapter.dispose();
  return JSON.parse(JSON.stringify(data));
}

test('Issue #936: remote context categories are read from numTokens', () => {
  const state = longRemoteState(1, 'Done');
  const chat = state.trajectorySlice.generatorMetadatasInSlice[0].metadata.value.chatStartMetadata;
  chat.contextWindowMetadata.tokenBreakdown.groups = [{ name: 'Messages', numTokens: 7000n, children: [{ name: 'User', numTokens: 2000n }] }, { name: 'Skills', numTokens: 3000n, children: [] }];
  const snapshot = serializeLongRemote(state);
  const categories = parseRemoteTrajectorySession(RC_ID, snapshot.data ?? snapshot).contextWindow.categories;
  assert.deepEqual(categories.filter(item => item.key !== 'free').map(item => [item.label, item.tokens, item.children.map(child => [child.label, child.reportedTokens])]), [['Messages', 7000, [['User', 2000]]], ['Skills', 3000, []]]);
});

test('trimming a long Remote Control trajectory keeps every turn complete and titled, and flags one that still cannot fit', () => {
  const trimmed = serializeLongRemote(longRemoteState(400, 'x'.repeat(1500)));
  assert.equal(trimmed.oversized, undefined);
  assert.ok(JSON.stringify(trimmed).length <= 460000);
  const parsed = parseRemoteTrajectorySession(RC_ID, trimmed);
  assert.equal(parsed.turns.length, 400);
  assert.ok(parsed.turns.every((turn, i) => turn.status === 'complete' && turn.prompt.startsWith(`Turn ${i}:`)));
  assert.equal(parsed.telemetry.requestCount, 400);
  assert.equal(parsed.telemetry.outputTokens, 400 * 200);

  assert.equal(serializeLongRemote(longRemoteState(1500, 'x'.repeat(1500))).oversized, true);
});

function mountRemoteUi(t, { snapshots, subagents = [], onRequest = () => {} }) {
  const makeEl = () => ({ dataset: {}, style: { setProperty() {}, removeProperty() {} }, className: '', isConnected: true, remove() {}, append() {}, insertBefore() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  const requests = [];
  const intervals = [];
  let clockOffset = 0;
  const settings = { enabled: true, subagentTelemetry: true };
  const ctx = vm.createContext({
    console, AbortController,
    Date: class extends Date { static now() { return Date.now() + clockOffset; } },
    setTimeout: () => 1, clearTimeout() {}, setInterval: (fn, ms) => intervals.push({ fn, ms }), clearInterval() {},
    location: { pathname: `/c/${RC_ID}` },
    React: { createElement: () => null, Fragment: 'fragment', useSyncExternalStore: (_, get) => get(), Component: class {} },
    ReactDOM: { createRoot: () => ({ render() {}, unmount() {} }) },
    HC: () => null, IC: () => null, JC: () => null, Uy: () => null,
    MutationObserver: class { observe() {} disconnect() {} },
    window: { addEventListener() {}, removeEventListener() {} },
    document: { head: makeEl(), body: makeEl(), documentElement: makeEl(), title: '', querySelector: () => null, querySelectorAll: () => [], createElement: makeEl, addEventListener() {} },
    __agyInitialSettings: settings,
    __agyNativeAdapter: {
      isRemoteControlConversationId: id => String(id).startsWith('rc~'),
      ensureRemoteTrajectory: id => snapshots[id] || null,
      fetchRemoteTrajectory: async id => snapshots[id] || null,
      stopRemoteTrajectory() {},
      subagents: id => id === RC_ID ? subagents : [],
      wrap: el => el, executionState: () => null, capabilities: () => ({}),
      setEnabled() {}, setStageUpdates() {}, setEfficientIO() {}, setContextLimit() {}, setSidebarProjectLimit() {}, dispose() {}
    },
    __agyPowertoolsHost: raw => {
      const msg = JSON.parse(raw);
      requests.push({ ...msg, size: raw.length });
      onRequest(msg);
      const reply = msg.method === 'settings.get' ? settings
        : msg.method === 'state' ? { conversationId: msg.conversationId, turns: [], requests: [], telemetry: { stepCount: 1 } }
        : msg.method === 'subagents.stats' ? { items: {} } : {};
      ctx.__agyPowertoolsReceive(msg.id, reply);
    }
  });
  vm.runInContext(uiSrc, ctx);
  t.after(() => ctx.__agyPowertools.dispose());
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
  return {
    settle,
    // Idle conversations are fetched at most every six seconds.
    poll: async () => { clockOffset += 7000; for (const { fn, ms } of intervals) if (ms === 2000) fn(); await settle(); },
    sent: method => requests.filter(msg => msg.method === method)
  };
}

test('an oversized Remote Control snapshot is left out so state requests keep working', async t => {
  const ui = mountRemoteUi(t, { snapshots: { [RC_ID]: { rev: 1, data: { steps: [{}], oversized: true } } } });
  await ui.settle();
  await ui.poll();
  const states = ui.sent('state').filter(msg => msg.conversationId === RC_ID);
  assert.ok(states.length > 0);
  assert.ok(states.every(msg => !msg.remoteTrajectory));
});

test('a Remote Control snapshot is sent again after its state request fails', async t => {
  let fail = true;
  const ui = mountRemoteUi(t, {
    snapshots: { [RC_ID]: { rev: 1, data: { steps: [{ stepIndex: 0 }] } } },
    onRequest: msg => {
      if (msg.method === 'state' && msg.remoteTrajectory && fail) { fail = false; throw new Error('host unavailable'); }
    }
  });
  await ui.settle();
  for (let i = 0; i < 3; i++) await ui.poll();
  assert.equal(ui.sent('state').filter(msg => msg.remoteTrajectory?.rev === 1).length, 2);
});

test('Remote Control subagent snapshots share one request without exceeding the host payload limit', async t => {
  const ids = ['a', 'b', 'c'].map(name => `${RC_SUB_ID}${name}`);
  const snapshots = Object.fromEntries(ids.map(id => [id, { rev: 1, data: { steps: [{ content: 'x'.repeat(300000) }] } }]));
  const ui = mountRemoteUi(t, { snapshots, subagents: ids.map((id, i) => ({ id, title: id, status: 'completed', stepCount: 1, createdAtMs: i + 1 })) });
  await ui.settle();
  for (let i = 0; i < 4; i++) await ui.poll();
  const batches = ui.sent('subagents.stats');
  assert.ok(batches.every(msg => msg.size <= 524288));
  assert.deepEqual([...new Set(batches.flatMap(msg => Object.keys(msg.remoteTrajectories || {})))].sort(), ids);
});

test('Issue #845: ensureRemoteTrajectory waits for native load, skips executorMetadatas, and releases stream once idle', () => {
  const createdStreams = [];
  let nativeState = { conversationId: RC_ID, status: 0 };
  const nativeListeners = new Set();
  const nativeProvider = { getState: () => nativeState, onDidChange: fn => { nativeListeners.add(fn); return { dispose: () => nativeListeners.delete(fn) }; } };
  const summaries = { [RC_ID]: { status: 1, stepCount: 2, lastModifiedTime: { seconds: 1797156000n } } };
  const service = {
    forkConversation: async () => ({}),
    createAgentStateProviderForConvo(cid, opts) {
      let current = null;
      const listeners = new Set();
      const rec = { cid, opts, disposed: false, emit(st) { current = st; for (const fn of listeners) fn(st); } };
      createdStreams.push(rec);
      return { getState: () => current, onDidChange: fn => { listeners.add(fn); return { dispose: () => listeners.delete(fn) }; }, dispose: () => { rec.disposed = true; listeners.clear(); } };
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = {
    '__reactFiber$rc': {
      tag: 10, type: {}, memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: nativeProvider } } } },
      return: { tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } }
    }
  };
  const ctx = vm.createContext({ location: { pathname: `/c/${RC_ID}`, search: '' }, document: { querySelector: () => rootEl, querySelectorAll: () => [] }, setTimeout, clearTimeout });
  vm.runInContext(clientSrc, ctx);
  const adapter = ctx.__agyNativeAdapter;

  let notified = 0;
  assert.equal(adapter.isRemoteTrajectoryWaitingForNative(RC_ID), true);
  assert.equal(adapter.ensureRemoteTrajectory(RC_ID, () => { notified++; }), null);
  assert.equal(createdStreams.length, 0);

  nativeState = {
    conversationId: RC_ID, status: 1,
    trajectorySlice: { stepsSlice: { startIndex: 0 }, stepsInSlice: [{ type: 14, status: 3, step: { case: 'userInput', value: { userResponse: 'Hi' } } }], generatorMetadatasInSlice: [] }
  };
  for (const fn of [...nativeListeners]) fn(nativeState);
  assert.equal(notified, 1);
  assert.equal(adapter.isRemoteTrajectoryWaitingForNative(RC_ID), false);

  assert.ok(adapter.ensureRemoteTrajectory(RC_ID, () => { notified++; })?.data);
  assert.equal(createdStreams.length, 1);
  assert.equal(createdStreams[0].opts.initialExecutorMetadatasSlice?.startIndex, 0);
  assert.equal(createdStreams[0].opts.initialExecutorMetadatasSlice?.endIndexExclusive, 0);
  assert.equal(typeof createdStreams[0].opts.onError, 'function');

  createdStreams[0].emit({ ...nativeState, fullyIdle: true });
  assert.equal(createdStreams[0].disposed, true);
  assert.ok(adapter.ensureRemoteTrajectory(RC_ID)?.data);
  assert.equal(createdStreams.length, 1);
  adapter.dispose();
});

test('Issue #845: Remote Control stream error disposes immediately, cools down, and never falls back to getCascadeTrajectory', async () => {
  let streamCalls = 0, fullFetchCalls = 0;
  const disposedFlags = [];
  const service = {
    forkConversation: async () => ({}),
    async getCascadeTrajectory() { fullFetchCalls++; return { trajectory: { steps: [] } }; },
    createAgentStateProviderForConvo(cid, opts) {
      streamCalls++;
      const idx = disposedFlags.push(false) - 1;
      queueMicrotask(() => opts.onError?.('DATA_CHANNEL_ERROR'));
      return { getState: () => null, onDidChange: () => ({ dispose() {} }), dispose: () => { disposedFlags[idx] = true; } };
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries: {} }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = { '__reactFiber$rc': { tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } } };
  const ctx = vm.createContext({ location: { pathname: `/c/${RC_ID}`, search: '' }, document: { querySelector: () => rootEl, querySelectorAll: () => [] }, setTimeout, clearTimeout });
  vm.runInContext(clientSrc, ctx);
  const adapter = ctx.__agyNativeAdapter;

  assert.equal(await adapter.fetchRemoteTrajectory(RC_SUB_ID, { timeoutMs: 2500 }), null);
  assert.equal(streamCalls, 1);
  assert.equal(disposedFlags[0], true);
  assert.equal(fullFetchCalls, 0);
  assert.equal(await adapter.fetchRemoteTrajectory(RC_SUB_ID, { timeoutMs: 2500 }), null);
  assert.equal(streamCalls, 1);
  adapter.dispose();
});

test('Issue #845: native-ui skips rc~ pointerdown/navigation prefetch and fetches rc~ subagents serially with early stop', async t => {
  const fetchCalls = [];
  let inFlight = 0, maxInFlight = 0;
  const docListeners = new Map(), routerListeners = new Map();
  const makeEl = () => ({ dataset: {}, style: { setProperty() {}, removeProperty() {} }, className: '', isConnected: true, remove() {}, append() {}, insertBefore() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  const settings = { enabled: true, subagentTelemetry: true };
  const ids = ['1', '2', '3', '4'].map(n => `${RC_SUB_ID}${n}`);
  const ctx = vm.createContext({
    console, AbortController, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    location: { pathname: `/c/${RC_ID}` },
    React: { createElement: () => null, Fragment: 'fragment', useSyncExternalStore: (_, get) => get(), Component: class {} },
    ReactDOM: { createRoot: () => ({ render() {}, unmount() {} }) },
    HC: () => null, IC: () => null, JC: () => null, Uy: () => null,
    MutationObserver: class { observe() {} disconnect() {} },
    window: { addEventListener() {}, removeEventListener() {} },
    document: { head: makeEl(), body: makeEl(), documentElement: makeEl(), title: '', querySelector: () => null, querySelectorAll: () => [], createElement: makeEl, addEventListener: (type, fn) => { (docListeners.get(type) || docListeners.set(type, []).get(type)).push(fn); } },
    __agyInitialSettings: settings,
    __agyNativeAdapter: {
      isRemoteControlConversationId: id => String(id).startsWith('rc~'),
      isRemoteTrajectoryWaitingForNative: () => false,
      ensureRemoteTrajectory: () => null,
      fetchRemoteTrajectory: async id => {
        fetchCalls.push(id); inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise(resolve => setImmediate(resolve));
        inFlight--; return null;
      },
      stopRemoteTrajectory() {},
      router: () => ({ subscribe: (ev, fn) => { (routerListeners.get(ev) || routerListeners.set(ev, []).get(ev)).push(fn); return () => {}; } }),
      subagents: id => id === RC_ID ? ids.map((sid, i) => ({ id: sid, title: sid, status: 'completed', stepCount: 1, createdAtMs: i + 1 })) : [],
      wrap: el => el, executionState: () => null, capabilities: () => ({}),
      setEnabled() {}, setStageUpdates() {}, setEfficientIO() {}, setContextLimit() {}, setSidebarProjectLimit() {}, dispose() {}
    },
    __agyPowertoolsHost: raw => {
      const msg = JSON.parse(raw);
      ctx.__agyPowertoolsReceive(msg.id, msg.method === 'settings.get' ? settings : msg.method === 'subagents.stats' ? { items: {} } : {});
    }
  });
  vm.runInContext(uiSrc, ctx);
  t.after(() => ctx.__agyPowertools.dispose());
  for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve));

  assert.equal(maxInFlight, 1);
  assert.equal(fetchCalls.length, 2);

  const otherRc = 'rc~inst123~770e8400-e29b-41d4-a716-446655440000';
  const link = { getAttribute: () => `/c/${otherRc}` };
  for (const fn of docListeners.get('pointerdown') || []) fn({ type: 'pointerdown', target: { closest: () => link } });
  for (const fn of routerListeners.get('onBeforeNavigate') || []) fn({ toLocation: { pathname: `/c/${otherRc}` } });
  for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(fetchCalls.includes(otherRc), false);
});

test('Issue #845: scrolling back in a remote conversation releases the plugin read', async () => {
  const streams = [], handlers = {};
  const nativeState = {
    conversationId: RC_ID, status: 2,
    trajectorySlice: { stepsSlice: { startIndex: 0 }, stepsInSlice: [{ type: 14, status: 3, step: { case: 'userInput', value: { userResponse: 'Hi' } } }], generatorMetadatasInSlice: [] }
  };
  const nativeProvider = { getState: () => nativeState, onDidChange: () => ({ dispose() {} }) };
  const service = {
    forkConversation: async () => ({}),
    createAgentStateProviderForConvo() {
      const rec = { disposed: false };
      streams.push(rec);
      return { getState: () => null, onDidChange: () => ({ dispose() {} }), dispose: () => { rec.disposed = true; } };
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries: { [RC_ID]: { status: 2, stepCount: 2 } } }, projects: { projects: {} } }), dispatch() {} };
  const rootEl = { '__reactFiber$rc': {
    tag: 10, type: {}, memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: nativeProvider } } } },
    return: { tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } }
  } };
  let now = 1_797_156_000_000;
  class FakeDate extends Date { static now() { return now; } }
  const document = {
    querySelector: () => rootEl, querySelectorAll: () => [],
    addEventListener: (type, fn) => { handlers[type] = fn; }, removeEventListener: type => { delete handlers[type]; }
  };
  const ctx = vm.createContext({ location: { pathname: `/c/${RC_ID}`, search: '' }, document, Date: FakeDate, setTimeout, clearTimeout });
  vm.runInContext(clientSrc, ctx);
  const adapter = ctx.__agyNativeAdapter;
  const view = { scrollTop: 900, closest: selector => (selector.includes('conversation-view') ? view : null) };

  adapter.ensureRemoteTrajectory(RC_ID);
  assert.equal(streams.length, 1);
  handlers.scroll({ target: view });
  view.scrollTop = 950;
  handlers.scroll({ target: view });
  assert.equal(streams[0].disposed, false);

  view.scrollTop = 400;
  handlers.scroll({ target: view });
  assert.equal(streams[0].disposed, true);
  assert.ok(adapter.ensureRemoteTrajectory(RC_ID)?.data, 'numbers already read stay visible');
  await adapter.fetchRemoteTrajectory(RC_SUB_ID);
  assert.equal(streams.length, 1);

  now += 21_000;
  adapter.ensureRemoteTrajectory(RC_ID);
  assert.equal(streams.length, 2);

  adapter.dispose();
  assert.equal(handlers.scroll, undefined);
});
