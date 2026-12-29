#!/usr/bin/env node
// Tests for the test values of the placeholders $val$, $this$ and $src$ of the
// script editor of a program (src/webui/rega/www/pages/msg/editScript.htm):
// "Execute" passes them to the JSON-RPC method ReGa.runScriptWithVariables
// (src/webui/www/api/methods/rega/runscriptwithvariables.tcl), which replaces
// them in the script like ReGa.runScript and ReGaHss do when a program executes its script (each
// occurrence, $val$, $this$ and $src$ one after the other) and, like
// system.SyntaxCheck(), only for the values which are not empty
// (OpenCCU/OpenCCU#764). The Tcl script is run with tclsh; these tests are
// skipped without one.
// Run with: node --test tests/webui/test-editscript-placeholders.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..', 'src', 'webui');
const RUNSCRIPT = path.join(ROOT, 'www', 'api', 'methods', 'rega', 'runscript.tcl');
const HMSCRIPT = path.join(ROOT, 'www', 'api', 'eq3', 'hmscript.tcl');
const EDITSCRIPT = path.join(ROOT, 'rega', 'www', 'pages', 'msg', 'editScript.htm');
const REGA = path.join(ROOT, 'www_source', 'ise', 'js', 'rega.js');
const SCRIPTCHECK = path.join(ROOT, 'www_source', 'ise', 'js', 'iseScriptCheck.js');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();

// Runs runscript.tcl with the given arguments (without the JSON-RPC layer) and
// returns the script it executes.
function runScript(args) {
  const quote = (value) => '"' + value.replace(/([\\$[\]"{}])/g, '\\$1') + '"';
  const script = [
    'package provide HomeMatic 1.0',
    fs.readFileSync(HMSCRIPT, 'latin1').replace(/\r\n/g, '\n'),
    // (the script is returned instead of executed)
    'proc hmscript_run {p_script} { upvar $p_script s; return $s }',
    'proc json_toString {s} { return $s }',
    'proc jsonrpc_response {s} { puts -nonewline $s }',
    ...Object.entries(args).map(([name, value]) => `set args(${name}) ${quote(value)}`),
    fs.readFileSync(RUNSCRIPT, 'latin1').replace(/\r\n/g, '\n'),
  ].join('\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runscript-'));
  const scriptFile = path.join(dir, 'run.tcl');
  fs.writeFileSync(scriptFile, script, 'latin1');
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'latin1' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const tcl = { skip: TCLSH ? false : 'no tclsh installed' };

test('runScript leaves the script unchanged without test values', tcl, () => {
  const script = 'WriteLine("$val$|$this$|$src$");';
  assert.equal(runScript({ script }), script);
  assert.equal(runScript({ script, val: '', this: '', src: '' }), script);
});

test('runScript replaces each occurrence of the placeholders', tcl, () => {
  const script = 'var v = $val$; WriteLine("$val$|$this$|$src$|$val$");';
  assert.equal(runScript({ script, val: '21.5', this: '1234', src: '5678' }),
    'var v = 21.5; WriteLine("21.5|1234|5678|21.5");');
});

test('runScript replaces only the placeholders with a value', tcl, () => {
  assert.equal(runScript({ script: '$val$|$this$|$src$', val: '', this: '1234', src: '' }),
    '$val$|1234|$src$');
});

test('runScript replaces one placeholder after the other like ReGaHss', tcl, () => {
  // (a value containing a later placeholder is replaced again, as by IseDestination)
  assert.equal(runScript({ script: '$val$', val: 'x$src$', src: '42' }), 'x42');
});

test('runScript inserts the values literally', tcl, () => {
  assert.equal(runScript({ script: '$val$', val: '[exit 1] $args \\ "{}"' }), '[exit 1] $args \\ "{}"');
});

// Returns the source of "name = function() { ... }" from the editor page.
function extractFunction(source, name) {
  const start = source.indexOf('  ' + name + ' = function');
  assert.notEqual(start, -1, `${name} not found`);
  const end = source.indexOf('\n  }', start);
  assert.notEqual(end, -1, `end of ${name} not found`);
  return source.slice(start, end + 4);
}

// The ReGa script of a request body made by ReGa.encode(), decoded like ReGaHss
// does: %XX of two hex digits back to its byte.
function decodeBody(body) {
  const match = /^<prototypejs><!\[CDATA\[([\s\S]*)\]\]><\/prototypejs>$/.exec(body);
  assert.ok(match, body);
  return match[1].replace(/%([0-9A-Fa-f]{2})/g, (all, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// Runs RunScript() of the editor (which checks and executes by iseScriptCheck)
// with the given field values and returns the decoded body of the syntax check
// and the parameters of ReGa.runScriptWithVariables.
function execute(fields) {
  const source = fs.readFileSync(EDITSCRIPT, 'latin1').replace(/\r\n/g, '\n');
  const calls = { body: null, method: null, params: null };
  const context = {
    SessionId: '@test@',
    editor_code: { getValue: () => 'WriteLine("$src$");', clearError: () => undefined, changeGeneration: () => 0 },
    editor_output: { setValue: () => undefined },
    $F: (id) => fields[id],
    conInfo: () => undefined,
    iseStripAll: (s) => s.trim(),
    translateKey: (key) => key,
    Ajax: {
      Request: function (url, opt) {
        calls.body = decodeBody(opt.postBody);
        opt.onComplete({ status: 200, responseText: '' });
      },
    },
    homematic: (method, params) => {
      calls.method = method;
      calls.params = params;
    },
  };
  vm.runInNewContext(fs.readFileSync(REGA, 'latin1') + '\n' + fs.readFileSync(SCRIPTCHECK, 'latin1') + '\n' +
    extractFunction(source, 'RunScript') + '\nRunScript();', context);
  return calls;
}

test('Execute passes the test values to ReGa.runScriptWithVariables', () => {
  const calls = execute({ Text1: '21.5', Text2: '1234', Text3: '5678' });
  assert.equal(calls.method, 'ReGa.runScriptWithVariables');
  assert.deepEqual({ ...calls.params }, { script: 'WriteLine("$src$");', val: '21.5', this: '1234', src: '5678' });
});

test('the test values are escaped for the syntax check', () => {
  const calls = execute({ Text1: 'a"b\\c', Text2: '1234', Text3: '' });
  assert.ok(calls.body.includes('string val = "a\\"b\\\\c";'), calls.body);
  assert.ok(calls.body.includes('string ths = "1234";'), calls.body);
  assert.ok(calls.body.includes('string src = "";'), calls.body);
});

test('the fields of the test values have translated hints', () => {
  const source = fs.readFileSync(EDITSCRIPT, 'latin1');
  for (const key of ['dialogScriptEditHintVal', 'dialogScriptEditHintThis', 'dialogScriptEditHintSrc']) {
    assert.ok(source.includes(`translateKey("${key}")`), key);
    for (const lang of ['de', 'en']) {
      const file = path.join(ROOT, 'www', 'webui', 'js', 'lang', lang, 'translate.lang.extension.js');
      assert.ok(fs.readFileSync(file, 'latin1').includes(`"${key}" :`), `${key} (${lang})`);
    }
  }
});
