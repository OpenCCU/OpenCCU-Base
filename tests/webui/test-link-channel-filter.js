#!/usr/bin/env node
// Tests for the filters of the channel list for a new direct link
// (src/webui/www_source/config/js/ic_selchannel.js, ic_selchannel.cgi). Each
// step loads the list again, which reset all filters (OpenCCU/OpenCCU#940).
// The filters for function and room are kept, the other ones are not, as they
// do not fit to the link partner. A room or function with "&" in its name was
// not found. The module runs with a small model of the table.
// Run with: node --test tests/webui/test-link-channel-filter.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');
const MODULE = read('www_source', 'config', 'js', 'ic_selchannel.js');
const CGI = read('www', 'config', 'ic_selchannel.cgi');

const NAME = 0;
const CATEGORY = 5;
const FUNCTION = 7;
const ROOM = 8;
const COLUMNS = 10;

const CHECKBOXES = {
  [CATEGORY]: ['Receiver', 'Sender'],
  [FUNCTION]: ['Light', 'Heating'],
  [ROOM]: ['Kitchen', 'Bath', 'Hall'],
};
const CHANNELS = [
  { name: 'Switch', category: 'Sender', func: 'Light', room: 'Kitchen' },
  { name: 'Lamp', category: 'Receiver', func: 'Light', room: 'Kitchen, Hall' },
  { name: 'Valve', category: 'Receiver', func: 'Heating', room: 'Bath' },
];

function makeWebUI() {
  let elements;
  let inputs;
  let rows;
  const context = {
    $: (id) => (id in elements ? elements[id] : null),
    $F: (id) => elements[id].value,
    HideElement: () => {},
    jQuery: () => ({ css: () => {} }),
    window: { navigator: { userAgent: '' } },
    screen: { availWidth: 800 }, // no SizeTable()
    document: { getElementsByName: (name) => inputs[name] || [] },
  };
  vm.createContext(context);
  vm.runInContext(MODULE, context);

  return {
    // Loads a list as ic_selchannel.cgi does, by default with all filters.
    open(channels = CHANNELS, checkboxes = CHECKBOXES) {
      rows = channels.map((channel) => {
        const cells = Array.from({ length: COLUMNS }, () => ({
          textContent: '',
          get innerHTML() { return this.textContent.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
          childNodes: [{ style: {} }],
        }));
        cells[NAME].textContent = channel.name;
        cells[CATEGORY].textContent = channel.category;
        cells[FUNCTION].textContent = channel.func;
        cells[ROOM].textContent = channel.room;
        return { cells, className: '', style: {} };
      });
      inputs = { ['input_filtercontrol_' + NAME]: [{ type: 'text', value: '' }] };
      for (const [column, values] of Object.entries(checkboxes)) {
        inputs['input_filtercontrol_' + column] = values.map((value) => ({ type: 'checkbox', value, checked: false }));
      }
      elements = {
        global_realchannels: { value: String(channels.length) },
        global_virtualchannels: { value: '0' },
        chnListBody: { getElementsByTagName: () => rows },
      };
      for (let column = 0; column < COLUMNS; column++) {
        elements['id_filtercontrol_' + column] = {};
        elements['id_filtertd_' + column] = { className: 'unfiltered' };
      }
      context.RestoreFilters();
    },
    check(column, value, checked = true) {
      inputs['input_filtercontrol_' + column].find((input) => input.value === value).checked = checked;
    },
    type(text) { inputs['input_filtercontrol_' + NAME][0].value = text; },
    ok() { context.filterTable(); },
    reset() { context.ResetFilterAndTable(); },
    shown: () => rows.filter((row) => row.style.display !== 'none').map((row) => row.cells[NAME].textContent),
    filtered: () => Object.keys(elements)
      .filter((id) => id.startsWith('id_filtertd_') && elements[id].className === 'filtered')
      .map((id) => Number(id.slice('id_filtertd_'.length))),
  };
}

test('a new list is not filtered', () => {
  const ui = makeWebUI();
  ui.open();
  assert.deepEqual(ui.shown(), ['Switch', 'Lamp', 'Valve']);
  assert.deepEqual(ui.filtered(), []);
});

test('the filters for room and function are kept for the next lists', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Kitchen');
  ui.check(FUNCTION, 'Light');
  ui.ok();
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(ui.shown(), ['Switch', 'Lamp']);
    assert.deepEqual(ui.filtered(), [FUNCTION, ROOM]);
    ui.open();
  }
});

test('the other filters are not kept', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Kitchen');
  ui.check(CATEGORY, 'Sender');
  ui.type('switch');
  ui.ok();
  assert.deepEqual(ui.shown(), ['Switch']);
  ui.open();
  assert.deepEqual(ui.shown(), ['Switch', 'Lamp']);
  assert.deepEqual(ui.filtered(), [ROOM]);
});

test('a filter that was reset or removed does not come back', () => {
  const ui = makeWebUI();
  for (const remove of [() => ui.reset(), () => { ui.check(ROOM, 'Bath', false); ui.ok(); }]) {
    ui.open();
    ui.check(ROOM, 'Bath');
    ui.ok();
    assert.deepEqual(ui.shown(), ['Valve']);
    remove();
    ui.open();
    assert.deepEqual(ui.shown(), ['Switch', 'Lamp', 'Valve']);
    assert.deepEqual(ui.filtered(), []);
  }
});

test('a selection that was not applied is not kept', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Bath');
  ui.open();
  assert.deepEqual(ui.filtered(), []);
});

test('a room that no longer exists does not hide all channels', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Bath');
  ui.ok();
  ui.open(CHANNELS, { ...CHECKBOXES, [ROOM]: ['Kitchen', 'Hall'] });
  assert.deepEqual(ui.shown(), ['Switch', 'Lamp', 'Valve']);
  assert.deepEqual(ui.filtered(), []);
});

test('rooms and names with special characters are found', () => {
  const ui = makeWebUI();
  ui.open([...CHANNELS, { name: 'Pump <1>', category: 'Receiver', func: '', room: 'Garden & Yard' }],
    { ...CHECKBOXES, [ROOM]: ['Kitchen', 'Garden & Yard'] });
  ui.check(ROOM, 'Garden & Yard');
  ui.ok();
  assert.deepEqual(ui.shown(), ['Pump <1>']);
  ui.type('<1>');
  ui.ok();
  assert.deepEqual(ui.shown(), ['Pump <1>']);
});

test('a list without these filters does not change them', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Bath');
  ui.ok();
  ui.open(CHANNELS, {}); // ic_seldevice.cgi
  assert.deepEqual(ui.shown(), ['Switch', 'Lamp', 'Valve']);
  ui.type('lamp');
  ui.ok();
  ui.reset();
  ui.open();
  assert.deepEqual(ui.shown(), ['Valve']);
});

test('a list without channels keeps the filters', () => {
  const ui = makeWebUI();
  ui.open();
  ui.check(ROOM, 'Bath');
  ui.ok();
  ui.open([]);
  ui.open();
  assert.deepEqual(ui.shown(), ['Valve']);
});

test('ic_selchannel.cgi has the filters in these columns and restores them after the list was sorted', () => {
  assert.match(CGI, /put_FilterControl CHECKBOXES 7 \$ise_FUNCTIONS/);
  assert.match(CGI, /put_FilterControl CHECKBOXES 8 \$ise_ROOMS/);
  assert.match(CGI, /Sort\('ChnListTbl', 0\);"\s+puts " {2}RestoreFilters\(\);"/);
});
