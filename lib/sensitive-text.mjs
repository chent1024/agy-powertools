// Keep the function self-contained so the native host can inject the same rules into the renderer.
export function redactSensitiveText(raw) {
  if (typeof raw !== 'string' || !raw) return '';
  const PRIVATE_KEY_RE = /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/gi;
  const BEARER_RE = /\bBearer[ \t]+[A-Za-z0-9._~+/=-]+/gi;
  const BASIC_AUTH_RE = /(\bAuthorization(?:\\*["'])?[ \t]*[:=][ \t]*(?:\\*["'])?Basic[ \t]+)[A-Za-z0-9+/=]+/gi;
  const AUTH_SCHEME_RE = /(\bAuthorization(?:\\*["'])?[ \t]*[:=][ \t]*(?:\\*["'])?(?:Token|ApiKey|API-Key|HMAC|Negotiate|NTLM)[ \t]+)[^\s"'\\]+/gi;
  const DIGEST_AUTH_RE = /(\bAuthorization(?:\\*["'])?[ \t]*[:=][ \t]*(?:\\*["'])?Digest[ \t]+)((?:[\w-]+=(?:\\*"[^"\r\n]*"|\\*'[^'\r\n]*'|[^\s,"'\\]*)[ \t]*,?[ \t]*)+)/gi;
  // A quote directly after "=" belongs to the cookie value. Any other quote or backslash ends the header.
  const COOKIE_RE = /(\b(?:Set-)?Cookie(?:\\*["'])?[ \t]*[:=][ \t]*(?:\\*["'])?)([^\r\n"'\\]*(?:(?<==)\\*"(?:[^ \t";\r\n\\][^";\r\n\\]*)?\\*"[^\r\n"'\\]*)*)/gi;
  const CURL_COOKIE_RE = /((?<=\s)(?:-b|--cookie)(?:[ \t]+|=)(?:[$^]?["'])?)([^\r\n"'\\]*(?:(?<==)\\*"(?:[^ \t";\r\n\\][^";\r\n\\]*)?\\*"[^\r\n"'\\]*)*)/g;
  const redactCookies = (_, prefix, header) => prefix + header.split(';').map(part => {
    const at = part.indexOf('=');
    if (at < 0 || !/^\s*[\w!#$%&*+.^|~-]+$/.test(part.slice(0, at))) return part;
    return part.slice(0, at + 1) + part.slice(at + 1).replace(/^(?:\\*"(?:[^ \t";\r\n\\][^";\r\n\\]*)?\\*"|\S+)/, '[REDACTED]');
  }).join(';');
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
    .replace(AUTH_SCHEME_RE, '$1[REDACTED]')
    .replace(DIGEST_AUTH_RE, (_, prefix, params) => prefix + params.replace(/=(?:\\*"[^"\r\n]*"|\\*'[^'\r\n]*'|[^\s,"'\\]*)/g, '=[REDACTED]'))
    .replace(COOKIE_RE, redactCookies)
    .replace(CURL_COOKIE_RE, (match, prefix, header) => /\bcurl\b/i.test(raw) ? redactCookies(match, prefix, header) : match)
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(TOKEN_RE, '[REDACTED_SECRET]');
}
