#!/usr/bin/env node
// Tests for src/webui/www_source/ise/js/shutterControl.js, the picture of a
// blind or shutter with a panel that covers it according to its position.
// Run with: node --test tests/webui/test-shutter-control.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

// The colors of the WebUI by their id, as WebUI.getColors returns them.
const COLORS = Object.fromEntries(read('www', 'webui', 'color.map').split(/\r?\n/)
  .map((line) => line.trim().split(/\s+/))
  .filter((entry) => entry.length === 2));

// Creates the picture of the channel 1234 with a level in percent and returns
// the style of its panel and the function that sets the level.
function makeShutter(level) {
  const elements = {};
  const context = {
    // Class.create() and $() of Prototype
    Class: { create: () => function (...args) { this.initialize(...args); } },
    $: (id) => { elements[id] ??= { style: {} }; return elements[id]; },
    WebUI: {
      getColor: (id) => {
        assert.ok(id in COLORS, 'unknown color id ' + id);
        return COLORS[id];
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(read('www_source', 'ise', 'js', 'shutterControl.js'), context);
  const shutter = new context.shutterControl(1234, level);
  const [, css] = /id='shutterCtrl1234' style='([^']*)'/.exec(elements.shutter1234.innerHTML);
  const style = Object.fromEntries(css.split(';').filter(Boolean).map((rule) => rule.split(/:(.*)/).slice(0, 2)));
  return { style, setValue: (value) => { shutter.setValue(value); return elements.shutterCtrl1234.style.height; } };
}

test('the panel has a color', () => {
  assert.match(makeShutter(0).style['background-color'], /^#[0-9a-f]{6}$/i);
});

test('the panel covers the picture according to the position', () => {
  const { setValue } = makeShutter(0);
  assert.equal(setValue(0), '100px', 'closed');
  assert.equal(setValue(25), '75px');
  assert.equal(setValue(100), '0px', 'open');
});
