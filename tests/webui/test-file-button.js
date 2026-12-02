#!/usr/bin/env node
// Tests for the markup of the file upload buttons, cgi_file_button in
// src/webui/www/tcl/extern/cgi.tcl (software, firmware update, certificate
// and backup dialogs). The file input is only hidden visually (absolutely
// positioned) so that it keeps the keyboard focus. Without a positioned
// wrapper it was placed relative to the dialog box, outside the scrolling part
// of the add-on dialog: with many add-ons it made the page longer and focusing
// it scrolled the whole page (OpenCCU/OpenCCU#4755).
// The Tcl proc is run with tclsh; the test is skipped without one.
// Run with: node --test tests/webui/test-file-button.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'tcl', 'extern', 'cgi.tcl');
const CSS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'css', 'x_style.css');
// Latin-1
const SOURCE = fs.readFileSync(FILE, 'latin1');

// Returns the text from startMarker up to and including the first closing
// after it.
function extract(startMarker, closing) {
  const start = SOURCE.indexOf(startMarker);
  assert.ok(start >= 0, startMarker + ' not found');
  const end = SOURCE.indexOf(closing, start);
  assert.ok(end > start, 'end of ' + startMarker + ' not found');
  return SOURCE.slice(start, end + closing.length);
}

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();

// Runs cgi_file_button and returns the markup it writes.
function render() {
  const script = [
    'set _cgi(formtype) 1',
    'set _cgi(form,enctype) multipart/form-data',
    'set out ""',
    'proc cgi_put {s} { global out; append out $s }',
    extract('proc _cgi_list_to_string {list} {', '\n}'),
    extract('proc cgi_file_button {name args} {', '\n}'),
    'cgi_file_button firmware_file size=30 maxlength=1000000',
    'puts -nonewline $out',
  ].join('\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'file-button-'));
  const scriptFile = path.join(dir, 'render.tcl');
  fs.writeFileSync(scriptFile, script);
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  // the script element is not part of the visible widget
  return result.stdout.replace(/<script>[\s\S]*<\/script>/, '');
}

test('the file input is inside a positioned wrapper with the label',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    const html = render();
    const match = html.match(/^<span class='file-upload' style='([^']*)'>(.*)<\/span>$/);
    assert.ok(match, html);
    assert.match(match[1], /(^|;)position:relative(;|$)/);
    assert.match(match[1], /(^|;)display:block(;|$)/);
    const inner = match[2];
    const label = inner.indexOf("<label class='file-label' for='file'>");
    const name = inner.indexOf("<p class='file-name'>");
    const input = inner.indexOf("<input type=file id='file' name=\"firmware_file\" size=30 maxlength=1000000/>");
    assert.ok(label === 0 && name > label && input > name, inner);
    assert.ok(inner.endsWith('/>'), inner);
  });

test('the file input stays only visually hidden and its label shows the focus', () => {
  // the keyboard access of OpenCCU/OpenCCU#4678 needs the input to follow
  // the file name and the label as sibling
  const css = fs.readFileSync(CSS, 'latin1');
  assert.match(css, /\.file-name \+ input\[type='file'\] \{[^}]*position: absolute;/);
  assert.doesNotMatch(css.match(/\.file-name \+ input\[type='file'\] \{[^}]*\}/)[0], /display:\s*none/);
  assert.match(css, /\.file-label:has\(~ input\[type='file'\]:focus-visible\) \.file-button/);
});
