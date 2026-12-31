export function resolveCurrentAccount(store, capabilities) {
  const accounts = Array.isArray(store?.accounts) ? store.accounts : [];
  const email = String(capabilities?.email || '').trim();
  if (!email) {
    if (store?.switchPending) return null;
    return accounts.find(account => account.id === store?.activeId) || null;
  }

  const key = email.toLowerCase();
  const saved = accounts.find(account => String(account.email || '').trim().toLowerCase() === key);
  if (saved) return saved;
  const rawTier = capabilities?.tier && typeof capabilities.tier === 'object' ? capabilities.tier : null;
  return {
    id: 'live-current',
    email,
    name: capabilities.name || email.split('@')[0],
    alias: '',
    avatarUrl: capabilities.avatarUrl || '',
    tier: {
      id: rawTier?.id || capabilities.planId || capabilities.subscription?.id || '',
      name: rawTier?.name || capabilities.plan || capabilities.subscription?.label || '',
      ...(typeof rawTier?.description === 'string' && rawTier.description ? { description: rawTier.description } : {}),
      ...(typeof rawTier?.upgradeSubscriptionText === 'string' && rawTier.upgradeSubscriptionText ? { upgradeSubscriptionText: rawTier.upgradeSubscriptionText } : {}),
      ...(typeof rawTier?.upgradeSubscriptionUri === 'string' && rawTier.upgradeSubscriptionUri ? { upgradeSubscriptionUri: rawTier.upgradeSubscriptionUri } : {}),
      ...(capabilities.subscription?.multiplier === 5 || capabilities.subscription?.multiplier === 20 ? { multiplier: capabilities.subscription.multiplier } : {})
    }
  };
}

export function quotaGroupMeta(group = {}, index = 0) {
  const displayName = String(group.displayName || '').trim();
  const bucketIds = (Array.isArray(group.buckets) ? group.buckets : []).map(b => String(b?.bucketId || '')).join(' ');
  const combined = `${displayName} ${bucketIds}`;
  if (/argon/i.test(combined)) {
    return { key: 'argon', shortName: 'Argon', compactName: 'Argon' };
  }
  if (/claude|gpt|openai|\b3p\b/i.test(combined)) {
    return { key: 'claude', shortName: 'Claude / GPT', compactName: 'Claude/GPT' };
  }
  if (/gemini/i.test(combined)) {
    return { key: 'gemini', shortName: 'Gemini', compactName: 'Gemini' };
  }
  const slug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const label = displayName || `Group ${index + 1}`;
  return { key: slug || `group-${index}`, shortName: label, compactName: label };
}

export function resolveModelQuotaGroup(modelLabel = '', groups = []) {
  let raw = String(modelLabel || '').trim();
  if (!raw) return '';
  const isOrchestrator = /^orchestrator\b/i.test(raw);
  if (isOrchestrator) {
    const inner = raw.match(/\(([^)]+)\)/);
    if (inner?.[1]) raw = inner[1].trim();
  }
  const list = Array.isArray(groups) ? groups : [];
  const hasGroups = list.length > 0;
  const groupKeys = hasGroups
    ? list.map((g, i) => (typeof g?.key === 'string' && g.key) ? g.key : quotaGroupMeta(g, i).key)
    : [];
  const hasArgon = !hasGroups || groupKeys.includes('argon');
  if (hasArgon && /argon/i.test(raw)) return 'argon';
  if (/claude|gpt|openai|\b3p\b/i.test(raw)) return 'claude';
  if (isOrchestrator || /gemini|argon/i.test(raw)) return 'gemini';
  return '';
}

export function accountBucketStatus(bucket = {}, now = Date.now(), opts = {}) {
  const isActive = Boolean(opts?.isActive);
  const syncedAtMs = Number.isFinite(opts?.syncedAtMs) ? opts.syncedAtMs : null;
  const rawFraction = typeof bucket.remainingFraction === 'number' && Number.isFinite(bucket.remainingFraction)
    ? Math.max(0, Math.min(1, bucket.remainingFraction))
    : null;
  const rawResetMs = Number.isFinite(bucket.resetTimeMs) ? bucket.resetTimeMs : null;
  const resetTimeMs = (rawFraction != null && rawFraction >= 1 && bucket.description === '') ? null : rawResetMs;
  const window = bucket.window === 'weekly' || /weekly/i.test(bucket.bucketId || '') ? 'weekly' : '5h';
  const snapshotAfterReset = syncedAtMs != null && resetTimeMs != null && syncedAtMs >= resetTimeMs;
  const isReset = Boolean(
    !isActive &&
    !snapshotAfterReset &&
    resetTimeMs != null &&
    now >= resetTimeMs &&
    rawFraction != null &&
    rawFraction < 1
  );
  const effectiveFraction = isReset ? 1 : rawFraction;
  const tone = effectiveFraction == null
    ? 'unknown'
    : effectiveFraction < 0.1
      ? 'critical'
      : effectiveFraction < 0.25
        ? 'warning'
        : 'ok';
  return {
    bucketId: bucket.bucketId || '',
    window,
    rawFraction,
    effectiveFraction,
    resetTimeMs,
    isReset,
    tone
  };
}

export function summarizeAccountQuota(account = {}, now = Date.now(), opts = {}) {
  const isActive = Boolean(opts?.isActive);
  const syncedAtMs = Number.isFinite(opts?.syncedAtMs)
    ? opts.syncedAtMs
    : (Number.isFinite(account?.syncedAtMs) ? account.syncedAtMs : null);
  const bucketOpts = { isActive, syncedAtMs };
  const seenKeys = new Set();
  const groups = (Array.isArray(account.groups) ? account.groups : []).map((g, index) => {
    const meta = quotaGroupMeta(g, index);
    let key = meta.key;
    if (seenKeys.has(key)) key = `${key}-${index}`;
    seenKeys.add(key);
    return {
      displayName: g.displayName || meta.shortName,
      shortName: meta.shortName,
      compactName: meta.compactName,
      key,
      buckets: (Array.isArray(g.buckets) ? g.buckets : [])
        .filter(b => b && b.disabled !== true)
        .map(b => accountBucketStatus(b, now, bucketOpts))
    };
  });
  const allBuckets = groups.flatMap(g => g.buckets);
  let lowestBucket = null;
  for (const b of allBuckets) {
    if (b.effectiveFraction == null) continue;
    if (!lowestBucket || b.effectiveFraction < lowestBucket.effectiveFraction ||
      (b.effectiveFraction === lowestBucket.effectiveFraction && b.window === '5h' && lowestBucket.window !== '5h')) {
      lowestBucket = b;
    }
  }
  const hasResetBucket = allBuckets.some(b => b.isReset);
  const overallTone = allBuckets.some(b => b.tone === 'critical')
    ? 'critical'
    : allBuckets.some(b => b.tone === 'warning')
      ? 'warning'
      : lowestBucket != null
        ? 'ok'
        : 'unknown';
  return { groups, lowestBucket, hasResetBucket, overallTone };
}

export function formatRelativeTime(timestampMs, now = Date.now(), language = 'zh-CN') {
  if (!Number.isFinite(timestampMs)) return '-';
  const en = language === 'en', tw = language === 'zh-TW';
  const diffSec = Math.max(0, Math.floor((now - timestampMs) / 1000));
  if (!en && !language.startsWith('zh-')) {
    const relative = new Intl.RelativeTimeFormat(language, {numeric:'auto'});
    if (diffSec < 60) return relative.format(0,'second');
    const [unit, divisor] = diffSec < 3600 ? ['minute',60] : diffSec < 86400 ? ['hour',3600] : ['day',86400];
    return relative.format(-Math.floor(diffSec/divisor),unit);
  }
  if (diffSec < 60) return en ? 'Just now' : tw ? '剛剛' : '刚刚';
  if (diffSec < 3600) {
    const m = Math.floor(diffSec / 60);
    return en ? `${m}m ago` : tw ? `${m} 分鐘前` : `${m} 分钟前`;
  }
  if (diffSec < 86400) {
    const h = Math.floor(diffSec / 3600);
    return en ? `${h}h ago` : tw ? `${h} 小時前` : `${h} 小时前`;
  }
  const d = Math.floor(diffSec / 86400);
  return en ? `${d}d ago` : `${d} 天前`;
}

export function formatResetCountdown(resetTimeMs, now = Date.now(), language = 'zh-CN') {
  if (!Number.isFinite(resetTimeMs)) return '';
  const en = language === 'en', tw = language === 'zh-TW';
  const diffMs = resetTimeMs - now;
  if (diffMs <= 0) return '';
  const totalMin = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (!en && !language.startsWith('zh-')) {
    const duration = [[days,'day'],[hours,'hour'],[mins,'minute']].filter(([value])=>value).slice(0,2)
      .map(([value,unit])=>new Intl.NumberFormat(language,{style:'unit',unit,unitDisplay:'short'}).format(value)).join(' ');
    const labels = {fr:'Réinitialisation dans',ja:'リセットまで',ko:'초기화까지',de:'Zurücksetzung in',es:'Se restablece en',ru:'Сброс через',vi:'Đặt lại sau','pt-BR':'Redefine em',tr:'Sıfırlanmasına',th:'รีเซ็ตใน'};
    return `${labels[language] || 'Resets in'} ${duration}`;
  }
  if (days > 0) {
    if (en) return hours > 0 ? `Resets in ${days}d ${hours}h` : `Resets in ${days}d`;
    return tw
      ? (hours > 0 ? `${days} 天 ${hours} 小時後重置` : `${days} 天後重置`)
      : (hours > 0 ? `${days} 天 ${hours} 小时后重置` : `${days} 天后重置`);
  }
  if (hours > 0) {
    if (en) return mins > 0 ? `Resets in ${hours}h ${mins}m` : `Resets in ${hours}h`;
    return tw
      ? (mins > 0 ? `${hours} 小時 ${mins} 分鐘後重置` : `${hours} 小時後重置`)
      : (mins > 0 ? `${hours} 小时 ${mins} 分钟后重置` : `${hours} 小时后重置`);
  }
  return en ? `Resets in ${mins}m` : tw ? `${mins} 分鐘後重置` : `${mins} 分钟后重置`;
}

export function formatCompactCountdown(resetTimeMs, now = Date.now()) {
  if (!Number.isFinite(resetTimeMs)) return '';
  const diffMs = resetTimeMs - now;
  if (diffMs <= 0) return '';
  const totalMin = Math.max(1, Math.ceil(diffMs / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${mins}m`;
}

export function accountInitials(account = {}) {
  const source = String(account.name || account.email || account.alias || 'A').trim();
  return Array.from(source)[0]?.toUpperCase() || 'A';
}

export function normalizeModelCapability(label = '') {
  let raw = String(label || '').trim();
  if (!raw) return '';
  if (/^orchestrator\b/i.test(raw)) {
    const inner = raw.match(/\(([^)]+)\)/);
    if (inner?.[1]) raw = inner[1].trim();
  }
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(minimal|low|medium|high|xhigh|max|thinking|extra\s+high)\b/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/g, '$1-$2')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function isFreeTier(account = {}) {
  const txt = `${account?.tier?.id || ''} ${account?.tier?.name || ''}`.toLowerCase();
  return /\bfree\b|g1-free/.test(txt);
}

// "Orchestrator (Neon)" and a bare "Orchestrator" name Gemini orchestrators. Their ids do not follow the label.
function geminiOrchestratorVariant(label = '') {
  const match = /^orchestrator\b\s*(?:\(([^)]*)\))?/i.exec(String(label || '').trim());
  if (!match) return '';
  const variant = normalizeModelCapability(match[1] || 'carbon').replace(/^gemini-(?:\d+-)?/, '');
  return /claude|gpt|openai/.test(variant) ? '' : (variant || 'carbon');
}

// Returns null when the account has no saved model list or no model is given.
function accountListsModel(account = {}, activeModel = '') {
  const norm = normalizeModelCapability(activeModel);
  const ids = (Array.isArray(account?.availableModels) ? account.availableModels : [])
    .map(id => String(id || '').trim())
    // Plans without a model can still list it as a "-disabled" placeholder.
    .filter(id => id && !/-disabled$/i.test(id));
  const avail = ids.map(normalizeModelCapability).filter(Boolean);
  if (!norm || !account?.availableModels?.length) return null;
  const variant = geminiOrchestratorVariant(activeModel);
  if (variant) {
    const listed = ids.filter(id => /orchestrator/i.test(id));
    if (listed.length) {
      const base = 'gemini-pro-orchestrator';
      const wanted = variant === 'carbon' ? [base, `${base}-carbon`]
        : variant === 'argon' ? [`${base}-argon`, `${base}-g1-pro`]
          : [`${base}-${variant}`];
      return listed.some(id => wanted.includes(id.toLowerCase()) || geminiOrchestratorVariant(id) === variant);
    }
  }
  const model = variant ? `gemini-${variant}` : norm;
  const wanted = /^gemini-4-[a-z]/.test(model)
    ? [model, `gemini-${model.slice('gemini-4-'.length)}`]
    : /^gemini-(?!\d)[a-z]/.test(model)
      ? [model, `gemini-4-${model.slice('gemini-'.length)}`]
      : [model];
  return avail.some(m => wanted.some(cand => m === cand || m.startsWith(`${cand}-`) || cand.startsWith(`${m}-`)));
}

export function accountSupportsModel(account = {}, activeModel = '', depletedGroupKey = '') {
  const variant = geminiOrchestratorVariant(activeModel);
  const norm = variant ? `gemini-${variant}` : normalizeModelCapability(activeModel);
  const summary = summarizeAccountQuota(account);
  const activeGroup = activeModel ? resolveModelQuotaGroup(activeModel, summary.groups) : '';
  const wantGroup = depletedGroupKey || activeGroup;
  if (accountListsModel(account, activeModel) === false) return false;
  const groupKeys = new Set(summary.groups.map(g => g.key));
  if (wantGroup === 'gemini') {
    if (groupKeys.size > 0 && !groupKeys.has('gemini')) return false;
  }
  if (wantGroup === 'claude' || activeGroup === 'claude') {
    if (groupKeys.size > 0 && !groupKeys.has('claude')) return false;
    if (isFreeTier(account) && !groupKeys.has('claude')) return false;
  }
  if (wantGroup === 'argon' || activeGroup === 'argon') {
    if (groupKeys.size > 0 && !groupKeys.has('argon')) return false;
    if (isFreeTier(account)) return false;
  }
  if (norm && /gemini-(?:4-)?(?:neon|carbon|argon)|\bargon\b|claude-opus/i.test(norm) && isFreeTier(account)) {
    return false;
  }
  return true;
}

export function rankAutoSwitchCandidates(
  accounts = [],
  activeId = '',
  depletedGroupKey = '',
  now = Date.now(),
  minFraction = 0.05,
  { activeModel = '', autoSwitchQuotaGroup = 'any', planWeight = null } = {}
) {
  const mode = ['any', 'active', 'gemini', 'claude'].includes(autoSwitchQuotaGroup) ? autoSwitchQuotaGroup : 'any';
  const resolvedActiveGroup = activeModel ? resolveModelQuotaGroup(activeModel) : '';
  const targetGroupKey = (mode === 'gemini' || mode === 'claude')
    ? mode
    : mode === 'active'
      ? ((depletedGroupKey === 'gemini' && resolvedActiveGroup === 'argon') ? 'gemini' : (resolvedActiveGroup || depletedGroupKey))
      : depletedGroupKey;
  // A model the current account does not list comes from elsewhere, such as a custom provider.
  // No account would match it, so choose by quota alone.
  const listedByActive = accountListsModel((accounts || []).find(acct => acct && acct.id === activeId), activeModel);
  const isExternalModel = listedByActive === false || (listedByActive === null && !resolvedActiveGroup);
  const effectiveActiveModel = isExternalModel || ((mode === 'gemini' || mode === 'claude') && resolvedActiveGroup !== mode)
    ? ''
    : activeModel;
  const eligible = [];
  for (const acct of accounts || []) {
    if (!acct || acct.id === activeId || acct.disabled || acct.hasCredential === false) continue;
    if (!accountSupportsModel(acct, effectiveActiveModel, targetGroupKey)) continue;
    const summary = summarizeAccountQuota(acct, now);
    let targetGroup = null;
    if (targetGroupKey) {
      const matching = summary.groups.find(g => g.key === targetGroupKey);
      if (!matching && summary.groups.length > 0) continue;
      targetGroup = matching || null;
    } else {
      targetGroup = summary.groups[0] || null;
    }
    const allBuckets = targetGroup ? targetGroup.buckets : summary.groups.flatMap(g => g.buckets);
    const b5 = allBuckets.find(b => b.window === '5h');
    const bw = allBuckets.find(b => b.window === 'weekly');
    if (b5 && b5.effectiveFraction != null && b5.effectiveFraction <= minFraction) continue;
    if (bw && bw.effectiveFraction != null && bw.effectiveFraction <= minFraction) continue;
    const score5h = b5?.effectiveFraction ?? (bw?.effectiveFraction ?? 0.5);
    const scoreWeekly = bw?.effectiveFraction ?? 1;
    // Prefer finishing an account whose 7-day weekly timer is already ticking (with >= 15% left)
    // before prematurely activating a brand-new untouched 100% weekly account.
    const activeWeeklyReady = Boolean(
      bw &&
      bw.resetTimeMs != null &&
      bw.resetTimeMs > now &&
      !bw.isReset &&
      bw.effectiveFraction != null &&
      bw.effectiveFraction < 1 &&
      bw.effectiveFraction >= 0.15 &&
      score5h >= 0.15
    );
    // The same percentage is worth more on a bigger plan. The 5-hour share counts double because it runs out
    // first, but a few percent there must not outweigh a much fuller week.
    const room = (planWeight?.(acct.tier) || 1) * (2 * score5h + scoreWeekly);
    eligible.push({ acct, room, score5h, scoreWeekly, activeWeeklyReady, lastUsed: acct.lastUsedAtMs || 0 });
  }
  eligible.sort((a, b) => {
    if (a.activeWeeklyReady !== b.activeWeeklyReady) return a.activeWeeklyReady ? -1 : 1;
    if (Math.abs(b.room - a.room) > 1e-9) return b.room - a.room;
    if (b.score5h !== a.score5h) return b.score5h - a.score5h;
    return a.lastUsed - b.lastUsed;
  });
  return eligible;
}

export function selectAutoSwitchCandidate(
  accounts = [],
  activeId = '',
  depletedGroupKey = '',
  now = Date.now(),
  minFraction = 0.05,
  options = {}
) {
  return rankAutoSwitchCandidates(accounts, activeId, depletedGroupKey, now, minFraction, options)[0]?.acct || null;
}

export function weeklyPaceSummary(bucket, now = Date.now()) {
  if (!bucket || typeof bucket !== 'object' || !Number.isFinite(now)) return null;
  const isWeekly = bucket.isWeekly === true
    || (bucket.isWeekly !== false && (
      bucket.window === 'weekly'
      || bucket.win === 'weekly'
      || /weekly/i.test(String(bucket.bucketId || bucket.id || ''))
    ));
  if (!isWeekly) return null;

  const rawFraction = bucket.remaining?.case === 'remainingFraction'
    ? bucket.remaining.value
    : (typeof bucket.remainingFraction === 'number'
      ? bucket.remainingFraction
      : (typeof bucket.effectiveFraction === 'number' ? bucket.effectiveFraction : bucket.fraction));
  if (typeof rawFraction !== 'number' || !Number.isFinite(rawFraction) || rawFraction < 0 || rawFraction > 1) return null;

  const rawResetMs = Number.isFinite(bucket.resetTimeMs)
    ? bucket.resetTimeMs
    : (Number.isFinite(bucket.resetMs) ? bucket.resetMs : null);
  const resetTimeMs = (rawFraction >= 1 && bucket.description === '') ? null : rawResetMs;
  if (resetTimeMs == null || !Number.isFinite(resetTimeMs) || resetTimeMs <= now) return null;

  const DAY_MS = 86_400_000;
  const SEVEN_DAYS_MS = 7 * DAY_MS;
  const EARLY_MS = 6 * 3_600_000;
  const EPS = 1e-9;

  const cycleStartMs = Number.isFinite(bucket.cycleStartMs) && bucket.cycleStartMs > 0 && bucket.cycleStartMs < resetTimeMs
    ? bucket.cycleStartMs
    : (resetTimeMs - SEVEN_DAYS_MS);
  const cycleDurationMs = Math.max(DAY_MS, resetTimeMs - cycleStartMs);
  const elapsedMs = Math.max(0, Math.min(cycleDurationMs, now - cycleStartMs));
  const remainingMs = Math.max(0, resetTimeMs - now);
  const elapsedDays = elapsedMs / DAY_MS;
  const totalDays = cycleDurationMs / DAY_MS;
  const remainingDays = remainingMs / DAY_MS;
  const totalCycleDays = Math.max(1, Math.round(totalDays));
  const dayIndex = Math.min(totalCycleDays, Math.max(1, Math.floor(elapsedDays) + 1));
  const expectedRemainingFraction = Math.max(0, Math.min(1, remainingMs / cycleDurationMs));
  const remainingFraction = rawFraction;
  const usedFraction = Math.max(0, Math.min(1, 1 - remainingFraction));
  const deltaFraction = remainingFraction - expectedRemainingFraction;

  let status = 'steady';
  if (remainingFraction >= 0.999) status = 'untouched';
  else if (elapsedMs < EARLY_MS) status = 'early';
  else if (deltaFraction <= -0.10 + EPS) status = 'fast';
  else if (deltaFraction >= 0.05 - EPS) status = 'surplus';

  const isFinalDay = remainingDays > 0 && remainingDays < 1;
  const dailyBudgetFraction = remainingDays >= 1
    ? remainingFraction / remainingDays
    : (remainingDays > 0 ? remainingFraction : 0);

  let projectedDaysLeft = null;
  if (elapsedMs >= EARLY_MS && usedFraction >= 0.02 - EPS && elapsedDays > 0) {
    const usedRatePerDay = usedFraction / elapsedDays;
    if (usedRatePerDay > 0) {
      projectedDaysLeft = Math.min(99, remainingFraction / usedRatePerDay);
    }
  }
  const willLastUntilReset = projectedDaysLeft != null && projectedDaysLeft >= remainingDays - EPS;

  return {
    cycleStartMs,
    resetTimeMs,
    cycleDurationMs,
    elapsedMs,
    remainingMs,
    elapsedDays,
    totalDays,
    remainingDays,
    dayIndex,
    totalCycleDays,
    remainingFraction,
    usedFraction,
    expectedRemainingFraction,
    deltaFraction,
    status,
    dailyBudgetFraction,
    isFinalDay,
    projectedDaysLeft,
    willLastUntilReset
  };
}

export function buildBurnCurveSparkline(rawPoints = [], {
  width = 200,
  height = 56,
  padX = 6,
  padLeft,
  padRight,
  padY = 6,
  smooth = 'auto'
} = {}) {
  const w = Number.isFinite(width) && width >= 40 ? Math.round(width) : 200;
  const h = Number.isFinite(height) && height >= 24 ? Math.round(height) : 56;
  const px = Number.isFinite(padX) && padX >= 0 ? Math.min(padX, w / 4) : 6;
  const pl = Number.isFinite(padLeft) && padLeft >= 0 ? Math.min(padLeft, w / 2) : px;
  const pr = Number.isFinite(padRight) && padRight >= 0 ? Math.min(padRight, w / 2) : px;
  const py = Number.isFinite(padY) && padY >= 0 ? Math.min(padY, h / 4) : 6;
  const plotW = Math.max(1, w - pl - pr);
  const plotH = Math.max(1, h - py * 2);
  const round2 = v => Number(v.toFixed(2));
  const yFor = frac => round2(py + (1 - frac) * plotH);
  const refLines = [
    { pct: 100, y: yFor(1) },
    { pct: 50, y: yFor(0.5) },
    { pct: 0, y: yFor(0) }
  ];

  const valid = [];
  if (Array.isArray(rawPoints)) {
    for (const item of rawPoints) {
      const atMs = Number(item?.atMs ?? item?.timestampMs);
      const rawFrac = typeof item?.fraction === 'number'
        ? item.fraction
        : (typeof item?.remainingFraction === 'number' ? item.remainingFraction : NaN);
      if (!Number.isFinite(atMs) || atMs <= 0 || !Number.isFinite(rawFrac)) continue;
      valid.push({
        atMs: Math.floor(atMs),
        fraction: Math.max(0, Math.min(1, rawFrac))
      });
    }
  }
  valid.sort((a, b) => a.atMs - b.atMs);
  const deduped = [];
  for (const pt of valid) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.atMs === pt.atMs) deduped[deduped.length - 1] = pt;
    else deduped.push(pt);
  }
  // Guard against cross-cycle reset jumps (e.g. 0% -> 100%): keep only the latest post-reset segment.
  let cycleSliceStart = 0;
  for (let i = 1; i < deduped.length; i++) {
    if (deduped[i].fraction - deduped[i - 1].fraction >= 0.15) {
      cycleSliceStart = i;
    }
  }
  const series = cycleSliceStart > 0 ? deduped.slice(cycleSliceStart) : deduped;

  const sampleCount = series.length;
  if (sampleCount === 0) {
    return {
      width: w,
      height: h,
      sampleCount: 0,
      hasCurve: false,
      points: [],
      polylinePoints: '',
      linePath: '',
      areaPath: '',
      refLines,
      latestPoint: null,
      firstAtMs: null,
      lastAtMs: null,
      startFraction: null,
      endFraction: null,
      deltaPercent: 0,
      consumedPercent: 0,
      spanMs: 0,
      tone: 'ok'
    };
  }

  const firstAtMs = series[0].atMs;
  const lastAtMs = series[sampleCount - 1].atMs;
  const spanMs = Math.max(0, lastAtMs - firstAtMs);
  const coords = series.map((pt, index) => {
    const ratio = sampleCount === 1
      ? 1
      : (spanMs > 0 ? (pt.atMs - firstAtMs) / spanMs : index / (sampleCount - 1));
    return {
      atMs: pt.atMs,
      fraction: pt.fraction,
      x: round2(pl + ratio * plotW),
      y: yFor(pt.fraction)
    };
  });

  const startFraction = series[0].fraction;
  const endFraction = series[sampleCount - 1].fraction;
  const deltaPercent = Number(((endFraction - startFraction) * 100).toFixed(1));
  const consumedPercent = Number(Math.max(0, (startFraction - endFraction) * 100).toFixed(1));
  const tone = endFraction < 0.1 ? 'critical' : endFraction < 0.25 ? 'warning' : 'ok';
  const latestPoint = coords[coords.length - 1];

  if (sampleCount < 2) {
    return {
      width: w,
      height: h,
      sampleCount,
      hasCurve: false,
      points: coords,
      polylinePoints: '',
      linePath: '',
      areaPath: '',
      refLines,
      latestPoint,
      firstAtMs,
      lastAtMs,
      startFraction,
      endFraction,
      deltaPercent: 0,
      consumedPercent: 0,
      spanMs: 0,
      tone
    };
  }

  const polylinePoints = coords.map(pt => `${pt.x},${pt.y}`).join(' ');
  const useSmooth = smooth === true || (smooth === 'auto' && sampleCount <= 36);
  // Monotonic horizontal-tangent cubic Bezier for sparse curves; straight segments for denser curves.
  let linePath = `M ${coords[0].x} ${coords[0].y}`;
  if (useSmooth) {
    for (let i = 1; i < coords.length; i++) {
      const p0 = coords[i - 1];
      const p1 = coords[i];
      const midX = round2((p0.x + p1.x) / 2);
      linePath += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
  } else {
    for (let i = 1; i < coords.length; i++) {
      linePath += ` L ${coords[i].x} ${coords[i].y}`;
    }
  }
  const baseY = yFor(0);
  const areaPath = `${linePath} L ${latestPoint.x} ${baseY} L ${coords[0].x} ${baseY} Z`;

  return {
    width: w,
    height: h,
    sampleCount,
    hasCurve: true,
    points: coords,
    polylinePoints,
    linePath,
    areaPath,
    refLines,
    latestPoint,
    firstAtMs,
    lastAtMs,
    startFraction,
    endFraction,
    deltaPercent,
    consumedPercent,
    spanMs,
    tone
  };
}

export function formatBurnSpan(spanMs, language = 'zh-CN') {
  if (!Number.isFinite(spanMs) || spanMs <= 0) return '';
  const totalMin = Math.max(1, Math.round(spanMs / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const zh = String(language || '').startsWith('zh-');
  const tw = language === 'zh-TW';
  if (days > 0) {
    if (zh) return hours > 0 ? `${days} 天 ${hours} ${tw ? '小時' : '小时'}` : `${days} 天`;
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    if (zh) return mins > 0 ? `${hours} ${tw ? '小時' : '小时'} ${mins} ${tw ? '分鐘' : '分钟'}` : `${hours} ${tw ? '小時' : '小时'}`;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return zh ? `${mins} ${tw ? '分鐘' : '分钟'}` : `${mins}m`;
}
