import { spawn } from 'node:child_process';
import { win32 } from 'node:path';

const KILL_ESCALATION_MS = 2000;
const PIPE_CLOSE_GRACE_MS = 500;
const EXIT_QUIET_MS = 1000;
const EXIT_DRAIN_MAX_MS = 5000;

// With settleAfterExit, a run ends once its own process has exited and its output is read, even if a
// background process it started still holds the output pipes. That process is left running.
export function manageWorkerTermination(child, onClose, { settleAfterExit = false } = {}) {
  let terminating = false;
  let exitCode;
  let killTimer;
  let pipeTimer;
  let quietTimer;
  let drainTimer;
  let chunks = 0;
  let draining = false;
  const windows = process.platform === 'win32';
  const hasPid = Number.isInteger(child.pid) && child.pid > 0;

  const killChild = signal => {
    if (exitCode !== undefined || child.exitCode != null || child.signalCode != null) return;
    try { child.kill(signal); } catch {}
  };

  const killTree = signal => {
    if (!windows && hasPid) {
      try {
        process.kill(-child.pid, signal);
        return;
      } catch {}
    }
    killChild(signal);
  };

  const waitForPipes = () => {
    if (!terminating || pipeTimer) return;
    pipeTimer = setTimeout(() => {
      child.stdout?.destroy();
      child.stderr?.destroy();
      onClose(exitCode);
    }, PIPE_CLOSE_GRACE_MS);
    pipeTimer.unref?.();
  };

  const stopDraining = () => {
    clearTimeout(quietTimer);
    clearTimeout(drainTimer);
    if (!draining) return;
    draining = false;
    for (const stream of [child.stdout, child.stderr]) stream?.off('data', countChunk);
  };
  const releasePipes = () => {
    if (!draining) return;
    stopDraining();
    for (const stream of [child.stdout, child.stderr]) {
      // Keep reading so the background process is not blocked or broken by a closed pipe.
      stream?.removeAllListeners('data');
      stream?.resume();
      stream?.unref?.();
    }
    onClose(exitCode);
  };
  const waitForQuiet = () => {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      // Give output that arrived while the event loop was busy a chance to be read first.
      const seen = chunks;
      setImmediate(() => {
        if (draining && chunks === seen) releasePipes();
      });
    }, EXIT_QUIET_MS);
  };
  function countChunk() {
    chunks += 1;
    waitForQuiet();
  }

  child.once('exit', code => {
    exitCode = code;
    if (terminating) {
      waitForPipes();
    } else if (settleAfterExit) {
      draining = true;
      for (const stream of [child.stdout, child.stderr]) stream?.on('data', countChunk);
      drainTimer = setTimeout(releasePipes, EXIT_DRAIN_MAX_MS);
      waitForQuiet();
    }
  });

  return {
    terminate() {
      if (terminating) return;
      terminating = true;
      stopDraining();
      if (exitCode !== undefined) waitForPipes();
      killTimer = setTimeout(() => killTree('SIGKILL'), KILL_ESCALATION_MS);
      killTimer.unref?.();

      if (windows && hasPid && exitCode === undefined) {
        // Let taskkill enumerate descendants before terminating the root directly.
        const fallback = () => killChild('SIGTERM');
        try {
          const systemDir = win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
          const killer = spawn(win32.join(systemDir, 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true
          });
          killer.once('error', fallback);
          killer.once('close', fallback);
          killer.unref();
        } catch {
          fallback();
        }
      } else {
        killTree('SIGTERM');
      }
    },
    dispose() {
      clearTimeout(killTimer);
      clearTimeout(pipeTimer);
      stopDraining();
      // A descendant can ignore SIGTERM even when the group leader has exited.
      if (terminating && !windows && hasPid && exitCode !== undefined) killTree('SIGKILL');
    }
  };
}
