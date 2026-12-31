import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MAC_PS_ARGS,
  buildProcessListArgs,
  defaultReadProcesses,
  runMacSwitch
} from '../lib/mac-switch-worker.mjs';

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'agy-mac-switch-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const profile = join(dir, 'Profile');
  mkdirSync(profile);
  const id = '11111111-2222-3333-4444-555555555555', email = 'alpha@example.com', hash = 'ABCDEF123456';
  const pendingSwitch = { switchId: id, targetId: 'acct-one', targetEmail: email, profileDir: profile };
  const stateFile = join(dir, 'accounts.json'), receiptFile = join(dir, 'relaunch-ack.json');
  writeFileSync(stateFile, '\uFEFF' + JSON.stringify({ pendingSwitch, accounts: [{ id: pendingSwitch.targetId, email }] }));
  const env = {
    AGY_SWITCH_ID: id, AGY_SWITCH_ACCOUNT_ID: 'acct-one', AGY_SWITCH_EMAIL: email, AGY_SWITCH_HASH: hash,
    AGY_SWITCH_DATA_DIR: dir, AGY_SWITCH_PROFILE_DIR: profile, AGY_RELAUNCH_TARGET: '/Applications/Antigravity.app',
    AGY_ONBOARDING_EMAIL: email, AGY_ONBOARDING_GCP_TOS: 'false'
  };
  const events = [];
  const desktop = { exists: true, email: 'beta@example.com', hash: '000000000000' };
  const vault = {
    restoreToActive(accountId, opts) {
      events.push('restore');
      assert.equal(accountId, pendingSwitch.targetId);
      assert.deepEqual(opts, { expectedEmail: email, expectedHash: hash });
      Object.assign(desktop, { email, hash: hash.toLowerCase() });
      return { ok: true };
    },
    inspectActive() { events.push('verify'); return desktop; }
  };
  const ownProcess = ' 321 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n';
  const deps = { env, clearDictation() {}, createVault: () => vault, ownPid: 321, readProcesses: () => ownProcess };
  const receipt = () => JSON.parse(readFileSync(receiptFile, 'utf8'));
  return { deps, events, receipt, id, email, profile, desktop, vault, receiptFile, stateFile, ownProcess };
}

test('macOS restores once old writers exit and confirms only after a separate successful launch', t => {
  const f = fixture(t);
  const profileFile = join(f.profile, 'app_storage.json'), scope = join(f.profile, 'credential-user-scope');
  writeFileSync(profileFile, JSON.stringify({ setting: true }));
  writeFileSync(scope, 'fixture scope');
  f.deps.readProcesses = () => {
    f.events.push('no-writers');
    return f.ownProcess + ' 234 /usr/bin/other\n 235 \n';
  };
  runMacSwitch('restore', f.deps);
  assert.deepEqual(f.events, ['no-writers', 'restore', 'verify']);
  assert.equal(f.desktop.email, f.email);
  assert.equal(f.receipt().state, 'restored');
  assert.equal(f.receipt().appliedSwitchId, undefined);
  assert.deepEqual(JSON.parse(readFileSync(profileFile, 'utf8')), {
    setting: true, 'agy.onboarding.lastLoginUsername': f.email, 'agy.onboarding.lastLoginIsGcpTos': 'false'
  });
  assert.equal(readFileSync(scope, 'utf8'), 'fixture scope');
  runMacSwitch('launched', f.deps);
  assert.equal(f.receipt().appliedSwitchId, f.id);
  assert.equal(f.receipt().state, 'launched');
  assert.equal(f.receipt().ok, true);
});

test('macOS leaves newer switches and their receipts untouched', t => {
  const f = fixture(t);
  writeFileSync(f.stateFile, JSON.stringify({ pendingSwitch: { switchId: 'a-new-request' }, accounts: [] }));
  assert.throws(() => runMacSwitch('restore', f.deps), /stale-switch/);
  assert.throws(() => runMacSwitch('failed', f.deps), /stale-switch/);
  assert.deepEqual(f.events, []);
  assert.equal(existsSync(f.receiptFile), false);
});

test('macOS fails closed on a surviving writer (including case-insensitive APFS path), unusable process list, or unavailable keychain', async t => {
  for (const [label, reason, configure] of [
    ['writers-still-running', 'writers-still-running', f => { f.deps.readProcesses = () => f.ownProcess + '222 /Applications/Antigravity.app/Contents/Resources/bin/language_server'; }],
    ['writers-case-insensitive', 'writers-still-running', f => { f.deps.readProcesses = () => f.ownProcess + '222 /applications/antigravity.app/contents/Resources/bin/language_server'; }],
    ['process-list-throws', 'process-list-unavailable', f => { f.deps.readProcesses = () => { throw new Error('ps exited nonzero'); }; }],
    ['process-list-empty', 'process-list-unavailable', f => { f.deps.readProcesses = () => ''; }],
    ['process-list-missing-own-pid', 'process-list-unavailable', f => { f.deps.readProcesses = () => '999 /usr/bin/other\n'; }],
    ['credential-switch-failed', 'credential-switch-failed', f => { f.vault.restoreToActive = () => ({ ok: false }); }],
    ['credential-readback-mismatch', 'credential-readback-mismatch', f => { f.vault.restoreToActive = () => ({ ok: true }); }]
  ]) {
    await t.test(label, t => {
      const f = fixture(t);
      configure(f);
      assert.throws(() => runMacSwitch('restore', f.deps), new RegExp(reason));
      assert.equal(f.receipt().failedSwitchId, f.id);
      assert.equal(f.receipt().reason, reason);
      assert.equal(f.receipt().appliedSwitchId, undefined);
      assert.equal(f.desktop.email, 'beta@example.com');
    });
  }
});

test('macOS records a switch stopped by a reopened window as failed without touching the credential (Issue #934)', t => {
  const f = fixture(t);
  f.deps.env.AGY_SWITCH_FAILURE_REASON = 'writers-still-running';
  assert.throws(() => runMacSwitch('failed', f.deps), /writers-still-running/);
  assert.equal(f.receipt().state, 'failed');
  assert.equal(f.receipt().failedSwitchId, f.id);
  assert.equal(f.receipt().reason, 'writers-still-running');
  assert.deepEqual(f.events, []);
});

test('macOS reports unreadable onboarding state, launch failure, and a missing restore receipt', t => {
  const f = fixture(t);
  const storage = join(f.profile, 'app_storage.json');
  writeFileSync(storage, '{');
  assert.throws(() => runMacSwitch('restore', f.deps), /onboarding-sync-failed/);
  assert.equal(f.receipt().reason, 'onboarding-sync-failed');
  assert.equal(f.desktop.email, 'beta@example.com');
  assert.equal(readFileSync(storage, 'utf8'), '{');
  writeFileSync(storage, '{}');
  runMacSwitch('restore', f.deps);
  f.deps.env.AGY_SWITCH_FAILURE_REASON = 'launch-failed';
  assert.throws(() => runMacSwitch('failed', f.deps), /launch-failed/);
  assert.equal(f.receipt().reason, 'launch-failed');
  assert.throws(() => runMacSwitch('launched', f.deps), /unconfirmed-restore/);
  assert.equal(f.receipt().ok, false);
  assert.equal(f.receipt().appliedSwitchId, undefined);
});


test('macOS refuses success or a launch receipt when standalone token cleanup fails', t => {
  const f = fixture(t);
  f.deps.env.AGY_SWITCH_CLEAR_DICTATION = '1';
  f.deps.clearDictation = () => { throw Object.assign(Error('fixture permissions'), { code: 'EACCES' }); };
  assert.throws(() => runMacSwitch('restore', f.deps), /dictation-token-cleanup-failed/);
  assert.equal(f.receipt().reason, 'dictation-token-cleanup-failed');
  assert.equal(f.receipt().ok, false);
  assert.equal(f.receipt().failedSwitchId, f.id);
  assert.equal(f.receipt().appliedSwitchId, undefined);
  assert.throws(() => runMacSwitch('launched', f.deps), /unconfirmed-restore/);
});

test('macOS process listing uses BSD-safe -axww -o uid=,pid=,comm= and never passes -u (Issue #432)', () => {
  assert.deepEqual(MAC_PS_ARGS, ['-axww', '-o', 'uid=,pid=,comm=']);
  assert.deepEqual(buildProcessListArgs(), ['-axww', '-o', 'uid=,pid=,comm=']);
  assert.equal(MAC_PS_ARGS.includes('-u'), false);
  assert.equal(MAC_PS_ARGS.includes('-U'), false);
  let called;
  const output = defaultReadProcesses((command, args, options) => {
    called = { command, args, options };
    return '501 321 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n';
  });
  assert.equal(called.command, '/bin/ps');
  assert.deepEqual(called.args, ['-axww', '-o', 'uid=,pid=,comm=']);
  assert.equal(called.options.encoding, 'utf8');
  assert.equal(called.options.timeout, 5000);
  assert.ok(output.includes('501 321'));
});

test('macOS assertNoWriters filters 3-column uid/pid/comm rows by ownUid and still catches same-UID writers (Issue #432)', async t => {
  await t.test('ignores another UID running Antigravity and handles nobody (-2) and empty comm rows', t => {
    const f = fixture(t);
    f.deps.ownUid = 501;
    f.deps.readProcesses = () => [
      '  -2  100 /usr/libexec/nobody-daemon',
      '   0    1 /sbin/launchd',
      ' 502  888 /Applications/Antigravity.app/Contents/MacOS/Antigravity',
      ' 501  321 /Applications/Antigravity.app/Contents/MacOS/Antigravity',
      ' 501  400 /bin/sh',
      ' 501  401 '
    ].join('\n');
    runMacSwitch('restore', f.deps);
    assert.equal(f.receipt().state, 'restored');
    assert.equal(f.receipt().ok, true);
    assert.equal(f.desktop.email, f.email);
  });

  await t.test('fails closed when a same-UID writer survives (including case-insensitive APFS path)', t => {
    for (const writerPath of [
      '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Renderer).app/Contents/MacOS/Antigravity Helper (Renderer)',
      '/applications/antigravity.app/contents/Resources/bin/language_server'
    ]) {
      const f = fixture(t);
      f.deps.ownUid = 501;
      f.deps.readProcesses = () => [
        '   0    1 /sbin/launchd',
        ' 501  321 /Applications/Antigravity.app/Contents/MacOS/Antigravity',
        ` 501  777 ${writerPath}`
      ].join('\n');
      assert.throws(() => runMacSwitch('restore', f.deps), /writers-still-running/);
      assert.equal(f.receipt().reason, 'writers-still-running');
      assert.equal(f.desktop.email, 'beta@example.com');
    }
  });

  await t.test('fails closed when ownPid is missing under ownUid or ps output has a header/corrupt row', t => {
    for (const raw of [
      ' 502  321 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n 501  400 /bin/sh\n',
      ' 501  400 /bin/sh\n',
      'UID PID COMM\n 501  321 /Applications/Antigravity.app/Contents/MacOS/Antigravity\n'
    ]) {
      const f = fixture(t);
      f.deps.ownUid = 501;
      f.deps.readProcesses = () => raw;
      assert.throws(() => runMacSwitch('restore', f.deps), /process-list-unavailable/);
      assert.equal(f.receipt().reason, 'process-list-unavailable');
      assert.equal(f.desktop.email, 'beta@example.com');
    }
  });
});
