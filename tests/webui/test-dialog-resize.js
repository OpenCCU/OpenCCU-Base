#!/usr/bin/env node
// Tests for the dialogs that adapt to the browser window:
// - getDialogMaxSize(), getDialogShiftIntoWindow(), loadDialogSize() and the
//   size kept for a dialog (restoreSize) in enableDialogResize() in
//   src/webui/www_source/ise/js/functions.js
// - iseMessageBox.restorePrevious() in
//   src/webui/www_source/ise/js/iseMessageBox.js, which has to bring the
//   parent dialog back to its place after a secondary dialog
// - the dialogs with a list or a long content made resizable: those of
//   iseMessageBox (setResizable()), the dialogs of the control panel
//   (cpMessageBox, src/webui/www_source/config/js/cp_functions.js) and the
//   editors of the dialog of the script of a program activity
//   (src/webui/rega/www/pages/msg/editScript.htm)
// - the settings of a device or channel (DeviceConfigDialog,
//   ChannelConfigDialog), the license (EulaDialog) and the security hint
//   (FirstSecurityDialog) on a layer, made resizable as well
// - UI.Frame.setResizable() (src/webui/www_source/webui/js/ui/frame.js) and
//   the layout of the firewall dialog resized by it
//   (src/webui/www_source/webui/js/dialog/firewallconfigdialog.js)
// - the channel selections (ChannelChooser, MultiChannelChooser), which are
//   built again from their template on each filter or sort:
//   enableRebuiltDialogResize() and their CSS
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

const CP_JS_DIR = path.join(__dirname, '..', '..', 'src', 'webui',
  'www_source', 'config', 'js');

const MSG_DIR = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www',
  'pages', 'msg');

const CSS_DIR = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source',
  'webui', 'css');

const CONFIG_DIR = path.join(__dirname, '..', '..', 'src', 'webui', 'www',
  'config');

const UI_JS_DIR = path.join(__dirname, '..', '..', 'src', 'webui',
  'www_source', 'webui', 'js', 'ui');

// pages of the HMServer shown in the control panel
const HMSERVER_PAGES_DIR = path.join(__dirname, '..', '..', 'opt', 'HMServer',
  'pages');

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
// iseScriptLayout: height of the output in both script dialogs, set by the divider
// ---------------------------------------------------------------------------

// The functions of HMScriptExecutor for the browser storage, and a dialog with
// the given editor height.
function loadScriptLayout(editorHeight, storage) {
  const functions = read('functions.js');
  const text = read('hmscriptexecutor.js', DIALOG_JS_DIR);
  const code =
    slice(functions, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    'HMScriptExecutor = function() {};\n' +
    slice(text, '\nHMScriptExecutor.WIDTH_RATIO', '/**\n * Opens the window') +
    'Class = {create: function(methods) {\n' +
    '  var C = function() { this.initialize.apply(this, arguments); };\n' +
    '  C.prototype = methods;\n' +
    '  return C;\n' +
    '}};\n' +
    read('iseScriptLayout.js');
  const context = {};
  if (storage) { context.localStorage = storage; }
  vm.runInNewContext(code, context);
  const editor = () => ({ setSize(width, height) { this.height = height; } });
  const dialog = new context.iseScriptLayout(editor(), editor(), context.iseScriptLayout.PROGRAM_STORAGE_KEY);
  dialog.m_editorHeight = editorHeight;
  return { c: context, H: context.HMScriptExecutor, L: context.iseScriptLayout, dialog };
}

test('the editors get the height left by the rest of the dialog', () => {
  const { L, dialog } = loadScriptLayout(0, { getItem: (key) => (/_editScriptOutput$/.test(key) ? '120' : null) });
  const others = 130;
  const getHeight = () => others + dialog.m_input.height + dialog.m_output.height;
  dialog.layout(600, getHeight);
  assert.equal(getHeight(), 600);
  assert.equal(dialog.m_output.height, 120);
  dialog.layout(150, getHeight);
  assert.deepEqual([dialog.m_input.height, dialog.m_output.height], [L.EDITOR_MIN_HEIGHT, L.EDITOR_MIN_HEIGHT]);
});

test('each script dialog keeps its own height of the output', () => {
  const { L } = loadScriptLayout(0);
  assert.notEqual(L.EXECUTOR_STORAGE_KEY, L.PROGRAM_STORAGE_KEY);
  const editScript = read('editScript.htm', MSG_DIR);
  assert.match(editScript, /new iseScriptLayout\(editor_code, editor_output, iseScriptLayout\.PROGRAM_STORAGE_KEY\)/);
  assert.match(read('hmscriptexecutor.js', DIALOG_JS_DIR), /new iseScriptLayout\(this\.m_input, this\.m_output, iseScriptLayout\.EXECUTOR_STORAGE_KEY\)/);
});

test('the output takes a part of the editor height by default', () => {
  const { L, dialog } = loadScriptLayout(400);
  assert.equal(dialog.m_getOutputHeight(null), 400 * L.OUTPUT_HEIGHT_RATIO);
  dialog.m_editorHeight = 205;
  assert.equal(dialog.m_getOutputHeight(null), Math.round(205 * L.OUTPUT_HEIGHT_RATIO));
});

test('the output keeps a wanted height within its limits', () => {
  const { dialog } = loadScriptLayout(650);
  assert.equal(dialog.m_getOutputHeight(282), 282);
  assert.equal(dialog.m_getOutputHeight(100.4), 100);
});

test('the output gets at most a part of the editor height', () => {
  const { L, dialog } = loadScriptLayout(650);
  assert.equal(dialog.m_getOutputHeight(600), 650 * L.OUTPUT_MAX_RATIO);
  assert.equal(dialog.m_getOutputHeight(650), 650 * L.OUTPUT_MAX_RATIO);
  // a small dialog: the wanted height is used again when it gets larger
  dialog.m_editorHeight = 204;
  assert.equal(dialog.m_getOutputHeight(282), 204 * L.OUTPUT_MAX_RATIO);
});

test('the output keeps its minimum height', () => {
  const { L, dialog } = loadScriptLayout(650);
  assert.equal(dialog.m_getOutputHeight(0), L.EDITOR_MIN_HEIGHT);
  assert.equal(dialog.m_getOutputHeight(10), L.EDITOR_MIN_HEIGHT);
  // the limits the divider gets leave both editors their minimum height
  const inputMin = 650 - dialog.m_getOutputHeight(650);
  const inputMax = 650 - dialog.m_getOutputHeight(0);
  assert.ok(inputMin >= L.EDITOR_MIN_HEIGHT);
  assert.equal(inputMax, 650 - L.EDITOR_MIN_HEIGHT);
});

test('loadPixels returns the height that is kept', () => {
  const keys = [];
  const { c, H } = loadScriptLayout(650, {
    getItem: (key) => { keys.push(key); return '282'; }
  });
  keys.length = 0;
  assert.equal(H.loadPixels('test'), 282);
  assert.deepEqual(keys, [c.DIALOG_SIZE_STORAGE_PREFIX + 'test']);
});

test('loadPixels returns null without a valid height', () => {
  [null, '', ' 50', '50 ', '-50', '12.5', '1e2', '50px', '123456', '800x600',
   '[object Object]'].forEach((value) => {
    const { H } = loadScriptLayout(650, { getItem: () => value });
    assert.equal(H.loadPixels('test'), null, `"${value}"`);
  });
});

test('loadPixels returns null if the storage is blocked', () => {
  const blocked = { getItem: () => { throw new Error('SecurityError'); } };
  assert.equal(loadScriptLayout(650, blocked).H.loadPixels('test'), null);
  // no localStorage at all
  assert.equal(loadScriptLayout(650).H.loadPixels('test'), null);
});

test('savePixels keeps the height as a whole number', () => {
  const items = {};
  const { c, H } = loadScriptLayout(650, {
    getItem: (key) => (key in items ? items[key] : null),
    setItem: (key, value) => { items[key] = value; }
  });
  H.savePixels('test', 281.6);
  assert.deepEqual(items, { [c.DIALOG_SIZE_STORAGE_PREFIX + 'test']: '282' });
  assert.equal(H.loadPixels('test'), 282);
});

test('savePixels ignores a blocked storage', () => {
  const blocked = { setItem: () => { throw new Error('QuotaExceededError'); } };
  loadScriptLayout(650, blocked).H.savePixels('test', 282);
  loadScriptLayout(650).H.savePixels('test', 282);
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
      if (box.resizeOptions) { (box.disabledWith = box.disabledWith || []).push(box.innerHTML); }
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

  // with the size it had, not the one it opened with or the one kept
  assert.equal(box.resizeOptions.minWidth, 360);
  assert.equal(box.resizeOptions.height, null);
  assert.equal(box.resizeOptions.restoreSize, false);
  assert.equal(box.height, 720);
});

test('restorePrevious ends the resize of a resizable secondary dialog first', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);

  const popup = openSecondary(iseMessageBox, box);
  // the secondary dialog is resizable itself (e.g. the system variable selection)
  box.makeResizable({ minWidth: 400, storageKey: 'sysVarsSelection' }, 380);
  popup.restorePrevious();

  // the parent was not resizable: it gets its own height again
  assert.equal(box.resizeOptions, null);
  assert.equal(box.fixedHeight, null);
  assert.equal(box.innerHTML, 'parent');
  // (ended before the content of the parent came back)
  assert.deepEqual(box.disabledWith, ['secondary']);
});

test('restorePrevious leaves a parent dialog that was not resizable as it was', () => {
  const box = new MessageBox(800);
  const iseMessageBox = loadMessageBox(box);

  const popup = openSecondary(iseMessageBox, box);
  popup.restorePrevious();

  assert.equal(box.resizeOptions, null);
  assert.equal(box.fixedHeight, null);
});

// ---------------------------------------------------------------------------
// enableDialogResize(): the size kept for a dialog (restoreSize)
// ---------------------------------------------------------------------------

// A dialog with a border of 1px and, in its content, 50px of title and
// buttons around the element growElement that takes the height, with a stub
// of the jQuery functions enableDialogResize() uses.
const FRAME = 2;
const OTHERS = 50;

function loadResize(windowWidth, windowHeight, items) {
  const dialog = {
    width: 800, height: null, contentHeight: 600, classes: new Set(),
    left: 100, top: 50, resizableOptions: null, data: {},
    style: {},
    get clientHeight() { return this.height === null ? this.contentHeight : this.height; },
    get scrollHeight() { return Math.max(this.clientHeight, OTHERS + grow.height); },
    getBoundingClientRect() {
      return { left: this.left, top: this.top, width: this.width + FRAME, height: this.clientHeight + FRAME };
    }
  };
  const grow = { height: dialog.contentHeight - OTHERS, maxHeight: '600px' };
  const handle = { removeClass: () => handle, addClass: () => handle };

  const jqDialog = {
    0: dialog, length: 1,
    find: (sel) => (sel === '#list' ? jqGrow : { length: 0 }),
    addClass(name) { dialog.classes.add(name); return jqDialog; },
    removeClass(name) { dialog.classes.delete(name); return jqDialog; },
    hasClass: (name) => dialog.classes.has(name),
    resizable(arg, value) {
      if (arg === 'option') { Object.assign(dialog.resizableOptions, value); } else if (arg === 'destroy') {
        dialog.classes.delete('ui-resizable');
      } else { dialog.resizableOptions = Object.assign({}, arg); dialog.classes.add('ui-resizable'); }
      return jqDialog;
    },
    children: () => handle,
    width(value) {
      if (value === undefined) { return dialog.width; }
      dialog.width = value; return jqDialog;
    },
    height(value) {
      if (value === undefined) { return dialog.clientHeight; }
      dialog.height = value; dialog.style.height = value + 'px'; return jqDialog;
    },
    outerWidth: () => dialog.width + FRAME,
    outerHeight: () => dialog.clientHeight + FRAME,
    css(name, value) {
      if (typeof name === 'object' || value !== undefined) {
        if (name === 'height' && value === '') { dialog.height = null; dialog.style.height = ''; }
        return jqDialog;
      }
      return { left: dialog.left + 'px', top: dialog.top + 'px', 'overflow-y': 'auto' }[name];
    },
    data(key, value) {
      if (value === undefined) { return dialog.data[key]; }
      dialog.data[key] = value; return jqDialog;
    },
    removeData(key) { delete dialog.data[key]; return jqDialog; }
  };
  const jqGrow = {
    length: 1,
    height(value) {
      if (value === undefined) { return grow.height; }
      grow.height = value; return jqGrow;
    },
    css(name, value) { if (name === 'max-height') { grow.maxHeight = value; } return jqGrow; },
    parentsUntil: () => ({ add: () => ({ each(fn) { fn.call(dialog); } }) })
  };
  const jqWindow = { on() {}, off() {} };
  const jQuery = (element) => (element === 'window' ? jqWindow : (element === dialog ? jqDialog : jqDialog));
  jQuery.fn = { resizable() {} };
  jQuery.extend = Object.assign;
  jQuery.contains = () => true;

  const text = read('functions.js');
  const code =
    slice(text, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    slice(text, 'getDialogMaxSize = function', 'saveDlgResult = function');
  const context = {
    WebUI: { getWidth: () => windowWidth, getHeight: () => windowHeight },
    jQuery,
    window: 'window',
    document: { documentElement: {} },
    localStorage: {
      getItem: (key) => (key in items ? items[key] : null),
      setItem: (key, value) => { items[key] = value; }
    }
  };
  vm.runInNewContext(code.replace(/jQuery\(window\)/g, "jQuery('window')"), context);
  return { c: context, dialog, grow };
}

test('enableDialogResize gives the dialog the size kept with restoreSize', () => {
  const { c, dialog, grow } = loadResize(1400, 900, { [`dialogSize_list`]: '702x402' });
  c.enableDialogResize('#messagebox', { minWidth: 400, minHeight: 250, growElement: '#list',
    storageKey: 'list', restoreSize: true, height: 700 });
  // the size kept is the size with the border
  assert.equal(dialog.width + FRAME, 702);
  assert.equal(dialog.clientHeight + FRAME, 402);
  // growElement takes the height left by the other content, without the
  // max-height a page may give it
  assert.equal(grow.maxHeight, 'none');
  assert.equal(grow.height, 400 - OTHERS - 1);
  assert.equal(dialog.scrollHeight, dialog.clientHeight);
});

test('enableDialogResize opens with the height option if no size is kept', () => {
  const { c, dialog } = loadResize(1400, 900, {});
  c.enableDialogResize('#messagebox', { minWidth: 400, minHeight: 250, growElement: '#list',
    storageKey: 'list', restoreSize: true, height: 702 });
  assert.equal(dialog.width, 800);
  assert.equal(dialog.clientHeight + FRAME, 702);
});

test('enableDialogResize ignores the size kept without restoreSize', () => {
  // (the "Execute script" dialog sizes itself with loadDialogSize())
  const { c, dialog } = loadResize(1400, 900, { [`dialogSize_list`]: '702x402' });
  c.enableDialogResize('#messagebox', { minWidth: 400, minHeight: 250, storageKey: 'list' });
  assert.equal(dialog.width, 800);
  assert.equal(dialog.height, null);
});

test('enableDialogResize limits the size kept to the window', () => {
  const { c, dialog } = loadResize(1000, 600, { [`dialogSize_list`]: '1800x1200' });
  c.enableDialogResize('#messagebox', { minWidth: 400, minHeight: 250, growElement: '#list',
    storageKey: 'list', restoreSize: true });
  const max = c.getDialogMaxSize();
  assert.equal(dialog.width + FRAME, max.width);
  assert.equal(dialog.clientHeight + FRAME, max.height);
});

// ---------------------------------------------------------------------------
// iseMessageBox: the dialogs made resizable
// ---------------------------------------------------------------------------

// initPopup() of a dialog, with the size kept for "editScript" (or none)
function initPopup(id, keptScriptSize) {
  const functions = read('functions.js');
  const context = {
    Class: { create: () => function() {} },
    jQuery: Object.assign(() => ({ draggable() {}, hasClass: () => false }), { extend: Object.assign }),
    $: () => null,
    translateKey: (key) => key,
    WebUI: { getWidth: () => 1400, getHeight: () => 900 },
    window: { innerHeight: 900 },
    document: { body: { offsetWidth: 1400 } },
    screen: { availWidth: 1400 },
    PLATFORM: 'Central',
    getDialogMaxSize: () => ({ width: 1376, height: 876 }),
    loadDialogSize: (key) => (key === 'editScript' ? keptScriptSize || null : null),
    iufVisible: 1, iufReadyState: 2, iufOperated: 4, iufReadable: 8,
    iufWriteable: 16, iufEventable: 32
  };
  vm.runInNewContext(slice(functions, 'ID_EDIT_SYSVAR_VALUE', 'nUA = navigator') +
    slice(functions, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    read('iseMessageBox.js'), context);
  const popup = Object.create(context.iseMessageBox.prototype);
  Object.assign(popup, { id, type: 0, pb: '', title: '', file: '', draggable: true,
    resizable: null, topPercent: null });
  popup.initPopup(id);
  return { c: context, popup };
}

// the ID_* of the dialogs, as functions.js defines them
const IDS = {};
vm.runInNewContext(slice(read('functions.js'), 'ID_EDIT_SYSVAR_VALUE', 'nUA = navigator'), IDS);

// the dialogs with a list or a long content: the element that takes the
// height, which has to be in the page of the dialog, and the key of the size
const RESIZABLE = {
  ID_ROOMS: ['#tableContainer', 'rooms', 'popupPropEditor.htm', 'id="tableContainer"'],
  ID_FUNCTIONS: ['#tableContainer', 'functions', 'popupPropEditor.htm', 'id="tableContainer"'],
  ID_SYS_VARS_SELECTION: ['.CLASS00300', 'sysVarsSelection', 'sysVarsSelection.htm', 'class="CLASS00300"'],
  ID_PROGRAM_CHOOSER: ['.CLASS01300', 'programChooser', 'programChooser.htm', 'class="CLASS01300"'],
  ID_USER_ACCOUNT_CONFIG_ADMIN: ['#userSysVarTbl', 'userAccount', 'userAccountConfigAdmin.htm', 'id="userSysVarTbl"']
};

test('the dialogs with a list are resizable and keep their size', () => {
  for (const [name, [growElement, storageKey, page, marker]] of Object.entries(RESIZABLE)) {
    const { c, popup } = initPopup(IDS[name]);
    assert.ok(popup.resizable, name);
    assert.equal(popup.resizable.growElement, growElement, name);
    assert.equal(popup.resizable.storageKey, storageKey, name);
    assert.equal(popup.resizable.restoreSize, true, name);
    assert.ok(popup.resizable.minWidth > 0 && popup.resizable.minHeight > 0, name);
    assert.ok(popup.resizable.growElementMinHeight > 0, name);
    assert.ok(fs.readFileSync(path.join(MSG_DIR, page), 'latin1').includes(marker), `${name}: ${marker} in ${page}`);
    // (the defaults of setResizable() exist)
    assert.equal(popup.resizable.minWidth, name == 'ID_USER_ACCOUNT_CONFIG_ADMIN' ? c.DIALOG_USER_ACCOUNT_MIN_WIDTH : c.DIALOG_LIST_MIN_WIDTH);
  }
});

test('the other dialogs keep their size', () => {
  for (const name of ['ID_EDIT_SYSVAR_VALUE', 'ID_NEW_SYSVAR', 'ID_INSERT_VALUE', 'ID_TIMEMODULE',
    'ID_TRANSFER_PARAMETERS', 'ID_SET_VALUE_RANGE', 'ID_AUTO_LOGIN_CONFIG']) {
    const { popup } = initPopup(IDS[name]);
    assert.equal(popup.resizable, null, name);
  }
});

test('the script of a program activity opens in the size kept', () => {
  const ID = IDS.ID_EDIT_SCRIPT;
  const { popup } = initPopup(ID);
  // 80% of the window if no size is kept
  assert.equal(popup.width, 1120);
  assert.equal(popup.height, 720);
  assert.equal(popup.resizable.storageKey, 'editScript');
  assert.equal(popup.resizable.growElement, null);
  // the page lays out its editors for the height of the dialog (frameHeight)
  const kept = initPopup(ID, { width: 700, height: 500 }).popup;
  assert.equal(kept.width, 700);
  assert.equal(kept.height, 500);
  assert.match(kept.pb, /string frameHeight = "500";/);
});

test('the script dialog lays out its editors again when resized', () => {
  const { c, popup } = initPopup(IDS.ID_EDIT_SCRIPT);
  const heights = [];
  c.layoutScriptEditors = (height) => heights.push(height);
  popup.resizable.onResize(700, 456);
  assert.deepEqual(heights, [456]);
  // (the page is not loaded yet)
  delete c.layoutScriptEditors;
  popup.resizable.onResize(700, 456);
});

// layoutScriptEditors() of editScript.htm, in a dialog whose content other
// than the editors (title, test values, buttons) is 140px high
function loadEditorLayout() {
  const page = fs.readFileSync(path.join(MSG_DIR, 'editScript.htm'), 'latin1').replace(/\r\n/g, '\n');
  const code = slice(page, '  layoutScriptEditors = function', '  layoutScriptEditors(frameHeight);');
  const sizes = { code: 0, output: 0 };
  const editor = (name) => ({ setSize: (width, height) => { assert.equal(width, '100%'); sizes[name] = height; } });
  const children = () => [{ h: 20 }, { h: 80 + sizes.code + sizes.output }, { h: 40 }];
  const context = {
    scriptLayout: Object.assign(loadScriptLayout(0).dialog, { m_input: editor('code'), m_output: editor('output') }),
    liveLog: { layout: () => 240 }, liveLogHost: { css: (name, value) => { sizes[name] = value; } },
    jQuery: (el) => (el === '#messagebox'
      ? { children: () => ({ not: () => ({ each(fn) { children().forEach((child) => fn.call(child)); } }) }) }
      : { outerHeight: () => el.h })
  };
  vm.runInNewContext(code, context);
  return { layout: context.layoutScriptEditors, sizes };
}

test('the editors of the script take the height left in the dialog', () => {
  const { layout, sizes } = loadEditorLayout();
  layout(640);
  // 500px left: 60% for the code
  assert.deepEqual(sizes, { code: 300, output: 200, 'padding-right': '240px' });
  layout(441);
  assert.equal(sizes.code + sizes.output, 301);
  assert.equal(sizes.output, Math.round(301 * 0.4));
  // never less than 100px for both
  layout(150);
  assert.equal(sizes.code + sizes.output, 100);
});

// ---------------------------------------------------------------------------
// cpMessageBox: the dialogs of the control panel
// ---------------------------------------------------------------------------

// cpMessageBox.enableResize() for a page with or without a DialogGrowArea,
// shown (translated) after the given number of checks
function loadControlPanel(hasArea, shownAfter) {
  const calls = [];
  const timers = [];
  let checks = 0;
  const box = {
    length: 1,
    classes: new Set(['j_translate']),
    display: 'block',
    find: () => ({ length: hasArea ? 1 : 0 }),
    is: () => (++checks > shownAfter),
    removeClass(name) { box.classes.delete(name); return box; },
    css(name, value) { if (name === 'display') { box.display = value; } calls.push(['css', name, value]); return box; }
  };
  const context = {
    Class: { create: () => function() {} },
    jQuery: (sel) => {
      if (sel === '#messagebox .DialogGrowArea') { return { length: hasArea ? 1 : 0 }; }
      return box;
    },
    $: () => null,
    disableDialogResize: () => { calls.push(['disable']); return null; },
    enableDialogResize: (element, options) => {
      calls.push(['enable', options, box.display, box.classes.has('j_translate')]);
    },
    centerMessageBox: () => calls.push(['center']),
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {}
  };
  vm.runInNewContext(slice(read('functions.js'), 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    read('cp_functions.js', CP_JS_DIR), context);
  const dialog = Object.create(context.cpMessageBox.prototype);
  const run = () => { while (timers.length) { timers.shift()(); } };
  return { c: context, dialog, calls, run };
}

test('a dialog of the control panel without DialogGrowArea is not resizable', () => {
  const { dialog, calls, run } = loadControlPanel(false, 0);
  dialog.enableResize('/config/cp_time.cgi');
  run();
  // (a page loaded before into the dialog may have made it resizable)
  assert.deepEqual(calls, [['disable']]);
});

test('a dialog of the control panel with DialogGrowArea keeps its size per page', () => {
  for (const [src, key] of [['/config/cp_software.cgi', 'cp_software'],
    ['/config/cp_maintenance.cgi?sid=@abc@', 'cp_maintenance'],
    ['/configapp/cp_add_device.cgi', 'cp_add_device'],
    // pages of the HMServer, all ending with "show"
    ['/pages/jpages/system/StorageSettings/show', 'StorageSettings'],
    ['/pages/jpages/system/Coupling/show?sid=@abc@', 'Coupling']]) {
    const { dialog, calls, run } = loadControlPanel(true, 0);
    dialog.enableResize(src);
    run();
    const enable = calls.find((call) => call[0] === 'enable');
    assert.ok(enable, src);
    assert.equal(enable[1].storageKey, key);
    assert.equal(enable[1].growElement, '.DialogGrowArea');
    assert.equal(enable[1].restoreSize, true);
    // centered again in its size
    assert.deepEqual(calls.slice(-2), [['css', 'top', ''], ['center']]);
  }
});

test('a dialog of the control panel is made resizable once it is translated', () => {
  const { c, dialog, calls, run } = loadControlPanel(true, 3);
  dialog.enableResize('/config/cp_security.cgi');
  assert.equal(calls.filter((call) => call[0] === 'enable').length, 0);
  run();
  const enable = calls.find((call) => call[0] === 'enable');
  assert.ok(enable);
  // without the class j_translate and the "display: block" of show(), which
  // would replace the column layout of a resizable dialog
  assert.equal(enable[2], '');
  assert.equal(enable[3], false);
  assert.ok(c.DIALOG_SHOW_WAIT_TRIES > 3);
});

test('a dialog of the control panel that is never shown is not made resizable', () => {
  const { c, dialog, calls, run } = loadControlPanel(true, Infinity);
  dialog.enableResize('/config/cp_security.cgi');
  run();
  assert.equal(calls.filter((call) => call[0] === 'enable').length, 0);
  assert.ok(c.DIALOG_SHOW_WAIT_TRIES * c.DIALOG_SHOW_WAIT_INTERVAL <= 5000);
});

test('the pages of the control panel mark the area that takes the height', () => {
  for (const name of ['cp_software.cgi', 'cp_maintenance.cgi', 'cp_security.cgi', 'cp_network.cgi',
    'cp_advancedsettings.cgi']) {
    const page = fs.readFileSync(path.join(CONFIG_DIR, name), 'latin1');
    assert.match(page, /division \{class="DialogGrowArea"\} \{style="height:\d+vh;width:100%;overflow:auto;"\} \{/, name);
  }
});

test('the pages of the control panel without a scroll area get one that takes the height', () => {
  // the time and position settings: as high as its content, at most 80% of
  // the window; the area ends before the buttons
  const time = read('cp_time.cgi', CONFIG_DIR);
  const area = slice(time, 'division {class="DialogGrowArea"} {style="max-height:80vh;width:100%;overflow:auto;"} {\n' +
    '    table {class="popupTable"}', '  division {class="popupControls"}');
  // the area and the table are closed, then the division around them
  assert.equal((area.match(/\{/g) || []).length - (area.match(/\}/g) || []).length, -1);
  assert.match(area, /\n    \}\n    \}\n  \}\n$/);

  // the general settings and the couplings (HMServer)
  for (const name of ['StorageSettingsDialog.ftl', 'CouplingDialog.ftl']) {
    const page = read(name, HMSERVER_PAGES_DIR);
    const part = slice(page, '<div class="CLASS21114 j_translate">', '<div class="popupControls">');
    assert.match(part, /^<div class="CLASS21114 j_translate">\n\t<div class="DialogGrowArea" style="max-height:80vh;width:100%;overflow:auto;">\n\t<table +class="popupTable"/, name);
    assert.match(part, /\n\t<\/table>\n\t<\/div>\n<\/div>\n\n$/, name);
  }
});

// ---------------------------------------------------------------------------
// enableRebuiltDialogResize(): ChannelChooser, MultiChannelChooser
// ---------------------------------------------------------------------------

// the dialog (1000 x 600 or the size kept) in a wrapper at parentLeft/parentTop
function loadRebuilt(size, parentLeft, parentTop) {
  const css = {};
  const calls = [];
  // a border of 1px
  const dialog = {
    length: 1,
    set: {},
    outerWidth: () => size.width,
    outerHeight: () => size.height,
    width(value) { if (value === undefined) { return size.width - 2; } dialog.set.width = value; size.width = value + 2; return dialog; },
    height(value) { if (value === undefined) { return size.height - 2; } dialog.set.height = value; size.height = value + 2; return dialog; },
    offsetParent: () => [{ getBoundingClientRect: () => ({ left: parentLeft, top: parentTop }) }],
    css(values) { Object.assign(css, values); return dialog; }
  };
  const text = read('functions.js');
  const context = {
    WebUI: { getWidth: () => 1400, getHeight: () => 900 },
    jQuery: Object.assign(() => dialog, { extend: Object.assign }),
    enableDialogResize: (element, options) => calls.push(options)
  };
  vm.runInNewContext(slice(text, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    slice(text, 'getDialogShiftIntoWindow = function', '/**\n * Size of a dialog') +
    slice(text, 'enableRebuiltDialogResize = function', 'saveDlgResult = function'), context);
  return { c: context, css, calls, dialog };
}

test('a rebuilt dialog is resizable in the size kept', () => {
  const { c, calls } = loadRebuilt({ width: 1000, height: 600 }, 0, 0);
  c.enableRebuiltDialogResize('#ChannelChooserDialog', null, { minWidth: 700, minHeight: 300, storageKey: 'channelChooser' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].restoreSize, true);
  assert.equal(calls[0].storageKey, 'channelChooser');
  assert.equal(calls[0].minWidth, 700);
});

test('a dialog opened is centered in the size it has', () => {
  const { c, css } = loadRebuilt({ width: 900, height: 650 }, 0, 0);
  c.enableRebuiltDialogResize('#ChannelChooserDialog', null, {});
  assert.deepEqual(css, { left: '50%', top: '50%', marginLeft: '-450px', marginTop: '-325px' });
});

test('a dialog built again keeps the place of the dialog it replaces', () => {
  // (e.g. moved by its title before a filter was set)
  const { c, css } = loadRebuilt({ width: 1000, height: 600 }, 10, 20);
  c.enableRebuiltDialogResize('#ChannelChooserDialog', { left: 80, top: 90, width: 700, height: 400 }, {});
  assert.deepEqual(css, { position: 'absolute', marginLeft: '0px', marginTop: '0px', left: '70px', top: '70px' });
});

test('a dialog built again keeps the size of the dialog it replaces', () => {
  // (not the size kept, which the browser may not have saved)
  const { c, calls, dialog } = loadRebuilt({ width: 1000, height: 600 }, 0, 0);
  c.enableRebuiltDialogResize('#ChannelChooserDialog', { left: 80, top: 90, width: 702, height: 402 }, { storageKey: 'channelChooser' });
  assert.deepEqual(dialog.set, { width: 700, height: 400 });
  assert.equal(calls[0].restoreSize, false);
  assert.equal(calls[0].storageKey, 'channelChooser');
});

test('a dialog built again stays within the window', () => {
  const { c, css } = loadRebuilt({ width: 700, height: 400 }, 0, 0);
  const margin = c.DIALOG_VIEWPORT_MARGIN;
  c.enableRebuiltDialogResize('#ChannelChooserDialog', { left: 1000, top: -50, width: 700, height: 400 }, {});
  assert.equal(css.left, (1400 - margin - 700) + 'px');
  assert.equal(css.top, margin + 'px');
});

// updateView() and close() of a channel selection, with stubs for the
// template and the rest of the WebUI
function loadChooser(file, name) {
  const calls = [];
  let dialogRect = null;
  const layer = { innerHTML: '' };
  const jq = { show() {}, each() {}, length: 0 };
  const context = {
    Singleton: { create: (proto) => proto },
    Element: { setStyle() {} },
    jQuery: () => jq,
    $: (id) => {
      if (id !== name + 'Dialog' || !dialogRect) { return null; }
      return { getBoundingClientRect: () => dialogRect };
    },
    translateJSTemplate() {}, translatePage() {}, translateKey: (k) => k,
    DeviceList: { updateDeviceStatus() {} },
    Layer: { remove: () => calls.push(['remove']) },
    picDivHide() {}, jg_250: null,
    disableDialogResize: (element) => { calls.push(['disable', element]); return null; },
    enableRebuiltDialogResize: (element, rect, options) => calls.push(['enable', element, rect, options, layer.innerHTML]),
    DIALOG_CHANNEL_CHOOSER_MIN_WIDTH: 700, DIALOG_CHANNEL_CHOOSER_MIN_HEIGHT: 300
  };
  vm.runInNewContext(read(file, DIALOG_JS_DIR), context);
  const chooser = context[name];
  Object.assign(chooser, { layer, template: { process: () => 'rendered' }, filter: (c) => c, sort: (c) => c, channels: [] });
  return { chooser, calls, setRect: (rect) => { dialogRect = rect; } };
}

for (const [file, name, key] of [['channelchooser.js', 'ChannelChooser', 'channelChooser'],
  ['multichannelchooser.js', 'MultiChannelChooser', 'multiChannelChooser']]) {
  test(`${name}: resizable when shown, in the size and place it had when built again`, () => {
    const { chooser, calls, setRect } = loadChooser(file, name);
    chooser.updateView();
    // shown: centered
    let enable = calls.find((call) => call[0] === 'enable');
    assert.equal(enable[1], `#${name}Dialog`);
    assert.equal(enable[2], null);
    assert.equal(enable[3].storageKey, key);
    assert.equal(enable[3].minWidth, 700);
    assert.equal(enable[4], 'rendered');

    // built again after a filter or sort: the place of the dialog before
    calls.length = 0;
    setRect({ left: 80, top: 90, width: 700, height: 400 });
    chooser.updateView();
    assert.equal(calls[0][0], 'disable');
    enable = calls.find((call) => call[0] === 'enable');
    assert.deepEqual(enable[2], { left: 80, top: 90, width: 700, height: 400 });
  });

  test(`${name}: the resize ends when it is closed`, () => {
    const { chooser, calls } = loadChooser(file, name);
    chooser.close();
    assert.deepEqual(calls, [['disable', `#${name}Dialog`], ['remove']]);
  });

  test(`${name}: its parts follow the size of the dialog`, () => {
    const cssName = name.toLowerCase() + '.css';
    const css = fs.readFileSync(path.join(CSS_DIR, cssName), 'latin1').replace(/\r\n/g, '\n');
    const rule = (id) => {
      const match = css.match(new RegExp(`#${id} \\{([^}]*)\\}`));
      assert.ok(match, id);
      return Object.fromEntries(match[1].replace(/\/\*[\s\S]*?\*\//g, '').split(';')
        .map((p) => p.split(':').map((v) => v.trim())).filter((p) => p[0]));
    };
    assert.equal(rule(`${name}Dialog`).width, '1000px');
    assert.equal(rule(`${name}Dialog`).height, '600px');
    for (const part of ['Title', 'Content', 'Footer']) {
      const r = rule(name + part);
      assert.equal(r.left, '2px', part);
      assert.equal(r.right, '2px', part);
      assert.equal(r.width, undefined, part);
    }
    // in 1000 x 600 the list keeps its height, the footer its place
    const content = rule(name + 'Content');
    assert.equal(600 - parseInt(content.top, 10) - parseInt(content.bottom, 10), name === 'ChannelChooser' ? 522 : 520);
    assert.equal(rule(name + 'Footer').bottom, '2px');
    // the buttons on the right stay left of the grip (16px), but never over
    // the buttons on the left: a narrow dialog scrolls its footer
    const place = (button) => {
      const r = rule(name + button);
      const match = /^max\((\d+)px, calc\(100% - (\d+)px\)\)$/.exec(r.left || '');
      assert.ok(match, `${button}: ${r.left}`);
      assert.equal(r.right, undefined, button);
      return { lowest: parseInt(match[1], 10), fromRight: parseInt(match[2], 10), width: parseInt(r.width, 10) + 2 };
    };
    const reset = place('ResetFiltersButton'), virtual = place('VirtualButton');
    assert.ok(reset.fromRight - reset.width >= 16);
    assert.ok(virtual.fromRight - virtual.width >= reset.fromRight);
    const leftEnd = name === 'ChannelChooser' ? 4 + 102 : 109 + 102;
    assert.ok(virtual.lowest > leftEnd);
    assert.ok(reset.lowest >= virtual.lowest + virtual.width);
    // in 1000 x 600 (footer 996px) at their former places, right: 224px and 19px
    assert.equal(996 - Math.max(virtual.lowest, 996 - virtual.fromRight) - virtual.width, 224);
    assert.equal(996 - Math.max(reset.lowest, 996 - reset.fromRight) - reset.width, 19);
    assert.equal(rule(name + 'Footer')['overflow-x'], 'auto');
  });
}

// ---------------------------------------------------------------------------
// dialogs on a layer: DeviceConfigDialog, ChannelConfigDialog, EulaDialog,
// FirstSecurityDialog
// ---------------------------------------------------------------------------

// the properties of the CSS rule of selector in the given file
function cssRule(file, selector) {
  const css = fs.readFileSync(path.join(CSS_DIR, file), 'latin1').replace(/\r\n/g, '\n');
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`));
  assert.ok(match, selector);
  return Object.fromEntries(match[1].replace(/\/\*[^*]*\*\//g, '').split(';')
    .map((p) => p.split(':').map((v) => v.trim())).filter((p) => p[0]));
}

// a jQuery stub that accepts every call
function anyJQuery(calls) {
  const object = new Proxy({}, {
    get(target, key) {
      if (key === 'height') { return () => 100; }
      if (key === 'is') { return () => false; }
      if (key === 'length') { return 1; }
      return (...args) => { if (calls) { calls.push([key, ...args]); } return object; };
    }
  });
  return object;
}

// show() and close() of DeviceConfigDialog or ChannelConfigDialog
function loadConfigDialog(file, name) {
  const calls = [];
  const context = {
    Singleton: { create: (proto) => proto },
    TrimPath: { parseTemplate: () => ({ process: () => 'rendered' }) },
    CHANNEL_CONFIG_DIALOG_JST: '', DEVICE_CONFIG_DIALOG_JST: '',
    document: { createElement: () => ({}) },
    Layer: { add: () => calls.push(['add']), remove: () => calls.push(['remove']) },
    jQuery: () => anyJQuery(),
    translateJSTemplate: () => calls.push(['translate']), translatePage() {}, translateKey: (k) => k,
    isNonCCUDevice: () => false,
    RoomList: { list: () => ({ ex_sortBy: () => [] }) },
    SubsectionList: { list: () => ({ ex_sortBy: () => [] }) },
    disableDialogResize: (element) => { calls.push(['disable', element]); return null; },
    enableRebuiltDialogResize: (element, rect, options) => calls.push(['enable', element, rect, options]),
    DIALOG_CONFIG_MIN_WIDTH: 800, DIALOG_CONFIG_MIN_HEIGHT: 300
  };
  vm.runInNewContext(read(file, DIALOG_JS_DIR), context);
  const dialog = context[name];
  dialog.initialize();
  return { dialog, calls };
}

for (const [file, name, key, height, cssFile] of [
  ['channelconfigdialog.js', 'ChannelConfigDialog', 'channelConfigDialog', 600, 'channelconfigdialog.css'],
  ['deviceconfigdialog.js', 'DeviceConfigDialog', 'deviceConfigDialog', 470, 'deviceconfigdialog.css']]) {
  test(`${name}: resizable when shown, the resize ends when it is closed`, () => {
    const { dialog, calls } = loadConfigDialog(file, name);
    const item = { typeName: 'HmIP-BROLL', deviceType: { id: 'HmIP-BROLL' }, channels: { each() {} } };
    dialog.show(item, () => {});
    const enable = calls.find((call) => call[0] === 'enable');
    assert.ok(enable);
    // once its content is there and translated, centered in the size kept
    assert.ok(calls.indexOf(enable) > calls.findIndex((call) => call[0] === 'translate'));
    assert.equal(enable[1], `#${name}`);
    assert.equal(enable[2], null);
    assert.equal(enable[3].storageKey, key);
    assert.equal(enable[3].minWidth, 800);
    assert.equal(enable[3].minHeight, 300);

    calls.length = 0;
    dialog.close(0);
    assert.deepEqual(calls, [['disable', `#${name}`], ['remove']]);
  });

  test(`${name}: its parts follow the size of the dialog`, () => {
    assert.equal(cssRule(cssFile, `#${name}`).width, '800px');
    assert.equal(cssRule(cssFile, `#${name}`).height, height + 'px');
    for (const part of ['Title', 'Content', 'Footer']) {
      const r = cssRule(cssFile, `#${name}${part}`);
      assert.equal(r.left, '2px', part);
      assert.equal(r.right, '2px', part);
      assert.equal(r.width, undefined, part);
    }
    // in its size by default, the content keeps its height, the footer its place
    const content = cssRule(cssFile, `#${name}Content`);
    assert.equal(height - parseInt(content.top, 10) - parseInt(content.bottom, 10), height === 600 ? 520 : 391);
    assert.equal(content.overflow, 'auto');
    assert.equal(cssRule(cssFile, `#${name}Footer`).bottom, '2px');
    // the OK button stays left of the grip (16px)
    const ok = cssRule(cssFile, `#${name}OkButton`);
    assert.equal(ok.left, undefined);
    assert.ok(parseInt(ok.right, 10) >= 16);
    // the main column takes the width, at least its former 480px
    const main = cssRule(cssFile, `#${name}ContentMain`);
    assert.equal(main.width, undefined);
    assert.equal(main['min-width'], '480px');
    assert.equal(main.right, '16px');
  });
}

// a dialog of EulaDialog or FirstSecurityDialog shown and closed, with DOM
// and jQuery stubs
function loadEulaDialog(file, name) {
  const calls = [];
  const children = {};
  const element = () => ({ appendChild() {}, style: {} });
  const context = {
    Class: { create: createClass },
    document: { createElement: element, createTextNode: (text) => ({ text }) },
    Layer: { add() {}, remove: () => calls.push(['remove']) },
    translateKey: (k) => k,
    homematic() {},
    userId: 1,
    jQuery: (selector) => {
      if (selector && selector.__dialog === true) {
        return { children: (sel) => anyJQuery(children[sel] = children[sel] || []) };
      }
      return anyJQuery();
    },
    disableDialogResize: (element) => { calls.push(['disable', element]); return null; },
    enableRebuiltDialogResize: (element, rect, options) => calls.push(['enable', element, rect, options]),
    DIALOG_LIST_MIN_WIDTH: 400, DIALOG_LIST_MIN_HEIGHT: 250
  };
  // the dialog element is recognized by the stub of jQuery
  const createElement = context.document.createElement;
  context.document.createElement = (tag) => {
    const e = createElement(tag);
    Object.defineProperty(e, 'className', { set(v) { if (v === 'EulaDialog') { e.__dialog = true; } }, get() { return ''; } });
    return e;
  };
  vm.runInNewContext(read('euladialog.js', DIALOG_JS_DIR) +
    (file === 'euladialog.js' ? '' : read(file, DIALOG_JS_DIR)), context);
  const dialog = new context[name]('title', 'text', () => {});
  return { dialog, calls, children };
}

for (const [file, name, key] of [['euladialog.js', 'EulaDialog', 'eulaDialog'],
  ['firstsecuritydialog.js', 'FirstSecurityDialog', 'firstSecurityDialog']]) {
  test(`${name}: resizable when shown, its text takes the height`, () => {
    const { dialog, calls, children } = loadEulaDialog(file, name);
    const enable = calls.find((call) => call[0] === 'enable');
    assert.ok(enable);
    assert.ok(enable[1].children, 'the dialog element');
    assert.equal(enable[2], null);
    assert.equal(enable[3].storageKey, key);
    assert.equal(enable[3].minWidth, 400);
    assert.equal(enable[3].minHeight, 250);
    // the height of the text and the place of the footer set when shown are
    // replaced by the rules of the resizable dialog
    // (as JSON: the object belongs to the other context)
    assert.deepEqual(JSON.parse(JSON.stringify(children['.EulaDialogContentWrapper'])), [['css', { height: '', overflow: '' }]]);
    assert.deepEqual(children['.EulaDialogFooter'], [['css', 'top', '']]);

    calls.length = 0;
    dialog.close(0);
    assert.equal(calls[0][0], 'disable');
    assert.equal(calls[0][1], dialog.m_dialog);
    assert.equal(calls[1][0], 'remove');
  });
}

test('the license and the security hint: their parts follow the size of the dialog', () => {
  for (const part of ['.EulaDialogTitle', '.EulaDialogContentWrapper', '.EulaDialogFooter']) {
    const r = cssRule('euladialog.css', part);
    assert.equal(r.left, '2px', part);
    assert.equal(r.right, '2px', part);
    assert.equal(r.width, undefined, part);
  }
  // resizable: the text above the footer, which stays at the bottom
  const footer = cssRule('euladialog.css', '.EulaDialogFooter');
  const text = cssRule('euladialog.css', '.EulaDialog.DialogResizable > .EulaDialogContentWrapper');
  assert.equal(parseInt(text.bottom, 10), parseInt(footer.height, 10) + 4);
  assert.equal(text.overflow, 'auto');
  const resizableFooter = cssRule('euladialog.css', '.EulaDialog.DialogResizable > .EulaDialogFooter');
  assert.equal(resizableFooter.top, 'auto');
  assert.equal(resizableFooter.bottom, '2px');
  // the button on the right stays left of the grip (16px)
  const no = cssRule('euladialog.css', '.EulaDialog_noButton');
  assert.equal(no.left, undefined);
  assert.ok(parseInt(no.right, 10) >= 16);
});

// ---------------------------------------------------------------------------
// iseMessageBox.applyTopInViewport(): the user account dialog
// ---------------------------------------------------------------------------

// the dialog of the given height at top (px in the window); css("top") is its
// offset from where #centerbox puts it
function placeTop(height, windowHeight) {
  let offset = 0;
  const base = 300;
  const box = {
    0: { getBoundingClientRect: () => ({ top: base + offset, height }) },
    css(name, value) {
      if (value === undefined) { return offset + 'px'; }
      offset = parseFloat(value); return box;
    }
  };
  const text = read('functions.js');
  const context = {
    Class: { create: () => function() {} },
    jQuery: Object.assign(() => box, { extend: Object.assign }),
    WebUI: { getWidth: () => 1400, getHeight: () => windowHeight }
  };
  vm.runInNewContext(slice(text, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    slice(text, 'getDialogShiftIntoWindow = function', '/**\n * Size of a dialog') +
    read('iseMessageBox.js'), context);
  const popup = Object.create(context.iseMessageBox.prototype);
  popup.setTopInViewport(10);
  popup.applyTopInViewport();
  return { top: base + offset, margin: context.DIALOG_VIEWPORT_MARGIN };
}

test('the user account dialog is placed 10% below the top edge', () => {
  assert.equal(placeTop(720, 900).top, 90);
});

test('the user account dialog moves up if its size kept does not fit below', () => {
  const { top, margin } = placeTop(876, 900);
  assert.equal(top, margin);
  assert.ok(top + 876 <= 900 - margin);
  // just fits: stays at 10%
  assert.equal(placeTop(900 - 90 - 12, 900).top, 90);
});

// ---------------------------------------------------------------------------
// UI.Frame.setResizable(): the firewall dialog
// ---------------------------------------------------------------------------

// Class.create() of Prototype as far as the UI classes need it
function createClass(parent, methods) {
  if (!methods) { methods = parent; parent = null; }
  const klass = function() { this.initialize.apply(this, arguments); };
  Object.assign(klass.prototype, parent ? parent.prototype : {}, methods);
  return klass;
}

function element() {
  return { style: {}, className: '', children: [], appendChild(child) { this.children.push(child); } };
}

// a UI.Frame (content 500 x 720) at left/top (default 350/10) in a window of
// windowWidth x windowHeight (default 1400 x 900), made resizable with the
// given options and the size kept (null: none); returns the frame, the
// options of jQuery UI resizable (also those set later), the sizes passed to
// onResize, the storage written, the window (its size can be changed) and
// windowResize(), which sends a resize event of the window
function loadFrame(options, keptSize, left, top, windowWidth, windowHeight) {
  const resizable = {};
  const win = { width: windowWidth || 1400, height: windowHeight || 900 };
  const windowHandlers = [];
  const classes = [];
  const sizes = [];
  const stored = {};
  const minimums = [];
  const context = {
    UI: { Container: createClass({}) },
    Class: { create: createClass },
    Element: { setStyle: (el, style) => Object.assign(el.style, style) },
    Event: { observe: () => {} },
    document: { createElement: element, createTextNode: (text) => ({ text }) },
    jQuery: Object.assign((target) => ({
      addClass(names) { classes.push(...names.split(' ')); return this; },
      resizable(first, second) { Object.assign(resizable, first === 'option' ? second : first); return this; },
      children() { return { removeClass() { return this; }, addClass() { return this; } }; },
      on(type, handler) { if (target === context.window) { windowHandlers.push(handler); } return this; },
      off(type, handler) { const i = windowHandlers.indexOf(handler); if (i >= 0) { windowHandlers.splice(i, 1); } return this; }
    }), { extend: Object.assign, contains: () => true }),
    window: {},
    DIALOG_SIZE_STORAGE_PREFIX: 'dialogSize_',
    loadDialogSize: (key, minWidth, minHeight) => { minimums.push([key, minWidth, minHeight]); return keptSize; },
    localStorage: { setItem: (key, value) => { stored[key] = value; } },
    WebUI: { getWidth: () => win.width, getHeight: () => win.height }
  };
  context.document.documentElement = {};
  const functions = read('functions.js');
  vm.runInNewContext(slice(functions, 'DIALOG_VIEWPORT_MARGIN ', 'GROUPASSIGNMENT') +
    slice(functions, 'getDialogMaxSize = function', '/**\n * Size of a dialog') +
    read('frame.js', UI_JS_DIR), context);
  const frame = new context.UI.Frame().setContentSize(500, 720);
  const frameElement = frame.m_element;
  frameElement.style.left = (left === undefined ? 350 : left) + 'px';
  frameElement.style.top = (top === undefined ? 10 : top) + 'px';
  frameElement.getBoundingClientRect = () => {
    const l = parseFloat(frameElement.style.left), t = parseFloat(frameElement.style.top);
    const w = parseFloat(frameElement.style.width), h = parseFloat(frameElement.style.height);
    return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h };
  };
  frame.setResizable(Object.assign({
    minHeight: 300,
    onResize: (width, height) => sizes.push([width, height])
  }, options));
  const windowResize = () => windowHandlers.slice().forEach((handler) => handler({ target: context.window }));
  return { frame, resizable, classes, sizes, stored, minimums, win, windowResize };
}

test('a resizable frame keeps its minimum size and lays out its content once', () => {
  const { frame, resizable, classes, sizes } = loadFrame({}, null);
  assert.equal(resizable.handles, 'se');
  // the minimum of the content area, the width by default the one it has,
  // plus border and title
  assert.equal(resizable.minWidth, 500 + 4);
  assert.equal(resizable.minHeight, 300 + 26);
  assert.ok(classes.includes('UIFrameResizable'));
  assert.ok(classes.includes('DialogResizable'));
  assert.deepEqual(sizes, [[500, 720]]);
  assert.equal(frame.getWidth(), 504);
  assert.equal(frame.getHeight(), 746);
});

test('a resizable frame gives its content area the size set by the grip and keeps it', () => {
  const { frame, resizable, sizes, stored } = loadFrame({ storageKey: 'test' }, null);
  resizable.resize(null, { size: { width: 704, height: 846 } });
  assert.deepEqual(sizes.at(-1), [700, 820]);
  assert.equal(frame.getContentWidth(), 700);
  assert.equal(frame.getContentHeight(), 820);
  assert.deepEqual(stored, {});
  resizable.stop(null, { size: { width: 604, height: 346 } });
  assert.deepEqual(sizes.at(-1), [600, 320]);
  assert.deepEqual(stored, { dialogSize_test: '604x346' });
});

test('a resizable frame without storageKey keeps no size', () => {
  const { resizable, stored, minimums } = loadFrame({}, { width: 800, height: 600 });
  resizable.stop(null, { size: { width: 604, height: 346 } });
  assert.deepEqual(stored, {});
  assert.deepEqual(minimums, []);
});

test('a resizable frame opens in the size kept', () => {
  const { frame, sizes, minimums } = loadFrame({ storageKey: 'test' }, { width: 804, height: 626 });
  assert.deepEqual(minimums, [['test', 504, 326]]);
  assert.deepEqual(sizes, [[800, 600]]);
  assert.equal(frame.getWidth(), 804);
  assert.equal(frame.getHeight(), 626);
  // within the window: stays where it was placed
  assert.equal(frame.m_element.style.left, '350px');
  assert.equal(frame.m_element.style.top, '10px');
});

test('a resizable frame placed for its size before is moved into the window', () => {
  // placed at 350 for 504px in a window 1200px wide, kept 1104px wide
  const { frame } = loadFrame({ storageKey: 'test' }, { width: 1104, height: 700 }, 350, 10, 1200);
  assert.equal(frame.getWidth(), 1104);
  assert.equal(frame.m_element.style.left, (1200 - 12 - 1104) + 'px');
  // (and keeps the margin to the window edge at the top as well)
  assert.equal(frame.m_element.style.top, '12px');
  // without a size kept as well, if a part of it is outside
  const other = loadFrame({ storageKey: 'test' }, null, 1000, 10, 1200).frame;
  assert.equal(other.m_element.style.left, (1200 - 12 - 504) + 'px');
});

test('the grip of a resizable frame may not leave the window', () => {
  // at 350/10 in 1400 x 900: up to 12px from the right edge, and at most
  // the height of the window less 12px on each side
  const { resizable } = loadFrame({}, null);
  resizable.start();
  assert.equal(resizable.maxWidth, 1400 - 12 - 350);
  assert.equal(resizable.maxHeight, 900 - 2 * 12);
  assert.equal(resizable.minWidth, 504);
  // placed partly outside: moved in, then up to the right edge
  const near = loadFrame({}, null, 1100, 10);
  assert.equal(near.frame.m_element.style.left, (1400 - 12 - 504) + 'px');
  near.resizable.start();
  assert.equal(near.resizable.maxWidth, 504);
  assert.equal(near.resizable.minWidth, 504);
});

test('a resizable frame stays within a smaller window without changing the size kept', () => {
  const { frame, sizes, stored, win, windowResize } = loadFrame({ storageKey: 'test' }, null, 450, 10);
  // made 938 x 776 by the grip and kept
  frame.setContentSize(934, 750);
  assert.equal(frame.getWidth(), 938);
  // the window gets smaller: the frame smaller and moved into it
  win.width = 1000; win.height = 700;
  windowResize();
  assert.equal(frame.getWidth(), 938);
  assert.equal(frame.getHeight(), 700 - 24);
  assert.deepEqual(sizes.at(-1), [934, 700 - 24 - 26]);
  assert.equal(frame.m_element.style.left, (1000 - 12 - 938) + 'px');
  assert.equal(frame.m_element.style.top, '12px');
  assert.deepEqual(stored, {});
});

test('a resizable frame higher than the window gets smaller when opened', () => {
  // the firewall dialog (746px) in a window 700px high
  const { frame, sizes } = loadFrame({}, null, 350, 10, 1400, 700);
  assert.equal(frame.getHeight(), 700 - 24);
  assert.deepEqual(sizes.at(-1), [500, 700 - 24 - 26]);
  // within the window at its place
  assert.equal(frame.m_element.style.top, '10px');
});

// a component of the firewall dialog: records its position and size
function component() {
  const c = { pos: null, width: null, height: null };
  return new Proxy(c, {
    get(target, key, proxy) {
      if (key in target) { return target[key]; }
      if (key === 'setPosition') { return (x, y) => { target.pos = [x, y]; return proxy; }; }
      if (key === 'setWidth') { return (w) => { target.width = w; return proxy; }; }
      if (key === 'setHeight') { return (h) => { target.height = h; return proxy; }; }
      if (key === 'getElement') { return () => element(); }
      return () => proxy;
    }
  });
}

// the firewall dialog with stubs of its components; returns the dialog, the
// options of setResizable() of its frame and all texts and images
function loadFirewallDialog() {
  const made = { Text: [], Image: [] };
  let resizeOptions = null;
  const ui = {};
  for (const name of ['ListBox', 'Textarea', 'Text', 'Image', 'Button']) {
    ui[name] = function() { const c = component(); if (made[name]) { made[name].push(c); } return c; };
  }
  ui.Frame = function() {
    const frame = component();
    return new Proxy({}, {
      get(target, key, proxy) {
        if (key === 'setResizable') { return (opts) => { resizeOptions = opts; return proxy; }; }
        if (key === 'add') { return () => proxy; }
        return (...args) => { const r = frame[key](...args); return r === frame ? proxy : r; };
      }
    });
  };
  const context = {
    UI: ui,
    Class: { create: createClass },
    WebUI: { getWidth: () => 1400, getHeight: () => 900 },
    document: { createElement: element },
    Layer: { add: () => {} },
    translateKey: (key) => key,
    homematic: () => null,
    jQuery: () => ({ data() { return this; }, powerTip() { return this; } })
  };
  vm.runInNewContext(read('firewallconfigdialog.js', DIALOG_JS_DIR), context);
  const dialog = new context.FirewallConfigDialog();
  return { dialog, resizeOptions, made, c: context };
}

test('the firewall dialog is resizable and keeps its size', () => {
  const { resizeOptions, c } = loadFirewallDialog();
  assert.equal(resizeOptions.minWidth, c.FirewallConfigDialog.CONTENT_WIDTH);
  assert.equal(resizeOptions.minHeight, 300);
  assert.equal(resizeOptions.storageKey, 'FirewallConfigDialog');
  assert.equal(typeof resizeOptions.onResize, 'function');
});

test('the firewall dialog keeps its layout in its original size', () => {
  const { dialog, resizeOptions } = loadFirewallDialog();
  resizeOptions.onResize(500, 720);
  assert.deepEqual(dialog.m_portListBox.pos, [320, 10]);
  assert.deepEqual(dialog.m_mediolaListBox.pos, [320, 220]);
  assert.deepEqual([...dialog.m_helpImages].map((i) => i.pos), [[475, 75], [475, 145], [475, 215]]);
  assert.deepEqual([...dialog.m_wideTexts].map((t) => t.width), [480, 480, 480, 480]);
  assert.equal(dialog.m_ipTextArea.width, 480);
  assert.equal(dialog.m_ipTextArea.height, 100);
  assert.deepEqual(dialog.m_ipHintText.pos, [10, 630]);
  assert.deepEqual(dialog.m_cancelButton.pos, [10, 690]);
  assert.deepEqual(dialog.m_okButton.pos, [340, 690]);
});

test('the firewall dialog gives the width to its texts and the height to the IP addresses', () => {
  const { dialog, resizeOptions, made } = loadFirewallDialog();
  resizeOptions.onResize(700, 820);
  // the selections, help icons and the OK button at the right edge
  for (const box of [dialog.m_portListBox, dialog.m_xmlrpcListBox, dialog.m_hmscriptListBox, dialog.m_mediolaListBox]) {
    assert.equal(box.pos[0], 520);
  }
  assert.deepEqual([...dialog.m_helpImages].map((i) => i.pos), [[675, 75], [675, 145], [675, 215]]);
  // all help icons of the dialog are among them, the hints over the whole width
  assert.equal(made.Image.length, 3);
  assert.deepEqual([...dialog.m_wideTexts].map((t) => t.width), [680, 680, 680, 680]);
  assert.equal(dialog.m_portTextArea.width, 680);
  assert.equal(dialog.m_portTextArea.height, 100);
  assert.equal(dialog.m_ipTextArea.width, 680);
  assert.equal(dialog.m_ipTextArea.height, 200);
  assert.deepEqual(dialog.m_ipHintText.pos, [10, 730]);
  assert.equal(dialog.m_ipHintText.width, 680);
  assert.deepEqual(dialog.m_cancelButton.pos, [10, 790]);
  assert.deepEqual(dialog.m_okButton.pos, [540, 790]);
});

test('the firewall dialog smaller than its layout keeps it and scrolls', () => {
  const { dialog, resizeOptions } = loadFirewallDialog();
  resizeOptions.onResize(500, 300);
  assert.deepEqual(dialog.m_okButton.pos, [340, 690]);
  assert.equal(dialog.m_ipTextArea.height, 100);
  const css = read('ui.css', CSS_DIR);
  assert.match(css, /\.UIFrameResizable > \.UIFrameContent \{\n  overflow: auto;\n\}/);
});
