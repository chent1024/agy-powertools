import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomicWriteJson } from './atomic-fs.mjs';
import { createCredentialVault, sshHostScope } from './credential-vault.mjs';
import { rankAutoSwitchCandidates } from './account-helpers.mjs';
import { planQuotaWeight } from './dashboard.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AUTO_SWITCH_COOLDOWN_MS = 120 * 1000;
const PENDING_SWITCH_TTL_MS = 5 * 60 * 1000;
const REMOTE_PROBE_CACHE_MS = 10 * 1000;
const AVATAR_DATA_RE = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function clone(value) {
  return structuredClone(value);
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeRefreshHash(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function emailMatches(actualEmail, expectedEmail) {
  const actual = normalizeEmail(actualEmail);
  const expected = normalizeEmail(expectedEmail);
  return Boolean(actual && expected && actual === expected);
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

function sanitizePids(pids) {
  if (!Array.isArray(pids)) return [];
  return [...new Set(pids.map(n => Number(n)).filter(n => Number.isInteger(n) && n > 1))].sort((a, b) => a - b);
}

function sanitizePendingSwitch(value) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.targetId !== 'string' || typeof value.targetEmail !== 'string' || !Number.isFinite(value.atMs)) return null;
  return {
    targetId: value.targetId,
    targetEmail: value.targetEmail,
    atMs: value.atMs,
    fromLsPids: sanitizePids(value.fromLsPids),
    ...(value.manual === true ? { manual: true } : {})
  };
}

function remoteApplyError(result, fallback) {
  const message = result?.error || fallback;
  return sanitizePids(result?.stoppedPids).length
    ? new Error(`${message}。远端 language_server 已停止，请重连 SSH 窗口。`)
    : new Error(message);
}

function publicAccount({ credHash, refreshHash, invalidCredHash, invalidRefreshHash, quarantined, ...rest }) {
  return rest;
}

export function sshAccountsFilePath(directory, host) {
  return join(directory, `ssh-accounts-${sshHostScope(host)}.json`);
}

export function createSshHostAccountsManager(
  directory = join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools'),
  {
    now = () => Date.now(),
    vault = createCredentialVault({ sshEnvelopeDir: join(directory, 'ssh-vault') }),
    remote = null,
    sshAccountLedger = null
  } = {}
) {
  const hostLocks = new Map();
  const probeCache = new Map();
  const confirmedQuotaEmailByHost = new Map();

  function withHostLock(host, fn) {
    const key = sshHostScope(host);
    const prev = hostLocks.get(key) || Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.then(() => {}, () => {});
    hostLocks.set(key, tail);
    tail.finally(() => {
      if (hostLocks.get(key) === tail) hostLocks.delete(key);
    });
    return next;
  }

  function statePathFor(host) {
    return sshAccountsFilePath(directory, host);
  }

  function writeState(host, state) {
    atomicWriteJson(statePathFor(host), state, { mode: 0o600 });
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

  function loadState(host) {
    const filePath = statePathFor(host);
    try {
      if (existsSync(filePath)) {
        const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.accounts)) {
          const accounts = parsed.accounts
            .filter(a => a && typeof a.id === 'string' && typeof a.email === 'string')
            .filter(a => a.source !== 'preview' && !a.id.startsWith('preview-'))
            .map(a => ({
              id: a.id,
              email: a.email,
              name: typeof a.name === 'string' ? a.name : '',
              alias: typeof a.alias === 'string' ? a.alias : '',
              ...(typeof a.note === 'string' ? { note: Array.from(a.note.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('').trim() } : {}),
              avatarUrl: sanitizeAvatarUrl(a.avatarUrl),
              tier: sanitizeAccountTier(a.tier),
              groups: sanitizeGroups(a.groups),
              ...(Array.isArray(a.availableModels) && a.availableModels.length ? { availableModels: a.availableModels.slice(0, 64) } : {}),
              disabled: Boolean(a.disabled),
              hasCredential: a.hasCredential !== false,
              credHash: typeof a.credHash === 'string' ? a.credHash : '',
              refreshHash: normalizeRefreshHash(a.refreshHash),
              invalidCredHash: typeof a.invalidCredHash === 'string' ? a.invalidCredHash : '',
              invalidRefreshHash: normalizeRefreshHash(a.invalidRefreshHash),
              quarantined: a.quarantined === true,
              syncedAtMs: Number.isFinite(a.syncedAtMs) ? a.syncedAtMs : null,
              lastUsedAtMs: Number.isFinite(a.lastUsedAtMs) ? a.lastUsedAtMs : null
            }));
          const activeId = accounts.some(a => a.id === parsed.activeId) ? parsed.activeId : '';
          return {
            version: 1,
            sshHost: String(host?.host ?? host ?? '').trim(),
            activeId,
            pendingAlias: typeof parsed.pendingAlias === 'string' ? parsed.pendingAlias : '',
            pendingSwitch: sanitizePendingSwitch(parsed.pendingSwitch),
            lastSwitchAtMs: Number(parsed.lastSwitchAtMs || parsed.pendingSwitch?.atMs) || 0,
            lastAutoSwitchAtMs: Number.isFinite(parsed.lastAutoSwitchAtMs) ? parsed.lastAutoSwitchAtMs : 0,
            accounts
          };
        }
      }
    } catch {}
    return {
      version: 1,
      sshHost: String(host?.host ?? host ?? '').trim(),
      activeId: '',
      pendingAlias: '',
      pendingSwitch: null,
      lastAutoSwitchAtMs: 0,
      accounts: []
    };
  }

  function localVaultCapability() {
    if (typeof vault?.probe === 'function') return vault.probe();
    return { supported: Boolean(vault?.supported), backend: vault?.backend || '', reason: '' };
  }

  function targetFor(host, accountId) {
    if (typeof vault?.sshTargetFor === 'function') return vault.sshTargetFor(host, accountId);
    return `agy-powertools:ssh:${sshHostScope(host)}:account:${accountId}`;
  }

  function readSavedInfo(host, accountId) {
    const localCap = localVaultCapability();
    if (!localCap.supported) return { exists: false, hash: '', email: '', refreshHash: '' };
    const target = targetFor(host, accountId);
    if (typeof vault.inspect === 'function') {
      const info = vault.inspect(target) || {};
      return {
        exists: Boolean(info.exists),
        hash: typeof info.hash === 'string' ? info.hash : '',
        email: normalizeEmail(info.email),
        refreshHash: normalizeRefreshHash(info.refreshHash)
      };
    }
    return { exists: Boolean(vault.has?.(target)), hash: '', email: '', refreshHash: '' };
  }

  async function inspectRemote(host, { force = false } = {}) {
    const localCap = localVaultCapability();
    if (!localCap.supported) {
      return {
        supported: false,
        sshManaged: false,
        remoteCredentialMode: 'local-vault-unavailable',
        reason: localCap.reason || '本机系统凭据库不可用，无法在本地加密备份远端账号',
        remoteInfo: null
      };
    }
    if (!remote || typeof remote.accountInspect !== 'function') {
      return {
        supported: false,
        sshManaged: false,
        remoteCredentialMode: 'unsupported',
        reason: '当前 SSH 远端通道不支持文件型凭据切换，当前仅展示实时账号与额度',
        remoteInfo: null
      };
    }
    const cacheKey = sshHostScope(host);
    const cached = probeCache.get(cacheKey);
    const ts = now();
    if (!force && cached && ts - cached.atMs < REMOTE_PROBE_CACHE_MS) {
      return cached.result;
    }
    try {
      const info = await remote.accountInspect(host, { force });
      const normalized = {
        exists: Boolean(info?.exists),
        fileSupported: Boolean(info?.fileSupported),
        safeToSwitch: info?.safeToSwitch !== false,
        credentialScopes: Array.isArray(info?.credentialScopes)
          ? info.credentialScopes.filter(scope => typeof scope === 'string' && /^[a-f0-9]{64}$/.test(scope)).slice(0, 4)
          : [],
        platform: typeof info?.platform === 'string' ? info.platform : '',
        email: normalizeEmail(info?.email),
        emailSource: info?.emailSource,
        refreshHash: normalizeRefreshHash(info?.refreshHash),
        hash: typeof info?.hash === 'string' ? info.hash : '',
        tokenMtimeMs: Number.isFinite(info?.tokenMtimeMs) ? info.tokenMtimeMs : null,
        scopeExists: Boolean(info?.scopeExists),
        lsPids: sanitizePids(info?.lsPids)
      };
      let result;
      if (normalized.fileSupported && normalized.safeToSwitch) {
        result = {
          supported: true,
          sshManaged: true,
          remoteCredentialMode: 'standalone-oauth-file',
          reason: '',
          remoteInfo: normalized
        };
      } else if (normalized.fileSupported && normalized.platform === 'linux') {
        result = {
          supported: false,
          sshManaged: false,
          remoteCredentialMode: 'unsafe-credential-scope',
          reason: '暂无法确认远端凭据文件与 language_server 的使用范围，当前仅展示实时账号与额度',
          remoteInfo: normalized
        };
      } else if (normalized.platform === 'darwin') {
        result = {
          supported: false,
          sshManaged: false,
          remoteCredentialMode: 'remote-keychain',
          reason: '远端主机为 macOS（使用系统钥匙串），暂不支持远端切号，当前仅展示实时账号与额度',
          remoteInfo: normalized
        };
      } else if (normalized.platform === 'win32') {
        result = {
          supported: false,
          sshManaged: false,
          remoteCredentialMode: 'remote-wincred',
          reason: '远端主机为 Windows（使用系统凭据管理器），暂不支持远端切号，当前仅展示实时账号与额度',
          remoteInfo: normalized
        };
      } else {
        result = {
          supported: false,
          sshManaged: false,
          remoteCredentialMode: 'unsupported',
          reason: '远端主机未检测到当前文件型登录凭据（旧版或统一登录），已自动降级为仅展示当前账号与实时额度',
          remoteInfo: normalized
        };
      }
      probeCache.set(cacheKey, { atMs: ts, result });
      return result;
    } catch (error) {
      return {
        supported: false,
        sshManaged: false,
        remoteCredentialMode: 'unreachable',
        reason: `暂无法读取远端凭据状态（${error?.message || 'SSH 连接不可用'}），当前仅展示实时账号与额度`,
        remoteInfo: null
      };
    }
  }

  function snapshotResponse(host, state, cap) {
    return clone({
      activeId: state.activeId,
      accounts: state.accounts.map(publicAccount),
      vaultSupported: Boolean(cap.supported),
      ...(cap.reason ? { vaultReason: cap.reason } : {}),
      lastAutoSwitchAtMs: state.lastAutoSwitchAtMs || 0,
      ...(state.pendingSwitch && cap.sshManaged ? { switchPending: true } : {}),
      isRemoteSsh: true,
      sshHost: String(host?.host ?? host ?? '').trim(),
      sshManaged: Boolean(cap.sshManaged),
      ...(host?.configFile ? { sshUsesCustomConfig: true } : {}),
      remoteCredentialMode: cap.remoteCredentialMode || 'unknown'
    });
  }

  function conflictingOwner(host, state, target, info) {
    if (!info?.refreshHash) return false;
    return state.accounts.some(other => {
      if (other.id === target?.id || !other.hasCredential || other.quarantined) return false;
      let otherRefresh = other.refreshHash;
      if (!otherRefresh) {
        const saved = readSavedInfo(host, other.id);
        if (saved.exists && emailMatches(saved.email, other.email) && saved.refreshHash) {
          other.refreshHash = saved.refreshHash;
          otherRefresh = saved.refreshHash;
        }
      }
      return Boolean(otherRefresh && otherRefresh === info.refreshHash);
    });
  }

  async function backupRemoteActive(host, state, target, remoteInfo, { freshLogin = false, forceRead = false } = {}) {
    if (target.quarantined) {
      const priorRefresh = target.invalidRefreshHash || target.refreshHash;
      const hasNewHash = Boolean(remoteInfo?.hash && remoteInfo.hash !== target.credHash && remoteInfo.hash !== target.invalidCredHash);
      const hasNewRefresh = !priorRefresh || Boolean(remoteInfo?.refreshHash && remoteInfo.refreshHash !== priorRefresh);
      if (!(freshLogin && hasNewHash && hasNewRefresh)) {
        return { ok: false, mismatch: true, actualEmail: remoteInfo?.email || '' };
      }
    } else if (isInvalidatedSlot(target, remoteInfo)) {
      return { ok: false, mismatch: true, actualEmail: remoteInfo?.email || '' };
    }
    if (conflictingOwner(host, state, target, remoteInfo)) {
      return { ok: false, mismatch: true, actualEmail: remoteInfo?.email || '' };
    }
    if (!remoteInfo?.exists || !emailMatches(remoteInfo.email, target.email)) {
      return { ok: false, mismatch: true, actualEmail: remoteInfo?.email || '' };
    }

    const slotTarget = targetFor(host, target.id);
    if (remoteInfo.emailSource === 'unverified-jwt') {
      const existing = readSavedInfo(host, target.id);
      if (existing.exists && remoteInfo.hash && existing.hash === remoteInfo.hash) {
        return { ok: true, hash: existing.hash, refreshHash: existing.refreshHash };
      }
      return { ok: false, unverified: true };
    }
    if (!forceRead && target.hasCredential && target.credHash && remoteInfo.hash && target.credHash === remoteInfo.hash) {
      const existingSlot = readSavedInfo(host, target.id);
      if (existingSlot.exists && existingSlot.hash === remoteInfo.hash && emailMatches(existingSlot.email, target.email)) {
        const refreshHash = existingSlot.refreshHash || remoteInfo.refreshHash;
        if (refreshHash) target.refreshHash = refreshHash;
        return {
          ok: true,
          reused: true,
          hash: existingSlot.hash,
          email: existingSlot.email,
          refreshHash
        };
      }
    }

    const envRes = await remote.accountReadEnvelope(host, {
      expectedEmail: target.email,
      ...(remoteInfo.hash ? { expectedHash: remoteInfo.hash } : {})
    });
    if (!envRes?.ok || !envRes.envelope) {
      return envRes || { ok: false, error: '无法读取远端登录凭据' };
    }

    const written = vault.writeTargetEnvelope(slotTarget, envRes.envelope, {
      expectedEmail: target.email,
      ...(envRes.hash ? { expectedHash: envRes.hash } : {})
    });
    if (written?.ok) {
      const savedRefreshHash = normalizeRefreshHash(written.refreshHash) || normalizeRefreshHash(envRes.refreshHash) || remoteInfo.refreshHash;
      if (savedRefreshHash) target.refreshHash = savedRefreshHash;
      if (freshLogin) {
        target.quarantined = false;
        target.invalidCredHash = '';
        target.invalidRefreshHash = '';
      }
    }
    return written;
  }

  function observeLedger(host, { windowEmail = '', remoteInfo = null, windowStartedAtMs = 0, switchedAtMs = 0 } = {}) {
    if (!sshAccountLedger || typeof sshAccountLedger.observe !== 'function') return;
    try {
      sshAccountLedger.observe(host, {
        windowStartedAtMs,
        switchApplied: switchedAtMs > 0,
        ...(windowEmail ? { windowEmail } : {}),
        ...(remoteInfo?.email
          ? {
              remoteAccount: {
                email: remoteInfo.email,
                ...(remoteInfo.tokenMtimeMs ? { tokenMtimeMs: remoteInfo.tokenMtimeMs } : {}),
                ...(remoteInfo.refreshHash ? { refreshHash: remoteInfo.refreshHash } : {}),
                source: 'standalone-oauth-file'
              }
            }
          : {}),
        now: switchedAtMs || now()
      });
    } catch {}
  }

  return {
    sshHostScope,
    statePathFor,

    confirmedQuotaEmail(host) {
      const key = sshHostScope(host);
      return confirmedQuotaEmailByHost.get(key) || '';
    },

    canRecordQuota(host, email, { multiAccountEnabled = true } = {}) {
      if (!multiAccountEnabled) return true;
      const key = sshHostScope(host);
      const confirmed = confirmedQuotaEmailByHost.get(key) || '';
      const clean = normalizeEmail(email);
      return Boolean(clean && confirmed && confirmed === clean);
    },

    async list(host, { force = false } = {}) {
      const state = loadState(host);
      const cap = await inspectRemote(host, { force });
      return snapshotResponse(host, state, cap);
    },

    syncActive(host, { email, name = '', avatarUrl = '', tier = null, groups = null, availableModels = null } = {}, { windowStartedAtMs = 0 } = {}) {
      return withHostLock(host, async () => {
        const hostKey = sshHostScope(host);
        const cleanEmail = String(email || '').trim();
        const state = loadState(host);
        const cap = await inspectRemote(host, { force: true });
        const active = state.accounts.find(a => a.id === state.activeId);
        if (state.lastSwitchAtMs && windowStartedAtMs <= state.lastSwitchAtMs && !emailMatches(active?.email, cleanEmail)) {
          return { ...snapshotResponse(host, state, cap), pendingSwitchIgnored: true, syncSkipped: true, canRecordQuota: false };
        }
        confirmedQuotaEmailByHost.set(hostKey, '');
        if (!EMAIL_RE.test(cleanEmail)) {
          return clone({ ...snapshotResponse(host, state, cap), confirmedQuotaEmail: '', canRecordQuota: false });
        }
        const ts = now();
        const remoteInfo = cap.remoteInfo;

        const pending = state.pendingSwitch;
        if (pending) {
          const expired = ts - pending.atMs >= PENDING_SWITCH_TTL_MS;
          const matchedTarget = normalizeEmail(cleanEmail) === normalizeEmail(pending.targetEmail);
          const prevPids = sanitizePids(pending.fromLsPids);
          const livePids = sanitizePids(remoteInfo?.lsPids);
          const sameSession = prevPids.length > 0 && livePids.some(pid => prevPids.includes(pid));
          const newSession = windowStartedAtMs > pending.atMs && livePids.length > 0 && !sameSession;

          if (matchedTarget) {
            state.pendingSwitch = null;
          } else if (!expired) {
            if (newSession && emailMatches(remoteInfo?.email, pending.targetEmail)) {
              const expectedEmail = pending.targetEmail;
              const failedTarget = state.accounts.find(a => a.id === pending.targetId || emailMatches(a.email, expectedEmail));
              if (failedTarget) {
                const savedTarget = readSavedInfo(host, failedTarget.id);
                failedTarget.quarantined = true;
                failedTarget.hasCredential = false;
                failedTarget.invalidCredHash = savedTarget.hash || failedTarget.credHash || failedTarget.invalidCredHash || '';
                failedTarget.invalidRefreshHash = savedTarget.refreshHash || failedTarget.refreshHash || failedTarget.invalidRefreshHash || '';
              }
              const actualAcct = state.accounts.find(a => emailMatches(a.email, cleanEmail));
              state.activeId = actualAcct?.id || '';
              state.pendingSwitch = null;
              writeState(host, state);
              return clone({
                ...snapshotResponse(host, state, cap),
                confirmedQuotaEmail: '',
                canRecordQuota: false,
                switchMismatch: { expectedEmail, actualEmail: cleanEmail },
                credentialMismatch: { uiEmail: cleanEmail, targetEmail: expectedEmail, afterSwitch: true }
              });
            }
            return clone({
              ...snapshotResponse(host, state, cap),
              confirmedQuotaEmail: '',
              canRecordQuota: false,
              pendingSwitchIgnored: true,
              syncSkipped: true
            });
          } else {
            state.pendingSwitch = null;
          }
        }

        const cleanGroups = sanitizeGroups(groups);
        const cleanModels = Array.isArray(availableModels)
          ? [...new Set(availableModels.map(m => String(m || '').trim().slice(0, 80)).filter(Boolean))].slice(0, 64)
          : null;

        // Scheme A fallback: remote does not support file-based credentials or local vault is unavailable.
        if (!cap.sshManaged) {
          observeLedger(host, { windowEmail: cleanEmail, remoteInfo, windowStartedAtMs });
          confirmedQuotaEmailByHost.set(hostKey, normalizeEmail(cleanEmail));
          const existing = state.accounts.find(a => emailMatches(a.email, cleanEmail));
          const liveAcct = existing
            ? {
                ...publicAccount(existing),
                name: String(name || '').trim() || existing.name || cleanEmail.split('@')[0],
                avatarUrl: sanitizeAvatarUrl(avatarUrl) || existing.avatarUrl,
                tier: tier && (tier.id || tier.name) ? mergeAccountTier(existing.tier, tier) : existing.tier,
                groups: cleanGroups.length ? cleanGroups : existing.groups,
                syncedAtMs: cleanGroups.length ? ts : existing.syncedAtMs,
                lastUsedAtMs: ts
              }
            : {
                id: 'live-current',
                email: cleanEmail,
                name: String(name || '').trim() || cleanEmail.split('@')[0],
                alias: '',
                avatarUrl: sanitizeAvatarUrl(avatarUrl),
                tier: sanitizeAccountTier(tier),
                groups: cleanGroups,
                ...(cleanModels && cleanModels.length ? { availableModels: cleanModels } : {}),
                disabled: false,
                hasCredential: false,
                syncedAtMs: cleanGroups.length > 0 ? ts : null,
                lastUsedAtMs: ts
              };
          const fallbackAccounts = existing
            ? state.accounts.map(a => a.id === existing.id ? liveAcct : publicAccount(a))
            : [liveAcct, ...state.accounts.map(publicAccount)];
          return clone({
            ...snapshotResponse(host, state, cap),
            activeId: liveAcct.id,
            accounts: fallbackAccounts,
            confirmedQuotaEmail: normalizeEmail(cleanEmail),
            canRecordQuota: true
          });
        }

        // Scheme B: strict identity and anti-chimera checks against remote active token file.
        const owner = state.accounts.find(a => emailMatches(a.email, cleanEmail));
        if (!remoteInfo?.exists || !emailMatches(remoteInfo.email, cleanEmail)) {
          return clone({
            ...snapshotResponse(host, state, cap),
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: remoteInfo?.email || ''
            }
          });
        }
        if (owner?.quarantined || (owner && isInvalidatedSlot(owner, remoteInfo))) {
          return clone({
            ...snapshotResponse(host, state, cap),
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: remoteInfo.email
            }
          });
        }
        if (remoteInfo.refreshHash) {
          const prevActive = state.accounts.find(a => a.id === state.activeId);
          if (
            prevActive &&
            !emailMatches(prevActive.email, cleanEmail) &&
            prevActive.hasCredential &&
            prevActive.refreshHash &&
            remoteInfo.refreshHash === prevActive.refreshHash
          ) {
            const prevSaved = readSavedInfo(host, prevActive.id);
            if (!prevSaved.exists || emailMatches(prevSaved.email, prevActive.email)) {
              return clone({
                ...snapshotResponse(host, state, cap),
                confirmedQuotaEmail: '',
                canRecordQuota: false,
                credentialMismatch: {
                  uiEmail: cleanEmail,
                  credentialEmail: prevActive.email
                }
              });
            }
          }
          if (conflictingOwner(host, state, owner, remoteInfo)) {
            return clone({
              ...snapshotResponse(host, state, cap),
              confirmedQuotaEmail: '',
              canRecordQuota: false,
              credentialMismatch: {
                uiEmail: cleanEmail,
                credentialEmail: remoteInfo.email
              }
            });
          }
        }

        const preSnapshot = snapshotResponse(host, state, cap);
        let target = state.accounts.find(a => emailMatches(a.email, cleanEmail));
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
            syncedAtMs: cleanGroups.length > 0 ? ts : null,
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
          }
          target.lastUsedAtMs = ts;
          if (state.pendingAlias && state.activeId !== target.id) {
            target.alias = String(state.pendingAlias).trim().slice(0, 40);
            state.pendingAlias = '';
          }
        }

        state.activeId = target.id;
        const saved = await backupRemoteActive(host, state, target, remoteInfo, { freshLogin: false });
        if (saved?.unverified) {
          writeState(host, state);
          return { ...snapshotResponse(host, state, cap), confirmedQuotaEmail: '', canRecordQuota: false };
        }
        if (saved?.mismatch || !saved?.ok) {
          return clone({
            ...preSnapshot,
            confirmedQuotaEmail: '',
            canRecordQuota: false,
            credentialMismatch: {
              uiEmail: cleanEmail,
              credentialEmail: normalizeEmail(saved?.actualEmail || remoteInfo.email)
            }
          });
        }
        target.hasCredential = true;
        const savedHash = typeof saved.hash === 'string' ? saved.hash : '';
        const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || remoteInfo.refreshHash || '';
        if (savedHash) target.credHash = savedHash;
        if (savedRefreshHash) target.refreshHash = savedRefreshHash;
        if (remoteInfo?.emailSource !== 'unverified-jwt' && (savedHash || savedRefreshHash)) {
          for (const other of state.accounts) {
            if (other.id === target.id || other.quarantined) continue;
            let otherHash = other.credHash;
            let otherRefreshHash = other.refreshHash;
            if (other.hasCredential && (!otherHash || (savedRefreshHash && !otherRefreshHash))) {
              const info = readSavedInfo(host, other.id);
              if (!info.exists || !emailMatches(info.email, other.email) || isInvalidatedSlot(other, info)) {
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

        writeState(host, state);
        observeLedger(host, { windowEmail: cleanEmail, remoteInfo, windowStartedAtMs });
        const confirmed = normalizeEmail(target.email);
        confirmedQuotaEmailByHost.set(hostKey, confirmed);
        return clone({
          ...snapshotResponse(host, state, cap),
          confirmedQuotaEmail: confirmed,
          canRecordQuota: Boolean(confirmed),
          ...(pending?.manual && emailMatches(confirmed, pending.targetEmail) ? { manualSwitchConfirmed: true } : {})
        });
      });
    },

    prepareAdd(host, { pendingAlias = '' } = {}) {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const ts = now();
        const cap = await inspectRemote(host, { force: true });
        if (!cap.sshManaged) {
          throw new Error(cap.reason || '当前 SSH 远端主机不支持多账号管理');
        }
        const active = state.accounts.find(a => a.id === state.activeId);
        const hasPendingSwitch = Boolean(state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS);
        state.pendingSwitch = null;

        const remoteInfo = cap.remoteInfo;
        let prevCredHash = remoteInfo?.hash || '';
        let prevRefreshHash = remoteInfo?.refreshHash || '';
        let backedUpId = '';

        if (active && !hasPendingSwitch) {
          const saved = await backupRemoteActive(host, state, active, remoteInfo, { freshLogin: false, forceRead: true });
          if (saved?.mismatch || saved?.unverified) {
            // Do not overwrite another account's slot on chimera mismatch.
          } else if (!saved?.ok) {
            const detail = typeof saved?.error === 'string' && saved.error.trim() ? `（${saved.error.trim()}）` : '';
            throw new Error(`无法保存当前远端账号凭证${detail}，已取消添加操作以保护当前登录`);
          } else {
            active.hasCredential = true;
            if (typeof saved.hash === 'string' && saved.hash) {
              active.credHash = saved.hash;
              prevCredHash = saved.hash;
            }
            const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || remoteInfo?.refreshHash || '';
            if (savedRefreshHash) {
              active.refreshHash = savedRefreshHash;
              prevRefreshHash = savedRefreshHash;
            }
            backedUpId = active.id;
          }
        }

        state.pendingAlias = String(pendingAlias || '').trim().slice(0, 40);
        writeState(host, state);
        return clone({
          ok: true,
          backedUpId,
          prevCredHash,
          prevRefreshHash,
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    completeAdd(host, { email = '', prevEmail = '', prevCredHash = '', prevRefreshHash = '', triggerRelaunch = true } = {}) {
      return withHostLock(host, async () => {
        const hostKey = sshHostScope(host);
        confirmedQuotaEmailByHost.set(hostKey, '');
        const state = loadState(host);
        const cleanEmail = String(email || '').trim();
        const normEmail = normalizeEmail(cleanEmail);
        const normPrevEmail = normalizeEmail(prevEmail);
        const ts = now();
        const cap = await inspectRemote(host, { force: true });
        if (!cap.sshManaged) {
          throw new Error(cap.reason || '当前 SSH 远端主机不支持多账号管理');
        }
        const remoteInfo = cap.remoteInfo;
        const uiUnchanged = Boolean(normPrevEmail && normEmail && normEmail === normPrevEmail);
        const keyringUnchanged = Boolean(prevCredHash && remoteInfo?.exists && remoteInfo.hash && remoteInfo.hash === prevCredHash);

        if (uiUnchanged && keyringUnchanged) {
          if (state.pendingAlias) {
            state.pendingAlias = '';
            writeState(host, state);
          }
          const existing = state.accounts.find(a => emailMatches(a.email, normEmail)) || null;
          return clone({
            ok: true,
            relaunching: false,
            sshReconnectRequired: false,
            manualRestartRequired: false,
            ...(existing ? { account: publicAccount(existing) } : {}),
            ...snapshotResponse(host, state, cap)
          });
        }

        const prevAcct = normPrevEmail ? state.accounts.find(a => emailMatches(a.email, normPrevEmail)) : null;
        const effectivePrevRefreshHash = normalizeRefreshHash(prevRefreshHash) || prevAcct?.refreshHash || '';

        if (remoteInfo?.exists && normPrevEmail && normEmail && normEmail !== normPrevEmail) {
          if (remoteInfo.email && emailMatches(remoteInfo.email, normPrevEmail)) {
            const prevSlot = prevAcct ? readSavedInfo(host, prevAcct.id) : { exists: false, refreshHash: '' };
            if (
              remoteInfo.refreshHash &&
              effectivePrevRefreshHash &&
              remoteInfo.refreshHash !== effectivePrevRefreshHash &&
              (!prevSlot.refreshHash || remoteInfo.refreshHash !== prevSlot.refreshHash)
            ) {
              throw new Error(`检测到远端混合登录凭据（远端凭据仍标记为 ${remoteInfo.email}，但刷新令牌已变化），为防止凭据串号已中止保存，请重连 SSH 窗口后重新登录 ${cleanEmail}`);
            }
          } else if (remoteInfo.refreshHash && effectivePrevRefreshHash && remoteInfo.refreshHash === effectivePrevRefreshHash) {
            throw new Error(`检测到远端凭据仍使用原账号刷新令牌，未获取到 ${cleanEmail} 的独立凭据，请重连 SSH 窗口后重新登录该账号`);
          }
        }

        const keyringChanged = !prevCredHash || Boolean(remoteInfo?.hash && remoteInfo.hash !== prevCredHash);
        const keyringAheadOfUi = Boolean(
          remoteInfo?.exists && remoteInfo.email && remoteInfo.emailSource !== 'unverified-jwt' && keyringChanged &&
          (!normEmail || uiUnchanged) &&
          (!normPrevEmail || remoteInfo.email !== normPrevEmail)
        );
        const effectiveEmail = keyringAheadOfUi ? remoteInfo.email : normEmail;
        if (!remoteInfo?.exists || !emailMatches(remoteInfo.email, effectiveEmail)) {
          throw new Error('无法确认新账号的远端凭据，已取消保存，请重新登录');
        }

        let target = effectiveEmail
          ? state.accounts.find(a => emailMatches(a.email, effectiveEmail))
          : state.accounts.find(a => a.id === state.activeId);

        if (!target && effectiveEmail && EMAIL_RE.test(effectiveEmail)) {
          const appliedAlias = String(state.pendingAlias || '').trim().slice(0, 40);
          state.pendingAlias = '';
          const displayEmail = keyringAheadOfUi ? remoteInfo.email : cleanEmail;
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
            sshReconnectRequired: false,
            manualRestartRequired: false,
            ...snapshotResponse(host, state, cap)
          });
        }

        if (remoteInfo.refreshHash) {
          const existingOwner = state.accounts.find(a =>
            a.id !== target.id && a.hasCredential && !a.quarantined && a.refreshHash && a.refreshHash === remoteInfo.refreshHash
          );
          if (existingOwner) {
            const ownerSlot = readSavedInfo(host, existingOwner.id);
            if (!ownerSlot.exists || emailMatches(ownerSlot.email, existingOwner.email)) {
              throw new Error(`检测到远端凭据刷新令牌与账号 ${existingOwner.email} 重复，为防止凭据串号已中止保存，请重连 SSH 窗口后重新登录 ${target.email}`);
            }
          }
        }
        if (conflictingOwner(host, state, target, remoteInfo)) {
          throw new Error('凭据所属账号不一致，请重新登录');
        }

        const uiConfirmed = emailMatches(normEmail, target.email);
        const saved = await backupRemoteActive(host, state, target, remoteInfo, { freshLogin: uiConfirmed, forceRead: true });
        if (!saved?.ok) {
          throw new Error(saved?.error || '无法确认或保存新账号凭据，请重新登录');
        }
        target.hasCredential = true;
        const savedHash = typeof saved.hash === 'string' ? saved.hash : '';
        const savedRefreshHash = normalizeRefreshHash(saved.refreshHash) || remoteInfo.refreshHash;
        if (savedHash) target.credHash = savedHash;
        if (savedRefreshHash) target.refreshHash = savedRefreshHash;
        if (remoteInfo?.emailSource !== 'unverified-jwt' && (savedHash || savedRefreshHash)) {
          for (const other of state.accounts) {
            if (!other.quarantined && other.id !== target.id && hashesCollide(other.credHash, other.refreshHash, savedHash, savedRefreshHash)) {
              other.hasCredential = false;
              other.credHash = '';
              other.refreshHash = '';
            }
          }
        }

        const currentHash = remoteInfo.hash || target.credHash || '';
        const targetEmail = normalizeEmail(target.email);
        const accountChanged = Boolean(normPrevEmail && targetEmail && normPrevEmail !== targetEmail);
        const tokenRotated = Boolean(normPrevEmail && prevCredHash && currentHash && prevCredHash !== currentHash);
        const needsReconnect = Boolean(triggerRelaunch && (accountChanged || tokenRotated));

        target.lastUsedAtMs = ts;

        let stoppedLsPids = [];
        if (needsReconnect) {
          // Save the backup index even if the SSH call fails or its reply is lost.
          writeState(host, state);
          // Stop remote language_server and re-apply the verified envelope so the old in-memory TokenSource cannot clobber it.
          const slotTarget = targetFor(host, target.id);
          const readSlot = vault.readTargetEnvelope(slotTarget, {
            expectedEmail: target.email,
            ...(target.credHash ? { expectedHash: target.credHash } : {})
          });
          if (!readSlot?.ok || !readSlot.envelope) {
            throw new Error(readSlot?.error || '无法读取新保存的本地加密凭据备份');
          }
          const applied = await remote.accountSwitchApply(host, {
            expectedCurrentHash: remoteInfo.hash,
            envelope: readSlot.envelope,
            expectedEmail: target.email,
            expectedHash: target.credHash,
            stopLanguageServers: true
          });
          if (!applied?.ok) {
            throw remoteApplyError(applied, '重置远端 language_server 失败，请稍候重试');
          }
          stoppedLsPids = sanitizePids(applied.stoppedPids);
          state.pendingSwitch = {
            targetId: target.id,
            targetEmail: target.email,
            atMs: now(),
            fromLsPids: sanitizePids([...remoteInfo.lsPids, ...stoppedLsPids])
          };
          probeCache.delete(hostKey);
        }

        state.activeId = target.id;
        const switchedAtMs = accountChanged || tokenRotated ? state.pendingSwitch?.atMs || now() : 0;
        if (switchedAtMs) state.lastSwitchAtMs = switchedAtMs;
        writeState(host, state);
        observeLedger(host, { windowEmail: target.email, remoteInfo, switchedAtMs });
        return clone({
          ok: true,
          accountChanged: accountChanged || tokenRotated,
          relaunching: false,
          sshReconnectRequired: needsReconnect,
          remoteSwitchApplied: needsReconnect,
          stoppedLsPids,
          manualRestartRequired: false,
          account: publicAccount(target),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    switchAccount(host, accountId, { auto = false, triggerRelaunch = true, canAutoSwitch = null } = {}) {
      return withHostLock(host, async () => {
        const hostKey = sshHostScope(host);
        const state = loadState(host);
        const target = state.accounts.find(a => a.id === accountId);
        if (!target) throw new Error('账号不存在');
        const cap = await inspectRemote(host, { force: true });
        if (target.id === state.activeId && !state.pendingSwitch) {
          return clone({ ok: true, unchanged: true, account: publicAccount(target), ...snapshotResponse(host, state, cap) });
        }
        const ts = now();
        if (target.disabled) {
          throw new Error('该账号已禁用，请先启用后再切换');
        }
        if (auto && ts - (state.lastAutoSwitchAtMs || 0) < AUTO_SWITCH_COOLDOWN_MS) {
          throw new Error('自动切换冷却中');
        }
        if (!cap.sshManaged) {
          throw new Error(cap.reason || '当前 SSH 远端主机不支持凭据切换');
        }
        if (target.quarantined) {
          throw new Error('已隔离该账号的远端凭据备份，请点击“添加账号”重新登录该账号');
        }

        const current = state.accounts.find(a => a.id === state.activeId);
        const remoteInfo = cap.remoteInfo;
        if (auto && remoteInfo.lsPids.length !== 1) return { autoSwitchDeferred: true };
        if (!remoteInfo.exists || !current) throw new Error('无法确认当前远端账号，请先同步账号');
        const backup = await backupRemoteActive(host, state, current, remoteInfo);
        if (!backup?.ok) throw new Error(backup?.error || '当前远端凭据未能安全备份，已取消切换');
        current.hasCredential = true;
        current.credHash = backup.hash || current.credHash;
        current.refreshHash = normalizeRefreshHash(backup.refreshHash) || current.refreshHash;

        const targetInfo = readSavedInfo(host, target.id);
        if (!targetInfo.exists) {
          target.hasCredential = false;
          target.credHash = '';
          target.refreshHash = '';
          writeState(host, state);
          throw new Error('该账号尚未保存有效凭证，请点击“添加账号”重新登录该账号');
        }
        if (isInvalidatedSlot(target, targetInfo)) {
          target.hasCredential = false;
          target.credHash = '';
          target.refreshHash = '';
          writeState(host, state);
          throw new Error('该账号的凭据备份已失效或曾导致串号，请点击“添加账号”重新登录该账号');
        }
        if (!emailMatches(targetInfo.email, target.email) || conflictingOwner(host, state, target, targetInfo)) {
          target.hasCredential = false;
          target.credHash = '';
          target.refreshHash = '';
          writeState(host, state);
          throw new Error(`该账号的凭据备份属于 ${targetInfo.email || '未知账号'}，与当前账号不一致，请点击“添加账号”重新登录该账号`);
        }
        if (current && current.id !== target.id && hashesCollide(current.credHash, current.refreshHash, targetInfo.hash, targetInfo.refreshHash)) {
          target.hasCredential = false;
          target.credHash = '';
          target.refreshHash = '';
          writeState(host, state);
          throw new Error('该账号的凭据备份与当前账号重复，请点击“添加账号”重新登录该账号');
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
          writeState(host, state);
          throw new Error(`该账号的凭据备份与账号 ${collidingOther.email} 重复，请点击“添加账号”重新登录该账号`);
        }

        const slotTarget = targetFor(host, target.id);
        const readSlot = vault.readTargetEnvelope(slotTarget, {
          expectedEmail: target.email,
          ...(targetInfo.hash ? { expectedHash: targetInfo.hash } : {})
        });
        if (!readSlot?.ok || !readSlot.envelope) {
          if (readSlot?.mismatch) {
            target.hasCredential = false;
            target.credHash = '';
            target.refreshHash = '';
            writeState(host, state);
            throw new Error(`该账号的凭据备份属于 ${readSlot.actualEmail || '其他账号'}，与当前账号不一致，请点击“添加账号”重新登录该账号`);
          }
          throw new Error(readSlot?.error || '读取目标账号加密备份失败，请重试');
        }

        if (auto && canAutoSwitch && !(await canAutoSwitch(cap.remoteInfo.credentialScopes))) {
          return { autoSwitchDeferred: true };
        }
        const applied = await remote.accountSwitchApply(host, {
          expectedCurrentHash: remoteInfo.hash,
          envelope: readSlot.envelope,
          expectedEmail: target.email,
          expectedHash: targetInfo.hash || readSlot.hash || '',
          stopLanguageServers: true,
          ...(auto ? { automatic: true } : {})
        });
        if (!applied?.ok) {
          if (auto && applied?.autoSwitchDeferred) return { autoSwitchDeferred: true };
          if (applied?.mismatch) {
            target.hasCredential = false;
            target.credHash = '';
            target.refreshHash = '';
            writeState(host, state);
            throw new Error(`该账号的凭据备份属于 ${applied.actualEmail || '其他账号'}，与当前账号不一致，请点击“添加账号”重新登录该账号`);
          }
          throw remoteApplyError(applied, '写入远端账号凭据失败，请重试');
        }

        confirmedQuotaEmailByHost.set(hostKey, '');
        target.hasCredential = true;
        if (typeof applied.hash === 'string' && applied.hash) target.credHash = applied.hash;
        const appliedRefreshHash = normalizeRefreshHash(applied.refreshHash) || targetInfo.refreshHash;
        if (appliedRefreshHash) target.refreshHash = appliedRefreshHash;
        target.lastUsedAtMs = ts;
        state.activeId = target.id;
        state.pendingSwitch = {
          targetId: target.id,
          targetEmail: target.email,
          atMs: now(),
          fromLsPids: sanitizePids([...remoteInfo.lsPids, ...sanitizePids(applied.stoppedPids)]),
          ...(!auto ? { manual: true } : {})
        };
        state.lastSwitchAtMs = state.pendingSwitch.atMs;
        if (auto) state.lastAutoSwitchAtMs = ts;
        probeCache.delete(hostKey);
        writeState(host, state);
        observeLedger(host, {
          windowEmail: target.email,
          switchedAtMs: state.lastSwitchAtMs,
          remoteInfo: {
            email: target.email,
            refreshHash: appliedRefreshHash,
            tokenMtimeMs: ts
          }
        });

        return clone({
          ok: true,
          relaunching: false,
          sshReconnectRequired: Boolean(triggerRelaunch),
          remoteSwitchApplied: true,
          stoppedLsPids: sanitizePids(applied.stoppedPids),
          manualRestartRequired: false,
          account: publicAccount(target),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    renameAccount(host, accountId, alias = '') {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const target = state.accounts.find(a => a.id === accountId);
        if (!target) throw new Error('账号不存在');
        target.alias = String(alias || '').trim().slice(0, 40);
        writeState(host, state);
        const cap = await inspectRemote(host, { force: false });
        return clone({
          ok: true,
          account: publicAccount(target),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    setAccountNote(host, accountId, note = '') {
      return withHostLock(host, async () => {
        if (typeof accountId !== 'string' || !accountId.trim()) {
          throw new Error('账号 ID 无效');
        }
        if (note != null && typeof note !== 'string') {
          throw new Error('备注格式无效');
        }
        const stripped = String(note ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
        const cleanNote = stripped ? Array.from(stripped).slice(0, 80).join('').trim() : '';
        const state = loadState(host);
        const target = state.accounts.find(a => a.id === accountId.trim());
        if (!target) throw new Error('账号不存在');
        target.note = cleanNote;
        writeState(host, state);
        const cap = await inspectRemote(host, { force: false });
        return clone({
          ok: true,
          account: publicAccount(target),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    setDisabled(host, accountId, disabled) {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const target = state.accounts.find(a => a.id === accountId);
        if (!target) throw new Error('账号不存在');
        target.disabled = Boolean(disabled);
        writeState(host, state);
        const cap = await inspectRemote(host, { force: false });
        return clone({
          ok: true,
          account: publicAccount(target),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    reorderAccounts(host, orderedIds = []) {
      return withHostLock(host, async () => {
        if (!Array.isArray(orderedIds)) throw new Error('排序参数无效');
        const state = loadState(host);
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
        writeState(host, state);
        const cap = await inspectRemote(host, { force: false });
        return clone({
          ok: true,
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    removeAccount(host, accountId) {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const index = state.accounts.findIndex(a => a.id === accountId);
        if (index < 0) throw new Error('账号不存在');
        if (state.accounts[index].id === state.activeId) {
          throw new Error('请先切换到其他账号后再移除');
        }
        const removed = vault.remove(targetFor(host, accountId));
        if (!removed?.ok) throw new Error(removed?.error || '删除远端凭据备份失败，请重试');
        state.accounts.splice(index, 1);
        writeState(host, state);
        const cap = await inspectRemote(host, { force: false });
        return clone({
          ok: true,
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    refreshCredentials(host, { accountId = '' } = {}) {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const cap = await inspectRemote(host, { force: true });
        if (!cap.sshManaged) {
          throw new Error(cap.reason || '当前 SSH 远端主机不支持凭据库校验');
        }
        const ts = now();
        const hasLivePendingSwitch = Boolean(state.pendingSwitch && ts - state.pendingSwitch.atMs < PENDING_SWITCH_TTL_MS);
        const active = state.accounts.find(a => a.id === state.activeId);

        if (active && !hasLivePendingSwitch && (!accountId || accountId === active.id)) {
          const saved = await backupRemoteActive(host, state, active, cap.remoteInfo, { freshLogin: false });
          if (saved?.ok) {
            active.hasCredential = true;
            if (typeof saved.hash === 'string' && saved.hash) active.credHash = saved.hash;
            const savedRefreshHash = normalizeRefreshHash(saved.refreshHash);
            if (savedRefreshHash) active.refreshHash = savedRefreshHash;
          } else {
            const info = readSavedInfo(host, active.id);
            const ownerOk = !active.quarantined && info.exists && emailMatches(info.email, active.email) && !isInvalidatedSlot(active, info) && !conflictingOwner(host, state, active, info);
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

        let valid = 0;
        let invalid = 0;
        for (const acct of targets) {
          if (acct.id === active?.id) {
            if (acct.hasCredential && !acct.quarantined) valid++; else invalid++;
            continue;
          }
          const info = readSavedInfo(host, acct.id);
          if (acct.quarantined || !info.exists || !emailMatches(info.email, acct.email) || isInvalidatedSlot(acct, info) || conflictingOwner(host, state, acct, info)) {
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

        writeState(host, state);
        return clone({
          ok: true,
          checked: targets.length,
          valid,
          invalid,
          ...(accountId ? { account: publicAccount(targets[0]) } : {}),
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    refreshLocalQuotas(host, { accountId = '' } = {}) {
      return withHostLock(host, async () => {
        const state = loadState(host);
        const ts = now();
        const cap = await inspectRemote(host, { force: false });
        if (!cap.sshManaged && !state.accounts.length) {
          return clone({
            ok: true,
            updatedBuckets: 0,
            ...snapshotResponse(host, state, cap)
          });
        }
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
        if (state.accounts.length) writeState(host, state);
        return clone({
          ok: true,
          updatedBuckets,
          ...snapshotResponse(host, state, cap)
        });
      });
    },

    async pickAutoSwitch(host, depletedGroupKey = '', { activeModel = '', autoSwitchQuotaGroup = 'any', canAutoSwitch = null } = {}) {
      const cap = await inspectRemote(host, { force: true });
      if (!cap.sshManaged) {
        return clone({ candidate: null, candidates: [], cooldownRemainingMs: 0, isRemoteSsh: true, sshHost: String(host?.host ?? host ?? '').trim(), sshManaged: false });
      }
      if (cap.remoteInfo.lsPids.length !== 1 || (canAutoSwitch && !(await canAutoSwitch(cap.remoteInfo.credentialScopes)))) {
        return { candidate: null, candidates: [], autoSwitchDeferred: true };
      }
      const state = loadState(host);
      const ts = now();
      const elapsed = ts - (state.lastAutoSwitchAtMs || 0);
      const cooldownRemainingMs = elapsed < AUTO_SWITCH_COOLDOWN_MS ? AUTO_SWITCH_COOLDOWN_MS - elapsed : 0;
      const ranked = rankAutoSwitchCandidates(state.accounts, state.activeId, depletedGroupKey, ts, 0.05, { activeModel, autoSwitchQuotaGroup, planWeight: planQuotaWeight });
      const candidates = ranked.map(item => publicAccount(item.acct));
      const candidate = candidates[0] || null;
      return clone({
        candidate,
        candidates,
        cooldownRemainingMs,
        isRemoteSsh: true,
        sshHost: String(host?.host ?? host ?? '').trim(),
        sshManaged: true
      });
    }
  };
}
