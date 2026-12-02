#!/usr/bin/env node
// Tests for the dialogs that adapt to the browser window:
// - getDialogMaxSize(), getDialogShiftIntoWindow() and loadDialogSize() in
//   src/webui/www_source/ise/js/functions.js
// - iseMessageBox.restorePrevious() in
//   src/webui/www_source/ise/js/iseMessageBox.js, which has to bring the
//   parent dialog back to its place after a secondary dialog
// - the height of the output of the "Execute script" dialog in
//   src/webui/www_source/webui/js/dialog/hmscriptexecutor.js
// The code is extracted from the sources and run with small DOM stubs.
// Run with: node --test tests/webui/test-dialog-resize.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const JS_DIR = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source',
  'ise', 'js');

const DIALOG_JS_DIR = path.join(__dirname, '..', '..', 'src', 'webui',
  'www_source', 'webui', 'js', 'dialog');

function read(name, dir) {
  return fs.readFileSync(path.join(dir || JS_DIR, name), 'latin1').replace(/\r\n/g, '\n');
}

function slice(text, from, to) {
  const start = text.indexOf(from);
  assert.notEqual(start, -1, `"${from}" not found`);
  const end = text.indexOf(to, start);
  assert.notEqual(end, -1, `"${to}" not found`);
  return text.slice(start, end);
}

// ---------------------------------------------------------------------------
// getDialogMaxSize(), getDialogShiftIntoWindow(), loadDialogSize()
// ---------------------------------------------------------------------------

// storage: optional stub of the localStorage of the browser
function loadHelpers(windowWidth, windowHeight, storage) {
  const text = read('functions.js');
  const code =
    slice(text, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    slice(text, 'getDialogMaxSize = function', '/**\n * Makes a dialog resizable');
  const context = {
    WebUI: { getWidth: () => windowWidth, getHeight: () => windowHeight }
  };
  if (storage) { context.localStorage = storage; }
  vm.runInNewContext(code, context);
  return context;
}

// size kept for the dialog "test" (null: none), read with a minimum size of
// 360 x 300 in a window of the given size
function loadSize(value, windowWidth, windowHeight) {
  const keys = [];
  const c = loadHelpers(windowWidth || 1400, windowHeight || 900, {
    getItem: (key) => { keys.push(key); return value; }
  });
  const size = c.loadDialogSize('test', 360, 300);
  assert.deepEqual(keys, [c.DIALOG_SIZE_STORAGE_PREFIX + 'test']);
  // as a plain object, the result belongs to the other context
  return size && { width: size.width, height: size.height };
}

test('getDialogMaxSize leaves the margin on each side', () => {
  const c = loadHelpers(1400, 900);
  const size = c.getDialogMaxSize();
  assert.equal(size.width, 1400 - 2 * c.DIALOG_VIEWPORT_MARGIN);
  assert.equal(size.height, 900 - 2 * c.DIALOG_VIEWPORT_MARGIN);
});

test('getDialogMaxSize keeps the minimum size while it fits', () => {
  const c = loadHelpers(250, 190);
  const size = c.getDialogMaxSize();
  assert.equal(size.width, c.DIALOG_VIEWPORT_MIN_WIDTH);
  assert.equal(size.height, c.DIALOG_VIEWPORT_MIN_HEIGHT);
});

test('getDialogMaxSize never exceeds the window', () => {
  const c = loadHelpers(220, 160);
  const size = c.getDialogMaxSize();
  assert.equal(size.width, 220);
  assert.equal(size.height, 160);
});

test('getDialogShiftIntoWindow leaves a dialog inside the window alone', () => {
  const c = loadHelpers(1400, 900);
  assert.equal(c.getDialogShiftIntoWindow(100, 800, 1400), 0);
  assert.equal(c.getDialogShiftIntoWindow(c.DIALOG_VIEWPORT_MARGIN, 800, 1400), 0);
});

test('getDialogShiftIntoWindow moves a dialog back from each edge', () => {
  const c = loadHelpers(1400, 900);
  const margin = c.DIALOG_VIEWPORT_MARGIN;
  // beyond the left or top edge
  assert.equal(c.getDialogShiftIntoWindow(-50, 800, 1400), 50 + margin);
  // beyond the right or bottom edge
  assert.equal(c.getDialogShiftIntoWindow(700, 800, 1400), 1400 - margin - 800 - 700);
});

test('getDialogShiftIntoWindow uses the margin only as far as there is room', () => {
  const c = loadHelpers(220, 160);
  // as large as the window: no margin left
  assert.equal(c.getDialogShiftIntoWindow(0, 220, 220), 0);
  assert.equal(c.getDialogShiftIntoWindow(30, 220, 220), -30);
  // 10px of free space: 5px on each side
  assert.equal(c.getDialogShiftIntoWindow(0, 210, 220), 5);
});

test('getDialogShiftIntoWindow keeps the start of a too large dialog visible', () => {
  const c = loadHelpers(220, 160);
  assert.equal(c.getDialogShiftIntoWindow(-40, 300, 220), 40);
  assert.equal(c.getDialogShiftIntoWindow(25, 300, 220), -25);
});

test('loadDialogSize returns the size that is kept', () => {
  assert.deepEqual(loadSize('800x600'), { width: 800, height: 600 });
});

test('loadDialogSize returns null if no size is kept', () => {
  assert.equal(loadSize(null), null);
  assert.equal(loadSize(''), null);
});

test('loadDialogSize rejects a value that is not <width>x<height>', () => {
  ['800', '800x', 'x600', '800X600', '800x600 ', ' 800x600', '-800x600',
   '8e2x600', '800.5x600', '800x600x400', '123456x600', '{"width":800}',
   '[object Object]'].forEach((value) => {
    assert.equal(loadSize(value), null, `"${value}"`);
  });
});

test('loadDialogSize keeps the minimum size', () => {
  assert.deepEqual(loadSize('10x10'), { width: 360, height: 300 });
  assert.deepEqual(loadSize('0x600'), { width: 360, height: 600 });
});

test('loadDialogSize limits the size to the browser window', () => {
  const c = loadHelpers(1400, 900);
  const max = c.getDialogMaxSize();
  assert.deepEqual(loadSize('99999x99999'), { width: max.width, height: max.height });
  assert.deepEqual(loadSize('800x99999'), { width: 800, height: max.height });
  // a window smaller than the minimum size: the window wins
  assert.deepEqual(loadSize('800x600', 220, 160), { width: 220, height: 160 });
});

test('loadDialogSize returns null if the storage is blocked', () => {
  const blocked = { getItem: () => { throw new Error('SecurityError'); } };
  assert.equal(loadHelpers(1400, 900, blocked).loadDialogSize('test', 360, 300), null);
  // no localStorage at all
  assert.equal(loadHelpers(1400, 900).loadDialogSize('test', 360, 300), null);
});

// ---------------------------------------------------------------------------
// HMScriptExecutor: height of the output, set by the divider
// ---------------------------------------------------------------------------

// The constants of the dialog, its functions for the browser storage and
// m_getOutputHeight() as a method of a dialog with the given editor height.
function loadScriptExecutor(editorHeight, storage) {
  const functions = read('functions.js');
  const text = read('hmscriptexecutor.js', DIALOG_JS_DIR);
  const code =
    slice(functions, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    'HMScriptExecutor = function() {};\n' +
    slice(text, '\nHMScriptExecutor.WIDTH_RATIO', '/**\n * Size of the content area') +
    'HMScriptExecutor.prototype = {\n' +
    slice(text, 'm_getOutputHeight: function(wanted)', '/* sizes the editors') +
    '};\n';
  const context = {};
  if (storage) { context.localStorage = storage; }
  vm.runInNewContext(code, context);
  const dialog = new context.HMScriptExecutor();
  dialog.m_editorHeight = editorHeight;
  return { c: context, H: context.HMScriptExecutor, dialog };
}

test('the output takes a part of the editor height by default', () => {
  const { H, dialog } = loadScriptExecutor(400);
  assert.equal(dialog.m_getOutputHeight(null), 400 * H.OUTPUT_HEIGHT_RATIO);
  dialog.m_editorHeight = 205;
  assert.equal(dialog.m_getOutputHeight(null), Math.round(205 * H.OUTPUT_HEIGHT_RATIO));
});

test('the default height of the output has an upper limit', () => {
  const { H, dialog } = loadScriptExecutor(1000);
  assert.equal(dialog.m_getOutputHeight(null), H.OUTPUT_MAX_HEIGHT);
});

test('the output keeps a wanted height within its limits', () => {
  const { H, dialog } = loadScriptExecutor(650);
  assert.equal(dialog.m_getOutputHeight(282), 282);
  // larger than the default limit: that one is for the default height only
  assert.ok(282 > H.OUTPUT_MAX_HEIGHT);
  assert.equal(dialog.m_getOutputHeight(100.4), 100);
});

test('the output gets at most a part of the editor height', () => {
  const { H, dialog } = loadScriptExecutor(650);
  assert.equal(dialog.m_getOutputHeight(600), 650 * H.OUTPUT_MAX_RATIO);
  assert.equal(dialog.m_getOutputHeight(650), 650 * H.OUTPUT_MAX_RATIO);
  // a small dialog: the wanted height is used again when it gets larger
  dialog.m_editorHeight = 204;
  assert.equal(dialog.m_getOutputHeight(282), 204 * H.OUTPUT_MAX_RATIO);
});

test('the output keeps its minimum height', () => {
  const { H, dialog } = loadScriptExecutor(650);
  assert.equal(dialog.m_getOutputHeight(0), H.EDITOR_MIN_HEIGHT);
  assert.equal(dialog.m_getOutputHeight(10), H.EDITOR_MIN_HEIGHT);
  // the limits the divider gets leave both editors their minimum height
  const inputMin = 650 - dialog.m_getOutputHeight(650);
  const inputMax = 650 - dialog.m_getOutputHeight(0);
  assert.ok(inputMin >= H.EDITOR_MIN_HEIGHT);
  assert.equal(inputMax, 650 - H.EDITOR_MIN_HEIGHT);
});

test('loadOutputHeight returns the height that is kept', () => {
  const keys = [];
  const { c, H } = loadScriptExecutor(650, {
    getItem: (key) => { keys.push(key); return '282'; }
  });
  assert.equal(H.loadOutputHeight(), 282);
  assert.deepEqual(keys, [c.DIALOG_SIZE_STORAGE_PREFIX + H.OUTPUT_STORAGE_KEY]);
});

test('loadOutputHeight returns null without a valid height', () => {
  [null, '', ' 50', '50 ', '-50', '12.5', '1e2', '50px', '123456', '800x600',
   '[object Object]'].forEach((value) => {
    const { H } = loadScriptExecutor(650, { getItem: () => value });
    assert.equal(H.loadOutputHeight(), null, `"${value}"`);
  });
});

test('loadOutputHeight returns null if the storage is blocked', () => {
  const blocked = { getItem: () => { throw new Error('SecurityError'); } };
  assert.equal(loadScriptExecutor(650, blocked).H.loadOutputHeight(), null);
  // no localStorage at all
  assert.equal(loadScriptExecutor(650).H.loadOutputHeight(), null);
});

test('saveOutputHeight keeps the height as a whole number', () => {
  const items = {};
  const { c, H } = loadScriptExecutor(650, {
    getItem: (key) => (key in items ? items[key] : null),
    setItem: (key, value) => { items[key] = value; }
  });
  H.saveOutputHeight(281.6);
  assert.deepEqual(items, { [c.DIALOG_SIZE_STORAGE_PREFIX + H.OUTPUT_STORAGE_KEY]: '282' });
  assert.equal(H.loadOutputHeight(), 282);
});

test('saveOutputHeight ignores a blocked storage', () => {
  const blocked = { setItem: () => { throw new Error('QuotaExceededError'); } };
  loadScriptExecutor(650, blocked).H.saveOutputHeight(282);
  loadScriptExecutor(650).H.saveOutputHeight(282);
});

// ---------------------------------------------------------------------------
// iseMessageBox.restorePrevious()
// ---------------------------------------------------------------------------

const WINDOW_WIDTH = 1400;
const WINDOW_HEIGHT = 900;

// #messagebox as an absolutely positioned box in #centerbox, which is as wide
// as the window and starts at half of its height. Its height follows its
// content unless it is set, as for a dialog made resizable.
const CONTENT_HEIGHT = { parent: 600, secondary: 700 };

class MessageBox {
  constructor(width) {
    this.innerHTML = 'parent';
    this.fixedHeight = null;
    this.style = { width: width + 'px', left: '50%', top: '' };
    this.center();
    this.draggableCalls = [];
    this.resizeOptions = null;
  }

  get width() { return parseFloat(this.style.width); }
  get height() {
    return (this.fixedHeight !== null) ? this.fixedHeight : CONTENT_HEIGHT[this.innerHTML];
  }

  // as enableDialogResize() with a height
  makeResizable(options, height) {
    this.resizeOptions = options;
    this.fixedHeight = height;
  }

  // as centerMessageBox() does
  center() {
    this.style.left = '50%';
    this.style.marginLeft = -(this.width / 2) + 'px';
    this.style.marginTop = -(this.height / 2) + 'px';
  }

  px(value, reference) {
    if (!value) { return 0; }
    return /%$/.test(value) ? reference * parseFloat(value) / 100 : parseFloat(value);
  }

  get computedLeft() { return this.px(this.style.left, WINDOW_WIDTH); }
  get computedTop() { return this.px(this.style.top, 0); }

  getBoundingClientRect() {
    const left = this.computedLeft + parseFloat(this.style.marginLeft);
    const top = WINDOW_HEIGHT / 2 + this.computedTop + parseFloat(this.style.marginTop);
    return { left, top, width: this.width, height: this.height };
  }

  // Prototype
  getWidth() { return this.width; }
  getHeight() { return this.height; }
  setStyle(styles) { Object.assign(this.style, styles); }
}

function loadMessageBox(box) {
  const jq = {
    0: box,
    length: 1,
    height(value) {
      if (value === undefined) { return box.height; }
      box.fixedHeight = value;
      return jq;
    },
    css(arg) {
      if (typeof arg === 'string') {
        return { left: box.computedLeft, top: box.computedTop }[arg] + 'px';
      }
      Object.assign(box.style, arg);
      return jq;
    },
    hasClass: (name) => name === 'ui-draggable',
    draggable(arg) { box.draggableCalls.push(arg); return jq; }
  };
  const context = {
    Class: { create: () => function() {} },
    $: () => box,
    jQuery: Object.assign(() => jq, { extend: Object.assign }),
    iseRefr() {},
    ID_CHANNEL_LIST: 1,
    disableDialogResize: () => {
      const options = box.resizeOptions;
      box.resizeOptions = null;
      box.fixedHeight = null;
      return options;
    },
    enableDialogResize: (element, options) => { box.resizeOptions = options; },
    iufVisible: 1, iufReadyState: 2, iufOperated: 4, iufReadable: 8,
    iufWriteable: 16, iufEventable: 32
  };
  vm.runInNewContext(read('iseMessageBox.js'), context);
  return context.iseMessageBox;
}

// opens a secondary dialog over the box, as the system variable selection:
// not draggable, 1000px wide, centered
function openSecondary(iseMessageBox, box) {
  const popup = Object.create(iseMessageBox.prototype);
  popup.initPopup = function() {
    if (this.secondary) {
      box.draggableCalls.push('disable');
      this.oldMsgDraggable = true;
    }
  };
  popup.load = function() {};
  iseMessageBox.prototype.initialize.call(popup, 0, 0, true);
  box.innerHTML = 'secondary';
  box.style.width = '1000px';
  box.center();
  return popup;
}

function place(box) {
  const rect = box.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

test('restorePrevious restores content, size and place of the parent dialog', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);
  const before = place(box);

  const popup = openSecondary(iseMessageBox, box);
  assert.notDeepEqual(place(box), before);
  popup.restorePrevious();

  assert.equal(box.innerHTML, 'parent');
  assert.deepEqual(place(box), before);
  assert.deepEqual(box.draggableCalls, ['disable', 'enable']);
});

test('restorePrevious keeps the place of a resized and moved parent dialog', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);
  // resized by the grip: the margins still belong to the size before
  box.makeResizable({ minWidth: 360, height: 720 }, 400);
  box.style.width = '1000px';
  // moved by its title
  box.style.left = '760px';
  box.style.top = '40px';
  const before = place(box);

  const popup = openSecondary(iseMessageBox, box);
  // the secondary dialog is centered, not placed where the parent was
  assert.deepEqual(place(box), {
    left: (WINDOW_WIDTH - 1000) / 2,
    top: (WINDOW_HEIGHT - CONTENT_HEIGHT.secondary) / 2,
    width: 1000,
    height: CONTENT_HEIGHT.secondary
  });
  popup.restorePrevious();
  assert.deepEqual(place(box), before);

  // the dialogs call readaptSize() and ShowPopup() after restorePrevious()
  popup.readaptSize();
  assert.deepEqual(place(box), before);
});

test('restorePrevious makes a resizable parent dialog resizable again', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);
  box.makeResizable({ minWidth: 360, height: 720 }, 720);

  const popup = openSecondary(iseMessageBox, box);
  assert.equal(box.resizeOptions, null);
  popup.restorePrevious();

  // with the size it had, not the one it opened with
  assert.equal(box.resizeOptions.minWidth, 360);
  assert.equal(box.resizeOptions.height, null);
  assert.equal(box.height, 720);
});

test('restorePrevious leaves a parent dialog that was not resizable as it was', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);

  const popup = openSecondary(iseMessageBox, box);
  popup.restorePrevious();

  assert.equal(box.resizeOptions, null);
  assert.equal(box.fixedHeight, null);
});
