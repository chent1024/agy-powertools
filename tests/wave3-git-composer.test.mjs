import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  clearGitContextCache,
  DEFAULT_GIT_CACHE_TTL_MS,
  enrichWorkspaceGit,
  gitContextSignature,
  inspectWorkspaceGit,
  isSafeBranchName,
  listWorkspaceBranches,
  MAX_GIT_FILE_BYTES,
  readBoundedText,
  switchWorkspaceBranch
} from '../lib/git-context.mjs';
import { startNativeIntegration } from '../lib/native-host.mjs';
import { collectPackage, validatePackage } from '../lib/package.mjs';

const FORBIDDEN_DOTS = /[\u00b7\u2022\u2027\u30fb]/;

test('git-context async reader: normal repo, linked worktree (relative & absolute), detached HEAD, active ops, submodule, and non-git dir', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-w3-git-'));
  t.after(() => {
    clearGitContextCache();
    rmSync(root, { recursive: true, force: true });
  });

  // 1. Normal repo + nested subdir
  const repoDir = join(root, 'demo-repo');
  const dotGit = join(repoDir, '.git');
  const subDir = join(repoDir, 'packages', 'web', 'src');
  mkdirSync(dotGit, { recursive: true });
  mkdirSync(subDir, { recursive: true });
  writeFileSync(join(dotGit, 'HEAD'), 'ref: refs/heads/feature/wave-3\n');

  const normal = await inspectWorkspaceGit(subDir, { force: true });
  assert.ok(normal);
  assert.equal(normal.available, true);
  assert.equal(normal.isWorktree, false);
  assert.equal(normal.repoName, 'demo-repo');
  assert.equal(normal.branch, 'feature/wave-3');
  assert.equal(normal.detached, false);
  assert.equal(normal.operation, '');

  // 2. Linked worktree with relative gitdir + commondir
  const wtMetaDir = join(dotGit, 'worktrees', 'wt-alpha');
  const wtDir = join(root, 'worktrees', 'demo-repo', 'wt-alpha');
  mkdirSync(wtMetaDir, { recursive: true });
  mkdirSync(wtDir, { recursive: true });
  writeFileSync(join(wtMetaDir, 'HEAD'), 'ref: refs/heads/wt/alpha-fix\n');
  writeFileSync(join(wtMetaDir, 'commondir'), '../..\n');
  writeFileSync(join(wtDir, '.git'), `gitdir: ${relative(wtDir, wtMetaDir)}\n`);

  const wt = await inspectWorkspaceGit(wtDir, { force: true });
  assert.ok(wt);
  assert.equal(wt.available, true);
  assert.equal(wt.isWorktree, true);
  assert.equal(wt.repoName, 'demo-repo');
  assert.equal(wt.worktreeName, 'wt-alpha');
  assert.equal(wt.branch, 'wt/alpha-fix');

  // 3. Linked worktree with absolute gitdir + detached HEAD + active rebase operation
  const wtBetaMeta = join(dotGit, 'worktrees', 'wt-beta');
  const wtBetaDir = join(root, 'wt-beta');
  mkdirSync(join(wtBetaMeta, 'rebase-merge'), { recursive: true });
  mkdirSync(wtBetaDir, { recursive: true });
  writeFileSync(join(wtBetaMeta, 'HEAD'), 'abcdef1234567890abcdef1234567890abcdef12\n');
  writeFileSync(join(wtBetaMeta, 'commondir'), '../..\n');
  writeFileSync(join(wtBetaDir, '.git'), `gitdir: ${wtBetaMeta}\n`);

  const detachedWt = await inspectWorkspaceGit(wtBetaDir, { force: true });
  assert.ok(detachedWt);
  assert.equal(detachedWt.isWorktree, true);
  assert.equal(detachedWt.detached, true);
  assert.equal(detachedWt.headSha, 'abcdef1');
  assert.equal(detachedWt.operation, 'rebase');

  // 4. Active merge operation in normal repo
  writeFileSync(join(dotGit, 'MERGE_HEAD'), '1111111111111111111111111111111111111111\n');
  const merging = await inspectWorkspaceGit(repoDir, { force: true });
  assert.equal(merging.operation, 'merge');

  // 5. Submodule .git file must NOT be misclassified as a linked worktree
  const modMeta = join(dotGit, 'modules', 'sub-lib');
  const modDir = join(repoDir, 'sub-lib');
  mkdirSync(modMeta, { recursive: true });
  mkdirSync(modDir, { recursive: true });
  writeFileSync(join(modMeta, 'HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(modDir, '.git'), `gitdir: ${modMeta}\n`);
  const submod = await inspectWorkspaceGit(modDir, { force: true });
  assert.equal(submod.isWorktree, false);
  assert.equal(submod.branch, 'main');

  // 6. Non-git directory returns null
  const plainDir = join(root, 'plain-dir');
  mkdirSync(plainDir, { recursive: true });
  assert.equal(await inspectWorkspaceGit(plainDir, { force: true }), null);

  // 7. Missing worktree with recordedBranch returns graceful missing state
  const missingWt = await inspectWorkspaceGit(join(root, 'worktrees', 'demo-repo', 'deleted-wt'), {
    recordedBranch: 'old-branch',
    worktreeId: 'wt-del',
    force: true
  });
  assert.ok(missingWt);
  assert.equal(missingWt.available, false);
  assert.equal(missingWt.missing, true);
  assert.equal(missingWt.isWorktree, true);
  assert.equal(missingWt.branch, 'old-branch');

  // 8. enrichWorkspaceGit enriches workspace metadata cleanly
  const resolved = await enrichWorkspaceGit(
    {
      name: 'demo-repo',
      path: wtDir,
      worktreeId: 'wt-alpha',
      recordedBranch: 'wt/alpha-fix',
      workspaces: [{ name: 'demo-repo', path: wtDir, recordedBranch: 'wt/alpha-fix' }]
    },
    { enabled: true, force: true }
  );
  assert.ok(resolved?.git);
  assert.equal(resolved.git.isWorktree, true);
  assert.equal(resolved.git.branch, 'wt/alpha-fix');
  assert.ok(gitContextSignature(resolved.git).length > 0);
});

test('git-context enforces strict 4096-byte FileHandle read cap, 12s TTL cache, and disabled zero-I/O', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-w3-git-cap-'));
  t.after(() => {
    clearGitContextCache();
    rmSync(root, { recursive: true, force: true });
  });

  // Strict byte cap on oversized file (> 256 KB)
  const hugeFile = join(root, 'huge-head');
  writeFileSync(hugeFile, 'ref: refs/heads/capped-branch\n' + 'x'.repeat(300_000));
  const bounded = await readBoundedText(hugeFile, 8192);
  assert.equal(Buffer.byteLength(bounded, 'utf8'), MAX_GIT_FILE_BYTES);
  assert.ok(bounded.startsWith('ref: refs/heads/capped-branch\n'));

  // TTL cache: returns cached branch within 12s without re-reading disk, refreshes after TTL or force:true
  const repoDir = join(root, 'ttl-repo');
  const dotGit = join(repoDir, '.git');
  mkdirSync(dotGit, { recursive: true });
  writeFileSync(join(dotGit, 'HEAD'), 'ref: refs/heads/first-branch\n');

  const t0 = 1_796_600_000_000;
  const first = await inspectWorkspaceGit(repoDir, { now: t0 });
  assert.equal(first.branch, 'first-branch');

  // Mutate HEAD on disk; within TTL must return cached branch
  writeFileSync(join(dotGit, 'HEAD'), 'ref: refs/heads/second-branch\n');
  const cached = await inspectWorkspaceGit(repoDir, { now: t0 + DEFAULT_GIT_CACHE_TTL_MS - 1000 });
  assert.equal(cached.branch, 'first-branch');

  // After TTL expires, refreshes from disk
  const expired = await inspectWorkspaceGit(repoDir, { now: t0 + DEFAULT_GIT_CACHE_TTL_MS + 100 });
  assert.equal(expired.branch, 'second-branch');

  // Mutate again and verify force:true bypasses TTL
  writeFileSync(join(dotGit, 'HEAD'), 'ref: refs/heads/third-branch\n');
  const forced = await inspectWorkspaceGit(repoDir, { now: t0 + DEFAULT_GIT_CACHE_TTL_MS + 200, force: true });
  assert.equal(forced.branch, 'third-branch');

  // Disabled mode must perform strict zero filesystem I/O (not even lstat or open)
  let fsCalls = 0;
  const origLstat = fs.promises.lstat;
  const origOpen = fs.promises.open;
  const lstatMock = t.mock.method(fs.promises, 'lstat', async (...args) => { fsCalls++; return origLstat(...args); });
  const openMock = t.mock.method(fs.promises, 'open', async (...args) => { fsCalls++; return origOpen(...args); });
  syncBuiltinESMExports();
  try {
    const off1 = await inspectWorkspaceGit(repoDir, { enabled: false });
    const off2 = await enrichWorkspaceGit({ name: 'ttl-repo', path: repoDir }, { enabled: false });
    assert.equal(off1, null);
    assert.equal(off2.git, undefined);
    assert.equal(fsCalls, 0, 'Disabled git-context must execute zero fs.promises calls');
  } finally {
    lstatMock.mock.restore();
    openMock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('native-host git.context RPC enforces disabled zero-I/O, skips SSH gracefully, and resolves async git context when enabled', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-w3-host-git-'));
  const repoDir = join(dir, 'project-alpha');
  mkdirSync(join(repoDir, '.git'), { recursive: true });
  writeFileSync(join(repoDir, '.git', 'HEAD'), 'ref: refs/heads/beta\n');
  const portFile = join(dir, 'DevToolsActivePort');
  writeFileSync(portFile, '54997');
  const origin = 'https://127.0.0.1:54997';
  const target = { id: 'hub', type: 'page', url: origin, title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:54997/devtools/page/hub' };
  t.mock.method(globalThis, 'fetch', async () => ({ json: async () => [target] }));

  let composerGitBar = false;
  let isSsh = false;
  let receive;
  let reqId = 0;
  const replies = new Map();
  const host = startNativeIntegration({
    dataDir: dir,
    portFile,
    wsl: false,
    settings: { get: () => ({ enabled: true, composerGitBar }) },
    parseSessionData: () => ({
      conversationId: 'conv-git-1',
      workspace: { name: 'project-alpha', path: repoDir },
      workspaceDetails: { primaryPath: repoDir, folders: [{ name: 'project-alpha', path: repoDir }] }
    }),
    onStatus() {},
    discover: async () => [],
    connect: async () => ({
      socket: { addEventListener() {}, close() {} },
      onEvent(fn) { receive = fn; },
      async send(method, params = {}) {
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'f1' } } };
        if (method === 'Runtime.enable') {
          await receive({ method: 'Runtime.executionContextCreated', params: { context: { id: 1, origin, auxData: { isDefault: true, frameId: 'f1' } } } });
        }
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 's1' };
        if (method === 'Runtime.evaluate' && params.expression.includes('const isHub=')) {
          return { result: { value: { isHub: true, remoteSsh: isSsh } } };
        }
        if (method === 'Runtime.evaluate' && params.expression.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
          vm.runInNewContext(params.expression, {
            __agyPowertoolsReceive: (id, value) => replies.set(id, JSON.parse(JSON.stringify(value)))
          });
        }
        return { result: { value: false } };
      }
    })
  });
  t.after(async () => {
    clearGitContextCache();
    await host();
    rmSync(dir, { recursive: true, force: true });
  });
  await host.ready;
  const rpc = async (method, payload = {}) => {
    const id = ++reqId;
    await receive({ method: 'Runtime.bindingCalled', params: { name: '__agyPowertoolsHost', executionContextId: 1, payload: JSON.stringify({ id, method, ...payload }) } });
    return replies.get(id);
  };

  // Disabled -> returns disabled response cleanly without touching git files
  const disabledRes = await rpc('git.context', { conversationId: 'conv-git-1', workspacePath: repoDir });
  assert.equal(disabledRes.enabled, false);
  assert.equal(disabledRes.git, null);

  // Enabled -> resolves branch asynchronously
  composerGitBar = true;
  const enabledRes = await rpc('git.context', { conversationId: 'conv-git-1', workspacePath: repoDir });
  assert.equal(enabledRes.enabled, true);
  assert.equal(enabledRes.git?.branch, 'beta');
  assert.equal(enabledRes.git?.repoName, 'project-alpha');
  assert.ok(enabledRes.gitSig.length > 0);
});

test('ComposerGitPill mounts cleanly above composer, deduplicates when native new-chat header is visible, skips inline-edit/side-question, and disposes cleanly', async () => {
  const nativeUiSrc = readFileSync(new URL('../lib/native-ui.js', import.meta.url), 'utf8');

  function makeNode(tag, attrs = {}) {
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      dataset: {},
      style: {},
      className: attrs.className || '',
      textContent: attrs.textContent || '',
      isConnected: true,
      parentElement: null,
      childNodes: [],
      previousElementSibling: null,
      nextSibling: null,
      _attrs: { ...attrs },
      _matches: new Set(attrs.matches || []),
      _queries: attrs.queries || {},
      get firstChild() { return this.childNodes[0] || null; },
      classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
      setAttribute(k, v) { this._attrs[k] = v; },
      getAttribute(k) { return this._attrs[k] ?? null; },
      matches(sel) {
        for (const m of this._matches) if (sel.includes(m)) return true;
        return false;
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const res = [];
        for (const [k, list] of Object.entries(this._queries)) {
          if (sel.includes(k)) res.push(...list);
        }
        return res;
      },
      append(child) {
        child.parentElement = this;
        child.isConnected = true;
        this.childNodes.push(child);
      },
      insertBefore(child, before) {
        child.parentElement = this;
        child.isConnected = true;
        const idx = before ? this.childNodes.indexOf(before) : -1;
        if (idx >= 0) this.childNodes.splice(idx, 0, child);
        else this.childNodes.push(child);
      },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const i = this.parentElement.childNodes.indexOf(this);
          if (i >= 0) this.parentElement.childNodes.splice(i, 1);
        }
      },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => attrs.rect || { width: 200, height: 28, left: 40, top: 40 }
    };
    return el;
  }

  function setupUi({ composerGitBar = true, nativeHeaderVisible = false, inInlineEdit = false, inSideQuestion = false } = {}) {
    const gitCalls = [];
    const intervals = [];
    const mountedRoots = new Map();
    const attrs = new Set();

    const pane = makeNode('section', { matches: ['conversation-view', 'section'] });
    if (nativeHeaderVisible) {
      const nativeHeader = makeNode('div', { matches: ['new-chat-header'], rect: { width: 320, height: 28 } });
      pane._queries['new-chat-header'] = [nativeHeader];
    }
    const wrapper = makeNode('div', {
      matches: [
        ...(inInlineEdit ? ['agy-inline-edit-host'] : []),
        ...(inSideQuestion ? ['side-question-tab-conversation'] : [])
      ]
    });
    pane.append(wrapper);

    const card = makeNode('div', { className: 'surface-composer-card', matches: ['surface-composer-card'] });
    wrapper.append(card);

    const footer = makeNode('div', { matches: ['flex'] });
    const anchor = makeNode('div');
    const modelTrigger = makeNode('button', { textContent: 'Gemini 4 Neon', matches: ['model-selector-trigger'] });
    footer.append(anchor);
    anchor.append(modelTrigger);
    card.append(footer);
    card._queries['model-selector-trigger'] = [modelTrigger];

    const head = makeNode('head');
    const body = makeNode('body');
    const doc = {
      readyState: 'complete',
      head,
      body,
      visibilityState: 'visible',
      documentElement: {
        style: { setProperty() {}, removeProperty() {} },
        toggleAttribute(k, v) { if (v === undefined ? !attrs.has(k) : v) attrs.add(k); else attrs.delete(k); },
        removeAttribute(k) { attrs.delete(k); },
        hasAttribute(k) { return attrs.has(k); }
      },
      createElement: tag => makeNode(tag),
      addEventListener() {},
      removeEventListener() {},
      querySelector: sel => (sel.includes('model-selector-trigger') ? modelTrigger : null),
      querySelectorAll: sel => (sel.includes('model-selector-trigger') ? [modelTrigger] : [])
    };

    const expand = node => {
      if (node == null || typeof node === 'boolean') return null;
      if (Array.isArray(node)) return node.map(expand);
      if (typeof node !== 'object') return node;
      if (typeof node.type === 'function') return expand(node.type({ ...node.props, children: node.children }));
      return { ...node, children: (node.children || []).map(expand) };
    };
    const textOf = n => {
      if (n == null || typeof n === 'boolean') return '';
      if (typeof n === 'string' || typeof n === 'number') return String(n);
      if (Array.isArray(n)) return n.map(textOf).join('');
      return (n.children || []).map(textOf).join('');
    };

    const React = {
      createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
      Fragment: 'fragment',
      useState: init => [typeof init === 'function' ? init() : init, () => {}],
      useEffect() {},
      useRef: v => ({ current: v }),
      useMemo: fn => fn(),
      useSyncExternalStore: (_, snap) => snap()
    };

    const gitPayload = {
      enabled: true,
      workspace: {
        name: 'agy-powertools',
        path: 'D:/work/wt-wave3',
        git: {
          available: true,
          missing: false,
          isWorktree: true,
          worktreeName: 'wt-wave3',
          repoName: 'agy-powertools',
          folderName: 'wt-wave3',
          branch: 'beta',
          detached: false,
          headSha: '',
          operation: '',
          path: 'D:/work/wt-wave3'
        }
      },
      git: {
        available: true,
        missing: false,
        isWorktree: true,
        worktreeName: 'wt-wave3',
        repoName: 'agy-powertools',
        folderName: 'wt-wave3',
        branch: 'beta',
        detached: false,
        headSha: '',
        operation: '',
        path: 'D:/work/wt-wave3'
      },
      gitSig: '1:0:1:wt-wave3:agy-powertools:wt-wave3:beta::0:::D:/work/wt-wave3'
    };

    const context = vm.createContext({
      document: doc,
      window: { addEventListener() {}, removeEventListener() {} },
      location: { pathname: '/c/conv-git-ui' },
      AbortController,
      React,
      ReactDOM: {
        createRoot(mount) {
          const entry = { mount, rendered: null, unmounted: false };
          mountedRoots.set(mount, entry);
          return {
            render(vnode) {
              entry.rendered = mount.dataset?.agyPowertoolsRoot === 'composer-git' ? expand(vnode) : vnode;
            },
            unmount() { entry.unmounted = true; }
          };
        }
      },
      HC: props => ({ type: 'popover', props, children: props.children }),
      IC: props => ({ type: 'popover-trigger', props, children: props.children }),
      JC: props => ({ type: 'popover-content', props, children: props.children }),
      getComputedStyle: () => ({ display: 'flex', flexDirection: 'column', visibility: 'visible', opacity: '1' }),
      __agyNativeAdapter: { wrap: el => el, installPage: () => true },
      __agyAccounts: { resolveCurrentAccount: () => null },
      __agyInitialSettings: { enabled: true, language: 'zh-CN', composerGitBar },
      __agyPowertoolsHost(raw) {
        const req = JSON.parse(raw);
        if (req.method === 'git.context') gitCalls.push(req);
        const reply = req.method === 'git.context'
          ? gitPayload
          : req.method === 'settings.get'
            ? { enabled: true, language: 'zh-CN', composerGitBar }
            : req.method === 'state'
              ? { conversationId: 'conv-git-ui', workspace: { name: 'agy-powertools', path: 'D:/work/wt-wave3' } }
              : {};
        queueMicrotask(() => context.__agyPowertoolsReceive(req.id, reply));
      },
      MutationObserver: class { observe() {} disconnect() {} },
      setInterval: (fn, ms) => { intervals.push(ms); return intervals.length; },
      clearInterval() {},
      setTimeout: () => 1,
      clearTimeout() {}
    });

    vm.runInContext(nativeUiSrc, context);
    return { context, gitCalls, intervals, mountedRoots, wrapper, card, head, textOf };
  }

  // Case 1: Disabled (default) -> zero git.context calls and zero composer-git mount
  const off = setupUi({ composerGitBar: false });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal(off.gitCalls.length, 0);
  assert.equal([...off.mountedRoots.values()].some(e => e.mount.dataset?.agyPowertoolsRoot === 'composer-git'), false);
  off.context.__agyPowertools.dispose();

  // Case 2: Enabled -> mounts subtle pill above composer card, renders repo/branch/worktree tag without forbidden dots, disposes cleanly
  const on = setupUi({ composerGitBar: true });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.ok(on.gitCalls.length >= 1, 'Should request git.context asynchronously when enabled');
  const gitRoot = [...on.mountedRoots.values()].find(e => e.mount.dataset?.agyPowertoolsRoot === 'composer-git');
  assert.ok(gitRoot, 'ComposerGitPill root should mount above composer card');
  assert.equal(gitRoot.mount.parentElement, on.wrapper, 'Should mount cleanly as sibling before composer card in column container');
  const pillText = on.textOf(gitRoot.rendered);
  assert.match(pillText, /本机/);
  assert.match(pillText, /beta/);
  assert.match(pillText, /工作树/);
  assert.equal(pillText.includes('复制分支'), false, 'Confusing copy-branch hover button must be removed');
  assert.equal(FORBIDDEN_DOTS.test(pillText), false);
  const injectedCss = on.head.childNodes.map(n => n.textContent || '').join('\n');
  assert.match(injectedCss, /\.agy-composer-git-root\{[^}]*overflow:hidden/);
  assert.match(injectedCss, /\.agy-composer-git-pill\{[^}]*display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;width:100%;box-sizing:border-box/);
  assert.match(injectedCss, /\.agy-composer-git-env\{[^}]*flex:0 0 auto/);
  assert.match(injectedCss, /\.agy-composer-git-ws\{[^}]*flex:0 1 auto;overflow:hidden/);
  assert.doesNotMatch(injectedCss, /\.agy-composer-git-ws\{[^}]*max-width:220px/);
  assert.match(injectedCss, /\.agy-composer-git-trigger\{[^}]*max-width:100%;flex:0 1 auto;overflow:hidden/);
  assert.doesNotMatch(injectedCss, /\.agy-composer-git-trigger\{[^}]*max-width:240px/);
  assert.match(injectedCss, /\.agy-composer-git-name,\.agy-composer-git-branch\{min-width:0;/);
  // Dispose removes git pill cleanly
  on.context.__agyPowertools.dispose();
  assert.equal(gitRoot.unmounted, true);
  assert.equal(gitRoot.mount.isConnected, false);

  // Case 3: Native new-chat header visible -> deduplicates (no pill mounted)
  const dedup = setupUi({ composerGitBar: true, nativeHeaderVisible: true });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal([...dedup.mountedRoots.values()].some(e => e.mount.dataset?.agyPowertoolsRoot === 'composer-git'), false);
  dedup.context.__agyPowertools.dispose();

  // Case 4: Inline-edit slot & side-question -> never mounts composer git pill
  const inline = setupUi({ composerGitBar: true, inInlineEdit: true });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal([...inline.mountedRoots.values()].some(e => e.mount.dataset?.agyPowertoolsRoot === 'composer-git'), false);
  inline.context.__agyPowertools.dispose();

  const side = setupUi({ composerGitBar: true, inSideQuestion: true });
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.equal([...side.mountedRoots.values()].some(e => e.mount.dataset?.agyPowertoolsRoot === 'composer-git'), false);
  side.context.__agyPowertools.dispose();
});

test('listWorkspaceBranches and switchWorkspaceBranch list worktree occupancy, switch safely, and reject dirty conflicts and unsafe names', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-w3-git-switch-'));
  t.after(() => {
    clearGitContextCache();
    rmSync(root, { recursive: true, force: true });
  });

  // Strict branch name validation prevents option injection & invalid refs
  assert.equal(isSafeBranchName('beta'), true);
  assert.equal(isSafeBranchName('feat/multi-account'), true);
  assert.equal(isSafeBranchName('-f'), false);
  assert.equal(isSafeBranchName('--force'), false);
  assert.equal(isSafeBranchName('a..b'), false);
  assert.equal(isSafeBranchName('bad space'), false);
  assert.equal(isSafeBranchName(''), false);

  const repoDir = join(root, 'repo');
  const wtDir = join(root, 'wt-occupied');
  mkdirSync(repoDir, { recursive: true });
  const runGit = (cwd, args) => execFileSync('git', args, { cwd, windowsHide: true, encoding: 'utf8' });
  runGit(repoDir, ['init', '-b', 'main']);
  runGit(repoDir, ['config', 'core.autocrlf', 'false']);
  runGit(repoDir, ['config', 'user.email', 'test@example.com']);
  runGit(repoDir, ['config', 'user.name', 'Test User']);
  writeFileSync(join(repoDir, 'file.txt'), 'main-v1\n');
  runGit(repoDir, ['add', '.']);
  runGit(repoDir, ['commit', '-m', 'init']);

  // Create beta branch with different file content + another branch checked out in a linked worktree
  runGit(repoDir, ['checkout', '-b', 'beta']);
  writeFileSync(join(repoDir, 'file.txt'), 'beta-v1\n');
  runGit(repoDir, ['add', '.']);
  runGit(repoDir, ['commit', '-m', 'beta commit']);
  runGit(repoDir, ['worktree', 'add', '-b', 't3/wt-branch', wtDir, 'main']);

  const listed = await listWorkspaceBranches(repoDir);
  assert.equal(listed.ok, true);
  assert.equal(listed.currentBranch, 'beta');
  assert.deepEqual(listed.branches.map(b => b.name), ['beta', 'main', 't3/wt-branch']);
  assert.equal(listed.branches[0].current, true);
  assert.equal(listed.branches[0].checkedOutPath, '');
  assert.equal(listed.branches[1].current, false);
  assert.equal(listed.branches[1].checkedOutPath, '');
  assert.ok(listed.branches[2].checkedOutPath.endsWith('wt-occupied'), 'Occupied worktree branch must report checkout path and sort below available branches');

  // Attempting to switch to a branch checked out in another worktree is rejected cleanly
  const occupiedRes = await switchWorkspaceBranch(repoDir, 't3/wt-branch');
  assert.equal(occupiedRes.ok, false);
  assert.equal(occupiedRes.code, 'CHECKED_OUT_IN_WORKTREE');

  // Dirty conflicting change is aborted safely without losing user edits
  writeFileSync(join(repoDir, 'file.txt'), 'dirty-uncommitted-edit\n');
  const conflictRes = await switchWorkspaceBranch(repoDir, 'main');
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.code, 'CHECKOUT_CONFLICT');
  assert.equal(readFileSync(join(repoDir, 'file.txt'), 'utf8').trim(), 'dirty-uncommitted-edit');

  // Restoring clean file allows safe switch to main and back to beta
  writeFileSync(join(repoDir, 'file.txt'), 'beta-v1\n');
  const switched = await switchWorkspaceBranch(repoDir, 'main');
  assert.equal(switched.ok, true);
  assert.equal(switched.unchanged, false);
  assert.equal(switched.branch, 'main');
  assert.equal(switched.git?.branch, 'main');
  assert.equal(readFileSync(join(repoDir, 'file.txt'), 'utf8').trim(), 'main-v1');

  // Switching to current branch is a clean no-op
  const noop = await switchWorkspaceBranch(repoDir, 'main');
  assert.equal(noop.ok, true);
  assert.equal(noop.unchanged, true);

  // Active git operation (e.g. rebase) blocks branch switching safely
  mkdirSync(join(repoDir, '.git', 'rebase-merge'), { recursive: true });
  const opBlocked = await switchWorkspaceBranch(repoDir, 'beta');
  assert.equal(opBlocked.ok, false);
  assert.equal(opBlocked.code, 'OPERATION_IN_PROGRESS');
});

test('branches that share a name with a tag are listed and switched by their branch name', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-w3-git-tag-'));
  t.after(() => {
    clearGitContextCache();
    rmSync(root, { recursive: true, force: true });
  });
  const repoDir = join(root, 'repo');
  mkdirSync(repoDir, { recursive: true });
  const runGit = args => execFileSync('git', args, { cwd: repoDir, windowsHide: true, encoding: 'utf8', stdio: 'pipe' });
  runGit(['init', '-b', 'main']);
  runGit(['config', 'user.email', 'test@example.com']);
  runGit(['config', 'user.name', 'Test User']);
  runGit(['commit', '--allow-empty', '-m', 'init']);
  for (const name of ['v1.0', 'v2.0']) {
    runGit(['branch', name]);
    runGit(['tag', name]);
  }
  runGit(['worktree', 'add', join(root, 'wt-v2'), 'refs/heads/v2.0']);
  runGit(['-C', join(root, 'wt-v2'), 'symbolic-ref', 'HEAD', 'refs/heads/v2.0']);

  const listed = await listWorkspaceBranches(repoDir);
  assert.deepEqual(listed.branches.map(b => b.name), ['main', 'v1.0', 'v2.0']);
  assert.ok(listed.branches[2].checkedOutPath.endsWith('wt-v2'), 'a branch open in another worktree stays marked as occupied');

  const switched = await switchWorkspaceBranch(repoDir, 'v1.0');
  assert.equal(switched.ok, true, switched.error);
  assert.equal(switched.branch, 'v1.0');
  assert.equal(runGit(['symbolic-ref', 'HEAD']).trim(), 'refs/heads/v1.0');
});

test('Wave 3 runtime modules lib/git-context.mjs and lib/locales/wave3.mjs are packaged and validated as required', () => {
  const pkgRoot = fileURLToPath(new URL('..', import.meta.url));
  const bundle = collectPackage(pkgRoot);
  assert.equal(bundle.files.some(f => f.path.replace(/\\/g, '/') === 'lib/git-context.mjs'), true);
  assert.equal(bundle.files.some(f => f.path.replace(/\\/g, '/') === 'lib/locales/wave3.mjs'), true);
  validatePackage(bundle, bundle.version);
});
