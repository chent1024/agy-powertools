import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCodexExec } from '../lib/codex-bridge.mjs';
import { manageWorkerTermination } from '../lib/worker-process.mjs';

// Lives for 30 seconds and holds the output pipes, like a development server left running by a subagent.
const background = chatty => `
  const { spawn } = require('node:child_process');
  const { writeFileSync } = require('node:fs');
  const child = spawn(process.execPath, ['-e', ${JSON.stringify(
    `${chatty ? "setInterval(() => process.stdout.write('server log\\n'), 100);" : ''}setTimeout(() => process.exit(0), 30000)`
  )}], { stdio: 'inherit', detached: true, windowsHide: true, cwd: require('node:os').tmpdir() });
  child.unref();
  writeFileSync(process.env.PID_FILE, String(child.pid));
`;
const isAlive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

for (const chatty of [false, true]) {
  test(`a finished Codex run does not wait for a ${chatty ? 'logging' : 'silent'} background process it left running`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'agy-worker-bg-'));
    const pidFile = join(dir, 'pid');
    const script = join(dir, 'codex.cjs');
    writeFileSync(script, `
      const say = event => process.stdout.write(JSON.stringify(event) + '\\n');
      process.stdin.resume();
      process.stdin.on('end', () => {
        say({ type: 'thread.started', thread_id: '11111111-1111-4111-8111-111111111111' });
        ${background(chatty)}
        say({ type: 'item.completed', item: { id: 'i1', type: 'agent_message', text: 'x'.repeat(200000) + ' done' } });
        say({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 2 } });
        process.exitCode = 0;
        process.stdin.destroy();
      });
    `);
    let pid = 0;
    try {
      const startedAt = Date.now();
      const result = await runCodexExec({
        binPath: process.execPath, prompt: 'test', cwd: dir, home: dir, env: {}, idleTimeoutMs: 25_000,
        spawnFn: (_cmd, _args, options) => spawn(process.execPath, [script], { ...options, env: { ...process.env, PID_FILE: pidFile } })
      });
      pid = Number(readFileSync(pidFile, 'utf8'));
      assert.equal(result.ok, true);
      assert.ok(result.text.endsWith(' done'));
      assert.ok(Date.now() - startedAt < 20_000, 'must not wait for the background process');
      assert.equal(isAlive(pid), true, 'the background process keeps running');
    } finally {
      if (!pid) { try { pid = Number(readFileSync(pidFile, 'utf8')); } catch {} }
      if (pid) { try { process.kill(pid, 'SIGKILL'); } catch {} }
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
}

test('settleAfterExit reports the exit code once and can still be terminated while draining', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-worker-bg-'));
  const pidFile = join(dir, 'pid');
  let pid = 0;
  try {
    const child = spawn(process.execPath, ['-e', `${background(false)} process.exitCode = 3;`], {
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PID_FILE: pidFile }
    });
    const codes = [];
    const closed = new Promise(resolve => {
      const termination = manageWorkerTermination(child, code => {
        codes.push(code);
        termination.dispose();
        resolve();
      }, { settleAfterExit: true });
      child.once('exit', () => termination.terminate());
    });
    await closed;
    pid = Number(readFileSync(pidFile, 'utf8'));
    await new Promise(resolve => setTimeout(resolve, 1500));
    assert.deepEqual(codes, [3]);
  } finally {
    if (pid) { try { process.kill(pid, 'SIGKILL'); } catch {} }
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
