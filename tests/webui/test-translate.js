#!/usr/bin/env node
// Tests for translateString() and isNoTranslateNode() in
// src/webui/www/webui/js/lang/translate.js.
// translateString() replaces ${key} placeholders with their translation. The
// string can contain user texts like names, so only known keys may be
// %-decoded and a translation must be inserted literally.
// Run with: node --test tests/webui/test-translate.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'webui',
  'js', 'lang', 'translate.js');

function loadTranslate() {
  const context = {
    unescape: globalThis.unescape,
    getLang: () => 'de',
    conInfo: () => {},
    loadTextResource: () => {},
    HMIdentifier: { de: { x: 1 } },
    langJSON: { de: {
      lblX: 'Gr%FC%DFe', lblDollar: 'a $& b', lblY: 'Y',
      'HM-LC-Sw1-FM': 'Schaltaktor', 'OLIGO.smart.iq.HM': 'Dimmaktor',
      lblNested: '%24%7BlblY%7D',
    } },
    jQuery: { each: (arr, fn) => arr.forEach((v, i) => fn(i, v)) },
  };
  vm.runInNewContext(fs.readFileSync(SOURCE, 'utf8'), context);
  return context;
}

const T = loadTranslate();

test('translates and decodes known keys', () => {
  assert.equal(T.translateString('${lblX}!'), 'Grüße!');
});

test('leaves text around the placeholders unchanged', () => {
  assert.equal(T.translateString('${lblX} %3Cb%3E'), 'Grüße %3Cb%3E');
});

test('does not decode unknown keys', () => {
  assert.equal(T.translateString('${unknownKey}'), 'unknownKey');
  assert.equal(T.translateString('${%3Cimg/src=x/onerror=alert(1)%3E}'),
    '%3Cimg/src=x/onerror=alert(1)%3E');
  assert.equal(T.translateString('${%24%7BlblX%7D}%3Cb%3Ea'), '%24%7BlblX%7D%3Cb%3Ea');
});

test('inserts translations literally', () => {
  assert.equal(T.translateString('${lblDollar}'), 'a $& b');
});

test('returns strings without placeholders unchanged', () => {
  assert.equal(T.translateString('O\'Brien <b>&amp;</b> 100%'), 'O\'Brien <b>&amp;</b> 100%');
});

test('translates placeholders without whitespace in between on their own', () => {
  assert.equal(T.translateString('${lblX}<br/>${lblY}'), 'Grüße<br/>Y');
  assert.equal(T.translateString('${lblX};${lblY};'), 'Grüße;Y;');
  assert.equal(T.translateString('${lblY}${lblY}${lblX}'), 'YYGrüße');
  assert.equal(T.translateString('${lblX}<br/>${unknownKey}<br/>${lblY}'),
    'Grüße<br/>unknownKey<br/>Y');
});

test('translates keys with characters other than letters and digits', () => {
  assert.equal(T.translateString('${HM-LC-Sw1-FM},${OLIGO.smart.iq.HM}'),
    'Schaltaktor,Dimmaktor');
});

test('does not translate placeholders inside an inserted translation', () => {
  assert.equal(T.translateString('${lblNested} ${lblY}'), '${lblY} Y');
});

test('leaves placeholders with whitespace unchanged', () => {
  assert.equal(T.translateString('${lbl X}<br/>${lblY}'), '${lbl X}<br/>Y');
});

// Fake DOM nodes: a text node in a chain of elements with the given classes.
function textIn(...classes) {
  let parent = { nodeType: 9, parentNode: null };
  for (const className of classes) {
    parent = { nodeType: 1, className, parentNode: parent };
  }
  return { nodeType: 3, nodeValue: '${lblY}', parentNode: parent };
}

test('isNoTranslateNode() finds a j_noTranslate element above the node', () => {
  assert.equal(T.isNoTranslateNode(textIn('Rule j_translate', 'ProgramNoteText j_noTranslate')), true);
  assert.equal(T.isNoTranslateNode(textIn('j_noTranslate', 'CLASS02300', '')), true);
});

test('isNoTranslateNode() leaves other nodes to the translation', () => {
  assert.equal(T.isNoTranslateNode(textIn('Rule j_translate', 'ProgramNoteText')), false);
  assert.equal(T.isNoTranslateNode(textIn('j_noTranslateX', 'xj_noTranslate')), false);
  assert.equal(T.isNoTranslateNode(textIn()), false);
  assert.equal(T.isNoTranslateNode(null), false);
});

test('setTextContent() skips the text of j_noTranslate elements', () => {
  const source = fs.readFileSync(SOURCE, 'utf8');
  const body = source.slice(source.indexOf('function setTextContent('));
  assert.match(body, /return this\.nodeType === 3 && !isNoTranslateNode\(this\);/);
  // before the text is trimmed or its placeholders are looked for
  assert.ok(body.indexOf('isNoTranslateNode(this)') < body.indexOf('room[A-Z]'));
});

test('isNoProgramScript() excepts only the rules of the program editor', () => {
  // with the script editor open (#scrinp): its script is a j_noTranslate
  // element, other containers are translated as usual
  const context = { jQuery: () => ({ length: 1 }) };
  vm.runInNewContext(fs.readFileSync(SOURCE, 'utf8'), context);
  assert.equal(context.isNoProgramScript('#prgrulecontent'), false);
  assert.equal(context.isNoProgramScript('#messagebox'), true);
  assert.equal(context.isNoProgramScript(undefined), true);
});
