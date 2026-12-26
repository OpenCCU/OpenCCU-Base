#!/usr/bin/env node
// Tests for the filters of the device list and the channel selection
// (src/webui/www_source/webui/js/filter/listfilter.js): the filters for rooms
// and functions have an entry for devices and channels without any
// (OpenCCU/OpenCCU#688). The module runs with a small model of its form.
// Run with: node --test tests/webui/test-list-filter.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

const KITCHEN = { id: 1001, name: 'Kitchen' };
const BATH = { id: 1002, name: 'Bath' };

// a filter for rooms, storage is the localStorage of the browser
function makeFilter(storage = {}) {
  const elements = {};
  const events = [];
  const context = {
    Class: {
      create: (proto) => {
        const Constructor = function (...args) { this.initialize(...args); };
        Constructor.prototype = proto;
        return Constructor;
      },
    },
    TrimPath: { parseTemplate: () => ({}) },
    LISTFILTER_JST: '',
    eQ3: { HomeMatic: { Event: { subscribe: (name, handler) => events.push(handler), unsubscribe: () => {} } } },
    localStorage: {
      getItem: (id) => (id in storage ? storage[id] : null),
      setItem: (id, value) => { storage[id] = JSON.stringify(value); },
      removeItem: (id) => { delete storage[id]; },
    },
    window: {},
    document: {},
    console,
    translateKey: (key) => '(' + key + ')',
    $: (id) => elements[id],
    jQuery: () => ({ on() {}, draggable() {} }),
  };
  vm.createContext(context);
  vm.runInContext(read('www_source', 'webui', 'js', 'filter', 'listfilter.js'), context);
  context.rooms = [{ ...KITCHEN }, { ...BATH }];
  const list = Array.from(vm.runInContext("ListFilter.withNone(rooms, 'filterNoRoom')", context));
  list.clone = () => list.slice(); // prototype.js
  const filter = new context.ListFilter('Page.RoomFilter', list, () => {});
  elements.Page_RoomFilter = { hide() {} };
  elements.Page_RoomFilterForm = { values: list.map((item) => ({ value: String(item.id), checked: false })) };
  const form = elements.Page_RoomFilterForm.values;
  const checked = () => form.filter((input) => input.checked).map((input) => input.value);
  return {
    filter, list, checked,
    check(...values) { form.forEach((input) => { input.checked = values.includes(input.value); }); },
    pageLoaded() { events.forEach((handler) => handler()); },
    // the filter for no, one and several rooms
    matches: () => [[], [KITCHEN], [BATH], [KITCHEN, BATH]].map((rooms) => filter.matchArray(rooms)),
  };
}

test('the first entry stands for no room', () => {
  const { list } = makeFilter();
  assert.deepEqual(list.map((item) => [item.id, item.name]),
    [['NONE', '(filterNoRoom)'], [1001, 'Kitchen'], [1002, 'Bath']]);
});

test('it finds what has no room, alone or together with rooms', () => {
  const { filter, check, matches } = makeFilter();
  assert.deepEqual(matches(), [true, true, true, true]);
  check('NONE');
  filter.set();
  assert.equal(filter.isSet(), true);
  assert.deepEqual(matches(), [true, false, false, false]);
  check('NONE', '1001');
  filter.set();
  assert.deepEqual(matches(), [true, true, false, true]);
  check('1002');
  filter.set();
  assert.deepEqual(matches(), [false, false, true, true]);
  filter.reset();
  assert.equal(filter.isSet(), false);
  assert.deepEqual(matches(), [true, true, true, true]);
});

test('it is stored like the other entries', () => {
  const storage = {};
  const first = makeFilter(storage);
  first.check('NONE', '1002');
  first.filter.set();
  const second = makeFilter(storage);
  second.pageLoaded();
  assert.deepEqual(second.checked(), ['NONE', '1002']);
  assert.deepEqual(second.matches(), [true, false, true, true]);
});

test('Close restores the check marks of the active filter', () => {
  const { filter, check, checked, matches } = makeFilter();
  check('NONE', '1001');
  filter.set();
  check('1002');
  filter.close();
  assert.deepEqual(checked(), ['NONE', '1001']);
  // so that opening it again and Set does not change the filter
  filter.set();
  assert.deepEqual(matches(), [true, true, false, true]);
  filter.reset();
  assert.deepEqual(checked(), []);
});

test('the device list and both channel selections offer it for rooms and functions', () => {
  for (const [file, name] of [
    ['pages/systemconfig/devicelistpage.js', 'DeviceListPage'],
    ['dialog/channelchooser.js', 'ChannelChooser'],
    ['dialog/multichannelchooser.js', 'MultiChannelChooser'],
  ]) {
    const code = read('www_source', 'webui', 'js', ...file.split('/'));
    assert.ok(code.includes(`new ListFilter("${name}.RoomFilter", ListFilter.withNone(rooms, "filterNoRoom"),`), file);
    assert.ok(code.includes(`new ListFilter("${name}.FuncFilter", ListFilter.withNone(funcs, "filterNoFunction"),`), file);
  }
  for (const lang of ['de', 'en']) {
    const texts = read('www', 'webui', 'js', 'lang', lang, 'translate.lang.js');
    assert.match(texts, /"filterNoRoom" : "\([^"]+\)"/);
    assert.match(texts, /"filterNoFunction" : "\([^"]+\)"/);
  }
});
