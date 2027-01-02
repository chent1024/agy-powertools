import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createProxyFetcher } from './proxy.mjs';
import { getMessageToolCallList, isContextOverflow, isOutputParameterError } from './external-compaction.mjs';
import { extractModelMetaFromEntries } from './model-context.mjs';

export const AI_PROTOCOLS = Object.freeze(['openai', 'openai-responses', 'anthropic', 'gemini']);
export const AI_PROVIDERS = AI_PROTOCOLS;

export const DEFAULT_BASE_URLS = Object.freeze({
  openai: 'https://api.openai.com/v1',
  'openai-responses': 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta'
});

const CONTROL_OR_SPACE_RE = /[\x00-\x1f\x7f\s]/;
const HEADER_UNSAFE_RE = /[\r\n\x00-\x1f\x7f]/;
const IPV4_LOOPBACK_RE = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const INLINE_THINK_RE = /<(think|thought)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi;
const ANTHROPIC_VERSION = '2023-06-01';
const PROVIDER_WEB_SEARCH_UNSUPPORTED_TTL_MS = 10 * 60 * 1000;
const MAX_PROVIDER_WEB_SEARCH_CACHE_ENTRIES = 512;
const PARAM_UNSUPPORTED_TTL_MS = 30 * 60 * 1000;
const MAX_PARAM_CACHE_ENTRIES = 512;
const OFFICIAL_OPENAI_URL_RE = /^https:\/\/api\.openai\.com(?:\/|$)/i;
const OPENCODE_GO_PATH_RE = /^\/(?:inference|zen)\/go(?:\/|$)/;
const OPENCODE_GO_GENERATION_RE = /\/(?:chat\/completions|responses|messages|models\/[^/]+:(?:streamGenerateContent|generateContent))\/?$/;
const OPENCODE_SESSION_ID_RE = /^ses_[a-f0-9]{32}$/;
const openCodeConversationSecret = randomBytes(32);
const DEFAULT_PROVIDER_CACHE_SCOPE = {};
const temperatureUnsupportedByScope = new WeakMap();
const promptCacheUnsupportedByScope = new WeakMap();
const nonStreamUnsupportedByScope = new WeakMap();
const OPENAI_CHAT_SEARCH_MODEL_RE = /(?:^|[-_/:])(search|online|sonar|perplexity)(?:$|[-_/:.0-9])/i;
const WEB_SEARCH_FALLBACK_STATUSES = new Set([400, 422, 501]);

const providerWebSearchUnsupported = new Map();

function providerWebSearchCacheKey(endpoint, model) {
  return `${endpoint.protocol}|${endpoint.baseUrl}|${String(model || '').trim()}`;
}

function getParamCache(byScope, scope) {
  if (!byScope.has(scope)) byScope.set(scope, new Map());
  return byScope.get(scope);
}

function isParamUnsupported(cache, cacheKey) {
  const expiresAt = cache.get(cacheKey);
  if (expiresAt === undefined) return false;
  if (expiresAt > Date.now()) return true;
  cache.delete(cacheKey);
  return false;
}

function markParamUnsupported(cache, cacheKey) {
  cache.delete(cacheKey);
  if (cache.size >= MAX_PARAM_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(cacheKey, Date.now() + PARAM_UNSUPPORTED_TTL_MS);
}

export function clearTemperatureUnsupportedCache(scope = DEFAULT_PROVIDER_CACHE_SCOPE) {
  temperatureUnsupportedByScope.delete(scope);
}

function openAiPromptCacheKey(endpoint, model, explicitKey, system = '') {
  if ((endpoint.protocol !== 'openai' && endpoint.protocol !== 'openai-responses')
    || !OFFICIAL_OPENAI_URL_RE.test(endpoint.baseUrl)) return '';
  const key = typeof explicitKey === 'string' ? explicitKey.trim() : '';
  if (key) return key.slice(0, 64);
  if (system.length < 1024) return '';
  const digest = createHash('sha256').update(`${model}\0${system.slice(0, 1024)}`).digest('hex').slice(0, 16);
  return `agy-${digest}`;
}

function isProviderWebSearchUnsupported(endpoint, model, nowMs = Date.now()) {
  const key = providerWebSearchCacheKey(endpoint, model);
  const expiresAt = providerWebSearchUnsupported.get(key);
  if (expiresAt === undefined) return false;
  if (nowMs >= expiresAt) {
    providerWebSearchUnsupported.delete(key);
    return false;
  }
  return true;
}

function markProviderWebSearchUnsupported(endpoint, model, nowMs = Date.now()) {
  const key = providerWebSearchCacheKey(endpoint, model);
  if (providerWebSearchUnsupported.has(key)) {
    providerWebSearchUnsupported.delete(key);
  } else if (providerWebSearchUnsupported.size >= MAX_PROVIDER_WEB_SEARCH_CACHE_ENTRIES) {
    const oldestKey = providerWebSearchUnsupported.keys().next().value;
    if (oldestKey !== undefined) providerWebSearchUnsupported.delete(oldestKey);
  }
  providerWebSearchUnsupported.set(key, nowMs + PROVIDER_WEB_SEARCH_UNSUPPORTED_TTL_MS);
}

export function clearProviderWebSearchCache() {
  providerWebSearchUnsupported.clear();
}

function isValidDecimalOctet(part) {
  if (!part || (part.length > 1 && part.startsWith('0'))) return false;
  const num = Number(part);
  return Number.isInteger(num) && num >= 0 && num <= 255;
}

export function isLoopbackHost(hostname) {
  if (typeof hostname !== 'string') return false;
  const clean = hostname.trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'localhost' || clean === '::1' || clean === '[::1]') return true;
  const match = IPV4_LOOPBACK_RE.exec(clean);
  if (!match) return false;
  return isValidDecimalOctet(match[1])
    && isValidDecimalOctet(match[2])
    && isValidDecimalOctet(match[3]);
}

function makeValidationError(code, error) {
  return { ok: false, code, error };
}

function makeCodedError(code, message, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

function sanitizeErrorText(raw, apiKey = '') {
  let msg = raw instanceof Error ? raw.message : String(raw || 'Request failed');
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (key && key.length >= 4) {
    msg = msg.split(key).join('[REDACTED]');
  }
  return msg.replace(/[\r\n]+/g, ' ').trim().slice(0, 400) || 'Request failed';
}

function hasRawAuthorityAtSign(urlStr) {
  const schemeIdx = urlStr.indexOf('://');
  if (schemeIdx === -1) return false;
  const rest = urlStr.slice(schemeIdx + 3);
  const slashIdx = rest.search(/[/?#]/);
  const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  return authority.includes('@');
}

export function validateAiEndpoint({
  provider,
  protocol,
  baseUrl,
  apiKey = '',
  requireKeyForRemote = true
} = {}) {
  const rawProtocol = (protocol !== undefined && protocol !== null && protocol !== '')
    ? protocol
    : provider;
  const normalizedProtocol = typeof rawProtocol === 'string' ? rawProtocol.trim().toLowerCase() : '';
  if (!AI_PROTOCOLS.includes(normalizedProtocol)) {
    return makeValidationError('invalid-provider', `Unsupported AI protocol: ${String(rawProtocol || '')}`);
  }

  let rawUrl;
  if (baseUrl === undefined || baseUrl === null) {
    rawUrl = DEFAULT_BASE_URLS[normalizedProtocol];
  } else if (typeof baseUrl === 'string') {
    rawUrl = baseUrl.trim() || DEFAULT_BASE_URLS[normalizedProtocol];
  } else {
    return makeValidationError('invalid-url', 'AI endpoint URL must be a string');
  }

  if (rawUrl.length > 512 || CONTROL_OR_SPACE_RE.test(rawUrl)) {
    return makeValidationError('invalid-url', 'AI endpoint URL contains invalid characters');
  }
  if (rawUrl.includes('?')) {
    return makeValidationError('query-disallowed', 'AI endpoint URL must not include a query string');
  }
  if (rawUrl.includes('#')) {
    return makeValidationError('hash-disallowed', 'AI endpoint URL must not include a hash fragment');
  }
  if (hasRawAuthorityAtSign(rawUrl)) {
    return makeValidationError('credentials-in-url-disallowed', 'AI endpoint URL must not embed credentials');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return makeValidationError('invalid-url', 'AI endpoint URL is invalid');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return makeValidationError('unsupported-protocol', `Unsupported protocol: ${parsed.protocol}`);
  }
  if (!parsed.hostname) {
    return makeValidationError('invalid-url', 'AI endpoint URL is missing a hostname');
  }
  if (parsed.username || parsed.password) {
    return makeValidationError('credentials-in-url-disallowed', 'AI endpoint URL must not embed credentials');
  }
  if (parsed.search) {
    return makeValidationError('query-disallowed', 'AI endpoint URL must not include a query string');
  }
  if (parsed.hash) {
    return makeValidationError('hash-disallowed', 'AI endpoint URL must not include a hash fragment');
  }
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return makeValidationError('invalid-url', 'AI endpoint URL has an invalid port');
    }
  }

  const loopback = isLoopbackHost(parsed.hostname);

  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (cleanKey && HEADER_UNSAFE_RE.test(cleanKey)) {
    return makeValidationError('invalid-api-key', 'API key contains invalid control characters');
  }

  // Non-loopback hosts require an API key when enforced.
  if (!loopback && requireKeyForRemote && !cleanKey) {
    return makeValidationError(
      'api-key-required',
      'An API key is required for non-loopback AI endpoints'
    );
  }

  const origin = parsed.origin;
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const normalizedBaseUrl = `${origin}${cleanPath}`;

  return {
    ok: true,
    provider: normalizedProtocol,
    protocol: normalizedProtocol,
    origin,
    baseUrl: normalizedBaseUrl,
    isLoopback: loopback
  };
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const REDIRECT_CREDENTIAL_HEADERS = ['authorization', 'x-api-key', 'x-goog-api-key'];
const REDIRECT_BODY_HEADERS = ['content-length', 'content-type', 'content-encoding', 'content-language', 'content-location'];

function isOpenCodeGoUrl(url) {
  return url?.origin === 'https://opencode.ai' && OPENCODE_GO_PATH_RE.test(url.pathname);
}

function isCommandCodeUrl(url) {
  return url?.origin === 'https://api.commandcode.ai';
}

// Both services need one stable session ID per conversation on text generation requests.
function sessionHeaderName(url) {
  if (!OPENCODE_GO_GENERATION_RE.test(url.pathname)) return '';
  if (isOpenCodeGoUrl(url)) return 'x-opencode-session';
  return isCommandCodeUrl(url) ? 'CommandCode-Session-Id' : '';
}

function reuseOrCreateOpenCodeSessionId(previousId, conversationId) {
  if (typeof previousId === 'string' && OPENCODE_SESSION_ID_RE.test(previousId)) return previousId;

  // A process-local key keeps the routing alias stable without exposing the
  // native conversation ID or allowing it to be recovered by guessing.
  const conversation = typeof conversationId === 'string' ? conversationId.trim() : '';
  const id = conversation
    ? createHmac('sha256', openCodeConversationSecret).update(conversation).digest('hex').slice(0, 32)
    : randomBytes(16).toString('hex');
  return `ses_${id}`;
}

// Also covers CommandCode, which takes the same opaque ID under another header name.
export function resolveOpenCodeGoSessionId(baseUrl, previousId) {
  const url = URL.parse(baseUrl);
  return isOpenCodeGoUrl(url) || isCommandCodeUrl(url) ? reuseOrCreateOpenCodeSessionId(previousId) : '';
}

function resolveFetcher({ fetcher, home, env, protocol, conversationId, openCodeSessionId }) {
  const fetchFn = typeof fetcher === 'function' ? fetcher : createProxyFetcher({ home, env, strictProxy: true });
  let sessionId;
  return async (url, options, hasPromptCacheKey = false) => {
    let currentUrl = new URL(url);
    let request = { ...options, redirect: 'manual' };
    const sessionHeader = request.method === 'POST' ? sessionHeaderName(currentUrl) : '';
    if (sessionHeader) sessionId ??= reuseOrCreateOpenCodeSessionId(openCodeSessionId, conversationId);
    for (let hops = 0; ; hops += 1) {
      request.signal?.throwIfAborted();
      const outbound = sessionHeader && request.method === 'POST' && sessionHeaderName(currentUrl) === sessionHeader
        ? {
            ...request,
            headers: { ...request.headers, 'User-Agent': 'agy-powertools', [sessionHeader]: sessionId }
          }
        : request;
      const response = await fetchFn(currentUrl.href, outbound);
      const status = response?.status;
      const location = REDIRECT_STATUSES.has(status) ? getHeaderValue(response.headers, 'location') : '';
      if (!location) return response;
      // Release the redirect response without waiting on its body.
      void response.body?.cancel?.().catch(() => {});
      if (hops >= 5) throw new Error('AI endpoint exceeded five redirects');

      const nextUrl = new URL(location, currentUrl);
      if (currentUrl.protocol === 'https:' && nextUrl.protocol === 'http:') {
        throw new Error('AI endpoint cannot redirect from HTTPS to HTTP');
      }
      // Validate the endpoint independently of per-request query parameters,
      // such as Gemini's alt=sse.
      const redirectBase = new URL(nextUrl);
      redirectBase.search = '';
      redirectBase.hash = '';
      const endpoint = validateAiEndpoint({ protocol, baseUrl: redirectBase.href, requireKeyForRemote: false });
      if (!endpoint.ok) throw new Error(endpoint.error);

      const switchToGet = status === 303 || ((status === 301 || status === 302) && request.method === 'POST');
      const headersToStrip = [];
      if (nextUrl.origin !== currentUrl.origin) headersToStrip.push(...REDIRECT_CREDENTIAL_HEADERS);
      if (switchToGet) headersToStrip.push(...REDIRECT_BODY_HEADERS);
      const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !headersToStrip.includes(name.toLowerCase())));
      request = { ...request, headers };
      if (switchToGet) {
        request.method = 'GET';
        delete request.body;
        hasPromptCacheKey = false;
      } else if (hasPromptCacheKey && !OFFICIAL_OPENAI_URL_RE.test(nextUrl.href)) {
        const { prompt_cache_key, ...body } = JSON.parse(request.body);
        request.body = JSON.stringify(body);
        hasPromptCacheKey = false;
      }
      currentUrl = nextUrl;
    }
  };
}

function createAbortError(reason) {
  if (reason instanceof Error && reason.name === 'AbortError') return reason;
  const err = new Error(typeof reason === 'string' && reason ? reason : 'Request aborted');
  err.name = 'AbortError';
  err.code = 'ABORT_ERR';
  return err;
}

function clampTimeoutMs(budgetMs, timeoutMs) {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) return 0;
  return Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(budgetMs, timeoutMs) : budgetMs;
}

async function awaitWithSignal(start, signal) {
  if (!signal) return start();
  signal.throwIfAborted();
  let onAbort;
  const aborted = new Promise((_, reject) => { onAbort = () => reject(signal.reason); });
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    // Start immediately, but capture synchronous throws as a rejection too.
    const pending = (async () => start())();
    return await Promise.race([aborted, pending]);
  } finally { signal.removeEventListener('abort', onAbort); }
}

function createScopedSignal(parentSignal, timeoutMs, { idleTimeoutMs, firstByteTimeoutMs } = {}) {
  const controller = new AbortController();
  let hardTimer = null;
  let activityTimer = null;
  let onParentAbort = null;
  const effectiveIdleMs = clampTimeoutMs(idleTimeoutMs, timeoutMs);
  const effectiveFirstByteMs = clampTimeoutMs(firstByteTimeoutMs ?? idleTimeoutMs, timeoutMs);

  const cleanup = () => {
    clearTimeout(hardTimer);
    clearTimeout(activityTimer);
    hardTimer = activityTimer = null;
    if (onParentAbort) {
      parentSignal.removeEventListener('abort', onParentAbort);
      onParentAbort = null;
    }
  };
  const abort = reason => {
    cleanup();
    controller.abort(reason);
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      abort(createAbortError(parentSignal.reason));
    } else {
      onParentAbort = () => abort(createAbortError(parentSignal.reason));
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const armTimer = (ms, message) => {
    if (!ms || controller.signal.aborted) return null;
    // A stalled request or stream may have no other event-loop handles.
    return setTimeout(() => {
      const err = makeCodedError('TIMEOUT', message, { name: 'TimeoutError' });
      abort(err);
    }, ms);
  };
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    hardTimer = armTimer(timeoutMs, `Request timed out after ${timeoutMs}ms`);
  }
  activityTimer = armTimer(effectiveFirstByteMs, `Request timed out waiting ${effectiveFirstByteMs}ms for the first byte`);

  return {
    signal: controller.signal,
    touch() {
      clearTimeout(activityTimer);
      activityTimer = armTimer(effectiveIdleMs, `Request timed out after ${effectiveIdleMs}ms of inactivity`);
    },
    cleanup
  };
}

function anthropicApiRoot(baseUrl) {
  if (/\/v1$/i.test(baseUrl)) return baseUrl;
  return `${baseUrl}/v1`;
}

function geminiApiRoot(baseUrl) {
  if (/\/v1(?:beta)?$/i.test(baseUrl)) return baseUrl;
  return `${baseUrl}/v1beta`;
}

function cleanGeminiModel(model) {
  return String(model || '').trim().replace(/^models\//i, '');
}

const MODERN_GPT_RE = /^(?:gpt-5\.[56]|gpt-6)(?:$|[-_.:])/i;
const GPT_LOW_EFFORT_RE = /^(?:gpt-5\.5-pro|gpt-6-astra|gpt-6\.1-sol|gpt-6\.2-(?:sol|astra)|gpt-6\.3-astra)(?:$|[-_.:])/i;

function isModernGpt(protocol, model) {
  return (protocol === 'openai' || protocol === 'openai-responses')
    && MODERN_GPT_RE.test(String(model || '').trim().split('/').at(-1));
}

export function lightweightReasoningEffort(config, model) {
  const protocol = String(config?.protocol || config?.provider || '').trim().toLowerCase();
  const modelId = String(model || '').trim().split('/').at(-1);
  if (isModernGpt(protocol, model)) return GPT_LOW_EFFORT_RE.test(modelId) ? 'low' : 'none';
  if (protocol === 'gemini' && /^gemini-2\.5-flash(?:$|[-_.])/i.test(modelId)) return 'none';
  return undefined;
}

export function aiAssistRequestOptions(config, { maxTokens, temperature, reasoningBudget = 2048 }) {
  const reasoningEffort = normalizeAiReasoningEffort(config.reasoningEffort) || lightweightReasoningEffort(config, config.model);
  return {
    reasoningEffort,
    temperature,
    maxTokens: reasoningEffort && reasoningEffort !== 'none' ? Math.max(maxTokens, reasoningBudget) : maxTokens
  };
}

function hasReadableBody(res) {
  return typeof res?.body?.getReader === 'function' || typeof res?.body?.[Symbol.asyncIterator] === 'function';
}

function parseJsonPayload(raw) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw makeCodedError('invalid-json', `Invalid JSON response: ${err?.message || 'parse error'}`);
  }
}

async function readDecodedText(chunks, scoped) {
  const parts = [];
  for await (const chunk of chunks) {
    scoped?.touch?.();
    parts.push(chunk);
  }
  if (scoped?.signal?.aborted) throw createAbortError(scoped.signal.reason);
  return parts.join('');
}

async function readDecodedJson(chunks, scoped) {
  return parseJsonPayload(await readDecodedText(chunks, scoped));
}

async function readJsonPayload(res, scoped = null) {
  if (hasReadableBody(res)) {
    return readDecodedJson(iterateDecodedChunks(res, scoped?.signal), scoped);
  }
  if (typeof res?.json === 'function') {
    try {
      const data = await awaitWithSignal(() => res.json(), scoped?.signal);
      if (scoped?.signal?.aborted) throw createAbortError(scoped.signal.reason);
      return data;
    } catch (err) {
      if (scoped?.signal?.aborted) throw createAbortError(scoped.signal.reason);
      throw makeCodedError('invalid-json', `Invalid JSON response: ${err?.message || 'parse error'}`);
    }
  }
  if (typeof res?.text === 'function') {
    const raw = await awaitWithSignal(() => res.text(), scoped?.signal);
    if (scoped?.signal?.aborted) throw createAbortError(scoped.signal.reason);
    return parseJsonPayload(raw);
  }
  throw makeCodedError('invalid-response', 'Response object cannot be parsed as JSON');
}

function hasFiniteTemperature(temperature) {
  return typeof temperature === 'number' && Number.isFinite(temperature);
}

function stringifyErrorDetail(detail) {
  if (typeof detail === 'string') return detail;
  if (detail == null) return '';
  try { return JSON.stringify(detail) || ''; } catch { return ''; }
}

function extractProviderCode(obj, secret) {
  const code = obj?.error?.code || obj?.error?.type
    || obj?.response?.error?.code || obj?.response?.error?.type || obj?.code || obj?.type;
  if (typeof code === 'string' && code.trim()) return sanitizeErrorText(code, secret);
  if (typeof code === 'number') return code;
  return undefined;
}

function extractProviderParam(obj) {
  const error = obj?.error ?? obj?.response?.error ?? obj;
  const details = Array.isArray(error?.details) ? error.details : [];
  const field = details.find(detail => Array.isArray(detail?.fieldViolations) && detail.fieldViolations.length)
    ?.fieldViolations[0]?.field;
  const param = error?.param ?? error?.parameter ?? field;
  return typeof param === 'string' && /^(?:max_(?:completion_|output_)?tokens|maxOutputTokens|prompt_cache_key|temperature|reasoning(?:_effort|\.effort)?|(?:generationConfig\.)?thinkingConfig(?:\.thinking(?:Budget|Level))?|thinking)$/.test(param) ? param : undefined;
}

function parseRetryAfterMs(headers) {
  const value = getHeaderValue(headers, 'retry-after').trim();
  if (!value) return undefined;
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const ms = Number(value) * 1000;
    return Number.isFinite(ms) ? ms : undefined;
  }
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

async function readHttpError(res, apiKey = '', scoped = null) {
  const status = Number(res?.status) || 0;
  const retryAfterMs = parseRetryAfterMs(res?.headers);
  let raw = '';
  let detail = '';
  let providerCode;
  let providerParam;
  try {
    if (hasReadableBody(res)) {
      raw = await readDecodedText(iterateDecodedChunks(res, scoped?.signal));
    } else if (typeof res?.text === 'function') {
      raw = await awaitWithSignal(() => res.text(), scoped?.signal);
    } else if (typeof res?.json === 'function') {
      raw = JSON.stringify(await awaitWithSignal(() => res.json(), scoped?.signal));
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        providerCode = extractProviderCode(parsed, apiKey);
        providerParam = extractProviderParam(parsed);
        detail = stringifyErrorDetail(parsed?.error?.message || parsed?.message || parsed?.detail || parsed?.error);
      } catch {
        detail = raw;
      }
    }
  } catch {}
  if (scoped?.signal?.aborted) throw createAbortError(scoped.signal.reason);
  const base = status ? `HTTP ${status}` : 'HTTP error';
  return {
    status,
    raw,
    providerCode,
    providerParam,
    retryAfterMs,
    message: sanitizeErrorText(detail ? `${base}: ${detail}` : base, apiKey)
  };
}

function isTemperatureRejection(status, raw, message) {
  return status === 400 && (/temperature/i.test(raw || '') || /temperature/i.test(message || ''));
}

function rejectedReasoningParam(error) {
  if (error.status !== 400 && error.status !== 422) return '';
  const code = String(error.providerCode || '').toLowerCase();
  if (['unsupported_reasoning_effort', 'invalid_reasoning_effort'].includes(code)) return 'value';
  if (!/^(?:reasoning(?:_effort|\.effort)?|(?:generationConfig\.)?thinkingConfig(?:\.thinking(?:Budget|Level))?|thinking)$/.test(error.providerParam || '')) return '';
  if (['unknown_parameter', 'unrecognized_parameter', 'unsupported_parameter', 'extra_forbidden'].includes(code)) return 'parameter';
  if (['unsupported_value', 'invalid_value'].includes(code)) return 'value';
  // Some compatible servers provide a structured parameter but only describe the rejection in the message.
  if (/\b(?:unknown|unrecognized) parameter\b/i.test(error.message)) return 'parameter';
  if (/\bnone\b/i.test(error.message) && /\b(?:not supported|unsupported|invalid)\b/i.test(error.message)) return 'value';
  return '';
}

async function fetchWithTemperatureRetry({
  buildRequest,
  temperature,
  reasoningEffort,
  modelMeta,
  maxTokens,
  chatOutputTokenField,
  allowTokenFieldRetry = false,
  fetchFn,
  scoped,
  timeoutMs,
  key,
  endpoint,
  model,
  fetcher,
  promptCacheKey,
  onTemperatureOmitted,
  onNotAcceptable,
  onAttemptStart,
  providerFallbacks = {}
}) {
  const scope = typeof fetcher === 'function' ? fetcher : DEFAULT_PROVIDER_CACHE_SCOPE;
  const cacheKey = providerWebSearchCacheKey(endpoint, model);
  const temperatureCache = getParamCache(temperatureUnsupportedByScope, scope);
  const promptCache = getParamCache(promptCacheUnsupportedByScope, scope);
  const effortAdjusted = Object.hasOwn(providerFallbacks, 'reasoningEffort');
  let activeEffort = effortAdjusted ? providerFallbacks.reasoningEffort : normalizeAiReasoningEffort(reasoningEffort) || undefined;
  let activeMaxTokens = maxTokens;
  if (effortAdjusted && normalizeOptionalMaxTokens(activeMaxTokens) !== undefined) {
    activeMaxTokens = Math.max(activeMaxTokens, activeEffort ? 1024 : 2048);
  }
  let activeTokenField = chatOutputTokenField;
  const modernGpt = isModernGpt(endpoint.protocol, model);
  let activeTemp = hasFiniteTemperature(temperature) && (!modernGpt || !activeEffort || activeEffort === 'none')
    ? temperature : undefined;
  let activePromptKey = promptCacheKey && !providerFallbacks.omitPromptCache && !isParamUnsupported(promptCache, cacheKey) ? promptCacheKey : '';
  let temperatureRetried = false;
  let promptCacheRetried = false;
  let notAcceptableRetried = false;
  if (activeTemp !== undefined && isParamUnsupported(temperatureCache, cacheKey)) {
    activeTemp = undefined;
    onTemperatureOmitted?.();
  }

  while (true) {
    if (scoped.signal.aborted) {
      throw createAbortError(scoped.signal.reason);
    }
    const req = buildRequest({
      temperature: activeTemp, promptCacheKey: activePromptKey,
      reasoningEffort: activeEffort, maxTokens: activeMaxTokens, chatOutputTokenField: activeTokenField
    });
    onAttemptStart?.(performance.now());
    const res = await awaitWithSignal(() => fetchFn(req.url, {
      ...req.init,
      signal: scoped.signal,
      timeoutMs
    }, Boolean(activePromptKey)), scoped.signal);
    if (res?.ok) {
      if (temperatureRetried) markParamUnsupported(temperatureCache, cacheKey);
      if (promptCacheRetried) markParamUnsupported(promptCache, cacheKey);
      return res;
    }

    const httpErr = await readHttpError(res, key, scoped);
    if (isMalformedToolCallError(httpErr)) {
      const { status, providerCode, providerParam, retryAfterMs } = httpErr;
      throw makeCodedError('http-error', httpErr.message, { status, providerCode, providerParam, retryAfterMs });
    }
    if (allowTokenFieldRetry && endpoint.protocol === 'openai' && activeMaxTokens !== undefined
      && activeTokenField !== 'max_completion_tokens' && httpErr.status === 400
      && httpErr.providerParam === 'max_tokens' && /\bmax_completion_tokens\b/.test(httpErr.message)) {
      activeTokenField = 'max_completion_tokens';
      continue;
    }
    const reasoningRejection = activeEffort && rejectedReasoningParam(httpErr);
    if (reasoningRejection) {
      activeEffort = activeEffort === 'none' && reasoningRejection === 'value'
        ? calibrateModelReasoningEffort(model, 'low', modelMeta) || undefined
        : undefined;
      providerFallbacks.reasoningEffort = activeEffort;
      if (normalizeOptionalMaxTokens(activeMaxTokens) !== undefined) {
        activeMaxTokens = Math.max(activeMaxTokens, activeEffort ? 1024 : 2048);
      }
      if (modernGpt) activeTemp = undefined;
      continue;
    }
    if (activePromptKey && (httpErr.status === 400 || httpErr.status === 422)
      && /\bprompt_cache_key\b/i.test(httpErr.providerParam || httpErr.raw || httpErr.message)) {
      activePromptKey = '';
      providerFallbacks.omitPromptCache = true;
      promptCacheRetried = true;
      continue;
    }
    if (activeTemp !== undefined && isTemperatureRejection(httpErr.status, httpErr.raw, httpErr.message)) {
      activeTemp = undefined;
      temperatureRetried = true;
      onTemperatureOmitted?.();
      continue;
    }
    if (onNotAcceptable && !notAcceptableRetried && httpErr.status === 406) {
      notAcceptableRetried = true;
      onNotAcceptable();
      continue;
    }

    throw makeCodedError('http-error', httpErr.message, {
      status: httpErr.status,
      providerCode: httpErr.providerCode,
      providerParam: httpErr.providerParam,
      retryAfterMs: httpErr.retryAfterMs,
      streamRejected: isStreamRejection(httpErr.status, httpErr.raw),
      streamOptionsRejected: isStreamOptionsRejection(httpErr.status, httpErr.raw)
    });
  }
}

function extractOpenAiContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    let out = '';
    for (const part of content) {
      if (typeof part === 'string') {
        out += part;
      } else if (part && typeof part === 'object') {
        if (part.type === 'reasoning' || part.type === 'thinking' || part.thought === true) continue;
        if (typeof part.text === 'string') out += part.text;
      }
    }
    return out;
  }
  return '';
}

function extractOpenAiResponsesContent(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.length > 0) {
    return payload.output_text;
  }
  const items = Array.isArray(payload?.output) ? payload.output : [];
  let out = '';
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (item.type !== 'message') continue;
    const parts = Array.isArray(item.content) ? item.content : [];
    for (const part of parts) {
      if (!part || typeof part !== 'object') continue;
      if (part.type === 'output_text' && typeof part.text === 'string') {
        out += part.text;
      }
    }
  }
  return out;
}

function extractAnthropicContent(payload) {
  const blocks = Array.isArray(payload?.content) ? payload.content : [];
  let out = '';
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'text' && typeof block.text === 'string') {
      out += block.text;
    }
  }
  return out;
}

function extractGeminiContent(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  let out = '';
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    if (part.thought === true) continue;
    if (typeof part.text === 'string') out += part.text;
  }
  return out;
}

function splitInlineThinking(rawText) {
  if (typeof rawText !== 'string' || !rawText) {
    return { text: '', inlineThinking: '' };
  }
  const thoughts = [];
  const stripped = rawText.replace(INLINE_THINK_RE, (_full, _tag, inner) => {
    const clean = String(inner || '').trim();
    if (clean) thoughts.push(clean);
    return '';
  });
  if (!thoughts.length) {
    return { text: rawText, inlineThinking: '' };
  }
  return {
    text: stripped.trim(),
    inlineThinking: thoughts.join('\n\n')
  };
}

function joinThinkingParts(...parts) {
  const clean = [];
  for (const item of parts) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed) clean.push(trimmed);
  }
  return clean.join('\n\n');
}

function extractFinishReason(protocol, data, apiKey) {
  let reason;
  switch (protocol) {
    case 'openai':
      reason = data?.choices?.[0]?.finish_reason;
      break;
    case 'openai-responses':
      reason = data?.incomplete_details?.reason || (data?.status === 'incomplete' ? 'incomplete' : undefined);
      break;
    case 'anthropic':
      reason = data?.stop_reason;
      break;
    case 'gemini':
      reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason;
      break;
  }
  return typeof reason === 'string' && reason.trim() ? sanitizeErrorText(reason, apiKey) : '';
}

function extractProtocolError(obj) {
  if (!obj || typeof obj !== 'object') return '';
  if (obj.type === 'error' || obj.type === 'response.failed') {
    return obj.error?.message
      || obj.response?.error?.message
      || obj.message
      || (typeof obj.error === 'string' ? obj.error : '')
      || 'Provider error';
  }
  if (obj.error) {
    return obj.error?.message || (typeof obj.error === 'string' ? obj.error : JSON.stringify(obj.error));
  }
  return '';
}

function extractPayloadErrorStatus(obj) {
  if (!obj || typeof obj !== 'object') return undefined;
  const candidates = [
    obj.status,
    obj.statusCode,
    obj.status_code,
    obj.code,
    obj.error?.status,
    obj.error?.statusCode,
    obj.error?.status_code,
    obj.error?.code,
    obj.response?.status,
    obj.response?.error?.status,
    obj.response?.error?.code
  ];
  for (const val of candidates) {
    if (typeof val !== 'number' && typeof val !== 'string') continue;
    const str = String(val).trim();
    if (!/^\d{3}$/.test(str)) continue;
    const num = Number(str);
    if (num >= 100 && num <= 599) return num;
  }
  return undefined;
}

function buildPayloadError(obj, secretToRedact = '') {
  const providerErr = stringifyErrorDetail(extractProtocolError(obj));
  if (!providerErr) return null;
  const status = extractPayloadErrorStatus(obj);
  const providerCode = extractProviderCode(obj, secretToRedact);
  const providerParam = extractProviderParam(obj);
  return makeCodedError('provider-error', sanitizeErrorText(providerErr, secretToRedact), {
    ...(status !== undefined ? { status } : {}),
    ...(providerCode !== undefined ? { providerCode } : {}),
    ...(providerParam !== undefined ? { providerParam } : {})
  });
}

function normalizeOptionalMaxTokens(value) {
  if (!Number.isFinite(value)) return undefined;
  const tokens = Math.floor(value);
  return tokens >= 1 ? tokens : undefined;
}

const REASONING_EFFORT_VALUES = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent']);
const GEMINI_THINKING_LEVEL_MODEL_RE = /(?:^|\/)gemini-(?:[3-9]|\d{2,}|neon|carbon|hydrogen|argon)(?:$|[._-])/i;
const GEMINI_XHIGH_MODEL_RE = /(?:^|\/)gemini-(?:[4-9]|\d{2,}|neon|carbon|hydrogen|argon)(?:$|[._-])/i;
const GEMINI_HYDROGEN_MODEL_RE = /(?:^|\/)gemini-(?:4[._-])?hydrogen(?:$|[._-])/i;
const ANTHROPIC_THINKING_BUDGETS = Object.freeze({
  minimal: 2048,
  low: 4096,
  medium: 10000,
  high: 24000,
  xhigh: 48000,
  max: 48000,
  ultra: 48000,
  persistent: 48000
});
const GEMINI_THINKING_BUDGETS = Object.freeze({
  none: 0,
  minimal: 1024,
  low: 2048,
  medium: 8192,
  high: 16384,
  xhigh: 32768,
  max: 32768,
  ultra: 32768,
  persistent: 32768
});
const GEMINI_THINKING_LEVELS = Object.freeze({
  minimal: 'MINIMAL',
  low: 'LOW',
  medium: 'MEDIUM',
  high: 'HIGH',
  xhigh: 'HIGH',
  max: 'HIGH',
  ultra: 'HIGH',
  persistent: 'HIGH'
});

export function normalizeAiReasoningEffort(value) {
  if (typeof value !== 'string') return '';
  const clean = value.trim().toLowerCase();
  return REASONING_EFFORT_VALUES.has(clean) ? clean : '';
}

export function calibrateModelReasoningEffort(model, reasoningEffort, modelMeta) {
  const effort = normalizeAiReasoningEffort(reasoningEffort);
  const supported = modelMeta?.reasoningEfforts;
  if (Array.isArray(supported) && !supported.some(value => normalizeAiReasoningEffort(value) === effort)) return '';
  if (!Array.isArray(supported) && effort === 'none' && GEMINI_HYDROGEN_MODEL_RE.test(model)) return '';
  return effort;
}

export function resolveProtocolReasoningParams(protocol, model, reasoningEffort, modelMeta) {
  const effort = calibrateModelReasoningEffort(model, reasoningEffort, modelMeta);
  if (!effort) return null;
  if (protocol === 'openai') {
    const mapped = (effort === 'max' || effort === 'ultra') ? 'xhigh' : effort;
    return { reasoning_effort: mapped };
  }
  if (protocol === 'openai-responses') {
    const mapped = (effort === 'max' || effort === 'ultra') ? 'xhigh' : effort;
    return { reasoning: { effort: mapped } };
  }
  if (protocol === 'anthropic') {
    if (effort === 'none') {
      return { thinking: { type: 'disabled' } };
    }
    const budgetTokens = ANTHROPIC_THINKING_BUDGETS[effort] || 10000;
    return { thinking: { type: 'enabled', budget_tokens: budgetTokens } };
  }
  if (protocol === 'gemini') {
    const modelId = cleanGeminiModel(model);
    if (GEMINI_THINKING_LEVEL_MODEL_RE.test(modelId)) {
      if (effort === 'none') {
        return { thinkingConfig: { thinkingBudget: 0 } };
      }
      const thinkingLevel = ['xhigh', 'max', 'ultra', 'persistent'].includes(effort) && GEMINI_XHIGH_MODEL_RE.test(modelId)
        ? 'XHIGH' : (GEMINI_THINKING_LEVELS[effort] || 'HIGH');
      return { thinkingConfig: { thinkingLevel } };
    }
    const budget = Object.hasOwn(GEMINI_THINKING_BUDGETS, effort) ? GEMINI_THINKING_BUDGETS[effort] : 8192;
    return { thinkingConfig: { thinkingBudget: budget } };
  }
  return null;
}

export function resolveAnthropicMaxTokens(maxTokens, model, modelMeta) {
  const explicit = normalizeOptionalMaxTokens(maxTokens);
  const catalogLimit = normalizeOptionalMaxTokens(modelMeta?.outputTokenLimit);
  if (explicit !== undefined) return Math.min(explicit, catalogLimit ?? Infinity);
  if (catalogLimit !== undefined) return catalogLimit;
  const id = String(model || '').trim().split('/').at(-1);
  const legacyClaude = /^claude-(?:instant|[12]|3[.-][05]|3-(?:opus|sonnet|haiku)|3$)(?=$|[.-])/i;
  return /^claude-/i.test(id) && !legacyClaude.test(id) ? 16384 : 4096;
}

export function buildCompletionRequest({
  endpoint,
  model,
  system = '',
  prompt,
  maxTokens,
  chatOutputTokenField,
  temperature,
  promptCacheKey,
  reasoningEffort,
  modelMeta,
  apiKey = '',
  stream = false
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const trimmedModel = String(model || '').trim();
  const sysText = typeof system === 'string' ? system.trim() : '';
  const userText = String(prompt ?? '');
  const includeTemperature = hasFiniteTemperature(temperature);
  const cacheKey = openAiPromptCacheKey(endpoint, trimmedModel, promptCacheKey);
  const tokenLimit = endpoint.protocol === 'anthropic'
    ? resolveAnthropicMaxTokens(maxTokens, trimmedModel, modelMeta)
    : normalizeOptionalMaxTokens(maxTokens);
  const hasMaxTokens = tokenLimit !== undefined;
  const reasoningParams = resolveProtocolReasoningParams(endpoint.protocol, trimmedModel, reasoningEffort, modelMeta);

  if (endpoint.protocol === 'openai') {
    const messages = [];
    if (sysText) messages.push({ role: 'system', content: sysText });
    messages.push({ role: 'user', content: userText });
    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json'
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    const body = {
      model: trimmedModel,
      messages,
      ...(hasMaxTokens ? { [chatOutputTokenField === 'max_completion_tokens' ? chatOutputTokenField : 'max_tokens']: tokenLimit } : {}),
      ...(includeTemperature ? { temperature } : {}),
      ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
      ...(reasoningParams ? { reasoning_effort: reasoningParams.reasoning_effort } : {}),
      stream
    };
    return {
      url: `${endpoint.baseUrl}/chat/completions`,
      init: {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      }
    };
  }

  if (endpoint.protocol === 'openai-responses') {
    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json'
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    const body = {
      model: trimmedModel,
      ...(sysText ? { instructions: sysText } : {}),
      input: [{ role: 'user', content: userText }],
      ...(hasMaxTokens ? { max_output_tokens: tokenLimit } : {}),
      ...(includeTemperature ? { temperature } : {}),
      ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
      ...(reasoningParams ? { reasoning: reasoningParams.reasoning } : {}),
      stream
    };
    return {
      url: `${endpoint.baseUrl}/responses`,
      init: {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      }
    };
  }

  if (endpoint.protocol === 'anthropic') {
    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json',
      'anthropic-version': ANTHROPIC_VERSION
    };
    if (key) headers['x-api-key'] = key;
    const thinking = reasoningParams?.thinking;
    const thinkingEnabled = thinking?.type === 'enabled';
    const effectiveMaxTokens = thinkingEnabled
      ? Math.max(tokenLimit, thinking.budget_tokens + 4096)
      : tokenLimit;
    const body = {
      model: trimmedModel,
      ...(sysText ? { system: sysText } : {}),
      messages: [{ role: 'user', content: userText }],
      max_tokens: effectiveMaxTokens,
      ...(thinking ? { thinking } : {}),
      ...(includeTemperature && !thinkingEnabled ? { temperature } : {}),
      stream
    };
    return {
      url: `${anthropicApiRoot(endpoint.baseUrl)}/messages`,
      init: {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      }
    };
  }

  // gemini
  const modelId = cleanGeminiModel(trimmedModel);
  const root = geminiApiRoot(endpoint.baseUrl);
  const url = stream
    ? `${root}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`
    : `${root}/models/${encodeURIComponent(modelId)}:generateContent`;
  const headers = {
    'Content-Type': 'application/json',
    Accept: stream ? 'text/event-stream' : 'application/json'
  };
  if (key) headers['x-goog-api-key'] = key;
  const thinkingConfig = reasoningParams?.thinkingConfig;
  const generationConfig = {
    ...(hasMaxTokens ? { maxOutputTokens: tokenLimit } : {}),
    ...(includeTemperature ? { temperature } : {}),
    ...(thinkingConfig ? { thinkingConfig } : {})
  };
  const payload = {
    contents: [{ role: 'user', parts: [{ text: userText }] }],
    ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {})
  };
  if (sysText) {
    payload.systemInstruction = { parts: [{ text: sysText }] };
  }
  return {
    url,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    }
  };
}

export async function listModels({
  provider,
  protocol,
  baseUrl,
  apiKey = '',
  fetcher,
  home,
  env,
  signal,
  timeoutMs = 15000
} = {}) {
  const endpoint = validateAiEndpoint({ provider, protocol, baseUrl, apiKey });
  if (!endpoint.ok) {
    return { ok: false, code: endpoint.code, error: endpoint.error, models: [] };
  }

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const fetchFn = resolveFetcher({ fetcher, home, env, protocol: endpoint.protocol });
  const scoped = createScopedSignal(signal, timeoutMs);

  let url = '';
  const headers = { Accept: 'application/json' };
  if (endpoint.protocol === 'openai' || endpoint.protocol === 'openai-responses') {
    url = `${endpoint.baseUrl}/models`;
    if (key) headers.Authorization = `Bearer ${key}`;
  } else if (endpoint.protocol === 'anthropic') {
    url = `${anthropicApiRoot(endpoint.baseUrl)}/models`;
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    if (key) headers['x-api-key'] = key;
  } else {
    url = `${geminiApiRoot(endpoint.baseUrl)}/models`;
    if (key) headers['x-goog-api-key'] = key;
  }

  try {
    if (scoped.signal.aborted) {
      throw createAbortError(scoped.signal.reason);
    }
    const res = await awaitWithSignal(() => fetchFn(url, {
      method: 'GET',
      headers,
      signal: scoped.signal,
      timeoutMs
    }), scoped.signal);
    if (!res?.ok) {
      const httpErr = await readHttpError(res, key, scoped);
      return {
        ok: false,
        status: httpErr.status,
        error: httpErr.message,
        models: []
      };
    }
    const data = await readJsonPayload(res, scoped);
    const isGemini = endpoint.protocol === 'gemini';
    const items = isGemini
      ? (Array.isArray(data?.models) ? data.models : [])
      : (Array.isArray(data?.data) ? data.data : (endpoint.protocol !== 'anthropic' && Array.isArray(data?.models) ? data.models : []));

    const entriesById = new Map();
    for (const item of items) {
      if (isGemini && Array.isArray(item?.supportedGenerationMethods) && !item.supportedGenerationMethods.includes('generateContent')) continue;
      const rawId = typeof item === 'string' ? item : (isGemini ? item?.name || item?.id || '' : item?.id);
      const id = isGemini ? cleanGeminiModel(rawId).trim() : (typeof rawId === 'string' ? rawId.trim() : '');
      if (!id) continue;
      if (!entriesById.has(id)) entriesById.set(id, []);
      entriesById.get(id).push(item);
    }

    const models = [...entriesById.keys()].sort((a, b) => a.localeCompare(b));
    const modelMeta = Object.create(null);
    const now = Date.now();
    for (const id of models) {
      const meta = extractModelMetaFromEntries(entriesById.get(id), { now });
      if (meta) modelMeta[id] = meta;
    }

    return { ok: true, models, modelMeta: { ...modelMeta } };
  } catch (err) {
    return {
      ok: false,
      code: err?.code || (err?.name === 'AbortError' ? 'ABORT_ERR' : 'request-failed'),
      error: sanitizeErrorText(err, key),
      models: []
    };
  } finally {
    scoped.cleanup();
  }
}

export async function completeText({
  provider,
  protocol,
  baseUrl,
  model,
  system = '',
  prompt,
  maxTokens,
  chatOutputTokenField,
  temperature,
  promptCacheKey,
  conversationId,
  openCodeSessionId,
  reasoningEffort,
  modelMeta,
  includeResponseMetadata = false,
  apiKey = '',
  fetcher,
  home,
  env,
  signal,
  timeoutMs = 45000
} = {}) {
  const endpoint = validateAiEndpoint({ provider, protocol, baseUrl, apiKey });
  if (!endpoint.ok) {
    throw makeCodedError(endpoint.code, endpoint.error);
  }
  const trimmedModel = typeof model === 'string' ? model.trim() : '';
  if (!trimmedModel) {
    throw makeCodedError('model-required', 'Model name is required');
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw makeCodedError('prompt-required', 'Prompt must be a non-empty string');
  }

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const fetchFn = resolveFetcher({
    fetcher, home, env, protocol: endpoint.protocol, conversationId, openCodeSessionId
  });
  const scoped = createScopedSignal(signal, timeoutMs);
  // Some proxies only serve streams and refuse Accept: application/json. Remember them so later calls skip the refusal.
  const nonStreamCache = getParamCache(nonStreamUnsupportedByScope, typeof fetcher === 'function' ? fetcher : DEFAULT_PROVIDER_CACHE_SCOPE);
  const nonStreamCacheKey = providerWebSearchCacheKey(endpoint, trimmedModel);
  const startedAsStream = isParamUnsupported(nonStreamCache, nonStreamCacheKey);
  let stream = startedAsStream;

  try {
    const res = await fetchWithTemperatureRetry({
      temperature,
      reasoningEffort: calibrateModelReasoningEffort(trimmedModel, reasoningEffort, modelMeta),
      modelMeta,
      maxTokens,
      chatOutputTokenField,
      allowTokenFieldRetry: chatOutputTokenField === undefined,
      fetchFn,
      scoped,
      timeoutMs,
      key,
      endpoint,
      model: trimmedModel,
      fetcher,
      promptCacheKey: openAiPromptCacheKey(endpoint, trimmedModel, promptCacheKey),
      onNotAcceptable: () => { stream = !stream; },
      buildRequest: ({ temperature: reqTemp, promptCacheKey: reqCacheKey, reasoningEffort: reqEffort, maxTokens: reqMaxTokens, chatOutputTokenField: reqTokenField }) => buildCompletionRequest({
        endpoint,
        model: trimmedModel,
        system,
        prompt,
        maxTokens: reqMaxTokens,
        chatOutputTokenField: reqTokenField,
        temperature: reqTemp,
        promptCacheKey: reqCacheKey,
        reasoningEffort: reqEffort,
        modelMeta,
        apiKey: key,
        stream
      })
    });
    if (stream && !startedAsStream) markParamUnsupported(nonStreamCache, nonStreamCacheKey);
    else if (!stream) nonStreamCache.delete(nonStreamCacheKey);
    let text;
    let finishReason;
    let data;
    if (stream && !isJsonResponse(res)) {
      const streamed = await readSseText(res, { endpoint, key, scoped });
      if (streamed.sawEvent) ({ text, finishReason } = streamed);
      else data = parseJsonPayload(streamed.unparsed);
    } else {
      data = await readJsonPayload(res, scoped);
    }
    if (text === undefined) {
      const payloadErr = buildPayloadError(data, key);
      if (payloadErr) throw payloadErr;
      if (endpoint.protocol === 'openai') {
        const choice = data?.choices?.[0];
        text = extractOpenAiContent(choice?.message?.content ?? choice?.text ?? '');
      } else if (endpoint.protocol === 'openai-responses') {
        text = extractOpenAiResponsesContent(data);
      } else if (endpoint.protocol === 'anthropic') {
        text = extractAnthropicContent(data);
      } else {
        text = extractGeminiContent(data);
      }
      finishReason = extractFinishReason(endpoint.protocol, data, key);
    }
    if (!includeResponseMetadata) return text;
    const split = splitInlineThinking(text);
    return { text: split.text, thinking: split.inlineThinking, ...(finishReason ? { finishReason } : {}) };
  } catch (err) {
    if (scoped.signal.aborted) {
      if (scoped.signal.reason?.name === 'TimeoutError') throw scoped.signal.reason;
      throw createAbortError(scoped.signal.reason || err);
    }
    if (err?.name === 'AbortError') {
      throw createAbortError(err);
    }
    if (err?.code) throw err;
    throw makeCodedError('request-failed', sanitizeErrorText(err, key));
  } finally {
    scoped.cleanup();
  }
}

export async function testConnection({
  provider,
  protocol,
  baseUrl,
  model = '',
  apiKey = '',
  fetcher,
  home,
  env,
  signal,
  timeoutMs = 10000
} = {}) {
  const endpoint = validateAiEndpoint({ provider, protocol, baseUrl, apiKey });
  if (!endpoint.ok) {
    return { ok: false, code: endpoint.code, error: endpoint.error };
  }

  const startedAt = Date.now();
  const trimmedModel = typeof model === 'string' ? model.trim() : '';
  const scoped = createScopedSignal(signal, timeoutMs);
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';

  try {
    if (trimmedModel) {
      await completeText({
        protocol: endpoint.protocol,
        baseUrl: endpoint.baseUrl,
        model: trimmedModel,
        system: '',
        prompt: 'Reply with OK.',
        maxTokens: 16,
        apiKey,
        fetcher,
        home,
        env,
        signal: scoped.signal,
        timeoutMs
      });
      return {
        ok: true,
        latencyMs: Math.max(0, Date.now() - startedAt),
        model: trimmedModel
      };
    }

    const listed = await listModels({
      protocol: endpoint.protocol,
      baseUrl: endpoint.baseUrl,
      apiKey,
      fetcher,
      home,
      env,
      signal: scoped.signal,
      timeoutMs
    });
    if (!listed.ok) {
      return {
        ok: false,
        code: listed.code,
        status: listed.status,
        error: listed.error,
        latencyMs: Math.max(0, Date.now() - startedAt)
      };
    }
    return {
      ok: true,
      latencyMs: Math.max(0, Date.now() - startedAt),
      model: listed.models[0] || ''
    };
  } catch (err) {
    return {
      ok: false,
      code: err?.code || (err?.name === 'AbortError' ? 'ABORT_ERR' : 'request-failed'),
      status: err?.status,
      error: sanitizeErrorText(err, key),
      latencyMs: Math.max(0, Date.now() - startedAt)
    };
  } finally {
    scoped.cleanup();
  }
}

async function* iterateDecodedChunks(res, signal) {
  const body = res?.body;
  const decoder = new TextDecoder('utf-8');

  if (!body) {
    if (typeof res?.text === 'function') {
      const full = await awaitWithSignal(() => res.text(), signal);
      if (full) yield full;
    }
    return;
  }

  if (typeof body === 'string') {
    if (body) yield body;
    return;
  }

  if (typeof body.getReader === 'function') {
    const reader = body.getReader();
    let reachedEof = false;
    let cancelled = false;
    const cancelReader = reason => {
      if (reachedEof || cancelled) return;
      cancelled = true;
      try { Promise.resolve(reader.cancel(reason)).catch(() => {}); } catch {}
    };
    const onAbort = () => cancelReader(createAbortError(signal.reason));
    try {
      signal?.addEventListener('abort', onAbort, { once: true });
      while (true) {
        if (signal?.aborted) throw createAbortError(signal.reason);
        const { done, value } = await awaitWithSignal(() => reader.read(), signal);
        if (signal?.aborted) throw createAbortError(signal.reason);
        if (done) {
          reachedEof = true;
          break;
        }
        if (value !== undefined && value !== null) {
          const text = typeof value === 'string'
            ? value
            : decoder.decode(value, { stream: true });
          if (text) yield text;
        }
      }
      if (signal?.aborted) throw createAbortError(signal.reason);
      const trailing = decoder.decode();
      if (trailing) yield trailing;
    } finally {
      signal?.removeEventListener('abort', onAbort);
      if (!reachedEof) cancelReader(signal?.aborted ? createAbortError(signal.reason) : undefined);
      try { reader.releaseLock(); } catch {}
    }
    return;
  }

  if (typeof body[Symbol.asyncIterator] === 'function') {
    const onAbort = () => {
      if (typeof body.destroy === 'function') {
        try { body.destroy(createAbortError(signal?.reason)); } catch {}
      }
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        throw createAbortError(signal.reason);
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    let iterator;
    let reachedEof = false;
    try {
      iterator = body[Symbol.asyncIterator]();
      while (true) {
        const { done, value: chunk } = await awaitWithSignal(() => iterator.next(), signal);
        if (done) {
          reachedEof = true;
          break;
        }
        if (signal?.aborted) throw createAbortError(signal.reason);
        if (chunk === undefined || chunk === null) continue;
        const text = typeof chunk === 'string'
          ? chunk
          : decoder.decode(chunk instanceof Uint8Array ? chunk : Buffer.from(chunk), { stream: true });
        if (text) yield text;
      }
      if (signal?.aborted) throw createAbortError(signal.reason);
      const trailing = decoder.decode();
      if (trailing) yield trailing;
    } finally {
      signal?.removeEventListener('abort', onAbort);
      if (!reachedEof) {
        // An iterator may queue return() behind a read that never settles.
        const close = () => iterator?.return?.();
        if (signal?.aborted) {
          try { Promise.resolve(close()).catch(() => {}); } catch {}
        } else {
          await awaitWithSignal(close, signal);
        }
      }
    }
  }
}

function getHeaderValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '');
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return Array.isArray(v) ? v.join(', ') : String(v || '');
  }
  return '';
}

function isJsonResponse(res) {
  const contentType = getHeaderValue(res.headers, 'content-type').toLowerCase();
  return contentType.includes('application/json') && !contentType.includes('event-stream');
}

// Reads an SSE stream across all 4 protocols. A body without any data line is returned as unparsed.
async function readSseText(res, { endpoint, key, scoped, onDelta }) {
  let lineBuf = '';
  let dataLines = [];
  let streamDone = false;
  let full = '';
  let finishReason = '';
  let sawEvent = false;
  let unparsed = '';
  const emit = chunk => {
    if (!chunk) return;
    full += chunk;
    if (typeof onDelta === 'function') onDelta(chunk, full);
  };

  const handleSsePayload = payload => {
    const trimmed = payload.trim();
    if (!trimmed) return;
    if (trimmed === '[DONE]') {
      streamDone = true;
      return;
    }
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return;
    }
    const payloadErr = buildPayloadError(obj, key);
    if (payloadErr) throw payloadErr;
    // Anthropic nests the stop reason in delta, Responses nests it in response.
    const finishSource = endpoint.protocol === 'anthropic' ? obj?.delta : (obj?.response || obj);
    finishReason = extractFinishReason(endpoint.protocol, finishSource, key) || finishReason;
    if (endpoint.protocol === 'openai') {
      const choice = obj?.choices?.[0];
      const piece = extractOpenAiContent(choice?.delta?.content ?? choice?.message?.content ?? '');
      if (piece) emit(piece);
    } else if (endpoint.protocol === 'openai-responses') {
      if (obj?.type === 'response.output_text.delta' && typeof obj.delta === 'string') {
        emit(obj.delta);
      } else if (obj?.type === 'response.completed') {
        if (!full) {
          const fallback = extractOpenAiResponsesContent(obj.response || obj);
          if (fallback) emit(fallback);
        }
        streamDone = true;
      }
    } else if (endpoint.protocol === 'anthropic') {
      if (obj?.type === 'content_block_delta' && obj.delta?.type === 'text_delta' && typeof obj.delta.text === 'string') {
        emit(obj.delta.text);
      } else if (obj?.type === 'message_stop') {
        streamDone = true;
      }
    } else if (endpoint.protocol === 'gemini') {
      const piece = extractGeminiContent(obj);
      if (piece) emit(piece);
    }
  };

  const flushEvent = () => {
    if (!dataLines.length) return;
    const payload = dataLines.join('\n');
    dataLines = [];
    handleSsePayload(payload);
  };

  const processSseLine = line => {
    if (line === '') {
      flushEvent();
      return;
    }
    if (line.startsWith(':')) return;
    if (line.startsWith('event:')) {
      if (dataLines.length) flushEvent();
      return;
    }
    if (line.startsWith('data:')) {
      sawEvent = true;
      const value = line.slice(5).replace(/^ /, '');
      // Guard against proxies that omit blank lines between single-line JSON SSE events.
      if (dataLines.length === 1 && (value === '[DONE]' || value.startsWith('{'))) {
        const prev = dataLines[0].trim();
        if (prev === '[DONE]' || (prev.startsWith('{') && prev.endsWith('}'))) {
          flushEvent();
        }
      }
      dataLines.push(value);
    } else if (!sawEvent) {
      unparsed += `${line}\n`;
    }
  };

  for await (const chunk of iterateDecodedChunks(res, scoped.signal)) {
    lineBuf += chunk;
    const lines = lineBuf.split(/\r?\n/);
    lineBuf = lines.pop() ?? '';
    for (const line of lines) {
      if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
      processSseLine(line);
      if (streamDone) break;
    }
    if (streamDone) break;
  }

  if (!streamDone) {
    if (lineBuf) processSseLine(lineBuf);
    flushEvent();
  }

  if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
  return { text: full, finishReason, sawEvent, unparsed };
}

export async function streamText({
  provider,
  protocol,
  baseUrl,
  model,
  system = '',
  prompt,
  maxTokens,
  chatOutputTokenField,
  temperature,
  promptCacheKey,
  conversationId,
  openCodeSessionId,
  reasoningEffort,
  modelMeta,
  apiKey = '',
  fetcher,
  home,
  env,
  signal,
  timeoutMs = 120000,
  onDelta
} = {}) {
  const endpoint = validateAiEndpoint({ provider, protocol, baseUrl, apiKey });
  if (!endpoint.ok) {
    throw makeCodedError(endpoint.code, endpoint.error);
  }
  const trimmedModel = typeof model === 'string' ? model.trim() : '';
  if (!trimmedModel) {
    throw makeCodedError('model-required', 'Model name is required');
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw makeCodedError('prompt-required', 'Prompt must be a non-empty string');
  }

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const fetchFn = resolveFetcher({ fetcher, home, env, protocol: endpoint.protocol, conversationId, openCodeSessionId });
  const scoped = createScopedSignal(signal, timeoutMs);

  let full = '';
  const emit = chunk => {
    if (!chunk) return;
    full += chunk;
    if (typeof onDelta === 'function') onDelta(chunk, full);
  };

  try {
    const res = await fetchWithTemperatureRetry({
      temperature,
      reasoningEffort: calibrateModelReasoningEffort(trimmedModel, reasoningEffort, modelMeta),
      modelMeta,
      maxTokens,
      chatOutputTokenField,
      allowTokenFieldRetry: chatOutputTokenField === undefined,
      fetchFn,
      scoped,
      timeoutMs,
      key,
      endpoint,
      model: trimmedModel,
      fetcher,
      promptCacheKey: openAiPromptCacheKey(endpoint, trimmedModel, promptCacheKey),
      buildRequest: ({ temperature: reqTemp, promptCacheKey: reqCacheKey, reasoningEffort: reqEffort, maxTokens: reqMaxTokens, chatOutputTokenField: reqTokenField }) => buildCompletionRequest({
        endpoint,
        model: trimmedModel,
        system,
        prompt,
        maxTokens: reqMaxTokens,
        chatOutputTokenField: reqTokenField,
        temperature: reqTemp,
        promptCacheKey: reqCacheKey,
        reasoningEffort: reqEffort,
        modelMeta,
        apiKey: key,
        stream: true
      })
    });

    // Non-streaming JSON fallback if a relay or proxy ignores stream: true.
    if (isJsonResponse(res)) {
      const data = await readJsonPayload(res, scoped);
      const payloadErr = buildPayloadError(data, key);
      if (payloadErr) throw payloadErr;
      if (endpoint.protocol === 'openai') {
        const choice = data?.choices?.[0];
        emit(extractOpenAiContent(choice?.message?.content ?? choice?.delta?.content ?? ''));
      } else if (endpoint.protocol === 'openai-responses') {
        emit(extractOpenAiResponsesContent(data));
      } else if (endpoint.protocol === 'anthropic') {
        emit(extractAnthropicContent(data));
      } else {
        emit(extractGeminiContent(data));
      }
      if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
      return full;
    }

    return (await readSseText(res, { endpoint, key, scoped, onDelta })).text;
  } catch (err) {
    if (scoped.signal.aborted) {
      if (scoped.signal.reason?.name === 'TimeoutError') throw scoped.signal.reason;
      throw createAbortError(scoped.signal.reason || err);
    }
    if (err?.name === 'AbortError') {
      throw createAbortError(err);
    }
    if (err?.code) throw err;
    throw makeCodedError('request-failed', sanitizeErrorText(err, key));
  } finally {
    scoped.cleanup();
  }
}

function parseToolArgsObject(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      return { value: parsed };
    } catch {
      return { _raw: raw };
    }
  }
  return {};
}

function parseStrictToolArgsObject(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return { ok: true, value: {} };
    try { value = JSON.parse(raw); } catch {
      return { ok: false, error: 'Tool arguments contain invalid JSON' };
    }
  }
  const prototype = value && typeof value === 'object' ? Object.getPrototypeOf(value) : undefined;
  if (!Array.isArray(value) && (prototype === Object.prototype || prototype === null)) {
    return { ok: true, value };
  }
  return { ok: false, error: 'Tool arguments must be a JSON object' };
}

function requireStreamToolArgs(raw = '') {
  const parsed = parseStrictToolArgsObject(raw);
  if (!parsed.ok) throw makeCodedError('stream-truncated', parsed.error, { providerCode: 'malformed_tool_call' });
  return parsed.value;
}

function stringifyToolContent(content) {
  if (typeof content === 'string') return content;
  if (content === undefined || content === null) return '';
  try {
    return JSON.stringify(content);
  } catch {
    return String(content);
  }
}

function normalizeMessageText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map(part => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  if (content === undefined || content === null) return '';
  return String(content);
}

function normalizeMessageToolCalls(msg) {
  const list = getMessageToolCallList(msg);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;
    const fn = item.function && typeof item.function === 'object' ? item.function : null;
    const name = String(item.name || fn?.name || '').trim();
    if (!name) continue;
    const providedId = String(item.id || item.call_id || '').trim();
    const id = providedId || `call_${i + 1}`;
    const thoughtSignature = item.thoughtSignature ?? item.thought_signature;
    const rawArgs = item.arguments !== undefined ? item.arguments : fn?.arguments;
    out.push({
      id,
      syntheticId: !providedId || item.syntheticId === true,
      name,
      arguments: parseToolArgsObject(rawArgs),
      ...(typeof thoughtSignature === 'string' && thoughtSignature ? { thoughtSignature } : {})
    });
  }
  return out;
}

function normalizeAgentTools(tools) {
  if (!Array.isArray(tools) || !tools.length) return [];
  const out = [];
  for (const item of tools) {
    if (!item || typeof item !== 'object') continue;
    const fn = item.type === 'function' && item.function && typeof item.function === 'object'
      ? item.function
      : item;
    const name = typeof fn.name === 'string' ? fn.name.trim() : '';
    if (!name) continue;
    const description = typeof fn.description === 'string' ? fn.description : '';
    const rawParams = fn.parameters || fn.input_schema;
    const parameters = (rawParams && typeof rawParams === 'object' && !Array.isArray(rawParams))
      ? rawParams
      : { type: 'object', properties: {} };
    out.push({ name, description, parameters });
  }
  return out;
}

function wrapGeminiFunctionResponse(content) {
  if (content && typeof content === 'object' && !Array.isArray(content)) {
    return content;
  }
  if (typeof content === 'string') {
    const trimmed = content.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return { result: content };
  }
  return { result: content ?? '' };
}

function formatCitationLines(sources, maxItems = 10) {
  if (!Array.isArray(sources) || !sources.length) {
    return { text: '', count: 0 };
  }
  const byKey = new Map();
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    const url = typeof src.url === 'string' ? src.url.trim() : '';
    const title = typeof src.title === 'string' ? src.title.replace(/\s+/g, ' ').trim() : '';
    if (!url && !title) continue;
    const key = url || title;
    const existing = byKey.get(key);
    if (!existing) {
      if (byKey.size >= maxItems) continue;
      byKey.set(key, { title, url });
    } else if (!existing.title && title) {
      existing.title = title;
    }
  }
  const lines = [];
  for (const entry of byKey.values()) {
    if (entry.title && entry.url) lines.push(`${entry.title} - ${entry.url}`);
    else lines.push(entry.url || entry.title);
  }
  return { text: lines.join('\n'), count: lines.length };
}

function extractUrlCitationSource(ann) {
  if (!ann || typeof ann !== 'object') return null;
  if (ann.type !== 'url_citation') return null;
  const cite = (ann.url_citation && typeof ann.url_citation === 'object') ? ann.url_citation : ann;
  const url = typeof cite.url === 'string' ? cite.url.trim() : '';
  const title = typeof cite.title === 'string' ? cite.title.trim() : '';
  if (!url && !title) return null;
  return { title, url };
}

function parseOpenAiChatServerToolCalls(choice, data) {
  const sources = [];
  const annotations = Array.isArray(choice?.message?.annotations) ? choice.message.annotations : [];
  for (const ann of annotations) {
    const src = extractUrlCitationSource(ann);
    if (src) sources.push(src);
  }
  if (Array.isArray(data?.search_results)) {
    for (const item of data.search_results) {
      if (!item || typeof item !== 'object') continue;
      const url = typeof item.url === 'string' ? item.url.trim() : '';
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (url || title) sources.push({ title, url });
    }
  }
  if (Array.isArray(data?.citations)) {
    for (const item of data.citations) {
      if (typeof item === 'string' && item.trim()) {
        sources.push({ title: '', url: item.trim() });
      } else if (item && typeof item === 'object') {
        const url = typeof item.url === 'string' ? item.url.trim() : '';
        const title = typeof item.title === 'string' ? item.title.trim() : '';
        if (url || title) sources.push({ title, url });
      }
    }
  }
  const formatted = formatCitationLines(sources);
  if (!formatted.count) return [];
  return [{
    id: 'openai_web_search_1',
    name: 'web_search',
    args: {},
    ok: true,
    summary: `${formatted.count} cited ${formatted.count === 1 ? 'source' : 'sources'}`,
    output: formatted.text
  }];
}

function parseAnthropicServerToolCalls(blocks) {
  if (!Array.isArray(blocks) || !blocks.length) return [];
  const resultsById = new Map();
  const textCitations = [];

  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'web_search_tool_result') {
      const toolUseId = String(block.tool_use_id || '').trim();
      if (toolUseId) resultsById.set(toolUseId, block);
    } else if (block.type === 'text' && Array.isArray(block.citations)) {
      for (const cite of block.citations) {
        if (!cite || typeof cite !== 'object') continue;
        const url = typeof cite.url === 'string' ? cite.url.trim() : '';
        const title = typeof cite.title === 'string' ? cite.title.trim() : '';
        if (url || title) textCitations.push({ title, url });
      }
    }
  }

  const serverToolCalls = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block || typeof block !== 'object') continue;
    if (block.type !== 'server_tool_use') continue;
    const name = typeof block.name === 'string' ? block.name.trim() : '';
    if (name !== 'web_search') continue;

    const id = String(block.id || `srvtoolu_${i + 1}`);
    const input = parseToolArgsObject(block.input);
    const query = typeof input.query === 'string' ? input.query.trim() : '';
    const resultBlock = resultsById.get(id);

    let ok = true;
    let output = '';

    if (resultBlock) {
      if (resultBlock.is_error === true) {
        ok = false;
      }
      const resContent = resultBlock.content;
      if (resContent && !Array.isArray(resContent) && typeof resContent === 'object') {
        if (resContent.type === 'web_search_tool_result_error' || resContent.error_code || resContent.error) {
          ok = false;
          output = String(resContent.error_code || resContent.message || resContent.error || 'web_search_error');
        }
      } else if (Array.isArray(resContent)) {
        const sources = [];
        let firstError = '';
        for (const item of resContent) {
          if (!item || typeof item !== 'object') continue;
          if (item.type === 'web_search_tool_result_error' || item.error_code) {
            if (!firstError) firstError = String(item.error_code || item.message || 'web_search_error');
            continue;
          }
          const url = typeof item.url === 'string' ? item.url.trim() : '';
          const title = typeof item.title === 'string' ? item.title.trim() : '';
          if (url || title) sources.push({ title, url });
        }
        if (sources.length) {
          output = formatCitationLines(sources).text;
        } else if (firstError) {
          ok = false;
          output = firstError;
        }
      } else if (typeof resContent === 'string') {
        output = resContent.trim().slice(0, 2000);
      }
    }

    if (ok && !output && textCitations.length) {
      output = formatCitationLines(textCitations).text;
    }

    serverToolCalls.push({
      id,
      name: 'web_search',
      args: { query },
      ok,
      summary: query || 'web_search',
      output
    });
  }

  return serverToolCalls;
}

function parseGeminiServerToolCalls(candidate) {
  const gm = candidate?.groundingMetadata || candidate?.grounding_metadata;
  if (!gm || typeof gm !== 'object') return [];

  const rawQueries = Array.isArray(gm.webSearchQueries)
    ? gm.webSearchQueries
    : (Array.isArray(gm.web_search_queries) ? gm.web_search_queries : []);
  const queries = rawQueries
    .map(q => (typeof q === 'string' ? q.trim() : ''))
    .filter(Boolean);

  const rawChunks = Array.isArray(gm.groundingChunks)
    ? gm.groundingChunks
    : (Array.isArray(gm.grounding_chunks) ? gm.grounding_chunks : []);
  const sources = [];
  for (const chunk of rawChunks) {
    const web = chunk?.web;
    if (!web || typeof web !== 'object') continue;
    const url = typeof web.uri === 'string' ? web.uri.trim() : (typeof web.url === 'string' ? web.url.trim() : '');
    const title = typeof web.title === 'string' ? web.title.trim() : '';
    if (url || title) sources.push({ title, url });
  }

  const formatted = formatCitationLines(sources);
  if (queries.length) {
    return queries.map((query, idx) => ({
      id: `gemini_web_search_${idx + 1}`,
      name: 'web_search',
      args: { query },
      ok: true,
      summary: query,
      output: formatted.text
    }));
  }
  if (formatted.count > 0) {
    return [{
      id: 'gemini_web_search_1',
      name: 'web_search',
      args: {},
      ok: true,
      summary: `${formatted.count} cited ${formatted.count === 1 ? 'source' : 'sources'}`,
      output: formatted.text
    }];
  }
  return [];
}

export function buildAgentTurnRequest({
  endpoint,
  model,
  systemPrompt = '',
  messages = [],
  tools = [],
  apiKey = '',
  maxTokens,
  chatOutputTokenField,
  temperature,
  reasoningEffort,
  modelMeta,
  enableProviderWebSearch = false,
  enablePromptCache = true,
  promptCacheKey,
  stream = false,
  omitStreamField = false,
  omitStreamOptions = false
}) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const trimmedModel = String(model || '').trim();
  const baseSystem = typeof systemPrompt === 'string' ? systemPrompt.trim() : '';
  const cacheKey = enablePromptCache ? openAiPromptCacheKey(endpoint, trimmedModel, promptCacheKey, baseSystem) : '';
  const normalizedTools = normalizeAgentTools(tools);
  const includeTemperature = hasFiniteTemperature(temperature);
  const tokenLimit = endpoint.protocol === 'anthropic'
    ? resolveAnthropicMaxTokens(maxTokens, trimmedModel, modelMeta)
    : normalizeOptionalMaxTokens(maxTokens);
  const hasMaxTokens = tokenLimit !== undefined;
  const reasoningParams = resolveProtocolReasoningParams(endpoint.protocol, trimmedModel, reasoningEffort, modelMeta);
  const canAttachWebSearch = Boolean(enableProviderWebSearch)
    && !isProviderWebSearchUnsupported(endpoint, trimmedModel);

  if (endpoint.protocol === 'openai') {
    const outMessages = [];
    if (baseSystem) outMessages.push({ role: 'system', content: baseSystem });
    for (const msg of messages) {
      if (!msg || typeof msg !== 'object') continue;
      const role = String(msg.role || '').trim().toLowerCase();
      if (role === 'system' || role === 'developer') {
        const text = normalizeMessageText(msg.content);
        if (text) outMessages.push({ role: 'system', content: text });
      } else if (role === 'user') {
        outMessages.push({ role: 'user', content: normalizeMessageText(msg.content) });
      } else if (role === 'assistant') {
        const text = normalizeMessageText(msg.content);
        const calls = normalizeMessageToolCalls(msg);
        outMessages.push({
          role: 'assistant',
          content: text || (calls.length ? null : ''),
          ...(calls.length
            ? {
                tool_calls: calls.map(c => ({
                  id: c.id,
                  type: 'function',
                  function: {
                    name: c.name,
                    arguments: JSON.stringify(c.arguments ?? {})
                  }
                }))
              }
            : {})
        });
      } else if (role === 'tool') {
        const callId = String(msg.toolCallId || msg.tool_call_id || msg.call_id || msg.id || '').trim();
        outMessages.push({
          role: 'tool',
          tool_call_id: callId,
          content: stringifyToolContent(msg.content)
        });
      }
    }
    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json'
    };
    if (key) headers.Authorization = `Bearer ${key}`;
    const webSearchAttached = canAttachWebSearch && OPENAI_CHAT_SEARCH_MODEL_RE.test(trimmedModel);
    const body = {
      model: trimmedModel,
      messages: outMessages,
      ...(normalizedTools.length
        ? {
            tools: normalizedTools.map(t => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters
              }
            }))
          }
        : {}),
      ...(webSearchAttached ? { web_search_options: {} } : {}),
      ...(hasMaxTokens ? { [chatOutputTokenField === 'max_completion_tokens' ? chatOutputTokenField : 'max_tokens']: tokenLimit } : {}),
      ...(includeTemperature ? { temperature } : {}),
      ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
      ...(reasoningParams ? { reasoning_effort: reasoningParams.reasoning_effort } : {}),
      ...(!omitStreamField ? { stream: Boolean(stream) } : {}),
      ...(stream && !omitStreamOptions ? { stream_options: { include_usage: true } } : {})
    };
    return {
      url: `${endpoint.baseUrl}/chat/completions`,
      init: { method: 'POST', headers, body: JSON.stringify(body) },
      webSearchAttached
    };
  }

  if (endpoint.protocol === 'openai-responses') {
    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json'
    };
    if (key) headers.Authorization = `Bearer ${key}`;

    const input = [];
    for (const msg of messages) {
      if (!msg || typeof msg !== 'object') continue;
      const role = String(msg.role || '').trim().toLowerCase();
      if (role === 'system' || role === 'developer') {
        const text = normalizeMessageText(msg.content);
        if (text) input.push({ role: 'developer', content: text });
      } else if (role === 'user') {
        input.push({ role: 'user', content: normalizeMessageText(msg.content) });
      } else if (role === 'assistant') {
        const text = normalizeMessageText(msg.content);
        const calls = normalizeMessageToolCalls(msg);
        if (text) {
          input.push({ role: 'assistant', content: text });
        }
        for (const c of calls) {
          input.push({
            type: 'function_call',
            call_id: c.id,
            name: c.name,
            arguments: JSON.stringify(c.arguments ?? {})
          });
        }
      } else if (role === 'tool') {
        const callId = String(msg.toolCallId || msg.tool_call_id || msg.call_id || msg.id || '').trim();
        input.push({
          type: 'function_call_output',
          call_id: callId,
          output: stringifyToolContent(msg.content)
        });
      }
    }

    const webSearchAttached = canAttachWebSearch;
    const responseTools = normalizedTools.map(t => ({
      type: 'function',
      name: t.name,
      description: t.description,
      parameters: t.parameters
    }));
    if (webSearchAttached) {
      responseTools.push({ type: 'web_search_preview' });
    }

    const body = {
      model: trimmedModel,
      ...(baseSystem ? { instructions: baseSystem } : {}),
      input,
      ...(responseTools.length ? { tools: responseTools } : {}),
      ...(hasMaxTokens ? { max_output_tokens: tokenLimit } : {}),
      ...(includeTemperature ? { temperature } : {}),
      ...(cacheKey ? { prompt_cache_key: cacheKey } : {}),
      ...(reasoningParams ? { reasoning: reasoningParams.reasoning } : {}),
      ...(!omitStreamField ? { stream: Boolean(stream) } : {})
    };
    return {
      url: `${endpoint.baseUrl}/responses`,
      init: { method: 'POST', headers, body: JSON.stringify(body) },
      webSearchAttached
    };
  }

  if (endpoint.protocol === 'anthropic') {
    const sysParts = baseSystem ? [baseSystem] : [];
    const outMessages = [];

    const pushAnthropicBlock = (role, block) => {
      const prev = outMessages[outMessages.length - 1];
      if (prev && prev.role === role) {
        if (typeof prev.content === 'string') {
          prev.content = [{ type: 'text', text: prev.content }, block];
        } else if (Array.isArray(prev.content)) {
          prev.content.push(block);
        }
      } else {
        outMessages.push({ role, content: [block] });
      }
    };

    for (const msg of messages) {
      if (!msg || typeof msg !== 'object') continue;
      const role = String(msg.role || '').trim().toLowerCase();
      if (role === 'system' || role === 'developer') {
        const text = normalizeMessageText(msg.content).trim();
        if (text) sysParts.push(text);
      } else if (role === 'user') {
        const text = normalizeMessageText(msg.content);
        const prev = outMessages[outMessages.length - 1];
        if (prev && prev.role === 'user') {
          pushAnthropicBlock('user', { type: 'text', text });
        } else {
          outMessages.push({ role: 'user', content: text });
        }
      } else if (role === 'assistant') {
        const text = normalizeMessageText(msg.content);
        const calls = normalizeMessageToolCalls(msg);
        if (!calls.length) {
          const prev = outMessages[outMessages.length - 1];
          if (prev && prev.role === 'assistant') {
            pushAnthropicBlock('assistant', { type: 'text', text });
          } else {
            outMessages.push({ role: 'assistant', content: text });
          }
        } else {
          const blocks = [];
          if (text) blocks.push({ type: 'text', text });
          for (const c of calls) {
            blocks.push({
              type: 'tool_use',
              id: c.id,
              name: c.name,
              input: c.arguments ?? {}
            });
          }
          const prev = outMessages[outMessages.length - 1];
          if (prev && prev.role === 'assistant') {
            for (const b of blocks) pushAnthropicBlock('assistant', b);
          } else {
            outMessages.push({ role: 'assistant', content: blocks });
          }
        }
      } else if (role === 'tool') {
        const callId = String(msg.toolCallId || msg.tool_call_id || msg.call_id || msg.id || '').trim();
        pushAnthropicBlock('user', {
          type: 'tool_result',
          tool_use_id: callId,
          content: stringifyToolContent(msg.content)
        });
      }
    }

    const headers = {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream' : 'application/json',
      'anthropic-version': ANTHROPIC_VERSION
    };
    if (key) headers['x-api-key'] = key;
    const combinedSys = sysParts.join('\n\n').trim();
    const webSearchAttached = canAttachWebSearch;
    const anthropicTools = normalizedTools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters
    }));
    if (webSearchAttached) {
      anthropicTools.push({ type: 'web_search_20250305', name: 'web_search', max_uses: 5 });
    }
    const thinking = reasoningParams?.thinking;
    const thinkingEnabled = thinking?.type === 'enabled';
    const effectiveMaxTokens = thinkingEnabled
      ? Math.max(tokenLimit, thinking.budget_tokens + 4096)
      : tokenLimit;
    const body = {
      model: trimmedModel,
      ...(combinedSys ? { system: combinedSys } : {}),
      messages: outMessages,
      max_tokens: effectiveMaxTokens,
      ...(anthropicTools.length ? { tools: anthropicTools } : {}),
      ...(thinking ? { thinking } : {}),
      ...(includeTemperature && !thinkingEnabled ? { temperature } : {}),
      ...(!omitStreamField ? { stream: Boolean(stream) } : {})
    };
    return {
      url: `${anthropicApiRoot(endpoint.baseUrl)}/messages`,
      init: { method: 'POST', headers, body: JSON.stringify(body) },
      webSearchAttached
    };
  }

  // gemini
  const sysParts = baseSystem ? [baseSystem] : [];
  const callNameById = new Map();
  let pendingBatchCalls = [];
  const contents = [];

  const pushGeminiParts = (role, parts) => {
    if (!parts.length) return;
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...parts);
    } else {
      contents.push({ role, parts: [...parts] });
    }
  };

  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') continue;
    const role = String(msg.role || '').trim().toLowerCase();
    if (role === 'system' || role === 'developer') {
      const text = normalizeMessageText(msg.content).trim();
      if (text) sysParts.push(text);
    } else if (role === 'user') {
      pushGeminiParts('user', [{ text: normalizeMessageText(msg.content) }]);
    } else if (role === 'assistant') {
      const text = normalizeMessageText(msg.content);
      const calls = normalizeMessageToolCalls(msg);
      pendingBatchCalls = calls.map(c => ({ id: c.id, name: c.name, syntheticId: Boolean(c.syntheticId) }));
      const parts = [];
      if (text) parts.push({ text });
      for (const c of calls) {
        if (c.id) callNameById.set(c.id, c.name);
        parts.push({
          functionCall: {
            name: c.name,
            args: c.arguments ?? {},
            ...(!c.syntheticId ? { id: c.id } : {})
          },
          ...(c.thoughtSignature ? { thoughtSignature: c.thoughtSignature } : {})
        });
      }
      pushGeminiParts('model', parts);
    } else if (role === 'tool') {
      const callId = String(msg.toolCallId || msg.tool_call_id || msg.call_id || msg.id || '').trim();
      const requestedName = String(msg.name || '').trim();
      // Within the current batch, prefer matching both ID and name; otherwise consume the first matching ID in order.
      let matchIndex = requestedName ? pendingBatchCalls.findIndex(c => c.id === callId && c.name === requestedName) : -1;
      if (matchIndex === -1) matchIndex = pendingBatchCalls.findIndex(c => c.id === callId);
      const matched = matchIndex === -1 ? undefined : pendingBatchCalls.splice(matchIndex, 1)[0];
      pushGeminiParts('user', [{
        functionResponse: {
          ...(matched && !matched.syntheticId ? { id: matched.id } : {}),
          name: requestedName || matched?.name || callNameById.get(callId) || 'tool',
          response: wrapGeminiFunctionResponse(msg.content)
        }
      }]);
    }
  }

  const modelId = cleanGeminiModel(trimmedModel);
  const root = geminiApiRoot(endpoint.baseUrl);
  const headers = {
    'Content-Type': 'application/json',
    Accept: stream ? 'text/event-stream' : 'application/json'
  };
  if (key) headers['x-goog-api-key'] = key;

  const webSearchAttached = canAttachWebSearch;
  const geminiTools = [];
  if (normalizedTools.length) {
    geminiTools.push({
      functionDeclarations: normalizedTools.map(t => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }))
    });
  }
  if (webSearchAttached) {
    geminiTools.push({ google_search: {} });
  }

  const payload = {
    contents,
    ...(geminiTools.length ? { tools: geminiTools } : {})
  };
  const combinedSys = sysParts.join('\n\n').trim();
  if (combinedSys) {
    payload.systemInstruction = { parts: [{ text: combinedSys }] };
  }
  const thinkingConfig = reasoningParams?.thinkingConfig;
  const generationConfig = {
    ...(hasMaxTokens ? { maxOutputTokens: tokenLimit } : {}),
    ...(includeTemperature ? { temperature } : {}),
    ...(thinkingConfig ? { thinkingConfig } : {})
  };
  if (Object.keys(generationConfig).length > 0) {
    payload.generationConfig = generationConfig;
  }
  const url = stream
    ? `${root}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`
    : `${root}/models/${encodeURIComponent(modelId)}:generateContent`;
  return {
    url,
    init: { method: 'POST', headers, body: JSON.stringify(payload) },
    webSearchAttached
  };
}

function throwIfResponsesIncomplete(obj, key) {
  const response = obj?.response;
  if (obj?.type !== 'response.incomplete' && obj?.status !== 'incomplete' && response?.status !== 'incomplete') return;
  const reason = response?.incomplete_details?.reason ?? obj?.incomplete_details?.reason ?? obj?.reason;
  const incompleteReason = typeof reason === 'string' && reason.trim() ? sanitizeErrorText(reason, key) : undefined;
  throw makeCodedError('stream-incomplete',
    incompleteReason ? `Responses API response incomplete: ${incompleteReason}` : 'Responses API response incomplete',
    { incompleteReason });
}

function parseResponsesAgentOutput(data, { parseArgs = parseToolArgsObject, includeToolCalls = true } = {}) {
  const output = data?.output;
  if (output !== undefined && !Array.isArray(output)) {
    throw makeCodedError('stream-truncated', 'Responses output must be an array');
  }
  const items = output ?? [];
  const outputText = typeof data?.output_text === 'string' ? data.output_text : undefined;
  let hasText = outputText !== undefined;
  let messageText = '';
  let hasThinking = typeof data?.reasoning === 'string';
  const thinkingParts = hasThinking ? [data.reasoning] : [];
  const toolCalls = [];
  const webSearchCalls = [];
  const messageCitations = [];

  const collectThinking = item => {
    // Explicit empty fields can clear streamed drafts, but placeholder reasoning items without fields must not.
    hasThinking ||= ['summary', 'content', 'text', 'thinking'].some(field => Object.hasOwn(item, field));
    for (const pieces of [item.summary, item.content]) {
      if (!Array.isArray(pieces)) continue;
      for (const piece of pieces) {
        if (typeof piece === 'string') thinkingParts.push(piece);
        else if (typeof piece?.text === 'string') thinkingParts.push(piece.text);
      }
    }
    if (typeof item.thinking === 'string') thinkingParts.push(item.thinking);
    else if (typeof item.text === 'string') thinkingParts.push(item.text);
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'reasoning') {
      collectThinking(item);
      continue;
    }
    if (item.type === 'message' && Array.isArray(item.content)) {
      for (const part of item.content) {
        if (!part || typeof part !== 'object') continue;
        if (part.type === 'reasoning' || part.type === 'thinking') {
          collectThinking(part);
        } else if (part.type === 'output_text') {
          if (typeof part.text === 'string') {
            hasText = true;
            messageText += part.text;
          }
          if (Array.isArray(part.annotations)) {
            for (const ann of part.annotations) {
              const src = extractUrlCitationSource(ann);
              if (src) messageCitations.push(src);
            }
          }
        }
      }
      continue;
    }
    if (item.type === 'web_search_call') {
      const action = item.action && typeof item.action === 'object' ? item.action : null;
      const parsedItemArgs = item.arguments ? parseToolArgsObject(item.arguments) : null;
      let query = '';
      if (typeof item.query === 'string' && item.query.trim()) {
        query = item.query.trim();
      } else if (typeof action?.query === 'string' && action.query.trim()) {
        query = action.query.trim();
      } else if (Array.isArray(action?.queries)) {
        query = action.queries
          .map(q => (typeof q === 'string' ? q.trim() : ''))
          .filter(Boolean)
          .join('; ');
      } else if (typeof action?.url === 'string' && action.url.trim()) {
        query = action.url.trim();
      } else if (typeof parsedItemArgs?.query === 'string' && parsedItemArgs.query.trim()) {
        query = parsedItemArgs.query.trim();
      }

      const itemSources = [];
      const rawSources = Array.isArray(action?.sources)
        ? action.sources
        : (Array.isArray(item.results) ? item.results : []);
      for (const src of rawSources) {
        if (typeof src === 'string' && src.trim()) {
          itemSources.push({ title: '', url: src.trim() });
        } else if (src && typeof src === 'object') {
          const url = typeof src.url === 'string' ? src.url.trim() : '';
          const title = typeof src.title === 'string' ? src.title.trim() : '';
          if (url || title) itemSources.push({ title, url });
        }
      }

      webSearchCalls.push({
        id: String(item.id || item.call_id || `ws_${webSearchCalls.length + 1}`),
        query,
        ok: item.status !== 'failed',
        itemSources
      });
      continue;
    }
    if (item.type !== 'function_call' || !includeToolCalls) continue;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const args = parseArgs(item.arguments);
    if (!name) continue;
    toolCalls.push({
      id: String(item.call_id || item.id || `call_${i + 1}`),
      name,
      arguments: args
    });
  }

  const serverToolCalls = [];
  if (webSearchCalls.length) {
    const titleByUrl = new Map();
    for (const cite of messageCitations) {
      if (cite.url && cite.title && !titleByUrl.has(cite.url)) {
        titleByUrl.set(cite.url, cite.title);
      }
    }
    for (const call of webSearchCalls) {
      const enrichedSources = call.itemSources.length
        ? call.itemSources.map(s => ({
            title: s.title || (s.url ? (titleByUrl.get(s.url) || '') : ''),
            url: s.url
          }))
        : messageCitations;
      const formatted = formatCitationLines(enrichedSources);
      serverToolCalls.push({
        id: call.id,
        name: 'web_search',
        args: { query: call.query },
        ok: call.ok,
        summary: call.query || 'web_search',
        output: formatted.text
      });
    }
  } else if (messageCitations.length) {
    const formatted = formatCitationLines(messageCitations);
    if (formatted.count > 0) {
      serverToolCalls.push({
        id: 'ws_citations_1',
        name: 'web_search',
        args: {},
        ok: true,
        summary: `${formatted.count} cited ${formatted.count === 1 ? 'source' : 'sources'}`,
        output: formatted.text
      });
    }
  }

  const split = splitInlineThinking(outputText ?? messageText);
  const thinking = joinThinkingParts(...thinkingParts, split.inlineThinking);
  const usage = {
    inputTokens: Number(data?.usage?.input_tokens) || 0,
    outputTokens: Number(data?.usage?.output_tokens) || 0,
    cachedInputTokens: Number(data?.usage?.input_tokens_details?.cached_tokens) || 0
  };
  const responseId = typeof data?.id === 'string' ? data.id : '';
  return {
    text: split.text,
    thinking,
    toolCalls,
    serverToolCalls,
    usage,
    responseId,
    outputItemCount: output?.length,
    hasText,
    hasThinking: hasThinking || Boolean(split.inlineThinking)
  };
}

function isStreamRejection(status, message = '') {
  return (status === 400 || status === 422 || status === 501) && /\bstream(?:ing)?\b/i.test(String(message || ''));
}

function isStreamOptionsRejection(status, message = '') {
  return (status === 400 || status === 422) && /\bstream_options\b/i.test(String(message || ''));
}

export function isMalformedToolCallError(err) {
  const status = Number(err?.status) || 0;
  if (status && ![400, 422, 500, 502].includes(status)) return false;
  const providerCode = String(err?.providerCode || '').toLowerCase();
  if (['tool_use_failed', 'malformed_tool_call'].includes(providerCode)) return true;
  if (err?.providerParam || /^(?:invalid_schema|invalid_tool_schema|invalid_function_schema|invalid_request)$/.test(providerCode)) return false;
  const message = String(err?.error || err?.message || '');
  return /\b(?:tool\s+call(?:\s+arguments?)?\s+(?:that\s+)?could\s+not\s+be\s+parsed|malformed\s+(?:function|tool)\s+call|invalid\s+tool\s+call\s+(?:json|arguments?))\b/i.test(message)
    || /\bfailed\s+to\s+parse\s+(?:a\s+)?(?:function|tool)\s+call\b(?:\s+(?:json|arguments?)\b|(?=\s*(?:[.!:;,]|$)))/i.test(message)
    || /\bfailed\s+to\s+call\s+a\s+function\b(?=\s*(?:[.!:;,]|$))/i.test(message);
}

function parseAnthropicUsage(usage) {
  const cachedInputTokens = Number(usage?.cache_read_input_tokens) || 0;
  return {
    inputTokens: (Number(usage?.input_tokens) || 0) + (Number(usage?.cache_creation_input_tokens) || 0) + cachedInputTokens,
    outputTokens: Number(usage?.output_tokens) || 0,
    cachedInputTokens
  };
}

function extractThoughtSignature(part) {
  if (!part || typeof part !== 'object') return '';
  if (typeof part.thoughtSignature === 'string' && part.thoughtSignature) return part.thoughtSignature;
  if (typeof part.thought_signature === 'string' && part.thought_signature) return part.thought_signature;
  return '';
}

function isGeminiToolPart(part) {
  const call = part?.functionCall;
  return call != null && typeof call === 'object' && part.thought !== true && typeof part.text !== 'string';
}

function collectReservedGeminiCallIds(parts, messages) {
  const reservedIds = new Set();
  for (const part of parts) {
    if (!isGeminiToolPart(part)) continue;
    const id = String(part.functionCall.id || '').trim();
    if (id) reservedIds.add(id);
  }
  // Historical IDs are only used to avoid synthetic ID collisions, not to echo back tool results.
  for (const msg of messages) {
    if (String(msg?.role || '').trim().toLowerCase() !== 'assistant') continue;
    for (const call of getMessageToolCallList(msg)) {
      const id = String(call?.id || call?.call_id || '').trim();
      if (id.startsWith('gemini_call_')) reservedIds.add(id);
    }
  }
  return reservedIds;
}

function parseGeminiToolCalls(parts, messages) {
  const calls = [];
  let reservedIds;
  let nextId = 1;
  let pendingThoughtSig = '';
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part || typeof part !== 'object') continue;
    const partSig = extractThoughtSignature(part);
    if (part.thought === true || typeof part.text === 'string') {
      if (partSig) pendingThoughtSig = partSig;
      continue;
    }
    if (!isGeminiToolPart(part)) continue;
    const fc = part.functionCall;
    const args = requireStreamToolArgs(fc.args);
    const name = typeof fc.name === 'string' ? fc.name.trim() : '';
    if (!name) continue;
    const providerId = String(fc.id || '').trim();
    let id = providerId;
    if (!id) {
      reservedIds ??= collectReservedGeminiCallIds(parts, messages);
      nextId = Math.max(nextId, i + 1);
      do {
        id = `gemini_call_${nextId++}`;
      } while (reservedIds.has(id));
    }
    const sig = partSig || pendingThoughtSig;
    pendingThoughtSig = '';
    calls.push({
      id,
      ...(!providerId ? { syntheticId: true } : {}),
      name,
      arguments: args,
      ...(sig ? { thoughtSignature: sig } : {})
    });
  }
  return calls;
}

function parseAgentTurnJsonData(protocol, data, messages, key = '', { allowTruncatedText = false } = {}) {
  let text = '';
  let thinking = '';
  let toolCalls = [];
  let serverToolCalls = [];
  let usage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  let responseId = '';
  const finishReason = extractFinishReason(protocol, data, key);

  if (protocol === 'openai') {
    const choice = data?.choices?.[0];
    const msg = choice?.message;
    const thinkingParts = [];
    if (typeof msg?.reasoning_content === 'string') thinkingParts.push(msg.reasoning_content);
    if (typeof msg?.reasoning === 'string') thinkingParts.push(msg.reasoning);
    if (Array.isArray(msg?.content)) {
      for (const part of msg.content) {
        if (!part || typeof part !== 'object') continue;
        if (part.type === 'reasoning' || part.type === 'thinking' || part.thought === true) {
          if (typeof part.thinking === 'string') thinkingParts.push(part.thinking);
          else if (typeof part.text === 'string') thinkingParts.push(part.text);
        }
      }
    }
    const rawText = extractOpenAiContent(msg?.content ?? choice?.text ?? '');
    const split = splitInlineThinking(rawText);
    const rawCalls = Array.isArray(msg?.tool_calls) && msg.tool_calls.length
      ? msg.tool_calls
      : (msg?.function_call ? [{ function: msg.function_call }] : []);
    if (String(choice?.finish_reason || '').toLowerCase() === 'length' && (split.text.trim() || rawCalls.length > 0)) {
      if (!(allowTruncatedText && rawCalls.length === 0 && split.text.trim())) {
        throw makeCodedError('stream-incomplete', 'OpenAI Chat response truncated at length', { incompleteReason: 'length' });
      }
    }
    text = split.text;
    thinking = joinThinkingParts(...thinkingParts, split.inlineThinking);
    toolCalls = rawCalls
      .filter(tc => tc && typeof tc === 'object' && tc.function?.name)
      .map((tc, idx) => ({
        id: String(tc.id || `call_${idx + 1}`),
        name: String(tc.function.name).trim(),
        arguments: requireStreamToolArgs(tc.function.arguments)
      }));
    serverToolCalls = parseOpenAiChatServerToolCalls(choice, data);
    usage = {
      inputTokens: Number(data?.usage?.prompt_tokens) || 0,
      outputTokens: Number(data?.usage?.completion_tokens) || 0,
      cachedInputTokens: Number(data?.usage?.prompt_tokens_details?.cached_tokens) || 0
    };
    responseId = typeof data?.id === 'string' ? data.id : '';
  } else if (protocol === 'openai-responses') {
    const isIncompleteEvent = data?.type === 'response.incomplete';
    const respObj = data?.response && typeof data.response === 'object' ? data.response : data;
    const isIncompleteStatus = data?.status === 'incomplete' || respObj?.status === 'incomplete';
    if (isIncompleteEvent || isIncompleteStatus) {
      const items = Array.isArray(respObj?.output) ? respObj.output : [];
      const hasOutputText = typeof respObj?.output_text === 'string' && respObj.output_text.trim().length > 0;
      const hasPartialOutput = hasOutputText || items.some(it => it && typeof it === 'object' && (
        it.type === 'function_call'
        || (it.type === 'message' && Array.isArray(it.content) && it.content.some(p => p?.type === 'output_text' && typeof p.text === 'string' && p.text.trim()))
      ));
      const incompleteReason = String(respObj?.incomplete_details?.reason ?? data?.incomplete_details?.reason ?? data?.reason ?? '').toLowerCase();
      if (allowTruncatedText && incompleteReason === 'max_output_tokens') {
        ({ text, thinking, toolCalls, serverToolCalls, usage, responseId } = parseResponsesAgentOutput(respObj, { parseArgs: requireStreamToolArgs }));
        if (!text.trim() || toolCalls.length > 0) {
          throwIfResponsesIncomplete(data, key);
        }
      } else {
        if (isIncompleteEvent || hasPartialOutput) {
          throwIfResponsesIncomplete(data, key);
        }
        ({ text, thinking, toolCalls, serverToolCalls, usage, responseId } = parseResponsesAgentOutput(respObj, { parseArgs: requireStreamToolArgs }));
      }
    } else {
      const respStatus = typeof data?.status === 'string' ? data.status : '';
      if (respStatus !== 'completed') {
        throw makeCodedError('stream-truncated', `Responses API response is not completed (status: ${respStatus || 'missing'})`);
      }
      ({ text, thinking, toolCalls, serverToolCalls, usage, responseId } = parseResponsesAgentOutput(data, { parseArgs: requireStreamToolArgs }));
    }
  } else if (protocol === 'anthropic') {
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const thinkingParts = [];
    let rawText = '';
    let hasToolUse = false;
    for (const block of blocks) {
      if (!block || typeof block !== 'object') continue;
      if (block.type === 'thinking') {
        if (typeof block.thinking === 'string') thinkingParts.push(block.thinking);
        else if (typeof block.text === 'string') thinkingParts.push(block.text);
      } else if (block.type === 'text' && typeof block.text === 'string') {
        rawText += block.text;
      } else if (block.type === 'tool_use') {
        hasToolUse = true;
      }
    }
    const split = splitInlineThinking(rawText);
    if (String(data?.stop_reason || '').toLowerCase() === 'max_tokens' && (split.text.trim() || hasToolUse)) {
      if (!(allowTruncatedText && !hasToolUse && split.text.trim())) {
        throw makeCodedError('stream-incomplete', 'Anthropic response truncated at max_tokens', { incompleteReason: 'max_tokens' });
      }
    }
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (block && typeof block === 'object' && block.type === 'tool_use' && typeof block.name === 'string' && block.name.trim()) {
        toolCalls.push({
          id: String(block.id || `toolu_${i + 1}`),
          name: block.name.trim(),
          arguments: requireStreamToolArgs(block.input)
        });
      }
    }
    serverToolCalls = parseAnthropicServerToolCalls(blocks);
    text = split.text;
    thinking = joinThinkingParts(...thinkingParts, split.inlineThinking);
    usage = parseAnthropicUsage(data?.usage);
    responseId = typeof data?.id === 'string' ? data.id : '';
  } else {
    const candidate = data?.candidates?.[0];
    const gemFinish = String(candidate?.finishReason ?? candidate?.finish_reason ?? '').toUpperCase();
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const thinkingParts = [];
    let rawText = '';
    let hasToolCall = false;
    for (const part of parts) {
      if (!part || typeof part !== 'object') continue;
      if (typeof part.text === 'string') {
        if (part.thought === true) thinkingParts.push(part.text);
        else rawText += part.text;
      } else if (isGeminiToolPart(part)) {
        hasToolCall = true;
      }
    }
    const split = splitInlineThinking(rawText);
    if (gemFinish === 'MALFORMED_FUNCTION_CALL') {
      throw makeCodedError('provider-error', gemFinish, { providerCode: 'malformed_tool_call' });
    }
    if (gemFinish === 'MAX_TOKENS' && (split.text.trim() || hasToolCall)) {
      if (!(allowTruncatedText && !hasToolCall && split.text.trim())) {
        throw makeCodedError('stream-incomplete', 'Gemini response truncated at MAX_TOKENS', { incompleteReason: 'MAX_TOKENS' });
      }
    }
    toolCalls = parseGeminiToolCalls(parts, messages);
    serverToolCalls = parseGeminiServerToolCalls(candidate);
    text = split.text;
    thinking = joinThinkingParts(...thinkingParts, split.inlineThinking);
    usage = {
      inputTokens: Number(data?.usageMetadata?.promptTokenCount) || 0,
      outputTokens: Number(data?.usageMetadata?.candidatesTokenCount) || 0,
      cachedInputTokens: Number(data?.usageMetadata?.cachedContentTokenCount) || 0
    };
    responseId = typeof data?.responseId === 'string' ? data.responseId : '';
  }

  const contextWindow = extractModelMetaFromEntries([data?.response, data])?.contextWindow;
  return { text, thinking, finishReason, toolCalls, serverToolCalls, usage, responseId, contextWindow };
}

async function parseAgentTurnSseStream({ protocol, messages, chunks, scoped, key, onDelta, onThinkingDelta }) {
  let contextWindow;
  let rawText = '';
  let streamThinking = '';
  let finishReason = '';
  let usage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  let responseId = '';
  let serverToolCalls = [];
  let didEmitTextDelta = false;
  let malformedFrames = 0;
  let protocolComplete = false;
  let streamDone = false;
  let chunkAt;
  let frameAt;
  let firstDecodeAt;
  let lastDecodeAt;
  const markDecode = () => {
    if (frameAt === undefined) return;
    firstDecodeAt ??= frameAt;
    lastDecodeAt = frameAt;
  };

  // OpenAI Chat streaming delta aggregation state
  const oaTools = [];
  const oaToolsByIndex = new Map();
  const oaToolsById = new Map();
  let oaLastTool = null;
  const oaAnnotations = [];
  const oaSearch = { search_results: [], citations: [] };

  // OpenAI Responses streaming aggregation state
  const respItemsById = new Map();
  const respItemsByCallId = new Map();
  const respItemsByIndex = new Map();
  const respItemOrder = [];
  let respCompletedParsed = null;

  // Anthropic streaming content block aggregation state
  const antBlocks = new Map();
  const antUsage = {};

  // Gemini streaming aggregation state
  const gemToolParts = [];
  const gemPartIndexesById = new Map();
  const gemGrounding = { webSearchQueries: new Set(), groundingChunks: [] };
  let gemPendingThoughtSig = '';

  const emitText = piece => {
    if (!piece) return;
    markDecode();
    didEmitTextDelta = true;
    rawText += piece;
    if (typeof onDelta === 'function') {
      try { onDelta(piece, rawText); } catch {}
    }
  };
  const emitThinking = piece => {
    if (!piece) return;
    markDecode();
    streamThinking += piece;
    if (typeof onThinkingDelta === 'function') {
      try { onThinkingDelta(piece, streamThinking); } catch {}
    }
  };

  const trackRespItem = (item, outputIndex, { claimIndex = false } = {}) => {
    if (!item || typeof item !== 'object') return null;
    const itemId = typeof item.id === 'string' ? item.id : '';
    const callId = String(item.call_id || '');
    const indexed = respItemsByIndex.get(outputIndex);
    // Index only helps locate an entry; mismatched known item/call IDs or types must stay isolated.
    let entry = [respItemsById.get(itemId), respItemsByCallId.get(callId), indexed].find(candidate => candidate
      && (!itemId || !candidate.id || itemId === candidate.id)
      && (!callId || !candidate.callId || callId === candidate.callId)
      && (!item.type || !candidate.type || item.type === candidate.type));
    const isNew = !entry;
    if (isNew) {
      entry = { id: '', callId: '', type: '', name: '', args: undefined, rawItem: null, confirmed: null };
      respItemOrder.push(entry);
    }
    if (itemId) entry.id = itemId;
    if (callId) entry.callId = callId;
    if (item.type) entry.type = String(item.type);
    if (typeof item.name === 'string' && item.name.trim()) entry.name = item.name.trim();
    if (item.arguments !== undefined && (item.arguments !== '' || entry.args === undefined)) {
      entry.args = item.arguments;
    }
    entry.rawItem = { ...entry.rawItem, ...item };
    if (entry.id) respItemsById.set(entry.id, entry);
    if (entry.callId) respItemsByCallId.set(entry.callId, entry);
    // Late frames for an existing item must not reclaim an output index already taken by a newer item.
    if (Number.isInteger(outputIndex) && (isNew || claimIndex || !indexed)) respItemsByIndex.set(outputIndex, entry);
    return entry;
  };

  const confirmRespCall = (entry, item, args) => {
    if (entry?.type !== 'function_call') return;
    // Omitted fields keep previously confirmed values; serialize object arguments so drafts cannot mutate them.
    const previous = entry.confirmed ?? entry;
    const rawArgs = args === undefined ? previous.args : args;
    entry.confirmed = Object.freeze({
      id: (typeof item.id === 'string' && item.id) || previous.id,
      callId: String(item.call_id || previous.callId),
      name: (typeof item.name === 'string' && item.name.trim()) || previous.name,
      args: typeof rawArgs === 'object' ? JSON.stringify(rawArgs) : rawArgs
    });
  };

  const handleSsePayload = (payload, eventType) => {
    const trimmed = payload.trim();
    if (!trimmed) return;
    if (trimmed === '[DONE]') {
      if (protocol === 'openai' || protocol === 'gemini') {
        protocolComplete = true;
        streamDone = true;
      }
      return;
    }
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      malformedFrames++;
      return;
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      malformedFrames++;
      return;
    }
    if (eventType === 'response.incomplete' || (!obj.type && eventType && eventType !== 'message')) {
      obj.type = eventType;
    }
    contextWindow = extractModelMetaFromEntries([obj.response, obj.message, obj])?.contextWindow ?? contextWindow;
    if (protocol === 'openai-responses') throwIfResponsesIncomplete(obj, key);
    const payloadErr = buildPayloadError(obj, key);
    if (payloadErr) throw payloadErr;

    if (protocol === 'openai') {
      if (typeof obj?.id === 'string' && obj.id) responseId = obj.id;
      if (obj?.usage && typeof obj.usage === 'object') {
        usage = {
          inputTokens: Number(obj.usage.prompt_tokens) || usage.inputTokens,
          outputTokens: Number(obj.usage.completion_tokens) || usage.outputTokens,
          cachedInputTokens: Number(obj.usage.prompt_tokens_details?.cached_tokens) || usage.cachedInputTokens
        };
      }
      const choice = obj?.choices?.[0];
      const delta = choice?.delta || choice?.message || {};
      for (const holder of [obj, choice, choice?.delta, choice?.message]) {
        if (Array.isArray(holder?.annotations)) oaAnnotations.push(...holder.annotations);
        if (Array.isArray(holder?.search_results)) oaSearch.search_results.push(...holder.search_results);
        if (Array.isArray(holder?.citations)) oaSearch.citations.push(...holder.citations);
      }
      if (!choice || typeof choice !== 'object') return;
      if (typeof choice.finish_reason === 'string' && choice.finish_reason.trim()) {
        finishReason = sanitizeErrorText(choice.finish_reason, key);
        if (choice.finish_reason.trim().toLowerCase() === 'length') {
          throw makeCodedError('stream-incomplete', 'OpenAI Chat stream truncated at length', { incompleteReason: 'length' });
        }
        protocolComplete = true;
      }
      if (typeof delta.reasoning_content === 'string') emitThinking(delta.reasoning_content);
      if (typeof delta.reasoning === 'string') emitThinking(delta.reasoning);
      if (Array.isArray(delta.content)) {
        for (const part of delta.content) {
          if (!part || typeof part !== 'object') continue;
          if (part.type === 'reasoning' || part.type === 'thinking' || part.thought === true) {
            if (typeof part.thinking === 'string') emitThinking(part.thinking);
            else if (typeof part.text === 'string') emitThinking(part.text);
          } else if (typeof part.text === 'string') {
            emitText(part.text);
          }
        }
      } else {
        const piece = extractOpenAiContent(delta.content ?? choice.text ?? '');
        if (piece) emitText(piece);
      }
      const deltaCalls = Array.isArray(delta.tool_calls) && delta.tool_calls.length
        ? delta.tool_calls
        : (delta.function_call ? [{ index: 0, function: delta.function_call }] : []);
      for (const tc of deltaCalls) {
        if (!tc || typeof tc !== 'object') continue;
        const index = Number.isInteger(tc.index) && tc.index >= 0 ? tc.index : undefined;
        const id = typeof tc.id === 'string' ? tc.id.trim() : '';
        const indexed = oaToolsByIndex.get(index);
        let entry = (id && oaToolsById.get(id)) || (indexed && (!id || !indexed.id || indexed.id === id) ? indexed : null);
        if (!entry && !id && index === undefined) entry = oaLastTool;
        if (!entry) {
          entry = { id: '', name: '', args: '', index };
          oaTools.push(entry);
        }
        if (index !== undefined) {
          entry.index = index;
          oaToolsByIndex.set(index, entry);
        }
        if (id) {
          entry.id = id;
          oaToolsById.set(id, entry);
        }
        oaLastTool = entry;
        const fn = tc.function;
        if (fn?.name || (typeof fn?.arguments === 'string' ? fn.arguments.length : fn?.arguments)) markDecode();
        if (typeof fn?.name === 'string' && fn.name && entry.name !== fn.name) entry.name += fn.name;
        if (fn?.arguments !== undefined) {
          entry.args = typeof entry.args === 'string' && typeof fn.arguments === 'string'
            ? entry.args + fn.arguments
            : fn.arguments;
        }
      }
      return;
    }

    if (protocol === 'openai-responses') {
      const evType = String(obj?.type || '');
      if (obj?.response?.id && typeof obj.response.id === 'string') {
        responseId = obj.response.id;
      }
      if (evType === 'response.output_text.delta' && typeof obj.delta === 'string') {
        emitText(obj.delta);
      } else if (
        (evType === 'response.reasoning_summary_text.delta' || evType === 'response.reasoning_text.delta')
        && typeof obj.delta === 'string'
      ) {
        emitThinking(obj.delta);
      } else if (evType === 'response.output_item.added' && obj.item) {
        trackRespItem(obj.item, obj.output_index, { claimIndex: true });
      } else if (evType === 'response.function_call_arguments.delta' && typeof obj.delta === 'string') {
        const item = { id: obj.item_id, call_id: obj.call_id, type: 'function_call', name: obj.name };
        const entry = trackRespItem(item, obj.output_index);
        if (entry.args === undefined || typeof entry.args === 'string') {
          if (obj.delta) markDecode();
          entry.args = (entry.args ?? '') + obj.delta;
        }
      } else if (evType === 'response.function_call_arguments.done' && obj.arguments !== undefined) {
        const item = { id: obj.item_id, call_id: obj.call_id, type: 'function_call', name: obj.name, arguments: obj.arguments };
        confirmRespCall(trackRespItem(item, obj.output_index), item, item.arguments);
      } else if (evType === 'response.output_item.done' && obj.item) {
        const item = obj.item;
        confirmRespCall(trackRespItem(item, obj.output_index), item, item.arguments === '' ? undefined : item.arguments);
      } else if (evType === 'response.completed' || !evType || evType === 'response') {
        const respObj = obj.response && typeof obj.response === 'object' ? obj.response : obj;
        const respStatus = typeof respObj?.status === 'string' ? respObj.status.trim().toLowerCase() : '';
        // Bare full Responses snapshots must explicitly have status === 'completed'; ignore in_progress/queued/stateless intermediates.
        if (evType !== 'response.completed' && respStatus !== 'completed') {
          return;
        }
        if (evType === 'response.completed' && respStatus && respStatus !== 'completed') {
          return;
        }
        respCompletedParsed = parseResponsesAgentOutput(respObj, { parseArgs: requireStreamToolArgs });
        if (respCompletedParsed.responseId) responseId = respCompletedParsed.responseId;
        usage = respCompletedParsed.usage;
        finishReason = extractFinishReason('openai-responses', respObj, key) || finishReason;
        protocolComplete = true;
        streamDone = true;
      }
      return;
    }

    if (protocol === 'anthropic') {
      const evType = String(obj?.type || '');
      if (evType === 'message_start' && obj.message) {
        if (typeof obj.message.id === 'string') responseId = obj.message.id;
        Object.assign(antUsage, obj.message.usage);
      } else if (evType === 'content_block_start' && obj.content_block) {
        const idx = Number.isInteger(obj.index) ? obj.index : antBlocks.size;
        const blk = { ...obj.content_block, _jsonBuf: '', _closed: false };
        if ((blk.type === 'tool_use' || blk.type === 'server_tool_use') && blk.name) markDecode();
        antBlocks.set(idx, blk);
        if (blk.type === 'text' && typeof blk.text === 'string' && blk.text) emitText(blk.text);
        if (blk.type === 'thinking' && typeof blk.thinking === 'string' && blk.thinking) emitThinking(blk.thinking);
      } else if (evType === 'content_block_delta' && obj.delta) {
        const idx = Number.isInteger(obj.index) ? obj.index : Math.max(0, antBlocks.size - 1);
        const blk = antBlocks.get(idx);
        if (obj.delta.type === 'text_delta' && typeof obj.delta.text === 'string') {
          emitText(obj.delta.text);
        } else if (obj.delta.type === 'thinking_delta' && typeof obj.delta.thinking === 'string') {
          emitThinking(obj.delta.thinking);
        } else if (obj.delta.type === 'input_json_delta' && typeof obj.delta.partial_json === 'string' && blk) {
          if (obj.delta.partial_json) markDecode();
          blk._jsonBuf += obj.delta.partial_json;
        } else if (obj.delta.type === 'citations_delta' && obj.delta.citation && blk?.type === 'text') {
          if (!Array.isArray(blk.citations)) blk.citations = [];
          blk.citations.push(obj.delta.citation);
        }
      } else if (evType === 'content_block_stop') {
        const idx = Number.isInteger(obj.index) ? obj.index : -1;
        const blk = antBlocks.get(idx);
        if (blk) blk._closed = true;
      } else if (evType === 'message_delta') {
        Object.assign(antUsage, obj.usage);
        if (typeof obj.delta?.stop_reason === 'string' && obj.delta.stop_reason.trim()) {
          finishReason = sanitizeErrorText(obj.delta.stop_reason, key);
          if (obj.delta.stop_reason.trim().toLowerCase() === 'max_tokens') {
            throw makeCodedError('stream-incomplete', 'Anthropic stream truncated at max_tokens', { incompleteReason: 'max_tokens' });
          }
          protocolComplete = true;
        }
      } else if (evType === 'message_stop') {
        protocolComplete = true;
        streamDone = true;
      }
      return;
    }

    // gemini
    if (typeof obj?.responseId === 'string' && obj.responseId) responseId = obj.responseId;
    if (obj?.usageMetadata) {
      // Gemini usageMetadata carries cumulative totals on each frame; overwrite with latest.
      usage = {
        inputTokens: Number(obj.usageMetadata.promptTokenCount) || usage.inputTokens,
        outputTokens: Number(obj.usageMetadata.candidatesTokenCount) || usage.outputTokens,
        cachedInputTokens: Number(obj.usageMetadata.cachedContentTokenCount) || usage.cachedInputTokens
      };
    }
    if (typeof obj?.promptFeedback?.blockReason === 'string' && obj.promptFeedback.blockReason.trim()) {
      finishReason = sanitizeErrorText(obj.promptFeedback.blockReason, key);
    }
    const candidate = obj?.candidates?.[0];
    if (!candidate || typeof candidate !== 'object') return;
    const rawGemFinish = candidate.finishReason ?? candidate.finish_reason;
    if (typeof rawGemFinish === 'string' && rawGemFinish.trim()) {
      finishReason = sanitizeErrorText(rawGemFinish, key);
      if (rawGemFinish.trim().toUpperCase() === 'MALFORMED_FUNCTION_CALL') {
        throw makeCodedError('provider-error', 'MALFORMED_FUNCTION_CALL', { providerCode: 'malformed_tool_call' });
      }
      if (rawGemFinish.trim().toUpperCase() === 'MAX_TOKENS') {
        throw makeCodedError('stream-incomplete', 'Gemini stream truncated at MAX_TOKENS', { incompleteReason: 'MAX_TOKENS' });
      }
      protocolComplete = true;
    }
    const grounding = candidate.groundingMetadata ?? candidate.grounding_metadata;
    const queries = grounding?.webSearchQueries ?? grounding?.web_search_queries;
    const groundingChunks = grounding?.groundingChunks ?? grounding?.grounding_chunks;
    if (Array.isArray(queries)) {
      for (const query of queries) {
        if (typeof query === 'string' && query.trim()) gemGrounding.webSearchQueries.add(query.trim());
      }
    }
    if (Array.isArray(groundingChunks)) gemGrounding.groundingChunks.push(...groundingChunks);
    const parts = candidate.content?.parts;
    if (Array.isArray(parts)) {
      const frameCalls = [];
      for (const part of parts) {
        if (!part || typeof part !== 'object') continue;
        const partSig = extractThoughtSignature(part);
        if (part.thought === true) {
          if (typeof part.text === 'string') emitThinking(part.text);
          if (partSig) gemPendingThoughtSig = partSig;
        } else if (typeof part.text === 'string') {
          emitText(part.text);
          if (partSig) gemPendingThoughtSig = partSig;
        } else if (isGeminiToolPart(part)) {
          markDecode();
          const effectiveSig = partSig || gemPendingThoughtSig;
          gemPendingThoughtSig = '';
          const call = part.functionCall;
          const id = String(call.id || '').trim();
          const name = typeof call.name === 'string' ? call.name.trim() : '';
          const normalizedPart = effectiveSig && !partSig
            ? { ...part, thoughtSignature: effectiveSig }
            : part;
          frameCalls.push({ part: normalizedPart, id, name, index: undefined });
        }
      }

      const frameUsedIndexes = new Set();
      const assignSlot = entry => {
        const { id, name } = entry;
        const indexes = gemPartIndexesById.get(id);
        if (!indexes) return;
        let fallbackIndex;
        for (const index of indexes) {
          if (frameUsedIndexes.has(index)) continue;
          const previousName = gemToolParts[index].functionCall.name;
          const slotName = typeof previousName === 'string' ? previousName.trim() : '';
          if (slotName === name) {
            entry.index = index;
            break;
          }
          if (!name || !slotName) fallbackIndex ??= index;
        }
        entry.index ??= fallbackIndex;
        if (entry.index !== undefined) frameUsedIndexes.add(entry.index);
      };
      // Assign named calls first, matching same-name slots before falling back to unnamed slots.
      for (const entry of frameCalls) {
        if (entry.name) assignSlot(entry);
      }
      // Assign unnamed calls second, preferring unnamed slots then the first unused slot.
      for (const entry of frameCalls) {
        if (!entry.name) assignSlot(entry);
      }

      // Preserve existing slot order; append unmatched calls in frame order.
      for (const { part, id, name, index } of frameCalls) {
        if (index === undefined) {
          if (id) {
            const indexes = gemPartIndexesById.get(id) ?? [];
            indexes.push(gemToolParts.length);
            gemPartIndexesById.set(id, indexes);
          }
          gemToolParts.push(part);
        } else {
          const previous = gemToolParts[index];
          const sig = extractThoughtSignature(part) || extractThoughtSignature(previous);
          gemToolParts[index] = {
            functionCall: { ...previous.functionCall, ...part.functionCall, name: name || previous.functionCall.name },
            ...(sig ? { thoughtSignature: sig } : {})
          };
        }
      }
    }
  };

  let lineBuf = '';
  let dataLines = [];
  let eventType = '';
  const flushEvent = () => {
    const type = eventType;
    eventType = '';
    if (!dataLines.length) return;
    const payload = dataLines.join('\n');
    dataLines = [];
    try { handleSsePayload(payload, type); }
    finally { frameAt = undefined; }
  };
  const processSseLine = line => {
    if (line === '') {
      flushEvent();
      return;
    }
    if (line.startsWith(':')) return;
    if (line.startsWith('event:')) {
      if (dataLines.length) flushEvent();
      eventType = line.slice(6).trim();
      return;
    }
    if (line.startsWith('data:')) {
      const value = line.slice(5).replace(/^ /, '');
      if (dataLines.length === 1 && (value === '[DONE]' || value.startsWith('{'))) {
        const prev = dataLines[0].trim();
        if (prev === '[DONE]' || (prev.startsWith('{') && prev.endsWith('}'))) flushEvent();
      }
      dataLines.push(value);
      frameAt = chunkAt;
    }
  };

  // Throwing during frame processing closes the iterator, cancelling reads and releasing locks.
  for await (const chunk of chunks) {
    chunkAt = performance.now();
    scoped.touch?.();
    lineBuf += chunk;
    const lines = lineBuf.split(/\r?\n/);
    lineBuf = lines.pop() ?? '';
    for (const line of lines) {
      if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
      processSseLine(line);
      if (streamDone) break;
    }
    if (streamDone) break;
  }

  if (!streamDone) {
    if (lineBuf) processSseLine(lineBuf);
    flushEvent();
  }

  if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
  if (protocol === 'anthropic') {
    const toolBlocks = [...antBlocks.values()].filter(blk => blk.type === 'tool_use');
    if (toolBlocks.some(blk => !blk._closed)) protocolComplete = false;
  }
  if (!protocolComplete || malformedFrames > 0) {
    const detail = malformedFrames > 0 ? `${malformedFrames} malformed SSE frame(s)` : 'missing protocol termination';
    throw makeCodedError('stream-truncated', `Incomplete ${protocol} stream: ${detail}`, { malformedFrames });
  }

  let toolCalls = [];
  if (protocol === 'openai') {
    toolCalls = oaTools
      .sort((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity))
      .map((tc, idx) => ({
        id: tc.id || `call_${idx + 1}`,
        name: tc.name.trim(),
        arguments: requireStreamToolArgs(tc.args)
      }))
      .filter(tc => tc.name);
    serverToolCalls = parseOpenAiChatServerToolCalls({ message: { annotations: oaAnnotations } }, oaSearch);
  } else if (protocol === 'openai-responses') {
    if (respCompletedParsed) {
      toolCalls = respCompletedParsed.toolCalls;
      // When the terminal packet omits output or supplies an empty array, recover only confirmed call snapshots.
      const { outputItemCount } = respCompletedParsed;
      if (outputItemCount === undefined || outputItemCount === 0) {
        toolCalls = respItemOrder
          .map(entry => entry.confirmed)
          .filter(Boolean)
          .map((item, idx) => ({
            id: item.callId || item.id || `call_${idx + 1}`,
            name: item.name,
            arguments: requireStreamToolArgs(item.args)
          }))
          .filter(item => item.name);
      }
      serverToolCalls = respCompletedParsed.serverToolCalls;
      if (!serverToolCalls.length && respItemOrder.length) {
        const output = respItemOrder.map(entry => entry.rawItem).filter(Boolean);
        ({ serverToolCalls } = parseResponsesAgentOutput({ output }, { includeToolCalls: false }));
      }
    }
  } else if (protocol === 'anthropic') {
    const orderedBlocks = [...antBlocks.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
    for (let i = 0; i < orderedBlocks.length; i++) {
      const blk = orderedBlocks[i];
      if (blk.type === 'tool_use') {
        const inputObj = requireStreamToolArgs(blk._jsonBuf || blk.input);
        if (typeof blk.name !== 'string' || !blk.name.trim()) continue;
        toolCalls.push({
          id: String(blk.id || `toolu_${i + 1}`),
          name: blk.name.trim(),
          arguments: inputObj
        });
      } else if (blk.type === 'server_tool_use' && blk._closed && blk._jsonBuf.trim()) {
        blk.input = requireStreamToolArgs(blk._jsonBuf);
      }
    }
    usage = parseAnthropicUsage(antUsage);
    serverToolCalls = parseAnthropicServerToolCalls(orderedBlocks);
  } else {
    toolCalls = parseGeminiToolCalls(gemToolParts, messages);
    serverToolCalls = parseGeminiServerToolCalls({
      groundingMetadata: { ...gemGrounding, webSearchQueries: [...gemGrounding.webSearchQueries] }
    });
  }

  const split = splitInlineThinking(rawText);
  let text = split.text;
  let thinking = joinThinkingParts(streamThinking, split.inlineThinking);
  // Explicit terminal fields can replace/clear drafts; only emit suffix deltas that extend what was already emitted.
  if (respCompletedParsed?.hasText) {
    text = respCompletedParsed.text;
    if (text.length > rawText.length && text.startsWith(rawText)) emitText(text.slice(rawText.length));
  }
  if (respCompletedParsed?.hasThinking) {
    thinking = respCompletedParsed.thinking;
    if (thinking.length > streamThinking.length && thinking.startsWith(streamThinking)) {
      emitThinking(thinking.slice(streamThinking.length));
    }
  }
  // One or coalesced fragments have no measurable decode span; do not substitute TTFT wall time.
  const generationDurationMs = lastDecodeAt > firstDecodeAt ? lastDecodeAt - firstDecodeAt : null;
  return { text, thinking, finishReason, toolCalls, serverToolCalls, usage, responseId, contextWindow, didEmitTextDelta, generationDurationMs };
}

async function sniffAgentTurnBody(chunks, scoped) {
  const prefix = [];
  let scanned = 0;
  let isJson = false;
  // Inspect only a bounded prefix and replay it so the response body is read once.
  while (scanned < 1024) {
    const { done, value } = await chunks.next();
    if (done) break;
    scoped.touch?.();
    prefix.push(value);
    const sample = value.slice(0, 1024 - scanned);
    scanned += sample.length;
    const first = /\S/.exec(sample);
    if (first) {
      isJson = first[0] === '{';
      break;
    }
  }
  return {
    isJson,
    async *[Symbol.asyncIterator]() {
      yield* prefix;
      yield* chunks;
    }
  };
}

export async function completeAgentTurn({
  provider,
  protocol,
  baseUrl,
  apiKey = '',
  model,
  system = '',
  systemPrompt = '',
  messages = [],
  tools = [],
  maxTokens,
  chatOutputTokenField,
  temperature,
  reasoningEffort,
  modelMeta,
  enableProviderWebSearch = false,
  enablePromptCache = true,
  promptCacheKey,
  openCodeSessionId,
  allowTruncatedText = false,
  providerFallbacks = {},
  stream = true,
  signal,
  home,
  env,
  fetcher,
  timeoutMs = 300000,
  firstByteTimeoutMs = 300000,
  idleTimeoutMs = 180000,
  onDelta,
  onThinkingDelta
} = {}) {
  const SAFE_TRANSPORT_CODE_RE = /^(?:UND_ERR_[A-Z0-9_]+|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH)$/i;
  const extractTransportCode = err => {
    for (const candidate of [err?.transportCode, err?.cause?.code, err?.code]) {
      if (typeof candidate === 'string' && SAFE_TRANSPORT_CODE_RE.test(candidate.trim())) {
        return candidate.trim();
      }
    }
    return undefined;
  };
  const fail = (code, error, meta = {}) => {
    const { status, providerCode, providerParam, retryAfterMs, incompleteReason, malformedFrames } = meta || {};
    const transportCode = extractTransportCode(meta);
    return {
      ok: false,
      code,
      ...(status !== undefined ? { status } : {}),
      ...(providerCode !== undefined ? { providerCode } : {}),
      ...(providerParam !== undefined ? { providerParam } : {}),
      ...(transportCode !== undefined ? { transportCode } : {}),
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      ...(incompleteReason !== undefined ? { incompleteReason } : {}),
      ...(malformedFrames !== undefined ? { malformedFrames } : {}),
      error,
      text: '',
      thinking: '',
      toolCalls: [],
      serverToolCalls: [],
      usage: { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 },
      rawAssistantMessage: null,
      responseId: ''
    };
  };

  const endpoint = validateAiEndpoint({ provider, protocol, baseUrl, apiKey });
  if (!endpoint.ok) {
    return fail(endpoint.code, endpoint.error);
  }

  const trimmedModel = typeof model === 'string' ? model.trim() : '';
  if (!trimmedModel) {
    return fail('model-required', 'Model name is required');
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    return fail('messages-required', 'Messages must be a non-empty array');
  }

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const fetchFn = resolveFetcher({
    fetcher, home, env, protocol: endpoint.protocol, openCodeSessionId
  });
  const effectiveIdleMs = clampTimeoutMs(idleTimeoutMs, timeoutMs);
  const effectiveFirstByteMs = clampTimeoutMs(firstByteTimeoutMs ?? idleTimeoutMs, timeoutMs);
  const scoped = createScopedSignal(signal, timeoutMs, { idleTimeoutMs: effectiveIdleMs, firstByteTimeoutMs: effectiveFirstByteMs });
  const effectiveSystem = systemPrompt || system || '';
  const effectivePromptCacheKey = enablePromptCache
    ? openAiPromptCacheKey(endpoint, trimmedModel, promptCacheKey, typeof effectiveSystem === 'string' ? effectiveSystem.trim() : '')
    : '';
  const deadline = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Date.now() + timeoutMs : 0;

  try {
    let activeWebSearch = Boolean(enableProviderWebSearch) && !providerFallbacks.disableWebSearch
      && !isProviderWebSearchUnsupported(endpoint, trimmedModel);
    let activeStream = stream !== false && !providerFallbacks.omitStream;
    let activeTemperature = temperature;
    let pendingWebSearchNegativeCache = Boolean(providerFallbacks.disableWebSearch);
    let parsedResult = null;

    while (true) {
      if (scoped.signal.aborted) {
        throw createAbortError(scoped.signal.reason);
      }
      const attemptRemainingMs = deadline ? Math.max(1, deadline - Date.now()) : Infinity;
      // Proxy socket timeouts must not trip earlier than the first-byte or idle budget.
      const socketBudgetMs = Math.max(effectiveFirstByteMs, effectiveIdleMs);
      const socketTimeoutMs = socketBudgetMs ? Math.min(attemptRemainingMs, socketBudgetMs) : timeoutMs;
      let lastReqWebSearchAttached = false;
      let httpAttemptStartedAt;
      try {
        const res = await fetchWithTemperatureRetry({
          temperature: activeTemperature,
          providerFallbacks,
          reasoningEffort: calibrateModelReasoningEffort(trimmedModel, reasoningEffort, modelMeta),
          modelMeta,
          maxTokens,
          chatOutputTokenField,
          allowTokenFieldRetry: chatOutputTokenField === undefined,
          fetchFn,
          scoped,
          timeoutMs: socketTimeoutMs,
          key,
          endpoint,
          model: trimmedModel,
          fetcher,
          promptCacheKey: effectivePromptCacheKey,
          onAttemptStart: at => { httpAttemptStartedAt = at; },
          onTemperatureOmitted: () => {
            activeTemperature = undefined;
          },
          buildRequest: ({ temperature: reqTemp, promptCacheKey: reqCacheKey, reasoningEffort: reqEffort, maxTokens: reqMaxTokens, chatOutputTokenField: reqTokenField }) => {
            const built = buildAgentTurnRequest({
              endpoint,
              model: trimmedModel,
              systemPrompt: effectiveSystem,
              messages,
              tools,
              apiKey: key,
              maxTokens: reqMaxTokens,
              chatOutputTokenField: reqTokenField,
              temperature: reqTemp,
              reasoningEffort: reqEffort,
              modelMeta,
              enableProviderWebSearch: activeWebSearch,
              enablePromptCache: Boolean(reqCacheKey),
              promptCacheKey: reqCacheKey,
              stream: activeStream,
              omitStreamField: Boolean(providerFallbacks.omitStream),
              omitStreamOptions: Boolean(providerFallbacks.omitStreamOptions)
            });
            lastReqWebSearchAttached = Boolean(built.webSearchAttached);
            return built;
          }
        });

        const contentType = getHeaderValue(res.headers, 'content-type').split(';', 1)[0].trim().toLowerCase();
        const parseJson = data => {
          const payloadErr = buildPayloadError(data, key);
          if (payloadErr) throw payloadErr;
          const generationDurationMs = performance.now() - httpAttemptStartedAt;
          return { ...parseAgentTurnJsonData(endpoint.protocol, data, messages, key, { allowTruncatedText: Boolean(allowTruncatedText) }), generationDurationMs };
        };
        if (!activeStream || contentType === 'application/json') {
          parsedResult = parseJson(await readJsonPayload(res, scoped));
        } else {
          const chunks = iterateDecodedChunks(res, scoped.signal);
          try {
            const sniffed = contentType === 'text/event-stream' ? null : await sniffAgentTurnBody(chunks, scoped);
            if (sniffed?.isJson) {
              parsedResult = parseJson(await readDecodedJson(sniffed, scoped));
            } else {
              parsedResult = await parseAgentTurnSseStream({
                protocol: endpoint.protocol,
                messages,
                chunks: sniffed ?? chunks,
                scoped,
                key,
                onDelta,
                onThinkingDelta
              });
            }
          } finally {
            await chunks.return();
          }
        }
        // Only write the 10-minute negative cache after the web-search-omitted retry succeeds, avoiding unrelated 400s poisoning the cache.
        if (pendingWebSearchNegativeCache) {
          markProviderWebSearchUnsupported(endpoint, trimmedModel);
          pendingWebSearchNegativeCache = false;
        }
        break;
      } catch (attemptErr) {
        if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
        // Decoding a generated call is not a stream or web search capability rejection.
        if (isOutputParameterError(attemptErr) || isContextOverflow(attemptErr) || isMalformedToolCallError(attemptErr)) throw attemptErr;
        const status = Number(attemptErr?.status) || 0;
        const rejection = `${attemptErr?.message || ''} ${attemptErr?.providerCode || ''}`;
        if (activeStream && endpoint.protocol === 'openai' && !providerFallbacks.omitStreamOptions
          && (attemptErr?.streamOptionsRejected || isStreamOptionsRejection(status, rejection))) {
          providerFallbacks.omitStreamOptions = true;
          continue;
        }
        const canFallbackStream = activeStream
          && (attemptErr?.streamRejected || isStreamRejection(status, rejection));
        if (canFallbackStream) {
          activeStream = false;
          providerFallbacks.omitStream = true;
          continue;
        }
        const canFallbackWebSearch = activeWebSearch
          && lastReqWebSearchAttached
          && WEB_SEARCH_FALLBACK_STATUSES.has(status);
        if (canFallbackWebSearch) {
          pendingWebSearchNegativeCache = true;
          activeWebSearch = false;
          providerFallbacks.disableWebSearch = true;
          continue;
        }
        throw attemptErr;
      }
    }

    const { text, thinking, finishReason, toolCalls, serverToolCalls, usage, responseId, contextWindow, didEmitTextDelta, generationDurationMs } = parsedResult;

    if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
    if (!didEmitTextDelta && text && typeof onDelta === 'function') {
      onDelta(text, text);
    }

    const rawAssistantMessage = {
      role: 'assistant',
      content: text,
      ...(toolCalls.length ? { toolCalls } : {})
    };

    if (scoped.signal.aborted) throw createAbortError(scoped.signal.reason);
    return {
      ok: true,
      text,
      thinking,
      ...(finishReason ? { finishReason } : {}),
      toolCalls,
      serverToolCalls,
      usage,
      generationDurationMs: generationDurationMs > 0 ? generationDurationMs : null,
      speedTps: generationDurationMs > 0 && usage?.outputTokens > 0
        ? Math.round(usage.outputTokens * 10_000 / generationDurationMs) / 10 : null,
      rawAssistantMessage,
      ...(contextWindow ? { contextWindow } : {}),
      responseId
    };
  } catch (err) {
    if (scoped.signal.aborted) {
      const reason = scoped.signal.reason;
      const code = reason?.name === 'TimeoutError' ? 'TIMEOUT' : 'ABORT_ERR';
      return fail(code, sanitizeErrorText(reason || err, key));
    }
    return fail(
      err?.code || (err?.name === 'AbortError' ? 'ABORT_ERR' : 'request-failed'),
      sanitizeErrorText(err, key),
      err
    );
  } finally {
    scoped.cleanup();
  }
}
