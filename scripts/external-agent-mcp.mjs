import { randomBytes } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeOptionalCodexImages,
  normalizeOptionalEphemeral,
  normalizeOptionalServiceTier
} from '../lib/codex-bridge.mjs';
import {
  createExternalAgentService,
  DEFAULT_WORKER_TIMEOUT_MS,
  isSameWorkerRun,
  MAX_WORKER_TIMEOUT_MS,
  normalizeConversationId,
  parseExternalTarget,
  readExternalSubagentSettings,
  resolveParentConversationId
} from '../lib/external-agent.mjs';
import {
  allocateBatchId,
  allocateRunId,
  createOrUpdateBatch,
  dispatchWakeViaSidecarOrLocal,
  evaluateBatchWakeup,
  listArmedBatchesForSession,
  markBatchAcked,
  normalizeBatchId,
  normalizeSafeSessionId,
  probeWakeupCapability,
  readBatch,
  readExternalNativeWakeupSetting,
  resolveVerifiedWakeOwner,
  supersedeAutoSingleBatches,
  suppressBatchesForShutdown
} from '../lib/external-wakeup.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(__dirname, '..');

export const DEFAULT_WAIT_MS = 120_000;
export const MIN_WAIT_MS = 50;
export const MAX_WAIT_MS = 150_000;
export const MAX_FINISHED_BACKGROUND_JOBS = 64;
export const STOP_WORKER_SETTLE_TIMEOUT_MS = 2_000;
const STOP_WORKER_POLL_MS = 25;
const MAX_STOP_REASON_CHARS = 200;

const STILL_RUNNING_MESSAGE = 'Worker is still running in the background. Call external_worker_run({ sessionId, waitOnly: true }) to continue waiting without restarting.';
const LIST_WORKERS_WAIT_HINT = 'Active workers continue running in the background across MCP calls. Call external_wait_workers({ members, until: "all", waitMs: 0 }) to await a batch with coalesced native wakeup, or external_worker_run({ sessionId, waitOnly: true }) to continue waiting for any active worker without restarting it.';

function readPluginVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf8'));
    if (typeof pkg?.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch {}
  return '2.18.0';
}

function resolveDataDir() {
  const fromEnv = (process.env.PLUGIN_DATA || process.env.AGY_POWERTOOLS_DATA_DIR || '').trim();
  if (fromEnv) return fromEnv;
  return join(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools');
}

function normalizeWaitMs(raw, asyncRequested) {
  const num = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  if (Number.isFinite(num) && num > 0) {
    return Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Math.floor(num)));
  }
  return num === 0 || asyncRequested ? 0 : DEFAULT_WAIT_MS;
}

function normalizeWorkerTimeoutMs(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_WORKER_TIMEOUT_MS;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_WORKER_TIMEOUT_MS;
  return Math.min(MAX_WORKER_TIMEOUT_MS, Math.max(50, Math.floor(num)));
}

function fallbackAllocateSessionId(target = '') {
  const kind = parseExternalTarget(target).kind;
  const prefix = kind === 'codex' || kind === 'claude' ? kind : (kind === 'companion' ? 'mod' : 'ext');
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}

export const SERVER_INFO = {
  name: 'agy-powertools_external',
  version: readPluginVersion()
};

export const TOOLS = [
  {
    name: 'external_list_workers',
    description: 'Inspect whether Powertools external subagents (子智能体 (Powertools)) are enabled in Settings, view the user configured default target, effort, allowModelOverride lock state, permission ceiling and permissionLocked state, and native reactive wakeupCapability, inspect local OpenAI Codex and on-demand Claude Code CLI availability and model catalogs, list Direct-API providers, and check active/recent subagent sessions. When allowModelOverride is false (default), omit target and reasoningEffort on external_ask / external_worker_run because configured settings are locked. Active workers include stillRunning: true and can be awaited with external_wait_workers or external_worker_run({ sessionId, waitOnly: true }).',
    inputSchema: {
      type: 'object',
      properties: {
        forceCatalog: {
          type: 'boolean',
          description: 'Optional flag to force-refresh both local Codex and Claude Code CLI catalogs.'
        },
        forceCodexCatalog: {
          type: 'boolean',
          description: 'Optional flag to bypass the 60s cache and force-refresh local OpenAI Codex binary detection and model discovery.'
        },
        includeClaudeCatalog: {
          type: 'boolean',
          description: 'Optional flag to probe local Claude Code CLI availability and model preferences on demand.'
        },
        forceClaudeCatalog: {
          type: 'boolean',
          description: 'Optional flag to bypass the cache and force-refresh local Claude Code CLI detection.'
        },
        includeCompanionCatalog: {
          type: 'boolean',
          description: 'Optional flag to probe trusted companion subagent adapters (mod:<adapterId>::<model>) on demand.'
        },
        forceCompanionCatalog: {
          type: 'boolean',
          description: 'Optional flag to bypass the 60s cache and force-refresh trusted companion subagent adapters.'
        },
        conversationId: {
          type: 'string',
          description: 'Optional Antigravity conversation ID to filter activeWorkers and recentWorkers to a single session.'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'external_ask',
    description: 'Send a fast single-turn question, code explanation, or second-opinion request to the user configured Direct-API model, Native OpenAI Codex target, or native Claude Code target (子智能体 (Powertools)). Omit target and reasoningEffort by default to use the user configured Settings; when the user has not enabled model override in Settings, explicit target and reasoningEffort overrides are locked to the user configured settings. Returns a disabled notice when external subagents are turned off in Settings.',
    inputSchema: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'Optional target reference in <providerId>::<model>, codex::default, codex::<exact_slug>, claude::default, claude::<model>, mod:<adapterId>::default, or mod:<adapterId>::<model> format. Omit to use the user configured externalWorkerTarget; when the user has not enabled model override in Settings, explicit target overrides are locked to the configured externalWorkerTarget.'
        },
        prompt: {
          type: 'string',
          description: 'Question or prompt to send.'
        },
        systemPrompt: {
          type: 'string',
          description: 'Optional system instruction.'
        },
        reasoningEffort: {
          type: 'string',
          description: 'Optional thinking/reasoning effort override. Omit to use the user configured effort; when the user has not enabled model override in Settings, explicit reasoningEffort overrides are locked to the configured effort. Codex accepts the selected model supported values; Claude Code accepts low, medium, high, xhigh, and max; Custom Providers accept none, low, medium, high, xhigh.'
        },
        serviceTier: {
          type: 'string',
          description: 'Optional service tier override for Native Codex targets (e.g. default, priority, fast, flex, ultrafast). Omit to inherit externalCodexServiceTier or ~/.codex/config.toml.'
        },
        images: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional local image file paths to attach via Codex --image (Native Codex targets only).'
        },
        ephemeral: {
          type: 'boolean',
          description: 'Disable native CLI session persistence with Codex --ephemeral or Claude --no-session-persistence.'
        },
        timeoutMs: {
          type: 'integer',
          description: 'Optional request timeout in milliseconds.'
        }
      },
      required: ['prompt'],
      additionalProperties: false
    }
  },
  {
    name: 'external_worker_run',
    description: 'Delegate a local-codebase task to a Direct-API, Native OpenAI Codex, or native Claude Code external subagent (子智能体 (Powertools)). Always pass the absolute project cwd on launch or follow-up. Omit target and reasoningEffort by default to use the user configured Settings; when the user has not enabled model override in Settings, explicit target and reasoningEffort overrides are locked to the user configured settings. For parallel workers, launch each with waitMs: 0 (or async: true) so workers start even when Antigravity dispatches MCP calls serially, then group them with external_wait_workers({ members, until: "all", waitMs: 0 }). When a background call yields wakeArmed: true, stop polling and end your turn now because Antigravity will automatically wake you via <SYSTEM_MESSAGE> when finished; when wakeArmed is false, prefer Antigravity native schedule timer or bounded wait rather than tight polling. Ordinary calls default to a 120s wait (max 150s). Background workers have a 30-minute default execution timeout (max 60 min). Codex defaults to a 15-minute inactivity watchdog, and Claude Code defaults to 90 seconds. Use idleTimeoutMs to override it. Pass sessionId with a new prompt after completion to continue the session with full history. Permissions respect the user configured ceiling.',
    inputSchema: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'Optional target reference in <providerId>::<model>, codex::default, codex::<exact_slug>, claude::default, claude::<model>, mod:<adapterId>::default, or mod:<adapterId>::<model> format. Omit to use the user configured externalWorkerTarget; when the user has not enabled model override in Settings, explicit target overrides are locked to the configured externalWorkerTarget.'
        },
        prompt: {
          type: 'string',
          description: 'Clear task prompt or follow-up instructions for the external subagent. Required unless waitOnly is true with an existing sessionId.'
        },
        sessionId: {
          type: 'string',
          description: 'Optional sessionId returned by a previous external_worker_run call. Pass with waitOnly: true to continue waiting for a running background worker, or with prompt after completion to continue that session with full conversation history.'
        },
        role: {
          type: 'string',
          description: 'Short role title displayed in the Powertools subagent header and overview.'
        },
        cwd: {
          type: 'string',
          description: 'Always pass the absolute project workspace directory for launches and follow-ups. Omit for waitOnly status and result checks.'
        },
        permission: {
          type: 'string',
          enum: ['read-only', 'workspace-write', 'workspace-exec', 'full-access'],
          description: 'Requested permission tier, capped by user settings. Full access requires an explicit request and a full-access ceiling, and is available only for local Codex and Claude Code. Ignored when external_list_workers reports configured.permissionLocked: true; the tier set in Settings then always applies.'
        },
        reasoningEffort: {
          type: 'string',
          description: 'Optional thinking/reasoning effort override. Omit to use the user configured effort; when the user has not enabled model override in Settings, explicit reasoningEffort overrides are locked to the configured effort. Codex accepts the selected model supported values; Claude Code accepts low, medium, high, xhigh, and max; Custom Providers accept none, low, medium, high, xhigh.'
        },
        serviceTier: {
          type: 'string',
          description: 'Optional service tier override for Native Codex targets (e.g. default, priority, fast, flex, ultrafast). Omit to inherit externalCodexServiceTier or ~/.codex/config.toml.'
        },
        images: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional local image file paths to attach via Codex --image (Native Codex targets only).'
        },
        ephemeral: {
          type: 'boolean',
          description: 'Disable native CLI session persistence and resume with Codex --ephemeral or Claude --no-session-persistence (Claude also omits prompt, steps, and output body from local run records).'
        },
        maxSteps: {
          type: 'integer',
          description: 'Maximum multi-turn tool steps for Direct-API targets (default 12, max 32).'
        },
        timeoutMs: {
          type: 'integer',
          description: 'Optional total background worker execution timeout in milliseconds (default 1800000 = 30 min, clamped up to 3600000 = 60 min). Decoupled from per-call waitMs.'
        },
        idleTimeoutMs: {
          type: 'integer',
          minimum: 1,
          description: 'Optional native CLI inactivity timeout in milliseconds. Defaults to 15 minutes for Codex and 90 seconds for Claude Code.'
        },
        waitMs: {
          type: 'integer',
          description: 'Per-call wait in milliseconds (default 120000, positive values clamped to 50..150000). Set 0 to launch or check status immediately, yielding { status: "running", stillRunning: true, sessionId } if the worker is active.'
        },
        async: {
          type: 'boolean',
          description: 'When true, use waitMs: 0 unless a positive waitMs is explicitly supplied.'
        },
        contextWindow: {
          anyOf: [{ type: 'integer', minimum: 0 }, { type: 'string' }],
          description: 'Optional context window in tokens (for example 512000 or 512k). Omit to inherit; pass 0 to restore the model default.'
        },
        waitOnly: {
          type: 'boolean',
          description: 'When true with sessionId, attach to an already-running background worker (or retrieve its completed result) without starting a new turn or requiring prompt.'
        },
        batchId: {
          type: 'string',
          description: 'Optional batchId to group multiple background workers into a single coalesced completion wakeup.'
        },
        notifyOnComplete: {
          type: 'boolean',
          description: 'When true (default), arm native Antigravity reactive wakeup when this worker runs in the background so you can end your turn without polling.'
        },
        parentConversationId: {
          type: 'string',
          description: 'ID of the owning Antigravity conversation. Pass it when known, especially for parallel dispatch. Without a unique owner, the session appears under Unattributed.'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'external_wait_workers',
    description: 'Await or inspect a batch of one or more background external workers (until "all" or "any") and arm a single coalesced native Antigravity reactive wakeup when still pending. Pass batchId or members: [{ sessionId, runId? }] with until: "all" (default) or "any". With waitMs: 0 (default), returns immediately and arms native push wakeup if available (wakeArmed: true -> stop polling and end your turn now). When wakeArmed is false, prefer Antigravity native schedule timer or bounded wait rather than repeated polling.',
    inputSchema: {
      type: 'object',
      properties: {
        batchId: {
          type: 'string',
          description: 'Optional batchId previously returned by external_worker_run or external_wait_workers.'
        },
        members: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sessionId: {
                type: 'string',
                description: 'Worker sessionId to include in this batch.'
              },
              runId: {
                type: 'string',
                description: 'Optional pinned runId for this worker.'
              }
            },
            required: ['sessionId'],
            additionalProperties: false
          },
          description: 'Optional list of background worker members to group and await in this batch.'
        },
        until: {
          type: 'string',
          enum: ['all', 'any'],
          description: 'Wake/return condition: "all" (default, wait until every member is terminal) or "any" (wake/return as soon as at least one member finishes).'
        },
        waitMs: {
          type: 'integer',
          description: 'Per-call wait in milliseconds (default 0 to inspect/arm immediately; positive values clamped to 50..150000 for bounded synchronous waiting).'
        },
        notifyOnComplete: {
          type: 'boolean',
          description: 'When true (default), arm native Antigravity reactive wakeup when members are still pending.'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'external_stop_worker',
    description: 'Stop a running external worker by sessionId in the current verified conversation. A completed, aborted, or unknown worker is an idempotent no-op. Returns the actual status after briefly waiting for shutdown.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: {
          type: 'string',
          description: 'Session ID of the external worker to stop, as returned by external_worker_run or external_list_workers.'
        },
        reason: {
          type: 'string',
          description: 'Optional short reason for stopping the worker, echoed back in the response.'
        }
      },
      required: ['sessionId'],
      additionalProperties: false
    }
  }
];

function sleepWithAbort(ms, signal) {
  return new Promise(resolvePromise => {
    if (signal?.aborted) {
      resolvePromise('cancelled');
      return;
    }
    let settled = false;
    let timer = null;
    const finish = reason => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      resolvePromise(reason);
    };
    const onAbort = () => finish('cancelled');
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish('elapsed'), ms);
  });
}

function inferNativeBackend(target, sessionId) {
  const kind = parseExternalTarget(target).kind;
  if (kind === 'companion' || String(sessionId || '').startsWith('mod_')) return 'companion';
  if (kind === 'claude' || String(sessionId || '').startsWith('claude_')) return 'claude';
  if (kind === 'codex' || String(sessionId || '').startsWith('codex_')) return 'codex';
  return 'api';
}

function formatYieldMessage(wakeInfo = null) {
  if (!wakeInfo) return STILL_RUNNING_MESSAGE;
  if (wakeInfo.wakeArmed) {
    const batchPart = wakeInfo.batchId ? ` (batchId: ${wakeInfo.batchId})` : '';
    return `Worker is running in the background with native wakeup armed${batchPart}. Stop polling and end your turn now; Antigravity will automatically wake you via <SYSTEM_MESSAGE> when finished, then collect the result with external_wait_workers({ batchId }) or external_worker_run({ sessionId, waitOnly: true }).`;
  }
  const reason = wakeInfo.wakeFallbackReason ? ` (${wakeInfo.wakeFallbackReason})` : '';
  return `Worker is still running in the background; native push wakeup is unavailable${reason}. Prefer Antigravity native schedule (a single timer) or a bounded wait instead of tight polling, then call external_wait_workers or external_worker_run({ sessionId, waitOnly: true }) to continue waiting without restarting.`;
}

function buildStillRunningPayload(sessionId, worker = null, job = null, wakeInfo = null) {
  const serviceTier = normalizeOptionalServiceTier(worker?.serviceTier);
  const nowTs = Date.now();
  const startedAt = Number(worker?.startedAt) || Number(job?.startedAt) || nowTs;
  const elapsedMs = Math.max(0, nowTs - startedAt);
  const durationMs = Math.max(Number(worker?.durationMs) || 0, elapsedMs);
  const target = worker?.target || job?.target || '';
  const backend = worker?.backend || inferNativeBackend(target, sessionId);
  const effectiveRunId = worker?.runId || job?.runId || '';

  const parentConversationId = normalizeConversationId(worker?.parentConversationId || job?.parentConversationId || '');

  return {
    ok: true,
    status: 'running',
    stillRunning: true,
    sessionId,
    ...(effectiveRunId ? { runId: effectiveRunId } : {}),
    ...(parentConversationId ? { parentConversationId } : {}),
    role: worker?.role || job?.role || 'External Worker',
    backend,
    ...(target ? { target } : {}),
    ...(worker?.providerName ? { providerName: worker.providerName } : {}),
    model: worker?.model || '',
    phase: worker?.phase || 'running',
    step: Number(worker?.step) || 0,
    ...(Number.isFinite(worker?.maxSteps) && worker.maxSteps > 0 ? { maxSteps: worker.maxSteps } : {}),
    durationMs,
    ...(worker?.contextWindow ? { contextWindow: worker.contextWindow } : {}),
    ...(worker?.usage ? { usage: worker.usage } : {}),
    ...(worker?.speedTps !== undefined && worker?.speedTps !== null ? { speedTps: worker.speedTps } : {}),
    touchedFiles: Array.isArray(worker?.touchedFiles) ? worker.touchedFiles : [],
    ...(Number.isFinite(worker?.totalAdded) ? { totalAdded: worker.totalAdded } : {}),
    ...(Number.isFinite(worker?.totalRemoved) ? { totalRemoved: worker.totalRemoved } : {}),
    ...(worker?.claudeSessionId && !worker?.ephemeral ? { claudeSessionId: worker.claudeSessionId } : {}),
    ...(worker?.adapterId ? { adapterId: worker.adapterId } : {}),
    ...(worker?.adapterModId ? { adapterModId: worker.adapterModId } : {}),
    ...(worker?.adapterSessionId && !worker?.ephemeral ? { adapterSessionId: worker.adapterSessionId } : {}),
    ...(backend === 'claude' && worker?.ephemeral ? { ephemeral: true, resumable: false } : {}),
    ...(worker?.codexThreadId ? { codexThreadId: worker.codexThreadId } : {}),
    ...(worker?.reasoningEffort ? { reasoningEffort: worker.reasoningEffort } : {}),
    ...(serviceTier ? { serviceTier } : {}),
    resumeCommand: worker?.ephemeral ? '' : (worker?.resumeCommand || ''),
    ...(wakeInfo ? {
      ...(wakeInfo.batchId ? { batchId: wakeInfo.batchId } : {}),
      wakeArmed: Boolean(wakeInfo.wakeArmed),
      wakeMode: wakeInfo.wakeMode,
      ...(wakeInfo.wakeFallbackReason ? { wakeFallbackReason: wakeInfo.wakeFallbackReason } : {})
    } : {}),
    message: formatYieldMessage(wakeInfo)
  };
}

function normalizeDiskSessionResult(sessionId, session = null, worker = null) {
  const turns = Array.isArray(session?.turns) ? session.turns : [];
  const lastTurn = turns.length > 0 ? turns[turns.length - 1] : null;
  const sessionStatus = typeof session?.status === 'string' ? session.status : '';
  const workerStatus = typeof worker?.status === 'string' ? worker.status : '';
  const status = (sessionStatus && sessionStatus !== 'running')
    ? sessionStatus
    : (workerStatus || sessionStatus || 'completed');
  const ok = status === 'completed';
  const backend = session?.backend
    || worker?.backend
    || inferNativeBackend(session?.target || worker?.target || '', sessionId);
  const finalText = (typeof lastTurn?.finalText === 'string' && lastTurn.finalText)
    ? lastTurn.finalText
    : (typeof worker?.summary === 'string' ? worker.summary : '');
  const errorMsg = (typeof session?.error === 'string' && session.error)
    || (typeof lastTurn?.error === 'string' && lastTurn.error)
    || (typeof worker?.error === 'string' && worker.error)
    || (!ok ? `Worker ended with status: ${status}` : '');
  const code = !ok
    ? (status === 'aborted'
      ? 'ABORT_ERR'
      : (status === 'timeout'
        ? 'TIMEOUT'
        : (status === 'stale' ? 'worker-stale' : 'worker-failed')))
    : undefined;
  const touchedFiles = Array.isArray(session?.touchedFiles)
    ? session.touchedFiles
    : (Array.isArray(worker?.touchedFiles) ? worker.touchedFiles : []);
  const totalAdded = Number.isFinite(session?.totalAdded)
    ? session.totalAdded
    : (Number.isFinite(worker?.totalAdded) ? worker.totalAdded : 0);
  const totalRemoved = Number.isFinite(session?.totalRemoved)
    ? session.totalRemoved
    : (Number.isFinite(worker?.totalRemoved) ? worker.totalRemoved : 0);
  const usage = session?.usage || worker?.usage || {
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    totalTokens: 0
  };
  const contextWindow = session?.contextWindow || worker?.contextWindow || null;
  const speedTps = session?.speedTps ?? worker?.speedTps ?? null;
  const steps = Number(session?.step ?? lastTurn?.steps?.length ?? worker?.step ?? 0) || 0;
  const durationMs = Number(lastTurn?.durationMs ?? session?.durationMs ?? worker?.durationMs ?? 0) || 0;

  const parentConversationId = normalizeConversationId(session?.parentConversationId || worker?.parentConversationId || '');

  const diskEffort = session?.reasoningEffort || worker?.reasoningEffort || '';
  const diskRunId = session?.runId || worker?.runId || '';
  return {
    ok,
    backend,
    sessionId: session?.sessionId || worker?.sessionId || sessionId,
    ...(diskRunId ? { runId: diskRunId } : {}),
    ...(parentConversationId ? { parentConversationId } : {}),
    ...(backend === 'codex' ? {
      codexSource: session?.codexSource || worker?.codexSource || '',
      codexThreadId: session?.codexThreadId || worker?.codexThreadId || '',
      reasoningEffort: diskEffort,
      serviceTier: normalizeOptionalServiceTier(session?.serviceTier)
        || normalizeOptionalServiceTier(worker?.serviceTier) || '',
      resumeCommand: session?.resumeCommand || worker?.resumeCommand || ''
    } : backend === 'claude' ? {
      claudeSessionId: (session?.ephemeral || worker?.ephemeral) ? '' : (session?.claudeSessionId || worker?.claudeSessionId || ''),
      reasoningEffort: diskEffort,
      ...(session?.ephemeral || worker?.ephemeral ? { ephemeral: true, resumable: false } : {}),
      resumeCommand: (session?.ephemeral || worker?.ephemeral) ? '' : (session?.resumeCommand || worker?.resumeCommand || '')
    } : backend === 'companion' ? {
      adapterId: session?.adapterId || worker?.adapterId || '',
      adapterModId: session?.adapterModId || worker?.adapterModId || '',
      adapterSessionId: (session?.ephemeral || worker?.ephemeral) ? '' : (session?.adapterSessionId || worker?.adapterSessionId || ''),
      reasoningEffort: diskEffort,
      ...(session?.ephemeral || worker?.ephemeral ? { ephemeral: true, resumable: false } : {}),
      resumeCommand: (session?.ephemeral || worker?.ephemeral) ? '' : (session?.resumeCommand || worker?.resumeCommand || '')
    } : (diskEffort ? { reasoningEffort: diskEffort } : {})),
    target: session?.target || worker?.target || '',
    providerName: session?.providerName || worker?.providerName || '',
    model: session?.model || worker?.model || '',
    permission: session?.permission || worker?.permission || 'read-only',
    role: session?.role || worker?.role || 'External Worker',
    cwd: session?.cwd || worker?.cwd || '',
    text: finalText,
    finalText,
    touchedFiles,
    totalAdded,
    totalRemoved,
    usage,
    ...(contextWindow ? { contextWindow } : {}),
    speedTps,
    steps,
    durationMs,
    status,
    ...(!ok ? { code, error: errorMsg } : {})
  };
}

async function raceJobWithWait(job, { waitMs, signal, onProgress }) {
  if (job.done) {
    return { settled: true, result: job.result };
  }

  if (typeof onProgress === 'function') {
    job.progressListeners.add(onProgress);
  }

  let timer = null;
  let onAbort = null;
  try {
    return await new Promise(resolvePromise => {
      let finished = false;
      const done = val => {
        if (finished) return;
        finished = true;
        resolvePromise(val);
      };

      if (signal?.aborted) {
        done({ settled: false, reason: 'cancelled' });
        return;
      }

      job.promise.then(
        res => done({ settled: true, result: res }),
        err => done({
          settled: true,
          result: {
            ok: false,
            sessionId: job.sessionId,
            status: 'failed',
            code: err?.code || 'worker-exception',
            error: err?.message || String(err)
          }
        })
      );

      onAbort = () => done({ settled: false, reason: 'cancelled' });
      if (signal) signal.addEventListener('abort', onAbort, { once: true });

      timer = setTimeout(() => done({ settled: false, reason: 'wait-elapsed' }), waitMs);
    });
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    if (typeof onProgress === 'function') {
      job.progressListeners.delete(onProgress);
    }
  }
}

export function createExternalAgentMcpServer({
  service: injectedService,
  dataDir = resolveDataDir(),
  runtimeDir = join(dataDir, 'runtime'),
  env = process.env,
  fetchFn = globalThis.fetch,
  execFileFn,
  pluginRoot = PLUGIN_ROOT,
  now = () => Date.now(),
  writeMessage: writeMessageFn,
  maxFinishedJobs = MAX_FINISHED_BACKGROUND_JOBS
} = {}) {
  const service = injectedService || createExternalAgentService({ dataDir });
  const backgroundJobs = new Map();
  const inFlightRequests = new Map();
  const ownedBatchIds = new Set();
  const inFlightWakes = new Set();
  let shuttingDown = false;

  const writeMessage = typeof writeMessageFn === 'function'
    ? writeMessageFn
    : (msg => {
        try {
          process.stdout.write(JSON.stringify(msg) + '\n');
        } catch {}
      });

  function sendResult(id, result) {
    writeMessage({ jsonrpc: '2.0', id, result });
  }

  function sendError(id, code, message, data) {
    const err = { code, message };
    if (data !== undefined) err.data = data;
    writeMessage({ jsonrpc: '2.0', id, error: err });
  }

  function sendProgressNotification(progressToken, progress, total, message) {
    if (progressToken === undefined || progressToken === null) return;
    const params = {
      progressToken,
      progress,
      ...(Number.isFinite(total) && total > 0 ? { total } : {}),
      ...(message ? { message: String(message).slice(0, 240) } : {})
    };
    writeMessage({
      jsonrpc: '2.0',
      method: 'notifications/progress',
      params
    });
  }

  function pruneBackgroundJobs() {
    const cap = Math.max(1, Number(maxFinishedJobs) || MAX_FINISHED_BACKGROUND_JOBS);
    let finishedCount = 0;
    for (const job of backgroundJobs.values()) {
      if (job.done) finishedCount += 1;
    }
    if (finishedCount <= cap) return;
    for (const [sid, job] of backgroundJobs.entries()) {
      if (finishedCount <= cap) break;
      if (!job.done) continue;
      backgroundJobs.delete(sid);
      finishedCount -= 1;
    }
  }

  function readLiveWorker(sessionId) {
    if (typeof service.getWorkerStatus !== 'function') return null;
    try {
      const res = service.getWorkerStatus({ sessionId });
      return res?.found ? res.worker : null;
    } catch {
      return null;
    }
  }

  function readDiskDetail(sessionId, worker = null) {
    if (typeof service.getSessionDetail !== 'function') return null;
    try {
      const res = service.getSessionDetail({ sessionId });
      if (!res?.ok || (worker && !isSameWorkerRun(worker, res.session))) return null;
      return res.session;
    } catch {
      return null;
    }
  }

  function attachRunId(res, fallbackRunId) {
    if (!res || typeof res !== 'object' || Array.isArray(res)) return res;
    if (res.runId || !fallbackRunId || !res.sessionId) return res;
    return { ...res, runId: fallbackRunId };
  }

  function collectMemberStatusForWake(member) {
    const sid = normalizeSafeSessionId(member?.sessionId);
    if (!sid) return null;
    const job = backgroundJobs.get(sid);
    if (job) {
      if (job.done) {
        const res = job.result || {};
        const status = typeof res.status === 'string' && res.status
          ? res.status
          : (res.ok === true ? 'completed' : 'failed');
        return {
          sessionId: sid,
          status,
          runId: job.runId || res.runId || member.runId || '',
          altRunId: job.serviceRunId || res.runId || '',
          role: res.role || job.role || member.role || 'External Worker'
        };
      }
      const live = readLiveWorker(sid);
      return {
        sessionId: sid,
        status: 'running',
        runId: live?.runId || job.runId || member.runId || '',
        altRunId: job.serviceRunId || '',
        role: live?.role || job.role || member.role || 'External Worker'
      };
    }

    const live = readLiveWorker(sid);
    if (live && live.status === 'running') {
      return {
        sessionId: sid,
        status: 'running',
        runId: live.runId || member.runId || '',
        role: live.role || member.role || 'External Worker'
      };
    }
    const disk = readDiskDetail(sid, live);
    if (live || disk) {
      const status = live?.status || disk?.status || 'completed';
      return {
        sessionId: sid,
        status,
        runId: disk?.runId || live?.runId || member.runId || '',
        role: disk?.role || live?.role || member.role || 'External Worker'
      };
    }
    return {
      sessionId: sid,
      status: 'missing',
      runId: member.runId || '',
      role: member.role || 'External Worker'
    };
  }

  function scheduleWakeEvaluation(job) {
    if (shuttingDown) return;
    if (!job.yielded && !job.batchId && ownedBatchIds.size === 0) return;
    const task = (async () => {
      // Allow any active in-process waiter on job.promise to mark the batch acked first.
      await Promise.resolve();
      await Promise.resolve();
      if (shuttingDown) return;
      const armedBatches = listArmedBatchesForSession({
        dataDir,
        sessionId: job.sessionId,
        runId: job.runId
      });
      if (!armedBatches.length) return;
      for (const batch of armedBatches) {
        if (shuttingDown) return;
        const memberStatuses = {};
        for (const m of Array.isArray(batch.members) ? batch.members : []) {
          const st = collectMemberStatusForWake(m);
          if (st) memberStatuses[st.sessionId] = st;
        }
        const evalRes = evaluateBatchWakeup({
          dataDir,
          batchId: batch.batchId,
          memberStatuses,
          now
        });
        if (!evalRes.shouldDispatch || shuttingDown) continue;
        await dispatchWakeViaSidecarOrLocal({
          dataDir,
          runtimeDir,
          batchId: evalRes.batchId,
          generation: evalRes.generation,
          wakeToken: evalRes.wakeToken,
          env,
          fetchFn,
          execFileFn,
          now
        });
      }
    })().catch(() => {});
    inFlightWakes.add(task);
    task.finally(() => inFlightWakes.delete(task));
  }

  async function resolveWakePlan({
    batchId = '',
    members = [],
    until = 'all',
    ownerConversationId = '',
    ownerVerified = false,
    notifyOnComplete = true,
    autoSingleWorker = false
  }) {
    const cleanBatchId = normalizeBatchId(batchId);
    const settingEnabled = readExternalNativeWakeupSetting(dataDir);
    let wakeFallbackReason = '';
    let canPush = false;

    if (notifyOnComplete === false) {
      wakeFallbackReason = 'notify_disabled';
    } else if (!settingEnabled) {
      wakeFallbackReason = 'setting_disabled';
    } else if (!ownerVerified || !ownerConversationId) {
      wakeFallbackReason = 'owner_unverified';
    } else {
      const cap = await probeWakeupCapability({ dataDir, runtimeDir, env, fetchFn, pluginRoot });
      if (cap.nativePushAvailable) {
        canPush = true;
      } else {
        wakeFallbackReason = cap.sidecarAvailable ? 'agentapi_unavailable' : 'sidecar_unavailable';
      }
    }

    if (canPush) {
      const batch = createOrUpdateBatch({
        dataDir,
        batchId: cleanBatchId,
        members,
        until,
        ownerConversationId,
        ownerVerified: true,
        notifyOnComplete: true,
        autoSingleWorker,
        now
      });
      ownedBatchIds.add(batch.batchId);
      if (!autoSingleWorker) {
        supersedeAutoSingleBatches({
          dataDir,
          excludeBatchId: batch.batchId,
          sessionIds: members.map(m => m.sessionId),
          now
        });
      }
      return {
        batchId: batch.batchId,
        wakeArmed: true,
        wakeMode: 'push',
        wakeFallbackReason: ''
      };
    }

    let fallbackBatchId = cleanBatchId;
    if (!autoSingleWorker || cleanBatchId) {
      const batch = createOrUpdateBatch({
        dataDir,
        batchId: cleanBatchId,
        members,
        until,
        ownerConversationId,
        ownerVerified: Boolean(ownerVerified && ownerConversationId),
        notifyOnComplete: false,
        autoSingleWorker,
        now
      });
      fallbackBatchId = batch.batchId;
      ownedBatchIds.add(batch.batchId);
    }

    return {
      batchId: fallbackBatchId,
      wakeArmed: false,
      wakeMode: 'schedule_fallback',
      wakeFallbackReason
    };
  }

  // Finds an armed batch that will wake the waiting conversation. A wake meant only for this worker
  // moves to the conversation now waiting on it. A group batch stays with the conversation that made it.
  function claimArmedBatch({ sessionId, runId, owner }) {
    const armed = listArmedBatchesForSession({ dataDir, sessionId, runId });
    const ownerId = owner?.verified && owner.source === 'pre-tool-hook' ? owner.conversationId : '';
    if (!ownerId) return armed[0] || null;
    const own = armed.find(batch => batch.ownerConversationId === ownerId);
    if (own) return own;
    const single = armed.find(batch => batch.autoSingleWorker === true);
    if (!single) return null;
    return createOrUpdateBatch({
      dataDir,
      batchId: single.batchId,
      until: single.until,
      ownerConversationId: ownerId,
      ownerVerified: true,
      autoSingleWorker: true,
      now
    });
  }

  async function waitOnBackgroundJob(job, { waitMs, signal, onProgress, waitOnly = false, notifyOnComplete, batchId = '', wakeOwner = null }) {
    job.activeWaiters += 1;
    let settledResult = null;
    let didSettle = false;
    try {
      if (waitMs === 0) {
        // Let an already-settled worker record its result without waiting on a timer.
        await Promise.resolve();
      } else {
        const outcome = await raceJobWithWait(job, { waitMs, signal, onProgress });
        if (outcome.settled) {
          didSettle = true;
          settledResult = outcome.result;
        }
      }
      if (!didSettle && job.done) {
        didSettle = true;
        settledResult = job.result;
      }
    } finally {
      job.activeWaiters = Math.max(0, job.activeWaiters - 1);
    }

    if (didSettle) {
      if (waitOnly || job.yielded || job.batchId || ownedBatchIds.size > 0) {
        try {
          markBatchAcked({
            dataDir,
            batchId: normalizeBatchId(batchId) || '',
            sessionId: job.sessionId,
            runId: job.runId,
            now
          });
        } catch {}
      }
      pruneBackgroundJobs();
      return attachRunId(settledResult, job.runId);
    }

    job.yielded = true;
    const liveWorker = readLiveWorker(job.sessionId);
    if (liveWorker?.runId) {
      job.serviceRunId = liveWorker.runId;
      job.runId = liveWorker.runId;
    }

    const effectiveNotify = notifyOnComplete !== undefined
      ? (notifyOnComplete !== false)
      : (job.notifyOnComplete !== false);
    const requestedBatchId = normalizeBatchId(batchId);

    let wakeInfo = null;
    let ownBatchId = job.batchId || '';
    if (waitOnly && !requestedBatchId && effectiveNotify) {
      const armed = claimArmedBatch({ sessionId: job.sessionId, runId: job.runId, owner: wakeOwner });
      if (armed) {
        wakeInfo = {
          batchId: armed.batchId,
          wakeArmed: true,
          wakeMode: 'push',
          wakeFallbackReason: ''
        };
      } else if (listArmedBatchesForSession({ dataDir, sessionId: job.sessionId, runId: job.runId }).length) {
        // Another conversation's group is armed for this worker, so this one needs its own batch.
        ownBatchId = '';
      }
    }

    if (!wakeInfo) {
      const targetBatchId = requestedBatchId || ownBatchId;
      const isExplicitBatch = Boolean(requestedBatchId || (ownBatchId && !job.autoSingleBatch));
      wakeInfo = await resolveWakePlan({
        batchId: targetBatchId,
        members: [{
          sessionId: job.sessionId,
          runId: job.runId,
          role: liveWorker?.role || job.role
        }],
        until: 'all',
        ownerConversationId: job.verifiedOwnerId || '',
        ownerVerified: job.ownerVerified === true,
        notifyOnComplete: effectiveNotify,
        autoSingleWorker: !isExplicitBatch
      });
      if (wakeInfo.batchId && !job.batchId) {
        job.batchId = wakeInfo.batchId;
        job.autoSingleBatch = !isExplicitBatch;
      }
    }

    return buildStillRunningPayload(job.sessionId, liveWorker, job, wakeInfo);
  }

  async function waitOnExternalDiskWorker(sessionId, initialWorker, { waitMs, signal, onProgress, wakeOwner = null, notifyOnComplete = true, batchId = '' }) {
    const deadline = Date.now() + waitMs;
    const pollIntervalMs = Math.min(250, Math.max(20, Math.floor(waitMs / 4)));
    let latestWorker = initialWorker;
    let lastEmitKey = `${latestWorker?.updatedAt || 0}:${latestWorker?.phase || ''}:${latestWorker?.step || 0}`;

    while (Date.now() < deadline && !signal?.aborted) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const reason = await sleepWithAbort(Math.min(pollIntervalMs, remaining), signal);
      if (reason === 'cancelled') break;

      const statusRes = typeof service.getWorkerStatus === 'function'
        ? service.getWorkerStatus({ sessionId })
        : null;
      if (!statusRes?.found) {
        const diskDetail = readDiskDetail(sessionId);
        if (diskDetail && diskDetail.status !== 'running') {
          try { markBatchAcked({ dataDir, sessionId, runId: diskDetail.runId || '', now }); } catch {}
          return normalizeDiskSessionResult(sessionId, diskDetail, null);
        }
        break;
      }

      latestWorker = statusRes.worker;
      if (latestWorker?.status !== 'running') {
        const diskDetail = readDiskDetail(sessionId, latestWorker);
        try { markBatchAcked({ dataDir, sessionId, runId: diskDetail?.runId || latestWorker?.runId || '', now }); } catch {}
        return normalizeDiskSessionResult(sessionId, diskDetail, latestWorker);
      }

      const emitKey = `${latestWorker.updatedAt || 0}:${latestWorker.phase || ''}:${latestWorker.step || 0}`;
      if (emitKey !== lastEmitKey) {
        lastEmitKey = emitKey;
        if (typeof onProgress === 'function') {
          onProgress({
            phase: latestWorker.phase || 'running',
            step: latestWorker.step,
            maxSteps: latestWorker.maxSteps,
            detail: latestWorker.phase || 'running'
          });
        }
      }
    }

    const finalStatus = typeof service.getWorkerStatus === 'function'
      ? service.getWorkerStatus({ sessionId })
      : null;
    if (finalStatus?.found && finalStatus.worker?.status !== 'running') {
      const diskDetail = readDiskDetail(sessionId, finalStatus.worker);
      try { markBatchAcked({ dataDir, sessionId, runId: diskDetail?.runId || finalStatus.worker?.runId || '', now }); } catch {}
      return normalizeDiskSessionResult(sessionId, diskDetail, finalStatus.worker);
    }

    const finalWorker = finalStatus?.found ? finalStatus.worker : latestWorker;
    const armed = claimArmedBatch({ sessionId, runId: finalWorker?.runId || '', owner: wakeOwner });
    const wakeInfo = armed
      ? {
          batchId: armed.batchId,
          wakeArmed: true,
          wakeMode: 'push',
          wakeFallbackReason: ''
        }
      : {
          batchId: normalizeBatchId(batchId),
          wakeArmed: false,
          wakeMode: 'schedule_fallback',
          wakeFallbackReason: 'cross_process_worker'
        };
    return buildStillRunningPayload(sessionId, finalWorker, null, wakeInfo);
  }

  function snapshotBatchMembers(members, until = 'all') {
    const results = [];
    const pending = [];
    const missing = [];

    for (const member of members) {
      const sid = member.sessionId;
      const job = backgroundJobs.get(sid);
      if (job) {
        if (job.done) {
          results.push(attachRunId(job.result, job.runId));
        } else {
          const live = readLiveWorker(sid);
          if (live?.runId) {
            job.serviceRunId = live.runId;
            job.runId = live.runId;
          }
          pending.push(buildStillRunningPayload(sid, live, job, null));
        }
        continue;
      }

      const live = readLiveWorker(sid);
      const disk = live?.status === 'running' ? null : readDiskDetail(sid, live);
      if (!live && !disk) {
        missing.push({
          sessionId: sid,
          ...(member.runId ? { runId: member.runId } : {}),
          status: 'missing',
          error: `Worker session not found: ${sid}`
        });
        continue;
      }

      const currentStatus = live?.status || disk?.status || 'completed';
      if (currentStatus === 'running') {
        pending.push(buildStillRunningPayload(sid, live || disk, null, null));
      } else {
        results.push(normalizeDiskSessionResult(sid, disk, live));
      }
    }

    const completedCount = results.length;
    const pendingCount = pending.length;
    const terminalCount = results.length + missing.length;
    const conditionMet = until === 'any'
      ? terminalCount >= 1
      : pendingCount === 0;

    return {
      results,
      pending,
      missing,
      completedCount,
      pendingCount,
      conditionMet
    };
  }

  async function waitForBatchCondition(members, { until, waitMs, signal }) {
    const deadline = now() + waitMs;
    const trackedJobs = [];
    let hasDiskPending = false;
    for (const m of members) {
      const job = backgroundJobs.get(m.sessionId);
      if (job && !job.done) {
        trackedJobs.push(job);
      } else if (!job) {
        const live = readLiveWorker(m.sessionId);
        const disk = live?.status === 'running' ? null : readDiskDetail(m.sessionId, live);
        if ((live?.status || disk?.status) === 'running') {
          hasDiskPending = true;
        }
      }
    }

    for (const job of trackedJobs) job.activeWaiters += 1;
    let timer = null;
    let onAbort = null;
    try {
      while (!signal?.aborted) {
        const snap = snapshotBatchMembers(members, until);
        if (snap.conditionMet) return snap;
        const remaining = deadline - now();
        if (remaining <= 0) return snap;

        const activeInMem = members
          .map(m => backgroundJobs.get(m.sessionId))
          .filter(j => j && !j.done);

        const waitSlice = (!hasDiskPending && activeInMem.length > 0)
          ? remaining
          : Math.min(remaining, Math.min(200, Math.max(20, Math.floor(waitMs / 4))));

        await new Promise(resolvePromise => {
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            if (timer) { clearTimeout(timer); timer = null; }
            if (signal && onAbort) { signal.removeEventListener('abort', onAbort); onAbort = null; }
            resolvePromise();
          };
          onAbort = finish;
          if (signal) signal.addEventListener('abort', onAbort, { once: true });
          timer = setTimeout(finish, waitSlice);
          if (until === 'any' || hasDiskPending) {
            for (const j of activeInMem) j.promise.then(finish, finish);
          } else if (activeInMem.length > 0) {
            Promise.allSettled(activeInMem.map(j => j.promise)).then(finish);
          }
        });
      }
      return snapshotBatchMembers(members, until);
    } finally {
      if (timer) clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      for (const job of trackedJobs) {
        job.activeWaiters = Math.max(0, job.activeWaiters - 1);
      }
    }
  }

  async function handleExternalWaitWorkers(args, { signal }) {
    const cleanBatchId = normalizeBatchId(args.batchId || '');
    if (args.batchId !== undefined && args.batchId !== null && String(args.batchId).trim() && !cleanBatchId) {
      return {
        ok: false,
        code: 'invalid-batch-id',
        error: 'Invalid batchId format'
      };
    }

    const existingBatch = cleanBatchId ? readBatch({ dataDir, batchId: cleanBatchId }) : null;
    const rawMembers = Array.isArray(args.members) ? args.members : [];
    const bySession = new Map();

    for (const m of Array.isArray(existingBatch?.members) ? existingBatch.members : []) {
      const sid = normalizeSafeSessionId(m?.sessionId);
      if (!sid) continue;
      bySession.set(sid, {
        sessionId: sid,
        runId: normalizeSafeSessionId(m?.runId || ''),
        role: m?.role || 'External Worker'
      });
    }
    for (const m of rawMembers) {
      const sid = normalizeSafeSessionId(m?.sessionId);
      if (!sid) continue;
      const prev = bySession.get(sid);
      const job = backgroundJobs.get(sid);
      const live = !job ? readLiveWorker(sid) : null;
      bySession.set(sid, {
        sessionId: sid,
        runId: normalizeSafeSessionId(m?.runId || '') || prev?.runId || job?.runId || live?.runId || '',
        role: job?.role || live?.role || prev?.role || 'External Worker'
      });
    }

    // Refresh runId/role from live in-memory jobs when missing
    for (const [sid, m] of bySession.entries()) {
      const job = backgroundJobs.get(sid);
      if (job) {
        if (!m.runId && job.runId) m.runId = job.runId;
        if (job.role) m.role = job.role;
      }
    }

    const effectiveMembers = [...bySession.values()];
    if (!effectiveMembers.length) {
      if (cleanBatchId && !existingBatch) {
        return {
          ok: false,
          code: 'batch-not-found',
          error: `Batch not found: ${cleanBatchId}`
        };
      }
      return {
        ok: false,
        code: 'members-required',
        error: 'Provide batchId or a non-empty members array'
      };
    }

    const until = args.until === 'any'
      ? 'any'
      : (args.until === 'all' ? 'all' : (existingBatch?.until === 'any' ? 'any' : 'all'));
    const notifyOnComplete = args.notifyOnComplete !== false;
    const waitMs = (args.waitMs === undefined || args.waitMs === null)
      ? 0
      : normalizeWaitMs(args.waitMs, false);

    // Resolve verified wake owner from hook/env, existing verified batch, or unanimously verified member jobs
    const directOwner = resolveVerifiedWakeOwner({
      dataDir,
      toolName: 'external_wait_workers',
      batchId: cleanBatchId,
      sessionId: effectiveMembers.length === 1 ? effectiveMembers[0].sessionId : '',
      memberSessionIds: effectiveMembers.map(m => m.sessionId),
      env,
      now
    });

    let effectiveOwnerVerified = false;
    let effectiveOwnerId = '';
    if (directOwner.verified) {
      effectiveOwnerVerified = true;
      effectiveOwnerId = directOwner.conversationId;
    } else if (existingBatch?.ownerVerified === true && existingBatch.ownerConversationId) {
      effectiveOwnerVerified = true;
      effectiveOwnerId = existingBatch.ownerConversationId;
    } else {
      const memberOwners = new Set();
      let allMembersVerified = effectiveMembers.length > 0;
      for (const m of effectiveMembers) {
        const job = backgroundJobs.get(m.sessionId);
        if (!job || job.ownerVerified !== true || !job.verifiedOwnerId) {
          allMembersVerified = false;
          break;
        }
        memberOwners.add(job.verifiedOwnerId);
      }
      if (allMembersVerified && memberOwners.size === 1) {
        effectiveOwnerVerified = true;
        effectiveOwnerId = [...memberOwners][0];
      }
    }

    let snap = snapshotBatchMembers(effectiveMembers, until);
    if (!snap.conditionMet && waitMs > 0) {
      snap = await waitForBatchCondition(effectiveMembers, { until, waitMs, signal });
    }

    const finalBatchId = cleanBatchId || allocateBatchId();
    ownedBatchIds.add(finalBatchId);

    if (snap.conditionMet) {
      if (!existingBatch) {
        createOrUpdateBatch({
          dataDir,
          batchId: finalBatchId,
          members: effectiveMembers,
          until,
          ownerConversationId: effectiveOwnerId,
          ownerVerified: effectiveOwnerVerified,
          notifyOnComplete: false,
          autoSingleWorker: false,
          now
        });
      }
      markBatchAcked({ dataDir, batchId: finalBatchId, now });
      for (const res of snap.results) {
        if (res?.sessionId) {
          try { markBatchAcked({ dataDir, sessionId: res.sessionId, runId: res.runId || '', now }); } catch {}
        }
      }
      if (until === 'all') {
        supersedeAutoSingleBatches({
          dataDir,
          excludeBatchId: finalBatchId,
          sessionIds: effectiveMembers.map(m => m.sessionId),
          now
        });
      }

      const doneMsg = snap.pendingCount === 0
        ? `All ${snap.completedCount} worker(s) in batch ${finalBatchId} have finished.`
        : `${snap.completedCount} worker(s) finished and ${snap.pendingCount} remain pending in batch ${finalBatchId}. Call external_wait_workers({ batchId: "${finalBatchId}", until: "all", waitMs: 0 }) to await the rest.`;

      return {
        ok: true,
        batchId: finalBatchId,
        until,
        ready: true,
        pendingCount: snap.pendingCount,
        completedCount: snap.completedCount,
        results: snap.results,
        pending: snap.pending,
        missing: snap.missing,
        wakeArmed: false,
        wakeMode: 'completed',
        wakeFallbackReason: '',
        message: doneMsg
      };
    }

    // Still pending: arm coalesced batch wakeup (superseding individual auto single-worker batches) or return schedule fallback
    const wakeInfo = await resolveWakePlan({
      batchId: finalBatchId,
      members: effectiveMembers,
      until,
      ownerConversationId: effectiveOwnerId,
      ownerVerified: effectiveOwnerVerified,
      notifyOnComplete,
      autoSingleWorker: false
    });

    const pendingMessage = wakeInfo.wakeArmed
      ? `Batch ${wakeInfo.batchId} (${snap.pendingCount} pending, ${snap.completedCount} completed, until: "${until}") has native wakeup armed. Stop polling and end your turn now; Antigravity will automatically send one coalesced <SYSTEM_MESSAGE> when ready, then call external_wait_workers({ batchId: "${wakeInfo.batchId}" }).`
      : `Batch ${wakeInfo.batchId} (${snap.pendingCount} pending, ${snap.completedCount} completed, until: "${until}") is running; native push wakeup is unavailable (${wakeInfo.wakeFallbackReason}). Use Antigravity native schedule (a single timer) or bounded wait, then call external_wait_workers({ batchId: "${wakeInfo.batchId}" }).`;

    return {
      ok: true,
      batchId: wakeInfo.batchId || finalBatchId,
      until,
      ready: false,
      pendingCount: snap.pendingCount,
      completedCount: snap.completedCount,
      results: snap.results,
      pending: snap.pending,
      missing: snap.missing,
      wakeArmed: wakeInfo.wakeArmed,
      wakeMode: wakeInfo.wakeMode,
      wakeFallbackReason: wakeInfo.wakeFallbackReason,
      message: pendingMessage
    };
  }

  async function handleStopWorker(args, { signal, meta }) {
    const sessionId = normalizeSafeSessionId(args.sessionId);
    if (sessionId.length < 4) {
      return { ok: false, code: 'invalid-session-id', error: 'sessionId must be 4 to 128 letters, digits, dashes, or underscores, starting with a letter or digit' };
    }
    const settings = readExternalSubagentSettings(dataDir);
    if (!settings.enabled || !settings.externalSubagents) {
      return { ok: false, code: 'disabled', error: 'Powertools external subagents are disabled in Settings.' };
    }

    const owner = normalizeConversationId(env.ANTIGRAVITY_CONVERSATION_ID) || resolveVerifiedWakeOwner({
      dataDir,
      toolName: 'external_stop_worker',
      toolCallId: meta?.toolCallId ?? meta?.tool_call_id,
      sessionId,
      env,
      now
    }).conversationId;
    if (!owner) {
      return { ok: false, code: 'worker-owner-unverified', error: 'This conversation could not be verified. Use Stop in the Powertools UI.' };
    }

    const reason = typeof args.reason === 'string'
      ? args.reason.replace(/[\r\n\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_STOP_REASON_CHARS)
      : '';
    const reasonField = reason ? { reason } : {};
    const getWorker = () => {
      const worker = readLiveWorker(sessionId) || readDiskDetail(sessionId);
      if (worker?.sessionId !== sessionId || normalizeConversationId(worker.parentConversationId) !== owner) return null;
      return worker;
    };
    const worker = getWorker();
    const runId = normalizeSafeSessionId(worker?.runId);
    const noOp = (status = 'not-running') => ({
      ok: true,
      sessionId,
      aborted: false,
      status,
      ...reasonField
    });
    if (worker?.status !== 'running') return noOp(worker?.status);
    if (!runId) {
      return { ok: false, code: 'worker-run-unverified', error: 'This worker run could not be verified. Use Stop in the Powertools UI.' };
    }
    if (signal?.aborted) return { ok: false, code: 'ABORT_ERR', error: 'Stop request cancelled' };
    if (typeof service.abortWorker !== 'function') {
      return { ok: false, code: 'abort-unsupported', error: 'This external agent service does not support aborting workers' };
    }

    const result = service.abortWorker({ sessionId, expectedRunId: runId, ownerConversationId: owner });
    if (!result?.ok) {
      return { ok: false, code: result?.code || 'abort-failed', error: result?.error || 'Could not signal the worker' };
    }
    const statusForRun = () => {
      const current = getWorker();
      return current?.runId === runId ? current.status : 'not-running';
    };
    if (!result.signaled) return noOp(result.status || statusForRun());

    try {
      markBatchAcked({ dataDir, sessionId, runId, ownerConversationId: owner, now });
    } catch {}

    const deadline = performance.now() + STOP_WORKER_SETTLE_TIMEOUT_MS;
    let status = statusForRun();
    while (status === 'running' && !signal?.aborted && performance.now() < deadline) {
      await sleepWithAbort(STOP_WORKER_POLL_MS, signal);
      status = statusForRun();
    }
    return {
      ok: true,
      sessionId,
      aborted: true,
      status,
      ...reasonField,
      ...(status === 'running' ? { stillRunning: true } : {}),
      message: status === 'running'
        ? 'Abort was signalled. Use external_worker_run with waitOnly to wait for shutdown.'
        : `Worker status after signalling abort: ${status}.`
    };
  }

  async function handleExternalWorkerRun(args, { signal, onProgress, meta = null }) {
    const waitOnly = args.waitOnly === true;
    const waitMs = normalizeWaitMs(args.waitMs, args.async === true);
    const cleanSessionId = typeof args.sessionId === 'string' ? args.sessionId.trim() : '';
    const requestedBatchId = normalizeBatchId(args.batchId || '');
    const hasNotifyArg = args.notifyOnComplete !== undefined;
    const notifyOnComplete = args.notifyOnComplete !== false;

    if (waitOnly) {
      if (!cleanSessionId) {
        return {
          ok: false,
          code: 'session-id-required',
          error: 'sessionId is required when waitOnly is true'
        };
      }

      const waitOwner = resolveVerifiedWakeOwner({
        dataDir,
        toolName: 'external_worker_run',
        sessionId: cleanSessionId,
        batchId: requestedBatchId,
        explicitId: args.parentConversationId || args.conversationId || '',
        meta,
        env,
        now
      });

      const existingJob = backgroundJobs.get(cleanSessionId);
      if (existingJob) {
        // The last conversation to wait on the worker is the one to wake.
        if (waitOwner.verified && (!existingJob.ownerVerified || waitOwner.source === 'pre-tool-hook')) {
          existingJob.ownerVerified = true;
          existingJob.verifiedOwnerId = waitOwner.conversationId;
          existingJob.ownerSource = waitOwner.source;
        }
        return await waitOnBackgroundJob(existingJob, {
          waitMs,
          signal,
          onProgress,
          waitOnly: true,
          notifyOnComplete: hasNotifyArg ? notifyOnComplete : undefined,
          batchId: requestedBatchId,
          wakeOwner: waitOwner
        });
      }

      const statusRes = typeof service.getWorkerStatus === 'function'
        ? service.getWorkerStatus({ sessionId: cleanSessionId })
        : null;
      const worker = statusRes?.found ? statusRes.worker : null;
      const diskDetail = worker?.status === 'running' ? null : readDiskDetail(cleanSessionId, worker);

      if (!statusRes?.found && !diskDetail) {
        return {
          ok: false,
          code: 'session-not-found',
          error: statusRes?.error || `Worker session not found: ${cleanSessionId}`
        };
      }

      const currentStatus = worker?.status || diskDetail?.status || 'completed';
      if (currentStatus !== 'running') {
        try {
          markBatchAcked({
            dataDir,
            batchId: requestedBatchId,
            sessionId: cleanSessionId,
            runId: diskDetail?.runId || worker?.runId || '',
            now
          });
        } catch {}
        return normalizeDiskSessionResult(cleanSessionId, diskDetail, worker);
      }
      if (waitMs === 0) {
        const armed = claimArmedBatch({ sessionId: cleanSessionId, runId: (worker || diskDetail)?.runId || '', owner: waitOwner });
        const wakeInfo = armed
          ? {
              batchId: armed.batchId,
              wakeArmed: true,
              wakeMode: 'push',
              wakeFallbackReason: ''
            }
          : {
              batchId: requestedBatchId,
              wakeArmed: false,
              wakeMode: 'schedule_fallback',
              wakeFallbackReason: 'cross_process_worker'
            };
        return buildStillRunningPayload(cleanSessionId, worker || diskDetail, null, wakeInfo);
      }

      return await waitOnExternalDiskWorker(cleanSessionId, worker || diskDetail, {
        waitMs,
        signal,
        onProgress,
        wakeOwner: waitOwner,
        notifyOnComplete,
        batchId: requestedBatchId
      });
    }

    if (typeof args.prompt !== 'string' || !args.prompt.trim()) {
      return {
        ok: false,
        code: 'prompt-required',
        error: 'Prompt must be a non-empty string unless waitOnly is true with sessionId'
      };
    }

    // If this sessionId is already actively running in this MCP server, never spawn a duplicate child.
    if (cleanSessionId) {
      const activeJob = backgroundJobs.get(cleanSessionId);
      if (activeJob && !activeJob.done) {
        return await waitOnBackgroundJob(activeJob, {
          waitMs,
          signal,
          onProgress,
          waitOnly: false,
          notifyOnComplete: hasNotifyArg ? notifyOnComplete : undefined,
          batchId: requestedBatchId
        });
      }
    }

    const isResume = Boolean(cleanSessionId);
    const cwd = typeof args.cwd === 'string' ? args.cwd.trim() : '';
    const jobSessionId = isResume
      ? cleanSessionId
      : (typeof service.allocateSessionId === 'function'
        ? service.allocateSessionId(args.target)
        : fallbackAllocateSessionId(args.target));
    const workerTimeoutMs = normalizeWorkerTimeoutMs(args.timeoutMs);
    const jobRole = typeof args.role === 'string' && args.role.trim()
      ? args.role.trim().slice(0, 80)
      : 'External Worker';
    const jobTarget = typeof args.target === 'string' ? args.target.trim() : '';
    const wakeOwner = resolveVerifiedWakeOwner({
      dataDir,
      toolName: 'external_worker_run',
      prompt: args.prompt,
      cwd,
      role: jobRole,
      sessionId: isResume ? cleanSessionId : '',
      batchId: requestedBatchId,
      explicitId: args.parentConversationId || args.conversationId || '',
      meta,
      env,
      now
    });
    const existingResumeParent = isResume
      ? normalizeConversationId(readLiveWorker(cleanSessionId)?.parentConversationId || readDiskDetail(cleanSessionId)?.parentConversationId || '')
      : '';
    const resolvedParentConversationId = (wakeOwner.verified && wakeOwner.source === 'pre-tool-hook' ? wakeOwner.conversationId : '')
      || existingResumeParent
      || resolveParentConversationId({
        explicitId: args.parentConversationId || args.conversationId || '',
        meta,
        toolName: 'external_worker_run',
        prompt: args.prompt,
        role: jobRole,
        cwd,
        allowActiveIdFallback: Boolean(cwd),
        sessionId: isResume ? cleanSessionId : '',
        dataDir,
        env
      });
    const effectiveOwnerVerified = wakeOwner.verified === true && (
      wakeOwner.source === 'pre-tool-hook' ||
      resolvedParentConversationId === wakeOwner.conversationId
    );
    const effectiveVerifiedOwnerId = effectiveOwnerVerified ? wakeOwner.conversationId : '';

    const job = {
      sessionId: jobSessionId,
      runId: allocateRunId(),
      serviceRunId: '',
      parentConversationId: resolvedParentConversationId,
      ownerVerified: effectiveOwnerVerified,
      verifiedOwnerId: effectiveVerifiedOwnerId,
      ownerSource: effectiveOwnerVerified ? (wakeOwner.source || '') : '',
      batchId: requestedBatchId,
      autoSingleBatch: !requestedBatchId,
      notifyOnComplete,
      activeWaiters: 0,
      startedAt: now(),
      finishedAt: null,
      role: jobRole,
      target: jobTarget,
      done: false,
      yielded: false,
      result: null,
      error: null,
      progressListeners: new Set(),
      promise: null
    };

    // Refresh Map insertion order so pruning removes oldest finished entries first.
    backgroundJobs.delete(jobSessionId);
    backgroundJobs.set(jobSessionId, job);

    const forwardProgress = evt => {
      if (evt?.runId && !job.serviceRunId) {
        job.serviceRunId = evt.runId;
        job.runId = evt.runId;
      }
      for (const listener of [...job.progressListeners]) {
        try { listener(evt); } catch {}
      }
    };

    const runOpts = {
      target: args.target,
      prompt: args.prompt,
      sessionId: isResume ? cleanSessionId : '',
      ...(isResume ? {} : { initialSessionId: jobSessionId }),
      ...(resolvedParentConversationId ? { parentConversationId: resolvedParentConversationId } : {}),
      ...(meta ? { meta } : {}),
      role: args.role,
      cwd,
      permission: args.permission,
      reasoningEffort: args.reasoningEffort,
      contextWindow: args.contextWindow,
      serviceTier: args.serviceTier,
      images: args.images,
      ephemeral: args.ephemeral,
      maxSteps: args.maxSteps,
      timeoutMs: workerTimeoutMs,
      ...(args.idleTimeoutMs === undefined ? {} : { idleTimeoutMs: args.idleTimeoutMs }),
      onProgress: forwardProgress
    };

    let rawPromise;
    try {
      rawPromise = Promise.resolve(service.runWorker(runOpts));
    } catch (err) {
      rawPromise = Promise.reject(err);
    }

    job.promise = rawPromise.then(
      res => {
        if (res?.runId) {
          job.serviceRunId = res.runId;
          if (!job.yielded) job.runId = res.runId;
        }
        const finalRes = attachRunId(res, job.runId);
        job.done = true;
        job.finishedAt = now();
        job.result = finalRes;
        if (finalRes?.ok === false && !finalRes.sessionId && !job.yielded && backgroundJobs.get(jobSessionId) === job) {
          backgroundJobs.delete(jobSessionId);
        }
        pruneBackgroundJobs();
        scheduleWakeEvaluation(job);
        return finalRes;
      },
      err => {
        const errPayload = {
          ok: false,
          sessionId: jobSessionId,
          runId: job.runId,
          status: 'failed',
          code: err?.code || 'worker-exception',
          error: err?.message || String(err)
        };
        job.done = true;
        job.finishedAt = now();
        job.error = err;
        job.result = errPayload;
        pruneBackgroundJobs();
        scheduleWakeEvaluation(job);
        return errPayload;
      }
    );

    return await waitOnBackgroundJob(job, {
      waitMs,
      signal,
      onProgress,
      waitOnly: false,
      notifyOnComplete,
      batchId: requestedBatchId
    });
  }

  async function handleExternalListWorkers(args) {
    const filterConvId = normalizeConversationId(args.conversationId || '');
    const rawList = await service.listWorkers({
      forceCodexCatalog: Boolean(args.forceCodexCatalog),
      ...(args.forceCatalog ? { forceCatalog: true } : {}),
      ...(args.includeClaudeCatalog ? { includeClaudeCatalog: true } : {}),
      ...(args.forceClaudeCatalog ? { forceClaudeCatalog: true } : {}),
      ...(args.includeCompanionCatalog ? { includeCompanionCatalog: true } : {}),
      ...(args.forceCompanionCatalog ? { forceCompanionCatalog: true } : {}),
      ...(filterConvId ? { conversationId: filterConvId } : {})
    });
    const activeWorkers = Array.isArray(rawList?.activeWorkers)
      ? rawList.activeWorkers.map(worker => {
          const job = worker?.sessionId ? backgroundJobs.get(worker.sessionId) : null;
          const runId = worker?.runId || job?.runId || '';
          return {
            ...worker,
            ...(runId ? { runId } : {}),
            stillRunning: worker?.status !== 'stale'
          };
        })
      : [];

    const seenActiveIds = new Set(activeWorkers.map(w => w?.sessionId).filter(Boolean));
    for (const [sid, job] of backgroundJobs.entries()) {
      if (job.done || seenActiveIds.has(sid)) continue;
      if (filterConvId && normalizeConversationId(job.parentConversationId || '') !== filterConvId) continue;
      activeWorkers.unshift({
        sessionId: sid,
        ...(job.runId ? { runId: job.runId } : {}),
        ...(job.parentConversationId ? { parentConversationId: job.parentConversationId } : {}),
        role: job.role,
        target: job.target,
        backend: inferNativeBackend(job.target, sid),
        status: 'running',
        phase: 'running',
        startedAt: job.startedAt,
        durationMs: Math.max(0, now() - job.startedAt),
        stillRunning: true
      });
    }

    const nativeWakeupEnabled = readExternalNativeWakeupSetting(dataDir);
    const wakeProbe = await probeWakeupCapability({ dataDir, runtimeDir, env, fetchFn, pluginRoot });

    return {
      ...rawList,
      activeWorkers,
      wakeupCapability: {
        enabled: nativeWakeupEnabled,
        nativePushAvailable: Boolean(nativeWakeupEnabled && wakeProbe.nativePushAvailable),
        via: wakeProbe.via,
        sidecarAvailable: wakeProbe.sidecarAvailable,
        preToolHookConfigured: wakeProbe.preToolHookConfigured
      },
      backgroundWaitHint: LIST_WORKERS_WAIT_HINT
    };
  }

  async function handleToolCall(params, signal) {
    const name = typeof params?.name === 'string' ? params.name : '';
    const args = (params?.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments))
      ? params.arguments
      : {};
    const progressToken = params?._meta?.progressToken;

    let progressStep = 0;
    const onProgress = evt => {
      progressStep += 1;
      const phase = evt?.phase ? `[${evt.phase}] ` : '';
      const detail = evt?.detail || '';
      const total = Number.isFinite(evt?.maxSteps) && evt.maxSteps > 0 ? evt.maxSteps : undefined;
      const current = Number.isFinite(evt?.step) && evt.step > 0 ? evt.step : progressStep;
      sendProgressNotification(progressToken, current, total, `${phase}${detail}`.trim());
    };

    try {
      let payload;
      if ((name === 'external_ask' || name === 'external_worker_run')
          && normalizeOptionalServiceTier(args.serviceTier) === null) {
        payload = { ok: false, code: 'invalid-service-tier', error: 'Invalid Codex service tier' };
      } else if ((name === 'external_ask' || name === 'external_worker_run')
          && normalizeOptionalEphemeral(args.ephemeral) === null) {
        payload = { ok: false, code: 'invalid-ephemeral', error: 'ephemeral must be a boolean' };
      } else if ((name === 'external_ask' || name === 'external_worker_run')
          && args.images !== undefined && args.images !== null
          && !normalizeOptionalCodexImages(args.images, { checkExists: false }).ok) {
        const imgCheck = normalizeOptionalCodexImages(args.images, { checkExists: false });
        payload = { ok: false, code: imgCheck.code || 'invalid-image', error: imgCheck.error || 'Invalid image path' };
      } else if (name === 'external_list_workers') {
        payload = await handleExternalListWorkers(args);
      } else if (name === 'external_ask') {
        payload = await service.ask({
          target: args.target,
          prompt: args.prompt,
          systemPrompt: args.systemPrompt,
          reasoningEffort: args.reasoningEffort,
          serviceTier: args.serviceTier,
          images: args.images,
          ephemeral: args.ephemeral,
          timeoutMs: args.timeoutMs,
          signal
        });
      } else if (name === 'external_worker_run') {
        payload = await handleExternalWorkerRun(args, {
          signal,
          meta: (params?._meta && typeof params._meta === 'object') ? params._meta : null,
          onProgress: (progressToken !== undefined && progressToken !== null) ? onProgress : null
        });
      } else if (name === 'external_wait_workers') {
        payload = await handleExternalWaitWorkers(args, { signal });
      } else if (name === 'external_stop_worker') {
        payload = await handleStopWorker(args, { signal, meta: params?._meta });
      } else {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ ok: false, code: 'unknown-tool', error: `Unknown tool: ${name}` }) }]
        };
      }

      return {
        isError: payload?.ok === false,
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
      };
    } catch (err) {
      return {
        isError: true,
        content: [{
          type: 'text',
          text: JSON.stringify({
            ok: false,
            code: err?.code || 'tool-exception',
            error: err?.message || String(err)
          }, null, 2)
        }]
      };
    }
  }

  async function dispatchMessage(msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      sendError(null, -32600, 'Invalid Request');
      return;
    }

    const hasId = Object.hasOwn(msg, 'id') && msg.id !== undefined;
    const id = hasId ? msg.id : null;
    const method = typeof msg.method === 'string' ? msg.method : '';
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

    if (!hasId) {
      if (method === 'notifications/cancelled') {
        const reqId = params.requestId;
        const controller = inFlightRequests.get(reqId);
        if (controller) {
          try { controller.abort(new Error(params.reason || 'Cancelled by client')); } catch {}
        }
      }
      return;
    }

    if (method === 'initialize') {
      const requestedVersion = typeof params.protocolVersion === 'string' && params.protocolVersion.trim()
        ? params.protocolVersion.trim()
        : '2024-11-05';
      sendResult(id, {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: {}
        },
        serverInfo: SERVER_INFO
      });
      return;
    }

    if (method === 'ping') {
      sendResult(id, {});
      return;
    }

    if (method === 'tools/list') {
      sendResult(id, { tools: TOOLS });
      return;
    }

    if (method === 'tools/call') {
      const controller = new AbortController();
      inFlightRequests.set(id, controller);
      try {
        const toolResult = await handleToolCall(params, controller.signal);
        sendResult(id, toolResult);
      } catch (err) {
        sendResult(id, {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ ok: false, error: err?.message || String(err) }) }]
        });
      } finally {
        inFlightRequests.delete(id);
      }
      return;
    }

    sendError(id, -32601, `Method not found: ${method}`);
  }

  async function shutdown({ abortActive = true, graceMs = 150, settleTimeoutMs = 500 } = {}) {
    shuttingDown = true;
    try {
      suppressBatchesForShutdown({
        dataDir,
        sessionIds: [...backgroundJobs.keys()],
        batchIds: [...ownedBatchIds],
        now
      });
    } catch {}

    for (const controller of inFlightRequests.values()) {
      try { controller.abort(new Error('Server shutting down')); } catch {}
    }

    const activeJobs = [...backgroundJobs.values()].filter(j => !j.done);
    if (!activeJobs.length) return;

    if (graceMs > 0) {
      await settleWithin(Promise.allSettled(activeJobs.map(j => j.promise)), graceMs);
    }

    const remaining = activeJobs.filter(j => !j.done);
    if (!remaining.length) return;

    if (abortActive && typeof service.abortWorker === 'function') {
      for (const job of remaining) {
        try { service.abortWorker({ sessionId: job.sessionId }); } catch {}
      }
      await settleWithin(Promise.allSettled(remaining.map(j => j.promise)), settleTimeoutMs);
    }
  }

  return {
    serverInfo: SERVER_INFO,
    tools: TOOLS,
    backgroundJobs,
    inFlightWakes,
    handleToolCall,
    dispatchMessage,
    shutdown
  };
}

function normalizeRealPath(p) {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const selfPath = normalizeRealPath(fileURLToPath(import.meta.url));
    const entryPath = normalizeRealPath(process.argv[1]);
    return process.platform === 'win32'
      ? selfPath.toLowerCase() === entryPath.toLowerCase()
      : selfPath === entryPath;
  } catch {
    return false;
  }
}

async function settleWithin(promise, timeoutMs) {
  let timer;
  try {
    await Promise.race([promise, new Promise(resolvePromise => {
      timer = setTimeout(resolvePromise, timeoutMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

function startStdioServer() {
  const server = createExternalAgentMcpServer({
    dataDir: resolveDataDir()
  });

  const inFlightDispatches = new Set();
  let shutdownTask;

  const trackDispatch = parsed => {
    if (shutdownTask) return;
    const task = server.dispatchMessage(parsed).catch(err => {
      if (parsed && Object.hasOwn(parsed, 'id')) {
        try {
          process.stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            id: parsed.id,
            error: { code: -32603, message: err?.message || 'Internal error' }
          }) + '\n');
        } catch {}
      }
    });
    inFlightDispatches.add(task);
    task.finally(() => inFlightDispatches.delete(task));
    return task;
  };

  const finishStdioShutdown = () => {
    shutdownTask ??= (async () => {
      try {
        await server.shutdown({ abortActive: true, graceMs: 0, settleTimeoutMs: 3000 });
      } catch {}
      await settleWithin(Promise.allSettled([...inFlightDispatches]), 2000);
      await settleWithin(new Promise(resolvePromise => process.stdout.write('', resolvePromise)), 500);
    })().finally(() => process.exit(0));
    return shutdownTask;
  };

  process.stdout.on('error', () => {});

  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        try {
          process.stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' }
          }) + '\n');
        } catch {}
        continue;
      }
      trackDispatch(parsed);
    }
  });

  process.stdin.on('end', () => {
    const trailing = buffer.trim();
    if (trailing) {
      try {
        const parsed = JSON.parse(trailing);
        trackDispatch(parsed);
      } catch {
        try {
          process.stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' }
          }) + '\n');
        } catch {}
      }
    }
    finishStdioShutdown().catch(() => {});
  });

  const handleSignal = () => { finishStdioShutdown().catch(() => {}); };
  process.once('SIGTERM', handleSignal);
  process.once('SIGINT', handleSignal);
}

if (isMainModule()) {
  startStdioServer();
}
