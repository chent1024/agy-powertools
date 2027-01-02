import { createHash } from 'node:crypto';
import { aiAssistRequestOptions, completeText } from './ai-provider.mjs';
import { redactSensitiveText } from './sensitive-text.mjs';
import { mapTargetLang } from './translator.mjs';

const FENCED_BLOCK_RE = /(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g;
const TOOL_XML_BLOCK_RE = /<(?:tool_call|tool_use|tool_result|tool_output|function_call|function_response|antml:invoke|antml:function_calls)[^>]*>[\s\S]*?<\/(?:tool_call|tool_use|tool_result|tool_output|function_call|function_response|antml:invoke|antml:function_calls)>/gi;
const TOOL_LOG_LINE_RE = /^[ \t]*(?:\[(?:tool|stdout|stderr|command|exec|debug|trace)[^\]]*\]|Command exited with code \d+|Command output:|Exit code:\s*\d+|\$\s+\S+.*|at\s+\S+\s+\([^)]+:\d+:\d+\))[^\n]*$/gim;

const REASONING_MODEL_RE = /(?:^|[/:])(?:o1|o3|o4|gpt-5|deepseek-r1|qwq|gemini-(?:2\.5|[3-9]|\d{2,}|helium|neon|carbon|hydrogen|argon))(?:$|[-_./:])|[-_/:](?:reasoner|thinking|r1)(?:$|[-_./:])/i;
// GLM 5+ and DeepSeek V4+ Flash IDs, which the native effort picker also treats as reasoning models.
const REASONING_FLASH_MODEL_RE = /(?:^|[/:])(?:glm-(?:[5-9]|\d{2,})|deepseek-v(?:[4-9]|\d{2,}))(?:\.\d+)?-flash(?:$|[-_./:])/i;

function isReasoningModel(model, modelMeta) {
  const efforts = modelMeta?.reasoningEfforts;
  if (Array.isArray(efforts)) return efforts.some(effort => effort !== 'none');
  const id = String(model || '').trim();
  return REASONING_MODEL_RE.test(id) || REASONING_FLASH_MODEL_RE.test(id);
}

function redactIntentText(raw, secret) {
  const text = redactSensitiveText(raw);
  return secret ? text.replaceAll(secret, '[REDACTED]') : text;
}

function stripCodeAndToolNoise(raw, secret = '') {
  if (typeof raw !== 'string') return '';
  let text = redactIntentText(raw, secret).replace(/\r\n/g, '\n');
  text = text.replace(FENCED_BLOCK_RE, '$1[code block]');
  text = text.replace(TOOL_XML_BLOCK_RE, ' ');
  text = text.replace(TOOL_LOG_LINE_RE, ' ');
  // Collapse consecutive [code block] markers and excessive whitespace.
  text = text.replace(/(?:\[code block\]\s*){2,}/g, '[code block]\n');
  text = text.replace(/[ \t]{2,}/g, ' ');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

function normalizeTurns(turns, secret = '') {
  if (!Array.isArray(turns) || !turns.length) return [];

  // Detect paired turn objects: { user, assistant } / { prompt, response } / { userText, assistantText }
  const looksPaired = turns.some(
    t => t && typeof t === 'object'
      && ('user' in t || 'assistant' in t || 'prompt' in t || 'response' in t || 'userText' in t || 'assistantText' in t)
  );

  if (looksPaired) {
    const pairs = [];
    for (const item of turns) {
      if (!item || typeof item !== 'object') continue;
      const user = stripCodeAndToolNoise(item.user ?? item.prompt ?? item.userText ?? '', secret);
      const assistant = stripCodeAndToolNoise(item.assistant ?? item.response ?? item.assistantText ?? '', secret);
      if (user || assistant) pairs.push({ user, assistant });
    }
    return pairs.slice(-2);
  }

  // Otherwise interpret as role-based messages: [{ role: 'user' | 'assistant', content/text }]
  const pairs = [];
  let current = null;
  for (const msg of turns) {
    if (!msg || typeof msg !== 'object') continue;
    const role = String(msg.role || '').trim().toLowerCase();
    if (role !== 'user' && role !== 'assistant') continue;
    const text = stripCodeAndToolNoise(msg.content ?? msg.text ?? '', secret);
    if (!text) continue;
    if (role === 'user') {
      if (current && (current.user || current.assistant)) pairs.push(current);
      current = { user: text, assistant: '' };
    } else {
      if (!current) current = { user: '', assistant: text };
      else current.assistant = current.assistant ? `${current.assistant}\n${text}` : text;
    }
  }
  if (current && (current.user || current.assistant)) pairs.push(current);
  return pairs.slice(-2);
}

function takeHead(text, limit) {
  if (limit <= 0 || !text) return '';
  if (text.length <= limit) return text;
  if (limit <= 3) return text.slice(0, limit);
  return `${text.slice(0, limit - 3).trimEnd()}...`;
}

function takeTail(text, limit) {
  if (limit <= 0 || !text) return '';
  if (text.length <= limit) return text;
  if (limit <= 3) return text.slice(-limit);
  return `...${text.slice(-(limit - 3)).trimStart()}`;
}

function takeHeadAndTail(text, limit) {
  if (limit <= 0 || !text) return '';
  if (text.length <= limit) return text;
  if (limit < 400) return takeTail(text, limit);
  const sep = '\n...\n';
  const available = limit - sep.length;
  const headBudget = Math.min(260, Math.floor(available * 0.28));
  const tailBudget = Math.max(0, available - headBudget);
  return `${text.slice(0, headBudget).trimEnd()}${sep}${text.slice(-tailBudget).trimStart()}`;
}

function formatTurnPair(pair, userBudget, assistantBudget) {
  const lines = [];
  if (pair.user && userBudget > 0) {
    lines.push(`User: ${takeHead(pair.user, userBudget)}`);
  }
  if (pair.assistant && assistantBudget > 0) {
    lines.push(`Assistant: ${takeHeadAndTail(pair.assistant, assistantBudget)}`);
  }
  return lines.join('\n');
}

export function buildMinimalContextSummary({ turns = [], maxChars = 2400, secret = '' } = {}) {
  const budget = Math.max(0, Math.floor(Number(maxChars) || 0));
  if (budget === 0) return '';

  const recent = normalizeTurns(turns, secret);
  if (!recent.length) return '';

  const renderAll = pairs => {
    const blocks = [];
    for (const pair of pairs) {
      const lines = [];
      if (pair.user) lines.push(`User: ${pair.user}`);
      if (pair.assistant) lines.push(`Assistant: ${pair.assistant}`);
      if (lines.length) blocks.push(lines.join('\n'));
    }
    return blocks.join('\n\n');
  };

  const full = renderAll(recent);
  if (full.length <= budget) return full;

  // Prioritize the latest turn, giving older turn at most ~35% of the budget when 2 turns exist.
  if (recent.length === 2 && budget >= 240) {
    const olderBudget = Math.floor(budget * 0.35);
    const latestBudget = budget - olderBudget - 2; // 2 chars for '\n\n'
    const olderBlock = formatTurnPair(
      recent[0],
      Math.max(0, Math.floor(olderBudget * 0.45) - 6),
      Math.max(0, Math.floor(olderBudget * 0.55) - 12)
    );
    const latestBlock = formatTurnPair(
      recent[1],
      Math.max(0, Math.floor(latestBudget * 0.38) - 6),
      Math.max(0, Math.floor(latestBudget * 0.62) - 12)
    );
    const combined = [olderBlock, latestBlock].filter(Boolean).join('\n\n');
    if (combined.length <= budget) return combined;
    return takeTail(combined, budget);
  }

  const last = recent[recent.length - 1];
  const overhead = (last.user ? 6 : 0) + (last.assistant ? 12 : 0) + (last.user && last.assistant ? 1 : 0);
  const contentBudget = Math.max(0, budget - overhead);
  if (contentBudget === 0) return takeTail(full, budget);

  const userBudget = last.user
    ? (last.assistant ? Math.min(last.user.length, Math.max(40, Math.floor(contentBudget * 0.38))) : contentBudget)
    : 0;
  const assistantBudget = last.assistant ? Math.max(0, contentBudget - userBudget) : 0;
  const formatted = formatTurnPair(last, userBudget, assistantBudget);
  return formatted.length <= budget ? formatted : formatted.slice(0, budget);
}

const PREFIX_LABEL_RE = /^(?:(?:next|suggested|recommended|predicted|possible|likely)\s+(?:user\s+)?(?:prompt|message|question|follow[- ]?up|step)|follow[- ]?up|suggestion|prompt|user|next|下一步(?:建议|提问|指令)?|建议(?:提问|输入)?|推荐(?:提问|回复)?|追问|用户)\s*[:：-]\s*/i;
const HEADER_ONLY_RE = /^(?:(?:next|suggested|recommended|predicted)\s+(?:user\s+)?(?:prompt|message|question|follow[- ]?up|step)|follow[- ]?up|suggestion|prompt|下一步(?:建议|提问)?|建议|推荐提问|追问)\s*[:：]?\s*$/i;
const BULLET_PREFIX_RE = new RegExp(`^(?:[-*+>${String.fromCharCode(0x2022)}]|\\d+[.)、])\\s+`);
const META_OR_REFUSAL_RE = /^(?:i\s+(?:cannot|can't|am\s+unable|don't\s+have)|as\s+an\s+ai|sorry,?\s+i\b|here\s+(?:is|are)\s+(?:a|the|one|some)\b|no\s+(?:suggestion|follow[- ]?up)|none|n\/a|null|undefined|抱歉|对不起|作为\s*AI|无法(?:预测|生成|提供)|没有(?:建议|合适)|暂无建议|以下是)/i;
const PURE_PUNCT_RE = /^[\p{P}\p{S}\s]+$/u;

const QUOTE_PAIRS = [
  ['"', '"'],
  ["'", "'"],
  ['`', '`'],
  ['“', '”'],
  ['‘', '’'],
  ['「', '」'],
  ['『', '』']
];

function stripSurroundingQuotes(text) {
  let out = text.trim();
  let changed = true;
  while (changed && out.length >= 2) {
    changed = false;
    for (const [open, close] of QUOTE_PAIRS) {
      if (out.startsWith(open) && out.endsWith(close)) {
        out = out.slice(open.length, out.length - close.length).trim();
        changed = true;
        break;
      }
    }
  }
  return out;
}

function clampIntentLength(text, maxLen = 90) {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen);
  // Prefer a clean word/clause boundary for space-delimited scripts if near the limit.
  const spaceIdx = slice.lastIndexOf(' ');
  const punctIdx = Math.max(slice.lastIndexOf('，'), slice.lastIndexOf('。'), slice.lastIndexOf('；'), slice.lastIndexOf(','));
  const cut = Math.max(spaceIdx, punctIdx);
  if (cut >= Math.floor(maxLen * 0.6)) {
    return slice.slice(0, cut).replace(/[,:;，：；\s]+$/, '').trim();
  }
  return slice.replace(/[,:;，：；\s]+$/, '').trim();
}

const REASONING_BLOCK_RE = /<(think|thought)(?:\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi;
const UNCLOSED_LEADING_REASONING_RE = /^\s*<(?:think|thought)(?:\s[^>]*)?>[\s\S]*$/i;

export function parsePredictedIntent(rawText) {
  if (typeof rawText !== 'string') return '';
  const stripped = rawText
    .replace(/\r\n/g, '\n')
    .replace(REASONING_BLOCK_RE, '')
    .replace(UNCLOSED_LEADING_REASONING_RE, '');
  const lines = stripped
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (!lines.length) return '';

  let candidate = '';
  for (const line of lines) {
    if (HEADER_ONLY_RE.test(line)) continue;
    candidate = line;
    break;
  }
  if (!candidate) return '';

  // Strip bullets, markdown emphasis, prefixes, and quotes iteratively.
  let cleaned = candidate;
  for (let pass = 0; pass < 3; pass++) {
    cleaned = cleaned.replace(BULLET_PREFIX_RE, '').trim();
    cleaned = cleaned.replace(/^\*\*(.+)\*\*$/, '$1').replace(/^__(.+)__$/, '$1').trim();
    cleaned = stripSurroundingQuotes(cleaned);
    cleaned = cleaned.replace(PREFIX_LABEL_RE, '').trim();
    cleaned = stripSurroundingQuotes(cleaned);
  }

  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (!cleaned || PURE_PUNCT_RE.test(cleaned)) return '';
  if (META_OR_REFUSAL_RE.test(cleaned)) return '';

  const clamped = clampIntentLength(cleaned, 90);
  if (!clamped || PURE_PUNCT_RE.test(clamped)) return '';
  return clamped;
}

function buildIntentSystemPrompt(language = '', previousSuggestion = '') {
  const langRule = language
    ? `Write the follow-up message in ${mapTargetLang(language).label} (${mapTargetLang(language).lang}).`
    : 'Write the follow-up message in the exact same language as the user used in the conversation.';
  return [
    'Predict the single most likely next follow-up message the user will type in this coding assistant chat.',
    langRule,
    'Anchor primarily on the latest turn, especially any open question, option choice, or concrete next step at the end of the assistant reply.',
    'Respect any user corrections or negative constraints from earlier turns.',
    'If the latest turn already resolved the task cleanly, predict a natural verification or next-step request; never invent unmentioned errors, broken UI, or failures.',
    'Output ONLY ONE short, natural, actionable follow-up message from the user perspective (under 80 characters).',
    'No quotes, no bullets, no prefixes, no markdown, and no explanation.',
    ...(previousSuggestion ? [
      `Offer a distinct plausible next follow-up different from the previous suggestion: ${JSON.stringify(previousSuggestion)}`
    ] : [])
  ].join('\n');
}

export function createIntentPredictor({ maxCache = 64 } = {}) {
  const limit = Math.max(1, Math.floor(Number(maxCache) || 64));
  // Strictly memory-only state: never writes to disk.
  const cache = new Map();
  const inFlight = new Map();

  function makeKey({ conversationId = '', turnId = '', aiConfig = {}, language = '', contextHash = '' }) {
    return createHash('sha256').update(JSON.stringify([
      String(conversationId || ''),
      String(turnId || ''),
      String(aiConfig?.protocol || aiConfig?.provider || ''),
      String(aiConfig?.providerId || ''),
      String(aiConfig?.baseUrl || ''),
      String(aiConfig?.apiKey || ''),
      String(aiConfig?.model || ''),
      String(aiConfig?.reasoningEffort || ''),
      String(language || ''),
      String(contextHash || '')
    ])).digest('hex');
  }

  function getCached(key) {
    if (!cache.has(key)) return undefined;
    const value = cache.get(key);
    cache.delete(key);
    cache.set(key, value);
    return value;
  }

  function setCached(key, value) {
    cache.delete(key);
    cache.set(key, value);
    while (cache.size > limit) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  async function predict({
    conversationId = '',
    turnId = '',
    turns = [],
    forceRefresh = false,
    previousSuggestion = '',
    language = '',
    aiConfig,
    fetcher,
    home,
    env,
    signal
  } = {}) {
    if (signal?.aborted) {
      return { ok: false, aborted: true, suggestion: '', error: 'Request aborted' };
    }

    const secret = typeof aiConfig?.apiKey === 'string' ? aiConfig.apiKey.trim() : '';
    const summary = buildMinimalContextSummary({ turns, secret });
    if (!summary) {
      return { ok: true, suggestion: '', skipped: true };
    }
    const forced = forceRefresh === true;
    const prevHint = forced && typeof previousSuggestion === 'string'
      ? redactIntentText(previousSuggestion, secret).replace(/\s+/g, ' ').trim().slice(0, 120)
      : '';
    const contextHash = createHash('sha256').update(summary).digest('hex');
    const key = makeKey({ conversationId, turnId, aiConfig, language, contextHash });
    if (forced) {
      cache.delete(key);
      inFlight.get(key)?.controller.abort();
    }
    const cached = getCached(key);
    if (cached !== undefined) {
      return { ok: true, suggestion: cached, cached: true };
    }

    if (!aiConfig || typeof aiConfig !== 'object') {
      return { ok: false, suggestion: '', code: 'invalid-config', error: 'AI configuration is required' };
    }

    let entry = inFlight.get(key);
    if (!entry || entry.controller.signal.aborted) {
      const controller = new AbortController();
      entry = { waiters: 0, controller, promise: null };
      inFlight.set(key, entry);
      entry.promise = (async () => {
        try {
          const raw = await completeText({
            provider: aiConfig.provider,
            protocol: aiConfig.protocol || aiConfig.provider,
            baseUrl: aiConfig.baseUrl,
            model: aiConfig.model,
            conversationId,
            apiKey: aiConfig.apiKey,
            system: buildIntentSystemPrompt(language, prevHint),
            prompt: summary,
            modelMeta: aiConfig.modelMeta,
            ...aiAssistRequestOptions(aiConfig, {
              maxTokens: isReasoningModel(aiConfig.model, aiConfig.modelMeta) ? 1024 : 256,
              temperature: forced ? 0.55 : 0.25,
              reasoningBudget: 1024
            }),
            fetcher: aiConfig.fetcher || fetcher,
            home,
            env,
            signal: controller.signal
          });
          const suggestion = parsePredictedIntent(raw);
          if (suggestion && !controller.signal.aborted && inFlight.get(key) === entry) {
            setCached(key, suggestion);
          }
          return suggestion;
        } finally {
          if (inFlight.get(key) === entry) {
            inFlight.delete(key);
          }
        }
      })();
      // Prevent unhandled rejection warnings if all callers abort before the fetch finishes.
      entry.promise.catch(() => {});
    }

    entry.waiters += 1;
    const waitSignal = signal ? AbortSignal.any([signal, entry.controller.signal]) : entry.controller.signal;
    let onAbort;
    try {
      waitSignal.throwIfAborted();
      const suggestion = await new Promise((resolve, reject) => {
        onAbort = () => reject(waitSignal.reason);
        waitSignal.addEventListener('abort', onAbort, { once: true });
        entry.promise.then(resolve, reject);
      });
      if (waitSignal.aborted) {
        return { ok: false, aborted: true, suggestion: '', error: 'Request aborted' };
      }
      return { ok: true, suggestion, cached: false };
    } catch (err) {
      if (err?.name === 'AbortError' || waitSignal.aborted) {
        return { ok: false, aborted: true, suggestion: '', error: 'Request aborted' };
      }
      return {
        ok: false,
        code: err?.code || 'request-failed',
        suggestion: '',
        error: err?.message || 'Intent prediction failed'
      };
    } finally {
      if (onAbort) waitSignal.removeEventListener('abort', onAbort);
      entry.waiters -= 1;
      if (signal?.aborted && entry.waiters === 0) entry.controller.abort();
    }
  }

  function clear() {
    cache.clear();
  }

  return {
    predict,
    clear,
    cacheSize() {
      return cache.size;
    }
  };
}
