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
// its HTML, the style of its panel and the function that sets the level.
function makeShutter(level, colors = COLORS) {
  const elements = {};
  const context = {
    // Class.create() and $() of Prototype
    Class: { create: () => function (...args) { this.initialize(...args); } },
    $: (id) => { elements[id] ??= { style: {} }; return elements[id]; },
    WebUI: {
      getColor: (id) => {
        assert.ok(id in colors, 'unknown color id ' + id);
        return colors[id];
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(read('www_source', 'ise', 'js', 'shutterControl.js'), context);
  const shutter = new context.shutterControl(1234, level);
  assert.match(elements.shutter1234.innerHTML, /<div id='shutterCtrl1234' /, 'the panel is part of the picture');
  const { style } = elements.shutterCtrl1234;
  return { html: elements.shutter1234.innerHTML, style, setValue: (value) => { shutter.setValue(value); return style.height; } };
}

test('the panel has a color', () => {
  assert.match(makeShutter(0).style.backgroundColor, /^#[0-9a-f]{6}$/i);
});

test('the color is not part of the HTML', () => {
  // (WebUI.setWebUIColors stores the value as it is)
  const { html } = makeShutter(0, { shutterOpeningDegree: "red;'><img src=x>" });
  assert.doesNotMatch(html, /red|<img/);
});

test('the panel covers the picture according to the position', () => {
  const { setValue } = makeShutter(0);
  assert.equal(setValue(0), '100px', 'closed');
  assert.equal(setValue(25), '75px');
  assert.equal(setValue(100), '0px', 'open');
});
