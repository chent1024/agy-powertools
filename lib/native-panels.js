(() => {
  globalThis.__agyPanels = function createPanels(env) {
    const _b = (env && env.bindings && typeof env.bindings === 'object') ? env.bindings : (globalThis.__agyNativeBindings && typeof globalThis.__agyNativeBindings === 'object' ? globalThis.__agyNativeBindings : {});
    const HC = _b.HC ?? globalThis.HC, IC = _b.IC ?? globalThis.IC, JC = _b.JC ?? globalThis.JC, Uy = _b.Uy ?? globalThis.Uy, XP = _b.XP ?? globalThis.XP, UP = _b.UP ?? globalThis.UP, TP = _b.TP ?? globalThis.TP, VP = _b.VP ?? globalThis.VP, dq = _b.dq ?? globalThis.dq, k0 = _b.k0 ?? globalThis.k0, Sy = _b.Sy ?? globalThis.Sy, kT = _b.kT ?? globalThis.kT, lT = _b.lT ?? globalThis.lT, mT = _b.mT ?? globalThis.mT, nT = _b.nT ?? globalThis.nT, Wz = _b.Wz ?? globalThis.Wz;
    const R=React,h=R.createElement,t=env.t,D=globalThis.__agyDashboard,modelDisplay=id=>typeof D?.modelDisplayName==='function'?D.modelDisplayName(id):String(id||'');
    const isReactComponent=c=>typeof c==='function'||Boolean(c&&typeof c==='object'&&(c.$$typeof===Symbol.for('react.memo')||c.$$typeof===Symbol.for('react.forward_ref')));
    const getNativeMarkdown=()=>{
      const md=env.bindings?.markdown??globalThis.__agyNativeBindings?.markdown;
      return isReactComponent(md)?md:null;
    };
    const getNativeCollapsible=()=>{
      const comp=env.bindings?.k0??globalThis.__agyNativeBindings?.k0??(typeof k0!=='undefined'?k0:null);
      return isReactComponent(comp)?comp:null;
    };
    const NativeMarkdownBoundary=R.Component?class extends R.Component{
      constructor(props){super(props);this.state={failed:false,lastText:props.text};}
      static getDerivedStateFromError(){return{failed:true};}
      static getDerivedStateFromProps(props,state){
        if(state.failed&&props.text!==state.lastText)return{failed:false,lastText:props.text};
        return null;
      }
      componentDidCatch(){}
      render(){return this.state.failed?this.props.fallback():this.props.children;}
    }:null;
    const helpers=()=>globalThis.__agyAccounts||null;
    const stripTrailingZero=s=>s.replace(/\.0+$|(\.\d*[1-9])0+$/,'$1');
    const FALLBACK_CURRENCY_META={
      USD:{code:'USD',symbol:'$',decimals:2,fallback:1,min:1,max:1,label:'USD ($)'},
      CNY:{code:'CNY',symbol:'¥',decimals:2,fallback:6.7,min:3,max:15,label:'CNY (¥)'},
      HKD:{code:'HKD',symbol:'HK$',decimals:2,fallback:7.8,min:4,max:16,label:'HKD (HK$)'},
      TWD:{code:'TWD',symbol:'NT$',decimals:2,fallback:32.5,min:15,max:65,label:'TWD (NT$)'},
      EUR:{code:'EUR',symbol:'€',decimals:2,fallback:0.92,min:0.4,max:2.5,label:'EUR (€)'},
      GBP:{code:'GBP',symbol:'£',decimals:2,fallback:0.79,min:0.35,max:2.0,label:'GBP (£)'},
      JPY:{code:'JPY',symbol:'¥',decimals:0,fallback:150,min:50,max:400,label:'JPY (¥)'},
      KRW:{code:'KRW',symbol:'₩',decimals:0,fallback:1380,min:600,max:3500,label:'KRW (₩)'},
      THB:{code:'THB',symbol:'฿',decimals:2,fallback:34.5,min:15,max:70,label:'THB (฿)'},
      SGD:{code:'SGD',symbol:'S$',decimals:2,fallback:1.34,min:0.6,max:3.0,label:'SGD (S$)'},
      CAD:{code:'CAD',symbol:'C$',decimals:2,fallback:1.38,min:0.6,max:3.0,label:'CAD (C$)'},
      AUD:{code:'AUD',symbol:'A$',decimals:2,fallback:1.54,min:0.7,max:3.5,label:'AUD (A$)'},
      BRL:{code:'BRL',symbol:'R$',decimals:2,fallback:5.8,min:2,max:15,label:'BRL (R$)'},
      TRY:{code:'TRY',symbol:'₺',decimals:2,fallback:34.5,min:5,max:200,label:'TRY (₺)'},
      VND:{code:'VND',symbol:'₫',decimals:0,fallback:25400,min:10000,max:60000,label:'VND (₫)'},
      RUB:{code:'RUB',symbol:'₽',decimals:2,fallback:96,min:20,max:400,label:'RUB (₽)'}
    };
    const currencyMeta=(globalThis.__agyCurrencyMeta&&typeof globalThis.__agyCurrencyMeta==='object')?globalThis.__agyCurrencyMeta:FALLBACK_CURRENCY_META;
    const currencyCodes=Object.keys(currencyMeta);
    const activeCurrency=()=>{const c=env.options?.()?.currency;return Object.hasOwn(currencyMeta,c)?c:'USD';};
    const activeRateFor=cur=>{
      if(cur==='USD')return 1;
      const m=Object.hasOwn(currencyMeta,cur)?currencyMeta[cur]:null;
      if(!m)return 1;
      const r=env.fxRates?.()?.[cur]??(cur==='CNY'?env.fxRate?.():null);
      return typeof r==='number'&&Number.isFinite(r)&&r>0&&r>=m.min&&r<=m.max?r:m.fallback;
    };
    const n=value=>{
      if(value==null||!Number.isFinite(Number(value)))return '-';
      const v=Number(value),opts=env.options?.()||{};
      if(opts.tokenUnit==='zh'){
        const abs=Math.abs(v),wan=opts.language==='zh-TW'?'萬':'万',yi=opts.language==='zh-TW'?'億':'亿';
        if(abs>=1e8)return `${stripTrailingZero((v/1e8).toFixed(2))}${yi}`;
        if(abs>=1e4)return `${stripTrailingZero((v/1e4).toFixed(abs>=1e6?1:2))}${wan}`;
        return String(Math.round(v));
      }
      return new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v);
    };
    const money=value=>{
      if(value==null||!Number.isFinite(Number(value)))return '-';
      const cur=activeCurrency();
      const meta=currencyMeta[cur]||currencyMeta.USD;
      const amt=Number(value)*activeRateFor(cur);
      const abs=Math.abs(amt),sign=amt<0?'-':'',sym=meta.symbol;
      const displayFloor=meta.decimals===0?0.01:0.0001;
      if(abs>0&&abs<displayFloor){
        return amt<0?`> -${sym}${displayFloor}`:`< ${sym}${displayFloor}`;
      }
      if(meta.decimals===0){
        if(abs===0)return `${sym}0`;
        if(abs>=1)return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
        return `${sign}${sym}${stripTrailingZero(abs.toFixed(2))}`;
      }
      return `${sign}${sym}${abs.toFixed(abs!==0&&abs<0.01?4:2)}`;
    };
    const pad2=v=>String(v).padStart(2,'0');
    const time=value=>{if(!value)return '-';const d=new Date(value);return Number.isFinite(d.getTime())?`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`:'-';};
    const toTw=s=>typeof globalThis.__agyToZhTw==='function'?globalThis.__agyToZhTw(s):s;
    const text=(zh,en)=>globalThis.__agyI18n?.uiText?.(zh,en,env.options().language) ?? (env.options().language==='zh-TW'?toTw(zh):env.options().language==='zh-CN'?zh:en);
    const codexServiceTierToken=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(value)?value:'';
    const subLabel=(zh,en)=>text(zh,en);
    const icon=(name,size=16,extra={})=>h(dq,{name:({token:'stacks',payments:'receipt_long',swap_horiz:'compare_arrows',expand_more:'keyboard_arrow_down',delete_sweep:'cleaning_services'})[name]||name,size,...extra});
    const quoteIcon=(size=14,extra={})=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':true,style:{flexShrink:0,display:'block'},...extra},h('path',{d:'M6 17h3l2-4V7H5v6h3l-2 4zm8 0h3l2-4V7h-6v6h3l-2 4z'}));
    const globeIcon=(size=14,extra={})=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,style:{flexShrink:0,display:'block'},...extra},h('circle',{cx:12,cy:12,r:9}),h('path',{d:'M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18'}));
    const emptyRows=[];
    const emptyCapabilities=[];
    const useMemo=R.useMemo||((compute)=>compute());
    const useScopedData=(select,deps=[])=>{
      const snapshot=useMemo(()=>{
        let hasRev=false,lastRev,previous,version=0;
        return ()=>{
          const rev=typeof env.revision==='function'?env.revision():undefined;
          if(rev!==undefined&&hasRev&&Object.is(rev,lastRev))return version;
          const next=select();
          lastRev=rev;
          hasRev=rev!==undefined;
          if(!previous||next.length!==previous.length||next.some((value,index)=>!Object.is(value,previous[index]))){previous=next;version++;}
          return version;
        };
      },deps);
      return typeof env.subscribe==='function'?R.useSyncExternalStore?.(env.subscribe,snapshot):0;
    };
    const useData=()=>typeof R.useSyncExternalStore==='function'&&typeof env.subscribe==='function'?R.useSyncExternalStore(env.subscribe,env.revision):0;
    const button=(label,onClick,extra={})=>h(Uy,{variant:'ghost',size:'sm',onClick,...extra},t(label));
    const item=(label,value)=>h(UP,{label:t(label),rightElement:h('span',{className:'tabular-nums'},value)});
    const section=(title,children)=>h(VP,{title:t(title)},children);
    const card=(title,children,right)=>h('section',{className:'pt-card'},h('div',{className:'pt-card-head'},typeof title==='string'?h('h2',null,t(title)):title,right),children);
    const DEFAULT_ENHANCE_HOTKEY='Alt+Shift+E';
    const PANEL_HOTKEY_MOD_ORDER=['Ctrl','Alt','Shift','Meta'];
    const PANEL_HOTKEY_MAC_ORDER=['Ctrl','Alt','Meta','Shift'];
    const PANEL_HOTKEY_MOD_ALIASES={ctrl:'Ctrl',control:'Ctrl',alt:'Alt',option:'Alt',opt:'Alt',shift:'Shift',meta:'Meta',cmd:'Meta',command:'Meta',super:'Meta',win:'Meta',os:'Meta'};
    const PANEL_HOTKEY_EVENT_MODS=new Set(['control','alt','shift','meta','altgraph','os']);
    const PANEL_HOTKEY_PUNCT=new Set(['-','=','[',']','\\',';',"'",'`',',','.','/']);
    const PANEL_HOTKEY_CODE_PUNCT={Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Backquote:'`',Comma:',',Period:'.',Slash:'/'};
    const PANEL_HOTKEY_CODE_PUNCT_LOWER=Object.fromEntries(Object.entries(PANEL_HOTKEY_CODE_PUNCT).map(([k,v])=>[k.toLowerCase(),v]));
    const PANEL_HOTKEY_FORBIDDEN=new Set(['enter','return','escape','esc','tab','backspace','delete','del','space','spacebar',' ','arrowup','arrowdown','arrowleft','arrowright','up','down','left','right','home','end','pageup','pagedown','insert','capslock','numlock','scrolllock','printscreen','pause','contextmenu','dead','process','unidentified']);
    const PANEL_HOTKEY_RESERVED=new Set(['Ctrl+C','Ctrl+V','Ctrl+X','Ctrl+A','Ctrl+Z','Ctrl+Y','Ctrl+W','Ctrl+R','Ctrl+Q','Meta+C','Meta+V','Meta+X','Meta+A','Meta+Z','Meta+Y','Meta+W','Meta+R','Meta+Q','Alt+F4']);
    const fallbackValidateEnhanceHotkey=raw=>{
      if(typeof raw!=='string'||raw.length>64||/[\x00-\x1f\x7f]/.test(raw))return {ok:false,reason:'invalid'};
      const trimmed=raw.trim();
      if(!trimmed)return {ok:true,value:''};
      const mods=new Set();let mainKey='';
      for(const part of trimmed.split('+')){
        const tok=part.trim();if(!tok)return {ok:false,reason:'invalid'};
        const lower=tok.toLowerCase();
        if(Object.hasOwn(PANEL_HOTKEY_MOD_ALIASES,lower)){
          const mod=PANEL_HOTKEY_MOD_ALIASES[lower];if(mods.has(mod))return {ok:false,reason:'invalid'};
          mods.add(mod);continue;
        }
        if(mainKey)return {ok:false,reason:'invalid'};
        if(PANEL_HOTKEY_FORBIDDEN.has(lower))return {ok:false,reason:'unsupported-key'};
        if(/^[a-zA-Z]$/.test(tok))mainKey=tok.toUpperCase();
        else if(/^[0-9]$/.test(tok))mainKey=tok;
        else if(/^f([1-9]|1[0-2])$/i.test(tok))mainKey=`F${tok.slice(1)}`;
        else if(/^key([a-z])$/i.test(tok))mainKey=tok.slice(3).toUpperCase();
        else if(/^digit([0-9])$/i.test(tok))mainKey=tok.slice(5);
        else if(PANEL_HOTKEY_PUNCT.has(tok))mainKey=tok;
        else if(Object.hasOwn(PANEL_HOTKEY_CODE_PUNCT_LOWER,lower))mainKey=PANEL_HOTKEY_CODE_PUNCT_LOWER[lower];
        else return {ok:false,reason:'unsupported-key'};
      }
      if(!mainKey)return {ok:false,reason:'invalid'};
      if(mods.size===0)return {ok:false,reason:'modifier-required'};
      if(!/^F(?:[1-9]|1[0-2])$/.test(mainKey)&&mods.size===1&&mods.has('Shift'))return {ok:false,reason:'modifier-required'};
      const canonical=`${PANEL_HOTKEY_MOD_ORDER.filter(m=>mods.has(m)).join('+')}+${mainKey}`;
      return PANEL_HOTKEY_RESERVED.has(canonical)?{ok:false,reason:'reserved'}:{ok:true,value:canonical};
    };
    const fallbackNormalizeEnhanceHotkey=raw=>{const r=fallbackValidateEnhanceHotkey(raw);return r.ok?r.value:null;};
    const fallbackFormatEnhanceHotkey=(raw,platform)=>{
      const c=fallbackNormalizeEnhanceHotkey(raw);if(!c)return '';
      if(platform!=='darwin')return c;
      const parts=c.split('+'),key=parts[parts.length-1],mods=new Set(parts.slice(0,-1)),out=[];
      for(const m of PANEL_HOTKEY_MAC_ORDER){
        if(m==='Ctrl'&&mods.has('Ctrl'))out.push('Ctrl');
        else if(m==='Alt'&&mods.has('Alt'))out.push('Option');
        else if(m==='Meta'&&mods.has('Meta'))out.push('Cmd');
        else if(m==='Shift'&&mods.has('Shift'))out.push('Shift');
      }
      out.push(key);return out.join('+');
    };
    const fallbackCaptureEnhanceHotkey=ev=>{
      if(!ev||typeof ev!=='object')return {status:'invalid',reason:'invalid'};
      const ctrl=Boolean(ev.ctrlKey),alt=Boolean(ev.altKey),shift=Boolean(ev.shiftKey),meta=Boolean(ev.metaKey);
      const rk=typeof ev.key==='string'?ev.key:'',rc=typeof ev.code==='string'?ev.code:'';
      if((rk==='Escape'||rk==='Esc'||rc==='Escape')&&!ctrl&&!alt&&!shift&&!meta)return {status:'cancel'};
      if(PANEL_HOTKEY_EVENT_MODS.has(rk.toLowerCase()))return {status:'modifier-only'};
      let key='';
      if(/^[a-zA-Z]$/.test(rk))key=rk.toUpperCase();
      else if(/^[0-9]$/.test(rk))key=rk;
      else if(/^f([1-9]|1[0-2])$/i.test(rk))key=`F${rk.slice(1)}`;
      else if(PANEL_HOTKEY_PUNCT.has(rk))key=rk;
      else if(/^Key([A-Z])$/.test(rc))key=rc.slice(3);
      else if(/^Digit([0-9])$/.test(rc))key=rc.slice(5);
      else if(/^F([1-9]|1[0-2])$/.test(rc))key=rc;
      else if(Object.hasOwn(PANEL_HOTKEY_CODE_PUNCT,rc))key=PANEL_HOTKEY_CODE_PUNCT[rc];
      if(!key)return {status:'invalid',reason:'unsupported-key'};
      const parts=[];if(ctrl)parts.push('Ctrl');if(alt)parts.push('Alt');if(shift)parts.push('Shift');if(meta)parts.push('Meta');parts.push(key);
      const res=fallbackValidateEnhanceHotkey(parts.join('+'));
      return res.ok?{status:'valid',value:res.value}:{status:'invalid',reason:res.reason};
    };
    const enhanceHotkeyApi=()=>{
      const s=globalThis.__agyPromptEnhanceHotkey;
      if(s&&typeof s.normalizePromptEnhanceHotkey==='function'&&typeof s.formatPromptEnhanceHotkey==='function'&&typeof s.capturePromptEnhanceHotkeyEvent==='function')return s;
      return {DEFAULT_PROMPT_ENHANCE_HOTKEY:DEFAULT_ENHANCE_HOTKEY,normalizePromptEnhanceHotkey:fallbackNormalizeEnhanceHotkey,formatPromptEnhanceHotkey:fallbackFormatEnhanceHotkey,capturePromptEnhanceHotkeyEvent:fallbackCaptureEnhanceHotkey};
    };
    const style=document.createElement('style');style.dataset.agyPanelStyle='';style.textContent=`
      .pt-page,.pt-qp{--pt-motion-fast:120ms;--pt-motion-enter:180ms;--pt-ease-out:cubic-bezier(.22,1,.36,1)}
      .pt-page{--pt-success-text:color-mix(in srgb,var(--success) 78%,var(--foreground));--pt-error-text:color-mix(in srgb,var(--error) 78%,var(--foreground));--pt-page-width:880px;container:agy-page/inline-size;height:100%;display:grid;grid-template-rows:auto minmax(0,1fr);overflow:clip;background:var(--background);color:var(--foreground)}
      .pt-page[data-page-tab=requests]{--pt-page-width:1100px}
      .pt-page[data-page-tab=errors]{--pt-page-width:1200px}
      .pt-page[data-sticky-filter=true] .pt-content{padding-top:0;scroll-padding-top:64px}
      .pt-header-wrap{position:relative;z-index:20;width:100%;box-sizing:border-box;padding:16px 24px 12px;background:var(--background);border-bottom:1px solid transparent;transition:border-color 140ms ease}
      .pt-header-wrap[data-scrolled]{border-bottom-color:var(--border)}
      .pt-page[data-sticky-filter=true] .pt-header-wrap[data-scrolled]{border-bottom-color:transparent}
      .pt-page .pt-filter-bar{position:sticky;top:0;z-index:19;background:var(--background);padding:16px 4px 12px;margin:0 -4px;border-bottom:1px solid transparent;transition:border-color 140ms ease}
      .pt-page[data-sticky-filter=true][data-scrolled] .pt-filter-bar{border-bottom-color:var(--border)}
      .pt-content{--pt-content-gutter:24px;--pt-content-bottom:26px;box-sizing:border-box;width:100%;min-height:0;padding:8px var(--pt-content-gutter) var(--pt-content-bottom);display:flex;flex-direction:column;gap:16px;overflow:auto;scrollbar-gutter:stable;scroll-padding-top:12px;background:var(--background)}
      .pt-header,.pt-alert,.pt-body{width:100%;max-width:var(--pt-page-width);margin-inline:auto;min-width:0}
      .pt-body{flex:1 0 auto;display:flex;flex-direction:column}
      .pt-content:has(>.pt-body>.pt-settings){padding:8px 0 0;overflow:hidden;scrollbar-gutter:auto}
      .pt-body:has(>.pt-settings){flex:1;min-height:0;max-width:none}
      .pt-header{max-width:880px}
      .pt-header{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:12px 20px}
      .pt-header h1{display:flex;align-items:center;gap:10px;margin:0;font-size:20px;font-weight:var(--agy-fw-semibold,600);letter-spacing:-.025em;line-height:1.25}
      .pt-heading-icon,.pt-metric-icon{display:grid;place-items:center;flex:none;color:var(--primary);background:color-mix(in srgb,var(--primary) 12%,var(--card));border-radius:8px}
      .pt-heading-icon{width:32px;height:32px}
      .pt-header>.pt-toolbar{justify-content:flex-end;flex-wrap:nowrap;gap:10px}
      .pt-header>.pt-toolbar>.pt-tabs{min-width:0}
      .pt-header-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
      .pt-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .pt-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}.pt-stack{display:flex;flex-direction:column;gap:16px}
      .pt-page h3,.pt-section-title{margin:0;font-size:15px;font-weight:var(--agy-fw-semibold,600)!important;line-height:1.35;color:var(--foreground);letter-spacing:-.01em}
      .pt-tabs{box-sizing:border-box;display:inline-flex;align-items:center;min-height:32px;border:1px solid var(--border);border-radius:9999px;padding:2px;gap:2px;user-select:none;max-width:100%;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;background:color-mix(in oklab,var(--secondary) 20%,transparent);--pt-tab-active-bg:var(--secondary);--pt-tab-active-shadow:none;--pt-tab-radius:9999px}
      .pt-tabs::-webkit-scrollbar{display:none}
      .pt-tab{flex:none;display:inline-flex;align-items:center;justify-content:center;min-height:26px;padding:0 10px;white-space:nowrap;border-radius:9999px;border:0;background:transparent;color:var(--secondary-foreground);cursor:pointer;font:inherit;font-size:13px;font-weight:var(--agy-fw-normal,400);line-height:1.25;outline:none;transition:background-color var(--pt-motion-fast,120ms) ease,color var(--pt-motion-fast,120ms) ease}
      .pt-tab:not([aria-current=page]):hover{background:color-mix(in srgb,var(--foreground) 5%,transparent);color:var(--foreground)}
      .pt-tabs,.pt-qp-tabs{position:relative}
      .pt-tab,.pt-qp-tab{position:relative}
      .pt-tab[aria-current=page],.pt-qp-tab[aria-current=page]{background:var(--pt-tab-active-bg);color:var(--foreground);box-shadow:var(--pt-tab-active-shadow)}
      :is(.pt-tabs,.pt-qp-tabs)[data-tab-indicator]::before{
        content:'';position:absolute;inset:0 auto auto 0;pointer-events:none;
        width:var(--pt-tab-w);height:var(--pt-tab-h);transform:translate(var(--pt-tab-x),var(--pt-tab-y));
        border-radius:var(--pt-tab-radius);background:var(--pt-tab-active-bg);box-shadow:var(--pt-tab-active-shadow)
      }
      :is(.pt-tabs,.pt-qp-tabs)[data-tab-indicator] > [aria-current=page]{background:transparent;box-shadow:none}
      .pt-tab:focus-visible,.pt-field:focus-visible,.pt-table-wrap:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}
      .pt-field{box-sizing:border-box;min-height:34px;border:1px solid var(--border);border-radius:8px;background:var(--card);padding:0 10px;max-width:100%;font-size:13px;line-height:1.35;color:var(--foreground);display:inline-flex;align-items:center;justify-content:space-between;gap:8px;font:inherit;font-size:13px;font-weight:var(--agy-fw-normal,400);line-height:1.35;cursor:pointer;min-width:0;outline:none;transition:background-color var(--pt-motion-fast,120ms) ease,border-color var(--pt-motion-fast,120ms) ease}
      .pt-field:hover:not(:disabled),.pt-field[aria-expanded=true]{background:var(--secondary);border-color:color-mix(in srgb,var(--foreground) 20%,var(--border))}
      .pt-field>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pt-field:disabled{opacity:.42;cursor:not-allowed}
      .pt-search{box-sizing:border-box;display:flex;align-items:center;gap:7px;min-height:32px;height:32px;min-width:min(176px,100%);max-width:100%;flex:1;padding:0 12px;border:1px solid color-mix(in srgb,var(--border) 68%,transparent);border-radius:9999px;background:color-mix(in srgb,var(--secondary) 72%,var(--card));color:var(--muted-foreground);font-size:13px;line-height:1.35;transition:background-color var(--pt-motion-fast,120ms) ease,border-color var(--pt-motion-fast,120ms) ease,box-shadow var(--pt-motion-fast,120ms) ease}
      .pt-search:hover{background:color-mix(in srgb,var(--secondary) 92%,var(--card));border-color:color-mix(in srgb,var(--foreground) 14%,var(--border))}
      .pt-search:focus-within{border-color:color-mix(in srgb,var(--foreground) 24%,var(--border));box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 16%,transparent);background:var(--card)}
      .pt-search input,.pt-search input:focus,.pt-search input:focus-visible,.pt-search input:active,div.pt-search input[type=search]:is(:focus,:focus-visible,:active){min-width:0;width:100%;height:100%;padding:0;margin:0;background:transparent!important;border:0!important;outline:0 none!important;outline-color:transparent!important;outline-width:0!important;outline-style:none!important;outline-offset:0!important;box-shadow:none!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important;-webkit-appearance:none;appearance:none;color:var(--foreground);font:inherit;line-height:1.35}
      @layer theme {
        .pt-search input,.pt-search input:focus,.pt-search input:focus-visible,.pt-search input:active{outline:0 none!important;outline-color:transparent!important;outline-width:0!important;outline-style:none!important;outline-offset:0!important;box-shadow:none!important;border:0!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important}
      }
      .pt-search input::placeholder{color:var(--muted-foreground);opacity:.85}
      .pt-search input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}
      .pt-filter-bar .pt-muted{min-width:0;overflow-wrap:anywhere}
      .pt-range-note{display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;line-height:1.35;color:var(--muted-foreground);border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 55%,transparent);cursor:help}
      .pt-active-filters{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-basis:100%}
      .pt-filter-chip{display:inline-flex;align-items:center;gap:5px;max-width:260px;height:24px;padding:0 5px 0 9px;border-radius:9999px;font-size:11.5px;line-height:1;border:1px solid color-mix(in srgb,var(--primary) 34%,var(--border));background:color-mix(in srgb,var(--primary) 10%,var(--card));color:var(--foreground)}
      .pt-filter-chip>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-filter-chip-clear{display:inline-grid;place-items:center;width:16px;height:16px;flex:none;border:0;border-radius:9999px;background:transparent;color:var(--muted-foreground);cursor:pointer;padding:0;font-size:13px;line-height:1;transition:background-color 120ms ease,color 120ms ease}
      .pt-filter-chip-clear:hover{background:color-mix(in srgb,var(--foreground) 10%,transparent);color:var(--foreground)}
      .pt-filter-chip-clear:focus-visible,.pt-filter-chip-action:focus-visible,.pt-drill-link:focus-visible,.pt-drill-btn:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-filter-chip-action{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:9999px;border:1px solid var(--border);background:transparent;color:var(--muted-foreground);font:inherit;font-size:11.5px;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
      .pt-filter-chip-action:hover{background:color-mix(in srgb,var(--secondary) 65%,transparent);color:var(--foreground)}
      .pt-drill-link{border:0;background:transparent;padding:1px 5px;margin:-1px -5px;border-radius:5px;font:inherit;cursor:pointer;transition:background-color 120ms ease}
      .pt-drill-link:hover{background:color-mix(in srgb,var(--error) 12%,transparent);text-decoration:underline;text-underline-offset:2px}
      .pt-drill-btn{display:inline-grid;place-items:center;flex:none;width:20px;height:20px;border:0;border-radius:5px;background:transparent;color:var(--muted-foreground);cursor:pointer;padding:0;opacity:.55;transition:opacity 120ms ease,background-color 120ms ease,color 120ms ease}
      .pt-drill-btn:hover,.pt-drill-btn:focus-visible{opacity:1;background:color-mix(in srgb,var(--foreground) 8%,transparent);color:var(--foreground)}
      .pt-model-row{cursor:pointer;transition:background-color 120ms ease,opacity 120ms ease}
      .pt-model-row:hover{background:color-mix(in srgb,var(--secondary) 48%,transparent)}
      .pt-model-row:hover .pt-drill-btn,.pt-project-row:hover .pt-drill-btn{opacity:.95}
      .pt-model-row[data-selected=true]{background:color-mix(in srgb,var(--primary) 10%,transparent);box-shadow:inset 3px 0 0 var(--primary)}
      .pt-model-row[data-dim=true]{opacity:.52}
      .pt-model-row[data-dim=true]:hover{opacity:.88}
      .pt-model-row:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}
      .pt-empty-state{padding:32px 16px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
      .pt-empty-state strong{font-size:13px;font-weight:var(--agy-fw-medium,500);line-height:1.45}
      .pt-empty-icon{display:grid;place-items:center;width:36px;height:36px;border:1px solid var(--border);border-radius:10px;background:var(--secondary);color:var(--muted-foreground)}
      .pt-card.pt-metric{background:linear-gradient(155deg,color-mix(in srgb,var(--primary) 5%,var(--card)),var(--card) 70%)}
      .pt-metric-label{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
      .pt-metric-icon{width:28px;height:28px}
      .pt-metric .pt-value{overflow-wrap:anywhere}
      .pt-metric-counts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px}
      .pt-card{border:1px solid var(--border);border-radius:12px;background:var(--card);overflow:hidden;min-width:0}.pt-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px 10px;flex-wrap:wrap}.pt-card-head h2{font-size:14px;font-weight:var(--agy-fw-medium,500);line-height:1.35;margin:0}
      @keyframes pt-skel-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
      .pt-skel{display:block;border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,var(--secondary) 78%,transparent) 25%,color-mix(in srgb,var(--foreground) 7%,var(--secondary)) 50%,color-mix(in srgb,var(--secondary) 78%,transparent) 75%);background-size:200% 100%;animation:pt-skel-shimmer 1.6s ease-in-out infinite}
      .pt-skel-pill{border-radius:9999px}
      .pt-skel-ring{width:172px;max-width:100%;aspect-ratio:1;flex:none;background:linear-gradient(90deg,var(--secondary) 25%,color-mix(in srgb,var(--foreground) 7%,var(--secondary)) 50%,var(--secondary) 75%);background-size:200% 100%;mask-image:radial-gradient(circle closest-side,transparent 71%,#000 72% 84%,transparent 85%);animation:pt-skel-shimmer 1.6s ease-in-out infinite}
      .pt-skel-ring-sm{width:128px}
      .pt-skel-table{display:flex;flex-direction:column}
      .pt-skel-tr{display:grid;grid-template-columns:132px minmax(0,1.4fr) 72px 84px 72px;align-items:center;gap:14px;padding:13px 16px;border-bottom:1px solid var(--border)}
      .pt-skel-tr:last-child{border-bottom:0}
      @media(prefers-reduced-motion:reduce){.pt-skel,.pt-skel-ring{animation:none!important}}
      .pt-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.pt-metric .pt-spark{margin-top:auto}.pt-metric{padding:15px 16px;display:flex;flex-direction:column;gap:8px}.pt-muted{color:var(--muted-foreground);font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.45}.pt-value{font-size:26px;line-height:1.2;font-weight:var(--agy-fw-semibold,600);font-variant-numeric:tabular-nums;letter-spacing:-.02em}.pt-spark{width:100%;height:34px;display:block;color:var(--primary)}
      .pt-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.pt-table-wrap{overflow:auto;max-width:100%}.pt-table{width:100%;border-collapse:collapse;text-align:left;font-size:13px;font-variant-numeric:tabular-nums}.pt-table th{font-size:12px;color:var(--muted-foreground);font-weight:var(--agy-fw-normal,400);white-space:nowrap}.pt-table th,.pt-table td{padding:9px 11px;border-bottom:1px solid var(--border);vertical-align:middle}.pt-table tr:last-child td{border-bottom:0}.pt-status{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.pt-status[data-state=success]{color:var(--pt-success-text)}.pt-status[data-state=error]{color:var(--pt-error-text)}.pt-status-dot{width:6px;height:6px;flex:none;border-radius:50%;background:var(--muted-foreground)}.pt-status[data-state=success] .pt-status-dot{background:var(--success)}.pt-status[data-state=error] .pt-status-dot{background:var(--error)}.pt-requests{table-layout:fixed;min-width:960px}.pt-requests th,.pt-requests td{overflow:hidden;text-overflow:ellipsis}.pt-requests th,.pt-requests th.numeric{white-space:normal;overflow-wrap:break-word;hyphens:auto;line-height:1.3}.pt-requests .pt-status{max-width:100%;overflow:hidden;text-overflow:ellipsis}.pt-requests .pt-date{white-space:nowrap;font-size:12px;overflow:hidden;text-overflow:ellipsis}.pt-table .numeric{text-align:right;white-space:nowrap}
      .pt-errors{table-layout:fixed;min-width:600px}.pt-table thead tr{height:36px}.pt-requests tbody tr,.pt-errors tbody tr{height:46px}.pt-requests tbody tr:hover{background:color-mix(in srgb,var(--secondary) 45%,transparent)}.pt-cache-drop-row{background:color-mix(in srgb,var(--error) 8%,transparent);box-shadow:inset 3px 0 0 var(--error)}.pt-cache-drop-row:hover{background:color-mix(in srgb,var(--error) 13%,transparent)!important}.pt-cache-hit[data-tone=high]{color:var(--pt-success-text);font-weight:var(--agy-fw-medium,500)}.pt-cache-hit[data-tone=low]{color:var(--warning)}.pt-cache-hit[data-tone=drop]{color:var(--pt-error-text);font-weight:var(--agy-fw-semibold,600)}.pt-cache-drop-tag{display:inline-flex;align-items:center;padding:0 5px;height:15px;border-radius:4px;font-size:10px;font-weight:var(--agy-fw-semibold,600);line-height:1;background:color-mix(in srgb,var(--error) 16%,transparent);color:var(--pt-error-text);margin-top:2px}.pt-cost-val[data-high=true]{color:var(--warning);font-weight:var(--agy-fw-semibold,600)}.pt-error-text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:18px;max-height:36px}.pt-price-model{font-weight:var(--agy-fw-medium,500);white-space:nowrap}.pt-efforts{display:flex;gap:4px;margin-top:6px;flex-wrap:wrap;align-items:center}.pt-effort{font-size:11px;line-height:16px;padding:0 5px;border:1px solid var(--border);border-radius:4px;color:var(--muted-foreground)}
      .pt-pricing tbody tr,.pt-pricing tbody td{height:60px;box-sizing:border-box}
      .pt-errors tbody tr,.pt-errors tbody td{height:58px;box-sizing:border-box}
      .pt-pricing tbody td,.pt-errors tbody td{padding-block:0;vertical-align:middle}
      .pt-pricing .pt-price-model{line-height:18px}
      .pt-pricing .pt-efforts{flex-wrap:nowrap;white-space:nowrap}
      .pt-errors .pt-error-cell-content{max-height:56px;overflow:hidden}
      .pt-errors .pt-model-cell{flex-wrap:nowrap}
      .pt-errors .pt-model-cell>.pt-error-text{min-width:0}
      .pt-errors .pt-model-cell>.pt-source-tag,.pt-errors .pt-model-cell>.pt-compaction-tag,.pt-errors .pt-model-cell>.pt-cache-drop-tag{flex:none;white-space:nowrap}
      .pt-errors .pt-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-errors .pt-error-copy{text-align:right}
      .pt-price-controls{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
      .pt-price-mode{box-sizing:border-box;display:inline-flex;align-items:center;min-height:30px;gap:2px;padding:2px;border-radius:9999px;border:1px solid var(--border);background:color-mix(in oklab,var(--secondary) 20%,transparent)}
      .pt-price-mode-btn{min-height:24px;height:24px;padding:0 11px;border:0;border-radius:9999px;background:transparent;color:var(--secondary-foreground);font:inherit;font-size:12px;font-weight:var(--agy-fw-normal,400);cursor:pointer;white-space:nowrap;transition:background-color var(--pt-motion-fast,120ms) ease,color var(--pt-motion-fast,120ms) ease}
      .pt-price-mode-btn:not([aria-pressed=true]):hover{background:color-mix(in srgb,var(--foreground) 5%,transparent);color:var(--foreground)}
      .pt-price-mode-btn[aria-pressed=true]{background:var(--secondary);color:var(--foreground);font-weight:var(--agy-fw-medium,500);box-shadow:none}
      .pt-price-mode-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}
      .pt-price-promo-tag{display:inline-flex;align-items:center;font-size:10.5px;line-height:16px;padding:0 6px;border-radius:4px;font-weight:var(--agy-fw-medium,500);white-space:nowrap;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 70%,transparent);color:var(--muted-foreground)}
      .pt-price-promo-tag[data-active=true]{background:color-mix(in srgb,var(--warning) 14%,transparent);border-color:color-mix(in srgb,var(--warning) 34%,transparent);color:var(--warning)}
      .pt-model-cell{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
      .pt-compaction-tag{display:inline-flex;align-items:center;padding:0 5px;height:16px;border-radius:4px;font-size:10px;font-weight:var(--agy-fw-medium,500);line-height:1;white-space:nowrap;border:1px solid color-mix(in srgb,var(--primary) 28%,var(--border));background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary)}
      .pt-source-tag{display:inline-flex;align-items:center;padding:0 5px;height:16px;border-radius:4px;font-size:10px;font-weight:var(--agy-fw-medium,500);line-height:1;white-space:nowrap;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);background:color-mix(in srgb,var(--secondary) 72%,transparent);color:var(--muted-foreground);flex:none}
      .pt-estimated-tokens{margin-inline-start:4px;font-size:10px;white-space:nowrap}
      .pt-source-tag[data-source=safety]{color:var(--warning,#d97706)}
      .pt-source-tag[data-source=cli]{border-color:color-mix(in srgb,var(--primary) 32%,var(--border));background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary);font-weight:var(--agy-fw-semibold,600)}
      .pt-source-tag[data-source=t3]{border-color:color-mix(in srgb,#6366f1 34%,var(--border));background:color-mix(in srgb,#6366f1 12%,transparent);color:#5b5ce6;font-weight:var(--agy-fw-semibold,600)}
      .dark .pt-source-tag[data-source=t3]{border-color:color-mix(in srgb,#818cf8 40%,var(--border));background:color-mix(in srgb,#818cf8 16%,transparent);color:#a5b4fc}
      .pt-source-tag[data-source=orca]{border-color:color-mix(in srgb,#0d9488 34%,var(--border));background:color-mix(in srgb,#0d9488 12%,transparent);color:#0f766e;font-weight:var(--agy-fw-semibold,600)}
      .dark .pt-source-tag[data-source=orca]{border-color:color-mix(in srgb,#2dd4bf 40%,var(--border));background:color-mix(in srgb,#2dd4bf 16%,transparent);color:#5eead4}
      .pt-source-tag[data-source=acp]{border-color:color-mix(in srgb,#0284c7 34%,var(--border));background:color-mix(in srgb,#0284c7 12%,transparent);color:#0369a1;font-weight:var(--agy-fw-semibold,600)}
      .dark .pt-source-tag[data-source=acp]{border-color:color-mix(in srgb,#38bdf8 40%,var(--border));background:color-mix(in srgb,#38bdf8 16%,transparent);color:#7dd3fc}
      .pt-acp-box{display:flex;flex-direction:column;gap:8px;padding:10px 0 2px;border-top:1px solid color-mix(in srgb,var(--border) 65%,transparent);margin-top:4px}
      .pt-acp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-acp-list{display:flex;flex-direction:column;gap:6px}
      .pt-acp-row{display:flex;align-items:center;gap:8px;min-width:0;padding:5px 8px;border-radius:6px;border:1px solid color-mix(in srgb,var(--border) 75%,transparent);background:color-mix(in srgb,var(--secondary) 36%,transparent);font-size:12px}
      .pt-acp-row[data-disabled=true]{opacity:.58}
      .pt-acp-row-check{width:14px;height:14px;flex:none;accent-color:var(--primary);cursor:pointer}
      .pt-acp-row-email{font-size:11px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
      .pt-acp-row-path{font-size:10px;font-family:var(--font-mono,ui-monospace,monospace);color:var(--muted-foreground);opacity:.72;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left}
      .pt-acp-custom-bar{display:flex;align-items:center;gap:6px}
      .pt-acp-custom-chips{display:flex;flex-wrap:wrap;gap:6px}
      .pt-acp-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:2px 6px 2px 8px;border-radius:9999px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 65%,transparent);font-size:11px;font-family:var(--font-mono,ui-monospace,monospace);color:var(--foreground)}
      .pt-acp-chip-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
      .pt-acp-chip-rm{border:0;background:transparent;color:var(--muted-foreground);cursor:pointer;font-size:13px;line-height:1;padding:0 2px}
      .pt-acp-chip-rm:hover{color:var(--foreground)}
      .pt-routing-tag{display:inline-flex;align-items:center;padding:0 5px;height:16px;border-radius:4px;font-size:10px;font-family:var(--font-mono,ui-monospace,monospace);font-weight:var(--agy-fw-medium,500);line-height:1;white-space:nowrap;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);background:color-mix(in srgb,var(--secondary) 78%,transparent);color:var(--muted-foreground);flex:none}
      .pt-routing-tag[data-routing=mismatch]{border-color:color-mix(in srgb,var(--warning,#d97706) 38%,var(--border));background:color-mix(in srgb,var(--warning,#d97706) 14%,transparent);color:var(--warning,#d97706);font-family:inherit;font-weight:var(--agy-fw-semibold,600)}
      .pt-routing-tag[data-routing=switched]{padding:0 4px;border-color:color-mix(in srgb,var(--primary) 30%,var(--border));background:color-mix(in srgb,var(--primary) 10%,transparent);color:var(--primary)}
      .pt-routing-meta{display:flex;align-items:center;gap:4px;margin-top:2px;min-width:0}
      .pt-routing-meta .pt-source-tag{padding:0 4px;height:15px}
      .pt-routing-subline{font-size:10px;line-height:1.3;letter-spacing:-0.015em;font-family:var(--font-mono,ui-monospace,monospace);color:var(--muted-foreground);opacity:.76;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-routing-subline::before{content:'↳';margin-right:2px;opacity:.72}
      .pt-routing-subline[data-routing=mismatch]{color:var(--warning,#d97706);opacity:.95}
      .pt-variant-toggle{display:inline-flex;align-items:center;gap:2px;height:18px;padding:0 5px;border-radius:4px;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);background:color-mix(in srgb,var(--secondary) 72%,transparent);color:var(--muted-foreground);font:inherit;font-size:10px;font-variant-numeric:tabular-nums;line-height:1;cursor:pointer;flex:none;transition:background-color var(--pt-motion-fast,120ms) ease,color var(--pt-motion-fast,120ms) ease}
      .pt-variant-toggle:hover{background:var(--secondary);color:var(--foreground)}
      .pt-variant-toggle:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-variant-chevron{display:inline-flex;transition:transform var(--pt-motion-fast,120ms) ease}
      .pt-variant-toggle[aria-expanded=true] .pt-variant-chevron{transform:rotate(90deg)}
      .pt-model-variant-row td{background:color-mix(in srgb,var(--secondary) 28%,transparent);font-size:12px}
      .pt-model-variant-row[data-dim=true]{opacity:.52}
      .pt-model-variant-row td:first-child{padding-left:28px}
      .pt-model-variant-label{display:inline-flex;align-items:center;gap:5px;min-width:0;max-width:100%}
      .pt-model-variant-name{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-model-variant-name::before{content:'↳';margin-right:4px;opacity:.58}
      .pt-model-variant-row[data-routing=mismatch] .pt-model-variant-name{color:var(--warning,#d97706)}
      .pt-model-variant-row[data-unrecorded=true] .pt-model-variant-name{font-family:inherit;opacity:.72}
      .pt-extra-src-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 75%,transparent);color:var(--muted-foreground)}
      .pt-cost-th{text-decoration:underline dotted color-mix(in srgb,var(--muted-foreground) 55%,transparent);text-underline-offset:3px;cursor:help}
      .pt-heat{padding:0 18px 16px;display:flex;flex-direction:column;gap:6px;overflow:auto}.pt-heat-grid{display:grid;gap:4px;grid-template-rows:repeat(7,1fr);grid-auto-flow:column;grid-auto-columns:minmax(7px,1fr);min-width:430px;aspect-ratio:53/7;width:100%}.pt-heat-cell{border-radius:3px;min-width:0;min-height:7px;background:var(--secondary)}.pt-heat-axis{display:flex;align-items:center;justify-content:space-between;min-width:430px;font-size:10px;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-health{padding:0 18px 18px;display:flex;flex-direction:column;gap:10px}.pt-health-row{display:grid;grid-template-columns:135px minmax(0,1fr) 44px;align-items:center;gap:10px;font-size:11px}.pt-health-rail{display:grid;grid-template-columns:repeat(32,1fr);gap:3px}.pt-health-cell{height:16px;border-radius:3px;background:var(--secondary)}.pt-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-distribution{padding:0 18px 20px;display:flex;flex-direction:column;gap:16px;min-width:0}
      .pt-distribution-charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;max-width:640px;width:100%;margin-inline:auto}
      .pt-distribution-chart{margin:0;display:flex;justify-content:center;min-width:0}
      .pt-dist-card{padding:2px 16px 16px;display:grid;grid-template-columns:128px minmax(0,1fr);gap:16px;align-items:center;min-width:0}
      .pt-dist-card .pt-donut{width:128px}
      .pt-dist-card-legend{display:flex;flex-direction:column;gap:8px;min-width:0}
      .pt-dist-card-row{display:grid;grid-template-columns:minmax(0,1fr) max-content 42px;align-items:center;column-gap:10px;font-size:12px;min-width:0}
      .pt-dist-card-row>span:not(:first-child){text-align:right;white-space:nowrap}
      .pt-dist-card-share{font-size:11px;color:var(--muted-foreground)}
      .pt-dist-card-empty{font-size:12px;color:var(--muted-foreground);line-height:1.5;min-width:0}
      .pt-donut{position:relative;width:172px;max-width:100%;aspect-ratio:1;container-type:inline-size}
      .pt-donut svg{width:100%;height:100%;display:block}
      .pt-donut-total{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;pointer-events:none}
      .pt-donut-total strong{font-size:clamp(12px,13cqi,22px);line-height:1.2;font-weight:var(--agy-fw-medium,500);letter-spacing:-.025em;font-variant-numeric:tabular-nums;max-width:68%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:auto}
      .pt-donut-total .pt-muted{font-size:clamp(10px,7cqi,12px);line-height:1.25}
      .pt-donut-track{stroke:color-mix(in srgb,var(--muted-foreground) 20%,transparent)}
      .pt-donut-segment{stroke:color-mix(in oklab,var(--pt-chart) 82%,var(--card));transition:stroke 120ms ease-out,opacity 120ms ease-out}
      .pt-donut-segment:hover{stroke:var(--pt-chart)}
      .pt-donut-segment[data-dim=true]{opacity:.28}
      .pt-donut-segment[data-clickable=true]{cursor:pointer}
      .pt-distribution .pt-donut-dot,.pt-dist-card .pt-donut-dot,.pt-projects .pt-donut-dot{background:color-mix(in oklab,var(--pt-chart) 82%,var(--card))}
      .pt-distribution-legend{display:flex;flex-direction:column;gap:12px;max-width:640px;width:100%;margin-inline:auto;min-width:0}
      .pt-distribution-legend-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(64px,max-content) minmax(72px,max-content);align-items:center;column-gap:20px;font-size:12px}
      .pt-distribution-legend-row-4{grid-template-columns:minmax(0,1fr) minmax(56px,max-content) minmax(64px,max-content) minmax(72px,max-content)}
      .pt-distribution-legend-clickable{cursor:pointer;border-radius:6px;padding:3px 6px;margin:-3px -6px;transition:background-color 120ms ease-out}
      .pt-distribution-legend-clickable:hover{background:color-mix(in srgb,var(--secondary) 65%,transparent)}
      .pt-distribution-legend-clickable[data-selected=true]{background:color-mix(in srgb,var(--primary) 10%,transparent)}
      .pt-distribution-legend-row>span:not(:first-child){text-align:right;white-space:nowrap}
      .pt-distribution-model{display:flex;align-items:center;gap:8px;min-width:0}
      .pt-donut-dot{width:7px;height:7px;border-radius:50%;background:var(--pt-chart);flex:none}
      .pt-distribution-empty{text-align:center;line-height:1.5;min-width:0;width:100%;padding-block:4px;overflow-wrap:normal;word-break:normal}
      .pt-chart-0{--pt-chart:var(--chart-1)}
      .pt-chart-1{--pt-chart:var(--chart-2)}
      .pt-chart-2{--pt-chart:var(--chart-3)}
      .pt-chart-3{--pt-chart:var(--chart-4)}
      .pt-chart-4{--pt-chart:var(--chart-5)}
      .pt-chart-5{--pt-chart:var(--muted-foreground)}
      .pt-projects{padding:0 18px 18px;display:grid;grid-template-columns:minmax(200px,240px) minmax(0,1fr);gap:24px;align-items:center;min-width:0}
      .pt-project-donut-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-width:0}
      .pt-project-donut-chip{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:3px 10px;border-radius:9999px;font-size:11.5px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 65%,transparent);color:var(--foreground)}
      .pt-project-donut-clear{border:0;background:transparent;color:var(--muted-foreground);cursor:pointer;padding:0 2px;font-size:13px;line-height:1}
      .pt-project-donut-clear:hover{color:var(--foreground)}
      .pt-project-list{display:flex;flex-direction:column;gap:8px;min-width:0}
      .pt-project-row{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:8px;border:1px solid transparent;background:color-mix(in srgb,var(--secondary) 28%,transparent);cursor:pointer;text-align:left;width:100%;color:inherit;font:inherit;transition:background-color 120ms ease-out,border-color 120ms ease-out}
      .pt-project-row:hover{background:color-mix(in srgb,var(--secondary) 55%,transparent)}
      .pt-project-row[data-selected=true]{border-color:color-mix(in srgb,var(--primary) 55%,var(--border));background:color-mix(in srgb,var(--primary) 8%,transparent)}
      .pt-project-row:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-project-row-head{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;min-width:0}
      .pt-project-row-name{display:flex;align-items:center;gap:7px;min-width:0;font-weight:var(--agy-fw-medium,500)}
      .pt-project-row-share{font-size:11px;color:var(--muted-foreground);font-weight:var(--agy-fw-normal,400);font-variant-numeric:tabular-nums;flex:none}
      .pt-project-row-stats{display:inline-flex;align-items:center;gap:8px;flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}
      .pt-project-heat{display:grid;grid-template-columns:repeat(28,minmax(0,1fr));gap:3px;width:100%}
      .pt-project-heat-cell{height:11px;border-radius:2.5px;background:var(--secondary);min-width:0}
      .pt-project-axis{display:flex;align-items:center;justify-content:space-between;font-size:10px;color:var(--muted-foreground);font-variant-numeric:tabular-nums;padding:2px 10px 0}
      .pt-project-more{align-self:flex-start;margin-top:2px;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--muted-foreground);font:inherit;font-size:11.5px;cursor:pointer;transition:background-color 120ms ease-out,color 120ms ease-out}
      .pt-project-more:hover{background:color-mix(in srgb,var(--secondary) 60%,transparent);color:var(--foreground)}
      .pt-about-head{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
      .pt-about-ver{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:9999px;font-size:11.5px;line-height:1;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--secondary) 85%,transparent);color:var(--muted-foreground);border:1px solid color-mix(in srgb,var(--border) 85%,transparent)}
      .pt-about-beta{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:9999px;font-size:10.5px;line-height:1;font-weight:var(--agy-fw-semibold,600);letter-spacing:.02em;background:color-mix(in srgb,var(--warning) 14%,transparent);color:var(--warning);border:1px solid color-mix(in srgb,var(--warning) 34%,transparent);white-space:nowrap}
      .pt-about-sub{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.5;color:var(--muted-foreground)}
      .pt-about-sub[data-tone=ok]{color:var(--pt-success-text)}
      .pt-about-sub[data-tone=error]{color:var(--pt-error-text)}
      .pt-about-sub-link{display:inline-flex;align-items:center;gap:2px;color:var(--primary);text-decoration:none;font-size:12px}
      .pt-about-sub-link:hover{text-decoration:underline;text-underline-offset:2px}
      .pt-about-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
      .pt-about-btn{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
      .pt-about-btn-ok{color:var(--pt-success-text)}
      .pt-release-notes{margin:0;padding:4px 12px 14px;overflow-wrap:anywhere;max-height:260px;overflow:auto;font-size:12px;line-height:1.55;color:var(--secondary-foreground);display:flex;flex-direction:column;gap:6px}.pt-release-notes h4,.pt-release-notes h5{margin:4px 0 0;font-size:12.5px;font-weight:var(--agy-fw-semibold,600);color:var(--foreground);line-height:1.4}.pt-release-notes h4:first-child,.pt-release-notes h5:first-child{margin-top:0}.pt-release-notes p{margin:0}.pt-release-notes ul,.pt-release-notes ol{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:3px}.pt-release-notes ul{list-style:disc}.pt-release-notes ol{list-style:decimal}.pt-release-notes ul ul{list-style:circle;margin-top:3px}.pt-release-notes strong{font-weight:var(--agy-fw-semibold,600);color:var(--foreground)}.pt-release-notes code{font-family:var(--font-mono,ui-monospace,monospace);font-size:11px;padding:1px 4px;border-radius:4px;background:var(--secondary);color:var(--foreground)}.pt-release-notes a{color:var(--primary);text-decoration:underline;text-underline-offset:2px}.pt-release-notes hr{border:0;border-top:1px solid var(--border);margin:4px 0}
      .pt-plan-badge{position:relative;isolation:isolate;display:inline-flex;align-items:center;gap:9px;padding:9px 15px;border-radius:9999px;font-size:14px;font-weight:var(--agy-fw-semibold,600);border:1px solid var(--border);background:var(--secondary);white-space:nowrap}.pt-plan-symbol{display:flex;align-items:center;justify-content:center}.pt-plan-badge[data-plan=pro]{background:linear-gradient(115deg,#e0edff,#e0faf4);color:#155b69;border-color:#bbd9f3;box-shadow:0 1px 8px #397cbd15}.pt-plan-badge[data-plan=plus]{background:linear-gradient(110deg,#fff0d7,#fff8ed);color:#815013;border-color:#ecd3a7}.pt-plan-badge[data-plan=team]{background:linear-gradient(110deg,#efe3ff,#fae9f4);color:#643785;border-color:#dec7ee}
      .pt-plan-badge[data-plan^=ultra]{color:#f8f9fa;background:#202124;border-color:#5f6368;box-shadow:inset 0 1px 0 #ffffff14}.pt-plan-badge[data-plan^=ultra] .pt-plan-symbol{color:#f3d28f}.pt-plan-badge[data-plan=ultra5]{background:#202124;border-color:#ad905b;box-shadow:inset 0 1px 0 #eedbb844}.pt-plan-badge[data-plan=ultra20]{background:linear-gradient(110deg,#171819,#303033 60%,#24211a);border-color:#e7c37b;box-shadow:0 0 0 1px #d7b66e24,0 2px 12px #b9984c29,inset 0 1px 0 #fff0c955}.pt-plan-badge[data-plan=ultra20] .pt-plan-symbol{color:#f9df9b}
      .dark .pt-plan-badge[data-plan=pro]{background:linear-gradient(110deg,#1c3b54,#204539);color:#d6f1ff;border-color:#426b79}.dark .pt-plan-badge[data-plan=plus]{background:linear-gradient(110deg,#4a3521,#453d27);color:#ffedcf;border-color:#79633f}.dark .pt-plan-badge[data-plan=team]{background:linear-gradient(110deg,#3c2854,#4d2c47);color:#f3e1ff;border-color:#795689}
      .pt-bar{display:block;width:100%;height:6px;flex-shrink:0;background:var(--secondary);border-radius:9999px;overflow:hidden}.pt-bar-wrap{position:relative;width:100%;flex-shrink:0}.pt-bar-tick{position:absolute;top:-1.5px;bottom:-1.5px;width:1.5px;border-radius:1px;transform:translateX(-50%);background:color-mix(in srgb,var(--foreground) 55%,transparent);z-index:2}.pt-fill{display:block;height:100%;background:var(--primary);border-radius:inherit}@keyframes pt-indeterminate{from{transform:translateX(-100%)}to{transform:translateX(400%)}}.pt-fill[data-indeterminate=true]{animation:pt-indeterminate 1.4s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.pt-fill[data-indeterminate=true]{animation:none}}.pt-quota{padding:18px;display:flex;flex-direction:column;gap:12px;font-size:13px;line-height:1.45}.pt-estimate{display:inline-flex;align-items:center;gap:10px;font-size:12px;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-ov-sec{padding:4px;border-top:1px solid var(--border);display:flex;flex-direction:column}
      .pt-ov-toggle{display:flex;align-items:center;gap:6px;width:100%;padding:4px 6px 4px 8px;border:0;border-radius:8px;background:transparent;color:var(--foreground);font:inherit;text-align:left;cursor:pointer;outline:none}
      .pt-ov-toggle:focus-visible{box-shadow:0 0 0 1px var(--ring,var(--primary))}
      .pt-ov-header{display:flex;align-items:center;gap:4px}
      .pt-ov-header>.pt-ov-toggle{flex:1;min-width:0}
      .pt-ext-ov-clear{display:inline-grid;place-items:center;flex:none;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);cursor:pointer}
      .pt-ext-ov-clear:hover:not(:disabled){background:var(--accent);color:var(--foreground)}
      .pt-ext-ov-clear:disabled{opacity:.5;cursor:default}
      .pt-ov-title{font-size:12px;line-height:16px;font-weight:var(--agy-fw-medium,500);opacity:.5;user-select:none;transition:opacity 150ms ease}
      .pt-ov-badge{font-size:10px;line-height:1;font-weight:var(--agy-fw-medium,500);padding:2px 6px;border-radius:9999px;background:var(--border);color:var(--foreground);opacity:.5;font-variant-numeric:tabular-nums;white-space:nowrap;transition:opacity 150ms ease}
      .pt-ov-badge[data-tone=active]{background:color-mix(in srgb,var(--primary) 16%,transparent);color:var(--primary);opacity:.9}
      .pt-ov-badge[data-tone=warning]{background:color-mix(in srgb,var(--warning) 18%,transparent);color:var(--warning);opacity:.95}
      .pt-ov-badge[data-tone=critical]{background:color-mix(in srgb,var(--error) 16%,transparent);color:var(--pt-error-text,var(--error));opacity:.95}
      .pt-ov-chev{color:var(--muted-foreground);opacity:0;transform:rotate(0deg);transition:color 150ms ease,opacity 150ms ease,transform 150ms ease;flex-shrink:0}
      .pt-ov-toggle[aria-expanded=true] .pt-ov-chev{transform:rotate(90deg)}
      .pt-ov-toggle:hover .pt-ov-title,.pt-ov-toggle:focus-visible .pt-ov-title,.pt-ov-toggle:hover .pt-ov-badge,.pt-ov-toggle:focus-visible .pt-ov-badge{opacity:1}
      .pt-ov-toggle:hover .pt-ov-chev,.pt-ov-toggle:focus-visible .pt-ov-chev{opacity:1;color:var(--secondary-foreground)}
      @media(hover:none){.pt-ov-chev{opacity:.65}}
      .pt-ov-body{padding:4px 8px 6px;display:flex;flex-direction:column;gap:8px}
      .pt-progress-top{display:flex;flex-direction:column;gap:7px}
      .pt-progress-header{display:flex;align-items:center;gap:10px}
      .pt-progress-header[data-no-orb=true]{gap:8px}
      .pt-progress-orb{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;user-select:none}
      .pt-progress-orb canvas{display:block;width:100%;height:100%}
      .pt-progress-heading{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
      .pt-progress-title{font-size:13px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-progress-title[data-phase=retrying],.pt-progress-title[data-phase=waiting]{color:var(--warning)}
      .pt-progress-sub{font-size:11.5px;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted-foreground)}
      .pt-progress-pct{flex:none;font-size:11.5px;line-height:1;font-variant-numeric:tabular-nums;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .pt-dot-progress{position:relative;width:100%;height:13px;border-radius:6px;overflow:hidden;box-sizing:border-box;background:color-mix(in srgb,var(--foreground) 3.5%,transparent);border:1px solid color-mix(in srgb,var(--border) 80%,transparent);user-select:none;pointer-events:none}
      .pt-dot-progress-fill{position:absolute;inset:0 auto 0 0;border-radius:5px 2px 2px 5px;background:color-mix(in srgb,var(--foreground) 13%,transparent);transition:width 260ms cubic-bezier(.22,1,.36,1),background-color 180ms ease}
      .pt-dot-progress-fill[data-full=true]{border-radius:inherit}
      .pt-dot-progress[data-state=warning] .pt-dot-progress-fill{background:color-mix(in srgb,var(--warning) 20%,transparent)}
      .pt-dot-progress[data-state=error] .pt-dot-progress-fill{background:color-mix(in srgb,var(--error) 18%,transparent)}
      .pt-dot-progress[data-state=stopped] .pt-dot-progress-fill{background:color-mix(in srgb,var(--foreground) 8%,transparent)}
      .pt-dot-progress-edge{position:absolute;right:0;top:50%;transform:translateY(-50%);width:2px;height:62%;border-radius:1px;background:color-mix(in srgb,var(--foreground) 62%,transparent);transition:background-color 180ms ease}
      .pt-dot-progress[data-state=warning] .pt-dot-progress-edge{background:color-mix(in srgb,var(--warning) 85%,transparent)}
      .pt-dot-progress[data-state=error] .pt-dot-progress-edge{background:color-mix(in srgb,var(--error) 85%,transparent)}
      .pt-dot-progress[data-state=stopped] .pt-dot-progress-edge{background:color-mix(in srgb,var(--foreground) 34%,transparent)}
      .pt-dot-progress-dots{position:relative;z-index:2;display:grid;grid-template-columns:repeat(20,1fr);align-items:center;justify-items:center;width:100%;height:100%;box-sizing:border-box}
      .pt-dot-progress-pip{width:2.5px;height:2.5px;border-radius:9999px;background:color-mix(in srgb,var(--foreground) 22%,transparent);transition:background-color 180ms ease}
      .pt-dot-progress-pip[data-filled=true]{background:color-mix(in srgb,var(--foreground) 58%,transparent)}
      .pt-dot-progress[data-state=warning] .pt-dot-progress-pip[data-filled=true]{background:color-mix(in srgb,var(--warning) 80%,var(--foreground))}
      .pt-dot-progress[data-state=error] .pt-dot-progress-pip[data-filled=true]{background:color-mix(in srgb,var(--error) 80%,var(--foreground))}
      .pt-dot-progress[data-state=stopped] .pt-dot-progress-pip[data-filled=true]{background:color-mix(in srgb,var(--foreground) 38%,transparent)}
      .pt-task-list{display:flex;flex-direction:column;gap:1px;max-height:184px;overflow:auto}
      .pt-task{display:flex;align-items:center;gap:7px;padding:3.5px 6px;border-radius:6px;font-size:12px;color:var(--secondary-foreground);min-width:0}
      .pt-task>:first-child{flex:none}
      .pt-task[data-status=running]{background:var(--secondary);color:var(--foreground);font-weight:var(--agy-fw-medium,500)}
      .pt-task[data-status=running][data-paused=true]{background:color-mix(in srgb,var(--secondary) 55%,transparent)}
      .pt-task[data-status=complete]{color:var(--muted-foreground)}
      .pt-task[data-status=failed]{color:var(--pt-error-text,var(--error))}
      .pt-task[data-status=skipped]{color:var(--muted-foreground);opacity:.72;text-decoration:line-through}
      .pt-task-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-progress-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted-foreground)}
      .pt-progress-tools-btn{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;margin-left:-6px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11.5px;line-height:1.35;cursor:pointer;transition:background 120ms ease,color 120ms ease}
      .pt-progress-tools-btn:hover,.pt-progress-tools-btn:focus-visible{background:color-mix(in srgb,var(--secondary) 75%,transparent);color:var(--foreground)}
      .pt-progress-tools-btn:focus-visible{outline:none;box-shadow:0 0 0 1px var(--ring,var(--primary))}
      .pt-progress-tools-btn[aria-expanded=true]{color:var(--foreground)}
      .pt-progress-tools-chev{flex-shrink:0;opacity:.75;transform:rotate(0deg);transition:transform 150ms ease,opacity 150ms ease}
      .pt-progress-tools-btn[aria-expanded=true] .pt-progress-tools-chev{transform:rotate(90deg);opacity:1}
      .pt-trail{position:relative;display:flex;flex-direction:column;gap:2px}
      .pt-trail::before{content:'';position:absolute;left:9.5px;top:11px;bottom:11px;width:1px;background:color-mix(in srgb,var(--border) 100%,var(--foreground) 8%);pointer-events:none}
      .pt-trail-node{position:relative;display:flex;align-items:center;gap:8px;min-height:24px;padding:2px 6px 2px 4px;border-radius:7px;font-size:12px;min-width:0;transition:background 120ms ease}
      .pt-trail-node:hover{background:color-mix(in srgb,var(--secondary) 68%,transparent)}
      .pt-trail-dot-wrap{position:relative;z-index:1;width:12px;height:12px;flex:none;display:inline-flex;align-items:center;justify-content:center}
      .pt-trail-dot{width:6px;height:6px;border-radius:50%;background:var(--muted-foreground);box-shadow:0 0 0 2.5px var(--background)}
      .pt-trail-node[data-status=complete] .pt-trail-dot{background:var(--success)}
      .pt-trail-node[data-status=running] .pt-trail-dot{background:var(--primary);box-shadow:0 0 0 2.5px var(--background),0 0 0 5px color-mix(in srgb,var(--primary) 22%,transparent);animation:pt-beacon 1.6s ease-out infinite}
      .pt-trail-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--secondary-foreground)}
      .pt-trail-node[data-status=running] .pt-trail-label{color:var(--foreground);font-weight:var(--agy-fw-medium,500)}
      .pt-trail-dur{flex:none;font-size:11px;font-variant-numeric:tabular-nums;color:var(--muted-foreground)}
      .pt-trail-node[data-status=running] .pt-trail-dur{color:var(--primary)}
      .pt-ov-quota-body{padding:2px 0 4px;display:flex;flex-direction:column;gap:2px}
      .pt-ov-quota-row{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:5px 8px;border:0;border-radius:8px;background:transparent;color:var(--foreground);font:inherit;font-size:12px;cursor:pointer;text-align:left;transition:background 120ms ease}
      .pt-ov-codex-quota{cursor:default}
      button.pt-ov-quota-row:hover{background:color-mix(in srgb,var(--secondary) 80%,transparent)}
      .pt-ov-quota-pills{display:grid;grid-auto-flow:column;grid-auto-columns:72px;gap:6px;flex:none;font-variant-numeric:tabular-nums}
      .pt-ov-qpill{position:relative;overflow:hidden;display:inline-flex;align-items:center;justify-content:space-between;gap:4px;width:72px;height:21px;padding:0 6px;border-radius:6px;font-size:11px;white-space:nowrap;box-sizing:border-box;background:color-mix(in srgb,var(--secondary) 85%,transparent);color:var(--foreground)}
      .pt-ov-qpill-bar{position:absolute;left:0;bottom:0;height:2px;background:var(--primary)}
      .pt-ov-qpill[data-tone=warning] .pt-ov-qpill-bar{background:var(--warning)}.pt-ov-qpill[data-tone=warning]{color:var(--warning)}
      .pt-ov-qpill[data-tone=critical] .pt-ov-qpill-bar{background:var(--error)}.pt-ov-qpill[data-tone=critical]{color:var(--pt-error-text,var(--error))}
      @keyframes pt-beacon{0%{box-shadow:0 0 0 2.5px var(--background),0 0 0 2.5px color-mix(in srgb,var(--primary) 45%,transparent)}75%{box-shadow:0 0 0 2.5px var(--background),0 0 0 7px transparent}100%{box-shadow:0 0 0 2.5px var(--background),0 0 0 7px transparent}}
      @media(prefers-reduced-motion:reduce){.pt-trail-dot{animation:none!important}.pt-dot-progress-fill{transition:none!important}}
      .pt-outline{position:absolute;left:0;top:50%;transform:translateY(-50%);z-index:20;display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:28px;max-height:min(300px,46%);padding:8px 0;overflow-y:auto;scrollbar-width:none;box-sizing:border-box;-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 10px,#000 calc(100% - 10px),transparent 100%);mask-image:linear-gradient(to bottom,transparent 0,#000 10px,#000 calc(100% - 10px),transparent 100%)}.pt-outline::-webkit-scrollbar{display:none}.pt-outline-item{width:24px;height:10px;padding:0 0 0 7px;flex:none;display:flex;align-items:center;justify-content:flex-start;cursor:pointer;border:0;border-radius:4px;background:transparent;color:var(--muted-foreground)}.pt-outline-item:focus-visible{outline:none}.pt-outline-bar{display:block;width:10px;height:2px;border-radius:999px;background:color-mix(in srgb,var(--foreground) 22%,transparent);transition:width 140ms ease,background-color 140ms ease,opacity 140ms ease}.pt-outline:hover .pt-outline-bar{background:color-mix(in srgb,var(--foreground) 34%,transparent)}.pt-outline-item[data-active=true] .pt-outline-bar{width:14px;background:color-mix(in srgb,var(--foreground) 68%,transparent)}.pt-outline-item:hover .pt-outline-bar,.pt-outline-item:focus-visible .pt-outline-bar{width:16px;background:var(--foreground)}
      .pt-calendar{padding:12px;color:var(--foreground);font-size:13px;--pt-cell:34px}.pt-calendar-months,.pt-calendar-month{position:relative;width:calc(var(--pt-cell)*7)}.pt-calendar-caption{height:36px;display:flex;align-items:center;justify-content:center;margin-bottom:8px;padding-inline:28px}.pt-calendar-dropdowns{display:flex;align-items:center;justify-content:center;gap:4px}.pt-calendar-dropdowns .pt-field{height:28px;padding-inline:8px;border-radius:6px;font-size:12px;gap:4px}.pt-calendar-caption-label{display:none}.pt-calendar-nav{position:absolute;inset-inline:0;top:0;pointer-events:none;z-index:1}.pt-calendar-nav-button{width:28px;height:34px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;border-radius:6px;color:var(--foreground);cursor:pointer;pointer-events:auto}.pt-calendar-prev{position:absolute;top:0;inset-inline-start:0}.pt-calendar-next{position:absolute;top:0;inset-inline-end:0}.pt-calendar-nav-button:hover,.pt-calendar-day-button:hover{background:var(--secondary)}.pt-calendar-grid{width:100%;border-collapse:collapse;table-layout:fixed}.pt-calendar-weekday{height:28px;font-size:11px;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground);text-align:center}.pt-calendar-day{width:var(--pt-cell);height:var(--pt-cell);padding:0;text-align:center;position:relative}.pt-calendar-day-button{width:100%;height:var(--pt-cell);border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer}.pt-calendar-nav-button:focus-visible,.pt-calendar-day-button:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}.pt-calendar-today:not(.pt-calendar-selected) .pt-calendar-day-button{box-shadow:inset 0 0 0 1px var(--border)}.pt-calendar-range-middle{background:var(--secondary)}.pt-calendar-range-start .pt-calendar-day-button,.pt-calendar-range-end .pt-calendar-day-button{background:var(--primary);color:var(--primary-foreground,#fff)}.pt-calendar-range-start{border-start-start-radius:6px;border-end-start-radius:6px}.pt-calendar-range-end{border-start-end-radius:6px;border-end-end-radius:6px}.pt-calendar-outside{color:var(--muted-foreground);opacity:.55}.pt-calendar-disabled{opacity:.35}.pt-calendar-hidden{visibility:hidden}
      .pt-acct-trigger{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--foreground);cursor:pointer;text-align:left;transition:background 120ms ease,border-color 120ms ease;font:inherit}.pt-acct-trigger:hover{background:var(--sidebar-muted,var(--secondary))}.pt-acct-trigger:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-acct-avatar{width:28px;height:28px;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:var(--agy-fw-semibold,600);flex:none;border:1px solid var(--border);background:var(--secondary);color:var(--foreground);overflow:hidden}.pt-acct-avatar[data-size=lg]{width:36px;height:36px;font-size:14px}.pt-acct-avatar[data-photo=true]{background:var(--secondary)}
      .pt-acct-avatar-img{width:100%;height:100%;object-fit:cover;display:block}
      .pt-acct-avatar[data-plan=pro]{background:linear-gradient(135deg,#dbeafe,#d1fae5);color:#155b69;border-color:#93c5fd}.pt-acct-avatar[data-plan=plus]{background:linear-gradient(135deg,#fef3c7,#ffedd5);color:#815013;border-color:#fcd34d}.pt-acct-avatar[data-plan=team]{background:linear-gradient(135deg,#f3e8ff,#fce7f3);color:#643785;border-color:#d8b4fe}.pt-acct-avatar[data-plan^=ultra]{background:#202124;color:#f3d28f;border-color:#ad905b}
      .dark .pt-acct-avatar[data-plan=pro]{background:linear-gradient(135deg,#1e3a5f,#1a4731);color:#bae6fd;border-color:#3b82f6}.dark .pt-acct-avatar[data-plan=plus]{background:linear-gradient(135deg,#4a3521,#453d27);color:#ffedcf;border-color:#92400e}.dark .pt-acct-avatar[data-plan=team]{background:linear-gradient(135deg,#3c2854,#4d2c47);color:#f3e1ff;border-color:#7e22ce}
      .pt-acct-pill{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:16px;padding:1px 7px;border-radius:9999px;font-variant-numeric:tabular-nums;white-space:nowrap;background:var(--secondary);color:var(--secondary-foreground);border:1px solid transparent}
      .pt-acct-pill[data-tone=warning]{background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning);border-color:color-mix(in srgb,var(--warning) 32%,transparent)}
      .pt-acct-pill[data-tone=critical]{background:color-mix(in srgb,var(--error) 16%,transparent);color:var(--pt-error-text,var(--error));border-color:color-mix(in srgb,var(--error) 32%,transparent)}
      .pt-acct-pill[data-tone=active]{background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);border-color:color-mix(in srgb,var(--primary) 30%,transparent)}
      .pt-acct-alias-tag{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;line-height:16px;padding:1px 6px;border-radius:5px;font-weight:var(--agy-fw-medium,500);white-space:nowrap;background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--secondary-foreground);border:1px solid color-mix(in srgb,var(--border) 90%,transparent);max-width:132px}
      .pt-acct-alias-tag>svg{opacity:.62;flex-shrink:0}
      .pt-acct-alias-tag>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-acct-note-pill{display:inline-flex;align-items:center;gap:4px;max-width:176px;height:20px;padding:0 7px;border-radius:9999px;border:1px solid color-mix(in srgb,var(--border) 88%,transparent);background:color-mix(in srgb,var(--secondary) 72%,transparent);color:var(--muted-foreground);font:inherit;font-size:11px;line-height:1;cursor:pointer;white-space:nowrap;transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease}
      .pt-acct-note-pill:hover,.pt-acct-note-pill:focus-visible{color:var(--foreground);background:var(--secondary);border-color:color-mix(in srgb,var(--foreground) 22%,var(--border));outline:none}
      .pt-acct-note-pill>svg{opacity:.66;flex-shrink:0}
      .pt-acct-note-pill>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-acct-note-add{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex-shrink:0;opacity:0;transition:opacity 120ms ease,background-color 120ms ease,color 120ms ease,border-color 120ms ease}
      .pt-acct-card:hover .pt-acct-note-add,.pt-acct-card:focus-within .pt-acct-note-add,.pt-acct-table tbody tr:hover .pt-acct-note-add,.pt-acct-table tbody tr:focus-within .pt-acct-note-add,.pt-acct-note-add:focus-visible{opacity:.78}
      .pt-acct-note-add:hover,.pt-acct-note-add:focus-visible{opacity:1;color:var(--foreground);background:var(--secondary);border-color:var(--border);outline:none}
      .pt-acct-note-input{height:22px;min-width:116px;max-width:196px;padding:0 8px;border-radius:6px;border:1px solid var(--primary);background:var(--background);color:var(--foreground);font:inherit;font-size:11.5px;line-height:1;box-sizing:border-box;outline:none;box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 18%,transparent)}
      .pt-quota-reset-badge{display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:9999px;font-size:10.5px;line-height:15px;font-weight:var(--agy-fw-medium,500);white-space:nowrap;border:1px solid color-mix(in srgb,var(--border) 88%,transparent);background:color-mix(in srgb,var(--muted-foreground) 12%,transparent);color:var(--muted-foreground)}
      .pt-quota-obs-tag{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:1.4;color:var(--muted-foreground)}
      .pt-bar[data-likely-reset=true]{background:color-mix(in srgb,var(--muted-foreground) 14%,transparent)}
      .pt-bar[data-likely-reset=true] .pt-fill{background:color-mix(in srgb,var(--muted-foreground) 42%,transparent)!important}
      .pt-acct-bucket-item{display:flex;flex-direction:column;gap:4px}
      .pt-burn-anchor{position:relative;display:inline-flex;align-items:center}
      .pt-burn-trigger{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex-shrink:0;overflow:hidden;opacity:.72;transition:opacity 120ms ease,background-color 120ms ease,color 120ms ease}
      .pt-burn-trigger:hover,.pt-burn-trigger:focus-visible,.pt-burn-trigger[aria-expanded=true]{opacity:1;color:var(--foreground);background:color-mix(in srgb,var(--foreground) 8%,transparent);outline:none}
      .pt-burn-trigger:focus-visible{box-shadow:0 0 0 1.5px var(--primary)}
      .pt-burn-trigger-sm{width:18px;height:18px}
      .pt-burn-pop{width:292px!important;max-width:calc(100vw - 24px)!important;padding:11px 12px!important;border-radius:10px;border:1px solid color-mix(in srgb,var(--border) 95%,transparent);background:var(--popover,var(--card));color:var(--popover-foreground,var(--foreground));box-shadow:0 12px 30px rgba(0,0,0,.16),0 1px 4px rgba(0,0,0,.08);pointer-events:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;font-size:11.5px;line-height:1.4}
      .dark .pt-burn-pop{box-shadow:0 14px 34px rgba(0,0,0,.44),0 1px 4px rgba(0,0,0,.28)}
      .pt-burn-card{display:flex;flex-direction:column;gap:8px}
      .pt-burn-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pt-burn-pop-title{display:inline-flex;align-items:center;gap:5px;min-width:0;font-size:12px;font-weight:var(--agy-fw-semibold,600);color:var(--foreground)}
      .pt-burn-pop-title>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-burn-pop-pct{font-size:13px;font-weight:var(--agy-fw-semibold,600);font-variant-numeric:tabular-nums;flex-shrink:0}
      .pt-burn-pop-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-height:15px;font-size:10.5px;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-burn-pop-meta[data-hovering=true]{color:var(--foreground)}
      .pt-burn-chart-box{padding:6px 8px 5px;border-radius:7px;border:1px solid color-mix(in srgb,var(--border) 68%,transparent);background:color-mix(in srgb,var(--secondary) 46%,transparent);display:flex;flex-direction:column;gap:4px}
      .pt-burn-svg{width:100%;height:76px;display:block;overflow:visible;cursor:crosshair;touch-action:pan-y}
      .pt-burn-axis{position:relative;height:13px;font-size:10px;line-height:1.2;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-burn-axis-spread{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pt-burn-tick{position:absolute;top:0;white-space:nowrap}
      .pt-burn-empty{padding:12px 6px;text-align:center;font-size:11px;line-height:1.45;color:var(--muted-foreground)}
      .pt-burn-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-burn-delta{font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-offline-snaps{display:flex;flex-direction:column;gap:10px}
      @media(prefers-reduced-motion:reduce){.pt-burn-trigger,.pt-acct-note-add,.pt-acct-note-pill{transition:none}}
      .pt-acct-win-tag{display:inline-flex;align-items:center;font-size:10px;line-height:14px;padding:0 4px;border-radius:4px;font-weight:var(--agy-fw-medium,500);background:color-mix(in srgb,var(--foreground) 7%,transparent);color:var(--muted-foreground);flex-shrink:0}
      .pt-acct-plan-mini{display:inline-flex;align-items:center;gap:3px;font-size:10px;line-height:16px;padding:0 6px;border-radius:9999px;font-weight:var(--agy-fw-semibold,600);white-space:nowrap;border:1px solid var(--border);background:var(--secondary);color:var(--secondary-foreground)}
      .pt-acct-plan-mini[data-plan=pro]{background:linear-gradient(115deg,#e0edff,#e0faf4);color:#155b69;border-color:#bbd9f3}.pt-acct-plan-mini[data-plan=plus]{background:linear-gradient(110deg,#fff0d7,#fff8ed);color:#815013;border-color:#ecd3a7}.pt-acct-plan-mini[data-plan=team]{background:linear-gradient(110deg,#efe3ff,#fae9f4);color:#643785;border-color:#dec7ee}.pt-acct-plan-mini[data-plan^=ultra]{color:#f3d28f;background:#202124;border-color:#ad905b}.pt-acct-plan-mini[data-plan=ultra5]{color:#f3d28f;background:#202124;border-color:#ad905b}.pt-acct-plan-mini[data-plan=ultra20]{color:#f9df9b;background:linear-gradient(110deg,#171819,#303033 60%,#24211a);border-color:#e7c37b;box-shadow:inset 0 1px 0 #fff0c933}
      .dark .pt-acct-plan-mini[data-plan=pro]{background:linear-gradient(110deg,#1c3b54,#204539);color:#d6f1ff;border-color:#426b79}.dark .pt-acct-plan-mini[data-plan=plus]{background:linear-gradient(110deg,#4a3521,#453d27);color:#ffedcf;border-color:#79633f}.dark .pt-acct-plan-mini[data-plan=team]{background:linear-gradient(110deg,#3c2854,#4d2c47);color:#f3e1ff;border-color:#795689}
      .pt-acct-popover{display:flex;flex-direction:column;gap:6px;padding:4px}.pt-acct-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 4px}
      .pt-acct-pop-refresh{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--muted-foreground);cursor:pointer;transition:background 120ms ease,border-color 120ms ease,color 120ms ease}.pt-acct-pop-refresh:hover{background:var(--secondary);border-color:var(--border);color:var(--foreground)}.pt-acct-pop-refresh:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}.pt-acct-pop-refresh:disabled{opacity:.55;cursor:default}
      .pt-acct-pop-list{display:flex;flex-direction:column;gap:4px;max-height:316px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px}
      .pt-acct-pop-item{display:flex;flex-direction:column;gap:6px;flex-shrink:0;width:100%;padding:8px 10px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--foreground);text-align:left;cursor:pointer;font:inherit;transition:background 120ms ease,border-color 120ms ease}
      .pt-acct-pop-item:hover{background:var(--secondary)}.pt-acct-pop-item[data-active=true]{background:color-mix(in srgb,var(--primary) 8%,var(--secondary));border-color:color-mix(in srgb,var(--primary) 32%,var(--border))}.pt-acct-pop-item[data-disabled=true]{opacity:.62}.pt-acct-pop-item:disabled{cursor:not-allowed}.pt-acct-pop-item:disabled:hover{background:transparent}.pt-acct-pop-item:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-acct-mini-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}.pt-acct-mini-group{display:flex;flex-direction:column;gap:4px;min-width:0}
      .pt-acct-mini-head{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11px;min-width:0}.pt-acct-mini-name{display:inline-flex;align-items:center;gap:4px;min-width:0;color:var(--muted-foreground)}.pt-acct-mini-name>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-acct-mini-bar{display:block;width:100%;height:4px;border-radius:9999px;background:color-mix(in srgb,var(--muted-foreground) 20%,transparent);overflow:hidden}.pt-acct-mini-fill{display:block;height:100%;border-radius:inherit}
      .pt-acct-mini-foot{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:10px;line-height:1.25;color:var(--muted-foreground);font-variant-numeric:tabular-nums;opacity:.88}
      .pt-acct-mini-reset{display:inline-flex;align-items:center;gap:3px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pt-acct-mini-reset>svg{flex:none;opacity:.72}
      .pt-acct-gemini-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border-radius:8px;border:1px solid var(--border);background:color-mix(in oklab,var(--secondary) 22%,transparent);cursor:pointer;flex-shrink:0;transition:background-color 120ms ease,border-color 120ms ease}
      .pt-acct-gemini-btn svg,.pt-acct-gemini-btn img{display:block;flex:none;filter:grayscale(1);opacity:.55;transition:filter 140ms ease,opacity 140ms ease;user-select:none}
      .pt-acct-gemini-btn:hover{background:var(--secondary);border-color:color-mix(in srgb,var(--foreground) 16%,var(--border))}
      .pt-acct-gemini-btn:hover svg,.pt-acct-gemini-btn:hover img{filter:grayscale(.2);opacity:.92}
      .pt-acct-gemini-btn[aria-pressed=true]{background:color-mix(in srgb,var(--primary) 11%,var(--secondary));border-color:color-mix(in srgb,var(--primary) 36%,var(--border))}
      .pt-acct-gemini-btn[aria-pressed=true] svg,.pt-acct-gemini-btn[aria-pressed=true] img{filter:none;opacity:1}
      .pt-acct-gemini-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-acct-gemini-btn[data-compact=true]{width:24px;height:24px;border-radius:6px}
      .pt-acct-privacy-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border-radius:8px;border:1px solid var(--border);background:color-mix(in oklab,var(--secondary) 22%,transparent);color:var(--muted-foreground);cursor:pointer;flex-shrink:0;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}
      .pt-acct-privacy-btn:hover{background:var(--secondary);color:var(--foreground);border-color:color-mix(in srgb,var(--foreground) 16%,var(--border))}
      .pt-acct-privacy-btn[aria-pressed=true]{background:color-mix(in srgb,var(--primary) 11%,var(--secondary));color:var(--primary);border-color:color-mix(in srgb,var(--primary) 36%,var(--border))}
      .pt-acct-privacy-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-acct-privacy-btn[data-compact=true]{width:24px;height:24px;border-radius:6px}
      .pt-acct-dual-tag{display:inline-flex;align-items:center;height:22px;padding:0 7px;border-radius:6px;border:1px solid var(--border);background:color-mix(in oklab,var(--secondary) 38%,transparent);color:var(--muted-foreground);font-size:11px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;flex-shrink:0}
      .pt-acct-pop-foot{display:flex;flex-direction:column;gap:2px;padding-top:6px;border-top:1px solid var(--border)}
      .pt-acct-pop-action{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border-radius:6px;border:0;background:transparent;color:var(--foreground);font:inherit;font-size:12px;cursor:pointer;text-align:left}.pt-acct-pop-action:hover{background:var(--secondary)}
      .pt-acct-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-height:34px}
      .pt-acct-cards{display:flex;flex-direction:column;gap:12px}.pt-acct-card{transition:border-color 140ms ease,box-shadow 140ms ease}.pt-acct-card[data-active=true]{border-color:color-mix(in srgb,var(--primary) 45%,var(--border));box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 16%,transparent)}.pt-acct-card[data-disabled=true]{opacity:.72}.pt-acct-card[data-drag-over=true]{box-shadow:inset 0 2px 0 var(--primary)}
      .pt-acct-card-body{padding:14px 18px;display:flex;flex-direction:column;gap:12px}
      .pt-acct-card-head-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;flex-wrap:nowrap}
      .pt-acct-card-quotas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .pt-acct-card-quotas[data-cols="1"]{grid-template-columns:minmax(0,1fr)}
      .pt-acct-bucket-box{padding:10px 12px;border-radius:8px;background:color-mix(in srgb,var(--secondary) 55%,transparent);display:flex;flex-direction:column;gap:8px;min-width:0}
      .pt-acct-bucket-items{display:flex;flex-direction:column;gap:8px;min-width:0}
      .pt-acct-card-quotas[data-cols="1"] .pt-acct-bucket-items{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .pt-acct-edit-form{display:flex;align-items:center;gap:6px;flex:1;min-width:0;width:100%}
      .pt-acct-input{display:block;width:100%;height:36px;padding:0 12px;border-radius:8px;border:1px solid var(--border);background:var(--background);color:var(--foreground);font:inherit;font-size:13px;line-height:1.4;box-sizing:border-box;outline:none!important;transition:border-color 120ms ease,box-shadow 120ms ease}
      .pt-acct-input[data-inline=true]{flex:1;min-width:0;width:auto;height:30px;padding:0 10px}
      .pt-acct-input:focus,.pt-acct-input:focus-visible{outline:none!important;border-color:var(--primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 20%,transparent)}
      .pt-font-popup{width:360px!important;max-width:calc(100vw - 32px)!important;padding:10px!important}
      .pt-font-options{max-height:240px;overflow-y:auto;overflow-anchor:none;margin-top:6px;display:flex;flex-direction:column;gap:2px}
      .pt-font-option{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;width:100%;padding:7px 9px;border:0;border-radius:6px;background:transparent;color:var(--foreground);font:inherit;font-size:13px;font-weight:var(--agy-fw-normal,400);line-height:1.4;text-align:left;cursor:pointer}
      .pt-font-options .pt-font-option{height:34px;box-sizing:border-box;contain:layout style}
      .pt-font-option:hover,.pt-font-option:focus-visible{background:var(--secondary);outline:1px solid var(--primary);outline-offset:-1px}.pt-font-option[aria-selected=true]{background:var(--secondary)}
      .pt-acct-edit-btn{flex-shrink:0;white-space:nowrap}
      .pt-acct-table{table-layout:fixed;width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}.pt-acct-table th{font-size:12px;color:var(--muted-foreground);font-weight:var(--agy-fw-normal,400);padding:9px 8px;border-bottom:1px solid var(--border);text-align:left;white-space:nowrap}.pt-acct-table td{padding:9px 8px;border-bottom:1px solid var(--border);vertical-align:middle}.pt-acct-table tbody tr{height:68px;transition:background 120ms ease}.pt-acct-table tr:last-child td{border-bottom:0}.pt-acct-table tr[data-active=true]{background:color-mix(in srgb,var(--primary) 6%,transparent)}.pt-acct-table tr[data-disabled=true]{opacity:.68}.pt-acct-table tr[data-drag-over=true]{box-shadow:inset 0 2px 0 var(--primary)}
      .pt-acct-grip{display:inline-flex;align-items:center;justify-content:center;width:20px;height:28px;color:var(--muted-foreground);cursor:grab;opacity:.5;flex-shrink:0;border-radius:4px}.pt-acct-grip:hover{opacity:1;color:var(--foreground);background:var(--secondary)}
      .pt-acct-th-quota{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pt-acct-win-mini{display:inline-flex;align-items:center;border:1px solid var(--border);border-radius:6px;padding:1px;gap:1px;background:color-mix(in oklab,var(--secondary) 25%,transparent)}
      .pt-acct-win-mini button{height:20px;padding:0 6px;border:0;border-radius:4px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11px;cursor:pointer;line-height:1}.pt-acct-win-mini button[aria-pressed=true]{background:var(--secondary);color:var(--foreground);font-weight:var(--agy-fw-medium,500)}
      .pt-acct-cell-primary{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:nowrap}.pt-acct-cell-name{font-weight:var(--agy-fw-medium,500);font-size:13px;line-height:1.4;flex-shrink:0;max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pt-acct-cell-email{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-acct-cell-badges{display:flex;align-items:center;gap:5px;margin-top:4px;min-width:0;flex-wrap:nowrap;overflow:hidden}
      .pt-acct-quota-chips{display:flex;flex-direction:column;gap:4px;width:100%}
      .pt-acct-quota-chip{position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;height:22px;padding:0 8px;border-radius:6px;background:var(--secondary);overflow:hidden;font-size:11px;line-height:22px}
      .pt-acct-chip-fill{position:absolute;inset:0 auto 0 0;background:color-mix(in srgb,var(--primary) 16%,transparent);pointer-events:none;border-radius:inherit}
      .pt-acct-quota-chip[data-tone=warning] .pt-acct-chip-fill{background:color-mix(in srgb,var(--warning) 22%,transparent)}
      .pt-acct-quota-chip[data-tone=critical] .pt-acct-chip-fill{background:color-mix(in srgb,var(--error) 22%,transparent)}
      .pt-acct-chip-label,.pt-acct-chip-meta{position:relative;z-index:1;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}.pt-acct-chip-meta strong{font-weight:var(--agy-fw-medium,500)}
      .pt-acct-icon-seg{display:inline-flex;align-items:center;height:32px;border:1px solid var(--border);border-radius:8px;padding:2px;gap:2px;background:color-mix(in oklab,var(--secondary) 20%,transparent);flex-shrink:0}
      .pt-acct-icon-btn{width:28px;height:26px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);cursor:pointer}.pt-acct-icon-btn[aria-pressed=true]{background:var(--secondary);color:var(--foreground)}
      .pt-acct-autoswitch{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 10px;border:1px solid var(--border);border-radius:8px;background:var(--card);font-size:12px;white-space:nowrap}
      .pt-acct-modal-backdrop{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:16px;-webkit-app-region:no-drag;app-region:no-drag}
      .pt-acct-modal-card{width:100%;max-width:440px;padding:20px;border-radius:12px;border:1px solid var(--border);background:var(--background);color:var(--foreground);box-shadow:0 12px 32px rgba(0,0,0,.22);display:flex;flex-direction:column;gap:14px}
      .pt-acct-warn-box{padding:10px 12px;border-radius:8px;border:1px solid color-mix(in srgb,var(--warning) 45%,var(--border));background:color-mix(in srgb,var(--warning) 12%,transparent);font-size:12px;line-height:1.55;display:flex;align-items:flex-start;gap:8px}
      .pt-acct-risk-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:1.55;color:var(--muted-foreground)}
      .pt-proxy-banner{padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;background:color-mix(in srgb,var(--secondary) 36%,transparent)}
      .pt-proxy-banner[data-state=mismatch]{background:color-mix(in srgb,var(--warning) 10%,transparent)}
      .pt-proxy-dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--muted-foreground)}.pt-proxy-dot[data-state=active]{background:var(--success)}.pt-proxy-dot[data-state=mismatch]{background:var(--warning)}
      .pt-proxy-fields{padding:12px 12px 14px;display:flex;flex-direction:column;gap:12px;background:color-mix(in srgb,var(--secondary) 22%,transparent)}
      .pt-proxy-field{display:flex;flex-direction:column;gap:6px}
      .pt-proxy-field-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pt-proxy-field-label{font-size:13px;font-weight:var(--agy-fw-normal,400);color:var(--foreground);line-height:1.45}
      .pt-proxy-grid{display:grid;grid-template-columns:112px minmax(0,1fr) 96px;gap:8px;align-items:center}
      .pt-proxy-grid .pt-field{height:36px;width:100%;border-radius:8px;border:1px solid var(--border);background:var(--background);padding:0 10px}
      .pt-proxy-grid .pt-field:hover:not(:disabled){background:color-mix(in srgb,var(--secondary) 45%,var(--background));border-color:color-mix(in srgb,var(--foreground) 18%,var(--border))}
      .pt-webdav-diff{overflow-wrap:anywhere}
      .pt-proxy-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:2px}
      .pt-proxy-feedback-row{padding:10px 12px 12px;background:color-mix(in srgb,var(--secondary) 22%,transparent)}
      .pt-proxy-feedback{font-size:12px;line-height:1.5;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 45%,transparent);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pt-proxy-feedback[data-tone=ok]{border-color:color-mix(in srgb,var(--success) 40%,var(--border));background:color-mix(in srgb,var(--success) 10%,transparent);color:var(--pt-success-text)}
      .pt-proxy-feedback[data-tone=error]{border-color:color-mix(in srgb,var(--error) 40%,var(--border));background:color-mix(in srgb,var(--error) 10%,transparent);color:var(--pt-error-text)}
      .pt-proxy-feedback[data-tone=warning]{border-color:color-mix(in srgb,var(--warning) 45%,var(--border));background:color-mix(in srgb,var(--warning) 10%,transparent);color:var(--foreground)}
      .pt-proxy-detect-btn{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
      .pt-proxy-cands{display:flex;flex-direction:column;gap:6px}
      .pt-proxy-cand-list{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pt-proxy-cand{height:28px;padding:0 10px;border-radius:9999px;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);background:var(--card);color:var(--foreground);font:inherit;font-size:12px;line-height:1;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;box-sizing:border-box;transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease,box-shadow 120ms ease}
      .pt-proxy-cand:hover{background:var(--secondary);border-color:var(--border)}
      .pt-proxy-cand[aria-pressed=true]{border-color:color-mix(in srgb,var(--primary) 68%,var(--border));background:color-mix(in srgb,var(--primary) 12%,var(--card));box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 16%,transparent)}
      .pt-proxy-cand:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-proxy-cand-url{font-weight:var(--agy-fw-medium,500)}
      .pt-proxy-cand-tag{font-size:11px;line-height:16px;padding:0 5px;border-radius:4px;background:var(--secondary);color:var(--muted-foreground)}
      .pt-proxy-cand-tag[data-tone=ok]{background:color-mix(in srgb,var(--success) 14%,transparent);color:var(--pt-success-text)}
      .pt-proxy-cand-tag[data-tone=warning]{background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning)}
      .pt-bubble-panel{padding:12px 12px 14px;display:flex;flex-direction:column;gap:12px;background:color-mix(in srgb,var(--secondary) 22%,transparent)}
      .pt-css-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pt-css-theme{display:inline-flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
      .pt-css-theme .pt-field{min-height:28px;height:28px;padding:0 8px;font-size:12px;gap:4px;max-width:200px}
      .pt-css-theme .pt-field > span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-css-label{font-size:12px;color:var(--muted-foreground);white-space:nowrap}
      .pt-css-create-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pt-css-create-input{flex:1 1 180px;min-width:140px;height:28px;padding:0 9px;border-radius:7px;border:1px solid var(--border);background:var(--card);color:var(--foreground);font:inherit;font-size:12px;box-sizing:border-box;outline:none}
      .pt-css-create-input:focus{border-color:var(--primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 24%,transparent)}
      .pt-css-editor{width:100%;min-height:132px;max-height:360px;resize:vertical;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--foreground);font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12px;line-height:1.5;tab-size:2;box-sizing:border-box;outline:none}
      .pt-css-editor:focus{border-color:var(--primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 24%,transparent)}
      .pt-css-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pt-css-meta{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
      .pt-css-btns{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pt-css-btns .pt-field{min-height:28px;height:28px;padding:0 8px;font-size:12px;gap:4px}
      .pt-css-hint{font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.5;color:var(--muted-foreground)}
      .pt-bubble-head{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap}
      .pt-bubble-meta{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 220px}
      .pt-bubble-title{font-size:13px;font-weight:var(--agy-fw-normal,400);color:var(--foreground);line-height:1.45}
      .pt-bubble-panel .pt-muted,.pt-bubble-meta .pt-muted,.pt-proxy-fields .pt-muted{font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.5;color:var(--muted-foreground)}
      .pt-bubble-controls{display:inline-flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-inline-start:auto}
      .pt-bubble-divider{width:1px;height:16px;background:var(--border);flex:none}
      .pt-bubble-pill{position:relative;height:26px;padding:0 9px;border-radius:9999px;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);background:var(--card);color:var(--secondary-foreground);font:inherit;font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1;display:inline-flex;align-items:center;gap:5.5px;cursor:pointer;white-space:nowrap;box-sizing:border-box;transition:border-color 120ms ease,background-color 120ms ease,color 120ms ease,box-shadow 120ms ease}
      .pt-bubble-pill:hover{background:var(--secondary);border-color:var(--border);color:var(--foreground)}
      .pt-bubble-pill[aria-pressed=true]{border-color:color-mix(in srgb,var(--primary) 68%,var(--border));background:color-mix(in srgb,var(--primary) 12%,var(--card));color:var(--foreground);box-shadow:0 0 0 1px color-mix(in srgb,var(--primary) 16%,transparent)}
      .pt-bubble-pill:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-bubble-pill input[type=color]{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
      .pt-bubble-dot{width:10px;height:10px;border-radius:9999px;flex:none;background:var(--pt-dot,var(--primary));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground) 18%,transparent)}
      .pt-beam-dot{width:12px;height:12px;border-radius:9999px;flex:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground) 16%,transparent)}
      @keyframes pt-beam-stage-sweep{0%{transform:translate3d(-56%,0,0);opacity:0}10%{opacity:1}90%{opacity:1}100%{transform:translate3d(104%,0,0);opacity:0}}
      @keyframes pt-beam-hue{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}
      @keyframes pt-beam-p1{0%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}24%{transform:translate3d(-8%,-46%,0) scale(1.2,1.1);opacity:.94}52%{transform:translate3d(26%,-40%,0) scale(.96,.94);opacity:.44}74%{transform:translate3d(12%,42%,0) scale(.76,.85);opacity:.06}100%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}}
      @keyframes pt-beam-p2{0%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}28%{transform:translate3d(12%,46%,0) scale(1.22,1.12);opacity:.96}58%{transform:translate3d(-28%,42%,0) scale(1.02,.96);opacity:.48}80%{transform:translate3d(-12%,-42%,0) scale(.75,.85);opacity:.06}100%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}}
      @keyframes pt-beam-p3{0%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}22%{transform:translate3d(32%,-44%,0) scale(1.16,1.08);opacity:.92}46%{transform:translate3d(42%,32%,0) scale(.88,.94);opacity:.22}68%{transform:translate3d(-34%,44%,0) scale(1.18,1.1);opacity:.88}88%{transform:translate3d(-44%,-22%,0) scale(.8,.86);opacity:.12}100%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}}
      .pt-beam-stage{display:flex;align-items:center;justify-content:center;padding:16px 18px;border-radius:10px;border:1px solid color-mix(in srgb,var(--border) 85%,transparent);background:color-mix(in srgb,var(--background) 78%,var(--card))}
      .pt-beam-sample{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;max-width:340px;padding:7px 12px;border-radius:9px;background:var(--card);border:1px solid color-mix(in srgb,var(--border) 72%,transparent);font-size:12.5px;line-height:1.35;color:var(--foreground);overflow:hidden;box-sizing:border-box}
      .pt-beam-sample-layer{position:absolute;inset:0;border-radius:inherit;pointer-events:none;overflow:hidden;z-index:2}
      .pt-beam-sample-glow{position:absolute;inset:0;border-radius:inherit;pointer-events:none;overflow:hidden}
      .pt-beam-sample-fade{position:absolute;inset:0;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%)}
      .pt-beam-sample-border{position:absolute;inset:0;border-radius:inherit;padding:1.25px;pointer-events:none;overflow:hidden;background:transparent;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
      .pt-beam-sample-slide{position:absolute;inset:0;pointer-events:none;transform:translate3d(22%,0,0);opacity:.88;will-change:transform,opacity;animation:pt-beam-stage-sweep calc(2.8s / var(--agy-sb-beam-speed,1)) linear infinite}
      .pt-beam-sample-plume,.pt-beam-sample-edge{position:absolute;left:0;background:linear-gradient(90deg,transparent 0%,var(--pt-bs-0) 12%,var(--pt-bs-1) 28%,var(--pt-bs-2) 44%,var(--pt-bs-3) 60%,var(--pt-bs-4) 76%,var(--pt-bs-5) 88%,transparent 100%)}
      .pt-beam-sample-plume{bottom:-9px;width:54%;height:19px;filter:blur(9px);opacity:.32}
      .pt-beam-sample-edge{bottom:-1.5px;width:58%;height:4px;filter:blur(.4px);opacity:.94}
      .dark .pt-beam-sample-plume{opacity:.5}
      .dark .pt-beam-sample-edge{opacity:.98}
      .pt-beam-p1,.pt-beam-p2,.pt-beam-p3{display:none}
      .pt-beam-sample[data-style="pulse-inner"],.pt-beam-sample[data-style="pulse-outside"]{border-color:color-mix(in srgb,var(--border) 48%,transparent)}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-layer{inset:-1px}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-border,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-border{padding:1px}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-slide,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-slide{transform:none;opacity:1;animation:none;will-change:filter}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-border .pt-beam-sample-fade,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-border .pt-beam-sample-fade{-webkit-mask-image:none;mask-image:none}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-edge,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-edge{inset:0;width:auto;height:auto;background:none;filter:saturate(1.4) brightness(.9);opacity:.96}
      .dark .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-edge,.dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-edge{filter:saturate(1.25) brightness(1.12);opacity:.98}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p1,.pt-beam-sample[data-style="pulse-inner"] .pt-beam-p2,.pt-beam-sample[data-style="pulse-inner"] .pt-beam-p3,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p1,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p2,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p3{display:block;position:absolute;inset:0;pointer-events:none;background:var(--pt-spot-bg);will-change:transform,opacity}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p1,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p1{--pt-spot-bg:radial-gradient(ellipse 32% 64% at 50% 50%,var(--pt-bs-0) 0%,color-mix(in srgb,var(--pt-bs-1) 46%,transparent) 42%,transparent 74%);transform:translate3d(-24%,-44%,0) scale(1.06,1.04);opacity:.82}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p2,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p2{--pt-spot-bg:radial-gradient(ellipse 34% 64% at 50% 50%,var(--pt-bs-2) 0%,color-mix(in srgb,var(--pt-bs-3) 46%,transparent) 42%,transparent 74%);transform:translate3d(26%,44%,0) scale(1.08,1.04);opacity:.78}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p3,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p3{--pt-spot-bg:radial-gradient(ellipse 30% 66% at 50% 50%,var(--pt-bs-4) 0%,color-mix(in srgb,var(--pt-bs-5) 46%,transparent) 42%,transparent 74%);transform:translate3d(38%,-36%,0) scale(.9,.92);opacity:.24}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-glow .pt-beam-sample-fade{-webkit-mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);-webkit-mask-composite:source-over;mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);mask-composite:add}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-plume{inset:0;width:auto;height:auto;background:none;filter:blur(7px) saturate(1.3);opacity:.3}
      .dark .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-plume{filter:blur(7px) saturate(1.2);opacity:.38}
      .pt-beam-sample[data-style="pulse-outside"]{overflow:visible}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-layer{inset:-1px;overflow:visible;z-index:auto}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-border{z-index:2}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-glow{inset:-6px -6px;padding:6px;border-radius:15px;overflow:visible;z-index:-1;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-glow .pt-beam-sample-fade{-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 5px,#000 calc(100% - 5px),transparent 100%),linear-gradient(to right,transparent 0%,#000 5px,#000 calc(100% - 5px),transparent 100%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to bottom,transparent 0%,#000 5px,#000 calc(100% - 5px),transparent 100%),linear-gradient(to right,transparent 0%,#000 5px,#000 calc(100% - 5px),transparent 100%);mask-composite:intersect}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume{inset:6px;width:auto;height:auto;background:none;overflow:visible;filter:none;opacity:.48}
      .dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume{opacity:.56}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3{background:none;overflow:visible}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::before,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::before,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::before,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::after,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::after,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::after{content:'';position:absolute;pointer-events:none;background:var(--pt-spot-bg)}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::before,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::before,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::before{inset:-1px;filter:blur(4px) saturate(1.32) brightness(.94);opacity:.86}
      .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::after,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::after,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::after{inset:-2px;filter:blur(7px) saturate(1.32) brightness(.94);opacity:.56}
      .dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::before,.dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::before,.dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::before{filter:blur(4px) saturate(1.2)}
      .dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p1::after,.dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p2::after,.dark .pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-plume .pt-beam-p3::after{filter:blur(7px) saturate(1.2)}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-sample-slide,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-sample-slide{animation:pt-beam-hue calc(10s / var(--agy-sb-beam-speed,1)) linear infinite}
      .pt-beam-sample[data-style="pulse-inner"][data-palette="accent"] .pt-beam-sample-slide,.pt-beam-sample[data-style="pulse-outside"][data-palette="accent"] .pt-beam-sample-slide,.pt-beam-sample[data-style="pulse-inner"][data-palette="quota"] .pt-beam-sample-slide,.pt-beam-sample[data-style="pulse-outside"][data-palette="quota"] .pt-beam-sample-slide{animation:none;filter:none}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p1,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p1{animation:pt-beam-p1 calc(4.1s / var(--agy-sb-beam-speed,1)) ease-in-out infinite}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p2,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p2{animation:pt-beam-p2 calc(5.7s / var(--agy-sb-beam-speed,1)) ease-in-out calc(-1.9s / var(--agy-sb-beam-speed,1)) infinite}
      .pt-beam-sample[data-style="pulse-inner"] .pt-beam-p3,.pt-beam-sample[data-style="pulse-outside"] .pt-beam-p3{animation:pt-beam-p3 calc(7.3s / var(--agy-sb-beam-speed,1)) ease-in-out calc(-3.8s / var(--agy-sb-beam-speed,1)) infinite}
      .pt-beam-sample-label{position:relative;z-index:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-beam-sample-tag{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:9999px;font-size:10.5px;line-height:1;font-weight:var(--agy-fw-medium,500);background:color-mix(in srgb,var(--primary) 13%,transparent);color:var(--primary)}
      .pt-beam-subrow{padding-top:10px;border-top:1px solid color-mix(in srgb,var(--border) 68%,transparent)}
      .pt-beam-preview-row{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--border) 68%,transparent)}
      .pt-settings-foot{display:flex;flex-direction:column;align-items:flex-end;gap:6px;margin-top:-4px}
      .pt-settings-nav{display:flex;align-items:center;justify-content:space-between;gap:8px 10px;flex-wrap:wrap;flex:none}
      .pt-page .pt-settings>:is(.pt-settings-nav,[role=alert]){
        box-sizing:border-box;width:100%;max-width:calc(var(--pt-page-width) + 2 * var(--pt-content-gutter));
        margin-inline:auto;padding-inline:var(--pt-content-gutter)
      }
      .pt-settings-tabs{flex:0 1 auto;max-width:100%}
      .pt-settings-search{min-width:150px;max-width:220px;flex:0 1 200px;padding-right:8px}
      .pt-settings-search-clear{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex:none;line-height:1;font-size:14px}
      .pt-settings-search-clear:hover{background:color-mix(in srgb,var(--foreground) 10%,transparent);color:var(--foreground)}
      .pt-settings-search-clear:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-sub-toggle-row{align-items:center}
      .pt-enhance-field{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--border) 68%,transparent)}
      .pt-enhance-meta{width:100%;max-width:none;min-width:0;flex:none}
      .pt-enhance-textarea{display:block;width:100%;min-height:76px;max-height:180px;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--background);color:var(--foreground);font:inherit;font-size:12.5px;line-height:1.45;resize:vertical;box-sizing:border-box;outline:none!important;transition:border-color 120ms ease,box-shadow 120ms ease}
      .pt-enhance-textarea:focus,.pt-enhance-textarea:focus-visible{border-color:var(--primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 20%,transparent)}
      .pt-enhance-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pt-enhance-count{font-size:11.5px;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-enhance-hotkey-wrap{display:flex;flex-direction:column;gap:6px}
      .pt-enhance-hotkey-controls{gap:6px}
      .pt-enhance-hotkey-btn{height:28px;min-width:124px;padding:0 10px;border-radius:7px;border:1px solid var(--border);background:var(--background);color:var(--foreground);font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12px;font-weight:var(--agy-fw-medium,500);line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;white-space:nowrap;box-sizing:border-box;outline:none;transition:border-color 120ms ease,background-color 120ms ease,box-shadow 120ms ease,color 120ms ease}
      .pt-enhance-hotkey-btn:hover{border-color:color-mix(in srgb,var(--primary) 55%,var(--border));background:var(--card)}
      .pt-enhance-hotkey-btn:focus-visible{border-color:var(--primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 20%,transparent)}
      .pt-enhance-hotkey-btn[data-recording=true]{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 12%,var(--card));color:var(--primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 20%,transparent);font-family:inherit}
      .pt-enhance-hotkey-btn[data-disabled=true]{color:var(--muted-foreground);font-family:inherit}
      .pt-enhance-hotkey-error{font-size:12px;line-height:1.45;color:var(--pt-error-text)}
      .pt-settings,.pt-settings-panel{flex:1;min-width:0;min-height:0}
      .pt-settings-panel{overflow:auto;scrollbar-gutter:stable;scroll-padding-top:12px;background:var(--background)}
      .pt-settings-panel>*{box-sizing:border-box;flex:none;width:100%}
      .pt-page .pt-settings-panel{padding:0 var(--pt-content-gutter) var(--pt-content-bottom)}
      .pt-page .pt-settings-panel>*{max-width:var(--pt-page-width);margin-inline:auto}
      .pt-title-with-beta{display:inline-flex;align-items:center;gap:5px}
      .pt-inline-beta{font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.4;color:var(--muted-foreground)}
      .pt-beta-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .pt-beta-row .pt-acct-input{flex:1 1 200px;min-width:0}
      .pt-provider-empty{padding:20px 16px;text-align:center;color:var(--muted-foreground);font-size:13px;font-weight:var(--agy-fw-normal,400);line-height:1.55}
      .pt-provider-list{display:flex;flex-direction:column}
      .pt-provider-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid var(--border);min-width:0}
      .pt-provider-row:last-child{border-bottom:0}
      .pt-provider-info{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
      .pt-provider-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
      .pt-provider-name{font-size:14px;font-weight:var(--agy-fw-medium,500);line-height:1.4;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
      .pt-provider-proto-tag{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:5px;font-size:10.5px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;background:color-mix(in srgb,var(--secondary) 82%,transparent);color:var(--secondary-foreground);border:1px solid color-mix(in srgb,var(--border) 85%,transparent)}
      .pt-provider-sub{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;line-height:1.45;color:var(--muted-foreground);min-width:0}
      .pt-provider-host{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
      .pt-provider-count-badge{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:9999px;font-size:11px;line-height:1;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;background:color-mix(in srgb,var(--primary) 11%,transparent);color:var(--primary);white-space:nowrap}
      .pt-provider-actions{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pt-provider-modal{max-width:520px;max-height:calc(100vh - 32px);overflow-y:auto}
      .pt-provider-modal-title{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:var(--agy-fw-semibold,600);line-height:1.35;color:var(--foreground)}
      .pt-provider-form{display:flex;flex-direction:column;gap:12px}
      .pt-provider-proto-bar{display:flex;width:100%}
      .pt-provider-proto-bar .pt-price-mode-btn{flex:1;height:28px;padding:0 6px;font-size:12px;font-weight:var(--agy-fw-normal,400);text-align:center}
      .pt-key-input-wrap{position:relative;display:flex;align-items:center;width:100%}
      .pt-key-input-wrap .pt-acct-input{padding-right:36px}
      .pt-key-eye-btn{position:absolute;right:5px;top:50%;transform:translateY(-50%);width:26px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
      .pt-key-eye-btn:hover{background:var(--secondary);color:var(--foreground)}
      .pt-key-eye-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-fetched-panel{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:10px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 32%,var(--card))}
      .pt-fetched-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pt-fetched-bar .pt-acct-input{flex:1 1 150px;height:30px;padding:0 10px;font-size:12px}
      .pt-fetched-list{max-height:164px;overflow-y:auto;display:flex;flex-direction:column;gap:2px}
      .pt-provider-modal-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px}
      .pt-provider-modal-foot-right{display:inline-flex;align-items:center;gap:8px;margin-left:auto}
      [data-agy-powertools-root="overview-external-workers"]:empty{display:none}
      .pt-ext-ov-list{padding:2px 4px 4px;display:flex;flex-direction:column;gap:1px}
      .pt-ext-ov-row{display:flex;align-items:center;gap:7px;width:100%;height:32px;min-height:32px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--foreground);font:inherit;text-align:left;cursor:pointer;transition:background-color 120ms ease;min-width:0;box-sizing:border-box}
      .pt-ext-ov-row:hover{background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .pt-ext-ov-row[data-active=true]{background:var(--secondary)}
      .pt-ext-ov-row:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-ext-ov-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;line-height:1.3;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-ext-ov-right{display:inline-flex;align-items:center;gap:6px;flex:none;margin-left:auto}
      .pt-ext-ov-tok{font-size:11px;line-height:1;color:var(--muted-foreground);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pt-ext-ctx-ring{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;line-height:1;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;white-space:nowrap;flex:none}
      .pt-ext-ctx-svg{display:block;flex:none}
      .pt-ext-model-pill{display:inline-flex;align-items:center;max-width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;height:20px;padding:0 6px;border-radius:5px;font-size:11px;line-height:1;font-weight:var(--agy-fw-medium,500);background:color-mix(in srgb,var(--secondary) 88%,transparent);color:var(--secondary-foreground);border:1px solid color-mix(in srgb,var(--border) 82%,transparent)}
      .pt-ext-picker-head-actions{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pt-ext-picker-section{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 3px;margin-top:4px;font-size:11px;line-height:1.3;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .pt-ext-picker-section:first-child{margin-top:0}
      .pt-ext-picker-section-meta{font-size:10.5px;font-weight:var(--agy-fw-normal,400);opacity:.85;white-space:nowrap}
      .pt-ext-picker-claude-note{margin:6px 4px 2px;padding:7px 9px;border-radius:7px;border:1px solid color-mix(in srgb,var(--border) 78%,transparent);background:color-mix(in srgb,var(--secondary) 46%,transparent);font-size:11.5px;line-height:1.45;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground)}
      .pt-ext-picker-claude-empty{padding:8px 8px 4px;display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:1.45;color:var(--muted-foreground)}
      .pt-ext-picker-claude-empty-title{font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-sec-reset,.pt-sec-reset-slot{display:flex;align-items:center;justify-content:center;width:22px;height:22px;margin:0;padding:0;border:0;box-sizing:border-box;flex:none;line-height:1}
      .pt-sec-reset{border-radius:9999px;background:transparent;color:var(--muted-foreground);cursor:pointer;opacity:.68;transition:opacity 120ms ease,background-color 120ms ease,color 120ms ease}
      .pt-sec-reset-slot{visibility:hidden;pointer-events:none}
      .pt-sec-reset:hover,.pt-sec-reset:focus-visible{opacity:1;color:var(--foreground);background:color-mix(in srgb,var(--foreground) 8%,transparent);outline:none}
      .pt-sec-reset:focus-visible{box-shadow:0 0 0 1.5px var(--primary)}
      .pt-mods-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
      .pt-mods-head-copy{display:flex;flex-direction:column;gap:2px;min-width:0}
      .pt-mods-head-actions{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pt-mods-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 24px}
      .pt-mod-row{display:flex;align-items:center;gap:12px;padding:10px 8px;margin:0 -8px;border-radius:10px;min-width:0;transition:background-color 120ms ease}
      .pt-mod-row:hover{background:color-mix(in srgb,var(--secondary) 58%,transparent)}
      .pt-mod-icon{width:36px;height:36px;flex:none;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--secondary) 88%,transparent);color:var(--foreground);border:1px solid color-mix(in srgb,var(--border) 72%,transparent)}
      .pt-mod-icon[data-kind=models]{background:color-mix(in srgb,var(--primary) 12%,var(--card));color:var(--primary);border-color:color-mix(in srgb,var(--primary) 24%,var(--border))}
      .pt-mod-icon[data-kind=compute]{background:color-mix(in srgb,var(--warning,#d97706) 13%,var(--card));color:var(--warning,#d97706);border-color:color-mix(in srgb,var(--warning,#d97706) 24%,var(--border))}
      .pt-mod-icon[data-kind=theme]{background:color-mix(in srgb,var(--warning,#d97706) 13%,var(--card));color:var(--warning,#d97706);border-color:color-mix(in srgb,var(--warning,#d97706) 24%,var(--border))}
      .pt-mod-icon[data-kind=terminal]{background:color-mix(in srgb,var(--success) 13%,var(--card));color:var(--pt-success-text);border-color:color-mix(in srgb,var(--success) 24%,var(--border))}
      .pt-mod-body{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
      .pt-mod-title-row{display:flex;align-items:center;gap:6px;min-width:0}
      .pt-mod-name{font-size:13.5px;font-weight:var(--agy-fw-semibold,600);line-height:1.3;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-mod-inst{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:1;color:var(--muted-foreground);white-space:nowrap;flex:none}
      .pt-mod-inst-dot{width:6px;height:6px;border-radius:9999px;background:var(--success);flex:none}
      .pt-mod-inst[data-tone=local] .pt-mod-inst-dot{background:var(--primary)}
      .pt-mod-adapter-tag{display:inline-flex;align-items:center;font-size:10px;line-height:1;padding:2px 6px;border-radius:9999px;border:1px solid var(--border);color:var(--muted-foreground);background:color-mix(in srgb,var(--secondary) 55%,transparent);white-space:nowrap;flex:none}
      .pt-mod-adapter-tag[data-trusted=true]{border-color:color-mix(in srgb,var(--primary) 42%,var(--border));color:var(--primary);background:color-mix(in srgb,var(--primary) 10%,transparent)}
      .pt-mod-pop-trust{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:10px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 45%,transparent)}
      .pt-mod-pop-trust-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pt-mod-pop-trust-copy{display:flex;flex-direction:column;gap:2px;min-width:0}
      .pt-mod-pop-trust-title{font-size:12px;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-mod-pop-trust-id{font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-mod-pop-trust-note{font-size:11px;line-height:1.4;color:var(--muted-foreground)}
      .pt-mod-summary{font-size:12px;line-height:1.35;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-mod-act-anchor{position:relative;display:inline-flex;align-items:center;flex:none}
      .pt-mod-act-btn{width:28px;height:28px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--muted-foreground);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:background-color 120ms ease,color 120ms ease}
      .pt-mod-act-btn:hover,.pt-mod-act-btn:focus-visible,.pt-mod-act-btn[aria-expanded=true]{background:color-mix(in srgb,var(--foreground) 8%,transparent);color:var(--foreground);outline:none}
      .pt-mod-act-btn:focus-visible{box-shadow:0 0 0 1.5px var(--primary)}
      .pt-mod-pop{width:280px!important;max-width:calc(100vw - 24px)!important;padding:12px!important;display:flex;flex-direction:column;gap:10px;font-size:12px;line-height:1.45;color:var(--foreground)}
      .pt-mod-pop-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
      .pt-mod-pop-title{display:inline-flex;align-items:baseline;gap:6px;min-width:0}
      .pt-mod-author{font-size:11.5px;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground);white-space:nowrap}
      .pt-mod-pop-status{font-size:11px;color:var(--muted-foreground);white-space:nowrap;flex:none}
      .pt-mod-pop-status[data-tone=installed]{color:var(--pt-success-text)}
      .pt-mod-pop-status[data-tone=local]{color:var(--primary)}
      .pt-mod-pop-summary{font-size:12px;line-height:1.5;color:var(--foreground)}
      .pt-mod-pop-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pt-mod-pop-note{font-size:11px;line-height:1.4;color:var(--muted-foreground)}
      .pt-mod-link{display:inline-flex;align-items:center;gap:4px;text-decoration:none}
      .pt-ext-model-trigger{max-width:280px;gap:6px}
      .pt-ext-model-trigger-main{display:inline-flex;align-items:center;gap:6px;min-width:0;flex:1;overflow:hidden}
      .pt-ext-model-trigger-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .pt-ext-trigger-effort-pill{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:5px;font-size:10.5px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;flex:none;background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary);border:1px solid color-mix(in srgb,var(--primary) 26%,transparent)}
      .pt-ext-trigger-tier-pill{gap:3px;background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--foreground);border-color:color-mix(in srgb,var(--foreground) 13%,transparent)}
      .pt-ext-picker-pop{width:496px!important;max-width:calc(100vw - 24px)!important;padding:0!important;overflow:hidden!important}
      .pt-model-picker-control{min-width:0}
      .pt-model-picker-warning{color:var(--warning,#d97706);font-size:11.5px;margin-top:2px}
      .pt-ext-picker-pop.pt-model-picker-compact{width:348px!important}
      .pt-model-picker-compact .pt-ext-picker-shell{grid-template-columns:44px minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:348px}
      .pt-ext-picker-shell{display:grid;grid-template-columns:44px minmax(0,1fr) 196px;height:348px;max-height:min(368px,calc(100vh - 96px));min-width:0;box-sizing:border-box;color:var(--foreground)}
      .pt-ext-picker-rail{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px;border-right:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 32%,transparent);overflow-y:auto;scrollbar-width:none;box-sizing:border-box}
      .pt-ext-picker-rail::-webkit-scrollbar{display:none}
      .pt-ext-rail-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11px;font-weight:var(--agy-fw-semibold,600);cursor:pointer;flex:none;transition:background-color 120ms ease,color 120ms ease;box-sizing:border-box}
      .pt-ext-rail-btn:hover{background:color-mix(in srgb,var(--foreground) 7%,transparent);color:var(--foreground)}
      .pt-ext-rail-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-ext-rail-btn[aria-selected=true]{background:var(--secondary);color:var(--foreground)}
      .pt-ext-rail-btn[aria-selected=true]::after{content:'';position:absolute;right:-5px;top:6px;bottom:6px;width:2.5px;border-radius:2px;background:var(--primary)}
      .pt-ext-rail-mono{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:5px;font-size:10.5px;line-height:1;letter-spacing:-.02em;font-weight:var(--agy-fw-semibold,600);background:color-mix(in srgb,var(--foreground) 7%,transparent);color:inherit}
      .pt-ext-rail-btn[aria-selected=true] .pt-ext-rail-mono{background:color-mix(in srgb,var(--primary) 16%,transparent);color:var(--primary)}
      .pt-ext-picker-models{display:flex;flex-direction:column;min-width:0;min-height:0;padding:8px;box-sizing:border-box}
      .pt-ext-picker-toolbar{display:flex;align-items:center;gap:4px;flex:none}
      .pt-ext-picker-search{height:30px!important;padding:0 9px!important;font-size:12.5px!important;flex:1;min-width:0}
      .pt-ext-picker-list{flex:1;min-height:0;overflow-y:auto;margin-top:6px;display:flex;flex-direction:column;gap:2px}
      .pt-ext-picker-list .pt-font-option{padding:6px 8px;font-size:12.5px}
      .pt-ext-picker-effort{display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--border);padding:8px;background:color-mix(in srgb,var(--secondary) 16%,transparent);box-sizing:border-box}
      .pt-ext-picker-effort-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;padding:3px 6px 8px;flex:none;min-width:0}
      .pt-ext-picker-effort-title{font-size:11.5px;line-height:1.3;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground);white-space:nowrap;flex:none}
      .pt-ext-picker-effort-model{font-size:11px;line-height:1.3;color:var(--muted-foreground);opacity:.82;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;text-align:right}
      .pt-ext-picker-effort-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:2px}
      .pt-ext-effort-opt{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;min-height:30px;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--foreground);font:inherit;font-size:12.5px;text-align:left;cursor:pointer;transition:background-color 120ms ease;box-sizing:border-box}
      .pt-ext-effort-opt:hover,.pt-ext-effort-opt:focus-visible{background:var(--secondary);outline:none}
      .pt-ext-effort-opt:focus-visible{box-shadow:inset 0 0 0 1.5px var(--primary)}
      .pt-ext-effort-opt[aria-selected=true]{background:var(--secondary);font-weight:var(--agy-fw-medium,500)}
      .pt-ext-effort-opt-main{display:inline-flex;align-items:center;gap:5px;min-width:0;flex:1;overflow:hidden}
      .pt-ext-effort-opt-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-ext-effort-opt-hint{font-size:10.5px;color:var(--muted-foreground);font-weight:var(--agy-fw-normal,400);white-space:nowrap;flex:none}
      .pt-ext-effort-check{color:var(--primary);flex:none;display:inline-flex;align-items:center}
      .pt-ext-picker-effort-empty{padding:10px 6px;font-size:12px;line-height:1.5;color:var(--muted-foreground)}
      .pt-ext-picker-speed{flex:none;margin-top:6px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px}
      .pt-ext-picker-speed-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;padding:0 6px;min-width:0}
      .pt-ext-picker-speed-seg{display:flex;align-items:center;gap:2px;padding:2px;border-radius:8px;background:color-mix(in srgb,var(--foreground) 5%,var(--secondary));border:1px solid color-mix(in srgb,var(--border) 75%,transparent);box-sizing:border-box;width:100%}
      .pt-ext-picker-speed-seg[data-wrap=true]{flex-wrap:wrap}
      .pt-ext-speed-pill{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:3px;min-width:0;height:26px;padding:0 6px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11.5px;line-height:1;white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,box-shadow 120ms ease,border-color 120ms ease;box-sizing:border-box}
      .pt-ext-picker-speed-seg[data-dense=true] .pt-ext-speed-pill{padding:0 4px;font-size:11px;gap:2.5px}
      .pt-ext-speed-pill:hover,.pt-ext-speed-pill:focus-visible{color:var(--foreground);outline:none}
      .pt-ext-speed-pill:focus-visible{box-shadow:inset 0 0 0 1.5px var(--primary)}
      .pt-ext-speed-pill[aria-selected=true]{background:var(--card);color:var(--foreground);border-color:color-mix(in srgb,var(--border) 85%,transparent);font-weight:var(--agy-fw-medium,500);box-shadow:0 1px 2px rgba(0,0,0,.07)}
      .pt-ext-speed-bolt{display:inline-flex;align-items:center;flex:none;color:currentColor;opacity:.75;transition:color 120ms ease,opacity 120ms ease}
      .pt-ext-speed-pill[aria-selected=true] .pt-ext-speed-bolt[data-tier-kind=fast],.pt-ext-trigger-tier-pill .pt-ext-speed-bolt[data-tier-kind=fast]{color:var(--warning,#d97706);opacity:1}
      .pt-ext-speed-pill[aria-selected=true] .pt-ext-speed-bolt[data-tier-kind=ultrafast],.pt-ext-trigger-tier-pill .pt-ext-speed-bolt[data-tier-kind=ultrafast]{color:var(--primary);opacity:1}
      @media(max-width:500px){
        .pt-ext-picker-shell{grid-template-columns:42px minmax(0,1fr);grid-template-rows:minmax(180px,1fr) auto;height:auto;max-height:min(440px,calc(100vh - 80px))}
        .pt-ext-picker-effort{grid-column:1/-1;border-left:0;border-top:1px solid var(--border);padding:8px 10px}
        .pt-ext-picker-effort-list{flex-direction:row;flex-wrap:wrap;gap:4px}
        .pt-ext-effort-opt{width:auto;min-height:26px;padding:4px 8px;font-size:12px}
        .pt-dist-card{grid-template-columns:1fr;justify-items:center}
        .pt-dist-card-legend{width:100%}
      }
      .pt-ext-ov-more{display:inline-flex;align-items:center;justify-content:flex-start;width:100%;height:28px;padding:0 8px;margin-top:2px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:12px;font-weight:var(--agy-fw-normal,400);cursor:pointer;text-align:left;transition:color 120ms ease,background-color 120ms ease}
      .pt-ext-ov-more:hover{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 4%,transparent)}
      .pt-ext-ov-more:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-ext-aux-shell{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--background);color:var(--foreground);box-sizing:border-box}
      .pt-ext-aux-sash{position:absolute;top:0;left:-3px;bottom:0;width:6px;z-index:30;cursor:col-resize;background:transparent;transition:background-color 140ms ease;touch-action:none}
      .pt-ext-aux-sash:hover,.pt-ext-aux-sash[data-dragging=true],.pt-ext-aux-sash:focus-visible{background:color-mix(in srgb,var(--primary) 55%,transparent);outline:none}
      .pt-aux-tab{display:inline-flex;align-items:center;gap:6px;height:28px;max-width:210px;min-width:0;padding:0 6px 0 9px;border:0;border-radius:7px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:12px;line-height:1;font-weight:var(--agy-fw-medium,500);cursor:pointer;user-select:none;transition:background-color 120ms ease,color 120ms ease;box-sizing:border-box}
      .pt-aux-tab:hover{background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--foreground)}
      .pt-aux-tab[data-active=true]{background:color-mix(in srgb,var(--foreground) 9%,transparent);color:var(--foreground)}
      .pt-aux-tab-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-aux-tab-close{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex:none;transition:background-color 120ms ease,color 120ms ease}
      .pt-aux-tab-close:hover{background:color-mix(in srgb,var(--foreground) 12%,transparent);color:var(--foreground)}
      .pt-aux-tab-close:focus-visible{outline:1.5px solid var(--primary);outline-offset:-1px}
      .pt-subws-page{position:relative;display:flex;flex-direction:column;height:100%;width:100%;overflow:hidden;background:var(--background);color:var(--foreground);font-size:13.5px;box-sizing:border-box;container:agy-subws/inline-size}
      .pt-subws-header{display:flex;align-items:center;justify-content:space-between;gap:10px;height:44px;padding:0 14px;border-bottom:1px solid var(--border);background:var(--background);flex:none;min-width:0}
      .pt-subws-page[data-mode=docked] .pt-subws-header{height:40px;padding:0 10px 0 14px;gap:8px}
      .pt-subws-head-left{display:flex;align-items:center;gap:6px;min-width:0;flex:1}
      .pt-subws-head-right{display:flex;align-items:center;gap:4px;flex:none}
      .pt-subws-page[data-mode=docked] .pt-subws-head-right{gap:2px}
      .pt-subws-icon-btn{width:28px!important;height:28px!important;padding:0!important;border-radius:7px!important;display:inline-flex;align-items:center;justify-content:center;flex:none}
      .pt-subws-view-btn{display:inline-flex;align-items:center;gap:4px;height:26px!important;padding:0 8px!important;border-radius:7px!important;font-size:12px!important;white-space:nowrap}
      .pt-subws-effort-pill{display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:5px;font-size:10.5px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;background:color-mix(in srgb,var(--primary) 12%,transparent);color:var(--primary);border:1px solid color-mix(in srgb,var(--primary) 26%,transparent)}
      .pt-subws-perm-btn{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 6px;border:1px solid color-mix(in srgb,var(--border) 82%,transparent);border-radius:5px;background:color-mix(in srgb,var(--secondary) 72%,transparent);color:var(--secondary-foreground);font:inherit;font-size:11px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}
      .pt-subws-perm-btn:hover{background:var(--secondary);border-color:var(--border);color:var(--foreground)}
      .pt-subws-perm-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-subws-backend-tag{display:inline-flex;align-items:center;height:20px;padding:0 6px;border-radius:5px;font-size:11px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;color:var(--muted-foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .pt-subws-metric-btn{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 7px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:12px;line-height:1;font-weight:var(--agy-fw-medium,500);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,color 120ms ease}
      .pt-subws-metric-btn:hover{background:color-mix(in srgb,var(--foreground) 6%,transparent)}
      .pt-subws-metric-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-subws-popover{width:308px!important;max-width:calc(100vw - 32px)!important;padding:8px 10px!important;display:flex;flex-direction:column;gap:0;font-size:12px;color:var(--foreground)}
      .pt-subws-pop-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
      .pt-subws-pop-title{font-size:12px;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .pt-subws-pop-val{font-size:13px;font-weight:var(--agy-fw-semibold,600);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pt-subws-pop-sub{font-size:11.5px;color:var(--muted-foreground);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pt-subws-pop-bar{display:flex;width:100%;height:6px;gap:2px;border-radius:9999px;overflow:hidden;background:var(--secondary)}
      .pt-subws-pop-bar-fill{display:block;height:100%;border-radius:9999px;transition:width 200ms ease}
      .pt-subws-pop-rows{display:flex;flex-direction:column;gap:5px}
      .pt-subws-pop-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;line-height:1.35;font-variant-numeric:tabular-nums}
      .pt-subws-pop-row-label{display:inline-flex;align-items:center;gap:6px;min-width:0;color:var(--muted-foreground)}
      .pt-subws-pop-dot{width:7px;height:7px;border-radius:9999px;flex:none}
      .pt-subws-pop-row-val{color:var(--foreground);font-weight:var(--agy-fw-medium,500);white-space:nowrap}
      .pt-subws-pop-sep{height:1px;background:var(--border);margin:2px 0}
      .pt-subws-title{margin:0;font-size:13.5px;font-weight:var(--agy-fw-semibold,600);color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .pt-subws-page[data-mode=docked] .pt-subws-title{font-size:13px}
      .pt-subws-body{display:flex;flex:1;min-width:0;min-height:0;overflow:hidden}
      .pt-subws-main{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;overflow:hidden}
      .pt-subws-scroll{flex:1;min-height:0;min-width:0;width:100%;overflow-y:auto;overflow-x:hidden;padding:16px 20px;box-sizing:border-box}
      .pt-subws-page[data-mode=docked] .pt-subws-scroll{padding:12px 16px}
      .pt-subws-col,.pt-subws-feed-inner{max-width:680px;max-width:min(680px,100%);width:100%;min-width:0;margin:0 auto;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
      .pt-subws-page[data-mode=docked] .pt-subws-col,.pt-subws-page[data-mode=docked] .pt-subws-feed-inner{max-width:min(680px,100%);gap:10px}
      .pt-subws-summary{display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:12px;line-height:1.4;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
      .pt-subws-turn{display:flex;flex-direction:column;gap:12px;width:100%;min-width:0;box-sizing:border-box;max-width:100%}
      .pt-ext-user-bubble-row{display:flex;justify-content:flex-end;width:100%;min-width:0;max-width:100%;padding:1px 2px;box-sizing:border-box}
      .pt-ext-user-bubble-frame{position:relative;max-width:88%;min-width:0;flex:0 1 auto;border-radius:12px;border:1px solid color-mix(in srgb,var(--border) 90%,transparent);padding:0;background:color-mix(in srgb,var(--secondary) 72%,var(--card));background-clip:padding-box;overflow:hidden;box-sizing:border-box}
      .pt-ext-user-bubble-inner{padding:8px 13px;border-radius:inherit;background:transparent;color:var(--foreground);font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-ext-prompt-clamped{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
      .pt-ext-prompt-toggle{display:inline-flex;align-items:center;gap:3px;margin-top:5px;padding:0;border:0;background:transparent;color:color-mix(in srgb,var(--foreground) 68%,transparent);font:inherit;font-size:11.5px;font-weight:var(--agy-fw-medium,500);cursor:pointer}
      .pt-ext-prompt-toggle:hover{color:var(--foreground);text-decoration:underline}
      html[data-agy-user-bubble] .pt-ext-user-bubble-frame{border-color:color-mix(in srgb,var(--agy-bubble-tint,var(--primary)) var(--agy-bubble-border,36%),var(--border))!important;background:color-mix(in srgb,var(--agy-bubble-tint,var(--primary)) var(--agy-bubble-bg,20%),var(--card))!important}
      html[data-agy-user-bubble] .pt-ext-user-bubble-inner{background:transparent!important}
      html[data-agy-user-bubble][data-agy-bubble-fg] .pt-ext-user-bubble-inner{color:var(--agy-bubble-fg)!important}
      .pt-subws-step{display:flex;flex-direction:column;gap:4px;width:100%;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-k0-wrap{min-width:0;max-width:100%;width:100%;box-sizing:border-box}
      .pt-subws-k0-row{display:inline-flex;align-items:center;gap:7px;min-width:0;width:100%;font-size:12px;color:var(--foreground)}
      .pt-subws-k0-think{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground)}
      .pt-subws-k0-think[data-expanded=true]{color:var(--foreground)}
      .pt-subws-k0-files{display:inline-flex;align-items:center;gap:8px;min-width:0;width:100%;font-size:12.5px;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-subws-group-list{display:flex;flex-direction:column;gap:2px;padding:2px 0 4px;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-group-err{margin-left:6px;padding:1px 6px;border-radius:9999px;font-size:11px;font-weight:var(--agy-fw-medium,500);background:color-mix(in srgb,var(--error) 14%,transparent);color:var(--error);flex:none}
      .pt-subws-group-btn{display:flex;align-items:center;gap:4px;width:100%;min-height:32px;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:13.5px;text-align:left;cursor:pointer;transition:color 120ms ease,background-color 120ms ease;box-sizing:border-box}
      .pt-subws-group-btn:hover{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .pt-subws-group-btn[aria-expanded=true] .pt-subws-think-chev{transform:rotate(90deg)}
      .pt-subws-details{display:flex;flex-direction:column;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-details>summary{list-style:none}
      .pt-subws-details>summary::-webkit-details-marker{display:none}
      .pt-subws-think-btn{display:inline-flex;align-items:center;gap:5px;align-self:flex-start;padding:4px 8px;margin-left:-8px;border:0;border-radius:8px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:13px;font-weight:var(--agy-fw-normal,400);cursor:pointer;transition:color 120ms ease,background-color 120ms ease}
      .pt-subws-think-btn:hover{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .pt-subws-think-chev{transition:transform 160ms ease;flex:none}
      .pt-subws-think-btn[aria-expanded=true] .pt-subws-think-chev,.pt-subws-tool-btn[aria-expanded=true] .pt-subws-think-chev,.pt-subws-files-btn[aria-expanded=true] .pt-subws-think-chev{transform:rotate(90deg)}
      .pt-subws-think-body{padding:4px 0 6px 10px;border-left:2px solid color-mix(in srgb,var(--border) 80%,transparent);color:var(--muted-foreground);font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-tool{display:flex;flex-direction:column;border-radius:7px;background:transparent;overflow:hidden;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-tool[data-ok=false]{background:color-mix(in srgb,var(--error) 6%,transparent)}
      .pt-subws-tool-btn{display:flex;align-items:center;gap:7px;width:100%;min-height:28px;padding:3px 8px;border:0;border-radius:7px;background:transparent;color:var(--foreground);font:inherit;font-size:12px;text-align:left;cursor:pointer;transition:background-color 120ms ease;min-width:0;box-sizing:border-box}
      .pt-subws-tool-btn:hover{background:color-mix(in srgb,var(--foreground) 5%,transparent)}
      .pt-subws-tool-name{font-family:var(--font-mono,monospace);font-size:11.5px;font-weight:var(--agy-fw-medium,500);color:var(--foreground);flex:none}
      .pt-subws-tool-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted-foreground);font-size:12px}
      .pt-subws-tool-meta{display:inline-flex;align-items:center;gap:6px;flex:none;margin-left:auto;font-size:11px;font-variant-numeric:tabular-nums;color:var(--muted-foreground)}
      .pt-subws-tool-detail{display:flex;flex-direction:column;gap:6px;margin:2px 0 4px 12px;padding:7px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--border) 72%,transparent);background:color-mix(in srgb,var(--secondary) 24%,var(--card));min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-group-list .pt-subws-tool-detail{border:none}
      .pt-subws-tool-label{font-size:11px;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .pt-subws-pre{margin:0;padding:7px 9px;border-radius:6px;background:color-mix(in srgb,var(--secondary) 52%,var(--card));font-family:var(--font-mono,monospace);font-size:11.5px;line-height:1.45;color:var(--foreground);white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;max-height:240px;overflow-y:auto;overflow-x:auto;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-ext-native-md-host,.pt-ext-native-md,.pt-subws-md{width:100%;min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box}
      .pt-ext-native-md{font-size:13.5px;line-height:1.55;color:var(--foreground)}
      .pt-ext-native-md>*,.pt-subws-md>*{min-width:0;max-width:100%}
      .pt-ext-native-md pre,.pt-ext-native-md table,.pt-subws-md pre{max-width:100%;overflow-x:auto;box-sizing:border-box}
      .pt-ext-native-md a,.pt-ext-native-md code,.pt-subws-md a,.pt-subws-md code{overflow-wrap:anywhere;word-break:break-word}
      .pt-ext-native-md pre code,.pt-subws-md pre code{white-space:pre;overflow-wrap:normal;word-break:normal}
      .pt-subws-md{display:flex;flex-direction:column;gap:8px;font-size:13.5px;line-height:1.6;color:var(--foreground)}
      .pt-subws-md p{margin:0}
      .pt-subws-md h3,.pt-subws-md h4,.pt-subws-md h5{margin:4px 0 0;font-weight:var(--agy-fw-semibold,600);line-height:1.35}
      .pt-subws-md strong{font-weight:var(--agy-fw-semibold,600)}
      .pt-subws-md ul,.pt-subws-md ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:3px;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-md li,.pt-ext-native-md li{min-width:0;max-width:100%;overflow-wrap:anywhere}
      .pt-subws-md code{padding:1px 5px;border-radius:4px;font-family:var(--font-mono,monospace);font-size:12px;background:color-mix(in srgb,var(--secondary) 75%,transparent)}
      .pt-subws-md pre{margin:0;padding:10px 12px;border-radius:8px;border:1px solid color-mix(in srgb,var(--border) 82%,transparent);background:color-mix(in srgb,var(--secondary) 48%,var(--card));overflow-x:auto}
      .pt-subws-md pre code{padding:0;background:transparent;font-size:12px;line-height:1.5;white-space:pre;overflow-wrap:normal;word-break:normal}
      .pt-subws-md a{color:var(--primary);text-decoration:underline}
      .pt-subws-md hr{border:0;border-top:1px solid var(--border);margin:4px 0}
      .pt-subws-files-card{border-radius:10px;border:1px solid color-mix(in srgb,var(--border) 88%,transparent);background:color-mix(in srgb,var(--secondary) 24%,var(--card));overflow:hidden;min-width:0;max-width:100%;box-sizing:border-box}
      .pt-subws-files-btn{display:flex;align-items:center;gap:8px;width:100%;height:36px;padding:0 12px;border:0;background:transparent;color:var(--foreground);font:inherit;font-size:12.5px;font-weight:var(--agy-fw-medium,500);cursor:pointer;text-align:left;transition:background-color 120ms ease;box-sizing:border-box}
      .pt-subws-files-btn:hover{background:color-mix(in srgb,var(--foreground) 4%,transparent)}
      .pt-diff-add{color:var(--success,#16a34a);font-variant-numeric:tabular-nums;font-weight:var(--agy-fw-medium,500)}
      .pt-diff-del{color:var(--error,#dc2626);font-variant-numeric:tabular-nums;font-weight:var(--agy-fw-medium,500)}
      .pt-subws-files-list{display:flex;flex-direction:column;border-top:1px solid color-mix(in srgb,var(--border) 78%,transparent);padding:4px 0}
      .pt-subws-file-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 12px;font-size:12px;min-width:0}
      .pt-subws-file-path{font-family:var(--font-mono,monospace);font-size:11.5px;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
      .pt-subws-file-diff{display:inline-flex;align-items:center;gap:6px;flex:none;font-size:11.5px}
      .pt-subws-live{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;color:var(--muted-foreground)}
      .pt-subws-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:64px 20px;text-align:center;color:var(--muted-foreground)}
      .pt-subws-composer-wrap,.pt-subws-composer-inner{max-width:680px;width:100%;margin:0 auto 12px;padding:0 20px;flex:none;box-sizing:border-box}
      .pt-subws-page[data-mode=docked] .pt-subws-composer-wrap,.pt-subws-page[data-mode=docked] .pt-subws-composer-inner{max-width:680px;padding:0 14px;margin-bottom:10px}
      .pt-subws-composer{display:flex;flex-direction:column;gap:6px;padding:9px 12px;border-radius:14px;border:1px solid var(--border);background:var(--card);box-shadow:0 2px 10px rgba(0,0,0,.04);transition:border-color 140ms ease,box-shadow 140ms ease}
      .pt-subws-composer:focus-within{border-color:color-mix(in srgb,var(--foreground) 18%,var(--border));box-shadow:0 2px 12px rgba(0,0,0,.06)}
      .pt-subws-quote-pop{position:absolute;z-index:40;transform:translateX(-50%);display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 10px 0 8px;border:1px solid color-mix(in srgb,var(--foreground) 12%,var(--border));border-radius:9999px;background:var(--card);color:var(--foreground);font:inherit;font-size:12px;line-height:1;font-weight:var(--agy-fw-medium,500);white-space:nowrap;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.16),0 1px 4px rgba(0,0,0,.08);transition:background-color 120ms ease,border-color 120ms ease}
      .pt-subws-quote-pop:hover{background:var(--secondary);border-color:color-mix(in srgb,var(--foreground) 20%,var(--border))}
      .pt-subws-quote-pop:focus-visible{outline:2px solid var(--primary);outline-offset:1px}
      .pt-subws-quotes{display:flex;flex-direction:column;gap:4px;min-width:0}
      .pt-subws-quote-chip{display:flex;align-items:center;gap:6px;min-width:0;max-width:100%;padding:4px 6px 4px 8px;border-radius:8px;border:1px solid color-mix(in srgb,var(--border) 82%,transparent);border-left:2.5px solid color-mix(in srgb,var(--primary) 65%,var(--border));background:color-mix(in srgb,var(--secondary) 52%,transparent);color:var(--foreground);font-size:12px;line-height:1.35;box-sizing:border-box}
      .pt-subws-quote-chip-ico{display:inline-flex;align-items:center;justify-content:center;color:var(--muted-foreground);flex:none}
      .pt-subws-quote-chip-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted-foreground)}
      .pt-subws-quote-chip-rm{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--muted-foreground);cursor:pointer;flex:none;transition:background-color 120ms ease,color 120ms ease}
      .pt-subws-quote-chip-rm:hover{background:color-mix(in srgb,var(--foreground) 10%,transparent);color:var(--foreground)}
      .pt-subws-quote-chip-rm:focus-visible{outline:1.5px solid var(--primary);outline-offset:-1px}
      .pt-subws-input,.pt-subws-input:focus,.pt-subws-input:focus-visible{width:100%;min-height:24px;max-height:160px;padding:2px 0;border:0!important;outline:none!important;box-shadow:none!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important;resize:none;background:transparent!important;color:var(--foreground);font:inherit;font-size:13.5px;line-height:1.5;box-sizing:border-box}
      @layer theme {
        .pt-subws-input,.pt-subws-input:focus,.pt-subws-input:focus-visible,.pt-subws-input:active{outline:0 none!important;outline-color:transparent!important;outline-width:0!important;outline-style:none!important;outline-offset:0!important;box-shadow:none!important;border:0!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important}
      }
      .pt-subws-input::placeholder{color:var(--muted-foreground)}
      .pt-subws-input:disabled{opacity:.65;cursor:not-allowed}
      .pt-subws-composer-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
      .pt-subws-composer-meta{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap}
      .pt-subws-composer-actions{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pt-subws-send-btn{width:28px!important;height:28px!important;min-width:28px;padding:0!important;border-radius:9999px!important;display:inline-flex;align-items:center;justify-content:center;flex:none}
      .pt-subws-stop-btn{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex:none}
      .pt-subws-side{width:280px;flex:none;border-left:1px solid var(--border);padding:12px 10px;overflow-y:auto;display:flex;flex-direction:column;gap:14px;background:var(--background);box-sizing:border-box}
      .pt-subws-side-group{display:flex;flex-direction:column;gap:2px}
      .pt-subws-side-heading{padding:2px 8px 4px;font-size:11.5px;font-weight:var(--agy-fw-medium,500);color:var(--muted-foreground)}
      .pt-subws-side-heading-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:2px 4px 4px 8px}
      .pt-subws-side-heading-row .pt-subws-side-heading{padding:0}
      .pt-subws-side-clear{border:0;background:transparent;padding:1px 6px;border-radius:5px;color:var(--muted-foreground);font:inherit;font-size:11px;line-height:1.3;cursor:pointer;white-space:nowrap;transition:background-color 120ms ease,color 120ms ease}
      .pt-subws-side-clear:hover:not(:disabled){background:color-mix(in srgb,var(--foreground) 6%,transparent);color:var(--foreground)}
      .pt-subws-side-clear:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-subws-side-clear:disabled{opacity:.5;cursor:default}
      .pt-subws-scope{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:8px;background:color-mix(in srgb,var(--foreground) 4%,transparent);align-self:stretch;box-sizing:border-box}
      .pt-subws-scope-btn{flex:1;min-width:0;border:0;border-radius:6px;padding:4px 8px;background:transparent;color:var(--muted-foreground);font:inherit;font-size:11.5px;line-height:1.25;font-weight:var(--agy-fw-medium,500);cursor:pointer;white-space:nowrap;transition:background-color 120ms ease,color 120ms ease}
      .pt-subws-scope-btn:hover{color:var(--foreground)}
      .pt-subws-scope-btn[aria-pressed=true]{background:var(--secondary);color:var(--foreground)}
      .pt-subws-scope-btn:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      @container agy-subws (max-width:720px){.pt-subws-side{display:none}}
      @media(max-width:760px){.pt-subws-side{display:none}.pt-subws-scroll{padding:12px 16px}.pt-subws-composer-wrap,.pt-subws-composer-inner{padding:0 16px}}
      .pt-perm-trigger{display:inline-flex;align-items:center;gap:7px;max-width:220px}
      .pt-perm-trigger-main{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden}
      .pt-perm-trigger-main>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-perm-popover{width:304px!important;max-width:calc(100vw - 24px)!important;padding:6px!important;display:flex;flex-direction:column;gap:2px}
      .pt-perm-head{padding:5px 10px 4px;font-size:12px;line-height:1.35;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground)}
      .pt-perm-list{display:flex;flex-direction:column;gap:2px}
      .pt-perm-item{display:flex;align-items:flex-start;gap:10px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--foreground);font:inherit;text-align:left;cursor:pointer;transition:background-color 120ms ease;box-sizing:border-box}
      .pt-perm-item:not(:disabled):hover,.pt-perm-item:focus-visible{background:var(--secondary);outline:none}
      .pt-perm-item:disabled{opacity:.55;cursor:default}
      .pt-perm-item:focus-visible{box-shadow:inset 0 0 0 1.5px var(--primary)}
      .pt-perm-item[aria-selected=true]{background:color-mix(in srgb,var(--secondary) 78%,transparent)}
      .pt-perm-ico{display:inline-flex;align-items:center;justify-content:center;margin-top:2px;color:var(--muted-foreground);flex:none}
      .pt-perm-item[aria-selected=true] .pt-perm-ico{color:var(--foreground)}
      .pt-perm-copy{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
      .pt-perm-title{font-size:13px;line-height:1.4;font-weight:var(--agy-fw-medium,500);color:var(--foreground)}
      .pt-perm-sub{font-size:12px;line-height:1.45;font-weight:var(--agy-fw-normal,400);color:var(--muted-foreground)}
      .pt-perm-check{margin-top:2px;color:var(--primary);flex:none}
      .pt-model-assign-trigger{max-width:240px}
      .pt-model-option-main{display:inline-flex;align-items:center;gap:7px;min-width:0;flex:1}
      .pt-model-option-id{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pt-bubble-swatches{display:inline-flex;align-items:center;gap:7px;height:26px}
      .pt-bubble-swatch{position:relative;width:20px;height:20px;padding:0;margin:0;border-radius:9999px;border:1px solid color-mix(in srgb,var(--foreground) 18%,transparent);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;line-height:0;background:var(--pt-swatch,var(--primary));transition:box-shadow 120ms ease,border-color 120ms ease}
      .pt-bubble-swatch[aria-pressed=true]{box-shadow:0 0 0 2px var(--card,var(--background)),0 0 0 3.5px var(--primary)}
      .pt-bubble-swatch:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
      .pt-bubble-swatch svg{width:11px;height:11px;display:block;pointer-events:none;opacity:0;transition:opacity 120ms ease}
      .pt-bubble-swatch[aria-pressed=true] svg{opacity:1}
      .pt-bubble-strength-row{display:flex;align-items:center;gap:12px;padding-top:2px}
      .pt-bubble-strength-row.pt-beam-subrow{padding-top:10px}
      .pt-bubble-strength-label{font-size:13px;font-weight:var(--agy-fw-normal,400);line-height:1.45;color:var(--foreground);white-space:nowrap;flex:none}
      .pt-bubble-range{flex:1;min-width:120px;height:6px;appearance:none;-webkit-appearance:none;border-radius:9999px;outline:none;cursor:pointer;background:var(--secondary)}
      .pt-bubble-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:15px;height:15px;border-radius:9999px;background:var(--background);border:2px solid var(--primary);box-shadow:0 1px 3px rgba(0,0,0,.22);cursor:pointer;transition:transform 120ms ease}
      .pt-bubble-range::-webkit-slider-thumb:hover{transform:scale(1.12)}
      .pt-bubble-range:focus-visible{outline:2px solid var(--primary);outline-offset:3px}
      .pt-bubble-strength-val{font-size:12px;font-weight:var(--agy-fw-normal,400);line-height:1.45;font-variant-numeric:tabular-nums;color:var(--foreground);white-space:nowrap;flex:none;min-width:64px;text-align:right}
      .pt-bubble-stage{display:flex;align-items:center;justify-content:center;padding:12px 14px;border-radius:10px;border:1px solid color-mix(in srgb,var(--border) 85%,transparent);background:color-mix(in srgb,var(--background) 78%,var(--card))}
      .pt-bubble-preview{display:inline-flex;align-items:center;justify-content:center;padding:7px 14px;border-radius:18px;font-size:13px;line-height:1.4;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;color:var(--pt-preview-fg,var(--foreground));border:1px solid color-mix(in srgb,var(--pt-preview-tint,var(--primary)) var(--pt-preview-border,36%),var(--border));background:color-mix(in srgb,var(--pt-preview-tint,var(--primary)) var(--pt-preview-bg,20%),var(--card));transition:background 140ms ease,border-color 140ms ease,color 140ms ease}
      .pt-qp-trigger{position:relative}
      @keyframes pt-qp-dot-in{from{opacity:0;transform:scale(.72)}to{opacity:1;transform:none}}
      @keyframes pt-qp-alert-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
      @keyframes pt-qp-alert-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(-3px)}}
      .pt-qp-trigger-dot{position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%;pointer-events:none;background:var(--primary);box-shadow:0 0 0 1.5px var(--background);animation:pt-qp-dot-in 150ms cubic-bezier(.22,1,.36,1)}
      .pt-qp-trigger-dot[data-tone=warning]{background:var(--warning);box-shadow:0 0 0 1.5px var(--background),0 0 0 3px color-mix(in srgb,var(--warning) 37%,transparent)}
      .pt-qp-trigger-dot[data-tone=critical]{background:var(--error);box-shadow:0 0 0 1.5px var(--background),0 0 0 3px color-mix(in srgb,var(--error) 42%,transparent)}
      .pt-qp-trigger-dot[data-state=exiting]{animation:none;opacity:0;transition:opacity 150ms ease}
      .pt-sidebar-update-pill{margin-left:auto;flex:none;display:inline-flex;align-items:center;height:16px;padding:0 6px;border-radius:9999px;font-size:10px;line-height:1;font-weight:var(--agy-fw-semibold,600);white-space:nowrap;cursor:pointer;background:color-mix(in srgb,var(--primary) 15%,transparent);color:var(--primary);border:1px solid color-mix(in srgb,var(--primary) 28%,transparent);transition:background 120ms ease,border-color 120ms ease}
      .pt-sidebar-update-pill:hover{background:color-mix(in srgb,var(--primary) 24%,transparent);border-color:color-mix(in srgb,var(--primary) 42%,transparent)}
      .pt-qp-tip{display:flex;flex-direction:column;gap:3px;text-align:left;line-height:1.35}
      .pt-qp-tip-title{font-weight:var(--agy-fw-semibold,600)}
      .pt-qp-tip-row{display:flex;align-items:center;gap:6px;white-space:nowrap}
      .pt-qp-tip-dot{width:6px;height:6px;border-radius:50%;flex:none}
      .pt-qp-tip-dot[data-tone=info]{background:var(--primary)}
      .pt-qp-tip-dot[data-tone=warning]{background:var(--warning)}
      .pt-qp-tip-dot[data-tone=critical]{background:var(--error)}
      .pt-qp-alert-callout{position:fixed;z-index:60;width:276px;max-width:calc(100vw - 24px);padding:11px 13px;border-radius:12px;border:1px solid color-mix(in srgb,var(--warning) 42%,var(--border));background:var(--card);color:var(--foreground);box-shadow:0 12px 30px rgba(0,0,0,.24),0 2px 8px rgba(0,0,0,.12),inset 0 1px 0 color-mix(in srgb,var(--foreground) 6%,transparent);display:flex;flex-direction:column;gap:8px;font-size:12.5px;line-height:1.45;animation:pt-qp-alert-in 180ms cubic-bezier(.22,1,.36,1)}
      .pt-qp-alert-callout[data-tone=critical]{border-color:color-mix(in srgb,var(--error) 46%,var(--border));box-shadow:0 12px 30px rgba(0,0,0,.26),0 0 0 1px color-mix(in srgb,var(--error) 10%,transparent),inset 0 1px 0 color-mix(in srgb,var(--foreground) 6%,transparent)}
      .pt-qp-alert-callout[data-ready=true]{transition:right 200ms cubic-bezier(.2,1,.3,1),top 160ms cubic-bezier(.2,1,.3,1),border-color 180ms ease,box-shadow 180ms ease}
      .pt-qp-alert-callout:hover{border-color:color-mix(in srgb,var(--warning) 58%,var(--border))}
      .pt-qp-alert-callout[data-tone=critical]:hover{border-color:color-mix(in srgb,var(--error) 62%,var(--border))}
      .pt-qp-alert-callout[data-state=exiting]{pointer-events:none;animation:pt-qp-alert-out 150ms cubic-bezier(.5,0,.82,.25) forwards}
      .pt-qp-alert-caret{position:absolute;top:-5px;width:9px;height:9px;transform:translateX(50%) rotate(45deg);background:var(--card);border-top:1px solid color-mix(in srgb,var(--warning) 42%,var(--border));border-left:1px solid color-mix(in srgb,var(--warning) 42%,var(--border));pointer-events:none}
      .pt-qp-alert-callout[data-ready=true] .pt-qp-alert-caret{transition:right 200ms cubic-bezier(.2,1,.3,1),border-color 180ms ease}
      .pt-qp-alert-callout:hover .pt-qp-alert-caret{border-top-color:color-mix(in srgb,var(--warning) 58%,var(--border));border-left-color:color-mix(in srgb,var(--warning) 58%,var(--border))}
      .pt-qp-alert-callout[data-tone=critical] .pt-qp-alert-caret{border-top-color:color-mix(in srgb,var(--error) 46%,var(--border));border-left-color:color-mix(in srgb,var(--error) 46%,var(--border))}
      .pt-qp-alert-callout[data-tone=critical]:hover .pt-qp-alert-caret{border-top-color:color-mix(in srgb,var(--error) 62%,var(--border));border-left-color:color-mix(in srgb,var(--error) 62%,var(--border))}
      .pt-qp-alert-head{display:flex;align-items:center;gap:7px;font-weight:var(--agy-fw-semibold,600);font-size:13px;color:var(--foreground)}
      .pt-qp-alert-list{display:flex;flex-direction:column;gap:4px;color:var(--secondary-foreground);font-size:12px}
      .pt-qp-alert-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding-top:2px}
      @media(prefers-reduced-motion:reduce){.pt-qp-trigger-dot,.pt-qp-alert-callout,.pt-qp-alert-caret{animation:none!important;transition:none!important}}
      .pt-qp-pop{display:flex!important;flex-direction:column!important;width:min(940px,var(--pt-qp-max-w,calc(100vw - 24px)))!important;max-width:calc(100vw - 24px)!important;height:clamp(420px,76vh,760px)!important;max-height:calc(100vh - 84px)!important;padding:0!important;overflow:hidden!important}
      .pt-qp-pop>*{display:flex;flex-direction:column;flex:1;min-height:0;width:100%;height:100%}
      .pt-qp{--pt-success-text:color-mix(in srgb,var(--success) 78%,var(--foreground));--pt-error-text:color-mix(in srgb,var(--error) 78%,var(--foreground));container-type:inline-size;container-name:agy-qp;display:flex;flex-direction:column;flex:1;min-height:0;width:100%;height:100%;max-height:100%;color:var(--foreground);font-size:13px;box-sizing:border-box;min-width:0}
      .pt-qp h3,.pt-qp .pt-section-title{margin:0;font-size:14px;font-weight:var(--agy-fw-semibold,600)!important;line-height:1.35;color:var(--foreground);letter-spacing:-.01em}
      .pt-qp .pt-stack{gap:14px}
      .pt-qp .pt-quota{padding:14px 16px;gap:10px}
      .pt-qp .pt-acct-table{min-width:660px}
      .pt-qp-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 10px;padding:10px 14px;border-bottom:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 24%,var(--card));flex:none;min-width:0}
      .pt-qp-brand{display:inline-flex;align-items:center;gap:6px;flex:none}
      .pt-qp-title{font-size:14px;font-weight:var(--agy-fw-semibold,600);line-height:1.3;letter-spacing:-.01em;white-space:nowrap}
      .pt-qp-tabs{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:9999px;border:1px solid var(--border);background:color-mix(in srgb,var(--secondary) 48%,var(--card));max-width:100%;overflow-x:auto;scrollbar-width:none;--pt-tab-active-bg:var(--card);--pt-tab-active-shadow:0 1px 2px rgba(0,0,0,.14);--pt-tab-radius:9999px}
      .pt-qp-tabs::-webkit-scrollbar{display:none}
      .pt-qp-tab{border:0;background:transparent;color:var(--muted-foreground);font:inherit;font-size:12px;font-weight:var(--agy-fw-medium,500);line-height:1;padding:6px 10px;border-radius:9999px;cursor:pointer;white-space:nowrap;transition:background 120ms ease,color 120ms ease}
      .pt-qp-tab:hover{color:var(--foreground)}
      .pt-qp-tab:focus-visible{outline:2px solid var(--primary);outline-offset:-1px}
      .pt-qp-actions{display:inline-flex;align-items:center;gap:3px;flex:none}
      .pt-qp-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:14px 16px;display:flex;flex-direction:column;gap:14px;scrollbar-gutter:stable}
      .pt-qp-scroll>*:not(.pt-settings){flex:none}
      .pt-qp-scroll,.pt-qp .pt-settings-panel{background:var(--card)}
      .pt-qp-scroll:has(>.pt-settings){padding:14px 0 0;overflow:hidden;scrollbar-gutter:auto}
      .pt-qp .pt-settings>:is(.pt-settings-nav,[role=alert]){padding-inline:16px}
      .pt-qp .pt-settings-panel{padding:0 16px 16px}
      @container agy-qp (max-width:620px){
        .pt-qp .pt-grid2,.pt-qp .pt-metrics,.pt-qp .pt-acct-card-quotas,.pt-qp .pt-projects,.pt-qp .pt-mods-grid{grid-template-columns:1fr}
        .pt-qp .pt-health-row{grid-template-columns:108px minmax(0,1fr) 38px}
        .pt-qp .pt-distribution-charts{gap:12px}
        .pt-qp .pt-distribution-legend-row-4{column-gap:8px;grid-template-columns:minmax(0,1fr) repeat(3,max-content)}
        .pt-qp .pt-proxy-grid{grid-template-columns:96px minmax(0,1fr) 76px}
        .pt-qp .pt-settings-search{flex:1 1 100%;max-width:none}
      }
      /* Requests: tighten the columns before falling back to scrolling inside the table. */
      @container agy-page (max-width:1080px){
        .pt-requests{min-width:780px}
        .pt-requests th,.pt-requests td{padding-inline:8px}
        .pt-requests col:nth-child(1){width:142px!important}.pt-requests col:nth-child(3){width:84px!important}.pt-requests col:nth-child(4){width:94px!important}.pt-requests col:nth-child(5){width:76px!important}.pt-requests col:nth-child(6){width:80px!important}.pt-requests col:nth-child(7){width:80px!important}.pt-requests col:nth-child(8){width:70px!important}.pt-requests col:nth-child(9){width:74px!important}
      }
      @container agy-page (max-width:880px){
        .pt-requests{min-width:690px}
        .pt-requests .pt-date{white-space:normal}
        .pt-requests col:nth-child(1){width:84px!important}.pt-requests col:nth-child(3){width:86px!important}.pt-requests col:nth-child(4){width:94px!important}.pt-requests col:nth-child(5){width:70px!important}.pt-requests col:nth-child(6){width:72px!important}.pt-requests col:nth-child(7){width:80px!important}.pt-requests col:nth-child(8){width:64px!important}.pt-requests col:nth-child(9){width:68px!important}
      }
      @container agy-page (max-width:720px){
        .pt-header-wrap{padding:12px 16px 8px}
        .pt-content{--pt-content-gutter:16px;--pt-content-bottom:20px}
        .pt-header{gap:8px}
        .pt-header>.pt-toolbar{display:contents}
        .pt-header>.pt-toolbar>.pt-tabs{grid-column:1/-1;grid-row:2;justify-self:start}
        .pt-header>.pt-toolbar>.pt-header-actions{grid-column:2;grid-row:1;justify-self:end}
        .pt-grid2,.pt-projects,.pt-mods-grid{grid-template-columns:1fr}
      }
      @container agy-page (max-width:560px){
        .pt-distribution-charts{gap:12px}
        .pt-distribution-legend-row{column-gap:12px;grid-template-columns:minmax(0,1fr) max-content max-content}
        .pt-distribution-legend-row-4{column-gap:8px;grid-template-columns:minmax(0,1fr) repeat(3,max-content)}
        .pt-metrics,.pt-acct-card-quotas{grid-template-columns:1fr}
        .pt-metric{display:grid;grid-template-columns:minmax(0,1fr) minmax(40px,28%);gap:4px 10px}
        .pt-metric-label{grid-column:1/-1}
        .pt-metric .pt-spark{grid-column:2;grid-row:2/4;align-self:center;margin:0}
        .pt-health-row{grid-template-columns:100px minmax(0,1fr) 36px}
        .pt-settings-search{flex:1 1 100%;max-width:none}
        .pt-filter-bar .pt-search{flex-basis:100%}
        .pt-proxy-grid{grid-template-columns:88px minmax(0,1fr) 65px}
      }
      @container (max-width:520px){
        .pt-header>.pt-toolbar>.pt-tabs,.pt-tabs.pt-settings-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:1fr;align-items:stretch;width:100%;gap:3px;overflow:visible;border-radius:12px;--pt-tab-radius:9px}
        .pt-header>.pt-toolbar>.pt-tabs>.pt-tab,.pt-tabs.pt-settings-tabs>.pt-tab{min-width:0;min-height:32px;padding:4px 6px;border-radius:9px;line-height:1.25;white-space:normal;overflow-wrap:anywhere;text-wrap:balance}
      }
      @container (max-width:260px){
        .pt-header>.pt-toolbar>.pt-tabs,.pt-tabs.pt-settings-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}
      }
      @media(max-height:480px){
        .pt-page .pt-filter-bar{position:static}
        .pt-content:has(>.pt-body>.pt-settings),.pt-qp-scroll:has(>.pt-settings){overflow:auto;scrollbar-gutter:stable}
        .pt-settings,.pt-settings-panel,.pt-body:has(>.pt-settings){flex:none}
        .pt-settings-panel{overflow:visible}
      }
      @keyframes pt-content-in{from{opacity:.65}to{opacity:1}}
      @keyframes pt-tab-content-out{from{translate:0 0}to{translate:var(--pt-tab-slide-out,-100%) 0}}
      @keyframes pt-tab-content-in{from{translate:var(--pt-tab-slide-in,100%) 0}to{translate:0 0}}
      @keyframes pt-surface-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
      .pt-popover-card{--pt-card-x:0px;--pt-card-y:-4px}
      .pt-popover-card[data-side=top]{--pt-card-y:4px}
      .pt-popover-card[data-side=left]{--pt-card-x:4px;--pt-card-y:0px}
      .pt-popover-card[data-side=right]{--pt-card-x:-4px;--pt-card-y:0px}
      .pt-popover-card[data-popover-popup]{transform:none;transition:none;opacity:1}
      .pt-popover-card[data-popover-popup]:is([data-starting-style],[data-ending-style]){transform:none;opacity:0}
      @keyframes pt-popover-in{
        from{opacity:0;translate:var(--pt-card-x) var(--pt-card-y);scale:.985}
        to{opacity:1;translate:0 0;scale:1}
      }
      @media(prefers-reduced-motion:no-preference){
        .pt-acct-modal-backdrop{animation:pt-content-in var(--pt-motion-enter,180ms) var(--pt-ease-out,ease-out)}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)[data-tab-slide-back]{--pt-tab-slide-in:-100%;--pt-tab-slide-out:100%}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition{pointer-events:none}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-group(root){animation-duration:240ms;animation-timing-function:var(--pt-ease-out)}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-image-pair(root){overflow:clip}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-old(root){mix-blend-mode:normal;animation:pt-tab-content-out 240ms var(--pt-ease-out) both}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-new(root){
          mix-blend-mode:normal;animation:pt-tab-content-in 240ms var(--pt-ease-out) both;
          box-shadow:0 0 0 1px color-mix(in srgb,var(--foreground) 8%,transparent),0 0 16px rgb(0 0 0 / .16)
        }
        :is(.pt-tabs,.pt-qp-tabs)[data-tab-moving]::before{
          transition:transform var(--pt-motion-enter,180ms) var(--pt-ease-out,ease-out),width var(--pt-motion-enter,180ms) var(--pt-ease-out,ease-out),height var(--pt-motion-enter,180ms) var(--pt-ease-out,ease-out)
        }
        .pt-acct-modal-card{animation:pt-surface-in var(--pt-motion-enter,180ms) var(--pt-ease-out,ease-out)}
        /* The host disables transitions for click and dismiss states. These cards use the same motion for every trigger. */
        .pt-popover-card[data-popover-popup]{
          --pt-popover-duration:180ms;--pt-popover-ease:cubic-bezier(.22,1,.36,1);
          translate:none;scale:none;
          transition:opacity var(--pt-popover-duration) var(--pt-popover-ease),translate var(--pt-popover-duration) var(--pt-popover-ease),scale var(--pt-popover-duration) var(--pt-popover-ease)!important
        }
        .pt-popover-card[data-popover-popup]:is([data-starting-style],[data-ending-style]){
          translate:var(--pt-card-x) var(--pt-card-y);scale:.985
        }
        .pt-popover-card[data-popover-popup][data-ending-style]{
          --pt-popover-duration:130ms;--pt-popover-ease:cubic-bezier(.4,0,.6,1);pointer-events:none
        }
        .pt-popover-card:not([data-popover-popup]){animation:pt-popover-in 180ms cubic-bezier(.22,1,.36,1)}
      }
      @media(prefers-reduced-motion:reduce){
        .pt-tab,.pt-field,.pt-search,.pt-header-wrap,.pt-page .pt-filter-bar,.pt-ov-chev,.pt-qp-tab,.pt-donut-segment,.pt-filter-chip-clear,.pt-filter-chip-action,.pt-drill-link,.pt-drill-btn,.pt-model-row{transition:none}
        .pt-refresh-icon{animation:none!important}
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-group(root),
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-old(root),
        :is(.pt-content,.pt-settings-panel,.pt-qp-scroll)::view-transition-new(root){animation:none}
      }
    `;document.head.append(style);
    const activeTabTransitions=new WeakMap();
    const tabDirection=(tabs,current,next)=>Math.sign(tabs.indexOf(next)-tabs.indexOf(current));
    function switchTabContent(pane,change,direction=0){
      const previous=pane&&activeTabTransitions.get(pane);
      previous?.skipTransition();
      if(pane){
        activeTabTransitions.delete(pane);
        pane.removeAttribute('data-tab-slide-back');
      }
      const flushSync=globalThis.ReactDOM?.flushSync;
      if(!pane?.isConnected||!direction||document.hidden||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||typeof flushSync!=='function'){
        change();
        return;
      }
      if(typeof pane.startViewTransition!=='function'){
        flushSync(change);
        pane.animate?.([{translate:`${direction*24}px 0`},{translate:'none'}],{duration:180,easing:'cubic-bezier(.22,1,.36,1)'});
        return;
      }
      pane.toggleAttribute('data-tab-slide-back',direction<0);
      const transition=pane.startViewTransition(()=>{
        if(activeTabTransitions.get(pane)===transition&&pane.isConnected)flushSync(change);
      });
      activeTabTransitions.set(pane,transition);
      const clear=()=>{
        if(activeTabTransitions.get(pane)!==transition)return;
        activeTabTransitions.delete(pane);
        pane.removeAttribute('data-tab-slide-back');
      };
      void transition.ready.catch(()=>{});
      void transition.finished.then(clear,clear);
    }
    function positionTabIndicator(nav,animate=false){
      const selected=nav?.querySelector('[aria-current="page"]');
      if(!selected?.offsetWidth)return;
      nav.toggleAttribute('data-tab-moving',animate&&nav.hasAttribute('data-tab-indicator'));
      nav.style.setProperty('--pt-tab-x',`${selected.offsetLeft}px`);
      nav.style.setProperty('--pt-tab-y',`${selected.offsetTop}px`);
      nav.style.setProperty('--pt-tab-w',`${selected.offsetWidth}px`);
      nav.style.setProperty('--pt-tab-h',`${selected.offsetHeight}px`);
      nav.setAttribute('data-tab-indicator','');
    }
    function useTabIndicator(value){
      const [nav,setNav]=R.useState(null);
      const useLayout=R.useLayoutEffect||R.useEffect;
      useLayout?.(()=>{positionTabIndicator(nav,true);},[nav,value]);
      useLayout?.(()=>{
        if(!nav||typeof ResizeObserver!=='function')return;
        const observer=new ResizeObserver(()=>positionTabIndicator(nav));
        observer.observe(nav);
        for(const tab of nav.children)observer.observe(tab);
        return()=>observer.disconnect();
      },[nav]);
      return setNav;
    }
    const PAGE_LAYOUT_BREAKPOINTS=[720,560,520,260];
    const QUICK_LAYOUT_BREAKPOINTS=[620,520,260];
    const RESPONSIVE_PARTS='.pt-header > h1, .pt-header .pt-tabs, .pt-settings-tabs, .pt-settings-search, .pt-metric, .pt-qp-tabs';
    function observeResponsiveMotion(pane,breakpoints){
      if(typeof pane?.animate!=='function'||typeof ResizeObserver!=='function')return;
      const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
      const animations=new Map();
      const stop=()=>{
        for(const animation of animations.values())animation.cancel();
        animations.clear();
      };
      const clamp=delta=>Math.max(-24,Math.min(24,delta));
      let previous=new Map(),lastWidth,lastLayout;
      const observer=new ResizeObserver(([entry])=>{
        const width=entry.contentRect.width;
        if(width===lastWidth)return;
        const layout=breakpoints.filter(limit=>width<=limit).length;
        const changed=lastLayout!==undefined&&lastLayout!==layout&&!motion?.matches;
        if(changed)stop();
        const origin=pane.getBoundingClientRect();
        const next=new Map();
        for(const element of pane.querySelectorAll(RESPONSIVE_PARTS)){
          const rect=element.getBoundingClientRect();
          const box={x:rect.left-origin.left,y:rect.top-origin.top,width:rect.width};
          next.set(element,box);
          if(!changed)continue;
          const before=previous.get(element);
          const x=before?clamp(before.x-box.x):0;
          const y=before?clamp(before.y-box.y):4;
          if(before&&Math.abs(x)<1&&Math.abs(y)<1&&Math.abs(before.width-box.width)<1)continue;
          const animation=element.animate(
            [{translate:`${x}px ${y}px`,opacity:.72},{translate:'none',opacity:1}],
            {duration:180,easing:'cubic-bezier(.22,1,.36,1)'}
          );
          animations.set(element,animation);
          animation.onfinish=()=>{if(animations.get(element)===animation)animations.delete(element);};
        }
        previous=next;
        lastWidth=width;
        lastLayout=layout;
      });
      observer.observe(pane);
      motion?.addEventListener?.('change',stop);
      return()=>{
        observer.disconnect();
        motion?.removeEventListener?.('change',stop);
        stop();
      };
    }
    function navigateTabs(event,index,items,onChange){
      const {key,currentTarget}=event;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
      event.preventDefault();
      const next=key==='Home'?0:key==='End'?items.length-1:(index+(key==='ArrowRight'?1:-1)+items.length)%items.length;
      onChange(items[next][0]);
      currentTarget.parentElement?.children?.[next]?.focus?.();
    }
    function Tabs({value,onChange,items,testId}){
      const indicatorRef=useTabIndicator(value);
      return h('nav',{ref:indicatorRef,className:'agy-pill pt-tabs','aria-label':'Powertools','data-testid':testId},
        ...items.map(([key,label],index)=>h('button',{
          key,type:'button',className:'agy-pill pt-tab',
          'aria-current':value===key?'page':undefined,
          'data-testid':testId==='agy-page-tabs'?`agy-tab-${key}`:undefined,
          onClick:()=>onChange(key),onKeyDown:event=>navigateTabs(event,index,items,onChange)
        },t(label))));
    }
    function Select({value,onChange,label,items,testId,disabled=false,preserveValueText=false}){const selected=items.find(([key])=>String(key)===String(value));const display=name=>typeof name!=='string'||preserveValueText||Object.values(globalThis.__agyLanguages || {}).includes(name)?name:t(name);if(disabled)return h('button',{type:'button',disabled:true,'aria-label':t(label),'data-testid':testId,className:'agy-field pt-field'},h('span',null,display(selected?.[1]||label)),icon('expand_more'));return h(kT,null,h(lT,{asChild:true},h('button',{type:'button','aria-label':t(label),'data-testid':testId,className:'agy-field pt-field'},h('span',{translate:preserveValueText&&selected?.[0]?'no':undefined},display(selected?.[1]||label)),icon('expand_more'))),h(mT,{align:'end',className:'min-w-44 max-h-80 overflow-y-auto'},...items.map(([key,name,tip])=>h(nT,{key,selected:String(key)===String(value),onClick:()=>onChange(key),'data-testid':testId?`${testId}-${key}`:undefined,'data-pt-tip':tip||undefined,translate:preserveValueText&&key?'no':undefined},display(name)))));}
    function CalendarDropdown({value,onChange,options:choices,...props}){const year=String(props['aria-label']||'').toLowerCase().includes('year')||Number(value)>31;return h(Select,{value,onChange:next=>onChange?.({target:{value:String(next)}}),label:year?text('选择年份','Choose year'):text('选择月份','Choose month'),items:choices.filter(option=>!option.disabled).map(option=>[option.value,option.label]),testId:year?'agy-calendar-year':'agy-calendar-month'});}
    function DateRangePicker({start,end,onChange}){const [open,setOpen]=R.useState(false),[calendarReady,setCalendarReady]=R.useState(()=>typeof globalThis.__agyLoadCalendar==='function');R.useEffect(()=>{if(!open||calendarReady||typeof env.ensureCalendarLoaded!=='function')return;let cancelled=false;env.ensureCalendarLoaded().then(ok=>{if(!cancelled&&(ok||typeof globalThis.__agyLoadCalendar==='function'))setCalendarReady(true);}).catch(()=>{});return()=>{cancelled=true;};},[open,calendarReady]);const Calendar=open&&calendarReady?globalThis.__agyLoadCalendar?.().DateRangeCalendar:null,from=start?new Date(start+'T00:00:00'):undefined,to=end?new Date(end+'T00:00:00'):undefined,label=from&&to?`${from.toLocaleDateString(env.options().language)} - ${to.toLocaleDateString(env.options().language)}`:text('选择日期范围','Select date range'),key=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;return h(HC,{open,onOpenChange:setOpen,placement:'bottom-start'},h(IC,{asChild:true},h('button',{type:'button',className:'agy-field pt-field','data-testid':'agy-date-range','aria-label':text('选择日期范围','Select date range')},icon('schedule'),h('span',null,label))),h(JC,{className:'!w-auto p-0 max-w-[calc(100vw-32px)] pt-popover-card','data-testid':'agy-date-range-popup','aria-label':text('日期范围','Date range'),role:'dialog'},Calendar&&h(Calendar,{value:from&&to?{from,to}:undefined,language:env.options().language,Dropdown:CalendarDropdown,Chevron:({orientation})=>icon(orientation==='left'?'chevron_left':'chevron_right'),onComplete:range=>{onChange(key(range.from),key(range.to));setOpen(false);}})));}
    function Tip({label,children}){const id=R.useId();return h(R.Fragment,null,h('span',{'data-tooltip-id':id,tabIndex:0},children),h(Sy,{id},label));}
    function Refresh({onClick,busy,label='刷新数据',testId}){return h(Uy,{variant:'ghost',size:'icon-lg',onClick,disabled:busy,'aria-busy':busy||undefined,tooltip:t(label),'aria-label':t(label),'data-testid':testId,className:'rounded-full border border-border'},icon('refresh',18,{className:busy?'pt-refresh-icon animate-spin':'pt-refresh-icon'}));}
    function Spark({values}){
      const points=values.length>1?values:[values[0]??0,values[0]??0];
      const rawMax=Math.max(0,...points),max=rawMax>0?rawMax:1,line=points.map((value,index)=>`${index/(points.length-1)*300},${34-Math.max(0,value)/max*30}`).join(' ');
      return h('svg',{viewBox:'0 0 300 36',className:'pt-spark',preserveAspectRatio:'none','aria-hidden':true},
        h('polygon',{points:`0,36 ${line} 300,36`,fill:'currentColor',opacity:.08}),
        h('polyline',{points:line,fill:'none',stroke:'currentColor',strokeWidth:1.5,vectorEffect:'non-scaling-stroke'}));
    }
    function formatStepDur(ms){if(!Number.isFinite(ms)||ms<0)return '';if(ms<1000)return `${(Math.max(100,Math.round(ms/100)*100)/1000).toFixed(1)}s`;if(ms<60000)return `${(ms/1000).toFixed(1)}s`;const sec=Math.floor(ms/1000),h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;return h>0?`${h}h ${m}m ${s}s`:`${m}m ${s}s`;}
    function formatClock(ms){if(!Number.isFinite(ms)||ms<0)return '';const sec=Math.floor(ms/1000),h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;return h>0?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;}
    const ORB_SEARCH_RE=/search|read|view|grep|find|list|glob|browse|inspect|resource|fetch|web|doc|wiki|drive|outline|symbol|lookup|query/i;
    const ORB_CONNECT_RE=/subagent|swarm|agent|message|mcp|connect|sync|remote|ssh|quota|account|auth|login/i;
    function resolveProgressOrbMode({status='idle',phase='',phaseDetail='',recentActivity=[]}={}){
      if(status==='error')return 'error';
      if(status==='complete')return 'complete';
      if(status==='stopped')return 'stopped';
      if(status==='canceling')return 'working';
      if(status!=='running')return 'idle';
      if(phase==='waiting')return 'breathing';
      if(phase==='subagent'||phase==='background'||phase==='retrying')return 'connecting';
      if(phase==='streaming')return 'composing';
      if(phase==='tool'){
        const activeCall=Array.isArray(recentActivity)?recentActivity.find(c=>c&&c.status==='running'):null;
        const hint=`${phaseDetail||''} ${activeCall?.label||''} ${activeCall?.groupKey||''}`;
        if(ORB_CONNECT_RE.test(hint))return 'connecting';
        if(ORB_SEARCH_RE.test(hint)||activeCall?.groupKey==='reads'||activeCall?.groupKey==='searches')return 'searching';
        return 'working';
      }
      if(phaseDetail==='waiting-model')return 'connecting';
      return 'solving';
    }
    const ORB_N=128;
    const ORB_SEEDS=(()=>{
      const out=[],ga=Math.PI*(3-Math.sqrt(5)),rings=8,perRing=16;
      for(let i=0;i<ORB_N;i++){
        // 1. Fibonacci uniform sphere (searching / wave base)
        const fy=1-((i+0.5)/ORB_N)*2,fr=Math.sqrt(Math.max(0,1-fy*fy)),fth=ga*i;
        // 2. Latitude-longitude spherical grid (solving)
        const row=Math.floor(i/perRing),col=i%perRing;
        const latPhi=((row+0.8)/(rings+0.6))*Math.PI;
        const latTh=(col/perRing)*Math.PI*2;
        // 3. Harmonic constellation & swarm parameters (working / connecting)
        const hash1=((i*37+13)%97)/97,hash2=((i*53+29)%89)/89,hash3=((i*71+7)%83)/83;
        out.push({
          fx:Math.cos(fth)*fr,fy,fz:Math.sin(fth)*fr,fth,
          row,col,latPhi,latTh,
          h1:hash1,h2:hash2,h3:hash3,
          orbAx:(hash1-0.5)*2.4,orbAy:hash2*Math.PI*2,orbSpd:(hash3>0.5?1:-1)*(0.75+hash1*1.1),
          nodePhi:Math.acos(1-2*((i%26)+0.5)/26),nodeTh:Math.PI*(1+Math.sqrt(5))*(i%26)
        });
      }
      return out;
    })();
    const rot3=(x,y,z,ax,ay)=>{
      const ca=Math.cos(ay),sa=Math.sin(ay),x1=x*ca+z*sa,z1=-x*sa+z*ca;
      const cb=Math.cos(ax),sb=Math.sin(ax),y2=y*cb-z1*sb,z2=y*sb+z1*cb;
      return[x1,y2,z2];
    };
    const orbParticleTarget=(mode,i,t)=>{
      const s=ORB_SEEDS[i];
      if(mode==='complete'||mode==='stopped'||mode==='error'){
        const ang=(i/ORB_N)*Math.PI*2-Math.PI/2;
        const jitter=mode==='error'?(((i*3)%5)-2)*0.045:0;
        const visible=i%3===0;
        const rad=1.02+jitter;
        const [x,y,z]=rot3(Math.cos(ang)*rad,Math.sin(ang)*rad,0,0.12,-0.08);
        return{x,y,z,a:visible?(mode==='stopped'?0.52:0.78):0,r:visible?0.78:0.4};
      }
      if(mode==='idle'){
        const ang=(i/ORB_N)*Math.PI*2;
        const visible=i%4===0;
        return{x:Math.cos(ang)*0.94,y:Math.sin(ang)*0.94,z:0,a:visible?0.42:0,r:0.72};
      }
      if(mode==='breathing'){
        const b=Math.sin(t*1.9);
        const outer=i<84;
        const idx=outer?i:(i-84),cnt=outer?84:44;
        const ang=(idx/cnt)*Math.PI*2+(outer?t*0.22:-t*0.3);
        const rad=outer?(0.98+b*0.07):(0.66-b*0.05);
        const visible=idx%2===0;
        const [x,y,z]=rot3(Math.cos(ang)*rad,Math.sin(ang)*rad,Math.sin(ang*2)*0.06,0.12,Math.sin(t*0.5)*0.12);
        return{x,y,z,a:visible?(outer?0.82:0.42):0,r:outer?0.74:0.6};
      }
      if(mode==='solving'){
        // Dense lat-long spherical dot-matrix globe with alternating row spin & periodic lock
        const lock=Math.sin(t*0.85);
        const rowDir=s.row%2===0?1:-1;
        const twist=Math.max(0,lock)*0.55*rowDir;
        const th=s.latTh+t*0.42*rowDir+twist;
        const sp=Math.sin(s.latPhi),cp=Math.cos(s.latPhi);
        const [x,y,z]=rot3(sp*Math.cos(th),cp,sp*Math.sin(th),0.32,t*0.38);
        return{x,y,z,a:0.84,r:0.72};
      }
      if(mode==='searching'){
        // Dense Fibonacci dot sphere with luminous meridian radar scan sweep
        const [x,y,z]=rot3(s.fx,s.fy,s.fz,0.26,t*0.52);
        const scan=(t*2.1)%(Math.PI*2);
        const ang=(Math.atan2(x,z)+Math.PI*2)%(Math.PI*2);
        let diff=Math.abs(ang-scan);if(diff>Math.PI)diff=Math.PI*2-diff;
        const beam=Math.max(0,1-diff/0.52);
        return{x,y,z,a:0.36+beam*0.64,r:0.62+beam*0.44};
      }
      if(mode==='composing'){
        // Sculpted round silk-wave sphere (polar-tapered harmonic ripple across a perfect sphere)
        const col=i%16,row=Math.floor(i/16);
        const u=(col/16)*Math.PI*2+t*0.42;
        const v=((row+0.6)/8.2)*Math.PI;
        const sp=Math.sin(v),cp=Math.cos(v);
        const ripple=Math.sin(u*2-t*2.8+row*0.65)*0.11*sp;
        const rad=0.98+ripple;
        const [x,y,z]=rot3(sp*Math.cos(u)*rad,cp*rad,sp*Math.sin(u)*rad,0.26,t*0.32);
        const crest=0.5+0.5*Math.sin(u*2-t*2.8+row*0.65);
        return{x,y,z,a:0.32+crest*0.66,r:0.62+crest*0.3};
      }
      if(mode==='working'){
        // Energetic spherical vortex swarm maintaining a crisp round 3D silhouette
        const phi0=Math.acos(Math.max(-1,Math.min(1,s.fy)));
        const flow=t*(0.9+0.55*Math.sin(phi0*2-t*1.2));
        const th=s.fth+flow;
        const phi=Math.max(0.14,Math.min(Math.PI-0.14,phi0+Math.sin(t*1.7+s.h1*6.283)*0.16));
        const sp=Math.sin(phi),cp=Math.cos(phi);
        const rad=0.96+0.06*Math.sin(t*2.4+s.h2*6.283);
        const [x,y,z]=rot3(sp*Math.cos(th)*rad,cp*rad,sp*Math.sin(th)*rad,0.24,t*0.45);
        const pulse=0.5+0.5*Math.sin(t*3.2+s.h3*6.283);
        return{x,y,z,a:0.34+pulse*0.62,r:0.6+pulse*0.34};
      }
      // connecting: 26 bright constellation nodes on sphere shell + faint atmospheric sphere dust
      if(i<26){
        const phi=s.nodePhi+Math.sin(t*(0.24+s.h1*0.3)+s.h2*6.283)*0.22;
        const th=s.nodeTh+t*(0.28+s.h3*0.26);
        const [x,y,z]=rot3(Math.sin(phi)*Math.cos(th),Math.cos(phi),Math.sin(phi)*Math.sin(th),0.22,t*0.22);
        return{x,y,z,a:0.94,r:0.86};
      }
      const [x,y,z]=rot3(s.fx*0.96,s.fy*0.96,s.fz*0.96,0.22,t*0.26);
      return{x,y,z,a:0.2,r:0.52};
    };
    const isOrbDark=el=>Boolean(el?.closest?.('.dark')||(typeof document!=='undefined'&&document?.documentElement?.classList?.contains?.('dark')));
    const drawMorphOrb=(ctx,size,particles,channels,t,isDark,tiltX=0,tiltY=0)=>{
      const cx=size/2,cy=size/2,R=size*0.39,fov=3.4,unit=size/44;
      const mono=isDark?[244,244,246]:[24,24,27];
      const rgba=a=>`rgba(${mono[0]},${mono[1]},${mono[2]},${Math.max(0,Math.min(1,a)).toFixed(3)})`;
      ctx.clearRect(0,0,size,size);
      const proj=(x,y,z)=>{
        const [rx,ry,rz]=tiltX||tiltY?rot3(x,y,z,tiltX,tiltY):[x,y,z];
        const s=fov/(fov-rz);
        return{sx:cx+rx*R*s,sy:cy+ry*R*s,z:rz,s,d:(rz+1)*0.5};
      };
      const projected=new Array(particles.length);
      for(let i=0;i<particles.length;i++){
        const p=particles[i];
        projected[i]={...proj(p.x,p.y,p.z),a:p.a,r:p.r,i};
      }
      // Subtle constellation edges when connecting channel is active
      if(channels.edge>0.01){
        ctx.lineWidth=Math.max(0.55,unit*0.6);
        const nodeCount=Math.min(26,particles.length);
        const activeEdges=[];
        for(let i=0;i<nodeCount;i++){
          const a0=particles[i],pa=projected[i];
          for(let j=i+1;j<nodeCount;j++){
            const b0=particles[j];
            const dist=Math.hypot(a0.x-b0.x,a0.y-b0.y,a0.z-b0.z);
            if(dist<0.95){
              const pb=projected[j];
              const fade=(1-dist/0.95)*(0.2+0.8*((pa.d+pb.d)*0.5))*channels.edge;
              ctx.strokeStyle=rgba(fade*(isDark?0.46:0.36));
              ctx.beginPath();ctx.moveTo(pa.sx,pa.sy);ctx.lineTo(pb.sx,pb.sy);ctx.stroke();
              if(activeEdges.length<4&&fade>0.22)activeEdges.push([pa,pb]);
            }
          }
        }
        for(let k=0;k<activeEdges.length;k++){
          const [pa,pb]=activeEdges[k],u=(t*0.85+k*0.33)%1;
          ctx.fillStyle=rgba(0.9*channels.edge);
          ctx.beginPath();ctx.arc(pa.sx+(pb.sx-pa.sx)*u,pa.sy+(pb.sy-pa.sy)*u,Math.max(0.75,unit*0.95),0,Math.PI*2);ctx.fill();
        }
      }
      // Sort back-to-front for crisp 3D depth shading
      projected.sort((a,b)=>a.z-b.z);
      for(const p of projected){
        if(p.a<0.015)continue;
        const depthAlpha=p.a*(0.16+0.84*Math.pow(p.d,1.15));
        ctx.fillStyle=rgba(depthAlpha*(isDark?0.96:0.88));
        ctx.beginPath();
        ctx.arc(p.sx,p.sy,Math.max(0.45,p.r*unit*p.s),0,Math.PI*2);
        ctx.fill();
      }
      // Smoothly cross-faded terminal center marks (complete / stopped / error)
      if(channels.check>0.02||channels.stop>0.02||channels.err>0.02){
        ctx.save();
        ctx.lineCap='round';ctx.lineJoin='round';
        ctx.lineWidth=Math.max(1.65,size*0.042);
        if(channels.check>0.02){
          ctx.strokeStyle=rgba(0.88*channels.check);
          ctx.beginPath();
          ctx.moveTo(cx-size*0.12,cy+size*0.01);
          ctx.lineTo(cx-size*0.03,cy+size*0.1);
          ctx.lineTo(cx+size*0.13,cy-size*0.09);
          ctx.stroke();
        }
        if(channels.stop>0.02){
          ctx.fillStyle=rgba(0.68*channels.stop);
          const sq=size*0.15;
          ctx.beginPath();
          if(ctx.roundRect)ctx.roundRect(cx-sq/2,cy-sq/2,sq,sq,size*0.032);
          else ctx.rect(cx-sq/2,cy-sq/2,sq,sq);
          ctx.fill();
        }
        if(channels.err>0.02){
          ctx.strokeStyle=rgba(0.88*channels.err);
          ctx.fillStyle=rgba(0.88*channels.err);
          ctx.beginPath();ctx.moveTo(cx,cy-size*0.12);ctx.lineTo(cx,cy+size*0.03);ctx.stroke();
          ctx.beginPath();ctx.arc(cx,cy+size*0.11,Math.max(1.1,size*0.026),0,Math.PI*2);ctx.fill();
        }
        ctx.restore();
      }
    };
    const makeInitialOrbState=mode=>{
      const t=1.2;
      const particles=Array.from({length:ORB_N},(_,i)=>orbParticleTarget(mode,i,t));
      const channels={edge:mode==='connecting'?1:0,check:mode==='complete'?1:0,stop:mode==='stopped'?1:0,err:mode==='error'?1:0};
      return{mode,particles,channels,t,tiltX:0,tiltY:0,targetX:0,targetY:0,wake:null};
    };
    function ProgressOrb({percent=null,status='idle',phase='',phaseDetail='',recentActivity=[],warning=false,size=40,forceAnimate=false}){
      const mode=resolveProgressOrbMode({status,phase,phaseDetail,recentActivity});
      const wrapRef=R.useRef?R.useRef(null):{current:null};
      const canvasRef=R.useRef?R.useRef(null):{current:null};
      const stateRef=R.useRef?R.useRef(null):{current:null};
      if(!stateRef.current)stateRef.current=makeInitialOrbState(mode);
      const prevMode=stateRef.current.mode;
      stateRef.current.mode=mode;
      const isAnimated=forceAnimate||mode==='solving'||mode==='searching'||mode==='working'||mode==='composing'||mode==='connecting'||mode==='breathing';
      stateRef.current.isAnimated=isAnimated;
      const modeTip=mode==='solving'?text('思考推演','Solving')
        :mode==='searching'?text('检索查阅','Searching')
        :mode==='working'?text('工具执行','Working')
        :mode==='composing'?text('生成回复','Composing')
        :mode==='connecting'?text('协作连接','Connecting')
        :mode==='breathing'?text('等待确认','Waiting')
        :mode==='complete'?text('已完成','Complete')
        :mode==='stopped'?text('已停止','Stopped')
        :mode==='error'?text('执行异常','Error')
        :text('空闲待命','Idle');
      const tipText=percent==null?modeTip:`${modeTip} ${percent}%`;
      if(R.useEffect){
        R.useEffect(()=>{
          const canvas=canvasRef.current,wrap=wrapRef.current;
          if(!canvas||!wrap||typeof canvas.getContext!=='function')return;
          const ctx=canvas.getContext('2d');
          if(!ctx)return;
          const dpr=Math.min(3,Math.max(2,Number(globalThis.devicePixelRatio)||2));
          const px=Math.round(size*dpr);
          if(canvas.width!==px||canvas.height!==px){canvas.width=px;canvas.height=px;}
          // Enabled 3D ProgressOrb animates smoothly even when OS prefers-reduced-motion is enabled (Issue #215; users have a dedicated progressOrb toggle from #205),
          // while pausing completely when the window is hidden or unfocused to save CPU/GPU (PR #162).
          const inForeground=()=>!document.hidden&&document.hasFocus?.()!==false;
          let cancelNextFrame=null,lastMs=0,stopped=false;
          const drawNow=()=>{
            const st=stateRef.current;
            ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
            drawMorphOrb(ctx,size,st.particles,st.channels,st.t,isOrbDark(wrap),st.tiltX,st.tiltY);
            ctx.restore();
          };
          const snapToTarget=()=>{
            const st=stateRef.current;
            for(let i=0;i<ORB_N;i++)st.particles[i]=orbParticleTarget(st.mode,i,st.t);
            st.channels.edge=st.mode==='connecting'?1:0;
            st.channels.check=st.mode==='complete'?1:0;
            st.channels.stop=st.mode==='stopped'?1:0;
            st.channels.err=st.mode==='error'?1:0;
            drawNow();
          };
          const pause=()=>{
            cancelNextFrame?.();
            cancelNextFrame=null;
            lastMs=0;
          };
          const step=now=>{
            cancelNextFrame=null;
            if(stopped)return;
            if(!inForeground()){pause();return;}
            const dt=lastMs?Math.min(0.05,Math.max(0.001,(now-lastMs)/1000)):0.016;
            lastMs=now;
            const st=stateRef.current;
            if(st.isAnimated)st.t+=dt;
            const k=1-Math.exp(-dt*6.2);
            st.tiltX+=(st.targetX-st.tiltX)*Math.min(1,dt*10);
            st.tiltY+=(st.targetY-st.tiltY)*Math.min(1,dt*10);
            let maxDelta=0;
            for(let i=0;i<ORB_N;i++){
              const p=st.particles[i],tg=orbParticleTarget(st.mode,i,st.t);
              const dx=tg.x-p.x,dy=tg.y-p.y,dz=tg.z-p.z,da=tg.a-p.a,dr=tg.r-p.r;
              p.x+=dx*k;p.y+=dy*k;p.z+=dz*k;p.a+=da*k;p.r+=dr*k;
              const d=Math.abs(dx)+Math.abs(dy)+Math.abs(dz)+Math.abs(da);
              if(d>maxDelta)maxDelta=d;
            }
            const chTargets={edge:st.mode==='connecting'?1:0,check:st.mode==='complete'?1:0,stop:st.mode==='stopped'?1:0,err:st.mode==='error'?1:0};
            for(const key of ['edge','check','stop','err']){
              const diff=chTargets[key]-st.channels[key];
              st.channels[key]+=diff*k;
              if(Math.abs(diff)>maxDelta)maxDelta=Math.abs(diff);
            }
            drawNow();
            if(!st.isAnimated&&maxDelta<0.004&&Math.abs(st.tiltX)<0.002&&Math.abs(st.tiltY)<0.002){
              snapToTarget();
              lastMs=0;return;
            }
            requestNextFrame();
          };
          const requestNextFrame=()=>{
            if(env.motion?.active){
              cancelNextFrame=env.motion.requestFrame(step);
            }else{
              const id=globalThis.requestAnimationFrame(step);
              cancelNextFrame=()=>globalThis.cancelAnimationFrame?.(id);
            }
          };
          const wake=()=>{
            if(stopped)return;
            if(!inForeground()){pause();return;}
            if(typeof globalThis.requestAnimationFrame!=='function'){
              pause();
              const st=stateRef.current;
              st.tiltX=st.tiltY=st.targetX=st.targetY=0;
              snapToTarget();
              return;
            }
            if(!cancelNextFrame)requestNextFrame();
          };
          stateRef.current.wake=wake;
          if(stateRef.current.isAnimated&&inForeground())wake();
          else snapToTarget();
          document.addEventListener?.('visibilitychange',wake);
          globalThis.window?.addEventListener?.('focus',wake);
          globalThis.window?.addEventListener?.('blur',wake);
          return()=>{
            stopped=true;
            stateRef.current.wake=null;
            pause();
            document.removeEventListener?.('visibilitychange',wake);
            globalThis.window?.removeEventListener?.('focus',wake);
            globalThis.window?.removeEventListener?.('blur',wake);
          };
        },[size]);
        R.useEffect(()=>{
          if(!isAnimated){
            stateRef.current.targetX=0;
            stateRef.current.targetY=0;
          }
          if(prevMode!==mode||isAnimated)stateRef.current.wake?.();
        },[mode,isAnimated]);
      }
      const onPointerMove=e=>{
        const rect=wrapRef.current?.getBoundingClientRect?.();
        if(!rect||!rect.width||!rect.height)return;
        const nx=((e.clientX-rect.left)/rect.width)*2-1;
        const ny=((e.clientY-rect.top)/rect.height)*2-1;
        stateRef.current.targetY=nx*0.28;
        stateRef.current.targetX=-ny*0.28;
      };
      const onPointerLeave=()=>{stateRef.current.targetX=0;stateRef.current.targetY=0;};
      return h('div',{
        ref:wrapRef,
        className:'pt-progress-orb',
        'data-testid':'agy-progress-orb',
        'data-orb-mode':mode,
        role:percent==null?'img':'progressbar',
        'aria-label':`${t('任务进度')} ${tipText}`,
        'aria-valuenow':percent??undefined,
        'aria-valuemin':percent==null?undefined:0,
        'aria-valuemax':percent==null?undefined:100,
        onPointerMove:isAnimated?onPointerMove:undefined,
        onPointerLeave,
        style:{width:size,height:size,color:'var(--foreground)'}
      },h('canvas',{ref:canvasRef,'aria-hidden':true}));
    }
    const DOT_PROGRESS_COUNT=20;
    const renderDotProgress=(percent,barState)=>{
      const p=Math.max(0,Math.min(100,Number(percent)||0));
      const dots=[];
      for(let i=0;i<DOT_PROGRESS_COUNT;i++){
        const filled=p===100||(p>0&&((i+0.5)/DOT_PROGRESS_COUNT)*100<=p);
        dots.push(h('span',{key:i,className:'pt-dot-progress-pip','data-filled':filled?'true':'false','aria-hidden':true}));
      }
      return h('div',{
        className:'pt-dot-progress',
        'data-testid':'agy-progress-bar',
        'data-state':barState,
        role:'progressbar',
        'aria-label':`${t('任务进度')} ${p}%`,
        'aria-valuenow':p,
        'aria-valuemin':0,
        'aria-valuemax':100
      },
        p>0&&h('span',{className:'pt-dot-progress-fill','data-full':p===100?'true':undefined,style:{width:`${p}%`},'aria-hidden':true},
          p<100&&h('span',{className:'pt-dot-progress-edge','aria-hidden':true})),
        h('span',{className:'pt-dot-progress-dots','aria-hidden':true},...dots));
    };
    const QUICK_TABS=['overview','requests','errors','quota','pricing','settings'];
    const SETTINGS_CATS=['general','beams','features','accounts','system','beta'];
    const savedUiKeys=new Map();
    const readSavedUiKey=(key,validList,fallback)=>{
      if(savedUiKeys.has(key)){
        const mem=savedUiKeys.get(key);
        if(validList.includes(mem))return mem;
      }
      try{
        const stored=globalThis.localStorage?.getItem?.(key);
        if(stored&&validList.includes(stored)){
          savedUiKeys.set(key,stored);
          return stored;
        }
      }catch{}
      return fallback;
    };
    const writeSavedUiKey=(key,val)=>{
      const clean=String(val||'');
      savedUiKeys.set(key,clean);
      try{globalThis.localStorage?.setItem?.(key,clean);}catch{}
    };
    const readOvOpen=(id,fallback=true)=>{try{const v=globalThis.localStorage?.getItem?.(`agy-powertools:ov-open:${id}`);return v==null?fallback:v!=='0';}catch{return fallback;}};
    const writeOvOpen=(id,open)=>{try{globalThis.localStorage?.setItem?.(`agy-powertools:ov-open:${id}`,open?'1':'0');}catch{}};
    const QUICK_BADGE_MUTE_KEY='agy-powertools:qp-badge-muted';
    const QUICK_BADGE_ACK_KEY='agy-powertools:qp-badge-ack';
    const readQuickBadgeStore=(k,fallback='')=>{try{const v=globalThis.localStorage?.getItem?.(k);return v==null?fallback:v;}catch{return fallback;}};
    const writeQuickBadgeStore=(k,v)=>{try{if(v)globalThis.localStorage?.setItem?.(k,v);else globalThis.localStorage?.removeItem?.(k);}catch{}};
    let quickBadgeRev=0,quickBadgeMuted=readQuickBadgeStore(QUICK_BADGE_MUTE_KEY)==='1',quickBadgeAck=readQuickBadgeStore(QUICK_BADGE_ACK_KEY,'');
    const quickBadgeSubs=new Set();
    const emitQuickBadge=()=>{quickBadgeRev++;for(const fn of quickBadgeSubs)fn();};
    const useQuickBadgePrefs=()=>R.useSyncExternalStore(fn=>{quickBadgeSubs.add(fn);return()=>quickBadgeSubs.delete(fn);},()=>quickBadgeRev);
    const setQuickBadgeMuted=muted=>{quickBadgeMuted=Boolean(muted);writeQuickBadgeStore(QUICK_BADGE_MUTE_KEY,quickBadgeMuted?'1':'');emitQuickBadge();};
    const setQuickBadgeAck=key=>{quickBadgeAck=String(key||'');writeQuickBadgeStore(QUICK_BADGE_ACK_KEY,quickBadgeAck);emitQuickBadge();};
    const renderOverviewSection=({testId,toggleTestId,title,badge,badgeTone,open,onToggle,action,feedback,extraProps={},bodyClass='pt-ov-body',children})=>{
      const toggle=h('button',{type:'button',className:'pt-ov-toggle','aria-expanded':open,'data-testid':toggleTestId,onClick:onToggle},
        h('span',{className:'pt-ov-title'},title),
        badge!=null&&badge!==''&&h('span',{className:'pt-ov-badge','data-tone':badgeTone||undefined},badge),
        icon('chevron_right',16,{className:'pt-ov-chev','aria-hidden':true}));
      return h('section',{'data-testid':testId,className:'pt-ov-sec',...extraProps},
        action?h('div',{className:'pt-ov-header'},toggle,action):toggle,
        feedback,open&&h('div',{className:bodyClass},...children));
    };
    function Progress(){
      useData();
      const data=env.currentState?env.currentState():env.state();
      const opts=env.options?.()||{};
      const [nowMs,setNowMs]=R.useState?R.useState(()=>Date.now()):[Date.now(),()=>{}];
      const [open,setOpen]=R.useState?R.useState(()=>readOvOpen('progress',true)):[true,()=>{}];
      const [trailOpen,setTrailOpen]=R.useState?R.useState(false):[false,()=>{}];
      const p=data?.progress||{};
      const tasks=p.stale?[]:p.tasks||[];
      const done=tasks.filter(task=>task.status==='complete').length;
      const status=p.status||(tasks.length&&done===tasks.length?'complete':'idle');
      const isLive=status==='running'||status==='canceling';
      if(R.useEffect){
        R.useEffect(()=>{if(!isLive)return;const timer=setInterval(()=>setNowMs(Date.now()),1000);return()=>clearInterval(timer);},[isLive]);
      }
      if(!data||!opts.progress)return null;
      const percent=tasks.length?Math.round(done/tasks.length*100):null;
      const liveElapsedMs=isLive&&Number.isFinite(p.startedAtMs)?Math.max(p.elapsedMs||0,nowMs-p.startedAtMs):p.elapsedMs;
      const elapsedText=formatClock(liveElapsedMs);
      const phaseElapsedMs=isLive&&Number.isFinite(p.phaseStartedAtMs)
        ?Math.max(p.phaseElapsedMs||0,nowMs-p.phaseStartedAtMs):p.phaseElapsedMs;
      const waitSec=Number.isFinite(phaseElapsedMs)?Math.floor(phaseElapsedMs/1000):0;
      const retryReason=p.retrySummary?text(p.retrySummary.zh,p.retrySummary.en):'';
      const stateLabel=status==='stopped'?text('已停止','Stopped'):status==='canceling'?text('正在停止','Stopping'):t(status==='running'?'进行中':status==='error'?'错误':status==='complete'?'已完成':'等待任务');
      const phaseText=status==='running'&&p.phase?(
        p.phase==='subagent'?(p.activeSubagentCount>1?text(`子智能体运行中（${p.activeSubagentCount} 个）`,`Subagents running (${p.activeSubagentCount})`):text(`子智能体运行中${p.phaseDetail?`：${p.phaseDetail}`:''}`,`Subagent running${p.phaseDetail?`: ${p.phaseDetail}`:''}`))
          :p.phase==='background'?text('等待后台任务完成','Waiting for background tasks')
          :p.phase==='waiting'?text(`等待操作确认${p.phaseDetail?`：${p.phaseDetail}`:''}`,`Waiting for approval${p.phaseDetail?`: ${p.phaseDetail}`:''}`)
          :p.phase==='retrying'?text(`正在重试${p.retryCount>0?`（第 ${p.retryCount} 次）`:''}`,`Retrying${p.retryCount>0?` (#${p.retryCount})`:''}`)
          :p.phase==='tool'?text(`正在执行：${p.phaseDetail||'工具'}`,`Running: ${p.phaseDetail||'tool'}`)
          :p.phase==='streaming'?text('正在生成回复','Generating response')
          :p.phaseDetail==='thinking'?text(`正在思考${waitSec>=3?` (${waitSec}s)`:''}`,`Thinking${waitSec>=3?` (${waitSec}s)`:''}`)
          :p.phaseDetail==='waiting-model'?text(`等待模型响应${waitSec>=3?` (${waitSec}s)`:''}`,`Waiting for model${waitSec>=3?` (${waitSec}s)`:''}`)
          :text(`思考与响应中${waitSec>=3?` (${waitSec}s)`:''}`,`Thinking${waitSec>=3?` (${waitSec}s)`:''}`)
      ):'';
      const liveSilentMs=isLive&&(p.phase==='streaming'||p.phase==='thinking')&&Number.isFinite(p.silentSinceMs)
        ?Math.max(p.silentMs||0,nowMs-p.silentSinceMs)
        :(isLive&&(p.phase==='streaming'||p.phase==='thinking')&&Number.isFinite(p.silentMs)?p.silentMs:null);
      const isStallSuspected=status==='running'&&p.phase!=='retrying'&&Number.isFinite(liveSilentMs)&&liveSilentMs>=90000;
      const isWarning=status==='running'&&(p.phase==='waiting'||p.phase==='retrying'||isStallSuspected);
      const current=(!p.stale&&(p.current||p.title))||tasks.find(task=>task.status==='running')?.title||tasks.find(task=>task.status!=='complete')?.title;
      const headline=phaseText||current||stateLabel;
      const retryTip=typeof p.retryError==='string'?p.retryError.trim():'';
      const titleTip=retryTip&&retryTip!==String(headline||'').trim()?retryTip:undefined;
      const stallSubText=isStallSuspected?`${text('疑似静默断流','Possible stream stall')} (${formatClock(liveSilentMs)})`:'';
      const stallTip=isStallSuspected?text('超过 90 秒未检测到新输出或步骤推进，可能是长思考或上游代理静默断流；插件不会自动中断原生请求，可按需手动停止重试。','No new output or progress for over 90 seconds. The model may still be thinking, or the connection may have dropped. Powertools won’t cancel the request automatically. You can stop it and try again.'):'';
      const focusText=status==='running'&&typeof p.focus==='string'?p.focus.trim():'';
      const showFocusSub=Boolean(focusText&&focusText!==String(headline||'').trim());
      const subText=status==='running'&&p.phase==='retrying'&&retryReason
        ?retryReason
        :(stallSubText||(showFocusSub?focusText:''));
      const subTip=status==='running'&&p.phase==='retrying'&&retryReason
        ?(p.retryError||subText)
        :(stallTip||(showFocusSub?focusText:subText));
      const shortLive=p.phase==='waiting'?text('等待确认','Approval'):p.phase==='retrying'?text('重试中','Retrying'):isStallSuspected?text('疑似断流','Possible stall'):p.phase==='subagent'?text('子智能体','Subagent'):p.phase==='background'?text('后台任务','Background'):stateLabel;
      const badgeTone=isWarning?'warning':isLive?'active':status==='error'?'critical':undefined;
      const badge=open
        ?(tasks.length>0?`${done}/${tasks.length}`:'')
        :(tasks.length>0?`${done}/${tasks.length}`:(elapsedText?`${shortLive} ${elapsedText}`:shortLive));
      const barState=isWarning?'warning':isLive?'running':status==='error'?'error':status==='stopped'?'stopped':(status==='complete'&&percent===100?'complete':'running');
      const hasTrail=Boolean(p.recentActivity?.length>0);
      const collapseTrail=hasTrail;
      const showTrail=hasTrail&&(!collapseTrail||trailOpen);
      const toolCountDisplay=p.toolCount>0?p.toolCount:(collapseTrail?p.recentActivity.length:0);
      const renderTrail=()=>h('div',{'data-testid':'agy-progress-activity',className:'pt-trail'},...p.recentActivity.map(call=>{
        const dur=call.status==='running'?text('执行中','Running'):(formatStepDur(call.durationMs)||'');
        return h('div',{key:call.id,className:'pt-trail-node','data-status':call.status,'data-pt-tip':call.detail||call.label,'data-pt-tip-mono':call.detail?'true':undefined,'data-pt-tip-place':'left'},
          h('span',{className:'pt-trail-dot-wrap','aria-hidden':true},h('span',{className:'pt-trail-dot'})),
          h('span',{className:'pt-trail-label'},call.label),
          dur&&h('span',{className:'pt-trail-dur'},dur));
      }));
      const showOrb=opts.progressOrb!==false;
      return renderOverviewSection({
        testId:'agy-progress-panel',
        toggleTestId:'agy-progress-toggle',
        title:t('任务进度'),
        badge,
        badgeTone,
        open,
        onToggle:()=>{setOpen(prev=>{const next=!prev;writeOvOpen('progress',next);return next;});},
        extraProps:{'data-conversation-id':data.conversationId},
        children:[
          h('div',{className:'pt-progress-top'},
            h('div',{className:'pt-progress-header','data-no-orb':showOrb?undefined:'true'},
              showOrb&&h(ProgressOrb,{status,phase:p.phase,phaseDetail:p.phaseDetail,recentActivity:p.recentActivity,warning:isWarning,size:40}),
              h('div',{className:'pt-progress-heading'},
                h('div',{className:'pt-progress-title','data-phase':phaseText?p.phase:undefined,'data-testid':phaseText?'agy-progress-phase':undefined,'data-pt-tip':titleTip,'data-pt-tip-place':titleTip?'left':undefined},headline),
                subText&&h('div',{className:'pt-progress-sub','data-testid':isStallSuspected?'agy-progress-stall-hint':undefined,style:isStallSuspected?{color:'var(--warning)'}:undefined,'data-pt-tip':subTip,'data-pt-tip-place':'left'},subText)),
              percent!=null&&h('span',{className:'pt-progress-pct','data-testid':'agy-progress-pct'},`${percent}%`)),
            percent!=null&&renderDotProgress(percent,barState)),
          tasks.length>0&&h('div',{className:'pt-task-list'},...tasks.map((task,index)=>{
            const isPausedTask=task.status==='running'&&!isLive;
            const taskIcon=task.status==='complete'
              ?icon('check_circle',14,{style:{color:'var(--muted-foreground)'}})
              :task.status==='running'
                ?(isLive
                  ?icon('progress_activity',14,{className:'animate-spin',style:{color:'var(--foreground)'}})
                  :icon('pause',14,{style:{color:'var(--muted-foreground)'}}))
                :task.status==='failed'
                  ?icon('error',14,{style:{color:'var(--error)'}})
                  :task.status==='skipped'
                    ?icon('block',14,{style:{color:'var(--muted-foreground)',opacity:0.65}})
                    :icon('circle',14,{style:{color:'var(--muted-foreground)',opacity:0.72}});
            return h('div',{key:index,className:'pt-task','data-status':task.status,'data-paused':isPausedTask?'true':undefined},taskIcon,h('span',{className:'pt-task-label','data-pt-tip':task.title,'data-pt-tip-place':'left'},task.title));
          })),
          !collapseTrail&&showTrail&&renderTrail(),
          (toolCountDisplay>0||elapsedText)&&h('div',{className:'pt-progress-foot'},
            collapseTrail
              ?h('button',{type:'button',className:'pt-progress-tools-btn','data-testid':'agy-progress-tools-toggle','aria-expanded':trailOpen,onClick:()=>setTrailOpen(v=>!v)},
                h('span',null,`${t('工具调用')} ${toolCountDisplay}`),
                icon('chevron_right',14,{className:'pt-progress-tools-chev','aria-hidden':true}))
              :(toolCountDisplay>0&&h('span',null,`${t('工具调用')} ${toolCountDisplay}`)),
            elapsedText&&h('span',{'data-testid':'agy-progress-elapsed',className:'tabular-nums',style:{marginLeft:'auto'}},text('用时 ','Elapsed ')+elapsedText)),
          collapseTrail&&showTrail&&renderTrail()
        ]
      });
    }
    const readBucketFraction=b=>{const raw=b?.remaining?.case==='remainingFraction'?b.remaining.value:b?.remainingFraction;return typeof raw==='number'&&Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):null;};
    const readBucketResetMs=(b,frac=readBucketFraction(b))=>{if(frac!=null&&frac>=1&&b?.description==='')return null;return D?.timestampToMs?D.timestampToMs(b?.resetTime??b?.resetTimeMs):(Number.isFinite(b?.resetTimeMs)?b.resetTimeMs:(b?.resetTime?.seconds!=null?Number(b.resetTime.seconds)*1000+Math.floor((Number(b.resetTime.nanos)||0)/1e6):null));};
    const readWeeklyPace=(b,now=Date.now())=>{
      const fn=globalThis.__agyQuota?.weeklyPaceSummary||globalThis.__agyAccounts?.weeklyPaceSummary;
      return typeof fn==='function'?fn(b,now):null;
    };
    const normalizeLiveGroups=rawGroups=>(Array.isArray(rawGroups)?rawGroups:[]).filter(g=>g&&typeof g==='object').map(g=>({
      displayName:typeof g.displayName==='string'?g.displayName:'',
      buckets:(Array.isArray(g.buckets)?g.buckets:[]).filter(b=>b&&b.disabled!==true).map(b=>{
        const remainingFraction=readBucketFraction(b);
        return{bucketId:String(b.bucketId||''),window:b.window==='weekly'||/weekly/i.test(b.bucketId||'')?'weekly':'5h',remainingFraction,resetTimeMs:readBucketResetMs(b,remainingFraction)};
      })
    }));
    const resolveEffectiveActiveAccount=(store,cap,{fallbackFirst=false}={})=>{
      const accounts=Array.isArray(store?.accounts)?store.accounts:emptyRows;
      const capEmail=String(cap?.email||'').trim().toLowerCase();
      const capMatched=capEmail?accounts.find(a=>String(a?.email||'').trim().toLowerCase()===capEmail)||null:null;
      const stored=!capEmail&&!store?.switchPending?accounts.find(a=>a.id===store?.activeId)||null:null;
      const active=capMatched||stored||(!capEmail&&!store?.switchPending&&fallbackFirst?accounts[0]||null:null);
      return{accounts,capEmail,capMatched,active};
    };
    const windowCredentialMismatch=(store,capEmail)=>{
      const mismatch=store?.credentialMismatch;
      if(!mismatch)return null;
      const uiEmail=String(mismatch.uiEmail||'').trim().toLowerCase();
      if(capEmail)return !uiEmail||uiEmail===capEmail?mismatch:null;
      return mismatch.afterSwitch?mismatch:null;
    };
    const isAccountPrivacy=()=>Boolean(env.options?.()?.accountPrivacyMode);
    const maskAccountEmail=raw=>{
      const clean=String(raw||'').trim();
      if(!clean)return '';
      const at=clean.indexOf('@');
      if(at<=0)return clean.length<=2?'***':`${clean.slice(0,2)}***`;
      const local=clean.slice(0,at),domain=clean.slice(at+1);
      const maskedLocal=local.length>=3?`${local.slice(0,2)}***`:local.length===2?`${local[0]}***`:'***';
      return domain?`${maskedLocal}@${domain}`:maskedLocal;
    };
    const shownAccountEmail=(raw,masked=isAccountPrivacy())=>masked?maskAccountEmail(raw):String(raw||'');
    const credentialMismatchBannerText=(store,mismatch)=>{
      if(!mismatch)return '';
      const masked=isAccountPrivacy();
      if(mismatch.afterSwitch&&mismatch.targetEmail){
        const targetLabel=shownAccountEmail(mismatch.targetEmail,masked);
        if(mismatch.quarantined){
          return `${text('目标账号的凭据登录到了其他账号，已自动隔离。请移除目标账号，或通过“添加账号”重新登录。','Powertools automatically quarantined the saved credentials because they matched a different account. Remove the selected account or click "Add account" to sign in again.')} (${targetLabel})`;
        }
        const reason=String(mismatch.reason||'').trim();
        if(reason==='credential-writers-still-running'){
          return `${text('上次切号已中止：检测到外部凭据进程（如 agy CLI 或其他编辑器插件拉起的 language_server）仍在运行，请关闭后重试','Powertools stopped the account switch because another process may update your credentials. Close the process (for example, the agy CLI or another editor’s language_server) and try again.')} (${targetLabel})`;
        }
        if(reason==='profile-cleanup-failed'){
          return `${text('上次切号未生效：配置文件（app_storage.json 或凭据作用域缓存）被其他进程占用锁定，请关闭占用程序后重试','Powertools could not switch accounts because another process locked app_storage.json or the credential scope files. Close the application using those files and try again.')} (${targetLabel})`;
        }
        if(reason==='elevated-process-running'){
          return `${text('上次切号已中止：存在以管理员权限运行的客户端或 language_server 进程无法自动关闭，请手动退出后重试','Powertools could not close Antigravity or language_server because it was running as Administrator. Close it manually and try switching accounts again.')} (${targetLabel})`;
        }
        if(reason==='credential-readback-mismatch'){
          return `${text('上次切号未生效：系统凭据写入后立即校验不一致（可能被外部 CLI 或第三方工具覆写），请关闭相关工具后重试','Powertools could not verify the credentials it just saved. Another tool may have overwritten them. Close any tools that manage these credentials and try again.')} (${targetLabel})`;
        }
        return `${text('上次切号未生效，当前登录与目标账号不一致，请检查当前登录后重试','The account switch failed. You’re still signed in to a different account. Check which account is active and try again.')} (${targetLabel})`;
      }
      const ownerEmail=String(mismatch.credentialEmail||'').trim().toLowerCase();
      const owner=store?.accounts?.find(a=>String(a.email||'').trim().toLowerCase()===ownerEmail);
      const ownerName=owner?displayAccountName(owner,masked):'';
      const shownOwnerMail=shownAccountEmail(owner?.email||ownerEmail,masked);
      const label=ownerName&&ownerName.toLowerCase()!==ownerEmail&&ownerName.toLowerCase()!==shownOwnerMail.toLowerCase()?`${ownerName} (${shownOwnerMail})`:shownOwnerMail;
      if(label&&ownerEmail!==String(mismatch.uiEmail||'').trim().toLowerCase()){
        return text(`系统凭据属于 ${label}。当前窗口的账号未通过校验，实时额度已暂停。`,`System credentials belong to ${label}. The window account could not be verified. Live quota is paused.`);
      }
      return text('当前窗口的账号未通过凭据校验，实时额度已暂停。','The window account could not be verified. Live quota is paused.');
    };
    const fuseActiveAccount=(acct,isActive,liveGroups,capEmail,capTier=null)=>{
      if(!acct||!isActive)return acct;
      const acctEmail=String(acct.email||'').trim().toLowerCase(),liveEmail=String(capEmail||'').trim().toLowerCase();
      if(liveEmail&&acctEmail&&liveEmail!==acctEmail)return acct;
      const hasLiveGroups=Array.isArray(liveGroups)&&liveGroups.length>0;
      const prevTier=acct.tier||{};
      const capHasIdOrName=Boolean(capTier&&(capTier.id||capTier.name));
      const capHasEnrichment=Boolean(capTier&&(capTier.upgradeSubscriptionText||capTier.upgradeSubscriptionUri||capTier.multiplier));
      const prevHasIdOrName=Boolean(prevTier.id||prevTier.name);
      const tierIdentityChanged=capHasIdOrName&&(
        !prevHasIdOrName
        ||(Boolean(capTier.id)&&Boolean(prevTier.id)&&capTier.id!==prevTier.id)
        ||(Boolean(capTier.name)&&Boolean(prevTier.name)&&capTier.name!==prevTier.name)
      );
      const useCapTier=Boolean(capTier&&(capHasEnrichment||tierIdentityChanged));
      const nextTier=useCapTier
        ?{
            ...capTier,
            ...(!capTier.id&&prevTier.id&&!tierIdentityChanged?{id:prevTier.id}:{}),
            ...(!capTier.name&&prevTier.name&&!tierIdentityChanged?{name:prevTier.name}:{})
          }
        :acct.tier;
      if(!hasLiveGroups&&nextTier===acct.tier)return acct;
      return{...acct,...(hasLiveGroups?{groups:liveGroups}:{}),...(nextTier!==acct.tier?{tier:nextTier}:{})};
    };
    let geminiIconSeq=0;
    const OFFICIAL_GEMINI_ICON_URL='https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/192px.svg';
    const resolveOfficialGeminiIconSrc=()=>{
      try{
        const live=typeof document!=='undefined'?document.querySelector?.('[data-testid="model-selector-icon"][src*="gemini"]')?.getAttribute?.('src'):'';
        if(live&&/^https:\/\/www\.gstatic\.com\/images\/branding\/productlogos\/gemini/i.test(live))return live;
      }catch{}
      return OFFICIAL_GEMINI_ICON_URL;
    };
    const GeminiSparkleIcon=({size=14}={})=>{
      const [fallback,setFallback]=R.useState?R.useState(false):[false,()=>{}];
      const uid=(typeof R.useId==='function'?R.useId():`g${++geminiIconSeq}`).replace(/[^a-zA-Z0-9_-]/g,'');
      if(!fallback){
        return h('img',{
          src:resolveOfficialGeminiIconSrc(),
          alt:'',
          'aria-hidden':true,
          draggable:false,
          referrerPolicy:'no-referrer',
          width:size,
          height:size,
          style:{width:size,height:size,objectFit:'contain'},
          onError:()=>setFallback(true)
        });
      }
      const clipId=`pt-gem-c-${uid}`,redId=`pt-gem-r-${uid}`,yelId=`pt-gem-y-${uid}`,grnId=`pt-gem-g-${uid}`;
      const starPath='M12 1.2C12 7.16 7.16 12 1.2 12C7.16 12 12 16.84 12 22.8C12 16.84 16.84 12 22.8 12C16.84 12 12 7.16 12 1.2Z';
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none','aria-hidden':true},
        h('defs',null,
          h('clipPath',{id:clipId},h('path',{d:starPath})),
          h('radialGradient',{id:redId,cx:'42%',cy:'10%',r:'44%'},
            h('stop',{offset:'0%',stopColor:'#EA4335'}),
            h('stop',{offset:'60%',stopColor:'#EA4335',stopOpacity:0.88}),
            h('stop',{offset:'100%',stopColor:'#EA4335',stopOpacity:0})),
          h('radialGradient',{id:yelId,cx:'8%',cy:'52%',r:'42%'},
            h('stop',{offset:'0%',stopColor:'#FBBC04'}),
            h('stop',{offset:'58%',stopColor:'#FBBC04',stopOpacity:0.9}),
            h('stop',{offset:'100%',stopColor:'#FBBC04',stopOpacity:0})),
          h('radialGradient',{id:grnId,cx:'42%',cy:'92%',r:'44%'},
            h('stop',{offset:'0%',stopColor:'#34A853'}),
            h('stop',{offset:'60%',stopColor:'#34A853',stopOpacity:0.88}),
            h('stop',{offset:'100%',stopColor:'#34A853',stopOpacity:0}))),
        h('g',{clipPath:`url(#${clipId})`},
          h('rect',{x:0,y:0,width:24,height:24,fill:'#4285F4'}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${redId})`}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${grnId})`}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${yelId})`})));
    };
    const MiniClockIcon=()=>h('svg',{width:10,height:10,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
      h('circle',{cx:8,cy:8,r:6}),
      h('path',{d:'M8 4.8V8l2.2 1.4'}));
    const isClaudeQuotaGroup=(group,H)=>{
      const key=group?.key||H?.quotaGroupMeta?.(group)?.key;
      if(key)return key==='claude';
      const name=String(group?.displayName||group?.shortName||'');
      return /claude|gpt|openai|\b3p\b/i.test(name);
    };
    const filterVisibleQuotaGroups=(groups,hideClaude,H)=>{
      if(!hideClaude||!Array.isArray(groups))return Array.isArray(groups)?groups:[];
      const filtered=groups.filter(g=>!isClaudeQuotaGroup(g,H));
      return filtered.length>0?filtered:groups;
    };
    const buildAccountQuotaSlots=(groups,{winMode='5h',hideClaude=false,H}={})=>{
      const visible=filterVisibleQuotaGroups(groups,hideClaude,H);
      if(!hideClaude){
        return visible.map(group=>({
          key:group.key,
          group,
          bucket:group.buckets.find(item=>item.window===winMode)||group.buckets[0],
          dualWindow:false
        }));
      }
      const slots=[];
      for(const group of visible){
        const b5=group.buckets.find(item=>item.window==='5h');
        const bw=group.buckets.find(item=>item.window==='weekly');
        if(b5&&bw){
          slots.push({key:`${group.key}:5h`,group,bucket:b5,dualWindow:true});
          slots.push({key:`${group.key}:weekly`,group,bucket:bw,dualWindow:true});
        }else{
          slots.push({key:group.key,group,bucket:b5||bw||group.buckets[0],dualWindow:false});
        }
      }
      return slots;
    };
    const groupQuotaHint=(group,bucket,winMode)=>{
      const weeklyBucket=winMode==='5h'&&bucket?.window==='5h'?group.buckets.find(item=>item.window==='weekly'):null;
      const weeklyTight=Boolean(weeklyBucket&&!weeklyBucket.isReset&&(weeklyBucket.tone==='critical'||weeklyBucket.tone==='warning')&&(bucket.effectiveFraction==null||(weeklyBucket.effectiveFraction!=null&&weeklyBucket.effectiveFraction<bucket.effectiveFraction)));
      const displayTone=weeklyTight?weeklyBucket.tone:(bucket?.tone||'ok');
      const weeklyPct=weeklyTight&&weeklyBucket?.effectiveFraction!=null?Math.round(weeklyBucket.effectiveFraction*100):null;
      const parts=[];
      if(bucket?.isReset)parts.push(text('按上次记录的重置窗口本地推算（非实时）','Local estimate based on the last recorded reset window. Not updated in real time.'));
      if(weeklyPct!=null)parts.push(text(`周限额仅剩 ${weeklyPct}%`,`Weekly quota at ${weeklyPct}%`));
      return{displayTone,weeklyTight,weeklyPct,tip:parts.length?parts.join(String(env.options?.()?.language||'').startsWith('zh-')?'；':'; '):undefined};
    };
    const buildQuotaGroupRows=(groups,lang,now,H)=>{
      const shortLabel=g=>{const m=H?.quotaGroupMeta?.(g);if(m?.compactName)return m.compactName;const name=g?.displayName||'';return /argon/i.test(name)?'Argon':/claude|gpt/i.test(name)?'Claude/GPT':/gemini/i.test(name)?'Gemini':name||'-';};
      const fmtReset=ms=>ms?(H?.formatResetCountdown?H.formatResetCountdown(ms,now,lang):new Date(ms).toLocaleString(lang,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})):'';
      let minBucket=null;
      const rows=groups.map((group,idx)=>{
        const buckets=(Array.isArray(group?.buckets)?group.buckets:[]).filter(b=>b&&b.disabled!==true).map(b=>{
          const frac=readBucketFraction(b),resetMs=readBucketResetMs(b,frac),win=b?.window==='weekly'||/weekly/i.test(b?.bucketId||'')?'weekly':'5h';
          const pct=frac==null?null:Math.round(frac*100);
          const tone=pct==null?'ok':pct<10?'critical':pct<25?'warning':'ok';
          const item={win,pct,tone,resetMs,id:b?.bucketId||`${idx}-${win}`};
          if(pct!=null&&(!minBucket||pct<minBucket.pct))minBucket=item;
          return item;
        }).filter(b=>b.pct!=null);
        const ordered=[...buckets.filter(b=>b.win==='5h'),...buckets.filter(b=>b.win==='weekly')];
        return ordered.length?{group,idx,ordered}:null;
      }).filter(Boolean);
      return{rows,minBucket,shortLabel,fmtReset};
    };
    function OverviewQuota(){
      useData();
      const opts=env.options?.()||{};
      const groups=env.account?.()?.groups||[];
      const [open,setOpen]=R.useState?R.useState(()=>readOvOpen('quota',true)):[true,()=>{}];
      const showCodex=Boolean(opts.overviewQuota&&opts.overviewCodexQuota&&!env.isRemoteSsh?.());
      const codexQuota=showCodex?env.codexQuota?.():null;
      const now=Date.now();
      R.useEffect?.(()=>{
        if(showCodex)env.refreshCodexQuota?.();
      },[showCodex]);
      R.useEffect?.(()=>{
        const time=Date.now();
        const resets=[codexQuota?.fiveHour?.resetsAt,codexQuota?.weekly?.resetsAt]
          .map(seconds=>seconds*1000).filter(ms=>ms>time);
        if(!resets.length)return;
        const delay=Math.min(...resets)-time;
        if(delay>2147483647)return;
        const timer=setTimeout(()=>env.refreshCodexQuota?.(),delay);
        return()=>clearTimeout(timer);
      },[codexQuota]);
      if(!opts.overviewQuota)return null;
      const lang=opts.language||'zh-CN',H=helpers();
      const visibleGroups=filterVisibleQuotaGroups(groups,Boolean(opts.hideClaudeQuota),H);
      const {rows,minBucket,shortLabel,fmtReset}=buildQuotaGroupRows(visibleGroups,lang,now,H);
      const codexPills=[['fiveHour','5h'],['weekly','weekly']].flatMap(([id,win])=>{
        const quota=codexQuota?.[id],resetMs=quota?.resetsAt?quota.resetsAt*1000:null;
        if(!Number.isFinite(quota?.remainingFraction)||(resetMs&&resetMs<=now))return [];
        const pct=Math.round(quota.remainingFraction*100);
        return [{id,win,pct,resetMs,tone:pct<10?'critical':pct<25?'warning':'ok'}];
      });
      if(!rows.length&&!codexPills.length)return null;
      const badge=rows.length?(open?String(rows.length):(minBucket?`${minBucket.pct}%`:String(rows.length))):undefined;
      const badgeTone=!open&&minBucket&&minBucket.tone!=='ok'?minBucket.tone:undefined;
      const renderPills=buckets=>h('span',{className:'pt-ov-quota-pills'},...buckets.map(b=>{
        const winLbl=b.win==='weekly'?text('周','7d'):'5h';
        const resetTip=fmtReset(b.resetMs);
        return h('span',{key:b.id,className:'pt-ov-qpill','data-tone':b.tone,'data-pt-tip':resetTip?`${winLbl} ${b.pct}% (${resetTip})`:`${winLbl} ${b.pct}%`,'data-pt-tip-place':'left'},
          h('span',{className:'pt-muted',style:{fontSize:10.5}},winLbl),
          h('span',null,`${b.pct}%`),
          h('span',{className:'pt-ov-qpill-bar',style:{width:`${b.pct}%`}}));
      }));
      const children=rows.map(({group,idx,ordered})=>h('button',{
        key:group.displayName||idx,type:'button',className:'pt-ov-quota-row',
        'data-testid':`agy-overview-quota-row-${idx}`,
        onClick:()=>{env.openManagementTab?.('quota');}
      },
        h('span',{className:'pt-label',style:{fontWeight:'var(--agy-fw-medium,500)'}},shortLabel(group)),
        renderPills(ordered)));
      if(codexPills.length)children.push(h('div',{key:'codex',className:'pt-ov-quota-row pt-ov-codex-quota','data-testid':'agy-overview-quota-codex'},
        h('span',{className:'pt-label',style:{fontWeight:'var(--agy-fw-medium,500)'}},'Codex'),renderPills(codexPills)));
      return renderOverviewSection({
        testId:'agy-overview-quota',
        toggleTestId:'agy-overview-quota-toggle',
        title:text('当前额度','Quota'),
        badge,
        badgeTone,
        open,
        onToggle:()=>{setOpen(prev=>{const next=!prev;writeOvOpen('quota',next);return next;});},
        bodyClass:'pt-ov-quota-body',
        children
      });
    }
    const ALL_EXTERNAL_SCOPE='__all__';
    const externalScopeKey=convId=>String(convId||'').trim()||ALL_EXTERNAL_SCOPE;
    const externalStatusByScope=new Map();
    const externalClearStateByScope=new Map();
    const externalDetailCache=new Map();
    const externalDetailReqSeq=new Map();
    const externalClearHistory=[];
    let externalGlobalClearVersion=0;
    let externalStatusRevision=0;
    const externalStatusListeners=new Set();
    const subscribeExternalStatus=fn=>{externalStatusListeners.add(fn);return()=>externalStatusListeners.delete(fn);};
    const emitExternalStatus=()=>{externalStatusRevision++;for(const fn of externalStatusListeners)fn();};
    const touchScopeMap=(map,key,value)=>{
      map.delete(key);
      map.set(key,value);
      if(map.size>48){
        for(const k of map.keys()){
          if(k!==ALL_EXTERNAL_SCOPE){map.delete(k);break;}
        }
      }
      return value;
    };
    const readExternalClearState=convId=>{
      const key=externalScopeKey(convId);
      const existing=externalClearStateByScope.get(key);
      if(existing)return existing;
      return touchScopeMap(externalClearStateByScope,key,{clearing:false,error:''});
    };
    const peekExternalStatus=convId=>externalStatusByScope.get(externalScopeKey(convId))?.data||null;
    const hasCachedExternalStatus=convId=>Boolean(externalStatusByScope.get(externalScopeKey(convId))?.data);
    const isActiveRunningWorker=w=>!w?.status||w.status==='running';
    const splitExternalWorkerLists=(rawActiveList,rawRecentList)=>{
      const rawActive=Array.isArray(rawActiveList)?rawActiveList:[];
      const rawRecent=Array.isArray(rawRecentList)?rawRecentList:[];
      const active=[];
      const activeIds=new Set();
      const demoted=[];
      for(const w of rawActive){
        const sid=String(w?.sessionId||'');
        if(isActiveRunningWorker(w)){
          if(sid&&activeIds.has(sid))continue;
          if(sid)activeIds.add(sid);
          active.push(w);
        }else{
          demoted.push(w);
        }
      }
      const seenRecent=new Set(activeIds);
      const recent=[];
      for(const w of [...demoted,...rawRecent]){
        const sid=String(w?.sessionId||'');
        if(sid&&seenRecent.has(sid))continue;
        if(sid)seenRecent.add(sid);
        recent.push(w);
      }
      return {active,recent,demotedCount:demoted.length};
    };
    const normalizeExternalWorkersSeed=seed=>{
      const rawActive=Array.isArray(seed?.active)?seed.active:(Array.isArray(seed?.activeWorkers)?seed.activeWorkers:[]);
      const rawRecent=Array.isArray(seed?.recent)?seed.recent:(Array.isArray(seed?.recentWorkers)?seed.recentWorkers:[]);
      const {active,recent,demotedCount}=splitExternalWorkerLists(rawActive,rawRecent);
      const hasTotalActive=Number.isFinite(seed?.totalActiveCount);
      const hasTotalRecent=Number.isFinite(seed?.totalRecentCount);
      return {
        active,
        recent,
        conversationId:typeof seed?.conversationId==='string'?seed.conversationId.trim():'',
        totalActiveCount:hasTotalActive?Math.max(0,seed.totalActiveCount-demotedCount):active.length,
        totalRecentCount:hasTotalRecent?(seed.totalRecentCount+demotedCount):recent.length
      };
    };
    const resolveActiveConversationId=()=>{
      const direct=typeof env.currentConversationId==='function'?String(env.currentConversationId()||'').trim():'';
      if(direct)return direct;
      const curState=typeof env.currentState==='function'?env.currentState():env.state?.();
      return String(curState?.conversationId||'').trim();
    };
    const isUnattributedWorker=item=>!String(item?.parentConversationId||'').trim();
    const workerMatchesScope=(item,cid)=>!cid||isUnattributedWorker(item)||String(item.parentConversationId).trim()===cid;
    const filterExternalWorkersSeed=(seed,conversationId='')=>{
      const normalized=normalizeExternalWorkersSeed(seed);
      const cid=String(conversationId||'').trim();
      if(!cid)return normalized;
      const matches=item=>workerMatchesScope(item,cid);
      return {
        active:normalized.active.filter(matches),
        recent:normalized.recent.filter(matches),
        conversationId:cid,
        totalActiveCount:normalized.totalActiveCount,
        totalRecentCount:normalized.totalRecentCount
      };
    };
    const readExternalWorkersSeed=(convId='')=>{
      const cid=String(convId||'').trim();
      if(cid&&typeof env.externalWorkersForConversation==='function'){
        const cached=env.externalWorkersForConversation(cid);
        if(cached)return filterExternalWorkersSeed(cached,cid);
      }
      return filterExternalWorkersSeed(env.externalWorkers?.(),cid);
    };
    const useExternalStatus=(convId='')=>{
      R.useSyncExternalStore?.(subscribeExternalStatus,()=>externalStatusRevision);
      return peekExternalStatus(convId)||readExternalWorkersSeed(convId);
    };
    const canClearExternalWorkers=recent=>Array.isArray(recent)&&recent.length>0&&typeof env.clearExternalWorkers==='function';
    const wasExternalSessionClearedSince=(sid,sinceVersion,parentConvId='')=>{
      const id=String(sid||'').trim();
      if(!id)return false;
      const pid=String(parentConvId||'').trim();
      for(const rec of externalClearHistory){
        if(rec.version<=sinceVersion)continue;
        if(rec.unattributedOnly){
          if((!pid&&!rec.retainedIds.has(id))||rec.clearedIds.has(id))return true;
          continue;
        }
        if(!rec.convId){
          if(!rec.retainedIds.has(id))return true;
        }else if(rec.clearedIds.has(id)||(pid&&pid===rec.convId&&!rec.retainedIds.has(id))){
          return true;
        }
      }
      return false;
    };
    const refreshExternalStatus=async(convId='')=>{
      if(typeof env.getExternalWorkerStatus!=='function')return false;
      const cid=String(convId||'').trim();
      const key=externalScopeKey(cid);
      let slot=externalStatusByScope.get(key);
      if(!slot)slot=touchScopeMap(externalStatusByScope,key,{data:null,reqSeq:0,appliedSeq:0});
      const req=++slot.reqSeq;
      try{
        const res=await env.getExternalWorkerStatus(cid?{conversationId:cid,includeUnscoped:true}:undefined);
        if(!res?.ok)return false;
        // 防止概览和工作区的旧响应覆盖较新的快照或清空结果。
        if(req>slot.appliedSeq){
          slot.appliedSeq=req;
          slot.data=filterExternalWorkersSeed(res,cid);
          touchScopeMap(externalStatusByScope,key,slot);
          emitExternalStatus();
        }
        return true;
      }catch{return false;}
    };
    const clearCompletedExternalWorkers=async(convId='',opts=null)=>{
      const unattributedOnly=Boolean(opts&&typeof opts==='object'&&opts.unattributedOnly);
      const cid=String(convId||'').trim();
      const key=externalScopeKey(cid);
      const clearState=readExternalClearState(cid);
      const current=peekExternalStatus(cid)||readExternalWorkersSeed(cid);
      const clearableRecent=unattributedOnly
        ?current.recent.filter(isUnattributedWorker)
        :current.recent.filter(w=>!cid||!isUnattributedWorker(w));
      if(clearState.clearing||!canClearExternalWorkers(clearableRecent))return;
      clearState.clearing=true;
      clearState.error='';
      emitExternalStatus();
      try{
        const res=await env.clearExternalWorkers(unattributedOnly?{unattributedOnly:true}:(cid?{conversationId:cid}:undefined));
        if(!res?.ok)throw new Error(res?.error||subLabel('清理已结束记录失败','Could not clear completed records'));
        const latest=peekExternalStatus(cid)||current;
        if(unattributedOnly){
          const retainedRecent=Array.isArray(res.recent)?res.recent:[];
          const retainedIds=new Set([...(Array.isArray(res.active)?res.active:[]),...retainedRecent].map(w=>String(w?.sessionId||'')).filter(Boolean));
          const clearedIds=new Set(clearableRecent.map(w=>String(w?.sessionId||'')).filter(id=>id&&!retainedIds.has(id)));
          const keepAfterUnattributedClear=list=>(Array.isArray(list)?list:[]).filter(w=>{
            const sid=String(w?.sessionId||'');
            return !isUnattributedWorker(w)||retainedIds.has(sid);
          });
          const applySlot=slot=>{
            if(!slot?.data)return;
            slot.appliedSeq=++slot.reqSeq;
            const keepRecent=keepAfterUnattributedClear(slot.data.recent);
            const nextTotal=Number.isFinite(res?.totalRecentCount)
              ?res.totalRecentCount
              :Math.max(0,(Number(slot.data.totalRecentCount)||0)-clearedIds.size);
            slot.data={...slot.data,recent:keepRecent,totalRecentCount:nextTotal};
          };
          let slot=externalStatusByScope.get(key);
          if(!slot)slot=touchScopeMap(externalStatusByScope,key,{data:latest,reqSeq:0,appliedSeq:0});
          applySlot(slot);
          touchScopeMap(externalStatusByScope,key,slot);
          for(const [otherKey,otherSlot] of externalStatusByScope){
            if(otherKey!==key)applySlot(otherSlot);
          }
          for(const [sid,cached] of externalDetailCache){
            if(clearedIds.has(sid)||(isUnattributedWorker(cached)&&!retainedIds.has(sid))){
              externalDetailCache.delete(sid);
            }
          }
          externalClearHistory.push({
            version:++externalGlobalClearVersion,
            scopeKey:key,
            convId:'',
            unattributedOnly:true,
            retainedIds,
            clearedIds
          });
          if(externalClearHistory.length>32)externalClearHistory.splice(0,externalClearHistory.length-32);
        }else{
          const retainUnattributed=list=>cid?list.filter(isUnattributedWorker):[];
          const nextRaw={
            active:Array.isArray(res.active)?[...res.active,...retainUnattributed(latest.active)]:latest.active,
            recent:[...(Array.isArray(res.recent)?res.recent:[]),...retainUnattributed(latest.recent)],
            conversationId:cid,
            totalActiveCount:Number.isFinite(res?.totalActiveCount)?res.totalActiveCount:current.totalActiveCount,
            totalRecentCount:Number.isFinite(res?.totalRecentCount)?res.totalRecentCount:current.totalRecentCount
          };
          const nextFiltered=filterExternalWorkersSeed(nextRaw,cid);
          const retainedIds=new Set([...nextFiltered.active,...nextFiltered.recent].map(w=>String(w?.sessionId||'')).filter(Boolean));
          const clearedIds=new Set(clearableRecent.map(w=>String(w?.sessionId||'')).filter(id=>id&&!retainedIds.has(id)));
          const adjustedTotalRecent=Number.isFinite(res?.totalRecentCount)
            ?res.totalRecentCount
            :(cid?Math.max(0,(Number(current.totalRecentCount)||0)-clearedIds.size):nextFiltered.recent.length);
          const next={...nextFiltered,totalRecentCount:adjustedTotalRecent};
          let slot=externalStatusByScope.get(key);
          if(!slot)slot=touchScopeMap(externalStatusByScope,key,{data:null,reqSeq:0,appliedSeq:0});
          slot.appliedSeq=++slot.reqSeq;
          slot.data=next;
          touchScopeMap(externalStatusByScope,key,slot);
          if(!cid){
            for(const [otherKey,otherSlot] of externalStatusByScope){
              if(otherKey===key||!otherSlot?.data)continue;
              otherSlot.appliedSeq=++otherSlot.reqSeq;
              const keepRecent=(Array.isArray(otherSlot.data.recent)?otherSlot.data.recent:[]).filter(w=>retainedIds.has(String(w?.sessionId||'')));
              otherSlot.data={...otherSlot.data,recent:keepRecent,totalRecentCount:next.recent.length};
            }
            for(const sid of externalDetailCache.keys()){
              if(!retainedIds.has(sid))externalDetailCache.delete(sid);
            }
          }else{
            const allSlot=externalStatusByScope.get(ALL_EXTERNAL_SCOPE);
            if(allSlot?.data){
              allSlot.appliedSeq=++allSlot.reqSeq;
              const keepRecent=(Array.isArray(allSlot.data.recent)?allSlot.data.recent:[]).filter(w=>{
                const sid=String(w?.sessionId||'');
                const pid=String(w?.parentConversationId||'').trim();
                return !clearedIds.has(sid)&&(pid!==cid||retainedIds.has(sid));
              });
              allSlot.data={...allSlot.data,recent:keepRecent,totalRecentCount:keepRecent.length};
            }
            for(const [sid,cached] of externalDetailCache){
              const pid=String(cached?.parentConversationId||'').trim();
              if(clearedIds.has(sid)||(pid===cid&&!retainedIds.has(sid))){
                externalDetailCache.delete(sid);
              }
            }
          }
          externalClearHistory.push({
            version:++externalGlobalClearVersion,
            scopeKey:key,
            convId:cid,
            unattributedOnly:false,
            retainedIds,
            clearedIds
          });
          if(externalClearHistory.length>32)externalClearHistory.splice(0,externalClearHistory.length-32);
        }
      }catch(err){
        clearState.error=err?.message||subLabel('清理已结束记录失败','Could not clear completed records');
      }finally{
        clearState.clearing=false;
        emitExternalStatus();
      }
    };
    const cacheExternalDetail=(sid,session)=>{
      externalDetailCache.delete(sid);
      externalDetailCache.set(sid,session);
      if(externalDetailCache.size>24)externalDetailCache.delete(externalDetailCache.keys().next().value);
    };
    const readExternalDetailSeed=sid=>{
      if(!sid)return null;
      const cached=externalDetailCache.get(sid);
      if(cached){
        cacheExternalDetail(sid,cached);
        return cached;
      }
      return (typeof env.externalWorkerDetail==='function'?env.externalWorkerDetail(sid):null)||null;
    };
    const mergeExternalWorkerItems=(activeList,recentList)=>{
      const active=Array.isArray(activeList)?activeList:[];
      const recent=Array.isArray(recentList)?recentList:[];
      const seen=new Set();
      const out=[];
      for(const w of active){
        const sid=String(w?.sessionId||w?.runId||'').trim();
        if(sid&&seen.has(sid))continue;
        if(sid)seen.add(sid);
        out.push({...w,status:w?.status||'running'});
      }
      for(const w of recent){
        const sid=String(w?.sessionId||w?.runId||'').trim();
        if(sid&&seen.has(sid))continue;
        if(sid)seen.add(sid);
        out.push(w);
      }
      return out;
    };
    const subagentModelLabel=item=>{
      const direct=typeof item?.model==='string'?item.model.trim():'';
      if(direct)return direct;
      const raw=typeof item?.target==='string'?item.target.trim():'';
      if(!raw)return '';
      const sep=raw.indexOf('::');
      return sep>0?raw.slice(sep+2):raw;
    };
    const subagentTokenTotal=usage=>{
      if(!usage||typeof usage!=='object')return 0;
      const total=Number(usage.totalTokens);
      if(Number.isFinite(total)&&total>0)return total;
      return (Number(usage.inputTokens)||0)+(Number(usage.outputTokens)||0);
    };
    const subagentContextColor=pct=>{
      const v=Number(pct);
      if(!Number.isFinite(v))return 'var(--primary)';
      return v>=80?'var(--error)':v>=60?'var(--warning)':'var(--primary)';
    };
    const formatSubagentPct=pct=>{
      const v=Number(pct);
      if(!Number.isFinite(v))return '';
      const clamped=Math.min(100,Math.max(0,v));
      return `${stripTrailingZero(clamped.toFixed(1))}%`;
    };
    const subagentSpeedColor=tps=>{
      const v=Number(tps);
      if(!Number.isFinite(v)||v<=0)return 'var(--muted-foreground)';
      return v>=60?'var(--success)':v<25?'var(--warning)':'var(--foreground)';
    };
    const resolveSubagentContext=item=>{
      const cw=item?.contextWindow&&typeof item.contextWindow==='object'?item.contextWindow:null;
      if(!cw)return null;
      const usedTokens=Number(cw.usedTokens);
      const maxTokens=Number(cw.maxTokens);
      if(cw.usageSource==='unavailable'&&!(usedTokens>0)&&subagentTokenTotal(item?.usage)>0){
        return {unknown:true,usedTokens:0,maxTokens:Number.isFinite(maxTokens)&&maxTokens>0?maxTokens:0,usedPercent:null,cachedTokens:0,newInputTokens:0,cacheHitPercent:null};
      }
      let usedPercent=cw.usedPercent!=null&&Number.isFinite(Number(cw.usedPercent))?Number(cw.usedPercent):NaN;
      if(!Number.isFinite(usedPercent)&&Number.isFinite(usedTokens)&&Number.isFinite(maxTokens)&&maxTokens>0){
        usedPercent=(usedTokens/maxTokens)*100;
      }
      const hasCached=cw.cachedTokens!=null||item?.usage?.cachedInputTokens!=null;
      const cachedTokens=hasCached?Math.max(0,Number(cw.cachedTokens??item?.usage?.cachedInputTokens??0)||0):0;
      const fallbackNew=Math.max(0,(Number.isFinite(usedTokens)?usedTokens:(Number(item?.usage?.inputTokens)||0))-cachedTokens);
      const newInputTokens=Math.max(0,Number(cw.newInputTokens??fallbackNew)||0);
      const totalStepIn=cachedTokens+newInputTokens;
      let cacheHitPercent=cw.cacheHitPercent!=null?Number(cw.cacheHitPercent):NaN;
      if(!Number.isFinite(cacheHitPercent)&&totalStepIn>0&&hasCached){
        cacheHitPercent=(cachedTokens/totalStepIn)*100;
      }
      return {
        usedTokens:Number.isFinite(usedTokens)&&usedTokens>=0?usedTokens:0,
        maxTokens:Number.isFinite(maxTokens)&&maxTokens>0?maxTokens:0,
        usedPercent:Number.isFinite(usedPercent)?Math.min(100,Math.max(0,usedPercent)):null,
        cachedTokens,
        newInputTokens,
        cacheHitPercent:Number.isFinite(cacheHitPercent)?Math.min(100,Math.max(0,cacheHitPercent)):null
      };
    };
    const buildSubagentContextTip=(item,cw)=>{
      const lines=[];
      if(cw&&cw.usedPercent!=null){
        const pctStr=formatSubagentPct(cw.usedPercent);
        const capStr=cw.maxTokens>0?`${n(cw.usedTokens)} / ${n(cw.maxTokens)} (${pctStr})`:pctStr;
        lines.push(`${text('上下文','Context')} ${capStr}`);
        if(cw.cacheHitPercent!=null&&(cw.cachedTokens>0||cw.newInputTokens>0)){
          lines.push(`${text('缓存命中率','Cache hit rate')} ${formatSubagentPct(cw.cacheHitPercent)}`);
        }
      }
      const speed=Number(item?.speedTps);
      if(Number.isFinite(speed)&&speed>0){
        lines.push(`${text('生成速度','Generation speed')} ${stripTrailingZero(speed.toFixed(1))} tok/s`);
      }
      return lines.join('\n')||undefined;
    };
    const SubagentContextRing=({pct,size=14,showLabel=true,testId,tip,tipPlace})=>{
      const clamped=Math.min(100,Math.max(0,Number(pct)||0));
      const color=subagentContextColor(clamped);
      const circ=40.84;
      const dashOffset=Number((circ*(1-clamped/100)).toFixed(2));
      const svgEl=h('svg',{
        width:size,
        height:size,
        viewBox:'0 0 18 18',
        className:'pt-ext-ctx-svg',
        'aria-hidden':true
      },
        h('circle',{
          cx:9,cy:9,r:6.5,fill:'none',
          stroke:'color-mix(in srgb, var(--foreground) 14%, transparent)',
          strokeWidth:2.1
        }),
        clamped>0&&h('circle',{
          cx:9,cy:9,r:6.5,fill:'none',
          stroke:color,
          strokeWidth:2.1,
          strokeLinecap:'round',
          strokeDasharray:circ,
          strokeDashoffset:dashOffset,
          transform:'rotate(-90 9 9)'
        }));
      if(!showLabel)return svgEl;
      return h('span',{
        className:'pt-ext-ctx-ring',
        translate:'no',
        style:{color},
        'data-testid':testId||undefined,
        'data-pt-tip':tip||undefined,
        'data-pt-tip-place':tip?(tipPlace||'left'):undefined
      },svgEl,h('span',null,formatSubagentPct(clamped)));
    };
    const SubagentSpeedDial=({tps,size=15})=>{
      const val=Number(tps);
      const deg=!Number.isFinite(val)||val<=0?-80:Math.round(Math.max(-105,Math.min(105,(val-45)*2.2)));
      return h('svg',{
        width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
        strokeLinecap:'round',strokeLinejoin:'round',className:'pt-ext-ctx-svg','aria-hidden':true
      },
        h('circle',{cx:12,cy:12,r:9.1,strokeWidth:2.15}),
        h('path',{d:'M7.7 16.3a6.1 6.1 0 1 1 8.6 0',strokeWidth:1.55,strokeOpacity:0.35}),
        h('line',{x1:12,y1:12.2,x2:12,y2:6.4,strokeWidth:2,style:{transformOrigin:'12px 12.2px',transform:`rotate(${deg}deg)`,transition:'transform 220ms ease-out'}}),
        h('circle',{cx:12,cy:12.2,r:1.5,fill:'currentColor',stroke:'none'}));
    };
    const subagentStatusIcon=st=>{
      if(st==='running')return icon('progress_activity',14,{className:'animate-spin',style:{color:'var(--primary)',flexShrink:0}});
      if(st==='failed'||st==='error'||st==='timeout')return icon('error',14,{style:{color:'var(--error)',flexShrink:0}});
      if(st==='aborted')return icon('block',14,{style:{color:'var(--muted-foreground)',flexShrink:0,opacity:0.72}});
      if(st==='stale')return icon('schedule',14,{style:{color:'var(--muted-foreground)',flexShrink:0}});
      return icon('check_circle',14,{style:{color:'var(--muted-foreground)',flexShrink:0}});
    };
    const formatSubagentDuration=ms=>{
      const val=Number(ms)||0;
      if(val<=0)return '';
      if(val<1000)return '<1s';
      if(val<60000)return `${Math.max(1,Math.round(val/1000))}s`;
      const totalSec=Math.floor(val/1000);
      const hrs=Math.floor(totalSec/3600);
      const mins=Math.floor((totalSec%3600)/60);
      const secs=totalSec%60;
      return hrs>0?`${hrs}h ${mins}m ${secs}s`:`${mins}m ${secs}s`;
    };
    const baseNameOf=rawPath=>{
      const s=String(rawPath||'').trim();
      if(!s)return '';
      const parts=s.split(/[\\/]/).filter(Boolean);
      return parts.length?parts[parts.length-1]:s;
    };
    const renderSubagentListRow=({item,idx,active=false,testIdPrefix,onClick})=>{
      const sid=String(item?.sessionId||item?.runId||`row-${idx}`);
      const modelName=subagentModelLabel(item);
      const title=String(item?.role||'').trim()||modelName||sid;
      const tok=subagentTokenTotal(item?.usage);
      const cw=resolveSubagentContext(item);
      const status=String(item?.status||'completed');
      const effort=typeof item?.reasoningEffort==='string'?item.reasoningEffort.trim():'';
      const serviceTier=codexServiceTierToken(item?.serviceTier);
      const nativeBadges=[effort,serviceTier].filter(Boolean).join(', ');
      const nativeLabel=item?.backend==='claude'?'Claude Code':(item?.backend==='codex'?'Codex':(item?.backend==='companion'?(item?.providerName||item?.adapterId||text('伴生插件','Companion mod')):''));
      const pillTip=nativeLabel
        ?`${nativeLabel}${nativeBadges?` (${nativeBadges})`:''}${modelName?` / ${modelName}`:''}`
        :(item?.providerName&&modelName
          ?`${item.providerName} / ${modelName}${effort?` (${effort})`:''}`
          :(modelName?`${modelName}${effort?` (${effort})`:''}`:undefined));
      return h('button',{
        key:`sub-${sid}`,
        type:'button',
        className:'pt-ext-ov-row',
        'data-active':active?'true':undefined,
        'data-status':status,
        'data-testid':`${testIdPrefix}-${sid}`,
        onClick:()=>onClick?.(sid)
      },
        subagentStatusIcon(status),
        h('span',{className:'pt-ext-ov-title','data-pt-tip':title,'data-pt-tip-place':'left'},title),
        h('span',{className:'pt-ext-ov-right'},
          cw&&cw.usedPercent!=null
            ?h(SubagentContextRing,{
                pct:cw.usedPercent,
                size:14,
                testId:`${testIdPrefix}-ctx-${sid}`,
                tip:buildSubagentContextTip(item,cw),
                tipPlace:'left'
              })
            :(tok>0&&h('span',{className:'pt-ext-ov-tok',translate:'no','data-testid':`${testIdPrefix}-tok-${sid}`},n(tok))),
          modelName&&h('span',{className:'pt-ext-model-pill',translate:'no','data-pt-tip':pillTip,'data-pt-tip-place':'left','data-testid':`${testIdPrefix}-model-${sid}`},modelName)));
    };
    function OverviewExternalWorkers(){
      useData();
      const opts=env.options?.()||{};
      const currentConvId=resolveActiveConversationId();
      const statusData=useExternalStatus(currentConvId);
      const clearState=readExternalClearState(currentConvId);
      const [open,setOpen]=R.useState?R.useState(()=>readOvOpen('externalWorkers',true)):[true,()=>{}];
      const [expandedState,setExpandedState]=R.useState
        ?R.useState(()=>({convId:currentConvId,all:false}))
        :[{convId:currentConvId,all:false},()=>{}];
      const enabled=Boolean(opts.enabled&&opts.externalSubagents);
      const expandedAll=Boolean(expandedState&&expandedState.convId===currentConvId&&expandedState.all);
      const {active,recent}=splitExternalWorkerLists(statusData?.active,statusData?.recent);
      // 在具体对话的右侧概览中，仅保留当前对话子智能体与运行中的未归属任务，避免历史已结束的未归属记录挤占无关对话。
      const scopedRecent=currentConvId?recent.filter(w=>!isUnattributedWorker(w)):recent;
      const items=mergeExternalWorkerItems(active,scopedRecent);
      const hasRunning=active.length>0;

      if(R.useEffect){
        R.useEffect(()=>{
          if(!enabled||typeof env.getExternalWorkerStatus!=='function')return;
          let cancelled=false;
          let inFlight=false;
          const targetConvId=currentConvId;
          const pollStatus=async()=>{
            if(cancelled||inFlight)return;
            inFlight=true;
            try{
              await refreshExternalStatus(targetConvId);
            }finally{inFlight=false;}
          };
          void pollStatus();
          const timer=setInterval(()=>{void pollStatus();},hasRunning?2000:8000);
          return()=>{
            cancelled=true;
            clearInterval(timer);
          };
        },[enabled,hasRunning,currentConvId]);
      }

      if(!enabled||items.length===0)return null;

      const COLLAPSED_LIMIT=6;
      const overflowCount=Math.max(0,items.length-COLLAPSED_LIMIT);
      const firstUnattributed=currentConvId?items.find(isUnattributedWorker):null;
      const visibleItems=expandedAll||overflowCount===0?items:items.slice(0,COLLAPSED_LIMIT);
      if(firstUnattributed&&!visibleItems.includes(firstUnattributed))visibleItems[COLLAPSED_LIMIT-1]=firstUnattributed;
      const isGrouped=Boolean(currentConvId);
      const unattributedItems=isGrouped?visibleItems.filter(isUnattributedWorker):[];
      const attributedItems=isGrouped?visibleItems.filter(w=>!isUnattributedWorker(w)):visibleItems;
      const moreLabel=expandedAll
        ?text('收起子智能体','Show fewer subagents')
        :text(`显示其余 ${overflowCount} 个子智能体`,overflowCount===1?'Show 1 more subagent':`Show ${overflowCount} more subagents`);

      const activeAuxId=String(env.activeAuxSubagent?.()||'');
      const clearLabel=subLabel('清理已结束记录，保留运行中任务','Clear finished records and keep running tasks');
      const renderRow=(item,idx)=>renderSubagentListRow({
        item,
        idx,
        active:Boolean(activeAuxId&&activeAuxId===String(item?.sessionId||item?.runId||'')),
        testIdPrefix:'agy-external-worker-row',
        onClick:sid=>{env.openExternalSubagent?.(sid,{role:String(item?.role||item?.model||'').trim(),status:String(item?.status||'completed')});}
      });
      return renderOverviewSection({
        testId:'agy-external-overview-panel',
        toggleTestId:'agy-external-overview-toggle',
        title:text('子智能体 (Powertools)','Subagents (Powertools)'),
        badge:String(items.length),
        badgeTone:hasRunning?'active':undefined,
        open,
        action:canClearExternalWorkers(scopedRecent)&&h('button',{
          type:'button',
          className:'pt-ext-ov-clear',
          disabled:clearState.clearing,
          'data-testid':'agy-external-overview-clear',
          'aria-label':clearLabel,
          'data-pt-tip':clearLabel,
          'data-pt-tip-place':'bottom',
          onClick:()=>{void clearCompletedExternalWorkers(currentConvId);}
        },icon('cleaning_services',15,{'aria-hidden':true})),
        feedback:clearState.error&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert','data-testid':'agy-external-overview-clear-error'},clearState.error),
        onToggle:()=>{setOpen(prev=>{const next=!prev;writeOvOpen('externalWorkers',next);return next;});},
        bodyClass:'pt-ov-body pt-ext-ov-list',
        children:[
          ...attributedItems.map(renderRow),
          unattributedItems.length>0&&h('div',{key:'unattributed',className:'pt-subws-side-group','data-testid':'agy-external-overview-unattributed'},
            h('div',{className:'pt-subws-side-heading'},text('未归属','Unattributed')),
            ...unattributedItems.map(renderRow)),
          overflowCount>0&&h('button',{
            key:'more',
            type:'button',
            className:'pt-ext-ov-more',
            'data-testid':'agy-external-overview-more',
            'aria-expanded':expandedAll,
            onClick:()=>setExpandedState(prev=>({convId:currentConvId,all:!(prev&&prev.convId===currentConvId&&prev.all)}))
          },moreLabel)
        ]
      });
    }
    const validHttpsUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
    const renderSubagentInlineMd=(src,prefix)=>{
      const nodes=[];
      const re=/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
      let last=0,match,i=0;
      while((match=re.exec(src))){
        if(match.index>last)nodes.push(src.slice(last,match.index));
        if(match[1]!=null)nodes.push(h('code',{key:`${prefix}-c${i++}`},match[1]));
        else if(match[2]!=null)nodes.push(h('strong',{key:`${prefix}-b${i++}`},...renderSubagentInlineMd(match[2],`${prefix}-b${i}`)));
        else if(match[3]!=null){
          const href=match[4];
          if(validHttpsUrl(href))nodes.push(h('a',{key:`${prefix}-a${i++}`,href,target:'_blank',rel:'noopener noreferrer'},match[3]));
          else nodes.push(match[3]);
        }
        last=re.lastIndex;
      }
      if(last<src.length)nodes.push(src.slice(last));
      return nodes.length?nodes:[src];
    };
    const renderSubagentMarkdown=(raw,className='pt-subws-md',testId)=>{
      const lines=String(raw||'').replace(/\r\n?/g,'\n').split('\n');
      const blocks=[];
      let listType=null,items=[],bIdx=0,inCode=false,codeLines=[];
      const flushList=()=>{
        if(!listType||!items.length)return;
        const liEls=items.map((item,idx)=>h('li',{key:`li-${bIdx}-${idx}`},
          ...renderSubagentInlineMd(item.text,`li-${bIdx}-${idx}`),
          item.subs.length>0&&h('ul',{key:`sub-${bIdx}-${idx}`},...item.subs.map((sub,si)=>h('li',{key:`s-${bIdx}-${idx}-${si}`},...renderSubagentInlineMd(sub,`s-${bIdx}-${idx}-${si}`))))));
        blocks.push(h(listType,{key:`list-${bIdx++}`},...liEls));
        listType=null;items=[];
      };
      const flushCode=()=>{
        if(!inCode)return;
        blocks.push(h('pre',{key:`code-${bIdx++}`},h('code',null,codeLines.join('\n'))));
        inCode=false;codeLines=[];
      };
      for(const line of lines){
        if(inCode){
          if(/^```/.test(line.trim())){flushCode();continue;}
          codeLines.push(line);
          continue;
        }
        const trimmed=line.trim();
        if(/^```/.test(trimmed)){flushList();inCode=true;codeLines=[];continue;}
        if(!trimmed){flushList();continue;}
        if(/^---+$/.test(trimmed)){flushList();blocks.push(h('hr',{key:`hr-${bIdx++}`}));continue;}
        const head=trimmed.match(/^(#{1,4})\s+(.+)$/);
        if(head){
          flushList();
          blocks.push(h(head[1].length<=2?'h4':'h5',{key:`h-${bIdx++}`},...renderSubagentInlineMd(head[2],`h-${bIdx}`)));
          continue;
        }
        const ul=line.match(/^(\s*)[-*+]\s+(.+)$/);
        if(ul){
          const indent=ul[1].length;
          if(indent>=2&&listType&&items.length){items[items.length-1].subs.push(ul[2]);continue;}
          if(listType&&listType!=='ul')flushList();
          listType='ul';items.push({text:ul[2],subs:[]});
          continue;
        }
        const ol=line.match(/^(\s*)\d+\.\s+(.+)$/);
        if(ol){
          if(listType&&listType!=='ol')flushList();
          listType='ol';items.push({text:ol[2],subs:[]});
          continue;
        }
        flushList();
        blocks.push(h('p',{key:`p-${bIdx++}`},...renderSubagentInlineMd(trimmed,`p-${bIdx}`)));
      }
      flushCode();
      flushList();
      return h('div',{className,'data-testid':testId||undefined},...blocks);
    };
    function NativeSubagentMarkdown({markdown,className='pt-subws-md',testId}){
      const mdStr=String(markdown||'');
      const fallback=()=>renderSubagentMarkdown(mdStr,className,testId);
      const NativeMd=getNativeMarkdown();
      if(!NativeMd)return fallback();
      const nativeNode=h('div',{className:'pt-ext-native-md-host','data-testid':testId||undefined},
        h(NativeMd,{markdown:mdStr,animate:false,disableBrowserPreview:true,className:'pt-ext-native-md'}));
      return NativeMarkdownBoundary
        ?h(NativeMarkdownBoundary,{text:mdStr,fallback},nativeNode)
        :nativeNode;
    }
    const subagentToolIcon=name=>{
      const k=String(name||'').toLowerCase();
      if(k==='read_file'||k==='view_file')return 'description';
      if(k==='glob_files'||k==='search_files'||k==='grep'||k==='find')return 'search';
      if(k==='web_search'||k==='search_web')return 'web';
      if(k==='edit_file'||k==='write_file'||k==='patch_file'||k==='apply_patch')return 'edit';
      if(k==='run_command'||k==='shell'||k==='bash'||k==='exec')return 'terminal';
      return 'build';
    };
    const classifySubagentTool=name=>{
      const k=String(name||'').toLowerCase();
      if(k==='edit_file'||k==='write_file'||k==='patch_file'||k==='apply_patch'||k==='delete_file'||k==='create_file'||k==='multi_edit')return 'edit';
      if(k==='run_command'||k==='shell'||k==='bash'||k==='exec'||k==='terminal')return 'terminal';
      if(k==='web_search'||k==='search_web'||k==='fetch_url')return 'web';
      return 'explore';
    };
    const formatNativeElapsed=ms=>{
      const total=Math.max(0,Math.floor((Number(ms)||0)/1000));
      const hVal=Math.floor(total/3600);
      const mVal=Math.floor((total%3600)/60);
      const sVal=total%60;
      return hVal>0?`${hVal}h ${mVal}m ${sVal}s`:mVal>0?`${mVal}m ${sVal}s`:`${sVal}s`;
    };
    const renderNativeShimmerText=(label,shimmer)=>h('span',{
      className:`${shimmer?'animate-shimmer-text ':''}text-muted-foreground truncate min-w-0`,
      title:label
    },
      h('span',{className:'shimmer-text-mask'},
        h('span',{className:'shimmer-text-content'},label)));
    const formatSubagentToolGroupLabel=(calls,isRunning)=>{
      const list=Array.isArray(calls)?calls:[];
      if(!list.length)return isRunning?text('正在探索','Exploring'):text('探索记录','Explored');
      if(isRunning){
        const latest=list[list.length-1];
        const kind=classifySubagentTool(latest?.name);
        if(kind==='terminal')return text('正在运行命令','Running command');
        if(kind==='edit')return text('正在编辑文件','Editing files');
        if(kind==='web')return subLabel('正在联网搜索','Searching web');
        return text('正在探索','Exploring');
      }
      const exploreFiles=new Set();
      const editFiles=new Set();
      let exploreCount=0;
      let webCount=0;
      let terminalCount=0;
      let editCount=0;
      for(const tc of list){
        const kind=classifySubagentTool(tc?.name);
        const pathVal=typeof tc?.path==='string'&&tc.path.trim()?tc.path.trim():'';
        if(kind==='terminal'){
          terminalCount+=1;
        }else if(kind==='edit'){
          editCount+=1;
          if(pathVal)editFiles.add(pathVal);
        }else if(kind==='web'){
          webCount+=1;
        }else{
          exploreCount+=1;
          if(pathVal)exploreFiles.add(pathVal);
        }
      }
      const zhParts=[];
      const enParts=[];
      if(exploreCount>0||webCount>0){
        if(exploreCount===0&&webCount>0){
          zhParts.push('联网搜索');
          enParts.push('Searched web');
        }else if(exploreFiles.size>0){
          zhParts.push('探索文件');
          enParts.push(exploreFiles.size===1?'Explored file':'Explored files');
        }else{
          zhParts.push('探索记录');
          enParts.push('Explored');
        }
      }
      if(terminalCount>0){
        zhParts.push('运行命令');
        enParts.push(`${enParts.length===0?'Ran':'ran'} ${terminalCount===1?'command':'commands'}`);
      }
      if(editCount>0){
        zhParts.push('编辑文件');
        const targetWord=editFiles.size===1?'file':'files';
        enParts.push(`${enParts.length===0?'Edited':'edited'} ${targetWord}`);
      }
      if(!zhParts.length)return text('已完成','Done');
      return subLabel(zhParts.join('，'),enParts.join(', '));
    };
    const isSubagentToolRunning=tc=>tc?.status==='running'||tc?.ok===null;
    const buildSubagentTurnSegments=(steps,ti,isTurnRunning,hasFinalText)=>{
      const segments=[];
      let openGroup=null;
      const flushGroup=()=>{
        if(openGroup&&openGroup.calls.length>0){
          segments.push(openGroup);
        }
        openGroup=null;
      };
      for(let si=0;si<steps.length;si++){
        const step=steps[si];
        const thinkText=String(step?.thinking||'').trim();
        const calls=Array.isArray(step?.toolCalls)?step.toolCalls:[];
        const stepText=String(step?.text||'').trim();
        const stepStartedAt=Number(step?.startedAt)||0;
        const thinking=thinkText?{
          type:'thinking',key:`${ti}-${si}`,stepIndex:si,thinking:thinkText,
          thinkingDurationMs:Number(step?.thinkingDurationMs)||0,startedAtMs:stepStartedAt,isActive:false
        }:null;

        if(calls.length>0){
          if(!openGroup){
            if(thinking)segments.push(thinking);
            openGroup={
              type:'toolGroup',
              key:`${ti}-tg-${si}`,
              firstStepIndex:si,
              lastStepIndex:si,
              startedAtMs:stepStartedAt||0,
              items:[],
              calls:[],
              isActive:false
            };
          }else{
            openGroup.lastStepIndex=si;
            if(!openGroup.startedAtMs&&stepStartedAt)openGroup.startedAtMs=stepStartedAt;
            if(thinking)openGroup.items.push(thinking);
          }
          for(let ci=0;ci<calls.length;ci++){
            openGroup.items.push({type:'tool',tc:calls[ci],stepIndex:si,callIndex:ci});
            openGroup.calls.push(calls[ci]);
          }
          if(stepText){
            flushGroup();
            segments.push({type:'text',key:`${ti}-${si}`,stepIndex:si,text:stepText});
          }
        }else if(openGroup&&thinking&&!stepText&&si===steps.length-1&&isTurnRunning&&!hasFinalText){
          // 下一步还在思考时保留当前工具组，工具到达后不必重新展开。
          openGroup.items.push({...thinking,isActive:true});
        }else{
          flushGroup();
          if(thinking)segments.push(thinking);
          if(stepText){
            segments.push({type:'text',key:`${ti}-${si}`,stepIndex:si,text:stepText});
          }
        }
      }
      flushGroup();
      if(isTurnRunning&&!hasFinalText&&segments.length>0){
        const last=segments[segments.length-1];
        if(last.type==='toolGroup'||last.type==='thinking'){
          last.isActive=true;
        }
      }
      return segments;
    };
    const fullAccessWarning=(isClaude=false)=>isClaude
      ?text('明确请求后，本机 Claude Code 可跳过权限确认、访问本机文件和网络，并运行命令。','An explicit request can let local Claude Code skip permission prompts, access host files and the network, and execute host commands.')
      :text('本机 Codex 可在明确请求后关闭沙箱，访问本机文件和网络，执行本机命令。','An explicit request can let local Codex run without a sandbox, access host files and the network, and execute host commands.');
    const claudeLocalMcpNotice=()=>text('本机 Claude Code CLI 会继承你已配置的本地 MCP 服务器与钩子，并非完全隔离沙箱。','Local Claude Code CLI inherits your configured local MCP servers and hooks; it is not an isolated sandbox.');
    const subagentPermissionOptions=(isClaude=false)=>[
      {
        value:'read-only',
        icon:'visibility',
        title:text('只读','Read-only'),
        subtitle:text('仅读取、搜索与审查，不修改文件。','Read, search, and review only; never modifies files.')
      },
      {
        value:'workspace-write',
        icon:'edit',
        title:text('编辑代码','Edit code'),
        subtitle:text('允许在工作区内读写文件，不运行命令。','Allow reading and editing workspace files without running commands.')
      },
      {
        value:'workspace-exec',
        icon:'shield',
        title:text('编辑与命令','Edit & run'),
        subtitle:text('允许修改工作区代码并运行终端命令。','Allow editing workspace code and running terminal commands.')
      },
      {value:'full-access',icon:'warning',title:text('完全访问','Full access'),subtitle:fullAccessWarning(isClaude)}
    ];
    const normalizeSubagentQuoteText=raw=>{
      const clean=String(raw||'').replace(/\r\n?/g,'\n').trim();
      if(!clean)return '';
      return clean.length>4000?`${clean.slice(0,4000).trimEnd()}…`:clean;
    };
    const formatSubagentQuotePreview=raw=>String(raw||'').replace(/\s+/g,' ').trim();
    const composeSubagentPromptWithQuotes=(quotes,draft)=>{
      const parts=[];
      if(Array.isArray(quotes)){
        for(const item of quotes){
          const clean=normalizeSubagentQuoteText(typeof item==='string'?item:item?.text);
          if(!clean)continue;
          parts.push(clean.split('\n').map(line=>line?`> ${line}`:'>').join('\n'));
        }
      }
      const body=String(draft||'').trim();
      if(body)parts.push(body);
      return parts.join('\n\n');
    };
    const isNodeInsideElement=(root,node)=>{
      if(!root||!node)return false;
      if(root===node)return true;
      if(typeof root.contains==='function'){
        try{if(root.contains(node))return true;}catch{}
      }
      let cur=node.parentNode||node.parentElement||null;
      for(let depth=0;cur&&depth<64;depth++){
        if(cur===root)return true;
        cur=cur.parentNode||cur.parentElement||null;
      }
      return false;
    };
    const isSubagentQuoteIgnoredTarget=node=>{
      const el=node&&(node.nodeType===1?node:node.parentElement||node.parentNode);
      if(!el)return true;
      const tag=String(el.tagName||'').toUpperCase();
      if(tag==='TEXTAREA'||tag==='INPUT'||tag==='SELECT'||tag==='BUTTON')return true;
      if(el.isContentEditable)return true;
      if(typeof el.closest==='function'&&el.closest('textarea,input,select,button,[contenteditable="true"],[data-testid="agy-subws-quote-btn"],.pt-subws-composer-wrap,.pt-subws-side,.pt-subws-header'))return true;
      return false;
    };
    function SubagentWorkspaceView({initialSessionId='',conversationId='',mode='fullscreen',nativeTab=false,onExitToDashboard,onClose,onToggleFullscreen}){
      useData();
      const isDocked=mode==='docked';
      const NativeK0=getNativeCollapsible();
      const propConvId=String(conversationId||'').trim();
      const activeConvId=isDocked?(propConvId||resolveActiveConversationId()):'';
      const [scopeState,setScopeState]=R.useState(()=>({convId:activeConvId,mode:isDocked&&activeConvId?'session':'all'}));
      const scopeMode=(isDocked&&activeConvId)
        ?(scopeState&&scopeState.convId===activeConvId?scopeState.mode:'session')
        :'all';
      const scopedConvId=(isDocked&&scopeMode==='session')?activeConvId:'';
      const listData=useExternalStatus(scopedConvId);
      const clearState=readExternalClearState(scopedConvId);
      const initialId=String(initialSessionId||'').trim();
      const [lastInitialId,setLastInitialId]=R.useState(initialId);
      const [localSelectedId,setSelectedId]=R.useState(()=>initialId||String(mergeExternalWorkerItems(listData.active,listData.recent)[0]?.sessionId||''));
      // 宿主切换目标时首帧就使用新会话，prop 不变时保留侧栏选择。
      const initialIdChanged=initialId!==lastInitialId;
      const selectedId=initialIdChanged&&initialId?initialId:localSelectedId;
      const [localDetail,setDetail]=R.useState(()=>readExternalDetailSeed(selectedId));
      const detail=selectedId===localSelectedId?localDetail:readExternalDetailSeed(selectedId);
      const [draft,setDraft]=R.useState('');
      const [localQuotes,setQuotes]=R.useState([]);
      const [localSelectionQuote,setSelectionQuote]=R.useState(null);
      const quotes=selectedId===localSelectedId?localQuotes:[];
      const selectionQuote=selectedId===localSelectedId?localSelectionQuote:null;
      if(initialIdChanged){
        setLastInitialId(initialId);
        if(selectedId!==localSelectedId){
          setSelectedId(selectedId);
          setDetail(detail);
          setQuotes([]);
          setSelectionQuote(null);
        }
      }
      const [sending,setSending]=R.useState(false);
      const [aborting,setAborting]=R.useState(false);
      const clearing=clearState.clearing;
      const [sendError,setSendError]=R.useState('');
      const [expandedThinking,setExpandedThinking]=R.useState({});
      const [expandedToolGroups,setExpandedToolGroups]=R.useState({});
      const [expandedTools,setExpandedTools]=R.useState({});
      const [expandedFiles,setExpandedFiles]=R.useState({});
      const [expandedPrompts,setExpandedPrompts]=R.useState({});
      const [copiedResume,setCopiedResume]=R.useState(false);
      const [ctxPopoverOpen,setCtxPopoverOpen]=R.useState(false);
      const [hoveredCtxKey,setHoveredCtxKey]=R.useState(null);
      const [speedPopoverOpen,setSpeedPopoverOpen]=R.useState(false);
      const [permPopoverOpen,setPermPopoverOpen]=R.useState(false);
      const [permissionOverrides,setPermissionOverrides]=R.useState(()=>new Map());
      const [sidebarOpen,setSidebarOpen]=R.useState(true);
      const [nowMs,setNowMs]=R.useState(()=>Date.now());
      const pageRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const feedRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const inputRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const scrollRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const stickToBottomRef=R.useRef?R.useRef(true):R.useState(()=>({current:true}))[0];
      const copyTimerRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const quoteSeqRef=R.useRef?R.useRef(0):R.useState(()=>({current:0}))[0];
      const selectionQuoteRef=R.useRef?R.useRef(selectionQuote):R.useState(()=>({current:selectionQuote}))[0];
      selectionQuoteRef.current=selectionQuote;
      const selectedIdRef=R.useRef?R.useRef(selectedId):R.useState(()=>({current:selectedId}))[0];
      const scopedConvIdRef=R.useRef?R.useRef(scopedConvId):R.useState(()=>({current:scopedConvId}))[0];
      scopedConvIdRef.current=scopedConvId;
      const observedClearVersionRef=R.useRef?R.useRef(externalGlobalClearVersion):R.useState(()=>({current:externalGlobalClearVersion}))[0];
      const unmountedRef=R.useRef?R.useRef(false):R.useState(()=>({current:false}))[0];
      const [pending]=R.useState(()=>({status:new Map(),details:new Map()}));

      const {active:activeItems,recent:recentItems}=splitExternalWorkerLists(listData?.active,listData?.recent);
      const activeIdSet=new Set(activeItems.map(w=>String(w?.sessionId||'')));
      const allItems=mergeExternalWorkerItems(activeItems,recentItems);
      const anyActive=activeItems.length>0;
      const totalAllCount=(Number(listData?.totalActiveCount)||0)+(Number(listData?.totalRecentCount)||0);
      const hasOtherSessions=totalAllCount>allItems.length||allItems.some(isUnattributedWorker);
      const showScopeToggle=Boolean(isDocked&&activeConvId&&(hasOtherSessions||scopeMode==='all'));
      const selectedSummary=allItems.find(w=>String(w?.sessionId||'')===selectedId)||null;
      const detailMatchesScope=workerMatchesScope(detail,scopedConvId);
      const unattributedItems=scopedConvId?allItems.filter(isUnattributedWorker):[];
      const scopedUnattributedRecent=scopedConvId?recentItems.filter(isUnattributedWorker):[];
      const scopedActiveItems=scopedConvId?activeItems.filter(w=>!isUnattributedWorker(w)):activeItems;
      const scopedRecentItems=scopedConvId?recentItems.filter(w=>!isUnattributedWorker(w)):recentItems;
      const selectedDetail=detail&&detailMatchesScope&&String(detail.sessionId||'')===selectedId?detail:null;
      const session=selectedDetail&&selectedSummary
        ?{
          ...selectedDetail,
          status:selectedSummary.status,
          ...(selectedSummary.status==='running'&&selectedSummary.permission?{permission:selectedSummary.permission}:{}),
          ...(selectedSummary.status==='running'&&Object.hasOwn(selectedSummary,'phase')?{phase:selectedSummary.phase}:{})
        }
        :selectedDetail||selectedSummary;
      const effectivePermCeiling=env.options?.()?.externalPermission;
      const forcePermission=env.options?.()?.externalForcePermission===true;
      const permOptions=subagentPermissionOptions(session?.backend==='claude');
      const ceilingIndex=Math.max(0,permOptions.findIndex(opt=>opt.value===effectivePermCeiling));
      const allowedPermIndex=session?.backend==='api'?Math.min(ceilingIndex,permOptions.length-2):ceilingIndex;
      const sessionPerm=session?.permission||session?.effectivePermission||'';
      const needsFullAccessOptIn=['claude','companion'].includes(session?.backend)&&sessionPerm==='full-access';
      const permissionOverride=permissionOverrides.get(selectedId);
      const desiredPermission=permissionOverride||(forcePermission&&effectivePermCeiling)||(needsFullAccessOptIn?'workspace-write':sessionPerm);
      const desiredPermIndex=Math.max(0,permOptions.findIndex(opt=>opt.value===desiredPermission));
      const activePermMeta=permOptions[Math.min(desiredPermIndex,allowedPermIndex)];
      const isSelectedRunning=activeIdSet.has(selectedId)&&isActiveRunningWorker(session);
      const pollDelay=(isSelectedRunning||anyActive)?1200:8000;
      const firstSessionId=String(allItems[0]?.sessionId||'');
      const renderDetailLoading=()=>h('div',{className:'pt-subws-live',role:'status','data-testid':'agy-subws-loading'},subLabel('正在加载对话记录…','Loading conversation…'));

      const clearCopyTimer=()=>{
        if(typeof clearTimeout==='function'&&copyTimerRef.current){
          clearTimeout(copyTimerRef.current);
          copyTimerRef.current=null;
        }
      };
      const clearSelectionQuote=()=>{
        setSelectionQuote(prev=>prev?null:prev);
      };
      const changeSession=next=>{
        if(next===selectedIdRef.current)return;
        selectedIdRef.current=next;
        setSelectedId(next);
        setDetail(readExternalDetailSeed(next));
        setQuotes([]);
        setSelectionQuote(null);
        setSendError('');
        setPermPopoverOpen(false);
        setExpandedThinking({});
        setExpandedToolGroups({});
        setExpandedTools({});
        setExpandedFiles({});
        setExpandedPrompts({});
        stickToBottomRef.current=true;
        setCopiedResume(false);
        setCtxPopoverOpen(false);
        setSpeedPopoverOpen(false);
        clearCopyTimer();
      };
      const refreshStatus=(targetScope=scopedConvIdRef.current)=>{
        if(unmountedRef.current)return;
        const key=externalScopeKey(targetScope);
        if(!pending.status.has(key)){
          const req=refreshExternalStatus(targetScope).finally(()=>pending.status.delete(key));
          pending.status.set(key,req);
        }
        return pending.status.get(key);
      };
      const refreshDetail=reqId=>{
        if(!reqId||unmountedRef.current||typeof env.getExternalWorkerDetail!=='function')return;
        if(!pending.details.has(reqId)){
          const clearVersion=externalGlobalClearVersion;
          const seq=(externalDetailReqSeq.get(reqId)||0)+1;
          externalDetailReqSeq.set(reqId,seq);
          const req=(async()=>{
            try{
              const res=await env.getExternalWorkerDetail(reqId);
              if(externalDetailReqSeq.get(reqId)!==seq)return;
              if(clearVersion!==externalGlobalClearVersion&&wasExternalSessionClearedSince(reqId,clearVersion,res?.session?.parentConversationId||scopedConvIdRef.current))return;
              if(res?.ok&&res.session){
                cacheExternalDetail(reqId,res.session);
              }else if(res?.code==='session-not-found'){
                externalDetailCache.delete(reqId);
              }else return;
              if(!unmountedRef.current&&reqId===selectedIdRef.current)setDetail(res.session||null);
            }catch{}
          })().finally(()=>pending.details.delete(reqId));
          pending.details.set(reqId,req);
        }
        return pending.details.get(reqId);
      };
      const refreshNow=(targetId=selectedId)=>{
        // 发送或中止后重新获取数据，不复用操作前发出的轮询请求。
        const targetScope=scopedConvIdRef.current;
        const scopeKey=externalScopeKey(targetScope);
        const previousStatus=pending.status.get(scopeKey);
        const previousDetail=pending.details.get(targetId);
        return Promise.all([
          previousStatus?previousStatus.then(()=>refreshStatus(targetScope)):refreshStatus(targetScope),
          previousDetail?previousDetail.then(()=>refreshDetail(targetId)):refreshDetail(targetId)
        ]);
      };

      R.useEffect(()=>{
        unmountedRef.current=false;
        return()=>{
          unmountedRef.current=true;
          clearCopyTimer();
        };
      },[]);

      R.useEffect(()=>{
        if(initialId)changeSession(initialId);
      },[initialId]);

      R.useEffect(()=>{
        if(!selectedIdRef.current&&firstSessionId){
          changeSession(firstSessionId);
        }else if(scopedConvId&&selectedIdRef.current&&detail&&String(detail.sessionId||'')===selectedIdRef.current&&!workerMatchesScope(detail,scopedConvId)){
          changeSession(firstSessionId);
        }
      },[selectedId,firstSessionId,scopedConvId]);

      const clearVersion=externalGlobalClearVersion;
      R.useEffect(()=>{
        if(clearVersion===observedClearVersionRef.current)return;
        const prevVersion=observedClearVersionRef.current;
        observedClearVersionRef.current=clearVersion;
        if(selectedIdRef.current&&wasExternalSessionClearedSince(selectedIdRef.current,prevVersion,selectedDetail?.parentConversationId||scopedConvIdRef.current)){
          changeSession(String(allItems[0]?.sessionId||''));
        }
      },[clearVersion]);

      R.useEffect(()=>{
        if(selectedId!==selectedIdRef.current)return;
        void refreshStatus(scopedConvId);
        void refreshDetail(selectedId);
      },[selectedId,scopedConvId]);

      R.useEffect(()=>{
        // 调整轮询频率只更换定时器，不影响已经发出的详情请求。
        const timer=setInterval(()=>{
          void refreshStatus(scopedConvIdRef.current);
          void refreshDetail(selectedIdRef.current);
        },pollDelay);
        return()=>clearInterval(timer);
      },[pollDelay]);

      R.useEffect(()=>{
        if(!isSelectedRunning)return;
        const timer=setInterval(()=>setNowMs(Date.now()),1000);
        return()=>clearInterval(timer);
      },[isSelectedRunning]);

      const handleClosePane=()=>{
        if(typeof onClose==='function')onClose();
        else env.closeExternalSubagent?.();
      };

      const handleToggleMode=()=>{
        if(typeof onToggleFullscreen==='function'){
          onToggleFullscreen(selectedId);
          return;
        }
        if(isDocked){
          if(typeof env.expandExternalSubagentFullscreen==='function')env.expandExternalSubagentFullscreen(selectedId);
          else env.openExternalSubagent?.(selectedId,{fullscreen:true});
        }else{
          if(typeof env.dockExternalSubagent==='function')env.dockExternalSubagent(selectedId);
          else if(typeof onExitToDashboard==='function')onExitToDashboard();
          else env.returnFromPowertools?.();
        }
      };

      R.useEffect(()=>{
        if(typeof document==='undefined'||typeof document.addEventListener!=='function')return;
        const syncSelectionQuote=()=>{
          const feedEl=feedRef.current;
          if(!selectedIdRef.current||!feedEl){clearSelectionQuote();return;}
          const sel=(typeof window!=='undefined'&&typeof window.getSelection==='function'?window.getSelection():null)
            ||(typeof document.getSelection==='function'?document.getSelection():null);
          if(!sel||sel.isCollapsed||(typeof sel.rangeCount==='number'&&sel.rangeCount<=0)){
            clearSelectionQuote();
            return;
          }
          const cleaned=normalizeSubagentQuoteText(typeof sel.toString==='function'?sel.toString():'');
          if(!cleaned){clearSelectionQuote();return;}
          let range=null;
          try{range=typeof sel.getRangeAt==='function'?sel.getRangeAt(0):null;}catch{}
          const anchorNode=sel.anchorNode||range?.startContainer||null;
          const focusNode=sel.focusNode||range?.endContainer||anchorNode;
          if(!isNodeInsideElement(feedEl,anchorNode)||!isNodeInsideElement(feedEl,focusNode)){
            clearSelectionQuote();
            return;
          }
          if(isSubagentQuoteIgnoredTarget(anchorNode)||isSubagentQuoteIgnoredTarget(focusNode)){
            clearSelectionQuote();
            return;
          }
          let rect=range?.getBoundingClientRect?.()||null;
          if((!rect||(!rect.width&&!rect.height))&&typeof range?.getClientRects==='function'){
            const list=range.getClientRects();
            rect=list&&list.length?list[0]:rect;
          }
          if(!rect||(!rect.width&&!rect.height)){clearSelectionQuote();return;}
          const hostRect=pageRef.current?.getBoundingClientRect?.();
          const hasHost=Boolean(hostRect&&Number.isFinite(hostRect.width)&&hostRect.width>0&&Number.isFinite(hostRect.height)&&hostRect.height>0);
          const baseLeft=hasHost?hostRect.left:0;
          const baseTop=hasHost?hostRect.top:0;
          const hostW=hasHost?hostRect.width:(typeof window!=='undefined'&&Number.isFinite(window.innerWidth)&&window.innerWidth>0?window.innerWidth:640);
          const hostH=hasHost?hostRect.height:(typeof window!=='undefined'&&Number.isFinite(window.innerHeight)&&window.innerHeight>0?window.innerHeight:480);
          const minX=Math.min(48,Math.max(12,hostW/2));
          const maxX=Math.max(minX,hostW-48);
          const rawLeft=(rect.left+rect.width/2)-baseLeft;
          const left=Math.max(minX,Math.min(maxX,rawLeft));
          const aboveTop=rect.top-baseTop-36;
          const belowTop=rect.bottom-baseTop+8;
          const rawTop=aboveTop>=46?aboveTop:belowTop;
          const top=Math.max(8,Math.min(Math.max(8,hostH-40),rawTop));
          setSelectionQuote({text:cleaned,left:Math.round(left),top:Math.round(top)});
        };
        const onMouseDown=e=>{
          if(e?.target?.closest?.('[data-testid="agy-subws-quote-btn"]'))return;
          clearSelectionQuote();
        };
        const onEscape=e=>{
          if(!e||e.key!=='Escape'||!selectionQuoteRef.current)return;
          e.preventDefault?.();
          clearSelectionQuote();
        };
        document.addEventListener('selectionchange',syncSelectionQuote);
        document.addEventListener('mouseup',syncSelectionQuote);
        document.addEventListener('keyup',syncSelectionQuote);
        document.addEventListener('mousedown',onMouseDown);
        if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
          window.addEventListener('keydown',onEscape);
          window.addEventListener('resize',clearSelectionQuote);
        }
        return()=>{
          document.removeEventListener?.('selectionchange',syncSelectionQuote);
          document.removeEventListener?.('mouseup',syncSelectionQuote);
          document.removeEventListener?.('keyup',syncSelectionQuote);
          document.removeEventListener?.('mousedown',onMouseDown);
          if(typeof window!=='undefined'&&typeof window.removeEventListener==='function'){
            window.removeEventListener('keydown',onEscape);
            window.removeEventListener('resize',clearSelectionQuote);
          }
        };
      },[selectedId]);

      R.useEffect(()=>{
        if(!isDocked||typeof window==='undefined'||typeof window.addEventListener!=='function')return;
        const onKeyDown=e=>{
          if(!e||e.key!=='Escape'||e.defaultPrevented)return;
          if(selectionQuoteRef.current){
            e.preventDefault?.();
            clearSelectionQuote();
            return;
          }
          if(ctxPopoverOpen||speedPopoverOpen||permPopoverOpen)return;
          const active=document?.activeElement;
          if(active){
            if(active.closest?.('[role="dialog"],[role="listbox"],[role="menu"],[data-testid="agy-ext-subagent-ctx-popover"],[data-testid="agy-ext-subagent-speed-popover"],[data-testid="agy-subws-perm-popover"],[data-testid="agy-external-permission-popover"],[data-testid="agy-quick-popover"]'))return;
            const tag=String(active.tagName||'').toUpperCase();
            if((tag==='INPUT'||tag==='TEXTAREA')&&String(active.value||'').trim().length>0)return;
            if(active.isContentEditable&&String(active.textContent||'').trim().length>0)return;
          }
          if(typeof document?.querySelector==='function'&&document.querySelector('[data-testid="agy-ext-subagent-ctx-popover"],[data-testid="agy-ext-subagent-speed-popover"],[data-testid="agy-subws-perm-popover"],[data-testid="agy-external-permission-popover"]'))return;
          e.preventDefault?.();
          handleClosePane();
        };
        window.addEventListener('keydown',onKeyDown);
        return()=>{window.removeEventListener?.('keydown',onKeyDown);};
      },[isDocked,ctxPopoverOpen,speedPopoverOpen,permPopoverOpen]);

      const attachQuote=rawText=>{
        const cleaned=normalizeSubagentQuoteText(rawText);
        if(!cleaned)return;
        const id=`q_${++quoteSeqRef.current}`;
        setQuotes(prev=>[...prev,{id,text:cleaned}]);
        setSelectionQuote(null);
        setSendError('');
        try{
          const sel=(typeof window!=='undefined'&&typeof window.getSelection==='function'?window.getSelection():null)
            ||(typeof document!=='undefined'&&typeof document.getSelection==='function'?document.getSelection():null);
          sel?.removeAllRanges?.();
        }catch{}
        if(!isSelectedRunning)inputRef.current?.focus?.();
      };
      const removeQuote=id=>{
        setQuotes(prev=>prev.filter(q=>q.id!==id));
      };

      const selectSession=sid=>{
        const next=String(sid||'').trim();
        if(!next)return;
        if(next===selectedIdRef.current){setPermPopoverOpen(false);return;}
        changeSession(next);
        if(isDocked)env.selectAuxSubagent?.(next);
      };

      const handleSend=async()=>{
        const prevDraft=String(draft||'');
        const prevQuotes=quotes;
        const prompt=composeSubagentPromptWithQuotes(prevQuotes,prevDraft);
        if(!selectedId||!prompt||sending||isSelectedRunning||typeof env.sendExternalWorkerMessage!=='function')return;
        setSending(true);
        setSendError('');
        setDraft('');
        setQuotes([]);
        setSelectionQuote(null);
        if(inputRef.current?.style)inputRef.current.style.height='auto';
        try{
          const res=await env.sendExternalWorkerMessage(selectedId,prompt,permissionOverride?activePermMeta.value:undefined);
          if(res?.ok===false){
            setDraft(prevDraft);
            setQuotes(prevQuotes);
            setSendError(res.code==='invalid-permission'
              ?text('工作区权限无效','Invalid workspace permission')
              :(res.error||text('发送失败','Failed to send message')));
          }else{
            await refreshNow(selectedId);
            if(permissionOverride)setPermissionOverrides(prev=>{
              if(prev.get(selectedId)!==permissionOverride)return prev;
              const next=new Map(prev);
              next.delete(selectedId);
              return next;
            });
          }
        }catch(err){
          setDraft(prevDraft);
          setQuotes(prevQuotes);
          setSendError(err?.message||text('发送失败','Failed to send message'));
        }finally{
          setSending(false);
        }
      };

      const handleAbort=async()=>{
        if(!selectedId||aborting||typeof env.abortExternalWorker!=='function')return;
        setAborting(true);
        try{
          await env.abortExternalWorker(selectedId);
          await refreshNow(selectedId);
        }catch{}
        finally{setAborting(false);}
      };

      const turns=Array.isArray(session?.turns)?session.turns:[];
      const isLoadingDetail=!selectedDetail&&Boolean(selectedSummary)&&turns.length===0;
      const modelLabel=subagentModelLabel(session);
      const roleTitle=String(session?.role||'').trim()||modelLabel||text('子智能体 (Powertools)','Subagents (Powertools)');
      const effortLabel=typeof session?.reasoningEffort==='string'?session.reasoningEffort.trim():'';
      const serviceTierLabel=codexServiceTierToken(session?.serviceTier);
      const resumeCmd=typeof session?.resumeCommand==='string'?session.resumeCommand.trim():'';
      const backendLabel=session?.backend==='claude'?'Claude Code':(session?.backend==='codex'?'Codex':(session?.backend==='companion'?(session?.providerName||session?.adapterId||text('伴生插件','Companion mod')):(session?'API':'')));
      const sessionCw=resolveSubagentContext(session);
      const cumInput=(Number(session?.usage?.inputTokens)||0)||turns.reduce((acc,tr)=>acc+(Number(tr?.usage?.inputTokens)||0),0);
      const cumOutput=(Number(session?.usage?.outputTokens)||0)||turns.reduce((acc,tr)=>acc+(Number(tr?.usage?.outputTokens)||0),0);
      const totalTokens=subagentTokenTotal(session?.usage)||(turns.reduce((acc,tr)=>acc+subagentTokenTotal(tr?.usage),0));
      const totalSteps=turns.reduce((acc,tr)=>acc+(Array.isArray(tr?.steps)?tr.steps.length:0),0)||Number(session?.step)||0;
      const turnCount=turns.length||Number(session?.turnCount)||(totalSteps>0?1:0);
      const totalDurMs=isSelectedRunning&&session?.startedAt
        ?Math.max(Number(session.durationMs)||0,nowMs-Number(session.startedAt))
        :(Number(session?.durationMs)||turns.reduce((acc,tr)=>acc+(Number(tr?.durationMs)||0),0));
      const durText=formatSubagentDuration(totalDurMs);
      const rawSpeed=Number(session?.speedTps);
      const speedVal=Number.isFinite(rawSpeed)&&rawSpeed>0?rawSpeed:null;
      const speedText=speedVal!=null?`${stripTrailingZero(speedVal.toFixed(1))} tok/s`:'';
      const statusText=session?.status==='stale'?subLabel('已失联','Stale'):session?.status==='aborted'?text('已中止','Aborted'):session?.status==='timeout'?text('已超时','Timed out'):session?.status==='failed'?text('失败','Failed'):'';
      const hasTurnFiles=turns.some(tr=>Array.isArray(tr?.touchedFiles)&&tr.touchedFiles.length>0);
      const sessionFiles=!hasTurnFiles&&Array.isArray(session?.touchedFiles)?session.touchedFiles:[];

      const handleCopyResume=async()=>{
        if(!resumeCmd)return;
        try{
          if(typeof navigator?.clipboard?.writeText==='function'){
            await navigator.clipboard.writeText(resumeCmd);
          }
          setCopiedResume(true);
          if(typeof clearTimeout==='function'&&copyTimerRef.current){
            clearTimeout(copyTimerRef.current);
            copyTimerRef.current=null;
          }
          if(typeof setTimeout==='function'){
            copyTimerRef.current=setTimeout(()=>{
              setCopiedResume(false);
              copyTimerRef.current=null;
            },2000);
          }
        }catch{}
      };

      const renderContextPopoverBody=()=>{
        const pct=sessionCw?.usedPercent;
        const usedTok=Math.max(0,Number(sessionCw?.usedTokens)||0);
        const maxTok=Math.max(0,Number(sessionCw?.maxTokens)||0);
        const freeTok=maxTok>0?Math.max(0,maxTok-usedTok):0;
        const usedPctNum=pct!=null?Math.min(100,Math.max(0,Number(pct))):null;
        const freePctNum=usedPctNum!=null?Math.max(0,100-usedPctNum):null;
        const usedHeadline=usedPctNum==null
          ?(usedTok>0?n(usedTok):'-')
          :text(`已使用 ${formatSubagentPct(usedPctNum)}`,`${formatSubagentPct(usedPctNum)} used`);
        const unknownUsage=Boolean(sessionCw?.unknown);
        const capacityRight=maxTok>0?`${unknownUsage?'-':n(usedTok)} / ${n(maxTok)}`:(usedTok>0?n(usedTok):'');
        const usedColor=usedPctNum!=null&&usedPctNum>=95?'var(--error)':usedPctNum!=null&&usedPctNum>=80?'var(--warning)':'#2563eb';
        const cachedTok=Math.max(0,Number(sessionCw?.cachedTokens)||0);
        const newTok=Math.max(0,Number(sessionCw?.newInputTokens)||0);
        const stepInTotal=cachedTok+newTok;
        const cachedShare=stepInTotal>0?Math.min(100,Math.max(0,(cachedTok/stepInTotal)*100)):0;
        const newShare=stepInTotal>0?Math.max(0,100-cachedShare):0;
        const stepCachePct=stepInTotal>0?`${cachedShare.toFixed(1)}%`:null;
        const stepNewPct=stepInTotal>0?`${newShare.toFixed(1)}%`:null;
        const rows=unknownUsage?[]:[
          {key:'used',label:text('消息','Messages'),tokens:usedTok,percent:usedPctNum,color:usedColor,isFree:false},
          ...(maxTok>0?[{key:'free',label:text('剩余空间','Free space'),tokens:freeTok,percent:freePctNum,color:'var(--secondary)',isFree:true}]:[])
        ];
        return h('div',{className:'flex flex-col px-1.5 pt-1 pb-1','data-testid':'agy-ext-context-breakdown'},
          h('div',{className:'flex items-center justify-between gap-2 mb-1.5'},
            h('span',{className:'text-compact text-muted-foreground'},text('上下文窗口','Context'))),
          h('div',{className:'flex items-baseline justify-between gap-3 mb-2 tabular-nums'},
            h('span',{className:'text-sm font-semibold text-foreground',translate:'no'},usedHeadline),
            capacityRight&&h('span',{className:'text-compact text-muted-foreground whitespace-nowrap',translate:'no'},capacityRight)),
          h('div',{
            style:{display:'flex',height:7,gap:1,borderRadius:9999,overflow:'hidden',background:'var(--secondary)',marginBottom:8},
            role:usedPctNum==null?'img':'meter',
            'aria-label':text('上下文窗口','Context window'),
            'aria-valuenow':usedPctNum??undefined,
            'aria-valuemin':0,
            'aria-valuemax':100
          },
            usedPctNum!=null&&usedPctNum>0&&h('span',{
              className:'agy-ctx-seg',
              'data-testid':'agy-ext-ctx-seg-used',
              'data-active':hoveredCtxKey==='used'?'true':undefined,
              'data-dimmed':hoveredCtxKey&&hoveredCtxKey!=='used'?'true':undefined,
              onMouseEnter:()=>setHoveredCtxKey('used'),
              onMouseLeave:()=>setHoveredCtxKey(null),
              style:{width:`${Math.max(0.4,usedPctNum)}%`,background:usedColor,height:'100%'}
            })),
          h('div',{className:'flex flex-col gap-0.5'},
            ...rows.map(row=>h('div',{
              key:row.key,
              className:'agy-ctx-row flex items-center gap-2.5 text-compact tabular-nums',
              'data-testid':`agy-ext-ctx-row-${row.key}`,
              'data-active':hoveredCtxKey===row.key?'true':undefined,
              'data-dimmed':hoveredCtxKey&&hoveredCtxKey!==row.key?'true':undefined,
              onMouseEnter:()=>setHoveredCtxKey(row.key),
              onMouseLeave:()=>setHoveredCtxKey(null)
            },
              h('span',{style:{width:10,height:10,borderRadius:2.5,flexShrink:0,background:row.color,boxShadow:row.isFree?'inset 0 0 0 1px var(--border)':'none'}}),
              h('span',{className:'flex-1 min-w-0 truncate text-secondary-foreground'},row.label),
              h('span',{className:'text-muted-foreground text-right whitespace-nowrap',translate:'no'},n(row.tokens)),
              h('span',{className:'text-foreground font-medium text-right whitespace-nowrap',translate:'no',style:{minWidth:'3.4em'}},row.percent==null?'-':`${Number(row.percent).toFixed(1)}%`)))),
          stepInTotal>0&&h('div',{className:'flex flex-col gap-0.5 mt-2 pt-2 border-t border-border','data-testid':'agy-ext-step-cache-breakdown'},
            h('div',{
              className:'agy-step-cache-bar',
              'data-testid':'agy-ext-subagent-cache-bar',
              role:'img',
              'aria-label':text(`本步输入缓存复用 ${stepCachePct}，新增 ${stepNewPct}`,`Step input: ${stepCachePct} cached, ${stepNewPct} new`)
            },
              cachedShare>0&&h('span',{className:'agy-step-cache-seg',style:{width:`${cachedShare.toFixed(2)}%`,background:'var(--primary)',borderRadius:newShare>0?'9999px 2px 2px 9999px':'9999px'}}),
              newShare>0&&h('span',{className:'agy-step-cache-seg',style:{width:`${newShare.toFixed(2)}%`,background:'var(--chart-2, var(--warning))',borderRadius:cachedShare>0?'2px 9999px 9999px 2px':'9999px'}})),
            h('div',{className:'flex items-center gap-2.5 py-0.5 text-compact tabular-nums'},
              h('span',{style:{width:8,height:8,borderRadius:9999,flexShrink:0,background:'var(--primary)'}}),
              h('span',{className:'flex-1 min-w-0 truncate text-secondary-foreground'},text('缓存复用上下文','Cached context')),
              h('span',{className:'text-muted-foreground text-right whitespace-nowrap',translate:'no'},n(cachedTok)),
              h('span',{className:'text-foreground font-medium text-right whitespace-nowrap',translate:'no',style:{minWidth:'3.4em'}},stepCachePct)),
            h('div',{className:'flex items-center gap-2.5 py-0.5 text-compact tabular-nums'},
              h('span',{style:{width:8,height:8,borderRadius:9999,flexShrink:0,background:'var(--chart-2, var(--warning))'}}),
              h('span',{className:'flex-1 min-w-0 truncate text-secondary-foreground'},text('本步新增输入','New input')),
              h('span',{className:'text-muted-foreground text-right whitespace-nowrap',translate:'no'},n(newTok)),
              h('span',{className:'text-foreground font-medium text-right whitespace-nowrap',translate:'no',style:{minWidth:'3.4em'}},stepNewPct))),
          h('div',{className:'flex flex-col gap-0.5 mt-2 pt-2 border-t border-border'},
            h('div',{className:'flex items-center justify-between gap-2.5 py-0.5 text-compact tabular-nums'},
              h('span',{className:'text-secondary-foreground'},text('累计输入','Total input')),
              h('span',{className:'text-foreground font-medium whitespace-nowrap',translate:'no'},n(cumInput))),
            h('div',{className:'flex items-center justify-between gap-2.5 py-0.5 text-compact tabular-nums'},
              h('span',{className:'text-secondary-foreground'},text('累计输出','Total output')),
              h('span',{className:'text-foreground font-medium whitespace-nowrap',translate:'no'},n(cumOutput))),
            h('div',{className:'flex items-center justify-between gap-2.5 py-0.5 text-compact tabular-nums'},
              h('span',{className:'text-secondary-foreground'},text('累计 Token','Total tokens')),
              h('span',{className:'text-foreground font-medium whitespace-nowrap',translate:'no'},n(totalTokens)))));
      };

      const renderSpeedPopoverBody=()=>h(R.Fragment,null,
        h('div',{className:'pt-subws-pop-head'},
          h('span',{className:'pt-subws-pop-title'},text('子智能体统计','Subagent telemetry')),
          modelLabel&&h('span',{className:'pt-ext-model-pill',translate:'no'},modelLabel)),
        h('div',{className:'pt-subws-pop-rows'},
          h('div',{className:'pt-subws-pop-row'},
            h('span',{className:'pt-subws-pop-row-label'},text('生成速度','Generation speed')),
            h('span',{className:'pt-subws-pop-row-val',translate:'no',style:{color:speedVal!=null?subagentSpeedColor(speedVal):undefined}},speedText||'-')),
          h('div',{className:'pt-subws-pop-row'},
            h('span',{className:'pt-subws-pop-row-label'},text('总用时','Total time')),
            h('span',{className:'pt-subws-pop-row-val',translate:'no'},durText||'-')),
          h('div',{className:'pt-subws-pop-row'},
            h('span',{className:'pt-subws-pop-row-label'},text('轮次 / 步数','Turns / steps')),
            h('span',{className:'pt-subws-pop-row-val',translate:'no'},`${turnCount} / ${totalSteps}`)),
          h('div',{className:'pt-subws-pop-row'},
            h('span',{className:'pt-subws-pop-row-label'},text('缓存命中','Cache hit')),
            h('span',{className:'pt-subws-pop-row-val',translate:'no'},sessionCw?.cacheHitPercent!=null?formatSubagentPct(sessionCw.cacheHitPercent):'-')),
          h('div',{className:'pt-subws-pop-row'},
            h('span',{className:'pt-subws-pop-row-label'},text('累计 Token','Total tokens')),
            h('span',{className:'pt-subws-pop-row-val',translate:'no'},totalTokens>0?n(totalTokens):'-'))));

      const renderChangedFilesCard=(rawFiles,cardKey)=>{
        if(!Array.isArray(rawFiles)||!rawFiles.length)return null;
        const files=rawFiles.map(f=>typeof f==='string'?{path:f,added:0,removed:0}:{path:String(f?.path||''),added:Number(f?.added)||0,removed:Number(f?.removed)||0}).filter(f=>f.path);
        if(!files.length)return null;
        const addedSum=files.reduce((s,f)=>s+f.added,0);
        const removedSum=files.reduce((s,f)=>s+f.removed,0);
        const filesKey=`${selectedId}:${cardKey}`;
        const filesOpen=Boolean(expandedFiles[filesKey]);
        const countLabel=text(`${files.length} 个文件已更改`,files.length===1?'1 file changed':`${files.length} files changed`);
        const filesListEl=h('div',{className:'pt-subws-files-list','data-testid':`agy-subws-files-list-${cardKey}`},
          ...files.map((f,fi)=>h('div',{key:`f-${fi}`,className:'pt-subws-file-row'},
            h('span',{className:'pt-subws-file-path',translate:'no','data-pt-tip':f.path,'data-pt-tip-place':'top'},f.path),
            (f.added>0||f.removed>0)&&h('span',{className:'pt-subws-file-diff',translate:'no'},
              f.added>0&&h('span',{className:'pt-diff-add'},`+${f.added}`),
              f.removed>0&&h('span',{className:'pt-diff-del'},`-${f.removed}`)))));
        if(NativeK0){
          return h('div',{key:`files-${cardKey}`,className:'pt-subws-files-card','data-testid':`agy-subws-files-${cardKey}`},
            h(NativeK0,{
              key:`files-${filesKey}`,
              defaultExpanded:false,
              dataTestId:`agy-subws-files-toggle-${cardKey}`,
              trigger:expanded=>h('span',{className:'pt-subws-k0-files','data-expanded':expanded?'true':'false'},
                h('span',null,countLabel),
                (addedSum>0||removedSum>0)&&h('span',{className:'pt-diff-add',translate:'no'},`+${addedSum}`),
                (addedSum>0||removedSum>0)&&h('span',{className:'pt-diff-del',translate:'no'},`-${removedSum}`))
            },filesListEl));
        }
        return h('details',{key:`files-${filesKey}`,className:'pt-subws-files-card pt-subws-details','data-testid':`agy-subws-files-${cardKey}`,open:filesOpen||undefined},
          h('summary',{
            className:'pt-subws-files-btn',
            'aria-expanded':filesOpen,
            'data-testid':`agy-subws-files-toggle-${cardKey}`,
            onClick:e=>{e?.preventDefault?.();setExpandedFiles(prev=>({...prev,[filesKey]:!prev[filesKey]}));}
          },
            h('span',null,countLabel),
            (addedSum>0||removedSum>0)&&h('span',{className:'pt-diff-add',translate:'no'},`+${addedSum}`),
            (addedSum>0||removedSum>0)&&h('span',{className:'pt-diff-del',translate:'no'},`-${removedSum}`),
            icon('chevron_right',15,{className:'pt-subws-think-chev','aria-hidden':true,style:{marginLeft:'auto',color:'var(--muted-foreground)'}})),
          filesOpen&&filesListEl);
      };

      const renderToolCall=(tc,ti,si,ci)=>{
        const toolKey=`${ti}-${si}-${ci}`;
        const toolStateKey=`${selectedId}:${toolKey}`;
        const toolOpen=Boolean(expandedTools[toolStateKey]);
        const isRunning=isSubagentToolRunning(tc);
        const isFailed=!isRunning&&tc?.ok===false;
        const dataOk=isRunning?undefined:isFailed?'false':'true';
        const name=String(tc?.name||'tool');
        const targetText=tc?.path?baseNameOf(tc.path):String(tc?.summary||'');
        const cleanSummary=!isFailed&&/^exit 0\b/i.test(targetText)?(typeof tc?.args?.command==='string'?tc.args.command.replace(/^["']?[^"']*pwsh(?:\.exe)?["']?\s+-Command\s+/i,'').replace(/^['"]|['"]$/g,'').trim().slice(0,90):''):targetText;
        const added=Number(tc?.added)||0;
        const removed=Number(tc?.removed)||0;
        const dur=formatStepDur(Number(tc?.durationMs));
        const argsText=tc?.args==null?'':(typeof tc.args==='string'?tc.args:JSON.stringify(tc.args,null,2));
        const outputText=tc?.output==null?'':(typeof tc.output==='string'?tc.output:JSON.stringify(tc.output,null,2));
        const hasDetail=Boolean(argsText||outputText);
        const toolIconName=subagentToolIcon(name);
        const rowInner=(withChev)=>h(R.Fragment,null,
          isRunning?icon('progress_activity',13,{className:'animate-spin',style:{color:'var(--muted-foreground)',flexShrink:0}})
            :(!isFailed&&toolIconName==='web'
              ?globeIcon(13,{style:{color:'var(--muted-foreground)',flexShrink:0,display:'block'}})
              :icon(isFailed?'error':toolIconName,13,{style:{color:isFailed?'var(--error)':'var(--muted-foreground)',flexShrink:0}})),
          h('span',{className:'pt-subws-tool-name',translate:'no'},name),
          cleanSummary&&h('span',{className:'pt-subws-tool-summary',translate:'no','data-pt-tip':tc?.path||cleanSummary,'data-pt-tip-place':'top'},cleanSummary),
          h('span',{className:'pt-subws-tool-meta'},
            added>0&&h('span',{className:'pt-diff-add',translate:'no'},`+${added}`),
            removed>0&&h('span',{className:'pt-diff-del',translate:'no'},`-${removed}`),
            dur&&h('span',{translate:'no'},dur),
            withChev&&hasDetail&&icon('chevron_right',14,{className:'pt-subws-think-chev','aria-hidden':true})));
        if(!hasDetail){
          return h('div',{key:`tc-${toolKey}`,className:'pt-subws-tool','data-ok':dataOk,'data-testid':`agy-subws-tool-${toolKey}`},
            h('div',{className:'pt-subws-tool-btn','data-testid':`agy-subws-tool-toggle-${toolKey}`,style:{cursor:'default'}},rowInner(false)));
        }
        const detailEl=h('div',{className:'pt-subws-tool-detail','data-testid':`agy-subws-tool-detail-${toolKey}`},
          argsText&&h(R.Fragment,null,
            h('div',{className:'pt-subws-tool-label'},text('参数','Arguments')),
            h('pre',{className:'pt-subws-pre',translate:'no'},argsText)),
          outputText&&h(R.Fragment,null,
            h('div',{className:'pt-subws-tool-label'},text('输出','Output')),
            h('pre',{className:'pt-subws-pre',translate:'no'},outputText)));
        if(NativeK0){
          return h('div',{key:`tc-${toolKey}`,className:'pt-subws-tool','data-ok':dataOk,'data-testid':`agy-subws-tool-${toolKey}`},
            h(NativeK0,{
              key:`tc-${toolStateKey}`,
              defaultExpanded:false,
              dataTestId:`agy-subws-tool-toggle-${toolKey}`,
              trigger:expanded=>h('span',{className:'pt-subws-k0-row','data-expanded':expanded?'true':'false'},rowInner(false))
            },detailEl));
        }
        return h('details',{key:`tc-${toolStateKey}`,className:'pt-subws-tool pt-subws-details','data-ok':dataOk,'data-testid':`agy-subws-tool-${toolKey}`,open:toolOpen||undefined},
          h('summary',{
            className:'pt-subws-tool-btn',
            'aria-expanded':toolOpen,
            'data-testid':`agy-subws-tool-toggle-${toolKey}`,
            onClick:e=>{e?.preventDefault?.();setExpandedTools(prev=>({...prev,[toolStateKey]:!prev[toolStateKey]}));}
          },rowInner(true)),
          toolOpen&&detailEl);
      };

      const renderThinkingNode=seg=>{
        const thinkKey=seg.key;
        const thinkStateKey=`${selectedId}:${thinkKey}`;
        const thinkOpen=expandedThinking[thinkStateKey]??Boolean(seg.isActive);
        const thinkSec=Number(seg.thinkingDurationMs)>=1000?Math.max(1,Math.round(Number(seg.thinkingDurationMs)/1000)):0;
        const thinkLabel=seg.isActive
          ?text('正在思考…','Thinking…')
          :(thinkSec>0
              ?subLabel(`思考了 ${thinkSec} 秒`,`Thought for ${thinkSec}s`)
              :text('思考过程','Thinking'));
        const bodyEl=h('div',{className:'pt-subws-think-body','data-testid':`agy-subws-thinking-body-${thinkKey}`},seg.thinking);
        if(NativeK0){
          return h('div',{key:`think-${thinkKey}`,className:'pt-subws-k0-wrap'},
            h(NativeK0,{
              key:`think-${thinkStateKey}`,
              defaultExpanded:Boolean(seg.isActive),
              isActive:Boolean(seg.isActive),
              maxHeight:200,
              autoScroll:true,
              smoothScroll:false,
              dataTestId:`agy-subws-thinking-toggle-${thinkKey}`,
              trigger:expanded=>h(R.Fragment,null,
                renderNativeShimmerText(thinkLabel,Boolean(seg.isActive)&&!expanded))
            },bodyEl));
        }
        return h('details',{key:`think-${thinkStateKey}`,className:'pt-subws-details',open:thinkOpen||undefined},
          h('summary',{
            className:'pt-subws-think-btn',
            'aria-expanded':thinkOpen,
            'data-testid':`agy-subws-thinking-toggle-${thinkKey}`,
            onClick:e=>{e?.preventDefault?.();setExpandedThinking(prev=>({...prev,[thinkStateKey]:!thinkOpen}));}
          },
            renderNativeShimmerText(thinkLabel,Boolean(seg.isActive)&&!thinkOpen),
            icon('chevron_right',14,{className:'pt-subws-think-chev','aria-hidden':true})),
          thinkOpen&&bodyEl);
      };

      const renderToolGroup=(seg,ti,turnStartedAt)=>{
        const groupKey=seg.key;
        const groupStateKey=`${selectedId}:${groupKey}`;
        const groupOpen=expandedToolGroups[groupStateKey]??Boolean(seg.isActive);
        const groupLabel=formatSubagentToolGroupLabel(seg.calls,Boolean(seg.isActive));
        const failedCount=seg.calls.filter(tc=>tc?.ok===false&&!isSubagentToolRunning(tc)).length;
        const startedAtMs=Number(seg.startedAtMs)||Number(turnStartedAt)||0;
        const innerList=h('div',{className:'flex flex-col gap-0.5 pt-subws-group-list','data-testid':`agy-subws-tool-group-list-${groupKey}`},
          ...seg.items.map(item=>item.type==='thinking'
            ?renderThinkingNode(item)
            :renderToolCall(item.tc,ti,item.stepIndex,item.callIndex)));
        const buildTriggerContent=expanded=>h(R.Fragment,null,
          renderNativeShimmerText(groupLabel,Boolean(seg.isActive)&&!expanded),
          seg.isActive&&startedAtMs>0&&h('span',{
            'data-testid':'tool-group-elapsed',
            className:'shrink-0 pl-1.5 text-muted-foreground tabular-nums'
          },formatNativeElapsed(nowMs-startedAtMs)),
          !seg.isActive&&failedCount>0&&h('span',{className:'pt-subws-group-err',translate:'no'},subLabel(`${failedCount} 项失败`,`${failedCount} failed`)));
        if(NativeK0){
          return h('div',{key:`tg-${groupKey}`,className:'pt-subws-k0-wrap','data-testid':`agy-subws-tool-group-${groupKey}`,'data-active':seg.isActive?'true':'false'},
            h(NativeK0,{
              defaultExpanded:Boolean(seg.isActive),
              isActive:Boolean(seg.isActive),
              key:`tg-${groupStateKey}`,
              maxHeight:500,
              autoScroll:true,
              smoothScroll:false,
              dataTestId:`agy-subws-tool-group-toggle-${groupKey}`,
              'aria-label':groupLabel,
              trigger:buildTriggerContent
            },innerList));
        }
        return h('details',{key:`tg-${groupStateKey}`,className:'pt-subws-details','data-testid':`agy-subws-tool-group-${groupKey}`,'data-active':seg.isActive?'true':'false',open:groupOpen||undefined},
          h('summary',{
            className:'pt-subws-group-btn',
            'aria-expanded':groupOpen,
            'aria-label':groupLabel,
            'data-testid':`agy-subws-tool-group-toggle-${groupKey}`,
            onClick:e=>{e?.preventDefault?.();setExpandedToolGroups(prev=>({...prev,[groupStateKey]:!groupOpen}));}
          },
            buildTriggerContent(groupOpen),
            icon('chevron_right',14,{className:'pt-subws-think-chev','aria-hidden':true})),
          groupOpen&&innerList);
      };

      const renderTurn=(turn,ti)=>{
        const steps=Array.isArray(turn?.steps)?turn.steps:[];
        const rawPrompt=String(turn?.prompt||'');
        const isLongPrompt=rawPrompt.length>320||rawPrompt.split('\n').length>4;
        const promptKey=`${selectedId}:${ti}`;
        const promptOpen=Boolean(expandedPrompts[promptKey]);
        const finalText=String(turn?.finalText||'').trim();
        let lastTextStepIdx=-1;
        let lastStepText='';
        let lastStepRawLength=0;
        const rawStepTexts=[];
        const trimmedStepTexts=[];
        for(let si=0;si<steps.length;si++){
          const raw=typeof steps[si]?.text==='string'?steps[si].text:'';
          const trimmed=raw.trim();
          if(raw)rawStepTexts.push(raw);
          if(trimmed){
            lastTextStepIdx=si;
            lastStepText=trimmed;
            lastStepRawLength=raw.length;
            trimmedStepTexts.push(trimmed);
          }
        }
        const finalMatchesTruncatedLast=Boolean(
          finalText&&lastStepText&&lastStepRawLength>=65536&&
          finalText.length>lastStepText.length&&finalText.startsWith(lastStepText)
        );
        const finalAlreadyInSteps=Boolean(
          finalText&&(
            finalText===lastStepText||
            finalMatchesTruncatedLast||
            (trimmedStepTexts.length>1&&(finalText===trimmedStepTexts.join('\n')||finalText===rawStepTexts.join('\n').trim()))
          )
        );
        const renderSteps=finalMatchesTruncatedLast
          ?steps.map((s,idx)=>idx===lastTextStepIdx?{...s,text:finalText}:s)
          :steps;
        const showFinal=Boolean(finalText&&!finalAlreadyInSteps);
        const isLastTurn=ti===turns.length-1;
        const isTurnTerminal=['completed','failed','timeout','aborted','stale'].includes(turn?.status);
        const isTurnRunning=isLastTurn&&!isTurnTerminal&&isSelectedRunning;
        const segments=buildSubagentTurnSegments(renderSteps,ti,isTurnRunning,showFinal);
        return h('div',{key:turn?.id||`turn-${ti}`,className:'pt-subws-turn','data-testid':`agy-subws-turn-${ti}`},
          rawPrompt&&h('div',{className:'pt-ext-user-bubble-row'},
            h('div',{className:'pt-ext-user-bubble-frame','data-testid':`agy-subws-prompt-frame-${ti}`},
              isLongPrompt
                ?h('div',{className:'pt-ext-user-bubble-inner','data-testid':`agy-subws-prompt-${ti}`},
                    h('div',{className:!promptOpen?'pt-ext-prompt-clamped':undefined},rawPrompt),
                    h('button',{
                      type:'button',
                      className:'pt-ext-prompt-toggle',
                      'data-testid':`agy-subws-prompt-toggle-${ti}`,
                      onClick:()=>setExpandedPrompts(prev=>({...prev,[promptKey]:!prev[promptKey]}))
                    },promptOpen?text('收起','Collapse'):text('展开','Expand')))
                :h('div',{className:'pt-ext-user-bubble-inner','data-testid':`agy-subws-prompt-${ti}`},rawPrompt))),
          ...segments.map(seg=>{
            if(seg.type==='thinking')return renderThinkingNode(seg);
            if(seg.type==='toolGroup')return renderToolGroup(seg,ti,turn?.startedAt);
            return h(NativeSubagentMarkdown,{key:`md-${seg.key}`,markdown:seg.text,className:'pt-subws-md',testId:`agy-subws-step-text-${seg.key}`});
          }),
          showFinal&&h(NativeSubagentMarkdown,{markdown:finalText,className:'pt-subws-md',testId:`agy-subws-final-${ti}`}),
          turn?.error&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert','data-testid':`agy-subws-turn-error-${ti}`},String(turn.error)),
          renderChangedFilesCard(turn?.touchedFiles,String(ti)));
      };

      const livePhaseLabel=session?.phase==='thinking'
        ?text('正在思考…','Thinking…')
        :(session?.phase==='tool'
            ?subLabel('正在执行工具…','Running tools…')
            :(session?.phase==='starting'
                ?subLabel('正在启动…','Starting…')
                :(session?.phase&&!['running','answering','finishing'].includes(session.phase)?String(session.phase):text('正在执行…','Running…'))));

      const showCtxTrigger=Boolean(session&&(sessionCw?.usedPercent!=null||totalTokens>0));
      const ctxTriggerColor=sessionCw?.usedPercent!=null?subagentContextColor(sessionCw.usedPercent):'var(--muted-foreground)';
      const ctxTriggerLabel=sessionCw?.usedPercent!=null?formatSubagentPct(sessionCw.usedPercent):n(totalTokens);
      const ctxTriggerBtn=showCtxTrigger?h('button',{
        type:'button',
        className:'pt-subws-metric-btn',
        'data-testid':'agy-ext-subagent-ctx-trigger',
        'aria-label':text('上下文窗口','Context window'),
        'aria-expanded':ctxPopoverOpen,
        'data-pt-tip':buildSubagentContextTip(session,sessionCw),
        'data-pt-tip-place':'top',
        style:{color:ctxTriggerColor},
        onClick:typeof HC==='function'?undefined:()=>{setCtxPopoverOpen(v=>!v);setSpeedPopoverOpen(false);setPermPopoverOpen(false);}
      },
        h(SubagentContextRing,{pct:sessionCw?.usedPercent??0,size:15,showLabel:false}),
        h('span',{translate:'no'},ctxTriggerLabel)):null;
      const ctxTriggerEl=ctxTriggerBtn&&(typeof HC==='function'
        ?h(HC,{open:ctxPopoverOpen,onOpenChange:next=>{setCtxPopoverOpen(Boolean(next));if(next){setSpeedPopoverOpen(false);setPermPopoverOpen(false);}},placement:'top-start',disableMobileSheet:false},
            h(IC,{asChild:true},ctxTriggerBtn),
            h(JC,{className:'pt-subws-popover pt-popover-card','data-testid':'agy-ext-subagent-ctx-popover','aria-label':text('上下文窗口','Context window'),role:'dialog'},renderContextPopoverBody()))
        :h('span',{style:{position:'relative',display:'inline-flex',alignItems:'center'}},
            ctxTriggerBtn,
            ctxPopoverOpen&&h('div',{className:'pt-subws-popover pt-popover-card','data-testid':'agy-ext-subagent-ctx-popover',role:'dialog','aria-label':text('上下文窗口','Context window')},renderContextPopoverBody())));

      const showSpeedTrigger=Boolean(session&&(speedVal!=null||totalDurMs>0));
      const speedTriggerColor=speedVal!=null?subagentSpeedColor(speedVal):'var(--muted-foreground)';
      const speedTriggerBtn=showSpeedTrigger?h('button',{
        type:'button',
        className:'pt-subws-metric-btn',
        'data-testid':'agy-ext-subagent-speed-trigger',
        'aria-label':text('子智能体统计','Subagent telemetry'),
        'aria-expanded':speedPopoverOpen,
        'data-pt-tip':speedText?`${text('生成速度','Generation speed')} ${speedText}`:text('子智能体统计','Subagent telemetry'),
        'data-pt-tip-place':'top',
        style:{color:speedTriggerColor},
        onClick:typeof HC==='function'?undefined:()=>{setSpeedPopoverOpen(v=>!v);setCtxPopoverOpen(false);setPermPopoverOpen(false);}
      },
        h(SubagentSpeedDial,{tps:speedVal,size:15}),
        h('span',{translate:'no'},speedText||durText)):null;
      const speedTriggerEl=speedTriggerBtn&&(typeof HC==='function'
        ?h(HC,{open:speedPopoverOpen,onOpenChange:next=>{setSpeedPopoverOpen(Boolean(next));if(next){setCtxPopoverOpen(false);setPermPopoverOpen(false);}},placement:'top-start',disableMobileSheet:false},
            h(IC,{asChild:true},speedTriggerBtn),
            h(JC,{className:'pt-subws-popover pt-popover-card','data-testid':'agy-ext-subagent-speed-popover','aria-label':text('子智能体统计','Subagent telemetry'),role:'dialog'},renderSpeedPopoverBody()))
        :h('span',{style:{position:'relative',display:'inline-flex',alignItems:'center'}},
            speedTriggerBtn,
            speedPopoverOpen&&h('div',{className:'pt-subws-popover pt-popover-card','data-testid':'agy-ext-subagent-speed-popover',role:'dialog','aria-label':text('子智能体统计','Subagent telemetry')},renderSpeedPopoverBody())));

      const permLabel=text('工作区权限','Workspace permission');
      const renderPermPopoverBody=()=>h('div',{'data-agy-powertools-root':'subws-permission-popover'},
        h('div',{className:'pt-perm-head'},text('下条消息生效','Applies on next message')),
        h('div',{className:'pt-perm-list',role:'listbox','aria-label':permLabel},
          ...permOptions.filter(opt=>session?.backend!=='api'||opt.value!=='full-access').map((opt,index)=>{
            const selected=opt.value===activePermMeta.value;
            const exceedsCeiling=index>allowedPermIndex;
            return h('button',{
              key:opt.value,
              type:'button',
              className:'pt-perm-item',
              role:'option',
              'aria-selected':selected,
              disabled:exceedsCeiling||sending,
              'data-value':opt.value,
              'data-testid':`agy-subws-perm-option-${opt.value}`,
              onClick:()=>{
                if(exceedsCeiling||sending)return;
                setPermissionOverrides(prev=>new Map(prev).set(selectedId,opt.value));
                setPermPopoverOpen(false);
              }
            },
              h('span',{className:'pt-perm-ico','aria-hidden':true},icon(opt.icon,15)),
              h('span',{className:'pt-perm-copy'},
                h('span',{className:'pt-perm-title'},opt.title),
                h('span',{className:'pt-perm-sub'},exceedsCeiling?text('超出设置中的权限上限','Above the permission limit in Settings'):opt.subtitle)),
              selected&&h('span',{className:'pt-perm-check','aria-hidden':true},icon('check',14)));
          })));
      const permTriggerBtn=sessionPerm?h('button',{
        type:'button',
        className:'pt-subws-perm-btn',
        'data-testid':'agy-subws-perm',
        'aria-label':`${permLabel}: ${activePermMeta.title}`,
        'aria-haspopup':'listbox',
        'aria-expanded':permPopoverOpen,
        'data-pt-tip':activePermMeta.subtitle,
        'data-pt-tip-place':'top',
        onClick:typeof HC==='function'?undefined:()=>{setPermPopoverOpen(v=>!v);setCtxPopoverOpen(false);setSpeedPopoverOpen(false);}
      },
        icon(activePermMeta.icon,12,{'aria-hidden':true,style:{flexShrink:0}}),
        h('span',null,activePermMeta.title)):null;
      const permTriggerEl=permTriggerBtn&&(typeof HC==='function'
        ?h(HC,{open:permPopoverOpen,onOpenChange:next=>{setPermPopoverOpen(Boolean(next));if(next){setCtxPopoverOpen(false);setSpeedPopoverOpen(false);}},placement:'top-start',disableMobileSheet:true},
            h(IC,{asChild:true},permTriggerBtn),
            h(JC,{className:'pt-perm-popover pt-popover-card','data-testid':'agy-subws-perm-popover','aria-label':permLabel,role:'dialog'},renderPermPopoverBody()))
        :h('span',{style:{position:'relative',display:'inline-flex',alignItems:'center'}},
            permTriggerBtn,
            permPopoverOpen&&h('div',{className:'pt-perm-popover pt-popover-card','data-testid':'agy-subws-perm-popover',role:'dialog','aria-label':permLabel},renderPermPopoverBody())));

      const switchLabel=text('切换子智能体','Switch subagent');
      const toggleFullscreenLabel=isDocked?text('完整视图','Full view'):text('停靠侧栏','Dock to side pane');
      const closePaneLabel=text('关闭面板','Close pane');

      R.useEffect(()=>{
        if(!isDocked||!selectedId)return;
        env.setAuxSubagentMeta?.({sessionId:selectedId,role:roleTitle,status:String(session?.status||'completed')});
      },[isDocked,selectedId,roleTitle,session?.status]);

      R.useEffect(()=>{
        stickToBottomRef.current=true;
      },[selectedId]);

      R.useEffect(()=>{
        if(!stickToBottomRef.current)return;
        const scrollToBottom=()=>{
          const el=scrollRef.current;
          if(el&&typeof el.scrollHeight==='number'){
            el.scrollTop=el.scrollHeight;
          }
        };
        scrollToBottom();
        let rafId=0;
        if(typeof requestAnimationFrame==='function'){
          rafId=requestAnimationFrame(scrollToBottom);
        }
        return()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);};
      },[selectedId,turns.length,totalSteps,isSelectedRunning,detail?.updatedAt]);

      const quoteLabel=(()=>{const tr=typeof t==='function'?t('Quote'):'';return tr&&tr!=='Quote'?tr:subLabel('引用','Quote');})();
      const canSend=Boolean(selectedId&&!sending&&(draft.trim()||quotes.length>0));

      return h('div',{ref:pageRef,className:'pt-subws-page','data-mode':isDocked?'docked':'fullscreen','data-native-tab':nativeTab?'true':undefined,'data-agy-management-page':isDocked?undefined:'','data-testid':'agy-subagent-workspace'},
        selectionQuote&&h('button',{
          type:'button',
          className:'pt-subws-quote-pop',
          'data-testid':'agy-subws-quote-btn',
          'aria-label':quoteLabel,
          style:{left:`${selectionQuote.left}px`,top:`${selectionQuote.top}px`},
          onMouseDown:e=>{e?.preventDefault?.();e?.stopPropagation?.();},
          onClick:e=>{e?.preventDefault?.();e?.stopPropagation?.();attachQuote(selectionQuote.text);}
        },
          quoteIcon(14),
          h('span',null,quoteLabel)),
        h('header',{className:'pt-subws-header','data-testid':'agy-subws-header'},
          h('div',{className:'pt-subws-head-left','data-testid':'agy-ext-subagent-title'},
            h('h1',{className:'pt-subws-title','data-testid':'agy-subws-title','data-pt-tip':roleTitle,'data-pt-tip-place':'bottom'},roleTitle)),
          h('div',{className:'pt-subws-head-right'},
            h(Uy,{
              variant:'ghost',
              size:'sm',
              type:'button',
              className:'pt-subws-view-btn',
              'aria-label':toggleFullscreenLabel,
              'data-pt-tip':toggleFullscreenLabel,
              'data-pt-tip-place':'bottom',
              'data-testid':'agy-ext-subagent-toggle-fullscreen',
              onClick:handleToggleMode
            },
              icon(isDocked?'open_in_full':'close_fullscreen',14,{'aria-hidden':true}),
              h('span',null,toggleFullscreenLabel)),
            (allItems.length>0||showScopeToggle)&&h(Uy,{
              variant:'ghost',
              size:'icon',
              type:'button',
              className:'pt-subws-icon-btn',
              'aria-label':switchLabel,
              'aria-pressed':sidebarOpen,
              'data-pt-tip':switchLabel,
              'data-pt-tip-place':'bottom',
              'data-testid':'agy-subws-toggle-sidebar',
              onClick:()=>setSidebarOpen(v=>!v)
            },icon('dock_to_right',15,{'aria-hidden':true})),
            isDocked&&!nativeTab&&h(Uy,{
              variant:'ghost',
              size:'icon',
              type:'button',
              className:'pt-subws-icon-btn',
              'aria-label':closePaneLabel,
              'data-pt-tip':closePaneLabel,
              'data-pt-tip-place':'bottom',
              'data-testid':'agy-ext-subagent-close',
              onClick:handleClosePane
            },icon('close',16,{'aria-hidden':true})))),
        h('div',{className:'pt-subws-body'},
          h('div',{className:'pt-subws-main'},
            h('div',{
              ref:scrollRef,
              className:'pt-subws-scroll',
              onScroll:e=>{
                clearSelectionQuote();
                const el=e?.currentTarget||scrollRef.current;
                if(!el||!Number.isFinite(el.scrollHeight))return;
                stickToBottomRef.current=(el.scrollHeight-el.scrollTop-el.clientHeight)<=64;
              }
            },
              h('div',{ref:feedRef,className:'pt-subws-col pt-subws-feed-inner'},
                !session
                  ?(selectedId
                      ?renderDetailLoading()
                      :h('div',{className:'pt-subws-empty','data-testid':'agy-subws-empty'},
                          h('div',{style:{fontWeight:'var(--agy-fw-medium,500)',color:'var(--foreground)'}},text('暂无子智能体运行记录','No subagent runs yet')),
                          h('div',{className:'pt-muted',style:{maxWidth:420}},text('在对话中委派外部子智能体任务后，进度、思考过程与文件更改将在此实时展示。','Once a subagent task is delegated from a conversation, live progress, thinking, and file changes will appear here.')),
                          showScopeToggle&&scopeMode==='session'&&h(Uy,{
                            variant:'secondary',
                            size:'sm',
                            type:'button',
                            'data-testid':'agy-subws-empty-view-all',
                            onClick:()=>setScopeState({convId:activeConvId,mode:'all'})
                          },text('查看全部','View all'))))
                  :h(R.Fragment,null,
                      h('div',{className:'pt-subws-summary','data-testid':'agy-subws-summary'},
                        durText&&h('span',null,text('用时 ','Elapsed ')+durText),
                        totalSteps>0&&h('span',null,text(`${totalSteps} 步`,totalSteps===1?'1 step':`${totalSteps} steps`)),
                        totalTokens>0&&h('span',{translate:'no'},`${n(totalTokens)} tok`),
                        statusText&&h('span',{className:'pt-provider-proto-tag'},statusText)),
                      turns.length>0
                        ?turns.map((turn,ti)=>renderTurn(turn,ti))
                        :h(R.Fragment,null,
                            session.summary&&h(NativeSubagentMarkdown,{markdown:session.summary,className:'pt-subws-md',testId:'agy-subws-fallback-summary'}),
                            session.error&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert'},String(session.error))),
                      sessionFiles.length>0&&renderChangedFilesCard(sessionFiles,'session'),
                      isLoadingDetail
                        ?renderDetailLoading()
                        :isSelectedRunning&&h('div',{className:'pt-subws-live','data-testid':'agy-subws-live-status'},
                          renderNativeShimmerText(livePhaseLabel,true))))),
            h('div',{className:'pt-subws-composer-wrap pt-subws-composer-inner'},
              h('div',{className:'pt-subws-composer'},
                clearState.error&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert','data-testid':'agy-subws-clear-error'},clearState.error),
                sendError&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert','data-testid':'agy-ext-subagent-error'},sendError),
                quotes.length>0&&h('div',{className:'pt-subws-quotes','data-testid':'agy-subws-quotes'},
                  ...quotes.map((q,qi)=>h('div',{key:q.id,className:'pt-subws-quote-chip','data-testid':`agy-subws-quote-chip-${qi}`,title:q.text},
                    h('span',{className:'pt-subws-quote-chip-ico','aria-hidden':true},quoteIcon(13)),
                    h('span',{className:'pt-subws-quote-chip-text','data-testid':`agy-subws-quote-chip-text-${qi}`},formatSubagentQuotePreview(q.text)),
                    h('button',{
                      type:'button',
                      className:'pt-subws-quote-chip-rm',
                      'aria-label':subLabel('移除引用','Remove quote'),
                      'data-testid':`agy-subws-quote-remove-${qi}`,
                      onClick:()=>removeQuote(q.id)
                    },icon('close',12,{'aria-hidden':true}))))),
                h('textarea',{
                  ref:inputRef,
                  className:'pt-subws-input',
                  rows:1,
                  value:draft,
                  disabled:!selectedId||isSelectedRunning||sending,
                  placeholder:text('向子智能体发消息…','Message subagent…'),
                  'aria-label':text('向子智能体发消息…','Message subagent…'),
                  'data-testid':'agy-ext-subagent-input',
                  onChange:e=>{
                    setDraft(e?.target?.value??'');
                    if(sendError)setSendError('');
                    const el=e?.target;
                    if(el?.style&&Number.isFinite(el.scrollHeight)){
                      el.style.height='auto';
                      el.style.height=`${Math.min(160,el.scrollHeight)}px`;
                    }
                  },
                  onKeyDown:e=>{
                    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!e.nativeEvent?.isComposing){
                      e.preventDefault?.();
                      void handleSend();
                    }
                  }
                }),
                h('div',{className:'pt-subws-composer-bar'},
                  h('div',{className:'pt-subws-composer-meta'},
                    backendLabel&&h('span',{className:'pt-subws-backend-tag',translate:'no','data-testid':'agy-ext-subagent-backend'},backendLabel),
                    modelLabel&&h('span',{className:'pt-ext-model-pill',translate:'no','data-testid':'agy-ext-subagent-composer-model'},modelLabel),
                    effortLabel&&h('span',{className:'pt-subws-effort-pill',translate:'no','data-testid':'agy-subws-effort'},effortLabel),
                    serviceTierLabel&&h('span',{className:'pt-subws-effort-pill',translate:'no','data-testid':'agy-subws-service-tier'},serviceTierLabel),
                    permTriggerEl,
                    ctxTriggerEl,
                    speedTriggerEl),
                  h('div',{className:'pt-subws-composer-actions'},
                    resumeCmd&&h(Uy,{
                      variant:'ghost',
                      size:'icon',
                      type:'button',
                      className:'pt-subws-icon-btn',
                      'aria-label':copiedResume?text('已复制','Copied'):text('复制终端接管命令','Copy resume command'),
                      'data-testid':'agy-ext-subagent-copy-resume',
                      'data-pt-tip':copiedResume?text('已复制','Copied'):`${text('复制终端接管命令','Copy resume command')}\n${resumeCmd}`,
                      'data-pt-tip-place':'top',
                      onClick:()=>{void handleCopyResume();}
                    },icon(copiedResume?'check':'terminal',15,{'aria-hidden':true})),
                    isSelectedRunning
                      ?h(Uy,{
                          variant:'secondary',
                          size:'sm',
                          type:'button',
                          className:'pt-subws-stop-btn',
                          disabled:aborting,
                          'data-testid':'agy-ext-subagent-stop',
                          onClick:()=>{void handleAbort();}
                        },
                          icon('stop_circle',15,{'aria-hidden':true}),
                          h('span',null,aborting?text('停止中…','Stopping…'):text('停止','Stop')))
                      :h(Uy,{
                          variant:'primary',
                          size:'icon',
                          type:'button',
                          className:'pt-subws-send-btn',
                          disabled:!canSend,
                          'aria-label':sending?text('发送中…','Sending…'):text('发送','Send'),
                          'data-testid':'agy-ext-subagent-send',
                          onClick:()=>{void handleSend();}
                        },icon('arrow_upward',16,{'aria-hidden':true}))))))),
          sidebarOpen&&(allItems.length>0||showScopeToggle)&&h('aside',{className:'pt-subws-side','data-testid':'agy-subws-sidebar'},
            showScopeToggle&&h('div',{className:'pt-subws-scope',role:'group','aria-label':text('会话','Sessions'),'data-testid':'agy-subws-scope-toggle'},
              h('button',{
                type:'button',
                className:'pt-subws-scope-btn',
                'aria-pressed':scopeMode==='session',
                'data-testid':'agy-subws-scope-session',
                onClick:()=>setScopeState({convId:activeConvId,mode:'session'})
              },text('当前会话','Current conversation')),
              h('button',{
                type:'button',
                className:'pt-subws-scope-btn',
                'aria-pressed':scopeMode==='all',
                'data-testid':'agy-subws-scope-all',
                onClick:()=>setScopeState({convId:activeConvId,mode:'all'})
              },text('全部会话','All conversations'))),
            scopedActiveItems.length>0&&h('div',{className:'pt-subws-side-group','data-testid':'agy-subws-group-active'},
              h('div',{className:'pt-subws-side-heading'},text('进行中','Running')),
              ...scopedActiveItems.map((item,idx)=>renderSubagentListRow({
                item,
                idx,
                active:String(item?.sessionId||'')===selectedId,
                testIdPrefix:'agy-subws-side-row',
                onClick:selectSession
              }))),
            scopedRecentItems.length>0&&h('div',{className:'pt-subws-side-group','data-testid':'agy-subws-group-recent'},
              h('div',{className:'pt-subws-side-heading-row'},
                h('div',{className:'pt-subws-side-heading'},text('已完成','Completed')),
                canClearExternalWorkers(scopedRecentItems)&&h('button',{
                  type:'button',
                  className:'pt-subws-side-clear',
                  disabled:clearing,
                  'data-pt-tip':subLabel('清理已结束记录，保留运行中任务','Clear finished records and keep running tasks'),
                  'data-pt-tip-place':'left',
                  'data-testid':'agy-subws-clear',
                  onClick:()=>{void clearCompletedExternalWorkers(scopedConvId);}
                },text('清空已完成','Clear completed'))),
              ...scopedRecentItems.map((item,idx)=>renderSubagentListRow({
                item,
                idx,
                active:String(item?.sessionId||'')===selectedId,
                testIdPrefix:'agy-subws-side-row',
                onClick:selectSession
              }))),
            unattributedItems.length>0&&h('div',{className:'pt-subws-side-group','data-testid':'agy-subws-group-unattributed'},
              h('div',{className:'pt-subws-side-heading-row'},
                h('div',{className:'pt-subws-side-heading'},text('未归属','Unattributed')),
                canClearExternalWorkers(scopedUnattributedRecent)&&h('button',{
                  type:'button',
                  className:'pt-subws-side-clear',
                  disabled:clearing,
                  'data-pt-tip':subLabel('清理已结束的未归属记录，保留运行中任务','Clear finished unattributed records and keep running tasks'),
                  'data-pt-tip-place':'left',
                  'data-testid':'agy-subws-clear-unattributed',
                  onClick:()=>{void clearCompletedExternalWorkers(scopedConvId,{unattributedOnly:true});}
                },text('清空未归属','Clear unattributed'))),
              ...unattributedItems.map((item,idx)=>renderSubagentListRow({
                item,
                idx,
                active:String(item?.sessionId||'')===selectedId,
                testIdPrefix:'agy-subws-side-row',
                onClick:selectSession
              }))))));
    }
    function AuxSubagentTab({sessionId=''}){
      useData();
      const meta=env.auxSubagentMeta?.()||{};
      const selected=Boolean(env.isAuxSubagentSelected?.());
      const activeConvId=resolveActiveConversationId();
      const seed=useExternalStatus(activeConvId);
      const hasLiveScope=hasCachedExternalStatus(activeConvId);
      const all=mergeExternalWorkerItems(seed.active,seed.recent);
      const targetSid=String(sessionId||meta.sessionId||'');
      let matched=all.find(w=>String(w?.sessionId||'')===targetSid)||null;
      if(!matched&&activeConvId){
        const globalSeed=peekExternalStatus('');
        if(globalSeed){
          matched=mergeExternalWorkerItems(globalSeed.active,globalSeed.recent).find(w=>String(w?.sessionId||'')===targetSid)||null;
        }
      }
      const title=String(meta.role||matched?.role||matched?.model||text('子智能体 (Powertools)','Subagents (Powertools)')).trim();
      const status=String(matched?.status||(!hasLiveScope&&meta.status)||'completed');
      const closeLabel=text('关闭面板','Close pane');
      return h('div',{
        className:'pt-aux-tab',
        role:'tab',
        tabIndex:0,
        'aria-selected':selected,
        'data-active':selected?'true':'false',
        'data-testid':'agy-ext-aux-tab',
        'data-pt-tip':title,
        'data-pt-tip-place':'bottom',
        onClick:()=>{env.activateAuxSubagentTab?.();},
        onAuxClick:e=>{if(e?.button===1){e.preventDefault?.();e.stopPropagation?.();env.closeExternalSubagent?.();}},
        onKeyDown:e=>{
          if(e.key==='Enter'||e.key===' '){e.preventDefault?.();env.activateAuxSubagentTab?.();}
        }
      },
        subagentStatusIcon(status),
        h('span',{className:'pt-aux-tab-title'},title),
        h('button',{
          type:'button',
          className:'pt-aux-tab-close',
          'aria-label':closeLabel,
          'data-testid':'agy-ext-aux-tab-close',
          onClick:e=>{
            e?.preventDefault?.();
            e?.stopPropagation?.();
            env.closeExternalSubagent?.();
          }
        },icon('close',13,{'aria-hidden':true})));
    }
    function DockedSubagentPane({initialSessionId='',conversationId='',embedded=false,nativeTab=false}){
      const [dragging,setDragging]=R.useState(false);
      const dragCleanupRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      R.useEffect(()=>()=>{dragCleanupRef.current?.();dragCleanupRef.current=null;},[]);
      const startDrag=event=>{
        if(event?.button!=null&&event.button!==0)return;
        event?.preventDefault?.();
        dragCleanupRef.current?.();
        const startX=Number(event?.clientX)||0;
        const startW=env.getAuxPaneWidth?.()||520;
        let lastW=startW;
        setDragging(true);
        const prevSelect=document?.body?.style?.userSelect;
        const prevCursor=document?.body?.style?.cursor;
        if(document?.body?.style){
          document.body.style.userSelect='none';
          document.body.style.cursor='col-resize';
        }
        const onMove=ev=>{
          const dx=startX-(Number(ev?.clientX)||startX);
          lastW=env.setAuxPaneWidth?.(startW+dx,{persist:false})??(startW+dx);
        };
        const finish=()=>{
          dragCleanupRef.current?.();
          dragCleanupRef.current=null;
          env.setAuxPaneWidth?.(lastW,{persist:true});
        };
        const cleanup=()=>{
          setDragging(false);
          if(document?.body?.style){
            document.body.style.userSelect=prevSelect||'';
            document.body.style.cursor=prevCursor||'';
          }
          window?.removeEventListener?.('pointermove',onMove);
          window?.removeEventListener?.('pointerup',finish);
          window?.removeEventListener?.('pointercancel',finish);
          window?.removeEventListener?.('mousemove',onMove);
          window?.removeEventListener?.('mouseup',finish);
        };
        dragCleanupRef.current=cleanup;
        window?.addEventListener?.('pointermove',onMove);
        window?.addEventListener?.('pointerup',finish);
        window?.addEventListener?.('pointercancel',finish);
        window?.addEventListener?.('mousemove',onMove);
        window?.addEventListener?.('mouseup',finish);
      };
      return h('section',{
        className:'pt-ext-aux-shell',
        'data-testid':embedded?undefined:'agy-ext-aux-pane'
      },
        !nativeTab&&h('div',{
          role:'separator',
          'aria-orientation':'vertical',
          'aria-label':text('拖动调整宽度','Drag to resize'),
          tabIndex:0,
          className:'pt-ext-aux-sash',
          'data-dragging':dragging?'true':undefined,
          'data-testid':'agy-ext-aux-sash',
          onPointerDown:startDrag,
          onDoubleClick:()=>{env.setAuxPaneWidth?.(0,{persist:true});},
          onKeyDown:e=>{
            if(e.key==='ArrowLeft'){e.preventDefault?.();env.setAuxPaneWidth?.((env.getAuxPaneWidth?.()||520)+24,{persist:true});}
            else if(e.key==='ArrowRight'){e.preventDefault?.();env.setAuxPaneWidth?.((env.getAuxPaneWidth?.()||520)-24,{persist:true});}
            else if(e.key==='Home'){e.preventDefault?.();env.setAuxPaneWidth?.(0,{persist:true});}
          }
        }),
        h(SubagentWorkspaceView,{initialSessionId,conversationId,mode:'docked',nativeTab}));
    }
    function Outline(){useData();const data=env.currentState?env.currentState():env.state();if(!data||!env.options().keepTurnOutline)return null;const turns=Array.isArray(data.turns)?data.turns:[];const lastIdx=turns.length-1;return h('nav',{'aria-label':text('会话目录','Conversation outline'),'data-testid':'agy-turn-outline',className:'pt-outline'},...turns.map((turn,idx)=>h('button',{key:turn.turnNumber,type:'button',className:'pt-outline-item','data-active':idx===lastIdx?'true':undefined,'data-pt-tip':`${turn.turnNumber}. ${turn.promptTitle}`,'data-pt-tip-place':'right','aria-label':`${turn.turnNumber}. ${turn.promptTitle}`,onClick:()=>env.navigateTurn(turn)},h('span',{className:'pt-outline-bar','aria-hidden':true}))));}
    function Metric({label,value,detail,values,iconName,tip}){
      return h('div',{className:'pt-card pt-metric','data-pt-tip':tip},
        h('div',{className:'pt-metric-label pt-muted'},h('span',null,t(label)),
          h('span',{className:'pt-metric-icon','aria-hidden':true},icon(iconName,16))),
        h('div',{className:'pt-value'},value),detail&&h('div',{className:'pt-muted'},detail),h(Spark,{values}));
    }
    function Heatmap({requests,range,metric:controlledMetric,onMetricChange}){
      const [localMetric,setLocalMetric]=R.useState('tokens');
      const metric=controlledMetric||localMetric;
      const setMetric=next=>{if(typeof onMetricChange==='function')onMetricChange(next);else setLocalMetric(next);};
      const totalCells=371;
      const fmtVal=v=>metric==='cost'?money(v):n(v);
      const cellStyle=(v,max)=>v?{background:'var(--primary)',opacity:.2+.8*Math.ceil(v/max*4)/4}:undefined;
      const metricOf=r=>metric==='tokens'?(r.inputTokens||0)+(r.cacheReadTokens||0)+(r.outputTokens||0):metric==='cost'?(r.costUsd||0):1;
      const rangeEnd=Number.isFinite(range?.end)?range.end:Date.now();
      const rangeStart=Number.isFinite(range?.start)&&range.start<rangeEnd?range.start:rangeEnd-864e5;
      const spanMs=Math.max(60000,rangeEnd-rangeStart);
      const spanDays=spanMs/864e5;
      const pad2=v=>String(v).padStart(2,'0');
      const fmtDate=d=>`${pad2(d.getMonth()+1)}/${pad2(d.getDate())}`;
      const fmtTime=d=>`${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      const dayKey=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;

      const opts=env.options?.()||{};
      const curCode=activeCurrency();
      const curRate=activeRateFor(curCode);
      const {cells,ticks}=useMemo(()=>{
        let cells=[],ticks=[];
        if(spanDays>=365){
        const days=new Map();
        for(const r of requests){
          if(!Number.isFinite(r.timestampMs))continue;
          const k=dayKey(new Date(r.timestampMs));
          days.set(k,(days.get(k)||0)+metricOf(r));
        }
        const endDay=new Date(rangeEnd);endDay.setHours(12,0,0,0);
        const start=new Date(endDay);start.setDate(start.getDate()-364-start.getDay());
        const visibleCells=365+endDay.getDay();
        const visibleDays=[];
        let max=1e-9;
        for(let i=0;i<visibleCells;i++){
          const d=new Date(start);d.setDate(start.getDate()+i);
          const key=dayKey(d),v=days.get(key)||0;
          if(v>max)max=v;
          visibleDays.push({key,v});
        }
        for(const {key,v} of visibleDays){
          const tip=`${key}: ${fmtVal(v)}`;
          cells.push(h('span',{key,className:'pt-heat-cell','data-pt-tip':tip,'aria-label':tip,role:'img',style:cellStyle(v,max)}));
        }
        const lastIdx=visibleCells-1;
        ticks=[0,Math.round(lastIdx*0.25),Math.round(lastIdx*0.5),Math.round(lastIdx*0.75),lastIdx].map(i=>{const d=new Date(start);d.setDate(start.getDate()+i);return fmtDate(d);});
      }else{
        const stepMs=spanMs/totalCells;
        const values=Array(totalCells).fill(0);
        for(const r of requests){
          if(!Number.isFinite(r.timestampMs))continue;
          const idx=Math.min(totalCells-1,Math.max(0,Math.floor((r.timestampMs-rangeStart)/stepMs)));
          values[idx]+=metricOf(r);
        }
        const max=Math.max(1e-9,...values);
        const showTime=spanDays<=2;
        for(let i=0;i<totalCells;i++){
          const s=new Date(rangeStart+i*stepMs),e=new Date(rangeStart+(i+1)*stepMs);
          const label=stepMs>=864e5?dayKey(s):showTime?`${fmtDate(s)} ${fmtTime(s)} - ${fmtTime(e)}`:`${fmtDate(s)} ${fmtTime(s)} - ${fmtDate(e)} ${fmtTime(e)}`;
          const tip=`${label}: ${fmtVal(values[i])}`;
          cells.push(h('span',{key:i,className:'pt-heat-cell','data-pt-tip':tip,'aria-label':tip,role:'img',style:cellStyle(values[i],max)}));
        }
        ticks=[0,92,185,278,370].map(i=>{
          const d=new Date(rangeStart+i*stepMs);
          return showTime?fmtTime(d):fmtDate(d);
        });
      }
      return {cells,ticks};
      },[requests,rangeStart,rangeEnd,metric,curCode,curRate,opts.tokenUnit,opts.language]);
      return card('用量热力图',h('div',{className:'pt-heat'},
        h('div',{className:'pt-heat-grid','data-testid':'agy-usage-heatmap'},...cells),
        h('div',{className:'pt-heat-axis'},...ticks.map((lbl,i)=>h('span',{key:i},lbl)))),
        h(Tabs,{value:metric,onChange:setMetric,items:[['tokens','Token'],['requests',text('请求','Requests')],['cost','费用']]}));
    }
    const retryErrorsLabel=()=>text('重试错误','Retry errors');
    function Health({summary}){
      const entries=summary.models.filter(m=>m.requests).slice(0,8);
      const successRate=({success,errors})=>success+errors?`${Math.round(success/(success+errors)*100)}%`:null;
      const overallRate=successRate(summary);
      const renderBucket=(bucket,index)=>{
        const {good=0,errors=0,recorded=0,retryErrorCount=0}=bucket||{};
        const completed=good+errors;
        const counts=[completed?`${good}/${completed} ${t('成功')}`:'',recorded?`${recorded} ${t('已记录')}`:''].filter(Boolean).join(' + ');
        const retryCount=retryErrorCount?`${retryErrorCount} ${retryErrorsLabel()}`:'';
        const tip=[counts,retryCount].filter(Boolean).join(' / ')||text('无请求','No requests');
        const background=errors?'var(--error)':good?'var(--success)':recorded?'color-mix(in srgb,var(--primary) 22%,var(--secondary))':undefined;
        return h('span',{key:index,className:'pt-health-cell','data-pt-tip':tip,style:background?{background,opacity:good&&!errors ? .75 : 1}:undefined});
      };
      return card(text('模型健康时间线','Model health timeline'),h('div',{className:'pt-health'},
        ...entries.map(model=>{
          const modelLabel=modelDisplay(model.id)||t('未知模型');
          return h('div',{key:model.id||'__unknown__',className:'pt-health-row'},
            h('span',{className:'pt-label','data-pt-tip':modelLabel},modelLabel),
            h('div',{className:'pt-health-rail'},...Array.from({length:32},(_,index)=>renderBucket(model.healthBuckets[index],index))),
            h('span',null,successRate(model)||'-'));
        }),
        !entries.length&&h('div',{className:'pt-distribution-empty pt-muted'},text('此时间范围内暂无请求','No requests in this time range'))),
      h('span',{className:'pt-muted'},overallRate?`${overallRate} ${t('成功')}`:'-'));
    }
    function DistributionRing({metric,total,entries,testIdPrefix='',ariaLabels=null,nameOf=null,dataAttr='data-model',onSelect=null}){
      const cost=metric==='cost',cur=activeCurrency(),label=cost?`${text('费用','Cost')} (${cur})`:'Token';
      const ariaLabel=cost?(ariaLabels?.cost||text('各模型已记录费用占比','Recorded cost share by model')):(ariaLabels?.tokens||text('各模型 Token 占比','Token share by model'));
      const ring={cx:100,cy:100,r:78,fill:'none',strokeWidth:12};
      const circumference=2*Math.PI*ring.r;
      const slices=total>0?entries.map((model,index)=>({model,index,value:cost?model.cost:model.tokens})).filter(slice=>slice.value>0):[];
      let offset=0;
      return h('figure',{className:'pt-distribution-chart'},h('div',{className:'pt-donut'},
        h('svg',{viewBox:'0 0 200 200',role:'img','aria-label':ariaLabel,'data-testid':`agy-${testIdPrefix}${cost?'cost':'usage'}-donut`},
          h('circle',{...ring,className:'pt-donut-track'}),
          ...slices.map(({model,index,value})=>{
            const share=value/total,length=share*circumference;
            const gap=slices.length>1?Math.min(3,length*.25):0;
            const dash=length-gap,start=offset+gap/2;
            offset+=length;
            const name=nameOf?nameOf(model):(model.id==='__other__'?text('其他','Other'):(modelDisplay(model.id)||t('未知模型')));
            const segTip=`${name}: ${cost?money(value):n(value)} (${(share*100).toFixed(1)}%)`;
            const clickable=model.id!=='__other__'&&typeof onSelect==='function';
            return h('circle',{...ring,key:model.id||'__unknown__',className:`pt-donut-segment pt-chart-${index}`,strokeDasharray:`${dash} ${Math.max(0,circumference-dash)}`,strokeDashoffset:-start,transform:'rotate(-90 100 100)',[dataAttr]:model.id,'data-share':share,'data-clickable':clickable?'true':undefined,'data-pt-tip':segTip,'aria-label':segTip,onClick:clickable?()=>onSelect(model.id||'__unknown__'):undefined});
          })),
        h('div',{className:'pt-donut-total'},h('strong',{'data-testid':`agy-${testIdPrefix}distribution-${metric}-total`,'data-pt-tip':total==null?undefined:(cost?money(total):String(total))},cost?money(total):n(total)),h('span',{className:'pt-muted'},label))));
    }
    function Distribution({summary,selectedModelId=null,onSelectModel=null}) {
      const entries=D.distributionModels(summary.models),empty=!entries.length,unpriced=!empty&&summary.cost==null;
      const fmtShare=(val,tot)=>(tot>0&&Number.isFinite(val)&&val>0)?`${(val/tot*100).toFixed(1)}%`:'-';
      const renderCard=(metric,title,legendTestId)=>{
        const cost=metric==='cost',total=cost?summary.cost:summary.tokens;
        const rows=entries.map((model,index)=>{
          const modelLabel=model.id==='__other__'?text('其他','Other'):(modelDisplay(model.id)||t('未知模型'));
          const mKey=model.id||'__unknown__';
          const clickable=model.id!=='__other__'&&typeof onSelectModel==='function';
          const selected=Boolean(clickable&&selectedModelId===mKey);
          const val=cost?model.cost:model.tokens;
          return h('div',{
            key:mKey,
            className:`pt-dist-card-row pt-chart-${index}${clickable?' pt-distribution-legend-clickable':''}`,
            'data-selected':selected?'true':undefined,
            role:clickable?'button':undefined,
            tabIndex:clickable?0:undefined,
            onClick:clickable?()=>onSelectModel(mKey):undefined,
            onKeyDown:clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectModel(mKey);}}:undefined
          },
            h('span',{className:'pt-distribution-model'},h('span',{className:'pt-donut-dot','aria-hidden':true}),h('span',{className:'pt-label','data-pt-tip':modelLabel},modelLabel)),
            h('span',{className:'tabular-nums','data-pt-tip':cost?undefined:String(model.tokens)},cost?money(val):n(val)),
            h('span',{className:'pt-dist-card-share tabular-nums'},cost&&val==null?'-':fmtShare(val,total)));
        });
        return card(title,h('div',{className:'pt-dist-card'},
          h(DistributionRing,{metric,total,entries,onSelect:onSelectModel}),
          empty
            ?h('div',{className:'pt-dist-card-empty','data-testid':cost?undefined:'agy-distribution-empty'},text('此时间范围内暂无请求','No requests in this time range'))
            :(cost&&unpriced
              ?h('div',{className:'pt-dist-card-empty'},text('暂无价格数据','No pricing data'))
              :h('div',{className:'pt-dist-card-legend','data-testid':legendTestId},...rows))));
      };
      return h('div',{className:'pt-grid2 pt-distribution-split','data-testid':'agy-usage-distribution'},
        renderCard('tokens',text('Token 分布','Token distribution'),'agy-distribution-legend'),
        renderCard('cost',text('费用分布','Cost distribution'),'agy-distribution-cost-legend'));
    }
    function DeviceDistribution({summary,devices,onSelectDevice}) {
      if(typeof D.summarizeDevices!=='function'||typeof D.distributionDevices!=='function')return null;
      const stats=D.summarizeDevices(summary.requests,devices),entries=D.distributionDevices(stats),empty=!entries.length,unpriced=!empty&&summary.cost==null;
      const labelOf=item=>item.id==='__other__'?text('其他','Other'):(item.isLocal?`${item.name} (${text('本机','This device')})`:item.name);
      const ariaLabels={tokens:text('各设备 Token 占比','Token share by device'),cost:text('各设备已记录费用占比','Recorded cost share by device')};
      const fmtShare=(val,tot)=>(tot>0&&Number.isFinite(val)&&val>0)?`${(val/tot*100).toFixed(1)}%`:'-';
      const renderCard=(metric,title,legendTestId,rowTestIdPrefix)=>{
        const cost=metric==='cost',total=cost?summary.cost:summary.tokens;
        const rows=entries.map((item,index)=>{
          const clickable=item.id!=='__other__'&&typeof onSelectDevice==='function',label=labelOf(item);
          const val=cost?item.cost:item.tokens;
          const tipParts=[label,`${t('请求次数')}: ${n(item.requests)}`];
          if(item.cacheHitPercent!=null)tipParts.push(`${t('缓存命中')}: ${item.cacheHitPercent.toFixed(1)}%`);
          if(item.avgTps!=null)tipParts.push(`${t('平均速度')}: ${item.avgTps.toFixed(1)} tok/s`);
          const rowTip=tipParts.join('\n');
          return h('div',{
            key:item.id,
            className:`pt-dist-card-row pt-chart-${index}${clickable?' pt-distribution-legend-clickable':''}`,
            'data-testid':`${rowTestIdPrefix}${item.id}`,
            'data-pt-tip':rowTip,
            role:clickable?'button':undefined,
            tabIndex:clickable?0:undefined,
            onClick:clickable?()=>onSelectDevice(item.id):undefined,
            onKeyDown:clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectDevice(item.id);}}:undefined
          },
            h('span',{className:'pt-distribution-model'},h('span',{className:'pt-donut-dot','aria-hidden':true}),h('span',{className:'pt-label','data-pt-tip':label},label)),
            h('span',{className:'tabular-nums','data-pt-tip':cost?undefined:String(item.tokens)},cost?money(val):n(val)),
            h('span',{className:'pt-dist-card-share tabular-nums'},cost&&val==null?'-':fmtShare(val,total)));
        });
        return card(title,h('div',{className:'pt-dist-card'},
          h(DistributionRing,{metric,total,entries,testIdPrefix:'device-',ariaLabels,nameOf:labelOf,dataAttr:'data-device',onSelect:onSelectDevice}),
          empty
            ?h('div',{className:'pt-dist-card-empty','data-testid':cost?undefined:'agy-device-distribution-empty'},text('此时间范围内暂无请求','No requests in this time range'))
            :(cost&&unpriced
              ?h('div',{className:'pt-dist-card-empty'},text('暂无价格数据','No pricing data'))
              :h('div',{className:'pt-dist-card-legend','data-testid':legendTestId},...rows))));
      };
      return h('div',{className:'pt-grid2 pt-distribution-split','data-testid':'agy-device-distribution'},
        renderCard('tokens',text('设备 Token 分布','Device token distribution'),'agy-device-distribution-legend','agy-device-distribution-row-'),
        renderCard('cost',text('设备费用分布','Device cost distribution'),'agy-device-distribution-cost-legend','agy-device-distribution-cost-row-'));
    }
    function ProjectUsage({summary,range,selectedProjectId,onSelectProject,metric:controlledMetric,onMetricChange,expanded:controlledExpanded,onExpandedChange,onDrillDown}){
      const [localMetric,setLocalMetric]=R.useState('tokens');
      const [localSelectedId,setLocalSelectedId]=R.useState(null);
      const [localExpanded,setLocalExpanded]=R.useState(false);
      if(typeof D.summarizeProjects!=='function')return null;
      const metric=controlledMetric||localMetric;
      const setMetric=next=>{if(typeof onMetricChange==='function')onMetricChange(next);else setLocalMetric(next);};
      const isControlledSelect=typeof onSelectProject==='function';
      const selectedId=isControlledSelect?(selectedProjectId??null):localSelectedId;
      const toggleSelectedId=id=>{
        if(isControlledSelect)onSelectProject(prev=>prev===id?null:id);
        else setLocalSelectedId(prev=>prev===id?null:id);
      };
      const clearSelectedId=()=>{
        if(isControlledSelect)onSelectProject(null);
        else setLocalSelectedId(null);
      };
      const expanded=typeof onExpandedChange==='function'?Boolean(controlledExpanded):localExpanded;
      const toggleExpanded=()=>{
        if(typeof onExpandedChange==='function')onExpandedChange(!expanded);
        else setLocalExpanded(v=>!v);
      };
      const rawProjects=D.summarizeProjects(summary.requests||[]);
      const isCostPriced=p=>Number.isFinite(p?.cost);
      const metricVal=p=>metric==='cost'?(isCostPriced(p)?p.cost:0):metric==='requests'?(p?.requests||0):(p?.tokens||0);
      const projects=[...rawProjects].sort((a,b)=>metricVal(b)-metricVal(a)||b.tokens-a.tokens||b.requests-a.requests||a.displayName.localeCompare(b.displayName));
      const hasPricedProjects=projects.some(isCostPriced);
      const labelOf=p=>p.isOther?text('其他','Other'):p.unassigned?text('未归属项目','Unassigned'):(p.displayName||p.name);
      const fmtVal=v=>metric==='cost'?money(v):n(v);
      const totalMetric=projects.reduce((sum,p)=>sum+metricVal(p),0);
      const selectedProject=selectedId?projects.find(p=>p.id===selectedId)||null:null;

      const body=(()=>{
        if(!projects.length){
          return h('div',{className:'pt-distribution-empty pt-muted','data-testid':'agy-project-usage-empty'},text('此时间范围内暂无请求','No requests in this time range'));
        }
        const cur=activeCurrency();
        const metricLabel=metric==='cost'?`${text('费用','Cost')} (${cur})`:metric==='requests'?text('请求','Requests'):'Token';
        const topEntries=typeof D.distributionProjects==='function'
          ?D.distributionProjects(projects,{metric,limit:5}).map(entry=>({...entry,name:labelOf(entry)}))
          :[
              ...projects.slice(0,5).map(p=>({id:p.id,name:labelOf(p),value:metricVal(p),unassigned:p.unassigned,isOther:false})),
              ...(projects.length>5?[{id:'__other__',name:text('其他','Other'),value:projects.slice(5).reduce((sum,p)=>sum+metricVal(p),0),isOther:true}]:[])
            ];
        const ring={cx:100,cy:100,r:78,fill:'none',strokeWidth:12};
        const circumference=2*Math.PI*ring.r;
        const slices=totalMetric>0?topEntries.map((entry,index)=>({entry,index})).filter(({entry})=>entry.value>0):[];
        const selectedInTop=Boolean(selectedProject&&topEntries.some(e=>!e.isOther&&e.id===selectedProject.id));
        let offset=0;
        const centerVal=metric==='cost'
          ?(selectedProject?money(selectedProject.cost):(hasPricedProjects?money(totalMetric):'-'))
          :(selectedProject?fmtVal(metricVal(selectedProject)):fmtVal(totalMetric));
        const centerLabel=selectedProject?labelOf(selectedProject):metricLabel;
        const donutEl=h('div',{className:'pt-project-donut-wrap'},
          h('div',{className:'pt-donut'},
            h('svg',{viewBox:'0 0 200 200',role:'img','aria-label':text('项目用量统计','Project usage'),'data-testid':'agy-project-donut'},
              h('circle',{...ring,className:'pt-donut-track'}),
              ...slices.map(({entry,index})=>{
                const share=entry.value/totalMetric,length=share*circumference;
                const gap=slices.length>1?Math.min(3,length*.25):0;
                const dash=length-gap,start=offset+gap/2;
                offset+=length;
                const segTip=`${entry.name}: ${fmtVal(entry.value)} (${(share*100).toFixed(1)}%)`;
                const clickable=!entry.isOther;
                const dimmed=Boolean(selectedProject&&(selectedInTop?selectedProject.id!==entry.id:!entry.isOther));
                return h('circle',{
                  ...ring,
                  key:entry.id,
                  className:`pt-donut-segment pt-chart-${index}`,
                  strokeDasharray:`${dash} ${Math.max(0,circumference-dash)}`,
                  strokeDashoffset:-start,
                  transform:'rotate(-90 100 100)',
                  'data-project':entry.id,
                  'data-share':share,
                  'data-dim':dimmed?'true':undefined,
                  'data-clickable':clickable?'true':undefined,
                  'data-pt-tip':segTip,
                  'aria-label':segTip,
                  onClick:clickable?()=>toggleSelectedId(entry.id):undefined
                });
              })),
            h('div',{className:'pt-donut-total'},
              h('strong',{'data-testid':'agy-project-donut-total'},centerVal),
              h('span',{className:'pt-muted pt-label',style:{maxWidth:'74%'}},centerLabel))),
          selectedProject&&h('div',{className:'pt-project-donut-chip','data-testid':'agy-project-donut-chip'},
            h('span',{className:'pt-label','data-pt-tip':selectedProject.path||labelOf(selectedProject)},labelOf(selectedProject)),
            h('button',{type:'button',className:'pt-project-donut-clear','aria-label':text('返回全部项目','Back to all projects'),onClick:clearSelectedId},'×')));

        const bucketsCount=28;
        const rangeEnd=Number.isFinite(range?.end)?range.end:Date.now();
        const rangeStart=Number.isFinite(range?.start)&&range.start<rangeEnd?range.start:rangeEnd-864e5;
        const spanMs=Math.max(60000,rangeEnd-rangeStart);
        const stepMs=spanMs/bucketsCount;
        const showTime=spanMs/864e5<=2;
        const pad2=v=>String(v).padStart(2,'0');
        const fmtDate=d=>`${pad2(d.getMonth()+1)}/${pad2(d.getDate())}`;
        const fmtTime=d=>`${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        const bucketMap=new Map();
        for(const p of projects)bucketMap.set(p.id,Array(bucketsCount).fill(0));
        const reqMetric=r=>metric==='cost'?(r.costUsd||0):metric==='requests'?1:(r.inputTokens||0)+(r.cacheReadTokens||0)+(r.outputTokens||0);
        for(const r of summary.requests||[]){
          if(!Number.isFinite(r.timestampMs))continue;
          const pid=typeof D.projectIdentity==='function'?D.projectIdentity(r).id:(r.projectPath||r.projectName||'__unassigned__');
          const arr=bucketMap.get(pid);
          if(!arr)continue;
          const idx=Math.min(bucketsCount-1,Math.max(0,Math.floor((r.timestampMs-rangeStart)/stepMs)));
          arr[idx]+=reqMetric(r);
        }
        const bucketLabels=Array.from({length:bucketsCount},(_,i)=>{
          const s=new Date(rangeStart+i*stepMs),e=new Date(rangeStart+(i+1)*stepMs);
          return stepMs>=864e5?`${fmtDate(s)} - ${fmtDate(e)}`:showTime?`${fmtDate(s)} ${fmtTime(s)} - ${fmtTime(e)}`:`${fmtDate(s)} ${fmtTime(s)} - ${fmtDate(e)} ${fmtTime(e)}`;
        });
        const visibleProjects=expanded?projects:projects.slice(0,6);
        const listEl=h('div',{className:'pt-project-list','data-testid':'agy-project-heatmap-list'},
          ...visibleProjects.map((p,idx)=>{
            const label=labelOf(p),val=metricVal(p),rowUnpriced=metric==='cost'&&!isCostPriced(p);
            const displayVal=rowUnpriced?'-':fmtVal(val);
            const shareText=rowUnpriced?'-':(totalMetric>0?`${(val/totalMetric*100).toFixed(1)}%`:'0.0%');
            const arr=bucketMap.get(p.id)||Array(bucketsCount).fill(0);
            const pMax=Math.max(1e-9,...arr);
            const isSelected=selectedProject?.id===p.id;
            const rowTipParts=[p.path||label,`${t('请求次数')}: ${n(p.requests)} / ${text('会话','Sessions')}: ${n(p.conversations)}`];
            if(p.cacheHitPercent!=null)rowTipParts.push(`${text('缓存命中','Cache hit')}: ${p.cacheHitPercent.toFixed(1)}%`);
            if(p.cost!=null)rowTipParts.push(`${t('费用')}: ${money(p.cost)}`);
            const secondary=metric==='requests'?`${n(p.tokens)} Token`:`${n(p.requests)} ${text('次','req')}`;
            return h('div',{
              key:p.id,
              role:'button',
              tabIndex:0,
              'aria-pressed':isSelected,
              className:'pt-project-row',
              'data-testid':`agy-project-row-${idx}`,
              'data-project-id':p.id,
              'data-selected':isSelected?'true':undefined,
              onClick:()=>toggleSelectedId(p.id),
              onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleSelectedId(p.id);}}
            },
              h('div',{className:'pt-project-row-head'},
                h('span',{className:`pt-project-row-name pt-chart-${idx<5?idx:5}`,'data-pt-tip':rowTipParts.join('\n')},
                  h('span',{className:'pt-donut-dot','aria-hidden':true}),
                  h('span',{className:'pt-label'},label),
                  h('span',{className:'pt-project-row-share'},shareText)),
                h('span',{className:'pt-project-row-stats'},
                  h('span',null,displayVal),
                  h('span',{className:'pt-muted'},secondary),
                  typeof onDrillDown==='function'&&h('button',{
                    type:'button',
                    className:'pt-drill-btn',
                    'data-testid':`agy-project-drill-${idx}`,
                    'aria-label':text('在请求事件中查看','View in Requests'),
                    'data-pt-tip':text('在请求事件中查看','View in Requests'),
                    onClick:e=>{e?.stopPropagation?.();onDrillDown(p.id,label);}
                  },icon('open_in_new',12)))),
              h('div',{className:'pt-project-heat'},
                ...arr.map((v,bi)=>h('span',{
                  key:bi,
                  className:'pt-project-heat-cell',
                  'data-pt-tip':`${label}\n${bucketLabels[bi]}: ${fmtVal(v)}`,
                  style:v>0?{background:'var(--primary)',opacity:(.22+.78*Math.ceil(v/pMax*4)/4).toFixed(2)}:undefined
                }))));
          }),
          h('div',{className:'pt-project-axis'},
            h('span',null,showTime?fmtTime(new Date(rangeStart)):fmtDate(new Date(rangeStart))),
            h('span',null,showTime?fmtTime(new Date(rangeStart+spanMs/2)):fmtDate(new Date(rangeStart+spanMs/2))),
            h('span',null,showTime?fmtTime(new Date(rangeEnd)):fmtDate(new Date(rangeEnd)))),
          projects.length>6&&h('button',{type:'button',className:'pt-project-more','data-testid':'agy-project-toggle-all',onClick:toggleExpanded},
            expanded?text('收起','Collapse'):text(`展开全部 ${projects.length} 个项目`,`Show all ${projects.length} projects`)));

        return h('div',{className:'pt-projects'},donutEl,listEl);
      })();

      return card(text('项目用量统计','Project usage'),body,h(Tabs,{value:metric,onChange:setMetric,items:[['tokens','Token'],['requests',text('请求','Requests')],['cost','费用']]}));
    }
    function Status({value}){return h('span',{className:'pt-status','data-state':value},h('span',{className:'pt-status-dot','aria-hidden':true}),t(value==='success'?'成功':value==='error'?'错误':'已记录'));}
    const cacheTone=(pct,anomaly)=>anomaly?'drop':pct==null?'neutral':pct>=75?'high':pct>0&&pct<40?'low':'neutral';
    const overviewRangeItems=(includeCustom=true)=>[['weeklyQuota',text('本轮周限额内用量','Current weekly quota')],['today',text('今天','Today')],['24h',text('最近 24 小时','Last 24 hours')],['yesterday',text('昨天','Yesterday')],['week',text('本周','This week')],['month',text('本月','This month')],['30d',text('最近 30 天','Last 30 days')],['all',text('全部时间','All time')],...(includeCustom?[['custom',text('自定义','Custom')]]:[])];
    const accountMetaMap=()=>{const map=new Map();for(const acct of env.accounts?.()?.accounts||[]){const key=String(acct?.email||'').trim().toLowerCase();if(key)map.set(key,acct);}return map;};
    const formatAccountLabel=(email,metaMap,compact=false)=>{const key=String(email||'').trim().toLowerCase();if(!key)return text('未归属','Unattributed');const acct=metaMap?.get(key);const masked=isAccountPrivacy();const shownMail=shownAccountEmail(acct?.email||key,masked);if(acct?.alias){if(masked)return compact?displayAccountName(acct,true):`${displayAccountName(acct,true)} (${shownMail})`;return compact?acct.alias:`${acct.alias} (${acct.email||key})`;}if(compact)return masked?(shownMail.split('@')[0]||shownMail):(key.split('@')[0]||key);return shownMail;};
    const collectAccountEmails=(dashboard,rows,activeEmail,rowsAreEmails=false)=>{const seen=new Set(),list=[];const add=value=>{const key=String(value||'').trim().toLowerCase();if(key&&!seen.has(key)){seen.add(key);list.push(key);}};if(!dashboard?.isRemoteSsh)add(activeEmail);for(const e of dashboard?.accountEmails||[])add(e);for(const r of rows||[])add(rowsAreEmails?r:r?.accountEmail);if(!dashboard?.isRemoteSsh){for(const acct of env.accounts?.()?.accounts||[])add(acct?.email);}return list;};
    const collectDevices=(dashboard,rows)=>{const map=new Map();for(const d of dashboard?.devices||[]){if(d?.deviceId&&!map.has(d.deviceId))map.set(d.deviceId,d);}for(const r of rows||[]){if(r?.deviceId&&!map.has(r.deviceId))map.set(r.deviceId,{deviceId:r.deviceId,deviceName:r.deviceName||r.deviceId,isLocal:'isLocal' in r?Boolean(r.isLocal):!r.isRemotePeer});}return [...map.values()];};
    function OverviewSkeleton(){
      const bar=(w,hPx=12,cls='')=>h('span',{className:`pt-skel ${cls}`.trim(),style:{width:typeof w==='number'?`${w}px`:w,height:`${hPx}px`},'aria-hidden':true});
      return h('div',{className:'pt-stack','data-testid':'agy-overview-skeleton','aria-busy':'true','aria-label':text('正在加载概览数据','Loading overview data')},
        h('div',{className:'pt-toolbar'},
          bar(156,32,'pt-skel-pill'),
          bar(210,14)),
        h('div',{className:'pt-metrics'},
          ...[0,1,2].map(i=>h('div',{key:i,className:'pt-card pt-metric'},
            h('div',{className:'pt-metric-label'},bar(68,12),bar(28,28)),
            bar(i===1?112:88,28),
            bar(i===0?124:142,12),
            bar('100%',34,'pt-spark')))),
        h('section',{className:'pt-card'},
          h('div',{className:'pt-card-head'},bar(88,14),bar(124,26,'pt-skel-pill')),
          h('div',{className:'pt-heat'},bar('100%',118),h('div',{className:'pt-row'},bar(42,10),bar(42,10),bar(42,10)))),
        h('section',{className:'pt-card'},
          h('div',{className:'pt-card-head'},bar(96,14),bar(64,12)),
          h('div',{className:'pt-health'},
            ...[0,1,2].map(i=>h('div',{key:i,className:'pt-health-row'},bar(104,12),bar('100%',16),bar(32,12))))),
        h('div',{className:'pt-grid2'},
          ...[0,1].map(cardIdx=>h('section',{key:cardIdx,className:'pt-card'},
            h('div',{className:'pt-card-head'},bar(88,14)),
            h('div',{className:'pt-dist-card'},
              h('div',{className:'pt-distribution-chart'},h('div',{className:'pt-skel-ring pt-skel-ring-sm','aria-hidden':true})),
              h('div',{className:'pt-dist-card-legend'},
                ...[0,1,2].map(i=>h('div',{key:i,className:'pt-dist-card-row'},bar(112,12),bar(48,12),bar(32,12)))))))));
    }
    function EventTableSkeleton({errors=false}){
      const bar=(w,hPx=12,cls='')=>h('span',{className:`pt-skel ${cls}`.trim(),style:{width:typeof w==='number'?`${w}px`:w,height:`${hPx}px`},'aria-hidden':true});
      return h('div',{className:'pt-stack','data-testid':'agy-events-skeleton','aria-busy':'true','aria-label':text('正在加载事件记录','Loading event log')},
        h('div',{className:'pt-toolbar'},
          h('span',{className:'pt-skel pt-skel-pill',style:{flex:1,minWidth:'160px',height:'32px'},'aria-hidden':true}),
          bar(112,32,'pt-skel-pill'),
          !errors&&bar(96,32,'pt-skel-pill')),
        h('div',{className:'pt-card pt-skel-table'},
          ...[0,1,2,3,4,5].map(i=>h('div',{key:i,className:'pt-skel-tr'},
            bar(112,12),
            bar(i%2===0?'78%':'64%',12),
            bar(52,12,'pt-skel-pill'),
            bar(66,12),
            bar(56,12)))));
    }
    const activePricingMode=dashboard=>{const raw=env.options?.().pricingMode||dashboard?.pricing?.mode||'standard';return raw==='promo'?'promo':'standard';};
    const activePlanContext=()=>{
      const cap=env.capabilities?.()||{};
      const store=env.accounts?.();
      const H=helpers();
      const activeAcct=H?.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const capTier=cap.tier||((cap.subscription?.id||cap.subscription?.label)?{id:cap.subscription.id,name:cap.subscription.label,...(cap.subscription.multiplier?{multiplier:cap.subscription.multiplier}:{})}:((cap.planId||cap.plan)?{id:cap.planId,name:cap.plan}:null));
      const hasTier=t=>Boolean(t&&(t.id||t.name));
      const hasEnrichment=t=>Boolean(t&&(t.upgradeSubscriptionText||t.upgradeSubscriptionUri||t.multiplier));
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const acctEmail=String(activeAcct?.email||'').trim().toLowerCase();
      const emailMatches=Boolean(!capEmail||!acctEmail||capEmail===acctEmail);
      let tier;
      if(activeAcct){
        const fused=emailMatches?fuseActiveAccount(activeAcct,true,null,capEmail,capTier):activeAcct;
        tier=hasEnrichment(fused?.tier)?fused.tier:(emailMatches&&hasTier(capTier)?capTier:(hasTier(fused?.tier)?fused.tier:capTier));
      }else{
        tier=capTier;
      }
      const plan=planInfoOf(tier);
      const isSubscription=['ultra','pro','plus','free'].includes(plan.family);
      return{...plan,isSubscription};
    };
    const pricingBasisTooltip=(mode,plan)=>{
      const planText=plan?.isSubscription&&plan?.label&&plan.label!=='-'?plan.label:text('Google One AI','Google One AI');
      if(mode==='promo'){
        return plan?.isSubscription
          ?text(`按含 API 限时首发优惠的公开 API 单价估算（优惠仅适用于 API / Cloud 付费账单，不适用于 ${planText} 订阅配额）。可在「价格」或「设置」中切换为正式标准价。`,`Estimated with public API rates including introductory promos (paid API/Cloud billing only, not ${planText} subscription quotas). Switch to Standard in Pricing or Settings.`)
          :text('按含 API 限时首发优惠的公开 API 单价估算（优惠仅适用于 API / Cloud 付费账单），不代表订阅实付账单。可在「价格」或「设置」中切换为正式标准价。','Estimated with public API rates including introductory promos (paid API/Cloud billing only), not subscription billing. Switch to Standard in Pricing or Settings.');
      }
      return plan?.isSubscription
        ?text(`按公开 API 正式标准单价估算等效参考费用（不含仅限 API / Cloud 付费账单的限时首发优惠）；当前 ${planText} 订阅按周期配额计费，不按 Token 实付。可在「价格」或「设置」中切换口径。`,`Estimated API-equivalent cost using official standard list rates (excluding API/Cloud-only introductory promos). Your ${planText} subscription is quota-based, not billed per token. Switch basis in Pricing or Settings.`)
        :text('按公开 API 正式标准单价估算等效参考费用（不含限时首发优惠），不代表订阅实付账单。可在「价格」或「设置」中切换口径。','Estimated API-equivalent cost using official standard list rates (excluding introductory promos), not subscription billing. Switch basis in Pricing or Settings.');
    };
    const promoThroughDate=until=>{
      const ms=Date.parse(`${until}T00:00:00Z`);
      return Number.isFinite(ms)?new Date(ms-86400000).toISOString().slice(0,10):String(until||'');
    };
    const eventSourceOf=r=>r?.source==='cli'||r?.source==='safety'||r?.source==='t3'||r?.source==='orca'||r?.source==='acp'?r.source:'app';
    const usageSourceItems=rowsOrSet=>{
      let sources;
      if(rowsOrSet instanceof Set){
        sources=rowsOrSet;
      }else{
        sources=new Set();
        for(const r of rowsOrSet||[])sources.add(eventSourceOf(r));
      }
      const o=env.options();
      const hasCli=sources.has('cli');
      const hasT3=Boolean(o.includeT3Acp||o.includeExternalAcp)||sources.has('t3');
      const hasOrca=Boolean(o.includeOrcaAcp||o.includeExternalAcp)||sources.has('orca');
      const hasAcp=Boolean(o.includeExternalAcp||(Array.isArray(o.extraAcpDirs)&&o.extraAcpDirs.length>0))||sources.has('acp');
      const hasSafety=Boolean(o.includeSafetyMonitor)||sources.has('safety');
      return hasCli||hasT3||hasOrca||hasAcp||hasSafety?[
        ['all',text('全部来源','All sources')],['app','App'],
        ...(hasCli?[['cli','CLI']]:[]),...(hasT3?[['t3','T3 Code']]:[]),...(hasOrca?[['orca','Orca']]:[]),...(hasAcp?[['acp',text('外部 ACP','External ACP')]]:[]),...(hasSafety?[['safety',text('权限审核','Safety')]]:[])
      ]:[];
    };
    const estimatedTokens=()=>h('span',{className:'pt-muted pt-estimated-tokens','data-testid':'agy-estimated-tokens'},text('估算','est.'));
    const formatLocalYmd=ms=>{const d=new Date(ms);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
    const dashboardSinceMsForView=(tab,overviewState,now=Date.now())=>{
      if(tab!=='overview')return 0;
      const floorHour=ms=>Math.max(0,Math.floor(ms/3600000)*3600000);
      const preset=overviewState?.preset||'weeklyQuota';
      if(preset==='today'||preset==='24h'||preset==='yesterday')return floorHour(now-3*864e5);
      if(preset==='weeklyQuota'||preset==='week')return floorHour(now-10*864e5);
      if(preset==='month'||preset==='30d')return floorHour(now-35*864e5);
      return 0;
    };
    const createOverviewViewState=defaultPreset=>({
      preset:defaultPreset||'weeklyQuota',
      lastDefaultPreset:defaultPreset||'weeklyQuota',
      start:formatLocalYmd(Date.now()-864e5),
      end:formatLocalYmd(Date.now()),
      accountFilter:null,
      userPickedAccount:false,
      deviceFilter:'all',
      sourceFilter:'all',
      projectFilter:null,
      modelFilter:null,
      heatmapMetric:'tokens',
      projectMetric:'tokens',
      projectExpanded:false
    });
    const modelFilterKey=id=>(id?String(id):'__unknown__');
    const requestModelKey=r=>modelFilterKey(typeof D.modelIdentity==='function'?D.modelIdentity(r?.model).id:String(r?.model||'').trim().toLowerCase());
    const requestProjectId=r=>typeof D.projectIdentity==='function'?D.projectIdentity(r).id:(r?.projectPath||r?.projectName||'__unassigned__');
    const fmtTtft=ms=>(!Number.isFinite(ms)||ms<=0)?'-':(ms<1000?`${Math.round(ms)}ms`:`${(ms/1000).toFixed(2)}s`);
    function Overview({dashboard,viewState:externalViewState=null,onViewStateChange=null,onDrillDown=null}){
      const opts=env.options?.()||{},lang=opts.language||'zh-CN',defaultPreset=opts.overviewRange||'weeklyQuota';
      const [localViewState,setLocalViewState]=R.useState(()=>createOverviewViewState(defaultPreset));
      const [expandedModelVariants,setExpandedModelVariants]=R.useState(()=>({}));
      const viewState=externalViewState||localViewState;
      const updateViewState=patch=>{
        const apply=prev=>{
          const base=prev||createOverviewViewState(defaultPreset);
          const nextPatch=typeof patch==='function'?patch(base):patch;
          return{...base,...nextPatch};
        };
        if(typeof onViewStateChange==='function')onViewStateChange(apply);
        else setLocalViewState(apply);
      };
      const preset=viewState.preset||defaultPreset;
      const start=viewState.start||formatLocalYmd(Date.now()-864e5);
      const end=viewState.end||formatLocalYmd(Date.now());
      const deviceFilter=viewState.deviceFilter||'all';
      const sourceFilter=viewState.sourceFilter||'all';
      const rawProjectFilter=viewState.projectFilter??null;
      const rawModelFilter=viewState.modelFilter??null;
      const activeEmail=String(dashboard?.activeAccountEmail||env.capabilities?.()?.email||'').trim().toLowerCase();
      const allRequests=dashboard?.requests||emptyRows;
      const reqIndex=useMemo(()=>{
        const sources=new Set();
        const rowEmailSet=new Set();
        const rowEmails=[];
        const devMap=new Map();
        let hasUnattributed=false;
        for(let i=0;i<allRequests.length;i++){
          const r=allRequests[i];
          sources.add(eventSourceOf(r));
          const email=String(r?.accountEmail||'').trim().toLowerCase();
          if(!email)hasUnattributed=true;
          else if(!rowEmailSet.has(email)){rowEmailSet.add(email);rowEmails.push(email);}
          if(r?.deviceId&&!devMap.has(r.deviceId))devMap.set(r.deviceId,{deviceId:r.deviceId,deviceName:r.deviceName||r.deviceId,isLocal:!r.isRemotePeer});
        }
        return {sources,rowEmailSet,rowEmails,hasUnattributed,rowDevices:[...devMap.values()]};
      },[allRequests]);
      const sourceItems=useMemo(()=>usageSourceItems(reqIndex.sources),[reqIndex,opts.includeSafetyMonitor,opts.includeT3Acp,opts.includeOrcaAcp,opts.includeExternalAcp,opts.extraAcpDirs,opts.language]);
      const isRemoteSsh=Boolean(dashboard?.isRemoteSsh);
      const accountEmails=collectAccountEmails(dashboard,reqIndex.rowEmails,activeEmail,true);
      const hasUnattributed=reqIndex.hasUnattributed;
      const showAccountFilter=isRemoteSsh?(accountEmails.length>1||(accountEmails.length>=1&&hasUnattributed)):(accountEmails.length>1||(Boolean(opts.multiAccount)&&accountEmails.length>=1&&hasUnattributed));
      const hasActiveRows=Boolean(activeEmail&&reqIndex.rowEmailSet.has(activeEmail));
      const defaultAllAccounts=Boolean(opts.syncSharedQuotaPool)&&accountEmails.length>1;
      const autoAccountFilter=(!isRemoteSsh&&!defaultAllAccounts&&showAccountFilter&&hasActiveRows&&activeEmail)?activeEmail:'all';
      const accountFilter=viewState.userPickedAccount?(viewState.accountFilter??'all'):autoAccountFilter;
      const devices=collectDevices(dashboard,reqIndex.rowDevices);
      const showDeviceFilter=!isRemoteSsh&&devices.length>1;
      const validAccountFilter=accountFilter==='all'||(accountFilter==='__unattributed__'&&hasUnattributed)||accountEmails.includes(accountFilter);
      const effectiveAccountFilter=showAccountFilter&&validAccountFilter?accountFilter:'all';
      const effectiveDeviceFilter=showDeviceFilter&&devices.some(d=>d.deviceId===deviceFilter)?deviceFilter:'all';
      const effectiveSourceFilter=sourceItems.some(([key])=>key===sourceFilter)?sourceFilter:'all';
      const baseScopedRequests=useMemo(()=>!dashboard||(effectiveAccountFilter==='all'&&effectiveDeviceFilter==='all')?allRequests:allRequests.filter(r=>{
        const reqEmail=String(r?.accountEmail||'').trim().toLowerCase();
        const accountOk=effectiveAccountFilter==='all'||(effectiveAccountFilter==='__unattributed__'?!reqEmail:reqEmail===effectiveAccountFilter);
        const deviceOk=effectiveDeviceFilter==='all'||r?.deviceId===effectiveDeviceFilter;
        return accountOk&&deviceOk;
      }),[allRequests,effectiveAccountFilter,effectiveDeviceFilter]);
      const now=Date.now();
      const oldestRequestTimestamp=useMemo(()=>{
        let oldest=Infinity;
        for(const r of baseScopedRequests){if((effectiveSourceFilter==='all'||eventSourceOf(r)===effectiveSourceFilter)&&Number.isFinite(r.timestampMs)&&r.timestampMs<oldest)oldest=r.timestampMs;}
        return oldest;
      },[baseScopedRequests,effectiveSourceFilter]);
      const oldestTimestamp=Math.min(now,oldestRequestTimestamp);
      const rangeEmail=effectiveAccountFilter==='all'?(preset==='weeklyQuota'?activeEmail:''):(effectiveAccountFilter==='__unattributed__'?'':effectiveAccountFilter);
      const range=dashboard?D.dateRange(preset,now,{start,end,oldestTimestamp,account:env.account?.(),estimates:env.estimates?.(),accounts:env.accounts?.(),quotaSamples:dashboard?.quotaSamples,email:rangeEmail,filterByEmail:effectiveAccountFilter!=='all',activeEmail,fetchedAtMs:env.accountFetchedAt?.()}):null;
      const catalog=env.capabilities?.()?.models||emptyCapabilities;
      const rangeKey=range&&(D.overviewSummaryRangeKey?.(baseScopedRequests,range)??JSON.stringify(range));
      const rangeSummary=useMemo(()=>range?D.summarizeRequests(baseScopedRequests,range,catalog,{source:effectiveSourceFilter}):null,[baseScopedRequests,rangeKey,catalog,effectiveSourceFilter]);
      const rangeReqs=rangeSummary?.requests||[];
      const effectiveProjectFilter=dashboard&&rawProjectFilter!=null&&rangeReqs.some(r=>requestProjectId(r)===rawProjectFilter)?rawProjectFilter:null;
      const projectCheckedReqs=effectiveProjectFilter?rangeReqs.filter(r=>requestProjectId(r)===effectiveProjectFilter):rangeReqs;
      const effectiveModelFilter=dashboard&&rawModelFilter!=null&&projectCheckedReqs.some(r=>requestModelKey(r)===rawModelFilter)?rawModelFilter:null;
      const staleProject=Boolean(dashboard&&rawProjectFilter!=null&&effectiveProjectFilter==null);
      const staleModel=Boolean(dashboard&&rawModelFilter!=null&&effectiveModelFilter==null);
      R.useEffect(()=>{
        if(viewState.lastDefaultPreset!==defaultPreset){
          updateViewState({preset:defaultPreset,lastDefaultPreset:defaultPreset});
        }
      },[defaultPreset,viewState.lastDefaultPreset]);
      R.useEffect(()=>{
        if(!staleProject&&!staleModel)return;
        updateViewState({
          ...(staleProject?{projectFilter:null}:{}),
          ...(staleModel?{modelFilter:null}:{})
        });
      },[staleProject,staleModel]);
      const {summary,projectSummary,modelSummary}=useMemo(()=>{
        if(!rangeSummary)return {};
        const hasCrossFilter=Boolean(effectiveProjectFilter||effectiveModelFilter);
        const crossFilteredReqs=hasCrossFilter
          ?rangeReqs.filter(r=>(!effectiveProjectFilter||requestProjectId(r)===effectiveProjectFilter)&&(!effectiveModelFilter||requestModelKey(r)===effectiveModelFilter))
          :rangeReqs;
        const summary=hasCrossFilter
          ?D.summarizeRequests(crossFilteredReqs,range,catalog,{source:effectiveSourceFilter})
          :rangeSummary;
        const projectSummary=effectiveProjectFilter
          ?(effectiveModelFilter
            ?D.summarizeRequests(rangeReqs.filter(r=>requestModelKey(r)===effectiveModelFilter),range,[],{source:effectiveSourceFilter})
            :rangeSummary)
          :summary;
        const modelSummary=effectiveModelFilter
          ?(effectiveProjectFilter
            ?D.summarizeRequests(rangeReqs.filter(r=>requestProjectId(r)===effectiveProjectFilter),range,catalog,{source:effectiveSourceFilter})
            :rangeSummary)
          :summary;
        return {summary,projectSummary,modelSummary};
      },[rangeSummary,rangeKey,catalog,effectiveSourceFilter,effectiveProjectFilter,effectiveModelFilter]);
      const modelVariantsById=useMemo(()=>modelSummary?.requests&&typeof D.summarizeModelVariants==='function'?D.summarizeModelVariants(modelSummary.requests):new Map(),[modelSummary?.requests]);
      if(!dashboard)return h(OverviewSkeleton);
      const setPreset=next=>updateViewState({preset:next});
      const setStart=next=>updateViewState({start:next});
      const setEnd=next=>updateViewState({end:next});
      const setAccountFilter=next=>updateViewState({accountFilter:next,userPickedAccount:true});
      const setDeviceFilter=next=>updateViewState({deviceFilter:next});
      const setSourceFilter=next=>updateViewState({sourceFilter:next});
      const setProjectFilter=next=>updateViewState(prev=>({projectFilter:typeof next==='function'?next(prev.projectFilter??null):next}));
      const toggleModelFilter=key=>updateViewState(prev=>({modelFilter:(prev.modelFilter??null)===key?null:key}));
      const metaMap=showAccountFilter?accountMetaMap():null;
      const accountItems=[['all',text('全部账号','All accounts')],...accountEmails.map(email=>[email,formatAccountLabel(email,metaMap,false)]),...(hasUnattributed?[['__unattributed__',text('历史未归属','Unattributed history')]]:[])];
      const deviceItems=[['all',text('全部设备','All devices')],...devices.map(d=>[d.deviceId,d.isLocal?`${d.deviceName} (${text('本机','This device')})`:d.deviceName])];
      const activeModels=modelSummary.models.filter(m=>m.requests>0),distEntries=D.distributionModels(modelSummary.models);
      const safetyRequests=summary.requests.filter(r=>eventSourceOf(r)==='safety');
      const hasEstimatedTokens=safetyRequests.some(r=>r.trajectoryLength!=null);
      const billableCount=summary.requests.length-safetyRequests.length;
      const billablePriced=summary.priced-safetyRequests.filter(r=>r.costUsd!=null).length;
      const totalIn=(summary.inputTokens||0)+(summary.cacheReadTokens||0),avgCost=billablePriced>0?summary.cost/billablePriced:null;
      const hasUnpriced=billablePriced<billableCount;
      const fmtCycleFull=ms=>new Date(ms).toLocaleString(lang,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
      const fmtCycleShort=ms=>new Date(ms).toLocaleString(lang,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
      const activePools=range.activePools||[];
      const singleReset=activePools.length<=1||activePools.every(p=>Math.abs(p.resetTimeMs-activePools[0].resetTimeMs)<60000);
      const weeklyLabel=range.status==='active'
        ?(singleReset
          ?text(`${fmtCycleFull(range.start)} - 现在（${fmtCycleShort(range.resetTimeMs)} 重置）`,`${fmtCycleFull(range.start)} - Now (resets ${fmtCycleShort(range.resetTimeMs)})`)
          :text(`${fmtCycleFull(range.start)} - 现在（${activePools.map(p=>`${p.label} ${fmtCycleShort(p.resetTimeMs)}`).join(' / ')} 重置）`,`${fmtCycleFull(range.start)} - Now (resets ${activePools.map(p=>`${p.label} ${fmtCycleShort(p.resetTimeMs)}`).join(' / ')})`))
        :range.status==='unstarted'
          ?text('本轮周限额尚未开始消耗（剩余 100%）','Current weekly quota untouched (100% remaining)')
          :range.status==='expired'
            ?text('本轮周限额已过重置时间，待刷新最新周期','Weekly reset time passed; awaiting latest quota refresh')
            :!env.account?.()
              ?text('最近 7 天（正在同步周限额重置时间…）','Last 7 days (syncing weekly reset time…)')
              :text('最近 7 天（暂未读取到周限额周期）','Last 7 days (weekly quota window unavailable)');
      const weeklyTitle=range.status==='active'&&activePools.length>0?activePools.map(p=>`${p.label}: ${fmtCycleFull(p.startMs)} - ${fmtCycleFull(p.resetTimeMs)}`).join('\n'):undefined;
      const rangeSummaryText=preset==='weeklyQuota'
        ?weeklyLabel
        :preset==='all'
          ?text('全部时间','All time')
          :preset==='today'
            ?`${new Date(range.start).toLocaleDateString(lang)} 00:00 - ${text('现在','Now')}`
            :preset==='yesterday'
              ?`${new Date(range.start).toLocaleDateString(lang)} 00:00 - 24:00`
              :preset==='24h'
                ?`${fmtCycleShort(range.start)} - ${text('现在','Now')}`
                :`${new Date(range.start).toLocaleDateString(lang)} - ${new Date(range.end).toLocaleDateString(lang)}`;
      const showWeeklySourceNote=Boolean(!opts.syncSharedQuotaPool&&showAccountFilter&&accountEmails.length>1&&effectiveAccountFilter==='all'&&preset==='weeklyQuota');
      const weeklySourceTip=`${text('未开启共享额度池，全部账号按当前主账号的周限额重置周期统计','Shared quota pool is off; all accounts use the active account weekly reset cycle')}${activeEmail?` (${activeEmail})`:''}`;
      const activeDeviceObj=effectiveDeviceFilter!=='all'?devices.find(d=>d.deviceId===effectiveDeviceFilter)||null:null;
      const activeDeviceLabel=activeDeviceObj?(activeDeviceObj.isLocal?`${activeDeviceObj.deviceName} (${text('本机','This device')})`:activeDeviceObj.deviceName):'';
      const activeProjectObj=effectiveProjectFilter&&typeof D.summarizeProjects==='function'?D.summarizeProjects(rangeReqs).find(p=>p.id===effectiveProjectFilter)||null:null;
      const activeProjectLabel=effectiveProjectFilter?(effectiveProjectFilter==='__unassigned__'?text('未归属项目','Unassigned'):(activeProjectObj?.displayName||activeProjectObj?.name||effectiveProjectFilter)):'';
      const activeModelLabel=effectiveModelFilter?(effectiveModelFilter==='__unknown__'?t('未知模型'):modelDisplay(effectiveModelFilter)):'';
      const buildDrillPayload=(extra={})=>({
        account:showAccountFilter?effectiveAccountFilter:undefined,
        device:showDeviceFilter?effectiveDeviceFilter:undefined,
        source:sourceItems.length?effectiveSourceFilter:undefined,
        projectId:effectiveProjectFilter||undefined,
        projectLabel:activeProjectLabel||undefined,
        modelId:effectiveModelFilter||undefined,
        ...extra
      });
      const requestCount=(state,count,label)=>h('span',{className:'pt-status','data-state':state},h('span',{className:'pt-status-dot','aria-hidden':true}),`${count} ${t(label)}`);
      const errorCountEl=(typeof onDrillDown==='function'&&summary.errors>0)
        ?h('button',{
          type:'button',
          className:'pt-status pt-drill-link',
          'data-state':'error',
          'data-testid':'agy-overview-errors-drill',
          'data-pt-tip':text('查看错误事件','View error events'),
          onClick:()=>onDrillDown(buildDrillPayload({tab:'errors'}))
        },h('span',{className:'pt-status-dot','aria-hidden':true}),`${summary.errors} ${t('错误')}`)
        :requestCount('error',summary.errors,'错误');
      const requestDetail=h('div',null,
        h('div',{className:'pt-metric-counts'},
          requestCount('success',summary.success,'成功'),errorCountEl,
          summary.recorded>0&&requestCount('recorded',summary.recorded,'已记录')),
        summary.retryErrorCount>0&&h('div',null,`${summary.retryErrorCount} ${retryErrorsLabel()}`));
      const costDetail=(avgCost!=null||hasUnpriced)
        ?h('div',{style:{display:'flex',flexDirection:'column',gap:2}},
          avgCost!=null&&h('span',null,text(`单次均价 ${money(avgCost)}`,`Avg ${money(avgCost)} / req`)),
          hasUnpriced&&h('span',{
            'data-testid':'agy-overview-unpriced-hint',
            'data-pt-tip':text('未定价模型的请求不计入费用总计','Requests from unpriced models are excluded from total cost')
          },text(`已定价 ${billablePriced} / ${billableCount} 次请求`,`Priced ${billablePriced} / ${billableCount} requests`)))
        :false;
      const ttftTip=model=>{
        if(!(Number.isFinite(model.avgTtftMs)&&model.avgTtftMs>0))return undefined;
        const lines=[`${text('平均','Avg')}: ${fmtTtft(model.avgTtftMs)}`];
        const qParts=[];
        if(Number.isFinite(model.p50TtftMs)&&model.p50TtftMs>0)qParts.push(`P50: ${fmtTtft(model.p50TtftMs)}`);
        if(Number.isFinite(model.p90TtftMs)&&model.p90TtftMs>0)qParts.push(`P90: ${fmtTtft(model.p90TtftMs)}`);
        if(qParts.length)lines.push(qParts.join(' / '));
        const sampleCount=Number.isFinite(model.ttftCount)&&model.ttftCount>0?model.ttftCount:null;
        const bufferedCount=Number.isFinite(model.bufferedTtftCount)&&model.bufferedTtftCount>0?model.bufferedTtftCount:0;
        const genuineCount=Number.isFinite(model.genuineTtftCount)?model.genuineTtftCount:(sampleCount!=null?Math.max(0,sampleCount-bufferedCount):null);
        if(sampleCount!=null){
          if(genuineCount===0&&bufferedCount>0)lines.push(`${text('样本','Samples')}: ${sampleCount} (${text('仅短尾缓冲','buffered only')})`);
          else if(bufferedCount>0)lines.push(`${text('样本','Samples')}: ${sampleCount} (${text('已排除短尾缓冲','buffered excluded')}: ${bufferedCount})`);
          else lines.push(`${text('样本','Samples')}: ${sampleCount}`);
        }else if(bufferedCount>0){
          lines.push(`${text('短尾缓冲样本','Buffered samples')}: ${bufferedCount}`);
        }
        return lines.join('\n');
      };
      const tokensTip=model=>{
        if(!(model.tokens>0))return undefined;
        const lines=[
          `${text('未缓存输入','Uncached input')}: ${n(model.inputTokens||0)}`,
          `${t('缓存读取')}: ${n(model.cacheReadTokens||0)}`,
          `${t('输出')}: ${n(model.outputTokens||0)}`
        ];
        if(model.thinkingTokens>0)lines.push(`${t('思考 Token')}: ${n(model.thinkingTokens)}`);
        return lines.join('\n');
      };
      const activeChips=[];
      if(effectiveDeviceFilter!=='all'){
        activeChips.push(h('span',{key:'device',className:'pt-filter-chip','data-testid':'agy-overview-chip-device'},
          h('span',{'data-pt-tip':activeDeviceLabel},`${text('设备','Device')}: ${activeDeviceLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-device-clear','aria-label':text('清除设备筛选','Clear device filter'),onClick:()=>setDeviceFilter('all')},'×')));
      }
      if(effectiveProjectFilter){
        activeChips.push(h('span',{key:'project',className:'pt-filter-chip','data-testid':'agy-overview-chip-project'},
          h('span',{'data-pt-tip':activeProjectObj?.path||activeProjectLabel},`${text('项目','Project')}: ${activeProjectLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-project-clear','aria-label':text('清除项目筛选','Clear project filter'),onClick:()=>setProjectFilter(null)},'×')));
      }
      if(effectiveModelFilter){
        activeChips.push(h('span',{key:'model',className:'pt-filter-chip','data-testid':'agy-overview-chip-model'},
          h('span',{'data-pt-tip':activeModelLabel},`${text('模型','Model')}: ${activeModelLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-model-clear','aria-label':text('清除模型筛选','Clear model filter'),onClick:()=>updateViewState({modelFilter:null})},'×')));
      }
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-toolbar pt-filter-bar','data-testid':'agy-overview-filter-bar'},
          h(Select,{value:preset,onChange:next=>{setPreset(next);if(next!=='custom'&&next!==opts.overviewRange)void env.change?.({overviewRange:next});},label:text('时间范围','Time range'),testId:'agy-range',items:overviewRangeItems(true)}),
          showAccountFilter&&h(Select,{value:effectiveAccountFilter,onChange:setAccountFilter,label:text('账号','Account'),testId:'agy-overview-account-filter',items:accountItems,preserveValueText:true}),
          showDeviceFilter&&h(Select,{value:effectiveDeviceFilter,onChange:setDeviceFilter,label:text('设备','Device'),testId:'agy-overview-device-filter',items:deviceItems,preserveValueText:true}),
          sourceItems.length>0&&h(Select,{value:effectiveSourceFilter,onChange:setSourceFilter,label:text('来源','Source'),testId:'agy-overview-source-filter',items:sourceItems,preserveValueText:true}),
          preset==='custom'&&h(DateRangePicker,{start,end,onChange:(a,b)=>{setStart(a);setEnd(b);}}),
          preset!=='custom'&&h('span',{className:'pt-muted','data-testid':'agy-range-summary','data-pt-tip':preset==='weeklyQuota'?weeklyTitle:undefined},rangeSummaryText),
          showWeeklySourceNote&&h('span',{className:'pt-range-note','data-testid':'agy-weekly-source-note','data-pt-tip':weeklySourceTip},text('周周期按当前主账号计算','Weekly window follows active account')),
          activeChips.length>0&&h('div',{className:'pt-active-filters','data-testid':'agy-overview-active-filters'},
            ...activeChips,
            typeof onDrillDown==='function'&&h('button',{
              type:'button',
              className:'pt-filter-chip-action',
              'data-testid':'agy-overview-drill-requests',
              onClick:()=>onDrillDown(buildDrillPayload({tab:'requests'}))
            },icon('open_in_new',12),text('查看筛选请求','View filtered requests')),
            activeChips.length>1&&h('button',{
              type:'button',
              className:'pt-filter-chip-action',
              'data-testid':'agy-overview-chips-clear-all',
              onClick:()=>updateViewState({deviceFilter:'all',projectFilter:null,modelFilter:null})
            },t('清除筛选')))),
        h('div',{className:'pt-metrics'},
          h(Metric,{label:'请求次数',value:n(summary.requests.length),detail:requestDetail,values:summary.points.map(p=>p.requests),iconName:'swap_horiz'}),
          h(Metric,{label:'累计 Token',value:h(R.Fragment,null,n(summary.tokens),hasEstimatedTokens&&estimatedTokens()),detail:h('div',{style:{display:'flex',flexDirection:'column',gap:2}},h('span',null,`${n(totalIn)} ${t('输入')} / ${n(summary.outputTokens)} ${t('输出')}`),summary.cacheHitPercent!=null&&h('span',{'data-pt-tip':text(`缓存读取 ${n(summary.cacheReadTokens)} / 总输入 ${n(totalIn)}`,`Cache read ${n(summary.cacheReadTokens)} / Total input ${n(totalIn)}`)},text('缓存命中 ','Cache hit '),h('span',{className:'pt-cache-hit','data-tone':cacheTone(summary.cacheHitPercent,false),'data-testid':'agy-overview-cache-hit'},`${summary.cacheHitPercent.toFixed(1)}%`),` (${n(summary.cacheReadTokens)})`)),values:summary.points.map(p=>p.tokens),iconName:'token'}),
          h(Metric,{label:'费用',value:money(summary.cost),detail:costDetail,values:summary.points.map(p=>p.cost),iconName:'payments'})),
        h(Heatmap,{requests:summary.requests,range,metric:viewState.heatmapMetric||'tokens',onMetricChange:next=>updateViewState({heatmapMetric:next})}),
        h(Health,{summary}),
        h(Distribution,{summary,selectedModelId:effectiveModelFilter,onSelectModel:toggleModelFilter}),
        showDeviceFilter&&effectiveDeviceFilter==='all'&&h(DeviceDistribution,{summary,devices,onSelectDevice:setDeviceFilter}),
        h(ProjectUsage,{
          summary:projectSummary,
          range,
          selectedProjectId:effectiveProjectFilter,
          onSelectProject:setProjectFilter,
          metric:viewState.projectMetric||'tokens',
          onMetricChange:next=>updateViewState({projectMetric:next}),
          expanded:Boolean(viewState.projectExpanded),
          onExpandedChange:next=>updateViewState({projectExpanded:next}),
          onDrillDown:typeof onDrillDown==='function'?(pid,plabel)=>onDrillDown(buildDrillPayload({tab:'requests',projectId:pid,projectLabel:plabel})):null
        }),
        card(text('模型数据','Model statistics'),activeModels.length?h('div',{className:'pt-table-wrap'},h('table',{className:'pt-table','data-testid':'agy-model-statistics'},h('thead',null,h('tr',null,...[['模型',text('模型','Model')],['请求次数',t('请求次数')],['Token',t('Token')],['缓存命中',t('缓存命中')],['费用',t('费用')],['平均首字',text('平均首字','Avg TTFT')],['平均速度',t('平均速度')],['峰值速度',t('峰值速度')]].map(([key,label])=>h('th',{key,className:key==='模型'?'':'numeric'},label)))),h('tbody',null,...activeModels.flatMap(model=>{
          const mKey=modelFilterKey(model.id);
          const colorIdx=distEntries.findIndex(e=>e.id===model.id),chartClass=`pt-chart-${colorIdx>=0?colorIdx:5}`,mTotalIn=(model.inputTokens||0)+(model.cacheReadTokens||0),modelLabel=modelDisplay(model.id)||t('未知模型');
          const isSelected=effectiveModelFilter===mKey;
          const variantGroup=modelVariantsById.get(model.id||'')||null;
          const isVariantsExpanded=Boolean(variantGroup&&expandedModelVariants[mKey]);
          const parentRow=h('tr',{
            key:mKey,
            className:'pt-model-row',
            'data-testid':`agy-model-row-${mKey}`,
            'data-model-id':mKey,
            'data-selected':isSelected?'true':undefined,
            'data-dim':(effectiveModelFilter&&!isSelected)?'true':undefined,
            role:'button',
            tabIndex:0,
            'aria-pressed':isSelected,
            onClick:()=>toggleModelFilter(mKey),
            onKeyDown:e=>{if(e.target!==e.currentTarget)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleModelFilter(mKey);}}
          },
            h('td',null,h('span',{className:`pt-distribution-model ${chartClass}`},
              h('span',{className:'pt-donut-dot','aria-hidden':true}),
              h('span',{className:'pt-label','data-pt-tip':`${modelLabel}\n${text('点击按此模型筛选概览','Click to filter overview by this model')}`},modelLabel),
              variantGroup&&h('button',{
                type:'button',
                className:'pt-variant-toggle',
                'data-testid':`agy-model-variants-toggle-${mKey}`,
                'aria-expanded':isVariantsExpanded,
                'aria-label':isVariantsExpanded?text('收起路由变体对照','Collapse routing variants'):text('展开路由变体对照','Expand routing variants'),
                'data-pt-tip':`${isVariantsExpanded?text('收起路由变体对照','Collapse routing variants'):text('展开路由变体对照','Expand routing variants')} (${variantGroup.variantCount})`,
                onKeyDown:e=>e?.stopPropagation?.(),
                onClick:e=>{e?.stopPropagation?.();setExpandedModelVariants(prev=>({...prev,[mKey]:!prev[mKey]}));}
              },h('span',{className:'pt-variant-chevron','aria-hidden':true},icon('chevron_right',12)),String(variantGroup.variantCount)),
              typeof onDrillDown==='function'&&h('button',{
                type:'button',
                className:'pt-drill-btn',
                'data-testid':`agy-model-drill-${mKey}`,
                'aria-label':text('在请求事件中查看','View in Requests'),
                'data-pt-tip':text('在请求事件中查看','View in Requests'),
                onKeyDown:e=>e?.stopPropagation?.(),
                onClick:e=>{e?.stopPropagation?.();onDrillDown(buildDrillPayload({tab:'requests',modelId:mKey}));}
              },icon('open_in_new',12)))),
            h('td',{className:'numeric'},n(model.requests)),
            h('td',{className:'numeric','data-testid':'agy-model-tokens','data-pt-tip':tokensTip(model)},n(model.tokens)),
            h('td',{className:'numeric','data-testid':'agy-model-cache-hit','data-pt-tip':mTotalIn>0?text(`缓存读取 ${n(model.cacheReadTokens)} / 总输入 ${n(mTotalIn)}`,`Cache read ${n(model.cacheReadTokens)} / Total input ${n(mTotalIn)}`):undefined},h('span',{className:'pt-cache-hit','data-tone':cacheTone(model.cacheHitPercent,false)},model.cacheHitPercent==null?'-':`${model.cacheHitPercent.toFixed(1)}%`)),
            h('td',{className:'numeric'},money(model.cost)),
            h('td',{className:'numeric','data-testid':'agy-model-avg-ttft','data-pt-tip':ttftTip(model)},Number.isFinite(model.avgTtftMs)&&model.avgTtftMs>0?`${(model.avgTtftMs/1000).toFixed(1)}s`:'-'),
            h('td',{className:'numeric'},model.avgTps==null?'-':`${model.avgTps.toFixed(1)} tok/s`),
            h('td',{className:'numeric'},model.peakTps==null?'-':`${model.peakTps.toFixed(1)} tok/s`));
          if(!isVariantsExpanded)return[parentRow];
          const variantRows=variantGroup.variants.map((v,vIdx)=>{
            const vTotalIn=(v.inputTokens||0)+(v.cacheReadTokens||0);
            const vLabel=v.unrecorded?text('未记录','Unrecorded'):v.label;
            const vRoutingDesc=v.routingKind==='mismatch'?text('异族返回','Cross-family model')
              :v.routingKind==='variant'?text('同族路由变体（多为灰度或分档）','Same-family routing variant (often rollout or tiering)')
              :v.routingKind==='matched'?text('一致','Matched'):'';
            const vNameTip=v.unrecorded
              ?text('历史缓存或空流请求未记录实际返回模型','Historical cache or empty-stream requests without recorded response model')
              :[`${text('实际返回','Actual response')}: ${v.responseModel}`,vRoutingDesc].filter(Boolean).join('\n');
            const vSpeedTip=v.avgTps==null
              ?undefined
              :(v.avgTpsMode==='stream'
                ?[
                  `${text('流式均速（已隔离短尾缓冲）','Streaming avg (excl. buffered)')}: ${v.streamAvgTps.toFixed(1)} tok/s (${v.streamCount})`,
                  v.wholeCount>0?`${text('另含端到端样本未混算','Whole-request samples excluded')}: ${v.wholeCount}`:''
                ].filter(Boolean).join('\n')
                :`${text('仅端到端样本（未混入流式均速）','Whole-request samples only')}: ${v.wholeAvgTps.toFixed(1)} tok/s (${v.wholeCount})`);
            const vReqTip=`${v.sharePercent.toFixed(1)}% (${v.success} ${t('成功')} / ${v.errors} ${t('错误')}${v.recorded>0?` / ${v.recorded} ${t('已记录')}`:''})`;
            return h('tr',{
              key:`${mKey}::var::${v.key}`,
              className:'pt-model-variant-row',
              'data-testid':`agy-model-variant-row-${mKey}-${vIdx}`,
              'data-routing':v.routingKind,
              'data-unrecorded':v.unrecorded?'true':undefined,
              'data-dim':(effectiveModelFilter&&!isSelected)?'true':undefined
            },
              h('td',null,h('span',{className:'pt-model-variant-label'},
                h('span',{className:'pt-model-variant-name','data-pt-tip':vNameTip},vLabel),
                v.routingKind==='mismatch'&&h('span',{className:'pt-routing-tag','data-routing':'mismatch'},text('异族返回','Cross-family model')),
                !v.unrecorded&&typeof onDrillDown==='function'&&h('button',{
                  type:'button',
                  className:'pt-drill-btn',
                  'data-testid':`agy-model-variant-drill-${mKey}-${vIdx}`,
                  'aria-label':text('在请求事件中查看此变体','View variant in Requests'),
                  'data-pt-tip':text('在请求事件中查看此变体','View variant in Requests'),
                  onKeyDown:e=>e?.stopPropagation?.(),
                  onClick:e=>{e?.stopPropagation?.();onDrillDown(buildDrillPayload({tab:'requests',modelId:mKey,variantResponseModel:v.responseModel,variantModelEnum:v.modelEnum??null}));}
                },icon('open_in_new',11)))),
              h('td',{className:'numeric','data-pt-tip':vReqTip},n(v.requests)),
              h('td',{className:'numeric','data-pt-tip':tokensTip(v)},n(v.tokens)),
              h('td',{className:'numeric','data-pt-tip':vTotalIn>0?text(`缓存读取 ${n(v.cacheReadTokens)} / 总输入 ${n(vTotalIn)}`,`Cache read ${n(v.cacheReadTokens)} / Total input ${n(vTotalIn)}`):undefined},h('span',{className:'pt-cache-hit','data-tone':cacheTone(v.cacheHitPercent,false)},v.cacheHitPercent==null?'-':`${v.cacheHitPercent.toFixed(1)}%`)),
              h('td',{className:'numeric'},money(v.cost)),
              h('td',{className:'numeric','data-pt-tip':ttftTip(v)},Number.isFinite(v.avgTtftMs)&&v.avgTtftMs>0?`${(v.avgTtftMs/1000).toFixed(1)}s`:'-'),
              h('td',{className:'numeric','data-testid':`agy-model-variant-tps-${mKey}-${vIdx}`,'data-pt-tip':vSpeedTip},v.avgTps==null?'-':`${v.avgTps.toFixed(1)} tok/s`),
              h('td',{className:'numeric'},v.peakTps==null?'-':`${v.peakTps.toFixed(1)} tok/s`));
          });
          return[parentRow,...variantRows];
        })))):h('div',{className:'p-6 text-center pt-muted'},text('此时间范围内暂无请求','No requests in this time range'))));
    }
    const eventIndexes=new WeakMap();
    function EventTable({dashboard,errors=false,initialFilter=null}) {
      const data=env.state();
      const raw=useMemo(()=>errors?[...(dashboard?.errors||[]).filter(e=>e?.error&&String(e.error).trim()),...(data?.errors||[]).filter(e=>e?.message&&String(e.message).trim()).map(e=>({...e,error:e.message,status:'error',model:data.modelName,conversationId:data.conversationId,accountEmail:dashboard?.activeAccountEmail||env.capabilities?.()?.email||''}))].sort((a,b)=>(b.timestampMs||0)-(a.timestampMs||0)):dashboard?.requests||emptyRows,[errors,dashboard?.errors,dashboard?.requests,dashboard?.activeAccountEmail,errors?data?.errors:null,errors?data?.modelName:null,errors?data?.conversationId:null,errors?env.capabilities?.()?.email:null]);
      let index=eventIndexes.get(raw);
      if(!index){
        const modelSet=new Set();
        const routingCache=new Map();
        const classify=typeof D.classifyModelRouting==='function'?D.classifyModelRouting:null;
        const unknownRouting={kind:'unknown',badge:''};
        const rowsMeta=new Array(raw.length);
        for(let i=0;i<raw.length;i++){
          const r=raw[i];
          if(r?.model)modelSet.add(r.model);
          const email=String(r?.accountEmail||'').trim().toLowerCase();
          const source=eventSourceOf(r);
          const compaction=r?.kind==='compaction'||r?.role==='compaction';
          let routing=unknownRouting;
          if(!compaction&&classify&&r?.responseModel){
            const rk=`${r.model||''}\0${r.responseModel}\0${r.modelEnum||''}`;
            routing=routingCache.get(rk);
            if(!routing){routing=classify(r);routingCache.set(rk,routing);}
          }
          rowsMeta[i]={email,source,routing,compaction};
        }
        index={models:[...modelSet],rows:rowsMeta,searches:null,anomalies:!errors&&typeof D.annotateCacheAnomalies==='function'?D.annotateCacheAnomalies(raw):new Map()};
        eventIndexes.set(raw,index);
      }
      const {models,anomalies}=index;
      const routingSwitches=useMemo(()=>!errors&&typeof D.annotateModelRoutingSwitches==='function'?D.annotateModelRoutingSwitches(raw,{accountTimeline:dashboard?.accountSwitchTimestamps||[]}):new Map(),[errors,raw,dashboard?.accountSwitchTimestamps]);

      const resolveModelDrill=(targetModelId,targetExact)=>{
        if(targetExact&&targetExact!=='all')return{exact:targetExact,group:null};
        if(!targetModelId)return{exact:'all',group:null};
        const matched=[...new Set(raw.filter(r=>requestModelKey(r)===targetModelId).map(r=>r.model).filter(Boolean))];
        if(matched.length===1)return{exact:matched[0],group:null};
        return{exact:'all',group:targetModelId};
      };
      const initModel=useMemo(()=>resolveModelDrill(initialFilter?.modelId,initialFilter?.model),[raw,initialFilter?.modelId,initialFilter?.model]);
      const [query,setQuery]=R.useState(()=>initialFilter?.query||''),[model,setModel]=R.useState(()=>initModel.exact),[modelGroup,setModelGroup]=R.useState(()=>initModel.group),[variantFilter,setVariantFilter]=R.useState(()=>initialFilter?.variantResponseModel?{responseModel:initialFilter.variantResponseModel,modelEnum:initialFilter.variantModelEnum??null}:null),[projectFilter,setProjectFilter]=R.useState(()=>initialFilter?.projectId||null),[projectLabelHint,setProjectLabelHint]=R.useState(()=>initialFilter?.projectLabel||''),[scope,setScope]=R.useState('all'),[status,setStatus]=R.useState(()=>(!errors&&initialFilter?.status)?initialFilter.status:'all'),[limit,setLimit]=R.useState(50),[copied,setCopied]=R.useState(''),[copyError,setCopyError]=R.useState('');
      const searchRef=R.useRef?.(null);
      const activeEmail=String(dashboard?.activeAccountEmail||env.capabilities?.()?.email||'').trim().toLowerCase();
      const isRemoteSsh=Boolean(dashboard?.isRemoteSsh);
      const accountEmails=collectAccountEmails(dashboard,raw,activeEmail);
      const hasUnattributed=raw.some(r=>!String(r?.accountEmail||'').trim());
      const showAccountFilter=isRemoteSsh?(accountEmails.length>1||(accountEmails.length>=1&&hasUnattributed)):(accountEmails.length>1||(Boolean(env.options?.().multiAccount)&&accountEmails.length>=1&&hasUnattributed));
      const hasActiveRows=Boolean(activeEmail&&raw.some(r=>String(r?.accountEmail||'').trim().toLowerCase()===activeEmail));
      const hasInitAccount=typeof initialFilter?.account==='string'&&initialFilter.account.length>0;
      const [accountFilter,setAccountFilter]=R.useState(()=>hasInitAccount?initialFilter.account:(!isRemoteSsh&&showAccountFilter&&hasActiveRows&&activeEmail?activeEmail:'all'));
      const [userPickedAccount,setUserPickedAccount]=R.useState(()=>hasInitAccount);
      const devices=collectDevices(dashboard,raw);
      const showDeviceFilter=!isRemoteSsh&&devices.length>1;
      const [deviceFilter,setDeviceFilter]=R.useState(()=>initialFilter?.device||'all');
      const eventOptions=env.options();
      const sourceItems=useMemo(()=>usageSourceItems(errors?[...raw,...(dashboard?.requests||[])]:raw),
        [raw,dashboard?.requests,eventOptions.includeSafetyMonitor,eventOptions.includeT3Acp,eventOptions.includeOrcaAcp,eventOptions.includeExternalAcp,eventOptions.extraAcpDirs,eventOptions.language,errors]);
      const [sourceFilter,setSourceFilter]=R.useState(()=>initialFilter?.source||'all');
      const [appliedFilterSeq,setAppliedFilterSeq]=R.useState(()=>initialFilter?.seq??null);
      R.useEffect(()=>{
        if(initialFilter?.seq==null||initialFilter.seq===appliedFilterSeq)return;
        setAppliedFilterSeq(initialFilter.seq);
        const resolved=resolveModelDrill(initialFilter.modelId,initialFilter.model);
        setQuery(initialFilter.query||'');
        setModel(resolved.exact);
        setModelGroup(resolved.group);
        setVariantFilter(initialFilter.variantResponseModel?{responseModel:initialFilter.variantResponseModel,modelEnum:initialFilter.variantModelEnum??null}:null);
        setProjectFilter(initialFilter.projectId||null);
        setProjectLabelHint(initialFilter.projectLabel||'');
        if(typeof initialFilter.account==='string'&&initialFilter.account.length>0){
          setAccountFilter(initialFilter.account);
          setUserPickedAccount(true);
        }
        if(typeof initialFilter.device==='string'&&initialFilter.device.length>0)setDeviceFilter(initialFilter.device);
        if(typeof initialFilter.source==='string'&&initialFilter.source.length>0)setSourceFilter(initialFilter.source);
        if(!errors&&typeof initialFilter.status==='string'&&initialFilter.status.length>0)setStatus(initialFilter.status);
        setScope('all');
        setLimit(50);
      },[initialFilter?.seq]);
      R.useEffect(()=>{
        if(userPickedAccount)return;
        if(!isRemoteSsh&&showAccountFilter&&hasActiveRows&&activeEmail)setAccountFilter(activeEmail);
        else if(!showAccountFilter||!hasActiveRows||isRemoteSsh)setAccountFilter('all');
      },[showAccountFilter,hasActiveRows,activeEmail,userPickedAccount,isRemoteSsh]);
      if(!dashboard)return h(EventTableSkeleton,{errors});
      const validAccountFilter=accountFilter==='all'||(accountFilter==='__unattributed__'&&hasUnattributed)||accountEmails.includes(accountFilter);
      const effectiveAccountFilter=showAccountFilter&&validAccountFilter?accountFilter:'all';
      const effectiveDeviceFilter=showDeviceFilter&&devices.some(d=>d.deviceId===deviceFilter)?deviceFilter:'all';
      const effectiveSourceFilter=sourceItems.some(([key])=>key===sourceFilter)?sourceFilter:'all';
      const metaMap=showAccountFilter?accountMetaMap():null;
      const accountItems=[['all',text('全部账号','All accounts')],...accountEmails.map(email=>[email,formatAccountLabel(email,metaMap,false)]),...(hasUnattributed?[['__unattributed__',text('历史未归属','Unattributed history')]]:[])];
      const deviceItems=[['all',text('全部设备','All devices')],...devices.map(d=>[d.deviceId,d.isLocal?`${d.deviceName} (${text('本机','This device')})`:d.deviceName])];
      const isCompaction=r=>r?.kind==='compaction'||r?.role==='compaction';
      const normalizedQuery=query.toLowerCase();
      if(normalizedQuery&&!index.searches){
        index.searches=raw.map((r,i)=>{
          const {email,source,routing,compaction}=index.rows[i];
          return `${r.model} ${r.responseModel||''} ${r.responseModelFull||''} ${r.serviceTier||''} ${routing.kind==='variant'||routing.kind==='mismatch'?routing.kind:''} ${r.id} ${r.error||''} ${r.safetyReason||''} ${r.safetyTool||''} ${email} ${r.deviceName||''} ${source} ${compaction?'compact compaction 压缩 checkpoint':''}`.toLowerCase();
        });
      }
      const rows=raw.filter((r,i)=>{
        const {email:reqEmail,source:reqSource,routing}=index.rows[i];
        const accountOk=effectiveAccountFilter==='all'||(effectiveAccountFilter==='__unattributed__'?!reqEmail:reqEmail===effectiveAccountFilter);
        const deviceOk=effectiveDeviceFilter==='all'||r?.deviceId===effectiveDeviceFilter;
        const sourceOk=effectiveSourceFilter==='all'||reqSource===effectiveSourceFilter;
        const projectOk=!projectFilter||requestProjectId(r)===projectFilter;
        const modelOk=modelGroup?requestModelKey(r)===modelGroup:(model==='all'||r.model===model);
        const variantOk=!variantFilter||(String(r?.responseModel||'').trim()===variantFilter.responseModel&&(variantFilter.modelEnum==null||r?.modelEnum===variantFilter.modelEnum));
        const statusOk=errors||status==='all'||(status==='cache-drop'?anomalies.has(r.id):(status==='routing-diff'?(routing.kind==='variant'||routing.kind==='mismatch'||routingSwitches.has(r.id)):r.status===status));
        return accountOk&&deviceOk&&sourceOk&&projectOk&&modelOk&&variantOk&&(scope==='all'||r.conversationId===data?.conversationId)&&statusOk&&(!normalizedQuery||index.searches[i].includes(normalizedQuery));
      });
      const resetFilters=()=>{
        setQuery('');
        setModel('all');
        setModelGroup(null);
        setVariantFilter(null);
        setProjectFilter(null);
        setProjectLabelHint('');
        setScope('all');
        setStatus('all');
        setAccountFilter('all');
        setDeviceFilter('all');
        setSourceFilter('all');
        setUserPickedAccount(true);
        setLimit(50);
        searchRef?.current?.focus?.();
      };
      const activeProjectObj=projectFilter&&typeof D.summarizeProjects==='function'?D.summarizeProjects(raw).find(p=>p.id===projectFilter)||null:null;
      const activeProjectLabel=projectFilter?(projectFilter==='__unassigned__'?text('未归属项目','Unassigned'):(activeProjectObj?.displayName||activeProjectObj?.name||projectLabelHint||projectFilter)):'';
      const activeModelGroupLabel=modelGroup?(modelGroup==='__unknown__'?t('未知模型'):modelDisplay(modelGroup)):'';
      const eventChips=[];
      if(projectFilter){
        eventChips.push(h('span',{key:'project',className:'pt-filter-chip','data-testid':'agy-events-chip-project'},
          h('span',{'data-pt-tip':activeProjectObj?.path||activeProjectLabel},`${text('项目','Project')}: ${activeProjectLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-project-clear','aria-label':text('清除项目筛选','Clear project filter'),onClick:()=>{setProjectFilter(null);setProjectLabelHint('');}},'×')));
      }
      if(modelGroup){
        eventChips.push(h('span',{key:'model',className:'pt-filter-chip','data-testid':'agy-events-chip-model'},
          h('span',{'data-pt-tip':activeModelGroupLabel},`${text('模型','Model')}: ${activeModelGroupLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-model-clear','aria-label':text('清除模型筛选','Clear model filter'),onClick:()=>setModelGroup(null)},'×')));
      }
      if(variantFilter){
        const variantChipLabel=variantFilter.modelEnum!=null?`${variantFilter.responseModel} (#${variantFilter.modelEnum})`:variantFilter.responseModel;
        eventChips.push(h('span',{key:'variant',className:'pt-filter-chip','data-testid':'agy-events-chip-variant'},
          h('span',{'data-pt-tip':variantChipLabel},`${text('实际返回','Actual response')}: ${variantChipLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-variant-clear','aria-label':text('清除变体筛选','Clear variant filter'),onClick:()=>setVariantFilter(null)},'×')));
      }
      const columns=errors?['时间',text('模型','Model'),'错误','']:['时间',text('模型','Model'),'结果','速度 / 延迟','输入','缓存读取',text('缓存命中率','Cache hit rate'),'输出','费用'];
      const costTip=!errors?pricingBasisTooltip(activePricingMode(dashboard),activePlanContext()):undefined;
      const copy=async r=>{try{await navigator.clipboard.writeText(r.error);setCopied(r.id);setCopyError('');}catch{setCopyError(text('复制失败，请重试','Copy failed. Try again.'));}};
      const speedTip=r=>{
        const parts=[];
        const compact=isCompaction(r);
        if(compact){
          if(r.tps!=null&&r.tps>0)parts.push(text(`压缩总吞吐（含预填充）：${r.tps} tok/s`,`Compaction throughput (incl. prefill): ${r.tps} tok/s`));
          if(r.durationMs!=null)parts.push(text(`压缩总耗时：${(r.durationMs/1000).toFixed(1)}s`,`Compaction duration: ${(r.durationMs/1000).toFixed(1)}s`));
          return parts.length?parts.join('\n'):undefined;
        }
        if(r.tps!=null)parts.push(r.tpsMode==='whole'?text(`端到端吞吐（短尾缓冲）：${r.tps} tok/s`,`Whole-request throughput (buffered): ${r.tps} tok/s`):text(`流式生成速度：${r.tps} tok/s`,`Streaming decode speed: ${r.tps} tok/s`));
        if(r.wholeTps!=null&&r.tpsMode==='stream')parts.push(text(`含首字端到端吞吐：${r.wholeTps} tok/s`,`End-to-end (incl. TTFT): ${r.wholeTps} tok/s`));
        if(r.ttftMs!=null)parts.push(text(`首字延迟 (TTFT)：${(r.ttftMs/1000).toFixed(1)}s`,`TTFT: ${(r.ttftMs/1000).toFixed(1)}s`));
        if(r.streamingMs!=null)parts.push(text(`流式输出耗时：${(r.streamingMs/1000).toFixed(1)}s`,`Streaming duration: ${(r.streamingMs/1000).toFixed(1)}s`));
        return parts.length?parts.join('\n'):undefined;
      };
      const anomalyTip=a=>{
        if(!a)return undefined;
        const sec=Math.round(a.gapMs/1000);
        if(a.kind==='missed')return text(`短间隔连续未命中：距上次同模型请求（输入 ${n(a.prevTotalIn)}）仅 ${sec} 秒，缓存读取仍为 0`,`Repeated cache miss ${sec}s after previous same-model request (${n(a.prevTotalIn)} input): 0 cache read`);
        return text(`短间隔${a.kind==='cleared'?'缓存清空':'缓存骤降'}：距上次同模型请求 ${sec} 秒，缓存命中率由 ${a.prevHit.toFixed(1)}% (${n(a.prevCache)}) 降至 ${a.curHit.toFixed(1)}% (${n(a.curCache)})`,`Cache ${a.kind==='cleared'?'wiped':'dropped'} ${sec}s after previous same-model request: ${a.prevHit.toFixed(1)}% (${n(a.prevCache)}) -> ${a.curHit.toFixed(1)}% (${n(a.curCache)})`);
      };
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-toolbar pt-filter-bar','data-testid':errors?'agy-errors-filter-bar':'agy-requests-filter-bar'},
          h('div',{className:'pt-search'},icon('search',15,{'aria-hidden':true}),h('input',{ref:searchRef,type:'search',value:query,style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},'aria-label':t('搜索事件'),placeholder:t('搜索事件'),onChange:e=>setQuery(e.target.value)})),
          showAccountFilter&&h(Select,{value:effectiveAccountFilter,onChange:next=>{setUserPickedAccount(true);setAccountFilter(next);},label:text('账号','Account'),testId:'agy-account-filter',items:accountItems,preserveValueText:true}),
          showDeviceFilter&&h(Select,{value:effectiveDeviceFilter,onChange:setDeviceFilter,label:text('设备','Device'),testId:'agy-device-filter',items:deviceItems,preserveValueText:true}),
          sourceItems.length>0&&h(Select,{value:effectiveSourceFilter,onChange:setSourceFilter,label:text('来源','Source'),testId:'agy-source-filter',items:sourceItems,preserveValueText:true}),
          h(Select,{value:model,onChange:next=>{setModel(next);setModelGroup(null);},label:text('模型','Model'),testId:'agy-model-filter',items:[['all','全部模型'],...models.map(m=>[m,m])]}),
          h(Select,{value:scope,onChange:setScope,label:text('会话','Conversation'),testId:'agy-scope-filter',items:[['all','全部会话'],['current','当前会话']]}),
          !errors&&h(Select,{value:status,onChange:setStatus,label:'结果',testId:'agy-result-filter',items:[['all','全部结果'],['success','成功'],['error','错误'],['recorded','已记录'],['cache-drop',text('缓存异常','Cache anomaly')],['routing-diff',text('路由变体/差异','Routing variant/diff')]]}),
          eventChips.length>0&&h('div',{className:'pt-active-filters','data-testid':'agy-events-active-filters'},...eventChips)),
        copyError&&h('div',{role:'alert'},copyError),
        h('div',{className:'pt-card pt-table-wrap',role:rows.length?'region':undefined,tabIndex:rows.length?0:undefined,'aria-label':rows.length?t(errors?'错误事件':'请求事件'):undefined},
          h('table',{key:errors?'errors':'requests',className:`pt-table ${errors?'pt-errors':'pt-requests'}`,'data-testid':errors?'agy-errors-table':'agy-requests-table'},
            h('colgroup',null,...(errors?[164,190,null,48]:[164,null,112,124,84,92,112,84,82]).map((width,index)=>h('col',{key:index,style:width?{width}:undefined}))),
            h('thead',null,h('tr',null,...columns.map((label,index)=>h('th',{key:index,className:!errors&&index>=3?(label==='费用'?'numeric pt-cost-th':'numeric'):'','data-pt-tip':!errors&&label==='费用'?costTip:undefined},t(label))))),
            h('tbody',null,...rows.slice(0,limit).map((r,index)=>{
              const anomaly=!errors?anomalies.get(r.id):null;
              const compact=isCompaction(r);
              const reqSource=eventSourceOf(r);
              const showSourceBadge=sourceItems.length>0;
              const safetyDetails=r.safetyStage?[
                r.safetyStage==='stage2'?text('第二阶段','Stage 2'):text('第三阶段','Stage 3'),
                r.safetyReason&&`${text('触发原因','Trigger reason')} ${r.safetyReason}${r.safetyTool?` (${r.safetyTool})`:''}`,
                r.trajectoryLength!=null&&`${text('轨迹字符数','Trajectory characters')} ${n(r.trajectoryLength)}`,
                r.parentFailed&&text('第二阶段失败后启动','Started after Stage 2 failed')
              ].filter(Boolean).join(' / '):'';
              const hitTone=cacheTone(r.cacheHitPercent,Boolean(anomaly));
              const reqEmail=String(r?.accountEmail||'').trim().toLowerCase();
              const routing=!compact&&typeof D.classifyModelRouting==='function'?D.classifyModelRouting(r):{kind:'unknown',badge:''};
              const routingSwitch=!errors?routingSwitches.get(r.id):null;
              const switchTip=routingSwitch?`${routingSwitch.from} → ${routingSwitch.to} (${routingSwitch.nearAccountSwitch?text('与切号同步','Synced with account switch'):text('同账号内切换','Switched within same account')})`:'';
              const modelTip=[
                r.model||'',
                r.responseModel?`${text('实际返回','Actual response')}: ${r.responseModel}`:'',
                r.responseModelFull&&r.responseModelFull!==r.responseModel?`${text('完整模型','Full model')}: ${r.responseModelFull}`:'',
                r.serviceTier?`${text('服务档位','Service tier')}: ${r.serviceTier}`:'',
                routing.kind==='mismatch'?text('异族返回','Cross-family model'):routing.kind==='variant'?text('同族路由变体（多为灰度或分档）','Same-family routing variant (often rollout or tiering)'):'',
                switchTip
              ].filter(Boolean).join('\n')||undefined;
              const showRoutingSubline=Boolean(!compact&&r.responseModel&&(routing.kind==='variant'||routing.kind==='mismatch'||routingSwitch));
              const sourceBadgeEl=showSourceBadge&&h('span',{className:'pt-source-tag','data-source':reqSource,'data-testid':'agy-request-source-badge',translate:reqSource==='safety'?undefined:'no','data-pt-tip':reqSource==='safety'?safetyDetails:reqSource==='cli'?text('Antigravity CLI 终端','Antigravity CLI'):reqSource==='t3'?'T3 Code Antigravity ACP':reqSource==='orca'?'Orca Antigravity ACP':reqSource==='acp'?`${r.acpLabel||'ACP'} Antigravity ACP`:text('Antigravity 桌面端','Antigravity Desktop App')},reqSource==='safety'?text('权限审核','Safety'):reqSource==='cli'?'CLI':reqSource==='t3'?'T3 Code':reqSource==='orca'?'Orca':reqSource==='acp'?(r.acpLabel||'ACP'):'App');
              const mismatchBadgeEl=routing.kind==='mismatch'&&h('span',{className:'pt-routing-tag','data-routing':'mismatch','data-testid':'agy-request-routing-badge','data-pt-tip':modelTip},text('异族返回','Cross-family model'));
              const switchBadgeEl=routingSwitch&&h('span',{className:'pt-routing-tag','data-routing':'switched','data-testid':'agy-request-routing-switch-badge','data-pt-tip':switchTip},'⇄');
              const inlineSubMeta=showRoutingSubline&&!errors;
              return h('tr',{key:`${errors?'err':'req'}:${r.id}:${index}`,className:anomaly?'pt-cache-drop-row':undefined,'data-cache-anomaly':anomaly?anomaly.kind:undefined},
                h('td',{className:'pt-muted pt-date'},h(errors?'div':R.Fragment,errors?{className:'pt-error-cell-content'}:null,time(r.timestampMs),((showAccountFilter&&effectiveAccountFilter==='all')||(isRemoteSsh&&Boolean(reqEmail)))&&h('div',{className:'pt-label','data-testid':'agy-request-account',style:{fontSize:11,opacity:.85},'data-pt-tip':reqEmail?(isAccountPrivacy()?undefined:reqEmail):text('升级前或未记录账号时间线的历史请求','Historical request recorded before account timeline tracking')},formatAccountLabel(reqEmail,metaMap,true)),showDeviceFilter&&effectiveDeviceFilter==='all'&&r.deviceName&&h('div',{className:'pt-label','data-testid':'agy-request-device',style:{fontSize:11,opacity:.75}},r.deviceName))),
                h('td',{'data-pt-tip':modelTip},h(errors?'div':R.Fragment,errors?{className:'pt-error-cell-content'}:null,
                  h('div',{className:'pt-model-cell'},
                    h('span',{className:'pt-error-text'},r.model||t('未知模型')),
                    !inlineSubMeta&&mismatchBadgeEl,
                    !inlineSubMeta&&switchBadgeEl,
                    !inlineSubMeta&&sourceBadgeEl,
                    compact&&h('span',{className:'pt-compaction-tag','data-testid':'agy-request-compaction-badge','data-pt-tip':text('上下文压缩','Context compaction')},text('压缩','Compact'))),
                  showRoutingSubline&&h('div',{className:'pt-routing-meta'},
                    inlineSubMeta&&sourceBadgeEl,
                    inlineSubMeta&&mismatchBadgeEl,
                    inlineSubMeta&&switchBadgeEl,
                    h('span',{className:'pt-routing-subline','data-routing':routing.kind,'data-testid':'agy-request-routing-subline','data-pt-tip':modelTip},r.responseModel)),
                  safetyDetails&&h('div',{className:'pt-muted pt-label','data-testid':'agy-safety-event-details','data-pt-tip':safetyDetails},safetyDetails))),
                errors?h(R.Fragment,null,h('td',null,
                  /stream\s+idle\s+timeout|stream\s+reading\s+error\b.*(?:unexpected\s+eof|context\s+deadline\s+exceeded|idle\s+timeout)/i.test(String(r.error||''))
                    ?h('span',{className:'pt-model-cell'},
                        h('span',{className:'pt-cache-drop-tag','data-testid':'agy-error-stream-stall-badge','data-pt-tip':text('上游流式连接意外中断或触发内核 10 分钟空闲超时','Upstream stream connection dropped or hit the 10m idle timeout')},text('断流超时','Stream stall')),
                        h('span',{className:'pt-error-text',title:r.error||undefined,'data-pt-tip':r.error||undefined,'data-pt-tip-mono':'true'},r.error))
                    :h('span',{className:'pt-error-text',title:r.error||undefined,'data-pt-tip':r.error||undefined,'data-pt-tip-mono':'true'},r.error)),
                  h('td',{className:'pt-error-copy'},h(Uy,{variant:'ghost',size:'icon',tooltip:t(copied===r.id?'已复制':'复制'),'aria-label':text('复制错误','Copy error'),'data-testid':'agy-copy-error',onClick:()=>{void copy(r);}},icon(copied===r.id?'check':'content_copy',15)))):
                h(R.Fragment,null,
                  h('td',null,h(Status,{value:r.status})),
                  h('td',{className:'numeric','data-pt-tip':speedTip(r)},r.tps==null?'-':`${r.tps} tok/s`,h('div',{className:'pt-muted'},r.ttftMs!=null?`${(r.ttftMs/1000).toFixed(1)}s`:(compact&&r.durationMs!=null?`${(r.durationMs/1000).toFixed(1)}s`:'-'))),
                  h('td',{className:'numeric'},r.estimated&&r.trajectoryLength==null?'–':n(r.inputTokens),r.estimated&&r.trajectoryLength!=null&&estimatedTokens()),
                  h('td',{className:'numeric'},n(r.cacheReadTokens)),
                  h('td',{className:'numeric','data-testid':'agy-request-cache-hit','data-pt-tip':anomalyTip(anomaly)},
                    h('span',{className:'pt-cache-hit','data-tone':hitTone},r.cacheHitPercent==null?'-':`${r.cacheHitPercent.toFixed(1)}%`),
                    anomaly&&h('div',null,h('span',{className:'pt-cache-drop-tag','data-testid':'agy-cache-drop-badge'},text(anomaly.kind==='cleared'?'缓存异常':anomaly.kind==='missed'?'未命中':'骤降',anomaly.kind==='cleared'?'Anomaly':anomaly.kind==='missed'?'Missed':'Drop')))),
                  h('td',{className:'numeric'},n(r.outputTokens)),
                  h('td',{className:'numeric'},h('span',{className:'pt-cost-val','data-high':r.costUsd!=null&&r.costUsd>=1?'true':undefined},money(r.costUsd)))));
            }))),
          !rows.length&&h('div',{className:'pt-empty-state','data-testid':'agy-events-empty'},
            h('span',{className:'pt-empty-icon','aria-hidden':true},icon(raw.length?'search':'receipt_long',18)),
            h('strong',{role:'status'},raw.length?text('无匹配结果','No matching results'):t(errors?'暂无错误记录':'暂无请求记录')),
            raw.length>0&&h(Uy,{variant:'secondary',size:'sm',type:'button',onClick:resetFilters,'data-testid':'agy-events-clear-filter'},text('清除筛选','Clear filter')))),
        h('div',{className:'pt-row pt-muted'},`${Math.min(limit,rows.length)} / ${rows.length}`,rows.length>limit&&button('显示更多',()=>setLimit(limit+100))));
    }
    function PlanBadge({tier}){const cap=env.capabilities()||{},plan=tier?D.subscriptionIdentity(tier):(cap.subscription||D.subscriptionIdentity(cap.tier||{id:cap.planId,name:cap.plan}));return h('span',{className:'pt-plan-badge','data-plan':plan.style,'data-testid':'agy-subscription-badge','data-pt-tip':plan.family==='ultra'&&!plan.multiplier?text('客户端未提供 Ultra 倍率','The client does not report the Ultra multiplier'):undefined},h('span',{className:'pt-plan-symbol'},icon(plan.family==='ultra'?'auto_awesome':'verified',20)),plan.label);}
    function planInfoOf(tier){if(D?.subscriptionIdentity)return D.subscriptionIdentity(tier||{});const name=tier?.name||'';const id=tier?.id||'';const v=`${name} ${id}`;const family=/ultra/i.test(v)?'ultra':/\bpro\b/i.test(v)?'pro':/plus/i.test(v)?'plus':/team/i.test(v)?'team':/free/i.test(v)?'free':'unknown';return{family,multiplier:null,style:family,label:name||'-',id};}
    function shortPlanLabel(plan){if(plan.family==='ultra')return plan.multiplier?`Ultra ${plan.multiplier}x`:'Ultra';if(plan.family==='pro')return 'Pro';if(plan.family==='plus')return 'Plus';if(plan.family==='team')return 'Team';if(plan.family==='free')return 'Free';return plan.label||'-';}
    function PlanMiniBadge({tier}){const plan=planInfoOf(tier);return h('span',{className:'pt-acct-plan-mini','data-plan':plan.style},shortPlanLabel(plan));}
    function ListViewIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':true},h('line',{x1:8,y1:6,x2:21,y2:6}),h('line',{x1:8,y1:12,x2:21,y2:12}),h('line',{x1:8,y1:18,x2:21,y2:18}),h('circle',{cx:4,cy:6,r:1,fill:'currentColor'}),h('circle',{cx:4,cy:12,r:1,fill:'currentColor'}),h('circle',{cx:4,cy:18,r:1,fill:'currentColor'}));}
    function CardViewIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('rect',{x:3,y:3,width:7,height:7,rx:1.5}),h('rect',{x:14,y:3,width:7,height:7,rx:1.5}),h('rect',{x:3,y:14,width:7,height:7,rx:1.5}),h('rect',{x:14,y:14,width:7,height:7,rx:1.5}));}
    function TagIcon(){return h('svg',{width:11,height:11,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z'}),h('circle',{cx:7,cy:7,r:1.5,fill:'currentColor'}));}
    function AccountsManageIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'}),h('circle',{cx:9,cy:7,r:3.5}),h('path',{d:'M22 21v-2a4 4 0 0 0-3-3.87'}),h('path',{d:'M16 3.5a3.5 3.5 0 0 1 0 7'}));}
    function GripIcon(){return h('svg',{width:13,height:13,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':true},h('circle',{cx:9,cy:6,r:1.5}),h('circle',{cx:15,cy:6,r:1.5}),h('circle',{cx:9,cy:12,r:1.5}),h('circle',{cx:15,cy:12,r:1.5}),h('circle',{cx:9,cy:18,r:1.5}),h('circle',{cx:15,cy:18,r:1.5}));}
    function ProviderCubeIcon(){return h('svg',{width:17,height:17,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z'}),h('polyline',{points:'3.27 6.96 12 12.01 20.73 6.96'}),h('line',{x1:12,y1:22.08,x2:12,y2:12}));}
    function EyeIcon({off=false,size=15}){return off?h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94'}),h('path',{d:'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19'}),h('path',{d:'M14.12 14.12a3 3 0 1 1-4.24-4.24'}),h('line',{x1:1,y1:1,x2:23,y2:23})):h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z'}),h('circle',{cx:12,cy:12,r:3}));}
    function AliasTag({alias}){if(!alias)return null;const masked=isAccountPrivacy();return h('span',{className:'pt-acct-alias-tag','data-pt-tip':masked?undefined:alias,'data-testid':'agy-account-alias-tag'},h(TagIcon),h('span',null,masked?'***':alias));}
    function NoteIcon({size=11}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'}),h('polyline',{points:'14 2 14 8 20 8'}),h('line',{x1:8,y1:13,x2:16,y2:13}),h('line',{x1:8,y1:17,x2:13,y2:17}));}
    function NoteAddIcon({size=12}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M12 20h9'}),h('path',{d:'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z'}));}
    const BurnChartIcon=({size=13})=>h('svg',{width:size,height:size,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M2.25 11.5L5.75 8L8.75 10.25L13.75 4.75'}),h('path',{d:'M10.75 4.75H13.75V7.75'}));
    function buildSparklineFallback(rawPoints,{width=256,height=76,padX=6,padLeft,padRight,padY=6,smooth='auto'}={}){
      const H=helpers();
      if(typeof H?.buildBurnCurveSparkline==='function')return H.buildBurnCurveSparkline(rawPoints,{width,height,padX,padLeft,padRight,padY,smooth});
      const pl=Number.isFinite(padLeft)&&padLeft>=0?Math.min(padLeft,width/2):padX;
      const pr=Number.isFinite(padRight)&&padRight>=0?Math.min(padRight,width/2):padX;
      const plotW=Math.max(1,width-pl-pr),plotH=Math.max(1,height-padY*2);
      const yFor=f=>Number((padY+(1-f)*plotH).toFixed(2));
      const refLines=[{pct:100,y:yFor(1)},{pct:50,y:yFor(0.5)},{pct:0,y:yFor(0)}];
      const valid=(Array.isArray(rawPoints)?rawPoints:[]).map(p=>({atMs:Number(p?.atMs),fraction:typeof p?.fraction==='number'?Math.max(0,Math.min(1,p.fraction)):NaN})).filter(p=>Number.isFinite(p.atMs)&&p.atMs>0&&Number.isFinite(p.fraction)).sort((a,b)=>a.atMs-b.atMs);
      let sliceStart=0;
      for(let i=1;i<valid.length;i++){if(valid[i].fraction-valid[i-1].fraction>=0.15)sliceStart=i;}
      const series=sliceStart>0?valid.slice(sliceStart):valid;
      if(series.length<2)return {width,height,sampleCount:series.length,hasCurve:false,points:[],polylinePoints:'',linePath:'',areaPath:'',refLines,latestPoint:series[0]?{x:width-pr,y:yFor(series[0].fraction),...series[0]}:null,firstAtMs:series[0]?.atMs??null,lastAtMs:series.at(-1)?.atMs??null,startFraction:series[0]?.fraction??null,endFraction:series.at(-1)?.fraction??null,deltaPercent:0,consumedPercent:0,spanMs:0,tone:'ok'};
      const firstAtMs=series[0].atMs,lastAtMs=series.at(-1).atMs,spanMs=Math.max(0,lastAtMs-firstAtMs);
      const pts=series.map((p,i)=>({...p,x:Number((pl+(spanMs>0?(p.atMs-firstAtMs)/spanMs:i/(series.length-1))*plotW).toFixed(2)),y:yFor(p.fraction)}));
      const useSmooth=smooth===true||(smooth==='auto'&&pts.length<=36);
      let linePath=`M ${pts[0].x} ${pts[0].y}`;
      if(useSmooth){for(let i=1;i<pts.length;i++){const mx=Number(((pts[i-1].x+pts[i].x)/2).toFixed(2));linePath+=` C ${mx} ${pts[i-1].y}, ${mx} ${pts[i].y}, ${pts[i].x} ${pts[i].y}`;}}
      else{for(let i=1;i<pts.length;i++){linePath+=` L ${pts[i].x} ${pts[i].y}`;}}
      const latestPoint=pts.at(-1),baseY=yFor(0),areaPath=`${linePath} L ${latestPoint.x} ${baseY} L ${pts[0].x} ${baseY} Z`;
      const endF=latestPoint.fraction,startF=pts[0].fraction;
      return {width,height,sampleCount:pts.length,hasCurve:true,points:pts,polylinePoints:pts.map(p=>`${p.x},${p.y}`).join(' '),linePath,areaPath,refLines,latestPoint,firstAtMs,lastAtMs,startFraction:startF,endFraction:endF,deltaPercent:Number(((endF-startF)*100).toFixed(1)),consumedPercent:Number(Math.max(0,(startF-endF)*100).toFixed(1)),spanMs,tone:endF<0.1?'critical':endF<0.25?'warning':'ok'};
    }
    function QuotaBurnCard({info}){
      const [hoverIdx,setHoverIdx]=R.useState(null);
      const gradUid=typeof R.useId==='function'?R.useId().replace(/[^a-zA-Z0-9_-]/g,''):'';
      const cardKey=info?.key||'';
      R.useEffect(()=>{setHoverIdx(null);},[cardKey]);
      if(!info)return null;
      const H=helpers(),opts=env.options?.()||{},lang=opts.language||'zh-CN',now=Date.now();
      const chartW=256,chartH=76,padLeft=30,padRight=6,padY=6;
      const chart=buildSparklineFallback(info.points,{width:chartW,height:chartH,padLeft,padRight,padY,smooth:'auto'});
      const tone=info.likelyReset?'muted':(info.tone||chart.tone||'ok');
      const strokeColor=tone==='critical'?'var(--error)':tone==='warning'?'var(--warning)':tone==='muted'?'var(--muted-foreground)':'var(--primary)';
      const fmtAxis=ms=>{
        if(!Number.isFinite(ms))return '';
        try{
          return info.window==='weekly'
            ?new Date(ms).toLocaleString(lang,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
            :new Date(ms).toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit',hour12:false});
        }catch{return '';}
      };
      const fmtDay=ms=>{
        if(!Number.isFinite(ms))return '';
        try{
          return new Date(ms).toLocaleDateString(lang,{month:'2-digit',day:'2-digit'});
        }catch{return '';}
      };
      const fmtReset=ms=>{
        if(!Number.isFinite(ms))return '';
        if(ms<=now)return text('预计已重置','Likely reset');
        const cd=H?.formatResetCountdown?H.formatResetCountdown(ms,now,lang):'';
        return cd||fmtAxis(ms);
      };
      const activeIdx=chart.hasCurve&&hoverIdx!=null&&hoverIdx>=0&&hoverIdx<chart.points.length?hoverIdx:null;
      const activePt=activeIdx!=null?chart.points[activeIdx]:null;
      const prevPt=activeIdx!=null&&activeIdx>0?chart.points[activeIdx-1]:null;
      const activeDelta=activePt&&prevPt?Number(((activePt.fraction-prevPt.fraction)*100).toFixed(1)):0;
      const hoverDeltaText=activePt
        ?(activeIdx===0
          ?text('周期起点','Cycle start')
          :Math.abs(activeDelta)<0.05
            ?text('较上次持平','No change vs prev')
            :`${text('较上次 ','vs prev ')}${activeDelta>0?'+':''}${activeDelta.toFixed(1)}%`)
        :'';
      const observedLabel=Number.isFinite(info.observedAtMs)
        ?(H?.formatRelativeTime?`${text('观测于 ','Observed ')}${H.formatRelativeTime(info.observedAtMs,now,lang)}`:fmtAxis(info.observedAtMs))
        :'';
      const resetLabel=info.likelyReset?text('预计已重置','Likely reset'):fmtReset(info.resetTimeMs);
      const pctText=info.observedFraction==null?'-':`${(info.observedFraction*100).toFixed(1)}%`;
      const headPctText=activePt?`${(activePt.fraction*100).toFixed(1)}%`:pctText;
      const spanLabel=chart.hasCurve&&chart.spanMs>0?(H?.formatBurnSpan?H.formatBurnSpan(chart.spanMs,lang):`${Math.max(1,Math.round(chart.spanMs/60000))}m`):'';
      const deltaSummary=chart.hasCurve
        ?(chart.consumedPercent>=0.1
          ?`${text('净消耗 ','Net burn ')}${chart.consumedPercent.toFixed(1)}%`
          :chart.deltaPercent>=0.1
            ?`${text('回升 ','Recovered ')}+${chart.deltaPercent.toFixed(1)}%`
            :text('区间内无变化','No change'))
        :'';
      const cleanGradId=`pt-burn-g-${gradUid?`${gradUid}-`:''}${String(info.key||'curve').replace(/[^a-zA-Z0-9_-]/g,'')}`;
      const plotW=chart.width-padLeft-padRight;
      const baseY=chart.refLines[2]?.y??(chart.height-padY);
      const xForMs=ms=>chart.spanMs>0?padLeft+((ms-chart.firstAtMs)/chart.spanMs)*plotW:padLeft;
      const axisTicks=[];
      if(chart.hasCurve&&chart.spanMs>0){
        if(info.window==='weekly'&&chart.spanMs>=36*3600_000){
          const d=new Date(chart.firstAtMs);
          d.setHours(24,0,0,0);
          const days=[];
          while(d.getTime()<chart.lastAtMs){
            days.push(d.getTime());
            d.setDate(d.getDate()+1);
          }
          const step=days.length>4?2:1;
          for(let i=0;i<days.length;i+=step){
            const x=xForMs(days[i]);
            if(x>=padLeft+14&&x<=chart.width-padRight-14){
              axisTicks.push({key:`d-${days[i]}`,leftPct:(x/chart.width)*100,label:fmtDay(days[i])});
            }
          }
        }
        if(axisTicks.length===0&&chart.spanMs>=2*3600_000){
          const midMs=chart.firstAtMs+chart.spanMs/2;
          const x=xForMs(midMs);
          axisTicks.push({key:'mid',leftPct:(x/chart.width)*100,label:fmtAxis(midMs)});
        }
      }
      const onChartMove=e=>{
        if(!chart.hasCurve||!chart.points.length)return;
        const rect=e?.currentTarget?.getBoundingClientRect?.();
        const clientX=Number(e?.clientX);
        if(!rect||!rect.width||!Number.isFinite(clientX))return;
        const vx=((clientX-rect.left)/rect.width)*chart.width;
        let best=0,bestDist=Infinity;
        for(let i=0;i<chart.points.length;i++){
          const dist=Math.abs(chart.points[i].x-vx);
          if(dist<bestDist){bestDist=dist;best=i;}
        }
        setHoverIdx(prev=>prev===best?prev:best);
      };
      const highlightPt=activePt||chart.latestPoint;
      return h('div',{className:'pt-burn-card','data-agy-powertools-root':'burn-popover'},
        h('div',{className:'pt-burn-pop-head'},
          h('div',{className:'pt-burn-pop-title'},
            h('span',null,info.groupLabel||'-'),
            h('span',{className:'pt-acct-win-tag'},info.window==='weekly'?text('周','7d'):'5H')),
          info.likelyReset&&!activePt
            ?h('span',{className:'pt-quota-reset-badge','data-testid':'agy-burn-likely-reset'},text('预计已重置','Likely reset'))
            :h('span',{className:'pt-burn-pop-pct','data-testid':'agy-burn-head-pct',style:{color:activePt?'var(--primary)':strokeColor}},headPctText)),
        (activePt||observedLabel||resetLabel)&&h('div',{className:'pt-burn-pop-meta','data-hovering':activePt?'true':undefined},
          activePt
            ?h(R.Fragment,null,
                h('span',{'data-testid':'agy-burn-observed-at'},fmtAxis(activePt.atMs)),
                h('span',{'data-testid':'agy-burn-reset-at'},hoverDeltaText))
            :h(R.Fragment,null,
                observedLabel&&h('span',{'data-testid':'agy-burn-observed-at'},observedLabel),
                resetLabel&&!info.likelyReset&&h('span',{'data-testid':'agy-burn-reset-at'},resetLabel),
                info.likelyReset&&info.observedFraction!=null&&h('span',null,`${text('上次观测 ','Last observed ')}${pctText}`))),
        h('div',{className:'pt-burn-chart-box'},
          chart.hasCurve
            ?h(R.Fragment,null,
                h('svg',{className:'pt-burn-svg',width:chart.width,height:chart.height,viewBox:`0 0 ${chart.width} ${chart.height}`,role:'img','aria-label':text('额度消耗曲线','Quota burn curve'),'data-testid':'agy-quota-burn-svg',onPointerMove:onChartMove,onPointerLeave:()=>setHoverIdx(null)},
                  h('defs',null,
                    h('linearGradient',{id:cleanGradId,x1:'0',y1:'0',x2:'0',y2:'1'},
                      h('stop',{offset:'0%',stopColor:strokeColor,stopOpacity:'0.26'}),
                      h('stop',{offset:'100%',stopColor:strokeColor,stopOpacity:'0.02'}))),
                  ...chart.refLines.map(rl=>h(R.Fragment,{key:rl.pct},
                    h('text',{x:padLeft-4,y:rl.y+3,textAnchor:'end',fontSize:'8.5',fill:'var(--muted-foreground)','aria-hidden':true},`${rl.pct}%`),
                    h('line',{x1:padLeft,y1:rl.y,x2:chart.width-padRight,y2:rl.y,stroke:'var(--border)',strokeOpacity:'0.68',strokeWidth:'1',strokeDasharray:rl.pct===50?'2 3':undefined}))),
                  h('path',{d:chart.areaPath,fill:`url(#${cleanGradId})`,'data-testid':'agy-quota-burn-area'}),
                  h('path',{d:chart.linePath,fill:'none',stroke:strokeColor,strokeWidth:'1.8',strokeLinecap:'round',strokeLinejoin:'round','data-testid':'agy-quota-burn-line'}),
                  activePt&&h('line',{x1:activePt.x,y1:padY,x2:activePt.x,y2:baseY,stroke:strokeColor,strokeOpacity:'0.55',strokeWidth:'1',strokeDasharray:'2 2','data-testid':'agy-quota-burn-crosshair'}),
                  highlightPt&&h('circle',{cx:highlightPt.x,cy:highlightPt.y,r:activePt?'5.4':'4.8',fill:strokeColor,fillOpacity:'0.22'}),
                  highlightPt&&h('circle',{cx:highlightPt.x,cy:highlightPt.y,r:activePt?'2.7':'2.5',fill:strokeColor,stroke:'var(--popover,var(--card))',strokeWidth:'1.2','data-testid':'agy-quota-burn-dot'})),
                axisTicks.length>0&&info.window==='weekly'&&chart.spanMs>=36*3600_000
                  ?h('div',{className:'pt-burn-axis','data-testid':'agy-quota-burn-axis'},
                      ...axisTicks.map(tk=>h('span',{key:tk.key,className:'pt-burn-tick',style:{left:`${tk.leftPct}%`,transform:'translateX(-50%)'}},tk.label)))
                  :h('div',{className:'pt-burn-axis pt-burn-axis-spread','data-testid':'agy-quota-burn-axis'},
                      h('span',null,fmtAxis(chart.firstAtMs)),
                      axisTicks.length>0&&h('span',null,axisTicks[0].label),
                      h('span',null,fmtAxis(chart.lastAtMs))))
            :h('div',{className:'pt-burn-empty','data-testid':'agy-quota-burn-empty'},text('采样积累中，至少需要 2 次观测以绘制消耗曲线','Collecting samples; at least 2 observations needed for burn curve'))),
        chart.hasCurve&&h('div',{className:'pt-burn-foot','data-testid':'agy-quota-burn-footer'},
          h('span',{className:'pt-burn-delta'},deltaSummary),
          h('span',null,spanLabel?`${chart.sampleCount} ${text('次采样','samples')} | ${spanLabel}`:`${chart.sampleCount} ${text('次采样','samples')}`)));
    }
    function AccountAvatar({account,size='sm'}){
      const H=helpers(),plan=planInfoOf(account?.tier);
      if(account?.avatarUrl){
        return h('span',{className:'pt-acct-avatar','data-size':size,'data-photo':'true','aria-hidden':true},h('img',{src:account.avatarUrl,alt:'',className:'pt-acct-avatar-img'}));
      }
      const initial=H?H.accountInitials(account):String(account?.name||account?.email||account?.alias||'A').trim().slice(0,1).toUpperCase()||'A';
      return h('span',{className:'pt-acct-avatar','data-plan':plan.style,'data-size':size,'aria-hidden':true},initial);
    }
    function bucketToneColor(tone){return tone==='critical'?'var(--error)':tone==='warning'?'var(--warning)':'var(--primary)';}
    function displayAccountName(account,masked=isAccountPrivacy()){
      const rawName=String(account?.name||'').trim();
      const rawEmail=String(account?.email||'').trim();
      const emailPrefix=rawEmail.includes('@')?rawEmail.split('@')[0]:rawEmail;
      if(!masked)return rawName||emailPrefix||'-';
      if(!rawName)return emailPrefix?maskAccountEmail(emailPrefix):'-';
      if(rawName.includes('@'))return maskAccountEmail(rawName);
      if(emailPrefix&&rawName.toLowerCase()===emailPrefix.toLowerCase()){
        return emailPrefix.length>=3?`${emailPrefix.slice(0,2)}***`:emailPrefix.length===2?`${emailPrefix[0]}***`:'***';
      }
      return rawName;
    }
    function shortGroupName(group){return group?.shortName||helpers()?.quotaGroupMeta?.(group)?.shortName||(group?.key==='gemini'?'Gemini':'Claude / GPT');}
    function compactGroupName(group){return group?.compactName||group?.shortName||helpers()?.quotaGroupMeta?.(group)?.compactName||(group?.key==='gemini'?'Gemini':'Claude/GPT');}
    let activeModalCount=0;
    function ModalFrame({open,title,onClose,testId,children}){
      R.useEffect(()=>{if(!open)return;activeModalCount++;return()=>{activeModalCount=Math.max(0,activeModalCount-1);};},[open]);
      R.useEffect(()=>{if(!open)return;const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();onClose?.();}};window.addEventListener('keydown',onKey,true);return()=>window.removeEventListener('keydown',onKey,true);},[open,onClose]);
      if(!open)return null;
      const portal=typeof globalThis.ReactDOM?.createPortal==='function'&&document?.body;
      if(!portal&&typeof Wz==='function'){return h(Wz,{isOpen:true,positioning:'fixed',onClose,title,className:'max-w-md rounded-xl bg-background',innerContentClassName:'px-1 -mx-1',scrollToBottomOnOpen:false},h('div',{'data-testid':testId},children));}
      const modal=h('div',{className:'pt-acct-modal-backdrop','data-agy-modal-root':'',style:portal?{zIndex:2147483647}:undefined,onMouseDown:e=>{if(e.target===e.currentTarget)onClose?.();}},
        h('div',{role:'dialog','aria-modal':'true','aria-label':title,'data-testid':testId,className:'pt-acct-modal-card'},
          h('div',{className:'pt-row'},h('strong',{style:{fontSize:15,fontWeight:'var(--agy-fw-semibold,600)',lineHeight:1.35}},title),h(Uy,{variant:'ghost',size:'icon',type:'button','aria-label':t('关闭'),onClick:onClose},icon('close',16))),
          children));
      return portal?globalThis.ReactDOM.createPortal(modal,document.body):modal;
    }
    function MultiAccountRiskModal({open,onConfirm,onCancel}){
      return h(ModalFrame,{open,title:text('开启多账号切换前请确认风险','Confirm risks before enabling Multi-Account'),onClose:onCancel,testId:'agy-multi-account-risk-dialog'},
        h('div',{className:'pt-stack',style:{gap:12}},
          h('div',{className:'pt-acct-warn-box'},
            icon('warning',18,{style:{flexShrink:0,marginTop:1,color:'var(--warning)'}}),
            h('span',null,text('Google 与 Antigravity 官方客户端默认按单账号设计。通过多账号轮换来规避额度或频率限制可能违反 Google 服务条款与使用政策，存在触发风控验证、额度受限甚至账号封禁的风险。','Google and Antigravity are designed for single-account use. Rotating accounts to bypass quota or rate limits may violate Google Terms of Service and can trigger verification challenges, quota limits, or account suspension.'))),
          h('ul',{className:'pt-acct-risk-list'},
            h('li',null,text('请仅用于管理你本人合法持有的账号，因使用本功能引发的任何账号风控或封禁风险需由你自行承担。','Only manage accounts you own. You are responsible for any restrictions, suspensions, or other actions taken against your accounts.')),
            h('li',null,text('本功能通过操作系统原生凭据库（如 Windows 凭据管理器 / macOS 钥匙串）在本地备份与切换登录态，不会上传任何凭据，但可能随官方客户端更新而失效。','Credentials are backed up and swapped locally using the OS keyring and are never uploaded, though official client updates may break compatibility.')),
            h('li',null,text('切换账号后会自动重启 Antigravity 生效，切换前请确保当前没有需要保留的未完成生成任务。','Switching accounts automatically relaunches Antigravity. Make sure no active generation needs to finish first.'))),
          h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:4}},
            h(Uy,{variant:'secondary',size:'sm',type:'button','data-testid':'agy-multi-account-risk-cancel',onClick:onCancel},t('取消')),
            h(Uy,{variant:'primary',size:'sm',type:'button','data-testid':'agy-multi-account-risk-confirm',onClick:onConfirm},text('我已了解风险，确认开启','Accept risks and enable')))));
    }
    const currentAccountRestoreLabel=()=>text('恢复当前账号','Use current account');
    const currentAccountRestoreTooltip=()=>text('将当前窗口账号的已保存凭据写回系统','Write the current window account’s saved credentials to the system');
    function SwitchConfirmModal({target,active,useCurrentAccount=false,runningTurn,busy,error,isRemoteSsh=false,sshHost='',onConfirm,onCancel}){
      const display=a=>a?`${displayAccountName(a)} (${shownAccountEmail(a.email)})`:'-';
      const hostLabel=sshHost||text('当前 SSH 主机','this SSH host');
      const restoreCurrent=useCurrentAccount&&target&&target.id===active?.id;
      const title=restoreCurrent?currentAccountRestoreLabel():text('切换账号','Switch account');
      return h(ModalFrame,{open:!!target,title,onClose:busy?undefined:onCancel,testId:'agy-account-switch-dialog'},
        h('div',{className:'pt-stack',style:{gap:12}},
          h('div',{style:{fontSize:13,lineHeight:1.6}},restoreCurrent
            ?h(R.Fragment,null,h('strong',null,display(target)),h('div',null,text('此操作会用当前窗口账号的已保存凭据替换系统里的凭据。','This replaces the system credential with the saved credentials for the current window account.')))
            :target&&target.id===active?.id&&target.email===active.email
            ?text(`即将重新应用 ${display(target)} 的登录凭据。`,`Reapply the saved credentials for ${display(target)}.`)
            :text(`即将从 ${display(active)} 切换到 ${display(target)}。`,`Switch from ${display(active)} to ${display(target)}.`)),
          runningTurn&&h('div',{className:'pt-acct-warn-box','data-testid':'agy-switch-running-warning'},icon('warning',16,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,text('当前或后台仍有会话正在执行，切换账号会中断进行中的生成。建议等待完成或先停止后再切换。','An active or background conversation is still running. Switching accounts will interrupt in-progress generation.'))),
          h('div',{className:'pt-muted',style:{lineHeight:1.5}},isRemoteSsh
            ?text(`切换会停止远端 ${hostLabel} 上共享这份凭据的 language_server，其他共享凭据的 SSH 窗口也可能中断。凭据更新后会尝试重连当前窗口，聊天记录会保留。`,`Switching stops language servers that share this credential on ${hostLabel} and can interrupt their SSH windows. After updating the credential, Powertools will try to reconnect this window. Chats are preserved.`)
            :text('切换账号会写入目标账号的本地系统凭据并自动重启 Antigravity 生效，本地历史聊天记录会自动保留。','Switching updates the local system credential and automatically relaunches Antigravity while preserving local chats.')),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:4}},
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-switch-cancel',onClick:onCancel},t('取消')),
            h(Uy,{variant:'primary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-switch-confirm',onClick:onConfirm},busy?(isRemoteSsh?text('正在切换并重连…','Switching & reconnecting…'):text('正在切换并重启…','Switching…')):restoreCurrent?title:runningTurn?text('仍要切换','Switch anyway'):text('确认切换','Confirm switch')))));
    }
    // Padded viewBox and thin stroke match the host Material Symbols icons (refresh, open_in_new) at the same size.
    function PowerIcon({size=15}){return h('svg',{width:size,height:size,viewBox:'-2 -2 28 28',fill:'none',stroke:'currentColor',strokeWidth:1.5,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M12 2v10'}),h('path',{d:'M18.4 6.6a9 9 0 1 1-12.77.04'}));}
    // Grace period for the window to close after app.quit(); if it is still open, treat the restart as failed.
    const RESTART_STALL_MS=15000;
    function RestartButton({testId,size='icon',iconSize=15,className}){
      const [open,setOpen]=R.useState(false),[busy,setBusy]=R.useState(false),[error,setError]=R.useState('');
      const [box]=R.useState(()=>({trigger:null,timer:0}));
      R.useEffect(()=>()=>{if(box.timer)clearTimeout(box.timer);},[]);
      if(!env.canRestartAntigravity?.())return null;
      const label=text('重启 Antigravity','Restart Antigravity');
      const running=!!env.isTurnRunning?.();
      const close=()=>{setOpen(false);box.trigger?.focus?.();};
      const fail=message=>{box.timer=0;setBusy(false);setError(message);};
      const confirm=async()=>{
        if(busy)return;
        setBusy(true);setError('');
        try{
          await env.restartAntigravity();
          box.timer=setTimeout(()=>fail(text('自动重启未启动或被安全软件拦截，请手动完全退出 Antigravity 后重新打开。','Automatic restart did not start or was blocked by security software. Quit Antigravity completely and reopen it manually.')),RESTART_STALL_MS);
        }catch(e){fail(e?.message||text('重启失败，请稍后重试','Failed to relaunch.'));}
      };
      return h(R.Fragment,null,
        h(Uy,{variant:'ghost',size,type:'button',className,tooltip:label,'aria-label':label,'aria-haspopup':'dialog','data-testid':testId,onClick:e=>{box.trigger=e?.currentTarget||null;setError('');setOpen(true);}},h(PowerIcon,{size:iconSize})),
        h(ModalFrame,{open,title:label,onClose:busy?undefined:close,testId:'agy-restart-dialog'},
          h('div',{className:'pt-stack',style:{gap:12}},
            h('div',{style:{fontSize:13,lineHeight:1.6}},text('将关闭所有 Antigravity 窗口并重新打开应用，聊天记录会保留。','This closes all Antigravity windows and reopens the app. Chats are preserved.')),
            running&&h('div',{className:'pt-acct-warn-box','data-testid':'agy-restart-running-warning'},icon('warning',16,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,text('当前或后台仍有会话正在执行，重启会中断进行中的生成。','An active or background conversation is still running. Restarting will interrupt in-progress generation.'))),
            error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
            h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:4}},
              h(Uy,{variant:'secondary',size:'sm',type:'button',autoFocus:true,disabled:busy,'data-testid':'agy-restart-cancel',onClick:close},t('取消')),
              h(Uy,{variant:'primary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-restart-confirm',onClick:()=>{void confirm();}},busy?text('正在重启 Antigravity…','Restarting Antigravity…'):running?text('仍要重启','Restart anyway'):label)))));
    }
    function PreviousAccountRecovery({account}) {
      useData();
      const [open,setOpen]=R.useState(false),[busy,setBusy]=R.useState(false),[error,setError]=R.useState('');
      const label=text('恢复上一正常账号','Restore previous account');
      const confirm=async()=>{
        if(busy)return;
        setBusy(true); setError('');
        try { await env.switchAccount(account.id,{restorePrevious:true}); setOpen(false); }
        catch(e) { setError(e.message); }
        finally { setBusy(false); }
      };
      return h('section',{'aria-label':label,'data-testid':'agy-auth-screen-recovery',style:{position:'fixed',insetInlineEnd:16,bottom:16,zIndex:50,maxWidth:'calc(100vw - 32px)',padding:12,borderRadius:8,background:'var(--background)',border:'1px solid var(--border)',WebkitAppRegion:'no-drag',appRegion:'no-drag'}},
        h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy||env.switchingInProgress?.(),'data-testid':'agy-restore-previous-account',onClick:()=>{setError('');setOpen(true);}},label),
        h(SwitchConfirmModal,{target:open?account:null,active:account,busy,error,runningTurn:!!env.isTurnRunning?.(),onConfirm:confirm,onCancel:()=>setOpen(false)}));
    }
    function AddAccountModal({open,runningTurn,busy,error,isRemoteSsh=false,sshHost='',onSubmit,onClose}){
      const [alias,setAlias]=R.useState('');
      const [sessionState,setSessionState]=R.useState(null);
      const [copiedUrl,setCopiedUrl]=R.useState(false);
      const [switchingMode,setSwitchingMode]=R.useState(false);
      const [switchError,setSwitchError]=R.useState('');
      const [authCode,setAuthCode]=R.useState('');
      const [submittingCode,setSubmittingCode]=R.useState(false);
      const [authCodeError,setAuthCodeError]=R.useState('');
      const [codeAccepted,setCodeAccepted]=R.useState(false);
      const normalizeSession=snap=>{
        const rawUrl=typeof snap?.authUrl==='string'?snap.authUrl.trim():'';
        return {
          active:Boolean(snap?.active),
          authUrl:/^https:\/\//i.test(rawUrl)?rawUrl:'',
          mode:typeof snap?.mode==='string'&&snap.mode?snap.mode:'none',
          canSwitchToAuthCode:Boolean(snap?.canSwitchToAuthCode)
        };
      };
      const readLiveSession=()=>normalizeSession(env.loginSession?.());
      const resetLoginUi=()=>{
        setSessionState(null);
        setCopiedUrl(false);
        setSwitchingMode(false);
        setSwitchError('');
        setAuthCode('');
        setSubmittingCode(false);
        setAuthCodeError('');
        setCodeAccepted(false);
      };
      R.useEffect(()=>{if(open){setAlias('');resetLoginUi();}else{resetLoginUi();}},[open]);
      R.useEffect(()=>{
        if(!open||!busy){resetLoginUi();return;}
        const syncLive=()=>{
          const next=readLiveSession();
          setSessionState(prev=>prev&&prev.active===next.active&&prev.authUrl===next.authUrl&&prev.mode===next.mode&&prev.canSwitchToAuthCode===next.canSwitchToAuthCode?prev:next);
        };
        syncLive();
        const sub=env.onLoginSessionChange?.(snap=>{
          const next=normalizeSession(snap);
          setSessionState(prev=>prev&&prev.active===next.active&&prev.authUrl===next.authUrl&&prev.mode===next.mode&&prev.canSwitchToAuthCode===next.canSwitchToAuthCode?prev:next);
        });
        const timer=setInterval(syncLive,400);
        return()=>{
          clearInterval(timer);
          if(typeof sub==='function')sub();
          else sub?.dispose?.();
        };
      },[open,busy]);
      const liveSession=open&&busy?readLiveSession():{active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false};
      const session=open&&busy
        ?(sessionState
            ?(sessionState.mode==='authCode'&&liveSession.mode!=='authCode'
                ?sessionState
                :liveSession.mode==='authCode'&&sessionState.mode!=='authCode'
                  ?liveSession
                  :{
                      active:liveSession.active||sessionState.active,
                      authUrl:liveSession.authUrl||sessionState.authUrl,
                      mode:liveSession.mode!=='none'?liveSession.mode:sessionState.mode,
                      canSwitchToAuthCode:liveSession.canSwitchToAuthCode||sessionState.canSwitchToAuthCode
                    })
            :liveSession)
        :{active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false};
      const isAuthCodeMode=open&&busy&&session.mode==='authCode';
      const activeAuthUrl=open&&busy?session.authUrl:'';
      const showOAuthBox=open&&busy&&Boolean(activeAuthUrl||isAuthCodeMode||(session.active&&session.canSwitchToAuthCode));
      const openAuthUrl=()=>{
        if(!activeAuthUrl)return;
        try{
          const opener=typeof window!=='undefined'&&typeof window?.open==='function'?window:globalThis;
          opener.open?.(activeAuthUrl,'_blank','noopener,noreferrer');
        }catch{}
      };
      const copyAuthUrl=async()=>{
        if(!activeAuthUrl)return;
        try{
          await navigator.clipboard.writeText(activeAuthUrl);
          setCopiedUrl(true);
          setTimeout(()=>setCopiedUrl(false),1800);
        }catch{}
      };
      const handleSwitchToAuthCode=async()=>{
        if(switchingMode||!busy)return;
        setSwitchingMode(true);
        setSwitchError('');
        setAuthCodeError('');
        setCopiedUrl(false);
        try{
          const res=await env.switchLoginToAuthCode?.({openBrowser:false});
          const next=normalizeSession(res);
          if(next.mode!=='authCode'){
            setSwitchError(text('切换授权码登录失败，请重试或重新发起登录。','Failed to switch to authorization code sign-in. Please try again or restart sign-in.'));
          }else{
            setSessionState(next);
          }
        }catch(err){
          setSwitchError(err?.message||text('切换授权码登录失败，请重试或重新发起登录。','Failed to switch to authorization code sign-in. Please try again or restart sign-in.'));
        }finally{
          setSwitchingMode(false);
        }
      };
      const handleSubmitCode=async()=>{
        const trimmed=authCode.trim();
        if(!trimmed||submittingCode||codeAccepted||!busy)return;
        setSubmittingCode(true);
        setAuthCodeError('');
        try{
          const res=await env.submitLoginAuthCode?.(trimmed);
          if(res?.accepted){
            setCodeAccepted(true);
            setAuthCodeError('');
          }else{
            const retryErr=typeof res?.retryError==='string'?res.retryError.trim():'';
            setAuthCodeError(retryErr||text('授权码无效或已过期，请重新复制后再试。','Invalid or expired authorization code. Copy a new code and try again.'));
          }
        }catch(err){
          setAuthCodeError(err?.message||text('授权码无效或已过期，请重新复制后再试。','Invalid or expired authorization code. Copy a new code and try again.'));
        }finally{
          setSubmittingCode(false);
        }
      };
      const handleCancel=()=>{
        if(busy){
          try{void env.cancelAccountLogin?.();}catch{}
        }
        resetLoginUi();
        onClose?.();
      };
      const submit=e=>{
        e?.preventDefault?.();
        if(busy)return;
        resetLoginUi();
        onSubmit?.(alias.trim());
      };
      const hostLabel=sshHost||text('当前 SSH 主机','this SSH host');
      return h(ModalFrame,{open,title:text('添加账号','Add account'),onClose:busy?undefined:onClose,testId:'agy-add-account-dialog'},
        h('form',{className:'pt-stack',style:{gap:14},onSubmit:submit},
          h('div',{className:'pt-muted',style:{lineHeight:1.6}},isRemoteSsh
            ?text(`将先在本机系统凭据管理器中加密备份远端主机（${hostLabel}）当前账号的登录状态，随后拉起 Antigravity 官方 Google 登录流程。登录完成后会重启远端 language_server 并重连当前 SSH 窗口生效，与本机账号完全隔离。`,`Your current remote credential for ${hostLabel} will be backed up encrypted in your local OS keyring first, then Antigravity will open the official Google sign-in flow. Afterward, the remote language_server restarts and this SSH window reconnects cleanly, isolated from local accounts.`)
            :text('将先在系统凭据管理器中保存当前账号的登录状态，随后拉起 Antigravity 官方 Google 登录流程。登录完成后会自动重启 Antigravity，使新账号彻底生效并避免后台刷新回退到旧账号。','Your current account credential will be backed up in the system keyring first, then Antigravity will open the official Google sign-in flow. Antigravity will automatically relaunch after sign-in so the new account takes effect cleanly without background token refreshes reverting to the previous account.')),
          runningTurn&&h('div',{className:'pt-acct-warn-box','data-testid':'agy-add-running-warning'},icon('warning',16,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,isRemoteSsh
            ?text('当前或后台仍有会话正在执行，添加账号完成后的远端重启与重连会中断进行中的生成。建议等待完成或先停止后再添加。','An active or background conversation is still running. Reconnecting after sign-in will interrupt in-progress generation.')
            :text('当前或后台仍有会话正在执行，添加账号完成后的自动重启会中断进行中的生成。建议等待完成或先停止后再添加。','An active or background conversation is still running. Relaunching after sign-in will interrupt in-progress generation.'))),
          h('label',{className:'pt-stack',style:{gap:6}},
            h('span',{className:'pt-proxy-field-label'},text('新账号备注（可选）','Alias for new account (optional)')),
            h('input',{className:'pt-acct-input',type:'text',maxLength:40,disabled:busy,placeholder:text('例如：公司备用号','e.g. Work backup'),value:alias,onChange:e=>setAlias(e.target.value),'data-testid':'agy-add-account-alias'})),
          showOAuthBox&&h('div',{
            className:'pt-stack',
            'data-testid':'agy-add-account-oauth-box',
            style:{gap:8,padding:'10px 12px',borderRadius:8,border:'1px solid var(--border)',background:'color-mix(in srgb,var(--secondary) 55%,transparent)'}
          },
            isAuthCodeMode
              ?h(R.Fragment,null,
                  h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}},
                    h('span',{className:'pt-proxy-field-label'},text('授权码登录链接','Authorization code link')),
                    h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}},
                      h(Uy,{
                        variant:'primary',size:'sm',type:'button',
                        disabled:!activeAuthUrl,
                        'data-testid':'agy-add-account-open-url',
                        onClick:openAuthUrl
                      },icon('open_in_new',14),h('span',null,text('打开授权页','Open auth page'))),
                      h(Uy,{
                        variant:'secondary',size:'sm',type:'button',
                        disabled:!activeAuthUrl,
                        'data-testid':'agy-add-account-copy-url',
                        onClick:()=>{void copyAuthUrl();}
                      },icon(copiedUrl?'check':'content_copy',14),h('span',null,copiedUrl?t('已复制'):text('复制授权链接','Copy auth link'))))),
                  activeAuthUrl&&h('div',{
                    'data-testid':'agy-add-account-oauth-url',
                    style:{fontSize:11,fontFamily:'var(--font-mono,ui-monospace,monospace)',color:'var(--muted-foreground)',wordBreak:'break-all',maxHeight:48,overflow:'hidden',textOverflow:'ellipsis',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}
                  },activeAuthUrl),
                  h('div',{className:'pt-muted',style:{lineHeight:1.5}},text('请通过上方新链接完成 Google 登录，并在完成页复制一次性授权码。','Complete Google sign-in via the new link above, then copy the one-time authorization code shown on the completion page.')))
              :h(R.Fragment,null,
                  activeAuthUrl&&h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}},
                    h('span',{className:'pt-proxy-field-label'},text('手动打开登录链接','Manual sign-in link')),
                    h(Uy,{
                      variant:'secondary',size:'sm',type:'button',
                      'data-testid':'agy-add-account-copy-url',
                      onClick:()=>{void copyAuthUrl();}
                    },icon(copiedUrl?'check':'content_copy',14),h('span',null,copiedUrl?t('已复制'):text('复制登录链接','Copy sign-in link')))),
                  activeAuthUrl&&h('div',{
                    'data-testid':'agy-add-account-oauth-url',
                    style:{fontSize:11,fontFamily:'var(--font-mono,ui-monospace,monospace)',color:'var(--muted-foreground)',wordBreak:'break-all',maxHeight:48,overflow:'hidden',textOverflow:'ellipsis',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}
                  },activeAuthUrl),
                  activeAuthUrl&&h('div',{className:'pt-muted',style:{lineHeight:1.5}},text('如需在指定浏览器或独立配置中登录，可复制上方链接后粘贴打开，完成后会自动返回生效。','Need a specific browser or profile? Copy the link above and open it there; sign-in will complete automatically.')),
                  session.canSwitchToAuthCode&&h('div',{
                    className:'pt-stack',
                    style:{gap:6,...(activeAuthUrl?{paddingTop:8,marginTop:2,borderTop:'1px solid var(--border)'}:{})}
                  },
                    h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}},
                      h('span',{className:'pt-muted',style:{lineHeight:1.5,flex:'1 1 180px'}},text('若在 WSL2、远端环境或浏览器回调 localhost 失败，可改用一次性授权码登录。','If localhost callback fails in WSL2, remote environments, or your browser, switch to a one-time authorization code.')),
                      h(Uy,{
                        variant:'secondary',size:'sm',type:'button',
                        disabled:switchingMode,
                        'data-testid':'agy-add-account-switch-auth-code',
                        onClick:()=>{void handleSwitchToAuthCode();}
                      },icon('key',14),h('span',null,switchingMode?text('正在切换模式…','Switching mode…'):text('改用授权码登录','Use authorization code')))),
                    switchError&&h('div',{
                      role:'alert',
                      className:'text-error',
                      'data-testid':'agy-add-account-switch-error',
                      style:{fontSize:12,lineHeight:1.45}
                    },switchError)))),
          isAuthCodeMode&&h('div',{
            className:'pt-stack',
            'data-testid':'agy-add-account-auth-code-panel',
            style:{gap:8,padding:'10px 12px',borderRadius:8,border:'1px solid var(--border)',background:'color-mix(in srgb,var(--secondary) 38%,transparent)'}
          },
            h('span',{className:'pt-proxy-field-label'},text('一次性授权码','One-time authorization code')),
            h('div',{style:{display:'flex',alignItems:'center',gap:8}},
              h('input',{
                className:'pt-acct-input',
                style:{flex:1,minWidth:0,height:34,fontFamily:'var(--font-mono,ui-monospace,monospace)',fontSize:12},
                type:'text',
                autoComplete:'off',
                spellCheck:false,
                disabled:submittingCode||codeAccepted,
                placeholder:text('粘贴一次性授权码或回调链接','Paste authorization code or callback URL'),
                value:authCode,
                onChange:e=>{
                  const nextVal=e?.target?.value??'';
                  setAuthCode(nextVal);
                  if(authCodeError)setAuthCodeError('');
                },
                onKeyDown:e=>{
                  if(e?.key==='Enter'){
                    if(e.isComposing||e.nativeEvent?.isComposing)return;
                    e.preventDefault?.();
                    e.stopPropagation?.();
                    void handleSubmitCode();
                  }
                },
                'data-testid':'agy-add-account-auth-code-input'
              }),
              h(Uy,{
                variant:'primary',
                size:'sm',
                type:'button',
                disabled:submittingCode||codeAccepted||!authCode.trim(),
                'data-testid':'agy-add-account-auth-code-submit',
                onClick:()=>{void handleSubmitCode();}
              },submittingCode?text('正在校验…','Verifying…'):text('提交授权码','Submit code'))),
            authCodeError&&!codeAccepted&&h('div',{
              role:'alert',
              className:'text-error',
              'data-testid':'agy-add-account-auth-code-error',
              style:{fontSize:12,lineHeight:1.45}
            },authCodeError),
            codeAccepted&&h('div',{
              role:'status',
              'data-testid':'agy-add-account-auth-code-pending',
              style:{fontSize:12,lineHeight:1.45,color:'var(--primary)',display:'flex',alignItems:'center',gap:6}
            },icon('sync',14,{className:'animate-spin'}),h('span',null,text('授权码校验通过，正在完成登录并同步账号…','Authorization code accepted. Completing sign-in and syncing account…')))),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:2}},
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy&&!activeAuthUrl&&!session.active&&!isAuthCodeMode,'data-testid':'agy-add-account-cancel',onClick:handleCancel},t('取消')),
            h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,'data-testid':'agy-add-account-submit'},busy?(isAuthCodeMode?text('等待授权码验证…','Waiting for authorization code…'):text('等待浏览器登录…','Waiting for sign-in…')):text('前往 Google 登录','Sign in with Google')))));
    }
    function AccountSwitcher(){
      useData();
      const opts=env.options();
      const H=helpers(),store=env.accounts?.(),cap=env.capabilities?.()||{},lang=opts.language;
      const [open,setOpen]=R.useState(false),[switchTarget,setSwitchTarget]=R.useState(null),[addOpen,setAddOpen]=R.useState(false),[busy,setBusy]=R.useState(false),[refreshing,setRefreshing]=R.useState(false),[error,setError]=R.useState(''),[notice,setNotice]=R.useState(''),[now,setNow]=R.useState(()=>Date.now());
      R.useEffect(()=>{if(!open)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[open]);
      if(!opts.multiAccount||!H)return null;
      const isRemoteSsh=Boolean(store?.isRemoteSsh||env.isRemoteSsh?.());
      const sshHost=typeof store?.sshHost==='string'?store.sshHost:'';
      const sshReadOnly=Boolean(isRemoteSsh&&(store?.sshManaged===false||(store?.sshManaged!==true&&store?.vaultSupported===false)));
      const liveGroups=normalizeLiveGroups(env.account?.()?.groups);
      const accounts=Array.isArray(store?.accounts)?store.accounts:[];
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const active=H.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const savedActive=Boolean(active&&accounts.includes(active));
      const displayList=active&&!savedActive?[active,...accounts.filter(a=>a.id!==active.id)]:accounts;
      const privacyMode=Boolean(opts.accountPrivacyMode);
      const privacyLabel=privacyMode?text('显示邮箱与备注','Show emails and notes'):text('隐藏邮箱与备注','Mask emails and notes');
      const activeEffective=active?fuseActiveAccount(active,true,liveGroups,capEmail,cap.tier):null;
      const activeTitle=activeEffective?displayAccountName(activeEffective,privacyMode):text('账号与设置','Accounts & Settings');
      const mismatch=windowCredentialMismatch(store,capEmail);
      const canReselect=Boolean(mismatch&&!store?.switchPending&&!sshReadOnly);
      const winMode=opts.accountQuotaWindow==='weekly'?'weekly':'5h';
      const hideClaude=Boolean(opts.hideClaudeQuota);
      const doSwitch=async()=>{if(!switchTarget||busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.switchAccount?.(switchTarget.id);setSwitchTarget(null);if(res?.manualReconnectRequired){setNotice(text('远端账号凭据已切换，请重新连接或重开当前 SSH 窗口生效。','Remote credentials switched. Please reconnect or reopen this SSH window to apply.'));setOpen(true);}else if(res?.manualRestartRequired){setNotice(text('账号凭据已切换，请手动重启 Antigravity 生效。','Credentials switched. Please restart Antigravity manually to apply.'));setOpen(true);}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doAdd=async alias=>{if(busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.startAddAccount?.(alias);setAddOpen(false);if(res?.manualReconnectRequired){setNotice(text('新远端账号凭据已保存，请重新连接或重开当前 SSH 窗口生效。','New remote account credential saved. Please reconnect or reopen this SSH window to apply.'));setOpen(true);}else if(res?.manualRestartRequired){setNotice(text('新账号凭据已保存，请手动重启 Antigravity 以避免旧账号后台刷新导致自动回退。','New account credential saved. Please restart Antigravity manually to prevent reverting to the previous account.'));setOpen(true);}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRefreshActive=async()=>{if(refreshing||busy)return;setRefreshing(true);setError('');try{const res=await env.refreshAccountQuotas?.(active?.id||'');if(res?.credentialMismatch)setError(text('检测到系统凭据与当前显示账号不一致，已跳过同步以保护本地凭据','Credential mismatch detected; skipped sync to protect local credentials'));}catch(e){setError(e.message);}finally{setRefreshing(false);}};
      const listContent=h('div',{className:'pt-acct-popover'},
        displayList.length>0&&h('div',{className:'pt-acct-pop-head'},
          h('div',{style:{display:'flex',alignItems:'center',gap:6,minWidth:0,flexWrap:'wrap'}},
            hideClaude
              ?h('span',{className:'pt-acct-dual-tag','data-testid':'agy-popover-dual-window-tag'},text('5H + 周','5H + 7d'))
              :h('div',{className:'pt-acct-win-mini','data-testid':'agy-popover-window-tabs'},
                  h('button',{type:'button','aria-pressed':winMode==='5h',onClick:()=>{void env.change?.({accountQuotaWindow:'5h'});}},'5H'),
                  h('button',{type:'button','aria-pressed':winMode==='weekly',onClick:()=>{void env.change?.({accountQuotaWindow:'weekly'});}},text('周','W'))),
            h('button',{
              type:'button',
              className:'pt-acct-gemini-btn',
              'data-compact':'true',
              'aria-pressed':hideClaude,
              'aria-label':text('仅 Gemini','Gemini only'),
              'data-testid':'agy-popover-hide-claude-toggle',
              'data-pt-tip':hideClaude
                ?text('仅显示 Gemini（点击恢复显示全部模型额度）','Gemini only active (click to show all quotas)')
                :text('隐藏 Claude / GPT 额度条，同时展示 Gemini 5H 与周额度','Hide Claude / GPT quota and show Gemini 5H + weekly together'),
              onClick:()=>{void env.change?.({hideClaudeQuota:!hideClaude});}
            },h(GeminiSparkleIcon,{size:14})),
            h('button',{
              type:'button',
              className:'pt-acct-privacy-btn',
              'data-compact':'true',
              'aria-pressed':privacyMode,
              'aria-label':privacyLabel,
              'data-testid':'agy-popover-privacy-toggle',
              'data-pt-tip':privacyLabel,
              onClick:()=>{void env.change?.({accountPrivacyMode:!privacyMode});}
            },h(EyeIcon,{off:privacyMode,size:14})),
            isRemoteSsh&&h('span',{className:'pt-acct-pill','data-testid':'agy-popover-ssh-badge',style:{fontSize:10,maxWidth:150,overflow:'hidden',textOverflow:'ellipsis'}},sshHost?`SSH: ${sshHost}`:'SSH')),
          h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-6 w-6 rounded-md',disabled:refreshing||busy,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':'agy-popover-refresh-quotas',onClick:()=>{void doRefreshActive();}},
            icon('refresh',14,{className:refreshing?'animate-spin':''}))),
        sshReadOnly&&store?.vaultReason&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-ssh-readonly',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('info',14,{style:{flexShrink:0,marginTop:1,color:'var(--primary)'}}),h('span',null,store.vaultReason)),
        !sshReadOnly&&!store?.switchPending&&mismatch&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-credential-mismatch',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('warning',14,{style:{flexShrink:0,marginTop:1,color:'var(--warning)'}}),h('span',null,credentialMismatchBannerText(store,mismatch))),
        notice&&!switchTarget&&!addOpen&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-manual-restart',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('info',14,{style:{flexShrink:0,marginTop:1,color:'var(--primary)'}}),h('span',null,notice)),
        error&&!switchTarget&&!addOpen&&h('div',{role:'alert',className:'text-error','data-testid':'agy-popover-error',style:{fontSize:11,padding:'4px 8px',lineHeight:1.4}},error),
        displayList.length>0&&h('div',{className:'pt-acct-pop-list'},...displayList.map(acct=>{
          const isActive=acct===active;
          const effectiveAcct=fuseActiveAccount(acct,isActive,liveGroups,capEmail,cap.tier);
          const acctSummary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:isActive?(env.accountFetchedAt?.()||acct.syncedAtMs):acct.syncedAtMs}),name=displayAccountName(effectiveAcct,privacyMode),needsRelogin=(!isActive||canReselect)&&!sshReadOnly&&(acct.hasCredential===false||(isActive&&!savedActive)),isDisabled=Boolean(acct.disabled||(!isActive&&sshReadOnly));
          const slots=buildAccountQuotaSlots(acctSummary.groups,{winMode,hideClaude,H});
          const statusEl=needsRelogin
            ?h('span',{className:'pt-acct-pill','data-tone':'warning',style:{fontSize:10}},text('需重新登录','Re-login'))
            :isActive&&canReselect
              ?h('span',{className:'pt-acct-pill','data-tone':'warning',style:{fontSize:10}},currentAccountRestoreLabel())
              :isActive
                ?icon(mismatch?'person':'check_circle',16,{style:{color:'var(--primary)'}})
                :acct.disabled
                  ?h('span',{className:'pt-acct-pill','data-tone':'critical',style:{fontSize:10}},text('已禁用','Disabled'))
                  :null;
          const updatedText=(!isActive||mismatch)&&acct.syncedAtMs
            ?`${text('更新于 ','Updated ')}${H.formatRelativeTime(acct.syncedAtMs,now,lang)}`
            :'';
          return h('button',{key:acct.id,type:'button',disabled:isDisabled,className:'pt-acct-pop-item','data-active':isActive?'true':undefined,'data-disabled':isDisabled?'true':undefined,'data-pt-tip':isActive&&canReselect&&!needsRelogin?currentAccountRestoreTooltip():undefined,'data-testid':`agy-account-row-${acct.id}`,onClick:()=>{if(isDisabled)return;if(isActive&&!canReselect){setOpen(false);return;}setOpen(false);setError('');if(needsRelogin){setAddOpen(true);return;}setSwitchTarget(acct);}},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,width:'100%'}},
              h(AccountAvatar,{account:effectiveAcct,size:'sm'}),
              h('div',{style:{minWidth:0,flex:1,display:'flex',flexDirection:'column',gap:1}},
                h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,minWidth:0}},
                  h('div',{style:{display:'flex',alignItems:'center',gap:5,minWidth:0,flex:1}},h('span',{className:'pt-label',style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)'}},name),h(PlanMiniBadge,{tier:effectiveAcct.tier}),h(AliasTag,{alias:acct.alias})),
                  statusEl&&h('div',{style:{display:'flex',alignItems:'center',gap:4,flexShrink:0}},statusEl)),
                h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,minWidth:0}},
                  h('span',{className:'pt-label pt-muted',style:{fontSize:11,minWidth:0,flex:1}},shownAccountEmail(acct.email,privacyMode)),
                  updatedText&&h('span',{className:'pt-muted','data-testid':`agy-popover-updated-${acct.id}`,style:{fontSize:10.5,flexShrink:0,whiteSpace:'nowrap',opacity:.82}},updatedText)))),
            slots.length>0&&h('div',{className:'pt-acct-mini-grid'},...slots.map(slot=>{
              const {key:slotKey,group:g,bucket:b,dualWindow}=slot;
              const pct=b?.effectiveFraction==null?null:Math.round(b.effectiveFraction*100);
              const winTag=b?.window==='weekly'?text('周','7d'):'5h';
              const effectiveWin=dualWindow?(b?.window||winMode):winMode;
              const hint=groupQuotaHint(g,b,effectiveWin);
              const cd=b&&!b.isReset?H.formatCompactCountdown(b.resetTimeMs,now):'';
              const fullResetTip=b&&!b.isReset?H.formatResetCountdown(b.resetTimeMs,now,lang):'';
              const miniTip=[hint.tip,fullResetTip].filter(Boolean).join('\n')||undefined;
              return h('div',{key:slotKey,className:'pt-acct-mini-group','data-pt-tip':miniTip,'data-estimated':b?.isReset?'true':undefined,'data-weekly-risk':hint.weeklyTight?hint.displayTone:undefined},
                h('div',{className:'pt-acct-mini-head'},
                  h('span',{className:'pt-acct-mini-name'},h('span',null,compactGroupName(g)),h('span',{className:'pt-acct-win-tag'},winTag)),
                  h('span',{className:'tabular-nums',style:{flexShrink:0,color:hint.displayTone==='critical'?'var(--error)':hint.displayTone==='warning'?'var(--warning)':'var(--foreground)'}},pct==null?'-':`${b?.isReset?'≈':''}${pct}%`)),
                h('span',{className:'pt-acct-mini-bar'},h('span',{className:'pt-acct-mini-fill',style:{width:`${pct??0}%`,background:bucketToneColor(hint.displayTone)}})),
                cd&&h('div',{className:'pt-acct-mini-foot'},
                  h('span',{className:'pt-acct-mini-reset','data-testid':'agy-acct-mini-reset'},
                    h(MiniClockIcon),h('span',null,cd))));
            })));
        })),
        h('div',{className:'pt-acct-pop-foot'},
          !sshReadOnly&&h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-add-quick',onClick:()=>{setOpen(false);setError('');setAddOpen(true);}},icon('add',15),h('span',null,text('添加账号','Add account'))),
          h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-open-manager',onClick:()=>{setOpen(false);env.openManagementTab?.('quota');}},h(AccountsManageIcon),h('span',null,text('管理全部账号与额度','Manage all accounts & quota'))),
          h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-open-settings',onClick:()=>{setOpen(false);env.openNativeSettings?.();}},icon('settings',15),h('span',null,t('设置')))));
      const triggerButton=h('button',{type:'button',className:'pt-acct-trigger','data-testid':'agy-account-switcher-trigger','aria-label':text('账号与设置','Account & settings'),'aria-expanded':open,onClick:typeof HC==='function'?undefined:()=>setOpen(v=>{if(v)setError('');return !v;})},
        activeEffective?h(AccountAvatar,{account:activeEffective,size:'sm'}):h('span',{className:'pt-acct-avatar','aria-hidden':true},icon('person',15)),
        h('div',{style:{minWidth:0,flex:1,display:'flex',flexDirection:'column',gap:2}},
          h('div',{style:{display:'flex',alignItems:'center',gap:5,minWidth:0}},
            h('span',{className:'pt-label',style:{fontSize:12,fontWeight:'var(--agy-fw-medium,500)'}},activeTitle),
            activeEffective&&h(PlanMiniBadge,{tier:activeEffective.tier}),
            active&&h(AliasTag,{alias:active.alias})),
          active&&h('span',{className:'pt-label pt-muted',style:{fontSize:11}},shownAccountEmail(active.email,privacyMode))),
        icon('unfold_more',15,{style:{flexShrink:0,color:'var(--muted-foreground)'}}));
      return h(R.Fragment,null,
        typeof HC==='function'
          ?h(HC,{open,onOpenChange:next=>{setOpen(next);if(!next)setError('');},placement:'top-start',disableMobileSheet:true},h(IC,{asChild:true},triggerButton),h(JC,{className:'!w-80 pt-popover-card','data-testid':'agy-account-popover','aria-label':text('账号与设置','Account & settings'),role:'dialog'},listContent))
          :h('div',{style:{position:'relative'}},triggerButton,open&&h('div',{className:'pt-popover-card','data-side':'top','data-testid':'agy-account-popover',role:'dialog',style:{position:'absolute',bottom:'100%',left:0,width:312,marginBottom:6,zIndex:50,border:'1px solid var(--border)',borderRadius:12,background:'var(--card)',padding:6,boxShadow:'0 10px 24px rgba(0,0,0,.18)'}},listContent)),
        h(SwitchConfirmModal,{target:switchTarget,active,useCurrentAccount:canReselect,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onConfirm:()=>{void doSwitch();},onCancel:()=>{setSwitchTarget(null);setError('');}}),
        h(AddAccountModal,{open:addOpen,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onSubmit:alias=>{void doAdd(alias);},onClose:()=>{setAddOpen(false);setError('');}}));
    }
    function Quotas(){
      useScopedData(()=>{
        const store=env.accounts?.();
        return [env.options(),store?.accounts,store?.activeId,store?.credentialMismatch,store?.switchPending,
          store?.vaultSupported,store?.vaultReason,store?.isRemoteSsh,store?.sshHost,store?.sshManaged,
          env.account?.(),env.accountFetchedAt?.(),env.quotaHistory?.(),env.quotaSnapshots?.(),
          env.fxRate?.(),env.fxRates?.()?.[activeCurrency()],
          env.capabilities?.()?.email,env.isRemoteSsh?.()];
      });
      const H=helpers(),store=env.accounts?.(),opts=env.options(),lang=opts.language,now=Date.now();
      const [switchTarget,setSwitchTarget]=R.useState(null),[addOpen,setAddOpen]=R.useState(false),[editingId,setEditingId]=R.useState(''),[editingAlias,setEditingAlias]=R.useState(''),[editingNoteId,setEditingNoteId]=R.useState(''),[editingNoteVal,setEditingNoteVal]=R.useState(''),[openBurnKey,setOpenBurnKey]=R.useState(''),[busy,setBusy]=R.useState(false),[busyAction,setBusyAction]=R.useState(''),[error,setError]=R.useState(''),[notice,setNotice]=R.useState('');
      const noteCancelledRef=R.useRef?R.useRef(false):{current:false};
      const [query,setQuery]=R.useState(''),[tierFilter,setTierFilter]=R.useState('all');
      const [dragId,setDragId]=R.useState(''),[dragOverId,setDragOverId]=R.useState('');
      R.useEffect?.(()=>{void env.loadQuotaHistory?.();},[]);
      const viewMode=opts.accountViewMode==='card'?'card':'list';
      const winMode=opts.accountQuotaWindow==='weekly'?'weekly':'5h';
      const hideClaude=Boolean(opts.hideClaudeQuota);
      const privacyMode=Boolean(opts.accountPrivacyMode);
      const privacyLabel=privacyMode?text('显示邮箱与备注','Show emails and notes'):text('隐藏邮箱与备注','Mask emails and notes');
      const isRemoteSsh=Boolean(store?.isRemoteSsh||env.isRemoteSsh?.());
      const sshHost=typeof store?.sshHost==='string'?store.sshHost:'';
      const sshReadOnly=Boolean(isRemoteSsh&&(store?.sshManaged===false||(store?.sshManaged!==true&&store?.vaultSupported===false)));
      const cap=env.capabilities?.()||{};
      const accounts=Array.isArray(store?.accounts)?store.accounts:[];
      const quotaHistory=env.quotaHistory?.()||{};
      const quotaSnapshots=env.quotaSnapshots?.()||{};
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const activeAcct=H?.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const mismatch=windowCredentialMismatch(store,capEmail);
      const canReselect=Boolean(mismatch&&!store?.switchPending&&!sshReadOnly);
      const groups=env.account()?.groups||[];
      const liveGroups=normalizeLiveGroups(groups);
      const canReorder=!query.trim()&&tierFilter==='all'&&accounts.length>1&&!editingId&&!editingNoteId;
      const fuseOfflineAccount=(acct,isActive)=>{
        const base=fuseActiveAccount(acct,isActive,liveGroups,capEmail,cap.tier);
        if(isActive)return {account:base,observedAtMs:env.accountFetchedAt?.()||acct.quotaObservedAtMs||acct.syncedAtMs||null};
        const acctEmail=String(acct?.email||'').trim().toLowerCase();
        const snap=acctEmail&&quotaSnapshots&&typeof quotaSnapshots==='object'?quotaSnapshots[acctEmail]:null;
        const storedObs=acct.quotaObservedAtMs||acct.syncedAtMs||null;
        const useSnap=Boolean(snap&&Array.isArray(snap.groups)&&snap.groups.length&&(!Array.isArray(base.groups)||!base.groups.length||(Number.isFinite(snap.observedAt)&&(!storedObs||snap.observedAt>storedObs))));
        if(useSnap)return {account:{...base,groups:snap.groups,syncedAtMs:snap.observedAt,quotaObservedAtMs:snap.observedAt},observedAtMs:snap.observedAt};
        return {account:base,observedAtMs:storedObs};
      };
      const BURN_CYCLE_TOLERANCE_MS=15*60_000;
      const resolveBurnPoints=(email,bucketId,observedFraction,observedAtMs,currentResetTimeMs=null,likelyReset=false)=>{
        const key=String(email||'').trim().toLowerCase();
        const map=quotaHistory&&typeof quotaHistory==='object'?quotaHistory:{};
        const entry=(key&&map[key]?.[bucketId])||((!key||Object.keys(map).every(k=>k==='__default__'))?map.__default__?.[bucketId]:null)||null;
        let out=[];
        if(entry&&Array.isArray(entry.points)&&entry.points.length){
          const entryReset=Number(entry.resetTimeMs);
          const hasEntryReset=Number.isFinite(entryReset)&&entryReset>0;
          const hasCurrentReset=Number.isFinite(currentResetTimeMs)&&currentResetTimeMs>0;
          let sameCycle=true;
          if(hasCurrentReset&&hasEntryReset){
            sameCycle=Math.abs(entryReset-currentResetTimeMs)<=BURN_CYCLE_TOLERANCE_MS;
          }else if(!hasCurrentReset&&!likelyReset){
            if(hasEntryReset&&Number.isFinite(observedAtMs)&&entryReset<=observedAtMs)sameCycle=false;
            else if(typeof observedFraction==='number'&&observedFraction>=0.999){
              const lastHist=entry.points[entry.points.length-1];
              if(lastHist&&typeof lastHist.fraction==='number'&&observedFraction-lastHist.fraction>=0.15)sameCycle=false;
            }
          }
          if(sameCycle)out=entry.points.slice();
        }
        if(typeof observedFraction==='number'&&Number.isFinite(observedFraction)&&Number.isFinite(observedAtMs)&&observedAtMs>0){
          const last=out[out.length-1];
          if(!last||observedAtMs>last.atMs)out.push({atMs:observedAtMs,fraction:observedFraction});
        }
        return out;
      };
      const renderBurnTrigger=(key,payload,testId,compact=false)=>{
        if(!payload)return null;
        const isOpen=openBurnKey===key;
        const tipLabel=text('查看额度消耗曲线','View quota burn curve');
        const infoWithKey={...payload,key};
        const btn=h('button',{
          type:'button',
          className:compact?'pt-burn-trigger pt-burn-trigger-sm':'pt-burn-trigger',
          'aria-label':tipLabel,
          'aria-expanded':isOpen,
          'data-pt-tip':isOpen?undefined:tipLabel,
          'data-testid':testId,
          onClick:e=>{
            e?.stopPropagation?.();
            if(typeof HC!=='function')setOpenBurnKey(prev=>prev===key?'':key);
          }
        },h(BurnChartIcon,{size:compact?12:13}));
        if(typeof HC==='function'){
          return h(HC,{open:isOpen,onOpenChange:next=>setOpenBurnKey(prev=>next?key:(prev===key?'':prev)),placement:'bottom-end',disableMobileSheet:true},
            h(IC,{asChild:true},btn),
            isOpen&&h(JC,{className:'pt-burn-pop pt-popover-card',role:'dialog','aria-label':tipLabel,'data-testid':'agy-quota-burn-popover'},h(QuotaBurnCard,{info:infoWithKey})));
        }
        return h('span',{className:'pt-burn-anchor'},btn,isOpen&&h('div',{className:'pt-burn-pop pt-popover-card',role:'dialog','aria-label':tipLabel,'data-testid':'agy-quota-burn-popover'},h(QuotaBurnCard,{info:infoWithKey})));
      };
      const doSwitch=async()=>{if(!switchTarget||busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.switchAccount?.(switchTarget.id);setSwitchTarget(null);if(res?.manualReconnectRequired){setNotice(text('远端账号凭据已切换，请重新连接或重开当前 SSH 窗口生效。','Remote credentials switched. Please reconnect or reopen this SSH window to apply.'));}else if(res?.manualRestartRequired){setNotice(text('账号凭据已切换，请手动重启 Antigravity 生效。','Credentials switched. Please restart Antigravity manually to apply.'));}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doAdd=async alias=>{if(busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.startAddAccount?.(alias);setAddOpen(false);if(res?.manualReconnectRequired){setNotice(text('新远端账号凭据已保存，请重新连接或重开当前 SSH 窗口生效。','New remote account credential saved. Please reconnect or reopen this SSH window to apply.'));}else if(res?.manualRestartRequired){setNotice(text('新账号凭据已保存，请手动重启 Antigravity 以避免旧账号后台刷新导致自动回退。','New account credential saved. Please restart Antigravity manually to prevent reverting to the previous account.'));}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRename=async id=>{if(busy)return;setBusy(true);setError('');try{await env.renameAccount?.(id,editingAlias);setEditingId('');}catch(e){setError(e.message);}finally{setBusy(false);}};
      const startEditNote=acct=>{noteCancelledRef.current=false;setEditingId('');setEditingNoteId(acct.id);setEditingNoteVal(acct.note||'');};
      const cancelEditNote=()=>{noteCancelledRef.current=true;setEditingNoteId('');setEditingNoteVal('');};
      const commitEditNote=async acct=>{
        if(noteCancelledRef.current){noteCancelledRef.current=false;setEditingNoteId('');return;}
        const nextClean=String(editingNoteVal||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
        const prevClean=String(acct?.note||'').trim();
        setEditingNoteId('');
        if(nextClean===prevClean)return;
        setBusy(true);setError('');
        try{await env.setAccountNote?.(acct.id,nextClean);}catch(e){setError(e.message);}finally{setBusy(false);}
      };
      const renderNoteControl=acct=>{
        if(editingNoteId===acct.id){
          return h('input',{
            className:'pt-acct-note-input',
            type:'text',
            maxLength:80,
            autoFocus:true,
            value:editingNoteVal,
            placeholder:text('输入备注（回车保存）','Add note (Enter to save)'),
            'aria-label':text('账号备注','Account note'),
            'data-testid':`agy-account-note-input-${acct.id}`,
            onClick:e=>e?.stopPropagation?.(),
            onChange:e=>setEditingNoteVal(e?.target?.value??''),
            onKeyDown:e=>{
              if(e.key==='Escape'){e.preventDefault?.();e.stopPropagation?.();cancelEditNote();}
              else if(e.key==='Enter'){if(e.isComposing||e.nativeEvent?.isComposing)return;e.preventDefault?.();e.stopPropagation?.();void commitEditNote(acct);}
            },
            onBlur:()=>{void commitEditNote(acct);}
          });
        }
        if(acct.note){
          const shownNote=privacyMode?'***':acct.note;
          const noteTip=privacyMode?text('点击编辑备注','Click to edit note'):`${acct.note}\n${text('点击编辑备注','Click to edit note')}`;
          return h('button',{
            type:'button',
            className:'pt-acct-note-pill',
            'data-testid':`agy-account-note-pill-${acct.id}`,
            'data-pt-tip':noteTip,
            'aria-label':text('编辑账号备注','Edit account note'),
            onClick:e=>{e?.stopPropagation?.();startEditNote(acct);}
          },h(NoteIcon),h('span',null,shownNote));
        }
        return h('button',{
          type:'button',
          className:'pt-acct-note-add',
          'data-testid':`agy-account-note-add-${acct.id}`,
          'data-pt-tip':text('添加备注','Add note'),
          'aria-label':text('添加备注','Add note'),
          onClick:e=>{e?.stopPropagation?.();startEditNote(acct);}
        },h(NoteAddIcon));
      };
      const doToggleDisabled=async acct=>{if(busy)return;setBusy(true);setError('');try{await env.setAccountDisabled?.(acct.id,!acct.disabled);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRemoveSnapshot=async email=>{if(busy)return;setBusy(true);setError('');try{await env.removeQuotaSnapshot?.(email);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRemove=async id=>{if(busy)return;setBusy(true);setError('');try{await env.removeAccount?.(id);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRefreshQuotas=async(accountId='')=>{if(busy||busyAction)return;setBusyAction(`quota:${accountId||'all'}`);setError('');try{const res=await env.refreshAccountQuotas?.(accountId);if(res?.credentialMismatch)setError(text('检测到系统凭据与当前显示账号不一致，已跳过同步以保护本地凭据','Credential mismatch detected; skipped sync to protect local credentials'));}catch(e){setError(e.message);}finally{setBusyAction('');}};
      const switchButton=(acct,isActive,needsRelogin)=>{
        if(acct.disabled||(isActive&&!canReselect))return null;
        const label=needsRelogin?text('需先重新登录该账号','Re-login required'):isActive?currentAccountRestoreLabel():text('切换到此账号','Switch to this account');
        const tooltip=isActive&&!needsRelogin?currentAccountRestoreTooltip():label;
        return h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip,'aria-label':label,'data-testid':`agy-switch-account-${acct.id}`,onClick:()=>{setError('');if(needsRelogin){setAddOpen(true);return;}setSwitchTarget(acct);}},icon('compare_arrows',15));
      };
      const doDrop=async targetId=>{
        setDragOverId('');
        if(!dragId||dragId===targetId||!canReorder)return;
        const ids=accounts.map(a=>a.id),from=ids.indexOf(dragId),to=ids.indexOf(targetId);
        setDragId('');
        if(from<0||to<0)return;
        const [moved]=ids.splice(from,1);ids.splice(to,0,moved);
        try{await env.reorderAccounts?.(ids);}catch(e){setError(e.message);}
      };
      const {tierCounts,accountIndex}=useMemo(()=>{
        const tierCounts={all:accounts.length,ultra:0,ultra20:0,ultra5:0,pro:0,plus:0,team:0,free:0};
        const accountIndex=accounts.map(account=>{
          const fused=account===activeAcct?fuseActiveAccount(account,true,liveGroups,capEmail,cap.tier):account;
          const plan=planInfoOf(fused.tier);
          const tier=plan.family;
          if(Object.hasOwn(tierCounts,tier)&&tier!=='all')tierCounts[tier]++;
          if(plan.style==='ultra20')tierCounts.ultra20++;
          else if(plan.style==='ultra5')tierCounts.ultra5++;
          const search=`${account.name||''} ${account.email||''} ${account.alias||''} ${account.note||''} ${shortPlanLabel(plan)}`.toLowerCase();
          return {tier,style:plan.style,search};
        });
        return {tierCounts,accountIndex};
      },[accounts,activeAcct,liveGroups,capEmail,cap.tier]);
      const standaloneOfflineSnapshots=useMemo(()=>{
        if(opts.multiAccount||!quotaSnapshots||typeof quotaSnapshots!=='object')return [];
        return Object.values(quotaSnapshots)
          .filter(snap=>snap&&snap.email&&snap.email!==capEmail&&Array.isArray(snap.groups)&&snap.groups.length>0)
          .sort((a,b)=>(b.observedAt||0)-(a.observedAt||0));
      },[opts.multiAccount,quotaSnapshots,capEmail]);
      const tierItems=[
        ['all',`${text('全部','All')} ${tierCounts.all}`],
        ['ultra',`Ultra ${tierCounts.ultra}`],
        ...(tierCounts.ultra20>0||tierFilter==='ultra20'?[['ultra20',`Ultra 20x ${tierCounts.ultra20}`]]:[]),
        ...(tierCounts.ultra5>0||tierFilter==='ultra5'?[['ultra5',`Ultra 5x ${tierCounts.ultra5}`]]:[]),
        ['pro',`Pro ${tierCounts.pro}`],
        ['plus',`Plus ${tierCounts.plus}`],
        ...(tierCounts.team>0||tierFilter==='team'?[['team',`Team ${tierCounts.team}`]]:[]),
        ['free',`Free ${tierCounts.free}`]
      ];
      const normalizedQuery=query.trim().toLowerCase();
      const filtered=accounts.filter((account,i)=>{
        const {tier,style,search}=accountIndex[i];
        const tierMatch=tierFilter==='all'||(tierFilter==='ultra20'||tierFilter==='ultra5'?style===tierFilter:tier===tierFilter);
        return tierMatch&&search.includes(normalizedQuery);
      });
      const activeEffective=activeAcct?fuseActiveAccount(activeAcct,true,liveGroups,capEmail,cap.tier):null;
      const activeBadgeTier=(activeEffective?.tier?.upgradeSubscriptionText||activeEffective?.tier?.upgradeSubscriptionUri||activeEffective?.tier?.multiplier)?activeEffective.tier:undefined;
      const renderPrivacyToggle=(testId,compact=false)=>h('button',{
        type:'button',
        className:'pt-acct-privacy-btn',
        'data-compact':compact?'true':undefined,
        'aria-pressed':privacyMode,
        'aria-label':privacyLabel,
        'data-testid':testId,
        'data-pt-tip':privacyLabel,
        onClick:()=>{void env.change?.({accountPrivacyMode:!privacyMode});}
      },h(EyeIcon,{off:privacyMode,size:compact?14:15}));
      const showHeaderPrivacyToggle=Boolean((opts.multiAccount&&(sshReadOnly||accounts.length===0))||(!opts.multiAccount&&standaloneOfflineSnapshots.length>0));
      const currentLabel=opts.multiAccount&&activeEffective?h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0}},
        h(AccountAvatar,{account:activeEffective,size:'sm'}),
        h('div',{style:{minWidth:0}},
          h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}},h('span',{style:{fontWeight:'var(--agy-fw-medium,500)'}},displayAccountName(activeEffective,privacyMode)),h(AliasTag,{alias:activeEffective.alias})),
          h('div',{className:'pt-muted'},shownAccountEmail(activeEffective.email,privacyMode)))):text('订阅方案','Plan');
      const formatLastUsed=ts=>{
        if(!Number.isFinite(ts))return '-';
        const d=new Date(ts),pad=v=>String(v).padStart(2,'0');
        return {date:`${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`,clock:`${pad(d.getHours())}:${pad(d.getMinutes())}`};
      };
      const visibleTopGroups=filterVisibleQuotaGroups(groups,hideClaude,H);
      const quotaHeader=h('div',{className:'pt-acct-th-quota'},
        h('span',null,text('模型配额','Model quota')),
        hideClaude
          ?h('span',{className:'pt-acct-dual-tag','data-testid':'agy-account-dual-window-tag'},text('5H + 周','5H + 7d'))
          :h('div',{className:'pt-acct-win-mini','data-testid':'agy-account-window-tabs'},
              h('button',{type:'button','aria-pressed':winMode==='5h',onClick:()=>{void env.change?.({accountQuotaWindow:'5h'});}},'5H'),
              h('button',{type:'button','aria-pressed':winMode==='weekly',onClick:()=>{void env.change?.({accountQuotaWindow:'weekly'});}},text('周','W'))));
      const autoSwitchGroupLabels={
        active:text('跟随当前模型分组','Follow active model group'),
        gemini:text('仅 Gemini 额度','Gemini quota only'),
        claude:text('仅 Claude 与 GPT 额度','Claude & GPT quota only')
      };
      const activeAutoSwitchGroupLabel=autoSwitchGroupLabels[opts.autoSwitchQuotaGroup]||'';
      const autoSwitchBaseTip=isRemoteSsh
        ?text('当前远端账号 5 小时或周限额用尽时，自动切换到剩余额度最充足的已启用远端账号并重连 SSH 窗口','Auto-switch to the best enabled remote account and reconnect this SSH window when quota runs out')
        :text('当前账号 5 小时或周限额用尽时，自动切换到剩余额度最充足的已启用账号并重启','Auto-switch to the best enabled account and relaunch when quota runs out');
      const autoSwitchTip=activeAutoSwitchGroupLabel
        ?`${autoSwitchBaseTip} (${text('触发额度分组','Trigger quota group')}: ${activeAutoSwitchGroupLabel})`
        :autoSwitchBaseTip;
      return h('div',{className:'pt-stack'},
        section(opts.multiAccount?text('当前账号额度','Current account quota'):text('订阅','Subscription'),h(TP,null,h(UP,{label:currentLabel,'data-testid':'agy-setting-row-current-plan',rightElement:showHeaderPrivacyToggle?h('div',{style:{display:'inline-flex',alignItems:'center',gap:8}},renderPrivacyToggle('agy-account-privacy-toggle'),h(PlanBadge,{tier:activeBadgeTier})):h(PlanBadge,{tier:activeBadgeTier})}))),
        ...visibleTopGroups.map((group,gIdx)=>{const visibleBuckets=(Array.isArray(group?.buckets)?group.buckets:[]).filter(b=>b&&b.disabled!==true);if(!visibleBuckets.length)return null;return card(group.displayName,h('div',{className:'pt-grid2'},...visibleBuckets.map((bucket,bIdx)=>{const fraction=readBucketFraction(bucket),reset=readBucketResetMs(bucket,fraction),isWeekly=bucket.window==='weekly'||/weekly/i.test(bucket.bucketId||''),estimate=env.estimates()?.find(e=>e.bucketId===bucket.bucketId);const pace=isWeekly?readWeeklyPace({bucketId:bucket.bucketId,window:'weekly',remainingFraction:fraction,resetTimeMs:reset,cycleStartMs:estimate&&estimate.resetTimeMs===reset?estimate.cycleStartMs:undefined,description:bucket.description},now):null;const activePace=pace&&pace.status!=='untouched'?pace:null;const expectedPctRaw=activePace?activePace.expectedRemainingFraction*100:null;const expectedPct=activePace?Math.round(expectedPctRaw):null;const tickPos=activePace?Number(Math.min(98,Math.max(2,expectedPctRaw)).toFixed(2)):null;const tickTip=activePace?text(`${activePace.totalCycleDays} 天匀速参考剩余 ${expectedPct}%`,`${activePace.totalCycleDays}-day linear pace target: ${expectedPct}% remaining`):undefined;let paceBucketTip;if(activePace){const dayText=text(`第 ${activePace.dayIndex} / ${activePace.totalCycleDays} 天`,`Day ${activePace.dayIndex} / ${activePace.totalCycleDays}`);const deltaPct=Math.round(Math.abs(activePace.deltaFraction)*100);const statusText=activePace.status==='early'?text('周期刚开始','Cycle started'):activePace.status==='surplus'?text(`结余 +${deltaPct}%`,`+${deltaPct}% surplus`):activePace.status==='fast'?text(`超前 ${deltaPct}%`,`${deltaPct}% over pace`):text('节奏平稳','Steady pace');const tipLines=[`${dayText} | ${statusText}`,tickTip];if(activePace.status!=='early'){const remPct=Math.round(activePace.remainingFraction*100);const dailyP=activePace.dailyBudgetFraction*100;const dailyText=dailyP>0&&dailyP<1?'<1':String(Math.round(dailyP));const budgetLine=activePace.isFinalDay?text(`最后一天剩余 ${remPct}%`,`Final day: ${remPct}% left`):text(`后续日均 ${dailyText}%/天`,`Avg ${dailyText}%/day left`);const projLine=activePace.projectedDaysLeft!=null?(activePace.willLastUntilReset?text('预计可撑至重置','Lasts until reset'):text(`预计可撑 ${activePace.projectedDaysLeft.toFixed(1)} 天`,`Est. ${activePace.projectedDaysLeft.toFixed(1)}d left`)):'';tipLines.push(projLine?`${budgetLine} | ${projLine}`:budgetLine);}paceBucketTip=tipLines.join('\n');}const activeObsMs=env.accountFetchedAt?.()||now;const burnKey=`active:${bucket.bucketId||`${gIdx}-${bIdx}`}`;const activeBurnPayload={groupLabel:shortGroupName(group),window:isWeekly?'weekly':'5h',observedFraction:fraction,observedAtMs:activeObsMs,resetTimeMs:reset,likelyReset:false,tone:fraction!=null&&fraction<.1?'critical':fraction!=null&&fraction<.25?'warning':'ok',points:resolveBurnPoints(capEmail||activeAcct?.email||'',bucket.bucketId||'',fraction,activeObsMs,reset,false)};const barNode=h('div',{className:'pt-bar'},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,fraction||0))*100}%`,background:fraction!=null&&fraction<.1?'var(--error)':fraction!=null&&fraction<.25?'var(--warning)':undefined}}));return h('div',{key:bucket.bucketId||`${gIdx}-${bIdx}`,className:'pt-quota'},h('div',{className:'pt-row','data-pt-tip':paceBucketTip,'data-testid':isWeekly?`agy-quota-panel-weekly-row-${gIdx}`:undefined},h('span',null,t(isWeekly?'周限额':'5 小时限额')),h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},h('span',{className:'font-medium tabular-nums'},fraction==null?'-':`${(fraction*100).toFixed(1)}%`),renderBurnTrigger(burnKey,activeBurnPayload,`agy-quota-burn-trigger-active-${gIdx}-${bIdx}`))),activePace?h('div',{className:'pt-bar-wrap','data-pt-tip':tickTip},barNode,h('span',{className:'pt-bar-tick','data-testid':'agy-quota-pace-tick','data-expected-percent':String(expectedPct),'data-pt-tip':tickTip,'aria-hidden':true,style:{left:`${tickPos}%`}})):barNode,h('div',{className:'pt-row'},h('span',{className:'pt-estimate'},h(Tip,{label:estimate?.estimateTokens==null?text('按本周期消耗推算100%的额度（消耗满 1% 后显示）','Estimated 100% quota from current cycle usage (shown after 1% use)'):text(`按本周期消耗推算100%的额度：${n(estimate.estimateTokens)} Token`,`Estimated 100% quota from current cycle usage: ${n(estimate.estimateTokens)} tokens`)},h('span',{className:'inline-flex items-center gap-1'},icon('token',14),n(estimate?.estimateTokens))),h(Tip,{label:estimate?.estimateUsd==null?text('按本周期消耗推算100%的额度（消耗满 1% 后显示）','Estimated 100% quota from current cycle usage (shown after 1% use)'):text(`按本周期消耗推算100%的额度：${money(estimate.estimateUsd)}`,`Estimated 100% quota from current cycle usage: ${money(estimate.estimateUsd)}`)},h('span',{className:'inline-flex items-center gap-1'},icon('payments',14),estimate?.estimateUsd==null?'-':money(estimate.estimateUsd)))),h('span',{className:'pt-muted'},reset?new Date(reset).toLocaleString(env.options().language,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'')));})));}),
        standaloneOfflineSnapshots.length>0&&h('section',{className:'pt-stack pt-offline-snaps',style:{gap:10},'data-testid':'agy-offline-quota-snapshots'},
          h('div',{className:'pt-row'},
            h('h2',{className:'pt-section-title'},text('本地离线额度记录','Local offline quota snapshots')),
            h('span',{className:'pt-muted'},text('仅本机被动观测，不发起联网请求','Passive local observations only; zero extra requests'))),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          h('div',{className:'pt-acct-cards'},...standaloneOfflineSnapshots.map(snap=>{
            const summary=H?H.summarizeAccountQuota({email:snap.email,groups:snap.groups,syncedAtMs:snap.observedAt},now,{isActive:false,syncedAtMs:snap.observedAt}):{groups:[]};
            const visibleSnapGroups=filterVisibleQuotaGroups(summary.groups,hideClaude,H);
            return h('article',{key:snap.email,className:'pt-card pt-acct-card','data-testid':`agy-offline-snapshot-${snap.email}`},
              h('div',{className:'pt-acct-card-body'},
                h('div',{className:'pt-acct-card-head-row'},
                  h('div',{style:{minWidth:0,flex:1}},
                    h('strong',{style:{fontSize:13.5,fontWeight:'var(--agy-fw-medium,500)'}},privacyMode?(maskAccountEmail(snap.email).split('@')[0]||'***'):snap.email.split('@')[0]),
                    h('div',{className:'pt-muted pt-label',style:{marginTop:2}},shownAccountEmail(snap.email,privacyMode))),
                  h('div',{style:{display:'inline-flex',alignItems:'center',gap:4,flexShrink:0}},
                    snap.observedAt&&h('span',{className:'pt-quota-obs-tag','data-testid':`agy-offline-observed-${snap.email}`},
                      H?.formatRelativeTime?`${text('观测于 ','Observed ')}${H.formatRelativeTime(snap.observedAt,now,lang)}`:''),
                    h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:text('移除这条本机记录','Remove this local record'),'aria-label':text('移除这条本机记录','Remove this local record'),'data-testid':`agy-remove-offline-snapshot-${snap.email}`,onClick:()=>{void doRemoveSnapshot(snap.email);}},icon('delete',15)))),
                visibleSnapGroups.length>0&&h('div',{className:'pt-acct-card-quotas','data-cols':visibleSnapGroups.length===1?'1':undefined},...visibleSnapGroups.map(group=>h('div',{key:group.key,className:'pt-acct-bucket-box'},
                  h('div',{style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4}},shortGroupName(group)),
                  h('div',{className:'pt-acct-bucket-items'},...group.buckets.map(b=>{
                    const rawPct=b.rawFraction==null?null:`${(b.rawFraction*100).toFixed(1)}%`;
                    const resetLabel=b.isReset?'':H.formatResetCountdown(b.resetTimeMs,now,lang);
                    const burnKey=`offline:${snap.email}:${b.bucketId}`;
                    const burnPayload={groupLabel:shortGroupName(group),window:b.window,observedFraction:b.rawFraction,observedAtMs:snap.observedAt,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:b.tone,points:resolveBurnPoints(snap.email,b.bucketId,b.rawFraction,snap.observedAt,b.resetTimeMs,Boolean(b.isReset))};
                    return h('div',{key:b.bucketId,className:'pt-acct-bucket-item','data-estimated':b.isReset?'true':undefined},
                      h('div',{className:'pt-row',style:{fontSize:12}},
                        h('span',{className:'pt-muted'},t(b.window==='weekly'?'周限额':'5 小时限额')),
                        h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},
                          b.isReset
                            ?h(R.Fragment,null,
                                rawPct&&h('span',{className:'pt-muted tabular-nums'},rawPct),
                                h('span',{className:'pt-quota-reset-badge','data-testid':'agy-quota-likely-reset'},text('预计已重置','Likely reset')))
                            :h('span',{className:'tabular-nums font-medium'},rawPct??'-'),
                          renderBurnTrigger(burnKey,burnPayload,`agy-quota-burn-trigger-offline-${snap.email}-${b.bucketId}`,true))),
                      h('div',{className:'pt-bar','data-likely-reset':b.isReset?'true':undefined,style:{height:5}},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,b.rawFraction??0))*100}%`,background:bucketToneColor(b.tone)}})),
                      resetLabel&&h('div',{className:'pt-muted'},resetLabel));
                  })))))));
          }))),
        H&&opts.multiAccount&&sshReadOnly&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-accounts-ssh-notice'},icon('info',15,{style:{flexShrink:0,marginTop:2,color:'var(--primary)'}}),h('span',null,store?.vaultReason||text('当前 SSH 远端主机不支持文件型凭据切换，上方仅展示当前远端登录账号的实时额度。','Remote multi-account switching is unavailable on this SSH host; only the active remote account quota is shown above.'))),
        H&&opts.multiAccount&&!sshReadOnly&&h('section',{className:'pt-stack',style:{gap:12},'data-testid':'agy-accounts-overview'},
          h('div',{className:'pt-row',style:{minHeight:34}},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,flexWrap:'wrap'}},
              h('h2',{className:'pt-section-title'},text(`账号管理与切换 (${accounts.length})`,`Accounts (${accounts.length})`)),
              isRemoteSsh&&h('span',{className:'pt-acct-pill','data-tone':'active','data-testid':'agy-accounts-ssh-badge'},sshHost?`SSH: ${sshHost}`:'SSH')),
            h('div',{className:'pt-toolbar'},
              h('div',{className:'pt-acct-autoswitch','data-pt-tip':autoSwitchTip,'data-testid':'agy-autoswitch-control'},
                icon('bolt',14,{style:{color:opts.autoSwitchAccount?'var(--primary)':'var(--muted-foreground)'}}),
                h('span',null,text('耗尽自动切号','Auto switch')),
                h(XP,{checked:!!opts.autoSwitchAccount,onCheckedChange:val=>{void env.change?.({autoSwitchAccount:val});},'aria-label':text('耗尽自动切号','Auto switch on quota limit'),'data-testid':'agy-autoswitch-toggle'})),
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-add-account',onClick:()=>{setError('');setAddOpen(true);}},icon('add',15),h('span',null,text('添加账号','Add account'))))),
          store?.vaultSupported===false&&store?.vaultReason&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-vault-unsupported'},icon('warning',15,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,store.vaultReason)),
          store?.vaultSupported!==false&&!store?.switchPending&&mismatch&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-credential-mismatch'},icon('warning',15,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,credentialMismatchBannerText(store,mismatch))),
          notice&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-switch-manual-restart'},icon('info',15,{style:{flexShrink:0,marginTop:2,color:'var(--primary)'}}),h('span',null,notice)),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          accounts.length>0&&h('div',{className:'pt-acct-toolbar'},
            h('div',{className:'pt-search',style:{minWidth:140,flex:'1 1 160px'}},icon('search',14,{'aria-hidden':true}),h('input',{type:'search',value:query,style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},'aria-label':text('搜索账号、邮箱或备注…','Search accounts...'),placeholder:text('搜索账号、邮箱或备注…','Search accounts...'),onChange:e=>setQuery(e.target.value),'data-testid':'agy-account-search'})),
            h(Tabs,{value:tierFilter,onChange:setTierFilter,testId:'agy-account-tier-tabs',items:tierItems}),
            h('button',{
              type:'button',
              className:'pt-acct-gemini-btn',
              'aria-pressed':hideClaude,
              'aria-label':text('仅 Gemini','Gemini only'),
              'data-testid':'agy-hide-claude-quota-toggle',
              'data-pt-tip':hideClaude
                ?text('仅显示 Gemini（点击恢复显示全部模型额度）','Gemini only active (click to show all quotas)')
                :text('隐藏 Claude / GPT 额度条，同时展示 Gemini 5H 与周额度','Hide Claude / GPT quota and show Gemini 5H + weekly together'),
              onClick:()=>{void env.change?.({hideClaudeQuota:!hideClaude});}
            },h(GeminiSparkleIcon,{size:16})),
            renderPrivacyToggle('agy-account-privacy-toggle'),
            h('div',{className:'pt-acct-icon-seg','data-testid':'agy-account-view-toggle'},
              h('button',{type:'button',className:'pt-acct-icon-btn','aria-label':text('列表视图','List view'),'aria-pressed':viewMode==='list','data-testid':'agy-view-list',onClick:()=>{void env.change?.({accountViewMode:'list'});}},h(ListViewIcon)),
              h('button',{type:'button',className:'pt-acct-icon-btn','aria-label':text('卡片视图','Card view'),'aria-pressed':viewMode==='card','data-testid':'agy-view-card',onClick:()=>{void env.change?.({accountViewMode:'card'});}},h(CardViewIcon)))),
          accounts.length===0
            ?h('div',{className:'pt-card p-6 text-center pt-muted'},text('正在同步当前登录账号，你也可以点击右上角「添加账号」登录更多 Google 账号。','Waiting for your current account to sync. To sign in to a different Google account, click "Add account".'))
            :viewMode==='list'
              ?h('div',{className:'pt-card pt-table-wrap'},
                  h('table',{className:'pt-acct-table','data-testid':'agy-accounts-table'},
                    h('colgroup',null,
                      canReorder&&h('col',{style:{width:24}}),
                      h('col',null),
                      h('col',{style:{width:214}}),
                      h('col',{style:{width:76}}),
                      h('col',{style:{width:186}})),
                    h('thead',null,h('tr',null,
                      canReorder&&h('th',{style:{padding:'9px 2px'}}),
                      h('th',null,text('账号','Account')),
                      h('th',null,quotaHeader),
                      h('th',null,text('最后使用','Last used')),
                      h('th',{style:{textAlign:'right'}},text('操作','Actions')))),
                    h('tbody',null,...filtered.map(acct=>{
                      const isActive=acct===activeAcct,{account:effectiveAcct,observedAtMs}=fuseOfflineAccount(acct,isActive),summary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:observedAtMs}),editing=editingId===acct.id,lu=formatLastUsed(acct.lastUsedAtMs||observedAtMs),needsRelogin=(!isActive||canReselect)&&acct.hasCredential===false;
                      return h('tr',{
                        key:acct.id,
                        draggable:canReorder,
                        onDragStart:()=>{if(canReorder)setDragId(acct.id);},
                        onDragOver:e=>{if(canReorder&&dragId&&dragId!==acct.id){e.preventDefault();setDragOverId(acct.id);}},
                        onDragLeave:()=>{if(dragOverId===acct.id)setDragOverId('');},
                        onDrop:e=>{e.preventDefault();void doDrop(acct.id);},
                        onDragEnd:()=>{setDragId('');setDragOverId('');},
                        'data-active':isActive?'true':undefined,
                        'data-disabled':acct.disabled?'true':undefined,
                        'data-drag-over':dragOverId===acct.id?'true':undefined,
                        'data-testid':`agy-account-row-${acct.id}`
                      },
                        canReorder&&h('td',{style:{padding:'9px 2px',textAlign:'center'}},h('span',{className:'pt-acct-grip','data-pt-tip':text('拖动排序','Drag to reorder')},h(GripIcon))),
                        h('td',null,
                          editing
                            ?h('form',{className:'pt-acct-edit-form',onSubmit:e=>{e.preventDefault();void doRename(acct.id);}},
                                h('input',{className:'pt-acct-input','data-inline':'true',type:'text',maxLength:40,placeholder:text('输入账号备注','Account alias'),value:editingAlias,onChange:e=>setEditingAlias(e.target.value),'data-testid':`agy-alias-input-${acct.id}`}),
                                h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,className:'pt-acct-edit-btn'},t('保存')),
                                h(Uy,{variant:'ghost',size:'sm',type:'button',className:'pt-acct-edit-btn',onClick:()=>setEditingId('')},t('取消')))
                            :h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0}},
                                h(AccountAvatar,{account:effectiveAcct,size:'sm'}),
                                h('div',{style:{minWidth:0,flex:1}},
                                  h('div',{className:'pt-acct-cell-primary'},
                                    h('span',{className:'pt-acct-cell-name','data-pt-tip':privacyMode?undefined:displayAccountName(effectiveAcct,false)},displayAccountName(effectiveAcct,privacyMode)),
                                    h('span',{className:'pt-muted pt-acct-cell-email','data-pt-tip':privacyMode?undefined:acct.email},shownAccountEmail(acct.email,privacyMode))),
                                  h('div',{className:'pt-acct-cell-badges'},
                                    h(PlanMiniBadge,{tier:effectiveAcct.tier}),
                                    h(AliasTag,{alias:acct.alias}),
                                    renderNoteControl(acct),
                                    isActive&&h('span',{className:'pt-acct-pill','data-tone':'active'},mismatch?text('窗口账号','Window account'):text('当前生效','Active')),
                                    needsRelogin&&h('span',{className:'pt-acct-pill','data-tone':'warning'},text('需重新登录','Re-login required')),
                                    acct.disabled&&h('span',{className:'pt-acct-pill','data-tone':'critical'},text('已禁用','Disabled')))))),
                        h('td',null,acct.disabled
                          ?h('div',{className:'pt-acct-quota-chip',style:{justifyContent:'center',color:'var(--muted-foreground)'}},icon('block',13),h('span',null,text('账号已禁用','Account disabled')))
                          :h('div',{className:'pt-acct-quota-chips'},...buildAccountQuotaSlots(summary.groups,{winMode,hideClaude,H}).map(slot=>{
                              const {key:slotKey,group,bucket:b,dualWindow}=slot;
                              const pct=b?.effectiveFraction==null?null:Math.round(b.effectiveFraction*100);
                              const cd=b&&!b.isReset?H.formatCompactCountdown(b.resetTimeMs,now):'';
                              const mismatchWin=b&&b.window!==winMode;
                              const effectiveWin=dualWindow?(b?.window||winMode):winMode;
                              const hint=groupQuotaHint(group,b,effectiveWin);
                              const burnKey=b?`list:${acct.id}:${b.bucketId}`:'';
                              const burnTestId=`agy-quota-burn-trigger-list-${acct.id}-${dualWindow?`${group.key}-${b?.window||'5h'}`:group.key}`;
                              const burnPayload=b?{groupLabel:shortGroupName(group),window:b.window,observedFraction:b.rawFraction,observedAtMs,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:hint.displayTone,points:resolveBurnPoints(acct.email,b.bucketId,b.rawFraction,observedAtMs,b.resetTimeMs,Boolean(b.isReset))}:null;
                              return h('div',{key:slotKey,className:'pt-acct-quota-chip','data-tone':hint.displayTone,'data-estimated':b?.isReset?'true':undefined,'data-weekly-risk':hint.weeklyTight?hint.displayTone:undefined,'data-pt-tip':hint.tip},
                                h('span',{className:'pt-acct-chip-fill',style:{width:`${pct??0}%`}}),
                                h('span',{className:'pt-acct-chip-label'},shortGroupName(group),(dualWindow||mismatchWin)&&b&&h('span',{className:'pt-acct-win-tag'},b.window==='weekly'?text('周','7d'):'5h')),
                                h('span',{className:'pt-acct-chip-meta'},hint.weeklyPct!=null?h('span',{className:'pt-muted'},text(`周 ${hint.weeklyPct}%`,`7d ${hint.weeklyPct}%`)):(cd&&h('span',{className:'pt-muted'},cd)),h('strong',{className:'tabular-nums'},pct==null?'-':`${b?.isReset?'≈':''}${pct}%`),burnPayload&&renderBurnTrigger(burnKey,burnPayload,burnTestId,true)));
                            }))),
                        h('td',null,isActive?h('div',{className:'pt-muted'},mismatch?text('窗口账号','Window account'):text('当前使用','Active'),mismatch&&observedAtMs&&h('div',{style:{fontSize:11}},text('更新于 ','Updated ')+H.formatRelativeTime(observedAtMs,now,lang))):lu==='-'?'-':h('div',null,h('div',null,lu.date),h('div',{className:'pt-muted',style:{fontSize:11}},lu.clock))),
                        h('td',{style:{textAlign:'right'}},h('div',{style:{display:'inline-flex',alignItems:'center',gap:1}},
                          switchButton(acct,isActive,needsRelogin),
                          isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy||!!busyAction,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':`agy-refresh-quota-${acct.id}`,onClick:()=>{void doRefreshQuotas(acct.id);}},icon('refresh',14,{className:busyAction===`quota:${acct.id}`?'animate-spin':''})),
                          h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:text('编辑备注','Edit alias'),'aria-label':text('备注','Alias'),'data-testid':`agy-rename-account-${acct.id}`,onClick:()=>{setEditingNoteId('');setEditingId(acct.id);setEditingAlias(acct.alias||'');}},icon('edit',15)),
                          !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:acct.disabled?text('启用账号','Enable account'):text('禁用账号','Disable account'),'aria-label':acct.disabled?text('启用','Enable'):text('禁用','Disable'),'data-testid':`agy-toggle-account-${acct.id}`,onClick:()=>{void doToggleDisabled(acct);}},icon(acct.disabled?'check_circle':'block',15)),
                          !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:t('移除'),'aria-label':t('移除'),'data-testid':`agy-remove-account-${acct.id}`,onClick:()=>{void doRemove(acct.id);}},icon('delete',15)))));
                    }))),
                  !filtered.length&&h('div',{className:'p-6 text-center pt-muted'},text('没有匹配的账号','No matching accounts')))
              :h('div',{className:'pt-acct-cards','data-testid':'agy-accounts-cards'},
                  ...filtered.map(acct=>{
                    const isActive=acct===activeAcct,{account:effectiveAcct,observedAtMs}=fuseOfflineAccount(acct,isActive),summary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:observedAtMs}),visibleCardGroups=filterVisibleQuotaGroups(summary.groups,hideClaude,H),editing=editingId===acct.id,needsRelogin=(!isActive||canReselect)&&acct.hasCredential===false;
                    return h('article',{
                      key:acct.id,
                      draggable:canReorder,
                      onDragStart:()=>{if(canReorder)setDragId(acct.id);},
                      onDragOver:e=>{if(canReorder&&dragId&&dragId!==acct.id){e.preventDefault();setDragOverId(acct.id);}},
                      onDragLeave:()=>{if(dragOverId===acct.id)setDragOverId('');},
                      onDrop:e=>{e.preventDefault();void doDrop(acct.id);},
                      onDragEnd:()=>{setDragId('');setDragOverId('');},
                      className:'pt-card pt-acct-card',
                      'data-active':isActive?'true':undefined,
                      'data-disabled':acct.disabled?'true':undefined,
                      'data-drag-over':dragOverId===acct.id?'true':undefined,
                      'data-testid':`agy-account-card-${acct.id}`
                    },
                      h('div',{className:'pt-acct-card-body'},
                        h('div',{className:'pt-acct-card-head-row'},
                          h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0,flex:1}},
                            canReorder&&h('span',{className:'pt-acct-grip','data-pt-tip':text('拖动排序','Drag to reorder')},h(GripIcon)),
                            h(AccountAvatar,{account:effectiveAcct,size:'lg'}),
                            editing
                              ?h('form',{className:'pt-acct-edit-form',onSubmit:e=>{e.preventDefault();void doRename(acct.id);}},
                                  h('input',{className:'pt-acct-input','data-inline':'true',type:'text',maxLength:40,placeholder:text('输入账号备注','Account alias'),value:editingAlias,onChange:e=>setEditingAlias(e.target.value),'data-testid':`agy-alias-input-${acct.id}`}),
                                  h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,className:'pt-acct-edit-btn'},t('保存')),
                                  h(Uy,{variant:'ghost',size:'sm',type:'button',className:'pt-acct-edit-btn',onClick:()=>setEditingId('')},t('取消')))
                              :h('div',{style:{minWidth:0,flex:1}},
                                  h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap',minWidth:0}},
                                    h('strong',{style:{fontSize:14,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4,flexShrink:0}},displayAccountName(effectiveAcct,privacyMode)),
                                    h(PlanMiniBadge,{tier:effectiveAcct.tier}),
                                    h(AliasTag,{alias:acct.alias}),
                                    renderNoteControl(acct),
                                    isActive&&h('span',{className:'pt-acct-pill','data-tone':'active'},mismatch?text('窗口账号','Window account'):text('当前使用','Active')),
                                    needsRelogin&&h('span',{className:'pt-acct-pill','data-tone':'warning'},text('需重新登录','Re-login required')),
                                    acct.disabled&&h('span',{className:'pt-acct-pill','data-tone':'critical'},text('已禁用','Disabled'))),
                                  h('div',{className:'pt-muted pt-label',style:{marginTop:2}},shownAccountEmail(acct.email,privacyMode)))),
                          !editing&&h('div',{style:{display:'flex',alignItems:'center',gap:2,flexShrink:0}},
                            switchButton(acct,isActive,needsRelogin),
                            isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy||!!busyAction,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':`agy-refresh-quota-${acct.id}`,onClick:()=>{void doRefreshQuotas(acct.id);}},icon('refresh',15,{className:busyAction===`quota:${acct.id}`?'animate-spin':''})),
                            h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:text('编辑备注','Edit alias'),'aria-label':text('备注','Alias'),'data-testid':`agy-rename-account-${acct.id}`,onClick:()=>{setEditingNoteId('');setEditingId(acct.id);setEditingAlias(acct.alias||'');}},icon('edit',15)),
                            !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:acct.disabled?text('启用账号','Enable account'):text('禁用账号','Disable account'),'aria-label':acct.disabled?text('启用','Enable'):text('禁用','Disable'),'data-testid':`agy-toggle-account-${acct.id}`,onClick:()=>{void doToggleDisabled(acct);}},icon(acct.disabled?'check_circle':'block',15)),
                            !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:t('移除'),'aria-label':t('移除'),'data-testid':`agy-remove-account-${acct.id}`,onClick:()=>{void doRemove(acct.id);}},icon('delete',15)))),
                        visibleCardGroups.length>0&&h('div',{className:'pt-acct-card-quotas','data-cols':visibleCardGroups.length===1?'1':undefined},...visibleCardGroups.map(group=>h('div',{key:group.key,className:'pt-acct-bucket-box'},
                          h('div',{style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4}},shortGroupName(group)),
                          h('div',{className:'pt-acct-bucket-items'},...group.buckets.map(b=>{
                            const observedFrac=b.rawFraction;
                            const pct=observedFrac==null?null:`${(observedFrac*100).toFixed(1)}%`;
                            const resetLabel=b.isReset?'':H.formatResetCountdown(b.resetTimeMs,now,lang);
                            const tip=b.isReset?text('按上次记录的重置窗口本地推算（非实时）','Local estimate based on the last recorded reset window. Not updated in real time.'):undefined;
                            const burnKey=`card:${acct.id}:${b.bucketId}`;
                            const burnPayload={groupLabel:shortGroupName(group),window:b.window,observedFraction:observedFrac,observedAtMs,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:b.tone,points:resolveBurnPoints(acct.email,b.bucketId,observedFrac,observedAtMs,b.resetTimeMs,Boolean(b.isReset))};
                            return h('div',{key:b.bucketId,className:'pt-acct-bucket-item','data-pt-tip':tip,'data-estimated':b.isReset?'true':undefined},
                              h('div',{className:'pt-row',style:{fontSize:12}},
                                h('span',{className:'pt-muted'},t(b.window==='weekly'?'周限额':'5 小时限额')),
                                h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},
                                  b.isReset
                                    ?h(R.Fragment,null,
                                        pct&&h('span',{className:'pt-muted tabular-nums'},pct),
                                        h('span',{className:'pt-quota-reset-badge','data-testid':'agy-quota-likely-reset'},text('预计已重置','Likely reset')))
                                    :h('span',{className:'tabular-nums font-medium'},pct??'-'),
                                  renderBurnTrigger(burnKey,burnPayload,`agy-quota-burn-trigger-${acct.id}-${b.bucketId}`,true))),
                              h('div',{className:'pt-bar','data-likely-reset':b.isReset?'true':undefined,style:{height:5}},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,observedFrac??0))*100}%`,background:bucketToneColor(b.tone)}})),
                              resetLabel&&h('div',{className:'pt-muted'},resetLabel));
                          }))))),
                        (!isActive||mismatch)&&observedAtMs&&h('div',{className:'pt-row pt-muted'},
                          h('span',{'data-testid':`agy-account-observed-${acct.id}`},`${text('更新于 ','Updated ')}${H.formatRelativeTime(observedAtMs,now,lang)}`))));
                  }),
                  !filtered.length&&h('div',{className:'pt-card p-6 text-center pt-muted'},text('没有匹配的账号','No matching accounts')))),
        h(SwitchConfirmModal,{target:switchTarget,active:activeAcct,useCurrentAccount:canReselect,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onConfirm:()=>{void doSwitch();},onCancel:()=>{setSwitchTarget(null);setError('');}}),
        h(AddAccountModal,{open:addOpen,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onSubmit:alias=>{void doAdd(alias);},onClose:()=>{setAddOpen(false);setError('');}}));
    }
    function Pricing({dashboard}){
      const [busy,setBusy]=R.useState(false),[error,setError]=R.useState('');
      const catalog=env.capabilities()?.models||[],models=new Map();
      for(const config of catalog){const {id,effort}=D.modelIdentity(config.modelId||config.label);if(!models.has(id))models.set(id,new Set());if(effort)models.get(id).add(effort);}
      const pricingInfo=dashboard?.pricing||{};
      const rates=pricingInfo.rates||[];
      const pricingMode=activePricingMode(dashboard);
      const cur=activeCurrency();
      const formatUnitRate=val=>val==null?'-':(cur==='USD'?`$${val}`:money(val));
      const today=new Date().toISOString().slice(0,10);
      const canonRateModel=m=>String(m||'').replace(/^gemini-4-(?=[a-z])/,'gemini-');
      const findRate=id=>rates.find(r=>r.model===id)||rates.find(r=>canonRateModel(r.model)===canonRateModel(id));
      const rateModels=rates.map(r=>canonRateModel(r.model));
      const all=models.size>0
        ?[...new Set([...rateModels.filter(id=>models.has(id)),...models.keys()])]
        :[...new Set(rateModels)];
      const hasActivePromo=all.some(id=>{const r=findRate(id);return Boolean(r?.until&&r?.next&&today<r.until);});
      const refresh=async()=>{setBusy(true);setError('');try{await env.request('pricing.refresh');await Promise.all([env.refreshState?.(),env.loadDashboard(true,{refreshQuota:false})]);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const switchMode=next=>{if(next===pricingMode)return;void env.change?.({pricingMode:next});};
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-row pt-muted'},
          h('span',{'data-testid':'agy-price-unit-label'},text(`每百万 Token 单价 (${cur})`,`Price per 1M tokens (${cur})`)),
          h('div',{className:'pt-price-controls'},
            hasActivePromo&&h('div',{className:'pt-price-mode',role:'group','aria-label':text('费用估算口径','Cost estimation basis'),'data-testid':'agy-pricing-mode'},
              h('button',{type:'button',className:'pt-price-mode-btn','aria-pressed':pricingMode==='standard','data-testid':'agy-pricing-mode-standard',onClick:()=>switchMode('standard')},text('正式标准价','Standard')),
              h('button',{type:'button',className:'pt-price-mode-btn','aria-pressed':pricingMode==='promo','data-testid':'agy-pricing-mode-promo',onClick:()=>switchMode('promo')},text('含 API 优惠','API promo'))),
            h(Uy,{variant:'secondary',size:'sm',onClick:()=>{void refresh();},disabled:busy,'data-testid':'agy-price-refresh'},text(busy?'正在拉取…':'重新拉取价格',busy?'Fetching…':'Fetch prices again')))),
        error&&h('div',{role:'alert'},error),
        h('div',{className:'pt-card pt-table-wrap'},
          h('table',{className:'pt-table pt-pricing','data-testid':'agy-price-table'},
            h('thead',null,h('tr',null,...['模型','输入','输出','缓存读取',text('缓存写入','Cache write'),''].map((label,index)=>h('th',{key:index,className:index?'numeric':''},t(label))))),
            h('tbody',null,...all.map(id=>{
              const rate=findRate(id);
              const hasScheduled=Boolean(rate?.until&&rate?.next);
              const promoActive=Boolean(hasScheduled&&today<rate.until);
              const active=hasScheduled?(pricingMode==='standard'?rate.next:(today>=rate.until?rate.next:rate)):rate;
              const through=promoActive?promoThroughDate(rate.until):'';
              const efforts=[...(models.get(id)||[])].sort((a,b)=>['minimal','low','medium','high','xhigh','max','persistent'].indexOf(a)-['minimal','low','medium','high','xhigh','max','persistent'].indexOf(b));
              const isOrchestrator=!active&&/orchestrator/i.test(id);
              const promoTagText=text(`API 优惠至 ${through}`,`API promo thru ${through}`);
              const showPromoTag=promoActive&&pricingMode==='promo';
              const promoTagTip=showPromoTag?text(`${rate.until} 起恢复正式标准价（输入 ${formatUnitRate(rate.next.input)} / 输出 ${formatUnitRate(rate.next.output)}）`,`Standard list pricing (${formatUnitRate(rate.next.input)} in / ${formatUnitRate(rate.next.output)} out) starts ${rate.until}`):undefined;
              return h('tr',{key:id,'data-model':id},
                h('td',null,
                  h('div',{className:'pt-price-model'},modelDisplay(id)),
                  (efforts.length>0||showPromoTag)&&h('div',{className:'pt-efforts'},
                    ...efforts.map(effort=>h('span',{key:effort,className:'pt-effort','data-pt-tip':text('思考深度','Reasoning effort')},({low:'Low',medium:'Medium',high:'High',xhigh:'XHigh',max:'Max',minimal:'Minimal',persistent:'Persistent',thinking:'Thinking'})[effort]||effort)),
                    showPromoTag&&h('span',{className:'pt-price-promo-tag','data-active':'true','data-testid':'agy-price-promo-tag','data-pt-tip':promoTagTip},promoTagText))),
                isOrchestrator
                  ?h('td',{colSpan:5,className:'numeric pt-muted'},text('按实际规划 / 执行模型计价','Priced by underlying planner / execution model'))
                  :h(R.Fragment,null,
                    ...[active?.input,active?.output,active?.cache,active?.cacheWrite].map((value,index)=>h('td',{key:index,className:'numeric','data-pt-tip':index===3&&active?.cacheWriteTtl?text('5 分钟缓存写入','5-minute cache write'):undefined},formatUnitRate(value))),
                    h('td',{className:'numeric'},rate?.source&&h('a',{href:rate.source,target:'_blank',rel:'noopener noreferrer','aria-label':t('官方价格'),className:'text-muted-foreground hover:text-foreground'},icon('open_in_new')))));
            })))));
    }
    function About(){
      useData();
      const opts=env.options?.()||{};
      const channel=opts.updateChannel==='beta'?'beta':'stable';
      const notice=env.updateNotice?.()||null;
      const noticeForChannel=notice&&(!notice.channel||notice.channel===channel)?notice:null;
      const project=env.project||{name:'Agy Powertools'},[busy,setBusy]=R.useState(false),[result,setResult]=R.useState(()=>noticeForChannel?.status==='available'?noticeForChannel:null),[resultChannel,setResultChannel]=R.useState(channel),[installState,setInstallState]=R.useState(()=>env.updateInstallState?.()||{status:'idle'}),[refreshHint,setRefreshHint]=R.useState('');
      const [notesExpanded]=R.useState(()=>Boolean(env.consumeExpandUpdateNotes?.()));
      const [localizedMap,setLocalizedMap]=R.useState({});
      const resultForChannel=result&&result.status!=='idle'&&resultChannel===channel&&(!result.channel||result.channel===channel)?result:null;
      const effectiveResult=resultForChannel||(noticeForChannel?.status==='available'?noticeForChannel:null);
      const effectiveChannel=effectiveResult?.channel||channel;
      const lang=opts.language||'en';
      const localizedKey=effectiveResult?.version?`${effectiveChannel}:${effectiveResult.version}:${lang}`:'';
      const updating=['preparing','downloading','verifying','installing'].includes(installState.status);
      const poll=async()=>{try{const next=await env.request('update.status');if(next&&typeof next==='object'&&next.status)setInstallState(next);}catch{}};
      R.useEffect(()=>{void poll();},[]);
      R.useEffect(()=>{
        if(!env.consumeScrollToAbout?.())return;
        const timer=setTimeout(()=>{
          const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          document.querySelector?.('[data-testid="agy-setting-row-project"]')?.scrollIntoView?.({behavior:reduced?'instant':'smooth',block:'center'});
        },60);
        return()=>clearTimeout(timer);
      },[]);
      R.useEffect(()=>{if(!updating||installState.submitting)return;const timer=setInterval(()=>{void poll();},1000);return()=>clearInterval(timer);},[updating,installState.submitting]);
      R.useEffect(()=>{
        const ver=effectiveResult?.status==='available'?String(effectiveResult.version||'').trim():'';
        if(!ver||!lang||lang==='zh-CN'||lang==='en')return;
        const key=`${effectiveChannel}:${ver}:${lang}`;
        if(effectiveResult?.localizedNotes?.[lang]||Object.hasOwn(localizedMap,key))return;
        let cancelled=false;
        Promise.resolve(env.request('update.localizeNotes',{version:ver,language:lang}))
          .then(res=>{
            if(cancelled)return;
            setLocalizedMap(prev=>({...prev,[key]:typeof res?.notes==='string'?res.notes:''}));
          })
          .catch(()=>{});
        return()=>{cancelled=true;};
      },[effectiveResult?.status,effectiveResult?.version,effectiveChannel,lang,Boolean(effectiveResult?.localizedNotes?.[lang])]);
      const selectReleaseNotesForLanguage=(raw,language)=>{
        const src=String(raw||'').replace(/\r\n?/g,'\n').trim();
        if(!src)return '';
        if(!/^##\s+中文更新说明\s*$/im.test(src)||!/^##\s+English Release Notes\s*$/im.test(src))return src;
        const lines=src.split('\n');
        const zh=[],en=[];
        let cur='';
        for(const line of lines){
          const trimmed=line.trim();
          if(/^##\s+中文更新说明\s*$/i.test(trimmed)){cur='zh';zh.push(trimmed);continue;}
          if(/^##\s+English Release Notes\s*$/i.test(trimmed)){cur='en';en.push(trimmed);continue;}
          if(/^##\s+/.test(trimmed)){cur='';continue;}
          if(cur==='zh')zh.push(line);
          else if(cur==='en')en.push(line);
        }
        const clean=arr=>{
          const copy=[...arr];
          while(copy.length&&(!copy[copy.length-1].trim()||/^---+$/.test(copy[copy.length-1].trim())))copy.pop();
          return copy.join('\n').trim();
        };
        const zhText=clean(zh),enText=clean(en);
        if(language==='zh-CN'&&zhText)return zhText;
        if(language==='zh-TW'&&zhText)return toTw(zhText);
        return enText||src;
      };
      const displayNotes=effectiveResult?.status==='available'
        ?(effectiveResult?.localizedNotes?.[lang]||localizedMap[localizedKey]||selectReleaseNotesForLanguage(effectiveResult?.notes||'',lang))
        :'';
      const validUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
      const renderInlineMd=(src,prefix)=>{
        const nodes=[];
        const re=/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
        let last=0,match,i=0;
        while((match=re.exec(src))){
          if(match.index>last)nodes.push(src.slice(last,match.index));
          if(match[1]!=null)nodes.push(h('code',{key:`${prefix}-c${i++}`},match[1]));
          else if(match[2]!=null)nodes.push(h('strong',{key:`${prefix}-b${i++}`},...renderInlineMd(match[2],`${prefix}-b${i}`)));
          else if(match[3]!=null){
            const href=match[4];
            if(validUrl(href))nodes.push(h('a',{key:`${prefix}-a${i++}`,href,target:'_blank',rel:'noopener noreferrer'},match[3]));
            else nodes.push(match[3]);
          }
          last=re.lastIndex;
        }
        if(last<src.length)nodes.push(src.slice(last));
        return nodes.length?nodes:[src];
      };
      const renderReleaseNotes=raw=>{
        const lines=String(raw||'').replace(/\r\n?/g,'\n').split('\n');
        const blocks=[];
        let listType=null,items=[],bIdx=0;
        const flushList=()=>{
          if(!listType||!items.length)return;
          const liEls=items.map((item,idx)=>h('li',{key:`li-${bIdx}-${idx}`},
            ...renderInlineMd(item.text,`li-${bIdx}-${idx}`),
            item.subs.length>0&&h('ul',{key:`sub-${bIdx}-${idx}`},...item.subs.map((sub,si)=>h('li',{key:`s-${bIdx}-${idx}-${si}`},...renderInlineMd(sub,`s-${bIdx}-${idx}-${si}`))))));
          blocks.push(h(listType,{key:`list-${bIdx++}`},...liEls));
          listType=null;items=[];
        };
        for(const line of lines){
          const trimmed=line.trim();
          if(!trimmed){flushList();continue;}
          if(/^---+$/.test(trimmed)){flushList();blocks.push(h('hr',{key:`hr-${bIdx++}`}));continue;}
          const head=trimmed.match(/^(#{1,4})\s+(.+)$/);
          if(head){
            flushList();
            blocks.push(h(head[1].length<=2?'h4':'h5',{key:`h-${bIdx++}`},...renderInlineMd(head[2],`h-${bIdx}`)));
            continue;
          }
          const ul=line.match(/^(\s*)[-*+]\s+(.+)$/);
          if(ul){
            const indent=ul[1].length;
            if(indent>=2&&listType&&items.length){items[items.length-1].subs.push(ul[2]);continue;}
            if(listType&&listType!=='ul')flushList();
            listType='ul';items.push({text:ul[2],subs:[]});
            continue;
          }
          const ol=line.match(/^(\s*)\d+\.\s+(.+)$/);
          if(ol){
            if(listType&&listType!=='ol')flushList();
            listType='ol';items.push({text:ol[2],subs:[]});
            continue;
          }
          flushList();
          blocks.push(h('p',{key:`p-${bIdx++}`},...renderInlineMd(trimmed,`p-${bIdx}`)));
        }
        flushList();
        return h('div',{className:'pt-release-notes','data-testid':'agy-release-notes-body'},...blocks);
      };
      const isVersionChanged=(reply,err)=>Boolean(reply?.code==='VERSION_CHANGED'||(reply?.status==='failed'&&/版本信息已变化/.test(String(reply?.error||'')))||/版本信息已变化/.test(String(err?.message||'')));
      const isRateLimited=(reply,err)=>Boolean(reply?.code==='RATE_LIMITED'||err?.code==='RATE_LIMITED'||reply?.status==='rate-limited'||/检查次数过多|rate[\s-]*limit/i.test(String(reply?.error||err?.message||'')));
      const check=async({showRefreshedHint=false}={})=>{
        if(busy||updating)return;
        const reqChannel=(env.options?.()?.updateChannel==='beta')?'beta':'stable';
        setBusy(true);setResult(null);setResultChannel(reqChannel);setInstallState({status:'idle'});setRefreshHint('');
        try{
          const next=await env.request('update.check');
          const curChannel=(env.options?.()?.updateChannel==='beta')?'beta':'stable';
          if(curChannel!==reqChannel||(next?.channel&&next.channel!==curChannel))return;
          const resolved=next?.status==='idle'?null:(isRateLimited(next,null)?{...next,status:'rate-limited'}:next);
          setResult(resolved);
          setResultChannel(resolved?.channel||reqChannel);
          if(showRefreshedHint&&next?.status==='available')setRefreshHint(text('已刷新至最新版本，请重新点击更新','Refreshed to latest version; click Update to continue'));
          if(resolved){env.syncUpdateNotice?.(next);env.syncUpdateResult?.(next);}
        }catch(err){
          const curChannel=(env.options?.()?.updateChannel==='beta')?'beta':'stable';
          if(curChannel!==reqChannel)return;
          setResult(isRateLimited(null,err)?{status:'rate-limited'}:{status:'error'});
          setResultChannel(reqChannel);
        }finally{setBusy(false);}
      };
      const install=async()=>{if(updating||busy||!effectiveResult?.canInstall)return;setRefreshHint('');setInstallState({status:'preparing',version:effectiveResult.version,submitting:true});try{const next=await env.request('update.install',{version:effectiveResult.version});if(isVersionChanged(next,null)){if(next?.latest&&typeof next.latest==='object'){const latest=next.latest,latestChannel=latest.channel||channel;if(latest.status==='idle'){setResult(null);setResultChannel(latestChannel);setInstallState({status:'idle'});}else{setResult(latest);setResultChannel(latestChannel);setInstallState({status:'idle'});if(latest.status==='available')setRefreshHint(text('已刷新至最新版本，请重新点击更新','Refreshed to latest version; click Update to continue'));env.syncUpdateNotice?.(latest);env.syncUpdateResult?.(latest);}}else{setInstallState({status:'idle'});await check({showRefreshedHint:true});}return;}setInstallState(next);}catch(err){if(isVersionChanged(null,err)){setInstallState({status:'idle'});await check({showRefreshedHint:true});return;}setInstallState({status:'failed',code:err?.code||'',error:err?.message||''});}};
      const switchChannel=async nextChannel=>{
        const normalized=nextChannel==='beta'?'beta':'stable';
        if(normalized===channel)return;
        setResult(null);
        setResultChannel(normalized);
        setRefreshHint('');
        setLocalizedMap({});
        if(!updating)setInstallState({status:'idle'});
        env.syncUpdateNotice?.(null);
        await env.change?.({updateChannel:normalized});
      };
      const progress={preparing:text('正在准备更新…','Preparing update…'),downloading:text('正在下载…','Downloading…'),verifying:text('正在校验…','Verifying…'),installing:text('正在安装…','Installing…'),completed:text('更新完成','Update installed'),'rolled-back':text('更新失败，已恢复旧版本','Update failed. Previous version restored.'),failed:text('更新失败，请稍后重试','Update failed. Try again later.')};
      const messages={unconfigured:text('尚未配置 GitHub 地址','GitHub URL not configured'),'invalid-config':text('请检查 GitHub 地址','Check the GitHub URL'),'no-release':text('仓库尚未公开或未发布正式版本','Repository unavailable or no stable release'),current:text('已是最新版本','Up to date'),available:text(`发现新版本 v${effectiveResult?.version||''}`,`Version v${effectiveResult?.version||''} available`),'rate-limited':text('检查次数过多，请稍后重试','Too many checks. Try again later.'),'unsupported-release':text('暂不支持此版本信息','Unsupported release information'),error:text('检查失败，请稍后重试','Check failed. Try again later.')};
      const projectName=validUrl(project.githubUrl)?h('a',{href:project.githubUrl,target:'_blank',rel:'noopener noreferrer','data-testid':'agy-project-link','data-pt-tip':text('在 GitHub 查看项目','View project on GitHub'),className:'inline-flex items-center gap-1.5 text-foreground hover:underline rounded-sm focus-visible:outline-2 outline-ring'},project.name,icon('open_in_new',14,{'aria-hidden':true})):h('span',{'data-testid':'agy-project-name'},project.name);
      const labelNode=h('span',{className:'pt-about-head'},
        projectName,
        h('span',{className:'pt-about-ver'},'v',h('span',{'data-testid':'agy-about-version'},env.version)),
        validUrl(project.subscriptionUrl)&&h('a',{href:project.subscriptionUrl,target:'_blank',rel:'noopener noreferrer','data-testid':'agy-subscription-link',className:'pt-about-sub-link'},text('订阅','Subscribe')));
      const compareVer=(a,b)=>{
        const parse=v=>String(v||'').trim().match(/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i);
        const x=parse(a),y=parse(b);
        if(!x||!y)return null;
        for(let i=1;i<=3;i++){const l=Number(x[i]),r=Number(y[i]);if(l!==r)return l>r?1:-1;}
        if(!x[4]&&!y[4])return 0;
        if(!x[4])return 1;
        if(!y[4])return -1;
        const l=x[4].split('.'),r=y[4].split('.');
        for(let i=0;i<Math.max(l.length,r.length);i++){
          if(l[i]===undefined)return -1;
          if(r[i]===undefined)return 1;
          if(l[i]===r[i])continue;
          const ln=/^\d+$/.test(l[i]),rn=/^\d+$/.test(r[i]);
          if(ln&&rn)return Number(l[i])>Number(r[i])?1:-1;
          if(ln!==rn)return ln?-1:1;
          return l[i]>r[i]?1:-1;
        }
        return 0;
      };
      const completedVerCmp=installState.status==='completed'&&Boolean(installState.version)?compareVer(env.version,installState.version):null;
      const staleCompleted=completedVerCmp!==null&&completedVerCmp>=0;
      const effectiveInstall=staleCompleted?{status:'idle'}:installState;
      const hasInstallStatus=effectiveInstall.status!=='idle';
      const showDesc=hasInstallStatus||(effectiveResult&&effectiveResult.status!=='current');
      const descTone=effectiveInstall.status==='completed'?'ok':(effectiveInstall.status==='failed'||effectiveInstall.status==='rolled-back'||(effectiveResult&&!['available','current'].includes(effectiveResult.status)))?'error':undefined;
      const installMsg=progress[effectiveInstall.status]||'';
      const installDetail=isRateLimited(effectiveInstall,null)?messages['rate-limited']:((effectiveInstall.status==='failed'||effectiveInstall.status==='rolled-back')&&effectiveInstall.error?`${installMsg} (${effectiveInstall.error})`:installMsg);
      const resultMsg=isRateLimited(effectiveResult,null)?messages['rate-limited']:(messages[effectiveResult?.status]||messages.error);
      const isAvailablePrerelease=Boolean(!hasInstallStatus&&effectiveResult?.status==='available'&&effectiveResult.prerelease);
      const descriptionNode=showDesc?h('span',{className:'pt-about-sub','data-tone':descTone,role:'status','data-testid':hasInstallStatus?'agy-install-status':'agy-update-status'},
        h('span',null,hasInstallStatus?installDetail:(refreshHint&&effectiveResult?.status==='available'?refreshHint:resultMsg)),
        isAvailablePrerelease&&h('span',{className:'pt-about-beta','data-testid':'agy-about-prerelease-badge'},'Beta'),
        !hasInstallStatus&&effectiveResult?.status==='available'&&effectiveResult.canInstall&&validUrl(effectiveResult.releaseUrl)&&h('a',{href:effectiveResult.releaseUrl,target:'_blank',rel:'noopener noreferrer','data-testid':'agy-update-download',className:'pt-about-sub-link'},text('发布页','Release page'),icon('open_in_new',12,{'aria-hidden':true}))):undefined;
      const actionButton=(()=>{
        if(updating){
          return h(Uy,{variant:'primary',size:'sm',disabled:true,'data-testid':'agy-install-update',className:'pt-about-btn'},
            icon('progress_activity',14,{className:'animate-spin','aria-hidden':true}),
            h('span',null,progress[effectiveInstall.status]||text('正在更新…','Updating…')));
        }
        if(effectiveInstall.status==='completed'){
          return h(Uy,{variant:'secondary',size:'sm',disabled:true,'data-testid':'agy-install-update',className:'pt-about-btn pt-about-btn-ok'},
            icon('check_circle',14,{'aria-hidden':true}),
            h('span',null,text('更新完成','Updated')));
        }
        if(effectiveResult?.status==='available'){
          if(effectiveResult.canInstall){
            const retryInstall=effectiveInstall.status==='failed'||effectiveInstall.status==='rolled-back';
            const primaryBtn=h(Uy,{variant:'primary',size:'sm',onClick:()=>{void install();},disabled:busy,'data-testid':'agy-install-update',className:'pt-about-btn'},
              icon(retryInstall?'refresh':'download',14,{'aria-hidden':true}),
              h('span',null,retryInstall?text('重试更新','Retry update'):text(`更新至 v${effectiveResult.version}`,`Update to v${effectiveResult.version}`)));
            if(retryInstall){
              return h(R.Fragment,null,
                h(Uy,{variant:'ghost',size:'sm',onClick:()=>{void check();},disabled:busy,'data-testid':'agy-about-recheck',className:'pt-about-btn'},
                  icon('refresh',14,{'aria-hidden':true}),
                  h('span',null,text('重新检查','Check again'))),
                primaryBtn);
            }
            return primaryBtn;
          }
          return validUrl(effectiveResult.releaseUrl)
            ?h(Uy,{variant:'secondary',size:'sm',asChild:true},h('a',{href:effectiveResult.releaseUrl,target:'_blank',rel:'noopener noreferrer','data-testid':'agy-update-download',className:'pt-about-btn'},h('span',null,text('打开下载页','Open download page')),icon('open_in_new',13,{'aria-hidden':true})))
            :h(Uy,{variant:'secondary',size:'sm',disabled:true,tooltip:text('尚未配置链接','Link not configured'),'data-testid':'agy-update-download',className:'pt-about-btn'},text('打开下载页','Open download page'));
        }
        if(busy){
          return h(Uy,{variant:'secondary',size:'sm',disabled:true,'data-testid':'agy-check-update',className:'pt-about-btn'},
            icon('progress_activity',14,{className:'animate-spin','aria-hidden':true}),
            h('span',null,text('正在检查…','Checking…')));
        }
        if(effectiveResult?.status==='current'){
          return h(Uy,{variant:'secondary',size:'sm',onClick:()=>{void check();},tooltip:text('已是最新版本，点击重新检查','Up to date. Click to check again.'),'data-testid':'agy-check-update',className:'pt-about-btn pt-about-btn-ok'},
            icon('check',14,{'aria-hidden':true}),
            h('span',{'data-testid':'agy-update-status',role:'status'},text('已是最新','Up to date')));
        }
        return h(Uy,{variant:'secondary',size:'sm',onClick:()=>{void check();},'data-testid':'agy-check-update',className:'pt-about-btn'},
          icon('refresh',14,{'aria-hidden':true}),
          h('span',null,effectiveResult||hasInstallStatus?text('重新检查','Check again'):text('检查更新','Check for updates')));
      })();
      const aboutToggle=(key,label,desc)=>h(UP,{
        label,description:desc,descriptionId:`agy-setting-description-${key}`,'data-testid':`agy-setting-row-${key}`,
        rightElement:h(XP,{checked:Boolean(opts[key]),onCheckedChange:value=>{void env.change?.({[key]:value});},'aria-label':label,'aria-describedby':`agy-setting-description-${key}`,'data-testid':`agy-setting-${key}`})
      });
      const updateChannelRow=typeof env.change==='function'&&h(UP,{
        label:text('更新渠道','Update channel'),
        description:text('稳定版仅推送正式发布版本；测试版 (Beta) 可提前体验预发布版本，切回稳定版不会强制降级。','Stable receives official releases only; Beta receives pre-releases early. Switching back to Stable will not downgrade.'),
        descriptionId:'agy-setting-description-updateChannel',
        'data-testid':'agy-setting-row-updateChannel',
        rightElement:h(Select,{
          value:channel,
          onChange:next=>{void switchChannel(next);},
          label:text('更新渠道','Update channel'),
          testId:'agy-update-channel-select',
          disabled:updating,
          items:[
            ['stable',text('稳定版 (Stable)','Stable')],
            ['beta',text('测试版 (Beta)','Beta')]
          ]
        })
      });
      return section(text('关于','About'),h(TP,null,
        h(UP,{label:labelNode,description:descriptionNode,'data-testid':'agy-setting-row-project',rightElement:h('div',{className:'pt-about-actions'},actionButton)}),
        effectiveResult?.status==='available'&&displayNotes&&h(k0,{trigger:text('更新说明','Release notes'),defaultExpanded:notesExpanded,dataTestId:'agy-update-notes'},renderReleaseNotes(displayNotes)),
        updateChannelRow,
        typeof env.change==='function'&&aboutToggle('autoCheckUpdates',text('启动时自动检查更新','Automatically check for updates'),text('每 12 小时检查一次 GitHub 新版本；检测到 Antigravity 客户端升级时会检查已适配的更新。','Checks GitHub Releases every 12 hours, and checks for compatible updates when Antigravity upgrades.')),
        typeof env.change==='function'&&opts.autoCheckUpdates!==false&&aboutToggle('autoInstallUpdates',text('空闲时自动热更新','Auto-install updates when idle'),text('默认关闭。开启后在所有会话空闲时自动校验并热安装同大版本更新，无需重启客户端。','Disabled by default. Verifies and installs same-major updates when all conversations are idle, without restarting the client.'))));
    }
    function NetworkProxySection({options,toggle}){
      const status=env.proxyStatus?.()||null;
      const parseParts=raw=>{
        const trimmed=String(raw||'').trim();
        if(!trimmed)return{protocol:'http:',host:'',port:'',auth:''};
        try{
          const u=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)?trimmed:`http://${trimmed}`);
          const protocol=u.protocol==='socks5:'||u.protocol==='socks5h:'?'socks5:':u.protocol==='https:'?'https:':'http:';
          const auth=u.username?`${u.username}${u.password?`:${u.password}`:''}@`:'';
          const host=u.hostname.replace(/^\[|\]$/g,'');
          return{protocol,host,port:u.port||'',auth};
        }catch{
          return{protocol:'http:',host:trimmed,port:'',auth:''};
        }
      };
      const initialParts=parseParts(options.proxyUrl);
      const [protocolDraft,setProtocolDraft]=R.useState(()=>initialParts.protocol);
      const [hostDraft,setHostDraft]=R.useState(()=>initialParts.host);
      const [portDraft,setPortDraft]=R.useState(()=>initialParts.port);
      const [authDraft,setAuthDraft]=R.useState(()=>initialParts.auth);
      const [bypassDraft,setBypassDraft]=R.useState(()=>options.proxyBypass||'localhost,127.0.0.1,::1');
      const [testing,setTesting]=R.useState(false);
      const [detecting,setDetecting]=R.useState(false);
      const [detectedCandidates,setDetectedCandidates]=R.useState([]);
      const [saving,setSaving]=R.useState(false);
      const [relaunching,setRelaunching]=R.useState(false);
      const [feedback,setFeedback]=R.useState(null);
      const [confirmRunning,setConfirmRunning]=R.useState(false);
      const isSshRemote=Boolean(env.isRemoteSsh?.()||status?.isRemoteSsh||status?.canRelaunch===false);
      R.useEffect(()=>{void env.loadProxyStatus?.().catch(()=>{});},[]);
      R.useEffect(()=>{
        const next=parseParts(options.proxyUrl);
        setProtocolDraft(next.protocol);setHostDraft(next.host);setPortDraft(next.port);setAuthDraft(next.auth);
      },[options.proxyUrl]);
      R.useEffect(()=>{setBypassDraft(options.proxyBypass||'localhost,127.0.0.1,::1');},[options.proxyBypass]);
      const composeUrl=()=>{
        const host=String(hostDraft||'').trim().replace(/^\[|\]$/g,'');
        const portText=String(portDraft||'').trim();
        if(!host&&!portText)return{url:'',error:''};
        if(!host)return{url:'',error:text('请填写代理主机或 IP 地址','Enter a proxy host or IP address.')};
        if(/[\s'"`\\;$|&<>\/]/.test(host))return{url:'',error:text('主机或 IP 格式无效','Invalid proxy host or IP address.')};
        if(!portText)return{url:'',error:text('请填写代理端口','Enter a proxy port.')};
        if(!/^\d{1,5}$/.test(portText))return{url:'',error:text('端口需为 1 到 65535 之间的数字','Port must be a number between 1 and 65535.')};
        const portNum=Number(portText);
        if(portNum<1||portNum>65535)return{url:'',error:text('端口需为 1 到 65535 之间的数字','Port must be a number between 1 and 65535.')};
        const formattedHost=host.includes(':')?`[${host}]`:host;
        return{url:`${protocolDraft}//${authDraft}${formattedHost}:${portNum}`,error:''};
      };
      const composed=composeUrl();
      const cleanUrl=composed.url;
      const cleanBypass=String(bypassDraft||'').trim()||'localhost,127.0.0.1,::1';
      const dirty=cleanUrl!==(options.proxyUrl||'')||cleanBypass!==(options.proxyBypass||'localhost,127.0.0.1,::1');
      const handleHostChange=raw=>{
        setFeedback(null);
        const val=String(raw||'');
        const trimmed=val.trim();
        const hasScheme=/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
        if(hasScheme||/^[^:\s/]+:\d{1,5}$/.test(trimmed)||/^[^\s/]+@[^\s/]+$/.test(trimmed)){
          const parsed=parseParts(trimmed);
          if(parsed.host){
            if(hasScheme)setProtocolDraft(parsed.protocol);
            setHostDraft(parsed.host);
            if(parsed.port)setPortDraft(parsed.port);
            setAuthDraft(parsed.auth);
            return;
          }
        }
        setHostDraft(val);
      };
      const handlePortChange=raw=>{
        setFeedback(null);
        setPortDraft(String(raw||'').replace(/[^\d]/g,'').slice(0,5));
      };
      const normalizeDraftProtocol=proto=>{
        const p=String(proto||'').toLowerCase().replace(/:$/,'');
        if(p==='socks5'||p==='socks5h')return 'socks5:';
        if(p==='https')return 'https:';
        return 'http:';
      };
      const normalizeHostKey=raw=>String(raw||'').trim().replace(/^\[|\]$/g,'').toLowerCase();
      const sourceLabel=src=>src==='system'?text('系统代理','System proxy'):src==='env'?text('环境变量','Env var'):text('本地端口','Local port');
      const applyDetectedCandidate=cand=>{
        if(!cand)return;
        const nextProto=normalizeDraftProtocol(cand.protocol);
        const nextHost=String(cand.host||'').trim().replace(/^\[|\]$/g,'');
        const nextPort=String(cand.port??'').trim();
        setProtocolDraft(nextProto);
        setHostDraft(nextHost);
        setPortDraft(nextPort);
        const savedParts=parseParts(options.proxyUrl);
        const sameSavedHostPort=Boolean(
          savedParts.host&&savedParts.port&&
          normalizeHostKey(nextHost)===normalizeHostKey(savedParts.host)&&
          nextPort===String(savedParts.port)
        );
        setAuthDraft(sameSavedHostPort?savedParts.auth:'');
        if(cand.verified){
          setFeedback({tone:'ok',text:text('已填入已验证代理，请点击保存或重启生效','The verified proxy settings are ready. Click Save or Relaunch to apply them.')});
        }else if(cand.needsAuth){
          setFeedback({tone:'warning',text:text('检测到代理需要鉴权，请补充凭据（如 user:pass@主机）后测试并保存','Proxy requires authentication. Add credentials (e.g. user:pass@host) before testing and saving.')});
        }
      };
      const runDetect=async()=>{
        if(detecting||isSshRemote)return;
        setDetecting(true);setFeedback(null);
        try{
          const res=await env.detectProxies?.();
          if(res?.code==='SSH_UNSUPPORTED'){
            setDetectedCandidates([]);
            setFeedback({tone:'info',text:text('SSH 远端窗口不支持检测本机代理','Local proxy detection is unavailable in SSH remote windows')});
            return;
          }
          if(!res?.ok){
            setDetectedCandidates([]);
            setFeedback({tone:'error',text:res?.message||res?.error||text('自动检测失败','Auto-detect failed')});
            return;
          }
          const list=Array.isArray(res.candidates)?res.candidates:[];
          setDetectedCandidates(list);
          if(res.recommended){
            applyDetectedCandidate(res.recommended);
          }else if(list.length===0){
            setFeedback({tone:'info',text:text('未检测到可用本地代理','No working local proxy detected')});
          }else{
            setFeedback({tone:'warning',text:text('检测到需要鉴权的本地代理，点击下方候选项填入并补充凭据','Detected local proxy requiring authentication. Click a candidate below to fill and add credentials.')});
          }
        }catch(e){
          setDetectedCandidates([]);
          setFeedback({tone:'error',text:e?.message||text('自动检测失败','Auto-detect failed')});
        }finally{setDetecting(false);}
      };
      const saveDraft=async(extra={})=>{
        const built=composeUrl();
        if(built.error){setFeedback({tone:'error',text:built.error});return false;}
        const nextUrl=built.url;
        const nextBypass=String(bypassDraft||'').trim()||'localhost,127.0.0.1,::1';
        setSaving(true);setFeedback(null);setConfirmRunning(false);
        try{
          await env.change({proxyUrl:nextUrl,proxyBypass:nextBypass,...extra});
          const err=env.settingsError?.();
          if(err){setFeedback({tone:'error',text:err});return false;}
          setFeedback({tone:'ok',text:text('代理配置已保存，重启 Antigravity 后生效','Proxy settings saved. Relaunch Antigravity to apply.')});
          return true;
        }finally{setSaving(false);}
      };
      const runTest=async()=>{
        const built=composeUrl();
        if(built.error||!built.url){setFeedback({tone:'error',text:built.error||text('请先填写代理主机与端口','Enter a proxy host and port first.')});return;}
        setTesting(true);setFeedback(null);
        try{
          const res=await env.testProxy?.(built.url);
          if(res?.ok){
            setFeedback({tone:'ok',text:text(`连接成功（${res.latencyMs??0} ms，已通过代理连通 Google API）`,`Connected (${res.latencyMs??0} ms, reached Google API via proxy)`)});
          }else{
            setFeedback({tone:'error',text:res?.message||res?.error||text('代理测试失败','Proxy test failed')});
          }
        }catch(e){
          setFeedback({tone:'error',text:e.message||text('代理测试失败','Proxy test failed')});
        }finally{setTesting(false);}
      };
      const runRelaunch=async({force=false,saveFirst=false}={})=>{
        if(relaunching)return;
        if(saveFirst&&(dirty||!options.proxyEnabled)){
          const built=composeUrl();
          if(built.error||!built.url){setFeedback({tone:'error',text:built.error||text('请先填写有效的代理主机与端口','Enter a valid proxy host and port first.')});return;}
          const saved=await saveDraft({proxyEnabled:true});
          if(!saved)return;
        }
        if(!force&&env.isTurnRunning?.()&&!confirmRunning){
          setConfirmRunning(true);
          setFeedback({tone:'warning',text:text('当前会话仍有任务正在运行，重启会中断本轮生成。','A conversation turn is still running. Relaunching will interrupt generation.'),allowForce:false,confirmTurn:true});
          return;
        }
        setConfirmRunning(false);
        setRelaunching(true);
        setFeedback(null);
        try{
          const res=await env.relaunchWithProxy?.({force});
          if(res?.portUnreachable){
            setFeedback({tone:'warning',text:res.message||res.error||text('代理端口当前未监听，请先启动代理软件','Proxy port is not listening. Start your proxy app first.'),allowForce:true});
          }else if(res?.ok&&res?.relaunching&&!res?.manualRestartRequired){
            setFeedback({tone:'ok',text:text('正在重启 Antigravity…','Relaunching Antigravity…')});
          }else if(res?.manualRestartRequired||res?.relaunching===false){
            setFeedback({tone:'error',text:res?.message||res?.error||text('自动重启未启动或被安全软件拦截，请手动完全退出 Antigravity 后重新打开。','Antigravity could not restart automatically. Your security software may have blocked it. Quit Antigravity completely, then reopen it.')});
          }else{
            setFeedback({tone:'error',text:res?.message||res?.error||text('重启失败，请稍后重试','Failed to relaunch.')});
          }
        }catch(e){
          setFeedback({tone:'error',text:e.message||text('重启失败，请稍后重试','Failed to relaunch.')});
        }finally{setRelaunching(false);}
      };
      const showStatus=Boolean(options.proxyEnabled||status?.mismatch);
      const statusState=status?.reason==='active'?'active':status?.mismatch?'mismatch':'idle';
      const statusText=status?.reason==='active'
        ?text(`当前窗口已通过代理运行（${status.activeDisplayUrl}${status.activeForceHttp1?' / HTTP/1.1':''}）`,`Active in this window (${status.activeDisplayUrl}${status.activeForceHttp1?' / HTTP/1.1':''})`)
        :status?.reason==='needs-disable'
          ?text('已关闭独立代理，当前窗口仍在使用旧代理，需重启恢复直连','Proxy disabled; this window still uses the previous proxy until relaunched')
          :status?.reason==='config-changed'
            ?text('代理配置已修改，需重启 Antigravity 生效','Proxy settings changed; relaunch Antigravity to apply')
            :status?.reason==='not-applied'
              ?text(`当前窗口尚未启用代理（${status.configuredDisplayUrl}），重启后生效`,`Not active in this window (${status.configuredDisplayUrl}); relaunch to enable`)
              :text('请选择协议并填写主机与端口，测试通过后重启生效','Select protocol and enter host & port, then test and relaunch');
      const displayComposed=cleanUrl?cleanUrl.replace(/\/\/[^@]+@/,'//***@'):'';
      const autoRelaunchState=status?.autoRelaunchState||null;
      const circuitWarningText=options.proxyEnabled&&(autoRelaunchState?.circuitOpen||autoRelaunchState?.blocked)
        ?(autoRelaunchState.circuitOpen
          ?text('自动代理重启已暂停（连续失败已触发熔断），请检查代理后点击下方重启按钮恢复。','Auto-relaunch paused after repeated failures. Check your proxy and click Relaunch below to resume.')
          :text('重启触发被系统或安全软件拦截，请手动重启 Antigravity 以应用代理设置。','Automatic relaunch was blocked. Please restart Antigravity manually to apply proxy settings.'))
        :'';
      const circuitWarningCard=circuitWarningText&&h('div',{className:'pt-proxy-feedback','data-tone':'warning',role:'status','data-testid':'agy-proxy-circuit-warning'},
        h('span',{style:{flex:1,minWidth:0}},circuitWarningText));
      const feedbackCard=feedback&&h('div',{className:'pt-proxy-feedback','data-tone':feedback.tone,role:feedback.tone==='error'?'alert':'status','data-testid':'agy-proxy-feedback'},
        h('span',{style:{flex:1,minWidth:0}},feedback.text),
        feedback.allowForce&&h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:relaunching,'data-testid':'agy-proxy-force-relaunch-btn',onClick:()=>{void runRelaunch({force:true,saveFirst:false});}},text('仍要重启','Relaunch anyway')),
        feedback.confirmTurn&&h(Uy,{variant:'primary',size:'sm',type:'button',disabled:relaunching,'data-testid':'agy-proxy-confirm-turn-btn',onClick:()=>{void runRelaunch({force:false,saveFirst:false});}},text('仍要重启','Relaunch anyway')));
      return section(text('网络代理','Network proxy'),h(TP,null,
        h(UP,{label:text('启用独立代理（免 TUN）','Application proxy (no TUN)'),description:text('默认关闭。不修改客户端文件与快捷方式，通过重启为当前窗口注入代理参数与环境变量；下次冷启动若未启用会自动提示一键重启。','Disabled by default. Injects proxy args and env on relaunch without patching client files or shortcuts, and prompts to relaunch on cold start.'),descriptionId:'agy-setting-description-proxyEnabled','data-testid':'agy-setting-row-proxyEnabled',rightElement:h(XP,{checked:!!options.proxyEnabled,onCheckedChange:value=>{setFeedback(null);setConfirmRunning(false);if(!value)setDetectedCandidates([]);void env.change({proxyEnabled:value});},'aria-label':text('启用独立代理（免 TUN）','Application proxy (no TUN)'),'aria-describedby':'agy-setting-description-proxyEnabled','data-testid':'agy-setting-proxyEnabled'})}),
        showStatus&&h('div',{className:'pt-proxy-banner','data-state':statusState,'data-testid':'agy-proxy-status-bar'},
          h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,flex:1}},
            h('span',{className:'pt-proxy-dot','data-state':statusState}),
            h('span',{style:{lineHeight:1.45,wordBreak:'break-word'}},statusText)),
          status?.mismatch&&status?.canRelaunch!==false&&!options.proxyEnabled&&h(Uy,{variant:'primary',size:'sm',type:'button',disabled:relaunching,'data-testid':'agy-proxy-restore-direct-btn',onClick:()=>{void runRelaunch({force:true,saveFirst:false});}},relaunching?text('正在重启…','Relaunching…'):text('立即重启恢复','Relaunch to restore'))),
        options.proxyEnabled&&h('div',{className:'pt-proxy-fields'},
          circuitWarningCard,
          h('div',{className:'pt-proxy-field'},
            h('div',{className:'pt-proxy-field-head'},
              h('span',{className:'pt-proxy-field-label'},text('代理服务器','Proxy server')),
              h('div',{style:{display:'inline-flex',alignItems:'center',gap:8,flexWrap:'wrap'}},
                h('span',{className:'pt-muted tabular-nums'},displayComposed||text('协议 / 主机或 IP / 端口','Protocol / Host or IP / Port')),
                h(Uy,{variant:'secondary',size:'sm',type:'button',className:'pt-proxy-detect-btn',disabled:detecting||saving||relaunching||isSshRemote,'data-testid':'agy-proxy-detect',onClick:()=>{void runDetect();}},
                  icon(detecting?'progress_activity':'search',14,{className:detecting?'animate-spin':undefined,'aria-hidden':true}),
                  h('span',null,detecting?text('检测中…','Detecting…'):text('自动检测','Auto-detect'))))),
            h('div',{className:'pt-proxy-grid'},
              h(Select,{value:protocolDraft,onChange:protocol=>{setProtocolDraft(protocol);setFeedback(null);},label:text('代理协议','Protocol'),testId:'agy-proxy-protocol-select',items:[['http:','HTTP'],['socks5:','SOCKS5'],['https:','HTTPS']]}),
              h('input',{className:'pt-acct-input',type:'text',maxLength:200,'aria-label':text('代理主机或 IP','Proxy host or IP'),placeholder:'127.0.0.1',value:hostDraft,onChange:e=>handleHostChange(e.target.value),'data-testid':'agy-proxy-host-input'}),
              h('input',{className:'pt-acct-input tabular-nums',type:'text',inputMode:'numeric',maxLength:5,'aria-label':text('代理端口','Proxy port'),placeholder:'7897',value:portDraft,onChange:e=>handlePortChange(e.target.value),'data-testid':'agy-proxy-port-input'}))),
          detectedCandidates.length>0&&h('div',{className:'pt-proxy-cands','data-testid':'agy-proxy-detect-candidates'},
            h('span',{className:'pt-muted'},text('检测到的本地代理','Detected local proxies')),
            h('div',{className:'pt-proxy-cand-list'},
              ...detectedCandidates.map(cand=>{
                const candProto=normalizeDraftProtocol(cand.protocol);
                const candHost=String(cand.host||'').trim().replace(/^\[|\]$/g,'');
                const candPort=String(cand.port??'').trim();
                const selected=candProto===protocolDraft&&normalizeHostKey(candHost)===normalizeHostKey(hostDraft)&&candPort===String(portDraft||'').trim();
                const displayUrl=cand.url||`${candProto.slice(0,-1)}://${candHost.includes(':')?`[${candHost}]`:candHost}:${candPort}`;
                return h('button',{
                  key:`${candProto}//${candHost}:${candPort}:${cand.source||''}`,
                  type:'button',
                  className:'pt-proxy-cand',
                  'aria-pressed':selected,
                  'data-testid':'agy-proxy-detect-candidate',
                  onClick:()=>{applyDetectedCandidate(cand);}
                },
                  h('span',{className:'pt-proxy-cand-url tabular-nums'},displayUrl),
                  h('span',{className:'pt-proxy-cand-tag'},sourceLabel(cand.source)),
                  cand.needsAuth
                    ?h('span',{className:'pt-proxy-cand-tag','data-tone':'warning'},text('需鉴权','Auth required'))
                    :h('span',{className:'pt-proxy-cand-tag tabular-nums','data-tone':'ok'},`${Math.max(0,Math.round(Number(cand.latencyMs)||0))}ms`));
              }))),
          h('label',{className:'pt-proxy-field'},
            h('div',{className:'pt-proxy-field-head'},
              h('span',{className:'pt-proxy-field-label'},text('不走代理的地址（NO_PROXY）','Bypass list (NO_PROXY)')),
              h('span',{className:'pt-muted'},text('会自动保留 localhost、127.0.0.1、::1','Always keeps localhost, 127.0.0.1, ::1'))),
            h('input',{className:'pt-acct-input',type:'text',maxLength:512,placeholder:'localhost,127.0.0.1,::1,192.168.0.0/16',value:bypassDraft,onChange:e=>{setBypassDraft(e.target.value);setFeedback(null);},'data-testid':'agy-proxy-bypass-input'})),
          h('div',{className:'pt-proxy-actions'},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}},
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:testing||saving||relaunching||!cleanUrl,'data-testid':'agy-proxy-test-btn',onClick:()=>{void runTest();}},testing?text('测试中…','Testing…'):text('测试连通性','Test connection')),
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:saving||relaunching||!dirty||Boolean(composed.error),'data-testid':'agy-proxy-save-btn',onClick:()=>{void saveDraft();}},saving?text('保存中…','Saving…'):text('保存设置','Save'))),
            status?.canRelaunch!==false&&h(Uy,{variant:'primary',size:'sm',type:'button',disabled:saving||relaunching||!cleanUrl,'data-testid':'agy-proxy-apply-btn',onClick:()=>{void runRelaunch({force:false,saveFirst:true});}},relaunching?text('正在重启…','Relaunching…'):dirty?text('保存并重启生效','Save & relaunch'):text('立即重启生效','Relaunch to apply'))),
          feedbackCard),
        !options.proxyEnabled&&feedbackCard&&h('div',{className:'pt-proxy-feedback-row'},feedbackCard),
        options.proxyEnabled&&toggle('proxyForceHttp1',text('强制 HTTP/1.1（缓解 EOF）','Force HTTP/1.1 (mitigate EOF)'),text('给后端注入 GODEBUG=http2client=0，禁用 Go HTTP/2 长连接复用，缓解停顿后的 Post: EOF 断连。','Inject GODEBUG=http2client=0 to disable Go HTTP/2 connection reuse and mitigate idle Post: EOF drops.')),
        (env.platform?env.platform==='win32':(typeof navigator==='object'&&/Win/i.test(navigator.platform||navigator.userAgent||'')))&&!isSshRemote&&h(WindowsDirectLauncherSetting,{key:'windowsDirectLauncher'})));
    }
    function MultiDeviceSyncSection({options,toggle}){
      const isWin=String(env.platform||'').toLowerCase()==='win32';
      const [status,setStatus]=R.useState(()=>options.syncEnabled?(env.dashboard?.()?.syncStatus||null):null);
      const [deviceNameDraft,setDeviceNameDraft]=R.useState(()=>options.syncDeviceName||'');
      const [syncDirDraft,setSyncDirDraft]=R.useState(()=>options.syncDir||'');
      const [sshHostsDraft,setSshHostsDraft]=R.useState(()=>options.syncSshHosts||'');
      const [saving,setSaving]=R.useState(false);
      const [syncing,setSyncing]=R.useState(false);
      const [copiedPrompt,setCopiedPrompt]=R.useState(false);
      const [feedback,setFeedback]=R.useState(null);
      R.useEffect(()=>{
        if(!options.syncEnabled){setStatus(null);return;}
        let cancelled=false;
        void env.loadSyncStatus?.().then(next=>{if(!cancelled&&next&&typeof next==='object')setStatus(next);}).catch(()=>{});
        return()=>{cancelled=true;};
      },[options.syncEnabled]);
      R.useEffect(()=>{setDeviceNameDraft(options.syncDeviceName||'');},[options.syncDeviceName]);
      R.useEffect(()=>{setSyncDirDraft(options.syncDir||'');},[options.syncDir]);
      R.useEffect(()=>{setSshHostsDraft(options.syncSshHosts||'');},[options.syncSshHosts]);
      const dirty=deviceNameDraft.trim()!==(options.syncDeviceName||'')||syncDirDraft.trim()!==(options.syncDir||'')||sshHostsDraft.trim()!==(options.syncSshHosts||'');
      const discoveredSshHosts=Array.isArray(status?.discoveredSshHosts)?status.discoveredSshHosts:[];
      const activeSshHosts=sshHostsDraft.split(/[,;\s]+/).map(s=>s.trim()).filter(Boolean);
      const toggleSshHost=host=>{
        setFeedback(null);
        const next=activeSshHosts.includes(host)?activeSshHosts.filter(item=>item!==host):[...activeSshHosts,host];
        setSshHostsDraft(next.join(', '));
      };
      const buildPromptText=()=>{
        const parts=[
          'Configure Agy Powertools multi-device usage sync on this machine.',
          'First read ~/.gemini/config/plugins/agy-powertools/docs/SYNC_AGENT.md (or docs/SYNC_AGENT.md in the repo).',
          'Then run ~/.gemini/config/plugins/agy-powertools/scripts/sync.mjs init --enable'
        ];
        const cleanDir=syncDirDraft.trim();
        if(cleanDir)parts.push(`--dir "${cleanDir}"`);
        if(activeSshHosts.length)parts.push(`--ssh "${activeSshHosts.join(', ')}"`);
        if(options.syncPrivacyMode)parts.push('--privacy on');
        parts.push('using local Node.js (>= 22.13) or Antigravity agy-node.');
        if(!cleanDir)parts.push('Ask me for the shared sync folder path (OneDrive, Syncthing, or NAS SMB share) if needed.');
        parts.push('Keep all other plugins, accounts, and chats intact, verify with sync.mjs status --json, and show me the detected devices.');
        return parts.join(' ');
      };
      const copyAgentPrompt=async()=>{
        try{
          if(typeof navigator?.clipboard?.writeText!=='function')throw new Error('clipboard-unavailable');
          await navigator.clipboard.writeText(buildPromptText());
          setCopiedPrompt(true);
          setFeedback({tone:'ok',text:text('已复制 Agent 同步配置提示词，可在另一台设备粘贴给 Agent 自动配置。','Agent sync setup prompt copied. Paste it to an agent on another device to configure automatically.')});
          setTimeout(()=>{setCopiedPrompt(false);},1800);
        }catch{
          setFeedback({tone:'error',text:text('复制提示词失败','Failed to copy prompt')});
        }
      };
      const refreshStatus=async()=>{
        const next=await env.loadSyncStatus?.().catch(()=>null);
        if(next&&typeof next==='object')setStatus(next);
      };
      const saveDraft=async()=>{
        setSaving(true);setFeedback(null);
        try{
          await env.change({syncDeviceName:deviceNameDraft.trim(),syncDir:syncDirDraft.trim(),syncSshHosts:sshHostsDraft.trim()});
          const err=env.settingsError?.();
          if(err){setFeedback({tone:'error',text:err});return false;}
          await refreshStatus();
          setFeedback({tone:'ok',text:text('同步设置已保存','Sync settings saved')});
          return true;
        }finally{setSaving(false);}
      };
      const runNow=async()=>{
        if(syncing)return;
        if(dirty){
          const saved=await saveDraft();
          if(!saved)return;
        }
        setSyncing(true);setFeedback(null);
        try{
          const res=await env.runUsageSync?.();
          if(res?.status)setStatus(res.status);
          else await refreshStatus();
          if(res?.ok===false){
            setFeedback({tone:'error',text:res?.status?.lastError||text('同步失败','Sync failed')});
          }else{
            const peerCount=Array.isArray(res?.status?.peers)?res.status.peers.length:0;
            setFeedback({tone:'ok',text:`${text('同步完成','Sync completed')} (${text('已发现设备','Peers detected')}: ${peerCount})`});
          }
        }catch(e){
          setFeedback({tone:'error',text:e?.message||text('同步失败','Sync failed')});
        }finally{setSyncing(false);}
      };
      const peers=Array.isArray(status?.peers)?status.peers:[];
      const formatPeerAge=ms=>{if(!Number.isFinite(ms)||ms<=0)return '';const sec=Math.max(0,Math.floor((Date.now()-ms)/1000));if(sec<60)return `${sec}s`;if(sec<3600)return `${Math.floor(sec/60)}m`;if(sec<86400)return `${Math.floor(sec/3600)}h`;return `${Math.floor(sec/86400)}d`;};
      const formatPeer=p=>{const meta=[Number.isFinite(p?.requestCount)?n(p.requestCount):'',formatPeerAge(p?.updatedAtMs)].filter(Boolean).join(', ');return `${p.deviceName}${meta?` [${meta}]`:''}`;};
      const peerLine=status?`${text('已发现设备','Peers detected')}: ${peers.length}${peers.length?` (${peers.map(formatPeer).join(', ')})`:''}`:'';
      return section(text('多设备用量同步','Multi-device usage sync'),h(TP,null,
        h(UP,{label:text('启用多设备用量同步','Enable multi-device usage sync'),description:text('默认关闭。通过共享目录或 SSH 汇总多台设备的用量统计，不同步聊天内容。','Disabled by default. Merge usage stats across devices via a shared folder or SSH without syncing chat text.'),descriptionId:'agy-setting-description-syncEnabled','data-testid':'agy-setting-row-syncEnabled',rightElement:h(XP,{checked:!!options.syncEnabled,onCheckedChange:value=>{setFeedback(null);void env.change({syncEnabled:value});},'aria-label':text('启用多设备用量同步','Enable multi-device usage sync'),'aria-describedby':'agy-setting-description-syncEnabled','data-testid':'agy-setting-syncEnabled'})}),
        options.syncEnabled&&h('div',{className:'pt-proxy-fields'},
          h('label',{className:'pt-proxy-field'},
            h('div',{className:'pt-proxy-field-head'},
              h('span',{className:'pt-proxy-field-label'},text('本机名称','Device name')),
              h('span',{className:'pt-muted'},text('在设备筛选器中显示的名称','Optional alias shown in device filters'))),
            h('input',{className:'pt-acct-input',type:'text',maxLength:64,placeholder:status?.defaultDeviceName||'My-PC',value:deviceNameDraft,onChange:e=>{setDeviceNameDraft(e.target.value);setFeedback(null);},'data-testid':'agy-sync-device-name-input'})),
          h('label',{className:'pt-proxy-field'},
            h('div',{className:'pt-proxy-field-head'},
              h('span',{className:'pt-proxy-field-label'},text('共享同步目录','Shared sync folder')),
              h('span',{className:'pt-muted'},text('OneDrive、Syncthing 或 NAS 共享目录','OneDrive, Syncthing, or NAS SMB folder'))),
            h('input',{className:'pt-acct-input',type:'text',maxLength:512,placeholder:isWin?'\\\\nas\\agy-sync':'~/Sync/agy-powertools',value:syncDirDraft,onChange:e=>{setSyncDirDraft(e.target.value);setFeedback(null);},'data-testid':'agy-sync-dir-input'})),
          h('label',{className:'pt-proxy-field'},
            h('div',{className:'pt-proxy-field-head'},
              h('span',{className:'pt-proxy-field-label'},text('远端 SSH 主机（可选）','Remote SSH hosts (optional)')),
              h('span',{className:'pt-muted'},text('以逗号分隔的 SSH 主机名','Comma-separated SSH aliases'))),
            h('input',{className:'pt-acct-input',type:'text',maxLength:512,placeholder:'nas, user@host',value:sshHostsDraft,onChange:e=>{setSshHostsDraft(e.target.value);setFeedback(null);},'data-testid':'agy-sync-ssh-hosts-input'})),
          discoveredSshHosts.length>0&&h('div',{className:'pt-proxy-field','data-testid':'agy-sync-ssh-suggestions'},
            h('span',{className:'pt-muted'},text('检测到的 SSH 主机（点击切换）','Detected SSH hosts (click to toggle)')),
            h('div',{className:'pt-bubble-controls',style:{justifyContent:'flex-start'}},
              ...discoveredSshHosts.map(host=>h('button',{
                key:host,type:'button',className:'pt-bubble-pill',
                'aria-pressed':activeSshHosts.includes(host),
                'data-testid':`agy-sync-ssh-chip-${host}`,
                onClick:()=>{toggleSshHost(host);}
              },host)))),
          h('div',{className:'pt-proxy-actions'},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}},
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:saving||syncing||!dirty,'data-testid':'agy-sync-save-btn',onClick:()=>{void saveDraft();}},saving?text('保存中…','Saving…'):text('保存同步设置','Save sync settings')),
              h(Uy,{variant:'primary',size:'sm',type:'button',disabled:saving||syncing,'data-testid':'agy-sync-now-btn',onClick:()=>{void runNow();}},syncing?text('同步中…','Syncing…'):text('立即同步','Sync now')),
              h(Uy,{variant:'ghost',size:'sm',type:'button','data-testid':'agy-sync-copy-prompt-btn','data-pt-tip':buildPromptText(),onClick:()=>{void copyAgentPrompt();}},copiedPrompt?text('已复制提示词','Prompt copied'):text('复制 Agent 配置提示词','Copy Agent setup prompt'))),
            peerLine&&h('span',{className:'pt-muted','data-testid':'agy-sync-peers-summary'},peerLine)),
          feedback&&h('div',{className:'pt-proxy-feedback','data-tone':feedback.tone,role:feedback.tone==='error'?'alert':'status','data-testid':'agy-sync-feedback'},h('span',{style:{flex:1,minWidth:0}},feedback.text)),
          status?.lastError&&!feedback&&h('div',{className:'pt-proxy-feedback','data-tone':'error',role:'alert','data-testid':'agy-sync-error'},h('span',{style:{flex:1,minWidth:0}},status.lastError))),
        options.syncEnabled&&toggle('syncPrivacyMode',text('隐私脱敏导出','Privacy-safe export'),text('导出时省略错误详情并对会话 ID 进行哈希处理。','Omit error details and hash conversation IDs in exported snapshots.')),
        options.syncEnabled&&toggle('syncSharedQuotaPool',text('共享同一额度池（家庭组）','Shared quota pool (Family Group)'),text('默认关闭。多设备同步的不同账号共用同一家庭组额度时开启，将同步请求合并计入当前 5h 与周额度估算及概览默认视图。','Off by default. Enable when synced devices use different accounts sharing one family quota pool, merging synced requests into 5h/weekly quota estimates and Overview.'))));
    }
    function WebdavSyncSection({ options }) {
      const copy=globalThis.__agyWebdavStrings||{};
      const message=key=>copy[key]||copy.webdavNetwork||'WebDAV';
      const [url,setUrl]=R.useState(options.webdavUrl||'');
      const [username,setUsername]=R.useState(options.webdavUsername||'');
      const [folder,setFolder]=R.useState(options.webdavRemoteDir||'');
      const [checkedUrl,setCheckedUrl]=R.useState(options.webdavUrl||'');
      const [password,setPassword]=R.useState('');
      const [saved,setSaved]=R.useState(false);
      const [pending,setPending]=R.useState({});
      const [optimistic,setOptimistic]=R.useState({});
      const [feedback,setFeedback]=R.useState(null);
      const [snapshots,setSnapshots]=R.useState(null);
      const [preview,setPreview]=R.useState(null);
      const [mode,setMode]=R.useState('merge');
      const submissions=R.useRef(new Map()),revision=R.useRef(0),previewHeading=R.useRef(null),refreshButton=R.useRef(null);
      const previousConfig=R.useRef(options);
      const dirty=url!==options.webdavUrl||username!==options.webdavUsername||folder!==options.webdavRemoteDir;
      const enabled=optimistic.webdavEnabled??options.webdavEnabled;
      const ready=enabled&&options.webdavEnabled&&Boolean(options.webdavUrl)&&!dirty&&!pending.configure;
      const sections=[['webdavSyncSettings','settings'],['webdavSyncThemes','themes'],['webdavSyncI18n','i18n'],['webdavSyncAccountMeta','accounts']];
      const origin=useMemo(()=>{try{return new URL(options.webdavUrl).origin;}catch{return '';}},[options.webdavUrl]);
      const committedOrigin=R.useRef(origin);
      committedOrigin.current=origin;
      R.useEffect(()=>{
        const previous=previousConfig.current;
        previousConfig.current=options;
        setUrl(value=>value===(previous.webdavUrl||'')?options.webdavUrl||'':value);
        setUsername(value=>value===(previous.webdavUsername||'')?options.webdavUsername||'':value);
        setFolder(value=>value===(previous.webdavRemoteDir||'')?options.webdavRemoteDir||'':value);
        setCheckedUrl(options.webdavUrl||'');
        setSnapshots(null);setPreview(null);
      },[options.webdavUrl,options.webdavUsername,options.webdavRemoteDir]);
      R.useEffect(()=>{
        setPassword('');setSaved(false);
        if(!options.webdavEnabled||!origin)return;
        let current=true;
        const credentialRevision=submissions.current.get('password');
        env.webdav('status').then(result=>{
          if(current&&credentialRevision===submissions.current.get('password'))setSaved(result.passwordSaved);
        },error=>{
          if(current&&credentialRevision===submissions.current.get('password'))setFeedback({error:true,key:error.code||'webdavNetwork'});
        });
        return ()=>{current=false;};
      },[options.webdavEnabled,origin]);
      R.useEffect(()=>{if(preview)previewHeading.current?.focus();},[preview]);
      const run=async (action,payload,onSuccess,{key=action,settled}={})=>{
        const submission={};
        submissions.current.set(key,submission);
        const configRevision=revision.current;
        setPending(old=>({...old,[key]:true}));setFeedback(null);
        const current=()=>submissions.current.get(key)===submission;
        const accepts=()=>current()&&(action==='configure'||(action==='password'?origin===committedOrigin.current:configRevision===revision.current));
        try{const result=await env.webdav(action,payload);if(accepts())onSuccess?.(result);}
        catch(error){
          if(accepts()){
            setFeedback({error:true,key:error.code||'webdavNetwork'});
            if(action==='apply')setPreview(null);
          }
        }finally{
          if(current()){
            setPending(old=>({...old,[key]:false}));
            settled?.();
          }
        }
      };
      const notify=key=>setFeedback({key});
      const configure=(patch,onSuccess,key='configure')=>{
        revision.current++;
        if(key!=='configure')setOptimistic(old=>({...old,[key]:patch[key]}));
        setSnapshots(null);setPreview(null);
        return run('configure',{settings:patch},onSuccess,{key,settled:()=>{
          if(key!=='configure')setOptimistic(old=>({...old,[key]:undefined}));
        }});
      };
      const actionButton=(label,action,{primary=false,disabled=false,buttonRef,job=label}={})=>h(Uy,{
        type:'button',variant:primary?'primary':'secondary',size:'sm',disabled:pending[job]||disabled,ref:buttonRef,onClick:()=>{void action();}
      },message(label));
      const field=(key,value,onChange,props={})=>h('label',{className:'pt-proxy-field'},
        h('span',{className:'pt-proxy-field-label'},message(key)),
        h('input',{className:'pt-acct-input',type:'text',maxLength:1024,value,onChange:event=>onChange(event.target.value),...props}));
      const httpWarning=useMemo(()=>{
        try{
          const server=new URL(checkedUrl.trim());
          return server.protocol==='http:'&&!/^(?:localhost\.?|127(?:\.\d{1,3}){3}|\[::1\]|\[::ffff:7f[\da-f]{2}:[\da-f]{1,4}\])$/i.test(server.hostname);
        }catch{return false;}
      },[checkedUrl]);
      const language=options.language||'en';
      const date=useMemo(()=>new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}),[language]);
      const size=useMemo(()=>new Intl.NumberFormat(language,{style:'unit',unit:'kilobyte',maximumFractionDigits:1}),[language]);
      const dismiss=()=>{setPreview(null);refreshButton.current?.focus();};
      const summary=preview?.modes?.[mode];
      const diff=summary?.diff;
      const details=(key,values)=>values?.length?h('details',null,
        h('summary',null,`${message(key)} (${values.length})`),h('div',{className:'pt-muted pt-webdav-diff'},values.join(', '))):null;
      const i18nRows=Object.entries(diff?.i18n||{});
      const i18nCount=i18nRows.reduce((total,[,keys])=>total+keys.length,0);
      const hasChanges=Boolean(diff?.settings?.length||diff?.css?.custom||diff?.css?.themes.length||i18nCount||diff?.accounts?.length);
      return h(TP,{title:message('title'),'data-testid':'agy-webdav-settings'},
        h(UP,{label:message('enable'),description:message('privacy'),rightElement:h(XP,{
          checked:!!enabled,'aria-label':message('enable'),
          onCheckedChange:checked=>{void configure({webdavEnabled:checked},undefined,'webdavEnabled');}
        })}),
        enabled&&h('div',{className:'pt-proxy-fields'},
          field('server',url,setUrl,{type:'url',onBlur:()=>setCheckedUrl(url),placeholder:'https://nas.example/dav','aria-describedby':httpWarning?'agy-webdav-http':undefined}),
          httpWarning&&h('div',{id:'agy-webdav-http',className:'pt-muted'},message('http')),
          field('username',username,setUsername,{autoComplete:'username'}),
          field('folder',folder,setFolder),
          h('div',{className:'pt-proxy-actions'},actionButton('saveConfig',()=>configure({webdavUrl:url,webdavUsername:username,webdavRemoteDir:folder},result=>{
            setUrl(value=>value===url?result.settings.webdavUrl:value);
            setUsername(value=>value===username?result.settings.webdavUsername:value);
            setFolder(value=>value===folder?result.settings.webdavRemoteDir:value);
            notify('configSaved');
          }),{disabled:!dirty,job:'configure'})),
          field('password',password,setPassword,{type:'password',autoComplete:'new-password',disabled:!ready}),
          h('div',{className:'pt-proxy-actions'},
            actionButton('savePassword',()=>run('password',{password},result=>{setSaved(result.passwordSaved);setPassword(value=>value===password?'':value);setPreview(null);setSnapshots(null);notify('saved');}),{disabled:!ready||!password,job:'password'}),
            saved&&actionButton('clear',()=>run('password',{clear:true},result=>{setSaved(result.passwordSaved);setPassword('');setPreview(null);setSnapshots(null);notify('cleared');}),{disabled:!ready,job:'password'}),
            saved&&h('span',{className:'pt-muted'},message('saved'))),
          sections.map(([key,label])=>h(UP,{key,label:message(label),'data-testid':`agy-setting-row-${key}`,rightElement:h(XP,{
            checked:Boolean(optimistic[key]??options[key]),'aria-label':message(label),'data-testid':`agy-webdav-${label}`,
            onCheckedChange:checked=>{void configure({[key]:checked},undefined,key);}
          })})),
          h('div',{className:'pt-proxy-actions'},
            actionButton('test',()=>run('test',{},()=>notify('connected')),{disabled:!ready}),
            actionButton('upload',()=>run('upload',{},result=>{setSnapshots(null);setPreview(null);notify(result.duplicate?'duplicate':'uploaded');}),{disabled:!ready||!sections.some(([key])=>optimistic[key]??options[key]),primary:true}),
            actionButton('list',()=>run('list',{},result=>{setSnapshots(result.snapshots);setPreview(null);}),{disabled:!ready,buttonRef:refreshButton})),
          !preview&&snapshots?.length===0&&h('div',{className:'pt-muted',role:'status'},message('empty')),
          !preview&&snapshots?.map(row=>h(UP,{key:row.file,label:row.timestamp==null?message('unknown'):date.format(row.timestamp),
            description:[row.device,row.bytes==null?message('unknown'):size.format(row.bytes/1024)].join(' / '),
            rightElement:actionButton('preview',()=>run('preview',{file:row.file},result=>{
              setMode(result.modes.merge.error&&!result.modes.replace.error?'replace':'merge');setPreview({...result,file:row.file});
            },{key:'preview'}),{disabled:!ready,job:'preview'})})),
          preview&&h('section',{className:'pt-bubble-panel','aria-labelledby':'agy-webdav-preview',onKeyDown:event=>{
            if(event.key==='Escape'&&!pending.apply){event.stopPropagation();dismiss();}
          }},
            h('h3',{id:'agy-webdav-preview',ref:previewHeading,tabIndex:-1},message('preview')),
            h(UP,{label:message('restoreMode'),rightElement:h(Select,{value:mode,onChange:setMode,label:message('restoreMode'),
              items:['merge','replace'].map(value=>[value,message(value)]),testId:'agy-webdav-mode',disabled:pending.apply,preserveValueText:true})}),
            h('div',{className:'pt-stack','aria-live':'polite'},
              summary?.error&&h('p',{role:'alert'},message(summary.error)),
              diff&&!hasChanges&&h('p',{className:'pt-muted'},message('noChanges')),
              details('settings',diff?.settings),
              diff?.css?.custom&&h('p',null,`${message('css')} (1)`),
              details('themes',diff?.css?.themes),
              i18nCount>0&&h('details',null,h('summary',null,`${message('i18n')} (${i18nCount})`),
                i18nRows.map(([lang,keys])=>h('div',{key:lang,className:'pt-muted pt-webdav-diff'},`${lang} (${keys.length}) ${keys.join(', ')}`))),
              diff?.accounts?.length>0&&h('p',null,`${message('accounts')} (${diff.accounts.length})`)),
            h('div',{className:'pt-proxy-actions'},
              actionButton('cancel',dismiss),
              actionButton('restore',()=>run('apply',{file:preview.file,previewToken:preview.previewToken,mode},()=>{dismiss();notify('restored');}),{disabled:!hasChanges||!ready,primary:true,job:'apply'})))),
        h('div',{className:'pt-about-sub','data-tone':feedback?.error?'error':undefined,role:feedback?.error?'alert':'status'},feedback?message(feedback.key):null));
    }

    const FONT_ROW_STEP=36,FONT_VIEWPORT_HEIGHT=240,FONT_OVERSCAN=4,FONT_VIRTUAL_THRESHOLD=24;
    function fontWindow(items,open,scrollTop){
      if(!open||!items.length)return{virtualized:false,start:0,end:0,visible:[],top:0,bottom:0};
      if(items.length<=FONT_VIRTUAL_THRESHOLD)return{virtualized:false,start:0,end:items.length,visible:items,top:0,bottom:0};
      const visibleCount=Math.ceil(FONT_VIEWPORT_HEIGHT/FONT_ROW_STEP);
      const maxStart=Math.max(0,items.length-visibleCount-FONT_OVERSCAN);
      const start=Math.max(0,Math.min(maxStart,Math.floor(scrollTop/FONT_ROW_STEP)-FONT_OVERSCAN));
      const end=Math.min(items.length,start+visibleCount+FONT_OVERSCAN*2);
      return{
        virtualized:true,start,end,visible:items.slice(start,end),
        top:start>0?Math.max(0,start*FONT_ROW_STEP-2):0,
        bottom:end<items.length?Math.max(0,(items.length-end)*FONT_ROW_STEP-2):0
      };
    }

    // Every font shown for the first time is loaded on the UI thread. Dragging the scrollbar would load the
    // whole library at once, so rows use the interface font until scrolling stops, then switch one by one.
    const FONT_SETTLE_MS=140,FONT_PREVIEW_STEP_MS=30;
    function useFontPreviews(win,open){
      const [previews]=R.useState({ready:new Set(),timer:null});
      const [,setTick]=R.useState(0);
      const stop=()=>{if(previews.timer)clearTimeout(previews.timer);previews.timer=null;};
      const names=win.virtualized?win.visible.join('\n'):'';
      R.useEffect(()=>{
        stop();
        if(!open||!win.virtualized)return;
        const pending=win.visible.filter(name=>!previews.ready.has(name));
        const next=()=>{
          previews.timer=null;
          const name=pending.shift();
          if(name===undefined)return;
          previews.ready.add(name);
          setTick(value=>value+1);
          if(pending.length)previews.timer=setTimeout(next,FONT_PREVIEW_STEP_MS);
        };
        if(pending.length)previews.timer=setTimeout(next,FONT_SETTLE_MS);
      },[open,names]);
      R.useEffect(()=>stop,[]);
      return name=>!win.virtualized||previews.ready.has(name);
    }

    function CustomFontSetting(){
      const value=env.options().customFont||'';
      const [saving,setSaving]=R.useState(false);
      const weight=env.options().customFontWeight||0;
      const info=name=>env.fontInfo?.(name)||{};
      const label=name=>{
        const {cn,tw,hk}=info(name),lang=env.options().language;
        return (lang==='zh-TW'?tw||hk||cn:lang==='zh-CN'?cn||tw||hk:name)||name;
      };
      const [fontMenuOpen,setFontMenuOpen]=R.useState(false),[fonts,setFonts]=R.useState(null),[fontSearch,setFontSearch]=R.useState(''),[loadingFonts,setLoadingFonts]=R.useState(false),[fontListError,setFontListError]=R.useState(''),[fontScrollTop,setFontScrollTop]=R.useState(0),[fontListRef]=R.useState({current:null});

      const loadFonts=async(reuse=false)=>{
        setLoadingFonts(true);setFontListError('');
        try{
          const families=await env.loadLocalFonts({reuse,localize:false});
          setFonts(families);
        }catch(error){setFonts(null);setFontListError(text('读取字体失败，请检查字体访问权限后重试。','Could not read fonts. Check font access and retry.'));}
        finally{setLoadingFonts(false);}
      };
      const openFonts=open=>{
        setFontMenuOpen(open);
        if(open){
          setFontSearch('');setFontScrollTop(0);
          if(fontListRef.current)fontListRef.current.scrollTop=0;
          if(!fonts&&!loadingFonts)void loadFonts(true);
        }else{
          env.pauseFontLocalization?.();
        }
      };
      const trimmedSearch=fontSearch.trim().toLocaleLowerCase();
      const filteredFonts=!fonts?[]:!trimmedSearch?fonts:fonts.filter(name=>[name,info(name).cn,info(name).tw,info(name).hk].some(alias=>alias?.toLocaleLowerCase().includes(trimmedSearch)));
      const win=fontWindow(filteredFonts,fontMenuOpen,fontScrollTop);
      const previewed=useFontPreviews(win,fontMenuOpen);
      R.useEffect(()=>{
        if(!fontMenuOpen){env.pauseFontLocalization?.();return;}
        const needAll=/[^\x00-\x7f]/.test(fontSearch.trim());
        if(!needAll&&!win.visible.length&&!value)return;
        const timer=setTimeout(()=>env.localizeFonts?.(value?[value,...win.visible]:win.visible,{all:needAll}),win.virtualized&&!needAll?FONT_SETTLE_MS:0);
        return()=>clearTimeout(timer);
      },[fontMenuOpen,fontSearch,win.start,win.end,fonts,value]);
      R.useEffect(()=>()=>{env.pauseFontLocalization?.();},[]);
      R.useEffect(()=>{
        const name=fontListRef.focusName;
        if(!name)return;
        fontListRef.focusName=null;
        [...fontListRef.current?.querySelectorAll?.('[role="option"]')||[]].find(node=>node.dataset?.fontFamily===name)?.focus();
      },[win.start,win.end]);
      const moveFontFocus=event=>{
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault();
        const items=[...event.currentTarget.parentElement.querySelectorAll('[role="option"]')],index=win.start+items.indexOf(event.currentTarget),count=filteredFonts.length;
        const next=event.key==='Home'?0:event.key==='End'?count-1:(index+(event.key==='ArrowDown'?1:-1)+count)%count;
        if(next>=win.start&&next<win.end){items[next-win.start]?.focus();return;}
        // The target row is not rendered yet: move the window first, then focus it in the effect above.
        const nextTop=Math.max(0,Math.min(next,count-FONT_VIEWPORT_HEIGHT/FONT_ROW_STEP)*FONT_ROW_STEP);
        fontListRef.focusName=filteredFonts[next];
        setFontScrollTop(nextTop);
        if(fontListRef.current)fontListRef.current.scrollTop=nextTop;
      };
      const save=async patch=>{
        setSaving(true);
        try{await env.change(patch);}
        finally{setSaving(false);}
      };
      const ALL_WEIGHTS=[[300,'细体','Light'],[400,'常规','Regular'],[500,'中等','Medium'],[600,'半粗','SemiBold'],[700,'粗体','Bold']];
      const detectedWeights=value&&Array.isArray(info(value).weights)?info(value).weights:null;
      const availableWeights=detectedWeights
        ?ALL_WEIGHTS.filter(([w])=>detectedWeights.includes(w))
        :(value?ALL_WEIGHTS:[]);
      const weightDisabled=saving||!value||availableWeights.length<=1;
      const weightItems=[[0,text('默认字重','Default weight')],...availableWeights.map(([w,zh,en])=>[w,`${text(zh,en)} (${w})`])];
      if(weight&&!weightItems.some(([w])=>w===weight)){
        const found=ALL_WEIGHTS.find(([w])=>w===weight);
        if(found)weightItems.push([found[0],`${text(found[1],found[2])} (${found[0]})`]);
      }
      const selectFont=name=>{
        setFontMenuOpen(false);
        env.pauseFontLocalization?.();
        const nextWeights=name&&Array.isArray(info(name).weights)?info(name).weights:null;
        const keepWeight=Boolean(name&&weight&&(!nextWeights||(nextWeights.filter(w=>ALL_WEIGHTS.some(([sw])=>sw===w)).length>1&&nextWeights.includes(weight))));
        void save(keepWeight?{customFont:name}:{customFont:name,customFontWeight:0});
      };
      const feedbackEl=(env.customFontError?.()||env.customFontNotice?.())?h('div',{style:{display:'flex',flexDirection:'column',gap:4,paddingTop:4}},
        env.customFontNotice?.()&&h('div',{role:'status',className:'pt-muted','data-testid':'agy-custom-font-notice'},env.customFontNotice()),
        env.customFontError?.()&&h('div',{role:'alert',style:{color:'var(--error)',fontSize:12},'data-testid':'agy-custom-font-error'},env.customFontError())):null;
      return h(UP,{
        label:text('本地字体','Local font'),
        description:text('替换界面、代码块与代码预览字体及字重。','Set the font family and weight for UI, code blocks, and previews.'),
        'data-testid':'agy-setting-row-customFont',
        extraContent:feedbackEl,
        rightElement:h('div',{style:{display:'inline-flex',alignItems:'center',gap:8,flexWrap:'wrap',justifyContent:'flex-end'}},
          h(HC,{open:fontMenuOpen,onOpenChange:openFonts,placement:'bottom-end',disableMobileSheet:true},
            h(IC,{asChild:true},h('button',{type:'button',disabled:saving,className:'agy-field pt-field',style:{maxWidth:184},'aria-label':text('本地字体','Local font'),'data-testid':'agy-font-picker-trigger'},
              h('span',{translate:value?'no':undefined},value?label(value):text('默认','Default')),
              icon('expand_more'))),
            h(JC,{className:'pt-font-popup pt-popover-card',role:'dialog','aria-label':text('选择本地字体','Choose local font'),'data-testid':'agy-font-picker'},h('div',{'data-agy-powertools-root':'font-picker'},
              h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:8}},
                h('span',{className:'pt-muted',role:'status'},loadingFonts?text('正在读取字体…','Reading fonts…'):fonts?text(`${filteredFonts.length} / ${fonts.length} 个字体族`,`${filteredFonts.length} / ${fonts.length} font families`):text('已安装字体','Installed fonts')),
                h('div',{style:{display:'inline-flex',alignItems:'center',gap:4}},
                  (value||weight||env.customFontError?.())&&h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:saving,onClick:()=>{setFontMenuOpen(false);env.pauseFontLocalization?.();void save({customFont:'',customFontWeight:0});},'data-testid':'agy-custom-font-reset'},text('恢复默认','Reset')),
                  h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:loadingFonts,onClick:()=>{void loadFonts();},'data-testid':'agy-font-picker-refresh'},text('重新读取','Reload')))),
              h('input',{className:'pt-acct-input',type:'search',autoFocus:true,value:fontSearch,placeholder:text('搜索字体名称','Search font families'),'aria-label':text('搜索已安装字体','Search installed fonts'),'data-testid':'agy-font-picker-search',onChange:e=>{setFontSearch(e.target.value);setFontScrollTop(0);if(fontListRef.current)fontListRef.current.scrollTop=0;},onKeyDown:e=>{if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.nextElementSibling?.querySelector('[role="option"]')?.focus();}}}),
              h('div',{className:'pt-font-options',role:'listbox','aria-label':text('已安装字体','Installed fonts'),ref:node=>{fontListRef.current=node;},onScroll:e=>{const next=e.currentTarget.scrollTop||0;if(Math.abs(next-fontScrollTop)>=FONT_ROW_STEP/2||(next===0&&fontScrollTop!==0))setFontScrollTop(next);}},
                !loadingFonts&&!fontListError&&!filteredFonts.length&&h('div',{className:'pt-muted',style:{padding:8}},text('没有匹配的字体','No matching fonts')),
                win.top>0&&h('div',{key:'__top__',style:{height:win.top,flex:'none',pointerEvents:'none'},'aria-hidden':'true','data-testid':'agy-font-picker-spacer-top'}),
                ...win.visible.map(name=>h('button',{key:name,type:'button',className:'pt-font-option',role:'option','aria-selected':name===value,'data-testid':'agy-font-picker-option','data-font-family':name,onKeyDown:moveFontFocus,onClick:()=>selectFont(name)},h('span',{translate:'no',style:{...(previewed(name)?{fontFamily:JSON.stringify(name)}:{}),overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}},label(name)),label(name)!==name&&h('small',{translate:'no',className:'pt-muted'},name),name===value&&icon('check',14))),
                win.bottom>0&&h('div',{key:'__bottom__',style:{height:win.bottom,flex:'none',pointerEvents:'none'},'aria-hidden':'true','data-testid':'agy-font-picker-spacer-bottom'})),
              fontListError&&h('div',{role:'alert',style:{color:'var(--error)',padding:'8px 2px 0',fontSize:12},'data-testid':'agy-font-picker-error'},fontListError)))),
          h(Select,{
            value:weightDisabled?0:weight,
            onChange:next=>{void save({customFontWeight:Number(next)});},
            label:text('字重','Weight'),
            testId:'agy-custom-font-weight',
            disabled:weightDisabled,
            items:weightItems
          }))
      });
    }
    function CustomCssSetting(){
      useData();
      const options=env.options();
      const lang=options.language||'zh-CN';
      const cssEnabled=Boolean(options.customCssEnabled);
      const liveCss=typeof env.customCssText==='function'?env.customCssText():'';
      const liveTheme=typeof env.customCssTheme==='function'?env.customCssTheme():(options.customCssTheme||'default');
      const fallbackThemes=()=>[
        {id:'default',name:'',builtin:true,isDefault:true,path:'',modified:false},
        {id:'warm-paper',name:'',builtin:true,isDefault:false,path:'',modified:false},
        {id:'morandi',name:'',builtin:true,isDefault:false,path:'',modified:false},
        {id:'pixel-mascots',name:'',builtin:true,isDefault:false,path:'',modified:false}
      ];
      const [expanded,setExpanded]=R.useState(()=>Boolean(cssEnabled));
      const [themes,setThemes]=R.useState(fallbackThemes);
      const [draft,setDraft]=R.useState(()=>liveCss);
      const [savedCss,setSavedCss]=R.useState(()=>liveCss);
      const [builtinCss,setBuiltinCss]=R.useState('');
      const [themeModified,setThemeModified]=R.useState(false);
      const [cssPath,setCssPath]=R.useState('');
      const [maxBytes,setMaxBytes]=R.useState(256*1024);
      const [busyAction,setBusyAction]=R.useState('');
      const [justSaved,setJustSaved]=R.useState(false);
      const [errorMsg,setErrorMsg]=R.useState('');
      const [copiedKey,setCopiedKey]=R.useState('');
      const [creating,setCreating]=R.useState(false);
      const [newThemeName,setNewThemeName]=R.useState('');
      const [confirmDeleteId,setConfirmDeleteId]=R.useState('');
      const [draftsByTheme]=R.useState(()=>new Map());
      const [loadedByTheme]=R.useState(()=>new Map());
      const [loadSeq]=R.useState(()=>({current:0}));
      const [activeThemeRef]=R.useState(()=>({current:options.customCssTheme||'default'}));
      const [deleteConfirmTimer]=R.useState(()=>({current:0}));
      const requestedTheme=typeof options.customCssTheme==='string'&&options.customCssTheme?options.customCssTheme:'default';
      const activeThemeMeta=themes.find(item=>item.id===requestedTheme)||themes[0];
      const activeTheme=activeThemeMeta?.id||'default';
      const isDefaultTheme=activeTheme==='default';
      const isBuiltinTheme=Boolean(activeThemeMeta?.builtin||['default','warm-paper','morandi','pixel-mascots'].includes(activeTheme));
      const isBuiltinPreset=isBuiltinTheme&&!isDefaultTheme;
      activeThemeRef.current=activeTheme;
      const busy=Boolean(busyAction);
      const normCss=s=>(typeof s==='string'?s.replaceAll('\r\n','\n'):'');
      const themeDisplayName=item=>{
        const id=typeof item==='string'?item:item?.id;
        if(id==='default')return text('默认','Default');
        if(id==='warm-paper')return text('暖纸书卷','Warm paper');
        if(id==='morandi')return text('莫兰迪矿物','Morandi mineral');
        if(id==='pixel-mascots')return text('像素三玩偶','Pixel Mascots');
        return (typeof item==='object'&&item?.name)?item.name:String(id||'');
      };
      const applyThemeResponse=(res,fallbackId,{forceDraft=false}={})=>{
        if(!res||typeof res!=='object')return;
        const resThemes=Array.isArray(res.themes)&&res.themes.length?res.themes:null;
        if(resThemes)setThemes(resThemes);
        const id=typeof res.themeId==='string'&&res.themeId?res.themeId:(fallbackId||activeThemeRef.current||'default');
        const nextCss=typeof res.css==='string'?res.css:'';
        const nextPath=typeof res.path==='string'?res.path:'';
        const nextBuiltinCss=typeof res.builtinCss==='string'?res.builtinCss:'';
        const nextModified=Boolean(res.modified);
        loadedByTheme.set(id,{css:nextCss,path:nextPath,builtinCss:nextBuiltinCss,modified:nextModified});
        setSavedCss(nextCss);
        setBuiltinCss(nextBuiltinCss);
        setThemeModified(nextModified);
        if(nextPath)setCssPath(nextPath);
        if(Number.isFinite(res.maxBytes)&&res.maxBytes>0)setMaxBytes(res.maxBytes);
        if(forceDraft||!draftsByTheme.has(id)){
          if(forceDraft)draftsByTheme.delete(id);
          setDraft(nextCss);
        }else{
          setDraft(draftsByTheme.get(id));
        }
      };
      const syncFromDisk=async(targetThemeId=requestedTheme)=>{
        if(typeof env.loadCustomCss!=='function')return null;
        const seq=++loadSeq.current;
        try{
          const res=await env.loadCustomCss(targetThemeId);
          if(seq!==loadSeq.current)return res;
          applyThemeResponse(res,targetThemeId);
          return res;
        }catch{return null;}
      };
      R.useEffect(()=>{if(cssEnabled)void syncFromDisk(requestedTheme);},[cssEnabled,requestedTheme]);
      R.useEffect(()=>{
        if(!cssEnabled||liveTheme!==activeTheme)return;
        if(!draftsByTheme.has(activeTheme)&&draft===savedCss&&liveCss!==savedCss){
          setSavedCss(liveCss);
          setDraft(liveCss);
          const nextMod=isBuiltinPreset&&builtinCss?normCss(liveCss)!==normCss(builtinCss):themeModified;
          setThemeModified(nextMod);
          const prevCached=loadedByTheme.get(activeTheme)||{};
          loadedByTheme.set(activeTheme,{...prevCached,css:liveCss,modified:nextMod});
        }
      },[cssEnabled,liveCss,liveTheme,activeTheme]);
      const byteLen=(()=>{
        if(typeof TextEncoder==='function')return new TextEncoder().encode(draft).length;
        let bytes=0;
        for(const char of draft){
          const cp=char.codePointAt(0);
          bytes+=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;
        }
        return bytes;
      })();
      const overLimit=byteLen>maxBytes;
      const dirty=draft!==savedCss;
      const showResetPreset=Boolean(isBuiltinPreset&&(themeModified||(builtinCss&&normCss(draft)!==normCss(builtinCss))));
      const fmtSize=n=>n>=1024?`${(n/1024).toFixed(1)} KB`:`${n} B`;
      const handleThemeSwitch=async nextTheme=>{
        if(!nextTheme||nextTheme===activeTheme||busy)return;
        if(draft!==savedCss)draftsByTheme.set(activeTheme,draft);
        else draftsByTheme.delete(activeTheme);
        clearTimeout(deleteConfirmTimer.current);
        setConfirmDeleteId('');
        setJustSaved(false);
        setErrorMsg('');
        const cached=loadedByTheme.get(nextTheme);
        const meta=themes.find(item=>item.id===nextTheme);
        if(cached){
          setSavedCss(cached.css);
          setBuiltinCss(cached.builtinCss||'');
          setThemeModified(Boolean(cached.modified));
          setCssPath(cached.path||meta?.path||'');
          setDraft(draftsByTheme.has(nextTheme)?draftsByTheme.get(nextTheme):cached.css);
        }else{
          if(draftsByTheme.has(nextTheme))setDraft(draftsByTheme.get(nextTheme));
          if(meta?.path)setCssPath(meta.path);
        }
        try{
          await env.change({customCssTheme:nextTheme});
          await syncFromDisk(nextTheme);
        }catch(error){
          setErrorMsg(error?.message||text('保存自定义样式失败','Failed to save custom CSS'));
        }
      };
      const handleSave=async(nextValue=draft)=>{
        if(busy||typeof env.saveCustomCss!=='function')return;
        const targetId=activeTheme;
        setBusyAction('save');setErrorMsg('');
        try{
          const res=await env.saveCustomCss(nextValue,targetId);
          const stored=typeof res?.css==='string'?res.css:nextValue;
          const nextBuiltinCss=typeof res?.builtinCss==='string'?res.builtinCss:builtinCss;
          const nextMod=typeof res?.modified==='boolean'?res.modified:(isBuiltinPreset&&nextBuiltinCss?normCss(stored)!==normCss(nextBuiltinCss):false);
          draftsByTheme.delete(targetId);
          setSavedCss(stored);
          setDraft(stored);
          setThemeModified(nextMod);
          if(typeof res?.builtinCss==='string')setBuiltinCss(res.builtinCss);
          if(res?.path)setCssPath(res.path);
          if(Array.isArray(res?.themes)&&res.themes.length)setThemes(res.themes);
          loadedByTheme.set(targetId,{css:stored,path:res?.path||cssPath,builtinCss:nextBuiltinCss,modified:nextMod});
          setJustSaved(true);
          setTimeout(()=>{setJustSaved(false);},1500);
        }catch(error){
          setErrorMsg(error?.message||text('保存自定义样式失败','Failed to save custom CSS'));
        }finally{setBusyAction('');}
      };
      const handleCreateTheme=async()=>{
        const trimmed=newThemeName.trim();
        if(!trimmed||busy||typeof env.createCustomCssTheme!=='function')return;
        if(draft!==savedCss)draftsByTheme.set(activeTheme,draft);
        else draftsByTheme.delete(activeTheme);
        setBusyAction('create');setErrorMsg('');
        try{
          const res=await env.createCustomCssTheme(trimmed);
          applyThemeResponse(res,res?.themeId,{forceDraft:true});
          setCreating(false);
          setNewThemeName('');
          setJustSaved(false);
          setConfirmDeleteId('');
        }catch(error){
          setErrorMsg(error?.message||text('创建主题失败','Failed to create theme'));
        }finally{setBusyAction('');}
      };
      const handleResetTheme=async()=>{
        if(busy||!isBuiltinPreset||typeof env.resetCustomCssTheme!=='function')return;
        const targetId=activeTheme;
        setBusyAction('reset');setErrorMsg('');
        try{
          const res=await env.resetCustomCssTheme(targetId);
          applyThemeResponse(res,targetId,{forceDraft:true});
          setJustSaved(false);
        }catch(error){
          setErrorMsg(error?.message||text('还原预设失败','Failed to reset preset'));
        }finally{setBusyAction('');}
      };
      const handleDeleteTheme=async()=>{
        if(busy||isBuiltinTheme||typeof env.deleteCustomCssTheme!=='function')return;
        const targetId=activeTheme;
        if(confirmDeleteId!==targetId){
          setConfirmDeleteId(targetId);
          clearTimeout(deleteConfirmTimer.current);
          deleteConfirmTimer.current=setTimeout(()=>{setConfirmDeleteId(prev=>prev===targetId?'':prev);},4000);
          return;
        }
        clearTimeout(deleteConfirmTimer.current);
        setConfirmDeleteId('');
        setBusyAction('delete');setErrorMsg('');
        try{
          const res=await env.deleteCustomCssTheme(targetId);
          draftsByTheme.delete(targetId);
          loadedByTheme.delete(targetId);
          applyThemeResponse(res,res?.activeTheme||'default');
          setJustSaved(false);
        }catch(error){
          setErrorMsg(error?.message||text('删除主题失败','Failed to delete theme'));
        }finally{setBusyAction('');}
      };
      const fallbackPath=isDefaultTheme
        ?'~/.gemini/antigravity/plugin_data/agy-powertools/custom.css'
        :`~/.gemini/antigravity/plugin_data/agy-powertools/themes/${activeTheme}.css`;
      const copyPathValue=cssPath||activeThemeMeta?.path||fallbackPath;
      const buildAgentCssPrompt=(resolvedPath=copyPathValue)=>{
        const targetPath=resolvedPath||fallbackPath;
        const themeName=themeDisplayName(activeThemeMeta||activeTheme);
        if(lang!=='zh-CN'&&lang!=='zh-TW'){
          return [
            'Help me customize my Antigravity UI by editing the active Agy Powertools CSS theme file.',
            `Active theme: ${themeName} (${activeTheme})`,
            `Target file (preserved across plugin updates, hot-reloads automatically within ~4s without restart, max 256 KB): ${targetPath}`,
            'Reference guide (stable DOM selectors, body[data-agy-theme] & --onyx-* variables): ~/.gemini/config/plugins/agy-powertools/docs/CUSTOM_CSS_AGENT.md',
            'Common stable selectors & theme tokens:',
            '- Theme variables scope: :root, body, body[data-agy-theme] (light) and :root.dark, :root.dark body, :root.dark body[data-agy-theme], body.dark, body[data-agy-theme].dark (dark)',
            '- Core surface tokens: --background, --card, --sidebar, --border, --primary, and --onyx-frame / --onyx-well / --onyx-raised / --onyx-selected / --onyx-key (use !important on custom-property overrides)',
            '- Sidebar archive hover button: .agy-row-actions [data-testid="conversation-archive-button"]',
            '- Model selector menu: [data-testid="model-selector-panel"]',
            '- Composer card: .surface-composer-card',
            '- User message bubble: [data-testid="user-input-step"]',
            '- Powertools dashboard: [data-agy-management-page]',
            'Please read the existing target CSS file first, keep my existing rules intact unless requested otherwise, add concise commented CSS, and never hide [data-agy-management-page] or core Settings controls.',
            'My UI customization request:'
          ].join('\n');
        }
        const zhPrompt=[
          '请帮我通过编辑 Agy Powertools 当前主题的自定义样式文件来调整 Antigravity 界面。',
          `当前主题：${themeName} (${activeTheme})`,
          `目标文件（更新插件不会被覆盖，保存后约 4 秒内自动热生效、无需重启，上限 256 KB）：${targetPath}`,
          '选择器速查、主题变量与参考文档：~/.gemini/config/plugins/agy-powertools/docs/CUSTOM_CSS_AGENT.md',
          '常用稳定 DOM 选择器与主题变量：',
          '- 主题变量作用域：:root, body, body[data-agy-theme]（浅色）与 :root.dark, :root.dark body, :root.dark body[data-agy-theme], body.dark, body[data-agy-theme].dark（深色）',
          '- 核心表面变量：--background, --card, --sidebar, --border, --primary 及 --onyx-frame / --onyx-well / --onyx-raised / --onyx-selected / --onyx-key（变量覆写需带 !important）',
          '- 侧栏会话行悬停归档按钮：.agy-row-actions [data-testid="conversation-archive-button"]',
          '- 模型选择菜单：[data-testid="model-selector-panel"]',
          '- 对话输入框卡片：.surface-composer-card',
          '- 用户消息气泡：[data-testid="user-input-step"]',
          '- Powertools 管理页：[data-agy-management-page]',
          '请先读取现有的目标样式文件，保留我已有规则，按需求补充简洁带注释的 CSS，注意不要隐藏或遮挡 [data-agy-management-page] 设置页与核心交互按钮。',
          '我的界面调整需求是：'
        ].join('\n');
        return lang==='zh-TW'&&typeof globalThis.__agyToZhTw==='function'?globalThis.__agyToZhTw(zhPrompt):zhPrompt;
      };
      const handleCopy=async key=>{
        setErrorMsg('');
        try{
          if(typeof navigator?.clipboard?.writeText!=='function')throw new Error('clipboard-unavailable');
          let resolvedPath=cssPath||activeThemeMeta?.path||'';
          if(!resolvedPath&&typeof env.loadCustomCss==='function'){
            try{
              const res=await env.loadCustomCss(activeTheme);
              if(res?.path){resolvedPath=res.path;setCssPath(res.path);}
            }catch{}
          }else if(isBuiltinPreset&&typeof env.loadCustomCss==='function'){
            void env.loadCustomCss(activeTheme).catch(()=>{});
          }
          const finalPath=resolvedPath||fallbackPath;
          const content=key==='path'?finalPath:buildAgentCssPrompt(finalPath);
          await navigator.clipboard.writeText(content);
          setCopiedKey(key);
          setTimeout(()=>{setCopiedKey(prev=>prev===key?'':prev);},1500);
        }catch{
          setErrorMsg(text('复制失败，请重试','Copy failed. Try again.'));
        }
      };
      const hasSaved=Boolean(savedCss&&savedCss.trim());
      const themeItems=themes.map(item=>[item.id,themeDisplayName(item)]);
      return [
        h(UP,{
          key:'customCss-row',
          label:text('自定义样式 (CSS)','Custom CSS'),
          description:text('通过本地 custom.css 自定义界面，更新不覆盖、自动热生效。','Customize UI via local custom.css; preserved on updates and hot-reloaded.'),
          'data-testid':'agy-setting-row-customCss',
          rightElement:h('div',{style:{display:'inline-flex',alignItems:'center',gap:8,flexWrap:'wrap',justifyContent:'flex-end'}},
            cssEnabled&&hasSaved&&h('span',{className:'pt-proxy-cand-tag','data-tone':'ok','data-testid':'agy-custom-css-badge'},fmtSize(byteLen)),
            cssEnabled&&h(Uy,{variant:'secondary',size:'sm',type:'button','data-testid':'agy-custom-css-toggle-editor',onClick:()=>{setExpanded(v=>!v);}},expanded?text('收起','Collapse'):text('编辑','Edit')),
            h(XP,{
              checked:cssEnabled,
              onCheckedChange:next=>{setExpanded(Boolean(next));void env.change({customCssEnabled:next});},
              'aria-label':text('启用自定义样式','Enable custom CSS'),
              'data-testid':'agy-setting-customCssEnabled'
            }))
        }),
        cssEnabled&&expanded&&h('div',{key:'customCss-editor',className:'pt-bubble-panel','data-testid':'agy-setting-row-customCssEditor'},
          h('div',{className:'pt-css-bar'},
            h('div',{className:'pt-css-theme'},
              h('span',{className:'pt-css-label'},text('主题','Theme')),
              h(Select,{
                value:activeTheme,
                onChange:nextTheme=>{void handleThemeSwitch(nextTheme);},
                label:text('主题','Theme'),
                testId:'agy-custom-css-theme-select',
                disabled:busy,
                preserveValueText:true,
                items:themeItems
              }),
              h(Uy,{
                variant:'ghost',
                size:'sm',
                type:'button',
                disabled:busy,
                'data-testid':'agy-custom-css-new-theme',
                onClick:()=>{setCreating(v=>!v);setErrorMsg('');setConfirmDeleteId('');}
              },text('+ 新建','+ New'))),
            h('div',{className:'pt-css-btns'},
              h(Uy,{
                variant:'ghost',
                size:'sm',
                type:'button',
                'data-pt-tip':copyPathValue,
                'data-pt-tip-mono':'true',
                'data-testid':'agy-custom-css-copy-path',
                onClick:()=>{void handleCopy('path');}
              },copiedKey==='path'?text('已复制','Copied'):text('复制路径','Copy path')),
              h(Uy,{
                variant:'secondary',
                size:'sm',
                type:'button',
                'data-testid':'agy-custom-css-copy-ai-prompt',
                onClick:()=>{void handleCopy('ai');}
              },copiedKey==='ai'?text('已复制','Copied'):text('复制 Agent 提示词','Copy Agent prompt')))),
          creating&&h('div',{className:'pt-css-create-row','data-testid':'agy-custom-css-create-row'},
            h('input',{
              type:'text',
              className:'pt-css-create-input',
              value:newThemeName,
              maxLength:40,
              disabled:busy,
              placeholder:text('主题名称','Theme name'),
              'aria-label':text('主题名称','Theme name'),
              'data-testid':'agy-custom-css-new-theme-input',
              onChange:e=>{setNewThemeName(e?.target?.value??'');setErrorMsg('');},
              onKeyDown:e=>{
                if(e.key==='Enter'){e.preventDefault();void handleCreateTheme();}
                else if(e.key==='Escape'){e.preventDefault();setCreating(false);setNewThemeName('');setErrorMsg('');}
              }
            }),
            h(Uy,{
              variant:'primary',
              size:'sm',
              type:'button',
              disabled:busy||!newThemeName.trim(),
              'data-testid':'agy-custom-css-create-confirm',
              onClick:()=>{void handleCreateTheme();}
            },text('创建','Create')),
            h(Uy,{
              variant:'ghost',
              size:'sm',
              type:'button',
              disabled:busy,
              'data-testid':'agy-custom-css-create-cancel',
              onClick:()=>{setCreating(false);setNewThemeName('');setErrorMsg('');}
            },text('取消','Cancel'))),
          h('textarea',{
            className:'pt-css-editor',
            value:draft,
            spellCheck:false,
            rows:7,
            'aria-label':text('自定义样式编辑器','Custom CSS editor'),
            'data-testid':'agy-custom-css-textarea',
            placeholder:text('/* 示例：隐藏侧栏会话行悬停时的归档按钮（三点更多菜单保留） */\n.agy-row-actions [data-testid="conversation-archive-button"] {\n  display: none !important;\n}','/* Example: hide the sidebar row hover archive button (kept in the more menu) */\n.agy-row-actions [data-testid="conversation-archive-button"] {\n  display: none !important;\n}'),
            onChange:e=>{
              const nextVal=e?.target?.value??'';
              setDraft(nextVal);
              if(nextVal!==savedCss)draftsByTheme.set(activeTheme,nextVal);
              else draftsByTheme.delete(activeTheme);
              setJustSaved(false);
              setErrorMsg('');
            },
            onKeyDown:e=>{
              if((e.ctrlKey||e.metaKey)&&String(e.key||'').toLowerCase()==='s'){
                e.preventDefault();
                if(!overLimit&&dirty)void handleSave(draft);
              }
            }
          }),
          h('div',{className:'pt-css-actions'},
            h('div',{className:'pt-css-meta'},
              h('span',{className:'pt-muted tabular-nums',style:overLimit?{color:'var(--error)'}:undefined,'data-testid':'agy-custom-css-size'},`${fmtSize(byteLen)} / ${fmtSize(maxBytes)}`),
              dirty&&h('span',{className:'pt-proxy-cand-tag','data-tone':'warning','data-testid':'agy-custom-css-dirty'},text('未保存','Unsaved')),
              isBuiltinPreset&&themeModified&&h('span',{className:'pt-proxy-cand-tag','data-testid':'agy-custom-css-modified'},text('已修改','Modified'))),
            h('div',{className:'pt-css-btns'},
              !isBuiltinTheme&&h(Uy,{
                variant:confirmDeleteId===activeTheme?'secondary':'ghost',
                size:'sm',
                type:'button',
                disabled:busy,
                style:confirmDeleteId===activeTheme?{color:'var(--error)'}:undefined,
                'data-testid':'agy-custom-css-delete-theme',
                onClick:()=>{void handleDeleteTheme();}
              },confirmDeleteId===activeTheme?text('确认删除','Confirm delete'):text('删除','Delete')),
              showResetPreset&&h(Uy,{
                variant:'ghost',
                size:'sm',
                type:'button',
                disabled:busy,
                'data-testid':'agy-custom-css-reset-theme',
                onClick:()=>{void handleResetTheme();}
              },text('还原预设','Reset preset')),
              !isBuiltinPreset&&(draft||savedCss)&&h(Uy,{
                variant:'ghost',
                size:'sm',
                type:'button',
                disabled:busy,
                'data-testid':'agy-custom-css-clear',
                onClick:()=>{void handleSave('');}
              },text('清空','Clear')),
              h(Uy,{
                variant:'secondary',
                size:'sm',
                type:'button',
                disabled:busy||overLimit||!dirty,
                'data-testid':'agy-custom-css-save',
                onClick:()=>{void handleSave(draft);}
              },busyAction==='save'?text('保存中…','Saving…'):justSaved?text('已保存','Saved'):text('保存','Save')))),
          errorMsg&&h('div',{role:'alert',className:'pt-muted',style:{color:'var(--error)'},'data-testid':'agy-custom-css-error'},errorMsg))
      ];
    }
    function MacDirectLauncherSetting(){
      useData();
      const status=env.macDirectLauncher?.()||null;
      const exists=Boolean(status?.exists);
      const cliCommand=status?.cliCommand||'node "$HOME/.gemini/config/plugins/agy-powertools/scripts/launch-macos.mjs"';
      const [busy,setBusy]=R.useState('');
      const [feedback,setFeedback]=R.useState(null);
      const [copied,setCopied]=R.useState(false);
      R.useEffect(()=>{void env.refreshMacDirectLauncher?.().catch(()=>{});},[]);
      const handleCreate=async()=>{
        if(busy||typeof env.createMacDirectLauncher!=='function')return;
        setBusy('create');setFeedback(null);
        try{
          await env.createMacDirectLauncher();
          setFeedback({tone:'ok',text:text('已创建 ~/Applications/Antigravity (Powertools).app，现在可从 Spotlight 或 Launchpad 一次直启。','Created ~/Applications/Antigravity (Powertools).app. Launch directly from Spotlight or Launchpad.')});
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('创建启动图标失败，请确认已安装 Antigravity.app。','Failed to create launcher app. Ensure Antigravity.app is installed.')});
        }finally{setBusy('');}
      };
      const handleRemove=async()=>{
        if(busy||typeof env.removeMacDirectLauncher!=='function')return;
        setBusy('remove');setFeedback(null);
        try{
          await env.removeMacDirectLauncher();
          setFeedback({tone:'ok',text:text('已删除 ~/Applications/Antigravity (Powertools).app。','Deleted ~/Applications/Antigravity (Powertools).app.')});
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('删除启动图标失败。','Failed to delete launcher app.')});
        }finally{setBusy('');}
      };
      const handleReveal=async()=>{
        if(busy||typeof env.revealMacDirectLauncher!=='function')return;
        setBusy('reveal');
        try{
          const res=await env.revealMacDirectLauncher();
          if(res&&res.ok===false){
            setFeedback({tone:'error',text:res.reason||text('无法在 Finder 中打开启动图标。','Could not reveal launcher app in Finder.')});
          }
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('无法在 Finder 中打开启动图标。','Could not reveal launcher app in Finder.')});
        }finally{setBusy('');}
      };
      const handleCopyCli=async()=>{
        try{
          if(typeof navigator?.clipboard?.writeText!=='function')throw new Error('clipboard-unavailable');
          await navigator.clipboard.writeText(cliCommand);
          setCopied(true);
          setFeedback({tone:'ok',text:text('已复制直启命令，可用于终端、Raycast 或 Alfred。','Launch command copied for Terminal, Raycast, or Alfred.')});
          setTimeout(()=>{setCopied(false);},1800);
        }catch{
          setFeedback({tone:'error',text:text('复制直启命令失败。','Failed to copy launch command.')});
        }
      };
      const feedbackEl=feedback?h('div',{
        className:'pt-about-sub',
        'data-tone':feedback.tone==='error'?'error':'ok',
        role:feedback.tone==='error'?'alert':'status',
        'data-testid':'agy-mac-launcher-feedback',
        style:{paddingTop:4}
      },feedback.text):null;
      return h(UP,{
        label:text('macOS 一次直启图标','macOS direct-launch app'),
        description:text('在 ~/Applications 生成直启图标，从 Spotlight/Launchpad 一次直启（固定到 Dock 运行时会出现第二个原版图标，删除即可移除）。','Create ~/Applications/Antigravity (Powertools).app to launch from Spotlight or Launchpad in one step (Dock pinning shows a second running icon; delete to remove cleanly).'),
        'data-testid':'agy-setting-row-macDirectLauncher',
        extraContent:feedbackEl,
        rightElement:h('div',{style:{display:'inline-flex',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}},
          !exists
            ?h(Uy,{
                variant:'primary',size:'sm',type:'button',disabled:Boolean(busy),
                'data-testid':'agy-mac-launcher-create',
                onClick:()=>{void handleCreate();}
              },busy==='create'?text('创建中…','Creating…'):text('创建启动图标','Create launcher app'))
            :h(R.Fragment,null,
                h(Uy,{
                  variant:'secondary',size:'sm',type:'button',disabled:Boolean(busy),
                  'data-testid':'agy-mac-launcher-reveal',
                  onClick:()=>{void handleReveal();}
                },text('在 Finder 中显示','Reveal in Finder')),
                h(Uy,{
                  variant:'ghost',size:'sm',type:'button',disabled:Boolean(busy),
                  'data-testid':'agy-mac-launcher-remove',
                  onClick:()=>{void handleRemove();}
                },busy==='remove'?text('删除中…','Deleting…'):text('删除启动图标','Delete launcher app'))),
          h(Uy,{
            variant:'ghost',size:'sm',type:'button',
            'data-testid':'agy-mac-launcher-copy-cli',
            'data-pt-tip':cliCommand,
            'data-pt-tip-mono':'true',
            onClick:()=>{void handleCopyCli();}
          },copied?text('已复制命令','Command copied'):text('复制直启命令','Copy launch command')))
      });
    }
    function WindowsDirectLauncherSetting(){
      useData();
      const status=env.windowsDirectLauncher?.()||null;
      const exists=Boolean(status?.exists);
      const cliCommand=status?.cliCommand||'node "%USERPROFILE%\\.gemini\\config\\plugins\\agy-powertools\\scripts\\launch-windows.mjs"';
      const [busy,setBusy]=R.useState('');
      const [feedback,setFeedback]=R.useState(null);
      const [copied,setCopied]=R.useState(false);
      R.useEffect(()=>{void env.refreshWindowsDirectLauncher?.().catch(()=>{});},[]);
      const handleCreate=async()=>{
        if(busy||typeof env.createWindowsDirectLauncher!=='function')return;
        setBusy('create');setFeedback(null);
        try{
          await env.createWindowsDirectLauncher();
          setFeedback({tone:'ok',text:text('已在桌面创建 Antigravity (Powertools).lnk，双击即可直接启动并应用当前代理配置。','Created Antigravity (Powertools).lnk on your Desktop. Double-click to launch directly with your proxy settings.')});
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('创建桌面快捷方式失败，请确认已安装 Antigravity 与 Node.js。','Failed to create desktop shortcut. Ensure Antigravity and Node.js are installed.')});
        }finally{setBusy('');}
      };
      const handleRemove=async()=>{
        if(busy||typeof env.removeWindowsDirectLauncher!=='function')return;
        setBusy('remove');setFeedback(null);
        try{
          await env.removeWindowsDirectLauncher();
          setFeedback({tone:'ok',text:text('已删除桌面快捷方式 Antigravity (Powertools).lnk。','Deleted desktop shortcut Antigravity (Powertools).lnk.')});
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('删除桌面快捷方式失败。','Failed to delete desktop shortcut.')});
        }finally{setBusy('');}
      };
      const handleReveal=async()=>{
        if(busy||typeof env.revealWindowsDirectLauncher!=='function')return;
        setBusy('reveal');
        try{
          const res=await env.revealWindowsDirectLauncher();
          if(res&&res.ok===false){
            setFeedback({tone:'error',text:res.reason||text('无法在文件资源管理器中定位快捷方式。','Could not reveal shortcut in File Explorer.')});
          }
        }catch(error){
          setFeedback({tone:'error',text:error?.message||text('无法在文件资源管理器中定位快捷方式。','Could not reveal shortcut in File Explorer.')});
        }finally{setBusy('');}
      };
      const handleCopyCli=async()=>{
        try{
          if(typeof navigator?.clipboard?.writeText!=='function')throw new Error('clipboard-unavailable');
          await navigator.clipboard.writeText(cliCommand);
          setCopied(true);
          setFeedback({tone:'ok',text:text('已复制直启命令，可用于终端或自定义快捷方式。','Launch command copied for Terminal or custom shortcuts.')});
          setTimeout(()=>{setCopied(false);},1800);
        }catch{
          setFeedback({tone:'error',text:text('复制直启命令失败。','Failed to copy launch command.')});
        }
      };
      const feedbackEl=feedback?h('div',{
        className:'pt-about-sub',
        'data-tone':feedback.tone==='error'?'error':'ok',
        role:feedback.tone==='error'?'alert':'status',
        'data-testid':'agy-win-launcher-feedback',
        style:{paddingTop:4}
      },feedback.text):null;
      return h(UP,{
        label:text('Windows 一次直启快捷方式','Windows direct-launch shortcut'),
        description:text('在桌面创建 Antigravity (Powertools).lnk，双击一次直启并直接带入独立代理与调试端口，避免无 TUN 冷启动后再重启。','Create Antigravity (Powertools).lnk on your Desktop to launch directly with application proxy and debug flags in one step, avoiding a cold-start relaunch without TUN.'),
        'data-testid':'agy-setting-row-windowsDirectLauncher',
        extraContent:feedbackEl,
        rightElement:h('div',{style:{display:'inline-flex',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'flex-end'}},
          !exists
            ?h(Uy,{
                variant:'primary',size:'sm',type:'button',disabled:Boolean(busy),
                'data-testid':'agy-win-launcher-create',
                onClick:()=>{void handleCreate();}
              },busy==='create'?text('创建中…','Creating…'):text('创建桌面快捷方式','Create desktop shortcut'))
            :h(R.Fragment,null,
                h(Uy,{
                  variant:'secondary',size:'sm',type:'button',disabled:Boolean(busy),
                  'data-testid':'agy-win-launcher-reveal',
                  onClick:()=>{void handleReveal();}
                },text('在资源管理器中显示','Show in Explorer')),
                h(Uy,{
                  variant:'ghost',size:'sm',type:'button',disabled:Boolean(busy),
                  'data-testid':'agy-win-launcher-remove',
                  onClick:()=>{void handleRemove();}
                },busy==='remove'?text('删除中…','Deleting…'):text('删除快捷方式','Delete shortcut'))),
          h(Uy,{
            variant:'ghost',size:'sm',type:'button',
            'data-testid':'agy-win-launcher-copy-cli',
            'data-pt-tip':cliCommand,
            'data-pt-tip-mono':'true',
            onClick:()=>{void handleCopyCli();}
          },copied?text('已复制命令','Command copied'):text('复制直启命令','Copy launch command')))
      });
    }
    const AI_PROTOCOL_DEFAULTS={
      openai:'https://api.openai.com/v1',
      'openai-responses':'https://api.openai.com/v1',
      anthropic:'https://api.anthropic.com/v1',
      gemini:'https://generativelanguage.googleapis.com/v1beta'
    };
    const aiProtocolOptions=()=>[
      ['openai',text('OpenAI 兼容','OpenAI-compatible'),AI_PROTOCOL_DEFAULTS.openai],
      ['openai-responses','OpenAI Responses',AI_PROTOCOL_DEFAULTS['openai-responses']],
      ['anthropic',text('Anthropic 兼容','Anthropic-compatible'),AI_PROTOCOL_DEFAULTS.anthropic],
      ['gemini',text('Gemini 兼容','Gemini-compatible'),AI_PROTOCOL_DEFAULTS.gemini]
    ];
    const parseModelsCsv=raw=>{
      const seen=new Set(),out=[];
      for(const part of String(raw||'').split(/[,\n]/)){
        const clean=part.trim();
        if(!clean||seen.has(clean))continue;
        seen.add(clean);
        out.push(clean);
      }
      return out;
    };
    const providerHostOf=rawUrl=>{
      const trimmed=String(rawUrl||'').trim();
      if(!trimmed)return '';
      try{
        const u=new URL(trimmed);
        return u.port?`${u.hostname}:${u.port}`:u.hostname;
      }catch{
        return trimmed.replace(/^https?:\/\//i,'').split('/')[0]||trimmed;
      }
    };
    const validateProviderUrl=raw=>{
      const trimmed=String(raw||'').trim();
      if(!trimmed)return '';
      if(/[\x00-\x1f\x7f\s]/.test(trimmed)||trimmed.length>512||trimmed.includes('?')||trimmed.includes('#'))return text('地址格式无效，请使用不含凭据、查询参数与锚点的 http:// 或 https:// 地址。','Invalid URL. Use http:// or https:// without credentials, query, or hash.');
      try{
        const u=new URL(trimmed);
        if((u.protocol!=='http:'&&u.protocol!=='https:')||!u.hostname||u.username||u.password||u.search||u.hash)return text('地址格式无效，请使用不含凭据、查询参数与锚点的 http:// 或 https:// 地址。','Invalid URL. Use http:// or https:// without credentials, query, or hash.');
        return '';
      }catch{
        return text('地址格式无效，请使用不含凭据、查询参数与锚点的 http:// 或 https:// 地址。','Invalid URL. Use http:// or https:// without credentials, query, or hash.');
      }
    };
    const providerEndpointKey=({protocol,baseUrl,apiKey})=>{
      try{
        const url=new URL(baseUrl.trim()||AI_PROTOCOL_DEFAULTS[protocol]);
        return JSON.stringify([protocol,url.origin,url.pathname.replace(/\/+$/,''),String(apiKey||'').trim()]);
      }catch{
        return null;
      }
    };
    function AiProviderModal({open,provider,onSaved,onClose}){
      const isEdit=Boolean(provider?.id);
      const protocols=aiProtocolOptions();
      const [name,setName]=R.useState(()=>provider?.name||'');
      const [protocol,setProtocol]=R.useState(()=>AI_PROTOCOL_DEFAULTS[provider?.protocol]?provider.protocol:'openai');
      const [baseUrl,setBaseUrl]=R.useState(()=>provider?.baseUrl||'');
      const [apiKey,setApiKey]=R.useState(()=>provider?.apiKey||'');
      const [showKey,setShowKey]=R.useState(false);
      const [modelsText,setModelsText]=R.useState(()=>Array.isArray(provider?.models)?provider.models.join(', '):'');
      const [fetchedCatalog,setFetchedCatalog]=R.useState(null);
      const [pickerOpen,setPickerOpen]=R.useState(false);
      const [fetchSearch,setFetchSearch]=R.useState('');
      const [fetchingModels,setFetchingModels]=R.useState(false);
      const [testingConn,setTestingConn]=R.useState(false);
      const [saving,setSaving]=R.useState(false);
      const [feedback,setFeedback]=R.useState(null);

      R.useEffect(()=>{
        if(!open)return;
        activeModalCount++;
        return()=>{activeModalCount=Math.max(0,activeModalCount-1);};
      },[open]);
      R.useEffect(()=>{
        if(!open)return;
        setName(provider?.name||'');
        setProtocol(AI_PROTOCOL_DEFAULTS[provider?.protocol]?provider.protocol:'openai');
        setBaseUrl(provider?.baseUrl||'');
        setApiKey(provider?.apiKey||'');
        setShowKey(false);
        setModelsText(Array.isArray(provider?.models)?provider.models.join(', '):'');
        setFetchedCatalog(null);
        setPickerOpen(false);
        setFetchSearch('');
        setFeedback(null);
      },[open,provider?.id]);
      R.useEffect(()=>{
        if(!open)return;
        const onKey=e=>{if(e.key==='Escape'&&!saving){e.preventDefault();onClose?.();}};
        globalThis.window?.addEventListener?.('keydown',onKey,true);
        return()=>globalThis.window?.removeEventListener?.('keydown',onKey,true);
      },[open,saving,onClose]);

      if(!open)return null;

      const defaultUrl=AI_PROTOCOL_DEFAULTS[protocol]||AI_PROTOCOL_DEFAULTS.openai;
      const endpointKey=providerEndpointKey({protocol,baseUrl,apiKey});
      const catalog=fetchedCatalog?.endpointKey===endpointKey?fetchedCatalog:null;
      const fetchedModels=catalog?.models||[];
      const selectedModels=parseModelsCsv(modelsText);
      const selectedSet=new Set(selectedModels);
      const q=fetchSearch.trim().toLowerCase();
      const filteredFetched=fetchedModels.filter(m=>!q||m.toLowerCase().includes(q));
      const allFilteredSelected=filteredFetched.length>0&&filteredFetched.every(m=>selectedSet.has(m));

      const toggleFetchedModel=modelId=>{
        const list=parseModelsCsv(modelsText);
        const idx=list.indexOf(modelId);
        if(idx>=0)list.splice(idx,1);
        else list.push(modelId);
        setModelsText(list.join(', '));
      };
      const selectAllMatching=()=>{
        if(!filteredFetched.length)return;
        const list=parseModelsCsv(modelsText);
        const set=new Set(list);
        for(const m of filteredFetched){if(!set.has(m)){set.add(m);list.push(m);}}
        setModelsText(list.join(', '));
      };
      const handleFetchModels=async()=>{
        if(fetchingModels||saving)return;
        const urlErr=validateProviderUrl(baseUrl);
        if(urlErr){setFeedback({tone:'error',text:urlErr});return;}
        const effectiveUrl=String(baseUrl||'').trim()||defaultUrl;
        setFetchingModels(true);setFeedback(null);
        try{
          const res=await env.betaAiListModels?.({
            protocol,
            baseUrl:effectiveUrl,
            apiKey:String(apiKey||'').trim(),
            ...(provider?.id?{providerId:provider.id}:{})
          });
          if(res?.ok){
            const list=Array.isArray(res.models)?res.models.map(m=>String(m||'').trim()).filter(Boolean):[];
            setFetchedCatalog({endpointKey,models:list,modelMeta:res.modelMeta||{}});
            if(list.length){
              setFetchSearch('');
              setPickerOpen(true);
              setFeedback({tone:'ok',text:`${text('已获取模型','Fetched models')}: ${list.length}`});
            }else{
              setPickerOpen(false);
              setFeedback({tone:'error',text:text('接口未返回可用模型','No models returned')});
            }
          }else{
            setFeedback({tone:'error',text:res?.error||text('拉取模型列表失败','Failed to fetch models')});
          }
        }catch(err){
          setFeedback({tone:'error',text:err?.message||text('拉取模型列表失败','Failed to fetch models')});
        }finally{setFetchingModels(false);}
      };
      const handleTestConnection=async()=>{
        if(testingConn||saving)return;
        const urlErr=validateProviderUrl(baseUrl);
        if(urlErr){setFeedback({tone:'error',text:urlErr});return;}
        const effectiveUrl=String(baseUrl||'').trim()||defaultUrl;
        const firstModel=parseModelsCsv(modelsText)[0]||'';
        setTestingConn(true);setFeedback(null);
        try{
          const res=await env.betaAiTest?.({
            protocol,
            baseUrl:effectiveUrl,
            apiKey:String(apiKey||'').trim(),
            model:firstModel,
            ...(provider?.id?{providerId:provider.id}:{})
          });
          if(res?.ok){
            const ms=Number(res.latencyMs)||0;
            const detail=res.model?`${ms} ms, ${res.model}`:`${ms} ms`;
            setFeedback({tone:'ok',text:`${text('连接成功','Connection test succeeded')} (${detail})`});
          }else{
            setFeedback({tone:'error',text:res?.error||text('连通性测试失败','Connection test failed')});
          }
        }catch(err){
          setFeedback({tone:'error',text:err?.message||text('连通性测试失败','Connection test failed')});
        }finally{setTestingConn(false);}
      };
      const handleSubmit=async e=>{
        e?.preventDefault?.();
        if(saving||fetchingModels)return;
        const cleanName=String(name||'').trim();
        if(!cleanName){setFeedback({tone:'error',text:text('请填写供应商名称','Enter a provider name')});return;}
        const urlErr=validateProviderUrl(baseUrl);
        if(urlErr){setFeedback({tone:'error',text:urlErr});return;}
        const effectiveUrl=String(baseUrl||'').trim()||defaultUrl;
        const models=parseModelsCsv(modelsText);
        const savedMeta=provider&&providerEndpointKey(provider)===endpointKey?provider.modelMeta||{}:{};
        const modelMeta=catalog&&Object.fromEntries(models.flatMap(model=>{
          const fetched=Object.hasOwn(catalog.modelMeta,model)?catalog.modelMeta[model]:undefined;
          const saved=Object.hasOwn(savedMeta,model)?savedMeta[model]:undefined;
          return fetched||saved?[[model,{...fetched,...saved}]]:[];
        }));
        setSaving(true);setFeedback(null);
        try{
          const res=await env.betaProviderSave?.({
            ...(provider?.id?{id:provider.id}:{}),
            name:cleanName,
            protocol,
            baseUrl:effectiveUrl,
            apiKey:String(apiKey||'').trim(),
            models,
            ...(modelMeta?{modelMeta}:{})
          });
          if(res?.ok){
            onSaved?.(res);
            onClose?.();
          }else{
            setFeedback({tone:'error',text:res?.error||text('保存供应商失败','Failed to save provider')});
          }
        }catch(err){
          setFeedback({tone:'error',text:err?.message||text('保存供应商失败','Failed to save provider')});
        }finally{setSaving(false);}
      };

      const modalTitle=isEdit?text('编辑供应商','Edit provider'):text('自定义供应商','Custom provider');
      const modalNode=h('div',{className:'pt-acct-modal-backdrop',onMouseDown:e=>{if(e.target===e.currentTarget&&!saving)onClose?.();}},
        h('div',{
          role:'dialog','aria-modal':'true','aria-label':modalTitle,
          'data-testid':'agy-ai-provider-modal','data-agy-powertools-root':'ai-provider-modal',
          className:'pt-acct-modal-card pt-provider-modal'
        },
          h('div',{className:'pt-row'},
            h('div',{className:'pt-provider-modal-title'},h(ProviderCubeIcon),h('span',null,modalTitle)),
            h(Uy,{variant:'ghost',size:'icon',type:'button',disabled:saving,'aria-label':t('关闭'),'data-testid':'agy-provider-close',onClick:onClose},icon('close',16))),
          h('form',{className:'pt-provider-form',onSubmit:e=>{void handleSubmit(e);}},
            h('div',{className:'pt-proxy-field'},
              h('span',{className:'pt-proxy-field-label'},text('名称','Name')),
              h('input',{
                className:'pt-acct-input',type:'text',maxLength:80,
                'aria-label':text('名称','Name'),
                placeholder:text('例如 My Relay','e.g. My Relay'),
                value:name,
                'data-testid':'agy-provider-name',
                onChange:e=>{setName(e.target.value);if(feedback?.tone==='error')setFeedback(null);}
              })),
            h('div',{className:'pt-proxy-field'},
              h('span',{className:'pt-proxy-field-label'},text('协议','Protocol')),
              h('div',{className:'pt-price-mode pt-provider-proto-bar',role:'group','aria-label':text('协议','Protocol'),'data-testid':'agy-provider-protocol'},
                ...protocols.map(([key,label])=>h('button',{
                  key,type:'button',className:'pt-price-mode-btn',
                  'aria-pressed':protocol===key,
                  'data-testid':`agy-provider-proto-${key}`,
                  onClick:()=>{setProtocol(key);setFeedback(null);}
                },label)))),
            h('div',{className:'pt-proxy-field'},
              h('span',{className:'pt-proxy-field-label'},'Base URL'),
              h('input',{
                className:'pt-acct-input',type:'text',maxLength:512,
                'aria-label':'Base URL',
                placeholder:defaultUrl,
                value:baseUrl,
                'data-testid':'agy-provider-base-url',
                onChange:e=>{setBaseUrl(e.target.value);if(feedback?.tone==='error')setFeedback(null);}
              })),
            h('div',{className:'pt-proxy-field'},
              h('span',{className:'pt-proxy-field-label'},text('API 密钥','API Key')),
              h('div',{className:'pt-key-input-wrap'},
                h('input',{
                  className:'pt-acct-input',
                  type:showKey?'text':'password',
                  autoComplete:'off',maxLength:8192,
                  'aria-label':text('API 密钥','API Key'),
                  placeholder:text('粘贴 API 密钥','Paste API key'),
                  value:apiKey,
                  'data-testid':'agy-provider-api-key',
                  onChange:e=>{setApiKey(e.target.value);if(feedback?.tone==='error')setFeedback(null);}
                }),
                h('button',{
                  type:'button',
                  className:'pt-key-eye-btn',
                  'data-testid':'agy-provider-key-toggle',
                  'aria-label':showKey?text('隐藏密钥','Hide API key'):text('显示密钥','Show API key'),
                  'aria-pressed':showKey,
                  onClick:()=>setShowKey(v=>!v)
                },h(EyeIcon,{off:showKey})))),
            h('div',{className:'pt-proxy-field'},
              h('div',{className:'pt-proxy-field-head'},
                h('span',{className:'pt-proxy-field-label'},text('模型','Models')),
                fetchedModels.length>0&&!pickerOpen&&h(Uy,{variant:'ghost',size:'sm',type:'button','data-testid':'agy-provider-fetched-expand',onClick:()=>setPickerOpen(true)},`${text('展开已获取模型','Show fetched models')} (${fetchedModels.length})`)),
              h('div',{className:'pt-beta-row'},
                h('input',{
                  className:'pt-acct-input',type:'text',maxLength:2000,
                  'aria-label':text('模型','Models'),
                  placeholder:text('模型 ID，逗号分隔，例如 gpt-4o-mini, gemini-2.5-flash','Model IDs, comma-separated, e.g. gpt-4o-mini, gemini-2.5-flash'),
                  value:modelsText,
                  'data-testid':'agy-provider-models',
                  onChange:e=>setModelsText(e.target.value)
                }),
                h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:fetchingModels||saving,'data-testid':'agy-provider-fetch-models',onClick:()=>{void handleFetchModels();}},fetchingModels?text('获取中…','Fetching…'):text('获取模型','Fetch models'))),
              fetchedModels.length>0&&pickerOpen&&h('div',{className:'pt-fetched-panel','data-testid':'agy-provider-fetched-list'},
                h('div',{className:'pt-fetched-bar'},
                  h('input',{
                    className:'pt-acct-input',type:'search',
                    value:fetchSearch,
                    placeholder:text('筛选已获取模型…','Filter fetched models…'),
                    'aria-label':text('筛选已获取模型…','Filter fetched models…'),
                    'data-testid':'agy-provider-fetched-search',
                    onChange:e=>setFetchSearch(e.target.value)
                  }),
                  h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:!filteredFetched.length||allFilteredSelected,'data-testid':'agy-provider-fetched-select-all',onClick:selectAllMatching},text('全选匹配','Select matching')),
                  h(Uy,{variant:'ghost',size:'sm',type:'button','data-testid':'agy-provider-fetched-collapse',onClick:()=>setPickerOpen(false)},text('收起','Collapse'))),
                h('div',{className:'pt-fetched-list',role:'listbox','aria-label':text('模型','Models')},
                  !filteredFetched.length&&h('div',{className:'pt-muted',style:{padding:'6px 8px'}},text('没有匹配的模型','No matching models')),
                  ...filteredFetched.map(m=>{
                    const picked=selectedSet.has(m);
                    return h('button',{
                      key:m,type:'button',className:'pt-font-option',role:'option','aria-selected':picked,
                      'data-testid':'agy-provider-fetched-option','data-model-id':m,
                      onClick:()=>toggleFetchedModel(m)
                    },h('span',{translate:'no',className:'pt-model-option-id'},m),picked&&icon('check',14));
                  })))),
            feedback&&h('div',{className:'pt-proxy-feedback','data-tone':feedback.tone,role:feedback.tone==='error'?'alert':'status','data-testid':'agy-provider-feedback'},
              h('span',{style:{flex:1,minWidth:0}},feedback.text)),
            h('div',{className:'pt-provider-modal-foot'},
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:testingConn||saving,'data-testid':'agy-provider-test-conn',onClick:()=>{void handleTestConnection();}},testingConn?text('测试中…','Testing…'):text('测试连通性','Test connection')),
              h('div',{className:'pt-provider-modal-foot-right'},
                h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:saving,'data-testid':'agy-provider-cancel',onClick:onClose},text('取消','Cancel')),
                h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:saving||fetchingModels,'data-testid':'agy-provider-save'},saving?text('保存中…','Saving…'):isEdit?text('保存','Save'):text('添加','Add')))))));
      return typeof globalThis.ReactDOM?.createPortal==='function'&&document?.body?globalThis.ReactDOM.createPortal(modalNode,document.body):modalNode;
    }
    function BetaCustomAiSection({options,providers,updateProviders}){
      const protocols=aiProtocolOptions();
      const [modalOpen,setModalOpen]=R.useState(false);
      const [editingProvider,setEditingProvider]=R.useState(null);
      const [deletingId,setDeletingId]=R.useState('');
      const [listError,setListError]=R.useState('');
      const openAddModal=()=>{setListError('');setEditingProvider(null);setModalOpen(true);};
      const openEditModal=p=>{setListError('');setEditingProvider(p);setModalOpen(true);};
      const handleSaved=res=>{
        if(Array.isArray(res?.providers))updateProviders(res.providers);
        else if(res?.provider?.id)updateProviders(prev=>prev.some(p=>p.id===res.provider.id)
          ?prev.map(p=>p.id===res.provider.id?res.provider:p):[...prev,res.provider]);
      };
      const handleDelete=async id=>{
        if(deletingId)return;
        setDeletingId(id);setListError('');
        try{
          const res=await env.betaProviderDelete?.(id);
          if(res?.ok)updateProviders(Array.isArray(res.providers)?res.providers:prev=>prev.filter(p=>p.id!==id));
          else setListError(res?.error||text('删除供应商失败','Failed to delete provider'));
        }catch(err){
          setListError(err?.message||text('删除供应商失败','Failed to delete provider'));
        }finally{setDeletingId('');}
      };
      const modelCountLabel=count=>`${count} ${count===1?text('个模型','model'):text('个模型','models')}`;

      return h(R.Fragment,null,
        h('section',{className:'pt-stack',style:{gap:10},'data-testid':'agy-ai-providers-section'},
          h('div',{className:'pt-row',style:{minHeight:28}},
            h('h2',{className:'pt-section-title'},text('自定义供应商','Custom providers')),
            h(Uy,{variant:'secondary',size:'sm',type:'button','data-testid':'agy-ai-provider-add',onClick:openAddModal},
              icon('add',14,{'aria-hidden':true}),
              h('span',null,text('添加供应商','Add provider')))),
          h(TP,null,
            providers.length===0
              ?h('div',{className:'pt-provider-empty','data-testid':'agy-ai-providers-empty'},
                  text('暂未添加供应商，点击右上角「添加供应商」配置 OpenAI、Anthropic 或 Gemini 接口。','No providers yet. Click "Add provider" above to configure an OpenAI, Anthropic, or Gemini endpoint.'))
              :h('div',{className:'pt-provider-list','data-testid':'agy-ai-providers-list'},
                  ...providers.map(p=>{
                    const protoMeta=protocols.find(([k])=>k===p.protocol)||protocols[0];
                    const host=providerHostOf(p.baseUrl||protoMeta[2]);
                    const modelList=Array.isArray(p.models)?p.models:[];
                    return h('div',{key:p.id,className:'pt-provider-row','data-testid':`agy-ai-provider-row-${p.id}`},
                      h('div',{className:'pt-provider-info'},
                        h('div',{className:'pt-provider-head'},
                          h('span',{className:'pt-provider-name',translate:'no'},p.name||host||p.id),
                          h('span',{className:'pt-provider-proto-tag'},protoMeta[1])),
                        h('div',{className:'pt-provider-sub'},
                          host&&h('span',{className:'pt-provider-host',translate:'no'},host),
                          h('span',{className:'pt-provider-count-badge'},modelCountLabel(modelList.length)))),
                      h('div',{className:'pt-provider-actions'},
                        h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:deletingId===p.id,'data-testid':`agy-ai-provider-edit-${p.id}`,onClick:()=>openEditModal(p)},text('编辑','Edit')),
                        h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:deletingId===p.id,'data-testid':`agy-ai-provider-delete-${p.id}`,onClick:()=>{void handleDelete(p.id);}},deletingId===p.id?text('删除中…','Deleting…'):text('删除','Delete'))));
                  }))),
          listError&&h('div',{className:'pt-about-sub','data-tone':'error',role:'alert','data-testid':'agy-ai-provider-list-error'},listError),
          h(TP,null,h(AiModelRow,{slot:'default',settingKey:'betaAiModel',options,providers,
            label:text('全局默认模型','Global default model'),
            description:text('未单独指定模型的高级功能默认使用此模型。','Used by default for advanced features without a specific model override.')}))),
        h(AiProviderModal,{
          key:modalOpen?(editingProvider?.id||'__new__'):'__closed__',
          open:modalOpen,
          provider:editingProvider,
          onSaved:handleSaved,
          onClose:()=>{setModalOpen(false);setEditingProvider(null);}
        }));
    }
    const CUSTOM_EFFORT_ORDER=['none','minimal','low','medium','high','xhigh','persistent'];
    const CUSTOM_EFFORT_SET=new Set(CUSTOM_EFFORT_ORDER);
    const FIXED_EFFORT_SUFFIX_RE=/(?:^|[-_.:])(?:nothinking|no-thinking|thinking|minimal|low|medium|high|xhigh|max|ultra|persistent)$/i;
    const NON_REASONING_UTILITY_RE=/(?:^|[-_.])(?:embedding|embed|rerank|whisper|tts|dall-e|imagen|moderation|transcribe|vision)(?:$|[-_.\d])/i;
    const NON_REASONING_MODEL_RE=/^(?:gpt-3\.5|gpt-4o|gpt-4(?:$|[-_.](?:turbo|1|0\d|32k|preview|vision))|chatgpt-4o|claude-(?:2|instant|3(?:\.[05]|-[05]))|gemini-(?:1(?:\.\d)?|2\.0)|(?:meta-)?llama|mistral|mixtral|codestral|pixtral|ministral|gemma|yi|command|jamba|nova|ernie|hunyuan|doubao-lite|deepseek-(?:chat|coder|v2|v3(?:$|[-_](?!1|2)))|qwen-?(?:1|2|turbo|plus|max|coder|vl|audio)|qwen2(?:\.5)?)(?:$|[-_.])|^codex-auto-review$/i;
    function resolveCustomModelEfforts(modelId,protocol,modelMeta){
      if(Array.isArray(modelMeta?.reasoningEfforts)){
        const seen=new Set();
        return modelMeta.reasoningEfforts
          .map(v=>String(v||'').trim().toLowerCase())
          .filter(v=>CUSTOM_EFFORT_SET.has(v)&&!seen.has(v)&&(seen.add(v),true));
      }
      const raw=String(modelId||'').trim();
      if(!raw)return [];
      const base=raw.split('/').at(-1).trim().toLowerCase();
      if(!base)return [];
      if(FIXED_EFFORT_SUFFIX_RE.test(base))return [];
      if(NON_REASONING_UTILITY_RE.test(base)||NON_REASONING_MODEL_RE.test(base))return [];
      if(/^gpt-(?:5\.[2-9]|[6-9])(?:$|[-_.])/i.test(base)){
        return /codex/i.test(base)?['low','medium','high','xhigh']:['none','low','medium','high','xhigh'];
      }
      if(/(?:^|[-_.])codex(?:$|[-_.])/i.test(base))return ['low','medium','high','xhigh'];
      if(/^gpt-5(?:\.[01])?(?:$|[-_.])/i.test(base))return ['none','low','medium','high'];
      if(/^o[134](?:$|[-_.])/i.test(base))return ['low','medium','high'];
      if(/^gemini-(?:4[-_.])?hydrogen(?:$|[-_.])/i.test(base))return ['low','medium','high','xhigh'];
      if(/^gemini-(?:[4-9]|\d{2,}|neon|carbon|argon)(?:$|[-_.])/i.test(base)){
        return /flash|lite/i.test(base)?['none','low','medium','high','xhigh']:['low','medium','high','xhigh'];
      }
      if(/^gemini-3(?:$|[-_.])/i.test(base)){
        return /flash|lite/i.test(base)?['none','low','medium','high']:['low','medium','high'];
      }
      if(/^gemini-2\.5(?:$|[-_.])/i.test(base)){
        return /flash|lite/i.test(base)?['none','low','medium','high']:['low','medium','high'];
      }
      if(/^claude-(?:3[.-]7|(?:sonnet|opus|haiku)-[4-9]|[4-9])(?:$|[-_.])/i.test(base))return ['none','low','medium','high'];
      if(/^deepseek-(?:r1|reasoner)(?:$|[-_.])/i.test(base)||/^qwq(?:$|[-_.])/i.test(base)||/^grok-3-mini(?:$|[-_.])/i.test(base)||/^minimax-m1(?:$|[-_.])/i.test(base)){
        return ['low','medium','high'];
      }
      if(/^qwen3(?:$|[-_.\d])/i.test(base)||/^deepseek-v(?:3\.[1-9]|[4-9])(?:$|[-_.])/i.test(base)||/^glm-(?:4\.[5-9]|[5-9])(?:$|[-_.])/i.test(base)||/^kimi-k2(?:$|[-_.])/i.test(base)||/^mimo(?:$|[-_.])/i.test(base)||/^minimax-m[2-9](?:$|[-_.])/i.test(base)||/^grok-[4-9](?:$|[-_.])/i.test(base)){
        return ['none','low','medium','high'];
      }
      return ['low','medium','high'];
    }
    const codexRailIcon=(size=16)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,style:{display:'block',flexShrink:0}},
      h('path',{d:'M12 2.5 20 7v10l-8 4.5L4 17V7l8-4.5Z'}),
      h('path',{d:'m9 10 2.5 2L9 14'}),
      h('path',{d:'M13 14h2.5'}));
    const claudeRailIcon=(size=16)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,style:{display:'block',flexShrink:0}},
      h('path',{d:'M12 3v18'}),
      h('path',{d:'M3 12h18'}),
      h('path',{d:'m5.6 5.6 12.8 12.8'}),
      h('path',{d:'M18.4 5.6 5.6 18.4'}));
    const providerMonogram=(name,protocol)=>{
      const clean=String(name||'').trim();
      if(clean){
        if(/[\u3000-\u9fff\uac00-\ud7af]/.test(clean[0]))return clean[0];
        const parts=clean.replace(/([a-z0-9])([A-Z])/g,'$1 $2').split(/[\s._/-]+/).filter(Boolean);
        if(parts.length>=2)return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
        return clean.slice(0,2).toUpperCase();
      }
      return ({openai:'OA','openai-responses':'OR',anthropic:'AN',gemini:'GM'})[protocol]||'AI';
    };
    const codexServiceTierDisplayName=(token,name='')=>{
      const cleanName=typeof name==='string'?name.trim():'';
      if(cleanName)return cleanName;
      const lower=String(token||'').trim().toLowerCase();
      if(lower==='priority'||lower==='fast')return 'Fast';
      if(lower==='ultrafast')return 'Ultrafast';
      if(lower==='flex')return 'Flex';
      return String(token||'').trim();
    };
    const codexServiceTierKind=(token,name='')=>{
      const combined=`${String(token||'')} ${String(name||'')}`.toLowerCase();
      if(combined.includes('ultrafast')||combined.includes('ultra'))return 'ultrafast';
      if(combined.includes('priority')||combined.includes('fast'))return 'fast';
      return 'other';
    };
    const codexSpeedBoltIcon=(kind,size=11)=>{
      if(kind==='ultrafast'){
        return h('span',{className:'pt-ext-speed-bolt','data-tier-kind':'ultrafast','aria-hidden':true},
          h('svg',{width:size+3,height:size,viewBox:'0 0 28 24',fill:'currentColor',style:{display:'block'}},
            h('path',{d:'M10.8 2.5L3 13.3h5.2L7.3 21.5l8.2-11h-5.3l.6-8z'}),
            h('path',{d:'M21.2 2.5L13.4 13.3h5.2l-.9 8.2 8.2-11h-5.3l.6-8z',opacity:.88})));
      }
      if(kind==='fast'){
        return h('span',{className:'pt-ext-speed-bolt','data-tier-kind':'fast','aria-hidden':true},
          h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'currentColor',style:{display:'block'}},
            h('path',{d:'M13.2 2L4.5 13.5h6.3L9.8 22l9.7-12h-6.6L13.2 2z'})));
      }
      return null;
    };
    const normalizeCodexServiceTiers=modelObj=>{
      const raw=Array.isArray(modelObj?.supportedServiceTiers)?modelObj.supportedServiceTiers:[];
      const out=[];
      const seen=new Set();
      for(const item of raw){
        const token=codexServiceTierToken(typeof item==='string'?item:item?.serviceTier??item?.id);
        if(!token||token.toLowerCase()==='default'||seen.has(token))continue;
        seen.add(token);
        const name=typeof item==='object'&&item&&typeof item.name==='string'?item.name.trim():'';
        const description=typeof item==='object'&&item&&typeof item.description==='string'?item.description.trim():'';
        out.push({serviceTier:token,name,description});
      }
      return out;
    };
    const normalizeCodexEfforts=modelObj=>{
      const raw=Array.isArray(modelObj?.supportedReasoningEfforts)?modelObj.supportedReasoningEfforts:[];
      const out=[];
      const seen=new Set();
      for(const item of raw){
        const token=typeof item==='string'?item.trim():String(item?.reasoningEffort||'').trim();
        if(!token||seen.has(token))continue;
        seen.add(token);
        const description=typeof item==='object'&&item&&typeof item.description==='string'?item.description.trim():'';
        out.push({reasoningEffort:token,description});
      }
      return out;
    };
    const CLAUDE_SUPPORTED_EFFORTS=['low','medium','high','xhigh','max'];
    const resolveCodexModelForRef=(ref,codex)=>{
      if(!ref||!ref.startsWith('codex::')||!codex||!Array.isArray(codex.models))return null;
      const slug=ref.slice('codex::'.length);
      if(slug==='default'){
        const defSlug=typeof codex.defaultModel==='string'?codex.defaultModel.trim():'';
        if(defSlug){
          const exact=codex.models.find(m=>String(m?.model||'').trim()===defSlug);
          if(exact)return exact;
        }
        return codex.models.find(m=>m?.isDefault)||null;
      }
      return codex.models.find(m=>String(m?.model||'').trim()===slug)||null;
    };
    const resolveClaudeModelForRef=(ref,claude)=>{
      if(!ref||!ref.startsWith('claude::')||!claude||!Array.isArray(claude.models))return null;
      const slug=ref.slice('claude::'.length);
      if(slug==='default')return claude.models.find(m=>m?.isDefault||String(m?.model||'').trim()==='default')||null;
      return claude.models.find(m=>String(m?.model||'').trim()===slug)||null;
    };
    function UnifiedModelPicker({value:workerTarget='',providers,includeCodex=false,includeClaude=false,includeEffort=false,includeServiceTier=false,
      allowClear=false,defaultRef='',followDefaultLabel,emptyLabel,warning='',label:execModelLabel,slot='external',onChange,
      workerEffort:savedWorkerEffort,codexEffort:savedCodexEffort='',claudeEffort:savedClaudeEffort='',serviceTier='',codexInfo,claudeInfo,loadingClaude=false,onInspectClaude,companions=[],loadingCompanions=false,onInspectCompanions,refreshingCatalog,onRefreshCatalog}){
      const isExternalPicker=includeCodex||includeClaude;
      const hasWorkerEffortOpt=savedWorkerEffort!==undefined;
      const isClaudeRef=includeClaude&&workerTarget.startsWith('claude::');
      const savedEffort=(isClaudeRef&&savedClaudeEffort?savedClaudeEffort:(hasWorkerEffortOpt?savedWorkerEffort:savedCodexEffort))||'';
      const savedCodexServiceTier=codexServiceTierToken(serviceTier);
      const pickerId=isExternalPicker?'agy-external-target-picker':`agy-model-assign-picker-${slot}`;
      const searchId=isExternalPicker?'agy-external-target-search':`agy-model-assign-search-${slot}`;
      const [targetPickerOpen,setTargetPickerOpen]=R.useState(false);
      const [targetSearch,setTargetSearch]=R.useState('');
      const [activeRail,setActiveRail]=R.useState(()=>!workerTarget?'auto':(workerTarget.startsWith('codex::')?'codex':(workerTarget.startsWith('claude::')?'claude':(workerTarget.includes('::')?workerTarget.slice(0,workerTarget.indexOf('::')):'auto'))));
      const targetTriggerRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const codexAvailable=includeCodex&&Boolean(codexInfo?.available);
      const codexSourceLabel=codexInfo?.source==='codex-desktop'?'Codex Desktop':'Codex CLI';
      const codexMeta=codexSourceLabel;
      const codexDefaultLabel=text('Codex 默认','Codex default');
      const codexEntries=[];
      if(codexAvailable){
        const defTag=typeof codexInfo?.defaultModel==='string'&&codexInfo.defaultModel.trim()?codexInfo.defaultModel.trim():'config.toml';
        codexEntries.push({
          ref:'codex::default',
          providerId:'codex',
          label:codexDefaultLabel,
          isLiteralModel:false,
          tag:defTag,
          searchText:`codex default ${codexDefaultLabel} ${defTag}`
        });
        const seenCodex=new Set();
        const rawModels=Array.isArray(codexInfo?.models)?codexInfo.models:[];
        for(const m of rawModels){
          const slug=String(m?.model||'').trim();
          if(!slug||seenCodex.has(slug))continue;
          seenCodex.add(slug);
          codexEntries.push({
            ref:`codex::${slug}`,
            providerId:'codex',
            label:slug,
            isLiteralModel:true,
            tag:'Codex',
            searchText:`${slug} ${m?.displayName||''} ${m?.description||''} codex`
          });
        }
      }

      const claudeAvailable=includeClaude&&Boolean(claudeInfo?.available);
      const claudeMeta='Claude Code';
      const claudeDefaultLabel=text('Claude 默认','Claude default');
      const claudeEntries=[];
      if(claudeAvailable){
        const defTag=typeof claudeInfo?.defaultModel==='string'&&claudeInfo.defaultModel.trim()?claudeInfo.defaultModel.trim():'settings.json';
        claudeEntries.push({
          ref:'claude::default',
          providerId:'claude',
          label:claudeDefaultLabel,
          isLiteralModel:false,
          tag:defTag,
          searchText:`claude code default ${claudeDefaultLabel} ${defTag}`
        });
        const seenClaude=new Set(['default']);
        const rawClaudeModels=Array.isArray(claudeInfo?.models)?claudeInfo.models:[];
        for(const m of rawClaudeModels){
          const slug=String(m?.model||'').trim();
          if(!slug||seenClaude.has(slug))continue;
          seenClaude.add(slug);
          claudeEntries.push({
            ref:`claude::${slug}`,
            providerId:'claude',
            label:slug,
            isLiteralModel:true,
            tag:'Claude Code',
            searchText:`${slug} claude code`
          });
        }
      }

      const companionDefaultLabel=text('伴生适配器默认','Adapter default');
      const companionList=isExternalPicker&&Array.isArray(companions)?companions:[];
      const companionEntries=[];
      const companionGroups=[];
      for(const c of companionList){
        if(!c||!c.id||!c.trusted)continue;
        const railId=`mod:${c.id}`;
        const cName=String(c.displayName||c.id).trim();
        const cVersion=typeof c.version==='string'?c.version.trim():'';
        const cMeta=cVersion?`${cName} ${cVersion}`:cName;
        const cEntries=[];
        if(c.available){
          const defTag=typeof c.defaultModel==='string'&&c.defaultModel.trim()?c.defaultModel.trim():cName;
          const defEntry={
            ref:`${railId}::default`,
            providerId:railId,
            companionId:c.id,
            label:companionDefaultLabel,
            isLiteralModel:false,
            tag:defTag,
            modelObj:null,
            searchText:`${cName} ${c.id} default ${companionDefaultLabel} ${defTag}`
          };
          companionEntries.push(defEntry);
          cEntries.push(defEntry);
          const seenModModels=new Set(['default']);
          const rawModModels=Array.isArray(c.models)?c.models:[];
          for(const m of rawModModels){
            const slug=String(m?.model||'').trim();
            if(!slug||seenModModels.has(slug))continue;
            seenModModels.add(slug);
            const entry={
              ref:`${railId}::${slug}`,
              providerId:railId,
              companionId:c.id,
              label:slug,
              isLiteralModel:true,
              tag:cName,
              modelObj:m,
              searchText:`${slug} ${m?.displayName||''} ${m?.description||''} ${cName} ${c.id}`
            };
            companionEntries.push(entry);
            cEntries.push(entry);
          }
        }
        companionGroups.push({
          id:railId,
          adapterId:c.id,
          name:cName,
          meta:cMeta,
          available:Boolean(c.available),
          probed:Boolean(c.probed),
          defaultEffort:typeof c.defaultEffort==='string'?c.defaultEffort.trim():'',
          capabilities:c.capabilities||{},
          error:typeof c.error==='string'?c.error:'',
          monogram:providerMonogram(cName,'mod'),
          entries:cEntries
        });
      }

      const providerEntries=[];
      const providerGroups=[];
      const seenTargets=new Set();
      for(const p of providers){
        const pModels=Array.isArray(p?.models)?p.models:[];
        const pName=p.name||providerHostOf(p.baseUrl)||p.id;
        const protoLabel=({openai:'OpenAI','openai-responses':'Responses',anthropic:'Anthropic',gemini:'Gemini'})[p.protocol]||String(p.protocol||'API');
        const entries=[];
        for(const m of pModels){
          const clean=String(m||'').trim();
          if(!clean)continue;
          const ref=`${p.id}::${clean}`;
          if(seenTargets.has(ref))continue;
          seenTargets.add(ref);
          const entry={
            ref,
            providerId:p.id,
            protocol:p.protocol||'openai',
            modelMeta:p.modelMeta&&Object.hasOwn(p.modelMeta,clean)?p.modelMeta[clean]:null,
            label:clean,
            isLiteralModel:true,
            tag:pName,
            searchText:`${clean} ${pName} ${protoLabel}`
          };
          providerEntries.push(entry);
          entries.push(entry);
        }
        providerGroups.push({
          id:p.id,
          name:pName,
          protocol:p.protocol||'openai',
          protoLabel,
          monogram:providerMonogram(pName,p.protocol),
          entries
        });
      }

      const showCodexRail=includeCodex&&(codexAvailable||workerTarget.startsWith('codex::'));
      const showClaudeRail=includeClaude;
      const allTargetEntries=[...codexEntries,...claudeEntries,...companionEntries,...providerEntries];

      const railIdForTarget=ref=>{
        if(!ref)return 'auto';
        if(ref.startsWith('codex::'))return showCodexRail?'codex':'auto';
        if(ref.startsWith('claude::'))return showClaudeRail?'claude':'auto';
        if(ref.includes('::')){
          const pid=ref.slice(0,ref.indexOf('::'));
          if(companionGroups.some(g=>g.id===pid))return pid;
          if(providerGroups.some(g=>g.id===pid))return pid;
        }
        return 'auto';
      };
      const effectiveRail=(activeRail==='auto')
        ?'auto'
        :(activeRail==='codex'
          ?(showCodexRail?'codex':'auto')
          :(activeRail==='claude'
            ?(showClaudeRail?'claude':'auto')
            :(companionGroups.some(g=>g.id===activeRail)||providerGroups.some(g=>g.id===activeRail)?activeRail:'auto')));

      const moveListFocus=event=>{
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault?.();
        const items=[...(event.currentTarget?.parentElement?.querySelectorAll?.('[role="option"]')||[])];
        if(!items.length)return;
        const index=items.indexOf(event.currentTarget);
        const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
        items[next]?.focus?.();
      };

      const resolveCompanionEfforts=(group,modelObj)=>{
        const fromModel=modelObj?normalizeCodexEfforts(modelObj):[];
        if(fromModel.length>0)return fromModel;
        const fromCaps=Array.isArray(group?.capabilities?.efforts)?group.capabilities.efforts:[];
        return fromCaps.filter(Boolean).map(tok=>({reasoningEffort:tok,description:''}));
      };

      const pickTarget=nextRef=>{
        const patch={value:nextRef};
        if(!includeEffort&&!includeServiceTier){
          closePicker();
          onChange(patch);
          return;
        }
        if(!nextRef){
          if(savedEffort||savedCodexEffort||savedClaudeEffort){
            patch.workerEffort='';
            patch.codexEffort='';
            patch.claudeEffort='';
          }
          setActiveRail('auto');
        }else if(nextRef.startsWith('codex::')){
          const nextModel=resolveCodexModelForRef(nextRef,codexInfo);
          const nextEfforts=normalizeCodexEfforts(nextModel);
          if(savedEffort&&!nextEfforts.some(e=>e.reasoningEffort===savedEffort)){
            patch.workerEffort='';
            patch.codexEffort='';
          }else if(savedEffort&&(savedEffort!==savedWorkerEffort||savedEffort!==savedCodexEffort)){
            patch.workerEffort=savedEffort;
            patch.codexEffort=savedEffort;
          }
          if(savedCodexServiceTier&&nextModel){
            const nextTiers=normalizeCodexServiceTiers(nextModel);
            if(!nextTiers.some(t=>t.serviceTier===savedCodexServiceTier)){
              patch.serviceTier='';
            }
          }
          if(showCodexRail)setActiveRail('codex');
        }else if(nextRef.startsWith('claude::')){
          const nextModel=resolveClaudeModelForRef(nextRef,claudeInfo);
          const nextEfforts=nextModel?normalizeCodexEfforts(nextModel).map(e=>e.reasoningEffort):CLAUDE_SUPPORTED_EFFORTS;
          const allowedEfforts=nextEfforts.length?nextEfforts:CLAUDE_SUPPORTED_EFFORTS;
          if(savedEffort&&!allowedEfforts.includes(savedEffort)){
            patch.workerEffort='';
            patch.claudeEffort='';
          }else if(savedEffort&&(savedEffort!==savedWorkerEffort||savedEffort!==savedClaudeEffort)){
            patch.workerEffort=savedEffort;
            patch.claudeEffort=savedEffort;
          }
          if(showClaudeRail)setActiveRail('claude');
        }else if(nextRef.startsWith('mod:')&&nextRef.includes('::')){
          const railId=nextRef.slice(0,nextRef.indexOf('::'));
          const nextGroup=companionGroups.find(g=>g.id===railId)||null;
          const nextEntry=companionEntries.find(e=>e.ref===nextRef)||null;
          const nextEfforts=resolveCompanionEfforts(nextGroup,nextEntry?.modelObj||null);
          if(savedEffort&&!nextEfforts.some(e=>e.reasoningEffort===savedEffort)){
            patch.workerEffort='';
          }else if(savedEffort&&!hasWorkerEffortOpt){
            patch.workerEffort=savedEffort;
          }
          if(nextGroup)setActiveRail(railId);
        }else{
          const nextEntry=providerEntries.find(e=>e.ref===nextRef)||null;
          const nextModelId=nextEntry?nextEntry.label:(nextRef.includes('::')?nextRef.slice(nextRef.indexOf('::')+2):nextRef);
          const nextEfforts=resolveCustomModelEfforts(nextModelId,nextEntry?.protocol||'openai',nextEntry?.modelMeta||null);
          if(savedEffort&&!nextEfforts.includes(savedEffort)){
            patch.workerEffort='';
            patch.codexEffort='';
          }else if(savedEffort&&!hasWorkerEffortOpt){
            patch.workerEffort=savedEffort;
          }
          const pid=nextRef.includes('::')?nextRef.slice(0,nextRef.indexOf('::')):'';
          if(pid&&providerGroups.some(g=>g.id===pid))setActiveRail(pid);
        }
        if(savedCodexServiceTier&&!nextRef.startsWith('codex::')){
          patch.serviceTier='';
        }
        onChange(patch);
      };

      const isCodexTarget=includeCodex&&workerTarget.startsWith('codex::');
      const isClaudeTarget=includeClaude&&workerTarget.startsWith('claude::');
      const isCompanionTarget=isExternalPicker&&workerTarget.startsWith('mod:')&&workerTarget.includes('::');
      const targetCompanionId=isCompanionTarget?workerTarget.slice(4,workerTarget.indexOf('::')):'';
      const matchedCompanionRecord=targetCompanionId?(companionList.find(c=>c.id===targetCompanionId)||null):null;
      const matchedCompanionGroup=targetCompanionId?(companionGroups.find(g=>g.adapterId===targetCompanionId)||null):null;
      const untrustedCompanionTarget=Boolean(isCompanionTarget&&(!matchedCompanionRecord||!matchedCompanionRecord.trusted));
      const pickEffort=nextEffort=>{
        const patch={workerEffort:nextEffort};
        if(isCodexTarget){
          patch.codexEffort=nextEffort;
        }
        if(isClaudeTarget){
          patch.claudeEffort=nextEffort;
        }
        onChange(patch);
      };
      const pickServiceTier=nextTier=>{
        onChange({serviceTier:nextTier});
      };

      const autoLabel=followDefaultLabel||text('自动选择','Auto');
      const matchedEntry=allTargetEntries.find(e=>e.ref===(workerTarget||defaultRef))||null;
      const isCodexDefaultTarget=workerTarget==='codex::default';
      const isClaudeDefaultTarget=workerTarget==='claude::default';
      const isCompanionDefaultTarget=isCompanionTarget&&workerTarget.endsWith('::default');
      const targetDisplayLabel=!workerTarget
        ?(emptyLabel||autoLabel)
        :matchedEntry
          ?matchedEntry.label
          :isCodexDefaultTarget
            ?codexDefaultLabel
            :isClaudeDefaultTarget
              ?claudeDefaultLabel
              :isCompanionDefaultTarget
                ?(matchedCompanionRecord?.displayName||targetCompanionId||companionDefaultLabel)
                :(workerTarget.includes('::')?workerTarget.slice(workerTarget.indexOf('::')+2):workerTarget);
      const targetIsLiteral=Boolean(workerTarget&&!isCodexDefaultTarget&&!isClaudeDefaultTarget&&!isCompanionDefaultTarget&&(!matchedEntry||matchedEntry.isLiteralModel));

      const matchedCodexModel=isCodexTarget?resolveCodexModelForRef(workerTarget,codexInfo):null;
      const matchedClaudeModel=isClaudeTarget?resolveClaudeModelForRef(workerTarget,claudeInfo):null;
      const fallbackCodexEfforts=isCodexTarget&&!matchedCodexModel
        ?[...new Set([savedEffort,String(codexInfo?.defaultEffort||'').trim()].filter(Boolean))]
          .map(tok=>({reasoningEffort:tok,description:''}))
        :[];
      const supportedClaudeEfforts=isClaudeTarget
        ?((matchedClaudeModel?normalizeCodexEfforts(matchedClaudeModel):[]).length
          ?normalizeCodexEfforts(matchedClaudeModel)
          :CLAUDE_SUPPORTED_EFFORTS.map(tok=>({reasoningEffort:tok,description:''})))
        :[];
      const supportedCompanionEfforts=isCompanionTarget
        ?resolveCompanionEfforts(matchedCompanionGroup,matchedEntry?.modelObj||null)
        :[];
      const supportedEfforts=isClaudeTarget
        ?supportedClaudeEfforts
        :(isCompanionTarget
          ?supportedCompanionEfforts
          :(matchedCodexModel?normalizeCodexEfforts(matchedCodexModel):fallbackCodexEfforts));
      const unconfiguredCodexTarget=Boolean(
        codexAvailable
        &&Array.isArray(codexInfo?.models)
        &&codexInfo.models.length>0
        &&codexInfo?.catalogSource!=='config-toml'
        &&isCodexTarget
        &&!isCodexDefaultTarget
        &&!matchedCodexModel
      );
      const customTargetModelId=(isCodexTarget||isClaudeTarget||isCompanionTarget)
        ?''
        :(matchedEntry?.label||workerTarget.split('::').at(-1));
      const customSupportedEfforts=!customTargetModelId||isCodexTarget||isClaudeTarget||isCompanionTarget
        ?[]
        :resolveCustomModelEfforts(customTargetModelId,matchedEntry?.protocol||'openai',matchedEntry?.modelMeta||null);
      const customEffortMeta=val=>{
        if(val==='none')return {label:text('关闭','Off'),literal:false};
        if(val==='minimal')return {label:'Minimal',literal:true};
        if(val==='low')return {label:'Low',literal:true};
        if(val==='medium')return {label:'Medium',literal:true};
        if(val==='high')return {label:'High',literal:true};
        if(val==='xhigh')return {label:text('极高','Extra'),literal:false};
        if(val==='persistent')return {label:'Persistent',literal:true};
        return {label:isExternalPicker?text('默认','Default'):text('自动','Auto'),literal:false};
      };
      const effectiveEffort=!(workerTarget||matchedEntry)
        ?''
        :(isCodexTarget||isClaudeTarget||isCompanionTarget)
          ?(supportedEfforts.some(e=>e.reasoningEffort===savedEffort)?savedEffort:'')
          :(customSupportedEfforts.includes(savedEffort)?savedEffort:'');
      const activeEffortMeta=!effectiveEffort
        ?null
        :((isCodexTarget||isClaudeTarget||isCompanionTarget)?{label:effectiveEffort,literal:true}:customEffortMeta(effectiveEffort));
      const activeEffortBadge=activeEffortMeta?.label||'';
      const activeEffortLiteral=Boolean(activeEffortMeta?.literal);
      const fallbackCodexServiceTiers=isCodexTarget&&!matchedCodexModel
        ?[...new Set([savedCodexServiceTier,codexServiceTierToken(codexInfo?.defaultServiceTier)].filter(tok=>tok&&tok.toLowerCase()!=='default'))]
          .map(tok=>({serviceTier:tok,name:'',description:''}))
        :[];
      const supportedServiceTiers=isCodexTarget
        ?(matchedCodexModel?normalizeCodexServiceTiers(matchedCodexModel):fallbackCodexServiceTiers)
        :[];
      const effectiveServiceTier=isCodexTarget&&supportedServiceTiers.some(item=>item.serviceTier===savedCodexServiceTier)
        ?savedCodexServiceTier
        :'';
      const activeServiceTierEntry=effectiveServiceTier
        ?(supportedServiceTiers.find(item=>item.serviceTier===effectiveServiceTier)||null)
        :null;
      const activeServiceTierBadge=activeServiceTierEntry
        ?codexServiceTierDisplayName(activeServiceTierEntry.serviceTier,activeServiceTierEntry.name)
        :'';
      const activeServiceTierKind=activeServiceTierEntry
        ?codexServiceTierKind(activeServiceTierEntry.serviceTier,activeServiceTierEntry.name)
        :'';
      const triggerDetailBadges=[activeEffortBadge,activeServiceTierBadge].filter(Boolean).join(', ');
      const targetTriggerTip=matchedEntry&&matchedEntry.tag
        ?(isCodexTarget
          ?`${codexMeta} / ${matchedEntry.isLiteralModel?matchedEntry.label:matchedEntry.tag}${triggerDetailBadges?` (${triggerDetailBadges})`:''}`
          :(isClaudeTarget
            ?`${claudeMeta} / ${matchedEntry.isLiteralModel?matchedEntry.label:matchedEntry.tag}${triggerDetailBadges?` (${triggerDetailBadges})`:''}`
            :(isCompanionTarget
              ?`${matchedCompanionGroup?.meta||matchedEntry.tag} / ${matchedEntry.isLiteralModel?matchedEntry.label:matchedEntry.tag}${triggerDetailBadges?` (${triggerDetailBadges})`:''}`
              :`${matchedEntry.tag} / ${matchedEntry.label}${triggerDetailBadges?` (${triggerDetailBadges})`:''}`)))
        :undefined;

      const q=targetSearch.trim().toLowerCase();
      const showAutoOption=allowClear&&(isExternalPicker||Boolean(followDefaultLabel))&&(q
        ?(autoLabel.toLowerCase().includes(q)||'auto'.includes(q))
        :(effectiveRail==='auto'));
      const filteredCodexEntries=codexEntries.filter(e=>!q||e.searchText.toLowerCase().includes(q));
      const filteredClaudeEntries=claudeEntries.filter(e=>!q||e.searchText.toLowerCase().includes(q));
      const filteredCompanionEntries=companionEntries.filter(e=>!q||e.searchText.toLowerCase().includes(q));
      const filteredProviderEntries=providerEntries.filter(e=>!q||e.searchText.toLowerCase().includes(q));
      const activeCompanionGroup=(!q&&effectiveRail.startsWith('mod:'))
        ?(companionGroups.find(g=>g.id===effectiveRail)||null)
        :null;
      const activeProviderGroup=(!q&&effectiveRail!=='auto'&&effectiveRail!=='codex'&&effectiveRail!=='claude'&&!activeCompanionGroup)
        ?(providerGroups.find(g=>g.id===effectiveRail)||null)
        :null;
      const visibleCodexEntries=q
        ?filteredCodexEntries
        :((effectiveRail==='auto'||effectiveRail==='codex')?codexEntries:[]);
      const visibleClaudeEntries=q
        ?filteredClaudeEntries
        :((effectiveRail==='auto'||effectiveRail==='claude')?claudeEntries:[]);
      const visibleCompanionEntries=q
        ?filteredCompanionEntries
        :(effectiveRail==='auto'?companionEntries:(activeCompanionGroup?activeCompanionGroup.entries:[]));
      const visibleProviderEntries=q
        ?filteredProviderEntries
        :(effectiveRail==='auto'?providerEntries:(activeProviderGroup?activeProviderGroup.entries:[]));
      const allVisibleEntries=[...visibleCodexEntries,...visibleClaudeEntries,...visibleCompanionEntries,...visibleProviderEntries];

      const thinkingLevelLabel=text('思考级别','Thinking level');
      const serviceTierLabel=text('速度档位','Service tier');
      const refreshCatalogLabel=text('刷新模型目录','Refresh model catalog');
      const searchModelsLabel=text('搜索模型…','Search models…');
      const followModelDefaultLabel=text('跟随模型默认','Follow model default');
      const modelDefaultEffort=isClaudeTarget
        ?String(claudeInfo?.defaultEffort||'').trim()
        :(isCompanionTarget
          ?String(matchedEntry?.modelObj?.defaultReasoningEffort||matchedCompanionGroup?.defaultEffort||'').trim()
          :String(matchedCodexModel?.defaultReasoningEffort||codexInfo?.defaultEffort||'').trim());
      const showCodexServiceTier=includeServiceTier&&Boolean(isCodexTarget&&supportedServiceTiers.length>0);
      const rawConfigDefaultTier=codexServiceTierToken(codexInfo?.defaultServiceTier);
      const rawModelDefaultTier=codexServiceTierToken(matchedCodexModel?.defaultServiceTier);
      const formatDefaultTierHint=tok=>{
        if(!tok)return '';
        if(tok.toLowerCase()==='default')return text('默认','Default');
        const matched=supportedServiceTiers.find(item=>item.serviceTier===tok);
        return codexServiceTierDisplayName(tok,matched?.name||'');
      };
      const serviceTierDefaultTip=rawConfigDefaultTier
        ?`${text('跟随配置','Follow config')} (${formatDefaultTierHint(rawConfigDefaultTier)})`
        :(rawModelDefaultTier
          ?`${followModelDefaultLabel} (${formatDefaultTierHint(rawModelDefaultTier)})`
          :followModelDefaultLabel);

      const openPickerChange=next=>{
        const willOpen=Boolean(next);
        setTargetPickerOpen(willOpen);
        if(willOpen){
          setTargetSearch('');
          const nextRail=railIdForTarget(workerTarget);
          setActiveRail(nextRail);
          if(nextRail==='claude'&&!claudeInfo?.probed&&!loadingClaude)onInspectClaude?.();
        }
      };

      const closePicker=()=>{
        setTargetPickerOpen(false);
        targetTriggerRef.current?.focus?.();
      };
      const onPickerKeyDown=event=>{
        if(event.key!=='Escape')return;
        event.preventDefault?.();
        event.stopPropagation?.();
        closePicker();
      };
      const moveRailFocus=event=>{
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault?.();
        const tabs=[...event.currentTarget.parentElement.querySelectorAll('[role="tab"]')];
        const index=tabs.indexOf(event.currentTarget);
        const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowDown'?1:-1)+tabs.length)%tabs.length;
        tabs[next]?.focus();
        tabs[next]?.click();
      };
      const targetTriggerBtn=h('button',{
        ref:targetTriggerRef,
        type:'button',
        disabled:!isExternalPicker&&!workerTarget&&!providerEntries.length,
        className:'agy-field pt-field pt-model-assign-trigger pt-ext-model-trigger',
        'aria-label':execModelLabel,
        'aria-haspopup':'dialog',
        'aria-expanded':targetPickerOpen,
        'data-testid':isExternalPicker?'agy-setting-externalWorkerTarget':`agy-model-assign-trigger-${slot}`,
        'data-pt-tip':targetTriggerTip,
        onClick:typeof HC==='function'?undefined:()=>openPickerChange(!targetPickerOpen)
      },
        h('span',{className:'pt-ext-model-trigger-main'},
          h('span',{className:'pt-ext-model-trigger-name',translate:targetIsLiteral?'no':undefined},targetDisplayLabel),
          activeEffortBadge&&h('span',{
            className:'pt-ext-trigger-effort-pill',
            'data-testid':isExternalPicker?'agy-setting-externalWorkerTarget-effort-badge':`agy-model-assign-effort-badge-${slot}`,
            translate:activeEffortLiteral?'no':undefined
          },activeEffortBadge),
          activeServiceTierBadge&&h('span',{
            className:'pt-ext-trigger-effort-pill pt-ext-trigger-tier-pill',
            'data-testid':'agy-setting-externalWorkerTarget-tier-badge',
            'data-tier-kind':activeServiceTierKind||undefined,
            translate:'no'
          },codexSpeedBoltIcon(activeServiceTierKind,10),activeServiceTierBadge)),
        icon('expand_more'));

      const renderTargetOption=(entry,showTag=true)=>{
        const selected=entry.ref===workerTarget;
        return h('button',{
          key:entry.ref,type:'button',className:'pt-font-option',role:'option','aria-selected':selected,
          'data-testid':isExternalPicker?`agy-setting-externalWorkerTarget-option-${entry.ref}`:`agy-model-assign-option-${slot}`,
          'data-model-ref':isExternalPicker?undefined:entry.ref,
          'data-target':entry.ref,
          onKeyDown:moveListFocus,
          onClick:()=>pickTarget(entry.ref)
        },
          h('span',{className:'pt-model-option-main'},
            h('span',{className:'pt-model-option-id',translate:entry.isLiteralModel?'no':undefined},entry.label),
            showTag&&entry.tag&&h('span',{className:'pt-provider-proto-tag',translate:'no'},entry.tag)),
          selected&&icon('check',14));
      };

      const renderEffortOption=({value,label,hint,tip,literal=false})=>{
        const selected=effectiveEffort===value;
        const idSuffix=value||'default';
        return h('button',{
          key:idSuffix,
          type:'button',
          className:'pt-ext-effort-opt',
          role:'option',
          'aria-selected':selected,
          'data-effort':value,
          'data-testid':isExternalPicker?`agy-setting-externalWorkerEffort-${idSuffix}`:`agy-model-assign-effort-${slot}-${idSuffix}`,
          'data-pt-tip':tip||undefined,
          onKeyDown:moveListFocus,
          onClick:()=>pickEffort(value)
        },
          h('span',{className:'pt-ext-effort-opt-main'},
            h('span',{className:'pt-ext-effort-opt-label',translate:literal?'no':undefined},label),
            hint&&h('span',{className:'pt-ext-effort-opt-hint',translate:'no'},hint)),
          selected&&h('span',{className:'pt-ext-effort-check','aria-hidden':true},icon('check',14)));
      };

      const effortPaneBody=!(workerTarget||matchedEntry)
        ?h('div',{className:'pt-ext-picker-effort-empty','data-testid':'agy-external-effort-empty'},text('选择具体模型后可设置思考级别','Select a model to set thinking level'))
        :(isCodexTarget||isClaudeTarget||isCompanionTarget)
          ?(supportedEfforts.length>0
              ?h('div',{className:'pt-ext-picker-effort-list',role:'listbox','aria-label':thinkingLevelLabel,'data-testid':'agy-external-effort-list'},
                  renderEffortOption({value:'',label:text('默认','Default'),hint:modelDefaultEffort||'',tip:followModelDefaultLabel}),
                  ...supportedEfforts.map(e=>renderEffortOption({value:e.reasoningEffort,label:e.reasoningEffort,tip:e.description,literal:true})))
              :h('div',{className:'pt-ext-picker-effort-empty','data-testid':'agy-external-effort-unsupported'},text('当前模型不支持调节思考级别','This model has no configurable thinking levels')))
          :(customSupportedEfforts.length>0
              ?h('div',{className:'pt-ext-picker-effort-list',role:'listbox','aria-label':thinkingLevelLabel,'data-testid':'agy-external-effort-list'},
                  renderEffortOption({value:'',label:customEffortMeta('').label,tip:isExternalPicker?followModelDefaultLabel:undefined}),
                  ...customSupportedEfforts.map(lvl=>{
                    const meta=customEffortMeta(lvl);
                    return renderEffortOption({value:lvl,label:meta.label,literal:meta.literal});
                  }))
              :h('div',{className:'pt-ext-picker-effort-empty','data-testid':'agy-external-effort-unsupported'},text('当前模型不支持调节思考级别','This model has no configurable thinking levels')));

      const moveSpeedFocus=event=>{
        if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault?.();
        const items=[...(event.currentTarget?.parentElement?.querySelectorAll?.('[role="option"]')||[])];
        if(!items.length)return;
        const index=items.indexOf(event.currentTarget);
        const delta=(event.key==='ArrowRight'||event.key==='ArrowDown')?1:-1;
        const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+delta+items.length)%items.length;
        items[next]?.focus?.();
      };

      const renderSpeedOption=({value,label,tip,kind='',literal=false})=>{
        const selected=effectiveServiceTier===value;
        const idSuffix=value||'default';
        return h('button',{
          key:idSuffix,
          type:'button',
          className:'pt-ext-speed-pill',
          role:'option',
          'aria-selected':selected,
          'data-service-tier':value,
          'data-tier-kind':kind||undefined,
          'data-testid':`agy-setting-externalCodexServiceTier-${idSuffix}`,
          'data-pt-tip':tip||undefined,
          onKeyDown:moveSpeedFocus,
          onClick:()=>pickServiceTier(value)
        },codexSpeedBoltIcon(kind,11),h('span',{translate:literal?'no':undefined},label));
      };

      const speedPaneSection=showCodexServiceTier
        ?h('div',{className:'pt-ext-picker-speed','data-testid':'agy-external-service-tier-pane'},
            h('div',{className:'pt-ext-picker-speed-head'},
              h('span',{className:'pt-ext-picker-effort-title'},serviceTierLabel)),
            h('div',{
              className:'pt-ext-picker-speed-seg',
              role:'listbox',
              'aria-label':serviceTierLabel,
              'data-dense':supportedServiceTiers.length>=2?'true':undefined,
              'data-wrap':supportedServiceTiers.length>=3?'true':undefined,
              'data-testid':'agy-setting-externalCodexServiceTier'
            },
              renderSpeedOption({value:'',label:text('默认','Default'),tip:serviceTierDefaultTip}),
              ...supportedServiceTiers.map(item=>renderSpeedOption({
                value:item.serviceTier,
                label:codexServiceTierDisplayName(item.serviceTier,item.name),
                tip:item.description,
                kind:codexServiceTierKind(item.serviceTier,item.name),
                literal:true
              }))))
        :null;

      const showClaudeSection=includeClaude&&((!q&&effectiveRail==='claude')||(claudeAvailable&&visibleClaudeEntries.length>0));

      const targetPickerEl=h(HC,{open:targetPickerOpen,onOpenChange:openPickerChange,placement:'bottom-end',disableMobileSheet:true},
        h(IC,{asChild:true},targetTriggerBtn),
        (isExternalPicker||targetPickerOpen)&&h(JC,{className:`pt-ext-picker-pop pt-popover-card${includeEffort||includeServiceTier?'':' pt-model-picker-compact'}`,role:'dialog','aria-label':execModelLabel,'data-testid':pickerId},
          h('div',{'data-agy-powertools-root':'unified-model-picker',className:'pt-ext-picker-shell',onKeyDown:onPickerKeyDown},
            h('div',{className:'pt-ext-picker-rail',role:'tablist','aria-orientation':'vertical','aria-label':text('自定义供应商','Custom providers'),'data-testid':'agy-ext-picker-rail'},
              h('button',{
                key:'auto',
                type:'button',
                role:'tab',
                className:'pt-ext-rail-btn',
                'aria-selected':!q&&effectiveRail==='auto',
                'aria-label':text('全部模型','All models'),
                'data-pt-tip':text('全部模型','All models'),
                'data-pt-tip-place':'right',
                'data-testid':'agy-ext-picker-rail-auto',
                onKeyDown:moveRailFocus,
                onClick:()=>{setActiveRail('auto');if(targetSearch)setTargetSearch('');}
              },icon('auto_awesome',16,{'aria-hidden':true})),
              showCodexRail&&h('button',{
                key:'codex',
                type:'button',
                role:'tab',
                className:'pt-ext-rail-btn',
                'aria-selected':!q&&effectiveRail==='codex',
                'aria-label':codexMeta,
                'data-pt-tip':codexMeta,
                'data-pt-tip-place':'right',
                'data-testid':'agy-ext-picker-rail-codex',
                onKeyDown:moveRailFocus,
                onClick:()=>{setActiveRail('codex');if(targetSearch)setTargetSearch('');}
              },codexRailIcon(16)),
              showClaudeRail&&h('button',{
                key:'claude',
                type:'button',
                role:'tab',
                className:'pt-ext-rail-btn',
                'aria-selected':!q&&effectiveRail==='claude',
                'aria-label':claudeMeta,
                'data-pt-tip':claudeMeta,
                'data-pt-tip-place':'right',
                'data-testid':'agy-ext-picker-rail-claude',
                onKeyDown:moveRailFocus,
                onClick:()=>{
                  setActiveRail('claude');
                  if(targetSearch)setTargetSearch('');
                  if(!claudeInfo?.probed&&!loadingClaude)onInspectClaude?.();
                }
              },claudeRailIcon(16)),
              ...companionGroups.map(g=>h('button',{
                key:g.id,
                type:'button',
                role:'tab',
                className:'pt-ext-rail-btn',
                'data-protocol':'companion',
                'aria-selected':!q&&effectiveRail===g.id,
                'aria-label':g.meta,
                'data-pt-tip':`${g.meta} (${text('伴生插件','Companion mod')})`,
                'data-pt-tip-place':'right',
                'data-testid':`agy-ext-picker-rail-${g.id}`,
                onKeyDown:moveRailFocus,
                onClick:()=>{
                  setActiveRail(g.id);
                  if(targetSearch)setTargetSearch('');
                  if(!g.probed&&!loadingCompanions)onInspectCompanions?.();
                }
              },h('span',{className:'pt-ext-rail-mono',translate:'no'},g.monogram))),
              ...providerGroups.map(g=>h('button',{
                key:g.id,
                type:'button',
                role:'tab',
                className:'pt-ext-rail-btn',
                'data-protocol':g.protocol,
                'aria-selected':!q&&effectiveRail===g.id,
                'aria-label':g.name,
                'data-pt-tip':`${g.name} (${g.protoLabel})`,
                'data-pt-tip-place':'right',
                'data-testid':`agy-ext-picker-rail-${g.id}`,
                onKeyDown:moveRailFocus,
                onClick:()=>{setActiveRail(g.id);if(targetSearch)setTargetSearch('');}
              },h('span',{className:'pt-ext-rail-mono',translate:'no'},g.monogram)))),
            h('div',{className:'pt-ext-picker-models','data-testid':'agy-ext-picker-models'},
              h('div',{className:'pt-ext-picker-toolbar'},
                h('input',{
                  className:'pt-acct-input pt-ext-picker-search',type:'search',autoFocus:true,value:targetSearch,
                  placeholder:searchModelsLabel,
                  'aria-label':searchModelsLabel,
                  'data-testid':searchId,
                  onChange:e=>setTargetSearch(e.target.value),
                  onKeyDown:e=>{
                    if(e.key==='ArrowDown'){e.preventDefault();e.currentTarget.parentElement?.nextElementSibling?.querySelector('[role="option"]')?.focus();}
                    else if(e.key==='Enter'&&allVisibleEntries.length===1){e.preventDefault();pickTarget(allVisibleEntries[0].ref);}
                  }
                }),
                isExternalPicker&&h('button',{
                  type:'button',
                  className:'pt-acct-pop-refresh',
                  disabled:refreshingCatalog||loadingClaude||loadingCompanions,
                  'aria-label':refreshCatalogLabel,
                  'data-pt-tip':refreshCatalogLabel,
                  'data-testid':'agy-ext-catalog-refresh',
                  onClick:()=>onRefreshCatalog?.(effectiveRail)
                },icon('refresh',14,(refreshingCatalog||loadingClaude||loadingCompanions)?{className:'animate-spin'}:{})),
                allowClear&&workerTarget&&h(Uy,{variant:'ghost',size:'sm',type:'button','data-testid':isExternalPicker?'agy-setting-externalWorkerTarget-clear':`agy-model-assign-clear-${slot}`,onClick:()=>pickTarget('')},text('清空','Clear'))),
              h('div',{className:'pt-ext-picker-list',role:'listbox','aria-label':execModelLabel},
                showAutoOption&&h('button',{
                  key:'__auto__',type:'button',className:'pt-font-option',role:'option','aria-selected':!workerTarget,
                  'data-testid':isExternalPicker?'agy-setting-externalWorkerTarget-auto':`agy-model-assign-follow-${slot}`,
                  'data-target':'',
                  onKeyDown:moveListFocus,
                  onClick:()=>pickTarget('')
                },h('span',null,autoLabel),!workerTarget&&icon('check',14)),
                !showAutoOption&&!showClaudeSection&&!activeCompanionGroup&&allVisibleEntries.length===0&&h('div',{className:'pt-muted',style:{padding:'6px 8px'}},q?text('没有匹配的模型','No matching models'):text('暂无可用模型','No models configured')),
                codexAvailable&&visibleCodexEntries.length>0&&h(R.Fragment,{key:'sec-codex'},
                  h('div',{className:'pt-ext-picker-section','data-testid':'agy-ext-picker-section-codex'},
                    h('span',{translate:'no'},codexMeta)),
                  ...visibleCodexEntries.map(entry=>renderTargetOption(entry,effectiveRail==='auto'||Boolean(q)))),
                showClaudeSection&&h(R.Fragment,{key:'sec-claude'},
                  h('div',{className:'pt-ext-picker-section','data-testid':'agy-ext-picker-section-claude'},
                    h('span',{translate:'no'},claudeMeta)),
                  loadingClaude
                    ?h('div',{className:'pt-ext-picker-claude-empty','data-testid':'agy-ext-picker-claude-loading'},text('正在检测本机 Claude Code CLI…','Checking local Claude Code CLI…'))
                    :(claudeAvailable&&visibleClaudeEntries.length>0
                      ?visibleClaudeEntries.map(entry=>renderTargetOption(entry,effectiveRail==='auto'||Boolean(q)))
                      :h('div',{className:'pt-ext-picker-claude-empty','data-testid':'agy-ext-picker-claude-unavailable'},
                          h('span',{className:'pt-ext-picker-claude-empty-title'},text('未检测到本机 Claude Code CLI','Local Claude Code CLI not detected')),
                          h('span',null,text('请先在本机安装并登录 Claude Code CLI，随后点击刷新加载模型。','Install Claude Code CLI and sign in locally, then click refresh to load models.')))),
                  h('div',{className:'pt-ext-picker-claude-note','data-testid':'agy-ext-picker-claude-notice'},claudeLocalMcpNotice())),
                activeCompanionGroup
                  ?h(R.Fragment,{key:`sec-companion-${activeCompanionGroup.adapterId}`},
                      h('div',{className:'pt-ext-picker-section','data-testid':`agy-ext-picker-section-${activeCompanionGroup.id}`},
                        h('span',{translate:'no'},activeCompanionGroup.name),
                        h('span',{className:'pt-ext-picker-section-meta',translate:'no'},activeCompanionGroup.meta)),
                      loadingCompanions
                        ?h('div',{className:'pt-ext-picker-claude-empty','data-testid':`agy-ext-picker-companion-loading-${activeCompanionGroup.adapterId}`},text('正在检测伴生插件适配器…','Checking companion adapter…'))
                        :(activeCompanionGroup.available&&visibleCompanionEntries.length>0
                          ?visibleCompanionEntries.map(entry=>renderTargetOption(entry,false))
                          :h('div',{className:'pt-ext-picker-claude-empty','data-testid':`agy-ext-picker-companion-unavailable-${activeCompanionGroup.adapterId}`},
                              h('span',{className:'pt-ext-picker-claude-empty-title'},text('伴生适配器当前不可用','Companion adapter unavailable')),
                              h('span',null,activeCompanionGroup.error||text('请确认对应工具已在本机安装并登录，随后点击刷新重试。','Confirm the companion tool is installed and signed in locally, then click refresh to retry.')))))
                  :(visibleCompanionEntries.length>0&&h(R.Fragment,{key:'sec-companions'},
                      h('div',{className:'pt-ext-picker-section','data-testid':'agy-ext-picker-section-companions'},
                        h('span',null,text('伴生插件','Companion mod'))),
                      ...visibleCompanionEntries.map(entry=>renderTargetOption(entry,true)))),
                activeProviderGroup
                  ?h(R.Fragment,{key:`sec-provider-${activeProviderGroup.id}`},
                      h('div',{className:'pt-ext-picker-section','data-testid':`agy-ext-picker-section-provider-${activeProviderGroup.id}`},
                        h('span',{translate:'no'},activeProviderGroup.name),
                        h('span',{className:'pt-ext-picker-section-meta',translate:'no'},activeProviderGroup.protoLabel)),
                      ...visibleProviderEntries.map(entry=>renderTargetOption(entry,false)))
                  :(visibleProviderEntries.length>0&&h(R.Fragment,{key:'sec-providers'},
                      h('div',{className:'pt-ext-picker-section','data-testid':'agy-ext-picker-section-providers'},
                        h('span',null,text('自定义供应商','Custom providers'))),
                      ...visibleProviderEntries.map(entry=>renderTargetOption(entry,true)))))),
            (includeEffort||includeServiceTier)&&h('div',{className:'pt-ext-picker-effort','data-testid':'agy-external-effort-pane'},
              includeEffort&&h('div',{className:'pt-ext-picker-effort-head'},
                h('span',{className:'pt-ext-picker-effort-title'},thinkingLevelLabel),
                workerTarget&&h('span',{className:'pt-ext-picker-effort-model',translate:targetIsLiteral?'no':undefined,'data-pt-tip':targetDisplayLabel,'data-testid':'agy-external-effort-model'},targetDisplayLabel)),
              includeEffort&&effortPaneBody,
              speedPaneSection))));

      const warningLabel=warning
        ||(untrustedCompanionTarget
          ?text('当前所选伴生适配器未启用信任，请先在「插件的插件」中启用。','The selected companion adapter is not trusted yet. Enable it under Plugins for Powertools first.')
          :(unconfiguredCodexTarget?subLabel('当前所选模型不在本机 Codex 已配置模型列表中，请重新选择或刷新目录。','Selected model is not in local configured Codex models; re-select or refresh catalog.'):''));
      return h('div',{className:'pt-model-picker-control'},targetPickerEl,
        warningLabel&&h('div',{className:'pt-muted pt-model-picker-warning',role:'alert',
          'data-testid':isExternalPicker?'agy-setting-externalWorkerTarget-warning':`agy-model-assign-warning-${slot}`},warningLabel));
    }
    function AiModelRow({slot,settingKey,options,providers,label,description}){
      const value=String(options[settingKey]||'').trim();
      const effortKey=slot==='default'?'':settingKey.replace(/Model$/,'Effort');
      const defaultRef=String(options.betaAiModel||'').trim();
      const effectiveRef=value||(slot==='default'?'':defaultRef);
      const modelName=ref=>ref.includes('::')?ref.slice(ref.indexOf('::')+2):ref;
      const modelId=modelName(effectiveRef);
      const configured=Boolean(modelId&&providers.some(p=>`${p.id}::${modelId}`===effectiveRef&&Array.isArray(p.models)&&p.models.includes(modelId)));
      const unconfigured=text('未配置模型','No model configured');
      const defaultName=modelName(defaultRef)||defaultRef;
      const followLabel=defaultRef?`${text('跟随默认模型','Follow default model')}${
        String(options.language).startsWith('zh-')?`（${defaultName}）`:` (${defaultName})`}`:unconfigured;
      return h(UP,{label,description,'data-testid':`agy-setting-row-${settingKey}`,rightElement:h(UnifiedModelPicker,{
        key:slot,slot,value,providers,label,includeCodex:false,includeEffort:Boolean(effortKey),includeServiceTier:false,allowClear:true,
        defaultRef:effortKey?defaultRef:'',workerEffort:effortKey?options[effortKey]||'':undefined,
        emptyLabel:slot==='default'?unconfigured:undefined,
        followDefaultLabel:slot==='default'?undefined:followLabel,
        warning:effectiveRef&&!configured?text('找不到已配置的模型，请重新选择。','The configured model is unavailable. Choose another model.'):undefined,
        onChange:({value:nextRef,workerEffort})=>{
          const patch={};
          if(nextRef!==undefined)patch[settingKey]=nextRef;
          if(effortKey&&workerEffort!==undefined)patch[effortKey]=workerEffort;
          if(!effortKey&&nextRef!==undefined){
            const nextId=modelName(nextRef);
            const provider=providers.find(p=>`${p.id}::${nextId}`===nextRef);
            const supported=resolveCustomModelEfforts(nextId,provider?.protocol,provider?.modelMeta?.[nextId]);
            for(const key of ['betaAiTranslate','betaAiPredict','betaAiEnhance']){
              if(!options[`${key}Model`]&&options[`${key}Effort`]&&!supported.includes(options[`${key}Effort`]))patch[`${key}Effort`]='';
            }
          }
          void env.change?.(patch);
        }
      })});
    }
    function ExternalSubagentsSection({options,providers,withBetaBadge}){
      const enabled=Boolean(options.externalSubagents);
      const permission=['read-only','workspace-write','workspace-exec','full-access'].includes(options.externalPermission)?options.externalPermission:'read-only';
      const workerTarget=String(options.externalWorkerTarget||'').trim();
      const isClaudeTarget=workerTarget.startsWith('claude::');
      const isCompanionTarget=workerTarget.startsWith('mod:');
      const trustedAdaptersKey=(Array.isArray(options.trustedCompanionAdapters)?options.trustedCompanionAdapters:[]).join(',');
      const [permPopoverOpen,setPermPopoverOpen]=R.useState(false);
      const permTriggerRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const execModelLabel=text('执行模型','Execution model');
      const [codexInfoState,setCodexInfo]=R.useState(()=>{
        const seed=env.externalWorkers?.();
        return seed?.codex&&typeof seed.codex==='object'?seed.codex:null;
      });
      const cachedCodex=env.externalWorkers?.()?.codex;
      const codexInfo=codexInfoState||(cachedCodex&&typeof cachedCodex==='object'?cachedCodex:null);
      const [claudeInfoState,setClaudeInfo]=R.useState(()=>{
        const seed=env.externalWorkers?.()?.claude;
        return seed&&typeof seed==='object'&&seed.probed?seed:null;
      });
      const cachedClaude=env.externalWorkers?.()?.claude;
      const claudeInfo=claudeInfoState||(cachedClaude&&typeof cachedClaude==='object'&&cachedClaude.probed?cachedClaude:null);
      const [companionsState,setCompanionsState]=R.useState(()=>{
        const seed=env.externalWorkers?.()?.companions;
        return Array.isArray(seed)?seed:null;
      });
      const cachedCompanions=env.externalWorkers?.()?.companions;
      const companions=companionsState||(Array.isArray(cachedCompanions)?cachedCompanions:[]);
      const [loadingClaude,setLoadingClaude]=R.useState(false);
      const [loadingCompanions,setLoadingCompanions]=R.useState(false);
      const [refreshingCatalog,setRefreshingCatalog]=R.useState(false);
      const mountedRef=R.useRef?R.useRef(true):R.useState(()=>({current:true}))[0];

      const fetchCatalog=async({forceCatalog=false,forceCodexCatalog=false,includeClaudeCatalog=false,forceClaudeCatalog=false,includeCompanionCatalog=false,forceCompanionCatalog=false}={})=>{
        const isRefresh=Boolean(forceCatalog||forceCodexCatalog||forceClaudeCatalog||forceCompanionCatalog);
        const wantsClaude=Boolean(forceCatalog||includeClaudeCatalog||forceClaudeCatalog);
        const wantsCompanions=Boolean(forceCatalog||includeCompanionCatalog||forceCompanionCatalog);
        if(isRefresh)setRefreshingCatalog(true);
        if(wantsClaude)setLoadingClaude(true);
        if(wantsCompanions)setLoadingCompanions(true);
        try{
          const reqOpts={};
          if(forceCatalog)reqOpts.forceCatalog=true;
          if(forceCodexCatalog)reqOpts.forceCodexCatalog=true;
          if(includeClaudeCatalog)reqOpts.includeClaudeCatalog=true;
          if(forceClaudeCatalog)reqOpts.forceClaudeCatalog=true;
          if(includeCompanionCatalog)reqOpts.includeCompanionCatalog=true;
          if(forceCompanionCatalog)reqOpts.forceCompanionCatalog=true;
          const res=await env.listExternalWorkers?.(reqOpts);
          if(mountedRef.current&&res?.ok){
            if(res.codex&&typeof res.codex==='object')setCodexInfo(res.codex);
            if(res.claude&&typeof res.claude==='object'&&(wantsClaude||res.claude.probed))setClaudeInfo({...res.claude,probed:true});
            if(Array.isArray(res.companions))setCompanionsState(res.companions);
          }
        }catch{}
        finally{
          if(mountedRef.current){
            if(isRefresh)setRefreshingCatalog(false);
            if(wantsClaude)setLoadingClaude(false);
            if(wantsCompanions)setLoadingCompanions(false);
          }
        }
      };

      R.useEffect(()=>{
        mountedRef.current=true;
        if(enabled){
          const wantsCompanions=Boolean(trustedAdaptersKey||isCompanionTarget);
          void fetchCatalog({
            ...(isClaudeTarget?{includeClaudeCatalog:true}:{}),
            ...(wantsCompanions?{includeCompanionCatalog:true}:{})
          });
        }
        return()=>{mountedRef.current=false;};
      },[enabled,isClaudeTarget,isCompanionTarget,trustedAdaptersKey]);

      const changeModel=({value,workerEffort,codexEffort,claudeEffort,serviceTier})=>{
        const patch={};
        if(value!==undefined)patch.externalWorkerTarget=value;
        if(workerEffort!==undefined)patch.externalWorkerEffort=workerEffort;
        if(codexEffort!==undefined)patch.externalCodexEffort=codexEffort;
        if(claudeEffort!==undefined)patch.externalClaudeEffort=claudeEffort;
        if(serviceTier!==undefined)patch.externalCodexServiceTier=serviceTier;
        void env.change?.(patch);
      };

      const permLabel=text('工作区权限','Workspace permission');
      const permOptions=subagentPermissionOptions(isClaudeTarget);
      const activePerm=permOptions.find(o=>o.value===permission)||permOptions[0];
      const pickPermission=nextPerm=>{
        setPermPopoverOpen(false);
        void env.change?.({externalPermission:nextPerm});
      };
      const movePermFocus=event=>{
        if(event.key==='Escape'){
          event.preventDefault?.();
          setPermPopoverOpen(false);
          permTriggerRef.current?.focus?.();
          return;
        }
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault?.();
        const items=[...(event.currentTarget?.parentElement?.querySelectorAll?.('[role="option"]')||[])];
        if(!items.length)return;
        const index=items.indexOf(event.currentTarget);
        const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
        items[next]?.focus?.();
      };
      const permTriggerBtn=h('button',{
        ref:permTriggerRef,
        type:'button',
        className:'agy-field pt-field pt-perm-trigger',
        'aria-label':permLabel,
        'aria-haspopup':'listbox',
        'aria-expanded':permPopoverOpen,
        'data-testid':'agy-setting-externalPermission',
        onClick:typeof HC==='function'?undefined:()=>setPermPopoverOpen(v=>!v)
      },
        h('span',{className:'pt-perm-trigger-main'},
          icon(activePerm.icon,15,{'aria-hidden':true,style:{flexShrink:0}}),
          h('span',null,activePerm.title)),
        icon('expand_more'));
      const permPickerEl=h(HC,{open:permPopoverOpen,onOpenChange:next=>setPermPopoverOpen(Boolean(next)),placement:'bottom-end',disableMobileSheet:true},
        h(IC,{asChild:true},permTriggerBtn),
        h(JC,{className:'pt-perm-popover pt-popover-card',role:'dialog','aria-label':permLabel,'data-testid':'agy-external-permission-popover'},h('div',{'data-agy-powertools-root':'external-permission-popover'},
          h('div',{className:'pt-perm-head'},permLabel),
          h('div',{className:'pt-perm-list',role:'listbox','aria-label':permLabel},
            ...permOptions.map(opt=>{
              const selected=opt.value===permission;
              return h('button',{
                key:opt.value,
                type:'button',
                className:'pt-perm-item',
                role:'option',
                'aria-selected':selected,
                'data-value':opt.value,
                'data-testid':`agy-setting-externalPermission-${opt.value}`,
                onKeyDown:movePermFocus,
                onClick:()=>pickPermission(opt.value)
              },
                h('span',{className:'pt-perm-ico','aria-hidden':true},icon(opt.icon,16)),
                h('span',{className:'pt-perm-copy'},
                  h('span',{className:'pt-perm-title'},opt.title),
                  h('span',{className:'pt-perm-sub'},opt.subtitle)),
                selected&&h('span',{className:'pt-perm-check','aria-hidden':true},icon('check',15)));
            })))));

      const sectionLabel=text('子智能体 (Powertools)','Subagents (Powertools)');
      const sectionDesc=text('开启后允许通过官方 MCP 将本地代码库读写、测试与审查任务委派给本机 Codex、Claude Code 或自定义供应商模型，默认关闭。','Allow delegating local repository read/write, test, and review tasks to local Codex, Claude Code, or custom provider models via official MCP; disabled by default.');
      const forcePermission=options.externalForcePermission===true;
      const forceLabel=text('始终使用上方权限','Always use the permission above');
      const forceDesc=text('开启后，子智能体始终使用上方选择的权限，主会话不能调低，审查类任务也一样。选择「完全访问」时，本机 Codex 和 Claude Code 每次都可访问本机文件和网络并运行命令；自定义供应商模型最高为「编辑与命令」。','When on, subagents always run with the permission selected above, including review tasks, and the main chat cannot lower it. With Full access, local Codex and Claude Code can reach host files and the network and run commands every time; custom provider models go up to Edit & run.');
      const overrideLabel=text('允许主会话覆写模型与挡位','Allow main chat to override model & effort');
      const overrideDesc=text('关闭时锁定上方所选模型与挡位，防止主会话擅自切换其他模型；开启后允许主会话按任务动态指定。','When off, locks the selected model and effort above so the main chat cannot switch models on its own; turn on to let it choose dynamically.');
      const claudeExecUnsupported=Boolean(
        isClaudeTarget
        &&permission==='workspace-exec'
        &&claudeInfo?.probed
        &&claudeInfo?.available
        &&claudeInfo?.capabilities?.permissionPromptsNone===false
      );

      return h(R.Fragment,null,
        h(UP,{
          key:'externalSubagents',
          label:withBetaBadge(sectionLabel),
          description:sectionDesc,
          descriptionId:'agy-setting-description-externalSubagents',
          'data-testid':'agy-setting-row-externalSubagents',
          rightElement:h(XP,{
            checked:enabled,
            onCheckedChange:externalSubagents=>{void env.change({externalSubagents});},
            'aria-label':sectionLabel,
            'aria-describedby':'agy-setting-description-externalSubagents',
            'data-testid':'agy-setting-externalSubagents'
          })
        }),
        enabled&&h('div',{key:'externalSubagentsOptions',className:'pt-bubble-panel','data-testid':'agy-setting-row-externalSubagentsOptions'},
          h('div',{className:'pt-bubble-head pt-sub-toggle-row','data-testid':'agy-setting-row-externalWorkerTarget'},
            h('div',{className:'pt-bubble-meta'},h('div',{className:'pt-bubble-title'},execModelLabel)),
            h(UnifiedModelPicker,{key:'external',label:execModelLabel,providers,includeCodex:true,includeClaude:true,includeEffort:true,includeServiceTier:true,allowClear:true,
              codexInfo,claudeInfo,loadingClaude,companions,loadingCompanions,refreshingCatalog,
              onInspectClaude:()=>{void fetchCatalog({includeClaudeCatalog:true});},
              onInspectCompanions:()=>{void fetchCatalog({includeCompanionCatalog:true});},
              onRefreshCatalog:rail=>{
                if(rail==='claude'){
                  void fetchCatalog({includeClaudeCatalog:true,forceClaudeCatalog:true});
                  return;
                }
                if(typeof rail==='string'&&rail.startsWith('mod:')){
                  void fetchCatalog({includeCompanionCatalog:true,forceCompanionCatalog:true});
                  return;
                }
                const refreshClaude=rail==='auto'&&(isClaudeTarget||Boolean(claudeInfo?.probed));
                const refreshCompanions=Boolean(trustedAdaptersKey||isCompanionTarget);
                void fetchCatalog({
                  forceCodexCatalog:true,
                  ...(refreshClaude?{forceCatalog:true,includeClaudeCatalog:true,forceClaudeCatalog:true}:{}),
                  ...(refreshCompanions?{includeCompanionCatalog:true,forceCompanionCatalog:true}:{})
                });
              },
              value:workerTarget,
              workerEffort:options.externalWorkerEffort?.trim(),codexEffort:options.externalCodexEffort?.trim(),claudeEffort:options.externalClaudeEffort?.trim(),
              serviceTier:options.externalCodexServiceTier,onChange:changeModel})),
          h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-externalPermission'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},permLabel),
              permission==='full-access'&&!forcePermission&&h('div',{className:'pt-muted','data-testid':'agy-setting-externalPermission-warning',style:{color:'var(--warning)',fontSize:12,marginTop:2}},fullAccessWarning(isClaudeTarget)),
              claudeExecUnsupported&&h('div',{className:'pt-muted','data-testid':'agy-setting-externalPermission-claude-version-warning',role:'alert',style:{color:'var(--warning)',fontSize:12,marginTop:2}},text('「编辑与命令」依赖 --permission-prompts none，需要 Claude Code CLI >= 2.1.259。请升级 Claude Code CLI 或改用「编辑代码」/「只读」。','Edit & run requires Claude Code CLI >= 2.1.259 for --permission-prompts none. Upgrade Claude Code CLI or choose Edit code / Read-only.')),
              isClaudeTarget&&h('div',{className:'pt-muted','data-testid':'agy-setting-externalPermission-claude-note',style:{fontSize:12,marginTop:2}},claudeLocalMcpNotice())),
            permPickerEl),
          h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-externalForcePermission'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},forceLabel),
              h('div',{className:'pt-muted',id:'agy-setting-description-externalForcePermission',style:forcePermission&&permission==='full-access'?{color:'var(--warning)'}:undefined},forceDesc)),
            h(XP,{
              checked:forcePermission,
              onCheckedChange:val=>{void env.change?.({externalForcePermission:val});},
              'aria-label':forceLabel,
              'aria-describedby':'agy-setting-description-externalForcePermission',
              'data-testid':'agy-setting-externalForcePermission'
            })),
          h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-externalAllowModelOverride'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},overrideLabel),
              h('div',{className:'pt-muted',id:'agy-setting-description-externalAllowModelOverride'},overrideDesc)),
            h(XP,{
              checked:Boolean(options.externalAllowModelOverride),
              onCheckedChange:val=>{void env.change?.({externalAllowModelOverride:val});},
              'aria-label':overrideLabel,
              'aria-describedby':'agy-setting-description-externalAllowModelOverride',
              'data-testid':'agy-setting-externalAllowModelOverride'
            })),
          typeof env.openManagementTab==='function'&&h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-externalHistory'},
            h('div',{className:'pt-bubble-meta'},h('div',{className:'pt-bubble-title'},text('全部会话','All conversations'))),
            h(Uy,{
              variant:'ghost',
              size:'sm',
              type:'button',
              'data-testid':'agy-setting-open-all-subagents',
              onClick:()=>{env.openManagementTab('subagents');}
            },text('查看全部','View all')))));
    }
    const validGithubUrl=url=>{try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='github.com'&&!u.username&&!u.password;}catch{return false;}};
    const ResetSectionIcon=()=>h('svg',{width:13,height:13,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M3.25 6.25A5.25 5.25 0 1 1 3.7 11'}),h('path',{d:'M2.75 3.25v3h3'}));
    const ModGlyphIcon=({kind})=>{
      if(kind==='models')return h('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M10 2.5L16.5 6.25L10 10L3.5 6.25L10 2.5Z'}),h('path',{d:'M3.5 10L10 13.75L16.5 10'}),h('path',{d:'M3.5 13.75L10 17.5L16.5 13.75'}));
      if(kind==='compute')return h('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('rect',{x:'6',y:'6',width:'8',height:'8',rx:'1.5'}),h('rect',{x:'8.5',y:'8.5',width:'3',height:'3',rx:'0.5',fill:'currentColor',stroke:'none'}),h('path',{d:'M8 3.25V6M12 3.25V6M8 14v2.75M12 14v2.75M3.25 8H6M3.25 12H6M14 8h2.75M14 12h2.75'}));
      if(kind==='theme')return h('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M10 3a7 7 0 1 0 0 14h1.1a1.7 1.7 0 0 0 1.2-2.9 1.7 1.7 0 0 1 1.2-2.9H15a2 2 0 0 0 2-2A6.2 6.2 0 0 0 10 3Z'}),h('circle',{cx:'6.5',cy:'9.2',r:'0.9',fill:'currentColor',stroke:'none'}),h('circle',{cx:'9.5',cy:'6.6',r:'0.9',fill:'currentColor',stroke:'none'}),h('circle',{cx:'13',cy:'7.8',r:'0.9',fill:'currentColor',stroke:'none'}));
      if(kind==='terminal')return h('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('rect',{x:'2.75',y:'4',width:'14.5',height:'12',rx:'2.5'}),h('path',{d:'M6.25 8.25L8.75 10.5L6.25 12.75'}),h('path',{d:'M10.75 12.75H13.75'}));
      return h('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M7.5 3.5h5a1.5 1.5 0 0 1 1.5 1.5v1.6a1.75 1.75 0 1 1 0 3.3v1.6a1.5 1.5 0 0 1-1.5 1.5H10.9a1.75 1.75 0 1 0-3.3 0H6a1.5 1.5 0 0 1-1.5-1.5V6A2.5 2.5 0 0 1 7.5 3.5Z'}));
    };
    const ModPlusIcon=()=>h('svg',{width:15,height:15,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:'1.6',strokeLinecap:'round','aria-hidden':true},h('path',{d:'M8 3.25v9.5'}),h('path',{d:'M3.25 8h9.5'}));
    const ModMoreIcon=()=>h('svg',{width:15,height:15,viewBox:'0 0 16 16',fill:'currentColor','aria-hidden':true},h('circle',{cx:'8',cy:'3.5',r:'1.2'}),h('circle',{cx:'8',cy:'8',r:'1.2'}),h('circle',{cx:'8',cy:'12.5',r:'1.2'}));
    function ExternalAcpSourcesManager({options}){
      const extraDirs=Array.isArray(options?.extraAcpDirs)?options.extraAcpDirs:[];
      const disabledIds=Array.isArray(options?.disabledAcpSourceIds)?options.disabledAcpSourceIds:[];
      const active=Boolean(options?.includeExternalAcp||options?.includeT3Acp||options?.includeOrcaAcp||extraDirs.length>0);
      const [sources,setSources]=R.useState(null);
      const [loading,setLoading]=R.useState(false);
      const [customOpen,setCustomOpen]=R.useState(false);
      const [draftDir,setDraftDir]=R.useState('');
      const mountedRef=R.useRef?R.useRef(true):R.useState(()=>({current:true}))[0];
      const extraDirsKey=JSON.stringify(extraDirs);
      const disabledIdsKey=JSON.stringify(disabledIds);
      const loadSources=async(force=false)=>{
        if(typeof env.listAcpSources!=='function')return;
        setLoading(true);
        try{
          const res=await env.listAcpSources({force});
          if(!mountedRef.current)return;
          setSources(Array.isArray(res?.sources)?res.sources:[]);
        }catch{
          if(mountedRef.current)setSources([]);
        }finally{
          if(mountedRef.current)setLoading(false);
        }
      };
      R.useEffect(()=>{
        mountedRef.current=true;
        if(active)void loadSources(false);
        return()=>{mountedRef.current=false;};
      },[active,Boolean(options?.includeExternalAcp),Boolean(options?.includeT3Acp),Boolean(options?.includeOrcaAcp),extraDirsKey,disabledIdsKey]);
      if(!active)return null;
      const disabledSet=new Set(disabledIds);
      const toggleSource=id=>{
        const next=new Set(disabledSet);
        if(next.has(id))next.delete(id);else next.add(id);
        void env.change?.({disabledAcpSourceIds:[...next]});
      };
      const addCustomDir=()=>{
        const clean=draftDir.trim();
        if(!clean)return;
        if(extraDirs.some(d=>d.toLowerCase()===clean.toLowerCase())){setDraftDir('');setCustomOpen(false);return;}
        const next=[...extraDirs,clean].slice(0,16);
        setDraftDir('');
        setCustomOpen(false);
        void env.change?.({extraAcpDirs:next,includeExternalAcp:true});
      };
      const removeCustomDir=idx=>{
        const next=extraDirs.filter((_,i)=>i!==idx);
        void env.change?.({extraAcpDirs:next});
      };
      const privacy=isAccountPrivacy();
      return h('div',{className:'pt-acp-box','data-testid':'agy-acp-sources-manager'},
        h('div',{className:'pt-acp-head'},
          h('span',null,text('已发现的外部 ACP 来源','Discovered external ACP sources')),
          h('div',{style:{display:'inline-flex',alignItems:'center',gap:4}},
            !customOpen&&h(Uy,{
              variant:'ghost',
              size:'sm',
              type:'button',
              'data-testid':'agy-acp-custom-dir-toggle',
              onClick:()=>{setCustomOpen(true);}
            },`+ ${text('自定义目录','Custom directory')}`),
            typeof env.listAcpSources==='function'&&h('button',{
              type:'button',
              className:'pt-acct-pop-refresh',
              disabled:loading,
              'aria-label':text('刷新发现','Refresh discovery'),
              'data-pt-tip':text('刷新发现','Refresh discovery'),
              'data-testid':'agy-acp-sources-refresh',
              onClick:()=>{void loadSources(true);}
            },icon('refresh',14,loading?{className:'animate-spin'}:{})))),
        loading&&sources===null
          ?h('div',{className:'pt-muted',style:{fontSize:12},'data-testid':'agy-acp-sources-loading'},text('正在扫描外部 ACP 客户端…','Scanning external ACP clients…'))
          :(Array.isArray(sources)&&sources.length>0
            ?h('div',{className:'pt-acp-list','data-testid':'agy-acp-sources-list'},
                ...sources.map(src=>{
                  const isEnabled=!disabledSet.has(src.id);
                  const emailText=src.accountEmail?shownAccountEmail(src.accountEmail,privacy):text('未识别账号','Unattributed');
                  return h('label',{key:src.id,className:'pt-acp-row','data-disabled':String(!isEnabled),'data-testid':`agy-acp-source-${src.id}`},
                    h('input',{
                      type:'checkbox',
                      className:'pt-acp-row-check',
                      checked:isEnabled,
                      'aria-label':`${src.label} ${emailText}`,
                      'data-testid':`agy-acp-source-toggle-${src.id}`,
                      onChange:()=>{toggleSource(src.id);}
                    }),
                    h('span',{className:'pt-source-tag','data-source':src.source||'acp',translate:'no'},src.label||'ACP'),
                    h('span',{className:'pt-acp-row-email','data-testid':`agy-acp-source-email-${src.id}`},emailText),
                    !privacy&&src.dataDir&&h('span',{className:'pt-acp-row-path',translate:'no','data-pt-tip':src.dataDir},src.dataDir));
                }))
            :(typeof env.listAcpSources==='function'&&h('div',{className:'pt-muted',style:{fontSize:12},'data-testid':'agy-acp-sources-empty'},text('暂未发现外部 ACP 数据目录。','No external ACP directories discovered yet.')))),
        customOpen&&h('div',{className:'pt-acp-custom-bar','data-testid':'agy-acp-custom-dirs'},
          h('input',{
            type:'text',
            className:'pt-acct-input',
            style:{flex:1,minWidth:0},
            autoFocus:true,
            value:draftDir,
            placeholder:text('自定义 ACP 数据目录路径（可选）','Custom ACP data directory path (optional)'),
            'aria-label':text('自定义 ACP 数据目录路径（可选）','Custom ACP data directory path (optional)'),
            'data-testid':'agy-acp-custom-dir-input',
            onChange:e=>{setDraftDir(e.target.value);},
            onKeyDown:e=>{if(e.key==='Enter'){e.preventDefault();addCustomDir();}else if(e.key==='Escape'){setCustomOpen(false);setDraftDir('');}}
          }),
          h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:!draftDir.trim(),'data-testid':'agy-acp-custom-dir-add',onClick:addCustomDir},text('添加','Add')),
          h(Uy,{variant:'ghost',size:'sm',type:'button','data-testid':'agy-acp-custom-dir-cancel',onClick:()=>{setCustomOpen(false);setDraftDir('');}},text('取消','Cancel'))),
        extraDirs.length>0&&h('div',{className:'pt-acp-custom-chips','data-testid':'agy-acp-custom-dir-list'},
          ...extraDirs.map((dir,idx)=>h('span',{key:`${dir}-${idx}`,className:'pt-acp-chip'},
            h('span',{className:'pt-acp-chip-text',translate:'no','data-pt-tip':dir},dir),
            h('button',{type:'button',className:'pt-acp-chip-rm','aria-label':text('移除目录','Remove directory'),'data-testid':`agy-acp-custom-dir-remove-${idx}`,onClick:()=>{removeCustomDir(idx);}},'×')))));
    }
    function CompanionModsSection({options}){
      const [modsState,setModsState]=R.useState(null);
      const [loading,setLoading]=R.useState(false);
      const [loadError,setLoadError]=R.useState('');
      const [copiedId,setCopiedId]=R.useState('');
      const [copyErrorId,setCopyErrorId]=R.useState('');
      const [openModId,setOpenModId]=R.useState('');
      const mountedRef=R.useRef?R.useRef(true):R.useState(()=>({current:true}))[0];
      const copyTimerRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];

      const fetchMods=async()=>{
        if(typeof env.listCompanionMods!=='function')return;
        setLoading(true);
        setLoadError('');
        try{
          const res=await env.listCompanionMods();
          if(!mountedRef.current)return;
          if(res?.ok&&Array.isArray(res.mods)){
            setModsState(res);
          }else{
            setLoadError(res?.error||text('加载社区伴生插件列表失败','Failed to load companion mods list'));
          }
        }catch{
          if(mountedRef.current)setLoadError(text('加载社区伴生插件列表失败','Failed to load companion mods list'));
        }finally{
          if(mountedRef.current)setLoading(false);
        }
      };

      R.useEffect(()=>{
        mountedRef.current=true;
        void fetchMods();
        return()=>{
          mountedRef.current=false;
          if(copyTimerRef.current)clearTimeout(copyTimerRef.current);
        };
      },[]);

      const docsUrl=validGithubUrl(modsState?.docsUrl)
        ?modsState.docsUrl
        :'https://github.com/WhiteBr1ck/agy-powertools/blob/main/docs/COMPANION_PLUGINS.md';
      const mods=Array.isArray(modsState?.mods)?modsState.mods:[];
      const isZhLang=String(options?.language||'').startsWith('zh');
      const isZhTw=String(options?.language||'')==='zh-TW';

      const localizeModField=field=>{
        if(!field)return '';
        if(typeof field==='string')return field;
        const zh=typeof field['zh-CN']==='string'?field['zh-CN']:'';
        const en=typeof field.en==='string'?field.en:'';
        if(zh&&en)return text(zh,en);
        return zh||en;
      };
      const iconKindFor=mod=>{
        const raw=String(mod?.icon||mod?.category||'').toLowerCase();
        if(['models','compute','theme','terminal'].includes(raw))return raw;
        return 'puzzle';
      };
      const copyInstallPrompt=async mod=>{
        const rawPrompt=isZhLang
          ?(mod?.installPrompt?.['zh-CN']||mod?.installPrompt?.en||'')
          :(mod?.installPrompt?.en||mod?.installPrompt?.['zh-CN']||'');
        const promptText=isZhTw?toTw(rawPrompt):rawPrompt;
        if(!promptText)return;
        try{
          if(typeof navigator?.clipboard?.writeText!=='function')throw new Error('clipboard-unavailable');
          await navigator.clipboard.writeText(promptText);
          setCopyErrorId('');
          setCopiedId(mod.id);
          if(copyTimerRef.current)clearTimeout(copyTimerRef.current);
          if(typeof setTimeout==='function'){
            copyTimerRef.current=setTimeout(()=>{
              if(mountedRef.current)setCopiedId('');
              copyTimerRef.current=null;
            },2000);
          }
        }catch{
          setCopyErrorId(mod.id);
        }
      };

      const trustedAdapters=Array.isArray(options?.trustedCompanionAdapters)?options.trustedCompanionAdapters:[];
      const toggleAdapterTrust=(mod,checked)=>{
        const next=checked
          ?[...new Set([...trustedAdapters,mod.id])]
          :trustedAdapters.filter(id=>id!==mod.id);
        const patch={trustedCompanionAdapters:next};
        const adapterId=mod?.subagentAdapter?.id;
        if(!checked&&adapterId&&String(options?.externalWorkerTarget||'').startsWith(`mod:${adapterId}::`)){
          patch.externalWorkerTarget='';
        }
        void env.change?.(patch);
      };

      const renderModPopover=(mod,{isInstalled,isLocal,statusLabel,statusTone,hasRepo,hasPrompt,isCopied,summaryText,hasAdapter,isTrusted})=>h('div',{'data-agy-powertools-root':'mod-popover',style:{display:'flex',flexDirection:'column',gap:10}},
        h('div',{className:'pt-mod-pop-head'},
          h('div',{className:'pt-mod-pop-title'},
            h('span',{className:'pt-mod-name',translate:'no'},mod.name||mod.id),
            mod.author&&h('span',{className:'pt-mod-author',translate:'no'},`@${mod.author}`)),
          h('span',{className:'pt-mod-pop-status','data-tone':statusTone,'data-testid':`agy-mod-pop-status-${mod.id}`},statusLabel)),
        summaryText&&h('div',{className:'pt-mod-pop-summary'},summaryText),
        isInstalled&&hasAdapter&&h('div',{className:'pt-mod-pop-trust','data-testid':`agy-mod-adapter-trust-row-${mod.id}`},
          h('div',{className:'pt-mod-pop-trust-row'},
            h('div',{className:'pt-mod-pop-trust-copy'},
              h('span',{className:'pt-mod-pop-trust-title'},text('启用为子智能体后端','Enable as subagent backend')),
              h('span',{className:'pt-mod-pop-trust-id',translate:'no'},`mod:${mod.subagentAdapter.id}::default`)),
            h(XP,{
              checked:isTrusted,
              onCheckedChange:next=>toggleAdapterTrust(mod,Boolean(next)),
              'aria-label':text('启用为子智能体后端','Enable as subagent backend'),
              'data-testid':`agy-mod-adapter-trust-${mod.id}`
            })),
          h('div',{className:'pt-mod-pop-trust-note'},text('启用后 Powertools 将在本机以 Node 子进程方式运行此适配器。仅信任你已审阅源码的插件。','When enabled, Powertools runs this adapter locally as a Node subprocess. Only trust plugins whose source you have reviewed.'))),
        (hasPrompt||hasRepo)&&h('div',{className:'pt-mod-pop-actions'},
          hasPrompt&&h(Uy,{variant:'secondary',size:'sm',type:'button','data-testid':`agy-mod-copy-prompt-${mod.id}`,onClick:()=>{void copyInstallPrompt(mod);}},
            icon(isCopied?'check':'content_copy',13,{'aria-hidden':true}),
            h('span',null,isCopied?text('已复制提示词','Prompt copied'):text('复制 Agent 安装提示词','Copy Agent install prompt'))),
          hasRepo&&h(Uy,{variant:'ghost',size:'sm',asChild:true},
            h('a',{href:mod.repoUrl,target:'_blank',rel:'noopener noreferrer','data-testid':`agy-mod-open-${mod.id}`,className:'pt-mod-link'},
              icon('open_in_new',13,{'aria-hidden':true}),
              h('span',null,text('打开仓库','Open repo'))))),
        copyErrorId===mod.id&&h('div',{className:'pt-muted',role:'alert',style:{color:'var(--pt-error-text)'}},text('复制安装提示词失败','Failed to copy install prompt')),
        h('div',{className:'pt-mod-pop-note'},text('第三方插件，安装前请先审阅仓库源码。','Third-party plugin. Review source before installing.')));

      return h('section',{className:'pt-stack',style:{gap:12},'data-testid':'agy-companion-mods-section'},
        h('div',{className:'pt-mods-head'},
          h('div',{className:'pt-mods-head-copy'},
            h('h2',{className:'pt-section-title'},text('插件的插件','Plugins for Powertools')),
            h('div',{className:'pt-muted'},text('由社区开发的 Powertools 扩展插件','Community extensions built for Powertools'))),
          h('div',{className:'pt-mods-head-actions'},
            h(Uy,{variant:'ghost',size:'sm',asChild:true},
              h('a',{href:docsUrl,target:'_blank',rel:'noopener noreferrer','data-testid':'agy-mods-guide-link',className:'pt-mod-link'},
                h('span',null,text('开发指南','Authoring guide')))),
            h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7 rounded-full',disabled:loading,tooltip:text('刷新','Refresh'),'aria-label':text('刷新','Refresh'),'data-testid':'agy-mods-refresh',onClick:()=>{void fetchMods();}},
              icon('refresh',14,loading?{className:'animate-spin','aria-hidden':true}:{'aria-hidden':true})))),
        loadError&&h('div',{className:'pt-provider-empty',role:'alert','data-testid':'agy-mods-error',style:{color:'var(--pt-error-text)'}},loadError),
        !loadError&&loading&&mods.length===0&&h('div',{className:'pt-provider-empty','data-testid':'agy-mods-loading'},text('正在检测本地插件…','Checking local plugins…')),
        !loadError&&!loading&&mods.length===0&&h('div',{className:'pt-provider-empty','data-testid':'agy-mods-empty'},text('暂未检测到社区伴生插件。','No companion mods detected yet.')),
        mods.length>0&&h('div',{className:'pt-mods-grid','data-testid':'agy-mods-list'},
          ...mods.map(mod=>{
            const isInstalled=Boolean(mod.installed);
            const isLocal=mod.source==='local';
            const verText=mod.installedVersion?`v${mod.installedVersion}`:'';
            const statusLabel=isLocal
              ?`${text('本地扩展','Local mod')}${verText?` ${verText}`:''}`
              :(isInstalled?`${text('已安装','Installed')}${verText?` ${verText}`:''}`:text('未安装','Not installed'));
            const statusTone=isLocal?'local':(isInstalled?'installed':'available');
            const hasRepo=validGithubUrl(mod.repoUrl);
            const hasPrompt=Boolean(hasRepo&&(mod.installPrompt?.['zh-CN']||mod.installPrompt?.en));
            const isCopied=copiedId===mod.id;
            const summaryText=localizeModField(mod.summary);
            const hasAdapter=Boolean(mod.subagentAdapter&&mod.subagentAdapter.id);
            const isTrusted=hasAdapter&&trustedAdapters.includes(mod.id);
            const isOpen=openModId===mod.id;
            const kind=iconKindFor(mod);
            const actionLabel=text('安装或查看插件','Install or manage plugin');
            const actionBtn=h('button',{
              type:'button',
              className:'pt-mod-act-btn',
              'aria-label':actionLabel,
              'aria-expanded':isOpen,
              'data-pt-tip':isOpen?undefined:actionLabel,
              'data-testid':`agy-mod-action-${mod.id}`,
              onClick:e=>{
                e?.stopPropagation?.();
                if(typeof HC!=='function')setOpenModId(prev=>prev===mod.id?'':mod.id);
              }
            },isInstalled?h(ModMoreIcon):h(ModPlusIcon));
            const popBody=renderModPopover(mod,{isInstalled,isLocal,statusLabel,statusTone,hasRepo,hasPrompt,isCopied,summaryText,hasAdapter,isTrusted});
            const actionControl=typeof HC==='function'
              ?h(HC,{open:isOpen,onOpenChange:next=>setOpenModId(prev=>next?mod.id:(prev===mod.id?'':prev)),placement:'bottom-end',disableMobileSheet:true},
                  h(IC,{asChild:true},actionBtn),
                  isOpen&&h(JC,{className:'pt-mod-pop pt-popover-card',role:'dialog','aria-label':mod.name||mod.id,'data-testid':`agy-mod-popover-${mod.id}`},popBody))
              :h('span',{className:'pt-mod-act-anchor'},
                  actionBtn,
                  isOpen&&h('div',{className:'pt-mod-pop pt-popover-card',role:'dialog','aria-label':mod.name||mod.id,'data-testid':`agy-mod-popover-${mod.id}`},popBody));
            return h('div',{key:mod.id,className:'pt-mod-row','data-testid':`agy-mod-card-${mod.id}`},
              h('div',{className:'pt-mod-icon','data-kind':kind,'aria-hidden':true},h(ModGlyphIcon,{kind})),
              h('div',{className:'pt-mod-body'},
                h('div',{className:'pt-mod-title-row'},
                  h('span',{className:'pt-mod-name',translate:'no'},mod.name||mod.id),
                  (isInstalled||isLocal)&&h('span',{className:'pt-mod-inst','data-tone':statusTone,'data-testid':`agy-mod-status-${mod.id}`},
                    h('span',{className:'pt-mod-inst-dot','aria-hidden':true}),
                    h('span',null,verText||(isLocal?text('本地扩展','Local mod'):text('已安装','Installed')))),
                  isInstalled&&hasAdapter&&h('span',{className:'pt-mod-adapter-tag','data-trusted':isTrusted?'true':undefined,'data-testid':`agy-mod-adapter-badge-${mod.id}`},
                    isTrusted?text('子智能体已启用','Subagent enabled'):text('子智能体适配器','Subagent adapter'))),
                summaryText&&h('div',{className:'pt-mod-summary','data-testid':`agy-mod-summary-${mod.id}`,title:summaryText},summaryText)),
              actionControl);
          })));
    }
    function SidebarTitlePromptEditor({options}){
      const savedPrompt=options.betaSidebarTitlePrompt||'';
      const [draft,setDraft]=R.useState(savedPrompt);
      const [busy,setBusy]=R.useState('');
      const [feedback,setFeedback]=R.useState(null);
      const pending=R.useRef(false);
      R.useEffect(()=>{setDraft(savedPrompt);},[savedPrompt]);
      const prompt=draft.trim();
      const dirty=prompt!==savedPrompt;
      const conversationId=env.currentConversationId?.()||'';
      const hasModel=Boolean(options.betaAiTranslateModel||options.betaAiModel);
      const promptLabel=text('自定义标题提示词','Custom title prompt');
      const retitleError=result=>{
        if(result?.code==='no-conversation')return text('当前未打开会话','No active conversation');
        if(result?.code==='ai-unconfigured')return text('请先选择可用 AI 模型','Select an AI model first');
        if(result?.code==='empty-title')return text('会话暂无可用标题','Conversation has no title yet');
        if(result?.code==='busy')return text('该会话标题正在处理中','Title formatting is already in progress');
        return text('无法重命名会话','Could not retitle conversation');
      };
      async function submit(action){
        if(pending.current)return;
        if(action==='retitle'&&(!conversationId||!hasModel||env.currentConversationId?.()!==conversationId))return;
        pending.current=true;
        setBusy(action);
        setFeedback(null);
        let saving=dirty;
        try{
          if(saving){
            await env.saveSidebarTitlePrompt(prompt);
            saving=false;
            setDraft(prompt);
          }
          if(action==='save'){
            setFeedback({message:text('已保存标题提示词','Title prompt saved')});
            return;
          }
          const result=await env.retitleConversation(conversationId);
          setFeedback(result?.ok
            ? {message:result.unchanged?text('会话标题未更改','Conversation title unchanged'):text('已重命名会话','Conversation retitled')}
            : {error:true,message:retitleError(result)});
        }catch{
          setFeedback({error:true,message:saving?text('无法保存标题提示词','Could not save title prompt'):retitleError()});
        }finally{
          pending.current=false;
          setBusy('');
        }
      }
      return h('div',{'data-testid':'agy-beta-title-prompt-section',style:{display:'flex',flexDirection:'column',gap:8}},
        h('div',{className:'pt-bubble-title'},promptLabel),
        h('div',{className:'pt-muted'},text('留空仅翻译外语标题；填写后按规则修改新会话标题（Ctrl/Cmd+S 保存，上限 600 字）。','Leave empty to translate non-target-language titles only. When set, new titles are formatted once with your rules (Ctrl/Cmd+S to save, max 600 chars).')),
        h('textarea',{
          className:'pt-css-editor','data-testid':'agy-beta-title-prompt-input','aria-label':promptLabel,
          rows:3,maxLength:600,value:draft,disabled:Boolean(busy),style:{minHeight:76,fontFamily:'inherit'},
          placeholder:text('例如：12 字以内，保留技术术语，不加末尾标点','e.g. Concise title under 12 words, keep technical terms, no trailing punctuation'),
          onChange:e=>{setDraft(e.target.value);setFeedback(null);},
          onKeyDown:e=>{
            if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='s')return;
            e.preventDefault();
            if(dirty)void submit('save');
          }
        }),
        h('div',{className:'pt-css-actions'},
          h('span',{className:'pt-muted tabular-nums'},`${draft.length} / 600`),
          h('div',{className:'pt-css-btns'},
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:Boolean(busy)||!dirty,'data-testid':'agy-beta-title-prompt-save',onClick:()=>submit('save')},busy==='save'?text('保存中…','Saving…'):text('保存','Save')),
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:Boolean(busy)||!conversationId||!hasModel,'data-testid':'agy-beta-title-retitle-now',onClick:()=>submit('retitle')},busy==='retitle'?text('正在重命名…','Retitling…'):text('重命名当前会话','Retitle current conversation')))),
        feedback&&h('div',{className:'pt-about-sub','data-tone':feedback.error?'error':'ok',role:feedback.error?'alert':'status','data-testid':'agy-beta-title-prompt-feedback'},feedback.message));
    }
    function PromptEnhancerInstructions({savedEnhanceInstr}){
      const [enhanceInstrDraft,setEnhanceInstrDraft]=R.useState(savedEnhanceInstr);
      R.useEffect?.(()=>{setEnhanceInstrDraft(savedEnhanceInstr);},[savedEnhanceInstr]);
      return h('div',{className:'pt-enhance-field','data-testid':'agy-setting-row-betaPromptEnhanceInstructions'},
        h('div',{className:'pt-bubble-meta pt-enhance-meta'},
          h('div',{className:'pt-bubble-title'},text('自定义改写偏好（可选）','Custom rewrite instructions (optional)')),
          h('div',{className:'pt-muted'},text('例如保留英文技术术语、复杂任务按目标 / 约束 / 验证分段等，留空使用默认策略。','E.g., keep technical terms in English or structure complex tasks into goal, constraints, and verification; leave empty for default.'))),
        h('textarea',{
          className:'pt-enhance-textarea',
          rows:3,
          maxLength:1000,
          value:enhanceInstrDraft,
          placeholder:text('输入自定义改写要求（最多 1000 字）…','Enter custom rewrite preferences (up to 1000 chars)…'),
          'aria-label':text('自定义改写偏好（可选）','Custom rewrite instructions (optional)'),
          'data-testid':'agy-setting-betaPromptEnhanceInstructions',
          onChange:e=>setEnhanceInstrDraft(String(e.target.value||'').slice(0,1000))
        }),
        h('div',{className:'pt-enhance-foot'},
          h('span',{className:'pt-enhance-count','data-testid':'agy-setting-betaPromptEnhanceInstructions-count'},`${enhanceInstrDraft.length} / 1000`),
          h(Uy,{
            variant:'secondary',
            size:'sm',
            type:'button',
            disabled:enhanceInstrDraft.replace(/\r\n?/g,'\n').trim()===savedEnhanceInstr,
            'data-testid':'agy-setting-betaPromptEnhanceInstructions-save',
            onClick:()=>{void env.change({betaPromptEnhanceInstructions:enhanceInstrDraft.slice(0,1000)});}
          },text('保存偏好','Save instructions'))));
    }
    function Settings(){
      useData();
      useQuickBadgePrefs();
      const options=env.options(),[riskOpen,setRiskOpen]=R.useState(false);
      const [configBusy,setConfigBusy]=R.useState(false),[configStatus,setConfigStatus]=R.useState(null);
      const [clearCacheBusy,setClearCacheBusy]=R.useState(false),[clearCacheFeedback,setClearCacheFeedback]=R.useState(null);
      const [providerCatalog,setProviderCatalog]=R.useState(()=>({providers:env.betaProviders?.()||[],revision:0}));
      const providerLoad=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const {providers}=providerCatalog;
      const updateProviders=next=>setProviderCatalog(current=>({
        providers:typeof next==='function'?next(current.providers):next,revision:current.revision+1
      }));
      const savedEnhanceInstr=typeof options.betaPromptEnhanceInstructions==='string'?options.betaPromptEnhanceInstructions:'';
      const hotkeyUtil=enhanceHotkeyApi();
      const savedEnhanceHotkey=typeof options.betaPromptEnhanceHotkey==='string'
        ?(hotkeyUtil.normalizePromptEnhanceHotkey(options.betaPromptEnhanceHotkey)??hotkeyUtil.DEFAULT_PROMPT_ENHANCE_HOTKEY)
        :hotkeyUtil.DEFAULT_PROMPT_ENHANCE_HOTKEY;
      const [enhanceHotkeyRecording,setEnhanceHotkeyRecording]=R.useState(false);
      const [enhanceHotkeyError,setEnhanceHotkeyError]=R.useState('');
      R.useEffect?.(()=>{setEnhanceHotkeyRecording(false);setEnhanceHotkeyError('');},[options.betaPromptEnhance,savedEnhanceHotkey]);
      const [activeCat,setActiveCatState]=R.useState(readSavedUiKey('agy_powertools_settings_cat',SETTINGS_CATS,'general')),[searchQuery,setSearchQuery]=R.useState('');
      const needsProviders=options.enabled&&(activeCat==='beta'||Boolean(searchQuery.trim()));
      R.useEffect(()=>{
        if(!needsProviders)return;
        let active=true;
        providerLoad.current??=Promise.resolve().then(async()=>{
          const result=typeof env.betaProvidersList==='function'?await env.betaProvidersList():await env.listExternalWorkers?.();
          return result?.ok&&Array.isArray(result.providers)?result.providers:null;
        }).catch(()=>null);
        providerLoad.current.then(list=>{
          if(!active)return;
          if(list)setProviderCatalog(current=>current.revision===0?{...current,providers:list}:current);
          else providerLoad.current=null;
        });
        return()=>{active=false;};
      },[needsProviders]);
      const categoryIndicator=useTabIndicator(options.enabled?activeCat:'');
      const selectCat=nextCat=>{setActiveCatState(nextCat);writeSavedUiKey('agy_powertools_settings_cat',nextCat);};
      const searchRef=R.useRef?.(null);
      const settingsPane=R.useRef?.(null);
      const settingsId=R.useId?.()||'agy-settings';
      const changeSearch=query=>{
        setSearchQuery(query);
        const pane=settingsPane?.current;
        if(pane)pane.scrollTop=0;
        const outerPane=pane?.closest('.pt-content,.pt-qp-scroll');
        if(outerPane)outerPane.scrollTop=0;
      };
      const clearSearch=()=>{changeSearch('');searchRef?.current?.focus?.();};
      const activateCategory=id=>switchTabContent(settingsPane?.current,()=>{
        selectCat(id);changeSearch('');
      },tabDirection(SETTINGS_CATS,activeCat,id));
      const importInputRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const handleExport=async()=>{
        if(configBusy||typeof env.exportSettings!=='function')return;
        setConfigBusy(true);
        try{
          const res=await env.exportSettings();
          setConfigStatus({kind:'exported',strippedProxyAuth:Boolean(res?.strippedProxyAuth)});
        }catch(error){
          setConfigStatus({kind:'error',action:'export',detail:error?.message||''});
        }finally{
          setConfigBusy(false);
        }
      };
      const handleImportFile=async e=>{
        const input=e?.target||importInputRef.current;
        const file=input?.files?.[0];
        if(input&&'value'in input)try{input.value='';}catch{}
        if(!file||configBusy||typeof env.importSettings!=='function')return;
        if(typeof file.size==='number'&&file.size>128*1024){
          setConfigStatus({kind:'error',action:'import',detailCode:'too-large'});
          return;
        }
        setConfigBusy(true);
        try{
          const rawText=typeof file.text==='function'
            ?await file.text()
            :await new Promise((resolve,reject)=>{
              const reader=new FileReader();
              reader.onload=()=>resolve(String(reader.result||''));
              reader.onerror=()=>reject(reader.error||new Error('Read failed'));
              reader.readAsText(file);
            });
          const res=await env.importSettings(rawText);
          setConfigStatus({
            kind:'imported',
            appliedCount:Number(res?.appliedCount)||0,
            strippedProxyAuth:Boolean(res?.strippedProxyAuth),
            missingFont:typeof res?.missingFont==='string'?res.missingFont:''
          });
        }catch(error){
          setConfigStatus({kind:'error',action:'import',detailCode:typeof error?.code==='string'?error.code:'',detail:error?.message||''});
        }finally{
          setConfigBusy(false);
        }
      };
      const importErrorText=code=>{
        switch(code){
          case 'empty-file':return text('配置文件内容为空','Settings file is empty');
          case 'too-large':return text('配置文件过大，最大支持 128 KB','Settings file is too large (max 128 KB)');
          case 'invalid-json':return text('配置文件 JSON 格式无效','Invalid JSON in settings file');
          case 'invalid-data':return text('配置数据格式无效','Invalid settings data format');
          case 'invalid-format':return text('不支持的配置文件格式','Unsupported settings file format');
          case 'unsupported-version':return text('不支持的配置文件版本','Unsupported settings file version');
          case 'missing-settings':return text('配置文件缺少有效的设置项','Settings file is missing a valid settings object');
          case 'no-applicable-settings':return text('未找到可应用的有效设置项','No applicable settings found in file');
          default:return '';
        }
      };
      const renderConfigStatus=()=>{
        if(!configStatus)return null;
        const sep=options.language?.startsWith('zh-')?'；':'; ';
        let message='';
        if(configStatus.kind==='exported'){
          const parts=[text('已导出配置','Settings exported')];
          if(configStatus.strippedProxyAuth)parts.push(text('已移除代理账号密码','Proxy credentials were omitted'));
          message=parts.join(sep);
        }else if(configStatus.kind==='imported'){
          const parts=[`${text('已导入配置','Settings imported')} (${text('已应用','Applied')}: ${configStatus.appliedCount})`];
          if(configStatus.missingFont)parts.push(`${text('本机未安装字体已重置为默认','Unavailable font reset to default')}: ${configStatus.missingFont}`);
          if(configStatus.strippedProxyAuth)parts.push(text('已移除代理账号密码','Proxy credentials were omitted'));
          message=parts.join(sep);
        }else if(configStatus.kind==='error'){
          const prefix=configStatus.action==='export'?text('导出失败','Export failed'):text('导入失败','Import failed');
          const detail=importErrorText(configStatus.detailCode)||(options.language==='zh-TW'?toTw(configStatus.detail||''):(configStatus.detail||''));
          message=detail?`${prefix}: ${detail}`:prefix;
        }
        if(!message)return null;
        const isErr=configStatus.kind==='error';
        return h('div',{
          className:isErr?'pt-about-sub':'pt-muted',
          'data-tone':isErr?'error':undefined,
          role:isErr?'alert':'status',
          'data-testid':'agy-settings-transfer-status',
          style:{paddingTop:4}
        },message);
      };
      const qTone=env.quotaTone?.()||'ok';
      const expandStops=colors=>{
        if(globalThis.__agySidebarMonitorHelpers?.expandPaletteStops)return globalThis.__agySidebarMonitorHelpers.expandPaletteStops(colors);
        return Array.from({length:6},(_,i)=>{
          const pos=(i*(colors.length-1))/5,lo=Math.floor(pos),hi=Math.min(colors.length-1,lo+1),frac=pos-lo;
          if(lo===hi||frac<0.001)return colors[lo];
          if(frac>0.999)return colors[hi];
          const hiPct=Math.round(frac*100);
          return `color-mix(in srgb,${colors[lo]} ${100-hiPct}%,${colors[hi]} ${hiPct}%)`;
        });
      };
      const beamPaletteMeta={
        gemini:{
          swatch:'conic-gradient(from 30deg,#4285F4,#9B72CB,#EB4335,#FA8C33,#FABC05,#34A853,#4285F4)',
          stops:expandStops(['#4285F4','#9B72CB','#EB4335','#FA8C33','#FABC05','#34A853'])
        },
        aurora:{
          swatch:'conic-gradient(from 30deg,#29E09E,#26BDFA,#7561FA,#DB70FA,#29E09E)',
          stops:expandStops(['#29E09E','#26BDFA','#7561FA','#DB70FA'])
        },
        colorful:{
          swatch:'conic-gradient(from 30deg,#33D170,#2E94F2,#AD57F2,#FA57A3,#FA9E38,#33D170)',
          stops:expandStops(['#33D170','#2E94F2','#AD57F2','#FA57A3','#FA9E38'])
        },
        neon:{
          swatch:'conic-gradient(from 30deg,#00D6FA,#4766FF,#D133FA,#FA3394,#00D6FA)',
          stops:expandStops(['#00D6FA','#4766FF','#D133FA','#FA3394'])
        },
        accent:{
          swatch:'var(--primary)',
          stops:expandStops(['var(--primary,#4285F4)','color-mix(in srgb,var(--primary,#4285F4) 72%,white)','var(--primary,#4285F4)'])
        },
        quota:{
          swatch:'linear-gradient(135deg,#10B981,#F59E0B,#EF4444)',
          stops:qTone==='critical'
            ?['#DC2626','#EF4444','#F87171','#F87171','#EF4444','#DC2626']
            :qTone==='warning'
              ?['#D97706','#F59E0B','#FBBF24','#FBBF24','#F59E0B','#D97706']
              :['#0D9488','#10B981','#34D399','#34D399','#10B981','#0D9488']
        }
      };
      const renderBeamStage=(paletteKey,kind,sampleText,badgeText,testId,styleKey='sweep',speedScale=1)=>{
        const entry=beamPaletteMeta[paletteKey]||beamPaletteMeta.gemini;
        const clampedSpeed=Math.max(0.25,Math.min(2,Number(speedScale)||1));
        const styleVars={...Object.fromEntries(entry.stops.map((c,idx)=>[`--pt-bs-${idx}`,c])),'--agy-sb-beam-speed':String(clampedSpeed)};
        const resolvedStyle=['sweep','pulse-inner','pulse-outside'].includes(styleKey)?styleKey:'sweep';
        return h('div',{className:'pt-beam-stage','data-style':resolvedStyle},
          h('div',{className:'pt-beam-sample','data-kind':kind,'data-palette':paletteKey,'data-style':resolvedStyle,'data-testid':testId,style:styleVars},
            h('span',{className:'pt-beam-sample-layer','aria-hidden':true},
              h('span',{className:'pt-beam-sample-glow'},h('span',{className:'pt-beam-sample-fade'},h('span',{className:'pt-beam-sample-slide'},h('span',{className:'pt-beam-sample-plume'},h('span',{className:'pt-beam-p1'}),h('span',{className:'pt-beam-p2'}),h('span',{className:'pt-beam-p3'}))))),
              h('span',{className:'pt-beam-sample-border'},h('span',{className:'pt-beam-sample-fade'},h('span',{className:'pt-beam-sample-slide'},h('span',{className:'pt-beam-sample-edge'},h('span',{className:'pt-beam-p1'}),h('span',{className:'pt-beam-p2'}),h('span',{className:'pt-beam-p3'})))))),
            h('span',{className:'pt-beam-sample-label'},sampleText),
            h('span',{className:'pt-beam-sample-tag'},badgeText)));
      };
      const withBetaBadge=titleText=>h('span',{className:'pt-title-with-beta'},titleText,h('span',{className:'pt-inline-beta','data-testid':'agy-inline-beta-tag'},'(Beta)'));
      const toggle=(key,label,description,labelNode)=>{
        const lbl=t(label);
        return h(UP,{key,label:labelNode||lbl,description,descriptionId:description?`agy-setting-description-${key}`:undefined,'data-testid':`agy-setting-row-${key}`,rightElement:h(XP,{checked:options[key],onCheckedChange:value=>{void env.change({[key]:value});},'aria-label':lbl,'aria-describedby':description?`agy-setting-description-${key}`:undefined,'data-testid':`agy-setting-${key}`})});
      };
      const subToggle=(key,label,description,divided=false)=>{
        const lbl=t(label),descId=description?`agy-setting-description-${key}`:undefined;
        return h('div',{key,className:divided?'pt-bubble-head pt-beam-subrow pt-sub-toggle-row':'pt-bubble-head pt-sub-toggle-row','data-testid':`agy-setting-row-${key}`},
          h('div',{className:'pt-bubble-meta'},
            h('div',{className:'pt-bubble-title'},lbl),
            description&&h('div',{className:'pt-muted',id:descId},description)),
          h(XP,{checked:Boolean(options[key]),onCheckedChange:value=>{void env.change({[key]:value});},'aria-label':lbl,'aria-describedby':descId,'data-testid':`agy-setting-${key}`}));
      };
      const subDrawer=(key,testId,label,description,rightEl)=>h('div',{key,className:'pt-bubble-panel','data-testid':testId},
        h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
          h('div',{className:'pt-bubble-meta'},
            h('div',{className:'pt-bubble-title'},label),
            description&&h('div',{className:'pt-muted'},description)),
          rightEl));
      const codexQuotaLabel=text('显示本机 Codex 额度','Show local Codex quota');
      const codexQuotaDescription=text('在概览中显示本机 Codex 的 5 小时与周剩余额度。','Show remaining 5-hour and weekly quota for local Codex in Overview.');
      const enabledRow=toggle('enabled',text('启用 Powertools','Enable Powertools'),text('关闭后暂停所有增强，保留当前设置。','Turn this off to pause all enhancements without losing your settings.'));
      if(!options.enabled){
        return h('div',{className:'pt-stack'},
          env.settingsError()&&h('div',{role:'alert'},env.settingsError()),
          h(TP,null,enabledRow),
          h(About),
          h(MultiAccountRiskModal,{open:riskOpen,onConfirm:()=>{setRiskOpen(false);void env.change({multiAccount:true});},onCancel:()=>setRiskOpen(false)}));
      }
      const isMac=env.platform?env.platform==='darwin':(typeof navigator==='object'&&/Mac/i.test(navigator.platform||navigator.userAgent||''));
      const renderUserBubblePanel=()=>{
        const presets=[
          ['slate','#52647A',text('石墨青灰','Slate')],
          ['ocean','#2F6FB8',text('静谧海蓝','Ocean')],
          ['sage','#3D7A64',text('松雾青绿','Sage')],
          ['sand','#9A6B3C',text('暖砂米棕','Sand')],
          ['plum','#6F5A8E',text('暮色灰紫','Plum')]
        ];
        const curPreset=options.userBubblePreset||'accent';
        const curColor=/^#[0-9a-fA-F]{6}$/.test(options.userBubbleColor||'')?options.userBubbleColor:'#2F75C3';
        const curStrength=Number.isInteger(options.userBubbleStrength)&&options.userBubbleStrength>=10&&options.userBubbleStrength<=100?options.userBubbleStrength:20;
        const activeTint=curPreset==='accent'?'var(--primary)':curPreset==='custom'?curColor:(presets.find(([k])=>k===curPreset)?.[1]||'var(--primary)');
        const previewFg=(()=>{
          if(curStrength<60)return undefined;
          if(activeTint==='var(--primary)')return 'var(--primary-foreground,#ffffff)';
          const m=/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(activeTint);
          if(!m)return undefined;
          const lum=0.299*parseInt(m[1],16)+0.587*parseInt(m[2],16)+0.114*parseInt(m[3],16);
          return lum<150?'#ffffff':'#111827';
        })();
        const rangePct=Math.round((curStrength-10)/90*100);
        const checkSvg=()=>h('svg',{viewBox:'0 0 12 12',fill:'none','aria-hidden':true},h('path',{d:'M2.5 6.2 5 8.7 9.5 3.6',stroke:'#fff',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'}));
        return h('div',{key:'userBubbleColor',className:'pt-bubble-panel','data-testid':'agy-setting-row-userBubbleColor'},
          h('div',{className:'pt-bubble-head'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('气泡颜色','Bubble color')),
              h('div',{className:'pt-muted'},text('选择聊天中用户消息气泡的配色方案。','Choose the color style for your message bubbles in chat.'))),
            h('div',{className:'pt-bubble-controls',role:'group','aria-label':text('气泡颜色','Bubble color')},
              h('button',{
                type:'button',className:'pt-bubble-pill',
                'aria-pressed':curPreset==='accent',
                'data-testid':'agy-bubble-preset-accent',
                'data-pt-tip':text('跟随客户端强调色','Follow client accent color'),
                onClick:()=>{void env.change({userBubblePreset:'accent'});}
              },h('span',{className:'pt-bubble-dot',style:{'--pt-dot':'var(--primary)'}}),h('span',null,text('强调色','Accent'))),
              h('span',{className:'pt-bubble-divider','aria-hidden':true}),
              h('div',{className:'pt-bubble-swatches'},
                ...presets.map(([key,swatch,label])=>h('button',{
                  key,type:'button',className:'pt-bubble-swatch',
                  'data-pt-tip':label,'aria-label':label,'aria-pressed':curPreset===key,
                  'data-testid':`agy-bubble-preset-${key}`,
                  style:{'--pt-swatch':swatch},
                  onClick:()=>{void env.change({userBubblePreset:key});}
                },checkSvg()))),
              h('span',{className:'pt-bubble-divider','aria-hidden':true}),
              h('label',{
                className:'pt-bubble-pill',
                'aria-pressed':curPreset==='custom',
                'data-testid':'agy-bubble-preset-custom',
                'data-pt-tip':text('自定义颜色','Custom color')
              },
                h('span',{className:'pt-bubble-dot',style:{'--pt-dot':curPreset==='custom'?curColor:'conic-gradient(from 180deg,#52647A,#2F6FB8,#3D7A64,#9A6B3C,#6F5A8E,#52647A)'}}),
                h('span',null,text('自定义','Custom')),
                h('input',{
                  type:'color',value:curColor,'aria-label':text('自定义颜色','Custom color'),
                  'data-testid':'agy-bubble-color-input',
                  onChange:e=>{const next=String(e.target.value||'').trim().toUpperCase();if(/^#[0-9A-F]{6}$/.test(next))void env.change({userBubblePreset:'custom',userBubbleColor:next});}
                })))),
          h('div',{className:'pt-bubble-strength-row','data-testid':'agy-setting-row-userBubbleStrength'},
            h('span',{className:'pt-bubble-strength-label'},text('混合强度','Blend strength')),
            h('input',{
              type:'range',min:10,max:100,step:5,value:curStrength,
              className:'pt-bubble-range',
              'aria-label':text('混合强度','Blend strength'),
              'data-testid':'agy-bubble-strength-slider',
              style:{background:`linear-gradient(to right,var(--primary) ${rangePct}%,var(--secondary) ${rangePct}%)`},
              onChange:e=>{const next=Number(e.target.value);if(Number.isInteger(next)&&next>=10&&next<=100)void env.change({userBubbleStrength:next});}
            }),
            h('span',{className:'pt-bubble-strength-val','data-testid':'agy-bubble-strength-value'},curStrength===100?text('100% 实色','100% Solid'):`${curStrength}%`)),
          h('div',{className:'pt-bubble-stage'},
            h('span',{className:'pt-bubble-preview','data-testid':'agy-bubble-preview',style:{'--pt-preview-tint':activeTint,'--pt-preview-bg':`${curStrength}%`,'--pt-preview-border':`${Math.min(100,curStrength+16)}%`,...(previewFg?{'--pt-preview-fg':previewFg}:{})}},text('帮我检查一下这段实现有没有边界问题','Check if this implementation has any edge cases'))));
      };
      const fmtBeamSpeed=v=>`${(v/100).toFixed(2).replace(/0$/,'')}x`;
      const renderComposerBeamPanel=()=>{
        const beamPalettes=[
          ['gemini',text('Gemini','Gemini'),beamPaletteMeta.gemini.swatch],
          ['aurora',text('极光','Aurora'),beamPaletteMeta.aurora.swatch],
          ['colorful',text('炫彩','Colorful'),beamPaletteMeta.colorful.swatch],
          ['neon',text('霓虹','Neon'),beamPaletteMeta.neon.swatch],
          ['accent',text('主题色','Accent'),beamPaletteMeta.accent.swatch],
          ['quota',text('额度色','Quota'),beamPaletteMeta.quota.swatch]
        ];
        const curBeam=beamPaletteMeta[options.composerWorkingBeamPalette]?options.composerWorkingBeamPalette:'gemini';
        const curSpeed=Number.isInteger(options.composerWorkingBeamSpeed)&&options.composerWorkingBeamSpeed>=25&&options.composerWorkingBeamSpeed<=200?options.composerWorkingBeamSpeed:100;
        const speedPct=Math.round((curSpeed-25)/175*100);
        const curThickness=Number.isInteger(options.composerWorkingBeamThickness)&&options.composerWorkingBeamThickness>=25&&options.composerWorkingBeamThickness<=200?options.composerWorkingBeamThickness:100;
        const thicknessPct=Math.round((curThickness-25)/175*100);
        const previewing=Boolean(env.beamPreview?.());
        return h('div',{key:'composerWorkingBeamPalette',className:'pt-bubble-panel','data-testid':'agy-setting-row-composerWorkingBeamPalette'},
          h('div',{className:'pt-bubble-head'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('流光配色','Beam palette')),
              h('div',{className:'pt-muted'},text('选择 Agent 工作时输入框流光光环的色板。','Choose the color palette for the working composer border beam.'))),
            h('div',{className:'pt-bubble-controls',role:'group','aria-label':text('流光配色','Beam palette')},
              ...beamPalettes.map(([key,label,bg])=>h('button',{
                key,type:'button',className:'pt-bubble-pill',
                'aria-pressed':curBeam===key,
                'data-testid':`agy-beam-palette-${key}`,
                onClick:()=>{void env.change({composerWorkingBeamPalette:key});}
              },h('span',{className:'pt-beam-dot',style:{background:bg},'aria-hidden':true}),label)))),
          h('div',{className:'pt-bubble-strength-row pt-beam-subrow','data-testid':'agy-setting-row-composerWorkingBeamSpeed'},
            h('span',{className:'pt-bubble-strength-label','data-pt-tip':text('调节工作时输入框流光的旋转速度。','Adjust the rotation speed of the working composer border beam.')},text('流光速度','Beam speed')),
            h('input',{
              type:'range',min:25,max:200,step:5,value:curSpeed,
              className:'pt-bubble-range',
              'aria-label':text('调节工作时输入框流光的旋转速度。','Adjust the rotation speed of the working composer border beam.'),
              'data-testid':'agy-beam-speed-slider',
              style:{background:`linear-gradient(to right,var(--primary) ${speedPct}%,var(--secondary) ${speedPct}%)`},
              onChange:e=>{const next=Number(e.target.value);if(Number.isInteger(next)&&next>=25&&next<=200)void env.change({composerWorkingBeamSpeed:next});}
            }),
            h('span',{className:'pt-bubble-strength-val','data-testid':'agy-beam-speed-value'},fmtBeamSpeed(curSpeed))),
          h('div',{className:'pt-bubble-strength-row pt-beam-subrow','data-testid':'agy-setting-row-composerWorkingBeamThickness'},
            h('span',{className:'pt-bubble-strength-label','data-pt-tip':text('调节工作时输入框流光的边框与光晕粗细。','Adjust the stroke and glow thickness of the working composer border beam.')},text('流光粗细','Beam thickness')),
            h('input',{
              type:'range',min:25,max:200,step:5,value:curThickness,
              className:'pt-bubble-range',
              'aria-label':text('调节工作时输入框流光的边框与光晕粗细。','Adjust the stroke and glow thickness of the working composer border beam.'),
              'data-testid':'agy-beam-thickness-slider',
              style:{background:`linear-gradient(to right,var(--primary) ${thicknessPct}%,var(--secondary) ${thicknessPct}%)`},
              onChange:e=>{const next=Number(e.target.value);if(Number.isInteger(next)&&next>=25&&next<=200)void env.change({composerWorkingBeamThickness:next});}
            }),
            h('span',{className:'pt-bubble-strength-val','data-testid':'agy-beam-thickness-value'},`${curThickness}%`)),
          h('div',{className:'pt-beam-preview-row','data-testid':'agy-setting-row-composerWorkingBeamPreview'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('试用预览','Live preview')),
              h('div',{className:'pt-muted'},previewing
                ?text('预览中：当前所有对话输入框均强制旋转流光，切回对话即可查看，看完点击「停止预览」恢复。','Preview active: every chat composer is showing the beam. Switch to any chat to view, then click Stop preview.')
                :text('开启后无论是否正在工作，所有对话输入框都会强制显示流光，方便直接切回对话看效果与挑色板。','Force-show the beam on every chat composer while idle so you can preview palettes immediately.'))),
            h(Uy,{
              variant:previewing?'primary':'secondary',
              size:'sm',
              type:'button',
              className:'pt-about-btn',
              'aria-pressed':previewing,
              'data-testid':'agy-beam-preview-toggle',
              onClick:()=>{env.setBeamPreview?.(!previewing);}
            },previewing?h('svg',{width:12,height:12,viewBox:'0 0 12 12',fill:'currentColor','aria-hidden':true},h('rect',{x:2,y:2,width:8,height:8,rx:1.5})):icon('play_arrow',14,{'aria-hidden':true}),h('span',null,previewing?text('停止预览','Stop preview'):text('试用预览','Start preview')))));
      };
      const renderSidebarBeamPanel=()=>{
        const syncedKey=beamPaletteMeta[options.composerWorkingBeamPalette]?options.composerWorkingBeamPalette:'gemini';
        const sbStyles=[
          ['sweep',text('底部扫光','Bottom sweep')],
          ['pulse-inner',text('内发光脉冲','Inner pulse')],
          ['pulse-outside',text('外光晕脉冲','Outer pulse')]
        ];
        const curSbStyle=['sweep','pulse-inner','pulse-outside'].includes(options.sidebarRunningBeamStyle)?options.sidebarRunningBeamStyle:'sweep';
        const sbPalettes=[
          ['sync',text('跟随输入框','Follow composer'),beamPaletteMeta[syncedKey].swatch],
          ['gemini',text('Gemini','Gemini'),beamPaletteMeta.gemini.swatch],
          ['aurora',text('极光','Aurora'),beamPaletteMeta.aurora.swatch],
          ['colorful',text('炫彩','Colorful'),beamPaletteMeta.colorful.swatch],
          ['neon',text('霓虹','Neon'),beamPaletteMeta.neon.swatch],
          ['accent',text('主题色','Accent'),beamPaletteMeta.accent.swatch]
        ];
        const curSbBeam=options.sidebarRunningBeamPalette||'sync';
        const effectiveSbPalette=curSbBeam==='sync'?syncedKey:(beamPaletteMeta[curSbBeam]?curSbBeam:'gemini');
        const curSbSpeed=Number.isInteger(options.sidebarRunningBeamSpeed)&&options.sidebarRunningBeamSpeed>=25&&options.sidebarRunningBeamSpeed<=200?options.sidebarRunningBeamSpeed:100;
        const sbSpeedPct=Math.round((curSbSpeed-25)/175*100);
        const sbPreviewing=Boolean(env.sidebarBeamPreview?.());
        return h('div',{key:'sidebarRunningBeamPalette',className:'pt-bubble-panel','data-testid':'agy-setting-row-sidebarRunningBeamPalette'},
          h('div',{className:'pt-bubble-head pt-sub-toggle-row','data-testid':'agy-setting-row-sidebarRunningBeamStyle'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('流光样式','Beam style')),
              h('div',{className:'pt-muted'},text('选择底部扫光、内发光脉冲或外光晕脉冲动效。','Choose from bottom sweep, inner pulse, or outer pulse glow.'))),
            h(Select,{
              value:curSbStyle,
              onChange:sidebarRunningBeamStyle=>{void env.change({sidebarRunningBeamStyle});},
              label:text('流光样式','Beam style'),
              testId:'agy-sb-style-select',
              items:sbStyles
            })),
          h('div',{className:'pt-bubble-head pt-beam-subrow'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('侧栏流光配色','Sidebar beam palette')),
              h('div',{className:'pt-muted'},text('默认跟随输入框流光配色，也可独立选择色板；等待确认时自动切换为琥珀色提示。','Follows the composer beam palette by default, or pick a standalone palette; switches to amber automatically when waiting for confirmation.'))),
            h('div',{className:'pt-bubble-controls',role:'group','aria-label':text('侧栏流光配色','Sidebar beam palette')},
              ...sbPalettes.map(([key,label,bg])=>h('button',{
                key,type:'button',className:'pt-bubble-pill',
                'aria-pressed':curSbBeam===key,
                'data-testid':`agy-sidebar-beam-palette-${key}`,
                onClick:()=>{void env.change({sidebarRunningBeamPalette:key});}
              },h('span',{className:'pt-beam-dot',style:{background:bg},'aria-hidden':true}),label)))),
          h('div',{className:'pt-bubble-strength-row pt-beam-subrow','data-testid':'agy-setting-row-sidebarRunningBeamSpeed'},
            h('span',{className:'pt-bubble-strength-label','data-pt-tip':text('调节侧栏运行中会话流光的流动与呼吸速度。','Adjust the sweep and pulse speed of the sidebar running border beam.')},text('侧栏流光速度','Sidebar beam speed')),
            h('input',{
              type:'range',min:25,max:200,step:5,value:curSbSpeed,
              className:'pt-bubble-range',
              'aria-label':text('调节侧栏运行中会话流光的流动与呼吸速度。','Adjust the sweep and pulse speed of the sidebar running border beam.'),
              'data-testid':'agy-sidebar-beam-speed-slider',
              style:{background:`linear-gradient(to right,var(--primary) ${sbSpeedPct}%,var(--secondary) ${sbSpeedPct}%)`},
              onChange:e=>{const next=Number(e.target.value);if(Number.isInteger(next)&&next>=25&&next<=200)void env.change({sidebarRunningBeamSpeed:next});}
            }),
            h('span',{className:'pt-bubble-strength-val','data-testid':'agy-sidebar-beam-speed-value'},fmtBeamSpeed(curSbSpeed))),
          renderBeamStage(effectiveSbPalette,'sidebar',text('预览：进行中的会话','Preview: Active conversation'),text('进行中','Running'),'agy-sidebar-beam-stage',curSbStyle,curSbSpeed/100),
          h('div',{className:'pt-beam-preview-row','data-testid':'agy-setting-row-sidebarRunningBeamPreview'},
            h('div',{className:'pt-bubble-meta'},
              h('div',{className:'pt-bubble-title'},text('试用预览','Live preview')),
              h('div',{className:'pt-muted'},sbPreviewing
                ?text('预览中：左侧边栏已展示流光边框与「进行中」示例项，看完点击「停止预览」恢复。','Preview active: showing the border beam and sample Running group item in the sidebar. Click Stop preview to restore.')
                :text('空闲时也可临时在侧栏预览流光边框与监控分组效果，方便挑色板。','Temporarily preview the sidebar border beam and Running monitor group while idle to compare palettes.'))),
            h(Uy,{
              variant:sbPreviewing?'primary':'secondary',
              size:'sm',
              type:'button',
              className:'pt-about-btn',
              'aria-pressed':sbPreviewing,
              'data-testid':'agy-sidebar-beam-preview-toggle',
              onClick:()=>{env.setSidebarBeamPreview?.(!sbPreviewing);}
            },sbPreviewing?h('svg',{width:12,height:12,viewBox:'0 0 12 12',fill:'currentColor','aria-hidden':true},h('rect',{x:2,y:2,width:8,height:8,rx:1.5})):icon('play_arrow',14,{'aria-hidden':true}),h('span',null,sbPreviewing?text('停止预览','Stop preview'):text('试用预览','Start preview')))),
          subToggle('sidebarHideNativeSpinner',text('隐藏原生四圆点旋转动画','Hide native four-dot spinner'),text('隐藏运行中会话右侧的原生四圆点旋转动画，保留悬停操作按钮。','Hide the native four-dot spinner on running sidebar rows while keeping hover actions.'),true));
      };
      const settingsCategories=[
        ['general',text('常规与外观','General')],
        ['beams',text('动效与侧栏','Motion & Sidebar')],
        ['features',text('统计与增强','Stats & Chat')],
        ['accounts',text('账号与网络','Accounts & Proxy')],
        ['system',text('系统与维护','System')],
        ['beta',text('高级功能','Advanced')]
      ];
      const sections=[
        {
          id:'general-main',
          category:'general',
          title:text('常规与外观','General'),
          bareInTab:true,
          items:[
            {
              id:'enabled',
              search:[text('启用 Powertools','Enable Powertools'),text('关闭后暂停所有增强，保留当前设置。','Turn this off to pause all enhancements without losing your settings.'),'Enable Powertools','powertools','enable','disable','启用','开关'],
              render:()=>[enabledRow]
            },
            {
              id:'language',
              search:[t('语言'),text('切换插件面板与客户端常用原生菜单的显示语言。','Switch display language for Powertools and common native UI menus.'),'Language','language','locale','i18n','语言','中文','英文'],
              render:()=>[h(UP,{key:'language',label:t('语言'),description:text('切换插件面板与客户端常用原生菜单的显示语言。','Switch display language for Powertools and common native UI menus.'),'data-testid':'agy-setting-row-language',rightElement:h(Select,{value:options.language,onChange:language=>{void env.change({language});},label:'语言',testId:'agy-language-select',items:Object.entries(globalThis.__agyLanguages || {'zh-CN':'简体中文','zh-TW':'繁體中文',en:'English'})})})]
            },
            {
              id:'localizeHostUi',
              search:[text('翻译 Antigravity 原生界面','Localize Antigravity native UI'),text('默认开启。关闭后保持 Antigravity 原生界面为英文，仅将所选语言应用于 Powertools 自身界面。','On by default. Turn this off to keep Antigravity in English and use the selected language only in Powertools.'),'Localize Antigravity native UI','localizeHostUi','host','native','language','i18n','english','翻译','翻譯','汉化','漢化','原生界面','原生介面','英文','界面语言'],
              render:()=>[toggle('localizeHostUi',text('翻译 Antigravity 原生界面','Localize Antigravity native UI'),text('默认开启。关闭后保持 Antigravity 原生界面为英文，仅将所选语言应用于 Powertools 自身界面。','On by default. Turn this off to keep Antigravity in English and use the selected language only in Powertools.'))]
            },
            {
              id:'customFont',
              search:[text('本地字体','Local font'),text('替换界面、代码块与代码预览字体及字重。','Set the font family and weight for UI, code blocks, and previews.'),'Local font','font','weight','typeface','自定义字体','字体','字重'],
              render:()=>[h(CustomFontSetting,{key:'customFont'})]
            },
            {
              id:'compact',
              search:[t('紧凑排版'),text('收紧聊天行高、段落留白与工具行高，字号跟随客户端设置。','Tighten chat line height and block spacing while following client font size.'),'Compact layout','compact','spacing','紧凑','排版','行高'],
              render:()=>[toggle('compact','紧凑排版',text('收紧聊天行高、段落留白与工具行高，字号跟随客户端设置。','Tighten chat line height and block spacing while following client font size.'))]
            },
            {
              id:'userBubbleTint',
              search:[text('用户消息气泡着色','Tint user message bubbles'),text('默认关闭。开启后为用户发出的消息气泡添加低饱和底色与细边框，便于在长对话中快速区分提问与回复。','Disabled by default. Adds a subtle low-saturation tint and hairline border to user message bubbles.'),text('气泡颜色','Bubble color'),text('混合强度','Blend strength'),'Tint user message bubbles','bubble','color','tint','气泡','着色','颜色'],
              render:()=>[
                toggle('userBubbleTint',text('用户消息气泡着色','Tint user message bubbles'),text('默认关闭。开启后为用户发出的消息气泡添加低饱和底色与细边框，便于在长对话中快速区分提问与回复。','Disabled by default. Adds a subtle low-saturation tint and hairline border to user message bubbles.')),
                options.userBubbleTint&&renderUserBubblePanel()
              ]
            },
            {
              id:'customCss',
              search:[text('自定义样式 (CSS)','Custom CSS'),text('通过本地 custom.css 自定义界面，更新不覆盖、自动热生效。','Customize UI via local custom.css; preserved on updates and hot-reloaded.'),text('主题','Theme'),text('默认','Default'),text('暖纸书卷','Warm paper'),text('莫兰迪矿物','Morandi mineral'),text('像素三玩偶','Pixel Mascots'),text('复制 Agent 提示词','Copy Agent prompt'),text('还原预设','Reset preset'),'Custom CSS','custom.css','css','style','theme','preset','warm paper','morandi','pixel mascots','pixel-mascots','agent','自定义','样式','主题','预设','暖纸','莫兰迪','像素','玩偶','外观'],
              render:()=>[h(CustomCssSetting,{key:'customCss'})]
            },
            {
              id:'titlebarQuickPanel',
              search:[text('标题栏快捷概览','Titlebar quick overview'),text('在右上角标题栏显示 Powertools 快捷入口，无需离开当前会话即可查看与管理。','Show a Powertools quick-overview button in the top-right titlebar without leaving your chat.'),text('快捷入口状态圆点提醒','Titlebar status dot alerts'),text('恢复提醒','Restore alerts'),'Titlebar quick overview','titlebar','quick','popover','alert','标题栏','快捷概览','浮窗','提醒'],
              render:()=>[
                toggle('titlebarQuickPanel',text('标题栏快捷概览','Titlebar quick overview'),text('在右上角标题栏显示 Powertools 快捷入口，无需离开当前会话即可查看与管理。','Show a Powertools quick-overview button in the top-right titlebar without leaving your chat.')),
                options.titlebarQuickPanel&&quickBadgeMuted&&subDrawer('quickBadgeMuted','agy-setting-row-quickBadgeMuted',text('快捷入口状态圆点提醒','Titlebar status dot alerts'),text('已设为不再提醒，低额度或代理待重启时不再显示圆点与浮卡提示。','Muted. Status dot and first-time alert callout are hidden for low quota or pending proxy.'),h(Uy,{variant:'secondary',size:'sm',type:'button','data-testid':'agy-quick-badge-unmute',onClick:()=>{setQuickBadgeMuted(false);setQuickBadgeAck('');}},text('恢复提醒','Restore alerts')))
              ]
            }
          ]
        },
        {
          id:'beams-effects',
          category:'beams',
          title:text('流光与动效','Beams & halos'),
          resetKeys:['animationFps','composerWorkingBeam','composerWorkingBeamPalette','composerWorkingBeamSpeed','composerWorkingBeamThickness','composerQuotaHalo','composerQuotaHaloWindow','composerQuotaHaloTone','sidebarRunningBeam','sidebarRunningBeamPalette','sidebarRunningBeamStyle','sidebarRunningBeamSpeed','sidebarHideNativeSpinner'],
          items:[
            ...(env.motion ? [{
              id:'animationFps',
              search:[text('动画帧率','Animation frame rate'),'FPS','帧率','刷新率'],
              render:()=>[h(UP,{
                key:'animationFps',
                label:text('动画帧率','Animation frame rate'),
                description:text('状态动画和 3D 小球','Status animations and 3D orb'),
                'data-testid':'agy-setting-row-animationFps',
                rightElement:h(Select,{
                  value:options.animationFps ?? defaults.animationFps,
                  onChange:animationFps=>{void env.change({animationFps});},
                  label:text('动画帧率','Animation frame rate'),
                  testId:'agy-setting-animationFps',
                  items:env.motion.fpsOptions.map(fps=>[fps,fps ? `${fps} FPS` : text('跟随屏幕','Match display')])
                })
              })]
            }]:[]),
            {
              id:'composerWorkingBeam',
              search:[text('工作时输入框流光','Working composer border beam'),text('Agent 工作时沿输入框边框旋转流光，空闲自动淡出，与额度光环无缝切换。','A beam moves around the composer while the agent works. It fades out when idle and transitions smoothly to the quota halo.'),text('流光配色','Beam palette'),text('流光速度','Beam speed'),text('调节工作时输入框流光的旋转速度。','Adjust the rotation speed of the working composer border beam.'),text('流光粗细','Beam thickness'),text('调节工作时输入框流光的边框与光晕粗细。','Adjust the stroke and glow thickness of the working composer border beam.'),'Working composer border beam','beam','composer','glow','palette','speed','thickness','width','流光','输入框','配色','速度','调速','粗细','宽度','动效'],
              render:()=>[
                toggle('composerWorkingBeam',text('工作时输入框流光','Working composer border beam'),text('Agent 工作时沿输入框边框旋转流光，空闲自动淡出，与额度光环无缝切换。','A beam moves around the composer while the agent works. It fades out when idle and transitions smoothly to the quota halo.')),
                options.composerWorkingBeam&&renderComposerBeamPanel()
              ]
            },
            {
              id:'composerQuotaHalo',
              search:[text('输入框额度光环','Composer quota halo'),text('沿输入框外框显示当前模型剩余额度光环（>=50% 青绿、20%-49% 琥珀、<20% 红色）。','Show a perimeter quota halo around the composer (emerald >=50%, amber 20-49%, red <20%).'),text('光环额度周期','Quota halo window'),text('光环配色','Halo tone'),text('语义彩色','Semantic'),text('静谧单色','Monochrome'),'Composer quota halo','halo','quota','ring','monochrome','muted','gray','光环','额度','输入框','周期','配色','单色','静谧','灰色'],
              render:()=>{
                const curHaloTone=options.composerQuotaHaloTone==='monochrome'?'monochrome':'semantic';
                return [
                  toggle('composerQuotaHalo',text('输入框额度光环','Composer quota halo'),text('沿输入框外框显示当前模型剩余额度光环（>=50% 青绿、20%-49% 琥珀、<20% 红色）。','Show a perimeter quota halo around the composer (emerald >=50%, amber 20-49%, red <20%).')),
                  options.composerQuotaHalo&&h('div',{key:'composerQuotaHaloWindow',className:'pt-bubble-panel','data-testid':'agy-setting-row-composerQuotaHaloWindow'},
                    h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                      h('div',{className:'pt-bubble-meta'},
                        h('div',{className:'pt-bubble-title'},text('光环额度周期','Quota halo window')),
                        h('div',{className:'pt-muted'},text('选择输入框光环追踪的额度周期；自动模式取 5 小时与周限额中较低一项。','Choose which quota window the composer halo tracks; Auto uses the lower of 5-hour and weekly limits.'))),
                      h(Select,{value:options.composerQuotaHaloWindow||'auto',onChange:composerQuotaHaloWindow=>{void env.change({composerQuotaHaloWindow});},label:text('光环额度周期','Quota halo window'),testId:'agy-composer-halo-window',items:[['auto',text('自动（较低项）','Auto (lower)')],['weekly',text('周限额','Weekly limit')],['5h',text('5 小时限额','5-hour limit')]]})),
                    h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-composerQuotaHaloTone'},
                      h('div',{className:'pt-bubble-meta'},
                        h('div',{className:'pt-bubble-title'},text('光环配色','Halo tone')),
                        h('div',{className:'pt-muted'},text('选择语义彩色或低干扰静谧单色额度光环。','Choose semantic colors or an understated monochrome perimeter halo.'))),
                      h(Select,{
                        value:curHaloTone,
                        onChange:composerQuotaHaloTone=>{void env.change({composerQuotaHaloTone});},
                        label:text('光环配色','Halo tone'),
                        testId:'agy-halo-tone-select',
                        items:[
                          ['semantic',text('语义彩色','Semantic')],
                          ['monochrome',text('静谧单色','Monochrome')]
                        ]
                      })))
                ];
              }
            },
            {
              id:'sidebarRunningBeam',
              search:[text('侧栏运行中会话流光','Sidebar running border beam'),text('围绕侧栏运行中会话显示渐变流光边框，空闲自动淡出零占用。','A beam moves around active conversations in the sidebar. It fades out when a conversation goes idle, then stops animating.'),text('流光样式','Beam style'),text('侧栏流光配色','Sidebar beam palette'),text('侧栏流光速度','Sidebar beam speed'),text('调节侧栏运行中会话流光的流动与呼吸速度。','Adjust the sweep and pulse speed of the sidebar running border beam.'),text('隐藏原生四圆点旋转动画','Hide native four-dot spinner'),'Sidebar running border beam','beam','pulse','sweep','glow','spinner','speed','流光','光晕','脉冲','扫光','侧栏','速度','调速','四圆点','旋转动画'],
              render:()=>[
                toggle('sidebarRunningBeam',text('侧栏运行中会话流光','Sidebar running border beam'),text('围绕侧栏运行中会话显示渐变流光边框，空闲自动淡出零占用。','A beam moves around active conversations in the sidebar. It fades out when a conversation goes idle, then stops animating.')),
                options.sidebarRunningBeam&&renderSidebarBeamPanel()
              ]
            }
          ]
        },
        {
          id:'beams-sidebar',
          category:'beams',
          title:text('侧栏与布局','Sidebar & layout'),
          resetKeys:['sidebarTitleContext','sidebarRunningGroup','sidebarRunningGroupKeepUnread','sidebarRunningGroupKeepRead','sidebarProjectLimit','sidebarHideLocalMachine','confirmArchive','taskbarBadge','keepTurnOutline','keepOverviewOpen','pinOverview','composerGitBar','composerHideVoiceButton'],
          items:[
            {
              id:'sidebarTitleContext',
              search:[text('侧栏标题显示创建日期','Show creation date in sidebar titles'),text('在侧栏会话标题前显示轻量 MM-DD 创建日期（仅在未分组且无原生项目副标题时附带项目名），保留原始标题。','Show a subtle MM-DD creation date before sidebar titles (appending the project name only when ungrouped without a native project subtitle), keeping saved titles unchanged.'),'Show creation date in sidebar titles','sidebar','title','date','project','侧栏','标题','日期','创建日期','项目'],
              render:()=>[toggle('sidebarTitleContext',text('侧栏标题显示创建日期','Show creation date in sidebar titles'),text('在侧栏会话标题前显示轻量 MM-DD 创建日期（仅在未分组且无原生项目副标题时附带项目名），保留原始标题。','Show a subtle MM-DD creation date before sidebar titles (appending the project name only when ungrouped without a native project subtitle), keeping saved titles unchanged.'))]
            },
            {
              id:'sidebarRunningGroup',
              search:[text('侧栏进行中会话监控分组','Sidebar running conversations group'),text('在侧栏顶部置顶展示运行中会话、子任务与等待确认提醒，空闲自动隐藏。','Pin active chats, subagents, and approval alerts at the top of the sidebar; hides when idle.'),text('在顶部分组保留未读会话','Keep unread chats in top group'),text('后台完成尚未查看或手动标记未读的会话会留在顶部分组，查看已读后自动移出。','Keep finished unread or manually marked-unread chats in the top group until viewed.'),'Sidebar running conversations group','sidebar','running','unread','monitor','group','侧栏','进行中','未读','监控','分组',text('在顶部分组保留已查看会话','Keep read chats in top group'),text('已查看的会话会留在监控分组，可逐条移除或一次清空。','Keep viewed chats in the monitor group until you dismiss them or clear all read chats.'),'keep read','manual dismiss','clear read','已读','已读暂留','手动移除','清空已读'],
              render:()=>[
                toggle('sidebarRunningGroup',text('侧栏进行中会话监控分组','Sidebar running conversations group'),text('在侧栏顶部置顶展示运行中会话、子任务与等待确认提醒，空闲自动隐藏。','Pin active chats, subagents, and approval alerts at the top of the sidebar; hides when idle.')),
                options.sidebarRunningGroup&&h('div',{key:'sidebarRunningGroupKeepUnread-drawer',className:'pt-bubble-panel'},subToggle('sidebarRunningGroupKeepUnread',text('在顶部分组保留未读会话','Keep unread chats in top group'),text('后台完成尚未查看或手动标记未读的会话会留在顶部分组，查看已读后自动移出。','Keep finished unread or manually marked-unread chats in the top group until viewed.')),
                  subToggle('sidebarRunningGroupKeepRead',text('在顶部分组保留已查看会话','Keep read chats in top group'),text('已查看的会话会留在监控分组，可逐条移除或一次清空。','Keep viewed chats in the monitor group until you dismiss them or clear all read chats.'),true))
              ]
            },
            {
              id:'sidebarProjectLimit',
              search:[text('项目默认显示会话数','Conversations per project'),text('控制侧栏每个项目默认展示的会话数量，超出部分收起至“查看全部”。','Number of conversations shown per project in the sidebar before collapsing into "See all".'),'Conversations per project','sidebar','project','limit','侧栏','项目','会话数'],
              render:()=>[h(UP,{key:'sidebarProjectLimit',label:text('项目默认显示会话数','Conversations per project'),description:text('控制侧栏每个项目默认展示的会话数量，超出部分收起至“查看全部”。','Number of conversations shown per project in the sidebar before collapsing into "See all".'),'data-testid':'agy-setting-row-sidebarProjectLimit',rightElement:h(Select,{value:options.sidebarProjectLimit,onChange:limit=>{void env.change({sidebarProjectLimit:Number(limit)});},label:text('项目默认显示会话数','Conversations per project'),testId:'agy-sidebar-project-limit',items:[[0,text('默认 (6)','Default (6)')],[1,text('1 条','1')],[2,text('2 条','2')],[3,text('3 条','3')],[4,text('4 条','4')],[5,text('5 条','5')],[10,text('10 条','10')],[-1,text('全部展开','Show all')]]})})]
            },
            {
              id:'sidebarHideLocalMachine',
              search:[text('隐藏侧栏本机标签','Hide sidebar "This computer" label'),text('默认关闭。隐藏左侧边栏项目标题和会话副标题中的“This computer”或“本机”后缀，释放项目名显示空间（远端设备与离线标识保留显示）。','Off by default. Hide the "This computer" suffix on local project headers and conversation subtitles in the left sidebar to reclaim project title width (remote devices and offline badges stay visible).'),'Hide sidebar "This computer" label','sidebarHideLocalMachine','this computer','local','machine','sidebar','project','header','subtitle','hide','本机','此电脑','设备','机器','侧栏','项目','标题','隐藏'],
              render:()=>[toggle('sidebarHideLocalMachine',text('隐藏侧栏本机标签','Hide sidebar "This computer" label'),text('默认关闭。隐藏左侧边栏项目标题和会话副标题中的“This computer”或“本机”后缀，释放项目名显示空间（远端设备与离线标识保留显示）。','Off by default. Hide the "This computer" suffix on local project headers and conversation subtitles in the left sidebar to reclaim project title width (remote devices and offline badges stay visible).'))]
            },
            {
              id:'confirmArchive',
              search:[text('归档前二次确认','Confirm before archiving'),text('默认关闭。归档会话或项目前弹出确认窗口（支持按钮、右键菜单与快捷键），防止侧栏悬停或菜单误触。','Off by default. Show a confirmation dialog before archiving a conversation or project from buttons, menus, or shortcuts to prevent accidental clicks.'),'Confirm before archiving','confirmArchive','archive','confirm','dialog','modal','sidebar','accidental','归档','确认','弹窗','防误触','误操作','侧栏'],
              render:()=>[toggle('confirmArchive',text('归档前二次确认','Confirm before archiving'),text('默认关闭。归档会话或项目前弹出确认窗口（支持按钮、右键菜单与快捷键），防止侧栏悬停或菜单误触。','Off by default. Show a confirmation dialog before archiving a conversation or project from buttons, menus, or shortcuts to prevent accidental clicks.'))]
            },
            {
              id:'taskbarBadge',
              search:[text('任务栏未读提醒','Taskbar unread badge'),text('后台对话完成时在窗口与任务栏标题前显示未读数字，切回查看后自动消除。','Show unread count in the window and taskbar title when background chats finish.'),'Taskbar unread badge','taskbar','badge','unread','任务栏','未读','提醒'],
              render:()=>[toggle('taskbarBadge',text('任务栏未读提醒','Taskbar unread badge'),text('后台对话完成时在窗口与任务栏标题前显示未读数字，切回查看后自动消除。','Show unread count in the window and taskbar title when background chats finish.'))]
            },
            {
              id:'keepTurnOutline',
              search:[text('始终显示会话目录','Always show conversation outline'),text('在多轮对话左侧常驻显示轮次快速跳转目录。','Keep the turn navigation rail visible in multi-turn chats.'),'Always show conversation outline','outline','toc','目录','会话目录','轮次'],
              render:()=>[toggle('keepTurnOutline',text('始终显示会话目录','Always show conversation outline'),text('在多轮对话左侧常驻显示轮次快速跳转目录。','Keep the turn navigation rail visible in multi-turn chats.'))]
            },
            {
              id:'keepOverviewOpen',
              search:[text('切换会话时保持概览','Keep Overview open when switching chats'),text('切换不同会话时保留右侧概览面板的展开状态。','Preserve the right Overview panel state across chats.'),'Keep Overview open when switching chats','overview','panel','概览','切换会话'],
              render:()=>[toggle('keepOverviewOpen',text('切换会话时保持概览','Keep Overview open when switching chats'),text('切换不同会话时保留右侧概览面板的展开状态。','Preserve the right Overview panel state across chats.'))]
            },
            {
              id:'pinOverview',
              search:[text('窄窗口固定概览面板','Pin Overview in narrow windows'),text('默认关闭。开启后在窗口缩窄时保持右侧概览侧停不自动隐藏，也可点概览右上角图钉快速切换。','Disabled by default. Keeps the right Overview panel docked when the window narrows; also toggleable via the pin icon in Overview.'),'Pin Overview in narrow windows','pin','overview','narrow','dock','固定','概览','窄窗口','图钉'],
              render:()=>[toggle('pinOverview',text('窄窗口固定概览面板','Pin Overview in narrow windows'),text('默认关闭。开启后在窗口缩窄时保持右侧概览侧停不自动隐藏，也可点概览右上角图钉快速切换。','Disabled by default. Keeps the right Overview panel docked when the window narrows; also toggleable via the pin icon in Overview.'))]
            },
            {
              id:'composerGitBar',
              search:[text('输入框工作树与分支提示','Composer worktree & branch pill'),text('默认关闭。在对话输入框上方显示轻量工作树与 Git 分支胶囊（仅原生新建对话栏未显示时出现），点击查看路径与多目录详情。','Off by default. Show a subtle worktree and Git branch pill above the composer when the native new-chat header is hidden; click for path and multi-folder details.'),'Composer worktree & branch pill','composerGitBar','worktree','branch','git','composer','工作树','分支','输入框','胶囊'],
              render:()=>[toggle('composerGitBar',text('输入框工作树与分支提示','Composer worktree & branch pill'),text('默认关闭。在对话输入框上方显示轻量工作树与 Git 分支胶囊（仅原生新建对话栏未显示时出现），点击查看路径与多目录详情。','Off by default. Show a subtle worktree and Git branch pill above the composer when the native new-chat header is hidden; click for path and multi-folder details.'))]
            },
            {
              id:'composerHideVoiceButton',
              search:[text('隐藏输入框语音模式按钮','Hide composer voice mode button'),text('默认关闭。隐藏对话输入框右下角的黑色语音模式按钮（语音通话进行中不受影响）。','Off by default. Hide the dark Voice mode pill button in the composer (active voice sessions remain visible).'),'Hide composer voice mode button','composerHideVoiceButton','voice','live','pill','composer','语音','语音模式','隐藏','输入框','按钮'],
              render:()=>[toggle('composerHideVoiceButton',text('隐藏输入框语音模式按钮','Hide composer voice mode button'),text('默认关闭。隐藏对话输入框右下角的黑色语音模式按钮（语音通话进行中不受影响）。','Off by default. Hide the dark Voice mode pill button in the composer (active voice sessions remain visible).'))]
            }
          ]
        },
        {
          id:'features-telemetry',
          category:'features',
          title:text('统计与进度','Telemetry & progress'),
          resetKeys:['includeCliUsage','includeSafetyMonitor','includeExternalAcp','includeT3Acp','includeOrcaAcp','extraAcpDirs','disabledAcpSourceIds','pricingMode','tokenUnit','currency','contextRing','speedStats','composerIndicatorTone','composerIndicatorCompact','progress','progressOrb','overviewQuota','overviewCodexQuota','composerQuota','composerQuotaWindow','subagentTelemetry','timing','toolDetails','turnMeta'],
          items:[
            {
              id:'extraUsageSources',
              search:[
                text('合并统计其他来源用量','Merge extra usage sources'),
                text('统一管理桌面端之外的本机用量来源，按需并入用量统计与请求事件。','Manage extra local usage sources outside the desktop app and merge them into Usage and Request Events.'),
                text('合并统计 Antigravity CLI 用量','Merge Antigravity CLI usage'),
                text('默认开启。桌面端与 agy CLI 默认共用同一 Google 账号配额，建议仅在两端登录不同账号时关闭。','Enabled by default. Desktop and agy CLI share the same Google account quota; turn off only if they use different accounts.'),
                text('在请求事件中显示检查模型消耗 (Beta)','Show safety-check model usage in Request Events (Beta)'),
                text('合并统计外部 Antigravity ACP 用量','Merge external Antigravity ACP usage'),
                'Merge extra usage sources','Merge Antigravity CLI usage','Safety-check model usage','Merge external Antigravity ACP usage',
                '检查模型消耗','权限审核','安全预检','language_server.log','sir_flash_lite','severe_internal_risks_agy',
                'agy','cli','agy-cli','terminal','t3','t3 code','orca','orca acp','acp','antigravity-acp','zed','opencode','auto-discovery','自动发现','usage','quota','source','来源','其他来源','合并','终端','命令行','用量','配额','额度'
              ],
              render:()=>{
                const extAcpChecked=Boolean(options.includeExternalAcp===true||options.includeT3Acp===true||options.includeOrcaAcp===true);
                const enabledCount=(options.includeCliUsage!==false?1:0)+(options.includeSafetyMonitor===true?1:0)+(extAcpChecked?1:0);
                const extAcpLabel=text('合并统计外部 Antigravity ACP 用量','Merge external Antigravity ACP usage');
                const extAcpDesc=text('默认关闭。自动发现本机 T3 Code、Orca、Zed、OpenCode 等外部 Antigravity ACP 客户端，只读读取本地登录邮箱自动计入对应账号额度。','Off by default. Powertools detects local Antigravity ACP clients such as T3 Code, Orca, Zed, and OpenCode. It uses locally stored email addresses to match usage to the right account without modifying any login data.');
                return [
                  h(UP,{
                    key:'extraUsageSources-head',
                    label:text('合并统计其他来源用量','Merge extra usage sources'),
                    description:text('统一管理桌面端之外的本机用量来源，按需并入用量统计与请求事件。','Manage extra local usage sources outside the desktop app and merge them into Usage and Request Events.'),
                    'data-testid':'agy-setting-row-extraUsageSources',
                    rightElement:h('span',{className:'pt-extra-src-badge','data-testid':'agy-extra-sources-count'},`${enabledCount} / 3`)
                  }),
                  h('div',{key:'extraUsageSources-panel',className:'pt-bubble-panel','data-testid':'agy-extra-usage-sources-panel'},
                    subToggle(
                      'includeCliUsage',
                      text('合并统计 Antigravity CLI 用量','Merge Antigravity CLI usage'),
                      text('默认开启。桌面端与 agy CLI 默认共用同一 Google 账号配额，建议仅在两端登录不同账号时关闭。','Enabled by default. Desktop and agy CLI share the same Google account quota; turn off only if they use different accounts.')
                    ),
                    subToggle(
                      'includeSafetyMonitor',
                      text('在请求事件中显示检查模型消耗 (Beta)','Show safety-check model usage in Request Events (Beta)'),
                      `${text('默认关闭。开启后读取本机 language_server.log，将 Antigravity 后台权限审核调用纳入用量和请求事件。输入 Token 按字符数 ÷ 4 估算，费用记为 0。','Off by default. Reads local language_server.log to include Antigravity background safety checks in Usage and Request Events. Input tokens are estimated as characters ÷ 4 and cost is recorded as 0.')} (sir_flash_lite / severe_internal_risks_agy)`,
                      true
                    ),
                    h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row','data-testid':'agy-setting-row-includeExternalAcp'},
                      h('div',{className:'pt-bubble-meta'},
                        h('div',{className:'pt-bubble-title'},extAcpLabel),
                        h('div',{className:'pt-muted',id:'agy-setting-description-includeExternalAcp'},extAcpDesc)),
                      h(XP,{
                        checked:extAcpChecked,
                        onCheckedChange:val=>{void env.change({includeExternalAcp:val,...(val?{}:{includeT3Acp:false,includeOrcaAcp:false})});},
                        'aria-label':extAcpLabel,
                        'aria-describedby':'agy-setting-description-includeExternalAcp',
                        'data-testid':'agy-setting-includeExternalAcp'
                      })),
                    h(ExternalAcpSourcesManager,{key:'externalAcpSourcesManager',options}))
                ];
              }
            },
            {
              id:'pricingMode',
              search:[text('费用估算口径','Cost estimation basis'),text('Google One 订阅推荐按正式标准价估算，API 首发优惠仅适用于 API / Cloud 付费账单。','Standard list rates are recommended for Google One subscriptions; API promos apply to paid API/Cloud billing only.'),'Cost estimation basis','pricing','cost','promo','standard','费用','价格','口径','标准价'],
              render:()=>[h(UP,{key:'pricingMode',label:text('费用估算口径','Cost estimation basis'),description:text('Google One 订阅推荐按正式标准价估算，API 首发优惠仅适用于 API / Cloud 付费账单。','Standard list rates are recommended for Google One subscriptions; API promos apply to paid API/Cloud billing only.'),'data-testid':'agy-setting-row-pricingMode',rightElement:h(Select,{value:options.pricingMode||'standard',onChange:pricingMode=>{void env.change({pricingMode});},label:text('费用估算口径','Cost estimation basis'),testId:'agy-pricing-mode-select',items:[['standard',text('正式标准价（推荐）','Standard list (recommended)')],['promo',text('含 API 首发优惠','Include API promos')]]})})]
            },
            {
              id:'tokenUnit',
              search:[text('Token 计数单位','Token unit'),text('切换 Token 与请求计数的缩写单位，支持国际 K / M / B 或中文万 / 亿。','Choose abbreviated units for token and request counts: international K / M / B or Chinese Wan / Yi.'),text('K / M / B（国际通用）','K / M / B (International)'),text('万 / 亿（中文计数）','Wan / Yi (Chinese)'),'Token unit','token','unit','compact','wan','yi','单位','计数','万','亿'],
              render:()=>[h(UP,{key:'tokenUnit',label:text('Token 计数单位','Token unit'),description:text('切换 Token 与请求计数的缩写单位，支持国际 K / M / B 或中文万 / 亿。','Choose abbreviated units for token and request counts: international K / M / B or Chinese Wan / Yi.'),'data-testid':'agy-setting-row-tokenUnit',rightElement:h(Select,{value:options.tokenUnit==='zh'?'zh':'compact',onChange:tokenUnit=>{void env.change({tokenUnit});},label:text('Token 计数单位','Token unit'),testId:'agy-token-unit-select',items:[['compact',text('K / M / B（国际通用）','K / M / B (International)')],['zh',text('万 / 亿（中文计数）','Wan / Yi (Chinese)')]]})})]
            },
            {
              id:'currency',
              search:[text('费用显示币种','Display currency'),text('切换概览、价格表与会话统计中参考费用的显示币种。','Choose the display currency for estimated costs across Overview, Pricing, and session stats.'),...currencyCodes.map(code=>currencyMeta[code].label),'Display currency','currency','usd','cny','rmb','hkd','twd','eur','euro','gbp','pound','jpy','yen','krw','won','thb','baht','sgd','cad','aud','brl','real','try','lira','vnd','dong','rub','ruble','币种','货币','美元','人民币','港币','港元','新台币','欧元','英镑','日元','韩元','泰铢','新加坡元','加元','澳元','雷亚尔','里拉','越南盾','卢布','费用'],
              render:()=>[
                h(UP,{key:'currency',label:text('费用显示币种','Display currency'),description:text('切换概览、价格表与会话统计中参考费用的显示币种。','Choose the display currency for estimated costs across Overview, Pricing, and session stats.'),'data-testid':'agy-setting-row-currency',rightElement:h(Select,{value:activeCurrency(),onChange:currency=>{void env.change({currency});},label:text('费用显示币种','Display currency'),testId:'agy-currency-select',preserveValueText:true,items:currencyCodes.map(code=>[code,currencyMeta[code].label])})})
              ]
            },
            {
              id:'contextRing',
              search:[t('上下文圆环'),text('在输入框模型选择器旁显示上下文占用圆环与拆解浮窗。','Show the context usage ring and breakdown popover in the composer.'),'Context ring','context','ring','token','上下文','圆环'],
              render:()=>[toggle('contextRing','上下文圆环',text('在输入框模型选择器旁显示上下文占用圆环与拆解浮窗。','Show the context usage ring and breakdown popover in the composer.'))]
            },
            {
              id:'speedStats',
              search:[text('速度与统计','Speed & statistics'),text('在输入框旁显示生成速度码表，点击查看会话统计详情。','Show the generation speed dial in the composer and click for session telemetry.'),'Speed & statistics','speed','tps','stats','telemetry','速度','码表','统计'],
              render:()=>[toggle('speedStats',text('速度与统计','Speed & statistics'),text('在输入框旁显示生成速度码表，点击查看会话统计详情。','Show the generation speed dial in the composer and click for session telemetry.'))]
            },
            ...((options.contextRing||options.speedStats||options.composerQuota)?[{
              id:'composerIndicatorTone',
              search:[text('底栏指标样式','Composer indicator style'),text('切换上下文圆环、速度码表与额度指示器的配色风格；可开启仅显示图标隐藏内联数字。','Choose semantic colors or muted gray for composer indicators; enable Icon only to hide inline numbers.'),text('语义彩色','Semantic'),text('静谧灰','Muted gray'),text('仅显示图标','Icon only'),text('隐藏输入框底栏圆环、码表与额度的内联数字，仅保留极简图标，点击弹出完整明细。','Hide inline percentages and tok/s labels on composer indicators for a minimal icon-only footer; click to inspect details.'),'Composer indicator style','Semantic','Muted gray','Icon only','codex','muted','monochrome','gray','grey','icon','compact','composer','灰色','单色','静谧','图标','底栏','指标'],
              render:()=>{
                const curTone=options.composerIndicatorTone==='muted'?'muted':'semantic';
                return [h('div',{key:'composerIndicatorTone',className:'pt-bubble-panel','data-testid':'agy-setting-row-composerIndicatorTone'},
                  h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                    h('div',{className:'pt-bubble-meta'},
                      h('div',{className:'pt-bubble-title'},text('底栏指标样式','Composer indicator style')),
                      h('div',{className:'pt-muted'},text('切换上下文圆环、速度码表与额度指示器的配色风格；可开启仅显示图标隐藏内联数字。','Choose semantic colors or muted gray for composer indicators; enable Icon only to hide inline numbers.'))),
                    h(Select,{
                      value:curTone,
                      onChange:composerIndicatorTone=>{void env.change({composerIndicatorTone});},
                      label:text('底栏指标样式','Composer indicator style'),
                      testId:'agy-composer-tone-select',
                      items:[
                        ['semantic',text('语义彩色','Semantic')],
                        ['muted',text('静谧灰','Muted gray')]
                      ]
                    })),
                  subToggle('composerIndicatorCompact',text('仅显示图标','Icon only'),text('隐藏输入框底栏圆环、码表与额度的内联数字，仅保留极简图标，点击弹出完整明细。','Hide inline percentages and tok/s labels on composer indicators for a minimal icon-only footer; click to inspect details.'),true))];
              }
            }]:[]),
            {
              id:'progress',
              search:[t('任务进度'),text('在右侧概览面板展示任务清单、实时阶段与执行轨迹。','Show checklist progress, live phase, and activity trail in Overview.'),text('显示 3D 状态球','Show 3D status orb'),text('开启后在任务进度卡片标题旁显示 3D 粒子状态球；关闭可进一步节省图形资源。','Show the 3D particle status orb next to the Task Progress header; turn off to save GPU/CPU resources.'),'Task progress','Show 3D status orb','progress','orb','3d','particle','canvas','gpu','checklist','trail','任务','进度','轨迹','状态球','粒子'],
              render:()=>[
                toggle('progress','任务进度',text('在右侧概览面板展示任务清单、实时阶段与执行轨迹。','Show checklist progress, live phase, and activity trail in Overview.')),
                options.progress&&h('div',{key:'progressOrb-drawer',className:'pt-bubble-panel'},subToggle('progressOrb',text('显示 3D 状态球','Show 3D status orb'),text('开启后在任务进度卡片标题旁显示 3D 粒子状态球；关闭可进一步节省图形资源。','Show the 3D particle status orb next to the Task Progress header; turn off to save GPU/CPU resources.')))
              ]
            },
            {
              id:'overviewQuota',
              search:[text('概览显示账号额度','Show quota in Overview'),text('默认关闭。开启后在右侧概览面板底部显示当前账号各模型组的 5 小时与周剩余额度。','Off by default. Shows the remaining 5-hour and weekly quotas for your current account in the Overview panel.'),'Show quota in Overview','overview','quota','概览','额度',codexQuotaLabel,codexQuotaDescription,'Codex','local quota','5h','weekly','本机额度','周限额'],
              render:()=>[toggle('overviewQuota',text('概览显示账号额度','Show quota in Overview'),text('默认关闭。开启后在右侧概览面板底部显示当前账号各模型组的 5 小时与周剩余额度。','Off by default. Shows the remaining 5-hour and weekly quotas for your current account in the Overview panel.')),
                options.overviewQuota&&h('div',{key:'overviewCodexQuota',className:'pt-bubble-panel'},subToggle('overviewCodexQuota',codexQuotaLabel,codexQuotaDescription))
              ]
            },
            {
              id:'composerQuota',
              search:[text('输入框额度指示器','Composer quota indicator'),text('默认关闭。在输入框底栏上下文圆环旁显示当前模型剩余额度，点击展开完整限额。','Off by default. Shows the remaining quota for the current model next to the context ring. Click the indicator to see all limits.'),text('额度周期','Quota window'),text('选择输入框底栏额度指示器追踪的周期；自动模式取 5 小时与周限额中较低一项。','Choose which quota window the composer indicator tracks; Auto uses the lower of 5-hour and weekly limits.'),text('5 小时 + 周限额','5h + Weekly'),'Composer quota indicator','Quota window','composer','quota','window','ring','5h','weekly','both','同时','额度','输入框','指示器','底栏','周期'],
              render:()=>[
                toggle('composerQuota',text('输入框额度指示器','Composer quota indicator'),text('默认关闭。在输入框底栏上下文圆环旁显示当前模型剩余额度，点击展开完整限额。','Off by default. Shows the remaining quota for the current model next to the context ring. Click the indicator to see all limits.')),
                options.composerQuota&&h('div',{key:'composerQuotaWindow',className:'pt-bubble-panel','data-testid':'agy-setting-row-composerQuotaWindow'},
                  h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                    h('div',{className:'pt-bubble-meta'},
                      h('div',{className:'pt-bubble-title'},text('额度周期','Quota window')),
                      h('div',{className:'pt-muted'},text('选择输入框底栏额度指示器追踪的周期；自动模式取 5 小时与周限额中较低一项。','Choose which quota window the composer indicator tracks; Auto uses the lower of 5-hour and weekly limits.'))),
                    h(Select,{value:options.composerQuotaWindow||'auto',onChange:composerQuotaWindow=>{void env.change({composerQuotaWindow});},label:text('额度周期','Quota window'),testId:'agy-composer-quota-window',items:[['auto',text('自动（较低项）','Auto (lower)')],['5h',text('5 小时限额','5-hour limit')],['weekly',text('周限额','Weekly limit')],['both',text('5 小时 + 周限额','5h + Weekly')]]})))
              ]
            },
            {
              id:'subagentTelemetry',
              search:[text('子智能体上下文与统计','Subagent context & telemetry'),text('在右侧概览的子智能体列表以及上下文、速度浮窗中展示各子智能体的模型、上下文占用、Token 与费用。','Show per-subagent model, context usage, tokens, and cost in Overview subagent rows and composer popovers.'),'Subagent context & telemetry','subagent','telemetry','子智能体','子代理','统计'],
              render:()=>[toggle('subagentTelemetry',text('子智能体上下文与统计','Subagent context & telemetry'),text('在右侧概览的子智能体列表以及上下文、速度浮窗中展示各子智能体的模型、上下文占用、Token 与费用。','Show per-subagent model, context usage, tokens, and cost in Overview subagent rows and composer popovers.'))]
            },
            {
              id:'timing',
              search:[t('每轮用时'),text('在每轮已完成的回复顶部展示总耗时。','Display completion duration at the top of each finished turn.'),t('点击用时展开工具'),text('点击每轮用时标签展开或收起工具调用详情。','Click the turn duration label to expand or collapse tool details.'),'Turn duration','Expand tools from duration','timing','duration','tool','用时','耗时','工具','展开工具'],
              render:()=>[
                toggle('timing','每轮用时',text('在每轮已完成的回复顶部展示总耗时。','Display completion duration at the top of each finished turn.')),
                options.timing&&h('div',{key:'toolDetails-drawer',className:'pt-bubble-panel'},subToggle('toolDetails','点击用时展开工具',text('点击每轮用时标签展开或收起工具调用详情。','Click the turn duration label to expand or collapse tool details.')))
              ]
            },
            {
              id:'turnMeta',
              search:[text('每轮底栏统计','Turn footer telemetry'),text('在每条回复底部显示所用模型、缓存命中率、Token 与费用，悬停查看明细。','Show per-turn model, cache hit rate, tokens, and cost in each reply footer with hover breakdown.'),'Turn footer telemetry','turn','footer','cache','cost','底栏','统计','缓存','费用'],
              render:()=>[toggle('turnMeta',text('每轮底栏统计','Turn footer telemetry'),text('在每条回复底部显示所用模型、缓存命中率、Token 与费用，悬停查看明细。','Show per-turn model, cache hit rate, tokens, and cost in each reply footer with hover breakdown.'))]
            }
          ]
        },
        {
          id:'features-chat',
          category:'features',
          title:text('会话增强','Conversation enhancements'),
          resetKeys:['stageUpdates','efficientIO','autoExpandThinking','autoCollapseMcpTools','autoCollapseMcpMode','autoAllow','autoAllowScope','autoAllowTurboOnly','responseBranch','messageEdit','fileContextMenu','officePreview','localHtmlPreview','sshCommandPaste','pasteCollapse','pasteCollapseThreshold','sidebarFolderDrop','sidebarFolderDropPin'],
          items:[
            {
              id:'stageUpdates',
              search:[text('阶段汇报','Stage updates'),text('类 Codex，Agent 在工作时会实时汇报当前进度。','Codex-style live progress updates while the agent is working.'),'Stage updates','stage','codex','progress','阶段','汇报'],
              render:()=>[toggle('stageUpdates',text('阶段汇报','Stage updates'),text('类 Codex，Agent 在工作时会实时汇报当前进度。','Codex-style live progress updates while the agent is working.'))]
            },
            {
              id:'efficientIO',
              search:[text('并行检索与读取','Parallel search & read'),text('引导 Agent 在同一轮合并搜索与读取相关文件，减少来回调用轮次、加快响应速度。','Guide the agent to batch file searches and reads in one turn to reduce round trips.'),'Parallel search & read','parallel','batch','io','并行','检索','读取'],
              render:()=>[toggle('efficientIO',text('并行检索与读取','Parallel search & read'),text('引导 Agent 在同一轮合并搜索与读取相关文件，减少来回调用轮次、加快响应速度。','Guide the agent to batch file searches and reads in one turn to reduce round trips.'))]
            },
            {
              id:'autoExpandThinking',
              search:[text('主对话思考块默认展开','Auto-expand thinking blocks'),text('默认关闭。开启后在主对话中保持思考块展开，思考完成后也不自动收起；手动收起后保持你的选择。','Disabled by default. Keeps thinking blocks expanded in the main conversation during and after generation unless you manually collapse them.'),'Auto-expand thinking blocks','thinking','expand','collapse','reasoning','思考','思考块','展开','默认展开'],
              render:()=>[toggle('autoExpandThinking',text('主对话思考块默认展开','Auto-expand thinking blocks'),text('默认关闭。开启后在主对话中保持思考块展开，思考完成后也不自动收起；手动收起后保持你的选择。','Disabled by default. Keeps thinking blocks expanded in the main conversation during and after generation unless you manually collapse them.'))]
            },
            {
              id:'autoCollapseMcpTools',
              search:[
                text('MCP 工具卡片完成后自动收起','Auto-collapse finished MCP tool cards'),
                text('默认关闭。开启后在所有 MCP 工具卡片（含第三方 MCP 与 Powertools 子智能体 MCP）执行完成后自动收起；运行中、等待确认、出错或手动展开的卡片不会收起。','Disabled by default. Automatically collapses all MCP tool cards (including third-party MCP and Powertools subagent MCP) after completion without collapsing running, waiting, errored, or manually expanded cards.'),
                text('收起时机','Collapse timing'),
                text('选择何时自动收起 MCP 工具卡片（等待确认、出错或手动展开的卡片始终不收起）。','Choose when to auto-collapse MCP tool cards (waiting, errored, or manually expanded cards are never collapsed).'),
                text('完成后自动收起','Collapse when finished'),
                text('默认立即收起','Collapse immediately'),
                'Auto-collapse finished MCP tool cards','mcp','tool','card','collapse','subagent','immediate','always','done','工具','卡片','收起','自动收起','立即收起','收起时机'
              ],
              render:()=>[
                toggle('autoCollapseMcpTools',text('MCP 工具卡片完成后自动收起','Auto-collapse finished MCP tool cards'),text('默认关闭。开启后在所有 MCP 工具卡片（含第三方 MCP 与 Powertools 子智能体 MCP）执行完成后自动收起；运行中、等待确认、出错或手动展开的卡片不会收起。','Disabled by default. Automatically collapses all MCP tool cards (including third-party MCP and Powertools subagent MCP) after completion without collapsing running, waiting, errored, or manually expanded cards.')),
                options.autoCollapseMcpTools&&subDrawer(
                  'autoCollapseMcpMode',
                  'agy-setting-row-autoCollapseMcpMode',
                  text('收起时机','Collapse timing'),
                  text('选择何时自动收起 MCP 工具卡片（等待确认、出错或手动展开的卡片始终不收起）。','Choose when to auto-collapse MCP tool cards (waiting, errored, or manually expanded cards are never collapsed).'),
                  h(Select,{
                    value:options.autoCollapseMcpMode==='always'?'always':'done',
                    onChange:autoCollapseMcpMode=>{void env.change({autoCollapseMcpMode});},
                    label:text('收起时机','Collapse timing'),
                    testId:'agy-setting-autoCollapseMcpMode',
                    items:[
                      ['done',text('完成后自动收起','Collapse when finished')],
                      ['always',text('默认立即收起','Collapse immediately')]
                    ]
                  })
                )
              ]
            },
            {
              id:'autoAllow',
              search:[
                text('自动允许权限审批','Auto-allow permission prompts'),
                text('默认关闭。开启后自动放行命令与子智能体的权限审批弹窗（不会误点普通问答或全局永久授权）。','Disabled by default. Automatically approves command and subagent permission prompts without clicking normal questions or global rules.'),
                text('默认允许范围','Default allow scope'),
                text('选择自动允许时优先选中的授权范围；当前弹窗无会话级选项时自动回退到仅本次允许。','Choose which approval scope to pick first; falls back to Allow this time when no conversation option exists.'),
                text('仅本次允许（推荐）','Allow this time (recommended)'),
                text('本会话始终允许','Always allow in conversation'),
                text('仅在 Turbo 模式下生效','Only in Turbo mode'),
                text('开启后仅当当前会话处于 Turbo 模式时自动允许；关闭后所有权限模式均会自动允许。','Only auto-allow while the active conversation is in Turbo mode; turn off to auto-allow in all modes.'),
                'Auto-allow permission prompts','auto allow','auto-allow','approve','permission','turbo','subagent','sandbox','自动允许','自动审批','权限','子代理','子智能体'
              ],
              render:()=>[
                toggle('autoAllow',text('自动允许权限审批','Auto-allow permission prompts'),text('默认关闭。开启后自动放行命令与子智能体的权限审批弹窗（不会误点普通问答或全局永久授权）。','Disabled by default. Automatically approves command and subagent permission prompts without clicking normal questions or global rules.')),
                options.autoAllow&&h('div',{key:'autoAllow-drawer',className:'pt-bubble-panel','data-testid':'agy-setting-row-autoAllowScope'},
                  h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                    h('div',{className:'pt-bubble-meta'},
                      h('div',{className:'pt-bubble-title'},text('默认允许范围','Default allow scope')),
                      h('div',{className:'pt-muted'},text('选择自动允许时优先选中的授权范围；当前弹窗无会话级选项时自动回退到仅本次允许。','Choose which approval scope to pick first; falls back to Allow this time when no conversation option exists.'))),
                    h(Select,{
                      value:options.autoAllowScope==='session'?'session':'once',
                      onChange:autoAllowScope=>{void env.change({autoAllowScope});},
                      label:text('默认允许范围','Default allow scope'),
                      testId:'agy-auto-allow-scope-select',
                      items:[
                        ['once',text('仅本次允许（推荐）','Allow this time (recommended)')],
                        ['session',text('本会话始终允许','Always allow in conversation')]
                      ]
                    })),
                  subToggle('autoAllowTurboOnly',text('仅在 Turbo 模式下生效','Only in Turbo mode'),text('开启后仅当当前会话处于 Turbo 模式时自动允许；关闭后所有权限模式均会自动允许。','Only auto-allow while the active conversation is in Turbo mode; turn off to auto-allow in all modes.'),true))
              ]
            },
            {
              id:'responseBranch',
              search:[text('分支会话功能','Conversation branching'),text('在侧栏菜单与每条回复底部提供「分支会话 (Powertools)」入口；兼容调用过子智能体的会话，并自动按序号重命名分支。','Adds "Fork conversation (Powertools)" to sidebar menus and reply footers; supports conversations with subagents and auto-numbers forked titles.'),'Conversation branching','branch','fork','分支','会话'],
              render:()=>[toggle('responseBranch',text('分支会话功能','Conversation branching'),text('在侧栏菜单与每条回复底部提供「分支会话 (Powertools)」入口；兼容调用过子智能体的会话，并自动按序号重命名分支。','Adds "Fork conversation (Powertools)" to sidebar menus and reply footers; supports conversations with subagents and auto-numbers forked titles.'))]
            },
            {
              id:'messageEdit',
              search:[text('消息编辑功能','Message editing'),text('在已发消息原位打开原生输入框，修改并重新生成回答。','Edit sent messages in place using the native composer and regenerate replies.'),'Message editing','edit','message','消息','编辑'],
              render:()=>[toggle('messageEdit',text('消息编辑功能','Message editing'),text('在已发消息原位打开原生输入框，修改并重新生成回答。','Edit sent messages in place using the native composer and regenerate replies.'))]
            },
            {
              id:'fileContextMenu',
              search:[text('文件右键菜单','File context menu'),text('右键文件链接或文件树可按本机应用打开（含行号）、引用、定位或复制路径。','Right-click file links or the Files tree to open in local apps (with line jump), attach, reveal, or copy path.'),'File context menu','file','context','menu','path','文件','右键','菜单','路径'],
              render:()=>[toggle('fileContextMenu',text('文件右键菜单','File context menu'),text('右键文件链接或文件树可按本机应用打开（含行号）、引用、定位或复制路径。','Right-click file links or the Files tree to open in local apps (with line jump), attach, reveal, or copy path.'))]
            },
            {
              id:'officePreview',
              search:[text('Office 文档预览','Office preview'),text('在 Antigravity 文件标签页中预览表格（.xlsx、.csv、.tsv）和 Word 文档（.docx）。','Preview spreadsheets (.xlsx, .csv, .tsv) and Word documents (.docx) in Antigravity file tabs.'),'Office preview','excel','word','xlsx','csv','tsv','docx','beta','Beta','Advanced','表格','文档','预览'],
              render:()=>[toggle('officePreview',text('Office 文档预览','Office preview'),text('在 Antigravity 文件标签页中预览表格（.xlsx、.csv、.tsv）和 Word 文档（.docx）。','Preview spreadsheets (.xlsx, .csv, .tsv) and Word documents (.docx) in Antigravity file tabs.'),withBetaBadge(text('Office 文档预览','Office preview')))]
            },
            {
              id:'localHtmlPreview',
              search:[text('内置浏览器本地 HTML 预览','Local HTML preview in built-in browser'),'Local HTML preview in built-in browser','htm','内置浏览器','本地','预览'],
              render:()=>[toggle('localHtmlPreview',text('内置浏览器本地 HTML 预览','Local HTML preview in built-in browser'),text('默认关闭。开启后在内置浏览器地址栏旁与 .html 文件右键菜单新增按钮，通过带随机令牌的本地回环地址安全预览本机 HTML（支持任意路径及同目录资源）。','Disabled by default. Adds a button beside the built-in browser address bar and in .html file context menus to preview local HTML files over a token-scoped loopback URL.'),withBetaBadge(text('内置浏览器本地 HTML 预览','Local HTML preview in built-in browser')))]
            },
            {
              id:'sshCommandPaste',
              search:[text('识别粘贴的 SSH 命令','Recognize pasted SSH commands'),text('在 SSH Host 框粘贴 ssh 命令时自动提取 user@host:port（自动忽略密码）。','Extract user@host:port when pasting ssh commands into SSH Host (ignores appended passwords).'),'Recognize pasted SSH commands','ssh','paste','remote','粘贴','命令'],
              render:()=>[toggle('sshCommandPaste',text('识别粘贴的 SSH 命令','Recognize pasted SSH commands'),text('在 SSH Host 框粘贴 ssh 命令时自动提取 user@host:port（自动忽略密码）。','Extract user@host:port when pasting ssh commands into SSH Host (ignores appended passwords).'))]
            },
            {
              id:'pasteCollapse',
              search:[text('粘贴长文本自动转为附件','Auto-attach long pasted text'),text('默认关闭。长纯文本会转为 .txt 附件。超过 1 MiB 的文本保存在 Powertools 本地数据目录，并以文件引用插入（上限 32 MiB）。','Off by default. Powertools converts long blocks of pasted plain text to .txt attachments. For text over 1 MiB and up to 32 MiB, it saves the file in the local Powertools data directory and inserts a reference to it.'),text('触发阈值','Threshold'),text('粘贴纯文本达到该字符数时自动转为 .txt 附件。','Convert pasted plain text to a .txt attachment at or above this character count.'),'Auto-attach long pasted text','paste','collapse','attach','txt','threshold','长文本','粘贴','附件','阈值'],
              render:()=>{
                const curThreshold=Number.isFinite(Number(options.pasteCollapseThreshold))?Math.min(100000,Math.max(200,Math.round(Number(options.pasteCollapseThreshold)))):2000;
                const presetItems=[
                  ['1000',text('1000 字符','1,000 chars')],
                  ['2000',text('2000 字符','2,000 chars')],
                  ['4000',text('4000 字符','4,000 chars')],
                  ['8000',text('8000 字符','8,000 chars')]
                ];
                if(!presetItems.some(([k])=>Number(k)===curThreshold)){
                  presetItems.push([String(curThreshold),String(curThreshold)]);
                }
                return [
                  toggle('pasteCollapse',text('粘贴长文本自动转为附件','Auto-attach long pasted text'),text('默认关闭。长纯文本会转为 .txt 附件。超过 1 MiB 的文本保存在 Powertools 本地数据目录，并以文件引用插入（上限 32 MiB）。','Off by default. Powertools converts long blocks of pasted plain text to .txt attachments. For text over 1 MiB and up to 32 MiB, it saves the file in the local Powertools data directory and inserts a reference to it.')),
                  options.pasteCollapse&&subDrawer(
                    'pasteCollapseThreshold',
                    'agy-setting-row-pasteCollapseThreshold',
                    text('触发阈值','Threshold'),
                    text('粘贴纯文本达到该字符数时自动转为 .txt 附件。','Convert pasted plain text to a .txt attachment at or above this character count.'),
                    h(Select,{
                      value:String(curThreshold),
                      onChange:val=>{void env.change({pasteCollapseThreshold:Number(val)});},
                      label:text('触发阈值','Threshold'),
                      testId:'agy-setting-pasteCollapseThreshold',
                      items:presetItems
                    })
                  )
                ];
              }
            },
            {
              id:'sidebarFolderDrop',
              search:[text('拖拽文件夹到侧边栏创建项目','Drop folder onto sidebar to create project'),text('将本地文件夹拖入侧栏自动创建并打开项目，已存在时自动去重。','Drag a local folder onto the sidebar to create and open a project (reuses existing ones).'),text('拖入项目自动置顶','Auto-pin dropped projects'),text('通过拖拽创建或打开项目时自动置顶到侧栏顶部。','Automatically pin projects created or opened by dropping folders onto the sidebar.'),'Drop folder onto sidebar to create project','drag','drop','folder','pin','拖拽','文件夹','置顶'],
              render:()=>[
                toggle('sidebarFolderDrop',text('拖拽文件夹到侧边栏创建项目','Drop folder onto sidebar to create project'),text('将本地文件夹拖入侧栏自动创建并打开项目，已存在时自动去重。','Drag a local folder onto the sidebar to create and open a project (reuses existing ones).')),
                options.sidebarFolderDrop&&h('div',{key:'sidebarFolderDropPin-drawer',className:'pt-bubble-panel'},subToggle('sidebarFolderDropPin',text('拖入项目自动置顶','Auto-pin dropped projects'),text('通过拖拽创建或打开项目时自动置顶到侧栏顶部。','Automatically pin projects created or opened by dropping folders onto the sidebar.')))
              ]
            }
          ]
        },
        {
          id:'accounts-switch',
          category:'accounts',
          title:text('账号与切换','Accounts & switching'),
          resetKeys:['multiAccount','hideClaudeQuota','accountPrivacyMode','accountSwitcher','accountViewMode','accountQuotaWindow','autoSwitchAccount','autoSwitchQuotaGroup'],
          items:[
            {
              id:'multiAccount',
              search:[text('启用多账号切换','Enable multi-account switching'),text('默认关闭。开启后支持在侧栏与管理页保存、查看额度并切换多个 Google 账号（可能涉及 Google 风控或服务条款风险）。','Off by default. Use your system keyring to manage and switch between Google accounts. This may violate Google’s Terms of Service or lead to account restrictions.'),'Enable multi-account switching','account','multi','switch','quota','账号','多账号','切换','额度','切号'],
              render:()=>[h(UP,{key:'multiAccount',label:text('启用多账号切换','Enable multi-account switching'),description:text('默认关闭。开启后支持在侧栏与管理页保存、查看额度并切换多个 Google 账号（可能涉及 Google 风控或服务条款风险）。','Off by default. Use your system keyring to manage and switch between Google accounts. This may violate Google’s Terms of Service or lead to account restrictions.'),descriptionId:'agy-setting-description-multiAccount','data-testid':'agy-setting-row-multiAccount',rightElement:h(XP,{checked:!!options.multiAccount,onCheckedChange:value=>{if(value){setRiskOpen(true);}else{void env.change({multiAccount:false});}},'aria-label':text('启用多账号切换','Enable multi-account switching'),'aria-describedby':'agy-setting-description-multiAccount','data-testid':'agy-setting-multiAccount'})})]
            },
            {
              id:'hideClaudeQuota',
              search:[text('隐藏 Claude / GPT 额度条','Hide Claude / GPT quota'),text('隐藏额度面板与账号列表中的 Claude / GPT 额度条；多账号视图将自动用空位同时展示 Gemini 5H 与周额度，无需来回切换。','Hide Claude / GPT quota bars across quota panels and account views; multi-account views use the freed slot to show Gemini 5H and weekly quotas side by side.'),'Hide Claude / GPT quota','Gemini only','claude','gpt','gemini','quota','5h','weekly','仅 Gemini','隐藏','额度','额度条','周额度'],
              render:()=>[toggle('hideClaudeQuota',text('隐藏 Claude / GPT 额度条','Hide Claude / GPT quota'),text('隐藏额度面板与账号列表中的 Claude / GPT 额度条；多账号视图将自动用空位同时展示 Gemini 5H 与周额度，无需来回切换。','Hide Claude / GPT quota bars across quota panels and account views; multi-account views use the freed slot to show Gemini 5H and weekly quotas side by side.'))]
            },
            {
              id:'accountPrivacyMode',
              search:[text('隐私打码模式','Privacy masking mode'),text('在侧栏账号切换器、额度页与筛选器中对账号邮箱和备注进行打码脱敏。','Mask account emails, aliases, and notes across account switchers, quota views, and filters.'),'Privacy masking mode','Mask emails and notes','privacy','mask','email','alias','note','隐私','打码','脱敏','邮箱','备注','小眼睛'],
              render:()=>[toggle('accountPrivacyMode',text('隐私打码模式','Privacy masking mode'),text('在侧栏账号切换器、额度页与筛选器中对账号邮箱和备注进行打码脱敏。','Mask account emails, aliases, and notes across account switchers, quota views, and filters.'))]
            },
            ...(options.multiAccount?[
              {
                id:'accountSwitcher',
                search:[text('侧栏账号切换器','Sidebar account switcher'),text('在左侧边栏底部整合账号快捷切换与原生设置入口。','Integrate the quick account switcher and native Settings entry at the bottom of the left sidebar.'),'Sidebar account switcher','account','switcher','sidebar','账号','切换器','侧栏'],
                render:()=>[toggle('accountSwitcher',text('侧栏账号切换器','Sidebar account switcher'),text('在左侧边栏底部整合账号快捷切换与原生设置入口。','Integrate the quick account switcher and native Settings entry at the bottom of the left sidebar.'))]
              },
              {
                id:'autoSwitchAccount',
                search:[
                  text('额度耗尽自动切换','Auto switch when quota runs out'),
                  text('当当前账号 5 小时或周限额耗尽时，自动切换到剩余额度最充足的已启用账号并重启生效。','Automatically switch to the best enabled account and relaunch when the active account quota runs out.'),
                  text('触发额度分组','Trigger quota group'),
                  text('控制哪组 5 小时或周额度耗尽时触发自动切号，并同步按该分组筛选候选账号。','Choose which 5h or weekly quota group triggers auto-switch and ranks candidate accounts.'),
                  text('任意分组（默认）','Any group (default)'),
                  text('跟随当前模型分组','Follow active model group'),
                  text('仅 Gemini 额度','Gemini quota only'),
                  text('仅 Claude 与 GPT 额度','Claude & GPT quota only'),
                  'Auto switch when quota runs out','Trigger quota group','Any group (default)','Follow active model group','Gemini quota only','Claude & GPT quota only',
                  'account','auto','switch','quota','group','gemini','claude','gpt','active','model','自动切换','额度耗尽','切号','触发额度分组','额度分组','分组','模型'
                ],
                render:()=>{
                  const curQuotaGroup=['any','active','gemini','claude'].includes(options.autoSwitchQuotaGroup)?options.autoSwitchQuotaGroup:'any';
                  return [
                    toggle('autoSwitchAccount',text('额度耗尽自动切换','Auto switch when quota runs out'),`${text('当当前账号 5 小时或周限额耗尽时，自动切换到剩余额度最充足的已启用账号并重启生效。','Automatically switch to the best enabled account and relaunch when the active account quota runs out.')} ${text('注意：Antigravity 官方 FAQ 不支持消费级账号自动轮换，开启存在较高账号风控风险。','Warning: Per the Antigravity FAQ, automated account rotation is not supported on consumer plans and carries a high risk of account restriction.')}`),
                    options.autoSwitchAccount&&subDrawer(
                      'autoSwitchQuotaGroup',
                      'agy-setting-row-autoSwitchQuotaGroup',
                      text('触发额度分组','Trigger quota group'),
                      text('控制哪组 5 小时或周额度耗尽时触发自动切号，并同步按该分组筛选候选账号。','Choose which 5h or weekly quota group triggers auto-switch and ranks candidate accounts.'),
                      h(Select,{
                        value:curQuotaGroup,
                        onChange:autoSwitchQuotaGroup=>{void env.change({autoSwitchQuotaGroup});},
                        label:text('触发额度分组','Trigger quota group'),
                        testId:'agy-setting-autoSwitchQuotaGroup',
                        items:[
                          ['any',text('任意分组（默认）','Any group (default)')],
                          ['active',text('跟随当前模型分组','Follow active model group')],
                          ['gemini',text('仅 Gemini 额度','Gemini quota only')],
                          ['claude',text('仅 Claude 与 GPT 额度','Claude & GPT quota only')]
                        ]
                      })
                    )
                  ];
                }
              }
            ]:[])
          ]
        },
        {
          id:'accounts-proxy',
          category:'accounts',
          custom:true,
          search:[text('网络代理','Network proxy'),text('启用独立代理（免 TUN）','Application proxy (no TUN)'),text('自动检测','Auto-detect'),text('强制 HTTP/1.1（缓解 EOF）','Force HTTP/1.1 (mitigate EOF)'),text('不走代理的地址（NO_PROXY）','Bypass list (NO_PROXY)'),text('Windows 一次直启快捷方式','Windows direct-launch shortcut'),'Network proxy','proxy','network','detect','auto-detect','socks','socks5','http','https','tun','eof','no_proxy','windows','shortcut','launcher','lnk','direct','代理','网络','自动检测','免 tun','免TUN','直启','桌面快捷方式','快捷方式','启动器'],
          render:()=>h(NetworkProxySection,{key:'networkProxy',options,toggle})
        },
        ...(isMac?[{
          id:'system-macos',
          category:'system',
          title:text('macOS 启动','macOS launch'),
          resetKeys:['macAutoRelaunch'],
          items:[
            {
              id:'macAutoRelaunch',
              search:[text('冷启动自动重启启用（macOS）','Auto-relaunch on cold start (macOS)'),text('无调试端口冷启动时自动带参数重启一次以启用插件（含防循环保护）；关闭后可在插件面板手动重启。','Automatically relaunch once with the debug flag on cold start (with loop protection); turn off to relaunch manually.'),'Auto-relaunch on cold start (macOS)','mac','macos','relaunch','cold start','重启','冷启动'],
              render:()=>[toggle('macAutoRelaunch',text('冷启动自动重启启用（macOS）','Auto-relaunch on cold start (macOS)'),text('无调试端口冷启动时自动带参数重启一次以启用插件（含防循环保护）；关闭后可在插件面板手动重启。','Automatically relaunch once with the debug flag on cold start (with loop protection); turn off to relaunch manually.'))]
            },
            {
              id:'macDirectLauncher',
              search:[text('macOS 一次直启图标','macOS direct-launch app'),text('在 ~/Applications 生成直启图标，从 Spotlight/Launchpad 一次直启（固定到 Dock 运行时会出现第二个原版图标，删除即可移除）。','Create ~/Applications/Antigravity (Powertools).app to launch from Spotlight or Launchpad in one step (Dock pinning shows a second running icon; delete to remove cleanly).'),'macOS direct-launch app','mac','macos','launcher','spotlight','launchpad','dock','icon','直启','图标','启动器'],
              render:()=>[h(MacDirectLauncherSetting,{key:'macDirectLauncher'})]
            }
          ]
        }]:[]),
        {
          id:'system-context',
          category:'system',
          title:text('上下文（实验性）','Context (Experimental)'),
          resetKeys:['contextLimit','sessionContextLimit'],
          items:[
            {
              id:'contextLimit',
              search:[text('上下文目标','Context target'),text('选择“默认”时不改动客户端原生配置；其余档位从下次请求起生效。','Default leaves native client settings untouched; other targets apply on the next request.'),'Context target','context','limit','256k','400k','500k','1m','experimental','上下文','目标','上限'],
              render:()=>[h(UP,{key:'contextLimit',label:text('上下文目标','Context target'),description:text('选择“默认”时不改动客户端原生配置；其余档位从下次请求起生效。','Default leaves native client settings untouched; other targets apply on the next request.'),'data-testid':'agy-setting-row-contextLimit',rightElement:h(Select,{value:options.contextLimit,onChange:limit=>{void env.change({contextLimit:Number(limit)});},label:text('上下文目标','Context target'),testId:'agy-context-limit',items:[[0,text('默认','Default')],[256000,'256K'],[400000,'400K'],[500000,'500K'],[1000000,'1M']]})})]
            },
            {
              id:'sessionContextLimit',
              search:[text('单会话上下文切换','Per-session context target'),text('在输入框上下文圆环浮窗中显示当前会话上限切换器，可单独覆盖全局目标且不影响后台任务。','Show a per-session context target switcher inside the composer context ring popover without affecting background tasks.'),'Per-session context target','session','context','limit','override','256k','500k','1m','单会话','上下文','切换','上限'],
              render:()=>[toggle('sessionContextLimit',text('单会话上下文切换','Per-session context target'),text('在输入框上下文圆环浮窗中显示当前会话上限切换器，可单独覆盖全局目标且不影响后台任务。','Show a per-session context target switcher inside the composer context ring popover without affecting background tasks.'))]
            },
            {
              id:'actualMaxTokens',
              search:[t('实际记录上限'),'Observed limit','context','max','tokens','实际记录上限','上下文'],
              render:()=>[h(UP,{key:'actualMaxTokens',label:t('实际记录上限'),'data-testid':'agy-setting-row-actualMaxTokens',rightElement:h('span',{className:'tabular-nums'},n(env.state()?.contextWindow.maxTokens))})]
            }
          ]
        },
        {
          id:'system-sync',
          category:'system',
          custom:true,
          search:[text('多设备用量同步','Multi-device usage sync'),text('启用多设备用量同步','Enable multi-device usage sync'),text('共享同步目录','Shared sync folder'),text('远端 SSH 主机（可选）','Remote SSH hosts (optional)'),text('隐私脱敏导出','Privacy-safe export'),text('共享同一额度池（家庭组）','Shared quota pool (Family Group)'),text('默认关闭。多设备同步的不同账号共用同一家庭组额度时开启，将同步请求合并计入当前 5h 与周额度估算及概览默认视图。','Off by default. Enable when synced devices use different accounts sharing one family quota pool, merging synced requests into 5h/weekly quota estimates and Overview.'),'Shared quota pool (Family Group)','family','quota','pool','shared','sync','multi-device','nas','ssh','tailscale','同步','多设备','家庭组','共享额度','额度池'],
          render:()=>h(MultiDeviceSyncSection,{key:'multiDeviceSync',options,toggle})
        },
        ...(options.updateChannel==='beta'&&!env.isRemoteSsh?.()&&env.webdav?[{
          id:'system-webdav',
          category:'system',
          custom:true,
          search:['WebDAV',globalThis.__agyWebdavStrings?.title||'WebDAV'],
          render:()=>h(WebdavSyncSection,{key:'webdavSync',options})
        }]:[]),
        {
          id:'system-config',
          category:'system',
          title:text('配置与重置','Config & reset'),
          items:[
            {
              id:'configTransfer',
              search:[text('配置迁移与重置','Settings backup & reset'),text('导出或导入 JSON 配置文件（不含代理凭据），或将所有设置恢复默认值。','Export or import a JSON settings file (without proxy credentials), or restore all defaults.'),text('导出配置','Export settings'),text('导入配置','Import settings'),t('恢复默认设置'),'Settings backup & reset','export','import','reset','backup','json','导出','导入','重置','备份','恢复默认'],
              render:()=>[h(UP,{
                key:'configTransfer',
                label:text('配置迁移与重置','Settings backup & reset'),
                description:text('导出或导入 JSON 配置文件（不含代理凭据），或将所有设置恢复默认值。','Export or import a JSON settings file (without proxy credentials), or restore all defaults.'),
                'data-testid':'agy-setting-row-configTransfer',
                extraContent:renderConfigStatus(),
                rightElement:h('div',{className:'flex items-center justify-end gap-2 flex-wrap'},
                  h('input',{
                    ref:importInputRef,
                    type:'file',
                    accept:'.json,application/json',
                    'data-testid':'agy-import-settings-input',
                    style:{display:'none'},
                    onChange:handleImportFile
                  }),
                  h(Uy,{
                    variant:'secondary',
                    size:'sm',
                    type:'button',
                    disabled:configBusy,
                    'data-testid':'agy-export-settings-btn',
                    onClick:()=>{void handleExport();}
                  },text('导出配置','Export settings')),
                  h(Uy,{
                    variant:'secondary',
                    size:'sm',
                    type:'button',
                    disabled:configBusy,
                    'data-testid':'agy-import-settings-btn',
                    onClick:()=>{importInputRef.current?.click?.();}
                  },text('导入配置','Import settings')),
                  button('恢复默认设置',()=>{setConfigStatus(null);void (env.resetSettings ? env.resetSettings() : env.change(env.defaults));}))
              })]
            }
          ]
        },
        {
          id:'beta-translate',
          category:'beta',
          title:text('翻译','Translation'),
          resetKeys:['betaAiTranslateModel','betaAiTranslateEffort','betaThinkingTranslate','betaThinkingEngine','betaTranslateTargetLang','betaThinkingDisplay','betaThinkingTrigger','betaActivityTranslate','betaSidebarTitleTranslate','betaSidebarTitlePrompt'],
          items:(()=>{
            const engines=[
              ['free',text('Google 翻译（免登录）','Google Translate (free)')],
              ['ai',text('自定义 AI 模型','Custom AI model')]
            ];
            const engineLabel=text('翻译引擎','Translation engine');
            const targetLangLabel=text('目标语言','Target language');
            const sharedTranslateScopeDescription=text('用于翻译思维过程、活动摘要和侧栏会话标题。','Used for thinking translation, activity summaries, and sidebar conversation titles.');
            const langs=globalThis.__agyLanguages||{'zh-CN':'简体中文','zh-TW':'繁體中文',en:'English'};
            const curTarget=typeof options.betaTranslateTargetLang==='string'&&Object.hasOwn(langs,options.betaTranslateTargetLang)?options.betaTranslateTargetLang:'';
            const doClearCache=async()=>{
              if(clearCacheBusy||typeof env.betaClearTranslateCache!=='function')return;
              setClearCacheBusy(true);setClearCacheFeedback(null);
              try{
                await env.betaClearTranslateCache();
                setClearCacheFeedback({tone:'ok',text:text('已清除本地翻译缓存','Translation cache cleared')});
              }catch(err){
                setClearCacheFeedback({tone:'error',text:err?.message||text('清除缓存失败','Failed to clear cache')});
              }finally{setClearCacheBusy(false);}
            };
            const renderClearCacheRow=(btnTestId,feedbackTestId,divided=true)=>h('div',{className:divided?'pt-bubble-head pt-beam-subrow':'pt-bubble-head'},
              h('div',{className:'pt-bubble-meta'},
                h('div',{className:'pt-bubble-title'},text('本地翻译缓存','Local translation cache')),
                clearCacheFeedback&&h('div',{className:'pt-about-sub','data-tone':clearCacheFeedback.tone==='error'?'error':'ok',role:clearCacheFeedback.tone==='error'?'alert':'status','data-testid':feedbackTestId},clearCacheFeedback.text)),
              h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:clearCacheBusy,'data-testid':btnTestId,onClick:()=>{void doClearCache();}},clearCacheBusy?text('清除中…','Clearing…'):text('清除翻译缓存','Clear translation cache')));
            const features=[
            {
              id:'betaThinkingTranslate',
              search:[text('高级功能','Advanced'),text('翻译','Translation'),text('思维过程翻译','Thinking translation'),text('翻译模型','Translation model'),text('翻译引擎','Translation engine'),text('目标语言','Target language'),text('跟随界面语言','Follow UI language'),text('Google 翻译（免登录）','Google Translate (free)'),text('自定义 AI 模型','Custom AI model'),text('显示方式','Display mode'),text('双语对照','Bilingual'),text('触发方式','Trigger mode'),text('清除翻译缓存','Clear translation cache'),'Advanced','高级功能','高级','beta','Beta','实验','翻译','思考','思维','目标语言','语言','thinking','translate','translation','target language','language','google','edge','bilingual','cache'],
              render:()=>{
                const curDisplay=options.betaThinkingDisplay==='bilingual'?'bilingual':'replace';
                const curTrigger=options.betaThinkingTrigger==='manual'?'manual':'auto';
                return [
                  toggle('betaThinkingTranslate',text('思维过程翻译','Thinking translation'),text('默认关闭。开启后将思考过程实时翻译为目标语言（默认跟随界面语言），保留代码块、路径与标识符原样；关闭时自动清除本地翻译缓存。','Disabled by default. Translates thinking blocks into the target language (follows UI language by default) while preserving code, paths, and identifiers; disabling clears the local translation cache.'),withBetaBadge(text('思维过程翻译','Thinking translation'))),
                  options.betaThinkingTranslate&&h('div',{key:'betaThinkingOptions',className:'pt-bubble-panel','data-testid':'agy-setting-row-betaThinkingOptions'},
                    h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                      h('div',{className:'pt-bubble-meta'},h('div',{className:'pt-bubble-title'},text('显示方式','Display mode'))),
                      h(Select,{
                        value:curDisplay,
                        onChange:betaThinkingDisplay=>{void env.change({betaThinkingDisplay});},
                        label:text('显示方式','Display mode'),
                        testId:'agy-beta-display-select',
                        items:[
                          ['replace',text('仅显示译文','Translated only')],
                          ['bilingual',text('双语对照','Bilingual')]
                        ]
                      })),
                    h('div',{className:'pt-bubble-head pt-beam-subrow pt-sub-toggle-row'},
                      h('div',{className:'pt-bubble-meta'},h('div',{className:'pt-bubble-title'},text('触发方式','Trigger mode'))),
                      h(Select,{
                        value:curTrigger,
                        onChange:betaThinkingTrigger=>{void env.change({betaThinkingTrigger});},
                        label:text('触发方式','Trigger mode'),
                        testId:'agy-beta-trigger-select',
                        items:[
                          ['auto',text('自动翻译','Auto translate')],
                          ['manual',text('手动点击翻译','On click')]
                        ]
                      })),
                    renderClearCacheRow('agy-beta-clear-cache','agy-beta-clear-cache-feedback',true))
                ];
              }
            },
            {
              id:'betaActivityTranslate',
              search:[text('高级功能','Advanced'),text('翻译','Translation'),text('同步翻译步骤与命令摘要','Translate steps & command summaries'),text('默认关闭。自动翻译任务步骤、阶段状态与命令摘要，悬停可对照原文；独立于思维过程翻译开关，共享翻译引擎与目标语言。','Disabled by default. Automatically translates task steps, phase status, and command summaries with original text on hover; independent of thinking translation and shares the same engine and target language.'),text('翻译引擎','Translation engine'),text('目标语言','Target language'),text('跟随界面语言','Follow UI language'),text('Google 翻译（免登录）','Google Translate (free)'),text('自定义 AI 模型','Custom AI model'),text('清除翻译缓存','Clear translation cache'),'Advanced','高级功能','高级','beta','Beta','实验','翻译','活动','步骤','阶段状态','命令摘要','目标语言','语言','activity','steps','command','summaries','translate','translation','target language','language','google','edge','cache'],
              render:()=>[
                toggle('betaActivityTranslate',text('同步翻译步骤与命令摘要','Translate steps & command summaries'),text('默认关闭。自动翻译任务步骤、阶段状态与命令摘要，悬停可对照原文；独立于思维过程翻译开关，共享翻译引擎与目标语言。','Disabled by default. Automatically translates task steps, phase status, and command summaries with original text on hover; independent of thinking translation and shares the same engine and target language.'),withBetaBadge(text('同步翻译步骤与命令摘要','Translate steps & command summaries'))),
                options.betaActivityTranslate&&h('div',{key:'betaActivityOptions',className:'pt-bubble-panel','data-testid':'agy-setting-row-betaActivityOptions'},
                  renderClearCacheRow('agy-beta-activity-clear-cache','agy-beta-activity-clear-cache-feedback',false))
              ]
            },
            {
              id:'betaSidebarTitleTranslate',
              search:[text('高级功能','Advanced'),text('翻译','Translation'),text('新会话标题自动翻译','Auto-translate new conversation titles'),text('默认关闭。开启后将后续新建会话自动生成的外语标题翻译为目标语言（默认跟随界面语言）并直接重命名，不影响已有历史会话，也不占用本地缓存。','Disabled by default. Translates auto-generated non-target-language titles of newly created conversations into the target language (follows UI language by default) and renames them directly, without modifying existing conversations or using the local cache.'),text('翻译引擎','Translation engine'),text('目标语言','Target language'),text('跟随界面语言','Follow UI language'),text('Google 翻译（免登录）','Google Translate (free)'),text('自定义 AI 模型','Custom AI model'),'Advanced','高级功能','高级','beta','Beta','实验','翻译','侧栏','侧边栏','会话','标题','会话标题','新会话','重命名','名称','自动总结','目标语言','语言',text('自定义标题提示词','Custom title prompt'),'sidebar','title','titles','conversation','rename','translate','translation','target language','language','google','edge'],
              render:()=>[
                toggle('betaSidebarTitleTranslate',text('新会话标题自动翻译','Auto-translate new conversation titles'),text('默认关闭。开启后将后续新建会话自动生成的外语标题翻译为目标语言（默认跟随界面语言）并直接重命名，不影响已有历史会话，也不占用本地缓存。','Disabled by default. Translates auto-generated non-target-language titles of newly created conversations into the target language (follows UI language by default) and renames them directly, without modifying existing conversations or using the local cache.'),withBetaBadge(text('新会话标题自动翻译','Auto-translate new conversation titles'))),
                options.betaSidebarTitleTranslate&&options.betaThinkingEngine==='ai'&&h('div',{key:'betaSidebarTitleOptions',className:'pt-bubble-panel','data-testid':'agy-setting-row-betaSidebarTitleOptions'},
                  h(SidebarTitlePromptEditor,{options}))
              ]
            }
          ];
          const sharedSearch=features.flatMap(feature=>feature.search);
          return [{
            id:'betaThinkingEngine',
            search:[engineLabel,sharedTranslateScopeDescription,...engines.map(([,label])=>label),...sharedSearch],
            render:()=>[h(UP,{key:'betaThinkingEngine',label:engineLabel,description:sharedTranslateScopeDescription,'data-testid':'agy-setting-row-betaThinkingEngine',
              rightElement:h(Select,{
                value:options.betaThinkingEngine==='ai'?'ai':'free',
                onChange:betaThinkingEngine=>{void env.change({betaThinkingEngine});},
                label:engineLabel,testId:'agy-beta-engine-select',items:engines
              })})]
          },{
            id:'betaAiTranslateModel',
            search:[text('翻译','Translation'),text('翻译模型','Translation model'),text('思维过程翻译模型','Thinking translation model')],
            render:()=>options.betaThinkingEngine==='ai'?[h(AiModelRow,{key:'translate',slot:'translate',settingKey:'betaAiTranslateModel',options,providers,
              label:text('翻译模型','Translation model'),description:sharedTranslateScopeDescription})]:[]
          },{
            id:'betaTranslateTargetLang',
            search:[targetLangLabel,sharedTranslateScopeDescription,text('跟随界面语言','Follow UI language'),...sharedSearch],
            render:()=>[h(UP,{key:'betaTranslateTargetLang',label:targetLangLabel,description:sharedTranslateScopeDescription,'data-testid':'agy-setting-row-betaTranslateTargetLang',
              rightElement:h(Select,{
                value:curTarget,
                onChange:betaTranslateTargetLang=>{void env.change({betaTranslateTargetLang});},
                label:targetLangLabel,
                testId:'agy-beta-target-lang-select',
                items:[
                  ['',text('跟随界面语言','Follow UI language')],
                  ...Object.entries(langs)
                ]
              })})]
          },...features];
          })()
        },
        {
          id:'beta-assist',
          category:'beta',
          title:text('辅助与代理','Assistance & agents'),
          resetKeys:['betaComposerPredict','betaAiPredictModel','betaAiPredictEffort','betaPromptEnhance','betaAiEnhanceModel','betaAiEnhanceEffort','betaPromptEnhanceHotkey','betaPromptEnhanceContext','betaPromptEnhanceHistory','betaPromptEnhanceGlobalRules','betaPromptEnhanceInstructions','externalSubagents','externalWorkerTarget','externalPermission','externalForcePermission','externalAllowModelOverride','externalWorkerEffort','externalCodexEffort','externalClaudeEffort','externalCodexServiceTier'],
          items:[
            {
              id:'betaComposerPredict',
              search:[text('高级功能','Advanced'),text('辅助与代理','Assistance & agents'),text('输入框意图预测','Composer intent prediction'),text('意图预测模型','Intent prediction model'),'Advanced','高级功能','高级','beta','Beta','实验','辅助','预测','补全','续写','意图','ghost','tab','predict','intent','composer','assistance'],
              render:()=>[toggle('betaComposerPredict',text('输入框意图预测','Composer intent prediction'),text('默认关闭。空闲且输入框为空时在行内显示续写建议，按 Tab 采纳；需在下方配置自定义 AI 模型。','Disabled by default. Shows an inline continuation suggestion when idle and the composer is empty, accepted via Tab; requires a custom AI model below.'),withBetaBadge(text('输入框意图预测','Composer intent prediction'))),
                options.betaComposerPredict&&h(AiModelRow,{key:'predict',slot:'predict',settingKey:'betaAiPredictModel',options,providers,
                  label:text('意图预测模型','Intent prediction model'),description:text('输入框空闲意图预测时选用，默认跟随默认模型。','Used for composer intent prediction; follows Default model when unset.')})]
            },
            {
              id:'betaPromptEnhance',
              search:[text('高级功能','Advanced'),text('辅助与代理','Assistance & agents'),text('输入框提示词增强','Prompt enhancement'),text('提示词增强模型','Prompt enhancer model'),text('提示词增强模型','Prompt enhancement model'),text('快捷键','Shortcut'),text('注入项目规则与工作区上下文','Include project rules & workspace context'),text('包含最近 2 轮对话上下文','Include the last 2 turns'),text('同时读取用户级全局规则','Also read user global rules'),text('自定义改写偏好（可选）','Custom rewrite instructions (optional)'),'Advanced','高级功能','高级','beta','Beta','实验','辅助','提示词','增强','润色','改写','优化','快捷键','快速鍵','热键','规则','上下文','历史','AGENTS.md','CLAUDE.md','GEMINI.md','Alt+Shift+E','prompt','enhance','enhancer','rewrite','shortcut','hotkey','keybinding','rules','context','history','composer','assistance'],
              render:()=>{
                const hotkeyPlatform=isMac?'darwin':(env.platform||'win32');
                const formattedEnhanceHotkey=savedEnhanceHotkey?hotkeyUtil.formatPromptEnhanceHotkey(savedEnhanceHotkey,hotkeyPlatform):'';
                const hotkeyErrorMessage=reason=>reason==='reserved'
                  ?text('该快捷键为系统或编辑器保留组合，请换用其他组合','This shortcut is reserved by the system or editor; choose another')
                  :reason==='modifier-required'
                    ?text('请至少包含一个修饰键（Ctrl / Alt / Meta），不可仅使用单键或仅 Shift 字符键','Include Ctrl, Alt, or Meta with a key (bare keys and Shift-only characters are not allowed)')
                    :text('不支持该按键，请使用修饰键搭配字母、数字或 F1-F12 功能键','Unsupported key; combine a modifier with a letter, number, or F1-F12 key');
                return [
                  toggle('betaPromptEnhance',text('输入框提示词增强','Prompt enhancement'),text('默认关闭。开启后在发送按钮旁显示一键增强按钮（Alt+Shift+E），结合项目规则与工作区上下文原地改写草稿并支持一键还原；需在下方配置自定义 AI 模型。','Disabled by default. Adds an Enhance button (Alt+Shift+E) next to Send to rewrite your draft in place with rules and context plus one-click Restore; requires a custom AI model below.'),withBetaBadge(text('输入框提示词增强','Prompt enhancement'))),
                  h(AiModelRow,{key:'enhance',slot:'enhance',settingKey:'betaAiEnhanceModel',options,providers,
                    label:text('提示词增强模型','Prompt enhancer model'),description:text('点击输入框一键增强按钮改写草稿时选用，默认跟随默认模型。','Used when enhancing composer prompts; follows Default model when unset.')}),
                  options.betaPromptEnhance&&h('div',{key:'betaPromptEnhanceOptions',className:'pt-bubble-panel','data-testid':'agy-setting-row-betaPromptEnhanceOptions'},
                    h('div',{className:'pt-enhance-hotkey-wrap','data-testid':'agy-setting-row-betaPromptEnhanceHotkey'},
                      h('div',{className:'pt-bubble-head pt-sub-toggle-row'},
                        h('div',{className:'pt-bubble-meta'},
                          h('div',{className:'pt-bubble-title'},text('快捷键','Shortcut')),
                          h('div',{className:'pt-muted'},text('在输入框聚焦时按下快捷键即可触发提示词增强；可点击按键框重新录制，或禁用快捷键仅保留按钮。','Trigger prompt enhancement while the composer is focused; click to record a new shortcut or disable it to keep the button only.'))),
                        h('div',{className:'pt-bubble-controls pt-enhance-hotkey-controls'},
                          h('button',{
                            type:'button',
                            className:'pt-enhance-hotkey-btn',
                            'data-recording':enhanceHotkeyRecording?'true':'false',
                            'data-disabled':!savedEnhanceHotkey?'true':'false',
                            'aria-pressed':enhanceHotkeyRecording,
                            'aria-label':text('点击并按下新快捷键','Click and press shortcut'),
                            'data-testid':'agy-setting-betaPromptEnhanceHotkey-capture',
                            onClick:()=>{
                              setEnhanceHotkeyError('');
                              setEnhanceHotkeyRecording(v=>!v);
                            },
                            onBlur:()=>{
                              setEnhanceHotkeyRecording(false);
                            },
                            onKeyDown:e=>{
                              if(!enhanceHotkeyRecording)return;
                              e.preventDefault?.();
                              e.stopPropagation?.();
                              const captured=hotkeyUtil.capturePromptEnhanceHotkeyEvent(e);
                              if(captured.status==='modifier-only')return;
                              if(captured.status==='cancel'){
                                setEnhanceHotkeyRecording(false);
                                setEnhanceHotkeyError('');
                                return;
                              }
                              if(captured.status==='valid'){
                                setEnhanceHotkeyRecording(false);
                                setEnhanceHotkeyError('');
                                if(captured.value!==savedEnhanceHotkey)void env.change({betaPromptEnhanceHotkey:captured.value});
                                return;
                              }
                              setEnhanceHotkeyError(hotkeyErrorMessage(captured.reason));
                            }
                          },
                            enhanceHotkeyRecording
                              ?text('请按下快捷键…（Esc 取消）','Press shortcut… (Esc to cancel)')
                              :(formattedEnhanceHotkey||text('已禁用','Disabled'))),
                          h(Uy,{
                            variant:'ghost',
                            size:'sm',
                            type:'button',
                            disabled:savedEnhanceHotkey===hotkeyUtil.DEFAULT_PROMPT_ENHANCE_HOTKEY,
                            'data-testid':'agy-setting-betaPromptEnhanceHotkey-reset',
                            onClick:()=>{
                              setEnhanceHotkeyRecording(false);
                              setEnhanceHotkeyError('');
                              if(savedEnhanceHotkey!==hotkeyUtil.DEFAULT_PROMPT_ENHANCE_HOTKEY){
                                void env.change({betaPromptEnhanceHotkey:hotkeyUtil.DEFAULT_PROMPT_ENHANCE_HOTKEY});
                              }
                            }
                          },text('重置','Reset')),
                          h(Uy,{
                            variant:'ghost',
                            size:'sm',
                            type:'button',
                            disabled:!savedEnhanceHotkey,
                            'data-testid':'agy-setting-betaPromptEnhanceHotkey-disable',
                            onClick:()=>{
                              setEnhanceHotkeyRecording(false);
                              setEnhanceHotkeyError('');
                              if(savedEnhanceHotkey!=='')void env.change({betaPromptEnhanceHotkey:''});
                            }
                          },text('禁用','Disable')))),
                      enhanceHotkeyError&&h('div',{
                        className:'pt-enhance-hotkey-error',
                        role:'alert',
                        'data-testid':'agy-setting-betaPromptEnhanceHotkey-error'
                      },enhanceHotkeyError)),
                    subToggle('betaPromptEnhanceContext',text('注入项目规则与工作区上下文','Include project rules & workspace context'),text('默认开启。自动读取脱敏截断后的项目根规则文件（AGENTS.md / CLAUDE.md / GEMINI.md）、目录结构、技术栈与 Git 变更路径。','Enabled by default. Includes redacted, length-capped root rule files (AGENTS.md / CLAUDE.md / GEMINI.md), directory layout, tech stack, and Git status paths.'),true),
                    options.betaPromptEnhanceContext!==false&&subToggle('betaPromptEnhanceHistory',text('包含最近 2 轮对话上下文','Include the last 2 turns'),text('默认关闭。开启后在改写草稿时附带当前会话最近 2 轮问答摘要（自动脱敏并限制长度）。','Disabled by default. Includes a redacted, length-capped summary of the last 2 conversation turns when rewriting your draft.'),true),
                    subToggle('betaPromptEnhanceGlobalRules',text('同时读取用户级全局规则','Also read user global rules'),text('默认关闭。开启后额外读取 ~/.gemini、~/.claude、~/.agents、~/.codex 下的个人全局规则（自动脱敏并限制长度）。','Disabled by default. Also reads redacted, length-capped personal global rules under ~/.gemini, ~/.claude, ~/.agents, and ~/.codex.'),true),
                    h(PromptEnhancerInstructions,{savedEnhanceInstr}))
                ];
              }
            },
            {
              id:'externalSubagents',
              search:[text('高级功能','Advanced'),text('辅助与代理','Assistance & agents'),text('子智能体 (Powertools)','Subagents (Powertools)'),text('执行模型','Execution model'),text('思考级别','Thinking level'),text('推理强度','Reasoning effort'),text('速度档位','Service tier'),text('本机 Codex','Local Codex'),text('本机 Claude Code','Local Claude Code'),text('工作区权限','Workspace permission'),text('始终使用上方权限','Always use the permission above'),text('允许主会话覆写模型与挡位','Allow main chat to override model & effort'),'Advanced','高级功能','高级','beta','Beta','mcp','codex','claude','claude code','subagent','subagents','external','worker','powertools','reasoning','effort','thinking','service_tier','serviceTier','tier','priority','fast','flex','ultrafast','agents','assistance','override','lock','辅助','代理','子智能体','执行模型','思考级别','推理强度','速度档位','服务档位','极速','工作区权限','覆写','锁定','挡位'],
              render:()=>[h(ExternalSubagentsSection,{key:'betaExternalSubagents',options,providers,withBetaBadge})]
            }
          ]
        },
        {
          id:'beta-ai-model',
          category:'beta',
          custom:true,
          search:[text('高级功能','Advanced'),text('自定义供应商','Custom providers'),text('添加供应商','Add provider'),text('全局默认模型','Global default model'),text('默认模型','Default model'),text('获取模型','Fetch models'),text('测试连通性','Test connection'),'Advanced','高级功能','高级','beta','Beta','实验','模型','供应商','provider','providers','openai','openai-responses','anthropic','gemini','api','key','密钥','base url','endpoint','model','models'],
          render:()=>h(BetaCustomAiSection,{key:'betaCustomAi',options,providers,updateProviders})
        },
        {
          id:'beta-companion-mods',
          category:'beta',
          custom:true,
          search:[text('高级功能','Advanced'),text('插件的插件','Plugins for Powertools'),text('社区伴生插件','Companion mods'),text('开发指南','Authoring guide'),text('打开仓库','Open repo'),text('复制 Agent 安装提示词','Copy Agent install prompt'),'Plugins for Powertools','Companion mods','Advanced','高级功能','高级','beta','Beta','mods','mod','companion','plugin','plugins','agy-powertools-mods','agy-supplier-models','holoiallo','agy-colab-panel','colab','cyscjl','算力','插件的插件','社区','伴生','伴生插件','社区插件','插件','扩展'],
          render:()=>h(CompanionModsSection,{key:'betaCompanionMods',options})
        }
      ];
      const trimmedQuery=searchQuery.trim();
      const queryTokens=trimmedQuery?trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean):[];
      const matchesSearch=terms=>{
        const hay=terms.filter(Boolean).map(v=>{
          const s=String(v);
          return /[\u4e00-\u9fff]/.test(s)?`${s} ${toTw(s)}`:s;
        }).join(' ').toLowerCase();
        return queryTokens.every(tok=>hay.includes(tok));
      };
      const defaultsObj=env.defaults&&typeof env.defaults==='object'?env.defaults:{};
      const resetSectionTip=text('恢复该组默认设置','Reset section to defaults');
      const renderedSections=[];
      for(const sec of sections){
        if(!trimmedQuery&&sec.category!==activeCat)continue;
        if(sec.custom){
          if(!trimmedQuery||matchesSearch(sec.search))renderedSections.push(sec.render());
          continue;
        }
        const matched=trimmedQuery?sec.items.filter(it=>matchesSearch(it.search)):sec.items;
        if(!matched.length)continue;
        const rows=matched.flatMap(it=>it.render()).filter(Boolean);
        if(!rows.length)continue;
        if(!trimmedQuery&&sec.bareInTab){
          renderedSections.push(h(TP,{key:sec.id},...rows));
          continue;
        }
        const resetKeys=Array.isArray(sec.resetKeys)?sec.resetKeys.filter(k=>Object.hasOwn(defaultsObj,k)):[];
        const sameResetVal=(a,b)=>a===b||(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]));
        const sectionDirty=resetKeys.some(k=>!sameResetVal(options[k],defaultsObj[k]));
        const headerRight=resetKeys.length
          ?(sectionDirty?h('button',{
            type:'button',
            className:'pt-sec-reset',
            'aria-label':resetSectionTip,
            'data-pt-tip':resetSectionTip,
            'data-testid':`agy-section-reset-${sec.id}`,
            onClick:()=>{
              const patch={};
              for(const k of resetKeys)if(!sameResetVal(options[k],defaultsObj[k]))patch[k]=defaultsObj[k];
              if(Object.keys(patch).length)void env.change(patch);
            }
          },h(ResetSectionIcon)):h('span',{className:'pt-sec-reset-slot','aria-hidden':true}))
          :undefined;
        renderedSections.push(h(VP,{key:sec.id,title:t(sec.title),headerRight},h(TP,null,...rows)));
      }
      const navBar=h('div',{className:'pt-settings-nav','data-testid':'agy-settings-nav'},
        h('nav',{
          ref:categoryIndicator,
          className:'agy-pill pt-tabs pt-settings-tabs',
          role:'tablist',
          'aria-label':text('设置分类','Settings categories'),
          'data-testid':'agy-settings-categories'
        },...settingsCategories.map(([id,label],idx)=>h('button',{
          key:id,
          id:`${settingsId}-${id}`,
          type:'button',
          className:'agy-pill pt-tab',
          role:'tab',
          tabIndex:activeCat===id?0:-1,
          'aria-selected':activeCat===id,
          'aria-current':activeCat===id?'page':undefined,
          'aria-controls':`${settingsId}-panel`,
          'data-testid':`agy-settings-cat-${id}`,
          onClick:()=>activateCategory(id),
          onKeyDown:event=>navigateTabs(event,idx,settingsCategories,activateCategory)
        },label))),
        h('div',{className:'pt-search pt-settings-search'},
          icon('search',15,{'aria-hidden':true}),
          h('input',{
            ref:searchRef,
            type:'search',
            value:searchQuery,
            style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},
            placeholder:text('搜索设置…','Search settings…'),
            'aria-label':text('搜索设置…','Search settings…'),
            'data-testid':'agy-settings-search',
            onChange:e=>changeSearch(e?.target?.value??''),
            onKeyDown:e=>{if(e.key==='Escape'&&searchQuery&&!e.nativeEvent?.isComposing){e.preventDefault();e.stopPropagation?.();clearSearch();}}
          }),
          searchQuery&&h('button',{
            type:'button',
            className:'pt-settings-search-clear',
            'aria-label':text('清除搜索','Clear search'),
            'data-testid':'agy-settings-search-clear',
            onClick:clearSearch
          },icon('close',14,{'aria-hidden':true}))));
      const aboutSearchTerms=[
        text('关于','About'),
        text('更新渠道','Update channel'),
        text('稳定版 (Stable)','Stable'),
        text('测试版 (Beta)','Beta'),
        text('稳定版仅推送正式发布版本；测试版 (Beta) 可提前体验预发布版本，切回稳定版不会强制降级。','Stable receives official releases only; Beta receives pre-releases early. Switching back to Stable will not downgrade.'),
        text('启动时自动检查更新','Automatically check for updates'),
        text('空闲时自动热更新','Auto-install updates when idle'),
        text('检查更新','Check for updates'),
        'About','Update channel','Stable','Beta','channel','prerelease','pre-release','update','updates','更新','渠道','更新渠道','稳定版','测试版','预发布','自动检查更新','自动热更新'
      ];
      const aboutMatchesSearch=Boolean(trimmedQuery&&matchesSearch(aboutSearchTerms));
      return h('div',{className:'pt-stack pt-settings'},
        env.settingsError()&&h('div',{role:'alert'},env.settingsError()),
        navBar,
        h('div',{
          ref:settingsPane,id:`${settingsId}-panel`,className:'pt-stack pt-settings-panel',
          role:trimmedQuery?undefined:'tabpanel','aria-labelledby':trimmedQuery?undefined:`${settingsId}-${activeCat}`
        },renderedSections.length?renderedSections:(aboutMatchesSearch?null:h('div',{className:'pt-card pt-empty-state','data-testid':'agy-settings-search-empty'},
          h('span',{className:'pt-empty-icon','aria-hidden':true},icon('search',18)),
          h('strong',{role:'status'},text('未找到匹配的设置项','No matching settings')),
          h(Uy,{variant:'secondary',size:'sm',type:'button',
            'data-testid':'agy-settings-search-empty-clear',onClick:clearSearch
          },text('清除搜索','Clear search')))),
        h(About)),
        h(MultiAccountRiskModal,{open:riskOpen,onConfirm:()=>{setRiskOpen(false);void env.change({multiAccount:true});},onCancel:()=>setRiskOpen(false)}));
    }
    function pollDashboardWhileVisible(load, { loadOnMount }) {
      let timer;
      const stop = () => {
        if (timer === undefined) return;
        clearInterval(timer);
        timer = undefined;
      };
      const sync = loadNow => {
        if (document.hidden) { stop(); return; }
        if (timer !== undefined) return;
        if (loadNow) void load();
        timer = setInterval(() => { if (!document.hidden) void load(); }, 15000);
      };
      const onVisibilityChange = () => sync(true);
      document.addEventListener?.('visibilitychange', onVisibilityChange);
      sync(loadOnMount);
      return () => {
        document.removeEventListener?.('visibilitychange', onVisibilityChange);
        stop();
      };
    }

    function Page(){
      const opts=env.options(),enabled=opts.enabled;
      let initReqSubagents=false;
      const [tab,setTab]=R.useState(()=>{
        const req=env.consumeRequestedTab?.()||'';
        if(req==='subagents'){initReqSubagents=true;return readSavedUiKey('agy_powertools_page_tab',QUICK_TABS,'overview');}
        return QUICK_TABS.includes(req)?req:readSavedUiKey('agy_powertools_page_tab',QUICK_TABS,'overview');
      }),[busy,setBusy]=R.useState(false),[error,setError]=R.useState('');
      const [initialSubId]=R.useState(()=>env.consumeRequestedExternalSubagent?.()||'');
      const [subagentViewId,setSubagentViewId]=R.useState(initialSubId);
      const [viewMode,setViewMode]=R.useState(()=>(initialSubId||(initReqSubagents&&opts.externalSubagents))?'subagents':'main');
      const [overviewState,setOverviewState]=R.useState(()=>createOverviewViewState(opts.overviewRange||'weeklyQuota'));
      const [drillFilter,setDrillFilter]=R.useState(null);
      const tracksDashboard=enabled&&viewMode==='main'&&['overview','requests','errors','pricing'].includes(tab);
      useScopedData(()=>{
        const options=env.options();
        const data=tab==='errors'?env.state():null;
        const caps=tracksDashboard?env.capabilities?.():null;
        const modelKey=Array.isArray(caps?.models)?caps.models.map(m=>`${m?.modelId||''}:${m?.label||''}`).join('|'):'';
        return [options.enabled,options.externalSubagents,options.multiAccount,options.language,
          tracksDashboard?options:null,tracksDashboard?env.dashboard():null,
          tab==='overview'?env.account?.():null,tab==='overview'?env.accountFetchedAt?.():null,
          modelKey,caps?.email||'',
          tracksDashboard?env.fxRates?.()?.[activeCurrency()]:null,
          data?.errors,data?.conversationId,data?.modelName];
      },[tab,tracksDashboard]);
      const navigation=typeof env.subscribe==='function'?R.useSyncExternalStore?.(env.subscribe,env.managementNavigationRevision||env.revision):0;
      const hasStickyFilter=Boolean(enabled&&viewMode!=='subagents'&&(tab==='overview'||tab==='requests'||tab==='errors'));
      const pageRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const headerWrapRef=R.useRef?R.useRef(null):R.useState(()=>({current:null}))[0];
      const contentRef=R.useRef?.(null);
      const applyTab=next=>{
        const resolved=QUICK_TABS.includes(next)?next:'overview';
        setViewMode('main');
        setTab(resolved);
        writeSavedUiKey('agy_powertools_page_tab',resolved);
        if(contentRef?.current)contentRef.current.scrollTop=0;
        pageRef.current?.toggleAttribute?.('data-scrolled',false);
        headerWrapRef.current?.toggleAttribute?.('data-scrolled',false);
      };
      const useLayout=R.useLayoutEffect||R.useEffect;
      useLayout(()=>observeResponsiveMotion(pageRef.current,PAGE_LAYOUT_BREAKPOINTS),[viewMode]);
      R.useEffect(()=>{
        const nextSub=env.consumeRequestedExternalSubagent?.();
        if(nextSub){
          setSubagentViewId(nextSub);
          setViewMode('subagents');
          return;
        }
        const next=env.consumeRequestedTab?.();
        if(next==='subagents'){
          if(opts.externalSubagents)setViewMode('subagents');
          else switchTabContent(contentRef?.current,()=>applyTab('overview'));
          return;
        }
        if(next)switchTabContent(contentRef?.current,()=>applyTab(next));
      },[navigation]);
      R.useEffect(()=>{
        const pageEl=pageRef.current,content=contentRef?.current;
        if(!pageEl||!content)return;
        const syncScrolled=()=>{
          const scrolled=content.scrollTop>4;
          pageEl.toggleAttribute?.('data-scrolled',scrolled);
          headerWrapRef.current?.toggleAttribute?.('data-scrolled',scrolled);
        };
        syncScrolled();
        content.addEventListener('scroll',syncScrolled,{passive:true});
        return()=>content.removeEventListener('scroll',syncScrolled);
      },[viewMode]);
      const pageTabs=[
        ['overview','概览'],
        ['requests','请求事件'],
        ['errors','错误事件'],
        ['quota',opts.multiAccount?text('账号与额度','Accounts & Quota'):'额度'],
        ['pricing','价格'],
        ['settings','设置']
      ];
      const pageTabIds=pageTabs.map(([id])=>id);
      const handleTabChange=nextTab=>{
        setDrillFilter(null);
        switchTabContent(contentRef?.current,()=>applyTab(nextTab),tabDirection(pageTabIds,tab,nextTab));
      };
      const handleDrillDown=next=>{
        const targetTab=next?.tab==='errors'?'errors':'requests';
        setDrillFilter({...next,tab:targetTab,seq:Date.now()+Math.random()});
        switchTabContent(contentRef?.current,()=>applyTab(targetTab),tabDirection(pageTabIds,tab,targetTab));
      };
      const desiredSinceMs=dashboardSinceMsForView(tab,overviewState);
      const load=async(force=false)=>{
        if(!enabled)return;
        if(force)setBusy(true);
        try{
          await (desiredSinceMs>0?env.loadDashboard(force,{sinceMs:desiredSinceMs}):env.loadDashboard(force));
          setError('');
        }
        catch(e){setError(e.message);}
        finally{if(force)setBusy(false);}
      };
      R.useEffect(()=>{
        const needsDashboard=tab==='overview'||tab==='requests'||tab==='errors'||tab==='pricing';
        if(!enabled||!needsDashboard||viewMode==='subagents')return;
        return pollDashboardWhileVisible(load, { loadOnMount: true });
      },[enabled,tab,viewMode,desiredSinceMs]);
      if(enabled&&viewMode==='subagents'){
        return h(SubagentWorkspaceView,{initialSessionId:subagentViewId,onExitToDashboard:()=>setViewMode('main')});
      }
      const dashboard=env.dashboard();
      return h('div',{ref:pageRef,className:'pt-page','data-agy-management-page':'','data-testid':'agy-management-page','data-page-tab':enabled?tab:'settings','data-sticky-filter':hasStickyFilter?'true':undefined},
        h('div',{ref:headerWrapRef,className:'pt-header-wrap','data-testid':'agy-management-header'},
          h('header',{className:'pt-header'},h('h1',null,h('span',{className:'pt-heading-icon','aria-hidden':true},icon('tune',18)),'Powertools'),enabled&&h('div',{className:'pt-toolbar'},
            h(Tabs,{value:tab,onChange:handleTabChange,testId:'agy-page-tabs',items:pageTabs}),
            h('div',{className:'pt-header-actions'},
              h(Refresh,{onClick:()=>{void load(true);},busy,testId:'agy-refresh-dashboard'}),
              h(RestartButton,{size:'icon-lg',iconSize:18,className:'rounded-full border border-border',testId:'agy-restart-antigravity'}))))),
        h('div',{ref:contentRef,className:'pt-content'},
          enabled&&error&&h('div',{role:'alert',className:'pt-alert text-error text-sm'},error),
          h('div',{className:'pt-body','data-wide':enabled&&(tab==='requests'||tab==='errors')?tab:undefined},
            !enabled?h(Settings)
              :tab==='overview'?h(Overview,{dashboard,viewState:overviewState,onViewStateChange:setOverviewState,onDrillDown:handleDrillDown})
              :tab==='requests'?h(EventTable,{key:drillFilter?.tab==='requests'&&drillFilter?.seq?`requests:${drillFilter.seq}`:'requests',dashboard,initialFilter:drillFilter?.tab==='requests'?drillFilter:null})
              :tab==='errors'?h(EventTable,{key:drillFilter?.tab==='errors'&&drillFilter?.seq?`errors:${drillFilter.seq}`:'errors',dashboard,errors:true,initialFilter:drillFilter?.tab==='errors'?drillFilter:null})
              :tab==='quota'?h(Quotas)
              :tab==='pricing'?h(Pricing,{dashboard})
              :h(Settings))));
    }
    function QuickPopover(){
      useData();
      useQuickBadgePrefs();
      const opts=env.options?.()||{};
      const [open,setOpen]=R.useState(false);
      const [tab,setTabState]=R.useState(readSavedUiKey('agy_powertools_quick_tab',QUICK_TABS,'overview'));
      const [overviewState,setOverviewState]=R.useState(()=>createOverviewViewState(opts.overviewRange||'weeklyQuota'));
      const [drillFilter,setDrillFilter]=R.useState(null);
      const quickBody=R.useRef?.(null);
      const quickIndicator=useTabIndicator(open?tab:'');
      const [responsivePane,setResponsivePane]=R.useState(null);
      const useLayout=R.useLayoutEffect||R.useEffect;
      useLayout(()=>open?observeResponsiveMotion(responsivePane,QUICK_LAYOUT_BREAKPOINTS):undefined,[open,responsivePane]);
      const setTab=next=>switchTabContent(quickBody?.current,()=>{
        if(next===tab)return;
        setDrillFilter(null);
        if(quickBody?.current)quickBody.current.scrollTop=0;
        setTabState(next);
        writeSavedUiKey('agy_powertools_quick_tab',next);
      },tabDirection(QUICK_TABS,tab,next));
      const handleQuickDrillDown=next=>{
        const targetTab=next?.tab==='errors'?'errors':'requests';
        setDrillFilter({...next,tab:targetTab,seq:Date.now()+Math.random()});
        switchTabContent(quickBody?.current,()=>{
          if(quickBody?.current)quickBody.current.scrollTop=0;
          setTabState(targetTab);
          writeSavedUiKey('agy_powertools_quick_tab',targetTab);
        },tabDirection(QUICK_TABS,tab,targetTab));
      };
      const [refreshing,setRefreshing]=R.useState(false);
      const [loadMeta]=R.useState(()=>({at:0}));
      const [anchorBox]=R.useState(()=>({el:null}));
      const [popoverWidth,setPopoverWidth]=R.useState('');
      const [calloutPos,setCalloutPos]=R.useState(null);
      const [exitingAlert,setExitingAlert]=R.useState('');
      const [contentMounted,setContentMounted]=R.useState(false);
      const [exitTimerBox]=R.useState(()=>({id:0,kind:'',closeId:0}));
      const triggerTipId=R.useId();
      R.useEffect(()=>()=>{if(exitTimerBox.id){clearTimeout(exitTimerBox.id);exitTimerBox.id=0;}if(exitTimerBox.closeId){clearTimeout(exitTimerBox.closeId);exitTimerBox.closeId=0;}},[]);
      const desiredSinceMs=dashboardSinceMsForView(tab,overviewState);
      const loadQuickDashboard=(force=false)=>desiredSinceMs>0?env.loadDashboard?.(force,{sinceMs:desiredSinceMs}):env.loadDashboard?.(force);
      R.useEffect(()=>{
        if(!open)return;
        const curSince=env.dashboard?.()?.windowSinceMs||0;
        if(desiredSinceMs<curSince){
          loadMeta.at=Date.now();
          void Promise.resolve(loadQuickDashboard(false)).catch(()=>{});
        }
        return pollDashboardWhileVisible(()=>{
          loadMeta.at=Date.now();
          void Promise.resolve(loadQuickDashboard(false)).catch(()=>{});
          void Promise.resolve(env.loadProxyStatus?.()).catch(()=>{});
        }, { loadOnMount: false }); // Opening the popover already refreshes stale data.
      },[open,desiredSinceMs]);
      const triggerLabel=text('Powertools 快捷概览','Powertools quick overview');
      const H=helpers();
      const readFrac=b=>{const raw=b?.remaining?.case==='remainingFraction'?b.remaining.value:b?.remainingFraction;return typeof raw==='number'&&Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):null;};
      const groupShort=g=>H?.quotaGroupMeta?.(g)?.compactName||(/argon/i.test(g?.displayName||'')?'Argon':/claude|gpt/i.test(g?.displayName||'')?'Claude/GPT':/gemini/i.test(g?.displayName||'')?'Gemini':(g?.displayName||'-'));
      const store=env.accounts?.();
      const cap=env.capabilities?.()||{};
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const activeAcct=H?.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const mismatch=windowCredentialMismatch(store,capEmail);
      const liveGroups=env.account?.()?.groups||[];
      const quotaGroups=mismatch?[]:liveGroups.length?liveGroups:(activeAcct?.groups||[]);
      let minQuotaPct=null;
      const lowQuotaItems=[];
      const alertParts=[];
      for(const group of quotaGroups){
        const gLabel=groupShort(group);
        const gKey=H?.quotaGroupMeta?.(group)?.key||gLabel.toLowerCase();
        for(const b of group?.buckets||[]){
          if(b?.disabled)continue;
          const frac=readFrac(b);
          if(frac!=null){
            const pct=Math.round(frac*100);
            if(minQuotaPct==null||pct<minQuotaPct)minQuotaPct=pct;
            if(pct<25){
              const isWeekly=b?.window==='weekly'||/weekly/i.test(b?.bucketId||'');
              const winLbl=isWeekly?text('周','Weekly'):'5h';
              const tier=pct<10?'critical':'warning';
              lowQuotaItems.push({pct,text:`${gLabel} ${winLbl} ${pct}%`});
              alertParts.push(`${gKey}:${isWeekly?'weekly':'5h'}:${tier}`);
            }
          }
        }
      }
      lowQuotaItems.sort((a,b)=>a.pct-b.pct);
      const ps=env.proxyStatus?.()||null;
      const proxyPending=Boolean(ps?.mismatch||(ps&&ps.reason&&ps.reason!=='active'&&ps.reason!=='disabled'));
      if(proxyPending)alertParts.push(`proxy:${ps?.reason||'pending'}`);
      const upd=env.updateNotice?.()||null;
      const updChannelMatch=!upd?.channel||upd.channel===(opts.updateChannel==='beta'?'beta':'stable');
      const updateReady=Boolean(upd?.status==='available'&&updChannelMatch&&upd.version&&upd.version!==upd.dismissedVersion);
      const alertTone=(minQuotaPct!=null&&minQuotaPct<10)?'critical':((minQuotaPct!=null&&minQuotaPct<25)||proxyPending)?'warning':'';
      const triggerBadgeTone=alertTone||(updateReady?'info':'');
      const acctScope=activeAcct?.id==='live-current'?activeAcct.email.trim().toLowerCase():(activeAcct?.id||capEmail||'active');
      const alertKey=alertParts.length?`${acctScope}|${[...new Set(alertParts)].sort().join('|')}`:'';
      R.useEffect(()=>{if(!alertKey&&quickBadgeAck)setQuickBadgeAck('');},[alertKey]);
      const badgeSuppressed=quickBadgeMuted||Boolean(alertKey&&quickBadgeAck===alertKey);
      const quickActive=Boolean(opts.enabled&&opts.titlebarQuickPanel);
      const showBadgeDot=Boolean(quickActive&&((alertTone&&!badgeSuppressed)||(updateReady&&!quickBadgeMuted)));
      const showAlertCallout=Boolean(quickActive&&alertTone&&!badgeSuppressed&&!open);
      const syncPopoverWidth=(rectArg,vwArg)=>{
        let rect=rectArg,vw=vwArg;
        if(!rect){
          const el=anchorBox.el;
          if(!el||el.isConnected===false)return;
          rect=el.getBoundingClientRect?.();
          if(!rect||(!rect.width&&!rect.height))return;
          vw=globalThis.innerWidth||document?.documentElement?.clientWidth||1280;
        }
        const leftAvail=Math.round(rect.right-12);
        const rightAvail=Math.round(vw-rect.left-12);
        const sideAvail=rect.right>=vw*0.5?leftAvail:Math.max(leftAvail,rightAvail);
        const maxPopW=Math.max(180,Math.min(Math.max(180,vw-24),sideAvail));
        setPopoverWidth(`${maxPopW}px`);
      };
      const usePositionEffect=typeof R.useLayoutEffect==='function'?R.useLayoutEffect:R.useEffect;
      usePositionEffect(()=>{
        const measurePopover=Boolean(quickActive&&open);
        if(!showAlertCallout)setCalloutPos(null);
        if(!showAlertCallout&&!measurePopover)return;
        let ro=null;
        let observedAnchor=null;
        let observedBar=null;
        let settleRaf1=0;
        let settleRaf2=0;
        function bindObservers(){
          if(typeof globalThis.ResizeObserver!=='function')return;
          const el=anchorBox.el;
          const bar=el?.closest?.('[class*="justify-between"]')||el?.closest?.('[data-testid="pane-titlebar-toolbar"]')||el?.parentElement?.parentElement||null;
          if(ro&&el===observedAnchor&&bar===observedBar)return;
          ro?.disconnect?.();
          ro=new globalThis.ResizeObserver(measure);
          observedAnchor=el;
          observedBar=bar;
          if(el)ro.observe(el);
          if(bar&&bar!==el)ro.observe(bar);
          if(document?.body)ro.observe(document.body);
        }
        function measure(){
          if(document?.hidden)return;
          bindObservers();
          const el=anchorBox.el;
          if(!el||el.isConnected===false)return;
          const rect=el.getBoundingClientRect?.();
          if(!rect||(!rect.width&&!rect.height))return;
          const vw=globalThis.innerWidth||document?.documentElement?.clientWidth||1280;
          if(measurePopover)syncPopoverWidth(rect,vw);
          if(!showAlertCallout)return;
          const cardW=Math.min(276,Math.max(180,vw-24));
          const toolbarEl=el.closest?.('[data-testid="pane-titlebar-toolbar"]')||null;
          let groupRight=rect.right;
          if(toolbarEl&&typeof toolbarEl.querySelectorAll==='function'){
            for(const b of toolbarEl.querySelectorAll('button')){
              const br=b?.getBoundingClientRect?.();
              if(br&&br.width>0&&br.right>groupRight&&br.right-rect.left<360)groupRight=br.right;
            }
          }else{
            const groupEl=el.parentElement?.parentElement||el.parentElement;
            const groupRect=groupEl?.getBoundingClientRect?.();
            if(groupRect&&groupRect.width>0&&groupRect.width<320&&groupRect.right>groupRight)groupRight=groupRect.right;
          }
          const cardRight=Math.min(vw-12,Math.max(rect.right,groupRight));
          const right=Math.max(12,Math.round(vw-cardRight));
          const btnCenter=rect.left+rect.width/2;
          const caretRight=Math.max(16,Math.min(cardW-16,Math.round(cardRight-btnCenter)));
          const top=Math.round(rect.bottom+10);
          setCalloutPos(prev=>prev&&prev.top===top&&prev.right===right&&prev.caretRight===caretRight?prev:{top,right,caretRight,settled:Boolean(prev?.settled)});
        }
        measure();
        const rafId=typeof globalThis.requestAnimationFrame==='function'?globalThis.requestAnimationFrame(measure):0;
        if(showAlertCallout&&typeof globalThis.requestAnimationFrame==='function'){
          settleRaf1=globalThis.requestAnimationFrame(()=>{
            settleRaf2=globalThis.requestAnimationFrame(()=>{
              setCalloutPos(prev=>prev&&!prev.settled?{...prev,settled:true}:prev);
            });
          });
        }
        const timerId=setTimeout(measure,180);
        timerId?.unref?.();
        let pollId=0;
        const syncPoll=()=>{
          const wantPoll=Boolean(showAlertCallout&&!document?.hidden&&typeof globalThis.window?.addEventListener==='function');
          if(wantPoll&&!pollId){
            pollId=setInterval(measure,250);
            pollId?.unref?.();
          }else if(!wantPoll&&pollId){
            clearInterval(pollId);
            pollId=0;
          }
        };
        const onVisibility=()=>{
          syncPoll();
          if(!document?.hidden)measure();
        };
        syncPoll();
        document?.addEventListener?.('visibilitychange',onVisibility);
        globalThis.window?.addEventListener?.('resize',measure);
        return()=>{
          if(rafId&&typeof globalThis.cancelAnimationFrame==='function')globalThis.cancelAnimationFrame(rafId);
          if(settleRaf1&&typeof globalThis.cancelAnimationFrame==='function')globalThis.cancelAnimationFrame(settleRaf1);
          if(settleRaf2&&typeof globalThis.cancelAnimationFrame==='function')globalThis.cancelAnimationFrame(settleRaf2);
          clearTimeout(timerId);
          if(pollId)clearInterval(pollId);
          ro?.disconnect?.();
          document?.removeEventListener?.('visibilitychange',onVisibility);
          globalThis.window?.removeEventListener?.('resize',measure);
        };
      },[showAlertCallout,quickActive,open]);
      if(!opts.enabled||!opts.titlebarQuickPanel)return null;
      const badgeReasons=[];
      for(const item of lowQuotaItems){
        const tone=item.pct<10?'critical':'warning';
        const prefix=item.pct<10?text('额度告急：','Critical quota: '):text('低额度：','Low quota: ');
        badgeReasons.push({tone,text:`${prefix}${item.text}`});
      }
      if(proxyPending){
        const proxyReason=ps?.reason==='needs-disable'
          ?text('独立代理已关闭，需重启恢复直连','Proxy disabled. Relaunch to connect directly.')
          :ps?.reason==='config-changed'
            ?text('独立代理配置已修改，需重启生效','Proxy config changed, relaunch to apply')
            :text('独立代理待重启生效','Proxy pending relaunch');
        badgeReasons.push({tone:'warning',text:proxyReason});
      }
      if(updateReady){
        badgeReasons.push({tone:'info',text:text(`发现新版本 v${upd.version}`,`Update v${upd.version} available`)});
      }
      const triggerAriaLabel=badgeReasons.length
        ?(String(opts.language||'').startsWith('zh-')?`${triggerLabel}（${badgeReasons.map(r=>r.text).join('；')}）`:`${triggerLabel} (${badgeReasons.map(r=>r.text).join('; ')})`)
        :triggerLabel;
      const triggerTooltipContent=badgeReasons.length
        ?h('div',{className:'pt-qp-tip','data-testid':'agy-quick-trigger-tooltip'},
          h('div',{className:'pt-qp-tip-title'},triggerLabel),
          ...badgeReasons.map((r,idx)=>h('div',{key:idx,className:'pt-qp-tip-row','data-tone':r.tone},
            h('span',{className:'pt-qp-tip-dot','data-tone':r.tone,'aria-hidden':true}),
            h('span',null,r.text))))
        :triggerLabel;
      const commitDismiss=kind=>{
        setExitingAlert('');
        if(kind==='mute')setQuickBadgeMuted(true);
        else setQuickBadgeAck(alertKey);
      };
      const flushExit=()=>{
        if(!exitTimerBox.id)return;
        clearTimeout(exitTimerBox.id);
        exitTimerBox.id=0;
        const pendingKind=exitTimerBox.kind;
        exitTimerBox.kind='';
        if(pendingKind)commitDismiss(pendingKind);
      };
      const dismissAlert=kind=>{
        if(exitingAlert)return;
        const reduced=typeof globalThis.window?.matchMedia==='function'&&globalThis.window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(!reduced&&anchorBox.el?.isConnected&&typeof globalThis.requestAnimationFrame==='function'){
          setExitingAlert(kind);
          exitTimerBox.kind=kind;
          exitTimerBox.id=setTimeout(()=>{
            exitTimerBox.id=0;
            exitTimerBox.kind='';
            commitDismiss(kind);
          },150);
          exitTimerBox.id?.unref?.();
        }else{
          commitDismiss(kind);
        }
      };
      const handleOpenChange=(next,details)=>{
        if(!next){
          const target=details?.event?.target;
          const insideMenu=Boolean(target?.closest?.('[role="menu"],[role="menuitem"],[role="menuitemradio"],[role="listbox"],[role="option"]'));
          const hasNestedOverlay=activeModalCount>0||insideMenu||Boolean(typeof document?.querySelector==='function'&&document.querySelector('[data-testid="agy-account-switch-dialog"],[data-testid="agy-add-account-dialog"],[data-testid="agy-multi-account-risk-dialog"],[data-testid="agy-date-range-popup"],[data-testid="agy-font-picker"],[data-testid="agy-ai-provider-modal"],[data-testid^="agy-model-assign-picker"],[data-testid="agy-external-target-picker"],[data-testid="agy-external-permission-popover"]'));
          if(hasNestedOverlay){details?.cancel?.();return;}
        }
        if(next){
          if(exitTimerBox.closeId){clearTimeout(exitTimerBox.closeId);exitTimerBox.closeId=0;}
          if(exitTimerBox.id)flushExit();
          syncPopoverWidth();
          setContentMounted(true);
        }else if(open||contentMounted){
          if(exitTimerBox.closeId)clearTimeout(exitTimerBox.closeId);
          exitTimerBox.closeId=setTimeout(()=>{exitTimerBox.closeId=0;setContentMounted(false);},220);
          exitTimerBox.closeId?.unref?.();
        }
        setOpen(next);
        if(next){
          const nowMs=Date.now();
          const curSince=env.dashboard?.()?.windowSinceMs||0;
          if(!env.dashboard?.()||desiredSinceMs<curSince||nowMs-loadMeta.at>30000){
            loadMeta.at=nowMs;
            void Promise.resolve(loadQuickDashboard(false)).catch(()=>{});
          }
          if(opts.multiAccount&&!env.accounts?.())void Promise.resolve(env.loadAccounts?.()).catch(()=>{});
          void Promise.resolve(env.loadProxyStatus?.()).catch(()=>{});
        }
      };
      const doRefresh=async()=>{
        if(refreshing)return;
        setRefreshing(true);
        loadMeta.at=Date.now();
        try{
          await Promise.all([
            Promise.resolve(loadQuickDashboard(true)).catch(()=>{}),
            opts.multiAccount?Promise.resolve(env.loadAccounts?.()).catch(()=>{}):Promise.resolve(),
            Promise.resolve(env.loadProxyStatus?.()).catch(()=>{})
          ]);
        }finally{setRefreshing(false);}
      };
      const openFull=()=>{if(exitTimerBox.closeId){clearTimeout(exitTimerBox.closeId);exitTimerBox.closeId=0;}setContentMounted(false);setOpen(false);env.openManagementTab?.(tab);};
      const tabItems=[
        ['overview',text('概览','Overview')],
        ['requests',text('请求事件','Requests')],
        ['errors',text('错误事件','Errors')],
        ['quota',opts.multiAccount?text('账号与额度','Accounts & Quota'):text('额度','Quota')],
        ['pricing',text('价格','Pricing')],
        ['settings',text('设置','Settings')]
      ];
      const renderContent=()=>{
        const dashboard=env.dashboard?.()||null;
        const body=tab==='overview'?h(Overview,{dashboard,viewState:overviewState,onViewStateChange:setOverviewState,onDrillDown:handleQuickDrillDown})
          :tab==='requests'?h(EventTable,{key:drillFilter?.tab==='requests'&&drillFilter?.seq?`qp-requests:${drillFilter.seq}`:'qp-requests',dashboard,initialFilter:drillFilter?.tab==='requests'?drillFilter:null})
          :tab==='errors'?h(EventTable,{key:drillFilter?.tab==='errors'&&drillFilter?.seq?`qp-errors:${drillFilter.seq}`:'qp-errors',dashboard,errors:true,initialFilter:drillFilter?.tab==='errors'?drillFilter:null})
          :tab==='quota'?h(Quotas)
          :tab==='pricing'?h(Pricing,{dashboard})
          :h(Settings);
        return h('div',{ref:setResponsivePane,className:'pt-qp','data-agy-powertools-root':'quick-popover'},
          h('div',{className:'pt-qp-head'},
            h('div',{className:'pt-qp-brand'},
              icon('tune',16,{style:{flexShrink:0,color:'var(--primary)'}}),
              h('span',{className:'pt-qp-title'},'Powertools')),
            h('nav',{ref:quickIndicator,className:'pt-qp-tabs','aria-label':triggerLabel,'data-testid':'agy-quick-tabs'},
              ...tabItems.map(([key,label],index)=>h('button',{
                key,type:'button',className:'pt-qp-tab','aria-current':tab===key?'page':undefined,'data-testid':`agy-quick-tab-${key}`,
                onClick:()=>setTab(key),
                onKeyDown:event=>navigateTabs(event,index,tabItems,setTab)
              },label))),
            h('div',{className:'pt-qp-actions'},
              h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7 rounded-md',disabled:refreshing,tooltip:t('刷新数据'),'aria-label':t('刷新数据'),'data-testid':'agy-quick-refresh',onClick:()=>{void doRefresh();}},
                icon('refresh',15,{className:refreshing?'pt-refresh-icon animate-spin':'pt-refresh-icon'})),
              h(RestartButton,{className:'h-7 w-7 rounded-md',iconSize:15,testId:'agy-quick-restart'}),
              h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7 rounded-md',tooltip:text('打开完整页','Open full page'),'aria-label':text('打开完整页','Open full page'),'data-testid':'agy-quick-open-full',onClick:openFull},
                icon('open_in_new',14)))),
          h('div',{ref:quickBody,className:'pt-qp-scroll','data-testid':'agy-quick-body'},body));
      };
      const triggerButton=h(Uy,{
        variant:'ghost',size:'icon',type:'button',className:'h-7 w-7 rounded-lg pt-qp-trigger',
        'data-tooltip-id':triggerTipId,'aria-label':triggerAriaLabel,'aria-expanded':open,
        'data-testid':'agy-titlebar-quick-trigger',
        onClick:typeof HC==='function'?undefined:()=>handleOpenChange(!open)
      },icon('tune',16),showBadgeDot&&h('span',{className:'pt-qp-trigger-dot','data-tone':triggerBadgeTone,'data-state':exitingAlert?'exiting':undefined,'data-testid':'agy-quick-trigger-badge','aria-hidden':true}));
      const alertCalloutNode=showAlertCallout&&h('div',{
        role:'status',
        className:'pt-qp-alert-callout',
        'data-tone':triggerBadgeTone,
        'data-state':exitingAlert?'exiting':'open',
        'data-ready':calloutPos?.settled?'true':undefined,
        'data-testid':'agy-quick-alert-callout',
        style:{top:calloutPos?.top??72,right:calloutPos?.right??12,'--pt-caret-r':`${calloutPos?.caretRight??24}px`}
      },
        calloutPos?.caretRight!=null&&h('span',{className:'pt-qp-alert-caret','aria-hidden':true,style:{right:calloutPos.caretRight}}),
        h('div',{className:'pt-qp-alert-head'},
          h('span',{className:'pt-qp-tip-dot','data-tone':triggerBadgeTone,'aria-hidden':true}),
          h('span',null,text('Powertools 状态提醒','Powertools status alert'))),
        h('div',{className:'pt-qp-alert-list'},
          ...badgeReasons.map((r,idx)=>h('div',{key:idx,className:'pt-qp-tip-row','data-tone':r.tone},
            h('span',{className:'pt-qp-tip-dot','data-tone':r.tone,'aria-hidden':true}),
            h('span',null,r.text)))),
        h('div',{className:'pt-qp-alert-actions'},
          h(Uy,{variant:'ghost',size:'sm',type:'button',disabled:Boolean(exitingAlert),'data-testid':'agy-quick-alert-mute',onClick:()=>{dismissAlert('mute');}},text('不再提醒','Don\'t remind me')),
          h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:Boolean(exitingAlert),'data-testid':'agy-quick-alert-ack',onClick:()=>{dismissAlert('ack');}},text('我知道了','Got it'))));
      const alertCallout=alertCalloutNode&&(typeof globalThis.ReactDOM?.createPortal==='function'&&document?.body?globalThis.ReactDOM.createPortal(alertCalloutNode,document.body):alertCalloutNode);
      const popoverStyle={'--pt-qp-max-w':popoverWidth||undefined};
      return h('span',{ref:el=>{anchorBox.el=el;},style:{position:'relative',display:'inline-flex',alignItems:'center'}},
        typeof HC==='function'
          ?h(HC,{open,onOpenChange:handleOpenChange,placement:'bottom-end',disableMobileSheet:true},
            h(IC,{asChild:true},triggerButton),
            h(JC,{className:'pt-qp-pop pt-popover-card','data-testid':'agy-quick-popover','aria-label':triggerLabel,role:'dialog',style:popoverStyle},(open||contentMounted)?renderContent():null))
          :h('div',{style:{position:'relative',display:'inline-flex',alignItems:'center'}},
            triggerButton,
            open&&h('div',{className:'pt-qp-pop pt-popover-card','data-testid':'agy-quick-popover',role:'dialog','aria-label':triggerLabel,style:{...popoverStyle,position:'absolute',top:'100%',right:0,marginTop:6,zIndex:50,border:'1px solid var(--border)',borderRadius:12,background:'var(--card)',boxShadow:'0 10px 28px rgba(0,0,0,.18)'}},renderContent())),
        alertCallout,
        h(Sy,{id:triggerTipId,place:'bottom'},triggerTooltipContent));
    }
    function Sidebar({source,container}={}){
      useData();
      const opts=env.options?.()||{};
      const upd=env.updateNotice?.()||null;
      const updChannelMatch=!upd?.channel||upd.channel===(opts.updateChannel==='beta'?'beta':'stable');
      const hasUpdate=Boolean(opts.enabled!==false&&upd?.status==='available'&&updChannelMatch&&upd.version&&upd.version!==upd.dismissedVersion);
      const linkRef=R.useRef(null);
      const [navMetrics,setNavMetrics]=R.useState(null);
      (R.useLayoutEffect||R.useEffect)(()=>{
        let disposed=false, anchor;
        const findAnchor=()=>{
          if(source?.isConnected&&source.matches?.('a[href]'))return source;
          return container?.querySelector?.('a[href="/customizations"],a[href="/automations"]')
            ||container?.querySelector?.('a[href]:not([href="/powertools"])');
        };
        const measure=()=>{
          const link=linkRef.current;
          if(disposed||!link?.isConnected||!anchor?.isConnected)return;
          const linkRect=link.getBoundingClientRect(),anchorRect=anchor.getBoundingClientRect();
          if(linkRect.width<=0||anchorRect.width<=0)return;
          const style=getComputedStyle(anchor);
          const nativeIcon=anchor.querySelector('svg,[role="img"],i,span[class*="material"]');
          const iconRect=nativeIcon?.getBoundingClientRect();
          let labelLeft=NaN;
          const walker=document.createTreeWalker(anchor,NodeFilter.SHOW_TEXT);
          for(let node=walker.nextNode();node;node=walker.nextNode()){
            if(nativeIcon?.contains(node)||!node.nodeValue?.trim())continue;
            const range=document.createRange();range.selectNodeContents(node);
            const rect=range.getBoundingClientRect();
            if(rect.width>0){labelLeft=rect.left;break;}
          }
          const hasIcon=iconRect&&iconRect.width>=10&&iconRect.width<=28;
          const textGap=hasIcon?labelLeft-iconRect.right:NaN;
          const next={
            paddingLeft:hasIcon?Math.max(0,iconRect.left-linkRect.left):parseFloat(style.paddingLeft)||8,
            iconWidth:hasIcon?iconRect.width:16,
            iconSize:hasIcon&&iconRect.height>=12&&iconRect.height<=24?Math.round(iconRect.height):16,
            gap:textGap>=-1&&textGap<=28?Math.max(0,textGap):parseFloat(style.columnGap)||6,
            height:anchorRect.height,fontSize:style.fontSize,lineHeight:style.lineHeight
          };
          setNavMetrics(prev=>prev&&Object.keys(next).every(key=>prev[key]===next[key])?prev:next);
        };
        const resize=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
        const syncAnchor=()=>{
          const next=findAnchor();
          if(next===anchor)return;
          if(anchor&&anchor!==container)resize?.unobserve(anchor);
          anchor=next;
          if(anchor&&anchor!==container)resize?.observe(anchor);
          if(anchor)measure();else setNavMetrics(null);
        };
        if(container)resize?.observe(container);
        syncAnchor();
        const mutations=container&&typeof MutationObserver==='function'?new MutationObserver(syncAnchor):null;
        mutations?.observe(container,{childList:true,subtree:true});
        const frame=requestAnimationFrame(measure);
        window.addEventListener('resize',measure);
        document.fonts?.ready?.then(measure,()=>{});
        return()=>{
          disposed=true;
          cancelAnimationFrame(frame);
          window.removeEventListener('resize',measure);
          mutations?.disconnect();
          resize?.disconnect();
        };
      },[source,container,opts.language,opts.compact,opts.customFont]);
      const linkStyle=navMetrics?{paddingLeft:navMetrics.paddingLeft,gap:navMetrics.gap,height:navMetrics.height,fontSize:navMetrics.fontSize,lineHeight:navMetrics.lineHeight}:undefined;
      const iconStyle=navMetrics?{width:navMetrics.iconWidth}:undefined;
      const jumpToUpdate=event=>{
        event.preventDefault?.();
        event.stopPropagation?.();
        if(typeof env.openUpdateSettings==='function')env.openUpdateSettings();
        else env.openManagementTab?.('settings');
      };
      return h('a',{ref:linkRef,style:linkStyle,href:'/powertools','data-testid':'agy-management-trigger','aria-current':location.pathname==='/powertools'?'page':undefined,className:`flex w-full items-center justify-start h-8 min-w-0 gap-1.5 px-2 py-1 rounded-lg text-secondary-foreground hover:bg-sidebar-muted transition-colors duration-150 ${location.pathname==='/powertools'?'bg-sidebar-muted text-foreground font-medium':''}`,onClick:event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&event.button===0){event.preventDefault();void env.adapter.router().navigate({to:'/powertools'});}}},h('span',{className:'inline-flex shrink-0 items-center justify-center',style:iconStyle},icon('tune',navMetrics?.iconSize||16)),h('span',{className:'truncate'},'Powertools'),hasUpdate&&h('span',{role:'button',tabIndex:0,className:'pt-sidebar-update-pill','data-testid':'agy-sidebar-update-badge','data-pt-tip':text(`发现新版本 v${upd.version}，点击前往更新`,`Update v${upd.version} available. Click to open updates.`),onClick:jumpToUpdate,onKeyDown:event=>{if(event.key==='Enter'||event.key===' ')jumpToUpdate(event);}},text('新版','New')));
    }
    return{Page,Overview,EventTable,Sidebar,AccountSwitcher,PreviousAccountRecovery,QuickPopover,Quotas,Pricing,Settings,Progress,ProgressOrb,resolveProgressOrbMode,OverviewQuota,OverviewExternalWorkers,SubagentWorkspaceView,AuxSubagentTab,DockedSubagentPane,NativeSubagentMarkdown,NativeMarkdownBoundary,Outline,About,dispose(){externalStatusByScope.clear();externalClearStateByScope.clear();externalDetailCache.clear();externalDetailReqSeq.clear();externalClearHistory.length=0;externalStatusListeners.clear();style.remove();}};
  };
})();
