#!/usr/bin/env node
// Tests for sorting and filtering the interface assignment of the BidCos-RF devices (Settings >
// Control panel > LAN gateway configuration), BidcosRfPage in
// src/webui/www_source/webui/js/pages/systemconfig/bidcosrfpage.js, with the text filters of the
// device list (StringFilter): the devices shown and their order, the head of the table, and what
// happens when the gateways are read or changed (OpenCCU/OpenCCU#595).
// Run with: node --test tests/webui/test-bidcos-gateway-filter.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js');
const read = (...parts) => fs.readFileSync(path.join(JS, ...parts), 'latin1');

const DEVICES = [
  // name, serial number, gateway
  ['Blind', 'LEQ0000003', 'CCU2GWBUER'],
  ['Lamp (EG)', 'LEQ0000001', 'LOCAL00001'],
  ['Lamp 2', 'LEQ0000004', 'CCU2GWBUER'],
  ['Lamp 10', 'LEQ0000002', 'CCU2GWKELL'],
];

// storage: the localStorage of the browser, kept when the page is opened again
function load(storage = new Map()) {
  let fields = {}; // text fields and popups of the filters by ID
  const context = vm.createContext({
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    window: { setTimeout: () => 1 },
    clearTimeout() {},
    $: id => fields[id] || null,
    jQuery: () => ({ children: () => [] }),
    TrimPath: {
      parseTemplate: () => ({
        process(data) {
          fields[data.id] = { show() {}, hide() {} };
          fields[data.textId] = { value: data.value, focus() {} };
          return `<th class="${data.isSet ? 'Filter_Active' : 'Filter'}">${data.name}</th>`;
        },
      }),
    },
    STRINGFILTER_JST: '',
    Class: { create: methods => function () { Object.assign(this, methods); } },
    translateKey: key => ({ lanGatewayLblStandard: '(Standard)' })[key] || key,
    translateJSTemplate: selector => assert.equal(selector, '#BidcosRfAllocationTable > thead'),
    homematic: () => true,
    MessageBox: { show() {} },
    DeviceList: { updateInterfaceDisplayName() {}, refreshBidCosGateways(callback) { this.callback = callback; } },
  });
  vm.runInContext(read('common', 'expand.js'), context);
  vm.runInContext(read('filter', 'stringfilter.js'), context);
  vm.runInContext(read('pages', 'systemconfig', 'bidcosrfpage.js'), context);
  const page = vm.runInContext('BidcosRfPage', context);

  const gateway = (address, name) => ({ getAddress: () => address, getUserName: () => name, getGatewayClass: () => 'RF' });
  page.m_defaultGateway = gateway('LOCAL00001', '');
  page.m_gateways = [gateway('CCU2GWBUER', 'Office'), gateway('CCU2GWKELL', 'Cellar')];
  page.m_knownInterfaces = ['LOCAL00001', 'CCU2GWBUER', 'CCU2GWKELL'];
  page.m_unresolvedHint = { style: {} };
  page.m_unresolvedHintText = {};

  const moved = []; // the rows inserted, by name
  const head = { innerHTML: '' };
  const body = {
    rows: [],
    insertBefore(row, before) {
      if (this.rows.includes(row)) { this.rows.splice(this.rows.indexOf(row), 1); }
      this.rows.splice(before ? this.rows.indexOf(before) : this.rows.length, 0, row);
      moved.push(row.name);
    },
  };
  page.m_allocationTableHead = head;
  page.m_allocationTableBody = body;
  page.m_onFilterHandler = () => page.updateAllocationTable();
  page.m_devices = vm.runInContext('[]', context);
  for (const [name, address] of DEVICES) {
    const device = Object.create(page.Device.prototype);
    Object.assign(device, { m_name: name, m_address: address, m_gatewayLabel: { textContent: '' }, m_element: { name, style: {} } });
    page.m_devices.push(device);
  }
  // as in create()
  for (const name of ['NameFilter', 'AddressFilter', 'GatewayFilter']) {
    page[name] = vm.runInContext('(name, callback) => new StringFilter(name, callback)', context)('BidcosRfPage.' + name, page.m_onFilterHandler);
  }
  page.updateAllocationTable();

  return {
    page,
    context,
    head,
    moved,
    readGateways() {
      page.reloadAssignments();
      context.DeviceList.callback(DEVICES.map(([, address, gatewayAddress]) => ({ address, interface: gatewayAddress, roaming: false })));
    },
    shown: () => body.rows.filter(row => row.style.display !== 'none').map(row => row.name),
    // opens a filter and returns the text entered in it
    open(name) {
      page[name].show();
      return fields[`BidcosRfPage.${name}Text`].value;
    },
    // enters a text and closes the filter with "Set"
    filter(name, text) {
      fields[`BidcosRfPage.${name}Text`].value = text;
      page[name].set();
    },
  };
}

const ALL = ['Blind', 'Lamp (EG)', 'Lamp 2', 'Lamp 10'];

test('all devices are shown by name at first', () => {
  const { shown, head } = load();
  assert.deepEqual(shown(), ALL);
  assert.match(head.innerHTML, /<th class='bidcosrf_tableheader clickable bidcosrf_tableheader_active' onclick='BidcosRfPage\.sortBy\("NAME"\);'>thName&#160;<img src='\/ise\/img\/arrow_up\.gif' \/><\/th>/);
  assert.equal(head.innerHTML.match(/tableheader_active/g).length, 1);
  // one filter below each of the three titles that sort, none for the picture and the action
  const [titles, filters] = head.innerHTML.split('</tr><tr>');
  assert.deepEqual(Array.from(titles.matchAll(/<th class='([^']*)'/g), match => match[1].includes('clickable')), [true, false, true, true, false]);
  assert.deepEqual(Array.from(filters.matchAll(/<th class=["']Filter["']>([^<]*)</g), match => match[1]),
    ['BidcosRfPage.NameFilter', '&nbsp;', 'BidcosRfPage.AddressFilter', 'BidcosRfPage.GatewayFilter', '&nbsp;']);
});

test('the devices are sorted by each column in both directions', () => {
  const { page, shown, head, readGateways } = load();
  readGateways();
  page.sortBy('NAME');
  assert.deepEqual(shown(), ALL.slice().reverse());
  assert.match(head.innerHTML, /arrow_down\.gif/);
  page.sortBy('ADDRESS');
  assert.deepEqual(shown(), ['Lamp (EG)', 'Lamp 10', 'Blind', 'Lamp 2']);
  assert.match(head.innerHTML, /sortBy\("ADDRESS"\);'>thSerialNumber&#160;<img src='\/ise\/img\/arrow_up/);
  page.sortBy('ADDRESS');
  assert.deepEqual(shown(), ['Lamp 2', 'Blind', 'Lamp 10', 'Lamp (EG)']);
  // devices with the same gateway stay sorted by name
  page.sortBy('GATEWAY');
  assert.deepEqual(shown(), ['Lamp (EG)', 'Lamp 10', 'Blind', 'Lamp 2']);
  page.sortBy('GATEWAY');
  assert.deepEqual(shown(), ['Blind', 'Lamp 2', 'Lamp 10', 'Lamp (EG)']);
});

test('the devices that match all filters are shown', () => {
  const { page, shown, head, filter, readGateways } = load();
  readGateways();
  filter('NameFilter', 'lamp');
  assert.deepEqual(shown(), ['Lamp (EG)', 'Lamp 2', 'Lamp 10']);
  assert.match(head.innerHTML, /<th class="Filter_Active">BidcosRfPage\.NameFilter/);
  filter('AddressFilter', '1|4');
  assert.deepEqual(shown(), ['Lamp (EG)', 'Lamp 2']);
  filter('GatewayFilter', 'office');
  assert.deepEqual(shown(), ['Lamp 2']);
  page.sortBy('NAME');
  assert.deepEqual(shown(), ['Lamp 2'], 'sorting keeps the filters');
  page.resetFilters();
  assert.deepEqual(shown(), ALL.slice().reverse(), 'the reset keeps the order');
  assert.doesNotMatch(head.innerHTML, /Filter_Active/);
});

test('the filters are kept when the page is opened again', () => {
  const storage = new Map();
  load(storage).filter('NameFilter', 'lamp');
  const { shown, page } = load(storage);
  assert.deepEqual(shown(), ['Lamp (EG)', 'Lamp 2', 'Lamp 10']);
  page.resetFilters();
  assert.deepEqual(load(storage).shown(), ALL);
});

test('a filter that was reset is empty when it is opened again', () => {
  const { page, shown, open, filter } = load();
  assert.equal(open('NameFilter'), '');
  filter('NameFilter', 'lamp');
  assert.equal(open('NameFilter'), 'lamp');
  page.resetFilters();
  assert.equal(open('NameFilter'), '');
  page.NameFilter.set();
  assert.deepEqual(shown(), ALL);
});

test('the rows follow the gateways that are read later, the head and an open filter stay', () => {
  const { shown, head, filter, readGateways } = load();
  filter('GatewayFilter', 'office');
  assert.deepEqual(shown(), [], 'the gateways are not known yet');
  const html = head.innerHTML;
  head.innerHTML = 'open filter';
  readGateways();
  assert.deepEqual(shown(), ['Blind', 'Lamp 2']);
  assert.equal(head.innerHTML, 'open filter');
  assert.match(html, /Filter_Active/);
});

test('a device assigned to another gateway is filtered again, rows in their place are not moved', () => {
  const { page, shown, moved, filter, readGateways } = load();
  readGateways();
  filter('GatewayFilter', 'office');
  moved.length = 0;
  const target = page.m_gateways[1];
  page.m_devices[0].saveConfig({ getGateway: () => target, getRoaming: () => false });
  assert.deepEqual(shown(), ['Lamp 2']);
  assert.deepEqual(moved, []);
});

test('devices without a match are still found by the correction of unknown gateways', () => {
  const { page, shown, filter, readGateways } = load();
  page.m_gateways.pop();
  page.m_knownInterfaces.pop();
  readGateways();
  filter('NameFilter', 'blind');
  assert.deepEqual(shown(), ['Blind']);
  assert.deepEqual(Array.from(page.getUnresolvedGroups(), group => group.devices.map(device => device.getName()).join()), ['Lamp 10']);
  assert.equal(page.m_unresolvedHint.style.display, '');
});
