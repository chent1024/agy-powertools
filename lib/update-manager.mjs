import { readFileSync,mkdirSync,copyFileSync,existsSync,openSync,closeSync,writeFileSync,unlinkSync,lstatSync,realpathSync } from 'node:fs';
import { basename,join,dirname,isAbsolute,relative,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir,tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { checkForUpdates,compareVersions,createUpdateFetcher,isPackageVersion,isSameMajorVersion,normalizeUpdateChannel,projectInfo } from './updates.mjs';
import { UPDATE_TIMEOUT_MS,acquireOperationLock,atomicJson,installationPaths,maintenancePaths,assertOwnedPath,assertPinnedPath,installPlugin,recoverInterruptedInstall,removeTreeEntries,inspectPendingInstallRecovery,isHostManagedSidecar,isMaintenanceLockBusy } from './lifecycle.mjs';
import { decodePackage,sha256 } from './package.mjs';
import { verifyRendererReadiness, waitForRuntime } from './runtime-control.mjs';
import { resolveEffectiveProxyUrl } from './proxy.mjs';
import { cleanGuiEnv } from './launcher.mjs';
import { EXTERNAL_WORKERS_ACTIVE_REASON, isExternalRuntimeBusy } from './external-runtime-busy.mjs';

function readWorkerLogSummary(paths){
  try{
    const logPath=assertPinnedPath(paths,join(paths.data,'update-worker.log'));
    if(!existsSync(logPath))return '';
    const lines=readFileSync(logPath,'utf8').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    const preferred=[...lines].reverse().find(line=>/^(?:Error|TypeError|SyntaxError|ReferenceError|RangeError|ERR_[A-Z0-9_]+):/i.test(line));
    return (preferred||lines.at(-1)||'').slice(0,180);
  }catch{return '';}
}
function isLockedWorkerDead(paths){
  try{
    const lockPath=assertPinnedPath(paths,join(paths.data,'update.lock'));
    if(!existsSync(lockPath))return false;
    const lock=JSON.parse(readFileSync(lockPath,'utf8'));
    if(!Number.isInteger(lock?.pid)||lock.pid<=0||lock.pid===process.pid)return false;
    try{process.kill(lock.pid,0);return false;}catch(e){return e?.code==='ESRCH';}
  }catch{return false;}
}
export const DETACHED_RECOVERY_COOLDOWN_MS = 30_000;
export const DETACHED_RECOVERY_MAX_ATTEMPTS = 3;
const detachedRecoveryAttempts = new Map();
const schedulingRecoveryHomes = new Set();

export function resetDetachedInstallRecoveryAttempts(home) {
  if (home === undefined) {
    detachedRecoveryAttempts.clear();
    return;
  }
  try {
    detachedRecoveryAttempts.delete(maintenancePaths(home).data);
  } catch {}
}

function resolveRecoveryClock(now) {
  return typeof now === 'function' ? now() : Number(now);
}

function checkDetachedRecoveryThrottle(dataKey, markerKey, currentTime, cooldownMs, maxAttempts) {
  const entry = detachedRecoveryAttempts.get(dataKey);
  if (!entry || entry.markerKey !== markerKey) return null;
  if (entry.attempts >= maxAttempts) {
    return { scheduled: false, reason: 'retry-limit', attempts: entry.attempts };
  }
  const elapsed = currentTime - entry.lastAttemptAt;
  if (elapsed >= 0 && elapsed < cooldownMs) {
    return { scheduled: false, reason: 'cooldown', attempts: entry.attempts, retryAfterMs: cooldownMs - elapsed };
  }
  return null;
}

function recordDetachedRecoveryAttempt(dataKey, markerKey, currentTime) {
  const prev = detachedRecoveryAttempts.get(dataKey);
  const attempts = prev && prev.markerKey === markerKey ? prev.attempts + 1 : 1;
  const next = { markerKey, attempts, lastAttemptAt: currentTime };
  detachedRecoveryAttempts.set(dataKey, next);
  return next;
}

export async function updateStatus(home=homedir(),currentVersion='',attemptId,options={}){
  try{
    const paths=maintenancePaths(home),statePath=assertPinnedPath(paths,join(paths.data,'update-state.json'));
    let value;
    try { value=JSON.parse(readFileSync(statePath,'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const recoveredInProcess=await recoverInterruptedInstall(paths);
    if (recoveredInProcess) {
      detachedRecoveryAttempts.delete(paths.data);
      const recovered = {status:'rolled-back',version:value?.version,...(value?.attemptId ? {attemptId:value.attemptId} : {}),error:'已恢复中断的安装',at:Date.now()};
      writeState(paths,recovered);
      return attemptId === undefined || recovered.attemptId === attemptId ? recovered : {status:'idle'};
    }
    let recoveryScheduled=false;
    if (!recoveredInProcess && isHostManagedSidecar(paths)) {
      const pending=inspectPendingInstallRecovery(paths);
      if (!pending.exists || (pending.valid && pending.recoverable && !pending.needsRollback)) {
        detachedRecoveryAttempts.delete(paths.data);
      } else if (pending.needsRollback && !isMaintenanceLockBusy(paths)) {
        try {
          const result=await scheduleDetachedInstallRecovery(home,options);
          if (result?.scheduled) {
            recoveryScheduled=true;
            if (typeof options?.onRecoveryScheduled === 'function') {
              try { options.onRecoveryScheduled(result); } catch {}
            }
          }
        } catch {}
      }
    }
    if (!value || (attemptId !== undefined && value.attemptId !== attemptId)) return {status:'idle'};
    if(['preparing','downloading','verifying','installing'].includes(value.status)){
      const scope = value.attemptId ? {attemptId:value.attemptId} : {};
      if(Date.now()-value.at>UPDATE_TIMEOUT_MS)return{status:'failed',version:value.version,...scope,error:'更新超时'};
      if(Date.now()-value.at>5000&&!recoveryScheduled&&isLockedWorkerDead(paths)){
        const summary=readWorkerLogSummary(paths);
        return{status:'failed',version:value.version,...scope,error:summary?`更新进程异常退出: ${summary}`:'更新进程异常退出',at:value.at};
      }
    }
    if (attemptId !== undefined) return value;
    const versionCmp = currentVersion && value.version ? compareVersions(currentVersion, value.version) : null;
    const reachedTarget = versionCmp !== null && versionCmp >= 0;
    if(value.status==='completed'&&reachedTarget){
      try{unlinkSync(assertPinnedPath(paths,statePath));}catch{}
      return{status:'idle'};
    }
    if(['failed','rolled-back'].includes(value.status)&&(reachedTarget||Date.now()-value.at>600000)){
      try{unlinkSync(assertPinnedPath(paths,statePath));}catch{}
      return{status:'idle'};
    }
    if(value.status==='skipped'){
      const maxAgeMs=value.reason===EXTERNAL_WORKERS_ACTIVE_REASON?COMPAT_ATTEMPT_TTL_MS:600000;
      if(reachedTarget||Date.now()-value.at>maxAgeMs){
        try{unlinkSync(assertPinnedPath(paths,statePath));}catch{}
      }
      return{status:'idle'};
    }
    return value;
  }catch{return{status:'idle'};}
}
function writeState(paths,value){atomicJson(assertPinnedPath(paths,join(paths.data,'update-state.json')),{...value,at:Date.now()});}
function readUpdateStateBestEffort(paths){try{const statePath=assertPinnedPath(paths,join(paths.data,'update-state.json'));if(!existsSync(statePath))return null;const value=JSON.parse(readFileSync(statePath,'utf8'));return value&&typeof value==='object'?value:null;}catch{return null;}}
export function updateState(home,value){writeState(maintenancePaths(home),value);}
function updateLock(paths){return assertPinnedPath(paths,join(paths.data,'update.lock'));}
function unlock(paths,nonce){if(!nonce||!paths)return;try{const path=assertPinnedPath(paths,join(paths.data,'update.lock'));if(JSON.parse(readFileSync(path,'utf8')).nonce===nonce)unlinkSync(path);}catch{}}
const activeUpdateJobs = new Set();
const readyPath = planPath => join(dirname(planPath), 'worker-ready.json');
const grantPath = planPath => join(dirname(planPath), 'worker-grant.json');
const HANDSHAKE_TIMEOUT_MS = 15000;
const MINIMUM_UPDATE_NODE = [22, 13];
const safeWindowsCmdPath = value => typeof value === 'string' && value.length > 0 && !/[%"\r\n\x00-\x1f\x7f]/.test(value);

export function isSupportedUpdateNodeVersion(version = process.versions.node) {
  const match = String(version || '').trim().match(/^v?(\d+)\.(\d+)/);
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > MINIMUM_UPDATE_NODE[0] || (major === MINIMUM_UPDATE_NODE[0] && minor >= MINIMUM_UPDATE_NODE[1]);
}

function scrubUpdateBootstrapEnv(baseEnv) {
  const env = { ...(baseEnv || {}) };
  for (const key of Object.keys(env)) {
    const upper = key.toUpperCase();
    if (upper === 'AGY_UPDATE_FROM_CMD' || upper === 'AGY_UPDATE_DETACH_SELF') {
      delete env[key];
    }
  }
  return env;
}

async function waitForWorkerFile(path, nonce, timeoutMs, accept, signal) {
  const deadline = Date.now() + timeoutMs;
  do {
    try {
      const value = JSON.parse(readFileSync(path, 'utf8'));
      if (value?.nonce === nonce && accept(value)) return value;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await delay(50, undefined, { signal });
  } while (Date.now() < deadline);
  throw Error('更新进程启动确认超时');
}

export async function launchWindowsUpdateWorker(script, planPath, home, {
  spawnProcess = spawn, execPath = process.execPath, env = process.env, timeoutMs = HANDSHAKE_TIMEOUT_MS,
  useExplorerCmd = true
} = {}) {
  const paths = maintenancePaths(home);
  const { lockNonce } = JSON.parse(readFileSync(planPath, 'utf8'));
  try {
    mkdirSync(paths.data, { recursive: true });
    writeFileSync(assertPinnedPath(paths, join(paths.data, 'update-worker.log')), '', { mode: 0o600 });
  } catch {}
  const cmdPath = join(dirname(script), 'run-update-worker.cmd');
  const cleanEnv = cleanGuiEnv(env);
  const workerEnv = {
    ...cleanEnv,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_USE_ENV_PROXY: '0',
    AGY_UPDATE_DETACH_SELF: '1'
  };
  delete workerEnv.NODE_OPTIONS;

  // Prefer static .cmd handoff through explorer.exe (same zero-PowerShell / zero-COM
  // mechanism as relaunch-antigravity.cmd) so the update worker escapes the sidecar Job Object
  // without triggering AV heuristics, falling back to a double-forked Node worker if needed.
  const choices = [];
  if (useExplorerCmd !== false && safeWindowsCmdPath(cmdPath) && existsSync(cmdPath)) {
    const explorerExe = env.SystemRoot ? join(env.SystemRoot, 'explorer.exe') : 'explorer.exe';
    choices.push({ method: 'explorer-cmd', command: explorerExe, args: [cmdPath], env: cleanEnv });
  }
  choices.push({ method: 'node-worker', command: execPath, args: [script, planPath], env: workerEnv });

  let lastError = null;
  const deadline = Date.now() + timeoutMs;
  for (let i = 0; i < choices.length; i++) {
    const remaining = Math.max(50, deadline - Date.now());
    const sliceMs = i < choices.length - 1 ? Math.min(remaining, Math.max(120, Math.floor(timeoutMs * 0.55))) : remaining;
    const choice = choices[i];
    let failed;
    const launchFailure = new Promise((_, reject) => { failed = reject; });
    try {
      const child = spawnProcess(choice.command, choice.args, {
        cwd: tmpdir(), env: choice.env, windowsHide: true, detached: true, stdio: 'ignore'
      });
      child?.once?.('error', err => failed(err));
      child?.unref?.();
    } catch (err) {
      lastError = err;
      continue;
    }
    const controller = new AbortController();
    try {
      const ready = await Promise.race([
        launchFailure,
        waitForWorkerFile(readyPath(planPath), lockNonce, sliceMs, value => Number.isInteger(value.pid) && value.pid > 0, controller.signal)
      ]);
      return ready.pid;
    } catch (err) {
      lastError = err;
    } finally {
      controller.abort();
    }
  }
  if (!lastError || lastError.message === '更新进程启动确认超时') {
    const summary = readWorkerLogSummary(paths);
    throw Error(summary
      ? `更新进程启动确认超时: ${summary}`
      : '更新进程启动确认超时（可能被安全软件拦截，请检查杀毒软件拦截记录或使用 install.ps1 覆盖更新）');
  }
  throw lastError;
}

function samePhysicalDir(a, b) {
  if (!relative(a, b)) return true;
  if (process.platform !== 'win32') return false;
  try {
    const statA = lstatSync(a, { bigint: true });
    const statB = lstatSync(b, { bigint: true });
    if (!statA.isDirectory() || !statB.isDirectory()) return false;
    return statA.dev === statB.dev && statA.ino === statB.ino && !relative(realpathSync.native(a), realpathSync.native(b));
  } catch {
    return false;
  }
}

export async function awaitUpdateWorkerGrant(plan, planPath, { timeoutMs = HANDSHAKE_TIMEOUT_MS * 2 } = {}) {
  const paths = maintenancePaths(plan.home);
  const job = ownedJob(paths, plan.job);
  if (!samePhysicalDir(plan.expectedRoot, paths.root) || (plan.expectedAppRoot && !samePhysicalDir(plan.expectedAppRoot, paths.appRoot)) || !samePhysicalDir(job, dirname(planPath))) throw Error('更新任务无效');
  const pinnedPlanPath = join(job, basename(planPath));
  const lock = updateLock(paths);
  const readLock = () => JSON.parse(readFileSync(lock, 'utf8'));
  if (!plan.lockNonce || readLock().nonce !== plan.lockNonce) throw Error('更新任务已失效');
  atomicJson(assertPinnedPath(paths, readyPath(pinnedPlanPath)), { nonce: plan.lockNonce, pid: process.pid });
  await waitForWorkerFile(assertPinnedPath(paths, grantPath(pinnedPlanPath)), plan.lockNonce, timeoutMs, value => value.pid === process.pid);
  const owner = readLock();
  if (owner.nonce !== plan.lockNonce || owner.pid !== process.pid) throw Error('更新任务已失效');
}

export async function recoverUpdateJob(plan, planPath) {
  const paths = maintenancePaths(plan.home);
  const job = ownedJob(paths, plan.job);
  if (!samePhysicalDir(plan.expectedRoot, paths.root) || (plan.expectedAppRoot && !samePhysicalDir(plan.expectedAppRoot, paths.appRoot)) || !samePhysicalDir(job, dirname(planPath))) throw Error('更新任务无效');
  const lockPath = updateLock(paths);
  if (!existsSync(lockPath)) return;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (lock.nonce !== plan.lockNonce || !isLockedWorkerDead(paths)) return;
  const isInstallRecovery = plan?.kind === 'recover-install';
  if (isInstallRecovery) {
    try {
      const previousState = readUpdateStateBestEffort(paths);
      const recovered = await recoverInterruptedInstall(paths);
      if (existsSync(assertPinnedPath(paths, join(paths.data, 'install-recovery.json')))) return;
      if (recovered || !['completed', 'rolled-back', 'failed'].includes((await updateStatus(paths.home)).status)) {
        const version = plan.version || previousState?.version;
        const attemptId = plan.attemptId || previousState?.attemptId;
        writeState(paths, {
          status: recovered ? 'rolled-back' : 'failed',
          ...(version ? { version } : {}),
          ...(attemptId ? { attemptId } : {}),
          error: recovered ? '已恢复中断的安装' : '更新进程异常退出'
        });
      }
    } finally {
      unlock(paths, plan.lockNonce);
      removeTreeEntries(assertPinnedPath(paths, job));
    }
    return;
  }
  const recovered = await recoverInterruptedInstall(paths);
  if (existsSync(assertPinnedPath(paths, join(paths.data, 'install-recovery.json')))) return;
  try {
    if (recovered || !['completed', 'rolled-back', 'failed'].includes((await updateStatus(paths.home)).status)) {
      writeState(paths, { status: recovered ? 'rolled-back' : 'failed', version: plan.version, attemptId: plan.attemptId, error: '更新进程异常退出' });
    }
  } finally {
    unlock(paths, plan.lockNonce);
  }
  removeTreeEntries(assertPinnedPath(paths, job));
}

export async function runRecoveryJob(plan, { env = process.env } = {}) {
  if (plan?.format !== 1 || plan?.kind !== 'recover-install' || typeof plan.home !== 'string' || !isAbsolute(plan.home) || !plan.job) {
    throw Error('恢复任务无效');
  }
  const paths = maintenancePaths(plan.home);
  if ((plan.expectedRoot && !samePhysicalDir(plan.expectedRoot, paths.root)) ||
      (plan.expectedAppRoot && !samePhysicalDir(plan.expectedAppRoot, paths.appRoot))) {
    throw Error('.gemini 目录已更改，请重新检查更新');
  }
  const safeJob = ownedJob(paths, plan.job);
  if (plan.lockNonce && activeUpdateJobs.has(plan.lockNonce)) throw Error('更新正在进行');
  if (plan.lockNonce) activeUpdateJobs.add(plan.lockNonce);
  try {
    const previousState = readUpdateStateBestEffort(paths);
    const recovered = await recoverInterruptedInstall(paths, { env });
    if (recovered) {
      const version = previousState?.version || plan.version;
      const attemptId = previousState?.attemptId || plan.attemptId;
      writeState(paths, {
        status: 'rolled-back',
        ...(version ? { version } : {}),
        ...(attemptId ? { attemptId } : {}),
        error: '已恢复中断的安装'
      });
    }
    return recovered;
  } finally {
    if (plan.lockNonce) activeUpdateJobs.delete(plan.lockNonce);
    unlock(paths, plan.lockNonce);
    if (existsSync(safeJob)) removeTreeEntries(safeJob);
  }
}

async function superviseUpdateWorker(scriptPath, planPath, {
  env = process.env,
  execPath = process.execPath,
  spawnProcess = spawn,
  recoverJob = recoverUpdateJob
} = {}) {
  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  const workerEnv = scrubUpdateBootstrapEnv(env);
  let logFd = null;
  try {
    const paths = maintenancePaths(plan.home);
    mkdirSync(paths.data, { recursive: true });
    const logPath = assertPinnedPath(paths, join(paths.data, 'update-worker.log'));
    logFd = openSync(logPath, 'a', 0o600);
  } catch {}
  const closeLog = () => {
    if (logFd !== null) {
      try { closeSync(logFd); } catch {}
      logFd = null;
    }
  };
  let exitCode = 1;
  try {
    exitCode = await new Promise(resolveCode => {
      let settled = false;
      const finish = code => {
        if (settled) return;
        settled = true;
        closeLog();
        resolveCode(Number.isInteger(code) ? code : 1);
      };
      let child;
      try {
        child = spawnProcess(execPath, [scriptPath, planPath], {
          cwd: tmpdir(),
          windowsHide: true,
          stdio: ['ignore', 'ignore', logFd ?? 'ignore'],
          env: workerEnv
        });
      } catch {
        finish(1);
        return;
      }
      child?.once?.('spawn', closeLog);
      child?.once?.('error', () => finish(1));
      child?.once?.('exit', code => finish(code ?? 1));
    });
  } finally {
    closeLog();
  }
  if (existsSync(planPath)) {
    try { await recoverJob(plan, planPath); } catch {}
  }
  return exitCode;
}

export async function runUpdateWorkerCli(scriptPath, {
  planPath = process.argv[2],
  mode = process.argv[3],
  platform = process.platform,
  nodeVersion = process.versions.node,
  env = process.env,
  execPath = process.execPath,
  spawnProcess = spawn,
  awaitGrant = awaitUpdateWorkerGrant,
  runJob = runUpdateJob,
  runRecovery = runRecoveryJob,
  recoverJob = recoverUpdateJob,
  supervise = superviseUpdateWorker,
  exitProcess = process.exit
} = {}) {
  if (!isSupportedUpdateNodeVersion(nodeVersion)) {
    return 72;
  }
  const shouldDetach = platform === 'win32' && !mode && Boolean(planPath) &&
    (env?.AGY_UPDATE_FROM_CMD === '1' || env?.AGY_UPDATE_DETACH_SELF === '1');
  if (shouldDetach) {
    const childEnv = scrubUpdateBootstrapEnv(env);
    let child;
    try {
      // Detach into a hidden background supervisor so cmd's console closes immediately
      // and Antigravity 2.38+ taskkill /T /F cannot kill the worker mid-update.
      child = spawnProcess(execPath, [scriptPath, planPath, '--supervise'], {
        cwd: tmpdir(),
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: childEnv
      });
    } catch {}
    child?.once?.('error', () => {});
    if (child?.pid > 0) {
      child.unref?.();
      exitProcess(0);
      return 0;
    }
    try {
      return await supervise(scriptPath, planPath, { env: childEnv, execPath, spawnProcess, recoverJob });
    } catch (error) {
      console.error(error?.stack || error?.message || String(error));
      return 1;
    }
  }
  try {
    if (mode === '--supervise') {
      return await supervise(scriptPath, planPath, { env, execPath, spawnProcess, recoverJob });
    }
    const plan = JSON.parse(readFileSync(planPath, 'utf8'));
    if (mode === '--recover') {
      await recoverJob(plan, planPath);
    } else {
      if (platform === 'win32') await awaitGrant(plan, planPath);
      if (plan?.kind === 'recover-install') await runRecovery(plan, { env });
      else await runJob(plan);
    }
    return 0;
  } catch (error) {
    console.error(error?.stack || error?.message || String(error));
    return 1;
  }
}

function launchWorker(script,plan,home=homedir()){
  if (process.platform === 'win32') return launchWindowsUpdateWorker(script, plan, home);
  return new Promise((resolve,reject)=>{
    // The worker reads OS candidates itself. Only forward explicitly configured proxies.
    // Disable Node's env proxy handling at startup because it does not accept SOCKS URLs.
    const env={...process.env,ELECTRON_RUN_AS_NODE:'1',NODE_USE_ENV_PROXY:'0'};delete env.NODE_OPTIONS;
    const proxyUrl=resolveEffectiveProxyUrl({home,env});
    if(proxyUrl&&!env.HTTPS_PROXY&&!env.https_proxy){env.HTTPS_PROXY=proxyUrl;env.HTTP_PROXY=proxyUrl;}
    let logFd=null;
    try{
      const paths=maintenancePaths(home);
      mkdirSync(paths.data,{recursive:true});
      const logPath=assertPinnedPath(paths,join(paths.data,'update-worker.log'));
      logFd=openSync(logPath,'w',0o600);
    }catch{}
    const closeLog=()=>{if(logFd!==null){try{closeSync(logFd);}catch{}logFd=null;}};
    const child=spawn(process.execPath,[script,plan],{cwd:tmpdir(),env,windowsHide:true,detached:true,stdio:['ignore','ignore',logFd??'ignore']});
    child.once('error',err=>{closeLog();reject(err);});
    child.once('spawn',()=>{closeLog();child.unref();resolve(child.pid);});
  });
}
let preparing=false;
function ownedJob(paths,job){
  const jobs=assertPinnedPath(paths,join(paths.data,'jobs'));
  let target=resolve(job);
  const logicalData=installationPaths(paths.home).data;
  const relFromLogical=relative(logicalData,target);
  if(relFromLogical&&!relFromLogical.startsWith('..')&&!isAbsolute(relFromLogical)){
    target=join(paths.data,relFromLogical);
  }
  return assertOwnedPath(jobs,target);
}
export const WORKER_BOOTSTRAP_FILES = [
  'package.json',
  'project.json',
  'scripts/update-worker.mjs',
  'scripts/run-update-worker.cmd',
  ...['atomic-fs','package','lifecycle','settings','custom-css-themes','companion-mods','native-motion','prompt-enhance-hotkey','pricing','launcher','relaunch-worker','wsl','proxy','proxy-detect','runtime-control','paths','updates','update-manager','external-runtime-busy','zh-tw','safety-monitor','locales/index','locales/safety-monitor','locales/model-routing','locales/webdav','locales/wave3','locales/wave4','locales/fr','locales/ja','locales/ko','locales/de','locales/es','locales/ru','locales/vi','locales/pt-BR','locales/tr','locales/th'].map(name=>'lib/'+name+'.mjs')
];
export function stageWorkerBootstrap(root, job) {
  for (const file of WORKER_BOOTSTRAP_FILES) {
    const dest = join(job, 'bootstrap', file);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(root, file), dest);
  }
}
function bootstrapRoot(){return dirname(dirname(fileURLToPath(import.meta.url)));}
export async function startUpdate({currentVersion,expectedVersion,channel,home=homedir(),project=projectInfo(),fetcher,launch=launchWorker,attemptId,canStart,automatic=false,checkExternalRuntimeBusy=isExternalRuntimeBusy}={}){
  const isAutomatic = automatic === true;
  const state=await updateStatus(home,currentVersion);
  const active = preparing || ['preparing','downloading','verifying','installing'].includes(state.status) && Date.now()-state.at<UPDATE_TIMEOUT_MS;
  if (canStart && (active || !canStart() || (state.status === 'completed' && state.version === expectedVersion))) return { status: 'skipped' };
  const paths=maintenancePaths(home);
  if (isAutomatic && !active && checkExternalRuntimeBusy(paths.data)) return { status: 'skipped', reason: EXTERNAL_WORKERS_ACTIVE_REASON };
  if(active)throw Error('更新正在进行');
  preparing=true;let job,lockNonce,handedOff=false;
  try{
    const lockPath=updateLock(paths);
    mkdirSync(paths.data,{recursive:true});
    const owner=acquireOperationLock(paths,lockPath,'更新正在进行',activeUpdateJobs);
    lockNonce=owner.nonce;
    const release=await checkForUpdates({currentVersion,channel,project,home,fetcher});
    if (canStart && !canStart()) return { status: 'skipped' };
    if (isAutomatic && checkExternalRuntimeBusy(paths.data)) return { status: 'skipped', reason: EXTERNAL_WORKERS_ACTIVE_REASON };
    if(release.status==='rate-limited'){
      const err=new Error('检查次数过多，请稍后重试');
      err.code='RATE_LIMITED';
      throw err;
    }
    if(release.status==='available'&&expectedVersion&&release.version!==expectedVersion){
      const err=new Error('版本信息已变化，请重新检查');
      err.code='VERSION_CHANGED';
      err.latestRelease=release;
      throw err;
    }
    if(release.status==='current'&&expectedVersion){
      const err=new Error('当前已是最新版本');
      err.code='VERSION_CHANGED';
      err.latestRelease=release;
      throw err;
    }
    if(release.status!=='available'||release.version!==expectedVersion)throw Error('版本信息已变化，请重新检查');
    if(!release.canInstall)throw Error('此版本未提供可校验的安装包');
    job=ownedJob(paths,join(paths.data,'jobs',randomUUID()));
    stageWorkerBootstrap(bootstrapRoot(),job);
    const plan={format:1,home:paths.home,expectedRoot:paths.root,expectedAppRoot:paths.appRoot,version:release.version,asset:release.asset,job,lockNonce,attemptId,...(isAutomatic ? { automatic: true } : {})};atomicJson(join(job,'plan.json'),plan);
    const planPath = join(job, 'plan.json');
    writeState(paths,{status:'preparing',version:release.version,attemptId});
    const pid=await launch(join(job,'bootstrap','scripts','update-worker.mjs'),planPath,home);
    const lock=updateLock(paths);
    if(existsSync(lock)&&JSON.parse(readFileSync(lock,'utf8')).nonce===lockNonce) {
      if (process.platform === 'win32') {
        const ready = JSON.parse(readFileSync(assertPinnedPath(paths, readyPath(planPath)), 'utf8'));
        if (ready.nonce !== lockNonce || ready.pid !== pid) throw Error('更新进程启动确认无效');
        const blockedByCanStart = Boolean(canStart && !canStart());
        const blockedByWorkers = Boolean(!blockedByCanStart && isAutomatic && checkExternalRuntimeBusy(paths.data));
        if (blockedByCanStart || blockedByWorkers) {
          const reason = blockedByWorkers ? EXTERNAL_WORKERS_ACTIVE_REASON : undefined;
          writeState(paths, { status: 'skipped', version: release.version, attemptId, ...(reason ? { reason } : {}) });
          removeTreeEntries(ownedJob(paths, job));
          return reason ? { status: 'skipped', reason } : { status: 'skipped' };
        }
      }
      atomicJson(lock,{...owner,pid});
      if (process.platform === 'win32') atomicJson(assertPinnedPath(paths, grantPath(planPath)), { pid, nonce: lockNonce });
    } else if (process.platform === 'win32') throw Error('更新任务已失效');
    handedOff = true;
    return{status:'preparing',version:release.version,...(attemptId ? { attemptId } : {})};
  }catch(error){
    if(job){
      try{const safeJob=ownedJob(paths,job);if(existsSync(safeJob))removeTreeEntries(safeJob);}catch{}
      try{writeState(paths,{status:'failed',...(attemptId ? { version: expectedVersion, attemptId } : {}),error:String(error?.message||'').slice(0,240)});}catch{}
    }
    if (!job && canStart && !canStart()) return { status: 'skipped' };
    throw error;
  }
  finally{
    if (!handedOff) unlock(paths,lockNonce);
    preparing=false;
  }
}

export async function scheduleDetachedInstallRecovery(home = homedir(), {
  launch = launchWorker,
  platform = process.platform,
  now = Date.now,
  cooldownMs = DETACHED_RECOVERY_COOLDOWN_MS,
  maxAttempts = DETACHED_RECOVERY_MAX_ATTEMPTS
} = {}) {
  const paths = maintenancePaths(home);
  if (schedulingRecoveryHomes.has(paths.data)) return { scheduled: false, reason: 'busy' };
  const pending = inspectPendingInstallRecovery(paths);
  if (!pending.exists) {
    detachedRecoveryAttempts.delete(paths.data);
    return { scheduled: false, reason: 'none' };
  }
  if (!pending.valid || !pending.recoverable) {
    return { scheduled: false, reason: pending.reason || 'unrecoverable' };
  }
  if (!pending.needsRollback) {
    detachedRecoveryAttempts.delete(paths.data);
    return { scheduled: false, reason: 'none' };
  }
  const currentTime = resolveRecoveryClock(now);
  const throttled = checkDetachedRecoveryThrottle(paths.data, pending.markerKey, currentTime, cooldownMs, maxAttempts);
  if (throttled) return throttled;
  if (isMaintenanceLockBusy(paths)) return { scheduled: false, reason: 'busy' };
  schedulingRecoveryHomes.add(paths.data);
  let job, lockNonce, handedOff = false;
  try {
    const lockPath = updateLock(paths);
    mkdirSync(paths.data, { recursive: true });
    let owner;
    try {
      owner = acquireOperationLock(paths, lockPath, '更新正在进行', activeUpdateJobs);
    } catch (error) {
      if (error.message === '更新正在进行') return { scheduled: false, reason: 'busy' };
      throw error;
    }
    lockNonce = owner.nonce;
    const stillPending = inspectPendingInstallRecovery(paths);
    if (!stillPending.exists) {
      detachedRecoveryAttempts.delete(paths.data);
      return { scheduled: false, reason: 'none' };
    }
    if (!stillPending.valid || !stillPending.recoverable) {
      return { scheduled: false, reason: stillPending.reason || 'unrecoverable' };
    }
    if (!stillPending.needsRollback) {
      detachedRecoveryAttempts.delete(paths.data);
      return { scheduled: false, reason: 'none' };
    }
    const stillThrottled = checkDetachedRecoveryThrottle(paths.data, stillPending.markerKey, currentTime, cooldownMs, maxAttempts);
    if (stillThrottled) return stillThrottled;
    if (isMaintenanceLockBusy(paths)) return { scheduled: false, reason: 'busy' };
    const attempt = recordDetachedRecoveryAttempt(paths.data, stillPending.markerKey, currentTime);
    job = ownedJob(paths, join(paths.data, 'jobs', randomUUID()));
    stageWorkerBootstrap(bootstrapRoot(), job);
    const previousState = readUpdateStateBestEffort(paths);
    const plan = {
      format: 1,
      kind: 'recover-install',
      home: paths.home,
      expectedRoot: paths.root,
      expectedAppRoot: paths.appRoot,
      job,
      lockNonce,
      ...(previousState?.version ? { version: previousState.version } : {}),
      ...(previousState?.attemptId ? { attemptId: previousState.attemptId } : {})
    };
    const planPath = join(job, 'plan.json');
    atomicJson(planPath, plan);
    const pid = await launch(join(job, 'bootstrap', 'scripts', 'update-worker.mjs'), planPath, home);
    const lock = updateLock(paths);
    if (existsSync(lock) && JSON.parse(readFileSync(lock, 'utf8')).nonce === lockNonce) {
      if (platform === 'win32') {
        const ready = JSON.parse(readFileSync(assertPinnedPath(paths, readyPath(planPath)), 'utf8'));
        if (ready.nonce !== lockNonce || ready.pid !== pid) throw Error('更新进程启动确认无效');
      }
      atomicJson(lock, { ...owner, pid });
      if (platform === 'win32') atomicJson(assertPinnedPath(paths, grantPath(planPath)), { pid, nonce: lockNonce });
    } else if (platform === 'win32') throw Error('更新任务已失效');
    handedOff = true;
    return { scheduled: true, pid, attempt: attempt.attempts };
  } catch (error) {
    if (job) {
      try {
        const safeJob = ownedJob(paths, job);
        if (existsSync(safeJob)) removeTreeEntries(safeJob);
      } catch {}
    }
    throw error;
  } finally {
    if (!handedOff) unlock(paths, lockNonce);
    schedulingRecoveryHomes.delete(paths.data);
  }
}

async function download(url,fetcher,maxSize){
  const value=new URL(url);if(value.protocol!=='https:'||value.hostname!=='github.com'||value.username||value.password)throw Error('更新下载地址无效');
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetcher(url,{signal:AbortSignal.timeout(90000),timeoutMs:90000,redirect:'follow'});if(!response.ok)throw Error(`下载安装包失败 (HTTP ${response.status})`);
      if(response.url){const final=new URL(response.url);if(final.protocol!=='https:'||final.hostname!=='github.com'&&!final.hostname.endsWith('.githubusercontent.com'))throw Error('更新下载跳转地址无效');}
      const chunks=[];let size=0;
      for await(const chunk of response.body){size+=chunk.length;if(size>maxSize)throw Error('安装包超过大小限制');chunks.push(Buffer.from(chunk));}
      return Buffer.concat(chunks);
    }catch(error){
      lastError=error;
      if(attempt===0&&!/地址无效|超过大小限制|HTTP 4\d\d/.test(error?.message||'')){await new Promise(r=>setTimeout(r,800));continue;}
      throw error;
    }
  }
  throw lastError;
}
function verifyInstalledRuntime({paths,version}){
  const verifyRenderer=process.platform==='win32'?()=>verifyRendererReadiness(paths,version):undefined;
  return waitForRuntime(join(paths.data,'runtime'),version,{verifyRenderer});
}

export async function runUpdateJob(plan,{fetcher,verify=verifyInstalledRuntime,checkExternalRuntimeBusy=isExternalRuntimeBusy,env=process.env}={}){
  const {home,expectedRoot,expectedAppRoot,version,asset,job,attemptId}=plan||{};
  const isAutomatic = plan?.automatic === true;
  if(plan?.format!==1||typeof home!=='string'||!isAbsolute(home)||!isPackageVersion(version)||!asset?.name||!job)throw Error('更新任务无效');
  const paths=maintenancePaths(home);
  if((expectedRoot&&!samePhysicalDir(expectedRoot,paths.root))||(expectedAppRoot&&!samePhysicalDir(expectedAppRoot,paths.appRoot)))throw Error('.gemini 目录已更改，请重新检查更新');
  ownedJob(paths,job);
  if (plan.lockNonce && activeUpdateJobs.has(plan.lockNonce)) throw Error('更新正在进行');
  if (plan.lockNonce) activeUpdateJobs.add(plan.lockNonce);
  const setState = (status, details) => writeState(paths, { status, version, attemptId, ...details });
  try{
    const doFetch=fetcher||createUpdateFetcher({home});
    setState('downloading');
    let expected=asset.sha256;
    if(!expected&&asset.checksumUrl){const content=(await download(asset.checksumUrl,doFetch,4096)).toString('utf8').trim();const match=content.match(/^([a-f0-9]{64})\s+\*?([^\r\n]+)$/i);if(match?.[2]!==asset.name)throw Error('校验文件无效');expected=match[1].toLowerCase();}
    if(!/^[a-f0-9]{64}$/.test(expected||''))throw Error('安装包缺少校验信息');
    const bytes=await download(asset.url,doFetch,16*1024*1024);setState('verifying');
    if(sha256(bytes)!==expected)throw Error('安装包校验失败');const bundle=decodePackage(bytes,version,{crossVersion:true});
    if(isAutomatic && checkExternalRuntimeBusy(paths.data)){
      setState('skipped',{reason:EXTERNAL_WORKERS_ACTIVE_REASON});
      return {status:'skipped',reason:EXTERNAL_WORKERS_ACTIVE_REASON,version,...(attemptId?{attemptId}:{})};
    }
    setState('installing');
    const beforeReplace = isAutomatic ? () => {
      if (checkExternalRuntimeBusy(paths.data)) {
        const err = new Error('后台外部子代理仍在运行，已延后自动更新');
        err.code = 'UPDATE_DEFERRED';
        err.reason = EXTERNAL_WORKERS_ACTIVE_REASON;
        throw err;
      }
    } : undefined;
    const result=await installPlugin({home,expectedRoot:paths.root,bundle,crossVersion:true,verify,beforeReplace,recoverOnInterrupt:true,env});
    setState('completed');return result;
  }catch(error){
    if(error?.code==='UPDATE_DEFERRED'){
      const reason=error.reason||EXTERNAL_WORKERS_ACTIVE_REASON;
      try{setState('skipped',{reason});}catch{}
      return {status:'skipped',reason,version,...(attemptId?{attemptId}:{})};
    }
    try{setState(error.rolledBack?'rolled-back':'failed',{error:String(error?.message||'').slice(0,240)});}catch{}
    throw error;
  }
  finally{
    if (plan.lockNonce) activeUpdateJobs.delete(plan.lockNonce);
    if (!existsSync(assertPinnedPath(paths, join(paths.data, 'install-recovery.json')))) {
      unlock(paths,plan.lockNonce);
      const safeJob=ownedJob(paths,job);
      if(existsSync(safeJob))removeTreeEntries(safeJob);
    }
  }
}

const COMPAT_RECOVERY_RETRY_MS = 30 * 60 * 1000;
const COMPAT_RECOVERY_RATE_LIMIT_MS = 60 * 60 * 1000;
const COMPAT_RECOVERY_ERROR_BACKOFF_MS = 5 * 60 * 1000;
const COMPAT_RECOVERY_DEFERRED_RETRY_MS = 30 * 1000;
const COMPAT_ATTEMPT_TTL_MS = 24 * 60 * 60 * 1000;

function recoveryAttemptPath(home) {
  const paths = maintenancePaths(home);
  return assertPinnedPath(paths, join(paths.data, 'compat-recovery.json'));
}

function readRecoveryAttempts(home) {
  try {
    const records = JSON.parse(readFileSync(recoveryAttemptPath(home), 'utf8'));
    return new Map(records.filter(r => r && r.channel === normalizeUpdateChannel(r.channel)
      && isPackageVersion(r.version) && Number.isFinite(r.at)).map(r => [r.channel, {
      channel: r.channel,
      version: r.version,
      at: r.at,
      ...(typeof r.attemptId === 'string' && r.attemptId ? { attemptId: r.attemptId } : {})
    }]));
  } catch {
    return new Map();
  }
}

function isDeferredExternalAttempt(st, record) {
  return Boolean(
    st?.status === 'skipped'
    && st.reason === EXTERNAL_WORKERS_ACTIVE_REASON
    && record
    && st.version === record.version
    && (!record.attemptId || !st.attemptId || st.attemptId === record.attemptId)
  );
}

export function createCompatibilityRecoveryCoordinator({
  currentVersion,
  home = homedir(),
  settings,
  updateChecks,
  remoteSsh = false,
  now = () => Date.now(),
  getUpdateStatus = updateStatus,
  installUpdate = startUpdate,
  onStatus = () => {},
  retryIntervalMs = COMPAT_RECOVERY_RETRY_MS,
  rateLimitBackoffMs = COMPAT_RECOVERY_RATE_LIMIT_MS,
  errorBackoffMs = COMPAT_RECOVERY_ERROR_BACKOFF_MS,
  deferredRetryMs = COMPAT_RECOVERY_DEFERRED_RETRY_MS
} = {}) {
  let disposed = false;
  let inFlight = false;
  let incompatible = false;
  let recoveryEpoch = 0;
  let lastChannel = '';
  let lastClientVersion = '';
  let nextCheckAt = 0;
  let lastNotifiedAvailableKey = '';
  let installBackoffUntil = 0;
  const attempts = readRecoveryAttempts(home);
  const alreadyAttempted = (channel, version) => {
    const record = attempts.get(channel);
    return record?.version === version && now() - record.at < COMPAT_ATTEMPT_TTL_MS;
  };
  const saveAttempts = () => {
    try {
      const path = recoveryAttemptPath(home);
      if (attempts.size) atomicJson(path, [...attempts.values()]);
      else if (existsSync(path)) unlinkSync(path);
    } catch (err) {
      onStatus(`[update] 无法保存兼容性恢复记录: ${err.message}`);
      return false;
    }
    return true;
  };
  const notifyAvailable = (channel, version) => {
    const key = `${channel}:${version}`;
    if (key === lastNotifiedAvailableKey) return;
    lastNotifiedAvailableKey = key;
    onStatus(`[update] 发现新版本 v${version}，尚未确认能否解决兼容问题。可从 Powertools 项目发布页下载并运行安装程序，更新后重启 Antigravity。`);
  };

  const effectiveRetryMs = result => (result?.status === 'available' && !result.canInstall
    ? Math.min(retryIntervalMs, 15 * 60 * 1000)
    : retryIntervalMs);

  const isAvailableUpgrade = (result, channel) => {
    const candidateVersion = String(result?.version || '').trim();
    if (!candidateVersion || result?.status !== 'available') return false;
    if (result.channel && normalizeUpdateChannel(result.channel) !== channel) return false;
    return isPackageVersion(candidateVersion) && compareVersions(candidateVersion, currentVersion) === 1;
  };

  const canAutoInstallCandidate = (result, curSettings, channel) => {
    if (curSettings.enabled === false || curSettings.autoCheckUpdates === false || curSettings.autoInstallUpdates !== true) return false;
    if (!isAvailableUpgrade(result, channel) || !result.canInstall) return false;
    const candidateVersion = String(result.version).trim();
    if (!isSameMajorVersion(currentVersion, candidateVersion)) return false;
    if (alreadyAttempted(channel, candidateVersion)) return false;
    if (updateChecks.snapshot(currentVersion, channel).dismissedVersion === candidateVersion) return false;
    return true;
  };

  return {
    reset() {
      if (incompatible) recoveryEpoch += 1;
      if (attempts.size) {
        attempts.clear();
        saveAttempts();
      }
      incompatible = false;
      nextCheckAt = 0;
      lastNotifiedAvailableKey = '';
    },
    dispose() {
      disposed = true;
      incompatible = false;
      recoveryEpoch += 1;
    },
    async report({ error = '', clientVersion = '' } = {}) {
      if (disposed) return { action: 'skip', reason: 'disposed' };
      if (remoteSsh) return { action: 'skip', reason: 'ssh-remote' };
      if (!isPackageVersion(currentVersion)) return { action: 'skip', reason: 'invalid-version' };
      if (!settings || !updateChecks) return { action: 'skip', reason: 'unconfigured' };
      incompatible = true;
      if (inFlight) return { action: 'skip', reason: 'in-flight' };

      const cur = settings.get();
      if (cur.enabled === false) return { action: 'skip', reason: 'disabled' };
      if (cur.autoCheckUpdates === false) return { action: 'skip', reason: 'auto-check-disabled' };

      const channel = normalizeUpdateChannel(cur.updateChannel);
      const cleanClient = String(clientVersion || '').trim().slice(0, 40);
      if (channel !== lastChannel || (cleanClient && lastClientVersion && cleanClient !== lastClientVersion)) {
        lastChannel = channel;
        if (cleanClient) lastClientVersion = cleanClient;
        nextCheckAt = 0;
        lastNotifiedAvailableKey = '';
      } else {
        if (!lastChannel) lastChannel = channel;
        if (cleanClient && !lastClientVersion) lastClientVersion = cleanClient;
      }

      const ts = now();
      if (ts < installBackoffUntil) {
        return { action: 'skip', reason: 'cooldown', nextCheckAt: installBackoffUntil };
      }
      inFlight = true;
      try {
        const existingAttempt = attempts.get(channel);
        if (cur.autoInstallUpdates === true && existingAttempt?.attemptId && ts - existingAttempt.at < COMPAT_ATTEMPT_TTL_MS) {
          const attemptStatus = await getUpdateStatus(home, currentVersion, existingAttempt.attemptId);
          if (isDeferredExternalAttempt(attemptStatus, existingAttempt)) {
            if (attempts.get(channel) === existingAttempt) {
              attempts.delete(channel);
              saveAttempts();
            }
          }
        }
        const snap = updateChecks.snapshot(currentVersion, channel);
        const cachedReadyToInstall = canAutoInstallCandidate(snap, cur, channel);
        const snapRetryMs = effectiveRetryMs(snap);
        let needFetch = false;
        if (nextCheckAt === 0) {
          const sameClientAsSnap = !cleanClient || snap.lastClientVersion === cleanClient;
          const snapFresh = snap.checkedAtMs > 0 && ts >= snap.checkedAtMs && ts - snap.checkedAtMs < snapRetryMs && sameClientAsSnap;
          if (cachedReadyToInstall) {
            needFetch = false;
          } else if (snapFresh) {
            nextCheckAt = snap.checkedAtMs + snapRetryMs;
            if (isAvailableUpgrade(snap, channel) && cur.autoInstallUpdates !== true) {
                notifyAvailable(channel, snap.version);
            }
            return { action: 'skip', reason: 'cooldown', nextCheckAt };
          } else {
            needFetch = true;
          }
        } else if (ts >= nextCheckAt) {
          needFetch = true;
        } else if (!cachedReadyToInstall) {
          return { action: 'skip', reason: 'cooldown', nextCheckAt };
        }

        const st = await getUpdateStatus(home, currentVersion);
        if (['preparing', 'downloading', 'verifying', 'installing'].includes(st?.status)) {
          return { action: 'skip', reason: 'update-in-progress', status: st.status, version: st.version || '' };
        }

        let checked = snap;
        if (needFetch) {
          checked = await updateChecks.autoCheck({
            currentVersion,
            clientVersion: cleanClient,
            force: true,
            autoEnabled: true,
            language: cur.language || '',
            channel
          });
          if (checked?.checkStatus === 'rate-limited') {
            nextCheckAt = now() + rateLimitBackoffMs;
            return { action: 'checked', status: 'rate-limited', nextCheckAt };
          }
          if (checked?.checkStatus === 'error') {
            nextCheckAt = now() + errorBackoffMs;
            return { action: 'checked', status: 'error', nextCheckAt };
          }
          nextCheckAt = now() + effectiveRetryMs(checked);
        }

        const latestSettings = settings.get();
        if (disposed || !incompatible || latestSettings.enabled === false || latestSettings.autoCheckUpdates === false) {
          return { action: 'skip', reason: 'preferences-changed' };
        }
        const activeChannel = normalizeUpdateChannel(latestSettings.updateChannel);
        if (activeChannel !== channel) {
          nextCheckAt = 0;
          return { action: 'skip', reason: 'channel-changed' };
        }

        if (!isAvailableUpgrade(checked, channel)) {
          return { action: 'checked', status: checked?.status || 'current', version: String(checked?.version || '') };
        }

        const candidateVersion = String(checked.version).trim();
        if (updateChecks.snapshot(currentVersion, channel).dismissedVersion === candidateVersion) {
          return { action: 'skip', reason: 'dismissed', version: candidateVersion };
        }

        if (latestSettings.autoInstallUpdates !== true) {
          notifyAvailable(channel, candidateVersion);
          return { action: 'available', version: candidateVersion, canInstall: Boolean(checked.canInstall) };
        }

        if (!checked.canInstall) {
          return { action: 'skip', reason: 'not-installable', version: candidateVersion };
        }
        if (!isSameMajorVersion(currentVersion, candidateVersion)) {
          return { action: 'skip', reason: 'cross-major', version: candidateVersion };
        }

        const currentAttempt = attempts.get(channel);
        if (currentAttempt && currentAttempt.version === candidateVersion && isDeferredExternalAttempt(st, currentAttempt)) {
          attempts.delete(channel);
          saveAttempts();
        } else if (currentAttempt?.attemptId && currentAttempt.version === candidateVersion && now() - currentAttempt.at < COMPAT_ATTEMPT_TTL_MS) {
          const scopedStatus = await getUpdateStatus(home, currentVersion, currentAttempt.attemptId);
          if (isDeferredExternalAttempt(scopedStatus, currentAttempt) && attempts.get(channel) === currentAttempt) {
            attempts.delete(channel);
            saveAttempts();
          }
        }
        if (alreadyAttempted(channel, candidateVersion)) {
          return { action: 'skip', reason: 'already-attempted', version: candidateVersion };
        }
        if (st?.version === candidateVersion && ['completed', 'failed', 'rolled-back'].includes(st.status)) {
          attempts.set(channel, { channel, version: candidateVersion, at: now() });
          saveAttempts();
          return { action: 'skip', reason: `previous-${st.status}`, version: candidateVersion };
        }

        const attemptId = `compat-${randomUUID()}`;
        const attemptEpoch = recoveryEpoch;
        const canStart = () => {
          const latest = settings.get();
          return !disposed
            && incompatible
            && attemptEpoch === recoveryEpoch
            && latest.enabled !== false
            && latest.autoCheckUpdates !== false
            && latest.autoInstallUpdates === true
            && normalizeUpdateChannel(latest.updateChannel) === channel
            && updateChecks.snapshot(currentVersion, channel).dismissedVersion !== candidateVersion;
        };
        if (!canStart()) return { action: 'skip', reason: 'preferences-changed' };

        // The worker can restart the sidecar before a rollback is visible here.
        const attempt = { channel, version: candidateVersion, at: now(), attemptId };
        const previous = attempts.get(channel);
        attempts.set(channel, attempt);
        const cancelAttempt = () => {
          if (attempts.get(channel) !== attempt) return;
          if (previous) attempts.set(channel, previous);
          else attempts.delete(channel);
          saveAttempts();
        };
        if (!saveAttempts()) {
          if (previous) attempts.set(channel, previous);
          else attempts.delete(channel);
          installBackoffUntil = now() + errorBackoffMs;
          return { action: 'skip', reason: 'attempt-state-error' };
        }
        const detail = error ? ` (${String(error).slice(0, 120)})` : '';
        onStatus(`[update] 检测到界面兼容失败${detail}，正在自动热更新至 v${candidateVersion}`);
        try {
          const res = await installUpdate({
            currentVersion,
            expectedVersion: candidateVersion,
            channel,
            home,
            attemptId,
            canStart,
            automatic: true
          });
          if (res?.status === 'skipped') {
            cancelAttempt();
            if (res.reason === EXTERNAL_WORKERS_ACTIVE_REASON) {
              installBackoffUntil = now() + deferredRetryMs;
              return { action: 'skip', reason: EXTERNAL_WORKERS_ACTIVE_REASON, version: candidateVersion };
            }
            return { action: 'skip', reason: 'install-skipped', version: candidateVersion };
          }
          nextCheckAt = now() + retryIntervalMs;
          return { action: 'installing', version: candidateVersion, attemptId, result: res };
        } catch (err) {
          if (err?.code === 'VERSION_CHANGED' && err.latestRelease) {
            updateChecks.recordResult(err.latestRelease, { currentVersion, clientVersion: cleanClient, channel });
            cancelAttempt();
            nextCheckAt = 0;
            return { action: 'retry', reason: 'version-changed', latestVersion: String(err.latestRelease.version || '') };
          }
          if (err?.code === 'RATE_LIMITED') {
            cancelAttempt();
            installBackoffUntil = now() + rateLimitBackoffMs;
            nextCheckAt = installBackoffUntil;
            return { action: 'failed', reason: 'rate-limited', error: err.message };
          }
          if (err?.message === '更新正在进行') {
            cancelAttempt();
            return { action: 'skip', reason: 'update-in-progress' };
          }
          onStatus(`[update] 界面兼容失败后自动更新未成功 (v${candidateVersion}): ${err?.message || err}`);
          return { action: 'failed', reason: 'install-error', version: candidateVersion, error: err?.message || String(err) };
        }
      } finally {
        inFlight = false;
      }
    }
  };
}
