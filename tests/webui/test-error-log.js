#!/usr/bin/env node
// Tests for the window "Fehlerprotokoll" (error log, OpenCCU/OpenCCU#3015):
// - src/webui/www/webui/js/common/errorlog.js: the lines of the logs are split
//   into entries with time, source and level, sorted and filtered
// - src/webui/www/api/methods/ccu/readlog.tcl (CCU.readLog): only the logs
//   offered are read, after the first call only what was added
// The Tcl script is run with tclsh and a directory of its own; these tests are
// skipped without tclsh.
// Run with: node --test tests/webui/test-error-log.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');

function loadErrorLog() {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(WWW, 'webui', 'js', 'common', 'errorlog.js'), 'latin1'), context);
  return context.iseErrorLog;
}

const errorLog = loadErrorLog();

const NOW = errorLog.parseNow('2026-12-25 12:00:00');

// The text as CCU.readLog returns it: one character for each byte.
const bytes = (text, encoding = 'utf8') => Buffer.from(text, encoding).toString('latin1');

// (with an array of this context: assert.deepEqual() compares the prototypes)
function parse(name, text, last = null, now = NOW) {
  const result = errorLog.parseText(name, text, now, last);
  return { ...result, entries: Array.from(result.entries) };
}

// [time, source, level, severity, text]
const fields = (entry) => [errorLog.formatTime(entry.time), entry.source, entry.level, entry.severity, entry.text];

test('lines of the syslog', () => {
  const { entries } = parse('messages', [
    'Dec 25 11:59:01 ccu3-webui user.err rfd: text: with colon',
    'Dec  5 01:02:03 ccu3-webui daemon.info cuxd[123]: started',
    'Dec 25 11:59:02 ccu3-webui daemon.debug /usr/sbin/irqbalance: text',
    'Dec 25 11:59:03 ccu3-webui daemon.warn ifplugd(eth0)[5]: text',
    'Dec 25 11:59:04 ccu3-webui daemon.info : no name',
    ''
  ].join('\n'));
  assert.deepEqual(entries.map(fields), [
    ['2026-12-25 11:59:01', 'rfd', 'err', 'error', 'text: with colon'],
    ['2026-12-05 01:02:03', 'cuxd', 'info', 'info', 'started'],
    ['2026-12-25 11:59:02', 'irqbalance', 'debug', 'debug', 'text'],
    ['2026-12-25 11:59:03', 'ifplugd', 'warn', 'warning', 'text'],
    ['2026-12-25 11:59:04', 'syslog', 'info', 'info', ': no name']
  ]);
});

test('the syslog has no year: the latest one that is not in the future', () => {
  const now = errorLog.parseNow('2027-01-02 00:00:00');
  const { entries } = parse('messages',
    'Dec 31 23:59:59 ccu user.err rfd: old\nJan  1 00:00:01 ccu user.err rfd: new\n', null, now);
  assert.deepEqual(entries.map((entry) => errorLog.formatTime(entry.time)),
    ['2026-12-31 23:59:59', '2027-01-01 00:00:01']);
});

test('lines of the other logs', () => {
  const entry = (name, line) => fields(parse(name, line + '\n').entries[0]);
  assert.deepEqual(entry('hmserver.log', '2026-12-25 11:00:00,123 de.eq3.Example ERROR [main] text'),
    ['2026-12-25 11:00:00', 'HMIPServer', 'error', 'error', 'de.eq3.Example [main] text']);
  assert.deepEqual(entry('ccu-historian-0.log', '2026-12-25 11:00:00|INFO   |Starting base services'),
    ['2026-12-25 11:00:00', 'ccu-historian', 'info', 'info', 'Starting base services']);
  assert.deepEqual(entry('ccu-historian-0.log', '2026-12-25 11:00:00|SEVERE |text'),
    ['2026-12-25 11:00:00', 'ccu-historian', 'severe', 'error', 'text']);
  assert.deepEqual(entry('lighttpd-error.log', '2026-12-25 11:00:00: (../src/server.c.1973) server started'),
    ['2026-12-25 11:00:00', 'lighttpd', '', '', '(../src/server.c.1973) server started']);
});

test('lines without a time belong to the entry before them, also to the one of the last call', () => {
  const first = parse('hmserver.log', '2026-12-25 11:00:00,1 a.B ERROR [main] text\njava.lang.Exception\n');
  const last = first.entries[0];
  assert.equal(last.text, 'a.B [main] text\njava.lang.Exception');
  const next = parse('hmserver.log', '\tat a.b(C.java:1)\n', last);
  assert.equal(next.entries.length, 0);
  assert.equal(next.extended, true);
  assert.equal(last.text, 'a.B [main] text\njava.lang.Exception\n\tat a.b(C.java:1)');
});

test('leading lines of an entry that is not loaded and an unknown format are returned as head', () => {
  const parsed = parse('other.log', 'no time\nhere\n');
  assert.equal(parsed.entries.length, 0);
  assert.deepEqual(Array.from(parsed.head), ['no time', 'here']);
});

test('lines are UTF-8 or ISO-8859-1', () => {
  const line = 'Dec 25 11:59:01 ccu user.err rfd: Küche\n';
  assert.equal(parse('messages', bytes(line)).entries[0].text, 'Küche');
  assert.equal(parse('messages', bytes(line, 'latin1')).entries[0].text, 'Küche');
});

test('the output of the boot process has no times and is always at the top', () => {
  const entries = [];
  errorLog.addEntries(entries, parse('messages', 'Dec 25 11:59:01 ccu user.err rfd: text\n').entries, 100);
  errorLog.addEntries(entries, parse('boot.log', 'Starting udevd: OK\nStarting watchdog...\n').entries, 100);
  assert.deepEqual(entries.map(fields), [
    ['', 'boot', '', '', 'Starting udevd: OK'],
    ['', 'boot', '', '', 'Starting watchdog...'],
    ['2026-12-25 11:59:01', 'rfd', 'err', 'error', 'text']
  ]);
  // it is not subject to the time filter
  const filter = { seconds: 60, level: 'all', text: '' };
  assert.deepEqual(entries.map((entry) => errorLog.matches(entry, filter, NOW + 3600000)), [true, true, false]);
});

test('entries are sorted by time, the oldest ones are dropped except those of the boot process', () => {
  const entry = (time, text) => ({ time, text });
  const entries = [entry(0, 'boot')];
  errorLog.addEntries(entries, [entry(30, 'c'), entry(10, 'a')], 10);
  errorLog.addEntries(entries, [entry(20, 'b'), entry(30, 'd')], 10);
  assert.deepEqual(entries.map(({ text }) => text), ['boot', 'a', 'b', 'c', 'd']);
  errorLog.addEntries(entries, [entry(40, 'e')], 3);
  assert.deepEqual(entries.map(({ text }) => text), ['boot', 'c', 'd', 'e']);
});

test('filters', () => {
  const { entries } = parse('messages', ['debug', 'info', 'warn', 'err']
    .map((level, i) => `Dec 25 11:59:0${i} ccu user.${level} rfd: Text ${i}\n`).join(''));
  entries.push(parse('lighttpd-error.log', '2026-12-25 11:59:04: no level\n').entries[0]);
  const shown = (filter) => entries
    .filter((entry) => errorLog.matches(entry, { seconds: null, level: 'all', text: '', ...filter }, NOW))
    .map((entry) => entry.level);
  assert.deepEqual(shown({}), ['debug', 'info', 'warn', 'err', '']);
  assert.deepEqual(shown({ level: 'nodebug' }), ['info', 'warn', 'err', '']);
  assert.deepEqual(shown({ level: 'warning' }), ['warn', 'err', '']);
  assert.deepEqual(shown({ level: 'error' }), ['err']);
  assert.deepEqual(shown({ seconds: 58 }), ['warn', 'err', '']);
  assert.deepEqual(shown({ text: 'rfd err text' }), ['err']);
  assert.deepEqual(shown({ level: 'warning', text: 'rfd' }), ['warn', 'err']);
});

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const SKIP = TCLSH ? false : 'no tclsh installed';
const MAX_BYTES = 100;

// Calls CCU.readLog for the logs in dir, with blocks of MAX_BYTES.
function readLog(dir, positions = {}, before = null) {
  const list = (object) => '[list ' + Object.entries(object).flat().map((word) => {
    assert.ok(!/[{}\\]/.test(word), word);
    return '{' + word + '}';
  }).join(' ') + ']';
  const script = fs.readFileSync(path.join(WWW, 'api', 'methods', 'ccu', 'readlog.tcl'), 'latin1')
    .replace('set LOG_DIR "/var/log"', () => 'set LOG_DIR {' + dir + '}')
    .replace('[expr 512 * 1024]', String(MAX_BYTES));
  const result = childProcess.spawnSync(TCLSH, [], {
    encoding: 'utf8',
    input: [
      'fconfigure stdout -encoding utf-8',
      'source {' + path.join(WWW, 'api', 'eq3', 'json.tcl') + '}',
      'proc jsonrpc_response { result } { puts $result }',
      'set args(positions) ' + list(positions),
      before ? 'set args(before) ' + list(before) : '',
      script
    ].join('\n')
  });
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function withLogs(files, callback) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'errorlog-'));
  try {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text, 'latin1');
    callback(dir);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

const positionsOf = (result) => Object.fromEntries(result.files.map((file) => [file.name, file.position]));

test('CCU.readLog offers only the logs, without those of the requests and without links', { skip: SKIP }, () => {
  withLogs({
    'messages': 'a\n', 'boot.log': 'b\n', 'x.log': 'c\n', 'messages.1.gz': '', 'x.log.lck': '',
    'lighttpd-access.log': 'sid=@secret@\n', 'other': 'secret\n'
  }, (dir) => {
    fs.symlinkSync(path.join(dir, 'other'), path.join(dir, 'link.log'));
    const result = readLog(dir, { '../other': '1:0', 'other': '1:0' }, { 'other': '1:5' });
    assert.deepEqual(result.files.map((file) => file.name).sort(), ['boot.log', 'messages', 'x.log']);
    assert.deepEqual(result.older, []);
    assert.match(result.now, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  });
});

test('CCU.readLog returns only complete lines that were added', { skip: SKIP }, () => {
  withLogs({ 'messages': 'one "\\ \xfc\n' }, (dir) => {
    const log = path.join(dir, 'messages');
    const first = readLog(dir);
    assert.equal(first.files[0].text, 'one "\\ \xfc\n');
    assert.equal(first.files[0].restarted, true);

    fs.appendFileSync(log, 'two\nthr');
    const second = readLog(dir, positionsOf(first));
    assert.equal(second.files[0].text, 'two\n');
    assert.equal(second.files[0].restarted, false);

    fs.appendFileSync(log, 'ee\n');
    const third = readLog(dir, positionsOf(second));
    assert.equal(third.files[0].text, 'three\n');
    assert.equal(readLog(dir, positionsOf(third)).files[0].text, '');

    // rotated by copytruncate
    fs.writeFileSync(log, 'new\n');
    const rotated = readLog(dir, positionsOf(third));
    assert.equal(rotated.files[0].text, 'new\n');
    assert.equal(rotated.files[0].restarted, true);
  });
});

test('CCU.readLog notices copytruncate if the file has grown again since', { skip: SKIP }, () => {
  withLogs({ 'messages': 'old 1\nold 2\n' }, (dir) => {
    const first = readLog(dir);
    // the same file, as long as before and longer
    for (const text of ['new 1\nnew 2\n', 'again 1\nagain 2\nagain 3\n']) {
      fs.writeFileSync(path.join(dir, 'messages'), text);
      const result = readLog(dir, positionsOf(first), { messages: first.files[0].position });
      assert.equal(result.files[0].restarted, true);
      assert.equal(result.files[0].text, text);
      assert.deepEqual(result.older, []);
    }
  });
});

test('CCU.readLog returns no older lines of a file that was rotated', { skip: SKIP }, () => {
  // the first line is the same, only the size shows the rotation
  withLogs({ 'messages': 'header\n' + 'x\n'.repeat(20) }, (dir) => {
    const first = readLog(dir);
    const id = first.files[0].position.split(':')[0];
    fs.writeFileSync(path.join(dir, 'messages'), 'header\nnew\n');
    const result = readLog(dir, positionsOf(first), { messages: id + ':7' });
    assert.equal(result.files[0].text, 'header\nnew\n');
    assert.deepEqual(result.older, []);
  });
});

test('CCU.readLog ignores invalid positions', { skip: SKIP }, () => {
  withLogs({ 'messages': 'a\n' }, (dir) => {
    for (const position of ['', 'x', '1:[exit]', '1:-1', '1:08', '99999999999999999999999:99999999999999999999999']) {
      const { files } = readLog(dir, { messages: position }, { messages: position });
      assert.equal(files[0].text, 'a\n', position);
      assert.equal(files[0].restarted, true, position);
    }
  });
});

test('CCU.readLog starts with the end of a long file, older lines follow on request', { skip: SKIP }, () => {
  const lines = Array.from({ length: 50 }, (_, i) => `line ${i}\n`);
  withLogs({ 'messages': lines.join('') }, (dir) => {
    const result = readLog(dir);
    let { text, start, truncated } = result.files[0];
    assert.equal(truncated, true);
    assert.ok(text.length <= MAX_BYTES);
    for (let i = 0; truncated; i++) {
      assert.ok(i < lines.length);
      const [older] = readLog(dir, positionsOf(result), { messages: start }).older;
      assert.ok(older.text.length > 0 && older.text.length <= MAX_BYTES);
      text = older.text + text;
      ({ start, truncated } = older);
    }
    assert.equal(text, lines.join(''));
    assert.deepEqual(readLog(dir, {}, { messages: start }).older, []);
  });
});

test('CCU.readLog reads a line longer than a block in parts', { skip: SKIP }, () => {
  const text = 'x'.repeat(3 * MAX_BYTES) + '\nend\n';
  withLogs({ 'messages': 'start\n' }, (dir) => {
    let positions = positionsOf(readLog(dir));
    fs.appendFileSync(path.join(dir, 'messages'), text);
    let read = '';
    for (let more = true, i = 0; more; i++) {
      assert.ok(i < 10);
      const result = readLog(dir, positions);
      read += result.files[0].text;
      more = result.files[0].more;
      positions = positionsOf(result);
    }
    assert.equal(read, text);
  });
});

const MAX_ENTRIES = 20000;

const syslogLine = (seconds, text) =>
  'Dec 25 ' + new Date(seconds * 1000).toISOString().substring(11, 19) + ' ccu user.err rfd: ' + text + '\n';

// A log of the CCU in memory; answers like CCU.readLog with size bytes at first.
function createLog(name, id, size) {
  const log = { text: '', end: 0 };
  const cut = (from) => (from > 0 ? log.text.indexOf('\n', from - 1) + 1 : 0);
  log.read = (isRestarted = false) => {
    const start = isRestarted ? cut(log.text.length - size) : log.end;
    log.end = log.text.length;
    return { name, position: `${id}:${log.end}`, start: `${id}:${start}`, restarted: isRestarted,
      truncated: isRestarted && start > 0, more: false, text: log.text.substring(start) };
  };
  log.readOlder = (before) => {
    const end = Number(before.split(':')[1]);
    const start = cut(end - size);
    return { name, start: `${id}:${start}`, truncated: start > 0, text: log.text.substring(start, end) };
  };
  return log;
}

const answer = (files, older = []) => ({ now: '2026-12-25 12:00:00', files, older });

test('dropped entries can be loaded again without a gap', () => {
  const window = loadErrorLog();
  const log = createLog('messages', '1-a', 500000);
  const add = (from, to) => {
    for (let i = from; i < to; i++) log.text += syslogLine(i, `n${i}`) + (i % 10 ? '' : `\tmore ${i}\n`);
  };
  const check = (from, to) => {
    const texts = Array.from(window.getEntries(), ({ text }) => text);
    assert.deepEqual(texts, Array.from({ length: to - from }, (_, k) => {
      const i = from + k;
      return `n${i}` + (i % 10 ? '' : `\n\tmore ${i}`);
    }));
  };
  const state = () => window.getFiles().messages;

  add(0, 15000);
  window.addResult(answer([log.read(true)]));
  assert.equal(state().truncated, true);
  add(15000, 32000);
  window.addResult(answer([log.read()])); // drops the first ones
  check(12000, 32000);
  assert.equal(state().truncated, true);

  // new entries drop some of the older ones of the same answer again
  let older = log.readOlder(state().start);
  add(32000, 32100);
  window.addResult(answer([log.read()], [older]));
  const first = Number(/^n(\d+)/.exec(window.getEntries()[0].text)[1]);
  assert.ok(first > 0 && first < 12000);
  check(first, 32100);

  for (let i = 0; state().truncated; i++) {
    assert.ok(i < 10);
    older = log.readOlder(state().start);
    window.addResult(answer([log.read()], [older]));
  }
  check(0, 32100);
});

test('a file whose entries were all dropped goes on and can be loaded again', () => {
  const window = loadErrorLog();
  const old = createLog('hmserver.log', '2-b', 500000);
  old.text = '2026-12-24 11:00:00,1 a.B ERROR [main] text\n';
  const log = createLog('messages', '1-a', 1000000);
  for (let i = 0; i < MAX_ENTRIES; i++) log.text += syslogLine(i, 'x');
  window.addResult(answer([old.read(true), log.read(true)]));
  const state = window.getFiles()['hmserver.log'];
  assert.equal(window.getEntries().length, MAX_ENTRIES);
  assert.equal(state.truncated, true);
  old.text += '\tat a.b\n';
  window.addResult(answer([old.read(), log.read()]));
  assert.equal(state.unknown, false);
  window.addResult(answer([old.read(), log.read()], [old.readOlder(state.start)]));
  assert.equal(window.getEntries()[0].text, 'a.B [main] text\n\tat a.b');
  assert.equal(state.truncated, false);
});

test('more lines of the boot process than entries allowed do not displace the others', () => {
  const window = loadErrorLog();
  const boot = createLog('boot.log', '3-c', 1000000);
  boot.text = 'x\n'.repeat(MAX_ENTRIES + 1);
  window.addResult(answer([boot.read(true)]));
  const log = createLog('messages', '1-a', 1000);
  log.text = syslogLine(1, 'text');
  window.addResult(answer([boot.read(), log.read(true)]));
  assert.equal(window.getEntries().length, MAX_ENTRIES + 2);
});

test('the lines of a file with an unknown format are not collected', () => {
  const window = loadErrorLog();
  const log = createLog('other.log', '4-d', 1000);
  log.text = 'no time\n';
  window.addResult(answer([log.read(true)]));
  for (let i = 0; i < 5; i++) {
    log.text += 'no time\n';
    window.addResult(answer([log.read()]));
  }
  assert.equal(window.getFiles()['other.log'].unknown, true);
  assert.equal(window.getFiles()['other.log'].head.length, 1);
});

test('a rotated file starts anew, its former entries stay', () => {
  const window = loadErrorLog();
  const before = createLog('messages', '1-a', 1000);
  before.text = syslogLine(1, 'old');
  window.addResult(answer([before.read(true)]));
  const after = createLog('messages', '1-b', 100);
  for (let i = 100; i < 120; i++) after.text += syslogLine(i, 'new');
  window.addResult(answer([after.read(true)]));
  const { first, truncated, start } = window.getFiles().messages;
  assert.equal(truncated, true);
  assert.ok(first >= errorLog.parseNow('2026-12-25 00:01:40'));
  assert.match(start, /^1-b:/);
  assert.equal(window.getEntries()[0].text, 'old');
});
