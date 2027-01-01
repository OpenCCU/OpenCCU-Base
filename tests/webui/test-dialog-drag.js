#!/usr/bin/env node
// Tests for the dialogs that stay reachable while they are dragged:
// - getDialogShiftToReach(), limitDialogPosition(), makeDialogDraggable() and
//   snapDialogPosition() in src/webui/www_source/ise/js/functions.js
// - Drag (src/webui/www_source/webui/js/common/drag.js), used by the dialogs
//   that are dragged by their title
// - no dialog is made draggable without this limit
// The code is extracted from the sources and run with small DOM stubs.
// Run with: node --test tests/webui/test-dialog-drag.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI_DIR = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE_DIR = path.join(WEBUI_DIR, 'www_source');

function read(...name) {
  return fs.readFileSync(path.join(...name), 'latin1').replace(/\r\n/g, '\n');
}

function slice(text, from, to) {
  const start = text.indexOf(from);
  assert.notEqual(start, -1, `"${from}" not found`);
  const end = text.indexOf(to, start);
  assert.notEqual(end, -1, `"${to}" not found`);
  return text.slice(start, end);
}

const WINDOW = { width: 1400, height: 900 };

// a dialog placed by left and top, which are relative to a parent at PARENT
const PARENT = { left: 0, top: 450 };

class Dialog {
  constructor(left, top, width, height) {
    Object.assign(this, { offsetLeft: left - PARENT.left, offsetTop: top - PARENT.top, width, height });
  }
  getBoundingClientRect() {
    return { left: this.offsetLeft + PARENT.left, top: this.offsetTop + PARENT.top, width: this.width, height: this.height };
  }
  moveTo(position) {
    this.offsetLeft = parseFloat(position.left);
    this.offsetTop = parseFloat(position.top);
  }
  get place() {
    const rect = this.getBoundingClientRect();
    return [rect.left, rect.top];
  }
}

function load() {
  const functions = read(SOURCE_DIR, 'ise', 'js', 'functions.js');
  const listeners = {};
  const context = {
    WebUI: { getWidth: () => WINDOW.width, getHeight: () => WINDOW.height },
    document: {},
    Element: {
      absolutize() {},
      setStyle(element, style) { if ('left' in style) { element.moveTo(style); } },
      observe(target, type, handler) { listeners[type] = handler; }
    },
    Event: { stopObserving(target, type) { delete listeners[type]; } },
    jQuery: Object.assign((element) => ({
      draggable(options) { element.options = options; },
      css: (name) => ({ left: element.offsetLeft, top: element.offsetTop })[name] + 'px'
    }), { extend: Object.assign })
  };
  vm.runInNewContext(slice(functions, 'DIALOG_VIEWPORT_MARGIN ', 'DIALOG_USER_ACCOUNT_MIN_WIDTH') +
    slice(functions, 'getDialogShiftToReach = function', '/**\n * Size of a dialog') +
    read(SOURCE_DIR, 'webui', 'js', 'common', 'drag.js'), context);
  return { c: context, listeners };
}

// the three ways to drag a dialog: each moves it by dx, dy
const WAYS = {
  makeDialogDraggable({ c }, dialog, dx, dy) {
    c.makeDialogDraggable(dialog);
    const ui = { position: { left: dialog.offsetLeft + dx, top: dialog.offsetTop + dy } };
    dialog.options.drag.call(dialog, {}, ui);
    dialog.moveTo(ui.position);
  },
  snapDialogPosition({ c }, dialog, dx, dy) {
    const [left, top] = c.snapDialogPosition(dialog.offsetLeft + dx, dialog.offsetTop + dy,
      { element: dialog, currentDelta: () => [dialog.offsetLeft, dialog.offsetTop] });
    dialog.moveTo({ left, top });
  },
  Drag({ c, listeners }, dialog, dx, dy) {
    new c.Drag(dialog, { pageX: 500, pageY: 500 });
    listeners.mousemove({ pageX: 500 + dx, pageY: 500 + dy });
    listeners.mouseup({ pageX: 500 + dx, pageY: 500 + dy });
  }
};

for (const [way, drag] of Object.entries(WAYS)) {
  test(`${way}: a dialog follows the mouse inside the window`, () => {
    const dialog = new Dialog(500, 300, 240, 90);
    const env = load();
    drag(env, dialog, 100, -50);
    assert.deepEqual(dialog.place, [600, 250]);
    // (also partly aside, to see what is behind it)
    drag(env, dialog, 650, 550);
    assert.deepEqual(dialog.place, [1250, 800]);
  });

  test(`${way}: a part of a dialog stays in the window at each edge`, () => {
    const env = load();
    const { DIALOG_REACH_WIDTH: width, DIALOG_REACH_HEIGHT: height } = env.c;
    assert.ok(width > 0 && height > 0);
    for (const [dx, dy, place] of [
      [0, -5000, [500, 0]],
      [0, 5000, [500, WINDOW.height - height]],
      [-5000, 0, [width - 240, 300]],
      [5000, 0, [WINDOW.width - width, 300]]
    ]) {
      const dialog = new Dialog(500, 300, 240, 90);
      drag(env, dialog, dx, dy);
      assert.deepEqual(dialog.place, place);
    }
  });

  test(`${way}: a dialog higher than the window can be moved up to its lower edge`, () => {
    const dialog = new Dialog(500, 0, 240, WINDOW.height + 300);
    const env = load();
    drag(env, dialog, 0, -200);
    assert.deepEqual(dialog.place, [500, -200]);
    drag(env, dialog, 0, -5000);
    assert.deepEqual(dialog.place, [500, -300]);
    drag(env, dialog, 0, 250);
    assert.deepEqual(dialog.place, [500, -50]);
  });
}

test('a dialog smaller than the part to stay visible stays in the window as a whole', () => {
  const env = load();
  const dialog = new Dialog(500, 300, 60, 20);
  WAYS.makeDialogDraggable(env, dialog, 5000, 5000);
  assert.deepEqual(dialog.place, [WINDOW.width - 60, WINDOW.height - 20]);
  WAYS.makeDialogDraggable(env, dialog, -5000, -5000);
  assert.deepEqual(dialog.place, [0, 0]);
});

test('makeDialogDraggable keeps the options and calls the drag function of the dialog', () => {
  const { c } = load();
  const dialog = new Dialog(500, 300, 240, 90);
  const calls = [];
  c.makeDialogDraggable(dialog, { cancel: 'input', drag(event, ui) { calls.push([this, event, ui.position.top]); return false; } });
  assert.equal(dialog.options.cancel, 'input');
  const event = {};
  assert.equal(dialog.options.drag.call(dialog, event, { position: { left: 0, top: -5000 } }), false);
  assert.deepEqual(calls, [[dialog, event, -PARENT.top]]);
});

test('no dialog is made draggable without the limit', () => {
  const files = fs.readdirSync(SOURCE_DIR, { recursive: true }).filter((name) => name.endsWith('.js'))
    .map((name) => path.join(SOURCE_DIR, name));
  const cgis = fs.readdirSync(path.join(WEBUI_DIR, 'www', 'config')).filter((name) => /\.(cgi|tcl)$/.test(name))
    .map((name) => path.join(WEBUI_DIR, 'www', 'config', name));
  let limited = 0;
  for (const file of files.concat(cgis)) {
    for (const line of read(file).split('\n')) {
      if (/^\s*(\/\/|#|\*)/.test(line)) { continue; }
      assert.doesNotMatch(line, /["']#(messagebox2?|centerbox2?)["']\)\.draggable\((?!"(dis|en)able")/, file);
      if (/new Draggable\(/.test(line)) { assert.match(line, /snap: snapDialogPosition/, file); limited++; }
      if (/makeDialogDraggable\("#messagebox2?"/.test(line)) { limited++; }
    }
  }
  assert.equal(limited, 4);
});
