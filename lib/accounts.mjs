import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { atomicWriteJson } from './atomic-fs.mjs';
import { AccountFileError, parseAccountFile, readAccountFile } from './account-file.mjs';
import { readWebdavLocalFile } from './webdav-local.mjs';
import { ACTIVE_TARGET, clearStandaloneDictationToken, createCredentialVault } from './credential-vault.mjs';
import { antigravityUserDataDir } from './paths.mjs';
import { rankAutoSwitchCandidates, selectAutoSwitchCandidate } from './account-helpers.mjs';
import { planQuotaWeight } from './dashboard.mjs';
import { verifiedSwitchProfileDir, resolveSwitchScopePath } from './relaunch-worker.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AUTO_SWITCH_COOLDOWN_MS = 120 * 1000;
const PENDING_SWITCH_TTL_MS = 5 * 60 * 1000;
const DESKTOP_AUTH_SETTLE_MS = 20_000;
const AVATAR_DATA_RE = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function clone(value) {
  return structuredClone(value);
}

const ACCOUNT_NOTE_MAX_LENGTH = 80;
const ACCOUNT_NOTE_CONTROL_RE = /[\u0000-\u001f\u007f]/g;

export function sanitizeAccountNote(raw) {
  if (raw == null) return '';
  if (typeof raw !== 'string') throw new Error('备注格式无效');
  const stripped = raw.replace(ACCOUNT_NOTE_CONTROL_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!stripped) return '';
  return Array.from(stripped).slice(0, ACCOUNT_NOTE_MAX_LENGTH).join('').trim();
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function accountMetadata(account) {
  const email = normalizeEmail(account?.email);
  if (!EMAIL_RE.test(email) || typeof account.id !== 'string' || account.source === 'preview' || account.id.startsWith('preview-')) return null;
  return {
    id: createHash('sha256').update(email).digest('hex'),
    alias: typeof account.alias === 'string' ? account.alias : '',
    note: typeof account.note === 'string' ? account.note : '',
    group: typeof account.group === 'string' ? account.group : '',
    tags: Array.isArray(account.tags) ? account.tags : []
  };
}

function normalizeRefreshHash(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function hashesCollide(aHash, aRefreshHash, bHash, bRefreshHash) {
  return Boolean((aHash && bHash && aHash === bHash) || (aRefreshHash && bRefreshHash && aRefreshHash === bRefreshHash));
}

function isInvalidatedSlot(acct, info) {
  if (!acct || !info?.exists) return false;
  if (acct.invalidRefreshHash && info.refreshHash && info.refreshHash === acct.invalidRefreshHash) return true;
  if (acct.invalidCredHash && info.hash && info.hash === acct.invalidCredHash) return true;
  return false;
}

function quarantineCredential(account, info = {}) {
  account.quarantined = true;
  account.hasCredential = false;
  account.invalidCredHash = info.hash || account.credHash || account.invalidCredHash || '';
  account.invalidRefreshHash = info.refreshHash || account.refreshHash || account.invalidRefreshHash || '';
}

function emailMatches(actualEmail, expectedEmail) {
  const actual = normalizeEmail(actualEmail);
  const expected = normalizeEmail(expectedEmail);
  return Boolean(actual && expected && actual === expected);
}

function sanitizeAvatarUrl(url) {
  const value = String(url || '').trim();
  if (!value || value.length > 49152) return '';
  if (AVATAR_DATA_RE.test(value)) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') return value;
  } catch {}
  return '';
}

function sanitizeGroups(groups) {
  if (!Array.isArray(groups)) return [];
  return groups
    .filter(g => g && typeof g.displayName === 'string')
    .map(g => ({
      displayName: g.displayName,
      buckets: Array.isArray(g.buckets)
        ? g.buckets
          .filter(b => b && b.disabled !== true)
          .map(b => {
            const remainingFraction = typeof b.remainingFraction === 'number' && Number.isFinite(b.remainingFraction)
              ? Math.max(0, Math.min(1, b.remainingFraction))
              : null;
            const rawResetMs = Number.isFinite(b.resetTimeMs) ? b.resetTimeMs : null;
            const resetTimeMs = (remainingFraction != null && remainingFraction >= 1 && b.description === '') ? null : rawResetMs;
            return {
              bucketId: String(b.bucketId || ''),
              window: b.window === 'weekly' || /weekly/i.test(b.bucketId || '') ? 'weekly' : '5h',
              remainingFraction,
              resetTimeMs
            };
          })
        : []
    }));
}

function sanitizePendingSwitch(value) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.targetId !== 'string' || typeof value.targetEmail !== 'string' || !Number.isFinite(value.atMs)) return null;
  return {
    targetId: value.targetId,
    targetEmail: value.targetEmail,
    atMs: value.atMs,
    fromLsAddress: typeof value.fromLsAddress === 'string' ? value.fromLsAddress : '',
    ...(value.manual === true ? { manual: true } : {}),
    ...(typeof value.switchId === 'string' && value.switchId ? { switchId: value.switchId } : {}),
    ...(typeof value.profileDir === 'string' && value.profileDir ? { profileDir: value.profileDir } : {})
  };
}

export function createAccountsStore(
  directory = join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools'),
  {
    now = () => Date.now(),
    vault: providedVault,
    relaunch = null,
    platform = '',
    env = process.env,
    home = homedir(),
    wsl,
    lsAddress = '',
    userDataDir = '',
    appStoragePath = undefined,
    scopePath = ''
  } = {}
) {
  const path = join(directory, 'accounts.json');
  const vault = providedVault || createCredentialVault({ platform: platform || process.platform, env, home, wsl });
  const effectivePlatform = platform
    || (vault?.backend === 'win32-credman'
      ? 'win32'
      : vault?.backend === 'darwin-keychain'
        ? 'darwin'
        : (vault?.backend === 'linux-secret-service' || vault?.backend === 'wsl-wincred' ? 'linux' : process.platform));
  const resolvedUserDataDir = userDataDir
    || (typeof appStoragePath === 'string' && appStoragePath ? dirname(appStoragePath) : '')
    || (scopePath ? dirname(scopePath) : '')
    || antigravityUserDataDir({ platform: effectivePlatform, env, home, wsl });
  const resolvedAppStoragePath = appStoragePath === null || appStoragePath === ''
    ? ''
    : (appStoragePath || join(resolvedUserDataDir, 'app_storage.json'));
  const resolvedScopePath = scopePath
    || (typeof appStoragePath === 'string' && appStoragePath ? join(dirname(appStoragePath), 'credential-user-scope') : join(resolvedUserDataDir, 'credential-user-scope'));

  const strictIdentity = typeof vault?.inspectActive === 'function';
  let confirmedQuotaEmailValue = '';
  let vaultRead;
  let asyncBackupInProgress = false;

  function identityOk(actualEmail, expectedEmail) {
    if (!strictIdentity && !normalizeEmail(actualEmail)) return true;
    return emailMatches(actualEmail, expectedEmail);
  }

  function currentLsAddress(override = '') {
    return String(override || lsAddress || env?.ANTIGRAVITY_LS_ADDRESS || '').trim();
  }

  function readOnboardingState() {
    if (!resolvedAppStoragePath) return null;
    try {
      if (!existsSync(resolvedAppStoragePath)) return null;
      const parsed = JSON.parse(readFileSync(resolvedAppStoragePath, 'utf8').replace(/^\uFEFF/, ''));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const rawEmail = parsed['agy.onboarding.lastLoginUsername'] ?? parsed['jetski.onboarding.lastLoginUsername'] ?? '';
      const rawTos = parsed['agy.onboarding.lastLoginIsGcpTos'] ?? parsed['jetski.onboarding.lastLoginIsGcpTos'];
      const email = normalizeEmail(rawEmail);
      const isGcpTos = rawTos === 'true' || rawTos === true ? true : (rawTos === 'false' || rawTos === false ? false : null);
      return { email, isGcpTos };
    } catch {
      return null;
    }
  }

  let countSnapshot;

  function writeState(state) {
    atomicWriteJson(path, state, { mode: 0o600 });
    countSnapshot = undefined;
  }

  function sanitizeAccountTier(tier) {
    if (!tier || typeof tier !== 'object') return { id: '', name: '' };
    const out = {
      id: String(tier.id || '').slice(0, 120),
      name: String(tier.name || '').slice(0, 120)
    };
    if (typeof tier.description === 'string' && tier.description.trim()) {
      out.description = tier.description.trim().slice(0, 200);
    }
    if (typeof tier.upgradeSubscriptionText === 'string' && tier.upgradeSubscriptionText.trim()) {
      out.upgradeSubscriptionText = tier.upgradeSubscriptionText.trim().slice(0, 300);
    }
    if (typeof tier.upgradeSubscriptionUri === 'string' && tier.upgradeSubscriptionUri.trim()) {
      out.upgradeSubscriptionUri = tier.upgradeSubscriptionUri.trim().slice(0, 500);
    }
    if (tier.multiplier === 5 || tier.multiplier === 20) {
      out.multiplier = tier.multiplier;
    }
    return out;
  }

  function mergeAccountTier(existingTier, incomingTier) {
    const next = sanitizeAccountTier(incomingTier);
    const prev = sanitizeAccountTier(existingTier);
    const sameIdentity = Boolean(
      (prev.id || prev.name)
      && (next.id || next.name)
      && (!prev.id || !next.id || prev.id === next.id)
      && (!prev.name || !next.name || prev.name === next.name)
      && (prev.id === next.id || prev.name === next.name)
    );
    if (!sameIdentity) return next;
    const merged = {
      ...next,
      id: next.id || prev.id,
      name: next.name || prev.name
    };
    const hasIncomingEnrichment = Boolean(
      next.upgradeSubscriptionText || next.upgradeSubscriptionUri || next.multiplier
    );
    if (!hasIncomingEnrichment) {
      if (prev.description && !merged.description) merged.description = prev.description;
      if (prev.upgradeSubscriptionText) merged.upgradeSubscriptionText = prev.upgradeSubscriptionText;
      if (prev.upgradeSubscriptionUri) merged.upgradeSubscriptionUri = prev.upgradeSubscriptionUri;
      if (prev.multiplier) merged.multiplier = prev.multiplier;
    }
    return merged;
  }

  function loadState({ readOnly = false } = {}) {
    try {
      const parsed = readAccountFile(path) ?? { accounts: [] };
      const accounts = parsed.accounts
        .filter(a => a.source !== 'preview' && !a.id.startsWith('preview-'))
        .map(a => ({
          id: a.id,
          email: a.email,
          name: typeof a.name === 'string' ? a.name : '',
          alias: typeof a.alias === 'string' ? a.alias : '',
          ...(typeof a.note === 'string' ? { note: sanitizeAccountNote(a.note) } : {}),
          ...(typeof a.group === 'string' ? { group: a.group } : {}),
          ...(Array.isArray(a.tags) ? { tags: a.tags.filter(tag => typeof tag === 'string') } : {}),
          avatarUrl: sanitizeAvatarUrl(a.avatarUrl),
          tier: sanitizeAccountTier(a.tier),
          groups: sanitizeGroups(a.groups),
          ...(Array.isArray(a.availableModels) && a.availableModels.length
            ? { availableModels: [...new Set(a.availableModels.map(m => String(m || '').trim().slice(0, 80)).filter(Boolean))].slice(0, 64) }
            : {}),
          disabled: Boolean(a.disabled),
          hasCredential: a.hasCredential !== false,
          credHash: typeof a.credHash === 'string' ? a.credHash : '',
          refreshHash: normalizeRefreshHash(a.refreshHash),
          invalidCredHash: typeof a.invalidCredHash === 'string' ? a.invalidCredHash : '',
          invalidRefreshHash: normalizeRefreshHash(a.invalidRefreshHash),
          quarantined: a.quarantined === true,
          onboardingAccepted: Boolean(a.onboardingAccepted),
          isGcpTos: typeof a.isGcpTos === 'boolean' ? a.isGcpTos : null,
          syncedAtMs: Number.isFinite(a.syncedAtMs) ? a.syncedAtMs : null,
          quotaObservedAtMs: Number.isFinite(a.quotaObservedAtMs) ? a.quotaObservedAtMs : (Number.isFinite(a.syncedAtMs) ? a.syncedAtMs : null),
          lastUsedAtMs: Number.isFinite(a.lastUsedAtMs) ? a.lastUsedAtMs : null
        }));
      return {
        version: 2,
        activeId: accounts.some(a => a.id === parsed.activeId) ? parsed.activeId : '',
        recoverySlot: typeof parsed.recoverySlot?.id === 'string' && /^[a-f0-9]{12}$/i.test(parsed.recoverySlot?.hash) ? parsed.recoverySlot : null,
        pendingAlias: typeof parsed.pendingAlias === 'string' ? parsed.pendingAlias : '',
        pendingSwitch: sanitizePendingSwitch(parsed.pendingSwitch),
        lastAutoSwitchAtMs: Number.isFinite(parsed.lastAutoSwitchAtMs) ? parsed.lastAutoSwitchAtMs : 0,
        accounts
      };
    } catch (error) {
      countSnapshot = undefined;
      confirmedQuotaEmailValue = '';
      const failure = error instanceof AccountFileError ? error : new AccountFileError('账号信息格式错误');
      if (!readOnly) throw failure;
      return { activeId: '', accounts: [], readError: failure.message };
    }
  }

  function vaultCapability() {
    if (vaultRead) return vaultRead.cap;
    if (typeof vault?.probe === 'function') return vault.probe();
    return { supported: Boolean(vault?.supported), backend: vault?.backend || '', reason: '' };
  }

  function isNativeWindows(cap) {
    return wsl !== true && Boolean(platform === 'win32' || cap?.backend === 'win32-credman' || vault?.backend === 'win32-credman');
  }

  function restoresAfterExit(cap) {
    return isNativeWindows(cap) || (wsl !== true &&
      (platform === 'darwin' || cap?.backend === 'darwin-keychain' || vault?.backend === 'darwin-keychain'));
  }

  function publicAccount({ credHash, refreshHash, invalidCredHash, invalidRefreshHash, quarantined, ...rest }) {
    return rest;
  }

  function snapshotResponse(state) {
    if (state.readError) {
      return { activeId: '', accounts: [], vaultSupported: false, vaultReason: state.readError, canRecordQuota: false, lastAutoSwitchAtMs: 0 };
    }
    const cap = vaultCapability();
    return clone({
      activeId: state.activeId,
      accounts: state.accounts.map(publicAccount),
      vaultSupported: Boolean(cap.supported),
      ...(cap.reason ? { vaultReason: cap.reason } : {}),
      lastAutoSwitchAtMs: state.lastAutoSwitchAtMs || 0,
      ...(state.pendingSwitch ? { switchPending: true } : {})
    });
  }

  function readSavedInfo(accountId) {
    if (!vaultCapability().supported) return { exists: false, hash: '', email: '', refreshHash: '' };
    const cached = vaultRead?.items?.get(vault.targetFor(accountId));
    if (cached || typeof vault.inspectSaved === 'function') {
      const info = cached || vault.inspectSaved(accountId) || {};
      if (info.unavailable) throw new Error('暂时无法读取系统中保存的账号凭据，请重试');
      return {
        exists: Boolean(info.exists),
        hash: typeof info.hash === 'string' ? info.hash : '',
        email: normalizeEmail(info.email),
        emailSource: info.emailSource,
        refreshHash: normalizeRefreshHash(info.refreshHash)
      };
    }
    return { exists: Boolean(vault.hasSaved?.(accountId)), hash: '', email: '', refreshHash: '' };
  }

  function readActiveInfo() {
    if (!vaultCapability().supported) return { exists: false, hash: '', email: '', refreshHash: '' };
    const cached = vaultRead?.items?.get(ACTIVE_TARGET);
    if (cached || typeof vault.inspectActive === 'function') {
      const info = cached || vault.inspectActive() || {};
      return {
        exists: Boolean(info.exists),
        unavailable: info.unavailable === true,
        hash: typeof info.hash === 'string' ? info.hash : '',
        email: normalizeEmail(info.email),
        emailSource: info.emailSource,
        refreshHash: normalizeRefreshHash(info.refreshHash)
      };
    }
    return { exists: false, hash: '', email: '', refreshHash: '' };
  }

  function conflictingOwner(state, target, info) {
    if (!info?.refreshHash) return false;
    return state.accounts.some(other => {
      if (other.id === target?.id || !other.hasCredential || other.quarantined) return false;
      let otherRefresh = other.refreshHash;
      if (!otherRefresh) {
        const saved = readSavedInfo(other.id);
        if (saved.exists && identityOk(saved.email, other.email) && saved.refreshHash) {
          other.refreshHash = saved.refreshHash;
          otherRefresh = saved.refreshHash;
        }
      }
      return Boolean(otherRefresh && otherRefresh === info.refreshHash);
    });
  }

  function* backupActiveSteps(state, target, info = readActiveInfo(), freshLogin = false) {
    if (info.unavailable) return { ok: false, mismatch: true, actualEmail: info.email };
    if (target.quarantined) {
      const priorRefresh = target.invalidRefreshHash || target.refreshHash;
      const hasNewHash = Boolean(info.hash && info.hash !== target.credHash && info.hash !== target.invalidCredHash);
      const hasNewRefresh = !priorRefresh || Boolean(info.refreshHash && info.refreshHash !== priorRefresh);
      if (!(freshLogin && hasNewHash && hasNewRefresh)) {
        return { ok: false, mismatch: true, actualEmail: info.email };
      }
    } else if (isInvalidatedSlot(target, info)) {
      return { ok: false, mismatch: true, actualEmail: info.email };
    }
    if (conflictingOwner(state, target, info)) {
      return { ok: false, mismatch: true, actualEmail: info.email };
    }
    if (strictIdentity && (!info.exists || !emailMatches(info.email, target.email))) {
      return { ok: false, mismatch: true, actualEmail: info.email };
    }
    if (info.emailSource === 'unverified-jwt') {
      const existing = readSavedInfo(target.id);
      if (existing.exists && (!info.hash || existing.hash !== info.hash)) return { ok: false, unverified: true };
      if (existing.exists) return { ok: true, hash: existing.hash, refreshHash: existing.refreshHash };
      return { ok: false, unverified: true };
    }
    const saved = yield { target, info };
    if (saved?.ok) {
      const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || info.refreshHash;
      if (savedRefreshHash) target.refreshHash = savedRefreshHash;
      if (freshLogin) {
        target.quarantined = false;
        target.invalidCredHash = '';
        target.invalidRefreshHash = '';
      }
    }
    return saved;
  }

  function rememberRecoverySlot(state, account, active, backup) {
    if (active.emailSource === 'unverified-jwt' || !emailMatches(active.email, account.email) ||
        !/^[a-f0-9]{12}$/i.test(active.hash) || backup.hash !== active.hash) return;
    state.recoverySlot = { id: account.id, hash: active.hash };
  }

  function recoveryAccount(state) {
    const slot = state.recoverySlot;
    const account = slot && state.accounts.find(a => a.id === slot.id);
    if (!account || account.disabled || account.quarantined || !vaultCapability().supported) return null;
    const saved = readSavedInfo(account.id);
    return saved.exists && !saved.unavailable && saved.hash === slot.hash &&
      emailMatches(saved.email, account.email) && !isInvalidatedSlot(account, saved) &&
      !conflictingOwner(state, account, saved) ? publicAccount(account) : null;
  }

  function buildPendingSwitch(target, ts, deferredRestore) {
    const pending = { targetId: target.id, targetEmail: target.email, atMs: ts, fromLsAddress: currentLsAddress() };
    if (!deferredRestore) return pending;
    if (!/^[0-9a-f]{12}$/i.test(target.credHash)) throw new Error('无法校验目标账号凭据指纹，请重新登录该账号');
    try {
      const profileDir = verifiedSwitchProfileDir(resolvedUserDataDir);
      if (isNativeWindows()) resolveSwitchScopePath(profileDir, resolvedScopePath);
      return { ...pending, switchId: randomUUID(), profileDir };
    } catch {
      throw new Error('无法确认账号切换的用户数据目录或凭据缓存路径');
    }
  }

  function readSwitchReceipt(pending) {
    try {
      const receipt = JSON.parse(readFileSync(join(directory, 'relaunch-ack.json'), 'utf8'));
      if ([receipt.failedSwitchId, receipt.appliedSwitchId, receipt.switchId].includes(pending.switchId)) return receipt;
    } catch {}
    return null;
  }

  function switchFailureReason(pending, receipt, ts) {
    if (receipt?.failedSwitchId === pending.switchId || receipt?.ok === false) {
      return typeof receipt.reason === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(receipt.reason) ? receipt.reason : 'credential-switch-failed';
    }
    if (ts - pending.atMs >= PENDING_SWITCH_TTL_MS) return 'switch-confirmation-timeout';
    return '';
  }

  function clearFailedSwitch(state, pending, { resetAutoCooldown = false } = {}) {
    state.pendingSwitch = null;
    // Let a rejected launch retry, but apply the cooldown after a worker has
    // started to avoid repeatedly restarting from an unchanged, depleted account.
    if (resetAutoCooldown && state.lastAutoSwitchAtMs === pending.atMs) state.lastAutoSwitchAtMs = 0;
    writeState(state);
  }

  function hasLiveDeferredSwitch(state, ts) {
    const pending = state.pendingSwitch;
    if (!pending?.switchId) return Boolean(pending && ts - pending.atMs < PENDING_SWITCH_TTL_MS);
    if (!switchFailureReason(pending, readSwitchReceipt(pending), ts)) return true;
    clearFailedSwitch(state, pending);
    return false;
  }

  function normalizeRelaunchResult(launched, deferredRestore = false) {
    const manualRestartRequired = Boolean(launched?.manualRestartRequired) ||
      launched?.scheduled === false ||
      (deferredRestore && launched?.scheduled !== true);
    const relaunching = !manualRestartRequired;
    const relaunchReason = manualRestartRequired ? String(launched?.reason || 'relaunch-blocked') : '';
    const relaunchError = manualRestartRequired ? String(launched?.error || launched?.reason || '') : '';
    const switchMayBeApplied = Boolean(launched?.appliedSwitchId || launched?.restoreFailed);
    const manualCommand = manualRestartRequired && typeof launched?.manualCommand === 'string' ? launched.manualCommand : '';
    return { relaunching, manualRestartRequired, relaunchReason, relaunchError, manualCommand, switchMayBeApplied };
  }

  function runRelaunch(triggerRelaunch, options = undefined, deferredRestore = false) {
    if (!triggerRelaunch || typeof relaunch !== 'function') {
      return {
        relaunching: false,
        manualRestartRequired: deferredRestore,
        relaunchReason: deferredRestore ? 'relaunch-disabled' : '',
        relaunchError: '',
        manualCommand: ''
      };
    }
    try {
      const launched = options ? relaunch(options) : relaunch();
      if (launched && typeof launched.then === 'function') {
        return launched.then(
          resolved => normalizeRelaunchResult(resolved, deferredRestore),
          error => ({
            relaunching: false,
            manualRestartRequired: true,
            relaunchReason: 'relaunch-failed',
            relaunchError: error?.message || '自动重启失败',
            manualCommand: ''
          })
        );
      }
      return normalizeRelaunchResult(launched, deferredRestore);
    } catch (error) {
      return {
        relaunching: false,
        manualRestartRequired: true,
        relaunchReason: 'relaunch-failed',
        relaunchError: error?.message || '自动重启失败',
        manualCommand: ''
      };
    }
  }

  function scheduleDeferredOrImmediateRelaunch(state, target, triggerRelaunch, onboardingSync, deferredRestore, finish) {
    const pending = state.pendingSwitch;
    const relaunchOpts = deferredRestore
      ? {
          ...(onboardingSync ? { onboardingSync } : {}),
          credentialSwitch: {
            accountId: target.id,
            expectedEmail: target.email,
            ...(target.credHash ? { expectedHash: target.credHash } : {}),
            switchId: pending.switchId
          },
          profileDir: pending.profileDir,
          ...(isNativeWindows() ? { clearScopePath: join(pending.profileDir, 'credential-user-scope') } : {})
        }
      : (onboardingSync ? { onboardingSync } : undefined);

    const done = result => {
      if (deferredRestore && !result.relaunching) {
        const latest = loadState();
        if (latest.pendingSwitch?.switchId === pending.switchId) {
          clearFailedSwitch(latest, pending, { resetAutoCooldown: !result.switchMayBeApplied });
        }
        const detail = result.relaunchError || result.relaunchReason;
        const msg = result.switchMayBeApplied
          ? '未能确认账号切换，请重新打开 Antigravity 检查当前账号'
          : '未能安全重启，未执行凭据切换。请检查重启设置后重试';
        throw new Error(detail ? msg + ' (' + detail + ')' : msg);
      }
      return finish(result);
    };
    const outcome = runRelaunch(triggerRelaunch, relaunchOpts, deferredRestore);
    return outcome && typeof outcome.then === 'function' ? outcome.then(done) : done(outcome);
  }

  function saveActive({ target, info }, async = false) {
    const opts = { expectedEmail: target.email, ...(info.hash ? { expectedHash: info.hash } : {}) };
    if (async && info.hash) {
      const slot = vaultRead?.items?.get(vault.targetFor(target.id));
      if (slot?.exists && !slot.unavailable && slot.hash === info.hash && identityOk(slot.email, target.email) &&
          (!info.refreshHash || normalizeRefreshHash(slot.refreshHash) === info.refreshHash)) return { ...slot, ok: true };
      if (typeof vault.saveActiveToAsync === 'function') return vault.saveActiveToAsync(target.id, opts);
    }
    return vault.saveActiveTo(target.id, opts);
  }

  function assertNoAsyncBackup() {
    if (asyncBackupInProgress) throw new Error('正在备份账号凭据，请稍候');
  }

  function runSyncSteps(steps) {
    assertNoAsyncBackup();
    const first = steps.next();
    return first.done ? first.value : steps.next(saveActive(first.value)).value;
  }

  function backupActive(...args) {
    return runSyncSteps(backupActiveSteps(...args));
  }

  function withVaultRead(read, fn) {
    const previous = vaultRead;
    vaultRead = read;
    try { return fn(); } finally { vaultRead = previous; }
  }

  async function runWithVaultRead(steps, chooseTargets, stale) {
    const guard = state => JSON.stringify([state, state.pendingSwitch?.switchId ? readSwitchReceipt(state.pendingSwitch) : null]);
    const state = loadState();
    const before = guard(state);
    const cap = await (vault.probeAsync?.() ?? vaultCapability());
    const read = { cap };
    if (cap.supported && typeof vault.inspectManyAsync === 'function' && typeof vault.targetFor === 'function') {
      read.items = await vault.inspectManyAsync(chooseTargets(state).map(id => vault.targetFor(id)).concat(ACTIVE_TARGET));
    }
    if (before !== guard(loadState())) return withVaultRead(read, stale);
    assertNoAsyncBackup();
    const first = withVaultRead(read, () => steps.next());
    if (first.done) return first.value;
    asyncBackupInProgress = true;
    try {
      const saved = await withVaultRead(read, () => saveActive(first.value, Boolean(read.items)));
      if (before !== guard(loadState())) return withVaultRead(read, stale);
      return withVaultRead(read, () => steps.next(saved).value);
    } finally {
      asyncBackupInProgress = false;
    }
  }

  const syncSteps = Symbol();
  const refreshSteps = Symbol();
  function readMetadataState() {
    const bytes = readWebdavLocalFile(path, 8 * 1024 * 1024);
    return bytes === null ? { accounts: [] } : parseAccountFile(bytes);
  }

  const store = {
    readSyncMetadata() {
      return readMetadataState().accounts.map(accountMetadata).filter(Boolean);
    },

    writeSyncMetadata(metadata) {
      const state = readMetadataState();
      const byId = new Map(metadata.map((entry, order) => [entry.id, { entry, order }]));
      const slots = [];
      const matched = [];
      for (const [index, account] of state.accounts.entries()) {
        const current = accountMetadata(account);
        const match = byId.get(current?.id);
        if (!match) continue;
        slots.push(index);
        const patch = Object.fromEntries(['alias', 'note', 'group', 'tags'].filter(key =>
          JSON.stringify(current[key]) !== JSON.stringify(match.entry[key])
        ).map(key => [key, match.entry[key]]));
        matched.push({ account: { ...account, ...patch }, order: match.order });
      }
      if (!slots.length) return;
      matched.sort((a, b) => a.order - b.order);
      slots.forEach((slot, index) => { state.accounts[slot] = matched[index].account; });
      writeState(state);
    },

    count() {
      let stamp;
      try {
        const { ino, size, mtimeNs, ctimeNs } = statSync(path, { bigint: true });
        stamp = `${ino}:${size}:${mtimeNs}:${ctimeNs}`;
      } catch {
        countSnapshot = undefined;
      }
      if (stamp && countSnapshot?.stamp === stamp) return countSnapshot.count;
      const state = loadState({ readOnly: true });
      const count = state.accounts.length;
      if (stamp && !state.readError) countSnapshot = { stamp, count };
      return count;
    },

    async listAsync() {
      const state = loadState({ readOnly: true });
      if (state.readError) return snapshotResponse(state);
      const cap = await (vault.probeAsync?.() ?? vaultCapability());
      return withVaultRead({ cap }, () => store.list());
    },

    syncActive(snapshot) {
      return runSyncSteps(store[syncSteps](snapshot));
    },

    syncActiveAsync(snapshot) {
      return runWithVaultRead(store[syncSteps](snapshot), state => state.accounts.filter(account =>
        account.id === state.activeId || account.id === state.pendingSwitch?.targetId || emailMatches(account.email, snapshot?.email) ||
        (account.hasCredential && !account.quarantined && (!account.credHash || !account.refreshHash))
      ).map(account => account.id), () => ({ ...store.list(), canRecordQuota: false, syncSkipped: true }));
    },

    refreshCredentials(opts) {
      return runSyncSteps(store[refreshSteps](opts));
    },

    refreshCredentialsAsync(opts) {
      return runWithVaultRead(store[refreshSteps](opts), state => state.accounts.map(account => account.id), () => {
        throw new Error('账号状态已更改，请重试凭据校验');
      });
    },

    list() {
      return snapshotResponse(loadState({ readOnly: true }));
    },

    confirmedQuotaEmail() {
      return confirmedQuotaEmailValue;
    },

    canRecordQuota(email, { multiAccountEnabled = true } = {}) {
      if (!multiAccountEnabled) return true;
      const clean = normalizeEmail(email);
      return Boolean(clean && confirmedQuotaEmailValue && confirmedQuotaEmailValue === clean);
    },

    clearConfirmedQuota() {
      confirmedQuotaEmailValue = '';
    },

    *[syncSteps]({ email, name = '', avatarUrl = '', tier = null, groups = null, availableModels = null, lsAddress: overrideLs = '' } = {}) {
      confirmedQuotaEmailValue = '';
      const cleanEmail = String(email || '').trim();
      const state = loadState();
      const ts = now();
      const pending = state.pendingSwitch;
      let confirmingSwitch = false;
      let verifiedActiveInfo;
      if (pending?.switchId) {
        const receipt = readSwitchReceipt(pending);
        const applied = receipt?.appliedSwitchId === pending.switchId && receipt.state === 'launched' && receipt.ok === true;
        const fail = reason => {
          clearFailedSwitch(state, pending);
          return clone({
            ...snapshotResponse(state),
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            switchMismatch: { expectedEmail: pending.targetEmail, actualEmail: EMAIL_RE.test(cleanEmail) ? cleanEmail : '', restoreFailed: !applied, reason },
            credentialMismatch: {
              uiEmail: cleanEmail, targetEmail: pending.targetEmail, afterSwitch: true,
              ...(reason ? { reason } : {}),
              ...(reason === 'desktop-chimera-credential' ? { quarantined: true } : {})
            }
          });
        };
        const ignored = () => clone({ ...snapshotResponse(state), confirmedQuotaEmail: '', canRecordQuota: false, pendingSwitchIgnored: true, syncSkipped: true });
        const failed = switchFailureReason(pending, receipt, ts);
        if (failed) return fail(failed);
        if (applied && emailMatches(cleanEmail, pending.targetEmail)) {
          verifiedActiveInfo = readActiveInfo();
          confirmingSwitch = verifiedActiveInfo.exists && !verifiedActiveInfo.unavailable &&
            emailMatches(verifiedActiveInfo.email, pending.targetEmail);
        }
        if (!confirmingSwitch) {
          // Allow the restarted desktop to settle before treating its reported login as a mismatch.
          const restoredAt = Number.isFinite(receipt?.at) ? Math.min(ts, receipt.at) : pending.atMs;
          if (applied && ts - restoredAt >= DESKTOP_AUTH_SETTLE_MS && EMAIL_RE.test(cleanEmail) &&
              !emailMatches(cleanEmail, pending.targetEmail)) {
            const target = state.accounts.find(a => a.id === pending.targetId);
            const liveLs = currentLsAddress(overrideLs);
            const newSession = (pending.fromLsAddress && liveLs && pending.fromLsAddress !== liveLs) ||
              (Number.isFinite(receipt.at) && receipt.at >= pending.atMs && receipt.at <= ts);
            const activeInfo = readActiveInfo();
            // A refresh can rotate the blob. A matching refresh fingerprint still identifies the restored slot.
            if (target && newSession && activeInfo.exists && !activeInfo.unavailable && activeInfo.emailSource !== 'unverified-jwt' &&
                emailMatches(activeInfo.email, pending.targetEmail) &&
                (!target.credHash || hashesCollide(target.credHash, target.refreshHash, activeInfo.hash, activeInfo.refreshHash))) {
              quarantineCredential(target, { hash: target.credHash || activeInfo.hash, refreshHash: activeInfo.refreshHash });
              state.activeId = state.accounts.find(a => emailMatches(a.email, cleanEmail))?.id || '';
              return fail('desktop-chimera-credential');
            }
            return fail('desktop-account-mismatch');
          }
          if (applied && ts - restoredAt >= DESKTOP_AUTH_SETTLE_MS && verifiedActiveInfo?.exists &&
              !verifiedActiveInfo.unavailable) return fail('desktop-credential-mismatch');
          return ignored();
        }
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        return clone({ ...snapshotResponse(state), confirmedQuotaEmail: '', canRecordQuota: false });
      }
      const cap = vaultCapability();

      // Legacy immediate restore still needs to ignore the old renderer while it exits.
      if (pending && !pending.switchId) {
        const expired = ts - pending.atMs >= PENDING_SWITCH_TTL_MS;
        const oldLs = pending.fromLsAddress;
        const liveLs = currentLsAddress(overrideLs);
        const newSession = Boolean(oldLs && liveLs && oldLs !== liveLs);
        if (emailMatches(cleanEmail, pending.targetEmail) || expired) {
          state.pendingSwitch = null;
        } else if (newSession) {
          state.pendingSwitch = null;
          const failedTarget = state.accounts.find(a => a.id === pending.targetId);
          if (failedTarget) {
            const saved = cap.supported ? readSavedInfo(failedTarget.id) : {};
            quarantineCredential(failedTarget, saved);
          }
          state.activeId = state.accounts.find(a => emailMatches(a.email, cleanEmail))?.id || '';
          writeState(state);
          return clone({
            ...snapshotResponse(state), confirmedQuotaEmail: '', canRecordQuota: false,
            switchMismatch: { expectedEmail: pending.targetEmail, actualEmail: cleanEmail },
            credentialMismatch: { uiEmail: cleanEmail, targetEmail: pending.targetEmail, afterSwitch: true }
          });
        } else {
          return clone({ ...snapshotResponse(state), confirmedQuotaEmail: '', canRecordQuota: false, pendingSwitchIgnored: true, syncSkipped: true });
        }
      }

      // Guard against credential/UI drift (e.g. a stale in-process TokenSource overwrote the active keyring
      // with a previous account while the UI still displays the newer account): never clobber the displayed
      // account's vault slot or quota with another account's credential and usage.
      const activeInfo = cap.supported ? (verifiedActiveInfo || readActiveInfo()) : null;
      if (cap.supported) {
        const owner = state.accounts.find(a => normalizeEmail(a.email) === normalizeEmail(cleanEmail));
        if (strictIdentity && (!activeInfo.exists || !emailMatches(activeInfo.email, cleanEmail))) {
          return clone({
            ...snapshotResponse(state),
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: activeInfo.email
            }
          });
        }
        if (owner?.quarantined || (owner && isInvalidatedSlot(owner, activeInfo))) {
          return clone({
            ...snapshotResponse(state),
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: activeInfo.email
            }
          });
        }
        if (activeInfo.exists && activeInfo.refreshHash) {
          const prevActive = state.accounts.find(a => a.id === state.activeId);
          if (
            prevActive &&
            normalizeEmail(prevActive.email) !== normalizeEmail(cleanEmail) &&
            prevActive.hasCredential &&
            prevActive.refreshHash &&
            activeInfo.refreshHash === prevActive.refreshHash
          ) {
            const prevSaved = readSavedInfo(prevActive.id);
            if (!prevSaved.exists || identityOk(prevSaved.email, prevActive.email)) {
              return clone({
                ...snapshotResponse(state),
                confirmedQuotaEmail: '',
                canRecordQuota: false,
                credentialMismatch: {
                  uiEmail: cleanEmail,
                  credentialEmail: prevActive.email
                }
              });
            }
          }
          if (conflictingOwner(state, owner, activeInfo)) {
            return clone({
              ...snapshotResponse(state),
              confirmedQuotaEmail: '',
              canRecordQuota: false,
              credentialMismatch: {
                uiEmail: cleanEmail,
                credentialEmail: activeInfo.email
              }
            });
          }
        }
      }

      const preSnapshot = snapshotResponse(state);
      const cleanGroups = sanitizeGroups(groups);
      const cleanModels = Array.isArray(availableModels)
        ? [...new Set(availableModels.map(m => String(m || '').trim().slice(0, 80)).filter(Boolean))].slice(0, 64)
        : null;
      let target = state.accounts.find(a => a.email.toLowerCase() === cleanEmail.toLowerCase());
      if (!target) {
        const appliedAlias = String(state.pendingAlias || '').trim().slice(0, 40);
        state.pendingAlias = '';
        target = {
          id: `acct-${randomUUID().slice(0, 8)}`,
          email: cleanEmail,
          name: String(name || '').trim() || cleanEmail.split('@')[0],
          alias: appliedAlias,
          avatarUrl: sanitizeAvatarUrl(avatarUrl),
          tier: sanitizeAccountTier(tier),
          groups: cleanGroups,
          ...(cleanModels && cleanModels.length ? { availableModels: cleanModels } : {}),
          disabled: false,
          hasCredential: false,
          credHash: '',
          refreshHash: '',
          invalidCredHash: '',
          invalidRefreshHash: '',
          quarantined: false,
          onboardingAccepted: false,
          isGcpTos: null,
          syncedAtMs: cleanGroups.length > 0 ? ts : null,
          quotaObservedAtMs: cleanGroups.length > 0 ? ts : null,
          lastUsedAtMs: ts
        };
        state.accounts.push(target);
      } else {
        if (typeof name === 'string' && name.trim()) target.name = name.trim();
        const cleanAvatar = sanitizeAvatarUrl(avatarUrl);
        if (cleanAvatar) target.avatarUrl = cleanAvatar;
        if (tier && (tier.id || tier.name)) target.tier = mergeAccountTier(target.tier, tier);
        if (cleanModels && cleanModels.length) target.availableModels = cleanModels;
        if (cleanGroups.length > 0) {
          target.groups = cleanGroups;
          target.syncedAtMs = ts;
          target.quotaObservedAtMs = ts;
        }
        target.lastUsedAtMs = ts;
        if (state.pendingAlias && state.activeId !== target.id) {
          target.alias = String(state.pendingAlias).trim().slice(0, 40);
          state.pendingAlias = '';
        }
      }
      const obState = readOnboardingState();
      if (obState && obState.email && obState.email === normalizeEmail(target.email)) {
        target.onboardingAccepted = true;
        if (typeof obState.isGcpTos === 'boolean') target.isGcpTos = obState.isGcpTos;
      } else if (cleanGroups.length > 0) {
        target.onboardingAccepted = true;
      }
      state.activeId = target.id;
      if (cap.supported) {
        const saved = yield* backupActiveSteps(state, target, activeInfo, false);
        if (saved?.unverified) {
          writeState(state);
          return clone({ ...snapshotResponse(state), confirmedQuotaEmail: '', canRecordQuota: false });
        }
        if (saved?.mismatch || (strictIdentity && !saved?.ok)) {
          return clone({
            ...preSnapshot,
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: normalizeEmail(saved?.actualEmail)
            }
          });
        }
        if (saved?.ok) {
          target.hasCredential = true;
          const savedHash = typeof saved.hash === 'string' ? saved.hash : '';
          const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || activeInfo?.refreshHash || '';
          if (savedHash) target.credHash = savedHash;
          if (savedRefreshHash) target.refreshHash = savedRefreshHash;
          if (activeInfo?.emailSource !== 'unverified-jwt' && (savedHash || savedRefreshHash)) {
            // Detect duplicate/clobbered vault slots on other accounts so we never silently switch into the same token.
            for (const other of state.accounts) {
              if (other.id === target.id || other.quarantined) continue;
              let otherHash = other.credHash;
              let otherRefreshHash = other.refreshHash;
              if (other.hasCredential && (!otherHash || (savedRefreshHash && !otherRefreshHash))) {
                const info = readSavedInfo(other.id);
                if (!info.exists || !identityOk(info.email, other.email) || isInvalidatedSlot(other, info)) {
                  other.hasCredential = false;
                  other.credHash = '';
                  other.refreshHash = '';
                  continue;
                }
                if (info.hash) {
                  otherHash = info.hash;
                  other.credHash = info.hash;
                }
                if (info.refreshHash) {
                  otherRefreshHash = info.refreshHash;
                  other.refreshHash = info.refreshHash;
                }
              }
              if (hashesCollide(otherHash, otherRefreshHash, savedHash, savedRefreshHash)) {
                other.hasCredential = false;
                other.credHash = '';
                other.refreshHash = '';
              }
            }
          }
        }
      }
      if (confirmingSwitch) state.pendingSwitch = null;
      writeState(state);
      confirmedQuotaEmailValue = normalizeEmail(target.email);
      return clone({
        ...snapshotResponse(state),
        confirmedQuotaEmail: confirmedQuotaEmailValue,
        canRecordQuota: Boolean(confirmedQuotaEmailValue),
        ...(pending?.manual && emailMatches(confirmedQuotaEmailValue, pending.targetEmail) ? { manualSwitchConfirmed: true } : {})
      });
    },

    prepareAdd({ pendingAlias = '' } = {}) {
      assertNoAsyncBackup();
      const state = loadState();
      const active = state.accounts.find(a => a.id === state.activeId);
      const ts = now();
      const cap = vaultCapability();
      const deferredRestore = restoresAfterExit(cap);
      const hasPendingSwitch = deferredRestore ? hasLiveDeferredSwitch(state, ts)
        : Boolean(state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS);
      if (deferredRestore && hasPendingSwitch) {
        throw new Error('正在切换账号，请稍候');
      }
      state.pendingSwitch = null;
      if (!cap.supported) {
        throw new Error(cap.reason || '当前系统不支持凭据库操作，无法添加多账号');
      }
      const prevActiveInfo = readActiveInfo();
      let prevCredHash = prevActiveInfo.hash || '';
      let prevRefreshHash = prevActiveInfo.refreshHash || '';
      let backedUpId = '';
      if (active && !hasPendingSwitch) {
        const saved = backupActive(state, active, prevActiveInfo, false);
        if (saved?.mismatch || saved?.unverified) {
          // A conflicting label isn't evidence of ownership. Leave both backups alone to prevent chimera contamination.
        } else if (!saved?.ok || !vault.hasSaved(active.id)) {
          const detail = typeof saved?.error === 'string' && saved.error.trim() ? `（${saved.error.trim()}）` : '';
          throw new Error(`无法保存当前账号凭证${detail}，已取消添加操作以保护当前登录`);
        } else {
          active.hasCredential = true;
          if (typeof saved.hash === 'string' && saved.hash) {
            active.credHash = saved.hash;
            prevCredHash = saved.hash;
          }
          const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || prevActiveInfo.refreshHash;
          if (savedRefreshHash) {
            active.refreshHash = savedRefreshHash;
            prevRefreshHash = savedRefreshHash;
          }
          backedUpId = active.id;
          rememberRecoverySlot(state, active, prevActiveInfo, saved);
        }
      }
      state.pendingAlias = String(pendingAlias || '').trim().slice(0, 40);
      writeState(state);
      return clone({
        ok: true,
        backedUpId,
        prevCredHash,
        prevRefreshHash,
        ...snapshotResponse(state)
      });
    },

    completeAdd({ email = '', prevEmail = '', prevCredHash = '', prevRefreshHash = '', triggerRelaunch = true } = {}) {
      assertNoAsyncBackup();
      confirmedQuotaEmailValue = '';
      const state = loadState();
      const cleanEmail = String(email || '').trim();
      const normEmail = normalizeEmail(cleanEmail);
      const normPrevEmail = normalizeEmail(prevEmail);
      const ts = now();
      const cap = vaultCapability();
      const deferredRestore = restoresAfterExit(cap);
      if (deferredRestore && hasLiveDeferredSwitch(state, ts)) throw new Error('正在切换账号，请稍候');
      const activeInfo = cap.supported ? readActiveInfo() : { exists: false, hash: '', email: '', refreshHash: '' };
      const uiUnchanged = Boolean(normPrevEmail && normEmail && normEmail === normPrevEmail);
      const keyringUnchanged = Boolean(prevCredHash && activeInfo.exists && activeInfo.hash && activeInfo.hash === prevCredHash);

      // Cancelled / no-op sign-in: neither UI email nor active keyring changed.
      if (uiUnchanged && keyringUnchanged) {
        if (state.pendingAlias) {
          state.pendingAlias = '';
          writeState(state);
        }
        const existing = state.accounts.find(a => normalizeEmail(a.email) === normEmail) || null;
        return clone({
          ok: true,
          relaunching: false,
          manualRestartRequired: false,
          ...(existing ? { account: publicAccount(existing) } : {}),
          ...snapshotResponse(state)
        });
      }

      const prevAcct = normPrevEmail ? state.accounts.find(a => normalizeEmail(a.email) === normPrevEmail) : null;
      const effectivePrevRefreshHash = normalizeRefreshHash(prevRefreshHash) || prevAcct?.refreshHash || '';

      // Detect chimera credentials where OAuth updated refresh_token while leaving stale id_token_email === prevEmail,
      // or where UI switched to a new email while the keyring still carries prevEmail's refresh_token.
      if (cap.supported && activeInfo.exists && normPrevEmail && normEmail && normEmail !== normPrevEmail) {
        if (activeInfo.email && emailMatches(activeInfo.email, normPrevEmail)) {
          const prevSlot = prevAcct ? readSavedInfo(prevAcct.id) : { exists: false, refreshHash: '' };
          if (
            activeInfo.refreshHash &&
            effectivePrevRefreshHash &&
            activeInfo.refreshHash !== effectivePrevRefreshHash &&
            (!prevSlot.refreshHash || activeInfo.refreshHash !== prevSlot.refreshHash)
          ) {
            throw new Error(`检测到混合登录凭据（系统凭据仍标记为 ${activeInfo.email}，但刷新令牌已变化），为防止凭据串号已中止保存，请重启 Antigravity 后重新登录 ${cleanEmail}`);
          }
        } else if (activeInfo.refreshHash && effectivePrevRefreshHash && activeInfo.refreshHash === effectivePrevRefreshHash) {
          throw new Error(`检测到系统凭据仍使用原账号刷新令牌，未获取到 ${cleanEmail} 的独立凭据，请重启 Antigravity 后重新登录该账号`);
        }
      }

      // Slow-Redux fallback: OAuth wrote a new account credential to the OS keyring before UI capabilities().email caught up.
      const keyringChanged = !prevCredHash || Boolean(activeInfo.hash && activeInfo.hash !== prevCredHash);
      const keyringAheadOfUi = Boolean(
        cap.supported && activeInfo.exists && activeInfo.email && activeInfo.emailSource !== 'unverified-jwt' && keyringChanged
        && (!normEmail || uiUnchanged)
        && (!normPrevEmail || activeInfo.email !== normPrevEmail)
      );
      const effectiveEmail = keyringAheadOfUi ? activeInfo.email : normEmail;
      if (cap.supported && strictIdentity && (!activeInfo.exists || !emailMatches(activeInfo.email, effectiveEmail))) {
        throw new Error('无法确认新账号的系统凭据，已取消保存，请重新登录');
      }
      let target = effectiveEmail
        ? state.accounts.find(a => normalizeEmail(a.email) === effectiveEmail)
        : state.accounts.find(a => a.id === state.activeId);

      if (!target && effectiveEmail && EMAIL_RE.test(effectiveEmail) && cap.supported && activeInfo.exists && identityOk(activeInfo.email, effectiveEmail)) {
        const appliedAlias = String(state.pendingAlias || '').trim().slice(0, 40);
        state.pendingAlias = '';
        const displayEmail = keyringAheadOfUi ? activeInfo.email : cleanEmail;
        target = {
          id: `acct-${randomUUID().slice(0, 8)}`,
          email: displayEmail,
          name: displayEmail.split('@')[0],
          alias: appliedAlias,
          avatarUrl: '',
          tier: { id: '', name: '' },
          groups: [],
          disabled: false,
          hasCredential: false,
          credHash: '',
          refreshHash: '',
          invalidCredHash: '',
          invalidRefreshHash: '',
          quarantined: false,
          onboardingAccepted: false,
          isGcpTos: null,
          syncedAtMs: null,
          lastUsedAtMs: ts
        };
        state.accounts.push(target);
      } else if (target && keyringAheadOfUi && state.pendingAlias && state.activeId !== target.id) {
        target.alias = String(state.pendingAlias).trim().slice(0, 40);
        state.pendingAlias = '';
      }

      if (!target) {
        return clone({
          ok: true,
          relaunching: false,
          manualRestartRequired: false,
          ...snapshotResponse(state)
        });
      }

      let targetSaved = cap.supported ? readSavedInfo(target.id) : { exists: false, hash: '', email: '', refreshHash: '' };

      if (cap.supported) {
        if (strictIdentity && (!activeInfo.exists || !emailMatches(activeInfo.email, target.email))) {
          throw new Error(`系统凭据仍指向 ${activeInfo.email || '未知账号'}，未检测到 ${target.email} 的有效凭据，请先重启 Antigravity 后再重新登录该账号`);
        }
        if (activeInfo.refreshHash) {
          const existingOwner = state.accounts.find(a =>
            a.id !== target.id && a.hasCredential && !a.quarantined && a.refreshHash && a.refreshHash === activeInfo.refreshHash
          );
          if (existingOwner) {
            const ownerSlot = readSavedInfo(existingOwner.id);
            if (!ownerSlot.exists || identityOk(ownerSlot.email, existingOwner.email)) {
              throw new Error(`检测到系统凭据刷新令牌与账号 ${existingOwner.email} 重复，为防止凭据串号已中止保存，请重启 Antigravity 后重新登录 ${target.email}`);
            }
          }
        }
        if (conflictingOwner(state, target, activeInfo)) {
          throw new Error('凭据所属账号不一致，请重新登录');
        }
        if (target.quarantined || !targetSaved.exists || (activeInfo.hash && targetSaved.hash !== activeInfo.hash) || isInvalidatedSlot(target, targetSaved)) {
          // Only an independently reported UI email matching target.email can authorize quarantine recovery.
          const uiConfirmed = emailMatches(normEmail, target.email);
          const saved = backupActive(state, target, activeInfo, uiConfirmed);
          if (!saved?.ok) {
            throw new Error('无法确认或保存新账号凭据，请重新登录');
          }
          target.hasCredential = true;
          const savedHash = typeof saved.hash === 'string' ? saved.hash : '';
          const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || activeInfo.refreshHash;
          if (savedHash) target.credHash = savedHash;
          if (savedRefreshHash) target.refreshHash = savedRefreshHash;
          if (activeInfo?.emailSource !== 'unverified-jwt' && (savedHash || savedRefreshHash)) {
            for (const other of state.accounts) {
              if (!other.quarantined && other.id !== target.id && hashesCollide(other.credHash, other.refreshHash, savedHash, savedRefreshHash)) {
                other.hasCredential = false;
                other.credHash = '';
                other.refreshHash = '';
              }
            }
          }
          targetSaved = {
            exists: true,
            hash: target.credHash,
            email: normalizeEmail(saved.email || activeInfo.email),
            refreshHash: target.refreshHash
          };
        }
      }

      const currentHash = activeInfo.hash || targetSaved.hash || target.credHash || '';
      const targetEmail = normalizeEmail(target.email);
      const accountChanged = Boolean(normPrevEmail && targetEmail && normPrevEmail !== targetEmail);
      const tokenRotated = Boolean(normPrevEmail && prevCredHash && currentHash && prevCredHash !== currentHash);
      const needsRelaunch = accountChanged || tokenRotated;

      if (needsRelaunch && cap.backend === 'linux-secret-service' && wsl !== true) clearStandaloneDictationToken(home);

      if (!needsRelaunch) {
        writeState(state);
        return clone({
          ok: true,
          relaunching: false,
          manualRestartRequired: false,
          account: publicAccount(target),
          ...snapshotResponse(state)
        });
      }

      // Antigravity's language_server retains prior account TokenSources after an in-place OAuth login;
      // relaunch cleanly with pendingSwitch protection so background token refreshes cannot overwrite the new account.
      target.lastUsedAtMs = ts;
      if (!deferredRestore) state.activeId = target.id;
      if (targetSaved.hash) target.credHash = targetSaved.hash;
      state.pendingSwitch = buildPendingSwitch(target, ts, deferredRestore);
      writeState(state);

      const shouldSyncOnboarding = Boolean(target.onboardingAccepted || target.syncedAtMs != null || (Array.isArray(target.groups) && target.groups.length > 0));
      const onboardingSync = shouldSyncOnboarding
        ? { email: target.email, isGcpTos: typeof target.isGcpTos === 'boolean' ? target.isGcpTos : null }
        : null;
      const finish = ({ relaunching, manualRestartRequired, relaunchReason, relaunchError, manualCommand }) => clone({
        ok: true,
        accountChanged: true,
        relaunching,
        manualRestartRequired,
        ...(manualRestartRequired ? { relaunchReason, manualCommand } : {}),
        ...(relaunchError ? { relaunchError } : {}),
        account: publicAccount(target),
        ...snapshotResponse(state)
      });
      return scheduleDeferredOrImmediateRelaunch(state, target, triggerRelaunch, onboardingSync, deferredRestore, finish);
    },

    previousWorkingAccount() {
      return recoveryAccount(loadState({ readOnly: true }));
    },

    restorePreviousAccount(accountId) {
      const state = loadState();
      const ts = now();
      if (restoresAfterExit(vaultCapability()) ? hasLiveDeferredSwitch(state, ts)
        : state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS) {
        throw new Error('正在切换账号，请稍候');
      }
      if (recoveryAccount(state)?.id !== accountId || !accountId) return { ok: false };
      return store.switchAccount(accountId, { restorePrevious: true });
    },

    switchAccount(accountId, { auto = false, triggerRelaunch = true, restorePrevious = false } = {}) {
      assertNoAsyncBackup();
      const state = loadState();
      const target = state.accounts.find(a => a.id === accountId);
      if (!target) throw new Error('账号不存在');
      const cap = vaultCapability();
      const deferredRestore = restoresAfterExit(cap);
      if (!restorePrevious && target.id === state.activeId && !state.pendingSwitch) {
        const verifyIdentity = deferredRestore || (cap.supported && strictIdentity);
        if (!verifyIdentity || (emailMatches(confirmedQuotaEmailValue, target.email) &&
            emailMatches(readActiveInfo().email, target.email))) {
          return clone({ ok: true, unchanged: true, account: publicAccount(target), ...snapshotResponse(state) });
        }
      }
      confirmedQuotaEmailValue = '';
      const ts = now();
      if (target.disabled) {
        throw new Error('该账号已禁用，请先启用后再切换');
      }
      if (!cap.supported) throw new Error(cap.reason || '当前系统不支持凭据切换');
      const current = state.accounts.find(a => a.id === state.activeId);
      const hasLivePendingSwitch = deferredRestore ? hasLiveDeferredSwitch(state, ts)
        : Boolean(state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS);
      if (deferredRestore && hasLivePendingSwitch) {
        throw new Error('正在切换账号，请稍候');
      }
      if (auto && state.lastAutoSwitchAtMs && ts - state.lastAutoSwitchAtMs < AUTO_SWITCH_COOLDOWN_MS) {
        throw new Error('自动切换冷却中');
      }
      if (target.quarantined) {
        throw new Error('已隔离该账号的本地凭据，请点击“添加账号”重新登录该账号');
      }
      if (!restorePrevious && current && current.id !== target.id && !hasLivePendingSwitch) {
        const activeInfo = readActiveInfo();
        const backup = backupActive(state, current, activeInfo, false);
        if (backup?.ok) {
          rememberRecoverySlot(state, current, activeInfo, backup);
          current.hasCredential = true;
          if (typeof backup.hash === 'string' && backup.hash) current.credHash = backup.hash;
          const backupRefreshHash = normalizeRefreshHash(backup.refreshHash);
          if (backupRefreshHash) current.refreshHash = backupRefreshHash;
        }
        // On mismatch, do NOT auto-backup into another account's slot (prevents chimera contamination).
      }
      const targetInfo = readSavedInfo(target.id);
      if (!targetInfo.exists) {
        target.hasCredential = false;
        target.credHash = '';
        target.refreshHash = '';
        writeState(state);
        throw new Error('该账号尚未保存有效凭证，请点击“添加账号”重新登录该账号');
      }
      if (isInvalidatedSlot(target, targetInfo)) {
        target.hasCredential = false;
        target.credHash = '';
        target.refreshHash = '';
        writeState(state);
        throw new Error('该账号的本地凭据已失效或曾导致串号，请点击“添加账号”重新登录该账号');
      }
      if (!identityOk(targetInfo.email, target.email) || conflictingOwner(state, target, targetInfo)) {
        target.hasCredential = false;
        target.credHash = '';
        target.refreshHash = '';
        writeState(state);
        throw new Error(`该账号的本地凭据属于 ${targetInfo.email || '未知账号'}，与当前账号不一致，请点击“添加账号”重新登录该账号`);
      }
      if (current && current.id !== target.id && hashesCollide(current.credHash, current.refreshHash, targetInfo.hash, targetInfo.refreshHash)) {
        target.hasCredential = false;
        target.credHash = '';
        target.refreshHash = '';
        writeState(state);
        throw new Error('该账号的本地凭据与当前账号重复，请点击“添加账号”重新登录该账号');
      }
      const collidingOther = state.accounts.find(a =>
        a.id !== target.id &&
        a.id !== current?.id &&
        a.hasCredential &&
        !a.quarantined &&
        hashesCollide(a.credHash, a.refreshHash, targetInfo.hash, targetInfo.refreshHash)
      );
      if (collidingOther) {
        target.hasCredential = false;
        target.credHash = '';
        target.refreshHash = '';
        writeState(state);
        throw new Error(`该账号的本地凭据与账号 ${collidingOther.email} 重复，请点击“添加账号”重新登录该账号`);
      }

      // On native Windows and macOS, old language servers may rewrite the active credential until they exit.
      // Never fall back to live restoreInPlace() while Antigravity/LS are still running.
      if (deferredRestore) {
        if (!/^[0-9a-f]{12}$/i.test(targetInfo.hash)) {
          throw new Error('无法校验目标账号凭据指纹，请重新登录该账号');
        }
        target.hasCredential = true;
        target.credHash = targetInfo.hash;
        if (targetInfo.refreshHash) target.refreshHash = targetInfo.refreshHash;
      } else {
        if (cap.backend === 'linux-secret-service' && wsl !== true) clearStandaloneDictationToken(home);
        const restored = vault.restoreToActive(target.id, {
          expectedEmail: target.email,
          ...(targetInfo.hash ? { expectedHash: targetInfo.hash } : {})
        });
        if (!restored?.ok) {
          if (restored?.mismatch) {
            target.hasCredential = false;
            target.credHash = '';
            target.refreshHash = '';
            writeState(state);
            throw new Error(`该账号的本地凭据属于 ${restored.actualEmail || '其他账号'}，与当前账号不一致，请点击“添加账号”重新登录该账号`);
          }
          throw new Error(restored?.error || '写入目标账号凭证失败，请重试');
        }
        target.hasCredential = true;
        if (typeof restored.hash === 'string' && restored.hash) target.credHash = restored.hash;
        const restoredRefreshHash = normalizeRefreshHash(restored.refreshHash) || targetInfo.refreshHash;
        if (restoredRefreshHash) target.refreshHash = restoredRefreshHash;
      }

      target.lastUsedAtMs = ts;
      // Keep state.activeId on the current account until the relaunched session confirms.
      if (!deferredRestore) state.activeId = target.id;
      state.pendingSwitch = buildPendingSwitch(target, ts, deferredRestore);
      if (auto) state.lastAutoSwitchAtMs = ts;
      else state.pendingSwitch.manual = true;
      writeState(state);

      const shouldSyncOnboarding = Boolean(target.onboardingAccepted || target.syncedAtMs != null || (Array.isArray(target.groups) && target.groups.length > 0));
      const onboardingSync = shouldSyncOnboarding
        ? { email: target.email, isGcpTos: typeof target.isGcpTos === 'boolean' ? target.isGcpTos : null }
        : null;
      const finish = ({ relaunching, manualRestartRequired, relaunchReason, relaunchError, manualCommand }) => clone({
        ok: true,
        relaunching,
        manualRestartRequired,
        ...(manualRestartRequired ? { relaunchReason, manualCommand } : {}),
        ...(relaunchError ? { relaunchError } : {}),
        account: publicAccount(target),
        ...snapshotResponse(state)
      });
      return scheduleDeferredOrImmediateRelaunch(state, target, triggerRelaunch, onboardingSync, deferredRestore, finish);
    },

    renameAccount(accountId, alias = '') {
      const state = loadState();
      const target = state.accounts.find(a => a.id === accountId);
      if (!target) throw new Error('账号不存在');
      target.alias = String(alias || '').trim().slice(0, 40);
      writeState(state);
      return clone({
        ok: true,
        account: publicAccount(target),
        ...snapshotResponse(state)
      });
    },

    setAccountNote(accountId, note = '') {
      if (typeof accountId !== 'string' || !accountId.trim()) {
        throw new Error('账号 ID 无效');
      }
      if (note != null && typeof note !== 'string') {
        throw new Error('备注格式无效');
      }
      const cleanNote = sanitizeAccountNote(note);
      const state = loadState();
      const target = state.accounts.find(a => a.id === accountId.trim());
      if (!target) throw new Error('账号不存在');
      target.note = cleanNote;
      writeState(state);
      return clone({
        ok: true,
        account: publicAccount(target),
        ...snapshotResponse(state)
      });
    },

    recordQuotaSnapshot(email, groups, observedAt = now()) {
      const cleanEmail = normalizeEmail(email);
      if (!cleanEmail) return false;
      const cleanGroups = sanitizeGroups(groups);
      if (!cleanGroups.length) return false;
      const state = loadState();
      const target = state.accounts.find(a => normalizeEmail(a.email) === cleanEmail);
      if (!target) return false;
      const ts = Number.isFinite(observedAt) && observedAt > 0 ? Math.floor(observedAt) : now();
      const unchanged = JSON.stringify(target.groups) === JSON.stringify(cleanGroups)
        && Number.isFinite(target.quotaObservedAtMs)
        && ts - target.quotaObservedAtMs < 30_000;
      if (unchanged) return true;
      target.groups = cleanGroups;
      target.syncedAtMs = ts;
      target.quotaObservedAtMs = ts;
      writeState(state);
      return true;
    },

    setDisabled(accountId, disabled) {
      const state = loadState();
      const target = state.accounts.find(a => a.id === accountId);
      if (!target) throw new Error('账号不存在');
      target.disabled = Boolean(disabled);
      writeState(state);
      return clone({
        ok: true,
        account: publicAccount(target),
        ...snapshotResponse(state)
      });
    },

    reorderAccounts(orderedIds = []) {
      if (!Array.isArray(orderedIds)) throw new Error('排序参数无效');
      const state = loadState();
      const byId = new Map(state.accounts.map(a => [a.id, a]));
      const next = [];
      const seen = new Set();
      for (const id of orderedIds) {
        if (typeof id === 'string' && byId.has(id) && !seen.has(id)) {
          seen.add(id);
          next.push(byId.get(id));
        }
      }
      for (const acct of state.accounts) {
        if (!seen.has(acct.id)) next.push(acct);
      }
      state.accounts = next;
      writeState(state);
      return clone({
        ok: true,
        ...snapshotResponse(state)
      });
    },

    removeAccount(accountId) {
      assertNoAsyncBackup();
      const state = loadState();
      const index = state.accounts.findIndex(a => a.id === accountId);
      if (index < 0) throw new Error('账号不存在');
      if (state.accounts[index].id === state.activeId) {
        throw new Error('请先切换到其他账号后再移除');
      }
      state.accounts.splice(index, 1);
      writeState(state);
      try { vault?.removeSaved?.(accountId); } catch {}
      return clone({
        ok: true,
        ...snapshotResponse(state)
      });
    },

    *[refreshSteps]({ accountId = '' } = {}) {
      const state = loadState();
      const cap = vaultCapability();
      if (!cap.supported) throw new Error(cap.reason || '当前系统不支持凭据库校验');
      const ts = now();
      const hasLivePendingSwitch = Boolean(state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS);
      const active = state.accounts.find(a => a.id === state.activeId);

      // Refresh active account's backup first when not mid-switch.
      if (active && !hasLivePendingSwitch && (!accountId || accountId === active.id)) {
        const saved = yield* backupActiveSteps(state, active, readActiveInfo(), false);
        if (saved?.ok) {
          active.hasCredential = true;
          if (typeof saved.hash === 'string' && saved.hash) active.credHash = saved.hash;
          const savedRefreshHash = normalizeRefreshHash(saved.refreshHash);
          if (savedRefreshHash) active.refreshHash = savedRefreshHash;
        } else {
          const info = readSavedInfo(active.id);
          const ownerOk = !active.quarantined && info.exists && identityOk(info.email, active.email) && !isInvalidatedSlot(active, info) && !conflictingOwner(state, active, info);
          active.hasCredential = ownerOk;
          if (!active.quarantined) {
            active.credHash = ownerOk ? (info.hash || '') : '';
            active.refreshHash = ownerOk ? (info.refreshHash || '') : '';
          }
        }
      }

      const targets = accountId
        ? state.accounts.filter(a => a.id === accountId)
        : state.accounts;
      if (accountId && targets.length === 0) throw new Error('账号不存在');

      const seenHashes = new Map();
      const seenRefreshHashes = new Map();
      if (active?.hasCredential && !active.quarantined) {
        if (active.credHash) seenHashes.set(active.credHash, active.id);
        if (active.refreshHash) seenRefreshHashes.set(active.refreshHash, active.id);
      }
      if (accountId) {
        for (const other of state.accounts) {
          if (other.id === accountId || other.id === active?.id || !other.hasCredential || other.quarantined) continue;
          if (other.credHash && !seenHashes.has(other.credHash)) seenHashes.set(other.credHash, other.id);
          if (other.refreshHash && !seenRefreshHashes.has(other.refreshHash)) seenRefreshHashes.set(other.refreshHash, other.id);
        }
      }

      let valid = 0, invalid = 0;
      for (const acct of targets) {
        if (acct.id === active?.id) {
          if (acct.hasCredential && !acct.quarantined) valid++; else invalid++;
          continue;
        }
        const info = readSavedInfo(acct.id);
        if (acct.quarantined || !info.exists || !identityOk(info.email, acct.email) || isInvalidatedSlot(acct, info) || conflictingOwner(state, acct, info)) {
          acct.hasCredential = false;
          if (!acct.quarantined) {
            acct.credHash = '';
            acct.refreshHash = '';
          }
          invalid++;
          continue;
        }
        if (
          (info.hash && seenHashes.has(info.hash) && seenHashes.get(info.hash) !== acct.id) ||
          (info.refreshHash && seenRefreshHashes.has(info.refreshHash) && seenRefreshHashes.get(info.refreshHash) !== acct.id)
        ) {
          acct.hasCredential = false;
          acct.credHash = '';
          acct.refreshHash = '';
          invalid++;
          continue;
        }
        acct.hasCredential = true;
        if (info.hash) {
          acct.credHash = info.hash;
          seenHashes.set(info.hash, acct.id);
        }
        if (info.refreshHash) {
          acct.refreshHash = info.refreshHash;
          seenRefreshHashes.set(info.refreshHash, acct.id);
        }
        valid++;
      }
      writeState(state);
      return clone({
        ok: true,
        checked: targets.length,
        valid,
        invalid,
        ...(accountId ? { account: publicAccount(targets[0]) } : {}),
        ...snapshotResponse(state)
      });
    },

    refreshLocalQuotas({ accountId = '' } = {}) {
      const state = loadState();
      const ts = now();
      const targets = accountId
        ? state.accounts.filter(a => a.id === accountId)
        : state.accounts;
      if (accountId && targets.length === 0) throw new Error('账号不存在');
      let updatedBuckets = 0;
      for (const acct of targets) {
        if (acct.id === state.activeId) continue;
        for (const group of acct.groups || []) {
          for (const bucket of group.buckets || []) {
            const snapshotAfterReset = Number.isFinite(acct.syncedAtMs) && Number.isFinite(bucket.resetTimeMs) && acct.syncedAtMs >= bucket.resetTimeMs;
            if (Number.isFinite(bucket.resetTimeMs) && !snapshotAfterReset && ts >= bucket.resetTimeMs && bucket.remainingFraction != null && bucket.remainingFraction < 1) {
              bucket.remainingFraction = 1;
              updatedBuckets++;
            }
          }
        }
      }
      writeState(state);
      return clone({
        ok: true,
        updatedBuckets,
        ...snapshotResponse(state)
      });
    },

    pickAutoSwitch(depletedGroupKey = '', { activeModel = '', autoSwitchQuotaGroup = 'any' } = {}) {
      const state = loadState();
      const ts = now();
      const elapsed = ts - (state.lastAutoSwitchAtMs || 0);
      const cooldownRemainingMs = elapsed < AUTO_SWITCH_COOLDOWN_MS ? AUTO_SWITCH_COOLDOWN_MS - elapsed : 0;
      const ranked = rankAutoSwitchCandidates(state.accounts, state.activeId, depletedGroupKey, ts, 0.05, { activeModel, autoSwitchQuotaGroup, planWeight: planQuotaWeight });
      const candidates = ranked.map(item => publicAccount(item.acct));
      const candidate = candidates[0] || null;
      return clone({ candidate, candidates, cooldownRemainingMs });
    }
  };
  return store;
}
