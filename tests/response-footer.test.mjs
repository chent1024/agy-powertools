import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../lib/native-ui.js', import.meta.url), 'utf8');

function matchesSimple(el, part) {
  const s = part.trim();
  if (!s) return false;
  const tokens = s.match(/^[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]/g) || [];
  if (!tokens.length) return false;
  for (const tok of tokens) {
    if (tok.startsWith('.')) {
      const classes = String(el.className || '').split(/\s+/).filter(Boolean);
      if (!classes.includes(tok.slice(1))) return false;
    } else if (tok.startsWith('[')) {
      const m = /^\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(tok);
      if (!m) return false;
      const attrVal = el.getAttribute(m[1]);
      if (m[2] === undefined) {
        if (attrVal === null) return false;
      } else if (attrVal !== m[2]) {
        return false;
      }
    } else if (el.tagName.toLowerCase() !== tok.toLowerCase()) {
      return false;
    }
  }
  return true;
}

function matchesSelector(el, selector) {
  return String(selector || '')
    .split(',')
    .some(group => {
      const parts = group.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return false;
      if (!matchesSimple(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (cur && !matchesSimple(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    });
}

function createEl(tag = 'div', attrs = {}, text = '') {
  const attrMap = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    parentElement: null,
    children: [],
    className: '',
    isConnected: true,
    _text: text,
    dataset: new Proxy({}, {
      get(_, prop) {
        const attr = 'data-' + String(prop).replace(/[A-Z]/g, c => '-' + c.toLowerCase());
        const v = attrMap.get(attr);
        return v === undefined ? undefined : v;
      },
      set(_, prop, val) {
        const attr = 'data-' + String(prop).replace(/[A-Z]/g, c => '-' + c.toLowerCase());
        attrMap.set(attr, String(val));
        return true;
      }
    }),
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map(c => c.textContent).join('');
    },
    set textContent(v) {
      this._text = String(v ?? '');
      this.children = [];
    },
    get firstChild() { return this.children[0] || null; },
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? (this.parentElement.children[idx + 1] || null) : null;
    },
    get nextElementSibling() { return this.nextSibling; },
    getAttribute(k) {
      if (k === 'class') return this.className || null;
      return attrMap.has(k) ? attrMap.get(k) : null;
    },
    setAttribute(k, v) {
      if (k === 'class') this.className = String(v);
      else attrMap.set(k, String(v));
    },
    hasAttribute(k) { return k === 'class' ? Boolean(this.className) : attrMap.has(k); },
    removeAttribute(k) { if (k === 'class') this.className = ''; else attrMap.delete(k); },
    append(...nodes) {
      for (const child of nodes) {
        if (child.parentElement) child.remove();
        child.parentElement = this;
        child.isConnected = this.isConnected;
        this.children.push(child);
      }
      return this;
    },
    insertBefore(child, before = null) {
      if (child.parentElement) child.remove();
      child.parentElement = this;
      child.isConnected = this.isConnected;
      const idx = before ? this.children.indexOf(before) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    },
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
      this.isConnected = false;
    },
    contains(target) {
      for (let cur = target; cur; cur = cur.parentElement) if (cur === this) return true;
      return false;
    },
    matches(sel) { return matchesSelector(this, sel); },
    closest(sel) {
      for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    addEventListener() {}
  };
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

async function mountConversation({ bodyChildren, turns, statesById = null, clock = Date, fiberFor, composerCascadeIdFor = null, language = 'zh-CN', displayFor = () => 'flex' }) {
  const head = createEl('head');
  const body = createEl('body');
  const html = createEl('html');
  html.append(head, body);
  for (const child of bodyChildren) body.append(child);
  const toggleAttrs = new Set();
  html.toggleAttribute = (name, force) => {
    const on = force === undefined ? !toggleAttrs.has(name) : Boolean(force);
    if (on) { toggleAttrs.add(name); html.setAttribute(name, ''); }
    else { toggleAttrs.delete(name); html.removeAttribute(name); }
    return on;
  };

  const document = {
    readyState: 'complete',
    head,
    body,
    documentElement: html,
    createElement: tag => createEl(tag),
    addEventListener() {},
    querySelectorAll: sel => body.querySelectorAll(sel),
    querySelector: sel => body.querySelector(sel),
    getElementById: id => body.querySelector(`[id="${id}"]`)
  };

  const intervals = [];
  const mounted = [];
  const observers = [];
  const timeouts = [];
  const context = vm.createContext({
    document,
    location: { pathname: '/c/conv-footer' },
    AbortController,
    Date: clock,
    getComputedStyle: el => ({ display: displayFor(el) }),
    HU: meta => meta?.stepIndex,
    React: {
      Fragment: Symbol('Fragment'),
      createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat() }),
      useEffect() {},
      useSyncExternalStore: (_, snap) => snap()
    },
    ReactDOM: {
      createRoot(mount) {
        mounted.push(mount);
        return {
          render(tree) { mount._rendered = tree; },
          unmount() {}
        };
      }
    },
    HC: ({ children }) => ({ type: 'popover', props: {}, children }),
    IC: ({ children }) => ({ type: 'trigger', props: {}, children }),
    JC: props => ({ type: 'dialog', props, children: props.children || [] }),
    Uy: props => ({ type: 'button', props, children: props.children || [] }),
    k0: props => ({ type: 'disclosure', props, children: [props.trigger] }),
    Sy: props => ({ type: 'tooltip', props, children: props.children || [] }),
    dq: props => ({ type: 'icon', props, children: [] }),
    __agyNativeAdapter: {
      wrap: el => el,
      installPage: () => true,
      onEditChange: () => () => {},
      fiber: el => fiberFor(el),
      ...(composerCascadeIdFor ? { composerCascadeId: composerCascadeIdFor } : {})
    },
    __agyInitialSettings: {
      enabled: true,
      timing: true,
      responseBranch: true,
      turnMeta: true,
      language
    },
    __agyPowertoolsHost(raw) {
      const req = JSON.parse(raw);
      queueMicrotask(() => {
        const receive = context.__agyPowertoolsReceive;
        if (typeof receive !== 'function') return;
        if (req.method === 'settings.get') {
          receive(req.id, {
            enabled: true,
            timing: true,
            responseBranch: true,
            turnMeta: true,
            language
          });
        } else if (req.method === 'state') {
          const reqCid = req.conversationId || 'conv-footer';
          const customState = statesById && Object.hasOwn(statesById, reqCid) ? statesById[reqCid] : null;
          receive(req.id, customState || {
            conversationId: reqCid,
            turns: reqCid === 'conv-footer' ? turns : [],
            requests: []
          });
        } else {
          receive(req.id, { ok: true });
        }
      });
    },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe() {}
      disconnect() {}
    },
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval() {},
    setTimeout: (fn, ms) => { timeouts.push({ fn, ms }); return timeouts.length; },
    clearTimeout() {}
  });

  vm.runInContext(source, context);
  await new Promise(r => setTimeout(r, 30));
  const triggerMutationMount = (target = body) => {
    for (const obs of observers) obs.cb([{ type: 'childList', addedNodes: [createEl('div')], removedNodes: [], target }]);
    // Run scheduled mounts without expiring requests issued by those mounts.
    for (const timer of timeouts.splice(0)) timer.fn();
  };
  return { context, body, mounted, intervals, triggerMutationMount, dispose: () => context.__agyPowertools?.dispose() };
}

function makeTurn(turnNumber = 1, stepIndexStart = 1, stepIndexEnd = 5) {
  return {
    turnNumber,
    stepIndexStart,
    stepIndexEnd,
    status: 'complete',
    completedAtIso: '2026-11-27T10:00:00Z',
    durationMs: 12000,
    toolCalls: [],
    shortModel: 'Carbon',
    totalInputTokens: 12000,
    newInputTokens: 2000,
    cacheReadTokens: 10000,
    outputTokens: 600,
    cacheHitPercent: 83,
    costUsd: 0.05
  };
}

function responseFiber(stepIndex = 1) {
  return { memoizedProps: { container: { steps: [{ step: { case: 'userInput' }, metadata: { stepIndex } }] } }, return: null };
}

test('classic aria-label="Bad response" direct child inside [data-turn-content] mounts both ResponseActions and ResponseTurnMeta', async () => {
  const turnContent = createEl('div', { 'data-turn-content': '' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  const toolbarOuter = createEl('div', { class: 'flex items-center' });
  const actionRow = createEl('div', { class: 'flex items-center' });
  actionRow.append(
    createEl('button', { 'aria-label': 'Copy' }),
    createEl('button', { 'aria-label': 'Good response' }),
    createEl('button', { 'aria-label': 'Bad response' })
  );
  const timestamp = createEl('span', {}, '10m ago');
  toolbarOuter.append(actionRow, timestamp);
  turnContent.append(response, toolbarOuter);

  const env = await mountConversation({
    bodyChildren: [turnContent],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => el === response ? responseFiber(1) : null
  });

  const branchRoots = actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]');
  const metaRoots = toolbarOuter.querySelectorAll('[data-agy-powertools-root="turn-meta"]');
  assert.equal(branchRoots.length, 1);
  assert.equal(metaRoots.length, 1);
  assert.equal(metaRoots[0].parentElement, toolbarOuter);
  env.dispose();
});

test('Antigravity 2.35.2 outer-wrapper layout mounts footer outside [data-turn-content] / worked-for-collapsible and preserves responseDoneCache', async () => {
  const turnWrapper = createEl('div', { class: 'single-turn-wrapper' });
  const turnContent = createEl('div', { 'data-turn-content': '' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  const workedBtn = createEl('button', { 'data-testid': 'worked-for-collapsible' });
  workedBtn.append(createEl('span', {}, 'Worked for 12s'));
  response.append(workedBtn);
  turnContent.append(response);

  const fieldset = createEl('fieldset', { 'aria-label': 'Response actions' });
  const toolbar = createEl('div', { 'data-testid': 'cascade-system-message-toolbar' });
  const outerFlex = createEl('div', { class: 'flex items-center' });
  const actionRow = createEl('div', { class: 'flex shrink-0 items-center' });
  actionRow.append(
    createEl('button', { title: '复制', 'data-agy-original-title': 'Copy' }),
    createEl('button', { title: '有帮助', 'data-agy-original-title': 'Good response' }),
    createEl('button', { title: '无帮助', 'data-agy-original-title': 'Bad response' })
  );
  outerFlex.append(actionRow, createEl('span', {}, '10m ago'));
  toolbar.append(outerFlex);
  fieldset.append(toolbar);
  turnWrapper.append(turnContent, fieldset);

  let responseFiberReads = 0;
  const env = await mountConversation({
    bodyChildren: [turnWrapper],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => {
      if (el === response) { responseFiberReads++; return responseFiber(1); }
      return null;
    }
  });

  assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1);
  assert.equal(outerFlex.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 1);
  const readsAfterInitial = responseFiberReads;
  assert.ok(readsAfterInitial >= 1);

  // Subsequent mutation-triggered mount cycles must hit responseDoneCache without re-walking fiber
  env.triggerMutationMount();
  env.triggerMutationMount();
  assert.equal(responseFiberReads, readsAfterInitial);

  env.context.__agyPowertools.dispose();
  assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
});

test('missing aria-label matches icon ligature, data-tooltip-id tooltip text, and React fiber name/tooltip props', async () => {
  // Case 1: child icon ligature (thumb_down / thumb_up / content_copy)
  {
    const turn = createEl('div', { class: 'turn' });
    const response = createEl('div', { 'data-testid': 'agent-response' });
    const actionRow = createEl('div', { class: 'flex items-center' });
    const copyBtn = createEl('button');
    copyBtn.append(createEl('span', { class: 'icon' }, 'content_copy'));
    const badBtn = createEl('button');
    badBtn.append(createEl('span', { class: 'icon' }, 'thumb_down'));
    actionRow.append(copyBtn, badBtn);
    turn.append(response, actionRow);

    const env = await mountConversation({
      bodyChildren: [turn],
      turns: [makeTurn(1, 1, 5)],
      fiberFor: el => el === response ? responseFiber(1) : null
    });
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1);
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 1);
    env.dispose();
  }

  // Case 2: linked tooltip text via data-tooltip-id
  {
    const turn = createEl('div', { class: 'turn' });
    const response = createEl('div', { 'data-testid': 'agent-response' });
    const actionRow = createEl('div', { class: 'flex items-center' });
    const goodBtn = createEl('button', { 'data-tooltip-id': 'tip-good-1' });
    const copyBtn = createEl('button', { 'data-tooltip-id': 'tip-copy-1' });
    actionRow.append(copyBtn, goodBtn);
    const tipGood = createEl('div', { id: 'tip-good-1', role: 'tooltip' }, '有帮助');
    turn.append(response, actionRow);

    const env = await mountConversation({
      bodyChildren: [turn, tipGood],
      turns: [makeTurn(1, 1, 5)],
      fiberFor: el => el === response ? responseFiber(1) : null
    });
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1);
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 1);
    env.dispose();
  }

  // Case 3: React fiber tooltip prop and child icon name prop (e.g. Antigravity 2.35.2 Uy + dq)
  for (const mode of ['tooltip-prop', 'child-icon-name']) {
    const turn = createEl('div', { class: 'turn' });
    const response = createEl('div', { 'data-testid': 'agent-response' });
    const actionRow = createEl('div', { class: 'flex items-center' });
    const btn1 = createEl('button');
    const btn2 = createEl('button');
    actionRow.append(btn1, btn2);
    turn.append(response, actionRow);

    const env = await mountConversation({
      bodyChildren: [turn],
      turns: [makeTurn(1, 1, 5)],
      fiberFor: el => {
        if (el === response) return responseFiber(1);
        if (el === btn2) {
          if (mode === 'tooltip-prop') {
            return { memoizedProps: {}, return: { memoizedProps: { tooltip: 'Bad response' }, return: null } };
          }
          return { memoizedProps: {}, return: null, child: { memoizedProps: { name: 'thumb_down' }, child: null, sibling: null } };
        }
        return null;
      }
    });
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1, mode);
    assert.equal(actionRow.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 1, mode);
    env.dispose();
  }
});

test('single-button tooltip wrapper (<span><button>) unwraps cleanly to the multi-button horizontal actionRow', async () => {
  const turn = createEl('div', { class: 'turn' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  const outerFlex = createEl('div', { class: 'flex items-center' });
  const actionRow = createEl('div', { class: 'flex shrink-0 items-center' });

  const wrap1 = createEl('span', { class: 'tooltip-trigger' });
  wrap1.append(createEl('button', { 'aria-label': 'Copy' }));
  const wrap2 = createEl('span', { class: 'tooltip-trigger' });
  wrap2.append(createEl('button', { 'aria-label': 'Good response' }));
  const wrap3 = createEl('span', { class: 'tooltip-trigger' });
  wrap3.append(createEl('button', { 'aria-label': 'Bad response' }));

  actionRow.append(wrap1, wrap2, wrap3);
  outerFlex.append(actionRow, createEl('span', {}, '5m ago'));
  turn.append(response, outerFlex);

  const env = await mountConversation({
    bodyChildren: [turn],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => el === response ? responseFiber(1) : null
  });

  // Mounted onto actionRow (NOT trapped inside wrap3) and meta mounted onto outerFlex
  assert.equal(wrap3.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
  assert.equal(actionRow.children.filter(c => c.getAttribute('data-agy-powertools-root') === 'response-actions').length, 1);
  assert.equal(outerFlex.children.filter(c => c.getAttribute('data-agy-powertools-root') === 'turn-meta').length, 1);
  env.dispose();
});

test('guards prevent leaking into sibling turns, [data-markdown-root] code-block Copy buttons, or [data-testid="user-input-step"]', async () => {
  const conversationList = createEl('div', { class: 'turns-list' });

  // Turn 1: has NO response footer, only a user-input-step Copy button and a markdown code-block Copy button
  const turn1 = createEl('div', { class: 'turn-1' });
  const userStep = createEl('div', { 'data-testid': 'user-input-step' });
  const userActions = createEl('div', { class: 'user-actions' });
  userActions.append(createEl('button', { 'aria-label': 'Copy' }), createEl('button', { 'aria-label': 'Bad response' }));
  userStep.append(userActions);

  const response1 = createEl('div', { 'data-testid': 'agent-response' });
  const markdownRoot = createEl('div', { 'data-markdown-root': '' });
  const codeHeader = createEl('div', { class: 'code-header' });
  codeHeader.append(createEl('button', { 'aria-label': 'Copy' }));
  markdownRoot.append(codeHeader);
  response1.append(markdownRoot);
  turn1.append(userStep, response1);

  // Turn 2 (sibling): HAS a real footer
  const turn2 = createEl('div', { class: 'turn-2' });
  const response2 = createEl('div', { 'data-testid': 'agent-response' });
  const actionRow2 = createEl('div', { class: 'flex items-center' });
  actionRow2.append(
    createEl('button', { 'aria-label': 'Copy' }),
    createEl('button', { 'aria-label': 'Good response' }),
    createEl('button', { 'aria-label': 'Bad response' })
  );
  turn2.append(response2, actionRow2);

  conversationList.append(turn1, turn2);

  const env = await mountConversation({
    bodyChildren: [conversationList],
    turns: [makeTurn(1, 1, 5), makeTurn(2, 6, 10)],
    fiberFor: el => {
      if (el === response1) return responseFiber(1);
      if (el === response2) return responseFiber(6);
      return null;
    }
  });

  // Turn 1 must NOT mount on userActions, codeHeader, or leak into turn2's actionRow2
  assert.equal(userActions.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
  assert.equal(codeHeader.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
  assert.equal(turn1.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 0);

  // Turn 2 mounts exactly once for turn 2 alone
  assert.equal(actionRow2.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1);
  assert.equal(actionRow2.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 1);
  env.dispose();

  // Single-turn conversation must NOT cross into conversation-view / composer card buttons
  const view = createEl('div', { 'data-testid': 'conversation-view' });
  const soloTurn = createEl('div', { class: 'solo-turn' });
  const soloResp = createEl('div', { 'data-testid': 'agent-response' });
  soloTurn.append(soloResp);
  const composer = createEl('div', { class: 'surface-composer-card' });
  const composerBtns = createEl('div', { class: 'flex items-center' });
  composerBtns.append(createEl('button', { 'aria-label': 'Copy' }), createEl('button', { 'aria-label': 'Bad response' }));
  composer.append(composerBtns);
  view.append(soloTurn, composer);

  const soloEnv = await mountConversation({
    bodyChildren: [view],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => el === soloResp ? responseFiber(1) : null
  });
  assert.equal(composerBtns.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
  assert.equal(composerBtns.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 0);
  soloEnv.dispose();
});

test('Turkish WORKED_RE ("12s boyunca çalıştı") matches in-place worked-for collapsible label', async () => {
  const turn = createEl('div', { 'data-turn-content': '' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  const workedBtn = createEl('button', { 'data-testid': 'worked-for-collapsible' });
  const mainSpan = createEl('span', {}, '12s boyunca çalıştı');
  workedBtn.append(mainSpan);
  response.append(workedBtn);
  turn.append(response);

  const env = await mountConversation({
    bodyChildren: [turn],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => el === response ? responseFiber(1) : null,
    language: 'zh-CN'
  });

  assert.equal(mainSpan.textContent, '用时 12秒');
  env.dispose();
});

test('Vietnamese WORKED_RE ("Đã xử lý") and UPDATES_RE ("cập nhật") match in-place worked-for collapsible label', async () => {
  const turn = createEl('div', { 'data-turn-content': '' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  const workedBtn = createEl('button', { 'data-testid': 'worked-for-collapsible' });
  const mainSpan = createEl('span', {}, 'Đã xử lý 12s');
  const updSpan = createEl('span', {}, '3 cập nhật');
  workedBtn.append(mainSpan, updSpan);
  response.append(workedBtn);
  turn.append(response);

  const env = await mountConversation({
    bodyChildren: [turn],
    turns: [makeTurn(1, 1, 5)],
    fiberFor: el => el === response ? responseFiber(1) : null,
    language: 'zh-CN'
  });

  assert.equal(mainSpan.textContent, '用时 12秒 3 条进度');
  assert.equal(updSpan.textContent, '');
  assert.doesNotMatch(mainSpan.textContent, /[\u00b7\u2022\u2027\u30fb]/);
  env.dispose();
});

test('side-question tab renders ResponseTurnMeta from its own conversation state and skips branch actions', async () => {
  const mainTurn = createEl('div', { 'data-turn-content': '' });
  const mainResp = createEl('div', { 'data-testid': 'agent-response' });
  const mainActionRow = createEl('div', { class: 'flex items-center' });
  mainActionRow.append(
    createEl('button', { 'aria-label': 'Copy' }),
    createEl('button', { 'aria-label': 'Good response' })
  );
  mainTurn.append(mainResp, mainActionRow);

  const sideTab = createEl('div', {
    'data-testid': 'side-question-tab-conversation',
    'data-cascade-id': 'side-conv-1'
  });
  const sideTurnWrap = createEl('div', { 'data-turn-content': '' });
  const sideResp = createEl('div', { 'data-testid': 'agent-response' });
  const sideActionRow = createEl('div', { class: 'flex items-center' });
  sideActionRow.append(createEl('button', { 'aria-label': 'Copy' }));
  sideTurnWrap.append(sideResp, sideActionRow);
  sideTab.append(sideTurnWrap);

  const mainTurnData = { ...makeTurn(1, 1, 5), shortModel: 'MainModel', cacheHitPercent: 91 };
  const sideTurnData = { ...makeTurn(1, 1, 3), shortModel: 'SideModel', cacheHitPercent: 77, totalInputTokens: 4200, outputTokens: 210, costUsd: 0.02 };

  const env = await mountConversation({
    bodyChildren: [mainTurn, sideTab],
    turns: [mainTurnData],
    statesById: {
      'conv-footer': { conversationId: 'conv-footer', turns: [mainTurnData], requests: [] },
      'side-conv-1': { conversationId: 'side-conv-1', turns: [sideTurnData], requests: [] }
    },
    fiberFor: el => {
      if (el === mainResp || el === sideResp) return responseFiber(1);
      return null;
    }
  });

  // Main response mounts both actions and main turn meta
  assert.equal(mainActionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 1);
  const mainMeta = mainActionRow.querySelectorAll('[data-agy-powertools-root="turn-meta"]');
  assert.equal(mainMeta.length, 1);
  assert.equal(mainMeta[0]._rendered.props.turn.shortModel, 'MainModel');

  // Side-question response mounts its own turn meta and never injects response-actions
  assert.equal(sideActionRow.querySelectorAll('[data-agy-powertools-root="response-actions"]').length, 0);
  const sideMeta = sideActionRow.querySelectorAll('[data-agy-powertools-root="turn-meta"]');
  assert.equal(sideMeta.length, 1);
  assert.equal(sideMeta[0]._rendered.props.turn.shortModel, 'SideModel');
  assert.equal(sideMeta[0]._rendered.props.turn.cacheHitPercent, 77);
  assert.equal(sideMeta[0]._rendered.props.standalone, false);
  env.dispose();
});

test('side-question tab without native action row falls back to response container and isolates unresolved side tabs', async () => {
  const sideTab = createEl('div', {
    'data-testid': 'side-question-tab-conversation',
    'data-cascade-id': 'side-conv-fallback'
  });
  const sideResp = createEl('div', { 'data-testid': 'agent-response' });
  sideTab.append(sideResp);

  const unresolvedTab = createEl('div', { 'data-testid': 'side-question-tab-conversation' });
  const unresolvedResp = createEl('div', { 'data-testid': 'agent-response' });
  unresolvedTab.append(unresolvedResp);

  const mainTurnData = { ...makeTurn(1, 1, 5), shortModel: 'MainModel' };
  const sideTurnData = { ...makeTurn(1, 2, 4), shortModel: 'SideFallbackModel', cacheHitPercent: 64 };

  let sideFiberReads = 0;
  const env = await mountConversation({
    bodyChildren: [sideTab, unresolvedTab],
    turns: [mainTurnData],
    statesById: {
      'conv-footer': { conversationId: 'conv-footer', turns: [mainTurnData], requests: [] },
      'side-conv-fallback': { conversationId: 'side-conv-fallback', turns: [sideTurnData], requests: [] }
    },
    fiberFor: el => {
      if (el === sideResp) { sideFiberReads++; return responseFiber(2); }
      if (el === unresolvedResp) return responseFiber(1);
      return null;
    }
  });

  // Fallback mounts directly inside sideResp with standalone=true
  const sideMeta = sideResp.querySelectorAll('[data-agy-powertools-root="turn-meta"]');
  assert.equal(sideMeta.length, 1);
  assert.equal(sideMeta[0].parentElement, sideResp);
  assert.equal(sideMeta[0]._rendered.props.turn.shortModel, 'SideFallbackModel');
  assert.equal(sideMeta[0]._rendered.props.standalone, true);

  // Subsequent mutation mounts hit responseDoneCache
  const readsAfterInitial = sideFiberReads;
  env.triggerMutationMount();
  env.triggerMutationMount();
  assert.equal(sideFiberReads, readsAfterInitial);

  // Unresolved side tab must NOT fall back to main conversation turns
  assert.equal(unresolvedResp.querySelectorAll('[data-agy-powertools-root="turn-meta"]').length, 0);
  env.dispose();
});

test('side composer lookup stops before main providers and rejects a detached fiber chain', async () => {
  const context = vm.createContext({ document: {} });
  vm.runInContext(readFileSync(new URL('../lib/native-client.js', import.meta.url), 'utf8'), context);
  const { composerCascadeId } = context.__agyNativeAdapter;
  const tab = createEl('div', { 'data-testid': 'side-question-tab-conversation' });
  const card = createEl('div', { class: 'surface-composer-card' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  tab.append(response, card);
  const main = { memoizedProps: { conversationId: 'conv-footer' } };
  tab.__reactFiber$test = { return: main };
  response.__reactFiber$test = { return: tab.__reactFiber$test };
  card.__reactFiber$test = { return: tab.__reactFiber$test };
  assert.equal(composerCascadeId(card), 'conv-footer');
  assert.equal(composerCascadeId(card, tab), '');
  const env = await mountConversation({ bodyChildren: [tab], turns: [makeTurn()],
    statesById: { inner: { conversationId: 'inner', turns: [{ ...makeTurn(), shortModel: 'Inner' }] } },
    fiberFor: el => el === response ? responseFiber() : null, composerCascadeIdFor: composerCascadeId });
  const meta = () => tab.querySelector('[data-agy-powertools-root="turn-meta"]');
  assert.equal(meta(), null);
  card.__reactFiber$test.memoizedProps = { cascadeId: 'inner' };
  env.triggerMutationMount();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(meta()?._rendered.props.turn.shortModel, 'Inner');
  card.__reactFiber$test.return = main;
  env.triggerMutationMount();
  assert.equal(meta(), null);
  assert.equal(tab.querySelector('[data-agy-powertools-root="completion"]'), null);
  env.dispose();
});

test('reused side response clears old stats and timing while awaiting B, on mismatch and on lost identity', async () => {
  const tab = createEl('div', { 'data-testid': 'subagent-tab-conversation', 'data-cascade-id': 'A' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  tab.append(response);
  let step = 1;
  const env = await mountConversation({ bodyChildren: [tab], turns: [makeTurn()],
    statesById: Object.fromEntries(['A', 'B'].map(id => [id, { conversationId: id, turns: [{ ...makeTurn(), shortModel: id }] }])),
    fiberFor: el => el === response ? responseFiber(step) : null });
  const check = model => {
    for (const kind of ['turn-meta', 'completion']) {
      const mounts = tab.querySelectorAll(`[data-agy-powertools-root="${kind}"]`);
      assert.equal(mounts.length, model ? 1 : 0);
      if (model) assert.equal(mounts[0]._rendered.props.turn.shortModel, model);
    }
  };
  check('A');
  tab.setAttribute('data-cascade-id', 'B');
  env.triggerMutationMount();
  check(null);
  await new Promise(resolve => setImmediate(resolve));
  check('B');
  tab.setAttribute('data-cascade-id', 'A');
  env.triggerMutationMount();
  check('A');
  step = 99;
  env.triggerMutationMount(response);
  check(null);
  step = 1;
  env.triggerMutationMount();
  check('A');
  tab.removeAttribute('data-cascade-id');
  env.triggerMutationMount();
  check(null);
  env.dispose();
});

test('late and replaced side action bars move the standalone footer without duplicating it', async () => {
  const tab = createEl('div', { 'data-testid': 'side-question-tab-conversation', 'data-cascade-id': 'side' });
  const response = createEl('div', { 'data-testid': 'agent-response' });
  tab.append(response);
  const env = await mountConversation({ bodyChildren: [tab], turns: [],
    statesById: { side: { conversationId: 'side', turns: [makeTurn()] } },
    fiberFor: el => el === response ? responseFiber() : null });
  const check = parent => {
    const mounts = tab.querySelectorAll('[data-agy-powertools-root="turn-meta"]');
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].parentElement, parent);
    assert.equal(mounts[0]._rendered.props.standalone, parent === response);
    assert.equal(tab.querySelector('[data-agy-powertools-root="response-actions"]'), null);
  };
  check(response);
  for (let i = 0; i < 2; i++) {
    const row = createEl('div').append(createEl('button', { 'aria-label': 'Copy' }));
    tab.append(row);
    env.triggerMutationMount();
    check(row);
    row.remove();
  }
  env.triggerMutationMount();
  check(response);
  env.dispose();
});

test('failed side requests back off across mutations and idle polls skip side scans', async () => {
  let now = Date.now(), attempts = 0;
  const clock = class extends Date { static now() { return now; } };
  const tab = createEl('div', { 'data-testid': 'side-question-tab-conversation', 'data-cascade-id': 'offline' });
  tab.append(createEl('div', { 'data-testid': 'agent-response' }));
  const env = await mountConversation({ bodyChildren: [tab], clock, turns: [makeTurn()], fiberFor: () => null,
    statesById: { get offline() { attempts++; return { conversationId: 'conv-footer', turns: [makeTurn()] }; } } });
  assert.equal(attempts, 1);
  assert.equal(tab.querySelector('[data-agy-powertools-root="turn-meta"]'), null);
  const poll = env.intervals.find(entry => entry.ms === 2000).fn;
  const doc = env.context.document;
  const query = doc.querySelectorAll;
  let scans = 0;
  doc.querySelectorAll = sel => {
    if (sel.includes('side-question-tab-conversation') || sel === '[data-testid="model-selector-trigger"]') scans++;
    return query(sel);
  };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  now += 2000;
  poll();
  await flush();
  assert.equal(scans, 0);
  env.triggerMutationMount();
  await flush();
  assert.equal(attempts, 1);
  now += 1000;
  env.triggerMutationMount();
  await flush();
  assert.equal(attempts, 2);
  now += 3000;
  poll();
  await flush();
  assert.equal(attempts, 2);
  now += 3000;
  env.triggerMutationMount();
  await flush();
  assert.equal(attempts, 3);
  env.dispose();
});
