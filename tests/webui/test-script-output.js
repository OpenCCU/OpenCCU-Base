#!/usr/bin/env node
// Tests for the copy button of the output of the script dialogs,
// src/webui/www_source/ise/js/iseScriptOutput.js.
// Run with: node --test tests/webui/test-script-output.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js',
  'iseScriptOutput.js'), 'latin1') + '\nthis.Output = iseScriptOutput;';

function setUp(execCommand) {
  const state = { selected: null, areas: 0, timers: new Map(), copied: [] };
  let lastTimer = 0;
  const context = {
    translateKey: (key) => key,
    window: {
      setTimeout: (callback) => { state.timers.set(++lastTimer, callback); return lastTimer; },
      clearTimeout: (id) => state.timers.delete(id),
    },
    document: {
      body: { appendChild() { state.areas++; }, removeChild() { state.areas--; } },
      createElement: () => ({ value: '', focus() {}, select() { state.selected = this.value; } }),
      execCommand: execCommand || (() => { state.copied.push(state.selected); return true; }),
    },
  };
  vm.runInNewContext(SOURCE, context);
  state.Output = context.Output;
  return state;
}

test('the button copies the current output and confirms it for a while', () => {
  const state = setUp();
  let text = 'first';
  const button = state.Output.createCopyButton({ getValue: () => text });
  button.onclick();
  text = '<b>\u00e4 "x"\nend';
  button.onclick();
  assert.deepEqual(state.copied, ['first', '<b>\u00e4 "x"\nend']);
  assert.equal(button.textContent, 'dialogHelpCopySystemInfoDone');
  assert.equal(state.timers.size, 1);
  [...state.timers.values()][0]();
  assert.equal(button.textContent, 'dialogScriptOutputCopy');
  assert.equal(state.areas, 0);
});

test('nothing is confirmed for an empty output or a failed copy', () => {
  const failing = [setUp(), setUp(() => false), setUp(() => { throw new Error('denied'); })];
  failing.forEach((state, i) => {
    const button = state.Output.createCopyButton({ getValue: () => (i === 0 ? '' : 'text') });
    button.onclick();
    assert.equal(button.textContent, 'dialogScriptOutputCopy');
    assert.deepEqual(state.copied, []);
    assert.equal(state.areas, 0);
  });
});
