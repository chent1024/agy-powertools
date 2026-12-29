import { chmodSync, constants as fsConstants, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, lstatSync, statSync, realpathSync, unlinkSync, openSync, closeSync, fstatSync, linkSync, rmdirSync } from 'node:fs';
import { join,resolve,relative,dirname,basename,isAbsolute,sep,posix,win32 } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { collectPackage,validatePackage,writePackage,sha256,safePackagePath,optionalComponentSetting } from './package.mjs';
import { atomicWriteFile, atomicWriteJson, syncWaitMs } from './atomic-fs.mjs';
import { createSettingsStore } from './settings.mjs';
import { runtimeRecords,stopRuntimes } from './runtime-control.mjs';
import { configureLaunchers, restoreLaunchers, resolveAntigravityExecutable } from './launcher.mjs';

function pathsAt(home,root){
  return {home,root,config:join(root,'config','config.json'),installed:join(root,'config','plugins','agy-powertools'),data:join(root,'antigravity','plugin_data','agy-powertools'),sidecars:join(root,'antigravity','sidecar_data','agy-powertools'),brain:join(root,'antigravity','brain')};
}
export function installationPaths(home=homedir()){
  home=resolve(home);
  return pathsAt(home,join(home,'.gemini'));
}
function safeLstat(path){try{return lstatSync(path);}catch(error){if(error?.code==='ENOENT'||error?.code==='ENOTDIR')return null;throw error;}}
function resolveAllowedRootLink(resolvedRoot){
  let realRoot;
  try{realRoot=realpathSync.native(resolvedRoot);}catch{throw Error('目标目录符号链接无效');}
  if(!statSync(realRoot).isDirectory())throw Error('目标目录符号链接必须指向文件夹');
  if(resolve(dirname(realRoot))===resolve(realRoot))throw Error('目标目录符号链接不能指向根目录');
  return realRoot;
}
function containsPath(root, target) {
  const rel = relative(root, target);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}
function directoryIdentity(path) {
  const stat = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) throw Error('目标必须是物理目录');
  return stat ? `${stat.dev}:${stat.ino}` : null;
}
export function maintenancePaths(home=homedir(),{allowRootLink=true}={}){
  const requestedHome = resolve(home);
  const resolveEntry = path => {
    if (!safeLstat(path)?.isSymbolicLink()) return path;
    if (!allowRootLink) throw Error('目标目录不能是符号链接');
    return resolveAllowedRootLink(path);
  };
  const resolvedHome = resolveEntry(requestedHome);
  const logical = installationPaths(resolvedHome);
  const root = resolveEntry(logical.root);
  const appEntry = join(root, 'antigravity');
  const appRoot = resolveEntry(appEntry);
  if ((root !== logical.root && (containsPath(root, logical.home) || containsPath(root, requestedHome))) ||
      (appRoot !== appEntry && (containsPath(root, appRoot) || containsPath(appRoot, root) || containsPath(appRoot, logical.home) || containsPath(appRoot, requestedHome)))) {
    throw Error('目标目录重叠');
  }
  return { ...pathsAt(logical.home, root), logicalHome: requestedHome, homeIdentity: directoryIdentity(logical.home), appRoot, rootIdentity: directoryIdentity(root), appRootIdentity: directoryIdentity(appRoot),
    data: join(appRoot, 'plugin_data', 'agy-powertools'), sidecars: join(appRoot, 'sidecar_data', 'agy-powertools'), brain: join(appRoot, 'brain') };
}
export function assertOwnedPath(root,target,{allowRootLink=false}={}){
  const resolvedRoot=resolve(root),resolvedTarget=resolve(target);
  const rel=relative(resolvedRoot,resolvedTarget);if(!rel||rel.startsWith('..')||isAbsolute(rel))throw Error('目标路径越界');
  let base=resolvedRoot;
  const rootStat=safeLstat(resolvedRoot);
  if(rootStat?.isSymbolicLink()){
    if(!allowRootLink)throw Error('目标目录不能是符号链接');
    base=resolveAllowedRootLink(resolvedRoot);
  }
  let path=base;
  for(const part of rel.split(/[\\/]/)){path=join(path,part);if(safeLstat(path)?.isSymbolicLink())throw Error('目标路径包含符号链接');}
  return resolvedTarget;
}
// Call at mutation boundaries, including after callbacks and Windows rename retries.
export function assertPinnedPath(paths,target,{allowRootLink=true}={}){
  const current = maintenancePaths(paths.logicalHome || paths.home, { allowRootLink });
  if (relative(paths.home, current.home) || relative(paths.root, current.root) || relative(paths.appRoot, current.appRoot)) throw Error('.gemini 目录已更改，请重新检查更新');
  for (const key of ['homeIdentity', 'rootIdentity', 'appRootIdentity']) {
    if (paths[key] && paths[key] !== current[key]) throw Error('目标目录身份已更改');
    paths[key] ??= current[key];
  }
  return assertOwnedPath(pathRoot(paths, target), target);
}
const pathRoot = (paths, path) => containsPath(paths.appRoot, path) ? paths.appRoot : paths.root;
function removePinnedTree(paths, path) {
  removeTree(pathRoot(paths, path), assertPinnedPath(paths, path));
}
function installedIdentity(paths, { env = process.env } = {}) {
  const installed = assertPinnedPath(paths, paths.installed);
  if (isSourceDestination(installed, undefined, { root: paths.root, env })) throw Error('安装位置是源码仓库');
  const identity = directoryIdentity(installed);
  if (identity && JSON.parse(readFileSync(assertPinnedPath(paths, join(installed, 'plugin.json')), 'utf8')).name !== 'agy-powertools') {
    throw Error('安装位置包含其他项目');
  }
  return identity;
}
const RETRYABLE_FS_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const RETRYABLE_RMDIR_CODES = new Set(['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY']);
function retrySyncFs(fn, codes, maxRetries, retryDelay) {
  for (let attempt = 0; ; attempt++) {
    try { return fn(); }
    catch (error) {
      if (attempt >= maxRetries || !codes.has(error?.code)) throw error;
      syncWaitMs(retryDelay);
    }
  }
}
// Use primitive fs calls instead of fs.rmSync/cpSync, which fail or silently no-op on Windows non-ASCII paths in Node 24.
export function removeTreeEntries(target, { maxRetries = 8, retryDelay = 100 } = {}) {
  const stat = safeLstat(target);
  if (!stat) return;
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    retrySyncFs(() => {
      try { unlinkSync(target); }
      catch (error) { if (error?.code !== 'ENOENT') throw error; }
    }, RETRYABLE_FS_CODES, maxRetries, retryDelay);
    return;
  }
  let entries;
  try { entries = readdirSync(target); }
  catch (error) { if (error?.code === 'ENOENT') return; throw error; }
  for (const name of entries) {
    removeTreeEntries(join(target, name), { maxRetries, retryDelay });
  }
  retrySyncFs(() => {
    try { rmdirSync(target); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
  }, RETRYABLE_RMDIR_CODES, maxRetries, retryDelay);
}
function copyTree(from, to, { errorOnExist = false, maxRetries = 8, retryDelay = 100 } = {}) {
  const stat = lstatSync(from);
  if (stat.isSymbolicLink()) throw Error('复制目录中包含符号链接');
  if (stat.isDirectory()) {
    const existing = safeLstat(to);
    if (existing) {
      if (existing.isSymbolicLink() || !existing.isDirectory()) {
        throw Object.assign(Error(`EEXIST: destination is not a directory '${to}'`), { code: 'EEXIST' });
      }
      if (errorOnExist) {
        throw Object.assign(Error(`EEXIST: file already exists, mkdir '${to}'`), { code: 'EEXIST' });
      }
    } else {
      mkdirSync(to, { recursive: true });
    }
    for (const name of readdirSync(from)) {
      copyTree(join(from, name), join(to, name), { errorOnExist, maxRetries, retryDelay });
    }
    return;
  }
  if (safeLstat(to)?.isSymbolicLink()) throw Error('目标路径包含符号链接');
  mkdirSync(dirname(to), { recursive: true });
  retrySyncFs(
    () => copyFileSync(from, to, errorOnExist ? fsConstants.COPYFILE_EXCL : 0),
    RETRYABLE_FS_CODES,
    errorOnExist ? 0 : maxRetries,
    retryDelay
  );
  if (process.platform !== 'win32') {
    try { chmodSync(to, stat.mode & 0o777); } catch {}
  }
}
function removeInstalled(paths, identity, { env = process.env } = {}) {
  assertTree(assertPinnedPath(paths, paths.installed));
  if (installedIdentity(paths, { env }) !== identity) throw Error('安装目录身份已更改');
  if (identity) removeTreeEntries(paths.installed, { maxRetries: 8, retryDelay: 100 });
}
function assertTree(path){const stat=safeLstat(path);if(!stat)return;if(stat.isSymbolicLink())throw Error('清理目录中包含符号链接');if(stat.isDirectory())for(const name of readdirSync(path))assertTree(join(path,name));}
function removeTree(root,path,options){assertOwnedPath(root,path,options);assertTree(path);removeTreeEntries(path,{maxRetries:8,retryDelay:100});}
function checkReplacement(paths,from,to){
  assertPinnedPath(paths,from);assertPinnedPath(paths,to);
  if(!lstatSync(from).isDirectory())throw Error('替换来源必须是目录');
  assertTree(from);assertTree(to);
}
function renameOrCopy(paths, from, to, { allowCopy = true, fromIdentity, env = process.env } = {}) {
  checkReplacement(paths, from, to);
  if (fromIdentity !== undefined && installedIdentity(paths, { env }) !== fromIdentity) throw Error('安装目录身份已更改');
  try { renameSync(from, to); }
  catch (error) {
    if (error.code !== 'EXDEV' || !allowCopy) throw error;
    const temporary = assertPinnedPath(paths, join(dirname(to), `.agy-copy-${randomUUID()}`));
    try {
      copyTree(from, temporary, { errorOnExist: true });
      checkReplacement(paths, temporary, to);
      // Staging cleanup and backup retention belong to the caller after publication.
      renameSync(temporary, to);
    } finally {
      if (existsSync(temporary)) removePinnedTree(paths, temporary);
    }
  }
}
async function move(paths,from,to,options={}){
  const { maxRetries = 20, retryDelay = 100, ...renameOpts } = options || {};
  for(let i=0;;i++){
    try{renameOrCopy(paths,from,to,renameOpts);return;}
    catch(error){
      if(i>=maxRetries||!['EPERM','EACCES','EBUSY'].includes(error.code))throw error;
      await new Promise(resolve=>setTimeout(resolve,retryDelay));
    }
  }
}
function synchronize(paths,from,to){
  checkReplacement(paths,from,to);
  function prepare(source,target){
    const directory=lstatSync(source).isDirectory();
    if(existsSync(target)&&lstatSync(target).isDirectory()!==directory)removeTree(to,target);
    if(directory){mkdirSync(target,{recursive:true});for(const name of readdirSync(source))prepare(join(source,name),join(target,name));}
  }
  prepare(from,to);copyTree(from,to);
  function prune(source,target){
    let entries;
    try{entries=readdirSync(target);}catch(error){if(error?.code==='ENOENT')return;throw error;}
    for(const name of entries){
      const path=join(target,name),original=join(source,name);
      let stat;
      try{stat=lstatSync(path);}catch(error){if(error?.code==='ENOENT')continue;throw error;}
      const directory=!stat.isSymbolicLink()&&stat.isDirectory();
      if(existsSync(original)){if(directory)prune(original,path);continue;}
      if(directory){
        prune(original,path);
        try{rmdirSync(path);}catch(error){if(error?.code!=='ENOENT'&&!RETRYABLE_RMDIR_CODES.has(error?.code))throw error;}
      }else{
        try{retrySyncFs(()=>{try{unlinkSync(path);}catch(error){if(error?.code!=='ENOENT')throw error;}},RETRYABLE_FS_CODES,2,10);}
        catch(error){if(!RETRYABLE_FS_CODES.has(error?.code))throw error;}
      }
    }
  }prune(from,to);
}
export function atomicJson(path,value){
  atomicWriteJson(path,value,{mode:0o600});
}
function readConfig(path){if(!existsSync(path))return{};const value=JSON.parse(readFileSync(path,'utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error('客户端配置格式无效');return value;}
function changeConfig(paths,fn){assertPinnedPath(paths,paths.config);const config=readConfig(paths.config);fn(config);atomicJson(paths.config,config);}

export const UPDATE_TIMEOUT_MS = 180_000;
// Both the checksum and the package can take two 90-second download attempts.
const OPERATION_LOCK_MAX_AGE_MS = 5 * UPDATE_TIMEOUT_MS;
const activeMaintenanceLocks = new Set();

function readOperationLock(path) {
  let handle;
  try { handle = openSync(path, 'r'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try {
    const stat = fstatSync(handle, { bigint: true });
    const text = readFileSync(handle, 'utf8');
    let owner;
    try { owner = JSON.parse(text); } catch {}
    return { owner, mtimeMs: Number(stat.mtimeMs), identity: `${stat.dev}:${stat.ino}:${stat.birthtimeNs}:${stat.mtimeNs}:${stat.size}` };
  } finally { closeSync(handle); }
}

function isStaleOperationLock({ owner, mtimeMs }, activeLocks) {
  if (!Number.isInteger(owner?.pid) || owner.pid <= 0 || owner.pid > 0x7fffffff ||
      typeof owner.nonce !== 'string' || !owner.nonce) return true;
  if (owner.pid === process.pid) return !activeLocks.has(owner.nonce);
  const startedAt = owner.startedAt === undefined ? mtimeMs : owner.startedAt;
  if (!Number.isFinite(startedAt) || startedAt <= 0 || Date.now() - startedAt > OPERATION_LOCK_MAX_AGE_MS) return true;
  try { process.kill(owner.pid, 0); }
  catch (error) { return error.code === 'ESRCH'; }
  return false;
}

// Windows with Node.js 24 reports EISDIR for hard links on exFAT (#843).
const LINK_UNSUPPORTED_CODES = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EINVAL', 'EMLINK', 'EISDIR']);

export function acquireOperationLock(paths, path, busyMessage, activeLocks) {
  const owner = { pid: process.pid, nonce: randomUUID(), startedAt: Date.now() };
  const staged = assertPinnedPath(paths, `${path}.${owner.nonce}.tmp`);
  let linksUnsupported = false;
  function create(target) {
    if (!linksUnsupported) {
      try {
        // An exclusive link publishes a complete record, even if the writer exits abruptly.
        linkSync(staged, target);
        return;
      } catch (error) {
        if (!LINK_UNSUPPORTED_CODES.has(error.code)) throw error;
        linksUnsupported = true;
      }
    }
    // Some file systems (exFAT, certain network drives) have no hard links. A torn write
    // here leaves an unparsable lock, which the next attempt treats as stale.
    const handle = openSync(target, 'wx', 0o600);
    try { writeFileSync(handle, JSON.stringify(owner)); } finally { closeSync(handle); }
  }
  function publish(target) {
    while (true) {
      try {
        create(assertPinnedPath(paths, target));
        return;
      } catch (error) { if (error.code !== 'EEXIST') throw error; }
      const previous = readOperationLock(target);
      if (!previous) continue;
      if (!isStaleOperationLock(previous, activeLocks)) throw Error(busyMessage);

      // Serialize stale-lock removal and recheck the file after getting the guard.
      const guard = `${target}.reap`;
      publish(guard);
      try {
        if (readOperationLock(target)?.identity === previous.identity) unlinkSync(assertPinnedPath(paths, target));
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      finally { unlinkSync(assertPinnedPath(paths, guard)); }
    }
  }
  try {
    writeFileSync(staged, JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
    publish(path);
    return owner;
  } finally {
    try { unlinkSync(assertPinnedPath(paths, staged)); } catch {}
  }
}

function acquireMaintenanceLock(paths){
  const path=assertPinnedPath(paths,join(paths.data,'maintenance.lock'));
  mkdirSync(paths.data,{recursive:true});
  assertPinnedPath(paths,path);
  const { appRoot, appRootIdentity } = paths;
  const dataIdentity = directoryIdentity(paths.data);
  const { nonce } = acquireOperationLock(paths, path, '已有安装或更新正在进行', activeMaintenanceLocks);
  activeMaintenanceLocks.add(nonce);
  return () => {
    try {
      assertOwnedPath(appRoot, path);
      if (directoryIdentity(appRoot) === appRootIdentity && directoryIdentity(paths.data) === dataIdentity &&
          JSON.parse(readFileSync(path, 'utf8')).nonce === nonce) unlinkSync(path);
    } catch {} finally { activeMaintenanceLocks.delete(nonce); }
  };
}
async function withLock(paths,fn){
  const release=acquireMaintenanceLock(paths);
  try{return await fn();}finally{release();}
}

let hostManagedSidecar = false;
export function markHostManagedSidecar(enabled = true) {
  hostManagedSidecar = Boolean(enabled);
}
const withPinnedPaths = paths => typeof paths?.appRoot === 'string' ? paths : maintenancePaths(paths.home);
export function isHostManagedSidecar(paths) {
  if (hostManagedSidecar) return true;
  const pinned = withPinnedPaths(paths);
  const runtime = assertPinnedPath(pinned, join(pinned.data, 'runtime'));
  return runtimeRecords(runtime).some(record => basename(record.file).startsWith(`${process.pid}-`));
}
export function isMaintenanceLockBusy(paths) {
  const pinned = withPinnedPaths(paths);
  const path = assertPinnedPath(pinned, join(pinned.data, 'maintenance.lock'));
  const existing = readOperationLock(path);
  return Boolean(existing && !isStaleOperationLock(existing, activeMaintenanceLocks));
}
const installRecoveryPath = paths => assertPinnedPath(paths, join(paths.data, 'install-recovery.json'));
const VALID_RECOVERY_ID = /^[0-9a-f-]{36}$/;
const VALID_RECOVERY_REPLACEMENTS = ['directory', 'in-place'];
const VALID_RECOVERY_PHASES = new Set(['replacing', 'verifying', 'verified']);

function isValidInstallRecoveryRecord(recovery) {
  if (!recovery || typeof recovery !== 'object' || Array.isArray(recovery)) return false;
  const { id, replacement, hadInstallation, phase } = recovery;
  const phaseValid = phase === undefined || VALID_RECOVERY_PHASES.has(phase);
  return typeof id === 'string' && VALID_RECOVERY_ID.test(id) &&
    VALID_RECOVERY_REPLACEMENTS.includes(replacement) &&
    typeof hadInstallation === 'boolean' &&
    phaseValid;
}

export function inspectPendingInstallRecovery(paths) {
  try {
    const pinned = withPinnedPaths(paths);
    const marker = installRecoveryPath(pinned);
    if (!existsSync(marker)) {
      return { exists: false, valid: true, recoverable: false, phase: null, id: null, markerKey: null, reason: null, needsRollback: false };
    }
    let mtimeMs = 0;
    let size = 0;
    try {
      const st = statSync(marker);
      mtimeMs = Math.trunc(st.mtimeMs);
      size = st.size;
    } catch {}
    let recovery;
    try {
      recovery = JSON.parse(readFileSync(marker, 'utf8'));
    } catch {
      return { exists: true, valid: false, recoverable: false, phase: null, id: null, markerKey: `invalid:${mtimeMs}:${size}`, reason: 'malformed', needsRollback: false };
    }
    if (!isValidInstallRecoveryRecord(recovery)) {
      return {
        exists: true,
        valid: false,
        recoverable: false,
        phase: typeof recovery?.phase === 'string' ? recovery.phase : null,
        id: typeof recovery?.id === 'string' ? recovery.id : null,
        markerKey: `invalid:${mtimeMs}:${size}`,
        reason: 'malformed',
        needsRollback: false
      };
    }
    const { id, replacement, hadInstallation, phase } = recovery;
    const normalizedPhase = phase ?? null;
    const markerKey = `${id}:${normalizedPhase ?? ''}:${replacement}:${hadInstallation ? 1 : 0}:${mtimeMs}:${size}`;
    if (phase === 'verified') {
      return { exists: true, valid: true, recoverable: true, phase: normalizedPhase, id, markerKey, reason: null, needsRollback: false };
    }
    const backup = assertPinnedPath(pinned, join(pinned.data, 'backups', id, 'plugin'));
    const hasBackup = existsSync(backup);
    const hasInstalled = existsSync(assertPinnedPath(pinned, pinned.installed));
    if (!hasBackup && hadInstallation && (phase === 'verifying' || !hasInstalled)) {
      return { exists: true, valid: true, recoverable: false, phase: normalizedPhase, id, markerKey, reason: 'missing-backup', needsRollback: false };
    }
    return { exists: true, valid: true, recoverable: true, phase: normalizedPhase, id, markerKey, reason: null, needsRollback: true };
  } catch {
    return { exists: false, valid: false, recoverable: false, phase: null, id: null, markerKey: null, reason: 'error', needsRollback: false };
  }
}

export async function recoverInterruptedInstall(paths, { stop = stopRuntimes, env = process.env } = {}) {
  const marker = installRecoveryPath(paths);
  if (!existsSync(marker)) return false;
  let release;
  try { release = acquireMaintenanceLock(paths); }
  catch (error) {
    if (error.message === '已有安装或更新正在进行') return false;
    throw error;
  }
  try {
    if (!existsSync(marker)) return false;
    const recovery = JSON.parse(readFileSync(marker, 'utf8'));
    if (!isValidInstallRecoveryRecord(recovery)) {
      throw Error('安装恢复记录无效');
    }
    const { id, previous, replacement, hadInstallation, phase } = recovery;
    const backup = assertPinnedPath(paths, join(paths.data, 'backups', id, 'plugin'));
    const stage = assertPinnedPath(paths, join(paths.data, 'staging', id));
    const installed = assertPinnedPath(paths, paths.installed);
    if (phase !== 'verified') {
      const identity = installedIdentity(paths, { env });
      const runtime = assertPinnedPath(paths, join(paths.data, 'runtime'));
      // A host-managed sidecar must not disable itself via config.json, because Antigravity
      // kills it as soon as config.json changes; detached recovery handles the rollback instead.
      // A detached worker must likewise never stop itself after serveRuntime writes its record.
      if (stop === stopRuntimes && isHostManagedSidecar(paths)) return false;
      const current = previousPlugin(paths);
      if (current?.enabled === true) setPlugin(paths, { ...current, enabled: false });
      await stop(runtime);
      if (installedIdentity(paths, { env }) !== identity) throw Error('安装目录身份已更改');
      assertPinnedPath(paths, backup);
      assertPinnedPath(paths, marker);
      if (existsSync(backup)) {
        if (replacement === 'in-place') synchronize(paths, backup, installed);
        else {
          checkReplacement(paths, backup, installed);
          // Once the backup is moved back, a retry only needs to restore the registration.
          if (phase === 'verifying') atomicJson(marker, { ...recovery, phase: 'replacing' });
          removeInstalled(paths, identity, { env });
          renameOrCopy(paths, backup, installed);
        }
      } else if (!hadInstallation && existsSync(installed)) {
        removeInstalled(paths, identity, { env });
      } else if (hadInstallation && (phase === 'verifying' || !identity)) {
        throw Error('安装备份缺失');
      }
      setPlugin(paths, phase === undefined && previous === null ? undefined : previous);
    }
    unlinkSync(assertPinnedPath(paths, marker));
    try { if (existsSync(stage)) removePinnedTree(paths, stage); } catch {}
    return phase !== 'verified';
  } finally { release(); }
}

const minimumSidecarNode = [22, 13];
const hasNonAscii = value => typeof value === 'string' && /[^\x00-\x7f]/.test(value);
const isAsciiNodePath = value => typeof value === 'string' && value.length > 0 && !/[^\x20-\x7e]/.test(value) && /(?:^|[\\/])node\.exe$/i.test(value);
function getEnvValue(env, name) {
  if (!env || typeof env !== 'object') return '';
  if (typeof env[name] === 'string') return env[name];
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(env)) {
    if (key.toLowerCase() === lower && typeof value === 'string') return value;
  }
  return '';
}
function parseNodeVersion(value) {
  const match = String(value || '').match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  return match ? [Number(match[1]), Number(match[2])] : null;
}
function isSupportedNodeVersion(value) {
  const version = parseNodeVersion(value);
  return Boolean(version && (version[0] > minimumSidecarNode[0] || version[0] === minimumSidecarNode[0] && version[1] >= minimumSidecarNode[1]));
}
function defaultProbeNode(command) {
  if (typeof command !== 'string' || !command.trim() || /[\r\n]/.test(command)) {
    return { exit: 1, version: '' };
  }
  let result;
  if (/\.(?:cmd|bat)$/i.test(command)) {
    if (command.includes('"')) return { exit: 1, version: '' };
    result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${command}" --version"`], {
      encoding: 'utf8',
      windowsHide: true,
      windowsVerbatimArguments: true,
      timeout: 5000
    });
  } else {
    result = spawnSync(command, ['--version'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000
    });
  }
  if (result.error) return { exit: 1, version: '' };
  return { exit: result.status ?? 1, version: `${result.stdout || ''}${result.stderr || ''}` };
}
function defaultFindNodeInPath(env) {
  const result = spawnSync('where.exe', ['node'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 5000,
    ...(env ? { env } : {})
  });
  if (result.error || result.status !== 0) return [];
  return String(result.stdout || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}
function probeSucceeded(result) {
  if (typeof result === 'boolean') return result;
  if (typeof result === 'number') return result === 0;
  if (result && typeof result === 'object') {
    if ('ok' in result) return Boolean(result.ok);
    const exit = result.exit ?? result.status ?? result.exitCode;
    return Number(exit) === 0;
  }
  return false;
}
function probeVersion(result) {
  if (typeof result === 'string') return result;
  return String(result?.version ?? result?.stdout ?? '');
}
export function resolveWindowsSidecarNodeCommand({
  platform = process.platform,
  env = process.env,
  home = homedir(),
  execPath = process.execPath,
  probeNode = defaultProbeNode,
  findNodeInPath = defaultFindNodeInPath
} = {}) {
  if (platform !== 'win32') return { patched: false, command: 'node', reason: 'non-windows' };
  const appData = getEnvValue(env, 'APPDATA');
  const userProfile = getEnvValue(env, 'USERPROFILE');
  const sidecarPath = appData ? join(appData, 'Antigravity', 'bin', 'agy-node.cmd') : null;
  const nonAsciiTrigger = [home, userProfile, appData].some(hasNonAscii);
  let brokenAgyNodeTrigger = false;
  if (!nonAsciiTrigger && sidecarPath && existsSync(sidecarPath)) {
    try {
      const result = probeNode(sidecarPath);
      const versionText = probeVersion(result).trim();
      brokenAgyNodeTrigger = !probeSucceeded(result) || (versionText.length > 0 && !parseNodeVersion(versionText));
    } catch {
      brokenAgyNodeTrigger = true;
    }
  }
  if (!nonAsciiTrigger && !brokenAgyNodeTrigger) {
    return { patched: false, command: 'node', reason: 'not-needed' };
  }
  const trigger = nonAsciiTrigger ? 'non-ascii-path' : 'broken-agy-node';
  const candidates = [];
  const trimmedExec = typeof execPath === 'string' ? execPath.trim() : '';
  if (isAsciiNodePath(trimmedExec)) candidates.push(trimmedExec);
  try {
    for (const rawCandidate of findNodeInPath(env) || []) {
      const candidate = typeof rawCandidate === 'string' ? rawCandidate.trim() : '';
      if (isAsciiNodePath(candidate)) candidates.push(candidate);
    }
  } catch {}
  const seen = new Set();
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const result = probeNode(candidate);
      if (probeSucceeded(result) && isSupportedNodeVersion(probeVersion(result))) {
        return { patched: true, command: candidate, reason: 'ascii-node', trigger };
      }
    } catch {}
  }
  return {
    patched: false,
    command: 'node',
    reason: 'node-not-found',
    trigger,
    warning: '检测到 Windows 用户目录包含非 ASCII 字符或 Antigravity 的 agy-node.cmd 无法正常执行，但未找到可用的纯 ASCII 路径 Node.js（>= 22.13）。请将 Node.js 22.13 或更高版本安装到纯 ASCII 路径（例如 C:\\Program Files\\nodejs\\），然后重新安装插件。'
  };
}
function patchStagedJson(stage, receipt, relativePath, patch) {
  const path = join(stage, relativePath);
  const config = JSON.parse(readFileSync(path, 'utf8'));
  if (patch(config) === false) return;
  const bytes = Buffer.from(JSON.stringify(config, null, 2) + '\n', 'utf8');
  writeFileSync(path, bytes);
  const entry = receipt.files.find(file => file.path === relativePath);
  if (entry) entry.sha256 = sha256(bytes);
}

const WAKEUP_HOOK_RELATIVE_SCRIPT = './scripts/external-worker-hook.mjs';
const WAKEUP_HOOK_TEMPLATE_COMMAND = `node ${WAKEUP_HOOK_RELATIVE_SCRIPT}`;

function quoteCmdArg(value, fallback) {
  return /[%!"\r\n]/.test(value) ? fallback : `"${value}"`;
}

function quoteShArg(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function unquoteShArg(value) {
  return value.replaceAll("'\\''", "'");
}

function isWakeupNodeRuntime(exePath, platform) {
  if (platform === 'win32') {
    const name = win32.basename(exePath).toLowerCase();
    return name === 'node' || name === 'node.exe' || name.endsWith('.cmd') || name.endsWith('.bat');
  }
  return basename(exePath) === 'node';
}

function parsePosixManagedWakeupHook(command) {
  if (typeof command !== 'string') return null;
  const match = command.trim().match(/^(ELECTRON_RUN_AS_NODE=1\s+)?('(?:[^']|'\\'')*')\s+('(?:[^']|'\\'')*')$/);
  if (!match) return null;
  const exePath = unquoteShArg(match[2].slice(1, -1));
  const scriptPath = unquoteShArg(match[3].slice(1, -1));
  if (!exePath.startsWith('/') || !/^(?:antigravity(?:-app| helper)?|electron|node)$/i.test(posix.basename(exePath))) return null;
  if (!/(?:^|[\\/])scripts[\\/]external-worker-hook\.mjs$/.test(scriptPath)) return null;
  return {
    hasElectronNodeEnv: Boolean(match[1]),
    exePath,
    scriptPath
  };
}

function parseWindowsManagedWakeupHook(command) {
  if (typeof command !== 'string') return null;
  const match = command.trim().match(
    /^(?:(set\s+"ELECTRON_RUN_AS_NODE=1"\s*&&\s*|set\s+ELECTRON_RUN_AS_NODE=1&&\s*)|(set\s+ELECTRON_RUN_AS_NODE=1\s+&&\s*))?"([^"\r\n]+)"\s+("([^"\r\n]+)"|\.\/scripts\/external-worker-hook\.mjs)$/i
  );
  if (!match) return null;
  const exePath = match[3];
  const scriptPath = match[5] ?? match[4];
  if (!win32.isAbsolute(exePath) || !/^(?:antigravity(?: helper)?|electron|node)\.exe$/i.test(win32.basename(exePath))) {
    return null;
  }
  const isManagedScript = scriptPath === WAKEUP_HOOK_RELATIVE_SCRIPT ||
    (win32.isAbsolute(scriptPath) && /[\\/]scripts[\\/]external-worker-hook\.mjs$/i.test(scriptPath));
  if (!isManagedScript) {
    return null;
  }
  return {
    hasElectronNodeEnv: Boolean(match[1]),
    exePath,
    scriptPath
  };
}

function parseManagedWakeupHook(command, platform) {
  return platform === 'win32'
    ? parseWindowsManagedWakeupHook(command)
    : parsePosixManagedWakeupHook(command);
}

function formatWakeupHookCommand(nodePath, scriptPath, platform) {
  if (platform === 'win32') {
    const quotedExe = quoteCmdArg(nodePath, 'node');
    const quotedScript = quoteCmdArg(scriptPath, WAKEUP_HOOK_RELATIVE_SCRIPT);
    const prefix = quotedExe === 'node' || isWakeupNodeRuntime(nodePath, platform)
      ? ''
      : 'set "ELECTRON_RUN_AS_NODE=1" && ';
    return `${prefix}${quotedExe} ${quotedScript}`;
  }
  return `${isWakeupNodeRuntime(nodePath, platform) ? '' : 'ELECTRON_RUN_AS_NODE=1 '}${quoteShArg(nodePath)} ${quoteShArg(scriptPath)}`;
}

function patchStagedWakeupHook(stage, receipt, destination, nodePath, platform) {
  const scriptPath = join(destination, WAKEUP_HOOK_RELATIVE_SCRIPT);
  // The Windows hook runner uses cmd. Use its plugin cwd if an absolute script path would expand variables.
  const command = formatWakeupHookCommand(nodePath, scriptPath, platform);
  patchStagedJson(stage, receipt, 'hooks.json', config => {
    const handler = config['agy-powertools/external-wakeup']?.PreToolUse?.[0]?.hooks?.[0];
    if (handler?.command !== WAKEUP_HOOK_TEMPLATE_COMMAND &&
        !parseManagedWakeupHook(handler?.command, platform)) return false;
    if (handler.command === command) return false;
    handler.command = command;
  });
}

function resolveLinuxRepairedWakeupExe(parsed, { platform, env, home, execPath, exists, resolveExecutable }) {
  if (!parsed || platform !== 'linux') return parsed?.exePath;
  const current = parsed.exePath;
  const base = posix.basename(current).toLowerCase();
  if (base !== 'antigravity' && base !== 'antigravity-app') return current;
  if (exists(current)) return current;
  if (base === 'antigravity') {
    const sibling = posix.join(posix.dirname(current), 'antigravity-app');
    if (exists(sibling)) return sibling;
  }
  const resolved = resolveExecutable({ platform, env, home, execPath, wsl: false, exists });
  if (
    typeof resolved === 'string' &&
    resolved.startsWith('/') &&
    /^antigravity(?:-app)?$/i.test(posix.basename(resolved)) &&
    exists(resolved)
  ) {
    return resolved;
  }
  return current;
}

/**
 * Self-heal installed POSIX and Windows wakeup hook commands that were written by legacy updaters
 * without `ELECTRON_RUN_AS_NODE=1`, which otherwise launch Electron GUI / exit 64 on tool calls.
 */
export function repairInstalledWakeupHook({
  home = homedir(),
  installDir,
  platform = process.platform,
  env = process.env,
  execPath = process.execPath,
  exists = existsSync,
  resolveExecutable = resolveAntigravityExecutable
} = {}) {
  if (!installDir) return { repaired: false, reason: 'missing-install-dir' };
  const resolvedDir = resolve(installDir);
  // Resolve the opt-in root without pre-empting maintenancePaths' home validation errors.
  let allowedRoot = '';
  try { allowedRoot = maintenancePaths(home).root; } catch {}
  if (isSourceDestination(resolvedDir, undefined, { root: allowedRoot, env })) return { repaired: false, reason: 'source-destination' };
  const paths = maintenancePaths(home);
  if (relative(paths.installed, resolvedDir) && relative(installationPaths(home).installed, resolvedDir)) {
    return { repaired: false, reason: 'unmanaged' };
  }
  const hooksPath = assertPinnedPath(paths, join(paths.installed, 'hooks.json'));
  const receiptPath = assertPinnedPath(paths, join(paths.installed, receiptName));
  if (!safeLstat(hooksPath)?.isFile() || !safeLstat(receiptPath)?.isFile()) return { repaired: false, reason: 'unmanaged' };
  const original = readFileSync(hooksPath);
  const config = JSON.parse(original);

  const handler = config?.['agy-powertools/external-wakeup']?.PreToolUse?.[0]?.hooks?.[0];
  const parsed = parseManagedWakeupHook(handler?.command, platform);
  const exePath = resolveLinuxRepairedWakeupExe(parsed, { platform, env, home, execPath, exists, resolveExecutable });
  if (!parsed || (exePath === parsed.exePath && (parsed.hasElectronNodeEnv || isWakeupNodeRuntime(parsed.exePath, platform)))) {
    return { repaired: false, reason: 'already-valid' };
  }

  const expectedScript = assertPinnedPath(paths, join(paths.installed, WAKEUP_HOOK_RELATIVE_SCRIPT));
  const scriptMatches = platform === 'win32'
    ? (parsed.scriptPath.toLowerCase() === expectedScript.toLowerCase() ||
       (parsed.scriptPath === WAKEUP_HOOK_RELATIVE_SCRIPT &&
        quoteCmdArg(expectedScript, WAKEUP_HOOK_RELATIVE_SCRIPT) === WAKEUP_HOOK_RELATIVE_SCRIPT))
    : parsed.scriptPath === expectedScript;
  if (!scriptMatches || !safeLstat(expectedScript)?.isFile()) return { repaired: false, reason: 'unmanaged' };
  let release;
  try { release = acquireMaintenanceLock(paths); }
  catch (error) {
    if (error.message === '已有安装或更新正在进行') return { repaired: false, reason: 'busy' };
    throw error;
  }
  try {
    const receipt = JSON.parse(readFileSync(assertPinnedPath(paths, receiptPath), 'utf8'));
    const entry = receipt.id === 'agy-powertools' && Array.isArray(receipt.files) && receipt.files.find(file => file.path === 'hooks.json');
    if (!entry || entry.sha256 !== sha256(original) || !readFileSync(assertPinnedPath(paths, hooksPath)).equals(original)) {
      return { repaired: false, reason: 'modified' };
    }
    handler.command = formatWakeupHookCommand(exePath, expectedScript, platform);
    const bytes = Buffer.from(JSON.stringify(config, null, 2) + '\n', 'utf8');
    const nextHash = sha256(bytes);
    entry.sha256 = nextHash;
    const optEntry = Array.isArray(receipt.optionalFiles)
      ? receipt.optionalFiles.find(file => file.path === 'hooks.json')
      : null;
    if (optEntry) {
      optEntry.sha256 = nextHash;
      const cachePath = optionalCachePath(paths, nextHash);
      if (!existsSync(cachePath) || sha256(readFileSync(cachePath)) !== nextHash) {
        atomicWriteFile(cachePath, bytes, { mode: 0o600 });
      }
    }
    atomicWriteFile(assertPinnedPath(paths, hooksPath), bytes, { mode: 0o644 });
    try {
      atomicWriteJson(assertPinnedPath(paths, receiptPath), receipt, { mode: 0o600 });
    } catch (error) {
      atomicWriteFile(assertPinnedPath(paths, hooksPath), original, { mode: 0o644 });
      throw error;
    }
    return { repaired: true, command: handler.command };
  } finally { release(); }
}
function previousPlugin(paths){const config=readConfig(assertOwnedPath(paths.root,paths.config));return config.plugins?.['agy-powertools'];}
function setPlugin(paths,value){changeConfig(paths,config=>{config.plugins||={};if(value===undefined)delete config.plugins['agy-powertools'];else config.plugins['agy-powertools']=value;});}
function legacyBackups(source){
  const directory=join(source,'.backups');if(!existsSync(directory))return[];
  return readdirSync(directory).filter(name=>/^installed-\d{4}-[\dTZ.-]+$/.test(name)).flatMap(name=>{
    const path=join(directory,name);try{assertOwnedPath(source,path);const file=join(path,'plugin.json'),bytes=readFileSync(file);return JSON.parse(bytes).name==='agy-powertools'?[{name,pluginHash:sha256(bytes)}]:[];}catch{return[];}
  });
}

const receiptName = '.agy-install.json';

const allowsGitRoot = (env = process.env) => String(env?.AGY_UPDATE_ALLOW_GIT_HOME ?? '').trim() === '1';

function isSourceDestination(destination, source, { root, env = process.env } = {}) {
  if (source && !relative(realpathSync(source), destination)) return true;
  // Dotfiles users may keep ~/.gemini itself under Git, but only with explicit opt-in and only for
  // exactly that directory; markers in the install path or any other ancestor stay protected.
  const allowedGitRoot = root && allowsGitRoot(env) ? resolve(root) : '';
  for (let directory = destination; ; directory = dirname(directory)) {
    const marker = join(directory, '.git');
    const git = safeLstat(marker);
    if (git) {
      // Preserve markers we could overwrite and gitfiles used by worktrees and submodules.
      if (directory === destination) return true;
      if (allowedGitRoot && !relative(allowedGitRoot, directory)) {
        // Keep walking so home/.git and higher ancestor repositories remain protected.
        if (directory === dirname(directory)) return false;
        continue;
      }
      if (!git.isDirectory()) return true;
      // Tools such as GitLens can create an ancestor .git containing only their own metadata.
      if (['HEAD', 'config', 'objects', 'refs', 'commondir'].some(name => safeLstat(join(marker, name)))) return true;
    }
    if (directory === dirname(directory)) return false;
  }
}

function optionalCachePath(paths, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid optional component hash');
  return assertPinnedPath(paths, join(paths.data, 'optional-components', hash));
}

function cacheOptionalFiles(paths, root, files) {
  for (const file of files) {
    const cachePath = optionalCachePath(paths, file.sha256);
    if (existsSync(cachePath) && sha256(readFileSync(cachePath)) === file.sha256) continue;
    const bytes = readFileSync(assertPinnedPath(paths, join(root, file.path)));
    if (sha256(bytes) !== file.sha256) throw Error('Optional component checksum mismatch');
    atomicWriteFile(cachePath, bytes, { mode: 0o600 });
  }
}

function syncOptionalFiles(paths, receipt, settings) {
  const existingOptional = Array.isArray(receipt.optionalFiles) ? receipt.optionalFiles : [];
  const newlyOptional = receipt.files.filter(file => optionalComponentSetting(file.path) && !existingOptional.some(opt => opt.path === file.path));
  const optionalFiles = receipt.optionalFiles
    ? [...existingOptional, ...newlyOptional]
    : receipt.files.filter(file => optionalComponentSetting(file.path));
  const installedFiles = receipt.files.filter(file => !optionalComponentSetting(file.path));
  for (const file of optionalFiles) {
    if (!safePackagePath(file.path) || !optionalComponentSetting(file.path)) throw Error('Invalid optional component path');
  }
  if (!receipt.optionalFiles) cacheOptionalFiles(paths, paths.installed, optionalFiles);
  else if (newlyOptional.length) cacheOptionalFiles(paths, paths.installed, newlyOptional);
  const changes = [];
  for (const file of optionalFiles) {
    const enabled = settings[optionalComponentSetting(file.path)];
    const target = assertPinnedPath(paths, join(paths.installed, file.path));
    const stat = safeLstat(target);
    if (stat && !stat.isFile()) throw Error('Optional component target is not a file');
    const original = stat ? readFileSync(target) : null;
    if (enabled) {
      installedFiles.push(file);
      if (original && sha256(original) === file.sha256) continue;
      const bytes = readFileSync(optionalCachePath(paths, file.sha256));
      if (sha256(bytes) !== file.sha256) throw Error('Optional component checksum mismatch');
      changes.push({ target, original, bytes });
    } else if (original) {
      changes.push({ target, original, bytes: null });
    }
  }
  const previousPaths = new Set(receipt.files.map(file => file.path));
  if (!changes.length && receipt.optionalFiles && installedFiles.length === previousPaths.size && installedFiles.every(file => previousPaths.has(file.path))) return receipt;
  const nextReceipt = { ...receipt, optionalFiles, files: installedFiles.sort((a,b) => a.path.localeCompare(b.path)) };
  const applied = [];
  try {
    for (const change of changes) {
      const { target, bytes } = change;
      assertPinnedPath(paths, target);
      if (bytes) atomicWriteFile(target, bytes, { mode: 0o644 });
      else unlinkSync(target);
      applied.push(change);
      if (!bytes) {
        for (let parent = dirname(target); parent !== paths.installed; parent = dirname(parent)) {
          try { rmdirSync(assertPinnedPath(paths, parent)); }
          catch (error) {
            // Windows reports a folder another program holds as busy, even when it still has files. Leaving it is harmless.
            if (error.code === 'EEXIST' || RETRYABLE_RMDIR_CODES.has(error.code)) break;
            throw error;
          }
        }
      }
    }
    atomicWriteJson(assertPinnedPath(paths, join(paths.installed, receiptName)), nextReceipt, { mode: 0o600 });
  } catch (error) {
    for (const { target, original } of applied.reverse()) {
      assertPinnedPath(paths, target);
      if (original) atomicWriteFile(target, original, { mode: 0o644 });
      else unlinkSync(target);
    }
    throw error;
  }
  return nextReceipt;
}

export async function updateInstalledComponentSettings({ home, pluginDir, dataDir }, settings, update, { legacyOnly = false, env = process.env } = {}) {
  const logical = installationPaths(home);
  if (relative(logical.installed, pluginDir) && !safeLstat(logical.root)?.isSymbolicLink()) return update();
  const paths = maintenancePaths(home);
  if ((relative(paths.installed, pluginDir) && relative(logical.installed, pluginDir)) ||
      (relative(paths.data, dataDir) && relative(logical.data, dataDir))) return update();
  assertPinnedPath(paths, paths.installed);
  if (isSourceDestination(paths.installed, undefined, { root: paths.root, env })) return update();
  const receiptPath = assertPinnedPath(paths, join(paths.installed, receiptName));
  return withLock(paths, () => {
    if (isSourceDestination(paths.installed, undefined, { root: paths.root, env }) || !existsSync(receiptPath)) return update();
    const receipt = JSON.parse(readFileSync(assertPinnedPath(paths, receiptPath), 'utf8'));
    const previous = settings.get();
    const hasMissingOptionalMigration = Array.isArray(receipt.optionalFiles) &&
      receipt.files.some(file => optionalComponentSetting(file.path) && !receipt.optionalFiles.some(opt => opt.path === file.path));
    if (legacyOnly && receipt.optionalFiles && !hasMissingOptionalMigration) return previous;
    const next = update();
    try { syncOptionalFiles(paths, receipt, next); }
    catch (error) { if (!legacyOnly) settings.set(previous); throw error; }
    return next;
  });
}

export async function installPlugin({source,bundle,crossVersion=false,home=homedir(),expectedRoot,stop=stopRuntimes,verify,beforeReplace,retainBackup=true,recoverOnInterrupt=false,platform=process.platform,env=process.env,execPath=process.execPath,probeNode,findNodeInPath}={}){
  const paths=maintenancePaths(home);
  if(expectedRoot&&relative(expectedRoot,paths.root))throw Error('.gemini 目录已更改，请重新检查更新');
  const payload=bundle?validatePackage(bundle,undefined,{crossVersion}):collectPackage(resolve(source));
  assertOwnedPath(paths.root,paths.installed);
  if (isSourceDestination(paths.installed, source, { root: paths.root, env })) throw Error('安装位置是源码仓库');
  return withLock(paths,async()=>{
    const previous=previousPlugin(paths),id=randomUUID(),stage=join(paths.data,'staging',id),backup=join(paths.data,'backups',id,'plugin');
    assertPinnedPath(paths,stage);assertPinnedPath(paths,backup);
    const runtime=assertPinnedPath(paths,join(paths.data,'runtime'));
    const launcherStatePath=assertPinnedPath(paths,join(paths.data,'launcher-state.json'));
    const marker = recoverOnInterrupt ? installRecoveryPath(paths) : null;
    if (marker && existsSync(marker)) throw Error('有待恢复的安装');
    const originalIdentity = installedIdentity(paths, { env });
    const hadInstallation = Boolean(originalIdentity);
    const markRecovery = (phase, replacement) => {
      if (marker) atomicJson(installRecoveryPath(paths), { id, previous, replacement, hadInstallation, phase });
    };
    const clearMarker = () => {
      if (marker && existsSync(marker)) unlinkSync(installRecoveryPath(paths));
    };
    let moved=false,promoted=false,inPlace=false,disabled=false,receipt,promotedIdentity,result;
    try{
      receipt=writePackage(payload,stage,{crossVersion});
      const sidecarNode=resolveWindowsSidecarNodeCommand({platform,env,home:paths.home,execPath,...(probeNode?{probeNode}:{}),...(findNodeInPath?{findNodeInPath}:{})});
      if(sidecarNode.patched)patchStagedJson(stage,receipt,'sidecars/inspector/sidecar.json',config=>{config.command=sidecarNode.command;});
      patchStagedWakeupHook(stage,receipt,paths.installed,sidecarNode.patched?sidecarNode.command:execPath,platform);
      const previousReceipt=existsSync(join(paths.installed,'.agy-install.json'))?JSON.parse(readFileSync(join(paths.installed,'.agy-install.json'),'utf8')):{};
      receipt.sourceRoot=source?resolve(source):previousReceipt.sourceRoot;
      receipt.legacyBackups=source?legacyBackups(resolve(source)):previousReceipt.legacyBackups||[];
      receipt.optionalFiles = receipt.files.filter(file => optionalComponentSetting(file.path));
      cacheOptionalFiles(paths, stage, receipt.optionalFiles);
      atomicJson(join(stage,receiptName),receipt);
      if (typeof beforeReplace === 'function') {
        await beforeReplace({ paths, version: payload.version, stage });
      }
      markRecovery('replacing', 'directory');
      disabled=true;
      setPlugin(paths,{...previous,enabled:false});await stop(runtime);
      assertPinnedPath(paths,stage);
      if (installedIdentity(paths, { env }) !== originalIdentity) throw Error('安装目录身份已更改');
      if(existsSync(assertPinnedPath(paths,paths.installed))){
        mkdirSync(dirname(assertPinnedPath(paths,backup)),{recursive:true});
        try{await move(paths,paths.installed,backup,{allowCopy:false,fromIdentity:originalIdentity,env});}catch(error){if(!['EPERM','EACCES','EBUSY','EXDEV'].includes(error.code))throw error;checkReplacement(paths,paths.installed,backup);
          // Copy to a separate path so recovery cannot mistake a partial copy for a backup.
          const copy = assertPinnedPath(paths, join(dirname(backup), 'copying'));
          copyTree(paths.installed, copy);
          markRecovery('replacing', 'in-place');
          await move(paths, copy, backup, { allowCopy: false, maxRetries: 20, retryDelay: 150 });
          inPlace=true;}moved=true;
      }
      mkdirSync(dirname(assertPinnedPath(paths,paths.installed)),{recursive:true});
      if(inPlace)synchronize(paths,stage,paths.installed);else await move(paths,stage,paths.installed);promoted=true;
      promotedIdentity = installedIdentity(paths, { env });
      assertPinnedPath(paths, join(paths.data, 'settings.json'));
      receipt = syncOptionalFiles(paths, receipt, createSettingsStore(paths.data).get());
      for(const file of receipt.files)if(sha256(readFileSync(join(paths.installed,file.path)))!==file.sha256)throw Error('安装后校验失败');
      if(runtimeRecords(runtime).length>0)await stop(runtime).catch(()=>{});
      markRecovery('verifying', inPlace ? 'in-place' : 'directory');
      setPlugin(paths,{...previous,enabled:true});
      if(verify)await verify({paths,version:payload.version});
      assertPinnedPath(paths,launcherStatePath);
      let launcherResult=null;
      let skipLauncherConfig=false;
      if(verify&&process.platform!=='darwin'&&existsSync(launcherStatePath)){
        try{
          const ls=JSON.parse(readFileSync(launcherStatePath,'utf8'));
          if((Array.isArray(ls?.shortcuts)&&ls.shortcuts.length>0)||(Array.isArray(ls?.desktopEntries)&&ls.desktopEntries.length>0))skipLauncherConfig=true;
        }catch{}
      }
      if(!skipLauncherConfig){try{launcherResult=configureLaunchers({home:paths.home,dataDir:paths.data});}catch{}}
      try{
        const statePath=assertPinnedPath(paths,join(paths.data,'update-state.json'));
        if(existsSync(statePath)){
          const prev=JSON.parse(readFileSync(statePath,'utf8'));
          if(['completed','failed','rolled-back'].includes(prev?.status))unlinkSync(statePath);
        }
      }catch{}
      clearMarker();
      result={version:payload.version,destination:paths.installed,backup:moved&&retainBackup?backup:null,restartRequired:!verify,replacement:inPlace?'in-place':'directory',...(sidecarNode.warning?{sidecarNodeWarning:sidecarNode.warning}:{}),...(process.platform==='darwin'?{removedLegacyMacApps:launcherResult?.removedLegacyMacApps||[]}:{})};
    }catch(error){
      if(!disabled)throw error;
      setPlugin(paths,{...previous,enabled:false});await stop(assertPinnedPath(paths,runtime)).catch(()=>{});
      if(moved)checkReplacement(paths,backup,paths.installed);
      if(inPlace&&moved){
        if(installedIdentity(paths,{env})!==originalIdentity)throw Error('安装目录身份已更改');
        synchronize(paths,backup,paths.installed);
      }
      else{
        if(moved)markRecovery('replacing', 'directory');
        if(promoted)removeInstalled(paths,promotedIdentity,{env});
        if(moved){mkdirSync(dirname(paths.installed),{recursive:true});await move(paths,backup,paths.installed);}
      }
      setPlugin(paths,previous);clearMarker();error.rolledBack=true;throw error;
    }finally{
      if(existsSync(assertPinnedPath(paths,stage)))removePinnedTree(paths,stage);
      if(!moved&&existsSync(assertPinnedPath(paths,dirname(backup)))){try{removePinnedTree(paths,dirname(backup));}catch{}}
    }
    if(!retainBackup&&moved)removePinnedTree(paths,dirname(backup));
    else if(retainBackup&&moved)prunePluginBackups(paths,{keep:3,preserveId:id});
    return result;
  });
}

const UUID_BACKUP_DIR_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function prunePluginBackups(paths, { keep = 3, preserveId } = {}) {
  const backupsDir = join(paths.data, 'backups');
  if (!existsSync(backupsDir)) return [];
  let entries;
  try { entries = readdirSync(backupsDir); } catch { return []; }
  const candidates = [];
  for (const name of entries) {
    if (!UUID_BACKUP_DIR_RE.test(name)) continue;
    const entryDir = join(backupsDir, name);
    try {
      assertPinnedPath(paths, entryDir);
      const stat = lstatSync(entryDir);
      if (stat.isSymbolicLink() || !stat.isDirectory()) continue;
      const manifestPath = assertPinnedPath(paths, join(entryDir, 'plugin', 'plugin.json'));
      if (!safeLstat(manifestPath)?.isFile()) continue;
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (manifest?.name !== 'agy-powertools') continue;
      candidates.push({ name, path: entryDir, mtimeMs: stat.mtimeMs });
    } catch {}
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const retained = new Set();
  if (preserveId && candidates.some(c => c.name === preserveId)) {
    retained.add(preserveId);
  }
  for (const item of candidates) {
    if (retained.size >= keep) break;
    retained.add(item.name);
  }
  const removed = [];
  for (const item of candidates) {
    if (retained.has(item.name)) continue;
    try {
      removePinnedTree(paths, item.path);
      removed.push(item.name);
    } catch {}
  }
  return removed;
}

function ownTelemetry(path){
  try{return readFileSync(path,'utf8').split('\n').filter(Boolean).every(line=>{
    const value=JSON.parse(line);return value.pluginId==='agy-powertools'||['PreInvocation','PostInvocation'].includes(value.event)&&Number.isFinite(value.ts)&&typeof value.iso==='string'&&'invocationNum'in value&&'initialNumSteps'in value&&Object.keys(value).every(key=>['event','ts','iso','conversationId','invocationNum','initialNumSteps','modelName'].includes(key));
  });}catch{return false;}
}
function cleanBrain(paths){
  const retained=[];if(!existsSync(paths.brain))return retained;
  for(const id of readdirSync(paths.brain)){
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/.test(id))continue;
    for(const name of ['telemetry.jsonl','powertools-telemetry.jsonl']){
      const path=join(paths.brain,id,'.system_generated','logs',name);try{assertPinnedPath(paths,path);}catch{retained.push(path);continue;}
      if(existsSync(path)){if(ownTelemetry(path))unlinkSync(path);else retained.push(path);}
    }
  }
  return retained;
}

function pruneBestEffort(target){
  const stat=safeLstat(target);if(!stat)return true;
  if(stat.isSymbolicLink())throw Error('清理目录中包含符号链接');
  if(!stat.isDirectory()){try{unlinkSync(target);return true;}catch(error){if(['EPERM','EACCES','EBUSY'].includes(error?.code))return false;throw error;}}
  let allRemoved=true;
  for(const name of readdirSync(target)){if(!pruneBestEffort(join(target,name)))allRemoved=false;}
  try{rmdirSync(target);return allRemoved;}catch(error){if(['EPERM','EACCES','EBUSY','ENOTEMPTY'].includes(error?.code))return false;throw error;}
}
function removeInstalledForUninstall(paths, identity, { env = process.env } = {}){
  assertTree(assertPinnedPath(paths, paths.installed));
  if (installedIdentity(paths, { env }) !== identity) throw Error('安装目录身份已更改');
  if (!identity) return { removed: true, lockedPath: '' };
  try {
    removeTreeEntries(paths.installed, { maxRetries: 12, retryDelay: 120 });
    return { removed: true, lockedPath: '' };
  } catch (error) {
    if (!['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(error?.code)) throw error;
    const cleared = pruneBestEffort(paths.installed);
    return { removed: cleared || !existsSync(paths.installed), lockedPath: existsSync(paths.installed) ? paths.installed : '' };
  }
}
export async function uninstallPlugin({home=homedir(),purge=true,stop=stopRuntimes,env=process.env}={}){
  const paths=maintenancePaths(home);assertOwnedPath(paths.root,paths.installed);
  const runtime=assertPinnedPath(paths,join(paths.data,'runtime'));
  assertPinnedPath(paths,join(paths.data,'launcher-state.json'));
  const result=await withLock(paths,async()=>{
    const identity = installedIdentity(paths, { env });
    const receipt=existsSync(join(paths.installed,'.agy-install.json'))?JSON.parse(readFileSync(join(paths.installed,'.agy-install.json'),'utf8')):{};
    setPlugin(paths,{...previousPlugin(paths),enabled:false});await stop(runtime,{purge});
    // Deregister config and hooks before removing files so a Windows directory lock never leaves the plugin active.
    changeConfig(paths,config=>{delete config.plugins?.['agy-powertools'];for(const key of Object.keys(config.sidecars||{}))if(key==='agy-powertools'||key.startsWith('agy-powertools/'))delete config.sidecars[key];});
    const hooks=join(paths.root,'config','hooks.json');assertPinnedPath(paths,hooks);
    if(existsSync(hooks)){const config=readConfig(hooks);for(const key of Object.keys(config))if(key==='agy-powertools-telemetry'||key.startsWith('agy-powertools/'))delete config[key];atomicJson(hooks,config);}
    const removeRes = removeInstalledForUninstall(paths, identity, { env });
    const lockedPaths = removeRes.lockedPath ? [removeRes.lockedPath] : [];
    const retained=purge?cleanBrain(paths):[];
    if(purge){
      try{removePinnedTree(paths,paths.sidecars);}catch(error){if(['EPERM','EACCES','EBUSY','ENOTEMPTY'].includes(error?.code)&&existsSync(paths.sidecars))lockedPaths.push(paths.sidecars);else throw error;}
      if(receipt.sourceRoot)for(const backup of receipt.legacyBackups||[]){
        const path=join(receipt.sourceRoot,'.backups',backup.name);if(!/^installed-\d{4}-[\dTZ.-]+$/.test(backup.name))continue;
        try{assertOwnedPath(join(receipt.sourceRoot,'.backups'),path);if(sha256(readFileSync(join(path,'plugin.json')))===backup.pluginHash)removeTree(join(receipt.sourceRoot,'.backups'),path);}catch{if(existsSync(path))retained.push(path);}
      }
    }
    return{removed:removeRes.removed,unregistered:true,purged:purge,retained,lockedPaths};
  });
  assertPinnedPath(paths,join(paths.data,'launcher-state.json'));
  try{restoreLaunchers({home:paths.home,dataDir:paths.data});}catch{}
  if(purge){try{removePinnedTree(paths,paths.data);}catch(error){if(['EPERM','EACCES','EBUSY','ENOTEMPTY'].includes(error?.code)&&existsSync(paths.data))result.lockedPaths.push(paths.data);else throw error;}}
  return result;
}
