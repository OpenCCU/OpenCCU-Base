#!/usr/bin/env node
// Tests for the groups of programs and system variables (OpenCCU/OpenCCU#328,
// OpenCCU/OpenCCU#932): the column and the filter of the groups, the group
// view and the requests of the dialogs (src/webui/www_source/ise/js/
// iseGroupings.js, iseFilter.js), the four list pages, and the functions of
// src/webui/rega/www/esp/groupings.fn.
// The JavaScript files are run with stubs for Prototype and a small DOM.
// Run with: node --test tests/webui/test-groupings.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');
const GROUPINGS = read('www_source', 'ise', 'js', 'iseGroupings.js');
const FILTER = read('www_source', 'ise', 'js', 'iseFilter.js');
const FN = read('rega', 'www', 'esp', 'groupings.fn');
const TABS = ['rega', 'www', 'pages', 'tabs'];
const PAGES = [
  {file: [...TABS, 'admin', 'views', 'programlist.htm'], table: 'ProgramListTable', kind: 'programs', admin: true},
  {file: [...TABS, 'admin', 'systemvars.htm'], table: 'sysVars', kind: 'sysvars', admin: true},
  {file: [...TABS, 'control', 'programs.htm'], table: 'ProgramListTable', kind: 'programs', admin: false},
  {file: [...TABS, 'control', 'sysvars.htm'], table: 'sysvarsListTable', kind: 'sysvars', admin: false},
];

// A small DOM: only what iseGroupings.js uses.
class Element {
  constructor(tag) {
    Object.assign(this, {tag, id: '', className: '', style: {}, attributes: {}, childNodes: [], parentNode: null, text: '', colSpan: 1});
  }
  get textContent() { return this.childNodes.length ? this.childNodes.map((c) => c.textContent).join('') : this.text; }
  set textContent(value) { this.childNodes = []; this.text = String(value); }
  get cells() { return this.childNodes; }
  get cellIndex() { return this.parentNode.childNodes.indexOf(this); }
  setAttribute(name, value) { this.attributes[name] = value; }
  remove() {
    if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter((c) => c !== this); }
    this.parentNode = null;
  }
  appendChild(child) {
    if (child.tag === 'fragment') { child.childNodes.slice().forEach((c) => this.appendChild(c)); return child; }
    child.remove();
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  querySelector(tag) { return this.find((c) => c.tag === tag)[0] || null; }
  find(test) { return this.childNodes.flatMap((c) => (test(c) ? [c] : []).concat(c.find(test))); }
}

// A list page with the columns name, groups, action and (for admin) one more behind them.
function makePage({groups, items, admin = true, storage = new Map()}) {
  const root = new Element('body');
  const add = (parent, tag, id) => { const el = new Element(tag); el.id = id || ''; return parent.appendChild(el); };
  const table = add(root, 'table', 'list');
  const head = add(table, 'tr');
  for (const id of ['', '', admin ? 'groupingActionColumn' : '', '']) { add(head, 'td', id); }
  const body = add(table, 'tbody');
  table.rows = [head];
  table.tBodies = [body];
  for (const item of items) {
    const row = add(body, 'tr', item.trid);
    add(row, 'td', item.trid + '_groups');
  }
  for (const id of ['btnGroupingView', 'groupingAssignTitle', 'groupingAssignTable', 'groupingMembersTitle',
    'groupingMembersFilter', 'groupingMemberTable', 'messagebox']) { add(root, 'div', id); }
  root.find((el) => el.id === 'groupingMembersFilter')[0].focus = () => {};
  const requests = [];
  // the answers of the CCU: as if nothing was changed elsewhere, or answer() of the test
  const pending = [];
  const calls = [];
  const jQuery = (what) => {
    const el = (typeof what === 'string') ? root.find((e) => e.id === what.slice(1))[0] : what;
    return {
      children: () => ({remove: () => el.childNodes.filter((c) => /^Grouping/.test(c.className)).forEach((c) => c.remove())}),
      find: () => ({each: (fn) => el.find((c) => c.tag === 'input').forEach((c) => fn.call(c))}),
    };
  };
  const context = {
    console, jQuery, FIL_GROUPS: 18, Intl, SessionId: '@sid@', dbg: false,
    ID_GROUPINGS_EDIT: 1026, ID_GROUPINGS_ASSIGN: 1027, ID_GROUPINGS_PROGRAMS: 1028, ID_GROUPINGS_SYSVARS: 1029,
    document: {
      body: {contains: (el) => { while (el && el !== root) { el = el.parentNode; } return el === root; }},
      getElementById: (id) => root.find((el) => el.id === id)[0] || null,
      createElement: (tag) => new Element(tag),
      createTextNode: (text) => { const el = new Element('#text'); el.text = text; return el; },
      createDocumentFragment: () => new Element('fragment'),
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, v); },
    },
    translateKey: (key) => key,
    ReGa: {encode: (s) => s, escapeString: (s) => s},
    Ajax: {Request: function (url, options) { requests.push(options.postBody); pending.push((text) => options.onComplete({responseText: text})); }},
    CreatePopup: (id) => { context.dlgPopup = {id}; calls.push('popup ' + id); },
    PopupClose: () => { calls.push('close'); },
    centerMessageBox: () => { calls.push('center'); },
    reloadPage: () => { calls.push('reload'); },
  };
  context.window = context;
  vm.runInNewContext(GROUPINGS, context);
  const filter = {
    pageID: 'flt', filGroups: '',
    isFilterId(id) { return this.filGroups.split('\t').indexOf(id) >= 0; },
    objPassFilter(item) { return !this.filGroups || item.groupIds.some((id) => this.isFilterId(id)); },
  };
  // as updateTable() of the pages
  context.updateTable = () => {
    for (const item of items) { context.document.getElementById(item.trid).style.display = filter.objPassFilter(item) ? '' : 'none'; }
    context.iseGroupings.updateView();
  };
  context.iseGroupings.setData(groups);
  context.iseGroupings.applyToList(items, admin);
  context.iseGroupings.initView('list', filter, 'programs');
  const rows = () => body.childNodes.filter((r) => r.style.display !== 'none')
    .map((r) => (r.className ? r.childNodes.map((c) => c.textContent).join('|') : r.id));
  return {context, groupings: context.iseGroupings, filter, body, rows, requests, calls, storage, answer: (text) => pending.shift()(text), byId: context.document.getElementById};
}

const GROUPS = [{id: '12', name: 'Licht', members: '1,2'}, {id: '11', name: 'Heizung', members: '2,900'}, {id: '13', name: 'Leer', members: ''}];
const items = () => [{id: '3', trid: 'p3', name: 'C'}, {id: '1', trid: 'p1', name: 'A'}, {id: '2', trid: 'p2', name: 'B'}];

test('the rows get the names and the IDs of their groups, sorted by name', () => {
  const list = items();
  const page = makePage({groups: GROUPS, items: list});
  assert.deepEqual(list.map((i) => i.groups), ['', 'Licht', 'Heizung, Licht']);
  assert.deepEqual(list.map((i) => Array.from(i.groupIds)), [['none'], ['12'], ['11', '12']]);
  assert.equal(page.byId('p2_groups').textContent, 'Heizung, Licht');
});

test('the group view has every row once, references, empty groups, and the rows without group last', () => {
  const page = makePage({groups: GROUPS, items: items()});
  assert.deepEqual(page.rows(), ['p3', 'p1', 'p2']);
  page.groupings.toggleView();
  assert.deepEqual(page.rows(), [
    'Heizung (1)|btnGroupingManage|', 'p2',
    'Leer (0)|btnGroupingManage|', 'lblGroupingEmpty',
    'Licht (2)|btnGroupingManage|', 'p1', 'B|lblGroupingSee',
    'lblNoGrouping (1)', 'p3']);
  // all rows of the view span the four columns, the button stands in the column of the actions
  for (const row of page.body.childNodes.filter((r) => r.className)) {
    assert.equal(row.cells.reduce((sum, cell) => sum + cell.colSpan, 0), 4);
  }
  assert.equal(page.body.childNodes[0].cells[0].colSpan, 2);
  page.groupings.toggleView();
  assert.deepEqual(page.rows(), ['p3', 'p1', 'p2']);
});

test('the lists of "Status und Bedienung" have no button to choose the members', () => {
  const page = makePage({groups: GROUPS, items: items(), admin: false});
  page.groupings.toggleView();
  assert.equal(page.rows()[0], 'Heizung (1)');
  assert.equal(page.byId('p1_groups').onclick, undefined);
});

test('the view and the collapsed groups are kept, as object (Prototype.js breaks arrays in JSON)', () => {
  const storage = new Map();
  let page = makePage({groups: GROUPS, items: items(), storage});
  page.groupings.toggleView();
  page.body.childNodes[0].cells[0].childNodes[0].onclick();
  assert.deepEqual(JSON.parse(storage.get('iseGroupingsCollapsed_flt')), {11: true});
  page = makePage({groups: GROUPS, items: items(), storage});
  assert.deepEqual(page.rows().slice(0, 2), ['Heizung (1)|btnGroupingManage|', 'Leer (0)|btnGroupingManage|']);
});

test('with a group filter, only its groups are shown, with the full rows', () => {
  const page = makePage({groups: GROUPS, items: items()});
  page.filter.filGroups = '12';
  page.groupings.toggleView();
  assert.deepEqual(page.rows(), ['Licht (2)|btnGroupingManage|', 'p1', 'p2']);
});

test('the dialogs send only the changed checkboxes, and nothing without a change', () => {
  const page = makePage({groups: GROUPS, items: items()});
  page.groupings.openAssign('2');
  page.groupings.buildAssign();
  page.groupings.saveAssign();
  assert.equal(page.requests.length, 0);
  page.groupings.buildAssign();
  page.byId('ga11').checked = false;
  page.byId('ga13').checked = true;
  page.groupings.saveAssign();
  assert.equal(page.requests[0], 'string action = "SetObjectGroupings";string id = "2";string add = "13";string remove = "11";');
  page.answer('true|12\t13');
  assert.equal(page.byId('p2_groups').textContent, 'Leer, Licht');

  page.groupings.buildMembers({id: '12', name: 'Licht', kind: 'programs', items: [
    {id: '3', name: 'C', internal: false, member: false}, {id: '2', name: 'B', internal: false, member: true},
    {id: '1', name: 'A', internal: false, member: true}]});
  // the members first
  assert.deepEqual(page.byId('groupingMemberTable').find((el) => el.tag === 'input').map((el) => el.id), ['gm1', 'gm2', 'gm3']);
  assert.equal(page.calls[page.calls.length - 1], 'center');
  page.byId('gm1').checked = false;
  page.byId('gm3').checked = true;
  page.groupings.saveMembers();
  assert.equal(page.requests[1], 'string action = "SetGroupingMembers";string id = "12";string kind = "programs";string add = "3";string remove = "1";');
});

test('a group changed elsewhere meanwhile loads the list again', () => {
  // the object is in one more group, or a chosen group was deleted
  for (const answer of ['true|11\t12\t99', 'true|11']) {
    const page = makePage({groups: GROUPS, items: items()});
    page.groupings.openAssign('1');
    page.groupings.buildAssign();
    page.byId('ga11').checked = true;
    page.groupings.saveAssign();
    page.answer(answer);
    assert.deepEqual(page.calls.slice(-2), ['close', 'reload']);
  }
});

test('the answer to a dialog closed meanwhile leaves the dialog shown now open', () => {
  const page = makePage({groups: GROUPS, items: items()});
  page.groupings.openAssign('1');
  page.groupings.buildAssign();
  page.byId('ga11').checked = true;
  page.groupings.saveAssign();
  page.groupings.openAssign('3');
  page.calls.length = 0;
  page.answer('true|11\t12');
  assert.deepEqual(page.calls, ['reload']);
});

test('the answer does not load the page again that was opened instead of the list meanwhile', () => {
  const page = makePage({groups: GROUPS, items: items()});
  page.groupings.openAssign('1');
  page.groupings.buildAssign();
  page.byId('ga11').checked = true;
  page.groupings.saveAssign();
  page.byId('messagebox').remove();
  page.byId('list').remove();
  page.calls.length = 0;
  page.answer('true|11\t12');
  assert.deepEqual(page.calls, []);
});

test('names with "%s" are shown as they are', () => {
  const page = makePage({groups: GROUPS, items: [{id: '1', trid: 'p1', name: 'A %s $& B'}]});
  page.context.translateKey = (key) => key + ' "%s"';
  page.groupings.openAssign('1');
  page.groupings.buildAssign();
  assert.equal(page.byId('groupingAssignTitle').textContent, 'dialogAssignGroupingsTo "A %s $& B"');
  assert.match(GROUPINGS, /text\.replace\(\/%s\/g, /);
});

test('the elements to click can be used with the keyboard, the checkboxes of the filter have labels', () => {
  const page = makePage({groups: GROUPS, items: items()});
  const isButton = (el) => el.attributes.role === 'button' && el.attributes.tabindex === '0';
  // (an empty cell has a label, as there is no text)
  assert.ok(isButton(page.byId('p1_groups').childNodes[0]));
  assert.equal(page.byId('p3_groups').childNodes[0].attributes['aria-label'], 'lblGroupingAssign');
  const menu = page.context.document.getElementById('btnGroupingView').parentNode.appendChild(new Element('div'));
  menu.id = 'btnFilterGroupSub';
  page.groupings.buildFilterMenu(page.filter);
  assert.deepEqual(menu.find((el) => el.className === 'FilterSetButton').map(isButton), [true, true]);
  assert.deepEqual(menu.find((el) => el.tag === 'label').map((el) => el.htmlFor), menu.find((el) => el.tag === 'input').map((el) => el.id));
  for (const file of ['popupGroupings.htm', 'popupGroupingAssign.htm', 'popupGroupingMembers.htm']) {
    const popup = read('rega', 'www', 'pages', 'msg', file);
    assert.equal(popup.match(/<div [^>]*onclick=/g).length, popup.match(/<div role="button" tabindex="0" onclick=/g).length, file);
  }
  assert.match(read('rega', 'www', 'pages', 'msg', 'popupGroupingMembers.htm'), /<label for="groupingMembersFilter">/);
});

test('iseFilter keeps the group filter as text and restores it', () => {
  assert.match(FILTER, /setItem\(GROUP_FILTER_STORAGE_PREFIX \+ this\.pageID, this\.filGroups\)/);
  assert.match(FILTER, /restoreFilterMenu\(groupIds\.split\('\\t'\)\)/);
  assert.match(FILTER, /removeItem\(GROUP_FILTER_STORAGE_PREFIX \+ this\.pageID\)/);
});

for (const page of PAGES) {
  test(page.file.slice(3).join('/') + ' has the column, the filter and the group view', () => {
    const source = read(...page.file);
    for (const text of ['id="groups"', 'id="btnFilterGroup"', 'id="btnFilterGroupSub"', '_groups', "id='btnGroupingView'",
      'iseGroupings.updateView();', 'iseGroupings.initView("' + page.table + '", ']) {
      assert.ok(source.includes(text), text + ' is missing');
    }
    assert.match(source, new RegExp('initView\\("' + page.table + '", \\w+, "' + page.kind + '"\\)'));
    assert.equal(source.includes('id="groupingActionColumn"'), page.admin);
    assert.equal(source.includes('iseGroupings.openEditor()'), page.admin);
    // the sortable titles have a background, the rows must not show through the sticky head
    const title = source.slice(0, source.indexOf('id="groups"')).split('\n').pop();
    assert.match(title, /class="thCell /);
    // the new elements to click can be used with the keyboard
    for (const text of ['<div id="groups"', '<div id="btnFilterGroup"']) { assert.ok(source.includes(text + ' role="button" tabindex="0" '), text); }
    assert.match(source, /<div class='FooterButton' role='button' tabindex='0' id='btnGroupingView'/);
  });
}

test('the selection dialogs have the sortable, filterable group column', () => {
  const sel = read('rega', 'www', 'pages', 'msg', 'sysVarsSelection.htm');
  const prg = read('rega', 'www', 'pages', 'msg', 'programChooser.htm');
  for (const [src, flt] of [[sel, 'fltSVS'], [prg, 'fltPCH']]) {
    for (const text of ['id="groups"', "DivSort('groups')", 'id="btnFilterGroup"', 'id="btnFilterGroupSub"',
      'iseGroupings.setData(', 'iseGroupings.buildFilterMenu(' + flt + ')',
      'iseSubMenuControl("btnFilterGroup"']) {
      assert.ok(src.includes(text), text + ' is missing');
    }
  }
  const svLoader = read('www_source', 'ise', 'js', 'sysVarsPopupLoader.js');
  const prgLoader = read('www_source', 'ise', 'js', 'progamPopupLoader.js');
  assert.match(svLoader, /iseGroupings\.applyToList\(arSysVars, false\)/);
  assert.match(svLoader, /arSysVars\[i\]\['groups'\]/);
  assert.match(prgLoader, /iseGroupings\.applyToList\(arProgs, false\)/);
  assert.match(prgLoader, /arProgs\[i\]\['groups'\]/);
});

test('groupings.fn writes the data of the dialogs and changes groups only for administrators', () => {
  for (const name of ['WriteGroupingsEditorData', 'WriteGroupingMembersData', 'CreateGrouping', 'RenameGrouping', 'DeleteGrouping', 'SetObjectGroupings', 'SetGroupingMembers']) {
    const start = FN.indexOf('function ::' + name + '()');
    assert.ok(start >= 0, name + '() not found');
    const body = FN.slice(start, FN.indexOf('\n}\n', start));
    const check = body.indexOf('CheckGroupingAdmin()');
    assert.ok((check >= 0) && (check < body.search(/if\( \(?bGrpAdmin && /)), name);
    assert.match(body, /if\( \(?bGrpAdmin && /, name);
  }
});

test('all texts of the groups exist in German and English', () => {
  const keys = new Set([...GROUPINGS.matchAll(/tr\(([^()]*)\)/g)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)]).map((m) => m[1]));
  ['thGroupings', 'footerBtnGroupings', 'dialogEditGroupings'].forEach((key) => keys.add(key));
  for (const lang of ['de', 'en']) {
    const dir = path.join(WEBUI, 'www', 'webui', 'js', 'lang', lang);
    const texts = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'latin1')).join('\n');
    for (const key of keys) { assert.ok(new RegExp('"' + key + '"\\s*:').test(texts), key + ' (' + lang + ')'); }
  }
});
