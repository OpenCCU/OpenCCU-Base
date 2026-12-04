#!/usr/bin/env node
// Tests for the dialog that sets the value of an activity of a program,
// src/webui/rega/www/pages/msg/insertValue.htm. The dialog showed a list of
// percent values preset with 0 for every number, also for the on time of a
// switch or a dimmer in seconds, and after choosing another kind of value
// and the value again, a text field with the minimum of the data point;
// a value set before was not shown, so confirming the dialog overwrote it
// with 0 (OpenCCU/OpenCCU#2287). The editor is now created by the script of
// the dialog, the same when the dialog opens and after another kind was
// chosen, and preset with the value of the activity.
// The script of the dialog is run with the output of ReGaHss filled in and
// a minimal jQuery.
// Run with: node --test tests/webui/test-insert-value.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'msg', 'insertValue.htm');
const SOURCE = fs.readFileSync(FILE, 'latin1').replace(/\r\n/g, '\n');

// the part of the script between two markers
function between(start, end) {
  const from = SOURCE.indexOf(start);
  assert.ok(from !== -1, start + ' not found');
  const to = SOURCE.indexOf(end, from);
  assert.ok(to !== -1, end + ' not found');
  return SOURCE.slice(from, to);
}

// the presetting of the value and the editor of a value
const PRESET = between('  var isString = ', 'convertValue = function');
const EDITOR = between('  loadInsertEdit = function()', '  loadChannelEdit = function()');

// A minimal jQuery: creates elements from HTML with attributes in single
// quotes, finds #tdEdit, and has the methods the editor uses (the value of a
// select is null if no option has the value, as with jQuery 3).
function makeJQuery(tdEdit) {
  const wrap = (element) => ({
    element,
    empty() { element.children = []; return this; },
    append(child) {
      const node = typeof child == 'string' ? { tag: '#text', text: child, children: [] } : child.element;
      if (element.tag == 'select' && element.value === undefined && node.tag == 'option') element.value = node.attrs.value;
      element.children.push(node);
      return this;
    },
    val(value) {
      if (arguments.length == 0) return element.tag == 'option' ? element.attrs.value : element.value;
      if (element.tag == 'option') {
        element.attrs.value = value;
      } else if (element.tag == 'select') {
        element.value = element.children.some((option) => option.attrs.value === value) ? value : null;
      } else {
        element.value = value;
      }
      return this;
    },
    text(text) { element.text = text; return this; },
    html(html) { element.html = html; return this; },
  });
  const jQuery = (selector) => {
    if (selector == '#tdEdit') return wrap(tdEdit);
    const match = selector.match(/^<(\w+)([^>]*?)\/?>/);
    assert.ok(match, 'unexpected selector ' + selector);
    const attrs = {};
    for (const attr of match[2].matchAll(/(\w+)='([^']*)'/g)) attrs[attr[1]] = attr[2];
    return wrap({ tag: match[1], attrs, children: [] });
  };
  jQuery.inArray = (value, array) => array.indexOf(value);
  jQuery.each = (array, fn) => array.forEach((value, index) => fn.call(value, index, value));
  return jQuery;
}

// Runs the presetting and the editor of the dialog with the output of
// ReGaHss: whether the data point is a text, its unit, the value the activity
// sets (as ReGaHss writes it, empty for a channel or a system state) and the
// minimum of the data point. Returns the editor in #tdEdit.
function openDialog({ isString = false, unit = '', value = '', min = '0' }) {
  const unitHtml = unit == '100%' ? '%' : unit;
  const outputs = [String(isString), JSON.stringify(unit), JSON.stringify(unitHtml), JSON.stringify(value), JSON.stringify(min)];
  const preset = PRESET.replace(/"?<%[\s\S]*?%>"?/g, () => {
    assert.ok(outputs.length > 0, 'unexpected ReGa code');
    return outputs.shift();
  });
  assert.equal(outputs.length, 0, 'ReGa code missing');
  const tdEdit = { tag: 'div', attrs: { id: 'tdEdit' }, children: [] };
  const context = {
    jQuery: makeJQuery(tdEdit),
    $: (id) => { assert.equal(id, 'chaType'); return { selectedIndex: 2 }; },
    translateKey: (key) => '${' + key + '}',
  };
  vm.createContext(context);
  vm.runInContext(preset + EDITOR + '\nloadInsertEdit();', context);
  assert.equal(context.bOkAllowed, true);
  const editor = tdEdit.children.find((child) => child.attrs && child.attrs.id == 'txtVal');
  assert.ok(editor, 'no editor');
  const unitElement = tdEdit.children.find((child) => child.attrs && child.attrs.class == 'CLASS01209');
  return {
    tag: editor.tag,
    value: editor.value,
    options: editor.tag == 'select' ? editor.children.map((option) => option.attrs.value) : undefined,
    unit: unitElement ? unitElement.html : undefined,
  };
}

const PERCENT = ['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100', '100.5', '101'];

test('a number without the unit 100% is edited in a text field preset with its value', () => {
  // the on time of a switch in seconds
  assert.deepEqual(openDialog({ unit: 's', value: '23.500000', min: '0.000000' }),
    { tag: 'input', value: '23.5', options: undefined, unit: 's' });
  assert.deepEqual(openDialog({ unit: '', value: '-5', min: '-10' }),
    { tag: 'input', value: '-5', options: undefined, unit: '' });
});

test('a percent value is chosen from the list preset with its value', () => {
  assert.deepEqual(openDialog({ unit: '100%', value: '0.700000', min: '0.000000' }),
    { tag: 'select', value: '70', options: PERCENT, unit: '%' });
  assert.deepEqual(openDialog({ unit: '100%', value: '1.000000' }).value, '100');
  assert.deepEqual(openDialog({ unit: '100%', value: '0.000000' }).value, '0');
  // "last value" and "no change"
  assert.deepEqual(openDialog({ unit: '100%', value: '1.005000' }).value, '100.5');
  assert.deepEqual(openDialog({ unit: '100%', value: '1.010000' }).value, '101');
});

test('a percent value that is not in the list is added to it', () => {
  const editor = openDialog({ unit: '100%', value: '0.350000' });
  assert.equal(editor.value, '35');
  assert.deepEqual(editor.options, ['0', '10', '20', '30', '35', '40', '50', '60', '70', '80', '90', '100', '100.5', '101']);
  // also one above 100 % (if the maximum of the data point allows it)
  const above = openDialog({ unit: '100%', value: '1.002000' });
  assert.equal(above.value, '100.2');
  assert.deepEqual(above.options.slice(-4), ['100', '100.2', '100.5', '101']);
});

test('an unchanged percent value is saved as it was', () => {
  // (ReGaHss writes floats with 6 decimals; saving divides the value by 100)
  for (const stored of ['0.356700', '0.012345', '0.999999', '1.002000']) {
    const editor = openDialog({ unit: '100%', value: stored });
    assert.equal((parseFloat(editor.value) / 100).toFixed(6), stored);
    assert.ok(editor.options.includes(editor.value));
  }
});

test('without a value of the activity the minimum of the data point is preset', () => {
  // (e.g. the activity set a channel or a system state before)
  assert.equal(openDialog({ unit: 's', value: '', min: '0.000000' }).value, '0');
  assert.equal(openDialog({ unit: '°C', value: '', min: '4.500000' }).value, '4.5');
  assert.equal(openDialog({ unit: '100%', value: '', min: '0.000000' }).value, '0');
});

test('a text is edited in a text area preset with the text', () => {
  const text = 'say "hi" </script> \\ ok';
  assert.deepEqual(openDialog({ isString: true, value: text, min: '' }),
    { tag: 'textarea', value: text, options: undefined, unit: undefined });
});

test('the editor is the same when the dialog opens and after choosing a value again', () => {
  // no editor written by ReGaHss into the page
  assert.match(SOURCE, /<td class="CLASS01204">\s*<div id="tdEdit"><\/div>\s*<\/td>/);
  assert.doesNotMatch(SOURCE, /Write\([^)]*txtVal/);
  // choosing a value runs loadInsertEdit, as opening the dialog for an
  // activity that does not set a channel or a system state
  assert.match(between('  changeType = function()', '  };'), /case 0:\s*loadInsertEdit\(\);/);
  const opening = SOURCE.slice(SOURCE.lastIndexOf('<%'), SOURCE.lastIndexOf('%>'));
  assert.match(opening, /if\( \( iVT != ivtObjectId \) && \( iVT != ivtSystemId \) \)\s*\{\s*Write\( 'loadInsertEdit\(\);' \);/);
});

test('ReGaHss writes the values into the script JS encoded', () => {
  // the value of the activity (a text may contain quotes or </script>)
  const oldVal = PRESET.match(/var oldVal = "<%([\s\S]*?)%>";/);
  assert.ok(oldVal);
  assert.match(oldVal[1], /Write\( oSD\.DestinationValue\(\)\.ToString\(\)\.JsEncode\(\) \);/);
  assert.match(oldVal[1], /\( iVT != ivtObjectId \) && \( iVT != ivtSystemId \)/);
  assert.match(SOURCE, /dpID = '<% Write\( iV\.ToString\(\)\.JsEncode\(\) \); %>';/);
  for (const write of PRESET.matchAll(/Write\(\s*([^;]*?)\s*\);/g)) {
    if (/^"(true|false|%)"$/.test(write[1])) continue;
    assert.match(write[1], /\.JsEncode\(\)$/, write[1]);
  }
});
