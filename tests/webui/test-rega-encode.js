#!/usr/bin/env node
// Tests for ReGa.encode() in src/webui/www_source/ise/js/rega.js, which
// wraps the requests of the WebUI to ReGa (system variables, programs,
// scripts, ...). It used escape(), which writes characters beyond
// ISO-8859-1 as %uXXXX; ReGa decodes only %XX (ise_string::uriDecode), so
// e.g. a "€" in the name or unit of a system variable was stored as
// "%u20AC" (OpenCCU/OpenCCU#233). Such characters are replaced by "?".
// The tests decode the request like ReGa does.
// Run with: node --test tests/webui/test-rega-encode.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source',
  'ise', 'js', 'rega.js');

const context = { escape: globalThis.escape };
vm.runInNewContext(fs.readFileSync(SOURCE, 'latin1'), context);
const { ReGa } = context;

// The text ReGa gets: the content of the wrapper with %XX decoded to the
// bytes of ISO-8859-1 (anything else, e.g. %u20AC, is kept as it is).
function regaDecode(request) {
  const match = request.match(/^<prototypejs><!\[CDATA\[(.*)\]\]><\/prototypejs>$/s);
  assert.ok(match, request);
  assert.ok(!match[1].includes(']'), 'a "]" ends the request for ReGa');
  return match[1].replace(/%([0-9A-Fa-f]{2})/g, (m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

test('texts of ISO-8859-1 reach ReGa unchanged, as with escape()', () => {
  const texts = [
    'Küche Süd',
    'ÄÖÜäöüß°²³µ§©®±½',
    '&para; &amp; <b> "quoted" \'single\' ]]> \\ % + @ * / ;',
    "string s = 'line\r\nnext\ttab';",
    Array.from({ length: 256 }, (v, i) => String.fromCharCode(i)).join(''),
  ];
  for (const text of texts) {
    const request = ReGa.encode(text);
    assert.equal(request, '<prototypejs><![CDATA[' + escape(text) + ']]></prototypejs>');
    assert.equal(regaDecode(request), text);
  }
});

test('characters beyond ISO-8859-1 are replaced by "?"', () => {
  for (const [text, expected] of [
    ['Preis 0,30 €/kWh', 'Preis 0,30 ?/kWh'],
    ['„Zitat“ – Gedankenstrich…', '?Zitat? ? Gedankenstrich?'],
    ['Ω Ж 中', '? ? ?'],
    // a character outside the BMP (surrogate pair) is one character
    ['Licht 💡 an', 'Licht ? an'],
    ['💡💡', '??'],
  ]) {
    const request = ReGa.encode(text);
    assert.ok(!/%u/i.test(request), request);
    assert.equal(regaDecode(request), expected);
  }
});

test('a lone surrogate is replaced as well', () => {
  assert.equal(regaDecode(ReGa.encode('a\uD83Db\uDCA1c')), 'a?b?c');
});

test('the value is converted to a string', () => {
  assert.equal(regaDecode(ReGa.encode(42)), '42');
});
