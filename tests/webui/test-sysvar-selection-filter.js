#!/usr/bin/env node
// Tests for the filters of the system variable selection of the program
// editor (src/webui/rega/www/pages/msg/sysVarsSelection.htm) and of
// "Einstellungen" - "Systemvariablen": the variable type filter is saved in
// localStorage, restored on ContentLoaded and removed by "Filter
// zuruecksetzen" (src/webui/www_source/ise/js/iseFilter.js), and the loader
// of the selection (src/webui/www_source/ise/js/sysVarsPopupLoader.js)
// applies the filter while it builds the table, ignores the answers of a
// loader that was replaced and stops when the selection was closed.
// iseFilter.js and sysVarsPopupLoader.js are run with stubs for Prototype
// and the DOM.
// Run with: node --test tests/webui/test-sysvar-selection-filter.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js');
const FILTER = fs.readFileSync(path.join(JS, 'iseFilter.js'), 'latin1');
const LOADER = fs.readFileSync(path.join(JS, 'sysVarsPopupLoader.js'), 'latin1');
const PAGE = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www',
  'pages', 'msg', 'sysVarsSelection.htm'), 'latin1');

const CHECKBOXES = ['cbLogic', 'cbValueList', 'cbNumber', 'cbAlarm', 'cbString'];

function makeElement(id) {
  return {
    id, checked: false, value: '', style: {}, clicks: 0, onClick: null, hidden: false,
    click() { this.clicks++; if (this.onClick) { this.onClick(); } },
    hide() { this.hidden = true; },
    show() { this.hidden = false; },
  };
}

function makeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

// A WebUI page with the variable type filter of the given filter object.
function makePage({ withSetButton = true } = {}) {
  const elements = {};
  for (const id of [...CHECKBOXES, 'btnFilterVarType']) {
    elements[id] = makeElement(id);
  }
  const setBtn = withSetButton ? makeElement('setBtn') : null;
  const subscribers = {};
  const selectors = [];
  const requests = [];
  const context = {
    console: { error() {}, log() {} },
    localStorage: makeStorage(),
    elements,
    setBtn,
    selectors,
    requests,
    Class: { create: () => function () { this.initialize.apply(this, arguments); } },
    eQ3: { HomeMatic: { Event: {
      subscribe: (t, f) => { (subscribers[t] = subscribers[t] || []).push(f); },
      unsubscribe: (t, f) => { subscribers[t] = (subscribers[t] || []).filter((x) => x !== f); },
      fire: (e) => { (subscribers[e.type] || []).slice().forEach((f) => f(e)); },
    } } },
    document: {
      querySelector: (sel) => { selectors.push(sel); return setBtn; },
      querySelectorAll: () => [],
    },
    $: (id) => (typeof id === 'string' ? (elements[id] || null) : id),
    conInfo: () => {},
    SessionId: 'SID',
    ReGa: { encode: (s) => s },
    Ajax: { Request: function (url, opts) { requests.push({ url, opts }); } },
  };
  vm.createContext(context);
  vm.runInContext(FILTER, context, { filename: 'iseFilter.js' });
  return context;
}

function stored(ctx, pageId) {
  const value = ctx.localStorage.getItem('iseVarTypeFilters_' + pageId);
  return value === null ? null : JSON.parse(value);
}

test('setting the variable type filter saves it and marks its button', () => {
  const ctx = makePage();
  const flt = vm.runInContext('new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  ctx.elements.cbNumber.checked = true;
  ctx.elements.cbAlarm.checked = true;
  ctx.setAFilter(flt, 'vartypes');
  assert.deepEqual(stored(ctx, 'fltSVS'),
    { cbLogic: false, cbValueList: false, cbNumber: true, cbAlarm: true, cbString: false });
  assert.equal(ctx.elements.btnFilterVarType.style.color, 'red');
  assert.equal(flt.bTypeNumber, true);
});

test('setting no variable type removes the saved filter and the mark', () => {
  const ctx = makePage();
  const flt = vm.runInContext('new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  ctx.elements.cbString.checked = true;
  ctx.setAFilter(flt, 'vartypes');
  ctx.elements.cbString.checked = false;
  ctx.setAFilter(flt, 'vartypes');
  assert.equal(stored(ctx, 'fltSVS'), null);
  assert.equal(ctx.elements.btnFilterVarType.style.color, '');
});

test('ContentLoaded restores the saved checkboxes and sets the filter of its page', () => {
  const ctx = makePage();
  ctx.localStorage.setItem('iseVarTypeFilters_fltSYV',
    JSON.stringify({ cbNumber: true, cbAlarm: 'yes', cbLogic: false }));
  ctx.elements.cbLogic.checked = true;
  vm.runInContext('new iseFilter("fltSYV", FLT_OBJ_TYP_VARS)', ctx);
  assert.equal(ctx.setBtn.clicks, 0, 'restored before ContentLoaded');
  ctx.eQ3.HomeMatic.Event.fire({ type: 'ContentLoaded' });
  assert.equal(ctx.setBtn.clicks, 1);
  assert.equal(ctx.elements.cbNumber.checked, true);
  assert.equal(ctx.elements.cbAlarm.checked, false, 'only a stored true sets a checkbox');
  assert.equal(ctx.elements.cbLogic.checked, false);
  assert.ok(ctx.selectors.some((s) => s.includes('#btnFilterVarTypeSub') && s.includes('fltSYV')),
    'the set button is looked up by the page ID of the filter');
  ctx.eQ3.HomeMatic.Event.fire({ type: 'ContentLoaded' });
  assert.equal(ctx.setBtn.clicks, 1, 'restored only once');
});

test('a saved value that is no JSON is dropped', () => {
  const ctx = makePage();
  ctx.localStorage.setItem('iseVarTypeFilters_fltSVS', 'not json');
  vm.runInContext('new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  ctx.eQ3.HomeMatic.Event.fire({ type: 'ContentLoaded' });
  assert.equal(ctx.setBtn.clicks, 0);
  assert.equal(ctx.localStorage.getItem('iseVarTypeFilters_fltSVS'), null);
});

test('a page without variable type filter leaves its checkboxes alone', () => {
  const ctx = makePage({ withSetButton: false });
  ctx.localStorage.setItem('iseVarTypeFilters_fltVR', JSON.stringify({ cbNumber: true }));
  vm.runInContext('new iseFilter("fltVR")', ctx);
  ctx.eQ3.HomeMatic.Event.fire({ type: 'ContentLoaded' });
  assert.equal(ctx.elements.cbNumber.checked, false);
});

test('resetting the filters removes the saved variable type filter', () => {
  const ctx = makePage();
  const flt = vm.runInContext('new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  ctx.localStorage.setItem('iseSFilters_fltSVS', JSON.stringify({ ftName: 'a' }));
  ctx.elements.cbLogic.checked = true;
  ctx.setAFilter(flt, 'vartypes');
  flt.clearFilters();
  assert.equal(ctx.localStorage.map.size, 0);
  assert.equal(flt.varTypeFilterSet(), false);
});

test('a text filter marks its button with the same colour and unmarks it when empty', () => {
  const ctx = makePage();
  const flt = vm.runInContext('new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  const button = makeElement('btnFilterName');
  ctx.elements.ftName = makeElement('ftName');
  ctx.elements.ftName.parentElement = { previous: () => button };
  ctx.FIL_NAME = 1;
  ctx.elements.ftName.value = 'Temp';
  ctx.setSFilter(flt, 'ftName', ctx.FIL_NAME);
  assert.equal(button.style.color, ctx.FILTER_BTN_ACTIVE_COLOR);
  ctx.elements.ftName.value = '';
  ctx.setSFilter(flt, 'ftName', ctx.FIL_NAME);
  assert.equal(button.style.color, '');
});

test('the selection passes its filter to the loader', () => {
  const calls = PAGE.match(/new sysVarsPopupLoader\([^)]*\)/g);
  assert.equal(calls.length, 2);
  for (const call of calls) {
    assert.match(call, /,fltSVS\)$/);
  }
});

// The loader with the filter code, a table and a stubbed Ajax.Updater.
function makeLoader() {
  const ctx = makePage();
  const updaters = [];
  const table = {
    rows: [],
    deleteRow(i) { this.rows.splice(i, 1); },
    appendChild(tr) { this.rows.push(tr); },
  };
  ctx.elements.sysVarDisplay = table;
  Object.assign(ctx, {
    arSysVars: [],
    Cursor: { NORMAL: 0, set() {} },
    translateString: (s) => s,
    IseSort: (arr, col) => arr.sort((a, b) => String(a[col]).localeCompare(String(b[col]))),
    hide: (el) => ctx.$(el) && ctx.$(el).hide(),
    iseStripAll: (s) => s.replace(/[\r\n\t]/g, ''),
    iseGroupings: { applyToList() {} },
    Builder: { node: (tag, attrs) => Object.assign(makeElement(attrs && attrs.id), { tag, cells: [], appendChild(td) { this.cells.push(td); } }) },
  });
  ctx.Ajax.Updater = function (container, url, opts) { updaters.push({ url, opts }); };
  vm.runInContext(LOADER, ctx, { filename: 'sysVarsPopupLoader.js' });
  // answers a request: adds the variables, then "true" (more) or "false"
  function answer(i, vars, more) {
    let evaluated = false;
    updaters[i].opts.onComplete({ responseText: {
      evalScripts() { evaluated = true; vars.forEach((v) => ctx.arSysVars.push(v)); },
      stripScripts: () => (more ? 'true' : 'false'),
    } });
    return evaluated;
  }
  return { ctx, table, updaters, answer };
}

const VARS = [
  { id: '1', trid: 'svd1', name: 'Alarm', type: 'alarm', unit: '' },
  { id: '2', trid: 'svd2', name: 'Power', type: 'generic', unit: 'W' },
  { id: '3', trid: 'svd3', name: 'Present', type: 'boolean', unit: '' },
];

test('the loader hides the rows that do not pass the filter', () => {
  const { ctx, table, answer } = makeLoader();
  const flt = vm.runInContext('fltSVS = new iseFilter("fltSVS", FLT_OBJ_TYP_VARS)', ctx);
  flt.bTypeNumber = true;
  vm.runInContext('new sysVarsPopupLoader("/pages/msg/sysVarsArray.htm", "name", false, fltSVS)', ctx);
  answer(0, VARS, false);
  assert.deepEqual(table.rows.map((r) => [r.id, r.hidden]),
    [['svd1', true], ['svd2', false], ['svd3', true]]);
});

test('the loader without filter shows all rows', () => {
  const { ctx, table, answer } = makeLoader();
  vm.runInContext('new sysVarsPopupLoader("/pages/msg/sysVarsArray.htm", "name", false)', ctx);
  answer(0, VARS, false);
  assert.equal(table.rows.length, 3);
  assert.ok(table.rows.every((r) => !r.hidden));
});

test('the answers of a replaced loader are ignored', () => {
  const { ctx, table, updaters, answer } = makeLoader();
  vm.runInContext('new sysVarsPopupLoader("/pages/msg/sysVarsArray.htm", "name", false)', ctx);
  vm.runInContext('arSysVars = []; new sysVarsPopupLoader("/pages/msg/sysVarsArray.htm", "unit", false)', ctx);
  assert.equal(answer(0, VARS, true), false, 'the old answer is not evaluated');
  assert.equal(updaters.length, 2, 'the old loader loads no further block');
  assert.equal(answer(1, VARS, false), true);
  assert.equal(table.rows.length, 3, 'no row twice');
});

test('the loader stops when the selection was closed', () => {
  const { ctx, table, updaters, answer } = makeLoader();
  vm.runInContext('new sysVarsPopupLoader("/pages/msg/sysVarsArray.htm", "name", false)', ctx);
  delete ctx.elements.sysVarDisplay;
  assert.equal(answer(0, VARS, true), false);
  assert.equal(updaters.length, 1, 'no further block is loaded');
  assert.equal(table.rows.length, 0);
  assert.equal(vm.runInContext('sysVarsPopupLoader.activeLoader', ctx), null);
});
