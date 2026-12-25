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
// the class j_noTranslate keeps translatePage() from changing them, which is
// checked by running setTextContent() of translate.js on a small fake DOM.
// Run with: node --test tests/webui/test-edit-script.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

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

test('the beginning of the script in the activity has the class j_noTranslate', () => {
  // the program editor translates its rules (translatePage('#prgrulecontent')),
  // see the test of translatePage() below
  const writes = SIDE.split('\n').filter((line) => line.includes('onclick="EditScript(') && line.includes('<b '));
  assert.equal(writes.length, 1);
  assert.match(writes[0], /<b class="CLASS02400 j_noTranslate" onclick="EditScript\(/);
});

// page of "Skript testen"
const WINDOW = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'scripteditor.htm'), 'latin1');

test('the script, its output and "Skript testen" have the class j_noTranslate', () => {
  // isNoTranslateNode() (translate.js) looks for the class above the text
  for (const id of ['scrinp', 'scrout']) {
    assert.match(SOURCE, new RegExp('<td [^>]*class="j_noTranslate">\\s*<textarea [^>]*id="' + id + '"'));
  }
  // "Skript testen"
  for (const id of ['code', 'output']) {
    assert.match(WINDOW, new RegExp('<td [^>]*class="j_noTranslate">\\s*<textarea [^>]*id="' + id + '"'));
  }
});

test('a message box translates only itself', () => {
  const source = fs.readFileSync(path.join(DIALOGS, 'messagebox.js'), 'latin1');
  assert.deepEqual(source.match(/translatePage\([^;]*;/g), ['translatePage(this.msgBox.m_layer);']);
});

// setTextContent() of translate.js (translatePage()) on a small fake DOM:
// elements with a class and text nodes, and the part of jQuery it uses.
const TRANSLATE = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'webui', 'js', 'lang', 'translate.js');

function element(className, ...children) {
  const elem = { nodeType: 1, className, parentNode: null, childNodes: [] };
  for (const child of children) {
    const node = (typeof child === 'string') ? { nodeType: 3, nodeValue: child } : child;
    node.parentNode = elem;
    elem.childNodes.push(node);
  }
  return elem;
}

function fakeJQuery(nodes) {
  const set = {
    find: () => {
      const found = [];
      const walk = (elem) => elem.childNodes.filter((n) => n.nodeType === 1).forEach((n) => { found.push(n); walk(n); });
      nodes.forEach(walk);
      return Object.assign(fakeJQuery(found), { prev: set });
    },
    contents: () => fakeJQuery(nodes.flatMap((elem) => elem.childNodes)),
    filter: (fn) => fakeJQuery(nodes.filter((node, index) => fn.call(node, index, node))),
    each: (fn) => { nodes.forEach((node, index) => fn.call(node, index, node)); return set; },
    parent: () => fakeJQuery(nodes.map((node) => node.parentNode)),
    // only text: the translations used here have no markup
    html: (value) => {
      if (value === undefined) {
        return nodes[0].childNodes.map((n) => n.nodeValue).join('');
      }
      assert.ok(!/[<&]/.test(value), 'markup in ' + value);
      nodes[0].childNodes = [{ nodeType: 3, nodeValue: value, parentNode: nodes[0] }];
      return set;
    },
    show: () => set,
  };
  set.addBack = () => fakeJQuery([...set.prev.nodes, ...nodes]);
  set.nodes = nodes;
  return set;
}

function translate(container) {
  const context = {
    unescape: globalThis.unescape,
    getLang: () => 'de',
    langJSON: { de: { lblError: 'Fehler', btnOk: 'OK', roomLiving: 'Wohnzimmer' } },
    jQuery: Object.assign((selector) => fakeJQuery((typeof selector === 'string') ? [] : [selector]),
      { each: (arr, fn) => arr.forEach((v, i) => fn(i, v)) }),
  };
  vm.runInNewContext(fs.readFileSync(TRANSLATE, 'utf8'), context);
  context.translatePage(container);
}

const text = (elem) => elem.childNodes.map((n) => (n.nodeType === 3) ? n.nodeValue : text(n)).join('');

// the class of the element ...markup... is written with
function classOf(source, markup) {
  const match = source.match(markup);
  assert.ok(match, 'not found: ' + markup);
  return match[1];
}

const SCRIPT = '  ! roomLiving ${lblError}\nWriteLine("${btnOk}");';

test('translatePage() changes no script in the editors and in the activity', () => {
  const classes = {
    // the beginning of the script in the activity (side.inc)
    activity: classOf(SIDE, /<b class="([^"]*)" onclick="EditScript\(/),
    // "Skript bearbeiten": the cells of the script and of its output
    scrinp: classOf(SOURCE, /<td [^>]*class="([^"]*)">\s*<textarea [^>]*id="scrinp"/),
    scrout: classOf(SOURCE, /<td [^>]*class="([^"]*)">\s*<textarea [^>]*id="scrout"/),
    // "Skript testen": the same
    code: classOf(WINDOW, /<td [^>]*class="([^"]*)">\s*<textarea [^>]*id="code"/),
    output: classOf(WINDOW, /<td [^>]*class="([^"]*)">\s*<textarea [^>]*id="output"/),
  };
  for (const [name, className] of Object.entries(classes)) {
    // the text as CodeMirror shows it: a line with a span per token
    const script = element(className, element('cm-line', '  ', element('tok', '! roomLiving ${lblError}')),
      element('cm-line', element('tok', 'WriteLine'), '(', element('tok', '"${btnOk}"'), ');'));
    const other = element('', '${btnOk}');
    const neighbour = element('', 'roomLiving');
    const container = element('', script, other, neighbour);
    translate(container);
    assert.equal(text(script), SCRIPT.replace('\n', ''), name);
    // the rest of the container is still translated
    assert.equal(text(other), 'OK', name);
    assert.equal(text(neighbour), 'Wohnzimmer', name);
  }
});

test('without j_noTranslate, translatePage() would change the script', () => {
  // (the fake DOM does what the WebUI did before) a second translation, e.g.
  // by another message box, puts the line with roomLiving into ${...}
  const script = element('CLASS02400', element('cm-line', '  ', element('tok', '! roomLiving ${lblError}')));
  const container = element('', script);
  translate(container);
  assert.equal(text(script), '  ! roomLiving Fehler');
  translate(container);
  assert.equal(text(script), '  ${! roomLiving Fehler}');
});
