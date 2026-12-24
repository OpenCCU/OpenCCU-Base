// Tests for the filter of the program selection (favorites). The loader of
// the selection (src/webui/www_source/ise/js/progamPopupLoader.js) gets the
// filter object and applies it while it builds the table, so that a filter
// restored when the dialog is reopened (e.g. the group filter) hides the rows
// that do not pass it, not only marks its button. progamPopupLoader.js runs
// with stubs for Prototype and the DOM.
// Run with: node --test tests/webui/test-program-selection-filter.js

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const JS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js');
const LOADER = fs.readFileSync(path.join(JS, 'progamPopupLoader.js'), 'latin1');

function makeElement(id) {
  return { id, hidden: false, style: {}, cells: [], hide() { this.hidden = true; },
    appendChild(c) { this.cells.push(c); } };
}

// The loader with a table body, a stubbed Ajax.Updater and the given filter.
function makeLoader() {
  const body = { rows: [], deleteRow(i) { this.rows.splice(i, 1); },
    appendChild(tr) { this.rows.push(tr); } };
  const updaters = [];
  const ctx = {
    arProgs: [],
    SessionId: 's',
    ReGa: { encode: (s) => s },
    Cursor: { NORMAL: 0, set() {} },
    translateString: (s) => s,
    translateKey: (s) => s,
    iseStripAll: (s) => s.replace(/[\r\n\t]/g, ''),
    IseSort: (arr, col) => arr.sort((a, b) => String(a[col]).localeCompare(String(b[col]))),
    iseGroupings: { applyToList() {} },
    bodyPresent: true,
    hide: (el) => el.hide(),
    $: (id) => (id === 'prgBody' && ctx.bodyPresent ? body : null),
    Builder: { node: (tag, attrs) => Object.assign(makeElement(attrs && attrs.id),
      { tag, appendChild() {} }) },
    Class: { create: () => function () { this.initialize.apply(this, arguments); } },
  };
  ctx.Ajax = { Updater: function (c, u, o) { updaters.push({ opts: o }); } };
  vm.createContext(ctx);
  vm.runInContext(LOADER, ctx, { filename: 'progamPopupLoader.js' });
  // answers a request: adds the programs, then "false" (no more blocks)
  function answer(i, progs) {
    updaters[i].opts.onComplete({ responseText: {
      evalScripts() { progs.forEach((p) => ctx.arProgs.push(p)); },
      stripScripts: () => 'false',
    } });
  }
  return { ctx, body, answer };
}

const PROGS = [
  { id: '1', trid: 'p1', name: 'A', prginfo: '', active: '' },
  { id: '2', trid: 'p2', name: 'B', prginfo: '', active: '' },
  { id: '3', trid: 'p3', name: 'C', prginfo: '', active: '' },
];

test('the loader hides the rows that do not pass the filter', () => {
  const { ctx, body, answer } = makeLoader();
  // a filter that lets only the program with id 2 pass
  ctx.FLT = { objPassFilter: (p) => p.id === '2' };
  vm.runInContext('new programPopupLoader("/x", "name", FLT)', ctx);
  answer(0, PROGS);
  assert.deepEqual(body.rows.map((r) => [r.id, r.hidden]),
    [['p1', true], ['p2', false], ['p3', true]]);
});

test('the loader without a filter shows all rows', () => {
  const { ctx, body, answer } = makeLoader();
  vm.runInContext('new programPopupLoader("/x", "name")', ctx);
  answer(0, PROGS);
  assert.equal(body.rows.length, 3);
  assert.ok(body.rows.every((r) => !r.hidden));
});

test('the answers of a replaced loader are ignored', () => {
  const { ctx, body, answer } = makeLoader();
  vm.runInContext('new programPopupLoader("/x", "name")', ctx);
  vm.runInContext('arProgs = []; new programPopupLoader("/x", "active")', ctx);
  answer(0, PROGS);
  assert.equal(body.rows.length, 0, 'the old answer is not processed');
  answer(1, PROGS);
  assert.equal(body.rows.length, 3, 'only the current loader builds the rows');
});

test('the loader stops when the selection was closed', () => {
  const { ctx, body, answer } = makeLoader();
  vm.runInContext('new programPopupLoader("/x", "name")', ctx);
  ctx.bodyPresent = false;
  answer(0, PROGS);
  assert.equal(body.rows.length, 0, 'no rows are built');
  assert.equal(vm.runInContext('programPopupLoader.activeLoader', ctx), null,
    'the active loader is cleared');
});
