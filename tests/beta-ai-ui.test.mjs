import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createIntentPredictor } from '../lib/intent-predictor.mjs';
import { redactSensitiveText } from '../lib/sensitive-text.mjs';

const betaAiSrc = readFileSync(new URL('../lib/native-beta-ai.js', import.meta.url), 'utf8');
const betaAiEvalSrc = `{\nconst redactSensitiveText = ${redactSensitiveText.toString()};\n${betaAiSrc}\n}`;

function createFakeDom() {
  const docListeners = [];

  class FakeText {
    constructor(value, ownerDocument) {
      this.nodeType = 3;
      this.nodeName = '#text';
      this.nodeValue = String(value ?? '');
      this.ownerDocument = ownerDocument;
      this.parentElement = null;
      this.isConnected = false;
    }
    get textContent() { return this.nodeValue; }
    set textContent(v) { this.nodeValue = String(v ?? ''); }
    remove() {
      if (this.parentElement) {
        this.parentElement.removeChild(this);
      }
    }
  }

  function matchSingleSelector(el, rawSel) {
    const sel = rawSel.trim();
    if (!sel) return false;
    if (sel === '*') return true;

    // Parse compound simple selector: tag#id.cls1.cls2[attr="val"][attr*="sub"][attr]
    let rest = sel;

    // Tag prefix
    const tagMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(rest);
    if (tagMatch) {
      if (el.tagName !== tagMatch[1].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }

    while (rest.length > 0) {
      if (rest[0] === '.') {
        const clsMatch = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
        if (!clsMatch) return false;
        const classes = String(el.className || '').split(/\s+/).filter(Boolean);
        if (!classes.includes(clsMatch[1])) return false;
        rest = rest.slice(clsMatch[0].length);
        continue;
      }
      if (rest[0] === '[') {
        const attrMatch = /^\[([a-zA-Z0-9_-]+)(?:([*^$]?)=["']([^"']*)["'])?\]/.exec(rest);
        if (!attrMatch) return false;
        const [, name, op, expected] = attrMatch;
        const actual = el.getAttribute(name);
        if (op === undefined) {
          if (actual === null) return false;
        } else if (op === '') {
          if (actual !== expected) return false;
        } else if (op === '*') {
          if (actual === null || !actual.includes(expected)) return false;
        } else if (op === '^') {
          if (actual === null || !actual.startsWith(expected)) return false;
        } else if (op === '$') {
          if (actual === null || !actual.endsWith(expected)) return false;
        }
        rest = rest.slice(attrMatch[0].length);
        continue;
      }
      return false;
    }
    return true;
  }

  function matchSelectorChain(el, chain) {
    // Support descendant combinator separated by spaces
    const parts = chain.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return false;
    if (!matchSingleSelector(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      let found = false;
      while (cur) {
        if (matchSingleSelector(cur, parts[i])) {
          found = true;
          cur = cur.parentElement;
          break;
        }
        cur = cur.parentElement;
      }
      if (!found) return false;
    }
    return true;
  }

  function matchesAny(el, selectorList) {
    return String(selectorList || '').split(',').some(part => matchSelectorChain(el, part));
  }

  function setConnectedTree(node, connected) {
    node.isConnected = connected;
    if (node.childNodes) {
      for (const child of node.childNodes) setConnectedTree(child, connected);
    }
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.nodeName = this.tagName;
      this.ownerDocument = ownerDocument;
      this._attrs = new Map();
      this.dataset = {};
      this.style = {};
      this.childNodes = [];
      this.parentElement = null;
      this.isConnected = false;
      this._listeners = [];
      this.type = '';
    }

    get innerHTML() {
      throw new Error('innerHTML getter is forbidden');
    }
    set innerHTML(_v) {
      throw new Error('innerHTML setter is forbidden');
    }
    get outerHTML() {
      throw new Error('outerHTML getter is forbidden');
    }
    set outerHTML(_v) {
      throw new Error('outerHTML setter is forbidden');
    }
    insertAdjacentHTML() {
      throw new Error('insertAdjacentHTML is forbidden');
    }

    get className() {
      return this._attrs.get('class') || '';
    }
    set className(val) {
      const s = String(val || '');
      if (s) this._attrs.set('class', s);
      else this._attrs.delete('class');
    }

    get href() {
      return this._attrs.get('href') || '';
    }
    set href(val) {
      this.setAttribute('href', val);
    }

    get children() {
      return this.childNodes.filter(n => n.nodeType === 1);
    }

    get firstChild() {
      return this.childNodes[0] || null;
    }

    get nextSibling() {
      if (!this.parentElement) return null;
      const list = this.parentElement.childNodes;
      const idx = list.indexOf(this);
      return idx >= 0 ? (list[idx + 1] || null) : null;
    }

    get textContent() {
      return this.childNodes.map(n => n.textContent).join('');
    }
    set textContent(val) {
      for (const child of [...this.childNodes]) {
        child.parentElement = null;
        setConnectedTree(child, false);
      }
      this.childNodes.length = 0;
      const str = String(val ?? '');
      if (str) {
        const textNode = new FakeText(str, this.ownerDocument);
        textNode.parentElement = this;
        textNode.isConnected = this.isConnected;
        this.childNodes.push(textNode);
      }
    }

    setAttribute(name, value) {
      const val = String(value);
      this._attrs.set(name, val);
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[key] = val;
      }
    }
    getAttribute(name) {
      return this._attrs.has(name) ? this._attrs.get(name) : null;
    }
    hasAttribute(name) {
      return this._attrs.has(name);
    }
    removeAttribute(name) {
      this._attrs.delete(name);
      if (name.startsWith('data-')) {
        const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        delete this.dataset[key];
      }
    }

    appendChild(child) {
      if (!child) return child;
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      setConnectedTree(child, this.isConnected);
      this.childNodes.push(child);
      return child;
    }
    append(...nodes) {
      for (const node of nodes) {
        if (typeof node === 'string') this.appendChild(new FakeText(node, this.ownerDocument));
        else if (node) this.appendChild(node);
      }
    }
    insertBefore(child, refNode) {
      if (!child) return child;
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      setConnectedTree(child, this.isConnected);
      const idx = refNode ? this.childNodes.indexOf(refNode) : -1;
      if (idx >= 0) this.childNodes.splice(idx, 0, child);
      else this.childNodes.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentElement = null;
        setConnectedTree(child, false);
      }
      return child;
    }
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
      else setConnectedTree(this, false);
    }

    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) {
        if (cur === this) return true;
      }
      return false;
    }

    matches(sel) {
      return matchesAny(this, sel);
    }
    closest(sel) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (cur.nodeType === 1 && cur.matches(sel)) return cur;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = node => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (child.matches(sel)) out.push(child);
            walk(child);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }

    addEventListener(type, fn, capture = false) {
      this._listeners.push({ type, fn, capture: Boolean(capture) });
    }
    removeEventListener(type, fn, capture = false) {
      const idx = this._listeners.findIndex(l => l.type === type && l.fn === fn && l.capture === Boolean(capture));
      if (idx >= 0) this._listeners.splice(idx, 1);
    }
    dispatchEvent(event) {
      const ev = event && typeof event === 'object' ? event : { type: String(event) };
      if (!ev.target) ev.target = this;
      if (typeof ev.preventDefault !== 'function') {
        ev.defaultPrevented = false;
        ev.preventDefault = () => { ev.defaultPrevented = true; };
      }
      if (typeof ev.stopPropagation !== 'function') {
        ev.propagationStopped = false;
        ev.stopPropagation = () => { ev.propagationStopped = true; };
      }
      for (const l of [...this._listeners]) {
        if (l.type === ev.type) l.fn(ev);
      }
      return !ev.defaultPrevented;
    }
    click() {
      this.dispatchEvent({ type: 'click', target: this });
    }
  }

  const document = {
    nodeType: 9,
    activeElement: null,
    head: null,
    body: null,
    documentElement: null,
    createElement(tag) { return new FakeElement(tag, document); },
    createTextNode(text) { return new FakeText(text, document); },
    querySelectorAll(sel) { return document.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return document.documentElement.querySelector(sel); },
    addEventListener(type, fn, capture = false) {
      docListeners.push({ type, fn, capture: Boolean(capture) });
    },
    removeEventListener(type, fn, capture = false) {
      const idx = docListeners.findIndex(l => l.type === type && l.fn === fn && l.capture === Boolean(capture));
      if (idx >= 0) docListeners.splice(idx, 1);
    },
    dispatchEvent(event) {
      const ev = event && typeof event === 'object' ? event : { type: String(event) };
      if (typeof ev.preventDefault !== 'function') {
        ev.defaultPrevented = false;
        ev.preventDefault = () => { ev.defaultPrevented = true; };
      }
      if (typeof ev.stopPropagation !== 'function') {
        ev.propagationStopped = false;
        ev.stopPropagation = () => { ev.propagationStopped = true; };
      }
      for (const l of [...docListeners]) {
        if (l.type === ev.type) l.fn(ev);
      }
      return !ev.defaultPrevented;
    },
    _listenerCount() { return docListeners.length; }
  };

  document.documentElement = new FakeElement('HTML', document);
  document.documentElement.isConnected = true;
  document.head = new FakeElement('HEAD', document);
  document.body = new FakeElement('BODY', document);
  document.documentElement.appendChild(document.head);
  document.documentElement.appendChild(document.body);

  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'className') el.className = v;
      else if (k === 'style' && v && typeof v === 'object') Object.assign(el.style, v);
      else if (v !== undefined && v !== null) el.setAttribute(k, v);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      if (typeof child === 'string' || typeof child === 'number') {
        el.appendChild(document.createTextNode(String(child)));
      } else {
        el.appendChild(child);
      }
    }
    return el;
  }

  return { document, h, FakeElement, FakeText };
}

function createFakeTimers() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map();

  function setTimeoutFn(fn, ms = 0) {
    const id = nextId++;
    tasks.set(id, { id, fn, runAt: now + Math.max(0, Number(ms) || 0) });
    return id;
  }
  function clearTimeoutFn(id) {
    tasks.delete(id);
  }
  function advance(ms) {
    const target = now + ms;
    while (true) {
      let nextTask = null;
      for (const task of tasks.values()) {
        if (task.runAt <= target && (!nextTask || task.runAt < nextTask.runAt)) {
          nextTask = task;
        }
      }
      if (!nextTask) break;
      tasks.delete(nextTask.id);
      now = nextTask.runAt;
      nextTask.fn();
    }
    now = target;
  }
  return { setTimeout: setTimeoutFn, clearTimeout: clearTimeoutFn, advance, pendingCount: () => tasks.size };
}

function createHarness(initialOpts = {}, { useFakeIO = false, useFakeTimers = false, initialNow = null } = {}) {
  const dom = createFakeDom();
  const timers = useFakeTimers ? createFakeTimers() : null;
  const ioInstances = [];
  const moInstances = [];
  const computedStyles = new WeakMap();
  let fakeNow = typeof initialNow === 'number' ? initialNow : null;
  const DateObj = fakeNow !== null
    ? new Proxy(Date, {
      get(target, prop, receiver) {
        if (prop === 'now') return () => fakeNow;
        return Reflect.get(target, prop, receiver);
      }
    })
    : Date;

  class FakeIntersectionObserver {
    constructor(cb, opts) {
      this.cb = cb;
      this.opts = opts;
      this.observed = new Set();
      this.disconnected = false;
      ioInstances.push(this);
    }
    observe(target) { this.observed.add(target); }
    unobserve(target) { this.observed.delete(target); }
    disconnect() { this.disconnected = true; this.observed.clear(); }
    trigger(target, isIntersecting = true) {
      this.cb([{ target, isIntersecting }]);
    }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      this.observeOpts = null;
      moInstances.push(this);
    }
    observe(_target, opts) { this.observeOpts = opts || null; }
    disconnect() { this.disconnected = true; }
    trigger(records) { this.cb(records); }
  }

  const windowObj = {
    document: dom.document,
    getComputedStyle: el => computedStyles.get(el) || { display: el?.style?.display || 'block' },
    MutationObserver: FakeMutationObserver,
    ...(useFakeIO ? { IntersectionObserver: FakeIntersectionObserver } : {}),
    ...(timers ? { setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout } : { setTimeout, clearTimeout })
  };

  const context = vm.createContext({
    document: dom.document,
    window: windowObj,
    URL,
    Promise,
    Set,
    Map,
    WeakMap,
    Object,
    Array,
    RegExp,
    Number,
    String,
    Boolean,
    JSON,
    Math,
    Date: DateObj,
    setTimeout: timers ? timers.setTimeout : setTimeout,
    clearTimeout: timers ? timers.clearTimeout : clearTimeout
  });
  vm.runInContext(betaAiEvalSrc, context);

  let opts = {
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: false,
    betaActivityTranslate: false,
    betaThinkingEngine: 'free',
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaComposerPredict: false,
    betaAiProvider: '',
    betaAiModel: '',
    betaAiTranslateModel: '',
    betaAiPredictModel: '',
    ...initialOpts
  };
  let convId = 'conv-1';
  let running = false;
  const subscribers = new Set();
  const requests = [];
  let requestHandler = async () => ({ ok: true });

  const env = {
    document: dom.document,
    window: windowObj,
    adapter: {},
    options: () => opts,
    currentId: () => convId,
    isTurnRunning: () => running,
    subscribe: fn => { subscribers.add(fn); return () => subscribers.delete(fn); },
    request: (method, params, timeoutMs) => {
      requests.push({ method, params, timeoutMs });
      return Promise.resolve(requestHandler(method, params, timeoutMs));
    },
    uiText: (zh, en) => (opts.language === 'en' ? en : zh),
    t: k => k
  };

  const flushMicrotasks = async (rounds = 6) => {
    for (let i = 0; i < rounds; i++) {
      await new Promise(resolve => setImmediate(resolve));
    }
  };

  return {
    dom,
    h: dom.h,
    document: dom.document,
    window: windowObj,
    context,
    api: context.__agyBetaAi,
    env,
    timers,
    ioInstances,
    moInstances,
    computedStyles,
    requests,
    setOptions: patch => { opts = { ...opts, ...patch }; },
    setConvId: id => { convId = id; },
    setRunning: val => { running = Boolean(val); },
    emit: () => { for (const fn of subscribers) fn(); },
    setRequestHandler: fn => { requestHandler = fn; },
    advanceNow: ms => { if (fakeNow !== null) fakeNow += ms; },
    flushMicrotasks
  };
}

// ---------------------------------------------------------------------------
// 1. Static Source Invariants
// ---------------------------------------------------------------------------
test('static invariants: zero middle dots, zero innerHTML, and --agy-fw-* font-weight CSS routing', () => {
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(betaAiSrc), false, 'Must contain zero middle dot characters');
  assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(betaAiSrc), false, 'Must be 100% innerHTML-free');
  assert.equal(/font-weight:(?:400|500|600)(?=[;}!])/.test(betaAiSrc), false, 'Must route CSS font-weight via --agy-fw-* vars');

  const harness = createHarness();
  assert.equal(typeof harness.api.mountBetaAi, 'function');
  assert.equal(typeof harness.api.extractThinkingMarkdown, 'function');
  assert.equal(typeof harness.api.renderSafeMarkdown, 'function');
  assert.equal(typeof harness.api.sliceParagraphs, 'function');
});

// ---------------------------------------------------------------------------
// 2. extractThinkingMarkdown
// ---------------------------------------------------------------------------
test('extractThinkingMarkdown preserves headings, paragraphs, bold, italic, inline code, fenced code blocks, links, and lists', () => {
  const { h, api } = createHarness();
  const root = h('div', { 'data-markdown-root': 'true' },
    h('h2', {}, 'Analysis Plan'),
    h('p', {},
      'Inspect ',
      h('code', {}, 'lib/native-ui.js'),
      ' with ',
      h('strong', {}, 'strict'),
      ' ',
      h('em', {}, 'isolation'),
      ' and check ',
      h('a', { href: 'https://example.com/spec' }, 'spec doc'),
      '.'
    ),
    h('pre', {},
      h('button', {}, 'Copy'),
      h('code', { className: 'language-js' }, 'const a = 1;\n\nconst b = 2;\n')
    ),
    h('ul', {},
      h('li', {}, 'First item'),
      h('li', {},
        'Second item',
        h('ul', {}, h('li', {}, 'Nested child'))
      )
    ),
    h('ol', { start: '2' },
      h('li', {}, 'Step two'),
      h('li', {}, 'Step three')
    ),
    h('div', { 'data-agy-powertools-root': 'ignored' }, 'Should not appear')
  );

  const md = api.extractThinkingMarkdown(root);
  assert.equal(md, [
    '## Analysis Plan',
    '',
    'Inspect `lib/native-ui.js` with **strict** *isolation* and check [spec doc](https://example.com/spec).',
    '',
    '```js',
    'const a = 1;',
    '',
    'const b = 2;',
    '```',
    '',
    '- First item',
    '- Second item',
    '  - Nested child',
    '',
    '2. Step two',
    '3. Step three'
  ].join('\n'));
});

// ---------------------------------------------------------------------------
// 3. sliceParagraphs
// ---------------------------------------------------------------------------
test('sliceParagraphs splits fence-safely and holds unstable streaming tail', () => {
  const { api } = createHarness();

  const mdWithCode = [
    'First paragraph.',
    '',
    '```ts',
    'function foo() {',
    '',
    '  return 1;',
    '}',
    '```',
    '',
    'Final paragraph.'
  ].join('\n');

  const done = api.sliceParagraphs(mdWithCode, false);
  assert.equal(done.pendingTail, '');
  assert.equal(done.ready.length, 3);
  assert.equal(done.ready[0], 'First paragraph.');
  assert.equal(done.ready[1], '```ts\nfunction foo() {\n\n  return 1;\n}\n```');
  assert.equal(done.ready[2], 'Final paragraph.');

  // Streaming: holds unfinished tail paragraph
  const streaming = api.sliceParagraphs('First paragraph.\n\nSecond still typing', true);
  assert.deepEqual(Array.from(streaming.ready), ['First paragraph.']);
  assert.equal(streaming.pendingTail, 'Second still typing');

  // Streaming: unclosed code fence with internal blank line stays intact in pendingTail
  const unclosed = api.sliceParagraphs('Intro.\n\n```py\nx = 1\n\ny = 2', true);
  assert.deepEqual(Array.from(unclosed.ready), ['Intro.']);
  assert.equal(unclosed.pendingTail, '```py\nx = 1\n\ny = 2');

  // Streaming: paragraph terminated by trailing blank line outside fence is ready
  const terminated = api.sliceParagraphs('First.\n\nSecond.\n\n', true);
  assert.deepEqual(Array.from(terminated.ready), ['First.', 'Second.']);
  assert.equal(terminated.pendingTail, '');

  // Streaming: single incomplete paragraph held in pendingTail
  const single = api.sliceParagraphs('Only one unfinished line', true);
  assert.deepEqual(Array.from(single.ready), []);
  assert.equal(single.pendingTail, 'Only one unfinished line');
});

// ---------------------------------------------------------------------------
// 4. renderSafeMarkdown
// ---------------------------------------------------------------------------
test('renderSafeMarkdown renders rich markdown safely without innerHTML or unsafe links', () => {
  const { h, document, api } = createHarness();
  const container = h('div');

  const md = [
    '### Summary',
    '',
    'Check **bold**, *italic*, `code_var`, and `my_var_name` plus [Safe](https://example.com/a) and [BadJS](javascript:alert(1)) and [BadHttp](http://insecure.example) and <script>alert(1)</script>.',
    '',
    '```js',
    'const x = "<img onerror=alert(1)>";',
    '```',
    '',
    '- Alpha',
    '- Beta',
    '  - Sub-item',
    '',
    '1. First',
    '2. Second'
  ].join('\n');

  api.renderSafeMarkdown(container, md, document);

  const h3 = container.querySelector('h3');
  assert.ok(h3);
  assert.equal(h3.textContent, 'Summary');

  const p = container.querySelector('p');
  assert.ok(p);
  assert.equal(p.querySelector('strong')?.textContent, 'bold');
  assert.equal(p.querySelector('em')?.textContent, 'italic');
  const inlineCodes = p.querySelectorAll('code');
  assert.equal(inlineCodes.length, 2);
  assert.equal(inlineCodes[0].textContent, 'code_var');
  assert.equal(inlineCodes[1].textContent, 'my_var_name');

  // Only the https: link is rendered as <a>, with rel="noopener noreferrer"
  const links = container.querySelectorAll('a');
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), 'https://example.com/a');
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(links[0].getAttribute('target'), '_blank');
  assert.equal(links[0].textContent, 'Safe');

  // Unsafe links rendered safely as text, raw <script> rendered as inert text (no <script> element)
  assert.equal(container.querySelector('script'), null);
  assert.ok(p.textContent.includes('BadJS'));
  assert.ok(p.textContent.includes('<script>alert(1)</script>'));

  // Fenced code block
  const preCode = container.querySelector('pre code');
  assert.ok(preCode);
  assert.equal(preCode.getAttribute('data-lang'), 'js');
  assert.equal(preCode.textContent, 'const x = "<img onerror=alert(1)>";');

  // Lists including nested list
  const ul = container.querySelector('ul');
  assert.ok(ul);
  assert.equal(ul.children.length, 2);
  assert.equal(ul.querySelector('li ul li')?.textContent, 'Sub-item');

  const ol = container.querySelector('ol');
  assert.ok(ol);
  assert.equal(ol.children.length, 2);
  assert.equal(ol.children[0].textContent, 'First');
});

// ---------------------------------------------------------------------------
// 5. Thinking-Only Translation: Scope, Lazy Viewport, Streaming Deltas, Replace/Bilingual, Toggle
// ---------------------------------------------------------------------------
test('Thinking-only translation respects strict scope, display:contents IntersectionObserver laziness, streaming deltas, replace/bilingual modes, and Original/Translated toggle', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeIO: true });
  const { h, document, api, env, ioInstances, computedStyles, requests, flushMicrotasks } = harness;

  // Build conversation DOM with:
  // 1) An expanded thinking block inside a display:contents wrapper
  // 2) A collapsed thinking block (aria-expanded="false")
  // 3) Tool group, worked-for, stage update, and planner response text (MUST NEVER BE TOUCHED!)
  const thinkingMd = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Inspecting the parser and verifying edge cases.')
  );
  const displayContentsWrap = h('div', { style: { display: 'contents' } }, thinkingMd);
  const thinkingOuter = h('div', { className: 'thinking-block' },
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 3s'),
    displayContentsWrap
  );
  computedStyles.set(displayContentsWrap, { display: 'contents' });
  computedStyles.set(thinkingMd, { display: 'contents' });
  computedStyles.set(thinkingOuter, { display: 'block' });

  const collapsedThinking = h('div', { className: 'thinking-collapsed' },
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'false' }, 'Thought for 1s')
  );
  const toolGroup = h('div', { 'data-testid': 'tool-group-collapsible' },
    h('div', { 'data-markdown-root': 'true' }, h('p', {}, 'Tool output must not translate'))
  );
  const workedFor = h('div', { 'data-testid': 'worked-for-collapsible' }, 'Worked for 4s');
  const stageUpdate = h('div', { className: 'stage-update' }, 'Running verification steps');
  const plannerResponse = h('div', { 'data-testid': 'planner-response-text' },
    h('div', { 'data-markdown-root': 'true' }, h('p', {}, 'Final English answer must not translate.'))
  );

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'agent-response' },
      thinkingOuter,
      collapsedThinking,
      toolGroup,
      workedFor,
      stageUpdate,
      plannerResponse
    )
  );
  document.body.appendChild(convView);

  let resolveTranslate;
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      return new Promise(resolve => { resolveTranslate = { resolve, params }; });
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Viewport lazy: offscreen thinking block MUST NOT fire translation before intersection!
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 0);
  assert.equal(ioInstances.length, 1);
  assert.equal(ioInstances[0].opts.rootMargin, '400px 0px');
  // Climbed past display:contents to observe thinkingOuter
  assert.equal(ioInstances[0].observed.has(thinkingOuter), true);

  // Trigger intersection -> now translation starts!
  ioInstances[0].trigger(thinkingOuter, true);
  await flushMicrotasks();

  const translateReqs = requests.filter(r => r.method === 'beta.translateThinking');
  assert.equal(translateReqs.length, 1);
  assert.equal(translateReqs[0].params.text, 'Inspecting the parser and verifying edge cases.');
  assert.equal(translateReqs[0].params.targetLang, 'zh-CN');

  // Native markdown subtree is NEVER mutated
  assert.equal(thinkingMd.textContent, 'Inspecting the parser and verifying edge cases.');

  // Stream partial delta via globalThis.__agyBetaTranslateDelta
  harness.context.__agyBetaTranslateDelta(translateReqs[0].params.reqId, '正在检查解析器');
  assert.equal(thinkingMd.getAttribute('data-agy-translate-hidden'), 'true');
  const translateRoot = displayContentsWrap.querySelector('[data-agy-translate-root="thinking"]');
  assert.ok(translateRoot);
  assert.equal(translateRoot.getAttribute('data-agy-powertools-root'), 'beta-translate');
  assert.ok(translateRoot.querySelector('.agy-beta-translate-body').textContent.includes('正在检查解析器'));
  harness.context.__agyBetaTranslateDelta(translateReqs[0].params.reqId, '并验证', 'append');
  harness.context.__agyBetaTranslateDelta(translateReqs[0].params.reqId, '边界情况', 'append');
  assert.equal(translateRoot.querySelector('.agy-beta-translate-body').textContent, '正在检查解析器并验证边界情况');
  harness.context.__agyBetaTranslateDelta(translateReqs[0].params.reqId, '检查完毕');
  assert.equal(translateRoot.querySelector('.agy-beta-translate-body').textContent, '检查完毕');

  // Resolve final translation
  resolveTranslate.resolve({
    ok: true,
    text: '正在检查解析器并验证边界情况。',
    cached: false,
    engineUsed: 'ai'
  });
  await flushMicrotasks();

  assert.equal(translateRoot.querySelector('.agy-beta-translate-body').textContent, '正在检查解析器并验证边界情况。');
  assert.equal(thinkingMd.getAttribute('data-agy-translate-hidden'), 'true');
  assert.equal(thinkingMd.hasAttribute('data-agy-translate-bilingual-src'), false);

  // Verify non-thinking blocks were NEVER touched
  assert.equal(toolGroup.querySelector('[data-agy-translate-root]'), null);
  assert.equal(workedFor.textContent, 'Worked for 4s');
  assert.equal(stageUpdate.textContent, 'Running verification steps');
  assert.equal(plannerResponse.querySelector('[data-agy-translate-root]'), null);
  assert.equal(plannerResponse.textContent, 'Final English answer must not translate.');
  assert.equal(collapsedThinking.querySelector('[data-agy-translate-root]'), null);

  // Per-block Original / Translated toggle pill
  const toggleBtn = translateRoot.querySelector('[data-testid="agy-thinking-translate-toggle"]');
  assert.ok(toggleBtn);
  assert.equal(toggleBtn.textContent, '原文');

  toggleBtn.click();
  assert.equal(thinkingMd.hasAttribute('data-agy-translate-hidden'), false);
  assert.equal(translateRoot.querySelector('.agy-beta-translate-body').textContent, '');
  assert.equal(translateRoot.querySelector('[data-testid="agy-thinking-translate-toggle"]').textContent, '译文');

  // Toggle back to translated
  translateRoot.querySelector('[data-testid="agy-thinking-translate-toggle"]').click();
  assert.equal(thinkingMd.getAttribute('data-agy-translate-hidden'), 'true');
  assert.equal(translateRoot.querySelector('.agy-beta-translate-body').textContent, '正在检查解析器并验证边界情况。');

  // Switch display mode to 'bilingual' without making extra RPCs
  harness.setOptions({ betaThinkingDisplay: 'bilingual' });
  controller.sync();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);
  assert.equal(thinkingMd.hasAttribute('data-agy-translate-hidden'), false);
  assert.equal(thinkingMd.getAttribute('data-agy-translate-bilingual-src'), 'true');
  assert.equal(translateRoot.getAttribute('data-agy-translate-mode'), 'bilingual');

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 6. Manual Mode + Subagent Tab Scope
// ---------------------------------------------------------------------------
test('Thinking manual trigger mode waits for user click and supports subagent-tab-conversation', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'manual'
  });
  const { h, document, api, env, requests, flushMicrotasks } = harness;

  const subMd = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Checking subagent search results.')
  );
  const subTab = h('div', { 'data-testid': 'subagent-tab-conversation' },
    h('div', {},
      h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
      h('div', {}, subMd)
    )
  );
  document.body.appendChild(subTab);

  harness.setRequestHandler(method => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: '正在检查子智能体搜索结果。', cached: false, engineUsed: 'free' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Manual mode MUST NOT auto-translate and mounts trigger button at the TOP before nativeMd (Issue #152)
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 0);
  const manualBtn = subTab.querySelector('[data-testid="agy-thinking-translate-btn"]');
  assert.ok(manualBtn);
  assert.equal(manualBtn.textContent, '翻译思考过程');
  assert.equal(subMd.hasAttribute('data-agy-translate-hidden'), false);
  const manualRoot = subTab.querySelector('[data-agy-translate-root="thinking"]');
  assert.ok(manualRoot);
  assert.equal(manualRoot.getAttribute('data-agy-translate-placement'), 'top');
  assert.equal(manualRoot.nextSibling, subMd, 'Manual translate bar must be placed before nativeMd so long thinking blocks need no scrolling');

  // Click triggers translation on demand; once translated, root moves cleanly after nativeMd
  manualBtn.click();
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);
  assert.equal(subMd.getAttribute('data-agy-translate-hidden'), 'true');
  assert.equal(subTab.querySelector('.agy-beta-translate-body').textContent, '正在检查子智能体搜索结果。');
  assert.equal(manualRoot.getAttribute('data-agy-translate-placement'), 'bottom');
  assert.equal(subMd.nextSibling, manualRoot);
  const toggleBtn = subTab.querySelector('[data-testid="agy-thinking-translate-toggle"]');
  assert.ok(toggleBtn);

  // Toggling to Original places the toggle button back at the top for long thinking blocks
  toggleBtn.click();
  assert.equal(subMd.hasAttribute('data-agy-translate-hidden'), false);
  assert.equal(manualRoot.getAttribute('data-agy-translate-placement'), 'top');
  assert.equal(manualRoot.nextSibling, subMd);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 7. Streaming Thinking Block Holds Pending Tail and Flushes After 480ms Idle
// ---------------------------------------------------------------------------
test('Streaming thinking block translates ready paragraphs immediately and flushes pendingTail after 480ms idle', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeTimers: true });
  const { h, document, api, env, timers, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }),
    'Thinking...'
  );
  const mdEl = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'First finished thought.'),
    h('p', {}, 'Second unstable tail')
  );
  const view = h('div', { 'data-testid': 'conversation-view' },
    h('div', {}, trigger, h('div', {}, mdEl))
  );
  document.body.appendChild(view);

  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: `[ZH] ${params.text}`, cached: false, engineUsed: 'free' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Only the ready paragraph is translated immediately; pendingTail is held
  let tReqs = requests.filter(r => r.method === 'beta.translateThinking');
  assert.equal(tReqs.length, 1);
  assert.equal(tReqs[0].params.text, 'First finished thought.');

  // Advance 400ms (< 480ms): still held!
  timers.advance(400);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);

  // Advance another 100ms (total 500ms >= 480ms): pendingTail flushes with contextPrev!
  timers.advance(100);
  await flushMicrotasks();
  tReqs = requests.filter(r => r.method === 'beta.translateThinking');
  assert.equal(tReqs.length, 2);
  assert.equal(tReqs[1].params.text, 'Second unstable tail');
  assert.equal(tReqs[1].params.contextPrev, 'First finished thought.');

  // When streaming completes with same text, already translated paragraphs are NOT re-requested
  trigger.textContent = 'Thought for 4s';
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  assert.ok(view.querySelector('.agy-beta-translate-body').textContent.includes('[ZH] First finished thought.'));
  assert.ok(view.querySelector('.agy-beta-translate-body').textContent.includes('[ZH] Second unstable tail'));

  controller.dispose();
});

// ---------------------------------------------------------------------------
test('Issue #822: a thinking block remounted after streaming requests only its missing paragraph', async t => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeTimers: true });
  const { h, document, api, env, requests, flushMicrotasks } = harness;
  const markdown = () => h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'First finished thought.'),
    h('p', {}, 'Second finished thought.'),
    h('p', {}, 'Tail still arriving.'));
  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }), 'Thinking...');
  const wrap = h('div', {}, markdown());
  const view = h('div', { 'data-testid': 'conversation-view' }, h('div', {}, trigger, wrap));
  document.body.appendChild(view);
  let releaseTail;
  harness.setRequestHandler((method, params) => {
    if (method !== 'beta.translateThinking') return { ok: true };
    const reply = { ok: true, text: `[ZH] ${params.text}` };
    return params.text.startsWith('Tail') ? new Promise(resolve => { releaseTail = () => resolve(reply); }) : reply;
  });
  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());
  await flushMicrotasks();
  const texts = () => requests.filter(r => r.method === 'beta.translateThinking').map(r => r.params.text);
  assert.deepEqual(texts(), ['First finished thought.', 'Second finished thought.']);

  // The app rebuilds the block when thinking ends, before the tail was translated.
  trigger.textContent = 'Thought for 4s';
  wrap.firstChild.remove();
  wrap.appendChild(markdown());
  controller.sync();
  await flushMicrotasks();
  const shown = () => view.querySelector('.agy-beta-translate-body').textContent;
  assert.deepEqual(texts().slice(2), ['Tail still arriving.']);
  assert.ok(shown().includes('[ZH] First finished thought.') && shown().includes('[ZH] Second finished thought.'));
  releaseTail();
  await flushMicrotasks();
  assert.ok(shown().includes('[ZH] Tail still arriving.'));
  controller.sync();
  await flushMicrotasks();
  assert.equal(texts().length, 3);
});

test('a completed turn checks the host even when virtualization leaves old or no visible turns', async () => {
  const harness = createHarness({ enabled: true, betaComposerPredict: true });
  const { h, document, api, env, requests, flushMicrotasks } = harness;
  const user = h('div', { 'data-testid': 'user-input-step' }, 'Earlier prompt');
  const assistant = h('div', { 'data-testid': 'agent-response' }, 'Earlier reply');
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const composer = h('div', { className: 'surface-composer-card' },
    h('div', { 'data-testid': 'agent-input-box' }, h('div', {}, editor)));
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' }, user, assistant, composer));
  harness.setRequestHandler(() => ({ ok: true, suggestion: 'Follow up' }));
  const controller = api.mountBetaAi(env);
  const completeTurn = async () => {
    harness.setRunning(true);
    harness.emit();
    harness.setRunning(false);
    harness.emit();
    await flushMicrotasks();
  };
  try {
    await completeTurn();
    await completeTurn();
    user.remove();
    assistant.remove();
    await completeTurn();
    const predictions = requests.filter(request => request.method === 'beta.predictIntent');
    assert.equal(predictions.length, 3);
    assert.equal(predictions[0].params.turnId, predictions[1].params.turnId);
    assert.equal(predictions[2].params.turns.length, 0);
    assert.equal(predictions[2].params.conversationId, 'conv-1');
  } finally {
    controller.dispose();
  }
});

// 8. Composer Ghost Text: Trigger ONLY on running -> idle when empty, Tab accept without send
// ---------------------------------------------------------------------------
test('Composer ghost text triggers only on running -> idle when empty, hides native placeholder via CSS attr, and accepts via Tab without submitting', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaComposerPredict: true
  });
  const { h, document, api, env, computedStyles, requests, flushMicrotasks, moInstances } = harness;

  const placeholder = h('div', { className: 'lexical-placeholder' }, 'Ask anything...');
  const editor = h('div', { contenteditable: 'true', role: 'textbox' }, '\u200b'); // Lexical empty zero-width space
  const editorContainer = h('div', { className: 'editor-wrap' }, editor, placeholder);
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editorContainer);
  const composerCard = h('div', { className: 'surface-composer-card' }, inputBox);

  // Subagent popup composer & search input should be ignored
  const subagentPopup = h('div', { 'data-testid': 'agy-subagent-popover' },
    h('div', { contenteditable: 'true', role: 'textbox' })
  );
  const searchBox = h('div', { role: 'search' },
    h('div', { contenteditable: 'true', role: 'textbox' })
  );

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' },
      h('div', { 'data-testid': 'user-message-bubble' }, 'Fix the login bug')
    ),
    h('div', { 'data-testid': 'agent-response' },
      h('div', { 'data-testid': 'planner-response-text' }, 'Fixed the token expiry check in auth.js.')
    ),
    composerCard
  );
  document.body.appendChild(subagentPopup);
  document.body.appendChild(searchBox);
  document.body.appendChild(convView);

  computedStyles.set(editor, {
    fontFamily: 'Inter, sans-serif',
    fontSize: '14px',
    lineHeight: '20px',
    paddingTop: '8px',
    paddingLeft: '12px'
  });

  harness.setRequestHandler(method => {
    if (method === 'beta.predictIntent') {
      return { ok: true, suggestion: '顺便补充一下单元测试' };
    }
    return { ok: true };
  });

  // Mount while idle: MUST NOT trigger prediction!
  const controller = api.mountBetaAi(env);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // Transition idle -> running: still no prediction
  harness.setRunning(true);
  harness.emit();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // Transition running -> idle with empty composer: triggers prediction ONCE!
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();

  const predReqs = requests.filter(r => r.method === 'beta.predictIntent');
  assert.equal(predReqs.length, 1);
  assert.equal(predReqs[0].params.conversationId, 'conv-1');
  assert.equal(predReqs[0].params.language, 'zh-CN');
  assert.deepEqual(JSON.parse(JSON.stringify(predReqs[0].params.turns)), [
    { user: 'Fix the login bug', assistant: 'Fixed the token expiry check in auth.js.' }
  ]);

  // Repeated sync while idle MUST NOT trigger a second prediction for the same turn
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);

  // Verify ghost overlay visual attributes & typography
  assert.equal(editorContainer.getAttribute('data-agy-ghost-active'), 'true');
  const ghost = editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(ghost);
  assert.equal(ghost.getAttribute('data-agy-powertools-root'), 'beta-ghost');
  assert.equal(ghost.querySelector('.agy-beta-ghost-label')?.textContent, '顺便补充一下单元测试');
  assert.equal(ghost.querySelector('kbd.agy-ghost-tab')?.textContent, 'Tab');
  assert.equal(ghost.style.fontSize, '14px');
  assert.equal(ghost.style.paddingLeft, '12px');
  // Lexical editor DOM was NOT mutated while idle
  assert.equal(editor.textContent, '\u200b');

  // Verify Tab is ignored when focus is outside composer
  document.activeElement = document.body;
  const tabOutside = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: document.body };
  document.dispatchEvent(tabOutside);
  assert.equal(tabOutside.defaultPrevented, false);
  assert.ok(editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]'));

  // Verify Tab is ignored when IME composing
  document.activeElement = editor;
  const tabComposing = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: true, target: editor };
  document.dispatchEvent(tabComposing);
  assert.equal(tabComposing.defaultPrevented, false);
  assert.ok(editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]'));

  const nativeSuggestion = h('span', { 'data-testid': 'composer-inline-suggestion', 'aria-hidden': 'true' }, 'Native continuation');
  inputBox.appendChild(nativeSuggestion);
  const nativeTab = { type: 'keydown', key: 'Tab', target: editor };
  document.dispatchEvent(nativeTab);
  assert.equal(nativeTab.defaultPrevented, false);
  assert.equal(nativeTab.propagationStopped, false);
  assert.equal(editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(editorContainer.hasAttribute('data-agy-ghost-active'), false);
  assert.equal(placeholder.textContent, 'Ask anything...');
  controller.sync();
  assert.equal(editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]'), null);

  nativeSuggestion.style.display = 'none';
  controller.sync();
  assert.equal(editorContainer.getAttribute('data-agy-ghost-active'), 'true');
  const mentions = h('div', { role: 'listbox' }, h('div', { role: 'option' }, 'File'));
  inputBox.appendChild(mentions);
  moInstances[0].trigger([{ type: 'childList', target: inputBox, addedNodes: [mentions] }]);
  assert.equal(editorContainer.hasAttribute('data-agy-ghost-active'), false);
  mentions.remove();
  controller.sync();
  assert.equal(editorContainer.getAttribute('data-agy-ghost-active'), 'true');
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);

  // Verify Shift+Tab is ignored
  const shiftTab = { type: 'keydown', key: 'Tab', shiftKey: true, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(shiftTab);
  assert.equal(shiftTab.defaultPrevented, false);

  // Verify plain Tab accepts suggestion via execCommand('insertText'), clears ghost, and NEVER sends Enter!
  const execCalls = [];
  let enterFired = false;
  editor.addEventListener('keydown', e => { if (e.key === 'Enter') enterFired = true; });
  document.execCommand = (cmd, showUi, val) => {
    execCalls.push({ cmd, showUi, val });
    editor.textContent = val;
    return true;
  };

  const tabAccept = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(tabAccept);
  assert.equal(tabAccept.defaultPrevented, true);
  assert.equal(tabAccept.propagationStopped, true);
  assert.deepEqual(execCalls, [{ cmd: 'insertText', showUi: false, val: '顺便补充一下单元测试' }]);
  assert.equal(editor.textContent, '顺便补充一下单元测试');
  assert.equal(enterFired, false);
  assert.equal(editorContainer.hasAttribute('data-agy-ghost-active'), false);
  assert.equal(editorContainer.querySelector('[data-testid="agy-composer-ghost-text"]'), null);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 9. Ghost Text Fallback to beforeinput + Hide & Abort on Typing, Chat Switch, Non-Empty Tab
// ---------------------------------------------------------------------------
test('Composer ghost text aborts on typing, compositionstart, and chat switch, falls back to beforeinput, and ignores Tab when non-empty', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'en',
    betaComposerPredict: true
  });
  const { h, document, api, env, requests, flushMicrotasks } = harness;

  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', {}, editor);
  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Run tests'),
    h('div', { 'data-testid': 'agent-response' }, 'All tests passed.'),
    h('div', { 'data-testid': 'agent-input-box' }, editorWrap)
  );
  document.body.appendChild(convView);

  let pendingPredict = null;
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.predictIntent') {
      return new Promise(resolve => { pendingPredict = { resolve, reqId: params.reqId }; });
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);

  // Trigger running -> idle
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();

  assert.ok(pendingPredict);
  const firstReqId = pendingPredict.reqId;

  // User starts typing while prediction is in flight -> immediately calls beta.abortPredict!
  editor.textContent = 'H';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.ok(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === firstReqId));

  // Stale response resolving after abort MUST NOT mount ghost
  pendingPredict.resolve({ ok: true, suggestion: 'Commit the changes' });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);

  // Next turn finishes while editor is NON-empty -> MUST NOT trigger prediction
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);

  // Clear editor, run a new turn with changed response -> triggers prediction
  editor.textContent = '';
  convView.querySelector('[data-testid="agent-response"]').textContent = 'Build succeeded with zero warnings.';
  pendingPredict = null;
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();

  assert.ok(pendingPredict);
  const secondReqId = pendingPredict.reqId;

  // Switch conversation while in-flight -> aborts prediction
  harness.setConvId('conv-2');
  harness.emit();
  assert.ok(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === secondReqId));

  // New turn in conv-2 completes -> shows ghost -> test fallback to beforeinput (no execCommand)
  pendingPredict = null;
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  pendingPredict.resolve({ ok: true, suggestion: 'Deploy to staging' });
  await flushMicrotasks();

  assert.ok(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'));

  // If editor becomes non-empty before Tab, Tab is ignored
  document.activeElement = editor;
  editor.textContent = 'Manual text';
  const nonEmptyTab = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(nonEmptyTab);
  assert.equal(nonEmptyTab.defaultPrevented, false);

  // Restore empty editor & verify beforeinput fallback when execCommand is unavailable
  editor.textContent = '';
  const beforeInputs = [];
  editor.addEventListener('beforeinput', e => beforeInputs.push(e));
  const fallbackTab = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(fallbackTab);
  assert.equal(fallbackTab.defaultPrevented, true);
  assert.equal(beforeInputs.length, 1);
  assert.equal(beforeInputs[0].inputType, 'insertText');
  assert.equal(beforeInputs[0].data, 'Deploy to staging');

  // Test compositionstart hides ghost immediately
  convView.querySelector('[data-testid="agent-response"]').textContent = 'Staging deploy finished.';
  pendingPredict = null;
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  pendingPredict.resolve({ ok: true, suggestion: 'Run smoke tests' });
  await flushMicrotasks();
  assert.ok(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'));

  document.dispatchEvent({ type: 'compositionstart', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(editorWrap.hasAttribute('data-agy-ghost-active'), false);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 10. Complete Cleanup on dispose()
// ---------------------------------------------------------------------------
test('dispose() removes styles, observers, listeners, __agyBetaTranslateDelta, DOM roots/attributes, and aborts all in-flight RPCs', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaComposerPredict: true
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, moInstances, timers, requests, flushMicrotasks } = harness;

  const thinkingMd = h('div', { 'data-markdown-root': 'true' }, h('p', {}, 'Pending thinking block.'));
  const thinkingWrap = h('div', {},
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 1s'),
    h('div', {}, thinkingMd)
  );
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', {}, editor);
  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Hello'),
    h('div', { 'data-testid': 'agent-response' },
      thinkingWrap,
      h('div', { 'data-testid': 'planner-response-text' }, 'Hi there!')
    ),
    h('div', { 'data-testid': 'agent-input-box' }, editorWrap)
  );
  document.body.appendChild(convView);

  // Keep both translateThinking and predictIntent in flight!
  harness.setRequestHandler(method => {
    if (method === 'beta.translateThinking' || method === 'beta.predictIntent') {
      return new Promise(() => {});
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  ioInstances[0].trigger(thinkingMd, true);
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();

  const translateReq = requests.find(r => r.method === 'beta.translateThinking');
  const predictReq = requests.find(r => r.method === 'beta.predictIntent');
  assert.ok(translateReq);
  assert.ok(predictReq);

  // Stream partial delta so data-agy-translate-hidden is applied before dispose
  harness.context.__agyBetaTranslateDelta(translateReq.params.reqId, '部分译文');
  assert.equal(thinkingMd.getAttribute('data-agy-translate-hidden'), 'true');
  assert.ok(document.head.querySelector('style[data-agy-beta-ai-style]'));
  assert.equal(typeof harness.context.__agyBetaTranslateDelta, 'function');

  controller.dispose();

  // Style removed
  assert.equal(document.head.querySelector('style[data-agy-beta-ai-style]'), null);
  // Global delta hook removed
  assert.equal(harness.context.__agyBetaTranslateDelta, undefined);
  // Observers disconnected
  assert.ok(ioInstances.every(io => io.disconnected));
  assert.ok(moInstances.every(mo => mo.disconnected));
  // Listeners removed
  assert.equal(document._listenerCount(), 0);
  // Pending timers cleared
  assert.equal(timers.pendingCount(), 0);
  // All DOM nodes & attributes cleaned
  assert.equal(document.querySelector('[data-agy-translate-root="thinking"]'), null);
  assert.equal(document.querySelector('[data-agy-translate-hidden]'), null);
  assert.equal(document.querySelector('[data-agy-translate-bilingual-src]'), null);
  assert.equal(document.querySelector('[data-agy-ghost-active]'), null);
  assert.equal(document.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  // In-flight RPCs aborted
  assert.ok(requests.some(r => r.method === 'beta.abortTranslate' && r.params.reqId === translateReq.params.reqId));
  assert.ok(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === predictReq.params.reqId));
});

test('Antigravity 2.35+ pointer-events-none composer placeholder CSS rule and .cursor-edit thinking fallback work cleanly', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaComposerPredict: true
  });
  const { h, document, api, env, requests, flushMicrotasks } = harness;

  const cursorEdit = h('div', { className: 'cursor-edit group relative text-secondary-foreground pl-2' },
    h('p', {}, 'Checking Antigravity fallback wrapper without data-markdown-root.')
  );
  const scrollWrap = h('div', { className: 'overflow-y-auto pl-3 pt-0.5' }, h('div', {}, cursorEdit));
  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'agent-response' },
      h('div', { className: 'relative' },
        h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
        scrollWrap
      )
    )
  );
  document.body.appendChild(convView);

  harness.setRequestHandler(method => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: '正在检查不含 data-markdown-root 的思考正文容器。', cached: false, engineUsed: 'free' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  const styleCss = document.head.querySelector('style[data-agy-beta-ai-style]')?.textContent || '';
  assert.match(styleCss, /\[data-agy-ghost-active="true"\][^}]*\.pointer-events-none/);
  assert.equal(cursorEdit.getAttribute('data-agy-translate-hidden'), 'true');
  const translated = scrollWrap.querySelector('[data-agy-translate-root="thinking"]');
  assert.ok(translated, 'translated root should mount inside the native scroll wrapper next to .cursor-edit');
  assert.equal(translated.parentElement, cursorEdit.parentElement);
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 12. Thinking Re-open Zero-Reload Cache (Pre-IO Zero Flash) + Flush-Left Pill CSS
// ---------------------------------------------------------------------------
test('Thinking block re-open after streaming hits cache synchronously before IntersectionObserver fires and uses flush-left pill CSS', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, timers, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }),
    'Thinking...'
  );
  const mdEl = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'First streamed paragraph.'),
    h('p', {}, 'Second streamed paragraph.')
  );
  const bodyWrap = h('div', {}, mdEl);
  const blockWrap = h('div', {}, trigger, bodyWrap);
  const convView = h('div', { 'data-testid': 'conversation-view' }, blockWrap);
  document.body.appendChild(convView);

  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: `[译] ${params.text}`, cached: false, engineUsed: 'free' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Verify flush-left pill CSS and status breathing animation + reduced-motion rules
  const styleCss = document.head.querySelector('style[data-agy-beta-ai-style]')?.textContent || '';
  assert.match(styleCss, /\.agy-beta-pill\{[^}]*margin-left:-6px[^}]*border:1px solid transparent/);
  assert.match(styleCss, /\.agy-beta-translate-btn\{[^}]*margin-left:0/);
  assert.match(styleCss, /\.agy-beta-translate-bar \.agy-beta-pill ~ \.agy-beta-pill[^}]*margin-left:0/);
  assert.match(styleCss, /\.agy-beta-status\{[^}]*animation:agy-ghost-breathe 1\.8s ease-in-out infinite/);
  assert.match(styleCss, /@media \(prefers-reduced-motion: reduce\)\{[^}]*\.agy-beta-status\{animation:none!important\}/);

  // Become visible while streaming -> para 1 translates now, para 2 flushes at 480ms
  ioInstances[0].trigger(mdEl, true);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);

  timers.advance(500);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);

  // Streaming completes -> full joined markdown is stored in memo
  trigger.textContent = 'Thought for 3s';
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);

  // Collapse thinking block (remove body from DOM, set aria-expanded="false")
  trigger.setAttribute('aria-expanded', 'false');
  bodyWrap.remove();
  controller.sync();
  assert.equal(blockWrap.querySelector('[data-agy-translate-root="thinking"]'), null);

  // Re-expand with a brand-new DOM subtree; do NOT fire IntersectionObserver yet!
  const reopenedMd = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'First streamed paragraph.'),
    h('p', {}, 'Second streamed paragraph.')
  );
  const reopenedWrap = h('div', {}, reopenedMd);
  trigger.setAttribute('aria-expanded', 'true');
  blockWrap.appendChild(reopenedWrap);

  controller.sync();
  await flushMicrotasks();

  // Instant 0ms render BEFORE IntersectionObserver fires, with 0 additional RPCs!
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  assert.equal(reopenedMd.getAttribute('data-agy-translate-hidden'), 'true');
  const reopenedRoot = reopenedWrap.querySelector('[data-agy-translate-root="thinking"]');
  assert.ok(reopenedRoot);
  const reopenedBody = reopenedRoot.querySelector('.agy-beta-translate-body').textContent;
  assert.ok(reopenedBody.includes('[译] First streamed paragraph.'));
  assert.ok(reopenedBody.includes('[译] Second streamed paragraph.'));

  // Firing IntersectionObserver later still triggers 0 additional RPCs
  ioInstances[0].trigger(reopenedMd, true);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);

  // Also test paragraph-join fallback when a block was collapsed before post-stream sync
  const trigger2 = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thinking...');
  const md2 = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Alpha thought.'),
    h('p', {}, 'Beta thought.')
  );
  const wrap2 = h('div', {}, md2);
  const block2 = h('div', {}, trigger2, wrap2);
  convView.appendChild(block2);
  controller.sync();
  ioInstances[0].trigger(md2, true);
  await flushMicrotasks();
  timers.advance(500);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 4);

  // Collapse immediately while still marked streaming, then reopen as finished
  trigger2.setAttribute('aria-expanded', 'false');
  wrap2.remove();
  controller.sync();

  const md2Reopen = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Alpha thought.'),
    h('p', {}, 'Beta thought.')
  );
  trigger2.textContent = 'Thought for 2s';
  trigger2.setAttribute('aria-expanded', 'true');
  block2.appendChild(h('div', {}, md2Reopen));
  controller.sync();
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 4);
  assert.equal(md2Reopen.getAttribute('data-agy-translate-hidden'), 'true');
  assert.ok(block2.querySelector('.agy-beta-translate-body').textContent.includes('[译] Alpha thought.'));
  assert.ok(block2.querySelector('.agy-beta-translate-body').textContent.includes('[译] Beta thought.'));

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 13. MutationObserver Excludes [contenteditable] Subtrees
// ---------------------------------------------------------------------------
test('MutationObserver ignores mutations inside contenteditable elements while observing normal DOM mutations', () => {
  const harness = createHarness({
    enabled: true,
    betaThinkingTranslate: true,
    betaComposerPredict: true
  }, { useFakeTimers: true });
  const { h, document, api, env, moInstances, timers } = harness;

  const editableChild = h('p', {}, 'Typing...');
  const editorTrue = h('div', { contenteditable: 'true', role: 'textbox' }, editableChild);
  const editorEmptyAttr = h('div', { contenteditable: '' }, h('span', {}, 'Bare attr'));
  const extChild = h('span', {}, 'Companion plugin text');
  const extRoot = h('div', { 'data-agy-ext-root': 'true' }, extChild);
  const normalNode = h('div', { className: 'conversation-step' }, 'Step');
  document.body.appendChild(editorTrue);
  document.body.appendChild(editorEmptyAttr);
  document.body.appendChild(extRoot);
  document.body.appendChild(normalNode);

  const controller = api.mountBetaAi(env);
  assert.equal(moInstances.length, 1);
  assert.equal(timers.pendingCount(), 0);

  // Mutations on or inside contenteditable="true", contenteditable="", or [data-agy-ext-root] MUST be ignored
  moInstances[0].trigger([{ target: editorTrue }]);
  moInstances[0].trigger([{ target: editableChild }]);
  moInstances[0].trigger([{ target: editableChild.firstChild }]);
  moInstances[0].trigger([{ target: editorEmptyAttr }]);
  moInstances[0].trigger([{ target: editorEmptyAttr.firstChild }]);
  moInstances[0].trigger([{ target: extRoot }]);
  moInstances[0].trigger([{ target: extChild }]);
  moInstances[0].trigger([{ target: extChild.firstChild }]);
  moInstances[0].trigger([{ type: 'childList', target: document.body, addedNodes: [extRoot], removedNodes: [] }]);
  moInstances[0].trigger([{ type: 'childList', target: document.body, addedNodes: [], removedNodes: [extRoot] }]);
  assert.equal(timers.pendingCount(), 0);

  // Mutation outside ignored subtrees schedules debounced sync
  moInstances[0].trigger([{ target: normalNode }]);
  assert.equal(timers.pendingCount(), 1);

  controller.dispose();
  assert.equal(timers.pendingCount(), 0);
});

// ---------------------------------------------------------------------------
// 14. In-Memory Turn Suggestion Cache, Delete-to-Empty Restore, and Escape Dismissal
// ---------------------------------------------------------------------------
test('Accepting via Tab and deleting back to empty restores cached suggestion with 0 RPCs; Escape dismisses permanently for that turn (ready and loading)', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaComposerPredict: true
  }, { useFakeTimers: true });
  const { h, document, api, env, timers, requests, flushMicrotasks } = harness;

  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', {}, editor);
  const assistantEl = h('div', { 'data-testid': 'planner-response-text' }, 'Implemented feature A.');
  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Build feature A'),
    h('div', { 'data-testid': 'agent-response' }, assistantEl),
    h('div', { 'data-testid': 'agent-input-box' }, editorWrap)
  );
  document.body.appendChild(convView);

  let pendingPredict = null;
  let nextSuggestion = '顺便补充一下单元测试';
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.predictIntent') {
      if (pendingPredict === 'defer') {
        return new Promise(resolve => { pendingPredict = { resolve, reqId: params.reqId }; });
      }
      return { ok: true, suggestion: nextSuggestion };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);

  // Turn 1 ends -> 1 RPC, ready ghost mounts
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);
  let ghost = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(ghost);
  assert.equal(ghost.getAttribute('data-agy-ghost-phase'), 'ready');
  assert.equal(ghost.querySelector('.agy-beta-ghost-label')?.textContent, '顺便补充一下单元测试');

  // Accept via Tab
  document.activeElement = editor;
  document.execCommand = (_cmd, _ui, val) => { editor.textContent = val; return true; };
  const tabEv = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(tabEv);
  assert.equal(tabEv.defaultPrevented, true);
  assert.equal(editor.textContent, '顺便补充一下单元测试');
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);

  // User deletes text back to empty -> input event restores cached suggestion with 0 extra RPCs!
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);
  ghost = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(ghost);
  assert.equal(ghost.getAttribute('data-agy-ghost-phase'), 'ready');
  assert.equal(ghost.querySelector('.agy-beta-ghost-label')?.textContent, '顺便补充一下单元测试');
  assert.equal(ghost.querySelector('kbd.agy-ghost-tab')?.textContent, 'Tab');

  // Paste hides ghost immediately; deleting back to empty restores it again with 0 extra RPCs
  document.dispatchEvent({ type: 'paste', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.ok(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'));
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);

  // beforeinput insertText hides immediately; beforeinput delete on empty does NOT hide
  document.dispatchEvent({ type: 'beforeinput', inputType: 'deleteContentBackward', target: editor });
  assert.ok(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'));
  document.dispatchEvent({ type: 'beforeinput', inputType: 'insertText', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.ok(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'));

  // Press Escape on ready ghost -> dismisses permanently for Turn 1!
  document.dispatchEvent({ type: 'keydown', key: 'Escape', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);

  // Deleting back to empty or clicking composer MUST NOT restore or re-request for Turn 1
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);

  // Turn 2 enters loading state; pressing Escape during loading aborts and permanently dismisses Turn 2!
  assistantEl.textContent = 'Added unit tests for feature A.';
  pendingPredict = 'defer';
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 2);
  const turn2ReqId = pendingPredict.reqId;

  timers.advance(160);
  ghost = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(ghost);
  assert.equal(ghost.getAttribute('data-agy-ghost-phase'), 'loading');

  document.dispatchEvent({ type: 'keydown', key: 'Escape', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(timers.pendingCount(), 0);
  assert.ok(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === turn2ReqId));

  // Late resolution and subsequent clicks MUST NOT show or re-request for Turn 2
  pendingPredict.resolve({ ok: true, suggestion: '推送代码' });
  await flushMicrotasks();
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 2);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 15. Option A Triggering: Idle Switch Guard, Pointerdown/Tab Focus, Blur Abort vs Turn-End, Blank Chat
// ---------------------------------------------------------------------------
test('Option A triggering: blank chat and programmatic focus fire 0 RPCs; trusted click/Tab triggers user-focus; blur aborts user-focus without poisoning dedupe but never aborts turn-end', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'en',
    betaComposerPredict: true
  }, { useFakeTimers: true, initialNow: 10000 });
  const { h, document, api, env, timers, requests, advanceNow, flushMicrotasks } = harness;

  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', {}, editor);
  const stepsHost = h('div', { className: 'steps-host' });
  const convView = h('div', { 'data-testid': 'conversation-view' },
    stepsHost,
    h('div', { 'data-testid': 'agent-input-box' }, editorWrap)
  );
  const outsideBtn = h('button', {}, 'Outside');
  document.body.appendChild(outsideBtn);
  document.body.appendChild(convView);

  let deferred = null;
  let nextResp = { ok: true, suggestion: 'Check edge cases next' };
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.predictIntent') {
      if (deferred === 'arm') {
        return new Promise(resolve => { deferred = { resolve, reqId: params.reqId }; });
      }
      return nextResp;
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // 1) Brand-new blank chat (0 turns): trusted click fires 0 RPCs
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // 2) Switch to an unpredicted old idle conversation with existing turns
  stepsHost.appendChild(h('div', { 'data-testid': 'user-input-step' }, 'Explain the cache layer'));
  stepsHost.appendChild(h('div', { 'data-testid': 'agent-response' },
    h('div', { 'data-testid': 'planner-response-text' }, 'The cache uses an in-memory LRU map.')
  ));
  harness.setConvId('conv-old');
  harness.emit();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // Programmatic focusin (no preceding external Tab) fires 0 RPCs
  document.dispatchEvent({ type: 'focusin', isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // Untrusted pointerdown or right-click fires 0 RPCs
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: false, target: editor });
  document.dispatchEvent({ type: 'pointerdown', button: 2, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 0);

  // Trusted left-click pointerdown on empty composer fires 1 user-focus RPC
  deferred = 'arm';
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 1);
  const firstUserFocusReqId = deferred.reqId;

  // Let loading appear, then blur composer -> aborts user-focus WITHOUT poisoning dedupe!
  timers.advance(160);
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]')?.getAttribute('data-agy-ghost-phase'), 'loading');
  document.dispatchEvent({ type: 'focusout', target: editor, relatedTarget: outsideBtn });
  assert.ok(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === firstUserFocusReqId));
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(timers.pendingCount(), 0);

  // Clicking back retries cleanly and mounts ready ghost!
  deferred = null;
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 2);
  assert.equal(editorWrap.querySelector('.agy-beta-ghost-label')?.textContent, 'Check edge cases next');

  // 3) Keyboard Tab -> focusin on another unpredicted idle conversation respects 350ms conv-switch guard & 150ms Tab window
  harness.setConvId('conv-old-2');
  harness.emit();
  // Within 350ms of conv switch: blocked even with external Tab
  advanceNow(100);
  document.activeElement = outsideBtn;
  document.dispatchEvent({ type: 'keydown', key: 'Tab', isTrusted: true, target: outsideBtn });
  advanceNow(20);
  document.dispatchEvent({ type: 'focusin', isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 2);

  // After > 350ms from conv switch + trusted external Tab within 150ms: triggers!
  advanceNow(400);
  document.dispatchEvent({ type: 'keydown', key: 'Tab', isTrusted: true, target: outsideBtn });
  advanceNow(50);
  nextResp = { ok: false, error: 'provider timeout' };
  document.dispatchEvent({ type: 'focusin', isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 3);

  // Error cooldown (60s): immediate re-click does NOT spam failing provider
  advanceNow(5000);
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 3);

  // After 60s cooldown expires, clicking retries
  advanceNow(61000);
  nextResp = { ok: true, suggestion: 'Retry succeeded' };
  document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 4);
  assert.equal(editorWrap.querySelector('.agy-beta-ghost-label')?.textContent, 'Retry succeeded');

  // 4) Blurring during a turn-end prediction MUST NOT abort it!
  harness.setConvId('conv-turn-end');
  harness.emit();
  deferred = 'arm';
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.predictIntent').length, 5);
  const turnEndReqId = deferred.reqId;

  document.dispatchEvent({ type: 'focusout', target: editor, relatedTarget: outsideBtn });
  assert.equal(requests.some(r => r.method === 'beta.abortPredict' && r.params.reqId === turnEndReqId), false);
  deferred.resolve({ ok: true, suggestion: 'Still mounted after blur' });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('.agy-beta-ghost-label')?.textContent, 'Still mounted after blur');

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 16. Playful Rotating Loading Placeholder, Grace Period, Tab Guard, and Cleanup
// ---------------------------------------------------------------------------
test('Loading placeholder waits 160ms grace, hides Tab badge, rotates every 2200ms without repeats, ignores Tab during loading, transitions to ready, and cleans up timers', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaComposerPredict: true
  }, { useFakeTimers: true });
  const { h, document, api, env, timers, requests, flushMicrotasks } = harness;

  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', {}, editor);
  const assistantEl = h('div', { 'data-testid': 'planner-response-text' }, 'Refactored the scheduler.');
  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Refactor scheduler'),
    h('div', { 'data-testid': 'agent-response' }, assistantEl),
    h('div', { 'data-testid': 'agent-input-box' }, editorWrap)
  );
  document.body.appendChild(convView);

  let pending = null;
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.predictIntent') {
      return new Promise(resolve => { pending = { resolve, reqId: params.reqId }; });
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);

  // Trigger turn-end prediction
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  assert.ok(pending);

  // Before 160ms grace: no loading overlay mounted yet
  timers.advance(159);
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(editorWrap.hasAttribute('data-agy-ghost-active'), false);

  // At 160ms: loading overlay appears with phase="loading" and NO <kbd>Tab</kbd>
  timers.advance(1);
  assert.equal(editorWrap.hasAttribute('data-agy-ghost-active'), false);
  const styleCss = document.head.querySelector('style[data-agy-beta-ai-style]')?.textContent || '';
  assert.match(styleCss, /\[data-agy-ghost-phase="loading"\]\{position:static/);
  let overlay = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(overlay);
  assert.equal(overlay.getAttribute('data-agy-ghost-phase'), 'loading');
  assert.equal(overlay.querySelector('kbd.agy-ghost-tab'), null);
  const firstPhrase = overlay.querySelector('.agy-beta-ghost-label')?.textContent || '';
  assert.ok(firstPhrase.length > 0);
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(firstPhrase), false);

  // Pressing Tab during loading MUST NOT accept or dismiss loading phrase
  document.activeElement = editor;
  let execCalled = false;
  document.execCommand = () => { execCalled = true; return true; };
  const tabDuringLoading = { type: 'keydown', key: 'Tab', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: editor };
  document.dispatchEvent(tabDuringLoading);
  assert.equal(tabDuringLoading.defaultPrevented, false);
  assert.equal(execCalled, false);
  assert.equal(editor.textContent, '');
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]')?.getAttribute('data-agy-ghost-phase'), 'loading');

  // Rotates at 2200ms with 150ms cross-fade and NEVER repeats back-to-back
  let prevPhrase = firstPhrase;
  for (let i = 0; i < 6; i++) {
    timers.advance(2050);
    assert.equal(overlay.querySelector('.agy-beta-ghost-label')?.style?.opacity, '0');
    timers.advance(150);
    const nextPhrase = overlay.querySelector('.agy-beta-ghost-label')?.textContent || '';
    assert.equal(overlay.querySelector('.agy-beta-ghost-label')?.style?.opacity, '');
    assert.ok(nextPhrase.length > 0);
    assert.notEqual(nextPhrase, prevPhrase);
    assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(nextPhrase), false);
    prevPhrase = nextPhrase;
  }

  // Resolving RPC transitions cleanly to phase="ready" with <kbd>Tab</kbd> and clears all loading timers
  pending.resolve({ ok: true, suggestion: '跑一下全量测试' });
  await flushMicrotasks();
  assert.equal(timers.pendingCount(), 0);
  overlay = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(overlay);
  assert.equal(overlay.getAttribute('data-agy-ghost-phase'), 'ready');
  assert.equal(overlay.querySelector('.agy-beta-ghost-label')?.textContent, '跑一下全量测试');
  assert.equal(overlay.querySelector('kbd.agy-ghost-tab')?.textContent, 'Tab');

  // Empty resolution during loading removes loading overlay cleanly so native placeholder returns
  assistantEl.textContent = 'Scheduler tests green.';
  pending = null;
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  timers.advance(160);
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]')?.getAttribute('data-agy-ghost-phase'), 'loading');
  pending.resolve({ ok: true, suggestion: '' });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(editorWrap.hasAttribute('data-agy-ghost-active'), false);
  assert.equal(timers.pendingCount(), 0);

  // Disposing mid cross-fade cleans up every timer and listener cleanly
  assistantEl.textContent = 'Ready for release.';
  pending = null;
  harness.setRunning(true);
  harness.emit();
  harness.setRunning(false);
  harness.emit();
  await flushMicrotasks();
  timers.advance(160 + 2050);
  assert.ok(timers.pendingCount() > 0);

  controller.dispose();
  assert.equal(timers.pendingCount(), 0);
  assert.equal(document._listenerCount(), 0);
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  assert.equal(editorWrap.hasAttribute('data-agy-ghost-active'), false);
});

// ---------------------------------------------------------------------------
// 17. betaAiTranslateModel Cache Key Invalidation & observeBlock Short-Circuit
// ---------------------------------------------------------------------------
test('Changing betaAiTranslateModel invalidates thinking translation cache key and observeBlock avoids repeated getComputedStyle reflows', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingEngine: 'ai',
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaAiModel: 'prov_1::fallback-model',
    betaAiTranslateModel: 'prov_1::model-alpha'
  }, { useFakeIO: true });
  const { h, document, api, env, window, ioInstances, requests, flushMicrotasks } = harness;

  let styleChecks = 0;
  const origGetComputedStyle = window.getComputedStyle;
  window.getComputedStyle = el => {
    styleChecks += 1;
    return origGetComputedStyle(el);
  };

  const mdEl = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Evaluating translation model cache key.')
  );
  const blockWrap = h('div', {},
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
    h('div', {}, mdEl)
  );
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' }, blockWrap));

  let callNum = 0;
  harness.setRequestHandler(method => {
    if (method === 'beta.translateThinking') {
      callNum += 1;
      return { ok: true, text: `模型译文 #${callNum}`, cached: false, engineUsed: 'ai' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  ioInstances[0].trigger(mdEl, true);
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);
  assert.equal(blockWrap.querySelector('.agy-beta-translate-body')?.textContent, '模型译文 #1');

  // Repeated sync() on an already-observed connected block MUST NOT trigger extra getComputedStyle calls
  const styleChecksAfterFirst = styleChecks;
  controller.sync();
  controller.sync();
  assert.equal(styleChecks, styleChecksAfterFirst);

  // Switching betaAiTranslateModel MUST invalidate configKey and trigger a fresh translation RPC
  harness.setOptions({ betaAiTranslateModel: 'prov_1::model-beta' });
  controller.sync();
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  assert.equal(blockWrap.querySelector('.agy-beta-translate-body')?.textContent, '模型译文 #2');

  controller.dispose();
});

test('Issue #524: empty thinking replies preserve original text and show Retry', async t => {
  const harness = createHarness({
    enabled: true, language: 'en', betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace', betaThinkingTrigger: 'auto'
  });
  const { h, document, api, env, requests, flushMicrotasks } = harness;
  const source = 'Inspect the translation cache.';
  const md = h('div', { 'data-markdown-root': 'true' }, h('p', {}, source));
  const block = h('div', {},
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
    md
  );
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' }, block));

  let reply = { ok: false, text: '' };
  harness.setRequestHandler(method => method === 'beta.translateThinking' ? reply : { ok: true });
  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());
  const getRetry = () => block.querySelector('[data-testid="agy-thinking-translate-retry"]');
  await flushMicrotasks();
  assert.ok(getRetry());
  assert.equal(md.textContent, source);
  assert.equal(md.hasAttribute('data-agy-translate-hidden'), false);

  reply = { ok: true, text: ' \n' };
  getRetry().click();
  await flushMicrotasks();
  assert.ok(getRetry(), 'a legacy empty success also stays retryable');
  assert.equal(md.hasAttribute('data-agy-translate-hidden'), false);

  reply = { ok: true, text: '检查翻译缓存。' };
  getRetry().click();
  await flushMicrotasks();
  assert.equal(getRetry(), null);
  assert.equal(md.getAttribute('data-agy-translate-hidden'), 'true');
  assert.equal(block.querySelector('.agy-beta-translate-body')?.textContent, reply.text);
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 3);
});

test('Issue #525: late thinking blocks inherit the latest intersection of a shared target', async t => {
  const harness = createHarness({
    enabled: true, language: 'zh-CN', betaThinkingTranslate: true, betaThinkingTrigger: 'auto'
  }, { useFakeIO: true });
  const { h, document, api, env, ioInstances, requests, flushMicrotasks } = harness;
  const makeBlock = text => h('div', { style: { display: 'contents' } },
    h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
    h('div', { 'data-markdown-root': 'true', style: { display: 'contents' } }, h('p', {}, text))
  );
  const first = 'Inspect the first block.';
  const second = 'Inspect the second block.';
  const third = 'Inspect the third block.';
  const target = h('div', {}, makeBlock(first));
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' }, target));
  harness.setRequestHandler(method => method === 'beta.translateThinking'
    ? { ok: true, text: '检查思考块。' } : { ok: true });
  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());
  const texts = () => requests.filter(r => r.method === 'beta.translateThinking').map(r => r.params.text);
  const io = ioInstances[0];
  assert.deepEqual([...io.observed], [target]);
  assert.deepEqual(texts(), []);

  io.trigger(target, true);
  await flushMicrotasks();
  assert.deepEqual(texts(), [first]);
  target.appendChild(makeBlock(second));
  controller.sync();
  await flushMicrotasks();
  assert.deepEqual(texts(), [first, second]);
  assert.deepEqual([...io.observed], [target]);

  io.trigger(target, false);
  target.appendChild(makeBlock(third));
  controller.sync();
  await flushMicrotasks();
  assert.deepEqual(texts(), [first, second]);
  io.trigger(target, true);
  await flushMicrotasks();
  assert.deepEqual(texts(), [first, second, third]);
});

// ---------------------------------------------------------------------------
// 18. Part 1B Inline Activity Translation: Opt-in OFF Default & Zero-Cost MO
// ---------------------------------------------------------------------------
test('Issue #523: a failed AI summary stays original and valid items in the batch still render', async t => {
  const harness = createHarness({
    enabled: true, language: 'zh-CN', betaThinkingTranslate: true, betaThinkingEngine: 'ai',
    betaThinkingTrigger: 'auto', betaActivityTranslate: true
  }, { useFakeTimers: true });
  const { h, document, api, env, requests, timers, flushMicrotasks } = harness;
  const source = 'Run the unit tests and show the logs.';
  const validSource = 'Inspect the translation cache.';
  const view = h('div', { 'data-testid': 'conversation-view' },
    h('div', {},
      h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s'),
      h('div', { 'data-markdown-root': 'true' }, h('p', {}, source))
    )
  );
  document.body.appendChild(view);
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') return { ok: true, text: '思考块的译文。' };
    if (method === 'beta.translateBatch') return {
      ok: true,
      results: params.texts.map(text => text === source ? { ok: false, text } : { text: '检查翻译缓存。' })
    };
    return { ok: true };
  });
  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());
  await flushMicrotasks();

  const failedStep = h('span', { title: source }, source);
  const validStep = h('span', { title: validSource }, validSource);
  view.appendChild(h('div', { 'data-testid': 'step-plan' },
    h('div', { 'data-testid': 'step-plan-item' }, failedStep),
    h('div', { 'data-testid': 'step-plan-item' }, validStep)
  ));
  controller.sync();
  timers.advance(60);
  await flushMicrotasks();
  assert.deepEqual([...requests.find(r => r.method === 'beta.translateBatch').params.texts], [source, validSource]);
  assert.equal(failedStep.textContent, source);
  assert.equal(failedStep.hasAttribute('data-agy-inline-translate'), false);
  assert.equal(validStep.textContent, '检查翻译缓存。');
});

test('Inline activity translation is OFF by default (0 RPCs, 0 DOM mutations, title mutations ignored by MutationObserver)', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaActivityTranslate: false,
    betaThinkingTrigger: 'auto'
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, moInstances, timers, requests, flushMicrotasks } = harness;

  const stepSpan = h('span', { title: 'Inspecting project dependencies' }, 'Inspecting project dependencies');
  const focusSpan = h('span', { title: 'Checking build pipeline' }, 'Checking build pipeline');
  const loadingShimmer = h('span', { className: 'shimmer-text-content' }, 'Analyzing workspace...');
  const loadingEl = h('div', { 'data-testid': 'agent-loading' }, loadingShimmer);
  const summarySpan = h('span', { className: 'truncate', title: 'Run tests \u00b7 Exited with code 0' }, 'Run tests \u00b7 Exited with code 0');

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'step-plan' },
      h('div', { 'data-testid': 'step-plan-item' }, stepSpan)
    ),
    h('button', { 'data-testid': 'tool-group-collapsible' }, focusSpan),
    loadingEl,
    h('button', { 'aria-expanded': 'false' }, summarySpan)
  );
  document.body.appendChild(convView);

  const controller = api.mountBetaAi(env);
  timers.advance(200);
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, 0);
  assert.equal(ioInstances.length, 0);
  assert.equal(stepSpan.getAttribute('title'), 'Inspecting project dependencies');
  assert.equal(stepSpan.hasAttribute('data-pt-tip'), false);
  assert.equal(stepSpan.hasAttribute('data-agy-inline-translate'), false);
  assert.equal(loadingEl.hasAttribute('data-pt-tip'), false);
  assert.equal(summarySpan.textContent, 'Run tests \u00b7 Exited with code 0');

  // Hardening 1: title attribute mutations MUST NOT wake up scheduleSync() when betaActivityTranslate is OFF
  assert.equal(moInstances.length, 1);
  moInstances[0].trigger([{ type: 'attributes', attributeName: 'title', target: stepSpan }]);
  assert.equal(timers.pendingCount(), 0);

  // Also ignored when betaThinkingTranslate is OFF and betaActivityTranslate is OFF
  harness.setOptions({ betaThinkingTranslate: false, betaActivityTranslate: false, betaThinkingTrigger: 'manual' });
  controller.sync();
  moInstances[0].trigger([{ type: 'attributes', attributeName: 'title', target: stepSpan }]);
  assert.equal(timers.pendingCount(), 0);
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, 0);

  controller.dispose();
});

// ---------------------------------------------------------------------------
// 19. Part 1B Inline Activity Translation: Full Flow, i18n Safety, Zero-Mutation Skips, pt-BR/tr Exit Codes, AI Concurrency & Cleanup
// ---------------------------------------------------------------------------
test('Inline activity translation translates steps/focus/loading/summaries, preserves native-i18n.js titles, avoids DOM mutation on skipped/extensionless files, formats pt-BR and tr exit codes, caps AI concurrency, and cleans up on dispose()', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaActivityTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaThinkingEngine: 'free'
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, timers, requests, flushMicrotasks } = harness;

  // Translatable items
  const stepSpan = h('span', { title: 'Inspecting authentication middleware' }, 'Inspecting authentication middleware');
  const focusSpan = h('span', { title: 'Updating configuration loader' }, 'Updating configuration loader');
  const loadingShimmer = h('span', { className: 'shimmer-text-content' }, 'Analyzing workspace...');
  const loadingEl = h('div', { 'data-testid': 'agent-loading' }, loadingShimmer);
  const summarySpan = h('span', { className: 'truncate', title: 'Run unit tests \u00b7 Exited with code 0' }, 'Run unit tests \u00b7 Exited with code 0');

  // native-i18n.js already-localized title (MUST preserve data-agy-original-title and localized title!)
  const i18nSpan = h('span', {
    title: '已本地化提示',
    'data-agy-original-title': 'Inspecting database schema'
  }, 'Inspecting database schema');

  // External data-pt-tip owner (MUST NOT overwrite or delete external data-pt-tip!)
  const externalTipSpan = h('span', {
    className: 'truncate',
    title: 'Checking telemetry hooks',
    'data-pt-tip': 'Native Powertools Tip',
    'data-pt-tip-place': 'left'
  }, 'Checking telemetry hooks');

  // Skipped items: extensionless files, dotfiles, bare paths, static labels, already-localized text (ZERO DOM mutation + ZERO IO!)
  const dockerfileSpan = h('span', { title: 'Dockerfile' }, 'Dockerfile');
  const makefileSpan = h('span', { title: 'Makefile' }, 'Makefile');
  const gitignoreSpan = h('span', { title: '.gitignore' }, '.gitignore');
  const winPathSpan = h('span', { title: 'C:\\Program Files\\My App\\run.exe' }, 'C:\\Program Files\\My App\\run.exe');
  const posixPathSpan = h('span', { title: '/usr/local/bin/node' }, '/usr/local/bin/node');
  const staticSkipSpan = h('span', { title: 'Running' }, 'Running');
  const alreadyZhSpan = h('span', { title: '正在检查项目配置' }, '正在检查项目配置');

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'step-plan' },
      h('div', { 'data-testid': 'step-plan-item' }, stepSpan),
      h('div', { 'data-testid': 'step-plan-item' }, i18nSpan),
      h('div', { 'data-testid': 'step-plan-item' }, dockerfileSpan),
      h('div', { 'data-testid': 'step-plan-item' }, makefileSpan),
      h('div', { 'data-testid': 'step-plan-item' }, gitignoreSpan),
      h('div', { 'data-testid': 'step-plan-item' }, winPathSpan),
      h('div', { 'data-testid': 'step-plan-item' }, posixPathSpan),
      h('div', { 'data-testid': 'step-plan-item' }, staticSkipSpan),
      h('div', { 'data-testid': 'step-plan-item' }, alreadyZhSpan)
    ),
    h('button', { 'data-testid': 'tool-group-collapsible' }, focusSpan),
    loadingEl,
    h('button', { 'aria-expanded': 'false' }, summarySpan),
    h('button', { 'aria-expanded': 'false' }, externalTipSpan)
  );
  document.body.appendChild(convView);

  const translations = {
    'Inspecting authentication middleware': '正在检查认证中间件',
    'Updating configuration loader': '正在更新配置加载器',
    'Analyzing workspace...': '正在分析工作区...',
    'Run unit tests': '运行单元测试',
    'Inspecting database schema': '正在检查数据库结构',
    'Checking telemetry hooks': '正在检查遥测钩子'
  };
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateBatch') {
      return {
        ok: true,
        engineUsed: 'free',
        results: (params.texts || []).map(t => ({
          text: params.targetLang === 'zh-CN' ? (translations[t] || `[zh-CN] ${t}`) : `[${params.targetLang}] ${t}`,
          cached: false,
          skipped: false
        }))
      };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Hardening 3: Before intersection and on skipped items -> ZERO DOM mutations and skipped items NOT observed!
  assert.equal(ioInstances.length, 1);
  const io = ioInstances[0];
  for (const skippedEl of [dockerfileSpan, makefileSpan, gitignoreSpan, winPathSpan, posixPathSpan, staticSkipSpan, alreadyZhSpan]) {
    assert.equal(io.observed.has(skippedEl), false, `Skipped element ${skippedEl.textContent} must not be observed`);
    assert.equal(skippedEl.hasAttribute('title'), true, `Skipped element ${skippedEl.textContent} must keep native title`);
    assert.equal(skippedEl.hasAttribute('data-pt-tip'), false);
    assert.equal(skippedEl.hasAttribute('data-agy-inline-translate'), false);
  }
  // [data-testid="agent-loading"] MUST NOT have data-pt-tip before translation!
  assert.equal(loadingEl.hasAttribute('data-pt-tip'), false);

  // Trigger intersection for all translatable items
  for (const el of [stepSpan, i18nSpan, focusSpan, loadingEl, summarySpan, externalTipSpan]) {
    io.trigger(el, true);
  }
  timers.advance(60);
  await flushMicrotasks();

  const batchReqs = requests.filter(r => r.method === 'beta.translateBatch');
  assert.equal(batchReqs.length, 1);
  assert.equal(batchReqs[0].params.targetLang, 'zh-CN');
  assert.equal(batchReqs[0].params.texts.includes('Dockerfile'), false);
  assert.equal(batchReqs[0].params.texts.includes('Makefile'), false);
  assert.equal(batchReqs[0].params.texts.includes('.gitignore'), false);

  // Verify translated text & tooltips
  assert.equal(stepSpan.textContent, '正在检查认证中间件');
  assert.equal(stepSpan.hasAttribute('title'), false);
  assert.equal(stepSpan.getAttribute('data-pt-tip'), '正在检查认证中间件\nInspecting authentication middleware');
  assert.equal(focusSpan.textContent, '正在更新配置加载器');
  assert.equal(loadingShimmer.textContent, '正在分析工作区...');
  assert.equal(loadingEl.getAttribute('data-pt-tip'), 'Analyzing workspace...');

  // Verify middle dot stripped and replaced with ' - ' + localized exit code (ZERO middle dots!)
  assert.equal(summarySpan.textContent, '运行单元测试 - 退出码 0');
  assert.equal(/[\u00b7\u2022\u2027\u30fb]/.test(summarySpan.textContent), false);

  // Hardening 2: native-i18n.js localized title & data-agy-original-title preserved untouched!
  assert.equal(i18nSpan.textContent, '正在检查数据库结构');
  assert.equal(i18nSpan.getAttribute('title'), '已本地化提示');
  assert.equal(i18nSpan.getAttribute('data-agy-original-title'), 'Inspecting database schema');
  assert.equal(i18nSpan.hasAttribute('data-pt-tip'), false);

  // Hardening 2: external data-pt-tip preserved untouched!
  assert.equal(externalTipSpan.textContent, '正在检查遥测钩子');
  assert.equal(externalTipSpan.getAttribute('data-pt-tip'), 'Native Powertools Tip');
  assert.equal(externalTipSpan.getAttribute('data-pt-tip-place'), 'left');

  // Switch display mode to bilingual: tooltip shows translated + original without extra RPCs
  harness.setOptions({ betaThinkingDisplay: 'bilingual' });
  controller.sync();
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, 1);
  assert.equal(stepSpan.getAttribute('data-pt-tip'), '正在检查认证中间件\nInspecting authentication middleware');
  assert.equal(loadingEl.getAttribute('data-pt-tip'), '正在分析工作区...\nAnalyzing workspace...');

  // Verify pt-BR and tr exit-code formatting + non-English Latin skip logic
  const exitOnlySpan = h('span', { className: 'truncate', title: 'Exited with code 1' }, 'Exited with code 1');
  const trNativeSpan = h('span', { title: 'Yapılandırma kontrolü tamamlandı' }, 'Yapılandırma kontrolü tamamlandı');
  const dePhraseSpan = h('span', { title: 'Überprüfung erfolgreich' }, 'Überprüfung erfolgreich');
  convView.appendChild(h('button', { 'aria-expanded': 'false' }, exitOnlySpan));
  convView.appendChild(h('div', { 'data-testid': 'step-plan' },
    h('div', { 'data-testid': 'step-plan-item' }, trNativeSpan),
    h('div', { 'data-testid': 'step-plan-item' }, dePhraseSpan)
  ));

  harness.setOptions({ language: 'pt-BR', betaThinkingDisplay: 'replace' });
  controller.sync();
  io.trigger(exitOnlySpan, true);
  io.trigger(summarySpan, true);
  timers.advance(60);
  await flushMicrotasks();
  assert.equal(exitOnlySpan.textContent, 'Saiu com código 1');
  assert.equal(summarySpan.textContent, '[pt-BR] Run unit tests - Saiu com código 0');

  // Switch to tr: Turkish native phrase skipped (0 DOM mutation), German phrase NOT falsely skipped, exit code uses 'Çıkış kodu: N'
  harness.setOptions({ language: 'tr' });
  controller.sync();
  assert.equal(io.observed.has(trNativeSpan), false, 'Native Turkish phrase should be skipped in tr mode');
  assert.equal(trNativeSpan.getAttribute('title'), 'Yapılandırma kontrolü tamamlandı');
  assert.equal(io.observed.has(dePhraseSpan), true, 'German phrase must not be falsely skipped in tr mode');
  io.trigger(dePhraseSpan, true);
  io.trigger(summarySpan, true);
  timers.advance(60);
  await flushMicrotasks();
  assert.equal(exitOnlySpan.textContent, 'Çıkış kodu: 1');
  assert.equal(summarySpan.textContent, '[tr] Run unit tests - Çıkış kodu: 0');
  assert.equal(dePhraseSpan.textContent, '[tr] Überprüfung erfolgreich');

  // Verify [data-testid="agent-loading"] does NOT get data-pt-tip when backend marks it skipped
  const skippedLoading = h('div', { 'data-testid': 'agent-loading' },
    h('span', { className: 'shimmer-text-content' }, 'Loading custom state')
  );
  convView.appendChild(skippedLoading);
  const prevHandler = harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateBatch') {
      return {
        ok: true,
        engineUsed: 'free',
        results: (params.texts || []).map(t => ({ text: t, cached: false, skipped: true }))
      };
    }
    return { ok: true };
  });
  void prevHandler;
  controller.sync();
  io.trigger(skippedLoading, true);
  timers.advance(60);
  await flushMicrotasks();
  assert.equal(skippedLoading.hasAttribute('data-pt-tip'), false);
  assert.equal(skippedLoading.hasAttribute('data-agy-inline-translate'), false);

  // Manual thinking trigger keeps inline translations active; turning off betaActivityTranslate tears them down cleanly
  harness.setOptions({ betaThinkingTrigger: 'manual' });
  controller.sync();
  assert.equal(stepSpan.textContent, '[tr] Inspecting authentication middleware');

  harness.setOptions({ betaActivityTranslate: false });
  controller.sync();
  assert.equal(stepSpan.textContent, 'Inspecting authentication middleware');
  assert.equal(stepSpan.getAttribute('title'), 'Inspecting authentication middleware');
  assert.equal(stepSpan.hasAttribute('data-pt-tip'), false);
  assert.equal(loadingEl.hasAttribute('data-pt-tip'), false);
  assert.equal(i18nSpan.getAttribute('title'), '已本地化提示');
  assert.equal(i18nSpan.getAttribute('data-agy-original-title'), 'Inspecting database schema');
  assert.equal(externalTipSpan.getAttribute('data-pt-tip'), 'Native Powertools Tip');

  // Re-enable in AI mode with 18 items to verify Hardening 5 (batch concurrency === 1) + dispose() abort & full cleanup
  const aiItems = [];
  const aiPlan = h('div', { 'data-testid': 'step-plan' });
  for (let i = 1; i <= 18; i++) {
    const sp = h('span', { title: `Checking module number ${i} now` }, `Checking module number ${i} now`);
    aiItems.push(sp);
    aiPlan.appendChild(h('div', { 'data-testid': 'step-plan-item' }, sp));
  }
  convView.appendChild(aiPlan);

  const pendingBatches = [];
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateBatch') {
      return new Promise(resolve => { pendingBatches.push({ resolve, params }); });
    }
    return { ok: true };
  });

  harness.setOptions({
    language: 'zh-CN',
    betaActivityTranslate: true,
    betaThinkingTrigger: 'auto',
    betaThinkingEngine: 'ai',
    betaAiTranslateModel: 'prov_1::gpt-4o-mini'
  });
  controller.sync();
  for (const sp of aiItems) io.trigger(sp, true);
  timers.advance(60);
  await flushMicrotasks();

  // Hardening 5: AI mode MUST fire at most 1 batch at a time (16 items in first batch, remaining queued!)
  assert.equal(pendingBatches.length, 1);
  assert.equal(pendingBatches[0].params.texts.length, 16);
  const inFlightBatchReqId = pendingBatches[0].params.reqId;

  // Complete first batch -> second batch now fires
  pendingBatches[0].resolve({
    ok: true,
    engineUsed: 'ai',
    results: pendingBatches[0].params.texts.map(t => ({ text: `[AI] ${t}`, cached: false, skipped: false }))
  });
  await flushMicrotasks();
  assert.equal(pendingBatches.length, 2);
  const secondBatchReqId = pendingBatches[1].params.reqId;
  assert.equal(aiItems[0].textContent, '[AI] Checking module number 1 now');
  assert.equal(aiItems[0].getAttribute('data-pt-tip'), '[AI] Checking module number 1 now\nChecking module number 1 now');

  // Dispose while second batch is in-flight -> aborts in-flight batch and restores 100% of DOM cleanly!
  controller.dispose();
  assert.ok(requests.some(r => r.method === 'beta.abortTranslate' && r.params.reqId === secondBatchReqId));
  assert.equal(requests.some(r => r.method === 'beta.abortTranslate' && r.params.reqId === inFlightBatchReqId), false);
  assert.equal(aiItems[0].textContent, 'Checking module number 1 now');
  assert.equal(aiItems[0].getAttribute('title'), 'Checking module number 1 now');
  assert.equal(aiItems[0].hasAttribute('data-pt-tip'), false);
  assert.equal(aiItems[0].hasAttribute('data-pt-tip-place'), false);
  assert.equal(aiItems[0].hasAttribute('data-agy-inline-translate'), false);
  assert.equal(document.querySelector('[data-agy-inline-translate]'), null);
  assert.equal(i18nSpan.getAttribute('title'), '已本地化提示');
  assert.equal(i18nSpan.getAttribute('data-agy-original-title'), 'Inspecting database schema');
  assert.equal(externalTipSpan.getAttribute('data-pt-tip'), 'Native Powertools Tip');
  assert.equal(timers.pendingCount(), 0);
});

// ---------------------------------------------------------------------------
// 20. Composer Prompt Enhancer (Augment-style button, in-place rewrite, undo, abort, shortcut)
// ---------------------------------------------------------------------------
test('Composer Prompt Enhancer mounts next to Send, rewrites in place, restores via Undo, aborts on cancel/edit, and supports Alt+Shift+E', async () => {
  const harness = createHarness({
    betaPromptEnhance: true,
    betaPromptEnhanceHistory: true,
    betaComposerPredict: false,
    betaThinkingTranslate: false
  }, { useFakeTimers: true });
  const { h, document, timers, requests, flushMicrotasks } = harness;

  const convView = h('div', { 'data-testid': 'conversation-view' });
  const userStep = h('div', { 'data-testid': 'user-input-step' }, h('div', { 'data-testid': 'user-message-bubble' }, 'Check login redirect'));
  const agentStep = h('div', { 'data-testid': 'agent-response' }, h('div', { 'data-testid': 'planner-response-text' }, 'Found auth guard in src/router.ts.'));
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const sendBtn = h('button', { type: 'button', 'data-testid': 'send-button', 'aria-label': 'Send message' }, 'Send');
  const footer = h('div', { className: 'composer-footer' }, sendBtn);
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editor);
  const card = h('div', { className: 'surface-composer-card' }, inputBox, footer);
  convView.appendChild(userStep);
  convView.appendChild(agentStep);
  convView.appendChild(card);
  document.body.appendChild(convView);

  let replacedViaAdapter = [];
  let restoredViaAdapter = [];
  harness.env.adapter = {
    workspaceUri: cid => (cid === 'conv-enh' ? 'file:///workspace/demo' : ''),
    readComposerDraft: el => ({
      text: el.textContent,
      snapshot: { json: `{"draft":${JSON.stringify(el.textContent)}}`, text: el.textContent }
    }),
    replaceComposerText: (text, el) => {
      replacedViaAdapter.push(text);
      el.textContent = text;
      return true;
    },
    restoreComposerSnapshot: (snap, el) => {
      restoredViaAdapter.push(snap);
      el.textContent = snap.text;
      return true;
    }
  };

  let pendingEnhance = null;
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.enhancePrompt') {
      return new Promise(resolve => { pendingEnhance = { resolve, params }; });
    }
    return { ok: true };
  });
  harness.setConvId('conv-enh');

  const controller = harness.api.mountBetaAi(harness.env);

  // 1. Mounted right before Send button; disabled while composer is empty
  const bar = document.querySelector('[data-testid="agy-composer-enhance-bar"]');
  const btn = document.querySelector('[data-testid="agy-composer-enhance-btn"]');
  const undoBtn = document.querySelector('[data-testid="agy-composer-enhance-undo"]');
  assert.ok(bar && btn && undoBtn);
  assert.equal(bar.nextSibling, sendBtn, 'Enhance bar must sit right before Send button');
  assert.equal(btn.disabled, true);
  assert.equal(undoBtn.style.display, 'none');

  // 2. Typing enables the button immediately
  editor.textContent = '帮我修一下登录跳转问题';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.equal(btn.disabled, false);

  // 3. Clicking triggers beta.enhancePrompt with draft, workspaceUri, and recent turns
  btn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.ok(pendingEnhance);
  assert.equal(pendingEnhance.params.draft, '帮我修一下登录跳转问题');
  assert.equal(pendingEnhance.params.workspaceUri, 'file:///workspace/demo');
  assert.equal(pendingEnhance.params.includeHistory, true);
  assert.equal(pendingEnhance.params.turns.length, 1);
  assert.equal(btn.getAttribute('data-phase'), 'loading');
  assert.equal(btn.disabled, false, 'Loading button remains clickable to cancel');

  // 4. Resolve -> replaces draft via adapter and shows Undo button
  pendingEnhance.resolve({
    ok: true,
    enhanced: '排查 src/router.ts 中的登录态重定向逻辑，修复死循环并补充单元测试。'
  });
  pendingEnhance = null;
  await flushMicrotasks();
  assert.equal(editor.textContent, '排查 src/router.ts 中的登录态重定向逻辑，修复死循环并补充单元测试。');
  assert.equal(replacedViaAdapter.length, 1);
  assert.equal(btn.getAttribute('data-phase'), 'idle');
  assert.equal(undoBtn.style.display, '');

  // 5. Clicking Undo restores exact original snapshot via adapter and hides Undo button
  undoBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  assert.equal(editor.textContent, '帮我修一下登录跳转问题');
  assert.equal(restoredViaAdapter.length, 1);
  assert.equal(restoredViaAdapter[0].json, '{"draft":"帮我修一下登录跳转问题"}');
  assert.equal(undoBtn.style.display, 'none');

  // 6. Alt+Shift+E shortcut triggers enhance; clicking again while loading aborts cleanly
  document.activeElement = editor;
  document.dispatchEvent({
    type: 'keydown',
    key: 'E',
    altKey: true,
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    target: editor,
    preventDefault() {},
    stopPropagation() {}
  });
  await flushMicrotasks();
  assert.ok(pendingEnhance);
  const abortedReqId = pendingEnhance.params.reqId;
  btn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  assert.ok(requests.some(r => r.method === 'beta.abortEnhance' && r.params.reqId === abortedReqId));
  // Late resolution after cancel must not overwrite draft
  pendingEnhance.resolve({ ok: true, enhanced: 'STALE OVERWRITE' });
  pendingEnhance = null;
  await flushMicrotasks();
  assert.equal(editor.textContent, '帮我修一下登录跳转问题');

  // 7. Editing draft while in-flight aborts and preserves user edits
  btn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.ok(pendingEnhance);
  const editedReqId = pendingEnhance.params.reqId;
  editor.textContent = '改成只排查 token 刷新';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.ok(requests.some(r => r.method === 'beta.abortEnhance' && r.params.reqId === editedReqId));
  pendingEnhance.resolve({ ok: true, enhanced: 'STALE AFTER EDIT' });
  pendingEnhance = null;
  await flushMicrotasks();
  assert.equal(editor.textContent, '改成只排查 token 刷新');

  // 8. Error response surfaces inline alert without losing draft, and auto-dismisses
  btn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  pendingEnhance.resolve({ ok: false, code: 'model-not-configured', error: 'No model' });
  pendingEnhance = null;
  await flushMicrotasks();
  const errEl = document.querySelector('[data-testid="agy-composer-enhance-error"]');
  assert.equal(errEl.style.display, '');
  assert.match(errEl.textContent, /自定义 AI 模型/);
  assert.equal(editor.textContent, '改成只排查 token 刷新');
  timers.advance(5100);
  assert.equal(errEl.style.display, 'none');

  // 9. Turn running disables button; dispose removes all injected nodes cleanly
  harness.setRunning(true);
  controller.sync();
  assert.equal(btn.disabled, true);
  controller.dispose();
  assert.equal(document.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
  assert.equal(timers.pendingCount(), 0);
});

test('Composer Prompt Enhancer stays aligned in the right toolbar when empty composer renders Voice button instead of Send', async () => {
  const harness = createHarness({
    betaPromptEnhance: true,
    betaComposerPredict: false,
    betaThinkingTranslate: false
  }, { useFakeTimers: true });
  const { h, document, computedStyles } = harness;

  const convView = h('div', { 'data-testid': 'conversation-view' });
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editor);

  const plusBtn = h('button', { type: 'button', 'aria-label': 'Add context' }, '+');
  const modelBtn = h('button', { type: 'button', 'data-testid': 'model-selector-trigger' }, 'Gemini 4 Neon');
  const modelWrap = h('div', { className: 'model-selector-wrapper' }, modelBtn);
  const leftGroup = h('div', { className: 'composer-left' }, plusBtn, modelWrap);

  const turboBtn = h('button', { type: 'button' }, 'Turbo');
  const micBtn = h('button', { type: 'button', 'aria-label': 'Dictate' }, 'Mic');
  const voiceBtn = h('button', { type: 'button', 'aria-label': '开启语音模式', 'data-agy-original-aria-label': 'Start Voice mode' }, 'Voice');
  const voiceWrap = h('span', { className: 'voice-tooltip-wrap' }, voiceBtn);
  const rightGroup = h('div', { className: 'composer-right' }, turboBtn, micBtn, voiceWrap);

  const toolbarRow = h('div', { className: 'composer-toolbar' }, leftGroup, rightGroup);
  const card = h('div', { className: 'surface-composer-card' }, inputBox, toolbarRow);
  convView.appendChild(card);
  document.body.appendChild(convView);

  computedStyles.set(card, { display: 'flex', flexDirection: 'column' });
  computedStyles.set(toolbarRow, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(leftGroup, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(modelWrap, { display: 'block' });
  computedStyles.set(rightGroup, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(voiceWrap, { display: 'inline-block' });

  const controller = harness.api.mountBetaAi(harness.env);

  // 1. Empty composer with Voice button (no send-button): button sits inline in rightGroup before voiceWrap, NOT under modelBtn
  const bar = document.querySelector('[data-testid="agy-composer-enhance-bar"]');
  const btn = document.querySelector('[data-testid="agy-composer-enhance-btn"]');
  assert.ok(bar && btn);
  assert.equal(bar.parentElement, rightGroup, 'Empty composer must mount enhance bar in right horizontal flex row');
  assert.equal(bar.nextSibling, voiceWrap, 'Enhance bar must sit immediately before the rightmost Voice button wrapper');
  assert.equal(modelWrap.querySelector('[data-testid="agy-composer-enhance-bar"]'), null, 'Must never drop beneath model selector');
  assert.equal(btn.disabled, true);

  // 2. Typing text swaps Voice button to Send button -> stays in rightGroup right before sendBtn and becomes enabled
  const sendBtn = h('button', { type: 'button', 'data-testid': 'send-button', 'aria-label': '发送消息' }, 'Send');
  rightGroup.removeChild(voiceWrap);
  rightGroup.appendChild(sendBtn);
  editor.textContent = '1';
  document.dispatchEvent({ type: 'input', target: editor });
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, sendBtn);
  assert.equal(btn.disabled, false);

  // 3. Clearing text swaps Send button back to Voice button -> stays aligned in rightGroup before voiceWrap and disables cleanly
  rightGroup.removeChild(sendBtn);
  rightGroup.appendChild(voiceWrap);
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, voiceWrap);
  assert.equal(btn.disabled, true);

  // 4. Fallback when right action buttons are absent: walks out of non-flex modelWrap into horizontal leftGroup
  toolbarRow.removeChild(rightGroup);
  leftGroup.removeChild(plusBtn);
  controller.sync();
  assert.equal(bar.parentElement, leftGroup, 'Fallback must walk out of non-flex modelWrap into horizontal flex toolbar');
  assert.equal(modelWrap.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);

  controller.dispose();
  assert.equal(document.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
});

test('Composer Prompt Enhancer escapes painted flex wrappers around Voice/Send/Stop buttons into the right toolbar row', async () => {
  const harness = createHarness({
    betaPromptEnhance: true,
    betaComposerPredict: false,
    betaThinkingTranslate: false
  }, { useFakeTimers: true });
  const { h, document, computedStyles } = harness;

  const convView = h('div', { 'data-testid': 'conversation-view' });
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editor);

  const plusBtn = h('button', { type: 'button', 'aria-label': 'Add context' }, '+');
  const modelBtn = h('button', { type: 'button', 'data-testid': 'model-selector-trigger' }, 'Gemini 4 Neon');
  const leftGroup = h('div', { className: 'composer-left' }, plusBtn, modelBtn);

  const turboBtn = h('button', { type: 'button' }, 'Turbo');
  const micBtn = h('button', { type: 'button', 'aria-label': 'Dictate' }, 'Mic');
  const voiceBtn = h('button', { type: 'button', 'aria-label': 'Start Voice mode' }, 'Voice');
  const innerWrap = h('span', { className: 'voice-inner-flex' }, voiceBtn);
  const voicePill = h('div', { className: 'voice-pill-shell' }, innerWrap);
  const rightGroup = h('div', { className: 'composer-right' }, turboBtn, micBtn, voicePill);

  const toolbarRow = h('div', { className: 'composer-toolbar' }, leftGroup, rightGroup);
  const card = h('div', { className: 'surface-composer-card' }, inputBox, toolbarRow);
  convView.appendChild(card);
  document.body.appendChild(convView);

  computedStyles.set(card, { display: 'flex', flexDirection: 'column' });
  computedStyles.set(toolbarRow, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(leftGroup, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(rightGroup, { display: 'flex', flexDirection: 'row' });
  computedStyles.set(voicePill, { display: 'flex', flexDirection: 'row', backgroundColor: 'rgb(0, 0, 0)', borderRadius: '9999px' });
  computedStyles.set(innerWrap, { display: 'inline-flex', backgroundColor: 'rgba(0, 0, 0, 0)' });

  const controller = harness.api.mountBetaAi(harness.env);

  // 1. Escapes nested transparent inline-flex + painted pill shell into rightGroup right before voicePill
  const bar = document.querySelector('[data-testid="agy-composer-enhance-bar"]');
  const btn = document.querySelector('[data-testid="agy-composer-enhance-btn"]');
  assert.ok(bar && btn);
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, voicePill);
  assert.equal(voicePill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
  assert.equal(btn.disabled, true);

  // 2a. Typing swaps voicePill -> painted flex sendPill: stays in rightGroup right before sendPill
  const sendBtn = h('button', { type: 'button', 'data-testid': 'send-button', 'aria-label': 'Send message' }, 'Send');
  const sendPill = h('div', { className: 'send-pill-shell' }, sendBtn);
  computedStyles.set(sendPill, { display: 'flex', flexDirection: 'row', backgroundColor: 'rgb(0, 0, 0)', borderRadius: '9999px' });
  rightGroup.removeChild(voicePill);
  rightGroup.appendChild(sendPill);
  editor.textContent = 'Fix layout';
  document.dispatchEvent({ type: 'input', target: editor });
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, sendPill);
  assert.equal(sendPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
  assert.equal(btn.disabled, false);

  // 2b. Running swaps sendPill -> painted flex stopPill: stays in rightGroup right before stopPill
  const stopBtn = h('button', { type: 'button', 'data-testid': 'input-cancel-button', 'aria-label': 'Stop' }, 'Stop');
  const stopPill = h('div', { className: 'stop-pill-shell' }, stopBtn);
  computedStyles.set(stopPill, { display: 'flex', flexDirection: 'row', backgroundColor: 'rgb(0, 0, 0)', borderRadius: '9999px' });
  rightGroup.removeChild(sendPill);
  rightGroup.appendChild(stopPill);
  harness.setRunning(true);
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, stopPill);
  assert.equal(stopPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
  assert.equal(btn.disabled, true);

  // 3. When rightGroup contains only painted sendPill (no Turbo/Mic siblings), stays inside rightGroup instead of jumping to toolbarRow
  harness.setRunning(false);
  rightGroup.removeChild(stopPill);
  rightGroup.removeChild(turboBtn);
  rightGroup.removeChild(micBtn);
  rightGroup.appendChild(sendPill);
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, sendPill);
  assert.equal(sendPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);

  // 3b. Transparent CSS Color 4 / Tailwind zero box-shadow on rightGroup is NOT treated as a painted shell; border-only inner pill IS escaped
  computedStyles.set(rightGroup, {
    display: 'flex',
    flexDirection: 'row',
    backgroundColor: 'oklch(0 0 0 / 0)',
    boxShadow: 'rgba(0, 0, 0, 0) 0px 0px 0px 0px'
  });
  const borderPill = h('div', { className: 'border-pill-shell' }, sendBtn);
  computedStyles.set(borderPill, {
    display: 'flex',
    flexDirection: 'row',
    backgroundColor: 'transparent',
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: 'rgb(200, 200, 200)'
  });
  rightGroup.removeChild(sendPill);
  rightGroup.appendChild(borderPill);
  controller.sync();
  assert.equal(bar.parentElement, rightGroup);
  assert.equal(bar.nextSibling, borderPill);
  assert.equal(borderPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);

  // 4. Flat single-row footer containing modelBtn and painted sendPill places enhance bar outside sendPill in flatFooter
  sendPill.appendChild(sendBtn);
  const flatFooter = h('div', { className: 'flat-footer' }, modelBtn, sendPill);
  computedStyles.set(flatFooter, { display: 'flex', flexDirection: 'row' });
  card.removeChild(toolbarRow);
  card.appendChild(flatFooter);
  controller.sync();
  assert.equal(bar.parentElement, flatFooter);
  assert.equal(bar.nextSibling, sendPill);
  assert.equal(sendPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);

  // 5. Non-flex block footer still escapes painted sendPill into blockFooter
  const blockFooter = h('div', { className: 'block-footer' }, sendPill);
  computedStyles.set(blockFooter, { display: 'block' });
  card.removeChild(flatFooter);
  card.appendChild(blockFooter);
  controller.sync();
  assert.equal(bar.parentElement, blockFooter);
  assert.equal(bar.nextSibling, sendPill);
  assert.equal(sendPill.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);

  controller.dispose();
  assert.equal(document.querySelector('[data-testid="agy-composer-enhance-bar"]'), null);
});

function createEnhancementHarness(t, options = {}) {
  const harness = createHarness({ betaPromptEnhance: true, ...options }, { useFakeTimers: true });
  const { h, document, flushMicrotasks } = harness;
  const editor = h('div', { contenteditable: 'true', role: 'textbox' }, '  Fix login  ');
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editor);
  const card = h('div', { className: 'surface-composer-card' }, inputBox, h('button', { type: 'button' }, 'Send'));
  const history = `  ${'A'.repeat(1700)} complete history  `;
  const userStep = h('div', { 'data-testid': 'user-input-step' }, h('div', { 'data-testid': 'user-message-bubble' }, history));
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' }, userStep, card));

  const writes = [];
  const restores = [];
  harness.env.adapter = {
    workspaceUri: () => 'file:///workspace/login',
    readComposerDraft: el => ({
      text: el.textContent,
      snapshot: { text: el.textContent, json: JSON.stringify({ style: el.getAttribute('data-draft-format') }) }
    }),
    replaceComposerText: (text, el) => {
      writes.push({ text, el });
      el.textContent = text;
      el.removeAttribute('data-draft-format');
      return true;
    },
    restoreComposerSnapshot: (snapshot, el) => {
      restores.push({ snapshot, el });
      el.textContent = snapshot.text;
      const { style } = JSON.parse(snapshot.json);
      if (style) el.setAttribute('data-draft-format', style);
      else el.removeAttribute('data-draft-format');
      return true;
    }
  };

  const pending = [];
  harness.setRequestHandler((method, params) => {
    if (method !== 'beta.enhancePrompt') return { ok: true };
    return new Promise(resolve => pending.push({ params, resolve }));
  });
  const controller = harness.api.mountBetaAi(harness.env);
  t.after(() => controller.dispose());
  const getButton = () => document.querySelector('[data-testid="agy-composer-enhance-btn"]');
  const getUndo = () => document.querySelector('[data-testid="agy-composer-enhance-undo"]');
  const click = el => el.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  async function start() {
    const previous = pending.length;
    click(getButton());
    await flushMicrotasks();
    assert.equal(pending.length, previous + 1);
    return pending.at(-1);
  }
  async function finish(req, enhanced = 'Inspect the login redirect.') {
    req.resolve({ ok: true, enhanced });
    await flushMicrotasks();
  }
  return { ...harness, editor, inputBox, history, writes, restores, controller, getButton, getUndo, click, start, finish };
}

test('enhancer discards responses to a remounted editor or a different conversation with an identical draft', async t => {
  const h = createEnhancementHarness(t);
  const request = await h.start();
  const replacement = h.h('div', { contenteditable: 'true', role: 'textbox' }, h.editor.textContent);
  h.inputBox.removeChild(h.editor);
  h.inputBox.appendChild(replacement);
  assert.equal(h.editor.isConnected, false);
  await h.finish(request);
  assert.equal(replacement.textContent, '  Fix login  ');
  assert.equal(h.writes.length, 0);
  assert.equal(h.getUndo().style.display, 'none');

  const otherConversation = await h.start();
  h.setConvId('new-conversation');
  await h.finish(otherConversation);
  assert.equal(replacement.textContent, '  Fix login  ');
  assert.equal(h.writes.length, 0);
});

test('enhancer fingerprints whitespace and editor state even when no input event fires', async t => {
  const h = createEnhancementHarness(t);
  const whitespace = await h.start();
  assert.equal(whitespace.params.draft, '  Fix login  ');
  h.editor.textContent = 'Fix login  ';
  await h.finish(whitespace);
  assert.equal(h.writes.length, 0);
  assert.equal(h.editor.textContent, 'Fix login  ');

  const formatting = await h.start();
  h.editor.setAttribute('data-draft-format', 'bold');
  await h.finish(formatting);
  assert.equal(h.writes.length, 0);
  assert.equal(h.editor.getAttribute('data-draft-format'), 'bold');
});

test('a canceled enhancement cannot apply or clear a newer request in the same editor', async t => {
  const h = createEnhancementHarness(t);
  const older = await h.start();
  h.click(h.getButton());
  const newer = await h.start();
  assert.ok(Number(newer.params.reqId.split('-').at(-1)) > Number(older.params.reqId.split('-').at(-1)));
  assert.ok(h.requests.some(r => r.method === 'beta.abortEnhance' && r.params.reqId === older.params.reqId));
  await h.finish(older, 'Stale response');
  assert.equal(h.getButton().getAttribute('data-phase'), 'loading');
  assert.equal(h.writes.length, 0);
  await h.finish(newer);
  assert.equal(h.writes.length, 1);
  assert.equal(h.editor.textContent, 'Inspect the login redirect.');
});

test('failed adapter replacement creates no Restore entry and cannot fall back to a DOM write', async t => {
  const h = createEnhancementHarness(t);
  for (const reportedSuccess of [false, true]) {
    let attempted = false;
    h.env.adapter.replaceComposerText = () => { attempted = true; return reportedSuccess; };
    await h.finish(await h.start());
    assert.equal(attempted, true);
    assert.equal(h.editor.textContent, '  Fix login  ');
    assert.equal(h.getUndo().style.display, 'none');
    h.click(h.getUndo());
    assert.equal(h.restores.length, 0);
  }
});

test('failed adapter restore can be retried and successful restore preserves the full original snapshot', async t => {
  const h = createEnhancementHarness(t);
  h.editor.setAttribute('data-draft-format', 'bold');
  await h.finish(await h.start());
  const restore = h.env.adapter.restoreComposerSnapshot;
  h.env.adapter.restoreComposerSnapshot = () => false;
  h.click(h.getUndo());
  assert.equal(h.editor.textContent, 'Inspect the login redirect.');
  assert.equal(h.getUndo().style.display, '');
  h.env.adapter.restoreComposerSnapshot = restore;
  h.click(h.getUndo());
  assert.equal(h.editor.textContent, '  Fix login  ');
  assert.equal(h.editor.getAttribute('data-draft-format'), 'bold');
  assert.equal(h.getUndo().style.display, 'none');
});

test('Restore cannot overwrite post-enhancement user edits with or without an input event', async t => {
  const h = createEnhancementHarness(t);
  for (const emitInput of [true, false]) {
    await h.finish(await h.start());
    assert.equal(h.getUndo().style.display, '');
    h.editor.textContent = 'Inspect the login redirect and check logs.';
    if (emitInput) {
      h.document.dispatchEvent({ type: 'input', target: h.editor });
      assert.equal(h.getUndo().style.display, 'none');
    }
    h.click(h.getUndo());
    assert.equal(h.editor.textContent, 'Inspect the login redirect and check logs.');
    assert.equal(h.getUndo().style.display, 'none');
    assert.equal(h.restores.length, 0);
  }
});

test('enhancer RPC omits history by default, honors context opt-out, and stays dormant when disabled', async t => {
  const h = createEnhancementHarness(t, { betaPromptEnhance: false });
  h.document.dispatchEvent({ type: 'paste', target: h.editor });
  h.document.dispatchEvent({ type: 'keydown', key: 'E', altKey: true, shiftKey: true, target: h.editor });
  await h.flushMicrotasks();
  assert.equal(h.getButton(), null);
  assert.equal(h.requests.length, 0);
  assert.equal(h.timers.pendingCount(), 0);

  h.setOptions({ betaPromptEnhance: true });
  h.controller.sync();
  const defaultHistory = await h.start();
  assert.equal(defaultHistory.params.includeHistory, false);
  assert.equal(defaultHistory.params.turns.length, 0);
  await h.finish(defaultHistory);

  h.setOptions({ betaPromptEnhanceHistory: true, betaPromptEnhanceContext: false });
  const contextOff = await h.start();
  assert.equal(contextOff.params.includeHistory, false);
  assert.equal(contextOff.params.turns.length, 0);
  assert.equal(contextOff.params.workspaceUri, '');
  await h.finish(contextOff);

  h.setOptions({ betaPromptEnhanceContext: true });
  const optedIn = await h.start();
  assert.equal(optedIn.params.includeHistory, true);
  assert.equal(optedIn.params.turns[0].user, h.history);
  h.setOptions({ betaPromptEnhanceHistory: false });
  h.controller.sync();
  assert.ok(h.requests.some(r => r.method === 'beta.abortEnhance' && r.params.reqId === optedIn.params.reqId));
  await h.finish(optedIn, 'Stale history response');

  const beforeDisable = await h.start();
  h.setOptions({ betaPromptEnhance: false });
  h.controller.sync();
  assert.ok(h.requests.some(r => r.method === 'beta.abortEnhance' && r.params.reqId === beforeDisable.params.reqId));
  await h.finish(beforeDisable, 'Stale response');
  assert.equal(h.editor.textContent, 'Inspect the login redirect.');
  assert.equal(h.getButton(), null);
});

test('betaTranslateTargetLang decouples thinking & inline activity translation from UI language, preserves UI pill locale, and reuses LRU cache on switch back', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaTranslateTargetLang: 'ja',
    betaThinkingTranslate: true,
    betaActivityTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaThinkingEngine: 'free'
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, timers, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s');
  const nativeMd = h('div', { 'data-markdown-root': 'true' }, h('p', null, 'Checking authentication flow carefully.'));
  const stepSpan = h('span', { title: 'Inspecting token cache' }, 'Inspecting token cache');
  const summarySpan = h('span', { className: 'truncate', title: 'Run tests \u00b7 Exited with code 2' }, 'Run tests \u00b7 Exited with code 2');
  const jaNativeSpan = h('span', { title: '設定ファイルを確認しています' }, '設定ファイルを確認しています');

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', null, trigger, h('div', null, nativeMd)),
    h('div', { 'data-testid': 'step-plan' },
      h('div', { 'data-testid': 'step-plan-item' }, stepSpan),
      h('div', { 'data-testid': 'step-plan-item' }, jaNativeSpan)
    ),
    h('button', { 'aria-expanded': 'false' }, summarySpan)
  );
  document.body.appendChild(convView);

  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: `[${params.targetLang}] ${params.text}`, cached: false, skipped: false, engineUsed: 'free' };
    }
    if (method === 'beta.translateBatch') {
      return {
        ok: true,
        engineUsed: 'free',
        results: (params.texts || []).map(t => ({ text: `[${params.targetLang}] ${t}`, cached: false, skipped: false }))
      };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  controller.sync();
  const io = ioInstances[0];
  assert.equal(io.observed.has(jaNativeSpan), false, 'Native Japanese step should be skipped when targetLang is ja');

  io.trigger(nativeMd, true);
  io.trigger(stepSpan, true);
  io.trigger(summarySpan, true);
  timers.advance(60);
  await flushMicrotasks();

  const thinkingReqs = requests.filter(r => r.method === 'beta.translateThinking');
  const batchReqs = requests.filter(r => r.method === 'beta.translateBatch');
  assert.equal(thinkingReqs.length, 1);
  assert.equal(thinkingReqs[0].params.targetLang, 'ja');
  assert.equal(batchReqs.length, 1);
  assert.equal(batchReqs[0].params.targetLang, 'ja');

  // Translated thinking body and inline activity follow targetLang (ja), while UI toggle pill stays in UI language (zh-CN)
  const translateRoot = convView.querySelector('[data-agy-translate-root="thinking"]');
  assert.match(translateRoot.querySelector('.agy-beta-translate-body').textContent, /\[ja\] Checking authentication flow carefully\./);
  assert.equal(translateRoot.querySelector('[data-testid="agy-thinking-translate-toggle"]').textContent, '原文');
  assert.equal(stepSpan.textContent, '[ja] Inspecting token cache');
  assert.equal(summarySpan.textContent, '[ja] Run tests - 終了コード 2');

  // Switch betaTranslateTargetLang to '' (follow UI language -> zh-CN): re-translates thinking & inline items
  harness.setOptions({ betaTranslateTargetLang: '' });
  controller.sync();
  io.trigger(stepSpan, true);
  io.trigger(summarySpan, true);
  io.trigger(jaNativeSpan, true);
  timers.advance(60);
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking')[1].params.targetLang, 'zh-CN');
  assert.match(translateRoot.querySelector('.agy-beta-translate-body').textContent, /\[zh-CN\] Checking authentication flow carefully\./);
  assert.equal(summarySpan.textContent, '[zh-CN] Run tests - 退出码 2');

  // Switch back to 'ja': hits frontend LRU cache synchronously with 0 new RPCs
  const thinkingCountBefore = requests.filter(r => r.method === 'beta.translateThinking').length;
  const batchCountBefore = requests.filter(r => r.method === 'beta.translateBatch').length;
  harness.setOptions({ betaTranslateTargetLang: 'ja' });
  controller.sync();
  timers.advance(60);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, thinkingCountBefore);
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, batchCountBefore);
  assert.match(translateRoot.querySelector('.agy-beta-translate-body').textContent, /\[ja\] Checking authentication flow carefully\./);
  assert.equal(summarySpan.textContent, '[ja] Run tests - 終了コード 2');

  controller.dispose();
});

test('Incremental streaming failures do not retry-storm on sync(), preserve Retry button, keep control bar DOM stable, and clearTranslationMemo invalidates frontend LRU', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto',
    betaComposerPredict: true
  }, { useFakeTimers: true });
  const { h, document, api, env, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }),
    'Thinking...'
  );
  const mdEl = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Paragraph one fails initially.'),
    h('p', {}, 'Paragraph two succeeds immediately.'),
    h('p', {}, 'Still streaming tail')
  );
  const view = h('div', { 'data-testid': 'conversation-view' },
    h('div', {}, trigger, h('div', {}, mdEl))
  );
  document.body.appendChild(view);

  let failFirst = true;
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      if (params.text === 'Paragraph one fails initially.' && failFirst) {
        return { ok: false, error: 'HTTP 429 rate limited' };
      }
      return { ok: true, text: `[ZH] ${params.text}`, cached: false, engineUsed: 'free' };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Only 2 requests fired (one per ready paragraph); failed para 1 must NOT keep firing on repeated sync() ticks
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  controller.sync();
  controller.sync();
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);

  // Even though paragraph 2 succeeded, Retry button & error remain visible for failed paragraph 1
  const retryBtnBefore = view.querySelector('[data-testid="agy-thinking-translate-retry"]');
  const toggleBtnBefore = view.querySelector('[data-testid="agy-thinking-translate-toggle"]');
  assert.ok(retryBtnBefore, 'Retry button should remain visible while a paragraph failed');
  assert.ok(toggleBtnBefore, 'Toggle button should exist');

  // Unchanged sync() ticks must keep the exact same button DOM nodes (no click drop / focus loss)
  controller.sync();
  assert.strictEqual(view.querySelector('[data-testid="agy-thinking-translate-retry"]'), retryBtnBefore);
  assert.strictEqual(view.querySelector('[data-testid="agy-thinking-translate-toggle"]'), toggleBtnBefore);

  // Clicking Retry clears failedParas and retries paragraph 1 cleanly
  failFirst = false;
  retryBtnBefore.click();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 3);
  assert.equal(view.querySelector('[data-testid="agy-thinking-translate-retry"]'), null);
  const translatedBody = view.querySelector('.agy-beta-translate-body');
  assert.ok(translatedBody.textContent.includes('[ZH] Paragraph one fails initially.'));
  assert.ok(translatedBody.textContent.includes('[ZH] Paragraph two succeeds immediately.'));

  // Finish streaming and verify clearTranslationMemo() forces fresh RPC on re-open
  trigger.textContent = 'Thought for 3s';
  controller.sync();
  await flushMicrotasks();
  const countBeforeClear = requests.filter(r => r.method === 'beta.translateThinking').length;

  // Collapse & clear frontend memo -> re-expand must trigger fresh RPC instead of stale memo
  trigger.setAttribute('aria-expanded', 'false');
  controller.sync();
  controller.clearTranslationMemo();
  trigger.setAttribute('aria-expanded', 'true');
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, countBeforeClear + 1);

  // Turning betaThinkingTranslate off while another beta feature stays enabled also clears frontend memo
  const countBeforeDisable = requests.filter(r => r.method === 'beta.translateThinking').length;
  harness.setOptions({ betaThinkingTranslate: false });
  controller.sync();
  harness.setOptions({ betaThinkingTranslate: true });
  controller.sync();
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, countBeforeDisable + 1);

  controller.dispose();
});

test('Streaming pendingTail sends useCache: false, evicts superseded tail from memo, and aborts superseded in-flight tail requests', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeTimers: true });
  const { h, document, api, env, timers, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }),
    'Thinking...'
  );
  const tailP = h('p', {}, 'Half written tail');
  const mdEl = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Completed first paragraph.'),
    tailP
  );
  const view = h('div', { 'data-testid': 'conversation-view' },
    h('div', {}, trigger, h('div', {}, mdEl))
  );
  document.body.appendChild(view);

  const pendingTailResolvers = new Map();
  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      if (params.text === 'Completed first paragraph.') {
        return { ok: true, text: '[ZH] Completed first paragraph.', cached: false, engineUsed: 'free' };
      }
      return new Promise(resolve => {
        pendingTailResolvers.set(params.reqId, resolve);
      });
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  await flushMicrotasks();

  // Flush first pendingTail after 480ms idle
  timers.advance(500);
  await flushMicrotasks();
  const tailReq1 = requests.find(r => r.method === 'beta.translateThinking' && r.params.text === 'Half written tail');
  assert.ok(tailReq1, 'pendingTail should flush after 480ms');
  assert.equal(tailReq1.params.useCache, false, 'pendingTail must opt out of persistent disk cache');

  // While tailReq1 is still in-flight, streaming grows the tail -> must abort tailReq1!
  tailP.textContent = 'Half written tail now extended.';
  controller.sync();
  await flushMicrotasks();
  assert.ok(
    requests.some(r => r.method === 'beta.abortTranslate' && r.params.reqId === tailReq1.params.reqId),
    'Superseded in-flight pendingTail request must be aborted'
  );

  // Flush tailReq2, let it finish, then grow tail again -> superseded prefix must be evicted from frontend memo
  timers.advance(500);
  await flushMicrotasks();
  const tailReq2 = requests.find(r => r.method === 'beta.translateThinking' && r.params.text === 'Half written tail now extended.');
  assert.ok(tailReq2);
  assert.equal(tailReq2.params.useCache, false);
  pendingTailResolvers.get(tailReq2.params.reqId)({
    ok: true,
    text: '[ZH] Half written tail now extended.',
    cached: false,
    engineUsed: 'free'
  });
  await flushMicrotasks();

  tailP.textContent = 'Half written tail now extended even further.';
  controller.sync();
  await flushMicrotasks();

  // Superseded tail prefix was evicted from frontend memo (new block with that stale prefix misses memo)
  const trigger2 = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 1s');
  const mdEl2 = h('div', { 'data-markdown-root': 'true' }, h('p', {}, 'Half written tail now extended.'));
  view.appendChild(h('div', {}, trigger2, h('div', {}, mdEl2)));
  controller.sync();
  await flushMicrotasks();
  const stalePrefixReqs = requests.filter(r => r.method === 'beta.translateThinking' && r.params.text === 'Half written tail now extended.');
  assert.equal(stalePrefixReqs.length, 2, 'Superseded tail prefix must be evicted from frontend memo');

  controller.dispose();
});

function mountStreamingTail(onTranslate) {
  const harness = createHarness({
    enabled: true,
    language: 'en',
    betaThinkingTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  }, { useFakeTimers: true });
  const { h, document, api, env } = harness;
  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
    h('span', { className: 'animate-spin' }),
    'Thinking...'
  );
  const tail = h('p', {}, 'Draft paragraph');
  const md = h('div', { 'data-markdown-root': 'true' }, tail);
  const view = h('div', { 'data-testid': 'conversation-view' }, h('div', {}, trigger, h('div', {}, md)));
  document.body.appendChild(view);
  harness.setRequestHandler((method, params) => method === 'beta.translateThinking'
    ? onTranslate(params)
    : { ok: true });
  const controller = api.mountBetaAi(env);
  return {
    ...harness,
    controller,
    trigger,
    md,
    tail,
    retry: () => view.querySelector('[data-testid="agy-thinking-translate-retry"]'),
    translated: () => view.querySelector('.agy-beta-translate-body').textContent
  };
}

test('A failed streaming tail loses its Retry state when the paragraph grows and translates', async t => {
  const state = mountStreamingTail(({ text }) => text === 'Draft paragraph'
    ? { ok: false, error: 'Translation unavailable' }
    : { ok: true, text: 'Translated complete paragraph' });
  const { controller, tail, timers, requests, flushMicrotasks, retry, translated } = state;
  t.after(() => controller.dispose());
  timers.advance(500);
  await flushMicrotasks();
  assert.ok(retry());

  tail.textContent = 'Draft paragraph with more text';
  controller.sync();
  assert.equal(retry(), null);
  timers.advance(500);
  await flushMicrotasks();
  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 2);
  assert.equal(translated(), 'Translated complete paragraph');
  assert.equal(retry(), null);
});

test('Retry requeues a failed tail even when the streamed text is unchanged', async t => {
  let count = 0;
  const { controller, timers, flushMicrotasks, retry, translated } = mountStreamingTail(() => {
    count += 1;
    return count === 1
      ? { ok: false, error: 'Translation unavailable' }
      : { ok: true, text: 'Translated draft' };
  });
  t.after(() => controller.dispose());
  timers.advance(500);
  await flushMicrotasks();
  controller.sync();
  timers.advance(500);
  await flushMicrotasks();
  assert.equal(count, 1);

  assert.ok(retry());
  retry().click();
  timers.advance(500);
  await flushMicrotasks();
  assert.equal(count, 2);
  assert.equal(translated(), 'Translated draft');
  assert.equal(retry(), null);
});

for (const endsStreaming of [true, false]) {
  test(`An in-flight tail translation survives ${endsStreaming ? 'the end of streaming' : 'the next paragraph'}`, async t => {
    const { promise, resolve } = Promise.withResolvers();
    const state = mountStreamingTail(({ text }) => text === 'Draft paragraph'
      ? promise
      : { ok: true, text: 'Translated next paragraph' });
    const { h, controller, trigger, md, timers, requests, flushMicrotasks, translated } = state;
    t.after(() => controller.dispose());
    timers.advance(500);
    await flushMicrotasks();
    const first = requests.find(r => r.method === 'beta.translateThinking');
    assert.ok(first);
    assert.equal(first.params.useCache, false);

    if (endsStreaming) {
      trigger.textContent = 'Thought for 1s';
    } else {
      md.appendChild(h('p', {}, 'Next streaming paragraph'));
    }
    controller.sync();
    timers.advance(500);
    await flushMicrotasks();
    assert.equal(requests.some(r => r.method === 'beta.abortTranslate' && r.params.reqId === first.params.reqId), false);
    assert.equal(requests.filter(r => r.method === 'beta.translateThinking' && r.params.text === 'Draft paragraph').length, 1);

    resolve({ ok: true, text: 'Translated draft' });
    await flushMicrotasks();
    assert.ok(translated().startsWith('Translated draft'));
    if (!endsStreaming) assert.ok(translated().includes('Translated next paragraph'));
  });
}

test('Issue #271: betaActivityTranslate runs independently when betaThinkingTrigger is manual or betaThinkingTranslate is false', async () => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaTranslateTargetLang: 'ja',
    betaThinkingTranslate: true,
    betaThinkingTrigger: 'manual',
    betaThinkingDisplay: 'bilingual',
    betaThinkingEngine: 'free',
    betaActivityTranslate: true
  }, { useFakeIO: true, useFakeTimers: true });
  const { h, document, api, env, ioInstances, moInstances, timers, requests, flushMicrotasks } = harness;

  const trigger = h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 2s');
  const nativeMd = h('div', { 'data-markdown-root': 'true' }, h('p', null, 'Checking authentication flow carefully.'));
  const stepSpan = h('span', { title: 'Inspecting workspace routes' }, 'Inspecting workspace routes');
  const summarySpan = h('span', { className: 'truncate', title: 'Run unit tests \u00b7 Exited with code 1' }, 'Run unit tests \u00b7 Exited with code 1');

  const convView = h('div', { 'data-testid': 'conversation-view' },
    h('div', null, trigger, h('div', null, nativeMd)),
    h('div', { 'data-testid': 'step-plan' },
      h('div', { 'data-testid': 'step-plan-item' }, stepSpan)
    ),
    h('button', { 'aria-expanded': 'false' }, summarySpan)
  );
  document.body.appendChild(convView);

  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateBatch') {
      return {
        ok: true,
        engineUsed: 'free',
        results: (params.texts || []).map(t => ({ text: `[${params.targetLang}] ${t}`, cached: false, skipped: false }))
      };
    }
    return { ok: true, text: 'unused' };
  });

  // 1. betaThinkingTrigger === 'manual' with betaThinkingTranslate === true:
  //    thinking block waits for manual click, while inline steps & summaries auto-translate
  const controller = api.mountBetaAi(env);
  controller.sync();
  assert.equal(ioInstances.length, 1);
  const io = ioInstances[0];
  io.trigger(nativeMd, true);
  io.trigger(stepSpan, true);
  io.trigger(summarySpan, true);
  timers.advance(60);
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 0);
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, 1);
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch')[0].params.targetLang, 'ja');
  assert.equal(stepSpan.textContent, '[ja] Inspecting workspace routes');
  assert.equal(stepSpan.getAttribute('data-pt-tip'), '[ja] Inspecting workspace routes\nInspecting workspace routes');
  assert.equal(summarySpan.textContent, '[ja] Run unit tests - 終了コード 1');

  // 2. Turning off betaThinkingTranslate while betaActivityTranslate stays ON:
  //    thinking overlay is removed, shared IntersectionObserver stays connected, and newly added steps still translate
  harness.setOptions({ betaThinkingTranslate: false });
  controller.sync();
  assert.equal(convView.querySelector('[data-agy-translate-root="thinking"]'), null);
  assert.equal(io.disconnected, false, 'shared IntersectionObserver must remain active while betaActivityTranslate is enabled');
  assert.equal(stepSpan.textContent, '[ja] Inspecting workspace routes');

  const secondStepSpan = h('span', { title: 'Verifying build output' }, 'Verifying build output');
  convView.querySelector('[data-testid="step-plan"]').appendChild(
    h('div', { 'data-testid': 'step-plan-item' }, secondStepSpan)
  );
  // Repeated sync() calls while betaThinkingTranslate === false must NOT disconnect or reset observedInlineMap
  controller.sync();
  controller.sync();
  assert.equal(io.disconnected, false);
  assert.equal(io.observed.has(secondStepSpan), true);

  // Title attribute mutations still trigger sync when betaThinkingTranslate is false and betaActivityTranslate is true
  moInstances[0].trigger([{ type: 'attributes', attributeName: 'title', target: secondStepSpan }]);
  assert.ok(timers.pendingCount() > 0);
  timers.advance(100);
  io.trigger(secondStepSpan, true);
  timers.advance(60);
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 0);
  assert.equal(requests.filter(r => r.method === 'beta.translateBatch').length, 2);
  assert.equal(secondStepSpan.textContent, '[ja] Verifying build output');

  // 3. Disabling betaActivityTranslate restores original text and disconnects idle IntersectionObserver
  harness.setOptions({ betaActivityTranslate: false });
  controller.sync();
  assert.equal(stepSpan.textContent, 'Inspecting workspace routes');
  assert.equal(secondStepSpan.textContent, 'Verifying build output');
  assert.equal(io.disconnected, true);

  controller.dispose();
});

test('Issue #292: Composer Prompt Enhancer honors custom betaPromptEnhanceHotkey, macOS Option/Cmd labels, and empty disabled hotkey', async () => {
  const harness = createHarness({
    language: 'en',
    betaPromptEnhance: true,
    betaPromptEnhanceHotkey: 'Alt+Shift+E',
    betaComposerPredict: false,
    betaThinkingTranslate: false
  }, { useFakeTimers: true });
  const { h, document, flushMicrotasks } = harness;

  const convView = h('div', { 'data-testid': 'conversation-view' });
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const sendBtn = h('button', { type: 'button', 'data-testid': 'send-button', 'aria-label': 'Send message' }, 'Send');
  const footer = h('div', { className: 'composer-footer' }, sendBtn);
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editor);
  const card = h('div', { className: 'surface-composer-card' }, inputBox, footer);
  convView.appendChild(card);
  document.body.appendChild(convView);

  harness.env.platform = 'darwin';
  harness.env.adapter = {
    readComposerDraft: el => ({ text: el.textContent, snapshot: { text: el.textContent } }),
    replaceComposerText: (text, el) => { el.textContent = text; return true; },
    restoreComposerSnapshot: (snap, el) => { el.textContent = snap.text; return true; }
  };

  let enhanceCount = 0;
  harness.setRequestHandler(method => {
    if (method === 'beta.enhancePrompt') {
      enhanceCount += 1;
      return { ok: true, enhanced: `rewritten-${enhanceCount}` };
    }
    return { ok: true };
  });

  const controller = harness.api.mountBetaAi(harness.env);
  const btn = document.querySelector('[data-testid="agy-composer-enhance-btn"]');
  assert.equal(btn.getAttribute('title'), 'Type a prompt to enhance (Option+Shift+E)');

  editor.textContent = 'polish this draft';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.equal(btn.getAttribute('title'), 'Enhance prompt (with rules & workspace context, Option+Shift+E)');

  // Switch to Meta+Shift+E (Cmd+Shift+E on macOS)
  harness.setOptions({ betaPromptEnhanceHotkey: 'Meta+Shift+E' });
  controller.sync();
  assert.equal(btn.getAttribute('title'), 'Enhance prompt (with rules & workspace context, Cmd+Shift+E)');

  // Old Alt+Shift+E does not trigger
  document.activeElement = editor;
  document.dispatchEvent({
    type: 'keydown', key: 'E', code: 'KeyE', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false,
    target: editor, preventDefault() {}, stopPropagation() {}
  });
  await flushMicrotasks();
  assert.equal(enhanceCount, 0);

  // New Meta+Shift+E triggers enhance
  document.dispatchEvent({
    type: 'keydown', key: 'E', code: 'KeyE', altKey: false, shiftKey: true, ctrlKey: false, metaKey: true,
    target: editor, preventDefault() {}, stopPropagation() {}
  });
  await flushMicrotasks();
  assert.equal(enhanceCount, 1);

  // Disable hotkey -> tooltip omits shortcut, keyboard does nothing, clicking button still triggers
  harness.setOptions({ betaPromptEnhanceHotkey: '' });
  controller.sync();
  assert.equal(btn.getAttribute('title'), 'Enhance prompt (with rules & workspace context)');
  document.dispatchEvent({
    type: 'keydown', key: 'E', code: 'KeyE', altKey: false, shiftKey: true, ctrlKey: false, metaKey: true,
    target: editor, preventDefault() {}, stopPropagation() {}
  });
  await flushMicrotasks();
  assert.equal(enhanceCount, 1);
  btn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(enhanceCount, 2);

  controller.dispose();
});

test('composer prediction redacts credentials before DOM context truncation', async t => {
  for (const usePlanner of [true, false]) {
    await t.test(usePlanner ? 'planner response' : 'fallback response', async t => {
      const harness = createHarness({ betaComposerPredict: true });
      const { h, document, api, env, requests, flushMicrotasks } = harness;
      const password = 'password=' + 'p'.repeat(70);
      const apiKey = 'sk-' + 'k'.repeat(70);
      const [headCredential, tailCredential] = usePlanner ? [password, apiKey] : [apiKey, password];
      const userText = 'u'.repeat(1159) + ' ' + tailCredential + ' user detail'.repeat(10);
      const assistantText = 'h'.repeat(559) + ' ' + headCredential + ' ' + 'm'.repeat(100) + ' ' +
        tailCredential + ' ' + 't'.repeat(1759) + ' tail detail';
      const assistant = usePlanner ? h('div', { 'data-testid': 'planner-response-text' }, assistantText) : assistantText;
      const editor = h('div', { contenteditable: 'true', role: 'textbox' });
      document.body.appendChild(h('div', { 'data-testid': 'conversation-view' },
        h('div', { 'data-testid': 'user-input-step' }, userText),
        h('div', { 'data-testid': 'agent-response' }, assistant),
        h('div', { 'data-testid': 'agent-input-box' }, h('div', {}, editor))));

      const predictor = createIntentPredictor();
      const prompts = [];
      harness.setRequestHandler((method, params) => {
        assert.equal(method, 'beta.predictIntent');
        return predictor.predict({
          ...params,
          aiConfig: { provider: 'openai-responses', baseUrl: 'https://example.com/v1', model: 'test-model', apiKey: 'unused-fixture-key' },
          fetcher: async (_url, { body }) => {
            prompts.push(body);
            return Response.json({ output_text: 'Verify the result.' });
          }
        });
      });

      const controller = api.mountBetaAi(env);
      t.after(() => controller.dispose());
      document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
      await flushMicrotasks();

      assert.equal(requests.length, 1);
      assert.equal(prompts.length, 1);
      const [{ user, assistant: reply }] = requests[0].params.turns;
      assert.match(user, /\[REDACTED(?:_SECRET)?\]/);
      assert.equal(user.length, 1200);
      const [head, tail] = reply.split('\n...\n');
      assert.match(head, /\[REDACTED(?:_SECRET)?\]/);
      assert.match(tail, /\[REDACTED(?:_SECRET)?\]/);
      assert.ok(head.length <= 600 && tail.length <= 1800);
      assert.match(prompts[0], /tail detail/);
      for (const text of [user, reply, prompts[0]]) {
        assert.doesNotMatch(text, /p{8}|k{8}/);
      }
    });
  }
});

test('Composer inline refresh sits beside Tab when ready, whispers in corner when empty idle, hides while drafting, and never touches footer', async t => {
  const harness = createHarness({ betaComposerPredict: true }, { useFakeTimers: true });
  const { h, document, api, env, requests, flushMicrotasks, timers } = harness;
  const editor = h('div', { contenteditable: 'true', role: 'textbox' });
  const editorWrap = h('div', { className: 'relative w-full' }, editor);
  const model = h('button', { 'data-testid': 'model-selector-trigger' });
  const send = h('button', { 'data-testid': 'send-button' });
  const footer = h('div', { className: 'agy-composer-footer' }, model, send);
  const inputBox = h('div', { 'data-testid': 'agent-input-box' }, editorWrap, footer);
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Fix the parser'),
    h('div', { 'data-testid': 'agent-response' }, 'Parser fixed.'),
    inputBox
  ));

  const pending = [];
  harness.setRequestHandler(method => {
    if (method !== 'beta.predictIntent') return { ok: true };
    const { promise, resolve } = Promise.withResolvers();
    pending.push(resolve);
    return promise;
  });

  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());

  // Footer stays 100% untouched (no extra buttons injected into footer!)
  assert.deepEqual(footer.children, [model, send]);

  // Empty idle composer with no suggestion shows subtle corner trigger
  let trigger = editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]');
  assert.ok(trigger);
  assert.equal(trigger.getAttribute('data-agy-predict-slot'), 'corner');
  assert.equal(trigger.getAttribute('aria-label'), '预测下一句');
  assert.equal(trigger.getAttribute('aria-busy'), 'false');
  assert.equal(editorWrap.getAttribute('data-agy-predict-idle-host'), 'true');

  // mousedown preserves editor focus (preventDefault + stopPropagation)
  let prevented = false;
  let stopped = false;
  trigger.dispatchEvent({ type: 'mousedown', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true);
  assert.equal(stopped, true);

  // Clicking corner trigger forces prediction & sets aria-busy="true"
  trigger.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].params.forceRefresh, true);
  assert.equal(requests[0].params.previousSuggestion, undefined);
  assert.equal(trigger.getAttribute('aria-busy'), 'true');

  // Duplicate click while forced refresh is in-flight does not double-fire
  trigger.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(requests.length, 1);

  // Resolve prediction -> corner button hands off cleanly to inline button beside [Tab]
  pending.shift()({ ok: true, suggestion: '顺便跑一下单元测试' });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelectorAll('[data-testid="agy-predict-refresh-trigger"]').length, 1);
  const ghost = editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]');
  assert.ok(ghost);
  assert.equal(ghost.hasAttribute('aria-hidden'), false, 'overlay wrapper must not set aria-hidden when hosting interactive refresh button');
  assert.equal(ghost.querySelector('.agy-beta-ghost-label')?.getAttribute('aria-hidden'), 'true');
  assert.equal(ghost.querySelector('kbd.agy-ghost-tab')?.getAttribute('aria-hidden'), 'true');
  trigger = ghost.querySelector('[data-testid="agy-predict-refresh-trigger"]');
  assert.ok(trigger);
  assert.equal(trigger.getAttribute('data-agy-predict-slot'), 'inline');
  assert.equal(trigger.getAttribute('aria-label'), '换一条建议');
  assert.deepEqual(footer.children, [model, send]);

  const styleCss = document.head.querySelector('style[data-agy-beta-ai-style]')?.textContent || '';
  const extractRule = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return styleCss.match(new RegExp(`${escaped}\\{([^}]*)\\}`))?.[1] || '';
  };
  const actionsRule = extractRule('.agy-beta-ghost-overlay .agy-ghost-actions');
  assert.match(actionsRule, /(?:^|;)line-height:1(?:;|$)/);
  assert.match(actionsRule, /(?:^|;)vertical-align:middle(?:;|$)/);
  assert.match(actionsRule, /(?:^|;)position:relative(?:;|$)/);
  assert.match(actionsRule, /(?:^|;)top:-1px(?:;|$)/);
  assert.doesNotMatch(actionsRule, /(?:^|;)vertical-align:-[0-9.]+px(?:;|$)/);
  for (const selector of ['.agy-beta-ghost-overlay .agy-ghost-tab', '.agy-ghost-refresh']) {
    const rule = extractRule(selector);
    assert.match(rule, /(?:^|;)height:18px(?:;|$)/);
    assert.match(rule, /(?:^|;)margin:0(?:;|$)/);
  }

  // Clicking inline refresh sends forceRefresh: true + previousSuggestion
  trigger.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].params.forceRefresh, true);
  assert.equal(requests[1].params.previousSuggestion, '顺便跑一下单元测试');
  assert.equal(editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]')?.getAttribute('aria-busy'), 'true');

  pending.shift()({ ok: true, suggestion: '顺手检查一下边界条件' });
  await flushMicrotasks();
  assert.equal(editorWrap.querySelector('.agy-beta-ghost-label')?.textContent, '顺手检查一下边界条件');

  // Press Escape -> dismisses ghost, restores quiet corner trigger so user can re-roll later
  document.activeElement = editor;
  document.dispatchEvent({ type: 'keydown', key: 'Escape', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-composer-ghost-text"]'), null);
  trigger = editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]');
  assert.equal(trigger?.getAttribute('data-agy-predict-slot'), 'corner');

  // Typing draft hides refresh button completely
  editor.textContent = 'hello';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.equal(editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]'), null);

  // Clearing draft while idle restores corner button (and hides during running)
  editor.textContent = '';
  document.dispatchEvent({ type: 'input', target: editor });
  assert.ok(editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]'));

  harness.setRunning(true);
  harness.emit();
  assert.equal(editorWrap.querySelector('[data-testid="agy-predict-refresh-trigger"]'), null);

  // Clean dispose leaves zero DOM nodes, attributes, timers, or listeners
  controller.dispose();
  assert.equal(document.querySelector('[data-testid="agy-predict-refresh-trigger"]'), null);
  assert.equal(editorWrap.hasAttribute('data-agy-predict-idle-host'), false);
  assert.equal(timers.pendingCount(), 0);
  assert.equal(document._listenerCount(), 0);
});

test('Issue #458: intent prediction extracts mixed planner + unmarked final replies, keeps inline children joined, and prefers scoped native toolbar finalResponseText', async t => {
  // 1. Mixed DOM response (pre-tool planner-response-text + excluded tool/subagent UI + unmarked final reply with inline <code>)
  {
    const harness = createHarness({ betaComposerPredict: true }, { useFakeTimers: true });
    const { h, document, api, env, requests, flushMicrotasks } = harness;
    const editor = h('div', { contenteditable: 'true', role: 'textbox' });
    const inputBox = h('div', { 'data-testid': 'agent-input-box' }, h('div', { className: 'relative w-full' }, editor));
    document.body.appendChild(h('div', { 'data-testid': 'conversation-view' },
      h('div', { 'data-testid': 'user-input-step' }, '修复一下解析器'),
      h('div', { 'data-testid': 'agent-response' },
        h('div', { 'data-testid': 'planner-response-text' }, h('p', {}, '先检查 ', h('code', {}, 'parser.mjs'), '。')),
        h('div', { 'data-testid': 'tool-group-collapsible' }, 'Ran 3 tools'),
        h('div', { 'data-testid': 'subagent-group-collapsible' }, 'Subagent worker output'),
        h('div', { 'data-markdown-root': 'true' }, h('p', {}, '已完成修改并验证 ', h('code', {}, 'npm test'), ' 全部通过。'))
      ),
      inputBox
    ));
    harness.setRequestHandler(() => ({ ok: true, suggestion: '顺便提交吧' }));
    const controller = api.mountBetaAi(env);
    t.after(() => controller.dispose());
    document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
    await flushMicrotasks();

    assert.equal(requests.length, 1);
    const extracted = requests[0].params.turns[0].assistant;
    assert.ok(extracted.includes('先检查 parser.mjs。'), `inline <code> must not split with newlines: ${JSON.stringify(extracted)}`);
    assert.ok(extracted.includes('已完成修改并验证 npm test 全部通过。'), `unmarked final reply must be collected alongside planner-response-text: ${JSON.stringify(extracted)}`);
    assert.equal(extracted.includes('Ran 3 tools'), false);
    assert.equal(extracted.includes('Subagent worker output'), false);
  }

  // 2. Scoped native Fiber fast-path via [data-testid="cascade-system-message-toolbar"]
  {
    const harness = createHarness({ betaComposerPredict: true }, { useFakeTimers: true });
    const { h, document, api, env, requests, flushMicrotasks, context } = harness;
    const editor = h('div', { contenteditable: 'true', role: 'textbox' });
    const inputBox = h('div', { 'data-testid': 'agent-input-box' }, h('div', { className: 'relative w-full' }, editor));
    const toolbar = h('div', { 'data-testid': 'cascade-system-message-toolbar' });
    let seenTarget = null;
    context.__agyNativeAdapter = {
      finalResponseText(el) {
        seenTarget = el;
        return { finalText: '### 完成\n- 修改了 `lib/session-parser.mjs`', hasIntermediate: true };
      }
    };
    document.body.appendChild(h('div', { 'data-testid': 'conversation-view' },
      h('div', { 'data-testid': 'user-input-step' }, '修复一下解析器'),
      h('div', { 'data-testid': 'agent-response' },
        h('div', { 'data-testid': 'planner-response-text' }, 'Fallback DOM text'),
        toolbar
      ),
      inputBox
    ));
    harness.setRequestHandler(() => ({ ok: true, suggestion: '顺便提交吧' }));
    const controller = api.mountBetaAi(env);
    t.after(() => controller.dispose());
    document.dispatchEvent({ type: 'pointerdown', button: 0, isTrusted: true, target: editor });
    await flushMicrotasks();

    assert.equal(seenTarget, toolbar, 'finalResponseText must be scoped strictly to cascade-system-message-toolbar');
    assert.equal(requests[0].params.turns[0].assistant, '### 完成\n- 修改了 `lib/session-parser.mjs`');
  }
});

test('Issue #508: side-question-tab-conversation thinking block and activity steps translate when conversation-view is also present', async (t) => {
  const harness = createHarness({
    enabled: true,
    language: 'zh-CN',
    betaThinkingTranslate: true,
    betaActivityTranslate: true,
    betaThinkingDisplay: 'replace',
    betaThinkingTrigger: 'auto'
  });
  const { h, document, api, env, requests, flushMicrotasks } = harness;

  const mainView = h('div', { 'data-testid': 'conversation-view' },
    h('div', { 'data-testid': 'user-input-step' }, 'Main chat prompt')
  );
  const sideMd = h('div', { 'data-markdown-root': 'true' },
    h('p', {}, 'Checking side question context.')
  );
  const sideStepSpan = h('span', { title: 'Reading side question files' }, 'Reading side question files');
  const sideTab = h('div', { 'data-testid': 'side-question-tab-conversation' },
    h('div', {},
      h('button', { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, 'Thought for 1s'),
      h('div', {}, sideMd)
    ),
    h('div', { 'data-testid': 'step-plan' },
      h('div', { 'data-testid': 'step-plan-item' }, sideStepSpan)
    )
  );
  document.body.appendChild(mainView);
  document.body.appendChild(sideTab);

  harness.setRequestHandler((method, params) => {
    if (method === 'beta.translateThinking') {
      return { ok: true, text: '正在检查侧面提问上下文。', cached: false, engineUsed: 'free' };
    }
    if (method === 'beta.translateBatch') {
      return {
        ok: true,
        engineUsed: 'free',
        results: (params?.texts || []).map(() => ({ text: '正在读取侧面提问文件', cached: false, skipped: false }))
      };
    }
    return { ok: true };
  });

  const controller = api.mountBetaAi(env);
  t.after(() => controller.dispose());
  await flushMicrotasks();

  assert.equal(requests.filter(r => r.method === 'beta.translateThinking').length, 1);
  assert.equal(sideMd.getAttribute('data-agy-translate-hidden'), 'true');
  assert.equal(sideTab.querySelector('.agy-beta-translate-body')?.textContent, '正在检查侧面提问上下文。');

  await new Promise(resolve => setTimeout(resolve, 70));
  await flushMicrotasks();
  assert.equal(sideStepSpan.textContent, '正在读取侧面提问文件');
});

test('prompt enhancement sends reference tokens, applies them, and keeps the draft when one is lost', async t => {
  const harness = createHarness({ betaPromptEnhance: true, betaComposerPredict: false, betaThinkingTranslate: false });
  const { h, document, requests, flushMicrotasks } = harness;
  const editor = h('div', { contenteditable: 'true', role: 'textbox' }, 'fix  please');
  const sendBtn = h('button', { type: 'button', 'data-testid': 'send-button' }, 'Send');
  document.body.appendChild(h('div', { 'data-testid': 'conversation-view' },
    h('div', { className: 'surface-composer-card' }, h('div', { 'data-testid': 'agent-input-box' }, editor), h('div', {}, sendBtn))));
  const references = [{ token: '{{ref1}}', label: '@app.js (file)', node: { type: 'contextScopeItemMention' } }];
  const applied = [];
  harness.env.adapter = {
    readComposerDraft: el => ({ text: el.textContent, snapshot: { json: JSON.stringify(el.textContent), text: el.textContent } }),
    replaceComposerText: () => assert.fail('a draft with references must not be replaced by plain text'),
    composerReferences: () => ({ text: 'fix {{ref1}} please', references }),
    applyComposerRewrite: (text, refs, el) => {
      applied.push([text, refs]);
      if (!text.includes('{{ref1}}')) return '';
      return (el.textContent = text.replace('{{ref1}}', ''));
    }
  };
  let enhanced = 'Fix the crash.';
  harness.setRequestHandler(() => ({ ok: true, enhanced }));
  const controller = harness.api.mountBetaAi(harness.env);
  t.after(() => controller.dispose());
  const run = async () => {
    document.querySelector('[data-testid="agy-composer-enhance-btn"]').dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} });
    await flushMicrotasks();
  };
  const error = () => document.querySelector('[data-testid="agy-composer-enhance-error"]');

  await run();
  assert.equal(requests[0].params.draft, 'fix {{ref1}} please');
  assert.deepEqual(JSON.parse(JSON.stringify(requests[0].params.references)), [{ token: '{{ref1}}', label: '@app.js (file)' }]);
  assert.equal(editor.textContent, 'fix  please');
  assert.equal(error().style.display, '');
  assert.match(error().textContent, /已保留原内容/);

  enhanced = 'Find why {{ref1}} crashes.';
  await run();
  assert.equal(applied.at(-1)[1], references);
  assert.equal(editor.textContent, 'Find why  crashes.');
  assert.equal(error().style.display, 'none');
  assert.equal(document.querySelector('[data-testid="agy-composer-enhance-undo"]').style.display, '');
});
