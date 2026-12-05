#!/usr/bin/env node
// Tests for the presets of the text string of a status display in the
// activity of a program (src/webui/rega/www/esp/side.inc) with the dialog
// that edits it (src/webui/www_source/webui/js/dialog/statusdisplaydialog.js).
// The preset "all values not used" of the HM-Dis-EP-WM55 lacked the value
// of the flash (0x16,0x) and merged the time lag with it (0x1D,0xE0F0), so
// the dialog showed no time lag and no flash, and confirming it saved
// "0x1D,null,0x16,null" (OpenCCU/OpenCCU#916).
// The dialog classes are run with stubs of Prototype and jQuery.
// Run with: node --test tests/webui/test-statusdisplay-defaults.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const SIDE = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'esp', 'side.inc'), 'latin1');
const DIALOG = fs.readFileSync(path.join(WEBUI, 'www_source', 'webui', 'js', 'dialog', 'statusdisplaydialog.js'), 'latin1');

// The preset of side.inc for a display: the string set in the block
// "if (<condition>) { if(iV == ...) { ... iV = "<preset>";".
function preset(condition) {
  const start = SIDE.indexOf('if (' + condition + ') {\n                if(iV ==');
  assert.ok(start >= 0, condition + ' not found');
  const match = SIDE.slice(start).match(/iV = "([^"]*)";/);
  assert.ok(match);
  return match[1];
}

// The dialog classes, without their DOM: Class.create of Prototype only
// builds the prototypes; the keys are set as in initialize. select(id)
// returns the value of a select box of the dialog.
function load(select = () => undefined) {
  const context = {
    Class: {
      create(parent, methods) {
        function Klass() {}
        Klass.prototype = methods ? Object.assign(Object.create(parent.prototype), methods) : parent;
        return Klass;
      },
    },
    jQuery: (selector) => ({ val: () => select(selector.replace(/^#/, '')) }),
    translateKey: (key) => key,
    conInfo: () => {},
    YesNoDialog: {},
  };
  vm.createContext(context);
  vm.runInContext(DIALOG, context);
  const initialize = DIALOG.slice(DIALOG.indexOf('initialize: function(title'), DIALOG.indexOf('var dialog = document.createElement'));
  const keys = [...initialize.matchAll(/this\.(\w+) = ?("[^"]*");/g)];
  assert.ok(keys.length >= 10);
  return (className, value) => {
    const dialog = vm.runInContext('new ' + className + '()', context);
    for (const [, key, json] of keys) dialog[key] = JSON.parse(json);
    dialog.channelValue = value;
    if (dialog.initEPaper) dialog.initEPaper();
    return dialog;
  };
}

// the values of the options of a select box created by the dialog
const optionValues = (html) => [...html.matchAll(/value='([^']*)'/g)].map((match) => match[1]);

const EPAPER = 'statusDisplayEPaperDevice != -1';

test('the preset of the HM-Dis-EP-WM55 is the string of the dialog with all values not used', () => {
  // all lines not used, the first option of the sound, quantity, time lag
  // and flash
  const create = load();
  const dialog = create('StatusDisplayDialogEPaper', '');
  const first = {
    soundSelectBox: optionValues(dialog._getSoundOptions())[0],
    soundQuantitySelectBox: optionValues(dialog._getSoundQuantityOptions())[0],
    soundTimeLagSelectBox: optionValues(dialog._getSoundTimeLagOptions())[0],
    flashSelectBox: optionValues(dialog._getFlashOptions())[0],
  };
  const notUsed = load((id) => (id.startsWith('textSelect_') ? '-1' : first[id]))('StatusDisplayDialogEPaper', '');
  notUsed._createConfigString();
  assert.equal(notUsed.getConfigString(), '0x02,0x0A,0x0A,0x0A,0x0A,0x0A,0x14,0xC0,0x1C,0xD0,0x1D,0xE0,0x16,0xF0,0x03');
  assert.equal(preset(EPAPER), notUsed.getConfigString());
});

test('the dialog reads every value of the preset of the HM-Dis-EP-WM55', () => {
  const dialog = load()('StatusDisplayDialogEPaper', preset(EPAPER));
  // five lines, not used
  assert.deepEqual(Array.from(dialog._getAllValues(), (line) => line.text), Array(5).fill('notUsed'));
  // (_initAllValues reads the values from the end of the string)
  const values = preset(EPAPER).split(',');
  for (const [offset, options, key] of [
    [8, dialog._getSoundOptions(), dialog.soundKey],
    [6, dialog._getSoundQuantityOptions(), dialog.soundQuantityKey],
    [4, dialog._getSoundTimeLagOptions(), dialog.soundTimeLagKey],
    [2, dialog._getFlashOptions(), dialog.flashKey],
  ]) {
    assert.equal(values[values.length - offset - 1], key);
    assert.ok(optionValues(options).includes(values[values.length - offset]), key + ': ' + values[values.length - offset]);
  }
});

test('the preset of the HM-Dis-WM55 has six lines not used', () => {
  const value = preset('statusDisplayDevice != -1');
  assert.equal(value, '0x02,0x0A,0x0A,0x0A,0x0A,0x0A,0x0A,0x03');
  const dialog = load()('StatusDisplayDialog', value);
  assert.deepEqual(Array.from(dialog._getAllValues(), (line) => line.text), Array(6).fill('notUsed'));
});
