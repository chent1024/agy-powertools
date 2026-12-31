const MODEL_IDENTITY_CACHE_LIMIT = 512;
const modelIdentityCache = new Map();

function computeModelIdentity(raw) {
  const effort=raw.match(/\((low|medium|high|xhigh|extra\s+high|max|minimal|thinking)\)|[-_\s](low|medium|high|xhigh|extra\s+high|max|minimal)$/i);
  const depth=(effort?.[1]||effort?.[2]||'').toLowerCase().replace(/^extra\s+high$/,'xhigh');
  const orch=raw.match(/^orchestrator(?:\s*\(([^)]+)\)|\s+(.+))?$/i);
  if(orch){
    const tail=(orch[1]||orch[2]||'').replace(/\([^)]*\)/g,'').replace(/\s+(low|medium|high|xhigh|extra\s+high|max|minimal|thinking)$/i,'').trim().toLowerCase();
    if(/claude/i.test(tail)){
      const norm=tail.replace(/\s+/g,'-').replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/,'$1-$2');
      return {id:`orchestrator-${norm}`,effort:depth};
    }
    const g4=tail.match(/(?:gemini[\s-]*4[\s-]*)?(neon|carbon|argon|hydrogen|helium)$/);
    const variant=g4?g4[1]:tail.replace(/\s+/g,'-');
    const id=!variant||variant==='carbon'?'gemini-pro-orchestrator':`gemini-pro-orchestrator-${variant}`;
    return {id,effort:depth};
  }
  let id=raw.toLowerCase().replace(/\([^)]*\)/g,'').trim().replace(/\s+/g,'-').replace(/-(low|medium|high|xhigh|extra-high|max|minimal)$/,'');
  id=id.replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/,'$1-$2');
  // Official names are "Gemini Neon" etc.; fold legacy "Gemini 4 Neon" into the same id.
  id=id.replace(/^gemini-4-(?=[a-z])/,'gemini-');
  return {id,effort:depth};
}

export function modelIdentity(label='') {
  const raw=String(label||'').trim();
  let hit=modelIdentityCache.get(raw);
  if(!hit){
    hit=computeModelIdentity(raw);
    if(modelIdentityCache.size>=MODEL_IDENTITY_CACHE_LIMIT)modelIdentityCache.delete(modelIdentityCache.keys().next().value);
    modelIdentityCache.set(raw,hit);
  }
  return {id:hit.id,effort:hit.effort};
}
// Display name for a canonical model id, matching the official model picker:
// gemini-neon -> "Gemini Neon", claude-opus-5-5 -> "Claude Opus 5.5". Other ids are shown as-is.
export function modelDisplayName(id='') {
  const raw=String(id||'');
  const g=raw.match(/^gemini-(neon|carbon|argon|hydrogen|helium)$/);
  if(g)return `Gemini ${g[1].charAt(0).toUpperCase()+g[1].slice(1)}`;
  const c=raw.match(/^claude-(opus|sonnet|haiku)-(\d+)-(\d+)$/);
  if(c)return `Claude ${c[1].charAt(0).toUpperCase()+c[1].slice(1)} ${c[2]}.${c[3]}`;
  return raw;
}
const DAY_DURATION_MS = 86400000;
const WEEKLY_QUOTA_DURATION_MS = 7 * DAY_DURATION_MS;
const MS_PER_SECOND = 1000;
const NS_PER_MILLISECOND = 1000000;

export function timestampToMs(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (!value || typeof value !== 'object') return null;
  if (value.seconds === undefined || value.seconds === null) return null;
  const seconds = Number(value.seconds);
  if (!Number.isFinite(seconds)) return null;
  const nanos = Number(value.nanos);
  return seconds * MS_PER_SECOND + (Number.isFinite(nanos) ? Math.floor(nanos / NS_PER_MILLISECOND) : 0);
}

function quotaPoolIdentity(groupName = '', bucketId = '') {
  const combined = `${groupName} ${bucketId}`;
  if (/argon/i.test(combined)) return { key: 'argon', label: 'Argon' };
  if (/claude|gpt|\b3p\b/i.test(combined)) return { key: 'claude', label: 'Claude / GPT' };
  if (/gemini/i.test(combined)) return { key: 'gemini', label: 'Gemini' };
  const clean = String(groupName || bucketId || 'quota').trim();
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quota';
  return { key: slug, label: clean };
}

function requestQuotaPoolKey(modelLabel = '', hasArgonPool = false) {
  const raw = String(modelLabel || '');
  if (/claude|gpt/i.test(raw)) return 'claude';
  if (hasArgonPool && /argon/i.test(raw)) return 'argon';
  if (/gemini|orchestrator/i.test(raw)) return 'gemini';
  return '';
}

export function resolveWeeklyQuotaWindow(options = {}) {
  const now = Number.isFinite(options?.now) ? options.now : Date.now();
  const rollingStart = now - WEEKLY_QUOTA_DURATION_MS;
  const windowEmail = typeof options?.email === 'string' ? options.email.trim().toLowerCase() : '';
  const filterEmail = options?.filterByEmail === false ? '' : windowEmail;
  const list = Array.isArray(options?.accounts?.accounts) ? options.accounts.accounts : [];
  const activeAccountRecord = options?.accounts?.activeId
    ? list.find(a => a?.id === options.accounts.activeId) || null
    : null;
  const activeEmail = typeof options?.activeEmail === 'string' && options.activeEmail.trim()
    ? options.activeEmail.trim().toLowerCase()
    : String(activeAccountRecord?.email || '').trim().toLowerCase();
  const targetingInactiveEmail = Boolean(windowEmail && activeEmail && windowEmail !== activeEmail);
  let effectiveFetchedAtMs = !targetingInactiveEmail && Number.isFinite(options?.fetchedAtMs) ? options.fetchedAtMs : null;
  let source = 'fallback';
  let rawGroups = null;

  if (targetingInactiveEmail) {
    const matched = list.find(a => String(a?.email || '').trim().toLowerCase() === windowEmail) || null;
    if (Array.isArray(matched?.groups) && matched.groups.length > 0) {
      rawGroups = matched.groups;
      source = 'cached-account';
      if (Number.isFinite(matched.syncedAtMs)) effectiveFetchedAtMs = matched.syncedAtMs;
    }
  } else if (Array.isArray(options?.account?.groups) && options.account.groups.length > 0) {
    rawGroups = options.account.groups;
    source = 'live';
  } else if (list.length > 0) {
    const matched = (windowEmail && list.find(a => String(a?.email || '').trim().toLowerCase() === windowEmail))
      || activeAccountRecord
      || null;
    if (Array.isArray(matched?.groups) && matched.groups.length > 0) {
      rawGroups = matched.groups;
      source = 'cached-account';
      if (effectiveFetchedAtMs == null && Number.isFinite(matched.syncedAtMs)) effectiveFetchedAtMs = matched.syncedAtMs;
    }
  }

  if (!rawGroups && !targetingInactiveEmail && Array.isArray(options?.quotaSamples) && options.quotaSamples.length > 0) {
    const weeklySamples = options.quotaSamples.filter(
      s => s && typeof s.bucketId === 'string' && /weekly/i.test(s.bucketId) && Number.isFinite(s.resetTimeMs) && s.resetTimeMs > now
    );
    if (weeklySamples.length > 0) {
      rawGroups = weeklySamples.map(s => ({
        displayName: '',
        buckets: [{ bucketId: s.bucketId, window: 'weekly', remainingFraction: null, resetTimeMs: s.resetTimeMs }]
      }));
      source = 'samples';
    }
  }

  const estimateByBucket = new Map();
  if (!targetingInactiveEmail && Array.isArray(options?.estimates)) {
    for (const est of options.estimates) {
      if (est && typeof est.bucketId === 'string') estimateByBucket.set(est.bucketId, est);
    }
  }

  const pools = [];
  const poolMap = new Map();
  for (const group of rawGroups || []) {
    for (const bucket of Array.isArray(group?.buckets) ? group.buckets : []) {
      if (!bucket || bucket.disabled === true) continue;
      const bucketId = String(bucket?.bucketId || '');
      const isWeekly = bucket?.window === 'weekly' || /weekly/i.test(bucketId);
      if (!isWeekly) continue;
      const { key, label } = quotaPoolIdentity(group?.displayName || '', bucketId);
      const rawFraction = bucket?.remaining?.case === 'remainingFraction'
        ? bucket.remaining.value
        : bucket?.remainingFraction;
      const remainingFraction = typeof rawFraction === 'number' && Number.isFinite(rawFraction)
        ? Math.max(0, Math.min(1, rawFraction))
        : null;
      const rawResetMs = timestampToMs(bucket?.resetTime ?? bucket?.resetTimeMs);
      const resetTimeMs = (remainingFraction != null && remainingFraction >= 1 && bucket?.description === '') ? null : rawResetMs;
      let state = 'unknown';
      let startMs = rollingStart;
      if (Number.isFinite(resetTimeMs)) {
        if (resetTimeMs > now) {
          state = 'active';
          startMs = resetTimeMs - WEEKLY_QUOTA_DURATION_MS;
          const est = bucketId ? estimateByBucket.get(bucketId) : null;
          if (
            est &&
            Number.isFinite(est.cycleStartMs) &&
            (est.resetTimeMs == null || est.resetTimeMs === resetTimeMs) &&
            est.cycleStartMs > startMs &&
            est.cycleStartMs <= now
          ) {
            startMs = est.cycleStartMs;
          }
        } else {
          state = 'expired';
          startMs = Math.max(resetTimeMs, rollingStart);
        }
      } else if (remainingFraction != null && remainingFraction >= 1) {
        state = 'unstarted';
        startMs = Number.isFinite(effectiveFetchedAtMs) && effectiveFetchedAtMs <= now ? effectiveFetchedAtMs : now;
      }
      const pool = { key, label, bucketId, remainingFraction, resetTimeMs, startMs, state };
      if (!poolMap.has(key) || (state === 'active' && poolMap.get(key).state !== 'active')) {
        if (poolMap.has(key)) {
          const idx = pools.findIndex(p => p.key === key);
          if (idx >= 0) pools[idx] = pool;
        } else {
          pools.push(pool);
        }
        poolMap.set(key, pool);
      }
    }
  }

  const activePools = pools.filter(p => p.state === 'active');
  const expiredPools = pools.filter(p => p.state === 'expired');
  let status = 'fallback';
  let start = rollingStart;
  let resetTimeMs = null;

  if (activePools.length > 0) {
    status = 'active';
    start = Math.min(...activePools.concat(expiredPools).map(p => p.startMs));
    resetTimeMs = Math.min(...activePools.map(p => p.resetTimeMs));
  } else if (expiredPools.some(p => p.resetTimeMs > rollingStart)) {
    status = 'expired';
    start = Math.min(...expiredPools.map(p => p.startMs));
  } else if (pools.length > 0 && pools.every(p => p.state === 'unstarted')) {
    status = 'unstarted';
    start = Math.min(...pools.map(p => p.startMs));
  }

  const hasArgonPool = poolMap.has('argon');
  function match(request) {
    if (!request || !Number.isFinite(request.timestampMs) || request.timestampMs > now) return false;
    const reqEmail = typeof request.accountEmail === 'string' ? request.accountEmail.trim().toLowerCase() : '';
    if (filterEmail && reqEmail && reqEmail !== filterEmail) return false;
    const billedAt = request.timestampMs + (Number.isFinite(request.durationMs) && request.durationMs > 0 ? request.durationMs : 0);
    if (billedAt < start || billedAt > now) return false;
    const poolKey = requestQuotaPoolKey(request.model, hasArgonPool);
    const pool = poolKey ? poolMap.get(poolKey) : null;
    if (pool) {
      if (pool.state === 'active' || pool.state === 'expired') return billedAt >= pool.startMs;
      if (pool.state === 'unstarted') return Number.isFinite(effectiveFetchedAtMs) && effectiveFetchedAtMs <= now ? billedAt >= effectiveFetchedAtMs : false;
    }
    if (status === 'unstarted') return Number.isFinite(effectiveFetchedAtMs) && effectiveFetchedAtMs <= now ? billedAt >= effectiveFetchedAtMs : false;
    return true;
  }

  return { start, end: now, resetTimeMs, status, source, pools, activePools, match, matchKey: JSON.stringify([filterEmail, effectiveFetchedAtMs, effectiveFetchedAtMs <= now, status, pools.map(({key,state,startMs})=>[key,state,startMs])]) };
}

export function dateRange(preset,now=Date.now(),custom={}) {
  if(preset==='weeklyQuota')return resolveWeeklyQuotaWindow({...custom,now});
  const end=new Date(now),start=new Date(now);start.setHours(0,0,0,0);
  if(preset==='today')return{start:+start,end:now};
  if(preset==='24h')return{start:now-DAY_DURATION_MS,end:now};
  if(preset==='yesterday'){const until=+start;start.setDate(start.getDate()-1);return{start:+start,end:until};}
  if(preset==='week')start.setDate(start.getDate()-(start.getDay()+6)%7);
  else if(preset==='month')start.setDate(1);
  else if(preset==='30d')start.setDate(start.getDate()-29);
  else if(preset==='custom'){const a=Date.parse(custom.start+'T00:00:00'),b=new Date(custom.end+'T00:00:00');b.setDate(b.getDate()+1);if(!Number.isFinite(a)||!Number.isFinite(+b))return{start:now-DAY_DURATION_MS,end:now};if(a<+b)return{start:a,end:+b};const until=new Date(a);until.setDate(until.getDate()+1);return{start:+new Date(custom.end+'T00:00:00'),end:+until};}
  else if(preset==='all')return{start:Number.isFinite(custom.oldestTimestamp)?custom.oldestTimestamp:0,end:now};
  return{start:+start,end:+end};
}
export function isBufferedTailFlush(outputTokens, streamingMs, durationMs) {
  return Boolean(
    durationMs > 0 &&
    streamingMs != null &&
    streamingMs < 1500 &&
    (streamingMs / durationMs) < 0.06 &&
    outputTokens >= 500
  );
}

export function resolveRequestSpeed({ outputTokens, ttftMs, streamingMs, durationMs } = {}) {
  const outTok = Number.isFinite(outputTokens) ? outputTokens : 0;
  const resolvedDurationMs = durationMs != null
    ? durationMs
    : (ttftMs != null && streamingMs != null ? ttftMs + streamingMs : null);
  const bufferedTail = isBufferedTailFlush(outTok, streamingMs, resolvedDurationMs);
  const isStreamed = Boolean(
    streamingMs != null &&
    streamingMs >= 500 &&
    outTok >= 20 &&
    !bufferedTail
  );
  const tpsDurationMs = isStreamed ? streamingMs : resolvedDurationMs;
  const tps = outTok > 0 && tpsDurationMs != null && tpsDurationMs > 0 ? Number((outTok * 1000 / tpsDurationMs).toFixed(1)) : null;
  const wholeTps = outTok > 0 && resolvedDurationMs != null && resolvedDurationMs > 0 ? Number((outTok * 1000 / resolvedDurationMs).toFixed(1)) : null;
  const tpsMode = tps == null ? null : (isStreamed ? 'stream' : 'whole');
  return { durationMs: resolvedDurationMs, tpsDurationMs, tps, wholeTps, tpsMode, isStreamed };
}

function isAuxiliaryRequest(r) {
  return Boolean(r && (r.kind === 'compaction' || r.role === 'compaction' || r.kind === 'checkpoint' || r.role === 'checkpoint'));
}

function requestSpeedSamples(rows) {
  const stream = [];
  const whole = [];
  for (const r of rows) {
    if (!r || isAuxiliaryRequest(r)) continue;
    const outTok = Number(r.outputTokens);
    if (!(outTok > 0) || !Number.isFinite(outTok)) continue;
    const fullDuration = requestDuration(r);
    const streamMode = r.tpsMode === 'stream' || (r.tpsMode == null && r.streamingMs > 0 && r.tpsDurationMs === r.streamingMs);
    const bufferedTail = streamMode && isBufferedTailFlush(outTok, r.streamingMs, fullDuration);
    const isStream = streamMode && !bufferedTail;
    const duration = bufferedTail ? fullDuration : (r.tpsDurationMs > 0 ? r.tpsDurationMs : (isStream && r.streamingMs > 0 ? r.streamingMs : fullDuration));
    if (!(duration > 0) || !Number.isFinite(duration)) continue;
    const tps = outTok * MS_PER_SECOND / duration;
    const wholeTps = fullDuration > 0 ? outTok * MS_PER_SECOND / fullDuration : null;
    (isStream ? stream : whole).push({ output: outTok, duration, streamingMs: r.streamingMs, tps, wholeTps });
  }
  return { stream, whole };
}

function selectSpeedSamples({ stream, whole }, { minStreamMs = 3000, minOutputTokens = 100, iqrFactor = 1.5, minSamplesForFence = 5 } = {}) {
  const sustained = stream.filter(r => r.streamingMs >= minStreamMs && r.output >= minOutputTokens);
  const pool = sustained.length ? sustained : stream.length ? stream : whole;
  if (pool.length < minSamplesForFence) return pool;
  const sorted = pool.map(r => r.tps).sort((a, b) => a - b);
  const quantile = p => {
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);
  const fence = Math.max(q3 + iqrFactor * (q3 - q1), q3 * 1.25);
  const accepted = pool.filter(r => r.tps <= fence || (r.wholeTps != null && r.wholeTps >= r.tps * 0.5));
  return accepted.length ? accepted : pool;
}

function summarizeSpeedSamples(samples) {
  let output = 0, duration = 0, peak = 0;
  for (const sample of samples) {
    output += sample.output;
    duration += sample.duration;
    peak = Math.max(peak, sample.tps);
  }
  return { output, duration, avgTps: duration ? output * MS_PER_SECOND / duration : null, peakTps: duration ? peak : null };
}

export function summarizeRequestSpeed(rows, options) {
  const samples = requestSpeedSamples(Array.isArray(rows) ? rows : []);
  return summarizeSpeedSamples(selectSpeedSamples(samples, options));
}

export function robustPeakTps(rows, options) {
  const { peakTps } = summarizeRequestSpeed(rows, options);
  return peakTps == null ? null : Number(peakTps.toFixed(1));
}

export function normalizeUsageSource(source) {
  return source === 'cli' || source === 'safety' || source === 't3' || source === 'orca' || source === 'acp' ? source : 'app';
}

export function summarizeTtftValues(genuineValues = [], fallbackValues = [], lastValue) {
  const pool = genuineValues.length ? genuineValues : fallbackValues;
  const sorted = pool.slice().sort((a, b) => a - b);
  const percentile = p => {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo));
  };
  return {
    avgTtftMs: pool.length ? Math.round(pool.reduce((sum, v) => sum + v, 0) / pool.length) : null,
    p50TtftMs: percentile(0.5),
    p90TtftMs: percentile(0.9),
    lastTtftMs: pool.length ? Math.round(lastValue ?? pool.at(-1)) : null,
    bufferedTtftCount: fallbackValues.length,
    ttftCount: pool.length,
    genuineTtftCount: genuineValues.length
  };
}

function addTtftSample(bucket, request, buffered) {
  const type = buffered ? 'buffered' : 'genuine';
  bucket[type].push(request.ttftMs);
  if (!bucket.latest[type] || request.timestampMs >= bucket.latest[type].timestampMs) {
    bucket.latest[type] = request;
  }
}

function summarizeTtftBucket(bucket) {
  return summarizeTtftValues(bucket?.genuine, bucket?.buffered,
    (bucket?.latest.genuine || bucket?.latest.buffered)?.ttftMs);
}

function requestDuration(r) {
  return r.durationMs > 0 ? r.durationMs : (r.ttftMs != null && r.streamingMs != null ? r.ttftMs + r.streamingMs : null);
}

export function requestRetryErrors(request) {
  return Array.isArray(request.retryErrors)
    ? request.retryErrors.filter(error => error && String(error).trim() && error !== request.error)
    : [];
}

const overviewTimeIndexes = new WeakMap();

export function overviewSummaryRangeKey(requests, range) {
  let index = overviewTimeIndexes.get(requests);
  if (!index) {
    const valid = requests.filter(row => Number.isFinite(row.timestampMs));
    index = {
      times: valid.map(row => row.timestampMs).sort((a, b) => a - b),
      billed: valid.map(row => row.timestampMs + (Number.isFinite(row.durationMs) && row.durationMs > 0 ? row.durationMs : 0)).sort((a, b) => a - b)
    };
    overviewTimeIndexes.set(requests, index);
  }
  const cutoff = (values, before) => {
    let low = 0, high = values.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (before(values[mid])) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  const {times,billed} = index;
  const width = Math.max(1, range.end - range.start);
  const boundaries = [];
  for (let bucket = 1; bucket < 32; bucket++) {
    boundaries.push(cutoff(times, at => Math.floor((at - range.start) / width * 32) < bucket));
  }
  return JSON.stringify(range.match
    ? [range.matchKey, cutoff(billed, at => at < range.start), cutoff(billed, at => at <= range.end), boundaries]
    : [cutoff(times, at => at < range.start), cutoff(times, at => at < range.end), boundaries]);
}

export function summarizeRequests(requests,range,catalog=[],{ source = 'all' } = {}) {
  const filterBySource = source === 'app' || source === 'cli' || source === 'safety' || source === 't3' || source === 'orca' || source === 'acp';
  const selected = requests.filter(r => Number.isFinite(r.timestampMs) &&
    (!filterBySource || normalizeUsageSource(r.source) === source) &&
    (typeof range?.match === 'function' ? range.match(r) : r.timestampMs >= range.start && r.timestampMs < range.end));
  const models=new Map();
  const modelRows=new Map();
  const modelTtfts=new Map();
  const newTtftBucket=()=>({genuine:[],buffered:[],latest:{}});
  const overallTtfts=newTtftBucket();
  const emptyModel=id=>({id,requests:0,success:0,errors:0,recorded:0,retryErrorCount:0,healthBuckets:[],tokens:0,inputTokens:0,cacheReadTokens:0,outputTokens:0,thinkingTokens:0,cost:0,priced:0});
  for(const model of catalog){const {id}=modelIdentity(model.modelId||model.label);if(!models.has(id))models.set(id,emptyModel(id));}
  let tokens=0,inputTokens=0,cacheReadTokens=0,outputTokens=0,thinkingTokens=0,cost=0,priced=0,success=0,errors=0,recorded=0,retryErrorCount=0;
  const points=Array.from({length:32},()=>({tokens:0,requests:0,cost:0}));
  const width=Math.max(1,range.end-range.start);
  for(const r of selected){
    const {id}=modelIdentity(r.model);if(!models.has(id))models.set(id,emptyModel(id));
    const m=models.get(id),inTok=r.inputTokens||0,cacheTok=r.cacheReadTokens||0,outTok=r.outputTokens||0,thinkTok=r.thinkingTokens||0,count=inTok+cacheTok+outTok;
    m.requests++;m.tokens+=count;m.inputTokens+=inTok;m.cacheReadTokens+=cacheTok;m.outputTokens+=outTok;m.thinkingTokens+=thinkTok;
    tokens+=count;inputTokens+=inTok;cacheReadTokens+=cacheTok;outputTokens+=outTok;thinkingTokens+=thinkTok;
    const index=Math.min(31,Math.max(0,Math.floor((r.timestampMs-range.start)/width*32)));
    const health=m.healthBuckets[index]??={good:0,errors:0,recorded:0,retryErrorCount:0};
    if(r.status==='success'){success++;m.success++;health.good++;}
    else if(r.status==='error'){errors++;m.errors++;health.errors++;}
    else if(r.status==='recorded'){recorded++;m.recorded++;health.recorded++;}
    const retries=requestRetryErrors(r).length||(r.status!=='error'&&Number.isInteger(r.retries)&&r.retries>0?r.retries:0);
    retryErrorCount+=retries;m.retryErrorCount+=retries;health.retryErrorCount+=retries;
    if(r.costUsd!=null){cost+=r.costUsd;priced++;m.cost+=r.costUsd;m.priced++;}
    if(!isAuxiliaryRequest(r)){
      if(Number.isFinite(r.ttftMs)&&r.ttftMs>0){
        const isBufferedSample=isBufferedTailFlush(outTok,r.streamingMs,requestDuration(r));
        if(!modelTtfts.has(id))modelTtfts.set(id,newTtftBucket());
        addTtftSample(modelTtfts.get(id),r,isBufferedSample);
        addTtftSample(overallTtfts,r,isBufferedSample);
      }
      if(!modelRows.has(id))modelRows.set(id,[]);
      modelRows.get(id).push(r);
    }
    const p=points[index];p.tokens+=count;p.requests++;p.cost+=r.costUsd||0;
  }
  const totalIn=inputTokens+cacheReadTokens;
  const cacheHitPercent=totalIn>0?Number((cacheReadTokens/totalIn*100).toFixed(1)):null;
  return{
    requests:selected,tokens,inputTokens,cacheReadTokens,outputTokens,thinkingTokens,cacheHitPercent,
    ...summarizeTtftBucket(overallTtfts),
    cost:priced?cost:selected.length?null:0,priced,success,errors,recorded,retryErrorCount,points,
    models:[...models.values()].map(m=>{
      const mIn=m.inputTokens+m.cacheReadTokens;
      const rows=modelRows.get(m.id);
      return{...m,...summarizeRequestSpeed(rows),...summarizeTtftBucket(modelTtfts.get(m.id)),cacheHitPercent:mIn>0?Number((m.cacheReadTokens/mIn*100).toFixed(1)):null,cost:m.priced?m.cost:null};
    }).sort((a,b)=>b.tokens-a.tokens||a.id.localeCompare(b.id))
  };
}

export function annotateCacheAnomalies(requests=[],{maxGapMs=180000,minPrevCache=4000,minPrevHit=50,minCurInput=4000,minMissedInput=16000,minKeepRatio=0.6}={}) {
  const anomalies=new Map();
  if(!Array.isArray(requests)||!requests.length)return anomalies;
  const cachedModels=new Set();
  const tierCache=new Map();
  const modelTier = model => {
    const raw = model || '';
    let tier = tierCache.get(raw);
    if (tier === undefined) {
      const { id, effort } = modelIdentity(raw);
      tier = `${id}::${effort}`;
      tierCache.set(raw, tier);
    }
    return tier;
  };
  const byConv=new Map();
  for(let i=0;i<requests.length;i++){
    const r=requests[i];
    if(!r||!r.conversationId||!Number.isFinite(r.timestampMs)||r.status==='error')continue;
    if((r.cacheReadTokens||0)>0)cachedModels.add(modelTier(r.model));
    const convKey=`${r.deviceId||'local'}::${r.conversationId}`;
    let list=byConv.get(convKey);
    if(!list){list=[];byConv.set(convKey,list);}
    list.push(r);
  }
  const cmp=(a,b)=>{
    const dt=a.timestampMs-b.timestampMs;
    if(dt!==0)return dt;
    const aid=String(a.id||''),bid=String(b.id||'');
    return aid<bid?-1:aid>bid?1:0;
  };
  for(const convRows of byConv.values()){
    if(convRows.length<2)continue;
    convRows.sort(cmp);
    const lastByTier=new Map();
    for(let i=0;i<convRows.length;i++){
      const r=convRows[i];
      if(r.kind==='compaction'||r.role==='compaction'){
        lastByTier.clear();
        continue;
      }
      if(r.kind==='checkpoint'||r.role==='checkpoint')continue;
      const tier=modelTier(r.model);
      const curIn=r.inputTokens||0,curCache=r.cacheReadTokens||0,curTotalIn=curIn+curCache;
      const curHit=curTotalIn>0?Number((curCache/curTotalIn*100).toFixed(1)):null;
      const prev=lastByTier.get(tier);
      let anomalous=false;
      if(prev&&curHit!=null&&curTotalIn>=minCurInput&&curTotalIn>=prev.totalIn*minKeepRatio){
        const gapMs=r.timestampMs-prev.timestampMs;
        if(gapMs>=0&&gapMs<=maxGapMs){
          if(prev.cache>=minPrevCache&&prev.hit>=minPrevHit){
            if(curCache===0){
              anomalies.set(r.id,{kind:'cleared',gapMs,prevHit:prev.hit,curHit:0,prevCache:prev.cache,curCache:0,prevTotalIn:prev.totalIn});
              anomalous=true;
            }else if(prev.hit-curHit>=40&&curHit<20&&curCache<prev.cache*0.5){
              anomalies.set(r.id,{kind:'dropped',gapMs,prevHit:prev.hit,curHit,prevCache:prev.cache,curCache,prevTotalIn:prev.totalIn});
              anomalous=true;
            }
          }else if(curCache===0&&cachedModels.has(tier)&&(prev.anomalous||prev.totalIn>=minMissedInput)){
            anomalies.set(r.id,{kind:'missed',gapMs,prevHit:prev.hit,curHit:0,prevCache:prev.cache,curCache:0,prevTotalIn:prev.totalIn});
            anomalous=true;
          }
        }
      }
      if(curTotalIn>=2000&&curHit!=null){
        lastByTier.set(tier,{timestampMs:r.timestampMs,cache:curCache,hit:curHit,totalIn:curTotalIn,anomalous});
      }
    }
  }
  return anomalies;
}

export function subscriptionIdentity(tier={}) {
  const name=tier?.name||'',id=tier?.id||'',values=[name,id,tier?.description||''].join(' ');
  const family=/ultra/i.test(values)?'ultra':/\bpro\b/i.test(values)?'pro':/plus/i.test(values)?'plus':/team|business|enterprise/i.test(values)?'team':/free|standard|default/i.test(values)?'free':'unknown';
  let multiplier=null;
  if(family==='ultra'){
    const explicit=tier?.multiplier===20||tier?.multiplier===5?tier.multiplier:Number(values.match(/(?:\bultra[\s_-]*|\b)(20|5)\s*[x×](?=$|[\W_])/i)?.[1]||0);
    if(explicit===20||explicit===5){
      multiplier=explicit;
    }else{
      const upgradeText=typeof tier?.upgradeSubscriptionText==='string'?tier.upgradeSubscriptionText.trim():'';
      const upgradeUri=typeof tier?.upgradeSubscriptionUri==='string'?tier.upgradeSubscriptionUri.trim():'';
      if(/\bsubscribed\s+to\s+the\s+best\s+google\s+ai\s+plan\b/i.test(upgradeText)){
        multiplier=20;
      }else if(/ultra[\s_-]*lite/i.test(values)||/\bupgrade\b[\s\S]*\b(?:higher\s+google\s+ai\s+ultra|highest\s+rate\s+limits)\b/i.test(upgradeText)||Boolean(upgradeUri)){
        multiplier=5;
      }
    }
  }
  return {family,multiplier,style:family==='ultra'&&multiplier?`ultra${multiplier}`:family,label:family==='ultra'&&multiplier?`Google AI Ultra ${multiplier}x`:name||'-',id};
}

// How much quota a plan has compared with Pro. Only the Ultra multipliers are published; the rest keep the order right.
export function planQuotaWeight(tier={}) {
  const {family,multiplier}=subscriptionIdentity(tier||{});
  return family==='ultra'?multiplier||5:family==='plus'?0.5:family==='free'?0.2:1;
}

export function distributionModels(models,limit=5) {
  const active=models.filter(model=>model.tokens>0||model.cost>0);
  const entries=active.slice(0,limit).map(model=>({id:model.id,tokens:model.tokens,cost:model.cost}));
  const rest=active.slice(limit),priced=rest.filter(model=>Number.isFinite(model.cost));
  if(rest.length)entries.push({id:'__other__',tokens:rest.reduce((sum,model)=>sum+model.tokens,0),cost:priced.length?priced.reduce((sum,model)=>sum+model.cost,0):null});
  return entries;
}

export function summarizeDevices(requests = [], devices = []) {
  const metaById = new Map();
  for (const d of Array.isArray(devices) ? devices : []) {
    if (d?.deviceId && !metaById.has(d.deviceId)) {
      metaById.set(d.deviceId, { name: String(d.deviceName || d.deviceId), isLocal: Boolean(d.isLocal) });
    }
  }
  const byDevice = new Map();
  const deviceRows = new Map();
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r) continue;
    const id = String(r.deviceId || 'local');
    let entry = byDevice.get(id);
    if (!entry) {
      const meta = metaById.get(id);
      entry = {
        id,
        name: meta?.name || String(r.deviceName || id),
        isLocal: meta ? meta.isLocal : !r.isRemotePeer,
        requests: 0,
        tokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        cost: 0,
        priced: 0
      };
      byDevice.set(id, entry);
    }
    const inTok = r.inputTokens || 0;
    const cacheTok = r.cacheReadTokens || 0;
    const outTok = r.outputTokens || 0;
    entry.requests += 1;
    entry.inputTokens += inTok;
    entry.cacheReadTokens += cacheTok;
    entry.outputTokens += outTok;
    entry.tokens += inTok + cacheTok + outTok;
    if (r.costUsd != null) {
      entry.cost += r.costUsd;
      entry.priced += 1;
    }
    if (!isAuxiliaryRequest(r)) {
      if (!deviceRows.has(id)) deviceRows.set(id, []);
      deviceRows.get(id).push(r);
    }
  }
  return [...byDevice.values()].map(d => {
    const totalIn = d.inputTokens + d.cacheReadTokens;
    const rows = deviceRows.get(d.id);
    return {
      ...d,
      ...summarizeRequestSpeed(rows),
      cacheHitPercent: totalIn > 0 ? Number((d.cacheReadTokens / totalIn * 100).toFixed(1)) : null,
      cost: d.priced ? d.cost : null
    };
  }).sort((a, b) => b.tokens - a.tokens || b.requests - a.requests || a.name.localeCompare(b.name));
}

export function distributionDevices(deviceStats = [], limit = 5) {
  const active = (Array.isArray(deviceStats) ? deviceStats : []).filter(d => d.tokens > 0 || d.cost > 0 || d.requests > 0);
  const entries = active.slice(0, limit).map(d => ({
    id: d.id,
    name: d.name,
    isLocal: Boolean(d.isLocal),
    requests: d.requests,
    tokens: d.tokens,
    cost: d.cost,
    cacheHitPercent: d.cacheHitPercent ?? null,
    avgTps: d.avgTps ?? null
  }));
  const rest = active.slice(limit);
  if (rest.length) {
    const priced = rest.filter(d => Number.isFinite(d.cost));
    entries.push({
      id: '__other__',
      name: '',
      isLocal: false,
      requests: rest.reduce((sum, d) => sum + (d.requests || 0), 0),
      tokens: rest.reduce((sum, d) => sum + (d.tokens || 0), 0),
      cost: priced.length ? priced.reduce((sum, d) => sum + d.cost, 0) : null,
      cacheHitPercent: null,
      avgTps: null
    });
  }
  return entries;
}

export function projectIdentity(request) {
  const trimmedPath = String(request?.projectPath || '').trim().replace(/\\/g, '/');
  const rawPath = trimmedPath.length > 1 ? trimmedPath.replace(/\/+$/, '') : trimmedPath;
  const rawName = String(request?.projectName || '').trim();
  if (!rawPath && !rawName) {
    return { id: '__unassigned__', name: '', path: '', unassigned: true };
  }
  const name = rawName || rawPath.split('/').filter(Boolean).pop() || rawPath;
  const id = rawPath ? (/^[a-zA-Z]:(?:\/|$)/.test(rawPath) ? rawPath.toLowerCase() : rawPath) : name;
  return { id, name, path: rawPath, unassigned: false };
}

export function summarizeProjects(requests = []) {
  const byProject = new Map();
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r) continue;
    const ident = projectIdentity(r);
    let entry = byProject.get(ident.id);
    if (!entry) {
      entry = {
        id: ident.id,
        name: ident.name,
        displayName: ident.name,
        path: ident.path,
        unassigned: ident.unassigned,
        requests: 0,
        conversations: 0,
        _convIds: new Set(),
        _activeDays: new Set(),
        tokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        cost: 0,
        priced: 0,
        lastActiveMs: null
      };
      byProject.set(ident.id, entry);
    }
    const inTok = r.inputTokens || 0;
    const cacheTok = r.cacheReadTokens || 0;
    const outTok = r.outputTokens || 0;
    entry.requests += 1;
    entry.inputTokens += inTok;
    entry.cacheReadTokens += cacheTok;
    entry.outputTokens += outTok;
    entry.tokens += inTok + cacheTok + outTok;
    if (Number.isFinite(r.costUsd)) {
      entry.cost += r.costUsd;
      entry.priced += 1;
    }
    const convId = String(r.conversationId || '').trim();
    if (convId) entry._convIds.add(convId);
    if (Number.isFinite(r.timestampMs)) {
      if (entry.lastActiveMs == null || r.timestampMs > entry.lastActiveMs) entry.lastActiveMs = r.timestampMs;
      const d = new Date(r.timestampMs);
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      entry._activeDays.add(dayKey);
    }
  }
  const list = [...byProject.values()];
  const nameCounts = new Map();
  for (const entry of list) {
    if (entry.unassigned || !entry.name) continue;
    nameCounts.set(entry.name, (nameCounts.get(entry.name) || 0) + 1);
  }
  return list.map(entry => {
    const totalIn = entry.inputTokens + entry.cacheReadTokens;
    let displayName = entry.name;
    if (!entry.unassigned && (nameCounts.get(entry.name) || 0) > 1 && entry.path) {
      const segs = entry.path.split('/').filter(Boolean);
      if (segs.length >= 2) displayName = `${segs[segs.length - 2]}/${entry.name}`;
    }
    return {
      id: entry.id,
      name: entry.name,
      displayName,
      path: entry.path,
      unassigned: entry.unassigned,
      requests: entry.requests,
      conversations: entry._convIds.size,
      activeDays: entry._activeDays.size,
      tokens: entry.tokens,
      inputTokens: entry.inputTokens,
      cacheReadTokens: entry.cacheReadTokens,
      outputTokens: entry.outputTokens,
      cost: entry.priced ? entry.cost : null,
      priced: entry.priced,
      cacheHitPercent: totalIn > 0 ? Number((entry.cacheReadTokens / totalIn * 100).toFixed(1)) : null,
      lastActiveMs: entry.lastActiveMs
    };
  }).sort((a, b) => b.tokens - a.tokens || b.requests - a.requests || (b.cost || 0) - (a.cost || 0) || a.displayName.localeCompare(b.displayName));
}

export function distributionProjects(projectStats = [], options = 5) {
  const opts = typeof options === 'number' ? { limit: options } : (options || {});
  const metric = opts.metric === 'cost' || opts.metric === 'requests' ? opts.metric : 'tokens';
  const limit = Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : 5;
  const metricVal = p => metric === 'cost' ? (Number.isFinite(p?.cost) ? p.cost : 0) : metric === 'requests' ? (p?.requests || 0) : (p?.tokens || 0);
  const active = (Array.isArray(projectStats) ? projectStats : [])
    .filter(p => p && (p.tokens > 0 || (Number.isFinite(p.cost) && p.cost > 0) || p.requests > 0))
    .slice()
    .sort((a, b) => metricVal(b) - metricVal(a) || (b.tokens || 0) - (a.tokens || 0) || (b.requests || 0) - (a.requests || 0) || String(a.displayName || a.name || '').localeCompare(String(b.displayName || b.name || '')));
  const entries = active.slice(0, limit).map(p => ({
    id: p.id,
    name: p.name,
    displayName: p.displayName || p.name,
    path: p.path || '',
    unassigned: Boolean(p.unassigned),
    isOther: false,
    requests: p.requests || 0,
    conversations: p.conversations || 0,
    tokens: p.tokens || 0,
    cost: Number.isFinite(p.cost) ? p.cost : null,
    value: metricVal(p)
  }));
  const rest = active.slice(limit);
  if (rest.length) {
    const priced = rest.filter(p => Number.isFinite(p.cost));
    entries.push({
      id: '__other__',
      name: '',
      displayName: '',
      path: '',
      unassigned: false,
      isOther: true,
      requests: rest.reduce((sum, p) => sum + (p.requests || 0), 0),
      conversations: rest.reduce((sum, p) => sum + (p.conversations || 0), 0),
      tokens: rest.reduce((sum, p) => sum + (p.tokens || 0), 0),
      cost: priced.length ? priced.reduce((sum, p) => sum + p.cost, 0) : null,
      value: rest.reduce((sum, p) => sum + metricVal(p), 0)
    });
  }
  return entries;
}

const KNOWN_RESPONSE_MODEL_ALIASES = {
  'gemini-pro-orchestrator': ['gemini-pro-orchestrator'],
  'gemini-pro-orchestrator-argon': ['gemini-pro-orchestrator-argon', 'gemini-pro-orchestrator-g1-pro'],
  'gemini-pro-orchestrator-neon': ['gemini-pro-orchestrator-neon'],
  'gemini-neon': ['gemini-4-neon'],
  'gemini-carbon': ['gemini-4-carbon'],
  'gemini-helium': ['gemini-4-helium'],
  'gemini-hydrogen': ['gemini-4-hydrogen'],
  'gemini-argon': ['gemini-4-argon'],
  'gemini-4-neon': ['gemini-neon'],
  'gemini-4-carbon': ['gemini-carbon'],
  'gemini-4-helium': ['gemini-helium'],
  'gemini-4-hydrogen': ['gemini-hydrogen'],
  'gemini-4-argon': ['gemini-argon']
};

function canonicalModelToken(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^models\//, '')
    .replace(/(\d+)\.(\d+)/g, '$1-$2');
}

function formatVariantBadge(suffix = '') {
  const clean = String(suffix || '').replace(/^[-_]+/, '').trim().toLowerCase();
  if (!clean) return 'var';
  if (/^[a-z0-9]{1,3}$/.test(clean)) return `-${clean}`;
  if (clean.startsWith('tiered')) return 'tiered';
  if (clean.startsWith('trial')) return 'trial';
  const head = clean.split(/[-_]/)[0] || clean;
  return head.length <= 12 ? head : head.slice(0, 12);
}

export function classifyModelRouting(request = {}) {
  const rawModel = String(request?.model ?? request?.modelName ?? '').trim();
  const rawResponse = String(request?.responseModel ?? '').trim();
  const { id, effort } = modelIdentity(rawModel);
  if (!rawResponse || !id) {
    return { kind: 'unknown', expectedId: id, responseModel: rawResponse, badge: '', suffix: '' };
  }
  const respCanon = canonicalModelToken(rawResponse);
  const idCanon = canonicalModelToken(id);
  const bases = new Set([idCanon]);
  for (const alias of KNOWN_RESPONSE_MODEL_ALIASES[id] || []) bases.add(canonicalModelToken(alias));
  if (request?.modelEnum === 1669 || ((id === 'gemini-4-hydrogen' || id === 'gemini-hydrogen') && /\(\s*orchestrator\s*\)/i.test(rawModel))) {
    bases.add('gemini-flash-worker-agy');
  }
  const exact = new Set(bases);
  if (effort) {
    for (const base of bases) exact.add(`${base}-${effort}`);
  }
  if (exact.has(respCanon)) {
    return { kind: 'matched', expectedId: id, responseModel: rawResponse, badge: '', suffix: '' };
  }
  const sortedBases = [...bases].sort((a, b) => b.length - a.length);
  for (const base of sortedBases) {
    if (respCanon.startsWith(`${base}-`)) {
      const suffix = respCanon.slice(base.length + 1);
      return { kind: 'variant', expectedId: id, responseModel: rawResponse, badge: formatVariantBadge(suffix), suffix };
    }
  }
  return { kind: 'mismatch', expectedId: id, responseModel: rawResponse, badge: '', suffix: '' };
}

export function extractAccountSwitchTimestamps(timeline = []) {
  const rows = (Array.isArray(timeline) ? timeline : [])
    .filter(item => Number.isFinite(item?.sinceMs))
    .slice()
    .sort((a, b) => a.sinceMs - b.sinceMs);
  const out = [];
  let prevEmail = null;
  for (const item of rows) {
    const email = String(item?.email || '').trim().toLowerCase();
    if (prevEmail !== null && email !== prevEmail) out.push(item.sinceMs);
    prevEmail = email;
  }
  return out;
}

export function annotateModelRoutingSwitches(requests = [], { accountTimeline = [], switchToleranceMs = 15000 } = {}) {
  const switches = new Map();
  if (!Array.isArray(requests) || requests.length < 2) return switches;
  const tol = Number.isFinite(switchToleranceMs) && switchToleranceMs >= 0 ? switchToleranceMs : 15000;
  const rawTimeline = Array.isArray(accountTimeline) ? accountTimeline : [];
  const switchPoints = rawTimeline.length > 0 && typeof rawTimeline[0] === 'number'
    ? rawTimeline.filter(Number.isFinite).slice().sort((a, b) => a - b)
    : (() => {
        const objs = rawTimeline.filter(item => Number.isFinite(item?.sinceMs)).slice().sort((a, b) => a.sinceMs - b.sinceMs);
        if (objs.length === 1 && !objs[0].email) return [objs[0].sinceMs];
        return extractAccountSwitchTimestamps(objs);
      })();
  const modelIdCache = new Map();
  const getModelId = raw => {
    const key = raw || '';
    let id = modelIdCache.get(key);
    if (id === undefined) {
      id = modelIdentity(key).id;
      modelIdCache.set(key, id);
    }
    return id;
  };
  const buckets = new Map();
  for (let index = 0; index < requests.length; index++) {
    const r = requests[index];
    if (!r || !r.id || isAuxiliaryRequest(r) || typeof r.responseModel !== 'string') continue;
    const resp = r.responseModel.trim();
    if (!resp) continue;
    const convId = String(r.conversationId || '').trim();
    if (!convId) continue;
    const modelKey = getModelId(r.model || r.modelName || '');
    if (!modelKey) continue;
    const bucketKey = `${convId}::${modelKey}`;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { firstResp: resp, hasDiff: false, items: [] };
      buckets.set(bucketKey, bucket);
    } else if (!bucket.hasDiff && resp !== bucket.firstResp) {
      bucket.hasDiff = true;
    }
    bucket.items.push({ r, resp, index });
  }
  for (const bucket of buckets.values()) {
    if (!bucket.hasDiff) continue;
    bucket.items.sort((a, b) => (Number(a.r.timestampMs) || 0) - (Number(b.r.timestampMs) || 0) || ((a.r.stepIndex ?? 0) - (b.r.stepIndex ?? 0)) || (a.index - b.index));
    let prev = bucket.items[0];
    for (let i = 1; i < bucket.items.length; i++) {
      const cur = bucket.items[i];
      if (prev.resp !== cur.resp) {
        const prevEmail = String(prev.r.accountEmail || '').trim().toLowerCase();
        const curEmail = String(cur.r.accountEmail || '').trim().toLowerCase();
        const prevTs = Number.isFinite(prev.r.timestampMs) ? prev.r.timestampMs : null;
        const curTs = Number.isFinite(cur.r.timestampMs) ? cur.r.timestampMs : null;
        const nearAccountSwitch = Boolean(
          (prevEmail && curEmail && prevEmail !== curEmail) ||
          (prevTs != null && curTs != null && switchPoints.some(ts => ts >= prevTs - tol && ts <= curTs + tol))
        );
        switches.set(cur.r.id, { from: prev.resp, to: cur.resp, nearAccountSwitch });
      }
      prev = cur;
    }
  }
  return switches;
}

export function summarizeResponseModels(requests = []) {
  const models = [];
  const countsMap = new Map();
  const lastByModel = new Map();
  let latest = '';
  let variantSwitched = false;
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r || isAuxiliaryRequest(r)) continue;
    const resp = typeof r.responseModel === 'string' ? r.responseModel.trim() : '';
    if (!resp) continue;
    if (!countsMap.has(resp)) {
      models.push(resp);
      countsMap.set(resp, 0);
    }
    countsMap.set(resp, countsMap.get(resp) + 1);
    latest = resp;
    const modelKey = modelIdentity(r.model || r.modelName || '').id;
    if (modelKey) {
      const prev = lastByModel.get(modelKey);
      if (prev && prev !== resp) variantSwitched = true;
      lastByModel.set(modelKey, resp);
    }
  }
  const counts = models.map(responseModel => ({ responseModel, count: countsMap.get(responseModel) || 0 }));
  return { latest, models, counts, variantSwitched };
}

export function encodeCompactRows(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  const n = list.length;
  if (!n) return { v: 1, n: 0, d: [], c: [] };
  const keys = [];
  const keySet = new Set();
  for (let i = 0; i < n; i++) {
    const row = list[i];
    if (!row || typeof row !== 'object') continue;
    for (const k of Object.keys(row)) {
      if (row[k] !== undefined && !keySet.has(k)) {
        keySet.add(k);
        keys.push(k);
      }
    }
  }
  const dict = [];
  const dictMap = new Map();
  const intern = str => {
    let idx = dictMap.get(str);
    if (idx === undefined) {
      idx = dict.length;
      dict.push(str);
      dictMap.set(str, idx);
    }
    return idx;
  };
  const cols = [];
  const sparseThreshold = Math.ceil(n * 0.6);
  for (const key of keys) {
    let absentCount = 0;
    let emptyArrCount = 0;
    let stringCount = 0;
    let nonNullNonStr = 0;
    const uniqueStrings = new Set();
    let capExceeded = false;
    const maxDictUnique = Math.max(64, Math.floor(n * 0.5));
    const primCounts = new Map();
    let bestPrim = undefined;
    let bestPrimCount = 0;
    let trackPrim = true;
    for (let i = 0; i < n; i++) {
      const row = list[i];
      const v = row && typeof row === 'object' ? row[key] : undefined;
      if (v === undefined) {
        absentCount++;
        continue;
      }
      if (Array.isArray(v)) {
        if (v.length === 0) emptyArrCount++;
        nonNullNonStr++;
        continue;
      }
      if (v === null) {
        if (trackPrim) {
          const c = (primCounts.get(null) || 0) + 1;
          primCounts.set(null, c);
          if (c > bestPrimCount) { bestPrimCount = c; bestPrim = null; }
          if (bestPrimCount + (n - 1 - i) < sparseThreshold) trackPrim = false;
        }
        continue;
      }
      const tv = typeof v;
      if (tv === 'string') {
        stringCount++;
        if (!capExceeded) {
          uniqueStrings.add(v);
          if (uniqueStrings.size > maxDictUnique) capExceeded = true;
        }
        if (trackPrim) {
          const c = (primCounts.get(v) || 0) + 1;
          primCounts.set(v, c);
          if (c > bestPrimCount) { bestPrimCount = c; bestPrim = v; }
          if (bestPrimCount + (n - 1 - i) < sparseThreshold) trackPrim = false;
        }
      } else if (tv === 'number' || tv === 'boolean') {
        nonNullNonStr++;
        if (trackPrim) {
          const c = (primCounts.get(v) || 0) + 1;
          primCounts.set(v, c);
          if (c > bestPrimCount) { bestPrimCount = c; bestPrim = v; }
          if (bestPrimCount + (n - 1 - i) < sparseThreshold) trackPrim = false;
        }
      } else {
        nonNullNonStr++;
      }
    }
    const useDict = stringCount > 0 && nonNullNonStr === 0 && !capExceeded;
    if (absentCount >= sparseThreshold) {
      const pairs = [];
      if (useDict) {
        for (let i = 0; i < n; i++) {
          const v = list[i]?.[key];
          if (v !== undefined) pairs.push(i, v === null ? -1 : intern(v));
        }
        cols.push([key, 3, pairs]);
      } else {
        for (let i = 0; i < n; i++) {
          const v = list[i]?.[key];
          if (v !== undefined) pairs.push(i, v);
        }
        cols.push([key, 2, pairs]);
      }
      continue;
    }
    if (absentCount === 0 && emptyArrCount >= sparseThreshold) {
      const pairs = [];
      for (let i = 0; i < n; i++) {
        const v = list[i]?.[key];
        if (!Array.isArray(v) || v.length !== 0) pairs.push(i, v);
      }
      cols.push([key, 4, pairs]);
      continue;
    }
    if (absentCount === 0 && bestPrimCount >= sparseThreshold) {
      const pairs = [];
      if (useDict) {
        const baseIdx = bestPrim === null ? -1 : intern(bestPrim);
        for (let i = 0; i < n; i++) {
          const v = list[i]?.[key];
          if (v !== bestPrim) pairs.push(i, v === null ? -1 : intern(v));
        }
        cols.push([key, 6, baseIdx, pairs]);
      } else {
        for (let i = 0; i < n; i++) {
          const v = list[i]?.[key];
          if (!Object.is(v, bestPrim)) pairs.push(i, v);
        }
        cols.push([key, 5, bestPrim, pairs]);
      }
      continue;
    }
    const omit = absentCount > 0 ? [] : null;
    if (useDict) {
      const values = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = list[i]?.[key];
        if (v === undefined) {
          values[i] = -1;
          omit.push(i);
        } else {
          values[i] = v === null ? -1 : intern(v);
        }
      }
      cols.push(omit ? [key, 1, values, omit] : [key, 1, values]);
    } else {
      const values = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = list[i]?.[key];
        if (v === undefined) {
          values[i] = null;
          omit.push(i);
        } else {
          values[i] = v;
        }
      }
      cols.push(omit ? [key, 0, values, omit] : [key, 0, values]);
    }
  }
  return { v: 1, n, d: dict, c: cols };
}

function isStrictlyAscendingIndices(indices, n) {
  let prev = -1;
  for (let j = 0; j < indices.length; j++) {
    const idx = indices[j];
    if (!Number.isInteger(idx) || idx <= prev || idx >= n) return false;
    prev = idx;
  }
  return true;
}

export function decodeCompactRows(packed) {
  if (Array.isArray(packed)) return packed;
  if (!packed || typeof packed !== 'object' || packed.v !== 1 || !Number.isInteger(packed.n) || packed.n < 0 || !Array.isArray(packed.d) || !Array.isArray(packed.c)) {
    throw new Error('Invalid compact rows payload');
  }
  const n = packed.n;
  const dict = packed.d;
  const rows = new Array(n);
  for (let i = 0; i < n; i++) rows[i] = {};
  let skip = null;
  for (const col of packed.c) {
    if (!Array.isArray(col) || col.length < 3) continue;
    const key = col[0];
    const mode = col[1];
    if (mode === 0) {
      const vals = col[2];
      const omit = col[3];
      if (Array.isArray(omit) && omit.length > 0) {
        if (isStrictlyAscendingIndices(omit, n)) {
          let start = 0;
          for (let j = 0; j < omit.length; j++) {
            const end = omit[j];
            for (let i = start; i < end; i++) rows[i][key] = vals[i];
            start = end + 1;
          }
          for (let i = start; i < n; i++) rows[i][key] = vals[i];
        } else {
          skip ??= new Uint8Array(n);
          for (let j = 0; j < omit.length; j++) {
            const rowIdx = omit[j];
            if (rowIdx >= 0 && rowIdx < n) skip[rowIdx] = 1;
          }
          for (let i = 0; i < n; i++) {
            if (skip[i]) skip[i] = 0;
            else rows[i][key] = vals[i];
          }
        }
      } else {
        for (let i = 0; i < n; i++) rows[i][key] = vals[i];
      }
    } else if (mode === 1) {
      const idxs = col[2];
      const omit = col[3];
      if (Array.isArray(omit) && omit.length > 0) {
        if (isStrictlyAscendingIndices(omit, n)) {
          let start = 0;
          for (let j = 0; j < omit.length; j++) {
            const end = omit[j];
            for (let i = start; i < end; i++) {
              const idx = idxs[i];
              rows[i][key] = idx < 0 ? null : dict[idx];
            }
            start = end + 1;
          }
          for (let i = start; i < n; i++) {
            const idx = idxs[i];
            rows[i][key] = idx < 0 ? null : dict[idx];
          }
        } else {
          skip ??= new Uint8Array(n);
          for (let j = 0; j < omit.length; j++) {
            const rowIdx = omit[j];
            if (rowIdx >= 0 && rowIdx < n) skip[rowIdx] = 1;
          }
          for (let i = 0; i < n; i++) {
            if (skip[i]) {
              skip[i] = 0;
            } else {
              const idx = idxs[i];
              rows[i][key] = idx < 0 ? null : dict[idx];
            }
          }
        }
      } else {
        for (let i = 0; i < n; i++) {
          const idx = idxs[i];
          rows[i][key] = idx < 0 ? null : dict[idx];
        }
      }
    } else if (mode === 2) {
      const pairs = col[2];
      for (let j = 0; j < pairs.length; j += 2) rows[pairs[j]][key] = pairs[j + 1];
    } else if (mode === 3) {
      const pairs = col[2];
      for (let j = 0; j < pairs.length; j += 2) {
        const idx = pairs[j + 1];
        rows[pairs[j]][key] = idx < 0 ? null : dict[idx];
      }
    } else if (mode === 4) {
      const pairs = col[2];
      for (let i = 0; i < n; i++) rows[i][key] = [];
      for (let j = 0; j < pairs.length; j += 2) rows[pairs[j]][key] = pairs[j + 1];
    } else if (mode === 5) {
      const base = col[2];
      const pairs = col[3];
      for (let i = 0; i < n; i++) rows[i][key] = base;
      for (let j = 0; j < pairs.length; j += 2) rows[pairs[j]][key] = pairs[j + 1];
    } else if (mode === 6) {
      const baseIdx = col[2];
      const base = baseIdx < 0 ? null : dict[baseIdx];
      const pairs = col[3];
      for (let i = 0; i < n; i++) rows[i][key] = base;
      for (let j = 0; j < pairs.length; j += 2) {
        const idx = pairs[j + 1];
        rows[pairs[j]][key] = idx < 0 ? null : dict[idx];
      }
    }
  }
  return rows;
}

export function summarizeModelVariants(requests = []) {
  const validRows = [];
  const enumsByModelResp = new Map();
  for (const r of Array.isArray(requests) ? requests : []) {
    if (!r || isAuxiliaryRequest(r)) continue;
    const modelId = modelIdentity(r.model).id || '';
    const resp = typeof r.responseModel === 'string' ? r.responseModel.trim() : '';
    const enumVal = Number.isInteger(r.modelEnum) && r.modelEnum > 0 ? r.modelEnum : null;
    validRows.push({ r, modelId, resp, enumVal });
    if (resp && enumVal != null) {
      const pairKey = `${String(r.model || '')}\0${resp}`;
      let set = enumsByModelResp.get(pairKey);
      if (!set) {
        set = new Set();
        enumsByModelResp.set(pairKey, set);
      }
      set.add(enumVal);
    }
  }
  const byModel = new Map();
  const newTtftBucket = () => ({ genuine: [], buffered: [], latest: {} });
  for (const { r, modelId, resp, enumVal } of validRows) {
    let modelGroup = byModel.get(modelId);
    if (!modelGroup) {
      modelGroup = { totalRequests: 0, buckets: new Map() };
      byModel.set(modelId, modelGroup);
    }
    modelGroup.totalRequests += 1;
    const unrecorded = !resp;
    // Only split by modelEnum when two distinct enums genuinely collide on the same (model, responseModel)
    // (e.g. ambiguous #1525 vs #1530 for Hydrogen High), never across ordinary effort levels like High vs Medium/XHigh.
    const pairKey = resp ? `${String(r.model || '')}\0${resp}` : '';
    const collidingEnum = !unrecorded && enumVal != null && (enumsByModelResp.get(pairKey)?.size || 0) > 1 ? enumVal : null;
    const variantKey = unrecorded ? '__unrecorded__' : `${resp}::${collidingEnum ?? ''}`;
    let b = modelGroup.buckets.get(variantKey);
    if (!b) {
      b = {
        key: variantKey,
        responseModel: resp,
        modelEnum: collidingEnum,
        unrecorded,
        sampleModel: String(r.model || ''),
        requests: 0,
        success: 0,
        errors: 0,
        recorded: 0,
        tokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        responseTokens: 0,
        cost: 0,
        priced: 0,
        ttfts: newTtftBucket(),
        rows: []
      };
      modelGroup.buckets.set(variantKey, b);
    }
    const inTok = r.inputTokens || 0;
    const cacheTok = r.cacheReadTokens || 0;
    const outTok = r.outputTokens || 0;
    const thinkTok = r.thinkingTokens || 0;
    const respTok = r.responseTokens || 0;
    b.requests += 1;
    b.tokens += inTok + cacheTok + outTok;
    b.inputTokens += inTok;
    b.cacheReadTokens += cacheTok;
    b.outputTokens += outTok;
    b.thinkingTokens += thinkTok;
    b.responseTokens += respTok;
    if (r.status === 'success') b.success += 1;
    else if (r.status === 'error') b.errors += 1;
    else if (r.status === 'recorded') b.recorded += 1;
    if (r.costUsd != null) {
      b.cost += r.costUsd;
      b.priced += 1;
    }
    if (Number.isFinite(r.ttftMs) && r.ttftMs > 0) {
      const isBuffered = isBufferedTailFlush(outTok, r.streamingMs, requestDuration(r));
      addTtftSample(b.ttfts, r, isBuffered);
    }
    b.rows.push(r);
  }
  const result = new Map();
  for (const [modelId, modelGroup] of byModel.entries()) {
    const allBuckets = [...modelGroup.buckets.values()];
    const realBuckets = allBuckets.filter(b => !b.unrecorded);
    if (realBuckets.length < 2) continue;
    const respNameCounts = new Map();
    for (const b of realBuckets) {
      respNameCounts.set(b.responseModel, (respNameCounts.get(b.responseModel) || 0) + 1);
    }
    const variants = allBuckets.map(b => {
      const totalIn = b.inputTokens + b.cacheReadTokens;
      const samples = requestSpeedSamples(b.rows);
      const selected = selectSpeedSamples(samples);
      const speed = summarizeSpeedSamples(selected);
      const avgTps = speed.avgTps == null ? null : Number(speed.avgTps.toFixed(1));
      const avgTpsMode = samples.stream.length ? 'stream' : (samples.whole.length ? 'whole' : null);
      const whole = avgTpsMode === 'whole' ? selected : samples.whole;
      const wholeSpeed = summarizeSpeedSamples(whole).avgTps;
      const routing = b.unrecorded
        ? { kind: 'unknown', badge: '' }
        : classifyModelRouting({ model: b.sampleModel, responseModel: b.responseModel, modelEnum: b.modelEnum });
      const needsEnumTag = !b.unrecorded && b.modelEnum != null && (respNameCounts.get(b.responseModel) || 0) > 1;
      const label = b.unrecorded ? '' : (needsEnumTag ? `${b.responseModel} (#${b.modelEnum})` : b.responseModel);
      return {
        key: b.key,
        label,
        responseModel: b.responseModel,
        modelEnum: b.modelEnum,
        unrecorded: b.unrecorded,
        routingKind: routing.kind,
        routingBadge: routing.badge,
        requests: b.requests,
        sharePercent: modelGroup.totalRequests > 0 ? Number((b.requests / modelGroup.totalRequests * 100).toFixed(1)) : 0,
        success: b.success,
        errors: b.errors,
        recorded: b.recorded,
        tokens: b.tokens,
        inputTokens: b.inputTokens,
        cacheReadTokens: b.cacheReadTokens,
        outputTokens: b.outputTokens,
        thinkingTokens: b.thinkingTokens,
        responseTokens: b.responseTokens,
        cacheHitPercent: totalIn > 0 ? Number((b.cacheReadTokens / totalIn * 100).toFixed(1)) : null,
        cost: b.priced > 0 ? b.cost : null,
        priced: b.priced,
        ...summarizeTtftBucket(b.ttfts),
        streamAvgTps: avgTpsMode === 'stream' ? avgTps : null,
        wholeAvgTps: wholeSpeed == null ? null : Number(wholeSpeed.toFixed(1)),
        streamCount: avgTpsMode === 'stream' ? selected.length : 0,
        wholeCount: whole.length,
        avgTps,
        avgTpsMode,
        peakTps: speed.peakTps == null ? null : Number(speed.peakTps.toFixed(1))
      };
    }).sort((a, b) => Number(a.unrecorded) - Number(b.unrecorded) || b.requests - a.requests || b.tokens - a.tokens || a.label.localeCompare(b.label));
    result.set(modelId, { variantCount: realBuckets.length, totalRequests: modelGroup.totalRequests, variants });
  }
  return result;
}
