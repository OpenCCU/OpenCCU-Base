#!/usr/bin/env node
// Tests for the script editor of programs,
// src/webui/rega/www/pages/msg/editScript.htm. ReGaHss writes the stored
// script into the textarea the editor (CodeMirror) is created from. The
// content of a textarea is HTML text: without encoding, the browser decoded
// character references such as &deg; or &amp; when the editor opened, so
// saving stored the decoded script (OpenCCU/OpenCCU#528), and a script with
// "</textarea>" ended the textarea early. The script has to be written with
// HtmlEncode(), which encodes & < > " ' (and not with
// HtmlEncodeKeepEntities(), which keeps &deg; as it is). The same holds for
// the beginning of the script shown in the activity of a program, from which
// the editor is opened (src/webui/rega/www/esp/side.inc). Both are user text:
// the class j_noTranslate keeps translatePage() from changing them.
// Run with: node --test tests/webui/test-edit-script.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'msg', 'editScript.htm');
const SOURCE = fs.readFileSync(FILE, 'latin1');
const DIALOGS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js', 'dialog');
const SIDE = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'esp', 'side.inc'), 'latin1');

// the content of the script textarea
function textareaContent() {
  const match = SOURCE.match(/<textarea name="scrinp" id="scrinp">([\s\S]*?)<\/textarea>/);
  assert.ok(match, 'script textarea not found');
  return match[1];
}

test('the script is written HTML encoded into the textarea', () => {
  const content = textareaContent();
  const writes = [...content.matchAll(/Write\(\s*([^;]*?)\s*\);/g)].map((match) => match[1]);
  assert.deepEqual(writes, ['oTmp.DestinationValue().ToString().HtmlEncode()']);
});

test('nothing else is written into the textarea', () => {
  // only the ReGa code that writes the script, no markup or text
  const content = textareaContent();
  assert.match(content, /^<%[\s\S]*%>$/);
  assert.equal(content.split('<%').length, 2);
});

test('the beginning of the script in the activity of a program is HTML encoded', () => {
  const writes = SIDE.split('\n').filter((line) => line.includes('onclick="EditScript(') && line.includes('<b '));
  assert.equal(writes.length, 1);
  // (shortened before it is encoded, so that no character reference is cut)
  assert.match(writes[0], /'#sScript\.HtmlEncode\(\)#'<\/b>/);
  const block = SIDE.slice(SIDE.lastIndexOf('string sScript', SIDE.indexOf(writes[0])), SIDE.indexOf(writes[0]));
  assert.match(block, /string sScript = iV\.Substr\(0,60\);/);
});

test('translatePage() leaves the beginning of the script in the activity as it is', () => {
  // the program editor translates its rules (translatePage('#prgrulecontent'))
  const writes = SIDE.split('\n').filter((line) => line.includes('onclick="EditScript(') && line.includes('<b '));
  assert.equal(writes.length, 1);
  assert.match(writes[0], /<b class="CLASS02400 j_noTranslate" onclick="EditScript\(/);
});

test('translatePage() leaves the script and its output as they are', () => {
  // isNoTranslateNode() (translate.js) looks for the class above the text
  for (const id of ['scrinp', 'scrout']) {
    assert.match(SOURCE, new RegExp('<td [^>]*class="j_noTranslate">\\s*<textarea [^>]*id="' + id + '"'));
  }
  // "Skript testen"
  const dialog = fs.readFileSync(path.join(DIALOGS, 'hmscriptexecutor.js'), 'latin1');
  assert.match(dialog, /this\.m_layer\.className = "DialogLayer j_noTranslate";/);
});

test('a message box translates only itself', () => {
  const source = fs.readFileSync(path.join(DIALOGS, 'messagebox.js'), 'latin1');
  assert.deepEqual(source.match(/translatePage\([^;]*;/g), ['translatePage(this.msgBox.m_layer);']);
});
