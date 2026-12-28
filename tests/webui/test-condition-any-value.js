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

test('the CCU names a system variable of a channel and marks "any value" of a system variable as labeled', () => {
  const fn = read('rega', 'www', 'esp', 'programs.fn');
  assert.match(fn, /\(!oLV\.IsTypeOf\( OT_HSSDP \)\) \)\n\s*\{\n\s*sRet = sRet#oLV\.Name\(\)\.HtmlEncode\(\)#': ';/);
  assert.match(read('rega', 'www', 'esp', 'sico.inc'), /#oLV\.ID\(\)#':\[ANY\]" data-any-value-labeled="true"'/);
});

// A minimal jQuery for the calls of labelOptions() and labelTexts().
function element({ text = '', value, attrs = {}, className, children = [] }) {
  const elem = { value, attrs, className, children, own: text };
  elem.text = () => elem.children.map((child) => child.text()).join('') + elem.own;
  children.forEach((child) => { child.parent = elem; });
  return elem;
}

function fakeJQuery(selectors) {
  const wrap = (elems) => ({
    length: elems.length,
    each(fn) { elems.forEach((elem) => fn.call(elem)); return this; },
    map(fn) { const result = elems.map((elem) => fn.call(elem)); return { get: () => result }; },
    find: (selector) => wrap(selectors[selector] || []),
    children: (selector) => wrap(elems[0].children.filter((child) => '.' + child.className === selector)),
    siblings: () => wrap(elems[0].parent.children.filter((child) => child !== elems[0])),
    remove() { elems.forEach((elem) => { elem.parent.children = elem.parent.children.filter((c) => c !== elem); }); },
    val: () => elems[0].value,
    attr(name, value) {
      if (value === undefined) { return elems[0].attrs[name]; }
      elems[0].attrs[name] = value;
    },
    text(value) {
      if (value === undefined) { return elems.map((elem) => elem.text()).join(''); }
      elems[0].children = [];
      elems[0].own = value;
    },
  });
  return (target) => wrap(typeof target === 'string' ? [element({})] : [target]);
}

function withJQuery(selectors) {
  const page = vm.createContext({ jQuery: fakeJQuery(selectors) });
  page.window = page;
  vm.runInContext(SOURCE, page);
  return page.iseConditionAnyValue;
}

test('labelOptions() labels each "any value" once and leaves marked options alone', () => {
  const options = CONTACT.map(([value, text]) => element({ value, text }));
  element({ children: options });
  const variable = [
    element({ value: '20:0', text: 'Status: aus' }),
    element({ value: '20:[ANY]', text: 'bei jedem Wert', attrs: { 'data-any-value-labeled': 'true' } }),
  ];
  element({ children: variable });
  const labels = withJQuery({ "select[name='selectConditionWhen'] option": [...options, ...variable] });
  labels.labelOptions('#x');
  labels.labelOptions('#x');
  assert.deepEqual(options.filter((o) => o.value.endsWith('[ANY]')).map((o) => o.text()), [
    'offen / geschlossen: bei jedem Wert',
    'Kein Fehler / Sabotage: bei jedem Wert',
    'Batterie leer / Batterie OK: bei jedem Wert',
  ]);
  assert.equal(options[0].text(), 'offen');
  assert.equal(variable[1].text(), 'bei jedem Wert');
});

test('labelTexts() replaces the hidden labels by the name once', () => {
  const label = (text) => element({ text, className: 'conditionAnyValueLabel' });
  const device = element({ text: 'bei jedem Wert', children: [label('geschlossen'), label('offen')] });
  const variable = element({ text: 'Zone 1: Alarm: bei jedem Wert' });
  const labels = withJQuery({ '.conditionAnyValue': [device, variable] });
  labels.labelTexts('#x');
  labels.labelTexts('#x');
  assert.equal(device.text(), 'geschlossen / offen: bei jedem Wert');
  assert.equal(device.children.length, 0);
  assert.equal(variable.text(), 'Zone 1: Alarm: bei jedem Wert');
});
