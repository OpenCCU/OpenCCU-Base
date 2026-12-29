#!/usr/bin/env node
// Tests for the JSON-RPC method ReGa.runScriptWithVariables
// (src/webui/www/api/methods/rega/runscriptwithvariables.tcl), which returns
// the output of a script and its variables. The method is run with tclsh and
// the real api/eq3/hmscript.tcl; rega_script of tclrega.so is replaced by a
// mock that returns a given list. The tests are skipped without tclsh.
// Run with: node --test tests/webui/test-script-variables.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const API = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'api');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const tcl = { skip: TCLSH ? false : 'no tclsh installed' };

const read = (...names) => fs.readFileSync(path.join(API, ...names), 'latin1').replace(/\r\n/g, '\n');
const quote = (value) => '"' + value.replace(/([\\$[\]"{}])/g, '\\$1') + '"';

// Runs the method; reply is the list rega_script returns, null for an error.
function run(reply, args = { script: 'x' }) {
  const lines = [
    read('eq3', 'json.tcl'),
    'package provide HomeMatic 1.0',
    read('eq3', 'hmscript.tcl'),
    'proc jsonrpc_response {result} { puts -nonewline $result }',
    reply === null ? 'proc rega_script {script} { error "no ReGaHss" }' :
      `proc rega_script {script} { set ::sent $script; return [list ${reply.map(quote).join(' ')}] }`,
    ...Object.entries(args).map(([name, value]) => `set args(${name}) ${quote(value)}`),
    read('methods', 'rega', 'runscriptwithvariables.tcl'),
    'if { [info exists sent] } { puts -nonewline "\\n$sent" }',
  ];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriptvariables-'));
  const file = path.join(dir, 'run.tcl');
  fs.writeFileSync(file, lines.join('\n'), 'latin1');
  const out = childProcess.spawnSync(TCLSH, [file], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(out.status, 0, out.stderr);
  const [json, ...sent] = out.stdout.split('\n');
  return { ...JSON.parse(json), sent: sent.join('\n') };
}

const HEAD = ['sessionId', '', 'httpUserAgent', 'User-Agent: x'];

test('the output and the variables are returned in their order', tcl, () => {
  const { output, variables } = run(['STDOUT', 'Hallo\n', ...HEAD, 'zebra', '1', 'apfel', '', 'Mitte', 'a\tb']);
  assert.equal(output, 'Hallo\n');
  assert.deepEqual(variables, [{ name: 'zebra', value: '1' }, { name: 'apfel', value: '' }, { name: 'Mitte', value: 'a\tb' }]);
});

test('a variable named STDOUT does not replace the output', tcl, () => {
  const { output, variables } = run(['STDOUT', 'out', ...HEAD, 'STDOUT', 'a']);
  assert.equal(output, 'out');
  assert.deepEqual(variables, [{ name: 'STDOUT', value: 'a' }]);
});

test('special characters are kept', tcl, () => {
  const value = '<b>&amp;</b> " \' \\ { [exit 1] $x } /\u0001';
  assert.deepEqual(run(['STDOUT', value, ...HEAD, 's', value]).variables, [{ name: 's', value }]);
});

test('a script without variables and one ReGaHss does not answer', tcl, () => {
  assert.deepEqual(run(['STDOUT', 'a', ...HEAD]).variables, []);
  const failed = run(null);
  assert.equal(failed.output, '');
  assert.deepEqual(failed.variables, []);
});

test('the test values of the placeholders are replaced', tcl, () => {
  assert.equal(run(['STDOUT', ''], { script: '$val$|$this$|$src$', val: '1', this: '', src: '3' }).sent, '1|$this$|3');
});

test('the method is registered for administrators', () => {
  assert.match(read('methods.conf'),
    /^ReGa\.runScriptWithVariables \{\n {2}LEVEL ADMIN\n {2}SCRIPT_FILE rega\/runscriptwithvariables\.tcl\n[^}]*\}\n {2}ARGUMENTS \{_session_id_ script\}\n\}$/m);
});
