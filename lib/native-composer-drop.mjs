// Insert native composer mentions for local files that Antigravity cannot attach itself:
// oversized media, files past the attachment limit, and pasted folders. Also attach every pasted file, not just the first.

const COMPOSER_OVERSIZED_THRESHOLD_BYTES = 20 * 1024 * 1024;
const COMPOSER_MAX_ATTACHMENTS = 5;
const COMPOSER_SIDEBAR_SELECTOR = 'aside, [role="navigation"][aria-label="Sidebar"], [role="navigation"][data-agy-original-aria-label="Sidebar"], [data-testid="sidebar-navigation-items"], [data-testid="agy-management-trigger"], .bg-sidebar';
const COMPOSER_DIRECT_SELECTOR = '[data-testid="agent-input-box"], [aria-label="Message input"], [data-agy-original-aria-label="Message input"], [data-testid="agy-inline-edit-host"]';
const COMPOSER_VIEW_SELECTOR = '[data-testid="conversation-view"]';
const COMPOSER_NON_CHAT_SELECTOR = '.xterm, .monaco-editor, .monaco-diff-editor, [data-testid="agy-powertools-page"], [data-agy-powertools-root]';
const COMPOSER_EXCLUDED_SELECTOR = `${COMPOSER_NON_CHAT_SELECTOR}, [role="tree"], [role="treeitem"], [data-testid="overview-panel-host"]`;
const COMPOSER_PASTE_EXCLUDED_SELECTOR = `${COMPOSER_NON_CHAT_SELECTOR}, [data-agy-management-page], [data-testid="comment-box"], input, textarea`;
const COMPOSER_DIALOG_SELECTOR = '[role="dialog"], [aria-modal="true"]';

export function composerOversizedThresholdBytes() {
  return COMPOSER_OVERSIZED_THRESHOLD_BYTES;
}

function composerDecodeSafe(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function composerBasename(rawPath) {
  const clean = String(rawPath || '').replace(/[\\/]+$/, '');
  if (!clean) return '';
  const parts = clean.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

export function composerPathToFileUri(rawPath) {
  const input = String(rawPath || '').trim();
  if (!input || /[\x00-\x1f\x7f]/.test(input) || /^(?:\\\\|\/\/)[?.][\\/]/.test(input)) return '';

  if (/^file:\/\//i.test(input)) {
    const clean = input.split('#')[0].split('?')[0];
    try {
      const u = new URL(clean);
      let host = (u.hostname || '').toLowerCase();
      if (host === 'localhost') host = '';
      const decodedPath = composerDecodeSafe(u.pathname || '/').replace(/^\/([A-Za-z]):(?=\/|$)/, (_, d) => `/${d.toLowerCase()}:`);
      const rawSegs = decodedPath.split('/').filter(Boolean);
      if (!rawSegs.length) return '';
      if (/^[a-z]:$/i.test(rawSegs[0])) {
        const drive = rawSegs[0][0].toLowerCase();
        const rest = rawSegs.slice(1).map(encodeURIComponent);
        return rest.length ? `file:///${drive}%3A/${rest.join('/')}` : '';
      }
      const encodedSegs = rawSegs.map(encodeURIComponent);
      const hostPart = host ? encodeURIComponent(host) : '';
      return `file://${hostPart}/${encodedSegs.join('/')}`;
    } catch {
      return '';
    }
  }

  // UNC path: \\server\share\file.bin or //server/share/file.bin
  if (/^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+/.test(input)) {
    const normalized = input.replace(/\\/g, '/').replace(/^\/+/, '');
    const slash = normalized.indexOf('/');
    const host = slash === -1 ? normalized : normalized.slice(0, slash);
    const rest = slash === -1 ? '' : normalized.slice(slash + 1);
    const segs = rest.split('/').filter(Boolean).map(encodeURIComponent);
    if (!host || !segs.length) return '';
    return `file://${encodeURIComponent(host.toLowerCase())}/${segs.join('/')}`;
  }

  if (input.startsWith('//')) return '';

  // Windows drive path: C:\Users\name\big file #1.mp4 or C:/Users/name/big.mp4
  const winDrive = /^([A-Za-z]):[\\/](.*)$/.exec(input);
  if (winDrive) {
    const drive = winDrive[1].toLowerCase();
    const segs = String(winDrive[2] || '').replace(/\\/g, '/').split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${drive}%3A/${segs.join('/')}` : '';
  }

  // POSIX absolute path: /Users/name/big file #1.mp4
  if (input.startsWith('/')) {
    const segs = input.split('/').filter(Boolean).map(encodeURIComponent);
    return segs.length ? `file:///${segs.join('/')}` : '';
  }

  return '';
}

export function isComposerExternalFileDrag(dataTransfer, internalDragActive = false) {
  if (!dataTransfer || internalDragActive) return false;
  const types = dataTransfer.types;
  if (types) {
    if (typeof types.contains === 'function' && types.contains('Files')) return true;
    try {
      if (Array.from(types).includes('Files')) return true;
    } catch {}
  }
  return Boolean(dataTransfer.files?.length);
}

function composerPointInElement(el, event) {
  if (!el || !event || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return false;
  if (typeof el.getBoundingClientRect !== 'function') return false;
  const rect = el.getBoundingClientRect();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return false;
  const right = Number.isFinite(rect.right) ? rect.right : (rect.left + rect.width);
  const bottom = Number.isFinite(rect.bottom) ? rect.bottom : (rect.top + rect.height);
  return (
    event.clientX >= rect.left && event.clientX <= right &&
    event.clientY >= rect.top && event.clientY <= bottom
  );
}

export function isComposerSidebarTarget(doc, target, event) {
  if (target?.closest?.(COMPOSER_SIDEBAR_SELECTOR)) return true;
  if (!doc) return false;
  const sidebar = doc.querySelector?.('[role="navigation"][aria-label="Sidebar"], [role="navigation"][data-agy-original-aria-label="Sidebar"], aside')
    || doc.querySelector?.('[data-testid="sidebar-navigation-items"], [data-testid="agy-management-trigger"]')?.closest?.('[role="navigation"], .bg-sidebar, aside')
    || null;
  if (sidebar && composerPointInElement(sidebar, event)) return true;
  return false;
}

export function findComposerDropTarget(doc, target, event) {
  if (!doc) return null;
  if (isComposerSidebarTarget(doc, target, event)) return null;

  const direct = target?.closest?.(COMPOSER_DIRECT_SELECTOR);
  if (direct) return direct;

  if (target?.closest?.(COMPOSER_EXCLUDED_SELECTOR)) return null;

  const dialog = target?.closest?.(COMPOSER_DIALOG_SELECTOR);
  if (dialog) {
    return dialog.querySelector?.(COMPOSER_DIRECT_SELECTOR) || null;
  }

  const view = target?.closest?.(COMPOSER_VIEW_SELECTOR);
  if (view) {
    return view.querySelector?.(COMPOSER_DIRECT_SELECTOR) || view;
  }

  const main = target?.closest?.('main');
  if (main) {
    const input = main.querySelector?.(COMPOSER_DIRECT_SELECTOR);
    if (input) return input;
  }

  if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
    const candidates = typeof doc.querySelectorAll === 'function'
      ? [...doc.querySelectorAll(`${COMPOSER_DIRECT_SELECTOR}, ${COMPOSER_VIEW_SELECTOR}`)]
      : [doc.querySelector?.(COMPOSER_DIRECT_SELECTOR), doc.querySelector?.(COMPOSER_VIEW_SELECTOR)].filter(Boolean);
    for (const el of candidates) {
      if (composerPointInElement(el, event)) {
        return el.querySelector?.(COMPOSER_DIRECT_SELECTOR) || el;
      }
    }
  }

  return null;
}

export function findComposerPasteTarget(target) {
  const el = target?.nodeType === 3 ? target.parentElement : target;
  if (el?.closest?.(COMPOSER_PASTE_EXCLUDED_SELECTOR)) return null;
  const editable = el?.closest?.('[contenteditable="true"]');
  return editable?.closest?.(`${COMPOSER_DIRECT_SELECTOR}, .surface-composer-card`) ? editable : null;
}

export function isComposerMediaFile(file) {
  // TypeScript files are often reported as MPEG transport streams.
  if (/^video\/(?:mp2t|vnd\.dlna\.mpeg-tts)$/i.test(file?.type || '') && /\.[cm]?tsx?$/i.test(file?.name || '')) return false;
  return /^(?:image|audio|video)\//i.test(file?.type || '') ||
    /\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp|aac|aif[fc]?|amr|flac|m4a|mp3|oga|ogg|opus|wav|wma|avi|m4v|mkv|mov|mp4|mpe?g|ogv|webm|wmv|3g[2p])$/i.test(file?.name || '');
}

const COMPOSER_DOCUMENT_MIME_RE = /^(?:application\/pdf|application\/msword|application\/rtf|application\/vnd\.(?:ms-|openxmlformats-officedocument|oasis\.opendocument))/i;
const COMPOSER_DOCUMENT_EXT_RE = /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|pages|numbers|key)$/i;
const COMPOSER_TEXT_MIME_RE = /^(?:text\/|application\/(?:json|ld\+json|xml|xhtml\+xml|yaml|x-yaml|toml|javascript|x-javascript|ecmascript|typescript|sql|graphql|x-sh|x-httpd-php|x-ndjson))/i;
const COMPOSER_TEXT_EXT_RE = /\.(?:txt|log|out|err|csv|tsv|json|jsonl|ndjson|jsonc|json5|xml|yaml|yml|toml|ini|cfg|conf|env|properties|md|mdx|markdown|rst|tex|sql|graphql|gql|html?|css|scss|sass|less|m?c?[jt]sx?|pyi?|rb|go|rs|java|kts?|scala|swift|[ch](?:pp|xx|h)?|cc|cs|php|sh|bash|zsh|fish|ps1|psm1|bat|cmd|lua|r|pl|pm|dart|exs?|erl|hs|ml|clj|vue|svelte|astro|prisma|proto|tfvars?|hcl|dockerfile|makefile|gitignore|gitattributes|editorconfig|diff|patch|srt|vtt|har)$/i;
const COMPOSER_TEXT_BASENAME_RE = /^(?:makefile|dockerfile|gemfile|rakefile|procfile|cmakelists\.txt|readme|license|changelog|notice|authors|contributors|codeowners)$/i;

export function isComposerLocalTextFile(file) {
  if (!file || isComposerMediaFile(file)) return false;
  const type = String(file.type || '').trim();
  const name = String(file.name || '').trim();
  if (COMPOSER_DOCUMENT_MIME_RE.test(type) || COMPOSER_DOCUMENT_EXT_RE.test(name)) return false;
  if (COMPOSER_TEXT_MIME_RE.test(type)) return true;
  if (COMPOSER_TEXT_EXT_RE.test(name)) return true;
  const base = composerBasename(name);
  return Boolean(base && COMPOSER_TEXT_BASENAME_RE.test(base));
}

function composerLocalFile(file, getPathForFile) {
  let path = '';
  if (typeof getPathForFile === 'function') {
    try { path = String(getPathForFile(file) || ''); } catch {}
  }
  path = (path || (typeof file?.path === 'string' ? file.path : '')).trim();
  return { path, uri: path ? composerPathToFileUri(path) : '' };
}

// Antigravity attaches these. It turns other dropped local files into mentions.
function composerAttachesNatively(file) {
  return isComposerMediaFile(file) || COMPOSER_DOCUMENT_MIME_RE.test(file?.type || '') ||
    /^application\/(?:(?:x-)?zip(?:-compressed)?|octet-stream)$/i.test(file?.type || '') || /\.(?:pdf|docx?|xlsx?|pptx?|zip)$/i.test(file?.name || '');
}

function composerReference(file, { path, uri }, extra = {}) {
  return { file, path, uri, name: String(file?.name || composerBasename(path) || '').trim(), size: Number(file?.size) || 0, oversized: false, ...extra };
}

// Decide what the plugin handles. takeOver is false when Antigravity already does the right thing.
export function planComposerTransfer(transfer, {
  getPathForFile, isPaste = false, localPaths = false, canInsertDirectory = false,
  attachmentCount = 0, maxAttachments = COMPOSER_MAX_ATTACHMENTS, maxBytes
} = {}) {
  const base = partitionDroppedComposerFiles(transfer, { getPathForFile, maxBytes, nativeHandlesNonMediaOversized: localPaths, isPaste });
  const refs = [...base.oversizedRefs];
  const untouched = { refs, files: base.passthroughFiles, takeOver: refs.length > 0, probeClipboard: false };
  const types = Array.from(transfer?.types || [], type => String(type).toLowerCase());
  // Spreadsheet cells and web content carry text along with a picture. Antigravity keeps both.
  if (!localPaths || (isPaste && types.includes('text/html'))) return untouched;

  const directories = new Set(base.directoryFiles);
  const local = base.passthroughFiles.map(file => ({ file, ...composerLocalFile(file, getPathForFile) }));
  const total = refs.length + local.length;
  if (isPaste && canInsertDirectory && types.includes('files')) {
    // A copied folder can be missing from the clipboard event, leaving only its name as text.
    const lines = String(transfer.getData?.('text/plain') || '').split(/\r?\n/).filter(line => line.trim()).length;
    const located = refs.length + local.filter(item => item.uri).length;
    if (located ? lines > total : (!total || lines > 0)) return { ...untouched, takeOver: true, probeClipboard: true };
  }

  const slots = Math.max(0, maxAttachments - attachmentCount);
  const attachable = local.filter(item => !directories.has(item.file) && composerAttachesNatively(item.file));
  const overflow = new Set(attachable.slice(slots).filter(item => item.uri));
  const pastedFiles = isPaste && total > 1 && local.every(item => item.uri);
  const maybeFolder = isPaste && canInsertDirectory && [...refs, ...local].some(item => item.uri && !item.file.type);
  if (!refs.length && !overflow.size && !pastedFiles && !maybeFolder) return untouched;

  const files = [];
  const seen = new Set(refs.map(item => item.uri));
  for (const item of local) {
    const isDirectory = directories.has(item.file) && canInsertDirectory;
    const asMention = isDirectory || overflow.has(item) || (total > 1 && !directories.has(item.file) && !composerAttachesNatively(item.file));
    if (!asMention || !item.uri) { files.push(item.file); continue; }
    if (seen.has(item.uri)) continue;
    seen.add(item.uri);
    refs.push(composerReference(item.file, item, { isDirectory, ...(overflow.has(item) ? { overLimit: true } : {}) }));
  }
  return { refs, files, takeOver: true, probeClipboard: false };
}

export function partitionDroppedComposerFiles(dataTransfer, {
  getPathForFile, maxBytes = COMPOSER_OVERSIZED_THRESHOLD_BYTES, nativeHandlesNonMediaOversized = false, isPaste = false
} = {}) {
  const oversizedRefs = [];
  const normalFiles = [];
  const unresolvedOversized = [];
  const passthroughFiles = [];
  const directoryFiles = [];

  const threshold = Number.isFinite(Number(maxBytes)) && Number(maxBytes) > 0
    ? Number(maxBytes)
    : COMPOSER_OVERSIZED_THRESHOLD_BYTES;
  const files = Array.from(dataTransfer?.files || []);
  const fileItems = Array.from(dataTransfer?.items || []).filter(item => !item?.kind || item.kind === 'file');
  const count = Math.max(files.length, fileItems.length);
  const seenUris = new Set();

  for (let i = 0; i < count; i++) {
    const item = fileItems[i] || null;
    let file = files[i] || null;
    if (!file && typeof item?.getAsFile === 'function') {
      try { file = item.getAsFile() || null; } catch {}
    }
    if (!file) continue;

    let entry = null;
    if (typeof item?.webkitGetAsEntry === 'function') {
      try { entry = item.webkitGetAsEntry() || null; } catch {}
    }
    const isDir = Boolean(entry?.isDirectory) || /^inode\/directory$/i.test(file.type || '');
    if (isDir) directoryFiles.push(file);
    const size = Number(file.size);
    const isOversized = !isDir && Number.isFinite(size) && size > threshold;
    // Antigravity 2.40 turns dragged local text/code files into @file mentions, while pasting
    // the same Finder/Explorer file falls back to inline attachments (and .log misses the 1 MB text check).
    const alignLocalPasteText = Boolean(isPaste && !isDir && nativeHandlesNonMediaOversized && isComposerLocalTextFile(file));

    if ((!isOversized || (nativeHandlesNonMediaOversized && !isComposerMediaFile(file))) && !alignLocalPasteText) {
      normalFiles.push(file);
      passthroughFiles.push(file);
      continue;
    }

    let rawPath = '';
    if (typeof getPathForFile === 'function') {
      try { rawPath = String(getPathForFile(file) || ''); } catch {}
    }
    if (!rawPath && typeof file.path === 'string') rawPath = file.path;
    rawPath = rawPath.trim();

    const uri = rawPath ? composerPathToFileUri(rawPath) : '';
    if (!uri) {
      if (isOversized) unresolvedOversized.push(file);
      else normalFiles.push(file);
      passthroughFiles.push(file);
      continue;
    }

    if (seenUris.has(uri)) continue;
    seenUris.add(uri);
    oversizedRefs.push({
      file,
      path: rawPath,
      uri,
      name: String(file.name || composerBasename(rawPath) || '').trim(),
      size,
      oversized: isOversized
    });
  }

  return { oversizedRefs, normalFiles, unresolvedOversized, passthroughFiles, directoryFiles };
}

function composerDismissNativeOverlay(target, doc) {
  if (!target || typeof target.dispatchEvent !== 'function') return;
  const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const DragEvt = view?.DragEvent || (typeof DragEvent === 'function' ? DragEvent : null);
  const Evt = view?.Event || (typeof Event === 'function' ? Event : null);
  const DT = view?.DataTransfer || (typeof DataTransfer === 'function' ? DataTransfer : null);
  try {
    if (DragEvt) {
      const emptyDt = DT ? new DT() : undefined;
      target.dispatchEvent(new DragEvt('dragleave', { bubbles: true, cancelable: true, relatedTarget: null, ...(emptyDt ? { dataTransfer: emptyDt } : {}) }));
      target.dispatchEvent(new DragEvt('dragend', { bubbles: true, cancelable: false, ...(emptyDt ? { dataTransfer: emptyDt } : {}) }));
      if (emptyDt) {
        target.dispatchEvent(new DragEvt('drop', { bubbles: true, cancelable: true, dataTransfer: emptyDt }));
      }
    } else if (Evt) {
      target.dispatchEvent(new Evt('dragleave', { bubbles: true, cancelable: true }));
      target.dispatchEvent(new Evt('dragend', { bubbles: true }));
    }
  } catch {}
}

function composerForwardViaSyntheticEvent(type, target, doc, files) {
  if (!target || typeof target.dispatchEvent !== 'function' || !files?.length) return false;
  const view = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const EventCtor = type === 'paste'
    ? view?.ClipboardEvent || globalThis.ClipboardEvent
    : view?.DragEvent || globalThis.DragEvent;
  const DT = view?.DataTransfer || (typeof DataTransfer === 'function' ? DataTransfer : null);
  if (!EventCtor || !DT) return false;
  try {
    const dt = new DT();
    for (const file of files) dt.items.add(file);
    const init = type === 'paste' ? { clipboardData: dt } : { dataTransfer: dt };
    target.dispatchEvent(new EventCtor(type, { bubbles: true, cancelable: true, ...init }));
    return true;
  } catch {
    return false;
  }
}

export function installComposerOversizedDrop(document, {
  enabled,
  isSupported,
  maxBytes = COMPOSER_OVERSIZED_THRESHOLD_BYTES,
  getPathForFile,
  nativeHandlesNonMediaOversized,
  canInsertReference,
  canInsertDirectory,
  getAttachmentCount,
  statPaths,
  readClipboardFiles,
  insertText,
  insertReferences,
  forwardNormalFiles,
  canReplayFiles,
  text,
  notify,
  signal
} = {}) {
  if (!document?.addEventListener) return;
  let internalDragActive = false;
  let bypassingSyntheticEvent = false;

  const label = (zh, en) => typeof text === 'function' ? text(zh, en) : en;

  const runBypassing = fn => {
    bypassingSyntheticEvent = true;
    try { return fn(); }
    finally { bypassingSyntheticEvent = false; }
  };

  const onDragStart = () => {
    internalDragActive = true;
  };
  const onDragEnd = () => {
    internalDragActive = false;
  };

  const reportFailure = (type, message) => {
    if (signal?.aborted) return;
    notify?.({
      title: label('引用到输入框失败', 'Failed to attach file'),
      message: String(message || ''),
      tag: `agy-composer-oversized-${type}-error`
    });
  };

  const forwardFiles = async (files, composerTarget, eventTarget, type) => {
    let replayed = false;
    const isOriginalTarget = canReplayFiles?.(composerTarget);
    const canDispatch = () => eventTarget?.isConnected !== false && composerTarget?.isConnected !== false &&
      (!isOriginalTarget || isOriginalTarget());
    try {
      if (!files.length) return;
      if (typeof forwardNormalFiles === 'function') {
        const result = await forwardNormalFiles(files, composerTarget);
        if (signal?.aborted || (result !== false && result?.ok !== false)) return;
      }
      if (canDispatch()) {
        replayed = runBypassing(() => composerForwardViaSyntheticEvent(type, eventTarget, document, files));
      }
      if (type === 'paste' && !replayed) reportFailure(type, files.map(file => file.name).join(', '));
    } catch (error) {
      reportFailure(type, error?.message);
    } finally {
      if (type === 'drop' && !replayed && !signal?.aborted && canDispatch()) {
        runBypassing(() => composerDismissNativeOverlay(eventTarget, document));
      }
    }
  };

  const insertMentions = async (entries, composerTarget, type) => {
    try {
      await insertReferences(entries, composerTarget);
      if (signal?.aborted) return;
      const oversizedEntries = entries.filter(item => item.oversized !== false);
      if (oversizedEntries.length) {
        notify?.({
          title: oversizedEntries.length === 1
            ? label('大文件已作为引用插入', 'Large file inserted as reference')
            : label('已作为引用插入大文件', 'Large files inserted as references'),
          message: oversizedEntries.map(item => item.name || item.path).filter(Boolean).join(', '),
          tag: `agy-composer-oversized-${type}`
        });
      }
      const overLimit = entries.filter(item => item.overLimit);
      if (overLimit.length) {
        notify?.({
          title: label('附件已满，其余文件已作为引用插入', 'Attachment limit reached. The other files were inserted as references'),
          message: overLimit.map(item => item.name || item.path).filter(Boolean).join(', '),
          tag: `agy-composer-limit-${type}`
        });
      }
    } catch (error) {
      reportFailure(type, error?.message);
    }
  };

  // The browser does not say whether a pasted path is a folder, so ask the host.
  const resolveFolders = async plan => {
    const unknown = [...plan.refs, ...plan.files.map(file => ({ file, ...composerLocalFile(file, getPathForFile) }))]
      .filter(item => item.uri && !item.isDirectory && !item.file.type);
    if (!unknown.length || typeof statPaths !== 'function') return plan;
    let folders;
    try {
      folders = new Set((await statPaths(unknown.map(item => item.path))).filter(item => item?.isDirectory).map(item => item.uri));
    } catch { return plan; }
    const found = unknown.filter(item => folders.has(item.uri));
    const taken = new Set(found.map(item => item.file));
    return {
      refs: [...plan.refs.filter(item => !taken.has(item.file)), ...found.map(item => composerReference(item.file, item, { isDirectory: true }))],
      files: plan.files.filter(file => !taken.has(file))
    };
  };

  const readCopiedFiles = async (transfer, plan, attachmentCount) => {
    let copied = [];
    try { copied = await readClipboardFiles(); } catch {}
    if (!Array.isArray(copied) || !copied.length) return null;
    const known = new Map([...plan.refs.map(item => item.file), ...plan.files]
      .map(file => [composerLocalFile(file, getPathForFile).uri, file]).filter(([uri]) => uri));
    let slots = Math.max(0, COMPOSER_MAX_ATTACHMENTS - attachmentCount);
    const refs = [], files = [];
    for (const item of copied) {
      const file = known.get(item.uri);
      const oversized = plan.refs.find(ref => ref.uri === item.uri);
      if (oversized) refs.push(oversized);
      else if (file && !item.isDirectory && composerAttachesNatively(file)) {
        if (slots > 0) { slots--; files.push(file); }
        else refs.push(composerReference({ name: item.name, size: item.size }, item, { isDirectory: false, overLimit: true }));
      } else {
        refs.push(composerReference({ name: item.name, size: item.size }, item, { isDirectory: item.isDirectory === true }));
      }
    }
    return { refs, files };
  };

  const onFileTransfer = async event => {
    if (bypassingSyntheticEvent) return;
    const type = event.type;
    const isPaste = type === 'paste';
    const wasInternal = internalDragActive;
    if (!isPaste) internalDragActive = false;
    if (event.defaultPrevented) return;
    if (typeof enabled === 'function' && !enabled()) return;
    if (typeof isSupported === 'function' && !isSupported()) return;
    const transfer = isPaste ? event.clipboardData : event.dataTransfer;
    if (!transfer || (!isPaste && !isComposerExternalFileDrag(transfer, wasInternal))) return;

    const composerTarget = isPaste
      ? findComposerPasteTarget(event.target)
      : findComposerDropTarget(document, event.target, event);
    if (!composerTarget) return;

    // Must read DataTransfer files and paths synchronously before any await.
    const attachmentCount = Number(getAttachmentCount?.(composerTarget)) || 0;
    let plan = planComposerTransfer(transfer, {
      getPathForFile,
      maxBytes,
      localPaths: nativeHandlesNonMediaOversized?.(composerTarget) === true,
      canInsertDirectory: canInsertDirectory?.(composerTarget) === true,
      attachmentCount,
      isPaste
    });
    if (!plan.takeOver || (plan.probeClipboard && typeof readClipboardFiles !== 'function') || typeof insertReferences !== 'function') return;
    if (typeof canInsertReference === 'function' && !canInsertReference(composerTarget)) return;

    event.preventDefault?.();
    if (isPaste && event.stopImmediatePropagation) event.stopImmediatePropagation();
    else event.stopPropagation?.();

    // Both native calls must resolve the editor before an upload can outlive this chat.
    const eventTarget = isPaste ? composerTarget : event.target || composerTarget;
    let pastedText = '';
    if (isPaste) {
      const isOriginalTarget = canReplayFiles?.(composerTarget);
      if (plan.probeClipboard) {
        const plainText = String(transfer.getData?.('text/plain') || '');
        const copied = await readCopiedFiles(transfer, plan, attachmentCount);
        if (copied) plan = copied;
        else if (plainText) pastedText = plainText;
      } else if (canInsertDirectory?.(composerTarget) === true) {
        plan = await resolveFolders(plan);
      }
      if (signal?.aborted || composerTarget.isConnected === false || (isOriginalTarget && !isOriginalTarget())) return;
    }
    if (pastedText) insertText?.(composerTarget, pastedText);
    await Promise.all([
      forwardFiles(plan.files, composerTarget, eventTarget, type),
      plan.refs.length ? insertMentions(plan.refs, composerTarget, type) : undefined
    ]);
  };

  document.addEventListener('dragstart', onDragStart, { capture: true, signal });
  document.addEventListener('dragend', onDragEnd, { capture: true, signal });
  document.addEventListener('drop', onFileTransfer, { capture: true, signal });
  document.addEventListener('paste', onFileTransfer, { capture: true, signal });
  const win = document.defaultView || (typeof window !== 'undefined' ? window : null);
  win?.addEventListener?.('blur', onDragEnd, { signal });
}
