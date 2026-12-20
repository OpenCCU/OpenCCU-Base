#!/usr/bin/env node
// Keeps the number of synchronous XMLHttpRequests of the WebUI from growing.
// tests/webui/sync-xhr/scan.js counts, per source file below src/webui, the
// calls of homematic() without a callback and the requests of Prototype,
// jQuery and XMLHttpRequest that are sent synchronously;
// tests/webui/sync-xhr/baseline.json holds the accepted counts. A change that
// removes synchronous requests updates the baseline with
//   node tests/webui/sync-xhr/scan.js --update
// Run with: node --test tests/webui/test-sync-xhr.js
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const { KINDS, readBaseline, scan, scanText } = require('./sync-xhr/scan.js');

test('homematic() without a callback is counted as synchronous', () => {
  assert.equal(scanText('var x = homematic("CCU.getSerial");').homematic, 1);
  assert.equal(scanText('homematic("Interface.setMetadata", {"objectId": id, "value": f(a, b)});').homematic, 1);
  assert.equal(scanText('x = homematic ( "A.b", { "c": "d, e)" } ) ;').homematic, 1);
});

test('comments within the arguments are ignored', () => {
  assert.equal(scanText('homematic("CCU.getSerial", /* cached, no callback */ {});').homematic, 1);
  assert.equal(scanText('homematic("CCU.getSerial", {} // a, b\n);').homematic, 1);
  assert.equal(scanText('homematic("A.b", {"url": "http://ccu/a,b"});').homematic, 1);
  assert.equal(scanText('homematic("A.b", {}, /* callback */ done);').homematic, 0);
  assert.equal(scanText('homematic("CCU.getSerial", {},);').homematic, 1, 'trailing comma');
  assert.equal(scanText('// more than one homematic() calls\nvar a = 1;').homematic, 0, 'line comment');
  assert.equal(scanText('var a = 1; // homematic("A.b")\nhomematic("A.b");').homematic, 1);
  assert.equal(scanText('/* homematic("A.b");\n homematic("A.c"); */ homematic("A.d");').homematic, 1, 'block comment');
  assert.equal(scanText('var url = "http://ccu/"; homematic("A.b");').homematic, 1, 'a URL is no comment');
  assert.equal(scanText('var accept = "*/*"; homematic("A.b");').homematic, 1, 'a string is no comment');
  assert.equal(scanText('//*** counters ***\nhomematic("A.b");').homematic, 1, 'a line of stars is no block comment');
  assert.equal(scanText('const p = `//config`; homematic("A.b");').homematic, 1, 'a template literal is no comment');
  assert.equal(scanText('var a = "it\'s // here"; homematic("A.b");').homematic, 1, 'the other quote in a string');
  assert.equal(scanText('/* // note */ homematic("A.b");').homematic, 1, 'a line comment in a block comment');
  assert.equal(scanText('const special = /[/*]/; homematic("A.b");').homematic, 1, 'a regular expression is no comment');
  assert.equal(scanText('const plain = /x/; homematic("A.b"); /* homematic("A.c"); */').homematic, 1);
  assert.equal(scanText('foreach f [glob /tmp/*] {}\nputs "homematic(\\"A.b\\");"\n').homematic, 1, 'a Tcl wildcard is no comment');
  assert.equal(scanText('// asynchronous: false\n').prototype, 0);
  assert.equal(scanText('// xhr.open("GET", url, false);\n').xhr, 0);
  assert.equal(scanText('homematic("CCU.getSerial", {}, undefined);').homematic, 1, 'explicit undefined');
  assert.equal(scanText('xhr.open("GET", `/config/a,b`, false);').xhr, 1, 'comma in a template literal');
  assert.equal(scanText('xhr.open("GET", `/config/a,b`, true);').xhr, 0);
  assert.equal(scanText('xhr.open("GET", `/config/${encodeURIComponent(`a,b`)}`, false);').xhr, 1, 'a template in a template');
  assert.equal(scanText('xhr.open("GET", `/config/${encodeURIComponent(`a,b`)}`, true);').xhr, 0);
  assert.equal(scanText('homematic /* note */ ("CCU.getSerial");').homematic, 1, 'a comment between the tokens');
  assert.equal(scanText('homematic /* note */ ("CCU.getSerial", {}, done);').homematic, 0);
  assert.equal(scanText('xhr.open /* note */ ("GET", url, false);').xhr, 1);
  assert.equal(scanText('jQuery.ajax({url: url, async /* note */ : false});').jquery, 1);
  assert.equal(scanText('new Ajax.Request(url, {asynchronous: /* note */ false});').prototype, 1);
  assert.equal(scanText('jQuery.ajax({url: url, async /* note */ : true});').jquery, 0);
  const started = Date.now();
  assert.equal(scanText('homematic' + '/*x*/'.repeat(40) + ';').homematic, 0);
  assert.ok(Date.now() - started < 500, 'a row of comments does not stall the scanner');
  const startedSpaces = Date.now();
  assert.equal(scanText('const rpc = homematic' + ' '.repeat(200) + ';').homematic, 0);
  assert.ok(Date.now() - startedSpaces < 500, 'a row of spaces does not stall the scanner');
  assert.equal(scanText('xhr.open("GET", url.replace(/`/g, ""), false);').xhr, 1, 'backtick in a regular expression');
  assert.equal(scanText('xhr.open("GET", url.replace(/[,/]/g, ""), false);').xhr, 1, 'comma in a regular expression');
  assert.equal(scanText('xhr.open("GET", base + a / 2 + "," + b / 2, false);').xhr, 1, 'a division is no regular expression');
});

test('homematic() with a callback is not counted', () => {
  assert.equal(scanText('homematic("CCU.getSerial", {}, function(serial) { use(serial); });').homematic, 0);
  assert.equal(scanText('homematic("A.b", {"c": [1, 2]}, callback);').homematic, 0);
});

test('the definition and other functions are not counted', () => {
  assert.equal(scanText('homematic = function(method, params) { };').homematic, 0);
  assert.equal(scanText('this.homematic("A.b"); isHomematic("A.b"); x.homematic ("A.b");').homematic, 0);
});

test('calls written by Tcl with escaped quotes are counted', () => {
  assert.equal(scanText('puts "var v = homematic(\\"Interface.getMetadata\\", {\\"objectId\\": 1});"').homematic, 1);
  assert.equal(scanText('puts "homematic(\\"A.b\\", {}, function(r) {});"').homematic, 0);
});

test('synchronous requests of Prototype, jQuery and XMLHttpRequest are counted', () => {
  const counts = scanText([
    'new Ajax.Request(url, { asynchronous: false });',
    'new Ajax.Updater("id", url, {asynchronous:false, evalScripts: true});',
    'new Ajax.Request(url, { asynchronous: true });',
    'jQuery.ajax({ url: url, async: false });',
    'jQuery.ajax({ url: url, async: true });',
    'xhr.open("POST", url, false);',
    'xhr.open(method, url, true);',
    'window.open(url, "name");',
    'xhr.open("GET", "/config/" + name.toLowerCase(), false);',
    'xhr.open("GET", "/config/" + name.toLowerCase(), true);',
    'xhr.open("GET", url + (flag ? "a" : "b"));',
  ].join('\n'));
  assert.deepEqual(counts, { homematic: 0, prototype: 2, jquery: 1, xhr: 2 });
});

test('no source file sends more synchronous requests than the baseline', () => {
  const baseline = readBaseline();
  const current = scan();
  const more = [];
  for (const [name, counts] of Object.entries(current)) {
    for (const kind of KINDS) {
      const before = (baseline[name] || {})[kind] || 0;
      const now = counts[kind] || 0;
      if (now > before) { more.push(`${name}: ${kind} ${before} -> ${now}`); }
    }
  }
  assert.deepEqual(more, [],
    'new synchronous requests; use a callback (homematic(method, params, callback)) ' +
    'or an asynchronous request instead');
});

test('the baseline holds no more synchronous requests than the sources', () => {
  const baseline = readBaseline();
  const current = scan();
  const fewer = [];
  for (const [name, counts] of Object.entries(baseline)) {
    for (const kind of KINDS) {
      const before = counts[kind] || 0;
      const now = (current[name] || {})[kind] || 0;
      if (now < before) { fewer.push(`${name}: ${kind} ${before} -> ${now}`); }
    }
  }
  assert.deepEqual(fewer, [],
    'synchronous requests were removed; run "node tests/webui/sync-xhr/scan.js --update"');
});
