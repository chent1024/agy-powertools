import { knownModelName, parseWorkspaceUri } from './database.mjs';
import { parseChecklist, parseUpdateSteps } from './progress.mjs';

const REMOTE_CONTROL_ID_RE = /^rc~[a-zA-Z0-9_-]{1,64}~[a-zA-Z0-9_-]{1,120}$/;
const MAX_REMOTE_STEPS = 4000;
const MAX_REMOTE_GENERATIONS = 2000;
const MAX_TOOL_CALLS_PER_STEP = 64;
const MAX_TOOL_ARGS_CHARS = 8000;
const MAX_STEP_CONTENT_CHARS = 12000;
const MAX_TASK_MD_CHARS = 32000;
const MAX_CONTEXT_GROUPS = 32;
const MAX_CONTEXT_CHILDREN = 64;
const MAX_RETRY_ERRORS = 16;

export function isRemoteControlConversationId(id) {
  return typeof id === 'string' && REMOTE_CONTROL_ID_RE.test(id);
}

function finiteNonNeg(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function finiteNullableMs(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function finiteEpochMs(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cleanText(value, maxChars = 512) {
  if (typeof value !== 'string') return '';
  return value.length > maxChars ? value.slice(0, maxChars) : value;
}

function safeParseToolArgs(rawArgs) {
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) return rawArgs;
  if (typeof rawArgs !== 'string') return {};
  const trimmed = rawArgs.trim();
  if (!trimmed || trimmed.length > MAX_TOOL_ARGS_CHARS) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeContextBreakdown(rawContext) {
  if (!rawContext || typeof rawContext !== 'object') return null;
  const maxTokens = finiteNonNeg(rawContext.maxTokens ?? rawContext.maxContextTokens, 0);
  if (!(maxTokens > 0)) return null;
  const usedTokens = finiteNonNeg(rawContext.usedTokens ?? rawContext.estimatedTokensUsed, 0);
  const rawCategories = Array.isArray(rawContext.categories)
    ? rawContext.categories
    : (Array.isArray(rawContext.groups) ? rawContext.groups : []);
  const categories = rawCategories.slice(0, MAX_CONTEXT_GROUPS).map((group, index) => {
    const rawChildren = Array.isArray(group?.children)
      ? group.children
      : (Array.isArray(group?.items) ? group.items : []);
    const children = rawChildren.slice(0, MAX_CONTEXT_CHILDREN).map(child => ({
      label: cleanText(child?.label || child?.name || '', 160),
      tokens: finiteNonNeg(child?.tokens ?? child?.numTokens ?? child?.estimatedTokens, 0)
    })).filter(c => c.label || c.tokens > 0);
    return {
      key: cleanText(group?.key || `group-${index}`, 64) || `group-${index}`,
      label: cleanText(group?.label || group?.name || '', 160),
      tokens: finiteNonNeg(group?.tokens ?? group?.numTokens ?? group?.estimatedTokens, 0),
      children,
      tone: 'active'
    };
  }).filter(g => g.label || g.tokens > 0 || g.children.length > 0);
  return { usedTokens, maxTokens, categories };
}

function normalizeWorkspaces(raw) {
  const list = Array.isArray(raw?.workspaces) ? raw.workspaces : [];
  const workspaces = [];
  for (const entry of list.slice(0, 16)) {
    if (!entry || typeof entry !== 'object') continue;
    const folderParsed = parseWorkspaceUri(entry.folderUri || entry.workspaceFolderAbsoluteUri || entry.gitRootUri || entry.gitRootAbsoluteUri || entry.path || '');
    if (!folderParsed) continue;
    const gitRootParsed = parseWorkspaceUri(entry.gitRootUri || entry.gitRootAbsoluteUri || '');
    const repoName = cleanText(entry.repoName || '', 200).trim();
    const recordedBranch = cleanText(entry.recordedBranch || entry.branchName || '', 200).trim();
    workspaces.push({
      name: folderParsed.name,
      path: folderParsed.path,
      ...(gitRootParsed ? { gitRootPath: gitRootParsed.path } : {}),
      ...(repoName ? { repoName } : {}),
      ...(recordedBranch ? { recordedBranch } : {})
    });
  }
  if (!workspaces.length && typeof raw?.workspaceUri === 'string' && raw.workspaceUri.trim()) {
    const parsed = parseWorkspaceUri(raw.workspaceUri);
    if (parsed) workspaces.push({ name: parsed.name, path: parsed.path });
  }
  if (!workspaces.length) return { workspace: null, workspaceDetails: null };
  const projectId = cleanText(raw?.projectId || '', 160).trim();
  const worktreeId = cleanText(raw?.worktreeId || '', 160).trim();
  const workspace = { name: workspaces[0].name, path: workspaces[0].path };
  const workspaceDetails = {
    ...workspaces[0],
    ...(projectId ? { projectId } : {}),
    ...(worktreeId ? { worktreeId } : {}),
    workspaces
  };
  return { workspace, workspaceDetails };
}

export function normalizeRemoteTrajectoryPayload(conversationId, raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawSteps = Array.isArray(source.steps) ? source.steps.slice(0, MAX_REMOTE_STEPS) : [];
  const rawGenerations = Array.isArray(source.generatorMetadata) ? source.generatorMetadata.slice(0, MAX_REMOTE_GENERATIONS) : [];

  const times = new Map();
  const plannerToolCallIds = new Map();
  const checkpointSteps = [];
  const checkpointRequests = [];
  let latestCheckpoint = null;
  const steps = [];
  const plannerUsageByStep = new Map();
  const coveredSteps = new Set();
  const coveredRequestIds = new Set();

  for (let i = 0; i < rawSteps.length; i++) {
    const item = rawSteps[i];
    if (!item || typeof item !== 'object') continue;
    const stepIndex = Number.isInteger(item.stepIndex) && item.stepIndex >= 0
      ? item.stepIndex
      : (Number.isInteger(item.step_index) && item.step_index >= 0 ? item.step_index : i);
    const createdMs = finiteEpochMs(item.createdMs);
    const startedMs = finiteEpochMs(item.startedMs);
    const viewableMs = finiteEpochMs(item.viewableMs);
    const finishedMs = finiteEpochMs(item.finishedMs);
    const completedMs = finiteEpochMs(item.completedMs);
    const timing = { createdMs, viewableMs, finishedMs, completedMs, startedMs };
    const toolCallId = cleanText(item.toolCallId || item.tool_call_id || '', 160).trim();
    if (toolCallId) timing.toolCallId = toolCallId;
    if (createdMs !== null || startedMs !== null || viewableMs !== null || finishedMs !== null || completedMs !== null || toolCallId) {
      times.set(stepIndex, timing);
    }

    const rawType = String(item.type || '').trim().toUpperCase();
    const stepStatus = Number.isInteger(item.status) ? item.status : null;

    if (rawType === 'CHECKPOINT') {
      const isCompaction = Boolean(item.isCompaction) || stepStatus === 5;
      const summaryTokens = finiteNonNeg(item.summaryTokens, 0);
      if (isCompaction) {
        checkpointSteps.push(stepIndex);
        if (stepStatus === null || stepStatus === 3) {
          latestCheckpoint = { stepIndex, summaryTokens };
        }
      }
      if (item.modelUsage && typeof item.modelUsage === 'object') {
        const mu = item.modelUsage;
        const inputTokens = finiteNonNeg(mu.inputTokens, 0);
        const cacheReadTokens = finiteNonNeg(mu.cacheReadTokens, 0);
        const outputTokens = finiteNonNeg(mu.outputTokens, 0);
        const thinkingTokens = finiteNonNeg(mu.thinkingOutputTokens ?? mu.thinkingTokens, 0);
        const responseTokens = finiteNonNeg(mu.responseOutputTokens ?? mu.responseTokens, 0);
        const requestId = cleanText(mu.requestId || mu.responseId || mu.messageId || '', 160).trim();
        const modelEnum = finiteNonNeg(mu.model ?? item.generatorModel, 0) || null;
        if (inputTokens > 0 || cacheReadTokens > 0 || outputTokens > 0) {
          const endMs = completedMs ?? finishedMs;
          const startAnchorMs = createdMs ?? startedMs;
          const durationMs = startAnchorMs !== null && endMs !== null && endMs >= startAnchorMs ? endMs - startAnchorMs : null;
          checkpointRequests.push({
            stepIndex,
            modelEnum,
            modelName: cleanText(mu.modelName || item.modelName || knownModelName(modelEnum) || '', 160),
            requestId,
            timestampMs: startAnchorMs ?? endMs,
            durationMs,
            inputTokens,
            cacheReadTokens,
            outputTokens,
            thinkingTokens,
            responseTokens,
            isCompaction
          });
        }
      }
      continue;
    }

    const stepType = ['USER_INPUT', 'PLANNER_RESPONSE', 'GENERIC', 'ERROR_MESSAGE'].includes(rawType)
      ? rawType
      : 'GENERIC';
    const stepObj = {
      step_index: stepIndex,
      type: stepType,
      content: cleanText(item.content || '', MAX_STEP_CONTENT_CHARS),
      ...(createdMs !== null ? { created_at: new Date(createdMs).toISOString() } : {})
    };

    if (stepType === 'PLANNER_RESPONSE') {
      const modelEnum = finiteNonNeg(item.generatorModel ?? item.modelUsage?.model, 0) || null;
      const stepModel = cleanText(item.model || knownModelName(modelEnum) || '', 160).trim();
      if (stepModel) stepObj.model = stepModel;
      const mu = item.modelUsage && typeof item.modelUsage === 'object' ? item.modelUsage : null;
      if (mu) {
        stepObj.input_tokens = finiteNonNeg(mu.inputTokens, 0);
        stepObj.cache_read_tokens = finiteNonNeg(mu.cacheReadTokens, 0);
        stepObj.output_tokens = finiteNonNeg(mu.outputTokens, 0);
        plannerUsageByStep.set(stepIndex, { mu, modelEnum, stepModel, timing, executionId: cleanText(item.executionId || '', 160) });
      }
      const rawCalls = Array.isArray(item.toolCalls) ? item.toolCalls.slice(0, MAX_TOOL_CALLS_PER_STEP) : [];
      if (rawCalls.length) {
        const calls = [];
        const ids = [];
        for (const call of rawCalls) {
          if (!call || typeof call !== 'object') continue;
          const id = cleanText(call.id || '', 160).trim();
          const name = cleanText(call.name || '', 160).trim();
          if (!name) continue;
          const args = safeParseToolArgs(call.args ?? call.argumentsJson);
          calls.push({ ...(id ? { id } : {}), name, args });
          ids.push(id);
        }
        if (calls.length) {
          stepObj.tool_calls = calls;
          plannerToolCallIds.set(stepIndex, ids);
        }
      }
    } else if (stepType === 'GENERIC') {
      if (toolCallId) stepObj.tool_call_id = toolCallId;
      const toolName = cleanText(item.toolName || item.tool_name || '', 160).trim();
      if (toolName) stepObj.tool_name = toolName;
      if (stepStatus === 4) stepObj.status = 'error';
      else if (stepStatus === 3) stepObj.status = 'ok';
    }

    steps.push(stepObj);
  }

  steps.sort((a, b) => a.step_index - b.step_index);

  const generations = [];
  for (let i = 0; i < rawGenerations.length; i++) {
    const gm = rawGenerations[i];
    if (!gm || typeof gm !== 'object') continue;
    const stepIndices = Array.isArray(gm.stepIndices)
      ? gm.stepIndices.filter(idx => Number.isInteger(idx) && idx >= 0).slice(0, 64)
      : [];
    const modelEnum = finiteNonNeg(gm.modelEnum ?? gm.model ?? gm.planModel, 0) || null;
    const executionModelEnum = finiteNonNeg(gm.executionModelEnum ?? gm.executionModel, 0) || null;
    const responseModel = cleanText(gm.responseModel || '', 160).trim();
    const responseModelFull = cleanText(gm.responseModelFull || '', 200).trim();
    const modelName = cleanText(gm.modelDisplayName || gm.modelName || responseModel || knownModelName(modelEnum) || '', 160).trim();
    const hasInput = gm.inputTokens !== undefined && gm.inputTokens !== null;
    const hasCache = gm.cacheReadTokens !== undefined && gm.cacheReadTokens !== null;
    let inputTokens = finiteNonNeg(gm.inputTokens, 0);
    let cacheReadTokens = finiteNonNeg(gm.cacheReadTokens, 0);
    let outputTokens = finiteNonNeg(gm.outputTokens, 0);
    let thinkingTokens = finiteNonNeg(gm.thinkingTokens ?? gm.thinkingOutputTokens, 0);
    let responseTokens = finiteNonNeg(gm.responseTokens ?? gm.responseOutputTokens, 0);
    let apiProvider = finiteNonNeg(gm.apiProvider, 0) || null;
    let serviceTier = cleanText(gm.serviceTier || '', 64).trim();
    let requestId = cleanText(gm.requestId || '', 160).trim();
    let ttftMs = finiteNullableMs(gm.ttftMs);
    let streamingMs = finiteNullableMs(gm.streamingMs);
    const context = normalizeContextBreakdown(gm.context || gm.contextWindow);
    let hasUsage = hasInput || hasCache || outputTokens > 0 || Boolean(context);

    // If chatModel metadata was stripped (PROD_UI fallback), hydrate from matching PLANNER_RESPONSE step modelUsage.
    if (!hasUsage) {
      for (const idx of stepIndices) {
        const fallback = plannerUsageByStep.get(idx);
        if (!fallback) continue;
        inputTokens = finiteNonNeg(fallback.mu.inputTokens, 0);
        cacheReadTokens = finiteNonNeg(fallback.mu.cacheReadTokens, 0);
        outputTokens = finiteNonNeg(fallback.mu.outputTokens, 0);
        thinkingTokens = finiteNonNeg(fallback.mu.thinkingOutputTokens ?? fallback.mu.thinkingTokens, 0);
        responseTokens = finiteNonNeg(fallback.mu.responseOutputTokens ?? fallback.mu.responseTokens, 0);
        apiProvider = apiProvider || finiteNonNeg(fallback.mu.apiProvider, 0) || null;
        serviceTier = serviceTier || cleanText(fallback.mu.serviceTier || '', 64).trim();
        requestId = requestId || cleanText(fallback.mu.requestId || fallback.mu.responseId || fallback.mu.messageId || '', 160).trim();
        if (ttftMs === null && fallback.timing.createdMs !== null && fallback.timing.viewableMs !== null && fallback.timing.viewableMs >= fallback.timing.createdMs) {
          ttftMs = fallback.timing.viewableMs - fallback.timing.createdMs;
        }
        if (streamingMs === null && fallback.timing.viewableMs !== null && fallback.timing.finishedMs !== null && fallback.timing.finishedMs >= fallback.timing.viewableMs) {
          streamingMs = fallback.timing.finishedMs - fallback.timing.viewableMs;
        }
        hasUsage = inputTokens > 0 || cacheReadTokens > 0 || outputTokens > 0;
        break;
      }
    }

    const error = cleanText(gm.error || '', 400).trim();
    const retryErrors = Array.isArray(gm.retryErrors)
      ? gm.retryErrors.map(e => cleanText(String(e || ''), 300).trim()).filter(Boolean).slice(0, MAX_RETRY_ERRORS)
      : [];
    const retries = finiteNonNeg(gm.retries, 0);
    if (!hasUsage && !error && !retries && !retryErrors.length) continue;

    for (const idx of stepIndices) coveredSteps.add(idx);
    if (requestId) coveredRequestIds.add(requestId);
    generations.push({
      executionId: cleanText(gm.executionId || '', 160).trim(),
      error,
      stepIndices,
      modelName,
      responseModel,
      responseModelFull,
      apiProvider,
      serviceTier,
      modelEnum,
      executionModelEnum,
      role: executionModelEnum ? (modelEnum === executionModelEnum ? 'execution' : 'planner') : '',
      providerInputTokens: (hasInput || hasCache || inputTokens > 0 || cacheReadTokens > 0) ? (inputTokens + cacheReadTokens) : null,
      inputTokens,
      cacheReadTokens,
      outputTokens,
      thinkingTokens,
      responseTokens,
      requestId,
      retries,
      retryErrors,
      ttftMs,
      streamingMs,
      context
    });
  }

  // Fallback: synthesize generations for PLANNER_RESPONSE steps with modelUsage not covered by generatorMetadata
  for (const [stepIndex, info] of plannerUsageByStep) {
    if (coveredSteps.has(stepIndex)) continue;
    const inputTokens = finiteNonNeg(info.mu.inputTokens, 0);
    const cacheReadTokens = finiteNonNeg(info.mu.cacheReadTokens, 0);
    const outputTokens = finiteNonNeg(info.mu.outputTokens, 0);
    if (!(inputTokens > 0 || cacheReadTokens > 0 || outputTokens > 0)) continue;
    const requestId = cleanText(info.mu.requestId || info.mu.responseId || info.mu.messageId || '', 160).trim();
    if (requestId && coveredRequestIds.has(requestId)) continue;
    if (requestId) coveredRequestIds.add(requestId);
    const ttftMs = info.timing.createdMs !== null && info.timing.viewableMs !== null && info.timing.viewableMs >= info.timing.createdMs
      ? info.timing.viewableMs - info.timing.createdMs
      : null;
    const streamingMs = info.timing.viewableMs !== null && info.timing.finishedMs !== null && info.timing.finishedMs >= info.timing.viewableMs
      ? info.timing.finishedMs - info.timing.viewableMs
      : null;
    // Keep step order: the last entry is read as the latest request.
    const later = generations.findIndex(gen => gen.stepIndices?.length && Math.min(...gen.stepIndices) > stepIndex);
    generations.splice(later < 0 ? generations.length : later, 0, {
      executionId: info.executionId,
      error: '',
      stepIndices: [stepIndex],
      modelName: info.stepModel || knownModelName(info.modelEnum) || '',
      responseModel: '',
      responseModelFull: '',
      apiProvider: finiteNonNeg(info.mu.apiProvider, 0) || null,
      serviceTier: cleanText(info.mu.serviceTier || '', 64).trim(),
      modelEnum: info.modelEnum,
      executionModelEnum: null,
      role: '',
      providerInputTokens: inputTokens + cacheReadTokens,
      inputTokens,
      cacheReadTokens,
      outputTokens,
      thinkingTokens: finiteNonNeg(info.mu.thinkingOutputTokens ?? info.mu.thinkingTokens, 0),
      responseTokens: finiteNonNeg(info.mu.responseOutputTokens ?? info.mu.responseTokens, 0),
      requestId,
      retries: 0,
      retryErrors: [],
      ttftMs,
      streamingMs,
      context: null
    });
  }

  // Deduplicate checkpoint requests already covered by generations
  const filteredCheckpointRequests = checkpointRequests.filter(cp => (
    !coveredSteps.has(cp.stepIndex) && (!cp.requestId || !coveredRequestIds.has(cp.requestId))
  ));

  const { workspace, workspaceDetails } = normalizeWorkspaces(source);
  const database = {
    generations,
    times,
    checkpointSteps,
    latestCheckpoint,
    checkpointRequests: filteredCheckpointRequests,
    workspace,
    workspaceDetails,
    plannerToolCallIds
  };

  const taskMarkdown = cleanText(source.taskMarkdown || '', MAX_TASK_MD_CHARS);
  const taskUpdatedAtMs = finiteEpochMs(source.taskUpdatedAtMs);
  const progressSnapshot = {
    mdTasks: taskMarkdown ? parseChecklist(taskMarkdown) : [],
    mdUpdatedAtMs: taskMarkdown ? taskUpdatedAtMs : null,
    hasTaskMd: Boolean(taskMarkdown),
    nativeSteps: parseUpdateSteps(steps, database)
  };

  return {
    conversationId,
    steps,
    database,
    progressSnapshot
  };
}
