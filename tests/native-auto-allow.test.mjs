import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  classifyApprovalOptionText,
  classifyApprovalCard,
  selectApprovalOption,
  findApprovalCards,
  isTurboModeActive,
  sanitizeAutoAllowLogEntry,
  installAutoAllow
} from '../lib/native-auto-allow.mjs';
import { getLocalePack, SUPPORTED_LANGUAGES } from '../lib/locales/index.mjs';
import { toZhTw } from '../lib/zh-tw.mjs';

function makeTextNode(value) {
  return {
    nodeType: 3,
    nodeValue: String(value ?? ''),
    isConnected: true,
    parentElement: null,
    get textContent() {
      return this.nodeValue;
    }
  };
}

function makeCommentNode(value) {
  return {
    nodeType: 8,
    nodeValue: String(value ?? ''),
    isConnected: true,
    parentElement: null,
    get textContent() {
      return this.nodeValue;
    }
  };
}

function makeElement(tagName, { attrs = {}, classes = [], text = '', disabled = false, hidden = false, style = {}, children = [], onClick = null } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const classSet = new Set(classes);
  if (attrMap.has('class')) {
    for (const c of String(attrMap.get('class')).split(/\s+/).filter(Boolean)) classSet.add(c);
  }
  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    isConnected: true,
    disabled,
    hidden,
    style: { ...style },
    parentElement: null,
    childNodes: [],
    clicks: 0,
    classList: {
      add(...items) { for (const i of items) classSet.add(i); },
      remove(...items) { for (const i of items) classSet.delete(i); },
      contains(item) { return classSet.has(item); },
      [Symbol.iterator]() { return classSet.values(); }
    },
    get className() {
      return [...classSet].join(' ');
    },
    set className(val) {
      classSet.clear();
      for (const c of String(val || '').split(/\s+/).filter(Boolean)) classSet.add(c);
    },
    get textContent() {
      if (this.childNodes.length) {
        return this.childNodes.map(c => (c.nodeType === 8 ? '' : c.textContent)).join('');
      }
      return text;
    },
    getAttribute(name) {
      if (name === 'class') return classSet.size ? [...classSet].join(' ') : (attrMap.has('class') ? attrMap.get('class') : null);
      return attrMap.has(name) ? attrMap.get(name) : null;
    },
    setAttribute(name, value) {
      if (name === 'class') {
        this.className = value;
      } else {
        attrMap.set(name, String(value));
      }
    },
    hasAttribute(name) {
      if (name === 'class') return classSet.size > 0 || attrMap.has('class');
      return attrMap.has(name);
    },
    removeAttribute(name) {
      if (name === 'class') classSet.clear();
      attrMap.delete(name);
    },
    matches(selector) {
      return selector.split(',').some(part => matchesSingle(this, part.trim()));
    },
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (cur.matches(selector)) return cur;
      }
      return null;
    },
    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) {
        if (cur === this) return true;
      }
      return false;
    },
    querySelectorAll(selector) {
      const out = [];
      const walk = node => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (child.matches(selector)) out.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return out;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    append(...nodes) {
      for (const child of nodes) {
        child.parentElement = this;
        this.childNodes.push(child);
      }
    },
    click() {
      this.clicks++;
      if (typeof onClick === 'function') onClick(this);
    }
  };
  el._classSet = classSet;
  if (children.length) el.append(...children);
  else if (text) el.append(makeTextNode(text));
  return el;
}

function matchesSingle(el, sel) {
  if (!sel) return false;
  if (sel.startsWith('.')) return el._classSet.has(sel.slice(1));
  if (sel.startsWith('[')) {
    const m = /^\[([^=\]*^$]+)(?:([*^$]?=)"([^"]*)")?\]$/.exec(sel);
    if (!m) return false;
    const [, attr, op, val] = m;
    if (!op) return el.hasAttribute(attr);
    const actual = el.getAttribute(attr);
    if (actual == null) return false;
    if (op === '=') return actual === val;
    if (op === '*=') return actual.includes(val);
    if (op === '^=') return actual.startsWith(val);
    if (op === '$=') return actual.endsWith(val);
    return false;
  }
  const tagMatch = /^([a-z0-9_-]+)(.*)$/i.exec(sel);
  if (!tagMatch) return false;
  const [, tag, rest] = tagMatch;
  if (el.tagName !== tag.toUpperCase()) return false;
  if (!rest) return true;
  return matchesSingle(el, rest);
}

function makeDocument(body) {
  const collectTextNodes = root => {
    const out = [];
    const walk = node => {
      for (const child of node.childNodes || []) {
        if (child.nodeType === 3) out.push(child);
        else if (child.nodeType === 1) walk(child);
      }
    };
    walk(root);
    return out;
  };
  return {
    nodeType: 9,
    body,
    querySelectorAll: sel => body.querySelectorAll(sel),
    querySelector: sel => body.querySelector(sel),
    createTreeWalker(root) {
      const nodes = collectTextNodes(root === this ? body : root);
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    }
  };
}

function buildConversationDom({
  modeLabel = 'Turbo',
  promptTitle = 'Allow run admin-next typecheck with BypassSandbox?',
  options = [
    { label: '1 是，仅本次允许', selected: true },
    { label: "2 是，并在本会话中始终允许 'pnpm --filter @repo/admin-next typecheck'", selected: false },
    { label: "3 是，并始终允许 'pnpm --filter @repo/admin-next typecheck'", selected: false },
    { label: '4 否（告诉智能体改用什么方式处理）', selected: false }
  ],
  submitLabel = '提交 ↵',
  submitDisabled = false,
  skipLabel = '跳过',
  cardClasses = ['pt-2']
} = {}) {
  const optionEls = options.map(opt => {
    const el = makeElement('button', {
      attrs: { role: 'radio', 'aria-checked': opt.selected ? 'true' : 'false' },
      text: opt.label,
      disabled: Boolean(opt.disabled),
      onClick(target) {
        for (const sibling of optionEls) sibling.setAttribute('aria-checked', sibling === target ? 'true' : 'false');
      }
    });
    return el;
  });
  const skipBtn = makeElement('button', { text: skipLabel });
  const submitBtn = makeElement('button', { text: submitLabel, disabled: submitDisabled });
  const footerActions = makeElement('div', { children: [skipBtn, submitBtn] });
  const titleEl = makeElement('div', { text: promptTitle });
  const optionList = makeElement('div', { attrs: { role: 'radiogroup' }, children: optionEls });
  const card = makeElement('div', { classes: cardClasses, children: [titleEl, optionList, footerActions] });

  const modeBtn = makeElement('button', { text: modeLabel });
  const composerFooter = makeElement('div', { classes: ['agy-composer-footer'], children: [modeBtn] });
  const composerCard = makeElement('div', { classes: ['surface-composer-card'], children: [composerFooter] });
  const convView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [card, composerCard] });
  const body = makeElement('body', { children: [convView] });
  const document = makeDocument(body);
  return { document, body, convView, card, optionEls, submitBtn, skipBtn, modeBtn };
}

test('classifyApprovalOptionText distinguishes once, session, global/permanent, and deny across EN/zh-CN/zh-TW', () => {
  assert.equal(classifyApprovalOptionText('1 Yes, allow this time'), 'once');
  assert.equal(classifyApprovalOptionText('1. Yes, allow once'), 'once');
  assert.equal(classifyApprovalOptionText('1) Allow once'), 'once');
  assert.equal(classifyApprovalOptionText('1Yes, allow this time'), 'once');
  assert.equal(classifyApprovalOptionText('1 Yes, allow downloads from github.com for this run'), 'once');
  assert.equal(classifyApprovalOptionText('1 是，仅本次允许'), 'once');
  assert.equal(classifyApprovalOptionText('1 是，僅本次允許'), 'once');
  assert.equal(classifyApprovalOptionText('1 是，本次允许从 github.com 下载'), 'once');

  assert.equal(classifyApprovalOptionText("2 Yes, and always allow 'pnpm test' in this conversation"), 'session');
  assert.equal(classifyApprovalOptionText("2 Yes, save rule for 'pnpm test' in this conversation"), 'session');
  assert.equal(classifyApprovalOptionText('2 Yes, allow downloads from github.com in this conversation'), 'session');
  assert.equal(classifyApprovalOptionText("2 是，并在本会话中始终允许 'pnpm test'"), 'session');
  assert.equal(classifyApprovalOptionText("2 是，並在本會話中始終允許 'pnpm test'"), 'session');
  assert.equal(classifyApprovalOptionText("2 是，在本会话中为 'pnpm test' 保存规则"), 'session');

  // Global / permanent rules MUST always classify as 'global'.
  assert.equal(classifyApprovalOptionText("3 Yes, and always allow 'pnpm test'"), 'global');
  assert.equal(classifyApprovalOptionText('3 Always allow'), 'global');
  assert.equal(classifyApprovalOptionText("3 Always allow 'rm -rf tmp'"), 'global');
  assert.equal(classifyApprovalOptionText('3 Yes, allow permanently'), 'global');
  assert.equal(classifyApprovalOptionText('3 Allow permanently'), 'global');
  assert.equal(classifyApprovalOptionText('3 Yes, save rule globally'), 'global');
  assert.equal(classifyApprovalOptionText('3 Yes, allow in this conversation permanently'), 'global');
  assert.equal(classifyApprovalOptionText('3 Yes, always allow for all conversations'), 'global');
  assert.equal(classifyApprovalOptionText("3 是，并始终允许 'pnpm test'"), 'global');
  assert.equal(classifyApprovalOptionText('3 是，全局保存此规则'), 'global');
  assert.equal(classifyApprovalOptionText('3 永久允许'), 'global');

  assert.equal(classifyApprovalOptionText('4 No (tell the agent what to do instead)'), 'deny-strong');
  assert.equal(classifyApprovalOptionText('4 否（告诉智能体改用什么方式处理）'), 'deny-strong');
  assert.equal(classifyApprovalOptionText('4 No'), 'deny-weak');

  assert.equal(classifyApprovalOptionText('1 Option A'), null);
  assert.equal(classifyApprovalOptionText('1 Yes'), null);
  assert.equal(classifyApprovalOptionText('1 Only this time (Recommended)'), null);
  assert.equal(classifyApprovalOptionText('2 Keep current layout'), null);
});

test('autoAllow approves multi-option permission prompts in Turbo mode with scope once or session', async () => {
  // Tailwind pt-2 on card MUST NOT be falsely excluded as Powertools .pt-* UI.
  const domOnce = buildConversationDom({ cardClasses: ['pt-2', 'pt-px'] });
  const approvedOnce = [];
  const acOnce = new AbortController();
  const optsOnce = { enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' };

  installAutoAllow(domOnce.document, {
    getOptions: () => optsOnce,
    signal: acOnce.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    pollIntervalMs: 0,
    onApproved: info => approvedOnce.push(info)
  });

  // Option 1 is already selected -> submits directly without redundant option click.
  assert.equal(domOnce.optionEls[0].clicks, 0);
  assert.equal(domOnce.submitBtn.clicks, 1);
  assert.equal(approvedOnce.length, 1);
  assert.equal(approvedOnce[0].optionKind, 'once');
  acOnce.abort();

  // Session scope selects option 2 first, then clicks Submit after submitDelayMs.
  const domSession = buildConversationDom();
  const approvedSession = [];
  const acSession = new AbortController();
  const optsSession = { enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'session' };

  installAutoAllow(domSession.document, {
    getOptions: () => optsSession,
    signal: acSession.signal,
    observeDelayMs: 0,
    submitDelayMs: 5,
    pollIntervalMs: 0,
    onApproved: info => approvedSession.push(info)
  });

  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(domSession.optionEls[1].clicks, 1);
  assert.equal(domSession.optionEls[2].clicks, 0);
  assert.equal(domSession.submitBtn.clicks, 1);
  assert.equal(approvedSession.length, 1);
  assert.equal(approvedSession[0].optionKind, 'session');
  acSession.abort();

  // Even if a global option was somehow pre-selected, scope 'once' switches to option 1 before Submit.
  const domGlobalPreselected = buildConversationDom({
    options: [
      { label: '1 Yes, allow this time', selected: false },
      { label: "2 Yes, and always allow 'npm test'", selected: true },
      { label: '3 No (tell the agent what to do instead)', selected: false }
    ],
    submitLabel: 'Submit'
  });
  const acPre = new AbortController();
  installAutoAllow(domGlobalPreselected.document, {
    getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
    signal: acPre.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    pollIntervalMs: 0
  });
  assert.equal(domGlobalPreselected.optionEls[0].clicks, 1);
  assert.equal(domGlobalPreselected.optionEls[0].getAttribute('aria-checked'), 'true');
  assert.equal(domGlobalPreselected.optionEls[1].getAttribute('aria-checked'), 'false');
  assert.equal(domGlobalPreselected.submitBtn.clicks, 1);
  acPre.abort();
});

test('autoAllow falls back from session to once and strictly refuses permanent/global-only, deny-less, or disabled-submit prompts', () => {
  // 1. Session scope falls back to once when only once + global exist.
  const fallbackDom = buildConversationDom({
    options: [
      { label: '1 Yes, allow this time', selected: true },
      { label: "2 Yes, and always allow 'rm -rf tmp'", selected: false },
      { label: '3 No (tell the agent what to do instead)', selected: false }
    ],
    submitLabel: 'Submit',
    skipLabel: 'Skip'
  });
  const matches = findApprovalCards(fallbackDom.document);
  assert.equal(matches.length, 1);
  const picked = selectApprovalOption(matches[0], 'session');
  assert.equal(picked.kind, 'once');
  assert.equal(picked.el, fallbackDom.optionEls[0]);

  // 2. Prompt with ONLY permanent / always-allow options (no once or session) -> REFUSED.
  const globalOnlyDom = buildConversationDom({
    options: [
      { label: "1 Yes, and always allow 'npm test'", selected: true },
      { label: '2 Yes, allow permanently', selected: false },
      { label: '3 No (tell the agent what to do instead)', selected: false }
    ],
    submitLabel: 'Submit'
  });
  assert.equal(findApprovalCards(globalOnlyDom.document).length, 0);

  // 3. Prompt missing a denial / alternative option -> REFUSED.
  const noDenyDom = buildConversationDom({
    options: [
      { label: '1 Yes, allow this time', selected: true },
      { label: "2 Yes, and always allow 'npm test' in this conversation", selected: false }
    ],
    submitLabel: 'Submit'
  });
  assert.equal(findApprovalCards(noDenyDom.document).length, 0);

  // 4. Prompt with disabled Submit button -> REFUSED (and must not fall through to inline mode).
  const disabledSubmitDom = buildConversationDom({
    options: [
      { label: 'Allow once', selected: true },
      { label: 'Deny', selected: false }
    ],
    submitLabel: 'Submit',
    submitDisabled: true
  });
  assert.equal(findApprovalCards(disabledSubmitDom.document).length, 0);
  assert.equal(classifyApprovalCard(disabledSubmitDom.card), null);
});

test('autoAllow supports compact inline Allow / Deny bars only inside recognizable permission containers', () => {
  // 1. Valid inline bar inside conversation-view.
  const allowBtn = makeElement('button', { text: 'Allow once' });
  const denyBtn = makeElement('button', { text: 'Deny' });
  const bar = makeElement('div', { children: [allowBtn, denyBtn] });
  const modeBtn = makeElement('button', { text: 'Turbo' });
  const composer = makeElement('div', { classes: ['surface-composer-card'], children: [modeBtn] });
  const view = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [bar, composer] });
  const body = makeElement('body', { children: [view] });
  const doc = makeDocument(body);

  const match = classifyApprovalCard(bar);
  assert.equal(match?.mode, 'inline');

  const ac = new AbortController();
  installAutoAllow(doc, {
    getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
    signal: ac.signal,
    observeDelayMs: 0,
    pollIntervalMs: 0
  });
  assert.equal(allowBtn.clicks, 1);
  assert.equal(denyBtn.clicks, 0);
  ac.abort();

  // 2. Valid inline permission dialog with permission context.
  const dlgAllow = makeElement('button', { text: 'Allow' });
  const dlgDeny = makeElement('button', { text: 'Deny' });
  const permDialog = makeElement('div', {
    attrs: { role: 'alertdialog' },
    children: [makeElement('p', { text: 'Allow agent to run terminal command?' }), dlgAllow, dlgDeny]
  });
  const dlgDoc = makeDocument(makeElement('body', { children: [permDialog] }));
  assert.equal(findApprovalCards(dlgDoc).length, 1);
  assert.equal(findApprovalCards(dlgDoc)[0].mode, 'inline');

  // 3. Bare Allow / Deny outside a recognizable permission container (e.g. Settings page) -> REFUSED.
  const settingsBar = makeElement('div', {
    children: [makeElement('button', { text: 'Allow' }), makeElement('button', { text: 'Deny' })]
  });
  const settingsDoc = makeDocument(makeElement('body', { children: [settingsBar] }));
  assert.equal(findApprovalCards(settingsDoc).length, 0);

  // 4. Unpaired Allow button without Deny -> REFUSED.
  const unpairedBar = makeElement('div', { children: [makeElement('button', { text: 'Allow once' })] });
  const unpairedView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [unpairedBar] });
  assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [unpairedView] }))).length, 0);

  // 5. Tablist with Allow / Deny tabs inside conversation-view -> REFUSED.
  const tabBar = makeElement('div', {
    attrs: { role: 'tablist' },
    children: [
      makeElement('button', { attrs: { role: 'tab' }, text: 'Allow' }),
      makeElement('button', { attrs: { role: 'tab' }, text: 'Deny' })
    ]
  });
  const tabView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [tabBar] });
  assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [tabView] }))).length, 0);

  // 6. Inline Always allow / Allow permanently paired with Deny -> REFUSED.
  for (const permanentLabel of ['Always allow', 'Allow permanently', '始终允许']) {
    const permBar = makeElement('div', {
      children: [makeElement('button', { text: permanentLabel }), makeElement('button', { text: 'Deny' })]
    });
    const permView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [permBar] });
    assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [permView] }))).length, 0, `must refuse ${permanentLabel}`);
  }

  // 7. Generic non-permission dialog with bare Allow / Deny -> REFUSED.
  const analyticsDialog = makeElement('div', {
    attrs: { role: 'dialog' },
    children: [
      makeElement('p', { text: 'Enable optional analytics cookies?' }),
      makeElement('button', { text: 'Allow' }),
      makeElement('button', { text: 'Deny' })
    ]
  });
  assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [analyticsDialog] }))).length, 0);
});

test('autoAllow strictly refuses ask_question polls, delete/uninstall/close/sign-out modals, code blocks, and Powertools UI', () => {
  // 1. Normal ask_question poll.
  const pollDom = buildConversationDom({
    promptTitle: 'Which scope should be default?',
    options: [
      { label: '1 Only this time (Recommended)', selected: true },
      { label: '2 Entire session', selected: false },
      { label: '3 Other', selected: false }
    ],
    submitLabel: 'Submit'
  });
  assert.equal(findApprovalCards(pollDom.document).length, 0);

  // 2. Generic Yes/No poll without allow semantics.
  const yesNoPoll = buildConversationDom({
    promptTitle: 'Continue refactoring this file?',
    options: [
      { label: '1 Yes', selected: true },
      { label: '2 No', selected: false }
    ],
    submitLabel: 'Submit'
  });
  assert.equal(findApprovalCards(yesNoPoll.document).length, 0);

  // 3. Delete, Uninstall, Close, and Sign-out modals (both standard and adversarial with Allow/Deny or Submit).
  const destructiveModals = [
    { heading: 'Delete Conversation', body: 'Are you sure you want to delete this conversation? This action cannot be undone.', btns: ['Delete', 'Cancel'] },
    { heading: 'Delete Conversation', body: 'Are you sure you want to delete this conversation?', btns: ['Allow once', 'Deny'] },
    { heading: 'Uninstall Extension', body: 'Uninstall this plugin from your workspace?', btns: ['Allow', 'Deny'] },
    { heading: 'Close Window', body: 'Close without saving your changes?', btns: ['Allow', 'Deny'] },
    { heading: 'Sign Out', body: 'Sign out of your account on this computer?', btns: ['Allow', 'Deny'] },
    { heading: '退出登录', body: '确定要退出当前账号吗？', btns: ['允许', '拒绝'] }
  ];
  for (const modal of destructiveModals) {
    const dlg = makeElement('div', {
      attrs: { role: 'dialog', 'aria-modal': 'true' },
      children: [
        makeElement('h2', { text: modal.heading }),
        makeElement('p', { text: modal.body }),
        ...modal.btns.map(label => makeElement('button', { text: label }))
      ]
    });
    const view = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [dlg] });
    assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [view] }))).length, 0, `must refuse modal: ${modal.heading}`);
  }

  // Adversarial multi-option delete modal with Yes, allow this time + No + Submit -> REFUSED.
  const deleteOptionsDom = buildConversationDom({
    promptTitle: 'Delete Conversation: Are you sure you want to delete this conversation? This action cannot be undone.',
    options: [
      { label: '1 Yes, allow this time', selected: true },
      { label: '2 No (tell the agent what to do instead)', selected: false }
    ],
    submitLabel: 'Submit'
  });
  assert.equal(findApprovalCards(deleteOptionsDom.document).length, 0);

  // 4. Code blocks (<pre>, <code>), markdown roots, agent responses, and editors -> REFUSED.
  for (const wrapper of [
    () => makeElement('pre'),
    () => makeElement('code'),
    () => makeElement('div', { attrs: { 'data-markdown-root': '' } }),
    () => makeElement('div', { attrs: { 'data-testid': 'agent-response' } }),
    () => makeElement('div', { attrs: { 'data-testid': 'user-input-step' } }),
    () => makeElement('div', { classes: ['monaco-editor'] }),
    () => makeElement('div', { classes: ['xterm'] })
  ]) {
    const dom = buildConversationDom();
    const wrap = wrapper();
    wrap.append(dom.card);
    dom.convView.childNodes = [wrap];
    wrap.parentElement = dom.convView;
    assert.equal(findApprovalCards(dom.document).length, 0, `must refuse inside ${wrap.tagName}.${wrap.className}`);

    // Also test inline Allow/Deny inside <pre>/<code>/etc.
    const inlineWrap = wrapper();
    const inlineBar = makeElement('div', {
      children: [makeElement('button', { text: 'Allow once' }), makeElement('button', { text: 'Deny' })]
    });
    inlineWrap.append(inlineBar);
    const v = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [inlineWrap] });
    assert.equal(findApprovalCards(makeDocument(makeElement('body', { children: [v] }))).length, 0);
  }

  // 5. Powertools UI roots, attributes, agy-* testids, and .pt-* classes -> REFUSED.
  const powertoolsMarkers = [
    el => el.setAttribute('data-agy-powertools-root', 'panel'),
    el => el.setAttribute('data-agy-management-page', ''),
    el => el.setAttribute('data-agy-beta-root', '1'),
    el => el.setAttribute('data-testid', 'agy-external-permission-popover'),
    el => el.classList.add('pt-card'),
    el => el.classList.add('pt-bubble-panel'),
    el => el.classList.add('pt-custom-modal')
  ];
  for (const mark of powertoolsMarkers) {
    const dom = buildConversationDom();
    const host = makeElement('div', { children: [dom.card] });
    mark(host);
    dom.convView.childNodes = [host];
    host.parentElement = dom.convView;
    assert.equal(findApprovalCards(dom.document).length, 0);
  }
});

test('autoAllow respects autoAllowTurboOnly, split-pane isolation, master toggles, and pending-timer cancellation', async () => {
  // 1. Ask mode blocked when turboOnly is true; allowed when turboOnly is false.
  const dom = buildConversationDom({ modeLabel: 'Ask' });
  const opts = { enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' };
  const ac = new AbortController();

  const ctrl = installAutoAllow(dom.document, {
    getOptions: () => opts,
    signal: ac.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    pollIntervalMs: 0
  });
  assert.equal(dom.submitBtn.clicks, 0);

  opts.autoAllowTurboOnly = false;
  ctrl.sync();
  assert.equal(dom.submitBtn.clicks, 1);
  ac.abort();

  // 2. Split-pane isolation: Ask conversation MUST NOT inherit Turbo from a sibling conversation view.
  const askDom = buildConversationDom({ modeLabel: 'Ask' });
  const turboComposer = makeElement('div', {
    classes: ['surface-composer-card'],
    children: [makeElement('div', { classes: ['agy-composer-footer'], children: [makeElement('button', { text: 'Turbo' })] })]
  });
  const siblingTurboView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [turboComposer] });
  askDom.body.append(siblingTurboView);
  assert.equal(isTurboModeActive(askDom.card, askDom.document), false);

  // 3. Disabled master toggles never click.
  for (const offOpts of [
    { enabled: true, autoAllow: false, autoAllowTurboOnly: false, autoAllowScope: 'once' },
    { enabled: false, autoAllow: true, autoAllowTurboOnly: false, autoAllowScope: 'once' }
  ]) {
    const offDom = buildConversationDom({ modeLabel: 'Turbo' });
    const acOff = new AbortController();
    installAutoAllow(offDom.document, {
      getOptions: () => offOpts,
      signal: acOff.signal,
      observeDelayMs: 0,
      submitDelayMs: 0,
      pollIntervalMs: 0
    });
    assert.equal(offDom.submitBtn.clicks, 0);
    acOff.abort();
  }

  // 4. Toggling autoAllow OFF while observeDelayMs timer is pending cancels click and resets pending state cleanly.
  const raceDom = buildConversationDom({ modeLabel: 'Turbo' });
  const raceOpts = { enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' };
  const acRace = new AbortController();
  const raceCtrl = installAutoAllow(raceDom.document, {
    getOptions: () => raceOpts,
    signal: acRace.signal,
    observeDelayMs: 40,
    submitDelayMs: 0,
    cooldownMs: 0,
    pollIntervalMs: 0
  });
  raceOpts.autoAllow = false;
  raceCtrl.sync();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(raceDom.submitBtn.clicks, 0);

  // Re-enabling later must not stay wedged in pending state.
  raceOpts.autoAllow = true;
  raceCtrl.sync();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(raceDom.submitBtn.clicks, 1);
  acRace.abort();
});

test('originalText on __agyLocalization enables accurate prompt matching across all 12 localized UI languages', () => {
  const i18nSource = readFileSync('lib/native-i18n.js', 'utf8');

  for (const lang of SUPPORTED_LANGUAGES) {
    const option1Text = makeTextNode('Yes, allow this time');
    const option2Text = makeTextNode("Yes, and always allow 'npm test' in this conversation");
    const option3Text = makeTextNode("Yes, and always allow 'npm test'");
    const denyNoText = makeTextNode('No ');
    const denyHintText = makeTextNode('(tell the agent what to do instead)');
    const submitText = makeTextNode('Submit');
    const skipText = makeTextNode('Skip');
    const modeText = makeTextNode('Turbo');

    const optionEls = [
      makeElement('button', {
        attrs: { role: 'radio', 'aria-checked': 'true' },
        children: [makeElement('span', { text: '1' }), makeCommentNode('marker'), makeElement('span', { children: [option1Text] })]
      }),
      makeElement('button', {
        attrs: { role: 'radio', 'aria-checked': 'false' },
        children: [makeElement('span', { text: '2' }), makeElement('span', { children: [option2Text] })]
      }),
      makeElement('button', {
        attrs: { role: 'radio', 'aria-checked': 'false' },
        children: [makeElement('span', { text: '3' }), makeElement('span', { children: [option3Text] })]
      }),
      makeElement('button', {
        attrs: { role: 'radio', 'aria-checked': 'false' },
        children: [makeElement('span', { text: '4' }), makeElement('span', { children: [denyNoText, denyHintText] })]
      })
    ];
    const submitBtn = makeElement('button', { children: [submitText] });
    const skipBtn = makeElement('button', { children: [skipText] });
    const card = makeElement('div', {
      children: [
        makeElement('div', { text: 'Allow run npm test with BypassSandbox?' }),
        makeElement('div', { attrs: { role: 'radiogroup' }, children: optionEls }),
        makeElement('div', { children: [skipBtn, submitBtn] })
      ]
    });
    const modeBtn = makeElement('button', { children: [modeText] });
    const composer = makeElement('div', {
      classes: ['surface-composer-card'],
      children: [makeElement('div', { classes: ['agy-composer-footer'], children: [modeBtn] })]
    });
    const convView = makeElement('div', { attrs: { 'data-testid': 'conversation-view' }, children: [card, composer] });
    const body = makeElement('body', { children: [convView] });
    const doc = makeDocument(body);

    const ctx = vm.createContext({
      document: doc,
      NodeFilter: { SHOW_TEXT: 4 },
      MutationObserver: class { observe() {} disconnect() {} },
      __agyToZhTw: toZhTw,
      __agyLocalePack: getLocalePack(lang),
      __agyInitialSettings: { enabled: true, language: lang }
    });
    vm.runInContext(i18nSource, ctx);

    const loc = ctx.__agyLocalization;
    assert.equal(typeof loc.originalText, 'function', `${lang}: missing originalText`);
    assert.equal(loc.originalText(null), '');
    assert.equal(loc.originalText(option1Text), 'Yes, allow this time');
    assert.equal(loc.originalText(submitBtn), 'Submit');

    // Verify DOM text was genuinely localized for non-English languages and originalText is strictly read-only.
    const localizedOpt1Before = option1Text.nodeValue;
    if (lang !== 'en') {
      assert.notEqual(localizedOpt1Before, 'Yes, allow this time', `${lang}: expected localized text`);
    }
    const getOriginalText = el => loc.originalText(el);
    const matches = findApprovalCards(doc, { getOriginalText });
    assert.equal(matches.length, 1, `${lang}: expected 1 matched approval card`);
    assert.equal(option1Text.nodeValue, localizedOpt1Before, `${lang}: originalText must be read-only`);
    assert.equal(selectApprovalOption(matches[0], 'once')?.el, optionEls[0], `${lang}: once option`);
    assert.equal(selectApprovalOption(matches[0], 'session')?.el, optionEls[1], `${lang}: session option`);
    assert.equal(isTurboModeActive(matches[0].card, doc, { getOriginalText }), true, `${lang}: Turbo detection`);

    // Execute full installAutoAllow approval flow using live localizer.originalText.
    const ac = new AbortController();
    installAutoAllow(doc, {
      getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
      getOriginalText,
      signal: ac.signal,
      observeDelayMs: 0,
      submitDelayMs: 0,
      pollIntervalMs: 0
    });
    assert.equal(submitBtn.clicks, 1, `${lang}: expected submit click`);
    ac.abort();
    loc.dispose();
  }
});

test('autoAllow enforces cooldown (default 900ms), WeakMap dedup, and maxAttempts (default 3) loop protection', async () => {
  // 1. Default maxAttempts = 3 cap + deduplicated 'max-attempts' skip event.
  const dom = buildConversationDom();
  const opts = { enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' };
  const events = [];
  const ac = new AbortController();

  const ctrl = installAutoAllow(dom.document, {
    getOptions: () => opts,
    signal: ac.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    cooldownMs: 0,
    pollIntervalMs: 0,
    onEvent: e => events.push(e)
  });
  // Initial sync ran attempt #1.
  assert.equal(dom.submitBtn.clicks, 1);
  ctrl.scan(); // Attempt #2
  assert.equal(dom.submitBtn.clicks, 2);
  ctrl.scan(); // Attempt #3
  assert.equal(dom.submitBtn.clicks, 3);
  ctrl.scan(); // Capped at default maxAttempts = 3 -> emits skipped max-attempts once.
  ctrl.scan(); // Still capped, deduplicated skip.
  assert.equal(dom.submitBtn.clicks, 3);
  const maxSkipEvents = events.filter(e => e.event === 'skipped' && e.reason === 'max-attempts');
  assert.equal(maxSkipEvents.length, 1);
  assert.equal(maxSkipEvents[0].attempts, 3);
  ac.abort();

  // 2. Cooldown blocks rapid rescans within cooldownMs, then allows retry after cooldown expires.
  const domCool = buildConversationDom();
  const acCool = new AbortController();
  const ctrlCool = installAutoAllow(domCool.document, {
    getOptions: () => opts,
    signal: acCool.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    cooldownMs: 40,
    maxAttempts: 3,
    pollIntervalMs: 0
  });
  assert.equal(domCool.submitBtn.clicks, 1);
  ctrlCool.scan(); // Blocked by 40ms cooldown.
  assert.equal(domCool.submitBtn.clicks, 1);
  await new Promise(resolve => setTimeout(resolve, 55));
  ctrlCool.scan(); // Allowed after cooldown elapsed.
  assert.equal(domCool.submitBtn.clicks, 2);
  acCool.abort();
});

test('autoAllow emits clean structured audit events with zero forbidden dots and stays bundle-safe', () => {
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  // 1. Deduplicated skipped event when not in Turbo mode.
  const askDom = buildConversationDom({
    modeLabel: 'Ask',
    promptTitle: `Allow run check \u00b7 BypassSandbox`
  });
  const events = [];
  const ac = new AbortController();
  const ctrl = installAutoAllow(askDom.document, {
    getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
    signal: ac.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    pollIntervalMs: 0,
    onEvent: e => events.push(e)
  });
  ctrl.scan();
  ctrl.scan();
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'skipped');
  assert.equal(events[0].reason, 'not-turbo');
  assert.deepEqual(events[0].composerButtons, ['Ask']);
  assert.match(events[0].promptSummary, /BypassSandbox/);
  assert.doesNotMatch(events[0].promptSummary, forbiddenDot);
  assert.equal(ctrl.getLog().length, 1);
  ac.abort();

  // 2. Approved event captures scope, optionKind, optionText, promptSummary, attempt.
  const turboDom = buildConversationDom({ modeLabel: 'Turbo' });
  const approvedEvents = [];
  const ac2 = new AbortController();
  installAutoAllow(turboDom.document, {
    getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
    signal: ac2.signal,
    observeDelayMs: 0,
    submitDelayMs: 0,
    pollIntervalMs: 0,
    onEvent: e => approvedEvents.push(e)
  });
  assert.equal(approvedEvents.length, 1);
  assert.equal(approvedEvents[0].event, 'approved');
  assert.equal(approvedEvents[0].optionKind, 'once');
  assert.equal(approvedEvents[0].attempt, 1);
  assert.match(approvedEvents[0].optionText, /仅本次允许/);
  assert.doesNotMatch(JSON.stringify(approvedEvents[0]), forbiddenDot);
  ac2.abort();

  // 3. sanitizeAutoAllowLogEntry validates events and strips control chars & forbidden middle dots.
  assert.equal(sanitizeAutoAllowLogEntry(null), null);
  assert.equal(sanitizeAutoAllowLogEntry({ event: 'invalid' }), null);
  const cleaned = sanitizeAutoAllowLogEntry({
    event: 'approved',
    conversationId: 'conv-1',
    mode: 'options',
    scope: 'once',
    optionKind: 'once',
    turboOnly: true,
    attempt: 1,
    optionText: `1 Yes, allow \u00b7 this time\nnext`,
    promptSummary: `BypassSandbox \u2022 command\r\nline2`,
    composerButtons: [`Turbo \u00b7 active`]
  });
  assert.ok(cleaned);
  assert.equal(cleaned.event, 'approved');
  assert.equal(cleaned.promptSummary.includes('\n'), false);
  assert.doesNotMatch(JSON.stringify(cleaned), forbiddenDot);

  // 4. Static hygiene & native-host renderer bundling safety.
  const src = readFileSync('lib/native-auto-allow.mjs', 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m, 'must not contain static imports (inlined in native-host)');
  assert.doesNotMatch(src, /^\s*export\s+(?!function\b)/m, 'must only use export function for native-host replacement');
  assert.doesNotMatch(src, /[C-Z]:[\\/]|\/Users\/|\/home\//, 'must not contain local paths');
  assert.equal(src.includes('\u00b7'), false, 'must not contain literal middle dot');
  assert.equal(src.includes('\u2022'), false, 'must not contain literal bullet');
  // Verify bundled JS parses cleanly after native-host's export-function transform.
  const bundled = src.replaceAll('export function', 'function');
  assert.doesNotThrow(() => new vm.Script(`(() => {\n${bundled}\n})();`));
});

test('selectApprovalOption never escalates once scope to session and delayed runAction aborts if card fingerprint mutates', async () => {
  const sessionEl = { tagName: 'DIV', textContent: 'Always allow in this conversation' };
  const sessionOnlyMatch = {
    mode: 'options',
    options: [{ kind: 'session', el: sessionEl, disabled: false }]
  };
  assert.equal(selectApprovalOption(sessionOnlyMatch, 'once'), null, 'scope=once must not fall back to session');
  assert.equal(selectApprovalOption(sessionOnlyMatch, 'session')?.el, sessionEl);

  // Mutating card text during observeDelayMs must abort auto-click
  const dom = buildConversationDom({ modeLabel: 'Turbo' });
  const clicks = [];
  const origSubmitClick = dom.submitBtn.click;
  dom.submitBtn.click = (...args) => { clicks.push('submit'); return origSubmitClick?.apply(dom.submitBtn, args); };
  const ac = new AbortController();
  installAutoAllow(dom.document, {
    getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: 'once' }),
    signal: ac.signal,
    observeDelayMs: 25,
    submitDelayMs: 0,
    pollIntervalMs: 0
  });
  // Mutate an option label before observeDelayMs fires so live fingerprint no longer matches scanned snapshot
  const firstOpt = dom.card.querySelector('[role="radio"],[role="option"],button');
  if (firstOpt?.childNodes?.[0]) firstOpt.childNodes[0].nodeValue = 'Always allow globally forever';
  await new Promise(r => setTimeout(r, 60));
  assert.equal(clicks.length, 0, 'changed card fingerprint must prevent stale delayed approval click');
  ac.abort();
});

test('autoAllow reads Antigravity\'s own translations, including the Turbo label (#840)', async t => {
  const catalogs = JSON.parse(readFileSync('tests/fixtures/antigravity-permission-labels.json', 'utf8'));
  const previous = globalThis.chrome;
  t.after(() => { if (previous === undefined) delete globalThis.chrome; else globalThis.chrome = previous; });
  let language = '';
  globalThis.chrome = { i18n: {
    getUILanguage: () => language,
    getMessage: (id, args = []) => (catalogs[language][id] || '').replace('$1', () => args[0] ?? '')
  } };
  const say = (id, ...args) => globalThis.chrome.i18n.getMessage(id, args);
  const deny = () => `${say('1190890351674032105')}${say('7052872006247450196')}`;
  const run = (options, { scope = 'once', modeLabel = say('8104587503264518019') } = {}) => {
    const dom = buildConversationDom({
      modeLabel,
      submitLabel: `${say('4784115256611517727')} ↵`,
      options: options.map((label, i) => ({ label: `${i + 1}${label}`, selected: i === 0 }))
    });
    const controller = installAutoAllow(dom.document, {
      getOptions: () => ({ enabled: true, autoAllow: true, autoAllowTurboOnly: true, autoAllowScope: scope }),
      observeDelayMs: 0, submitDelayMs: 0, pollIntervalMs: 0
    });
    controller.dispose();
    return dom;
  };

  for (language of Object.keys(catalogs)) {
    const command = 'npm test';
    const once = say('1378651726657758906');
    const session = say('6243707058681449913', command);
    const global = say('4349849426042528615', command);

    const onceDom = run([once, session, global, deny()]);
    assert.deepEqual([onceDom.optionEls.map(el => el.clicks), onceDom.submitBtn.clicks], [[0, 0, 0, 0], 1], `${language}: once`);

    const sessionDom = run([once, session, global, deny()], { scope: 'session' });
    assert.deepEqual([sessionDom.optionEls.map(el => el.clicks), sessionDom.submitBtn.clicks], [[0, 1, 0, 0], 1], `${language}: session`);

    for (const permanent of [
      global, say('4180934570612426350', 'github.com'), say('8095077895714146477', 'github.com'), say('698506147144969492'),
      say('8637607048819211471'), say('8793178711886519027', command), say('9192178776576062543', command)
    ]) {
      const dom = run([permanent, deny()], { scope: 'session' });
      assert.equal(dom.submitBtn.clicks, 0, `${language}: must not approve ${permanent}`);
    }

    assert.equal(run([once, deny()], { modeLabel: 'Default' }).submitBtn.clicks, 0, `${language}: Turbo only`);
    assert.equal(run(['Option A', 'Option B']).submitBtn.clicks, 0, `${language}: ordinary question`);
  }
});
