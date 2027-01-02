import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
  statSync
} from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';
import { resolveVerifiedLocalFilePath } from './launcher.mjs';

export const SPREADSHEET_EXTENSIONS = Object.freeze(['.xlsx', '.csv', '.tsv']);
export const DOCUMENT_EXTENSIONS = Object.freeze(['.docx']);
export const OFFICE_EXTENSIONS = Object.freeze([...SPREADSHEET_EXTENSIONS, ...DOCUMENT_EXTENSIONS]);

export const MAX_OFFICE_FILE_BYTES = 32 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 4000;
export const MAX_ZIP_ENTRY_UNCOMPRESSED = 32 * 1024 * 1024;
export const MAX_ZIP_TOTAL_UNCOMPRESSED = 64 * 1024 * 1024;
export const DEFAULT_PAGE_ROWS = 200;
export const MAX_PAGE_ROWS = 1000;
export const DEFAULT_CHUNK_BYTES = 512 * 1024;

const MAX_XLSX_ROWS = 1048576;
const MAX_XLSX_COLUMNS = 16384;
const MAX_XLSX_PREVIEW_COLUMNS = 256;
const WORKSPACE_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'out',
  'target',
  '__pycache__',
  '.venv',
  'venv',
  '.cache',
  '.turbo'
]);

const BUILTIN_DATE_FMT_IDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22,
  27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58
]);

const BUILTIN_NUM_FMTS = new Map([
  [1, '0'],
  [2, '0.00'],
  [3, '#,##0'],
  [4, '#,##0.00'],
  [9, '0%'],
  [10, '0.00%'],
  [11, '0.00E+00'],
  [14, 'yyyy-mm-dd'],
  [15, 'd-mmm-yy'],
  [16, 'd-mmm'],
  [17, 'mmm-yy'],
  [18, 'h:mm AM/PM'],
  [19, 'h:mm:ss AM/PM'],
  [20, 'h:mm'],
  [21, 'h:mm:ss'],
  [22, 'yyyy-mm-dd h:mm']
]);

/**
 * 识别路径或 file:// URI 的 Office 类型信息。
 */
export function classifyOfficeFile(target) {
  const raw = String(target || '').trim();
  if (!raw) {
    return { supported: false, ext: '', kind: '', format: '' };
  }
  const clean = raw.split('#')[0].split('?')[0];
  const ext = extname(clean).toLowerCase();
  if (!OFFICE_EXTENSIONS.includes(ext)) {
    return { supported: false, ext, kind: '', format: '' };
  }
  const format = ext.slice(1);
  const kind = SPREADSHEET_EXTENSIONS.includes(ext) ? 'spreadsheet' : 'document';
  return {
    supported: true,
    ext,
    kind,
    format
  };
}

export function isOfficeFile(target) {
  return classifyOfficeFile(target).supported;
}

/**
 * 将工作区或文件引用解析为本地绝对路径。
 */
export async function resolveOfficeLocalPath(uriOrPath, { platform = process.platform } = {}) {
  const raw = String(uriOrPath || '').trim();
  if (!raw) throw new Error('文件路径不能为空');
  if (/^file:\/\//i.test(raw)) {
    return resolveVerifiedLocalFilePath(raw, { platform, stripColonLine: false });
  }
  if (!isAbsolute(raw)) throw new Error('Office 文件路径必须是本地绝对路径');
  return resolve(raw);
}

/**
 * Roots enter through host integrations only. Relative paths and remote URL
 * schemes cannot become workspace roots.
 */
function canonicalWorkspaceRoots(allowedWorkspaceRoots) {
  if (!Array.isArray(allowedWorkspaceRoots)) return [];
  const roots = new Map();
  for (const value of allowedWorkspaceRoots) {
    if (typeof value !== 'string') continue;
    try {
      const local = /^file:\/\//i.test(value) ? fileURLToPath(value) : value;
      if (!isAbsolute(local)) continue;
      const root = realpathSync(local);
      if (statSync(root).isDirectory()) roots.set(resolve(local), root);
    } catch {
      // Closed and unavailable workspaces do not confer access.
    }
  }
  return [...roots];
}

function isWithinRoot(root, path) {
  const rel = relative(root, path);
  return Boolean(rel) && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

function assertWorkspacePath(path, roots, allowAlias = false) {
  if (!roots.some(([alias, root]) => isWithinRoot(root, path) || (allowAlias && isWithinRoot(alias, path)))) {
    const error = new Error('仅允许预览当前工作区内的 Office 文件');
    error.code = 'OFFICE_WORKSPACE';
    throw error;
  }
}

function scopedOfficePath(filePath, roots) {
  if (!isAbsolute(filePath)) throw new Error('Office 文件路径必须是本地绝对路径');
  assertWorkspacePath(resolve(filePath), roots, true);
  const path = realpathSync(filePath);
  assertWorkspacePath(path, roots);
  if (!classifyOfficeFile(pathToFileURL(path).href).supported) throw new Error('不支持的 Office 文件格式');
  return path;
}

export async function resolveWorkspaceScopedFilePath(uriOrPath, { allowedWorkspaceRoots, platform = process.platform } = {}) {
  const candidate = await resolveOfficeLocalPath(uriOrPath, { platform });
  const path = scopedOfficePath(candidate, canonicalWorkspaceRoots(allowedWorkspaceRoots));
  if (!statSync(path).isFile()) throw new Error('目标路径不是文件');
  return path;
}



/**
 * 扫描当前工作区内的 Office 文档与表格文件。
 */
export async function listWorkspaceOfficeFiles({ allowedWorkspaceRoots, maxDepth = 6, maxFiles = 300 } = {}) {
  const results = [];
  const seenFiles = new Set();

  for (const rootPath of new Set(canonicalWorkspaceRoots(allowedWorkspaceRoots).map(([, root]) => root))) {
    const wsName = basename(rootPath) || rootPath;
    const walk = (dir, depth) => {
      if (depth > maxDepth || results.length >= maxFiles) return;
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (results.length >= maxFiles) break;
        if (entry.name.startsWith('~$') || entry.name.startsWith('.~')) continue;
        const full = join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (WORKSPACE_SKIP_DIRS.has(entry.name)) continue;
          walk(full, depth + 1);
          continue;
        }
        if (!entry.isFile()) continue;
        const meta = classifyOfficeFile(entry.name);
        if (!meta.supported) continue;
        let real;
        let st;
        try {
          real = realpathSync(full);
          if (!isWithinRoot(rootPath, real)) continue;
          st = statSync(real);
        } catch {
          continue;
        }
        if (seenFiles.has(real)) continue;
        seenFiles.add(real);
        results.push({
          uri: pathToFileURL(real).href,
          path: real,
          relativePath: relative(rootPath, real).split(sep).join('/'),
          workspaceName: wsName,
          name: entry.name,
          ext: meta.ext,
          kind: meta.kind,
          format: meta.format,
          size: st.size,
          mtimeMs: Math.trunc(st.mtimeMs)
        });
      }
    };
    walk(rootPath, 0);
  }

  results.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
  return results;
}

export function statOfficeFile(filePath, { allowedWorkspaceRoots } = {}) {
  try {
    const path = scopedOfficePath(filePath, canonicalWorkspaceRoots(allowedWorkspaceRoots));
    const st = statSync(path);
    if (!st.isFile()) return { exists: false, mtimeMs: 0, size: 0, stamp: '0:0' };
    const mtimeMs = Math.trunc(st.mtimeMs);
    return { exists: true, mtimeMs, size: st.size, stamp: `${mtimeMs}:${st.size}` };
  } catch {
    return { exists: false, mtimeMs: 0, size: 0, stamp: '0:0' };
  }
}

/* ========================================================================== */
/* 安全 ZIP 解析器（零外部依赖，防 Zip Bomb 与路径穿越）                          */
/* ========================================================================== */

const zipNameDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const ZIP_EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ZIP_DESCRIPTOR_FLAG = 8;
const ZIP_SUPPORTED_FLAGS = 0x080e;

function findEocdOffset(buf) {
  // JSZip uses the last signature. Reject comments that would give the
  // browser and server different end-of-directory records.
  const offset = buf.lastIndexOf(ZIP_EOCD_SIGNATURE);
  if (offset < 0 || offset + 22 > buf.length || offset + 22 + buf.readUInt16LE(offset + 20) !== buf.length) {
    throw new Error('无效的 ZIP 目录结构');
  }
  return offset;
}

function isSafeZipEntryName(name) {
  if (!name || name.length > 512 || /[\\:\x00-\x1f\x7f]/.test(name)) return false;
  return name.replace(/\/$/, '').split('/').every(part => part && part !== '.' && part !== '..');
}

function validateZipExtraFields(buf, start, end, name) {
  while (start < end) {
    if (start + 4 > end) throw new Error('ZIP 扩展字段损坏');
    const id = buf.readUInt16LE(start);
    const dataStart = start + 4;
    start = dataStart + buf.readUInt16LE(start + 2);
    if (start > end || id === 0x0001) throw new Error('不支持的 ZIP 扩展字段');
    // JSZip honors Info-ZIP Unicode names. Require them to agree byte for byte.
    if (id === 0x7075 && (start - dataStart < 5 || buf[dataStart] !== 1 ||
        buf.readUInt32LE(dataStart + 1) !== crc32(name) || !buf.subarray(dataStart + 5, start).equals(name))) {
      throw new Error('ZIP 扩展路径与条目名称不匹配');
    }
  }
}

export function readZipEntries(buffer) {
  if (buffer.byteLength > MAX_OFFICE_FILE_BYTES) throw new Error('压缩文档超过预览体积上限');
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 22) throw new Error('无效的压缩文档');
  const eocd = findEocdOffset(buf);
  const total = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (total > MAX_ZIP_ENTRIES) throw new Error('压缩文档包含过多条目，已拒绝解析');
  if (buf.readUInt32LE(eocd + 4) !== 0 || buf.readUInt16LE(eocd + 8) !== total || cdOffset + cdSize !== eocd) {
    throw new Error('不支持多磁盘、ZIP64 或目录边界异常的 ZIP');
  }

  const entries = new Map();
  let cursor = cdOffset;
  let declaredTotal = 0;
  for (let i = 0; i < total; i++) {
    if (cursor + 46 > eocd || buf.readUInt32LE(cursor) !== 0x02014b50) throw new Error('ZIP 中央目录记录损坏');
    const flags = buf.readUInt16LE(cursor + 8);
    const compression = buf.readUInt16LE(cursor + 10);
    const checksum = buf.readUInt32LE(cursor + 16);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const rawNameEnd = cursor + 46 + buf.readUInt16LE(cursor + 28);
    const extraEnd = rawNameEnd + buf.readUInt16LE(cursor + 30);
    const recordEnd = extraEnd + buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    if (recordEnd > eocd || buf.readUInt16LE(cursor + 34) !== 0) throw new Error('ZIP 条目长度或磁盘编号无效');
    if ((flags & ~ZIP_SUPPORTED_FLAGS) || (compression !== 0 && compression !== 8)) {
      throw new Error('不支持的 ZIP 压缩方式或标志');
    }
    const rawName = buf.subarray(cursor + 46, rawNameEnd);
    const name = zipNameDecoder.decode(rawName);
    if (!isSafeZipEntryName(name) || entries.has(name)) throw new Error('ZIP 包含不安全路径或重复条目');
    validateZipExtraFields(buf, rawNameEnd, extraEnd, rawName);
    if (uncompressedSize > MAX_ZIP_ENTRY_UNCOMPRESSED) throw new Error('ZIP 条目解压后超过安全体积限制');
    declaredTotal += uncompressedSize;
    if (declaredTotal > MAX_ZIP_TOTAL_UNCOMPRESSED) throw new Error('ZIP 解压总体积超过安全限制');

    const off = localHeaderOffset;
    if (off + 30 > cdOffset || buf.readUInt32LE(off) !== 0x04034b50 ||
        buf.readUInt16LE(off + 6) !== flags || buf.readUInt16LE(off + 8) !== compression) {
      throw new Error('ZIP 本地头与中央目录不匹配');
    }
    const localNameEnd = off + 30 + buf.readUInt16LE(off + 26);
    const dataStart = localNameEnd + buf.readUInt16LE(off + 28);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > cdOffset || !buf.subarray(off + 30, localNameEnd).equals(rawName)) {
      throw new Error('ZIP 本地路径或数据边界与中央目录不匹配');
    }
    validateZipExtraFields(buf, localNameEnd, dataStart, rawName);
    const hasDescriptor = Boolean(flags & ZIP_DESCRIPTOR_FLAG);
    const localValues = [buf.readUInt32LE(off + 14), buf.readUInt32LE(off + 18), buf.readUInt32LE(off + 22)];
    const expected = [checksum, compressedSize, uncompressedSize];
    if (localValues.some((value, index) => value !== expected[index] && !(hasDescriptor && value === 0))) {
      throw new Error('ZIP 本地头与中央目录不匹配');
    }
    entries.set(name, { name, compression, checksum, compressedSize, uncompressedSize, localHeaderOffset, dataStart, dataEnd, hasDescriptor });
    cursor = recordEnd;
  }
  if (cursor !== eocd) throw new Error('ZIP 中央目录长度不匹配');

  const ordered = [...entries.values()].sort((a, b) => a.localHeaderOffset - b.localHeaderOffset);
  if ((ordered[0]?.localHeaderOffset ?? 0) !== 0 || (!ordered.length && cdOffset !== 0)) throw new Error('ZIP 本地记录起点无效');
  for (let i = 0; i < ordered.length; i++) {
    const entry = ordered[i];
    const end = ordered[i + 1]?.localHeaderOffset ?? cdOffset;
    if (entry.hasDescriptor) {
      const length = end - entry.dataEnd;
      const descriptor = entry.dataEnd + (length === 16 ? 4 : 0);
      if ((length !== 12 && length !== 16) ||
          (length === 16 && buf.readUInt32LE(entry.dataEnd) !== 0x08074b50) ||
          buf.readUInt32LE(descriptor) !== entry.checksum ||
          buf.readUInt32LE(descriptor + 4) !== entry.compressedSize ||
          buf.readUInt32LE(descriptor + 8) !== entry.uncompressedSize) {
        throw new Error('ZIP 数据描述符与中央目录不匹配');
      }
    } else if (entry.dataEnd !== end) {
      throw new Error('ZIP 本地记录重叠或包含未登记数据');
    }
  }
  return entries;
}

export function extractZipEntry(buffer, entry, remainingBytes = MAX_ZIP_TOTAL_UNCOMPRESSED) {
  const compressed = buffer.subarray(entry.dataStart, entry.dataEnd);
  // The declared size is a tighter bound when available. Allow one byte for
  // empty entries because zlib requires maxOutputLength to be greater than zero.
  const limit = Math.min(entry.uncompressedSize, MAX_ZIP_ENTRY_UNCOMPRESSED, remainingBytes);
  let bytes = compressed;
  if (entry.compression === 8) {
    try {
      const inflated = inflateRawSync(compressed, { maxOutputLength: Math.max(1, limit), info: true });
      if (inflated.engine.bytesWritten !== compressed.length) throw new Error('ZIP 压缩流包含额外数据');
      bytes = inflated.buffer;
    } catch (cause) {
      throw new Error('ZIP 实际解压数据超过安全限制或压缩流无效', { cause });
    }
  }
  if (bytes.length > limit || bytes.length !== entry.uncompressedSize || crc32(bytes) !== entry.checksum) {
    throw new Error('ZIP 实际解压数据与声明的长度或校验和不匹配');
  }
  return bytes;
}

function validateZipBytes(buffer, entries, retainedBytes) {
  let remainingBytes = MAX_ZIP_TOTAL_UNCOMPRESSED;
  for (const entry of entries.values()) {
    const bytes = retainedBytes?.get(entry.name) ?? extractZipEntry(buffer, entry, remainingBytes);
    remainingBytes -= bytes.length;
    if (retainedBytes?.has(entry.name)) retainedBytes.set(entry.name, bytes);
  }
}



/* ========================================================================== */
/* XML 辅助与 XLSX 原生解析                                                    */
/* ========================================================================== */

function decodeXmlEntities(text) {
  if (!text || !text.includes('&')) return text || '';
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity) => {
    if (entity === 'amp') return '&';
    if (entity === 'lt') return '<';
    if (entity === 'gt') return '>';
    if (entity === 'quot') return '"';
    if (entity === 'apos') return "'";
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const cp = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (entity.startsWith('#')) {
      const cp = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    return _;
  });
}

function parseXmlAttrs(attrText) {
  const attrs = Object.create(null);
  if (!attrText) return attrs;
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = re.exec(attrText)) !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function findTagMatches(xml, localTagName) {
  const openRe = new RegExp(`<(?:[\\w.-]+:)?${localTagName}(?=[\\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*?)(\\/?)>`, 'g');
  const closeRe = new RegExp(`</(?:[\\w.-]+:)?${localTagName}>`, 'g');
  const out = [];
  let m;
  while ((m = openRe.exec(xml)) !== null) {
    const rawAttr = m[1] || '';
    const selfClosing = m[2] === '/' || /\/\s*$/.test(rawAttr);
    const attrs = parseXmlAttrs(selfClosing ? rawAttr.replace(/\/\s*$/, '') : rawAttr);
    if (selfClosing) {
      out.push({ attrs, body: '' });
      continue;
    }
    closeRe.lastIndex = openRe.lastIndex;
    const cm = closeRe.exec(xml);
    if (!cm) {
      out.push({ attrs, body: '' });
      break;
    }
    out.push({ attrs, body: xml.slice(openRe.lastIndex, cm.index) });
    openRe.lastIndex = closeRe.lastIndex;
  }
  return out;
}

function extractInlineText(xmlFragment) {
  if (!xmlFragment) return '';
  // 移除拼音注音块 <rPh>...</rPh>
  const cleaned = xmlFragment.replace(/<(?:[\w.-]+:)?rPh\b[^>]*>[\s\S]*?<\/(?:[\w.-]+:)?rPh>/g, '');
  const parts = [];
  for (const tTag of findTagMatches(cleaned, 't')) {
    if (tTag.body) parts.push(decodeXmlEntities(tTag.body));
  }
  return parts.join('');
}

function normalizeZipPath(baseDir, target) {
  const clean = String(target || '').replaceAll('\\', '/');
  if (!clean) return '';
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : [];
  for (const part of clean.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function columnLettersToIndex(letters) {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      col = col * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      col = col * 26 + (code - 96);
    }
  }
  return col - 1;
}

export function columnIndexToLetters(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || 'A';
}

function parseCellRef(ref) {
  const m = /^([A-Za-z]{1,3})(\d{1,7})$/.exec(String(ref || '').trim());
  if (!m) return null;
  const col = columnLettersToIndex(m[1]);
  const row = Number(m[2]) - 1;
  return col < MAX_XLSX_COLUMNS && row >= 0 && row < MAX_XLSX_ROWS ? { col, row } : null;
}

function isLikelyDateFormatCode(formatCode) {
  if (!formatCode) return false;
  // 剔除引号内字面量与颜色/条件方括号
  const stripped = String(formatCode)
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '');
  return /[ymdhsa]/i.test(stripped) && !/^(?:General|@|[#0.,E+%-]+)$/i.test(stripped);
}

function excelSerialToDateString(serial, { date1904 = false, formatCode = '' } = {}) {
  if (!Number.isFinite(serial)) return String(serial);
  let days = serial;
  if (!date1904) {
    // Excel 1900 闰年 bug（把 1900-02-29 算作第 60 天）
    if (days >= 60) days -= 1;
    days -= 1;
  }
  const baseMs = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1900, 0, 1);
  const ms = Math.round(baseMs + days * 86400000);
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) return String(serial);

  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  const ss = String(dt.getUTCSeconds()).padStart(2, '0');

  const lowerFmt = String(formatCode || '').toLowerCase();
  const hasTime = (serial % 1 !== 0) || /[hs]/.test(lowerFmt.replace(/"[^"]*"/g, ''));
  const hasDate = serial >= 1 && (!/^[hs:\s.amp/]+$/.test(lowerFmt.replace(/"[^"]*"/g, '')));
  if (hasDate && hasTime) return `${yyyy}-${mm}-${dd} ${hh}:${mi}${ss !== '00' ? ':' + ss : ''}`;
  if (hasTime && !hasDate) return `${hh}:${mi}${ss !== '00' ? ':' + ss : ''}`;
  return `${yyyy}-${mm}-${dd}`;
}

function splitExcelFormatSections(formatCode) {
  const sections = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < formatCode.length; i++) {
    const ch = formatCode[i];
    if (ch === '\\' && i + 1 < formatCode.length) {
      cur += ch + formatCode[++i];
      continue;
    }
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes && ch === ';') {
      sections.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  sections.push(cur);
  return sections;
}

function formatNumericValue(num, styleInfo, { date1904 = false } = {}) {
  if (!Number.isFinite(num)) return { text: '', type: 'empty' };
  if (styleInfo?.isDate) {
    return {
      text: excelSerialToDateString(num, { date1904, formatCode: styleInfo.formatCode }),
      type: 'date'
    };
  }
  const rawFmt = styleInfo?.formatCode || '';
  const sections = rawFmt ? splitExcelFormatSections(rawFmt) : [];
  let fmt = rawFmt;
  let useAbs = false;
  if (sections.length > 1) {
    if (num > 0) fmt = sections[0];
    else if (num < 0) { fmt = sections[1]; useAbs = true; }
    else fmt = sections[2] ?? sections[0];
  }
  // 剥离条件/颜色/区域方括号并提取 [$symbol-locale] 货币符号
  let localeCurrency = '';
  const withoutBrackets = fmt.replace(/\[([^\]]*)\]/g, (_, inner) => {
    if (inner.startsWith('$') && !localeCurrency) {
      localeCurrency = inner.slice(1).split('-')[0] || '';
    }
    return '';
  });
  // 去掉填充占位符 *. 与留白占位符 _.
  const cleanedFmt = withoutBrackets
    .replace(/\*./g, '')
    .replace(/_./g, '');
  const strippedTokens = cleanedFmt
    .replace(/"([^"]*)"/g, '')
    .replace(/\\./g, '');
  if (strippedTokens.includes('%')) {
    const decimalsMatch = /\.([0#]+)/.exec(strippedTokens);
    const digits = decimalsMatch ? decimalsMatch[1].length : 0;
    return { text: `${(num * 100).toFixed(digits)}%`, type: 'number' };
  }
  // 去除浮点的 1e-12 尾数误差
  const clean = Math.abs(num) < 1e15 ? Number(num.toPrecision(15)) : num;
  const signPrefix = useAbs ? '' : (clean < 0 ? '-' : '');
  const absVal = Math.abs(clean);

  // 展开引号字面量与反斜杠单字符转义
  const unescapedFmt = cleanedFmt
    .replace(/"([^"]*)"/g, '$1')
    .replace(/\\(.)/g, '$1')
    .trim();
  const firstDigit = unescapedFmt.search(/[#0]/);
  if (firstDigit === -1) {
    return { text: String(clean), type: 'number' };
  }
  let lastDigit = firstDigit;
  for (let i = unescapedFmt.length - 1; i >= firstDigit; i--) {
    if (unescapedFmt[i] === '#' || unescapedFmt[i] === '0') {
      lastDigit = i;
      break;
    }
  }
  let rawPrefix = unescapedFmt.slice(0, firstDigit);
  const rawSuffix = unescapedFmt.slice(lastDigit + 1);
  if (localeCurrency && !rawPrefix.includes(localeCurrency)) {
    rawPrefix += localeCurrency;
  }

  if (strippedTokens.includes(',') || /\.[0#]+/.test(strippedTokens)) {
    const decimalsMatch = /\.([0#]+)/.exec(strippedTokens);
    const digits = decimalsMatch ? Math.min(decimalsMatch[1].length, 6) : 0;
    const useGrouping = strippedTokens.includes(',');
    const formatted = absVal.toLocaleString('en-US', {
      useGrouping,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
    return {
      text: `${signPrefix}${rawPrefix}${formatted}${rawSuffix}`,
      type: 'number'
    };
  }
  if (rawPrefix || rawSuffix) {
    return {
      text: `${signPrefix}${rawPrefix}${absVal}${rawSuffix}`,
      type: 'number'
    };
  }
  return { text: String(clean), type: 'number' };
}

function parseStylesXml(xml) {
  const customNumFmts = new Map();
  for (const m of findTagMatches(xml, 'numFmt')) {
    const id = Number.parseInt(m.attrs.numFmtId, 10);
    if (Number.isFinite(id) && m.attrs.formatCode) {
      customNumFmts.set(id, m.attrs.formatCode);
    }
  }
  const cellXfsSection = /<(?:[\w.-]+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?cellXfs>/.exec(xml);
  const cellXfs = [];
  if (cellXfsSection) {
    for (const xf of findTagMatches(cellXfsSection[1], 'xf')) {
      const numFmtId = Number.parseInt(xf.attrs.numFmtId || '0', 10);
      const formatCode = customNumFmts.get(numFmtId) ?? BUILTIN_NUM_FMTS.get(numFmtId) ?? '';
      const isDate = BUILTIN_DATE_FMT_IDS.has(numFmtId) || isLikelyDateFormatCode(formatCode);
      const alignTag = findTagMatches(xf.body, 'alignment')[0];
      cellXfs.push({
        numFmtId,
        formatCode,
        isDate,
        align: alignTag?.attrs?.horizontal || ''
      });
    }
  }
  return cellXfs;
}

function parseSharedStringsXml(xml) {
  const strings = [];
  const siRe = /<(?:[\w.-]+:)?si\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?si>/g;
  let m;
  while ((m = siRe.exec(xml)) !== null) {
    strings.push(extractInlineText(m[1]));
  }
  return strings;
}

function parseWorkbookXml(workbookXml, relsXml) {
  const rels = new Map();
  for (const rel of findTagMatches(relsXml, 'Relationship')) {
    if (rel.attrs.Id && rel.attrs.Target) {
      rels.set(rel.attrs.Id, {
        type: rel.attrs.Type || '',
        target: normalizeZipPath('xl', rel.attrs.Target)
      });
    }
  }

  const pr = findTagMatches(workbookXml, 'workbookPr')[0];
  const date1904 = pr?.attrs?.date1904 === '1' || pr?.attrs?.date1904 === 'true';

  const sheets = [];
  for (const sh of findTagMatches(workbookXml, 'sheet')) {
    const rId = sh.attrs['r:id'] || sh.attrs.id || '';
    const rel = rels.get(rId);
    if (!rel?.target) continue;
    sheets.push({
      name: sh.attrs.name || `Sheet ${sheets.length + 1}`,
      sheetId: sh.attrs.sheetId || '',
      state: sh.attrs.state || 'visible',
      target: rel.target
    });
  }
  return { date1904, sheets };
}

function parseWorksheetXml(sheetXml, { sharedStrings = [], styles = [], date1904 = false } = {}) {
  // 解析列宽
  const colWidths = [];
  const colsMatch = /<(?:[\w.-]+:)?cols\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?cols>/.exec(sheetXml);
  if (colsMatch) {
    for (const col of findTagMatches(colsMatch[1], 'col')) {
      const min = Number.parseInt(col.attrs.min || '0', 10);
      const max = Number.parseInt(col.attrs.max || '0', 10);
      const width = Number.parseFloat(col.attrs.width || '0');
      if (min > 0 && max >= min && Number.isFinite(width) && width > 0) {
        const clampedMax = Math.min(max, MAX_XLSX_PREVIEW_COLUMNS);
        for (let c = min - 1; c < clampedMax; c++) {
          colWidths[c] = Math.round(Math.min(Math.max(width * 8 + 14, 56), 420));
        }
      }
    }
  }

  // 解析冻结窗格
  const pane = findTagMatches(sheetXml, 'pane')[0];
  const frozenRows = pane?.attrs?.ySplit ? Math.max(0, Number.parseInt(pane.attrs.ySplit, 10) || 0) : 0;
  const frozenCols = pane?.attrs?.xSplit ? Math.max(0, Number.parseInt(pane.attrs.xSplit, 10) || 0) : 0;

  // 解析合并单元格
  const merges = [];
  let maxRow = -1;
  let maxCol = -1;
  for (const mc of findTagMatches(sheetXml, 'mergeCell')) {
    const ref = mc.attrs.ref || '';
    const [startRef, endRef] = ref.split(':');
    const s = parseCellRef(startRef);
    const e = parseCellRef(endRef || startRef);
    if (s && e && e.row >= s.row && e.col >= s.col) {
      maxRow = Math.max(maxRow, e.row);
      maxCol = Math.max(maxCol, e.col);
      if (s.col < MAX_XLSX_PREVIEW_COLUMNS) {
        merges.push({ sr: s.row, sc: s.col, er: e.row, ec: Math.min(e.col, MAX_XLSX_PREVIEW_COLUMNS - 1) });
      }
    }
  }

  const autoFilter = findTagMatches(sheetXml, 'autoFilter')[0]?.attrs?.ref || '';

  // 解析行与单元格
  const rowsMap = new Map();

  const sheetDataMatch = /<(?:[\w.-]+:)?sheetData\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?sheetData>/.exec(sheetXml);
  const sheetDataXml = sheetDataMatch ? sheetDataMatch[1] : '';

  let nextRowIndex = 0;
  for (const rowTag of findTagMatches(sheetDataXml, 'row')) {
    const rowAttrs = rowTag.attrs;
    const rowBody = rowTag.body;
    const rowIndex = rowAttrs.r ? Math.max(0, Number.parseInt(rowAttrs.r, 10) - 1) : nextRowIndex;
    if (!Number.isInteger(rowIndex) || rowIndex >= MAX_XLSX_ROWS) continue;
    nextRowIndex = rowIndex + 1;
    if (!rowBody) continue;

    let rowCells = rowsMap.get(rowIndex);
    if (!rowCells) {
      rowCells = new Map();
      rowsMap.set(rowIndex, rowCells);
    }

    let nextColIndex = 0;
    for (const cellTag of findTagMatches(rowBody, 'c')) {
      const cAttrs = cellTag.attrs;
      const cBody = cellTag.body;
      const pos = cAttrs.r ? parseCellRef(cAttrs.r) : null;
      if (cAttrs.r && !pos) continue;
      const colIndex = pos ? pos.col : nextColIndex;
      if (colIndex >= MAX_XLSX_COLUMNS) break;
      const targetRow = pos ? pos.row : rowIndex;
      nextColIndex = colIndex + 1;

      if (targetRow > maxRow) maxRow = targetRow;
      if (colIndex > maxCol) maxCol = colIndex;
      if (colIndex >= MAX_XLSX_PREVIEW_COLUMNS) continue;

      const t = cAttrs.t || 'n';
      const styleIdx = cAttrs.s !== undefined ? Number.parseInt(cAttrs.s, 10) : -1;
      const styleInfo = styleIdx >= 0 ? styles[styleIdx] : null;

      const fTag = findTagMatches(cBody, 'f')[0];
      const formula = fTag ? decodeXmlEntities(fTag.body) : '';
      const vTag = findTagMatches(cBody, 'v')[0];
      const rawVal = vTag ? decodeXmlEntities(vTag.body) : '';

      let value = '';
      let type = 'empty';
      if (t === 's') {
        const idx = Number.parseInt(rawVal, 10);
        value = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        type = 'string';
      } else if (t === 'inlineStr') {
        const isMatch = /<(?:[\w.-]+:)?is\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?is>/.exec(cBody);
        value = isMatch ? extractInlineText(isMatch[1]) : extractInlineText(cBody);
        type = 'string';
      } else if (t === 'str') {
        value = rawVal;
        type = 'string';
      } else if (t === 'b') {
        value = rawVal === '1' || rawVal.toLowerCase() === 'true' ? 'TRUE' : 'FALSE';
        type = 'boolean';
      } else if (t === 'e') {
        value = rawVal || '#ERROR!';
        type = 'error';
      } else if (rawVal !== '') {
        const num = Number(rawVal);
        if (Number.isFinite(num)) {
          const formatted = formatNumericValue(num, styleInfo, { date1904 });
          value = formatted.text;
          type = formatted.type;
        } else {
          value = rawVal;
          type = 'string';
        }
      } else if (formula) {
        value = `=${formula}`;
        type = 'formula';
      }

      if (value !== '' || formula) {
        let targetMap = rowsMap.get(targetRow);
        if (!targetMap) {
          targetMap = new Map();
          rowsMap.set(targetRow, targetMap);
        }
        targetMap.set(colIndex, {
          v: value,
          t: type,
          ...(formula ? { f: formula } : {}),
          ...(styleInfo?.align ? { align: styleInfo.align } : {})
        });
      }
    }
  }

  const totalCols = Math.max(0, maxCol + 1);
  return {
    totalRows: Math.max(0, maxRow + 1),
    totalCols,
    previewCols: Math.min(totalCols, MAX_XLSX_PREVIEW_COLUMNS),
    colWidths,
    frozenRows,
    frozenCols,
    merges,
    autoFilter,
    rowsMap
  };
}

function buildRowPage(sheetData, { rowOffset = 0, rowLimit = DEFAULT_PAGE_ROWS, query = '' } = {}) {
  const safeLimit = Math.min(Math.max(1, Math.trunc(Number(rowLimit) || DEFAULT_PAGE_ROWS)), MAX_PAGE_ROWS);
  const safeOffset = Math.max(0, Math.trunc(Number(rowOffset) || 0));
  const cleanQuery = String(query || '').trim().toLowerCase();
  const previewCols = sheetData.previewCols ?? sheetData.totalCols;
  const totalRows = sheetData.totalRows;

  const extractDenseRow = r => {
    const map = sheetData.rowsMap.get(r);
    const cells = new Array(previewCols);
    for (let c = 0; c < previewCols; c++) {
      cells[c] = map?.get(c) || null;
    }
    return { index: r, cells };
  };

  if (cleanQuery) {
    const matchedIndices = [];
    for (const [r, map] of sheetData.rowsMap) {
      let hit = false;
      for (const cell of map.values()) {
        if (
          String(cell.v || '').toLowerCase().includes(cleanQuery) ||
          (cell.f && String(cell.f).toLowerCase().includes(cleanQuery))
        ) {
          hit = true;
          break;
        }
      }
      if (hit) matchedIndices.push(r);
    }
    matchedIndices.sort((a, b) => a - b);
    const pageIndices = matchedIndices.slice(safeOffset, safeOffset + safeLimit);
    return {
      totalRows,
      matchedRows: matchedIndices.length,
      rowOffset: safeOffset,
      rowLimit: safeLimit,
      rows: pageIndices.map(extractDenseRow)
    };
  }

  const end = Math.min(totalRows, safeOffset + safeLimit);
  const rows = [];
  for (let r = safeOffset; r < end; r++) {
    rows.push(extractDenseRow(r));
  }
  return {
    totalRows,
    matchedRows: totalRows,
    rowOffset: safeOffset,
    rowLimit: safeLimit,
    rows
  };
}

export function parseXlsxBuffer(buffer, { sheetIndex = 0, rowOffset = 0, rowLimit = DEFAULT_PAGE_ROWS, query = '' } = {}) {
  if (buffer.byteLength > MAX_OFFICE_FILE_BYTES) throw new Error('压缩文档超过预览体积上限');
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
  const entries = readZipEntries(buffer);
  const wbEntry = entries.get('xl/workbook.xml');
  const relsEntry = entries.get('xl/_rels/workbook.xml.rels');
  if (!wbEntry || !relsEntry) {
    validateZipBytes(buffer, entries);
    throw new Error('无效的 Excel (.xlsx) 文档：缺少工作簿定义');
  }
  // The validated workbook and relationships identify the one sheet to retain.
  const workbookBytes = extractZipEntry(buffer, wbEntry);
  const relsBytes = extractZipEntry(buffer, relsEntry);
  const workbook = parseWorkbookXml(workbookBytes.toString('utf8'), relsBytes.toString('utf8'));
  const safeSheetIdx = Math.min(Math.max(0, Math.trunc(Number(sheetIndex) || 0)), workbook.sheets.length - 1);
  const activeSheetMeta = workbook.sheets[safeSheetIdx];
  const retainedBytes = new Map([
    ['xl/sharedStrings.xml', undefined],
    ['xl/styles.xml', undefined],
    [wbEntry.name, workbookBytes],
    [relsEntry.name, relsBytes]
  ]);
  if (activeSheetMeta && !retainedBytes.has(activeSheetMeta.target)) retainedBytes.set(activeSheetMeta.target, undefined);
  validateZipBytes(buffer, entries, retainedBytes);
  if (!activeSheetMeta) throw new Error('Excel 文档不包含任何工作表');
  const sheetBytes = retainedBytes.get(activeSheetMeta.target);
  if (!sheetBytes) throw new Error(`找不到工作表数据: ${activeSheetMeta.name}`);
  const sstBytes = retainedBytes.get('xl/sharedStrings.xml');
  const stylesBytes = retainedBytes.get('xl/styles.xml');
  const sharedStrings = sstBytes ? parseSharedStringsXml(sstBytes.toString('utf8')) : [];
  const styles = stylesBytes ? parseStylesXml(stylesBytes.toString('utf8')) : [];
  const parsedSheet = parseWorksheetXml(sheetBytes.toString('utf8'), {
    sharedStrings,
    styles,
    date1904: workbook.date1904
  });
  const paged = buildRowPage(parsedSheet, { rowOffset, rowLimit, query });

  return {
    format: 'xlsx',
    sheets: workbook.sheets.map((s, idx) => ({
      index: idx,
      name: s.name,
      hidden: s.state === 'hidden' || s.state === 'veryHidden'
    })),
    activeSheetIndex: safeSheetIdx,
    activeSheetName: activeSheetMeta.name,
    totalCols: parsedSheet.totalCols,
    ...(parsedSheet.previewCols < parsedSheet.totalCols ? { previewCols: parsedSheet.previewCols } : {}),
    colWidths: parsedSheet.colWidths,
    frozenRows: parsedSheet.frozenRows,
    frozenCols: parsedSheet.frozenCols,
    merges: parsedSheet.merges,
    autoFilter: parsedSheet.autoFilter,
    ...paged
  };
}

/* ========================================================================== */
/* CSV / TSV RFC 4180 解析器                                                   */
/* ========================================================================== */

function detectDelimiter(text, ext) {
  if (ext === '.tsv') return '\t';
  const sampleLines = text.split(/\r\n|\n|\r/, 20).filter(Boolean);
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestScore = -1;
  for (const delim of candidates) {
    let counts = [];
    // A quoted field can span several physical lines in the sample.
    let inQuotes = false;
    for (const line of sampleLines) {
      let count = 0;
      let atFieldStart = !inQuotes;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
          if (ch === '"') {
            if (line[i + 1] === '"') i++;
            else inQuotes = false;
          }
        } else if (ch === '"' && atFieldStart) {
          inQuotes = true;
          atFieldStart = false;
        } else if (candidates.includes(ch)) {
          // Any candidate separator may end a field, so a quote after it can open one.
          if (ch === delim) count++;
          atFieldStart = true;
        } else {
          atFieldStart = false;
        }
      }
      counts.push(count);
    }
    const nonZero = counts.filter(c => c > 0);
    if (!nonZero.length) continue;
    const avg = nonZero.reduce((a, b) => a + b, 0) / counts.length;
    if (avg > bestScore) {
      bestScore = avg;
      best = delim;
    }
  }
  return best;
}

function decodeDelimitedText(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  let text = '';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      text = new TextDecoder('gb18030').decode(buf);
    } catch {
      text = buf.toString('utf8');
    }
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

export function parseDelimitedBuffer(buffer, { ext = '.csv', rowOffset = 0, rowLimit = DEFAULT_PAGE_ROWS, query = '' } = {}) {
  const text = decodeDelimitedText(buffer);
  const delimiter = detectDelimiter(text, ext);

  const rawRows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  // Only a quote that opens a field starts a quoted field. A quote inside an
  // unquoted field, as in 27" monitor, is a literal character.
  let atFieldStart = true;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
      atFieldStart = true;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rawRows.push(row);
      row = [];
      field = '';
      atFieldStart = true;
    } else {
      field += ch;
      atFieldStart = false;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rawRows.push(row);
  }
  // 去掉末尾纯空行
  while (rawRows.length > 0 && rawRows[rawRows.length - 1].length === 1 && rawRows[rawRows.length - 1][0] === '') {
    rawRows.pop();
  }

  let totalCols = 0;
  for (const r of rawRows) {
    if (r.length > totalCols) totalCols = r.length;
  }

  const rowsMap = new Map();
  for (let r = 0; r < rawRows.length; r++) {
    const cols = rawRows[r];
    const map = new Map();
    for (let c = 0; c < cols.length; c++) {
      const val = cols[c];
      if (val !== '') {
        const isNum = /^-?\d+(?:\.\d+)?$/.test(val.trim());
        map.set(c, { v: val, t: isNum ? 'number' : 'string' });
      }
    }
    if (map.size > 0) rowsMap.set(r, map);
  }

  const sheetData = {
    totalRows: rawRows.length,
    totalCols,
    colWidths: [],
    frozenRows: rawRows.length > 1 ? 1 : 0,
    frozenCols: 0,
    merges: [],
    autoFilter: '',
    rowsMap
  };
  const paged = buildRowPage(sheetData, { rowOffset, rowLimit, query });

  return {
    format: ext === '.tsv' ? 'tsv' : 'csv',
    delimiter,
    sheets: [{ index: 0, name: ext === '.tsv' ? 'TSV' : 'CSV', hidden: false }],
    activeSheetIndex: 0,
    activeSheetName: ext === '.tsv' ? 'TSV' : 'CSV',
    totalCols,
    colWidths: [],
    frozenRows: sheetData.frozenRows,
    frozenCols: 0,
    merges: [],
    autoFilter: '',
    ...paged
  };
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const OPEN_READ_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

function sameFileVersion(a, b) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size &&
    a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}

/**
 * Bound allocation and reads by the opened file's size. Check the descriptor
 * again after reading to reject truncation, growth and concurrent edits.
 */
function readBoundedSnapshot(path, maxBytes, verifyPath) {
  const fd = openSync(path, OPEN_READ_FLAGS);
  try {
    const st = fstatSync(fd, { bigint: true });
    if (!st.isFile()) throw new Error('目标路径不是文件');
    if (st.size > BigInt(maxBytes)) throw new Error('文件超过预览体积上限');
    verifyPath?.(st);
    const size = Number(st.size);
    const buffer = Buffer.allocUnsafe(size + 1);
    let filled = 0;
    while (filled < buffer.length) {
      const read = readSync(fd, buffer, filled, buffer.length - filled, filled);
      if (!read) break;
      filled += read;
    }
    const after = fstatSync(fd, { bigint: true });
    if (filled !== size || !sameFileVersion(st, after)) {
      throw new Error('文件在读取期间已更改，请重新加载预览');
    }
    return { path, size, mtimeMs: Number(st.mtimeMs), buffer: buffer.subarray(0, size) };
  } finally {
    closeSync(fd);
  }
}

function readOfficeSnapshot(path, roots, expected) {
  const snapshot = readBoundedSnapshot(path, MAX_OFFICE_FILE_BYTES, opened => {
    const currentPath = realpathSync(path);
    assertWorkspacePath(currentPath, roots);
    const current = lstatSync(currentPath, { bigint: true });
    if (!sameFileVersion(current, opened) || (expected && !sameFileVersion(expected, opened))) {
      throw new Error('Office 文件路径在读取前已更改');
    }
  });
  return { ...snapshot, name: basename(path), ...classifyOfficeFile(pathToFileURL(path).href) };
}

export function parseSpreadsheetFile(filePath, {
  allowedWorkspaceRoots, sheetIndex = 0, rowOffset = 0, rowLimit = DEFAULT_PAGE_ROWS, query = ''
} = {}) {
  const roots = canonicalWorkspaceRoots(allowedWorkspaceRoots);
  const path = scopedOfficePath(filePath, roots);
  const { buffer, ext, kind, name, size, mtimeMs } = readOfficeSnapshot(path, roots);
  if (kind !== 'spreadsheet') throw new Error('不支持的表格文件格式');
  const parsed = ext === '.xlsx'
    ? parseXlsxBuffer(buffer, { sheetIndex, rowOffset, rowLimit, query })
    : parseDelimitedBuffer(buffer, { ext, rowOffset, rowLimit, query });
  return { ...parsed, path, name, size, mtimeMs };
}

function validateDocx(buffer) {
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('无效的 .docx 文件（非有效 ZIP 压缩头）');
  }
  const entries = readZipEntries(buffer);
  if (!entries.has('word/document.xml')) throw new Error('无效的 .docx 文件（缺少 word/document.xml）');
  validateZipBytes(buffer, entries);
  return entries.size;
}

// Two snapshots retain at most 64 MiB of DOCX data.
const MAX_CACHED_DOCX_FILES = 2;
const DOCX_CACHE_TTL_MS = 30_000;
const validatedDocx = new Map();

function evictDocx(path) {
  clearTimeout(validatedDocx.get(path)?.timer);
  validatedDocx.delete(path);
}

function getValidatedDocxSnapshot(filePath, { allowedWorkspaceRoots } = {}) {
  const roots = canonicalWorkspaceRoots(allowedWorkspaceRoots);
  const path = scopedOfficePath(filePath, roots);
  if (extname(path).toLowerCase() !== '.docx') throw new Error('仅 .docx 格式支持内置原生排版渲染');
  const stat = lstatSync(path, { bigint: true });
  const cached = validatedDocx.get(path);
  if (cached && stat.isFile() && sameFileVersion(stat, cached.stat) && Date.now() < cached.expiresAt) {
    const currentPath = realpathSync(path);
    assertWorkspacePath(currentPath, roots);
    if (relative(path, currentPath)) throw new Error('Office 文件路径在读取前已更改');
    validatedDocx.delete(path);
    validatedDocx.set(path, cached);
    return cached.snapshot;
  }
  evictDocx(path);
  if (!stat.isFile()) throw new Error('目标路径不是文件');

  const { buffer, name, size, mtimeMs } = readOfficeSnapshot(path, roots, stat);
  const entryCount = validateDocx(buffer);
  const snapshot = { buffer, contentHash: sha256(buffer), path, name, size, mtimeMs, entryCount };
  if (validatedDocx.size >= MAX_CACHED_DOCX_FILES) evictDocx(validatedDocx.keys().next().value);
  const timer = setTimeout(() => evictDocx(path), DOCX_CACHE_TTL_MS);
  timer.unref();
  validatedDocx.set(path, { stat, snapshot, timer, expiresAt: Date.now() + DOCX_CACHE_TTL_MS });
  return snapshot;
}

export function readValidatedDocxFile(filePath, options) {
  const snapshot = getValidatedDocxSnapshot(filePath, options);
  // Callers own the returned buffer. Chunk reads can share the private snapshot.
  return { ...snapshot, buffer: Buffer.from(snapshot.buffer) };
}

export function inspectDocxFile(filePath, options) {
  const { buffer, ...meta } = getValidatedDocxSnapshot(filePath, options);
  return meta;
}

function requireMatchingHash(actual, expected) {
  if (actual !== expected) throw new Error('预览文件已更改，请重新加载预览');
}

function readSnapshotChunk({ buffer, path, name, mtimeMs }, { offset = 0, length = DEFAULT_CHUNK_BYTES } = {}) {
  const safeOffset = Math.min(Math.max(0, Math.trunc(Number(offset) || 0)), buffer.length);
  const safeLength = Math.min(Math.max(1, Math.trunc(Number(length) || DEFAULT_CHUNK_BYTES)), 1024 * 1024);
  const chunk = buffer.subarray(safeOffset, safeOffset + safeLength);
  const nextOffset = safeOffset + chunk.length;
  return {
    path, name, offset: safeOffset, nextOffset, byteLength: chunk.length,
    totalBytes: buffer.length, mtimeMs, done: nextOffset >= buffer.length,
    chunkBase64: chunk.toString('base64')
  };
}

export function readDocxChunkBase64(filePath, { allowedWorkspaceRoots, contentHash, offset, length } = {}) {
  const snapshot = getValidatedDocxSnapshot(filePath, { allowedWorkspaceRoots });
  requireMatchingHash(snapshot.contentHash, contentHash);
  return readSnapshotChunk(snapshot, { offset, length });
}

export const OFFICE_PREVIEW_RPC_METHODS = Object.freeze([
  'office.capabilities', 'office.stat', 'office.parseExcel', 'office.readDocxMeta',
  'office.readDocxChunk'
]);

/** The native host owns the callbacks and dispatches only known Office methods. */
export function createOfficePreviewRpcHandler({
  getAllowedWorkspaceRoots = () => [],
  isOfficePreviewEnabled = () => false
} = {}) {
  return async function handleOfficePreviewRpc(request) {
    if (!OFFICE_PREVIEW_RPC_METHODS.includes(request?.method)) return undefined;
    if (await isOfficePreviewEnabled() !== true) throw new Error('Office 文档预览已关闭');

    if (request.method === 'office.capabilities') return { supportedExtensions: OFFICE_EXTENSIONS };
    const allowedWorkspaceRoots = await getAllowedWorkspaceRoots();
    const scope = { allowedWorkspaceRoots };
    const path = await resolveWorkspaceScopedFilePath(request.uri, scope);
    const { sheetIndex, rowOffset, rowLimit, query, contentHash, offset, length } = request;
    switch (request.method) {
      case 'office.stat': return statOfficeFile(path, scope);
      case 'office.parseExcel': return parseSpreadsheetFile(path, { ...scope, sheetIndex, rowOffset, rowLimit, query });
      case 'office.readDocxMeta': return inspectDocxFile(path, scope);
      case 'office.readDocxChunk': return readDocxChunkBase64(path, { ...scope, contentHash, offset, length });
    }
  };
}
