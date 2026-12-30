#!/usr/bin/env node
// Tests that the dialogs of the WebUI fit together after unused ones were
// removed (OpenCCU/OpenCCU#4798):
// - every ID_... in a case of iseMessageBox.js is defined in functions.js and
//   every ID_... a dialog is opened with has such a case
// - every page iseMessageBox.js loads exists in src/webui/rega/www
// - every file of jsfiles.txt exists
// Run with: node --test tests/webui/test-dialog-pages.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const WEBUI_DIR = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE_DIR = path.join(WEBUI_DIR, 'www_source');
const REGA_DIR = path.join(WEBUI_DIR, 'rega', 'www');

const read = (...name) => fs.readFileSync(path.join(...name), 'latin1');
const all = (text, regexp) => new Set([...text.matchAll(regexp)].map((match) => match[1]));

const messageBox = read(SOURCE_DIR, 'ise', 'js', 'iseMessageBox.js');
const constants = all(read(SOURCE_DIR, 'ise', 'js', 'functions.js'), /^(ID_\w+)\s*=/gm);
const cases = all(messageBox, /\bcase\s+(ID_\w+)\s*:/g);

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) { return entry.name === 'extern' ? [] : sources(name); }
    return /\.(js|htm|fn|cgi|tcl|inc|jst|ftl)$/.test(entry.name) ? [name] : [];
  });
}

test('every dialog ID with a case is defined', () => {
  assert.ok(cases.size > 10);
  assert.deepEqual([...cases].filter((id) => !constants.has(id)), []);
});

test('every dialog that is opened has a case', () => {
  const opened = new Set();
  for (const file of [SOURCE_DIR, path.join(WEBUI_DIR, 'www'), REGA_DIR].flatMap(sources)) {
    for (const id of all(read(file), /(?:\bCreatePopup2?|\bnew\s+iseMessageBox)\s*\(\s*(ID_\w+)/g)) { opened.add(id); }
  }
  assert.ok(opened.size > 10);
  assert.deepEqual([...opened].filter((id) => !cases.has(id)), []);
});

test('every page of a dialog exists', () => {
  const pages = all(messageBox, /setFile\(\s*"([^"]+)"/g);
  assert.ok(pages.size > 10);
  assert.deepEqual([...pages].filter((page) => !fs.existsSync(path.join(REGA_DIR, page))), []);
});

// written by the build (create_webui_js.tcl)
const GENERATED = ['devdescr.js', 'resource.js', 'st_values.js'];

test('every file of jsfiles.txt exists', () => {
  const files = read(SOURCE_DIR, 'jsfiles.txt').split(/\r?\n/).map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !GENERATED.includes(line));
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter((file) => !fs.existsSync(path.join(SOURCE_DIR, file))), []);
});
