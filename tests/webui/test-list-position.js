#!/usr/bin/env node
// Tests for ListPosition (src/webui/www_source/webui/js/common/listposition.js):
// a list keeps its scroll position while a page opened from it is shown and
// when it is loaded again, and starts at the top when it is opened from the
// main menu or an overview page or is sorted. The module runs with a small
// model of #content: rows of a fixed height in scroll areas.
// Run with: node --test tests/webui/test-list-position.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');
const MODULE = read('www_source', 'webui', 'js', 'common', 'listposition.js');

const ROW = 20;     // height of a row
const HEIGHT = 100; // visible height of a scroll area
const TOP = 50;     // distance of the areas to the top of the window
const HEAD_TOP = 11; // distance of a sticky head to the top of its area (style.css)

class Area {
  constructor(id, rows, head = 0) {
    this.id = id; this.offset = 0; this.scrollLeft = 0; this.head = head; this.setRows(rows);
  }
  setRows(rows) {
    this.rows = rows.map((row) => (typeof row === 'string' ? { id: row } : row));
    this.scrollTop = this.offset;
    if (rows.length === 0) { this.scrollLeft = 0; } // nothing is wider than the page
  }
  update(rows) { this.setRows(rows); }
  get scrollTop() { return this.offset; }
  set scrollTop(value) {
    const height = this.rowsTop + this.rows.filter((row) => !row.hidden).length * ROW;
    this.offset = Math.max(0, Math.min(value, height - HEIGHT));
  }
  getBoundingClientRect() { return { top: TOP, bottom: TOP + HEIGHT, height: HEIGHT }; }
  element(row) {
    return {
      id: row.id,
      closest: () => null,
      getBoundingClientRect: () => {
        const above = this.rows.slice(0, this.rows.indexOf(row)).filter((r) => !r.hidden).length;
        const top = row.hidden ? 0 : TOP + this.rowsTop + above * ROW - this.offset;
        const height = row.hidden ? 0 : ROW;
        return { top, height, bottom: top + height };
      },
      area: this,
    };
  }
  // the head is already HEAD_TOP below the top before the area is scrolled
  get rowsTop() { return this.head ? HEAD_TOP + this.head : 0; }
  querySelector() {
    return this.head ? { getBoundingClientRect: () => ({ bottom: TOP + this.rowsTop }) } : null;
  }
  querySelectorAll() { return this.rows.map((row) => this.element(row)); }
  contains(element) { return element.area === this; }
}

// The page: #content is a scroll area itself, which can hold further ones.
function makePage() {
  let timers = [];
  let areas = [];
  let node = null;
  const content = new Area('content', []);
  const ownRows = content.querySelectorAll.bind(content);
  content.querySelectorAll = (selector) => (selector === 'div[id]' ? areas : ownRows());
  content.contains = (element) => (element === node) || (element.area === content);
  Object.defineProperty(content, 'firstElementChild', { get: () => node });
  const context = {
    $: (id) => {
      const all = [content, ...areas];
      const area = all.find((a) => a.id === id);
      if (area) { return area; }
      for (const a of all) {
        const row = a.rows.find((r) => r.id === id);
        if (row) { return a.element(row); }
      }
      return null;
    },
    window: { setTimeout: (callback) => timers.push(callback) },
  };
  vm.createContext(context);
  vm.runInContext(MODULE, context);
  const position = context.ListPosition;
  const page = {
    content,
    position,
    area: (id) => areas.find((a) => a.id === id),
    // replaces #content like the loading image and the answer do
    write(rows, newAreas = []) {
      content.setRows([]);
      node = {};
      areas = newAreas;
      content.setRows(rows);
    },
    timers() { const due = timers; timers = []; due.forEach((callback) => callback()); },
    // opens a page like updateContent()
    open(key, rows, { startAtTop = false, newAreas } = {}) {
      position.leave();
      page.write(rows, newAreas);
      const number = position.show(key, startAtTop);
      page.timers();
      position.contentLoaded(number);
      return content.scrollTop;
    },
  };
  return page;
}

// Rows of a list, also as the answer to a request: script runs with its scripts.
const list = (name, count = 50, script = () => {}) => Object.assign(
  Array.from({ length: count }, (_, i) => name + i),
  { stripScripts() { return this; }, evalScripts: script });
const PROGRAMS = list('program');
const EDITOR = list('rule');

test('a list gets its position back after a page opened from it', () => {
  const page = makePage();
  assert.equal(page.open('programs', PROGRAMS), 0);
  page.content.scrollTop = 305;
  assert.equal(page.open('editor', EDITOR), 0);
  page.content.scrollTop = 60;
  assert.equal(page.open('programs', PROGRAMS), 305);
});

test('a list wider than the page also keeps its horizontal position', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.content.scrollLeft = 80;
  assert.equal(page.open('editor', EDITOR), 0);
  assert.equal(page.content.scrollLeft, 0);
  assert.equal(page.open('programs', PROGRAMS), 305);
  assert.equal(page.content.scrollLeft, 80);
  // the way back ends with the main menu
  page.position.runMenuAction(() => page.open('programs', PROGRAMS));
  assert.equal(page.content.scrollLeft, 0);
});

test('a list only scrolled to the right stays at the top, also with a new first row', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollLeft = 80;
  page.open('editor', EDITOR);
  assert.equal(page.open('programs', ['new', ...PROGRAMS]), 0);
  assert.equal(page.content.scrollLeft, 80);
});

test('a list keeps its position when it is loaded again', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  assert.equal(page.open('programs', PROGRAMS), 305);
  assert.equal(page.open('programs', PROGRAMS), 305);
});

test('the page opened from a list starts at the top each time', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.open('editor', EDITOR);
  page.content.scrollTop = 60;
  page.open('programs', PROGRAMS);
  assert.equal(page.open('editor', EDITOR), 0);
});

test('several pages can be left and opened again one after the other', () => {
  const page = makePage();
  page.open('devices', list('device'));
  page.content.scrollTop = 400;
  page.open('links', list('link'));
  page.content.scrollTop = 200;
  page.open('profile', EDITOR);
  assert.equal(page.open('links', list('link')), 200);
  assert.equal(page.open('devices', list('device')), 400);
});

test('the first visible row stays in place when rows above it change', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305; // program15, 5 pixels cut off
  assert.equal(page.open('programs', PROGRAMS.slice(2)), 265);
  assert.equal(page.open('programs', ['new', ...PROGRAMS]), 325);
});

test('the offset is used if the first visible row is gone or hidden', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  assert.equal(page.open('programs', PROGRAMS.filter((id) => id !== 'program15')), 305);
  page.content.scrollTop = 305;
  assert.equal(page.open('programs', PROGRAMS.map((id) => ({ id, hidden: (id === 'program16') }))), 305);
});

test('a shorter list is shown at its end', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 700;
  assert.equal(page.open('programs', PROGRAMS.slice(0, 10)), 100);
  // the position it could not reach is forgotten
  page.content.scrollTop = 40;
  assert.equal(page.open('programs', PROGRAMS), 40);
});

test('rows below a sticky head count as hidden', () => {
  const page = makePage();
  page.content.head = 30;
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 300;
  // program15 is the first row below the head: the 15 rows above it go
  assert.equal(page.open('programs', PROGRAMS.slice(15)), 0);
  page.content.scrollTop = 300;
  assert.equal(page.open('programs', PROGRAMS.slice(15)), 300);
});

test('the position is set again after the filters of the page', () => {
  const page = makePage();
  const { position, content } = page;
  const visible = PROGRAMS.map((id, i) => ({ id, hidden: i < 5 }));
  page.open('programs', visible);
  content.scrollTop = 200;
  position.leave();
  page.write(PROGRAMS);
  const number = position.show('programs');
  page.timers();
  assert.equal(content.scrollTop, 300, 'same row in the list without filter');
  content.setRows(visible); // restored at ContentLoaded
  position.contentLoaded(number);
  assert.equal(content.scrollTop, 200);
});

test('a page left before its position was set keeps it', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.position.leave();
  page.write([]);
  page.position.show('programs');
  page.open('editor', EDITOR);
  assert.equal(page.open('programs', PROGRAMS), 305);
});

test('the end of an earlier load does not drop the position of the page shown', () => {
  const page = makePage();
  const { position, content } = page;
  page.open('sysvars', PROGRAMS);
  content.scrollTop = 305;
  position.leave();
  page.write(PROGRAMS);
  const earlier = position.show('sysvars');
  position.leave(); // loaded again within 100 ms
  page.write(PROGRAMS.map((id) => ({ id, hidden: true }))); // hidden until its scripts ran
  const number = position.show('sysvars');
  position.contentLoaded(earlier);
  content.setRows(PROGRAMS);
  page.timers();
  assert.equal(content.scrollTop, 305);
  position.contentLoaded(number);
  assert.equal(content.scrollTop, 305);
});

test('a page opened from the main menu starts at the top', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.open('sysvars', list('sv'));
  page.content.scrollTop = 100;
  page.position.runMenuAction(() => page.open('sysvars', list('sv')));
  assert.equal(page.content.scrollTop, 0);
  assert.equal(page.open('programs', PROGRAMS), 0);
});

test('a menu item that opens no page changes nothing', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.position.runMenuAction(() => {});
  assert.throws(() => page.position.runMenuAction(() => { throw new Error('action'); }));
  page.open('editor', EDITOR);
  assert.equal(page.open('programs', PROGRAMS), 305);
});

test('a page opened from an overview page starts at the top', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.open('/pages/tabs/admin/linkprog.htm', []);
  assert.equal(page.open('programs', PROGRAMS), 0);
});

test('a sorted list and a page opened for another filter start at the top', () => {
  const page = makePage();
  page.open('programs', PROGRAMS);
  page.content.scrollTop = 305;
  page.position.forget();
  assert.equal(page.open('programs', PROGRAMS), 0);
  page.content.scrollTop = 305;
  assert.equal(page.open('programs', PROGRAMS, { startAtTop: true }), 0);
});

test('a page that replaced its content by itself is not remembered', () => {
  const page = makePage();
  page.open('groups', list('group'));
  page.write(EDITOR);
  page.content.scrollTop = 305;
  page.open('programs', PROGRAMS);
  assert.equal(page.open('groups', list('group')), 0);
});

// Status and control > Rooms: rooms on the left, channels of a room on the right
function openRooms(page, room, channels) {
  const { position } = page;
  position.leave();
  page.write([], [new Area('left', list('room')), new Area('right', [])]);
  const number = position.show('rooms');
  const request = position.partLoading(room);
  page.timers();
  position.contentLoaded(number);
  position.partLoaded(request, 'right', channels);
  page.timers();
  return [page.area('left').scrollTop, page.area('right').scrollTop];
}

test('both columns get their position back, the right one when it is loaded', () => {
  const page = makePage();
  assert.deepEqual(openRooms(page, 7, list('chn')), [0, 0]);
  page.area('left').scrollTop = 120;
  page.area('right').scrollTop = 340;
  page.open('config', EDITOR);
  assert.deepEqual(openRooms(page, 7, list('chn')), [120, 340]);
  assert.deepEqual(openRooms(page, 7, list('chn')), [120, 340]);
});

test('the right column can be loaded before the filters are set', () => {
  const page = makePage();
  openRooms(page, 7, list('chn'));
  page.area('right').scrollTop = 340;
  page.position.leave();
  page.write([], [new Area('left', list('room')), new Area('right', [])]);
  const number = page.position.show('rooms');
  const request = page.position.partLoading(7);
  page.position.partLoaded(request, 'right', list('chn'));
  page.timers();
  page.area('right').scrollTop = 0; // changed by a filter
  page.position.contentLoaded(number);
  assert.equal(page.area('right').scrollTop, 340);
});

test('the answer to an earlier request does not drop the position of the right column', () => {
  const page = makePage();
  const { position } = page;
  openRooms(page, 7, list('chn'));
  page.area('right').scrollTop = 340;
  const open = () => {
    position.leave();
    page.write([], [new Area('left', list('room')), new Area('right', [])]);
    return [position.show('rooms'), position.partLoading(7)];
  };
  const [, earlier] = open();
  const [number, request] = open(); // the first request is still running
  position.partLoaded(earlier, 'right', list('late'));
  page.timers();
  position.contentLoaded(number);
  position.partLoaded(request, 'right', list('chn'));
  page.timers();
  assert.equal(page.area('right').scrollTop, 340);
});

test('the page starts at the top if it shows another room than before', () => {
  const page = makePage();
  openRooms(page, 7, list('chn'));
  page.area('left').scrollTop = 120;
  page.area('right').scrollTop = 340;
  page.open('config', EDITOR);
  assert.deepEqual(openRooms(page, 1, list('other')), [0, 0]);
});

test('another room selected later starts at the top, the same one keeps its position', () => {
  const page = makePage();
  openRooms(page, 7, list('chn'));
  page.area('left').scrollTop = 120;
  page.area('right').scrollTop = 340;
  page.open('config', EDITOR);
  assert.deepEqual(openRooms(page, 7, list('chn')), [120, 340]);
  const select = (room) => {
    const request = page.position.partLoading(room);
    page.position.partLoaded(request, 'right', list('chn'));
    page.timers();
    return [page.area('left').scrollTop, page.area('right').scrollTop];
  };
  assert.deepEqual(select(7), [120, 340]);
  assert.deepEqual(select(8), [120, 0]);
});

test('all scroll areas around the channels start at the top, #content is kept', () => {
  const page = makePage();
  const { position, content } = page;
  openRooms(page, 7, list('chn'));
  content.setRows(PROGRAMS);
  content.scrollTop = 60;
  const outer = { scrollTop: 340, parentNode: content };
  page.area('right').parentNode = outer;
  position.partLoaded(position.partLoading(8), 'right', list('other'));
  assert.equal(outer.scrollTop, 0);
  assert.equal(content.scrollTop, 60);
});

test('the scripts of the channels run only while these are shown', () => {
  const page = makePage();
  const { position } = page;
  const ran = [];
  const answer = (name) => list(name, 50, () => ran.push(name));
  openRooms(page, 7, answer('seven'));
  position.partLoaded(position.partLoading(8), 'right', answer('eight'));
  position.partLoading(9); // selected before the scripts ran
  page.timers();
  position.partLoaded(position.partLoading(9), 'right', answer('nine'));
  position.leave();
  page.write([]); // the loading image, show() follows with the answer
  page.timers();
  assert.deepEqual(ran, ['seven']);
});

test('an error in the scripts of the channels does not drop the position', () => {
  const page = makePage();
  const { position } = page;
  openRooms(page, 7, list('chn'));
  page.area('right').scrollTop = 340;
  position.leave();
  page.write([], [new Area('left', list('room')), new Area('right', [])]);
  const number = position.show('rooms');
  const request = position.partLoading(7);
  page.timers();
  position.contentLoaded(number);
  position.partLoaded(request, 'right', list('chn', 50, () => { throw new Error('script'); }));
  assert.throws(() => page.timers(), /script/);
  assert.equal(page.area('right').scrollTop, 340);
});

test('the answer for a room selected before does not replace the channels', () => {
  const page = makePage();
  const { position } = page;
  openRooms(page, 7, list('chn'));
  const earlier = position.partLoading(8);
  const request = position.partLoading(9);
  position.partLoaded(request, 'right', list('nine'));
  position.partLoaded(earlier, 'right', list('eight'));
  page.timers();
  assert.equal(page.area('right').rows[0].id, 'nine0');
  page.area('right').scrollTop = 340;
  page.open('config', EDITOR);
  assert.deepEqual(openRooms(page, 9, list('nine')), [0, 340]);
});

test('an answer after the page was left is ignored', () => {
  const page = makePage();
  openRooms(page, 7, list('chn'));
  const request = page.position.partLoading(8);
  page.position.leave();
  page.write([]);
  page.position.partLoaded(request, 'right', list('eight'));
  page.timers();
  assert.equal(page.area('right'), undefined);
});

test('a page left while another room is loading starts at the top', () => {
  const page = makePage();
  openRooms(page, 7, list('chn'));
  page.area('right').scrollTop = 340; // position in the channels of room 7
  page.position.partLoading(8);
  page.open('config', EDITOR);
  assert.deepEqual(openRooms(page, 8, list('eight')), [0, 0]);
});

// iseTransferSortedArray() of functions.js: opened(context) runs while the
// new order is sent
function sortList(opened) {
  const functions = read('www_source', 'ise', 'js', 'functions.js');
  const start = functions.indexOf('iseTransferSortedArray = function');
  const calls = [];
  const context = {
    conInfo() {}, dbg: false, rsp: true, gac: false, isSorting: true, SessionId: 'x', ReGa: { encode: (s) => s },
    updateContentOpened: 0, menuPage: 1, updateContentCurrentPage: () => context.menuPage,
    part: null, ListPosition: { forget: () => calls.push('forget'), getPart: () => context.part }, reloadSortedPage: () => calls.push('reload'),
    Ajax: { Request: function (url, opts) { opened(context); opts.onComplete({}); } },
  };
  vm.createContext(context);
  vm.runInContext(functions.slice(start, functions.indexOf('\n};', start) + 3), context);
  context.iseTransferSortedArray([{ id: 1 }, { id: 2 }], 'name', '', 's');
  assert.equal(context.isSorting, false);
  return calls;
}

test('a sorted list is loaded again only if it is still shown', () => {
  assert.deepEqual(sortList(() => {}), ['forget', 'reload']);
  assert.deepEqual(sortList((context) => { context.updateContentOpened++; }), [], 'another page or filter');
  assert.deepEqual(sortList((context) => { context.menuPage = 2; }), []);
  assert.deepEqual(sortList((context) => { context.part = '8'; }), [], 'channels of another device');
});

test('a blind does not load its device again if another one was selected', () => {
  const text = read('rega', 'www', 'pages', 'tabs', 'control', 'devices.htm');
  const start = text.indexOf('loadChannels = function');
  const code = text.slice(start, text.indexOf('\n  }\n', start) + 4);
  const load = (selected, ...args) => {
    const requests = [];
    const names = {};
    const element = (id) => names[id] || (names[id] = { classes: new Set(),
      addClassName(name) { this.classes.add(name); }, removeClassName(name) { this.classes.delete(name); } });
    element(selected + 'name').addClassName('ButtonStatusRoomsSelected');
    const context = {
      $: (id) => (typeof id !== 'string' ? id : id === 'tblFunctionNames'
        ? { getElementsByTagName: () => Object.values(names) } : element(id)),
      jQuery: (selector) => ({ data() {}, hasClass: (name) => element(selector.slice(1)).classes.has(name) }),
      iseInitUpdateArrays() {}, SessionId: 'x', dbg: false,
      ListPosition: { partLoading: (id) => requests.push(id) }, Ajax: { Request: function () {} },
    };
    vm.createContext(context);
    vm.runInContext(code, context);
    context.loadChannels(...args);
    return [requests, element(selected + 'name').classes.has('ButtonStatusRoomsSelected')];
  };
  assert.deepEqual(load(8, 7, true), [[], true], 'late call of the blind of device 7');
  assert.deepEqual(load(7, 7, true), [[7], true]);
  assert.deepEqual(load(8, 7), [[7], false], 'selected by the user');
});

test('the pages use ListPosition', () => {
  const functions = read('www_source', 'ise', 'js', 'functions.js');
  const count = (text, part) => text.split(part).length - 1;
  assert.match(functions, /updateContentStartsAtTop = !!codeToExec;\n    ListPosition\.leave\(\);\n[^]*\$\("content"\)\.innerHTML = LoadingHTML\(\);/);
  assert.match(functions, /RELOAD SORTED PAGE"\);ListPosition\.forget\(\);reloadSortedPage\(\);/);
  assert.equal(count(read('www_source', 'webui', 'js', 'webui.js'), 'ListPosition.leave();'), 2, 'enter() and reload()');
  assert.equal(count(read('www_source', 'webui', 'js', 'mainmenu.js'), 'ListPosition.runMenuAction.defer('), 2);
  assert.doesNotMatch(read('www_source', 'webui', 'js', 'mainmenu.js'), /\.action\.defer\(/);
  assert.match(read('www_source', 'webui', 'js', 'pages', 'systemconfig', 'devicelistpage.js'), /ListPosition\.contentLoaded\(ListPosition\.show\("DeviceListPage\/" \+ this\.mode\)\);/);
  for (const page of ['rooms', 'functions', 'devices']) {
    const text = read('rega', 'www', 'pages', 'tabs', 'control', page + '.htm');
    assert.match(text, /var request = ListPosition\.partLoading\(id\);\n +new Ajax\.Request\(/, page);
    assert.doesNotMatch(text, /Ajax\.Updater\("chnList"/, page);
    assert.equal(count(text, 'ListPosition.partLoaded(request, "chnList", response.responseText);'), 1, page);
  }
  const files = read('www_source', 'jsfiles.txt').split('\n');
  assert.ok(files.includes('webui/js/common/listposition.js'));
});
