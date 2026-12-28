import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,utimesSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {classifyRetryReason,isStreamStallError,parseUpdateFocus,parseUpdateSteps,readProgress,resolveTurnExecution} from '../lib/progress.mjs';

test('native execution outranks request errors and intermediate text, with conversation and turn guards',()=>{
  const turn={stepIndexStart:10,status:'error',completedAtMs:2000},execution={conversationId:'current',turnStartStepIndex:10,status:2,terminationReason:1};
  for(const status of [2,4]){
    const resolved=resolveTurnExecution(turn,{...execution,status},'current');
    assert.equal(resolved.status,'running');assert.equal(resolved.completedAtMs,null);
  }
  assert.equal(resolveTurnExecution({...turn,status:'complete'},execution,'current').status,'running');
  assert.equal(resolveTurnExecution(turn,{...execution,status:3},'current').status,'canceling');
  assert.equal(resolveTurnExecution(turn,{...execution,status:1,terminationReason:1},'current').status,'error');
  assert.equal(resolveTurnExecution(turn,{...execution,status:1,terminationReason:2},'current').status,'stopped');
  assert.equal(resolveTurnExecution(turn,{...execution,status:1,terminationReason:4},'current').status,'complete');
  assert.equal(resolveTurnExecution(turn,{...execution,conversationId:'other'},'current'),turn);
  assert.equal(resolveTurnExecution(turn,{...execution,turnStartStepIndex:0},'current'),turn);
  assert.equal(resolveTurnExecution(turn,{...execution,status:0},'current'),turn);
  assert.equal(resolveTurnExecution(turn,null,'current'),turn);assert.equal(turn.status,'error');
});

test('progress isolates the current turn and does not call untimed tools running or completed',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-progress-'));
  try{
    const latest={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[
      {id:'finished',itemLabel:'Read file',startedAtIso:new Date(1000).toISOString(),completedAtIso:new Date(2000).toISOString(),durationMs:1000},
      {id:'active',itemLabel:'Run build',startedAtIso:new Date(3000).toISOString(),completedAtIso:null},
      {id:'unknown',itemLabel:'Untimed',startedAtIso:null,completedAtIso:null}
    ]};
    const steps=[{step_index:2,tool_calls:[{name:'task_boundary',args:{TaskName:'Previous task',TaskStatus:'Previous step'}}]}];
    const p=readProgress(dir,'test',[latest],steps,6000);
    assert.equal(p.title,'');assert.equal(p.current,'Run build');assert.equal(p.elapsedMs,5000);
    assert.deepEqual(p.recentActivity.map(a=>a.status),['complete','running','recorded']);
    const complete=readProgress(dir,'test',[{...latest,status:'complete',completedAtMs:4500}],steps,9000);
    assert.equal(complete.elapsedMs,3500);assert.equal(complete.current,'');
    assert.deepEqual(complete.recentActivity.map(a=>a.status),['complete','recorded','recorded']);
    assert.equal(readProgress(dir,'test',[],steps).elapsedMs,null);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('progress reports detailed live phase for retrying, tool execution, thinking, and streaming',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-progress-phase-'));
  try{
    assert.equal(classifyRetryReason('Post "https://...": unexpected EOF').code,'eof');
    assert.equal(classifyRetryReason('HTTP 503 Service Unavailable').code,'unavailable');
    assert.equal(classifyRetryReason('429 RESOURCE_EXHAUSTED').code,'rate-limit');
    assert.equal(classifyRetryReason('This service is not available in your region').code,'region');

    // 1. Retrying via generation retryErrors while turn is still running
    const retryingTurn={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[]};
    const retryingDb={
      generations:[{stepIndices:[11],retries:2,retryErrors:['Post "https://daily-cloudcode-pa.googleapis.com": unexpected EOF'],error:''}],
      times:new Map([[10,{createdMs:1000}],[11,{createdMs:5000}]])
    };
    const pRetry=readProgress(dir,'test',[retryingTurn],[{step_index:10,type:'USER_INPUT'},{step_index:11,type:'ERROR_MESSAGE',content:'Post "https://...": unexpected EOF'}],12000,retryingDb);
    assert.equal(pRetry.phase,'retrying');
    assert.equal(pRetry.retryCount,2);
    assert.equal(pRetry.retrySummary.code,'eof');
    assert.equal(pRetry.phaseElapsedMs,7000);

    // 2. Waiting for model / thinking after tool completes
    const thinkingTurn={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[{id:'t1',itemLabel:'Read file',startedAtIso:new Date(2000).toISOString(),completedAtIso:new Date(4000).toISOString(),durationMs:2000}]};
    const pThink=readProgress(dir,'test',[thinkingTurn],[{step_index:10,type:'USER_INPUT'},{step_index:11,type:'GENERIC'}],14000,{generations:[],times:new Map([[11,{completedMs:4000}]])});
    assert.equal(pThink.phase,'thinking');
    assert.equal(pThink.phaseElapsedMs,10000);

    // 3. Active tool takes priority
    const toolTurn={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[{id:'t2',itemLabel:'Run tests',startedAtIso:new Date(5000).toISOString(),completedAtIso:null}]};
    const pTool=readProgress(dir,'test',[toolTurn],[{step_index:10,type:'USER_INPUT'}],9000,{generations:[],times:new Map()});
    assert.equal(pTool.phase,'tool');
    assert.equal(pTool.phaseDetail,'Run tests');
    assert.equal(pTool.phaseElapsedMs,4000);

    // 4. Streaming planner response (viewableMs set, finishedMs not set)
    const pStream=readProgress(dir,'test',[retryingTurn],[{step_index:10,type:'USER_INPUT'},{step_index:11,type:'PLANNER_RESPONSE',content:'partial'}],9000,{generations:[],times:new Map([[11,{createdMs:2000,viewableMs:6000}]])});
    assert.equal(pStream.phase,'streaming');
    assert.equal(pStream.phaseElapsedMs,3000);

    // 5. Live execution state overrides stale disk fallback (streaming, thinking, waiting approval, live tool, live retry)
    const baseExec={conversationId:'test',turnStartStepIndex:10,status:2};
    const diskOnlyUser=[{step_index:10,type:'USER_INPUT'}];
    const pLiveStream=readProgress(dir,'test',[retryingTurn],diskOnlyUser,9000,null,{...baseExec,live:{waiting:false,lastCase:'plannerResponse',lastStatus:2,hasThinking:true,hasResponse:true,toolCallCount:0,toolName:''}});
    assert.equal(pLiveStream.phase,'streaming');

    const pLiveThink=readProgress(dir,'test',[retryingTurn],diskOnlyUser,9000,null,{...baseExec,live:{waiting:false,lastCase:'plannerResponse',lastStatus:2,hasThinking:true,hasResponse:false,toolCallCount:0,toolName:''}});
    assert.equal(pLiveThink.phase,'thinking');
    assert.equal(pLiveThink.phaseDetail,'thinking');

    const pLiveWait=readProgress(dir,'test',[retryingTurn],diskOnlyUser,9000,null,{...baseExec,live:{waiting:true,lastCase:'generic',lastStatus:9,hasThinking:false,hasResponse:false,toolCallCount:0,toolName:'run_command'}});
    assert.equal(pLiveWait.phase,'waiting');
    assert.equal(pLiveWait.phaseDetail,'run_command');

    const pLiveTool=readProgress(dir,'test',[retryingTurn],diskOnlyUser,9000,null,{...baseExec,live:{waiting:false,lastCase:'generic',lastStatus:2,hasThinking:false,hasResponse:false,toolCallCount:0,toolName:'run_command'}});
    assert.equal(pLiveTool.phase,'tool');
    assert.equal(pLiveTool.phaseDetail,'run_command');

    const pLiveRetry=readProgress(dir,'test',[retryingTurn],diskOnlyUser,9000,null,{...baseExec,live:{waiting:false,lastCase:'errorMessage',lastStatus:3,hasThinking:false,hasResponse:false,toolCallCount:0,toolName:'',errorText:'HTTP 503 Service Unavailable'}});
    assert.equal(pLiveRetry.phase,'retrying');
    assert.equal(pLiveRetry.retrySummary.code,'unavailable');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('resolveTurnExecution accepts SYSTEM_MESSAGE wakeups and keeps yielded turns running for active subagents or background tasks',()=>{
  const turn={stepIndexStart:10,status:'complete',completedAtMs:5000};
  const diskSteps=[{step_index:10,type:'USER_INPUT'},{step_index:42,type:'SYSTEM_MESSAGE'}];

  // Reactive SYSTEM_MESSAGE wakeup verified via client metadata (even before disk flush)
  const wokenByClient=resolveTurnExecution(turn,{conversationId:'c1',turnStartStepIndex:42,userTurnStartStepIndex:10,isSystemTurn:true,status:2,terminationReason:4},'c1');
  assert.equal(wokenByClient.status,'running');
  assert.equal(wokenByClient.completedAtMs,null);

  // Reactive SYSTEM_MESSAGE wakeup verified via disk steps (even if slice scrolled past turn start)
  const wokenByDisk=resolveTurnExecution(turn,{conversationId:'c1',turnStartStepIndex:42,status:2,terminationReason:4},'c1',diskSteps);
  assert.equal(wokenByDisk.status,'running');
  assert.equal(wokenByDisk.completedAtMs,null);

  // Older native turnStartStepIndex and unflushed newer USER_INPUT turns are still rejected
  assert.equal(resolveTurnExecution(turn,{conversationId:'c1',turnStartStepIndex:9,status:2,terminationReason:4},'c1',diskSteps),turn);
  assert.equal(resolveTurnExecution(turn,{conversationId:'c1',turnStartStepIndex:99,status:2,terminationReason:4},'c1',diskSteps),turn);
  assert.equal(resolveTurnExecution(turn,{conversationId:'c1',turnStartStepIndex:102,userTurnStartStepIndex:99,isSystemTurn:true,status:2,terminationReason:4},'c1',diskSteps),turn);

  // Main turn yielded (status=1, terminationReason=4) while a child subagent is running
  const yieldedSubagent=resolveTurnExecution(turn,{
    conversationId:'c1',turnStartStepIndex:42,isSystemTurn:true,status:1,terminationReason:4,
    notFullyIdle:true,activeSubagents:[{title:'UI Verification',status:'running'}]
  },'c1',diskSteps);
  assert.equal(yieldedSubagent.status,'running');
  assert.equal(yieldedSubagent.completedAtMs,null);

  // Main turn yielded while a non-daemon background task keeps notFullyIdle=true
  const yieldedBackground=resolveTurnExecution(turn,{
    conversationId:'c1',turnStartStepIndex:10,status:1,terminationReason:4,
    notFullyIdle:true
  },'c1');
  assert.equal(yieldedBackground.status,'running');
  assert.equal(yieldedBackground.completedAtMs,null);

  // Daemon-only background task (notFullyIdle=false, no active subagents) still resolves complete
  const daemonOnly=resolveTurnExecution({...turn,status:'running',completedAtMs:null},{
    conversationId:'c1',turnStartStepIndex:10,status:1,terminationReason:4,
    notFullyIdle:false
  },'c1');
  assert.equal(daemonOnly.status,'complete');

  // Explicit user stop and fatal error still take precedence over active children
  assert.equal(resolveTurnExecution(turn,{
    conversationId:'c1',turnStartStepIndex:42,isSystemTurn:true,status:1,terminationReason:2,
    notFullyIdle:true,activeSubagents:[{title:'UI Verification',status:'running'}]
  },'c1',diskSteps).status,'stopped');
  assert.equal(resolveTurnExecution(turn,{
    conversationId:'c1',turnStartStepIndex:42,isSystemTurn:true,status:1,terminationReason:1,
    notFullyIdle:true,activeSubagents:[{title:'UI Verification',status:'running'}]
  },'c1',diskSteps).status,'error');
});

test('readProgress reports subagent, background, and woken live phases accurately',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-progress-subagent-'));
  try{
    const runningTurn={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[]};
    const steps=[{step_index:10,type:'USER_INPUT'},{step_index:42,type:'SYSTEM_MESSAGE'}];

    const pSingle=readProgress(dir,'c1',[runningTurn],steps,9000,null,{
      conversationId:'c1',turnStartStepIndex:42,status:1,terminationReason:4,
      notFullyIdle:true,activeSubagents:[{title:'UI Verification',status:'running'}]
    });
    assert.equal(pSingle.phase,'subagent');
    assert.equal(pSingle.activeSubagentCount,1);
    assert.equal(pSingle.phaseDetail,'UI Verification');

    const pMulti=readProgress(dir,'c1',[runningTurn],steps,9000,null,{
      conversationId:'c1',turnStartStepIndex:42,status:1,terminationReason:4,
      notFullyIdle:true,activeSubagents:[{title:'Agent A',status:'running'},{title:'Agent B',status:'running'}]
    });
    assert.equal(pMulti.phase,'subagent');
    assert.equal(pMulti.activeSubagentCount,2);
    assert.equal(pMulti.phaseDetail,'2');

    const pBg=readProgress(dir,'c1',[runningTurn],steps,9000,null,{
      conversationId:'c1',turnStartStepIndex:42,status:1,terminationReason:4,
      notFullyIdle:true
    });
    assert.equal(pBg.phase,'background');
    assert.equal(pBg.activeSubagentCount,0);

    const pWokenLive=readProgress(dir,'c1',[runningTurn],steps,9000,null,{
      conversationId:'c1',turnStartStepIndex:42,status:2,terminationReason:4,
      live:{waiting:false,lastCase:'plannerResponse',lastStatus:2,hasThinking:true,hasResponse:true,toolCallCount:0,toolName:''}
    });
    assert.equal(pWokenLive.phase,'streaming');
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Issue #139: parseUpdateSteps parses JSON-string and Array payloads, maps all 5 statuses, coexists with task.md by timestamp, and carries over unfinished plans across turns',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-progress-update-steps-'));
  try{
    // 1. JSON-encoded string steps + all 5 statuses + unknown status fallback + empty title filter + malformed JSON ignored
    const jsonSteps=[
      {
        step_index:5,
        type:'PLANNER_RESPONSE',
        created_at:new Date(2000).toISOString(),
        tool_calls:[{
          name:'update_steps',
          args:{
            steps:JSON.stringify([
              {title:'Inspect codebase',status:'done'},
              {title:'Edit backend files',status:'in_progress'},
              {title:'Run verification',status:'pending'},
              {title:'Optional cleanup',status:'skipped'},
              {title:'Broken check',status:'failed'},
              {title:'Unknown state',status:'mystery'},
              {title:'   ',status:'done'}
            ])
          }
        }]
      },
      {
        step_index:6,
        type:'PLANNER_RESPONSE',
        created_at:new Date(2500).toISOString(),
        tool_calls:[{
          name:'update_steps',
          args:{steps:'{not-valid-json'}
        }]
      }
    ];
    const db={times:new Map([[5,{createdMs:1900,completedMs:2100}]])};
    const parsedStr=parseUpdateSteps(jsonSteps,db);
    assert.equal(parsedStr.updatedAtMs,2100);
    assert.deepEqual(parsedStr.tasks,[
      {title:'Inspect codebase',status:'complete'},
      {title:'Edit backend files',status:'running'},
      {title:'Run verification',status:'pending'},
      {title:'Optional cleanup',status:'skipped'},
      {title:'Broken check',status:'failed'},
      {title:'Unknown state',status:'pending'}
    ]);

    // 2. Direct Array steps (latest call replaces previous list) and created_at fallback when DB times absent
    const arraySteps=[
      ...jsonSteps,
      {
        step_index:12,
        type:'PLANNER_RESPONSE',
        created_at:new Date(5000).toISOString(),
        tool_calls:[{
          name:'default_api:update_steps',
          args:{
            steps:[
              {title:'Step one',status:'done'},
              {title:'Step two',status:'in_progress'}
            ]
          }
        }]
      }
    ];
    const turn2={stepIndexStart:10,status:'running',startedAtMs:4000,toolCalls:[]};
    const pArray=readProgress(dir,'conv-steps',[turn2],arraySteps,6000);
    assert.equal(pArray.source,'update_steps');
    assert.equal(pArray.updatedAtMs,5000);
    assert.equal(pArray.completed,1);
    assert.equal(pArray.total,2);
    assert.equal(pArray.percent,50);
    assert.equal(pArray.stale,false);
    assert.deepEqual(pArray.tasks,[
      {title:'Step one',status:'complete'},
      {title:'Step two',status:'running'}
    ]);

    // 3. Precedence vs task.md: newer update_steps beats older task.md; newer task.md beats older update_steps
    const brainDir=join(dir,'brain','conv-coexist');
    mkdirSync(brainDir,{recursive:true});
    const taskMdPath=join(brainDir,'task.md');
    writeFileSync(taskMdPath,'- [x] Legacy task\n- [ ] Legacy todo\n','utf8');
    utimesSync(taskMdPath,new Date(3000),new Date(3000));

    const pNewerSteps=readProgress(dir,'conv-coexist',[turn2],arraySteps,6000);
    assert.equal(pNewerSteps.source,'update_steps');
    assert.equal(pNewerSteps.tasks[0].title,'Step one');

    utimesSync(taskMdPath,new Date(9000),new Date(9000));
    const pNewerMd=readProgress(dir,'conv-coexist',[turn2],arraySteps,10000);
    assert.equal(pNewerMd.source,'task.md');
    assert.equal(pNewerMd.tasks[0].title,'Legacy task');

    // 4. Carry-over semantics across follow-up turns:
    // 4a. Previous-turn update_steps still has running/pending items -> stale: false (stays visible!)
    const turn3={stepIndexStart:20,status:'running',startedAtMs:8000,toolCalls:[]};
    const pCarryOver=readProgress(dir,'conv-carry',[turn3],arraySteps,9000);
    assert.equal(pCarryOver.source,'update_steps');
    assert.equal(pCarryOver.stale,false);
    assert.equal(pCarryOver.total,2);

    // Issue #864: an unfinished plan is left over once the next turn has ended or another turn has started.
    const ended={stepIndexStart:20,status:'complete',startedAtMs:8000,completedAtMs:8500,toolCalls:[]};
    assert.equal(readProgress(dir,'conv-carry',[ended],arraySteps,9000).stale,true);
    assert.equal(readProgress(dir,'conv-carry',[{...ended,stepIndexStart:18,startedAtMs:7000,completedAtMs:7500},turn3],arraySteps,9000).stale,true);

    // 4b. Previous-turn update_steps where all items are done/skipped -> stale: true (hides cleanly on new turn)
    const doneSteps=[{
      step_index:15,
      type:'PLANNER_RESPONSE',
      created_at:new Date(6000).toISOString(),
      tool_calls:[{
        name:'update_steps',
        args:{
          steps:[
            {title:'Finished work',status:'done'},
            {title:'Skipped extra',status:'skipped'}
          ]
        }
      }]
    }];
    const pPriorDone=readProgress(dir,'conv-done',[turn3],doneSteps,9000);
    assert.equal(pPriorDone.source,'update_steps');
    assert.equal(pPriorDone.stale,true);

    // 4c. Same completed plan inside the CURRENT turn stays stale: false
    const pCurrentDone=readProgress(dir,'conv-done',[{stepIndexStart:14,status:'complete',startedAtMs:5500,completedAtMs:6500,toolCalls:[]}],doneSteps,9000);
    assert.equal(pCurrentDone.source,'update_steps');
    assert.equal(pCurrentDone.stale,false);
  }finally{rmSync(dir,{recursive:true,force:true});}
});


test('Issue #297: isStreamStallError, classifyRetryReason, and readProgress track stream stall errors and silent duration strictly read-only', () => {
  assert.equal(isStreamStallError('stream reading error: stream idle timeout (10m0s): context deadline exceeded'), true);
  assert.equal(isStreamStallError('stream reading error: unexpected EOF'), true);
  assert.equal(isStreamStallError('API error (attempt 3): stream idle timeout (10m0s)'), true);
  assert.equal(isStreamStallError('request timed out after 30s'), false);
  assert.equal(isStreamStallError('connection reset by peer'), false);

  assert.equal(classifyRetryReason('stream reading error: stream idle timeout (10m0s): context deadline exceeded').code, 'stream-stall');
  assert.equal(classifyRetryReason('stream reading error: unexpected EOF').code, 'stream-stall');
  assert.equal(classifyRetryReason('context deadline exceeded').code, 'timeout');
  assert.equal(classifyRetryReason('connection reset by peer').code, 'eof');

  const dir = mkdtempSync(join(tmpdir(), 'agy-progress-297-'));
  try {
    const turn = { stepIndexStart: 1, status: 'running', startedAtMs: 100_000, toolCalls: [] };
    const steps = [{ step_index: 1, type: 'USER_INPUT', created_at: new Date(100_000).toISOString() }];
    // Active streaming with observed live.lastActivityAtMs -> computes silentSinceMs / silentMs
    const pStreaming = readProgress(dir, 'conv-297', [turn], steps, 220_000, null, {
      conversationId: 'conv-297',
      status: 2,
      turnStartStepIndex: 1,
      live: { lastCase: 'plannerResponse', lastStatus: 2, hasResponse: true, hasThinking: false, toolCallCount: 0, lastActivityAtMs: 120_000 }
    });
    assert.equal(pStreaming.phase, 'streaming');
    assert.equal(pStreaming.silentSinceMs, 120_000);
    assert.equal(pStreaming.silentMs, 100_000);

    // Active tool execution must NOT expose stream silence
    const pTool = readProgress(dir, 'conv-297', [turn], steps, 220_000, null, {
      conversationId: 'conv-297',
      status: 2,
      turnStartStepIndex: 1,
      live: { lastCase: 'runCommand', lastStatus: 2, toolName: 'run_command', toolCallCount: 1, lastActivityAtMs: 120_000 }
    });
    assert.equal(pTool.phase, 'tool');
    assert.equal(pTool.silentSinceMs, null);
    assert.equal(pTool.silentMs, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #389: resolveTurnExecution clears stale disk running/canceling turns on cold restart idle state without flickering new turns', () => {
  const runningTurn = { stepIndexStart: 10, status: 'running', completedAtMs: null };
  const cancelingTurn = { stepIndexStart: 10, status: 'canceling', completedAtMs: null };
  const errorTurn = { stepIndexStart: 10, status: 'error', completedAtMs: 2000 };

  // Cold restart: Antigravity reports IDLE (1) or UNSPECIFIED (0) with turnStartStepIndex=null
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null }, 'c1').status, 'stopped');
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 0, turnStartStepIndex: null }, 'c1').status, 'stopped');
  assert.equal(resolveTurnExecution(cancelingTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null }, 'c1').status, 'stopped');
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 0, turnStartStepIndex: 10 }, 'c1').status, 'stopped');

  // Virtualized slice reload where native turnStartStepIndex is ahead of the disk turn and conversation is IDLE
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: 42 }, 'c1').status, 'stopped');

  // Must NOT downgrade terminal turns, active subagents/background tasks, waiting approvals, or lagging older native turnStartStepIndex
  assert.equal(resolveTurnExecution(errorTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null }, 'c1'), errorTurn);
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null, notFullyIdle: true }, 'c1'), runningTurn);
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null, activeSubagents: [{ title: 'Worker', status: 'running' }] }, 'c1'), runningTurn);
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: null, live: { waiting: true } }, 'c1'), runningTurn);
  assert.equal(resolveTurnExecution(runningTurn, { conversationId: 'c1', status: 1, turnStartStepIndex: 0 }, 'c1'), runningTurn);
});

test('parseUpdateFocus and readProgress handle update_focus, parallel running tools, and active planner tool calls',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-progress-focus-'));
  try{
    const steps=[
      {step_index:2,type:'PLANNER_RESPONSE',tool_calls:[{name:'update_focus',args:{focus:'"Old turn focus"'}}]},
      {step_index:10,type:'USER_INPUT'},
      {step_index:11,type:'PLANNER_RESPONSE',tool_calls:[{name:'update_focus',args:{focus:'"Inspecting auth flow"'}}]},
      {step_index:13,type:'PLANNER_RESPONSE',tool_calls:[{name:'default_api:update_focus',args:{focus:'Running verification suite'}}]}
    ];
    assert.equal(parseUpdateFocus(steps,10),'Running verification suite');
    assert.equal(parseUpdateFocus(steps.slice(0,2),10),'');

    const turn={
      stepIndexStart:10,status:'running',startedAtMs:1000,
      toolCalls:[
        {id:'c0',toolName:'update_focus',itemLabel:'update_focus',startedAtIso:new Date(2000).toISOString(),completedAtIso:null},
        {id:'c1',toolName:'read_file',itemLabel:'Read file A',startedAtIso:new Date(2250).toISOString(),completedAtIso:null},
        {id:'c2',callId:'command-a',toolName:'run_command',itemLabel:'Run unit tests',startedAtIso:new Date(2500).toISOString(),completedAtIso:null},
        {id:'c3',callId:'command-b',toolName:'run_command',itemLabel:'Run lint',startedAtIso:new Date(3000).toISOString(),completedAtIso:null}
      ]
    };

    // 1. Parallel tool still running (activeToolName) overrides a finished trailing step (lastStatus=3)
    const exec = {
      conversationId:'c-focus',turnStartStepIndex:10,status:2,
      live:{waiting:false,lastCase:'generic',lastStatus:3,hasThinking:false,hasResponse:false,toolCallCount:0,toolName:'run_command',activeToolName:'run_command',activeToolCallId:'command-b'}
    };
    const pParallel=readProgress(dir,'c-focus',[turn],steps,6000,null,exec);
    assert.equal(pParallel.phase,'tool');
    assert.equal(pParallel.phaseDetail,'Run lint');
    assert.equal(pParallel.phaseStartedAtMs,3000);
    assert.equal(pParallel.phaseElapsedMs,3000);
    assert.equal(pParallel.focus,'Running verification suite');

    const older=readProgress(dir,'c-focus',[turn],steps,6000,null,{...exec,live:{...exec.live,activeToolCallId:'command-a'}});
    assert.equal(older.phaseDetail,'Run unit tests');
    assert.equal(older.phaseStartedAtMs,2500);

    const wideTurn = { ...turn, toolCalls: [...turn.toolCalls, ...Array.from({ length: 4 }, (_, i) => ({
      id: 'done-' + i, itemLabel: 'quick-' + i, completedAtIso: new Date(4000).toISOString()
    }))] };
    const wide = id => readProgress(dir, 'c-focus', [wideTurn], steps, 6000, null,
      { ...exec, live: { ...exec.live, activeToolCallId: id } });
    assert.equal(wide('command-a').phaseStartedAtMs, 2500);
    assert.equal(wide('command-a').recentActivity[0].label, 'Run unit tests');
    assert.equal(wide('command-b').phaseStartedAtMs, 3000);
    assert.equal(wide('command-c').phaseStartedAtMs, null);
    assert.equal(wide('').phaseStartedAtMs, null);

    const unseen=readProgress(dir,'c-focus',[turn],steps,6000,null,{...exec,live:{...exec.live,activeToolCallId:'command-c'}});
    assert.equal(unseen.phaseDetail,'run_command');
    assert.equal(unseen.phaseStartedAtMs,null);

    const disk=readProgress(dir,'c-focus',[turn],steps,6000,null);
    assert.equal(disk.phaseDetail,'Run lint');
    assert.equal(disk.phaseStartedAtMs,3000);

    // 2. Active plannerResponse dispatching tool calls reports tool phase instead of waiting-model
    const idleToolsTurn={stepIndexStart:10,status:'running',startedAtMs:1000,toolCalls:[]};
    const pDispatch=readProgress(dir,'c-focus',[idleToolsTurn],steps,6000,null,{
      conversationId:'c-focus',turnStartStepIndex:10,status:2,
      live:{waiting:false,lastCase:'plannerResponse',lastStatus:2,hasThinking:true,hasResponse:true,toolCallCount:2,toolName:'read_file'}
    });
    assert.equal(pDispatch.phase,'tool');
    assert.equal(pDispatch.phaseDetail,'read_file');

    // 3. PlannerResponse with toolCalls and no toolName falls back to streaming/thinking rather than waiting-model
    const pDispatchStream=readProgress(dir,'c-focus',[idleToolsTurn],steps,6000,null,{
      conversationId:'c-focus',turnStartStepIndex:10,status:2,
      live:{waiting:false,lastCase:'plannerResponse',lastStatus:2,hasThinking:true,hasResponse:true,toolCallCount:1,toolName:''}
    });
    assert.equal(pDispatchStream.phase,'streaming');
  }finally{rmSync(dir,{recursive:true,force:true});}
});
