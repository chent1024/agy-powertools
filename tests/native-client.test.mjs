import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('quota adapter preserves Redux cache age and rejects failed entries and forced cache-only reads', async () => {
  const groups = [{ displayName: 'Gemini Models', buckets: [] }];
  const timestamp = 1_795_600_000_000;
  let entry = { status: 'fulfilled', fulfilledTimeStamp: timestamp, data: { groups } };
  const store = { getState: () => ({ modelQuotaApi: { queries: { all: entry } } }), dispatch() {} };
  const element = { '__reactFiber$fixture': { tag: 10, memoizedProps: { value: { store } } } };
  const context = vm.createContext({ document: { querySelector: () => element } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  const cached = await adapter.retrieveUserQuotaSummary();
  assert.equal(cached.response.groups, groups);
  assert.equal(cached.cached, true);
  assert.equal(cached.fetchedAt, timestamp);
  await assert.rejects(adapter.retrieveUserQuotaSummary({ forceRefresh: true }), /live quota service is unavailable/);

  entry = { data: { groups } };
  assert.equal((await adapter.retrieveUserQuotaSummary()).fetchedAt, null);
  for (const failedEntry of [
    { data: { groups, readFailed: true } },
    { data: { groups }, readFailed: true },
    { data: { groups }, status: 'rejected' },
    { data: { groups }, error: { message: 'Previous quota read failed' } }
  ]) {
    entry = { ...failedEntry, fulfilledTimeStamp: timestamp };
    for (const forceRefresh of [false, true]) {
      await assert.rejects(adapter.retrieveUserQuotaSummary({ forceRefresh }), /quota cache read failed/);
    }
  }
});

test('sidebar title prefixes use the creation date and known project without updating the title', () => {
  const createdTime = { seconds: new Date(2026, 11, 1, 12).getTime() / 1000 };
  const state = {
    projects: { projects: { 'sample-project': { name: 'Example project' } } },
    trajectorySummaries: { summaries: {
      a: { createdTime, annotations: { title: 'Write release notes' }, trajectoryMetadata: { projectId: 'sample-project' } },
      b: { createdTime, summary: 'Check docs', trajectoryMetadata: { workspaceFolderAbsoluteUri: 'file:///example/Docs%20project' } },
      c: { createdTime, summary: 'Review tests' },
      d: { createdTime, summary: '12-01 Example project｜Already formatted' },
      e: { createdTime, summary: 'Example project｜Retitle examples', trajectoryMetadata: { projectId: 'sample-project' } },
      f: { lastModifiedTime: createdTime, summary: 'Missing creation date' },
      g: { createdTime, summary: 'Not requested' }
    } }
  };
  const store = { getState: () => state, dispatch: () => assert.fail('Display formatting must not write to the store') };
  const element = { '__reactFiber$fixture': { tag: 10, memoizedProps: { value: { store } } } };
  const context = vm.createContext({ document: { querySelector: () => element } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  assert.equal(typeof adapter.sidebarTitlePrefixes, 'function');
  assert.equal(typeof adapter.switchAccountLoginToAuthCode, 'function');
  assert.equal(typeof adapter.workspaceUri, 'function');
  assert.equal(typeof adapter.workspaceUris, 'function');
  assert.equal(typeof adapter.readComposerDraft, 'function');
  const prefixes = adapter.sidebarTitlePrefixes(['a', 'b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(JSON.parse(JSON.stringify(Object.fromEntries(prefixes))), {
    a: { date: '12-01', project: 'Example project' },
    b: { date: '12-01', project: 'Docs project' },
    c: { date: '12-01', project: '' },
    e: { date: '12-01', project: '' }
  });
  assert.equal(state.trajectorySummaries.summaries.a.annotations.title, 'Write release notes');
  assert.deepEqual(Object.fromEntries(adapter.sidebarTitlePrefixes(null)), {});
});

test('execution snapshot reads native lifecycle only for the requested conversation',()=>{
  let snapshot={conversationId:'current',status:2,turns:[{startStepIndex:7}],executorMetadata:{terminationReason:0}};
  const value={cascadeContext:{state:{agentStateProvider:{getState:()=>snapshot}}}};
  const element={'__reactFiber$fixture':{tag:10,type:{},memoizedProps:{value},return:null}};
  const context=vm.createContext({document:{querySelector:()=>element}});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.__agyNativeAdapter.executionState('current'))),{conversationId:'current',status:2,turnStartStepIndex:7,terminationReason:0});
  assert.equal(context.__agyNativeAdapter.executionState('other'),null);
  snapshot={...snapshot,turns:[]};assert.equal(context.__agyNativeAdapter.executionState('current'),null);
});

test('SSH reconnect continues after explicit failures and requests manual reconnect when exhausted', async () => {
  const calls = [];
  const sshRemote = {
    reconnect() { calls.push('reconnect'); return false; },
    restart() { calls.push('restart'); return { ok: false }; },
    connect() { calls.push('connect'); return { ok: false }; }
  };
  const context = vm.createContext({ sshRemote, document: { querySelector: () => null } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  assert.equal((await adapter.reconnectSshWindow('dev')).manualReconnectRequired, true);
  assert.deepEqual(calls, ['reconnect', 'restart', 'connect']);
  sshRemote.restart = () => ({ ok: true });
  assert.equal((await adapter.reconnectSshWindow('dev')).method, 'sshRemote.restart');
});

test('SSH reconnect fallback chain covers reload, getState host connect, allowHostConnect false, and location.reload', async () => {
  const calls = [];
  let reloaded = 0;
  let headOk = true;
  const sshRemote = {
    reconnect() { calls.push('reconnect'); throw new Error('boom'); },
    restart() { calls.push('restart'); return false; },
    reload() { calls.push('reload'); return { ok: true }; },
    async getState() { calls.push('getState'); return { currentHost: '  state-host  ' }; },
    connect(host) { calls.push(`connect:${host}`); return { ok: true }; }
  };
  const context = vm.createContext({
    sshRemote,
    setTimeout: fn => fn(),
    fetch: async (url, init) => {
      calls.push(`fetch:${init?.method}:${url}:${init?.cache}`);
      return { ok: headOk };
    },
    location: { reload() { reloaded += 1; } },
    document: { querySelector: () => null }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // 1. Falls through thrown reconnect & false restart to sshRemote.reload
  assert.deepEqual(JSON.parse(JSON.stringify(await adapter.reconnectSshWindow('dev'))), { reconnected: true, method: 'sshRemote.reload' });
  assert.deepEqual(calls, ['reconnect', 'restart', 'reload']);

  // 2. Falls through reload failure to sshRemote.connect using getState().currentHost when hostHint is blank
  calls.length = 0;
  sshRemote.reload = () => { calls.push('reload'); return { ok: false }; };
  assert.deepEqual(JSON.parse(JSON.stringify(await adapter.reconnectSshWindow(''))), { reconnected: true, method: 'sshRemote.connect' });
  assert.deepEqual(calls, ['reconnect', 'restart', 'reload', 'getState', 'connect:state-host']);

  // 3. allowHostConnect: false skips sshRemote.connect and falls back to HEAD /main.js + location.reload()
  calls.length = 0;
  assert.deepEqual(JSON.parse(JSON.stringify(await adapter.reconnectSshWindow('dev', { allowHostConnect: false }))), { reconnected: true, method: 'location.reload' });
  assert.equal(reloaded, 1);
  assert.deepEqual(calls, ['reconnect', 'restart', 'reload', 'fetch:HEAD:/main.js:no-store']);

  // 4. Failed HEAD /main.js does not reload and returns manualReconnectRequired: true
  calls.length = 0;
  headOk = false;
  assert.deepEqual(JSON.parse(JSON.stringify(await adapter.reconnectSshWindow('dev', { allowHostConnect: false }))), { reconnected: false, manualReconnectRequired: true });
  assert.equal(reloaded, 1);
});

test('executionState surfaces SYSTEM_MESSAGE wakeup origin, notFullyIdle, and active subagents',()=>{
  const summaries={
    main:{notFullyIdle:true},
    'sub-1':{parentConversationId:'main',status:2,trajectoryMetadata:{subagentSpec:{role:'UI Verification'}}},
    'sub-done':{parentConversationId:'main',status:1,trajectoryMetadata:{subagentSpec:{role:'Finished Check'}}}
  };
  const reduxStore={getState:()=>({trajectorySummaries:{summaries}}),dispatch(){}};
  const snapshot={
    conversationId:'main',status:1,
    turns:[{startStepIndex:10},{startStepIndex:12}],
    executorMetadata:{terminationReason:4},
    trajectorySlice:{
      stepsSlice:{startIndex:10},
      stepsInSlice:[
        {step:{case:'userInput',value:{}}},
        {step:{case:'plannerResponse',value:{response:'Working'}}},
        {step:{case:'systemMessage',value:{}}},
        {step:{case:'plannerResponse',value:{response:'Dispatched'}}}
      ]
    }
  };
  const element={
    '__reactFiber$fixture':{
      tag:10,type:{},memoizedProps:{value:{store:reduxStore}},
      return:{tag:10,type:{},memoizedProps:{value:{cascadeContext:{state:{agentStateProvider:{getState:()=>snapshot}}}}},return:null}
    }
  };
  const context=vm.createContext({document:{querySelector:()=>element,querySelectorAll:()=>[element]}});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const ex=JSON.parse(JSON.stringify(context.__agyNativeAdapter.executionState('main')));
  assert.equal(ex.status,1);
  assert.equal(ex.turnStartStepIndex,12);
  assert.equal(ex.userTurnStartStepIndex,10);
  assert.equal(ex.isSystemTurn,true);
  assert.equal(ex.notFullyIdle,true);
  assert.deepEqual(ex.activeSubagents,[{title:'UI Verification',status:'running'}]);
});

test('master switch restores renamed native hooks and reuses saved enhancements on enable',()=>{
  const original={checkpointConfig:{enabled:true},plannerConfig:{noToolExplanation:true}};
  const nativeResolve=()=>original,nativeSegment=()=>({body:{type:'collapsible'}}),send=payload=>payload;
  const service={forkConversation(){},sendUserCascadeMessage:send};
  const element={'__reactFiber$fixture':{tag:10,type:{},memoizedProps:{value:service},return:null}};
  const context=vm.createContext({document:{querySelector:()=>element},renamedResolve:nativeResolve,renamedSegment:nativeSegment,
    __agyNativeBindings:{names:{resolve:'renamedResolve',segment:'renamedSegment',menu:'renamedMenu'}},I:{},tc:(_,value)=>structuredClone(value),Wb:(_,value)=>value});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const adapter=context.__agyNativeAdapter;
  adapter.setStageUpdates(true);adapter.setContextLimit(1000000);adapter.setEfficientIO(true);
  assert.equal(context.renamedResolve().checkpointConfig.maxTokenLimit,1000000);
  adapter.setEnabled(false);
  assert.equal(context.renamedResolve,nativeResolve);assert.equal(context.renamedSegment,nativeSegment);assert.equal(service.sendUserCascadeMessage,send);
  assert.equal(adapter.stageUpdates,false);assert.equal(context.sjc,undefined);assert.equal(context.Yyc,undefined);
  adapter.setEnabled(true);
  const config=context.renamedResolve();assert.equal(config.checkpointConfig.maxTokenLimit,1000000);
  assert.deepEqual(Array.from(config.plannerConfig.promptSectionCustomizationConfig.appendPromptSections,p=>p.title),['powertools_stage_updates','powertools_efficient_io']);
  adapter.dispose();assert.equal(context.renamedResolve,nativeResolve);assert.equal(context.renamedSegment,nativeSegment);
});

test('native fork inherits history via ForkConversation without sending a model prompt', async () => {
  const calls = [];
  const service = { async getCascadeTrajectory() { return { trajectory: { steps: [{metadata:{index:42},step:{case:'plannerResponse'}},{metadata:{index:43},step:{case:'systemMessage'}},{metadata:{index:44},step:{case:'userInput'}}] } }; }, async forkConversation(request) { calls.push(request); return { newCascadeId: 'new-id', newProjectId: 'project-id', forkedAtStepIndex: 183, warnings: [] }; } };
  const element = { '__reactFiber$fixture': { tag: 5, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } } };
  const context = vm.createContext({ document: { querySelector: () => element }, HU: metadata => metadata.index });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const result = await context.__agyNativeAdapter.fork('source-id');
  assert.equal(result.conversationId, 'new-id');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ sourceCascadeId: 'source-id', forkAtStepIndex: -1, targetForkWorkspace: 1 }]);
  await context.__agyNativeAdapter.fork('source-id', 42);
  assert.equal(calls[1].forkAtStepIndex, 43);
  assert.equal(await context.__agyNativeAdapter.forkPoint('source-id', 44), -1);
  await assert.rejects(context.__agyNativeAdapter.fork('../source', 4), /Invalid/);
  await assert.rejects(context.__agyNativeAdapter.fork('source', -2), /Invalid/);
  assert.equal(calls.length, 2);
  await context.__agyNativeAdapter.fork('source-id', 42, { exact: true });
  assert.equal(calls[2].forkAtStepIndex, 42);
});

test('fork automatically promotes via Side Question and cleans up temp trajectory when direct fork rejects subagents', async () => {
  const events = [];
  const service = {
    async getCascadeTrajectory() { return { trajectory: { steps: [{ metadata: { index: 10 }, step: { case: 'plannerResponse' } }, { metadata: { index: 11 }, step: { case: 'userInput' } }] } }; },
    async startCascade(req) { events.push({ op: 'startCascade', trajectoryType: req.trajectoryType, parent: req.baseTrajectoryIdentifier?.identifier?.value, cascadeId: req.cascadeId }); },
    async forkConversation(req) {
      events.push({ op: 'forkConversation', sourceCascadeId: req.sourceCascadeId, forkAtStepIndex: req.forkAtStepIndex });
      if (req.sourceCascadeId === 'sub-chat') throw new Error('failed to create forked conversation: forking is not supported for conversations that have invoked subagents');
      return { newCascadeId: 'promoted-id', newProjectId: 'proj-1', forkedAtStepIndex: req.forkAtStepIndex, warnings: [] };
    },
    async deleteCascadeTrajectory(id) { events.push({ op: 'delete', id }); }
  };
  const element = { '__reactFiber$fixture': { tag: 5, return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null } } };
  const context = vm.createContext({ document: { querySelector: () => element }, HU: m => m.index, crypto: { randomUUID: () => 'sq-temp-1' } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);

  const resEnd = await context.__agyNativeAdapter.fork('sub-chat', -1);
  assert.equal(resEnd.conversationId, 'promoted-id');
  assert.equal(resEnd.promotedViaSideQuestion, true);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    { op: 'forkConversation', sourceCascadeId: 'sub-chat', forkAtStepIndex: -1 },
    { op: 'startCascade', trajectoryType: 22, parent: 'sub-chat', cascadeId: 'sq-temp-1' },
    { op: 'forkConversation', sourceCascadeId: 'sq-temp-1', forkAtStepIndex: -1 },
    { op: 'delete', id: 'sq-temp-1' }
  ]);

  events.length = 0;
  const resHist = await context.__agyNativeAdapter.fork('sub-chat', 10, { exact: true });
  assert.equal(resHist.conversationId, 'promoted-id');
  assert.equal(events[2].forkAtStepIndex, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(events[3])), { op: 'delete', id: 'sq-temp-1' });
});

test('forked conversations automatically receive an incremented (N) title annotation', async () => {
  const annotationCalls = [];
  const summaries = {
    'source-1': { summary: '优化 README 文件指南' },
    'existing-1': { annotations: { title: '优化 README 文件指南 (1)' } }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} };
  const service = {
    async getCascadeTrajectory() { return { trajectory: { steps: [] } }; },
    async forkConversation() { return { newCascadeId: 'forked-2', newProjectId: 'proj-1', forkedAtStepIndex: -1, warnings: [] }; },
    async updateConversationAnnotations(ids, ann, merge) { annotationCalls.push([ids, ann, merge]); }
  };
  const element = {
    '__reactFiber$fixture': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
    }
  };
  const context = vm.createContext({
    document: { querySelector: () => element, querySelectorAll: () => [] },
    HU: m => m.index,
    YF: { ConversationAnnotationsSchema: 'ann-schema' },
    Wb: (schema, value) => ({ schema, ...value })
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  assert.equal(adapter.nextBranchTitle('测试会话', []), '测试会话 (1)');
  assert.equal(adapter.nextBranchTitle('测试会话 (1)', ['测试会话', '测试会话 (1)']), '测试会话 (2)');

  await adapter.fork('source-1');
  assert.equal(annotationCalls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(annotationCalls[0])), [['forked-2'], { schema: 'ann-schema', title: '优化 README 文件指南 (2)' }, true]);
});

test('nextBranchTitle localizes fallback title when source conversation has no title', () => {
  const source = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const ctxEn = vm.createContext({ document: { querySelector: () => null } });
  vm.runInContext(source, ctxEn);
  assert.equal(ctxEn.__agyNativeAdapter.nextBranchTitle('', []), 'Fork conversation (1)');

  const ctxFr = vm.createContext({
    document: { querySelector: () => null },
    __agyLocalization: { language: 'fr' },
    __agyI18n: { uiText: (_zh, en, lang) => (lang === 'fr' && en === 'Fork conversation' ? 'Créer une branche' : en) }
  });
  vm.runInContext(source, ctxFr);
  assert.equal(ctxFr.__agyNativeAdapter.nextBranchTitle('', []), 'Créer une branche (1)');

  const ctxZh = vm.createContext({
    document: { querySelector: () => null },
    __agyLocalization: { language: 'zh-CN' }
  });
  vm.runInContext(source, ctxZh);
  assert.equal(ctxZh.__agyNativeAdapter.nextBranchTitle('', []), '分支会话 (1)');

  const ctxTw = vm.createContext({
    document: { querySelector: () => null },
    __agyLocalization: { language: 'zh-TW' }
  });
  vm.runInContext(source, ctxTw);
  assert.equal(ctxTw.__agyNativeAdapter.nextBranchTitle('', []), '分支會話 (1)');
});

test('runningConversations rolls up Side Question trajectories, mounted side-question composers, and running children even when main conversation has terminal reason (Issue #150)', () => {
  const source = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const summaries = {
    'main-sq': {
      summary: 'Main with running Side Question',
      status: 1,
      terminationReason: 2,
      notFullyIdle: false,
      lastModifiedTime: { seconds: 100 }
    },
    'sq-base-id': {
      trajectoryType: 22,
      baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: 'main-sq' } },
      status: 2,
      lastModifiedTime: { seconds: 250 }
    },
    'main-sq-parent': {
      summary: 'Main with parentCascadeId Side Question',
      status: 1,
      latestExecutorTerminationReason: 2,
      lastModifiedTime: { seconds: 120 }
    },
    'sq-parent-id': {
      parentCascadeId: 'main-sq-parent',
      status: 2,
      lastModifiedTime: { seconds: 260 }
    },
    'main-sub-term': {
      summary: 'Main stopped with running subagent',
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: 130 }
    },
    'sub-running': {
      parentConversationId: 'main-sub-term',
      nestingDepth: 1,
      status: 2,
      lastModifiedTime: { seconds: 270 }
    },
    'main-idle-term': {
      summary: 'Main stopped with stale notFullyIdle only',
      status: 1,
      terminationReason: 2,
      notFullyIdle: true,
      lastModifiedTime: { seconds: 140 }
    },
    'main-dom-sq': {
      summary: 'Main stopped with live DOM Side Question',
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: 150 }
    },
    'main-done-sq': {
      summary: 'Main and Side Question both stopped',
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: 160 }
    },
    'sq-done': {
      trajectoryType: 22,
      baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: 'main-done-sq' } },
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: 170 }
    }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} };
  const mainRootEl = {
    '__reactFiber$root': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: null
    }
  };
  const liveSqState = { conversationId: 'sq-live-dom', status: 2, turns: [{ startStepIndex: 0 }] };
  const sideQuestionInput = {
    '__reactFiber$sq': {
      tag: 0,
      memoizedProps: { isSideQuestion: true, parentCascadeId: 'main-dom-sq', conversationId: 'sq-live-dom' },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => liveSqState } } } } },
        return: {
          tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: null
        }
      }
    }
  };
  // Idle side-question composer whose ancestor holds an active parent provider must NOT falsely mark main-done-sq running
  const idleSqComposerWithParentProvider = {
    '__reactFiber$idleSq': {
      tag: 0,
      memoizedProps: { isSideQuestion: true, parentCascadeId: 'main-done-sq', conversationId: 'sq-done' },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => ({ conversationId: 'main-done-sq', status: 2 }) } } } } },
        return: null
      }
    }
  };

  const context = vm.createContext({
    location: { pathname: '/c/main-sub-term' },
    document: {
      querySelector: () => mainRootEl,
      querySelectorAll: sel => (sel.includes('Message input') ? [sideQuestionInput, idleSqComposerWithParentProvider] : [])
    }
  });
  vm.runInContext(source, context);
  const running = JSON.parse(JSON.stringify(context.__agyNativeAdapter.runningConversations()));
  const byId = new Map(running.map(item => [item.id, item]));

  assert.ok(byId.has('main-sq'), 'Side Question via trajectoryType=22 + baseTrajectoryIdentifier must roll up to main');
  assert.equal(byId.get('main-sq').status, 'running');
  assert.equal(byId.get('main-sq').activeSubagents, 1);
  assert.equal(byId.has('sq-base-id'), false, 'Side Question trajectory must not appear as a separate top-level item');

  assert.ok(byId.has('main-sq-parent'), 'Side Question via parentCascadeId must roll up to main');
  assert.equal(byId.get('main-sq-parent').activeSubagents, 1);
  assert.equal(byId.has('sq-parent-id'), false);

  assert.ok(byId.has('main-sub-term'), 'Running child subagent must stay active even when main has terminal reason');
  assert.equal(byId.get('main-sub-term').activeSubagents, 1);

  assert.ok(byId.has('main-dom-sq'), 'Mounted active side-question composer must roll up to parent main conversation');
  assert.equal(byId.get('main-dom-sq').status, 'running');
  assert.equal(byId.get('main-dom-sq').activeSubagents, 1);

  assert.equal(byId.has('main-idle-term'), false, 'Stale notFullyIdle alone must remain guarded by terminal terminationReason');
  assert.equal(byId.has('main-done-sq'), false, 'Stopped Side Question must not keep main conversation lit');

  // Verify stopping the Side Question removes main-sq from runningConversations
  summaries['sq-base-id'].status = 1;
  summaries['sq-base-id'].terminationReason = 2;
  const afterStop = context.__agyNativeAdapter.runningConversations();
  assert.equal(afterStop.some(item => item.id === 'main-sq'), false);
});

test('unreadCount tracks idle completed background chats and unfocused active chat while excluding subagents and archived chats', () => {
  const summaries = {
    'active-chat': { lastModifiedTime: { seconds: 200 }, annotations: { lastUserViewTime: { seconds: 150 } }, notFullyIdle: false },
    'bg-done': { lastModifiedTime: { seconds: 300 }, annotations: { lastUserViewTime: { seconds: 100 } }, notFullyIdle: false },
    'bg-running': { lastModifiedTime: { seconds: 400 }, annotations: { lastUserViewTime: { seconds: 100 } }, notFullyIdle: true },
    'subagent-1': { lastModifiedTime: { seconds: 400 }, annotations: { lastUserViewTime: { seconds: 100 } }, parentConversationId: 'active-chat', nestingDepth: 1 },
    'archived-1': { lastModifiedTime: { seconds: 400 }, annotations: { lastUserViewTime: { seconds: 100 }, archived: true } },
    'old-unviewed': { lastModifiedTime: { seconds: 400 }, annotations: {} },
    'manual-unread': { lastModifiedTime: { seconds: 50 }, annotations: { markedAsUnread: true } }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries }, conversation: { localLastViewedTimes: { 'bg-done': 120 } } }), dispatch() {} };
  const element = { '__reactFiber$fixture': { tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: null } };
  const context = vm.createContext({ document: { querySelector: () => element } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  assert.equal(context.__agyNativeAdapter.unreadCount('active-chat', true), 2); // bg-done + manual-unread
  assert.equal(context.__agyNativeAdapter.unreadCount('active-chat', false), 3); // + active-chat when unfocused
});

test('message editing rewinds conversation only and preserves attachment and reference data', async () => {
  const calls = [];
  const scope = { chunk: { case: 'item', value: { file: 'reference.md' } } };
  const media = [{ uri: 'attachment.png' }];
  const message = { cascadeId: 'source', metadata: { index: 4 }, step: { items: [{ chunk: { case: 'text', value: 'before' } }, scope, { chunk: { case: 'text', value: 'after' } }], media, artifactComments: [{ comment: 'keep' }] } };
  const value = { stepHandler: { async revertToIndex(...args) { calls.push(['revert', ...args]); } }, async sendMessage(payload) { calls.push(['send', payload]); } };
  const context = vm.createContext({ document: { querySelector() {} }, HU: metadata => metadata.index });
  const element = { '__reactFiber$fixture': { tag: 0, memoizedProps: message, return: { tag: 10, type: {}, memoizedProps: { value }, return: null } } };
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  await context.__agyNativeAdapter.editAndResend(element, 'replacement');
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), ['revert', 'source', 3, { conversationOnly: true }]);
  assert.equal(calls[1][1].items[0].chunk.value, 'replacement');
  assert.equal(calls[1][1].items[1], scope); assert.equal(calls[1][1].items.length, 2);
  assert.equal(calls[1][1].media, media);
  assert.equal(calls[1][1].commentOverrides.artifactComments, message.step.artifactComments);
  await assert.rejects(context.__agyNativeAdapter.editAndResend(element, '  '), /请输入/);
  assert.equal(calls.length, 2);
  value.stepHandler.revertToIndex = async () => { throw new Error('failed'); };
  await assert.rejects(context.__agyNativeAdapter.editAndResend(element, 'retry'), /failed/);
  assert.equal(calls.length, 2);
});

test('composer-driven message editing loads rich quotes and media into Lexical, supports cancel draft restore, and rewinds before native send', async () => {
  const events = [];
  let editorState = 'draft-before', attachments = [{ uri: 'draft.png' }];
  const quoteItem = { chunk: { case: 'item', value: { scopeItem: { case: 'quote', value: { text: 'quoted snippet' } } } } };
  const message = {
    cascadeId: 'conv-1',
    metadata: { index: 6 },
    step: {
      items: [{ chunk: { case: 'text', value: 'hello ' } }, quoteItem],
      media: [{ uri: 'artifact://img1.png', mimeType: 'image/png' }],
      artifactComments: [{ comment: 'note' }]
    }
  };
  const editor = {
    getEditorState: () => editorState,
    setEditorState: next => { editorState = next; events.push(['editor', next]); },
    focus: () => events.push(['focus'])
  };
  const box = {
    lexicalRef: { current: editor },
    getMediaAttachments: () => attachments,
    setMediaAttachments: next => { attachments = next; events.push(['media', next]); },
    floatingContentRef: { current: {} }
  };
  const service = {
    forkConversation() {},
    async cancelCascadeInvocation(req) { events.push(['cancelRun', req]); },
    async sendUserCascadeMessage(payload) { events.push(['rpcSend', payload]); return { ok: true }; }
  };
  const stepHandler = {
    resolveArtifactUrl: uri => `https://local.test/${encodeURIComponent(uri)}`,
    async revertToIndex(...args) { events.push(['revert', ...args]); }
  };
  const optimistic = {
    applyOptimisticRevert(id, idx) { events.push(['optRevert', id, idx]); return { dispose: () => events.push(['optDispose']) }; }
  };
  const inputBox = { parentNode: null, nextSibling: null };
  const bottomDock = {
    isConnected: true,
    children: [inputBox],
    insertBefore(node, before) {
      node.parentNode?.children?.splice?.(node.parentNode.children.indexOf(node), 1);
      const idx = before ? this.children.indexOf(before) : this.children.length;
      this.children.splice(idx < 0 ? this.children.length : idx, 0, node);
      node.parentNode = this;
      node.nextSibling = before || null;
    }
  };
  inputBox.parentNode = bottomDock;
  inputBox.parentElement = bottomDock;
  const makeNode = tag => ({
    tag, dataset: {}, className: '', textContent: '', children: [],
    append(...items) { for (const item of items) { item.parentNode?.children?.splice?.(item.parentNode.children.indexOf(item), 1); item.parentNode = this; this.children.push(item); } },
    addEventListener() {},
    remove() { if (this.parentNode?.children) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); } this.parentNode = null; }
  });
  const element = {
    attrs: new Set(), children: [],
    setAttribute(k) { this.attrs.add(k); },
    removeAttribute(k) { this.attrs.delete(k); },
    prepend(node) { node.parentNode = this; this.children.unshift(node); },
    closest: () => ({ querySelector: () => inputBox }),
    '__reactFiber$fixture': {
      tag: 0, memoizedProps: message,
      return: {
        tag: 10, type: {}, memoizedProps: { value: { stepHandler, restoreReviewComments: arg => events.push(['comments', arg.cascadeId]) } },
        return: {
          tag: 10, type: {}, memoizedProps: { value: { inputBoxRef: { current: box }, getLexicalEditor: () => editor } },
          return: {
            tag: 10, type: {}, memoizedProps: { value: optimistic },
            return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
          }
        }
      }
    }
  };
  const context = vm.createContext({
    document: { querySelector: sel => sel ? null : element, createElement: makeNode },
    HU: m => m.index,
    LN: items => ({ serialized: items }),
    IJ: (_, json) => ({ parsed: json }),
    fetch: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }),
    I: { CascadeConfigSchema: {} }, tc: (_, v) => structuredClone(v), Wb: (_, v) => v
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  await adapter.beginEdit(element);
  assert.equal(adapter.pendingEdit.stepIndex, 6);
  assert.equal(element.attrs.has('data-agy-editing-target'), true);
  assert.equal(inputBox.parentNode, adapter.pendingEdit.inlineHost);
  assert.deepEqual(JSON.parse(JSON.stringify(editorState)), { parsed: { serialized: message.step.items } });
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].uri, '');
  assert.deepEqual(Array.from(attachments[0].payload.value), [1, 2, 3]);

  adapter.cancelEdit();
  assert.equal(adapter.pendingEdit, null);
  assert.equal(element.attrs.has('data-agy-editing-target'), false);
  assert.equal(inputBox.parentNode, bottomDock);
  assert.equal(editorState, 'draft-before');
  assert.deepEqual(JSON.parse(JSON.stringify(attachments)), [{ uri: 'draft.png' }]);

  events.length = 0;
  await adapter.beginEdit(element);
  assert.equal(inputBox.parentNode, adapter.pendingEdit.inlineHost);
  const editedItems = [{ chunk: { case: 'text', value: 'updated ' } }, quoteItem];
  const editedMedia = [...attachments, { uri: 'new-upload.png', mimeType: 'image/png' }];
  await service.sendUserCascadeMessage({ cascadeId: 'conv-1', items: editedItems, media: editedMedia, deliveryStrategy: 2 });
  assert.equal(adapter.pendingEdit, null);
  assert.equal(inputBox.parentNode, bottomDock);
  assert.equal(element.attrs.has('data-agy-editing-target'), false);
  const revertIdx = events.findIndex(e => e[0] === 'revert');
  const sendIdx = events.findIndex(e => e[0] === 'rpcSend');
  assert.ok(revertIdx >= 0 && sendIdx > revertIdx);
  assert.deepEqual(JSON.parse(JSON.stringify(events[revertIdx])), ['revert', 'conv-1', 5, { conversationOnly: true }]);
  const sent = events[sendIdx][1];
  assert.equal(sent.items, editedItems);
  assert.equal(sent.media, editedMedia);
  assert.equal(sent.deliveryStrategy, undefined);
  assert.equal(sent.artifactComments, message.step.artifactComments);
  assert.ok(events.some(e => e[0] === 'optDispose'));
});

test('suspendEdit preserves edited text and media across session switch without leaking into bottom composer', async () => {
  const makeSerialized = text => ({ text, toJSON: () => ({ root: { text } }) });
  let editorState1 = makeSerialized('normal-draft'), attachments1 = [{ uri: 'normal.png' }];
  const message = {
    cascadeId: 'conv-a',
    metadata: { index: 4 },
    step: {
      items: [{ chunk: { case: 'text', value: 'original msg' } }],
      media: [{ uri: 'artifact://orig.png', mimeType: 'image/png' }],
      artifactComments: []
    }
  };
  const makeNode = tag => ({
    tag, dataset: {}, className: '', textContent: '', children: [],
    append(...items) { for (const item of items) { item.parentNode?.children?.splice?.(item.parentNode.children.indexOf(item), 1); item.parentNode = this; this.children.push(item); } },
    addEventListener() {},
    remove() { if (this.parentNode?.children) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); } this.parentNode = null; }
  });
  const buildSessionDom = (getEd, setEd, getAtt, setAtt) => {
    const editor = { getEditorState: getEd, setEditorState: setEd, focus() {} };
    const box = { lexicalRef: { current: editor }, getMediaAttachments: getAtt, setMediaAttachments: setAtt, floatingContentRef: { current: {} } };
    const inputBox = { parentNode: null, nextSibling: null };
    const bottomDock = {
      isConnected: true, children: [inputBox],
      insertBefore(node, before) {
        node.parentNode?.children?.splice?.(node.parentNode.children.indexOf(node), 1);
        const idx = before ? this.children.indexOf(before) : this.children.length;
        this.children.splice(idx < 0 ? this.children.length : idx, 0, node);
        node.parentNode = this; node.nextSibling = before || null;
      }
    };
    inputBox.parentNode = bottomDock; inputBox.parentElement = bottomDock;
    const service = { forkConversation() {}, async cancelCascadeInvocation() {}, async sendUserCascadeMessage(p) { return p; } };
    const stepHandler = { resolveArtifactUrl: uri => `https://local.test/${encodeURIComponent(uri)}`, async revertToIndex() {} };
    const element = {
      isConnected: true, attrs: new Set(), children: [],
      setAttribute(k) { this.attrs.add(k); }, removeAttribute(k) { this.attrs.delete(k); },
      prepend(node) { node.parentNode = this; this.children.unshift(node); },
      closest: () => ({ querySelector: () => inputBox }),
      '__reactFiber$fixture': {
        tag: 0, memoizedProps: message,
        return: {
          tag: 10, type: {}, memoizedProps: { value: { stepHandler } },
          return: {
            tag: 10, type: {}, memoizedProps: { value: { inputBoxRef: { current: box }, getLexicalEditor: () => editor } },
            return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
          }
        }
      }
    };
    return { element, inputBox, bottomDock };
  };

  const dom1 = buildSessionDom(() => editorState1, v => { editorState1 = v; }, () => attachments1, v => { attachments1 = v; });
  const context = vm.createContext({
    document: { querySelector: () => dom1.element, createElement: makeNode },
    HU: m => m.index,
    LN: items => JSON.stringify({ root: { items } }),
    IJ: (_, json) => ({ parsed: JSON.parse(json), toJSON: () => JSON.parse(json) }),
    fetch: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([9, 8]).buffer }),
    I: { CascadeConfigSchema: {} }, tc: (_, v) => structuredClone(v), Wb: (_, v) => v
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  await adapter.beginEdit(dom1.element);
  // User edits text and adds another image while editing turn #4
  editorState1 = makeSerialized('in-progress edit');
  attachments1 = [...attachments1, { uri: 'extra-paste.png', mimeType: 'image/png' }];

  // User switches to another session -> suspendEdit restores original normal draft to bottom composer
  const suspended = adapter.suspendEdit();
  assert.ok(suspended);
  assert.equal(adapter.pendingEdit, null);
  assert.equal(dom1.inputBox.parentNode, dom1.bottomDock);
  assert.deepEqual(JSON.parse(JSON.stringify(editorState1.parsed)), { root: { text: 'normal-draft' } });
  assert.deepEqual(JSON.parse(JSON.stringify(attachments1)), [{ uri: 'normal.png' }]);
  assert.equal(adapter.getSuspendedEdit('conv-a').stepIndex, 4);

  // User switches back to conv-a with freshly mounted DOM & editor
  let editorState2 = makeSerialized('normal-draft'), attachments2 = [{ uri: 'normal.png' }];
  const dom2 = buildSessionDom(() => editorState2, v => { editorState2 = v; }, () => attachments2, v => { attachments2 = v; });
  const resumed = adapter.resumeEdit(dom2.element);
  assert.ok(resumed);
  assert.equal(adapter.getSuspendedEdit('conv-a'), null);
  assert.equal(dom2.inputBox.parentNode, adapter.pendingEdit.inlineHost);
  assert.deepEqual(JSON.parse(JSON.stringify(editorState2.parsed)), { root: { text: 'in-progress edit' } });
  assert.equal(attachments2.length, 2);
  assert.equal(attachments2[1].uri, 'extra-paste.png');

  // Canceling after resume still restores the original pre-edit bottom draft cleanly
  adapter.cancelEdit();
  assert.equal(dom2.inputBox.parentNode, dom2.bottomDock);
  assert.deepEqual(JSON.parse(JSON.stringify(editorState2.parsed)), { root: { text: 'normal-draft' } });
  assert.deepEqual(JSON.parse(JSON.stringify(attachments2)), [{ uri: 'normal.png' }]);
});

test('Issue #326 gates edit entry, attachment hydration, resume, and every busy submit path', async () => {
  const calls = [];
  const feedback = [];
  const waitMessage = /Wait for the current turn to finish/;
  let status = 2, waitingSteps = [], releaseFetch;
  const document = { querySelector: () => null, querySelectorAll: () => mounted, createElement: makeNode };
  const context = vm.createContext({
    document, location: { pathname: '/c/other-conversation' },
    HU: metadata => metadata.index,
    LN: items => JSON.stringify(items), IJ: (_, json) => makeState(JSON.parse(json)),
    fetch: () => new Promise(resolve => { releaseFetch = resolve; }),
    I: { CascadeConfigSchema: {} }, tc: (_, v) => structuredClone(v), Wb: (_, v) => v
  });
  const makeState = items => ({ toJSON: () => items, items });
  const makeText = value => [{ chunk: { case: 'text', value } }];
  function makeNode() {
    return {
      dataset: {}, isConnected: true, children: [], listeners: new Map(), parentNode: null,
      append(...nodes) { for (const node of nodes) this.insertBefore(node, null); },
      insertBefore(node, ref) {
        node.remove();
        const index = this.children.indexOf(ref);
        this.children.splice(index < 0 ? this.children.length : index, 0, node);
        node.parentNode = this;
      },
      prepend(node) { this.insertBefore(node, this.children[0]); },
      addEventListener(type, handler) { this.listeners.set(type, handler); },
      remove() {
        if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
        this.parentNode = null;
      }
    };
  }
  const cascadeId = 'conv-326';
  const service = {
    forkConversation() {},
    async cancelCascadeInvocation() { calls.push('cancel'); },
    async sendUserCascadeMessage() { calls.push('fallback'); if (failure === 'fallback') throw new Error(failure); }
  };
  let failure;
  const stepHandler = {
    resolveArtifactUrl: uri => uri,
    async revertToIndex() { calls.push('revert'); if (failure === 'revert') throw new Error(failure); }
  };
  function mountComposer(id, draft, media) {
    const dock = makeNode(), input = makeNode(), element = makeNode();
    dock.append(input);
    const editor = {
      getEditorState: () => draft,
      setEditorState: next => { draft = next; }
    };
    const box = {
      lexicalRef: { current: editor }, getMediaAttachments: () => media,
      setMediaAttachments: next => { media = next; }
    };
    const values = [
      { stepHandler, async sendMessage() { calls.push('send'); if (failure === 'send') throw new Error(failure); } },
      { cascadeId: id, inputBoxRef: { current: box }, getLexicalEditor: () => editor },
      { cascadeContext: { state: { agentStateProvider: { getState: () => ({ conversationId: id, status: id === cascadeId ? status : 2, waitingSteps }) } } } },
      service
    ];
    input.__reactFiber$fixture = values.reduceRight((rest, value) => ({ tag: 10, memoizedProps: { value }, return: rest }), null);
    input.closest = selector => selector === '[data-agy-editor-slot]' && input.parentNode?.dataset.agyEditorSlot === '' ? input.parentNode : null;
    input.querySelector = () => ({ textContent: draft.items[0]?.chunk?.value });
    const step = { items: makeText('original sent prompt'), media: [] };
    element.__reactFiber$fixture = { memoizedProps: { cascadeId: id, metadata: { index: 4 }, step }, return: input.__reactFiber$fixture };
    element.closest = () => ({ querySelector: () => input });
    return { dock, input, element, editor, box, step, text: () => draft.items[0]?.chunk?.value };
  }
  const original = mountComposer(cascadeId, makeState(makeText('bottom draft')), [{ uri: 'bottom.png' }]);
  const unrelated = mountComposer('other-conversation', makeState(makeText('unrelated')), []);
  let mounted = [original.input, unrelated.input];
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const begin = fixture => adapter.beginEdit(fixture.element, { onFeedback: message => feedback.push(message) });

  await assert.rejects(begin(original), waitMessage);
  status = 1;
  waitingSteps = [{}];
  await assert.rejects(begin(original), waitMessage);
  waitingSteps = [];
  original.step.media = [{ uri: 'https://local.test/attachment' }];
  const loading = begin(original);
  assert.equal(original.text(), 'bottom draft');
  status = 2;
  releaseFetch({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
  await assert.rejects(loading, waitMessage);
  assert.equal(original.input.parentNode, original.dock);
  assert.equal(original.box.getMediaAttachments()[0].uri, 'bottom.png');
  original.step.media = [];

  status = 1;
  const edit = await begin(original);
  original.editor.setEditorState(makeState(makeText('edited text')));
  original.box.setMediaAttachments([{ uri: 'edited.png' }]);
  status = 4;
  for (const [type, selector] of [['click', 'send-button'], ['keydown', 'contenteditable']]) {
    let prevented = false, stopped = false;
    edit.inlineHost.listeners.get(type)({
      key: 'Enter', target: { closest: value => value.includes(selector) ? {} : null },
      preventDefault() { prevented = true; }, stopPropagation() { stopped = true; }
    });
    assert.ok(prevented && stopped, type);
  }
  await service.sendUserCascadeMessage({ cascadeId, items: makeText('edited text') });
  assert.equal(feedback.length, 3);
  assert.ok(feedback.every(message => waitMessage.test(message)));
  assert.deepEqual(calls, []);
  assert.equal(adapter.pendingEdit, edit);

  original.dock.isConnected = false;
  adapter.suspendEdit();
  assert.equal(original.input.parentNode, edit.inlineHost);
  assert.equal(edit.inlineHost.parentNode, original.element);
  adapter.retryComposerRecoveries();
  assert.equal(original.input.parentNode, edit.inlineHost);
  assert.equal(unrelated.text(), 'unrelated');
  const remounted = mountComposer(cascadeId, makeState(makeText('')), []);
  mounted = [unrelated.input, remounted.input, original.input];
  adapter.retryComposerRecoveries();
  assert.equal(edit.inlineHost.parentNode, null);
  assert.equal(remounted.text(), 'bottom draft');
  assert.equal(remounted.box.getMediaAttachments()[0].uri, 'bottom.png');
  assert.equal(adapter.resumeEdit(remounted.element), null);
  status = 1;
  assert.ok(adapter.resumeEdit(remounted.element));
  assert.equal(remounted.text(), 'edited text');
  assert.equal(remounted.box.getMediaAttachments()[0].uri, 'edited.png');

  failure = 'revert';
  const payload = { cascadeId, items: makeText('edited text'), media: [{ uri: 'edited.png' }] };
  await assert.rejects(service.sendUserCascadeMessage(payload), /revert/);
  assert.deepEqual(calls, ['revert']);
  assert.match(feedback.at(-1), /Could not revert/);
  assert.equal(remounted.text(), 'bottom draft');
  assert.ok(adapter.resumeEdit(remounted.element));
  failure = 'send';
  remounted.editor.setEditorState({ toJSON: () => ({ root: { type: 'root', children: [{ type: 'text', text: 'edited text' }] } }) });
  adapter.pendingEdit.inlineHost.listeners.get('click')({
    target: { closest: selector => selector.includes('send-button') ? {} : null },
    preventDefault() {}, stopPropagation() {}
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['revert', 'revert', 'send']);
  assert.match(feedback.at(-1), /Could not send/);
  assert.equal(remounted.input.parentNode, remounted.dock);
  assert.equal(remounted.text(), 'bottom draft');
  assert.equal(remounted.box.getMediaAttachments()[0].uri, 'bottom.png');
  assert.equal(remounted.dock.children[0].dataset.testid, 'agy-restore-unsent-edit');
});

async function inlineEditFixture(testContext) {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM(`<div data-testid="conversation-view">
    <div data-testid="user-input-step"></div>
    <footer><div data-testid="agent-input-box"><div contenteditable="true"></div><button data-testid="send-button"></button></div></footer>
  </div>`);
  testContext.after(() => window.close());
  const { document } = window;
  const input = document.querySelector('[data-testid="agent-input-box"]');
  const user = document.querySelector('[data-testid="user-input-step"]');
  const text = value => ({ type: 'text', text: value });
  const file = name => ({ scopeItem: { case: 'file', value: { absoluteUri: `file:///workspace/${name}` } } });
  const mention = value => ({ type: 'contextScopeItemMention', data: { data: JSON.stringify(value) } });
  const state = (...paragraphs) => ({ root: { type: 'root', children: paragraphs.map(children => ({ type: 'paragraph', children })) } });
  const feedback = [], calls = [];
  let content = state([text('bottom')]), media = [{ uri: 'bottom.png' }];
  const editor = {
    getEditorState: () => ({ toJSON: () => content }),
    setEditorState(next) { content = next; }
  };
  const box = {
    lexicalRef: { current: editor }, getMediaAttachments: () => media,
    setMediaAttachments(next) { media = next; }
  };
  const chat = {
    cascadeId: 'conv-579', inputBoxRef: { current: box },
    stepHandler: { async revertToIndex() { calls.push('revert'); } },
    async sendMessage(payload) { calls.push(payload); }
  };
  const service = { forkConversation() {}, async sendUserCascadeMessage(payload) { calls.push(payload); return false; } };
  input.__reactFiber$test = { tag: 10, memoizedProps: { value: chat }, return: { tag: 10, memoizedProps: { value: service } } };
  const step = { items: [{ chunk: { case: 'text', value: 'old' } }, { chunk: { case: 'item', value: file('old.txt') } }], media: [{ uri: 'old.png' }] };
  user.__reactFiber$test = { memoizedProps: { cascadeId: chat.cascadeId, metadata: { index: 3 }, step }, return: input.__reactFiber$test };
  const context = vm.createContext({
    document, HU: metadata => metadata.index,
    LN: items => JSON.stringify(state(items.map(({ chunk }) => chunk.case === 'item' ? mention(chunk.value) : text(chunk.value)))),
    IJ: (_, json) => JSON.parse(json),
    __agyNativeBindings: {
      composerNodeToItem(node) {
        if (!node.data?.data) return { chunk: { case: 'text', value: '@[scope-item]' } };
        return { chunk: { case: 'item', value: JSON.parse(node.data.data) } };
      }
    }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const begin = () => adapter.beginEdit(user, { onFeedback: message => feedback.push(message) });
  const submit = async (key = 'Enter') => {
    if (key === 'click') input.querySelector('button').click();
    else input.firstElementChild.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }));
    await new Promise(resolve => setImmediate(resolve));
  };
  return { adapter, begin, submit, calls, chat, box, service, editor, state, text, file, mention, feedback, context,
    content: () => content, recovery: () => document.querySelector('[data-testid="agy-restore-unsent-edit"]') };
}

test('Issue #579 direct edits use only current references, paragraph and soft breaks, whitespace and media', async testContext => {
  const { begin, submit, editor, box, calls, state, text, file, mention } = await inlineEditFixture(testContext);
  const reference = file('new.txt');
  const quote = { scopeItem: { case: 'quote', value: { text: 'snippet' } } };
  await begin();
  editor.setEditorState(state([text(' A'), { type: 'linebreak' }, text('B'), mention(reference), text('  ')], [], [mention(quote), { type: 'tab' }, text('C ')]));
  box.setMediaAttachments([{ uri: 'new.png' }]);
  await submit();
  assert.deepEqual(structuredClone(calls[1].items.map(item => item.chunk)), [
    { case: 'text', value: ' A\nB' }, { case: 'item', value: reference }, { case: 'text', value: '  \n\n' },
    { case: 'item', value: quote }, { case: 'text', value: '\tC ' }
  ]);
  assert.deepEqual(structuredClone(calls[1].media), [{ uri: 'new.png' }]);
  await begin();
  editor.setEditorState(state([mention(reference)]));
  box.setMediaAttachments([]);
  await submit('click');
  assert.deepEqual(structuredClone(calls[3].items), [{ chunk: { case: 'item', value: reference } }]);
  assert.equal(calls[3].media.length, 0);
  await begin();
  editor.setEditorState(state([]));
  box.setMediaAttachments([{ uri: 'only.png' }]);
  await submit('click');
  assert.equal(calls[5].items.length, 0);
  assert.equal(calls[5].media[0].uri, 'only.png');
});

test('Issue #579 incomplete conversions keep the live edit and block rollback even with attachments', async testContext => {
  const { adapter, begin, submit, feedback, editor, box, context, calls, state, text, mention, file, content } = await inlineEditFixture(testContext);
  const edit = await begin();
  for (const node of [
    { type: 'unknown', text: 'not plain text' }, { type: 'mention', mentionName: 'label only' },
    { type: 'beautifulMention', data: { data: 'broken' } }, { type: 'contextScopeItemMention', data: { data: '{}', resolving: true } },
    mention({ scopeItem: {} })
  ]) {
    const current = state([text('partial'), node]);
    editor.setEditorState(current);
    await submit('click');
    assert.equal(content(), current);
    assert.equal(edit.status.textContent, feedback.at(-1));
    assert.match(edit.status.textContent, /not reverted/);
  }
  context.__agyNativeBindings = {};
  editor.setEditorState(state([mention(file('new.txt'))]));
  await submit();
  editor.setEditorState(state([text('valid')]));
  box.getMediaAttachments = () => null;
  await submit();
  assert.equal(feedback.length, 7);
  assert.equal(adapter.pendingEdit, edit);
  assert.deepEqual(calls, []);
});

test('Issue #579 failed resend never replaces waiting input and is recoverable only by hand in the right empty composer', async testContext => {
  const fixture = await inlineEditFixture(testContext);
  const { adapter, begin, submit, chat, editor, box, calls, state, text, file, mention, content, recovery } = fixture;
  let fail;
  chat.sendMessage = payload => new Promise((_, reject) => { calls.push(payload); fail = reject; });
  const bottom = content();
  await begin();
  const edited = state([text('B'), { type: 'linebreak' }, mention(file('new.txt'))]);
  editor.setEditorState(edited);
  box.setMediaAttachments([{ uri: 'B.png' }]);
  await submit();
  assert.deepEqual(content(), bottom);
  assert.equal(box.getMediaAttachments()[0].uri, 'bottom.png');
  const waiting = state([text('bottom plus C')]);
  editor.setEditorState(waiting);
  box.setMediaAttachments([...box.getMediaAttachments(), { uri: 'C.png' }]);
  fail(new Error('send failed'));
  await new Promise(resolve => setImmediate(resolve));
  adapter.retryComposerRecoveries();
  assert.equal(adapter.getSuspendedEdit(chat.cascadeId), null);
  const stale = recovery();
  stale.click();
  assert.match(stale.textContent, /clear the current message/);
  assert.equal(content(), waiting);
  assert.deepEqual(box.getMediaAttachments().map(item => item.uri), ['bottom.png', 'C.png']);
  editor.setEditorState(state([]));
  stale.click();
  assert.equal(box.getMediaAttachments().length, 2);
  box.setMediaAttachments([]);
  chat.cascadeId = 'another';
  stale.click();
  adapter.retryComposerRecoveries();
  assert.equal(recovery(), null);
  assert.deepEqual(content(), state([]));
  chat.cascadeId = 'conv-579';
  adapter.retryComposerRecoveries();
  const setMedia = box.setMediaAttachments;
  box.setMediaAttachments = () => { throw Error('not ready'); };
  recovery().click();
  assert.deepEqual(content(), state([]));
  box.setMediaAttachments = setMedia;
  recovery().click();
  assert.equal(recovery(), null);
  assert.deepEqual(content(), edited);
  assert.equal(box.getMediaAttachments()[0].uri, 'B.png');
  assert.equal(calls.length, 2);
});

test('Issue #579 native send hook keeps multiple rejected edits separate without resending', async testContext => {
  const { begin, service, chat, editor, box, calls, state, text, content, recovery } = await inlineEditFixture(testContext);
  for (const value of ['first', 'second']) {
    await begin();
    const payload = { cascadeId: chat.cascadeId, items: [{ chunk: { case: 'text', value } }], media: [{ uri: value }] };
    assert.equal(await service.sendUserCascadeMessage(payload), false);
    assert.deepEqual(content(), state([text('bottom')]));
    assert.equal(box.getMediaAttachments()[0].uri, 'bottom.png');
  }
  for (const value of ['first', 'second']) {
    editor.setEditorState(state([]));
    box.setMediaAttachments([]);
    recovery().click();
    assert.deepEqual(content(), state([text(value)]));
    assert.equal(box.getMediaAttachments()[0].uri, value);
  }
  assert.equal(recovery(), null);
  assert.equal(calls.length, 4);
});

test('context override reaches the native config resolver and restores the default without mutating base config', () => {
  const service={forkConversation(){},sendUserCascadeMessage(payload){return payload;}};
  const element={'__reactFiber$fixture':{tag:10,type:{},memoizedProps:{value:service},return:null}};
  const originalConfig={plannerConfig:{planModel:1417},checkpointConfig:{enabled:true}};
  const originalResolve=()=>originalConfig;
  const context=vm.createContext({document:{querySelector:()=>element},sjc:originalResolve,I:{CascadeConfigSchema:{},CheckpointConfigSchema:{}},tc:(_,value)=>structuredClone(value),Wb:(_,value)=>value});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  context.__agyNativeAdapter.setContextLimit(256000);assert.equal(context.sjc({}).checkpointConfig.maxTokenLimit,256000);
  context.__agyNativeAdapter.setContextLimit(500000);
  const resolved=context.sjc({});
  assert.equal(resolved.checkpointConfig.maxTokenLimit,500000);assert.equal(resolved.checkpointConfig.tokenThreshold,500000);
  assert.equal(resolved.checkpointConfig.enabled,true);assert.equal(originalConfig.checkpointConfig.maxTokenLimit,undefined);
  context.__agyNativeAdapter.setContextLimit(1000000);assert.equal(context.sjc({}).checkpointConfig.maxTokenLimit,1000000);
  context.__agyNativeAdapter.setContextLimit(0);assert.equal(context.sjc,originalResolve);
  assert.throws(()=>context.__agyNativeAdapter.setContextLimit(42),/上下文/);
});

test('stage updates compose with context limits, show live updates and fold them before the final answer',()=>{
  const service={forkConversation(){},sendUserCascadeMessage(payload){return payload;}};
  const element={'__reactFiber$fixture':{tag:10,type:{},memoizedProps:{value:service},return:null}};
  const base={plannerConfig:{noToolExplanation:true,promptSectionCustomizationConfig:{appendPromptSections:[{title:'existing',content:'preserve'}]}},checkpointConfig:{enabled:true}};
  const resolve=()=>base;
  const modelText={type:'step',step:{step:{case:'plannerResponse',value:{response:'Reading the next file.'}}}};
  const final={type:'lastTextResponse',step:{step:{case:'plannerResponse',value:{response:'Final answer'}}}};
  const render=arg=>({leadingSteps:arg.leadingSteps||[],tailSteps:[final],body:{type:'collapsible',isActive:arg.running,content:{groups:arg.groups}}});
  const context=vm.createContext({document:{querySelector:()=>element},sjc:resolve,Yyc:render,I:{},tc:(_,value)=>structuredClone(value),Wb:(_,value)=>value});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const adapter=context.__agyNativeAdapter;
  adapter.setStageUpdates(true);adapter.setContextLimit(1000000);
  const patchedResolve=context.sjc;
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  assert.equal(context.__agyNativeAdapter,adapter);
  assert.equal(context.sjc,patchedResolve);
  const config=context.sjc({});
  assert.equal(config.plannerConfig.noToolExplanation,false);
  assert.equal(config.checkpointConfig.maxTokenLimit,1000000);
  assert.deepEqual(Array.from(config.plannerConfig.promptSectionCustomizationConfig.appendPromptSections,p=>p.title),['existing','powertools_stage_updates']);
  const stagePrompt=config.plannerConfig.promptSectionCustomizationConfig.appendPromptSections[1].content;
  assert.match(stagePrompt,/Before the first substantial tool action/);
  assert.match(stagePrompt,/every 2-3 tool rounds/);
  assert.match(stagePrompt,/update_focus/);
  assert.match(stagePrompt,/update_steps/);
  assert.match(stagePrompt,/Continue executing/);
  assert.equal(base.plannerConfig.noToolExplanation,true);
  assert.equal(base.plannerConfig.promptSectionCustomizationConfig.appendPromptSections.length,1);
  const content=context.Yyc({groups:[modelText],running:true}).body;
  assert.equal(content.type,'inline');assert.equal(content.content.groups[0],modelText);
  const complete=context.Yyc({groups:[modelText],leadingSteps:[modelText],running:false});
  assert.equal(complete.body.type,'collapsible');assert.equal(complete.body.defaultExpanded,false);
  assert.equal(complete.leadingSteps.length,0);assert.equal(complete.body.content.groups.length,2);
  assert.equal(complete.tailSteps[0],final);assert.ok(!complete.body.content.groups.includes(final));
  const thinking={type:'thinkingIndicator',thinking:'not user-facing'};
  assert.equal(context.Yyc({groups:[thinking]}).body.type,'collapsible');
  adapter.setEfficientIO(true);
  let prompts=context.sjc({}).plannerConfig.promptSectionCustomizationConfig.appendPromptSections;
  assert.deepEqual(Array.from(prompts,p=>p.title),['existing','powertools_stage_updates','powertools_efficient_io']);
  assert.match(prompts.at(-1).content,/prefer rg/);
  assert.match(prompts.at(-1).content,/operating system/);
  adapter.setStageUpdates(false);
  assert.equal(context.Yyc,render);
  assert.equal(context.sjc({}).checkpointConfig.maxTokenLimit,1000000);
  assert.equal(context.sjc({}).plannerConfig.noToolExplanation,true);
  prompts=context.sjc({}).plannerConfig.promptSectionCustomizationConfig.appendPromptSections;
  assert.deepEqual(Array.from(prompts,p=>p.title),['existing','powertools_efficient_io']);
  adapter.setContextLimit(0);assert.notEqual(context.sjc,resolve);
  adapter.setEfficientIO(false);assert.equal(context.sjc,resolve);
  adapter.dispose();assert.equal(context.Yyc,render);
  assert.equal(adapter.active,false);
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  assert.notEqual(context.__agyNativeAdapter,adapter);
  assert.equal(context.__agyNativeAdapter.active,true);
});

test('setSidebarProjectLimit controls per-project visible rows, supports show-all, and restores cleanly',()=>{
  const nativeFlat=args=>{
    const out=[];
    for(const g of args.groups){
      out.push({type:'header',id:`header-${g.id}`,label:g.label});
      const collapsed=args.onlyShowFirstFewConvos?.[g.id]??true;
      const slice=collapsed?g.items.slice(0,6):g.items;
      for(const it of slice)out.push({type:'row',id:it.cascadeId,cascadeId:it.cascadeId,isIndented:true,groupId:g.id});
      if(g.items.length>6)out.push({type:'show-more',id:`show-more-${g.id}`,label:collapsed?`See all (${g.items.length})`:'See less',groupId:g.id,isIndented:true});
    }
    return out;
  };
  const context=vm.createContext({
    document:{querySelector:()=>null},
    __agyNativeBindings:{names:{resolve:'sjc',segment:'Yyc',menu:'lHc',sidebarItems:'VWc'}},
    VWc:nativeFlat
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const adapter=context.__agyNativeAdapter;
  const groups=[{id:'p1',label:'Proj1',items:Array.from({length:8},(_,i)=>({cascadeId:`c${i}`}))}];
  const call=flags=>context.VWc({groups,groupBy:'project',onlyShowFirstFewConvos:flags});

  adapter.setSidebarProjectLimit(2);
  let items=call({});
  assert.equal(items.filter(x=>x.type==='row').length,2);
  assert.equal(items.at(-1).type,'show-more');assert.equal(items.at(-1).label,'See all (8)');

  items=call({p1:false});
  assert.equal(items.filter(x=>x.type==='row').length,8);
  assert.equal(items.at(-1).label,'See less');

  adapter.setSidebarProjectLimit(-1);
  items=call({});
  assert.equal(items.filter(x=>x.type==='row').length,8);
  assert.equal(items.some(x=>x.type==='show-more'),false);

  adapter.setSidebarProjectLimit(0);
  assert.equal(context.VWc,nativeFlat);
  adapter.setSidebarProjectLimit(3);
  adapter.dispose();
  assert.equal(context.VWc,nativeFlat);
});

test('Issue #671: refreshSidebarList falls back to localized/aside sidebar selectors and resets expanded groups when limit changes after init',async t=>{
  const { JSDOM }=await import('jsdom');
  const { window }=new JSDOM('<aside></aside><aside role="navigation" aria-label="Barre latérale" data-agy-original-aria-label="Sidebar"><div data-testid="sidebar-navigation-items"></div></aside>');
  t.after(()=>window.close());
  const { document }=window;
  const [decoyAside,sidebarNode]=document.querySelectorAll('aside');
  const nativeFlat=args=>{
    const out=[];
    for(const g of args.groups){
      out.push({type:'header',id:`header-${g.id}`,label:g.label});
      const collapsed=args.onlyShowFirstFewConvos?.[g.id]??true;
      const slice=collapsed?g.items.slice(0,6):g.items;
      for(const it of slice)out.push({type:'row',id:it.cascadeId,cascadeId:it.cascadeId,isIndented:true,groupId:g.id});
      if(g.items.length>6)out.push({type:'show-more',id:`show-more-${g.id}`,label:collapsed?`See all (${g.items.length})`:'See less',groupId:g.id,isIndented:true});
    }
    return out;
  };
  let sidebarState={onlyShowFirstFewConvos:{p1:false},otherFlag:true};
  let dispatchCount=0;
  const listFiber={
    memoizedState:{
      memoizedState:sidebarState,
      queue:{
        dispatch(updater){
          dispatchCount++;
          sidebarState=typeof updater==='function'?updater(sidebarState):updater;
          listFiber.memoizedState.memoizedState=sidebarState;
        }
      }
    }
  };
  sidebarNode['__reactFiber$sb']=listFiber;
  let decoyDispatches=0;
  const decoyFiber={memoizedState:{memoizedState:sidebarState,queue:{dispatch(){decoyDispatches++;}}}};
  decoyAside['__reactFiber$decoy']=decoyFiber;
  const context=vm.createContext({
    document,
    __agyNativeBindings:{names:{resolve:'sjc',segment:'Yyc',menu:'lHc',sidebarItems:'VWc'}},
    VWc:nativeFlat
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const adapter=context.__agyNativeAdapter;
  const groups=[{id:'p1',label:'Proj1',items:Array.from({length:8},(_,i)=>({cascadeId:`c${i}`}))}];
  const call=()=>context.VWc({groups,groupBy:'project',onlyShowFirstFewConvos:sidebarState.onlyShowFirstFewConvos});

  // 1. Initial hydration preserves existing manual expansion while still refreshing via localized selector
  adapter.setEnabled(true);
  adapter.setSidebarProjectLimit(5);
  assert.equal(dispatchCount,1);
  assert.deepEqual(JSON.parse(JSON.stringify(sidebarState)),{onlyShowFirstFewConvos:{p1:false},otherFlag:true});
  assert.equal(call().filter(x=>x.type==='row').length,8);

  // 2. Subsequent user change to a concrete limit resets expanded groups and collapses immediately
  adapter.setEnabled(true);
  adapter.setSidebarProjectLimit(2);
  assert.equal(dispatchCount,2);
  assert.deepEqual(JSON.parse(JSON.stringify(sidebarState)),{onlyShowFirstFewConvos:{},otherFlag:true});
  let items=call();
  assert.equal(items.filter(x=>x.type==='row').length,2);
  assert.equal(items.at(-1).label,'See all (8)');

  // 3. Switching to show-all (-1) or toggling enabled preserves manual expand state; fallback to aside works too
  sidebarState={onlyShowFirstFewConvos:{p1:false},otherFlag:true};
  sidebarNode['__reactFiber$sb'].memoizedState.memoizedState=sidebarState;
  sidebarNode.removeAttribute('data-agy-original-aria-label');
  // The root sibling belongs to another panel, outside the sidebar subtree.
  sidebarNode['__reactFiber$sb']={child:listFiber,sibling:decoyFiber};
  adapter.setSidebarProjectLimit(-1);
  assert.equal(dispatchCount,3);
  assert.equal(decoyDispatches,0);
  assert.deepEqual(JSON.parse(JSON.stringify(sidebarState)),{onlyShowFirstFewConvos:{p1:false},otherFlag:true});

  adapter.setEnabled(false);
  adapter.setEnabled(true);
  assert.deepEqual(JSON.parse(JSON.stringify(sidebarState)),{onlyShowFirstFewConvos:{p1:false},otherFlag:true});

  // 4. Switching back to default (0) resets expanded groups as well
  adapter.setSidebarProjectLimit(0);
  assert.deepEqual(JSON.parse(JSON.stringify(sidebarState)),{onlyShowFirstFewConvos:{},otherFlag:true});
  assert.equal(context.VWc,nativeFlat);
  adapter.dispose();
});

test('Issue #800: sidebarProjectLimit re-applies on same value and retries with backoff when sidebar mounts after startup',async t=>{
  const { JSDOM }=await import('jsdom');
  const nativeClientCode=readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8');
  const nativeFlat=args=>{
    const out=[];
    for(const g of args.groups){
      out.push({type:'header',id:`header-${g.id}`,label:g.label});
      const collapsed=args.onlyShowFirstFewConvos?.[g.id]??true;
      const slice=collapsed?g.items.slice(0,6):g.items;
      for(const it of slice)out.push({type:'row',id:it.cascadeId,cascadeId:it.cascadeId,isIndented:true,groupId:g.id});
    }
    return out;
  };
  const createHarness=()=>{
    const { window }=new JSDOM('<div id="app"></div>');
    t.after(()=>window.close());
    const { document }=window;
    let timerId=1;
    const timers=new Map();
    const clearedIds=[];
    const context=vm.createContext({
      document,
      setTimeout(fn,ms){const id=timerId++;timers.set(id,{fn,ms});return id;},
      clearTimeout(id){clearedIds.push(id);timers.delete(id);},
      __agyNativeBindings:{names:{resolve:'sjc',segment:'Yyc',menu:'lHc',sidebarItems:'VWc'}},
      VWc:nativeFlat
    });
    vm.runInContext(nativeClientCode,context);
    let sidebarState={onlyShowFirstFewConvos:{p1:false},otherFlag:true};
    let dispatchCount=0;
    const mountSidebar=()=>{
      const aside=document.createElement('aside');
      aside.setAttribute('role','navigation');
      aside.setAttribute('aria-label','Sidebar');
      const listFiber={
        memoizedState:{
          memoizedState:sidebarState,
          queue:{
            dispatch(updater){
              dispatchCount++;
              sidebarState=typeof updater==='function'?updater(sidebarState):updater;
              listFiber.memoizedState.memoizedState=sidebarState;
            }
          }
        }
      };
      aside['__reactFiber$sb']=listFiber;
      document.getElementById('app').appendChild(aside);
    };
    const groups=[{id:'p1',label:'Proj1',items:Array.from({length:5},(_,i)=>({cascadeId:`c${i}`}))}];
    const call=()=>context.VWc({groups,groupBy:'project',onlyShowFirstFewConvos:{}});
    return{
      adapter:context.__agyNativeAdapter,
      timers,
      clearedIds,
      mountSidebar,
      call,
      get dispatchCount(){return dispatchCount;},
      get sidebarState(){return sidebarState;}
    };
  };

  // Scenario 1: same-value setSidebarProjectLimit(1) re-applies immediately once sidebar mounts
  const h1=createHarness();
  h1.adapter.setEnabled(true);
  h1.adapter.setSidebarProjectLimit(1);
  assert.equal(h1.dispatchCount,0);
  assert.equal(h1.timers.size,1);
  h1.mountSidebar();
  h1.adapter.setSidebarProjectLimit(1);
  assert.equal(h1.dispatchCount,1);
  assert.equal(h1.timers.size,0);
  assert.equal(h1.call().filter(x=>x.type==='row').length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(h1.sidebarState)),{onlyShowFirstFewConvos:{p1:false},otherFlag:true});
  h1.adapter.dispose();

  // Scenario 2: backoff retry automatically refreshes after delayed mount and stops; dispose clears pending timers
  const h2=createHarness();
  h2.adapter.setEnabled(true);
  h2.adapter.setSidebarProjectLimit(1);
  assert.equal(h2.dispatchCount,0);
  assert.equal(h2.timers.size,1);
  // First retry runs before sidebar mounts -> schedules next backoff timer
  const [firstId,firstTimer]=[...h2.timers.entries()][0];
  h2.timers.delete(firstId);
  firstTimer.fn();
  assert.equal(h2.dispatchCount,0);
  assert.equal(h2.timers.size,1);
  // Sidebar mounts before second retry -> dispatches once, preserves manual expand state, stops retrying
  h2.mountSidebar();
  const [secondId,secondTimer]=[...h2.timers.entries()][0];
  h2.timers.delete(secondId);
  secondTimer.fn();
  assert.equal(h2.dispatchCount,1);
  assert.equal(h2.timers.size,0);
  assert.deepEqual(JSON.parse(JSON.stringify(h2.sidebarState)),{onlyShowFirstFewConvos:{p1:false},otherFlag:true});
  h2.adapter.dispose();

  // Scenario 3: dispose clears pending un-fired retry timer
  const h3=createHarness();
  h3.adapter.setEnabled(true);
  h3.adapter.setSidebarProjectLimit(2);
  assert.equal(h3.timers.size,1);
  const [pendingId]=[...h3.timers.keys()];
  h3.adapter.dispose();
  assert.equal(h3.timers.size,0);
  assert.ok(h3.clearedIds.includes(pendingId));
});

function createSidebarExternalStore(initialValue, { onNotify } = {}) {
  let current = initialValue;
  let snapshotFn = () => current;
  let setValueCalls = 0;
  let notifyCount = 0;
  const updates = [];
  const persisted = [];
  const store = {
    subscribe() { return () => {}; },
    get getSnapshot() { return snapshotFn; },
    setValue(updater) {
      setValueCalls++;
      const prev = current;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (Object.is(next, prev)) return;
      current = next;
      snapshotFn = () => current;
      notifyCount++;
      updates.push({ prev, next, snapshotFn });
      persisted.push(JSON.parse(JSON.stringify(next)));
      onNotify?.(next, snapshotFn);
    }
  };
  return {
    store,
    get value() { return current; },
    set value(next) { current = next; snapshotFn = () => current; },
    get setValueCalls() { return setValueCalls; },
    get notifyCount() { return notifyCount; },
    updates,
    persisted
  };
}

test('Antigravity 2.43+ useSyncExternalStore refreshes sidebar, resets expanded cache, and handles pre-commit consecutive updates', async t => {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM('<aside role="navigation" aria-label="Sidebar"><div data-testid="sidebar-navigation-items"></div></aside>');
  t.after(() => window.close());
  const { document } = window;
  const sidebarNode = document.querySelector('aside');

  const nativeFlat = args => {
    const out = [];
    for (const g of args.groups) {
      out.push({ type: 'header', id: `header-${g.id}`, label: g.label });
      const collapsed = args.onlyShowFirstFewConvos?.[g.id] ?? true;
      const slice = collapsed ? g.items.slice(0, 6) : g.items;
      for (const it of slice) out.push({ type: 'row', id: it.cascadeId, cascadeId: it.cascadeId, isIndented: true, groupId: g.id });
      if (g.items.length > 6) out.push({ type: 'show-more', id: `show-more-${g.id}`, label: collapsed ? `See all (${g.items.length})` : 'See less', groupId: g.id, isIndented: true });
    }
    return out;
  };

  let unrelatedCalls = 0;
  let disabledCalls = 0;
  let falsyEnabledCalls = 0;
  let autoCommit = true;

  const hSync = { memoizedState: null, queue: null, next: null };
  const zra = createSidebarExternalStore(
    { onlyShowFirstFewConvos: { p1: false }, otherFlag: true },
    {
      onNotify(next, snapFn) {
        if (!autoCommit) return;
        hSync.memoizedState = next;
        hSync.queue = { value: next, getSnapshot: snapFn };
      }
    }
  );
  hSync.memoizedState = zra.value;
  hSync.queue = { value: zra.value, getSnapshot: zra.store.getSnapshot };

  const unrelatedStore = {
    subscribe() { return () => {}; },
    getSnapshot: () => ['p1'],
    setValue() { unrelatedCalls++; }
  };
  const disabledStore = {
    subscribe() { return () => {}; },
    getSnapshot: () => ({ onlyShowFirstFewConvos: {} }),
    setValue() { disabledCalls++; }
  };
  const falsyEnabledStore = {
    subscribe() { return () => {}; },
    getSnapshot: () => ({ onlyShowFirstFewConvos: {} }),
    setValue() { falsyEnabledCalls++; }
  };

  // Mimic Antigravity 2.43+ Ak hook chain on the same Fiber:
  // unrelated Ak store -> disabled Yra stores -> sidebar_section_display store -> useLayoutEffect -> useSyncExternalStore (no dispatch)
  sidebarNode['__reactFiber$sb'] = {
    memoizedState: {
      memoizedState: { enabled: true, key: 'projectsOrder', store: unrelatedStore },
      next: {
        memoizedState: { enabled: false, key: 'sidebar_section_display', store: disabledStore },
        next: {
          memoizedState: { enabled: 0, key: 'sidebar_section_display', store: falsyEnabledStore },
          next: {
            memoizedState: { enabled: true, key: 'sidebar_section_display', store: zra.store },
            next: {
              memoizedState: { tag: 4, create() {} },
              next: hSync
            }
          }
        }
      }
    }
  };

  const context = vm.createContext({
    document,
    __agyNativeBindings: { names: { resolve: 'sjc', segment: 'Yyc', menu: 'lHc', sidebarItems: 'VWc' } },
    VWc: nativeFlat
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const groups = [{ id: 'p1', label: 'Proj1', items: Array.from({ length: 8 }, (_, i) => ({ cascadeId: `c${i}` })) }];
  const renderSidebar = () => context.VWc({ groups, groupBy: 'project', onlyShowFirstFewConvos: zra.value.onlyShowFirstFewConvos });

  // 1. Initial hydration (resetExpanded === false): emits a fresh reference, notifies once, preserves manual expand state
  const initSnapFn = zra.store.getSnapshot;
  adapter.setEnabled(true);
  adapter.setSidebarProjectLimit(5);
  assert.equal(zra.setValueCalls, 1);
  assert.equal(zra.notifyCount, 1);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.notEqual(zra.store.getSnapshot, initSnapFn);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: { p1: false }, otherFlag: true });
  assert.equal(renderSidebar().filter(x => x.type === 'row').length, 8);
  assert.equal(unrelatedCalls, 0);
  assert.equal(disabledCalls, 0);
  assert.equal(falsyEnabledCalls, 0);

  // 2. User changes to concrete limit (5 -> 2): resets onlyShowFirstFewConvos to {}, persists, and collapses immediately
  adapter.setSidebarProjectLimit(2);
  assert.equal(zra.setValueCalls, 2);
  assert.equal(zra.notifyCount, 2);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: {}, otherFlag: true });
  assert.deepEqual(zra.persisted.at(-1), { onlyShowFirstFewConvos: {}, otherFlag: true });
  let items = renderSidebar();
  assert.equal(items.filter(x => x.type === 'row').length, 2);
  assert.equal(items.at(-1).label, 'See all (8)');

  // 3. Changing concrete limit when onlyShowFirstFewConvos is ALREADY {} (2 -> 3) still emits a fresh reference and re-renders
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value.onlyShowFirstFewConvos)), {});
  adapter.setSidebarProjectLimit(3);
  assert.equal(zra.setValueCalls, 3);
  assert.equal(zra.notifyCount, 3);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: {}, otherFlag: true });
  items = renderSidebar();
  assert.equal(items.filter(x => x.type === 'row').length, 3);
  assert.equal(items.at(-1).label, 'See all (8)');

  // 4. All remaining resetExpanded === false paths (-1, setEnabled(false), setEnabled(true)) emit next !== prev and increment notifyCount
  zra.value = { onlyShowFirstFewConvos: { p1: false }, otherFlag: true };
  hSync.memoizedState = zra.value;
  hSync.queue = { value: zra.value, getSnapshot: zra.store.getSnapshot };

  adapter.setSidebarProjectLimit(-1);
  assert.equal(zra.setValueCalls, 4);
  assert.equal(zra.notifyCount, 4);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: { p1: false }, otherFlag: true });
  items = renderSidebar();
  assert.equal(items.filter(x => x.type === 'row').length, 8);
  assert.equal(items.some(x => x.type === 'show-more'), false);

  adapter.setEnabled(false);
  assert.equal(zra.setValueCalls, 5);
  assert.equal(zra.notifyCount, 5);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: { p1: false }, otherFlag: true });

  adapter.setEnabled(true);
  assert.equal(zra.setValueCalls, 6);
  assert.equal(zra.notifyCount, 6);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: { p1: false }, otherFlag: true });

  // 5. Switching back to default (0) resets expanded groups and restores native VWc
  adapter.setSidebarProjectLimit(0);
  assert.equal(zra.setValueCalls, 7);
  assert.equal(zra.notifyCount, 7);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: {}, otherFlag: true });
  assert.equal(context.VWc, nativeFlat);

  // 6. Consecutive synchronous limit changes before React commits (hSync.queue.getSnapshot stays stale while store.getSnapshot rotates)
  autoCommit = false;
  const staleSyncSnapshotFn = hSync.queue.getSnapshot;
  const callsBeforeBurst = zra.setValueCalls;
  const notifiesBeforeBurst = zra.notifyCount;
  adapter.setSidebarProjectLimit(2);
  adapter.setSidebarProjectLimit(3);
  assert.equal(hSync.queue.getSnapshot, staleSyncSnapshotFn);
  assert.notEqual(zra.store.getSnapshot, staleSyncSnapshotFn);
  assert.equal(zra.setValueCalls, callsBeforeBurst + 2);
  assert.equal(zra.notifyCount, notifiesBeforeBurst + 2);
  assert.notEqual(zra.updates.at(-2).next, zra.updates.at(-2).prev);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  items = renderSidebar();
  assert.equal(items.filter(x => x.type === 'row').length, 3);
  assert.equal(items.at(-1).label, 'See all (8)');

  assert.equal(unrelatedCalls, 0);
  assert.equal(disabledCalls, 0);
  assert.equal(falsyEnabledCalls, 0);
  adapter.dispose();
});

test('Antigravity 2.43+ useSyncExternalStore retries with backoff when sidebar mounts after startup (#800)', async t => {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM('<div id="app"></div>');
  t.after(() => window.close());
  const { document } = window;
  let timerId = 1;
  const timers = new Map();
  const context = vm.createContext({
    document,
    setTimeout(fn, ms) { const id = timerId++; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    __agyNativeBindings: { names: { resolve: 'sjc', segment: 'Yyc', menu: 'lHc', sidebarItems: 'VWc' } },
    VWc: args => args.groups
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  const hSync = { memoizedState: null, queue: null, next: null };
  const zra = createSidebarExternalStore(
    { onlyShowFirstFewConvos: { p1: false }, otherFlag: true },
    {
      onNotify(next, snapFn) {
        hSync.memoizedState = next;
        hSync.queue = { value: next, getSnapshot: snapFn };
      }
    }
  );
  hSync.memoizedState = zra.value;
  hSync.queue = { value: zra.value, getSnapshot: zra.store.getSnapshot };

  adapter.setEnabled(true);
  adapter.setSidebarProjectLimit(3);
  assert.equal(zra.setValueCalls, 0);
  assert.equal(zra.notifyCount, 0);
  assert.equal(timers.size, 1);

  // Mount the 2.43+ useSyncExternalStore sidebar and fire the scheduled backoff timer
  const aside = document.createElement('aside');
  aside.setAttribute('role', 'navigation');
  aside.setAttribute('aria-label', 'Sidebar');
  aside['__reactFiber$sb'] = {
    memoizedState: {
      memoizedState: { enabled: true, key: 'sidebar_section_display', store: zra.store },
      next: hSync
    }
  };
  document.getElementById('app').appendChild(aside);

  const [retryId, retryTimer] = [...timers.entries()][0];
  timers.delete(retryId);
  retryTimer.fn();

  assert.equal(zra.setValueCalls, 1);
  assert.equal(zra.notifyCount, 1);
  assert.notEqual(zra.updates.at(-1).next, zra.updates.at(-1).prev);
  assert.equal(timers.size, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(zra.value)), { onlyShowFirstFewConvos: { p1: false }, otherFlag: true });
  adapter.dispose();
});

test('Antigravity 2.43+ external store refresh enforces guards, error isolation, hook order, fallback state, and legacy/clock precedence', () => {
  const nativeClientCode = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const now = 1_798_047_904_212;
  const createCtx = fiber => {
    const context = vm.createContext({
      Date: { now: () => now },
      document: { querySelector: () => (fiber ? { __reactFiber$sb: fiber } : null) },
      __agyNativeBindings: { names: { sidebarItems: 'VWc' } },
      VWc: args => args
    });
    vm.runInContext(nativeClientCode, context);
    return context.__agyNativeAdapter;
  };

  // 1. Missing target hook (onlyShowFirstFewConvos absent on Fiber) must never trigger store.setValue
  const orphanZra = createSidebarExternalStore({ onlyShowFirstFewConvos: { p1: false } });
  const orphanAdapter = createCtx({
    memoizedState: {
      memoizedState: { enabled: true, key: 'sidebar_section_display', store: orphanZra.store },
      next: { memoizedState: { unrelated: true }, next: null }
    }
  });
  orphanAdapter.setSidebarProjectLimit(2);
  assert.equal(orphanZra.setValueCalls, 0);
  assert.equal(orphanZra.notifyCount, 0);
  orphanAdapter.dispose();

  // 2. Omitted `enabled` field is accepted, falsy `enabled` values are excluded, reversed hook order works, and throwing getSnapshot is skipped
  const reversedZra = createSidebarExternalStore({ onlyShowFirstFewConvos: { p1: false }, keepMe: 1 });
  let skippedDisabledCalls = 0;
  let throwingSnapCalls = 0;
  const disabledHooks = [false, 0, '', null, undefined].reduceRight(
    (next, enabled) => ({
      memoizedState: {
        enabled,
        store: {
          getSnapshot: () => ({ onlyShowFirstFewConvos: {} }),
          setValue() { skippedDisabledCalls++; }
        }
      },
      next
    }),
    {
      memoizedState: {
        enabled: true,
        store: {
          getSnapshot() { throw new Error('snapshot boom'); },
          setValue() { throwingSnapCalls++; }
        }
      },
      next: {
        // Omitted `enabled` field on a valid store wrapper after the target hook
        memoizedState: { store: reversedZra.store },
        next: null
      }
    }
  );
  const reversedAdapter = createCtx({
    memoizedState: {
      memoizedState: reversedZra.value,
      queue: { value: reversedZra.value, getSnapshot: reversedZra.store.getSnapshot },
      next: disabledHooks
    }
  });
  reversedAdapter.setSidebarProjectLimit(2);
  assert.equal(skippedDisabledCalls, 0);
  assert.equal(throwingSnapCalls, 0);
  assert.equal(reversedZra.setValueCalls, 1);
  assert.equal(reversedZra.notifyCount, 1);
  assert.notEqual(reversedZra.updates.at(-1).next, reversedZra.updates.at(-1).prev);
  assert.deepEqual(JSON.parse(JSON.stringify(reversedZra.value)), { onlyShowFirstFewConvos: { p1: false }, keepMe: 1 });
  reversedAdapter.dispose();

  // 3. Throwing setValue on one Fiber does not throw uncaught and allows traversal to succeed on a child Fiber
  let badSetCalls = 0;
  const childZra = createSidebarExternalStore({ onlyShowFirstFewConvos: { p1: false } });
  const badFiber = {
    memoizedState: {
      memoizedState: {
        enabled: true,
        store: {
          getSnapshot: () => ({ onlyShowFirstFewConvos: {} }),
          setValue() { badSetCalls++; throw new Error('setValue boom'); }
        }
      },
      next: { memoizedState: { onlyShowFirstFewConvos: {} }, queue: { value: {} }, next: null }
    },
    child: {
      memoizedState: {
        memoizedState: { enabled: true, store: childZra.store },
        next: { memoizedState: childZra.value, queue: { value: childZra.value, getSnapshot: childZra.store.getSnapshot }, next: null }
      }
    }
  };
  const fallbackAdapter = createCtx(badFiber);
  fallbackAdapter.setSidebarProjectLimit(2);
  assert.equal(badSetCalls, 1);
  assert.equal(childZra.setValueCalls, 1);
  assert.equal(childZra.notifyCount, 1);
  assert.notEqual(childZra.updates.at(-1).next, childZra.updates.at(-1).prev);
  fallbackAdapter.dispose();

  // 4. Malformed prev values (null, array, primitive) safely fall back to { onlyShowFirstFewConvos: {} }
  for (const malformedPrev of [null, undefined, ['bad'], 'bad']) {
    let internalVal = malformedPrev;
    let calls = 0;
    let notifies = 0;
    const store = {
      getSnapshot: () => ({ onlyShowFirstFewConvos: {} }),
      setValue(updater) {
        calls++;
        const prev = internalVal;
        const next = updater(prev);
        if (Object.is(next, prev)) return;
        internalVal = next;
        notifies++;
      }
    };
    const badPrevAdapter = createCtx({
      memoizedState: {
        memoizedState: { enabled: true, store },
        next: { memoizedState: { onlyShowFirstFewConvos: {} }, queue: { value: {} }, next: null }
      }
    });
    badPrevAdapter.setSidebarProjectLimit(2);
    assert.equal(calls, 1);
    assert.equal(notifies, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(internalVal)), { onlyShowFirstFewConvos: {} });
    badPrevAdapter.dispose();
  }

  // 5. Legacy useState (queue.dispatch) takes precedence over sibling externalStore.setValue
  let legacyDispatches = 0;
  const siblingZra = createSidebarExternalStore({ onlyShowFirstFewConvos: { p1: false } });
  const legacyAdapter = createCtx({
    memoizedState: {
      memoizedState: { enabled: true, store: siblingZra.store },
      next: {
        memoizedState: { onlyShowFirstFewConvos: { p1: false } },
        queue: { dispatch() { legacyDispatches++; } },
        next: null
      }
    }
  });
  legacyAdapter.setSidebarProjectLimit(2);
  assert.equal(legacyDispatches, 1);
  assert.equal(siblingZra.setValueCalls, 0);
  legacyAdapter.dispose();
});

test('composerCascadeId resolves nearest conversationId or effectiveCascadeId for side-question and split-pane composers',()=>{
  const context=vm.createContext({document:{querySelector:()=>null}});
  vm.runInContext(readFileSync(new URL('../lib/native-client.js',import.meta.url),'utf8'),context);
  const adapter=context.__agyNativeAdapter;
  const sideQuestionEl={
    '__reactFiber$sq':{
      memoizedProps:{},
      return:{
        memoizedProps:{conversationId:'sq-123',parentCascadeId:'main-1',isSideQuestion:true},
        return:{memoizedProps:{cascadeId:'main-1'},return:null}
      }
    }
  };
  const effectiveEl={
    '__reactFiber$eff':{
      memoizedProps:{effectiveCascadeId:'sq-456',parentCascadeId:'main-1'},
      return:{memoizedProps:{cascadeId:'main-1'},return:null}
    }
  };
  assert.equal(adapter.composerCascadeId(sideQuestionEl),'sq-123');
  assert.equal(adapter.composerCascadeId(effectiveEl),'sq-456');
});

test('fileTreeEntry extracts file and folder URIs and attachFileToComposer routes media via attachFiles and files/dirs via native mention helpers', async () => {
  const attached = [];
  const fileMentions = [];
  const scopeMentions = [];
  let focused = 0;
  const editor = { focus() { focused++; } };
  const box = {
    lexicalRef: { current: editor },
    async attachFiles(files) { attached.push(...files); },
    getInputCardElement: () => ({ scrollIntoView() {} })
  };
  const inputBoxEl = {
    '__reactFiber$ib': {
      tag: 10,
      memoizedProps: { value: { inputBoxRef: { current: box }, getLexicalEditor: () => editor } },
      return: null
    }
  };
  const treeRowEl = {
    '__reactFiber$row': {
      memoizedProps: {},
      return: {
        memoizedProps: { entry: { uri: 'file:///workspace/assets/logo.png', fileType: 1 } },
        return: null
      }
    }
  };
  const dirRowEl = {
    '__reactFiber$dir': {
      memoizedProps: { entry: { uri: 'file:///workspace/docs', fileType: 2 } },
      return: null
    }
  };
  const context = vm.createContext({
    atob,
    Uint8Array,
    File,
    document: {
      activeElement: null,
      querySelector: sel => sel.includes('agent-input-box') ? inputBoxEl : null
    },
    MUa: (ed, uri) => fileMentions.push({ ed, uri }),
    Shd: (kind, uri) => ({ kind, uri }),
    Gy: (ed, item) => scopeMentions.push({ ed, item })
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  const childInFileRow = { closest: sel => sel === '[role="treeitem"]' ? treeRowEl : null };
  const childInDirRow = { closest: sel => sel === '[role="treeitem"]' ? dirRowEl : null };
  assert.deepEqual({ ...adapter.fileTreeEntry(childInFileRow) }, { uri: 'file:///workspace/assets/logo.png', isDirectory: false });
  assert.deepEqual({ ...adapter.fileTreeEntry(childInDirRow) }, { uri: 'file:///workspace/docs', isDirectory: true });

  const mediaRes = await adapter.attachFileToComposer({
    mode: 'media',
    name: 'logo.png',
    mimeType: 'image/png',
    base64: Buffer.from('PNGDATA').toString('base64')
  });
  assert.equal(mediaRes.mode, 'media');
  assert.equal(attached.length, 1);
  assert.equal(attached[0].name, 'logo.png');
  assert.equal(attached[0].type, 'image/png');
  assert.equal(attached[0].size, 7);

  const fileRes = await adapter.attachFileToComposer({
    mode: 'mention',
    kind: 'file',
    uri: 'file:///workspace/src/app.js',
    name: 'app.js'
  });
  assert.equal(fileRes.mode, 'mention');
  assert.deepEqual(fileMentions, [{ ed: editor, uri: 'file:///workspace/src/app.js' }]);

  const dirRes = await adapter.attachFileToComposer({
    mode: 'mention',
    kind: 'directory',
    isDirectory: true,
    uri: 'file:///workspace/docs',
    name: 'docs'
  });
  assert.equal(dirRes.kind, 'directory');
  assert.deepEqual(scopeMentions, [{ ed: editor, item: { kind: 'directory', uri: 'file:///workspace/docs' } }]);
  assert.equal(focused, 3);
});

test('stable sendUserCascadeMessage wrapper preserves edit revert even when composer destructured send while config overrides were off', async () => {
  const events = [];
  const editor = { getEditorState: () => ({ toJSON: () => ({ root: {} }) }), setEditorState() {}, focus() {} };
  const box = { lexicalRef: { current: editor }, getMediaAttachments: () => [], setMediaAttachments() {}, floatingContentRef: { current: {} } };
  const inputBox = { parentNode: null, nextSibling: null };
  const bottomDock = { isConnected: true, children: [inputBox], insertBefore() {} };
  inputBox.parentNode = bottomDock; inputBox.parentElement = bottomDock;
  const service = {
    forkConversation() {},
    async cancelCascadeInvocation() {},
    async sendUserCascadeMessage(payload) { events.push(['send', payload.cascadeId]); return payload; }
  };
  const stepHandler = {
    async revertToIndex(id, idx, opts) { events.push(['revert', id, idx, opts]); }
  };
  const message = { cascadeId: 'conv-stable', metadata: { index: 4 }, step: { items: [{ chunk: { case: 'text', value: 'old' } }], media: [], artifactComments: [], fileDiffComments: [], fileComments: [] } };
  const element = {
    isConnected: true, attrs: new Set(), children: [],
    setAttribute() {}, removeAttribute() {}, prepend() {},
    closest: () => ({ querySelector: () => inputBox }),
    '__reactFiber$fixture': {
      tag: 0, memoizedProps: message,
      return: {
        tag: 10, type: {}, memoizedProps: { value: { stepHandler } },
        return: {
          tag: 10, type: {}, memoizedProps: { value: { inputBoxRef: { current: box }, getLexicalEditor: () => editor } },
          return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
        }
      }
    }
  };
  const makeNode = () => ({ dataset: {}, className: '', textContent: '', append() {}, addEventListener() {}, remove() {} });
  const context = vm.createContext({
    document: { querySelector: () => element, createElement: makeNode },
    HU: m => m.index,
    LN: items => JSON.stringify({ root: { items } }),
    IJ: (_, json) => JSON.parse(json),
    I: { CascadeConfigSchema: {} }, tc: (_, v) => structuredClone(v), Wb: (_, v) => v
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  // All config overrides OFF when conversation mounts and destructures sendUserCascadeMessage (just like native useMemo)
  adapter.setStageUpdates(false);
  adapter.setEfficientIO(false);
  adapter.setContextLimit(0);
  adapter.ensureRequestHook();
  const capturedSend = service.sendUserCascadeMessage;

  // Later user clicks Edit -> composer calls the previously captured send closure
  await adapter.beginEdit(element);
  await capturedSend({ cascadeId: 'conv-stable', items: [{ chunk: { case: 'text', value: 'edited' } }], media: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    ['revert', 'conv-stable', 3, { conversationOnly: true }],
    ['send', 'conv-stable']
  ]);
});

test('createProjectsFromDroppedEntries creates git and plain folder projects, deduplicates/unarchives existing, skips files, and navigates', async () => {
  const sidebarDropCode = readFileSync(new URL('../lib/native-sidebar-drop.mjs', import.meta.url), 'utf8')
    .replaceAll('export function', 'function');
  const clientCode = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');

  const existingProjects = [
    {
      project: {
        id: 'existing-active',
        name: 'app',
        archived: false,
        backendType: 1,
        projectResources: { resources: [{ type: { case: 'folderUri', value: 'file:///fixtures/team/existing-app' } }] }
      }
    },
    {
      project: {
        id: 'existing-archived',
        name: 'old-app',
        archived: true,
        backendType: 1,
        projectResources: { resources: [{ type: { case: 'gitFolder', value: { folderUri: 'file:///fixtures/team/old-app/' } } }] }
      }
    }
  ];
  const createdCalls = [];
  const updatedCalls = [];
  const placeholderCalls = [];
  const storedItems = [];
  const navigations = [];

  const pms = {
    projectsStateProvider: { getState: () => existingProjects },
    resolveFolder: async uri => uri.includes('git-repo') ? { type: 1, uri } : { type: 0, uri },
    getRepoInfos: async () => [{ branches: [{ name: 'dev' }, { name: 'main' }] }],
    createProject: async project => { createdCalls.push(project); },
    updateProject: async project => { updatedCalls.push(project); },
    addPlaceholderProject: project => { placeholderCalls.push(project); }
  };
  const service = {
    forkConversation() {},
    statUri: async ({ uri }) => ({ fileType: uri.endsWith('/plain-file.txt') ? 1 : 2 })
  };
  const router = {
    navigate: async opts => {
      navigations.push({ to: opts.to, search: opts.search({ cascadeId: 'c1', tab: 'overview', q: 'x' }) });
    },
    buildRouteTree() {}
  };
  let pinnedStoreValue = '["already-pinned"]';
  const mockStorageService = {
    get: k => (k === 'pinnedProjectIds' ? pinnedStoreValue : undefined),
    store: (k, v) => {
      storedItems.push([k, v]);
      if (k === 'pinnedProjectIds') pinnedStoreValue = v;
    }
  };
  const anchor = {
    '__reactFiber$drop': {
      tag: 10,
      type: {},
      memoizedProps: { value: { core: { projectManagementService: pms, storageService: mockStorageService } } },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: service },
        return: { tag: 10, type: {}, memoizedProps: { value: router }, return: null }
      }
    }
  };
  const ctx = vm.createContext({
    URL,
    document: { querySelector: () => anchor },
    crypto: { randomUUID: (() => { let n = 0; return () => `uuid-${++n}`; })() },
    createProjectMsg: (name, id, resources, isWorkspaceOnly) => ({ id, name, projectResources: { resources }, isWorkspaceOnly, bound: true })
  });
  vm.runInContext(`${sidebarDropCode}\n${clientCode}`, ctx);

  const res = await ctx.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/team/plain-file.txt', name: 'plain-file.txt', entryIsDir: false, entryIsFile: true },
    { path: '/fixtures/team/also-file', name: 'also-file', entryIsDir: null, entryIsFile: null },
    { path: '/fixtures/team/work/git-repo', name: 'git-repo', entryIsDir: true, entryIsFile: false },
    { path: '/fixtures/team/work/app', name: 'app', entryIsDir: true, entryIsFile: false },
    { path: '/fixtures/team/old-app', name: 'old-app', entryIsDir: true, entryIsFile: false }
  ]);

  assert.equal(res.skippedFiles, 1);
  assert.equal(res.created.length, 3);
  assert.equal(res.pinned, false);
  assert.equal(res.target?.id, 'uuid-3');
  assert.equal(createdCalls[0].name, 'also-file');
  assert.equal(createdCalls[0].bound, true);
  assert.deepEqual(JSON.parse(JSON.stringify(createdCalls[0].projectResources.resources[0])), {
    type: { case: 'folderUri', value: 'file:///fixtures/team/also-file' }
  });
  assert.equal(createdCalls[1].name, 'git-repo');
  assert.deepEqual(JSON.parse(JSON.stringify(createdCalls[1].projectResources.resources[0])), {
    type: { case: 'gitFolder', value: { folderUri: 'file:///fixtures/team/work/git-repo', defaultBranch: 'main' } }
  });
  // 'app' collides with existing project named 'app' -> disambiguated to 'work/app'
  assert.equal(createdCalls[2].name, 'work/app');
  assert.equal(placeholderCalls.length, 3);
  assert.equal(storedItems.length, 3);
  assert.equal(storedItems.some(([k]) => k === 'pinnedProjectIds'), false);

  // Archived existing match was unarchived via updateProject
  assert.equal(res.existing.length, 1);
  assert.equal(res.existing[0].id, 'existing-archived');
  assert.equal(updatedCalls.length, 1);
  assert.equal(updatedCalls[0].archived, false);

  // Navigated to last newly created project ('uuid-3') clearing cascadeId/tab/q
  assert.deepEqual(JSON.parse(JSON.stringify(navigations)), [
    { to: '/', search: { project: 'uuid-3' } }
  ]);

  // Dropping with { pin: true } prepends newly created/unpinned project IDs to pinnedProjectIds without duplicating
  createdCalls.length = 0;
  storedItems.length = 0;
  navigations.length = 0;
  const pinnedRes = await ctx.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/team/pinned-new', name: 'pinned-new', entryIsDir: true, entryIsFile: false },
    { path: '/fixtures/team/existing-app', name: 'existing-app', entryIsDir: true, entryIsFile: false }
  ], { pin: true });
  assert.equal(pinnedRes.pinned, true);
  assert.equal(pinnedRes.target?.id, 'uuid-4');
  assert.deepEqual(
    JSON.parse(pinnedStoreValue),
    ['uuid-4', 'existing-active', 'already-pinned']
  );

  // Re-dropping with { pin: true } for an already-pinned project preserves order and avoids redundant store write
  const pinStoreCountBefore = storedItems.filter(([k]) => k === 'pinnedProjectIds').length;
  existingProjects.push({
    project: {
      id: 'already-pinned',
      name: 'already-pinned',
      archived: false,
      backendType: 1,
      projectResources: { resources: [{ type: { case: 'folderUri', value: 'file:///fixtures/team/already-pinned' } }] }
    }
  });
  const alreadyPinnedRes = await ctx.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/team/already-pinned', name: 'already-pinned', entryIsDir: true, entryIsFile: false }
  ], { pin: true });
  assert.equal(alreadyPinnedRes.pinned, true);
  assert.equal(storedItems.filter(([k]) => k === 'pinnedProjectIds').length, pinStoreCountBefore);

  // Dropping only an existing project with pin disabled opens it directly without calling createProject
  createdCalls.length = 0;
  navigations.length = 0;
  const existingOnlyRes = await ctx.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/team/existing-app', name: 'existing-app', entryIsDir: true, entryIsFile: false }
  ]);
  assert.equal(createdCalls.length, 0);
  assert.equal(existingOnlyRes.created.length, 0);
  assert.equal(existingOnlyRes.existing.length, 1);
  assert.equal(existingOnlyRes.existing[0].id, 'existing-active');
  assert.deepEqual(JSON.parse(JSON.stringify(navigations)), [
    { to: '/', search: { project: 'existing-active' } }
  ]);

  // Also verify statUri fileType=1 skips non-folder without entryIsFile, and plain-object fallback works when createProjectMsg is absent
  const ctxFallback = vm.createContext({
    URL,
    document: { querySelector: () => anchor },
    crypto: { randomUUID: () => 'uuid-fallback' }
  });
  vm.runInContext(`${sidebarDropCode}\n${clientCode}`, ctxFallback);
  createdCalls.length = 0;
  const fallbackRes = await ctxFallback.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/team/plain-file.txt', name: 'plain-file.txt', entryIsDir: true, entryIsFile: false },
    { path: '/fixtures/team/new-plain', name: 'new-plain', entryIsDir: null, entryIsFile: null }
  ]);
  assert.equal(fallbackRes.skippedFiles, 1);
  assert.equal(fallbackRes.created.length, 1);
  assert.equal(createdCalls[0].id, 'uuid-fallback');
  assert.equal(createdCalls[0].bound, undefined);
  service.statUri = async () => ({ fileType: 3 });
  pms.resolveFolderOrThrow = async uri => { if (!uri.endsWith('/linked-dir')) throw Error('Not a directory'); };
  const linked = await ctxFallback.__agyNativeAdapter.createProjectsFromDroppedEntries([
    { path: '/fixtures/linked-file', entryIsDir: true }, { path: '/fixtures/linked-dir' }
  ]);
  assert.equal(linked.skippedFiles, 1);
  assert.deepEqual(Array.from(linked.created, item => item.name), ['linked-dir']);
  createdCalls.length = 0;
  ctxFallback.sshRemote = { kind: 'ssh' };
  await assert.rejects(ctxFallback.__agyNativeAdapter.createProjectsFromDroppedEntries([{ path: '/fixtures/local' }]), /local window/);
  assert.equal(createdCalls.length, 0);
});

test('inline edit ignores empty popup portals but leaves visible menus and IME keys alone', async t => {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM(`
    <div data-testid="conversation-view">
      <div data-testid="user-input-step"></div>
      <footer><div data-testid="agent-input-box"><div contenteditable="true"></div></div></footer>
    </div>
    <div role="listbox"></div><div role="listbox"></div>`);
  t.after(() => window.close());
  const { document } = window;
  const user = document.querySelector('[data-testid="user-input-step"]');
  const input = document.querySelector('[data-testid="agent-input-box"]');
  const editorRoot = input.firstElementChild;
  const dock = input.parentNode;
  const calls = [];
  const editor = {
    getEditorState: () => ({ toJSON: () => ({ root: { type: 'root', children: [{ type: 'text', text: editorRoot.textContent }] } }) }),
    setEditorState: state => { editorRoot.textContent = state.root.children[0].text; }
  };
  const chat = {
    stepHandler: { revertToIndex: async (_, index) => calls.push(['revert', index]) },
    sendMessage: async payload => calls.push(['send', payload.items[0].chunk.value, payload.resend]),
    inputBoxRef: { current: { lexicalRef: { current: editor }, getMediaAttachments: () => [] } }
  };
  user.__reactFiber$test = {
    memoizedProps: { cascadeId: 'conversation', metadata: { index: 5 }, step: { items: [{ chunk: { case: 'text', value: 'old' } }] } },
    return: { tag: 10, memoizedProps: { value: chat } }
  };
  const context = vm.createContext({
    document, HU: metadata => metadata.index,
    LN: items => JSON.stringify({ root: { children: [{ text: items[0].chunk.value }] } }),
    IJ: (_, json) => JSON.parse(json)
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const press = (key, init) => !editorRoot.dispatchEvent(new window.KeyboardEvent('keydown', {
    bubbles: true, cancelable: true, key, ...init
  }));

  editorRoot.textContent = 'bottom draft';
  const edit = await adapter.beginEdit(user);
  const menu = document.body.appendChild(document.createElement('div'));
  menu.setAttribute('role', 'menu');
  menu.getBoundingClientRect = () => ({ width: 120, height: 40 });
  assert.equal(press('Enter'), false);
  assert.equal(press('Escape'), false);
  menu.hidden = true;
  const option = document.querySelector('[role="listbox"]').appendChild(document.createElement('div'));
  option.setAttribute('role', 'option');
  option.getBoundingClientRect = () => ({ width: 100, height: 24 });
  assert.equal(press('Enter'), false, 'a positioned option can extend outside a zero-sized listbox');
  option.remove();
  assert.equal(press('Enter', { isComposing: true }), false);
  assert.equal(press('Escape', { keyCode: 229 }), false);
  assert.equal(adapter.pendingEdit, edit);
  assert.equal(press('Escape'), true);
  assert.equal(adapter.pendingEdit, null);
  assert.equal(input.parentNode, dock);
  assert.equal(editorRoot.textContent, 'bottom draft');
  assert.deepEqual(calls, []);

  menu.remove();
  await adapter.beginEdit(user);
  editorRoot.textContent = 'updated';
  assert.equal(press('Enter'), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [['revert', 4], ['send', 'updated', 'edit']]);
  assert.equal(adapter.pendingEdit, null);
  assert.equal(input.parentNode, dock);
  assert.equal(document.querySelector('[data-agy-editor-slot]'), null);
  assert.equal(editorRoot.textContent, 'bottom draft');
});

test('inline edit capture-phase Enter and Send click revert and resend directly even when sendUserCascadeMessage was never hooked, and authService exposes loginSession helpers (Issues #58 & #56)', async () => {
  const events = [];
  const hostListeners = new Map();
  let editorText = 'edited initial prompt';
  const editor = {
    getEditorState: () => ({ toJSON: () => ({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: editorText }] }] } }) }),
    setEditorState() {},
    focus() {}
  };
  const box = { lexicalRef: { current: editor }, getMediaAttachments: () => [], setMediaAttachments() {} };
  const inputBox = { parentNode: null, nextSibling: null, querySelector: () => null };
  const bottomDock = {
    isConnected: true,
    children: [inputBox],
    insertBefore(node) { node.parentNode = bottomDock; node.parentElement = bottomDock; }
  };
  inputBox.parentNode = bottomDock;
  inputBox.parentElement = bottomDock;
  let removedHost = false;
  let removedAttr = '';
  const service = {
    forkConversation() {},
    async cancelCascadeInvocation(args) { events.push(['cancel', args.cascadeId]); },
    async sendUserCascadeMessage() { events.push(['raw-unwrapped-send']); }
  };
  const stepHandler = {
    async revertToIndex(id, idx, opts) { events.push(['revert', id, idx, opts]); }
  };
  const sendMessage = async payload => {
    events.push(['sendMessage', payload.cascadeId, payload.items?.[0]?.chunk?.value || payload.items?.[0]?.item?.value || '', payload.resend]);
  };
  let loginSnap = { active: true, authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test', mode: 'redirect' };
  const loginSubs = [];
  let cancelledLogin = 0;
  const authSvc = {
    login() { return Promise.resolve(); },
    getLoginSessionSnapshot: () => loginSnap,
    onDidChangeLoginSession: cb => { loginSubs.push(cb); return { dispose() {} }; },
    cancelLogin: () => { cancelledLogin++; }
  };
  const message = {
    cascadeId: 'conv-initial-58',
    metadata: { index: 2 },
    step: { items: [{ chunk: { case: 'text', value: 'original prompt' } }], media: [], artifactComments: [], fileDiffComments: [], fileComments: [] }
  };
  const element = {
    isConnected: true,
    children: [],
    setAttribute() {},
    removeAttribute(name) { removedAttr = name; },
    prepend(node) { this.children.unshift(node); },
    closest: () => ({ querySelector: () => inputBox }),
    '__reactFiber$initial': {
      tag: 0,
      memoizedProps: message,
      return: {
        tag: 10, type: {}, memoizedProps: { value: { stepHandler, sendMessage } },
        return: {
          tag: 10, type: {}, memoizedProps: { value: { inputBoxRef: { current: box }, getLexicalEditor: () => editor } },
          return: {
            tag: 10, type: {}, memoizedProps: { value: service },
            return: { tag: 10, type: {}, memoizedProps: { value: { core: { authService: authSvc } } }, return: null }
          }
        }
      }
    }
  };
  const makeNode = () => ({
    dataset: {},
    className: '',
    textContent: '',
    append(...children) {
      for (const c of children) {
        if (c === inputBox) { c.parentNode = this; c.parentElement = this; }
      }
    },
    addEventListener(type, fn, capture) {
      if (this.dataset.testid === 'agy-inline-edit-host') {
        hostListeners.set(`${type}:${Boolean(capture)}`, fn);
      }
    },
    remove() { if (this.dataset.testid === 'agy-inline-edit-host') removedHost = true; }
  });
  const context = vm.createContext({
    document: {
      querySelector: sel => (sel.includes('conversation-view') || sel.includes('customizations') ? element : null),
      createElement: makeNode
    },
    HU: m => m.index,
    LN: items => JSON.stringify({ root: { items } }),
    IJ: (_, json) => JSON.parse(json),
    I: { CascadeConfigSchema: {} },
    tc: (_, v) => structuredClone(v),
    Wb: (_, v) => v
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // Verify Issue #56 authService login session helpers
  assert.deepEqual({ ...adapter.loginSession() }, loginSnap);
  const seenSnaps = [];
  const disposeSub = adapter.onLoginSessionChange(s => seenSnaps.push(s));
  loginSubs[0]({ active: true, authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=2', mode: 'redirect' });
  assert.equal(seenSnaps.length, 1);
  assert.equal(seenSnaps[0].authUrl, 'https://accounts.google.com/o/oauth2/v2/auth?state=2');
  disposeSub();
  adapter.cancelAccountLogin();
  assert.equal(cancelledLogin, 1);

  // Verify Issue #58: capture-phase Enter submits via revertToIndex + chatCtx.sendMessage and restores composer home
  await adapter.beginEdit(element);
  assert.ok(adapter.pendingEdit);
  const onKeyDown = hostListeners.get('keydown:true');
  assert.ok(onKeyDown);
  let prevented = false, stopped = false;
  onKeyDown({
    key: 'Enter',
    target: { closest: sel => sel === '[contenteditable="true"]' ? {} : null },
    preventDefault() { prevented = true; },
    stopPropagation() { stopped = true; },
    stopImmediatePropagation() { stopped = true; }
  });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(adapter.pendingEdit, null);
  assert.equal(removedHost, true);
  assert.equal(removedAttr, 'data-agy-editing-target');
  assert.equal(inputBox.parentNode, bottomDock);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    ['revert', 'conv-initial-58', 1, { conversationOnly: true }],
    ['sendMessage', 'conv-initial-58', 'edited initial prompt', 'edit']
  ]);

  // Also verify capture-phase click on Send button works identically
  events.length = 0;
  editorText = 'second click edit';
  await adapter.beginEdit(element);
  const onClick = hostListeners.get('click:true');
  assert.ok(onClick);
  const sendBtn = { disabled: false };
  onClick({
    target: { closest: sel => sel.includes('send-button') ? sendBtn : null },
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal(adapter.pendingEdit, null);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    ['revert', 'conv-initial-58', 1, { conversationOnly: true }],
    ['sendMessage', 'conv-initial-58', 'second click edit', 'edit']
  ]);

  // Verify Issue #70: Cmd+Enter (macOS) and Ctrl+Enter also submit inline edit cleanly
  events.length = 0;
  editorText = 'cmd enter edit';
  await adapter.beginEdit(element);
  const onCmdKeyDown = hostListeners.get('keydown:true');
  onCmdKeyDown({
    key: 'Enter',
    metaKey: true,
    target: { closest: sel => sel === '[contenteditable="true"]' ? {} : null },
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal(adapter.pendingEdit, null);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    ['revert', 'conv-initial-58', 1, { conversationOnly: true }],
    ['sendMessage', 'conv-initial-58', 'cmd enter edit', 'edit']
  ]);

  // Verify Issue #70: when host configures sendWithModEnter: true, plain Enter is NOT intercepted (allows newline),
  // while Ctrl+Enter / Cmd+Enter submits; and cancelEdit({ restoreDraft: true }) restores original draft & media.
  events.length = 0;
  editorText = 'unsent original draft';
  let currentMedia = [{ name: 'orig.png' }];
  box.getMediaAttachments = () => currentMedia;
  box.setMediaAttachments = next => { currentMedia = [...next]; };
  const originalSnap = { toJSON: () => ({ root: { type: 'root', children: [{ text: 'unsent original draft' }] } }) };
  let restoredEditorState = null;
  editor.getEditorState = () => ({ toJSON: () => ({ root: { type: 'root', children: [{ type: 'text', text: editorText }] } }) });
  editor.setEditorState = next => { restoredEditorState = next; };
  await adapter.beginEdit(element);
  assert.ok(adapter.pendingEdit);
  const modKeyDown = hostListeners.get('keydown:true');
  const modEditorTarget = {
    '__reactFiber$ed': { memoizedProps: { sendWithModEnter: true }, return: null },
    closest: sel => sel === '[contenteditable="true"]' ? {} : null
  };
  let plainPrevented = false;
  modKeyDown({
    key: 'Enter',
    target: modEditorTarget,
    preventDefault() { plainPrevented = true; },
    stopPropagation() { plainPrevented = true; },
    stopImmediatePropagation() { plainPrevented = true; }
  });
  assert.equal(plainPrevented, false, 'plain Enter must pass through for newline when sendWithModEnter is true');
  assert.ok(adapter.pendingEdit, 'inline edit must stay active after plain Enter in mod-enter mode');

  // Canceling the edit restores the original draft and attachments
  currentMedia = [{ name: 'edited-msg.png' }];
  adapter.cancelEdit({ restoreDraft: true });
  assert.equal(adapter.pendingEdit, null);
  assert.equal(inputBox.parentNode, bottomDock);
  assert.deepEqual(currentMedia, [{ name: 'orig.png' }]);
  assert.ok(restoredEditorState, 'cancelEdit({ restoreDraft: true }) must restore pre-edit editor state');

  // Re-open in mod-enter mode and confirm Ctrl+Enter submits
  editorText = 'ctrl enter in mod mode';
  await adapter.beginEdit(element);
  const modKeyDown2 = hostListeners.get('keydown:true');
  let ctrlPrevented = false;
  modKeyDown2({
    key: 'Enter',
    ctrlKey: true,
    target: modEditorTarget,
    preventDefault() { ctrlPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal(ctrlPrevented, true);
  assert.equal(adapter.pendingEdit, null);
  assert.deepEqual(JSON.parse(JSON.stringify(events)), [
    ['revert', 'conv-initial-58', 1, { conversationOnly: true }],
    ['sendMessage', 'conv-initial-58', 'ctrl enter in mod mode', 'edit']
  ]);
  void originalSnap;
});

test('runtime option setters survive early boot before conversation service mounts and hook send once available (Issue #66)', async () => {
  let mountedElement = null;
  const sentPayloads = [];
  const service = {
    forkConversation() {},
    async sendUserCascadeMessage(payload) { sentPayloads.push(payload); return payload; }
  };
  const serviceElement = {
    '__reactFiber$boot': { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
  };
  const baseConfig = { plannerConfig: { noToolExplanation: true }, checkpointConfig: { enabled: true } };
  const resolve = () => baseConfig;
  const modelText = { type: 'step', step: { step: { case: 'plannerResponse', value: { response: 'Checking files.' } } } };
  const render = arg => ({ leadingSteps: arg.leadingSteps || [], tailSteps: [], body: { type: 'collapsible', isActive: arg.running, content: { groups: arg.groups } } });
  const nativeFlat = args => {
    const out = [];
    for (const g of args.groups) {
      out.push({ type: 'header', id: `header-${g.id}`, label: g.label });
      for (const it of g.items) out.push({ type: 'row', id: it.cascadeId, cascadeId: it.cascadeId, isIndented: true, groupId: g.id });
    }
    return out;
  };
  const context = vm.createContext({
    document: { querySelector: () => mountedElement },
    __agyNativeBindings: { names: { resolve: 'sjc', segment: 'Yyc', menu: 'lHc', sidebarItems: 'VWc' } },
    sjc: resolve,
    Yyc: render,
    VWc: nativeFlat,
    I: { CascadeConfigSchema: {}, CheckpointConfigSchema: {}, CascadePlannerConfigSchema: {}, PromptSectionCustomizationConfigSchema: {}, PromptSectionSchema: {} },
    tc: (_, value) => structuredClone(value),
    Wb: (_, value) => value
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // Simulate early SSH window boot: conversation service provider is not mounted yet.
  adapter.setEnabled(true);
  adapter.setStageUpdates(true);
  adapter.setEfficientIO(true);
  adapter.setContextLimit(500000);
  adapter.setSidebarProjectLimit(2);

  assert.equal(adapter.stageUpdates, true);
  const resolved = context.sjc({});
  assert.equal(resolved.plannerConfig.noToolExplanation, false);
  assert.equal(resolved.checkpointConfig.maxTokenLimit, 500000);
  assert.deepEqual(
    Array.from(resolved.plannerConfig.promptSectionCustomizationConfig.appendPromptSections, p => p.title),
    ['powertools_stage_updates', 'powertools_efficient_io']
  );
  const folded = context.Yyc({ groups: [], leadingSteps: [modelText], running: false });
  assert.equal(folded.leadingSteps.length, 0);
  assert.equal(folded.body.content.groups.length, 1);

  const sidebarItems = context.VWc({
    groups: [{ id: 'p1', label: 'Proj', items: [{ cascadeId: 'c1' }, { cascadeId: 'c2' }, { cascadeId: 'c3' }] }],
    groupBy: 'project',
    onlyShowFirstFewConvos: {}
  });
  assert.equal(sidebarItems.filter(x => x.type === 'row').length, 2);
  assert.equal(sidebarItems.at(-1).label, 'See all (3)');

  // Once the conversation service mounts, ensureRequestHook attaches sendUserCascadeMessage with the already-saved options.
  mountedElement = serviceElement;
  adapter.ensureRequestHook();
  await service.sendUserCascadeMessage({ cascadeId: 'conv-ssh', cascadeConfig: {} });
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].cascadeConfig.plannerConfig.noToolExplanation, false);
  assert.equal(sentPayloads[0].cascadeConfig.checkpointConfig.maxTokenLimit, 500000);
  assert.deepEqual(
    Array.from(sentPayloads[0].cascadeConfig.plannerConfig.promptSectionCustomizationConfig.appendPromptSections, p => p.title),
    ['powertools_stage_updates', 'powertools_efficient_io']
  );

  adapter.dispose();
});

test('PR #196 composer draft helpers resolve workspaceUri and propagate boolean failures in replaceComposerText and restoreComposerSnapshot', () => {
  let currentState = {
    toJSON: () => ({
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Check ' },
              { type: 'mention', mentionName: 'settings.mjs' },
              { type: 'linebreak' },
              { type: 'text', text: 'carefully' }
            ]
          },
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'and run tests' }]
          }
        ]
      }
    })
  };
  let throwOnSet = false;
  let returnFalseOnSet = false;
  let throwOnParse = false;
  let throwOnBuild = false;

  const lexicalEditor = {
    getEditorState: () => currentState,
    setEditorState(next) {
      if (throwOnSet) throw new Error('setEditorState failed');
      if (returnFalseOnSet) return false;
      currentState = next;
      return true;
    },
    focus() {}
  };

  const summaries = {
    'conv-1': {
      trajectoryMetadata: {
        workspaces: [{ workspaceFolderAbsoluteUri: 'file:///workspace/alpha' }]
      }
    },
    'conv-proj': {
      projectId: 'proj-2',
      lastModifiedTime: { seconds: 200 },
      trajectoryMetadata: {
        projectId: 'proj-2',
        workspaces: [{ workspaceFolderAbsoluteUri: 'file:///workspace/beta' }]
      }
    }
  };
  const reduxStore = {
    getState: () => ({
      trajectorySummaries: { summaries },
      projects: { projects: { 'proj-3': { folderUri: 'file:///workspace/gamma' } } }
    }),
    dispatch() {}
  };
  const inputBoxEl = {
    closest: () => inputBoxEl,
    matches: () => false,
    querySelector: () => null,
    '__reactFiber$composer': {
      tag: 10,
      type: {},
      memoizedProps: { value: { store: reduxStore } },
      return: {
        tag: 10,
        type: {},
        memoizedProps: {
          value: {
            inputBoxRef: { current: { lexicalRef: { current: lexicalEditor } } },
            getLexicalEditor: () => lexicalEditor
          }
        },
        return: null
      }
    }
  };

  const loc = { pathname: '/c/conv-1', search: '' };
  const context = vm.createContext({
    location: loc,
    URLSearchParams,
    document: {
      activeElement: inputBoxEl,
      querySelector: () => inputBoxEl,
      querySelectorAll: () => [inputBoxEl]
    },
    LN(items) {
      if (throwOnBuild) throw new Error('LN failed');
      const text = items?.[0]?.chunk?.value ?? '';
      return JSON.stringify({
        root: {
          type: 'root',
          children: [{ type: 'paragraph', children: [{ type: 'text', text }] }]
        }
      });
    },
    IJ(_editor, serialized) {
      if (throwOnParse) throw new Error('IJ parse failed');
      const parsed = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
      return { toJSON: () => parsed };
    }
  });

  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // 1. workspaceUri resolution across explicit id, active /c/<id> route, and ?project=<id>
  assert.equal(adapter.workspaceUri('conv-1'), 'file:///workspace/alpha');
  assert.equal(adapter.workspaceUri(''), 'file:///workspace/alpha');
  loc.pathname = '/';
  loc.search = '?project=proj-2';
  assert.equal(adapter.workspaceUri(''), 'file:///workspace/beta');
  loc.search = '?project=proj-3';
  assert.equal(adapter.workspaceUri(''), 'file:///workspace/gamma');
  loc.search = '?project=unknown';
  assert.equal(adapter.workspaceUri('missing'), '');

  // 2. readComposerDraft reads text + Lexical snapshot cleanly
  const initialDraft = adapter.readComposerDraft(inputBoxEl);
  assert.equal(initialDraft.text, 'Check @settings.mjs\ncarefully\nand run tests');
  assert.equal(typeof initialDraft.snapshot?.json, 'string');
  assert.ok(initialDraft.snapshot?.state);

  // 3. replaceComposerText succeeds when healthy and returns false (never true!) on write/binding failures
  assert.equal(adapter.replaceComposerText('Enhanced prompt text', inputBoxEl), true);
  assert.equal(adapter.readComposerDraft(inputBoxEl).text, 'Enhanced prompt text');

  assert.equal(adapter.replaceComposerText(null, inputBoxEl), false);
  throwOnSet = true;
  assert.equal(adapter.replaceComposerText('Should fail set', inputBoxEl), false);
  assert.equal(adapter.readComposerDraft(inputBoxEl).text, 'Enhanced prompt text');
  throwOnSet = false;

  returnFalseOnSet = true;
  assert.equal(adapter.replaceComposerText('Should fail false return', inputBoxEl), false);
  returnFalseOnSet = false;

  throwOnParse = true;
  assert.equal(adapter.replaceComposerText('Should fail IJ', inputBoxEl), false);
  throwOnParse = false;

  throwOnBuild = true;
  assert.equal(adapter.replaceComposerText('Should fail LN', inputBoxEl), false);
  throwOnBuild = false;

  // 4. restoreComposerSnapshot returns false when Lexical snapshot apply fails (never swallows errors!)
  throwOnParse = true;
  assert.equal(adapter.restoreComposerSnapshot(initialDraft.snapshot, inputBoxEl), false);
  assert.equal(adapter.readComposerDraft(inputBoxEl).text, 'Enhanced prompt text');
  throwOnParse = false;

  throwOnSet = true;
  assert.equal(adapter.restoreComposerSnapshot(initialDraft.snapshot, inputBoxEl), false);
  throwOnSet = false;

  assert.equal(adapter.restoreComposerSnapshot({ text: 'plain only without lexical state' }, inputBoxEl), false);
  assert.equal(adapter.restoreComposerSnapshot(null, inputBoxEl), false);

  // Healthy restore brings back exact original rich draft (including @mention and linebreaks)
  assert.equal(adapter.restoreComposerSnapshot(initialDraft.snapshot, inputBoxEl), true);
  assert.equal(adapter.readComposerDraft(inputBoxEl).text, 'Check @settings.mjs\ncarefully\nand run tests');

  adapter.dispose();
});

test('Issue #289: executionState tags /btw side questions separately from real subagents while preserving runningConversationIds and runningConversations (#252/#272)', () => {
  const source = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const summaries = {
    main: { status: 1, summary: 'Main chat', notFullyIdle: true, lastModifiedTime: { seconds: 100 } }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} };
  const storeFiber = { tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } }, return: null };
  let mainSnap = {
    conversationId: 'main',
    status: 1,
    turns: [{ startStepIndex: 0 }],
    executorMetadata: { terminationReason: 4 }
  };
  const mainInput = {
    '__reactFiber$main': {
      tag: 10,
      type: {},
      memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => mainSnap } } } } },
      return: storeFiber
    }
  };
  let sqSnap = { conversationId: 'sq-dom', status: 2, turns: [{ startStepIndex: 0 }] };
  const sqProvider = { getState: () => sqSnap };
  const sqDomInput = {
    closest: sel => sel === '[data-testid="side-question-tab-conversation"]' ? {} : null,
    '__reactFiber$sq': {
      tag: 0,
      memoizedProps: { conversationId: 'sq-dom', parentConversationId: 'main' },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: { agentStateProvider: sqProvider } },
        return: storeFiber
      }
    }
  };
  const anonSqInput = {
    closest: sel => sel === '[data-testid="side-question-tab-conversation"]' ? {} : null,
    '__reactFiber$anonSq': {
      tag: 0,
      memoizedProps: { parentCascadeId: 'main', isRunning: true },
      return: storeFiber
    }
  };
  let mountedInputs = [mainInput, sqDomInput];
  const context = vm.createContext({
    location: { pathname: '/c/main' },
    document: {
      querySelector: () => mainInput,
      querySelectorAll: sel => (sel.includes('Message input') || sel.includes('agent-input-box')) ? mountedInputs : []
    }
  });
  vm.runInContext(source, context);
  const adapter = context.__agyNativeAdapter;

  // 1. Mounted DOM /btw side question only (even with main summary notFullyIdle: true)
  let exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.status, 1);
  assert.equal(exec.notFullyIdle, true);
  assert.equal(exec.hasOnlySideQuestions, true);
  assert.deepEqual(exec.activeSubagents, [{ title: 'Side question', status: 'running', isSideQuestion: true }]);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main', 'sq-dom']);
  let running = JSON.parse(JSON.stringify(adapter.runningConversations()));
  assert.deepEqual(running.map(item => [item.id, item.status, item.activeSubagents]), [['main', 'running', 1]]);

  // 2. Detached background /btw side question (DOM input unmounted) still stays tagged & tracked (#252/#272)
  mountedInputs = [mainInput];
  exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.hasOnlySideQuestions, true);
  assert.deepEqual(exec.activeSubagents, [{ title: 'Side question', status: 'running', isSideQuestion: true }]);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main', 'sq-dom']);

  // 3. Real subagent running alongside /btw clears hasOnlySideQuestions and leaves real subagent untagged
  summaries['sub-real'] = {
    parentConversationId: 'main',
    nestingDepth: 1,
    status: 2,
    trajectoryMetadata: { subagentSpec: { role: 'Codebase Researcher' } }
  };
  exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.hasOnlySideQuestions, undefined);
  assert.deepEqual(exec.activeSubagents, [
    { title: 'Side question', status: 'running', isSideQuestion: true },
    { title: 'Codebase Researcher', status: 'running' }
  ]);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main', 'sq-dom', 'sub-real']);

  // 4. Side question finishes, real subagent remains active -> clean activeSubagents without side-question flags
  sqSnap = { conversationId: 'sq-dom', status: 1, turns: [{ startStepIndex: 0 }] };
  exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.hasOnlySideQuestions, undefined);
  assert.deepEqual(exec.activeSubagents, [{ title: 'Codebase Researcher', status: 'running' }]);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main', 'sub-real']);

  // 5. Redux-only /btw side question (trajectoryType=22 + baseTrajectoryIdentifier, no DOM composer)
  delete summaries['sub-real'];
  summaries['sq-redux'] = {
    trajectoryType: 22,
    baseTrajectoryIdentifier: { identifier: { case: 'cascadeId', value: 'main' } },
    status: 2,
    summary: 'Quick question'
  };
  exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.hasOnlySideQuestions, true);
  assert.deepEqual(exec.activeSubagents, [{ title: 'Quick question', status: 'running', isSideQuestion: true }]);
  assert.equal(adapter.subagents('main').find(s => s.id === 'sq-redux')?.isSideQuestion, true);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main', 'sq-redux']);

  // 6. Anonymous DOM /btw side question (no cascadeId yet) still sets hasOnlySideQuestions while tracking main
  delete summaries['sq-redux'];
  mountedInputs = [mainInput, anonSqInput];
  exec = JSON.parse(JSON.stringify(adapter.executionState('main')));
  assert.equal(exec.hasOnlySideQuestions, true);
  assert.equal(exec.activeSubagents, undefined);
  assert.deepEqual([...adapter.runningConversationIds()].sort(), ['main']);

  adapter.dispose();
});


test('auto-commit sends bypass Powertools overrides and stay out of conversation activity', async () => {
  const calls = [];
  const nativeResult = Promise.resolve('sent');
  const base = Object.freeze({ checkpointConfig: { maxTokenLimit: 42 } });
  const summaries = {
    'auto-commit': { status: 2, trajectoryMetadata: { trajectoryType: 23 } },
    normal: { status: 2, trajectoryType: 1 }
  };
  const service = {
    store: { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} },
    forkConversation() {},
    sendUserCascadeMessage(payload, options) {
      assert.equal(this, service);
      calls.push([payload, options]);
      return nativeResult;
    }
  };
  const element = { '__reactFiber$fixture': { tag: 10, memoizedProps: { value: service } } };
  const context = vm.createContext({
    document: { querySelector: () => element }, sjc: () => base,
    tc: (_, value) => ({ ...value }), Wb: (_, value) => ({ ...value }), I: {}
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  adapter.setContextLimit(256000);
  const options = {};
  const explicit = Object.freeze({ trajectoryType: 23, cascadeConfig: base });
  const byId = Object.freeze({ cascadeId: 'auto-commit', cascadeConfig: base });
  assert.equal(service.sendUserCascadeMessage(explicit, options), nativeResult);
  assert.equal(service.sendUserCascadeMessage(byId, options), nativeResult);
  assert.equal(calls[0][0], explicit);
  assert.equal(calls[1][0], byId);
  assert.equal(calls[1][1], options);
  assert.equal(context.sjc(explicit), base);
  assert.equal(context.sjc(byId), base);
  await service.sendUserCascadeMessage({ cascadeId: 'normal', cascadeConfig: base });
  assert.equal(calls[2][0].cascadeConfig.checkpointConfig.maxTokenLimit, 256000);
  assert.equal(base.checkpointConfig.maxTokenLimit, 42);
  assert.deepEqual([...adapter.runningConversationIds()], ['normal']);
  assert.deepEqual([...adapter.runningConversations()].map(item => item.id), ['normal']);
  assert.deepEqual(Object.keys(adapter.conversationDirectory().byId), ['normal']);
});


test('running conversations expose named real side questions with individual statuses and can focus a matching native row', () => {
  const summaries = {
    parent: { status: 1, annotations: { sideQuestionTitles: { 'sq-wait': 'Check   the working tree' } } },
    'sq-wait': { parentCascadeId: 'parent', status: 1, waitingSteps: [1] },
    'sq-run': { parentCascadeId: 'parent', status: 2, summary: 'Summary fallback' },
    'sq-done': { parentCascadeId: 'parent', status: 1, terminationReason: 2 },
    worker: { parentConversationId: 'parent', nestingDepth: 1, status: 2 }
  };
  const state = {
    trajectorySummaries: { summaries },
    ephemeralFork: { forks: { 'sq-run': { question: 'Review the build\nlogs' } } }
  };
  const root = { '__reactFiber$root': { tag: 10, memoizedProps: { value: { store: { getState: () => state, dispatch() {} } } } } };
  const clicks = [];
  const sideRow = id => ({ getAttribute: () => id, click: () => clicks.push(id) });
  const rows = [sideRow('sq-run'), sideRow('sq-wait')];
  let mountedPane = null;
  const context = vm.createContext({
    location: { pathname: '/c/parent' },
    document: {
      querySelector: () => root,
      querySelectorAll: selector => selector.includes('side-question-row') ? rows : selector.includes('side-question-tab-conversation') && mountedPane ? [mountedPane] : []
    }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const [parent] = JSON.parse(JSON.stringify(adapter.runningConversations()));
  assert.equal(parent.id, 'parent');
  assert.equal(parent.activeSubagents, 3);
  assert.equal(parent.status, 'waiting');
  assert.deepEqual(parent.sideQuestions, [
    { id: 'sq-wait', status: 'waiting', title: 'Check the working tree' },
    { id: 'sq-run', status: 'running', title: 'Review the build logs' }
  ]);
  assert.equal(adapter.focusSideQuestion('wrong-parent', 'sq-run'), false);
  assert.equal(adapter.focusSideQuestion('parent', 'sq-missing'), false);
  assert.equal(adapter.focusSideQuestion('parent', 'sq-run'), true);
  assert.deepEqual(clicks, ['sq-run']);
  rows[1].click = () => { throw new Error('stale row'); };
  assert.equal(adapter.focusSideQuestion('parent', 'sq-wait'), false);
  mountedPane = { getAttribute: () => 'sq-done', querySelector: () => ({ focus: () => clicks.push('sq-done') }) };
  assert.equal(adapter.focusSideQuestion('parent', 'sq-done'), true);
  assert.deepEqual(clicks, ['sq-run', 'sq-done']);
  summaries['sq-run'].status = 1;
  summaries['sq-run'].terminationReason = 2;
  assert.deepEqual(Array.from(adapter.runningConversations()[0].sideQuestions, item => item.id), ['sq-wait']);
});

test('capabilities walks the React Fiber ancestor chain once per call', () => {
  let queryCalls = 0;
  let fiberReads = 0;
  const reduxStore = {
    getState: () => ({
      userStatus: {
        email: 'dev@example.com',
        name: 'Dev',
        userTier: { id: 'pro', name: 'Pro' },
        cascadeModelConfigData: { clientModelConfigs: [{ label: 'Gemini 4 Carbon', modelId: 'gemini-carbon' }] }
      }
    }),
    dispatch() {}
  };
  const fiberRoot = {
    tag: 10,
    memoizedProps: { value: { store: reduxStore } },
    return: {
      tag: 10,
      memoizedProps: { value: { cascadeContext: { state: { selectedModel: { label: 'Gemini 4 Carbon', contextWindowOptions: [200000] } } } } },
      return: null
    }
  };
  const element = {};
  Object.defineProperty(element, '__reactFiber$singlewalk', {
    enumerable: true,
    get() {
      fiberReads += 1;
      return fiberRoot;
    }
  });
  const context = vm.createContext({
    document: {
      querySelector: () => {
        queryCalls += 1;
        return element;
      }
    }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  queryCalls = 0;
  fiberReads = 0;
  const caps = JSON.parse(JSON.stringify(context.__agyNativeAdapter.capabilities()));
  assert.equal(caps.email, 'dev@example.com');
  assert.equal(caps.model, 'Gemini 4 Carbon');
  assert.equal(queryCalls, 1);
  assert.equal(fiberReads, 1);
});

test('conversation annotation actions call updateConversationAnnotations with positional cascadeIds array and runtime bindings', async () => {
  const calls = [];
  const summaries = {
    'conv-rename-1': { summary: 'Old Title', lastModifiedTime: { seconds: 1700000100n } }
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} };
  const service = {
    forkConversation() {},
    async updateConversationAnnotations(ids, annotations, mergeAnnotations) {
      assert.ok(Array.isArray(ids), 'cascadeIds must be an array of strings');
      calls.push({ ids: [...ids], annotations, mergeAnnotations });
    }
  };
  const element = {
    '__reactFiber$fixture': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
    }
  };
  const context = vm.createContext({
    document: { querySelector: () => element },
    __agyNativeBindings: {
      YF: { ConversationAnnotationsSchema: 'ann-schema' },
      Wb: (schema, value) => ({ $schema: schema, ...value })
    }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  const renameRes = await adapter.renameConversation('conv-rename-1', '  New Title  ');
  assert.deepEqual(JSON.parse(JSON.stringify(renameRes)), { ok: true, title: 'New Title' });
  assert.deepEqual(calls[0], {
    ids: ['conv-rename-1'],
    annotations: { $schema: 'ann-schema', title: 'New Title' },
    mergeAnnotations: true
  });

  const unreadRes = await adapter.setConversationUnread('conv-rename-1', true);
  assert.deepEqual(JSON.parse(JSON.stringify(unreadRes)), { ok: true, unread: true });
  assert.deepEqual(calls[1], {
    ids: ['conv-rename-1'],
    annotations: { $schema: 'ann-schema', markedAsUnread: true },
    mergeAnnotations: true
  });

  const readRes = await adapter.setConversationUnread('conv-rename-1', false);
  assert.deepEqual(JSON.parse(JSON.stringify(readRes)), { ok: true, unread: false });
  assert.deepEqual(calls[2].ids, ['conv-rename-1']);
  assert.equal(calls[2].annotations.$schema, 'ann-schema');
  assert.equal(calls[2].annotations.markedAsUnread, false);
  assert.equal(typeof calls[2].annotations.lastUserViewTime?.seconds, 'bigint');
  assert.equal(calls[2].mergeAnnotations, true);

  const pinRes = await adapter.setConversationPinned('conv-rename-1', true);
  assert.deepEqual(JSON.parse(JSON.stringify(pinRes)), { ok: true });
  assert.deepEqual(calls[3], {
    ids: ['conv-rename-1'],
    annotations: { $schema: 'ann-schema', pinned: true },
    mergeAnnotations: true
  });

  const archiveRes = await adapter.setConversationArchived('conv-rename-1', true);
  assert.deepEqual(JSON.parse(JSON.stringify(archiveRes)), { ok: true });
  assert.deepEqual(calls[4], {
    ids: ['conv-rename-1'],
    annotations: { $schema: 'ann-schema', archived: true },
    mergeAnnotations: true
  });

  adapter.dispose();
});

test('updateConversationAnnotationsRpc resolves closure-scoped YF and Wb bindings from native-host wrapper', async () => {
  const calls = [];
  const service = {
    forkConversation() {},
    async updateConversationAnnotations(ids, annotations, mergeAnnotations) {
      calls.push([ids, annotations, mergeAnnotations]);
    }
  };
  const element = { '__reactFiber$fixture': { tag: 10, type: {}, memoizedProps: { value: service }, return: null } };
  const source = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const context = vm.createContext({ document: { querySelector: () => element } });
  const wrapped = `(function({ YF, Wb }) {\n${source}\n})({ YF: { ConversationAnnotationsSchema: 'closure-schema' }, Wb: (s, v) => ({ $schema: s, ...v }) });`;
  vm.runInContext(wrapped, context);

  const res = await context.__agyNativeAdapter.renameConversation('conv-closure-1', 'Renamed via closure');
  assert.deepEqual(JSON.parse(JSON.stringify(res)), { ok: true, title: 'Renamed via closure' });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[
    ['conv-closure-1'],
    { $schema: 'closure-schema', title: 'Renamed via closure' },
    true
  ]]);
  context.__agyNativeAdapter.dispose();
});

test('deleteConversation calls deleteCascadeTrajectory with positional string conversationId and clears optimistic state', async () => {
  const deleteCalls = [];
  const summaries = {
    'conv-del-1': { summary: 'Original Title', lastModifiedTime: { seconds: 1700000100n } }
  };
  let notifyCount = 0;
  const reduxStore = {
    getState: () => ({ trajectorySummaries: { summaries } }),
    subscribe: () => () => {},
    dispatch() {}
  };
  const service = {
    forkConversation() {},
    async updateConversationAnnotations() {},
    async deleteCascadeTrajectory(...args) {
      deleteCalls.push(args);
    }
  };
  const element = {
    '__reactFiber$fixture': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: service }, return: null }
    }
  };
  const context = vm.createContext({ document: { querySelector: () => element } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const unsub = adapter.subscribeStore(() => { notifyCount++; });

  await adapter.renameConversation('conv-del-1', 'Optimistic Title');
  await adapter.setConversationUnread('conv-del-1', true);
  assert.equal(adapter.conversationSummary('conv-del-1')?.title, 'Optimistic Title');

  const badRes = await adapter.deleteConversation('');
  assert.equal(badRes.ok, false);
  assert.equal(deleteCalls.length, 0);

  const beforeNotify = notifyCount;
  const delRes = await adapter.deleteConversation('conv-del-1');
  assert.deepEqual(JSON.parse(JSON.stringify(delRes)), { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(deleteCalls)), [['conv-del-1']]);
  assert.equal(typeof deleteCalls[0][0], 'string');
  assert.ok(notifyCount > beforeNotify);
  assert.equal(adapter.conversationSummary('conv-del-1')?.title, 'Original Title');

  unsub?.();
  adapter.dispose();
});

test('Issue #470: defaultBranchTitle and editText follow Powertools language when localizeHostUi keeps host in English', async () => {
  const source = readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8');
  const feedback = [];
  const makeNode = () => ({
    dataset: {}, isConnected: true, children: [], listeners: new Map(), parentNode: null,
    append(...nodes) { for (const node of nodes) this.insertBefore(node, null); },
    insertBefore(node, ref) {
      node.remove();
      const index = this.children.indexOf(ref);
      this.children.splice(index < 0 ? this.children.length : index, 0, node);
      node.parentNode = this;
    },
    prepend(node) { this.insertBefore(node, this.children[0]); },
    addEventListener(type, handler) { this.listeners.set(type, handler); },
    remove() {
      if (this.parentNode) this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
      this.parentNode = null;
    }
  });
  const dock = makeNode();
  const input = makeNode();
  const element = makeNode();
  dock.append(input);
  const service = { forkConversation() {}, async sendUserCascadeMessage() {} };
  const stepHandler = { resolveArtifactUrl: uri => uri, async revertToIndex() {} };
  const editor = { getEditorState: () => ({ toJSON: () => [] }), setEditorState() {} };
  const box = { lexicalRef: { current: editor }, getMediaAttachments: () => [], setMediaAttachments() {} };
  const values = [
    { stepHandler, async sendMessage() {} },
    { cascadeId: 'conv-470', inputBoxRef: { current: box }, getLexicalEditor: () => editor },
    { cascadeContext: { state: { agentStateProvider: { getState: () => ({ conversationId: 'conv-470', status: 2, waitingSteps: [] }) } } } },
    service
  ];
  input.__reactFiber$fixture = values.reduceRight((rest, value) => ({ tag: 10, memoizedProps: { value }, return: rest }), null);
  input.closest = () => null;
  input.querySelector = () => ({ textContent: '' });
  element.__reactFiber$fixture = {
    memoizedProps: { cascadeId: 'conv-470', metadata: { index: 4 }, step: { items: [{ chunk: { case: 'text', value: 'hi' } }], media: [] } },
    return: input.__reactFiber$fixture
  };
  element.closest = () => ({ querySelector: () => input });
  const liveSettings = { language: 'zh-CN', localizeHostUi: false };
  const ctx = vm.createContext({
    document: { querySelector: () => element, querySelectorAll: () => [input], createElement: makeNode },
    location: { pathname: '/c/conv-470' },
    HU: metadata => metadata.index,
    LN: items => JSON.stringify(items),
    IJ: (_, json) => ({ toJSON: () => JSON.parse(json) }),
    I: { CascadeConfigSchema: {} },
    tc: (_, v) => structuredClone(v),
    Wb: (_, v) => v,
    __agyLocalization: { language: 'en' },
    __agyInitialSettings: { language: 'zh-CN', localizeHostUi: false },
    __agyPowertools: { get settings() { return { ...liveSettings }; } },
    __agyToZhTw: value => value
      .replaceAll('分支会话', '分支會話')
      .replaceAll('请等待当前轮次结束后再编辑消息。', '請等待當前輪次結束後再編輯訊息。'),
    __agyI18n: {
      uiText: (zh, en, lang) => {
        if (lang === 'fr' && en === 'Fork conversation') return 'Créer une branche';
        if (lang === 'fr' && en === 'Wait for the current turn to finish before editing this message.') return 'Attendez la fin du tour en cours avant de modifier ce message.';
        if (lang === 'zh-CN') return zh;
        if (lang === 'zh-TW') {
          if (zh === '分支会话') return '分支會話';
          if (zh === '请等待当前轮次结束后再编辑消息。') return '請等待當前輪次結束後再編輯訊息。';
        }
        return en;
      }
    }
  });
  vm.runInContext(source, ctx);

  // Even though __agyLocalization.language is 'en' (localizeHostUi: false), Powertools UI strings use zh-CN
  assert.equal(ctx.__agyNativeAdapter.nextBranchTitle('', []), '分支会话 (1)');
  await assert.rejects(
    ctx.__agyNativeAdapter.beginEdit(element, { onFeedback: msg => feedback.push(msg) }),
    /请等待当前轮次结束后再编辑消息。/
  );

  // Live language switches update both branch titles and edit warnings while __agyLocalization stays 'en'
  liveSettings.language = 'zh-TW';
  assert.equal(ctx.__agyNativeAdapter.nextBranchTitle('', []), '分支會話 (1)');
  await assert.rejects(
    ctx.__agyNativeAdapter.beginEdit(element, { onFeedback: msg => feedback.push(msg) }),
    /請等待當前輪次結束後再編輯訊息。/
  );

  liveSettings.language = 'fr';
  assert.equal(ctx.__agyNativeAdapter.nextBranchTitle('', []), 'Créer une branche (1)');
  await assert.rejects(
    ctx.__agyNativeAdapter.beginEdit(element, { onFeedback: msg => feedback.push(msg) }),
    /Attendez la fin du tour en cours avant de modifier ce message\./
  );
});

test('executionState surfaces active parallel tool and waiting tool even when a later sibling step already completed', () => {
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries: {} } }), dispatch() {} };
  let snapshot = {
    conversationId: 'conv-parallel',
    status: 2,
    turns: [{ startStepIndex: 10 }],
    trajectorySlice: {
      stepsSlice: { startIndex: 10 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'plannerResponse', value: { toolCalls: [{ name: 'update_focus' }, { name: 'run_command' }, { name: 'read_file' }] } }, status: 3 },
        { step: { case: 'generic', value: {} }, status: 2, metadata: { toolCall: { name: 'update_focus' } } },
        { step: { case: 'generic', value: {} }, status: 2, metadata: { toolCall: { name: 'run_command', id: 'command-call' } } },
        { step: { case: 'generic', value: {} }, status: 3, metadata: { toolCall: { name: 'read_file' } } }
      ]
    }
  };
  const element = {
    '__reactFiber$fixture': {
      tag: 10, type: {}, memoizedProps: { value: { store: reduxStore } },
      return: { tag: 10, type: {}, memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => snapshot } } } } }, return: null }
    }
  };
  const context = vm.createContext({ document: { querySelector: () => element, querySelectorAll: () => [element] } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);

  const runningExec = JSON.parse(JSON.stringify(context.__agyNativeAdapter.executionState('conv-parallel')));
  assert.equal(runningExec.live.lastStatus, 3);
  assert.equal(runningExec.live.activeToolName, 'run_command');
  assert.equal(runningExec.live.activeToolCallId, 'command-call');
  assert.equal(runningExec.live.toolName, 'run_command');

  snapshot = {
    ...snapshot,
    trajectorySlice: {
      stepsSlice: { startIndex: 10 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'plannerResponse', value: { toolCalls: [{ name: 'run_command' }, { name: 'read_file' }] } }, status: 3 },
        { step: { case: 'generic', value: {} }, status: 9, metadata: { toolCall: { name: 'run_command' } } },
        { step: { case: 'generic', value: {} }, status: 3, metadata: { toolCall: { name: 'read_file' } } }
      ]
    }
  };
  const waitingExec = JSON.parse(JSON.stringify(context.__agyNativeAdapter.executionState('conv-parallel')));
  assert.equal(waitingExec.live.waiting, true);
  assert.equal(waitingExec.live.toolName, 'run_command');
  assert.equal(waitingExec.live.activeToolName, undefined);
});

test('executionState ignores only generation errors known to precede the active turn', () => {
  const slice = {
    stepsSlice: { startIndex: 0 },
    stepsInSlice: [
      { step: { case: 'userInput' }, status: 3 },
      { step: { case: 'errorMessage' }, status: 3 },
      { step: { case: 'userInput' }, status: 3 },
      { step: { case: 'plannerResponse', value: { thinking: 'Working' } }, status: 2 }
    ]
  };
  const state = {
    conversationId: 'current', status: 2,
    turns: [{ startStepIndex: 0 }, { startStepIndex: 2 }], trajectorySlice: slice
  };
  const value = { cascadeContext: { state: { agentStateProvider: { getState: () => state } } } };
  const element = { '__reactFiber$fixture': { tag: 10, type: {}, memoizedProps: { value }, return: null } };
  const context = vm.createContext({ document: { querySelector: () => element, querySelectorAll: () => [element] } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const errorFor = stepIndices => {
    slice.generatorMetadatasInSlice = [{ stepIndices, error: 'HTTP 429' }];
    const { live } = context.__agyNativeAdapter.executionState('current');
    assert.equal(live.hasThinking, true);
    return live.genError;
  };
  assert.equal(errorFor([0, 1]), '');
  assert.equal(errorFor([1, 2]), 'HTTP 429');
  assert.equal(errorFor([]), 'HTTP 429');
  assert.equal(errorFor(undefined), 'HTTP 429');
});

test('executionState reports a used up quota from the reason code in any message language', () => {
  const details = reason => `HTTP 429 Too Many Requests {"error":{"details":[{"reason": "${reason}"}],"status": "RESOURCE_EXHAUSTED"}}`;
  let error;
  const state = { conversationId: 'current', status: 1, turns: [{ startStepIndex: 0 }], get trajectorySlice() {
    return { stepsSlice: { startIndex: 0 }, stepsInSlice: [{ step: { case: 'userInput' }, status: 3 }, { step: { case: 'errorMessage', value: { error } }, status: 3 }] };
  } };
  const value = { cascadeContext: { state: { agentStateProvider: { getState: () => state } } } };
  const element = { '__reactFiber$fixture': { tag: 10, type: {}, memoizedProps: { value }, return: null } };
  const context = vm.createContext({ document: { querySelector: () => element, querySelectorAll: () => [element] } });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const live = () => context.__agyNativeAdapter.executionState('current').live;
  error = { userErrorMessage: '个人限额已达上限。', shortError: 'RESOURCE_EXHAUSTED (code 429): 个人限额已达上限。', fullError: details('QUOTA_EXHAUSTED') };
  assert.equal(live().errorText, '个人限额已达上限。');
  assert.equal(live().quotaExhausted, true);
  error = { userErrorMessage: '请求过于频繁', fullError: details('RATE_LIMIT_EXCEEDED') };
  assert.equal(live().quotaExhausted, undefined);
});

test('executionState handles turnHasLiveStep, modifiedResponse, latestExecutorTerminationReason, and staleNotFullyIdle suppression', () => {
  const summaries = {
    'main-conv': {
      status: 1,
      notFullyIdle: true,
      hasRunningSubagents: true,
      latestExecutorTerminationReason: 4,
      terminationReason: 0,
      lastModifiedTime: { seconds: 1700001000 }
    },
    'sub-done': {
      parentConversationId: 'main-conv',
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: 1700000800 }
    },
    'other-terminal': {
      status: 1,
      notFullyIdle: true,
      latestExecutorTerminationReason: 2,
      lastModifiedTime: { seconds: 1700001000 }
    }
  };
  let agentState = {
    conversationId: 'main-conv',
    status: 1,
    executorMetadata: { terminationReason: 0 },
    turns: [{ startStepIndex: 0 }, { startStepIndex: 2 }],
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        // Historical run_command in a prior turn (even if status=2) must not block staleNotFullyIdle.
        { step: { case: 'runCommand', value: {} }, status: 2, metadata: { toolCall: { name: 'run_command' } } },
        { step: { case: 'userInput', value: {} }, status: 3 },
        // Completed tool step (status=3) in the current turn is not a live step.
        { step: { case: 'runCommand', value: {} }, status: 3, metadata: { toolCall: { name: 'run_command' } } },
        // Empty response with non-empty modifiedResponse still counts as a completed reply.
        { step: { case: 'plannerResponse', value: { response: '', modifiedResponse: 'All done.' } }, status: 3 }
      ]
    }
  };
  const reduxStore = {
    getState: () => ({ trajectorySummaries: { summaries } }),
    dispatch() {}
  };
  const rootEl = {
    '__reactFiber$stale': {
      tag: 10,
      type: {},
      memoizedProps: { value: { store: reduxStore } },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => agentState } } } } },
        return: null
      }
    }
  };
  const context = vm.createContext({
    location: { pathname: '/c/main-conv' },
    document: { querySelector: () => rootEl, querySelectorAll: () => [rootEl] }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // 1. Completed turn with modifiedResponse and only done subagents suppresses stale notFullyIdle.
  const suppressed = JSON.parse(JSON.stringify(adapter.executionState('main-conv')));
  assert.equal(suppressed.staleNotFullyIdle, true);
  assert.equal(suppressed.notFullyIdle, undefined);
  assert.equal(suppressed.live.hasResponse, true);
  assert.equal(suppressed.terminationReason, 4, 'Falls back from 0 to summary.latestExecutorTerminationReason');
  assert.deepEqual([...adapter.runningConversationIds()], [], 'Suppresses staleNotFullyIdle and terminal latestExecutorTerminationReason');
  assert.deepEqual(JSON.parse(JSON.stringify(adapter.runningConversations())), []);
  assert.equal(adapter.activeChildStatusMap(['main-conv'], 'main-conv').has('main-conv'), false);

  // 2. Non-zero executorMetadata.terminationReason takes precedence over summary fallback.
  agentState = { ...agentState, executorMetadata: { terminationReason: 2 } };
  assert.equal(adapter.executionState('main-conv').terminationReason, 2);

  // 3. Whitespace-only modifiedResponse falls back to response text.
  agentState = {
    ...agentState,
    executorMetadata: { terminationReason: 0 },
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'plannerResponse', value: { response: 'Plain response', modifiedResponse: '   ' } }, status: 3 }
      ]
    },
    turns: [{ startStepIndex: 0 }]
  };
  const fallbackResp = JSON.parse(JSON.stringify(adapter.executionState('main-conv')));
  assert.equal(fallbackResp.live.hasResponse, true);
  assert.equal(fallbackResp.staleNotFullyIdle, true);

  // 4. Current-turn step with status=2 (RUNNING) blocks staleNotFullyIdle.
  agentState = {
    ...agentState,
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'runCommand', value: {} }, status: 2, metadata: { toolCall: { name: 'run_command' } } },
        { step: { case: 'plannerResponse', value: { response: 'Running command...' } }, status: 3 }
      ]
    }
  };
  const liveRunning = JSON.parse(JSON.stringify(adapter.executionState('main-conv')));
  assert.equal(liveRunning.staleNotFullyIdle, undefined);
  assert.equal(liveRunning.notFullyIdle, true);
  assert.ok(adapter.runningConversationIds().includes('main-conv'));

  // 5. Current-turn step with status=9 (WAITING) blocks staleNotFullyIdle.
  agentState = {
    ...agentState,
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'runCommand', value: {} }, status: 9, metadata: { toolCall: { name: 'run_command' } } },
        { step: { case: 'plannerResponse', value: { response: 'Waiting for approval' } }, status: 3 }
      ]
    }
  };
  const liveWaiting = JSON.parse(JSON.stringify(adapter.executionState('main-conv')));
  assert.equal(liveWaiting.staleNotFullyIdle, undefined);
  assert.equal(liveWaiting.notFullyIdle, true);
  assert.equal(liveWaiting.live.waiting, true);
});

test('collectActiveChildren, runningConversationIds, and activeChildStatusMap filter single-level and nested zombie subagents without killing valid active tasks', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const summaries = {
    // Root with a single-level zombie (parent moved on by >= 60s) and a stale notFullyIdle flag
    'root-single': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 10 }
    },
    'sub-zombie-moved': {
      parentConversationId: 'root-single',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 120 }
    },
    // Root with a two-level nested zombie chain (both idle + notFullyIdle, finished close together while root moved on)
    'root-nested-moved': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 5 }
    },
    'sub-mid-moved': {
      parentConversationId: 'root-nested-moved',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 180 }
    },
    'sub-leaf-moved': {
      parentConversationId: 'sub-mid-moved',
      nestingDepth: 2,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 185 }
    },
    // Root with a two-level nested zombie chain via longIdle (>= 600s) even when root timestamp matches
    'root-nested-long': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 900 }
    },
    'sub-mid-long': {
      parentConversationId: 'root-nested-long',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 900 }
    },
    'sub-leaf-long': {
      parentConversationId: 'sub-mid-long',
      nestingDepth: 2,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 905 }
    },
    // Active two-level chain: leaf is genuinely running (status=2) -> must keep leaf, mid, and root active
    'root-live-nested': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 5 }
    },
    'sub-mid-live': {
      parentConversationId: 'root-live-nested',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 1200 }
    },
    'sub-leaf-live': {
      parentConversationId: 'sub-mid-live',
      nestingDepth: 2,
      status: 2,
      lastModifiedTime: { seconds: nowSec - 1200 }
    },
    // Fresh idle child with notFullyIdle below thresholds (< 60s behind parent, < 600s idle) must NOT be killed
    'root-fresh': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 10 }
    },
    'sub-fresh': {
      parentConversationId: 'root-fresh',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 35 }
    },
    // Missing or invalid timestamps must NOT cause false zombie pruning
    'root-no-ts': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 10 }
    },
    'sub-no-ts': {
      parentConversationId: 'root-no-ts',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true
    },
    'sub-bad-ts': {
      parentConversationId: 'root-no-ts',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: 'not-a-number' }
    },
    // Genuinely active top-level conversation must remain in runningConversationIds
    'root-running': {
      status: 2,
      lastModifiedTime: { seconds: nowSec - 2 }
    }
  };

  const reduxStore = {
    getState: () => ({ trajectorySummaries: { summaries } }),
    dispatch() {}
  };
  const rootEl = {
    '__reactFiber$zombie': {
      tag: 10,
      type: {},
      memoizedProps: { value: { store: reduxStore } },
      return: null
    }
  };
  const context = vm.createContext({
    location: { pathname: '/c/root-single' },
    document: { querySelector: () => rootEl, querySelectorAll: () => [] }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // Non-mock integration assertions on runningConversationIds()
  const runningIds = new Set(adapter.runningConversationIds());
  for (const zombieId of [
    'sub-zombie-moved', 'root-single',
    'sub-mid-moved', 'sub-leaf-moved', 'root-nested-moved',
    'sub-mid-long', 'sub-leaf-long', 'root-nested-long'
  ]) {
    assert.equal(runningIds.has(zombieId), false, `runningConversationIds() must not leak zombie/idle ID ${zombieId}`);
  }
  for (const activeId of [
    'root-running',
    'sub-leaf-live', 'sub-mid-live', 'root-live-nested',
    'sub-fresh', 'root-fresh',
    'sub-no-ts', 'sub-bad-ts', 'root-no-ts'
  ]) {
    assert.equal(runningIds.has(activeId), true, `runningConversationIds() must preserve genuinely active ID ${activeId}`);
  }

  // Verify subagents() marks pruned zombies as 'done' and preserves valid active subagents
  const nestedMovedSubs = Object.fromEntries(adapter.subagents('root-nested-moved').map(s => [s.id, s.status]));
  assert.deepEqual(nestedMovedSubs, { 'sub-mid-moved': 'done', 'sub-leaf-moved': 'done' });
  const nestedLongSubs = Object.fromEntries(adapter.subagents('root-nested-long').map(s => [s.id, s.status]));
  assert.deepEqual(nestedLongSubs, { 'sub-mid-long': 'done', 'sub-leaf-long': 'done' });
  const liveNestedSubs = Object.fromEntries(adapter.subagents('root-live-nested').map(s => [s.id, s.status]));
  assert.deepEqual(liveNestedSubs, { 'sub-mid-live': 'running', 'sub-leaf-live': 'running' });

  // Verify activeChildStatusMap() agrees with runningConversationIds()
  const childMap = adapter.activeChildStatusMap(['root-single', 'root-nested-moved', 'root-live-nested'], 'root-single');
  assert.equal(childMap.has('sub-zombie-moved'), false);
  assert.equal(childMap.has('sub-mid-moved'), false);
  assert.equal(childMap.has('sub-leaf-moved'), false);
  assert.equal(childMap.has('sub-mid-long'), false);
  assert.equal(childMap.has('sub-leaf-long'), false);
  assert.equal(childMap.get('sub-leaf-live'), 'running');
  assert.equal(childMap.get('sub-mid-live'), 'running');
  assert.equal(childMap.get('root-running'), 'running');

  adapter.dispose();
});

test('collectActiveChildren preserves live Swarm workers and background subagents under active parents without breaking zombie pruning', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const summaries = {
    // Coordinator posted a status update 40s ago (idle, notFullyIdle: false) while Swarm workers wait on background jobs
    'swarm-coord': {
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 40 }
    },
    // Swarm worker via subagentSpec.role: >60s behind parent (would previously be mis-pruned by movedOn)
    'swarm-w1': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 150 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (worker-a)' } }
    },
    // Swarm worker via summary: >600s waiting on long background job (would previously be mis-pruned by longIdle)
    'swarm-w2': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      summary: 'Swarm Worker (worker-b)',
      lastModifiedTime: { seconds: nowSec - 1800 }
    },
    // Swarm worker via spaced typeName while idle+notFullyIdle (>600s, hits isSwarmWorkerSummary directly)
    'swarm-w3': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 1800 },
      trajectoryMetadata: { subagentSpec: { typeName: 'Swarm Worker', role: 'worker-c' } }
    },
    // Swarm worker via explicit boolean isSwarmWorker while idle+notFullyIdle (>600s)
    'swarm-w4-flag': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      isSwarmWorker: true,
      lastModifiedTime: { seconds: nowSec - 2400 },
      trajectoryMetadata: { subagentSpec: { role: 'worker-d' } }
    },
    // Localized Chinese (zh-CN / zh-TW with full-width parens) and Japanese Swarm workers across >600s
    'swarm-zh': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      summary: '蜂群成员（worker-zh）',
      lastModifiedTime: { seconds: nowSec - 900 }
    },
    'swarm-ja': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      summary: 'スウォームメンバー (worker-ja)',
      lastModifiedTime: { seconds: nowSec - 900 }
    },
    // Orphaned Swarm worker beyond the 2h TTL must be pruned so global state never locks forever
    'swarm-orphan-ttl': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - (2 * 3600 + 60) },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (stale-monitor)' } }
    },
    // Killed Swarm worker must stay excluded even with stale notFullyIdle
    'swarm-killed': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      killed: true,
      lastModifiedTime: { seconds: nowSec - 10 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (worker-old)' } }
    },
    // Fully idle Swarm worker (notFullyIdle: false) must NOT be counted as active
    'swarm-idle': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: false,
      lastModifiedTime: { seconds: nowSec - 10 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (worker-done)' } }
    },
    // Regular subagent under a live Swarm worker must NOT be pruned just because top coordinator is idle
    'swarm-helper': {
      parentConversationId: 'swarm-w1',
      nestingDepth: 2,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 180 },
      trajectoryMetadata: { subagentSpec: { role: 'Codebase Researcher' } }
    },
    // Terminated Swarm intermediate ancestor (terminal terminationReason) must NOT shield zombie helper
    'swarm-term-mid': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      latestExecutorTerminationReason: 2,
      lastModifiedTime: { seconds: nowSec - 50 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (term-mid)' } }
    },
    'helper-under-term-swarm': {
      parentConversationId: 'swarm-term-mid',
      nestingDepth: 2,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 200 }
    },
    // Killed Swarm intermediate ancestor with stale status=2 must NOT shield zombie helper
    'swarm-killed-st2': {
      parentConversationId: 'swarm-coord',
      nestingDepth: 1,
      status: 2,
      killed: true,
      lastModifiedTime: { seconds: nowSec - 20 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (killed-mid)' } }
    },
    'helper-under-killed-swarm': {
      parentConversationId: 'swarm-killed-st2',
      nestingDepth: 2,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 200 }
    },
    // Archived root conversation must prune stale Swarm workers so runningConversationIds/activeChildStatusMap never leak
    'arch-coord': {
      status: 1,
      notFullyIdle: false,
      annotations: { archived: true },
      lastModifiedTime: { seconds: nowSec - 30 }
    },
    'arch-swarm-worker': {
      parentConversationId: 'arch-coord',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 120 },
      trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (archived-w)' } }
    },
    // Top-level conversation whose title resembles a Swarm Worker label must NOT shield its zombie child
    'top-misleading-title': {
      status: 1,
      notFullyIdle: true,
      summary: 'Swarm Worker (debug notes)',
      lastModifiedTime: { seconds: nowSec - 5 }
    },
    'zombie-under-top-title': {
      parentConversationId: 'top-misleading-title',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 180 }
    },
    // Non-Swarm parent waiting on user approval must NOT trigger 60s movedOn pruning on its background subagent
    'parent-waiting-approval': {
      status: 1,
      waitingSteps: [1],
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 5 }
    },
    'sub-under-waiting': {
      parentConversationId: 'parent-waiting-approval',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 180 },
      trajectoryMetadata: { subagentSpec: { role: 'Background Runner' } }
    },
    // Non-Swarm parent actively generating (status=2) must NOT trigger 60s movedOn pruning on its background subagent
    'parent-running-turn': {
      status: 2,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 5 }
    },
    'sub-under-running': {
      parentConversationId: 'parent-running-turn',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 200 }
    },
    // Non-Swarm deadlock guard: once pruned in idle Turn 1, must NOT resurrect when parent enters Turn 2 (status=2) or waiting
    'parent-turn-flicker': {
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 10 }
    },
    'sub-turn-zombie': {
      parentConversationId: 'parent-turn-flicker',
      nestingDepth: 1,
      status: 1,
      notFullyIdle: true,
      lastModifiedTime: { seconds: nowSec - 180 }
    },
    // Completed helper under live Swarm worker to verify executionState('swarm-w1') does NOT falsely suppress notFullyIdle
    'swarm-w1-done-helper': {
      parentConversationId: 'swarm-w1',
      nestingDepth: 2,
      status: 1,
      terminationReason: 2,
      lastModifiedTime: { seconds: nowSec - 300 }
    }
  };

  let focusedAgentState = {
    conversationId: 'swarm-w1',
    status: 1,
    executorMetadata: { terminationReason: 0 },
    turns: [{ startStepIndex: 0 }],
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { step: { case: 'userInput', value: {} }, status: 3 },
        { step: { case: 'plannerResponse', value: { response: 'Waiting for remote job.' } }, status: 3 }
      ]
    }
  };
  const reduxStore = {
    getState: () => ({ trajectorySummaries: { summaries } }),
    dispatch() {}
  };
  const rootEl = {
    '__reactFiber$swarm': {
      tag: 10,
      type: {},
      memoizedProps: { value: { store: reduxStore } },
      return: {
        tag: 10,
        type: {},
        memoizedProps: { value: { cascadeContext: { state: { agentStateProvider: { getState: () => focusedAgentState } } } } },
        return: null
      }
    }
  };
  let currentPath = '/c/swarm-coord';
  const context = vm.createContext({
    location: { get pathname() { return currentPath; } },
    document: { querySelector: () => rootEl, querySelectorAll: () => [rootEl] }
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  const runningItems = JSON.parse(JSON.stringify(adapter.runningConversations()));
  const byRoot = new Map(runningItems.map(item => [item.id, item]));
  assert.equal(byRoot.get('swarm-coord')?.activeSubagents, 7, 'Must keep all 6 live Swarm workers + 1 active helper (excluding TTL orphan, killed, idle, terminated/killed helpers)');
  assert.equal(byRoot.get('parent-waiting-approval')?.activeSubagents, 1, 'Must preserve background subagent while parent waits on approval');
  assert.equal(byRoot.get('parent-running-turn')?.activeSubagents, 1, 'Must preserve background subagent while parent is running a turn');
  assert.equal(byRoot.get('parent-turn-flicker')?.activeSubagents, 0, 'Must prune stale idle non-Swarm child when idle parent moved on >=60s');
  assert.equal(byRoot.get('top-misleading-title')?.activeSubagents, 0, 'Top-level chat titled like Swarm Worker must not shield zombie child');
  assert.equal(byRoot.has('arch-coord'), false, 'Archived coordinator must stay out of runningConversations');

  const swarmSubs = Object.fromEntries(adapter.subagents('swarm-coord').map(s => [s.id, s.status]));
  assert.deepEqual(swarmSubs, {
    'swarm-w1': 'running',
    'swarm-w2': 'running',
    'swarm-w3': 'running',
    'swarm-w4-flag': 'running',
    'swarm-zh': 'running',
    'swarm-ja': 'running',
    'swarm-orphan-ttl': 'done',
    'swarm-killed': 'killed',
    'swarm-idle': 'done',
    'swarm-helper': 'running',
    'swarm-term-mid': 'done',
    'helper-under-term-swarm': 'done',
    'swarm-killed-st2': 'killed',
    'helper-under-killed-swarm': 'done',
    'swarm-w1-done-helper': 'done'
  });

  const runningIds = new Set(adapter.runningConversationIds());
  for (const id of ['swarm-w1', 'swarm-w2', 'swarm-w3', 'swarm-w4-flag', 'swarm-zh', 'swarm-ja', 'swarm-helper', 'sub-under-waiting', 'sub-under-running']) {
    assert.equal(runningIds.has(id), true, `Expected active ID ${id}`);
  }
  for (const id of ['swarm-orphan-ttl', 'swarm-killed', 'swarm-idle', 'swarm-term-mid', 'helper-under-term-swarm', 'swarm-killed-st2', 'helper-under-killed-swarm', 'arch-coord', 'arch-swarm-worker', 'zombie-under-top-title', 'sub-turn-zombie']) {
    assert.equal(runningIds.has(id), false, `Expected inactive ID ${id}`);
  }

  // activeChildStatusMap agrees with archived/TTL/terminated/killed pruning
  const childMap = adapter.activeChildStatusMap(['swarm-coord', 'arch-coord'], 'swarm-coord');
  assert.equal(childMap.get('swarm-w1'), 'running');
  assert.equal(childMap.get('swarm-w3'), 'running');
  assert.equal(childMap.get('swarm-w4-flag'), 'running');
  assert.equal(childMap.has('arch-swarm-worker'), false);
  assert.equal(childMap.has('arch-coord'), false);
  assert.equal(childMap.has('swarm-orphan-ttl'), false);
  assert.equal(childMap.has('helper-under-term-swarm'), false);
  assert.equal(childMap.has('helper-under-killed-swarm'), false);

  // Opening a live Swarm worker tab directly must NOT trigger staleNotFullyIdle suppression
  currentPath = '/c/swarm-w1';
  const swExec = JSON.parse(JSON.stringify(adapter.executionState('swarm-w1')));
  assert.equal(swExec.notFullyIdle, true, 'Live Swarm worker tab keeps notFullyIdle despite completed child helper');
  assert.equal(swExec.staleNotFullyIdle, undefined);
  currentPath = '/c/swarm-coord';

  // Anti-flicker: sub-turn-zombie pruned in Turn 1 must stay 'done' when parent starts Turn 2 (status=2) or waits on approval
  summaries['parent-turn-flicker'] = { status: 2, notFullyIdle: true, lastModifiedTime: { seconds: nowSec - 2 } };
  assert.equal(adapter.subagents('parent-turn-flicker').find(s => s.id === 'sub-turn-zombie')?.status, 'done');
  assert.equal(new Set(adapter.runningConversationIds()).has('sub-turn-zombie'), false);
  summaries['parent-turn-flicker'] = { status: 1, waitingSteps: [1], notFullyIdle: true, lastModifiedTime: { seconds: nowSec - 1 } };
  assert.equal(adapter.subagents('parent-turn-flicker').find(s => s.id === 'sub-turn-zombie')?.status, 'done');

  // Real wakeup (newer lastModifiedTime or status=2) clears pruned cache and restores active status
  summaries['sub-turn-zombie'] = { ...summaries['sub-turn-zombie'], lastModifiedTime: { seconds: nowSec - 1 } };
  assert.equal(adapter.subagents('parent-turn-flicker').find(s => s.id === 'sub-turn-zombie')?.status, 'running');

  adapter.dispose();
});

test('a Swarm worker left over from before Antigravity restarted does not count as running', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const worker = age => ({
    parentConversationId: 'coord', nestingDepth: 1, status: 1, notFullyIdle: true,
    lastModifiedTime: { seconds: nowSec - age },
    trajectoryMetadata: { subagentSpec: { role: 'Swarm Worker (a)' } }
  });
  const summaries = {
    coord: { status: 1, notFullyIdle: false, lastModifiedTime: { seconds: nowSec - 40 } },
    before: worker(1200),
    after: worker(700)
  };
  const store = { getState: () => ({ trajectorySummaries: { summaries } }), dispatch() {} };
  const rootEl = { __reactFiber$swarm: { tag: 10, type: {}, memoizedProps: { value: { store } }, return: null } };
  const runningIds = timeOrigin => {
    const context = vm.createContext({
      performance: { timeOrigin, now: () => 0 },
      location: { pathname: '/c/coord' },
      document: { querySelector: () => rootEl, querySelectorAll: () => [rootEl] }
    });
    vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
    const ids = [...context.__agyNativeAdapter.runningConversationIds()].sort();
    context.__agyNativeAdapter.dispose();
    return ids;
  };
  assert.deepEqual(runningIds((nowSec - 900) * 1000).filter(id => id !== 'coord'), ['after']);
  assert.deepEqual(runningIds((nowSec - 3600) * 1000).filter(id => id !== 'coord'), ['after', 'before']);
});

test('Antigravity 2.42+/2.43.0 official i18n: readLiveAgentState and refreshSidebarList work without English aria-labels', async t => {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM(`
    <div role="navigation" aria-label="边栏" class="h-full w-full flex flex-col pb-2 bg-sidebar">
      <div data-testid="sidebar-navigation-items"><a href="/customizations">插件</a></div>
    </div>
    <div data-testid="conversation-view">
      <div data-testid="agent-input-box">
        <div role="textbox" aria-label="消息输入框"></div>
      </div>
    </div>
  `);
  t.after(() => window.close());
  const { document } = window;
  const navDiv = document.querySelector('[role="navigation"]');
  const inputBox = document.querySelector('[data-testid="agent-input-box"]');

  let sidebarState = { onlyShowFirstFewConvos: { p1: false } };
  let dispatchCount = 0;
  navDiv['__reactFiber$sb'] = {
    memoizedState: {
      memoizedState: sidebarState,
      queue: {
        dispatch(updater) {
          dispatchCount++;
          sidebarState = typeof updater === 'function' ? updater(sidebarState) : updater;
          navDiv['__reactFiber$sb'].memoizedState.memoizedState = sidebarState;
        }
      }
    }
  };

  const liveAgentState = {
    conversationId: 'conv-zh-243',
    status: 2,
    turns: [{ startStepIndex: 0 }],
    trajectorySlice: {
      stepsSlice: { startIndex: 0 },
      stepsInSlice: [
        { status: 3, step: { case: 'userInput', value: { userResponse: 'hi' } } },
        { status: 2, step: { case: 'runCommand', value: {} }, metadata: { toolCall: { name: 'run_command' } } }
      ]
    }
  };
  inputBox['__reactFiber$input'] = {
    return: {
      tag: 10,
      memoizedProps: {
        value: {
          cascadeContext: {
            state: {
              agentStateProvider: { getState: () => liveAgentState }
            }
          }
        }
      },
      return: null
    }
  };

  const nativeFlat = args => args.groups;
  const context = vm.createContext({
    document,
    location: { pathname: '/c/conv-zh-243' },
    __agyNativeBindings: { names: { resolve: 'sjc', segment: 'Yyc', menu: 'lHc', sidebarItems: 's0d' } },
    s0d: nativeFlat
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;

  // 1. executionState finds live state via [data-testid="agent-input-box"] even when aria-label is localized ("消息输入框")
  const exec = adapter.executionState('conv-zh-243');
  assert.equal(exec?.conversationId, 'conv-zh-243');
  assert.equal(exec?.status, 2);

  // 2. refreshSidebarList finds <div role="navigation" class="... bg-sidebar"> via sidebar-navigation-items closest()
  adapter.setEnabled(true);
  adapter.setSidebarProjectLimit(3);
  assert.equal(dispatchCount, 1);

  adapter.dispose();
});
test('prompt rewrites keep file references and slash commands as real composer nodes', () => {
  const text = value => ({ type: 'text', text: value });
  const root = (...children) => ({ root: { type: 'root', children: [{ type: 'paragraph', children }] } });
  const chip = (trigger, value, data) => ({ trigger, value, data: { data: JSON.stringify(data) }, type: 'contextScopeItemMention', version: 1 });
  const file = chip('@', 'contextScopeItemMention', { file: { absoluteUri: 'file:///home/someone/secret-client/app%20one.js' } });
  const slash = chip('/', 'compact', { slashCommand: { info: { name: 'compact' } } });
  let content;
  const editor = { getEditorState: () => ({ toJSON: () => content }), setEditorState(next) { content = next; return true; }, focus() {} };
  const context = vm.createContext({
    location: { pathname: '/' }, document: { querySelector: () => null, querySelectorAll: () => [] }, setTimeout, clearTimeout,
    LN: items => JSON.stringify(root(...items.map(({ chunk }) => text(chunk.value)))),
    IJ: (_, json) => JSON.parse(json)
  });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const adapter = context.__agyNativeAdapter;
  const read = (...nodes) => { content = root(...nodes); return adapter.composerReferences(adapter.readComposerDraft(editor).snapshot); };
  const nodes = () => JSON.parse(JSON.stringify(content.root.children[0].children));

  // The model sees a readable token without the local path, and the original nodes come back around the new text.
  let draft = read(slash, text(' fix '), file, text(' please'));
  assert.equal(draft.text, '{{ref1}} fix {{ref2}} please');
  assert.deepEqual(Array.from(draft.references, ref => ref.label), ['/compact', '@app one.js (file)']);
  assert.equal(adapter.applyComposerRewrite('{{ref1}} Find why {{ ref2 }} fails.', draft.references, editor), ' Find why  fails.');
  assert.deepEqual(nodes(), [slash, text(' Find why '), file, text(' fails.')]);

  // A lost reference writes nothing. A leading slash command is put back first even if the model moved or dropped it.
  draft = read(slash, text(' fix '), file);
  const before = nodes();
  assert.equal(adapter.applyComposerRewrite('{{ref1}} Fix the crash.', draft.references, editor), '');
  assert.deepEqual(nodes(), before);
  assert.equal(typeof adapter.applyComposerRewrite('Fix {{ref2}} with {{ref1}} now.', draft.references, editor), 'string');
  assert.deepEqual(nodes(), [slash, text(' Fix '), file, text(' with now.')]);

  // A repeated token becomes its label, so one reference never turns into two.
  draft = read(text('fix '), file);
  adapter.applyComposerRewrite('Fix {{ref1}}. Only {{ref1}}.', draft.references, editor);
  assert.deepEqual(nodes(), [text('Fix '), file, text('. Only '), text('@app one.js (file)'), text('.')]);

  // A typed command is protected too, a literal token in the draft does not collide, and plain drafts carry nothing.
  draft = read(text('/plan add login'));
  assert.equal(draft.text, '{{ref1}} add login');
  assert.equal(adapter.applyComposerRewrite('Add a login page.', draft.references, editor), '/plan Add a login page.');
  assert.equal(read(text('render {{ref1}} in '), file).text, 'render {{ref1}} in {{refx1}}');
  assert.equal(read(text('look in /usr/bin')).references.length, 0);
  assert.equal(read(text('/usr/bin/node crashes')).references.length, 0);
  adapter.dispose();
});

test('composer drafts keep list items on separate lines with their markers', () => {
  const item = value => ({ type: 'listitem', children: [{ type: 'text', text: value }] });
  const json = { root: { type: 'root', children: [
    { type: 'paragraph', children: [{ type: 'text', text: 'Fix:' }] },
    { type: 'list', listType: 'bullet', children: [item('login'), item('logout')] },
    { type: 'list', listType: 'number', start: 1, children: [item('build'), item('test')] }
  ] } };
  const editor = { getEditorState: () => ({ toJSON: () => json }), setEditorState() {} };
  const context = vm.createContext({ location: { pathname: '/' }, document: { querySelector: () => null, querySelectorAll: () => [] }, setTimeout, clearTimeout });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  assert.equal(context.__agyNativeAdapter.readComposerDraft(editor).text, 'Fix:\n- login\n- logout\n1. build\n2. test');
  context.__agyNativeAdapter.dispose();
});

test('Issue #872: a companion mod wrapping sidebarItems between syncs does not make the two wrappers call each other forever', () => {
  const nativeFlat = args => args.groups.flatMap(g => [
    { type: 'header', id: `header-${g.id}`, groupId: g.id },
    ...g.items.map(it => ({ type: 'row', id: it.cascadeId, isIndented: true, groupId: g.id }))
  ]);
  const args = { groupBy: 'project', onlyShowFirstFewConvos: {}, groups: [
    { id: 'p1', items: [{ cascadeId: 'c1' }, { cascadeId: 'c2' }, { cascadeId: 'c3' }] },
    { id: 'remote', items: [{ cascadeId: 'r1' }] }
  ] };
  for (const scoped of [true, false]) {
    const hooks = { s0d: nativeFlat };
    const context = vm.createContext({
      document: { querySelector: () => null },
      __agyNativeBindings: { names: { sidebarItems: 's0d' } },
      ...(scoped ? { __agyScopeHooks: hooks, __agyScopeOriginals: { s0d: nativeFlat } } : { s0d: nativeFlat })
    });
    const host = scoped ? hooks : context;
    vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
    const adapter = context.__agyNativeAdapter;
    let modPrev;
    const syncMod = () => {
      if (host.s0d.__modWrapper) return;
      modPrev = host.s0d;
      const wrapped = a => modPrev({ ...a, groups: a.groups.filter(g => g.id !== 'remote') });
      wrapped.__modWrapper = true;
      host.s0d = wrapped;
    };

    adapter.setEnabled(true);
    adapter.setSidebarProjectLimit(2);
    for (let i = 0; i < 3; i++) {
      syncMod();
      adapter.setSidebarProjectLimit(2);
      const items = host.s0d(args);
      assert.deepEqual(Array.from(items.filter(x => x.type === 'row'), x => x.id), ['c1', 'c2']);
      assert.equal(items.at(-1).label, 'See all (3)');
    }
    adapter.dispose();
    assert.ok(Array.isArray(host.s0d(args)));
  }
});
