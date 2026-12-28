import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEFAULT_SETTINGS } from '../lib/settings.mjs';

function picker(loadLocalFonts, fontError = '', language = 'zh-CN', initialOptions = {}, componentName = 'CustomFontSetting', extraEnv = {}) {
  let states = [], index = 0, options = { ...DEFAULT_SETTINGS, language, ...initialOptions };
  let effectIndex = 0, effectDeps = [];
  const calls = [];
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }), Fragment: 'fragment',
    useState(initial) { const n = index++; if (!(n in states)) states[n] = initial; return [states[n], value => { states[n] = value; }]; },
    useEffect(fn, deps) {
      const n = effectIndex++;
      if (!extraEnv.runEffects) return;
      const prev = effectDeps[n];
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((v, i) => !Object.is(v, prev[i]));
      if (changed) { effectDeps[n] = deps ? [...deps] : null; fn(); }
    },
    useSyncExternalStore: (_, snapshot) => snapshot()
  };
  const context = vm.createContext({ React, window: {}, setTimeout, clearTimeout,
    document: { createElement: () => ({ dataset: {} }), head: { append() {} } },
    HC: 'popover', IC: 'trigger', JC: 'content', kT: 'select', lT: 'select-trigger', mT: 'select-menu', nT: 'select-item',
    Uy: 'button', UP: 'row', TP: 'card', VP: 'section', XP: 'switch', dq: 'icon'
  });
  vm.runInContext(readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8'), context);
  const panels = context.__agyPanels({
    options: () => options, t: value => value, settingsError: () => '', customFontError: () => fontError, loadLocalFonts,
    fontInfo: name => name === 'Test Family' ? { cn: '测试字体', tw: '測試字體', weights: [400, 600, 700] }
      : name === 'Single Weight' ? { cn: '单字重字体', weights: [400] } : {},
    state: () => null,
    async change(patch) { calls.push(JSON.parse(JSON.stringify(patch))); options = { ...options, ...patch }; },
    ...extraEnv
  });
  function all(node, predicate) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(value => all(value, predicate));
    const extras = [node.props?.rightElement, node.props?.extraContent].filter(Boolean);
    return [...predicate(node) ? [node] : [], ...all(node.children, predicate), ...all(extras, predicate)];
  }
  const expand = node => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') return expand(node.type({ ...(node.props || {}), children: node.children }));
    return {
      ...node,
      props: {
        ...(node.props || {}),
        ...(node.props?.rightElement ? { rightElement: expand(node.props.rightElement) } : {}),
        ...(node.props?.extraContent ? { extraContent: expand(node.props.extraContent) } : {})
      },
      children: Array.isArray(node.children) ? node.children.map(expand) : node.children
    };
  };
  const component = all(panels.Settings(), node => node.type?.name === 'CustomFontSetting')[0].type;
  states = [];
  const render = () => { index = 0; effectIndex = 0; return expand(component()); };
  const byId = (tree, id) => all(tree, node => node.props?.['data-testid'] === id);
  const open = tree => all(tree, node => node.type === 'popover')[0].props.onOpenChange(true);
  const close = tree => all(tree, node => node.type === 'popover')[0].props.onOpenChange(false);
  return { render, all, byId, open, close, calls };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const settle = (ms = 170) => new Promise(resolve => setTimeout(resolve, ms));

test('已安装字体搜索和选择，选择后立即保存', async () => {
  let queries = 0;
  const ui = picker(async () => { queries++; return ['Arial', 'Maple Mono NF CN', 'Menlo']; });
  ui.open(ui.render());
  await tick();
  let tree = ui.render();
  assert.equal(ui.byId(tree, 'agy-font-picker-option').length, 3);
  ui.byId(tree, 'agy-font-picker-search')[0].props.onChange({ target: { value: 'mApLe' } });
  tree = ui.render();
  const matches = ui.byId(tree, 'agy-font-picker-option');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].props['data-font-family'], 'Maple Mono NF CN');
  matches[0].props.onClick();
  tree = ui.render();
  assert.equal(ui.byId(tree, 'agy-custom-font-input').length, 0);
  await tick();
  assert.deepEqual(ui.calls, [{ customFont: 'Maple Mono NF CN', customFontWeight: 0 }]);
  ui.open(ui.render());
  await tick();
  assert.equal(queries, 1);
});

test('读取失败、权限拒绝及 API 不可用均明确显示错误，允许主动重试', async () => {
  for (const query of [async () => { throw new Error('此客户端不支持读取已安装字体列表'); }, async () => { throw new Error('用户拒绝字体读取权限'); }, async () => { throw '字体枚举异常'; }]) {
    const ui = picker(query);
    ui.open(ui.render());
    await tick();
    const tree = ui.render();
    assert.equal(ui.byId(tree, 'agy-font-picker-error').length, 1);
    assert.match(ui.byId(tree, 'agy-font-picker-error')[0].children[0], /读取字体失败/);
    assert.equal(ui.byId(tree, 'agy-font-picker-option').length, 0);
  }
  let allowed = false;
  const ui = picker(async () => { if (!allowed) throw new Error('权限被拒绝'); return ['Menlo']; });
  ui.open(ui.render());
  await tick();
  allowed = true;
  ui.byId(ui.render(), 'agy-font-picker-refresh')[0].props.onClick();
  await tick();
  const tree = ui.render();
  assert.equal(ui.byId(tree, 'agy-font-picker-error').length, 0);
  assert.equal(ui.byId(tree, 'agy-font-picker-option').length, 1);
});

test('单排原生控件：仅显示已安装字重且无“已安装”后缀，单字重或默认字体时字重选择器灰显禁用', async () => {
  // 1. Default (no customFont): weight selector is disabled & grayed out
  const uiDefault = picker(async () => ['Test Family', 'Single Weight']);
  let tree = uiDefault.render();
  assert.equal(tree.type, 'row');
  assert.equal(uiDefault.all(tree, n => n.type === 'select' && !n.props?.['data-testid']).length, 0);
  const disabledWeight = uiDefault.byId(tree, 'agy-custom-font-weight')[0];
  assert.equal(disabledWeight.props.disabled, true);

  // 2. Single-weight font: weight selector stays disabled
  const uiSingle = picker(async () => ['Single Weight'], '', 'zh-CN', { customFont: 'Single Weight' });
  tree = uiSingle.render();
  assert.equal(uiSingle.byId(tree, 'agy-custom-font-weight')[0].props.disabled, true);

  // 3. Multi-weight font: native Select shows only Default + available weights (no "已安装" text)
  const uiMulti = picker(async () => ['Test Family'], '字体尚未安装', 'zh-CN', { customFont: 'Test Family' });
  tree = uiMulti.render();
  assert.equal(uiMulti.byId(tree, 'agy-custom-font-error')[0].children[0], '字体尚未安装');
  assert.equal(uiMulti.byId(tree, 'agy-custom-font-save').length, 0);
  assert.equal(uiMulti.byId(tree, 'agy-custom-font-weight')[0].props.disabled, undefined);
  const weightItems = uiMulti.all(tree, n => n.type === 'select-item');
  assert.deepEqual(weightItems.map(n => n.children[0]), ['默认字重', '常规 (400)', '半粗 (600)', '粗体 (700)']);
  assert.equal(weightItems.some(n => String(n.children[0]).includes('已安装')), false);
  await uiMulti.byId(tree, 'agy-custom-font-weight-600')[0].props.onClick();
  uiMulti.open(uiMulti.render());
  await tick();
  await uiMulti.byId(uiMulti.render(), 'agy-custom-font-reset')[0].props.onClick();
  assert.deepEqual(uiMulti.calls, [{ customFontWeight: 600 }, { customFont: '', customFontWeight: 0 }]);

  // 4. Picker isolates translations and observers
  const ui = picker(async () => ['System', 'Terminal']);
  ui.open(ui.render());
  await tick();
  tree = ui.render();
  assert.equal(ui.all(ui.byId(tree, 'agy-font-picker')[0], node => node.props['data-agy-powertools-root'] === 'font-picker').length, 1);
  assert.deepEqual(ui.byId(tree, 'agy-font-picker-option').map(node => node.children[0].children[0]), ['System', 'Terminal']);
  assert.ok(ui.byId(tree, 'agy-font-picker-option').every(node => node.children[0].type === 'span' && node.children[0].props.translate === 'no'));
});

test('字体列表支持上下循环与 Home、End 导航', async () => {
  const ui = picker(async () => ['Arial', 'Inter', 'Menlo']);
  ui.open(ui.render());
  await tick();
  const tree = ui.render(), options = ui.byId(tree, 'agy-font-picker-option');
  let focused = -1;
  const nodes = options.map((_, i) => ({ focus: () => { focused = i; } }));
  nodes.forEach(node => { node.parentElement = { querySelectorAll: () => nodes }; });
  for (const [index, key, expected] of [[0, 'ArrowUp', 2], [2, 'ArrowDown', 0], [1, 'Home', 0], [0, 'End', 2]]) {
    options[index].props.onKeyDown({ key, preventDefault() {}, currentTarget: nodes[index] });
    assert.equal(focused, expected);
  }
});

test('searches both scripts in all UI languages and saves the CSS family', async () => {
  for (const [lang,expected] of [['zh-CN','测试字体'],['zh-TW','測試字體'],['en','Test Family']]) {
    const ui = picker(async()=>['Test Family','Other'],'',lang);
    ui.open(ui.render());
    await tick();
    for (const query of ['测试','測試','tEst']) {
      ui.byId(ui.render(),'agy-font-picker-search')[0].props.onChange({target:{value:query}});
      const matches = ui.byId(ui.render(),'agy-font-picker-option');
      assert.equal(matches.length,1);
      assert.equal(matches[0].children[0].children[0],expected);
      assert.equal(matches[0].children[0].props.style.fontFamily,'"Test Family"');
    }
    ui.byId(ui.render(),'agy-font-picker-option')[0].props.onClick();
    await tick();
    assert.deepEqual(ui.calls,[{customFont:'Test Family',customFontWeight:0}]);
    assert.equal(ui.byId(ui.render(),'agy-font-picker-trigger')[0].children[0].children[0],expected);
  }
});

test('Issue #838: 大字体库按虚拟窗口渲染并仅按需本地化可见字体，关闭时暂停并清空选项', async () => {
  const manyFonts = Array.from({ length: 300 }, (_, i) => `Font ${String(i).padStart(3, '0')}`);
  const loadArgs = [], localizeCalls = [];
  let pauses = 0;
  const ui = picker(
    async opts => { loadArgs.push({ ...opts }); return manyFonts; },
    '', 'zh-CN', {}, 'CustomFontSetting',
    {
      runEffects: true,
      localizeFonts: (families, opts) => localizeCalls.push({ families: families ? [...families] : null, all: Boolean(opts?.all) }),
      pauseFontLocalization: () => { pauses++; }
    }
  );
  ui.open(ui.render());
  await tick();
  let tree = ui.render();
  assert.deepEqual(loadArgs, [{ reuse: true, localize: false }]);
  let options = ui.byId(tree, 'agy-font-picker-option');
  assert.ok(options.length > 0 && options.length <= 20, `expected bounded virtual window, got ${options.length}`);
  assert.equal(options[0].props['data-font-family'], 'Font 000');
  assert.equal(ui.byId(tree, 'agy-font-picker-spacer-top').length, 0);
  assert.equal(ui.byId(tree, 'agy-font-picker-spacer-bottom').length, 1);
  await settle();
  assert.equal(localizeCalls.at(-1).all, false);
  assert.equal(localizeCalls.at(-1).families.length, options.length);

  // 滚动后窗口下移且渲染节点数仍保持受控
  const listbox = ui.all(tree, n => n.props?.role === 'listbox')[0];
  listbox.props.onScroll({ currentTarget: { scrollTop: 3600 } });
  tree = ui.render();
  options = ui.byId(tree, 'agy-font-picker-option');
  assert.ok(options.length > 0 && options.length <= 20);
  assert.notEqual(options[0].props['data-font-family'], 'Font 000');
  assert.equal(ui.byId(tree, 'agy-font-picker-spacer-top').length, 1);
  assert.equal(ui.byId(tree, 'agy-font-picker-spacer-bottom').length, 1);

  // 输入 ASCII 搜索不触发全量扫描；输入中文搜索才触发后台全量补齐
  ui.byId(tree, 'agy-font-picker-search')[0].props.onChange({ target: { value: 'Font 250' } });
  tree = ui.render();
  assert.deepEqual(ui.byId(tree, 'agy-font-picker-option').map(n => n.props['data-font-family']), ['Font 250']);
  await settle();
  assert.equal(localizeCalls.at(-1).all, false);

  ui.byId(tree, 'agy-font-picker-search')[0].props.onChange({ target: { value: '微软' } });
  tree = ui.render();
  await settle(20);
  assert.equal(localizeCalls.at(-1).all, true);

  // 关闭弹窗立即停止本地化并卸载选项节点
  const pausesBeforeClose = pauses;
  ui.close(tree);
  tree = ui.render();
  assert.equal(ui.byId(tree, 'agy-font-picker-option').length, 0);
  assert.ok(pauses > pausesBeforeClose);
});

test('Issue #838: 大字体库中的方向键、Home 与 End 按完整列表移动焦点', async () => {
  for (const [componentName, prefix] of [['CustomFontSetting', 'agy-font-picker']]) {
    const names = Array.from({ length: 200 }, (_, i) => `Font ${String(i).padStart(3, '0')}`);
    const ui = picker(async () => names, '', 'en', {}, componentName, { runEffects: true });
    ui.open(ui.render());
    await tick();
    let focused = '', handlers = new Map();
    const listNode = { scrollTop: 0, querySelectorAll: () => [...handlers.values()].map(item => item.node) };
    const paint = () => {
      const tree = ui.render();
      handlers = new Map(ui.byId(tree, `${prefix}-option`).map(option => {
        const name = option.props['data-font-family'];
        return [name, { option, node: { dataset: { fontFamily: name }, parentElement: listNode, focus: () => { focused = name; } } }];
      }));
      ui.all(tree, node => node.props?.role === 'listbox')[0].props.ref(listNode);
    };
    const press = (name, key) => {
      const { option, node } = handlers.get(name);
      focused = '';
      option.props.onKeyDown({ key, preventDefault() {}, currentTarget: node });
    };
    paint();
    const lastRendered = [...handlers.keys()].at(-1), below = names[names.indexOf(lastRendered) + 1];
    for (const [from, key, expected] of [
      ['Font 000', 'ArrowDown', 'Font 001'], [lastRendered, 'ArrowDown', below],
      [below, 'Home', 'Font 000'], ['Font 000', 'End', 'Font 199'],
      ['Font 199', 'ArrowDown', 'Font 000'], ['Font 000', 'ArrowUp', 'Font 199']
    ]) {
      press(from, key);
      if (!focused) {
        const listQuery = listNode.querySelectorAll;
        // React focuses after commit: hand the effect the rows that this render produces.
        listNode.querySelectorAll = () => names.map(name => ({ dataset: { fontFamily: name }, focus: () => { focused = name; } }));
        paint();
        listNode.querySelectorAll = listQuery;
      }
      assert.equal(focused, expected, `${componentName} ${from} ${key}`);
      assert.ok(handlers.has(expected), `${expected} must be rendered after ${key}`);
      paint();
    }
  }
});

test('Issue #838: 拖动滚动条时不加载经过的字体，停下后才逐个显示字体样式', async () => {
  const names = Array.from({ length: 264 }, (_, i) => `Font ${String(i).padStart(3, '0')}`);
  const localized = [];
  const ui = picker(async () => names, '', 'zh-CN', {}, 'CustomFontSetting', { runEffects: true, localizeFonts: families => localized.push(...families) });
  ui.open(ui.render());
  await tick();
  const styled = tree => ui.byId(tree, 'agy-font-picker-option').filter(node => node.children[0].props.style.fontFamily).map(node => node.props['data-font-family']);
  const seen = new Set();
  let tree = ui.render();
  for (let top = 0; top <= 264 * 36; top += 400) {
    ui.all(tree, node => node.props?.role === 'listbox')[0].props.onScroll({ currentTarget: { scrollTop: top } });
    tree = ui.render();
    styled(tree).forEach(name => seen.add(name));
    await tick();
  }
  assert.equal(seen.size, 0);
  await settle(260);
  tree = ui.render();
  const shown = styled(tree);
  assert.ok(shown.length > 0 && shown.length < ui.byId(tree, 'agy-font-picker-option').length);
  await settle(600);
  tree = ui.render();
  assert.equal(styled(tree).length, ui.byId(tree, 'agy-font-picker-option').length);
  assert.ok(ui.byId(tree, 'agy-font-picker-option').some(node => node.props['data-font-family'] === 'Font 263'));
});
