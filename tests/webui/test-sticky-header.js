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
  assert.match(sticky[0].body, /top\s*:\s*0/);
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
    document: {documentElement: {clientHeight}, body: {clientHeight}},
    jQuery: (element) => ({
      css: (name) => (element === sub && name === 'position' ? position : ''),
      draggable: () => undefined,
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
  assert.deepEqual(positionSubMenu('fixed', 200), {top: '170px', left: '100px', maxHeight: '100px'});
  // a menu which is not fixed keeps its height
  assert.deepEqual(positionSubMenu('absolute', 700), {top: '170px', left: '100px'});
});
