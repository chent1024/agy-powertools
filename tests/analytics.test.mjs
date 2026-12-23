import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';
import { parseChecklist } from '../lib/progress.mjs';
import { createPricingStore, estimateCost, parseOfficialPricing, parsePartnerPricing, resolveRate } from '../lib/pricing.mjs';
import { createQuotaTracker } from '../lib/quota.mjs';
import { evictAnalyticsIdleCaches, flushPendingAnalyticsWrites, forEachQuotaRequest, hasExplicitQuotaEmail, requestEvents, resolveUsageDataDirs, usageDashboard } from '../lib/analytics.mjs';
import { classifyCheckpoint, readDatabase } from '../lib/database.mjs';
import { annotateCacheAnomalies, robustPeakTps, summarizeRequests } from '../lib/dashboard.mjs';
import { conversationStateFilesStamp, startNativeIntegration } from '../lib/native-host.mjs';
import { buildPeerSnapshot, writePeerSnapshot } from '../lib/usage-sync.mjs';
test('buffered provider responses use whole-request timing while genuine streamed responses exclude TTFT',()=>{
 const events=requestEvents({generations:[
  {requestId:'same-id',stepIndices:[8],modelName:'model',inputTokens:100,cacheReadTokens:0,outputTokens:1000,thinkingTokens:800,responseTokens:200,ttftMs:9990,streamingMs:10},
  {requestId:'streamed-id',stepIndices:[9],modelName:'model',inputTokens:100,cacheReadTokens:0,outputTokens:1324,thinkingTokens:751,responseTokens:573,ttftMs:117690,streamingMs:9248},
  {requestId:'buffered-tail-id',stepIndices:[10],modelName:'Gemini 4 Neon (High)',inputTokens:1000,cacheReadTokens:0,outputTokens:1707,thinkingTokens:1200,responseTokens:507,ttftMs:17627,streamingMs:865},
  {requestId:'short-low-tok',stepIndices:[11],modelName:'Gemini 4 Neon (High)',inputTokens:100,cacheReadTokens:0,outputTokens:400,thinkingTokens:200,responseTokens:200,ttftMs:25000,streamingMs:1000},
  {requestId:'fast-high-ratio',stepIndices:[12],modelName:'Gemini 4 Flash',inputTokens:100,cacheReadTokens:0,outputTokens:600,thinkingTokens:100,responseTokens:500,ttftMs:5000,streamingMs:1000}
 ],times:new Map([[8,{createdMs:1000}],[9,{createdMs:2000}],[10,{createdMs:3000}],[11,{createdMs:4000}],[12,{createdMs:5000}]])},'source');
 assert.equal(events[0].tps,100);assert.equal(events[0].wholeTps,100);assert.equal(events[0].tpsMode,'whole');assert.equal(events[0].durationMs,10000);assert.equal(events[0].tpsDurationMs,10000);assert.equal(events[0].timestampMs,1000);assert.equal(events[0].id,'same-id');
 assert.equal(events[1].tps,143.2);assert.equal(events[1].wholeTps,10.4);assert.equal(events[1].tpsMode,'stream');assert.equal(events[1].durationMs,126938);assert.equal(events[1].tpsDurationMs,9248);
 assert.equal(events[2].tps,92.3);assert.equal(events[2].wholeTps,92.3);assert.equal(events[2].tpsMode,'whole');assert.equal(events[2].durationMs,18492);assert.equal(events[2].tpsDurationMs,18492);
 assert.equal(events[3].tps,400);assert.equal(events[3].tpsMode,'stream');assert.equal(events[3].tpsDurationMs,1000);
 assert.equal(events[4].tps,600);assert.equal(events[4].tpsMode,'stream');assert.equal(events[4].tpsDurationMs,1000);
});
test('progress counts leaf tasks without counting headings twice',()=>{
 const tasks=parseChecklist('- [ ] Parent\n  - [x] First\n  - [/] Active\n- [ ] Later');
 assert.deepEqual(tasks,[{title:'First',status:'complete'},{title:'Active',status:'running'},{title:'Later',status:'pending'}]);
 assert.deepEqual(parseChecklist('No plan recorded'),[]);
});
test('official price parsing selects standard rates and applies dated prices without pricing unknown models',()=>{
 const rates=parseOfficialPricing('## Gemini 4 Argon {% id="gemini-argon" %}\n{% tab title="Standard" %}\n* Input price\n* Not available\n* $2.00 through November 30, 2026.\n$4.00 starting December 1, 2026.\n---\n* Output price (including thinking tokens)\n* Not available\n* $10.00\n$20.00 starting December 1, 2026.\n---\n* Context caching price\n* Not available\n* $0.10\n$0.20 starting December 1, 2026.\n---\n{% /tab %}\n{% tab title="Batch" %}\n* Input price\n* $1.00');
 assert.equal(rates.length,1);const request={model:'Gemini 4 Argon (High)',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:Date.parse('2026-11-11')};
 assert.equal(estimateCost(request,rates),12.1);assert.equal(estimateCost({...request,timestampMs:Date.parse('2026-12-02')},rates),24.2);
 assert.equal(estimateCost({...request,model:'unpriced-model'},rates),null);
 const dir=mkdtempSync(join(tmpdir(),'agy-price-'));try{
  const store=createPricingStore(dir),neon=store.get().rates.find(r=>r.model==='gemini-neon');
  assert.deepEqual({input:neon.input,output:neon.output,cache:neon.cache},{input:3,output:15,cache:.15});
  assert.equal(estimateCost({model:'Gemini 4 Neon (XHigh)',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:Date.parse('2026-11-19')},store.get().rates),18.15);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('quota estimates require quota consumption and local priced requests in the same reset window',()=>{
 const dir=mkdtempSync(join(tmpdir(),'agy-quota-'));try{
 const tracker=createQuotaTracker(dir),rates=[{model:'gemini-argon',input:2,cache:.1,output:10}];
 const groups=fraction=>[{buckets:[{bucketId:'gemini-5h',remainingFraction:fraction,resetTimeMs:100000}]}];
 assert.equal(tracker.observe(groups(1),[],rates,1000).estimates[0].estimateUsd,null);
 const requests=[2000,3000,4000].map(timestampMs=>({model:'Gemini 4 Argon',timestampMs,inputTokens:10000,cacheReadTokens:0,outputTokens:0}));
 const result=tracker.observe(groups(.98),requests,rates,5000).estimates[0];assert.ok(Math.abs(result.estimateUsd-3)<1e-9);assert.equal(result.confidence,'low');assert.ok(Math.abs(result.estimateTokens-1500000)<1e-6);assert.ok(Math.abs(result.remainingTokens-1470000)<1e-6);
 assert.equal(tracker.observe([{buckets:[{bucketId:'gemini-5h',remainingFraction:.97,resetTimeMs:200000}]}],requests,rates,6000).estimates[0].estimateUsd,null);
 for(let i=0;i<120;i++)tracker.observe([{buckets:[{bucketId:'3p-5h',remainingFraction:1,resetTimeMs:300000+i*1000},{bucketId:'3p-weekly',remainingFraction:1,resetTimeMs:900000+i*1000}]}],requests,rates,6000+i*10);
 const moreRequests=[...requests,[6100,6200,6300].map(t=>({model:'Gemini 4 Argon',timestampMs:t,durationMs:1500,inputTokens:10000,cacheReadTokens:0,outputTokens:0}))].flat();
 const kept=tracker.observe([{buckets:[{bucketId:'gemini-5h',remainingFraction:.95,resetTimeMs:200000}]}],moreRequests,rates,8000).estimates[0];
 // 0.97 with 0 local requests triggers incremental calibration: $0.06 / (0.97 - 0.95) = $3.00 (matches line 51 true budget).
 assert.ok(Math.abs(kept.estimateUsd-3)<1e-9);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('quota tracker computes full-cycle 100% quota from resetTimeMs minus window duration without prior samples',()=>{
 const dir=mkdtempSync(join(tmpdir(),'agy-quota-cycle-'));try{
 const tracker=createQuotaTracker(dir),rates=[{model:'gemini-carbon',input:2,cache:.1,output:10}];
 const resetTimeMs=Date.parse('2026-11-18T22:30:00Z');
 const startMs=resetTimeMs-5*3600*1000;
 const requests=[
   {model:'Gemini 4 Carbon (High)',timestampMs:startMs-5000,durationMs:1000,inputTokens:900000,cacheReadTokens:0,outputTokens:0},
   {model:'Gemini 4 Carbon (High)',timestampMs:startMs-500,durationMs:1200,inputTokens:50000,cacheReadTokens:0,outputTokens:0},
   {model:'Gemini 4 Carbon (High)',timestampMs:startMs+3000,durationMs:500,inputTokens:50000,cacheReadTokens:0,outputTokens:0},
   {model:'Gemini 4 Carbon (High)',timestampMs:startMs+6000,durationMs:500,inputTokens:50000,cacheReadTokens:0,outputTokens:0}
 ];
 const est=tracker.observe([{buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:.99,resetTimeMs}]}],requests,rates,startMs+10000).estimates[0];
 assert.ok(Math.abs(est.estimateUsd-30)<1e-9);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('request cache hit rate counts cached tokens within total input, not output',()=>{
 const events=requestEvents({generations:[{stepIndices:[],modelName:'Gemini',inputTokens:25,cacheReadTokens:75,outputTokens:1000},{stepIndices:[],modelName:'Gemini',inputTokens:0,cacheReadTokens:0,outputTokens:0}],times:new Map()},'source');
 assert.equal(events[0].cacheHitPercent,75);assert.equal(events[1].cacheHitPercent,null);
 // Fallback IDs include conversationId to avoid cross-conversation collisions when requestId/executionId/timestampMs are absent
 const evA=requestEvents({generations:[{index:0,executionId:'',stepIndices:[],modelName:'Gemini',error:'503',inputTokens:0,cacheReadTokens:0,outputTokens:0}],times:new Map()},'conv-a');
 const evB=requestEvents({generations:[{index:0,executionId:'',stepIndices:[],modelName:'Gemini',error:'503',inputTokens:0,cacheReadTokens:0,outputTokens:0}],times:new Map()},'conv-b');
 assert.notEqual(evA[0].id,evB[0].id);
});

test('Orchestrator planner and execution requests price by underlying model and count toward Gemini quota',()=>{
 const dir=mkdtempSync(join(tmpdir(),'agy-orch-price-'));try{
  const rates=createPricingStore(dir).get().rates;
  const ts=Date.parse('2026-11-20T05:00:00Z');
  assert.equal(estimateCost({model:'Orchestrator (Neon)',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),18.15);
  assert.equal(estimateCost({model:'Orchestrator (Neon)',role:'execution',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),9.075);
  assert.equal(estimateCost({model:'Gemini 4 Hydrogen (High)',role:'execution',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),9.075);
  assert.equal(estimateCost({model:'Orchestrator (Carbon)',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),12.1);
  assert.equal(estimateCost({model:'Orchestrator (Argon)',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),12.1);
  assert.equal(estimateCost({model:'Orchestrator Gemini 4 Neon Extra High',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),18.15);
  assert.equal(estimateCost({model:'Orchestrator (Claude Opus 5.5)',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),24.2);
  assert.equal(estimateCost({model:'Claude Opus 5.5 (Orchestrator)',role:'planner',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),24.2);
  assert.equal(estimateCost({model:'Claude Sonnet 5.5 (Orchestrator)',role:'execution',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:ts},rates),12.1);

  const tracker=createQuotaTracker(dir);
  const resetTimeMs=ts+4*3600*1000;
  const reqs=[
   {model:'Orchestrator (Neon)',role:'planner',timestampMs:ts-2000,durationMs:500,inputTokens:100000,cacheReadTokens:0,outputTokens:0},
   {model:'Gemini 4 Hydrogen (High)',role:'execution',timestampMs:ts-1500,durationMs:500,inputTokens:200000,cacheReadTokens:0,outputTokens:0},
   {model:'Orchestrator (Neon)',role:'planner',timestampMs:ts-1000,durationMs:500,inputTokens:100000,cacheReadTokens:0,outputTokens:0},
   {model:'Orchestrator (Claude Opus 5.5)',role:'planner',timestampMs:ts-900,durationMs:500,inputTokens:100000,cacheReadTokens:0,outputTokens:0},
   {model:'Claude Opus 5.5 (Orchestrator)',role:'planner',timestampMs:ts-800,durationMs:500,inputTokens:100000,cacheReadTokens:0,outputTokens:0},
   {model:'Claude Sonnet 5.5 (Orchestrator)',role:'execution',timestampMs:ts-700,durationMs:500,inputTokens:200000,cacheReadTokens:0,outputTokens:0}
  ];
  // Gemini: 0.3 + 0.3 + 0.3 = $0.90 across 3% => $30; Claude: 0.4 + 0.4 + 0.4 = $1.20 across 3% => $40
  const res=tracker.observe([
   {buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:.97,resetTimeMs},{bucketId:'claude-5h',window:'5h',remainingFraction:.97,resetTimeMs}]}
  ],reqs,rates,ts).estimates;
  assert.ok(Math.abs(res[0].estimateUsd-30)<1e-9);
  assert.ok(Math.abs(res[1].estimateUsd-40)<1e-9);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('parsePartnerPricing dynamically parses current and future Claude models without bleeding sections',()=>{
  const html=`
    <nav><a href="#opus">Opus 5.5</a><a href="#future">Claude Opus 6</a></nav>
    <h3 id="opus">Opus 5.5</h3>
    <table><tr><td>Input $4.00</td><td>Output $20.00</td><td>Cache Hit $0.20</td><td>5m Cache Write $5.00</td></tr></table>
    <h3>Claude Haiku 5.5</h3>
    <table><tr><td>Input $0.10</td><td>Output $0.50</td><td>Cache Hit $0.01</td><td>5m Cache Write $0.125</td></tr></table>
    <h3>Claude Opus 4.7</h3>
    <table><tr><td>Input $5.00</td><td>Output $25.00</td><td>5m Cache Write $6.25</td></tr></table>
    <h3 id="future">Claude Opus 6</h3>
    <table><tr><td>Input $6.00</td><td>Output $30.00</td><td>Cache Read $0.30</td></tr></table>
  `;
  const rates=parsePartnerPricing(html,'2026-11-21');
  assert.deepEqual(rates.map(r=>r.model),['claude-opus-5-5','claude-haiku-5-5','claude-opus-6']);
  assert.equal(rates[0].input,4);assert.equal(rates[0].output,20);assert.equal(rates[0].cache,0.2);assert.equal(rates[0].cacheWrite,5);
  assert.equal(rates[1].cacheWrite,0.125);
  assert.equal(rates[2].input,6);assert.equal(rates[2].cache,0.3);assert.equal(rates[2].cacheWrite,undefined);
});

test('pricingMode standard uses official post-promo list prices while promo respects introductory dates and isolates quota checkpoints',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-pricing-mode-'));
  try{
    const rates=createPricingStore(dir).get().rates;
    const carbon=rates.find(r=>r.model==='gemini-carbon');
    assert.deepEqual(resolveRate(carbon,{pricingMode:'standard',date:'2026-11-24'}).active,{input:4,cache:0.2,output:20});
    assert.equal(resolveRate(carbon,{pricingMode:'standard',date:'2026-11-24'}).promoActive,true);
    assert.equal(resolveRate(carbon,{pricingMode:'promo',date:'2026-11-24'}).active.input,2);
    assert.equal(resolveRate(carbon,{pricingMode:'promo',date:'2026-12-01'}).promoActive,false);
    const req={model:'Gemini 4 Carbon (High)',inputTokens:1e6,cacheReadTokens:1e6,outputTokens:1e6,timestampMs:Date.parse('2026-11-24T12:00:00Z')};
    assert.equal(estimateCost(req,rates,{pricingMode:'promo'}),12.1);
    assert.equal(estimateCost(req,rates,{pricingMode:'standard'}),24.2);

    // Quota tracker isolates checkpoints by pricingMode so switching basis mid-cycle reflects the selected mode cleanly
    const tracker=createQuotaTracker(dir);
    const resetTimeMs=Date.parse('2026-11-24T17:00:00Z');
    const baseMs=resetTimeMs-4*3600*1000;
    const reqs=[0,1,2].map(i=>({model:'Gemini 4 Carbon (High)',timestampMs:baseMs+i*1000,durationMs:500,inputTokens:50000,cacheReadTokens:0,outputTokens:0}));
    const promoEst=tracker.observe([{buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:0.99,resetTimeMs}]}],reqs,rates,baseMs+10000,'',{pricingMode:'promo'}).estimates[0];
    const stdEst=tracker.observe([{buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:0.99,resetTimeMs}]}],reqs,rates,baseMs+15000,'',{pricingMode:'standard'}).estimates[0];
    assert.ok(Math.abs(promoEst.estimateUsd-30)<1e-9);
    assert.ok(Math.abs(stdEst.estimateUsd-60)<1e-9);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('usageDashboard merges Desktop and Antigravity CLI SQLite conversations, updates incrementally, and keeps custom dirs isolated',()=>{
  const varint=value=>{const bytes=[];let n=BigInt(value);do{let b=Number(n&127n);n>>=7n;if(n)b|=128;bytes.push(b);}while(n);return Buffer.from(bytes);};
  const integer=(n,value)=>Buffer.concat([varint(n*8),varint(value)]);
  const bytesField=(n,value)=>{const buf=Buffer.from(value);return Buffer.concat([varint(n*8+2),varint(buf.length),buf]);};
  const concat=(...parts)=>Buffer.concat(parts);
  const seedDb=(baseDir,convId,{requestId,model,inTok,cacheTok,outTok,sec,error='',retryError=''})=>{
    const convDir=join(baseDir,'conversations');
    mkdirSync(convDir,{recursive:true});
    const db=new DatabaseSync(join(convDir,`${convId}.db`));
    try{
      db.exec('CREATE TABLE IF NOT EXISTS gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE IF NOT EXISTS steps(idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
      const reqMeta=concat(bytesField(1,'request_id'),bytesField(2,requestId));
      const retryMeta=retryError?bytesField(17,bytesField(3,retryError)):Buffer.alloc(0);
      const chat=concat(
        bytesField(4,concat(integer(2,inTok),integer(3,outTok),integer(5,cacheTok))),
        bytesField(11,integer(1,1)),
        bytesField(12,integer(1,2)),
        retryMeta,
        bytesField(20,reqMeta),
        bytesField(21,model)
      );
      const gen=concat(bytesField(1,chat),integer(2,1),bytesField(4,convId),...(error?[bytesField(5,error)]:[]));
      db.prepare('INSERT OR REPLACE INTO gen_metadata(idx, data) VALUES (0, ?)').run(gen);
      const stepMeta=concat(bytesField(1,integer(1,sec)),bytesField(8,integer(1,sec+3)));
      db.prepare('INSERT OR REPLACE INTO steps(idx, step_type, metadata) VALUES (1, 2, ?)').run(stepMeta);
    }finally{db.close();}
  };

  const root=mkdtempSync(join(tmpdir(),'agy-cli-merge-'));
  try{
    const geminiDir=join(root,'.gemini');
    const appDir=join(geminiDir,'antigravity');
    const cliDir=join(geminiDir,'antigravity-cli');
    const isolatedDir=join(root,'custom-profile');

    assert.deepEqual(resolveUsageDataDirs(appDir,{env:{}}),[appDir,cliDir]);
    assert.deepEqual(resolveUsageDataDirs(appDir,{env:{},includeCli:false}),[appDir]);
    assert.deepEqual(resolveUsageDataDirs(isolatedDir,{env:{}}),[isolatedDir]);
    assert.deepEqual(resolveUsageDataDirs(isolatedDir,{env:{ANTIGRAVITY_CLI_DATA_DIR:cliDir}}),[isolatedDir,cliDir]);
    assert.deepEqual(resolveUsageDataDirs(appDir,{env:{ANTIGRAVITY_CLI_DATA_DIR:''}}),[appDir]);
    assert.deepEqual(resolveUsageDataDirs(appDir,{env:{},includeCli:false,extraDirs:[cliDir,isolatedDir]}),[appDir,isolatedDir]);

    const daySec=Math.floor(new Date().setHours(10, 0, 0, 0)/1000);
    seedDb(appDir,'shared-conv-1',{requestId:'req-app-1',model:'Gemini 4 Carbon (High)',inTok:1000,cacheTok:4000,outTok:200,sec:daySec});
    seedDb(cliDir,'shared-conv-1',{requestId:'req-cli-1',model:'Gemini 4 Neon (XHigh)',inTok:2000,cacheTok:8000,outTok:500,sec:daySec+60,retryError:'429 transient'});

    const merged=usageDashboard(appDir,{force:true,env:{}});
    assert.equal(merged.totalRequests,2);
    assert.deepEqual(merged.requests.map(r=>r.id),['req-cli-1','req-app-1']);
    assert.deepEqual(merged.requests.map(r=>r.conversationId),['shared-conv-1','shared-conv-1']);
    assert.deepEqual(merged.requests.map(r=>r.source),['cli','app']);
    assert.equal(merged.days.length,1);
    assert.equal(merged.days[0].requests,2);
    assert.equal(merged.days[0].tokens,1000+4000+200+2000+8000+500);
    assert.equal(merged.totalErrors,1);
    assert.equal(merged.errors[0].error,'429 transient');
    assert.equal(merged.errors[0].source,'cli');

    const cliPluginDir = join(cliDir, 'plugin_data', 'agy-powertools');
    const cliCachePath = join(cliPluginDir, 'db-events-cache.json');
    const legacyCache = JSON.parse(readFileSync(cliCachePath, 'utf8'));
    delete legacyCache.files['shared-conv-1.db'].events[0].source;
    writeFileSync(cliCachePath, JSON.stringify(legacyCache));
    assert.equal(usageDashboard(isolatedDir, { env: {} }).totalRequests, 0);
    assert.deepEqual(usageDashboard(appDir, { env: {} }).requests, merged.requests);
    assert.equal(JSON.parse(readFileSync(cliCachePath, 'utf8')).files['shared-conv-1.db'].events[0].source, 'cli');

    // Identical directory lists with different classifications must rebuild the dashboard.
    const extra = usageDashboard(appDir, { env: {}, cliDataDir: '', extraDirs: [cliDir] });
    assert.deepEqual(extra.requests.map(r => r.source), ['app', 'app']);
    const explicitCli = usageDashboard(appDir, { cliDataDir: cliDir, env: { ANTIGRAVITY_CLI_DATA_DIR: '' }, extraDirs: [cliDir] });
    assert.deepEqual(explicitCli.requests.map(r => r.source), ['cli', 'app']);

    // Incremental addition of a second CLI conversation with duplicate + new request IDs
    seedDb(cliDir,'cli-conv-2',{requestId:'req-cli-2',model:'Gemini 4 Argon (High)',inTok:500,cacheTok:0,outTok:100,sec:daySec+120,error:'stream aborted'});
    seedDb(cliDir,'cli-conv-dup',{requestId:'req-app-1',model:'Gemini 4 Carbon (High)',inTok:1000,cacheTok:4000,outTok:200,sec:daySec});
    const updated=usageDashboard(appDir,{force:true,env:{}});
    assert.equal(updated.totalRequests,3);
    assert.deepEqual(updated.requests.map(r=>r.id),['req-cli-2','req-cli-1','req-app-1']);
    assert.deepEqual(updated.requests.map(r=>r.source),['cli','cli','app']);
    assert.equal(updated.totalErrors,2);

    rmSync(join(cliDir, 'conversations', 'shared-conv-1.db'));
    rmSync(join(cliDir, 'conversations', 'cli-conv-2.db'));
    const cliArchivePath = join(cliPluginDir, 'usage-history-cache.json');
    const legacyArchive = JSON.parse(readFileSync(cliArchivePath, 'utf8'));
    for (const row of legacyArchive) delete row.source;
    writeFileSync(cliArchivePath, JSON.stringify(legacyArchive));
    const disabled = usageDashboard(appDir, { includeCli: false, env: {} });
    assert.deepEqual(disabled.requests.map(r => [r.id, r.source]), [['req-app-1', 'app']]);
    assert.equal(disabled.totalErrors, 0);
    const restored = usageDashboard(appDir, { force: true, env: {} });
    assert.deepEqual(restored.requests, updated.requests);
    assert.deepEqual(restored.errors, updated.errors);
    assert.ok(JSON.parse(readFileSync(cliArchivePath, 'utf8')).every(row => row.source === 'cli'));
    seedDb(cliDir, 'shared-conv-1', { requestId:'replacement', model:'Gemini', inTok:1, cacheTok:0, outTok:1, sec:daySec });
    const replacementFile = join(cliDir, 'conversations', 'shared-conv-1.db');
    utimesSync(replacementFile, daySec, daySec);
    usageDashboard(appDir, { force:true, env:{} });
    seedDb(cliDir, 'shared-conv-1', { requestId:'replacement', model:'Gemini', inTok:2, cacheTok:0, outTok:1, sec:daySec });
    utimesSync(replacementFile, daySec, daySec);
    const replaced = usageDashboard(appDir, { force:true, env:{} });
    assert.equal(replaced.requests.find(r => r.id === 'replacement').inputTokens, 2);
    assert.equal(replaced.totalRequests, 3);
    assert.equal(replaced.requests.some(r => r.id === 'req-cli-1'), false);
    assert.equal(replaced.totalErrors, 1);
    rmSync(replacementFile);
    assert.deepEqual(usageDashboard(appDir, { force:true, env:{} }).requests, replaced.requests);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('quota tracker self-heals pre-upgrade checkpoints missing CLI requests and separates dedicated Argon quota pools',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agy-quota-cli-heal-'));
  try{
    const baseMs=Date.parse('2026-11-25T12:00:00Z');
    const resetTimeMs=baseMs+5*3600_000;
    const rates=createPricingStore(dir).get().rates;

    // Simulate pre-upgrade quota-samples.json where CLI spent 8% first (recorded as 0 local requests)
    // and Desktop spent 2% afterward ($1.20 across 2 requests in standard mode)
    const preUpgradeSamples=[{
      id:'alice@example.com::gemini-5h',
      resetTimeMs,
      active:true,
      lastAt:baseMs+20*60_000,
      checkpoints:[
        {atMs:baseMs+10*60_000,fraction:0.92,observedCost:0,observedTokens:0,observedRequests:0,pricingMode:'standard'},
        {atMs:baseMs+20*60_000,fraction:0.90,observedCost:1.2,observedTokens:300_000,observedRequests:2,pricingMode:'standard'}
      ]
    }];
    writeFileSync(join(dir,'quota-samples.json'),JSON.stringify(preUpgradeSamples,null,2));

    const tracker=createQuotaTracker(dir);
    // CLI spent $4.80 across 4 requests before +10m (Gemini 4 Carbon standard input=$4/1M => 300k tokens = $1.20 each)
    // Desktop spent $1.20 across 2 requests between +10m and +20m (150k tokens = $0.60 each)
    // Total combined = $6.00 across 10% delta => true 100% quota = $60.00
    const cliReqs=[1,2,3,4].map(i=>({
      id:`cli-${i}`,model:'Gemini 4 Carbon (High)',timestampMs:baseMs+i*60_000,durationMs:500,
      inputTokens:300_000,cacheReadTokens:0,outputTokens:0
    }));
    const appReqs=[1,2].map(i=>({
      id:`app-${i}`,model:'Gemini 4 Carbon (High)',timestampMs:baseMs+12*60_000+i*60_000,durationMs:500,
      inputTokens:150_000,cacheReadTokens:0,outputTokens:0
    }));
    const observed=tracker.observe(
      [{displayName:'Gemini Models',buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:0.90,resetTimeMs}]}],
      [...cliReqs,...appReqs],
      rates,
      baseMs+25*60_000,
      'alice@example.com',
      {pricingMode:'standard'}
    );
    const est=observed.estimates[0];
    assert.equal(est.observedRequests,6);
    assert.ok(Math.abs(est.observedCostUsd-6)<1e-9,`Expected $6.00 observedCostUsd, got ${est.observedCostUsd}`);
    assert.ok(Math.abs(est.estimateUsd-60)<1e-9,`Expected $60.00 estimateUsd, got ${est.estimateUsd}`);

    const healed=JSON.parse(readFileSync(join(dir,'quota-samples.json'),'utf8'));
    const healedCps=healed.find(s=>s.id==='alice@example.com::gemini-5h').checkpoints;
    assert.equal(healedCps[0].observedRequests,4);
    assert.ok(Math.abs(healedCps[0].observedCost-4.8)<1e-9);
    assert.equal(healedCps[1].observedRequests,6);
    assert.ok(Math.abs(healedCps[1].observedCost-6)<1e-9);

    // Verify dedicated Argon pool vs Gemini pool separation when Argon group is present
    const argonReqs=[1,2,3].map(i=>({
      id:`argon-${i}`,model:'Gemini 4 Argon (High)',timestampMs:baseMs+i*60_000,durationMs:500,
      inputTokens:250_000,cacheReadTokens:0,outputTokens:0
    }));
    const poolRes=tracker.observe(
      [
        {displayName:'Gemini Models',buckets:[{bucketId:'gemini-5h',window:'5h',remainingFraction:0.90,resetTimeMs}]},
        {displayName:'Gemini 4 Argon',buckets:[{bucketId:'argon-5h',window:'5h',remainingFraction:0.95,resetTimeMs}]}
      ],
      [...cliReqs,...appReqs,...argonReqs],
      rates,
      baseMs+26*60_000,
      'alice@example.com',
      {pricingMode:'standard'}
    );
    const geminiEst=poolRes.estimates.find(e=>e.bucketId==='gemini-5h');
    const argonEst=poolRes.estimates.find(e=>e.bucketId==='argon-5h');
    assert.equal(geminiEst.observedRequests,6);
    assert.ok(Math.abs(geminiEst.estimateUsd-60)<1e-9);
    // Argon: 3 * 250k * $4/1M = $3.00 across 5% => $60.00
    assert.equal(argonEst.observedRequests,3);
    assert.ok(Math.abs(argonEst.estimateUsd-60)<1e-9);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('quota estimates retain measured progress through missing requests and token regressions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-quota-regression-'));
  try {
    const tracker = createQuotaTracker(dir);
    const rates = [{ model: 'gemini-carbon', input: 2, cache: 0, output: 10 }];
    const rows = [1, 2, 3].map(timestampMs => ({ timestampMs, model: 'Gemini 4 Carbon', inputTokens: 10000, cacheReadTokens: 0, outputTokens: 0 }));
    const observe = (fraction, requests, now) => tracker.observe([{ buckets: [{ bucketId: 'gemini-5h', resetTimeMs: 100000, remainingFraction: fraction }] }], requests, rates, now).estimates[0];
    const baseline = observe(.95, rows, 10);
    assert.ok(baseline.estimateUsd > 0);
    const checkpoints = () => JSON.parse(readFileSync(join(dir, 'quota-samples.json')))[0].checkpoints;
    const original = checkpoints();
    for (const scan of [[], rows.slice(1), rows.map(r => ({ ...r, inputTokens: 10 }))]) {
      const estimate = observe(.90, scan, 20);
      assert.deepEqual(checkpoints(), original);
      assert.equal(estimate.observedRequests, 3);
      assert.equal(estimate.estimateUsd, baseline.estimateUsd);
      assert.equal(estimate.estimateTokens, baseline.estimateTokens);
    }
    const recovered = observe(.90, rows.concat({ ...rows[0], timestampMs: 25 }), 30);
    assert.equal(recovered.observedRequests, 4);
    assert.equal(checkpoints().length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('usage archive expires old rows and retains the newest 20000 records per profile', () => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-archive-limit-'));
  try {
    const dir = join(profile, 'plugin_data', 'agy-powertools');
    mkdirSync(dir, { recursive: true });
    const now = Date.now();
    const record = { conversationId: 'deleted', inputTokens: 1, cacheReadTokens: 0, outputTokens: 1, retryErrors: [] };
    const records = Array.from({ length: 20001 }, (_, i) => ({ ...record, id: `r${i}`, timestampMs: now - i }));
    records.push({ ...record, id: 'expired', timestampMs: now - 91 * 86400000 });
    const path = join(dir, 'usage-history-cache.json');
    writeFileSync(path, JSON.stringify(records));
    const result = usageDashboard(profile, { includeCli: false, force: true });
    assert.equal(result.totalRequests, 20000);
    assert.equal(result.requests.at(-1).id, 'r19999');
    const saved = JSON.parse(readFileSync(path));
    assert.equal(saved.length, 20000);
    writeFileSync(path, JSON.stringify([records[0], records.at(-1)]));
    assert.deepEqual(usageDashboard(profile, { includeCli: false, force: true }).requests, [{ ...records[0], source: 'app' }]);
  } finally { rmSync(profile, { recursive: true, force: true }); }
});

test('usage archive normalizes stale buffered-tail rows in place without wiping history', () => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-archive-tail-'));
  try {
    const dir = join(profile, 'plugin_data', 'agy-powertools');
    mkdirSync(dir, { recursive: true });
    const now = Date.now();
    const staleBuffered = {
      id: 'archived-buffered-tail',
      conversationId: 'archived-conv',
      timestampMs: now - 3600_000,
      model: 'Gemini 4 Neon (High)',
      inputTokens: 5000,
      cacheReadTokens: 10000,
      outputTokens: 1707,
      ttftMs: 17627,
      streamingMs: 865,
      durationMs: 18492,
      tpsDurationMs: 865,
      tps: 1973.4,
      wholeTps: 92.3,
      tpsMode: 'stream',
      status: 'success',
      retryErrors: []
    };
    const genuineStream = {
      id: 'archived-genuine-stream',
      conversationId: 'archived-conv',
      timestampMs: now - 7200_000,
      model: 'Gemini 4 Neon (High)',
      inputTokens: 1000,
      cacheReadTokens: 5000,
      outputTokens: 1324,
      ttftMs: 117690,
      streamingMs: 9248,
      durationMs: 126938,
      tpsDurationMs: 9248,
      tps: 143.2,
      wholeTps: 10.4,
      tpsMode: 'stream',
      status: 'success',
      retryErrors: []
    };
    const path = join(dir, 'usage-history-cache.json');
    writeFileSync(path, JSON.stringify([staleBuffered, genuineStream]));

    const result = usageDashboard(profile, { includeCli: false, force: true });
    assert.equal(result.totalRequests, 2);
    const normalized = result.requests.find(r => r.id === 'archived-buffered-tail');
    const kept = result.requests.find(r => r.id === 'archived-genuine-stream');
    assert.equal(normalized.tpsMode, 'whole');
    assert.equal(normalized.tps, 92.3);
    assert.equal(normalized.wholeTps, 92.3);
    assert.equal(normalized.tpsDurationMs, 18492);
    assert.equal(kept.tpsMode, 'stream');
    assert.equal(kept.tps, 143.2);
    assert.equal(kept.tpsDurationMs, 9248);

    const persisted = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(persisted.length, 2);
    assert.equal(persisted.find(r => r.id === 'archived-buffered-tail').tpsMode, 'whole');
    assert.equal(persisted.find(r => r.id === 'archived-buffered-tail').tps, 92.3);
  } finally { rmSync(profile, { recursive: true, force: true }); }
});

function writeSyntheticConversationDb(baseDir, convId, {
  requestId, model = 'Gemini 4 Carbon (High)', inTok, cacheTok = 0, outTok = 10, sec,
  responseModel, thinkingTokens, responseTokens, retryErrors = []
}) {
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
  const dbPath = join(convDir, `${convId}.db`);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('CREATE TABLE IF NOT EXISTS gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE IF NOT EXISTS steps(idx INTEGER PRIMARY KEY, step_type INTEGER, metadata BLOB);');
    const chat = concat(
      bytesField(4, concat(integer(2, inTok), integer(3, outTok), integer(5, cacheTok),
        ...(thinkingTokens == null ? [] : [integer(9, thinkingTokens)]),
        ...(responseTokens == null ? [] : [integer(10, responseTokens)]))),
      bytesField(11, integer(1, 1)),
      bytesField(12, integer(1, 2)),
      ...retryErrors.map(error => bytesField(17, bytesField(3, error))),
      ...(responseModel ? [bytesField(19, responseModel)] : []),
      bytesField(20, concat(bytesField(1, 'request_id'), bytesField(2, requestId))),
      bytesField(21, model)
    );
    const gen = concat(bytesField(1, chat), integer(2, 1), bytesField(4, convId));
    db.prepare('INSERT OR REPLACE INTO gen_metadata(idx, data) VALUES (0, ?)').run(gen);
    const stepMeta = concat(bytesField(1, integer(1, sec)), bytesField(8, integer(1, sec + 2)));
    db.prepare('INSERT OR REPLACE INTO steps(idx, step_type, metadata) VALUES (1, 2, ?)').run(stepMeta);
  } finally {
    db.close();
  }
  return dbPath;
}

test('usageDashboard persists db-events-cache incrementally, purges deleted DBs, and keeps force full-rescan semantics', () => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-db-cache-inc-'));
  try {
    const sec = Math.floor(Date.now() / 1000) - 3600;
    const dbA = writeSyntheticConversationDb(profile, 'conv-a', { requestId: 'req-a', inTok: 100, sec });
    const dbB = writeSyntheticConversationDb(profile, 'conv-b', { requestId: 'req-b', inTok: 105, sec: sec + 10 });
    utimesSync(dbA, sec, sec);
    utimesSync(dbB, sec + 10, sec + 10);

    const initial = usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    assert.equal(initial.totalRequests, 2);
    const dbCachePath = join(profile, 'plugin_data', 'agy-powertools', 'db-events-cache.json');
    assert.equal(existsSync(dbCachePath), true);
    const savedInitial = JSON.parse(readFileSync(dbCachePath, 'utf8'));
    assert.equal(savedInitial.version, 4);
    assert.deepEqual(Object.keys(savedInitial.files).sort(), ['conv-a.db', 'conv-b.db']);

    // Same size & same pinned mtime: maxAgeMs:0 skips 30s summary cache but reuses unchanged DB cache
    writeSyntheticConversationDb(profile, 'conv-a', { requestId: 'req-a', inTok: 120, sec });
    utimesSync(dbA, sec, sec);
    const incrementalSameStamp = usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    assert.equal(incrementalSameStamp.requests.find(r => r.id === 'req-a').inputTokens, 100);

    // Updating conv-b with a new timestamp updates only conv-b incrementally
    writeSyntheticConversationDb(profile, 'conv-b', { requestId: 'req-b', inTok: 125, sec: sec + 20 });
    utimesSync(dbB, sec + 20, sec + 20);
    const incrementalChanged = usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    assert.equal(incrementalChanged.requests.find(r => r.id === 'req-a').inputTokens, 100);
    assert.equal(incrementalChanged.requests.find(r => r.id === 'req-b').inputTokens, 125);

    // force:true continues to bypass stamp check, reread all SQLite files, and flush updated cache immediately
    const forced = usageDashboard(profile, { includeCli: false, force: true });
    assert.equal(forced.requests.find(r => r.id === 'req-a').inputTokens, 120);
    const savedAfterForce = JSON.parse(readFileSync(dbCachePath, 'utf8'));
    assert.equal(savedAfterForce.files['conv-a.db'].events[0].inputTokens, 120);
    assert.equal(savedAfterForce.files['conv-b.db'].events[0].inputTokens, 125);

    // Deleting all DBs purges stale entries from db-events-cache.json
    rmSync(dbA);
    rmSync(dbB);
    usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    const savedPurged = JSON.parse(readFileSync(dbCachePath, 'utf8'));
    assert.deepEqual(savedPurged.files, {});
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test('refreshActive rereads WAL and recent DBs with unchanged stamps while reusing cold events', t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-active-dbs-'));
  const sec = Math.floor(Date.now() / 1000) - 600;
  const old = sec - 3 * 86400;
  const paths = {};
  const mtimes = { wal: old, recent: sec, cold: old };
  const seed = (id, inTok) => writeSyntheticConversationDb(profile, id, { requestId: id, inTok, sec });
  let writer, mockStat;
  try {
    for (const id of Object.keys(mtimes)) paths[id] = seed(id, 100);
    writer = new DatabaseSync(paths.wal);
    writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE wal_marker(id INTEGER);');
    const walPath = `${paths.wal}-wal`;
    const originalStat = fs.statSync;
    const frozenWalStat = originalStat(walPath);
    mockStat = t.mock.method(fs, 'statSync', (path, ...args) => path === walPath ? frozenWalStat : originalStat(path, ...args));
    syncBuiltinESMExports();
    const pinMtimes = () => {
      for (const [id, mtime] of Object.entries(mtimes)) utimesSync(paths[id], mtime, mtime);
    };
    const usage = options => Object.fromEntries(usageDashboard(profile, { includeCli: false, ...options }).requests.map(r => [r.id, r.inputTokens]));
    pinMtimes();
    assert.deepEqual(usage(), { wal: 100, recent: 100, cold: 100 });
    for (const id of Object.keys(mtimes)) seed(id, 120);
    assert.ok(originalStat(walPath).size > frozenWalStat.size);
    pinMtimes();
    assert.deepEqual(usage({ maxAgeMs: 0 }), { wal: 100, recent: 100, cold: 100 });
    assert.deepEqual(usage({ refreshActive: true }), { wal: 120, recent: 120, cold: 100 });
    assert.deepEqual(usage({ force: true }), { wal: 120, recent: 120, cold: 120 });
  } finally {
    mockStat?.mock.restore();
    syncBuiltinESMExports();
    writer?.close();
    rmSync(profile, { recursive: true, force: true });
  }
});

test('usageDashboard hydrates from valid db-events-cache across cold key switches and falls back on corrupt or mismatched versions', () => {
  const profileA = mkdtempSync(join(tmpdir(), 'agy-db-cache-cold-a-'));
  const profileB = mkdtempSync(join(tmpdir(), 'agy-db-cache-cold-b-'));
  try {
    const sec = Math.floor(Date.now() / 1000) - 1800;
    const dbPath = writeSyntheticConversationDb(profileA, 'conv-cold', { requestId: 'from-sqlite', inTok: 42, sec });
    const s = statSync(dbPath);
    const stamp = `${s.mtimeMs}:${s.size}|`;
    const pluginDataDir = join(profileA, 'plugin_data', 'agy-powertools');
    mkdirSync(pluginDataDir, { recursive: true });
    const dbCachePath = join(pluginDataDir, 'db-events-cache.json');

    writeFileSync(dbCachePath, JSON.stringify({
      version: 4,
      files: {
        'conv-cold.db': {
          stamp,
          events: [{
            id: 'from-disk-cache',
            conversationId: 'conv-cold',
            timestampMs: sec * 1000,
            model: 'Gemini 4 Carbon (High)',
            inputTokens: 77,
            cacheReadTokens: 0,
            outputTokens: 10,
            retryErrors: [],
            status: 'success',
            error: ''
          }]
        }
      }
    }));

    // Switch cacheKey away and back to force cold hydration from disk cache
    usageDashboard(profileB, { includeCli: false });
    const hydrated = usageDashboard(profileA, { includeCli: false, maxAgeMs: 0 });
    assert.equal(hydrated.requests.length, 1);
    assert.equal(hydrated.requests[0].id, 'from-disk-cache');
    assert.equal(hydrated.requests[0].source, 'app');

    // Corrupt JSON must fall back cleanly to reading SQLite
    usageDashboard(profileB, { includeCli: false });
    writeFileSync(dbCachePath, '{corrupt-json');
    const recoveredFromCorrupt = usageDashboard(profileA, { includeCli: false, maxAgeMs: 0 });
    assert.equal(recoveredFromCorrupt.requests[0].id, 'from-sqlite');

    // Unsupported cache version must also fall back cleanly
    usageDashboard(profileB, { includeCli: false });
    writeFileSync(dbCachePath, JSON.stringify({ version: 999, files: { 'conv-cold.db': { stamp, events: [] } } }));
    const recoveredFromVersion = usageDashboard(profileA, { includeCli: false, maxAgeMs: 0 });
    assert.equal(recoveredFromVersion.requests[0].id, 'from-sqlite');
  } finally {
    rmSync(profileA, { recursive: true, force: true });
    rmSync(profileB, { recursive: true, force: true });
  }
});

test('usageDashboard hardens db-events-cache against unsafe keys, malformed events, stale buffered-tail speeds, and unflushed force rescans', () => {
  const profileA = mkdtempSync(join(tmpdir(), 'agy-db-cache-harden-a-'));
  const profileB = mkdtempSync(join(tmpdir(), 'agy-db-cache-harden-b-'));
  try {
    const sec = Math.floor(Date.now() / 1000) - 1800;
    const dbGood = writeSyntheticConversationDb(profileA, 'conv-good', { requestId: 'sqlite-good', inTok: 100, sec });
    const dbBadEvent = writeSyntheticConversationDb(profileA, 'conv-bad-evt', { requestId: 'sqlite-recovered', inTok: 55, sec: sec + 10 });
    utimesSync(dbGood, sec, sec);
    utimesSync(dbBadEvent, sec + 10, sec + 10);
    const stampOf = p => {
      const s = statSync(p);
      return `${s.mtimeMs}:${s.size}|`;
    };
    const pluginDataDir = join(profileA, 'plugin_data', 'agy-powertools');
    mkdirSync(pluginDataDir, { recursive: true });
    const dbCachePath = join(pluginDataDir, 'db-events-cache.json');

    // 1. Unsafe path-traversal key (../evil.db), malformed event missing retryErrors, and stale buffered-tail speed
    writeFileSync(dbCachePath, JSON.stringify({
      version: 4,
      files: {
        '../evil.db': {
          stamp: '1:1|',
          events: [{ id: 'evil-evt', conversationId: '../evil', timestampMs: sec * 1000, inputTokens: 1, cacheReadTokens: 0, outputTokens: 1, retryErrors: [] }]
        },
        'conv-bad-evt.db': {
          stamp: stampOf(dbBadEvent),
          events: [{ id: 'broken-no-retryErrors', conversationId: 'conv-bad-evt', timestampMs: sec * 1000, inputTokens: 10, cacheReadTokens: 0, outputTokens: 5 }]
        },
        'conv-good.db': {
          stamp: stampOf(dbGood),
          events: [{
            id: 'cached-buffered-tail',
            conversationId: 'conv-good',
            timestampMs: sec * 1000,
            model: 'Gemini 4 Neon (High)',
            inputTokens: 5000,
            cacheReadTokens: 10000,
            outputTokens: 1707,
            ttftMs: 17627,
            streamingMs: 865,
            durationMs: 18492,
            tpsDurationMs: 865,
            tps: 1973.4,
            wholeTps: 92.3,
            tpsMode: 'stream',
            status: 'success',
            error: '',
            retryErrors: []
          }]
        }
      }
    }));

    usageDashboard(profileB, { includeCli: false });
    const hydrated = usageDashboard(profileA, { includeCli: false, maxAgeMs: 0 });
    assert.equal(hydrated.requests.some(r => r.id === 'evil-evt'), false);
    assert.equal(hydrated.requests.some(r => r.id === 'broken-no-retryErrors'), false);
    const recovered = hydrated.requests.find(r => r.id === 'sqlite-recovered');
    assert.ok(recovered, 'Malformed event entry should fall back cleanly to SQLite without throwing TypeError');
    assert.equal(recovered.inputTokens, 55);
    const normalized = hydrated.requests.find(r => r.id === 'cached-buffered-tail');
    assert.ok(normalized);
    assert.equal(normalized.tpsMode, 'whole');
    assert.equal(normalized.tps, 92.3);

    // 2. Immediate flush on force:true right after a recent flush (with < 10 files)
    writeSyntheticConversationDb(profileA, 'conv-good', { requestId: 'sqlite-good-v2', inTok: 120, sec });
    utimesSync(dbGood, sec, sec);
    const forced = usageDashboard(profileA, { includeCli: false, force: true });
    assert.equal(forced.requests.find(r => r.id === 'sqlite-good-v2')?.inputTokens, 120);

    // Cold reload from disk cache proves force:true flushed immediately instead of waiting 5 minutes
    usageDashboard(profileB, { includeCli: false });
    const afterColdReload = usageDashboard(profileA, { includeCli: false, maxAgeMs: 0 });
    assert.equal(afterColdReload.requests.find(r => r.id === 'sqlite-good-v2')?.inputTokens, 120);
    const persisted = JSON.parse(readFileSync(dbCachePath, 'utf8'));
    assert.equal(Object.hasOwn(persisted.files, '../evil.db'), false);
    assert.equal(persisted.files['conv-good.db'].events[0].id, 'sqlite-good-v2');
  } finally {
    rmSync(profileA, { recursive: true, force: true });
    rmSync(profileB, { recursive: true, force: true });
  }
});

test('usageDashboard honors maxAgeMs cache TTL and invalidates archiveMemCache when usage-history-cache changes on disk', () => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-archive-ttl-'));
  try {
    const dir = join(profile, 'plugin_data', 'agy-powertools');
    mkdirSync(dir, { recursive: true });
    const now = Date.now();
    const archivePath = join(dir, 'usage-history-cache.json');
    const makeRec = (id, deltaMs) => ({
      id,
      conversationId: 'archived-conv',
      timestampMs: now - deltaMs,
      model: 'Gemini 4 Carbon (High)',
      inputTokens: 10,
      cacheReadTokens: 0,
      outputTokens: 5,
      retryErrors: []
    });

    writeFileSync(archivePath, JSON.stringify([makeRec('r1', 1000)]));
    assert.deepEqual(usageDashboard(profile, { includeCli: false, maxAgeMs: 0 }).requests.map(r => r.id), ['r1']);

    // Mutate archive on disk; large maxAgeMs serves summary cache, while maxAgeMs:0 invalidates archiveMemCache via fileStamp
    writeFileSync(archivePath, JSON.stringify([makeRec('r1', 1000), makeRec('r2-extra-long', 500)]));
    assert.deepEqual(usageDashboard(profile, { includeCli: false, maxAgeMs: 60000 }).requests.map(r => r.id), ['r1']);
    assert.deepEqual(usageDashboard(profile, { includeCli: false, maxAgeMs: 0 }).requests.map(r => r.id), ['r2-extra-long', 'r1']);
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test('native-host manual dashboard refresh picks up recent databases and shared peers', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-host-incremental-'));
  const appDir = join(root, 'antigravity');
  const dataDir = join(root, 'plugin-data');
  const syncDir = join(root, 'shared');
  const portFile = join(root, 'port');
  const origin = 'https://127.0.0.1:5124';
  const prevEnvDir = process.env.ANTIGRAVITY_APP_DATA_DIR;
  const fetchBefore = globalThis.fetch;
  let stop, receiveEvent, lastReply;
  try {
    mkdirSync(appDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    process.env.ANTIGRAVITY_APP_DATA_DIR = appDir;
    const sec = Math.floor(Date.now() / 1000) - 600;
    const resetTimeMs = (sec + 3600) * 1000;
    const dbPath = writeSyntheticConversationDb(appDir, 'conv-host', { requestId: 'host-req-1', inTok: 100_000, sec });
    utimesSync(dbPath, sec, sec);

    writeFileSync(portFile, '12346\n');
    writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, multiAccount: false, pricingMode: 'standard', syncEnabled: true, syncDir }));
    globalThis.fetch = async () => ({ json: async () => [{ id: 'w1', type: 'page', title: 'Antigravity', url: origin + '/c/a', webSocketDebuggerUrl: 'ws://127.0.0.1:12346/devtools/page/a' }] });

    stop = startNativeIntegration({
      portFile,
      dataDir,
      platform: 'darwin',
      home: root,
      parseSessionData: () => ({}),
      onStatus: () => {},
      discover: async () => [],
      connect: async () => ({
        socket: { addEventListener() {}, close() {} },
        onEvent(cb) { receiveEvent = cb; },
        async send(method, params) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
          if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
          if (method === 'Runtime.evaluate' && params?.expression?.includes('navigator.userAgent')) return { result: { value: { isHub: true } } };
          if (params?.expression?.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
            vm.runInNewContext(params.expression, { __agyPowertoolsReceive: (_id, data) => { lastReply = JSON.parse(JSON.stringify(data)); } });
          }
          return { result: { value: false } };
        }
      })
    });

    await stop.ready;
    await receiveEvent({ method: 'Runtime.executionContextCreated', params: { context: { id: 9, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
    const rpc = async (method, payload = {}) => {
      lastReply = null;
      await receiveEvent({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 9, payload: JSON.stringify({ id: 1, method, ...payload }) } });
      return lastReply;
    };

    const first = await rpc('dashboard', { force: true });
    assert.equal(first.totalRequests, 1);
    assert.equal(first.requests[0].inputTokens, 100_000);

    // A pinned stamp stays cached on passive calls, but manual refresh rereads the recent DB.
    writeSyntheticConversationDb(appDir, 'conv-host', { requestId: 'host-req-1', inTok: 200_000, sec });
    utimesSync(dbPath, sec, sec);
    writePeerSnapshot(syncDir, 'device-test-peer.json', buildPeerSnapshot({ deviceId: 'test-peer', deviceName: 'Test peer' }));

    assert.equal((await rpc('dashboard')).requests[0].inputTokens, 100_000);
    const refreshClick = await rpc('dashboard', { force: true });
    assert.equal(refreshClick.requests[0].inputTokens, 200_000);
    assert.ok(refreshClick.devices.some(device => device.deviceId === 'test-peer'));

    const quotaPayload = {
      groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.99, resetTimeMs }] }],
      accountKey: 'user@example.com'
    };
    const obsReply = await rpc('quota.observe', quotaPayload);
    assert.equal(obsReply.skipped, undefined);
    assert.equal(obsReply.estimates[0].observedRequests, 1);
    const savedSamples = JSON.parse(readFileSync(join(dataDir, 'quota-samples.json'), 'utf8'));
    assert.equal(savedSamples[0].checkpoints.at(-1).observedTokens, 200_010);

    // Real incremental addition (new file / changed stamp) is picked up immediately on dashboard(force:true)
    const db2 = writeSyntheticConversationDb(appDir, 'conv-host-2', { requestId: 'host-req-2', inTok: 50, sec: sec + 60 });
    utimesSync(db2, sec + 60, sec + 60);
    const afterNewFile = await rpc('dashboard', { force: true });
    assert.equal(afterNewFile.totalRequests, 2);

    writeSyntheticConversationDb(join(root, 'antigravity-cli'), 'conv-cli', { requestId: 'host-cli-1', inTok: 4000, sec: sec + 120 });
    assert.equal((await rpc('dashboard', { force: true })).requests.find(r => r.id === 'host-cli-1').source, 'cli');
    assert.equal((await rpc('quota.observe', quotaPayload)).estimates[0].observedRequests, 3);

    assert.equal((await rpc('settings.set', { settings: { includeCliUsage: false } })).includeCliUsage, false);
    const desktopOnly = await rpc('dashboard');
    assert.deepEqual(desktopOnly.requests.map(r => r.source), ['app', 'app']);
    const desktopEstimate = (await rpc('quota.observe', quotaPayload)).estimates[0];
    assert.equal(desktopEstimate.observedRequests, 2);
    assert.equal(desktopEstimate.estimateTokens, null);
    const desktopSample = JSON.parse(readFileSync(join(dataDir, 'quota-samples.json'), 'utf8'))[0];
    assert.equal(desktopSample.includeCli, false);
    assert.deepEqual(desktopSample.checkpoints.map(cp => cp.observedRequests), [2]);

    await rpc('settings.reset');
    assert.equal((await rpc('dashboard')).requests.filter(r => r.source === 'cli').length, 1);
    assert.equal((await rpc('quota.observe', quotaPayload)).estimates[0].observedRequests, 3);
  } finally {
    await stop?.();
    globalThis.fetch = fetchBefore;
    if (prevEnvDir === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = prevEnvDir;
    rmSync(root, { recursive: true, force: true });
  }
});

test('CHECKPOINT (step_type=23) compaction classification, enum resolution, fork dedup, pricing, quota, and speed isolation', () => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-checkpoint-billing-'));
  const varint = value => {
    const out = [];
    let n = BigInt(value);
    do {
      let b = Number(n & 127n);
      n >>= 7n;
      if (n) b |= 128;
      out.push(b);
    } while (n);
    return Buffer.from(out);
  };
  const integer = (n, value) => Buffer.concat([varint(n * 8), varint(value)]);
  const bytesField = (n, value) => {
    const buf = Buffer.from(value);
    return Buffer.concat([varint(n * 8 + 2), varint(buf.length), buf]);
  };
  const concat = (...parts) => Buffer.concat(parts);
  try {
    const convDir = join(profile, 'conversations');
    mkdirSync(convDir, { recursive: true });
    const sec = Math.floor(Date.now() / 1000) - 600;
    const summaryPayload = bytesField(30, bytesField(5, '<summary>Compacted context summary text.</summary>'));
    const titleOnlyPayload = bytesField(30, concat(bytesField(4, 'Early Turn Title Summary'), integer(9, 1)));
    const clearedPayload = concat(integer(1, 23), integer(4, 5));

    assert.equal(classifyCheckpoint(summaryPayload, { status: 3, hasStatus: true, hasPayload: true }).isCompaction, true);
    assert.equal(classifyCheckpoint(titleOnlyPayload, { status: 3, hasStatus: true, hasPayload: true }).isCompaction, false);
    assert.equal(classifyCheckpoint(clearedPayload, { status: 5, hasStatus: true, hasPayload: true }).isCompaction, true);
    assert.equal(classifyCheckpoint(Buffer.alloc(0), { status: 3, hasStatus: true, hasPayload: true }).isCompaction, false);

    const dbPath = join(convDir, 'conv-cp.db');
    const db = new DatabaseSync(dbPath);
    try {
      db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
      // 1. Regular generation on step 1 (Gemini 4 Neon High, enum 1532, 400 out in 4s stream => 100 tok/s)
      const chat1 = concat(
        integer(3, 1532),
        bytesField(4, concat(integer(2, 5000), integer(3, 400), integer(5, 50000))),
        bytesField(11, integer(1, 2)),
        bytesField(12, integer(1, 4)),
        bytesField(20, concat(bytesField(1, 'request_id'), bytesField(2, 'gen-req-1'))),
        bytesField(21, 'Gemini 4 Neon (High)')
      );
      db.prepare('INSERT INTO gen_metadata(idx, data) VALUES (0, ?)').run(concat(bytesField(1, chat1), integer(2, 1), bytesField(4, 'conv-cp')));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (1, 15, 3, ?, ?)').run(
        concat(bytesField(1, integer(1, sec)), bytesField(8, integer(1, sec + 6))),
        Buffer.alloc(0)
      );

      // 2. Early-turn non-compaction checkpoint on step 2 (title/intent only, NO field 5; enum 1132 => Gemini 3.5 Flash High)
      const titleUsage = concat(integer(1, 1132), integer(2, 1200), integer(3, 90), bytesField(11, 'title-cp-resp-id'));
      const titleMeta = concat(bytesField(1, integer(1, sec + 8)), bytesField(8, integer(1, sec + 10)), bytesField(9, titleUsage));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (2, 23, 3, ?, ?)').run(titleMeta, titleOnlyPayload);

      // 3. Auto-compaction CHECKPOINT on step 3 (field 9 model_usage, verified enum 1530 => Gemini 4 Hydrogen High, 120s slow prefill)
      const cpUsage1 = concat(
        integer(1, 1530),
        integer(2, 377012),
        integer(3, 6029),
        bytesField(7, 'cp-req-auto'),
        integer(9, 1592),
        integer(10, 4437)
      );
      const cpMeta1 = concat(
        bytesField(1, integer(1, sec + 20)),
        bytesField(8, integer(1, sec + 140)),
        bytesField(9, cpUsage1),
        bytesField(35, 'cp-req-auto')
      );
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (3, 23, 3, ?, ?)').run(cpMeta1, summaryPayload);

      // 4. Superseded historical compaction (status = 5, cleared payload without field 30; enum 1417 => Gemini 4 Argon High)
      const cpUsageCleared = concat(integer(1, 1417), integer(2, 200000), integer(3, 3000), bytesField(7, 'cp-req-cleared'));
      const cpMetaCleared = concat(bytesField(1, integer(1, sec + 150)), bytesField(8, integer(1, sec + 230)), bytesField(9, cpUsageCleared));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (4, 23, 5, ?, ?)').run(cpMetaCleared, clearedPayload);

      // 5. Compaction with modelEnum = 0 at step 5 (BEFORE model switch at step 10!) -> resolves to preceding gen (Gemini 4 Neon High)
      const cpUsageZero = concat(integer(2, 4000), integer(3, 5000), integer(5, 400000), bytesField(7, 'cp-req-zero-enum'));
      const cpMetaZero = concat(bytesField(1, integer(1, sec + 240)), bytesField(8, integer(1, sec + 360)), bytesField(28, bytesField(2, cpUsageZero)));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (5, 23, 3, ?, ?)').run(cpMetaZero, summaryPayload);

      // 6. Model switch at step 10 to Gemini 4 Carbon High (enum 1427)
      const chat2 = concat(
        integer(3, 1427),
        bytesField(4, concat(integer(2, 2000), integer(3, 500), integer(5, 10000))),
        bytesField(11, integer(1, 1)),
        bytesField(12, integer(1, 5)),
        bytesField(20, concat(bytesField(1, 'request_id'), bytesField(2, 'gen-req-2'))),
        bytesField(21, 'Gemini 4 Carbon (High)')
      );
      db.prepare('INSERT INTO gen_metadata(idx, data) VALUES (1, ?)').run(concat(bytesField(1, chat2), integer(2, 10), bytesField(4, 'conv-cp')));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (10, 15, 3, ?, ?)').run(
        concat(bytesField(1, integer(1, sec + 370)), bytesField(8, integer(1, sec + 376))),
        Buffer.alloc(0)
      );

      // 7. Compaction at step 12 with verified enum 1402 (Claude Opus 5.5 High) + step 13 with unknown enum 9999 (falls back to preceding step 10 model)
      const cpUsageClaude = concat(integer(1, 1402), integer(2, 10000), integer(3, 1000), integer(5, 100000), bytesField(7, 'cp-req-claude'));
      const cpMetaClaude = concat(bytesField(1, integer(1, sec + 380)), bytesField(8, integer(1, sec + 410)), bytesField(9, cpUsageClaude));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (12, 23, 3, ?, ?)').run(cpMetaClaude, summaryPayload);

      const cpUsageUnknown = concat(integer(1, 9999), integer(2, 5000), integer(3, 500), bytesField(7, 'cp-req-unknown-enum'));
      const cpMetaUnknown = concat(bytesField(1, integer(1, sec + 420)), bytesField(8, integer(1, sec + 440)), bytesField(9, cpUsageUnknown));
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (13, 23, 3, ?, ?)').run(cpMetaUnknown, summaryPayload);

      // 8. Duplicate CHECKPOINT already covered by gen_metadata request_id must not double-count
      const dupMeta = concat(
        bytesField(1, integer(1, sec + 450)),
        bytesField(8, integer(1, sec + 460)),
        bytesField(9, concat(integer(1, 1532), integer(2, 1000), integer(3, 200), bytesField(7, 'gen-req-1')))
      );
      db.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (14, 23, 3, ?, ?)').run(dupMeta, summaryPayload);
    } finally {
      db.close();
    }

    // Forked DB carrying the same cleared compaction request_id -> must dedup in usageDashboard
    const forkDbPath = join(convDir, 'conv-cp-fork.db');
    const forkDb = new DatabaseSync(forkDbPath);
    try {
      forkDb.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
      const cpUsageCleared = concat(integer(1, 1417), integer(2, 200000), integer(3, 3000), bytesField(7, 'cp-req-cleared'));
      const cpMetaCleared = concat(bytesField(1, integer(1, sec + 150)), bytesField(8, integer(1, sec + 230)), bytesField(9, cpUsageCleared));
      forkDb.prepare('INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (4, 23, 5, ?, ?)').run(cpMetaCleared, clearedPayload);
    } finally {
      forkDb.close();
    }

    const parsedDb = readDatabase(profile, 'conv-cp', { force: true });
    assert.equal(parsedDb.generations.length, 2, 'CHECKPOINT calls must not pollute generations');
    // Step 2 (title-only) is NOT a compaction, so only steps 3, 4, 5, 12, 13, 14 are compaction steps
    assert.deepEqual(parsedDb.checkpointSteps, [3, 4, 5, 12, 13, 14]);
    assert.equal(parsedDb.checkpointRequests.length, 6);
    assert.equal(parsedDb.checkpointRequests[0].isCompaction, false);
    assert.equal(parsedDb.checkpointRequests[0].modelName, 'Gemini 3.5 Flash (High)');
    assert.equal(parsedDb.checkpointRequests[0].requestId, 'title-cp-resp-id');
    assert.equal(parsedDb.checkpointRequests[1].isCompaction, true);
    assert.equal(parsedDb.checkpointRequests[1].modelName, 'Gemini Hydrogen (High)');
    assert.equal(parsedDb.checkpointRequests[1].durationMs, 120000);
    assert.equal(parsedDb.checkpointRequests[2].isCompaction, true);
    assert.equal(parsedDb.checkpointRequests[2].modelName, 'Gemini Argon (High)');
    assert.equal(parsedDb.checkpointRequests[3].modelName, 'Gemini 4 Neon (High)', 'modelEnum=0 resolves from immediately preceding gen, not generations.at(-1)');
    assert.equal(parsedDb.checkpointRequests[4].modelName, 'Claude Opus 5.5 (High)');
    assert.equal(parsedDb.checkpointRequests[5].modelName, 'Gemini 4 Carbon (High)', 'unknown enum resolves from immediately preceding gen');

    const dash = usageDashboard(profile, { includeCli: false, force: true });
    // 2 generations + 6 unique checkpoint requests (forked cp-req-cleared deduped!)
    assert.equal(dash.totalRequests, 8);
    const titleEvt = dash.requests.find(r => r.id === 'title-cp-resp-id');
    const cpAuto = dash.requests.find(r => r.id === 'cp-req-auto');
    const cpZero = dash.requests.find(r => r.id === 'cp-req-zero-enum');
    const cpClaude = dash.requests.find(r => r.id === 'cp-req-claude');
    assert.equal(titleEvt.kind, 'checkpoint');
    assert.equal(titleEvt.role, 'checkpoint');
    assert.equal(cpAuto.kind, 'compaction');
    assert.equal(cpAuto.role, 'compaction');
    assert.equal(cpAuto.tpsMode, 'whole');
    assert.equal(cpAuto.ttftMs, null);
    assert.equal(cpAuto.durationMs, 120000);
    assert.equal(cpZero.cacheHitPercent, 99);

    const pricing = createPricingStore(join(profile, 'plugin_data', 'agy-powertools')).get();
    const autoCost = estimateCost(cpAuto, pricing.rates, { pricingMode: 'standard' });
    const zeroCost = estimateCost(cpZero, pricing.rates, { pricingMode: 'standard' });
    const claudeCost = estimateCost(cpClaude, pricing.rates, { pricingMode: 'standard' });
    assert.ok(Math.abs(autoCost - (377012 * 1.5 + 6029 * 7.5) / 1e6) < 1e-9);
    assert.ok(Math.abs(zeroCost - (4000 * 3 + 400000 * 0.15 + 5000 * 15) / 1e6) < 1e-9);
    assert.ok(Math.abs(claudeCost - (10000 * 4 + 100000 * 0.2 + 1000 * 20) / 1e6) < 1e-9);

    // Overview summarizeRequests includes compaction tokens & cost, while protecting avgTps / peakTps
    const pricedReqs = dash.requests.map(r => ({ ...r, costUsd: estimateCost(r, pricing.rates, { pricingMode: 'standard' }) }));
    const summary = summarizeRequests(pricedReqs, { start: (sec - 10) * 1000, end: (sec + 600) * 1000 });
    const neonStats = summary.models.find(m => m.id === 'gemini-neon');
    assert.equal(neonStats.requests, 2, 'Neon includes both regular generation and zero-enum compaction');
    assert.equal(neonStats.inputTokens, 5000 + 4000);
    assert.equal(neonStats.cacheReadTokens, 50000 + 400000);
    assert.equal(neonStats.outputTokens, 400 + 5000);
    // Slow 120s compaction (41.7 tok/s) must NOT drag down Neon's 100 tok/s decode avgTps or peakTps
    assert.equal(neonStats.avgTps, 100);
    assert.equal(neonStats.peakTps, 100);
    const hydrogenStats = summary.models.find(m => m.id === 'gemini-hydrogen');
    assert.equal(hydrogenStats.requests, 1);
    assert.equal(hydrogenStats.avgTps, null, 'compaction-only model has null decode avgTps');
    assert.equal(hydrogenStats.peakTps, null, 'compaction-only model has null decode peakTps');
    assert.equal(robustPeakTps([cpAuto]), null);

    // Quota tracker includes compaction requests and cost in observations
    const quota = createQuotaTracker(join(profile, 'plugin_data', 'agy-powertools'));
    const obs = quota.observe(
      [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.9, resetTimeMs: (sec + 3600) * 1000 }] }],
      dash.requests,
      pricing.rates,
      (sec + 500) * 1000,
      'user@example.com',
      { pricingMode: 'standard' }
    );
    // The unpriced Flash checkpoint still counts toward the Gemini pool alongside the two generations and four Gemini compactions.
    assert.equal(obs.estimates[0].observedRequests, 7);
    assert.ok(obs.estimates[0].estimateTokens > 0);
    assert.equal(obs.estimates[0].estimateUsd, null);
    assert.ok(obs.estimates[0].observedCostUsd > autoCost + zeroCost);

    // Cache anomaly guard: genuine compaction resets baseline; non-compaction checkpoint does NOT reset baseline
    const base = 1_700_000_000_000;
    const compactAnomalies = annotateCacheAnomalies([
      { id: 'pre-warm', conversationId: 'c-cp', model: 'Gemini 4 Neon (High)', timestampMs: base, inputTokens: 2000, cacheReadTokens: 400000, outputTokens: 300, status: 'success' },
      { id: 'cp-1', conversationId: 'c-cp', model: 'Gemini 4 Neon (High)', kind: 'compaction', role: 'compaction', timestampMs: base + 20_000, inputTokens: 380000, cacheReadTokens: 0, outputTokens: 5000, status: 'success' },
      { id: 'post-1', conversationId: 'c-cp', model: 'Gemini 4 Neon (High)', timestampMs: base + 40_000, inputTokens: 30000, cacheReadTokens: 0, outputTokens: 400, status: 'success' }
    ]);
    assert.equal(compactAnomalies.size, 0);

    const nonCompactAnomalies = annotateCacheAnomalies([
      { id: 'pre-warm', conversationId: 'c-ncp', model: 'Gemini 4 Neon (High)', timestampMs: base, inputTokens: 2000, cacheReadTokens: 100000, outputTokens: 300, status: 'success' },
      { id: 'title-cp', conversationId: 'c-ncp', model: 'Gemini 4 Neon (High)', kind: 'checkpoint', role: 'checkpoint', timestampMs: base + 10_000, inputTokens: 5000, cacheReadTokens: 0, outputTokens: 80, status: 'success' },
      { id: 'real-drop', conversationId: 'c-ncp', model: 'Gemini 4 Neon (High)', timestampMs: base + 30_000, inputTokens: 102000, cacheReadTokens: 0, outputTokens: 400, status: 'success' }
    ]);
    assert.equal(nonCompactAnomalies.has('title-cp'), false, 'non-compaction checkpoint is not flagged itself');
    assert.equal(nonCompactAnomalies.get('real-drop')?.kind, 'cleared', 'non-compaction checkpoint must not reset conversation cache baseline');
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test('workspace metadata extraction handles file/vscode-remote URIs, Windows paths, malformed protobuf, checkpoints, and legacy cache rescan', async () => {
  const { parseWorkspaceUri, decodeWorkspaceMetadata } = await import('../lib/database.mjs');
  const { distributionProjects, projectIdentity, summarizeProjects } = await import('../lib/analytics.mjs');

  // URI normalization edge cases
  assert.deepEqual(parseWorkspaceUri('file:///work/projects/agy-powertools'), {
    name: 'agy-powertools',
    path: '/work/projects/agy-powertools'
  });
  assert.deepEqual(parseWorkspaceUri('file://localhost/work/projects/agy-powertools/'), {
    name: 'agy-powertools',
    path: '/work/projects/agy-powertools'
  });
  assert.deepEqual(parseWorkspaceUri('file:///C:/work/dev/my%20app/'), {
    name: 'my app',
    path: 'C:/work/dev/my app'
  });
  assert.deepEqual(parseWorkspaceUri('file:///c%3A/work/dev/My%20Repo'), {
    name: 'My Repo',
    path: 'c:/work/dev/My Repo'
  });
  assert.deepEqual(parseWorkspaceUri('file:///C:/'), {
    name: 'C:',
    path: 'C:'
  });
  assert.deepEqual(parseWorkspaceUri('vscode-remote://ssh-remote+buildbox/srv/code/backend/'), {
    name: 'backend',
    path: '/srv/code/backend'
  });
  assert.deepEqual(parseWorkspaceUri('vscode-remote://wsl%2BUbuntu/home/dev/my%20app'), {
    name: 'my app',
    path: '/home/dev/my app'
  });
  assert.equal(parseWorkspaceUri('vscode-remote://ssh-remote+buildbox'), null);
  assert.deepEqual(parseWorkspaceUri('file:///work/bad%ZZ/repo'), {
    name: 'repo',
    path: '/work/bad%ZZ/repo'
  });
  assert.deepEqual(parseWorkspaceUri('D:\\work\\dev\\repo\\'), {
    name: 'repo',
    path: 'D:/work/dev/repo'
  });
  assert.deepEqual(parseWorkspaceUri('file:///'), { name: '/', path: '/' });
  assert.equal(parseWorkspaceUri('file://'), null);
  assert.equal(parseWorkspaceUri(''), null);
  assert.equal(parseWorkspaceUri('   '), null);
  assert.equal(parseWorkspaceUri(null), null);

  // Protobuf encoding/decoding edge cases
  const varint = value => {
    const out = [];
    let n = BigInt(value);
    do {
      let b = Number(n & 127n);
      n >>= 7n;
      if (n) b |= 128;
      out.push(b);
    } while (n);
    return Buffer.from(out);
  };
  const bytesField = (fieldNum, val) => {
    const bytes = Buffer.isBuffer(val) ? val : Buffer.from(val, 'utf8');
    return Buffer.concat([varint((fieldNum << 3) | 2), varint(bytes.length), bytes]);
  };
  const intField = (fieldNum, val) => Buffer.concat([varint(fieldNum << 3), varint(val)]);

  const wsPrimary = bytesField(1, 'file:///work/projects/demo-repo');
  const rootPrimary = bytesField(1, wsPrimary);
  assert.deepEqual(decodeWorkspaceMetadata(rootPrimary), {
    name: 'demo-repo',
    path: '/work/projects/demo-repo'
  });

  // Fallback to workspace field 2 when field 1 is absent
  const rootFallback = bytesField(1, bytesField(2, 'vscode-remote://ssh-remote+box/srv/fallback-app'));
  assert.deepEqual(decodeWorkspaceMetadata(rootFallback), {
    name: 'fallback-app',
    path: '/srv/fallback-app'
  });

  // Malformed first entry or wrong wire type skips safely to valid subsequent entry
  const rootMixed = Buffer.concat([
    intField(1, 42),
    bytesField(1, Buffer.from([0xff, 0xff, 0xff])),
    bytesField(1, wsPrimary)
  ]);
  assert.deepEqual(decodeWorkspaceMetadata(rootMixed), {
    name: 'demo-repo',
    path: '/work/projects/demo-repo'
  });

  assert.equal(decodeWorkspaceMetadata(Buffer.from([0xff, 0x80, 0x80])), null);
  assert.equal(decodeWorkspaceMetadata(Buffer.alloc(0)), null);
  assert.equal(decodeWorkspaceMetadata(null), null);

  // End-to-end DB reading, checkpoint propagation, missing/malformed table tolerance, and v2 -> v3 cache invalidation
  const profile = mkdtempSync(join(tmpdir(), 'agy-proj-meta-'));
  const otherProfile = mkdtempSync(join(tmpdir(), 'agy-proj-other-'));
  try {
    const sec = Math.floor(Date.now() / 1000) - 600;
    const dbWithMeta = writeSyntheticConversationDb(profile, 'conv-proj', { requestId: 'req-proj-1', inTok: 120, sec });
    const db = new DatabaseSync(dbWithMeta);
    try {
      db.exec('CREATE TABLE trajectory_metadata_blob (id TEXT PRIMARY KEY DEFAULT "main", data BLOB)');
      db.prepare('INSERT INTO trajectory_metadata_blob (id, data) VALUES (?, ?)').run('main', rootPrimary);
      // Add a CHECKPOINT step to verify projectName/projectPath attach to checkpointEvents as well
      const cpUsage = Buffer.concat([intField(1, 1530), intField(2, 500), intField(3, 100), bytesField(7, 'req-proj-cp')]);
      const cpMeta = Buffer.concat([bytesField(1, intField(1, sec + 10)), bytesField(8, intField(1, sec + 15)), bytesField(9, cpUsage)]);
      db.prepare('INSERT INTO steps (idx, step_type, metadata) VALUES (2, 23, ?)').run(cpMeta);
    } finally {
      db.close();
    }

    const dbNoTable = writeSyntheticConversationDb(profile, 'conv-legacy', { requestId: 'req-legacy-1', inTok: 80, sec: sec + 20 });
    const dbBadBlob = writeSyntheticConversationDb(profile, 'conv-corrupt-meta', { requestId: 'req-bad-1', inTok: 60, sec: sec + 30 });
    const badConn = new DatabaseSync(dbBadBlob);
    try {
      badConn.exec('CREATE TABLE trajectory_metadata_blob (id TEXT PRIMARY KEY DEFAULT "main", data BLOB)');
      badConn.prepare('INSERT INTO trajectory_metadata_blob (id, data) VALUES (?, ?)').run('main', Buffer.from([0xff, 0xff, 0x80]));
    } finally {
      badConn.close();
    }

    // Seed a stale v2 db-events-cache matching current stamps but lacking project metadata
    const stampOf = p => {
      const s = statSync(p);
      return `${s.mtimeMs}:${s.size}|`;
    };
    const pluginDataDir = join(profile, 'plugin_data', 'agy-powertools');
    mkdirSync(pluginDataDir, { recursive: true });
    const dbCachePath = join(pluginDataDir, 'db-events-cache.json');
    writeFileSync(dbCachePath, JSON.stringify({
      version: 3,
      files: {
        'conv-proj.db': {
          stamp: stampOf(dbWithMeta),
          events: [{
            id: 'stale-v3-cached-event',
            conversationId: 'conv-proj',
            timestampMs: sec * 1000,
            model: 'Gemini 4 Carbon (High)',
            inputTokens: 120,
            cacheReadTokens: 0,
            outputTokens: 10,
            retryErrors: [],
            status: 'success',
            error: ''
          }]
        }
      }
    }));

    // Cold load must reject the previous event cache and rescan SQLite.
    usageDashboard(otherProfile, { includeCli: false });
    const dash = usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    assert.equal(dash.requests.some(r => r.id === 'stale-v3-cached-event'), false);

    const genEvt = dash.requests.find(r => r.id === 'req-proj-1');
    const cpEvt = dash.requests.find(r => r.id === 'req-proj-cp');
    const legacyEvt = dash.requests.find(r => r.id === 'req-legacy-1');
    const badEvt = dash.requests.find(r => r.id === 'req-bad-1');
    assert.equal(genEvt.projectName, 'demo-repo');
    assert.equal(genEvt.projectPath, '/work/projects/demo-repo');
    assert.equal(cpEvt.projectName, 'demo-repo');
    assert.equal(cpEvt.projectPath, '/work/projects/demo-repo');
    assert.equal(legacyEvt.projectName, '');
    assert.equal(legacyEvt.projectPath, '');
    assert.equal(badEvt.projectName, '');
    assert.equal(badEvt.projectPath, '');

    // Verify re-exported analytics helpers agree on the dashboard events
    const projStats = summarizeProjects(dash.requests);
    assert.equal(projStats.length, 2);
    assert.equal(projStats[0].id, '/work/projects/demo-repo');
    assert.equal(projStats[0].requests, 2);
    assert.equal(projStats[1].unassigned, true);
    assert.equal(distributionProjects(projStats, 5).length, 2);
    assert.equal(projectIdentity(genEvt).id, '/work/projects/demo-repo');

    // Verify that the rebuilt cache retains project fields.
    const persisted = JSON.parse(readFileSync(dbCachePath, 'utf8'));
    assert.equal(persisted.version, 4);
    assert.equal(persisted.files['conv-proj.db'].events[0].projectName, 'demo-repo');
    assert.equal(persisted.files['conv-proj.db'].events[0].projectPath, '/work/projects/demo-repo');
    assert.equal(readDatabase(profile, 'conv-legacy', { force: true }).workspace, null);
  } finally {
    rmSync(profile, { recursive: true, force: true });
    rmSync(otherProfile, { recursive: true, force: true });
  }
});

test('usageDashboard drains chunked DB and archive writes and preserves newer snapshots', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-async-harden-'));
  const otherProfile = mkdtempSync(join(tmpdir(), 'agy-async-harden-other-'));
  const pluginDataDir = join(profile, 'plugin_data', 'agy-powertools');
  const readDbCache = () => JSON.parse(readFileSync(join(pluginDataDir, 'db-events-cache.json'), 'utf8'));
  const readArchive = () => JSON.parse(readFileSync(join(pluginDataDir, 'usage-history-cache.json'), 'utf8'));
  const options = { includeCli: false, maxAgeMs: 0 };
  const scan = opts => usageDashboard(profile, { ...options, ...opts });
  let now = Date.now();
  const baseSec = Math.floor(now / 1000) - 3600;
  t.mock.method(Date, 'now', () => now);
  function addBatch(start, count = 10) {
    for (let i = start; i < start + count; i++) {
      const sec = baseSec + 10 + i;
      const path = writeSyntheticConversationDb(profile, `conv-batch-${i}`, { requestId: `req-batch-${i}`, inTok: 200 + i, sec });
      utimesSync(path, sec, sec);
    }
  }
  try {
    const seedDb = writeSyntheticConversationDb(profile, 'conv-seed', { requestId: 'req-seed', inTok: 100, sec: baseSec });
    utimesSync(seedDb, baseSec, baseSec);
    assert.equal(scan().totalRequests, 1);

    // Switching profiles invalidates a write scheduled in the current turn.
    addBatch(0);
    assert.equal(scan().totalRequests, 11);
    usageDashboard(otherProfile, options);
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    assert.equal(readDbCache().version, 4);
    assert.deepEqual(Object.keys(readDbCache().files), ['conv-seed.db']);

    addBatch(10, 40);
    assert.equal(scan().totalRequests, 51);
    assert.equal(Object.keys(readDbCache().files).length, 1);
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    assert.equal(Object.keys(readDbCache().files).length, 51);
    assert.equal(readDbCache().files['conv-batch-49.db'].events[0].id, 'req-batch-49');

    // Schedule A, publish B synchronously, and queue C before A has finished.
    now += 301_000;
    addBatch(50);
    scan();
    assert.equal(Object.keys(readDbCache().files).length, 51);
    assert.equal(readArchive().some(event => event.id === 'req-batch-59'), false);
    writeSyntheticConversationDb(profile, 'conv-seed', { requestId: 'req-seed-forced', inTok: 999, sec: baseSec });
    utimesSync(seedDb, baseSec, baseSec);
    scan({ force: true });
    assert.equal(readDbCache().files['conv-seed.db'].events[0].id, 'req-seed-forced');
    assert.equal(readArchive().some(event => event.id === 'req-seed-forced'), true);
    now += 301_000;
    addBatch(60);
    assert.equal(scan().totalRequests, 71);
    assert.equal(Object.keys(readDbCache().files).length, 61);
    assert.equal(readArchive().some(event => event.id === 'req-batch-69'), false);
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    const afterForceRace = readDbCache();
    assert.equal(Object.keys(afterForceRace.files).length, 71);
    assert.equal(afterForceRace.files['conv-seed.db'].events[0].inputTokens, 999);
    assert.equal(afterForceRace.files['conv-batch-69.db'].events[0].id, 'req-batch-69');
    assert.equal(readArchive().some(event => event.id === 'req-batch-69'), true);

    // A later change below the batch threshold remains dirty when an older snapshot commits.
    addBatch(70);
    scan();
    addBatch(80, 1);
    scan();
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    assert.equal(readDbCache().files['conv-batch-80.db'], undefined);
    now += 301_000;
    scan();
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    assert.equal(readDbCache().files['conv-batch-80.db'].events[0].id, 'req-batch-80');
    assert.deepEqual(readdirSync(pluginDataDir).filter(name => name.endsWith('.tmp')), []);

    // Preserve a DB deleted before its events reached the history cache.
    addBatch(81, 1);
    scan();
    rmSync(join(profile, 'conversations', 'conv-batch-81.db'));
    assert.equal(scan().requests.some(r => r.id === 'req-batch-81'), true);
    usageDashboard(otherProfile, options);
    assert.equal(scan().requests.some(r => r.id === 'req-batch-81'), true);

    const mainSrc = readFileSync(new URL('../sidecars/inspector/main.mjs', import.meta.url), 'utf8');
    assert.match(mainSrc, /destroyProxyPools\(\);\s*await flushPendingAnalyticsWrites\(\{ timeoutMs: 2000 \}\)/);
    assert.match(mainSrc, /serveRuntime\([\s\S]*stop:\s*stopWithFlush/);
  } finally {
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    rmSync(profile, { recursive: true, force: true });
    rmSync(otherProfile, { recursive: true, force: true });
  }
});


test('empty WAL touch and removal preserve SQLite caches and legacy disk stamps', t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-empty-wal-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const id = 'cold-wal';
  const sec = Math.floor(Date.now() / 1000) - 3 * 86400;
  const path = writeSyntheticConversationDb(profile, id, { requestId: 'sqlite', inTok: 120, sec });
  const walPath = `${path}-wal`;
  utimesSync(path, sec, sec);
  const stat = statSync(path);
  const cacheDir = join(profile, 'plugin_data', 'agy-powertools');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(join(cacheDir, 'db-events-cache.json'), JSON.stringify({ version: 4, files: {
    [`${id}.db`]: { stamp: `${stat.mtimeMs}:${stat.size}|${sec * 1000}:0`, events: [{
      id: 'legacy', conversationId: id, timestampMs: sec * 1000, source: 'app', retryErrors: []
    }] }
  } }));
  const initial = readDatabase(profile, id);
  const stamp = conversationStateFilesStamp(id, profile);
  const dash = () => usageDashboard(profile, { includeCli: false, refreshActive: true });
  assert.equal(dash().requests[0]?.id, 'legacy');
  writeFileSync(walPath, '');
  utimesSync(walPath, sec + 20, sec + 20);
  assert.equal(readDatabase(profile, id), initial);
  assert.equal(conversationStateFilesStamp(id, profile), stamp);
  assert.equal(dash().requests[0]?.id, 'legacy');
  rmSync(walPath);
  assert.equal(dash().requests[0]?.id, 'legacy');

  const writer = new DatabaseSync(path);
  try {
    writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;');
    const newerPath = writeSyntheticConversationDb(join(profile, 'second'), id, { requestId: 'from-wal', inTok: 222, sec });
    const newer = new DatabaseSync(newerPath, { readOnly: true });
    try {
      const { data } = newer.prepare('SELECT data FROM gen_metadata WHERE idx=0').get();
      writer.prepare('UPDATE gen_metadata SET data=? WHERE idx=0').run(data);
    } finally { newer.close(); }
    assert.ok(statSync(walPath).size > 0);
    assert.notEqual(conversationStateFilesStamp(id, profile), stamp);
    assert.equal(dash().requests[0]?.id, 'from-wal');
    writer.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    assert.equal(statSync(walPath).size, 0);
    assert.equal(conversationStateFilesStamp(id, profile).split('|')[2], '0:0');
    assert.equal(dash().requests[0]?.id, 'from-wal');
    assert.equal(dash().requests[0]?.source, 'app');
  } finally { writer.close(); }
});

test('unknown WAL stats bypass cached events and omit that database from disk writes', t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-unknown-wal-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const id = 'busy-wal';
  const sec = Math.floor(Date.now() / 1000) - 60;
  const path = writeSyntheticConversationDb(profile, id, { requestId: 'fresh', inTok: 120, sec });
  writeSyntheticConversationDb(profile, 'other', { requestId: 'other', inTok: 120, sec });
  const cacheDir = join(profile, 'plugin_data', 'agy-powertools');
  const cachePath = join(cacheDir, 'db-events-cache.json');
  mkdirSync(cacheDir, { recursive: true });
  const stat = statSync(path);
  writeFileSync(cachePath, JSON.stringify({ version: 4, files: {
    [`${id}.db`]: { stamp: `${stat.mtimeMs}:${stat.size}|`, events: [{
      id: 'sentinel', conversationId: id, timestampMs: sec * 1000, source: 'app', retryErrors: []
    }] }
  } }));
  assert.equal(usageDashboard(profile, { includeCli: false }).requests.find(r => r.conversationId === id)?.id, 'sentinel');
  const initial = readDatabase(profile, id);
  const statSyncOriginal = fs.statSync;
  let code = 'EACCES';
  const mock = t.mock.method(fs, 'statSync', (file, ...args) => {
    if (file === `${path}-wal`) throw Object.assign(new Error(code), { code });
    return statSyncOriginal(file, ...args);
  });
  syncBuiltinESMExports();
  try {
    const previousStamp = conversationStateFilesStamp(id, profile);
    assert.notEqual(readDatabase(profile, id), initial);
    const dashboard = usageDashboard(profile, { includeCli: false, maxAgeMs: 0 });
    assert.equal(dashboard.requests.find(r => r.conversationId === id)?.id, 'fresh');
    code = 'EIO';
    assert.notEqual(conversationStateFilesStamp(id, profile), previousStamp);
    assert.equal(usageDashboard(profile, { includeCli: false, force: true }).requests.find(r => r.conversationId === id)?.source, 'app');
    const { files } = JSON.parse(readFileSync(cachePath, 'utf8'));
    assert.ok(files['other.db']);
    assert.equal(files[`${id}.db`], undefined);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});

for (const [field, corrected] of [
  ['responseModel', 'carbon-b'],
  ['thinkingTokens', 20],
  ['responseTokens', 70],
  ['retryErrors', ['timeout', '503']]
]) {
  test(`refreshActive keeps a correction to ${field} with unchanged request totals`, t => {
    const profile = mkdtempSync(join(tmpdir(), 'agy-refresh-correction-'));
    t.after(() => rmSync(profile, { recursive: true, force: true }));
    const sec = Math.floor(Date.now() / 1000) - 60;
    const seed = {
      requestId: 'request', inTok: 300, outTok: 100, sec,
      responseModel: 'carbon-a', thinkingTokens: 10, responseTokens: 60, retryErrors: ['timeout', '429']
    };
    const write = row => utimesSync(writeSyntheticConversationDb(profile, 'active', row), sec, sec);
    const scan = refreshActive => usageDashboard(profile, { includeCli: false, maxAgeMs: 0, refreshActive, scanProcesses: false });
    write(seed);
    assert.deepEqual(scan(false).requests[0][field], seed[field]);
    write({ ...seed, [field]: corrected });
    const fresh = scan(true);
    assert.deepEqual(fresh.requests[0][field], corrected);
    if (field === 'retryErrors') assert.deepEqual(fresh.errors.map(row => row.error), corrected);
    assert.equal(scan(false).requests[0], fresh.requests[0]);
    assert.equal(scan(true).requests[0], fresh.requests[0]);
  });
}

test('refreshActive fills missing routing metadata from a previously cached database', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-refresh-legacy-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const sec = Math.floor(now / 1000) - 60;
  const options = { includeCli: false, maxAgeMs: 0, scanProcesses: false };
  writeSyntheticConversationDb(profile, 'active', { requestId: 'request', inTok: 300, sec, responseModel: 'carbon-b' });
  usageDashboard(profile, options);
  const path = join(profile, 'plugin_data', 'agy-powertools', 'db-events-cache.json');
  const cached = JSON.parse(readFileSync(path, 'utf8'));
  delete cached.files['active.db'].events[0].responseModel;
  writeFileSync(path, JSON.stringify(cached));
  usageDashboard(join(profile, 'other'), options);
  assert.equal(usageDashboard(profile, options).requests[0].responseModel, undefined);
  now += 301_000;
  const refreshed = usageDashboard(profile, { ...options, refreshActive: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  assert.equal(refreshed.requests[0].responseModel, 'carbon-b');
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).files['active.db'].events[0].responseModel, 'carbon-b');
});

test('refreshActive skips redundant db-events-cache dirty flushes and reuses cached event arrays when active conversation events are unchanged', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-refresh-unchanged-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const id = 'active-unchanged';
  const sec = Math.floor(Date.now() / 1000);
  writeSyntheticConversationDb(profile, id, { requestId: 'req-1', inTok: 500, outTok: 80, sec });
  const cachePath = join(profile, 'plugin_data', 'agy-powertools', 'db-events-cache.json');

  const initial = usageDashboard(profile, { includeCli: false, force: true });
  assert.equal(initial.requests.length, 1);
  const initialCacheMtime = statSync(cachePath).mtimeMs;
  const cachedReqId = initial.requests[0].id;

  await new Promise(r => setTimeout(r, 25));
  const refreshed = usageDashboard(profile, { includeCli: false, maxAgeMs: 0, refreshActive: true });
  await flushPendingAnalyticsWrites();
  assert.equal(refreshed.requests.length, 1);
  assert.equal(refreshed.requests[0].id, cachedReqId);
  assert.equal(statSync(cachePath).mtimeMs, initialCacheMtime);
});

test('Issue #617: idle polling across multiple 5-minute intervals and unchanged WAL ticks skip rewriting usage-history-cache.json and db-events-cache.json', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-idle-write-amp-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const id = 'idle-conv';
  const sec = Math.floor(now / 1000) - 120;
  writeSyntheticConversationDb(profile, id, { requestId: 'req-idle-1', inTok: 400, outTok: 60, sec });

  const pluginDataDir = join(profile, 'plugin_data', 'agy-powertools');
  const archivePath = join(pluginDataDir, 'usage-history-cache.json');
  const dbCachePath = join(pluginDataDir, 'db-events-cache.json');
  const walPath = join(profile, 'conversations', `${id}.db-wal`);
  const options = { includeCli: false, maxAgeMs: 0, scanProcesses: false };

  // Cold scan builds initial caches.
  assert.equal(usageDashboard(profile, options).requests.length, 1);
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  const initialArchiveMtime = statSync(archivePath).mtimeMs;
  const initialDbCacheMtime = statSync(dbCachePath).mtimeMs;

  // Advance across three 5-minute intervals while idle (including WAL stamp ticks with unchanged events).
  for (let i = 1; i <= 3; i++) {
    await new Promise(r => setTimeout(r, 20));
    now += 310_000;
    writeFileSync(walPath, Buffer.alloc(32 + i, i));
    const idleRes = usageDashboard(profile, { ...options, refreshActive: true });
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    assert.equal(idleRes.requests.length, 1);
    assert.equal(statSync(archivePath).mtimeMs, initialArchiveMtime, `usage-history-cache.json must not rewrite on idle cycle ${i}`);
    assert.equal(statSync(dbCachePath).mtimeMs, initialDbCacheMtime, `db-events-cache.json must not rewrite on unchanged WAL cycle ${i}`);
  }

  // Once a real new event arrives and 5 minutes pass, both caches flush once and then go idle again.
  await new Promise(r => setTimeout(r, 20));
  writeSyntheticConversationDb(profile, id, { requestId: 'req-idle-2', inTok: 900, outTok: 120, sec: Math.floor(now / 1000) });
  now += 310_000;
  const updated = usageDashboard(profile, { ...options, refreshActive: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  assert.equal(updated.requests[0].id, 'req-idle-2');
  const updatedArchiveMtime = statSync(archivePath).mtimeMs;
  const updatedDbCacheMtime = statSync(dbCachePath).mtimeMs;
  assert.notEqual(updatedArchiveMtime, initialArchiveMtime);
  assert.notEqual(updatedDbCacheMtime, initialDbCacheMtime);

  await new Promise(r => setTimeout(r, 20));
  now += 310_000;
  usageDashboard(profile, { ...options, refreshActive: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  assert.equal(statSync(archivePath).mtimeMs, updatedArchiveMtime);
  assert.equal(statSync(dbCachePath).mtimeMs, updatedDbCacheMtime);
});

test('saveDbEventsCache deduplicates unchanged forced writes via SHA-256 hash without pinning raw JSON', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-db-hash-dedup-'));
  t.after(async () => {
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    rmSync(profile, { recursive: true, force: true });
  });
  const sec = Math.floor(Date.now() / 1000) - 600;
  const dbPath = writeSyntheticConversationDb(profile, 'hash-dedup', { requestId: 'req-hash-1', inTok: 100, sec });
  const cachePath = join(profile, 'plugin_data', 'agy-powertools', 'db-events-cache.json');
  const options = { includeCliUsage: false, includeT3Acp: false, includeOrcaAcp: false, includeExternalAcp: false, maxAgeMs: 0 };

  usageDashboard(profile, { ...options, force: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  assert.equal(existsSync(cachePath), true);
  const firstStat = statSync(cachePath);

  await new Promise(r => setTimeout(r, 30));
  usageDashboard(profile, { ...options, force: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  const secondStat = statSync(cachePath);
  assert.equal(secondStat.mtimeMs, firstStat.mtimeMs);
  assert.equal(secondStat.ino, firstStat.ino);

  writeSyntheticConversationDb(profile, 'hash-dedup', { requestId: 'req-hash-2', inTok: 200, sec: sec + 10 });
  utimesSync(dbPath, sec + 10, sec + 10);
  await new Promise(r => setTimeout(r, 30));
  usageDashboard(profile, { ...options, force: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  const thirdStat = statSync(cachePath);
  assert.notEqual(thirdStat.mtimeMs, firstStat.mtimeMs);
  assert.equal(JSON.parse(readFileSync(cachePath, 'utf8')).files['hash-dedup.db'].events[0].id, 'req-hash-2');
});

test('SQLite cold index hydrates after eviction and invalidates when db-events-cache.json changes externally', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-sqlite-cold-'));
  t.after(async () => {
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    rmSync(profile, { recursive: true, force: true });
  });
  const nowSec = Math.floor(Date.now() / 1000);
  const oldSec = nowSec - 30 * 86400;
  const recentSec = nowSec - 3600;
  writeSyntheticConversationDb(profile, 'conv-old', { requestId: 'req-old-30d', inTok: 111, sec: oldSec });
  writeSyntheticConversationDb(profile, 'conv-new', { requestId: 'req-new-1h', inTok: 222, sec: recentSec });
  const cacheDir = join(profile, 'plugin_data', 'agy-powertools');
  const sqlitePath = join(cacheDir, 'db-events-index.sqlite');
  const jsonPath = join(cacheDir, 'db-events-cache.json');
  const archivePath = join(cacheDir, 'usage-history-cache.json');
  const options = { includeCliUsage: false, includeT3Acp: false, includeOrcaAcp: false, includeExternalAcp: false, maxAgeMs: 0 };

  const full = usageDashboard(profile, { ...options, force: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  assert.equal(existsSync(sqlitePath), true);
  assert.equal(full.requests.length, 2);

  // Evict in-memory caches and verify cold window query skips old conversation without corrupting archive
  evictAnalyticsIdleCaches();
  const windowed = usageDashboard(profile, { ...options, sinceMs: (nowSec - 10 * 86400) * 1000 });
  assert.deepEqual(windowed.requests.map(r => r.id), ['req-new-1h']);
  const fullAfterWindow = usageDashboard(profile, { ...options });
  assert.deepEqual(fullAfterWindow.requests.map(r => r.id).sort(), ['req-new-1h', 'req-old-30d']);
  assert.equal(existsSync(archivePath), true);

  // Externally edit db-events-cache.json and verify jsonStamp mismatch re-hydrates SQLite cleanly
  const raw = JSON.parse(readFileSync(jsonPath, 'utf8'));
  raw.files['conv-new.db'].events[0].inputTokens = 777;
  writeFileSync(jsonPath, JSON.stringify(raw));
  const bumpedMtime = Date.now() / 1000 + 2;
  utimesSync(jsonPath, bumpedMtime, bumpedMtime);

  // Switch cache key to simulate a fresh process cold start
  usageDashboard(join(profile, 'unused-reset'), { ...options });
  const reloaded = usageDashboard(profile, { ...options });
  const newReq = reloaded.requests.find(r => r.id === 'req-new-1h');
  assert.equal(newReq?.inputTokens, 777);
});

test('sqliteOnly mode migrates legacy JSON once, never rewrites JSON on updates, and archives deleted DBs into SQLite', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-sqlite-only-'));
  t.after(async () => {
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    rmSync(profile, { recursive: true, force: true });
  });
  const nowSec = Math.floor(Date.now() / 1000);
  writeSyntheticConversationDb(profile, 'conv-a', { requestId: 'req-a1', inTok: 100, sec: nowSec - 600 });
  const cacheDir = join(profile, 'plugin_data', 'agy-powertools');
  const jsonPath = join(cacheDir, 'db-events-cache.json');
  const archivePath = join(cacheDir, 'usage-history-cache.json');
  const options = { includeCliUsage: false, includeT3Acp: false, includeOrcaAcp: false, includeExternalAcp: false, maxAgeMs: 0 };

  // Seed legacy JSON caches first
  usageDashboard(profile, { ...options, force: true });
  await flushPendingAnalyticsWrites({ timeoutMs: 0 });
  const initJsonMtime = statSync(jsonPath).mtimeMs;
  const initArchiveMtime = existsSync(archivePath) ? statSync(archivePath).mtimeMs : null;

  // Migrate into sqliteOnly mode
  await new Promise(r => setTimeout(r, 30));
  usageDashboard(join(profile, 'reset-key'), { ...options });
  const migrated = usageDashboard(profile, { ...options, sqliteOnly: true });
  assert.deepEqual(migrated.requests.map(r => r.id), ['req-a1']);

  // Add a new conversation and delete conv-a under sqliteOnly mode
  await new Promise(r => setTimeout(r, 30));
  writeSyntheticConversationDb(profile, 'conv-b', { requestId: 'req-b1', inTok: 200, sec: nowSec - 120 });
  rmSync(join(profile, 'conversations', 'conv-a.db'));
  const updated = usageDashboard(profile, { ...options, sqliteOnly: true, force: true });
  assert.deepEqual(updated.requests.map(r => r.id).sort(), ['req-a1', 'req-b1']);

  // Legacy JSON files must NOT have been rewritten in sqliteOnly mode
  assert.equal(statSync(jsonPath).mtimeMs, initJsonMtime);
  if (initArchiveMtime !== null) {
    assert.equal(statSync(archivePath).mtimeMs, initArchiveMtime);
  } else {
    assert.equal(existsSync(archivePath), false);
  }
});

test('forEachQuotaRequest and streaming quota.observe match array-based quota.observe exactly', async t => {
  const profile = mkdtempSync(join(tmpdir(), 'agy-quota-stream-'));
  const trackerA = mkdtempSync(join(tmpdir(), 'agy-qt-a-'));
  const trackerB = mkdtempSync(join(tmpdir(), 'agy-qt-b-'));
  t.after(async () => {
    await flushPendingAnalyticsWrites({ timeoutMs: 0 });
    rmSync(profile, { recursive: true, force: true });
    rmSync(trackerA, { recursive: true, force: true });
    rmSync(trackerB, { recursive: true, force: true });
  });
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  writeSyntheticConversationDb(profile, 'conv-q1', { requestId: 'req-q1', inTok: 1200, outTok: 300, sec: nowSec - 300 });
  writeSyntheticConversationDb(profile, 'conv-q2', { requestId: 'req-q2', inTok: 2400, outTok: 600, sec: nowSec - 900 });
  const options = { includeCliUsage: false, includeT3Acp: false, includeOrcaAcp: false, includeExternalAcp: false, sqliteOnly: true, maxAgeMs: 0 };

  const dash = usageDashboard(profile, { ...options, force: true });
  const groups = [{
    displayName: 'Gemini Models',
    buckets: [{ bucketId: 'gemini_weekly', window: 'weekly', remainingFraction: 0.8, resetTimeMs: nowMs + 5 * 86400 * 1000 }]
  }];
  const rates = [{ model: 'Gemini 3.1 Pro (High)', input: 1.25, cacheRead: 0.3125, output: 10 }];

  const qtArr = createQuotaTracker(trackerA);
  const resArr = qtArr.observe(groups, dash.requests, rates, nowMs, '');

  const qtStream = createQuotaTracker(trackerB);
  const streamSource = {
    hasExplicitEmails: minMs => hasExplicitQuotaEmail(profile, options, minMs),
    forEach: (minMs, fn) => forEachQuotaRequest(profile, options, minMs, fn)
  };
  const resStream = qtStream.observe(groups, streamSource, rates, nowMs, '');

  assert.deepEqual(resStream.estimates, resArr.estimates);
  assert.equal(resStream.estimates.length, 1);
  assert.equal(resStream.estimates[0].observedRequests, dash.requests.length);

  // Verify role field persists through SQLite quota_events for Orchestrator pricing parity
  const { openAnalyticsStore } = await import('../lib/analytics-store.mjs');
  const cacheDir = join(profile, 'plugin_data', 'agy-powertools');
  const orchTsMs = nowMs - 120_000;
  const rwStore = openAnalyticsStore(cacheDir);
  assert.ok(rwStore);
  try {
    const orchEvent = {
      id: 'req-orch-exec',
      conversationId: 'conv-orch',
      source: 'app',
      timestampMs: orchTsMs,
      durationMs: 0,
      model: 'Orchestrator (Neon)',
      responseModel: '',
      inputTokens: 1_000_000,
      cacheReadTokens: 0,
      outputTokens: 0,
      accountEmail: '',
      unattributedExternal: false,
      role: 'execution'
    };
    assert.equal(rwStore.upsertFiles([{ name: 'conv-orch.db', stamp: '1|', source: 'app', events: [orchEvent] }], { version: '4', sqliteReady: true }), true);
    const orchRates = [
      { model: 'gemini-neon', input: 3, cache: 0.15, output: 15 },
      { model: 'gemini-hydrogen', input: 1.5, cache: 0.075, output: 7.5 }
    ];
    const readEvents = [];
    assert.equal(rwStore.forEachQuotaEvent(orchTsMs - 1000, ev => readEvents.push(ev)), true);
    const streamedOrch = readEvents.find(ev => ev.id === 'req-orch-exec');
    assert.equal(streamedOrch?.role, 'execution');

    const orchGroups = [{
      displayName: 'Gemini Models',
      buckets: [{ bucketId: 'gemini_orch', window: 'weekly', remainingFraction: 0.5, resetTimeMs: nowMs + 5 * 86400 * 1000 }]
    }];
    const qtOrchArr = createQuotaTracker(join(trackerA, 'orch'));
    const qtOrchStream = createQuotaTracker(join(trackerB, 'orch'));
    const arrOrchRes = qtOrchArr.observe(orchGroups, [orchEvent], orchRates, nowMs, '');
    const streamOrchRes = qtOrchStream.observe(orchGroups, {
      hasExplicitEmails: () => false,
      forEach: (_minMs, fn) => { fn(streamedOrch); }
    }, orchRates, nowMs, '');
    assert.deepEqual(streamOrchRes.estimates, arrOrchRes.estimates);
    assert.equal(streamOrchRes.estimates[0].observedCostUsd, 1.5);
  } finally {
    rwStore.close();
  }

  // Verify full buckets (remainingFraction: 1) short-circuit hasExplicitEmails and forEach
  let calledExplicit = false;
  let calledForEach = false;
  const fullGroups = [{
    displayName: 'Gemini Models',
    buckets: [{ bucketId: 'gemini_full', window: 'weekly', remainingFraction: 1, resetTimeMs: nowMs + 5 * 86400 * 1000 }]
  }];
  qtStream.observe(fullGroups, {
    hasExplicitEmails: () => { calledExplicit = true; return false; },
    forEach: () => { calledForEach = true; }
  }, rates, nowMs, 'user@example.com');
  assert.equal(calledExplicit, false);
  assert.equal(calledForEach, false);
});

test('compactStore compresses archived_events BLOBs, prunes old quota_events, and falls back to files for older windows', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { openAnalyticsStore, QUOTA_EVENTS_RETENTION_MS } = await import('../lib/analytics-store.mjs');
  const cacheDir = mkdtempSync(join(tmpdir(), 'agy-compact-store-'));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));

  const nowMs = Date.now();
  const oldTs = nowMs - QUOTA_EVENTS_RETENTION_MS - 5 * 86400_000;
  const recentTs = nowMs - 2 * 86400_000;
  const makeEv = (id, convId, ts, email = '') => ({
    id,
    conversationId: convId,
    source: 'app',
    timestampMs: ts,
    durationMs: 0,
    model: 'Gemini 4 Carbon (High)',
    responseModel: '',
    inputTokens: 1000,
    cacheReadTokens: 0,
    outputTokens: 200,
    accountEmail: email,
    unattributedExternal: false,
    role: ''
  });

  const store = openAnalyticsStore(cacheDir);
  assert.ok(store);
  try {
    assert.equal(store.replaceAll([
      { name: 'old.db', stamp: '1|', source: 'app', events: [makeEv('ev-old', 'old', oldTs, 'old@example.com')] },
      { name: 'new.db', stamp: '1|', source: 'app', events: [makeEv('ev-new', 'new', recentTs)] }
    ], { version: '4', sqliteReady: true, quotaRetentionMs: 0, nowMs }), true);

    // Seed a legacy uncompressed TEXT archived_events row directly
    const rawDb = new DatabaseSync(store.path);
    try {
      const legacyRec = makeEv('ev-arch', 'arch', recentTs, 'arch@example.com');
      rawDb.prepare('INSERT OR REPLACE INTO archived_events (id, source, conversation_id, timestamp_ms, payload) VALUES (?, ?, ?, ?, ?)')
        .run(legacyRec.id, 'app', legacyRec.conversationId, legacyRec.timestampMs, JSON.stringify(legacyRec));
    } finally {
      rawDb.close();
    }

    assert.equal(store.compactStore({ nowMs }), true);
    assert.equal(store.getMeta('compact_v1'), '1');
    assert.equal(store.getMeta('archive_compressed_v1'), '1');
    assert.equal(store.getMeta('archive_grouped_v1'), '1');

    // Verify legacy archived_events was migrated into grouped compressed BLOB archived_conversations and old quota_events pruned
    const checkDb = new DatabaseSync(store.path, { readOnly: true });
    try {
      const qeIds = checkDb.prepare('SELECT id FROM quota_events').all().map(r => r.id);
      assert.deepEqual(qeIds, ['ev-new']);
      assert.equal(checkDb.prepare('SELECT COUNT(*) as c FROM archived_events').get().c, 0);
      const acRow = checkDb.prepare('SELECT typeof(payload) as t, event_count, has_explicit_email FROM archived_conversations WHERE conversation_id = ?').get('arch');
      assert.equal(acRow?.t, 'blob');
      assert.equal(acRow?.event_count, 1);
      assert.equal(acRow?.has_explicit_email, 1);
    } finally {
      checkDb.close();
    }

    // Read archived event transparently & stream via forEachArchivedQuotaEvent
    const archived = store.readArchivedEvents(0);
    assert.deepEqual(archived.map(r => r.id), ['ev-arch']);
    const streamedArch = [];
    assert.equal(store.forEachArchivedQuotaEvent(0, null, ev => streamedArch.push(ev.id)), true);
    assert.deepEqual(streamedArch, ['ev-arch']);
    assert.equal(store.hasExplicitEmailSince(recentTs - 1000), true);

    // appendArchivedEvents merges into existing conversation and enforces maxRecords cap
    assert.equal(store.appendArchivedEvents([
      makeEv('ev-arch-2', 'arch', recentTs + 1000),
      makeEv('ev-arch-3', 'arch-other', recentTs + 2000)
    ], { maxRecords: 2, cutoffMs: 0 }), true);
    assert.deepEqual(store.readArchivedEvents(0).map(r => r.id), ['ev-arch-3', 'ev-arch-2']);

    // Querying within 14d uses fast quota_events index
    const recentOut = [];
    assert.equal(store.forEachQuotaEvent(recentTs - 1000, ev => recentOut.push(ev.id)), true);
    assert.deepEqual(recentOut, ['ev-new']);

    // Querying older than quota_events_min_ts transparently falls back to files BLOBs
    const fullOut = [];
    assert.equal(store.forEachQuotaEvent(oldTs - 1000, ev => fullOut.push(ev.id)), true);
    assert.deepEqual(fullOut.sort(), ['ev-new', 'ev-old']);
    assert.equal(store.hasExplicitEmailSince(oldTs - 1000), true);

    // Confirm native-ui adaptive idle refresh throttle is present while preserving setInterval(periodicRefresh, 2000)
    const uiSrc = readFileSync(new URL('../lib/native-ui.js', import.meta.url), 'utf8');
    assert.match(uiSrc, /IDLE_REFRESH_ACTIVE_HOLD_MS/);
    assert.match(uiSrc, /IDLE_REFRESH_INTERVAL_MS/);
    assert.match(uiSrc, /setInterval\(periodicRefresh,\s*2000\)/);
  } finally {
    store.close();
  }
});

test('dashboard RPC filters by sinceMs and returns windowSinceMs', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-dash-window-'));
  const appDir = join(root, 'antigravity');
  const dataDir = join(root, 'plugin-data');
  const portFile = join(root, 'port');
  const origin = 'https://127.0.0.1:5199';
  const prevEnvDir = process.env.ANTIGRAVITY_APP_DATA_DIR;
  const fetchBefore = globalThis.fetch;
  let stop;
  let receiveEvent;
  let lastReply = null;
  t.after(async () => {
    await stop?.();
    globalThis.fetch = fetchBefore;
    if (prevEnvDir === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
    else process.env.ANTIGRAVITY_APP_DATA_DIR = prevEnvDir;
    rmSync(root, { recursive: true, force: true });
  });

  mkdirSync(appDir, { recursive: true });
  mkdirSync(dataDir, { recursive: true });
  process.env.ANTIGRAVITY_APP_DATA_DIR = appDir;
  const nowSec = Math.floor(Date.now() / 1000);
  writeSyntheticConversationDb(appDir, 'conv-old', { requestId: 'win-old', inTok: 100, sec: nowSec - 20 * 86400 });
  writeSyntheticConversationDb(appDir, 'conv-new', { requestId: 'win-new', inTok: 200, sec: nowSec - 3600 });
  writeFileSync(portFile, '12398\n');
  writeFileSync(join(dataDir, 'settings.json'), JSON.stringify({ enabled: true, includeCliUsage: false }));
  globalThis.fetch = async () => ({ json: async () => [{ id: 'w1', type: 'page', title: 'Antigravity', url: origin + '/c/a', webSocketDebuggerUrl: 'ws://127.0.0.1:12398/devtools/page/a' }] });

  stop = startNativeIntegration({
    portFile,
    dataDir,
    platform: 'darwin',
    home: root,
    sqliteOnly: true,
    parseSessionData: () => ({}),
    onStatus: () => {},
    discover: async () => [],
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(cb) { receiveEvent = cb; },
      async send(method, params) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame' } } };
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'script' };
        if (method === 'Runtime.evaluate' && params?.expression?.includes('navigator.userAgent')) return { result: { value: { isHub: true } } };
        if (params?.expression?.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          vm.runInNewContext(params.expression, { __agyPowertoolsReceive: (_id, data) => { lastReply = JSON.parse(JSON.stringify(data)); } });
        }
        return { result: { value: false } };
      }
    })
  });
  await stop.ready;
  await receiveEvent({ method: 'Runtime.executionContextCreated', params: { context: { id: 9, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
  const rpc = async (method, payload = {}) => {
    lastReply = null;
    await receiveEvent({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 9, payload: JSON.stringify({ id: 1, method, ...payload }) } });
    return lastReply;
  };

  const sinceMs = (nowSec - 5 * 86400) * 1000;
  const windowed = await rpc('dashboard', { force: true, sinceMs });
  assert.equal(windowed.windowSinceMs, sinceMs);
  assert.deepEqual(windowed.requests.map(r => r.id), ['win-new']);

  const full = await rpc('dashboard', { force: true, sinceMs: 0 });
  assert.equal(full.windowSinceMs, 0);
  assert.deepEqual(full.requests.map(r => r.id).sort(), ['win-new', 'win-old']);
});

test('upsertFiles preserves quota_events_min_ts within 24h, rolls window daily, and recovers corrupt DB only on corruption errors', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { openAnalyticsStore, QUOTA_EVENTS_RETENTION_MS, ANALYTICS_SQLITE_FILENAME } = await import('../lib/analytics-store.mjs');
  const cacheDir = mkdtempSync(join(tmpdir(), 'agy-qe-rolling-'));
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }));

  const baseNow = Date.now();
  const makeEv = (id, convId, ts) => ({
    id,
    conversationId: convId,
    source: 'app',
    timestampMs: ts,
    durationMs: 0,
    model: 'Gemini 4 Carbon (High)',
    responseModel: '',
    inputTokens: 100,
    cacheReadTokens: 0,
    outputTokens: 50,
    accountEmail: '',
    unattributedExternal: false,
    role: ''
  });

  const store = openAnalyticsStore(cacheDir);
  assert.ok(store);
  try {
    const day0Min = baseNow - QUOTA_EVENTS_RETENTION_MS;
    assert.equal(store.replaceAll([], { version: '4', sqliteReady: true, nowMs: baseNow }), true);
    assert.equal(Number(store.getMeta('quota_events_min_ts')), day0Min);

    // 1 hour later (same 24h window): event slightly older than (now - 14d) but newer than existingMinTs MUST be kept
    const borderTs = day0Min + 10_000;
    assert.equal(store.upsertFiles([
      { name: 'c1.db', stamp: '1|', source: 'app', events: [makeEv('ev-border', 'c1', borderTs)] }
    ], { version: '4', sqliteReady: true, nowMs: baseNow + 3600_000 }), true);
    assert.equal(Number(store.getMeta('quota_events_min_ts')), day0Min);

    const checkDb1 = new DatabaseSync(store.path, { readOnly: true });
    try {
      assert.deepEqual(checkDb1.prepare('SELECT id FROM quota_events').all().map(r => r.id), ['ev-border']);
    } finally { checkDb1.close(); }

    // 25 hours later: window rolls forward, ev-border is pruned, ev-fresh is kept
    const laterNow = baseNow + 25 * 3600_000;
    const freshTs = laterNow - 1000;
    assert.equal(store.upsertFiles([
      { name: 'c2.db', stamp: '1|', source: 'app', events: [makeEv('ev-fresh', 'c2', freshTs)] }
    ], { version: '4', sqliteReady: true, nowMs: laterNow }), true);
    assert.equal(Number(store.getMeta('quota_events_min_ts')), laterNow - QUOTA_EVENTS_RETENTION_MS);

    const checkDb2 = new DatabaseSync(store.path, { readOnly: true });
    try {
      assert.deepEqual(checkDb2.prepare('SELECT id FROM quota_events').all().map(r => r.id), ['ev-fresh']);
    } finally { checkDb2.close(); }
  } finally {
    store.close();
  }

  // Non-corruption error (corrupt test check vs valid DB under EXCLUSIVE lock) must NOT delete valid DB
  const dbPath = join(cacheDir, ANALYTICS_SQLITE_FILENAME);
  const holder = new DatabaseSync(dbPath);
  try {
    holder.exec('BEGIN EXCLUSIVE');
    const busyOpen = openAnalyticsStore(cacheDir);
    assert.equal(busyOpen, null, 'locked DB must return null instead of deleting DB');
    assert.equal(existsSync(dbPath), true, 'valid DB file must remain intact on lock error');
    holder.exec('ROLLBACK');
  } finally {
    holder.close();
  }

  // Truly corrupt DB file IS safely deleted and recreated
  const corruptDir = mkdtempSync(join(tmpdir(), 'agy-qe-corrupt-'));
  t.after(() => rmSync(corruptDir, { recursive: true, force: true }));
  writeFileSync(join(corruptDir, ANALYTICS_SQLITE_FILENAME), Buffer.from('not a sqlite database at all'));
  const recovered = openAnalyticsStore(corruptDir);
  assert.ok(recovered, 'corrupt DB should be recovered');
  recovered.close();
});
