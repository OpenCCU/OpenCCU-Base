#!/usr/bin/env node
// Tests for UI.Button (src/webui/www_source/webui/js/ui/button.js): the frame
// of a button and the clickable face in it always have the same size, also
// after setWidth() and setHeight(). The real sources run with the shipped
// Class.create() replaced by a small stub.
// Run with: node --test tests/webui/test-ui-button.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const UI_JS_DIR = path.join(__dirname, '..', '..', 'src', 'webui',
  'www_source', 'webui', 'js', 'ui');

function loadUI() {
  const context = vm.createContext({
    Class: {
      create(...parts) {
        const parent = typeof parts[0] === 'function' ? parts.shift() : null;
        function Component(...args) { this.initialize(...args); }
        if (parent) { Component.prototype = Object.create(parent.prototype); }
        Object.assign(Component.prototype, ...parts);
        return Component;
      },
    },
    Element: { setStyle(element, style) { Object.assign(element.style, style); } },
    Event: {
      observe(element, name, handler) { element.handlers[name] = handler; },
    },
    document: {
      createElement: () => ({
        style: {}, handlers: {}, children: [],
        appendChild(child) { this.children.push(child); },
      }),
      createTextNode: (text) => ({ text }),
    },
  });
  for (const name of ['ui.js', 'button.js']) {
    vm.runInContext(fs.readFileSync(path.join(UI_JS_DIR, name), 'latin1'), context);
  }
  return context.UI;
}

function sizes(button) {
  const frame = button.getElement();
  const face = frame.children[0];
  return {
    frame: [frame.style.width, frame.style.height],
    face: [face.style.width, face.style.height, face.style.lineHeight],
  };
}

test('a button has the default size', () => {
  const UI = loadUI();
  assert.deepEqual(sizes(new UI.Button()), {
    frame: ['150px', '22px'], face: ['150px', '22px', '22px'],
  });
});

test('setWidth() resizes the frame and the face', () => {
  const UI = loadUI();
  for (const width of [100, 200, '215']) {
    assert.deepEqual(sizes(new UI.Button().setWidth(width)), {
      frame: [`${width}px`, '22px'], face: [`${width}px`, '22px', '22px'],
    });
  }
});

test('setHeight() resizes the frame and the face and centers the text', () => {
  const UI = loadUI();
  assert.deepEqual(sizes(new UI.Button().setHeight(30)), {
    frame: ['150px', '30px'], face: ['150px', '30px', '30px'],
  });
});

test('the setters can be chained and keep the action', () => {
  const UI = loadUI();
  let clicks = 0;
  const button = new UI.Button().setPosition(14, 180).setWidth(200)
    .setHeight(24).setText('OK').setAction(() => { clicks++; });
  button.getElement().children[0].handlers.click({});
  assert.equal(clicks, 1);
});
