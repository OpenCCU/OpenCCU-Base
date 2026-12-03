#!/usr/bin/env node
// Tests for the JSON-RPC methods ValueChange.subscribe, .poll, .getValues and
// .unsubscribe (src/webui/www/api/methods/valuechange/*.tcl): long polling of
// the value changes of system variables by clients (OpenCCU/OpenCCU#258).
// The methods are run with tclsh; ReGaHss is replaced by a mock of
// hmscript_run, which records the ReGa script and returns a given answer of
// the client interface of ReGaHss (dom.ClientPollData() etc.). The tests are
// skipped without tclsh.
// Run with: node --test tests/webui/test-valuechange-api.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const API = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'api');
const METHODS = path.join(API, 'methods', 'valuechange');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const tcl = { skip: TCLSH ? false : 'no tclsh installed' };

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'valuechange-'));
const OWNERS = path.join(DIR, 'owners');
process.on('exit', () => fs.rmSync(DIR, { recursive: true, force: true }));

const tclQuote = (value) => '"' + String(value).replace(/([\\$[\]"{}])/g, '\\$1') + '"';

// Runs a method script with the given arguments and answer of ReGaHss.
// Returns {result} (the JSON result, parsed), or {error: {code, text}}, and
// the ReGa script it ran.
function run(method, args, answer = '') {
  const scriptLog = path.join(DIR, 'script.log');
  fs.rmSync(scriptLog, { force: true });
  const lines = [
    `source ${tclQuote(path.join(API, 'eq3', 'json.tcl'))}`,
    `set VALUECHANGE_DIRECTORY ${tclQuote(OWNERS)}`,
    'proc jsonrpc_response {result} { puts -nonewline "RESULT $result"; exit 0 }',
    'proc jsonrpc_error {code text} { puts -nonewline "ERROR $code $text"; exit 0 }',
    `proc hmscript_run {p_script} { upvar $p_script s; set fd [open ${tclQuote(scriptLog)} w]; puts -nonewline $fd $s; close $fd; return ${tclQuote(answer)} }`,
    'array set args {}',
    ...Object.entries(args).map(([name, value]) => `set args(${name}) ${tclQuote(value)}`),
    `source ${tclQuote(path.join(METHODS, method + '.tcl'))}`,
  ];
  const file = path.join(DIR, 'run.tcl');
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
  const out = childProcess.spawnSync(TCLSH, [file], { encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  const script = fs.existsSync(scriptLog) ? fs.readFileSync(scriptLog, 'utf8') : null;
  const match = /^(RESULT|ERROR) ([\s\S]*)$/.exec(out.stdout);
  assert.ok(match, out.stdout + out.stderr);
  if (match[1] === 'RESULT') {
    return { result: JSON.parse(match[2]), script };
  }
  const [, code, text] = /^(\d+) ([\s\S]*)$/.exec(match[2]);
  return { error: { code: Number(code), text }, script };
}

const SID = 'AbCdEf1234';
const poll = (body) => `<srv-time>2026-12-03 18:00:00</srv-time><polldata>${body}</polldata>`;

test('subscribe registers a client for all system variables by default', tcl, () => {
  const { result, script } = run('subscribe', { _session_id_: SID }, '1834502147');
  assert.deepEqual(result, { client: '1834502147' });
  assert.match(script, /dom\.ClientRegisterPolling\(\)/);
  assert.match(script, /dom\.ClientAddObjectIDs\(c, "sysvars"\);/);
  assert.match(script, /dom\.ClientMaxResponseTime\(c, 30000\);/);
  assert.match(script, /dom\.ClientMinResponseTime\(c, 0\);/);
  // (the client belongs to the session)
  assert.equal(fs.readFileSync(path.join(OWNERS, '1834502147'), 'latin1'), SID);
});

test('subscribe takes IDs as string or array and limits the wait times', tcl, () => {
  let { script } = run('subscribe', { _session_id_: SID, ids: '2256, 2257', maxWait: '90000', minWait: '500' }, '64');
  assert.match(script, /ClientAddObjectIDs\(c, "2256,2257"\);/);
  assert.match(script, /ClientMaxResponseTime\(c, 60000\);/);
  assert.match(script, /ClientMinResponseTime\(c, 500\);/);
  // (a JSON array is a Tcl list)
  ({ script } = run('subscribe', { _session_id_: SID, ids: '2256 sysvars', maxWait: '1000', minWait: '5000' }, '96'));
  assert.match(script, /ClientAddObjectIDs\(c, "2256,sysvars"\);/);
  assert.match(script, /ClientMinResponseTime\(c, 1000\);/);
});

test('subscribe rejects arguments which are no IDs or numbers', tcl, () => {
  for (const args of [{ ids: '1"); dom.GetObject(1).Name("x' }, { ids: ',' }, { maxWait: '-1' }, { minWait: '1e3' }]) {
    const { error, script } = run('subscribe', { _session_id_: SID, ...args }, '1');
    assert.equal(error.code, 406, JSON.stringify(args));
    assert.equal(script, null, 'no ReGa script for ' + JSON.stringify(args));
  }
});

test('subscribe reports when all clients are in use', tcl, () => {
  const { error } = run('subscribe', { _session_id_: SID }, '0');
  assert.deepEqual(error, { code: 409, text: 'no free client' });
});

test('poll returns the changes as JSON with typed values', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000033');
  const answer = poll('<count>4</count>'
    + '<obj><dpid>2256</dpid><valtype>4</valtype><ts>2026-12-03 18:00:01</ts><value>21.500000</value></obj>'
    + '<obj><dpid>2257</dpid><valtype>2</valtype><ts>2026-12-03 18:00:02</ts><value>1</value></obj>'
    + '<obj><dpid>2258</dpid><valtype>16</valtype><ts>2026-12-03 18:00:03</ts><value>2</value></obj>'
    + '<obj><dpid>2259</dpid><valtype>20</valtype><ts>2026-12-03 18:00:04</ts><value>a&lt;b&amp;&quot;c&apos;d&gt; \\ äö</value></obj>');
  const { result, script } = run('poll', { _session_id_: SID, client: '1000033' }, answer);
  assert.equal(script, 'Write(dom.ClientPollData(1000033));');
  assert.deepEqual(result, {
    changes: [
      { id: '2256', time: '2026-12-03 18:00:01', value: 21.5 },
      { id: '2257', time: '2026-12-03 18:00:02', value: true },
      { id: '2258', time: '2026-12-03 18:00:03', value: 2 },
      { id: '2259', time: '2026-12-03 18:00:04', value: 'a<b&"c\'d> \\ äö' },
    ],
    lost: 0,
  });
});

test('poll returns an empty list after the maximum wait time and reports lost changes', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000065');
  assert.deepEqual(run('poll', { _session_id_: SID, client: '1000065' }, poll('<count>0</count>')).result, { changes: [], lost: 0 });
  assert.deepEqual(run('poll', { _session_id_: SID, client: '1000065' }, poll('<count>0</count><lost>17</lost>')).result, { changes: [], lost: 17 });
});

test('poll answers an unknown client of ReGaHss with the error 404 and forgets it', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000097');
  const { error } = run('poll', { _session_id_: SID, client: '1000097' }, poll('<count>0</count><error>unknown client</error>'));
  assert.deepEqual(error, { code: 404, text: 'unknown client' });
  assert.equal(fs.existsSync(path.join(OWNERS, '1000097')), false);
});

test('a client can only be used by the session which registered it', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000129');
  for (const method of ['poll', 'getValues', 'unsubscribe']) {
    for (const client of ['1000129', '999', 'abc']) {
      const sid = client === '1000129' ? 'OtherSession' : SID;
      const { error, script } = run(method.toLowerCase(), { _session_id_: sid, client }, poll('<count>0</count>'));
      assert.deepEqual(error, { code: 404, text: 'unknown client' }, `${method} ${client}`);
      assert.equal(script, null, `no ReGa script for ${method} ${client}`);
    }
  }
});

test('getValues returns the current values of all system variables or given IDs', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000161');
  let { result, script } = run('getvalues', { _session_id_: SID, client: '1000161' },
    poll('<count>1</count><obj><dpid>2256</dpid><valtype>4</valtype><value>3.000000</value></obj>'));
  assert.equal(script, 'Write(dom.ClientGetSubscribedValues(1000161, "sysvars"));');
  assert.deepEqual(result, { changes: [{ id: '2256', value: 3 }], lost: 0 });
  ({ script } = run('getvalues', { _session_id_: SID, client: '1000161', ids: '2256 2257' }, poll('<count>0</count>')));
  assert.equal(script, 'Write(dom.ClientGetSubscribedValues(1000161, "2256,2257"));');
});

test('unsubscribe unregisters the client and forgets it', tcl, () => {
  run('subscribe', { _session_id_: SID }, '1000193');
  const { result, script } = run('unsubscribe', { _session_id_: SID, client: '1000193' }, 'true');
  assert.equal(script, 'Write(dom.ClientUnregisterPolling(1000193));');
  assert.equal(result, true);
  assert.equal(fs.existsSync(path.join(OWNERS, '1000193')), false);
  assert.equal(run('poll', { _session_id_: SID, client: '1000193' }).error.code, 404);
});

test('the methods are registered in methods.conf for users', () => {
  const conf = fs.readFileSync(path.join(API, 'methods.conf'), 'latin1');
  for (const [method, file, args] of [
    ['subscribe', 'subscribe', '_session_id_'],
    ['poll', 'poll', '_session_id_ client'],
    ['getValues', 'getvalues', '_session_id_ client'],
    ['unsubscribe', 'unsubscribe', '_session_id_ client'],
  ]) {
    const match = new RegExp(`\\nValueChange\\.${method} \\{\\n  LEVEL (\\w+)\\n  SCRIPT_FILE ([^\\n]+)\\n  INFO \\{[^\\n]+\\}\\n  ARGUMENTS \\{([^}]*)\\}\\n\\}`).exec(conf);
    assert.ok(match, method);
    assert.equal(match[1], 'USER', method);
    assert.equal(match[2], `valuechange/${file}.tcl`, method);
    assert.equal(match[3], args, method);
  }
});
