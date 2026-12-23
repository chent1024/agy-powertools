import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { appendFileSync, copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, utimesSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  buildExportFilename,
  exportConversationMarkdown,
  exportTranscript,
  formatConversationMarkdown,
  listRecentConversations,
  parseSessionData,
  parseTurnToolDetails,
  resolveIntentTurns,
  sessionFileSnapshot,
  wrapCodeFence
} from '../lib/session-parser.mjs';
import { readDatabase } from '../lib/database.mjs';
import { pricedSession } from '../lib/native-host.mjs';

// These fixtures only use protobuf integers and length-delimited fields.
const varint = value => {
  const bytes = [];
  do {
    bytes.push((value & 127) | (value > 127 ? 128 : 0));
    value >>>= 7;
  } while (value);
  return Buffer.from(bytes);
};
const pack = (...parts) => Buffer.concat(parts);
const uint = (field, value) => pack(varint(field * 8), varint(value));
const field = (tag, value) => {
  const data = Buffer.from(value);
  return pack(varint(tag * 8 + 2), varint(data.length), data);
};
const epoch = 1767225600;
const time = seconds => field(1, uint(1, epoch + seconds));
const end = seconds => field(8, uint(1, epoch + seconds));
const neon = 'Gemini 4 Neon (High)';
const hydrogen = 'Gemini Hydrogen (High)';
const rates = [
  { model: 'gemini-hydrogen', input: 1, cache: 0.1, output: 2, until: '2099-01-01', next: { input: 2, cache: 0.2, output: 4 } },
  { model: 'gemini-neon', input: 3, cache: 0.3, output: 6 }
];
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('incremental transcript reads recover split UTF-8, short reads and truncation', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-jsonl-delta-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'delta', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const transcript = join(logs, 'transcript.jsonl');
  const parse = () => parseSessionData('delta', { appDataDir: root, includeSessions: false });
  const line = (step_index, content) => Buffer.from(JSON.stringify({ step_index, type: 'USER_INPUT', content }));
  const first = Buffer.concat([line(0, '首轮提问'), Buffer.from('\n')]);
  const second = line(1, '第二轮提问');
  const boundary = second.indexOf('第') + 1;
  writeFileSync(transcript, Buffer.concat([first, second.subarray(0, boundary)]));
  assert.deepEqual(parse().turns.map(t => t.promptTitle), ['首轮提问']);

  appendFileSync(transcript, second.subarray(boundary));
  assert.deepEqual(parse().turns.map(t => t.promptTitle), ['首轮提问', '第二轮提问']);

  appendFileSync(transcript, Buffer.concat([Buffer.from('\n'), line(2, '第三轮提问')]));
  const actualRead = fs.readSync;
  let shortReads = 0;
  const mock = t.mock.method(fs, 'readSync', (fd, buffer, offset, length, position) => {
    if (position === first.length && shortReads++ === 0) return 0;
    return actualRead(fd, buffer, offset, length, position);
  });
  syncBuiltinESMExports();
  try {
    assert.deepEqual(parse().turns.map(t => t.promptTitle), ['首轮提问', '第二轮提问', '第三轮提问']);
    assert.equal(shortReads, 1);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }

  writeFileSync(transcript, line(0, '改写后的会话'));
  assert.deepEqual(parse().turns.map(t => t.promptTitle), ['改写后的会话']);
});

function rollbackFixture(t) {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-session-rollback-'));
  t.after(() => rmSync(appDataDir, { recursive: true, force: true }));
  const id = 'rollback';
  const logs = join(appDataDir, 'brain', id, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const transcript = join(logs, 'transcript.jsonl');
  const fullTranscript = join(logs, 'transcript_full.jsonl');
  const options = { appDataDir, includeSessions: false };
  const jsonl = steps => steps.map(step => JSON.stringify(step)).join('\n') + '\n';
  return { id, transcript, fullTranscript, options, jsonl };
}

test('Issue #561: in-place edit replaces obsolete turns in cached and supplied transcripts', t => {
  const { id, transcript, options, jsonl } = rollbackFixture(t);
  const mockSteps = [
    { type: 'USER_INPUT', step_index: 0, content: 'Turn 1' },
    { type: 'PLANNER_RESPONSE', step_index: 1, content: 'ok' },
    { type: 'USER_INPUT', step_index: 5, content: 'Turn 2' },
    { type: 'PLANNER_RESPONSE', step_index: 6, content: 'ok' },
    { type: 'USER_INPUT', step_index: 10, content: 'Turn 3 (obsolete)' },
    { type: 'PLANNER_RESPONSE', step_index: 11, content: 'old' },
    { type: 'USER_INPUT', step_index: 15, content: 'Turn 4 (obsolete)' },
    { type: 'PLANNER_RESPONSE', step_index: 16, content: 'old' },
    { type: 'USER_INPUT', step_index: 10, content: 'Turn 3 (edited)' },
    { type: 'PLANNER_RESPONSE', step_index: 11, content: 'new' },
    { type: 'USER_INPUT', step_index: 15, content: 'Turn 4 (current)' },
    { type: 'PLANNER_RESPONSE', step_index: 16, content: 'ok' },
    { type: 'USER_INPUT', step_index: 20, content: 'Turn 5 (current)' },
    { type: 'PLANNER_RESPONSE', step_index: 21, content: 'ok' }
  ];
  writeFileSync(transcript, jsonl(mockSteps.slice(0, 8)));
  assert.equal(parseSessionData(id, options).turns.length, 4);
  appendFileSync(transcript, jsonl(mockSteps.slice(8)));

  const expected = [
    [1, 0, 1, 'Turn 1'],
    [2, 5, 6, 'Turn 2'],
    [3, 10, 11, 'Turn 3 (edited)'],
    [4, 15, 16, 'Turn 4 (current)'],
    [5, 20, 21, 'Turn 5 (current)']
  ];
  for (const data of [parseSessionData(id, options), parseSessionData(id, { ...options, transcriptSteps: mockSteps })]) {
    assert.deepEqual(data.turns.map(turn => [turn.turnNumber, turn.stepIndexStart, turn.stepIndexEnd, turn.prompt]), expected);
    assert.equal(data.telemetry.stepCount, 10);
  }
});

test('Issue #561: rollback to the first turn drops later indices from snapshots, exports and intent tails', async t => {
  const { id, transcript, fullTranscript, options, jsonl } = rollbackFixture(t);
  const current = [
    { type: 'USER_INPUT', step_index: 0, content: 'Restart here' },
    { type: 'PLANNER_RESPONSE', step_index: 1, content: 'Current reply' }
  ];
  const steps = [
    { type: 'USER_INPUT', step_index: 0, content: 'Abandoned start' },
    { type: 'PLANNER_RESPONSE', step_index: 1, content: 'x'.repeat(256 * 1024) },
    { type: 'USER_INPUT', step_index: 5, content: 'Abandoned follow-up' },
    { type: 'ERROR_MESSAGE', step_index: 6, content: 'Abandoned error' },
    ...current
  ];
  writeFileSync(transcript, jsonl(steps));
  writeFileSync(fullTranscript, jsonl(steps));

  const data = parseSessionData(id, options);
  assert.deepEqual(data.turns.map(turn => turn.prompt), ['Restart here']);
  assert.deepEqual(data.errors, []);
  assert.equal(fs.readFileSync(exportTranscript(id, 1, options).rawSnapshotPath, 'utf8'), jsonl(current));
  const markdown = exportConversationMarkdown(id, options);
  assert.equal(markdown.turnCount, 1);
  assert.doesNotMatch(markdown.markdown, /Abandoned/);

  const turns = [{ user: 'Restart here', assistant: 'Current reply', stepIndex: 0 }];
  assert.deepEqual(await resolveIntentTurns(id, [], options.appDataDir), turns);
});

test('Issue #561: hydration and tool details respect rollback within a turn', t => {
  const { id, transcript, fullTranscript, options, jsonl } = rollbackFixture(t);
  const prompt = { type: 'USER_INPUT', step_index: 0, content: 'Check the files' };
  const planner = (step_index, content, path) => ({
    type: 'PLANNER_RESPONSE', step_index, content, tool_calls: [{ name: 'read_file', args: { Path: path } }]
  });
  const old = [
    prompt,
    planner(2, 'Obsolete reply', 'obsolete.txt'),
    { type: 'USER_INPUT', step_index: 5, content: 'Abandoned follow-up' },
    planner(6, 'Obsolete follow-up reply', 'abandoned.txt')
  ];
  const rollback = { type: 'GENERIC', step_index: 1, content: 'Restarted' };
  const current = planner(2, 'Untruncated current reply', 'current.txt');
  const steps = [...old, rollback, { ...current, content: 'Current...', truncated_fields: ['content'] }];
  writeFileSync(transcript, jsonl(steps));
  writeFileSync(fullTranscript, jsonl([...old, rollback, current]));

  const data = parseSessionData(id, { ...options, includeTranscriptContent: true });
  assert.deepEqual(data.turns.map(turn => turn.assistantMessages), [['Untruncated current reply']]);
  const markdown = exportConversationMarkdown(id, options);
  assert.match(markdown.markdown, /Untruncated current reply/);
  assert.doesNotMatch(markdown.markdown, /Obsolete/);
  for (const detailOptions of [options, { ...options, transcriptSteps: steps }]) {
    const details = parseTurnToolDetails(id, 0, detailOptions);
    assert.equal(details.toolCount, 1);
    assert.deepEqual(details.toolGroups.flatMap(group => group.items.map(item => item.itemLabel)), ['current.txt']);
    assert.equal(parseTurnToolDetails(id, 5, detailOptions).toolCount, 0);
  }
});

test('Issue #561: a transcript with increasing, sparse indices keeps every turn and step', t => {
  const { id, transcript, options, jsonl } = rollbackFixture(t);
  const steps = [
    { type: 'USER_INPUT', step_index: 0, content: 'First prompt' },
    { type: 'PLANNER_RESPONSE', step_index: 1, content: 'First reply' },
    { type: 'USER_INPUT', step_index: 5, content: 'Second prompt' },
    { type: 'PLANNER_RESPONSE', step_index: 9, content: 'Second reply' }
  ];
  writeFileSync(transcript, jsonl(steps));
  const data = parseSessionData(id, options);
  assert.deepEqual(data.turns.map(turn => [turn.prompt, turn.assistantPreview]), [
    ['First prompt', 'First reply'], ['Second prompt', 'Second reply']
  ]);
  assert.equal(data.telemetry.stepCount, steps.length);
  assert.equal(fs.readFileSync(exportTranscript(id, undefined, options).rawSnapshotPath, 'utf8'), jsonl(steps));
});

test('conversation titles scan the 64 KiB head and fall back when the first user line crosses it', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-jsonl-title-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (id, records) => {
    const logs = join(root, 'brain', id, '.system_generated', 'logs');
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, 'transcript.jsonl'), records.map(record => JSON.stringify(record)).join('\n'));
  };
  const filler = { type: 'GENERIC', content: 'x'.repeat(64 * 1024) };
  write('head', [{ type: 'USER_INPUT', content: '<USER_REQUEST>首行标题\n正文</USER_REQUEST>' }, filler]);
  write('crossing', [filler, { type: 'USER_INPUT', content: '后面的标题' }]);
  const actualRead = fs.readFileSync;
  let fullReads = 0;
  const mock = t.mock.method(fs, 'readFileSync', (path, ...args) => {
    if (typeof path === 'number') fullReads++;
    return actualRead(path, ...args);
  });
  syncBuiltinESMExports();
  try {
    const titles = Object.fromEntries(listRecentConversations({ appDataDir: root }).map(s => [s.conversationId, s.title]));
    assert.deepEqual(titles, { head: '首行标题', crossing: '后面的标题' });
    assert.equal(fullReads, 1);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('incremental transcript cache evicts by both entry count and total file bytes', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-jsonl-budget-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const seed = (id, padding = 0) => {
    const logs = join(root, 'brain', id, '.system_generated', 'logs');
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, 'transcript.jsonl'), `${' '.repeat(padding)}{"step_index":0,"type":"USER_INPUT","content":"Check cache"}\n`);
  };
  const actualRead = fs.readFileSync;
  let fullReads = 0;
  const mock = t.mock.method(fs, 'readFileSync', (path, ...args) => {
    if (typeof path === 'number') fullReads++;
    return actualRead(path, ...args);
  });
  const parse = id => assert.equal(parseSessionData(id, { appDataDir: root, includeSessions: false }).telemetry.stepCount, 1);
  syncBuiltinESMExports();
  try {
    for (let i = 0; i <= 16; i++) {
      seed(String(i));
      parse(String(i));
    }
    assert.equal(fullReads, 17);
    parse('16');
    assert.equal(fullReads, 17);
    parse('0');
    assert.equal(fullReads, 18);

    seed('large-first', 9 * 1024 * 1024);
    seed('large-second', 9 * 1024 * 1024);
    parse('large-first');
    parse('large-first');
    parse('large-second');
    assert.equal(fullReads, 20);
    parse('large-first');
    assert.equal(fullReads, 21);

    seed('oversized', 16 * 1024 * 1024);
    parse('oversized');
    parse('oversized');
    assert.equal(fullReads, 23);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
});

test('session TTFT counts buffered samples and excludes them from genuine percentiles', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-session-ttft-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'ttft', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(root, 'conversations'));
  writeFileSync(join(logs, 'transcript.jsonl'), '{"step_index":0,"type":"USER_INPUT","content":"Measure latency"}\n');
  const db = new DatabaseSync(join(root, 'conversations', 'ttft.db'));
  try {
    db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB);');
    const insert = db.prepare('INSERT INTO gen_metadata VALUES (?, ?)');
    const duration = (secs, nanos = 0) => pack(uint(1, secs), uint(2, nanos));
    const add = (idx, output, ttft, stream) => insert.run(idx, pack(field(1, pack(
      field(4, uint(3, output)), field(11, ttft), field(12, stream), field(21, neon)
    )), uint(2, idx)));
    add(1, 200, duration(1), duration(2));
    add(2, 300, duration(3), duration(4));
    add(3, 1707, duration(18), duration(0, 800_000_000));
    add(4, 200, duration(0), duration(3));
  } finally {
    db.close();
  }
  const { telemetry } = parseSessionData('ttft', { appDataDir: root, includeSessions: false });
  assert.deepEqual([
    telemetry.avgTtftMs, telemetry.p50TtftMs, telemetry.p90TtftMs, telemetry.lastTtftMs, telemetry.bufferedTtftCount
  ], [2000, 2000, 2800, 3000, 1]);
});

test('database parse cache keeps 16 entries and evicts the least recently used DB', t => {
  const appDataDir = mkdtempSync(join(tmpdir(), 'agy-db-lru-'));
  t.after(() => rmSync(appDataDir, { recursive: true, force: true }));
  const conversations = join(appDataDir, 'conversations');
  mkdirSync(conversations);
  const firstFile = join(conversations, '0.db');
  const db = new DatabaseSync(firstFile);
  try {
    db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
  } finally {
    db.close();
  }
  const first = readDatabase(appDataDir, '0');
  assert.ok(first);
  let second;
  for (let i = 1; i < 16; i++) {
    copyFileSync(firstFile, join(conversations, `${i}.db`));
    const parsed = readDatabase(appDataDir, String(i));
    assert.ok(parsed);
    if (i === 1) second = parsed;
  }
  assert.equal(readDatabase(appDataDir, '0'), first);
  copyFileSync(firstFile, join(conversations, '16.db'));
  assert.ok(readDatabase(appDataDir, '16'));
  assert.equal(readDatabase(appDataDir, '0'), first);
  assert.notEqual(readDatabase(appDataDir, '1'), second);
  const modified = new Date(Date.now() + 10000);
  utimesSync(firstFile, modified, modified);
  assert.notEqual(readDatabase(appDataDir, '0'), first);
});

function fixture(t, steps, seed, { withPayload = false } = {}) {
  const root = mkdtempSync(join(process.cwd(), '.agy-test-compact-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'compact', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(root, 'conversations'));
  const transcript = join(logs, 'transcript.jsonl');
  const parse = (count = steps.length, execution) => {
    writeFileSync(transcript, steps.slice(0, count).map(([step_index, type, content, model, usage]) => JSON.stringify({
      step_index, type, content, model, created_at: new Date((epoch + step_index) * 1000).toISOString(), ...usage
    })).join('\n'));
    return parseSessionData('compact', { appDataDir: root, includeSessions: false, execution });
  };
  const write = (seed, init = false) => {
    const db = new DatabaseSync(join(root, 'conversations', 'compact.db'));
    try {
      if (init) {
        db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
        if (withPayload) db.exec('ALTER TABLE steps ADD COLUMN step_payload BLOB');
      }
      const step = db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, 3, ?)');
      const gen = db.prepare('INSERT INTO gen_metadata VALUES (?, ?)');
      const contextGen = (idx, { used = 0, refs = [], usage = [], error = '', model = neon, ttft, stream, max = 512000, executionId = '' }) => {
        const context = pack(uint(1, used), ...(max ? [uint(4, max)] : []));
        const chat = pack(field(21, model), field(9, field(10, context)),
          ...(usage.length ? [field(4, pack(...usage))] : []),
          ...(ttft == null ? [] : [field(11, uint(1, ttft))]),
          ...(stream == null ? [] : [field(12, uint(1, stream))]));
        gen.run(idx, pack(field(1, chat), ...refs.map(ref => uint(2, ref)), field(4, executionId), ...(error ? [field(5, error)] : [])));
      };
      const chat = (idx, model = neon, refs = [idx], modelEnum = 1532) => {
        step.run(idx, 15, pack(time(idx), end(idx + 5)));
        gen.run(idx, pack(field(1, pack(uint(3, modelEnum), field(4, pack(uint(2, 100), uint(3, 300), uint(5, 900))),
          field(11, uint(1, 2)), field(12, uint(1, 3)), field(21, model))), ...refs.map(ref => uint(2, ref))));
      };
      const checkpoint = (idx, { model = 1530, input = 200, cache = 800, output = 20, elapsed = 10, id = '' } = {}) => {
        const usage = pack(uint(1, model), uint(2, input), uint(3, output), uint(5, cache), uint(9, 5), field(7, id));
        step.run(idx, 23, pack(time(idx), end(idx + elapsed), field(9, usage)));
      };
      const checkpointSummary = (idx, summary) => {
        checkpoint(idx);
        db.prepare('UPDATE steps SET step_payload = ? WHERE idx = ?').run(field(30, field(5, summary)), idx);
      };
      const stepTiming = (idx, { firstVisible, finished }) => step.run(idx, 15, pack(time(idx),
        field(6, uint(1, epoch + firstVisible)), field(7, uint(1, epoch + finished))));
      seed({ chat, checkpoint, contextGen, checkpointSummary, stepTiming });
    } finally {
      db.close();
    }
  };
  write(seed, true);
  return Object.assign(parse, { write });
}

test('model selections keep dotted versions and stop before trailing prompt text', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', 'User changed setting `Model Selection` from Gemini 3.5 Flash to Gemini 3.1 Pro (High). Check this.\nMore text.'],
    [1, 'PLANNER_RESPONSE', 'reply'],
    [2, 'USER_INPUT', 'follow-up']
  ], () => {})();
  const model = 'Gemini 3.1 Pro (High)';
  assert.equal(parsed.modelName, model);
  assert.deepEqual(parsed.turns.map(turn => turn.models), [[model], [model]]);
  assert.equal(parsed.turns[0].shortModel, '3.1 Pro');
});

test('later model changes do not relabel earlier turns or override step and database evidence', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', 'before any selection'], [1, 'PLANNER_RESPONSE', 'reply'],
    [2, 'USER_INPUT', 'User changed setting `Model Selection` from Automatic to Gemini 4 Neon (High).'],
    [3, 'PLANNER_RESPONSE', 'reply'],
    [4, 'USER_INPUT', '<SYSTEM>User changed setting `Model Selection` from Gemini 4 Neon (High) to Claude Opus 5.5 (Thinking).</SYSTEM>'],
    [5, 'PLANNER_RESPONSE', 'reply'],
    [6, 'USER_INPUT', 'step evidence'], [7, 'PLANNER_RESPONSE', 'reply', hydrogen],
    [8, 'USER_INPUT', 'database evidence'], [9, 'PLANNER_RESPONSE', 'reply', hydrogen]
  ], ({ chat }) => chat(9, neon))();
  assert.deepEqual(parsed.turns.map(turn => turn.modelName), ['', neon, 'Claude Opus 5.5 (Thinking)', hydrogen, neon]);
});

test('session token totals use SQLite requests, including unnamed input-only and cache-only generations', t => {
  const steps = [
    [0, 'USER_INPUT', 'prompt'],
    [1, 'PLANNER_RESPONSE', 'reply', neon, { input_tokens: 2, cache_read_tokens: 1, output_tokens: 3 }]
  ];
  const parsed = fixture(t, steps, ({ chat, contextGen, checkpoint }) => {
    chat(1);
    contextGen(2, { model: '', usage: [uint(2, 50)] });
    contextGen(3, { model: '', usage: [uint(5, 100)] });
    checkpoint(4, { input: 50, cache: 200, output: 100 });
  })();
  const { totalTokens, inputTokens, cacheReadTokens, outputTokens, cacheHitPercent } = parsed.telemetry;
  assert.equal(parsed.turns[0].inputTokens, 100);
  assert.equal(parsed.requests.length, 4);
  assert.equal(parsed.requests.filter(r => r.status === 'recorded' && !r.model).length, 2);
  assert.deepEqual({ totalTokens, inputTokens, cacheReadTokens, outputTokens, cacheHitPercent }, {
    totalTokens: 1800, inputTokens: 200, cacheReadTokens: 1200, outputTokens: 400, cacheHitPercent: 85.7
  });

  const fallback = fixture(t, steps, ({ contextGen }) => contextGen(1, { refs: [1] }))();
  assert.equal(fallback.requests.length, 1);
  assert.equal(fallback.telemetry.totalTokens, 6);
  assert.equal(fallback.telemetry.inputTokens, 2);
  assert.equal(fallback.telemetry.cacheReadTokens, 1);
  assert.equal(fallback.telemetry.outputTokens, 3);
  assert.equal(fallback.telemetry.cacheHitPercent, 33.3);
});

test('session error count matches all linked steps and uses conservative text matching for step-less failures', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', 'first prompt'],
    [1, 'PLANNER_RESPONSE', 'reply'],
    [2, 'ERROR_MESSAGE', 'first wrapped message'],
    [3, 'ERROR_MESSAGE', 'second wrapped message'],
    [4, 'ERROR_MESSAGE', 'Error:   QUOTA exceeded'],
    [5, 'ERROR_MESSAGE', 'quota exceeded'],
    [6, 'ERROR_MESSAGE', 'connection reset'],
    [7, 'ERROR_MESSAGE', 'ambiguous'],
    [8, 'ERROR_MESSAGE', 'transcript only'],
    [10, 'USER_INPUT', 'second prompt'],
    [11, 'ERROR_MESSAGE', 'connection reset'],
    [12, 'ERROR_MESSAGE', 'ambiguous']
  ], ({ contextGen }) => {
    contextGen(1, { refs: [1, 2, 3], error: 'provider error', executionId: 'first' });
    contextGen(2, { error: 'quota exceeded' });
    contextGen(3, { error: 'connection reset', executionId: 'first' });
    contextGen(4, { error: 'ambiguous' });
    contextGen(5, { error: 'database only' });
  })();
  assert.equal(parsed.requests.find(r => r.error === 'provider error').stepIndex, 1);
  assert.equal(parsed.requests.filter(r => r.error).length, 5);
  assert.equal(parsed.errors.length, 9);
  assert.equal(parsed.telemetry.errorCount, 10);
});

test('session model time includes non-streamed generations and checkpoints, with separate stream performance', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', 'prompt'],
    [1, 'PLANNER_RESPONSE', 'reply']
  ], ({ contextGen, checkpoint }) => {
    contextGen(1, { refs: [1], usage: [uint(3, 200)], ttft: 2, stream: 4 });
    contextGen(2, { usage: [uint(3, 500)], ttft: 9, stream: 0 });
    contextGen(3, { usage: [uint(3, 100)], stream: 2 });
    contextGen(4, { error: 'failed after timing was recorded', ttft: 3, stream: 1 });
    checkpoint(5, { elapsed: 7 });
    checkpoint(6, { elapsed: -1 });
    checkpoint(7, { elapsed: 0 });
  })();
  const { modelTimeMs, generationTimeMs, timedOutputTokens, tps, avgTtftMs } = parsed.telemetry;
  assert.deepEqual({ modelTimeMs, generationTimeMs, timedOutputTokens, tps, avgTtftMs }, {
    modelTimeMs: 28000, generationTimeMs: 4000, timedOutputTokens: 200, tps: 50, avgTtftMs: 2000
  });
});

test('session average and peak speed use the same samples when a short stream is faster', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', 'prompt'],
    [1, 'PLANNER_RESPONSE', 'reply']
  ], ({ contextGen }) => {
    contextGen(1, { refs: [1], usage: [uint(3, 400)], ttft: 2, stream: 4 });
    contextGen(2, { usage: [uint(3, 400)], ttft: 2, stream: 1 });
  })();
  assert.deepEqual(parsed.requests.map(r => r.tps), [100, 400]);
  assert.equal(parsed.telemetry.latestTps, 400);
  assert.equal(parsed.telemetry.peakTps, 100);
  assert.equal(parsed.telemetry.tps, 100);
});

test('pure /compact owns multiple checkpoint requests at inclusive bounds and keeps its fee after the next turn', t => {
  const parse = fixture(t, [
    [0, 'USER_INPUT', 'normal'], [2, 'PLANNER_RESPONSE', 'done'],
    [4, 'USER_INPUT', '/compact'], [7, 'CHECKPOINT', ''],
    [10, 'USER_INPUT', 'next'], [12, 'PLANNER_RESPONSE', 'answer']
  ], ({ chat, checkpoint }) => {
    chat(2); chat(12);
    for (const idx of [1, 3, 4, 7, 8, 10]) checkpoint(idx);
    checkpoint(6, { model: 0, input: 100, cache: 400, output: 40, elapsed: 5 });
  });
  const parsed = parse();
  const compact = parsed.turns[1];
  assert.deepEqual({
    range: [compact.stepIndexStart, compact.stepIndexEnd], count: compact.compactionCount,
    model: compact.modelName, models: compact.models, short: compact.shortModel, requestCount: compact.requestCount,
    input: compact.inputTokens, newInput: compact.newInputTokens, cache: compact.cacheReadTokens, totalInput: compact.totalInputTokens,
    output: compact.outputTokens, thinking: compact.thinkingTokens, hit: compact.cacheHitPercent,
    status: compact.status, duration: compact.durationMs, tps: compact.tps
  }, {
    range: [4, 7], count: 3, model: hydrogen, models: [hydrogen, neon], short: 'Hydrogen → Neon', requestCount: 0,
    input: 500, newInput: 500, cache: 2000, totalInput: 2500, output: 80, thinking: 15, hit: 80,
    status: 'complete', duration: 25000, tps: null
  });
  assert.equal(compact.isCompactionTurn, true);
  assert.equal(compact.completedAtIso, new Date((epoch + 17) * 1000).toISOString());
  assert.equal(parsed.telemetry.tps, 100);
  assert.equal(parsed.requests.find(r => r.stepIndex === 6).model, neon);
  const standard = pricedSession(parsed, rates, { pricingMode: 'standard' });
  const cp = (200 * 2 + 800 * 0.2 + 20 * 4) / 1e6;
  const fallbackCp = (100 * 3 + 400 * 0.3 + 40 * 6) / 1e6;
  const chat = (100 * 3 + 900 * 0.3 + 300 * 6) / 1e6;
  for (const ordinary of [standard.turns[0], standard.turns[2]]) {
    assert.equal(ordinary.isCompactionTurn, undefined);
    assert.deepEqual([ordinary.newInputTokens, ordinary.cacheReadTokens, ordinary.outputTokens, ordinary.tps], [100, 900, 300, 100]);
    closeTo(ordinary.costUsd, chat);
  }
  closeTo(standard.turns[1].costUsd, 2 * cp + fallbackCp);
  closeTo(standard.costUsd, 2 * chat + 6 * cp + fallbackCp);
  const promo = pricedSession(parsed, rates, { pricingMode: 'promo' });
  closeTo(promo.turns[1].costUsd, cp + fallbackCp);
  closeTo(promo.costUsd, 2 * chat + 3 * cp + fallbackCp);
  const beforeNext = parse(4);
  closeTo(pricedSession(beforeNext, rates, {}).turns[1].costUsd, standard.turns[1].costUsd);
  assert.equal(beforeNext.turns[1].status, 'complete');
});

test('checkpoint-only turns can be detected without a slash title, but empty /compact and transcript responses stay ordinary', t => {
  const parsed = fixture(t, [
    [0, 'USER_INPUT', '/compact'],
    [2, 'USER_INPUT', 'localized command'], [3, 'CHECKPOINT', ''],
    [4, 'USER_INPUT', 'User changed setting `Model Selection` from Automatic to Gemini 4 Neon (High).'],
    [5, 'PLANNER_RESPONSE', 'transcript fallback'], [6, 'CHECKPOINT', '']
  ], ({ checkpoint }) => {
    checkpoint(1); // No transcript step: outside the first turn's range.
    checkpoint(3, { model: 0 });
    checkpoint(6);
  })();
  assert.deepEqual(parsed.turns.map(turn => turn.isCompactionTurn), [undefined, true, undefined]);
  assert.equal(parsed.turns[1].shortModel, '');
  assert.deepEqual(pricedSession(parsed, rates, {}).turns.map(turn => turn.costUsd), [null, null, null]);
});

for (const model of [0, 9999]) {
  test(`first /compact with model enum ${model} stays unknown after a later generation`, t => {
    const parse = fixture(t, [
      [0, 'USER_INPUT', '/compact'], [1, 'CHECKPOINT', ''],
      [2, 'PLANNER_RESPONSE', '', neon], [4, 'USER_INPUT', 'next'], [5, 'PLANNER_RESPONSE', 'reply']
    ], ({ checkpoint }) => checkpoint(1, { model }));
    const before = pricedSession(parse(3), rates, {});
    // A generation after the checkpoint must not supply either a generic fallback or an enum mapping.
    parse.write(({ chat }) => chat(5, neon, [5], model || 1532));
    const after = pricedSession(parse(), rates, {});
    assert.equal(before.turns[0].isCompactionTurn, true);
    assert.deepEqual(after.turns[0], before.turns[0]);
    assert.equal(after.turns[0].modelName, '');
    assert.equal(after.turns[0].costUsd, null);
    assert.equal(after.requests.find(r => r.stepIndex === 1).model, '');
    closeTo(after.costUsd, after.turns[1].costUsd);
  });
}

test('checkpoint mirrors with the same request ID are billed once; checkpoints without IDs stay independent', t => {
  const parsed = fixture(t, [[0, 'USER_INPUT', '/compact'], [4, 'CHECKPOINT', '']], ({ checkpoint }) => {
    checkpoint(1, { id: 'mirrored' });
    checkpoint(2, { id: 'mirrored' });
    checkpoint(3);
    checkpoint(4);
  })();
  assert.deepEqual(parsed.requests.map(r => r.stepIndex), [1, 3, 4]);
  const priced = pricedSession(parsed, rates, {});
  assert.equal(priced.turns[0].compactionCount, 3);
  assert.equal(priced.turns[0].inputTokens, 600);
  assert.equal(priced.telemetry.inputTokens, 600);
  closeTo(priced.turns[0].costUsd, 3 * (200 * 2 + 800 * 0.2 + 20 * 4) / 1e6);
  closeTo(priced.costUsd, priced.turns[0].costUsd);
});

const neonRequestCost = (100 * 3 + 900 * 0.3 + 300 * 6) / 1e6;
function assertGenerationTurn(turn) {
  assert.deepEqual([turn.requestCount, turn.inputTokens, turn.newInputTokens, turn.cacheReadTokens, turn.outputTokens, turn.tps], [1, 100, 100, 900, 300, 100]);
  closeTo(turn.costUsd, neonRequestCost);
}

test('generation with references [3, 5] contributes usage, speed and fee to the first turn starting at step 4', t => {
  const parsed = fixture(t, [[4, 'USER_INPUT', 'first'], [5, 'PLANNER_RESPONSE', 'reply']],
    ({ chat }) => chat(5, neon, [3, 5]))();
  const priced = pricedSession(parsed, rates, {});
  assert.equal(parsed.requests[0].stepIndex, 3);
  assert.equal(parsed.requests[0].turnStepIndexStart, 4);
  assertGenerationTurn(priced.turns[0]);
  closeTo(priced.costUsd, neonRequestCost);
});

test('a generation reference in a transcript gap does not hide a later in-range reference or claim an owner by itself', t => {
  const parsed = fixture(t, [
    [4, 'USER_INPUT', 'first'], [5, 'PLANNER_RESPONSE', 'reply'],
    [9, 'USER_INPUT', 'next'], [10, 'PLANNER_RESPONSE', 'reply']
  ], ({ chat }) => {
    chat(5);
    chat(10, neon, [7, 10]);
    chat(8);
  })();
  const priced = pricedSession(parsed, rates, {});
  assert.deepEqual(parsed.requests.map(r => [r.stepIndex, r.turnStepIndexStart]), [[5, 4], [8, null], [7, 9]]);
  priced.turns.forEach(assertGenerationTurn);
  closeTo(priced.costUsd, 3 * neonRequestCost);
});

for (const [kind, used, error] of [
  ['cancellation', 441594, 'request failed: context canceled by user'],
  ['429', 183953, 'transport error (ResourceExhausted: HTTP 429)']
]) {
  test(`manual /compact preserves context after a step-less ${kind}`, t => {
    const usage = [uint(2, 73560), uint(5, 400000), uint(3, 500)];
    const parse = fixture(t, [
      [547, 'USER_INPUT', 'long task'], [548, 'PLANNER_RESPONSE', 'working'],
      [549, 'GENERIC', 'tool result'], [550, 'ERROR_MESSAGE', error],
      [551, 'USER_INPUT', '/compact'], [552, 'CHECKPOINT', ''],
      [553, 'USER_INPUT', 'continue'], [554, 'ERROR_MESSAGE', error],
      [555, 'USER_INPUT', 'retry'], [556, 'PLANNER_RESPONSE', 'done']
    ], ({ contextGen }) => {
      contextGen(194, { used: 440674, refs: [548, 549], usage });
      contextGen(195, { used, error });
    }, { withPayload: true });

    const before = parse(4);
    assert.ok(before.requests.some(r => r.error === error));
    const tokens = ({ inputTokens, cacheReadTokens, outputTokens }) => [inputTokens, cacheReadTokens, outputTokens];
    assert.equal(before.contextWindow.source, 'provider-usage');
    assert.equal(before.contextWindow.usedTokens, 473560);
    assert.equal(before.contextWindow.compactions, 0);
    assert.deepEqual(tokens(before.contextWindow), [73560, 400000, 500]);

    // 21,777 ASCII characters decode to an estimated 5,731 summary tokens.
    parse.write(({ checkpointSummary }) => checkpointSummary(552, 's'.repeat(21777)));
    const pending = parse(6).contextWindow;
    assert.equal(pending.compactedPending, true);
    assert.equal(pending.source, 'post-compact-estimate');
    assert.equal(pending.preCompactUsedTokens, 473560);
    assert.equal(pending.usedTokens, 23731);
    assert.equal(pending.compactions, 1);
    assert.deepEqual(tokens(pending), [73560, 400000, 500]);
    assert.deepEqual(pending.models.map(m => [m.fullName, m.isCurrent, m.usedTokens, m.usedPercent]),
      [[neon, true, pending.usedTokens, pending.usedPercent]]);

    parse.write(({ contextGen }) => contextGen(196, { used, error }));
    const afterFailure = parse(8).contextWindow;
    assert.equal(afterFailure.compactedPending, true);
    assert.deepEqual(afterFailure, pending);

    parse.write(({ contextGen }) => contextGen(197, {
      used: 30000, refs: [556], usage: [uint(2, 8000), uint(5, 20000), uint(3, 250)]
    }));
    const after = parse().contextWindow;
    assert.equal(after.compactedPending, false);
    assert.equal(after.source, 'provider-usage');
    assert.equal(after.usedTokens, 28000);
    assert.equal(after.compactions, 1);
    assert.equal(after.models.find(m => m.isCurrent)?.usedTokens, 28000);
    assert.deepEqual(tokens(after), [8000, 20000, 250]);
  });
}

test('the first canceled request still supplies a client context estimate', t => {
  const parse = fixture(t, [[0, 'USER_INPUT', 'first request']], ({ contextGen }) => {
    contextGen(0, { used: 12000, error: 'request failed: context canceled by user' });
  });
  const { contextWindow: context } = parse();
  assert.equal(context.compactedPending, false);
  assert.equal(context.source, 'client-estimate');
  assert.equal(context.usedTokens, 12000);
  assert.equal(context.maxTokens, 512000);
  assert.deepEqual(context.models.map(m => [m.fullName, m.isCurrent, m.usedTokens]), [[neon, true, 12000]]);
});

test('parseSessionData exposes database workspace metadata when trajectory_metadata_blob is present', t => {
  const root = mkdtempSync(join(process.cwd(), '.agy-test-workspace-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'ws-conv', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(root, 'conversations'));
  writeFileSync(join(logs, 'transcript.jsonl'), JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'hi' }) + '\n');
  const db = new DatabaseSync(join(root, 'conversations', 'ws-conv.db'));
  try {
    db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE trajectory_metadata_blob(id TEXT PRIMARY KEY, data BLOB);');
    const wsUri = 'file:///D:/projects/demo-repo';
    const wsBlob = field(1, field(1, wsUri));
    db.prepare("INSERT INTO trajectory_metadata_blob(id, data) VALUES ('main', ?)").run(wsBlob);
  } finally {
    db.close();
  }
  const parsed = parseSessionData('ws-conv', { appDataDir: root, includeSessions: false });
  assert.deepEqual(parsed.workspace, { name: 'demo-repo', path: 'D:/projects/demo-repo' });
});

test('parseSessionData latestTps ignores trailing zero-output aborted requests', t => {
  const root = mkdtempSync(join(process.cwd(), '.agy-test-zero-tps-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'zero-tps-conv', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(root, 'conversations'));
  writeFileSync(
    join(logs, 'transcript.jsonl'),
    [
      JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'hi' }),
      JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', content: 'ok', input_tokens: 100, output_tokens: 200 })
    ].join('\n') + '\n'
  );
  const db = new DatabaseSync(join(root, 'conversations', 'zero-tps-conv.db'));
  try {
    db.exec('CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps(idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
    const insertGen = db.prepare('INSERT INTO gen_metadata(idx, data) VALUES (?, ?)');
    const insertStep = db.prepare('INSERT INTO steps(idx, step_type, status, metadata) VALUES (?, ?, ?, ?)');
    insertStep.run(0, 1, 3, pack(time(0), end(1)));
    insertStep.run(1, 2, 3, pack(time(1), end(5)));
    // First generation: 200 output tokens in 2s streaming -> 100 tok/s
    const g1 = pack(
      field(1, pack(
        field(4, pack(uint(2, 100), uint(3, 200))),
        field(11, uint(1, 1)),
        field(12, uint(1, 2)),
        field(21, neon)
      )),
      uint(2, 1)
    );
    // Trailing failed/zero-output generation: 0 output tokens in 3s -> must not overwrite latestTps with 0
    const g2 = pack(
      field(1, pack(
        field(4, pack(uint(2, 100), uint(3, 0))),
        field(11, uint(1, 2)),
        field(12, uint(1, 1)),
        field(21, neon)
      )),
      field(5, 'stream canceled'),
      uint(2, 1)
    );
    insertGen.run(0, g1);
    insertGen.run(1, g2);
  } finally {
    db.close();
  }
  const parsed = parseSessionData('zero-tps-conv', { appDataDir: root, includeSessions: false });
  assert.equal(parsed.telemetry.latestTps, 100);
  assert.equal(parsed.telemetry.tps, 100);
});

test('Issue #282: buildExportFilename sanitizes illegal characters, reserved names, and length cleanly', () => {
  const fixedNow = new Date(2026, 4, 3, 9, 7);
  assert.equal(
    buildExportFilename('Fix: Bug <1> / "OAuth"?*\\|', 'conv-1', fixedNow),
    'Fix-Bug-1-OAuth-20260503-0907.md'
  );
  assert.equal(
    buildExportFilename('  \x00\x07<>:"/\\|?*..\nsecond line  ', 'conv_42', fixedNow),
    'conv_42-20260503-0907.md'
  );
  assert.equal(
    buildExportFilename('', '', fixedNow),
    'conversation-20260503-0907.md'
  );
  assert.equal(
    buildExportFilename('CON', 'conv-con', fixedNow),
    'chat-CON-20260503-0907.md'
  );
  const longName = buildExportFilename('🚀'.repeat(80), 'conv-emoji', fixedNow);
  assert.ok(longName.endsWith('-20260503-0907.md'));
  assert.equal(Array.from(longName.slice(0, -'-20260503-0907.md'.length)).length, 64);
  assert.equal(/[\uD800-\uDFFF]/.test(longName.replace(/\p{Emoji}/gu, '')), false);
  const traversal = buildExportFilename('foo/../../etc/passwd', 'conv-tr', fixedNow);
  assert.equal(traversal.includes('..'), false);
  assert.equal(/[<>:"/\\|?*\x00-\x1f\x7f]/.test(traversal), false);
});

test('Issue #282: formatConversationMarkdown and exportConversationMarkdown handle default, tools, thinking, nested fences, and full transcript hydration', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-export-md-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'conv-282', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(root, 'conversations'), { recursive: true });

  const compactSteps = [
    {
      step_index: 0,
      type: 'USER_INPUT',
      created_at: '2026-05-03T01:00:00Z',
      content: '<USER_REQUEST>Explain fences\n```js\nconst broken = true;</USER_REQUEST>',
      truncated_fields: ['content']
    },
    {
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-05-03T01:00:01Z',
      model: neon,
      input_tokens: 400,
      cache_read_tokens: 1200,
      output_tokens: 250,
      thinking: 'truncated thought...',
      content: 'Let me inspect the script.',
      truncated_fields: ['thinking'],
      tool_calls: [
        { name: 'read_file', args: { Path: 'lib/session-parser.mjs' } },
        { name: 'run_command', args: { CommandLine: 'printf "```md\\nhi\\n```"\necho done' } }
      ]
    },
    {
      step_index: 2,
      type: 'GENERIC',
      created_at: '2026-05-03T01:00:02Z',
      status: 'DONE',
      content: 'Created At: 2026-05-03T01:00:01.000Z\nCompleted At: 2026-05-03T01:00:01.500Z\nfile contents'
    },
    {
      step_index: 3,
      type: 'GENERIC',
      created_at: '2026-05-03T01:00:04Z',
      status: 'DONE',
      content: 'Created At: 2026-05-03T01:00:02.000Z\nCompleted At: 2026-05-03T01:00:04.000Z\nCommand exited with code 0'
    },
    {
      step_index: 4,
      type: 'PLANNER_RESPONSE',
      created_at: '2026-05-03T01:00:05Z',
      model: neon,
      input_tokens: 100,
      cache_read_tokens: 1500,
      output_tokens: 300,
      thinking: 'Verify closing </details> safety and unclosed fence:\n```ts\nconst x = 1;',
      content: 'Here is the clean answer:\n\n- Step one\n- Step two\n\n```js\nconsole.log("ok");\n```'
    }
  ];
  const fullSteps = compactSteps.map(s => {
    if (s.step_index === 0) {
      return { ...s, content: '<USER_REQUEST>Explain fences\n\n```js\nconst unclosed = true;</USER_REQUEST>' };
    }
    if (s.step_index === 1) {
      return { ...s, thinking: 'Full untruncated reasoning from transcript_full.jsonl.' };
    }
    return s;
  });
  writeFileSync(join(logs, 'transcript.jsonl'), compactSteps.map(s => JSON.stringify(s)).join('\n') + '\n');
  writeFileSync(join(logs, 'transcript_full.jsonl'), fullSteps.map(s => JSON.stringify(s)).join('\n') + '\n');

  const fixedNow = new Date(2026, 4, 3, 9, 7);
  const forbiddenDot = /[\u00b7\u2022\u2027\u30fb]/u;

  // 1. Default export: clean body, no tools, no thinking, zero forbidden middle dots, unclosed fence closed safely
  const baseRes = exportConversationMarkdown('conv-282', { appDataDir: root, now: fixedNow, title: 'Fence & Export Test' });
  assert.equal(baseRes.ok, true);
  assert.equal(baseRes.turnCount, 1);
  assert.equal(baseRes.filename, 'Fence-&-Export-Test-20260503-0907.md');
  assert.equal(forbiddenDot.test(baseRes.markdown), false);
  assert.ok(baseRes.markdown.startsWith('# Fence & Export Test\n\nExported: 2026-05-03 09:07 | '));
  assert.ok(baseRes.markdown.includes('Turns: 1'));
  assert.ok(baseRes.markdown.includes('Tokens: 3,750'));
  assert.ok(baseRes.markdown.includes('## User\n\nExplain fences\n\n```js\nconst unclosed = true;\n```'));
  assert.ok(baseRes.markdown.includes('## Assistant'));
  assert.ok(baseRes.markdown.includes('- Step one\n- Step two'));
  assert.ok(baseRes.markdown.includes('```js\nconsole.log("ok");\n```'));
  assert.equal(baseRes.markdown.includes('### Tools'), false);
  assert.equal(baseRes.markdown.includes('<details><summary>Thinking</summary>'), false);
  assert.equal(baseRes.markdown.includes('Turn 1 | Duration:'), false);

  // 2. includeTools: true adds tool summaries (with 4-backtick outer fence for multiline command containing ```) and per-turn stats
  const toolsRes = exportConversationMarkdown('conv-282', { appDataDir: root, now: fixedNow, includeTools: true });
  assert.equal(forbiddenDot.test(toolsRes.markdown), false);
  assert.ok(toolsRes.markdown.includes('### Tools'));
  assert.ok(toolsRes.markdown.includes('`read_file` (ok, 500ms): `lib/session-parser.mjs`'));
  assert.ok(toolsRes.markdown.includes('`run_command` (ok, 2.0s):\n\n````\nprintf "```md\\nhi\\n```"\necho done\n````'));
  assert.ok(toolsRes.markdown.includes('> Turn 1 | Duration: 4.0s | Tokens: 3,750 (in: 500, cache: 2,700, out: 550)'));
  assert.equal(toolsRes.markdown.includes('<details><summary>Thinking</summary>'), false);

  // 3. includeThinking: true hydrates full thinking, escapes </details>, and closes unbalanced fences inside <details>
  const thinkRes = exportConversationMarkdown('conv-282', { appDataDir: root, now: fixedNow, includeThinking: true });
  assert.equal(forbiddenDot.test(thinkRes.markdown), false);
  assert.ok(thinkRes.markdown.includes('<details><summary>Thinking</summary>\n\nFull untruncated reasoning from transcript_full.jsonl.'));
  assert.ok(thinkRes.markdown.includes('Verify closing &lt;/details&gt; safety and unclosed fence:\n```ts\nconst x = 1;\n```\n\n</details>'));
  assert.equal(thinkRes.markdown.includes('### Tools'), false);

  // 4. wrapCodeFence chooses longer outer fence dynamically
  assert.equal(wrapCodeFence('plain', 'txt'), '```txt\nplain\n```');
  assert.equal(wrapCodeFence('inner ```js\nx\n```', 'md'), '````md\ninner ```js\nx\n```\n````');
  assert.equal(wrapCodeFence('````deep````'), '`````\n````deep````\n`````');

  // 5. Direct formatConversationMarkdown works with lightweight parseSessionData fallback too
  const lightParsed = parseSessionData('conv-282', { appDataDir: root, includeSessions: false });
  const lightMd = formatConversationMarkdown(lightParsed, { now: fixedNow });
  assert.ok(lightMd.includes('## User') && lightMd.includes('## Assistant'));
  assert.equal(forbiddenDot.test(lightMd), false);

  // 6. Invalid IDs & missing conversations reject cleanly; legacy exportTranscript stays intact
  assert.throws(() => exportConversationMarkdown('../escape', { appDataDir: root }), err => err.code === 'INVALID_CONVERSATION_ID');
  assert.throws(() => exportConversationMarkdown('missing-conv', { appDataDir: root }), err => err.code === 'EMPTY_CONVERSATION');
  const legacy = exportTranscript('conv-282', 1, { appDataDir: root });
  assert.equal(legacy.turnNumber, 1);
  assert.ok(legacy.markdownTranscript.includes('# 会话上下文'));
});


test('Markdown export falls back to a full transcript when the compact file is missing or corrupt', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-export-full-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'export-fixture', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const full = join(logs, 'transcript_full.jsonl');
  const compact = join(logs, 'transcript.jsonl');
  const lines = [
    { step_index: 0, type: 'USER_INPUT', content: 'A full transcript' },
    { step_index: 1, type: 'PLANNER_RESPONSE', content: 'Recovered Markdown' }
  ].map(step => JSON.stringify(step)).join('\n');
  writeFileSync(full, lines);
  const exportMd = () => exportConversationMarkdown('export-fixture', { appDataDir: root });
  assert.match(exportMd().markdown, /Recovered Markdown/);
  writeFileSync(compact, 'invalid json\n{"type":"USER_INPUT","content":{}}');
  assert.match(exportMd().markdown, /Recovered Markdown/);
  fs.unlinkSync(full);
  fs.truncateSync(compact, 32 * 1024 * 1024 + 1);
  assert.throws(exportMd, { code: 'TRANSCRIPT_TOO_LARGE' });
});

test('Markdown export refuses transcript symlinks and rejects growth past the read cap', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-export-cap-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'export-cap', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const compact = join(logs, 'transcript.jsonl');
  const outside = join(root, 'outside.jsonl');
  const input = '{"step_index":0,"type":"USER_INPUT","content":"Hello"}\n';
  const exportMd = () => exportConversationMarkdown('export-cap', { appDataDir: root });
  writeFileSync(outside, input);
  try {
    fs.symlinkSync(outside, compact, 'file');
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.diagnostic('File symlinks unavailable on this host');
  }
  if (fs.existsSync(compact)) {
    assert.throws(exportMd, { code: 'EMPTY_CONVERSATION' });
    fs.unlinkSync(compact);
  }
  writeFileSync(compact, input);
  const read = fs.readSync;
  let requested = 0;
  const spy = t.mock.method(fs, 'readSync', (...args) => {
    requested += args[3];
    fs.truncateSync(compact, 32 * 1024 * 1024 + 1);
    return Reflect.apply(read, fs, args);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(exportMd, { code: 'TRANSCRIPT_TOO_LARGE' });
    assert.equal(requested, Buffer.byteLength(input));
  } finally {
    spy.mock.restore();
    syncBuiltinESMExports();
  }
});


test('SQLite step timings and established capacity fill missing remote generation metadata', t => {
  const parsed = fixture(t, [[0, 'USER_INPUT', 'prompt'], [1, 'PLANNER_RESPONSE', 'first'], [2, 'PLANNER_RESPONSE', 'second']],
    ({ contextGen, stepTiming }) => {
      contextGen(1, { refs: [1], used: 50_000, usage: [uint(2, 50_000), uint(3, 240)] });
      contextGen(2, { refs: [2], used: 72_700, max: 0, usage: [uint(2, 72_700), uint(3, 360)] });
      stepTiming(1, { firstVisible: 3, finished: 7 });
      stepTiming(2, { firstVisible: 8, finished: 8 });
    })();
  assert.deepEqual(parsed.requests.map(({ tps, tpsMode, durationMs, ttftMs }) => ({ tps, tpsMode, durationMs, ttftMs })), [
    { tps: 60, tpsMode: 'stream', durationMs: 6000, ttftMs: 2000 },
    { tps: 60, tpsMode: 'whole', durationMs: 6000, ttftMs: 6000 }
  ]);
  assert.equal(parsed.turns[0].tps, 60);
  assert.equal(parsed.telemetry.latestTps, 60);
  assert.equal(parsed.contextWindow.maxTokens, 512_000);
  assert.equal(parsed.contextWindow.usedPercent, 14.2);
});

test('intent transcript tail supersedes stale virtualized turns and falls back safely', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-intent-tail-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'intent', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const main = join(logs, 'transcript.jsonl');
  const full = join(logs, 'transcript_full.jsonl');
  const line = (step_index, type, content) => JSON.stringify({ step_index, type, content }) + '\n';
  const earlier = line(1, 'USER_INPUT', 'Earlier prompt') + line(2, 'PLANNER_RESPONSE', 'Earlier reply');
  const latest = line(3, 'USER_INPUT', '') + line(4, 'PLANNER_RESPONSE', 'Reply describing the image');
  const dom = [{ user: 'Earlier prompt', assistant: 'Earlier reply', stepIndex: 1 }];
  assert.strictEqual(await resolveIntentTurns('intent', dom, root), dom);
  writeFileSync(main, earlier);
  writeFileSync(full, 'x'.repeat(260 * 1024) + '\n' + earlier + latest);
  assert.deepEqual((await resolveIntentTurns('intent', dom, root)).at(-1),
    { user: '', assistant: 'Reply describing the image', stepIndex: 3 });
  const freshDom = [{ user: 'Unsaved prompt', assistant: 'Unsaved reply', stepIndex: 5 }];
  assert.strictEqual(await resolveIntentTurns('intent', freshDom, root), freshDom);
  appendFileSync(full, line(5, 'USER_INPUT', 'Newest prompt'));
  assert.deepEqual((await resolveIntentTurns('intent', dom, root)).at(-1), { user: 'Newest prompt', assistant: '', stepIndex: 5 });
  assert.strictEqual(await resolveIntentTurns('../intent', dom, root), dom);
  rmSync(main);
  symlinkSync(full, main, 'file');
  const tailOnly = join(root, 'tail-only');
  mkdirSync(join(tailOnly, 'brain'), { recursive: true });
  symlinkSync(join(root, 'brain', 'intent'), join(tailOnly, 'brain', 'intent'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.strictEqual(await resolveIntentTurns('intent', dom, tailOnly), dom);
  // Ancestor symlinks above appDataDir (e.g. macOS /var -> /private/var) remain valid while inner symlinks stay blocked.
  const linkedRoot = join(root, 'linked-root');
  symlinkSync(root, linkedRoot, process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual((await resolveIntentTurns('intent', dom, linkedRoot)).at(-1), { user: 'Newest prompt', assistant: '', stepIndex: 5 });
});

test('intent context prefers matching transcript reply after tool transitions or truncation', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-intent-tool-response-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'intent', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const user = 'Check the build';
  const assistant = 'The build passed. The complete output is in the logs. All checks are green.';
  const created_at = '2026-06-01T20:47:34Z';
  const transcript = [{ user, assistant, stepIndex: 7, latestTurnAt: Date.parse(created_at) }];
  const steps = [
    { step_index: 7, type: 'USER_INPUT', content: user },
    { step_index: 8, type: 'TOOL_CALL', content: 'Read build logs' },
    { step_index: 9, type: 'PLANNER_RESPONSE', content: assistant, created_at }
  ];
  const path = join(logs, 'transcript.jsonl');
  writeFileSync(path, steps.map(step => JSON.stringify(step)).join('\n'));

  for (const dom of [
    { user, assistant: 'I will read the build logs first.\n\n' + assistant },
    { user, assistant: 'The build passed.\n...\nAll checks are green.' },
    { user, assistant: 'I will read the build logs first.\n\n' + assistant, stepIndex: 7 },
    { user, assistant: 'The build passed.\n...\nAll checks are green.', stepIndex: 7 }
  ]) {
    assert.deepEqual(await resolveIntentTurns('intent', [dom], root), transcript, dom.assistant);
  }
  for (const dom of [
    { user, assistant: 'A different state.\n...\nAll checks are green.' },
    { user, assistant: 'A different state.\n...\nAll checks are green.', stepIndex: 7 },
    { user: 'A different question', assistant },
    { user, assistant, stepIndex: 10 }
  ]) {
    const turns = [dom];
    assert.equal(await resolveIntentTurns('intent', turns, root), turns);
  }
});

test('intent context keeps newer DOM reply when same indexed log turn is incomplete and prefers full log when further ahead', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-intent-half-turn-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'intent', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const steps = [
    { step_index: 7, type: 'USER_INPUT', content: 'Check the tests' },
    { step_index: 8, type: 'PLANNER_RESPONSE', content: 'Checking the tests.' }
  ];
  writeFileSync(join(logs, 'transcript.jsonl'), steps.map(step => JSON.stringify(step)).join('\n'));
  for (const assistant of ['The tests passed.', 'Checking the tests.\nThe tests passed.']) {
    const dom = [{ user: 'Check the tests', assistant, stepIndex: 7 }];
    assert.strictEqual(await resolveIntentTurns('intent', dom, root), dom);
  }

  writeFileSync(join(logs, 'transcript_full.jsonl'), [...steps,
    { step_index: 10, type: 'PLANNER_RESPONSE', content: 'Passed.' }
  ].map(step => JSON.stringify(step)).join('\n'));
  const expected = [{ user: 'Check the tests', assistant: 'Checking the tests.\nPassed.', stepIndex: 7 }];
  assert.deepEqual(await resolveIntentTurns('intent', [{ user: 'Check the tests', assistant: 'Checking the tests.', stepIndex: 7 }], root), expected);
});

test('intent context checks adjacent history for repeated short unindexed replies', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-intent-branch-history-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'intent', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const path = join(logs, 'transcript.jsonl');
  const earlier = { user: 'Run on the staging branch', assistant: 'Selected staging. password=fixture-value', stepIndex: 7 };
  const latest = { user: 'Again?', assistant: 'Done.', stepIndex: 9 };
  const writeTurns = turns => writeFileSync(path, turns.flatMap(({ user, assistant, stepIndex }) => [
    { step_index: stepIndex, type: 'USER_INPUT', content: user },
    { step_index: stepIndex + 1, type: 'PLANNER_RESPONSE', content: assistant }
  ]).map(step => JSON.stringify(step)).join('\n'));
  const domLatest = { user: latest.user, assistant: latest.assistant };
  const matchingHistory = [{ user: earlier.user, assistant: 'Selected staging. password=[REDACTED]' }, domLatest];
  const newBranch = [{ user: 'Run on the feature branch', assistant: 'Selected feature.' }, domLatest];

  writeTurns([earlier, latest]);
  assert.strictEqual(await resolveIntentTurns('intent', newBranch, root), newBranch);
  assert.deepEqual(await resolveIntentTurns('intent', matchingHistory, root), [earlier, latest]);
});

test('Issue #389: completed blocking notify_user turns resolve to complete on disk while non-blocking notify_user stays running', t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-notify-complete-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (id, steps) => {
    const logs = join(root, 'brain', id, '.system_generated', 'logs');
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, 'transcript.jsonl'), steps.map(s => JSON.stringify(s)).join('\n'));
    return parseSessionData(id, { appDataDir: root, includeSessions: false });
  };

  const blocked = write('notify-done', [
    { step_index: 0, type: 'USER_INPUT', content: 'Review my plan' },
    { step_index: 1, type: 'PLANNER_RESPONSE', content: '', tool_calls: [{ name: 'notify_user', args: { BlockedOnUser: true, Message: 'Please review.' } }] },
    { step_index: 2, type: 'GENERIC', content: 'Created At: 2026-06-01T10:00:00Z\nCompleted At: 2026-06-01T10:00:01Z\nDelivered' }
  ]);
  assert.equal(blocked.turns.at(-1).status, 'complete');

  const prefixed = write('notify-prefixed', [
    { step_index: 0, type: 'USER_INPUT', content: 'Status?' },
    { step_index: 1, type: 'PLANNER_RESPONSE', content: '', tool_calls: [{ name: 'default_api:notify_user', args: { Message: 'All done.' } }] },
    { step_index: 2, type: 'GENERIC', content: 'Delivered' }
  ]);
  assert.equal(prefixed.turns.at(-1).status, 'complete');

  const nonBlocking = write('notify-nonblocking', [
    { step_index: 0, type: 'USER_INPUT', content: 'Keep working' },
    { step_index: 1, type: 'PLANNER_RESPONSE', content: '', tool_calls: [{ name: 'notify_user', args: { BlockedOnUser: false, Message: 'Checkpoint reached.' } }] },
    { step_index: 2, type: 'GENERIC', content: 'Delivered' }
  ]);
  assert.equal(nonBlocking.turns.at(-1).status, 'running');
});

test('parseSessionData and reusable sessionFileSnapshot with includeToolDetails:false omit bulky tool payloads while preserving counts/progress, and parseTurnToolDetails loads single-turn toolGroups on demand', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-slim-tools-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cid = 'conv-slim-tools';
  const logs = join(dir, 'brain', cid, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const bigOutput = 'Created At: 2026-12-06T10:00:00Z\nCompleted At: 2026-12-06T10:00:02Z\n' + 'X'.repeat(4000);
  const steps = [
    { step_index: 0, type: 'USER_INPUT', created_at: '2026-12-06T10:00:00Z', content: 'Turn 1 prompt' },
    {
      step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:00Z',
      content: 'Running command',
      tool_calls: [
        { name: 'run_command', args: { CommandLine: 'echo hi', toolSummary: 'Echo hi' } },
        { name: 'write_file', args: { Path: '/repo/a.js', Content: 'Y'.repeat(5000) } }
      ]
    },
    { step_index: 2, type: 'GENERIC', content: bigOutput },
    { step_index: 3, type: 'GENERIC', content: 'Created At: 2026-12-06T10:00:03Z\nCompleted At: 2026-12-06T10:00:04Z\nWrote file' },
    { step_index: 4, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:00:05Z', content: 'Turn 1 done' },
    { step_index: 5, type: 'USER_INPUT', created_at: '2026-12-06T10:01:00Z', content: 'Turn 2 prompt' },
    {
      step_index: 6, type: 'PLANNER_RESPONSE', created_at: '2026-12-06T10:01:01Z',
      content: '',
      tool_calls: [
        { name: 'read_file', args: { Path: '/repo/b1.js' } },
        { name: 'read_file', args: { Path: '/repo/b2.js' } },
        { name: 'read_file', args: { Path: '/repo/b3.js' } },
        { name: 'read_file', args: { Path: '/repo/b4.js' } },
        { name: 'read_file', args: { Path: '/repo/b5.js' } }
      ]
    },
    { step_index: 7, type: 'GENERIC', content: 'Created At: 2026-12-06T10:01:01Z\nCompleted At: 2026-12-06T10:01:02Z\nbody1' },
    { step_index: 8, type: 'GENERIC', content: 'Created At: 2026-12-06T10:01:02Z\nCompleted At: 2026-12-06T10:01:03Z\nbody2' },
    { step_index: 9, type: 'GENERIC', content: 'Created At: 2026-12-06T10:01:03Z\nCompleted At: 2026-12-06T10:01:04Z\nbody3' },
    { step_index: 10, type: 'GENERIC', content: 'Created At: 2026-12-06T10:01:04Z\nCompleted At: 2026-12-06T10:01:05Z\nbody4' },
    { step_index: 11, type: 'GENERIC', content: 'Created At: 2026-12-06T10:01:05Z\nCompleted At: 2026-12-06T10:01:06Z\nbody5' }
  ];
  writeFileSync(join(logs, 'transcript.jsonl'), steps.map(s => JSON.stringify(s)).join('\n') + '\n');

  const full = parseSessionData(cid, { includeSessions: false, strict: true, includeToolDetails: true, appDataDir: dir });
  const slimSnap = sessionFileSnapshot(cid, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir: dir });
  const slim1 = slimSnap(null);
  const slim2 = slimSnap({ conversationId: cid, status: 2, turnStartStepIndex: 5 });

  for (const slim of [slim1, slim2]) {
    assert.deepEqual(slim.telemetry, full.telemetry);
    assert.equal(slim.turns.length, 2);
    assert.equal(slim.turns[0].toolCallCount, 2);
    assert.equal(slim.turns[1].toolCallCount, 5);
    assert.deepEqual(slim.turns[0].toolCalls, []);
    assert.deepEqual(slim.turns[0].toolGroups, []);
    assert.deepEqual(slim.turns[1].toolCalls, []);
    assert.deepEqual(slim.turns[1].toolGroups, []);
    assert.equal(slim.progress.toolCount, 5);
    assert.deepEqual(slim.progress.recentActivity, full.progress.recentActivity);
  }
  assert.equal(slim1.progress.status, full.progress.status);
  assert.equal(slim1.progress.phase, full.progress.phase);

  const details0 = parseTurnToolDetails(cid, 0, { appDataDir: dir });
  assert.equal(details0.ok, true);
  assert.equal(details0.toolCount, 2);
  assert.deepEqual(details0.toolGroups, full.turns[0].toolGroups);

  const details1 = parseTurnToolDetails(cid, 5, { appDataDir: dir });
  assert.equal(details1.ok, true);
  assert.equal(details1.toolCount, 5);
  assert.deepEqual(details1.toolGroups, full.turns[1].toolGroups);

  const missing = parseTurnToolDetails(cid, 999, { appDataDir: dir });
  assert.equal(missing.toolCount, 0);
  assert.deepEqual(missing.toolGroups, []);

  assert.throws(() => parseTurnToolDetails('../bad', 0, { appDataDir: dir }), /无效的会话 ID/);
  assert.throws(() => parseTurnToolDetails(cid, -1, { appDataDir: dir }), /无效的轮次起始索引/);

  // Verify parseTurnToolDetails refuses a symlinked transcript file
  const linkCid = 'conv-symlink-guard';
  const linkLogs = join(dir, 'brain', linkCid, '.system_generated', 'logs');
  mkdirSync(linkLogs, { recursive: true });
  const outside = join(dir, 'outside.jsonl');
  writeFileSync(outside, [
    JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'secret' }),
    JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', content: '', tool_calls: [{ name: 'read_file', args: { Path: '/etc/secret' } }] }),
    JSON.stringify({ step_index: 2, type: 'GENERIC', content: 'sensitive output' })
  ].join('\n') + '\n');
  const linkedTranscript = join(linkLogs, 'transcript.jsonl');
  try {
    fs.symlinkSync(outside, linkedTranscript, 'file');
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.diagnostic('File symlinks unavailable on this host');
  }
  if (fs.existsSync(linkedTranscript)) {
    const res = parseTurnToolDetails(linkCid, 0, { appDataDir: dir });
    assert.equal(res.toolCount, 0);
    assert.deepEqual(res.toolGroups, []);
    fs.unlinkSync(linkedTranscript);
  }
});

test('Issue #458: resolveIntentTurns matches Markdown-formatted transcript replies against rendered DOM text without weakening mismatch guards', async t => {
  const root = mkdtempSync(join(tmpdir(), 'agy-intent-458-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const logs = join(root, 'brain', 'intent-md', '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const user = '帮我修复配置并总结改动';
  const markdownReply = [
    '### 总结',
    '',
    '- 修改了 `lib/session-parser.mjs` 中的 **matchesIntentReply**，保留 `snake_case_name` 标识符。',
    '- 查看 [文档](https://example.com/docs) 并验证 `npm test`。',
    '',
    '| 文件 | 状态 |',
    '| --- | --- |',
    '| parser.mjs | 已完成 |',
    '',
    '```js',
    'const ok = true;',
    '```'
  ].join('\n');
  writeFileSync(join(logs, 'transcript.jsonl'), [
    { step_index: 4, type: 'USER_INPUT', content: user },
    { step_index: 5, type: 'PLANNER_RESPONSE', content: markdownReply }
  ].map(s => JSON.stringify(s)).join('\n'));
  const expected = [{ user, assistant: markdownReply, stepIndex: 4 }];

  const renderedPlain = '总结\n修改了 lib/session-parser.mjs 中的 matchesIntentReply，保留 snake_case_name 标识符。\n查看 文档 并验证 npm test。\n文件\n状态\nparser.mjs\n已完成\nconst ok = true;';
  const renderedWithFenceLang = '总结\n修改了 lib/session-parser.mjs 中的 matchesIntentReply，保留 snake_case_name 标识符。\n查看 文档 并验证 npm test。\n文件\n状态\nparser.mjs\n已完成\njs\nconst ok = true;';
  const renderedCjkSpacing = '总结\n修改了lib/session-parser.mjs中的matchesIntentReply，保留snake_case_name标识符。\n查看文档并验证npm test。\n文件\n状态\nparser.mjs\n已完成\nconst ok = true;';
  const renderedHeadTail = '总结\n修改了 lib/session-parser.mjs 中的 matchesIntentReply\n...\nconst ok = true;';
  const renderedWithPreTool = `先检查一下文件。\n\n${renderedPlain}`;

  for (const assistant of [renderedPlain, renderedWithFenceLang, renderedCjkSpacing, renderedHeadTail, renderedWithPreTool]) {
    assert.deepEqual(await resolveIntentTurns('intent-md', [{ user, assistant, stepIndex: 4 }], root), expected, assistant);
  }

  // Negative guards still reject mismatched replies
  const wrongDom = [{ user, assistant: '总结\n完全不相关的回复。\n...\nconst ok = true;', stepIndex: 4 }];
  assert.strictEqual(await resolveIntentTurns('intent-md', wrongDom, root), wrongDom);
});

test('buildSessionSnapshot requires a matching SQLite tool call ID before transcript flushes GENERIC results', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-inflight-tool-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cid = 'conv-inflight';
  const logs = join(dir, 'brain', cid, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  mkdirSync(join(dir, 'conversations'), { recursive: true });

  writeFileSync(join(logs, 'transcript.jsonl'), [
    { step_index: 0, type: 'USER_INPUT', content: 'run tests' },
    {
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      content: '',
      tool_calls: [
        { name: 'update_focus', args: { focus: '"Running verification checks"' } },
        { name: 'run_command', args: { CommandLine: 'npm test', toolSummary: 'Run test suite' } }
      ]
    },
    { step_index: 2, type: 'GENERIC', content: 'OK' }
  ].map(s => JSON.stringify(s)).join('\n') + '\n');

  const startedAt = seconds => field(32, uint(1, epoch + seconds));
  const db = new DatabaseSync(join(dir, 'conversations', `${cid}.db`));
  db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
  db.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
  const insertStep = db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)');
  insertStep.run(0, 14, 3, pack(time(0), end(1)));
  insertStep.run(1, 15, 3, pack(time(1), end(2)));
  const toolCall = (id, name) => pack(field(1, id), field(2, name));
  db.prepare('UPDATE steps SET step_payload = ? WHERE idx = 1').run(field(20, pack(
    field(7, toolCall('focus-call', 'update_focus')),
    field(7, toolCall('command-call', 'run_command'))
  )));
  insertStep.run(2, 132, 3, pack(time(2), startedAt(2), end(3), field(4, toolCall('focus-call', 'update_focus'))));
  // Step 3 (run_command) is currently running in DB (startedMs set, completedMs absent) and not yet in transcript.jsonl
  insertStep.run(3, 132, 2, pack(time(2), startedAt(3), field(4, toolCall('command-call', 'run_command'))));

  const snap = parseSessionData(cid, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir: dir });
  assert.equal(snap.progress.status, 'running');
  assert.equal(snap.progress.focus, 'Running verification checks');
  assert.equal(snap.progress.phase, 'tool');
  assert.equal(snap.progress.phaseDetail, 'Run test suite');
  assert.equal(snap.progress.recentActivity.length, 2);
  assert.equal(snap.progress.recentActivity[0].status, 'complete');
  assert.equal(snap.progress.recentActivity[1].status, 'running');
  assert.equal(snap.progress.recentActivity[1].label, 'Run test suite');
  assert.equal(snap.progress.phaseStartedAtMs, (epoch + 3) * 1000);

  // An adjacent tool of the same name can still belong to another planner response.
  db.prepare('UPDATE steps SET metadata = ? WHERE idx = 3')
    .run(pack(time(2), startedAt(4), field(4, toolCall('unrelated-command', 'run_command'))));
  db.close();
  readDatabase(dir, cid, { force: true });
  const unrelated = parseSessionData(cid, { includeSessions: false, strict: true, includeToolDetails: false, appDataDir: dir });
  assert.equal(unrelated.progress.recentActivity[1].status, 'recorded');
  assert.notEqual(unrelated.progress.phaseStartedAtMs, (epoch + 4) * 1000);
});

test('progress keeps a long-running parallel call visible beyond the four newest calls', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-progress-trail-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cid = 'parallel';
  const logs = join(dir, 'brain', cid, '.system_generated', 'logs');
  mkdirSync(logs, { recursive: true });
  const calls = Array.from({ length: 6 }, (_, i) => ({ name: 'run_command', args: { CommandLine: 'job-' + i } }));
  const steps = [
    { step_index: 0, type: 'USER_INPUT', content: 'check' },
    { step_index: 1, type: 'PLANNER_RESPONSE', tool_calls: calls },
    ...calls.map((_, i) => ({
      step_index: i + 2, type: 'GENERIC',
      content: 'Created At: 2026-01-01T00:00:00Z' + (i ? '\nCompleted At: 2026-01-01T00:00:01Z' : '')
    }))
  ];
  writeFileSync(join(logs, 'transcript.jsonl'), steps.map(s => JSON.stringify(s)).join('\n') + '\n');
  for (const includeToolDetails of [false, true]) {
    const resolve = sessionFileSnapshot(cid, { appDataDir: dir, includeSessions: false, includeToolDetails });
    const exec = { conversationId: cid, turnStartStepIndex: 0, status: 2, live: { activeToolName: 'run_command' } };
    for (const { progress } of [resolve(null), resolve(exec)]) {
      assert.equal(progress.phase, 'tool');
      assert.equal(progress.phaseDetail, 'job-0');
      assert.equal(progress.phaseStartedAtMs, Date.parse('2026-01-01T00:00:00Z'));
      assert.equal(progress.toolCount, 6);
      assert.deepEqual(progress.recentActivity.map(a => a.label), ['job-0', 'job-3', 'job-4', 'job-5']);
    }
    const done = resolve({ ...exec, status: 1, terminationReason: 4 }).progress;
    assert.equal(done.phase, '');
    assert.deepEqual(done.recentActivity.map(a => a.label), ['job-2', 'job-3', 'job-4', 'job-5']);
  }
});
