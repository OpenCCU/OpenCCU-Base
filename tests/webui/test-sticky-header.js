#!/usr/bin/env node
// Tests for the sticky heads of the WebUI lists: the column titles and the
// filter row of a list stay at the top of its scrolling area while the list
// scrolls (table class "StickyHeader" in src/webui/www_source/ise/style/style.css).
// Only these tables get a sticky head: a <thead> elsewhere, e.g. in the device
// parameters or the weekly programs of HmIP devices, keeps scrolling with its
// content (successor of OpenCCU/OpenCCU#3174).
// Run with: node --test tests/webui/test-sticky-header.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');
const TABS = ['rega', 'www', 'pages', 'tabs'];

// list pages: the table and the filter buttons of its filter row
const PAGES = [
  {file: [...TABS, 'admin', 'systemvars.htm'], table: 'id="sysVars"', filters: ['btnFilterName', 'btnFilterVarType', 'btnFilterUnit', 'btnFilterChn']},
  {file: [...TABS, 'admin', 'views', 'programlist.htm'], table: 'id="ProgramListTable"', filters: ['btnFilterName', 'btnFilterDesc']},
  {file: [...TABS, 'admin', 'views', 'rooms.htm'], table: 'id="tblRoomList"', filters: ['btnFilterName', 'btnFilterType', 'btnFilterDesc', 'btnFilterSN', 'btnFilterIface', 'btnFilterMode', 'btnFilterFunc']},
  {file: [...TABS, 'admin', 'views', 'functions.htm'], table: 'id="tblFunctionList"', filters: ['btnFilterName', 'btnFilterType', 'btnFilterDesc', 'btnFilterSN', 'btnFilterIface', 'btnFilterMode', 'btnFilterRoom']},
  {file: [...TABS, 'admin', 'views', 'newdevices.htm'], table: 'id="newDevTbl"', filters: []},
  {file: [...TABS, 'control', 'devices.htm'], table: 'id="tblFunctionNames"', filters: ['btnFilterDevName']},
  {file: [...TABS, 'control', 'rooms.htm'], table: 'id="tblRoomNames"', filters: ['btnFilterRoom']},
  {file: [...TABS, 'control', 'functions.htm'], table: 'id="tblFunctionNames"', filters: ['btnFilterFunc']},
  {file: [...TABS, 'control', 'hdevichannels.htm'], table: 'id="tblHDeviChannel"', filters: ['btnFilterName', 'btnFilterRoom', 'btnFilterFunc']},
  {file: [...TABS, 'control', 'hroomchannels.htm'], table: 'id="tblHRoomChannels"', filters: ['btnFilterName', 'btnFilterFunc']},
  {file: [...TABS, 'control', 'hfuncchannels.htm'], table: 'id="tblHFuncChannels"', filters: ['btnFilterName', 'btnFilterRoom']},
  {file: [...TABS, 'control', 'programs.htm'], table: 'id="ProgramListTable"', filters: ['btnFilterName']},
  {file: [...TABS, 'control', 'sysvars.htm'], table: 'id="sysvarsListTable"', filters: ['btnFilterName']},
  {file: [...TABS, 'control', 'systemProtocol.htm'], table: 'id="SysProtoList"', filters: ['btnFilterDate', 'btnFilterTime', 'btnFilterName']},
  {file: [...TABS, 'user', 'favOverview.htm'], table: 'id="tblFavs"', filters: ['btnFilterName', 'btnFilterUnit', 'btnFilterColPos', 'btnFilterNamePos', 'btnFilterUsers']},
  {file: [...TABS, 'statusviews', 'serviceMessages.htm'], table: 'id="tblServices"', filters: ['btnFilterName', 'btnFilterSN', 'btnFilterFunc', 'btnFilterRoom', 'btnFilterDesc']},
  {file: [...TABS, 'statusviews', 'alarmMessages.htm'], table: 'id="tblAlarms"', filters: ['btnFilterName', 'btnFilterRoom', 'btnFilterDesc']},
  {file: ['www_source', 'webui', 'resource', 'devicelist_flat.jst'], table: 'id="DeviceListTable"', filters: []},
  {file: ['www_source', 'webui', 'resource', 'devicelist_tree.jst'], table: 'id="DeviceListTable"', filters: []},
  {file: ['www_source', 'webui', 'resource', 'channelchooser.jst'], table: 'id="ChannelChooserTable"', filters: []},
  {file: ['www_source', 'webui', 'resource', 'multichannelchooser.jst'], table: 'id="MultiChannelChooserTable"', filters: []},
  {file: ['rega', 'www', 'pages', 'msg', 'sysVarsSelection.htm'], table: 'id="sysVarsSelectionTable"', filters: ['btnFilterName', 'btnFilterVarType', 'btnFilterUnit']},
  {file: ['rega', 'www', 'pages', 'msg', 'programChooser.htm'], table: 'id="programChooserTable"', filters: ['btnFilterName']},
  // (put_tableheader writes the head of the table)
  {file: ['www', 'config', 'ic_linkpeerlist.cgi'], table: 'class=\\"LinkListTbl', head: 'proc put_tableheader', filters: []},
];

// the table tag and the part of a page from there (or from page.head) up to
// the end of the head of the table
function tableHead(source, page) {
  const match = new RegExp('<table\\b[^>]*' + page.table.replace(/[\\"]/g, '\\$&')).exec(source);
  assert.ok(match, page.table + ' not found');
  const tag = source.slice(match.index, source.indexOf('>', match.index) + 1);
  const start = page.head ? source.indexOf(page.head) : match.index + tag.length;
  assert.ok(start >= 0, page.head + ' not found');
  const head = source.slice(start, source.slice(start).search(/<\/thead>/i) + start);
  return {tag, head, rest: source.slice(start + head.length)};
}

for (const page of PAGES) {
  test(path.basename(page.file.join('/')) + ': titles and filter row are in the sticky head of the list', () => {
    const source = read(...page.file);
    const {tag, head, rest} = tableHead(source, page);
    assert.match(tag, /class=\\?"[^"\\]*\bStickyHeader\b/);
    // only the column group stands between the table tag and its head
    assert.ok(head.search(/<thead\b/i) >= 0, 'no <thead> in ' + page.table);
    const beforeHead = head.slice(0, head.search(/<thead\b/i));
    assert.doesNotMatch(beforeHead, /<tr\b|<tbody\b/i);
    // the head has the column titles and the filter buttons ...
    assert.match(head, /<th\b|class="thCell/i);
    for (const id of page.filters) {
      assert.ok(head.includes('id="' + id + '"'), id + ' is not in the head of ' + page.table);
    }
    // ... and the body follows it (a <tbody> right after it or none at all)
    assert.match(rest, /^<\/thead>\s*(?:"\s*\n\s*puts "\s*)?(?:<tbody\b|<%|<script\b|<!--|")/i);
  });
}

test('the inbox counts the rows of the devices from the first row of its body', () => {
  const source = read(...TABS, 'admin', 'views', 'newdevices.htm');
  // the head row is no longer the first row of tblNewDevices: the rows of the
  // channels of a device are inserted right after its row (newDeviceLoader.htm)
  assert.match(source, /<\/thead>\n<tbody id="tblNewDevices">/);
  assert.match(source, /arDevPosis\[arDevPosis\.length\] = i \+ 1;/);
  const loader = read(...TABS, 'admin', 'views', 'newDeviceLoader.htm');
  assert.match(loader, /\$\("tblNewDevices"\)\.insertRow\(iInsIdx\+\+\)/);
});

test('style.css makes only the heads of StickyHeader tables sticky', () => {
  const css = read('www_source', 'ise', 'style', 'style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({selector: m[1].trim(), body: m[2]}));
  const sticky = rules.filter((rule) => /position\s*:\s*sticky/.test(rule.body));
  assert.deepEqual(sticky.map((rule) => rule.selector), ['.StickyHeader > thead']);
  // the head stops where it is before the list scrolls, below the margin
  // (10px) and the border (1px) of the table, and covers that space above it
  assert.match(sticky[0].body, /top\s*:\s*11px/);
  const cover = rules.find((rule) => rule.selector === '.StickyHeader > thead::before');
  assert.ok(cover, 'no rule for the space above the sticky head');
  assert.match(cover.body, /position\s*:\s*absolute/);
  assert.match(cover.body, /bottom\s*:\s*100%/);
  assert.match(cover.body, /height\s*:\s*10px/);
  assert.match(cover.body, /border-bottom\s*:\s*1px solid/);
  // the selection dialogs have no margin above their list
  const heads = (suffix, ...tables) => tables.map((table) => '#' + table + ' > thead' + suffix).join(', ');
  const bodyOf = (selector) => (rules.find((rule) => rule.selector.replace(/\s+/g, ' ') === selector) || {body: ''}).body;
  const dialogs = ['ChannelChooserTable', 'MultiChannelChooserTable', 'sysVarsSelectionTable', 'programChooserTable'];
  assert.match(bodyOf(heads('', ...dialogs)), /top\s*:\s*0/);
  assert.match(bodyOf(heads('::before', ...dialogs)), /display\s*:\s*none/);
  // the rows are not seen through the gaps between the cells of the head
  assert.match(bodyOf(heads('', 'sysVarsSelectionTable', 'programChooserTable')), /background-color\s*:\s*\$_\(black\)/);
  const fixed = rules.find((rule) => rule.selector === '.StickyHeader > thead .FilterSubMenu');
  assert.ok(fixed, 'no rule for the filter menus in the sticky head');
  assert.match(fixed.body, /position\s*:\s*fixed/);
  // no other style sheet of the WebUI makes a table head sticky
  for (const file of read('www_source', 'cssfiles.txt').split('\n').filter((line) => line && !line.startsWith('#'))) {
    if (file === 'ise/style/style.css') {
      continue;
    }
    assert.doesNotMatch(read('www_source', ...file.split('/')), /position\s*:\s*sticky/, file);
  }
});

test('the device parameters keep their table heads without the sticky class', () => {
  for (const file of ['ic_deviceparameters.cgi', 'ic_setprofiles.cgi']) {
    assert.doesNotMatch(read('www', 'config', file), /StickyHeader/, file);
  }
});

// iseSubMenuControl.positionSubMenu() with the page functions it calls
function positionSubMenu(position, clientHeight) {
  const code = read('www_source', 'ise', 'js', 'iseSubMenuControl.js');
  const sub = {style: {}};
  const context = {
    NAV_IE: false,
    NAV_MOZ: false,
    Class: {create: () => function () {}},
    Position: {page: () => [100, 150]},
    document: {documentElement: {clientHeight}, body: {clientHeight}, addEventListener: () => undefined},
    window: {},
    jQuery: (element) => ({
      css: (name) => (element === sub && name === 'position' ? position : ''),
      draggable: () => undefined,
      on: () => undefined,
    }),
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  const control = Object.create(context.iseSubMenuControl.prototype);
  Object.assign(control, {
    top: {getDimensions: () => ({width: 80, height: 20})},
    sub,
    offsetDiv: null,
    shiftOpts: {},
    popup: false,
    bIE: false,
    bMoz: false,
  });
  control.positionSubMenu();
  return sub.style;
}

test('a filter menu in a sticky head is kept inside the window', () => {
  // (below the button: 150 + 20)
  assert.deepEqual(positionSubMenu('fixed', 700), {top: '170px', left: '100px', maxHeight: '520px'});
  // less than 100px below the button: the menu is moved up, at most to the top
  assert.deepEqual(positionSubMenu('fixed', 200), {top: '90px', left: '100px', maxHeight: '100px'});
  assert.deepEqual(positionSubMenu('fixed', 80), {top: '0px', left: '100px', maxHeight: '70px'});
  for (let height = 20; height <= 1200; height += 10) {
    const style = positionSubMenu('fixed', height);
    assert.ok(parseInt(style.top, 10) >= 0, 'menu above the window at ' + height);
    assert.ok(parseInt(style.top, 10) + parseInt(style.maxHeight, 10) <= height - 10, 'menu below the window at ' + height);
  }
  // a menu which is not fixed keeps its height
  assert.deepEqual(positionSubMenu('absolute', 700), {top: '170px', left: '100px'});
});

// ListFilter.show() (device list, channel selection) with a filter of the
// given height whose list is scrolled by an element ending at paneBottom
function showListFilter({inStickyHead, formTop, formHeight, paneBottom}) {
  const code = read('www_source', 'webui', 'js', 'filter', 'listfilter.js');
  const form = {nodeType: 1, style: {}, offsetHeight: formHeight, getBoundingClientRect: () => ({top: formTop})};
  const pane = {nodeType: 1, style: {}, getBoundingClientRect: () => ({bottom: paneBottom})};
  const cell = {nodeType: 1, parentNode: pane};
  const wrapper = {nodeType: 1, parentNode: cell, shown: false, show() { this.shown = true; }};
  const elements = {Filter: wrapper, FilterForm: form};
  const context = {
    Class: {create: (proto) => { const Constructor = function () {}; Constructor.prototype = proto; return Constructor; }},
    TrimPath: {parseTemplate: () => ({})},
    LISTFILTER_JST: '',
    window: {},
    document: {documentElement: {clientHeight: 2000}},
    $: (id) => elements[id],
    jQuery: (element) => ({
      closest: (selector) => ({length: (element === wrapper && selector === '.StickyHeader > thead' && inStickyHead) ? 1 : 0}),
      css: (name) => (element === pane && name === 'overflow-y' ? 'auto' : 'visible'),
      on: () => undefined,
    }),
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  const filter = Object.create(context.ListFilter.prototype);
  Object.assign(filter, {id: 'Filter', formId: 'FilterForm'});
  filter.show();
  return {shown: wrapper.shown, style: form.style};
}

test('the caption of a list filter opens it with show()', () => {
  const template = read('www_source', 'webui', 'resource', 'listfilter.jst');
  assert.match(template, /class="FilterCaption"[^>]*onclick="\$\{name\}\.show\(\);"/);
});

test('a long list filter in a sticky head is kept inside the visible area of its list', () => {
  // 1800px of rooms below a head at 150px, the list ends at 645px
  const long = showListFilter({inStickyHead: true, formTop: 150, formHeight: 1800, paneBottom: 645});
  assert.equal(long.shown, true);
  assert.deepEqual({...long.style}, {maxHeight: '485px', overflowY: 'auto', boxSizing: 'border-box', visibility: ''});
  // little space below the head: at least 60px, but never beyond the list
  assert.equal(showListFilter({inStickyHead: true, formTop: 150, formHeight: 1800, paneBottom: 250}).style.maxHeight, '90px');
  assert.equal(showListFilter({inStickyHead: true, formTop: 150, formHeight: 1800, paneBottom: 200}).style.maxHeight, '50px');
  for (let paneBottom = 100; paneBottom <= 1200; paneBottom += 5) {
    const {style} = showListFilter({inStickyHead: true, formTop: 150, formHeight: 1800, paneBottom});
    if (paneBottom - 150 < 20) {
      // no room below the head for the border, the padding and a line (a
      // window smaller than the head of the list): the filter is hidden
      assert.equal(style.visibility, 'hidden', 'filter shown below its list at ' + paneBottom);
    } else {
      assert.equal(style.visibility, '', 'filter hidden at ' + paneBottom);
      // (border-box: its border and padding, 12px, are part of the height)
      assert.equal(style.boxSizing, 'border-box');
      assert.ok(parseInt(style.maxHeight, 10) >= 20, 'no room for a line at ' + paneBottom);
      assert.ok(150 + parseInt(style.maxHeight, 10) <= paneBottom, 'filter below its list at ' + paneBottom);
    }
  }
  // a short one, and one outside a sticky head, keep their height
  const empty = {maxHeight: '', overflowY: '', boxSizing: '', visibility: ''};
  assert.deepEqual({...showListFilter({inStickyHead: true, formTop: 150, formHeight: 300, paneBottom: 645}).style}, empty);
  const outside = showListFilter({inStickyHead: false, formTop: 150, formHeight: 1800, paneBottom: 645});
  assert.equal(outside.shown, true);
  assert.deepEqual({...outside.style}, empty);
});

test('a text filter in a sticky head is fitted to its list like a list filter', () => {
  const template = read('www_source', 'webui', 'resource', 'stringfilter.jst');
  assert.match(template, /<div class="FilterBodyWrapper"[^>]*>\s*<div class="FilterBody">/);
  const code = read('www_source', 'webui', 'js', 'filter', 'stringfilter.js');
  const show = code.slice(code.indexOf('this.show = function()'), code.indexOf('\n  };', code.indexOf('this.show = function()')));
  assert.match(show, /var body = jQuery\(filterElement\)\.children\("\.FilterBody"\)\[0\];\n\s*if \(body\) \{ ListFilter\.fitToList\(filterElement, body\); \}/);
});

test('long names without spaces wrap in the filter menus of a sticky head', () => {
  const css = read('www_source', 'ise', 'style', 'style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => /overflow-wrap/.test(m[2]));
  assert.ok(rule, 'no overflow-wrap rule');
  assert.deepEqual(rule[1].trim().split(/\s*,\s*/), ['.StickyHeader > thead .FilterSubMenu td', '.StickyHeader > thead .FilterBodyCell']);
  assert.match(rule[2], /overflow-wrap\s*:\s*anywhere/);
});

test('open list filters are fitted again when the channel selection or the window changes its size', () => {
  const code = read('www_source', 'webui', 'js', 'filter', 'listfilter.js');
  assert.match(code, /jQuery\(window\)\.on\("resize", function\(\) \{\n\s*ListFilter\.fitVisible\(document\.body\);/);
  for (const [file, dialog] of [['channelchooser.js', 'ChannelChooserDialog'], ['multichannelchooser.js', 'MultiChannelChooserDialog']]) {
    const source = read('www_source', 'webui', 'js', 'dialog', file);
    const resize = source.slice(source.indexOf('enableRebuiltDialogResize("#' + dialog + '"'));
    assert.match(resize.slice(0, resize.indexOf('});')), new RegExp('onResize: function\\(\\) \\{ ListFilter\\.fitVisible\\("#' + dialog + '"\\); \\}'), file);
  }
  // fitVisible() fits the open filters only
  const fitted = [];
  const wrappers = [{style: {display: ''}, form: 'open'}, {style: {display: 'none'}, form: 'closed'}];
  const context = {
    Class: {create: (proto) => { const Constructor = function () {}; Constructor.prototype = proto; return Constructor; }},
    TrimPath: {parseTemplate: () => ({})},
    LISTFILTER_JST: '',
    window: {},
    jQuery: (element) => ({
      on: () => undefined,
      find: () => ({each: (callback) => wrappers.forEach((wrapper) => callback.call(wrapper))}),
      children: () => [element.form],
    }),
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  context.ListFilter.fitToList = (wrapper, form) => fitted.push(form);
  context.ListFilter.fitVisible('#ChannelChooserDialog');
  assert.deepEqual(fitted, ['open']);
});

test('open fixed filter menus are placed again when the window or the list moves them', () => {
  const code = read('www_source', 'ise', 'js', 'iseSubMenuControl.js');
  assert.match(code, /this\.sub = \$\(subMenuId\);\n.*\n\s*if \(this\.sub\) \{ this\.sub\.iseSubMenuControl = this; \}/);
  // run the resize handler with an open and a closed menu
  let handler = null;
  let scroll = null;
  const placed = [];
  const timers = [];
  const menus = [{style: {display: ''}, iseSubMenuControl: {positionSubMenu: () => placed.push('open')}},
    {style: {display: 'none'}, iseSubMenuControl: {positionSubMenu: () => placed.push('closed')}},
    {style: {display: ''}}];
  const context = {
    NAV_IE: false,
    NAV_MOZ: false,
    Class: {create: () => function () {}},
    window: {},
    document: {addEventListener: (event, callback, capture) => { if ((event === 'scroll') && capture) { scroll = callback; } }},
    setTimeout: (callback) => timers.push(callback),
    jQuery: (target) => ({
      on: (event, callback) => { if (target === context.window && event === 'resize') { handler = callback; } },
      each: (callback) => { assert.equal(target, '.StickyHeader > thead .FilterSubMenu'); menus.forEach((menu) => callback.call(menu)); },
    }),
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  assert.equal(typeof handler, 'function');
  handler();
  // not before the resize handler of a dialog has moved it into the window
  assert.deepEqual(placed, []);
  timers.forEach((callback) => callback());
  assert.deepEqual(placed, ['open']);

  // a wide list scrolled to the right moves the buttons, one scrolled down
  // does not (the head is sticky): there, a menu dragged away stays in place
  const list = {scrollLeft: 0, scrollTop: 200};
  placed.length = 0;
  scroll({target: list});
  scroll({target: context.document});
  assert.deepEqual(placed, []);
  list.scrollLeft = 80;
  scroll({target: list});
  assert.deepEqual(placed, ['open']);
  list.scrollTop = 300;
  scroll({target: list});
  assert.deepEqual(placed, ['open']);
  list.scrollLeft = 0;
  scroll({target: list});
  assert.deepEqual(placed, ['open', 'open']);
});

test('the filter menus of the selection dialogs are placed below their buttons', () => {
  // the menus are fixed in the sticky head: the position for a popup
  // (6th argument), relative to the dialog, would be wrong for them
  for (const [file, count] of [['sysVarsSelection.htm', 3], ['programChooser.htm', 1]]) {
    const source = read('rega', 'www', 'pages', 'msg', file);
    const calls = source.match(/new iseSubMenuControl\(.*\);/g);
    assert.equal(calls.length, count, file);
    for (const call of calls) {
      assert.match(call, /mouseOpts, false, true\);$/, file);
    }
  }
});

test('an open filter menu moves along when its dialog is dragged', () => {
  const code = read('www_source', 'ise', 'js', 'iseMessageBox.js');
  assert.match(code, /drag: function\(\) \{ setTimeout\(iseSubMenuControl\.placeOpenMenus, 0\); \}/);
});

test('a wide list scrolls in the content area instead of widening the page', () => {
  // .Layer0 is positioned absolutely (layer.js) and grows with its content if
  // it has no width (OpenCCU/OpenCCU#4981)
  const css = read('www_source', 'ise', 'style', 'style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector) => css.match(new RegExp('(?:^|\\n)' + selector + '\\s*\\{([^}]*)\\}'))[1];
  assert.match(rule('\\.Layer0'), /(^|[\s;])width:\s*100%;/);
  assert.match(rule('#content'), /(^|[\s;])overflow:\s*auto;/);
});
