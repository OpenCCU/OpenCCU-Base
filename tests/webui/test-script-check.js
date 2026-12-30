#!/usr/bin/env node
// Tests for the syntax check of the script dialogs ("Skript testen" and the
// script editor of a program), src/webui/www_source/ise/js/iseScriptCheck.js:
// the request of system.SyntaxCheck(), the execution after a passed check and
// the marker of the error that ReGaHss reports ("Error <n> at row <row> col
// <col> near ...", followed by "Parse following code failed:" and the script).
// The editor is a stand-in for the CodeMirror 6 adapter.
// Run with: node --test tests/webui/test-script-check.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..', 'src', 'webui');
const REGA = path.join(ROOT, 'www_source', 'ise', 'js', 'rega.js');
const SCRIPTCHECK = path.join(ROOT, 'www_source', 'ise', 'js', 'iseScriptCheck.js');
const EXECUTOR = path.join(ROOT, 'www_source', 'webui', 'js', 'dialog', 'hmscriptexecutor.js');
const WINDOW = path.join(ROOT, 'rega', 'www', 'pages', 'scripteditor.htm');

// The ReGa script of a request body made by ReGa.encode(), decoded like ReGaHss
// does: %XX of two hex digits back to its byte.
function decodeBody(body) {
  const match = /^<prototypejs><!\[CDATA\[([\s\S]*)\]\]><\/prototypejs>$/.exec(body);
  assert.ok(match, body);
  return match[1].replace(/%([0-9A-Fa-f]{2})/g, (all, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// A stand-in for the CodeMirror 6 adapter that records the marker.
function makeEditor(code) {
  const editor = {
    code,
    generation: 0,
    error: null,
    focused: false,
    getValue: () => editor.code,
    setValue: (value) => { editor.code = value; ++editor.generation; },
    changeGeneration: () => editor.generation,
    lineCount: () => editor.code.split('\n').length,
    getLine: (n) => editor.code.split('\n')[n],
    showError: (pos, message) => { editor.error = { pos, message }; },
    clearError: () => { editor.error = null; },
    focus: () => { editor.focused = true; },
  };
  return editor;
}

// Loads rega.js and iseScriptCheck.js with stand-ins for the WebUI; the reply
// of the syntax check is given per call of check(). With deferred, a request
// is kept in pending until the test answers it.
function load(deferred) {
  const calls = { body: null, method: null, params: null, pending: [] };
  const context = {
    SessionId: '@test@',
    conInfo: () => undefined,
    iseStripAll: (s) => s.replace(/\s/g, ''),
    translateKey: (key) => key,
    Object: { toJSON: JSON.stringify },
    reply: { status: 200, responseText: '' },
    Ajax: {
      Request: function (url, opt) {
        calls.body = decodeBody(opt.postBody);
        if (deferred) {
          calls.pending.push(opt);
        } else {
          opt.onComplete(context.reply);
        }
      },
    },
    homematic: (method, params, callback) => {
      calls.method = method;
      calls.params = { ...params };
      callback({ output: 'output', variables: [{ name: 'i', value: '1' }] }, null);
    },
  };
  vm.runInNewContext(fs.readFileSync(REGA, 'latin1') + '\n' + fs.readFileSync(SCRIPTCHECK, 'latin1') +
    '\nthis.iseScriptCheck = iseScriptCheck;', context);
  return { context, calls };
}

const VARS = { val: '', ths: '2459', src: '' };

test('the script and the values are sent escaped for ReGa', () => {
  const { context, calls } = load();
  const code = 'string a = "x^y"; ! %5E \\ &deg; </textarea> \xe4';
  context.iseScriptCheck.check(makeEditor(code), makeEditor(''), { val: 'a"b\\c', ths: '1', src: '' }, false);
  assert.ok(calls.body.includes('string code = ^' + code.replace(/\^/g, "^#'^'#^") + '^;'), calls.body);
  assert.ok(calls.body.includes('string val = "a\\"b\\\\c";'), calls.body);
  assert.ok(calls.body.includes('string ths = "1";'), calls.body);
});

test('a passed check shows lblNoError or runs the script', () => {
  const { context, calls } = load();
  const output = makeEditor('');
  context.iseScriptCheck.check(makeEditor('WriteLine(1);'), output, VARS, false);
  assert.equal(output.code, 'lblNoError');
  assert.equal(calls.method, null);
  context.iseScriptCheck.check(makeEditor('WriteLine(1);'), output, VARS, true);
  assert.deepEqual(calls.params, { script: 'WriteLine(1);' });
  assert.equal(output.code, 'output');
});

test('the variables of an executed script are passed to the dialog', () => {
  const { context } = load();
  const editor = makeEditor('integer i = 1;');
  const received = [];
  editor.onScriptVariables = (variables) => received.push(variables);
  context.iseScriptCheck.check(editor, makeEditor(''), VARS, false);
  assert.deepEqual(received, []);
  context.iseScriptCheck.check(editor, makeEditor(''), VARS, true);
  assert.deepEqual(received, [[{ name: 'i', value: '1' }]]);
});

test('withVars passes the values of the placeholders to ReGa.runScriptWithVariables', () => {
  const { context, calls } = load();
  context.iseScriptCheck.check(makeEditor('WriteLine("$src$");'), makeEditor(''), { val: '1', ths: '2', src: '3' }, true, true);
  assert.deepEqual(calls.params, { script: 'WriteLine("$src$");', val: '1', this: '2', src: '3' });
});

test('"Skript testen" checks and runs with the values of the placeholders', () => {
  const source = fs.readFileSync(EXECUTOR, 'latin1');
  assert.match(source, /iseScriptCheck\.check\(this\.m_input, this\.m_output, vars, run, true\);/);
});

test('a cancelled check does not execute its script', () => {
  const { context, calls } = load(true);
  const editor = makeEditor('WriteLine("a");');
  const output = makeEditor('');
  const check = () => context.iseScriptCheck.check(editor, output, { val: '', ths: '', src: '' }, true, true);
  check();
  context.iseScriptCheck.cancelCheck(editor);
  assert.equal(context.iseScriptCheck.isBusy(editor), false);
  calls.pending[0].onComplete(context.reply);
  assert.equal(calls.method, null);
  // nothing to cancel: the next one is executed
  context.iseScriptCheck.cancelCheck(editor);
  check();
  calls.pending[1].onComplete(context.reply);
  assert.equal(calls.method, 'ReGa.runScriptWithVariables');
  // the import of a file is no check, it goes on
  context.iseScriptCheck.setBusy(editor, true);
  context.iseScriptCheck.cancelCheck(editor);
  assert.equal(context.iseScriptCheck.isBusy(editor), true);
});

test('an error is shown, marked and its tooltip ends before the repeated script', () => {
  const { context, calls } = load();
  const code = 'var a = 1;\nWriteLine(a);\nstring s = ;\nWriteLine(s);';
  const reply = 'Error 1 at row 3 col 12 near ^;\nWriteLine(s);^\nParse following code failed:\n' + code + '\n';
  context.reply = { status: 200, responseText: reply };
  const editor = makeEditor(code);
  const output = makeEditor('');
  context.iseScriptCheck.check(editor, output, VARS, true);
  assert.equal(calls.method, null);
  assert.equal(output.code, reply);
  assert.deepEqual({ ...editor.error.pos }, { line: 2, ch: 11 });
  assert.equal(editor.error.message, 'Error 1 at row 3 col 12 near ^;\nWriteLine(s);^');
  assert.ok(editor.focused);
});

test('the reported column counts an emoji as one position, like ReGa.encode() sends it', () => {
  const { context } = load();
  const mark = (code, col) => {
    const editor = makeEditor(code);
    context.iseScriptCheck.markError(editor, editor.changeGeneration(), `Error 1 at row 1 col ${col} near ^x^`);
    return editor.error.pos.ch;
  };
  // the x: column 10 for ReGa (the emoji is one "?"), unit 10 in the editor
  assert.equal(mark('a = "\ud83d\ude00"; x', 10), 10);
  // the x: column 11 for ReGa and unit 10 in the editor; the euro sign is one unit in both
  assert.equal(mark('a = "\u20ac\xe4"; x', 11), 10);
  // a high surrogate without its low one is one "?" for ReGa and one unit in the editor
  assert.equal(mark('\ud800xy', 3), 2);
  assert.equal(mark('ab', 99), 2);
  assert.equal(mark('ab', 1), 0);
});

test('the execution of a discarded check does not change the output', () => {
  const { context, calls } = load(true);
  const editor = makeEditor('WriteLine(1);');
  const output = makeEditor('');
  let runCallback = null;
  context.homematic = (method, params, callback) => { runCallback = callback; };
  context.iseScriptCheck.check(editor, output, VARS, true);
  calls.pending[0].onComplete({ status: 200, responseText: '' });
  // e.g. by an imported script
  context.iseScriptCheck.discard(editor);
  assert.equal(context.iseScriptCheck.isBusy(editor), false);
  runCallback('late output', null);
  assert.equal(output.code, '');
});

test('the next check removes the marker', () => {
  const { context } = load();
  const editor = makeEditor('string s = ;');
  context.reply = { status: 200, responseText: 'Error 1 at row 1 col 12 near ^;^' };
  context.iseScriptCheck.check(editor, makeEditor(''), VARS, false);
  assert.ok(editor.error);
  editor.setValue('string s = "";');
  context.reply = { status: 200, responseText: '' };
  context.iseScriptCheck.check(editor, makeEditor(''), VARS, false);
  assert.equal(editor.error, null);
});

test('no marker for a reply without position or a row behind the script', () => {
  const { context } = load();
  const mark = (code, reply) => {
    const editor = makeEditor(code);
    context.iseScriptCheck.markError(editor, editor.changeGeneration(), reply);
    return editor.error;
  };
  assert.equal(mark('x;', 'some other error'), null);
  assert.equal(mark('x;', 'Error 1 at row 2 col 1 near ^^'), null);
  assert.ok(mark('x;', 'Error 1 at row 1 col 1 near ^x^'));
});

test('no marker if the script was edited while the check ran, even back to the same text', () => {
  const { context, calls } = load(true);
  const editor = makeEditor('x;');
  context.iseScriptCheck.check(editor, makeEditor(''), VARS, false);
  editor.setValue('y;');
  editor.setValue('x;');
  calls.pending[0].onComplete({ status: 200, responseText: 'Error 1 at row 1 col 1 near ^x^' });
  assert.equal(editor.error, null);
});

test('no second check or execution starts while one is running', () => {
  const { context, calls } = load(true);
  const editor = makeEditor('integer n = $val$;');
  const output = makeEditor('');
  const states = [];
  editor.onScriptBusy = (isBusy) => states.push(isBusy);
  context.iseScriptCheck.check(editor, output, { val: ';', ths: '', src: '' }, false);
  context.iseScriptCheck.check(editor, output, { val: '1', ths: '', src: '' }, true);
  assert.equal(calls.pending.length, 1);
  assert.equal(context.iseScriptCheck.isBusy(editor), true);
  calls.pending[0].onComplete({ status: 200, responseText: 'Error 1 at row 1 col 13 near ^;^' });
  assert.equal(context.iseScriptCheck.isBusy(editor), false);
  assert.deepEqual(states, [true, false]);
  // afterwards a check starts again
  context.iseScriptCheck.check(editor, output, { val: '1', ths: '', src: '' }, false);
  assert.equal(calls.pending.length, 2);
});

test('the busy state ends with every reply', () => {
  for (const [run, reply, runReply] of [
    [false, { status: 200, responseText: '' }, null],
    [false, { status: 500, responseText: '' }, null],
    [true, { status: 200, responseText: 'Error 1 at row 1 col 1 near ^x^' }, null],
    [true, { status: 200, responseText: '' }, ['output', null]],
    [true, { status: 200, responseText: '' }, [null, { message: 'failed' }]],
  ]) {
    const { context, calls } = load(true);
    const editor = makeEditor('WriteLine(1);');
    const output = makeEditor('');
    let runCallback = null;
    context.homematic = (method, params, callback) => { runCallback = callback; };
    context.iseScriptCheck.check(editor, output, VARS, run);
    calls.pending[0].onComplete(reply);
    if (runReply) {
      // the script runs on the CCU until its reply
      assert.equal(context.iseScriptCheck.isBusy(editor), true);
      runCallback(...runReply);
    }
    assert.equal(context.iseScriptCheck.isBusy(editor), false, JSON.stringify(reply));
  }
});

test('both script dialogs disable their buttons while the script is busy', () => {
  const executor = fs.readFileSync(EXECUTOR, 'latin1');
  assert.match(executor, /this\.m_input\.onScriptBusy = this\.m_setBusy\.bind\(this\);/);
  const page = fs.readFileSync(WINDOW, 'latin1');
  for (const name of ['check', 'run', 'import']) {
    assert.match(page, new RegExp('class="[^"]*j_scriptBusy[^"]* j_' + name + '"'));
  }
  assert.match(executor, /\(isBusy && button\.hasClass\("j_scriptBusy"\)\) \|\| \(isLocked && button\.hasClass\("j_scriptCcu"\)\)/);
  // the error log can be opened while a script runs, but not while the window is locked
  assert.match(page, /class="scriptSmallButton scriptErrorLogButton j_scriptCcu j_errorLog"/);
  const editScript = fs.readFileSync(path.join(ROOT, 'rega', 'www', 'pages', 'msg', 'editScript.htm'), 'latin1');
  for (const action of ['CheckSyntax', 'RunScript', 'ImportScript']) {
    assert.match(editScript, new RegExp('class="[^"]*j_scriptBusy[^"]*" onclick="' + action + '\\(\\);"'));
  }
  assert.match(editScript, /editor_code\.onScriptBusy = function/);
  // the buttons of its own dialog, also when another dialog is open when it ends
  assert.match(editScript, /var busyButtons = jQuery\("#messagebox \.j_scriptBusy"\);\s*editor_code\.onScriptBusy = function\(isBusy\)\s*\{\s*busyButtons\.toggleClass\(/);
});

test('the tooltip is shortened without the repeated script', () => {
  const { context } = load();
  const max = context.iseScriptCheck.TOOLTIP_MAX_LENGTH;
  const text = context.iseScriptCheck.tooltipText('Error 1 at row 1 col 1 near ^' + 'x'.repeat(max * 2) + '^');
  assert.equal(text.length, max + 3);
  assert.ok(text.endsWith('...'));
});

test('an HTTP error is shown without marker', () => {
  const { context } = load();
  context.reply = { status: 500, responseText: 'Error 1 at row 1 col 1' };
  const editor = makeEditor('x;');
  const output = makeEditor('');
  context.iseScriptCheck.check(editor, output, VARS, true);
  assert.equal(output.code, 'lblError: HTTP 500');
  assert.equal(editor.error, null);
});

test('the help shows the keys and, in the script editor of a program, the placeholders', () => {
  const { context } = load();
  const shown = [];
  context.MessageBox = { show: (title, text, action, width, height) => shown.push({ title, text, width, height }) };
  context.iseScriptCheck.showHelp(false);
  context.iseScriptCheck.showHelp(true);
  assert.deepEqual(shown.map((s) => s.text), ['dialogScriptHelpKeys', 'dialogScriptHelpKeysdialogScriptHelpPlaceholders']);
  assert.equal(shown[0].title, 'HelpTitle');
  assert.ok(shown[1].height > shown[0].height);
  for (const lang of ['de', 'en']) {
    const file = fs.readFileSync(path.join(ROOT, 'www', 'webui', 'js', 'lang', lang, 'translate.lang.help.js'), 'latin1');
    for (const key of ['dialogScriptHelpKeys', 'dialogScriptHelpPlaceholders']) {
      assert.ok(file.includes(`"${key}" :`), `${lang}: ${key}`);
    }
  }
});

test('both script dialogs have a help image and the fields of the test values show their placeholder', () => {
  const executor = fs.readFileSync(EXECUTOR, 'latin1');
  assert.match(executor, /iseScriptCheck\.showHelp\(true\)/);
  const editor = fs.readFileSync(path.join(ROOT, 'rega', 'www', 'pages', 'msg', 'editScript.htm'), 'latin1');
  assert.match(editor, /onclick="iseScriptCheck\.showHelp\(true\);"/);
  for (const [field, placeholder, hint] of [['Text1', '$val$', 'Val'], ['Text2', '$this$', 'This'], ['Text3', '$src$', 'Src']]) {
    assert.ok(editor.includes(`$('${field}').placeholder = "${placeholder}";`), field);
    assert.ok(executor.includes(`["${field}", "${placeholder}", "dialogScriptEditHint${hint}"]`), field);
    assert.ok(editor.includes(`jQuery('#${field}').data('powertip', translateKey("dialogScriptEditHint${hint}"))`), field);
  }
});

// The methods of HMScriptExecutor on a stand-in for its window. The order of
// the calls is in log, present() is the callback of whenPresent().
function makeWindow() {
  const log = [];
  const input = makeEditor('WriteLine(1);');
  const context = {
    DIALOG_SIZE_STORAGE_PREFIX: '',
    Class: { create: (methods) => methods },
    homematic: { discardWaiting: () => log.push('discard') },
    iseScriptObjects: { forget: () => undefined },
    iseScriptCheck: {
      isBusy: () => false,
      cancelCheck: () => log.push('cancelCheck'),
      check: (editor, output, vars, run) => log.push([editor.code, vars.val, run]),
    },
  };
  vm.runInNewContext(fs.readFileSync(EXECUTOR, 'latin1') + '\nthis.methods = HMScriptExecutor;', context);
  const win = Object.assign(Object.create(context.methods), {
    m_input: input, m_output: makeEditor(''), val: '1',
    m_getVars: () => ({ val: win.val }),
    m_lockedHint: { toggle: () => undefined }, m_updateButtons: () => undefined, m_layout: () => undefined,
    m_liveLog: { setEnabled: (isEnabled) => log.push('liveLog ' + isEnabled) },
    m_sessionWatcher: { whenPresent: (callback) => { win.present = callback; } },
  });
  return { win, input, log };
}

test('"Skript testen" runs what was there when it was clicked, also if it waits for the WebUI', () => {
  const { win, input, log } = makeWindow();
  win.m_check(true);
  win.val = '2';
  win.present();
  assert.deepEqual(JSON.parse(JSON.stringify(log)), [['WriteLine(1);', '1', true]]);
  win.m_check(true);
  input.setValue('WriteLine(2);');
  win.present();
  assert.equal(log.length, 1, 'an edited script is not executed');
});

test('locking "Skript testen" discards waiting requests, then ends the live log before the check', () => {
  const { win, log } = makeWindow();
  win.m_setLocked(true);
  assert.deepEqual(log, ['discard', 'liveLog false', 'cancelCheck']);
  log.length = 0;
  win.m_setLocked(false);
  assert.deepEqual(log, ['liveLog true']);
});
