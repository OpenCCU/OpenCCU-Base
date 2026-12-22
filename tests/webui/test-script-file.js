#!/usr/bin/env node
// Tests for the import and export of a script as a file in the script dialogs
// ("Skript testen" and the script editor of a program),
// src/webui/www_source/ise/js/iseScriptFile.js: only a text of limited size
// may replace the script of the editor, in the usual encodings, and the name
// of the exported file comes from the program or the last imported file.
// The editor is a stand-in for the CodeMirror 6 adapter.
// Run with: node --test tests/webui/test-script-file.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..', 'src', 'webui');
const ISE = path.join(ROOT, 'www_source', 'ise', 'js');
const EDITSCRIPT = path.join(ROOT, 'rega', 'www', 'pages', 'msg', 'editScript.htm');
const SCRIPT = '! ^x^ \'y\' "z" \\ & < > \u00e4\u00f6\u00fc\u00df\nWriteLine("a");\n';

function makeEditor(code) {
  const editor = {
    code,
    generation: 0,
    errorCleared: false,
    view: { dom: {} },
    getValue: () => editor.code,
    setValue: (value) => { editor.code = value; ++editor.generation; },
    changeGeneration: () => editor.generation,
    clearError: () => { editor.errorCleared = true; },
    focus: () => undefined,
  };
  return editor;
}

// Loads iseScriptFile.js with stand-ins for the browser and the WebUI. answer:
// the button of the question before a changed script is replaced.
function load(answer) {
  const calls = { messages: [], questions: 0, download: null };
  const state = { open: true };
  const MessageBox = { show: (title, text) => { calls.messages.push(text); } };
  function YesNoDialog(title, content, callback) { ++calls.questions; callback(answer); }
  YesNoDialog.RESULT_NO = 0;
  YesNoDialog.RESULT_YES = 1;
  class FileReader {
    readAsArrayBuffer(file) {
      if (file.broken) {
        if (state.pendingErrors && state.pending) { state.pending.push(() => this.onerror()); } else { this.onerror(); }
        return;
      }
      this.result = file.data.buffer.slice(file.data.byteOffset, file.data.byteOffset + file.data.length);
      // with state.pending, the test finishes the reading
      if (state.pending) { state.pending.push(() => this.onload()); } else { this.onload(); }
    }
  }
  const context = {
    MessageBox, YesNoDialog, FileReader, TextDecoder, Uint8Array,
    Blob: class { constructor(parts, options) { this.text = parts.join(''); this.type = options.type; } },
    URL: { createObjectURL: (blob) => { calls.blob = blob; return 'blob:1'; }, revokeObjectURL: () => undefined },
    setTimeout: () => undefined,
    translateKey: (key) => (key === 'dialogScriptFileTooLarge' ? key + ' %s' : key),
    document: {
      createElement: () => ({ style: {}, click() { calls.download = this.download; } }),
      body: { appendChild: () => undefined, removeChild: () => undefined, contains: () => state.open },
    },
  };
  vm.createContext(context);
  for (const file of ['iseScriptCheck.js', 'iseScriptFile.js']) {
    vm.runInContext(fs.readFileSync(path.join(ISE, file), 'latin1'), context, { filename: file });
  }
  return { file: context.iseScriptFile, calls, state };
}

function makeFile(data, name) {
  const bytes = Buffer.from(data);
  return { name: name || 'a.hm', size: bytes.length, data: bytes };
}

test('texts are read in the usual encodings', () => {
  const { file } = load();
  const utf16be = Buffer.from('\ufeff' + SCRIPT, 'utf16le').swap16();
  for (const data of [Buffer.from(SCRIPT), Buffer.from('\ufeff' + SCRIPT), Buffer.from(SCRIPT, 'latin1'),
    Buffer.from('\ufeff' + SCRIPT, 'utf16le'), utf16be]) {
    assert.equal(file.decode(new Uint8Array(data)).text, SCRIPT);
  }
  // the euro sign of Windows-1252
  assert.equal(file.decode(new Uint8Array([0x61, 0x80])).text, 'a\u20ac');
  assert.equal(file.decode(new Uint8Array(Buffer.from('a\tb\r\nc\fd'))).text, 'a\tb\r\nc\fd');
});

test('binary and empty files are rejected', () => {
  const { file } = load();
  const png = fs.readFileSync(path.join(ROOT, 'www', 'ise', 'img', 'help.png'));
  for (const data of [png, [0x61, 0x00], [0x61, 0x07], [0x61, 0x81], [0xff, 0xfe, 0x61], Buffer.from('ab', 'utf16le')]) {
    assert.equal(file.decode(new Uint8Array(data)).error, 'dialogScriptFileNoText');
  }
  for (const data of ['', ' \r\n\t', '\ufeff']) {
    assert.equal(file.decode(new Uint8Array(Buffer.from(data))).error, 'dialogScriptFileEmpty');
  }
});

test('a file up to the size limit replaces the script', () => {
  const { file, calls } = load();
  const editor = makeEditor('old');
  const limit = file.MAX_SIZE_KB * 1024;

  file.readFile(editor, makeFile('a'.repeat(limit + 1)));
  assert.equal(editor.code, 'old');
  assert.deepEqual(calls.messages, ['dialogScriptFileTooLarge 512']);

  file.readFile(editor, makeFile('a'.repeat(limit)));
  assert.equal(editor.code.length, limit);
  assert.equal(calls.messages.length, 1);
  assert.equal(calls.questions, 0);
});

test('a file that cannot be imported leaves the script', () => {
  const { file, calls } = load();
  const editor = makeEditor('old');
  file.readFile(editor, makeFile([0]));
  file.readFile(editor, makeFile(''));
  file.readFile(editor, { name: 'a', size: 1, broken: true });
  assert.equal(editor.code, 'old');
  assert.deepEqual(calls.messages, ['dialogScriptFileNoText', 'dialogScriptFileEmpty', 'dialogScriptFileReadError']);
});

test('only a changed script asks before it is replaced', () => {
  for (const [answer, expected] of [[0, 'changed'], [1, 'new']]) {
    const { file, calls } = load(answer);
    const editor = makeEditor('old');
    editor.setValue('changed');
    file.readFile(editor, makeFile('new'));
    assert.equal(calls.questions, 1);
    assert.equal(editor.code, expected);
  }
  const { file, calls } = load(0);
  const editor = makeEditor('old');
  file.readFile(editor, makeFile('first'));
  file.readFile(editor, makeFile('second'));
  assert.equal(calls.questions, 0);
  // the user can cancel the export in the browser, so it does not count
  editor.setValue('changed');
  file.save(editor);
  file.readFile(editor, makeFile('third'));
  assert.equal(calls.questions, 1);
  assert.equal(editor.code, 'changed');
});

test('only the file chosen last is imported', () => {
  const { file, calls, state } = load();
  const editor = makeEditor('old');
  state.pending = [];
  file.readFile(editor, makeFile('first'));
  file.readFile(editor, makeFile('second'));
  state.pending.reverse().forEach((read) => read());
  assert.equal(editor.code, 'second');
  assert.equal(calls.questions, 0);
});

test('a read error is reported only for the file chosen last while the dialog is open', () => {
  const { file, calls, state } = load();
  const editor = makeEditor('old');
  state.pending = [];
  const broken = { name: 'a', size: 1, broken: true };
  state.pendingErrors = true;
  file.readFile(editor, broken);
  file.readFile(editor, makeFile('new'));
  state.pending.forEach((read) => read());
  assert.deepEqual(calls.messages, []);
  assert.equal(editor.code, 'new');

  state.pending = [];
  file.readFile(editor, broken);
  state.open = false;
  state.pending.forEach((read) => read());
  assert.deepEqual(calls.messages, []);

  state.pending = [];
  state.open = true;
  file.readFile(editor, broken);
  state.pending.forEach((read) => read());
  assert.deepEqual(calls.messages, ['dialogScriptFileReadError']);
});

test('an import discards a running check and the marked error', () => {
  const { file } = load();
  const editor = makeEditor('old');
  editor.m_scriptCheckRequest = 3;
  file.readFile(editor, makeFile('new'));
  assert.equal(editor.m_scriptCheckRequest, 4);
  assert.ok(editor.errorCleared);
});

test('no import while a check or execution runs, and none of them while the file is read', () => {
  const { file, calls, state } = load();
  const editor = makeEditor('old');
  const states = [];
  editor.onScriptBusy = (isBusy) => states.push(isBusy);
  editor.m_scriptBusy = true;
  calls.download = null;
  file.load(editor);
  assert.equal(editor.m_scriptFileInput, undefined);
  editor.m_scriptBusy = false;

  state.pending = [];
  file.readFile(editor, makeFile('new'));
  assert.deepEqual(states, [true]);
  state.pending.forEach((read) => read());
  assert.deepEqual(states, [true, false]);
  assert.equal(editor.code, 'new');
});

test('nothing happens when the dialog was closed meanwhile', () => {
  const { file, calls, state } = load();
  const editor = makeEditor('old');
  state.open = false;
  file.readFile(editor, makeFile([0]));
  file.readFile(editor, makeFile('new'));
  assert.equal(editor.code, 'old');
  assert.deepEqual(calls.messages, []);
});

test('the export writes the script and names the file', () => {
  const { file, calls } = load();
  const editor = makeEditor(SCRIPT);
  file.save(editor);
  assert.equal(calls.download, 'skript.hm');
  assert.equal(calls.blob.text, '\ufeff' + SCRIPT);
  // the import reads the exported file as it was
  assert.equal(file.decode(new Uint8Array(Buffer.from(calls.blob.text))).text, SCRIPT);
  assert.equal(calls.blob.type, 'application/octet-stream');

  file.readFile(editor, makeFile('new', 'My script.v2.txt'));
  file.save(editor);
  assert.equal(calls.download, 'My script.v2.hm');
  file.save(editor, 'Program');
  assert.equal(calls.download, 'Program.hm');
});

test('any name gives a valid file name', () => {
  const { file } = load();
  assert.equal(file.getFileName('K\u00fcche 1.5'), 'K\u00fcche 1.5.hm');
  assert.equal(file.getFileName('a\\b/c:d*e?f"g<h>i|j\nk'), 'a_b_c_d_e_f_g_h_i_j_k.hm');
  assert.equal(file.getFileName(' name. . '), 'name.hm');
  assert.equal(file.getFileName('con'), '_con.hm');
  assert.equal(file.getFileName('LPT1.x'), '_LPT1.x.hm');
  assert.equal(file.getFileName('console'), 'console.hm');
  for (const name of [undefined, '', ' ', '...']) {
    assert.equal(file.getFileName(name), 'skript.hm');
  }
});

test('the texts exist in all languages', () => {
  const used = new Set();
  for (const file of [path.join(ISE, 'iseScriptFile.js'), EDITSCRIPT,
    path.join(ROOT, 'www_source', 'webui', 'js', 'dialog', 'hmscriptexecutor.js')]) {
    for (const key of fs.readFileSync(file, 'latin1').match(/dialogScriptFile\w+/g)) { used.add(key); }
  }
  for (const suffix of ['Short', 'Letter']) {
    used.add('dialogScriptFileBtnImport' + suffix).add('dialogScriptFileBtnExport' + suffix);
  }
  for (const lang of ['de', 'en']) {
    const texts = fs.readFileSync(path.join(ROOT, 'www', 'webui', 'js', 'lang', lang, 'translate.lang.extension.js'), 'latin1');
    for (const key of used) { assert.ok(texts.includes(`"${key}" :`), `${lang}: ${key}`); }
  }
});
