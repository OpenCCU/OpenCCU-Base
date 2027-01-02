#!/usr/bin/env node
// Tests for channels whose interface no longer exists, e.g. after removing an
// addon or restoring a backup (OpenCCU/OpenCCU#4951):
// - ReGa code reads the name of the interface only from an existing object: a
//   runtime error ends the page, so that the other channels of a room are missing
// - the program editor shows a hint at the conditions and activities concerned
// (checked as text, ReGa does not run here)
// Run with: node --test tests/webui/test-missing-interface.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const ESP = path.join(WEBUI, 'rega', 'www', 'esp');
const CONTROL = path.join(WEBUI, 'rega', 'www', 'pages', 'tabs', 'control');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'latin1').replace(/\r\n/g, '\n');

const FUNCTIONS = read(ESP, 'functions.fn');
const functionBody = (name) => {
  const start = FUNCTIONS.indexOf('function ::' + name + '()');
  assert.notEqual(start, -1, 'no function ' + name);
  return FUNCTIONS.slice(start, FUNCTIONS.indexOf('\n}\n', start));
};
const HINT = functionBody('WriteMissingInterfaceHint');

test('the name of the interface is only read from an existing object', () => {
  const files = fs.readdirSync(path.join(ESP, 'controls')).filter((f) => f.endsWith('.fn')).map((f) => path.join(ESP, 'controls', f))
    .concat(fs.readdirSync(CONTROL).map((f) => path.join(CONTROL, f)), path.join(ESP, 'functions.fn'));
  let guarded = 0;
  for (const file of files) {
    for (const line of read(file).split('\n')) {
      if (!/\b_?oIface\.Name\(\)/.test(line) || line.trim().startsWith('!')) { continue; }
      assert.match(line, /^\s*if\( _?oIface \) \{ sInterface = _?oIface\.Name\(\); \}( else \{ Call\("[^"]+"\); \})?$/, path.basename(file));
      guarded++;
    }
  }
  assert.ok(guarded >= 27, 'guarded accesses: ' + guarded);
});

test('without the interface the parameters are hidden by the name in the data point', () => {
  const body = functionBody('conditionIsParameterVisible');
  const fallback = body.indexOf('string sInterface = oDP.Name().StrValueByIndex(".", 0);');
  assert.notEqual(fallback, -1);
  assert.ok(fallback < body.indexOf('if( _oIface )'));
});

test('without the interface the controls use its name in the data points', () => {
  const call = 'else { Call("/esp/functions.fn::getMissingInterfaceName()"); }';
  let controls = 0;
  for (const file of fs.readdirSync(path.join(ESP, 'controls')).filter((f) => f.endsWith('.fn'))) {
    for (const line of read(ESP, 'controls', file).split('\n').filter((l) => l.includes('sInterface = oIface.Name()'))) {
      assert.ok(line.endsWith(call), file);
      controls++;
    }
  }
  assert.ok(controls >= 23, 'controls: ' + controls);
  // the caller declares the channel for the function
  assert.ok(read(CONTROL, 'hdevichannels.htm').includes('object cObj = chn;\n          if( oIface ) { sInterface = oIface.Name(); } ' + call));
  assert.match(functionBody('getMissingInterfaceName'), /dom\.GetObject\( cObj\.DPs\(\)\.GetAt\(0\) \);\n  if\( oMissIfNameDP \) \{ sInterface = oMissIfNameDP\.Name\(\)\.StrValueByIndex\("\.", 0\); \}/);
});

test('conditions and activities with a channel show the hint', () => {
  for (const [file, type, channel] of [['sico.inc', 'iLVT', 'iCC'], ['side.inc', 'iP', 'iCH']]) {
    const text = read(ESP, file);
    const call = text.indexOf('if( ' + type + ' == ivtObjectId )\n  {\n    object oMissIfChn = dom.GetObject( ' + channel + ' );\n'
      + '    if( oMissIfChn ) { Call("/esp/functions.fn::WriteMissingInterfaceHint()"); }');
    assert.notEqual(call, -1, file);
    assert.ok(call < text.indexOf("Write( '<select class=\"SelectBox\""), file + ': hint before the entry');
  }
});

test('no hint for channels without an interface and in the print view', () => {
  assert.match(HINT, /if\( \(iMissIfId == ID_ERROR\) \|\| system\.IsVar\("ruleReadOnly"\) \) \{ bMissIf = false; \}/);
});

test('the name in the hint is HTML encoded and its texts exist in all languages', () => {
  assert.match(HINT, /#sMissIfLabel\.HtmlEncode\(\)#/);
  const keys = [...HINT.matchAll(/\$\{(\w+)\}/g)].map((m) => m[1]);
  assert.equal(keys.length, 5);
  for (const lang of ['de', 'en']) {
    const texts = read(WEBUI, 'www', 'webui', 'js', 'lang', lang, 'translate.lang.js');
    for (const key of keys) {
      assert.match(texts, new RegExp('^ *"' + key + '" : "[^"]+",$', 'm'), lang + ': ' + key);
    }
  }
});
