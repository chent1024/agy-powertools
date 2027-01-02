import { composerPathToFileUri } from '../lib/native-composer-drop.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import zlib, { crc32, deflateRawSync } from 'node:zlib';
import { JSDOM } from 'jsdom';
import JSZip from 'jszip';

import {
  classifyOfficeFile,
  columnIndexToLetters,
  createOfficePreviewRpcHandler,
  inspectDocxFile,
  isOfficeFile,
  listWorkspaceOfficeFiles,
  MAX_OFFICE_FILE_BYTES,
  MAX_ZIP_ENTRIES,
  MAX_ZIP_ENTRY_UNCOMPRESSED,
  parseDelimitedBuffer,
  parseSpreadsheetFile,
  parseXlsxBuffer,
  readDocxChunkBase64,
  readValidatedDocxFile,
  readZipEntries,
  resolveWorkspaceScopedFilePath,
  statOfficeFile
} from '../lib/office-preview.mjs';
import { createOfficePreviewRequestHandler, renderOfficePreviewHtml } from '../lib/sidecar-office-ui.mjs';
import { startNativeIntegration } from '../lib/native-host.mjs';
import { createLocalHtmlPreviewStore } from '../lib/local-html-preview.mjs';
import { createSettingsStore } from '../lib/settings.mjs';
import { startSidecarWebUi } from '../lib/sidecar-ui.mjs';

function buildZip(entries, { overrideUncompressedSize } = {}) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const item of entries) {
    const raw = Buffer.isBuffer(item.data) ? item.data : Buffer.from(item.data, 'utf8');
    const nameBuf = Buffer.from(item.name, 'utf8');
    const compress = item.compress !== false;
    const payload = compress ? deflateRawSync(raw) : raw;
    const method = compress ? 8 : 0;
    const crc = crc32(raw);
    const declSize = overrideUncompressedSize?.[item.name] ?? raw.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(declSize >>> 0, 22);
    local.writeUInt16LE(nameBuf.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(declSize >>> 0, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);

    locals.push(local, nameBuf, payload);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

function buildSampleXlsx({ firstSheet } = {}) {
  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <workbookPr date1904="0"/>
  <sheets>
    <sheet name="Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Details" sheetId="2" r:id="rId2" state="hidden"/>
  </sheets>
</workbook>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/>
</Relationships>`;
  const sstXml = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>项目名称</t></si>
  <si><r><t>金额</t></r><r><t>(元)</t></r><rPh sb="0" eb="1"><t>jin</t></rPh></si>
  <si><t>日期</t></si>
  <si><t>增长率</t></si>
  <si><t>Alpha &amp; Beta</t></si>
</sst>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>
  </numFmts>
  <cellXfs count="4">
    <xf numFmtId="0"/>
    <xf numFmtId="164"/>
    <xf numFmtId="10"/>
    <xf numFmtId="3"/>
  </cellXfs>
</styleSheet>`;
  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" xSplit="1"/></sheetView></sheetViews>
  <cols><col min="1" max="1" width="24"/></cols>
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="C1" t="s"><v>2</v></c>
      <c r="D1" t="s"><v>3</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>4</v></c>
      <c r="B2" s="3"><f>1000+250</f><v>1250</v></c>
      <c r="C2" s="1"><v>45658</v></c>
      <c r="D2" s="2"><v>0.256</v></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>Merged Row</t></is></c>
      <c r="B3" t="b"><v>1</v></c>
    </row>
  </sheetData>
  <mergeCells count="1"><mergeCell ref="A3:B3"/></mergeCells>
</worksheet>`;
  const sheet2Xml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Second Sheet</t></is></c></row>
  </sheetData>
</worksheet>`;
  return buildZip([
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: relsXml },
    { name: 'xl/sharedStrings.xml', data: sstXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: firstSheet ?? sheet1Xml },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2Xml }
  ]);
}

function buildSampleDocx({ text = 'Hello Office Preview', altChunk = false } = {}) {
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const entries = [
    {
      name: '[Content_Types].xml',
      data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
    },
    {
      name: '_rels/.rels',
      data: `<Relationships xmlns="${relNs}"><Relationship Id="doc" Type="${ns}/officeDocument" Target="word/document.xml"/></Relationships>`
    },
    {
      name: 'word/document.xml',
      data: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${ns}"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p>${altChunk ? '<w:altChunk r:id="alt"/>' : ''}</w:body></w:document>`
    }
  ];
  if (altChunk) entries.push(
    {
      name: 'word/_rels/document.xml.rels',
      data: `<Relationships xmlns="${relNs}"><Relationship Id="alt" Type="${ns}/aFChunk" Target="chunk.html"/></Relationships>`
    },
    { name: 'word/chunk.html', data: '<p>External layout fixture</p>' }
  );
  return buildZip(entries);
}

test('classifyOfficeFile accepts only native preview formats and columnIndexToLetters handles Excel columns', () => {
  assert.equal(isOfficeFile('file:///tmp/report.XLSX?x=1#A1'), true);
  for (const [ext, kind] of [['xlsx', 'spreadsheet'], ['csv', 'spreadsheet'], ['tsv', 'spreadsheet'], ['docx', 'document']]) {
    assert.deepEqual(classifyOfficeFile('/tmp/report.' + ext), {
      supported: true, ext: '.' + ext, kind, format: ext
    });
  }
  for (const ext of ['xls', 'doc', 'md']) {
    assert.equal(isOfficeFile('file:///tmp/report.' + ext + '?line=1'), false);
    assert.equal(classifyOfficeFile('/tmp/report.' + ext).supported, false);
  }

  assert.equal(columnIndexToLetters(0), 'A');
  assert.equal(columnIndexToLetters(25), 'Z');
  assert.equal(columnIndexToLetters(26), 'AA');
});

test('parseXlsxBuffer decodes multi-sheet, shared strings, formulas, merges, dates, and search', () => {
  const xlsx = buildSampleXlsx();
  const s1 = parseXlsxBuffer(xlsx, { sheetIndex: 0 });
  assert.equal(s1.previewCols, undefined);
  assert.equal(s1.sheets.length, 2);
  assert.equal(s1.sheets[1].hidden, true);
  assert.equal(s1.activeSheetName, 'Summary');
  assert.equal(s1.frozenRows, 1);
  assert.equal(s1.frozenCols, 1);
  assert.ok(s1.colWidths[0] >= 180);
  assert.deepEqual(s1.merges, [{ sr: 2, sc: 0, er: 2, ec: 1 }]);

  assert.equal(s1.rows[0].cells[0].v, '项目名称');
  assert.equal(s1.rows[0].cells[1].v, '金额(元)');
  assert.equal(s1.rows[1].cells[0].v, 'Alpha & Beta');
  assert.equal(s1.rows[1].cells[1].v, '1,250');
  assert.equal(s1.rows[1].cells[1].f, '1000+250');
  assert.equal(s1.rows[1].cells[2].t, 'date');
  assert.equal(s1.rows[1].cells[2].v, '2025-01-01');
  assert.equal(s1.rows[1].cells[3].v, '25.60%');

  const searched = parseXlsxBuffer(xlsx, { sheetIndex: 0, query: 'Alpha' });
  assert.equal(searched.matchedRows, 1);
  assert.equal(searched.rows[0].index, 1);

  const s2 = parseXlsxBuffer(xlsx, { sheetIndex: 1 });
  assert.equal(s2.activeSheetName, 'Details');
  assert.equal(s2.rows[0].cells[0].v, 'Second Sheet');
});

test('sparse XLSX cell and merge at XFD1000 keep the dense page bounded', () => {
  for (const farContent of [
    '<sheetData><row r="1000"><c r="XFD1000" t="inlineStr"><is><t>Hidden</t></is></c></row></sheetData>',
    '<sheetData/><mergeCells><mergeCell ref="A999:XFD1000"/><mergeCell ref="XFC998:XFD998"/></mergeCells>'
  ]) {
    const xlsx = buildSampleXlsx({ firstSheet: `<worksheet>${farContent}</worksheet>` });
    assert.ok(xlsx.length < 2500);
    const data = parseXlsxBuffer(xlsx, { rowLimit: 1000 });
    assert.equal(data.totalRows, 1000);
    assert.equal(data.totalCols, 16384);
    assert.equal(data.previewCols, 256);
    assert.equal(data.rows.length, 1000);
    assert.ok(data.rows.every(row => row.cells.length === 256));
    assert.ok(Buffer.byteLength(JSON.stringify(data)) < 1_350_000);
    assert.deepEqual(data.merges, farContent.includes('mergeCell') ? [{ sr: 998, sc: 0, er: 999, ec: 255 }] : []);
    assert.equal(parseXlsxBuffer(xlsx, { query: 'Hidden' }).matchedRows, 0);
  }
});

test('XLSX validates every compressed entry and inflates each exactly once', t => {
  const xlsx = buildSampleXlsx();
  const entries = readZipEntries(xlsx);
  const inflate = t.mock.method(zlib, 'inflateRawSync');
  syncBuiltinESMExports();
  try {
    assert.equal(parseXlsxBuffer(xlsx).activeSheetName, 'Summary');
    const offsets = inflate.mock.calls.map(call => call.arguments[0].byteOffset - xlsx.byteOffset).sort((a, b) => a - b);
    assert.deepEqual(offsets, [...entries.values()].map(entry => entry.dataStart).sort((a, b) => a - b));
  } finally {
    inflate.mock.restore();
    syncBuiltinESMExports();
  }
});

test('parseDelimitedBuffer ignores separators on continuation lines of quoted fields', () => {
  for (const [delimiter, other] of [[';', ','], [',', ';']]) {
    const parts = ['bolts', 'nuts', 'caps', 'pins', 'clips', 'washers', 'hooks', 'rings'].join(other);
    const csv = [
      ['Item', 'Notes', 'Qty'],
      ['Kit', '"Parts\r\n' + parts + '"', '12'],
      ['Box', 'Spare', '3']
    ].map(row => row.join(delimiter)).join('\r\n');
    const parsed = parseDelimitedBuffer(Buffer.from(csv));
    assert.equal(parsed.delimiter, delimiter);
    assert.equal(parsed.totalCols, 3);
    assert.equal(parsed.rows[1].cells[1].v, 'Parts\r\n' + parts);
    assert.equal(parsed.rows[1].cells[2].v, '12');
  }
});

test('parseDelimitedBuffer keeps a quote inside an unquoted field literal', () => {
  const csv = 'Item,Size,Qty\r\nMonitor,27" display,2\r\nCable,2m,5\r\n';
  const parsed = parseDelimitedBuffer(Buffer.from(csv));
  assert.equal(parsed.delimiter, ',');
  assert.equal(parsed.totalRows, 3);
  assert.deepEqual(parsed.rows.map(row => row.cells.map(cell => cell?.v)), [
    ['Item', 'Size', 'Qty'],
    ['Monitor', '27" display', '2'],
    ['Cable', '2m', '5']
  ]);

  const semicolons = 'Item;Size;Qty\nMonitor;27" display;2\nCable;"2m, black, braided, usb-c, 3a";5\nDesk;Oak;1\n';
  const parsedSemicolons = parseDelimitedBuffer(Buffer.from(semicolons));
  assert.equal(parsedSemicolons.delimiter, ';');
  assert.equal(parsedSemicolons.totalRows, 4);
  assert.equal(parsedSemicolons.rows[1].cells[1].v, '27" display');
  assert.equal(parsedSemicolons.rows[2].cells[1].v, '2m, black, braided, usb-c, 3a');
  assert.equal(parsedSemicolons.rows[3].cells[0].v, 'Desk');
});

test('parseDelimitedBuffer handles BOM, semicolon delimiter, quoted newlines, and escaping', () => {
  const csv = '\uFEFF"Name";"Notes"\r\n"Alice";"Line 1\n""Quoted"""\r\n"Bob";"123"';
  const parsed = parseDelimitedBuffer(Buffer.from(csv, 'utf8'), { ext: '.csv' });
  assert.equal(parsed.delimiter, ';');
  assert.equal(parsed.totalRows, 3);
  assert.equal(parsed.rows[1].cells[1].v, 'Line 1\n"Quoted"');
  assert.equal(parsed.rows[2].cells[1].t, 'number');

  const tsv = 'A\tB\n1\t2';
  const parsedTsv = parseDelimitedBuffer(Buffer.from(tsv, 'utf8'), { ext: '.tsv' });
  assert.equal(parsedTsv.format, 'tsv');
  assert.equal(parsedTsv.rows[1].cells[1].v, '2');
});

test('readZipEntries blocks Zip Bomb and path traversal entries', () => {
  const traversal = buildZip([{ name: '../evil.txt', data: 'bad' }]);
  assert.throws(() => readZipEntries(traversal), /不安全路径/);

  const zipBomb = buildZip(
    [{ name: 'xl/workbook.xml', data: 'ok' }],
    { overrideUncompressedSize: { 'xl/workbook.xml': MAX_ZIP_ENTRY_UNCOMPRESSED + 1024 } }
  );
  assert.throws(() => readZipEntries(zipBomb), /安全体积限制/);
});

test('ZIP validation bounds actual output for both readers and validates local records', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-office-zip-test-'));
  const scope = { allowedWorkspaceRoots: [dir] };
  try {
    // Bounded synthetic data exceeds the public per-entry budget. Neither
    // reader may trust the small size recorded in both headers.
    const oversized = Buffer.alloc(MAX_ZIP_ENTRY_UNCOMPRESSED + 1);
    for (const [extension, part] of [['xlsx', 'xl/workbook.xml'], ['docx', 'word/document.xml']]) {
      const buffer = buildZip([{ name: part, data: oversized }], { overrideUncompressedSize: { [part]: 10 } });
      const file = join(dir, 'bounded.' + extension);
      writeFileSync(file, buffer);
      const read = extension === 'xlsx' ? parseSpreadsheetFile : inspectDocxFile;
      assert.throws(() => read(file, scope), /实际解压数据/);
    }
    const declaredAccumulation = buildZip(['a', 'b', 'c'].map(name => ({
      name, data: Buffer.alloc(1)
    })), { overrideUncompressedSize: { a: MAX_ZIP_ENTRY_UNCOMPRESSED, b: MAX_ZIP_ENTRY_UNCOMPRESSED, c: 1 } });
    assert.throws(() => readZipEntries(declaredAccumulation), /总体积/);

    const mismatch = buildZip([{ name: 'word/document.xml', data: '<doc/>' }]);
    mismatch[30] = 'x'.charCodeAt(0);
    assert.throws(() => readZipEntries(mismatch), /本地路径/);
    const flagMismatch = buildZip([{ name: 'word/document.xml', data: '<doc/>' }]);
    flagMismatch.writeUInt16LE(0, 6);
    assert.throws(() => readZipEntries(flagMismatch), /本地头/);
    const withComment = buildZip([{ name: 'word/document.xml', data: '<doc/>' }]);
    withComment.writeUInt16LE(4, withComment.length - 2);
    const ambiguous = Buffer.concat([withComment, Buffer.from([0x50, 0x4b, 0x05, 0x06])]);
    assert.throws(() => readZipEntries(ambiguous), /目录结构/);
    for (const name of ['/absolute', 'C:/absolute', 'nested\\outside', 'nested/../outside']) {
      assert.throws(() => readZipEntries(buildZip([{ name, data: '' }])), /不安全路径/);
    }
    assert.throws(() => readZipEntries(Buffer.alloc(MAX_OFFICE_FILE_BYTES + 1)), /体积/);
    assert.throws(() => readZipEntries(buildZip(Array.from({ length: MAX_ZIP_ENTRIES + 1 }, (_, n) =>
      ({ name: String(n), data: '', compress: false })
    ))), /过多条目/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ZIP validation accepts matching data descriptors and UTF-8 paths', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-descriptor-'));
  try {
    const zip = new JSZip();
    zip.file('word/document.xml', '<document/>');
    zip.file('word/media/图表.png', Buffer.from('embedded bytes'));
    const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', streamFiles: true });
    const file = join(root, 'descriptor.docx');
    writeFileSync(file, archive);
    const scope = { allowedWorkspaceRoots: [root] };
    assert.ok(readZipEntries(archive).has('word/media/图表.png'));
    assert.ok(inspectDocxFile(file, scope).entryCount >= 2);
    const entry = readZipEntries(archive).get('word/document.xml');
    archive[entry.dataEnd + 4] ^= 1;
    assert.throws(() => readZipEntries(archive), /数据描述符/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('DOCX chunks serve only validated bytes matching the metadata digest', () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-docx-'));
  const scope = { allowedWorkspaceRoots: [root] };
  try {
    const file = join(root, 'demo.docx');
    const docx = buildSampleDocx();
    writeFileSync(file, docx);
    const meta = inspectDocxFile(file, scope);
    assert.equal(meta.name, 'demo.docx');
    assert.equal(meta.size, docx.length);
    assert.equal(meta.contentHash, createHash('sha256').update(docx).digest('hex'));
    assert.throws(() => inspectDocxFile(file), /工作区/);
    assert.throws(() => readDocxChunkBase64(file, scope), /重新加载/);

    const parts = [];
    let offset = 0;
    while (offset < meta.size) {
      const chunk = readDocxChunkBase64(file, { ...scope, contentHash: meta.contentHash, offset, length: 64 });
      parts.push(Buffer.from(chunk.chunkBase64, 'base64'));
      offset = chunk.nextOffset;
      assert.equal(chunk.done, offset === meta.size);
    }
    assert.deepEqual(Buffer.concat(parts), docx);

    writeFileSync(file, buildSampleDocx({ text: 'replacement document' }));
    assert.throws(() => readDocxChunkBase64(file, { ...scope, contentHash: meta.contentHash }), /重新加载/);
    writeFileSync(file, 'not a ZIP');
    assert.throws(() => inspectDocxFile(file, scope), /非有效 ZIP/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('DOCX metadata and chunks read and hash once per file version', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-docx-cache-'));
  const scope = { allowedWorkspaceRoots: [root] };
  const file = join(root, 'multi.docx');
  const docx = buildZip([
    { name: 'word/document.xml', data: '<doc/>' },
    { name: 'word/media/sample.bin', data: Buffer.alloc(1200 * 1024, 42), compress: false }
  ]);
  const initialTime = new Date('2025-01-10T12:00:00Z');
  writeFileSync(file, docx);
  utimesSync(file, initialTime, initialTime);
  const read = t.mock.method(fs, 'readSync');
  const hash = t.mock.method(crypto, 'createHash');
  syncBuiltinESMExports();
  try {
    const meta = inspectDocxFile(file, scope);
    const chunkOptions = { ...scope, contentHash: meta.contentHash };
    const parts = [];
    for (let offset = 0; offset < meta.size;) {
      const chunk = readDocxChunkBase64(file, { ...chunkOptions, offset });
      parts.push(Buffer.from(chunk.chunkBase64, 'base64'));
      offset = chunk.nextOffset;
    }
    assert.equal(parts.length, 3);
    assert.deepEqual(Buffer.concat(parts), docx);
    assert.equal(read.mock.calls.reduce((bytes, call) => bytes + call.result, 0), docx.length);
    assert.deepEqual(hash.mock.calls.map(call => call.arguments), [['sha256']]);
    readValidatedDocxFile(file, scope).buffer[0] = 0;
    assert.equal(Buffer.from(readDocxChunkBase64(file, chunkOptions).chunkBase64, 'base64')[0], docx[0]);
    assert.throws(() => readDocxChunkBase64(file, { contentHash: meta.contentHash }), /工作区/);
    assert.equal(hash.mock.callCount(), 1);

    const changedTime = new Date('2025-01-10T13:00:00Z');
    utimesSync(file, changedTime, changedTime);
    assert.equal(readDocxChunkBase64(file, chunkOptions).mtimeMs, changedTime.getTime());
    assert.equal(read.mock.calls.reduce((bytes, call) => bytes + call.result, 0), 2 * docx.length);
    assert.equal(hash.mock.callCount(), 2);

    const replacement = buildSampleDocx();
    writeFileSync(file, replacement);
    utimesSync(file, changedTime, changedTime);
    assert.throws(() => readDocxChunkBase64(file, chunkOptions), /重新加载/);
    assert.equal(inspectDocxFile(file, scope).size, replacement.length);
    assert.equal(read.mock.calls.reduce((bytes, call) => bytes + call.result, 0), 2 * docx.length + replacement.length);
    assert.equal(hash.mock.callCount(), 3);
    rmSync(file);
    assert.throws(() => inspectDocxFile(file, scope), { code: 'ENOENT' });
    assert.equal(hash.mock.callCount(), 3);
  } finally {
    read.mock.restore();
    hash.mock.restore();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});

test('DOCX snapshot cache expires entries and retains at most two documents', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-docx-cache-limits-'));
  const scope = { allowedWorkspaceRoots: [root] };
  const files = ['one.docx', 'two.docx', 'three.docx'].map(name => join(root, name));
  const docx = buildSampleDocx();
  for (const file of files) writeFileSync(file, docx);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const hash = t.mock.method(crypto, 'createHash');
  syncBuiltinESMExports();
  try {
    inspectDocxFile(files[0], scope);
    inspectDocxFile(files[1], scope);
    inspectDocxFile(files[0], scope);
    inspectDocxFile(files[2], scope);
    inspectDocxFile(files[0], scope);
    assert.equal(hash.mock.callCount(), 3);
    inspectDocxFile(files[1], scope);
    assert.equal(hash.mock.callCount(), 4);
    now += 31_000;
    inspectDocxFile(files[0], scope);
    assert.equal(hash.mock.callCount(), 5);
  } finally {
    hash.mock.restore();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});

test('Sidecar bounds spreadsheet rendering and flushes debounced search on Enter and Clear', async t => {
  const files = ['demo.xlsx', 'other.xlsx'].map(name => ({
    path: '/' + name, uri: 'file:///' + name, name, relativePath: name,
    format: 'xlsx', kind: 'spreadsheet', mtimeMs: 0, size: 100
  }));
  const requests = [];
  const timers = new Map();
  let timerId = 0;
  const dom = new JSDOM(renderOfficePreviewHtml({ language: 'en' }), {
    url: 'http://localhost/office-preview?file=/demo.xlsx',
    runScripts: 'dangerously',
    beforeParse(window) {
      window.fetch = async (url, options) => {
        if (url === '/api/office/list') return { ok: true, json: async () => ({ files, hasWorkspace: true }) };
        assert.equal(url, '/api/office/excel');
        requests.push(JSON.parse(options.body));
        return { ok: true, json: async () => ({
          totalCols: 16384, previewCols: 256, totalRows: 1, matchedRows: 1, rows: [{ index: 0, cells: [] }]
        }) };
      };
      window.setTimeout = (fn, delay) => {
        timers.set(++timerId, { fn, delay });
        return timerId;
      };
      window.clearTimeout = id => timers.delete(id);
    }
  });
  t.after(() => dom.window.close());
  const { document, Event, KeyboardEvent } = dom.window;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(document.querySelectorAll('.sheet-grid th').length, 257);
  assert.equal(document.querySelectorAll('.sheet-grid td').length, 257);
  assert.equal(document.getElementById('columns-info').textContent, 'Showing first 256 of 16384 columns');
  document.getElementById('sheet-search-toggle').click();
  const input = document.getElementById('sheet-search');
  const type = value => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const queries = () => requests.map(request => request.query);
  for (const value of ['a', 'ab', 'abc']) type(value);
  assert.deepEqual(queries(), ['']);
  assert.equal(timers.size, 1);
  const [{ fn, delay }] = timers.values();
  assert.equal(delay, 175);
  fn();
  assert.deepEqual(queries(), ['', 'abc']);
  type('enter');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
  assert.equal(timers.size, 1);
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  assert.deepEqual(queries(), ['', 'abc', 'enter']);
  assert.equal(timers.size, 0);
  type('clear before debounce');
  document.getElementById('sheet-search-clear').click();
  assert.deepEqual(queries(), ['', 'abc', 'enter', '']);
  assert.equal(timers.size, 0);

  document.getElementById('sheet-search-toggle').click();
  type('pending on file change');
  document.querySelectorAll('#file-list button')[1].click();
  assert.equal(timers.size, 0);
  assert.equal(requests.at(-1).file, '/other.xlsx');
  assert.equal(requests.at(-1).query, '');
  document.getElementById('sheet-search-toggle').click();
  type('pending on page hide');
  assert.equal(timers.size, 1);
  dom.window.dispatchEvent(new Event('pagehide'));
  assert.equal(timers.size, 0);
  await new Promise(resolve => setImmediate(resolve));
});

test('Sidecar enforces auth, host roots and live settings on all routes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-http-'));
  const workspace = join(root, 'workspace');
  const foreign = join(root, 'foreign');
  mkdirSync(join(workspace, 'node_modules', 'pkg'), { recursive: true });
  mkdirSync(foreign);
  const xlsx = join(workspace, 'budget.xlsx');
  const docx = join(workspace, 'plan.docx');
  const legacyFiles = ['legacy.doc', 'legacy.xls'].map(name => join(workspace, name));
  const foreignDocx = join(foreign, 'foreign.docx');
  writeFileSync(xlsx, buildSampleXlsx());
  writeFileSync(docx, buildSampleDocx());
  for (const legacy of legacyFiles) writeFileSync(legacy, 'legacy');
  writeFileSync(join(workspace, 'node_modules', 'pkg', 'ignored.xlsx'), buildSampleXlsx());
  writeFileSync(foreignDocx, buildSampleDocx());

  const scope = { allowedWorkspaceRoots: [pathToFileURL(workspace).href] };
  const listed = await listWorkspaceOfficeFiles(scope);
  assert.deepEqual(listed.map(file => file.name).sort(), ['budget.xlsx', 'plan.docx']);
  assert.ok(listed.every(f => !f.relativePath.includes('node_modules')));
  await assert.rejects(() => resolveWorkspaceScopedFilePath(foreignDocx, scope), /工作区/);
  for (const legacy of legacyFiles) {
    await assert.rejects(() => resolveWorkspaceScopedFilePath(legacy, scope), /不支持的 Office 文件格式/);
  }
  const symlink = join(workspace, 'escape.docx');
  try { symlinkSync(foreignDocx, symlink); } catch {}
  if (existsSync(symlink)) await assert.rejects(() => resolveWorkspaceScopedFilePath(symlink, scope), /工作区/);
  assert.equal(statOfficeFile(xlsx, scope).exists, true);

  const token = 'test-secret-token';
  let officeEnabled = true;
  const opened = [];
  const handle = createOfficePreviewRequestHandler({
    authorize: (req, url) => req.headers['x-sidecar-token'] === token || url.searchParams.get('token') === token,
    getAllowedWorkspaceRoots: () => scope.allowedWorkspaceRoots,
    isOfficePreviewEnabled: () => officeEnabled,
    getLanguage: () => 'en',
    openFile: async (uri, options) => { opened.push({ uri, ...options }); }
  });
  const server = createServer(async (req, res) => {
    if (!await handle(req, res)) {
      res.writeHead(404).end();
    }
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const get = (route, params) => fetch(base + route + '?' + new URLSearchParams({ token, ...params }));
    const post = (route, data) => fetch(base + '/api/office/' + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sidecar-token': token },
      body: JSON.stringify(data)
    });
    const page = await get('/office-preview');
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    const html = await page.text();
    assert.match(html, /\/office-vendor.js/);
    assert.doesNotMatch(html, /workspaceUris|&ws=/);
    for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(script);
    assert.equal((await fetch(base + '/office-vendor.js')).status, 200);
    assert.equal((await fetch(base + '/api/office/capabilities')).status, 401);
    const capabilities = await get('/api/office/capabilities');
    assert.equal(capabilities.status, 200);
    assert.deepEqual(await capabilities.json(), { supportedExtensions: ['.xlsx', '.csv', '.tsv', '.docx'] });

    const supplied = { workspaceUris: [pathToFileURL(foreign).href], allowedWorkspaceRoots: [foreign] };
    const list = await (await post('list', supplied)).json();
    assert.equal(list.hasWorkspace, true);
    assert.deepEqual(list.files.map(file => file.name).sort(), ['budget.xlsx', 'plan.docx']);
    assert.ok(list.files.every(file => file.path.startsWith(realpathSync(workspace))));
    for (const route of ['stat', 'excel', 'open', 'reveal']) {
      assert.equal((await post(route, { ...supplied, file: foreignDocx })).status, 403);
    }
    assert.equal((await get('/api/office/file', { file: foreignDocx, ws: JSON.stringify([foreign]) })).status, 403);
    assert.deepEqual(opened, []);

    const excel = await post('excel', { file: xlsx });
    assert.equal(excel.status, 200);
    assert.equal((await excel.json()).sheets.length, 2);
    const docxResponse = await get('/api/office/file', { file: docx });
    assert.equal(docxResponse.status, 200);
    assert.deepEqual(Buffer.from(await docxResponse.arrayBuffer()), readFileSync(docx));
    assert.equal((await post('open', { file: docx })).status, 200);
    assert.deepEqual(opened, [{ uri: pathToFileURL(realpathSync(docx)).href, action: 'open' }]);

    officeEnabled = false;
    for (const route of ['list', 'stat', 'excel', 'open', 'reveal']) {
      assert.equal((await post(route, { file: docx })).status, 403);
    }
    for (const route of ['/office-preview', '/office-vendor.js', '/api/office/capabilities', '/api/office/file']) {
      assert.equal((await get(route, { file: docx })).status, 403);
    }

    const localized = renderOfficePreviewHtml({ language: 'fr', text: (_zh, en) => en === 'Office Preview' ? 'Aperçu <Office>' : en });
    assert.match(localized, /<html lang="fr">/);
    assert.match(localized, /Aperçu \\u003cOffice>/);
  } finally {
    await new Promise(resolve => server.close(resolve));
    rmSync(root, { recursive: true, force: true });
  }
});

test('native Office RPC accepts scope and preview settings only from the host', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-rpc-'));
  try {
    const workspace = join(root, 'workspace');
    mkdirSync(workspace);
    const outside = join(root, 'private.docx');
    const within = join(workspace, 'report.docx');
    writeFileSync(outside, buildSampleDocx());
    writeFileSync(within, buildSampleDocx());
    let enabled = false;
    const handle = createOfficePreviewRpcHandler({
      getAllowedWorkspaceRoots: () => [workspace],
      isOfficePreviewEnabled: () => enabled
    });
    await assert.rejects(() => handle({ method: 'office.capabilities' }), /已关闭/);
    enabled = true;
    await assert.rejects(() => handle({ method: 'office.readDocxMeta', uri: pathToFileURL(outside).href,
      allowedWorkspaceRoots: [root] }), /工作区/);
    const uri = pathToFileURL(within).href;
    const { contentHash } = await handle({ method: 'office.readDocxMeta', uri });
    const chunk = await handle({ method: 'office.readDocxChunk', uri, contentHash });
    assert.deepEqual(Buffer.from(chunk.chunkBase64, 'base64'), readFileSync(within));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('DOCX renderer disables alt chunks and sanitizes inert DOM before importing it', { timeout: 10000 }, async () => {
  const dom = new JSDOM('<main id="target"><p>Previous</p></main>', { runScripts: 'outside-only' });
  try {
    const { window } = dom;
    window.setImmediate = setImmediate;
    window.clearImmediate = clearImmediate;
    const live = window.document;
    const target = live.getElementById('target');
    vm.runInContext(readFileSync('lib/office-preview-vendor.js', 'utf8'), dom.getInternalVMContext());
    const vendor = window.__agyLoadOfficeVendor();
    assert.equal(vendor.renderAsync, undefined);
    for (const value of ['javascript:void(0)', 'vbscript:disabled', 'data:text/html,sample', 'file:///example', '//example.invalid']) {
      assert.equal(vendor.sanitizeOfficeUrl(value), '');
    }
    const createHTMLDocument = live.implementation.createHTMLDocument.bind(live.implementation);
    let workingBody;
    let workingStyles;
    live.implementation.createHTMLDocument = (...args) => {
      const inert = createHTMLDocument(...args);
      assert.equal(inert.defaultView, null);
      const createElement = inert.createElement.bind(inert);
      const containers = [];
      inert.createElement = name => {
        const node = createElement(name);
        if (name === 'div' && containers.length < 2) {
          containers.push(node);
          [workingBody, workingStyles] = containers;
        }
        return node;
      };
      return inert;
    };

    const importNode = live.importNode.bind(live);
    let imports = 0;
    live.importNode = (node, deep) => {
      imports++;
      assert.notEqual(node.ownerDocument, live);
      assert.equal(node.isConnected, false);
      assert.doesNotMatch(node.outerHTML || '', /<(?:script|iframe|custom-tag)|onclick=|srcdoc=|javascript:|@import|url\s*\(|-moz-binding|expression\s*\(|behavior:/i);
      return importNode(node, deep);
    };

    const bytes = new window.Uint8Array(buildSampleDocx({ altChunk: true }));
    const rendered = await vendor.renderDocx(bytes, target, null, {
      renderAltChunks: true,
      shouldMount() {
        assert.equal(target.textContent, 'Previous');
        assert.equal(workingBody.querySelector('iframe'), null);
        assert.match(workingBody.textContent, /Hello Office Preview/);
        workingBody.insertAdjacentHTML('beforeend', '<div><script type="text/plain">fixture</script><iframe srcdoc="sample"></iframe><custom-tag></custom-tag><p onclick="" style="color:red;position:fixed;background:url(https://example.invalid/pixel);-moz-binding:none;behavior:none;width:expression(1)">Safe text</p><a href="javascript:void(0)">Unsafe anchor</a><a href="https://example.invalid/">External</a><img src="https://example.invalid/pixel"></div>');
        workingStyles.insertAdjacentHTML('beforeend', '<style>@import "https://example.invalid/test.css"; .agy-docx p {color:blue;background:url(https://example.invalid/pixel);width:expre/**/ssion(1)}</style>');
        return true;
      }
    });
    assert.equal(rendered, true);
    assert.ok(imports > 0);
    assert.match(target.textContent, /Hello Office Preview/);
    assert.equal(target.querySelector('iframe,script,custom-tag'), null);
    assert.equal(target.querySelector('img').hasAttribute('src'), false);
    const [unsafe, external] = target.querySelectorAll('a');
    assert.equal(unsafe.hasAttribute('href'), false);
    assert.equal(external.target, '_blank');
    assert.equal(external.rel, 'noopener noreferrer');
    assert.match(target.querySelector('p[style*="color"]').getAttribute('style'), /color:\s*red/);
    assert.match([...target.querySelectorAll('style')].at(-1).textContent, /\.agy-docx-scope-\d+ .*color: blue/);

    const before = target.innerHTML;
    assert.equal(await vendor.renderDocx(bytes, target, null, { shouldMount: () => false }), false);
    assert.equal(target.innerHTML, before);
  } finally {
    dom.window.close();
  }
});



test('mixed self-closing and nested xf styles, multi-section currency, suffix literals, .~ lock exclusion, and zero middle dots', async () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="¥#,##0.00;-¥#,##0.00;¥0"/>
    <numFmt numFmtId="167" formatCode="0&quot; 人&quot;"/>
  </numFmts>
  <cellXfs count="3">
    <xf numFmtId="0" xfId="0"/>
    <xf numFmtId="164" xfId="0"><alignment horizontal="right"/></xf>
    <xf numFmtId="167" xfId="0"/>
  </cellXfs>
</styleSheet>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S1" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`;
  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="1"><v>52037.175909</v></c><c r="B1" s="1"><v>-123.4</v></c><c r="C1" s="2"><v>8</v></c></row></sheetData></worksheet>`;

  const xlsx = buildZip([
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: relsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml }
  ]);
  const parsed = parseXlsxBuffer(xlsx, { sheetIndex: 0 });
  assert.equal(parsed.rows[0].cells[0].v, '¥52,037.18');
  assert.equal(parsed.rows[0].cells[1].v, '-¥123.40');
  assert.equal(parsed.rows[0].cells[2].v, '8 人');

  const root = mkdtempSync(join(tmpdir(), 'agy-office-lock-'));
  try {
    writeFileSync(join(root, '.~lock.xlsx'), xlsx);
    writeFileSync(join(root, '~$temp.docx'), 'tmp');
    writeFileSync(join(root, 'real.xlsx'), xlsx);
    const listed = await listWorkspaceOfficeFiles({ allowedWorkspaceRoots: [pathToFileURL(root).href] });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].name, 'real.xlsx');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }

  for (const uiFile of ['lib/native-office-preview.js', 'lib/sidecar-office-ui.mjs']) {
    const uiSrc = readFileSync(uiFile, 'utf8');
    assert.equal(uiSrc.includes('\u00b7'), false, `${uiFile} must not contain middle dots`);
    assert.equal(uiSrc.includes('paper-dark'), false, `${uiFile} must not force dark-paper inversion on Word documents`);
    assert.equal(uiSrc.includes('color-scheme: light'), true, `${uiFile} must isolate Word paper color-scheme`);
    assert.equal(uiSrc.includes('color: #1f2328'), true, `${uiFile} must set explicit dark text color on white Word paper`);
    assert.equal(uiSrc.includes('overflow-x: auto !important'), true, `${uiFile} must allow horizontal overflow scroll instead of clipping`);
    assert.equal(uiSrc.includes('heading" i'), true, `${uiFile} must match heading outline case-insensitively`);
    assert.equal(uiSrc.includes('style.zoom') || uiSrc.includes('zoom: zoom / 100'), true, `${uiFile} must use CSS zoom instead of transform scale`);
  }
  assert.equal(readFileSync('ui/office-vendor-entry.js', 'utf8').includes('inWrapper: false'), true, 'Word renderDocx must disable grey inWrapper div');
  const nativePreviewSrc = readFileSync('lib/native-office-preview.js', 'utf8');
  assert.equal(nativePreviewSrc.includes('agy-op-backdrop'), false, 'native office preview must embed without floating backdrop');
  assert.equal(nativePreviewSrc.includes('agy-op-dock-fallback'), false, 'native office preview must not use dock-fallback fixed overlay');
  assert.equal(nativePreviewSrc.includes('agy-op-split-pane'), false, 'native office preview must not inject third split pane');
  assert.equal(/\bh\s*\(\s*dq\b/.test(nativePreviewSrc), false, 'native office preview must use inline SVG rather than subset dq icon');


});

function createMockElement(tagName, { id = '', className = '', attrs = {}, style = {} } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const classSet = new Set(String(className || '').split(/\s+/).filter(Boolean));
  const styleObj = {
    ...style,
    _cssText: style?.cssText || '',
    set cssText(v) {
      this._cssText = String(v || '');
      const m = /(?:^|;)\s*display\s*:\s*([^;]+)/i.exec(this._cssText);
      if (m) this.display = m[1].trim();
    },
    get cssText() { return this._cssText || ''; },
    setProperty(k, v) { this[k] = v; },
    removeProperty(k) { delete this[k]; }
  };
  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    nodeType: 1,
    id,
    dataset: {},
    style: styleObj,
    children: [],
    parentElement: null,
    get className() { return [...classSet].join(' '); },
    set className(v) {
      classSet.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    },
    classList: {
      contains: c => classSet.has(c),
      add: (...cs) => cs.forEach(c => classSet.add(c)),
      remove: (...cs) => cs.forEach(c => classSet.delete(c))
    },
    get firstElementChild() { return this.children[0] || null; },
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
    },
    getAttribute: k => (attrMap.has(k) ? attrMap.get(k) : null),
    setAttribute: (k, v) => attrMap.set(k, String(v)),
    appendChild(child) {
      if (child.parentElement) {
        const prevIdx = child.parentElement.children.indexOf(child);
        if (prevIdx >= 0) child.parentElement.children.splice(prevIdx, 1);
      }
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
        this.parentElement = null;
      }
    },
    matches(selector) {
      return selector.split(',').map(s => s.trim()).some(part => {
        if (part === 'button[data-tab-id]') return el.tagName === 'BUTTON' && attrMap.has('data-tab-id');
        if (part === '[data-active-tab-id]') return attrMap.has('data-active-tab-id');
        if (part === '[class*="group/file-row"]') return el.className.includes('group/file-row');
        if (part === '[style*="container-type: size"]') return String(el.style.cssText || '').includes('container-type: size');
        if (part === '.relative.flex-1.flex.min-w-0.h-full') return ['relative', 'flex-1', 'flex', 'min-w-0', 'h-full'].every(c => classSet.has(c));
        if (part === '[data-agy-powertools-root]') return Boolean(el.dataset.agyPowertoolsRoot);
        if (part === '[role="menuitem"]') return attrMap.get('role') === 'menuitem';
        if (part === 'style' || part === 'div') return el.tagName === part.toUpperCase();
        return false;
      });
    },
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (cur.matches?.(selector)) return cur;
      }
      return null;
    },
    querySelectorAll(selector) {
      const out = [];
      const walk = node => {
        for (const ch of node.children) {
          if (ch.matches?.(selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  };
  return el;
}

test('native preview bounds spreadsheet rendering, debounces search, and manages tab lifecycles', async () => {
  const code = readFileSync('lib/native-office-preview.js', 'utf8');
  const timers = new Map();
  const intervals = new Map();
  let nextTimerId = 0;
  const listeners = new Set();
  const observers = new Set();
  const originalPushState = () => 'orig-push';
  const originalReplaceState = () => 'orig-replace';
  const history = { pushState: originalPushState, replaceState: originalReplaceState };

  const body = createMockElement('body');
  const head = createMockElement('head');
  const docRoot = createMockElement('html');
  docRoot.appendChild(head);
  docRoot.appendChild(body);

  const rightPane = createMockElement('div', { className: 'relative flex-1 flex min-w-0 h-full' });
  const tabBar = createMockElement('div', { className: 'border-b flex' });
  const tabXlsx = createMockElement('button', {
    className: 'bg-secondary',
    attrs: { 'data-tab-id': 'file__/Users/test/Desktop/预算 2026 #1(定稿)%20.xlsx', title: '预算 2026 #1(定稿)%20.xlsx' }
  });
  const tabDocx = createMockElement('button', {
    className: '',
    attrs: { 'data-tab-id': 'file__/Users/test/Desktop/报告.docx', title: '报告.docx' }
  });
  const otherTabs = ['app.ts', 'legacy.doc', 'legacy.xls'].map(name => createMockElement('button', {
    attrs: { 'data-tab-id': 'file__/Users/test/Desktop/' + name, title: name }
  }));
  tabBar.appendChild(tabXlsx);
  tabBar.appendChild(tabDocx);
  for (const tab of otherTabs) tabBar.appendChild(tab);

  const subbar = createMockElement('div', { className: 'group/file-row px-2' });
  const bodyOuter = createMockElement('div');
  const splitBox = createMockElement('div', { style: { cssText: 'container-type: size' } });
  const editorCell = createMockElement('div');
  splitBox.appendChild(editorCell);
  bodyOuter.appendChild(splitBox);

  rightPane.appendChild(tabBar);
  rightPane.appendChild(subbar);
  rightPane.appendChild(bodyOuter);
  body.appendChild(rightPane);

  let renderCount = 0;
  let unmountCount = 0;
  let styleWrites = 0;
  const ctx = vm.createContext({
    __agyLoadOfficeVendor: () => ({}),
    React: {
      createElement: (type, props, ...children) => ({ type, props, children }),
      useState: init => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: () => {},
      useRef: init => ({ current: init })
    },
    ReactDOM: {
      createRoot: container => ({
        render(view) { renderCount++; container._view = view; },
        unmount() { unmountCount++; container._cleanup?.(); container._unmounted = true; }
      })
    },
    document: {
      head,
      body,
      documentElement: docRoot,
      getElementById: id => docRoot.querySelectorAll('style,div').find(n => n.id === id) || null,
      createElement(tag) {
        const element = createMockElement(tag);
        if (tag === 'style') {
          Object.defineProperties(element, {
            isConnected: { get: () => element.parentElement === head },
            textContent: { set: () => { styleWrites++; } }
          });
        }
        return element;
      },
      querySelector: sel => docRoot.querySelector(sel),
      querySelectorAll: sel => docRoot.querySelectorAll(sel),
      addEventListener: (type, fn, opts) => {
        const rec = { target: 'document', type, fn };
        listeners.add(rec);
        opts?.signal?.addEventListener('abort', () => listeners.delete(rec), { once: true });
      }
    },
    location: { search: '' },
    history,
    getComputedStyle: el => ({ position: el?.style?.position || 'static' }),
    AbortController,
    atob,
    URL,
    URLSearchParams,
    Map,
    Set,
    setTimeout(fn, delay) { const id = ++nextTimerId; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn, delay) { const id = ++nextTimerId; intervals.set(id, { fn, delay }); return id; },
    clearInterval(id) { intervals.delete(id); },
    MutationObserver: class {
      observe() { observers.add(this); }
      disconnect() { observers.delete(this); }
    },
    addEventListener(type, fn, opts) {
      const rec = { target: 'window', type, fn };
      listeners.add(rec);
      opts?.signal?.addEventListener('abort', () => listeners.delete(rec), { once: true });
    }
  });
  ctx.globalThis = ctx;

  vm.runInContext(code, ctx);
  const api = ctx.__agyOfficePreview;
  assert.ok(api && typeof api.sync === 'function');

  const { normalizeTabFileUri, findEditorBodyCell } = api._internals;
  assert.equal(
    normalizeTabFileUri('/Users/liuweijia/Desktop/预算 2026 #1(定稿)%20.xlsx'),
    'file:///Users/liuweijia/Desktop/%E9%A2%84%E7%AE%97%202026%20%231(%E5%AE%9A%E7%A8%BF)%2520.xlsx'
  );
  assert.equal(normalizeTabFileUri('C:\\docs\\工作 1.docx'), 'file:///C:/docs/%E5%B7%A5%E4%BD%9C%201.docx');
  assert.equal(normalizeTabFileUri('\\\\fileserver\\share\\财务表.xlsx'), 'file://fileserver/share/%E8%B4%A2%E5%8A%A1%E8%A1%A8.xlsx');
  assert.equal(normalizeTabFileUri(encodeURIComponent('file:///Users/a/b c.docx')), 'file:///Users/a/b%20c.docx');

  // 1. 首次同步应将 host 挂载到 editorCell 而非 document.body
  assert.equal(api.sync({ options: { enabled: true, officePreview: true }, text: zh => zh }), true);
  assert.equal(renderCount, 1);
  assert.equal(body.children.some(c => c.dataset?.agyPowertoolsRoot === 'office-preview-host'), false);
  const host = editorCell.children.find(c => c.dataset?.agyPowertoolsRoot === 'office-preview-host');
  assert.ok(host);
  assert.equal(host.style.display, 'flex');
  assert.equal(host.children.length, 1);
  assert.equal(editorCell.classList.contains('agy-op-rel-host'), true);
  const workbookView = host.children[0]._view;

  const heartbeat = [...intervals.values()].find(timer => timer.delay === 500);
  heartbeat.fn();
  heartbeat.fn();
  assert.equal(styleWrites, 1);
  ctx.document.getElementById('agy-office-preview-styles').remove();
  heartbeat.fn();
  assert.equal(styleWrites, 2);

  const queries = [];
  const data = { totalCols: 16384, previewCols: 256, totalRows: 1, matchedRows: 1, rows: [{ index: 0, cells: [] }] };
  api.sync({ request: async (method, args) => {
    assert.equal(method, 'office.parseExcel');
    queries.push(args.query);
    return data;
  } });
  const originalHooks = { ...ctx.React };
  const state = [];
  const refs = [];
  let stateIndex;
  let refIndex;
  let effects;
  let loadDeps;
  ctx.React.useState = initial => {
    const index = stateIndex++;
    if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
    return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
  };
  ctx.React.useRef = initial => refs[refIndex++] ??= { current: initial };
  ctx.React.useEffect = (fn, deps) => effects.push({ fn, deps });
  const viewNodes = item => Array.isArray(item) ? item.flatMap(viewNodes) :
    item?.type ? [item, ...item.children.flatMap(viewNodes)] : [];
  const renderWorkbook = () => {
    stateIndex = refIndex = 0;
    effects = [];
    const nodes = viewNodes(workbookView.type(workbookView.props));
    const load = effects[1];
    if (!loadDeps || load.deps.some((value, index) => value !== loadDeps[index])) {
      loadDeps = load.deps;
      load.fn();
    }
    return nodes;
  };
  renderWorkbook();
  host.children[0]._cleanup = effects.at(-1).fn();
  await new Promise(resolve => setImmediate(resolve));
  let nodes = renderWorkbook();
  assert.equal(nodes.filter(node => node.type === 'th').length, 257);
  assert.equal(nodes.filter(node => node.type === 'td').length, 257);
  assert.ok(nodes.some(node => node.children.includes('显示前 256 列，共 16384 列')));
  nodes.find(node => node.props?.['data-testid'] === 'agy-office-search-toggle').props.onClick();
  const input = renderWorkbook().find(node => node.type === 'input');
  const type = value => input.props.onChange({ target: { value } });
  const searchTimers = () => [...timers].filter(([, timer]) => timer.delay === 175);
  for (const value of ['a', 'ab', 'abc']) type(value);
  renderWorkbook();
  assert.deepEqual(queries, ['']);
  const [[searchTimerId, searchTimer]] = searchTimers();
  assert.equal(searchTimers().length, 1);
  timers.delete(searchTimerId);
  searchTimer.fn();
  renderWorkbook();
  assert.deepEqual(queries, ['', 'abc']);
  type('enter');
  input.props.onKeyDown({ key: 'Enter', target: { value: 'enter' }, preventDefault() {} });
  nodes = renderWorkbook();
  assert.deepEqual(queries, ['', 'abc', 'enter']);
  assert.equal(searchTimers().length, 0);
  type('clear before debounce');
  nodes.find(node => node.props?.['aria-label'] === '清除搜索').props.onClick();
  nodes = renderWorkbook();
  assert.deepEqual(queries, ['', 'abc', 'enter', '']);
  assert.equal(searchTimers().length, 0);
  nodes.find(node => node.props?.['data-testid'] === 'agy-office-search-toggle').props.onClick();
  renderWorkbook().find(node => node.type === 'input').props.onChange({ target: { value: 'pending on close' } });
  assert.equal(searchTimers().length, 1);
  Object.assign(ctx.React, originalHooks);

  const watched = [];
  let finishWatch;
  workbookView.props.lifecycle.watch(async isCurrent => {
    await new Promise(resolve => { finishWatch = resolve; });
    if (isCurrent()) watched.push('workbook');
  });
  const watchTimers = () => [...intervals.values()].filter(timer => timer.delay === 1500);
  assert.equal(watchTimers().length, 1);
  const oldWatch = watchTimers()[0].fn();

  // 2. 切换到 .docx Tab：增加第 2 个槽位，隐藏 .xlsx 槽位且保留旧实例
  tabXlsx.className = '';
  tabDocx.className = 'bg-secondary';
  assert.equal(api.sync(), true);
  assert.equal(renderCount, 2);
  assert.equal(host.children.length, 2);
  assert.equal(host.children[0].style.display, 'none');
  assert.equal(host.children[1].style.display, 'flex');
  const docxView = host.children[1]._view;
  docxView.props.lifecycle.watch(async isCurrent => { if (isCurrent()) watched.push('document'); });
  assert.equal(watchTimers().length, 1);
  finishWatch();
  await oldWatch;
  await watchTimers()[0].fn();
  assert.deepEqual(watched, ['document']);
  const onVisibilityChange = [...listeners].find(item => item.type === 'visibilitychange').fn;
  ctx.document.hidden = true;
  onVisibilityChange();
  assert.equal(intervals.size, 0);
  assert.equal(api.isActive(), false);
  ctx.document.hidden = false;
  onVisibilityChange();
  assert.equal(watchTimers().length, 1);

  // Unsupported tabs leave the host detached and pause preview watches.
  tabDocx.className = '';
  for (const tab of otherTabs) {
    tab.className = 'bg-secondary';
    assert.equal(api.sync(), false);
    assert.equal(host.parentElement, null);
    assert.equal(unmountCount, 0);
    assert.equal(watchTimers().length, 0);
    tab.className = '';
  }

  // Closing the workbook tab frees its cached preview.
  tabXlsx.remove();
  tabDocx.className = 'bg-secondary';
  assert.equal(api.sync(), true);
  assert.equal(unmountCount, 1);
  assert.equal(host.children.length, 1);
  assert.equal(searchTimers().length, 0);

  // A missing editor anchor must leave the native file editor untouched.
  subbar.remove();
  assert.equal(findEditorBodyCell(rightPane), null);
  assert.equal(api.sync(), false);
  assert.equal(host.parentElement, null);

  const sameTitle = createMockElement('button', {
    className: 'bg-secondary', attrs: { 'data-tab-id': 'unknown', title: '报告.docx' }
  });
  tabDocx.className = '';
  tabBar.appendChild(sameTitle);
  assert.equal(api._internals.getActiveOfficeTab(rightPane), null);
  sameTitle.remove();
  tabDocx.className = 'bg-secondary';

  const editor = createMockElement('div');
  const hooks = [];
  ctx.React.useEffect = fn => hooks.push(fn);
  const tree = docxView.type(docxView.props);
  const setRef = item => {
    if (Array.isArray(item)) item.forEach(setRef);
    else if (item?.props?.ref) item.props.ref.current = editor;
    else item?.children?.forEach(setRef);
  };
  setRef(tree);
  let enterRender;
  let completeRender;
  let renderFinished;
  const pendingRender = new Promise(resolve => { enterRender = resolve; });
  const finished = new Promise(resolve => { renderFinished = resolve; });
  ctx.__agyLoadOfficeVendor = () => ({
    async renderDocx(_bytes, container, _styles, { shouldMount }) {
      assert.equal(container, editor);
      enterRender(shouldMount);
      await new Promise(resolve => { completeRender = resolve; });
      const mounted = shouldMount();
      renderFinished(mounted);
      return mounted;
    }
  });
  api.sync({ request: async (method, args) => {
    if (method === 'office.readDocxMeta') return { size: 2, contentHash: 'fixture' };
    assert.equal(method, 'office.readDocxChunk');
    assert.equal(args.contentHash, 'fixture');
    return { offset: 0, nextOffset: 2, totalBytes: 2, chunkBase64: 'YWI=' };
  } });
  hooks[1]();
  const shouldMount = await pendingRender;
  assert.equal(shouldMount(), true);

  // Check disposal before React's passive effect cleanup is called.
  api.dispose();
  assert.equal(shouldMount(), false);
  completeRender();
  assert.equal(await finished, false);
  assert.equal(unmountCount, 2);
  assert.equal(listeners.size, 0);
  assert.equal(observers.size, 0);
  assert.equal(intervals.size, 0);
  assert.equal(timers.size, 0);
  assert.equal(history.pushState, originalPushState);
  assert.equal(history.replaceState, originalReplaceState);
  assert.equal(editorCell.classList.contains('agy-op-rel-host'), false);
  assert.equal(ctx.document.getElementById('agy-office-preview-styles'), null);
  assert.equal(ctx.__agyLoadOfficeVendor, undefined);
});

test('native preview mounts fallback body without split container, rejects multi-split/subbar, and dispatches openNativeTabOrSync object payloads', async () => {
  const code = readFileSync('lib/native-office-preview.js', 'utf8');
  const head = createMockElement('head');
  const body = createMockElement('body');
  const docRoot = createMockElement('html');
  docRoot.appendChild(head);
  docRoot.appendChild(body);

  const rightPane = createMockElement('div', { className: 'relative flex-1 flex min-w-0 h-full' });
  const tabBar = createMockElement('div', { className: 'border-b flex' });
  let existingClicks = 0;
  const tabDocx = createMockElement('button', {
    className: 'bg-secondary',
    attrs: { 'data-tab-id': 'file__/Users/test/Desktop/报告.docx', title: '报告.docx' }
  });
  tabDocx.click = () => { existingClicks++; };
  tabBar.appendChild(tabDocx);

  const subbar = createMockElement('div', { className: 'group/file-row px-2' });
  const fallbackBody = createMockElement('div');
  rightPane.appendChild(tabBar);
  rightPane.appendChild(subbar);
  rightPane.appendChild(fallbackBody);
  body.appendChild(rightPane);

  const ctx = vm.createContext({
    __agyLoadOfficeVendor: () => ({}),
    React: {
      createElement: (type, props, ...children) => ({ type, props, children }),
      useState: init => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: () => {},
      useRef: init => ({ current: init })
    },
    ReactDOM: {
      createRoot: container => ({
        render(view) { container._view = view; },
        unmount() {}
      })
    },
    document: {
      head,
      body,
      documentElement: docRoot,
      getElementById: id => docRoot.querySelectorAll('style,div').find(n => n.id === id) || null,
      createElement: tag => createMockElement(tag),
      querySelector: sel => docRoot.querySelector(sel),
      querySelectorAll: sel => docRoot.querySelectorAll(sel),
      addEventListener() {}
    },
    location: { search: '' },
    history: { pushState() {}, replaceState() {} },
    getComputedStyle: () => ({ position: 'static' }),
    AbortController,
    atob,
    URL,
    URLSearchParams,
    Map,
    Set,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener() {}
  });
  ctx.globalThis = ctx;

  vm.runInContext(code, ctx);
  const api = ctx.__agyOfficePreview;
  const { findEditorBodyCell } = api._internals;

  // Mount into the fallback body and ignore editor-like elements inside the preview host.
  assert.equal(findEditorBodyCell(rightPane), fallbackBody);
  assert.equal(api.sync({ options: { enabled: true, officePreview: true }, text: zh => zh }), true);
  const mountedHost = fallbackBody.children.find(c => c.dataset?.agyPowertoolsRoot === 'office-preview-host');
  assert.ok(mountedHost);
  mountedHost.appendChild(createMockElement('div', { style: { cssText: 'container-type: size' } }));
  mountedHost.appendChild(createMockElement('div', { className: 'group/file-row' }));
  assert.equal(findEditorBodyCell(rightPane), fallbackBody);
  assert.equal(api.sync(), true);

  // Multiple native split containers are ambiguous.
  const splitA = createMockElement('div', { style: { cssText: 'container-type: size' } });
  const splitB = createMockElement('div', { style: { cssText: 'container-type: size' } });
  splitA.appendChild(createMockElement('div'));
  splitB.appendChild(createMockElement('div'));
  fallbackBody.appendChild(splitA);
  fallbackBody.appendChild(splitB);
  assert.equal(findEditorBodyCell(rightPane), null);
  assert.equal(api.sync(), false);

  // Multiple native file rows are also ambiguous.
  splitB.remove();
  assert.equal(findEditorBodyCell(rightPane), splitA.firstElementChild);
  const extraSubbar = createMockElement('div', { className: 'group/file-row px-2' });
  rightPane.appendChild(extraSubbar);
  assert.equal(findEditorBodyCell(rightPane), null);
  extraSubbar.remove();

  // Reuse existing tabs and resolve SVG sources to a clickable ancestor.
  assert.equal(api.openNativeTabOrSync({ uri: 'file:///Users/test/Desktop/报告.docx' }), true);
  assert.equal(existingClicks, 1);

  let rowClicks = 0;
  const treeItem = {
    click() { rowClicks++; },
    closest: () => null
  };
  const svgIconChild = {
    closest: sel => String(sel).includes('[role="treeitem"]') ? treeItem : null
  };
  assert.equal(api.openNativeTabOrSync({
    uri: 'file:///Users/test/Desktop/fresh.xlsx',
    source: svgIconChild
  }), true);
  assert.equal(rowClicks, 1);

  let staleClicks = 0;
  assert.equal(api.openNativeTabOrSync({
    uri: 'file:///Users/test/Desktop/stale.xlsx',
    source: { isConnected: false, click() { staleClicks++; }, closest: () => null }
  }), false);
  assert.equal(staleClicks, 0);

  // Issue #829: say why a file outside the project cannot be previewed instead of a generic failure.
  const findView = node => node?._view?.props?.initialUri ? node._view : (node?.children || []).map(findView).find(Boolean);
  const view = findView(mountedHost);
  assert.ok(view);
  const shownErrorFor = async error => {
    const shown = [];
    let effects = 0;
    ctx.React.useState = init => [typeof init === 'function' ? init() : init, value => { if (typeof value === 'string' && value) shown.push(value); }];
    ctx.React.useEffect = effect => { if (++effects <= 2) effect(); };
    view.type({ ...view.props, getCtx: () => ({ text: (_, en) => en, request: async () => { throw error; } }) });
    await new Promise(resolve => setImmediate(resolve));
    return shown;
  };
  assert.deepEqual(await shownErrorFor(Object.assign(Error('x'), { code: 'OFFICE_WORKSPACE' })),
    ['This file is outside the current project folder and cannot be previewed']);
  assert.deepEqual(await shownErrorFor(Error('broken file')), ['Failed to load document']);

  api.dispose();
});

test('parseXlsxBuffer handles self-closing empty cells/rows/t tags, escaped currency, and locale currency brackets', () => {
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="\\¥#,##0.00;&quot;-¥&quot;#,##0.00;\\¥0.00"/>
    <numFmt numFmtId="165" formatCode="[$¥-804]#,##0.00"/>
  </numFmts>
  <cellXfs count="3">
    <xf numFmtId="0"/>
    <xf numFmtId="164"/>
    <xf numFmtId="165"/>
  </cellXfs>
</styleSheet>`;
  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S1" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`;
  const sstXml = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><r><t/></r><r><t>Hello</t></r><r><t xml:space="preserve"> World</t></r></si></sst>`;
  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"/><row r="2"><c r="A2" t="s"><v>0</v></c><c r="D2" s="0"/><c r="E2" s="1" t="n"><f>SUM(E1:E1)</f><v>413900.5</v></c><c r="F2" s="1" t="n"><v>-3300.5</v></c><c r="G2" s="1" t="n"><v>0</v></c><c r="H2" s="2" t="n"><v>-125.5</v></c></row></sheetData></worksheet>`;

  const xlsx = buildZip([
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: relsXml },
    { name: 'xl/sharedStrings.xml', data: sstXml },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml }
  ]);
  const parsed = parseXlsxBuffer(xlsx, { sheetIndex: 0 });
  const row2 = parsed.rows[1];
  assert.equal(row2.cells[0].v, 'Hello World');
  assert.equal(row2.cells[3], null);
  assert.equal(row2.cells[4].v, '¥413,900.50');
  assert.equal(row2.cells[4].f, 'SUM(E1:E1)');
  assert.equal(row2.cells[5].v, '-¥3,300.50');
  assert.equal(row2.cells[6].v, '¥0.00');
  assert.equal(row2.cells[7].v, '-¥125.50');
});

test('office-preview-vendor normalizes PUA/Wingdings list bullets and hardens external links', () => {
  const vendorSrc = readFileSync('lib/office-preview-vendor.js', 'utf8');
  const sandbox = vm.createContext({ window: {}, self: {}, globalThis: {}, URL });
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.runInContext(vendorSrc, sandbox);
  const vendor = sandbox.__agyLoadOfficeVendor();

  const fixedCss = vendor.normalizeWordSymbolCss(
    'p.num0:before{content:"\uf0b7\\9";font-family:"Symbol";} p.num1:before{content:"\\f0b7\\9";} p.num2:before{content:"§\\9";font-family:Wingdings;}'
  );
  assert.equal(fixedCss.includes('\uf0b7'), false);
  assert.equal(fixedCss.includes('\u00b7'), false);
  assert.equal(fixedCss.includes('\\f0b7'), false);
  assert.equal(/font-family:\s*['"]?(?:Symbol|Wingdings)/i.test(fixedCss), false);
  assert.equal(fixedCss.includes('\\9'), false);
  assert.equal(fixedCss.includes('\u2022'), true);
  assert.equal(fixedCss.includes('\u25aa'), true);

  const dom = new JSDOM('<div class="scope"><style>p.agy-docx:before{content:"";font-family:Symbol;}</style><span style="font-family:Wingdings;">§</span><a href="https://example.com/doc">link</a></div>');
  try {
    const root = dom.window.document.querySelector('.scope');
    vendor.normalizeWordSymbols(root);
    vendor.sanitizeOfficeContainer(root, 'scope');
    assert.match(root.querySelector('style').textContent, /•/);
    assert.equal(root.querySelector('span').textContent, '▪');
    assert.doesNotMatch(root.querySelector('span').style.fontFamily, /Wingdings/i);
    assert.equal(root.querySelector('a').target, '_blank');
    assert.equal(root.querySelector('a').rel, 'noopener noreferrer');
  } finally {
    dom.window.close();
  }
});

test('parseDelimitedBuffer decodes GB18030 Chinese CSV bytes cleanly', () => {
  // GB18030 for "中文,数量\r\n测试,123"
  const gbBytes = Buffer.from([
    0xd6, 0xd0, 0xce, 0xc4, 0x2c, 0xca, 0xfd, 0xc1, 0xbf, 0x0d, 0x0a,
    0xb2, 0xe2, 0xca, 0xd4, 0x2c, 0x31, 0x32, 0x33
  ]);
  const parsed = parseDelimitedBuffer(gbBytes, { ext: '.csv' });
  assert.equal(parsed.rows[0].cells[0].v, '中文');
  assert.equal(parsed.rows[0].cells[1].v, '数量');
  assert.equal(parsed.rows[1].cells[0].v, '测试');
  assert.equal(parsed.rows[1].cells[1].v, '123');
});

test('native host scopes Office RPCs and re-probes local-only access after renderer reloads', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-host-'));
  const dataDir = join(root, 'data');
  const wsDir = join(root, 'workspace');
  const outsideDir = join(root, 'outside');
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(wsDir, { recursive: true });
  mkdirSync(outsideDir, { recursive: true });

  const insideCsv = join(wsDir, 'sales.csv');
  const outsideCsv = join(outsideDir, 'secret.csv');
  const htmlFile = join(wsDir, 'index.html');
  writeFileSync(insideCsv, 'Item,Qty\nBook,3\n', 'utf8');
  writeFileSync(outsideCsv, 'Secret,Value\nToken,xyz\n', 'utf8');
  writeFileSync(htmlFile, '<!doctype html><title>Local preview</title>', 'utf8');

  const portFile = join(root, 'DevToolsActivePort');
  writeFileSync(portFile, '19222\n/devtools/browser\n', 'utf8');
  const settings = createSettingsStore(dataDir);
  const origin = 'https://127.0.0.1:41999';
  let currentTitle = 'Project - Antigravity';
  let currentSshKind = 'local';
  let contextId = 1;
  let receiveEvent = null;
  let lastReply = null;
  let lastEnhanceArgs;
  const probeContextIds = [];
  const evaluatedExpressions = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url) === 'http://127.0.0.1:19222/json/list') {
      return Response.json([{
        id: 'win-1',
        type: 'page',
        title: currentTitle,
        url: `${origin}/c/conv-office-1`,
        webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/win-1'
      }]);
    }
    return new Response('', { status: 404 });
  };

  let stopHost = null;
  try {
    stopHost = startNativeIntegration({
      parseSessionData: cid => ({
        conversationId: cid,
        workspace: { path: wsDir },
        turns: [],
        requests: [],
        errors: []
      }),
      portFile,
      dataDir,
      home: root,
      settings,
      wsl: false,
      localHtmlPreview: createLocalHtmlPreviewStore(),
      getSidecarOrigin: () => 'http://127.0.0.1:51999',
      promptEnhancer: {
        async enhance(args) {
          lastEnhanceArgs = args;
          return { ok: true, enhanced: 'Enhanced prompt' };
        }
      },
      onStatus() {},
      discover: async () => [],
      connect: async () => ({
        socket: { addEventListener() {}, close() {} },
        onEvent(fn) { receiveEvent = fn; },
        async send(method, params) {
          if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'main-frame' } } };
          if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 's1' };
          if (method === 'Runtime.evaluate') {
            const expr = String(params?.expression || '');
            evaluatedExpressions.push(expr);
            if (expr.includes('navigator.userAgent') && expr.includes('isHub')) {
              probeContextIds.push(params.contextId);
              return { result: { value: { ua: 'Antigravity/2.36.0', isHub: true, sshKind: currentSshKind, sshHost: '', title: currentTitle } } };
            }
            if (expr.includes('workspaceUris')) {
              return { result: { value: { cid: 'conv-office-1', uris: [pathToFileURL(wsDir).href] } } };
            }
            if (expr.startsWith('globalThis.__agyPowertoolsReceive?.(')) {
              const jsonStart = expr.indexOf(',') + 1;
              const jsonEnd = expr.lastIndexOf(')');
              lastReply = JSON.parse(expr.slice(jsonStart, jsonEnd));
              return { result: { value: true } };
            }
            return { result: { value: true } };
          }
          return {};
        }
      })
    });

    await stopHost.ready;
    const createContext = () => receiveEvent({
      method: 'Runtime.executionContextCreated',
      params: { context: { id: contextId, origin, auxData: { isDefault: true, frameId: 'main-frame' } } }
    });
    await createContext();

    const callRpc = async (id, method, extra = {}) => {
      lastReply = undefined;
      await receiveEvent({
        method: 'Runtime.bindingCalled',
        params: {
          name: '__agyPowertoolsHost',
          executionContextId: contextId,
          payload: JSON.stringify({ id, method, ...extra })
        }
      });
      return lastReply;
    };

    // Pasted paths are looked up for local windows only.
    const looked = await callRpc(90, 'composer.statPaths', { paths: [wsDir, insideCsv, join(wsDir, 'missing')] });
    assert.deepEqual(looked.entries.map(item => [item.uri, item.isDirectory, item.exists]), [
      [composerPathToFileUri(wsDir), true, true],
      [composerPathToFileUri(insideCsv), false, true],
      [composerPathToFileUri(join(wsDir, 'missing')), false, false]
    ]);
    currentSshKind = 'ssh';
    contextId = 2;
    await createContext();
    assert.ok((await callRpc(91, 'composer.statPaths', { paths: [wsDir] })).error);
    assert.ok((await callRpc(92, 'composer.readClipboardFiles')).error);
    currentSshKind = 'local';
    contextId = 3;
    await createContext();

    // 1. Default officePreview=false: ensureLoaded returns disabled without injecting vendor, RPC throws disabled
    const evalCountBefore = evaluatedExpressions.length;
    const disabledEnsure = await callRpc(1, 'office.ensureLoaded');
    assert.deepEqual(disabledEnsure, { ok: false, error: 'Office preview is disabled' });
    const injectedWhileDisabled = evaluatedExpressions.slice(evalCountBefore).some(e => e.includes('__agyLoadOfficeVendor'));
    assert.equal(injectedWhileDisabled, false);

    const disabledParse = await callRpc(2, 'office.parseExcel', { uri: pathToFileURL(insideCsv).href });
    assert.match(String(disabledParse?.error || ''), /关闭/);

    // 2. Enable officePreview=true: ensureLoaded injects vendor + UI; inside-workspace succeeds; spoofed roots rejected
    settings.set({ officePreview: true });
    const enabledEnsure = await callRpc(3, 'office.ensureLoaded');
    assert.deepEqual(enabledEnsure, { ok: true });
    assert.equal(evaluatedExpressions.some(e => e.includes('__agyLoadOfficeVendor') && e.includes('__agyOfficePreview')), true);

    const caps = await callRpc(4, 'office.capabilities');
    assert.deepEqual(caps, { supportedExtensions: ['.xlsx', '.csv', '.tsv', '.docx'] });

    const insideRes = await callRpc(5, 'office.parseExcel', { uri: pathToFileURL(insideCsv).href });
    assert.equal(insideRes.error, undefined);
    assert.equal(insideRes.rows[0].cells[0].v, 'Item');
    assert.equal(insideRes.rows[1].cells[0].v, 'Book');

    const spoofedOutside = await callRpc(6, 'office.parseExcel', {
      uri: pathToFileURL(outsideCsv).href,
      allowedWorkspaceRoots: [outsideDir],
      workspaceUris: [pathToFileURL(outsideDir).href]
    });
    assert.ok(spoofedOutside?.error, 'caller-supplied workspace roots must be ignored');
    assert.ok((await stopHost.getAllowedWorkspaceRoots()).length >= 1);

    const provider = await callRpc(9, 'beta.providerSave', {
      provider: { name: 'Test', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: 'test-key', models: ['test-model'] }
    });
    assert.equal(provider.ok, true);
    settings.set({
      localHtmlPreview: true,
      betaPromptEnhance: true,
      betaPromptEnhanceContext: true,
      betaAiEnhanceModel: `${provider.provider.id}::test-model`
    });
    const workspaceUri = pathToFileURL(wsDir).href;
    const enhancePayload = { draft: 'Review this workspace', workspaceUri, workspacePath: wsDir };
    const htmlPayload = { filePath: htmlFile };
    const assertLocalEnhance = (reply) => {
      assert.equal(reply.ok, true);
      assert.equal(lastEnhanceArgs?.includeWorkspaceContext, true);
      assert.equal(lastEnhanceArgs?.workspaceUri, workspaceUri);
      assert.equal(lastEnhanceArgs?.workspacePath, wsDir);
      assert.equal(lastEnhanceArgs?.isRemoteSsh, false);
      assert.equal(lastEnhanceArgs?.remoteUnknown, false);
    };
    assert.equal((await callRpc(10, 'htmlPreview.register', htmlPayload)).fileName, 'index.html');
    assertLocalEnhance(await callRpc(11, 'beta.enhancePrompt', enhancePayload));

    // 3. Remote SSH window title fail-closed on both ensureLoaded and RPCs
    currentTitle = 'Project [SSH: prod-box]';
    await stopHost.check();
    const sshEnsure = await callRpc(7, 'office.ensureLoaded');
    assert.equal(sshEnsure.ok, false);
    assert.match(sshEnsure.error, /SSH/i);

    const sshParse = await callRpc(8, 'office.parseExcel', { uri: pathToFileURL(insideCsv).href });
    assert.match(String(sshParse?.error || ''), /SSH/);
    assert.deepEqual(await stopHost.getAllowedWorkspaceRoots(), []);

    currentTitle = 'Project - Antigravity';
    await stopHost.check();
    let reloadRpcId = 12;
    const callAfterReload = async (method, payload) => {
      await receiveEvent({ method: 'Runtime.executionContextsCleared' });
      contextId += 1;
      await createContext();
      const probeCount = probeContextIds.length;
      const reply = await callRpc(reloadRpcId++, method, payload);
      assert.deepEqual(probeContextIds.slice(probeCount), [contextId], method);
      return reply;
    };

    currentSshKind = ' LoCaL ';
    assert.deepEqual(await callAfterReload('office.ensureLoaded'), { ok: true });
    const reloadedParse = await callAfterReload('office.parseExcel', { uri: pathToFileURL(insideCsv).href });
    assert.equal(reloadedParse.rows[1].cells[0].v, 'Book');
    assert.equal((await callAfterReload('htmlPreview.register', htmlPayload)).fileName, 'index.html');
    assertLocalEnhance(await callAfterReload('beta.enhancePrompt', enhancePayload));

    currentSshKind = 'ssh';
    const unresolved = await callAfterReload('office.ensureLoaded');
    assert.equal(unresolved.ok, false);
    assert.match(unresolved.error, /SSH/i);
    assert.match((await callAfterReload('office.parseExcel', { uri: pathToFileURL(insideCsv).href })).error, /SSH/);
    assert.equal((await callAfterReload('htmlPreview.register', htmlPayload)).errorCode, 'HTML_PREVIEW_LOCAL_ONLY');
    lastEnhanceArgs = undefined;
    assert.equal((await callAfterReload('beta.enhancePrompt', enhancePayload)).ok, true);
    assert.equal(lastEnhanceArgs?.remoteUnknown, true);
    assert.equal(lastEnhanceArgs?.workspaceUri, '');
    assert.equal(lastEnhanceArgs?.workspacePath, '');
    assert.deepEqual(await stopHost.getAllowedWorkspaceRoots(), []);
  } finally {
    await stopHost?.();
    globalThis.fetch = originalFetch;
    rmSync(root, { recursive: true, force: true });
  }
});

test('startSidecarWebUi mounts Office Preview routes ahead of generic routes, refuses all Office endpoints when disabled, and uses host-owned workspace roots', async () => {
  const root = mkdtempSync(join(tmpdir(), 'agy-office-sidecar-'));
  const wsDir = join(root, 'ws');
  const outsideDir = join(root, 'outside');
  mkdirSync(wsDir, { recursive: true });
  mkdirSync(outsideDir, { recursive: true });
  writeFileSync(join(wsDir, 'budget.csv'), 'Name,Amount\nCompute,42\n', 'utf8');
  writeFileSync(join(outsideDir, 'leak.csv'), 'Secret,1\n', 'utf8');

  const probeServer = createServer();
  const port = await new Promise((resolve, reject) => {
    probeServer.once('error', reject);
    probeServer.listen(0, '127.0.0.1', () => {
      const addr = probeServer.address();
      probeServer.close(() => resolve(addr.port));
    });
  });

  let officeEnabled = false;
  let currentLang = 'fr';
  const token = 'sidecar-test-token-164';
  const closeWebUi = await startSidecarWebUi({
    port,
    token,
    version: '2.20.0-beta.1',
    getStatus: async () => ({ healthy: true, enabled: true, language: currentLang }),
    getAllowedWorkspaceRoots: () => [wsDir],
    isOfficePreviewEnabled: () => officeEnabled
  });

  try {
    const base = `http://127.0.0.1:${port}`;
    // Unauthorized requests rejected with 401
    assert.equal((await fetch(`${base}/office-preview`)).status, 401);
    assert.equal((await fetch(`${base}/api/office/list`, { method: 'POST' })).status, 401);

    // Disabled gate refuses /office-preview, /office-vendor.js, and /api/office/* with 403
    assert.equal((await fetch(`${base}/office-preview?token=${token}`)).status, 403);
    assert.equal((await fetch(`${base}/office-vendor.js`)).status, 403);
    assert.equal((await fetch(`${base}/api/office/list`, {
      method: 'POST',
      headers: { 'x-sidecar-token': token, 'content-type': 'application/json' },
      body: '{}'
    })).status, 403);

    // Enabled gate serves localized HTML, vendor bundle, and enforces host-owned roots
    officeEnabled = true;
    const htmlRes = await fetch(`${base}/office-preview?token=${token}`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Aperçu Office/);

    const vendorRes = await fetch(`${base}/office-vendor.js`);
    assert.equal(vendorRes.status, 200);
    assert.match(await vendorRes.text(), /__agyLoadOfficeVendor/);

    const listRes = await fetch(`${base}/api/office/list`, {
      method: 'POST',
      headers: { 'x-sidecar-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ workspaceUris: [outsideDir], allowedWorkspaceRoots: [outsideDir] })
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.deepEqual(listData.files.map(f => f.name), ['budget.csv']);
  } finally {
    await closeWebUi();
    rmSync(root, { recursive: true, force: true });
  }
});
