#!/usr/bin/env node
// Run with: node --test tests/webui/test-duty-cycle.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js', 'functions.js');
const source = fs.readFileSync(file, 'latin1');
const start = source.indexOf('var dutyCycleRequestId');
const end = source.indexOf('showDutyCycleHmIP = function', start);
assert.ok(start >= 0 && end > start);
const configFile = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js', 'configdata.js');
const configSource = fs.readFileSync(configFile, 'latin1');
const configStart = configSource.indexOf('ConfigData = Singleton.create');
const configEnd = configSource.indexOf('ConfigDataLoader.CONTENT_WIDTH =', configStart);
assert.ok(configStart >= 0 && configEnd > configStart);

const radio = {typeName: 'HmIP-CCU3', interfaceName: 'HmIP-RF', address: 'RADIO'};
const hap = {typeName: 'HmIP-HAP', interfaceName: 'HmIP-RF', address: 'HAP'};

function fixture(devices = [], loadMethod) {
  const calls = [];
  const errors = [];
  const elements = new Map();
  let configLoaded;
  function jQuery(selector) {
    if (!elements.has(selector)) {
      elements.set(selector, {
        value: selector === '#PagePathSpan' ? 'startPage' : '',
        attributes: {},
        text(value) {
          if (value === undefined) return this.value;
          this.value = value;
          return this;
        },
        css(name, value) { this[name] = value; return this; },
        attr(name, value) { this.attributes[name] = value; return this; },
        removeAttr(name) { delete this.attributes[name]; return this; },
        addClass() { return this; },
        removeClass() { return this; },
        show() { this.display = ''; },
        hide() { this.display = 'none'; },
        each() {},
      });
    }
    return elements.get(selector);
  }
  jQuery.isArray = Array.isArray;
  jQuery.each = (list, iterate) => list.forEach((value, index) => iterate(index, value));
  const context = {
    DeviceList: {
      listDevices: () => devices,
      reload: (loader) => { configLoaded = () => loader.ready(); },
    },
    RoomList: {reload: (loader) => loader.ready()},
    SubsectionList: {reload: (loader) => loader.ready()},
    jQuery,
    translateKey: (key) => key,
    conInfo() {},
    conError: (message) => errors.push(message),
    homematic: (method, params, reply) => calls.push({method, ...params, reply}),
    Singleton: {create: (instance) => instance},
    Class: {create: (definition) => function(...args) {
      Object.assign(this, definition);
      this.initialize(...args);
    }},
    window: {setTimeout() {}},
  };
  vm.runInNewContext(source.slice(start, end), context);
  vm.runInNewContext(configSource.slice(configStart, configEnd), context);
  context.ConfigData.initialize();
  context.ConfigData.isPresent = !loadMethod;
  if (loadMethod) context.ConfigData[loadMethod]();
  return {calls, errors, element: jQuery, refresh: context.showDutyCycle, finishLoading: () => configLoaded()};
}

test('status data retains multiple gateway rows and carrier sense without using BidCos fallback', () => {
  const {calls, element, refresh} = fixture([radio]);
  refresh();
  assert.equal(calls[0].method, 'Interface.getDutyCycle');
  calls[0].reply([
    {type: 'CCU2', dutyCycle: '4', carrierSense: '5'},
    {type: 'HMIP-HAP', name: 'Upstairs', dutyCycle: '8', carrierSense: '12'},
  ], null);
  assert.equal(calls.length, 1);
  assert.equal(element('#dutyCycleVal0').value, '4 %');
  assert.equal(element('#dutyCycleAddr1').value, 'HAP (Upstairs):');
  assert.equal(element('#carrierSenseVal1').value, '12 %');
  refresh();
  calls[1].reply([], null);
  assert.equal(calls.length, 2);
});

test('null status uses the original CCU query and never invents carrier sense', () => {
  const {calls, element, refresh} = fixture();
  refresh();
  calls[0].reply(null, null);
  assert.equal(calls[1].method, 'Interface.listBidcosInterfaces');
  assert.equal(calls[1].interface, 'BidCos-RF');
  calls[1].reply([
    {type: 'CCU2', isConnected: false, dutyCycle: '72'},
    {type: 'CCU2', isConnected: true, dutyCycle: ''},
    {type: 'HM-LGW', isConnected: true, dutyCycle: '62'},
    {type: 'CCU2', isConnected: true, dutyCycle: '0'},
  ], null);
  assert.equal(element('#dutyCycleVal0').value, '0 %');
  assert.equal(element('#dutyCycleAddr0').value, 'CCU:');
  assert.equal(element('#carrierSenseVal0').value, 'n/a');
  assert.equal(element('#dutyCycleVal1').value, '');
  assert.equal(calls.length, 2);
});

for (const typeName of ['RPI-RF-MOD', 'HmIP-CCU3', 'HmIP-RFUSB']) {
  test(`fallback reads measured Carrier Sense from ${typeName}, not an access point`, () => {
    const {calls, element, refresh} = fixture([hap, {...radio, typeName}]);
    refresh();
    calls[0].reply(null, null);
    calls[1].reply([{type: 'CCU2', isConnected: true, dutyCycle: '3'}], null);
    assert.equal(element('#dutyCycleVal0').value, '3 %');
    assert.equal(element('#carrierSenseVal0').value, 'n/a');
    const {method, interface: iface, address, valueKey} = calls[2];
    assert.deepEqual({method, iface, address, valueKey}, {
      method: 'Interface.getValue', iface: 'HmIP-RF', address: 'RADIO:0', valueKey: 'CARRIER_SENSE_LEVEL',
    });
    calls[2].reply('0.000000', null);
    assert.equal(element('#dutyCycleVal0').value, '3 %');
    assert.equal(element('#carrierSenseVal0').value, '0 %');
  });
}

test('fallback does not guess the radio address when the inventory is ambiguous', () => {
  const {calls, element, refresh} = fixture([radio, {...radio, address: 'OTHER'}]);
  refresh();
  calls[0].reply(null, null);
  calls[1].reply([{type: 'CCU2', isConnected: true, dutyCycle: '3'}], null);
  assert.equal(calls.length, 2);
  assert.equal(element('#dutyCycleVal0').value, '3 %');
  assert.equal(element('#carrierSenseVal0').value, 'n/a');
});

test('unavailable Carrier Sense leaves Duty Cycle visible and does not display a guessed value', () => {
  for (const [value, error] of [[null, {message: 'radio disconnected'}], ['', null], ['-1', null]]) {
    const {calls, errors, element, refresh} = fixture([radio]);
    refresh();
    calls[0].reply(null, null);
    calls[1].reply([{type: 'CCU2', isConnected: true, dutyCycle: '3'}], null);
    calls[2].reply(value, error);
    assert.equal(element('#dutyCycleVal0').value, '3 %');
    assert.equal(element('#carrierSenseVal0').value, 'n/a');
    if (error) assert.match(errors[0], /radio disconnected/);
  }
});

test('a late Carrier Sense response cannot replace a newer OpenCCU result', () => {
  const {calls, element, refresh} = fixture([radio]);
  refresh();
  calls[0].reply(null, null);
  calls[1].reply([{type: 'CCU2', isConnected: true, dutyCycle: '3'}], null);
  refresh();
  calls[3].reply([{type: 'CCU2', dutyCycle: '4', carrierSense: '5'}], null);
  calls[2].reply('90', null);
  assert.equal(element('#dutyCycleVal0').value, '4 %');
  assert.equal(element('#carrierSenseVal0').value, '5 %');
});

for (const loadMethod of ['load', 'check']) {
  test(`ConfigData.${loadMethod} retries the fallback after the device inventory is ready`, () => {
    const devices = [];
    const {calls, element, refresh, finishLoading} = fixture(devices, loadMethod);
    const readings = [{type: 'CCU2', isConnected: true, dutyCycle: '3'}];
    refresh();
    calls[0].reply(null, null);
    calls[1].reply(readings, null);
    assert.equal(calls.length, 2);
    assert.equal(element('#carrierSenseVal0').value, 'n/a');
    devices.push(radio);
    finishLoading();
    assert.equal(calls[2].method, 'Interface.getDutyCycle');
    calls[2].reply(null, null);
    calls[3].reply(readings, null);
    assert.equal(calls[4].address, 'RADIO:0');
    calls[4].reply('0', null);
    assert.equal(element('#carrierSenseVal0').value, '0 %');
  });
}

test('config readiness does not repoll when OpenCCU status data is already available', () => {
  const {calls, refresh, finishLoading} = fixture([], 'check');
  refresh();
  calls[0].reply([{type: 'CCU2', dutyCycle: '3', carrierSense: '0'}], null);
  finishLoading();
  assert.equal(calls.length, 1);
});

test('RPC errors do not trigger a fallback and a superseded fallback cannot overwrite fresh data', () => {
  const {calls, errors, element, refresh} = fixture();
  refresh();
  calls[0].reply(null, {message: 'access denied'});
  assert.equal(calls.length, 1);
  assert.match(errors[0], /access denied/);

  refresh();
  calls[1].reply(null, null);
  refresh();
  calls[3].reply([{type: 'CCU2', dutyCycle: '4', carrierSense: '5'}], null);
  calls[2].reply([{type: 'CCU2', isConnected: true, dutyCycle: '90'}], null);
  assert.equal(element('#dutyCycleVal0').value, '4 %');
  assert.equal(element('#carrierSenseVal0').value, '5 %');
});
