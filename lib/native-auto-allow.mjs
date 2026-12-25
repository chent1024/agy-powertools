// Opt-in auto-allow for Antigravity command and subagent permission prompts.
// Bundled into the native renderer via lib/native-host.mjs (keep pure `export function` declarations only).

const AUTO_ALLOW_POWERTOOLS_SELECTOR = [
  '[data-agy-powertools-root]',
  '[data-agy-management-page]',
  '[data-agy-beta-root]',
  '[data-agy-editor-slot]',
  '[data-testid="agy-powertools-page"]',
  '[data-testid="agy-subagent-workspace"]',
  '[data-testid="agy-external-permission-popover"]',
  '[data-testid="agy-account-switch-dialog"]',
  '[data-testid="agy-add-account-dialog"]',
  '[data-testid="agy-multi-account-risk-dialog"]',
  '.pt-page',
  '.pt-card',
  '.pt-modal',
  '.pt-dialog',
  '.pt-bubble-panel',
  '.pt-popover',
  '.pt-tip-pop',
  '.pt-panel',
  '.pt-drawer',
  '.pt-ov-sec',
  '.pt-ext-aux-root',
  '.pt-ext-aux-w'
].join(',');

const AUTO_ALLOW_EXCLUDED_SELECTOR = [
  AUTO_ALLOW_POWERTOOLS_SELECTOR,
  '[data-testid="agent-response"]',
  '[data-testid="planner-response-text"]',
  '[data-testid="user-input-step"]',
  '[data-markdown-root]',
  'pre',
  'code',
  'kbd',
  'samp',
  '[contenteditable]',
  '.monaco-editor',
  '.monaco-diff-editor',
  '.view-lines',
  '.cm-editor',
  '.cm-content',
  '.xterm',
  '.code-block',
  '.shiki',
  '.hljs'
].join(',');

const AUTO_ALLOW_NON_PROMPT_CHROME_SELECTOR = [
  'nav',
  'aside',
  'header',
  '[role="navigation"]',
  '[role="tablist"]',
  '[role="radiogroup"]',
  '[role="listbox"]',
  '[role="menubar"]',
  '[role="menu"]',
  '.surface-composer-card',
  '.agy-composer-footer'
].join(',');

const AUTO_ALLOW_OPTION_SELECTOR = 'button,[role="radio"],[role="option"],[role="menuitemradio"],[role="button"],label,[tabindex="0"]';
const AUTO_ALLOW_BUTTON_SELECTOR = 'button,[role="button"]';
const AUTO_ALLOW_HEADING_SELECTOR = 'h1,h2,h3,h4,[role="heading"]';

const AUTO_ALLOW_PT_CLASS_RE = /^pt-[a-z][a-z0-9-]*$/;
const AUTO_ALLOW_TAILWIND_PT_RE = /^pt-(?:px|auto|safe|none|full|screen|min|max|fit)$/;

const AUTO_ALLOW_SUBMIT_RE = /^(?:submit|提交)(?:\s*[↵↩⏎])?$/i;
const AUTO_ALLOW_SKIP_RE = /^(?:skip|跳过|跳過)$/i;

// Permanent / global rules take strict precedence and are never auto-selected.
const AUTO_ALLOW_PERMANENT_RE = /(?:\b(?:permanently|globally|forever|all\s+conversations|all\s+projects|all\s+workspaces|global\s+rule)\b|永久|全局|所有会话|所有會話|全部会话|全部會話)/i;
const AUTO_ALLOW_SESSION_RE = /^(?:yes,\s*(?:and\s+always\s+)?allow\b.*\b(?:in|for)\s+this\s+(?:conversation|session)\b|yes,\s*save\s+rule\b.*\b(?:in|for)\s+this\s+(?:conversation|session)\b|allow\b.*\b(?:in|for)\s+this\s+(?:conversation|session)\b|是[，,]\s*(?:并在本会话中始终允许|並在本會話中始終允許|在本会话中允许|在本会话中允許|在本会话中(?:为.+)?保存(?:此)?规则|在本會話中(?:為.+)?保存(?:此)?規則).*)$/i;
const AUTO_ALLOW_GLOBAL_RE = /^(?:(?:yes,\s*(?:and\s+)?)?always\s+allow\b|(?:yes,\s*)?save\s+rule\b|allow\s+(?:always|permanently)\b|是[，,]\s*(?:并始终允许|並始終允許|始终允许|始終允許|总是允许|總是允許|保存(?:此)?规则|保存(?:此)?規則)|始终允许|始終允許|总是允许|總是允許)/i;
const AUTO_ALLOW_ONCE_RE = /^(?:yes,\s*allow(?:\s+(?:this\s+(?:time|download|once)|once)|\s+downloads?\s+from\s+.+\s+for\s+this\s+run)?|allow\s+(?:once|this\s+time)|是[，,]\s*(?:仅本次允许|僅本次允許|允许此次下载|允許此次下載|本次允许.+|本次允許.+|允许|允許)|允许一次|允許一次|仅本次允许|僅本次允許)$/i;

const AUTO_ALLOW_DENY_TELL_RE = /(?:\(tell\s+the\s+agent\s+what\s+to\s+do\s+instead\)|[（(]\s*(?:告诉智能体改用什么方式处理|告訴智能體改用什麼方式處理)\s*[）)])/i;
const AUTO_ALLOW_DENY_NO_RE = /^(?:no(?:\s*\(|$)|deny|reject|decline|don't\s+allow|否(?:\s*[（(]|$)|拒绝|拒絕)$/i;

const AUTO_ALLOW_INLINE_ALLOW_RE = /^(?:allow|allow\s+(?:once|this\s+time)|yes,\s*allow(?:\s+(?:this\s+time|once))?|允许|允許|允许一次|允許一次|仅本次允许|僅本次允許|是[，,]\s*(?:仅本次允许|僅本次允許|允许|允許))$/i;
const AUTO_ALLOW_INLINE_ALLOW_EXPLICIT_RE = /^(?:allow\s+(?:once|this\s+time)|yes,\s*allow(?:\s+(?:this\s+time|once))?|允许一次|允許一次|仅本次允许|僅本次允許|是[，,]\s*(?:仅本次允许|僅本次允許))$/i;
const AUTO_ALLOW_INLINE_DENY_RE = /^(?:deny|reject|decline|don't\s+allow|拒绝|拒絕|否)$/i;

const AUTO_ALLOW_TURBO_RE = /^turbo(?:\b|$)/i;
const AUTO_ALLOW_PERMISSION_CONTEXT_RE = /(?:\b(?:permission|permissions|approve|approval|authorize|authorization|allow\s+(?:agent|subagent|command|tool|run|running|access|download|browser|mcp|read|write|execute|execution)|bypass\s*sandbox|sandbox|command|subagent|tool\s+call|mcp\s+tool)\b|权限|權限|审批|審批|授权|授權|允许.*(?:运行|执行|访问|下载|命令|工具|智能体)|允許.*(?:執行|存取|下載|命令|工具|智能體)|沙盒)/i;

// Destructive and account/window lifecycle modal guards.
const AUTO_ALLOW_DESTRUCTIVE_BUTTON_RE = /^(?:delete(?:\s+(?:all(?:\s+data)?|permanently|conversation|project|skill|account|workspace|file|folder))?|uninstall(?:\s+\S+)?|remove(?:\s+(?:all|account|project|workspace|extension|plugin))?|close(?:\s+(?:window|tab|app|without\s+saving))?|sign\s*out|log\s*out|quit(?:\s+antigravity)?|erase|wipe|destroy|revoke(?:\s+access)?|confirm\s+undo|删除|刪除|永久删除|永久刪除|删除全部数据|刪除全部資料|卸载|卸載|移除|退出登录|退出登入|注销|註銷|关闭窗口|關閉視窗|退出\s*antigravity)$/i;
const AUTO_ALLOW_DESTRUCTIVE_HEADING_RE = /^(?:delete|uninstall|remove|sign\s*out|log\s*out|close(?:\s+(?:window|tab|app|editor|conversation|without\s+saving))?|quit|erase|wipe|destroy|revoke|confirm\s+(?:delete|uninstall|remove|sign\s*out|log\s*out|close|undo)|删除|刪除|永久删除|永久刪除|卸载|卸載|退出登录|退出登入|注销|註銷|关闭|關閉|确认撤回|確認撤回)\b/i;
const AUTO_ALLOW_DESTRUCTIVE_PROSE_RE = /(?:\b(?:delete\s+(?:(?:this|the|your|all(?:\s+remote\s+agents)?)\s+)?(?:conversation|project|skill|account|workspace|data|permanently|branch|repository)|permanently\s+delete|are\s+you\s+sure\s+you\s+want\s+to\s+(?:delete|uninstall|remove|close|sign\s*out|log\s*out|quit|erase|wipe|reset)|this\s+action\s+cannot\s+be\s+undone|uninstall\s+(?:(?:this|the|your)\s+)?(?:plugin|extension|app|antigravity|package|skill)|sign\s*out(?:\s+of\b|$)|log\s*out(?:\s+of\b|$)|close\s+(?:(?:this|the|your)\s+)?(?:window|tab|app|antigravity|without\s+saving)|quit\s+antigravity)\b|删除(?:此|当前|该)?(?:会话|项目|技能)|刪除(?:此|目前|該)?(?:會話|專案|技能)|删除全部(?:远程智能体)?数据|刪除全部(?:遠端智能體)?資料|永久删除|永久刪除|确定要(?:删除|卸载|移除|关闭|退出)|確定要(?:刪除|卸載|移除|關閉|退出)|此操作无法撤销|此操作無法撤銷|卸载(?:此|该)?(?:插件|扩展|应用|技能)|卸載(?:此|該)?(?:外掛|擴充|應用|技能)|退出登录|退出登入|关闭(?:此|当前)?窗口|關閉(?:此|目前)?視窗|退出\s*antigravity)/i;

const AUTO_ALLOW_VALID_LOG_EVENTS = new Set(['approved', 'skipped']);
const AUTO_ALLOW_FORBIDDEN_DOTS_RE = /[\u00b7\u2022\u2027\u30fb]+/gu;
const AUTO_ALLOW_CONTROL_CHARS_RE = /[\r\n\x00-\x1f\x7f]+/g;

function autoAllowNormalizeText(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function autoAllowCleanLogText(val, maxLen) {
  return String(val ?? '')
    .replace(AUTO_ALLOW_CONTROL_CHARS_RE, ' ')
    .replace(AUTO_ALLOW_FORBIDDEN_DOTS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function autoAllowStripOptionNumberPrefix(text) {
  return autoAllowNormalizeText(text).replace(/^[1-9](?:[\s.)]+|(?=[A-Za-z\u4e00-\u9fff]))/, '').trim();
}

// Antigravity ships its own translations, so its labels are matched by message ID in the
// current language and read back as the English source. Unknown IDs return ''.
const AUTO_ALLOW_OFFICIAL_LABELS = [
  ['1378651726657758906', 'Yes, allow this time'],
  ['6735596843415437593', 'Allow once'],
  ['6869603750820936671', 'Yes, allow'],
  ['5233470378831388616', 'Yes, allow this download'],
  ['1299636930407735965', 'Yes, allow downloads from ', ' for this run'],
  ['3482836955085591365', 'Yes, allow in this conversation'],
  ['2229803278743844538', 'Yes, allow for this conversation'],
  ['3024810668491410782', 'Yes, and always allow in this conversation'],
  ['6243707058681449913', "Yes, and always allow '", "' in this conversation"],
  ['6159431472852490741', 'Yes, allow ', ' in this conversation'],
  ['2636029684726926091', 'Yes, allow downloads from ', ' in this conversation'],
  ['5764289522089817380', 'Yes, save rule in this conversation'],
  ['8485987511733139055', "Yes, save rule for '", "' in this conversation"],
  ['4678556031485883696', 'Yes, always allow'],
  ['6686219984427832618', 'Yes, and always allow'],
  ['4349849426042528615', "Yes, and always allow '", "'"],
  ['4180934570612426350', 'Yes, always allow ', ''],
  ['8095077895714146477', 'Yes, always allow downloads from ', ''],
  ['698506147144969492', 'Yes, always allow in this project'],
  ['8637607048819211471', 'Yes, save rule globally'],
  ['8793178711886519027', "Yes, save rule for '", "' globally"],
  ['5386818823255162781', 'Always allow'],
  ['9192178776576062543', "Always allow '", "'"],
  ['1190890351674032105', 'No'],
  ['1412300868975804532', 'Allow'],
  ['3710427110020741105', 'Deny'],
  ['3448293648476625581', 'Deny'],
  ['4784115256611517727', 'Submit'],
  ['2193899103206599771', 'Submit'],
  ['5520421261910820644', 'Turbo'],
  ['8104587503264518019', 'Turbo'],
  ['488812995152860897', 'Turbo mode']
];
const AUTO_ALLOW_OFFICIAL_DENY_HINT_ID = '7052872006247450196';
const autoAllowOfficialCache = { key: '', labels: null };

function autoAllowOfficialLabels() {
  const i18n = globalThis.chrome?.i18n;
  if (typeof i18n?.getMessage !== 'function') return null;
  const slot = '__AGY_SLOT__';
  const read = (id, args) => { try { return autoAllowNormalizeText(i18n.getMessage(id, args)); } catch { return ''; } };
  const probe = read(AUTO_ALLOW_OFFICIAL_LABELS[0][0]);
  if (!probe || probe === AUTO_ALLOW_OFFICIAL_LABELS[0][1]) return null;
  let language = '';
  try { language = String(i18n.getUILanguage?.() || ''); } catch {}
  const key = `${language}|${probe}`;
  if (autoAllowOfficialCache.key === key) return autoAllowOfficialCache.labels;
  const exact = new Map(), templates = [], turbo = [];
  for (const [id, english, tail] of AUTO_ALLOW_OFFICIAL_LABELS) {
    const message = read(id, tail === undefined ? undefined : [slot]);
    if (!message) continue;
    if (tail === undefined) {
      if (!exact.has(message)) exact.set(message, english);
      if (AUTO_ALLOW_TURBO_RE.test(english)) turbo.push(message);
      continue;
    }
    const parts = message.split(slot);
    if (parts.length === 2) templates.push({ head: parts[0], end: parts[1], english, tail });
  }
  // Some templates are a looser form of another one. The longest fixed text is the real source.
  templates.sort((a, b) => (b.head.length + b.end.length) - (a.head.length + a.end.length));
  autoAllowOfficialCache.key = key;
  autoAllowOfficialCache.labels = { exact, templates, turbo, denyHint: read(AUTO_ALLOW_OFFICIAL_DENY_HINT_ID) };
  return autoAllowOfficialCache.labels;
}

function autoAllowOfficialEnglish(text) {
  if (!text || text.length > 2000) return text;
  const labels = autoAllowOfficialLabels();
  if (!labels) return text;
  const bare = text.replace(/\s*[↵↩⏎]$/, '');
  // Options may carry their shortcut number, with or without a space after it.
  for (const candidate of [bare, bare.replace(/^[1-9][\s.)]*/, '')]) {
    if (labels.exact.has(candidate)) return labels.exact.get(candidate);
    if (labels.denyHint && candidate.endsWith(labels.denyHint)
      && labels.exact.get(candidate.slice(0, -labels.denyHint.length).trim()) === 'No') {
      return 'No (tell the agent what to do instead)';
    }
    for (const { head, end, english, tail } of labels.templates) {
      if (candidate.length > head.length + end.length && candidate.startsWith(head) && candidate.endsWith(end)) {
        return `${english}${candidate.slice(head.length, candidate.length - end.length)}${tail}`;
      }
    }
  }
  return text;
}

function autoAllowReadNodeText(el, getOriginalText) {
  if (!el) return '';
  if (typeof getOriginalText === 'function') {
    try {
      const orig = getOriginalText(el);
      if (typeof orig === 'string' && orig.trim()) return autoAllowOfficialEnglish(autoAllowNormalizeText(orig));
    } catch { /* Fall back to textContent. */ }
  }
  return autoAllowOfficialEnglish(autoAllowNormalizeText(el.textContent || ''));
}

function autoAllowIsElementDisabled(el) {
  if (!el) return true;
  if (el.disabled === true) return true;
  if (el.getAttribute?.('aria-disabled') === 'true') return true;
  if (el.hasAttribute?.('disabled')) return true;
  return false;
}

function autoAllowIsElementVisible(el) {
  if (!el || el.isConnected === false) return false;
  for (let cur = el; cur; cur = cur.parentElement) {
    if (cur.isConnected === false) return false;
    if (cur.hidden === true) return false;
    if (cur.getAttribute?.('aria-hidden') === 'true') return false;
    if (cur.style?.display === 'none' || cur.style?.visibility === 'hidden') return false;
    if (typeof globalThis.Element === 'function' && cur instanceof globalThis.Element && typeof globalThis.getComputedStyle === 'function') {
      try {
        const cs = globalThis.getComputedStyle(cur);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
      } catch { /* Ignore computed style errors. */ }
    }
  }
  return true;
}

function autoAllowHasPtClass(el) {
  if (!el) return false;
  const checkToken = token => Boolean(token) && AUTO_ALLOW_PT_CLASS_RE.test(token) && !AUTO_ALLOW_TAILWIND_PT_RE.test(token);
  if (el.classList && typeof el.classList[Symbol.iterator] === 'function') {
    for (const token of el.classList) {
      if (checkToken(token)) return true;
    }
  }
  const attrClass = typeof el.getAttribute === 'function' ? el.getAttribute('class') : '';
  const rawClass = typeof attrClass === 'string' && attrClass
    ? attrClass
    : (typeof el.className === 'string' ? el.className : '');
  if (rawClass) {
    for (const token of rawClass.split(/\s+/)) {
      if (checkToken(token)) return true;
    }
  }
  return false;
}

function autoAllowIsPowertoolsElement(el) {
  if (!el) return false;
  if (el.closest?.(AUTO_ALLOW_POWERTOOLS_SELECTOR)) return true;
  for (let cur = el; cur; cur = cur.parentElement) {
    if (cur.hasAttribute?.('data-agy-powertools-root') || cur.hasAttribute?.('data-agy-management-page') || cur.hasAttribute?.('data-agy-beta-root')) return true;
    const testId = String(cur.getAttribute?.('data-testid') || '');
    if (testId.startsWith('agy-')) return true;
    if (autoAllowHasPtClass(cur)) return true;
  }
  return false;
}

function autoAllowIsExcludedElement(el) {
  if (!el) return true;
  if (el.closest?.(AUTO_ALLOW_EXCLUDED_SELECTOR)) return true;
  return autoAllowIsPowertoolsElement(el);
}

function autoAllowIsDestructiveModal(card, getOriginalText) {
  if (!card) return false;
  const dialog = card.closest?.('[role="dialog"],[role="alertdialog"],[aria-modal="true"]') || null;
  const scopes = dialog && dialog !== card ? [card, dialog] : [card];

  for (const scope of scopes) {
    const ariaLabel = autoAllowNormalizeText(
      scope.getAttribute?.('data-agy-original-aria-label') || scope.getAttribute?.('aria-label') || ''
    );
    if (ariaLabel && (AUTO_ALLOW_DESTRUCTIVE_HEADING_RE.test(ariaLabel) || AUTO_ALLOW_DESTRUCTIVE_PROSE_RE.test(ariaLabel))) {
      return true;
    }

    for (const heading of scope.querySelectorAll?.(AUTO_ALLOW_HEADING_SELECTOR) || []) {
      if (!autoAllowIsElementVisible(heading)) continue;
      const headingText = autoAllowReadNodeText(heading, getOriginalText);
      if (headingText && (AUTO_ALLOW_DESTRUCTIVE_HEADING_RE.test(headingText) || AUTO_ALLOW_DESTRUCTIVE_PROSE_RE.test(headingText))) {
        return true;
      }
    }

    for (const btn of scope.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || []) {
      if (!autoAllowIsElementVisible(btn)) continue;
      const label = autoAllowReadNodeText(btn, getOriginalText);
      if (label && AUTO_ALLOW_DESTRUCTIVE_BUTTON_RE.test(label)) return true;
    }

    const fullText = autoAllowReadNodeText(scope, getOriginalText);
    if (fullText && AUTO_ALLOW_DESTRUCTIVE_PROSE_RE.test(fullText)) return true;
  }

  return false;
}

function autoAllowInlineContainerKind(card) {
  if (!card) return null;
  if (card.closest?.(AUTO_ALLOW_NON_PROMPT_CHROME_SELECTOR)) return null;
  for (let cur = card; cur; cur = cur.parentElement) {
    const tag = String(cur.tagName || '').toUpperCase();
    if (tag === 'NAV' || tag === 'ASIDE' || tag === 'HEADER') return null;
    const role = String(cur.getAttribute?.('role') || '').toLowerCase();
    if (role === 'navigation' || role === 'tablist' || role === 'menubar' || role === 'menu') return null;
    const testId = String(cur.getAttribute?.('data-testid') || '').toLowerCase();
    if (testId.includes('settings')) return null;
    if (testId === 'conversation-view') return 'conversation';
    if (!testId.startsWith('agy-') && /(?:permission|approval|consent)/.test(testId)) return 'testid';
    if (cur.hasAttribute?.('data-permission-prompt') || cur.hasAttribute?.('data-approval-prompt')) return 'attr';
    if (role === 'alertdialog' || role === 'dialog' || cur.getAttribute?.('aria-modal') === 'true') return 'dialog';
  }
  return null;
}

export function classifyApprovalOptionText(rawText) {
  const clean = autoAllowStripOptionNumberPrefix(rawText);
  if (!clean) return null;
  if (AUTO_ALLOW_DENY_TELL_RE.test(clean)) return 'deny-strong';
  if (AUTO_ALLOW_PERMANENT_RE.test(clean)) return 'global';
  if (AUTO_ALLOW_SESSION_RE.test(clean)) return 'session';
  if (AUTO_ALLOW_GLOBAL_RE.test(clean)) return 'global';
  if (AUTO_ALLOW_ONCE_RE.test(clean)) return 'once';
  if (AUTO_ALLOW_DENY_NO_RE.test(clean)) return 'deny-weak';
  return null;
}

function autoAllowIsOptionSelected(el) {
  if (!el) return false;
  if (el.checked === true) return true;
  if (el.getAttribute?.('aria-selected') === 'true') return true;
  if (el.getAttribute?.('aria-checked') === 'true') return true;
  if (el.getAttribute?.('aria-pressed') === 'true') return true;
  if (el.getAttribute?.('data-selected') === 'true') return true;
  if (el.getAttribute?.('data-state') === 'checked' || el.getAttribute?.('data-state') === 'selected') return true;
  const input = el.querySelector?.('input[type="radio"],input[type="checkbox"]');
  if (input?.checked === true) return true;
  return false;
}

function autoAllowCollectApprovalOptions(card, submitBtn, getOriginalText) {
  const raw = [...(card.querySelectorAll?.(AUTO_ALLOW_OPTION_SELECTOR) || [])].filter(el => {
    if (!el || el === submitBtn || submitBtn?.contains?.(el) || el.contains?.(submitBtn)) return false;
    if (!autoAllowIsElementVisible(el) || autoAllowIsExcludedElement(el)) return false;
    const text = autoAllowReadNodeText(el, getOriginalText);
    if (!text || AUTO_ALLOW_SKIP_RE.test(text) || AUTO_ALLOW_SUBMIT_RE.test(text)) return false;
    return classifyApprovalOptionText(text) !== null;
  });
  // Keep innermost matching interactive elements to avoid matching both a row wrapper and its inner button.
  const deduped = raw.filter(el => !raw.some(other => other !== el && el.contains?.(other)));
  return deduped.map(el => {
    const text = autoAllowReadNodeText(el, getOriginalText);
    return {
      el,
      text,
      kind: classifyApprovalOptionText(text),
      selected: autoAllowIsOptionSelected(el),
      disabled: autoAllowIsElementDisabled(el)
    };
  });
}

function autoAllowIsValidCardBoundary(node) {
  if (!node || node.nodeType !== 1) return false;
  const tag = String(node.tagName || '').toUpperCase();
  if (tag === 'BODY' || tag === 'HTML' || tag === 'MAIN' || tag === 'NAV' || tag === 'ASIDE' || tag === 'HEADER' || tag === 'FOOTER') return false;
  if (node.getAttribute?.('data-testid') === 'conversation-view') return false;
  if (autoAllowIsExcludedElement(node)) return false;
  if (node.querySelector?.('[data-testid="agent-response"],[data-testid="planner-response-text"],[data-testid="user-input-step"],.surface-composer-card,.agy-composer-footer')) return false;
  return true;
}

function autoAllowHasEnclosingSubmit(card, getOriginalText) {
  for (let cur = card?.parentElement, depth = 0; cur && depth < 4; cur = cur.parentElement, depth++) {
    if (!autoAllowIsValidCardBoundary(cur)) break;
    const hasSubmit = [...(cur.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || [])].some(btn =>
      autoAllowIsElementVisible(btn) && !autoAllowIsExcludedElement(btn) && AUTO_ALLOW_SUBMIT_RE.test(autoAllowReadNodeText(btn, getOriginalText))
    );
    if (hasSubmit) return true;
  }
  return false;
}

function autoAllowIsInlineActionButton(btn) {
  const role = String(btn?.getAttribute?.('role') || '').toLowerCase();
  if (role === 'tab' || role === 'radio' || role === 'option' || role === 'menuitemradio') return false;
  if (btn?.closest?.('[role="tablist"],[role="radiogroup"],[role="listbox"]')) return false;
  return true;
}

export function classifyApprovalCard(card, { submitBtn = null, getOriginalText = null } = {}) {
  if (!card || !autoAllowIsElementVisible(card) || autoAllowIsExcludedElement(card)) return null;
  if (autoAllowIsDestructiveModal(card, getOriginalText)) return null;

  const resolvedSubmit = submitBtn || [...(card.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || [])].find(btn => {
    if (!autoAllowIsElementVisible(btn) || autoAllowIsExcludedElement(btn)) return false;
    return AUTO_ALLOW_SUBMIT_RE.test(autoAllowReadNodeText(btn, getOriginalText));
  }) || null;

  if (resolvedSubmit) {
    if (!autoAllowIsElementDisabled(resolvedSubmit) && autoAllowIsElementVisible(resolvedSubmit) && !autoAllowIsExcludedElement(resolvedSubmit)) {
      const options = autoAllowCollectApprovalOptions(card, resolvedSubmit, getOriginalText);
      const positive = options.filter(item => (item.kind === 'once' || item.kind === 'session') && !item.disabled);
      const hasDeny = options.some(item => item.kind === 'deny-strong' || item.kind === 'deny-weak');
      if (positive.length > 0 && hasDeny) {
        return {
          mode: 'options',
          card,
          submitBtn: resolvedSubmit,
          options,
          fingerprint: options.map(item => `${item.kind}:${item.text}`).join('|')
        };
      }
    }
    return null;
  }

  // Fallback: compact inline permission bar with paired Allow and Deny/Reject buttons (no Submit button).
  {
    const containerKind = autoAllowInlineContainerKind(card);
    if (!containerKind) return null;
    if (autoAllowHasEnclosingSubmit(card, getOriginalText)) return null;

    const buttons = [...(card.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || [])].filter(btn => {
      if (!autoAllowIsElementVisible(btn) || autoAllowIsElementDisabled(btn) || autoAllowIsExcludedElement(btn)) return false;
      if (!autoAllowIsInlineActionButton(btn)) return false;
      return true;
    });
    if (buttons.length < 2 || buttons.length > 6) return null;

    const allowBtn = buttons.find(btn => {
      const label = autoAllowReadNodeText(btn, getOriginalText);
      if (!label || AUTO_ALLOW_PERMANENT_RE.test(label) || AUTO_ALLOW_GLOBAL_RE.test(label)) return false;
      return AUTO_ALLOW_INLINE_ALLOW_RE.test(label);
    }) || null;
    const denyBtn = buttons.find(btn => btn !== allowBtn && AUTO_ALLOW_INLINE_DENY_RE.test(autoAllowReadNodeText(btn, getOriginalText))) || null;

    if (allowBtn && denyBtn) {
      if (containerKind === 'dialog') {
        const allowLabel = autoAllowReadNodeText(allowBtn, getOriginalText);
        const cardText = autoAllowReadNodeText(card, getOriginalText);
        if (!AUTO_ALLOW_INLINE_ALLOW_EXPLICIT_RE.test(allowLabel) && !AUTO_ALLOW_PERMISSION_CONTEXT_RE.test(cardText)) {
          return null;
        }
      }
      return {
        mode: 'inline',
        card,
        allowBtn,
        fingerprint: `inline:${autoAllowReadNodeText(card, getOriginalText).slice(0, 160)}`
      };
    }
  }
  return null;
}

export function selectApprovalOption(match, scope = 'once') {
  if (!match) return null;
  if (match.mode === 'inline') {
    const btn = match.allowBtn;
    if (!btn) return null;
    return { kind: 'inline', el: btn, selected: false };
  }
  const options = Array.isArray(match.options) ? match.options.filter(item => !item.disabled && (item.kind === 'once' || item.kind === 'session')) : [];
  const onceOption = options.find(item => item.kind === 'once') || null;
  const sessionOption = options.find(item => item.kind === 'session') || null;
  if (scope === 'session') return sessionOption || onceOption || null;
  return onceOption || null;
}

export function findApprovalCards(document, { getOriginalText = null } = {}) {
  if (!document?.querySelectorAll) return [];
  const found = [];
  const seenCards = new Set();
  const overlapsSeen = candidate => [...seenCards].some(card => card === candidate || card.contains?.(candidate) || candidate.contains?.(card));

  // 1. Bottom-up search from enabled Submit buttons (primary multi-option permission prompt cards).
  const buttons = [...(document.querySelectorAll(AUTO_ALLOW_BUTTON_SELECTOR) || [])];
  for (const btn of buttons) {
    if (!autoAllowIsElementVisible(btn) || autoAllowIsElementDisabled(btn) || autoAllowIsExcludedElement(btn)) continue;
    const label = autoAllowReadNodeText(btn, getOriginalText);
    if (!AUTO_ALLOW_SUBMIT_RE.test(label)) continue;
    for (let cur = btn.parentElement, depth = 0; cur && depth < 10; cur = cur.parentElement, depth++) {
      if (!autoAllowIsValidCardBoundary(cur)) break;
      if (overlapsSeen(cur)) break;
      const match = classifyApprovalCard(cur, { submitBtn: btn, getOriginalText });
      if (match) {
        seenCards.add(cur);
        found.push(match);
        break;
      }
    }
  }

  // 2. Compact inline Allow / Deny permission bars (only outside cards already matched above).
  for (const btn of buttons) {
    if (!autoAllowIsElementVisible(btn) || autoAllowIsElementDisabled(btn) || autoAllowIsExcludedElement(btn)) continue;
    if (!autoAllowIsInlineActionButton(btn)) continue;
    if ([...seenCards].some(card => card.contains?.(btn))) continue;
    const label = autoAllowReadNodeText(btn, getOriginalText);
    if (!label || AUTO_ALLOW_PERMANENT_RE.test(label) || AUTO_ALLOW_GLOBAL_RE.test(label)) continue;
    if (!AUTO_ALLOW_INLINE_ALLOW_RE.test(label)) continue;
    for (let cur = btn.parentElement, depth = 0; cur && depth < 4; cur = cur.parentElement, depth++) {
      if (!autoAllowIsValidCardBoundary(cur)) break;
      if (overlapsSeen(cur)) break;
      const match = classifyApprovalCard(cur, { getOriginalText });
      if (match && match.mode === 'inline') {
        seenCards.add(cur);
        found.push(match);
        break;
      }
    }
  }

  return found;
}

function autoAllowHasTurboTrigger(container, excludeCard, getOriginalText) {
  if (!container?.querySelectorAll) return false;
  const composerRoots = [
    ...(container.querySelectorAll('.agy-composer-footer') || []),
    ...(container.querySelectorAll('.surface-composer-card') || [])
  ];
  const searchRoots = composerRoots.length ? composerRoots : [container];
  for (const root of searchRoots) {
    if (!autoAllowIsElementVisible(root) || autoAllowIsExcludedElement(root)) continue;
    for (const btn of root.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || []) {
      if (!autoAllowIsElementVisible(btn) || autoAllowIsExcludedElement(btn)) continue;
      if (excludeCard && (btn === excludeCard || excludeCard.contains?.(btn))) continue;
      const text = autoAllowReadNodeText(btn, getOriginalText);
      const aria = autoAllowNormalizeText(btn.getAttribute?.('data-agy-original-aria-label') || btn.getAttribute?.('aria-label') || '');
      if (AUTO_ALLOW_TURBO_RE.test(text) || /\bturbo\b/i.test(aria)) return true;
      if (aria && autoAllowOfficialLabels()?.turbo.some(label => aria.includes(label))) return true;
    }
  }
  return false;
}

export function isTurboModeActive(card, document, { getOriginalText = null } = {}) {
  const convView = card?.closest?.('[data-testid="conversation-view"]');
  if (convView) return autoAllowHasTurboTrigger(convView, card, getOriginalText);

  for (let cur = card?.parentElement, depth = 0; cur && depth < 8; cur = cur.parentElement, depth++) {
    if (cur.querySelector?.('.surface-composer-card, .agy-composer-footer')) {
      return autoAllowHasTurboTrigger(cur, card, getOriginalText);
    }
  }

  if (document?.querySelectorAll) {
    const composers = [...(document.querySelectorAll('.surface-composer-card') || [])].filter(el => autoAllowIsElementVisible(el) && !autoAllowIsExcludedElement(el));
    if (composers.length) {
      return composers.some(comp => autoAllowHasTurboTrigger(comp, card, getOriginalText));
    }
  }
  return false;
}

function autoAllowCollectComposerButtons(card, document, getOriginalText) {
  const convView = card?.closest?.('[data-testid="conversation-view"]');
  const scope = convView || document?.body || document;
  if (!scope?.querySelectorAll) return [];
  const roots = [
    ...(scope.querySelectorAll('.agy-composer-footer') || []),
    ...(scope.querySelectorAll('.surface-composer-card') || [])
  ];
  const seen = new Set();
  const out = [];
  for (const root of roots) {
    if (!autoAllowIsElementVisible(root) || autoAllowIsExcludedElement(root)) continue;
    for (const btn of root.querySelectorAll?.(AUTO_ALLOW_BUTTON_SELECTOR) || []) {
      if (!autoAllowIsElementVisible(btn) || autoAllowIsExcludedElement(btn)) continue;
      if (card && (btn === card || card.contains?.(btn))) continue;
      const label = autoAllowCleanLogText(
        autoAllowReadNodeText(btn, getOriginalText) || btn.getAttribute?.('aria-label') || '',
        40
      );
      if (!label || seen.has(label)) continue;
      seen.add(label);
      out.push(label);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

function autoAllowSummarizePromptCard(match, getOriginalText) {
  const raw = autoAllowReadNodeText(match?.card, getOriginalText);
  if (!raw) return '';
  let text = raw;
  if (Array.isArray(match?.options)) {
    for (const opt of match.options) {
      if (opt?.text) text = text.replace(opt.text, ' ');
    }
  }
  text = text.replace(/\b(?:Submit|Skip)\b|提交\s*[↵↩⏎]?|跳过|跳過/gi, ' ');
  return autoAllowCleanLogText(text, 200) || autoAllowCleanLogText(raw, 200);
}

export function sanitizeAutoAllowLogEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const event = autoAllowCleanLogText(raw.event, 24);
  if (!AUTO_ALLOW_VALID_LOG_EVENTS.has(event)) return null;
  const tsRaw = typeof raw.ts === 'string' && !Number.isNaN(Date.parse(raw.ts)) ? raw.ts : new Date().toISOString();
  const conversationId = raw.conversationId ? autoAllowCleanLogText(raw.conversationId, 128) : '';
  const mode = raw.mode ? autoAllowCleanLogText(raw.mode, 24) : '';
  const scope = raw.scope ? autoAllowCleanLogText(raw.scope, 24) : '';
  const optionKind = raw.optionKind ? autoAllowCleanLogText(raw.optionKind, 24) : '';
  const reason = raw.reason ? autoAllowCleanLogText(raw.reason, 48) : '';
  const optionText = raw.optionText ? autoAllowCleanLogText(raw.optionText, 180) : '';
  const promptSummary = raw.promptSummary ? autoAllowCleanLogText(raw.promptSummary, 240) : '';
  const entry = {
    ts: tsRaw,
    event,
    ...(conversationId ? { conversationId } : {}),
    ...(mode ? { mode } : {}),
    ...(scope ? { scope } : {}),
    ...(optionKind ? { optionKind } : {}),
    ...(reason ? { reason } : {}),
    ...(typeof raw.turboOnly === 'boolean' ? { turboOnly: raw.turboOnly } : {}),
    ...(Number.isInteger(raw.attempt) && raw.attempt > 0 ? { attempt: raw.attempt } : {}),
    ...(Number.isInteger(raw.attempts) && raw.attempts > 0 ? { attempts: raw.attempts } : {}),
    ...(optionText ? { optionText } : {}),
    ...(promptSummary ? { promptSummary } : {})
  };
  if (Array.isArray(raw.composerButtons) && raw.composerButtons.length) {
    const cleanedButtons = raw.composerButtons.slice(0, 6).map(item => autoAllowCleanLogText(item, 40)).filter(Boolean);
    if (cleanedButtons.length) entry.composerButtons = cleanedButtons;
  }
  return entry;
}

export function installAutoAllow(document, {
  getOptions,
  getOriginalText = null,
  signal,
  onApproved = null,
  onEvent = null,
  observeDelayMs = 150,
  submitDelayMs = 50,
  cooldownMs = 900,
  maxAttempts = 3,
  pollIntervalMs = 1000,
  debounceMs = 120
} = {}) {
  if (!document) return { scan() { return 0; }, sync() {}, dispose() {}, getLog() { return []; } };
  const stateByCard = new WeakMap();
  const loggedSkipByCard = new WeakMap();
  const pendingTimers = new Map();
  const recentLog = [];
  let observer = null;
  let pollTimer = null;
  let debounceTimer = null;
  let disposed = false;

  const emitEvent = payload => {
    const entry = sanitizeAutoAllowLogEntry({ ts: new Date().toISOString(), ...payload });
    if (!entry) return;
    recentLog.push(entry);
    if (recentLog.length > 50) recentLog.splice(0, recentLog.length - 50);
    try { onEvent?.(entry); } catch {}
  };

  const emitSkipOnce = (match, reason, extra = {}) => {
    const key = `${match.fingerprint}::${reason}`;
    if (loggedSkipByCard.get(match.card) === key) return;
    loggedSkipByCard.set(match.card, key);
    emitEvent({
      event: 'skipped',
      reason,
      mode: match.mode,
      promptSummary: autoAllowSummarizePromptCard(match, getOriginalText),
      ...extra
    });
  };

  const isEnabled = () => {
    if (disposed || signal?.aborted) return false;
    const opts = typeof getOptions === 'function' ? getOptions() : null;
    return Boolean(opts && opts.enabled !== false && opts.autoAllow === true);
  };

  const clearPendingTimers = () => {
    for (const [id, onCancel] of pendingTimers) {
      clearTimeout(id);
      try { onCancel?.(); } catch {}
    }
    pendingTimers.clear();
  };

  const scheduleTimer = (fn, delay, onCancel = null) => {
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      if (!disposed && !signal?.aborted) fn();
      else { try { onCancel?.(); } catch {} }
    }, delay);
    pendingTimers.set(id, onCancel);
    return id;
  };

  const stopWatchers = () => {
    if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (observer) { observer.disconnect(); observer = null; }
    clearPendingTimers();
  };

  const attemptApprove = match => {
    if (!isEnabled()) return false;
    const opts = getOptions() || {};
    const turboOnly = opts.autoAllowTurboOnly !== false;
    const scope = opts.autoAllowScope === 'session' ? 'session' : 'once';
    if (turboOnly && !isTurboModeActive(match.card, document, { getOriginalText })) {
      emitSkipOnce(match, 'not-turbo', {
        scope,
        turboOnly,
        composerButtons: autoAllowCollectComposerButtons(match.card, document, getOriginalText)
      });
      return false;
    }

    const chosen = selectApprovalOption(match, scope);
    if (!chosen?.el || !autoAllowIsElementVisible(chosen.el) || autoAllowIsElementDisabled(chosen.el) || autoAllowIsExcludedElement(chosen.el)) {
      emitSkipOnce(match, 'no-option', { scope, turboOnly });
      return false;
    }

    const now = Date.now();
    const prev = stateByCard.get(match.card);
    if (prev && prev.fingerprint === match.fingerprint) {
      if (prev.attempts >= maxAttempts) {
        emitSkipOnce(match, 'max-attempts', { scope, turboOnly, attempts: prev.attempts });
        return false;
      }
      if (now - prev.lastAt < cooldownMs) return false;
    }

    const nextRecord = {
      fingerprint: match.fingerprint,
      attempts: prev && prev.fingerprint === match.fingerprint ? prev.attempts + 1 : 1,
      lastAt: now,
      pending: true
    };
    stateByCard.set(match.card, nextRecord);

    const promptSummary = autoAllowSummarizePromptCard(match, getOriginalText);

    const notifyApproved = (info, liveTurboOnly, optionLabel) => {
      try { onApproved?.(info); } catch {}
      emitEvent({
        event: 'approved',
        mode: info.mode,
        scope: info.scope,
        optionKind: info.optionKind || info.mode,
        optionText: autoAllowCleanLogText(optionLabel, 160),
        promptSummary,
        turboOnly: liveTurboOnly,
        attempt: nextRecord.attempts
      });
    };

    const runAction = () => {
      nextRecord.pending = false;
      if (!isEnabled() || !autoAllowIsElementVisible(match.card) || autoAllowIsExcludedElement(match.card)) return;
      if (autoAllowIsDestructiveModal(match.card, getOriginalText)) return;

      const liveOpts = getOptions() || {};
      const liveTurboOnly = liveOpts.autoAllowTurboOnly !== false;
      const liveScope = liveOpts.autoAllowScope === 'session' ? 'session' : 'once';
      if (liveTurboOnly && !isTurboModeActive(match.card, document, { getOriginalText })) {
        emitSkipOnce(match, 'not-turbo', {
          scope: liveScope,
          turboOnly: liveTurboOnly,
          composerButtons: autoAllowCollectComposerButtons(match.card, document, getOriginalText)
        });
        return;
      }

      const liveMatch = classifyApprovalCard(match.card, { getOriginalText });
      if (!liveMatch || liveMatch.mode !== match.mode || liveMatch.fingerprint !== match.fingerprint) return;

      if (liveMatch.mode === 'inline') {
        if (autoAllowIsElementVisible(liveMatch.allowBtn) && !autoAllowIsElementDisabled(liveMatch.allowBtn) && !autoAllowIsExcludedElement(liveMatch.allowBtn)) {
          const optionLabel = autoAllowReadNodeText(liveMatch.allowBtn, getOriginalText);
          liveMatch.allowBtn.click?.();
          notifyApproved({ mode: 'inline', scope: liveScope, optionKind: 'inline', card: liveMatch.card }, liveTurboOnly, optionLabel);
        }
        return;
      }

      const liveChosen = selectApprovalOption(liveMatch, liveScope);
      if (!liveChosen?.el || !autoAllowIsElementVisible(liveChosen.el) || autoAllowIsElementDisabled(liveChosen.el) || autoAllowIsExcludedElement(liveChosen.el)) {
        emitSkipOnce(liveMatch, 'no-option', { scope: liveScope, turboOnly: liveTurboOnly });
        return;
      }
      if (!autoAllowIsElementVisible(liveMatch.submitBtn) || autoAllowIsElementDisabled(liveMatch.submitBtn) || autoAllowIsExcludedElement(liveMatch.submitBtn)) return;

      const optionLabel = autoAllowReadNodeText(liveChosen.el, getOriginalText);
      const submitNow = () => {
        if (!isEnabled() || !autoAllowIsElementVisible(liveMatch.card) || autoAllowIsExcludedElement(liveMatch.card)) return;
        if (autoAllowIsDestructiveModal(liveMatch.card, getOriginalText)) return;
        const finalOpts = getOptions() || {};
        const finalTurboOnly = finalOpts.autoAllowTurboOnly !== false;
        if (finalTurboOnly && !isTurboModeActive(liveMatch.card, document, { getOriginalText })) return;
        const finalMatch = classifyApprovalCard(liveMatch.card, { getOriginalText });
        if (!finalMatch || finalMatch.mode !== liveMatch.mode || finalMatch.fingerprint !== liveMatch.fingerprint) return;
        if (autoAllowIsElementVisible(finalMatch.submitBtn) && !autoAllowIsElementDisabled(finalMatch.submitBtn) && !autoAllowIsExcludedElement(finalMatch.submitBtn)) {
          finalMatch.submitBtn.click?.();
          notifyApproved({ mode: 'options', scope: liveScope, optionKind: liveChosen.kind, card: finalMatch.card }, finalTurboOnly, optionLabel);
        }
      };

      const needsSelect = !autoAllowIsOptionSelected(liveChosen.el);
      if (needsSelect) {
        liveChosen.el.click?.();
        if (submitDelayMs > 0) {
          nextRecord.pending = true;
          scheduleTimer(() => {
            nextRecord.pending = false;
            submitNow();
          }, submitDelayMs, () => { nextRecord.pending = false; });
        } else {
          submitNow();
        }
      } else {
        submitNow();
      }
    };

    if (observeDelayMs > 0) scheduleTimer(runAction, observeDelayMs, () => { nextRecord.pending = false; });
    else runAction();
    return true;
  };

  const scan = () => {
    if (!isEnabled()) return 0;
    const matches = findApprovalCards(document, { getOriginalText });
    let scheduled = 0;
    for (const match of matches) {
      const prev = stateByCard.get(match.card);
      if (prev && prev.fingerprint === match.fingerprint && prev.pending) continue;
      if (attemptApprove(match)) scheduled++;
    }
    return scheduled;
  };

  const scheduleScan = () => {
    if (!isEnabled()) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      scan();
    }, debounceMs);
  };

  const startWatchers = () => {
    if (disposed || signal?.aborted) return;
    if (!observer && typeof MutationObserver === 'function' && document.body) {
      observer = new MutationObserver(records => {
        if (!isEnabled()) return;
        if (records.every(record => {
          const el = record.target?.nodeType === 1 ? record.target : record.target?.parentElement;
          return Boolean(el && autoAllowIsPowertoolsElement(el));
        })) return;
        scheduleScan();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    if (!pollTimer && pollIntervalMs > 0) {
      pollTimer = setInterval(() => {
        if (!isEnabled()) { stopWatchers(); return; }
        scan();
      }, pollIntervalMs);
    }
  };

  const sync = () => {
    if (isEnabled()) {
      startWatchers();
      scan();
    } else {
      stopWatchers();
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stopWatchers();
  };

  signal?.addEventListener?.('abort', dispose, { once: true });
  sync();
  return { scan, sync, dispose, getLog: () => recentLog.slice() };
}
