import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync,writeFileSync,mkdtempSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import vm from'node:vm';
import{toZhTw}from'../lib/zh-tw.mjs';
import{renderAuxPaneHtml}from'../lib/sidecar-ui.mjs';
import{formatRelativeTime,formatResetCountdown}from'../lib/account-helpers.mjs';
import{createSettingsStore}from'../lib/settings.mjs';
import{loadCustomI18n}from'../lib/native-host.mjs';
test('Issue #784: Message from parent agent and From parent agent have accurate static translations across all 13 languages', () => {
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw, MutationObserver: class { observe() {} disconnect() {} } });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const t = context.__agyI18n.t;
  assert.equal(t('Message from parent agent', 'zh-CN'), '来自父智能体的消息');
  assert.equal(t('Message from parent agent', 'zh-TW'), '來自父智能體的訊息');
  assert.equal(t('From parent agent', 'zh-CN'), '来自父智能体');
  assert.equal(t('From parent agent', 'zh-TW'), '來自父智能體');
  for (const language of SUPPORTED_LANGUAGES) {
    if (language === 'zh-CN' || language === 'zh-TW' || language === 'en') continue;
    const pack = getLocalePack(language);
    assert.ok(pack?.entries?.['Message from parent agent'], `missing Message from parent agent in ${language}`);
    assert.ok(pack?.entries?.['From parent agent'], `missing From parent agent in ${language}`);
    assert.doesNotMatch(pack.entries['Message from parent agent'], /[\u00b7\u2022\u2027\u30fb]/u, language);
    assert.doesNotMatch(pack.entries['From parent agent'], /[\u00b7\u2022\u2027\u30fb]/u, language);
  }
});

test('the remote statistics hint is translated in every supported language', () => {
  const zh = '部分统计无法显示。请在远端服务器上安装 Node.js 22.13 或更高版本。';
  const tw = '部分統計資料無法顯示。請在遠端伺服器上安裝 Node.js 22.13 或更新版本。';
  const en = 'Some statistics are unavailable. Install Node.js 22.13 or later on the remote server.';
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw, MutationObserver: class { observe() {} disconnect() {} } });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = context.__agyLocalePack = getLocalePack(language);
    const expected = ({ 'zh-CN': zh, 'zh-TW': tw, en })[language] ?? pack?.uiEntries[en];
    assert.ok(expected, language);
    assert.equal(context.__agyI18n.uiText(zh, en, language), expected, language);
    assert.doesNotMatch(expected, /[\u00b7\u2022\u2027\u30fb]/u, language);
  }
});

test('native settings translations preserve product names and English input terminology',()=>{
 const document={nodeType:9,createTreeWalker:()=>({nextNode:()=>null}),querySelectorAll:()=>[]};
 const context=vm.createContext({document,NodeFilter:{SHOW_TEXT:4},MutationObserver:class{observe(){} disconnect(){}}});
 vm.runInContext(readFileSync('lib/native-i18n.js','utf8'),context);const t=context.__agyI18n.t;
 assert.equal(t('Interface Layout','zh-CN'),'界面布局');assert.equal(t('Queued Messages','zh-CN'),'后续消息');assert.equal(t('输入','en'),'Input');
 assert.equal(t('Google AI Ultra','zh-CN'),'Google AI Ultra');assert.equal(t('Google Sans','zh-CN'),'Google Sans');assert.equal(t('Ctrl','zh-CN'),'Ctrl');
 assert.equal(t('Your Plan: Google AI Ultra','zh-CN'),'当前套餐：Google AI Ultra');
 assert.equal(t('You have used some of your weekly limit, it will fully refresh in 3 days, 11 hours.','zh-CN'),'周额度将在 3 天 11 小时后重置。');
 assert.equal(t('Quote','zh-CN'),'引用');assert.equal(t('Ask /btw','zh-CN'),'顺便问 /btw');
 assert.equal(t('Local Permissions','zh-CN'),'本地权限');assert.equal(t('Every command requires approval.','zh-CN'),'每条命令均需批准。');
 assert.equal(t('Ask before sensitive operations.','zh-CN'),'执行敏感操作前询问。');assert.equal(t('Run all commands without restrictions.','zh-CN'),'无限制运行所有命令。');
 assert.equal(t('Background Tasks','zh-CN'),'后台任务');assert.equal(t('See all (6)','zh-CN'),'查看全部 (6)');
 assert.equal(t('See all','zh-CN'),'查看全部');assert.equal(t('Conversation Name','zh-CN'),'会话名称');assert.equal(t('Conversation ID','zh-CN'),'会话 ID');assert.equal(t('Project Name','zh-CN'),'项目名称');
 assert.equal(t('Split Right','zh-CN'),'向右拆分');assert.equal(t('Split Down','zh-CN'),'向下拆分');assert.equal(t('Replace with New','zh-CN'),'替换为新会话');
 assert.equal(t('Search or enter a URL','zh-CN'),'搜索或输入网址');assert.equal(t('Open File','zh-CN'),'打开文件');
 assert.equal(t('Side Question','zh-CN'),'侧边对话');assert.equal(t('New Side Question','zh-CN'),'新建侧边对话');
 assert.equal(t('Ask a side question without interrupting the main conversation','zh-CN'),'发起侧边对话，不打断主对话');
 assert.equal(t('12 files changed','zh-CN'),'12 个文件已更改');assert.equal(t('1 file changed','zh-CN'),'1 个文件已更改');
 assert.equal(t('5h limit','zh-CN'),'5 小时限额');assert.equal(t('55% left','zh-CN'),'剩余 55%');assert.equal(t('100% left','zh-CN'),'剩余 100%');
 assert.equal(t('Resets in 5d 1h','zh-CN'),'5 天 1 小时后重置');assert.equal(t('Resets in 3h 33m','zh-CN'),'3 小时 33 分钟后重置');
 assert.equal(t('Pull Requests','zh-CN'),'Pull Requests');assert.equal(t('14m ago','zh-CN'),'14m ago');
 assert.equal(t('Turbo','zh-CN'),'Turbo');assert.equal(t('当前会话','en'),'Current conversation');
});

test('WSL 环境提示随语言切换并保留发行版名称', () => {
  const title = 'Windows Subsystem for Linux';
  const description = 'Run the app against a Linux environment. Connecting relaunches the app into the selected WSL distro.';
  const makeNode = (text, excluded = false) => ({
    nodeType: 3, nodeValue: text, isConnected: true,
    parentElement: { closest: selector => excluded && selector.includes('[data-testid="user-input-step"]') }
  });
  const nodes = [makeNode(title), makeNode(description), makeNode('Ubuntu'), makeNode(description, true)];
  let observerCallback;
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  const context = vm.createContext({
    document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' },
    MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);

  const simplified = ['适用于 Linux 的 Windows 子系统', '在 Linux 环境中运行应用。连接后，应用将重新启动并进入所选的 WSL 发行版。'];
  assert.deepEqual(nodes.map(node => node.nodeValue), [...simplified, 'Ubuntu', description]);
  const inserted = makeNode(description);
  nodes.push(inserted);
  observerCallback([{ type: 'childList', target: { nodeType: 1, closest: () => null }, addedNodes: [inserted] }]);
  assert.equal(inserted.nodeValue, simplified[1]);

  context.__agyLocalization.apply('zh-TW', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), [...simplified.map(toZhTw), 'Ubuntu', description, toZhTw(simplified[1])]);
  context.__agyLocalization.apply('en', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), [title, description, 'Ubuntu', description, description]);
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    if (!pack) continue;
    context.__agyLocalePack = pack;
    context.__agyLocalization.apply(language, false);
    assert.deepEqual(nodes.map(node => node.nodeValue), [pack.entries[title], pack.entries[description], 'Ubuntu', description, pack.entries[description]]);
  }
  context.__agyLocalization.apply('zh-CN', false);
  context.__agyLocalization.dispose();
  assert.deepEqual(nodes.map(node => node.nodeValue), [title, description, 'Ubuntu', description, description]);
});

test('设置和自动化空状态中的文案随语言切换', () => {
  const entries = [
    ['Enter always submits. This adds a second shortcut.', '按 Enter 始终提交，此设置可添加第二个快捷键。'],
    ['Terminal: Add to Chat', '终端：添加到聊天'],
    ['Terminal: Select All', '终端：全选'],
    ["Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here.", '按计划运行提示词，例如每天早上汇总昨天的变更。运行记录会显示在这里。'],
    ['Settings for conversations outside of projects.', '未关联项目的会话设置。']
  ];
  const parent = { closest: () => null, matches: () => false };
  const nodes = entries.map(([text]) => ({ nodeType: 3, nodeValue: text, isConnected: true, parentElement: parent }));
  const heading = { closest: () => null, matches: selector => selector === '[data-testid="sidecar-list-empty"] > p:first-child' };
  const parts = ['No ', 'automations', ' yet'].map(text => ({ nodeType: 3, nodeValue: text, isConnected: true, parentElement: heading }));
  heading.childNodes = [parts[0], { nodeType: 8 }, parts[1], { nodeType: 8 }, parts[2]];
  const unrelated = ['No ', 'automations', ' yet'].map(text => ({ nodeType: 3, nodeValue: text, isConnected: true, parentElement: parent }));
  nodes.push(...parts, ...unrelated);
  let observerCallback;
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  const context = vm.createContext({
    document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' },
    MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  assert.deepEqual(nodes.slice(0, entries.length).map(node => node.nodeValue), entries.map(([, translation]) => translation));
  assert.equal(parts.map(node => node.nodeValue).join(''), '暂无自动化任务');
  assert.equal(context.__agyLocalization.originalText(heading), 'No automations yet');
  assert.equal(unrelated.map(node => node.nodeValue).join(''), 'No automations yet');
  const dynamicHeading = { closest: () => null, matches: selector => selector === '[data-testid="sidecar-list-empty"] > p:first-child' };
  const dynamicParts = ['No ', 'automations', ' yet'].map(text => ({ nodeType: 3, nodeValue: text, isConnected: true, parentElement: dynamicHeading }));
  dynamicHeading.childNodes = dynamicParts;
  nodes.push(...dynamicParts);
  observerCallback([{ type: 'childList', target: { nodeType: 1, closest: () => null }, addedNodes: dynamicParts }]);
  assert.equal(dynamicParts.map(node => node.nodeValue).join(''), '暂无自动化任务');
  context.__agyLocalization.apply('zh-TW', false);
  assert.equal(parts.map(node => node.nodeValue).join(''), '暫無自動化任務');
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    if (!pack) continue;
    context.__agyLocalePack = pack;
    context.__agyLocalization.apply(language, false);
    assert.equal(parts.map(node => node.nodeValue).join(''), pack.entries['No automations yet']);
    assert.equal(dynamicParts.map(node => node.nodeValue).join(''), pack.entries['No automations yet']);
  }
  context.__agyLocalization.apply('en', false);
  assert.deepEqual(parts.map(node => node.nodeValue), ['No ', 'automations', ' yet']);
  assert.deepEqual(dynamicParts.map(node => node.nodeValue), ['No ', 'automations', ' yet']);
  assert.deepEqual(nodes.slice(0, entries.length).map(node => node.nodeValue), entries.map(([source]) => source));
  context.__agyLocalization.apply('zh-CN', false);
  // If React reuses the split heading with a different entity, sibling parts restore cleanly
  dynamicParts[1].nodeValue = 'workflows';
  observerCallback([{ type: 'characterData', target: dynamicParts[1] }]);
  assert.deepEqual(dynamicParts.map(node => node.nodeValue), ['No ', 'workflows', ' yet']);
  context.__agyLocalization.dispose();
  assert.deepEqual(parts.map(node => node.nodeValue), ['No ', 'automations', ' yet']);
});

test('侧栏收起和模型切换提示随语言翻译', () => {
  const entries = [
    ['Show Less', '收起'],
    ['Applies to /btw and messages sent after this turn', '适用于 /btw 和本轮结束后发送的消息'],
    ['Applies to messages sent after this turn', '适用于本轮结束后发送的消息']
  ];
  const makeNode = (text, area = '') => ({
    nodeType: 3, nodeValue: text, isConnected: true,
    parentElement: { closest: selector => (area === 'protected' && selector.includes('[data-testid="user-input-step"]')) || (area === 'button' && selector.split(',').includes('button')) ? {} : null }
  });
  const nodes = entries.map(([source], i) => makeNode(source, i === 0 ? 'button' : ''));
  nodes.push(makeNode('Show Less', 'protected'), makeNode('Show Less'));
  let observerCallback;
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }, MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} } });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  assert.deepEqual(nodes.map(node => node.nodeValue), [...entries.map(([, translated]) => translated), 'Show Less', 'Show Less']);
  const tooltip = makeNode(entries[1][0]);
  nodes.push(tooltip);
  observerCallback([{ type: 'childList', target: { nodeType: 1, closest: () => null }, addedNodes: [tooltip] }]);
  assert.equal(tooltip.nodeValue, entries[1][1]);
  context.__agyLocalization.apply('zh-TW', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), [...entries.map(([, translated]) => toZhTw(translated)), 'Show Less', 'Show Less', toZhTw(entries[1][1])]);
  context.__agyLocalization.apply('en', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), [...entries.map(([source]) => source), 'Show Less', 'Show Less', entries[1][0]]);
  assert.equal(context.__agyI18n.t('收起', 'en'), 'See less');
});

test('终端快捷键行翻译但终端输出保持原样', () => {
  const makeNode = (text, testId) => ({
    nodeType: 3, nodeValue: text, isConnected: true,
    parentElement: { closest: selector => selector.includes('[data-testid*="terminal"]') && testId.includes('terminal') && !selector.includes(`:not([data-testid="${testId}"])`) ? {} : null }
  });
  const nodes = [
    makeNode('Terminal: Add to Chat', 'shortcut-row-terminal.sendSelectionToAgent'),
    makeNode('Terminal: Select All', 'shortcut-row-terminalSelectAll'),
    makeNode('Terminal: Add to Chat', 'terminal-output'),
    makeNode('Terminal: Select All', 'terminal-output')
  ];
  let observerCallback;
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }, MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} } });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  assert.deepEqual(nodes.map(node => node.nodeValue), ['终端：添加到聊天', '终端：全选', 'Terminal: Add to Chat', 'Terminal: Select All']);
  const inserted = makeNode('Terminal: Select All', 'shortcut-row-terminalSelectAll');
  nodes.push(inserted);
  observerCallback([{ type: 'childList', target: { nodeType: 1, closest: () => null }, addedNodes: [inserted] }]);
  assert.equal(inserted.nodeValue, '终端：全选');
  context.__agyLocalization.apply('zh-TW', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), ['終端：新增到聊天', '終端：全選', 'Terminal: Add to Chat', 'Terminal: Select All', '終端：全選']);
  context.__agyLocalization.apply('en', false);
  assert.deepEqual(nodes.map(node => node.nodeValue), ['Terminal: Add to Chat', 'Terminal: Select All', 'Terminal: Add to Chat', 'Terminal: Select All', 'Terminal: Select All']);
});

test('删除项目提示保留项目名称并翻译动态会话数量', () => {
  const nodes = [];
  const makeNode = (text, parentElement) => {
    const node = { nodeType: 3, nodeValue: text, isConnected: true, parentElement };
    nodes.push(node);
    return node;
  };
  const makeRow = (name, count) => {
    const row = { querySelector: selector => selector === '[data-testid="delete-project-button"]' ? {} : null };
    const content = { parentElement: row };
    const description = { tagName: 'SPAN', closest: selector => selector === 'div' ? content : null };
    const strong = () => ({ nodeType: 1, tagName: 'STRONG', parentElement: description, closest: description.closest });
    const project = strong(), conversations = strong();
    const parts = [makeNode('Permanently delete', description), makeNode(' ', description), makeNode(name, project)];
    description.children = [project];
    description.childNodes = [parts[0], parts[1], project];
    if (count !== null) {
      parts.push(makeNode(' including ', description), makeNode(count, conversations));
      description.children.push(conversations);
      description.childNodes.push(parts[3], conversations);
    }
    parts.push(makeNode('.', description));
    description.childNodes.push(parts.at(-1));
    return parts;
  };
  const label = makeNode('Delete project', { closest: () => null });
  const parts = makeRow('Settings', '5 active conversations');
  const mixed = makeRow('AI', '1 active conversation and 2 archived conversations');
  const archived = makeRow('Docs', '1 archived conversation');
  const empty = makeRow('Work', null);
  const button = { closest: () => null, matches: selector => selector === '[data-testid="delete-project-button"]' };
  const buttonParts = [makeNode('Delete ', button), makeNode('Project', button)];
  button.childNodes = [buttonParts[0], { nodeType: 8 }, buttonParts[1]];
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  let observerCallback;
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }, MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} } });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const value = items => items.map(node => node.nodeValue).join('');
  assert.equal(label.nodeValue, '删除项目');
  assert.equal(value(parts), '永久删除 Settings，包括 5 个活动会话。');
  assert.equal(value(mixed), '永久删除 AI，包括 1 个活动会话和 2 个已归档会话。');
  assert.equal(value(archived), '永久删除 Docs，包括 1 个已归档会话。');
  assert.equal(value(empty), '永久删除 Work。');
  assert.equal(value(buttonParts), '删除项目');
  assert.equal(context.__agyLocalization.originalText(button), 'Delete Project');
  assert.equal(context.__agyI18n.t('删除项目', 'en'), 'Delete Project');
  parts[4].nodeValue = '6 active conversations';
  observerCallback([{ type: 'characterData', target: parts[4] }]);
  assert.equal(value(parts), '永久删除 Settings，包括 6 个活动会话。');
  context.__agyLocalization.apply('zh-TW', false);
  assert.equal(value(parts), '永久刪除 Settings，包括 6 個活動會話。');
  context.__agyLocalization.apply('en', false);
  assert.equal(value(parts), 'Permanently delete Settings including 6 active conversations.');
  assert.equal(value(buttonParts), 'Delete Project');
  assert.equal(label.nodeValue, 'Delete project');
});

test('Traditional Chinese (zh-TW) uses Taiwan IT terminology, converts UI strings cleanly, and persists in settings',()=>{
  const document={nodeType:9,createTreeWalker:()=>({nextNode:()=>null}),querySelectorAll:()=>[]};
  const context=vm.createContext({document,NodeFilter:{SHOW_TEXT:4},MutationObserver:class{observe(){} disconnect(){}},__agyToZhTw:toZhTw});
  vm.runInContext(readFileSync('lib/native-i18n.js','utf8'),context);
  const t=context.__agyI18n.t;
  assert.equal(t('Settings','zh-TW'),'設定');
  assert.equal(t('概览','zh-TW'),'概覽');
  assert.equal(t('请求事件','zh-TW'),'請求事件');
  assert.equal(t('错误事件','zh-TW'),'錯誤事件');
  assert.equal(t('价格','zh-TW'),'價格');
  assert.equal(t('设置','zh-TW'),'設定');
  assert.equal(t('Context window','zh-TW'),'上下文視窗');
  assert.equal(t('Cache hit','zh-TW'),'快取命中');
  assert.equal(t('Open File','zh-TW'),'開啟檔案');
  assert.equal(t('Restore defaults','zh-TW'),'恢復預設設定');
  assert.equal(t('Every command requires approval.','zh-TW'),'每條命令均需批准。');
  assert.equal(t('Background Tasks','zh-TW'),'背景任務');
  assert.equal(t('Your Plan: Google AI Ultra','zh-TW'),'目前方案：Google AI Ultra');
  assert.equal(t('Resets in 3h 33m','zh-TW'),'3 小時 33 分鐘後重置');
  assert.equal(t('Thinking effort','zh-CN'),'思考深度');
  assert.equal(t('Thinking effort','zh-TW'),'思考深度');
  assert.equal(t('View Usage','zh-CN'),'查看用量');
  assert.equal(t('Promote to Conversation','zh-CN'),'提升为正式会话');
  assert.equal(t('Promote to Conversation','zh-TW'),'提升為正式會話');
  assert.equal(t('Carries out the plan: searches, edits, builds, and tests. Pick a faster, cheaper model.','zh-TW'),'負責執行計畫，包括檢索、編輯、構建與測試，建議選擇更快、更省的模型。');
  assert.equal(t('Delete Conversation','zh-CN'),'删除会话');
  assert.equal(t('Delete Conversation','zh-TW'),'刪除會話');
  assert.equal(t('Are you sure you want to delete this conversation? This action cannot be undone.','zh-TW'),'確定要刪除此會話嗎？此操作無法撤銷。');
  assert.equal(t('Minimize','zh-TW'),'最小化');
  assert.equal(t('Maximize','zh-TW'),'最大化');
  assert.equal(t('Create Project','zh-TW'),'建立專案');
  assert.equal(t('Command Palette','zh-TW'),'命令面板');
  assert.equal(t('This computer','zh-TW'),'本機');
  assert.equal(t('Input Box','zh-TW'),'輸入框');
  assert.equal(t('Queued messages','zh-TW'),'後續訊息');
  assert.equal(t('Choose which key sends a message in the chat composer.','zh-TW'),'選擇在聊天輸入框中傳送訊息的按鍵。');
  assert.equal(t('Controls how much time and quota the model spends reasoning before responding. Higher effort improves accuracy on hard problems, at the cost of slower responses and higher quota use.','zh-CN'),'控制模型在回复前投入多少时间与额度进行推理。更高的思考深度可提升复杂问题的准确度，但会增加响应耗时与额度消耗。');
  assert.equal(toZhTw('复制文件并恢复默认设置，助手回复缓存异常'), '複製檔案並恢復預設設定，助手回覆快取異常');
  assert.equal(toZhTw('按实际规划 / 执行模型计价'), '按實際規劃 / 執行模型計價');
  assert.equal(formatRelativeTime(0, 30000, 'zh-TW'), '剛剛');
  assert.equal(formatRelativeTime(0, 120000, 'zh-TW'), '2 分鐘前');
  assert.match(formatResetCountdown(7200000, 0, 'pt-BR'), /^Redefine em 2\s*h$/u);
  assert.match(formatResetCountdown(7200000, 0, 'tr'), /^Sıfırlanmasına 2\s*sa/u);
  assert.match(formatResetCountdown(7200000, 0, 'th'), /^รีเซ็ตใน 2/u);
  assert.equal(formatResetCountdown(7200000, 0, 'zh-TW'), '2 小時後重置');
  const html=renderAuxPaneHtml({version:'2.13.1',language:'zh-TW'});
  assert.match(html,/<html lang="zh-TW">/);
  assert.ok(html.includes('需要重啟 Antigravity 以啟用 Powertools 外掛'));
  assert.ok(html.includes('檢查外掛更新'));
  // Ensure settings store accepts zh-TW
  const dir=mkdtempSync(join(tmpdir(),'agy-lang-tw-'));
  try{
    const store=createSettingsStore(dir);
    assert.equal(store.set({language:'zh-TW'}).language,'zh-TW');
    assert.equal(store.get().language,'zh-TW');
  }finally{rmSync(dir,{recursive:true,force:true});}
  // Ensure no common simplified-only glyphs remain across UI source files after toZhTw
  assert.equal(toZhTw('智能体每次运行时应执行什么任务？'), '智能體每次執行時應執行什麼任務？');
  assert.equal(toZhTw('内发光脉冲'), '內發光脈衝');
  assert.equal(toZhTw('外光晕脉冲'), '外光暈脈衝');
  assert.equal(toZhTw('无缝切换渐变红色动画，悬停查看，通过拖拽置顶'), '無縫切換漸變紅色動畫，懸停查看，透過拖曳置頂');
  assert.equal(toZhTw('21小时53分18秒'), '21小時53分18秒');
  assert.equal(toZhTw('Token 计数单位：K / M / B（国际通用）或 万 / 亿（中文计数）'), 'Token 計數單位：K / M / B（國際通用）或 萬 / 億（中文計數）');
  assert.equal(toZhTw('费用显示币种：人民币 (¥) / 美元 ($)'), '費用顯示幣種：人民幣 (¥) / 美元 ($)');
  assert.equal(toZhTw('选择语义彩色或低干扰静谧单色额度光环。'), '選擇語義彩色或低干擾靜謐單色額度光環。');
  assert.equal(toZhTw('窄窗口固定概览面板'), '窄視窗固定概覽面板');
  assert.equal(toZhTw('固定概览面板（窄窗口不自动隐藏）'), '固定概覽面板（窄視窗不自動隱藏）');
  assert.equal(toZhTw('取消固定概览面板'), '取消固定概覽面板');
  assert.equal(toZhTw('默认关闭。开启后在窗口缩窄时保持右侧概览侧停不自动隐藏，也可点概览右上角图钉快速切换。'), '預設關閉。開啟後在視窗縮窄時保持右側概覽側停不自動隱藏，也可點概覽右上角圖釘快速切換。');
  assert.equal(toZhTw('动效与侧栏'), '動效與側欄');
  assert.equal(toZhTw('思维过程翻译与双语对照，按 Tab 采纳，已存系统凭据库'), '思維過程翻譯與雙語對照，按 Tab 採納，已存系統憑證庫');
  assert.equal(toZhTw('高级功能：自定义供应商与粘贴 API 密钥'), '進階功能：自訂供應商與貼上 API 密鑰');
  assert.equal(toZhTw('默认关闭。空闲且输入框为空时在行内显示续写建议，按 Tab 采纳；需在下方配置自定义 AI 模型。'), '預設關閉。空閒且輸入框為空時在行內顯示續寫建議，按 Tab 採納；需在下方配置自訂 AI 模型。');
  assert.equal(toZhTw('5 小时 + 周限额'), '5 小時 + 週限額');
  assert.equal(toZhTw('展开子智能体'), '展開子智能體');
  assert.equal(toZhTw('折叠子智能体'), '折疊子智能體');
  assert.equal(toZhTw('流光速度'), '流光速度');
  assert.equal(toZhTw('调节工作时输入框流光的旋转速度。'), '調節工作時輸入框流光的旋轉速度。');
  assert.equal(toZhTw('侧栏流光速度'), '側邊欄流光速度');
  assert.equal(toZhTw('调节侧栏运行中会话流光的流动与呼吸速度。'), '調節側邊欄執行中會話流光的流動與呼吸速度。');
  assert.equal(toZhTw('重新检查'), '重新檢查');
  assert.equal(toZhTw('已刷新至最新版本，请重新点击更新'), '已重新整理至最新版本，請重新點擊更新');
  assert.doesNotMatch(readFileSync('lib/zh-tw.mjs', 'utf8'), /'仍'\s*:\s*'仍'/);
  const simplifiedOnly=/[万亿币种国与个为义于产仅从仓们价优会传体余侧关内写准减凑凭击划则刚创删务动区协单占却历压参发变号后听启周响唤围图圆场声处备头夹实审对导将尝尽层带帮并广库应开异强归当录径忆态总战执扩扬抢护报担拦择挂换据数断无旧时昵显暂机权条来栏树样档检汇没洁浅测浏滚满点热状独环现电监盘码确碍离积称稳筛签简类紧级线组细织终结给络绝统继续缓编缩网联脑范营补装观规视览触计订认让议记许设访证识诊试话询该详语误说请读调败账费资转轮软载较辅辑输边过运这进远违连迟适选遥邮采钟钥钮链销错键钉长闭问闲间阅队阶际险随隐静页顶项顺顿预频题额风馈驻验骤麦标彻么释谈极扫经齐绪购买维铺迁滞册办学杠盖纯纲胶脚觉脉晕译双纳飞叠别轻]/;
  for(const file of ['lib/native-i18n.js','lib/native-panels.js','lib/native-sidebar-monitor.js','lib/native-sidebar-drop.mjs','lib/native-ui.js','lib/native-beta-ai.js','lib/native-office-preview.js','lib/sidecar-ui.mjs','lib/sidecar-office-ui.mjs']){
    const converted=toZhTw(readFileSync(file,'utf8')).replace(/简体中文|批准/g,'');
    const leftover=converted.match(simplifiedOnly);
    assert.equal(leftover,null,`Unexpected simplified glyph ${leftover?.[0]} in ${file}`);
  }
});

test('Swarm UI strings translate cleanly in zh-CN and zh-TW without middle dots and protect post bodies', () => {
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe() {} disconnect() {} }, __agyToZhTw: toZhTw });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const t = context.__agyI18n.t;
  assert.equal(t('Board', 'zh-CN'), '讨论板');
  assert.equal(t('Board', 'zh-TW'), '討論板');
  assert.equal(t('Members', 'zh-CN'), '成员');
  assert.equal(t('Members', 'zh-TW'), '成員');
  assert.equal(t('Graph', 'zh-CN'), '关系图');
  assert.equal(t('Graph', 'zh-TW'), '關係圖');
  assert.equal(t('From anyone', 'zh-CN'), '来自任意成员');
  assert.equal(t('To anyone', 'zh-TW'), '提及任意成員');
  assert.equal(t('Hide inactive', 'zh-CN'), '隐藏非活跃');
  assert.equal(t('Export GIF', 'zh-TW'), '匯出 GIF'.replace('匯', '導'));
  assert.equal(t('No swarm in this conversation', 'zh-CN'), '当前会话暂无蜂群');
  assert.equal(t('Copy to clipboard', 'zh-TW'), '複製到剪貼簿');
  assert.equal(t('Attach to chat', 'zh-CN'), '引用到输入框');
  assert.equal(t('Attach to chat', 'zh-TW'), '引用到輸入框');
  assert.equal(t('Pinned Conversations', 'zh-CN'), '置顶会话');
  assert.equal(t('Pinned Conversations', 'zh-TW'), '置頂會話');
  assert.equal(t('Copy Image', 'zh-CN'), '复制图片');
  assert.equal(t('Save Image', 'zh-CN'), '保存图片');
  assert.equal(t('Save Image', 'zh-TW'), '儲存圖片');
  const ovLabel = t(`overview \u00b7 from the narrator\u2019s notes`, 'zh-CN');
  assert.equal(ovLabel, '概览 - 来自旁白笔记');
  assert.equal(ovLabel.includes('\u00b7'), false);
  assert.equal(t(`overview \u00b7 from the narrator's notes`, 'zh-TW'), '概覽 - 來自旁白筆記');
  assert.equal(t('For most deep reasoning and complex problems', 'zh-CN'), '适用于深度推理与复杂问题');
  assert.equal(t('For most deep reasoning and complex problems', 'zh-TW'), '適用於深度推理與複雜問題');
  assert.equal(t('Notice', 'zh-CN'), '提示');
  assert.equal(t('Offloads routine steps to a faster executor. Same quality, fewer tokens used.', 'zh-CN'), '将常规步骤分流给更快的执行模型，保持同等质量同时减少 Token 消耗。');
  assert.equal(t('Copy Project Name', 'zh-CN'), '复制项目名称');
  assert.equal(t('Project Settings', 'zh-TW'), '專案設定');
  assert.equal(t('Reveal in Finder', 'zh-CN'), '在访达中显示');
  assert.equal(t('Reveal in Finder', 'zh-TW'), '在Finder中顯示');
  assert.equal(t('Show in File Explorer', 'zh-TW'), '在檔案總管中顯示');
  assert.equal(t('Delete Project', 'zh-CN'), '删除项目');
  assert.equal(t('Yes, allow this time', 'zh-CN'), '是，仅本次允许');
  assert.equal(t('Yes, and always allow in this conversation', 'zh-TW'), '是，並在本會話中始終允許');
  assert.equal(t('Yes, save rule globally', 'zh-CN'), '是，全局保存此规则');
  assert.equal(t('(tell the agent what to do instead)', 'zh-CN'), '（告诉智能体改用什么方式处理）');
  assert.equal(t('Yes, always allow downloads from github.com', 'zh-CN'), '是，始终允许从 github.com 下载');
  assert.equal(t('Yes, and always allow \'npm test\' in this conversation', 'zh-CN'), '是，并在本会话中始终允许 \'npm test\'');
  assert.equal(t('Thought for 14s', 'zh-CN'), '思考了 14 秒');
  assert.equal(t('Thought for 14s', 'zh-TW'), '思考了 14 秒');
  assert.equal(t('Step 2 of 5', 'zh-CN'), '第 2 / 5 步');
  assert.equal(t('Chat Layout', 'zh-TW'), '聊天佈局'.replace('佈', '布'));
  assert.equal(t('Tool Permissions', 'zh-TW'), '工具權限');
  assert.equal(t('Confirm Undo', 'zh-CN'), '确认撤回');
  assert.equal(t('Available AI Credits: 250', 'zh-CN'), '可用 AI 积分：250');
  assert.equal(t('12 tools', 'zh-TW'), '12 個工具');
  assert.equal(t('Show more (4)', 'zh-CN'), '显示更多 (4)');
  assert.equal(t('Swarm', 'zh-CN'), 'Swarm');
  assert.equal(t('Open this pane from a conversation to see its swarm. Swarms started there appear here automatically; start one with', 'zh-CN'), '请在具体会话中打开此面板以查看蜂群。该会话中启动的蜂群会自动显示在这里；输入');
  assert.equal(t('12 posts', 'zh-CN'), '12 条动态');
  assert.equal(t('4 members', 'zh-TW'), '4 名成員');
  assert.equal(t('3 of 5 tasks done', 'zh-CN'), '已完成 3 / 5 项任务');
  assert.equal(t('Waiting on @coordinator', 'zh-CN'), '等待 @coordinator');
  assert.equal(t('Working for @lead', 'zh-CN'), '正为 @lead 处理');
  assert.equal(t('@worker-1 ran out of quota', 'zh-CN'), '@worker-1 额度已耗尽');
  assert.equal(t('@worker-2 looks stuck', 'zh-TW'), '@worker-2 疑似卡住');
  assert.equal(t('Go to #14 on the Board', 'zh-CN'), '在讨论板查看 #14');
  assert.equal(t('Exporting 45%', 'zh-CN'), '正在导出 45%');
  const coordSummary = t(`Coordinator \u00b7 3 of 5 done \u00b7 Needs you`, 'zh-CN');
  assert.equal(coordSummary, '协调者 3 / 5 已完成 需要你处理');
  assert.equal(coordSummary.includes('\u00b7'), false);
  const readSummary = t(`read #12 \u00b7 updated 2m ago`, 'zh-CN');
  assert.equal(readSummary, '已读至 #12 更新于 2m ago');
  assert.equal(readSummary.includes('\u00b7'), false);
  assert.equal(t('Load older messages', 'zh-CN'), '加载更早的消息');
  assert.equal(t('Prevent sleep', 'zh-CN'), '防止休眠');
  assert.equal(t('Context and quota indicator', 'zh-TW'), '上下文與額度指示器');
  assert.equal(t('Delete Permanently', 'zh-TW'), '永久刪除');
  const workedSingle = t('Worked for 5m', 'zh-CN');
  assert.equal(workedSingle, '用时 5分');
  const workedUpdates = t(`Worked for 8m 28s \u00b7 4 updates`, 'zh-CN');
  assert.equal(workedUpdates, '用时 8分28秒 4 条进度');
  assert.equal(workedUpdates.includes('\u00b7'), false);
  assert.equal(t(`Worked for 8m 28s \u00b7 4 updates`, 'zh-TW'), '用時 8分28秒 4 條進度');
  assert.equal(t(`\u00b7 3 updates`, 'zh-CN'), '3 条进度');
  const i18nSrc = readFileSync('lib/native-i18n.js', 'utf8');
  assert.ok(i18nSrc.includes('.post-body') && i18nSrc.includes('#ov-frame'));
});

test('localizer skips English text inside code editors, diff viewers, and monospace code surfaces (Issue #55)', () => {
  const makeNode = (value, matchedSelectors = []) => ({
    nodeValue: value,
    parentElement: {
      closest: sel => matchedSelectors.some(m => sel.includes(m)) ? {} : null
    }
  });
  const nodes = [
    makeNode('Settings', ['.monaco-editor']),
    makeNode('Delete', ['.monaco-diff-editor']),
    makeNode('Copy', ['[data-testid*="diff"]']),
    makeNode('Review', ['.code-block']),
    makeNode('Open File', ['.view-lines']),
    makeNode('Settings', [])
  ];
  let idx = 0;
  const document = {
    nodeType: 9,
    body: { nodeType: 1, getAttribute: () => null, closest: () => null, querySelectorAll: () => [] },
    createTreeWalker: () => {
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    },
    querySelectorAll: () => []
  };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const loc = context.__agyI18n.localizer();
  loc.apply('zh-CN', true);
  assert.equal(nodes[0].nodeValue, 'Settings');
  assert.equal(nodes[1].nodeValue, 'Delete');
  assert.equal(nodes[2].nodeValue, 'Copy');
  assert.equal(nodes[3].nodeValue, 'Review');
  assert.equal(nodes[4].nodeValue, 'Open File');
  assert.equal(nodes[5].nodeValue, '设置');
  loc.dispose();
});

test('Skills and Customizations UI strings translate accurately in zh-CN and zh-TW (Issue #60)', () => {
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe() {} disconnect() {} }, __agyToZhTw: toZhTw });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const t = context.__agyI18n.t;
  assert.equal(t('Skills & Rules', 'zh-CN'), '技能与规则');
  assert.equal(t('Skills & Rules', 'zh-TW'), '技能與規則');
  assert.equal(t('Active Skills', 'zh-CN'), '已启用技能');
  assert.equal(t('Enable Recommended Skills', 'zh-TW'), '啟用推薦技能');
  assert.equal(t('Browse the Marketplace', 'zh-CN'), '浏览插件市场');
  assert.equal(t('No skills or rules yet.', 'zh-TW'), '暫無技能或規則。');
  assert.equal(t('Delete Skill', 'zh-CN'), '删除技能');
  assert.equal(t('Copy Config File Path', 'zh-TW'), '複製設定檔路徑');
});

test('custom-i18n.json overrides built-in Chinese entries (including keeping English terms), fills missing strings, and translates slash commands (Issues #68, #409)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-custom-i18n-'));
  try {
    assert.deepEqual(loadCustomI18n(dir), []);
    writeFileSync(join(dir, 'custom-i18n.json'), '{bad json');
    assert.deepEqual(loadCustomI18n(dir), []);

    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify({
      'Settings': '自定义设置',
      'Project': 'Project',
      'Branch': 'Branch',
      'My Custom Skill Description': '我的自定义技能说明'
    }));
    const pairs = loadCustomI18n(dir);
    assert.equal(pairs.length, 4);

    const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
    const context = vm.createContext({
      document,
      NodeFilter: { SHOW_TEXT: 4 },
      MutationObserver: class { observe() {} disconnect() {} },
      __agyToZhTw: toZhTw,
      __agyCustomI18n: pairs
    });
    vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
    const t = context.__agyI18n.t;
    // Issue #409: custom-i18n.json takes precedence over built-in Chinese entries (consistent with non-ZH packs),
    // supports identity overrides to keep terms in English, and auto-converts Chinese values for zh-TW.
    assert.equal(t('Settings', 'zh-CN'), '自定义设置');
    assert.equal(t('Settings', 'zh-TW'), '自訂設定');
    assert.equal(t('Project', 'zh-CN'), 'Project');
    assert.equal(t('Project', 'zh-TW'), 'Project');
    assert.equal(t('Branch', 'zh-CN'), 'Branch');
    assert.equal(t('My Custom Skill Description', 'zh-CN'), '我的自定义技能说明');
    assert.equal(t('My Custom Skill Description', 'zh-TW'), '我的自訂技能說明');
    // Issue #409: natural developer Git terms (avoid awkward over-translations)
    assert.equal(t('Local Checkout', 'zh-CN'), '当前工作目录');
    assert.equal(t('Local Checkout', 'zh-TW'), '目前工作目錄');
    assert.equal(t('Worktree', 'zh-CN'), '工作树');
    assert.equal(t('New Worktree', 'zh-CN'), '新建工作树');
    assert.equal(t('New Worktree', 'zh-TW'), '新增工作樹');
    assert.equal(t('Run in a new worktree', 'zh-CN'), '在新工作树中运行');
    assert.equal(t('Run in a new worktree', 'zh-TW'), '在新工作樹中執行');
    assert.equal(t('Fork Conversation', 'zh-CN'), '创建会话分支');
    assert.equal(t('Branch to new chat', 'zh-CN'), '从此处新建会话');
    assert.equal(t('Branch to new chat', 'zh-TW'), '從此處新增會話');
    assert.equal(t('Conversation Forked', 'zh-CN'), '已创建会话分支');
    assert.equal(t('Fork in New Git Worktree', 'zh-CN'), '在新工作树中创建会话分支');
    assert.equal(t('View diff', 'zh-CN'), '查看差异');
    assert.equal(t('Open Diff', 'zh-CN'), '打开差异视图');
    assert.equal(t('Toggle file diff', 'zh-CN'), '显示或隐藏文件差异');
    assert.equal(t('Toggle file diff', 'zh-TW'), '顯示或隱藏檔案差異');
    assert.equal(t('File Diff Comments', 'zh-CN'), '文件差异评论');
    // Built-in slash command descriptions from Issue #68
    assert.equal(t('Ask a quick question without interrupting the main conversation.', 'zh-CN'), '发起侧边对话，不打断主对话。');
    assert.equal(t('Run until the specified goal is completely finished.', 'zh-CN'), '持续执行，直到指定目标完全达成。');
    assert.equal(t('Invoke the Boost multi-agent orchestrator for complex tasks.', 'zh-TW'), '呼叫 Boost 多智能體編排器處理複雜任務。'.replace('呼叫', '調用'));

    // Array-of-pairs format is also supported
    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify([['Array Custom Text', '数组词条']]));
    assert.deepEqual(loadCustomI18n(dir), [['Array Custom Text', '数组词条']]);

    // Issue #94: long skill descriptions up to 2000 chars load and translate cleanly; entries > 2000 chars are rejected
    const skillDesc1000 = ('Long skill description for custom-i18n limit verification. '.repeat(20)).slice(0, 1000);
    const skillZh1000 = ('用于验证长技能描述自定义翻译上限的示例文本。'.repeat(50)).slice(0, 1000);
    const exact2000Key = 'K'.repeat(2000);
    const exact2000Val = 'V'.repeat(2000);
    const over2000Key = 'X'.repeat(2001);
    const over2000Val = 'Y'.repeat(2001);
    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify({
      [skillDesc1000]: skillZh1000,
      [exact2000Key]: exact2000Val,
      [over2000Key]: '有效值但键超长',
      'valid-key-over-val': over2000Val
    }));
    const longPairs = loadCustomI18n(dir);
    assert.equal(longPairs.length, 2);
    assert.deepEqual(longPairs[0], [skillDesc1000, skillZh1000]);
    assert.deepEqual(longPairs[1], [exact2000Key, exact2000Val]);
    const longCtx = vm.createContext({
      document,
      NodeFilter: { SHOW_TEXT: 4 },
      MutationObserver: class { observe() {} disconnect() {} },
      __agyToZhTw: toZhTw,
      __agyCustomI18n: longPairs
    });
    vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), longCtx);
    assert.equal(longCtx.__agyI18n.t(skillDesc1000, 'zh-CN'), skillZh1000);
    assert.equal(longCtx.__agyI18n.t(skillDesc1000, 'zh-TW'), toZhTw(skillZh1000));
    assert.equal(longCtx.__agyI18n.t(over2000Key, 'zh-CN'), over2000Key);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Issue #708: custom-i18n.json supports up to 5000 entries, aligns WebDAV validation, and warns on truncation or oversize', async () => {
  const { I18N_MAX_ENTRIES, validateWebdavI18n } = await import('../lib/webdav-snapshot.mjs');
  assert.equal(I18N_MAX_ENTRIES, 5000);

  const dir = mkdtempSync(join(tmpdir(), 'agy-custom-i18n-limit-'));
  try {
    const warnings = [];
    const onWarn = msg => warnings.push(msg);

    // 1. Exactly 5000 valid entries load cleanly without warning (and pass WebDAV validation)
    const exact5000 = {};
    for (let i = 0; i < 5000; i++) exact5000[`k${i}`] = `v${i}`;
    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify(exact5000));
    const loaded5000 = loadCustomI18n(dir, 'zh-CN', { onWarn });
    assert.equal(loaded5000.length, 5000);
    assert.equal(warnings.length, 0);
    assert.equal(Object.keys(validateWebdavI18n({ 'zh-CN': exact5000 }, { scan: false })['zh-CN']).length, 5000);

    // 2. Exceeding 5000 valid entries truncates at 5000, warns with exact extra count, and rejects in WebDAV validation
    const over5000 = { ...exact5000 };
    for (let i = 5000; i < 5005; i++) over5000[`k${i}`] = `v${i}`;
    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify(over5000));
    const loadedOver = loadCustomI18n(dir, 'zh-CN', { onWarn });
    assert.equal(loadedOver.length, 5000);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /5000 entries \(5 extra entries ignored\)/);
    assert.throws(() => validateWebdavI18n({ 'zh-CN': over5000 }, { scan: false }));

    // 3. Oversized file (> 512 KB) skips load and warns without throwing
    writeFileSync(join(dir, 'custom-i18n.json'), JSON.stringify({ big: 'a'.repeat(512 * 1024 + 100) }));
    const loadedBig = loadCustomI18n(dir, 'zh-CN', { onWarn });
    assert.deepEqual(loadedBig, []);
    assert.equal(warnings.length, 2);
    assert.match(warnings[1], /exceeds 524288 bytes/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Settings translations and editable placeholders follow language changes and disposal', () => {
  const fields = ['INPUT', 'TEXTAREA'].map(tagName => {
    const attrs = new Map([['placeholder', 'Search shortcuts...']]);
    return { tagName, isConnected: true, getAttribute: key => attrs.get(key) ?? null,
      setAttribute: (key, value) => attrs.set(key, value), hasAttribute: key => attrs.has(key), removeAttribute: key => attrs.delete(key) };
  });
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }),
    querySelectorAll: selector => selector.includes('[placeholder]') ? fields : [] };
  const context = vm.createContext({ document, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe() {} disconnect() {} }, __agyToZhTw: toZhTw });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  for (const [english, simplified, traditional] of [
    ['Search shortcuts...', '搜索快捷键…', '搜尋快速鍵…'],
    ['Settings for conversations outside of projects', '未关联项目的会话设置', '未關聯專案的會話設定'],
    ['Hide breakdown', '隐藏明细', '隱藏明細'],
    ['Notification settings', '通知设置', '通知設定'],
    ['Automatic check for updates', '自动检查更新', '自動檢查更新']
  ]) {
    assert.equal(context.__agyI18n.t(english, 'zh-CN'), simplified);
    assert.equal(context.__agyI18n.t(english, 'zh-TW'), traditional);
  }
  for (const [language, expected] of [['zh-CN', '搜索快捷键…'], ['zh-TW', '搜尋快速鍵…'], ['en', 'Search shortcuts...']]) {
    context.__agyLocalization.apply(language, false);
    for (const field of fields) assert.equal(field.getAttribute('placeholder'), expected);
  }
  context.__agyLocalization.apply('zh-TW', false);
  context.__agyLocalization.dispose();
  for (const field of fields) {
    assert.equal(field.getAttribute('placeholder'), 'Search shortcuts...');
    assert.equal(field.hasAttribute('data-agy-original-placeholder'), false);
  }
});

test('attribute localization preserves dynamic React title/placeholder updates without reverting to stale first translation', () => {
  const attrs = new Map([['title', 'Hide breakdown'], ['placeholder', 'Search shortcuts...']]);
  const btn = {
    nodeType: 1,
    tagName: 'BUTTON',
    isConnected: true,
    closest: () => null,
    getAttribute: k => attrs.get(k) ?? null,
    setAttribute: (k, v) => attrs.set(k, v),
    hasAttribute: k => attrs.has(k),
    removeAttribute: k => attrs.delete(k)
  };
  let observerCb = null;
  const document = {
    nodeType: 9,
    createTreeWalker: () => ({ nextNode: () => null }),
    querySelectorAll: selector => selector.includes('[placeholder]') ? [btn] : []
  };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class {
      constructor(cb) { observerCb = cb; }
      observe() {}
      disconnect() {}
    },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  context.__agyLocalization.apply('zh-CN', false);
  assert.equal(btn.getAttribute('title'), '隐藏明细');
  assert.equal(btn.getAttribute('placeholder'), '搜索快捷键…');

  // Simulate React updating title to another translatable string and placeholder to an untranslated dynamic value
  btn.setAttribute('title', 'Notification settings');
  btn.setAttribute('placeholder', 'Dynamic custom hint #42');
  observerCb([{ type: 'attributes', target: btn }]);

  assert.equal(btn.getAttribute('title'), '通知设置');
  assert.equal(btn.getAttribute('data-agy-original-title'), 'Notification settings');
  assert.equal(btn.getAttribute('placeholder'), 'Dynamic custom hint #42');
  assert.equal(btn.hasAttribute('data-agy-original-placeholder'), false);

  // Switching language translates from the NEW original, not the stale initial value
  context.__agyLocalization.apply('zh-TW', false);
  assert.equal(btn.getAttribute('title'), '通知設定');
  assert.equal(btn.getAttribute('placeholder'), 'Dynamic custom hint #42');

  context.__agyLocalization.dispose();
  assert.equal(btn.getAttribute('title'), 'Notification settings');
  assert.equal(btn.getAttribute('placeholder'), 'Dynamic custom hint #42');
});

import { getLocalePack, SUPPORTED_LANGUAGES } from '../lib/locales/index.mjs';
import { nativeSource, swarmI18nSource } from '../lib/native-host.mjs';

const packLanguages = SUPPORTED_LANGUAGES.filter(language => getLocalePack(language));

test('Issue #405: current-account recovery copy and quarantine guidance render in all 13 languages without middle dots', () => {
  const messages = [
    ['恢复当前账号', 'Use current account'],
    ['将当前窗口账号的已保存凭据写回系统', 'Write the current window account’s saved credentials to the system'],
    ['此操作会用当前窗口账号的已保存凭据替换系统里的凭据。', 'This replaces the system credential with the saved credentials for the current window account.'],
    ['目标账号的凭据登录到了其他账号，已自动隔离。请移除目标账号，或通过“添加账号”重新登录。', 'Powertools automatically quarantined the saved credentials because they matched a different account. Remove the selected account or click "Add account" to sign in again.']
  ];
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({
    document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    MutationObserver: class { observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    context.__agyLocalePack = pack;
    for (const [zh, en] of messages) {
      const translated = context.__agyI18n.uiText(zh, en, language);
      assert.ok(translated.trim(), `${language}: ${en}`);
      assert.doesNotMatch(translated, /[\u00b7\u2022\u2027\u30fb]/u, `${language}: ${en}`);
      if (pack) assert.equal(translated, pack.uiEntries[en]);
      if (language !== 'en') assert.notEqual(translated, en);
      if (language === 'zh-TW') assert.notEqual(translated, zh);
    }
  }
});

test('Request Events safety model toggle and paused recovery label are localized', () => {
  const label = 'Show safety-check model usage in Request Events (Beta)';
  const panels = readFileSync('lib/native-panels.js', 'utf8');
  assert.equal(panels.split(label).length - 1, 2);
  assert.match(panels, /在请求事件中显示检查模型消耗 \(Beta\)/);
  assert.equal(toZhTw('在请求事件中显示检查模型消耗 (Beta)'), '在請求事件中顯示檢查模型消耗 (Beta)');
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    if (pack) {
      const translated = pack.uiEntries[label];
      assert.ok(translated && translated !== label, language);
      assert.doesNotMatch(translated, /[\u00b7\u2022\u2027\u30fb]/u);
    }
    const html = renderAuxPaneHtml({ language });
    const action = pack?.sidecar.reenable ?? { 'zh-CN': '重新启用 Powertools', 'zh-TW': '重新啟用 Powertools', en: 'Re-enable Powertools' }[language];
    assert.ok(action && html.includes(action), language);
    assert.doesNotMatch(action, /[\u00b7\u2022\u2027\u30fb]/u);
  }
});
test('local HTML preview copy is available in all nine locale packs', () => {
  const keys = [
    "Local HTML preview in built-in browser",
    "Disabled by default. Adds a button beside the built-in browser address bar and in .html file context menus to preview local HTML files over a token-scoped loopback URL.",
    "Open local HTML",
    "Local HTML path",
    "Open in built-in browser",
    "Local HTML preview is only available in local windows",
    "Could not open local HTML",
    "Check the file path and size (up to 25 MB), then try again.",
    "Enter the full path to an .html or .htm file.",
  ];
  assert.equal(packLanguages.length, 10);
  for (const language of packLanguages) {
    const { uiEntries } = getLocalePack(language);
    for (const key of keys) {
      assert.ok(uiEntries[key]?.trim(), `${language}: ${key}`);
      assert.doesNotMatch(uiEntries[key], /[\u00b7\u2022\u2027\u30fb]/u, `${language}: ${key}`);
    }
  }
});
const menuLabels = ['Sort Conversations','Sort Projects','Auto Pin','Archived Only','Subtitles','Decorations','Project'];

test('every pack covers the native catalog, static UI calls, and sidebar menus', () => {
  const source = readFileSync('lib/native-i18n.js','utf8');
  const native = vm.runInNewContext(source.slice(source.indexOf('const pairs'),source.indexOf('const zh=new Map'))+'pairs');
  const keys = new Set([...native.map(([key])=>key),...menuLabels]);
  for (const file of ['native-panels.js','native-ui.js','native-beta-ai.js','native-office-preview.js','native-sidebar-monitor.js','native-sidebar-drop.mjs','native-ssh-paste.mjs','launcher.mjs']) {
    const script = readFileSync('lib/'+file,'utf8');
    for (const match of script.matchAll(/(?:uiText|text|tr)(?:\?\.)?\(\s*(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*,\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*\)/g)) keys.add(vm.runInNewContext(match[1]));
  }
  const nativeKeys = new Set([...native.map(([key])=>key),...menuLabels]);
  const basePatternRegexes = getLocalePack(packLanguages[0]).patterns.map(([pattern]) => pattern);
  const mismatchToastEn = 'You’re still signed in to a different account. Powertools marked the saved credentials for the selected account as invalid. Sign in to the selected account again.';
  const mismatchToastZh = '切号未生效：当前登录的仍是其他账号，已标记目标凭据失效，请重新登录目标账号。';
  const WORKED_RE = /^(?:Worked for\b|用时(?:\s|$)|用時(?:\s|$)|Durée\s*:|作業時間(?:\s|$)|작업 시간(?:\s|$)|Bearbeitungszeit(?:\s|$)|Tiempo de trabajo(?:\s|$)|Время работы(?:\s|$)|Đã xử lý(?:\s|$)|Trabalhou por(?:\s|$)|Çalışma\s*:|ทำงานไป(?:\s|$))/;
  const UPDATES_RE = /(?:[\u00b7\u2022\-]\s*)?(\d+)\s+(?:updates?\b|条进度|條進度|étapes?\b|件の更新|개 업데이트|Aktualisierung(?:en)?\b|actualizaci[oó]n(?:es)?\b|обновлени\S*|cập nhật\b|atualiza\u00e7(?:\u00e3o|\u00f5es)|adım\b|อัปเดต)/i;
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    for (const key of nativeKeys) if (key && !/[\u3400-\u9fff]/u.test(key)) assert.ok(Object.hasOwn(pack.entries, key) && pack.entries[key]?.trim(), `${lang} entries parity: ${key}`);
    for (const key of keys) if (key && !/[\u3400-\u9fff]/u.test(key)) assert.ok((pack.entries[key] || pack.uiEntries[key])?.trim(), `${lang}: ${key}`);
    assert.ok(pack.uiEntries[mismatchToastEn]?.trim(), `${lang}: missing Issue #97 mismatch toast`);
    assert.doesNotMatch(pack.uiEntries[mismatchToastEn], /[\u00b7\u2022\u2027\u30fb]/u, `${lang}: forbidden dot in Issue #97 toast`);
    for (const beamKey of ['Inner pulse', 'Outer pulse', 'Choose from bottom sweep, inner pulse, or outer pulse glow.']) {
      assert.ok(pack.uiEntries[beamKey]?.trim(), `${lang}: missing beam style key ${beamKey}`);
      assert.doesNotMatch(pack.uiEntries[beamKey], /[\u00b7\u2022\u2027\u30fb]|Pulse Inner|Pulse Outside/u, `${lang}: invalid beam style translation for ${beamKey}`);
    }
    for (const settingsKey of ['Motion & Sidebar', 'Stats & Chat', 'Accounts & Proxy', 'Search settings…', 'No matching settings', 'Beams & halos', 'Sidebar & layout', 'Config & reset', 'Settings backup & reset', 'Translation', 'Assistance & agents', 'Token unit', 'K / M / B (International)', 'Wan / Yi (Chinese)', 'Display currency', 'USD ($)', 'CNY (¥)', 'Price per 1M tokens (CNY)', 'Halo tone', 'Semantic', 'Monochrome', 'Composer indicator style', 'Muted gray', 'Icon only', 'Composer quota indicator', 'Quota window', '5h + Weekly', 'Choose which quota window the composer indicator tracks; Auto uses the lower of 5-hour and weekly limits.', 'View accounts & quota', 'Account quota', 'Remaining quota', 'Pin Overview in narrow windows', 'Unpin Overview panel', 'Disabled by default. Keeps the right Overview panel docked when the window narrows; also toggleable via the pin icon in Overview.', 'Thinking translation', 'Translation engine', 'Google Translate (free)', 'Custom AI model', 'Display mode', 'Translated only', 'Bilingual', 'Trigger mode', 'Auto translate', 'On click', 'Translate steps & command summaries', 'Disabled by default. Automatically translates task steps, phase status, and command summaries with original text on hover; independent of thinking translation and shares the same engine and target language.', 'Clear translation cache', 'Composer intent prediction', 'Disabled by default. Shows an inline continuation suggestion when idle and the composer is empty, accepted via Tab; requires a custom AI model below.', 'Custom providers', 'Custom provider', 'Add provider', 'Edit provider', 'OpenAI-compatible', 'Anthropic-compatible', 'Gemini-compatible', 'API Key', 'Paste API key', 'Show API key', 'Hide API key', 'Select matching', 'Show fetched models', 'Fetch models', 'Default model', 'Thinking translation model', 'Intent prediction model', 'Follow default model', 'Add a provider first', 'Search models or providers…', 'Connection test succeeded', 'Translate thinking', 'Translated', 'Original', 'Expand subagents', 'Collapse subagents', 'Beam speed', 'Adjust the rotation speed of the working composer border beam.', 'Sidebar beam speed', 'Adjust the sweep and pulse speed of the sidebar running border beam.', 'Check again', 'Refreshed to latest version; click Update to continue', 'Auto-relaunch paused after repeated failures. Check your proxy and click Relaunch below to resume.', 'Automatic relaunch was blocked. Please restart Antigravity manually to apply proxy settings.']) {
      assert.ok(pack.uiEntries[settingsKey]?.trim(), `${lang}: missing Settings category/search key ${settingsKey}`);
      assert.doesNotMatch(pack.uiEntries[settingsKey], /[\u00b7\u2022\u2027\u30fb]/u, `${lang}: forbidden dot in Settings key ${settingsKey}`);
    }
    assert.equal(Object.hasOwn(pack.uiEntries, 'Default Overview range'), false, `${lang}: stale Default Overview range key`);
    assert.equal(Object.hasOwn(pack.uiEntries, 'Default quota window'), false, `${lang}: stale Default quota window key`);
    assert.equal(Object.hasOwn(pack.uiEntries, 'Pulse Inner'), false, `${lang}: stale Pulse Inner key`);
    assert.equal(Object.hasOwn(pack.uiEntries, 'Pulse Outside'), false, `${lang}: stale Pulse Outside key`);
    for (const staleKey of ['Reference rate (USD -> CNY)', 'Display conversion only; local records and official prices stay in USD.', 'Rate must be between 0.1 and 1000', 'Ref. rate', 'Reset 7.2', 'Beams & Sidebar', 'Show quota in sidebar footer', 'Disabled by default. Shows a compact 5-hour and weekly quota strip at the bottom of the left sidebar.', 'View Accounts & Quota', 'Local Ollama', 'Official Gemini', 'Stored in OS keyring', 'Save key', 'Clear key']) {
      assert.equal(Object.hasOwn(pack.uiEntries, staleKey), false, `${lang}: stale ${staleKey} key`);
    }
    assert.deepEqual(pack.patterns.map(([pattern]) => pattern), basePatternRegexes, `${lang}: pattern parity`);
    for (const [pattern] of pack.patterns) assert.doesNotThrow(()=>new RegExp(pattern));
    assert.deepEqual(JSON.parse(JSON.stringify(pack)),pack);
    if (lang !== 'ja') assert.doesNotMatch(readFileSync(`lib/locales/${lang}.mjs`,'utf8'), /[\u4e00-\u9fff]/, `${lang}.mjs should not contain literal CJK`);
    const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
    const ctx = vm.createContext({ document: doc, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe(){} disconnect(){} }, __agyLocalePack: pack });
    vm.runInContext(source, ctx);
    const t = ctx.__agyI18n.t;
    assert.equal(ctx.__agyI18n.uiText(mismatchToastZh, mismatchToastEn, lang), pack.uiEntries[mismatchToastEn]);
    for (const sample of ['Subagent running', 'Waiting for approval', 'Retrying', 'Thinking', 'Waiting for model', 'Context just compacted; exact provider tokens will update on your next message.', 'Just compacted; exact usage updates on next message', `Coordinator \u00b7 3 of 5 done`, 'read #12']) {
      assert.doesNotMatch(t(sample, lang), /(?::\s*$|\(\s*\)|#\s*\)|\$[0-9])/, `${lang} dangling template on ${sample}`);
    }
    for (const worked of [`Worked for 8m 28s \u00b7 1 update`, `Worked for 8m 28s \u00b7 4 updates`]) {
      const rendered = t(worked, lang);
      assert.match(rendered, WORKED_RE, `${lang}: ${rendered}`);
      assert.match(rendered, UPDATES_RE, `${lang}: ${rendered}`);
    }
    assert.match(t('Worked for 5m', lang), WORKED_RE);
    const basePack = getLocalePack(packLanguages[0]);
    for (const bucket of ['entries', 'uiEntries', 'sidecar']) {
      assert.deepEqual(Object.keys(pack[bucket]).sort(), Object.keys(basePack[bucket]).sort(), `${lang} ${bucket} key parity with ${packLanguages[0]}`);
    }
    if (lang === 'vi') {
      assert.equal(pack.uiEntries['Worked for'], 'Đã xử lý');
      assert.equal(t('Worked for', 'vi'), 'Đã xử lý');
      assert.equal(t('Worked for 8m 28s \u00b7 4 updates', 'vi'), 'Đã xử lý 8p 28s - 4 cập nhật');
      assert.equal(t('Resets in 3h 33m', 'vi'), 'Đặt lại sau 3g 33p');
      assert.match(t('You have used some of your weekly limit, it will fully refresh in 3 days, 11 hours.', 'vi'), /3 ngày 11 giờ/);
      const frPack = getLocalePack('fr');
      assert.equal(pack.months.length, frPack.months.length);
    }
    if (lang === 'pt-BR') {
      assert.equal(pack.uiEntries['Worked for'], 'Trabalhou por');
      assert.equal(t('Worked for', 'pt-BR'), 'Trabalhou por');
      assert.equal(t('Worked for 8m 28s \u00b7 4 updates', 'pt-BR'), 'Trabalhou por 8m 28s - 4 atualizações');
      assert.equal(t('Resets in 3h 33m', 'pt-BR'), 'Redefine em 3h 33m');
      assert.match(t('You have used some of your weekly limit, it will fully refresh in 3 days, 11 hours.', 'pt-BR'), /3 dias 11 horas/);
    }
    if (lang === 'tr') {
      assert.equal(pack.uiEntries['Worked for'], 'Çalışma:');
      assert.equal(t('Worked for', 'tr'), 'Çalışma:');
      assert.equal(t('Worked for 8m 28s \u00b7 4 updates', 'tr'), 'Çalışma: 8dk 28sn - 4 adım');
      assert.equal(t('Resets in 3h 33m', 'tr'), 'Sıfırlanmasına 3sa 33dk');
      assert.match(t('You have used some of your weekly limit, it will fully refresh in 3 days, 11 hours.', 'tr'), /3 gün 11 saat/);
      const frPack = getLocalePack('fr');
      assert.equal(pack.months.length, frPack.months.length);
    }
    if (lang === 'th') {
      assert.equal(pack.uiEntries['Worked for'], 'ทำงานไป');
      assert.equal(t('Worked for', 'th'), 'ทำงานไป');
      assert.equal(t('Worked for 8m 28s \u00b7 4 updates', 'th'), 'ทำงานไป 8 น. 28 วิ - 4 อัปเดต');
      assert.equal(t('Resets in 3h 33m', 'th'), 'รีเซ็ตใน 3 ชม. 33 น.');
      assert.match(t('You have used some of your weekly limit, it will fully refresh in 3 days, 11 hours.', 'th'), /3 วัน 11 ชั่วโมง/);
      const frPack = getLocalePack('fr');
      assert.equal(pack.months.length, frPack.months.length);
    }
    // Dynamic pricing header works for all 16 currencies across every pack without forbidden dots
    for (const cur of ['USD', 'CNY', 'HKD', 'TWD', 'EUR', 'GBP', 'JPY', 'KRW', 'THB', 'SGD', 'CAD', 'AUD', 'BRL', 'TRY', 'VND', 'RUB']) {
      const renderedPrice = ctx.__agyI18n.uiText(`每百万 Token 单价 (${cur})`, `Price per 1M tokens (${cur})`, lang);
      assert.ok(renderedPrice.includes(`(${cur})`), `${lang} dynamic price header missing (${cur}): ${renderedPrice}`);
      assert.notEqual(renderedPrice, `Price per 1M tokens (${cur})`, `${lang} dynamic price header untranslated for ${cur}`);
      assert.doesNotMatch(renderedPrice, /[\u00b7\u2022\u2027\u30fb]/u, `${lang} forbidden dot in price header for ${cur}`);
    }
  }
});

test('only the selected language payload appears in desktop and Swarm boot sources', () => {
  for (const language of SUPPORTED_LANGUAGES) {
    const settingsObj = {enabled:true,language};
    for (const source of [nativeSource('https://localhost',[],{settingsObj}),swarmI18nSource(settingsObj)]) {
      for (const lang of packLanguages) assert.equal(source.includes(JSON.stringify(getLocalePack(lang))), lang === language);
    }
  }
});

test('switching all languages restores text and leaves project names and code unchanged', () => {
  const node = (text, area) => ({nodeValue:text,isConnected:true,parentElement:{closest:s=>area && s.includes(area)}});
  const nodes=[node('Settings',''),node('Sort Projects','[role="menu"]'),node('Project','[role="menu"]'),node('Project',''),node('Sort Projects',''),node('Sort Projects','code')];
  const document={nodeType:9,createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]};},querySelectorAll:()=>[]};
  const context=vm.createContext({document,NodeFilter:{SHOW_TEXT:4},MutationObserver:class{observe(){}disconnect(){}},__agyToZhTw:toZhTw});
  vm.runInContext(readFileSync('lib/native-i18n.js','utf8'),context);
  for (const lang of [...SUPPORTED_LANGUAGES,'en']) {
    context.__agyLocalePack=getLocalePack(lang);
    context.__agyLocalization.apply(lang,false);
    const t=context.__agyI18n.t;
    assert.deepEqual(nodes.map(n=>n.nodeValue),[t('Settings',lang),t('Sort Projects',lang),t('Project',lang),'Project','Sort Projects','Sort Projects']);
    if (context.__agyLocalePack) assert.match(t('Your Plan: Gemini',lang),/Gemini/);
  }
  context.__agyLocalization.dispose();
  assert.equal(nodes[0].nodeValue,'Settings');
  assert.equal(nodes[1].nodeValue,'Sort Projects');
});

test('sidebar menu-only labels translate only inside menu contexts across all 12 languages', () => {
  const matchesSelector = (sel, area) => Boolean(area) && sel.split(',').includes(area);
  const makeNode = (text, area) => {
    const state = { area };
    return {
      nodeValue: text,
      isConnected: true,
      state,
      parentElement: { closest: sel => matchesSelector(sel, state.area) ? {} : null }
    };
  };
  const makeEl = (initialAttrs, area) => {
    const attrs = new Map(Object.entries(initialAttrs));
    return {
      isConnected: true,
      closest: sel => matchesSelector(sel, area) ? {} : null,
      getAttribute: key => attrs.get(key) ?? null,
      setAttribute: (key, value) => attrs.set(key, value),
      hasAttribute: key => attrs.has(key),
      removeAttribute: key => attrs.delete(key)
    };
  };
  const expectedZhCn = {
    'Sort Conversations': '会话排序',
    'Sort Projects': '项目排序',
    'Auto Pin': '自动置顶',
    'Archived Only': '仅已归档',
    'Subtitles': '副标题',
    'Decorations': '显示项',
    'Project': '项目'
  };
  const expectedFor = (label, lang) => {
    if (lang === 'en') return label;
    const pack = getLocalePack(lang);
    if (pack) return pack.entries[label];
    return lang === 'zh-TW' ? toZhTw(expectedZhCn[label]) : expectedZhCn[label];
  };

  assert.deepEqual(SUPPORTED_LANGUAGES, ['zh-CN', 'zh-TW', 'en', 'fr', 'ja', 'ko', 'de', 'es', 'ru', 'vi', 'pt-BR', 'tr', 'th']);

  const menuNodes = menuLabels.map(label => makeNode(label, '[role="menu"]'));
  const altMenuNodes = ['[role="menuitem"]', '[role="menuitemradio"]', '[role="listbox"]', 'label'].map(area => makeNode('Sort Projects', area));
  const titleNodes = menuLabels.map(label => makeNode(label, ''));
  const codeNodes = menuLabels.map(label => makeNode(label, 'code'));
  const movingNode = makeNode('Sort Projects', '[role="menu"]');
  const allNodes = [...menuNodes, ...altMenuNodes, ...titleNodes, ...codeNodes, movingNode];

  const menuAttrEls = menuLabels.map(label => makeEl({ title: label }, '[role="menu"]'));
  const outsideAttrEls = menuLabels.map(label => makeEl({ title: label, placeholder: label }, ''));
  const allAttrEls = [...menuAttrEls, ...outsideAttrEls];

  const document = {
    nodeType: 9,
    createTreeWalker() {
      let i = 0;
      return { nextNode: () => allNodes[i++] || null };
    },
    querySelectorAll: selector => selector.includes('[title]') ? allAttrEls : []
  };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const t = context.__agyI18n.t;

  assert.equal(t('项目', 'en'), 'Projects');
  assert.equal(t('项目排序', 'en'), 'Sort Projects');
  assert.equal(t('Pull Requests', 'zh-CN'), 'Pull Requests');

  for (const lang of SUPPORTED_LANGUAGES) {
    context.__agyLocalePack = getLocalePack(lang);
    context.__agyLocalization.apply(lang, false);
    for (let i = 0; i < menuLabels.length; i++) {
      const label = menuLabels[i];
      const expected = expectedFor(label, lang);
      assert.ok(expected, `${lang}: missing expected translation for ${label}`);
      if (lang !== 'en') assert.notEqual(expected, label, `${lang}: expected localized text for ${label}`);
      assert.equal(t(label, lang), expected, `${lang}: t(${label})`);
      assert.equal(menuNodes[i].nodeValue, expected, `${lang}: menu node ${label}`);
      assert.equal(titleNodes[i].nodeValue, label, `${lang}: non-menu title ${label} must stay unchanged`);
      assert.equal(codeNodes[i].nodeValue, label, `${lang}: code block ${label} must stay unchanged`);
      assert.equal(menuAttrEls[i].getAttribute('title'), expected, `${lang}: menu title attr ${label}`);
      assert.equal(outsideAttrEls[i].getAttribute('title'), label, `${lang}: non-menu title attr ${label}`);
      assert.equal(outsideAttrEls[i].getAttribute('placeholder'), label, `${lang}: non-menu placeholder attr ${label}`);
      assert.equal(outsideAttrEls[i].hasAttribute('data-agy-original-title'), false);
      assert.equal(outsideAttrEls[i].hasAttribute('data-agy-original-placeholder'), false);
    }
    for (const node of altMenuNodes) {
      assert.equal(node.nodeValue, expectedFor('Sort Projects', lang), `${lang}: ${node.state.area}`);
    }
  }

  context.__agyLocalePack = null;
  context.__agyLocalization.apply('zh-CN', false);
  assert.equal(movingNode.nodeValue, '项目排序');
  movingNode.state.area = '';
  context.__agyLocalePack = getLocalePack('fr');
  context.__agyLocalization.apply('fr', false);
  assert.equal(movingNode.nodeValue, 'Sort Projects');

  for (let i = 0; i < menuLabels.length; i++) {
    assert.equal(menuNodes[i].nodeValue, expectedFor(menuLabels[i], 'fr'));
    assert.equal(menuAttrEls[i].getAttribute('title'), expectedFor(menuLabels[i], 'fr'));
  }
  context.__agyLocalization.dispose();
  for (let i = 0; i < menuLabels.length; i++) {
    const label = menuLabels[i];
    assert.equal(menuNodes[i].nodeValue, label);
    assert.equal(titleNodes[i].nodeValue, label);
    assert.equal(codeNodes[i].nodeValue, label);
    assert.equal(menuAttrEls[i].getAttribute('title'), label);
    assert.equal(menuAttrEls[i].hasAttribute('data-agy-original-title'), false);
  }
  for (const node of altMenuNodes) {
    assert.equal(node.nodeValue, 'Sort Projects');
  }
});

test('locale data and all localized guides exclude forbidden separators', () => {
  const readmes=['README.md','README_EN.md',...['ZH_TW','FR','JA','KO','DE','ES','RU','VI','PT_BR','TR','TH'].map(x=>`docs/README_${x}.md`)];
  const files=[...readmes,...['index',...packLanguages].map(x=>`lib/locales/${x}.mjs`)];
  for (const file of files) assert.doesNotMatch(readFileSync(file,'utf8'),/[\u00b7\u2022\u2027\u30fb]/u,file);
  for (const file of readmes) {
    const content = readFileSync(file, 'utf8');
    if (file === 'docs/README_PT_BR.md') {
      assert.ok(content.includes('<strong>Português (BR)</strong>'), `${file}: missing active Português (BR) switcher label`);
    } else {
      const expectedHref = file.startsWith('docs/') ? 'README_PT_BR.md' : 'docs/README_PT_BR.md';
      assert.ok(content.includes(`<a href="${expectedHref}">Português (BR)</a>`), `${file}: missing Português (BR) switcher link`);
    }
    if (file === 'docs/README_TR.md') {
      assert.ok(content.includes('<strong>Türkçe</strong>'), `${file}: missing active Türkçe switcher label`);
    } else {
      const expectedTrHref = file.startsWith('docs/') ? 'README_TR.md' : 'docs/README_TR.md';
      assert.ok(content.includes(`<a href="${expectedTrHref}">Türkçe</a>`), `${file}: missing Türkçe switcher link`);
    }
    if (file === 'docs/README_TH.md') {
      assert.ok(content.includes('<strong>ไทย</strong>'), `${file}: missing active ไทย switcher label`);
    } else {
      const expectedThHref = file.startsWith('docs/') ? 'README_TH.md' : 'docs/README_TH.md';
      assert.ok(content.includes(`<a href="${expectedThHref}">ไทย</a>`), `${file}: missing ไทย switcher link`);
    }
  }
});

import {startNativeIntegration} from '../lib/native-host.mjs';

test('disabled integration serves the selected pack and scoped overrides through the host binding',async()=>{
  const dataDir=mkdtempSync(join(tmpdir(),'agy-pack-rpc-'));
  const portFile=join(dataDir,'port'), origin='https://127.0.0.1:5000';
  const fetchBefore=globalThis.fetch;
  let stop, receiveEvent, reply;
  try {
    writeFileSync(portFile,'12345\n');
    writeFileSync(join(dataDir,'settings.json'),JSON.stringify({enabled:false,language:'fr'}));
    writeFileSync(join(dataDir,'custom-i18n.json'),JSON.stringify({fr:{Example:'Exemple'},ja:{Example:'例'}}));
    globalThis.fetch=async()=>({json:async()=>[{id:'window',type:'page',title:'Antigravity',url:origin+'/c/a',webSocketDebuggerUrl:'ws://127.0.0.1:12345/devtools/page/a'}]});
    stop=startNativeIntegration({portFile,dataDir,parseSessionData:()=>({}),onStatus:()=>{},discover:async()=>[],connect:async()=>({
      socket:{addEventListener(){},close(){}},onEvent(callback){receiveEvent=callback;},async send(method,params){
        if(method==='Page.getFrameTree')return {frameTree:{frame:{id:'frame'}}};
        if(method==='Page.addScriptToEvaluateOnNewDocument')return {identifier:'script'};
        if (method === 'Runtime.evaluate' && params?.expression?.includes('navigator.userAgent')) return { result: { value: { isHub: true } } };
        if(params?.expression?.startsWith('globalThis.__agyPowertoolsReceive?.('))vm.runInNewContext(params.expression,{__agyPowertoolsReceive:(id,data)=>{reply=JSON.parse(JSON.stringify(data));}});
        return {result:{value:false}};
      }
    })});
    await stop.ready;
    await receiveEvent({method:'Runtime.executionContextCreated',params:{context:{id:42,origin,auxData:{isDefault:true,frameId:'frame'}}}});
    for(const [language,expected] of [['fr','Exemple'],['ja','例']]){
      await receiveEvent({method:'Runtime.bindingCalled',params:{name:'__agyPowertoolsHost',executionContextId:42,payload:JSON.stringify({id:1,method:'i18n.pack',language})}});
      assert.equal(reply.pack.lang,language);
      assert.deepEqual(reply.custom,[['Example',expected]]);
    }
  } finally {await stop?.();globalThis.fetch=fetchBefore;rmSync(dataDir,{recursive:true,force:true});}
});

test('PR #83 selective absorption protects conversation titles, scopes risky single-word controls, and syncs structured patterns across all 12 languages', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  // Do NOT include PR #84 premature overlay selectors
  assert.equal(source.includes('data-agy-translate-root'), false);
  assert.equal(source.includes('data-agy-translated'), false);

  const riskyControls = ['Narrow', 'Wide', 'Fill', 'Find', 'Skip', 'Create', 'Ready', 'Unknown', 'Preview', 'Send', 'Fork', 'Folders'];
  const matchesSelector = (sel, area) => {
    if (!area) return false;
    for (const rawPart of sel.split(',')) {
      const part = rawPart.trim();
      if (part === area) return true;
      if (area.startsWith('testid:') && part.startsWith('[data-testid*="terminal"]')) {
        const tid = area.slice('testid:'.length);
        let ok = tid.includes('terminal');
        if (ok && part.includes(':not(')) {
          for (const nm of part.matchAll(/:not\(\[data-testid="([^"]+)"\]\)/g)) {
            if (tid === nm[1]) { ok = false; break; }
          }
        }
        if (ok) return true;
      }
    }
    return false;
  };
  const makeNode = (text, area) => ({
    nodeValue: text,
    isConnected: true,
    parentElement: { closest: sel => matchesSelector(sel, area) ? {} : null }
  });
  const makeEl = (initialAttrs, area) => {
    const attrs = new Map(Object.entries(initialAttrs));
    return {
      isConnected: true,
      closest: sel => matchesSelector(sel, area) ? {} : null,
      getAttribute: key => attrs.get(key) ?? null,
      setAttribute: (key, value) => attrs.set(key, value),
      hasAttribute: key => attrs.has(key),
      removeAttribute: key => attrs.delete(key)
    };
  };

  const controlBtnNodes = riskyControls.map(label => makeNode(label, 'button'));
  const radioNode = makeNode('Wide', '[role="radio"]');
  const tabNode = makeNode('Preview', '[role="tab"]');
  const plainTitleNodes = riskyControls.map(label => makeNode(label, ''));
  const userConversationTitles = [
    'Updated README',
    'Reading the codebase',
    'Analyzed auth bug',
    'Editing package.json',
    'Listing endpoints',
    'Searching logs',
    'Sort Projects'
  ];
  const userTitleNodes = userConversationTitles.map(title => makeNode(title, ''));
  const termChromeNode = makeNode('Terminal', 'testid:overview-panel-row-terminal');
  const termOutputNode = makeNode('Terminal', 'testid:terminal-output');
  const xtermNode = makeNode('Terminal', '.xterm');
  const allNodes = [...controlBtnNodes, radioNode, tabNode, ...plainTitleNodes, ...userTitleNodes, termChromeNode, termOutputNode, xtermNode];

  const btnAttrEl = makeEl({ title: 'Send' }, 'button');
  const plainAttrEl = makeEl({ title: 'Preview' }, '');
  const allAttrEls = [btnAttrEl, plainAttrEl];

  const document = {
    nodeType: 9,
    createTreeWalker() {
      let i = 0;
      return { nextNode: () => allNodes[i++] || null };
    },
    querySelectorAll: selector => selector.includes('[title]') ? allAttrEls : []
  };
  const ctx = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const t = ctx.__agyI18n.t;

  // First-entry-wins reverse zh -> en mappings remain canonical
  assert.equal(t('重试', 'en'), 'Retry');
  assert.equal(t('有帮助', 'en'), 'Good response');
  assert.equal(t('发送消息', 'en'), 'Send message');
  assert.equal(t('已完成', 'en'), 'Completed');
  assert.equal(t('当前会话', 'en'), 'Current conversation');

  // zh-CN & zh-TW checks for absorbed PR #83 strings & 什么 -> 什麼 fix
  assert.equal(t('What should the agent do on each run?', 'zh-CN'), '智能体每次运行时应执行什么任务？');
  assert.equal(t('What should the agent do on each run?', 'zh-TW'), '智能體每次執行時應執行什麼任務？');
  assert.equal(t('Explored files', 'zh-CN'), '探索文件');
  assert.equal(t('Agent Hooks Configuration', 'zh-TW'), '智能體鉤子配置');

  const preserves = ['Pull Requests', '14m ago', 'Turbo', 'Dracula', 'Low', 'Medium', 'High', 'Extra High'];
  const structuredSamples = [
    'Your plan: Google AI Ultra',
    'Thinking for 9s',
    'Thinking for 1m 25s',
    'Thought for 2m 15s',
    'Show 3 earlier steps',
    '5 results',
    'Leaving on Nov 30.',
    'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.',
    'Worked for 49s \u00b7 126 steps',
    'Explored 3 files',
    'Waiting for 2 timers',
    '2 subagents running'
  ];

  for (const lang of SUPPORTED_LANGUAGES) {
    ctx.__agyLocalePack = getLocalePack(lang);
    ctx.__agyLocalization.apply(lang, false);

    // Preserved tokens stay untouched across all 9 languages
    for (const token of preserves) assert.equal(t(token, lang), token, `${lang}: preserve ${token}`);

    // Structured dynamic patterns translate cleanly across all 9 languages with no forbidden dots or placeholders
    for (const sample of structuredSamples) {
      const rendered = t(sample, lang);
      assert.doesNotMatch(rendered, /\$\d/, `${lang}: raw placeholder in ${rendered}`);
      if (lang !== 'en') {
        assert.doesNotMatch(rendered, /[\u00b7\u2022\u2027\u30fb]/u, `${lang}: dot in ${rendered}`);
        assert.notEqual(rendered, sample, `${lang}: untranslated ${sample}`);
      }
    }

    // Risky single-word controls translate inside control contexts and stay untouched in sidebar/title contexts
    for (let i = 0; i < riskyControls.length; i++) {
      const label = riskyControls[i];
      assert.equal(controlBtnNodes[i].nodeValue, t(label, lang), `${lang}: button ${label}`);
      assert.equal(plainTitleNodes[i].nodeValue, label, `${lang}: non-control ${label} must stay unchanged`);
    }
    assert.equal(radioNode.nodeValue, t('Wide', lang), `${lang}: radio Wide`);
    assert.equal(tabNode.nodeValue, t('Preview', lang), `${lang}: tab Preview`);
    assert.equal(btnAttrEl.getAttribute('title'), t('Send', lang), `${lang}: button title Send`);
    assert.equal(plainAttrEl.getAttribute('title'), 'Preview', `${lang}: non-control title Preview`);

    // User conversation titles remain completely untouched
    for (let i = 0; i < userConversationTitles.length; i++) {
      assert.equal(userTitleNodes[i].nodeValue, userConversationTitles[i], `${lang}: title ${userConversationTitles[i]}`);
      if (userConversationTitles[i] !== 'Sort Projects') {
        assert.equal(t(userConversationTitles[i], lang), userConversationTitles[i], `${lang}: t(${userConversationTitles[i]})`);
      }
    }

    // Terminal chrome row translates while terminal output / xterm stay protected
    assert.equal(termChromeNode.nodeValue, t('Terminal', lang), `${lang}: terminal chrome row`);
    assert.equal(termOutputNode.nodeValue, 'Terminal', `${lang}: terminal output protected`);
    assert.equal(xtermNode.nodeValue, 'Terminal', `${lang}: xterm protected`);

    // P2 #5: tAttr respects attrExcluded, menuOnlyLabels, and controlOnlyLabels (protects Overview rows)
    const tAttr = ctx.__agyI18n.tAttr;
    assert.equal(typeof tAttr, 'function');
    const plainOverviewRow = makeEl({}, '');
    for (const protectedName of ['Preview', 'Folders', 'Project', 'Send', 'Ready']) {
      assert.equal(tAttr(plainOverviewRow, protectedName, lang), protectedName, `${lang}: tAttr must protect Overview row ${protectedName}`);
    }
    assert.equal(tAttr(makeEl({}, 'button'), 'Send', lang), t('Send', lang), `${lang}: tAttr translates button Send`);
    assert.equal(tAttr(makeEl({}, '[role="menu"]'), 'Project', lang), t('Project', lang), `${lang}: tAttr translates menu Project`);
    assert.equal(tAttr(makeEl({}, 'code'), 'Modified Files', lang), 'Modified Files', `${lang}: tAttr skips attrExcluded code`);
    assert.equal(tAttr(plainOverviewRow, 'Modified Files', lang), t('Modified Files', lang), `${lang}: tAttr translates normal Overview label`);
  }
  ctx.__agyLocalization.dispose();
});

test('Composer intent prediction loading phrases cover all 12 languages cleanly with zero forbidden dots', () => {
  const phrases = [
    ['大脑飞速旋转中…', '大腦飛速旋轉中…', 'Spinning up the next idea...'],
    ['正在偷看上下文…', '正在偷看上下文…', 'Peeking at the context...'],
    ['顺着思路往下猜…', '順著思路往下猜…', 'Following your train of thought...'],
    ['帮你先起个头…', '幫你先起個頭…', 'Drafting a quick opener...'],
    ['预判你的下一步…', '預判你的下一步…', 'Anticipating your next move...'],
    ['速读刚才的内容…', '速讀剛才的內容…', 'Skimming the last turn...'],
    ['灵感正在路上…', '靈感正在路上…', 'Catching a good follow-up...'],
    ['替你打个草稿…', '替你打個草稿…', 'Sketching your next prompt...'],
    ['从上下文找线索…', '從上下文找線索…', 'Reading between the lines...'],
    ['琢磨接下来问什么…', '琢磨接下來問什麼…', 'Thinking of what comes next...'],
    ['换一条建议', '換一條建議', 'Refresh suggestion'],
    ['预测下一句', '預測下一句', 'Predict follow-up']
  ];
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);

  for (const [zh, expectedTw, en] of phrases) {
    assert.equal(toZhTw(zh), expectedTw, `zh-TW conversion mismatch for ${zh}`);
    assert.equal(ctx.__agyI18n.uiText(zh, en, 'zh-CN'), zh);
    assert.equal(ctx.__agyI18n.uiText(zh, en, 'zh-TW'), expectedTw);
    assert.equal(ctx.__agyI18n.uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(expectedTw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of phrases) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing loading phrase ${en}`);
      const translated = pack.uiEntries[en];
      assert.notEqual(translated, en, `${lang}: untranslated loading phrase ${en}`);
      assert.doesNotMatch(translated, forbiddenDot, `${lang}: forbidden dot in ${en}`);
      assert.equal(ctx.__agyI18n.uiText(zh, en, lang), translated, `${lang}: uiText mismatch for ${en}`);
    }
  }
});

test('Issue #145 plan upgrade prompt and PR #143 subagent/Swarm strings translate across all 12 languages without forbidden dots', () => {
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const t = ctx.__agyI18n.t;

  const upgradePro = 'You can upgrade to a Pro plan to receive higher rate limits.';
  const upgradeUltra = 'You can upgrade to an Ultra plan to receive higher rate limits.';
  assert.equal(t(upgradePro, 'zh-CN'), '可升级至 Pro 套餐以获得更高额度。');
  assert.equal(t(upgradeUltra, 'zh-CN'), '可升级至 Ultra 套餐以获得更高额度。');
  assert.equal(t(upgradePro, 'zh-TW'), '可升級至 Pro 方案以獲得更高額度。');
  assert.equal(t(upgradeUltra, 'zh-TW'), '可升級至 Ultra 方案以獲得更高額度。');
  assert.equal(t(upgradePro, 'en'), upgradePro);

  assert.equal(t('Canceled', 'zh-CN'), '已取消');
  assert.equal(t('Cancelled', 'zh-CN'), '已取消');
  assert.equal(t('Open the Swarm UI', 'zh-CN'), '打开蜂群界面');
  assert.equal(t('Open the Swarm UI', 'zh-TW'), '開啟蜂群介面');
  assert.equal(t('Show 1 more subagent', 'zh-CN'), '显示其余 1 个子智能体');
  assert.equal(t('Show 3 more subagents', 'zh-TW'), '顯示其餘 3 個子智能體');
  assert.equal(t('Exited with code 0', 'zh-CN'), '退出码 0');
  assert.equal(t('Exited with code 137', 'zh-TW'), '退出碼 137');

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [sample, token] of [
      [upgradePro, 'Pro'],
      [upgradeUltra, 'Ultra'],
      ['Show 1 more subagent', '1'],
      ['Show 3 more subagents', '3'],
      ['Exited with code 0', '0'],
      ['Exited with code 137', '137']
    ]) {
      const rendered = t(sample, lang);
      assert.notEqual(rendered, sample, `${lang}: untranslated ${sample}`);
      assert.ok(rendered.includes(token), `${lang}: expected ${token} in ${rendered}`);
      assert.doesNotMatch(rendered, /\$\d/, `${lang}: raw placeholder in ${rendered}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${rendered}`);
    }
    for (const key of ['Canceled', 'Cancelled', 'Open the Swarm UI']) {
      const rendered = t(key, lang);
      assert.ok(rendered && rendered !== key, `${lang}: untranslated ${key}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${key}`);
    }
  }
});

test('Issue #145 localizer.rescan() and apply(lang, persist, force=true) refresh live custom-i18n additions, updates, and deletions', () => {
  const textNode = {
    nodeValue: 'Custom Skill Label',
    isConnected: true,
    parentElement: { closest: () => null }
  };
  const attrs = new Map([['title', 'Custom Hover Hint'], ['placeholder', 'Custom Search Box']]);
  const attrEl = {
    isConnected: true,
    closest: () => null,
    getAttribute: key => attrs.get(key) ?? null,
    setAttribute: (key, value) => attrs.set(key, value),
    hasAttribute: key => attrs.has(key),
    removeAttribute: key => attrs.delete(key)
  };
  const document = {
    nodeType: 9,
    createTreeWalker() {
      let done = false;
      return { nextNode: () => (done ? null : (done = true, textNode)) };
    },
    querySelectorAll: selector => selector.includes('[placeholder]') ? [attrEl] : []
  };
  const ctx = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' },
    __agyCustomI18n: []
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const loc = ctx.__agyLocalization;
  assert.equal(typeof loc.rescan, 'function');
  assert.equal(textNode.nodeValue, 'Custom Skill Label');
  assert.equal(attrEl.getAttribute('title'), 'Custom Hover Hint');
  assert.equal(attrEl.getAttribute('placeholder'), 'Custom Search Box');

  // 1. Add custom entries and call rescan() without switching language
  ctx.__agyCustomI18n = [
    ['Custom Skill Label', '自定义技能标签'],
    ['Custom Hover Hint', '自定义悬停提示'],
    ['Custom Search Box', '自定义搜索框']
  ];
  loc.rescan();
  assert.equal(textNode.nodeValue, '自定义技能标签');
  assert.equal(attrEl.getAttribute('title'), '自定义悬停提示');
  assert.equal(attrEl.getAttribute('placeholder'), '自定义搜索框');

  // 2. Update custom entries and refresh via apply(sameLang, false, true)
  ctx.__agyCustomI18n = [
    ['Custom Skill Label', '新版技能标签'],
    ['Custom Hover Hint', '新版悬停提示'],
    ['Custom Search Box', '新版搜索框']
  ];
  loc.apply('zh-CN', false, true);
  assert.equal(textNode.nodeValue, '新版技能标签');
  assert.equal(attrEl.getAttribute('title'), '新版悬停提示');
  assert.equal(attrEl.getAttribute('placeholder'), '新版搜索框');

  // 3. Delete custom entries and call rescan() -> original text and attributes restore cleanly
  ctx.__agyCustomI18n = [];
  loc.rescan();
  assert.equal(textNode.nodeValue, 'Custom Skill Label');
  assert.equal(attrEl.getAttribute('title'), 'Custom Hover Hint');
  assert.equal(attrEl.getAttribute('placeholder'), 'Custom Search Box');
  assert.equal(attrEl.hasAttribute('data-agy-original-title'), false);
  assert.equal(attrEl.hasAttribute('data-agy-original-placeholder'), false);
  loc.dispose();
});

test('Issue #409 live rescan applies and reverts custom-i18n identity overrides on built-in Chinese DOM nodes', () => {
  const buttonEl = { closest: sel => sel.split(',').includes('button') ? buttonEl : null };
  const branchNode = {
    nodeValue: 'Branch',
    isConnected: true,
    parentElement: buttonEl
  };
  const document = {
    nodeType: 9,
    createTreeWalker() {
      let done = false;
      return { nextNode: () => (done ? null : (done = true, branchNode)) };
    },
    querySelectorAll: () => []
  };
  const ctx = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' },
    __agyCustomI18n: []
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const loc = ctx.__agyLocalization;
  assert.equal(branchNode.nodeValue, '分支');

  ctx.__agyCustomI18n = [['Branch', 'Branch']];
  loc.rescan();
  assert.equal(branchNode.nodeValue, 'Branch');

  ctx.__agyCustomI18n = [];
  loc.rescan();
  assert.equal(branchNode.nodeValue, '分支');
  loc.dispose();
});

test('PR #161 compaction badges and dynamic speed tooltips localize cleanly across all 12 languages without forbidden dots', () => {
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const uiText = ctx.__agyI18n.uiText;

  assert.equal(uiText('压缩', 'Compact', 'zh-CN'), '压缩');
  assert.equal(uiText('压缩', 'Compact', 'zh-TW'), '壓縮');
  assert.equal(uiText('压缩', 'Compact', 'en'), 'Compact');
  assert.equal(uiText('上下文压缩', 'Context compaction', 'zh-TW'), '上下文壓縮');
  assert.equal(uiText('检查点', 'Checkpoint', 'zh-TW'), '檢查點');
  assert.equal(uiText('压缩总吞吐（含预填充）：42.5 tok/s', 'Compaction throughput (incl. prefill): 42.5 tok/s', 'zh-TW'), '壓縮總吞吐（含預填充）：42.5 tok/s');
  assert.equal(uiText('压缩总耗时：72.9s', 'Compaction duration: 72.9s', 'zh-TW'), '壓縮總耗時：72.9s');

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, en] of [
      ['压缩', 'Compact'],
      ['上下文压缩', 'Context compaction'],
      ['检查点', 'Checkpoint']
    ]) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    for (const [zh, en, token] of [
      ['压缩总吞吐（含预填充）：42.5 tok/s', 'Compaction throughput (incl. prefill): 42.5 tok/s', '42.5 tok/s'],
      ['压缩总耗时：72.9s', 'Compaction duration: 72.9s', '72.9s']
    ]) {
      const rendered = uiText(zh, en, lang);
      assert.notEqual(rendered, en, `${lang}: raw English leak for ${en}`);
      assert.ok(rendered.includes(token), `${lang}: missing ${token} in ${rendered}`);
      assert.doesNotMatch(rendered, /\$\d/, `${lang}: raw placeholder in ${rendered}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${rendered}`);
    }
  }
});

test('Proxy auto-detect and long-paste attachment strings localize across all 13 languages without forbidden dots', () => {
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const uiText = ctx.__agyI18n.uiText;

  const pairs = [
    ['自动检测', '自動檢測', 'Auto-detect'],
    ['检测中…', '檢測中…', 'Detecting…'],
    ['SSH 远端窗口不支持检测本机代理', 'SSH 遠端視窗不支援檢測本機代理', 'Local proxy detection is unavailable in SSH remote windows'],
    ['已填入已验证代理，请点击保存或重启生效', '已填入已驗證代理，請點擊儲存或重啟生效', 'The verified proxy settings are ready. Click Save or Relaunch to apply them.'],
    ['检测到代理需要鉴权，请补充凭据（如 user:pass@主机）后测试并保存', '檢測到代理需要鑑權，請補充憑證（如 user:pass@主機）後測試並儲存', 'Proxy requires authentication. Add credentials (e.g. user:pass@host) before testing and saving.'],
    ['检测到需要鉴权的本地代理，点击下方候选项填入并补充凭据', '檢測到需要鑑權的本機代理，點擊下方候選項填入並補充憑證', 'Detected local proxy requiring authentication. Click a candidate below to fill and add credentials.'],
    ['未检测到可用本地代理', '未檢測到可用本機代理', 'No working local proxy detected'],
    ['自动检测失败', '自動檢測失敗', 'Auto-detect failed'],
    ['检测到的本地代理', '檢測到的本機代理', 'Detected local proxies'],
    ['系统代理', '系統代理', 'System proxy'],
    ['环境变量', '環境變數', 'Env var'],
    ['本地端口', '本機端口', 'Local port'],
    ['需鉴权', '需鑑權', 'Auth required'],
    ['粘贴长文本自动转为附件', '貼上長文本自動轉為附件', 'Auto-attach long pasted text'],
    ['默认关闭。长纯文本会转为 .txt 附件。超过 1 MiB 的文本保存在 Powertools 本地数据目录，并以文件引用插入（上限 32 MiB）。', '預設關閉。長純文本會轉為 .txt 附件。超過 1 MiB 的文本儲存在 Powertools 本機資料目錄，並以檔案引用插入（上限 32 MiB）。', 'Off by default. Powertools converts long blocks of pasted plain text to .txt attachments. For text over 1 MiB and up to 32 MiB, it saves the file in the local Powertools data directory and inserts a reference to it.'],
    ['无法自动引用粘贴文本', '無法自動引用貼上文本', 'Could not attach pasted text'],
    ['原文仍在剪贴板，请保存为文件后手动引用。', '原文仍在剪貼簿，請儲存為檔案後手動引用。', 'The text is still on your clipboard. Save it as a file and attach it manually.'],
    ['请手动引用已保存的文件。', '請手動引用已儲存的檔案。', 'Attach the saved file manually.'],
    ['触发阈值', '觸發閾值', 'Threshold'],
    ['粘贴纯文本达到该字符数时自动转为 .txt 附件。', '貼上純文本達到該字符數時自動轉為 .txt 附件。', 'Convert pasted plain text to a .txt attachment at or above this character count.'],
    ['1000 字符', '1000 字符', '1,000 chars'],
    ['2000 字符', '2000 字符', '2,000 chars'],
    ['4000 字符', '4000 字符', '4,000 chars'],
    ['8000 字符', '8000 字符', '8,000 chars']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('v2.18.0 Powertools Subagents and Full-Screen Workspace strings localize cleanly across all 12 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['子智能体 (Powertools)', '子智能體 (Powertools)', 'Subagents (Powertools)'],
    ['开启后允许通过官方 MCP 将本地代码库读写、测试与审查任务委派给本机 Codex 或自定义供应商模型，默认关闭。', '開啟後允許透過官方 MCP 將本機程式碼庫讀寫、測試與審查任務委派給本機 Codex 或自訂供應商模型，預設關閉。', 'Allow delegating local repository read/write, test, and review tasks to local Codex or custom provider models via official MCP; disabled by default.'],
    ['执行模型', '執行模型', 'Execution model'],
    ['工作区权限', '工作區權限', 'Workspace permission'],
    ['仅读取、搜索与审查，不修改文件。', '僅讀取、搜尋與審查，不修改檔案。', 'Read, search, and review only; never modifies files.'],
    ['允许在工作区内读写文件，不运行命令。', '允許在工作區內讀寫檔案，不執行命令。', 'Allow reading and editing workspace files without running commands.'],
    ['允许修改工作区代码并运行终端命令。', '允許修改工作區程式碼並執行終端命令。', 'Allow editing workspace code and running terminal commands.'],
    ['收起子智能体', '收起子智能體', 'Show fewer subagents'],
    ['返回对话', '返回對話', 'Back to chat'],
    ['完整管理页', '完整管理頁', 'Full dashboard'],
    ['清空已完成', '清空已完成', 'Clear completed'],
    ['只读', '唯讀', 'Read-only'],
    ['编辑代码', '編輯程式碼', 'Edit code'],
    ['编辑与命令', '編輯與命令', 'Edit & run'],
    ['切换子智能体', '切換子智能體', 'Switch subagent'],
    ['展开全屏', '展開全螢幕', 'Expand full screen'],
    ['收起到侧栏', '收起到側邊欄', 'Dock to side pane'],
    ['关闭面板', '關閉面板', 'Close pane'],
    ['拖动调整宽度', '拖曳調整寬度', 'Drag to resize'],
    ['参数', '參數', 'Arguments'],
    ['正在执行…', '正在執行…', 'Running…'],
    ['向子智能体发消息…', '向子智能體發訊息…', 'Message subagent…'],
    ['发送中…', '傳送中…', 'Sending…'],
    ['发送失败', '傳送失敗', 'Failed to send message'],
    ['暂无子智能体运行记录', '暫無子智能體執行記錄', 'No subagent runs yet'],
    ['在对话中委派外部子智能体任务后，进度、思考过程与文件更改将在此实时展示。', '在對話中委派外部子智能體任務後，進度、思考過程與檔案更改將在此實時展示。', 'Once a subagent task is delegated from a conversation, live progress, thinking, and file changes will appear here.'],
    ['推理强度', '推理強度', 'Reasoning effort'],
    ['模型默认', '模型預設', 'Model default'],
    ['本机 Codex', '本機 Codex', 'Local Codex'],
    ['Codex 默认', 'Codex 預設', 'Codex default'],
    ['复制终端接管命令', '複製終端接管命令', 'Copy resume command'],
    ['刷新模型目录', '重新整理模型目錄', 'Refresh model catalog'],
    ['缓存复用', '快取複用', 'Cache reuse'],
    ['累计输入', '累計輸入', 'Total input'],
    ['累计输出', '累計輸出', 'Total output'],
    ['生成速度', '生成速度', 'Generation speed'],
    ['总用时', '總用時', 'Total time']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  const obsoleteKeys = [
    'ChatGPT Plan',
    'ChatGPT subscription sign-in',
    'Sign in with ChatGPT',
    'External subagent collaboration',
    'On demand',
    'Prefer external',
    'Local CLIs',
    'Re-detect local CLIs',
    'Low effort',
    'Medium effort',
    'High effort',
    'XHigh effort',
    'Codex model override (optional)',
    'Leave blank to follow config.toml',
    'External Runs',
    'Clear history',
    'Default worker target',
    'Blind parallel review targets',
    'Live external workers',
    'Read-only research & review',
    'Allow editing workspace code',
    'Allow code edits & running commands'
  ];

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    for (const obsolete of obsoleteKeys) {
      assert.equal(Object.hasOwn(pack.uiEntries, obsolete), false, `${lang}: obsolete key ${obsolete} must be removed`);
    }
  }
});

test('Wave 5 (v2.18.1 / PR #162/#166/#167/#168/#171/#172/#175) UI strings and dynamic templates localize cleanly across all 12 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const staticPairs = [
    ['完整视图', '完整檢視', 'Full view'],
    ['项目用量统计', '專案用量統計', 'Project usage'],
    ['未归属项目', '未歸屬專案', 'Unassigned'],
    ['返回全部项目', '返回全部專案', 'Back to all projects'],
    ['会话', '會話', 'Sessions'],
    ['次', '次', 'req'],
    ['当前 SSH 主机', '目前 SSH 主機', 'this SSH host'],
    ['正在切换并重连…', '正在切換並重連…', 'Switching & reconnecting…'],
    ['当前或后台仍有会话正在执行，添加账号完成后的远端重启与重连会中断进行中的生成。建议等待完成或先停止后再添加。', '目前或背景仍有會話正在執行，新增帳號完成後的遠端重啟與重連會中斷進行中的生成。建議等待完成或先停止後再新增。', 'An active or background conversation is still running. Reconnecting after sign-in will interrupt in-progress generation.'],
    ['远端账号凭据已切换，请重新连接或重开当前 SSH 窗口生效。', '遠端帳號憑證已切換，請重新連接或重開目前 SSH 視窗生效。', 'Remote credentials switched. Please reconnect or reopen this SSH window to apply.'],
    ['新远端账号凭据已保存，请重新连接或重开当前 SSH 窗口生效。', '新遠端帳號憑證已儲存，請重新連接或重開目前 SSH 視窗生效。', 'New remote account credential saved. Please reconnect or reopen this SSH window to apply.'],
    ['当前 SSH 远端主机不支持文件型凭据切换，上方仅展示当前远端登录账号的实时额度。', '目前 SSH 遠端主機不支援檔案型憑證切換，上方僅展示目前遠端登入帳號的實時額度。', 'Remote multi-account switching is unavailable on this SSH host; only the active remote account quota is shown above.'],
    ['当前远端账号 5 小时或周限额用尽时，自动切换到剩余额度最充足的已启用远端账号并重连 SSH 窗口', '目前遠端帳號 5 小時或週限額用盡時，自動切換到剩餘額度最充足的已啟用遠端帳號並重連 SSH 視窗', 'Auto-switch to the best enabled remote account and reconnect this SSH window when quota runs out'],
    ['远端账号凭证已切换，请重连 SSH 窗口', '遠端帳號憑證已切換，請重連 SSH 視窗', 'Remote account switched; reconnect required'],
    ['请重新连接或重开当前 SSH 窗口使新账号生效。', '請重新連接或重開目前 SSH 視窗使新帳號生效。', 'Please reconnect or reopen this SSH window for the new account to take effect.'],
    ['已在桌面创建 Antigravity (Powertools).lnk，双击即可直接启动并应用当前代理配置。', '已在桌面建立 Antigravity (Powertools).lnk，雙擊即可直接啟動並應用目前代理配置。', 'Created Antigravity (Powertools).lnk on your Desktop. Double-click to launch directly with your proxy settings.'],
    ['创建桌面快捷方式失败，请确认已安装 Antigravity 与 Node.js。', '建立桌面捷徑失敗，請確認已安裝 Antigravity 與 Node.js。', 'Failed to create desktop shortcut. Ensure Antigravity and Node.js are installed.'],
    ['已删除桌面快捷方式 Antigravity (Powertools).lnk。', '已刪除桌面捷徑 Antigravity (Powertools).lnk。', 'Deleted desktop shortcut Antigravity (Powertools).lnk.'],
    ['删除桌面快捷方式失败。', '刪除桌面捷徑失敗。', 'Failed to delete desktop shortcut.'],
    ['无法在文件资源管理器中定位快捷方式。', '無法在檔案總管中定位捷徑。', 'Could not reveal shortcut in File Explorer.'],
    ['已复制直启命令，可用于终端或自定义快捷方式。', '已複製直啟命令，可用於終端或自訂捷徑。', 'Launch command copied for Terminal or custom shortcuts.'],
    ['Windows 一次直启快捷方式', 'Windows 一次直啟捷徑', 'Windows direct-launch shortcut'],
    ['在桌面创建 Antigravity (Powertools).lnk，双击一次直启并直接带入独立代理与调试端口，避免无 TUN 冷启动后再重启。', '在桌面建立 Antigravity (Powertools).lnk，雙擊一次直啟並直接帶入獨立代理與除錯端口，避免無 TUN 冷啟動後再重啟。', 'Create Antigravity (Powertools).lnk on your Desktop to launch directly with application proxy and debug flags in one step, avoiding a cold-start relaunch without TUN.'],
    ['创建桌面快捷方式', '建立桌面捷徑', 'Create desktop shortcut'],
    ['在资源管理器中显示', '在檔案總管中顯示', 'Show in Explorer'],
    ['删除快捷方式', '刪除捷徑', 'Delete shortcut'],
    ['未读', '未讀', 'Unread'],
    ['未读 / 进行中', '未讀 / 進行中', 'Unread / Running'],
    ['在顶部分组保留未读会话', '在頂部分組保留未讀會話', 'Keep unread chats in top group'],
    ['后台完成尚未查看或手动标记未读的会话会留在顶部分组，查看已读后自动移出。', '背景完成尚未查看或手動標記未讀的會話會留在頂部分組，查看已讀後自動移出。', 'Keep finished unread or manually marked-unread chats in the top group until viewed.'],
    ['调整监控分组高度', '調整監控分組高度', 'Resize monitor group height'],
    ['拖拽调整高度，双击恢复默认', '拖曳調整高度，雙擊恢復預設', 'Drag to resize height; double-click to reset'],
    ['自动允许权限审批', '自動允許權限審批', 'Auto-allow permission prompts'],
    ['默认关闭。开启后自动放行命令与子智能体的权限审批弹窗（不会误点普通问答或全局永久授权）。', '預設關閉。開啟後自動放行命令與子智能體的權限審批彈窗（不會誤點普通問答或全局永久授權）。', 'Disabled by default. Automatically approves command and subagent permission prompts without clicking normal questions or global rules.'],
    ['默认允许范围', '預設允許範圍', 'Default allow scope'],
    ['选择自动允许时优先选中的授权范围；当前弹窗无会话级选项时自动回退到仅本次允许。', '選擇自動允許時優先選中的授權範圍；目前彈窗無會話級選項時自動回退到僅本次允許。', 'Choose which approval scope to pick first; falls back to Allow this time when no conversation option exists.'],
    ['仅本次允许（推荐）', '僅本次允許（推薦）', 'Allow this time (recommended)'],
    ['本会话始终允许', '本會話始終允許', 'Always allow in conversation'],
    ['仅在 Turbo 模式下生效', '僅在 Turbo 模式下生效', 'Only in Turbo mode'],
    ['开启后仅当当前会话处于 Turbo 模式时自动允许；关闭后所有权限模式均会自动允许。', '開啟後僅當目前會話處於 Turbo 模式時自動允許；關閉後所有權限模式均會自動允許。', 'Only auto-allow while the active conversation is in Turbo mode; turn off to auto-allow in all modes.'],
    ['新会话标题自动翻译', '新會話標題自動翻譯', 'Auto-translate new conversation titles'],
    ['默认关闭。开启后将后续新建会话自动生成的外语标题翻译为目标语言（默认跟随界面语言）并直接重命名，不影响已有历史会话，也不占用本地缓存。', '預設關閉。開啟後將後續新增會話自動生成的外語標題翻譯為目標語言（預設跟隨介面語言）並直接重新命名，不影響已有歷史會話，也不佔用本機快取。', 'Disabled by default. Translates auto-generated non-target-language titles of newly created conversations into the target language (follows UI language by default) and renames them directly, without modifying existing conversations or using the local cache.']
  ];

  const dynamicSamples = [
    ['展开全部 12 个项目', '展開全部 12 個專案', 'Show all 12 projects', ['12']],
    ['切换会停止远端 prod-box 上共享这份凭据的 language_server，其他共享凭据的 SSH 窗口也可能中断。凭据更新后会尝试重连当前窗口，聊天记录会保留。', '切換會停止遠端 prod-box 上共享這份憑證的 language_server，其他共享憑證的 SSH 視窗也可能中斷。憑證更新後會嘗試重連目前視窗，聊天記錄會保留。', 'Switching stops language servers that share this credential on prod-box and can interrupt their SSH windows. After updating the credential, Powertools will try to reconnect this window. Chats are preserved.', ['prod-box']],
    ['将先在本机系统凭据管理器中加密备份远端主机（prod-box）当前账号的登录状态，随后拉起 Antigravity 官方 Google 登录流程。登录完成后会重启远端 language_server 并重连当前 SSH 窗口生效，与本机账号完全隔离。', '將先在本機系統憑證管理器中加密備份遠端主機（prod-box）目前帳號的登入狀態，隨後拉起 Antigravity 官方 Google 登入流程。登入完成後會重啟遠端 language_server 並重連目前 SSH 視窗生效，與本機帳號完全隔離。', 'Your current remote credential for prod-box will be backed up encrypted in your local OS keyring first, then Antigravity will open the official Google sign-in flow. Afterward, the remote language_server restarts and this SSH window reconnects cleanly, isolated from local accounts.', ['prod-box']],
    ['远端凭据已切换至 alice@example.com，请重新连接或重开当前 SSH 窗口生效', '遠端憑證已切換至 alice@example.com，請重新連接或重開目前 SSH 視窗生效', 'Remote credentials switched to alice@example.com. Please reconnect or reopen this SSH window to apply.', ['alice@example.com']],
    ['远端凭据已切换至 alice@example.com，正在重连 SSH 窗口生效', '遠端憑證已切換至 alice@example.com，正在重連 SSH 視窗生效', 'Remote credentials switched to alice@example.com. Reconnecting SSH window.', ['alice@example.com']],
    ['已保存远端账号 alice@example.com，请重新连接或重开当前 SSH 窗口生效', '已儲存遠端帳號 alice@example.com，請重新連接或重開目前 SSH 視窗生效', 'Saved remote account alice@example.com. Please reconnect or reopen this SSH window to apply.', ['alice@example.com']],
    ['已保存远端账号 alice@example.com，正在重连 SSH 窗口生效', '已儲存遠端帳號 alice@example.com，正在重連 SSH 視窗生效', 'Saved remote account alice@example.com. Reconnecting SSH window.', ['alice@example.com']],
    ['本步输入缓存复用 80%，新增 20%', '本步輸入快取複用 80%，新增 20%', 'Step input: 80% cached, 20% new', ['80%', '20%']]
  ];

  // Verify zh-TW terminology and simplified glyph cleanup (including 别 -> 別)
  assert.equal(toZhTw('识别粘贴的 SSH 命令'), '識別貼上的 SSH 命令');
  assert.doesNotMatch(readFileSync('lib/zh-tw.mjs', 'utf8'), forbiddenDot);
  assert.doesNotMatch(readFileSync('tests/i18n.test.mjs', 'utf8'), forbiddenDot);

  for (const [zh, tw, en] of staticPairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }
  for (const [zh, tw, en] of dynamicSamples) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of staticPairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      if (!(lang === 'fr' && en === 'Sessions')) {
        assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      }
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    for (const [zh, , en, tokens] of dynamicSamples) {
      const rendered = uiText(zh, en, lang);
      assert.notEqual(rendered, en, `${lang}: raw English leak for ${en}`);
      for (const token of tokens) {
        assert.ok(rendered.includes(token), `${lang}: missing ${token} in ${rendered}`);
      }
      assert.doesNotMatch(rendered, /\$\d/, `${lang}: raw placeholder in ${rendered}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${rendered}`);
    }
    if (lang === 'ru') {
      assert.equal(uiText('展开全部 12 个项目', 'Show all 12 projects', 'ru'), 'Показать все 12 проектов');
      assert.equal(uiText('展开全部 22 个项目', 'Show all 22 projects', 'ru'), 'Показать все 22 проекта');
    }
  }
});

test('PR #187 Custom CSS editor and recovery hint localize cleanly across all 12 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['自定义样式 (CSS)', '自訂樣式 (CSS)', 'Custom CSS'],
    ['通过本地 custom.css 自定义界面，更新不覆盖、自动热生效。', '通過本機 custom.css 自訂介面，更新不覆蓋、自動熱生效。', 'Customize UI via local custom.css; preserved on updates and hot-reloaded.'],
    ['启用自定义样式', '啟用自訂樣式', 'Enable custom CSS'],
    ['复制 Agent 提示词', '複製 Agent 提示詞', 'Copy Agent prompt'],
    ['自定义样式编辑器', '自訂樣式編輯器', 'Custom CSS editor'],
    ['保存自定义样式失败', '儲存自訂樣式失敗', 'Failed to save custom CSS'],
    ['未保存', '未儲存', 'Unsaved'],
    ['已保存', '已儲存', 'Saved'],
    [
      '/* 示例：隐藏侧栏会话行悬停时的归档按钮（三点更多菜单保留） */\n.agy-row-actions [data-testid="conversation-archive-button"] {\n  display: none !important;\n}',
      '/* 示例：隱藏側邊欄會話行懸停時的歸檔按鈕（三點更多選單保留） */\n.agy-row-actions [data-testid="conversation-archive-button"] {\n  display: none !important;\n}',
      '/* Example: hide the sidebar row hover archive button (kept in the more menu) */\n.agy-row-actions [data-testid="conversation-archive-button"] {\n  display: none !important;\n}'
    ]
  ];

  assert.equal(toZhTw('请帮我通过编辑气泡样式，约 4 秒生效且不遮挡按钮'), '請幫我透過編輯氣泡樣式，約 4 秒生效且不遮擋按鈕');
  assert.doesNotMatch(readFileSync('lib/zh-tw.mjs', 'utf8'), forbiddenDot);

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Beta Settings tab group headings localize cleanly across all 12 languages and never duplicate toggle labels', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const groupPairs = [
    ['翻译', '翻譯', 'Translation'],
    ['辅助与代理', '輔助與代理', 'Assistance & agents']
  ];
  const togglePairs = [
    ['思维过程翻译', 'Thinking translation'],
    ['新会话标题自动翻译', 'Auto-translate new conversation titles'],
    ['输入框意图预测', 'Composer intent prediction'],
    ['子智能体 (Powertools)', 'Subagents (Powertools)']
  ];

  for (const [zh, tw, en] of groupPairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack || null;
    const headings = groupPairs.map(([zh, , en]) => uiText(zh, en, lang));
    const toggles = togglePairs.map(([zh, en]) => uiText(zh, en, lang));
    assert.equal(new Set(headings).size, headings.length, `${lang}: duplicate Beta group headings`);
    for (const h of headings) {
      assert.ok(h && h.trim(), `${lang}: empty Beta group heading`);
      assert.doesNotMatch(h, forbiddenDot, `${lang}: forbidden dot in Beta heading ${h}`);
      assert.equal(toggles.includes(h), false, `${lang}: Beta heading "${h}" duplicates a toggle label`);
    }
    if (pack) {
      for (const [, , en] of groupPairs) {
        assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
        assert.notEqual(pack.uiEntries[en], en, `${lang}: untranslated ${en}`);
      }
    }
  }
});

test('Issue #205 progressOrb toggle strings localize cleanly across all 12 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['显示 3D 状态球', '顯示 3D 狀態球', 'Show 3D status orb'],
    [
      '开启后在任务进度卡片标题旁显示 3D 粒子状态球；关闭可进一步节省图形资源。',
      '開啟後在任務進度卡片標題旁顯示 3D 粒子狀態球；關閉可進一步節省圖形資源。',
      'Show the 3D particle status orb next to the Task Progress header; turn off to save GPU/CPU resources.'
    ]
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Custom CSS preset template labels and feedback localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['主题', '主題', 'Theme'],
    ['默认', '預設', 'Default'],
    ['暖纸书卷', '暖紙書卷', 'Warm paper'],
    ['莫兰迪矿物', '莫蘭迪礦物', 'Morandi mineral'],
    ['像素三玩偶', '像素三玩偶', 'Pixel Mascots'],
    ['复制路径', '複製路徑', 'Copy path'],
    ['复制 Agent 提示词', '複製 Agent 提示詞', 'Copy Agent prompt'],
    ['+ 新建', '+ 新增', '+ New'],
    ['创建', '建立', 'Create'],
    ['取消', '取消', 'Cancel'],
    ['主题名称', '主題名稱', 'Theme name'],
    ['还原预设', '還原預設', 'Reset preset'],
    ['删除', '刪除', 'Delete'],
    ['确认删除', '確認刪除', 'Confirm delete'],
    ['已修改', '已修改', 'Modified'],
    ['创建主题失败', '建立主題失敗', 'Failed to create theme'],
    ['删除主题失败', '刪除主題失敗', 'Failed to delete theme'],
    ['还原预设失败', '還原預設失敗', 'Failed to reset preset'],
    ['已保存', '已儲存', 'Saved']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      const expected = pack.uiEntries[en] ?? pack.entries[en];
      assert.ok(expected?.trim(), `${lang}: missing translation for ${en}`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, expected, `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Update channel selector strings localize cleanly across all 12 languages with zh-TW parity and zero forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['更新渠道', '更新渠道', 'Update channel', true],
    [
      '稳定版仅推送正式发布版本；测试版 (Beta) 可提前体验预发布版本，切回稳定版不会强制降级。',
      '穩定版僅推送正式發布版本；測試版 (Beta) 可提前體驗預發布版本，切回穩定版不會強制降級。',
      'Stable receives official releases only; Beta receives pre-releases early. Switching back to Stable will not downgrade.',
      true
    ],
    ['稳定版 (Stable)', '穩定版 (Stable)', 'Stable', false],
    ['测试版 (Beta)', '測試版 (Beta)', 'Beta', false]
  ];

  assert.equal(toZhTw('稳定版 (Stable)'), '穩定版 (Stable)');
  assert.equal(toZhTw('测试版 (Beta)'), '測試版 (Beta)');
  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en, mustDifferFromEn] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      if (mustDifferFromEn) assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Model statistics Avg TTFT column header localizes cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  assert.equal(uiText('平均首字', 'Avg TTFT', 'zh-CN'), '平均首字');
  assert.equal(uiText('平均首字', 'Avg TTFT', 'zh-TW'), '平均首字');
  assert.equal(uiText('平均首字', 'Avg TTFT', 'en'), 'Avg TTFT');
  assert.equal(packLanguages.length, 10);
  assert.ok(packLanguages.includes('th'));

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    assert.ok(Object.hasOwn(pack.uiEntries, 'Avg TTFT') && pack.uiEntries['Avg TTFT']?.trim(), `${lang}: missing uiEntries[Avg TTFT]`);
    const rendered = uiText('平均首字', 'Avg TTFT', lang);
    assert.equal(rendered, pack.uiEntries['Avg TTFT'], `${lang}: uiText mismatch for Avg TTFT`);
    assert.notEqual(rendered, 'Avg TTFT', `${lang}: untranslated Avg TTFT`);
    assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in Avg TTFT`);
  }

  ctx.__agyLocalePack = getLocalePack('th');
  assert.equal(uiText('平均首字', 'Avg TTFT', 'th'), 'TTFT เฉลี่ย');
});

test('Issue #276 Overview quota and request count labels are localized without middle dots', () => {
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({ document: doc, NodeFilter: { SHOW_TEXT: 4 }, MutationObserver: class { observe() {} disconnect() {} }, __agyToZhTw: toZhTw });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const { uiText, t } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const pairs = [
    ['本轮周限额已过重置时间，待刷新最新周期', '本輪週限額已過重置時間，待重新整理最新週期', 'Weekly reset time passed; awaiting latest quota refresh'],
    ['重试错误', '重試錯誤', 'Retry errors']
  ];
  assert.equal(packLanguages.length, 10);
  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(tw, toZhTw(zh));
    assert.equal(uiText(zh, en, 'en'), en);
    for (const value of [zh, tw, en]) assert.doesNotMatch(value, forbiddenDot);
    for (const language of packLanguages) {
      const pack = getLocalePack(language);
      ctx.__agyLocalePack = pack;
      const translated = uiText(zh, en, language);
      assert.equal(translated, pack.uiEntries[en], language);
      assert.notEqual(translated, en, language);
      assert.doesNotMatch(translated, forbiddenDot, language);
      const recorded = t('已记录', language);
      assert.notEqual(recorded, 'Recorded', language);
      assert.notEqual(recorded, '已记录', language);
      assert.doesNotMatch(recorded, forbiddenDot, language);
    }
  }
});

test('Issue #237 Shared quota pool toggle strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    [
      '共享同一额度池（家庭组）',
      '共享同一額度池（家庭組）',
      'Shared quota pool (Family Group)'
    ],
    [
      '默认关闭。多设备同步的不同账号共用同一家庭组额度时开启，将同步请求合并计入当前 5h 与周额度估算及概览默认视图。',
      '預設關閉。多裝置同步的不同帳號共用同一家庭組額度時開啟，將同步請求合併計入目前 5h 與週額度估算及概覽預設檢視。',
      'Off by default. Enable when synced devices use different accounts sharing one family quota pool, merging synced requests into 5h/weekly quota estimates and Overview.'
    ]
  ];

  assert.equal(toZhTw('合并'), '合併');
  assert.equal(packLanguages.length, 10);
  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Manual OAuth authorization code fallback login strings localize cleanly across all 13 languages (#195)', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    [
      '若在 WSL2、远端环境或浏览器回调 localhost 失败，可改用一次性授权码登录。',
      '若在 WSL2、遠端環境或瀏覽器回呼 localhost 失敗，可改用一次性授權碼登入。',
      'If localhost callback fails in WSL2, remote environments, or your browser, switch to a one-time authorization code.'
    ],
    ['正在切换模式…', '正在切換模式…', 'Switching mode…'],
    ['改用授权码登录', '改用授權碼登入', 'Use authorization code'],
    [
      '切换授权码登录失败，请重试或重新发起登录。',
      '切換授權碼登入失敗，請重試或重新發起登录。'.replace('登录', '登入'),
      'Failed to switch to authorization code sign-in. Please try again or restart sign-in.'
    ],
    ['授权码登录链接', '授權碼登入連結', 'Authorization code link'],
    ['打开授权页', '開啟授權頁', 'Open auth page'],
    ['复制授权链接', '複製授權連結', 'Copy auth link'],
    [
      '请通过上方新链接完成 Google 登录，并在完成页复制一次性授权码。',
      '請透過上方新連結完成 Google 登入，並在完成頁複製一次性授權碼。',
      'Complete Google sign-in via the new link above, then copy the one-time authorization code shown on the completion page.'
    ],
    ['一次性授权码', '一次性授權碼', 'One-time authorization code'],
    ['粘贴一次性授权码或回调链接', '貼上一次性授權碼或回呼連結', 'Paste authorization code or callback URL'],
    ['提交授权码', '提交授權碼', 'Submit code'],
    [
      '授权码无效或已过期，请重新复制后再试。',
      '授權碼無效或已過期，請重新複製後再試。',
      'Invalid or expired authorization code. Copy a new code and try again.'
    ],
    [
      '授权码校验通过，正在完成登录并同步账号…',
      '授權碼校驗通過，正在完成登入並同步帳號…',
      'Authorization code accepted. Completing sign-in and syncing account…'
    ],
    ['等待授权码验证…', '等待授權碼驗證…', 'Waiting for authorization code…']
  ];
  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});
test('Issue #208 CLI usage source and hardened PR #196 prompt enhancer strings localize cleanly across all 12 languages', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['全部来源', '全部來源', 'All sources', true],
    ['Antigravity 桌面端', 'Antigravity 桌面端', 'Antigravity Desktop App', true],
    ['Antigravity CLI 终端', 'Antigravity CLI 終端', 'Antigravity CLI', false],
    ['合并统计 Antigravity CLI 用量', '合併統計 Antigravity CLI 用量', 'Merge Antigravity CLI usage', true],
    [
      '默认开启。桌面端与 agy CLI 默认共用同一 Google 账号配额，建议仅在两端登录不同账号时关闭。',
      '預設開啟。桌面端與 agy CLI 預設共用同一 Google 帳號配額，建議僅在兩端登入不同帳號時關閉。',
      'Enabled by default. Desktop and agy CLI share the same Google account quota; turn off only if they use different accounts.',
      true
    ],
    ['提示词增强模型', '提示詞增強模型', 'Prompt enhancement model', true],
    [
      '点击输入框一键增强按钮改写草稿时选用，默认跟随默认模型。',
      '點擊輸入框一鍵增強按鈕改寫草稿時選用，預設跟隨預設模型。',
      'Used when enhancing composer prompts; follows Default model when unset.',
      true
    ],
    ['输入框提示词增强', '輸入框提示詞增強', 'Prompt enhancement', true],
    ['注入项目规则与工作区上下文', '注入專案規則與工作區上下文', 'Include project rules & workspace context', true],
    ['包含最近 2 轮对话上下文', '包含最近 2 輪對話上下文', 'Include the last 2 turns', true],
    ['同时读取用户级全局规则', '同時讀取使用者級全局規則', 'Also read user global rules', true],
    ['自定义改写偏好（可选）', '自訂改寫偏好（可選）', 'Custom rewrite instructions (optional)', true],
    [
      '默认关闭。开启后在发送按钮旁显示一键增强按钮（Alt+Shift+E），结合项目规则与工作区上下文原地改写草稿并支持一键还原；需在下方配置自定义 AI 模型。',
      '預設關閉。開啟後在傳送按鈕旁顯示一鍵增強按鈕（Alt+Shift+E），結合專案規則與工作區上下文原地改寫草稿並支援一鍵還原；需在下方配置自訂 AI 模型。',
      'Disabled by default. Adds an Enhance button (Alt+Shift+E) next to Send to rewrite your draft in place with rules and context plus one-click Restore; requires a custom AI model below.',
      true
    ],
    [
      '默认开启。自动读取脱敏截断后的项目根规则文件（AGENTS.md / CLAUDE.md / GEMINI.md）、目录结构、技术栈与 Git 变更路径。',
      '預設開啟。自動讀取脫敏截斷後的專案根規則檔案（AGENTS.md / CLAUDE.md / GEMINI.md）、目錄結構、技術棧與 Git 變更路徑。',
      'Enabled by default. Includes redacted, length-capped root rule files (AGENTS.md / CLAUDE.md / GEMINI.md), directory layout, tech stack, and Git status paths.',
      true
    ],
    [
      '默认关闭。开启后在改写草稿时附带当前会话最近 2 轮问答摘要（自动脱敏并限制长度）。',
      '預設關閉。開啟後在改寫草稿時附帶目前會話最近 2 輪問答摘要（自動脫敏並限制長度）。',
      'Disabled by default. Includes a redacted, length-capped summary of the last 2 conversation turns when rewriting your draft.',
      true
    ],
    [
      '默认关闭。开启后额外读取 ~/.gemini、~/.claude、~/.agents、~/.codex 下的个人全局规则（自动脱敏并限制长度）。',
      '預設關閉。開啟後額外讀取 ~/.gemini、~/.claude、~/.agents、~/.codex 下的個人全局規則（自動脫敏並限制長度）。',
      'Disabled by default. Also reads redacted, length-capped personal global rules under ~/.gemini, ~/.claude, ~/.agents, and ~/.codex.',
      true
    ],
    [
      '例如保留英文技术术语、复杂任务按目标 / 约束 / 验证分段等，留空使用默认策略。',
      '例如保留英文技術術語、複雜任務按目標 / 約束 / 驗證分段等，留空使用預設原則。',
      'E.g., keep technical terms in English or structure complex tasks into goal, constraints, and verification; leave empty for default.',
      true
    ],
    ['输入自定义改写要求（最多 1000 字）…', '輸入自訂改寫要求（最多 1000 字）…', 'Enter custom rewrite preferences (up to 1000 chars)…', true],
    ['保存偏好', '儲存偏好', 'Save instructions', true],
    ['请先在 Powertools 高级功能中配置自定义 AI 模型', '請先在 Powertools 進階功能中配置自訂 AI 模型', 'First, set up a custom AI model under Powertools Settings → Advanced.', true],
    ['提示词增强失败', '提示詞增強失敗', 'Prompt enhancement failed', true],
    ['模型未返回有效结果', '模型未返回有效結果', 'Model returned an empty result', true],
    ['无法将增强结果写入输入框', '無法將增強結果寫入輸入框', 'Could not update the draft', true],
    ['无法还原原始提示词', '無法還原原始提示詞', 'Could not restore the original prompt', true],
    ['正在优化提示词…（再次点击取消）', '正在優化提示詞…（再次點擊取消）', 'Enhancing prompt… (click to cancel)', true],
    ['回复生成中，暂不可增强', '回覆生成中，暫不可增強', 'Wait for the response to finish', true],
    ['输入提示词后可一键增强（Alt+Shift+E）', '輸入提示詞後可一鍵增強（Alt+Shift+E）', 'Type a prompt to enhance (Alt+Shift+E)', true],
    ['增强提示词（结合规则与项目上下文，Alt+Shift+E）', '增強提示詞（結合規則與專案上下文，Alt+Shift+E）', 'Enhance prompt (with rules & workspace context, Alt+Shift+E)', true],
    ['还原优化前的原始提示词', '還原優化前的原始提示詞', 'Restore original prompt before enhancement', true]
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en, mustDifferFromEn] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      if (mustDifferFromEn) assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('PR #164 Office Preview UI, Settings, context menu, and Sidecar messages localize cleanly across all 12 languages', async () => {
  const { OFFICE_SIDECAR_MESSAGES, renderOfficePreviewHtml } = await import('../lib/sidecar-office-ui.mjs');
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const ctx = vm.createContext({
    document: { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyLocalePack: null
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const { uiText } = ctx.__agyI18n;

  const extraPairs = [
    ['Office 文档', 'Office 文檔', 'Office document'],
    ['检测到文档更新，已刷新预览', '檢測到文檔更新，已重新整理預覽', 'Document updated, preview reloaded'],
    ['已引用文件并复制选中内容', '已引用檔案並複製選中內容', 'Attached & copied excerpt'],
    ['引用到输入框失败', '引用到輸入框失敗', 'Failed to attach'],
    ['搜索…', '搜尋…', 'Search…'],
    ['清除搜索', '清除搜尋', 'Clear'],
    ['立即刷新', '立即重新整理', 'Reload'],
    ['Office 文档预览', 'Office 文檔預覽', 'Office preview'],
    ['预览表格', '預覽表格', 'Preview spreadsheet'],
    ['预览文档', '預覽文檔', 'Preview document'],
    ['DOCX 渲染模块未就绪', 'DOCX 渲染模組未就緒', 'DOCX renderer not ready'],
    [
      '在 Antigravity 文件标签页中预览表格（.xlsx、.csv、.tsv）和 Word 文档（.docx）。',
      '在 Antigravity 檔案分頁中預覽表格（.xlsx、.csv、.tsv）和 Word 文檔（.docx）。',
      'Preview spreadsheets (.xlsx, .csv, .tsv) and Word documents (.docx) in Antigravity file tabs.'
    ]
  ];

  for (const [zh, tw, en] of extraPairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  const allOfficeKeys = [
    ...Object.values(OFFICE_SIDECAR_MESSAGES),
    ...extraPairs.map(([, , en]) => en)
  ];

  const getSidecarCopy = language => {
    const html = renderOfficePreviewHtml({ version: '2.20.0-beta.1', language });
    const match = html.match(/const T = (\{[^\n]+\});/);
    assert.ok(match, `${language}: missing copy payload in sidecar HTML`);
    const copy = JSON.parse(match[1]);
    for (const val of Object.values(copy)) {
      assert.doesNotMatch(val, forbiddenDot, `${language}: forbidden dot in rendered sidecar copy`);
    }
    return copy;
  };

  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const en of allOfficeKeys) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing Office uiEntries[${en}]`);
      assert.doesNotMatch(pack.uiEntries[en], forbiddenDot, `${lang}: forbidden dot in Office uiEntries[${en}]`);
    }
    for (const [zh, , en] of extraPairs) {
      assert.equal(uiText(zh, en, lang), pack.uiEntries[en], `${lang}: native Office translation for ${en}`);
    }

    const copy = getSidecarCopy(lang);
    for (const [key, en] of Object.entries(OFFICE_SIDECAR_MESSAGES)) {
      assert.equal(copy[key], pack.uiEntries[en], `${lang}: sidecar Office translation for ${en}`);
      assert.notEqual(copy[key], en, `${lang}: untranslated ${en}`);
    }
    assert.match(copy.noFiles, /\.xlsx \/ \.csv \/ \.tsv \/ \.docx/);
  }

  for (const [lang, title, noFiles] of [
    ['zh-CN', 'Office 预览', '当前工作区暂无 .xlsx / .csv / .tsv / .docx 文件。'],
    ['zh-TW', 'Office 預覽', '目前工作區暫無 .xlsx / .csv / .tsv / .docx 檔案。'],
    ['en', 'Office Preview', 'No .xlsx / .csv / .tsv / .docx files found in the active workspace.']
  ]) {
    const copy = getSidecarCopy(lang);
    assert.equal(copy.title, title);
    assert.equal(copy.noFiles, noFiles);
  }
});

test('PR #216 sidebar title context and Issue #218 thinking/MCP collapse strings localize cleanly across all 12 languages', () => {
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const ctx = vm.createContext({
    document: { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyLocalePack: null
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const { uiText } = ctx.__agyI18n;

  const pairs = [
    [
      '侧栏标题显示创建日期',
      '側邊欄標題顯示建立日期',
      'Show creation date in sidebar titles'
    ],
    [
      '在侧栏会话标题前显示轻量 MM-DD 创建日期（仅在未分组且无原生项目副标题时附带项目名），保留原始标题。',
      '在側邊欄會話標題前顯示輕量 MM-DD 建立日期（僅在未分組且無原生專案副標題時附帶專案名），保留原始標題。',
      'Show a subtle MM-DD creation date before sidebar titles (appending the project name only when ungrouped without a native project subtitle), keeping saved titles unchanged.'
    ],
    [
      '主对话思考块默认展开',
      '主對話思考塊預設展開',
      'Auto-expand thinking blocks'
    ],
    [
      '默认关闭。开启后在主对话中保持思考块展开，思考完成后也不自动收起；手动收起后保持你的选择。',
      '預設關閉。開啟後在主對話中保持思考塊展開，思考完成後也不自動收起；手動收起後保持你的選擇。',
      'Disabled by default. Keeps thinking blocks expanded in the main conversation during and after generation unless you manually collapse them.'
    ],
    [
      'MCP 工具卡片完成后自动收起',
      'MCP 工具卡片完成後自動收起',
      'Auto-collapse finished MCP tool cards'
    ],
    [
      '默认关闭。开启后在所有 MCP 工具卡片（含第三方 MCP 与 Powertools 子智能体 MCP）执行完成后自动收起；运行中、等待确认、出错或手动展开的卡片不会收起。',
      '預設關閉。開啟後在所有 MCP 工具卡片（含第三方 MCP 與 Powertools 子智能體 MCP）執行完成後自動收起；執行中、等待確認、出錯或手動展開的卡片不會收起。',
      'Disabled by default. Automatically collapses all MCP tool cards (including third-party MCP and Powertools subagent MCP) after completion without collapsing running, waiting, errored, or manually expanded cards.'
    ],
    [
      '收起时机',
      '收起時機',
      'Collapse timing'
    ],
    [
      '选择何时自动收起 MCP 工具卡片（等待确认、出错或手动展开的卡片始终不收起）。',
      '選擇何時自動收起 MCP 工具卡片（等待確認、出錯或手動展開的卡片始終不收起）。',
      'Choose when to auto-collapse MCP tool cards (waiting, errored, or manually expanded cards are never collapsed).'
    ],
    [
      '完成后自动收起',
      '完成後自動收起',
      'Collapse when finished'
    ],
    [
      '默认立即收起',
      '預設立即收起',
      'Collapse immediately'
    ]
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('localizer and MutationObserver skip [data-agy-ext-root] companion plugins and [translate="no"] elements', () => {
  const makeNode = (value, matchedSelectors = []) => ({
    nodeType: 3,
    nodeValue: value,
    isConnected: true,
    parentElement: {
      nodeType: 1,
      closest: sel => matchedSelectors.some(m => sel.includes(m)) ? {} : null
    }
  });
  const makeAttrEl = (placeholder, title, matchedSelectors = []) => {
    const map = new Map([['placeholder', placeholder], ['title', title]]);
    return {
      nodeType: 1,
      isConnected: true,
      closest: sel => matchedSelectors.some(m => sel.includes(m)) ? {} : null,
      getAttribute: k => map.has(k) ? map.get(k) : null,
      setAttribute: (k, v) => map.set(k, String(v)),
      hasAttribute: k => map.has(k),
      removeAttribute: k => map.delete(k)
    };
  };

  const extText = makeNode('Settings', ['[data-agy-ext-root]']);
  const noTranslateText = makeNode('Settings', ['[translate="no"]']);
  const normalText = makeNode('Settings', []);
  const nodes = [extText, noTranslateText, normalText];

  const extAttrEl = makeAttrEl('Search shortcuts...', 'Settings', ['[data-agy-ext-root]']);
  const noTranslateAttrEl = makeAttrEl('Search shortcuts...', 'Settings', ['[translate="no"]']);
  const normalAttrEl = makeAttrEl('Search shortcuts...', 'Settings', []);
  const attrEls = [extAttrEl, noTranslateAttrEl, normalAttrEl];

  let observerCallback = null;
  let treeWalkerCalls = 0;
  const document = {
    nodeType: 9,
    body: {
      nodeType: 1,
      getAttribute: () => null,
      closest: () => null,
      querySelectorAll: () => attrEls
    },
    createTreeWalker: () => {
      treeWalkerCalls += 1;
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    },
    querySelectorAll: () => attrEls
  };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { constructor(cb) { observerCallback = cb; } observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);

  // Initial scan skips [data-agy-ext-root] and [translate="no"] for both text and attributes
  assert.equal(extText.nodeValue, 'Settings');
  assert.equal(noTranslateText.nodeValue, 'Settings');
  assert.equal(normalText.nodeValue, '设置');
  assert.equal(extAttrEl.getAttribute('placeholder'), 'Search shortcuts...');
  assert.equal(extAttrEl.getAttribute('title'), 'Settings');
  assert.equal(noTranslateAttrEl.getAttribute('placeholder'), 'Search shortcuts...');
  assert.equal(noTranslateAttrEl.getAttribute('title'), 'Settings');
  assert.equal(normalAttrEl.getAttribute('placeholder'), '搜索快捷键…');
  assert.equal(normalAttrEl.getAttribute('title'), '设置');

  // tAttr also skips [data-agy-ext-root] and [translate="no"]
  assert.equal(context.__agyI18n.tAttr(extAttrEl, 'Settings', 'zh-CN'), 'Settings');
  assert.equal(context.__agyI18n.tAttr(noTranslateAttrEl, 'Settings', 'zh-CN'), 'Settings');
  assert.equal(context.__agyI18n.tAttr(normalAttrEl, 'Settings', 'zh-CN'), '设置');

  // MutationObserver skips addedNodes inside [data-agy-ext-root] and direct [data-agy-ext-root] / [translate="no"] roots without walking
  const walksBefore = treeWalkerCalls;
  const addedExtRoot = {
    nodeType: 1,
    closest: sel => sel.includes('[data-agy-ext-root]') ? {} : null,
    getAttribute: () => null,
    querySelectorAll: () => []
  };
  const addedNoTranslateRoot = {
    nodeType: 1,
    closest: sel => sel.includes('[translate="no"]') ? {} : null,
    getAttribute: () => null,
    querySelectorAll: () => []
  };
  const addedInsideExt = makeNode('Settings', ['[data-agy-ext-root]']);
  observerCallback([
    { type: 'childList', target: { nodeType: 1, closest: () => null }, addedNodes: [addedExtRoot, addedNoTranslateRoot] },
    { type: 'childList', target: { nodeType: 1, closest: sel => sel.includes('[data-agy-ext-root]') ? {} : null }, addedNodes: [addedInsideExt] },
    { type: 'characterData', target: extText },
    { type: 'characterData', target: noTranslateText },
    { type: 'attributes', target: extAttrEl },
    { type: 'attributes', target: noTranslateAttrEl }
  ]);
  assert.equal(treeWalkerCalls, walksBefore, 'must not create TreeWalker for [data-agy-ext-root] or [translate="no"] roots');
  assert.equal(addedInsideExt.nodeValue, 'Settings');
  assert.equal(extText.nodeValue, 'Settings');
  assert.equal(noTranslateText.nodeValue, 'Settings');
  assert.equal(extAttrEl.getAttribute('title'), 'Settings');
  assert.equal(noTranslateAttrEl.getAttribute('title'), 'Settings');

  context.__agyLocalization.dispose();
});

test('Translation target language selector strings localize cleanly across all 12 languages with zh-TW parity and zero forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['目标语言', '目標語言', 'Target language'],
    ['跟随界面语言', '跟隨介面語言', 'Follow UI language'],
    [
      '默认关闭。开启后将思考过程实时翻译为目标语言（默认跟随界面语言），保留代码块、路径与标识符原样；关闭时自动清除本地翻译缓存。',
      '預設關閉。開啟後將思考過程實時翻譯為目標語言（預設跟隨介面語言），保留程式碼塊、路徑與標識符原樣；關閉時自動清除本機翻譯快取。',
      'Disabled by default. Translates thinking blocks into the target language (follows UI language by default) while preserving code, paths, and identifiers; disabling clears the local translation cache.'
    ]
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Issue #228 subagent 3-column model & thinking level picker strings localize across all 12 languages with zero forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText, t } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['思考级别', '思考級別', 'Thinking level'],
    ['搜索模型…', '搜尋模型…', 'Search models…'],
    ['跟随模型默认', '跟隨模型預設', 'Follow model default'],
    ['选择具体模型后可设置思考级别', '選擇具體模型後可設定思考級別', 'Select a model to set thinking level'],
    ['当前模型不支持调节思考级别', '目前模型不支援調節思考級別', 'This model has no configurable thinking levels'],
    ['暂无可用模型', '暫無可用模型', 'No models configured'],
    ['极高', '極高', 'Extra']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    assert.ok((pack.entries.Off || pack.uiEntries.Off)?.trim(), `${lang}: missing Off`);
    assert.doesNotMatch(pack.entries.Off || pack.uiEntries.Off, forbiddenDot);
    for (const kept of ['Low', 'Medium', 'High']) {
      assert.equal(t(kept, lang), kept, `${lang}: preserve ${kept}`);
    }
  }
});

test('Issue #250 Auto-switch trigger quota group strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['触发额度分组', '觸發額度分組', 'Trigger quota group'],
    [
      '控制哪组 5 小时或周额度耗尽时触发自动切号，并同步按该分组筛选候选账号。',
      '控制哪組 5 小時或週額度耗盡時觸發自動切號，並同步按該分組篩選候選帳號。',
      'Choose which 5h or weekly quota group triggers auto-switch and ranks candidate accounts.'
    ],
    ['任意分组（默认）', '任意分組（預設）', 'Any group (default)'],
    ['跟随当前模型分组', '跟隨目前模型分組', 'Follow active model group'],
    ['仅 Gemini 额度', '僅 Gemini 額度', 'Gemini quota only'],
    ['仅 Claude 与 GPT 额度', '僅 Claude 與 GPT 額度', 'Claude & GPT quota only']
  ];

  assert.equal(packLanguages.length, 10);
  for (const [zh, tw, en] of pairs) {
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('PR #255 Unconfigured Codex model warning localizes cleanly across zh-CN, zh-TW, en, and all 10 locale packs without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const zh = '当前所选模型不在本机 Codex 已配置模型列表中，请重新选择或刷新目录。';
  const tw = '目前所選模型不在本機 Codex 已配置模型清單中，請重新選擇或重新整理目錄。';
  const en = 'Selected model is not in local configured Codex models; re-select or refresh catalog.';

  assert.equal(toZhTw(zh), tw);
  assert.equal(uiText(zh, en, 'zh-CN'), zh);
  assert.equal(uiText(zh, en, 'zh-TW'), tw);
  assert.equal(uiText(zh, en, 'en'), en);
  assert.doesNotMatch(zh, forbiddenDot);
  assert.doesNotMatch(tw, forbiddenDot);
  assert.doesNotMatch(en, forbiddenDot);

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
    const rendered = uiText(zh, en, lang);
    assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
    assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
    assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
  }
});

test('PR #262 Thinking token tooltip localizes cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const zh = '思考 Token 已计入上方「输出」总量中，不会重复累加到累计 Token。';
  const tw = '思考 Token 已計入上方「輸出」總量中，不會重複累加到累計 Token。';
  const en = 'Thinking tokens are already included in Output above and are not double-counted in Total tokens.';

  assert.equal(toZhTw(zh), tw);
  assert.equal(uiText(zh, en, 'zh-CN'), zh);
  assert.equal(uiText(zh, en, 'zh-TW'), tw);
  assert.equal(uiText(zh, en, 'en'), en);
  assert.doesNotMatch(zh, forbiddenDot);
  assert.doesNotMatch(tw, forbiddenDot);
  assert.doesNotMatch(en, forbiddenDot);

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
    const rendered = uiText(zh, en, lang);
    assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
    assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
    assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
  }
});

test('Issue #271 Decoupled betaActivityTranslate description localizes cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const zh = '默认关闭。自动翻译任务步骤、阶段状态与命令摘要，悬停可对照原文；独立于思维过程翻译开关，共享翻译引擎与目标语言。';
  const tw = '預設關閉。自動翻譯任務步驟、階段狀態與命令摘要，懸停可對照原文；獨立於思維過程翻譯開關，共享翻譯引擎與目標語言。';
  const en = 'Disabled by default. Automatically translates task steps, phase status, and command summaries with original text on hover; independent of thinking translation and shares the same engine and target language.';
  const staleKey = 'Disabled by default. In auto mode, also translates step lists, live focus labels, and command summaries with original text on hover.';

  assert.equal(toZhTw(zh), tw);
  assert.equal(uiText(zh, en, 'zh-CN'), zh);
  assert.equal(uiText(zh, en, 'zh-TW'), tw);
  assert.equal(uiText(zh, en, 'en'), en);
  assert.doesNotMatch(zh, forbiddenDot);
  assert.doesNotMatch(tw, forbiddenDot);
  assert.doesNotMatch(en, forbiddenDot);

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    assert.equal(Object.hasOwn(pack.uiEntries, staleKey), false, `${lang}: stale old betaActivityTranslate key must be removed`);
    assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
    const rendered = uiText(zh, en, lang);
    assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
    assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
    assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
  }
});

test('Issue #264 composer context & session stats strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['最近', '最近', 'Last'],
    ['均值', '均值', 'Avg'],
    ['流式', '流式', 'Stream'],
    ['整包', '整包', 'End-to-end'],
    ['重试', '重試', 'Retries'],
    ['按模型分布', '按模型分布', 'By model'],
    ['次请求', '次請求', 'reqs'],
    ['自动重试', '自動重試', 'Auto retries'],
    ['最近重试错误', '最近重試錯誤', 'Latest retry error'],
    ['重试错误摘要', '重試錯誤摘要', 'Retry error summary'],
    ['模型请求在最终完成前触发的自动重试次数。', '模型請求在最終完成前觸發的自動重試次數。', 'Automatic retries performed before requests completed.'],
    ['缓存预估节省', '快取預估節省', 'Est. cache savings']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(toZhTw(zh), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Issue #285 weekly quota pace planning strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const staticPairs = [
    ['节奏平稳', '節奏平穩', 'Steady pace'],
    ['周期刚开始', '週期剛開始', 'Cycle started'],
    ['预计可撑至重置', '預計可撐至重置', 'Lasts until reset']
  ];
  const dynamicPairs = [
    ['7 天匀速参考剩余 57%', '7 天勻速參考剩餘 57%', '7-day linear pace target: 57% remaining'],
    ['第 3 / 7 天', '第 3 / 7 天', 'Day 3 / 7'],
    ['结余 +8%', '結餘 +8%', '+8% surplus'],
    ['超前 12%', '超前 12%', '12% over pace'],
    ['后续日均 14%/天', '後續日均 14%/天', 'Avg 14%/day left'],
    ['后续日均 <1%/天', '後續日均 <1%/天', 'Avg <1%/day left'],
    ['最后一天剩余 18%', '最後一天剩餘 18%', 'Final day: 18% left'],
    ['预计可撑 2.4 天', '預計可撐 2.4 天', 'Est. 2.4d left']
  ];

  for (const [zh, tw, en] of [...staticPairs, ...dynamicPairs]) {
    assert.equal(toZhTw(zh), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of staticPairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    for (const [zh, , en] of dynamicPairs) {
      const rendered = uiText(zh, en, lang);
      assert.ok(rendered && rendered.trim(), `${lang}: empty translation for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated dynamic string ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Issue #282 conversation Markdown export strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const uiEntryPairs = [
    ['导出为 Markdown', '導出為 Markdown', 'Export as Markdown'],
    ['导出 Markdown', '導出 Markdown', 'Export Markdown'],
    ['附带工具调用摘要与轮次统计', '附帶工具調用摘要與輪次統計', 'Include tool summaries & turn stats'],
    ['包含思考过程 (Thinking)', '包含思考過程 (Thinking)', 'Include thinking process'],
    ['下载 .md', '下載 .md', 'Download .md'],
    ['复制 Markdown', '複製 Markdown', 'Copy Markdown'],
    ['正在复制…', '正在複製…', 'Copying…'],
    ['已导出', '已導出', 'Exported'],
    ['当前会话暂无可导出的内容', '目前會話暫無可導出的內容', 'No exportable conversation content yet'],
    ['当前会话暂不支持导出', '目前會話暫不支援導出', 'Current conversation cannot be exported'],
    ['导出失败，请稍后重试', '導出失敗，請稍後重試', 'Export failed. Please try again.'],
    ['无法访问剪贴板', '無法存取剪貼簿', 'Clipboard is unavailable'],
    ['正在识别 SSH 远端主机，请稍候重试', '正在識別 SSH 遠端主機，請稍候重試', 'Detecting the remote SSH host. Try again in a moment.']
  ];
  const sharedPairs = [
    ['正在导出…', '正在導出…', 'Exporting…'],
    ['已复制', '已複製', 'Copied']
  ];

  for (const [zh, tw, en] of [...uiEntryPairs, ...sharedPairs]) {
    assert.equal(toZhTw(zh), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of uiEntryPairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
    for (const [zh, , en] of sharedPairs) {
      const rendered = uiText(zh, en, lang);
      assert.ok(rendered && rendered.trim(), `${lang}: missing shared translation for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated shared ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in shared ${en}`);
    }
  }
});

test('Issue #292 Prompt Enhancer customizable shortcut strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['输入提示词后可一键增强', '輸入提示詞後可一鍵增強', 'Type a prompt to enhance'],
    ['增强提示词（结合规则与项目上下文）', '增強提示詞（結合規則與專案上下文）', 'Enhance prompt (with rules & workspace context)'],
    ['快捷键', '快速鍵', 'Shortcut'],
    [
      '在输入框聚焦时按下快捷键即可触发提示词增强；可点击按键框重新录制，或禁用快捷键仅保留按钮。',
      '在輸入框聚焦時按下快速鍵即可觸發提示詞增強；可點擊按鍵框重新錄製，或停用快速鍵僅保留按鈕。',
      'Trigger prompt enhancement while the composer is focused; click to record a new shortcut or disable it to keep the button only.'
    ],
    ['点击并按下新快捷键', '點擊並按下新快速鍵', 'Click and press shortcut'],
    ['请按下快捷键…（Esc 取消）', '請按下快速鍵…（Esc 取消）', 'Press shortcut… (Esc to cancel)'],
    [
      '该快捷键为系统或编辑器保留组合，请换用其他组合',
      '該快速鍵為系統或編輯器保留組合，請換用其他組合',
      'This shortcut is reserved by the system or editor; choose another'
    ],
    [
      '请至少包含一个修饰键（Ctrl / Alt / Meta），不可仅使用单键或仅 Shift 字符键',
      '請至少包含一個修飾鍵（Ctrl / Alt / Meta），不可僅使用單鍵或僅 Shift 字符鍵',
      'Include Ctrl, Alt, or Meta with a key (bare keys and Shift-only characters are not allowed)'
    ],
    [
      '不支持该按键，请使用修饰键搭配字母、数字或 F1-F12 功能键',
      '不支援該按鍵，請使用修飾鍵搭配字母、數字或 F1-F12 功能鍵',
      'Unsupported key; combine a modifier with a letter, number, or F1-F12 key'
    ],
    ['重置', '重置', 'Reset'],
    ['禁用', '停用', 'Disable'],
    ['已禁用', '已停用', 'Disabled']
  ];

  for (const [zh, tw, en] of pairs) {
    assert.equal(toZhTw(zh), tw, `zh-TW mismatch for ${zh}`);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }

  assert.equal(packLanguages.length, 10);
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, , en] of pairs) {
      const expected = pack.entries[en] || pack.uiEntries[en];
      assert.ok(expected?.trim(), `${lang}: missing translation for ${en}`);
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, expected, `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
      assert.doesNotMatch(pack.uiEntries[en], forbiddenDot, `${lang}: forbidden dot in uiEntries[${en}]`);
    }
  }
});

test('Codex service tier selector strings localize cleanly across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  const pairs = [
    ['速度档位', '速度檔位', 'Service tier'],
    ['跟随配置', '跟隨配置', 'Follow config']
  ];

  assert.equal(packLanguages.length, 10);
  for (const [zh, tw, en] of pairs) {
    assert.equal(toZhTw(zh), tw);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
    for (const lang of packLanguages) {
      const pack = getLocalePack(lang);
      ctx.__agyLocalePack = pack;
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});


test('bundled conversation rules label and restart note are localized in every custom language', () => {
  const keys = [
    'Bundled conversation rules',
    'Control the bundled Powertools rules. Restart Antigravity and open a new conversation to apply changes.'
  ];
  for (const language of packLanguages) {
    const pack = getLocalePack(language);
    for (const key of keys) {
      const value = pack.uiEntries[key];
      assert.ok(value?.trim(), language);
      assert.notEqual(value, key, language);
      assert.doesNotMatch(value, /[\u00b7\u2022\u2027\u30fb]/);
    }
  }
});

test('Full-access and unattributed-worker labels translate in all locale packs', () => {
  assert.equal(packLanguages.length, 10);
  for (const language of packLanguages) {
    const { uiEntries } = getLocalePack(language);
    for (const key of [
      'Full access',
      'An explicit request can let local Codex run without a sandbox, access host files and the network, and execute host commands.',
      'Unattributed'
    ]) {
      const translated = uiEntries[key];
      assert.ok(translated?.trim(), `${language}: ${key}`);
      assert.notEqual(translated, key);
      assert.doesNotMatch(translated, /[\u00b7\u2022\u2027\u30fb]/u);
    }
  }
});

test('all ten non-Chinese and non-English locale packs translate both Codex quota setting strings', () => {
  const keys = ['Show local Codex quota', 'Show remaining 5-hour and weekly quota for local Codex in Overview.'];
  const translated = SUPPORTED_LANGUAGES.map(getLocalePack).filter(Boolean);
  assert.equal(translated.length, 10);
  for (const pack of translated) {
    for (const key of keys) {
      assert.match(pack.uiEntries[key], /Codex/);
      assert.notEqual(pack.uiEntries[key], key);
    }
  }
});


test('project and link menus localize across all packs without changing response prose, links, or code', () => {
  const matchesAtom = (el, atom) => {
    if (!atom) return true;
    const attrEq = atom.match(/^\[([^\]=*~|^$]+)="([^"]*)"\]$/);
    if (attrEq) return el.getAttribute(attrEq[1]) === attrEq[2];
    const attrSub = atom.match(/^\[([^\]=*~|^$]+)\*="([^"]*)"\]$/);
    if (attrSub) return (el.getAttribute(attrSub[1]) || '').includes(attrSub[2]);
    const attrHas = atom.match(/^\[([^\]=*~|^$]+)\]$/);
    if (attrHas) return el.hasAttribute(attrHas[1]);
    if (atom.startsWith('.')) return (el.getAttribute('class') || '').split(/\s+/).includes(atom.slice(1));
    if (atom.startsWith('#')) return el.getAttribute('id') === atom.slice(1);
    if (/^[a-zA-Z0-9-]+$/.test(atom)) return el.tagName === atom.toUpperCase();
    return false;
  };
  const matchesPart = (el, rawPart) => {
    const part = rawPart.trim();
    if (!part || /[\s>+~]/.test(part.replace(/:not\([^)]*\)/g, ''))) return false;
    const negations = [];
    const stripped = part.replace(/:not\(([^)]*)\)/g, (_, inner) => { negations.push(inner); return ''; });
    const atoms = stripped.match(/\[[^\]]+\]|\.[a-zA-Z0-9_-]+|#[a-zA-Z0-9_-]+|[a-zA-Z][a-zA-Z0-9-]*/g) || [];
    if (!atoms.length || !atoms.every(atom => matchesAtom(el, atom))) return false;
    return negations.every(inner => !matchesPart(el, inner));
  };
  const makeElement = (tag) => {
    const attrs = new Map();
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      childNodes: [],
      isConnected: true,
      getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      hasAttribute(name) { return attrs.has(name); },
      removeAttribute(name) { attrs.delete(name); },
      get title() { return attrs.get('title') || ''; },
      set title(value) { attrs.set('title', String(value)); },
      get firstChild() { return el.childNodes[0] || null; },
      get textContent() {
        return el.childNodes.map(child => child.nodeType === 3 ? child.nodeValue : child.textContent).join('');
      },
      set textContent(value) {
        el.childNodes = [{ nodeType: 3, nodeValue: String(value), parentElement: el, isConnected: true }];
      },
      append(child) {
        child.parentElement = el;
        el.childNodes.push(child);
        return child;
      },
      matches(selector) {
        return String(selector || '').split(',').some(part => matchesPart(el, part));
      },
      closest(selector) {
        for (let cur = el; cur; cur = cur.parentElement) if (cur.matches(selector)) return cur;
        return null;
      },
      contains(target) {
        for (let cur = target; cur; cur = cur.parentElement) if (cur === el) return true;
        return false;
      },
      querySelectorAll(selector) {
        const out = [];
        const walk = (node) => {
          for (const child of node.childNodes || []) {
            if (child.nodeType === 1) {
              if (child.matches(selector)) out.push(child);
              walk(child);
            }
          }
        };
        walk(el);
        return out;
      }
    };
    return el;
  };
  const body = makeElement('body');
  const project = makeElement('div');
  project.setAttribute('id', 'project-menu');
  project.setAttribute('role', 'menu');
  body.append(project);
  const article = makeElement('article');
  article.setAttribute('data-testid', 'planner-response-text');
  body.append(article);
  const response = makeElement('div');
  response.setAttribute('data-markdown-root', '');
  article.append(response);
  const projectLabels = ['Copy Project Name', 'Project Settings', 'Reveal in Finder', 'Show in File Explorer', 'Show in File Manager', 'Delete Project'];
  const linkLabels = ['Open In', 'Copy Link', 'Built-in Browser (Default)', 'External Browser', 'External Browser (Default)', 'Side Panel (Default)', 'New Tab (Default)', 'Link Settings', 'Open in Side Panel'];
  const addItem = (parent, label, role, tag = 'span') => {
    const node = makeElement(tag);
    if (role) node.setAttribute('role', role);
    node.textContent = label;
    node.title = label;
    parent.append(node);
    return node;
  };
  const projectItems = projectLabels.map(label => addItem(project, label, 'menuitem'));
  const prose = [...projectLabels, ...linkLabels].map(label => addItem(response, label, null, 'p'));
  const link = addItem(response, 'Copy Link', null, 'a');
  link.setAttribute('href', 'https://example.com');
  const authoredRole = addItem(response, 'Open In', 'menuitem');
  let observerCallback;
  const document = {
    nodeType: 9,
    body,
    documentElement: body,
    createTreeWalker(root) {
      const list = [];
      const walk = (node) => {
        for (const child of node.childNodes || []) {
          if (child.nodeType === 3) list.push(child);
          else if (child.nodeType === 1) walk(child);
        }
      };
      walk(root === document ? body : root);
      let index = 0;
      return { nextNode: () => list[index++] || null };
    },
    querySelectorAll(selector) { return body.querySelectorAll(selector); }
  };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' },
    MutationObserver: class { constructor(callback) { observerCallback = callback; } observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);

  const popup = makeElement('div');
  popup.setAttribute('data-testid', 'context-menu-popup');
  popup.setAttribute('role', 'menu');
  response.append(popup);
  const linkItems = linkLabels.map((label, index) => addItem(popup, label, ['menuitem', 'menuitemradio', 'menuitemcheckbox'][index % 3]));
  const code = addItem(popup, 'Delete Project', 'menuitem', 'code');
  const unrelated = addItem(popup, 'Delete Task', 'menuitem');
  observerCallback([{ type: 'childList', target: response, addedNodes: [popup] }]);
  assert.equal(linkItems[0].textContent, '打开方式');
  assert.equal(linkItems[2].textContent, '内置浏览器（默认）');
  assert.equal(linkItems.at(-1).textContent, '在侧面板中打开');
  assert.equal(getLocalePack('de').entries['Open in Side Panel'], 'Im Seitenpanel öffnen');

  for (const language of SUPPORTED_LANGUAGES) {
    context.__agyLocalePack = getLocalePack(language);
    context.__agyLocalization.apply(language, false, true);
    for (const [index, node] of [...projectItems, ...linkItems].entries()) {
      const label = [...projectLabels, ...linkLabels][index];
      const expected = context.__agyI18n.t(label, language);
      if (language !== 'en') assert.notEqual(expected, label, label + ' in ' + language);
      assert.equal(node.textContent, expected);
      assert.equal(node.title, expected);
      assert.equal(context.__agyLocalization.originalText(node), label);
    }
    assert.deepEqual(prose.map(node => node.textContent), [...projectLabels, ...linkLabels]);
    assert.equal(link.textContent, 'Copy Link');
    assert.equal(link.title, 'Copy Link');
    assert.equal(authoredRole.textContent, 'Open In');
    assert.equal(code.textContent, 'Delete Project');
    assert.equal(unrelated.textContent, 'Delete Task');
  }
  context.__agyLocalePack = getLocalePack('fr');
  context.__agyLocalization.apply('fr', false);
  linkItems[0].firstChild.nodeValue = 'Copy Link';
  observerCallback([{ type: 'characterData', target: linkItems[0].firstChild }]);
  assert.equal(linkItems[0].textContent, 'Copier le lien');
  context.__agyLocalization.dispose();
  assert.equal(linkItems[0].textContent, 'Copy Link');
});


test('Issues #326 and #579 edit feedback resolves in all 13 languages', () => {
  const context = vm.createContext({
    document: { querySelectorAll: () => [] },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const { uiText } = context.__agyI18n;
  const client = readFileSync('lib/native-client.js', 'utf8');
  const messages = [
    ['请等待当前轮次结束后再编辑消息。', '請等待目前輪次結束後再編輯訊息。', 'Wait for the current turn to finish before editing this message.'],
    ['暂时无法编辑此消息。', '暫時無法編輯此訊息。', 'This message cannot be edited right now.'],
    ['无法回退到此消息。你的修改已保留。', '無法回退到此訊息。你的修改已保留。', 'Could not revert to this message. Your edit was kept.'],
    ['无法发送编辑后的消息。你的修改已保留。', '無法傳送編輯後的訊息。你的修改已保留。', 'Could not send the edited message. Your edit was kept.'],
    ['无法完整读取编辑内容。已保留修改，未回退对话。', '無法完整讀取編輯內容。已保留修改，未回退對話。', 'Could not read the full edit. Your changes were kept and the conversation was not reverted.'],
    ['恢复未发送的修改', '恢復未傳送的修改', 'Restore unsent edit'],
    ['请先保存并清空输入框和附件，再恢复修改。', '請先儲存並清空輸入框和附件，再恢復修改。', 'Save and clear the current message and attachments before restoring the edit.']
  ];
  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  for (const [zh, tw, en] of messages) {
    assert.ok(client.includes(`editText('${zh}', '${en}')`));
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    for (const lang of packLanguages) {
      const pack = getLocalePack(lang);
      context.__agyLocalePack = pack;
      assert.ok(pack.uiEntries[en], `${lang}: ${en}`);
      assert.notEqual(pack.uiEntries[en], en);
      assert.doesNotMatch(pack.uiEntries[en], /[\u00b7\u2022\u2027\u30fb]/u, lang);
      assert.equal(uiText(zh, en, lang), pack.uiEntries[en]);
    }
  }
});


test('home copy is localized in all supported languages and preserves names, prose, code, and unrelated aria labels', () => {
  const username = '赵发 软件 $&';
  assert.notEqual(toZhTw(username), username);
  const greeting = `wELCOME BACK, ${username}. wHERE SHOULD WE PICK UP?`;
  const suggestions = ['Brief me on my meetings every morning', 'Catch up on my recent meeting notes', 'Turn a doc into a slide deck', 'Dismiss suggestion'];
  const simplified = ['每天早上为我汇总会议安排', '帮我补上最近的会议纪要', '把文档转成幻灯片', '忽略此建议'];
  const makeElement = (selectors, initial = {}) => {
    const attrs = new Map(Object.entries(initial));
    return {
      nodeType: 1, isConnected: true,
      closest(selector) { return selector.split(',').some(part => selectors.includes(part)) ? this : null; },
      getAttribute: name => attrs.get(name) ?? null,
      hasAttribute: name => attrs.has(name),
      setAttribute: (name, value) => attrs.set(name, value),
      removeAttribute: name => attrs.delete(name)
    };
  };
  const text = (nodeValue, parentElement) => ({ nodeType: 3, nodeValue, parentElement, isConnected: true });
  const dismiss = makeElement(['button'], { title: 'DISMISS SUGGESTION', 'aria-label': 'dismiss suggestion' });
  const plain = makeElement([]);
  const reply = makeElement(['h1', 'button', '[data-testid="agent-response"]']);
  const code = makeElement(['h1', 'button', 'code'], { title: suggestions[3], 'aria-label': suggestions[3] });
  const edit = makeElement(['button', '[contenteditable]'], { 'aria-label': suggestions[3] });
  const arbitraryAria = makeElement(['button'], { 'aria-label': 'Settings' });
  const heading = text(greeting, makeElement(['h1']));
  const suggestionNodes = suggestions.map(source => text(source.toUpperCase(), dismiss));
  const excludedNodes = [text(greeting, plain), text(greeting, reply), text(greeting, code), text(suggestions[0], plain), text(suggestions[3], reply)];
  const nodes = [heading, ...suggestionNodes, ...excludedNodes];
  const originals = nodes.map(node => node.nodeValue);
  const elements = [dismiss, code, edit, arbitraryAria];
  let observer;
  const document = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll(selector) { assert.match(selector, /aria-label/); return elements; }
  };
  const ctx = vm.createContext({
    document, NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    MutationObserver: class {
      constructor(callback) { observer = callback; }
      observe(_, options) { assert.ok(options.attributeFilter.includes('aria-label')); }
      disconnect() {}
    }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const homeTraditional = [
    [suggestions[0], '每天早上為我彙總會議安排'],
    [suggestions[1], '幫我補上最近的會議紀要'],
    [suggestions[2], '把文檔轉成幻燈片'],
    [suggestions[3], '忽略此建議'],
    ['Build me a web app', '幫我構建一個 Web 應用'],
    ['Add a Gemini feature to my app', '為我的應用新增 Gemini 功能'],
    ['Bring over my setup from other Agentic Developer Tools', '從其他 AI 開發工具導入配置'],
    ['Check a BigQuery table for anomalies', '檢查 BigQuery 資料表中的異常'],
    ['Build a dashboard from my sheet', '根據表格構建資料看板'],
    ['Analyze user trends and retention cohorts', '分析使用者趨勢和不同群體的留存率'],
    ['Query research databases for recent papers on a topic', '檢索科研資料庫獲取該主題最新論文'],
    ['Explore the proteins behind our 24-hour body clock.', '探索調控人體 24 小時生物鐘的蛋白質。'],
    ['Predict the functional impact of a genomic variant', '預測基因組變異的功能影響'],
    ['Explore the synthesis of aspirin.', '探索阿司匹林的合成路線。'],
    ['Build a page from my Figma design', '根據 Figma 設計稿構建頁面'],
    ['Turn a screenshot into a web page', '把截圖轉換成網頁'],
    ['Write a design brief from my research', '根據調研內容撰寫設計簡報'],
    ['Set up my environment', '配置我的開發環境'],
    ['Welcome back. Where should we pick up?', '歡迎回來。要從哪裡繼續？'],
    ["Good to see you. What's next?", '很高興見到你。接下來做什麼？'],
    ['Hey there, what should we build today?', '嗨，今天打算構建點什麼？'],
    ['Good to see you', '很高興見到你'],
    [greeting, `歡迎回來，${username}。要從哪裡繼續？`],
    [`Good to see you, ${username}. What's next?`, `很高興見到你，${username}。接下來做什麼？`],
    [`Hey ${username}, what should we build today?`, `嗨，${username}，今天打算構建點什麼？`],
    [`Good to see you, ${username}!`, `很高興見到你，${username}`]
  ];
  for (const [source, expected] of homeTraditional) {
    assert.equal(ctx.__agyI18n.t(source, 'zh-TW'), expected, source);
  }
  assert.equal(SUPPORTED_LANGUAGES.length, 13);
  assert.equal(SUPPORTED_LANGUAGES.map(getLocalePack).filter(Boolean).length, 10);
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    ctx.__agyLocalePack = pack;
    ctx.__agyLocalization.apply(language, false, true);
    const labels = pack ? suggestions.map(key => pack.entries[key]) : language === 'zh-TW' ? homeTraditional.slice(0, 4).map(([, label]) => label) : simplified;
    assert.ok(labels.every(label => typeof label === 'string' && label.length > 0), language);
    const template = '欢迎回来，$1。要从哪里继续？';
    const expected = pack?.homeGreeting ?? (language === 'zh-TW' ? '歡迎回來，$1。要從哪裡繼續？' : template);
    assert.equal(heading.nodeValue, language === 'en' ? greeting : expected.replace('$1', () => username), language);
    assert.deepEqual(suggestionNodes.map(node => node.nodeValue), language === 'en' ? originals.slice(1,5) : labels, language);
    assert.equal(dismiss.getAttribute('title'), language === 'en' ? 'DISMISS SUGGESTION' : labels[3], language);
    assert.equal(dismiss.getAttribute('aria-label'), language === 'en' ? 'dismiss suggestion' : labels[3], language);
    assert.equal(code.getAttribute('title'), suggestions[3]);
    assert.equal(code.getAttribute('aria-label'), suggestions[3]);
    assert.equal(edit.getAttribute('aria-label'), suggestions[3]);
    assert.equal(arbitraryAria.getAttribute('aria-label'), 'Settings');
    assert.deepEqual(excludedNodes.map(node => node.nodeValue), originals.slice(5), language);
    for (const key of ['Custom title prompt', 'Retitle current conversation', 'Retitle with AI', 'Title prompt saved', 'Could not save title prompt', 'Conversation title unchanged', 'Conversation retitled', 'Could not retitle conversation', 'Retitling…']) {
      if (pack) assert.ok(pack.uiEntries[key] && pack.uiEntries[key] !== key, `${language}: ${key}`);
    }
  }
  ctx.__agyLocalization.apply('zh-TW', false);
  dismiss.setAttribute('aria-label', 'Dismiss suggestion');
  observer([{ type: 'attributes', target: dismiss, attributeName: 'aria-label' }]);
  assert.equal(dismiss.getAttribute('aria-label'), toZhTw(simplified[3]));
  ctx.__agyLocalization.dispose();
  assert.deepEqual(nodes.map(node => node.nodeValue), originals);
  assert.equal(dismiss.getAttribute('aria-label'), 'Dismiss suggestion');
  assert.equal(dismiss.hasAttribute('data-agy-original-aria-label'), false);
});

test('safety event and inline model picker strings are localized across the dashboard languages', () => {
  const source = readFileSync('lib/native-panels.js', 'utf8');
  const catalog = readFileSync('lib/locales/safety-monitor.mjs', 'utf8');
  const keys = [...catalog.slice(0, catalog.indexOf('const translations')).matchAll(/'([^']+)'/g)].map(match => match[1]);
  assert.equal(keys.length, 15);
  assert.equal(toZhTw('权限审核'), '權限審核');
  assert.equal(toZhTw('安全预检'), '安全預檢');
  assert.equal(toZhTw('未配置模型'), '未配置模型');
  assert.equal(packLanguages.length, 10);
  for (const en of keys) {
    const pair = [...source.matchAll(/text\('([^']+)'\s*,\s*'([^']+)'\)/g)].find(match => match[2] === en);
    assert.ok(pair, en);
    for (const value of [pair[1], toZhTw(pair[1]), en, ...packLanguages.map(language => getLocalePack(language).uiEntries[en])]) {
      assert.ok(value?.trim(), en);
      assert.doesNotMatch(value, /[\u00b7\u2022\u2027\u30fb]/u, en);
    }
  }
});


test('native labels added for versions 2.37 and 2.38 have entries in all thirteen languages', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8').replace(
    '  pairs.push(...linkMenuPairs, ...recentNativePairs, ...v238Pairs);',
    '  globalThis.releasePairs = [recentNativePairs, [...v238Pairs, ...linkMenuPairs.filter(([key]) => key === "Side Panel Preview (Default)")]];\n  pairs.push(...linkMenuPairs, ...recentNativePairs, ...v238Pairs);'
  );
  const context = vm.createContext({
    document: { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    NodeFilter: { SHOW_TEXT: 4 }, __agyToZhTw: toZhTw,
    MutationObserver: class { observe() {} disconnect() {} }
  });
  vm.runInContext(source, context);
  const { t, uiText } = context.__agyI18n;
  assert.deepEqual(Array.from(context.releasePairs, pairs => pairs.length), [222, 21]);
  for (const language of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(language);
    context.__agyLocalePack = pack;
    for (const [key, zh] of context.releasePairs.flat()) {
      const expected = pack ? pack.entries[key] : language === 'zh-CN' ? zh : language === 'zh-TW' ? toZhTw(zh) : key;
      assert.ok(expected, `${language}: missing ${key}`);
      assert.equal(t(key, language), expected, `${language}: ${key}`);
    }
    for (const dynamic of ['Select Sidebar Item 3', 'Move to Group: Backend', 'All changes since main', '4 tasks running']) {
      if (language !== 'en') assert.notEqual(t(dynamic, language), dynamic, `${language}: ${dynamic}`);
    }
    const pathLabel = uiText('\u590d\u5236\u5bf9\u8bdd\u8def\u5f84', 'Copy conversation path', language);
    if (pack) assert.equal(pathLabel, pack.uiEntries['Copy conversation path']);
    if (language === 'zh-TW') assert.equal(pathLabel, '\u8907\u88fd\u5c0d\u8a71\u8def\u5f91');
  }
});

test('a reused native text node restores its original title when moved into a sidebar conversation link', () => {
  let conversationLink = false;
  let observe;
  const link = { closest: selector => selector.includes('[role="navigation"]') ? {} : null };
  const label = { closest: selector => conversationLink && selector === 'a[href^="/c/"]' ? link : null };
  const original = 'Move to Group: Backend';
  const text = { nodeType: 3, nodeValue: original, parentElement: label, isConnected: true };
  const context = vm.createContext({
    document: {
      nodeType: 9,
      createTreeWalker() { let next = text; return { nextNode() { const current = next; next = null; return current; } }; },
      querySelectorAll: () => []
    },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { constructor(callback) { observe = callback; } observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  assert.notEqual(text.nodeValue, original);
  conversationLink = true;
  observe([{ type: 'childList', target: label, addedNodes: [text] }]);
  assert.equal(text.nodeValue, original);
  conversationLink = false;
  observe([{ type: 'childList', target: label, addedNodes: [text] }]);
  assert.notEqual(text.nodeValue, original);
  conversationLink = true;
  text.nodeValue = 'New user title';
  observe([{ type: 'childList', target: label, addedNodes: [text] }]);
  assert.equal(text.nodeValue, 'New user title');
});

test('TreeWalker with SHOW_ELEMENT translates nested input placeholders while skipping Powertools root mutations with zero scan cost', () => {
  const makeInput = placeholder => {
    const attrs = new Map([['placeholder', placeholder]]);
    return {
      nodeType: 1,
      tagName: 'INPUT',
      isConnected: true,
      matches: sel => sel.split(',').some(s => s.trim() === 'input' || s.trim() === '[placeholder]'),
      closest: sel => sel.split(',').some(s => s.trim() === 'input') ? {} : null,
      getAttribute: k => attrs.has(k) ? attrs.get(k) : null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      hasAttribute: k => attrs.has(k),
      removeAttribute: k => attrs.delete(k)
    };
  };
  const searchSettings = makeInput('Search settings');
  const searchShortcuts = makeInput('Search shortcuts...');
  const enterApiKey = makeInput('Enter API key');
  const ptChild = {
    nodeType: 1,
    tagName: 'DIV',
    isConnected: true,
    closest: sel => sel.includes('[data-agy-powertools-root]') ? {} : null,
    contains: () => { throw new Error('must never call contains() on Powertools root mutations'); },
    matches: () => false,
    getAttribute: () => null
  };
  const modalNodes = [searchSettings, searchShortcuts, enterApiKey];
  let observerCb = null;
  let walkCount = 0;
  const document = {
    nodeType: 9,
    body: { nodeType: 1, closest: () => null, getAttribute: () => null, matches: () => false },
    createTreeWalker: (_root, _mask, filter) => {
      walkCount += 1;
      const accepted = modalNodes.filter(n => !filter?.acceptNode || filter.acceptNode(n) === 1);
      let idx = 0;
      return { nextNode: () => accepted[idx++] || null };
    }
  };
  const ctx = vm.createContext({
    document,
    NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    MutationObserver: class { constructor(cb) { observerCb = cb; } observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  assert.equal(searchSettings.getAttribute('placeholder'), '搜索设置');
  assert.equal(searchShortcuts.getAttribute('placeholder'), '搜索快捷键…');
  assert.equal(enterApiKey.getAttribute('placeholder'), '输入 API 密钥');

  // Mutations inside [data-agy-powertools-root] must be skipped completely without walking or scanning.
  const walksBefore = walkCount;
  observerCb([
    { type: 'childList', target: ptChild, addedNodes: [ptChild], removedNodes: [] },
    { type: 'attributes', target: ptChild, attributeName: 'data-testid' },
    { type: 'characterData', target: { nodeType: 3, parentElement: ptChild, nodeValue: 'Settings' } }
  ]);
  assert.equal(walkCount, walksBefore, 'Powertools root mutations must incur zero TreeWalker scans');
  ctx.__agyLocalization.dispose();
});

test('Antigravity 2.38.0 Settings additions localize across all 13 languages without forbidden dots', () => {
  const ctx = vm.createContext({
    document: { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    NodeFilter: { SHOW_TEXT: 4 },
    __agyToZhTw: toZhTw,
    MutationObserver: class { observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  const { t } = ctx.__agyI18n;
  const keys = [
    'Configure what the agent can do in local and cloud conversations.',
    'Cloud',
    'Controls permissions for cloud conversations.',
    'Seasonal touches',
    'Small holiday details through Jan 1',
    'You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.',
    'API Keys',
    'your Google AI Studio API key',
    'to use Gemini models at API pricing for chats in Antigravity.',
    'Gemini API Key',
    'Enter API key',
    'Configure global network secrets and environment variables for your cloud environments.',
    'Network secrets',
    'Never exposed inside your environment. Injected by the proxy only on requests to allowed hosts.',
    'Add secret',
    '+ Add secret',
    'No global network secrets saved yet.',
    'Environment variables',
    'Available directly inside your environment. Code running in the environment can read these values.',
    'Add variable',
    '+ Add variable',
    'No global environment variables saved yet.'
  ];
  const forbidden = /[\u00b7\u2022\u2027\u30fb]/u;
  for (const lang of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const key of keys) {
      const rendered = t(key, lang);
      assert.ok(rendered && rendered.trim(), `${lang}: empty translation for ${key}`);
      assert.doesNotMatch(rendered, forbidden, `${lang}: forbidden dot in ${key}`);
      if (lang !== 'en' && key !== 'Cloud') {
        assert.notEqual(rendered, key, `${lang}: untranslated ${key}`);
      }
    }
    const dynamicUpgrade = t('You can upgrade to a higher Google AI Ultra Max plan to receive the highest rate limits.', lang);
    const dynamicApi = t('to use Gemini models at API pricing for chats in Antigravity Desktop.', lang);
    assert.doesNotMatch(dynamicUpgrade, forbidden);
    assert.doesNotMatch(dynamicApi, forbidden);
    if (lang !== 'en') {
      assert.notEqual(dynamicUpgrade, 'You can upgrade to a higher Google AI Ultra Max plan to receive the highest rate limits.', `${lang}: dynamicUpgrade`);
      assert.notEqual(dynamicApi, 'to use Gemini models at API pricing for chats in Antigravity Desktop.', `${lang}: dynamicApi`);
    }
  }
});

test('TreeWalker rejects Powertools roots nested inside outer portal wrappers while still localizing native sibling portals', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const makeEl = ({ tag = 'div', attrs = {}, parent = null, children = [] } = {}) => {
    const attrMap = new Map(Object.entries(attrs));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: parent,
      parentNode: parent,
      children,
      childNodes: children,
      isConnected: true,
      matches(sel) {
        return sel.split(',').map(s => s.trim()).some(part => {
          const attrMatch = part.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
          if (attrMatch) {
            const [, k, v] = attrMatch;
            return v === undefined ? attrMap.has(k) : attrMap.get(k) === v;
          }
          return part.toLowerCase() === tag.toLowerCase();
        });
      },
      closest(sel) {
        for (let cur = el; cur; cur = cur.parentElement) {
          if (cur.matches?.(sel)) return cur;
        }
        return null;
      },
      getAttribute: k => attrMap.get(k) ?? null,
      setAttribute: (k, v) => attrMap.set(k, v),
      hasAttribute: k => attrMap.has(k),
      removeAttribute: k => attrMap.delete(k)
    };
    for (const c of children) {
      c.parentElement = el;
      c.parentNode = el;
    }
    return el;
  };
  const makeText = (val, parent = null) => ({
    nodeType: 3,
    nodeValue: val,
    isConnected: true,
    parentElement: parent,
    parentNode: parent
  });

  const ptText = makeText('Settings');
  const ptButton = makeEl({ tag: 'button', attrs: { title: 'Send' }, children: [ptText] });
  const ptRoot = makeEl({ attrs: { 'data-agy-powertools-root': 'quick-popover' }, children: [ptButton] });
  const nativeText = makeText('Settings');
  const nativeDiv = makeEl({ children: [nativeText] });
  const portalWrapper = makeEl({ attrs: { 'data-radix-popper-content-wrapper': '' }, children: [ptRoot, nativeDiv] });

  let observerCb = null;
  let visitedPtSubtree = false;
  const document = {
    nodeType: 9,
    body: portalWrapper,
    createTreeWalker(root, _what, filter) {
      const queue = [];
      const walk = n => {
        if (n !== root && n.nodeType === 1) {
          const res = filter?.acceptNode?.(n) ?? 1;
          if (res === 2) return;
          if (n === ptButton) visitedPtSubtree = true;
          queue.push(n);
        } else if (n.nodeType === 3) {
          if (n === ptText) visitedPtSubtree = true;
          queue.push(n);
        }
        for (const child of n.childNodes || []) walk(child);
      };
      walk(root);
      let idx = 0;
      return { nextNode: () => queue[idx++] || null };
    },
    querySelectorAll: () => []
  };

  const ctx = vm.createContext({
    document,
    NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    MutationObserver: class { constructor(cb) { observerCb = cb; } observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyInitialSettings: { language: 'zh-CN' }
  });
  vm.runInContext(source, ctx);

  assert.equal(visitedPtSubtree, false, 'TreeWalker must FILTER_REJECT [data-agy-powertools-root] inside portal wrappers');
  assert.equal(ptText.nodeValue, 'Settings', 'Powertools portal text must stay untouched');
  assert.equal(ptButton.getAttribute('title'), 'Send', 'Powertools portal attributes must stay untouched');
  assert.equal(nativeText.nodeValue, '设置', 'Native sibling inside portal wrapper must still localize');

  // Dynamic portal insertion via MutationObserver also skips Powertools subtree
  nativeText.nodeValue = 'Settings';
  observerCb?.([{ target: { nodeType: 1, closest: () => null }, addedNodes: [portalWrapper], removedNodes: [] }]);
  assert.equal(visitedPtSubtree, false);
  assert.equal(ptText.nodeValue, 'Settings');
  assert.equal(nativeText.nodeValue, '设置');
  ctx.__agyLocalization.dispose();
});

test('External ACP discovery UI strings localize across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const doc = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const pairs = [
    ['外部 ACP', 'External ACP'],
    ['合并统计外部 Antigravity ACP 用量', 'Merge external Antigravity ACP usage'],
    [
      '默认关闭。自动发现本机 T3 Code、Orca、Zed、OpenCode 等外部 Antigravity ACP 客户端，只读读取本地登录邮箱自动计入对应账号额度。',
      'Off by default. Powertools detects local Antigravity ACP clients such as T3 Code, Orca, Zed, and OpenCode. It uses locally stored email addresses to match usage to the right account without modifying any login data.'
    ],
    ['已发现的外部 ACP 来源', 'Discovered external ACP sources'],
    ['自定义目录', 'Custom directory'],
    ['刷新发现', 'Refresh discovery'],
    ['正在扫描外部 ACP 客户端…', 'Scanning external ACP clients…'],
    ['暂未发现外部 ACP 数据目录。', 'No external ACP directories discovered yet.'],
    ['未识别账号', 'Unattributed'],
    ['自定义 ACP 数据目录路径（可选）', 'Custom ACP data directory path (optional)'],
    ['添加', 'Add'],
    ['取消', 'Cancel'],
    ['移除目录', 'Remove directory']
  ];
  for (const [zh, en] of pairs) {
    const tw = toZhTw(zh);
    assert.equal(uiText(zh, en, 'zh-CN'), zh);
    assert.equal(uiText(zh, en, 'zh-TW'), tw);
    assert.equal(uiText(zh, en, 'en'), en);
    assert.doesNotMatch(zh, forbiddenDot);
    assert.doesNotMatch(tw, forbiddenDot);
    assert.doesNotMatch(en, forbiddenDot);
  }
  for (const lang of packLanguages) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    for (const [zh, en] of pairs) {
      assert.ok(Object.hasOwn(pack.uiEntries, en) && pack.uiEntries[en]?.trim(), `${lang}: missing uiEntries[${en}]`);
      const rendered = uiText(zh, en, lang);
      assert.equal(rendered, pack.uiEntries[en], `${lang}: uiText mismatch for ${en}`);
      assert.notEqual(rendered, en, `${lang}: untranslated ${en}`);
      assert.doesNotMatch(rendered, forbiddenDot, `${lang}: forbidden dot in ${en}`);
    }
  }
});

test('Issue #443 & #447: all Antigravity v2.38 start-screen greetings/personas and hide-voice UI strings localize across all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const username = '赵发 软件';
  const makeEl = (selectors) => ({
    nodeType: 1,
    isConnected: true,
    closest(selector) { return selector.split(',').some(part => selectors.includes(part)) ? this : null; },
    getAttribute: () => null,
    hasAttribute: () => false,
    setAttribute() {},
    removeAttribute() {}
  });
  const textNode = (nodeValue, parentElement) => ({ nodeType: 3, nodeValue, parentElement, isConnected: true });
  const homeEl = makeEl(['.agy-home', 'h1']);
  const actionBtn = makeEl(['[data-testid="suggested-actions-section"]', 'button']);
  const replyEl = makeEl(['h1', 'button', '[data-testid="agent-response"]']);
  const homeSuggestions = [
    'Build me a web app',
    'Add a Gemini feature to my app',
    'Bring over my setup from other Agentic Developer Tools',
    'Check a BigQuery table for anomalies',
    'Build a dashboard from my sheet',
    'Analyze user trends and retention cohorts',
    'Query research databases for recent papers on a topic',
    'Explore the proteins behind our 24-hour body clock.',
    'Predict the functional impact of a genomic variant',
    'Explore the synthesis of aspirin.',
    'Build a page from my Figma design',
    'Turn a screenshot into a web page',
    'Write a design brief from my research',
    'Set up my environment'
  ];
  const greetingInputs = [
    `Good to see you, ${username}. What's next?`,
    `Good to see you, ${username}. What\u2019s next?`,
    `Good to see you. What's next?`,
    `Hey ${username}, what should we build today?`,
    'Hey there, what should we build today?',
    'Welcome back. Where should we pick up?',
    'Good to see you'
  ];
  const nodes = [
    ...greetingInputs.map(g => textNode(g, homeEl)),
    ...homeSuggestions.map(s => textNode(s, actionBtn)),
    textNode(`Good to see you, ${username}. What's next?`, replyEl),
    textNode('Build me a web app', replyEl)
  ];
  const originals = nodes.map(n => n.nodeValue);
  const doc = {
    nodeType: 9,
    createTreeWalker() { let i = 0; return { nextNode: () => nodes[i++] || null }; },
    querySelectorAll: () => []
  };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  for (const lang of SUPPORTED_LANGUAGES) {
    const pack = getLocalePack(lang);
    ctx.__agyLocalePack = pack;
    ctx.__agyLocalization.apply(lang, false, true);
    const greetingOutputs = nodes.slice(0, greetingInputs.length).map(n => n.nodeValue);
    const suggestionOutputs = nodes.slice(greetingInputs.length, greetingInputs.length + homeSuggestions.length).map(n => n.nodeValue);
    const protectedOutputs = nodes.slice(-2).map(n => n.nodeValue);
    assert.deepEqual(protectedOutputs, originals.slice(-2), `${lang}: agent-response text must stay untouched`);
    if (lang === 'en') {
      assert.deepEqual(greetingOutputs, greetingInputs);
      assert.deepEqual(suggestionOutputs, homeSuggestions);
    } else {
      for (let i = 0; i < greetingInputs.length; i++) {
        assert.notEqual(greetingOutputs[i], greetingInputs[i], `${lang}: untranslated greeting ${greetingInputs[i]}`);
        assert.doesNotMatch(greetingOutputs[i], forbiddenDot, `${lang}: forbidden dot in greeting ${greetingOutputs[i]}`);
        if (greetingInputs[i].includes(username)) {
          assert.ok(greetingOutputs[i].includes(username), `${lang}: username must be preserved in ${greetingOutputs[i]}`);
        }
      }
      for (let i = 0; i < homeSuggestions.length; i++) {
        assert.notEqual(suggestionOutputs[i], homeSuggestions[i], `${lang}: untranslated suggestion ${homeSuggestions[i]}`);
        assert.doesNotMatch(suggestionOutputs[i], forbiddenDot, `${lang}: forbidden dot in suggestion ${suggestionOutputs[i]}`);
      }
    }
    const voiceLabel = uiText('隐藏输入框语音模式按钮', 'Hide composer voice mode button', lang);
    const voiceDesc = uiText(
      '默认关闭。隐藏对话输入框右下角的黑色语音模式按钮（语音通话进行中不受影响）。',
      'Off by default. Hide the dark Voice mode pill button in the composer (active voice sessions remain visible).',
      lang
    );
    assert.doesNotMatch(voiceLabel, forbiddenDot);
    assert.doesNotMatch(voiceDesc, forbiddenDot);
    if (lang !== 'en' && !lang.startsWith('zh')) {
      assert.notEqual(voiceLabel, 'Hide composer voice mode button', `${lang}: missing Hide composer voice mode button`);
      assert.notEqual(voiceDesc, 'Off by default. Hide the dark Voice mode pill button in the composer (active voice sessions remain visible).', `${lang}: missing Hide composer voice mode button desc`);
    }
    const hideMachineLabel = uiText('隐藏侧栏本机标签', 'Hide sidebar "This computer" label', lang);
    const hideMachineDesc = uiText(
      '默认关闭。隐藏左侧边栏项目标题和会话副标题中的“This computer”或“本机”后缀，释放项目名显示空间（远端设备与离线标识保留显示）。',
      'Off by default. Hide the "This computer" suffix on local project headers and conversation subtitles in the left sidebar to reclaim project title width (remote devices and offline badges stay visible).',
      lang
    );
    assert.doesNotMatch(hideMachineLabel, forbiddenDot);
    assert.doesNotMatch(hideMachineDesc, forbiddenDot);
    if (lang !== 'en' && !lang.startsWith('zh')) {
      assert.notEqual(hideMachineLabel, 'Hide sidebar "This computer" label', `${lang}: missing Hide sidebar "This computer" label`);
      assert.notEqual(hideMachineDesc, 'Off by default. Hide the "This computer" suffix on local project headers and conversation subtitles in the left sidebar to reclaim project title width (remote devices and offline badges stay visible).', `${lang}: missing Hide sidebar "This computer" label desc`);
    }
    const confirmArchivePairs = [
      ['归档前二次确认', 'Confirm before archiving'],
      [
        '默认关闭。归档会话或项目前弹出确认窗口（支持按钮、右键菜单与快捷键），防止侧栏悬停或菜单误触。',
        'Off by default. Show a confirmation dialog before archiving a conversation or project from buttons, menus, or shortcuts to prevent accidental clicks.'
      ],
      ['归档会话', 'Archive conversation'],
      [
        '确定要归档此会话吗？归档后可在归档列表中恢复。',
        'Archive this conversation? You can restore it later from archived conversations.'
      ],
      [
        '确定要归档此项目吗？归档后可在已归档项目中恢复。',
        'Archive this project? You can restore it later from archived projects.'
      ],
      ['归档会话失败', 'Failed to archive conversation']
    ];
    for (const [zh, en] of confirmArchivePairs) {
      const resolved = uiText(zh, en, lang);
      assert.doesNotMatch(resolved, forbiddenDot, `${lang}: forbidden dot in ${resolved}`);
      if (lang !== 'en' && !lang.startsWith('zh')) {
        assert.notEqual(resolved, en, `${lang}: missing translation for ${en}`);
      }
    }
  }
  ctx.__agyLocalization.dispose();
  assert.deepEqual(nodes.map(n => n.nodeValue), originals);
});

test('Issue #470: localizeHostUi=false keeps native host DOM and Swarm boot source in English while Powertools UI localizes across all 13 languages', async () => {
  const { swarmI18nSource } = await import('../lib/native-host.mjs');
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const makeNode = value => ({
    nodeType: 3,
    nodeValue: value,
    isConnected: true,
    parentElement: {
      tagName: 'SPAN',
      closest: () => null,
      matches: () => false,
      childNodes: []
    }
  });
  const nodes = [makeNode('Conversations'), makeNode('Settings')];
  const doc = {
    nodeType: 9,
    body: { nodeType: 1, closest: () => null, matches: () => false, getAttribute: () => null, hasAttribute: () => false, querySelectorAll: () => [] },
    createTreeWalker: () => {
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    },
    querySelectorAll: () => []
  };
  const ctx = vm.createContext({
    document: doc,
    localStorage: { getItem: () => 'zh-CN', setItem() {} },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyInitialSettings: { enabled: true, language: 'zh-CN', localizeHostUi: false },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);

  // Cold boot with localizeHostUi=false must NOT translate native host DOM nodes
  assert.equal(ctx.__agyLocalization.language, 'en');
  assert.deepEqual(nodes.map(n => n.nodeValue), ['Conversations', 'Settings']);

  // Powertools own UI strings still localize across all 13 languages without forbidden dots
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const labelZh = '翻译 Antigravity 原生界面';
  const labelEn = 'Localize Antigravity native UI';
  const descZh = '默认开启。关闭后保持 Antigravity 原生界面为英文，仅将所选语言应用于 Powertools 自身界面。';
  const descEn = 'On by default. Turn this off to keep Antigravity in English and use the selected language only in Powertools.';
  for (const lang of SUPPORTED_LANGUAGES) {
    ctx.__agyLocalePack = getLocalePack(lang);
    const label = uiText(labelZh, labelEn, lang);
    const desc = uiText(descZh, descEn, lang);
    assert.doesNotMatch(label, forbiddenDot, `${lang}: forbidden dot in label`);
    assert.doesNotMatch(desc, forbiddenDot, `${lang}: forbidden dot in desc`);
    if (lang === 'en') {
      assert.equal(label, labelEn);
      assert.equal(desc, descEn);
    } else if (lang === 'zh-CN') {
      assert.equal(label, labelZh);
      assert.equal(desc, descZh);
    } else if (lang === 'zh-TW') {
      assert.equal(label, '翻譯 Antigravity 原生介面');
      assert.equal(desc, '預設開啟。關閉後保持 Antigravity 原生介面為英文，僅將所選語言應用於 Powertools 自身介面。');
    } else {
      assert.notEqual(label, labelEn, `${lang}: missing translation for ${labelEn}`);
      assert.notEqual(desc, descEn, `${lang}: missing translation for ${descEn}`);
    }
  }

  // Settings search keywords cover Traditional Chinese query "漢化"
  const panelsSrc = readFileSync(new URL('../lib/native-panels.js', import.meta.url), 'utf8');
  assert.match(panelsSrc, /id:'localizeHostUi'[\s\S]*?'漢化'/);

  // Swarm boot source applies 'en' when localizeHostUi=false and 'zh-CN' when localizeHostUi=true
  const swarmOff = swarmI18nSource({ enabled: true, language: 'zh-CN', localizeHostUi: false });
  assert.match(swarmOff, /globalThis\.__agyLocalization\?\.apply\("en",false\)/);
  const swarmOn = swarmI18nSource({ enabled: true, language: 'zh-CN', localizeHostUi: true });
  assert.match(swarmOn, /globalThis\.__agyLocalization\?\.apply\("zh-CN",false\)/);

  ctx.__agyLocalization.dispose();
});

test('Issue #452: native-i18n pauses MutationObserver when host UI is English and skips subtree walks on untouched streamed markdown', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  let observeCalls = 0;
  let disconnectCalls = 0;
  let observerCallback = null;
  let walkerCalls = 0;
  let proseQueryCalls = 0;

  const uiSpan = {
    nodeType: 1,
    tagName: 'SPAN',
    parentElement: null,
    childNodes: [],
    closest: () => null,
    matches: () => false,
    getAttribute: () => null,
    hasAttribute: () => false,
    querySelectorAll: () => []
  };
  const uiTextNode = { nodeType: 3, nodeValue: 'Settings', isConnected: true, parentElement: uiSpan };
  uiSpan.childNodes = [uiTextNode];

  const body = {
    nodeType: 1,
    tagName: 'BODY',
    parentElement: null,
    childNodes: [uiSpan],
    closest: () => null,
    matches: () => false,
    getAttribute: () => null,
    hasAttribute: () => false,
    querySelectorAll: () => []
  };
  uiSpan.parentElement = body;

  const doc = {
    nodeType: 9,
    body,
    createTreeWalker: () => {
      walkerCalls++;
      let i = 0;
      const list = [uiTextNode];
      return { nextNode: () => list[i++] || null };
    },
    querySelectorAll: () => []
  };

  class FakeObserver {
    constructor(cb) { observerCallback = cb; }
    observe() { observeCalls++; }
    disconnect() { disconnectCalls++; }
  }

  // 1. Booting with localizeHostUi=false does not attach MutationObserver or run TreeWalker
  const ctx = vm.createContext({
    document: doc,
    localStorage: { getItem: () => 'zh-CN', setItem() {} },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2 },
    MutationObserver: FakeObserver,
    __agyInitialSettings: { enabled: true, language: 'zh-CN', localizeHostUi: false },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  assert.equal(observeCalls, 0);
  assert.equal(walkerCalls, 0);
  assert.equal(uiTextNode.nodeValue, 'Settings');

  // 2. Enabling zh-CN attaches observer and translates UI node
  ctx.__agyLocalization.apply('zh-CN', false);
  assert.equal(observeCalls, 1);
  assert.equal(uiTextNode.nodeValue, '设置');

  // 3. Streamed markdown paragraph inside [data-markdown-root] performs 0 TreeWalker scans and 0 popup querySelectorAll calls
  const markdownRoot = {
    nodeType: 1,
    tagName: 'DIV',
    parentElement: body,
    childElementCount: 1,
    childNodes: [],
    matches: sel => sel.includes('[data-markdown-root]'),
    closest: sel => sel.includes('[data-markdown-root]') ? markdownRoot : null,
    getAttribute: () => null,
    hasAttribute: () => false,
    querySelectorAll: () => { proseQueryCalls++; return []; }
  };
  const streamedP = {
    nodeType: 1,
    tagName: 'P',
    parentElement: markdownRoot,
    childElementCount: 2,
    childNodes: [{ nodeType: 3, nodeValue: 'Settings', isConnected: true }],
    matches: () => false,
    closest: sel => sel.includes('[data-markdown-root]') ? markdownRoot : null,
    getAttribute: () => null,
    hasAttribute: () => false,
    querySelectorAll: () => { proseQueryCalls++; return []; }
  };
  const walkerBefore = walkerCalls;
  observerCallback([{ type: 'childList', target: markdownRoot, addedNodes: [streamedP], removedNodes: [] }]);
  assert.equal(walkerCalls, walkerBefore, 'streamed markdown paragraph must not invoke TreeWalker');
  assert.equal(proseQueryCalls, 0, 'prose tag inside markdown must not run querySelectorAll for popups');
  assert.equal(streamedP.childNodes[0].nodeValue, 'Settings');

  // 4. Switching back to English disconnects observer and restores tracked UI node
  ctx.__agyLocalization.apply('en', false);
  assert.equal(disconnectCalls, 1);
  assert.equal(uiTextNode.nodeValue, 'Settings');

  // 5. Re-enabling zh-CN re-attaches observer cleanly
  ctx.__agyLocalization.apply('zh-CN', false);
  assert.equal(observeCalls, 2);
  assert.equal(uiTextNode.nodeValue, '设置');

  ctx.__agyLocalization.dispose();
  assert.equal(disconnectCalls, 2);
  assert.equal(uiTextNode.nodeValue, 'Settings');
});

test('Issue #479: follow-up permission copy is available in all 13 languages', () => {
  const ctx = vm.createContext({
    document: { nodeType: 9, body: null, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    localStorage: { getItem: () => 'en', setItem() {} },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyInitialSettings: { enabled: true, language: 'en' },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), ctx);
  for (const lang of SUPPORTED_LANGUAGES) {
    ctx.__agyLocalePack = getLocalePack(lang);
    for (const [zh, tw, en] of [
      ['下条消息生效', '下條訊息生效', 'Applies on next message'],
      ['超出设置中的权限上限', '超出設定中的權限上限', 'Above the permission limit in Settings'],
      ['工作区权限无效', '工作區權限無效', 'Invalid workspace permission']
    ]) {
      const actual = ctx.__agyI18n.uiText(zh, en, lang);
      const expected = ({ en, 'zh-CN': zh, 'zh-TW': tw })[lang] ?? getLocalePack(lang)?.uiEntries?.[en];
      assert.ok(expected, `${lang}: ${en}`);
      assert.equal(actual, expected);
      assert.doesNotMatch(actual, /[\u00b7\u2022\u2027\u30fb]/u);
    }
  }
  ctx.__agyLocalization.dispose();
});

test('Issue #444: autoSwitchAccount FAQ risk warning covers all 13 languages without forbidden dots', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  const ctx = vm.createContext({
    document: { nodeType: 9, body: null, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
    localStorage: { getItem: () => 'en', setItem() {} },
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyInitialSettings: { enabled: true, language: 'en' },
    __agyToZhTw: toZhTw
  });
  vm.runInContext(source, ctx);
  const { uiText } = ctx.__agyI18n;
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;
  const warnZh = '注意：Antigravity 官方 FAQ 不支持消费级账号自动轮换，开启存在较高账号风控风险。';
  const warnEn = 'Warning: Per the Antigravity FAQ, automated account rotation is not supported on consumer plans and carries a high risk of account restriction.';
  for (const lang of SUPPORTED_LANGUAGES) {
    ctx.__agyLocalePack = getLocalePack(lang);
    const out = uiText(warnZh, warnEn, lang);
    assert.doesNotMatch(out, forbiddenDot, `${lang}: forbidden dot in autoSwitch warning`);
    if (lang === 'en') assert.equal(out, warnEn);
    else if (lang === 'zh-CN') assert.equal(out, warnZh);
    else if (lang === 'zh-TW') assert.ok(out.includes('消費級') && out.includes('風控風險'), `zh-TW conversion: ${out}`);
    else assert.notEqual(out, warnEn, `${lang}: missing translation for autoSwitch warning`);
  }
  ctx.__agyLocalization.dispose();
});

test('Antigravity 2.39+ Electron native OS context menu hook localizes link and composer menus, respects localizeHostUi=false, and restores on dispose', async t => {
  const { nativeSource } = await import('../lib/native-host.mjs');
  const bootSrc = nativeSource('https://127.0.0.1:10524', []);
  assert.ok(
    /(?:resolved\.)?names\.nativeContextMenu/.test(bootSrc),
    'nativeSource must include nativeContextMenu in installScopeHooks hookVars'
  );

  // 1. Verify native-bindings.js discovers the 2.39 showContextMenu closure funnel
  const bindingsSrc = readFileSync(new URL('../lib/native-bindings.js', import.meta.url), 'utf8');
  assert.ok(bindingsSrc.includes("findOptional('nativeContextMenu'"), 'native-bindings must discover nativeContextMenu');

  // 2. Verify native-ui.js localizes nested OS menu items via __agyScopeHooks and restores on dispose
  const i18nSrc = readFileSync(new URL('../lib/native-i18n.js', import.meta.url), 'utf8');
  const uiSrc = readFileSync(new URL('../lib/native-ui.js', import.meta.url), 'utf8');
  let lastDispatchedItems = null;
  let lastReceiver;
  const nativeResult = {};
  const origTrb = function trb(a, b) {
    lastDispatchedItems = a;
    lastReceiver = this;
    b?.();
    return nativeResult;
  };
  const hostSettings = { enabled: true, language: 'zh-CN', localizeHostUi: true };
  const document = {
    nodeType: 9,
    head: { append() {}, appendChild() {} },
    body: { append() {}, appendChild() {} },
    documentElement: { setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, style: { setProperty() {}, removeProperty() {} } },
    createElement: tag => ({ tagName: tag.toUpperCase(), dataset: {}, style: {}, setAttribute() {}, removeAttribute() {}, remove() {} }),
    createTreeWalker: () => ({ nextNode: () => null }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    hasFocus: () => true
  };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    AbortController, URL, URLSearchParams, queueMicrotask,
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
    MutationObserver: class { observe() {} disconnect() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    window: { innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({}) },
    location: { origin: 'https://127.0.0.1:10524', pathname: '/' },
    document,
    __agyInitialSettings: { ...hostSettings },
    __agyScopeHooks: { trb: origTrb },
    __agyNativeBindings: { names: { nativeContextMenu: 'trb' } },
    React: {
      createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
      Fragment: 'fragment',
      useState: init => [typeof init === 'function' ? init() : init, () => {}],
      useEffect() {},
      useLayoutEffect() {},
      useRef: init => ({ current: init }),
      useSyncExternalStore: (_, get) => get()
    },
    ReactDOM: { createRoot: () => ({ render() {}, unmount() {} }) },
    HC: () => null, IC: () => null, JC: () => null, KC: () => null, GC: () => null, dq: () => null,
    __agyNativeAdapter: {
      version: '2.20.0-beta.23', active: true, wrap: el => el, installPage: () => true,
      capabilities: () => ({}), unreadConversations: () => [], runningConversations: () => [], dispose() {}
    },
    __agyPowertoolsHost: raw => {
      const req = JSON.parse(raw);
      queueMicrotask(() => ctx.__agyPowertoolsReceive?.(req.id, req.method === 'settings.get'
        ? { ...hostSettings }
        : { ok: true, settings: { ...hostSettings } }));
    }
  });
  vm.runInContext(i18nSrc, ctx);
  vm.runInContext(uiSrc, ctx);
  await new Promise(r => setTimeout(r, 15));

  assert.notEqual(ctx.__agyScopeHooks.trb, origTrb, 'trb hook must be installed');

  const linkMenuInput = [
    {
      id: 'link-context-menu-open-in',
      type: 'submenu',
      label: 'Open In',
      items: [
        { id: 'ext', label: 'External Browser (Default)' },
        { id: 'builtin', label: 'Built-in Browser' },
        { type: 'separator' },
        { id: 'settings', label: 'Settings' }
      ]
    },
    { id: 'copy-link', label: 'Copy Link' },
    { label: 'Settings', submenu: [{ label: 'Copy' }], subItems: [{ label: 'Paste' }] }
  ];
  ctx.__agyScopeHooks.trb(linkMenuInput);
  assert.equal(lastDispatchedItems[0].label, '打开方式');
  assert.equal(lastDispatchedItems[0].items[0].label, '外部浏览器（默认）');
  assert.equal(lastDispatchedItems[0].items[1].label, '内置浏览器');
  assert.equal(lastDispatchedItems[0].items[3].label, '设置');
  assert.equal(lastDispatchedItems[1].label, '复制链接');
  assert.equal(lastDispatchedItems[2].submenu[0].label, '复制');
  assert.equal(lastDispatchedItems[2].subItems[0].label, '粘贴');
  assert.equal(linkMenuInput[2].subItems[0].label, 'Paste');
  assert.equal(linkMenuInput[0].label, 'Open In', 'caller input array must not be mutated in place');

  const editMenuInput = [
    { id: 'cut', label: 'Cut' },
    { id: 'copy', label: 'Copy' },
    { id: 'paste', label: 'Paste' },
    { id: 'select-all', label: 'Select All' }
  ];
  ctx.__agyScopeHooks.trb(editMenuInput);
  assert.deepEqual(lastDispatchedItems.map(i => i.label), ['剪切', '复制', '粘贴', '全选']);

  await t.test('forwards the original menu if a nested descriptor or custom dictionary throws', () => {
    const unexpectedDescriptor = { get label() { throw new Error('Unreadable descriptor'); } };
    const nested = [{ label: 'Open In', subItems: [{ label: 'Copy' }, unexpectedDescriptor] }];
    const receiver = {};
    let callbacks = 0;
    assert.equal(ctx.__agyScopeHooks.trb.call(receiver, nested, () => { callbacks++; }), nativeResult);
    assert.equal(lastDispatchedItems, nested);
    assert.equal(lastDispatchedItems[0].subItems[0].label, 'Copy');
    assert.equal(lastReceiver, receiver);
    assert.equal(callbacks, 1);

    ctx.__agyCustomI18n = ['invalid dictionary entry'];
    try {
      ctx.__agyScopeHooks.trb(editMenuInput);
      assert.equal(lastDispatchedItems, editMenuInput);
    } finally {
      delete ctx.__agyCustomI18n;
    }
    ctx.__agyScopeHooks.trb(editMenuInput);
    assert.equal(lastDispatchedItems[0].label, '剪切');
    assert.throws(() => ctx.__agyScopeHooks.trb(editMenuInput, () => {
      throw new Error('Native handler failure');
    }), /Native handler failure/);
  });

  await t.test('caps recursive translation and passes deeper menu items through by identity', () => {
    const cyclic = [{ label: 'Copy' }];
    cyclic[0].items = cyclic;
    ctx.__agyScopeHooks.trb(cyclic);

    let current = lastDispatchedItems;
    for (let depth = 0; depth <= 8; depth++) {
      assert.equal(current[0].label, '复制', `depth ${depth}`);
      current = current[0].items;
    }
    assert.equal(current, cyclic);
    assert.equal(current[0].label, 'Copy');
  });

  // Respect localizeHostUi = false
  hostSettings.localizeHostUi = false;
  await ctx.__agyPowertools.syncSettings({ localizeHostUi: false });
  ctx.__agyScopeHooks.trb(editMenuInput);
  assert.deepEqual(lastDispatchedItems.map(i => i.label), ['Cut', 'Copy', 'Paste', 'Select All']);

  // Restore original function on dispose
  ctx.__agyPowertools.dispose();
  assert.equal(ctx.__agyScopeHooks.trb, origTrb, 'dispose must restore original trb hook');
});
test('native zh-CN/zh-TW localization resolves Type/Requests conflicts, scopes ambiguous bare labels, and refines phrasing', () => {
  const makeEl = (tag, role = '') => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      childNodes: [],
      parentElement: null,
      matches(sel) {
        const parts = sel.split(',').map(s => s.trim());
        return parts.some(p => {
          if (p === tag) return true;
          if (role && p === `[role="${role}"]`) return true;
          return false;
        });
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.matches?.(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      }
    };
    return el;
  };
  const makeText = (text, parent) => {
    const node = { nodeType: 3, nodeValue: text, isConnected: true, parentElement: parent };
    parent.childNodes.push(node);
    return node;
  };

  // 1. Contextual "Type /plan and select ... to have the agent generate a plan." vs table header "Type"
  const planParagraph = makeEl('p');
  const typeSpan = makeEl('span');
  typeSpan.parentElement = planParagraph;
  planParagraph.childNodes.push(typeSpan);
  const typeVerbNode = makeText('Type', typeSpan);
  makeText(' /plan ', planParagraph);
  makeText('and select', planParagraph);
  makeText(' Plan ', planParagraph);
  makeText('to have the agent generate a plan.', planParagraph);

  const typeHeaderEl = makeEl('th');
  const typeNounNode = makeText('Type', typeHeaderEl);

  // 2. Ambiguous bare labels: plain text span vs interactive button/tab
  const plainSpan = makeEl('span');
  const plainPlan = makeText('Plan', plainSpan);
  const plainWeekly = makeText('Weekly', plainSpan);
  const plainLatest = makeText('Latest', plainSpan);

  const tabButton = makeEl('button', 'tab');
  const btnPlan = makeText('Plan', tabButton);
  const btnWeekly = makeText('Weekly', tabButton);
  const btnLatest = makeText('Latest', tabButton);

  const headingEl = makeEl('h3');
  const headingWeekly = makeText('Weekly', headingEl);
  const optionEl = makeEl('div', 'option');
  const optionSystem = makeText('System', optionEl);

  const nodes = [typeVerbNode, typeNounNode, plainPlan, plainWeekly, plainLatest, btnPlan, btnWeekly, btnLatest, headingWeekly, optionSystem];
  const doc = {
    nodeType: 9,
    body: makeEl('body'),
    createTreeWalker() {
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    },
    querySelectorAll: () => []
  };
  const context = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    __agyToZhTw: toZhTw,
    MutationObserver: class { observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const { t } = context.__agyI18n;

  // Type conflict resolved contextually
  assert.equal(typeVerbNode.nodeValue, '键入');
  assert.equal(typeNounNode.nodeValue, '类型');

  // Ambiguous bare words stay untouched in plain text, translate inside controls/headings/options
  assert.equal(plainPlan.nodeValue, 'Plan');
  assert.equal(plainWeekly.nodeValue, 'Weekly');
  assert.equal(plainLatest.nodeValue, 'Latest');
  assert.equal(btnPlan.nodeValue, '套餐');
  assert.equal(btnWeekly.nodeValue, '周配额');
  assert.equal(btnLatest.nodeValue, '跳到最新');
  assert.equal(headingWeekly.nodeValue, '周配额');
  assert.equal(optionSystem.nodeValue, '跟随系统');

  // Non-Chinese locales are NOT blocked by zhControlOnlyLabels in static DOM elements
  context.__agyLocalePack = getLocalePack('fr');
  context.__agyLocalization.apply('fr', true);
  assert.equal(plainWeekly.nodeValue, getLocalePack('fr').entries.Weekly);
  assert.equal(plainPlan.nodeValue, getLocalePack('fr').entries.Plan);
  context.__agyLocalePack = null;

  context.__agyLocalization.apply('zh-TW', true);
  assert.equal(typeVerbNode.nodeValue, '鍵入');
  assert.equal(typeNounNode.nodeValue, '類型');

  context.__agyCustomI18n = { Type: '自定义' };
  context.__agyLocalization.apply('zh-CN', true);
  assert.equal(typeVerbNode.nodeValue, '自定义');
  assert.equal(typeNounNode.nodeValue, '自定义');

  // Restoring to English reverts contextual Type cleanly
  context.__agyLocalization.apply('en', false);
  assert.equal(typeVerbNode.nodeValue, 'Type');
  assert.equal(typeNounNode.nodeValue, 'Type');

  // Requests conflict resolved while keeping reverse lookup for Powertools "请求事件"
  assert.equal(t('Requests', 'zh-CN'), '请求');
  assert.equal(t('请求事件', 'en'), 'Requests');
  assert.equal(t('请求事件', 'zh-TW'), '請求事件');

  // Refined mistranslations and unified terminology
  assert.equal(t('Execute URLs', 'zh-CN'), '允许操作的网址');
  assert.equal(t('Plain view', 'zh-CN'), '简洁视图');
  assert.equal(t('Return to Inbox', 'zh-CN'), '移回收件箱');
  assert.equal(t('Refresh prices', 'zh-CN'), '刷新价格');
  assert.equal(t('Fit the whole swarm', 'zh-CN'), '缩放以显示整个蜂群');
  assert.equal(t('Toggle Model Selector', 'zh-CN'), '显示或隐藏模型选择器');
  assert.equal(t('Open in Side Panel', 'zh-CN'), '在侧面板中打开');
  assert.equal(t('Toggle Side Panel', 'zh-CN'), '显示或隐藏侧面板');
  assert.equal(t('Voice Speed', 'zh-CN'), '语速');
  assert.equal(t('Save audio recordings', 'zh-CN'), '保存录音');
  assert.equal(t('5H limit', 'zh-CN'), '5 小时限额');
  assert.equal(t('Refresh credentials', 'zh-CN'), '刷新凭据');
  assert.equal(t('to use Gemini models at API pricing for chats in Antigravity.', 'zh-CN'), '即可按 API 价格在 Antigravity 的会话中使用 Gemini 模型。');
});

test('Issue #614: custom-i18n.json overrides home screen greetings and suggestions before localizeHome defaults', () => {
  const makeEl = selectors => ({
    nodeType: 1,
    isConnected: true,
    closest(selector) { return selector.split(',').some(part => selectors.includes(part.trim())) ? this : null; },
    getAttribute: () => null,
    hasAttribute: () => false,
    setAttribute() {},
    removeAttribute() {}
  });
  const textNode = (nodeValue, parentElement) => ({ nodeType: 3, nodeValue, parentElement, isConnected: true });
  const homeHeadingEl = makeEl(['[data-testid="home-screen"]', 'h1']);
  const homeBtnEl = makeEl(['[data-testid="suggested-actions-section"]', 'button']);
  const responseEl = makeEl(['h1', '[data-testid="agent-response"]']);
  const nodes = [
    textNode('Welcome back, Alice. Where should we pick up?', homeHeadingEl),
    textNode('Welcome back, Bob. Where should we pick up?', homeHeadingEl),
    textNode('Good to see you, Bob. What\u2019s next?', homeHeadingEl),
    textNode('Good to see you', homeHeadingEl),
    textNode('Build me a web app', homeBtnEl),
    textNode('Welcome back, Alice. Where should we pick up?', responseEl)
  ];
  const doc = {
    nodeType: 9,
    body: makeEl(['body']),
    createTreeWalker() {
      let i = 0;
      return { nextNode: () => nodes[i++] || null };
    },
    querySelectorAll: () => []
  };
  const context = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    __agyToZhTw: toZhTw,
    __agyLocalePack: getLocalePack('fr'),
    __agyCustomI18n: {
      'Welcome back, Alice. Where should we pick up?': '欢迎回来，爱丽丝！今天开工',
      'Welcome back, $1. Where should we pick up?': '你好 $1，今天准备做点什么？',
      "Good to see you, $1. What's next?": '再次见面，$1，下一步做什么？',
      'Good to see you': '见到你真好',
      'Build me a web app': '帮我写一个自定义网页'
    }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const loc = context.__agyLocalization;
  loc.apply('zh-CN', false, true);

  assert.equal(nodes[0].nodeValue, '欢迎回来，爱丽丝！今天开工');
  assert.equal(nodes[1].nodeValue, '你好 Bob，今天准备做点什么？');
  assert.equal(nodes[2].nodeValue, '再次见面，Bob，下一步做什么？');
  assert.equal(nodes[3].nodeValue, '见到你真好');
  assert.equal(nodes[4].nodeValue, '帮我写一个自定义网页');
  assert.equal(nodes[5].nodeValue, 'Welcome back, Alice. Where should we pick up?');

  // zh-TW converts custom greeting and French also honors custom-i18n.json
  loc.apply('zh-TW', false, true);
  assert.equal(nodes[3].nodeValue, toZhTw('见到你真好'));
  loc.apply('fr', false, true);
  assert.equal(nodes[4].nodeValue, '帮我写一个自定义网页');

  // Hot-reload update via rescan()
  context.__agyCustomI18n = { 'Good to see you': '每日加油' };
  loc.apply('zh-CN', false, true);
  assert.equal(nodes[3].nodeValue, '每日加油');
  assert.equal(nodes[0].nodeValue, '欢迎回来，Alice。要从哪里继续？');
});

test('refined English UI copy, singular/plural templates, and explicit labels stay localized across all 13 languages', () => {
  const document = { nodeType: 9, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] };
  const context = vm.createContext({
    document,
    NodeFilter: { SHOW_TEXT: 4 },
    __agyToZhTw: toZhTw,
    MutationObserver: class { observe() {} disconnect() {} }
  });
  vm.runInContext(readFileSync('lib/native-i18n.js', 'utf8'), context);
  const { uiText } = context.__agyI18n;

  const staticPairs = [
    ['已复制文件路径', 'File path copied'],
    ['模型', 'Model'],
    ['关闭后暂停所有增强，保留当前设置。', 'Turn this off to pause all enhancements without losing your settings.'],
    ['不再提醒', "Don't remind me"],
    ['手动点击翻译', 'On click'],
    ['包含最近 2 轮对话上下文', 'Include the last 2 turns'],
    ['全局 (默认)', 'Global (Default)'],
    ['次请求', 'req'],
    ['次请求', 'reqs']
  ];
  const dynamicPairs = [
    ['已校验 1 个账号：1 个有效，0 个需重新登录', 'Checked 1 account: 1 valid, 0 require sign-in'],
    ['已校验 2 个账号：1 个有效，1 个需重新登录', 'Checked 2 accounts: 1 valid, 1 requires sign-in'],
    ['1 步', '1 step'],
    ['2 步', '2 steps'],
    ['超前 12%', '12% over pace'],
    ['本步输入缓存复用 80%，新增 20%', 'Step input: 80% cached, 20% new']
  ];

  const globalDefaults = {
    ja: '全体 (既定)',
    ko: '전역 (기본값)',
    ru: 'Общий (по умолчанию)',
    vi: 'Chung (Mặc định)',
    tr: 'Genel (Varsayılan)',
    th: 'หลัก (ค่าเริ่มต้น)'
  };
  for (const [lang, expected] of Object.entries(globalDefaults)) {
    context.__agyLocalePack = getLocalePack(lang);
    assert.equal(uiText('全局 (默认)', 'Global (Default)', lang), expected, lang);
  }

  context.__agyLocalePack = getLocalePack('es');
  for (const [source, expected] of [
    ['Checked 1 account: 1 valid, 0 require sign-in', '1 cuenta comprobada: 1 válida, 0 requieren volver a iniciar sesión'],
    ['Checked 2 accounts: 1 valid, 1 requires sign-in', '2 cuentas comprobadas: 1 válida, 1 requiere volver a iniciar sesión'],
    ['Checked 4 accounts: 2 valid, 2 require sign-in', '4 cuentas comprobadas: 2 válidas, 2 requieren volver a iniciar sesión']
  ]) {
    assert.equal(uiText('', source, 'es'), expected, source);
  }

  for (const language of SUPPORTED_LANGUAGES) {
    context.__agyLocalePack = getLocalePack(language);
    for (const [zh, en] of staticPairs) {
      const resolved = uiText(zh, en, language);
      assert.ok(resolved, `${language}: empty result for ${en}`);
      if (language === 'en') assert.equal(resolved, en);
      else if (language === 'zh-CN') assert.equal(resolved, zh);
      else if (language === 'zh-TW') assert.equal(resolved, toZhTw(zh));
      else {
        const pack = context.__agyLocalePack;
        const hasKey = Object.hasOwn(pack?.entries || {}, en) || Object.hasOwn(pack?.uiEntries || {}, en);
        assert.ok(hasKey, `${language}: missing dictionary key for ${en}`);
        if (en !== 'Model') assert.notEqual(resolved, en, `${language}: missing translation for ${en}`);
      }
      assert.doesNotMatch(resolved, /[\u00b7\u2022\u2027\u30fb]/u, `${language}: forbidden dot in ${resolved}`);
    }
    for (const [zh, en] of dynamicPairs) {
      const resolved = uiText(zh, en, language);
      assert.ok(resolved, `${language}: empty dynamic result for ${en}`);
      if (language === 'en') assert.equal(resolved, en);
      else if (language !== 'zh-CN' && language !== 'zh-TW') {
        assert.notEqual(resolved, en, `${language}: untranslated dynamic string ${en}`);
      }
      assert.doesNotMatch(resolved, /[\u00b7\u2022\u2027\u30fb]/u, `${language}: forbidden dot in ${resolved}`);
    }
  }
});

test('MutationObserver coalesces rapid bursts via requestAnimationFrame, skips streaming markdown text, and cancels on dispose', () => {
  const source = readFileSync('lib/native-i18n.js', 'utf8');
  let observerCb = null;
  const rafQueue = new Map();
  let nextRaf = 1;
  let cancelledRaf = [];
  const doc = {
    nodeType: 9,
    body: { nodeType: 1, childNodes: [], closest: () => null },
    createTreeWalker: () => ({ nextNode: () => null }),
    querySelectorAll: () => []
  };
  const ctx = vm.createContext({
    document: doc,
    NodeFilter: { SHOW_TEXT: 4 },
    __agyInitialSettings: { language: 'zh-CN' },
    __agyToZhTw: toZhTw,
    requestAnimationFrame: fn => {
      const id = nextRaf++;
      rafQueue.set(id, fn);
      return id;
    },
    cancelAnimationFrame: id => {
      cancelledRaf.push(id);
      rafQueue.delete(id);
    },
    MutationObserver: class {
      constructor(cb) { observerCb = cb; }
      observe() {}
      disconnect() {}
    }
  });
  vm.runInContext(source, ctx);

  // Streaming markdown characterData must be fast-skipped without touching nodeValue
  const markdownNode = {
    nodeType: 3,
    nodeValue: 'Settings',
    parentElement: {
      nodeType: 1,
      closest: sel => (sel.includes('[data-markdown-root]') ? {} : null)
    }
  };
  // UI text outside markdown should be translated once the single coalesced rAF flushes
  const uiNode = {
    nodeType: 3,
    nodeValue: 'Settings',
    parentElement: {
      nodeType: 1,
      closest: () => null
    }
  };

  observerCb([{ type: 'characterData', target: markdownNode }]);
  observerCb([{ type: 'characterData', target: uiNode }]);
  assert.equal(rafQueue.size, 1, 'rapid bursts should schedule a single rAF');
  assert.equal(uiNode.nodeValue, 'Settings', 'translation should wait for rAF flush');

  const [[rafId, flush]] = [...rafQueue.entries()];
  rafQueue.delete(rafId);
  flush();
  assert.equal(markdownNode.nodeValue, 'Settings', 'streaming markdown node must not be mutated');
  assert.equal(uiNode.nodeValue, '设置', 'non-streaming UI node should translate on flush');

  // Pending rAF must be cancelled on dispose
  observerCb([{ type: 'characterData', target: uiNode }]);
  assert.equal(rafQueue.size, 1);
  const pendingId = [...rafQueue.keys()][0];
  ctx.__agyLocalization.dispose();
  assert.deepEqual(cancelledRaf, [pendingId]);
  assert.equal(rafQueue.size, 0);
});
