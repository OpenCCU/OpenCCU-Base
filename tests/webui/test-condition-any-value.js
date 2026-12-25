#!/usr/bin/env node
// Tests for the condition "any value" in the program editor of the WebUI,
// src/webui/rega/www/esp/sico.inc: the space between the name of the channel
// or system variable and the selection of the value, and
// src/webui/www_source/ise/js/iseConditionAnyValue.js: the name of the data
// point of "any value" in the program editor, the print view and the program
// list.
// Run with: node --test tests/webui/test-condition-any-value.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SICO = fs.readFileSync(
  path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'esp', 'sico.inc'), 'latin1')
  .replace(/\r\n/g, '\n')
  // (without the comment lines)
  .replace(/^\s*!.*\n/gm, '');

test('"when" / "not when" is left out for "any value" and brings its own spaces', () => {
  assert.match(SICO, /if \( \(bSysVarString\) \|\| \(\(!bSysVarGeneric\) && \(!bAnyValue\)\) \) \{/);
  assert.match(SICO, /Write\( '&nbsp;<select id="selectConditionNot'/);
  assert.match(SICO, /Write\( '<\/select> '\);/);
});

test('the selection of the value is separated from the name for "any value"', () => {
  assert.match(SICO, new RegExp(
    'if\\( \\(!bSysVarGeneric\\) && \\(!bSysVarString\\) \\)\\n\\s*\\{\\n' +
    '\\s*if\\( bAnyValue \\) \\{ Write\\( \'&nbsp;\' \\); \\}\\n' +
    '\\s*Write\\( \'<select id="selectConditionWhen\''));
});

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...file) => fs.readFileSync(path.join(WEBUI, ...file), 'latin1').replace(/\r\n/g, '\n');
const SOURCE = read('www_source', 'ise', 'js', 'iseConditionAnyValue.js');
const context = vm.createContext({});
context.window = context;
vm.runInContext(SOURCE, context);
const { name, optionName } = context.iseConditionAnyValue;

// options: [value, text], anyValue: value of the entry "any value"
function anyValueName(options, anyValue) {
  return optionName(options.map(([value, text]) => ({ value, text })), anyValue);
}

const CONTACT = [
  ['10:1', 'offen'], ['10:0', 'geschlossen'], ['10:[ANY]', 'bei jedem Wert'],
  ['11:0', 'Kein Fehler'], ['11:1', 'Sabotage'], ['11:[ANY]', 'bei jedem Wert'],
  ['1:1', 'Batterie leer'], ['1:0', 'Batterie OK'], ['1:[ANY]', 'bei jedem Wert'],
];

test('"any value" is named after the values, if their labels have no name', () => {
  assert.equal(anyValueName(CONTACT, '10:[ANY]'), 'offen / geschlossen');
  assert.equal(anyValueName(CONTACT, '11:[ANY]'), 'Kein Fehler / Sabotage');
  assert.equal(anyValueName(CONTACT, '1:[ANY]'), 'Batterie leer / Batterie OK');
});

test('"any value" takes the name of the data point from the labels', () => {
  const handle = [['10:0', 'Fensterzustand: verriegelt'], ['10:1', 'Fensterzustand: offen']];
  assert.equal(anyValueName([...handle, ...CONTACT.slice(3)], '10:[ANY]'), 'Fensterzustand');
  // (also as the only data point of the selection)
  assert.equal(anyValueName(handle, '10:[ANY]'), 'Fensterzustand');
});

test('"any value" needs no name in a selection with one data point only', () => {
  assert.equal(anyValueName(CONTACT.slice(0, 2), '10:[ANY]'), '');
});

test('the values in the name of "any value" are limited, special values left out', () => {
  const options = [['10:[SV]X', 'X'], ['10:0', 'a'], ['10:1', 'b'], ['10:2', 'c'], ['10:3', 'd'], ['11:1', 'e']];
  assert.equal(anyValueName(options, '10:[ANY]'), 'a / b / c / ...');
});

test('a condition of the program list is always named: it does not show the other data points', () => {
  assert.equal(name(['offen', 'geschlossen']), 'offen / geschlossen');
  assert.equal(name(['Fensterzustand: verriegelt', 'Fensterzustand: offen']), 'Fensterzustand');
  assert.equal(name(['Temperatur']), 'Temperatur');
  assert.equal(name([]), '');
});

test('the marker of a labeled "any value" is an attribute, which survives "innerHTML +="', () => {
  assert.match(SOURCE, /\|\| option\.attr\(LABELED\)\) \{ return; \}/);
  assert.match(SOURCE, /option\.attr\(LABELED, 'true'\);/);
  assert.doesNotMatch(SOURCE, /option\.data\(/);
});

test('each view labels "any value" after it was translated', () => {
  const views = ['rega', 'www', 'pages', 'tabs', 'admin', 'views'];
  const editor = read(...views, 'programs.htm');
  assert.match(editor, /translatePage\('#prgrulecontent'\);[\s\S]{0,100}iseConditionAnyValue\.labelOptions\('#prgrulecontent'\);/);
  assert.match(editor, /translatePage\('#ProgramTable'\);iseConditionAnyValue\.labelTexts\('#ProgramTable'\);/);
  assert.match(read(...views, 'programlist.htm'), /translatePage\("#ProgramListTable"\);\n\s*iseConditionAnyValue\.labelTexts\("#ProgramListTable"\);/);
  assert.match(read('www', 'webui', 'js', 'common', 'print.js'), /translatePage\(content\);\n\s*iseConditionAnyValue\.labelOptions\(content\);/);
  assert.match(read('www_source', 'jsfiles.txt'), /^ise\/js\/iseConditionAnyValue\.js$/m);
});

test('the program list writes the labels of the values of "any value" as hidden, encoded texts', () => {
  const fn = read('rega', 'www', 'esp', 'programs.fn');
  assert.match(fn, /if\( bAnyValue \)\n\s*\{\n\s*Call\( "\/esp\/programs\.fn::WriteConditionAnyValue\(\)" \);/);
  assert.match(fn, /<span class="conditionAnyValueLabel" style="display:none">'#sValue\.HtmlEncode\(\)#'<\/span>/);
});
