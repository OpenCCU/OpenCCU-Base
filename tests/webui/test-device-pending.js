#!/usr/bin/env node
// Tests for the hourglass of devices and channels without a status since the
// start of the CCU in the device list (Settings > Devices): updatePending()
// and renderStatus() in src/webui/www_source/webui/js/model/device.js and the
// request in src/webui/www_source/webui/js/model/devicelist.js.
// The device showed it as long as a single channel had not reported a status,
// i.e. forever if a channel never does (OpenCCU/OpenCCU#4973). Also the flags
// next to it, e.g. UNREACH.
// Run with: node --test tests/webui/test-device-pending.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

// The device 100 with the channels 101 (maintenance), 102 and 103 in the
// device list; update(response) loads the status with the given answer of
// getPendingChannels and returns which of the cells show an hourglass.
function makeDeviceList() {
  const cells = Object.fromEntries(['DeviceStatus100', 'ChannelStatus101', 'ChannelStatus102', 'ChannelStatus103']
    .map((id) => [id, { innerHTML: '' }]));
  let response;
  const requests = [];
  const hints = [];
  const handlers = {};
  const shown = [];
  const closed = [];
  const documentHandlers = {};
  const context = {
    // Class.create(), Singleton.create() and Ajax.Request of Prototype
    Class: { create: (...args) => {
      const proto = args[args.length - 1];
      const Constructor = function () {};
      Constructor.prototype = proto;
      return Constructor;
    } },
    Singleton: { create: (...args) => args[args.length - 1] },
    Ajax: { Request: function (url, options) { requests.push(options.postBody); options.onComplete({ responseText: response }); } },
    ReGa: { encode: (script) => script },
    SessionId: '@0123456789@',
    homematic: () => {},
    translateKey: (key) => key,
    document: { getElementById: (id) => cells[id] || null },
    // the elements with the flags of a cell and the document, see Device.initFlagHints()
    jQuery: Object.assign((element) => ({
      find: () => {
        const labels = [...element.innerHTML.matchAll(/aria-label="([^"]*)"/g)].map((match) => match[1]);
        return {
          each(fn) { labels.forEach((label) => fn.call({ getAttribute: () => label, hint: (text) => hints.push(text) })); return this; },
          powerTip() { return this; },
          on(type, fn) { handlers[type] = fn; return this; },
        };
      },
      data: (key, value) => {
        if (key === 'displayController') return {
          show: (...args) => shown.push(args),
          hide: (...args) => closed.push([element.getAttribute(), ...args]),
        };
        assert.equal(key, 'powertip');
        return element.hint(value);
      },
      off(type) { delete documentHandlers[type]; return this; },
      one(type, fn) { documentHandlers[type] = fn; return this; },
    }), { powerTip: { closeTip: 'closeTip' } }),
  };
  vm.createContext(context);
  vm.runInContext('Array.prototype.each = function(fn) { this.forEach(function(item) { fn(item); }); };', context);
  vm.runInContext(read('www_source', 'webui', 'js', 'model', 'device.js'), context);
  vm.runInContext(read('www_source', 'webui', 'js', 'model', 'devicelist.js'), context);
  vm.runInContext(`
    var device = new Device();
    device.id = "100";
    device.channels = [{ id: "101" }, { id: "102" }, { id: "103" }];
    DeviceList.devices = { "100": device };
  `, context);
  return {
    cells,
    hints,
    handlers,
    shown,
    closed,
    documentHandlers,
    requests,
    device: context.device,
    update: (text) => {
      response = text;
      context.DeviceList.updateDeviceStatus();
      return Object.keys(cells).filter((id) => cells[id].innerHTML.includes('StatusPending'));
    },
  };
}

test('no channel has reported a status: the device and its channels have an hourglass', () => {
  const { update, cells } = makeDeviceList();
  assert.deepEqual(update('102 103 100 '), ['DeviceStatus100', 'ChannelStatus102', 'ChannelStatus103']);
  assert.match(cells.DeviceStatus100.innerHTML, /title="hintStatusPending"/);
});

test('one of the channels has reported a status: the device has no hourglass', () => {
  assert.deepEqual(makeDeviceList().update('103 '), ['ChannelStatus103']);
});

test('all channels have reported a status: no hourglass', () => {
  assert.deepEqual(makeDeviceList().update(''), []);
});

test('the hourglass goes when the status is loaded again', () => {
  const { update } = makeDeviceList();
  update('102 103 100 ');
  assert.deepEqual(update('103 '), ['ChannelStatus103']);
  assert.deepEqual(update(''), []);
});

test('the other status texts of the device stay', () => {
  const { update, device, cells } = makeDeviceList();
  device.UNREACH = true;
  update('102 103 100 ');
  assert.match(cells.DeviceStatus100.innerHTML, /StatusPending.*UNREACH/);
  update('103 ');
  assert.doesNotMatch(cells.DeviceStatus100.innerHTML, /StatusPending/);
  assert.match(cells.DeviceStatus100.innerHTML, /UNREACH/);
});

// The flags used to be texts with the same color (OpenCCU/OpenCCU#1173).
test('each flag has an icon with a color and a translated hint', () => {
  const { update, device, cells, hints } = makeDeviceList();
  const flags = {
    UNREACH: 'UNREACH', SABOTAGE: 'SABOTAGE', ERROR_OVERHEAT: 'OVERHEAT', LOWBAT: 'LOWBAT',
    DUTY_CYCLE: 'DUTYCYCLE', CONFIG_PENDING: 'CONFIG', UPDATE_PENDING: 'UPDATE',
  };
  Object.keys(flags).forEach((key) => { device[key] = true; });
  device.enabledServiceMsg = false;
  update('');
  const names = [...Object.values(flags), 'NOSERVICEMSG'];
  const expected = names.map((name) => (name === 'NOSERVICEMSG' ? 'NO SERVICEMSG' : name) + ': hintDeviceFlag' + name);
  assert.equal(cells.DeviceStatus100.innerHTML, '<div class="DeviceFlags">' + names.map((name, i) =>
    `<span class="DeviceFlag DeviceFlag_${name}" role="img" tabindex="0" aria-label="${expected[i]}"></span>`).join('') + '</div>');
  assert.deepEqual(hints, expected);

  const css = read('www_source', 'webui', 'css', 'devicelist.css');
  const languages = ['de', 'en'].map((lang) => read('www', 'webui', 'js', 'lang', lang, 'translate.lang.js'));
  const colors = {};
  names.forEach((name) => {
    const rule = css.match(new RegExp('\\.DeviceFlag_' + name + '\\b[^{}]*\\{\\s*background-color: (#[0-9A-F]{6});'));
    assert.ok(rule, 'no color for ' + name);
    colors[name] = rule[1];
    const icon = css.match(new RegExp('\\.DeviceFlag_' + name + ' \\{ background-image: url\\(/(ise/img/\\w+\\.svg)\\);'));
    assert.ok(icon, 'no icon for ' + name);
    assert.match(read('www', icon[1]), /^<svg [^>]*viewBox="0 0 16 16">[\s\S]*<\/svg>\n$/);
    languages.forEach((texts) => assert.match(texts, new RegExp('"hintDeviceFlag' + name + '" : "[^"]+",')));
  });
  assert.match(css, /\.DeviceFlag:focus-visible \{\s*outline: /);
  assert.equal(new Set(['UNREACH', 'LOWBAT', 'CONFIG', 'NOSERVICEMSG'].map((name) => colors[name])).size, 4);
});

test('a device without flags shows none', () => {
  const { update, device, cells, hints } = makeDeviceList();
  device.enabledServiceMsg = true;
  update('');
  assert.equal(cells.DeviceStatus100.innerHTML, '');
  assert.deepEqual(hints, []);
});

test('a tap on a flag shows its hint until the next touch and does not open the device', () => {
  const { update, device, handlers, shown, documentHandlers } = makeDeviceList();
  device.UNREACH = true;
  update('');
  let prevented = 0;
  // the list was scrolled
  handlers.touchend.call({}, { cancelable: false, preventDefault: () => { prevented++; } });
  assert.deepEqual([prevented, shown.length], [0, 0]);
  handlers.touchend.call({}, { cancelable: true, preventDefault: () => { prevented++; } });
  assert.deepEqual([prevented, shown], [1, [[true, true]]]);
  assert.equal(documentHandlers['touchstart.DeviceFlag'], 'closeTip');
});

test('the hint of a flag is closed before the cell is shown again', () => {
  const { cells, update, device, closed } = makeDeviceList();
  device.UNREACH = true;
  update('');
  assert.deepEqual(closed, []);
  device.UNREACH = false;
  update('');
  assert.deepEqual(closed, [['UNREACH: hintDeviceFlagUNREACH', true]]);
  assert.equal(cells.DeviceStatus100.innerHTML, '');
});

test('an error page marks nothing', () => {
  assert.deepEqual(makeDeviceList().update('<html>100 102</html>'), []);
});

test('one request for all devices', () => {
  const { update, requests } = makeDeviceList();
  update('');
  assert.equal(requests.length, 1);
  assert.match(requests[0], /getPendingChannels/);
});

test('the tooltip of the hourglass is translated', () => {
  for (const lang of ['de', 'en']) {
    assert.match(read('www', 'webui', 'js', 'lang', lang, 'translate.lang.js'), /"hintStatusPending" : "/);
  }
});
