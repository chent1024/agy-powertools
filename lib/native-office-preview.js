(() => {
  if (globalThis.__agyOfficePreview) return;

  const R = globalThis.React;
  const ReactDOM = globalThis.ReactDOM;
  const hasReact = Boolean(R && ReactDOM?.createRoot);
  const h = hasReact ? R.createElement : null;

  const OFFICE_EXT_RE = /\.(?:xlsx|csv|tsv|docx)(?:$|[?#])/i;
  const HIDE_MENU_ITEMS = new Set(['Copy Content', '复制内容', '複製內容']);

  function colLetters(index) {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out || 'A';
  }

  function formatBytes(n) {
    const size = Number(n) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  function encodePathSegments(segments) {
    return segments.map(seg => encodeURIComponent(seg)).join('/');
  }

  /**
   * 跨平台规范化原生标签页 data-tab-id（去掉 file__ 前缀后）为标准 file:// URI。
   */
  function normalizeTabFileUri(raw) {
    let input = String(raw || '').trim();
    if (!input) return '';

    for (let i = 0; i < 2 && !/^(?:file:|\/|\\|[a-zA-Z]:)/.test(input); i++) {
      if (!/%[0-9a-fA-F]{2}/.test(input)) break;
      try {
        const decoded = decodeURIComponent(input);
        if (decoded === input) break;
        input = decoded;
      } catch {
        break;
      }
    }

    if (/^file:/i.test(input)) {
      let normalized = input;
      if (/^file:\/{1,2}(?:[a-zA-Z]:|[a-zA-Z]%3A)/i.test(normalized)) {
        normalized = normalized.replace(/^file:\/{1,2}/i, 'file:///');
      } else if (/^file:[^/]/i.test(normalized)) {
        normalized = normalized.replace(/^file:/i, 'file:///');
      }
      try {
        const parsed = new URL(normalized);
        if (parsed.protocol === 'file:') {
          const segments = parsed.pathname.split('/').map(segment => decodeURIComponent(segment));
          const drive = !parsed.hostname && /^[a-z]:$/i.test(segments[1] || '') ? segments[1].toUpperCase() : '';
          parsed.pathname = segments.map((segment, index) => index === 1 && drive ? drive : encodeURIComponent(segment)).join('/');
          parsed.search = '';
          parsed.hash = '';
          return parsed.href;
        }
      } catch {}
    }

    // Windows UNC 路径：\\server\share\dir\file.xlsx
    if (/^\\\\[^\\]+\\/.test(input)) {
      const trimmed = input.replace(/^\\+/, '');
      const parts = trimmed.split(/[\\/]+/).filter(Boolean);
      if (parts.length >= 2) {
        const [host, ...rest] = parts;
        return `file://${host}/${encodePathSegments(rest)}`;
      }
    }

    // Windows 盘符路径：C:\dir\file.xlsx 或 C:/dir/file.xlsx
    if (/^[a-zA-Z]:[\\/]/.test(input)) {
      const slashPath = input.replace(/\\/g, '/');
      const drive = slashPath.slice(0, 2);
      const rest = slashPath.slice(3).split('/').filter(Boolean);
      return `file:///${drive}/${encodePathSegments(rest)}`;
    }

    // POSIX 绝对路径：/Users/name/dir/file.xlsx
    if (input.startsWith('/')) {
      const rest = input.replace(/^\/+/, '').split('/').filter(Boolean);
      return `file:///${encodePathSegments(rest)}`;
    }

    return '';
  }

  function toCacheKey(fileUri) {
    const uri = String(fileUri || '').trim();
    if (!uri) return '';
    if (/^file:\/\/(?:\/[a-zA-Z]:\/|[^/]+\/)/i.test(uri)) return uri.toLowerCase();
    return uri;
  }

  function extractNameFromUri(fileUri) {
    const tail = String(fileUri || '').split('/').pop()?.split('#')[0]?.split('?')[0] || '';
    try {
      return decodeURIComponent(tail);
    } catch {
      return tail;
    }
  }

  function base64ToUint8Array(base64) {
    const bin = atob(base64 || '');
    const len = bin.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  async function readChunkedBinary(request, method, params, size, isCurrent) {
    if (!Number.isSafeInteger(size) || size < 0 || size > 32 * 1024 * 1024) throw new Error('Invalid preview size');
    const merged = new Uint8Array(size);
    let offset = 0;
    while (offset < size) {
      if (!isCurrent()) return null;
      const res = await request(method, { ...params, offset, length: 512 * 1024 });
      if (!isCurrent()) return null;
      if (res?.error) throw new Error('Unable to read preview');
      const bytes = base64ToUint8Array(res?.chunkBase64 || '');
      const next = offset + bytes.length;
      if (res?.offset !== offset || res.totalBytes !== size || res.nextOffset !== next || next > size || next === offset) {
        throw new Error('Invalid preview chunk');
      }
      merged.set(bytes, offset);
      offset = next;
    }
    return merged;
  }



  function parseCssColorLuminance(raw) {
    const v = String(raw || '').trim();
    if (!v) return null;
    if (v.startsWith('#')) {
      const hex = v.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      }
    }
    const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
    if (m) {
      return (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
    }
    return null;
  }

  function detectHostDarkTheme() {
    const root = document.documentElement;
    if (!root) return false;
    if (root.classList?.contains('dark') || root.dataset?.theme === 'dark') return true;
    if (root.classList?.contains('light') || root.dataset?.theme === 'light') return false;
    try {
      const bg = getComputedStyle(root).getPropertyValue('--background') || getComputedStyle(document.body).backgroundColor;
      const lum = parseCssColorLuminance(bg);
      if (lum !== null) return lum < 0.45;
    } catch {}
    return Boolean(globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  }

  function useHostDarkTheme() {
    const [dark, setDark] = R.useState(detectHostDarkTheme);
    R.useEffect(() => {
      const sync = () => setDark(detectHostDarkTheme());
      const observer = typeof MutationObserver === 'function' ? new MutationObserver(sync) : null;
      if (observer && document.documentElement) {
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class', 'style', 'data-theme', 'data-color-mode']
        });
      }
      const mq = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
      mq?.addEventListener?.('change', sync);
      return () => {
        observer?.disconnect();
        mq?.removeEventListener?.('change', sync);
      };
    }, []);
    return dark;
  }

  // 全部使用统一 1.6px 描边内联线性 SVG，彻底避免宿主机图标字体子集缺失渲染英文乱码
  const SVG_PATHS = {
    doc: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm6 0v5h5M9 13h6M9 17h4',
    watch: 'M20.5 11a8.5 8.5 0 0 1-14.5 6M3.5 13a8.5 8.5 0 0 1 14.5-6M18 3v4h-4M6 21v-4h4',
    refresh: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M20 4v4.5h-4.5',
    open_external: 'M14 4h6v6M10 14L20 4M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H5l-2 7V7zm2 3h16l-2 9H3l2-9z',
    attach: 'M16.5 6.5l-7.78 7.78a2.5 2.5 0 0 0 3.54 3.54l8.48-8.48a4 4 0 0 0-5.66-5.66L6.6 12.16a5.5 5.5 0 0 0 7.78 7.78l6.36-6.36',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm10 17l-4.35-4.35',
    outline: 'M4 7h11M4 12h11M4 17h11M19 7h1M19 12h1M19 17h1',
    minus: 'M5 12h14',
    plus: 'M12 5v14M5 12h14',
    close: 'M6 6l12 12M18 6L6 18',
    prev: 'M15 6l-6 6 6 6',
    next: 'M9 6l6 6-6 6'
  };

  function OpIcon({ name, size = 15, className = '' }) {
    const d = SVG_PATHS[name] || SVG_PATHS.doc;
    return h('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      style: { flexShrink: 0, display: 'block' },
      className: className || undefined,
      'aria-hidden': true
    }, h('path', { d }));
  }

  const RIGHT_PANE_SELECTOR = '.relative.flex-1.flex.min-w-0.h-full';

  function findRightPane() {
    const panes = Array.from(document.querySelectorAll(RIGHT_PANE_SELECTOR)).filter(pane =>
      Array.from(pane.querySelectorAll('button[data-tab-id]')).some(button => button.closest(RIGHT_PANE_SELECTOR) === pane)
    );
    return panes.length === 1 ? panes[0] : null;
  }

  function isActiveTabButton(button) {
    return button.getAttribute('aria-selected') === 'true' ||
      button.getAttribute('data-active') === 'true' ||
      button.classList.contains('bg-secondary');
  }

  function getOfficeTab(tabId) {
    if (!tabId?.startsWith('file__')) return null;
    const uri = normalizeTabFileUri(tabId.slice(6));
    if (!uri || !OFFICE_EXT_RE.test(uri)) return null;
    return { tabId, uri, cacheKey: JSON.stringify([tabId, toCacheKey(uri)]) };
  }

  function getActiveOfficeTab(rightPane) {
    if (!rightPane) return null;
    const buttons = Array.from(rightPane.querySelectorAll('button[data-tab-id]'));
    const signal = rightPane.getAttribute('data-active-tab-id') ||
      rightPane.querySelector('[data-active-tab-id]')?.getAttribute('data-active-tab-id');
    const active = buttons.filter(button => signal
      ? button.getAttribute('data-tab-id') === signal
      : isActiveTabButton(button));
    return active.length === 1 ? getOfficeTab(active[0].getAttribute('data-tab-id')) : null;
  }

  function findEditorBodyCell(rightPane) {
    const subbars = Array.from(rightPane?.querySelectorAll('[class*="group/file-row"]') || [])
      .filter(el => !el.closest('[data-agy-powertools-root]'));
    if (subbars.length !== 1) return null;
    const body = subbars[0].nextElementSibling;
    if (!body || body.closest('[data-agy-powertools-root]')) return null;
    const splitSelector = '[style*="container-type: size"]';
    const splits = (body.matches(splitSelector) ? [body] : Array.from(body.querySelectorAll(splitSelector)))
      .filter(el => !el.closest('[data-agy-powertools-root]'));
    if (splits.length === 0) return body;
    if (splits.length !== 1) return null;
    const cell = splits[0].firstElementChild;
    return cell && !cell.closest('[data-agy-powertools-root]') ? cell : null;
  }



  function injectStylesOnce() {
    if (!document?.head || document.getElementById?.('agy-office-preview-styles')?.isConnected) return;
    const style = document.createElement('style');
    style.id = 'agy-office-preview-styles';
    style.textContent = `
      .agy-op-rel-host {
        position: relative !important;
      }
      .agy-op-host {
        position: absolute;
        inset: 0;
        z-index: 20;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: var(--background);
        color: var(--foreground);
        container-type: inline-size;
        container-name: agy-office-pane;
      }
      .agy-op-slot {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        font-size: 12.5px;
        background: var(--background);
        color: var(--foreground);
      }
      .agy-op-slot[data-theme="dark"] { color-scheme: dark; }
      .agy-op-slot[data-theme="light"] { color-scheme: light; }
      .agy-op-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        height: 32px;
        padding: 0 8px;
        border-bottom: 1px solid var(--border);
        background: color-mix(in srgb, var(--background) 94%, transparent);
        flex-shrink: 0;
        min-width: 0;
      }
      .agy-op-bar-group {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
      }
      .agy-op-sep {
        width: 1px;
        height: 14px;
        background: var(--border);
        margin: 0 2px;
        flex-shrink: 0;
      }
      .agy-op-icon-btn {
        appearance: none;
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--muted-foreground);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
        outline: none;
        flex-shrink: 0;
        overflow: hidden;
      }
      .agy-op-icon-btn:hover:not(:disabled) {
        background: var(--secondary);
        color: var(--foreground);
      }
      .agy-op-icon-btn[data-active="true"] {
        background: color-mix(in srgb, var(--primary) 13%, transparent);
        border-color: color-mix(in srgb, var(--primary) 28%, transparent);
        color: var(--primary);
      }
      .agy-op-icon-btn:disabled { opacity: .38; cursor: default; }
      .agy-op-icon-btn:focus-visible, .agy-op-sheet-tab:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: -1px;
      }
      .agy-op-search {
        height: 24px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 0 6px;
        border-radius: 6px;
        background: var(--secondary);
        border: 1px solid color-mix(in srgb, var(--border) 72%, transparent);
        width: clamp(106px, 28cqi, 176px);
        min-width: 0;
      }
      .agy-op-search:focus-within { border-color: var(--primary); }
      .agy-op-search input {
        width: 100%;
        min-width: 0;
        border: 0;
        outline: none;
        background: transparent;
        color: var(--foreground);
        font: inherit;
        font-size: 11.5px;
      }
      .agy-op-badge {
        display: inline-flex;
        align-items: center;
        font-size: 11px;
        line-height: 16px;
        padding: 0 6px;
        border-radius: 9999px;
        background: var(--secondary);
        color: var(--muted-foreground);
        border: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 180px;
      }
      .agy-op-zoom-pill {
        display: inline-flex;
        align-items: center;
        height: 24px;
        border-radius: 6px;
        border: 1px solid color-mix(in srgb, var(--border) 72%, transparent);
        overflow: hidden;
        flex-shrink: 0;
      }
      .agy-op-zoom-pill button {
        appearance: none;
        width: 22px;
        height: 100%;
        padding: 0;
        border: 0;
        background: transparent;
        color: var(--muted-foreground);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .agy-op-zoom-pill button:hover { background: var(--secondary); color: var(--foreground); }
      .agy-op-zoom-text {
        appearance: none;
        border: 0;
        border-left: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
        border-right: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
        background: transparent;
        min-width: 42px;
        padding: 0 6px;
        height: 100%;
        font: inherit;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        text-align: center;
        color: var(--muted-foreground);
        cursor: pointer;
      }
      .agy-op-zoom-text:hover { color: var(--foreground); }
      .agy-op-body {
        flex: 1;
        min-height: 0;
        min-width: 0;
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: var(--background);
      }
      .agy-op-sheet-wrap {
        flex: 1;
        min-height: 0;
        overflow: auto;
      }
      .agy-op-table {
        border-collapse: collapse;
        width: max-content;
        min-width: 100%;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .agy-op-table th, .agy-op-table td {
        border: 1px solid color-mix(in srgb, var(--border) 64%, transparent);
        padding: 5px 9px;
        max-width: 340px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        vertical-align: middle;
      }
      .agy-op-table th {
        position: sticky;
        top: 0;
        z-index: 2;
        background: color-mix(in srgb, var(--secondary) 78%, var(--background));
        color: var(--muted-foreground);
        font-weight: var(--agy-fw-semibold, 600);
        text-align: center;
        user-select: none;
      }
      .agy-op-table td.row-num {
        position: sticky;
        left: 0;
        z-index: 1;
        background: color-mix(in srgb, var(--secondary) 78%, var(--background));
        color: var(--muted-foreground);
        text-align: right;
        width: 44px;
        min-width: 44px;
        user-select: none;
      }
      .agy-op-table th.corner { left: 0; z-index: 3; }
      .agy-op-table tbody tr.frozen-head td:not(.row-num) {
        background: color-mix(in srgb, var(--secondary) 48%, var(--background));
        font-weight: var(--agy-fw-semibold, 600);
      }
      .agy-op-table tbody tr:hover td:not(.row-num) {
        background: color-mix(in srgb, var(--foreground) 3.5%, transparent);
      }
      .agy-op-table td.num { text-align: right; }
      .agy-op-table td.sel {
        outline: 2px solid var(--primary);
        outline-offset: -2px;
        background: color-mix(in srgb, var(--primary) 10%, transparent) !important;
      }
      .agy-op-sheetbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        height: 30px;
        padding: 0 8px;
        border-top: 1px solid var(--border);
        background: color-mix(in srgb, var(--background) 96%, transparent);
        flex-shrink: 0;
        min-width: 0;
      }
      .agy-op-sheet-tabs {
        display: flex;
        align-items: stretch;
        flex: 1;
        min-width: 0;
        height: 100%;
        gap: 2px;
        overflow-x: auto;
        scrollbar-width: none;
        -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 14px), transparent);
        mask-image: linear-gradient(90deg, #000 calc(100% - 14px), transparent);
      }
      .agy-op-sheet-tabs::-webkit-scrollbar { display: none; }
      .agy-op-sheet-tab {
        appearance: none;
        height: 100%;
        padding: 0 10px;
        border: 0;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--muted-foreground);
        font: inherit;
        font-size: 11.5px;
        font-weight: var(--agy-fw-medium, 500);
        white-space: nowrap;
        cursor: pointer;
        flex-shrink: 0;
        transition: color 120ms ease, border-color 120ms ease, background-color 120ms ease;
      }
      .agy-op-sheet-tab:hover { color: var(--foreground); }
      .agy-op-sheet-tab[aria-selected="true"] {
        color: var(--foreground);
        border-bottom-color: var(--primary);
        font-weight: var(--agy-fw-semibold, 600);
      }
      .agy-op-docx-layout {
        position: relative;
        display: flex;
        flex: 1;
        min-height: 0;
        min-width: 0;
      }
      .agy-op-docx-outline {
        width: 196px;
        border-right: 1px solid var(--border);
        padding: 8px;
        overflow-y: auto;
        flex-shrink: 0;
        background: var(--background);
      }
      .agy-op-docx-outline-item {
        appearance: none;
        display: block;
        width: 100%;
        padding: 5px 8px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--muted-foreground);
        font: inherit;
        font-size: 11.5px;
        text-align: left;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
      }
      .agy-op-docx-outline-item:hover {
        background: var(--secondary);
        color: var(--foreground);
      }
      .agy-op-docx-scroll {
        flex: 1;
        min-width: 0;
        overflow: auto;
        padding: 16px;
        background: color-mix(in srgb, var(--secondary) 28%, var(--background));
      }
      .agy-op-docx-scroll .agy-docx-wrapper {
        background: transparent !important;
        padding: 0 !important;
        align-items: center;
      }
      .agy-op-docx-scroll section.agy-docx {
        background: #ffffff !important;
        color: #1f2328;
        color-scheme: light;
        width: min(100%, 820px) !important;
        max-width: 100% !important;
        min-height: auto !important;
        margin: 0 auto 20px !important;
        padding: clamp(18px, 4.5cqi, 48px) clamp(16px, 5cqi, 54px) !important;
        box-shadow: 0 2px 14px rgba(0, 0, 0, 0.16) !important;
        border-radius: 6px;
        overflow-x: auto !important;
        overflow-y: visible !important;
        hyphens: none;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Segoe UI", Roboto, sans-serif;
        line-height: 1.6;
      }
      .agy-op-docx-scroll section.agy-docx:last-child {
        margin-bottom: 0 !important;
      }
      .agy-op-docx-scroll section.agy-docx table {
        max-width: 100% !important;
        width: 100% !important;
        table-layout: auto !important;
      }
      .agy-op-docx-scroll section.agy-docx col {
        width: auto !important;
      }
      .agy-op-docx-scroll section.agy-docx td,
      .agy-op-docx-scroll section.agy-docx th,
      .agy-op-docx-scroll section.agy-docx p {
        overflow-wrap: break-word;
        word-break: break-word;
      }
      .agy-op-docx-scroll section.agy-docx img,
      .agy-op-docx-scroll section.agy-docx svg {
        max-width: 100% !important;
        height: auto !important;
      }
      @container agy-office-pane (max-width: 340px) {
        .agy-op-bar { padding: 0 6px; gap: 4px; }
        .agy-op-sep, .agy-op-cell-hint { display: none !important; }
      }
      @container agy-office-pane (max-width: 520px) {
        .agy-op-docx-outline {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          z-index: 12;
          box-shadow: 4px 0 18px rgba(0, 0, 0, 0.24);
        }
        .agy-op-docx-scroll { padding: 10px; }
      }
    `;
    document.head.appendChild(style);
  }

  function OfficePreviewView({ initialUri, getCtx, lifecycle }) {
    const cleanName = extractNameFromUri(initialUri) || getCtx()?.text?.('Office 文档', 'Office document') || 'Office 文档';
    const ext = (cleanName.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
    const isSpreadsheet = ['xlsx', 'csv', 'tsv'].includes(ext);

    const ctx = getCtx();
    const tr = (zh, en) => (typeof ctx?.text === 'function' ? ctx.text(zh, en) : zh);

    const hostDark = useHostDarkTheme();
    const [loading, setLoading] = R.useState(true);
    const [errorMsg, setErrorMsg] = R.useState('');
    const [fileMeta, setFileMeta] = R.useState({ name: cleanName, size: 0, mtimeMs: 0, path: '' });
    const [autoWatch, setAutoWatch] = R.useState(true);
    const [reloadTick, setReloadTick] = R.useState(0);

    const [sheetIndex, setSheetIndex] = R.useState(0);
    const [rowOffset, setRowOffset] = R.useState(0);
    const [query, setQuery] = R.useState('');
    const [searchOpen, setSearchOpen] = R.useState(false);
    const [sheetData, setSheetData] = R.useState(null);
    const [selectedCellText, setSelectedCellText] = R.useState('');

    const [zoom, setZoom] = R.useState(100);
    const [showOutline, setShowOutline] = R.useState(false);
    const [outlineItems, setOutlineItems] = R.useState([]);
    const docxHostRef = R.useRef(null);
    const stampRef = R.useRef('');
    const searchTimer = R.useRef(null);

    R.useEffect(() => {
      let cancelled = false;
      const token = lifecycle.capture();
      const isCurrent = () => !cancelled && lifecycle.isCurrent(token);
      const current = getCtx();
      const request = current?.request;
      if (typeof request !== 'function') return () => { cancelled = true; };

      setLoading(true);
      setErrorMsg('');

      const run = async () => {
        if (isSpreadsheet) {
          const data = await request('office.parseExcel', {
            uri: initialUri,
            sheetIndex,
            rowOffset,
            rowLimit: 200,
            query
          });
          if (!isCurrent()) return;
          if (data?.error) throw new Error(data.error);
          setSheetData(data);
          setFileMeta({ name: data.name || cleanName, size: data.size || 0, mtimeMs: data.mtimeMs || 0, path: data.path || '' });
          stampRef.current = `${data.mtimeMs || 0}:${data.size || 0}`;
          setLoading(false);
          return;
        }

        const meta = await request('office.readDocxMeta', { uri: initialUri });
        if (!isCurrent()) return;
        if (meta?.error) throw new Error(meta.error);
        setFileMeta({ name: meta.name || cleanName, size: meta.size || 0, mtimeMs: meta.mtimeMs || 0, path: meta.path || '' });
        stampRef.current = `${meta.mtimeMs || 0}:${meta.size || 0}`;
        const bytes = await readChunkedBinary(request, 'office.readDocxChunk', {
          uri: initialUri, contentHash: meta.contentHash
        }, meta.size, isCurrent);
        if (!bytes || !isCurrent()) return;
        const vendor = globalThis.__agyLoadOfficeVendor?.();
        if (!vendor?.renderDocx) {
          setErrorMsg(tr('DOCX 渲染模块未就绪', 'DOCX renderer not ready'));
          setLoading(false);
          return;
        }
        const target = docxHostRef.current;
        if (!target) return;
        const shouldMount = () => isCurrent() && docxHostRef.current === target;
        const mounted = await vendor.renderDocx(bytes, target, null, { shouldMount });
        if (!mounted || !shouldMount()) return;
        setLoading(false);
        const getOutlineLevel = el => {
          const tag = String(el.tagName || '').toUpperCase();
          const tagMatch = /^H([1-6])$/.exec(tag);
          if (tagMatch) return Math.min(4, Number(tagMatch[1]));
          const cls = String(el.className || '');
          const clsMatch = /(?:heading|标题|title)[^0-9]*([1-6])/i.exec(cls);
          if (clsMatch) return Math.min(4, Number(clsMatch[1]));
          return 1;
        };
        const headings = Array.from(docxHostRef.current.querySelectorAll('h1,h2,h3,h4,p[class*="heading" i],p[class*="title" i],p[class*="标题" i]'))
          .map((el, idx) => ({ idx, text: String(el.textContent || '').trim(), level: getOutlineLevel(el), el }))
          .filter(item => item.text && item.text.length <= 140)
          .slice(0, 80);
        setOutlineItems(headings);
      };

      run().catch(error => {
        if (isCurrent()) {
          setErrorMsg(error?.code === 'OFFICE_WORKSPACE'
            ? tr('这个文件不在当前项目文件夹内，暂不支持预览', 'This file is outside the current project folder and cannot be previewed')
            : tr('加载文档失败', 'Failed to load document'));
          setLoading(false);
        }
      });

      return () => { cancelled = true; };
    }, [initialUri, sheetIndex, rowOffset, query, reloadTick]);

    R.useEffect(() => {
      if (!autoWatch) return;
      return lifecycle.watch(async isCurrent => {
        const current = getCtx();
        if (typeof current?.request !== 'function') return;
        try {
          const st = await current.request('office.stat', { uri: initialUri });
          if (!isCurrent() || !st?.exists || !st.stamp) return;
          if (stampRef.current && st.stamp !== stampRef.current) {
            stampRef.current = st.stamp;
            current.notify?.({ title: tr('检测到文档更新，已刷新预览', 'Document updated, preview reloaded'), message: fileMeta.name, tag: 'agy-office-reload' });
            setReloadTick(v => v + 1);
          } else {
            stampRef.current = st.stamp;
          }
        } catch {}
      });
    }, [initialUri, autoWatch, fileMeta.name]);

    R.useEffect(() => () => clearTimeout(searchTimer.current), []);

    const updateSearch = (value, immediate = false) => {
      clearTimeout(searchTimer.current);
      searchTimer.current = null;
      const apply = () => {
        searchTimer.current = null;
        setQuery(value);
        setRowOffset(0);
      };
      if (immediate) apply();
      else searchTimer.current = setTimeout(apply, 175);
    };

    const handleQuote = async () => {
      const current = getCtx();
      const token = lifecycle.capture();
      const isCurrent = () => lifecycle.isCurrent(token);
      const sel = String(globalThis.getSelection?.()?.toString() || '').trim();
      const snippet = sel || selectedCellText;
      try {
        const res = await current?.request?.('file.attach', { uri: initialUri, isDirectory: false });
        if (!isCurrent()) return;
        await current?.adapter?.attachFileToComposer?.(res, null);
        if (snippet && isCurrent()) {
          try { await navigator.clipboard.writeText(snippet); } catch {}
          if (isCurrent()) current?.notify?.({ title: tr('已引用文件并复制选中内容', 'Attached & copied excerpt'), message: snippet.slice(0, 100), tag: 'agy-office-quote' });
        }
      } catch (err) {
        if (isCurrent()) current?.notify?.({ title: tr('引用到输入框失败', 'Failed to attach'), message: '', tag: 'agy-office-err' });
      }
    };

    const iconBtn = (testId, iconName, titleText, onClick, { active = false, disabled = false } = {}) => h('button', {
      type: 'button',
      className: 'agy-op-icon-btn',
      'data-testid': testId,
      'data-active': active ? 'true' : undefined,
      'aria-label': titleText,
      title: titleText,
      disabled,
      onClick
    }, h(OpIcon, { name: iconName, size: 15 }));

    const renderSpreadsheetBody = () => {
      if (!sheetData) return null;
      const rows = sheetData.rows || [];
      const previewCols = sheetData.previewCols ?? sheetData.totalCols ?? 0;
      const rowPosMap = new Map();
      rows.forEach((r, idx) => rowPosMap.set(r.index, idx));

      const mergeLookup = new Map();
      const skip = new Set();
      for (const m of sheetData.merges || []) {
        const startPos = rowPosMap.get(m.sr);
        if (startPos === undefined) continue;
        const spanRows = m.er - m.sr + 1;
        const isContiguous = spanRows === 1 || (rows[startPos + spanRows - 1]?.index === m.er);
        const safeRowSpan = isContiguous ? spanRows : 1;
        const safeEr = m.sr + safeRowSpan - 1;
        mergeLookup.set(`${m.sr},${m.sc}`, { rowSpan: safeRowSpan, colSpan: m.ec - m.sc + 1 });
        for (let r = m.sr; r <= safeEr; r++) {
          for (let c = m.sc; c <= m.ec; c++) {
            if (r !== m.sr || c !== m.sc) skip.add(`${r},${c}`);
          }
        }
      }
      const frozenRows = Number(sheetData.frozenRows) || 0;
      return h('div', { className: 'agy-op-sheet-wrap' },
        h('table', { className: 'agy-op-table' },
          h('thead', null,
            h('tr', null,
              h('th', { className: 'corner' }, '#'),
              Array.from({ length: previewCols }, (_, c) =>
                h('th', {
                  key: c,
                  style: sheetData.colWidths?.[c] ? { minWidth: `${sheetData.colWidths[c]}px` } : undefined
                }, colLetters(c))
              )
            )
          ),
          h('tbody', null,
            rows.map(row =>
              h('tr', {
                key: row.index,
                className: frozenRows > 0 && row.index < frozenRows ? 'frozen-head' : undefined
              },
                h('td', { className: 'row-num' }, String(row.index + 1)),
                Array.from({ length: previewCols }, (_, c) => {
                  if (skip.has(`${row.index},${c}`)) return null;
                  const merge = mergeLookup.get(`${row.index},${c}`);
                  const cell = row.cells?.[c];
                  const cellRef = `${colLetters(c)}${row.index + 1}`;
                  const cellStr = cell?.v ?? '';
                  const isSelected = selectedCellText.startsWith(`${cellRef}: `);
                  const alignStyle = cell?.align === 'center' || cell?.align === 'right' || cell?.align === 'left'
                    ? { textAlign: cell.align }
                    : undefined;
                  return h('td', {
                    key: c,
                    rowSpan: merge?.rowSpan > 1 ? merge.rowSpan : undefined,
                    colSpan: merge?.colSpan > 1 ? merge.colSpan : undefined,
                    style: alignStyle,
                    className: `${cell?.t === 'number' || cell?.t === 'date' ? 'num' : ''}${isSelected ? ' sel' : ''}`,
                    title: cell?.f ? `=${cell.f} -> ${cellStr}` : String(cellStr),
                    onClick: () => setSelectedCellText(`${cellRef}: ${cellStr}`)
                  }, cellStr);
                })
              )
            )
          )
        )
      );
    };

    const hasPagination = Boolean(sheetData && sheetData.matchedRows > 200);

    return h('div', {
      className: 'agy-op-slot',
      'data-theme': hostDark ? 'dark' : 'light',
      'data-testid': 'agy-office-preview-pane',
      role: 'region',
      'aria-label': fileMeta.name
    },
      h('div', { className: 'agy-op-bar' },
        h('div', { className: 'agy-op-bar-group' },
          isSpreadsheet && (
            searchOpen || query
              ? h('div', { className: 'agy-op-search' },
                  h(OpIcon, { name: 'search', size: 13 }),
                  h('input', {
                    type: 'text',
                    autoFocus: true,
                    defaultValue: query,
                    'aria-label': tr('表内搜索', 'Search in sheet'),
                    placeholder: tr('搜索…', 'Search…'),
                    onBlur: e => { if (!e.target.value && !e.currentTarget.parentElement?.contains(e.relatedTarget)) setSearchOpen(false); },
                    onChange: e => updateSearch(e.target.value),
                    onKeyDown: e => {
                      if (e.key !== 'Enter' || e.nativeEvent?.isComposing) return;
                      e.preventDefault();
                      updateSearch(e.target.value, true);
                    }
                  }),
                  h('button', {
                    type: 'button',
                    className: 'agy-op-icon-btn',
                    style: { width: 16, height: 16 },
                    title: tr('清除搜索', 'Clear'),
                    'aria-label': tr('清除搜索', 'Clear'),
                    onClick: () => { updateSearch('', true); setSearchOpen(false); }
                  }, h(OpIcon, { name: 'close', size: 11 }))
                )
              : iconBtn('agy-office-search-toggle', 'search', tr('表内搜索', 'Search in sheet'), () => setSearchOpen(true))
          ),
          ext === 'docx' && [
            iconBtn('agy-office-outline', 'outline', tr('目录大纲', 'Outline'), () => setShowOutline(v => !v), { active: showOutline }),
            h('div', { key: 'zoom', className: 'agy-op-zoom-pill' },
              h('button', { type: 'button', title: tr('缩小', 'Zoom out'), 'aria-label': tr('缩小', 'Zoom out'), onClick: () => setZoom(z => Math.max(60, z - 15)) }, h(OpIcon, { name: 'minus', size: 12 })),
              h('button', { type: 'button', className: 'agy-op-zoom-text', title: tr('重置缩放 100%', 'Reset zoom 100%'), onClick: () => setZoom(100) }, `${zoom}%`),
              h('button', { type: 'button', title: tr('放大', 'Zoom in'), 'aria-label': tr('放大', 'Zoom in'), onClick: () => setZoom(z => Math.min(180, z + 15)) }, h(OpIcon, { name: 'plus', size: 12 }))
            )
          ],
          isSpreadsheet && selectedCellText && h('span', { className: 'agy-op-badge agy-op-cell-hint', title: selectedCellText }, selectedCellText)
        ),
        h('div', { className: 'agy-op-bar-group', style: { gap: 2, flexShrink: 0 } },
          iconBtn('agy-office-attach', 'attach', tr('引用到输入框', 'Attach to chat'), () => { void handleQuote(); }),
          iconBtn('agy-office-watch', 'watch', autoWatch ? tr('自动热刷新：已开启', 'Auto reload: On') : tr('自动热刷新：已暂停', 'Auto reload: Off'), () => setAutoWatch(v => !v), { active: autoWatch }),
          iconBtn('agy-office-reload', 'refresh', tr('立即刷新', 'Reload'), () => setReloadTick(v => v + 1)),
          h('span', { className: 'agy-op-sep' }),
          iconBtn('agy-office-open', 'open_external', tr('用系统默认应用打开', 'Open in external app'), () => { void getCtx()?.request?.('file.open', { uri: initialUri }); }),
          iconBtn('agy-office-reveal', 'folder', tr('打开所在文件夹', 'Reveal in folder'), () => {
            const ctx = getCtx();
            if (!ctx) return;
            const runReveal = async () => {
              if (typeof ctx.revealFile === 'function') {
                await ctx.revealFile(initialUri);
                return;
              }
              const isSsh = Boolean(globalThis.sshRemote?.kind === 'ssh' || /\(SSH:\s*[^)]+\)/i.test(String(document?.title || '')));
              if (!isSsh && typeof globalThis.electronNative?.revealInFilePicker === 'function' && typeof ctx.request === 'function') {
                const resolved = await ctx.request('file.revealUri', { uri: initialUri });
                if (resolved?.ok === false) throw new Error(resolved.error || '');
                if (typeof resolved?.uri === 'string' && resolved.uri) {
                  try {
                    await globalThis.electronNative.revealInFilePicker(resolved.uri);
                    return;
                  } catch {
                    /* fall back to host file.reveal */
                  }
                }
              }
              await ctx.request?.('file.reveal', { uri: initialUri });
            };
            void runReveal().catch(error => {
              ctx.notify?.({ title: tr('打开文件夹失败', 'Failed to reveal folder'), message: error?.message || '', tag: 'agy-file-action-error' });
            });
          })
        )
      ),
      h('div', { className: 'agy-op-body' },
        loading
          ? h('div', { style: { margin: 'auto', padding: 24, color: 'var(--muted-foreground)' } }, tr('正在解析文档…', 'Parsing document…'))
          : errorMsg
            ? h('div', { style: { margin: 'auto', maxWidth: 360, textAlign: 'center', padding: 24, color: 'var(--muted-foreground)', lineHeight: 1.6 } },
                h('p', { style: { marginBottom: 12 } }, errorMsg),
                iconBtn('agy-office-err-open', 'open_external', tr('用系统默认应用打开', 'Open in external app'), () => { void getCtx()?.request?.('file.open', { uri: initialUri }); }))
            : isSpreadsheet ? renderSpreadsheetBody() : null,
        ext === 'docx' && h('div', {
          className: 'agy-op-docx-layout',
          style: { display: loading || errorMsg ? 'none' : undefined }
        },
                    showOutline && h('aside', { className: 'agy-op-docx-outline' },
                      outlineItems.length
                        ? outlineItems.map(item => h('button', {
                            key: item.idx,
                            type: 'button',
                            className: 'agy-op-docx-outline-item',
                            style: { paddingLeft: `${8 + ((item.level || 1) - 1) * 10}px` },
                            title: item.text,
                            onClick: () => item.el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
                          }, item.text))
                        : h('div', { style: { color: 'var(--muted-foreground)', fontSize: 11.5, padding: 6 } }, tr('暂无标题大纲', 'No headings found'))
                    ),
                    h('div', { className: 'agy-op-docx-scroll' },
                      h('div', { style: { zoom: zoom / 100 } },
                        h('div', { ref: docxHostRef })
                      )
                    )
                  )
      ),
      isSpreadsheet && sheetData && h('footer', { className: 'agy-op-sheetbar' },
        h('div', { className: 'agy-op-sheet-tabs', role: 'tablist' },
          (sheetData.sheets || []).map(sh => h('button', {
            key: sh.index,
            type: 'button',
            role: 'tab',
            className: 'agy-op-sheet-tab',
            'aria-selected': sh.index === sheetData.activeSheetIndex ? 'true' : 'false',
            onClick: () => { setSheetIndex(sh.index); setRowOffset(0); }
          }, sh.name))
        ),
        h('div', { className: 'agy-op-bar-group', style: { flexShrink: 0, gap: 2 } },
          sheetData.previewCols !== undefined && h('span', { className: 'agy-op-badge' },
            tr('显示前 {shown} 列，共 {total} 列', 'Showing first {shown} of {total} columns')
              .replace('{shown}', sheetData.previewCols).replace('{total}', sheetData.totalCols)
          ),
          h('span', { className: 'agy-op-badge' },
            sheetData.matchedRows < sheetData.totalRows
              ? `${sheetData.rows.length} / ${sheetData.matchedRows} (${sheetData.totalRows})`
              : tr('{count} 行', '{count} rows').replace('{count}', sheetData.totalRows)
          ),
          hasPagination && iconBtn('agy-office-prev-page', 'prev', tr('上一页', 'Previous page'), () => setRowOffset(v => Math.max(0, v - 200)), { disabled: rowOffset <= 0 }),
          hasPagination && iconBtn('agy-office-next-page', 'next', tr('下一页', 'Next page'), () => setRowOffset(v => v + 200), { disabled: rowOffset + 200 >= sheetData.matchedRows })
        )
      )
    );
  }

  function createTabLifecycle() {
    let generation = 0;
    let watchGeneration = 0;
    let active = false;
    let disposed = false;
    let callback;
    let timer = null;

    function refreshWatch() {
      const token = ++watchGeneration;
      if (timer !== null) clearInterval(timer);
      timer = null;
      if (!active || disposed || !callback) return;
      const isCurrent = () => token === watchGeneration;
      let pending = false;
      timer = setInterval(async () => {
        if (!isCurrent() || pending) return;
        pending = true;
        try { await callback(isCurrent); } finally { pending = false; }
      }, 1500);
    }

    return {
      capture: () => generation,
      isCurrent: token => !disposed && token === generation,
      setActive(next) {
        if (active === next || disposed) return;
        active = next;
        refreshWatch();
      },
      watch(fn) {
        if (disposed) return;
        callback = fn;
        refreshWatch();
        return () => {
          if (callback !== fn) return;
          callback = undefined;
          refreshWatch();
        };
      },
      dispose() {
        disposed = true;
        generation++;
        callback = undefined;
        refreshWatch();
      }
    };
  }



  // 原生文件 Tab 原位替换控制器
  const abort = typeof AbortController === 'function' ? new AbortController() : null;
  const instancePool = new Map();
  const pendingTimers = new Set();
  const hiddenMenuItems = new Set();
  const relHosts = new Set();

  let currentCtx = {};
  let hostEl = null;
  let menuObserver = null;
  let heartbeatTimer = null;
  let disposed = false;

  const originalHistory = {};
  const wrappedHistory = {};

  function later(fn, delay) {
    if (disposed) return;
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      if (!disposed) fn();
    }, delay);
    pendingTimers.add(id);
  }

  function restoreHiddenMenuItems() {
    for (const item of hiddenMenuItems) {
      try {
        if (item?.style?.display === 'none') {
          item.style.removeProperty?.('display');
        }
      } catch {}
    }
    hiddenMenuItems.clear();
  }

  function hideInvalidNativeMenuItems() {
    const items = document.querySelectorAll?.('[role="menuitem"]') || [];
    for (const item of items) {
      const label = String(item.innerText ?? item.textContent ?? '').trim();
      if (HIDE_MENU_ITEMS.has(label)) {
        item.style?.setProperty?.('display', 'none', 'important');
        hiddenMenuItems.add(item);
      }
    }
  }

  function restoreRelHosts() {
    for (const el of relHosts) {
      try { el.classList?.remove?.('agy-op-rel-host'); } catch {}
    }
    relHosts.clear();
  }

  function destroyPoolEntry(cacheKey) {
    const entry = instancePool.get(cacheKey);
    if (!entry) return;
    instancePool.delete(cacheKey);
    entry.lifecycle.dispose();
    try { entry.root?.unmount?.(); } catch {}
    try { entry.slot?.remove?.(); } catch {}
  }

  function ensureHostInCell(targetCell) {
    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.dataset.agyPowertoolsRoot = 'office-preview-host';
      hostEl.className = 'agy-op-host';
      hostEl.style.display = 'none';
    }
    if (hostEl.parentElement !== targetCell) {
      restoreRelHosts();
      try {
        if (typeof getComputedStyle === 'function' && getComputedStyle(targetCell).position === 'static') {
          targetCell.classList?.add?.('agy-op-rel-host');
          relHosts.add(targetCell);
        }
      } catch {}
      targetCell.appendChild(hostEl);
    }
    return hostEl;
  }

  function pruneClosedTabs(rightPane) {
    const keys = new Set(Array.from(rightPane.querySelectorAll('button[data-tab-id]'), button =>
      getOfficeTab(button.getAttribute('data-tab-id'))?.cacheKey
    ));
    for (const key of instancePool.keys()) {
      if (!keys.has(key)) destroyPoolEntry(key);
    }
  }

  function hidePreview() {
    for (const entry of instancePool.values()) entry.lifecycle.setActive(false);
    hostEl?.remove();
    restoreRelHosts();
  }

  function tick() {
    if (disposed || !hasReact) return;
    if (currentCtx.options?.enabled === false || currentCtx.options?.officePreview !== true) {
      for (const key of instancePool.keys()) destroyPoolEntry(key);
      hidePreview();
      restoreHiddenMenuItems();
      return;
    }
    if (document.hidden) {
      for (const entry of instancePool.values()) entry.lifecycle.setActive(false);
      return;
    }

    const rightPane = findRightPane();
    if (rightPane) pruneClosedTabs(rightPane);
    else for (const key of instancePool.keys()) destroyPoolEntry(key);
    const active = getActiveOfficeTab(rightPane);
    const targetCell = active && findEditorBodyCell(rightPane);
    if (!targetCell) {
      hidePreview();
      restoreHiddenMenuItems();
      return;
    }

    injectStylesOnce();
    const host = ensureHostInCell(targetCell);
    host.style.display = 'flex';

    let entry = instancePool.get(active.cacheKey);
    if (!entry) {
      const slot = document.createElement('div');
      slot.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;';
      host.appendChild(slot);
      const root = ReactDOM.createRoot(slot);
      const lifecycle = createTabLifecycle();
      entry = { slot, root, lifecycle };
      instancePool.set(active.cacheKey, entry);
      root.render(h(OfficePreviewView, { initialUri: active.uri, getCtx: () => currentCtx, lifecycle }));
    }

    for (const item of instancePool.values()) {
      const visible = item === entry;
      item.slot.style.display = visible ? 'flex' : 'none';
      item.lifecycle.setActive(visible);
    }
    hideInvalidNativeMenuItems();
  }

  function syncHeartbeat() {
    if (disposed) return;
    const enabled = currentCtx.options?.enabled !== false && currentCtx.options?.officePreview === true;
    if ((document.hidden || !enabled) && heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    } else if (!document.hidden && enabled && heartbeatTimer === null) {
      heartbeatTimer = setInterval(tick, 500);
    }
    tick();
  }



  try {
    ['pushState', 'replaceState'].forEach(method => {
      const orig = globalThis.history?.[method];
      if (typeof orig === 'function') {
        originalHistory[method] = orig;
        globalThis.history[method] = wrappedHistory[method] = function () {
          const res = orig.apply(this, arguments);
          later(tick, 0);
          return res;
        };
      }
    });

    const signal = abort?.signal;
    document.addEventListener?.('visibilitychange', syncHeartbeat, { signal });
    globalThis.addEventListener?.('popstate', () => later(tick, 0), { signal });
    document.addEventListener?.('click', e => {
      if (e.target?.closest?.('[data-agy-powertools-root]')) return;
      if (e.target?.closest?.('button[data-tab-id], [data-uri^="file://"], a[href^="file://"]')) {
        later(tick, 0);
        later(tick, 60);
        later(tick, 180);
      }
    }, { capture: true, signal });

    if (typeof MutationObserver === 'function' && document.body) {
      menuObserver = new MutationObserver(() => {
        if (!document.hidden && hostEl?.parentElement) hideInvalidNativeMenuItems();
      });
      menuObserver.observe(document.body, { childList: true, subtree: true });
    }
  } catch {}

  function sync(ctx = {}) {
    if (disposed) return false;
    currentCtx = { ...currentCtx, ...ctx };
    syncHeartbeat();
    return Boolean(hostEl?.parentElement && !document.hidden);
  }

  function openNativeTabOrSync({ uri, source = null, ...rest } = {}) {
    sync(rest);
    if (!uri || !OFFICE_EXT_RE.test(uri)) return false;
    const normalizedTarget = normalizeTabFileUri(uri) || uri;
    const targetKey = toCacheKey(normalizedTarget);

    const rightPane = findRightPane();
    if (rightPane) {
      const tabBtns = Array.from(rightPane.querySelectorAll?.('button[data-tab-id]') || []);
      const existing = tabBtns.find(btn => {
        const id = btn.getAttribute?.('data-tab-id') || '';
        if (!id.startsWith('file__')) return false;
        const tabUri = normalizeTabFileUri(id.slice(6));
        return tabUri && toCacheKey(tabUri) === targetKey;
      });
      if (existing) {
        existing.click?.();
        later(tick, 0);
        later(tick, 60);
        return true;
      }
    }

    const clickTarget = typeof source?.click === 'function'
      ? source
      : source?.closest?.('[role="treeitem"], a[href], button, [data-uri], [role="button"]');
    if (clickTarget && clickTarget.isConnected !== false && typeof clickTarget.click === 'function' && !clickTarget.closest?.('[data-agy-powertools-root]')) {
      clickTarget.click();
      later(tick, 60);
      later(tick, 180);
      later(tick, 380);
      return true;
    }
    return false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try { abort?.abort(); } catch {}
    try { menuObserver?.disconnect(); } catch {}
    menuObserver = null;
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    for (const timer of pendingTimers) {
      clearTimeout(timer);
    }
    pendingTimers.clear();
    for (const method of Object.keys(originalHistory)) {
      try {
        if (globalThis.history?.[method] === wrappedHistory[method]) {
          globalThis.history[method] = originalHistory[method];
        }
      } catch {}
    }
    for (const key of Array.from(instancePool.keys())) {
      destroyPoolEntry(key);
    }
    restoreHiddenMenuItems();
    restoreRelHosts();
    try { hostEl?.remove?.(); } catch {}
    hostEl = null;
    try { document.getElementById?.('agy-office-preview-styles')?.remove?.(); } catch {}
    if (globalThis.__agyOfficePreview?.dispose === dispose) {
      delete globalThis.__agyOfficePreview;
    }
    try { delete globalThis.__agyLoadOfficeVendor; } catch {}
  }

  globalThis.__agyOfficePreview = {
    sync,
    openNativeTabOrSync,
    dispose,
    isActive: () => Boolean(!disposed && hostEl?.parentElement && !document.hidden),
    _internals: {
      normalizeTabFileUri,
      toCacheKey,
      findRightPane,
      getActiveOfficeTab,
      findEditorBodyCell,
      createTabLifecycle
    }
  };
})();
