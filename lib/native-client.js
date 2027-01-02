function readCachedNativeQuotaSummary(state, forceRefresh) {
  const entry = state?.modelQuotaApi?.queries?.all;
  const data = entry?.data;
  if (entry?.readFailed === true || data?.readFailed === true || entry?.status === 'rejected' || entry?.error) {
    throw new Error('Antigravity quota cache read failed');
  }
  if (forceRefresh) throw new Error('Antigravity live quota service is unavailable');
  if (!Array.isArray(data?.groups) || !data.groups.length) throw new Error('Antigravity quota service is unavailable');
  const timestamp = entry.fulfilledTimeStamp;
  return { response: data, cached: true, fetchedAt: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null };
}

(() => {
  const version='2.20.31';
  const bundleHash=typeof globalThis.__agyBundleHash==='string'?globalThis.__agyBundleHash:'';
  const hookNames=globalThis.__agyNativeBindings?.names||{resolve:'sjc',segment:'Yyc',menu:'lHc'};
  const readNativeHook=name=>(name&&globalThis.__agyScopeHooks&&Object.hasOwn(globalThis.__agyScopeHooks,name))?globalThis.__agyScopeHooks[name]:(name?globalThis[name]:undefined);
  const writeNativeHook=(name,fn)=>{if(!name)return;if(globalThis.__agyScopeHooks&&Object.hasOwn(globalThis.__agyScopeHooks,name))globalThis.__agyScopeHooks[name]=fn;else globalThis[name]=fn;};
  if(globalThis.__agyNativeAdapter?.version===version&&(!bundleHash||globalThis.__agyNativeAdapter?.bundleHash===bundleHash)&&globalThis.__agyNativeAdapter.active)return;
  globalThis.__agyNativeAdapter?.dispose?.();
  let disposed=false;
  const trackedSideQuestions = new Map();
  const prunedZombieModSec = new Map();
  const PRUNED_ZOMBIE_CACHE_LIMIT = 512;
  const storeListeners = new Set();
  const SIDE_QUESTION_PROBE_INTERVAL_MS = 4000;
  const SIDE_QUESTION_UNVERIFIED_TTL_MS = 60000;
  const SAFE_CONVERSATION_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_~-]{0,127}$/;
  const REMOTE_CONTROL_ID_RE = /^rc~[a-zA-Z0-9_-]{1,64}~[a-zA-Z0-9_-]{1,120}$/;
  const isRemoteControlConversationId = id => typeof id === 'string' && REMOTE_CONTROL_ID_RE.test(id);
  const extractConversationIdFromPath = (raw, { allowComposite = true } = {}) => {
    if (typeof raw !== 'string' || !raw) return '';
    const match = raw.match(/^\/c\/([^/?#]+)(?:[/?#]|$)/);
    if (!match) return '';
    const parts = allowComposite ? match[1].split('+') : [match[1]];
    let first = '';
    for (let i = 0; i < parts.length; i++) {
      if (!parts[i]) return '';
      let decoded;
      try { decoded = decodeURIComponent(parts[i]); } catch { return ''; }
      if (!SAFE_CONVERSATION_ID_RE.test(decoded)) return '';
      if (i === 0) first = decoded;
    }
    return first;
  };
  const currentConversationId = () => extractConversationIdFromPath(globalThis.location?.pathname);
  let cachedFiberKey = '';
  const fiber = element => {
    if (!element || typeof element !== 'object') return undefined;
    if (cachedFiberKey && Object.hasOwn(element, cachedFiberKey)) return element[cachedFiberKey];
    const key = Object.keys(element).find(k => k.startsWith('__reactFiber$'));
    if (key) cachedFiberKey = key;
    return key ? element[key] : undefined;
  };
  function providers(element) {
    const result = [];
    for (let node = fiber(element); node; node = node.return) {
      if (node.tag === 10 && node.memoizedProps?.value !== undefined) result.push({ type: node.type, value: node.memoizedProps.value });
    }
    return result;
  }
  function service(source) {
    const entry = providers(source || pageSource()).find(p => typeof p.value?.forkConversation === 'function');
    if (!entry) throw new Error('Antigravity conversation service is unavailable');
    return entry.value;
  }
  function wrap(child, element) {
    return providers(element).reduce((tree, p) => B.createElement(p.type, { value: p.value }, tree), child);
  }
  const pageSource = () => document.querySelector('[aria-label="Message input"],[data-agy-original-aria-label="Message input"],[data-testid="agent-input-box"]') || document.querySelector('a[href="/customizations"]') || document.querySelector('#root')?.firstElementChild || document.body?.firstElementChild;
  function browserPaneProvider() {
    const available = value => value?.isBrowserPaneAvailable === true && typeof value.openUrlInBrowserPane === 'function';
    const bar = document.querySelector('[data-testid="browser-url-bar"]');
    const nearest = providers(bar || pageSource()).find(({ value }) => available(value));
    if (nearest) return nearest.value;

    const container = document.querySelector('#root');
    const containerKey = Object.keys(container || {}).find(key => key.startsWith('__reactContainer$'));
    let root = container?.[containerKey] || fiber(container?.firstElementChild || document.body?.firstElementChild);
    if (!root) return null;
    while (root.return) root = root.return;
    const stack = [root.stateNode?.current || root];
    while (stack.length) {
      const node = stack.pop();
      const value = node.memoizedProps?.value;
      if (node.tag === 10 && available(value)) return value;
      if (node.sibling) stack.push(node.sibling);
      if (node.child) stack.push(node.child);
    }
    return null;
  }
  const isBrowserPaneAvailable = () => !disposed && Boolean(browserPaneProvider());
  async function openUrlInBrowserPane(url) {
    const browser = !disposed && browserPaneProvider();
    if (!browser) return false;
    return (await browser.openUrlInBrowserPane(url)) !== false;
  }
  let cachedStoreFiber = null, cachedStoreRef = null;
  const store = (list) => {
    if (list !== undefined) return list.map(p=>p.value?.store).find(s=>s?.getState&&s?.dispatch);
    const el = pageSource();
    const f = fiber(el);
    if (f && f === cachedStoreFiber && cachedStoreRef) return cachedStoreRef;
    const found = providers(el).map(p=>p.value?.store).find(s=>s?.getState&&s?.dispatch);
    if (f && found) { cachedStoreFiber = f; cachedStoreRef = found; }
    return found;
  };
  const router = () => providers(pageSource()).map(p=>p.value).find(v=>typeof v?.navigate==='function'&&typeof v?.buildRouteTree==='function');
  const overview = () => providers(pageSource()).map(p=>p.value).find(v=>v?.cascadeId&&typeof v.togglePanel==='function'&&typeof v.setOverlayOpen==='function');
  const authService = () => providers(pageSource()).find(p=>p.value?.core?.authService)?.value?.core?.authService || null;
  const cloudCodeService = source => {
    const list = providers(source || pageSource());
    return list.find(p => typeof p.value?.core?.cloudCodeService?.retrieveUserQuotaSummary === 'function')?.value?.core?.cloudCodeService
      || list.find(p => typeof p.value?.cloudCodeService?.retrieveUserQuotaSummary === 'function')?.value?.cloudCodeService
      || null;
  };
  async function retrieveUserQuotaSummary(opts = {}) {
    const forceRefresh = Boolean(opts?.forceRefresh);
    let legacySvc = null;
    try { legacySvc = service(); } catch {}
    if (typeof legacySvc?.retrieveUserQuotaSummary === 'function') {
      return legacySvc.retrieveUserQuotaSummary(forceRefresh ? { forceRefresh: true } : {});
    }
    const ccs = cloudCodeService();
    if (typeof ccs?.retrieveUserQuotaSummary === 'function') {
      return ccs.retrieveUserQuotaSummary(forceRefresh);
    }
    return readCachedNativeQuotaSummary(store()?.getState?.(), forceRefresh);
  }
  const projectService = () => providers(pageSource()).find(p=>p.value?.core?.projectManagementService)?.value?.core?.projectManagementService || null;
  const storageService = () => providers(pageSource()).find(p=>p.value?.core?.storageService)?.value?.core?.storageService || null;
  function pinProjectsInSidebar(projectIds = []) {
    const ids = Array.isArray(projectIds) ? projectIds.filter(id => typeof id === 'string' && id) : [];
    if (!ids.length) return false;
    const ss = storageService();
    if (!ss || typeof ss.store !== 'function') return false;
    let raw;
    try { raw = typeof ss.get === 'function' ? ss.get('pinnedProjectIds') : undefined; } catch {}
    const merged = typeof mergePinnedProjectIds === 'function'
      ? mergePinnedProjectIds(raw, ids)
      : (() => {
          let current = [];
          try {
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
            if (Array.isArray(parsed)) current = parsed.filter(id => typeof id === 'string' && id);
          } catch {}
          const seen = new Set(current);
          const toPrepend = [];
          for (const id of ids) {
            if (!seen.has(id)) { seen.add(id); toPrepend.push(id); }
          }
          return { next: toPrepend.length ? [...toPrepend, ...current] : current, changed: toPrepend.length > 0 };
        })();
    if (merged.changed) {
      try { ss.store('pinnedProjectIds', JSON.stringify(merged.next)); } catch { return false; }
    }
    return true;
  }
  async function createProjectsFromDroppedEntries(entries = [], { pin = false } = {}) {
    if (disposed || globalThis.sshRemote?.kind === 'ssh' || /\(SSH:\s*[^)]+\)/i.test(globalThis.document?.title || '')) throw new Error('Folder drop requires a local window');
    if (typeof localPathToFileUri !== 'function' || typeof folderBaseName !== 'function' || typeof uniqueProjectName !== 'function' || typeof findExistingLocalProject !== 'function') {
      throw new Error('Sidebar folder drop helpers are unavailable');
    }
    const pms = projectService();
    if (!pms || typeof pms.createProject !== 'function') {
      throw new Error('Antigravity project service is unavailable');
    }
    const svc = (() => { try { return service(); } catch { return null; } })();
    const statUriFn = typeof svc?.statUri === 'function'
      ? uri => svc.statUri({ uri })
      : typeof pms.lsClient?.statUri === 'function'
        ? uri => pms.lsClient.statUri({ uri })
        : null;
    const knownProjects = [...(pms.projectsStateProvider?.getState?.() || [])];
    const created = [];
    const existingMatches = [];
    let skippedFiles = 0;

    for (const entry of entries || []) {
      const rawPath = String(entry?.path || '');
      if (!rawPath) continue;
      const uri = localPathToFileUri(rawPath);
      if (!uri) continue;

      if (entry.entryIsFile === true) {
        skippedFiles++;
        continue;
      }
      let isDir = false;
      if (statUriFn) {
        const st = await statUriFn(uri).catch(() => null);
        if (st?.fileType === 2) isDir = true;
        else if (st?.fileType === 3 && typeof pms.resolveFolderOrThrow === 'function') {
          isDir = await pms.resolveFolderOrThrow(uri).then(() => true, () => false);
        }
      } else if (typeof pms.statFolder === 'function') {
        isDir = Boolean(await pms.statFolder(uri).catch(() => false));
      }
      if (!isDir) {
        skippedFiles++;
        continue;
      }

      const existing = findExistingLocalProject(uri, knownProjects);
      if (existing?.project?.id) {
        if (existing.project.archived && typeof pms.updateProject === 'function') {
          const restored = Object.assign(Object.create(Object.getPrototypeOf(existing.project)), existing.project, { archived: false });
          await pms.updateProject(restored);
        }
        existingMatches.push({ id: existing.project.id, name: existing.project.name || folderBaseName(uri), uri });
        continue;
      }

      const resolved = typeof pms.resolveFolder === 'function'
        ? await pms.resolveFolder(uri).catch(() => ({ type: 0, uri }))
        : { type: 0, uri };
      let resource;
      if (resolved?.type === 1) {
        let defaultBranch = '';
        if (typeof pms.getRepoInfos === 'function') {
          try {
            const repos = await pms.getRepoInfos([uri]);
            const branches = Array.isArray(repos?.[0]?.branches) ? repos[0].branches.map(b => b?.name).filter(Boolean) : [];
            defaultBranch = branches.includes('main') ? 'main' : branches.includes('master') ? 'master' : '';
          } catch {}
        }
        resource = { type: { case: 'gitFolder', value: { folderUri: uri, defaultBranch } } };
      } else {
        resource = { type: { case: 'folderUri', value: uri } };
      }

      const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
      const name = uniqueProjectName(uri, knownProjects);
      const project = typeof createProjectMsg === 'function'
        ? createProjectMsg(name, id, [resource], false)
        : {
            id,
            name,
            projectResources: { resources: [resource] },
            isWorkspaceOnly: false,
            settings: { fileAccessPolicy: 0, internetPolicy: 0, autoExecutionPolicy: 0 }
          };

      await pms.createProject(project);
      if (!pms.projectsStateProvider?.getState?.()?.some(p => p?.project?.id === id)) {
        pms.addPlaceholderProject?.(project);
      }
      try { storageService()?.store?.('lastCreatedProjectId', id); } catch {}
      knownProjects.push({ project });
      created.push({ id, name, uri });
    }

    const target = created.at(-1) || existingMatches.at(-1) || null;
    const affectedIds = [...created, ...existingMatches].map(item => item.id).filter(Boolean);
    const pinned = pin && affectedIds.length ? pinProjectsInSidebar(affectedIds) : false;
    if (target?.id) {
      const r = router();
      if (typeof r?.navigate === 'function') {
        await r.navigate({
          to: '/',
          search: prev => {
            const next = { ...(prev && typeof prev === 'object' ? prev : {}) };
            delete next.cascadeId;
            delete next.focused;
            delete next.tab;
            delete next.q;
            delete next.ws;
            next.project = target.id;
            return next;
          }
        });
      }
    }
    return { created, existing: existingMatches, skippedFiles, pinned, target };
  }
  const EMPTY_CAPABILITY_MODELS = [];
  let cachedCapabilityConfigs;
  let cachedCapabilityModels = EMPTY_CAPABILITY_MODELS;
  function capabilities() {
    const p=providers(pageSource()),s=store(p)?.getState(),context=p.find(p=>p.value?.cascadeContext)?.value;
    const model=context?.cascadeContext?.state?.selectedModel;
    const rawConfigs=s?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
    if (rawConfigs !== cachedCapabilityConfigs) {
      cachedCapabilityConfigs = rawConfigs;
      cachedCapabilityModels = Array.isArray(rawConfigs) ? rawConfigs.map(m=>({label:m.label,modelId:m.modelId})) : EMPTY_CAPABILITY_MODELS;
    }
    const rawTier=s?.userStatus?.userTier;
    const tier=rawTier&&typeof rawTier==='object'?{
      id:typeof rawTier.id==='string'?rawTier.id:'',
      name:typeof rawTier.name==='string'?rawTier.name:'',
      ...(typeof rawTier.description==='string'&&rawTier.description?{description:rawTier.description}:{}),
      ...(typeof rawTier.upgradeSubscriptionText==='string'&&rawTier.upgradeSubscriptionText?{upgradeSubscriptionText:rawTier.upgradeSubscriptionText}:{}),
      ...(typeof rawTier.upgradeSubscriptionUri==='string'&&rawTier.upgradeSubscriptionUri?{upgradeSubscriptionUri:rawTier.upgradeSubscriptionUri}:{})
    }:null;
    return {email:s?.userStatus?.email||'',name:s?.userStatus?.name||'',avatarUrl:s?.userStatus?.profilePictureUrl||'',subscription:globalThis.__agyDashboard?.subscriptionIdentity(rawTier),plan:rawTier?.name||'',planId:rawTier?.id||'',...(tier?{tier}:{}),models:cachedCapabilityModels,model:model?.label||'',contextOptions:model?.contextWindowOptions||[],
      contextSelectionEnabled:!!p.find(p=>p.value?.getCache&&p.value?.featureNames)?.value.get('contextWindowSelector')?.enabled};
  }
  function canUseAuthCodeLogin(auth) {
    return Boolean(typeof auth?.switchLoginToAuthCode === 'function' && typeof auth?.submitLoginAuthCode === 'function');
  }
  function normalizeLoginSession(snap, auth, alwaysEnumerable = false) {
    const canSwitchToAuthCode = canUseAuthCodeLogin(auth);
    const out = {
      active: Boolean(snap && typeof snap === 'object' && snap.active),
      authUrl: snap && typeof snap === 'object' && typeof snap.authUrl === 'string' ? snap.authUrl : '',
      mode: snap && typeof snap === 'object' && typeof snap.mode === 'string' ? snap.mode : 'none'
    };
    if (canSwitchToAuthCode || alwaysEnumerable) {
      out.canSwitchToAuthCode = canSwitchToAuthCode;
    } else {
      Object.defineProperty(out, 'canSwitchToAuthCode', { value: false, enumerable: false, configurable: true, writable: true });
    }
    return out;
  }
  function loginSession() {
    try {
      const auth = authService();
      const snap = auth?.getLoginSessionSnapshot?.();
      return normalizeLoginSession(snap, auth, false);
    } catch {}
    return normalizeLoginSession(null, null, false);
  }
  function onLoginSessionChange(cb) {
    if (typeof cb !== 'function') return () => {};
    try {
      const auth = authService();
      if (typeof auth?.onDidChangeLoginSession === 'function') {
        const sub = auth.onDidChangeLoginSession(snap => {
          cb(normalizeLoginSession(snap, authService() || auth, true));
        });
        return () => { try { sub?.dispose?.(); } catch {} };
      }
    } catch {}
    return () => {};
  }
  async function switchAccountLoginToAuthCode({ openBrowser = false } = {}) {
    const auth = authService();
    const snap = await auth?.switchLoginToAuthCode?.(Boolean(openBrowser));
    const resolved = snap && typeof snap === 'object' ? snap : auth?.getLoginSessionSnapshot?.();
    return normalizeLoginSession(resolved, auth, true);
  }
  function extractAuthCode(rawCode = '') {
    const trimmed = typeof rawCode === 'string' ? rawCode.trim() : String(rawCode ?? '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) {
      try {
        if (typeof URL === 'function') {
          return (new URL(trimmed).searchParams.get('code') || trimmed).trim();
        }
        const qIdx = trimmed.indexOf('?');
        if (qIdx >= 0) {
          const query = trimmed.slice(qIdx + 1).split('#')[0];
          for (const part of query.split('&')) {
            if (!part) continue;
            const eq = part.indexOf('=');
            const k = decodeURIComponent((eq >= 0 ? part.slice(0, eq) : part).replace(/\+/g, ' '));
            if (k === 'code') {
              const v = decodeURIComponent((eq >= 0 ? part.slice(eq + 1) : '').replace(/\+/g, ' ')).trim();
              if (v) return v;
            }
          }
        }
      } catch {}
    }
    return trimmed;
  }
  async function submitAccountLoginAuthCode(rawCode = '') {
    const code = extractAuthCode(rawCode);
    if (!code) return { accepted: false, retryError: '请输入授权码' };
    const auth = authService();
    if (!auth || typeof auth.submitLoginAuthCode !== 'function') {
      return { accepted: false, retryError: '当前客户端不支持授权码登录' };
    }
    try {
      const res = await auth.submitLoginAuthCode(code);
      return {
        accepted: Boolean(res?.accepted),
        retryError: typeof res?.retryError === 'string' ? res.retryError : ''
      };
    } catch (err) {
      return {
        accepted: false,
        retryError: typeof err?.message === 'string' && err.message ? err.message : String(err || '')
      };
    }
  }
  async function cancelAccountLogin() {
    try {
      const auth = authService();
      await auth?.cancelLogin?.();
      try { await auth?.checkCurrentAuthStatus?.(); } catch {}
      try { await auth?.refreshUserStatus?.(); } catch {}
      return true;
    } catch {
      return false;
    }
  }
  async function startAccountLogin() {
    const auth=authService();
    if(!auth||typeof auth.loginWithRedirect!=='function')throw new Error('当前客户端不支持发起登录');
    let enableBusinessLogin=true;
    try {
      const config=providers(pageSource()).find(p=>p.value?.getCache&&p.value?.featureNames)?.value;
      const configured=config?.get?.('loginOptions')?.enableBusinessLogin;
      if(typeof configured==='boolean')enableBusinessLogin=configured;
    } catch {}
    await auth.loginWithRedirect({
      isGcpTos:false,
      enableBusinessLogin,
      additionalScopes:['https://www.googleapis.com/auth/aicode']
    });
    await auth.refreshUserStatus?.().catch(()=>{});
    await auth.checkCurrentAuthStatus?.().catch(()=>{});
    const cap=capabilities();
    return {ok:true,email:cap.email,name:cap.name};
  }
  async function reconnectSshWindow(hostHint = '', { allowHostConnect = true } = {}) {
    const ssh = globalThis.sshRemote;
    if (ssh && typeof ssh === 'object') {
      for (const method of ['reconnect', 'restart', 'reload']) {
        if (typeof ssh[method] === 'function') {
          try {
            const result = await ssh[method]();
            if (result === false || result?.ok === false) continue;
            return { reconnected: true, method: `sshRemote.${method}` };
          } catch {}
        }
      }
      if (allowHostConnect && typeof ssh.connect === 'function') {
        let host = typeof hostHint === 'string' ? hostHint.trim() : '';
        if (!host && typeof ssh.getState === 'function') {
          try {
            const st = await ssh.getState();
            if (typeof st?.currentHost === 'string') host = st.currentHost.trim();
          } catch {}
        }
        if (host) {
          try {
            const result = await ssh.connect(host);
            if (result !== false && result?.ok !== false) return { reconnected: true, method: 'sshRemote.connect' };
          } catch {}
        }
      }
    }
    if (typeof globalThis.fetch === 'function' && typeof globalThis.location?.reload === 'function') {
      try {
        await new Promise(resolve => setTimeout(resolve, 600));
        const res = await globalThis.fetch('/main.js', { method: 'HEAD', cache: 'no-store' });
        if (res && res.ok) {
          globalThis.location.reload();
          return { reconnected: true, method: 'location.reload' };
        }
      } catch {}
    }
    return { reconnected: false, manualReconnectRequired: true };
  }
  const liveActivityByConv = new Map();
  function isAutoCommitTrajectory(entry) {
    return entry?.trajectoryType === 23 || entry?.trajectoryMetadata?.trajectoryType === 23 || entry?.metadata?.trajectoryType === 23;
  }
  function isAutoCommitConversation(id) {
    if (!id) return false;
    try { return isAutoCommitTrajectory(store()?.getState?.()?.trajectorySummaries?.summaries?.[id]); }
    catch { return false; }
  }
  function isAutoCommitRequest(payload) {
    return isAutoCommitTrajectory(payload) || isAutoCommitConversation(payload?.cascadeId);
  }
  function readLiveAgentState(conversationId) {
    if(!conversationId||disposed)return null;
    const inputs=typeof document?.querySelectorAll==='function'?[...document.querySelectorAll('[aria-label="Message input"],[data-agy-original-aria-label="Message input"],[data-testid="agent-input-box"]')]:[];
    for(const el of inputs){
      const candidate=readAgentStateProvider(providers(el).find(p=>p.value?.cascadeContext)?.value?.cascadeContext?.state?.agentStateProvider);
      if(candidate?.conversationId===conversationId)return candidate;
    }
    const fallback=readAgentStateProvider(providers(pageSource()).find(p=>p.value?.cascadeContext)?.value?.cascadeContext?.state?.agentStateProvider);
    return fallback?.conversationId===conversationId?fallback:null;
  }
  function executionState(conversationId, activeChildren, preloadedStoreState, preloadedById) {
    if(!conversationId||disposed)return null;
    const state=readLiveAgentState(conversationId);
    const turnStartStepIndex=state?.turns?.at(-1)?.startStepIndex;
    const hasTurnStart=Number.isInteger(turnStartStepIndex);
    const isIdleColdState=state&&(state.status===1||state.status===0);
    if(!state||isAutoCommitTrajectory(state)||isAutoCommitConversation(conversationId)||(!hasTurnStart&&!isIdleColdState))return null;
    let live=null,isSystemTurn=false,userTurnStartStepIndex=null,turnHasLiveStep=false;
    try{
      const slice=state?.trajectorySlice;
      const steps=Array.isArray(slice?.stepsInSlice)?slice.stepsInSlice:null;
      if(hasTurnStart&&steps&&steps.length){
        const baseIdx=Number(slice?.stepsSlice?.startIndex||0);
        const startStep=steps[turnStartStepIndex-baseIdx]||null;
        const startCase=String(startStep?.step?.case||'');
        if(startCase&&startCase!=='userInput')isSystemTurn=true;
        if(startCase==='userInput'){
          userTurnStartStepIndex=turnStartStepIndex;
        }else if(Array.isArray(state?.turns)){
          for(let i=state.turns.length-1;i>=0;i--){
            const idx=state.turns[i]?.startStepIndex;
            if(!Number.isInteger(idx))continue;
            const st=steps[idx-baseIdx];
            if(!st)break;
            if(st?.step?.case==='userInput'){userTurnStartStepIndex=idx;break;}
          }
        }
        const turnTail=steps.filter((_,idx)=>baseIdx+idx>=turnStartStepIndex);
        const last=turnTail.at(-1)||null;
        if(last){
          const isNonToolCase=c=>c==='plannerResponse'||c==='userInput'||c==='errorMessage'||c==='systemMessage'||c==='checkpoint';
          const isMetaToolName=n=>/(?:^|[:.])(?:update_focus|update_steps)$/.test(String(n||'').trim());
          const waitingStep=[...turnTail].reverse().find(s=>s?.status===9)||null;
          const waiting=Boolean(waitingStep);
          // Only status 2 (RUNNING) and 9 (WAITING) indicate a live step; 3 (DONE), 6 (CANCELED), and 7 (ERROR) are finished.
          turnHasLiveStep=turnTail.some(s=>{
            const st=Number(s?.status||0);
            return st===2||st===9;
          });
          const runningToolSteps=turnTail.filter(s=>s?.status===2&&!isNonToolCase(String(s?.step?.case||'')));
          const activeToolStep=[...runningToolSteps].reverse().find(s=>{
            const n=String(s?.metadata?.toolCall?.name||'').trim();
            return n&&!isMetaToolName(n);
          })||runningToolSteps.at(-1)||null;
          const activeToolName=String(activeToolStep?.metadata?.toolCall?.name||'').trim();
          const activeToolCallId=String(activeToolStep?.metadata?.toolCall?.id||'').trim();
          const lastCase=String(last?.step?.case||'');
          const lastStatus=Number(last?.status||0);
          const val=last?.step?.value||{};
          const toolCalls=Array.isArray(val.toolCalls)?val.toolCalls:[];
          const waitingToolName=String(waitingStep?.metadata?.toolCall?.name||'').trim();
          const toolName=String(waitingToolName||activeToolName||last?.metadata?.toolCall?.name||toolCalls.at(-1)?.name||'').trim();
          const errObj=lastCase==='errorMessage'?(val.error||val):null;
          const errorText=errObj?String(errObj.userErrorMessage||errObj.shortError||errObj.message||'').trim().slice(0,180):'';
          // The visible message follows the user's language. The reason code does not.
          const quotaExhausted=Boolean(errObj&&/\bQUOTA_EXHAUSTED\b/.test(`${errObj.shortError||''} ${errObj.fullError||''}`));
          const gens=Array.isArray(slice?.generatorMetadatasInSlice)?slice.generatorMetadatasInSlice:[];
          const lastGen=gens.at(-1);
          // The slice can still end with a previous turn's error while a new response starts.
          // Keep unindexed errors: a failed generation may not have produced a step yet.
          const indices=lastGen?.stepIndices;
          const priorTurn=Array.isArray(indices)&&indices.length>0&&indices.every(i=>Number.isInteger(i)&&i>=0&&i<turnStartStepIndex);
          const genError=lastGen?.error&&!priorTurn?String(lastGen.error).trim().slice(0,180):'';
          const thinkingLen=typeof val.thinking==='string'?val.thinking.length:0;
          const responseText=typeof val.modifiedResponse==='string'&&val.modifiedResponse.trim()?val.modifiedResponse:(typeof val.response==='string'?val.response:'');
          const responseLen=responseText.length;
          let lastActivityAtMs=null;
          if(state.status===2||state.status===4){
            const activitySig=`${turnStartStepIndex}|${steps.length}|${lastCase}|${lastStatus}|${thinkingLen}|${responseLen}|${toolCalls.length}|${runningToolSteps.length}|${activeToolName}|${activeToolCallId}`;
            const prevAct=liveActivityByConv.get(conversationId);
            const nowMs=Date.now();
            if(prevAct&&prevAct.sig===activitySig){
              lastActivityAtMs=prevAct.atMs;
            }else{
              lastActivityAtMs=nowMs;
              if(liveActivityByConv.size>=32){
                const oldestKey=liveActivityByConv.keys().next().value;
                if(oldestKey!==undefined)liveActivityByConv.delete(oldestKey);
              }
              liveActivityByConv.set(conversationId,{sig:activitySig,atMs:nowMs});
            }
          }else{
            liveActivityByConv.delete(conversationId);
          }
          live={
            waiting,
            lastCase,
            lastStatus,
            hasThinking:Boolean(typeof val.thinking==='string'&&val.thinking.trim()),
            hasResponse:Boolean(responseText.trim()),
            toolCallCount:toolCalls.length,
            toolName,
            ...(activeToolName?{activeToolName}:{}),
            ...(activeToolCallId?{activeToolCallId}:{}),
            errorText,
            genError,
            ...(quotaExhausted?{quotaExhausted}:{}),
            ...(Number.isFinite(lastActivityAtMs)?{lastActivityAtMs}:{})
          };
        }
      }
    }catch{}
    const storeState=preloadedStoreState??store()?.getState?.();
    const resolvedChildren=activeChildren??collectActiveChildren(storeState,currentConversationId()).children;
    const summary=storeState?.trajectorySummaries?.summaries?.[conversationId];
    const rawNotFullyIdle=Boolean(summary?.notFullyIdle);
    const allSubagents=subagents(conversationId, resolvedChildren, storeState, preloadedById);
    const activeSubagents=allSubagents
      .filter(s=>s.status==='running'||s.status==='stopping')
      .map(s=>({title:s.title,status:s.status,...(s.isSideQuestion?{isSideQuestion:true}:{})}));
    let hasAnonymousSideQuestion=false,hasAnonymousSubagent=false;
    if(resolvedChildren&&typeof resolvedChildren[Symbol.iterator]==='function'){
      for(const [,child] of resolvedChildren){
        if(child?.rootId!==conversationId||!child.anonymous)continue;
        if(child.isSideQuestion)hasAnonymousSideQuestion=true;
        else hasAnonymousSubagent=true;
      }
    }
    const hasRealActiveSubagent=hasAnonymousSubagent||activeSubagents.some(s=>!s.isSideQuestion);
    const hasActiveSideQuestion=hasAnonymousSideQuestion||activeSubagents.some(s=>Boolean(s.isSideQuestion));
    const hasOnlySideQuestions=hasActiveSideQuestion&&!hasRealActiveSubagent;
    const hasCompletedRealSubagent=allSubagents.some(s=>!s.isSideQuestion&&(s.status==='done'||s.status==='killed'));
    const isLiveSwarmSelf=Boolean(
      summary
      &&!summary.killed
      &&isChildSummaryEntry(conversationId,summary)
      &&isSwarmWorkerSummary(summary)
      &&resolvedChildren?.has?.(conversationId)
    );
    // Suppress stale summary.notFullyIdle left behind after subagents finish when the main turn
    // is idle, has no live steps, and ended with a response-only plannerResponse.
    const staleNotFullyIdle=Boolean(
      rawNotFullyIdle
      &&state.status===1
      &&!hasRealActiveSubagent
      &&!isLiveSwarmSelf
      &&hasCompletedRealSubagent
      &&live
      &&!live.waiting
      &&!turnHasLiveStep
      &&live.lastCase==='plannerResponse'
      &&live.hasResponse
      &&live.toolCallCount===0
    );
    const notFullyIdle=rawNotFullyIdle&&!staleNotFullyIdle;
    const rawTerm=state.executorMetadata?.terminationReason;
    const terminationReason=(rawTerm!=null&&rawTerm!==0)
      ?rawTerm
      :(summary?.latestExecutorTerminationReason??summary?.terminationReason??rawTerm);
    return {
      conversationId,status:state.status,turnStartStepIndex:hasTurnStart?turnStartStepIndex:null,terminationReason,
      ...(isSystemTurn?{isSystemTurn:true}:{}),
      ...(Number.isInteger(userTurnStartStepIndex)&&userTurnStartStepIndex!==turnStartStepIndex?{userTurnStartStepIndex}:{}),
      ...(notFullyIdle?{notFullyIdle:true}:{}),
      ...(staleNotFullyIdle?{staleNotFullyIdle:true}:{}),
      ...(activeSubagents.length?{activeSubagents}:{}),
      ...(hasOnlySideQuestions?{hasOnlySideQuestions:true}:{}),
      ...(live?{live}:{})
    };
  }
  function isSideQuestionSummary(entry) {
    if (!entry) return false;
    const meta = entry.trajectoryMetadata || {};
    return entry.trajectoryType === 22 || meta.trajectoryType === 22
      || Boolean(entry.isSideQuestion || meta.isSideQuestion)
      || Boolean(
        entry.baseTrajectoryIdentifier?.identifier?.value
        || meta.baseTrajectoryIdentifier?.identifier?.value
        || entry.parentCascadeId
        || meta.parentCascadeId
      );
  }
  const SWARM_WORKER_LABEL_RE = /^(?:Swarm Worker|蜂群成员|蜂群成員|Swarm-Mitglied|Trabajador del enjambre|Membre de l[’']essaim|スウォームメンバー|스웜 워커|Agente do Swarm|Участник роя|สมาชิก Swarm|Sürü Çalışanı|Thành viên Swarm)\s*[(（].+[)）]$/;
  function isSwarmWorkerSummary(entry) {
    if (!entry || typeof entry !== 'object' || isSideQuestionSummary(entry)) return false;
    const meta = entry.trajectoryMetadata || {};
    const spec = meta.subagentSpec || {};
    if (entry.isSwarmWorker || meta.isSwarmWorker || spec.isSwarmWorker) return true;
    const typeName = String(spec.typeName || entry.typeName || '').trim();
    if (/^swarm(?:[\s_-]?(?:worker|monitor|narrator))?$/i.test(typeName)) return true;
    const role = String(spec.role || '').trim();
    const summary = String(entry.summary || '').trim();
    return SWARM_WORKER_LABEL_RE.test(role) || SWARM_WORKER_LABEL_RE.test(summary);
  }
  function parentIdOfSummary(entry) {
    if (!entry) return '';
    const meta = entry.trajectoryMetadata || {};
    return String(
      meta.parentConversationId
      || entry.parentConversationId
      || meta.parentCascadeId
      || entry.parentCascadeId
      || entry.baseTrajectoryIdentifier?.identifier?.value
      || meta.baseTrajectoryIdentifier?.identifier?.value
      || ''
    ).trim();
  }
  function isChildSummary(entry) {
    if (!entry) return false;
    const meta = entry.trajectoryMetadata || {};
    return Boolean(
      parentIdOfSummary(entry)
      || Number(entry.nestingDepth || meta.nestingDepth || 0) > 0
      || isSideQuestionSummary(entry)
    );
  }
  function isChildSummaryEntry(id, entry) {
    if (!entry) return false;
    const root = entry?.trajectoryMetadata?.rootConversationId || entry?.rootConversationId;
    return isChildSummary(entry) || Boolean(root && root !== id);
  }
  const isTerminalReason = reason => [1, 2, 3, 6, 11].includes(reason);
  function rootOfSummary(byId, id) {
    let cur = id;
    for (let depth = 0; depth < 8 && cur; depth++) {
      const item = byId.get(cur);
      const root = item?.trajectoryMetadata?.rootConversationId || item?.rootConversationId;
      if (root && root !== cur) return root;
      const parent = parentIdOfSummary(item);
      if (!parent || parent === cur) return cur;
      cur = parent;
    }
    return cur;
  }
  function inspectChildSummary(entry, waiting = Array.isArray(entry?.waitingSteps) && entry.waitingSteps.length > 0) {
    if (!entry || typeof entry !== 'object') return null;
    if (entry.killed) return { active: false };
    const status = Number(entry.status || 0);
    const reason = entry.executorMetadata?.terminationReason ?? entry.latestExecutorTerminationReason ?? entry.terminationReason;
    const active = status === 2 || status === 3 || status === 4 || waiting
      || (status === 1 && !isTerminalReason(reason) && Boolean(entry.notFullyIdle));
    return active || status === 1 || isTerminalReason(reason) ? { active, waiting, stopping: status === 3 } : null;
  }
  function inspectAgentState(state) {
    const steps = state?.trajectorySlice?.stepsInSlice;
    const turnStart = Array.isArray(state?.turns) ? state.turns.at(-1)?.startStepIndex : null;
    const start = Number(state?.trajectorySlice?.stepsSlice?.startIndex || 0);
    const waiting = (Array.isArray(state?.waitingSteps) && state.waitingSteps.length > 0)
      || (Array.isArray(steps) && Number.isInteger(turnStart)
        && steps.some((step, index) => start + index >= turnStart && step?.status === 9));
    return inspectChildSummary(state, waiting);
  }
  function readAgentStateProvider(provider) {
    try { return provider?.getState?.(); } catch { return null; }
  }
  function sideQuestionReduxStatus(state, byId, sqId, tracked) {
    const summary = byId.get(sqId) ?? state?.trajectorySummaries?.externalSummaries?.[sqId];
    const summaryStatus = inspectChildSummary(summary);
    if (summaryStatus) return summaryStatus;
    // Native side-question history is indexed by the owning conversation.
    const states = state?.sideQuestion?.states;
    const panel = states?.[tracked.parentId];
    const history = Array.isArray(panel?.history) ? panel.history.find(item => item?.cascadeId === sqId) : null;
    const question = states?.[sqId] ?? (panel?.cascadeId === sqId ? panel : history);
    return inspectChildSummary(question) ?? (question?.error ? { active: false } : null);
  }
  function probeSideQuestion(sqId, tracked, now) {
    if (tracked.pendingProbe || now - tracked.lastCheckedAt < SIDE_QUESTION_PROBE_INTERVAL_MS) return;
    tracked.lastCheckedAt = now;
    let svc;
    try { svc = service(); } catch { return; }
    const probe = typeof svc.getCascadeTrajectorySummary === 'function' ? svc.getCascadeTrajectorySummary : svc.getCascadeTrajectory;
    if (typeof probe !== 'function') return;
    const request = {};
    tracked.pendingProbe = request;
    const isCurrent = () => trackedSideQuestions.get(sqId) === tracked && tracked.pendingProbe === request;
    void (async () => {
      let status;
      try {
        const reply = await Promise.resolve().then(() => isCurrent() ? probe.call(svc, { cascadeId: sqId }) : null);
        status = inspectChildSummary(reply?.trajectorySummary ?? reply?.summary) ?? inspectChildSummary(reply);
      } catch (error) {
        if (error?.code === 5 || error?.status === 404) status = { active: false };
      }
      if (!isCurrent()) return;
      tracked.pendingProbe = null;
      if (!status) return;
      const previous = tracked.lastSummaryStatus;
      tracked.lastSummaryStatus = status;
      if (status.active) tracked.lastActiveAt = Date.now();
      if (previous?.active === status.active && previous.waiting === status.waiting && previous.stopping === status.stopping) return;
      for (const listener of storeListeners) {
        try { listener(); } catch {}
      }
    })();
  }
  function backgroundSideQuestionStatus(state, byId, sqId, tracked, now) {
    const reduxStatus = sideQuestionReduxStatus(state, byId, sqId, tracked);
    if (reduxStatus) {
      tracked.pendingProbe = null;
      tracked.lastSummaryStatus = reduxStatus;
      if (reduxStatus.active) tracked.lastActiveAt = now;
      return reduxStatus;
    }
    const snapshot = readAgentStateProvider(tracked.provider);
    // A shared provider can expose the focused tab's idle state with no conversation ID.
    const providerStatus = snapshot?.conversationId === sqId
      ? inspectAgentState(snapshot) : null;
    if (providerStatus?.active === false || tracked.lastSummaryStatus.active === false) return { active: false };
    // Detached providers can retain an active snapshot after they stop receiving updates.
    if (now - tracked.lastActiveAt >= SIDE_QUESTION_UNVERIFIED_TTL_MS) return { active: false };
    probeSideQuestion(sqId, tracked, now);
    return tracked.lastSummaryStatus;
  }
  function runningConversationIds() {
    const ids = new Set();
    const isActiveSummary = (summary, staleIdle = false) => {
      if (!summary || summary.killed) return false;
      const st = summary.status;
      if (st === 2 || st === 4) return true;
      const term = summary.latestExecutorTerminationReason ?? summary.terminationReason;
      if (st === 1 && !staleIdle && !isTerminalReason(term) && Boolean(summary.notFullyIdle)) return true;
      return false;
    };
    const isActiveExec = exec => {
      if (!exec) return false;
      if (exec.status === 2 || exec.status === 4) return true;
      if (exec.activeSubagents?.length) return true;
      if (exec.status === 1 && !isTerminalReason(exec.terminationReason) && Boolean(exec.notFullyIdle)) return true;
      return false;
    };
    const activeCid = currentConversationId();
    try {
      const state = store()?.getState?.();
      const { byId, children, knownSideQuestions } = collectActiveChildren(state, activeCid);
      const activeExec = activeCid ? executionState(activeCid, children, state, byId) : null;
      for (const [cid, summary] of byId) {
        // Child summaries (including filtered zombie subagents) are contributed solely via `children`.
        if (knownSideQuestions.has(cid) || isChildSummaryEntry(cid, summary)) continue;
        const staleIdle = Boolean(cid === activeCid && activeExec?.staleNotFullyIdle);
        if (isActiveSummary(summary, staleIdle)) ids.add(cid);
      }
      for (const [cid, child] of children) {
        if (!child.anonymous) ids.add(cid);
        ids.add(child.rootId);
      }
      if (activeCid && isActiveExec(activeExec)) ids.add(activeCid);
    } catch {}
    return [...ids];
  }
  function collectActiveChildren(state, activeCid) {
    const summaries = state?.trajectorySummaries?.summaries;
    const byId = new Map(Object.entries(summaries || {}).filter(([, entry]) => !isAutoCommitTrajectory(entry)));
    const children = new Map();
    const knownSideQuestions = new Set(trackedSideQuestions.keys());
    if (disposed) return { byId, children, knownSideQuestions };
    const mounted = new Set();
    const now = Date.now();
    const record = (id, rootId, status, anonymous = false, isSideQuestion = false) => {
      if (!status?.active || !rootId || rootId === id) return;
      const entry = byId.get(id);
      const modifiedSec = Number(entry?.lastModifiedTime?.seconds || entry?.trajectoryMetadata?.createdAt?.seconds || entry?.createdTime?.seconds || 0);
      children.set(id, { rootId, waiting: status.waiting, stopping: status.stopping, modifiedSec, anonymous, isSideQuestion: Boolean(isSideQuestion) });
    };
    try {
      const inputs = typeof document?.querySelectorAll === 'function'
        ? [...document.querySelectorAll('[aria-label="Message input"],[data-agy-original-aria-label="Message input"],[data-testid="agent-input-box"]')]
        : [];
      const visitedEls = new Set();
      let domSeq = 0;
      for (const el of inputs) {
        if (!el || visitedEls.has(el)) continue;
        visitedEls.add(el);
        let isSideQuestion = Boolean(el.closest?.('[data-testid="side-question-tab-conversation"]'));
        let parentId = '';
        let sqId = '';
        let ancestorId = '';
        let agentState = null;
        let provider = null;
        let fiberActive = false;
        for (let node = fiber(el); node; node = node.return) {
          const p = node.memoizedProps;
          if (!p || typeof p !== 'object') continue;
          isSideQuestion ||= isSideQuestionSummary(p) || isSideQuestionSummary(p.value);
          if (!parentId) {
            const candParent = p.parentCascadeId || p.parentConversationId || p.value?.parentCascadeId || p.value?.parentConversationId || p.baseTrajectoryIdentifier?.identifier?.value || p.value?.baseTrajectoryIdentifier?.identifier?.value;
            if (typeof candParent === 'string' && candParent.trim()) parentId = candParent.trim();
          }
          const candId = p.conversationId || p.effectiveCascadeId || p.cascadeId || p.value?.cascadeId || p.value?.cascadeContext?.cascadeId || p.value?.cascadeContext?.state?.conversationId;
          if (typeof candId === 'string' && candId.trim()) {
            const trimmed = candId.trim();
            if (!sqId) sqId = trimmed;
            else if (!ancestorId && trimmed !== sqId) ancestorId = trimmed;
          }
          if (!agentState) {
            const candidate = p.value?.cascadeContext?.state?.agentStateProvider
              || p.value?.agentStateProvider || p.agentStateProvider
              || (sqId && typeof p.value?.getAgentStates === 'function' ? p.value.peek?.(sqId) : null);
            const snapshot = readAgentStateProvider(candidate);
            const st = snapshot || p.agentState;
            if (st && typeof st === 'object') {
              const stCid = typeof st.conversationId === 'string' ? st.conversationId.trim() : '';
              const matchesSelf = !sqId || !stCid || stCid === sqId;
              const matchesParentOnly = Boolean(stCid && parentId && stCid === parentId && parentId !== sqId);
              if (matchesSelf && !matchesParentOnly) {
                agentState = st;
                provider = snapshot ? candidate : null;
              }
            }
          }
          if (p.isRunning === true || p.isGenerating === true || p.isStreaming === true) fiberActive = true;
        }
        if (!sqId && typeof agentState?.conversationId === 'string' && agentState.conversationId.trim()) {
          sqId = agentState.conversationId.trim();
        }
        if (isAutoCommitTrajectory(agentState) || isAutoCommitTrajectory(summaries?.[sqId])) continue;
        const sqSummary = byId.get(sqId);
        const tracked = trackedSideQuestions.get(sqId);
        isSideQuestion ||= Boolean(tracked) || isSideQuestionSummary(sqSummary);
        const resolvedParent = parentId || parentIdOfSummary(sqSummary)
          || tracked?.parentId
          || (isSideQuestion ? ancestorId || (activeCid !== sqId ? activeCid : '') : '');
        if (!resolvedParent || resolvedParent === sqId) continue;
        const rootId = trackedSideQuestions.get(resolvedParent)?.rootId || rootOfSummary(byId, resolvedParent);
        const liveState = inspectAgentState(agentState);
        const summaryState = inspectChildSummary(sqSummary);
        const status = liveState ?? (fiberActive && !summaryState?.active ? { active: true } : summaryState);
        if (isSideQuestion && sqId && rootId !== sqId) {
          mounted.add(sqId);
          knownSideQuestions.add(sqId);
          if (status?.active) {
            trackedSideQuestions.set(sqId, {
              rootId, parentId: resolvedParent, provider, lastActiveAt: now,
              lastCheckedAt: tracked?.lastCheckedAt ?? -Infinity, lastSummaryStatus: status, pendingProbe: null
            });
          } else {
            trackedSideQuestions.delete(sqId);
          }
        }
        record(sqId || `dom-sq:${rootId}:${++domSeq}`, rootId, status, !sqId, isSideQuestion);
      }
    } catch {}
    for (const [sqId, tracked] of trackedSideQuestions) {
      if (isAutoCommitTrajectory(summaries?.[sqId])) { trackedSideQuestions.delete(sqId); continue; }
      if (mounted.has(sqId)) continue;
      const status = backgroundSideQuestionStatus(state, byId, sqId, tracked, now);
      if (status.active) record(sqId, tracked.rootId, status, false, true);
      else trackedSideQuestions.delete(sqId);
    }
    const nowSec = Math.floor(now / 1000);
    const ZOMBIE_PARENT_MOVED_ON_SEC = 60;
    const ZOMBIE_LONG_IDLE_SEC = 600;
    const ZOMBIE_SWARM_LONG_IDLE_SEC = 2 * 3600;
    // Background jobs end when Antigravity restarts, so a worker last updated before this window opened is not waiting on one.
    const windowOpenedSec = Math.floor((Number(globalThis.performance?.timeOrigin) || 0) / 1000);
    const readModSec = entry => {
      const raw = entry?.lastModifiedTime?.seconds;
      if (raw === null || raw === undefined || raw === '') return 0;
      const sec = Number(raw);
      return Number.isFinite(sec) && sec > 0 ? sec : 0;
    };
    const rememberPrunedZombie = (id, modSec) => {
      if (!id || !(modSec > 0)) return;
      prunedZombieModSec.delete(id);
      prunedZombieModSec.set(id, modSec);
      if (prunedZombieModSec.size > PRUNED_ZOMBIE_CACHE_LIMIT) {
        const oldestKey = prunedZombieModSec.keys().next().value;
        if (oldestKey !== undefined) prunedZombieModSec.delete(oldestKey);
      }
    };
    const summaryStatusById = new Map();
    for (const [id, entry] of byId) {
      if (knownSideQuestions.has(id) || !isChildSummaryEntry(id, entry)) continue;
      const st = inspectChildSummary(entry);
      if (st) summaryStatusById.set(id, st);
    }
    for (const [id, st] of summaryStatusById) {
      const prevPruned = prunedZombieModSec.get(id);
      if (prevPruned === undefined) continue;
      const entry = byId.get(id);
      const curModSec = readModSec(entry);
      if (!st?.active || Number(entry?.status || 0) !== 1 || st.waiting || st.stopping || (curModSec > 0 && curModSec !== prevPruned)) {
        prunedZombieModSec.delete(id);
      }
    }
    const ancestorMovedOn = (entry, rootId, childModSec) => {
      if (childModSec <= 0) return false;
      const visited = new Set();
      let curId = parentIdOfSummary(entry) || rootId;
      for (let depth = 0; depth < 8 && curId && !visited.has(curId); depth++) {
        visited.add(curId);
        const anc = byId.get(curId);
        if (!anc) break;
        const ancKilled = Boolean(anc.killed);
        const ancStatus = Number(anc.status || 0);
        const ancWaiting = Array.isArray(anc.waitingSteps) && anc.waitingSteps.length > 0;
        const ancReason = anc.executorMetadata?.terminationReason ?? anc.latestExecutorTerminationReason ?? anc.terminationReason;
        const ancLiveSwarm = Boolean(
          isChildSummaryEntry(curId, anc)
          && isSwarmWorkerSummary(anc)
          && !ancKilled
          && !isTerminalReason(ancReason)
          && anc.notFullyIdle
          && summaryStatusById.get(curId)?.active !== false
        );
        // Only treat a non-running, non-waiting, non-live-Swarm ancestor (or any killed ancestor) as having moved on.
        if (!ancKilled && (ancStatus === 2 || ancStatus === 3 || ancStatus === 4 || ancWaiting || ancLiveSwarm)) break;
        const ancModSec = readModSec(anc);
        if (ancModSec > 0 && ancModSec - childModSec >= ZOMBIE_PARENT_MOVED_ON_SEC) return true;
        if (curId === rootId) break;
        curId = parentIdOfSummary(anc) || rootId;
      }
      return false;
    };
    // Preserve parents of already-detected DOM/tracked children when pruning summary zombies.
    const liveExternalParentIds = new Set();
    for (const [cid, child] of children) {
      const pid = trackedSideQuestions.get(cid)?.parentId || parentIdOfSummary(byId.get(cid)) || child?.rootId;
      if (pid) liveExternalParentIds.add(pid);
    }
    // Converge bottom-up so nested idle zombie chains (child -> parent) are pruned cleanly.
    const maxPasses = Math.max(1, summaryStatusById.size);
    for (let pass = 0; pass < maxPasses; pass++) {
      const activeParentIds = new Set(liveExternalParentIds);
      for (const [id, st] of summaryStatusById) {
        if (!st?.active) continue;
        const pid = parentIdOfSummary(byId.get(id));
        if (pid) activeParentIds.add(pid);
      }
      let pruned = false;
      for (const [id, st] of summaryStatusById) {
        if (!st?.active || st.waiting || st.stopping || activeParentIds.has(id)) continue;
        const entry = byId.get(id);
        // Idle subagent (status=1) with no active descendants and only a stale notFullyIdle flag.
        if (Number(entry?.status || 0) !== 1 || !entry?.notFullyIdle) continue;
        const childModSec = readModSec(entry);
        const rootId = rootOfSummary(byId, id);
        const rootEntry = rootId && rootId !== id ? byId.get(rootId) : null;
        const rootInactive = Boolean(rootEntry?.annotations?.archived || rootEntry?.killed);
        const hasEpochSec = childModSec >= 1_000_000_000 && childModSec < 1e11;
        if (rootInactive) {
          summaryStatusById.set(id, { active: false, waiting: false, stopping: false });
          pruned = true;
          continue;
        }
        if (isSwarmWorkerSummary(entry) && !(hasEpochSec && childModSec < windowOpenedSec)) {
          // Live Swarm workers have an explicit killed lifecycle and routinely park on long background tasks.
          // They still expire: automatic account switching and updates wait for everything counted as running.
          if (hasEpochSec && (nowSec - childModSec >= ZOMBIE_SWARM_LONG_IDLE_SEC)) {
            summaryStatusById.set(id, { active: false, waiting: false, stopping: false });
            pruned = true;
          }
          continue;
        }
        const prevPrunedMod = prunedZombieModSec.get(id);
        const alreadyPruned = prevPrunedMod !== undefined && childModSec > 0 && prevPrunedMod === childModSec;
        const movedOn = alreadyPruned || ancestorMovedOn(entry, rootId, childModSec);
        const longIdle = hasEpochSec && (nowSec - childModSec >= ZOMBIE_LONG_IDLE_SEC);
        if (movedOn || longIdle) {
          summaryStatusById.set(id, { active: false, waiting: false, stopping: false });
          if (childModSec > 0) rememberPrunedZombie(id, childModSec);
          pruned = true;
        }
      }
      if (!pruned) break;
    }
    for (const [id, st] of summaryStatusById) {
      const entry = byId.get(id);
      record(id, rootOfSummary(byId, id), st, false, isSideQuestionSummary(entry));
    }
    return { byId, children, knownSideQuestions };
  }
  function runningConversations() {
    const state = store()?.getState?.();
    const summaries = state?.trajectorySummaries?.summaries;
    const dir = conversationDirectory(state);
    const activeCid = currentConversationId();
    const { byId, children, knownSideQuestions } = collectActiveChildren(state, activeCid);
    const activeExec = activeCid ? executionState(activeCid, children, state, byId) : null;
    const activeChildrenByRoot = new Map();
    const childWaitingIds = new Set();
    const childRunningIds = new Set();
    const childStoppingIds = new Set();
    const childUpdatedSec = new Map();
    const sideQuestionsByRoot = new Map();
    const recordActiveChild = (rootId, childKey, { waiting = false, stopping = false, modifiedSec = 0 } = {}) => {
      if (!rootId || rootId === childKey) return;
      let set = activeChildrenByRoot.get(rootId);
      if (!set) { set = new Set(); activeChildrenByRoot.set(rootId, set); }
      set.add(childKey);
      if (waiting) childWaitingIds.add(rootId);
      else if (stopping) childStoppingIds.add(rootId);
      else childRunningIds.add(rootId);
      if (modifiedSec > (childUpdatedSec.get(rootId) || 0)) childUpdatedSec.set(rootId, modifiedSec);
    };
    for (const [id, child] of children) {
      recordActiveChild(child.rootId, id, child);
      if (!child.isSideQuestion || child.anonymous) continue;
      const summary = byId.get(id) ?? state?.trajectorySummaries?.externalSummaries?.[id];
      const fork = state?.ephemeralFork?.forks?.[id];
      const ownerId = trackedSideQuestions.get(id)?.parentId || parentIdOfSummary(summary) || fork?.parentConversationId || child.rootId;
      const title = [byId.get(ownerId)?.annotations?.sideQuestionTitles?.[id], fork?.question, resolveSummaryTitle(id, summary)]
        .find(value => typeof value === 'string' && value.trim());
      const snippet = title?.replace(/\s+/g, ' ').trim() || '';
      const list = sideQuestionsByRoot.get(child.rootId) || [];
      list.push({
        id,
        title: snippet.length > 120 ? snippet.slice(0, 119).trimEnd() + '…' : snippet,
        status: child.waiting ? 'waiting' : child.stopping ? 'stopping' : 'running'
      });
      sideQuestionsByRoot.set(child.rootId, list);
    }
    const items = [];
    const seen = new Set();
    const addOrInspect = (id, summary) => {
      if (!id || seen.has(id) || isAutoCommitTrajectory(summary)) return;
      const meta = summary?.trajectoryMetadata || {};
      const isSub = knownSideQuestions.has(id) || children.has(id) || isChildSummaryEntry(id, summary);
      if (isSub || summary?.annotations?.archived || summary?.killed) return;
      const st = Number(summary?.status || 0);
      const termReason = summary?.latestExecutorTerminationReason ?? summary?.terminationReason;
      const summaryWaiting = Array.isArray(summary?.waitingSteps) && summary.waitingSteps.length > 0;
      const subCount = activeChildrenByRoot.get(id)?.size || 0;
      const hasChildren = Boolean(summary?.hasRunningSubagents || summary?.hasActiveChildren);
      const staleIdle = Boolean(id === activeCid && activeExec?.staleNotFullyIdle);
      const isActiveFromSummary = st === 2 || st === 3 || st === 4 || summaryWaiting || (!staleIdle && hasChildren) || subCount > 0 || (!staleIdle && !isTerminalReason(termReason) && Boolean(summary?.notFullyIdle));
      const isActiveFromExec = Boolean(id === activeCid && activeExec && (
        activeExec.status === 2 || activeExec.status === 3 || activeExec.status === 4
        || Boolean(activeExec.activeSubagents?.length)
        || (activeExec.status === 1 && !isTerminalReason(activeExec.terminationReason) && Boolean(activeExec.notFullyIdle))
      ));
      if (!isActiveFromSummary && !isActiveFromExec) return;
      seen.add(id);
      const dirEntry = dir.byId?.[id] || null;
      const execWaiting = Boolean(id === activeCid && activeExec?.live?.waiting);
      const mainRunning = st === 2 || st === 4 || Boolean(id === activeCid && activeExec && (activeExec.status === 2 || activeExec.status === 4));
      const mainStopping = st === 3 || Boolean(id === activeCid && activeExec?.status === 3);
      const onlyChildStopping = !mainRunning && !mainStopping && childStoppingIds.has(id) && !childRunningIds.has(id) && !childWaitingIds.has(id);
      const resolvedStatus = (summaryWaiting || execWaiting || childWaitingIds.has(id))
        ? 'waiting'
        : (mainStopping || onlyChildStopping)
          ? 'stopping'
          : 'running';
      const totalSub = Math.max(subCount, id === activeCid ? (activeExec?.activeSubagents?.length || 0) : 0);
      const modifiedSec = Math.max(
        Number(summary?.lastModifiedTime?.seconds || meta.createdAt?.seconds || summary?.createdTime?.seconds || 0),
        childUpdatedSec.get(id) || 0
      );
      const updatedAtMs = dirEntry?.updatedAtMs || (modifiedSec > 0 ? modifiedSec * 1000 : 0);
      items.push({
        id,
        title: dirEntry?.title || resolveSummaryTitle(id, summary) || id,
        projectId: dirEntry?.projectId || String(meta.projectId || summary?.projectId || '').trim(),
        projectName: dirEntry?.projectName || '',
        status: resolvedStatus,
        activeSubagents: totalSub,
        ...(sideQuestionsByRoot.has(id) ? { sideQuestions: sideQuestionsByRoot.get(id) } : {}),
        stepCount: Number(summary?.stepCount || 0),
        updatedAtMs,
        isCurrent: id === activeCid,
        archived: Boolean(summary?.annotations?.archived),
        pinned: Boolean(summary?.annotations?.pinned),
        markedAsUnread: Boolean(summary?.annotations?.markedAsUnread)
      });
    };
    if (summaries && typeof summaries === 'object') {
      for (const [id, summary] of Object.entries(summaries)) addOrInspect(id, summary);
    }
    for (const rootId of activeChildrenByRoot.keys()) {
      if (!seen.has(rootId)) addOrInspect(rootId, summaries?.[rootId] || {});
    }
    if (activeCid && !seen.has(activeCid) && activeExec) {
      addOrInspect(activeCid, summaries?.[activeCid] || {});
    }
    const rank = status => status === 'waiting' ? 0 : status === 'running' ? 1 : 2;
    return items.sort((a, b) => (rank(a.status) - rank(b.status)) || ((b.updatedAtMs || 0) - (a.updatedAtMs || 0)) || a.id.localeCompare(b.id));
  }
  const optimisticTitles=new Map();
  const optimisticUnread=new Map();
  const OPTIMISTIC_TTL_MS=15000;
  function notifyStoreListeners() {
    for(const listener of [...storeListeners]){
      try{listener();}catch{}
    }
  }
  function resolveSummaryTitle(id, summary) {
    const storeTitle=String(summary?.annotations?.title||summary?.summary||'').trim();
    const pending=optimisticTitles.get(id);
    if(pending){
      if(Date.now()-pending.atMs>OPTIMISTIC_TTL_MS){
        optimisticTitles.delete(id);
      }else if(storeTitle&&storeTitle===pending.title){
        optimisticTitles.delete(id);
      }else{
        return pending.title;
      }
    }
    return storeTitle;
  }
  function resolveOptimisticUnread(id, computedUnread) {
    const pending=optimisticUnread.get(id);
    if(!pending)return computedUnread;
    if(Date.now()-pending.atMs>OPTIMISTIC_TTL_MS||computedUnread===pending.unread){
      optimisticUnread.delete(id);
      return computedUnread;
    }
    return pending.unread;
  }
  async function updateConversationAnnotationsRpc(conversationId, patch) {
    if(!conversationId||typeof conversationId!=='string'||disposed)return {ok:false,error:'Invalid conversationId'};
    const svc=service();
    if(typeof svc?.updateConversationAnnotations!=='function')return {ok:false,error:'updateConversationAnnotations unavailable'};
    let annotations=patch;
    try{
      const annSchemas=(typeof YF==='object'&&YF)||globalThis.YF||globalThis.__agyNativeBindings?.YF||globalThis.__agyNativeBindings?.bindings?.YF;
      const schema=annSchemas?.ConversationAnnotationsSchema;
      const createMsg=(typeof Wb==='function'&&Wb)||globalThis.Wb||globalThis.__agyNativeBindings?.Wb||globalThis.__agyNativeBindings?.bindings?.Wb;
      if(schema&&typeof createMsg==='function')annotations=createMsg(schema,patch);
    }catch{}
    await svc.updateConversationAnnotations([conversationId],annotations,true);
    return {ok:true};
  }
  async function renameConversation(conversationId, newTitle) {
    const title=String(newTitle??'').trim();
    if(!conversationId||!title)return {ok:false,error:'Title cannot be empty'};
    try{
      const res=await updateConversationAnnotationsRpc(conversationId,{title});
      if(!res.ok)return res;
      optimisticTitles.set(conversationId,{title,atMs:Date.now()});
      notifyStoreListeners();
      return {ok:true,title};
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  async function setConversationUnread(conversationId, unread) {
    if(!conversationId||typeof conversationId!=='string'||disposed)return {ok:false,error:'Invalid conversationId'};
    const nextUnread=Boolean(unread);
    try{
      const s=store()?.getState?.();
      const summary=s?.trajectorySummaries?.summaries?.[conversationId];
      const lastModSec=Number(summary?.lastModifiedTime?.seconds||0);
      const nowSec=Math.max(lastModSec,Math.floor(Date.now()/1000))+1;
      const patch=nextUnread
        ? {markedAsUnread:true}
        : {markedAsUnread:false,lastUserViewTime:{seconds:BigInt(nowSec),nanos:0}};
      const res=await updateConversationAnnotationsRpc(conversationId,patch);
      if(!res.ok)return res;
      optimisticUnread.set(conversationId,{unread:nextUnread,atMs:Date.now()});
      notifyStoreListeners();
      return {ok:true,unread:nextUnread};
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  async function setConversationPinned(conversationId, pinned) {
    try{
      const res=await updateConversationAnnotationsRpc(conversationId,{pinned:Boolean(pinned)});
      if(res.ok)notifyStoreListeners();
      return res;
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  async function setConversationArchived(conversationId, archived) {
    try{
      const res=await updateConversationAnnotationsRpc(conversationId,{archived:Boolean(archived)});
      if(res.ok)notifyStoreListeners();
      return res;
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  async function stopConversation(conversationId) {
    if(!conversationId||typeof conversationId!=='string'||disposed)return {ok:false,error:'Invalid conversationId'};
    try{
      const svc=service();
      if(typeof svc?.cancelCascadeInvocation==='function'){
        await svc.cancelCascadeInvocation({cascadeId:conversationId});
        notifyStoreListeners();
        return {ok:true};
      }
      if(typeof svc?.cancelCascadeSteps==='function'){
        await svc.cancelCascadeSteps({cascadeId:conversationId});
        notifyStoreListeners();
        return {ok:true};
      }
      return {ok:false,error:'stop unavailable'};
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  async function deleteConversation(conversationId) {
    if(!conversationId||typeof conversationId!=='string'||disposed)return {ok:false,error:'Invalid conversationId'};
    try{
      const svc=service();
      if(typeof svc?.deleteCascadeTrajectory!=='function')return {ok:false,error:'deleteCascadeTrajectory unavailable'};
      await svc.deleteCascadeTrajectory(conversationId);
      optimisticTitles.delete(conversationId);
      optimisticUnread.delete(conversationId);
      notifyStoreListeners();
      return {ok:true};
    }catch(error){
      return {ok:false,error:error?.message||String(error)};
    }
  }
  let unreadCacheRefs = null, unreadCacheToken = null;
  let runningCacheRefs = null, runningCacheToken = null;
  function sidebarCacheState(kind) {
    if (optimisticTitles.size || optimisticUnread.size) return null;
    const s = store()?.getState?.();
    if (!s) return null;
    const summaries = s?.trajectorySummaries?.summaries || null;
    const projects = s?.projects?.projects || s?.workspaces?.workspaces || null;
    if (kind === 'unread') {
      const localViewed = s?.conversation?.localLastViewedTimes || null;
      if (unreadCacheRefs && unreadCacheRefs[0] === summaries && unreadCacheRefs[1] === localViewed && unreadCacheRefs[2] === projects) {
        return unreadCacheToken;
      }
      unreadCacheRefs = [summaries, localViewed, projects];
      unreadCacheToken = {};
      return unreadCacheToken;
    }
    if (kind === 'running') {
      if (trackedSideQuestions.size || document.querySelector?.('[data-testid="side-question-tab-conversation"]')) return null;
      const activeCid = currentConversationId();
      const liveState = activeCid ? readLiveAgentState(activeCid) : null;
      const liveSig = liveState
        ? `${liveState.status || 0}|${liveState.executorMetadata?.terminationReason ?? ''}|${liveState.turns?.length || 0}|${liveState.trajectorySlice?.totalStepsLength ?? liveState.trajectorySlice?.stepsInSlice?.length ?? 0}|${liveState.waitingSteps?.length || 0}`
        : '';
      const externalSummaries = s?.trajectorySummaries?.externalSummaries || null;
      if (runningCacheRefs && runningCacheRefs[0] === summaries && runningCacheRefs[1] === externalSummaries && runningCacheRefs[2] === projects && runningCacheRefs[3] === activeCid && runningCacheRefs[4] === liveSig) {
        return runningCacheToken;
      }
      runningCacheRefs = [summaries, externalSummaries, projects, activeCid, liveSig];
      runningCacheToken = {};
      return runningCacheToken;
    }
    return s;
  }
  function activeChildStatusMap(rootIds = [], activeCid = currentConversationId()) {
    const activeIds = new Map();
    if (disposed) return activeIds;
    const record = (id, status = 'running') => {
      const cid = String(id || '').trim();
      if (!cid) return;
      if (!activeIds.has(cid) || status === 'waiting') activeIds.set(cid, status);
    };
    const state = store()?.getState?.();
    const { byId, children, knownSideQuestions } = collectActiveChildren(state, activeCid);
    const exec = activeCid ? executionState(activeCid, children, state, byId) : null;
    for (const [cid, entry] of byId) {
      // Child summaries (including filtered zombie subagents) and known side questions
      // are contributed exclusively via `children` below.
      if (!entry || entry.killed || knownSideQuestions.has(cid) || isChildSummaryEntry(cid, entry)) continue;
      const st = Number(entry.status || 0);
      const waiting = Array.isArray(entry.waitingSteps) && entry.waitingSteps.length > 0;
      const term = entry.latestExecutorTerminationReason ?? entry.terminationReason;
      const staleIdle = Boolean(cid === activeCid && exec?.staleNotFullyIdle);
      if (waiting) record(cid, 'waiting');
      else if (st === 3) record(cid, 'stopping');
      else if (st === 2 || st === 4 || (st === 1 && !staleIdle && !isTerminalReason(term) && Boolean(entry.notFullyIdle))) {
        record(cid, 'running');
      }
    }
    for (const [cid, child] of children) {
      const st = child.waiting ? 'waiting' : child.stopping ? 'stopping' : 'running';
      if (!child.anonymous) record(cid, st);
      record(child.rootId, st);
    }
    if (activeCid && exec) {
      if (exec.status === 2 || exec.status === 4 || exec.activeSubagents?.length || (exec.status === 1 && !isTerminalReason(exec.terminationReason) && Boolean(exec.notFullyIdle))) {
        record(activeCid, exec.live?.waiting ? 'waiting' : 'running');
      } else if (exec.status === 3) {
        record(activeCid, 'stopping');
      }
      if (Array.isArray(exec.activeSubagents)) {
        for (const entry of exec.activeSubagents) {
          const id = typeof entry === 'string' ? entry : (entry?.id || entry?.conversationId || entry?.cascadeId || '');
          if (id) record(id, 'running');
        }
      }
    }
    const rootSet = new Set(Array.isArray(rootIds) ? rootIds.filter(Boolean) : []);
    if (activeCid) rootSet.add(activeCid);
    if (rootSet.size) {
      for (const [cid, child] of children) {
        if (!child.anonymous && rootSet.has(child.rootId)) {
          record(cid, child.waiting ? 'waiting' : child.stopping ? 'stopping' : 'running');
        }
      }
    }
    return activeIds;
  }
  function subscribeStore(listener) {
    if (typeof listener !== 'function') return () => {};
    try {
      const s = store();
      if (typeof s?.subscribe === 'function') {
        const notify = () => { if (!disposed) listener(); };
        const unsubscribe = s.subscribe(notify);
        storeListeners.add(notify);
        return () => {
          storeListeners.delete(notify);
          unsubscribe?.();
        };
      }
    } catch {}
    return null;
  }
  function collectUnreadEntries(activeId='',focused=true,extraIds=null) {
    const s=store()?.getState?.();
    const summaries=s?.trajectorySummaries?.summaries;
    const hasSummaries=Boolean(summaries&&typeof summaries==='object');
    const localViewed=s?.conversation?.localLastViewedTimes||{};
    const extraSet=new Set();
    if(extraIds&&typeof extraIds!=='string'&&typeof extraIds[Symbol.iterator]==='function'){
      for(const rawId of extraIds){
        if(typeof rawId==='string'&&rawId.trim())extraSet.add(rawId.trim());
      }
    }
    if(!hasSummaries&&extraSet.size===0)return [];
    const activeRootIds=new Set();
    if(hasSummaries){
      const byId=new Map(Object.entries(summaries));
      const isTerminalReason=reason=>reason===2||[1,3,6,11].includes(reason);
      const rootOf=id=>{
        let cur=id;
        for(let depth=0;depth<8&&cur;depth++){
          const item=byId.get(cur);
          const meta=item?.trajectoryMetadata||{};
          const root=meta.rootConversationId||item?.rootConversationId||'';
          if(root&&root!==cur)return root;
          const parent=parentIdOfSummary(item);
          if(!parent||parent===cur)return cur;
          cur=parent;
        }
        return cur;
      };
      for(const [id,entry] of byId){
        if(!entry||isAutoCommitTrajectory(entry)||entry.killed||!isChildSummary(entry))continue;
        const st=Number(entry.status||0);
        const waiting=Array.isArray(entry.waitingSteps)&&entry.waitingSteps.length>0;
        const termReason=entry.latestExecutorTerminationReason??entry.terminationReason;
        const active=st===2||st===3||st===4||waiting||(st===1&&!isTerminalReason(termReason)&&Boolean(entry.notFullyIdle));
        if(active){
          const rootId=rootOf(id);
          if(rootId&&rootId!==id)activeRootIds.add(rootId);
        }
      }
    }
    const entries=[];
    const seen=new Set();
    if(hasSummaries){
      for(const [id,summary] of Object.entries(summaries)){
        seen.add(id);
        if(!summary||isAutoCommitTrajectory(summary)||summary.annotations?.archived||summary.killed||summary.notFullyIdle)continue;
        if(isChildSummary(summary))continue;
        const st=Number(summary.status||0);
        const waiting=Array.isArray(summary.waitingSteps)&&summary.waitingSteps.length>0;
        if(st===2||st===3||st===4||waiting||summary.hasRunningSubagents||summary.hasActiveChildren||activeRootIds.has(id))continue;
        const isManual=Boolean(summary.annotations?.markedAsUnread);
        const isExtra=extraSet.has(id);
        let computedUnread=isManual;
        if(!computedUnread){
          if(!(id===activeId&&focused)){
            const modified=Number(summary.lastModifiedTime?.seconds||0);
            const viewed=Math.max(Number(summary.annotations?.lastUserViewTime?.seconds||0),Number(localViewed[id]||0));
            computedUnread=Boolean(isExtra||(modified>0&&viewed>0&&modified>viewed));
          }
        }
        const effectiveUnread=resolveOptimisticUnread(id,computedUnread);
        if(!effectiveUnread)continue;
        entries.push({id,summary,isManual:effectiveUnread&&(isManual||Boolean(optimisticUnread.get(id)?.unread))});
      }
    }
    for(const id of extraSet){
      if(seen.has(id))continue;
      if(id===activeId&&focused)continue;
      entries.push({id,summary:null,isManual:false});
    }
    return entries;
  }
  function unreadCount(activeId='',focused=true,extraIds=null) {
    return collectUnreadEntries(activeId,focused,extraIds).length;
  }
  function unreadConversations(activeId='',focused=true,extraIds=null) {
    const entries=collectUnreadEntries(activeId,focused,extraIds);
    if(!entries.length)return [];
    const dir=conversationDirectory();
    const items=entries.map(({id,summary,isManual})=>{
      const dirEntry=dir.byId?.[id]||null;
      const meta=summary?.trajectoryMetadata||{};
      const modifiedSec=Number(summary?.lastModifiedTime?.seconds||meta.createdAt?.seconds||summary?.createdTime?.seconds||0);
      const updatedAtMs=dirEntry?.updatedAtMs||(modifiedSec>0?modifiedSec*1000:0);
      return {
        id,
        title:dirEntry?.title||resolveSummaryTitle(id,summary)||id,
        projectId:dirEntry?.projectId||String(meta.projectId||summary?.projectId||'').trim(),
        projectName:dirEntry?.projectName||'',
        status:'unread',
        activeSubagents:0,
        stepCount:Number(summary?.stepCount||0),
        updatedAtMs,
        isCurrent:Boolean(activeId&&id===activeId),
        archived:Boolean(summary?.annotations?.archived),
        pinned:Boolean(summary?.annotations?.pinned),
        markedAsUnread:isManual
      };
    });
    return items.sort((a,b)=>((b.updatedAtMs||0)-(a.updatedAtMs||0))||a.id.localeCompare(b.id));
  }
  function conversationSummary(id,activeId='',focused=true,extraIds=null) {
    if(!id||typeof id!=='string'||isAutoCommitConversation(id))return null;
    const running=runningConversations().find(item=>item.id===id);
    if(running)return running;
    const unread=unreadConversations(activeId,focused,extraIds).find(item=>item.id===id);
    if(unread)return unread;
    const s=store()?.getState?.();
    const summary=s?.trajectorySummaries?.summaries?.[id];
    const dir=conversationDirectory();
    const dirEntry=dir.byId?.[id]||null;
    if(!summary&&!dirEntry)return null;
    const meta=summary?.trajectoryMetadata||{};
    const modifiedSec=Number(summary?.lastModifiedTime?.seconds||meta.createdAt?.seconds||summary?.createdTime?.seconds||0);
    const updatedAtMs=dirEntry?.updatedAtMs||(modifiedSec>0?modifiedSec*1000:0);
    return {
      id,
      title:dirEntry?.title||resolveSummaryTitle(id,summary)||id,
      projectId:dirEntry?.projectId||String(meta.projectId||summary?.projectId||'').trim(),
      projectName:dirEntry?.projectName||'',
      status:'idle',
      activeSubagents:0,
      stepCount:Number(summary?.stepCount||0),
      updatedAtMs,
      isCurrent:Boolean(activeId&&id===activeId),
      archived:Boolean(summary?.annotations?.archived??dirEntry?.archived),
      pinned:Boolean(summary?.annotations?.pinned??dirEntry?.pinned),
      markedAsUnread:Boolean(summary?.annotations?.markedAsUnread)
    };
  }
  function extractWorkspaceUriFromSummary(summary) {
    const meta=summary?.trajectoryMetadata||summary||{};
    const ws=Array.isArray(meta.workspaces)?meta.workspaces[0]:null;
    const candidates=[
      ws?.workspaceFolderAbsoluteUri,
      ws?.gitRootAbsoluteUri,
      ws?.absoluteUri,
      meta.workspaceFolderAbsoluteUri,
      meta.cwdUri,
      meta.workingDirectoryUri,
      summary?.workspaceFolderAbsoluteUri
    ];
    for(const item of candidates){
      if(typeof item==='string'&&item.trim().startsWith('file://'))return item.trim();
    }
    return '';
  }
  function workspaceNameFromUri(uri) {
    if(!uri)return '';
    try{
      const clean=decodeURIComponent(String(uri).split('#')[0].split('?')[0]).replace(/[\\/]+$/,'');
      return clean.split(/[\\/]/).filter(Boolean).pop()||'';
    }catch{return '';}
  }
  function projectFolderUrisFromState(projectId) {
    if(!projectId)return [];
    const uris=[];
    try{
      const list=projectService()?.projectsStateProvider?.getState?.();
      if(!Array.isArray(list))return uris;
      const entry=list.find(p=>String(p?.project?.id||'').trim()===projectId);
      const resources=entry?.project?.projectResources?.resources;
      if(!Array.isArray(resources))return uris;
      for(const res of resources){
        const raw=res?.type?.case==='gitFolder'
          ? res?.type?.value?.folderUri
          : res?.type?.case==='folderUri'
            ? res?.type?.value
            : '';
        if(typeof raw==='string'&&raw.trim().startsWith('file://'))uris.push(raw.trim());
      }
    }catch{}
    return uris;
  }
  function workspaceUris(conversationId='') {
    const out=new Set();
    const s=store()?.getState?.();
    const summaries=s?.trajectorySummaries?.summaries;
    let cid=typeof conversationId==='string'?conversationId.trim():'';
    if(!cid&&typeof location!=='undefined'){
      cid=extractConversationIdFromPath(String(location.pathname||''), { allowComposite: false });
    }
    if(!cid){
      try{const ovId=String(overview()?.cascadeId||'').trim();if(ovId)cid=ovId;}catch{}
    }
    const addProjectById=projId=>{
      if(!projId)return;
      const storeProjects=s?.projects?.projects||s?.workspaces?.workspaces||{};
      const proj=storeProjects?.[projId];
      const projUri=proj?.workspaceFolderAbsoluteUri||proj?.folderUri||proj?.uri||'';
      if(typeof projUri==='string'&&projUri.trim().startsWith('file://'))out.add(projUri.trim());
      for(const u of projectFolderUrisFromState(projId))out.add(u);
    };
    if(cid&&summaries?.[cid]){
      const found=extractWorkspaceUriFromSummary(summaries[cid]);
      if(found)out.add(found);
      const meta=summaries[cid]?.trajectoryMetadata||{};
      const projId=String(meta.projectId||summaries[cid]?.projectId||'').trim();
      addProjectById(projId);
    }
    if(typeof location!=='undefined'){
      try{
        const params=new URLSearchParams(String(location.search||''));
        const projId=String(params.get('project')||'').trim();
        if(projId){
          addProjectById(projId);
          if(!out.size&&summaries&&typeof summaries==='object'){
            let bestUri='',bestTs=-1;
            for(const summary of Object.values(summaries)){
              if(!summary)continue;
              const meta=summary.trajectoryMetadata||{};
              const pid=String(meta.projectId||summary.projectId||'').trim();
              if(pid!==projId)continue;
              const u=extractWorkspaceUriFromSummary(summary);
              if(!u)continue;
              const ts=Number(summary.lastModifiedTime?.seconds||meta.createdAt?.seconds||0);
              if(ts>=bestTs){bestTs=ts;bestUri=u;}
            }
            if(bestUri)out.add(bestUri);
          }
        }
      }catch{}
    }
    return [...out];
  }
  function workspaceUri(conversationId='') {
    return workspaceUris(conversationId)[0]||'';
  }
  function summaryProjectName(summary, projects, projectId) {
    const project=projectId?projects?.[projectId]:null;
    return String(project?.name||project?.title||workspaceNameFromUri(extractWorkspaceUriFromSummary(summary))||'').trim();
  }
  function sidebarTitlePrefixes(ids) {
    const state=store()?.getState?.();
    const summaries=state?.trajectorySummaries?.summaries;
    const projects=state?.projects?.projects||state?.workspaces?.workspaces;
    const prefixes=new Map();
    for(const id of new Set(ids||[])){
      const summary=summaries?.[id];
      if(isAutoCommitTrajectory(summary))continue;
      const title=resolveSummaryTitle(id,summary);
      if(!title||/^\d{2}-\d{2}\s/.test(title))continue;
      const meta=summary?.trajectoryMetadata;
      const seconds=Number(summary?.createdTime?.seconds||meta?.createdAt?.seconds||0);
      if(!(seconds>0))continue;
      const created=new Date(seconds*1000);
      if(!Number.isFinite(created.getTime()))continue;
      const month=String(created.getMonth()+1).padStart(2,'0');
      const day=String(created.getDate()).padStart(2,'0');
      const date=`${month}-${day}`;
      const projectId=String(meta?.projectId||summary?.projectId||'').trim();
      const rawProject=summaryProjectName(summary,projects,projectId);
      const titleProject=title.split(/[｜|]/,1)[0].trim();
      const project=rawProject&&titleProject!==rawProject?rawProject:'';
      prefixes.set(id,{date,project});
    }
    return prefixes;
  }
  function conversationDirectory(preloadedState) {
    const s=preloadedState??store()?.getState?.();
    const summaries=s?.trajectorySummaries?.summaries;
    if(!summaries||typeof summaries!=='object')return {projects:[],byId:{},subagentIds:[]};
    const storeProjects=s?.projects?.projects||s?.workspaces?.workspaces||{};
    const byId={},subagentIds=[];
    const projectBuckets=new Map();
    for(const [id,summary] of Object.entries(summaries)){
      if(!summary||isAutoCommitTrajectory(summary))continue;
      const meta=summary.trajectoryMetadata||{};
      const isSubagent=Boolean(summary.parentConversationId||meta.parentConversationId||Number(summary.nestingDepth||meta.nestingDepth||0)>0);
      if(isSubagent){subagentIds.push(id);continue;}
      const archived=Boolean(summary.annotations?.archived);
      const pinned=Boolean(summary.annotations?.pinned);
      const title=resolveSummaryTitle(id,summary);
      const projectId=String(meta.projectId||summary.projectId||'').trim();
      const projectName=summaryProjectName(summary,storeProjects,projectId);
      const modifiedSec=Number(summary.lastModifiedTime?.seconds||meta.createdAt?.seconds||summary.createdTime?.seconds||0);
      const updatedAtMs=modifiedSec>0?modifiedSec*1000:0;
      byId[id]={id,title,projectId,projectName,archived,pinned,updatedAtMs};
      const pKey=projectId||(projectName?`name:${projectName}`:'');
      if(pKey&&projectName){
        let bucket=projectBuckets.get(pKey);
        if(!bucket){bucket={id:pKey,projectId,label:projectName,conversationIds:[],updatedAtMs:0};projectBuckets.set(pKey,bucket);}
        bucket.conversationIds.push(id);
        if(updatedAtMs>bucket.updatedAtMs)bucket.updatedAtMs=updatedAtMs;
      }
    }
    const projects=[...projectBuckets.values()].sort((a,b)=>(b.updatedAtMs-a.updatedAtMs)||a.label.localeCompare(b.label));
    return {projects,byId,subagentIds};
  }
  function subagents(conversationId='', activeChildren, preloadedState, preloadedById) {
    if(!conversationId||disposed)return [];
    const state=preloadedState??store()?.getState?.();
    const byId=preloadedById?new Map(preloadedById):new Map(Object.entries(state?.trajectorySummaries?.summaries||{}));
    const children=activeChildren??collectActiveChildren(state,currentConversationId()).children;
    const belongs=id=>{
      let cur=id;
      for(let depth=0;depth<8&&cur;depth++){
        const item=byId.get(cur);
        const meta=item?.trajectoryMetadata;
        const parent=parentIdOfSummary(item);
        const root=meta?.rootConversationId||item?.rootConversationId;
        if(parent===conversationId||root===conversationId)return true;
        if(!parent||parent===cur)break;
        cur=parent;
      }
      return false;
    };
    const out=[];
    for(const [id,child] of children){
      if(child.rootId===conversationId&&!child.anonymous&&!byId.get(id))byId.set(id,{});
    }
    for(const [id,entry] of byId){
      const child=children.get(id);
      if(!entry||id===conversationId||(child?.rootId!==conversationId&&!belongs(id)))continue;
      const meta=entry.trajectoryMetadata||{};
      const spec=meta.subagentSpec||{};
      const createdSec=Number(meta.createdAt?.seconds||entry.createdTime?.seconds||0);
      const modifiedSec=Number(entry.lastModifiedTime?.seconds||0);
      const status=entry.killed?'killed':child?.stopping?'stopping':child?'running':'done';
      const isSideQuestion=Boolean(child?.isSideQuestion||trackedSideQuestions.has(id)||isSideQuestionSummary(entry));
      out.push({
        id,
        parentId:parentIdOfSummary(entry)||child?.rootId||'',
        depth:Number(meta.nestingDepth||entry.nestingDepth||1),
        typeName:String(spec.typeName||'').trim(),
        role:String(spec.role||'').trim(),
        title:String(spec.role||entry.summary||spec.typeName||(isSideQuestion?'Side question':'Subagent')).trim(),
        status,
        ...(isSideQuestion?{isSideQuestion:true}:{}),
        stepCount:Number(entry.stepCount||0),
        createdAtMs:createdSec>0?createdSec*1000:null,
        lastModifiedAtMs:modifiedSec>0?modifiedSec*1000:null
      });
    }
    return out.sort((a,b)=>(a.depth-b.depth)||((a.createdAtMs||0)-(b.createdAtMs||0))||a.id.localeCompare(b.id));
  }
  function openSubagent(id='') {
    if(!id||typeof document==='undefined')return false;
    for(const node of document.querySelectorAll('[data-testid="subagent-node"][data-cascade-id]')){
      if(node.dataset?.cascadeId===id){node.click();return true;}
    }
    const r=router();
    if(r?.navigate){void r.navigate({to:`/c/${id}`});return true;}
    return false;
  }
  function focusSideQuestion(parentId, id) {
    if (!id || !parentId || disposed) return false;
    try {
      if (currentConversationId() !== parentId) return false;
      const matches = (selector) => [...(document.querySelectorAll?.(selector) || [])]
        .find(node => node.getAttribute?.('data-cascade-id') === id && !node.closest?.('[hidden],[inert],[aria-hidden="true"]'));
      const row = matches('[data-testid="side-question-row"][data-cascade-id]');
      if (typeof row?.click === 'function') {
        row.click();
        return true;
      }
      const input = matches('[data-testid="side-question-tab-conversation"][data-cascade-id]')
        ?.querySelector?.('[contenteditable="true"],textarea');
      if (typeof input?.focus !== 'function') return false;
      input.focus({ preventScroll: true });
      return true;
    } catch { return false; }
  }
  function composerCascadeId(element, boundary = null) {
    const stop = boundary && fiber(boundary);
    let candidate = '';
    for(let n=fiber(element);n;n=n.return){
      // Only trust a candidate after proving the tree reaches this pane.
      if (boundary && (n === stop || n === stop?.alternate || n.stateNode === boundary)) return candidate;
      if (candidate) continue;
      const p=n.memoizedProps;
      const id=p?.conversationId||p?.effectiveCascadeId||p?.cascadeId||p?.value?.cascadeId||p?.value?.cascadeContext?.cascadeId||p?.value?.cascadeContext?.state?.conversationId;
      if(typeof id==='string'&&id) {
        if (!boundary) return id;
        candidate = id;
      }
    }
    return '';
  }
  function fileTreeEntry(element) {
    const row=element?.closest?.('[role="treeitem"]');
    if(!row)return null;
    for(let node=fiber(row),depth=0;node&&depth<6;node=node.return,depth++){
      const entry=node.memoizedProps?.entry;
      if(entry&&typeof entry.uri==='string'&&entry.uri.startsWith('file://')){
        return {uri:entry.uri,isDirectory:entry.fileType===2};
      }
    }
    const iconEl=row.querySelector?.('[data-testid="file-tree-node-icon"]');
    if(iconEl){
      for(let node=fiber(iconEl)?.child,depth=0;node&&depth<6;node=node.child,depth++){
        const p=node.memoizedProps;
        if(p&&typeof p.uri==='string'&&p.uri.startsWith('file://')){
          return {uri:p.uri,isDirectory:Boolean(p.isDirectory)};
        }
      }
    }
    return null;
  }
  function findComposer(sourceEl) {
    const anchors=[];
    const directInput=sourceEl?.closest?.('[data-testid="agent-input-box"],[aria-label="Message input"],[data-agy-original-aria-label="Message input"]');
    if(directInput)anchors.push(directInput);
    if(sourceEl&&sourceEl!==directInput)anchors.push(sourceEl);
    const scopedView=sourceEl?.closest?.('[data-testid="conversation-view"]');
    const scopedInput=scopedView?.querySelector?.('[data-testid="agent-input-box"],[aria-label="Message input"],[data-agy-original-aria-label="Message input"]');
    if(scopedInput&&!anchors.includes(scopedInput))anchors.push(scopedInput);
    const activeEl=typeof document!=='undefined'?document.activeElement:null;
    const activeInput=activeEl?.closest?.('[data-testid="agent-input-box"]');
    if(activeInput&&!anchors.includes(activeInput))anchors.push(activeInput);
    const mainInput=typeof document!=='undefined'
      ?(document.querySelector('[data-testid="conversation-view"] [data-testid="agent-input-box"]')
        ||document.querySelector('[data-testid="agent-input-box"]')
        ||pageSource())
      :null;
    if(mainInput&&!anchors.includes(mainInput))anchors.push(mainInput);
    for(const anchor of anchors){
      const list=providers(anchor);
      const ibCtx=list.find(p=>p.value?.inputBoxRef&&typeof p.value?.getLexicalEditor==='function')?.value;
      const chatCtx=list.find(p=>p.value?.inputBoxRef?.current)?.value;
      const box=ibCtx?.inputBoxRef?.current||chatCtx?.inputBoxRef?.current;
      const editor=box?.lexicalRef?.current||ibCtx?.getLexicalEditor?.();
      if(box||editor)return {box,editor};
    }
    return null;
  }
  function composerAttachments(sourceEl) {
    const target=findComposer(sourceEl);
    const list=target?.box?.getMediaAttachments?.();
    return Array.isArray(list)?[...list]:[];
  }
  function composerCanReadLocalPaths(sourceEl) {
    try { return findComposer(sourceEl)?.box?.agentCanReadLocalPaths?.() === true; }
    catch { return false; }
  }
  function composerSupportsTextAttach(sourceEl) {
    const target=findComposer(sourceEl);
    if(!target?.box||typeof target.box.attachFiles!=='function')return false;
    const allowsPlainText=map=>{
      if(!map||typeof map!=='object')return true;
      if(typeof map.get==='function')return map.get('text/plain')!==false;
      if(Object.hasOwn(map,'text/plain'))return map['text/plain']!==false;
      return true;
    };
    if(!allowsPlainText(target.box.supportedMimeTypes))return false;
    try{
      const list=providers(sourceEl||pageSource());
      const model=list.find(p=>p.value?.cascadeContext?.state?.selectedModel)?.value?.cascadeContext?.state?.selectedModel;
      if(!allowsPlainText(model?.supportedMimeTypes))return false;
      for(const p of list){
        if(p.value?.supportedMimeTypes&&!allowsPlainText(p.value.supportedMimeTypes))return false;
      }
    }catch{}
    return true;
  }
  function canAttachMention(sourceEl) {
    const target=findComposer(sourceEl);
    return Boolean(target?.editor&&(typeof MUa==='function'||(typeof Gy==='function'&&typeof Shd==='function')));
  }
  function canAttachDirectoryMention(sourceEl) {
    return Boolean(findComposer(sourceEl)?.editor&&typeof Gy==='function'&&typeof Shd==='function');
  }
  async function attachFilesToComposer(files, sourceEl) {
    const list=Array.isArray(files)?files.filter(f=>f&&typeof f==='object'):[];
    if(!list.length)return {ok:true,count:0};
    const target=findComposer(sourceEl);
    if(!target?.box||typeof target.box.attachFiles!=='function')return {ok:false,count:0};
    const conversationId = composerCascadeId(sourceEl);
    await target.box.attachFiles(list);
    if (sourceEl?.isConnected !== false && conversationId === composerCascadeId(sourceEl) &&
        target.editor === findComposer(sourceEl)?.editor) {
      target.editor?.focus?.();
      target.box.getInputCardElement?.()?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
    }
    return {ok:true,count:list.length};
  }
  async function attachFileToComposer(fileInfo, sourceEl) {
    if(!fileInfo||typeof fileInfo!=='object')throw new Error('文件信息无效');
    const target=findComposer(sourceEl);
    if(!target||(!target.box&&!target.editor))throw new Error('未找到可用的会话输入框');
    const {box,editor}=target;
    if(fileInfo.mode==='media'&&typeof box?.attachFiles==='function'&&typeof File==='function'){
      let file=fileInfo.file&&typeof fileInfo.file==='object'&&typeof fileInfo.file.size==='number'?fileInfo.file:null;
      if(!file&&fileInfo.base64){
        const raw=atob(fileInfo.base64);
        const bytes=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        file=new File([bytes],fileInfo.name||'attachment',{type:fileInfo.mimeType||'application/octet-stream'});
      }
      if(file){
        await box.attachFiles([file]);
        editor?.focus?.();
        box.getInputCardElement?.()?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
        return {ok:true,mode:'media',name:fileInfo.name||file.name||''};
      }
    }
    const uri=String(fileInfo.uri||'').trim();
    const isDir=Boolean(fileInfo.isDirectory||fileInfo.kind==='directory');
    if(editor&&uri){
      if(isDir&&typeof Gy==='function'&&typeof Shd==='function'){
        Gy(editor,Shd('directory',uri));
        editor.focus?.();
        box?.getInputCardElement?.()?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
        return {ok:true,mode:'mention',kind:'directory',name:fileInfo.name||''};
      }
      if(!isDir&&typeof MUa==='function'){
        MUa(editor,uri);
        editor.focus?.();
        box?.getInputCardElement?.()?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
        return {ok:true,mode:'mention',kind:'file',name:fileInfo.name||''};
      }
      if(typeof Gy==='function'&&typeof Shd==='function'){
        Gy(editor,Shd(isDir?'directory':'file',uri));
        editor.focus?.();
        box?.getInputCardElement?.()?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
        return {ok:true,mode:'mention',kind:isDir?'directory':'file',name:fileInfo.name||''};
      }
    }
    throw new Error('当前输入框暂不支持直接引用该文件');
  }
  let originalSend,wrappedSend,sendService,originalResolve,originalSegmentRender,stageSegmentRender,originalSidebarItems,wrappedSidebarItems,baseSidebarItems;
  const VALID_CONTEXT_LIMITS=[0,256000,400000,500000,1000000];
  const MAX_SESSION_CONTEXT_LIMITS=256;
  let contextLimit=0,stageUpdatesEnabled=false,efficientIOEnabled=false,runtimeEnabled=true,sidebarProjectLimit=0,sidebarProjectLimitInitialized=false,sidebarLimitApplied=false,sidebarLimitRefreshTimer=null,sidebarLimitRefreshAttempt=0;
  const SIDEBAR_LIMIT_RETRY_DELAYS=[120,300,700,1500,3000];
  function clearSidebarLimitRefreshRetry(){
    if(sidebarLimitRefreshTimer&&typeof clearTimeout==='function'){clearTimeout(sidebarLimitRefreshTimer);}
    sidebarLimitRefreshTimer=null;
    sidebarLimitRefreshAttempt=0;
  }
  const sessionContextLimits=new Map();
  let pendingEdit=null;
  const editListeners=new Set(),notifyEdit=()=>{for(const listener of editListeners)listener(pendingEdit);};
  function onEditChange(listener){editListeners.add(listener);return()=>editListeners.delete(listener);}
  const stageUpdateRule='During multi-step or editing tasks, write brief visible progress updates in the user-facing response alongside tool calls. Before the first substantial tool action, state the immediate next step in one concise sentence. Then every 2-3 tool rounds, or on any key finding or phase change, write one concise sentence stating the result and next action (skip only if this turn already reported progress alongside update_steps). Continue executing after each update. Never put updates only in private thinking, update_focus, or tool summaries. Use the user language and never expose private reasoning.';
  const efficientIORule='Reduce unnecessary model round trips while respecting the task and platform permissions. Locate relevant files and symbols with available purpose-built search tools first; otherwise prefer rg when available, respect ignore rules, and use commands appropriate to the operating system. Batch already-known, independent searches and file reads in the same tool round when supported. Keep dependent operations sequential and honor any user-requested sequence. Read sufficient surrounding code once; read small relevant files whole and bounded regions of large files. Reuse unchanged information. Prefer focused edits that preserve unrelated work. Run the checks appropriate to the change and avoid redundant checks after they pass. Report meaningful milestones rather than narrating every command. Lead the final response with the result; keep detail proportional to the task and honor explicit requests for detailed explanations. Do not assume any fixed command allowlist or promised performance gain.';
  function cleanSessionLimitId(cascadeId){
    if(typeof cascadeId!=='string')return '';
    const trimmed=cascadeId.trim();
    return trimmed&&trimmed.length<=128?trimmed:'';
  }
  function extractExplicitCascadeId(args){
    if(!Array.isArray(args))return '';
    for(const arg of args){
      if(!arg||typeof arg!=='object')continue;
      const cid=cleanSessionLimitId(arg.cascadeId)||cleanSessionLimitId(arg.conversationId);
      if(cid)return cid;
    }
    return '';
  }
  function resolveEffectiveContextLimit(cascadeId=''){
    const cid=cleanSessionLimitId(cascadeId);
    if(cid&&sessionContextLimits.has(cid))return sessionContextLimits.get(cid);
    return contextLimit;
  }
  function configureRequest(base,cascadeId='') {
    const config=tc(I.CascadeConfigSchema,base);
    const effectiveLimit=resolveEffectiveContextLimit(cascadeId);
    if(effectiveLimit>0)config.checkpointConfig=Wb(I.CheckpointConfigSchema,{...config.checkpointConfig,maxTokenLimit:effectiveLimit,tokenThreshold:effectiveLimit});
    if(stageUpdatesEnabled){
      config.plannerConfig ||= Wb(I.CascadePlannerConfigSchema,{});
      config.plannerConfig.noToolExplanation=false;
      config.plannerConfig.noToolSummary=false;
    }
    if(stageUpdatesEnabled||efficientIOEnabled){
      config.plannerConfig ||= Wb(I.CascadePlannerConfigSchema,{});
      const prompts=config.plannerConfig.promptSectionCustomizationConfig||Wb(I.PromptSectionCustomizationConfigSchema,{});
      const names=['powertools_stage_updates','powertools_efficient_io'];
      prompts.appendPromptSections=[...(prompts.appendPromptSections||[]).filter(p=>!names.includes(p.title)),
        ...(stageUpdatesEnabled?[Wb(I.PromptSectionSchema,{title:names[0],content:stageUpdateRule})]:[]),
        ...(efficientIOEnabled?[Wb(I.PromptSectionSchema,{title:names[1],content:efficientIORule})]:[])];
      config.plannerConfig.promptSectionCustomizationConfig=prompts;
    }
    return config;
  }
  function installRequestOverrides(source){
    if (!sendService) {
      try {
        const resolved = service(source);
        sendService = resolved;
        originalSend = resolved.sendUserCascadeMessage;
      } catch { /* Conversation service may not be mounted yet during early boot (e.g. SSH window). */ }
    }
    const hasConfigOverride=contextLimit>0||sessionContextLimits.size>0||stageUpdatesEnabled||efficientIOEnabled;
    if(typeof readNativeHook(hookNames.resolve)==='function'){
      originalResolve ||= readNativeHook(hookNames.resolve);
      writeNativeHook(hookNames.resolve,runtimeEnabled&&hasConfigOverride?function(...args){
        const config=originalResolve.apply(this,args);
        if(args.some(isAutoCommitRequest))return config;
        // Never fall back to location.pathname here so background sessions / Swarm workers stay isolated.
        const cid=extractExplicitCascadeId(args);
        const needsOverride=contextLimit>0||(cid&&sessionContextLimits.has(cid))||stageUpdatesEnabled||efficientIOEnabled;
        return needsOverride?configureRequest(config,cid):config;
      }:originalResolve);
    }
    if(originalSend){
      async function sendWithOverrides(payload,...args){
        const cid=cleanSessionLimitId(payload?.cascadeId);
        const edit=runtimeEnabled&&pendingEdit&&payload?.cascadeId===pendingEdit.cascadeId?pendingEdit:null;
        const activeConfigOverride=runtimeEnabled&&(contextLimit>0||(cid&&sessionContextLimits.has(cid))||stageUpdatesEnabled||efficientIOEnabled);
        if(edit){
          if (!canSubmitEdit(edit)) return;
          const nextPayload={
            ...payload,
            ...(payload.artifactComments?.length?{}:{artifactComments:edit.comments.artifactComments}),
            ...(payload.fileDiffComments?.length?{}:{fileDiffComments:edit.comments.fileDiffComments}),
            ...(payload.fileComments?.length?{}:{fileComments:edit.comments.fileComments}),
            cascadeConfig:activeConfigOverride?configureRequest(Wb(I.CascadeConfigSchema,payload.cascadeConfig||{}),cid):payload.cascadeConfig
          };
          delete nextPayload.deliveryStrategy;
          let snapshot = snapshotEditorState(edit.editor);
          if (Array.isArray(payload.items)) {
            const serialized = LN(payload.items);
            snapshot = typeof serialized === 'string' ? { json: serialized } : { state: IJ(edit.editor, serialized) };
          }
          return submitEdit(edit, snapshot, payload.media ?? edit.box.getMediaAttachments?.() ?? [],
            () => originalSend.call(this,nextPayload,...args));
        }
        const configured=activeConfigOverride?{...payload,cascadeConfig:configureRequest(Wb(I.CascadeConfigSchema,payload.cascadeConfig||{}),cid)}:payload;
        return originalSend.call(this,configured,...args);
      }
      wrappedSend ||= function(payload,...args){
        return isAutoCommitRequest(payload)
          ? originalSend.call(this,payload,...args)
          : sendWithOverrides.call(this,payload,...args);
      };
      sendService.sendUserCascadeMessage=runtimeEnabled?wrappedSend:originalSend;
    }
  }
  function ensureRequestHook(source){
    if(!runtimeEnabled)return;
    try{installRequestOverrides(source);}catch{}
  }
  function setContextLimit(limit) {
    if (!VALID_CONTEXT_LIMITS.includes(limit)) throw new Error('不支持的上下文上限');
    contextLimit=limit;installRequestOverrides();
  }
  function setSessionContextLimit(cascadeId,limit){
    const cid=cleanSessionLimitId(cascadeId);
    if(!cid)return 0;
    const normalized=limit==null?0:Number(limit);
    if(!VALID_CONTEXT_LIMITS.includes(normalized))throw new Error('不支持的上下文上限');
    sessionContextLimits.delete(cid);
    if(normalized>0){
      sessionContextLimits.set(cid,normalized);
      while(sessionContextLimits.size>MAX_SESSION_CONTEXT_LIMITS){
        const oldest=sessionContextLimits.keys().next().value;
        if(oldest===undefined)break;
        sessionContextLimits.delete(oldest);
      }
    }
    installRequestOverrides();
    return normalized;
  }
  function getSessionContextLimit(cascadeId){
    const cid=cleanSessionLimitId(cascadeId);
    return cid?(sessionContextLimits.get(cid)||0):0;
  }
  function hydrateSessionContextLimits(entries){
    sessionContextLimits.clear();
    if(entries&&typeof entries==='object'){
      const pairs=Array.isArray(entries)?entries:Object.entries(entries);
      for(const pair of pairs){
        if(!Array.isArray(pair)||pair.length<2)continue;
        const cid=cleanSessionLimitId(pair[0]);
        const raw=pair[1]&&typeof pair[1]==='object'?pair[1].limit:pair[1];
        const limit=Number(raw);
        if(!cid||!VALID_CONTEXT_LIMITS.includes(limit)||limit<=0)continue;
        sessionContextLimits.delete(cid);
        sessionContextLimits.set(cid,limit);
      }
      while(sessionContextLimits.size>MAX_SESSION_CONTEXT_LIMITS){
        const oldest=sessionContextLimits.keys().next().value;
        if(oldest===undefined)break;
        sessionContextLimits.delete(oldest);
      }
    }
    installRequestOverrides();
  }
  function setEfficientIO(enabled){efficientIOEnabled=enabled===true;installRequestOverrides();}
  function isSidebarDisplayState(value){
    return Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&'onlyShowFirstFewConvos' in value);
  }
  function nextSidebarDisplayState(prev,resetExpanded){
    if(!prev||typeof prev!=='object'||Array.isArray(prev))return {onlyShowFirstFewConvos:{}};
    return resetExpanded?{...prev,onlyShowFirstFewConvos:{}}:{...prev};
  }
  function getSidebarDisplayStore(state){
    if(!state||typeof state!=='object'||Array.isArray(state)||('enabled' in state&&!state.enabled))return null;
    const store=state.store;
    if(!store||typeof store!=='object'||typeof store.setValue!=='function'||typeof store.getSnapshot!=='function')return null;
    let snap;
    try{snap=store.getSnapshot();}catch{return null;}
    return isSidebarDisplayState(snap)?store:null;
  }
  function dispatchSidebarRefreshOnFiber(node,resetExpanded){
    let sawTarget=false,externalStore=null;
    for(let h=node?.memoizedState;h&&typeof h==='object';h=h.next){
      const st=h.memoizedState;
      if(isSidebarDisplayState(st)){
        sawTarget=true;
        if(typeof h.queue?.dispatch==='function'){
          h.queue.dispatch(prev=>nextSidebarDisplayState(prev,resetExpanded));
          return true;
        }
      }else if(!externalStore&&st&&typeof st==='object'){
        externalStore=getSidebarDisplayStore(st);
      }
    }
    if(sawTarget&&externalStore){
      // Antigravity 2.43+ backs sidebar_section_display with useSyncExternalStore;
      // its sibling store.setValue updates both in-memory snapshot and persisted state.
      try{
        externalStore.setValue(prev=>nextSidebarDisplayState(prev,resetExpanded));
        return true;
      }catch{
        return false;
      }
    }
    return false;
  }
  function refreshSidebarList({resetExpanded=false}={}){
    try{
      const nav=document.querySelector('[role="navigation"][aria-label="Sidebar"]')
        ||document.querySelector('[role="navigation"][data-agy-original-aria-label="Sidebar"]')
        ||document.querySelector('[data-testid="sidebar"]')
        ||document.querySelector('[data-testid="sidebar-navigation-items"]')?.closest('[role="navigation"],.bg-sidebar,aside');
      if(!nav)return false;
      const root=fiber(nav);
      if(!root)return false;
      const seen=new Set(),stack=[root];
      while(stack.length){
        const node=stack.pop();
        if(!node||seen.has(node))continue;
        seen.add(node);
        if(dispatchSidebarRefreshOnFiber(node,resetExpanded))return true;
        if(node.child)stack.push(node.child);
        if(node!==root&&node.sibling)stack.push(node.sibling);
      }
      // Fallback: inspect up to 6 ancestor fibers' own hooks without traversing ancestor siblings.
      let ancestor=root.return;
      for(let depth=0;depth<6&&ancestor;depth++,ancestor=ancestor.return){
        if(seen.has(ancestor))continue;
        seen.add(ancestor);
        if(dispatchSidebarRefreshOnFiber(ancestor,resetExpanded))return true;
      }
      return false;
    }catch{/* Best effort refresh. */
      return false;
    }
  }
  function ensureSidebarLimitApplied({resetExpanded=false}={}){
    syncSidebarItemsHook();
    if(refreshSidebarList({resetExpanded})){
      sidebarLimitApplied=true;
      clearSidebarLimitRefreshRetry();
      return true;
    }
    if(!disposed&&runtimeEnabled&&sidebarProjectLimit!==0&&!sidebarLimitApplied&&!sidebarLimitRefreshTimer&&sidebarLimitRefreshAttempt<SIDEBAR_LIMIT_RETRY_DELAYS.length&&typeof setTimeout==='function'){
      const delay=SIDEBAR_LIMIT_RETRY_DELAYS[sidebarLimitRefreshAttempt++];
      sidebarLimitRefreshTimer=setTimeout(()=>{
        sidebarLimitRefreshTimer=null;
        if(disposed||!runtimeEnabled||sidebarProjectLimit===0||sidebarLimitApplied)return;
        ensureSidebarLimitApplied({resetExpanded:false});
      },delay);
    }
    return false;
  }
  function setSidebarProjectLimit(limit){
    const next=[0,1,2,3,4,5,10,-1].includes(limit)?limit:0;
    const wasInitialized=sidebarProjectLimitInitialized;
    const changed=sidebarProjectLimit!==next;
    sidebarProjectLimit=next;
    sidebarProjectLimitInitialized=true;
    if(changed){
      sidebarLimitApplied=false;
      clearSidebarLimitRefreshRetry();
      syncSidebarItemsHook();
      if(next!==0)ensureSidebarLimitApplied({resetExpanded:wasInitialized&&next>=0});
      else refreshSidebarList({resetExpanded:wasInitialized});
      return;
    }
    syncSidebarItemsHook();
    if(runtimeEnabled&&next!==0&&!sidebarLimitApplied)ensureSidebarLimitApplied({resetExpanded:false});
  }
  function nativeSidebarItems(){
    const native=globalThis.__agyScopeOriginals?.[hookNames.sidebarItems];
    return typeof native==='function'?native:baseSidebarItems;
  }
  function guardSidebarItems(build){
    let busy=false;
    // Companion mods wrap this hook too. Once one of their wrappers is adopted as originalSidebarItems it calls back into
    // this wrapper, so a re-entrant call must go straight to the native builder instead of around the loop again.
    return function(args){
      if(busy){
        const native=nativeSidebarItems();
        if(!native||native===wrappedSidebarItems||(native===originalSidebarItems&&!globalThis.__agyScopeOriginals?.[hookNames.sidebarItems]))return [];
        return native(args);
      }
      busy=true;
      try{return build(args);}finally{busy=false;}
    };
  }
  function syncSidebarItemsHook(){
    const name=hookNames.sidebarItems;
    const current=readNativeHook(name);
    if(name&&typeof current==='function'){
      if(current!==wrappedSidebarItems){originalSidebarItems=current;baseSidebarItems ||= current;}
      wrappedSidebarItems ||= guardSidebarItems(function(args){
        if(disposed||!runtimeEnabled||sidebarProjectLimit===0||!args||args.groupBy==='none'||!Array.isArray(args.groups))return originalSidebarItems(args);
        sidebarLimitApplied=true;
        clearSidebarLimitRefreshRetry();
        const origFlags=args.onlyShowFirstFewConvos||{};
        const allExpanded={...origFlags};
        for(const g of args.groups)if(g?.id&&g.id!=='standalone')allExpanded[g.id]=false;
        const full=originalSidebarItems({...args,onlyShowFirstFewConvos:allExpanded});
        const totals=new Map();
        for(const g of args.groups)if(g?.id&&g.id!=='standalone')totals.set(g.id,Array.isArray(g.items)?g.items.length:0);
        if(!Array.isArray(full))return full;
        if(sidebarProjectLimit===-1)return full.filter(item=>!(item?.type==='show-more'&&totals.has(item.groupId)));
        const out=[],seen=new Map();
        for(let i=0;i<full.length;i++){
          const item=full[i];
          if(item?.type==='show-more'&&totals.has(item.groupId))continue;
          if(item?.type==='row'&&item.isIndented&&totals.has(item.groupId)){
            const gid=item.groupId,total=totals.get(gid),collapsed=origFlags[gid]??true;
            const idx=seen.get(gid)||0;seen.set(gid,idx+1);
            if(!collapsed||idx<sidebarProjectLimit)out.push(item);
            const nextItem=full[i+1];
            const isLastOfGroup=!nextItem||nextItem.type!=='row'||!nextItem.isIndented||nextItem.groupId!==gid;
            if(isLastOfGroup&&total>sidebarProjectLimit){
              out.push({type:'show-more',id:`show-more-${gid}`,label:collapsed?`See all (${total})`:'See less',groupId:gid,isIndented:true});
            }
            continue;
          }
          out.push(item);
        }
        return out;
      });
      const target=runtimeEnabled&&sidebarProjectLimit!==0?wrappedSidebarItems:originalSidebarItems;
      writeNativeHook(name,target);
      return readNativeHook(name)===target;
    }
    baseSidebarItems=undefined;
    return false;
  }
  function setEnabled(enabled){const prev=runtimeEnabled;runtimeEnabled=enabled!==false;if(!runtimeEnabled){cancelEdit();suspendedEdits.clear();clearSidebarLimitRefreshRetry();sidebarLimitApplied=false;}setStageUpdates(stageUpdatesEnabled);syncSidebarItemsHook();if(prev!==runtimeEnabled){if(runtimeEnabled&&sidebarProjectLimit!==0)ensureSidebarLimitApplied({resetExpanded:false});else refreshSidebarList();}}
  function setStageUpdates(enabled){
    stageUpdatesEnabled=enabled===true;installRequestOverrides();
    if(typeof readNativeHook(hookNames.segment)==='function'){
      originalSegmentRender ||= readNativeHook(hookNames.segment);
      stageSegmentRender ||= function(...args){
        const result=originalSegmentRender.apply(this,args);
        if(isAutoCommitRequest(args[0])||isAutoCommitConversation(currentConversationId()))return result;
        if(!runtimeEnabled||!stageUpdatesEnabled||result?.body?.type!=='collapsible')return result;
        const groups=result.body.content?.groups||[];
        const isUpdate=g=>g.type==='step'&&g.step?.step?.case==='plannerResponse'&&g.step.step.value?.response?.trim();
        const leading=result.leadingSteps||[],updates=leading.filter(isUpdate);
        if(!updates.length&&!groups.some(isUpdate))return result;
        // While running, retain native text/tool order without the outer fold.
        // On completion, move the leading updates into that fold as well.
        // The native tail contains the final answer and stays outside it.
        const active=result.body.isActive||args[0]?.isRunning&&args[0]?.isLastTurn&&args[0]?.segment?.isLatest;
        if(active)return{...result,body:{type:'inline',content:result.body.content}};
        return{...result,leadingSteps:leading.filter(g=>!isUpdate(g)),body:{...result.body,
          defaultExpanded:false,isActive:false,triggerVisible:true,
          content:{...result.body.content,groups:[...updates,...groups]}}};
      };
      writeNativeHook(hookNames.segment,runtimeEnabled&&stageUpdatesEnabled?stageSegmentRender:originalSegmentRender);
    }
  }
  function installPage(component) {
    const r=router(); if (!r || typeof VD!=='function') return false;
    const existing=r.routesById?.['/manager-layout/manager-landing-layout/powertools'];
    if (existing) {
      existing.update({component});
      if(location.pathname==='/powertools')void r.navigate({to:'/customizations',replace:true}).then(()=>r.navigate({to:'/powertools',replace:true}));
      return true;
    }
    const parent=r.routesById?.['/manager-layout/manager-landing-layout'];
    if (!parent) return false;
    const pending=parent.children.find(route=>route.options.path==='/powertools');
    if(pending)pending.update({component});else parent.addChildren([...parent.children,VD({getParentRoute:()=>parent,path:'/powertools',component})]);
    r.routeTree = null;
    r.update({routeTree:r.options.routeTree});
    if(location.pathname==='/powertools')void r.load();
    return true;
  }
  function extractFinalResponseFromSteps(steps) {
    if (!Array.isArray(steps) || !steps.length) return { finalText: '', hasIntermediate: false };
    let trailing = [];
    let lastPlannerText = '';
    let hasIntermediate = false;
    let seenAnswerCount = 0;
    for (const item of steps) {
      const c = item?.step?.case;
      const v = item?.step?.value;
      if (!c || c === 'userInput' || c === 'systemMessage' || c === 'checkpoint' || c === 'ephemeralMessage') continue;
      if (c === 'plannerResponse') {
        const text = String(v?.modifiedResponse || v?.response || '').trim();
        const hasTools = Array.isArray(v?.toolCalls) && v.toolCalls.length > 0;
        if (text) {
          lastPlannerText = text;
          seenAnswerCount++;
        }
        if (hasTools) {
          hasIntermediate = true;
          trailing = [];
        } else if (text) {
          if (seenAnswerCount > 1) hasIntermediate = true;
          trailing.push(text);
        }
      } else if (c === 'notifyUser') {
        const text = String(v?.message || '').trim();
        if (text) {
          lastPlannerText = text;
          seenAnswerCount++;
          trailing.push(text);
        }
      } else {
        hasIntermediate = true;
        trailing = [];
      }
    }
    const finalText = (trailing.length ? trailing.join('\n\n') : lastPlannerText).trim();
    return { finalText, hasIntermediate };
  }
  function finalResponseText(element) {
    for (let node = fiber(element); node; node = node.return) {
      const steps = node.memoizedProps?.steps;
      if (Array.isArray(steps) && steps.length) {
        return extractFinalResponseFromSteps(steps);
      }
    }
    return { finalText: '', hasIntermediate: false };
  }
  function userMessage(element) {
    for (let node = fiber(element); node; node = node.return) {
      const props = node.memoizedProps;
      if (props?.step?.items && props.metadata && props.cascadeId) return props;
    }
    return null;
  }
  function intentUserStepIndex(element, conversationId) {
    const message = userMessage(element);
    return message?.cascadeId === conversationId && typeof HU === 'function' ? HU(message.metadata) : undefined;
  }
  function navigateTurn(turn) {
    const source=document.querySelector('[data-testid="user-input-step"],[data-testid="agent-response"]');
    const nav=providers(source).find(p=>typeof p.value?.jumpTo==='function'&&Array.isArray(p.value.turns))?.value;
    const index=nav?.turns.findIndex(item=>item.startStepIndex===turn.stepIndexStart)??-1;
    if(index>=0){nav.jumpTo(index);return true;}
    for(const element of document.querySelectorAll('[data-testid="user-input-step"]')){
      const message=userMessage(element);
      if(message&&HU(message.metadata)===turn.stepIndexStart){element.scrollIntoView({behavior:'smooth',block:'start'});return true;}
    }
    return false;
  }
  function replaceText(items, text) {
    let inserted = false;
    const result = items.flatMap(item => {
      if (item.chunk?.case !== 'text') return [item];
      if (inserted) return [];
      inserted = true;
      return [{ ...item, chunk: { case: 'text', value: text } }];
    });
    if (!inserted) result.unshift({ chunk: { case: 'text', value: text } });
    return result;
  }
  async function editAndResend(element, text) {
    if (!text.trim()) throw new Error('请输入消息');
    const message = userMessage(element);
    const context = providers(element).find(p => typeof p.value?.sendMessage === 'function' && p.value?.stepHandler)?.value;
    if (!message || !context?.stepHandler?.revertToIndex) throw new Error('当前消息不支持编辑');
    const stepIndex = HU(message.metadata);
    const items = replaceText(message.step.items, text);
    let reverted = false;
    try {
      // This option explicitly preserves workspace files.
      await context.stepHandler.revertToIndex(message.cascadeId, stepIndex - 1, { conversationOnly: true });
      reverted = true;
      await context.sendMessage({ type: 1, cascadeId: message.cascadeId, items, media: message.step.media || [], resend: 'edit',
        commentOverrides: { artifactComments: message.step.artifactComments || [], fileDiffComments: message.step.fileDiffComments || [], fileComments: message.step.fileComments || [] } });
      return { conversationId: message.cascadeId, replacedStepIndex: stepIndex };
    } catch (error) {
      if (reverted) {
        const box = context.inputBoxRef?.current;
        const editor = box?.lexicalRef?.current;
        if (editor && typeof IJ === 'function' && typeof LN === 'function') {
          editor.setEditorState(IJ(editor, LN(items)));
          box.setMediaAttachments?.(message.step.media || []);
        }
      }
      throw error;
    }
  }
  async function forkPoint(conversationId, stepIndex) {
    if (stepIndex === -1) return -1;
    const data = await service().getCascadeTrajectory({ cascadeId: conversationId });
    const steps = data.trajectory.steps;
    const next = steps.find(step => HU(step.metadata) > stepIndex && step.step?.case === 'userInput');
    return next ? HU(next.metadata) - 1 : -1;
  }
  function powertoolsUiLanguage() {
    return globalThis.__agyPowertools?.settings?.language
      || globalThis.__agyInitialSettings?.language
      || globalThis.__agyLocalization?.language
      || 'en';
  }
  function defaultBranchTitle() {
    const lang = powertoolsUiLanguage();
    const resolved = globalThis.__agyI18n?.uiText?.('分支会话', 'Fork conversation', lang)
      || globalThis.__agyI18n?.t?.('分支会话', lang);
    if (resolved) return resolved;
    if (lang === 'zh-TW') return typeof globalThis.__agyToZhTw === 'function' ? globalThis.__agyToZhTw('分支会话') : '分支會話';
    return lang.startsWith('zh-') ? '分支会话' : 'Fork conversation';
  }
  function nextBranchTitle(sourceTitle, existingTitles = []) {
    const base = String(sourceTitle || '').trim().replace(/\s*\(\d+\)$/, '').trim() || defaultBranchTitle();
    const taken = new Set((existingTitles || []).map(item => String(item || '').trim()).filter(Boolean));
    let index = 1;
    while (taken.has(`${base} (${index})`)) index++;
    return `${base} (${index})`;
  }
  async function renameForkedConversation(sourceId, newId, fallbackTitle = '') {
    if (!sourceId || !newId || sourceId === newId) return null;
    const svc = service();
    if (typeof svc.updateConversationAnnotations !== 'function') return null;
    const map = store()?.getState()?.trajectorySummaries?.summaries || {};
    const sourceEntry = map[sourceId];
    const domSourceTitle = typeof document !== 'undefined'
      ? (
        [...(document.querySelectorAll?.('a[href^="/c/"]') || [])]
          .find(el => extractConversationIdFromPath(el.getAttribute?.('href'), { allowComposite: false }) === sourceId)
          ?.textContent?.trim()
        || (SAFE_CONVERSATION_ID_RE.test(sourceId)
          ? document.querySelector?.(`a[href="/c/${sourceId}"],a[href^="/c/${sourceId}?"]`)?.textContent?.trim()
          : '')
      )
      : '';
    const sourceTitle = (sourceEntry?.annotations?.title || sourceEntry?.summary || domSourceTitle || fallbackTitle || '').trim();
    const summaryTitles = Object.values(map).map(entry => (entry?.annotations?.title || entry?.summary || '').trim());
    const domTitles = typeof document !== 'undefined'
      ? [...(document.querySelectorAll?.('a[href^="/c/"]') || [])].map(el => el.textContent?.trim())
      : [];
    const title = nextBranchTitle(sourceTitle, [...summaryTitles, ...domTitles]);
    const annotations = typeof YF === 'object' && YF?.ConversationAnnotationsSchema && typeof Wb === 'function'
      ? Wb(YF.ConversationAnnotationsSchema, { title })
      : { title };
    const apply = () => svc.updateConversationAnnotations([newId], annotations, true);
    try { await apply(); } catch {}
    if (typeof setTimeout === 'function') setTimeout(() => { void Promise.resolve(apply()).catch(() => {}); }, 450);
    return title;
  }
  function isSubagentForkError(error) {
    return /invoked subagents/i.test(String(error?.message || error || ''));
  }
  async function forkViaSideQuestion(conversationId, targetStepIndex = -1) {
    const svc = service();
    if (typeof svc.startCascade !== 'function' || typeof svc.forkConversation !== 'function') {
      throw new Error('Side question fork promotion is unavailable');
    }
    const sqId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
    const baseTrajectoryIdentifier = typeof I === 'object' && I?.BaseTrajectoryIdentifierSchema && typeof Wb === 'function'
      ? Wb(I.BaseTrajectoryIdentifierSchema, { identifier: { case: 'cascadeId', value: conversationId } })
      : { identifier: { case: 'cascadeId', value: conversationId } };
    let started = false;
    try {
      await svc.startCascade({
        cascadeId: sqId,
        trajectoryType: 22,
        source: 1,
        baseTrajectoryIdentifier
      });
      started = true;
      return await svc.forkConversation({
        sourceCascadeId: sqId,
        forkAtStepIndex: targetStepIndex,
        targetForkWorkspace: 1
      });
    } finally {
      if (started && typeof svc.deleteCascadeTrajectory === 'function') {
        try { await svc.deleteCascadeTrajectory(sqId); } catch {}
      }
    }
  }
  async function fork(conversationId, stepIndex = -1, { exact = false, autoRename = true, allowSideQuestionFallback = true } = {}) {
    if (!SAFE_CONVERSATION_ID_RE.test(conversationId || '') || !Number.isInteger(stepIndex) || stepIndex < -1) throw new Error('Invalid fork point');
    if (!exact) stepIndex = await forkPoint(conversationId, stepIndex);
    const svc = service();
    let response, promotedViaSideQuestion = false;
    try {
      response = await svc.forkConversation({ sourceCascadeId: conversationId, forkAtStepIndex: stepIndex, targetForkWorkspace: 1 });
    } catch (error) {
      if (!allowSideQuestionFallback || !isSubagentForkError(error) || typeof svc.startCascade !== 'function') throw error;
      response = await forkViaSideQuestion(conversationId, stepIndex);
      promotedViaSideQuestion = true;
    }
    if (!response?.newCascadeId) throw new Error('Antigravity returned no forked conversation');
    if (autoRename) await renameForkedConversation(conversationId, response.newCascadeId);
    return { conversationId: response.newCascadeId, projectId: response.newProjectId || '', forkedAtStepIndex: response.forkedAtStepIndex, warnings: response.warnings || [], promotedViaSideQuestion };
  }
  async function hydrateMedia(media,stepHandler){
    return (await Promise.all((media||[]).map(async item=>{
      if(item?.uri&&!(item.payload?.case==='inlineData'&&item.payload.value?.length>0)){
        const url=stepHandler?.resolveArtifactUrl?.(item.uri);
        if(url&&typeof fetch==='function'){
          try{const res=await fetch(url);if(res.ok){const bytes=new Uint8Array(await res.arrayBuffer());return{...item,uri:'',payload:{case:'inlineData',value:bytes}};}}catch{}
        }
      }
      return item;
    }))).filter(Boolean);
  }
  const suspendedEdits=new Map();
  function snapshotEditorState(editor){
    const state=editor?.getEditorState?.();
    let json=null;
    try{const raw=state?.toJSON?.();if(raw&&typeof raw==='object')json=JSON.stringify(raw);}catch{}
    return{state,json};
  }
  function applyEditorSnapshot(editor,snapshot){
    if(!editor?.setEditorState||!snapshot||typeof snapshot!=='object')return false;
    try{
      if(typeof snapshot.json==='string'&&snapshot.json&&typeof IJ==='function'){
        const parsed=IJ(editor,snapshot.json);
        if(parsed!==undefined&&parsed!==null&&editor.setEditorState(parsed)!==false)return true;
      }
    }catch{}
    try{
      if(snapshot.state!==undefined&&snapshot.state!==null&&editor.setEditorState(snapshot.state)!==false)return true;
    }catch{}
    return false;
  }
  function resolveLexicalEditor(source){
    if(source&&typeof source==='object'&&(typeof source.setEditorState==='function'||typeof source.getEditorState==='function'))return source;
    return findComposer(source)?.editor||null;
  }
  function extractComposerPlainText(json){
    if(!json||typeof json!=='object'||!json.root)return null;
    const renderList=(node,listDepth)=>{
      const ordered=node.listType==='number'||node.tag==='ol';
      const check=node.listType==='check';
      let number=Number.isFinite(node.start)?node.start:1;
      const lines=[];
      for(const child of Array.isArray(node.children)?node.children:[]){
        if(!child||typeof child!=='object')continue;
        if(child.type==='list'){
          const nested=renderList(child,listDepth+1);
          if(nested)lines.push(nested);
          continue;
        }
        if(child.type!=='listitem'){
          const text=collect(child,listDepth);
          if(text)lines.push(text);
          continue;
        }
        const itemChildren=Array.isArray(child.children)?child.children:[];
        const hasInline=itemChildren.some(grand=>grand&&grand.type!=='list');
        if(!hasInline){
          for(const grand of itemChildren){
            const text=grand?.type==='list'?renderList(grand,listDepth+1):collect(grand,listDepth+1);
            if(text)lines.push(text);
          }
          continue;
        }
        const itemIndent=listDepth+(Number.isFinite(child.indent)&&child.indent>0?child.indent:0);
        const prefix=ordered?`${number++}. `:check?(child.checked===true?'- [x] ':'- [ ] '):'- ';
        const inlineParts=[];
        const nestedLines=[];
        for(const grand of itemChildren){
          if(grand&&grand.type==='list'){
            const nested=renderList(grand,listDepth+1);
            if(nested)nestedLines.push(nested);
          }else{
            inlineParts.push(collect(grand,listDepth));
          }
        }
        lines.push(`${'  '.repeat(itemIndent)}${prefix}${inlineParts.join('')}`);
        lines.push(...nestedLines);
      }
      return lines.join('\n');
    };
    const collect=(node,listDepth=0)=>{
      if(!node||typeof node!=='object')return '';
      if(node.type==='linebreak')return '\n';
      if(node.type==='tab')return typeof node.text==='string'?node.text:'\t';
      if(typeof node.text==='string')return node.text;
      if(typeof node.mentionName==='string'&&node.mentionName)return `@${node.mentionName}`;
      if(!Array.isArray(node.children))return '';
      if(node.type==='list')return renderList(node,listDepth);
      if(node.type==='heading'){
        const level=/^h([1-6])$/i.exec(String(node.tag||''))?.[1];
        const text=node.children.map(child=>collect(child,listDepth)).join('');
        return level?`${'#'.repeat(Number(level))} ${text}`:text;
      }
      if(node.type==='quote'){
        return node.children.map(child=>collect(child,listDepth)).join('').split('\n').map(line=>`> ${line}`).join('\n');
      }
      const sep=node.type==='root'?'\n':'';
      return node.children.map(child=>collect(child,listDepth)).join(sep);
    };
    return collect(json.root);
  }
  function extractEditorPlainText(editor){
    const st=editor?.getEditorState?.();
    return typeof st?.toJSON==='function'?extractComposerPlainText(st.toJSON()):null;
  }
  function readComposerDraft(source){
    const lexEditor=resolveLexicalEditor(source);
    if(lexEditor){
      try{
        const snapshot=snapshotEditorState(lexEditor);
        const extracted=extractEditorPlainText(lexEditor);
        if(typeof extracted==='string')return {text:extracted,snapshot};
        const ce=(source&&typeof source.closest==='function'?(source.matches?.('[contenteditable="true"]')?source:source.querySelector?.('[contenteditable="true"]')):null)
          ||(typeof document!=='undefined'?document.querySelector?.('[data-testid="conversation-view"] [data-testid="agent-input-box"] [contenteditable="true"],[data-testid="agent-input-box"] [contenteditable="true"]'):null);
        return {text:String(ce?.innerText??ce?.textContent??''),snapshot};
      }catch{}
    }
    const ce=source&&typeof source==='object'&&('innerText' in source||'textContent' in source)?source:null;
    return {text:ce?String(ce.innerText??ce.textContent??''):'',snapshot:null};
  }
  function replaceComposerText(text,source){
    if(typeof text!=='string')return false;
    const lexEditor=resolveLexicalEditor(source);
    if(!lexEditor||typeof lexEditor.setEditorState!=='function'||typeof IJ!=='function'||typeof LN!=='function')return false;
    try{
      const payload=LN([{chunk:{case:'text',value:text}}]);
      if(payload===undefined||payload===null)return false;
      const nextState=IJ(lexEditor,payload);
      if(nextState===undefined||nextState===null)return false;
      if(lexEditor.setEditorState(nextState)===false)return false;
      try{lexEditor.focus?.();}catch{}
      return true;
    }catch{
      return false;
    }
  }
  function composerReferenceLabel(node){
    if(node.trigger==='/')return `/${node.value||'command'}`;
    let data=null;
    try{data=JSON.parse(node.data?.data);}catch{}
    const find=(value,key,depth=0)=>{
      if(!value||typeof value!=='object'||depth>5)return '';
      if(typeof value[key]==='string'&&value[key].trim())return value[key].trim();
      for(const child of Object.values(value)){const hit=find(child,key,depth+1);if(hit)return hit;}
      return '';
    };
    let name=typeof node.mentionName==='string'?node.mentionName:'';
    for(const key of ['absoluteUri','uri','relativePath','path','title','name','nodeName','itemLabel','url'])name||=find(data,key);
    if(!name&&typeof node.value==='string'&&node.value!==node.type)name=node.value;
    // Only the last path segment leaves the machine, never the full local path.
    name=name.replace(/[?#].*$/,'').split(/[\\/]/).filter(Boolean).at(-1)||'';
    try{name=decodeURIComponent(name);}catch{}
    const kind=Object.keys(data||{})[0]||'';
    return `@${name||'context item'}${kind&&kind!=='scopeItem'?` (${kind})`:''}`;
  }
  const COMPOSER_TOKEN_RE=/\{\{\s*(ref[x]*\d+)\s*\}\}/g;
  // Files, context items and slash commands are nodes without text. Swap each one for a token so a
  // rewrite can move it around, and keep the original node to put back.
  function composerReferences(snapshot){
    let json=null;
    try{json=JSON.parse(snapshot?.json||'null');}catch{}
    if(!Array.isArray(json?.root?.children))return null;
    let prefix='ref';
    while(snapshot.json.includes(`{{${prefix}`))prefix+='x';
    const references=[];
    const add=(label,node)=>{
      const token=`{{${prefix}${references.length+1}}}`;
      references.push({token,label,node});
      return token;
    };
    const visit=node=>{
      if(!node||typeof node!=='object')return node;
      if(Array.isArray(node.children))return {...node,children:node.children.map(visit)};
      if(typeof node.text==='string'||['linebreak','tab','ghost-text'].includes(node.type))return node;
      return {type:'text',text:add(composerReferenceLabel(node),node)};
    };
    let text=extractComposerPlainText({root:visit(json.root)});
    if(typeof text!=='string')return null;
    const typed=/^(\s*)(\/[a-z][\w:.-]*)(?=\s|$)/i.exec(text);
    if(typed){
      const node={detail:0,format:0,mode:'normal',style:'',text:typed[2],type:'text',version:1};
      text=typed[1]+add(typed[2],node)+text.slice(typed[0].length);
    }
    // The app only runs a slash command that opens the message.
    const leads=token=>!text.slice(0,text.indexOf(token)).replace(COMPOSER_TOKEN_RE,'').trim();
    const command=references.find(ref=>ref.label.startsWith('/')&&leads(ref.token));
    if(command)command.leading=true;
    return {text,references};
  }
  // Returns the text now in the composer, '' when the rewrite lost a reference, or null when writing failed.
  function applyComposerRewrite(text,references,source){
    const lexEditor=resolveLexicalEditor(source);
    if(typeof text!=='string'||!Array.isArray(references)||typeof lexEditor?.setEditorState!=='function'||typeof IJ!=='function'||typeof LN!=='function')return null;
    let next=text.replace(COMPOSER_TOKEN_RE,'{{$1}}');
    const command=references.find(ref=>ref.leading);
    if(command){
      const at=next.indexOf(command.token);
      if(at<0||next.slice(0,at).replace(COMPOSER_TOKEN_RE,'').trim())next=`${command.token} ${next.split(`${command.token} `).join('').split(command.token).join('').trim()}`;
    }
    if(references.some(ref=>!next.includes(ref.token)))return '';
    const byToken=new Map(references.map(ref=>[ref.token,ref]));
    const placed=new Set();
    const expand=node=>{
      if(Array.isArray(node?.children))return [{...node,children:node.children.flatMap(expand)}];
      if(typeof node?.text!=='string')return [node];
      return node.text.split(/(\{\{ref[x]*\d+\}\})/).filter(Boolean).map(part=>{
        const ref=byToken.get(part);
        if(!ref)return {...node,text:part};
        if(placed.has(part))return {...node,text:ref.label};
        placed.add(part);
        return ref.node;
      });
    };
    try{
      const built=LN([{chunk:{case:'text',value:next}}]);
      const json=typeof built==='string'?JSON.parse(built):built;
      const root=expand(json.root)[0];
      if(placed.size!==references.length)return null;
      const state=IJ(lexEditor,JSON.stringify({...json,root}));
      if(state===undefined||state===null||lexEditor.setEditorState(state)===false)return null;
      try{lexEditor.focus?.();}catch{}
      return extractComposerPlainText({root});
    }catch{
      return null;
    }
  }
  function restoreComposerSnapshot(snapshot,source){
    const lexEditor=resolveLexicalEditor(source);
    if(!lexEditor||typeof lexEditor.setEditorState!=='function'||!snapshot||typeof snapshot!=='object')return false;
    if(typeof snapshot.json==='string'&&snapshot.json.length>0&&typeof IJ==='function'){
      try{
        const parsed=IJ(lexEditor,snapshot.json);
        if(parsed===undefined||parsed===null)return false;
        if(lexEditor.setEditorState(parsed)===false)return false;
        try{lexEditor.focus?.();}catch{}
        return true;
      }catch{
        return false;
      }
    }
    if(snapshot.state!==undefined&&snapshot.state!==null){
      try{
        if(lexEditor.setEditorState(snapshot.state)===false)return false;
        try{lexEditor.focus?.();}catch{}
        return true;
      }catch{
        return false;
      }
    }
    return false;
  }
  const composerRecoveries = new Map();
  const failedEditDrafts = new Map();
  const editSubmissions = new Set();
  let editOpenRequest;

  function isMessageEditBusy(cascadeId, source) {
    for (const { value } of providers(source)) {
      const state = readAgentStateProvider(value?.cascadeContext?.state?.agentStateProvider);
      if (state?.conversationId === cascadeId) return Boolean(inspectAgentState(state)?.active);
    }
    const execution = executionState(cascadeId);
    if (execution) {
      return Boolean(execution.live?.waiting || inspectChildSummary(execution)?.active);
    }
    const summary = store()?.getState?.()?.trajectorySummaries?.summaries?.[cascadeId];
    return Boolean(inspectChildSummary(summary)?.active);
  }

  function editText(zh, en) {
    const language = powertoolsUiLanguage();
    return globalThis.__agyI18n?.uiText?.(zh, en, language)
      ?? (language === 'zh-CN' ? zh : language === 'zh-TW' ? globalThis.__agyToZhTw?.(zh) ?? zh : en);
  }
  const editBusyMessage = () => editText('请等待当前轮次结束后再编辑消息。', 'Wait for the current turn to finish before editing this message.');
  const editUnavailableMessage = () => editText('暂时无法编辑此消息。', 'This message cannot be edited right now.');
  const editRevertMessage = () => editText('无法回退到此消息。你的修改已保留。', 'Could not revert to this message. Your edit was kept.');
  const editSendMessage = () => editText('无法发送编辑后的消息。你的修改已保留。', 'Could not send the edited message. Your edit was kept.');
  const editReadMessage = () => editText('无法完整读取编辑内容。已保留修改，未回退对话。', 'Could not read the full edit. Your changes were kept and the conversation was not reverted.');
  const restoreEditLabel = () => editText('恢复未发送的修改', 'Restore unsent edit');
  const occupiedComposerMessage = () => editText('请先保存并清空输入框和附件，再恢复修改。', 'Save and clear the current message and attachments before restoring the edit.');

  function reportEditFeedback(edit, message) {
    if (edit.status) edit.status.textContent = message;
    edit.onFeedback?.(message);
  }

  function findMountedEditComposer(cascadeId) {
    const selector = '[data-testid="agent-input-box"]';
    const inputs = document.querySelectorAll?.(selector) || [];
    for (const inputBox of inputs) {
      if (!inputBox.isConnected || !inputBox.parentNode?.isConnected || inputBox.closest?.('[data-agy-editor-slot]')) continue;
      const list = providers(inputBox);
      const ibCtx = list.find(p => p.value?.inputBoxRef && typeof p.value?.getLexicalEditor === 'function')?.value;
      const box = ibCtx?.inputBoxRef?.current || list.find(p => p.value?.inputBoxRef?.current)?.value.inputBoxRef.current;
      const editor = box?.lexicalRef?.current || ibCtx?.getLexicalEditor?.();
      const identity = composerCascadeId(inputBox) || composerCascadeId(editor?.getRootElement?.());
      if (identity === cascadeId && box && editor) return { inputBox, box, editor };
    }
    return null;
  }

  function restoreComposerHome(record) {
    try {
      const homeId = composerCascadeId(record.homeParent);
      const homeMatches = homeId ? homeId === record.cascadeId : currentConversationId() === record.homeRouteId;
      const connectedHome = record.homeParent?.isConnected && homeMatches;
      let target = connectedHome && record.inputBox?.parentNode === record.homeParent
        ? record : findMountedEditComposer(record.cascadeId);
      if (!target && record.inputBox && connectedHome) {
        // Once replaced, the old React composer must stay detached.
        if (record.inputBox.parentNode === record.inlineHost) {
          const refNode = record.homeNext?.parentNode === record.homeParent ? record.homeNext : null;
          record.homeParent.insertBefore(record.inputBox, refNode);
        }
        if (record.inputBox.parentNode === record.homeParent) target = record;
      }
      if (!target) return false;
      if (record.restoreDraft) {
        if (!applyEditorSnapshot(target.editor, record.savedSnapshot)) return false;
        target.box?.setMediaAttachments?.(record.savedMedia);
      }
      if (record.inputBox !== target.inputBox && record.inputBox?.parentNode === record.inlineHost) {
        // The native host has mounted a replacement for this conversation.
        record.inputBox.remove();
      }
      if (record.inlineHost && record.inputBox?.parentNode === record.inlineHost) return false;
      record.inlineHost?.remove?.();
      record.element?.removeAttribute?.('data-agy-editing-target');
      return true;
    } catch {
      return false;
    }
  }

  function retryComposerRecovery(cascadeId) {
    const record = composerRecoveries.get(cascadeId);
    if (!record) return true;
    if (!restoreComposerHome(record)) return false;
    composerRecoveries.delete(cascadeId);
    return true;
  }

  function retryComposerRecoveries() {
    for (const cascadeId of composerRecoveries.keys()) retryComposerRecovery(cascadeId);
    for (const cascadeId of failedEditDrafts.keys()) showFailedEditRecovery(cascadeId);
  }

  function showFailedEditRecovery(cascadeId) {
    const entry = failedEditDrafts.get(cascadeId);
    const target = runtimeEnabled && pendingEdit?.cascadeId !== cascadeId && !composerRecoveries.has(cascadeId)
      ? findMountedEditComposer(cascadeId) : null;
    const input = target?.inputBox;
    if (input && entry.button?.nextSibling === input) return;
    entry.button?.remove();
    entry.button = null;
    if (!input) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.testid = 'agy-restore-unsent-edit';
    button.className = 'px-2 py-1 rounded-md border border-border bg-card text-sm text-foreground hover:bg-secondary cursor-pointer';
    button.textContent = restoreEditLabel();
    button.addEventListener('click', event => {
      event.stopPropagation();
      if (entry.button !== button || !runtimeEnabled || pendingEdit || editSubmissions.has(cascadeId) || composerRecoveries.has(cascadeId)) return;
      const current = findMountedEditComposer(cascadeId);
      if (current?.inputBox !== input) return;
      const { editor, box } = current;
      const draft = entry.drafts[0];
      try {
        const before = snapshotEditorState(editor);
        const items = inlineEditItems(JSON.parse(before.json)?.root);
        const media = box.getMediaAttachments();
        if (!items || items.length || !Array.isArray(media) || media.length) {
          button.textContent = occupiedComposerMessage();
          return;
        }
        if (!applyEditorSnapshot(editor, draft.snapshot)) throw new Error();
        try {
          if (draft.media.length && box.setMediaAttachments([...draft.media]) === false) throw new Error();
        } catch (error) {
          applyEditorSnapshot(editor, before);
          throw error;
        }
      } catch {
        button.textContent = editUnavailableMessage();
        return;
      }
      entry.drafts.shift();
      button.remove();
      entry.button = null;
      if (entry.drafts.length) showFailedEditRecovery(cascadeId);
      else failedEditDrafts.delete(cascadeId);
      editor.focus?.();
    });
    input.parentNode.insertBefore(button, input);
    entry.button = button;
  }

  function keepFailedEdit(cascadeId, snapshot, media) {
    if (disposed) return;
    const entry = failedEditDrafts.get(cascadeId) || { drafts: [] };
    entry.drafts.push({ snapshot, media });
    failedEditDrafts.set(cascadeId, entry);
    showFailedEditRecovery(cascadeId);
  }

  function preserveEdit(edit, editSnapshot, editMedia) {
    const { cascadeId, stepIndex, messageItems, comments, label, cancelLabel, onFeedback } = edit;
    const record = { cascadeId, stepIndex, messageItems, comments, label, cancelLabel, onFeedback, editSnapshot, editMedia };
    suspendedEdits.set(cascadeId, record);
    return record;
  }

  function endInlineEdit(edit, restoreDraft = true) {
    pendingEdit = null;
    edit.restoreDraft = restoreDraft;
    if (!restoreComposerHome(edit)) {
      composerRecoveries.set(edit.cascadeId, edit);
      if (edit.inlineHost) edit.inlineHost.inert = true;
    }
    notifyEdit();
  }

  function inlineEditItems(root) {
    if (root?.type !== 'root' || !Array.isArray(root.children)) return null;
    const items = [];
    const appendText = text => {
      const last = items.at(-1)?.chunk;
      if (last?.case === 'text') last.value += text;
      else if (text) items.push({ chunk: { case: 'text', value: text } });
    };
    const appendNode = node => {
      if (node?.type === 'autolink' && Array.isArray(node.children)) return node.children.every(appendNode);
      if (node?.children != null) return false;
      if (node?.type === 'linebreak') appendText('\n');
      else if (node?.type === 'tab') appendText('\t');
      else if ((node?.type === 'text' || node?.type === 'dictation-draft-text') && typeof node.text === 'string') appendText(node.text);
      else if (node?.type === 'contextScopeItemMention' || node?.type === 'beautifulMention' || node?.type === 'mention') {
        if (String(node.data?.resolving) === 'true') return false;
        const item = globalThis.__agyNativeBindings?.composerNodeToItem?.(node);
        const scope = item?.chunk?.value?.scopeItem;
        if (item?.chunk?.case !== 'item' || !scope?.case || scope.value == null) return false;
        items.push(item);
      } else return false;
      return true;
    };
    for (const [index, block] of root.children.entries()) {
      if (index) appendText('\n');
      if (block?.type === 'paragraph') {
        if (!Array.isArray(block.children) || !block.children.every(appendNode)) return null;
      } else if (!appendNode(block)) return null;
    }
    return items;
  }
  function canSubmitEdit(edit) {
    if (pendingEdit !== edit) return false;
    if (!isMessageEditBusy(edit.cascadeId, edit.element)) return true;
    reportEditFeedback(edit, editBusyMessage());
    return false;
  }

  async function submitEdit(edit, editSnapshot, editMedia, send) {
    if (!canSubmitEdit(edit)) return;
    const savedMedia = [...editMedia];
    editSubmissions.add(edit.cascadeId);
    endInlineEdit(edit);
    let optimisticRevert;
    let reverted = false;
    try {
      optimisticRevert = edit.optimistic?.applyOptimisticRevert?.(edit.cascadeId, edit.stepIndex - 1);
      await edit.stepHandler.revertToIndex(edit.cascadeId, edit.stepIndex - 1, { conversationOnly: true });
      reverted = true;
      const result = await send();
      if (result === false || result?.ok === false) {
        keepFailedEdit(edit.cascadeId, editSnapshot, savedMedia);
        reportEditFeedback(edit, editSendMessage());
      }
      return result;
    } catch (error) {
      if (reverted) {
        keepFailedEdit(edit.cascadeId, editSnapshot, savedMedia);
      } else {
        preserveEdit(edit, editSnapshot, savedMedia);
        notifyEdit();
      }
      reportEditFeedback(edit, reverted ? editSendMessage() : editRevertMessage());
      throw error;
    } finally {
      editSubmissions.delete(edit.cascadeId);
      optimisticRevert?.dispose?.();
    }
  }

  async function submitPendingEditDirectly(edit) {
    let snapshot, items, media;
    try {
      snapshot = snapshotEditorState(edit.editor);
      items = inlineEditItems(JSON.parse(snapshot.json)?.root);
      const attachments = edit.box.getMediaAttachments();
      if (!items || !Array.isArray(attachments) || attachments.some(item => !item)) throw new Error();
      media = [...attachments];
    } catch {
      reportEditFeedback(edit, editReadMessage());
      return;
    }
    if (!media.length && !items.some(({ chunk }) => chunk.case === 'item' || chunk.value.trim())) return;
    const { sendMessage } = edit;
    return submitEdit(edit, snapshot, media, () => sendMessage({
      type: 1,
      cascadeId: edit.cascadeId,
      items,
      media,
      resend: 'edit',
      commentOverrides: edit.comments
    }));
  }

  function mountInlineEdit({element,cascadeId,stepIndex,messageItems,chatCtx,optCtx,box,editor,inputBox,homeParent,homeNext,savedSnapshot,savedMedia,comments,label,cancelLabel,onFeedback}){
    let inlineHost=null, status=null;
    if(inputBox&&homeParent&&typeof document.createElement==='function'){
      inlineHost=document.createElement('div');
      inlineHost.dataset.agyEditorSlot='';
      inlineHost.dataset.testid='agy-inline-edit-host';
      inlineHost.className='w-full flex flex-col gap-1.5';
      const header=document.createElement('div');
      header.dataset.testid='agy-edit-banner';
      header.className='flex items-center justify-between gap-2 px-2 py-1 rounded-lg border border-border bg-secondary/70 text-sm text-secondary-foreground select-none';
      const title=document.createElement('span');
      title.className='truncate';
      title.textContent=label;
      const cancelButton=document.createElement('button');
      cancelButton.type='button';
      cancelButton.dataset.testid='agy-edit-cancel';
      cancelButton.className='shrink-0 px-2 py-0.5 rounded-md border border-border bg-card text-foreground hover:bg-secondary transition-colors cursor-pointer';
      cancelButton.textContent=cancelLabel;
      cancelButton.addEventListener('click',event=>{event.stopPropagation();cancelEdit();});
      header.append(title,cancelButton);
      status=document.createElement('div');
      status.setAttribute?.('role','status');
      status.className='text-sm text-destructive empty:hidden';
      inlineHost.append(header,status);
      // Antigravity keeps empty listbox portals mounted even when no menu is open.
      const isVisiblePopup = node => {
        if (node.closest?.('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) return false;
        const rect = node.getBoundingClientRect?.();
        return rect?.width > 0 && rect.height > 0 &&
          node.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false;
      };
      const hasOpenPopup = () => {
        const selector = '[role="listbox"],[role="menu"],[data-select-popup],[data-testid="agy-context-popup"],[data-testid="agy-stats-popup"]';
        for (const popup of document.querySelectorAll?.(selector) || []) {
          if (isVisiblePopup(popup)) return true;
          // A positioned menu can render outside a zero-sized portal.
          for (const child of popup.children || []) {
            if (isVisiblePopup(child)) return true;
          }
        }
        return false;
      };
      const requiresModEnter = target => {
        for (const el of [target, inputBox]) {
          for (let node = fiber(el); node; node = node.return) {
            const props = node.memoizedProps;
            if (!props || typeof props !== 'object') continue;
            if (typeof props.sendWithModEnter === 'boolean') return props.sendWithModEnter;
            if (typeof props.sendWithEnter === 'boolean') return !props.sendWithEnter;
          }
        }
        return false;
      };
      const submit = event => {
        const edit = pendingEdit;
        if (!edit || edit.inlineHost !== inlineHost) return;
        const busy = isMessageEditBusy(edit.cascadeId, edit.element);
        if (!busy && typeof edit.sendMessage !== 'function') return;
        event.preventDefault();
        event.stopImmediatePropagation?.();
        event.stopPropagation();
        if (busy) reportEditFeedback(edit, editBusyMessage());
        else void submitPendingEditDirectly(edit).catch(() => {
          if (pendingEdit === edit) reportEditFeedback(edit, editSendMessage());
        });
      };
      inlineHost.addEventListener('keydown',event=>{
        if (event.isComposing || event.keyCode === 229) return;
        if(event.key==='Escape'&&!event.defaultPrevented&&!hasOpenPopup()){
          event.preventDefault();event.stopPropagation();cancelEdit();
          return;
        }
        // Issues #58 & #70: capture submit Enter while inline edit is active, respecting Antigravity's
        // sendWithModEnter preference so plain Enter still inserts newlines when mod+Enter send is enabled.
        const hasMod = Boolean(event.ctrlKey) !== Boolean(event.metaKey);
        const plainEnter = !event.ctrlKey && !event.metaKey;
        const modRequired = requiresModEnter(event.target);
        const isSubmitCombo = !event.shiftKey && !event.altKey && (hasMod || (!modRequired && plainEnter));
        if(event.key==='Enter'&&isSubmitCombo&&!hasOpenPopup()&&pendingEdit&&pendingEdit.inlineHost===inlineHost){
          const inEditor = Boolean(event.target?.closest?.('[contenteditable="true"]'));
          if(inEditor)submit(event);
        }
      }, true);
      inlineHost.addEventListener('click',event=>{
        if(event.target?.closest?.('[data-testid="agy-edit-cancel"]'))return;
        const sendBtn=event.target?.closest?.('[data-testid="send-button"],button[aria-label="Send message"],button[aria-label="发送消息"],button[aria-label="傳送訊息"]');
        if(sendBtn&&!sendBtn.disabled)submit(event);
      }, true);
      element.setAttribute?.('data-agy-editing-target','');
      if(element.prepend)element.prepend(inlineHost);else element.insertBefore?.(inlineHost,element.firstChild||null);
      inlineHost.append(inputBox);
    }
    pendingEdit={cascadeId,stepIndex,messageItems:Array.isArray(messageItems)?messageItems:[],element,box,editor,inputBox,homeParent,homeNext,homeRouteId:currentConversationId(),inlineHost,stepHandler:chatCtx.stepHandler,sendMessage:chatCtx.sendMessage,optimistic:optCtx,savedEditorState:savedSnapshot?.state,savedSnapshot,savedMedia,comments,label,cancelLabel,onFeedback,status};
    installRequestOverrides(element);notifyEdit();
    editor.focus?.();(inlineHost||box.getInputCardElement?.())?.scrollIntoView?.({behavior:'smooth',block:'nearest'});
    return pendingEdit;
  }
  function suspendEdit(){
    if(!pendingEdit)return null;
    const current=pendingEdit;
    const record=preserveEdit(current,snapshotEditorState(current.editor),[...(current.box?.getMediaAttachments?.()||[])]);
    endInlineEdit(current);
    return record;
  }
  function getSuspendedEdit(cascadeId){return cascadeId?suspendedEdits.get(cascadeId)||null:null;}
  function clearSuspendedEdits(cascadeId){if(cascadeId)suspendedEdits.delete(cascadeId);else{editOpenRequest=null;suspendedEdits.clear();}}
  function cancelEdit({restoreDraft=true}={}){
    if(!pendingEdit)return false;
    const current=pendingEdit;
    suspendedEdits.delete(current.cascadeId);
    endInlineEdit(current, restoreDraft);
    return true;
  }
  function findEditInputBox(element, box, cascadeId) {
    const selector = '[data-testid="agent-input-box"]';
    const view = element.closest?.('[data-testid="conversation-view"]');
    const inputBox = box?.getInputCardElement?.()?.closest?.(selector) || view?.querySelector?.(selector);
    const identity = composerCascadeId(inputBox);
    return inputBox?.isConnected !== false && (!identity || identity === cascadeId) ? inputBox : null;
  }

  async function beginEdit(element,{label='正在编辑此条消息（发送后将从此处重新生成）',cancelLabel='取消',onFeedback}={}){
    const message=userMessage(element);
    if(!message||disposed||!runtimeEnabled)throw new Error(editUnavailableMessage());
    if(editSubmissions.has(message.cascadeId)||isMessageEditBusy(message.cascadeId,element))throw new Error(editBusyMessage());
    if(!pendingEdit&&suspendedEdits.get(message.cascadeId)?.stepIndex===HU(message.metadata)){
      const resumed=resumeEdit(element);
      if(resumed)return resumed;
      throw new Error(editUnavailableMessage());
    }
    const request={};
    editOpenRequest=request;
    const routeId=currentConversationId();
    const list=providers(element);
    const chatCtx=list.find(p=>p.value?.stepHandler?.revertToIndex)?.value;
    const ibCtx=list.find(p=>p.value?.inputBoxRef&&typeof p.value?.getLexicalEditor==='function')?.value;
    const optCtx=list.find(p=>typeof p.value?.applyOptimisticRevert==='function')?.value;
    const box=ibCtx?.inputBoxRef?.current||chatCtx?.inputBoxRef?.current;
    const editor=box?.lexicalRef?.current||ibCtx?.getLexicalEditor?.();
    if(!chatCtx?.stepHandler?.revertToIndex||!box||!editor||typeof IJ!=='function'||typeof LN!=='function')throw new Error(editUnavailableMessage());
    const stepIndex=HU(message.metadata);
    const media=await hydrateMedia(message.step.media,chatCtx.stepHandler);
    if(editOpenRequest!==request||disposed||!runtimeEnabled||element.isConnected===false||currentConversationId()!==routeId)return null;
    if(editSubmissions.has(message.cascadeId)||isMessageEditBusy(message.cascadeId,element))throw new Error(editBusyMessage());
    if(pendingEdit){
      if(pendingEdit.cascadeId!==message.cascadeId)suspendEdit();
      else cancelEdit();
    }
    if(!retryComposerRecovery(message.cascadeId))throw new Error(editUnavailableMessage());
    const inputBox=findEditInputBox(element,box,message.cascadeId);
    const homeParent=inputBox?.parentNode||inputBox?.parentElement;
    if(!inputBox||!homeParent||homeParent.isConnected===false||
      (ibCtx?.inputBoxRef?.current||chatCtx.inputBoxRef?.current)!==box)throw new Error(editUnavailableMessage());
    const homeNext=inputBox.nextSibling;
    const savedSnapshot=snapshotEditorState(editor);
    const savedMedia=[...(box.getMediaAttachments?.()||[])];
    suspendedEdits.delete(message.cascadeId);
    editor.setEditorState(IJ(editor,LN(message.step.items||[])));
    box.setMediaAttachments?.(media);
    chatCtx.restoreReviewComments?.({cascadeId:message.cascadeId,comments:message.step});
    return mountInlineEdit({
      element,cascadeId:message.cascadeId,stepIndex,messageItems:message.step.items||[],chatCtx,optCtx,box,editor,inputBox,homeParent,homeNext,savedSnapshot,savedMedia,
      comments:{artifactComments:message.step.artifactComments||[],fileDiffComments:message.step.fileDiffComments||[],fileComments:message.step.fileComments||[]},
      label,cancelLabel,onFeedback
    });
  }
  function resumeEdit(element){
    if(pendingEdit||!element||!runtimeEnabled||disposed||element.isConnected===false)return null;
    const message=userMessage(element);
    if(!message)return null;
    const suspended=suspendedEdits.get(message.cascadeId);
    if(!suspended||HU(message.metadata)!==suspended.stepIndex||!retryComposerRecovery(message.cascadeId))return null;
    if(editSubmissions.has(message.cascadeId)||isMessageEditBusy(message.cascadeId,element))return null;
    const list=providers(element);
    const chatCtx=list.find(p=>p.value?.stepHandler?.revertToIndex)?.value;
    const ibCtx=list.find(p=>p.value?.inputBoxRef&&typeof p.value?.getLexicalEditor==='function')?.value;
    const optCtx=list.find(p=>typeof p.value?.applyOptimisticRevert==='function')?.value;
    const box=ibCtx?.inputBoxRef?.current||chatCtx?.inputBoxRef?.current;
    const editor=box?.lexicalRef?.current||ibCtx?.getLexicalEditor?.();
    const inputBox=findEditInputBox(element,box,message.cascadeId);
    const homeParent=inputBox?.parentNode||inputBox?.parentElement;
    const homeNext=inputBox?.nextSibling||null;
    if(!chatCtx?.stepHandler?.revertToIndex||!box||!editor||!inputBox||!homeParent||homeParent.isConnected===false)return null;
    const savedSnapshot=snapshotEditorState(editor);
    const savedMedia=[...(box.getMediaAttachments?.()||[])];
    if(!applyEditorSnapshot(editor,suspended.editSnapshot))return null;
    try{box.setMediaAttachments?.(suspended.editMedia);}catch{
      applyEditorSnapshot(editor,savedSnapshot);
      return null;
    }
    suspendedEdits.delete(message.cascadeId);
    return mountInlineEdit({
      element,cascadeId:suspended.cascadeId,stepIndex:suspended.stepIndex,messageItems:suspended.messageItems||message.step.items||[],chatCtx,optCtx,box,editor,inputBox,homeParent,homeNext,
      savedSnapshot,savedMedia,comments:suspended.comments,
      label:suspended.label,cancelLabel:suspended.cancelLabel,onFeedback:suspended.onFeedback
    });
  }
  const REMOTE_TRAJ_VERBOSITY_DEBUG = 1;
  const REMOTE_TRAJ_DEBOUNCE_MS = 200;
  const REMOTE_TRAJ_INIT_TIMEOUT_MS = 8000;
  const REMOTE_TRAJ_COOLDOWN_BASE_MS = 15000;
  const REMOTE_TRAJ_COOLDOWN_MAX_MS = 120000;
  const REMOTE_TRAJ_CACHE_LIMIT = 24;
  const REMOTE_TRAJ_EMPTY_SLICE = Object.freeze({ startIndex: 0, endIndexExclusive: 0 });
  const remoteTrajectoryCache = new Map();
  const remoteTrajectoryInflight = new Map();
  const remoteTrajectoryCooldown = new Map();
  let remoteTrajectoryStream = null;
  let remoteHistoryUntil = 0;
  const remoteScrollTops = new WeakMap();
  let remoteTrajectoryWait = null;
  let remoteTrajectoryRevSeq = 0;

  function protoNumber(val, fallback = 0) {
    if (typeof val === 'bigint') return Number(val);
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }
  function protoTimestampMs(ts) {
    if (!ts || typeof ts !== 'object') return null;
    const sec = protoNumber(ts.seconds, NaN);
    const nanos = protoNumber(ts.nanos, 0);
    if (!Number.isFinite(sec) || sec <= 0) return null;
    return Math.round(sec * 1000 + nanos / 1e6);
  }
  function protoDurationMs(dur) {
    if (!dur || typeof dur !== 'object') return null;
    const sec = protoNumber(dur.seconds, NaN);
    const nanos = protoNumber(dur.nanos, 0);
    if (!Number.isFinite(sec) && !Number.isFinite(nanos)) return null;
    const ms = Math.round((Number.isFinite(sec) ? sec : 0) * 1000 + (Number.isFinite(nanos) ? nanos : 0) / 1e6);
    return Number.isFinite(ms) && ms >= 0 ? ms : null;
  }
  function estimateCompactTokens(text) {
    if (typeof text !== 'string' || !text) return 0;
    let cjk = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if ((code >= 0x4E00 && code <= 0x9FFF) || (code >= 0x3400 && code <= 0x4DBF) || (code >= 0x3000 && code <= 0x303F) || (code >= 0xFF00 && code <= 0xFFEF)) cjk++;
    }
    const other = text.length - cjk;
    return Math.max(500, Math.ceil(cjk * 1.15 + other / 3.8));
  }
  function serializeModelUsage(mu) {
    if (!mu || typeof mu !== 'object') return null;
    const inputTokens = protoNumber(mu.inputTokens, 0);
    const cacheReadTokens = protoNumber(mu.cacheReadTokens, 0);
    const outputTokens = protoNumber(mu.outputTokens, 0);
    const thinkingOutputTokens = protoNumber(mu.thinkingOutputTokens, 0);
    const responseOutputTokens = protoNumber(mu.responseOutputTokens, 0);
    const model = protoNumber(mu.model, 0) || null;
    const apiProvider = protoNumber(mu.apiProvider, 0) || null;
    const requestId = String(mu.responseId || mu.messageId || mu.providerAssignedMessageId || '').trim();
    const serviceTier = String(mu.serviceTier || '').trim();
    if (!(inputTokens > 0 || cacheReadTokens > 0 || outputTokens > 0 || model)) return null;
    return {
      model,
      inputTokens,
      cacheReadTokens,
      outputTokens,
      thinkingOutputTokens,
      responseOutputTokens,
      apiProvider,
      ...(serviceTier ? { serviceTier } : {}),
      ...(requestId ? { requestId } : {})
    };
  }
  function serializeContextWindow(ctx) {
    if (!ctx || typeof ctx !== 'object') return null;
    const maxTokens = protoNumber(ctx.maxContextTokens, 0);
    if (!(maxTokens > 0)) return null;
    const usedTokens = protoNumber(ctx.estimatedTokensUsed, 0);
    const groups = Array.isArray(ctx.tokenBreakdown?.groups) ? ctx.tokenBreakdown.groups : [];
    const categories = groups.slice(0, 32).map((g, idx) => ({
      key: `group-${idx}`,
      label: String(g?.name || g?.label || '').slice(0, 160),
      tokens: protoNumber(g?.numTokens ?? g?.estimatedTokens ?? g?.tokens, 0),
      children: (Array.isArray(g?.items || g?.children) ? (g.items || g.children) : []).slice(0, 64).map(c => ({
        label: String(c?.name || c?.label || '').slice(0, 160),
        tokens: protoNumber(c?.numTokens ?? c?.estimatedTokens ?? c?.tokens, 0)
      }))
    }));
    return { usedTokens, maxTokens, categories };
  }
  const REMOTE_TRAJ_MAX_JSON_CHARS = 460000;
  const REMOTE_TRAJ_DEFAULTED_GEN_FIELDS = ['executionId', 'error', 'modelEnum', 'modelDisplayName', 'responseModel', 'responseModelFull', 'thinkingTokens', 'responseTokens', 'apiProvider', 'serviceTier', 'retries'];
  const isProgressToolName = name => name === 'update_steps' || /(?:^|[:.])update_steps$/.test(name) || name === 'task_boundary';
  function compactRemoteToolArgs(name, rawArgs) {
    const str = String(rawArgs || '');
    if (!str) return '';
    if (isProgressToolName(name)) return str.slice(0, 6000);
    if (str.length <= 320) return str;
    try {
      const obj = JSON.parse(str);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const compact = {};
        for (const [k, v] of Object.entries(obj)) {
          if (typeof v === 'string') {
            if (v.length <= 180) compact[k] = v;
            else if (/^(?:path|file|uri|url|command|commandline|query|pattern|target|dir|directory|cwd|toolsummary|description|title|name|focus)$/i.test(k)) {
              compact[k] = v.slice(0, 180);
            }
          } else if (typeof v === 'number' || typeof v === 'boolean') {
            compact[k] = v;
          }
        }
        const encoded = JSON.stringify(compact);
        if (encoded.length <= 360) return encoded;
      }
    } catch {}
    return '';
  }
  function fitRemoteTrajectoryBudget(payload, maxChars = REMOTE_TRAJ_MAX_JSON_CHARS) {
    if (!payload || typeof payload !== 'object') return payload;
    if (JSON.stringify(payload).length <= maxChars) return payload;
    // Pass 0 (lossless): the host reads a missing generation field as its default
    if (Array.isArray(payload.generatorMetadata)) {
      for (const g of payload.generatorMetadata) {
        for (const key of REMOTE_TRAJ_DEFAULTED_GEN_FIELDS) {
          if (!g[key]) delete g[key];
        }
        if (g.ttftMs === null) delete g.ttftMs;
        if (g.streamingMs === null) delete g.streamingMs;
      }
    }
    if (JSON.stringify(payload).length <= maxChars) return payload;
    // Pass 1: drop argumentsJson from non-progress tool calls while preserving tool id/name counts
    if (Array.isArray(payload.steps)) {
      for (const s of payload.steps) {
        if (!Array.isArray(s?.toolCalls)) continue;
        for (const tc of s.toolCalls) {
          if (tc && !isProgressToolName(tc.name)) delete tc.argumentsJson;
        }
      }
    }
    if (JSON.stringify(payload).length <= maxChars) return payload;
    // Pass 2: shorten prose on older steps (keep recent 40) and cap taskMarkdown. Never empty it:
    // the parser needs reply text to mark a turn complete and prompt text to title it.
    if (typeof payload.taskMarkdown === 'string' && payload.taskMarkdown.length > 4000) {
      payload.taskMarkdown = payload.taskMarkdown.slice(0, 4000);
    }
    if (Array.isArray(payload.steps) && payload.steps.length > 40) {
      const keepFrom = payload.steps.length - 40;
      for (let i = 0; i < keepFrom; i++) {
        const step = payload.steps[i];
        const limit = step?.type === 'USER_INPUT' ? 120 : 40;
        if (step?.content?.length > limit) step.content = step.content.slice(0, limit);
      }
    }
    if (JSON.stringify(payload).length <= maxChars) return payload;
    // Pass 3: keep context breakdown only on the most recent 5 generations
    if (Array.isArray(payload.generatorMetadata) && payload.generatorMetadata.length > 5) {
      const keepCtxFrom = payload.generatorMetadata.length - 5;
      for (let i = 0; i < keepCtxFrom; i++) {
        if (payload.generatorMetadata[i]?.context) delete payload.generatorMetadata[i].context;
        if (payload.generatorMetadata[i]?.retryErrors) delete payload.generatorMetadata[i].retryErrors;
      }
    }
    if (JSON.stringify(payload).length <= maxChars) return payload;
    // Pass 4: drop older GENERIC steps outside the latest 80 while keeping USER_INPUT/PLANNER_RESPONSE/CHECKPOINT/generatorMetadata.
    // notify_user results stay because they decide whether a turn is complete.
    if (Array.isArray(payload.steps) && payload.steps.length > 80) {
      const keepFrom = payload.steps.length - 80;
      payload.steps = payload.steps.filter((s, idx) => idx >= keepFrom || s?.type !== 'GENERIC' || /(?:^|:)notify_user$/.test(s.toolName || ''));
    }
    // Still too large: the host would drop the whole request, so callers must leave this snapshot out.
    if (JSON.stringify(payload).length > maxChars) payload.oversized = true;
    return payload;
  }
  function serializeRemoteTrajectory(cid, rawState, summary) {
    const slice = rawState?.trajectorySlice || rawState?.trajectory || null;
    const rawSteps = Array.isArray(slice?.stepsInSlice)
      ? slice.stepsInSlice
      : (Array.isArray(slice?.steps) ? slice.steps : []);
    const rawGens = Array.isArray(slice?.generatorMetadatasInSlice)
      ? slice.generatorMetadatasInSlice
      : (Array.isArray(slice?.generatorMetadata) ? slice.generatorMetadata : []);
    const baseStepIdx = Number.isInteger(slice?.stepsSlice?.startIndex) && slice.stepsSlice.startIndex >= 0
      ? slice.stepsSlice.startIndex
      : 0;
    const steps = [];
    for (let i = 0; i < rawSteps.length && i < 4000; i++) {
      const s = rawSteps[i];
      if (!s || typeof s !== 'object') continue;
      const meta = s.metadata || {};
      const stepIndex = Number.isInteger(meta?.sourceTrajectoryStepInfo?.stepIndex)
        ? meta.sourceTrajectoryStepInfo.stepIndex
        : (baseStepIdx + i);
      const stepCase = String(s.step?.case || '');
      const val = s.step?.value || {};
      const createdMs = protoTimestampMs(meta.createdAt);
      const startedMs = protoTimestampMs(meta.startedAt);
      const viewableMs = protoTimestampMs(meta.viewableAt);
      const finishedMs = protoTimestampMs(meta.finishedGeneratingAt);
      const completedMs = protoTimestampMs(meta.completedAt);
      const status = Number.isInteger(s.status) ? s.status : null;
      const baseRecord = {
        stepIndex,
        ...(status !== null ? { status } : {}),
        ...(createdMs !== null ? { createdMs } : {}),
        ...(startedMs !== null ? { startedMs } : {}),
        ...(viewableMs !== null ? { viewableMs } : {}),
        ...(finishedMs !== null ? { finishedMs } : {}),
        ...(completedMs !== null ? { completedMs } : {})
      };
      if (stepCase === 'userInput' || s.type === 14) {
        let content = typeof val.userResponse === 'string' && val.userResponse ? val.userResponse : '';
        if (!content && Array.isArray(val.items)) {
          content = val.items.map(it => (it?.chunk?.case === 'text' ? String(it.chunk.value || '') : '')).filter(Boolean).join('');
        }
        steps.push({ ...baseRecord, type: 'USER_INPUT', content: content.slice(0, 600) });
      } else if (stepCase === 'plannerResponse' || s.type === 15) {
        const content = String(val.modifiedResponse || val.response || '').slice(0, 600);
        const toolCalls = Array.isArray(val.toolCalls)
          ? val.toolCalls.slice(0, 64).map(tc => {
              const name = String(tc?.name || '').slice(0, 160);
              return {
                id: String(tc?.id || '').slice(0, 160),
                name,
                argumentsJson: compactRemoteToolArgs(name, tc?.argumentsJson)
              };
            }).filter(tc => tc.name)
          : [];
        const modelUsage = serializeModelUsage(meta.modelUsage);
        const generatorModel = protoNumber(meta.generatorModel, 0) || null;
        steps.push({
          ...baseRecord,
          type: 'PLANNER_RESPONSE',
          content,
          ...(generatorModel ? { generatorModel } : {}),
          ...(meta.executionId ? { executionId: String(meta.executionId).slice(0, 160) } : {}),
          ...(modelUsage ? { modelUsage } : {}),
          ...(toolCalls.length ? { toolCalls } : {})
        });
      } else if (stepCase === 'errorMessage' || s.type === 12) {
        const err = val.error || val;
        const msg = String(err?.userErrorMessage || err?.shortError || err?.message || '').slice(0, 600);
        steps.push({ ...baseRecord, type: 'ERROR_MESSAGE', content: msg });
      } else if (stepCase === 'checkpoint' || s.type === 23) {
        const summaryText = String(val.checkpointSummary || val.summary || val.conversationSummary || '').trim();
        const isCompaction = Boolean(summaryText) || status === 5;
        const modelUsage = serializeModelUsage(meta.modelUsage);
        steps.push({
          ...baseRecord,
          type: 'CHECKPOINT',
          isCompaction,
          summaryTokens: summaryText ? estimateCompactTokens(summaryText) : 0,
          ...(modelUsage ? { modelUsage } : {})
        });
      } else if (stepCase === 'taskBoundary') {
        const tbArgs = {
          TaskName: String(val.taskName || '').slice(0, 240),
          Mode: String(val.mode || '').slice(0, 64),
          TaskStatus: String(val.taskStatus || '').slice(0, 400),
          TaskSummary: String(val.taskSummary || '').slice(0, 600)
        };
        steps.push({
          ...baseRecord,
          type: 'PLANNER_RESPONSE',
          content: '',
          toolCalls: [{ id: `tb-${stepIndex}`, name: 'task_boundary', argumentsJson: JSON.stringify(tbArgs) }]
        });
      } else {
        const toolCallId = String(meta?.toolCall?.id || '').trim().slice(0, 160);
        const toolName = String(meta?.toolCall?.name || '').trim().slice(0, 160);
        const renderTitle = String(val?.stepRenderInfo?.title || meta?.toolSummary || meta?.toolAction || '').trim().slice(0, 500);
        steps.push({
          ...baseRecord,
          type: 'GENERIC',
          content: renderTitle,
          ...(toolCallId ? { toolCallId } : {}),
          ...(toolName ? { toolName } : {})
        });
      }
    }
    const generatorMetadata = [];
    for (let i = 0; i < rawGens.length && i < 2000; i++) {
      const gm = rawGens[i];
      if (!gm || typeof gm !== 'object') continue;
      const stepIndices = Array.isArray(gm.stepIndices) ? gm.stepIndices.map(n => protoNumber(n, -1)).filter(n => Number.isInteger(n) && n >= 0) : [];
      const cm = gm.metadata?.case === 'chatModel' ? gm.metadata.value : null;
      const mu = cm?.usage || null;
      const planExec = gm.plannerConfig?.plannerTypeConfig?.case === 'planExecute' ? gm.plannerConfig.plannerTypeConfig.value : null;
      const modelEnum = protoNumber(cm?.model ?? mu?.model ?? gm.plannerConfig?.planModel, 0) || null;
      const executionModelEnum = protoNumber(planExec?.executionModel, 0) || null;
      const retryErrors = Array.isArray(cm?.retryInfos)
        ? cm.retryInfos.map(r => String(r?.error || '').trim()).filter(Boolean).slice(0, 16)
        : [];
      const requestId = String(cm?.customMetadata?.request_id || mu?.responseId || mu?.messageId || '').trim().slice(0, 160);
      const context = serializeContextWindow(cm?.chatStartMetadata?.contextWindowMetadata);
      generatorMetadata.push({
        executionId: String(gm.executionId || '').slice(0, 160),
        error: String(gm.error || '').slice(0, 400),
        stepIndices,
        modelEnum,
        ...(executionModelEnum ? { executionModelEnum } : {}),
        modelDisplayName: String(cm?.modelDisplayName || '').slice(0, 160),
        responseModel: String(cm?.responseModel || gm.plannerConfig?.modelName || '').slice(0, 160),
        responseModelFull: String(cm?.responseModelFull || '').slice(0, 200),
        ...(mu ? {
          inputTokens: protoNumber(mu.inputTokens, 0),
          cacheReadTokens: protoNumber(mu.cacheReadTokens, 0),
          outputTokens: protoNumber(mu.outputTokens, 0),
          thinkingTokens: protoNumber(mu.thinkingOutputTokens, 0),
          responseTokens: protoNumber(mu.responseOutputTokens, 0),
          apiProvider: protoNumber(mu.apiProvider, 0) || null,
          serviceTier: String(mu.serviceTier || '').slice(0, 64)
        } : {}),
        ...(requestId ? { requestId } : {}),
        retries: protoNumber(cm?.retries, 0),
        ...(retryErrors.length ? { retryErrors } : {}),
        ttftMs: protoDurationMs(cm?.timeToFirstToken),
        streamingMs: protoDurationMs(cm?.streamingDuration),
        ...(context ? { context } : {})
      });
    }
    let taskMarkdown = '';
    let taskUpdatedAtMs = null;
    if (Array.isArray(rawState?.artifactSnapshots)) {
      for (const art of rawState.artifactSnapshots) {
        const uri = String(art?.uri || art?.path || art?.name || '').toLowerCase();
        if (!/(?:^|[\\/])task\.md$/.test(uri)) continue;
        const text = typeof art?.content === 'string' ? art.content : (typeof art?.markdown === 'string' ? art.markdown : '');
        if (text) {
          taskMarkdown = text.slice(0, 32000);
          taskUpdatedAtMs = protoTimestampMs(art?.updatedAt || art?.lastModifiedTime) || Date.now();
          break;
        }
      }
    }
    const meta = summary?.trajectoryMetadata || {};
    const rawWs = Array.isArray(meta.workspaces) ? meta.workspaces : (Array.isArray(summary?.workspaces) ? summary.workspaces : []);
    const workspaces = rawWs.slice(0, 16).map(w => ({
      folderUri: String(w?.workspaceFolderAbsoluteUri || w?.absoluteUri || '').trim(),
      gitRootUri: String(w?.gitRootAbsoluteUri || '').trim(),
      repoName: String(w?.repository?.computedName || w?.repoName || '').trim(),
      recordedBranch: String(w?.branchName || '').trim()
    })).filter(w => w.folderUri || w.gitRootUri);
    const projectId = String(meta.projectId || summary?.projectId || '').trim();
    return fitRemoteTrajectoryBudget({
      conversationId: cid,
      steps,
      generatorMetadata,
      ...(workspaces.length ? { workspaces } : {}),
      ...(projectId ? { projectId } : {}),
      ...(taskMarkdown ? { taskMarkdown, taskUpdatedAtMs } : {})
    });
  }
  function putRemoteTrajectoryCache(cid, data, summarySig = '') {
    const rev = ++remoteTrajectoryRevSeq;
    const entry = { rev, data, summarySig, updatedAtMs: Date.now() };
    remoteTrajectoryCache.delete(cid);
    remoteTrajectoryCache.set(cid, entry);
    if (remoteTrajectoryCache.size > REMOTE_TRAJ_CACHE_LIMIT) {
      remoteTrajectoryCache.delete(remoteTrajectoryCache.keys().next().value);
    }
    return entry;
  }
  function remoteSummarySig(cid) {
    const s = store()?.getState?.()?.trajectorySummaries?.summaries?.[cid];
    if (!s) return '';
    return `${s.status || 0}|${s.stepCount || 0}|${s.lastModifiedTime?.seconds || 0}`;
  }
  function isNativeAgentStateLoaded(st) {
    return Boolean(st && (st.trajectorySlice != null || (Number.isInteger(st.status) && st.status !== 0)));
  }
  function hasRemoteSliceData(st) {
    const sl = st?.trajectorySlice;
    return Boolean(sl && (sl.stepsInSlice?.length > 0 || sl.generatorMetadatasInSlice?.length > 0));
  }
  function inspectNativeAgentProvider(cid) {
    let hasNativeHost = false;
    const inputs = typeof document?.querySelectorAll === 'function'
      ? [...document.querySelectorAll('[aria-label="Message input"],[data-agy-original-aria-label="Message input"],[data-testid="agent-input-box"]')]
      : [];
    for (const el of inputs) {
      const provider = providers(el).find(p => p.value?.cascadeContext)?.value?.cascadeContext?.state?.agentStateProvider;
      if (!provider) continue;
      hasNativeHost = true;
      const st = readAgentStateProvider(provider);
      if (st?.conversationId === cid) return { hasNativeHost, provider, state: st };
    }
    const fallbackProvider = providers(pageSource()).find(p => p.value?.cascadeContext)?.value?.cascadeContext?.state?.agentStateProvider;
    if (fallbackProvider) {
      hasNativeHost = true;
      const st = readAgentStateProvider(fallbackProvider);
      if (st?.conversationId === cid) return { hasNativeHost, provider: fallbackProvider, state: st };
    }
    return { hasNativeHost, provider: null, state: null };
  }
  function isRemoteTrajectoryWaitingForNative(cid) {
    if (disposed || !isRemoteControlConversationId(cid)) return false;
    const { hasNativeHost, state } = inspectNativeAgentProvider(cid);
    return hasNativeHost && !isNativeAgentStateLoaded(state);
  }
  function isRemoteTrajectoryCoolingDown(cid) {
    const entry = remoteTrajectoryCooldown.get(cid);
    return Boolean(entry && Date.now() < entry.retryAt);
  }
  function recordRemoteTrajectoryFailure(cid) {
    if (!cid) return;
    const prev = remoteTrajectoryCooldown.get(cid);
    const failures = Math.min(4, (prev?.failures || 0) + 1);
    const delay = Math.min(REMOTE_TRAJ_COOLDOWN_MAX_MS, REMOTE_TRAJ_COOLDOWN_BASE_MS * (2 ** (failures - 1)));
    remoteTrajectoryCooldown.delete(cid);
    remoteTrajectoryCooldown.set(cid, { failures, retryAt: Date.now() + delay });
    if (remoteTrajectoryCooldown.size > REMOTE_TRAJ_CACHE_LIMIT * 2) {
      remoteTrajectoryCooldown.delete(remoteTrajectoryCooldown.keys().next().value);
    }
  }
  function seedRemoteTrajectoryFromLive(cid, liveState, summary) {
    if (disposed || !hasRemoteSliceData(liveState)) return null;
    const existing = remoteTrajectoryCache.get(cid);
    if (existing?.source === 'stream') return existing;
    const data = serializeRemoteTrajectory(cid, liveState, summary);
    const entry = putRemoteTrajectoryCache(cid, data, remoteSummarySig(cid));
    entry.source = 'live';
    return entry;
  }
  function clearRemoteTrajectoryWait() {
    if (!remoteTrajectoryWait) return;
    try { remoteTrajectoryWait.unsub?.dispose?.(); } catch {}
    remoteTrajectoryWait = null;
  }
  function stopRemoteTrajectory() {
    clearRemoteTrajectoryWait();
    if (!remoteTrajectoryStream) return;
    try { clearTimeout(remoteTrajectoryStream.timer); } catch {}
    try { clearTimeout(remoteTrajectoryStream.initTimer); } catch {}
    try { remoteTrajectoryStream.unsub?.dispose?.(); } catch {}
    try { remoteTrajectoryStream.provider?.dispose?.(); } catch {}
    remoteTrajectoryStream = null;
  }
  function isIdleRemoteSummary(summary) {
    return Boolean(summary && summary.status === 1 && !summary.notFullyIdle);
  }
  // Older messages and the plugin's own read share one remote connection. While the user scrolls back,
  // drop our read and leave the connection to Antigravity.
  const REMOTE_HISTORY_QUIET_MS = 20000;
  const onRemoteHistoryScroll = event => {
    const target = event?.target;
    if (disposed || !target || typeof target.scrollTop !== 'number' || !target.closest?.('[data-testid="conversation-view"]')) return;
    const previous = remoteScrollTops.get(target);
    remoteScrollTops.set(target, target.scrollTop);
    if (previous === undefined || target.scrollTop >= previous || !isRemoteControlConversationId(currentConversationId())) return;
    remoteHistoryUntil = Date.now() + REMOTE_HISTORY_QUIET_MS;
    stopRemoteTrajectory();
  };
  globalThis.document?.addEventListener?.('scroll', onRemoteHistoryScroll, { capture: true, passive: true });
  const isRemoteReadPaused = () => Date.now() < remoteHistoryUntil;
  function ensureRemoteTrajectory(cid, onUpdate) {
    if (disposed || !isRemoteControlConversationId(cid)) {
      stopRemoteTrajectory();
      return null;
    }
    if (isRemoteReadPaused()) {
      stopRemoteTrajectory();
      return remoteTrajectoryCache.get(cid) || null;
    }
    const summary = store()?.getState?.()?.trajectorySummaries?.summaries?.[cid] || null;
    const sig = remoteSummarySig(cid);
    const cached = remoteTrajectoryCache.get(cid) || null;
    if (remoteTrajectoryStream?.cid === cid) {
      if (typeof onUpdate === 'function') remoteTrajectoryStream.onUpdate = onUpdate;
      if (remoteTrajectoryStream.deliveredFirst && remoteTrajectoryStream.lastIdle && sig && cached?.source === 'stream' && cached.summarySig === sig && isIdleRemoteSummary(summary)) {
        stopRemoteTrajectory();
      }
      return remoteTrajectoryCache.get(cid) || null;
    }
    if (cached?.source === 'stream' && sig && cached.summarySig === sig && isIdleRemoteSummary(summary)) {
      stopRemoteTrajectory();
      return cached;
    }
    const nativeInfo = inspectNativeAgentProvider(cid);
    if (nativeInfo.hasNativeHost && !isNativeAgentStateLoaded(nativeInfo.state)) {
      // Wait for Antigravity's native agentStateProvider to receive its initial slice first so we
      // never acquire its per-conversation streamAgentStateUpdates lock ahead of the UI.
      if (remoteTrajectoryStream) stopRemoteTrajectory();
      if (remoteTrajectoryWait?.cid !== cid) {
        clearRemoteTrajectoryWait();
        if (nativeInfo.provider && typeof nativeInfo.provider.onDidChange === 'function') {
          const waitHandle = { cid, unsub: null, onUpdate };
          waitHandle.unsub = nativeInfo.provider.onDidChange(st => {
            if (disposed || remoteTrajectoryWait !== waitHandle) return;
            if (!isNativeAgentStateLoaded(st)) return;
            clearRemoteTrajectoryWait();
            seedRemoteTrajectoryFromLive(cid, st, store()?.getState?.()?.trajectorySummaries?.summaries?.[cid] || summary);
            try { waitHandle.onUpdate?.(remoteTrajectoryCache.get(cid) || null); } catch {}
          }) || null;
          remoteTrajectoryWait = waitHandle;
        }
      } else if (typeof onUpdate === 'function') {
        remoteTrajectoryWait.onUpdate = onUpdate;
      }
      return cached;
    }
    clearRemoteTrajectoryWait();
    stopRemoteTrajectory();
    if (nativeInfo.state) seedRemoteTrajectoryFromLive(cid, nativeInfo.state, summary);
    if (isRemoteTrajectoryCoolingDown(cid)) {
      return remoteTrajectoryCache.get(cid) || null;
    }
    let svc;
    try { svc = service(); } catch { svc = null; }
    if (typeof svc?.createAgentStateProviderForConvo === 'function') {
      const handle = { cid, provider: null, unsub: null, timer: null, initTimer: null, deliveredFirst: false, lastIdle: false, onUpdate };
      const abortOnFailure = () => {
        if (disposed || remoteTrajectoryStream !== handle) return;
        recordRemoteTrajectoryFailure(cid);
        stopRemoteTrajectory();
        const live = readLiveAgentState(cid);
        const seeded = live ? seedRemoteTrajectoryFromLive(cid, live, store()?.getState?.()?.trajectorySummaries?.summaries?.[cid] || summary) : null;
        if (seeded) try { handle.onUpdate?.(seeded); } catch {}
      };
      try {
        remoteTrajectoryStream = handle;
        const provider = svc.createAgentStateProviderForConvo(cid, {
          initialStepsSlice: { startIndex: 0 },
          initialGeneratorMetadatasSlice: { startIndex: 0 },
          initialExecutorMetadatasSlice: REMOTE_TRAJ_EMPTY_SLICE,
          trajectoryVerbosity: REMOTE_TRAJ_VERBOSITY_DEBUG,
          onError: abortOnFailure,
          onNotFoundError: abortOnFailure
        });
        if (remoteTrajectoryStream !== handle) {
          try { provider?.dispose?.(); } catch {}
          return remoteTrajectoryCache.get(cid) || null;
        }
        handle.provider = provider;
        const publish = st => {
          if (disposed || remoteTrajectoryStream !== handle) return;
          if (!hasRemoteSliceData(st)) return;
          if (handle.initTimer) { clearTimeout(handle.initTimer); handle.initTimer = null; }
          remoteTrajectoryCooldown.delete(cid);
          const liveSummary = store()?.getState?.()?.trajectorySummaries?.summaries?.[cid] || summary;
          const curSig = remoteSummarySig(cid);
          const data = serializeRemoteTrajectory(cid, st, liveSummary);
          const entry = putRemoteTrajectoryCache(cid, data, curSig);
          entry.source = 'stream';
          handle.deliveredFirst = true;
          handle.lastIdle = st?.status === 1 && st?.fullyIdle !== false;
          try { handle.onUpdate?.(entry); } catch {}
          // Release the auxiliary DEBUG stream once an idle conversation's full snapshot is cached
          // so it does not compete with native RequestAgentStatePageUpdate pagination over Remote Control.
          if (handle.lastIdle && curSig && isIdleRemoteSummary(liveSummary) && remoteTrajectoryStream === handle) {
            stopRemoteTrajectory();
          }
        };
        handle.unsub = provider.onDidChange?.(st => {
          if (disposed || remoteTrajectoryStream !== handle) return;
          if (!handle.deliveredFirst) {
            publish(st);
            return;
          }
          if (handle.timer) return;
          handle.timer = setTimeout(() => {
            handle.timer = null;
            publish(provider.getState?.() || st);
          }, REMOTE_TRAJ_DEBOUNCE_MS);
        }) || null;
        const initial = provider.getState?.();
        if (initial) publish(initial);
        if (remoteTrajectoryStream === handle && !handle.deliveredFirst) {
          handle.initTimer = setTimeout(abortOnFailure, REMOTE_TRAJ_INIT_TIMEOUT_MS);
          handle.initTimer?.unref?.();
        }
        return remoteTrajectoryCache.get(cid) || null;
      } catch {
        if (remoteTrajectoryStream === handle) stopRemoteTrajectory();
        recordRemoteTrajectoryFailure(cid);
      }
    }
    // Fallback when createAgentStateProviderForConvo is absent: read mounted agentStateProvider slice
    const live = readLiveAgentState(cid);
    if (live?.trajectorySlice) {
      const data = serializeRemoteTrajectory(cid, live, summary);
      return putRemoteTrajectoryCache(cid, data, remoteSummarySig(cid));
    }
    return remoteTrajectoryCache.get(cid) || null;
  }
  async function fetchRemoteTrajectory(cid, { timeoutMs = 2500 } = {}) {
    if (disposed || !isRemoteControlConversationId(cid)) return null;
    const sig = remoteSummarySig(cid);
    const cached = remoteTrajectoryCache.get(cid);
    if (isRemoteReadPaused()) return cached || null;
    if (cached && ((remoteTrajectoryStream?.cid === cid) || (cached.source === 'stream' && sig && cached.summarySig === sig) || (Date.now() - cached.updatedAtMs < 4000))) {
      return cached;
    }
    if (isRemoteTrajectoryCoolingDown(cid)) {
      return cached || null;
    }
    const activeCid = currentConversationId();
    if (activeCid && isRemoteControlConversationId(activeCid) && isRemoteTrajectoryWaitingForNative(activeCid)) {
      return cached || null;
    }
    if (remoteTrajectoryInflight.has(cid)) return remoteTrajectoryInflight.get(cid);
    const task = (async () => {
      let svc;
      try { svc = service(); } catch { svc = null; }
      const summary = store()?.getState?.()?.trajectorySummaries?.summaries?.[cid] || null;
      if (typeof svc?.createAgentStateProviderForConvo === 'function') {
        try {
          let provider = null;
          let unsub = null;
          const snap = await new Promise(resolve => {
            let done = false;
            const finish = val => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              try { unsub?.dispose?.(); } catch {}
              try { provider?.dispose?.(); } catch {}
              resolve(val);
            };
            const timer = setTimeout(() => {
              const cur = provider?.getState?.();
              finish(hasRemoteSliceData(cur) ? cur : null);
            }, timeoutMs);
            timer?.unref?.();
            provider = svc.createAgentStateProviderForConvo(cid, {
              initialStepsSlice: { startIndex: 0 },
              initialGeneratorMetadatasSlice: { startIndex: 0 },
              initialExecutorMetadatasSlice: REMOTE_TRAJ_EMPTY_SLICE,
              trajectoryVerbosity: REMOTE_TRAJ_VERBOSITY_DEBUG,
              onError: () => finish(null),
              onNotFoundError: () => finish(null)
            });
            if (done) {
              try { provider?.dispose?.(); } catch {}
              return;
            }
            unsub = provider?.onDidChange?.(st => {
              if (hasRemoteSliceData(st)) finish(st);
            });
            const existing = provider?.getState?.();
            if (hasRemoteSliceData(existing)) finish(existing);
          });
          if (snap && !disposed) {
            remoteTrajectoryCooldown.delete(cid);
            const entry = putRemoteTrajectoryCache(cid, serializeRemoteTrajectory(cid, snap, summary), remoteSummarySig(cid));
            entry.source = 'stream';
            return entry;
          }
          recordRemoteTrajectoryFailure(cid);
        } catch {
          recordRemoteTrajectoryFailure(cid);
        }
      } else if (typeof svc?.getCascadeTrajectory === 'function') {
        try {
          const res = await svc.getCascadeTrajectory({ cascadeId: cid, verbosity: REMOTE_TRAJ_VERBOSITY_DEBUG });
          if (res?.trajectory && !disposed) {
            remoteTrajectoryCooldown.delete(cid);
            const entry = putRemoteTrajectoryCache(cid, serializeRemoteTrajectory(cid, { trajectory: res.trajectory }, summary), remoteSummarySig(cid));
            entry.source = 'stream';
            return entry;
          }
        } catch {
          recordRemoteTrajectoryFailure(cid);
        }
      }
      const live = readLiveAgentState(cid);
      if (live && !disposed) {
        return seedRemoteTrajectoryFromLive(cid, live, summary) || cached || null;
      }
      return cached || null;
    })().finally(() => remoteTrajectoryInflight.delete(cid));
    remoteTrajectoryInflight.set(cid, task);
    return task;
  }

  globalThis.__agyNativeAdapter = { version,bundleHash,get active(){return !disposed;},get stageUpdates(){return runtimeEnabled&&stageUpdatesEnabled;},get pendingEdit(){return pendingEdit;},onEditChange,beginEdit,suspendEdit,resumeEdit,isMessageEditBusy,retryComposerRecoveries,editBusyMessage,getSuspendedEdit,clearSuspendedEdits,cancelEdit,ensureRequestHook,fiber, providers, isBrowserPaneAvailable, openUrlInBrowserPane, service, authService, cloudCodeService, retrieveUserQuotaSummary, projectService, pinProjectsInSidebar, createProjectsFromDroppedEntries, loginSession, onLoginSessionChange, switchAccountLoginToAuthCode, submitAccountLoginAuthCode, cancelAccountLogin, startAccountLogin, reconnectSshWindow, wrap, store, subscribeStore, sidebarCacheState, activeChildStatusMap, isRemoteControlConversationId, isRemoteTrajectoryWaitingForNative, ensureRemoteTrajectory, stopRemoteTrajectory, fetchRemoteTrajectory, router, overview, capabilities, isAutoCommitConversation, executionState, runningConversationIds, runningConversations, unreadCount, unreadConversations, conversationSummary, conversationDirectory, sidebarTitlePrefixes, workspaceUri, workspaceUris, subagents, openSubagent, focusSideQuestion, composerCascadeId, fileTreeEntry, findComposer, readComposerDraft, replaceComposerText, composerReferences, applyComposerRewrite, restoreComposerSnapshot, composerAttachments, composerCanReadLocalPaths, composerSupportsTextAttach, canAttachDirectoryMention, canAttachMention, attachFilesToComposer, attachFileToComposer, setEnabled, setContextLimit, setSessionContextLimit, getSessionContextLimit, hydrateSessionContextLimits, setStageUpdates, setEfficientIO, setSidebarProjectLimit, installPage, fork, forkViaSideQuestion, forkPoint, nextBranchTitle, renameForkedConversation, renameConversation, setConversationUnread, setConversationPinned, setConversationArchived, stopConversation, deleteConversation, userMessage, intentUserStepIndex, extractFinalResponseFromSteps, finalResponseText, navigateTurn, replaceText, editAndResend,
    dispose(){
      stopRemoteTrajectory();
      remoteTrajectoryCache.clear();
      remoteTrajectoryInflight.clear();
      remoteTrajectoryCooldown.clear();
      globalThis.document?.removeEventListener?.('scroll', onRemoteHistoryScroll, { capture: true });
      for(const entry of failedEditDrafts.values()) entry.button?.remove();
      failedEditDrafts.clear();
      disposed=true;cachedStoreFiber=null;cachedStoreRef=null;unreadCacheRefs=null;unreadCacheToken=null;runningCacheRefs=null;runningCacheToken=null;clearSidebarLimitRefreshRetry();sessionContextLimits.clear();liveActivityByConv.clear();optimisticTitles.clear();optimisticUnread.clear();trackedSideQuestions.clear();prunedZombieModSec.clear();storeListeners.clear();suspendedEdits.clear();cancelEdit();editListeners.clear();if(sendService&&originalSend)sendService.sendUserCascadeMessage=originalSend;if(originalResolve)writeNativeHook(hookNames.resolve,originalResolve);if(originalSegmentRender&&readNativeHook(hookNames.segment)===stageSegmentRender)writeNativeHook(hookNames.segment,originalSegmentRender);if(originalSidebarItems&&hookNames.sidebarItems&&readNativeHook(hookNames.sidebarItems)===wrappedSidebarItems){writeNativeHook(hookNames.sidebarItems,originalSidebarItems);refreshSidebarList();}} };
  try { if (pageSource()) installRequestOverrides(); } catch {}
})();
