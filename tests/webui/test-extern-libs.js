#!/usr/bin/env node
// Tests for the JavaScript libraries of the WebUI in
// src/webui/www/webui/js/extern and css/extern that OpenCCU used to replace by
// newer versions in its image (buildroot-external/overlay/WebUI-openccu):
// Prototype 1.6.1, script.aculo.us 1.9.0, spectrum 1.8.1 and excanvas.
// Prototype 1.6.0.2 replaced Array.prototype.reduce by a function that
// returns the array itself, which broke the CodeMirror 6 script editor
// (CodeMirror.fromTextArea: "Cannot read properties of undefined (reading
// 'id')"), as CodeMirror joins its extensions with reduce().
// prototype.js is run with stubs of the DOM.
// Run with: node --test tests/webui/test-extern-libs.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'webui');
const JS = path.join(WEBUI, 'js', 'extern');
const read = (file) => fs.readFileSync(file, 'latin1');

// a stand-in for any object of the browser: every property is a function
// that returns the stand-in again
function standIn() {
  const target = function() { return proxy; };
  const proxy = new Proxy(target, {
    get(t, key) {
      if (key === Symbol.toPrimitive || key === 'toString' || key === 'valueOf') { return () => ''; }
      if (key === Symbol.iterator) { return undefined; }
      if (key === 'userAgent') { return 'Mozilla/5.0 AppleWebKit/537.36 Chrome/150.0'; }
      if (key === 'length') { return 0; }
      return proxy;
    },
    apply: () => proxy,
    construct: () => proxy,
    has: () => true
  });
  return proxy;
}

// prototype.js run in a context of its own
function loadPrototype() {
  const context = {
    navigator: standIn(), document: standIn(), Element: standIn(), HTMLElement: standIn(),
    Node: standIn(), Event: standIn(),
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {},
    addEventListener() {}, removeEventListener() {}
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(read(path.join(JS, 'prototype.js')), context);
  return context;
}

test('Prototype keeps the native Array.prototype.reduce', () => {
  const context = loadPrototype();
  assert.equal(vm.runInContext('Prototype.Version', context), '1.6.1');
  assert.equal(vm.runInContext('[1, 2, 3].reduce(function(a, b) { return a + b; })', context), 6);
  assert.equal(vm.runInContext('[7].reduce(function(a, b) { return a + b; }, 1)', context), 8);
  // as CodeMirror 6 joins the extensions of its configuration
  assert.equal(vm.runInContext('[[1], [2, 3], [], [4]].reduce(function(a, b) { return a.concat(b); }).join(",")', context), '1,2,3,4');
});

test('Prototype keeps the changes of eQ-3', () => {
  const source = read(path.join(JS, 'prototype.js'));
  // Latin-1 as default encoding of requests, and the loading hint
  assert.match(source, /encoding:\s*'iso-8859-1'/);
  assert.match(source, /if \("undefined" != typeof\(ShowAjaxLoad\)\) \{ ShowAjaxLoad\(\); \}/);
  assert.match(source, /if \("undefined" != typeof\(HideAjaxLoad\)\) \{ HideAjaxLoad\(\); \}/);
});

test('the parts of script.aculo.us have one version', () => {
  const version = (file) => read(path.join(JS, file)).match(/^\/\/ script\.aculo\.us \S+ v([\d.]+),/)[1];
  const versions = ['scriptaculous.js', 'builder.js', 'effects.js', 'dragdrop.js', 'slider.js'].map(version);
  assert.deepEqual(versions, Array(5).fill('1.9.0'));
});

// runs scriptaculous.js after prototype.js, with Prototype.Version set to
// version (null: the bundled one); its load() checks the version and loads
// the parts named in the script tags, of which there are none here
function loadScriptaculous(version) {
  const context = loadPrototype();
  if (version) { context.Prototype.Version = version; }
  vm.runInContext('$$ = function() { return []; };', context);
  vm.runInContext(read(path.join(JS, 'scriptaculous.js')), context);
  return context;
}

test('script.aculo.us accepts the bundled Prototype', () => {
  assert.equal(vm.runInContext('Scriptaculous.Version', loadScriptaculous(null)), '1.9.0');
  assert.equal(vm.runInContext('Scriptaculous.REQUIRED_PROTOTYPE', loadScriptaculous(null)), '1.6.0.3');
  loadScriptaculous('1.6.0.3');
});

test('script.aculo.us rejects an older Prototype', () => {
  // (as with the Prototype 1.6.0.2 of eQ-3)
  assert.throws(() => loadScriptaculous('1.6.0.2'), /requires the Prototype JavaScript framework >= 1\.6\.0\.3/);
});

test('spectrum.js and spectrum.css have the same version', () => {
  const version = (file) => read(file).match(/Spectrum Colorpicker v([\d.]+)/)[1];
  assert.equal(version(path.join(JS, 'spectrum.js')), '1.8.1');
  assert.equal(version(path.join(WEBUI, 'css', 'extern', 'spectrum.css')), '1.8.1');
});

// The colour pickers of the RGBW dialogs keep 0..199 in their input
// (preferredFormat "convert360To200"), where 199 is the same red as 0. When
// the colour was not changed (Cancel, or OK without a change), the input
// keeps its value instead of one made of the colour (199 became 0).
test('spectrum keeps the value of the input when the colour is not changed', () => {
  const source = read(path.join(JS, 'spectrum.js'));
  const fn = (name) => {
    const start = source.indexOf(`function ${name}(`);
    assert.notEqual(start, -1, name);
    return source.slice(start, source.indexOf('\n        }\n', start));
  };
  // the value when shown, forgotten when hidden
  assert.match(fn('show'), /colorOnShow = get\(\);\s*\/\/[^\n]*\n\s*valueOnShow = isInput \? boundElement\.val\(\) : null;/);
  assert.match(fn('hide'), /valueOnShow = null;/);
  // written back while the colour equals the one when shown
  assert.match(fn('updateOriginalInput'), /hasChanged = !tinycolor\.equals\(color, colorOnShow\)/);
  assert.match(fn('updateOriginalInput'),
    /boundElement\.val\(\(!hasChanged && \(valueOnShow !== null\)\) \?\s*valueOnShow : convertWhiteValue\(displayColor\)\);/);
  // Cancel goes back to the colour when shown, through updateOriginalInput
  assert.match(fn('revert'), /set\(colorOnShow, true\);\s*updateOriginalInput\(true\);/);
});
