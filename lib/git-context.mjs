import { execFile } from 'node:child_process';
import * as fsp from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

export const DEFAULT_GIT_CACHE_TTL_MS = 12_000;
export const MAX_GIT_FILE_BYTES = 4096;
export const MAX_PARENT_DEPTH = 12;
const GIT_CMD_TIMEOUT_MS = 6000;
const GIT_CMD_MAX_BUFFER = 2 * 1024 * 1024;
const UNSAFE_BRANCH_RE = /[\u0000-\u001f\u007f\s~^:?*\[\\]|\.\.|@\{|\/\//;

const GIT_CACHE_LIMIT = 128;
const worktreeCache = new Map();

const OPERATION_MARKERS = [
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['MERGE_HEAD', 'merge'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert'],
  ['BISECT_LOG', 'bisect']
];

function normalizeSlash(value = '') {
  return String(value || '').replace(/\\/g, '/');
}

function normalizePathKey(value = '') {
  const clean = normalizeSlash(value).replace(/\/+$/, '');
  return process.platform === 'win32' ? clean.toLowerCase() : clean;
}

function isAntigravityWorktreePath(targetPath = '') {
  return /\/worktrees\/[^/]+\/[^/]+\/?$/i.test(normalizeSlash(targetPath));
}

function inferWorktreeName(targetPath = '') {
  const clean = normalizeSlash(targetPath).replace(/\/+$/, '');
  return clean ? basename(clean) : '';
}

async function pathExists(filePath) {
  try {
    await fsp.lstat(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readBoundedText(filePath, maxBytes = MAX_GIT_FILE_BYTES) {
  const cap = Number.isFinite(maxBytes) && maxBytes > 0
    ? Math.min(Math.floor(maxBytes), MAX_GIT_FILE_BYTES)
    : MAX_GIT_FILE_BYTES;
  let fh;
  try {
    fh = await fsp.open(filePath, 'r');
    const buf = Buffer.allocUnsafe(cap);
    const { bytesRead } = await fh.read(buf, 0, cap, 0);
    return bytesRead > 0 ? buf.toString('utf8', 0, bytesRead) : '';
  } catch {
    return '';
  } finally {
    if (fh) {
      try { await fh.close(); } catch {}
    }
  }
}

async function findNearestGitEntry(startPath) {
  let current = resolve(startPath);
  for (let depth = 0; depth < MAX_PARENT_DEPTH; depth++) {
    const candidate = join(current, '.git');
    try {
      const st = await fsp.lstat(candidate);
      if (st.isDirectory() || st.isFile()) {
        return { dotGit: candidate, gitRootPath: current, isFile: st.isFile() };
      }
    } catch { /* Continue upward within bounded depth. */ }
    const parent = dirname(current);
    if (!parent || parent === current) break;
    current = parent;
  }
  return null;
}

async function detectOperation(gitDir) {
  for (const [marker, op] of OPERATION_MARKERS) {
    if (await pathExists(join(gitDir, marker))) return op;
  }
  return '';
}

function parseHeadContent(rawHead = '') {
  const line = String(rawHead || '').split(/\r?\n/)[0]?.trim() || '';
  if (!line) return { branch: '', detached: false, headSha: '' };
  const refMatch = line.match(/^ref:\s*(.+)$/i);
  if (refMatch) {
    const ref = refMatch[1].trim();
    const branch = ref.startsWith('refs/heads/')
      ? ref.slice('refs/heads/'.length)
      : ref.replace(/^refs\//, '');
    return { branch, detached: false, headSha: '' };
  }
  if (/^[0-9a-f]{7,64}$/i.test(line)) {
    return { branch: '', detached: true, headSha: line.slice(0, 7) };
  }
  return { branch: line, detached: false, headSha: '' };
}

export function clearGitContextCache() {
  worktreeCache.clear();
}

export function gitContextSignature(git) {
  if (!git || typeof git !== 'object') return '';
  return [
    git.available ? 1 : 0,
    git.missing ? 1 : 0,
    git.isWorktree ? 1 : 0,
    git.worktreeName || '',
    git.repoName || '',
    git.folderName || '',
    git.branch || '',
    git.recordedBranch || '',
    git.detached ? 1 : 0,
    git.headSha || '',
    git.operation || '',
    git.path || ''
  ].join(':');
}

export async function inspectWorkspaceGit(workspacePath = '', {
  enabled = true,
  gitRootPath = '',
  recordedBranch = '',
  worktreeId = '',
  force = false,
  ttlMs = DEFAULT_GIT_CACHE_TTL_MS,
  now = Date.now()
} = {}) {
  if (enabled === false) return null;
  const primaryPath = String(workspacePath || gitRootPath || '').trim();
  const startPath = String(gitRootPath || workspacePath || '').trim();
  if (!startPath) return null;

  const recorded = String(recordedBranch || '').trim();
  const wtId = String(worktreeId || '').trim();
  const effectiveTtl = Number.isFinite(ttlMs) && ttlMs >= 0 ? ttlMs : DEFAULT_GIT_CACHE_TTL_MS;
  const ts = Number.isFinite(now) ? now : Date.now();
  const cacheKey = `${normalizePathKey(primaryPath)}|${normalizePathKey(startPath)}|${recorded}|${wtId}`;

  if (!force && effectiveTtl > 0) {
    const cached = worktreeCache.get(cacheKey);
    if (cached && ts - cached.atMs < effectiveTtl) {
      worktreeCache.delete(cacheKey);
      worktreeCache.set(cacheKey, cached);
      return cached.value ? { ...cached.value } : null;
    }
  }

  const storeCache = value => {
    if (effectiveTtl > 0) {
      worktreeCache.delete(cacheKey);
      if (worktreeCache.size >= GIT_CACHE_LIMIT) {
        worktreeCache.delete(worktreeCache.keys().next().value);
      }
      worktreeCache.set(cacheKey, { atMs: ts, value });
    }
    return value ? { ...value } : null;
  };

  if (!(await pathExists(startPath))) {
    if (!recorded && !wtId) return storeCache(null);
    const isWt = Boolean(wtId || isAntigravityWorktreePath(primaryPath || startPath));
    const folderName = inferWorktreeName(primaryPath || startPath);
    return storeCache({
      available: false,
      missing: true,
      isWorktree: isWt,
      worktreeName: isWt ? folderName : '',
      repoName: folderName,
      folderName,
      branch: recorded,
      recordedBranch: recorded,
      detached: false,
      headSha: '',
      operation: '',
      path: primaryPath || startPath,
      gitRootPath: ''
    });
  }

  const found = await findNearestGitEntry(startPath);
  if (!found) {
    if (!recorded) return storeCache(null);
    const folderName = inferWorktreeName(primaryPath || startPath);
    return storeCache({
      available: false,
      missing: false,
      isWorktree: Boolean(wtId),
      worktreeName: wtId ? folderName : '',
      repoName: folderName,
      folderName,
      branch: recorded,
      recordedBranch: recorded,
      detached: false,
      headSha: '',
      operation: '',
      path: primaryPath || startPath,
      gitRootPath: ''
    });
  }

  let gitDir = found.dotGit;
  let isWorktree = false;
  let repoName = basename(found.gitRootPath);

  if (found.isFile) {
    const rawDotGit = await readBoundedText(found.dotGit, 2048);
    const match = rawDotGit.match(/^gitdir:\s*(.+)$/im);
    if (!match) {
      if (!recorded) return storeCache(null);
      const folderName = inferWorktreeName(primaryPath || found.gitRootPath);
      return storeCache({
        available: false,
        missing: false,
        isWorktree: Boolean(wtId),
        worktreeName: wtId ? folderName : '',
        repoName,
        folderName,
        branch: recorded,
        recordedBranch: recorded,
        detached: false,
        headSha: '',
        operation: '',
        path: primaryPath || found.gitRootPath,
        gitRootPath: found.gitRootPath
      });
    }
    gitDir = resolve(dirname(found.dotGit), match[1].trim());
    const normalizedGitDir = normalizeSlash(gitDir);
    const isSubmodule = /\/\.git\/modules(?:\/|$)/i.test(normalizedGitDir);
    const isWorktreeDir = /\/\.git\/worktrees\/([^/]+)\/?$/i.test(normalizedGitDir);
    const hasCommondir = await pathExists(join(gitDir, 'commondir'));
    isWorktree = !isSubmodule && (isWorktreeDir || hasCommondir || Boolean(wtId));
    if (isWorktree && hasCommondir) {
      const commonRel = (await readBoundedText(join(gitDir, 'commondir'), 1024)).split(/\r?\n/)[0]?.trim() || '';
      if (commonRel) {
        const commonDir = resolve(gitDir, commonRel);
        const commonParent = basename(commonDir) === '.git' ? dirname(commonDir) : commonDir;
        const inferredRepo = basename(commonParent);
        if (inferredRepo) repoName = inferredRepo;
      }
    }
  } else if (wtId) {
    isWorktree = true;
  }

  const [rawHead, operation] = await Promise.all([
    readBoundedText(join(gitDir, 'HEAD'), 1024),
    detectOperation(gitDir)
  ]);
  const headState = parseHeadContent(rawHead);
  const folderName = inferWorktreeName(primaryPath || found.gitRootPath);
  const worktreeName = isWorktree ? (inferWorktreeName(found.gitRootPath) || folderName || basename(gitDir)) : '';

  return storeCache({
    available: Boolean(headState.branch || headState.headSha),
    missing: false,
    isWorktree,
    worktreeName,
    repoName,
    folderName,
    branch: headState.branch,
    recordedBranch: recorded,
    detached: headState.detached,
    headSha: headState.headSha,
    operation,
    path: primaryPath || found.gitRootPath,
    gitRootPath: found.gitRootPath
  });
}

export async function enrichWorkspaceGit(workspace, {
  enabled = true,
  force = false,
  ttlMs = DEFAULT_GIT_CACHE_TTL_MS,
  now = Date.now()
} = {}) {
  if (enabled === false || !workspace || typeof workspace !== 'object') return workspace;
  const list = Array.isArray(workspace.workspaces) && workspace.workspaces.length
    ? workspace.workspaces
    : (workspace.path || workspace.gitRootPath ? [workspace] : []);
  if (!list.length) return workspace;

  const worktreeId = String(workspace.worktreeId || '').trim();
  const folders = [];
  let primary = null;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;
    const itemPath = String(item.path || '').trim();
    const gitRootPath = String(item.gitRootPath || '').trim();
    const recordedBranch = String(item.recordedBranch || '').trim();
    const git = await inspectWorkspaceGit(itemPath, {
      enabled: true,
      gitRootPath,
      recordedBranch,
      worktreeId: folders.length === 0 ? worktreeId : '',
      force,
      ttlMs,
      now
    });
    if (git) {
      if (!primary) primary = git;
      folders.push({
        name: item.name || git.folderName || git.repoName || '',
        path: itemPath || git.path,
        git
      });
    }
  }

  const gitSig = folders.map(f => `${f.name}:${gitContextSignature(f.git)}`).join('|');
  return {
    ...workspace,
    git: primary,
    folders,
    gitSig
  };
}

export function isSafeBranchName(branchName) {
  if (typeof branchName !== 'string') return false;
  if (!branchName || branchName.length > 255) return false;
  if (branchName.startsWith('-') || branchName.startsWith('/') || branchName.startsWith('.')) return false;
  if (branchName.endsWith('/') || branchName.endsWith('.') || branchName.endsWith('.lock')) return false;
  if (branchName === '@') return false;
  return !UNSAFE_BRANCH_RE.test(branchName);
}

function defaultExecGit(cwd, args, { timeoutMs = GIT_CMD_TIMEOUT_MS } = {}) {
  return new Promise(resolvePromise => {
    execFile('git', args, {
      cwd,
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: GIT_CMD_MAX_BUFFER,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' }
    }, (error, stdout = '', stderr = '') => {
      if (!error) {
        resolvePromise({ ok: true, stdout: String(stdout), stderr: String(stderr), code: 0 });
        return;
      }
      resolvePromise({
        ok: false,
        stdout: String(stdout),
        stderr: String(stderr || error.message || ''),
        code: typeof error.code === 'number' ? error.code : (error.code || 1)
      });
    });
  });
}

function parseWorktreePorcelain(stdout = '') {
  const entries = [];
  let current = null;
  const pushCurrent = () => {
    if (current?.path) entries.push(current);
    current = null;
  };
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      pushCurrent();
      continue;
    }
    if (line.startsWith('worktree ')) {
      pushCurrent();
      current = { path: normalizeSlash(line.slice('worktree '.length).trim()), branch: '', detached: false, bare: false };
    } else if (current) {
      if (line.startsWith('branch refs/heads/')) {
        current.branch = line.slice('branch refs/heads/'.length).trim();
      } else if (line === 'detached') {
        current.detached = true;
      } else if (line === 'bare') {
        current.bare = true;
      }
    }
  }
  pushCurrent();
  return entries;
}

function summarizeGitError(stderr = '') {
  const lines = String(stderr || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  const preferred = lines.find(l => /^(?:error|fatal):/i.test(l)) || lines[0] || 'Git command failed';
  const cleaned = preferred.replace(/^(?:error|fatal):\s*/i, '').replace(/\s+/g, ' ').trim();
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

export async function listWorkspaceBranches(workspacePath = '', {
  enabled = true,
  gitRootPath = '',
  execGit = defaultExecGit
} = {}) {
  if (enabled === false) {
    return { ok: false, code: 'DISABLED', branches: [] };
  }
  const git = await inspectWorkspaceGit(workspacePath, { enabled: true, gitRootPath, force: true });
  if (!git?.available || !git?.gitRootPath) {
    return {
      ok: false,
      code: git?.missing ? 'WORKSPACE_MISSING' : 'NOT_A_GIT_REPO',
      git: git || null,
      branches: []
    };
  }
  const cwd = git.gitRootPath;
  // refname:short prints "heads/<name>" when a tag has the same name, which git switch rejects.
  const [refsRes, wtRes] = await Promise.all([
    execGit(cwd, ['-c', 'core.quotepath=false', 'for-each-ref', '--sort=refname', '--format=%(refname:lstrip=2)\t%(HEAD)', 'refs/heads']),
    execGit(cwd, ['-c', 'core.quotepath=false', 'worktree', 'list', '--porcelain'])
  ]);
  if (!refsRes.ok) {
    const missingGit = refsRes.code === 'ENOENT' || /ENOENT|not recognized/i.test(refsRes.stderr);
    return {
      ok: false,
      code: missingGit ? 'GIT_UNAVAILABLE' : 'GIT_LIST_FAILED',
      error: summarizeGitError(refsRes.stderr),
      git,
      gitSig: gitContextSignature(git),
      branches: []
    };
  }
  const currentKey = normalizePathKey(cwd);
  const occupiedByBranch = new Map();
  if (wtRes.ok) {
    for (const wt of parseWorktreePorcelain(wtRes.stdout)) {
      if (!wt.branch || !wt.path) continue;
      if (normalizePathKey(wt.path) === currentKey) continue;
      if (!occupiedByBranch.has(wt.branch)) occupiedByBranch.set(wt.branch, wt.path);
    }
  }
  const available = [];
  const occupied = [];
  for (const rawLine of String(refsRes.stdout || '').split(/\r?\n/)) {
    if (!rawLine) continue;
    const tab = rawLine.lastIndexOf('\t');
    const name = (tab >= 0 ? rawLine.slice(0, tab) : rawLine).trim();
    const headMark = tab >= 0 ? rawLine.slice(tab + 1).trim() : '';
    if (!name) continue;
    const current = headMark === '*' || (!git.detached && name === git.branch);
    const checkedOutPath = current ? '' : (occupiedByBranch.get(name) || '');
    const item = { name, current, checkedOutPath };
    if (checkedOutPath) occupied.push(item);
    else available.push(item);
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  available.sort(byName);
  occupied.sort(byName);
  return {
    ok: true,
    repoName: git.repoName || git.folderName || '',
    folderName: git.folderName || git.repoName || '',
    gitRootPath: cwd,
    currentBranch: git.branch || '',
    detached: Boolean(git.detached),
    headSha: git.headSha || '',
    operation: git.operation || '',
    git,
    gitSig: gitContextSignature(git),
    branches: [...available, ...occupied]
  };
}

export async function switchWorkspaceBranch(workspacePath = '', branchName = '', {
  enabled = true,
  gitRootPath = '',
  execGit = defaultExecGit
} = {}) {
  if (enabled === false) return { ok: false, code: 'DISABLED', error: 'Composer Git bar is disabled' };
  const targetName = typeof branchName === 'string' ? branchName.trim() : '';
  if (!isSafeBranchName(targetName)) {
    return { ok: false, code: 'INVALID_BRANCH', error: 'Invalid branch name' };
  }
  const listed = await listWorkspaceBranches(workspacePath, { enabled: true, gitRootPath, execGit });
  if (!listed.ok) return { ok: false, code: listed.code, error: listed.error || 'Repository unavailable' };
  if (listed.operation) {
    return {
      ok: false,
      code: 'OPERATION_IN_PROGRESS',
      operation: listed.operation,
      error: `Cannot switch branch during ${listed.operation}`
    };
  }
  const entry = listed.branches.find(b => b.name === targetName);
  if (!entry) {
    return { ok: false, code: 'BRANCH_NOT_FOUND', error: `Branch not found: ${targetName}` };
  }
  if (entry.current) {
    return { ok: true, unchanged: true, branch: targetName, git: listed.git, gitSig: listed.gitSig };
  }
  if (entry.checkedOutPath) {
    return {
      ok: false,
      code: 'CHECKED_OUT_IN_WORKTREE',
      checkedOutPath: entry.checkedOutPath,
      error: `Checked out in ${entry.checkedOutPath}`
    };
  }
  let res = await execGit(listed.gitRootPath, ['-c', 'core.quotepath=false', 'switch', '--', targetName]);
  if (!res.ok && /not a git command|unknown subcommand/i.test(res.stderr)) {
    res = await execGit(listed.gitRootPath, ['-c', 'core.quotepath=false', 'checkout', targetName]);
  }
  if (!res.ok) {
    const conflict = /local changes|would be overwritten|untracked working tree files|Please commit your changes|needs merge/i.test(res.stderr);
    return {
      ok: false,
      code: conflict ? 'CHECKOUT_CONFLICT' : 'CHECKOUT_FAILED',
      error: summarizeGitError(res.stderr)
    };
  }
  clearGitContextCache();
  const nextGit = await inspectWorkspaceGit(workspacePath, {
    enabled: true,
    gitRootPath: listed.gitRootPath,
    force: true
  });
  return {
    ok: true,
    unchanged: false,
    branch: nextGit?.branch || targetName,
    git: nextGit || listed.git,
    gitSig: gitContextSignature(nextGit || listed.git)
  };
}
