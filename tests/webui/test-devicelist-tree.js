#!/usr/bin/env node
// Tests for the tree of the device list (Settings > Devices),
// DeviceListPage in src/webui/www_source/webui/js/pages/systemconfig/devicelistpage.js.
// Entering the page again (e.g. after the settings of a device) collapsed
// every device, but the footer still offered "close tree", so the first
// click did nothing visible (OpenCCU/OpenCCU#673). Expanding or collapsing
// all devices one by one did not change the footer either.
// The name filter did not find the channels of a device (OpenCCU/OpenCCU#244).
// The page object is run with stubs of the page environment (Prototype,
// DeviceList, templates, filters, footer).
// Run with: node --test tests/webui/test-devicelist-tree.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js', 'pages', 'systemconfig', 'devicelistpage.js');
const SOURCE = fs.readFileSync(FILE, 'latin1');

// the environment of the page: Prototype extensions and the globals it uses
const ENVIRONMENT = `
  Array.prototype.each = function(fn, ctx) { for (var i = 0; i < this.length; i++) { fn.call(ctx, this[i], i); } };
  String.prototype.escapeHTML = function() { return this.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  Array.prototype.ex_sortBy = function(key) { return this.slice().sort(function(a, b) { return a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0; }); };
  var PLATFORM = "Central";
  var Page = {};
  var Singleton = { create: function(base, obj) { return obj; } };
  var footer = null;
  function setFooter(html) { footer = html; }
  function setPath() {}
  function translateKey(key) { return key; }
  function translateJSTemplate() {}
  function translatePage() {}
  function jQuery() { return { each: function() {}, draggable: function() {} }; }
  var MainMenu = { select: function() {} };
  var Event = { stop: function() {} };
  var eQ3 = { HomeMatic: { Event: { fire: function() {} } } };
  var userIsNoExpert = true;
  var elements = {};
  function $(id) {
    if (!elements[id]) {
      elements[id] = { id: id, shown: null, innerHTML: "",
        show: function() { this.shown = true; }, hide: function() { this.shown = false; },
        cursor: "default", setStyle: function(style) { this.cursor = style.cursor; } };
    }
    return elements[id];
  }
  function acceptAll() {
    return { match: function() { return true; }, matchString: function() { return true; },
      matchStringArray: function() { return true; }, matchArray: function() { return true; },
      reset: function() {} };
  }
  // the name filter: finds texts that contain its value
  var StringFilter = function(name, callback) {
    if (name != "DeviceListPage.NameFilter") { return acceptAll(); }
    var filter = this;
    filter.value = "";
    filter.match = function(text) { return text.toLowerCase().indexOf(filter.value) != -1; };
    filter.reset = function() { filter.value = ""; };
    filter.enter = function(value) { filter.value = value; callback(); };
  };
  var ListFilter = acceptAll;
  ListFilter.withNone = list => list;
  var RoomList = { list: function() { return []; } };
  var SubsectionList = { list: function() { return []; } };
  var window = this;
  function setTimeout(fn) { if (typeof fn == "string") { eval(fn); } else { fn(); } }
  function clearTimeout() {}

  // devices: two BidCos-RF devices with three channels, an HmIP device with
  // a channel and three virtual receivers (only the first is shown to
  // non-experts)
  var devices = [];
  var channelsById = {};
  function makeDevice(id, name, iface, type, channelTypes) {
    var device = { id: id, name: name, interfaceName: iface, inInbox: false, groups: [], singles: [], channels: [],
      deviceType: { name: type } };
    channelTypes.forEach(function(channelType, i) {
      var channel = { id: id + "_" + (i + 1), name: name + ":" + (i + 1), index: String(i + 1), channelType: channelType, device: device,
        deviceType: device.deviceType };
      device.channels.push(channel);
      device.singles.push(channel);
      channelsById[channel.id] = channel;
    });
    devices.push(device);
    return device;
  }
  makeDevice("1001", "Aktor Flur", "BidCos-RF", "HM-LC-Sw1-FM", ["SWITCH"]);
  makeDevice("1002", "Fernbedienung", "BidCos-RF", "HM-RC-4-2", ["KEY", "KEY", "KEY"]);
  makeDevice("1003", "Steckdose", "HmIP-RF", "HMIP-PSM", ["SWITCH_TRANSMITTER", "SWITCH_VIRTUAL_RECEIVER",
    "SWITCH_VIRTUAL_RECEIVER", "SWITCH_VIRTUAL_RECEIVER"]);
  // the first two keys of the remote control become a channel group
  var groups = {};
  function groupKeys() {
    var device = devices[1], keys = device.singles.splice(0, 2);
    groups.G = { id: "G", device: device, channels: keys };
    device.groups.push(groups.G);
  }
  var DeviceList = {
    removeEvent: { add: function() {} },
    listDevices: function() { return devices; },
    listChannels: function() { return Object.keys(channelsById).map(function(id) { return channelsById[id]; }); },
    getChannelGroup: function(id) { return groups[id]; },
    getDevice: function(id) { return devices.filter(function(d) { return d.id == id; })[0]; },
    updateDeviceStatus: function() {}
  };
  var positionCalls = [];
  var ListPosition = {
    show: function(key) { positionCalls.push("show " + key); },
    contentLoaded: function() { positionCalls.push("loaded"); },
    forget: function() { positionCalls.push("forget"); }
  };
  var TrimPath = { parseTemplate: function() { return { process: function() { return ""; } }; } };
  var DEVICELIST_TREE_JST = "", DEVICELIST_FLAT_JST = "";
`;

function load() {
  const context = {};
  vm.createContext(context);
  vm.runInContext(ENVIRONMENT, context);
  vm.runInContext(SOURCE, context);
  const page = vm.runInContext('DeviceListPage', context);
  page.initialize();
  const footer = () => {
    const html = vm.runInContext('footer', context);
    if (html === page.TREE_EXPANDED_FOOTER_HTML) return 'close';
    if (html === page.TREE_COLLAPSED_FOOTER_HTML) return 'open';
    return html;
  };
  const devices = vm.runInContext('devices', context);
  // (as arrays of this realm, for deepEqual)
  const expanded = () => Array.from(devices, (device) => device._expanded === true);
  // the channels of the HmIP device that are in the tree
  const hmipVisible = () => Array.from(devices[2].channels, (channel) => channel._isVisible);
  // the calls of ListPosition since the last call
  const positionCalls = () => Array.from(vm.runInContext('positionCalls.splice(0)', context));
  return { page, footer, devices, expanded, hmipVisible, positionCalls, context };
}

test('the device list opens with a collapsed tree and offers to open it', () => {
  const { page, footer, expanded } = load();
  page.enter();
  assert.deepEqual(expanded(), [false, false, false]);
  assert.equal(footer(), 'open');
});

test('an expanded tree stays expanded when the device list is entered again', () => {
  const { page, footer, expanded, hmipVisible } = load();
  page.enter();
  page.expandTree();
  assert.deepEqual(expanded(), [true, true, true]);
  assert.equal(footer(), 'close');
  assert.deepEqual(hmipVisible(), [true, true, false, false]);

  // back from the settings of a device
  page.leave();
  page.enter();
  assert.deepEqual(expanded(), [true, true, true]);
  assert.equal(footer(), 'close');
  // the virtual receivers hidden from non-experts stay hidden
  assert.deepEqual(hmipVisible(), [true, true, false, false]);

  page.collapseTree();
  assert.deepEqual(expanded(), [false, false, false]);
  assert.equal(footer(), 'open');
  page.enter();
  assert.deepEqual(expanded(), [false, false, false]);
  assert.equal(footer(), 'open');
});

test('expanding all devices one by one offers to close the tree', () => {
  const { page, footer, devices, expanded } = load();
  page.enter();
  for (const device of devices.slice(0, 2)) {
    page.expandDevice(null, device.id);
    assert.equal(footer(), 'open');
  }
  page.expandDevice(null, devices[2].id);
  assert.deepEqual(expanded(), [true, true, true]);
  assert.equal(footer(), 'close');

  page.collapseDevice(null, devices[1].id);
  assert.equal(footer(), 'open');

  // a device expanded by hand stays expanded as well
  page.enter();
  assert.deepEqual(expanded(), [true, false, true]);
  assert.equal(footer(), 'open');
});

test('the position in the tree is remembered, the one in the sorted list is not', () => {
  const { page, positionCalls } = load();
  page.enter();
  assert.deepEqual(positionCalls(), ['show DeviceListPage/1', 'loaded']);
  page.sortBy('NAME');
  assert.deepEqual(positionCalls(), ['show DeviceListPage/2', 'loaded', 'forget']);
  // the page is entered with the tree again
  page.leave();
  page.enter();
  assert.deepEqual(positionCalls(), ['show DeviceListPage/1', 'loaded']);
});

test('a page opened before the device list was built is not replaced by it', () => {
  const { page, positionCalls, context } = load();
  vm.runInContext(`var timers = [];
    function setTimeout(fn) { timers.push(fn); }
    function runTimers() { while (timers.length > 0) { var fn = timers.shift(); if (typeof fn == "string") { eval(fn); } else { fn(); } } }`, context);
  page.enter();
  page.leave();
  vm.runInContext('$("content").innerHTML = "next page"; runTimers();', context);
  assert.equal(vm.runInContext('$("content").innerHTML', context), 'next page');
  assert.deepEqual(positionCalls(), []);
  // entered again, it is built
  page.enter();
  vm.runInContext('runTimers();', context);
  assert.deepEqual(positionCalls(), ['show DeviceListPage/1', 'loaded']);
});

test('leaving the device list before it was built ends the wait cursor', () => {
  const { page, context } = load();
  vm.runInContext('var timers = []; function setTimeout(fn) { timers.push(fn); }', context);
  // runs the next timer, also one that leave() has cancelled too late
  const runTimer = () => vm.runInContext('var fn = timers.shift(); if (typeof fn == "string") { eval(fn); } else { fn(); }', context);
  const cursor = () => vm.runInContext('$("content").cursor', context);

  // left before the build was requested
  page.enter();
  page.leave();
  runTimer();
  assert.equal(cursor(), 'default');

  // left between the request and the build
  page.enter();
  runTimer();
  assert.equal(cursor(), 'wait');
  page.leave();
  assert.equal(cursor(), 'default');
  runTimer();
  assert.equal(cursor(), 'default');

  // e.g. a dialog of the list closed after it was left
  page.beginUpdateView();
  assert.equal(cursor(), 'default');
});

// what the tree shows: the open devices with their channels, the channel groups
// as [id, channels]
function tree({ page }) {
  const shown = (channels) => Array.from(channels).filter((channel) => channel._isVisible && channel._isShown).map((channel) => channel.id);
  return Array.from(page.filterDevices(page.devices), (device) => [device.name, device._isOpen ? [
    ...Array.from(device.groups).filter((group) => group._isShown).map((group) => [group.id, shown(group.channels)]),
    ...shown(device.singles)] : 'closed']);
}

function loadNamed() {
  const loaded = load();
  vm.runInContext(`groupKeys();
    devices[1].channels[1].name = "Licht K\u00fcche"; devices[1].channels[2].name = "Rollladen";
    devices[2].channels[0].name = "Licht Lampe";
    // hidden from non-experts
    devices[2].channels[3].name = "Licht versteckt";`, loaded.context);
  loaded.page.enter();
  return loaded;
}

test('the name filter finds a device by the names of its channels and shows only these', () => {
  const loaded = loadNamed();
  const { page, footer, expanded } = loaded;
  assert.deepEqual(tree(loaded), [['Aktor Flur', 'closed'], ['Fernbedienung', 'closed'], ['Steckdose', 'closed']]);

  page.NameFilter.enter('licht');
  assert.deepEqual(tree(loaded), [['Fernbedienung', [['G', ['1002_2']]]], ['Steckdose', ['1003_1']]]);
  assert.equal(footer(), 'close');
  page.NameFilter.enter('rollladen');
  assert.deepEqual(tree(loaded), [['Fernbedienung', ['1002_3']]]);
  // a channel that the tree does not show
  page.NameFilter.enter('versteckt');
  assert.deepEqual(tree(loaded), []);
  assert.equal(footer(), 'open');
  // the name of the device matches: as without the filter
  page.NameFilter.enter('steckdose');
  assert.deepEqual(tree(loaded), [['Steckdose', 'closed']]);

  page.resetFilters();
  assert.deepEqual(tree(loaded), [['Aktor Flur', 'closed'], ['Fernbedienung', 'closed'], ['Steckdose', 'closed']]);
  assert.deepEqual(expanded(), [false, false, false]);
});

test('a device found by a channel shows all channels after it was collapsed and expanded', () => {
  const loaded = loadNamed();
  const { page, context } = loaded;
  page.NameFilter.enter('licht');
  page.collapseDevice(null, '1003');
  assert.equal(vm.runInContext('elements.DeviceListPage1003_1.shown', context), false);
  // also when the list is built again, e.g. after a dialog
  page.beginUpdateView();
  assert.deepEqual(tree(loaded), [['Fernbedienung', [['G', ['1002_2']]]], ['Steckdose', 'closed']]);
  page.expandDevice(null, '1003');
  assert.equal(vm.runInContext('elements.DeviceListPage1003_2.shown', context), true);
  page.beginUpdateView();
  assert.deepEqual(tree(loaded)[1], ['Steckdose', ['1003_1', '1003_2']]);

  page.collapseGroup(null, 'G');
  page.beginUpdateView();
  assert.deepEqual(tree(loaded)[0], ['Fernbedienung', [['G', []]]]);
  page.expandGroup(null, 'G');
  page.beginUpdateView();
  assert.deepEqual(tree(loaded)[0], ['Fernbedienung', [['G', ['1002_1', '1002_2']]]]);

  // the next filter shows only the channels it finds again
  page.NameFilter.enter('lampe');
  assert.deepEqual(tree(loaded), [['Steckdose', ['1003_1']]]);
});

test('the buttons for the tree apply to the devices found by a channel, too', () => {
  const loaded = loadNamed();
  const { page, footer } = loaded;
  page.NameFilter.enter('licht');
  page.collapseTree();
  assert.deepEqual(tree(loaded), [['Fernbedienung', 'closed'], ['Steckdose', 'closed']]);
  assert.equal(footer(), 'open');
  page.expandTree();
  assert.deepEqual(tree(loaded), [['Fernbedienung', [['G', ['1002_1', '1002_2']], '1002_3']], ['Steckdose', ['1003_1', '1003_2']]]);
  assert.equal(footer(), 'close');
});

test('devices opened by the filter do not expand the whole tree when the page is entered again', () => {
  const loaded = loadNamed();
  const { page, expanded } = loaded;
  page.NameFilter.enter('lampe');
  page.enter();
  assert.deepEqual(expanded(), [false, false, false]);
  page.NameFilter.enter('lampe');
  page.collapseDevice(null, '1003');
  page.expandDevice(null, '1003');
  page.enter();
  assert.deepEqual(expanded(), [false, false, true]);
});

test('the open tree shows the same channels as a device expanded by hand', () => {
  const loaded = load();
  const { page, devices } = loaded;
  vm.runInContext(`var weekProgram = { id: "1003_5", name: "Wochenprogramm", index: "5", channelType: "WEEK_PROGRAM", device: devices[2],
      deviceType: devices[2].deviceType };
    devices[2].channels.push(weekProgram); devices[2].singles.push(weekProgram);`, loaded.context);
  page.enter();
  page.expandDevice(null, '1003');
  const visible = () => Array.from(devices[2].channels).filter((channel) => channel._isVisible).map((channel) => channel.id);
  assert.deepEqual(visible(), ['1003_1', '1003_2']);
  page.expandTree();
  assert.deepEqual(visible(), ['1003_1', '1003_2']);
  page.enter();
  assert.deepEqual(visible(), ['1003_1', '1003_2']);
  // not found by the name filter either
  page.NameFilter.enter('wochenprogramm');
  assert.deepEqual(tree(loaded), []);
});

test('the template shows the state set for the devices, groups and channels', () => {
  const template = fs.readFileSync(path.join(path.dirname(FILE), '..', '..', '..', 'resource', 'devicelist_tree.jst'), 'latin1');
  assert.doesNotMatch(template, /_expanded/);
  assert.equal(template.match(/\{if !channel\._isShown\}/g).length, 3);
  assert.equal(template.match(/\{if !group\._isShown\}/g).length, 1);
});
