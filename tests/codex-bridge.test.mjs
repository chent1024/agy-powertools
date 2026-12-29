import { estimateModelContextWindow } from '../lib/model-context.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  buildCodexChildEnv,
  buildCodexResumeCommand,
  clearCodexCaches,
  createCodexQuotaReader,
  parseCodexRolloutQuota,
  parseRolloutFileChangesChunk,
  CODEX_BINARY_CACHE_TTL_MS,
  CODEX_MODELS_CACHE_TTL_MS,
  detectCodexBinary,
  inferContextWindowLimit,
  isValidServiceTier,
  listCodexModels,
  normalizeCodexModelEntry,
  readCodexConfigDefaults,
  readCodexDesktopEnabledEfforts,
  readCodexModelsCache,
  readCodexRolloutContext,
  runCodexExec
} from '../lib/codex-bridge.mjs';
import { runCodexWorker } from '../lib/external-agent.mjs';

function makeTempDir(prefix = 'agy-codex-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return {
    dir,
    clean: () => rmSync(dir, { recursive: true, force: true })
  };
}

function makeFakeSpawnForNodeScript(scriptPath, expectedBin) {
  return (cmd, args, opts) => {
    assert.equal(cmd, expectedBin);
    assert.equal(opts?.shell, false);
    assert.equal(opts?.windowsHide, true);
    return spawn(process.execPath, [scriptPath, ...args], {
      ...opts,
      shell: false,
      windowsHide: true
    });
  };
}

test('detectCodexBinary probes PATH, MSIX, LOCALAPPDATA, macOS/Linux paths, enforces exit code 0, and respects the cache TTL', async () => {
  clearCodexCaches();
  let clock = 100_000;
  let probeCalls = 0;

  // 1. Strictly requires exit code 0: all probes failing must NEVER report available: true
  const noneRes = await detectCodexBinary({
    platform: 'win32',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', PATH: 'C:\\FakeBin' },
    now: () => clock,
    existsFn: p => p.endsWith('codex.exe'),
    execFn: async (cmd, args) => {
      probeCalls += 1;
      if (cmd === 'where.exe') return { ok: true, exitCode: 0, stdout: 'C:\\FakeBin\\codex.exe\r\n', stderr: '' };
      if (args[0] === '--version') return { ok: false, exitCode: 1, stdout: 'broken binary', stderr: 'crash' };
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(noneRes.available, false);
  assert.equal(noneRes.path, '');
  assert.equal(noneRes.version, '');
  assert.equal(noneRes.source, '');
  assert.equal(noneRes.fromPath, false);
  const callsAfterFirst = probeCalls;

  // Within the cache TTL, reuse the result without running any probes.
  clock += CODEX_BINARY_CACHE_TTL_MS - 1000;
  const cachedRes = await detectCodexBinary({
    platform: 'win32',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', PATH: 'C:\\FakeBin' },
    now: () => clock,
    existsFn: () => true,
    execFn: async () => {
      probeCalls += 1;
      return { ok: true, exitCode: 0, stdout: 'codex-cli 9.9.9\n', stderr: '' };
    }
  });
  assert.equal(cachedRes.available, false);
  assert.equal(probeCalls, callsAfterFirst);

  // force: true bypasses TTL cache -> finds Windows Store MSIX binary as codex-desktop
  const msixInstall = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.0.0';
  const msixExe = join(msixInstall, 'app', 'resources', 'codex.exe');
  const msixRes = await detectCodexBinary({
    force: true,
    platform: 'win32',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', PATH: 'C:\\FakeBin' },
    now: () => clock,
    existsFn: p => p === msixExe || p === join('C:\\FakeHome', '.codex'),
    execFn: async (cmd, args) => {
      if (cmd === 'where.exe') return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      if (cmd === 'powershell.exe') return { ok: true, exitCode: 0, stdout: `${msixInstall}\r\n`, stderr: '' };
      if (cmd === msixExe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.171.0-alpha.13.2\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(msixRes.available, true);
  assert.equal(msixRes.path, msixExe);
  assert.equal(msixRes.version, '0.171.0-alpha.13.2');
  assert.equal(msixRes.source, 'codex-desktop');
  assert.equal(msixRes.fromPath, false);
  assert.equal(msixRes.hasCodexHome, true);

  // After TTL expires -> re-probes and picks up LOCALAPPDATA desktop install
  clock += CODEX_BINARY_CACHE_TTL_MS + 1;
  const localDesktopExe = join('C:\\FakeLocal', 'Programs', 'Codex', 'resources', 'codex.exe');
  const localRes = await detectCodexBinary({
    platform: 'win32',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', PATH: 'C:\\FakeBin' },
    now: () => clock,
    existsFn: p => p === localDesktopExe,
    execFn: async (cmd, args) => {
      if (cmd === localDesktopExe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex 1.2.3\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(localRes.available, true);
  assert.equal(localRes.path, localDesktopExe);
  assert.equal(localRes.version, '1.2.3');
  assert.equal(localRes.source, 'codex-desktop');
  assert.equal(localRes.fromPath, false);

  // macOS Desktop bundle detection
  const macExe = '/Applications/Codex.app/Contents/Resources/codex';
  const macRes = await detectCodexBinary({
    force: true,
    platform: 'darwin',
    home: '/Users/tester',
    env: { PATH: '/usr/bin' },
    existsFn: p => p === macExe,
    execFn: async (cmd, args) => {
      if (cmd === 'which') return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      if (cmd === macExe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.99.0\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(macRes.available, true);
  assert.equal(macRes.path, macExe);
  assert.equal(macRes.source, 'codex-desktop');
  assert.equal(macRes.fromPath, false);

  // Linux PATH detection
  const linuxBin = '/usr/local/bin/codex';
  const linuxRes = await detectCodexBinary({
    force: true,
    platform: 'linux',
    home: '/home/tester',
    env: { PATH: '/usr/local/bin' },
    existsFn: () => false,
    execFn: async (cmd, args) => {
      if (cmd === 'which') return { ok: true, exitCode: 0, stdout: `${linuxBin}\n`, stderr: '' };
      if (cmd === linuxBin && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.88.1\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(linuxRes.available, true);
  assert.equal(linuxRes.path, linuxBin);
  assert.equal(linuxRes.source, 'codex-cli');
  assert.equal(linuxRes.fromPath, true);
});

test('detectCodexBinary finds the Microsoft Store binary after a 3.5 second Appx probe', async t => {
  clearCodexCaches();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tmp = makeTempDir();
  t.after(tmp.clean);
  const installLocation = join(tmp.dir, 'WindowsApps', 'OpenAI.Codex');
  const exe = join(installLocation, 'app', 'resources', 'codex.exe');
  const appxStarted = Promise.withResolvers();

  const pending = detectCodexBinary({
    platform: 'win32',
    home: tmp.dir,
    env: {},
    existsFn: path => path === exe,
    spawnFn: (cmd, args, opts) => {
      const child = makeIdleCodexChild();
      child.exitCode = null;
      const finish = (code, stdout = '') => {
        child.stdout.end(stdout);
        child.exitCode = code;
        child.emit('close', code);
      };
      if (cmd === 'powershell.exe') {
        assert.equal(opts.shell, false);
        assert.match(args.at(-1), /Get-AppxPackage -Name 'OpenAI\.Codex'/);
        setTimeout(() => finish(0, `${installLocation}\r\n`), 3_500);
        appxStarted.resolve();
      } else if (cmd === 'where.exe') {
        queueMicrotask(() => finish(1));
      } else {
        assert.equal(cmd, exe);
        assert.deepEqual(args, ['--version']);
        queueMicrotask(() => finish(0, 'codex-cli 0.171.0\n'));
      }
      return child;
    }
  });

  await Promise.race([appxStarted.promise, pending]);
  t.mock.timers.tick(3_500);
  const detected = await pending;
  assert.equal(detected.available, true);
  assert.equal(detected.path, exe);
  assert.equal(detected.source, 'codex-desktop');
});

test('listCodexModels reports Appx timeouts and retries when the short binary cache expires', async t => {
  clearCodexCaches();
  const tmp = makeTempDir();
  t.after(tmp.clean);
  let clock = 100_000;
  let appxCalls = 0;
  const opts = {
    platform: 'win32',
    home: tmp.dir,
    env: {},
    now: () => clock,
    existsFn: () => false,
    execFn: async (cmd, _args, { timeoutMs }) => {
      if (cmd === 'where.exe') return { ok: false, exitCode: 1, stdout: '' };
      assert.equal(cmd, 'powershell.exe');
      assert.equal(timeoutMs, 10_000);
      appxCalls += 1;
      return appxCalls === 1
        ? { ok: false, timedOut: true, stdout: '' }
        : { ok: true, exitCode: 0, stdout: '' };
    }
  };

  const timedOut = await listCodexModels(opts);
  assert.equal(timedOut.available, false);
  assert.equal(timedOut.statusCode, 'windows-store-detection-timeout');
  assert.equal(timedOut.statusMessage, 'Detection of Microsoft Store OpenAI Codex timed out. Try again shortly.');

  clock += 14_999;
  await assert.rejects(runCodexWorker({
    target: 'codex::default',
    prompt: 'Inspect workspace',
    cwd: tmp.dir,
    listCodexModelsFn: () => listCodexModels(opts)
  }), {
    code: 'codex-unavailable',
    message: timedOut.statusMessage
  });
  assert.deepEqual(await listCodexModels(opts), timedOut);
  assert.equal(appxCalls, 1);

  clock += 1;
  const retried = await listCodexModels(opts);
  assert.equal(appxCalls, 2);
  assert.equal(retried.available, false);
  assert.equal(retried.statusCode, undefined);
  assert.equal(retried.statusMessage, undefined);
});

test('detectCodexBinary caches a clean Appx no-match result for 120 seconds', async t => {
  clearCodexCaches();
  const tmp = makeTempDir();
  t.after(tmp.clean);
  let clock = 100_000;
  let appxCalls = 0;
  const opts = {
    platform: 'win32',
    home: tmp.dir,
    env: {},
    now: () => clock,
    existsFn: () => false,
    execFn: async cmd => {
      if (cmd === 'where.exe') return { ok: false, exitCode: 1, stdout: '' };
      assert.equal(cmd, 'powershell.exe');
      appxCalls += 1;
      return { ok: true, exitCode: 0, stdout: '' };
    }
  };

  const missing = await detectCodexBinary(opts);
  assert.equal(missing.available, false);
  assert.equal(missing.statusMessage, undefined);

  clock += 119_999;
  assert.deepEqual(await detectCodexBinary(opts), missing);
  assert.equal(appxCalls, 1);

  clock += 1;
  assert.deepEqual(await detectCodexBinary(opts), missing);
  assert.equal(appxCalls, 2);
});

test('detectCodexBinary resolves native codex.exe from Windows npm shims and APPDATA\\npm fallback without spawning .cmd shims', async () => {
  clearCodexCaches();
  const npmPrefix = 'D:\\npm-global';
  const nestedX64Exe = join(
    npmPrefix,
    'node_modules',
    '@openai',
    'codex',
    'node_modules',
    '@openai',
    'codex-win32-x64',
    'vendor',
    'x86_64-pc-windows-msvc',
    'bin',
    'codex.exe'
  );
  const probedCommands = [];
  const shimRes = await detectCodexBinary({
    force: true,
    platform: 'win32',
    arch: 'x64',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', APPDATA: 'C:\\FakeRoaming', PATH: npmPrefix },
    existsFn: p => p === nestedX64Exe || p === join('C:\\FakeHome', '.codex'),
    execFn: async (cmd, args) => {
      probedCommands.push(cmd);
      if (cmd === 'where.exe') {
        return { ok: true, exitCode: 0, stdout: `${npmPrefix}\\codex\r\n${npmPrefix}\\codex.cmd\r\n`, stderr: '' };
      }
      if (cmd === nestedX64Exe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.171.0\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(shimRes.available, true);
  assert.equal(shimRes.path, nestedX64Exe);
  assert.equal(shimRes.version, '0.171.0');
  assert.equal(shimRes.source, 'codex-cli');
  assert.equal(shimRes.fromPath, true);
  assert.equal(shimRes.hasCodexHome, true);
  assert.equal(probedCommands.includes(`${npmPrefix}\\codex`), false);
  assert.equal(probedCommands.includes(`${npmPrefix}\\codex.cmd`), false);
  assert.equal(probedCommands.includes('powershell.exe'), false);

  // Fallback to %APPDATA%\npm when where.exe finds nothing (hoisted arm64 layout)
  const hoistedArmExe = join(
    'C:\\FakeRoaming',
    'npm',
    'node_modules',
    '@openai',
    'codex-win32-arm64',
    'vendor',
    'aarch64-pc-windows-msvc',
    'bin',
    'codex.exe'
  );
  const appDataRes = await detectCodexBinary({
    force: true,
    platform: 'win32',
    arch: 'arm64',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', APPDATA: 'C:\\FakeRoaming', PATH: 'C:\\Windows\\System32' },
    existsFn: p => p === hoistedArmExe,
    execFn: async (cmd, args) => {
      if (cmd === hoistedArmExe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.172.0\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(appDataRes.available, true);
  assert.equal(appDataRes.path, hoistedArmExe);
  assert.equal(appDataRes.version, '0.172.0');
  assert.equal(appDataRes.source, 'codex-cli');
  assert.equal(appDataRes.fromPath, false);

  // Legacy @openai/codex/vendor/<triple>/bin/codex.exe layout from PATH shim
  const legacyX64Exe = join(
    npmPrefix,
    'node_modules',
    '@openai',
    'codex',
    'vendor',
    'x86_64-pc-windows-msvc',
    'bin',
    'codex.exe'
  );
  const legacyRes = await detectCodexBinary({
    force: true,
    platform: 'win32',
    arch: 'x64',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', APPDATA: 'C:\\FakeRoaming', PATH: npmPrefix },
    existsFn: p => p === legacyX64Exe,
    execFn: async (cmd, args) => {
      if (cmd === 'where.exe') {
        return { ok: true, exitCode: 0, stdout: `${npmPrefix}\\codex.cmd\r\n`, stderr: '' };
      }
      if (cmd === legacyX64Exe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.160.0\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(legacyRes.available, true);
  assert.equal(legacyRes.path, legacyX64Exe);
  assert.equal(legacyRes.version, '0.160.0');
  assert.equal(legacyRes.source, 'codex-cli');
  assert.equal(legacyRes.fromPath, true);
});

test('detectCodexBinary and listCodexModels surface an actionable status when Windows Store OpenAI.Codex fails with EACCES/Access is denied', async () => {
  clearCodexCaches();
  const msixInstall = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0';
  const msixExe = join(msixInstall, 'app', 'resources', 'codex.exe');

  // 1. Only Microsoft Store OpenAI.Codex is found and spawn emits EACCES
  const blockedModels = await listCodexModels({
    force: true,
    platform: 'win32',
    arch: 'x64',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', APPDATA: 'C:\\FakeRoaming', PATH: 'C:\\Windows\\System32' },
    existsFn: p => p === msixExe || p === join('C:\\FakeHome', '.codex'),
    spawnFn: cmd => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.exitCode = null;
      child.killed = false;
      child.kill = () => { child.killed = true; };
      queueMicrotask(() => {
        if (cmd === 'where.exe') {
          child.exitCode = 1;
          child.emit('close', 1);
          return;
        }
        if (cmd === 'powershell.exe') {
          child.stdout.end(`${msixInstall}\r\n`);
          child.stderr.end();
          child.exitCode = 0;
          child.emit('close', 0);
          return;
        }
        if (cmd === msixExe) {
          const err = new Error(`spawn ${msixExe} EACCES`);
          err.code = 'EACCES';
          child.emit('error', err);
          return;
        }
        child.exitCode = 1;
        child.emit('close', 1);
      });
      return child;
    }
  });
  assert.equal(blockedModels.available, false);
  assert.equal(blockedModels.catalogSource, '');
  assert.equal(blockedModels.hasCodexHome, true);
  assert.equal(blockedModels.statusCode, 'windows-store-access-denied');
  assert.equal(blockedModels.blockedPath, msixExe);
  assert.match(blockedModels.statusMessage, /WindowsApps/i);
  assert.match(blockedModels.statusMessage, /npm install -g @openai\/codex/i);

  // 2. Store OpenAI.Codex fails with "Access is denied" in stderr, but %APPDATA%\npm has working native codex.exe
  const appDataExe = join(
    'C:\\FakeRoaming',
    'npm',
    'node_modules',
    '@openai',
    'codex',
    'node_modules',
    '@openai',
    'codex-win32-x64',
    'vendor',
    'x86_64-pc-windows-msvc',
    'bin',
    'codex.exe'
  );
  const recovered = await detectCodexBinary({
    force: true,
    platform: 'win32',
    arch: 'x64',
    home: 'C:\\FakeHome',
    env: { LOCALAPPDATA: 'C:\\FakeLocal', APPDATA: 'C:\\FakeRoaming', PATH: 'C:\\Windows\\System32' },
    existsFn: p => p === msixExe || p === appDataExe,
    execFn: async (cmd, args) => {
      if (cmd === 'where.exe') return { ok: false, exitCode: 1, stdout: '', stderr: '' };
      if (cmd === 'powershell.exe') return { ok: true, exitCode: 0, stdout: `${msixInstall}\r\n`, stderr: '' };
      if (cmd === msixExe && args[0] === '--version') {
        return { ok: false, exitCode: 1, stdout: '', stderr: "Program 'codex.exe' failed to run: Access is denied" };
      }
      if (cmd === appDataExe && args[0] === '--version') {
        return { ok: true, exitCode: 0, stdout: 'codex-cli 0.171.0\n', stderr: '' };
      }
      return { ok: false, exitCode: 1, stdout: '', stderr: '' };
    }
  });
  assert.equal(recovered.available, true);
  assert.equal(recovered.path, appDataExe);
  assert.equal(recovered.source, 'codex-cli');
  assert.equal(recovered.statusCode, undefined);
  assert.equal(recovered.statusMessage, undefined);
  assert.equal(recovered.blockedPath, undefined);
});

test('readCodexConfigDefaults reads only top-level model, model_reasoning_effort, service_tier, and model_context_window before any [section]', () => {
  const sampleToml = [
    '# Codex config',
    'api_key = "sk-top-secret-must-never-be-read"',
    'openai_base_url = "https://secret.example.com/v1"',
    'model = "cpa/GPT-6.2-Astra" # keep exact case',
    'model_reasoning_effort = "xhigh"',
    'service_tier = "priority" # speed tier',
    'model_context_window = 500_000 # 500k context',
    '',
    '[profiles.other]',
    'model = "should-not-override"',
    'model_reasoning_effort = "low"',
    'service_tier = "flex"',
    'model_context_window = 128000',
    '',
    '[model_providers.custom]',
    'bearer_token = "tok-secret"'
  ].join('\n');

  const parsed = readCodexConfigDefaults({
    home: '/fake/home',
    env: {},
    existsFn: p => p.endsWith('config.toml'),
    readFileFn: () => sampleToml
  });

  assert.deepEqual(parsed, {
    model: 'cpa/GPT-6.2-Astra',
    reasoningEffort: 'xhigh',
    serviceTier: 'priority',
    contextWindow: 500000
  });
  assert.equal(Object.keys(parsed).length, 4);
  assert.equal(JSON.stringify(parsed).includes('sk-top-secret'), false);
  assert.equal(JSON.stringify(parsed).includes('secret.example.com'), false);
});

test('readCodexDesktopEnabledEfforts reads the desktop table only and preserves valid single-line efforts', () => {
  const codexHome = join('custom', 'codex');
  const opts = {
    env: { CODEX_HOME: codexHome },
    existsFn: path => path === join(codexHome, 'config.toml'),
    readFileFn: () => [
      '\uFEFFenabled-reasoning-efforts = ["top-level"]',
      '[desktop.other]',
      'enabled-reasoning-efforts = ["nested"]',
      '[desktop] # desktop options',
      `enabled-reasoning-efforts = ["low", 'high', "low", "with space", 42, ""]`,
      '[other]',
      'enabled-reasoning-efforts = ["other"]'
    ].join('\r\n')
  };
  assert.deepEqual(readCodexDesktopEnabledEfforts(opts), ['low', 'high']);
});

test('readCodexDesktopEnabledEfforts supports multiline arrays and rejects missing, unreadable, or broken values', () => {
  const opts = { env: {}, existsFn: () => true };
  for (const close of ['"xhigh", ] # close', '"xhigh",\n] # close']) {
    const content = [
      '\uFEFF[desktop]',
      'enabled-reasoning-efforts = [ # open',
      '  "low", # a comment with a ] and ,',
      '  "invalid,]#effort",',
      "  'low',",
      close
    ].join('\n');
    assert.deepEqual(readCodexDesktopEnabledEfforts({ ...opts, readFileFn: () => content }), ['low', 'xhigh']);
  }

  for (const content of [
    '[other]\nenabled-reasoning-efforts = ["high"]',
    '[desktop]\nenabled-reasoning-efforts = "high"',
    '[desktop]\nenabled-reasoning-efforts = ["low" "high"]',
    '[desktop]\nenabled-reasoning-efforts = ["low\n"]',
    '[desktop]\nenabled-reasoning-efforts = [\n"low",\n[other]\n"high"]'
  ]) {
    assert.deepEqual(readCodexDesktopEnabledEfforts({ ...opts, readFileFn: () => content }), []);
  }
  assert.deepEqual(readCodexDesktopEnabledEfforts({ ...opts, existsFn: () => false }), []);
  assert.deepEqual(readCodexDesktopEnabledEfforts({
    ...opts,
    readFileFn: () => { throw new Error('unreadable'); }
  }), []);
});

test('readCodexModelsCache normalizes all supported JSON shapes and filters hidden and duplicate entries', () => {
  const entries = [
    null,
    { slug: 'hidden-flag', hidden: true },
    { slug: 'hidden-by-visibility', visibility: 'hide' },
    { slug: 'also-hidden', visibility: 'hidden' },
    { slug: 'Custom', display_name: 'First', visibility: 'list' },
    { id: 'Custom', displayName: 'Duplicate' },
    { model: 'custom' },
    { slug: '-invalid' }
  ];
  const opts = { env: {}, existsFn: () => true };
  for (const data of [{ models: entries }, { data: entries }, entries]) {
    const result = readCodexModelsCache({ ...opts, readFileFn: () => JSON.stringify(data) });
    assert.equal(result.ok, true);
    assert.deepEqual(result.models.map(m => [m.model, m.displayName]), [['Custom', 'First'], ['custom', 'custom']]);
  }
  for (const raw of ['{"models":', '{"models":[]}', '{"models":[{"slug":"hidden","hidden":true}]}']) {
    assert.deepEqual(readCodexModelsCache({ ...opts, readFileFn: () => raw }), { ok: false, models: [] });
  }
});

test('readCodexModelsCache enforces the 4 MiB limit before and after reading', () => {
  const tmp = makeTempDir('agy-codex-cache-cap-');
  try {
    const cachePath = join(tmp.dir, 'models_cache.json');
    const maxBytes = 4 * 1024 * 1024;
    const json = '[{"slug":"model"}]';
    const atLimit = json.padEnd(maxBytes);
    const overLimit = atLimit + ' ';
    const empty = { ok: false, models: [] };
    const opts = { env: { CODEX_HOME: tmp.dir } };

    assert.deepEqual(readCodexModelsCache(opts), empty);
    writeFileSync(cachePath, atLimit);
    assert.equal(readCodexModelsCache(opts).ok, true);
    writeFileSync(cachePath, overLimit);
    assert.deepEqual(readCodexModelsCache(opts), empty);

    let reads = 0;
    const readFileFn = () => { reads += 1; return json; };
    const statFn = path => {
      assert.equal(path, cachePath);
      return { size: maxBytes + 1 };
    };
    assert.deepEqual(readCodexModelsCache({ ...opts, readFileFn, statFn }), empty);
    assert.deepEqual(readCodexModelsCache({
      ...opts,
      readFileFn,
      statFn: () => { throw new Error('stat failed'); }
    }), empty);
    assert.equal(reads, 0);

    const mockOpts = { ...opts, existsFn: () => true };
    assert.equal(readCodexModelsCache({ ...mockOpts, readFileFn }).ok, true);
    assert.deepEqual(readCodexModelsCache({ ...mockOpts, readFileFn: () => overLimit }), empty);
    const multibyte = JSON.stringify([{ slug: 'model', description: 'é'.repeat(maxBytes / 2) }]);
    assert.deepEqual(readCodexModelsCache({ ...mockOpts, readFileFn: () => multibyte }), empty);
  } finally {
    tmp.clean();
  }
});

test('listCodexModels queries app-server JSON-RPC over stdio preserving exact case-sensitive slugs, dynamic reasoning efforts, scrubbed env, and the full cache TTL', async () => {
  clearCodexCaches();
  const tmp = makeTempDir('agy-codex-appserver-');
  try {
    const fakeCodexScript = join(tmp.dir, 'mock-codex.mjs');
    const markerFile = join(tmp.dir, 'env-check.json');
    writeFileSync(fakeCodexScript, `
      import { writeFileSync } from 'node:fs';
      const args = process.argv.slice(2);
      if (args[0] === 'app-server') {
        writeFileSync(${JSON.stringify(markerFile)}, JSON.stringify({
          threadId: process.env.CODEX_THREAD_ID ?? null,
          sessionId: process.env.CODEX_SESSION_ID ?? null,
          noColor: process.env.NO_COLOR ?? null,
          args
        }));
        let buf = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', chunk => {
          buf += chunk;
          const lines = buf.split(/\\r?\\n/);
          buf = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            const msg = JSON.parse(line);
            if (msg.id === 1 && msg.method === 'initialize') {
              process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { serverInfo: { name: 'codex-mock' } } }) + '\\n');
            } else if (msg.id === 2 && msg.method === 'model/list') {
              process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                result: {
                  data: [
                    {
                      id: 'cpa/gpt-6.2-astra',
                      model: 'cpa/gpt-6.2-astra',
                      displayName: 'CPA Astra Lower',
                      description: 'Exact case lowercase',
                      isDefault: false,
                      defaultReasoningEffort: 'xhigh',
                      supportedReasoningEfforts: [
                        { reasoningEffort: 'none', description: 'No reasoning' },
                        { reasoningEffort: 'minimal', description: 'Minimal' },
                        { reasoningEffort: 'low', description: 'Low' },
                        { reasoningEffort: 'medium', description: 'Medium' },
                        { reasoningEffort: 'high', description: 'High' },
                        { reasoningEffort: 'xhigh', description: 'Extra high' },
                        { reasoningEffort: 'max', description: 'Maximum' },
                        { reasoningEffort: 'ultra', description: 'Ultra delegation' }
                      ],
                      contextWindow: 500000
                    },
                    {
                      id: 'cpa/GPT-6.2-Astra',
                      model: 'cpa/GPT-6.2-Astra',
                      displayName: 'CPA Astra MixedCase',
                      description: 'Case-sensitive distinct slug',
                      isDefault: true,
                      defaultReasoningEffort: 'ultra',
                      supportedReasoningEfforts: ['low', 'ultra'],
                      modelContextWindow: 258400
                    },
                    {
                      id: 'fast-no-effort',
                      model: 'fast-no-effort',
                      displayName: 'Fast Non-Reasoning',
                      supportedReasoningEfforts: []
                    }
                  ]
                }
              }) + '\\n');
            } else if (msg.id === 3 && msg.method === 'config/read') {
              process.stdout.write(JSON.stringify({
                jsonrpc: '2.0',
                id: 3,
                result: {
                  config: {
                    model: 'cpa/GPT-6.2-Astra',
                    model_reasoning_effort: 'ultra',
                    model_context_window: 500000,
                    openai_api_key: 'sk-must-not-leak'
                  }
                }
              }) + '\\n');
            }
          }
        });
        process.stdin.on('end', () => process.exit(0));
      } else {
        process.exit(1);
      }
    `, 'utf8');

    const fakeBin = join(tmp.dir, 'codex-bin');
    let clock = 500_000;
    let spawnCount = 0;
    const baseSpawn = makeFakeSpawnForNodeScript(fakeCodexScript, fakeBin);
    const countingSpawn = (...args) => {
      spawnCount += 1;
      return baseSpawn(...args);
    };

    const res = await listCodexModels({
      home: tmp.dir,
      env: {
        ...process.env,
        CODEX_THREAD_ID: 'leak-thread-id',
        CODEX_SESSION_ID: 'leak-session-id'
      },
      now: () => clock,
      spawnFn: countingSpawn,
      detectFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-desktop',
        fromPath: false,
        hasCodexHome: true
      })
    });

    assert.equal(res.available, true);
    assert.equal(res.version, '0.171.0');
    assert.equal(res.source, 'codex-desktop');
    assert.equal(res.catalogSource, 'app-server');
    assert.equal(res.defaultModel, 'cpa/GPT-6.2-Astra');
    assert.equal(res.defaultEffort, 'ultra');
    assert.equal(res.defaultContextWindow, 500000);
    assert.equal(res.models.length, 3);
    assert.equal(res.models[0].model, 'cpa/gpt-6.2-astra');
    assert.equal(res.models[1].model, 'cpa/GPT-6.2-Astra');
    assert.deepEqual(
      res.models[0].supportedReasoningEfforts.map(e => e.reasoningEffort),
      ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']
    );
    assert.deepEqual(
      res.models[1].supportedReasoningEfforts.map(e => e.reasoningEffort),
      ['low', 'ultra']
    );
    assert.deepEqual(res.models[2].supportedReasoningEfforts, []);
    assert.equal(res.models[0].contextWindow, 500000);
    assert.equal(res.models[1].contextWindow, 258400);
    assert.equal(res.models[2].contextWindow, null);
    assert.equal(JSON.stringify(res).includes('sk-must-not-leak'), false);

    // Verify child env scrubbing
    const envRecorded = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(markerFile, 'utf8')));
    assert.equal(envRecorded.threadId, null);
    assert.equal(envRecorded.sessionId, null);
    assert.equal(envRecorded.noColor, '1');
    assert.equal(spawnCount, 1);

    // Cached within the full TTL.
    clock += CODEX_MODELS_CACHE_TTL_MS - 1000;
    const cached = await listCodexModels({
      home: tmp.dir,
      env: process.env,
      now: () => clock,
      spawnFn: countingSpawn,
      detectFn: async () => ({ available: true, path: fakeBin, version: '0.171.0', source: 'codex-desktop', fromPath: false, hasCodexHome: true })
    });
    assert.equal(cached.models.length, 3);
    assert.equal(cached.catalogSource, 'app-server');
    assert.equal(spawnCount, 1);

    // force: true refreshes
    await listCodexModels({
      force: true,
      home: tmp.dir,
      env: process.env,
      now: () => clock,
      spawnFn: countingSpawn,
      detectFn: async () => ({ available: true, path: fakeBin, version: '0.171.0', source: 'codex-desktop', fromPath: false, hasCodexHome: true })
    });
    assert.equal(spawnCount, 2);
  } finally {
    tmp.clean();
  }
});

test('listCodexModels falls back to debug models and then config.toml static default when dynamic probes fail', async () => {
  clearCodexCaches();
  const tmp = makeTempDir('agy-codex-fallback-');
  try {
    const failingScript = join(tmp.dir, 'fail-appserver.mjs');
    writeFileSync(failingScript, `
      const args = process.argv.slice(2);
      if (args[0] === 'app-server') process.exit(1);
      if (args[0] === 'debug' && args[1] === 'models') {
        process.stdout.write(JSON.stringify({
          models: [
            {
              slug: 'cpa/gpt-6.2-astra',
              display_name: 'GPT-6.2-Astra',
              description: 'From debug models',
              default_reasoning_level: 'high',
              supported_reasoning_levels: [
                { effort: 'low', description: 'Fast' },
                { effort: 'max', description: 'Deep' },
                { effort: 'ultra', description: 'Delegated' }
              ],
              context_window: 500000,
              visibility: 'list'
            },
            {
              slug: 'hidden-internal',
              display_name: 'Hidden',
              visibility: 'hide'
            }
          ]
        }));
        process.exit(0);
      }
      process.exit(1);
    `, 'utf8');

    const fakeBin = join(tmp.dir, 'codex-fallback');
    const codexHome = join(tmp.dir, '.codex');
    const env = { ...process.env, CODEX_HOME: codexHome };
    const cachePath = join(codexHome, 'models_cache.json');
    mkdirSync(codexHome);
    writeFileSync(cachePath, JSON.stringify({ models: [{ slug: 'cached-model' }] }));
    const fallbackRes = await listCodexModels({
      force: true,
      home: tmp.dir,
      env,
      spawnFn: makeFakeSpawnForNodeScript(failingScript, fakeBin),
      detectFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-cli',
        fromPath: true,
        hasCodexHome: false
      })
    });

    assert.equal(fallbackRes.available, true);
    assert.equal(fallbackRes.catalogSource, 'debug-models');
    assert.equal(fallbackRes.models.length, 1);
    assert.equal(fallbackRes.models[0].model, 'cpa/gpt-6.2-astra');
    assert.equal(fallbackRes.models[0].displayName, 'GPT-6.2-Astra');
    assert.equal(fallbackRes.models[0].defaultReasoningEffort, 'high');
    assert.deepEqual(
      fallbackRes.models[0].supportedReasoningEfforts.map(e => e.reasoningEffort),
      ['low', 'max', 'ultra']
    );
    assert.equal(fallbackRes.models[0].contextWindow, 500000);

    rmSync(cachePath);
    writeFileSync(join(codexHome, 'config.toml'), [
      'model = "cpa/Custom-Static-Model"',
      'model_reasoning_effort = "max"',
      'model_context_window = 300000',
      '[desktop]',
      'enabled-reasoning-efforts = ["low", "max"]'
    ].join('\n'));
    const deadScript = join(tmp.dir, 'dead.mjs');
    writeFileSync(deadScript, 'process.exit(1);', 'utf8');
    const staticRes = await listCodexModels({
      force: true,
      home: tmp.dir,
      env,
      spawnFn: makeFakeSpawnForNodeScript(deadScript, fakeBin),
      detectFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-cli',
        fromPath: true,
        hasCodexHome: true
      })
    });
    assert.equal(staticRes.available, true);
    assert.equal(staticRes.catalogSource, 'config-toml');
    assert.equal(staticRes.defaultModel, 'cpa/Custom-Static-Model');
    assert.equal(staticRes.defaultEffort, 'max');
    assert.equal(staticRes.defaultContextWindow, 300000);
    assert.equal(staticRes.models.length, 1);
    assert.equal(staticRes.models[0].model, 'cpa/Custom-Static-Model');
    assert.equal(staticRes.models[0].isDefault, true);
    assert.deepEqual(staticRes.models[0].supportedReasoningEfforts, [
      { reasoningEffort: 'low', description: '' },
      { reasoningEffort: 'max', description: '' }
    ]);
  } finally {
    tmp.clean();
  }
});

test('listCodexModels refreshes a config fallback after 15s and uses the full TTL for models_cache.json', async () => {
  clearCodexCaches();
  const tmp = makeTempDir('agy-codex-local-catalog-');
  try {
    const cachePath = join(tmp.dir, 'models_cache.json');
    writeFileSync(join(tmp.dir, 'config.toml'), [
      'model = "Custom"',
      'model_reasoning_effort = "max"',
      '[desktop]',
      'enabled-reasoning-efforts = ["low", "high", "low"]'
    ].join('\n'));

    let clock = 100_000;
    let appServerCalls = 0;
    let debugCalls = 0;
    let statCalls = 0;
    const opts = {
      env: { CODEX_HOME: tmp.dir },
      now: () => clock,
      detectFn: async () => ({ available: true, path: 'fake-codex' }),
      spawnFn: () => {
        appServerCalls += 1;
        throw new Error('app-server unavailable');
      },
      execFn: async (_path, args) => {
        assert.deepEqual(args, ['debug', 'models']);
        debugCalls += 1;
        return { ok: false };
      },
      statFn: path => {
        assert.equal(path, cachePath);
        statCalls += 1;
        return statSync(path);
      }
    };

    const degraded = await listCodexModels(opts);
    assert.equal(degraded.catalogSource, 'config-toml');
    assert.deepEqual(degraded.models[0].supportedReasoningEfforts, [
      { reasoningEffort: 'max', description: '' },
      { reasoningEffort: 'low', description: '' },
      { reasoningEffort: 'high', description: '' }
    ]);
    assert.equal(statCalls, 0);

    writeFileSync(cachePath, JSON.stringify({ models: [
      { slug: 'Custom', supported_reasoning_levels: [{ effort: 'ultra', description: 'From local catalog' }] },
      { slug: 'Other' }
    ] }));
    clock += 14_999;
    assert.deepEqual(await listCodexModels(opts), degraded);
    assert.equal(debugCalls, 1);

    clock += 1;
    const healthy = await listCodexModels(opts);
    assert.equal(healthy.catalogSource, 'models-cache');
    assert.deepEqual(healthy.models.map(m => m.model), ['Custom', 'Other']);
    assert.deepEqual(healthy.models[0].supportedReasoningEfforts, [
      { reasoningEffort: 'ultra', description: 'From local catalog' }
    ]);
    assert.equal(statCalls, 1);
    assert.equal(appServerCalls, 2);
    assert.equal(debugCalls, 2);

    rmSync(cachePath);
    clock += CODEX_MODELS_CACHE_TTL_MS - 1;
    assert.deepEqual(await listCodexModels(opts), healthy);
    assert.equal(debugCalls, 2);

    clock += 1;
    assert.deepEqual(await listCodexModels(opts), degraded);
    assert.equal(debugCalls, 3);
  } finally {
    tmp.clean();
  }
});

test('buildCodexResumeCommand and buildCodexChildEnv behave safely', async () => {
  assert.equal(
    buildCodexResumeCommand({ binPath: '/usr/local/bin/codex', fromPath: true, sessionId: 'thread_12345' }),
    'codex resume thread_12345'
  );
  assert.equal(
    buildCodexResumeCommand({ binPath: 'C:\\Program Files\\Codex\\codex.exe', fromPath: false, sessionId: 'thread_12345' }),
    '"C:\\Program Files\\Codex\\codex.exe" resume thread_12345'
  );
  assert.equal(buildCodexResumeCommand({ binPath: 'codex', fromPath: true, sessionId: '../bad' }), '');

  const scrubbed = await buildCodexChildEnv({
    PATH: '/usr/bin',
    CODEX_THREAD_ID: 't1',
    CODEX_SESSION_ID: 's1',
    codex_thread_id: 't2'
  });
  assert.equal(Object.hasOwn(scrubbed, 'CODEX_THREAD_ID'), false);
  assert.equal(Object.hasOwn(scrubbed, 'CODEX_SESSION_ID'), false);
  assert.equal(Object.hasOwn(scrubbed, 'codex_thread_id'), false);
  assert.equal(scrubbed.NO_COLOR, '1');
});

test('Codex child proxy env prefers explicit values, then Powertools settings, then the cached system proxy', async () => {
  const tmp = makeTempDir();
  try {
    const settingsDir = join(tmp.dir, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
    mkdirSync(settingsDir, { recursive: true });
    const proxyUrl = 'http://user:password@127.0.0.1:7890';
    const saveProxy = proxyEnabled => writeFileSync(join(settingsDir, 'settings.json'), JSON.stringify({
      proxyEnabled, proxyUrl, proxyBypass: 'internal.example'
    }));
    let reads = 0;
    const opts = { home: tmp.dir, readSystemProxies: async () => {
      reads++;
      return [{ url: 'socks5h://127.0.0.1:1080' }];
    } };
    saveProxy(true);
    for (const key of ['HTTPS_PROXY', 'http_proxy', 'ALL_PROXY']) {
      const explicit = { [key]: 'http://explicit.example:8080', no_proxy: '.test' };
      assert.deepEqual(await buildCodexChildEnv(explicit, opts), { ...explicit, NO_COLOR: '1' });
    }
    const configured = await buildCodexChildEnv({ no_proxy: '.extra', NODE_USE_ENV_PROXY: '0' }, opts);
    assert.equal(configured.HTTP_PROXY, proxyUrl);
    assert.equal(configured.HTTPS_PROXY, proxyUrl);
    assert.equal(configured.NO_PROXY, 'localhost,127.0.0.1,::1,internal.example,.extra');
    assert.equal(configured.no_proxy, configured.NO_PROXY);
    assert.equal(configured.NODE_USE_ENV_PROXY, '0');
    assert.equal(reads, 0);

    const script = join(tmp.dir, 'fail-with-proxy.mjs');
    writeFileSync(script, 'console.error("Proxy request failed:", process.env.HTTPS_PROXY); process.exitCode = 1; process.stdin.resume();');
    await assert.rejects(runCodexExec({
      binPath: process.execPath, prompt: 'test', cwd: tmp.dir, home: tmp.dir, env: {},
      spawnFn: makeFakeSpawnForNodeScript(script, process.execPath)
    }), error => error.code === 'codex-exec-failed'
      && error.message.includes('http://***@127.0.0.1:7890')
      && !error.message.includes('password'));

    saveProxy(false);
    const [system, again] = await Promise.all([buildCodexChildEnv({}, opts), buildCodexChildEnv({}, opts)]);
    assert.deepEqual(system, {
      NO_COLOR: '1',
      ALL_PROXY: 'socks5h://127.0.0.1:1080',
      NO_PROXY: 'localhost,127.0.0.1,::1,internal.example'
    });
    assert.deepEqual(again, system);
    assert.equal(reads, 1);
  } finally {
    tmp.clean();
  }
});

test('runCodexExec streams JSONL events for new and resume runs, preserves exact case & sandbox_mode, computes telemetry, and handles stdin errors explicitly', async () => {
  const tmp = makeTempDir('agy-codex-exec-');
  try {
    const ws = join(tmp.dir, 'workspace');
    mkdirSync(ws, { recursive: true });
    const argsLogFile = join(tmp.dir, 'exec-args.json');
    const mockCodex = join(tmp.dir, 'mock-codex-exec.mjs');
    writeFileSync(mockCodex, `
      import { writeFileSync } from 'node:fs';
      const args = process.argv.slice(2);
      let prompt = '';
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', c => { prompt += c; });
      process.stdin.on('end', () => {
        writeFileSync(${JSON.stringify(argsLogFile)}, JSON.stringify({
          args,
          prompt,
          hasThreadEnv: Boolean(process.env.CODEX_THREAD_ID),
          hasSessionEnv: Boolean(process.env.CODEX_SESSION_ID),
          noColor: process.env.NO_COLOR
        }));
        const isResume = args[1] === 'resume';
        const events = [
          { type: 'thread.started', thread_id: isResume ? args[args.length - 2] : 'thr_abc12345' },
          { type: 'task_started', model_context_window: 500000 },
          { type: 'item.completed', item: { id: 'r1', type: 'reasoning', text: 'Inspecting project files.' } },
          { type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'node --version', exit_code: 0, aggregated_output: 'v24.0.0\\n', duration_ms: 42 } },
          {
            type: 'item.completed',
            item: {
              id: 'f1',
              type: 'file_change',
              changes: [
                { path: 'src/app.mjs', kind: 'update', diff: '--- a/src/app.mjs\\n+++ b/src/app.mjs\\n-old\\n+new1\\n+new2\\n' }
              ]
            }
          },
          { type: 'item.completed', item: { id: 'm1', type: 'mcp_tool_call', server: 'docs', tool: 'lookup', arguments: { q: 'test' }, result: { ok: true } } },
          { type: 'item.completed', item: { id: 'a1', type: 'agent_message', text: isResume ? 'Resumed turn complete.' : 'Initial turn complete.' } },
          { type: 'turn.completed', usage: { input_tokens: 116500, cached_input_tokens: 58250, output_tokens: 279 } }
        ];
        for (const ev of events) {
          process.stdout.write(JSON.stringify(ev) + '\\n');
        }
        process.exit(0);
      });
    `, 'utf8');

    const fakeBin = join(tmp.dir, 'codex-exec-bin');
    let clock = 1_000_000;
    const liveUpdates = [];
    const res1 = await runCodexExec({
      binPath: fakeBin,
      fromPath: true,
      prompt: 'Fix src/app.mjs',
      cwd: ws,
      permission: 'workspace-exec',
      model: 'cpa/gpt-6.2-astra',
      reasoningEffort: 'ultra',
      platform: 'linux',
      env: { ...process.env, CODEX_THREAD_ID: 'stale-thread', CODEX_SESSION_ID: 'stale-session' },
      spawnFn: makeFakeSpawnForNodeScript(mockCodex, fakeBin),
      now: () => {
        clock += 200;
        return clock;
      },
      onStepUpdate: snap => {
        liveUpdates.push(snap);
      }
    });

    assert.equal(res1.ok, true);
    assert.equal(res1.threadId, 'thr_abc12345');
    assert.equal(res1.resumeCommand, 'codex resume thr_abc12345');
    assert.equal(res1.text, 'Initial turn complete.');
    assert.equal(res1.contextWindow, 500000);
    assert.equal(res1.lastInputTokens, 0);
    assert.equal(res1.lastCachedTokens, 0);
    assert.equal(res1.usage.inputTokens, 116500);
    assert.equal(res1.usage.cachedInputTokens, 58250);
    assert.equal(res1.usage.outputTokens, 279);
    assert.ok(typeof res1.speedTps === 'number' && res1.speedTps > 0);
    assert.deepEqual(res1.touchedFiles, [{ path: 'src/app.mjs', added: 2, removed: 1 }]);
    assert.equal(res1.totalAdded, 2);
    assert.equal(res1.totalRemoved, 1);
    assert.ok(liveUpdates.length >= 7);
    assert.equal(res1.steps[0].thinking, 'Inspecting project files.');
    assert.equal(res1.steps[0].toolCalls[0].name, 'run_command');
    assert.equal(res1.steps[0].toolCalls[0].ok, true);
    assert.equal(res1.steps[0].toolCalls[1].name, 'apply_patch');
    assert.equal(res1.steps[0].toolCalls[1].path, 'src/app.mjs');
    assert.equal(res1.steps[0].toolCalls[1].added, 2);
    assert.equal(res1.steps[0].toolCalls[1].removed, 1);
    assert.equal(res1.steps[0].toolCalls[2].name, 'docs/lookup');

    const recorded1 = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(argsLogFile, 'utf8')));
    assert.deepEqual(recorded1.args, [
      'exec', '--json', '--skip-git-repo-check',
      '-C', ws,
      '-s', 'workspace-write',
      '-m', 'cpa/gpt-6.2-astra',
      '-c', 'model_reasoning_effort="ultra"',
      '-'
    ]);
    assert.equal(recorded1.args.includes('--dangerously-bypass-approvals-and-sandbox'), false);
    assert.equal(recorded1.prompt, 'Fix src/app.mjs');
    assert.equal(recorded1.hasThreadEnv, false);
    assert.equal(recorded1.hasSessionEnv, false);
    assert.equal(recorded1.noColor, '1');

    // Resume run: verifies `exec resume` with `-c sandbox_mode="read-only"` and exact case slug
    const res2 = await runCodexExec({
      binPath: fakeBin,
      fromPath: false,
      prompt: 'Follow-up check',
      cwd: ws,
      permission: 'read-only',
      model: 'cpa/GPT-6.2-Astra',
      reasoningEffort: 'xhigh',
      platform: 'win32',
      sessionId: 'thr_abc12345',
      spawnFn: makeFakeSpawnForNodeScript(mockCodex, fakeBin)
    });
    assert.equal(res2.ok, true);
    assert.equal(res2.text, 'Resumed turn complete.');
    assert.equal(res2.resumeCommand, `"${fakeBin}" resume thr_abc12345`);

    const recorded2 = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(argsLogFile, 'utf8')));
    assert.deepEqual(recorded2.args, [
      'exec', 'resume', '--json', '--skip-git-repo-check',
      '-c', 'sandbox_mode="read-only"',
      '-c', 'windows.sandbox="unelevated"',
      '-m', 'cpa/GPT-6.2-Astra',
      '-c', 'model_reasoning_effort="xhigh"',
      'thr_abc12345',
      '-'
    ]);

    // Explicit stdin error handling: non-benign write error must reject explicitly
    const makeFakeChild = ({ stdinErr, exitCode }) => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.killed = false;
      child.kill = () => { child.killed = true; };
      child.stdin.end = (_data, _enc, cb) => {
        setImmediate(() => {
          if (stdinErr) {
            child.stdin.emit('error', stdinErr);
            if (typeof cb === 'function') cb(stdinErr);
          } else if (typeof cb === 'function') {
            cb(null);
          }
          child.stdout.end(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'ok' } }) + '\n');
          child.exitCode = exitCode;
          child.emit('close', exitCode);
        });
      };
      return child;
    };

    const eioErr = Object.assign(new Error('I/O failure'), { code: 'EIO' });
    await assert.rejects(
      () => runCodexExec({
        binPath: fakeBin,
        prompt: 'test',
        cwd: ws,
        spawnFn: () => makeFakeChild({ stdinErr: eioErr, exitCode: 0 })
      }),
      err => err.code === 'EIO'
    );

    const epipeFailErr = Object.assign(new Error('broken pipe'), { code: 'EPIPE' });
    await assert.rejects(
      () => runCodexExec({
        binPath: fakeBin,
        prompt: 'test',
        cwd: ws,
        spawnFn: () => makeFakeChild({ stdinErr: epipeFailErr, exitCode: 1 })
      }),
      err => err.code === 'EPIPE'
    );

    // Benign EPIPE after clean exit (code === 0) is ignored cleanly
    const benignRes = await runCodexExec({
      binPath: fakeBin,
      prompt: 'test',
      cwd: ws,
      spawnFn: () => makeFakeChild({ stdinErr: epipeFailErr, exitCode: 0 })
    });
    assert.equal(benignRes.ok, true);
    assert.equal(benignRes.text, 'ok');

    // Rejects unsafe model / reasoningEffort / sessionId inputs
    await assert.rejects(() => runCodexExec({ binPath: fakeBin, prompt: 'hi', model: '-evil' }), err => err.code === 'invalid-model');
    await assert.rejects(() => runCodexExec({ binPath: fakeBin, prompt: 'hi', reasoningEffort: 'high;rm' }), err => err.code === 'invalid-reasoning-effort');
    await assert.rejects(() => runCodexExec({ binPath: fakeBin, prompt: 'hi', sessionId: '../escape' }), err => err.code === 'invalid-session-id');

    // normalizeCodexModelEntry preserves exact slug from id / slug fallback
    assert.equal(normalizeCodexModelEntry({ slug: 'cpa/My-Case-Model', supported_reasoning_levels: [{ effort: 'max' }] }).model, 'cpa/My-Case-Model');

    // Non-fatal config warning item.completed(error) must NOT fail a completed exit-0 run,
    // and MCP tool_call result.content[].text is cleanly unwrapped for UI display
    const makeStreamChild = (events, exitCode = 0) => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.killed = false;
      child.kill = () => { child.killed = true; };
      child.stdin.end = (_data, _enc, cb) => {
        setImmediate(() => {
          if (typeof cb === 'function') cb(null);
          child.stdout.end(events.map(e => JSON.stringify(e)).join('\n') + '\n');
          child.exitCode = exitCode;
          child.emit('close', exitCode);
        });
      };
      return child;
    };

    const warnOk = await runCodexExec({
      binPath: fakeBin,
      prompt: 'test warning resilience',
      cwd: ws,
      spawnFn: () => makeStreamChild([
        { type: 'item.completed', item: { type: 'error', message: 'Codex is ignoring 1 unrecognized configuration setting: tools.view_image' } },
        { type: 'item.completed', item: { id: 'mcp1', type: 'mcp_tool_call', server: 'node_repl', tool: 'js', arguments: { code: '1+1' }, result: { content: [{ type: 'text', text: '2' }] } } },
        { type: 'item.completed', item: { type: 'agent_message', text: 'All checks passed.' } },
        { type: 'turn.completed', usage: { input_tokens: 1000, cached_input_tokens: 600, output_tokens: 50 } }
      ], 0)
    });
    assert.equal(warnOk.ok, true);
    assert.equal(warnOk.text, 'All checks passed.');
    assert.equal(warnOk.warnings.length, 1);
    assert.equal(warnOk.steps[0].toolCalls[0].output, '2');

    // Fatal turn.failed must still reject even with exit code 0
    await assert.rejects(
      () => runCodexExec({
        binPath: fakeBin,
        prompt: 'test fatal turn',
        cwd: ws,
        spawnFn: () => makeStreamChild([
          { type: 'turn.failed', error: { message: 'Model quota exceeded' } }
        ], 0)
      }),
      err => err.code === 'codex-exec-failed' && /Model quota exceeded/.test(err.message)
    );

    // Standalone error event with no turn.completed and no text must still reject
    await assert.rejects(
      () => runCodexExec({
        binPath: fakeBin,
        prompt: 'test standalone error',
        cwd: ws,
        spawnFn: () => makeStreamChild([
          { type: 'error', message: 'Authentication failed' }
        ], 0)
      }),
      err => err.code === 'codex-exec-failed' && /Authentication failed/.test(err.message)
    );
  } finally {
    tmp.clean();
  }
});

test('runCodexExec resume uses rollout delta when turn.completed usage is thread cumulative', async () => {
  const tmp = makeTempDir('agy-codex-rollout-delta-');
  try {
    const home = join(tmp.dir, 'home');
    const sessionsDir = join(home, '.codex', 'sessions', '2026', '11', '30');
    mkdirSync(sessionsDir, { recursive: true });
    const threadId = 'thr_resume_delta';
    const rolloutPath = join(sessionsDir, `rollout-${threadId}.jsonl`);
    const tokenEvent = usage => JSON.stringify({
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          last_token_usage: usage,
          total_token_usage: usage,
          model_context_window: 10000
        }
      }
    });
    writeFileSync(rolloutPath, `${tokenEvent({ input_tokens: 1000, cached_input_tokens: 100, output_tokens: 100, total_tokens: 1100 })}\n`, 'utf8');

    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.exitCode = null;
    child.killed = false;
    child.kill = () => { child.killed = true; };
    child.stdin.end = (_data, _enc, cb) => {
      writeFileSync(rolloutPath, `${tokenEvent({ input_tokens: 1500, cached_input_tokens: 150, output_tokens: 250, total_tokens: 1750 })}\n`, 'utf8');
      setImmediate(() => {
        if (typeof cb === 'function') cb(null);
        child.stdout.end([
          { type: 'thread.started', thread_id: threadId },
          { type: 'agent_message', text: 'Resumed turn complete.' },
          { type: 'turn.completed', usage: { input_tokens: 1500, cached_input_tokens: 150, output_tokens: 250, total_tokens: 1750 } }
        ].map(event => JSON.stringify(event)).join('\n') + '\n');
        child.exitCode = 0;
        child.emit('close', 0);
      });
    };

    let nowCalls = 0;
    const result = await runCodexExec({
      binPath: join(tmp.dir, 'codex'),
      prompt: 'Continue the task',
      cwd: tmp.dir,
      sessionId: threadId,
      home,
      codexHome: join(home, '.codex'),
      spawnFn: () => child,
      now: () => {
        nowCalls += 1;
        return nowCalls === 1 ? 0 : 1000;
      },
      monotonicNow: (() => {
        let monoCalls = 0;
        return () => (monoCalls++ === 0 ? 0 : 1000);
      })()
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.usage, {
      inputTokens: 500,
      cachedInputTokens: 50,
      outputTokens: 150,
      totalTokens: 650
    });
    assert.equal(result.speedTps, 150);
  } finally {
    tmp.clean();
  }
});

test('inferContextWindowLimit resolves prefixed and case-varied model slugs consistently', () => {
  assert.equal(inferContextWindowLimit('cpa/GPT-6.2-Astra'), 258_400);
  assert.equal(inferContextWindowLimit('cpa/gpt-6.2-astra'), 258_400);
  assert.equal(inferContextWindowLimit('CPA/GPT-6.2-ASTRA'), 258_400);
  assert.equal(inferContextWindowLimit('openai/GPT-5.4'), 258_400);
  assert.equal(inferContextWindowLimit('cpa/gpt_5_codex'), 258_400);
  assert.equal(inferContextWindowLimit('codex::cpa/GPT-6.2-Astra'), 258_400);
  assert.equal(inferContextWindowLimit('gemini-relay::cpa/GPT-6.2-Astra'), 258_400);
  assert.equal(inferContextWindowLimit('cpa/o3-mini'), 258_400);
  assert.equal(inferContextWindowLimit('cpa/o4-mini'), 258_400);
  assert.equal(inferContextWindowLimit('cpa/GPT-4.1'), 1_000_000);
  assert.equal(inferContextWindowLimit('google/Gemini-2.5-Pro'), 1_000_000);
  assert.equal(inferContextWindowLimit('codex::deepseek/DeepSeek-V4-Chat'), 1_000_000);
  for (const model of ['opencode/Kimi-K3.1-Pro', 'kimi-k3.2-flash', 'z-ai/glm-5.4', 'MiniMax-M4', 'qwen/qwen4-max']) {
    assert.equal(inferContextWindowLimit(model), 1_000_000, model);
    assert.equal(estimateModelContextWindow(model), 1_000_000, model);
  }
  for (const [model, limit] of [['kimi-k2.5', 200_000], ['glm-5.3', 200_000], ['qwen3-max', 200_000], ['minimax-m2.7', 128_000]]) {
    assert.equal(inferContextWindowLimit(model), limit, model);
    assert.equal(estimateModelContextWindow(model), limit, model);
  }
  assert.equal(inferContextWindowLimit('deepseek/deepseek-v40'), 128_000);
  assert.equal(inferContextWindowLimit('anthropic/Claude-Sonnet-4'), 200_000);
});

test('readCodexRolloutContext scans reverse-chronological sessions, skips null info, handles >256KB tails, and computes exact single-step metrics', () => {
  const tmp = makeTempDir('agy-codex-rollout-');
  try {
    const codexHome = join(tmp.dir, '.codex');
    const oldDay = join(codexHome, 'sessions', '2026', '11', '28');
    const newDay = join(codexHome, 'sessions', '2026', '11', '29');
    mkdirSync(oldDay, { recursive: true });
    mkdirSync(newDay, { recursive: true });

    const threadId = '019a1234-5678-7abc-def0-123456789abc';
    const rolloutFile = join(newDay, `rollout-2026-11-29T17-04-00-${threadId}.jsonl`);
    const fillerLine = JSON.stringify({
      type: 'response_item',
      payload: { type: 'message', text: 'x'.repeat(2048) }
    });
    // Build >300KB prefix so tail slicing (>256KB) is exercised
    const lines = [];
    for (let i = 0; i < 160; i++) lines.push(fillerLine);
    lines.push(JSON.stringify({
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 60000, cached_input_tokens: 45000, output_tokens: 200, total_tokens: 60200 },
          last_token_usage: { input_tokens: 60000, cached_input_tokens: 45000, output_tokens: 200, total_tokens: 60200 },
          model_context_window: 258400
        }
      }
    }));
    lines.push(JSON.stringify({
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          total_token_usage: { input_tokens: 1103465, cached_input_tokens: 799744, output_tokens: 1679, total_tokens: 1105144 },
          last_token_usage: { input_tokens: 149663, cached_input_tokens: 141056, output_tokens: 527, reasoning_output_tokens: 28, total_tokens: 150190 },
          model_context_window: 258400
        }
      }
    }));
    // Trailing rate-limit-only token_count (info: null) and prose mentioning token_count must be ignored
    lines.push(JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info: null, rate_limits: {} } }));
    lines.push(JSON.stringify({ type: 'response_item', payload: { type: 'message', text: 'Inspect token_count and model_context_window fields.' } }));
    writeFileSync(rolloutFile, lines.join('\n') + '\n', 'utf8');

    // Invalid thread IDs and missing threads return null safely
    assert.equal(readCodexRolloutContext({ threadId: '../escape', codexHome }), null);
    assert.equal(readCodexRolloutContext({ threadId: 'thr_missing_999', codexHome }), null);

    const parsed = readCodexRolloutContext({ threadId, home: tmp.dir });
    assert.ok(parsed);
    assert.equal(parsed.path, rolloutFile);
    assert.equal(parsed.usedTokens, 149663);
    assert.equal(parsed.cachedTokens, 141056);
    assert.equal(parsed.newInputTokens, 8607);
    assert.equal(parsed.maxTokens, 258400);
    assert.equal(parsed.usedPercent, 57.9);
    assert.equal(parsed.cacheHitPercent, 94.2);
    assert.deepEqual(parsed.totalUsage, {
      inputTokens: 1103465,
      cachedInputTokens: 799744,
      outputTokens: 1679,
      totalTokens: 1105144
    });

    // cachedPath fast path works without scanning
    const viaCached = readCodexRolloutContext({ threadId, codexHome: join(tmp.dir, 'nonexistent'), cachedPath: rolloutFile });
    assert.equal(viaCached.usedTokens, 149663);
    assert.equal(viaCached.maxTokens, 258400);

    // Wide tail fallback: >256KB tool output after the last token_count event still resolves cleanly
    const wideThreadId = 'thr_wide_tail_001';
    const wideFile = join(newDay, `rollout-2026-11-29T17-05-00-${wideThreadId}.jsonl`);
    const wideLines = [
      JSON.stringify({
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: { input_tokens: 210000, cached_input_tokens: 180000, output_tokens: 400, total_tokens: 210400 },
            last_token_usage: { input_tokens: 92000, cached_input_tokens: 82800, output_tokens: 120, total_tokens: 92120 },
            model_context_window: 258400
          }
        }
      })
    ];
    for (let i = 0; i < 150; i++) wideLines.push(fillerLine);
    writeFileSync(wideFile, wideLines.join('\n') + '\n', 'utf8');

    const wideParsed = readCodexRolloutContext({ threadId: wideThreadId, codexHome });
    assert.ok(wideParsed);
    assert.equal(wideParsed.usedTokens, 92000);
    assert.equal(wideParsed.cachedTokens, 82800);
    assert.equal(wideParsed.newInputTokens, 9200);
    assert.equal(wideParsed.maxTokens, 258400);
    assert.equal(wideParsed.cacheHitPercent, 90);
  } finally {
    tmp.clean();
  }
});

test('runCodexExec reads live rollout token_count across multi-step execution and separates single-step contextWindow from cumulative usage', async () => {
  const tmp = makeTempDir('agy-codex-live-rollout-');
  try {
    const ws = join(tmp.dir, 'workspace');
    const codexHome = join(tmp.dir, '.codex');
    const sessionDayDir = join(codexHome, 'sessions', '2026', '11', '29');
    mkdirSync(ws, { recursive: true });
    mkdirSync(sessionDayDir, { recursive: true });

    const threadId = 'thr_multistep_258k';
    const rolloutFile = join(sessionDayDir, `rollout-2026-11-29T17-10-00-${threadId}.jsonl`);
    const mockCodex = join(tmp.dir, 'mock-codex-rollout.mjs');
    writeFileSync(mockCodex, `
      import { appendFileSync, writeFileSync } from 'node:fs';
      const rolloutFile = ${JSON.stringify(rolloutFile)};
      const threadId = ${JSON.stringify(threadId)};
      const emit = obj => process.stdout.write(JSON.stringify(obj) + '\\n');
      process.stdin.resume();
      process.stdin.on('end', () => {
        emit({ type: 'thread.started', thread_id: threadId });
        // Even if stdout reports 500000, rollout's real model_context_window (258400) must win
        emit({ type: 'task_started', model_context_window: 500000 });

        // Step 1 writes first token_count to rollout JSONL before step 1 item.completed
        writeFileSync(rolloutFile, JSON.stringify({
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              total_token_usage: { input_tokens: 78000, cached_input_tokens: 62400, output_tokens: 300, total_tokens: 78300 },
              last_token_usage: { input_tokens: 78000, cached_input_tokens: 62400, output_tokens: 300, total_tokens: 78300 },
              model_context_window: 258400
            }
          }
        }) + '\\n', 'utf8');
        emit({ type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'ls', exit_code: 0, aggregated_output: 'a.mjs\\n', duration_ms: 15 } });

        // Step 2 appends final token_count (cumulative 1,103,465 vs last step 149,663)
        setTimeout(() => {
          appendFileSync(rolloutFile, JSON.stringify({
            type: 'event_msg',
            payload: {
              type: 'token_count',
              info: {
                total_token_usage: { input_tokens: 1103465, cached_input_tokens: 799744, output_tokens: 1679, total_tokens: 1105144 },
                last_token_usage: { input_tokens: 149663, cached_input_tokens: 141056, output_tokens: 527, reasoning_output_tokens: 28, total_tokens: 150190 },
                model_context_window: 258400
              }
            }
          }) + '\\n', 'utf8');
          emit({ type: 'item.completed', item: { id: 'a1', type: 'agent_message', text: 'Multi-step rollout complete.' } });
          emit({ type: 'turn.completed', usage: { input_tokens: 1103465, cached_input_tokens: 799744, output_tokens: 1679 } });
          process.exit(0);
        }, 30);
      });
    `, 'utf8');

    const fakeBin = join(tmp.dir, 'codex-rollout-bin');
    const liveUpdates = [];
    const res = await runCodexExec({
      binPath: fakeBin,
      fromPath: true,
      prompt: 'Analyze workspace across multiple steps',
      cwd: ws,
      permission: 'read-only',
      model: 'cpa/GPT-6.2-Astra',
      home: tmp.dir,
      env: { ...process.env, CODEX_HOME: codexHome },
      spawnFn: makeFakeSpawnForNodeScript(mockCodex, fakeBin),
      onStepUpdate: snap => {
        liveUpdates.push(structuredClone(snap));
      }
    });

    assert.equal(res.ok, true);
    assert.equal(res.threadId, threadId);
    assert.equal(res.text, 'Multi-step rollout complete.');
    // Cumulative totals preserved in usage
    assert.equal(res.usage.inputTokens, 1103465);
    assert.equal(res.usage.cachedInputTokens, 799744);
    assert.equal(res.usage.outputTokens, 1679);
    // Single-step context window and real model_context_window from rollout
    assert.equal(res.contextWindow, 258400);
    assert.equal(res.lastInputTokens, 149663);
    assert.equal(res.lastCachedTokens, 141056);
    assert.deepEqual(res.codexContextWindow, {
      usedTokens: 149663,
      cachedTokens: 141056,
      newInputTokens: 8607,
      maxTokens: 258400,
      usedPercent: 57.9,
      cacheHitPercent: 94.2
    });

    // Live updates reflected step 1 rollout (78,000 / 258,400) before step 2 (149,663 / 258,400)
    const step1Snap = liveUpdates.find(u => u.codexContextWindow?.usedTokens === 78000);
    assert.ok(step1Snap, 'Expected live step 1 rollout context update');
    assert.equal(step1Snap.codexContextWindow.maxTokens, 258400);
    assert.equal(step1Snap.codexContextWindow.usedPercent, 30.2);
    assert.equal(step1Snap.codexContextWindow.cacheHitPercent, 80);

    const step2Snap = liveUpdates.find(u => u.codexContextWindow?.usedTokens === 149663);
    assert.ok(step2Snap, 'Expected live step 2 rollout context update');
    assert.equal(step2Snap.codexContextWindow.maxTokens, 258400);
    assert.equal(step2Snap.codexContextWindow.usedPercent, 57.9);
    assert.equal(step2Snap.codexContextWindow.cacheHitPercent, 94.2);
  } finally {
    tmp.clean();
  }
});

test('runCodexExec abort settles after exit even if stdout and stderr stay open', { timeout: 3000 }, async () => {
  const controller = new AbortController();
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.exitCode = null;
  child.kill = signal => child.emit('exit', null, signal);
  const result = runCodexExec({
    binPath: 'fake-codex',
    prompt: 'wait for abort',
    signal: controller.signal,
    spawnFn: (_bin, _args, options) => {
      assert.equal(options.detached, process.platform !== 'win32');
      return child;
    }
  });
  const keepAlive = setTimeout(() => {}, 2000);
  try {
    controller.abort();
    await assert.rejects(result, { name: 'AbortError' });
    assert.equal(child.stdout.destroyed, true);
    assert.equal(child.stderr.destroyed, true);
  } finally {
    clearTimeout(keepAlive);
  }
});

test('runCodexExec consumes trailing stdout after a normal exit', async () => {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  const result = runCodexExec({ binPath: 'fake-codex', prompt: 'finish', spawnFn: () => child });
  child.emit('exit', 0, null);
  await delay(10);
  child.stdout.end(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Trailing reply' } }));
  child.emit('close', 0);
  assert.equal((await result).text, 'Trailing reply');
});

test('runCodexExec inactivity watchdog keeps active streaming runs alive past idleTimeoutMs and terminates genuinely stalled runs', async () => {
  const tmp = makeTempDir('agy-codex-idle-');
  try {
    const fakeBin = join(tmp.dir, 'codex-idle-bin');
    // 1. Active worker emitting chunks every 45ms survives past idleTimeoutMs=120ms and completes cleanly
    const activeRes = await runCodexExec({
      binPath: fakeBin,
      prompt: 'keep streaming',
      cwd: tmp.dir,
      timeoutMs: 5000,
      idleTimeoutMs: 120,
      spawnFn: () => {
        const child = new EventEmitter();
        child.stdout = new PassThrough();
        child.stderr = new PassThrough();
        child.stdin = new PassThrough();
        child.exitCode = null;
        child.killed = false;
        child.kill = () => { child.killed = true; child.exitCode = 1; child.emit('close', 1); };
        child.stdin.end = (_d, _e, cb) => {
          if (typeof cb === 'function') cb(null);
          setTimeout(() => child.stdout.write(JSON.stringify({ type: 'turn.started' }) + '\n'), 45);
          setTimeout(() => child.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'reasoning', text: 'working' } }) + '\n'), 90);
          setTimeout(() => child.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Survived past idle window!' } }) + '\n'), 140);
          setTimeout(() => {
            child.stdout.end(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, output_tokens: 20 } }) + '\n');
            child.exitCode = 0;
            child.emit('close', 0);
          }, 175);
        };
        return child;
      }
    });
    assert.equal(activeRes.ok, true);
    assert.equal(activeRes.text, 'Survived past idle window!');

    // 2. Truly silent stalled process gets reaped cleanly by idleTimeoutMs=80ms well before timeoutMs=5000ms
    await assert.rejects(
      () => runCodexExec({
        binPath: fakeBin,
        prompt: 'hang forever',
        cwd: tmp.dir,
        timeoutMs: 5000,
        idleTimeoutMs: 80,
        spawnFn: () => {
          const child = new EventEmitter();
          child.stdout = new PassThrough();
          child.stderr = new PassThrough();
          child.stdin = new PassThrough();
          child.exitCode = null;
          child.killed = false;
          // Keep a ref'd handle simulating a live hung OS process so Node 22 does not trigger beforeExit before idleTimeoutMs fires.
          const keepAlive = setTimeout(() => {}, 10_000);
          child.kill = () => { clearTimeout(keepAlive); child.killed = true; child.exitCode = 1; child.emit('close', 1); };
          child.stdin.end = (_d, _e, cb) => { if (typeof cb === 'function') cb(null); };
          return child;
        }
      }),
      err => err.code === 'TIMEOUT' && /stalled with no activity/i.test(err.message)
    );
  } finally {
    tmp.clean();
  }
});

test('listCodexModels escalates app-server SIGTERM to SIGKILL after timeout when child ignores SIGTERM', async () => {
  clearCodexCaches();
  const tmp = makeTempDir('agy-codex-sigkill-');
  let keepAlive = null;
  try {
    const signals = [];
    const fakeBin = join(tmp.dir, 'codex-stub');
    const res = await listCodexModels({
      force: true,
      home: tmp.dir,
      timeoutMs: 30,
      spawnFn: (_bin, args) => {
        const child = new EventEmitter();
        child.stdout = new PassThrough();
        child.stderr = new PassThrough();
        child.stdin = new PassThrough();
        child.exitCode = null;
        child.signalCode = null;
        child.killed = false;
        if (args[0] === 'app-server') {
          // Keep a ref'd handle simulating a live hung OS process so Node 22 does not exit before unref'd timeoutTimer fires.
          keepAlive = setTimeout(() => {}, 10_000);
          child.kill = sig => {
            signals.push(sig);
            child.killed = true;
            if (sig === 'SIGKILL') {
              clearTimeout(keepAlive);
              keepAlive = null;
              child.signalCode = sig;
              child.emit('exit', null, sig);
              child.emit('close', null, sig);
            }
          };
        } else {
          // debug models probe fails immediately
          setImmediate(() => {
            child.exitCode = 1;
            child.emit('close', 1);
          });
        }
        return child;
      },
      detectFn: async () => ({
        available: true,
        path: fakeBin,
        version: '0.171.0',
        source: 'codex-cli',
        fromPath: true,
        hasCodexHome: false
      })
    });
    assert.equal(res.available, true);
    assert.deepEqual(signals, ['SIGTERM']);
    await new Promise(r => setTimeout(r, 320));
    assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
  } finally {
    if (keepAlive) clearTimeout(keepAlive);
    tmp.clean();
  }
});

function makeIdleCodexChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.killed = false;
  child.kill = () => {
    child.killed = true;
    child.emit('close', 1);
  };
  return child;
}

test('the default Codex watchdog detects a newly discovered rollout, size growth, and mtime-only changes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tmp = makeTempDir('agy-rollout-heartbeat-');
  t.after(tmp.clean);
  const sessions = join(tmp.dir, 'sessions');
  mkdirSync(sessions);
  const threadId = 'thread_heartbeat';
  const file = join(sessions, 'rollout-' + threadId + '.jsonl');
  const child = makeIdleCodexChild();
  const result = runCodexExec({
    binPath: 'fake-codex',
    prompt: 'stream without JSONL stdout',
    codexHome: tmp.dir,
    timeoutMs: 3_600_001,
    spawnFn: () => child
  });
  child.stdout.write(JSON.stringify({ type: 'thread.started', thread_id: threadId }) + '\n');

  t.mock.timers.tick(300_000);
  assert.equal(child.killed, false);
  writeFileSync(file, '{"type":"session_meta"}\n');
  t.mock.timers.tick(600_000);
  assert.equal(child.killed, false);

  appendFileSync(file, '{"type":"response_item"}\n');
  t.mock.timers.tick(900_000);
  assert.equal(child.killed, false);

  const futureMtime = new Date(Date.now() + 10_000);
  utimesSync(file, futureMtime, futureMtime);
  t.mock.timers.tick(900_000);
  assert.equal(child.killed, false);

  const rejected = assert.rejects(result, { code: 'TIMEOUT', message: 'Codex stalled with no activity for 900000ms' });
  t.mock.timers.tick(900_000);
  await rejected;
});

test('a resumed Codex rollout must change and its activity never extends the overall deadline', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tmp = makeTempDir('agy-rollout-deadline-');
  t.after(tmp.clean);
  const sessions = join(tmp.dir, 'sessions');
  mkdirSync(sessions);
  const threadId = 'thread_heartbeat_resume';
  const file = join(sessions, 'rollout-' + threadId + '.jsonl');
  writeFileSync(file, '{"type":"session_meta"}\n');
  const start = child => runCodexExec({
    binPath: 'fake-codex',
    prompt: 'resume',
    sessionId: threadId,
    codexHome: tmp.dir,
    idleTimeoutMs: 120,
    timeoutMs: 200,
    spawnFn: () => child
  });

  const silentChild = makeIdleCodexChild();
  const stalled = assert.rejects(start(silentChild), { code: 'TIMEOUT', message: 'Codex stalled with no activity for 120ms' });
  t.mock.timers.tick(120);
  await stalled;

  const activeChild = makeIdleCodexChild();
  const timedOut = assert.rejects(start(activeChild), { code: 'TIMEOUT', message: 'Codex timed out after 200ms' });
  appendFileSync(file, '{"type":"response_item"}\n');
  t.mock.timers.tick(120);
  assert.equal(activeChild.killed, false);
  t.mock.timers.tick(80);
  await timedOut;
});

test('service_tier validation, model catalog discovery, and runCodexExec arg forwarding', async () => {
  for (const tier of ['default', 'priority', 'fast', 'flex', 'ultrafast']) {
    assert.equal(isValidServiceTier(tier), true, `${tier} must be valid`);
  }
  for (const bad of ['', ' ', 'fast;rm', 'fast tier', 'fast\n', 'a'.repeat(33), null, 42, {}]) {
    assert.equal(isValidServiceTier(bad), false, `${JSON.stringify(bad)} must be rejected`);
  }

  const normalized = normalizeCodexModelEntry({
    id: 'gpt-6.2-sol',
    displayName: 'GPT-6.2-Sol',
    defaultServiceTier: 'priority',
    serviceTiers: [
      { id: 'priority', name: 'Fast', description: '2x speed \u00b7 increased usage' },
      'flex\n',
      { id: 42 }
    ],
    additionalSpeedTiers: ['fast', 'priority', 'ultrafast\n', { id: 42 }]
  });
  assert.equal(normalized.defaultServiceTier, 'priority');
  // When explicit serviceTiers is present, deprecated additionalSpeedTiers must NOT duplicate it (e.g. legacy 'fast' alias for 'priority')
  assert.deepEqual(normalized.supportedServiceTiers, [
    { serviceTier: 'priority', name: 'Fast', description: '2x speed / increased usage' }
  ]);
  // Explicit empty serviceTiers: [] means the model supports no speed tiers (ignore deprecated additionalSpeedTiers)
  assert.deepEqual(normalizeCodexModelEntry({
    id: 'no-speed-model',
    serviceTiers: [],
    additionalSpeedTiers: ['fast']
  }).supportedServiceTiers, []);
  // Legacy Codex CLI payloads without serviceTiers still fall back to additionalSpeedTiers
  assert.deepEqual(normalizeCodexModelEntry({
    id: 'legacy-codex-model',
    additionalSpeedTiers: ['fast', 'ultrafast', 'bad\n', { id: 42 }]
  }).supportedServiceTiers, [
    { serviceTier: 'fast', name: '', description: '' },
    { serviceTier: 'ultrafast', name: '', description: '' }
  ]);
  assert.equal(normalizeCodexModelEntry({ id: 'test-model', defaultServiceTier: 'fast\n' }).defaultServiceTier, '');
  assert.equal(readCodexConfigDefaults({
    existsFn: () => true,
    readFileFn: () => 'service_tier = "fast\\n"'
  }).serviceTier, '');

  const seenArgv = [];
  const spawnFake = (cmd, args) => {
    seenArgv.push([cmd, ...args]);
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.exitCode = null;
    child.signalCode = null;
    child.killed = false;
    child.kill = () => { child.killed = true; return true; };
    setImmediate(() => {
      child.stdout.write(JSON.stringify({ type: 'thread.started', thread_id: 'thread_tier_1234' }) + '\n');
      child.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'ok' } }) + '\n');
      child.stdout.write(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 5 } }) + '\n');
      child.stdout.end();
      child.exitCode = 0;
      child.emit('close', 0, null);
    });
    return child;
  };

  await runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'hello',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    serviceTier: ' ultrafast ',
    platform: 'darwin',
    spawnFn: spawnFake
  });
  assert.deepEqual(seenArgv[0].slice(seenArgv[0].indexOf('-m')), [
    '-m', 'gpt-6.2-sol',
    '-c', 'model_reasoning_effort="high"',
    '-c', 'service_tier="ultrafast"',
    '-'
  ]);

  await runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'follow-up',
    sessionId: 'thread_tier_1234',
    serviceTier: 'default',
    platform: 'darwin',
    spawnFn: spawnFake
  });
  assert.equal(seenArgv[1].includes('service_tier="default"'), true);

  await runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'inherit config',
    serviceTier: null,
    platform: 'darwin',
    spawnFn: spawnFake
  });
  assert.equal(seenArgv[2].some(arg => String(arg).includes('service_tier=')), false);

  for (const serviceTier of ['fast;rm', 'fast\n', '\t', 42, {}]) {
    await assert.rejects(
      runCodexExec({
        binPath: '/usr/local/bin/codex',
        prompt: 'bad tier',
        serviceTier,
        spawnFn: spawnFake
      }),
      { code: 'invalid-service-tier' }
    );
  }
  assert.equal(seenArgv.length, 3);
});

test('Issue #871: cumulative Codex turn usage is not reported as the context size', async t => {
  const tmp = makeTempDir('agy-codex-871-');
  t.after(() => tmp.clean());
  const run = (events, options = {}) => runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'x',
    cwd: tmp.dir,
    home: tmp.dir,
    codexHome: join(tmp.dir, '.codex'),
    ephemeral: true,
    ...options,
    spawnFn: () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.kill = () => {};
      child.stdin.end = (_d, _e, cb) => {
        if (typeof cb === 'function') cb(null);
        setImmediate(() => {
          child.stdout.end(events.map(event => JSON.stringify(event)).join('\n') + '\n');
          child.exitCode = 0;
          child.emit('close', 0);
        });
      };
      return child;
    }
  });
  const message = { type: 'item.completed', item: { type: 'agent_message', text: 'done' } };
  const completed = (input, cached) => ({ type: 'turn.completed', usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: 10 } });
  const command = { type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'ls', exit_code: 0 } };

  const multi = await run([command, message, completed(4_224_882, 3_970_000)]);
  assert.equal(multi.usage.inputTokens, 4_224_882);
  assert.equal(multi.lastInputTokens, 0);
  assert.equal(multi.lastCachedTokens, 0);
  assert.equal(multi.codexContextWindow, null);

  // A tool that never completed, or an edit without listed files, still means several requests.
  assert.equal((await run([{ type: 'item.started', item: { id: 'c1', type: 'command_execution' } }, message, completed(900, 0)])).lastInputTokens, 0);
  assert.equal((await run([{ type: 'item.completed', item: { type: 'file_change', changes: [] } }, message, completed(900, 0)])).lastInputTokens, 0);

  const single = await run([{ type: 'item.completed', item: { type: 'reasoning', text: 'hm' } }, message, completed(12_000, 2_000)]);
  assert.equal(single.lastInputTokens, 12_000);
  assert.equal(single.lastCachedTokens, 2_000);

  // After a resume the reported usage also contains the earlier turns.
  assert.equal((await run([message, completed(50_000, 0)], { ephemeral: false, sessionId: 'thr_resume_871' })).lastInputTokens, 0);

  const measured = await run([
    command,
    { type: 'token_count', info: { last_token_usage: { input_tokens: 180_000 }, total_token_usage: { input_tokens: 4_224_882 }, model_context_window: 1_000_000 } },
    message,
    completed(4_224_882, 0)
  ]);
  assert.equal(measured.codexContextWindow.usedTokens, 180_000);
  assert.equal(measured.codexContextWindow.usedPercent, 18);
});

test('Issue #307: runCodexExec forwards --image and --ephemeral, disables rollout/resumeCommand when ephemeral, and rejects invalid inputs', async t => {
  const tmp = makeTempDir('agy-codex-307-');
  t.after(() => tmp.clean());
  const imgA = join(tmp.dir, 'design.png');
  const imgB = join(tmp.dir, 'error.jpg');
  writeFileSync(imgA, 'png');
  writeFileSync(imgB, 'jpg');

  const seenArgv = [];
  const spawnFake = (_bin, args) => {
    seenArgv.push(args);
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.exitCode = null;
    child.killed = false;
    child.kill = () => { child.killed = true; child.exitCode = 1; child.emit('close', 1); };
    child.stdin.end = (_d, _e, cb) => {
      if (typeof cb === 'function') cb(null);
      setImmediate(() => {
        child.stdout.write(JSON.stringify({ type: 'thread.started', thread_id: 'thread_ephem_307' }) + '\n');
        child.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'looks good' } }) + '\n');
        child.stdout.end(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 12, output_tokens: 4 } }) + '\n');
        child.exitCode = 0;
        child.emit('close', 0);
      });
    };
    return child;
  };

  // Fresh ephemeral run with 2 images (relative + absolute, duplicate deduped)
  const res1 = await runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'inspect screenshots',
    cwd: tmp.dir,
    permission: 'full-access',
    images: ['design.png', imgB, imgA],
    ephemeral: true,
    platform: 'darwin',
    spawnFn: spawnFake
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.ephemeral, true);
  assert.equal(res1.resumable, false);
  assert.equal(res1.resumeCommand, '');
  assert.equal(seenArgv[0].includes('--ephemeral'), true);
  assert.equal(seenArgv[0][seenArgv[0].indexOf('-s') + 1], 'danger-full-access');
  const imgFlags = [];
  for (let i = 0; i < seenArgv[0].length; i++) {
    if (seenArgv[0][i] === '--image') imgFlags.push(seenArgv[0][i + 1]);
  }
  assert.deepEqual(imgFlags, [imgA, imgB]);

  // Resume run with --image (non-ephemeral keeps resumeCommand)
  const res2 = await runCodexExec({
    binPath: '/usr/local/bin/codex',
    prompt: 'follow-up image',
    cwd: tmp.dir,
    sessionId: 'thread_resume_307',
    permission: 'full-access',
    images: [imgA],
    ephemeral: false,
    platform: 'darwin',
    spawnFn: spawnFake
  });
  assert.equal(res2.ok, true);
  assert.equal(seenArgv[1].includes('--ephemeral'), false);
  assert.equal(seenArgv[1].includes('--image'), true);
  assert.ok(seenArgv[1].includes('sandbox_mode="danger-full-access"'));
  assert.match(res2.resumeCommand, /thread_ephem_307|thread_resume_307/);

  // Validation errors
  await assert.rejects(
    runCodexExec({ binPath: '/usr/local/bin/codex', prompt: 'x', cwd: tmp.dir, images: ['missing.png'], spawnFn: spawnFake }),
    { code: 'invalid-image' }
  );
  await assert.rejects(
    runCodexExec({ binPath: '/usr/local/bin/codex', prompt: 'x', cwd: tmp.dir, images: [tmp.dir], spawnFn: spawnFake }),
    { code: 'invalid-image' }
  );
  await assert.rejects(
    runCodexExec({ binPath: '/usr/local/bin/codex', prompt: 'x', cwd: tmp.dir, ephemeral: 'yes', spawnFn: spawnFake }),
    { code: 'invalid-ephemeral' }
  );
});

function rolloutQuotaLine(observedAt, primary, secondary, limitId = 'codex') {
  return JSON.stringify({ timestamp: new Date(observedAt).toISOString(), payload: { rate_limits: { limit_id: limitId, primary, secondary } } });
}

test('rollout quota selects valid Codex windows by duration and ignores premium and broken events', () => {
  const now = Date.now();
  const fiveHour = { window_minutes: 300, used_percent: 25, resets_at: 12345 };
  const weekly = { window_minutes: 10080, used_percent: 50, resets_at: 67890 };
  const dual = rolloutQuotaLine(now, weekly, fiveHour);
  assert.deepEqual(parseCodexRolloutQuota([dual, rolloutQuotaLine(now + 1, null, null, 'premium'), '{"rate_limits":'].join('\n')), {
    observedAt: now,
    quota: { fiveHour: { remainingFraction: 0.75, resetsAt: 12345 }, weekly: { remainingFraction: 0.5, resetsAt: 67890 } }
  });
  const single = rolloutQuotaLine(now + 1, null, { ...weekly, used_percent: 110, resets_at: null });
  assert.deepEqual(parseCodexRolloutQuota(`${dual}\n${single}`)?.quota, { weekly: { remainingFraction: 0, resetsAt: null } });
  assert.equal(parseCodexRolloutQuota(rolloutQuotaLine(now, { ...fiveHour, window_minutes: 60 }, { ...weekly, used_percent: null })), null);
  assert.equal(parseCodexRolloutQuota(rolloutQuotaLine(now, null, null)), null);
  assert.deepEqual(parseCodexRolloutQuota(rolloutQuotaLine(now, fiveHour, null, null))?.quota,
    { fiveHour: { remainingFraction: 0.75, resetsAt: 12345 } });
});

test('Codex quota uses bounded recent rollout data, then coalesces and throttles app-server refresh', async () => {
  const { dir, clean } = makeTempDir();
  try {
    let clock = Date.now();
    const sdkDate = new Date(clock);
    const env = { ...process.env, CODEX_HOME: dir, HTTPS_PROXY: 'http://127.0.0.1:9' };
    const day = join(dir, 'sessions', String(sdkDate.getFullYear()), String(sdkDate.getMonth() + 1).padStart(2, '0'), String(sdkDate.getDate()).padStart(2, '0'));
    mkdirSync(day, { recursive: true });
    const rollout = join(day, 'rollout-test.jsonl');
    const reset = Math.floor(clock / 1000) + 10000;
    const fiveHour = { window_minutes: 300, used_percent: 25, resets_at: reset };
    writeFileSync(rollout, `${'x'.repeat(300 * 1024)}\n${rolloutQuotaLine(clock, fiveHour, null)}\n`);
    const methods = [];
    let detects = 0;
    let signedIn = true;
    let legacyRpc = false;
    const read = createCodexQuotaReader({
      env, now: () => clock,
      detectBinary: async () => { detects++; return { available: true, path: 'test-codex' }; },
      spawnFn(cmd, args) {
        assert.equal(cmd, 'test-codex');
        assert.deepEqual(args, ['app-server', '--listen', 'stdio://']);
        const child = Object.assign(new EventEmitter(), {
          stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), exitCode: null, signalCode: null
        });
        child.stdin.on('end', () => { child.exitCode = 0; child.emit('close'); });
        child.stdin.on('data', bytes => {
          const message = JSON.parse(bytes);
          methods.push(message.method);
          if (!message.id) return;
          const limits = { primary: { windowDurationMins: 10080, usedPercent: 50, resetsAt: reset } };
          const result = legacyRpc ? { rateLimits: limits } : { rateLimitsByLimitId: { codex: limits } };
          const reply = message.id === 1 ? { result: {} } : signedIn ? { result } : { error: { message: 'Not signed in' } };
          queueMicrotask(() => child.stdout.write(`${JSON.stringify({ id: message.id, ...reply })}\n`));
        });
        return child;
      }
    });
    assert.deepEqual(await read(), { fiveHour: { remainingFraction: 0.75, resetsAt: reset } });
    assert.equal(detects, 0);
    clock += 1000;
    appendFileSync(rollout, `${rolloutQuotaLine(clock, { ...fiveHour, used_percent: 50 }, null)}\n`);
    assert.equal((await read({ finishedAt: clock })).fiveHour.remainingFraction, 0.5);
    const initial = read({ force: true });
    assert.equal(read({ force: true }), initial);
    assert.deepEqual(await initial, { weekly: { remainingFraction: 0.5, resetsAt: reset } });
    assert.deepEqual(methods, ['initialize', 'notifications/initialized', 'account/rateLimits/read']);
    clock += 1000;
    await read({ finishedAt: clock, ephemeral: true });
    assert.equal(detects, 1);
    clock += 3 * 60_000;
    legacyRpc = true;
    assert.deepEqual(await read({ finishedAt: clock, ephemeral: true }), { weekly: { remainingFraction: 0.5, resetsAt: reset } });
    assert.equal(detects, 2);
    clock += 6 * 60_000;
    signedIn = false;
    assert.equal(await read(), null);
    assert.equal(detects, 3);
  } finally { clean(); }
});

test('missing or unavailable Codex is quiet and the failed discovery is throttled', async () => {
  const { dir, clean } = makeTempDir();
  try {
    let attempts = 0;
    const read = createCodexQuotaReader({ env: { CODEX_HOME: dir }, detectBinary: async () => {
      if (++attempts === 1) throw new Error('Unavailable');
      return { available: false };
    } });
    assert.equal(await read(), null);
    assert.equal(await read({ force: true }), null);
    assert.equal(attempts, 1);
    const missing = createCodexQuotaReader({ env: { CODEX_HOME: dir }, detectBinary: async () => ({ available: false }),
      spawnFn() { assert.fail('Absent CLI must not launch'); } });
    assert.equal(await missing({ ephemeral: true }), null);
  } finally { clean(); }
});

test('runCodexExec speedTps excludes startup latency and unioned parallel local tool intervals', async () => {
  const tmp = makeTempDir('agy-codex-decode-tps-');
  try {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.exitCode = null;
    child.killed = false;
    child.kill = () => { child.killed = true; };

    let monoClock = 0;
    const emitEventAt = (atMs, event) => {
      monoClock = atMs;
      child.stdout.write(`${JSON.stringify(event)}\n`);
    };

    child.stdin.end = (_data, _enc, cb) => {
      setImmediate(() => {
        if (typeof cb === 'function') cb(null);
        // 500ms CLI cold startup before turn starts
        emitEventAt(400, { type: 'thread.started', thread_id: 'thr_speed_union' });
        emitEventAt(500, { type: 'turn.started' });
        emitEventAt(700, { type: 'item.completed', item: { id: 'r1', type: 'reasoning', text: 'Planning commands.' } });
        // Two overlapping parallel local tools: [700..1500] and [900..1700] => union is 1000ms (not 1600ms)
        emitEventAt(700, { type: 'item.started', item: { id: 'c1', type: 'command_execution' } });
        emitEventAt(900, { type: 'item.started', item: { id: 'f1', type: 'file_change' } });
        emitEventAt(1500, { type: 'item.completed', item: { id: 'c1', type: 'command_execution', command: 'echo ok', exit_code: 0 } });
        emitEventAt(1700, { type: 'item.completed', item: { id: 'f1', type: 'file_change', changes: [] } });
        emitEventAt(2500, { type: 'item.completed', item: { id: 'a1', type: 'agent_message', text: 'Done.' } });
        // Active turn window = 2500 - 500 = 2000ms; minus unioned local tools (1000ms) = 1000ms model generation -> 120 tok/s
        emitEventAt(2500, { type: 'turn.completed', usage: { input_tokens: 1000, cached_input_tokens: 0, output_tokens: 120 } });
        child.stdout.end();
        child.exitCode = 0;
        child.emit('close', 0);
      });
    };

    const res = await runCodexExec({
      binPath: join(tmp.dir, 'codex'),
      prompt: 'Measure active generation speed',
      cwd: tmp.dir,
      spawnFn: () => child,
      now: (() => { let c = 0; return () => (c++ === 0 ? 0 : 2500); })(),
      monotonicNow: () => monoClock
    });

    assert.equal(res.ok, true);
    assert.equal(res.durationMs, 2500);
    assert.equal(res.speedTps, 120);
  } finally {
    tmp.clean();
  }
});

test('codex-bridge recovers real file_change line counts and diffs from rollout JSONL (FIFO, late-flush, resume-isolated) and never fabricates (+0 -0)', async () => {
  const tmp = makeTempDir('agy-codex-filechange-');
  try {
    const cwd = join(tmp.dir, 'repo');
    const codexHome = join(tmp.dir, 'codex-home');
    const dayDir = join(codexHome, 'sessions', '2026', '12', '21');
    mkdirSync(cwd, { recursive: true });
    mkdirSync(dayDir, { recursive: true });
    const fakeBin = join(tmp.dir, 'codex');
    writeFileSync(fakeBin, '');

    // 0. Direct parser check: unified_diff with deleted "--flag" inside @@ hunk, add/delete content, and apply_patch fallback
    const absInc = join(cwd, 'src', 'DijunStorePayBio.inc');
    const parsedDirect = parseRolloutFileChangesChunk([
      JSON.stringify({
        type: 'event_msg',
        payload: {
          type: 'item_completed',
          item: {
            type: 'FileChange',
            id: 'fc-direct-1',
            changes: {
              [absInc]: {
                type: 'update',
                unified_diff: '--- a/src/DijunStorePayBio.inc\n+++ b/src/DijunStorePayBio.inc\n@@ -10,3 +10,4 @@\n context\n---legacy-flag\n-oldLine\n+newLine1\n+newLine2\n+---divider\n'
              },
              [join(cwd, 'src', 'added.txt')]: {
                type: 'add',
                content: 'alpha\nbeta\ngamma\n'
              },
              [join(cwd, 'src', 'removed.txt')]: {
                type: 'delete',
                content: 'dead1\ndead2\n'
              }
            }
          }
        }
      }),
      JSON.stringify({
        type: 'response_item',
        payload: {
          type: 'custom_tool_call',
          call_id: 'call_patch_only',
          name: 'apply_patch',
          input: '*** Begin Patch\n*** Update File: src/fallback.js\n@@\n-before\n+after1\n+after2\n*** End Patch'
        }
      })
    ].join('\n'), cwd);
    assert.equal(parsedDirect.fileChangeEntries.length, 3);
    assert.equal(parsedDirect.fileChangeEntries[0].added, 3);
    assert.equal(parsedDirect.fileChangeEntries[0].removed, 2, 'deleted --legacy-flag inside hunk must count as removed');
    assert.equal(parsedDirect.fileChangeEntries[1].added, 3);
    assert.equal(parsedDirect.fileChangeEntries[1].removed, 0);
    assert.match(parsedDirect.fileChangeEntries[1].diff, /\+alpha\n\+beta\n\+gamma/);
    assert.equal(parsedDirect.fileChangeEntries[2].added, 0);
    assert.equal(parsedDirect.fileChangeEntries[2].removed, 2);
    assert.equal(parsedDirect.applyPatchEntries.length, 1);
    assert.equal(parsedDirect.applyPatchEntries[0].added, 2);
    assert.equal(parsedDirect.applyPatchEntries[0].removed, 1);

    // 1. Live run: stdout omits diff/added/removed; rollout writes FileChange (first immediately, second late before close)
    //    AND duplicates apply_patch + FileChange for the same call_id (must not double-queue!)
    const tid1 = '019f0000-0000-7000-8000-000000000772';
    const rollout1 = join(dayDir, `rollout-2026-12-21T16-00-00-${tid1}.jsonl`);
    const updates1 = [];
    const spawn1 = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.signalCode = null;
      child.killed = false;
      child.kill = () => { child.killed = true; };
      child.stdin.end = (_data, _enc, cb) => {
        if (typeof cb === 'function') cb(null);
        setImmediate(() => {
          child.stdout.write(JSON.stringify({ type: 'thread.started', thread_id: tid1 }) + '\n');
          // Rollout already has Edit #1 (both custom_tool_call apply_patch + FileChange with same id)
          writeFileSync(rollout1, [
            JSON.stringify({
              type: 'response_item',
              payload: {
                type: 'custom_tool_call',
                call_id: 'call_edit_1',
                name: 'apply_patch',
                input: '*** Begin Patch\n*** Update File: src/DijunStorePayBio.inc\n@@\n-a\n+b\n+c\n*** End Patch'
              }
            }),
            JSON.stringify({
              type: 'event_msg',
              payload: {
                type: 'item_completed',
                item: {
                  type: 'FileChange',
                  id: 'call_edit_1',
                  changes: {
                    [absInc]: {
                      type: 'update',
                      unified_diff: '@@ -1,1 +1,2 @@\n-a\n+b\n+c\n'
                    }
                  }
                }
              }
            })
          ].join('\n') + '\n');

          // Edit #1 arrives on stdout without diff/added/removed
          child.stdout.write(JSON.stringify({
            type: 'item.completed',
            item: {
              id: 'item_1',
              type: 'file_change',
              status: 'completed',
              changes: [{ path: absInc, kind: 'update', added: null, removed: null }]
            }
          }) + '\n');

          // Edit #2 to the SAME file arrives on stdout BEFORE rollout flushes it (tests late backfill + FIFO order!)
          child.stdout.write(JSON.stringify({
            type: 'item.completed',
            item: {
              id: 'item_2',
              type: 'file_change',
              status: 'completed',
              changes: [{ path: absInc, kind: 'update' }]
            }
          }) + '\n');

          // Now rollout flushes Edit #2 (without trailing newline to also verify eofFlush on close)
          appendFileSync(rollout1, JSON.stringify({
            type: 'event_msg',
            payload: {
              type: 'item_completed',
              item: {
                type: 'FileChange',
                id: 'exec-edit-2',
                changes: {
                  [absInc]: {
                    type: 'update',
                    unified_diff: '@@ -5,0 +5,4 @@\n+line1\n+line2\n+line3\n+line4\n'
                  }
                }
              }
            }
          }));

          child.stdout.write(JSON.stringify({ type: 'item.completed', item: { id: 'a1', type: 'agent_message', text: 'Updated.' } }) + '\n');
          child.stdout.end(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, output_tokens: 20 } }) + '\n');
          child.exitCode = 0;
          child.emit('close', 0, null);
        });
      };
      return child;
    };

    const res1 = await runCodexExec({
      binPath: fakeBin,
      cwd,
      prompt: 'update file',
      codexHome,
      home: tmp.dir,
      spawnFn: spawn1,
      onStepUpdate: u => updates1.push(u)
    });
    assert.equal(res1.ok, true);
    const tc1 = res1.steps[0].toolCalls[0];
    const tc2 = res1.steps[0].toolCalls[1];
    assert.equal(tc1.added, 2);
    assert.equal(tc1.removed, 1);
    assert.equal(tc1.summary, 'src/DijunStorePayBio.inc (+2 -1)');
    assert.match(tc1.output, /\+c/);
    assert.equal(tc2.added, 4, 'late-flushed Edit #2 must backfill cleanly in FIFO order');
    assert.equal(tc2.removed, 0);
    assert.equal(tc2.summary, 'src/DijunStorePayBio.inc (+4 -0)');
    assert.match(tc2.output, /\+line4/);
    assert.equal(res1.totalAdded, 6);
    assert.equal(res1.totalRemoved, 1);
    assert.deepEqual(res1.touchedFiles, [{ path: 'src/DijunStorePayBio.inc', added: 6, removed: 1 }]);
    // Ensure intermediate update for unresolved Edit #2 did NOT show misleading "(+0 -0)"
    const midUpdate = updates1.find(u => u.steps[0]?.toolCalls?.length === 2 && u.steps[0].toolCalls[1].added === 0);
    assert.ok(midUpdate, 'expected intermediate live update before Edit #2 rollout flushed');
    assert.equal(midUpdate.steps[0].toolCalls[1].summary, 'src/DijunStorePayBio.inc (update)');
    assert.equal(midUpdate.steps[0].toolCalls[1].summary.includes('+0 -0'), false);

    // 2. Resumed turn: rollout already has Turn 1 edits; Turn 2 stdout has no new rollout diff -> must NOT steal Turn 1 diff and must NOT show (+0 -0)
    const spawnResume = () => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.signalCode = null;
      child.killed = false;
      child.kill = () => { child.killed = true; };
      child.stdin.end = (_data, _enc, cb) => {
        if (typeof cb === 'function') cb(null);
        setImmediate(() => {
          child.stdout.write(JSON.stringify({
            type: 'item.completed',
            item: {
              id: 'item_resume_1',
              type: 'file_change',
              status: 'completed',
              changes: [{ path: absInc, kind: 'update' }]
            }
          }) + '\n');
          child.stdout.end(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 50, output_tokens: 10 } }) + '\n');
          child.exitCode = 0;
          child.emit('close', 0, null);
        });
      };
      return child;
    };

    const resResume = await runCodexExec({
      binPath: fakeBin,
      cwd,
      prompt: 'resume update without rollout flush',
      sessionId: tid1,
      codexHome,
      home: tmp.dir,
      spawnFn: spawnResume
    });
    assert.equal(resResume.ok, true);
    const tcResume = resResume.steps[0].toolCalls[0];
    assert.equal(tcResume.added, 0);
    assert.equal(tcResume.removed, 0);
    assert.equal(tcResume.summary, 'src/DijunStorePayBio.inc (update)');
    assert.equal(tcResume.output, 'src/DijunStorePayBio.inc (update)');
    assert.equal(tcResume.summary.includes('+0 -0'), false);
  } finally {
    tmp.clean();
  }
});
