// Keep the function self-contained so the native host can inject the same rules into the renderer.
export function redactSensitiveText(raw) {
  if (typeof raw !== 'string' || !raw) return '';
  const PRIVATE_KEY_RE = /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/gi;
  const BEARER_RE = /\bBearer[ \t]+[A-Za-z0-9._~+/=-]+/gi;
  const BASIC_AUTH_RE = /(\bAuthorization["']?[ \t]*[:=][ \t]*["']?Basic[ \t]+)[A-Za-z0-9+/=]+/gi;
  const JWT_RE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
  const TOKEN_RE = /(?:\b(?:sk|rk)_live_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|\bglpat-[A-Za-z0-9_-]{16,}(?:\.[0-9A-Za-z_-]+)*|\b(?:hf|npm|gsk)_[A-Za-z0-9]{30,}|\bpypi-AgE[A-Za-z0-9_-]{16,}|\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{16,}|(?:AKIA|ASIA)[0-9A-Z]{16})/g;
  const CREDENTIAL_URL_RE = /(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi;
  const CREDENTIAL_VALUE_RE = /((?:\b|(?<=_))(?:api[_-]?key|(?:access|refresh|auth|id)[_-]?token|client[_-]?secret|secret[_-]?(?:access[_-]?)?key|private[_-]?key|password|passwd|token|secret)["']?[ \t]*[:=][ \t]*)(?:Bearer[ \t]+)?("(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|[^\s"'`,;\[\]{}<>]+)/gi;
  return raw
    .replace(PRIVATE_KEY_RE, '[REDACTED_PRIVATE_KEY]')
    .replace(CREDENTIAL_VALUE_RE, '$1[REDACTED]')
    .replace(CREDENTIAL_URL_RE, '$1[REDACTED]@')
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(BASIC_AUTH_RE, '$1[REDACTED]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(TOKEN_RE, '[REDACTED_SECRET]');
}
