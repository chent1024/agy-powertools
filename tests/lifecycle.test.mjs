import test from 'node:test';
import assert from 'node:assert/strict';
import fs, {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync,rmSync,symlinkSync,unlinkSync,lstatSync,renameSync,realpathSync,openSync,closeSync,utimesSync} from 'node:fs';
import {dirname,join,resolve,parse as parsePath} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import childProcess, {spawn,spawnSync} from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import vm from 'node:vm';
import {collectPackage,writePackage,encodePackage,decodePackage,validatePackage,sha256,releaseName} from '../lib/package.mjs';
import {acquireOperationLock,installationPaths,maintenancePaths,installPlugin,uninstallPlugin,updateInstalledComponentSettings,atomicJson,assertOwnedPath,recoverInterruptedInstall,removeTreeEntries,repairInstalledWakeupHook,markHostManagedSidecar,isHostManagedSidecar,inspectPendingInstallRecovery,isMaintenanceLockBusy} from '../lib/lifecycle.mjs';
import {runUpdateJob,runUpdateWorkerCli,updateStatus,updateState,startUpdate} from '../lib/update-manager.mjs';
import {serveRuntime,stopRuntimes,waitForRuntime,runtimeRecords} from '../lib/runtime-control.mjs';
import { createSettingsStore } from '../lib/settings.mjs';
import {createPricingStore} from '../lib/pricing.mjs';
import {startNativeIntegration} from '../lib/native-host.mjs';

const original=collectPackage(resolve('.')),stop=async()=>{};
test('发布包排除本地字体验证记录和效果图目录', () => {
  assert.ok(!original.files.some(file => file.path.startsWith('docs/local-font/') || file.path.startsWith('docs/images/')));
});
function acknowledgeUpdate(planPath, pid = process.pid) {
  const plan = JSON.parse(readFileSync(planPath, 'utf8'));
  atomicJson(join(dirname(planPath), 'worker-ready.json'), { pid, nonce: plan.lockNonce });
  return plan;
}
function variant(version){const copy=structuredClone(original);copy.version=version;for(const file of copy.files){
  let text=Buffer.from(file.data,'base64').toString('utf8');
  if(['package.json','plugin.json','package-lock.json'].includes(file.path)){const value=JSON.parse(text);value.version=version;if(value.packages?.[''])value.packages[''].version=version;text=JSON.stringify(value);}
  if(file.path==='sidecars/inspector/sidecar.json'){const value=JSON.parse(text);value.env.AGY_POWERTOOLS_VERSION=version;text=JSON.stringify(value);}
  if(['lib/native-client.js','lib/native-ui.js'].includes(file.path))text=text.replaceAll(original.version,version);
  const bytes=Buffer.from(text);file.data=bytes.toString('base64');file.sha256=sha256(bytes);
}return validatePackage(copy);}
const older=variant('2.11.0'),newer=variant('2.14.0');
// Canonicalize the sandbox root: macOS tmpdir (/var -> /private/var) is a symlink, and the
// source-self-copy guard compares realpathSync(source) with the raw install destination.
function sandbox(prefix = 'agy-lifecycle-'){const root=realpathSync(mkdtempSync(join(tmpdir(),prefix))),home=join(root,'home'),paths=installationPaths(home);mkdirSync(join(paths.root,'config'),{recursive:true});atomicJson(paths.config,{plugins:{other:{enabled:true}},userSettings:{language:'zh-CN'},sidecars:{'other/tool':{keep:true}}});return{root,home,paths,clean:()=>removeTreeEntries(root)};}
function writeGitMarker(path, kind) {
  mkdirSync(dirname(path), { recursive: true });
  if (kind === 'gitfile') { writeFileSync(path, 'gitdir: ../dotfiles/.git/modules/gemini\n'); return; }
  mkdirSync(path, { recursive: true });
  mkdirSync(join(path, 'objects'));
  mkdirSync(join(path, 'refs'));
  writeFileSync(join(path, 'HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(path, 'config'), '[core]\n\trepositoryformatversion = 0\n');
}
const gitMarkerBytes = (path, kind) => readFileSync(kind === 'gitfile' ? path : join(path, 'HEAD'));

test('update verification preserves the compatibility error in state and worker stderr', async t => {
  const s = sandbox();
  t.after(s.clean);
  await installPlugin({ bundle: older, home: s.home, stop });
  const bytes = encodePackage(newer);
  const job = join(s.paths.data, 'jobs', 'compatibility');
  const planPath = join(job, 'plan.json');
  atomicJson(planPath, {
    format: 1, home: s.home, job, version: newer.version,
    asset: {
      name: releaseName(newer.version), sha256: sha256(bytes),
      url: `https://github.com/test/project/releases/download/v${newer.version}/package.bundle.gz`
    }
  });
  const compatibilityError = 'Antigravity compatibility: setInput (missing)';
  const error = t.mock.method(console, 'error', () => {});
  const runJob = plan => runUpdateJob(plan, {
    fetcher: async () => new Response(bytes),
    verify: async ({ paths, version }) => {
      const runtime = join(paths.data, 'runtime');
      const file = join(runtime, `${process.pid}-aced.json`);
      atomicJson(file, { id: 'agy-powertools', version, port: 45679, token: 'a'.repeat(48) });
      t.mock.method(globalThis, 'fetch', async () => {
        unlinkSync(file);
        return Response.json({ id: 'agy-powertools', version, healthy: false, compatibilityError });
      });
      return waitForRuntime(runtime, version, { timeout: 500 });
    }
  });
  assert.equal(await runUpdateWorkerCli(fileURLToPath(new URL('../scripts/update-worker.mjs', import.meta.url)), {
    planPath, env: {}, awaitGrant: async () => {}, runJob
  }), 1);
  const state = JSON.parse(readFileSync(join(s.paths.data, 'update-state.json'), 'utf8'));
  assert.equal(state.status, 'rolled-back');
  assert.equal(state.error, `新版本未能正常启动: ${compatibilityError}`);
  const workerErrors = error.mock.calls
    .map(call => String(call.arguments[0] ?? ''))
    .filter(message => !/^\(node:\d+\)\s+[A-Za-z]*Warning:/.test(message));
  assert.equal(workerErrors.length, 1, `unexpected console.error calls: ${JSON.stringify(workerErrors)}`);
  assert.ok(workerErrors[0].includes(state.error));
  assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, older.version);
  assert.equal(existsSync(join(s.paths.data, 'install-recovery.json')), false);
});

test('Issue #479: lifecycle installs the wakeup hook with absolute paths and a verified receipt', async t => {
  const s = sandbox('agy hook 路径-');
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  await installPlugin({ bundle: original, home: s.home, stop });

  const hooksBytes = readFileSync(join(s.paths.installed, 'hooks.json'));
  const config = JSON.parse(hooksBytes);
  const sourceConfig = JSON.parse(readFileSync(resolve('hooks.json'), 'utf8'));
  assert.deepEqual(config['agy-powertools-telemetry'], sourceConfig['agy-powertools-telemetry']);
  const hook = config['agy-powertools/external-wakeup'].PreToolUse[0];
  const { command } = hook.hooks[0];
  const scriptPath = join(s.paths.installed, 'scripts', 'external-worker-hook.mjs');
  assert.ok(command.includes(scriptPath));
  assert.ok(!command.includes('staging'));
  const receipt = JSON.parse(readFileSync(join(s.paths.installed, '.agy-install.json'), 'utf8'));
  assert.equal(receipt.files.find(file => file.path === 'hooks.json').sha256, sha256(hooksBytes));
  assert.match('call_mcp_tool', new RegExp(hook.matcher));

  const opts = {
    cwd: s.root,
    env: { ...process.env, PATH: '', PLUGIN_DATA: s.paths.data },
    input: JSON.stringify({
      conversationId: 'conv-lifecycle',
      toolCall: { name: 'call_mcp_tool', args: { ToolName: 'external_worker_run', Arguments: { prompt: 'Run hook' } } }
    }),
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true
  };
  // Match the Antigravity hook runner's outer quoting on Windows.
  const result = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/s', '/c', `"${command}"`], { ...opts, windowsVerbatimArguments: true })
    : spawnSync('/bin/sh', ['-c', command], opts);
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  assert.equal(result.stdout, '{"decision":"allow"}\n');
  const claims = JSON.parse(readFileSync(join(s.paths.data, 'external-wakeup', 'owner-claims.json'), 'utf8'));
  assert.equal(claims.claims[0].conversationId, 'conv-lifecycle');
});

test('Issue #479: staged hook uses the installer Node path and POSIX shell quoting for macOS', async t => {
  const s = sandbox("agy hook's path-");
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  const execPath = join(s.root, "Node's folder", 'bin', 'node');
  await installPlugin({ bundle: original, home: s.home, stop, platform: 'darwin', execPath });
  const config = JSON.parse(readFileSync(join(s.paths.installed, 'hooks.json'), 'utf8'));
  const { command } = config['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0];
  assert.ok(command.startsWith(`'${execPath.replaceAll("'", "'\\''")}' `));
  assert.ok(command.includes("Node'\\''s folder"));
  assert.ok(command.includes("agy hook'\\''s path-"));
});

test('Issue #554: a macOS hook run by the Electron helper sets ELECTRON_RUN_AS_NODE', async t => {
  const s = sandbox();
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  const execPath = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper';
  await installPlugin({ bundle: original, home: s.home, stop, platform: 'darwin', execPath });
  const config = JSON.parse(readFileSync(join(s.paths.installed, 'hooks.json'), 'utf8'));
  const { command } = config['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0];
  assert.ok(command.startsWith(`ELECTRON_RUN_AS_NODE=1 '${execPath}' `), command);
});

test('Windows wakeup hook sets ELECTRON_RUN_AS_NODE=1 for Electron and omits it for Node runtimes', async t => {
  const cleanEnv = { APPDATA: '', USERPROFILE: '' };
  for (const [label, execPath, expectedPrefix] of [
    [
      'Antigravity.exe',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe',
      'set "ELECTRON_RUN_AS_NODE=1" && "C:\\Users\\Alice\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe"'
    ],
    [
      'node.exe',
      'C:\\Program Files\\nodejs\\node.exe',
      '"C:\\Program Files\\nodejs\\node.exe"'
    ],
    [
      'agy-node.cmd',
      'C:\\Users\\Alice\\AppData\\Roaming\\Antigravity\\bin\\agy-node.cmd',
      '"C:\\Users\\Alice\\AppData\\Roaming\\Antigravity\\bin\\agy-node.cmd"'
    ],
    [
      'percent-escaped path fallback to node',
      'C:\\Users\\100%\\Antigravity.exe',
      'node'
    ]
  ]) {
    await t.test(label, async t => {
      const s = sandbox();
      t.after(s.clean);
      createSettingsStore(s.paths.data).set({ externalSubagents: true });
      await installPlugin({ bundle: original, home: s.home, stop, platform: 'win32', env: cleanEnv, execPath });
      const config = JSON.parse(readFileSync(join(s.paths.installed, 'hooks.json'), 'utf8'));
      const { command } = config['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0];
      const scriptPath = join(s.paths.installed, 'scripts', 'external-worker-hook.mjs');
      assert.equal(command, `${expectedPrefix} "${scriptPath}"`);
    });
  }
});

test('reinstalling over a legacy unprefixed Electron wakeup hook re-patches hooks.json and preserves custom wrappers', async t => {
  const s = sandbox();
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  const source = join(s.root, 'legacy-installed');
  writePackage(original, source);

  const staleHooksPath = join(source, 'hooks.json');
  const staleConfig = JSON.parse(readFileSync(staleHooksPath, 'utf8'));
  staleConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    "'/opt/antigravity/antigravity' '/tmp/stale/scripts/external-worker-hook.mjs'";
  writeFileSync(staleHooksPath, JSON.stringify(staleConfig, null, 2) + '\n');

  await installPlugin({ source, home: s.home, stop, platform: 'linux', execPath: '/opt/antigravity/antigravity' });
  const repairedBytes = readFileSync(join(s.paths.installed, 'hooks.json'));
  const repairedConfig = JSON.parse(repairedBytes.toString('utf8'));
  const scriptPath = join(s.paths.installed, 'scripts', 'external-worker-hook.mjs');
  assert.equal(
    repairedConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command,
    `ELECTRON_RUN_AS_NODE=1 '/opt/antigravity/antigravity' '${scriptPath}'`
  );
  const receipt = JSON.parse(readFileSync(join(s.paths.installed, '.agy-install.json'), 'utf8'));
  assert.equal(receipt.files.find(file => file.path === 'hooks.json').sha256, sha256(repairedBytes));

  // Explicit non-managed wrapper commands should not be overwritten on reinstall.
  const wrapper = "'/usr/local/bin/custom-wrapper' '/tmp/stale/scripts/external-worker-hook.mjs'";
  staleConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command = wrapper;
  writeFileSync(staleHooksPath, JSON.stringify(staleConfig, null, 2) + '\n');
  await installPlugin({ source, home: s.home, stop, platform: 'linux', execPath: '/usr/bin/node' });
  const customConfig = JSON.parse(readFileSync(join(s.paths.installed, 'hooks.json'), 'utf8'));
  assert.equal(customConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command, wrapper);

  const cleanEnv = { APPDATA: '', USERPROFILE: '' };
  const winExe = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe';
  staleConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    `"${winExe}" "C:\\stale\\scripts\\external-worker-hook.mjs"`;
  writeFileSync(staleHooksPath, JSON.stringify(staleConfig, null, 2) + '\n');
  await installPlugin({ source, home: s.home, stop, platform: 'win32', env: cleanEnv, execPath: winExe });
  const winRepairedBytes = readFileSync(join(s.paths.installed, 'hooks.json'));
  const winRepairedConfig = JSON.parse(winRepairedBytes.toString('utf8'));
  assert.equal(
    winRepairedConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command,
    `set "ELECTRON_RUN_AS_NODE=1" && "${winExe}" "${scriptPath}"`
  );
  const winReceipt = JSON.parse(readFileSync(join(s.paths.installed, '.agy-install.json'), 'utf8'));
  assert.equal(winReceipt.files.find(file => file.path === 'hooks.json').sha256, sha256(winRepairedBytes));

  const winWrapper = '"C:\\tools\\custom-wrapper.exe" "C:\\stale\\scripts\\external-worker-hook.mjs"';
  staleConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command = winWrapper;
  writeFileSync(staleHooksPath, JSON.stringify(staleConfig, null, 2) + '\n');
  await installPlugin({
    source, home: s.home, stop, platform: 'win32', env: cleanEnv,
    execPath: 'C:\\Program Files\\nodejs\\node.exe'
  });
  const winCustomConfig = JSON.parse(readFileSync(join(s.paths.installed, 'hooks.json'), 'utf8'));
  assert.equal(winCustomConfig['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command, winWrapper);
});

test('repairInstalledWakeupHook heals unprefixed Electron commands from legacy updaters and stays idempotent', async t => {
  const cleanEnv = { APPDATA: '', USERPROFILE: '' };
  for (const [platform, exe, initialNode] of [
    ['linux', '/opt/antigravity/antigravity', '/usr/bin/node'],
    ['darwin', "/Applications/Antigravity.app/Contents/Frameworks/Antigravity's Helper.app/Contents/MacOS/Antigravity Helper", '/usr/bin/node'],
    ['win32', 'C:\\Users\\Alice\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe', 'C:\\Program Files\\nodejs\\node.exe'],
    ['win32', 'C:\\Program Files\\Antigravity\\Antigravity.exe', 'C:\\Program Files\\nodejs\\node.exe']
  ]) {
    await t.test(`${platform}:${exe}`, async t => {
      const s = sandbox();
      t.after(s.clean);
      createSettingsStore(s.paths.data).set({ externalSubagents: true });
      await installPlugin({ bundle: original, home: s.home, stop, platform, env: cleanEnv, execPath: initialNode });

      const hooksPath = join(s.paths.installed, 'hooks.json');
      const scriptPath = join(s.paths.installed, 'scripts', 'external-worker-hook.mjs');
      const legacyCommand = platform === 'win32'
        ? `"${exe}" "${scriptPath}"`
        : `'${exe.replaceAll("'", "'\\''")}' '${scriptPath.replaceAll("'", "'\\''")}'`;
      const expectedCommand = platform === 'win32'
        ? `set "ELECTRON_RUN_AS_NODE=1" && ${legacyCommand}`
        : `ELECTRON_RUN_AS_NODE=1 ${legacyCommand}`;
      const cfg = JSON.parse(readFileSync(hooksPath, 'utf8'));
      cfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command = legacyCommand;
      writeFileSync(hooksPath, JSON.stringify(cfg, null, 2) + '\n');

      const repair = () => repairInstalledWakeupHook({ home: s.home, installDir: s.paths.installed, platform, env: cleanEnv, exists: () => false });
      const receiptPath = join(s.paths.installed, '.agy-install.json');
      const legacyReceipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
      const originalBytes = readFileSync(hooksPath);
      assert.equal(repair().reason, 'modified');
      assert.deepEqual(readFileSync(hooksPath), originalBytes);
      legacyReceipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(originalBytes);
      atomicJson(receiptPath, legacyReceipt);
      const first = repair();
      assert.equal(first.repaired, true);
      assert.equal(first.command, expectedCommand);

      const repairedBytes = readFileSync(hooksPath);
      const repairedCfg = JSON.parse(repairedBytes.toString('utf8'));
      assert.equal(repairedCfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command, first.command);
      const receipt = JSON.parse(readFileSync(join(s.paths.installed, '.agy-install.json'), 'utf8'));
      assert.equal(receipt.files.find(file => file.path === 'hooks.json').sha256, sha256(repairedBytes));

      const second = repair();
      assert.equal(second.repaired, false);
      assert.equal(second.reason, 'already-valid');
    });
  }

  // Healthy node commands and git checkouts must be left untouched.
  const s = sandbox();
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  await installPlugin({ bundle: original, home: s.home, stop, platform: 'linux', execPath: '/usr/bin/node' });
  const healthy = repairInstalledWakeupHook({ home: s.home, installDir: s.paths.installed, platform: 'linux' });
  assert.equal(healthy.repaired, false);
  assert.equal(healthy.reason, 'already-valid');
  assert.equal(repairInstalledWakeupHook({ installDir: resolve('.'), platform: 'linux' }).reason, 'source-destination');
  assert.equal(repairInstalledWakeupHook({ installDir: resolve('.'), platform: 'win32' }).reason, 'source-destination');

  // Healthy Windows node.exe commands and custom wrappers must be left untouched.
  const winHealthySandbox = sandbox();
  t.after(winHealthySandbox.clean);
  createSettingsStore(winHealthySandbox.paths.data).set({ externalSubagents: true });
  await installPlugin({
    bundle: original, home: winHealthySandbox.home, stop, platform: 'win32',
    env: cleanEnv, execPath: 'C:\\Program Files\\nodejs\\node.exe'
  });
  assert.deepEqual(
    repairInstalledWakeupHook({ home: winHealthySandbox.home, installDir: winHealthySandbox.paths.installed, platform: 'win32' }),
    { repaired: false, reason: 'already-valid' }
  );
  const winHooksPath = join(winHealthySandbox.paths.installed, 'hooks.json');
  const winCfg = JSON.parse(readFileSync(winHooksPath, 'utf8'));
  winCfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    `"C:\\tools\\custom-wrapper.exe" "${join(winHealthySandbox.paths.installed, 'scripts', 'external-worker-hook.mjs')}"`;
  const winWrapperBytes = Buffer.from(JSON.stringify(winCfg, null, 2) + '\n', 'utf8');
  writeFileSync(winHooksPath, winWrapperBytes);
  const winReceiptPath = join(winHealthySandbox.paths.installed, '.agy-install.json');
  const winReceipt = JSON.parse(readFileSync(winReceiptPath, 'utf8'));
  winReceipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(winWrapperBytes);
  atomicJson(winReceiptPath, winReceipt);
  assert.deepEqual(
    repairInstalledWakeupHook({ home: winHealthySandbox.home, installDir: winHealthySandbox.paths.installed, platform: 'win32' }),
    { repaired: false, reason: 'already-valid' }
  );

  // Windows relative-script fallback (when the install path contains '%') also heals idempotently.
  const winPercentSandbox = sandbox('agy%hook-');
  t.after(winPercentSandbox.clean);
  createSettingsStore(winPercentSandbox.paths.data).set({ externalSubagents: true });
  await installPlugin({
    bundle: original, home: winPercentSandbox.home, stop, platform: 'win32',
    env: cleanEnv, execPath: 'C:\\Program Files\\nodejs\\node.exe'
  });
  const pctHooksPath = join(winPercentSandbox.paths.installed, 'hooks.json');
  const pctCfg = JSON.parse(readFileSync(pctHooksPath, 'utf8'));
  const winProgramExe = 'C:\\Program Files\\Antigravity\\Antigravity.exe';
  pctCfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    `"${winProgramExe}" ./scripts/external-worker-hook.mjs`;
  const pctBytes = Buffer.from(JSON.stringify(pctCfg, null, 2) + '\n', 'utf8');
  writeFileSync(pctHooksPath, pctBytes);
  const pctReceiptPath = join(winPercentSandbox.paths.installed, '.agy-install.json');
  const pctReceipt = JSON.parse(readFileSync(pctReceiptPath, 'utf8'));
  pctReceipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(pctBytes);
  atomicJson(pctReceiptPath, pctReceipt);
  const pctFirst = repairInstalledWakeupHook({
    home: winPercentSandbox.home, installDir: winPercentSandbox.paths.installed, platform: 'win32'
  });
  assert.deepEqual(pctFirst, {
    repaired: true,
    command: `set "ELECTRON_RUN_AS_NODE=1" && "${winProgramExe}" ./scripts/external-worker-hook.mjs`
  });
  assert.deepEqual(
    repairInstalledWakeupHook({ home: winPercentSandbox.home, installDir: winPercentSandbox.paths.installed, platform: 'win32' }),
    { repaired: false, reason: 'already-valid' }
  );

  // Unquoted `set ELECTRON_RUN_AS_NODE=1 &&` leaks a trailing space into cmd.exe env and must be repaired.
  const trailingSpaceSandbox = sandbox();
  t.after(trailingSpaceSandbox.clean);
  createSettingsStore(trailingSpaceSandbox.paths.data).set({ externalSubagents: true });
  await installPlugin({
    bundle: original, home: trailingSpaceSandbox.home, stop, platform: 'win32',
    env: cleanEnv, execPath: 'C:\\Program Files\\nodejs\\node.exe'
  });
  const tsHooksPath = join(trailingSpaceSandbox.paths.installed, 'hooks.json');
  const tsScriptPath = join(trailingSpaceSandbox.paths.installed, 'scripts', 'external-worker-hook.mjs');
  const tsCfg = JSON.parse(readFileSync(tsHooksPath, 'utf8'));
  tsCfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    `set ELECTRON_RUN_AS_NODE=1 && "${winProgramExe}" "${tsScriptPath}"`;
  const tsBytes = Buffer.from(JSON.stringify(tsCfg, null, 2) + '\n', 'utf8');
  writeFileSync(tsHooksPath, tsBytes);
  const tsReceiptPath = join(trailingSpaceSandbox.paths.installed, '.agy-install.json');
  const tsReceipt = JSON.parse(readFileSync(tsReceiptPath, 'utf8'));
  tsReceipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(tsBytes);
  atomicJson(tsReceiptPath, tsReceipt);
  assert.deepEqual(
    repairInstalledWakeupHook({ home: trailingSpaceSandbox.home, installDir: trailingSpaceSandbox.paths.installed, platform: 'win32' }),
    { repaired: true, command: `set "ELECTRON_RUN_AS_NODE=1" && "${winProgramExe}" "${tsScriptPath}"` }
  );

  // An Electron command pointing at a foreign directory's same-named script is treated as unmanaged.
  tsCfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command =
    `"${winProgramExe}" "C:\\other-plugin\\scripts\\external-worker-hook.mjs"`;
  const foreignBytes = Buffer.from(JSON.stringify(tsCfg, null, 2) + '\n', 'utf8');
  writeFileSync(tsHooksPath, foreignBytes);
  tsReceipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(foreignBytes);
  atomicJson(tsReceiptPath, tsReceipt);
  assert.deepEqual(
    repairInstalledWakeupHook({ home: trailingSpaceSandbox.home, installDir: trailingSpaceSandbox.paths.installed, platform: 'win32' }),
    { repaired: false, reason: 'unmanaged' }
  );
});

test('repairInstalledWakeupHook moves a Linux hook to antigravity-app after the 2.42.0 rename', async t => {
  const s = sandbox();
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: true });
  await installPlugin({ bundle: original, home: s.home, stop, platform: 'linux', env: {}, execPath: '/usr/bin/node' });
  const hooksPath = join(s.paths.installed, 'hooks.json');
  const receiptPath = join(s.paths.installed, '.agy-install.json');
  const scriptPath = join(s.paths.installed, 'scripts', 'external-worker-hook.mjs');
  const setHookCommand = (command, { updateReceipt = true } = {}) => {
    const cfg = JSON.parse(readFileSync(hooksPath, 'utf8'));
    cfg['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command = command;
    const bytes = Buffer.from(JSON.stringify(cfg, null, 2) + '\n');
    writeFileSync(hooksPath, bytes);
    if (updateReceipt) {
      const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
      receipt.files.find(file => file.path === 'hooks.json').sha256 = sha256(bytes);
      atomicJson(receiptPath, receipt);
    }
  };
  const readHookCommand = () => JSON.parse(readFileSync(hooksPath, 'utf8'))['agy-powertools/external-wakeup'].PreToolUse[0].hooks[0].command;

  // 1. Same-dir sibling rename: /opt/Antigravity/antigravity -> /opt/Antigravity/antigravity-app.
  const existing = new Set(['/opt/Antigravity/antigravity']);
  const repair = (opts = {}) => repairInstalledWakeupHook({
    home: s.home,
    installDir: s.paths.installed,
    platform: 'linux',
    env: {},
    execPath: '/usr/bin/node',
    exists: p => existing.has(p),
    ...opts
  });
  setHookCommand(`ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity/antigravity' '${scriptPath}'`);
  assert.deepEqual(repair(), { repaired: false, reason: 'already-valid' });

  existing.clear();
  assert.deepEqual(repair(), { repaired: false, reason: 'already-valid' });

  existing.add('/opt/Antigravity/antigravity-app');
  const siblingCommand = `ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity/antigravity-app' '${scriptPath}'`;
  assert.deepEqual(repair(), { repaired: true, command: siblingCommand });
  assert.equal(readHookCommand(), siblingCommand);
  assert.deepEqual(repair(), { repaired: false, reason: 'already-valid' });

  // 2. Relocated tar.gz install: no sibling in old dir, falls back to resolveAntigravityExecutable.
  setHookCommand(`ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-2.41/antigravity' '${scriptPath}'`);
  existing.clear();
  existing.add('/opt/Antigravity-2.42/antigravity-app');
  const relocatedCommand = `ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-2.42/antigravity-app' '${scriptPath}'`;
  assert.deepEqual(
    repair({ env: { ANTIGRAVITY_AGENTAPI_EXE: '/opt/Antigravity-2.42/resources/bin/language_server_linux_x64' } }),
    { repaired: true, command: relocatedCommand }
  );
  assert.equal(readHookCommand(), relocatedCommand);

  // Relocated antigravity-app binary also falls back to standard system location.
  existing.clear();
  existing.add('/usr/share/antigravity/antigravity-app');
  const systemCommand = `ELECTRON_RUN_AS_NODE=1 '/usr/share/antigravity/antigravity-app' '${scriptPath}'`;
  assert.deepEqual(repair(), { repaired: true, command: systemCommand });
  assert.equal(readHookCommand(), systemCommand);

  // 3. Safety: never rewrite to non-antigravity executables (e.g., AppImage), user-modified hooks, or custom hooks.
  setHookCommand(`ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-2.41/antigravity' '${scriptPath}'`);
  existing.clear();
  existing.add('/opt/Antigravity-2.42.0.AppImage');
  assert.deepEqual(repair({ env: { APPIMAGE: '/opt/Antigravity-2.42.0.AppImage' } }), { repaired: false, reason: 'already-valid' });
  assert.equal(readHookCommand(), `ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-2.41/antigravity' '${scriptPath}'`);

  existing.clear();
  existing.add('/opt/Antigravity-modified/antigravity-app');
  setHookCommand(`ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-modified/antigravity' '${scriptPath}'`, { updateReceipt: false });
  assert.deepEqual(repair(), { repaired: false, reason: 'modified' });
  assert.equal(readHookCommand(), `ELECTRON_RUN_AS_NODE=1 '/opt/Antigravity-modified/antigravity' '${scriptPath}'`);

  const customCommand = `'/usr/local/bin/my-custom-wrapper' '${scriptPath}'`;
  setHookCommand(customCommand);
  assert.deepEqual(repair(), { repaired: false, reason: 'already-valid' });
  assert.equal(readHookCommand(), customCommand);

  // 4. macOS must not probe for antigravity-app.
  let macProbeCount = 0;
  setHookCommand(`ELECTRON_RUN_AS_NODE=1 '/Applications/Antigravity.app/Contents/MacOS/antigravity' '${scriptPath}'`);
  assert.deepEqual(
    repairInstalledWakeupHook({
      home: s.home,
      installDir: s.paths.installed,
      platform: 'darwin',
      env: {},
      execPath: '/usr/bin/node',
      exists: () => { macProbeCount += 1; return true; }
    }),
    { repaired: false, reason: 'already-valid' }
  );
  assert.equal(macProbeCount, 0);
});

test('Windows generated wakeup hook command executes cleanly in cmd.exe with exact ELECTRON_RUN_AS_NODE=1', { skip: process.platform !== 'win32' }, async t => {
  const s = sandbox('agy space hook-');
  t.after(s.clean);
  const probeDir = join(s.root, 'probe dir');
  mkdirSync(probeDir, { recursive: true });
  const probeScript = join(probeDir, 'echo-env.mjs');
  writeFileSync(probeScript, 'process.stdout.write(JSON.stringify({ v: process.env.ELECTRON_RUN_AS_NODE, arg: process.argv[2] || "" }));\n');
  const cmdLine = `set "ELECTRON_RUN_AS_NODE=1" && "${process.execPath}" "${probeScript}" ok-arg`;
  const run = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmdLine], { encoding: 'utf8', windowsVerbatimArguments: true });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), { v: '1', arg: 'ok-arg' });
});

test('install replaces obsolete files, preserves settings and other plugins, and records a usable backup',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});mkdirSync(s.paths.data,{recursive:true});const settings='{"language":"zh-CN","contextLimit":1000000}';writeFileSync(join(s.paths.data,'settings.json'),settings);writeFileSync(join(s.paths.installed,'obsolete.txt'),'old');
    const result=await installPlugin({bundle:original,home:s.home,stop});assert.equal(result.version,original.version);assert.ok(existsSync(join(result.backup,'obsolete.txt')));assert.equal(existsSync(join(s.paths.installed,'obsolete.txt')),false);assert.equal(readFileSync(join(s.paths.data,'settings.json'),'utf8'),settings);
    for (const reqLibFile of ['native-motion.mjs','office-preview.mjs','local-html-preview.mjs','office-preview-vendor.js','native-office-preview.js','sidecar-office-ui.mjs']) {
      assert.equal(existsSync(join(s.paths.installed,'lib',reqLibFile)),true,`expected installed lib/${reqLibFile}`);
    }
    const config=JSON.parse(readFileSync(s.paths.config));assert.deepEqual(config.plugins.other,{enabled:true});assert.equal(config.userSettings.language,'zh-CN');assert.equal(config.plugins['agy-powertools'].enabled,true);
    assert.ok(!readdirSync(join(s.paths.root,'config','plugins')).some(name=>name.startsWith('.agy-powertools-stage')));
  }finally{s.clean();}
});

test('startup failure restores old plugin and original registration without changing chat data',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});mkdirSync(join(s.paths.brain,'chat'),{recursive:true});writeFileSync(join(s.paths.brain,'chat','history.db'),'original chat');
    const before=readFileSync(join(s.paths.installed,'plugin.json'));await assert.rejects(()=>installPlugin({bundle:newer,home:s.home,stop,verify:async()=>{throw Error('startup failed');}}),error=>error.rolledBack===true);
    assert.deepEqual(readFileSync(join(s.paths.installed,'plugin.json')),before);assert.equal(JSON.parse(readFileSync(s.paths.config)).plugins['agy-powertools'].enabled,true);assert.equal(readFileSync(join(s.paths.brain,'chat','history.db'),'utf8'),'original chat');
  }finally{s.clean();}
});

test('purge removes owned files, runtime data and registration while preserving native chats and unrelated logs',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:original,home:s.home,stop});mkdirSync(s.paths.sidecars,{recursive:true});writeFileSync(join(s.paths.sidecars,'sidecar.log'),'plugin');
    const logs=join(s.paths.brain,'chat','.system_generated','logs');mkdirSync(logs,{recursive:true});writeFileSync(join(logs,'transcript.jsonl'),'native transcript');writeFileSync(join(logs,'powertools-telemetry.jsonl'),JSON.stringify({pluginId:'agy-powertools'}));writeFileSync(join(logs,'telemetry.jsonl'),JSON.stringify({belongs:'another plugin'}));
    atomicJson(s.paths.config,{plugins:{other:{enabled:true},'agy-powertools':{enabled:true}},sidecars:{'agy-powertools/inspector':{},'other/tool':{keep:true}},userSettings:{keep:true}});
    const result=await uninstallPlugin({home:s.home,stop});assert.equal(result.retained.length,1);assert.equal(existsSync(s.paths.installed),false);assert.equal(existsSync(s.paths.data),false);assert.equal(existsSync(s.paths.sidecars),false);assert.equal(existsSync(join(logs,'powertools-telemetry.jsonl')),false);assert.equal(readFileSync(join(logs,'transcript.jsonl'),'utf8'),'native transcript');assert.equal(existsSync(join(logs,'telemetry.jsonl')),true);
    const config=JSON.parse(readFileSync(s.paths.config));assert.equal(config.plugins['agy-powertools'],undefined);assert.deepEqual(config.plugins.other,{enabled:true});assert.equal(config.sidecars['agy-powertools/inspector'],undefined);assert.deepEqual(config.sidecars['other/tool'],{keep:true});assert.deepEqual(config.userSettings,{keep:true});
    await uninstallPlugin({home:s.home,stop});assert.equal(existsSync(s.paths.data),false);
  }finally{s.clean();}
});

test('keep-settings uninstall retains preferences and removes the installed plugin',async()=>{
  const s=sandbox();try{await installPlugin({bundle:original,home:s.home,stop});writeFileSync(join(s.paths.data,'settings.json'),'{}');await uninstallPlugin({home:s.home,purge:false,stop});assert.equal(existsSync(s.paths.installed),false);assert.equal(readFileSync(join(s.paths.data,'settings.json'),'utf8'),'{}');}finally{s.clean();}
});

test('legacy installer backups are purged only when registered and identified as this plugin',async()=>{
  const s=sandbox();try{
    const source=join(s.root,'source');writePackage(original,source);const owned=join(source,'.backups','installed-2026-11-15T00-00-00-000Z'),foreign=join(source,'.backups','installed-2026-11-14T00-00-00-000Z');mkdirSync(owned,{recursive:true});mkdirSync(foreign,{recursive:true});atomicJson(join(owned,'plugin.json'),{name:'agy-powertools'});atomicJson(join(foreign,'plugin.json'),{name:'other'});
    await installPlugin({source,home:s.home,stop});await uninstallPlugin({home:s.home,stop});assert.equal(existsSync(owned),false);assert.equal(existsSync(foreign),true);assert.equal(existsSync(join(source,'package.json')),true);
  }finally{s.clean();}
});

test('invalid package paths, checksums, versions and symlink destinations cannot overwrite other files',async()=>{
  const s=sandbox();try{
    for(const path of ['../outside','lib/../../outside','lib/CON','lib/x.','lib/C:\\outside']){const broken=structuredClone(original);broken.files[0].path=path;assert.throws(()=>validatePackage(broken));}
    const broken=structuredClone(original);broken.files[0].sha256='0'.repeat(64);assert.throws(()=>validatePackage(broken),/校验/);assert.throws(()=>decodePackage(encodePackage(original),'9.9.9'),/信息/);
    const external=join(s.root,'external');mkdirSync(external);mkdirSync(join(s.paths.root,'config','plugins'),{recursive:true});symlinkSync(external,s.paths.installed,process.platform==='win32'?'junction':'dir');
    await assert.rejects(()=>installPlugin({bundle:original,home:s.home,stop}),/符号链接/);assert.deepEqual(readdirSync(external),[]);
  }finally{s.clean();}
});

test('corrupt configuration is not overwritten during installation',async()=>{
  const s=sandbox();try{writeFileSync(s.paths.config,'{incomplete');await assert.rejects(()=>installPlugin({bundle:original,home:s.home,stop}));assert.equal(readFileSync(s.paths.config,'utf8'),'{incomplete');}finally{s.clean();}
});

test('verified update installs in a sandbox; bad downloads leave the existing version untouched',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});
    const gitLensDirectory = join(s.home, '.git', 'gk');
    mkdirSync(gitLensDirectory, { recursive: true });
    const gitLensConfig = join(gitLensDirectory, 'config');
    const metadata = '[gk]\n\tlast-accessed = 2026-01-01\n';
    writeFileSync(gitLensConfig, metadata);
    const settings = createSettingsStore(s.paths.data);
    settings.set({ externalSubagents: false, responseBranch: false });
    const bytes=encodePackage(newer),job=join(s.paths.data,'jobs','test');mkdirSync(job,{recursive:true});
    const plan={format:1,home:s.home,version:newer.version,job,asset:{name:releaseName(newer.version),url:'https://github.com/test/project/releases/download/v2.14.0/package.bundle.gz',sha256:sha256(bytes)}};
    await runUpdateJob(plan,{fetcher:async()=>new Response(bytes),verify:async({paths,version})=>assert.equal(JSON.parse(readFileSync(join(paths.installed,'plugin.json'))).version,version)});
    assert.equal((await updateStatus(s.home)).status,'completed');assert.equal(existsSync(job),false);
    assert.equal(readFileSync(gitLensConfig, 'utf8'), metadata);
    const receipt = JSON.parse(readFileSync(join(s.paths.installed, '.agy-install.json'), 'utf8'));
    for (const file of receipt.files) assert.equal(sha256(readFileSync(join(s.paths.installed, file.path))), file.sha256);
    for (const file of receipt.optionalFiles) assert.equal(existsSync(join(s.paths.installed, file.path)), false);
    assert.equal(receipt.optionalFiles.length, 4);
    assert.equal(existsSync(join(s.paths.installed, 'hooks.json')), false);
    assert.equal(existsSync(join(s.paths.installed, 'rules', 'AGENTS.md')), false);
    mkdirSync(job,{recursive:true});await assert.rejects(()=>runUpdateJob({...plan,asset:{...plan.asset,sha256:'0'.repeat(64)}},{fetcher:async()=>new Response(bytes),verify:async()=>{throw Error('should not install');}}),/校验/);assert.equal(JSON.parse(readFileSync(join(s.paths.installed,'plugin.json'))).version,newer.version);
  }finally{s.clean();}
});

test('Issue #910: a component folder held by another program does not undo the installation', async t => {
  const s = sandbox();
  t.after(s.clean);
  createSettingsStore(s.paths.data).set({ externalSubagents: false, responseBranch: true });
  const skills = join(s.paths.installed, 'skills');
  const original_ = fs.rmdirSync;
  let blocked = 0;
  t.mock.method(fs, 'rmdirSync', (path, ...rest) => {
    if (resolve(String(path)) === resolve(skills)) { blocked++; throw Object.assign(Error('EBUSY: resource busy or locked'), { code: 'EBUSY' }); }
    return original_(path, ...rest);
  });
  syncBuiltinESMExports();
  try {
    await installPlugin({ bundle: original, home: s.home, stop });
    await installPlugin({ bundle: newer, home: s.home, stop });
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.ok(blocked > 0);
  assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, newer.version);
  assert.equal(existsSync(join(skills, 'branch-session', 'SKILL.md')), true);
  assert.equal(existsSync(join(skills, 'external-subagent', 'SKILL.md')), false);
});

test('install still protects ancestor Git repositories and worktrees', async t => {
  for (const kind of ['repository', 'worktree']) {
    await t.test(kind, async t => {
      const s = sandbox();
      t.after(s.clean);
      const git = join(s.home, '.git');
      if (kind === 'repository') {
        mkdirSync(join(git, 'objects'), { recursive: true });
        mkdirSync(join(git, 'refs'));
        writeFileSync(join(git, 'HEAD'), 'ref: refs/heads/main\n');
      } else {
        writeFileSync(git, 'gitdir: ../repository/.git/worktrees/home\n');
      }
      const configBefore = readFileSync(s.paths.config);
      await assert.rejects(installPlugin({ bundle: original, home: s.home, stop }), /源码仓库/);
      assert.deepEqual(readFileSync(s.paths.config), configBefore);
      assert.equal(existsSync(s.paths.installed), false);
    });
  }
});

test('Issue #607: a Git-based ~/.gemini works only with AGY_UPDATE_ALLOW_GIT_HOME=1 across install, update, settings and uninstall', async t => {
  for (const kind of ['directory', 'gitfile']) {
    await t.test(kind, async t => {
      const s = sandbox();
      t.after(s.clean);
      const rootGit = join(s.paths.root, '.git');
      writeGitMarker(rootGit, kind);
      const markerBytes = gitMarkerBytes(rootGit, kind);
      const configBefore = readFileSync(s.paths.config);

      // The true default (process.env without the opt-in) still refuses the dotfiles root.
      const hadAllow = Object.hasOwn(process.env, 'AGY_UPDATE_ALLOW_GIT_HOME');
      const savedAllow = process.env.AGY_UPDATE_ALLOW_GIT_HOME;
      delete process.env.AGY_UPDATE_ALLOW_GIT_HOME;
      try {
        await assert.rejects(installPlugin({ bundle: original, home: s.home, stop }), /源码仓库/);
      } finally {
        if (hadAllow) process.env.AGY_UPDATE_ALLOW_GIT_HOME = savedAllow;
      }
      for (const env of [{}, { AGY_UPDATE_ALLOW_GIT_HOME: '0' }, { AGY_UPDATE_ALLOW_GIT_HOME: 'true' }]) {
        await assert.rejects(installPlugin({ bundle: original, home: s.home, stop, env }), /源码仓库/);
        await assert.rejects(uninstallPlugin({ home: s.home, stop, env }), /源码仓库/);
      }
      assert.deepEqual(readFileSync(s.paths.config), configBefore);
      assert.equal(existsSync(s.paths.installed), false);

      const allow = { AGY_UPDATE_ALLOW_GIT_HOME: '1' };
      await installPlugin({ bundle: older, home: s.home, stop, env: allow });
      assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, older.version);
      assert.deepEqual(gitMarkerBytes(rootGit, kind), markerBytes);

      const bytes = encodePackage(newer);
      const job = join(s.paths.data, 'jobs', `git-root-${kind}`);
      mkdirSync(job, { recursive: true });
      const plan = {
        format: 1, home: s.home, version: newer.version, job,
        asset: { name: releaseName(newer.version), url: `https://github.com/test/project/releases/download/v${newer.version}/package.bundle.gz`, sha256: sha256(bytes) }
      };
      await runUpdateJob(plan, {
        fetcher: async () => new Response(bytes),
        env: allow,
        verify: async ({ paths, version }) => assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'))).version, version)
      });
      assert.equal((await updateStatus(s.home)).status, 'completed');
      assert.deepEqual(gitMarkerBytes(rootGit, kind), markerBytes);

      const settings = createSettingsStore(s.paths.data);
      const receiptPath = join(s.paths.installed, '.agy-install.json');
      const componentPaths = { home: s.home, pluginDir: s.paths.installed, dataDir: s.paths.data };
      await updateInstalledComponentSettings(componentPaths, settings,
        () => settings.set({ externalSubagents: true, responseBranch: false }), { env: allow });
      assert.equal(existsSync(join(s.paths.installed, 'mcp_config.json')), true);
      assert.ok(JSON.parse(readFileSync(receiptPath, 'utf8')).files.some(file => file.path === 'mcp_config.json'));

      // Without the opt-in the same call keeps its non-destructive early return.
      await updateInstalledComponentSettings(componentPaths, settings,
        () => settings.set({ externalSubagents: false, responseBranch: false }), { env: {} });
      assert.equal(existsSync(join(s.paths.installed, 'mcp_config.json')), true);
      assert.ok(JSON.parse(readFileSync(receiptPath, 'utf8')).files.some(file => file.path === 'mcp_config.json'));

      const removed = await uninstallPlugin({ home: s.home, stop, env: allow });
      assert.equal(removed.removed, true);
      assert.equal(existsSync(s.paths.installed), false);
      assert.equal(JSON.parse(readFileSync(s.paths.config, 'utf8')).plugins?.['agy-powertools'], undefined);
      assert.deepEqual(gitMarkerBytes(rootGit, kind), markerBytes);
    });
  }
});

test('Issue #607: the opt-in never covers .git inside the install, intermediate directories, home, or a source self-copy', async t => {
  const allow = { AGY_UPDATE_ALLOW_GIT_HOME: '1' };
  for (const kind of ['directory', 'gitfile']) {
    await t.test(`install directory .git ${kind}`, async t => {
      const s = sandbox();
      t.after(s.clean);
      writeGitMarker(join(s.paths.root, '.git'), 'directory');
      await installPlugin({ bundle: older, home: s.home, stop, env: allow });
      const configBefore = readFileSync(s.paths.config);
      writeGitMarker(join(s.paths.installed, '.git'), kind);
      await assert.rejects(installPlugin({ bundle: newer, home: s.home, stop, env: allow }), /源码仓库/);
      assert.deepEqual(readFileSync(s.paths.config), configBefore);
      assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, older.version);
    });
  }
  for (const [label, marker] of [['config directory', join('config', '.git')], ['plugins directory', join('config', 'plugins', '.git')]]) {
    for (const kind of ['directory', 'gitfile']) {
      await t.test(`${label} .git ${kind}`, async t => {
        const s = sandbox();
        t.after(s.clean);
        writeGitMarker(join(s.paths.root, marker), kind);
        const configBefore = readFileSync(s.paths.config);
        await assert.rejects(installPlugin({ bundle: original, home: s.home, stop, env: allow }), /源码仓库/);
        assert.deepEqual(readFileSync(s.paths.config), configBefore);
        assert.equal(existsSync(s.paths.installed), false);
      });
    }
  }
  for (const kind of ['directory', 'gitfile']) {
    await t.test(`home .git ${kind} above paths.root`, async t => {
      const s = sandbox();
      t.after(s.clean);
      writeGitMarker(join(s.home, '.git'), kind);
      const configBefore = readFileSync(s.paths.config);
      await assert.rejects(installPlugin({ bundle: original, home: s.home, stop, env: allow }), /源码仓库/);
      assert.deepEqual(readFileSync(s.paths.config), configBefore);
      assert.equal(existsSync(s.paths.installed), false);
    });
  }
  await t.test('source checkout installed on itself', async t => {
    const s = sandbox();
    t.after(s.clean);
    writeGitMarker(join(s.paths.root, '.git'), 'directory');
    await installPlugin({ bundle: older, home: s.home, stop, env: allow });
    const configBefore = readFileSync(s.paths.config);
    await assert.rejects(installPlugin({ bundle: newer, source: realpathSync(s.paths.installed), home: s.home, stop, env: allow }), /源码仓库/);
    assert.deepEqual(readFileSync(s.paths.config), configBefore);
    assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, older.version);
  });
});

test('update startup failure rolls back and reports rollback instead of success',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});const bytes=encodePackage(newer),job=join(s.paths.data,'jobs','failure');mkdirSync(job,{recursive:true});
    await assert.rejects(()=>runUpdateJob({format:1,home:s.home,version:newer.version,job,asset:{name:releaseName(newer.version),url:'https://github.com/test/project/releases/download/v2.14.0/package.bundle.gz',sha256:sha256(bytes)}},{fetcher:async()=>new Response(bytes),verify:async()=>{throw Error('cannot start');}}));
    assert.equal((await updateStatus(s.home)).status,'rolled-back');assert.equal(JSON.parse(readFileSync(join(s.paths.installed,'plugin.json'))).version,older.version);
  }finally{s.clean();}
});

test('beta install rechecks the channel and verifies and installs a prerelease bundle', async () => {
  const s = sandbox();
  try {
    const beta = variant('2.20.0-beta.1');
    const bytes = encodePackage(beta);
    const release = {
      tag_name: 'v' + beta.version, prerelease: true,
      assets: [{ name: releaseName(beta.version), state: 'uploaded', digest: 'sha256:' + sha256(bytes) }]
    };
    let plan;
    await startUpdate({
      home: s.home, currentVersion: older.version, expectedVersion: beta.version, channel: 'beta',
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async url => {
        assert.equal(url, 'https://api.github.com/repos/test/project/releases?per_page=10');
        return Response.json([release]);
      },
      launch: async (_script, path) => { plan = acknowledgeUpdate(path); return process.pid; }
    });
    await runUpdateJob(plan, {
      fetcher: async () => new Response(bytes),
      verify: async ({ paths, version }) => {
        assert.equal(version, beta.version);
        assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'))).version, version);
      }
    });
    assert.equal((await updateStatus(s.home)).status, 'completed');
    await assert.rejects(startUpdate({
      home: s.home, currentVersion: beta.version, expectedVersion: '2.19.1', channel: 'stable',
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async () => Response.json({ tag_name: 'v2.19.1' })
    }), error => error.code === 'VERSION_CHANGED');
  } finally {
    s.clean();
  }
});

test('update preparation refuses unconfigured repositories and stale user-selected versions',async()=>{
  const s=sandbox();try{
    await assert.rejects(()=>startUpdate({home:s.home,currentVersion:original.version,expectedVersion:'2.14.0',project:{githubUrl:''}}),/版本/);
    assert.equal(existsSync(join(s.paths.data,'jobs')),false);
  }finally{s.clean();}
});

test('update handoff copies a self-contained helper and rejects concurrent jobs',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});const bytes=encodePackage(newer),name=releaseName(newer.version);let captured;
    const fetcher=async()=>new Response(JSON.stringify({tag_name:'v'+newer.version,assets:[{name,state:'uploaded',digest:'sha256:'+sha256(bytes)}]}));
    const result=await startUpdate({home:s.home,currentVersion:older.version,expectedVersion:newer.version,project:{githubUrl:'https://github.com/test/project'},fetcher,launch:async(script,path)=>{captured={script,path};acknowledgeUpdate(path);return process.pid;}});
    assert.equal(result.status,'preparing');assert.ok(existsSync(captured.script));assert.ok(captured.script.startsWith(join(s.paths.data,'jobs')));assert.ok(!captured.script.startsWith(s.paths.installed));
    const lock = JSON.parse(readFileSync(join(s.paths.data, 'update.lock'), 'utf8'));
    assert.ok(Number.isFinite(lock.startedAt) && lock.startedAt > 0);
    await assert.rejects(()=>startUpdate({home:s.home,currentVersion:older.version,expectedVersion:newer.version,project:{githubUrl:'https://github.com/test/project'},fetcher}),/更新正在进行/);
    const plan=JSON.parse(readFileSync(captured.path));
    await runUpdateJob(plan, {
      fetcher: async () => {
        atomicJson(join(s.paths.data, 'update-state.json'), { status: 'downloading', version: newer.version, at: Date.now() - 181_000 });
        await assert.rejects(startUpdate({
          home: s.home, currentVersion: older.version, expectedVersion: newer.version,
          project: { githubUrl: 'https://github.com/test/project' }, fetcher
        }), /更新正在进行/);
        return new Response(bytes);
      },
      verify: async () => {}
    });
    assert.equal(existsSync(join(s.paths.data,'update.lock')),false);
  }finally{s.clean();}
});

test('operation locks recover from PID reuse, corruption, and inactive own-PID records', async t => {
  const live = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { windowsHide: true, stdio: 'ignore' });
  const exited = once(live, 'close');
  try {
    await once(live, 'spawn');
    const now = Date.now();
    const old = now - 20 * 60_000;
    const cases = [
      { name: 'expired lock with a live PID', content: { pid: live.pid, startedAt: old } },
      { name: 'expired legacy lock with a live PID', content: { pid: live.pid }, mtime: old },
      { name: 'corrupt lock', content: '{' },
      { name: 'empty lock', content: '' },
      { name: 'fresh lock with a live PID', content: { pid: live.pid, startedAt: now }, busy: true },
      { name: 'inactive own-PID lock', content: { pid: process.pid, startedAt: now } }
    ];
    const launchError = new Error('test launch failed');
    for (const { filename, busyError, failure, run } of [
      {
        filename: 'update.lock', busyError: /更新正在进行/, failure: launchError,
        run: s => {
          const release = { tag_name: 'v' + newer.version, assets: [{
            name: releaseName(newer.version), state: 'uploaded', digest: 'sha256:' + 'a'.repeat(64)
          }] };
          return startUpdate({
            home: s.home, currentVersion: older.version, expectedVersion: newer.version,
            project: { githubUrl: 'https://github.com/test/project' },
            fetcher: async () => Response.json(release),
            launch: async () => { throw launchError; }
          });
        }
      },
      {
        filename: 'maintenance.lock', busyError: /已有安装或更新正在进行/,
        run: s => installPlugin({ bundle: older, home: s.home, stop })
      }
    ]) {
      for (const { name, content, mtime, busy } of cases) {
        await t.test(`${filename}: ${name}`, async subtest => {
          const s = sandbox();
          subtest.after(s.clean);
          mkdirSync(s.paths.data, { recursive: true });
          const lock = join(s.paths.data, filename);
          const record = typeof content === 'string' ? content : JSON.stringify({ ...content, nonce: 'existing' });
          writeFileSync(lock, record);
          if (mtime) utimesSync(lock, mtime / 1000, mtime / 1000);
          if (busy) {
            await assert.rejects(run(s), busyError);
            assert.equal(readFileSync(lock, 'utf8'), record);
          } else {
            if (failure) await assert.rejects(run(s), error => error === failure);
            else await run(s);
            assert.equal(existsSync(lock), false);
          }
        });
      }
    }
  } finally {
    live.kill();
    await exited;
  }
});

test('checksum-file fallback verifies the exact release asset and cleans partial jobs on error',async()=>{
  const s=sandbox();try{
    await installPlugin({bundle:older,home:s.home,stop});const bytes=encodePackage(newer),name=releaseName(newer.version),job=join(s.paths.data,'jobs','checksum');mkdirSync(job,{recursive:true});
    const plan={format:1,home:s.home,version:newer.version,job,asset:{name,url:'https://github.com/test/project/releases/download/v2.14.0/package.bundle.gz',checksumUrl:'https://github.com/test/project/releases/download/v2.14.0/package.bundle.gz.sha256'}};
    await runUpdateJob(plan,{fetcher:async url=>new Response(url.endsWith('.sha256')?sha256(bytes)+'  '+name+'\n':bytes),verify:async()=>{}});assert.equal((await updateStatus(s.home)).status,'completed');
    mkdirSync(job,{recursive:true});await assert.rejects(()=>runUpdateJob(plan,{fetcher:async()=>new Response(sha256(bytes)+'  another-file\n'),verify:async()=>{}}),/校验/);assert.equal(existsSync(job),false);
  }finally{s.clean();}
});

test('runtime shutdown uses a private local endpoint and never kills a process by stored pid',async()=>{
  const s=sandbox();let close,stopped=false,exited=false;try{
    const directory=join(s.paths.data,'runtime');close=await serveRuntime({directory,version:original.version,stop:async()=>{stopped=true;},health:async()=>({healthy:true}),exit:()=>{exited=true;}});
    const record=runtimeRecords(directory)[0];assert.equal((await fetch(`http://127.0.0.1:${record.port}/health`)).status,403);
    assert.equal((await waitForRuntime(directory,original.version,{timeout:1000})).healthy,true);
    await stopRuntimes(directory,{purge:true});assert.equal(stopped,true);assert.equal(exited,true);assert.equal(runtimeRecords(directory).length,0);
  }finally{await close?.();s.clean();}
});

test('Windows occupied working directories use verified file replacement and retain rollback support',{skip:process.platform!=='win32'},async()=>{
  const s=sandbox();let child;
  try{
    await installPlugin({bundle:older,home:s.home,stop});mkdirSync(join(s.paths.installed,'lib','type-change'));writeFileSync(join(s.paths.installed,'lib','type-change','old'),'old');
    child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{cwd:join(s.paths.installed,'sidecars','inspector'),windowsHide:true,stdio:'ignore'});await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
    const changed=structuredClone(original),data=Buffer.from('new file');changed.files.push({path:'lib/type-change',data:data.toString('base64'),sha256:sha256(data)});
    const result=await installPlugin({bundle:changed,home:s.home,stop});assert.equal(result.replacement,'in-place');assert.equal(readFileSync(join(s.paths.installed,'lib','type-change'),'utf8'),'new file');
    await assert.rejects(()=>installPlugin({bundle:newer,home:s.home,stop,verify:async()=>{throw Error('bad startup');}}),error=>error.rolledBack===true);
    assert.equal(JSON.parse(readFileSync(join(s.paths.installed,'plugin.json'))).version,original.version);
  }finally{if(child?.pid){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill();await exited;}s.clean();}
});

test('a separate update helper survives replacing its installed origin and confirms a restarted runtime',async()=>{
  const s=sandbox();let oldClose,newClose,timer,childPromise;
  try{
    await installPlugin({bundle:older,home:s.home,stop});const directory=join(s.paths.data,'runtime');
    oldClose=await serveRuntime({directory,version:older.version,stop:async()=>{},health:async()=>({healthy:true}),exit:()=>{}});
    const bytes=encodePackage(newer),fetchModule=join(s.root,'fake-github.mjs');
    writeFileSync(fetchModule,`const original=globalThis.fetch;globalThis.fetch=async(url,options)=>String(url).startsWith('https://github.com/test/project/releases/download/')?new Response(Buffer.from('${bytes.toString('base64')}','base64')):original(url,options);`);
    let starting=false;
    timer=setInterval(async()=>{try{if(!newClose&&!starting&&JSON.parse(readFileSync(join(s.paths.installed,'plugin.json'))).version===newer.version&&JSON.parse(readFileSync(s.paths.config)).plugins['agy-powertools'].enabled){starting=true;newClose=await serveRuntime({directory,version:newer.version,stop:async()=>{},health:async()=>({healthy:true}),exit:()=>{}});}}catch{}},25);
    const name=releaseName(newer.version);
    await startUpdate({home:s.home,currentVersion:older.version,expectedVersion:newer.version,project:{githubUrl:'https://github.com/test/project'},fetcher:async()=>new Response(JSON.stringify({tag_name:'v'+newer.version,assets:[{name,state:'uploaded',digest:'sha256:'+sha256(bytes)}]})),launch:async(script,plan)=>{
      const env={...process.env,NO_PROXY:'github.com'};for(const key of ['HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy'])delete env[key];
      const log=join(s.root,'worker.log'),fd=openSync(log,'w');
      let child;
      try {
        child=spawn(process.execPath,['--import',pathToFileURL(fetchModule).href,script,plan],{cwd:s.root,env,windowsHide:true,stdio:['ignore','ignore',fd]});
      } finally { closeSync(fd); }
      childPromise=new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error(readFileSync(log,'utf8')||'worker failed')));});
      await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
      if (process.platform === 'win32') {
        const ready = join(dirname(plan), 'worker-ready.json');
        const waitForReady = async () => {
          for (let i = 0; i < 100 && !existsSync(ready); i++) await delay(30);
          assert.ok(existsSync(ready));
        };
        await Promise.race([waitForReady(), childPromise]);
      }
      return child.pid;
    }});
    await childPromise;assert.equal((await updateStatus(s.home)).status,'completed');assert.equal(JSON.parse(readFileSync(join(s.paths.installed,'plugin.json'))).version,newer.version);assert.ok(newClose);assert.equal(readdirSync(join(s.paths.data,'jobs')).length,0);
  }finally{clearInterval(timer);await oldClose?.();await newClose?.();s.clean();}
});

test('worker bootstrap discovers the system proxy once for checksum and package downloads', async t => {
  const s = sandbox(), parentEnv = process.env, execFile = childProcess.execFile;
  const proxy = createServer(), tunnels = [];
  proxy.on('connect', (req, socket) => {
    tunnels.push(req.url);
    socket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
  });
  const host = process.platform === 'linux' ? '127.0.0.2' : '127.0.0.1';
  await new Promise(resolve => proxy.listen(0, host, resolve));
  const port = proxy.address().port;
  let queries = 0, launch;
  try {
    process.env = Object.fromEntries(Object.entries(parentEnv).filter(([key]) => !/^(https?|no|all)_proxy$/i.test(key)));
    t.mock.method(childProcess, 'spawn', (exe, args, opts) => {
      launch = { args, env: opts.env };
      if (process.platform === 'win32') {
        assert.match(exe, /explorer\.exe$/i);
        const cmdPath = args[0];
        assert.ok(cmdPath.endsWith('run-update-worker.cmd'));
        const cmdBody = readFileSync(cmdPath, 'utf8');
        assert.match(cmdBody, /set "NODE_USE_ENV_PROXY=0"/);
        assert.doesNotMatch(cmdBody, /HTTPS_PROXY/i);
        const script = join(dirname(cmdPath), 'update-worker.mjs');
        const planPath = resolve(dirname(cmdPath), '..', '..', 'plan.json');
        acknowledgeUpdate(planPath);
        launch = { args: [script, planPath], env: { ...opts.env, NODE_USE_ENV_PROXY: '0' } };
      }
      const child = Object.assign(new EventEmitter(), { pid: process.pid, unref() {} });
      queueMicrotask(() => child.emit('spawn'));
      return child;
    });
    childProcess.execFile = (file, args, opts, done) => {
      assert.equal(opts.windowsHide, true);
      if (file === 'gsettings' && args.at(-1) !== 'mode') {
        const value = args.at(-1) === 'port' ? String(port) : host;
        return done(null, args[1].endsWith('.https') ? value : '', '');
      }
      queries++;
      const value = file.endsWith('reg.exe') ? `    ProxyEnable REG_DWORD 1\n    ProxyServer REG_SZ ${host}:${port}`
        : file.endsWith('scutil') ? `HTTPSEnable : 1\nHTTPSProxy : ${host}\nHTTPSPort : ${port}` : "'manual'";
      done(null, value, '');
    };
    syncBuiltinESMExports();
    const name = releaseName(newer.version);
    await startUpdate({
      home: s.home, currentVersion: older.version, expectedVersion: newer.version,
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async () => Response.json({ tag_name: 'v' + newer.version, assets: [
        { name, state: 'uploaded' }, { name: name + '.sha256', state: 'uploaded' }
      ] })
    });
    assert.equal(queries, 0);
    assert.equal(launch.env.NODE_USE_ENV_PROXY, '0');
    assert.equal(launch.env.HTTPS_PROXY, undefined);
    process.env = launch.env;
    const [script, planPath] = launch.args;
    const plan = JSON.parse(readFileSync(planPath));
    const worker = await import(new URL('../lib/update-manager.mjs', pathToFileURL(script)));
    const downloads = [];
    t.mock.method(globalThis, 'fetch', async url => {
      downloads.push(url);
      return new Response(url.endsWith('.sha256') ? '0'.repeat(64) + '  ' + name : 'invalid package');
    });
    await assert.rejects(worker.runUpdateJob(plan), /安装包校验失败/);
    assert.equal(queries, 1);
    assert.deepEqual(tunnels, ['github.com:443', 'github.com:443']);
    assert.deepEqual(downloads, [plan.asset.checksumUrl, plan.asset.url]);
  } finally {
    process.env = parentEnv;
    childProcess.execFile = execFile;
    t.mock.restoreAll();
    syncBuiltinESMExports();
    await new Promise(resolve => proxy.close(resolve));
    s.clean();
  }
});

test('packaged README files strip remote badge images for Antigravity plugin overview',()=>{
  for(const name of ['README.md','README_EN.md']){
    const entry=original.files.find(file=>file.path===name);
    assert.ok(entry);
    const text=Buffer.from(entry.data,'base64').toString('utf8');
    assert.equal(text.includes('img.shields.io'),false);
    assert.equal(text.includes('/badge.svg'),false);
    assert.equal(text.includes('plugin-badges:start'),false);
    assert.equal(text.includes('\u00b7'),false);
    assert.ok(text.includes(`v${original.version} | MIT License`));
  }
  assert.ok(readFileSync(resolve('README.md'),'utf8').includes('img.shields.io'));
});

test('package excludes docs/images screenshots, bootstrap copies all worker imports, updateStatus clears stale completed state (Issue #47), and waitForRuntime accepts booted sidecar without compat error', async () => {
  // 1. Package excludes docs/images/ so bundle.gz stays lightweight (~250KB instead of ~5MB)
  assert.equal(original.files.some(f => f.path.startsWith('docs/images/')), false);

  // 2. Every transitive local .mjs import of scripts/update-worker.mjs is included in update-manager bootstrap list
  const seen = new Set();
  const walk = rel => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = readFileSync(resolve(rel), 'utf8');
    for (const m of src.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const target = join(resolve(rel, '..'), m[1]);
      walk(target.slice(resolve('.').length + 1).replaceAll('\\', '/'));
    }
  };
  walk('scripts/update-worker.mjs');
  const umSrc = readFileSync(resolve('lib/update-manager.mjs'), 'utf8');
  for (const mod of seen) {
    if (mod.startsWith('lib/') && mod.endsWith('.mjs')) {
      const name = mod.slice(4, -4);
      assert.ok(umSrc.includes(`'${name}'`), `Missing lib/${name}.mjs in update-manager bootstrap copy list`);
    } else if (/^scripts\/.*\.mjs$/.test(mod) && mod !== 'scripts/update-worker.mjs') {
      assert.fail(`Unexpected reverse import from lib/ into ${mod}`);
    }
  }

  // 3. Issue #47: updateStatus auto-clears stale completed state once currentVersion >= recorded version, and external installPlugin clears stale state
  const s = sandbox();
  let close;
  try {
    mkdirSync(s.paths.data, { recursive: true });
    atomicJson(join(s.paths.data, 'update-state.json'), { status: 'completed', version: '2.15.1', at: Date.now() });
    assert.equal((await updateStatus(s.home, '2.15.0')).status, 'completed');
    assert.equal((await updateStatus(s.home, '2.15.5')).status, 'idle');
    assert.equal(existsSync(join(s.paths.data, 'update-state.json')), false);

    atomicJson(join(s.paths.data, 'update-state.json'), { status: 'completed', version: '2.15.1', at: Date.now() });
    await installPlugin({ bundle: original, home: s.home, stop });
    assert.equal(existsSync(join(s.paths.data, 'update-state.json')), false);

    // 4. waitForRuntime accepts a cleanly booted sidecar with healthy=false & no compatibilityError (e.g. awaiting debug port restart)
    const dir = join(s.paths.data, 'runtime');
    close = await serveRuntime({ directory: dir, version: original.version, stop: async () => {}, health: async () => ({ healthy: false, compatibilityError: '' }), exit: () => {} });
    const booted = await waitForRuntime(dir, original.version, { timeout: 4500 });
    assert.equal(booted.version, original.version);
  } finally {
    await close?.();
    s.clean();
  }
});

test('release includes locale modules, Beta AI runtime files, static Windows relaunch scripts, and omits localized repository guides', () => {
  const names = new Set(original.files.map(file=>file.path));
  for (const lang of ['index','fr','ja','ko','de','es','ru','vi','pt-BR','tr','th']) assert.ok(names.has(`lib/locales/${lang}.mjs`));
  {
    const strippedTh = structuredClone(original);
    strippedTh.files = strippedTh.files.filter(f => f.path !== 'lib/locales/th.mjs');
    assert.throws(() => validatePackage(strippedTh), /缺少必要文件/);
  }
  assert.ok(names.has('lib/atomic-fs.mjs'));
  assert.ok(names.has('lib/custom-css-themes.mjs'));
  for (const betaFile of ['lib/custom-css-themes.mjs','lib/native-motion.mjs','lib/ai-provider.mjs','lib/model-context.mjs','lib/external-compaction.mjs','lib/relaunch-worker.mjs','lib/translator.mjs','lib/intent-predictor.mjs','lib/native-beta-ai.js']) {
    assert.ok(names.has(betaFile), `missing required Beta file ${betaFile}`);
    const stripped = structuredClone(original);
    stripped.files = stripped.files.filter(f => f.path !== betaFile);
    assert.throws(() => validatePackage(stripped), /缺少必要文件/);
  }
  assert.ok(names.has('lib/relaunch-worker.mjs'));
  assert.ok(names.has('scripts/relaunch-worker.mjs'));
  assert.ok(names.has('scripts/relaunch-antigravity.cmd'));
  assert.equal(names.has('scripts/relaunch-antigravity.vbs'), false);
  assert.equal([...names].some(name => name.endsWith('.vbs')), false);
  assert.ok(names.has('scripts/launch-macos.mjs'));
  assert.ok(names.has('scripts/launch-windows.mjs'));
  assert.ok(![...names].some(name=>/^docs\/README_/.test(name)));
});

function relocateGemini(s){
  const target=join(s.root,'relocated gemini');
  renameSync(s.paths.root,target);
  symlinkSync(target,s.paths.root,process.platform==='win32'?'junction':'dir');
  return target;
}

test('Issue #96: Windows relocated .gemini junction supports install, update handoff, mid-operation TOCTOU pinning, and uninstall while rejecting inner/dangling/root links', { skip: process.platform !== 'win32' }, async () => {
  const s = sandbox();
  try {
    const targetGemini = relocateGemini(s);
    const marker = join(targetGemini, 'keep.txt');
    writeFileSync(marker, 'keep');

    // installationPaths keeps logical paths.root; maintenancePaths pins real destination
    const realTargetGemini = realpathSync.native ? realpathSync.native(targetGemini) : realpathSync(targetGemini);
    assert.equal(s.paths.root, join(resolve(s.home), '.gemini'));
    assert.equal(lstatSync(s.paths.root).isSymbolicLink(), true);
    assert.equal(maintenancePaths(s.home).root, realTargetGemini);

    // 1. Fresh install + startUpdate + runUpdateJob through .gemini junction succeed
    const installed = await installPlugin({ bundle: older, home: s.home, stop });
    assert.equal(installed.version, older.version);
    assert.equal(JSON.parse(readFileSync(join(targetGemini, 'config', 'plugins', 'agy-powertools', 'plugin.json'), 'utf8')).version, older.version);

    const bytes = encodePackage(newer), name = releaseName(newer.version);
    let plan;
    await startUpdate({
      home: s.home,
      currentVersion: older.version,
      expectedVersion: newer.version,
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async () => Response.json({ tag_name: 'v' + newer.version, assets: [{ name, state: 'uploaded', digest: 'sha256:' + sha256(bytes) }] }),
      launch: async (script, file) => {
        assert.ok(existsSync(script));
        plan = acknowledgeUpdate(file);
        return process.pid;
      }
    });
    assert.equal(plan.home, s.home);
    assert.equal(plan.expectedRoot, realTargetGemini);
    assert.equal((await updateStatus(s.home)).status, 'preparing');
    await runUpdateJob(plan, {
      fetcher: async () => new Response(bytes),
      verify: async ({ paths: p, version }) => {
        assert.equal(JSON.parse(readFileSync(join(p.installed, 'plugin.json'), 'utf8')).version, version);
      }
    });
    assert.equal((await updateStatus(s.home)).status, 'completed');
    assert.equal(existsSync(plan.job), false);
    assert.equal(JSON.parse(readFileSync(join(targetGemini, 'config', 'plugins', 'agy-powertools', 'plugin.json'), 'utf8')).version, newer.version);

    // 2. Mid-operation TOCTOU junction swap is caught by assertPinnedPath without touching swapped target
    const swappedTarget = join(s.root, 'swapped-gemini');
    mkdirSync(join(swappedTarget, 'config', 'plugins', 'agy-powertools'), { recursive: true });
    writeFileSync(join(swappedTarget, 'sentinel.txt'), 'untouched');
    await assert.rejects(() => installPlugin({
      bundle: original,
      home: s.home,
      stop: async () => {
        unlinkSync(s.paths.root);
        symlinkSync(swappedTarget, s.paths.root, 'junction');
      }
    }), /目录已更改/);
    assert.equal(readFileSync(join(swappedTarget, 'sentinel.txt'), 'utf8'), 'untouched');
    // Restore original junction and verify uninstall leaves junction + marker intact
    unlinkSync(s.paths.root);
    symlinkSync(targetGemini, s.paths.root, 'junction');

    const removed = await uninstallPlugin({ home: s.home, purge: true, stop });
    assert.equal(removed.removed, true);
    assert.equal(lstatSync(s.paths.root).isSymbolicLink(), true);
    assert.equal(readFileSync(marker, 'utf8'), 'keep');
    assert.equal(existsSync(s.paths.installed), false);
    assert.equal(existsSync(s.paths.data), false);
  } finally {
    s.clean();
  }
});

test('Issue #96 & PR #103: nested data links, home symlinks, dangling/volume-root links, are strictly rejected', async () => {
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';

  // 1. Nested data link (including updateStatus cleanup) stays strictly off limits on all platforms
  const s1 = sandbox();
  try {
    if (process.platform === 'win32') relocateGemini(s1);
    const external = join(s1.root, 'external');
    const stateFile = join(external, 'agy-powertools', 'update-state.json');
    atomicJson(stateFile, { status: 'completed', version: older.version });
    mkdirSync(join(s1.paths.root, 'antigravity'));
    symlinkSync(external, join(s1.paths.root, 'antigravity', 'plugin_data'), linkType);
    assert.equal((await updateStatus(s1.home, older.version)).status, 'idle');
    assert.equal(existsSync(stateFile), true, 'updateStatus must not unlink through a nested symlink');
    assert.throws(() => updateState(s1.home, { status: 'preparing' }), /符号链接/);
    await assert.rejects(() => startUpdate({ home: s1.home }), /符号链接/);
    await assert.rejects(() => installPlugin({ bundle: older, home: s1.home, stop }), /符号链接/);
    await assert.rejects(() => uninstallPlugin({ home: s1.home, stop }), /符号链接/);
    assert.deepEqual(readdirSync(join(external, 'agy-powertools')), ['update-state.json']);
  } finally {
    s1.clean();
  }

  // 2. update worker rejects a linked ancestor before cleaning up its job
  const s2 = sandbox();
  try {
    const external = join(s2.root, 'external');
    const job = join(s2.paths.data, 'jobs', 'example');
    mkdirSync(join(external, 'agy-powertools', 'jobs', 'example'), { recursive: true });
    mkdirSync(join(s2.paths.root, 'antigravity'));
    symlinkSync(external, join(s2.paths.root, 'antigravity', 'plugin_data'), linkType);
    await assert.rejects(() => runUpdateJob({ format: 1, home: s2.home, version: newer.version, asset: { name: 'bundle' }, job }), /符号链接/);
    assert.equal(existsSync(job), true);
  } finally {
    s2.clean();
  }

  // 3. Symlinked home directory is rejected when allowRootLink is false or target is invalid (dangling/file)
  const s3 = sandbox();
  try {
    const linkedHome = join(s3.root, 'linked-home');
    symlinkSync(s3.home, linkedHome, linkType);
    assert.throws(() => maintenancePaths(linkedHome, { allowRootLink: false }), /符号链接/);
    const danglingHome = join(s3.root, 'dangling-home-link');
    symlinkSync(join(s3.root, 'does-not-exist-home'), danglingHome, linkType);
    assert.throws(() => maintenancePaths(danglingHome), /符号链接/);
    await assert.rejects(() => installPlugin({ bundle: older, home: danglingHome, stop }), /符号链接/);
  } finally {
    s3.clean();
  }

  // 3b. Issue #779: valid directory junction/symlink for USERPROFILE/home (including non-ASCII real target) works end-to-end with TOCTOU pinning
  const s3b = sandbox('agy-home-link-');
  try {
    const realNonAsciiHome = join(s3b.root, '佘洋阳');
    mkdirSync(join(realNonAsciiHome, '.gemini', 'config'), { recursive: true });
    atomicJson(join(realNonAsciiHome, '.gemini', 'config', 'config.json'), { plugins: { other: { enabled: true } } });
    const asciiHomeLink = join(s3b.root, 'SheYang');
    symlinkSync(realNonAsciiHome, asciiHomeLink, linkType);
    const resolvedRealHome = realpathSync.native ? realpathSync.native(realNonAsciiHome) : realpathSync(realNonAsciiHome);
    const pinned = maintenancePaths(asciiHomeLink);
    assert.equal(pinned.home, resolvedRealHome);
    assert.equal(pinned.logicalHome, resolve(asciiHomeLink));
    assert.equal(pinned.root, join(resolvedRealHome, '.gemini'));

    // Fresh install + in-app update + uninstall succeed through the home junction
    const installed = await installPlugin({ bundle: older, home: asciiHomeLink, stop });
    assert.equal(installed.version, older.version);
    assert.equal(JSON.parse(readFileSync(join(realNonAsciiHome, '.gemini', 'config', 'plugins', 'agy-powertools', 'plugin.json'), 'utf8')).version, older.version);

    const bytes = encodePackage(newer), name = releaseName(newer.version);
    let plan;
    await startUpdate({
      home: asciiHomeLink,
      currentVersion: older.version,
      expectedVersion: newer.version,
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async () => Response.json({ tag_name: 'v' + newer.version, assets: [{ name, state: 'uploaded', digest: 'sha256:' + sha256(bytes) }] }),
      launch: async (script, file) => {
        assert.ok(existsSync(script));
        plan = acknowledgeUpdate(file);
        return process.pid;
      }
    });
    assert.equal((await updateStatus(asciiHomeLink)).status, 'preparing');
    await runUpdateJob(plan, {
      fetcher: async () => new Response(bytes),
      verify: async ({ paths: p, version }) => {
        assert.equal(JSON.parse(readFileSync(join(p.installed, 'plugin.json'), 'utf8')).version, version);
      }
    });
    assert.equal((await updateStatus(asciiHomeLink)).status, 'completed');
    assert.equal(JSON.parse(readFileSync(join(realNonAsciiHome, '.gemini', 'config', 'plugins', 'agy-powertools', 'plugin.json'), 'utf8')).version, newer.version);

    // Mid-operation TOCTOU swap of the home junction is caught without touching the swapped target
    const swappedHome = join(s3b.root, 'swapped-home');
    mkdirSync(join(swappedHome, '.gemini', 'config', 'plugins', 'agy-powertools'), { recursive: true });
    writeFileSync(join(swappedHome, '.gemini', 'sentinel.txt'), 'untouched');
    await assert.rejects(() => installPlugin({
      bundle: original,
      home: asciiHomeLink,
      stop: async () => {
        unlinkSync(asciiHomeLink);
        symlinkSync(swappedHome, asciiHomeLink, linkType);
      }
    }), /目录已更改/);
    assert.equal(readFileSync(join(swappedHome, '.gemini', 'sentinel.txt'), 'utf8'), 'untouched');
    unlinkSync(asciiHomeLink);
    symlinkSync(realNonAsciiHome, asciiHomeLink, linkType);

    // Nested plugin_data link under a junctioned home stays strictly rejected
    const externalNested = join(s3b.root, 'external-nested');
    mkdirSync(externalNested, { recursive: true });
    const removed = await uninstallPlugin({ home: asciiHomeLink, purge: true, stop });
    assert.equal(removed.removed, true);
    assert.equal(lstatSync(asciiHomeLink).isSymbolicLink(), true);
    const nestedPluginData = join(realNonAsciiHome, '.gemini', 'antigravity', 'plugin_data');
    removeTreeEntries(nestedPluginData);
    mkdirSync(join(realNonAsciiHome, '.gemini', 'antigravity'), { recursive: true });
    symlinkSync(externalNested, nestedPluginData, linkType);
    await assert.rejects(() => installPlugin({ bundle: older, home: asciiHomeLink, stop }), /符号链接/);
  } finally {
    s3b.clean();
  }

  // 4. Direct assertOwnedPath allowRootLink checks (dangling, volume-root, inner link, strict default)
  const root = mkdtempSync(join(tmpdir(), 'agy-owned-link-'));
  try {
    const targetGemini = join(root, 'target-gemini');
    mkdirSync(join(targetGemini, 'config', 'plugins', 'agy-powertools'), { recursive: true });
    const home = join(root, 'home');
    mkdirSync(home, { recursive: true });
    const paths = installationPaths(home);
    symlinkSync(targetGemini, paths.root, linkType);
    assert.throws(() => assertOwnedPath(paths.root, paths.installed), /符号链接/);
    const innerExternal = join(root, 'inner-external');
    mkdirSync(innerExternal, { recursive: true });
    const innerLink = join(paths.installed, 'evil-link');
    symlinkSync(innerExternal, innerLink, linkType);
    assert.throws(() => assertOwnedPath(paths.root, join(innerLink, 'file.txt'), { allowRootLink: true }), /符号链接/);
    unlinkSync(innerLink);

    const danglingHome = join(root, 'dangling-home');
    mkdirSync(danglingHome, { recursive: true });
    const danglingPaths = installationPaths(danglingHome);
    symlinkSync(join(root, 'does-not-exist'), danglingPaths.root, linkType);
    assert.throws(() => assertOwnedPath(danglingPaths.root, danglingPaths.installed, { allowRootLink: true }), /符号链接/);
    unlinkSync(danglingPaths.root);

    const fsRootHome = join(root, 'fsroot-home');
    mkdirSync(fsRootHome, { recursive: true });
    const fsRootPaths = installationPaths(fsRootHome);
    const fsRoot = parsePath(resolve(root)).root;
    symlinkSync(fsRoot, fsRootPaths.root, linkType);
    try {
      assert.throws(() => assertOwnedPath(fsRootPaths.root, fsRootPaths.installed, { allowRootLink: true }), /根目录/);
      assert.throws(() => maintenancePaths(fsRootHome, { allowRootLink: true }), /根目录/);
    } finally {
      unlinkSync(fsRootPaths.root);
    }
    unlinkSync(paths.root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('migrated top-level directories support installation and rollback across devices', async t => {
  const s = sandbox();
  t.after(s.clean);
  const root = relocateGemini(s);
  const app = join(s.root, 'relocated antigravity');
  mkdirSync(app);
  symlinkSync(app, join(root, 'antigravity'), process.platform === 'win32' ? 'junction' : 'dir');
  const paths = maintenancePaths(s.home);
  assert.equal(paths.appRoot, realpathSync.native(app));
  const nativeRename = fs.renameSync;
  const attempted = [];
  let failBackupRename = true;
  const mock = t.mock.method(fs, 'renameSync', (from, to) => {
    if ((failBackupRename && from === paths.installed && to.startsWith(paths.data)) ||
        ((from.startsWith(join(paths.data, 'staging')) || from.startsWith(join(paths.data, 'backups'))) && to === paths.installed)) {
      attempted.push(from);
      throw Object.assign(Error('cross-device fixture'), { code: 'EXDEV' });
    }
    return nativeRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    await installPlugin({ bundle: older, home: s.home, stop });
    assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'))).version, older.version);
    await assert.rejects(() => installPlugin({ bundle: newer, home: s.home, stop,
      verify: () => { throw Error('verification fixture'); }
    }), { message: 'verification fixture', rolledBack: true });
    assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'))).version, older.version);
    assert.equal(attempted.length, 2);
    failBackupRename = false;
    await assert.rejects(() => installPlugin({ bundle: newer, home: s.home, stop,
      verify: () => { throw Error('restore fixture'); }
    }), { message: 'restore fixture', rolledBack: true });
    assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'))).version, older.version);
    assert.equal(attempted.length, 4);
    assert.ok(attempted.at(-1).startsWith(join(paths.data, 'backups')));
    assert.deepEqual(readdirSync(join(paths.data, 'staging')), []);
    await uninstallPlugin({ home: s.home, stop });
    assert.equal(existsSync(paths.installed), false);
    assert.equal(lstatSync(join(root, 'antigravity')).isSymbolicLink(), true);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('recovery and uninstall recheck ownership and physical identity after stopping', async t => {
  for (const operation of ['recovery', 'uninstall']) {
    for (const change of ['replace', 'git', 'manifest']) {
      await t.test(`${operation}: ${change}`, async t => {
        const s = sandbox();
        t.after(s.clean);
        const paths = maintenancePaths(s.home);
        atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools' });
        const marker = join(paths.data, 'install-recovery.json');
        if (operation === 'recovery') {
          atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: false } } });
          atomicJson(marker, { id: '11111111-2222-3333-4444-555555555555', previous: null, replacement: 'directory', hadInstallation: false });
        }
        const stop = async () => {
          if (change === 'replace') {
            renameSync(paths.installed, join(s.root, 'old-install'));
            atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools' });
          } else if (change === 'git') {
            writeFileSync(join(paths.installed, '.git'), 'gitdir: elsewhere');
          } else {
            atomicJson(join(paths.installed, 'plugin.json'), { name: 'another-plugin' });
          }
        };
        const attempt = operation === 'recovery' ? recoverInterruptedInstall(paths, { stop }) : uninstallPlugin({ home: s.home, stop });
        await assert.rejects(attempt, /安装目录身份|源码仓库|其他项目/);
        assert.equal(existsSync(join(paths.installed, 'plugin.json')), true);
        assert.equal(existsSync(marker), operation === 'recovery');
        assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
      });
    }
  }
});

test('installation recovery handles fresh installs, in-place backups and completed verification', async t => {
  for (const scenario of ['fresh', 'in-place', 'missing-backup', 'verified']) {
    await t.test(scenario, async t => {
      const s = sandbox();
      t.after(s.clean);
      const paths = maintenancePaths(s.home);
      const id = '11111111-2222-3333-4444-555555555555';
      const marker = join(paths.data, 'install-recovery.json');
      const backup = join(paths.data, 'backups', id, 'plugin');
      const candidate = { name: 'agy-powertools', version: newer.version };
      const previous = scenario === 'fresh' ? undefined : { enabled: true, keep: 'previous' };
      const registration = { other: { enabled: true }, 'agy-powertools': { enabled: true, keep: 'candidate' } };
      atomicJson(paths.config, { plugins: registration });
      atomicJson(join(paths.installed, 'plugin.json'), candidate);
      writeFileSync(join(paths.installed, 'candidate.txt'), 'candidate');
      if (scenario === 'in-place') {
        atomicJson(join(backup, 'plugin.json'), { ...candidate, version: older.version });
        writeFileSync(join(backup, 'previous.txt'), 'previous');
      }
      atomicJson(marker, {
        id, previous, replacement: scenario === 'in-place' ? 'in-place' : 'directory',
        hadInstallation: scenario !== 'fresh', phase: scenario === 'verified' ? 'verified' : 'verifying'
      });
      const stop = t.mock.fn(async () => {
        assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, false);
      });

      if (scenario === 'missing-backup') {
        await assert.rejects(recoverInterruptedInstall(paths, { stop }), /安装备份缺失/);
        assert.equal(existsSync(marker), true);
        return;
      }
      assert.equal(await recoverInterruptedInstall(paths, { stop }), scenario !== 'verified');
      assert.equal(existsSync(marker), false);
      const { plugins } = JSON.parse(readFileSync(paths.config, 'utf8'));
      if (scenario === 'verified') {
        assert.equal(stop.mock.callCount(), 0);
        assert.deepEqual(plugins, registration);
        assert.deepEqual(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')), candidate);
      } else if (scenario === 'in-place') {
        assert.deepEqual(plugins, { ...registration, 'agy-powertools': previous });
        assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, older.version);
        assert.equal(readFileSync(join(paths.installed, 'previous.txt'), 'utf8'), 'previous');
        assert.equal(existsSync(join(paths.installed, 'candidate.txt')), false);
      } else {
        assert.deepEqual(plugins, { other: { enabled: true } });
        assert.equal(existsSync(paths.installed), false);
      }
    });
  }
});

test('Issue #93 & PR #105: sidecar.json and update-manager explicitly disable NODE_USE_ENV_PROXY=0 so SOCKS5h proxies never crash bootstrap, and pricing store supports proxy-aware injectable fetcher', async () => {
  const sidecarCfg = JSON.parse(readFileSync(resolve('sidecars/inspector/sidecar.json'), 'utf8'));
  assert.equal(sidecarCfg.env?.NODE_USE_ENV_PROXY, '0');
  const umSrc = readFileSync(resolve('lib/update-manager.mjs'), 'utf8');
  assert.equal(/NODE_USE_ENV_PROXY\s*:\s*['"]1['"]/.test(umSrc), false);
  assert.match(umSrc, /NODE_USE_ENV_PROXY\s*:\s*['"]0['"]/);

  // Verify manifest env overrides an inherited NODE_USE_ENV_PROXY=1 + socks5h:// proxy cleanly
  const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/proxy|node_options/i.test(key)));
  const probe = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { createServer } from 'node:http';
    const server = createServer((_req, res) => res.end('local-cdp'));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/json/list');
      assert.equal(await response.text(), 'local-cdp');
    } finally { server.close(); }
  `], {
    env: {
      ...cleanEnv,
      NODE_USE_ENV_PROXY: '1',
      HTTP_PROXY: 'socks5h://127.0.0.1:1',
      HTTPS_PROXY: 'socks5h://127.0.0.1:1',
      ...sidecarCfg.env
    },
    stdio: ['ignore', 'ignore', 'inherit'],
    timeout: 10000,
    windowsHide: true
  });
  assert.equal(probe.status, 0, probe.error?.message || probe.stderr);

  const dir = mkdtempSync(join(tmpdir(), 'agy-pricing-fetch-'));
  try {
    const requested = [];
    const store = createPricingStore(dir, {
      fetcher: async (url, opts) => {
        requested.push({ url, opts });
        if (String(url).includes('aistudio.google.com')) {
          return {
            ok: true,
            status: 200,
            async text() {
              return '## Gemini 4 Neon {% id="gemini-neon" %}\n{% tab title="Standard" %}\n* Input price\n* $3.50\n---\n* Output price\n* $16.00\n---\n* Context caching price\n* $0.20\n---\n{% /tab %}';
            }
          };
        }
        return { ok: true, status: 200, async text() { return ''; } };
      }
    });
    const refreshed = await store.refresh();
    assert.equal(refreshed.status, 'live');
    assert.equal(requested.length, 2);
    assert.equal(requested[0].opts.timeoutMs, 10000);
    assert.equal(requested[1].opts.timeoutMs, 8000);
    const neon = refreshed.rates.find(r => r.model === 'gemini-neon');
    assert.equal(neon.input, 3.5);
    assert.equal(neon.output, 16);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #124: startUpdate attaches VERSION_CHANGED + latestRelease on mismatch and native-host refreshes update-check.json', async () => {
  const s = sandbox();
  const fetchBefore = globalThis.fetch;
  let hostStop;
  try {
    const latestVer = '9.99.2';
    const latestAssetName = releaseName(latestVer);
    const digest = 'a'.repeat(64);
    const newerFetcher = async () => new Response(JSON.stringify({
      tag_name: 'v' + latestVer,
      body: 'Release notes for ' + latestVer,
      assets: [{ name: latestAssetName, state: 'uploaded', digest: 'sha256:' + digest }]
    }));

    // 1. Newer release available than expectedVersion -> throws VERSION_CHANGED with latestRelease
    await assert.rejects(
      () => startUpdate({
        home: s.home,
        currentVersion: '2.16.0',
        expectedVersion: '9.99.1',
        project: { githubUrl: 'https://github.com/test/project' },
        fetcher: newerFetcher
      }),
      err => {
        assert.equal(err.code, 'VERSION_CHANGED');
        assert.match(err.message, /版本信息已变化/);
        assert.equal(err.latestRelease?.status, 'available');
        assert.equal(err.latestRelease?.version, latestVer);
        assert.equal(err.latestRelease?.canInstall, true);
        return true;
      }
    );

    // 2. Release is already current while caller expected an older/stale version -> throws VERSION_CHANGED with latestRelease
    const currentFetcher = async () => new Response(JSON.stringify({
      tag_name: 'v2.16.0',
      body: 'Already current',
      assets: []
    }));
    await assert.rejects(
      () => startUpdate({
        home: s.home,
        currentVersion: '2.16.0',
        expectedVersion: '2.17.0',
        project: { githubUrl: 'https://github.com/test/project' },
        fetcher: currentFetcher
      }),
      err => {
        assert.equal(err.code, 'VERSION_CHANGED');
        assert.equal(err.message, '当前已是最新版本');
        assert.equal(err.latestRelease?.status, 'current');
        assert.equal(err.latestRelease?.version, '2.16.0');
        return true;
      }
    );

    // 3. native-host update.install catches VERSION_CHANGED, persists fresh release in update-check.json, and returns structured payload
    const portFile = join(s.root, 'port');
    const origin = 'https://127.0.0.1:5129';
    mkdirSync(s.paths.data, { recursive: true });
    writeFileSync(portFile, '12349\n');
    writeFileSync(join(s.paths.data, 'settings.json'), JSON.stringify({ enabled: true }));
    writeFileSync(join(s.paths.data, 'update-check.json'), JSON.stringify({
      checkedAtMs: Date.now() - 1000,
      lastClientVersion: '1.0.0',
      dismissedVersion: '',
      latest: { status: 'available', version: '9.99.1', releaseUrl: '', notes: 'stale', canInstall: true }
    }));
    globalThis.fetch = async () => ({
      json: async () => [{ id: 'w1', type: 'page', title: 'Antigravity', url: origin + '/c/a', webSocketDebuggerUrl: 'ws://127.0.0.1:12349/devtools/page/a' }]
    });

    let receiveEvent, lastReply;
    hostStop = startNativeIntegration({
      portFile,
      dataDir: s.paths.data,
      home: s.home,
      parseSessionData: () => ({}),
      onStatus: () => {},
      discover: async () => [],
      installUpdate: opts => startUpdate({
        ...opts,
        project: { githubUrl: 'https://github.com/test/project' },
        fetcher: newerFetcher
      }),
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

    await hostStop.ready;
    await receiveEvent({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
    await receiveEvent({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agyPowertoolsHost',
        executionContextId: 1,
        payload: JSON.stringify({ id: 7, method: 'update.install', version: '9.99.1', clientVersion: '2.35.0' })
      }
    });

    assert.equal(lastReply?.ok, false);
    assert.equal(lastReply?.status, 'failed');
    assert.equal(lastReply?.code, 'VERSION_CHANGED');
    assert.equal(lastReply?.latest?.version, latestVer);
    assert.equal(lastReply?.latest?.status, 'available');
    assert.match(lastReply?.error || '', /版本信息已变化/);

    const persistedCheck = JSON.parse(readFileSync(join(s.paths.data, 'update-check.json'), 'utf8'));
    assert.equal(persistedCheck.latest?.version, latestVer);
    assert.equal(persistedCheck.latest?.status, 'available');
    assert.equal(persistedCheck.lastClientVersion, '2.35.0');
  } finally {
    await hostStop?.();
    globalThis.fetch = fetchBefore;
    s.clean();
  }
});

test('startUpdate reports RATE_LIMITED explicitly and succeeds via web fallback when api.github.com returns 403', async () => {
  const s = sandbox();
  try {
    await assert.rejects(
      () => startUpdate({
        home: s.home, currentVersion: older.version, expectedVersion: newer.version,
        project: { githubUrl: 'https://github.com/test/project' },
        fetcher: async () => new Response('', { status: 403 })
      }),
      err => { assert.equal(err.code, 'RATE_LIMITED'); assert.match(err.message, /检查次数过多/); return true; }
    );

    const bytes = encodePackage(newer), digest = sha256(bytes), pkg = releaseName(newer.version);
    await installPlugin({ home: s.home, bundle: older, stop });
    let capturedPlan = null;
    const started = await startUpdate({
      home: s.home, currentVersion: older.version, expectedVersion: newer.version,
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher: async (url, init = {}) => {
        if (url.startsWith('https://api.github.com/')) return new Response('', { status: 403 });
        if (url.endsWith('/releases/latest') && init.method === 'HEAD') return new Response(null, { status: 302, headers: { location: `https://github.com/test/project/releases/tag/v${newer.version}` } });
        if (url.endsWith('.sha256')) return new Response(`${digest}  ${pkg}\n`, { status: 200 });
        if (url.endsWith(pkg) && init.method === 'HEAD') return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/pkg' } });
        throw new Error('Unexpected URL: ' + url);
      },
      launch: async (_script, planPath) => { capturedPlan = acknowledgeUpdate(planPath); return process.pid; }
    });
    assert.equal(started.status, 'preparing');
    assert.equal(started.version, newer.version);
    assert.equal(capturedPlan?.asset?.sha256, digest);
  } finally {
    s.clean();
  }
});

test('cross-version package validation allows future top-level entries and retired internal modules while rejecting unsafe paths, collisions, and symlinks', async () => {
  const s = sandbox();
  try {
    const extraA = Buffer.from('{"future":true}\n');
    const extraB = Buffer.from('export const ok = true;\n');
    const futureBundle = structuredClone(newer);
    futureBundle.files.push(
      { path: 'future_manifest.json', sha256: sha256(extraA), data: extraA.toString('base64') },
      { path: 'future_dir/module.mjs', sha256: sha256(extraB), data: extraB.toString('base64') }
    );
    assert.doesNotThrow(() => validatePackage(futureBundle, newer.version));

    // Unsafe paths, dotfiles, traversal, Windows reserved names, trailing dots/spaces remain rejected
    for (const unsafe of ['.hidden', '.git/config', '/etc/passwd', '../escape.js', 'future_dir/../escape.js', 'future_dir/NUL.txt', 'future_dir/COM\u00b9.txt', 'future_dir/bad.', 'future_dir/bad ']) {
      const bad = structuredClone(newer);
      const data = Buffer.from('x');
      bad.files.push({ path: unsafe, sha256: sha256(data), data: data.toString('base64') });
      assert.throws(() => validatePackage(bad, newer.version), /路径/, `Expected unsafe path to be rejected: ${unsafe}`);
    }

    // NFC Unicode equivalent duplicate paths and file-vs-directory collisions are rejected
    const nfcDup = structuredClone(newer);
    const sample = Buffer.from('hello\n');
    nfcDup.files.push(
      { path: 'extra/caf\u00e9.txt', sha256: sha256(sample), data: sample.toString('base64') },
      { path: 'extra/Cafe\u0301.txt', sha256: sha256(sample), data: sample.toString('base64') }
    );
    assert.throws(() => validatePackage(nfcDup, newer.version), /重复路径/);

    const dirConflict = structuredClone(newer);
    dirConflict.files.push(
      { path: 'extra/node', sha256: sha256(sample), data: sample.toString('base64') },
      { path: 'extra/node/child.txt', sha256: sha256(sample), data: sample.toString('base64') }
    );
    assert.throws(() => validatePackage(dirConflict, newer.version), /文件与目录路径冲突/);

    // Cross-version mode accepts retired internal modules while strict mode still enforces them
    const refactoredBundle = structuredClone(futureBundle);
    refactoredBundle.files = refactoredBundle.files.filter(f => f.path !== 'lib/translator.mjs');
    assert.throws(() => validatePackage(refactoredBundle, newer.version), /缺少必要文件/);
    assert.doesNotThrow(() => validatePackage(refactoredBundle, newer.version, { crossVersion: true }));

    // runUpdateJob installs a cross-version bundle containing new top-level files and retired internal modules
    await installPlugin({ home: s.home, bundle: older, stop });
    const bytes = gzipSync(Buffer.from(JSON.stringify(refactoredBundle)));
    const job = join(s.paths.data, 'jobs', 'cross-version-job');
    mkdirSync(job, { recursive: true });
    await runUpdateJob(
      { format: 1, home: s.home, version: newer.version, job, asset: { name: releaseName(newer.version), url: 'https://github.com/test/project/releases/download/v2.14.0/pkg.bundle.gz', sha256: sha256(bytes) } },
      { fetcher: async () => new Response(bytes), verify: async () => {} }
    );
    assert.equal((await updateStatus(s.home)).status, 'completed');
    assert.equal(readFileSync(join(s.paths.installed, 'future_manifest.json'), 'utf8'), '{"future":true}\n');
    assert.equal(readFileSync(join(s.paths.installed, 'future_dir', 'module.mjs'), 'utf8'), 'export const ok = true;\n');

    // writePackage rejects symlinks on destination, parent, inner target, and directory-as-file collisions before writing any files
    const external = join(s.root, 'external'), link = join(s.root, 'link'), stage = join(s.root, 'stage'), dirTarget = join(s.root, 'dir-target');
    const linkType = process.platform === 'win32' ? 'junction' : 'dir';
    mkdirSync(external);
    symlinkSync(external, link, linkType);
    assert.throws(() => writePackage(futureBundle, link), /符号链接/);
    assert.throws(() => writePackage(futureBundle, join(link, 'stage')), /符号链接/);
    mkdirSync(stage);
    symlinkSync(external, join(stage, 'future_dir'), linkType);
    assert.throws(() => writePackage(futureBundle, stage), /符号链接/);
    assert.deepEqual(readdirSync(external), []);
    mkdirSync(join(dirTarget, 'future_manifest.json'), { recursive: true });
    assert.throws(() => writePackage(futureBundle, dirTarget), /不是文件/);
  } finally {
    s.clean();
  }
});

test('native-host update.status reads resolvedHome and returns ok:false for failed states; updateStatus detects crashed worker PID; update.autoCheck stays non-blocking on uncached localized notes', async () => {
  const s = sandbox();
  const fetchBefore = globalThis.fetch;
  let hostStop;
  try {
    mkdirSync(s.paths.data, { recursive: true });

    // 1. Dead worker PID in update.lock + preparing > 5s transitions immediately to failed with worker log summary
    const staleAt = Date.now() - 10_000;
    writeFileSync(join(s.paths.data, 'update-state.json'), JSON.stringify({ status: 'preparing', version: newer.version, at: staleAt }));
    writeFileSync(join(s.paths.data, 'update.lock'), JSON.stringify({ pid: 999999999, nonce: 'dead-worker-test' }));
    writeFileSync(join(s.paths.data, 'update-worker.log'), 'Error: Cannot find module ./missing.mjs\n    at moduleJob\n');
    const deadStatus = await updateStatus(s.home, older.version);
    assert.equal(deadStatus.status, 'failed');
    assert.equal(deadStatus.version, newer.version);
    assert.match(deadStatus.error || '', /更新进程异常退出/);
    assert.match(deadStatus.error || '', /Cannot find module/);

    // 2. native-host update.status reads resolvedHome and marks failed/rolled-back states with ok:false
    const futureVer = '9.99.2';
    atomicJson(join(s.paths.data, 'update-state.json'), { status: 'failed', version: futureVer, error: '安装包包含无效或重复路径', at: Date.now() });
    atomicJson(join(s.paths.data, 'update-check.json'), {
      checkedAtMs: Date.now(),
      lastClientVersion: '2.36.0',
      dismissedVersion: '',
      latest: {
        status: 'available',
        version: futureVer,
        releaseUrl: `https://github.com/test/project/releases/tag/v${futureVer}`,
        notes: '## 中文更新说明\n- 更新\n\n---\n\n## English Release Notes\n- Update',
        canInstall: true
      }
    });
    const portFile = join(s.root, 'port');
    const origin = 'https://127.0.0.1:5131';
    writeFileSync(portFile, '12351\n');
    writeFileSync(join(s.paths.data, 'settings.json'), JSON.stringify({ enabled: true, language: 'vi', autoCheckUpdates: true }));
    const remoteUrls = [];
    globalThis.fetch = async url => {
      const str = String(url);
      if (str.startsWith('http://127.0.0.1:12351/')) {
        return {
          json: async () => [{ id: 'w1', type: 'page', title: 'Antigravity', url: origin + '/c/a', webSocketDebuggerUrl: 'ws://127.0.0.1:12351/devtools/page/a' }]
        };
      }
      remoteUrls.push(str);
      throw new Error('Unexpected remote fetch: ' + str);
    };

    let receiveEvent, lastReply;
    hostStop = startNativeIntegration({
      portFile,
      dataDir: s.paths.data,
      home: s.home,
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

    await hostStop.ready;
    await receiveEvent({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'frame' } } } });
    await receiveEvent({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agyPowertoolsHost',
        executionContextId: 1,
        payload: JSON.stringify({ id: 9, method: 'update.status' })
      }
    });

    assert.equal(lastReply?.ok, false);
    assert.equal(lastReply?.status, 'failed');
    assert.equal(lastReply?.version, futureVer);
    assert.equal(lastReply?.error, '安装包包含无效或重复路径');

    // 3. Cached update.autoCheck must NOT synchronously fetch raw.githubusercontent.com for uncached localized notes
    lastReply = null;
    await receiveEvent({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agyPowertoolsHost',
        executionContextId: 1,
        payload: JSON.stringify({ id: 10, method: 'update.autoCheck', clientVersion: '2.36.0' })
      }
    });
    assert.equal(lastReply?.status, 'available');
    assert.equal(lastReply?.version, futureVer);
    assert.equal(lastReply?.cached, true);
    assert.deepEqual(remoteUrls, [], 'update.autoCheck must not block on remote localized guide fetch');

    // 4. update.localizeNotes remains callable even when Powertools is disabled
    writeFileSync(join(s.paths.data, 'settings.json'), JSON.stringify({ enabled: false, language: 'en' }));
    lastReply = null;
    await receiveEvent({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agyPowertoolsHost',
        executionContextId: 1,
        payload: JSON.stringify({ id: 11, method: 'update.localizeNotes', version: futureVer, language: 'en' })
      }
    });
    assert.equal(lastReply?.error, undefined);
    assert.equal(lastReply?.notes, '');
  } finally {
    await hostStop?.();
    globalThis.fetch = fetchBefore;
    s.clean();
  }
});

test('installPlugin stops a stale sidecar respawned mid-install before re-enabling the plugin', async () => {
  const s = sandbox();
  let closeStale;
  let stopCalls = 0;
  try {
    await installPlugin({ bundle: older, home: s.home, stop });
    const runtimeDir = join(s.paths.data, 'runtime');
    await installPlugin({
      bundle: original,
      home: s.home,
      stop: async (dir) => {
        stopCalls++;
        if (stopCalls === 1) {
          closeStale = await serveRuntime({
            directory: dir,
            version: older.version,
            stop: async () => {},
            health: async () => ({ healthy: true }),
            exit: () => {}
          });
          return;
        }
        await stopRuntimes(dir);
      }
    });
    assert.equal(stopCalls, 2);
    assert.equal(runtimeRecords(runtimeDir).length, 0);
  } finally {
    await closeStale?.().catch(() => {});
    s.clean();
  }
});

test('Windows uninstall deregisters plugin and hooks even when install dir is locked by a process CWD', { skip: process.platform !== 'win32' }, async () => {
  const s = sandbox();
  let child;
  try {
    await installPlugin({ bundle: original, home: s.home, stop });
    const hooksPath = join(s.paths.root, 'config', 'hooks.json');
    atomicJson(hooksPath, { 'agy-powertools-telemetry': { cmd: 'x' }, other: { keep: true } });
    child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
      cwd: s.paths.installed, windowsHide: true, stdio: 'ignore'
    });
    await new Promise((resolveSpawn, rejectSpawn) => { child.once('spawn', resolveSpawn); child.once('error', rejectSpawn); });
    const result = await uninstallPlugin({ home: s.home, stop });
    assert.equal(result.unregistered, true);
    assert.equal(result.removed, false);
    assert.ok(result.lockedPaths.includes(s.paths.installed));
    assert.equal(existsSync(join(s.paths.installed, 'plugin.json')), false, 'unlocked files inside locked folder should still be pruned');
    const config = JSON.parse(readFileSync(s.paths.config, 'utf8'));
    assert.equal(config.plugins['agy-powertools'], undefined);
    assert.deepEqual(config.plugins.other, { enabled: true });
    const hooks = JSON.parse(readFileSync(hooksPath, 'utf8'));
    assert.equal(hooks['agy-powertools-telemetry'], undefined);
    assert.deepEqual(hooks.other, { keep: true });
  } finally {
    if (child?.pid) {
      const exited = new Promise(resolveExit => child.once('exit', resolveExit));
      child.kill();
      await exited;
    }
    s.clean();
  }
});

test('Issue #454 & #461: non-ASCII home supports occupied in-place update, beta bootstrap modules, rollback, job cleanup, and uninstall', async () => {
  const s = sandbox('agy-中文用户-');
  let child;
  try {
    await installPlugin({ bundle: older, home: s.home, stop });
    if (process.platform === 'win32') {
      child = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], {
        cwd: join(s.paths.installed, 'sidecars', 'inspector'),
        windowsHide: true,
        stdio: 'ignore'
      });
      await new Promise((resolveSpawn, rejectSpawn) => {
        child.once('spawn', resolveSpawn);
        child.once('error', rejectSpawn);
      });
    }

    const bytes = encodePackage(newer);
    const name = releaseName(newer.version);
    let captured;
    const fetcher = async url => {
      if (String(url).includes('/releases/')) {
        return new Response(JSON.stringify({ tag_name: 'v' + newer.version, assets: [{ name, state: 'uploaded', digest: 'sha256:' + sha256(bytes) }] }));
      }
      return new Response(bytes);
    };
    await startUpdate({
      home: s.home,
      currentVersion: older.version,
      expectedVersion: newer.version,
      project: { githubUrl: 'https://github.com/test/project' },
      fetcher,
      launch: async (script, path) => {
        captured = { script, path };
        acknowledgeUpdate(path);
        return process.pid;
      }
    });
    assert.equal(existsSync(join(dirname(captured.path), 'bootstrap', 'lib', 'locales', 'zh-tw.mjs')), false);
    assert.equal(existsSync(join(dirname(captured.path), 'bootstrap', 'lib', 'locales', 'ja.mjs')), true);
    assert.equal(existsSync(join(dirname(captured.path), 'bootstrap', 'lib', 'locales', 'wave4.mjs')), true);
    assert.equal(existsSync(join(dirname(captured.path), 'bootstrap', 'lib', 'companion-mods.mjs')), true);
    const plan = JSON.parse(readFileSync(captured.path, 'utf8'));
    const jobRes = await runUpdateJob(plan, { fetcher: async () => new Response(bytes), verify: async () => {} });
    assert.equal(jobRes.version, newer.version);
    if (process.platform === 'win32') assert.equal(jobRes.replacement, 'in-place');
    assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, newer.version);
    assert.equal(readdirSync(join(s.paths.data, 'jobs')).length, 0);

    await assert.rejects(
      () => installPlugin({ bundle: original, home: s.home, stop, verify: async () => { throw Error('bad startup'); } }),
      error => error.rolledBack === true
    );
    assert.equal(JSON.parse(readFileSync(join(s.paths.installed, 'plugin.json'), 'utf8')).version, newer.version);

    if (child?.pid) {
      const exited = new Promise(resolveExit => child.once('exit', resolveExit));
      child.kill();
      await exited;
      child = null;
    }
    const uninstalled = await uninstallPlugin({ home: s.home, stop });
    assert.equal(uninstalled.removed, true);
    assert.equal(existsSync(s.paths.installed), false);
    assert.equal(existsSync(s.paths.data), false);
  } finally {
    if (child?.pid) {
      const exited = new Promise(resolveExit => child.once('exit', resolveExit));
      child.kill();
      await exited;
    }
    s.clean();
  }
});

test('Issue #682: in-place synchronize prune tolerates nested ENOTEMPTY directories and persistently locked files while pruning unlocked obsolete entries', async t => {
  const s = sandbox();
  t.after(s.clean);
  const paths = maintenancePaths(s.home);
  const id = '11111111-2222-3333-4444-555555555555';
  const marker = join(paths.data, 'install-recovery.json');
  const backup = join(paths.data, 'backups', id, 'plugin');
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: newer.version });
  mkdirSync(join(paths.installed, 'obsolete-nested', 'deep', 'locked-dir'), { recursive: true });
  writeFileSync(join(paths.installed, 'obsolete-nested', 'deep', 'unlocked.txt'), 'unlocked');
  writeFileSync(join(paths.installed, 'obsolete-nested', 'deep', 'locked-dir', 'locked.txt'), 'locked');
  writeFileSync(join(paths.installed, 'obsolete-nested', 'locked-inner-file.txt'), 'locked-inner');
  writeFileSync(join(paths.installed, 'obsolete-locked-file.txt'), 'locked');
  mkdirSync(join(paths.installed, 'obsolete-unlocked'), { recursive: true });
  writeFileSync(join(paths.installed, 'obsolete-unlocked', 'old.txt'), 'old');
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: older.version });
  writeFileSync(join(backup, 'previous.txt'), 'previous');
  atomicJson(marker, {
    id,
    previous: { enabled: true },
    replacement: 'in-place',
    hadInstallation: true,
    phase: 'verifying'
  });

  const lockedFile = join(paths.installed, 'obsolete-locked-file.txt');
  const lockedInnerFile = join(paths.installed, 'obsolete-nested', 'locked-inner-file.txt');
  const lockedNestedFile = join(paths.installed, 'obsolete-nested', 'deep', 'locked-dir', 'locked.txt');
  const lockedNestedDir = join(paths.installed, 'obsolete-nested', 'deep');
  const lockedOuterDir = join(paths.installed, 'obsolete-nested');
  const nativeUnlink = fs.unlinkSync;
  const nativeRmdir = fs.rmdirSync;
  const unlinkCalls = [];
  const unlinkMock = t.mock.method(fs, 'unlinkSync', target => {
    unlinkCalls.push(target);
    if (target === lockedFile) throw Object.assign(Error('locked file EBUSY'), { code: 'EBUSY' });
    if (target === lockedInnerFile) throw Object.assign(Error('locked file EPERM'), { code: 'EPERM' });
    if (target === lockedNestedFile) throw Object.assign(Error('locked file EBUSY'), { code: 'EBUSY' });
    return nativeUnlink(target);
  });
  const rmdirMock = t.mock.method(fs, 'rmdirSync', target => {
    if (target === lockedNestedDir || target === lockedOuterDir) {
      throw Object.assign(Error('directory not empty'), { code: 'ENOTEMPTY' });
    }
    return nativeRmdir(target);
  });
  syncBuiltinESMExports();
  try {
    assert.equal(await recoverInterruptedInstall(paths, { stop: async () => {} }), true);
    assert.equal(existsSync(marker), false);
    assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, older.version);
    assert.equal(readFileSync(join(paths.installed, 'previous.txt'), 'utf8'), 'previous');
    assert.equal(existsSync(join(paths.installed, 'obsolete-unlocked')), false);
    assert.equal(existsSync(join(paths.installed, 'obsolete-nested', 'deep', 'unlocked.txt')), false);
    assert.equal(existsSync(lockedFile), true);
    assert.equal(existsSync(lockedInnerFile), true);
    assert.equal(existsSync(lockedNestedFile), true);
    assert.ok(unlinkCalls.filter(target => target === lockedFile).length >= 3, 'locked unlink must be retried before tolerating persistent locks');
  } finally {
    unlinkMock.mock.restore();
    rmdirMock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('Issue #682: in-place synchronize prune still rethrows non-retryable unlink errors', async t => {
  const s = sandbox();
  t.after(s.clean);
  const paths = maintenancePaths(s.home);
  const id = '11111111-2222-3333-4444-555555555555';
  const marker = join(paths.data, 'install-recovery.json');
  const backup = join(paths.data, 'backups', id, 'plugin');
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: newer.version });
  writeFileSync(join(paths.installed, 'obsolete-bad.txt'), 'bad');
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: older.version });
  atomicJson(marker, {
    id,
    previous: { enabled: true },
    replacement: 'in-place',
    hadInstallation: true,
    phase: 'verifying'
  });
  const badFile = join(paths.installed, 'obsolete-bad.txt');
  const nativeUnlink = fs.unlinkSync;
  const unlinkMock = t.mock.method(fs, 'unlinkSync', target => {
    if (target === badFile) throw Object.assign(Error('io failure'), { code: 'EIO' });
    return nativeUnlink(target);
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(
      () => recoverInterruptedInstall(paths, { stop: async () => {} }),
      error => error?.code === 'EIO'
    );
    assert.equal(existsSync(marker), true);
  } finally {
    unlinkMock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('Issue #693: host-managed sidecar defers interrupted-install rollback without touching config.json, but still clears verified markers in-process', async t => {
  t.after(() => markHostManagedSidecar(false));
  for (const scenario of ['verifying', 'replacing', 'verified']) {
    await t.test(scenario, async t => {
      const s = sandbox();
      t.after(s.clean);
      const paths = maintenancePaths(s.home);
      const id = '11111111-2222-3333-4444-555555555555';
      const marker = join(paths.data, 'install-recovery.json');
      const backup = join(paths.data, 'backups', id, 'plugin');
      const candidate = { name: 'agy-powertools', version: newer.version };
      const previous = { enabled: true, keep: 'previous' };
      const registration = { other: { enabled: true }, 'agy-powertools': { enabled: true, keep: 'candidate' } };
      atomicJson(paths.config, { plugins: registration });
      atomicJson(join(paths.installed, 'plugin.json'), candidate);
      writeFileSync(join(paths.installed, 'candidate.txt'), 'candidate');
      atomicJson(join(backup, 'plugin.json'), { ...candidate, version: older.version });
      writeFileSync(join(backup, 'previous.txt'), 'previous');
      atomicJson(marker, { id, previous, replacement: 'directory', hadInstallation: true, phase: scenario });
      assert.equal(isHostManagedSidecar(paths), false);
      const configBefore = readFileSync(paths.config, 'utf8');
      const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw Error('host-managed sidecar must not call stopRuntimes before serveRuntime'); });

      markHostManagedSidecar(true);
      assert.equal(isHostManagedSidecar(paths), true);
      try {
        assert.equal(await recoverInterruptedInstall(paths), false);
      } finally {
        markHostManagedSidecar(false);
      }
      assert.equal(fetchMock.mock.callCount(), 0);
      assert.equal(readFileSync(paths.config, 'utf8'), configBefore);
      assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
      assert.equal(JSON.parse(readFileSync(paths.config, 'utf8')).plugins['agy-powertools'].enabled, true);
      if (scenario === 'verified') {
        assert.equal(existsSync(marker), false);
        assert.deepEqual(JSON.parse(readFileSync(paths.config, 'utf8')).plugins, registration);
        assert.deepEqual(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')), candidate);
        assert.equal(existsSync(join(paths.installed, 'candidate.txt')), true);
      } else {
        assert.equal(existsSync(marker), true);
        const pending = inspectPendingInstallRecovery(paths);
        assert.equal(pending.exists, true);
        assert.equal(pending.phase, scenario);
        assert.equal(pending.needsRollback, true);
        const logicalPending = inspectPendingInstallRecovery(installationPaths(s.home));
        assert.equal(logicalPending.exists, true);
        assert.equal(logicalPending.needsRollback, true);
        assert.equal(JSON.parse(readFileSync(join(paths.installed, 'plugin.json'), 'utf8')).version, newer.version);
        assert.equal(existsSync(join(paths.installed, 'candidate.txt')), true);
      }
    });
  }
});

test('Issue #693: runtime records for the current pid still identify a host-managed sidecar without the process flag', async t => {
  const s = sandbox();
  t.after(s.clean);
  t.after(() => markHostManagedSidecar(false));
  const paths = maintenancePaths(s.home);
  const runtime = join(paths.data, 'runtime');
  assert.equal(isHostManagedSidecar(paths), false);
  atomicJson(join(runtime, `${process.pid}-aced.json`), { id: 'agy-powertools', version: older.version, port: 45679, token: 'a'.repeat(48) });
  assert.equal(isHostManagedSidecar(paths), true);
  const id = '11111111-2222-3333-4444-555555555555';
  const marker = join(paths.data, 'install-recovery.json');
  const backup = join(paths.data, 'backups', id, 'plugin');
  atomicJson(paths.config, { plugins: { 'agy-powertools': { enabled: true } } });
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: newer.version });
  atomicJson(join(backup, 'plugin.json'), { name: 'agy-powertools', version: older.version });
  atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'replacing' });
  const configBefore = readFileSync(paths.config, 'utf8');
  assert.equal(await recoverInterruptedInstall(paths), false);
  assert.equal(readFileSync(paths.config, 'utf8'), configBefore);
  assert.equal(existsSync(marker), true);
  assert.equal(existsSync(join(paths.data, 'maintenance.lock')), false);
});

test('Issue #693: maintenance lock helper detects live owners and ignores stale or missing locks', async t => {
  const s = sandbox();
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
  await new Promise((resolveSpawn, rejectSpawn) => {
    child.once('spawn', resolveSpawn);
    child.once('error', rejectSpawn);
  });
  t.after(async () => {
    const exited = new Promise(resolveExit => child.once('exit', resolveExit));
    child.kill();
    await exited;
    s.clean();
  });
  const paths = maintenancePaths(s.home);
  assert.equal(isMaintenanceLockBusy(paths), false);
  const lockPath = join(paths.data, 'maintenance.lock');
  atomicJson(lockPath, { pid: child.pid, nonce: 'live-owner', startedAt: Date.now() });
  assert.equal(isMaintenanceLockBusy(paths), true);
  atomicJson(lockPath, { pid: 999999999, nonce: 'dead-owner', startedAt: Date.now() });
  assert.equal(isMaintenanceLockBusy(paths), false);
  atomicJson(lockPath, { pid: child.pid, nonce: 'expired-owner', startedAt: Date.now() - 20 * 60 * 1000 });
  assert.equal(isMaintenanceLockBusy(paths), false);
});

test('PR #695 audit: inspectPendingInstallRecovery validates marker structure and missing backups cleanly', async t => {
  const s = sandbox();
  t.after(s.clean);
  const paths = maintenancePaths(s.home);
  const marker = join(paths.data, 'install-recovery.json');
  const id = '11111111-2222-3333-4444-555555555555';

  // Missing marker
  assert.deepEqual(inspectPendingInstallRecovery(paths), {
    exists: false, valid: true, recoverable: false, phase: null, id: null, markerKey: null, reason: null, needsRollback: false
  });

  // Malformed JSON syntax
  mkdirSync(paths.data, { recursive: true });
  writeFileSync(marker, '{broken json');
  let pending = inspectPendingInstallRecovery(paths);
  assert.equal(pending.exists, true);
  assert.equal(pending.valid, false);
  assert.equal(pending.recoverable, false);
  assert.equal(pending.needsRollback, false);
  assert.equal(pending.reason, 'malformed');

  // Missing required fields / bad id / bad replacement / bad phase
  for (const invalidRecord of [
    null,
    [],
    { phase: 'verifying' },
    { id: 'not-a-uuid', replacement: 'directory', hadInstallation: true, phase: 'verifying' },
    { id, replacement: 'unknown', hadInstallation: true, phase: 'verifying' },
    { id, replacement: 'directory', hadInstallation: 'yes', phase: 'verifying' },
    { id, replacement: 'directory', hadInstallation: true, phase: 'corrupt-phase' }
  ]) {
    atomicJson(marker, invalidRecord);
    pending = inspectPendingInstallRecovery(paths);
    assert.equal(pending.exists, true);
    assert.equal(pending.valid, false);
    assert.equal(pending.recoverable, false);
    assert.equal(pending.needsRollback, false);
    assert.equal(pending.reason, 'malformed');
  }

  // Valid verifying marker with missing backup (hadInstallation: true)
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: newer.version });
  atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'verifying' });
  pending = inspectPendingInstallRecovery(paths);
  assert.equal(pending.exists, true);
  assert.equal(pending.valid, true);
  assert.equal(pending.recoverable, false);
  assert.equal(pending.needsRollback, false);
  assert.equal(pending.reason, 'missing-backup');

  // Valid replacing marker with missing backup AND missing installed dir
  rmSync(paths.installed, { recursive: true, force: true });
  atomicJson(marker, { id, previous: { enabled: true }, replacement: 'directory', hadInstallation: true, phase: 'replacing' });
  pending = inspectPendingInstallRecovery(paths);
  assert.equal(pending.exists, true);
  assert.equal(pending.valid, true);
  assert.equal(pending.recoverable, false);
  assert.equal(pending.needsRollback, false);
  assert.equal(pending.reason, 'missing-backup');

  // Valid replacing marker before backup was moved (installed dir still present) IS recoverable
  atomicJson(join(paths.installed, 'plugin.json'), { name: 'agy-powertools', version: older.version });
  pending = inspectPendingInstallRecovery(paths);
  assert.equal(pending.exists, true);
  assert.equal(pending.valid, true);
  assert.equal(pending.recoverable, true);
  assert.equal(pending.needsRollback, true);
  assert.equal(pending.reason, null);

  // Fresh install (hadInstallation: false) without backup IS recoverable
  atomicJson(marker, { id, previous: undefined, replacement: 'directory', hadInstallation: false, phase: 'verifying' });
  pending = inspectPendingInstallRecovery(paths);
  assert.equal(pending.exists, true);
  assert.equal(pending.valid, true);
  assert.equal(pending.recoverable, true);
  assert.equal(pending.needsRollback, true);
  assert.equal(pending.reason, null);
});

test('installPlugin rotates UUID backups keeping 3 newest and preserves non-UUID backup folders', async () => {
  const s = sandbox();
  try {
    const manualDir = join(s.paths.data, 'backups', 'rollback-from-2.19.19-20261206');
    mkdirSync(join(manualDir, 'plugin'), { recursive: true });
    atomicJson(join(manualDir, 'plugin', 'plugin.json'), { name: 'agy-powertools' });

    const seen = [];
    for (let i = 0; i < 6; i++) {
      const res = await installPlugin({ bundle: older, home: s.home, stop, retainBackup: true });
      if (res.backup) {
        const id = res.backup.split(/[\\/]/).at(-2);
        seen.push(id);
        const ts = (Date.now() + i * 5000) / 1000;
        utimesSync(join(s.paths.data, 'backups', id), ts, ts);
      }
      await new Promise(r => setTimeout(r, 15));
    }
    assert.equal(seen.length, 5);
    const remaining = readdirSync(join(s.paths.data, 'backups')).sort();
    assert.ok(remaining.includes('rollback-from-2.19.19-20261206'), 'manual non-UUID backup must be preserved');
    const uuidRemaining = remaining.filter(name => name !== 'rollback-from-2.19.19-20261206');
    assert.equal(uuidRemaining.length, 3);
    assert.deepEqual(uuidRemaining.sort(), seen.slice(-3).sort());
  } finally {
    s.clean();
  }
});

test('operation lock falls back when exFAT reports EISDIR for hard links (#843)', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-exfat-lock-'));
  t.mock.method(fs, 'linkSync', () => { throw Object.assign(new Error('EISDIR: illegal operation on a directory, link'), { code: 'EISDIR' }); });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); rmSync(root, { recursive: true, force: true }); });
  mkdirSync(join(root, '.gemini'), { recursive: true });
  const paths = maintenancePaths(root);
  mkdirSync(paths.data, { recursive: true });
  const lock = join(paths.data, 'maintenance.lock');
  const owner = acquireOperationLock(paths, lock, 'busy', new Set());
  assert.equal(JSON.parse(readFileSync(lock, 'utf8')).nonce, owner.nonce);
  assert.deepEqual(readdirSync(paths.data), ['maintenance.lock']);
});
