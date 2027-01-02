#!/usr/bin/env node
// Tests for the controls of the channel lists ("Status and control") whose
// device configuration cannot be read, e.g. as its interface is not available
// (src/webui/www_source/ise/js/PowerMeter.js, PowerMeterESI.js and
// iseHmIPUniversalLightReceiver.js, rega/www/esp/controls/universal_light_receiver.fn):
// an exception of one control stops the scripts of all channels after it, so
// the list stays untranslated (OpenCCU/OpenCCU#4964).
// Run with: node --test tests/webui/test-control-no-paramset.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js');
const LIGHT_RECEIVER = path.join(JS, '..', '..', '..', 'rega', 'www', 'esp', 'controls', 'universal_light_receiver.fn');
const read = (file) => fs.readFileSync(path.join(JS, file), 'latin1').replace(/\r\n/g, '\n');

// Loads a file with a jQuery that records the texts and the visibility of the
// elements by their selector. paramset is the answer to Interface.getParamset.
function load(file, paramset, metadata = null, linkPeers = null) {
  const elements = {};
  const errors = [];
  const sent = [];
  const jQuery = (selector) => {
    const element = elements[selector] || (elements[selector] = { clicks: 0, css: [] });
    const api = {
      show() { element.shown = true; return api; },
      hide() { element.shown = false; return api; },
      html(html) { element.html = html; return api; },
      text(text) { element.text = text; return api; },
      bind() { return api; },
      css(name, value) { element.css.push([name, value]); return api; },
      removeAttr() { return api; },
      click() { element.clicks++; return api; },
      prop() { return api; },
      unbind() { return api; },
      val(value) {
        if (value === undefined) { return element.value; }
        element.value = value;
        return api;
      },
    };
    return api;
  };
  jQuery.each = (list, callback) => (list || []).forEach((item, index) => callback(index, item));
  const homematic = (method, params, callback) => {
    const results = {
      'Interface.getParamset': paramset,
      'Interface.getMetadata': metadata,
      'Interface.getLinkPeers': linkPeers,
      'SysVar.getValue': '1234',
      'system.getEnergyPrice': { currency: 'EUR', curPrice: 0.3, gasPrice: 0.1, gasHeatingValue: 10, gasConditionNumber: 1 },
    };
    assert.ok(method in results, method);
    if (callback) { callback(results[method]); }
    return results[method];
  };
  homematic.send = (method, params) => sent.push([method, params.value]);
  const context = vm.createContext({
    jQuery,
    homematic,
    conInfo() {},
    console: { log() {}, error: (message) => errors.push(message) },
    translateKey: (key) => key,
    addLeadingZero: (value) => String(value).padStart(2, '0'),
    // like Prototype
    Class: { create: () => function () { this.initialize.apply(this, arguments); } },
  });
  vm.runInContext(read(file), context);
  return { context, elements, errors, sent };
}

function powerMeter(chType, paramset) {
  const page = load('PowerMeter.js', paramset);
  const control = new page.context.isePowerMeter(7, {
    chType, iface: 'BidCos-RF', chAddress: 'ABC0000001:2', unitEnergyCounter: 'Wh', valEnergyCounter: 5000,
  });
  return { ...page, type: control.measurementType, unit: page.elements["[name = '7EnergyCostDeviceUnit']"].html };
}

test('PowerMeter: a channel type that only measures electricity keeps its unit', () => {
  for (const chType of ['POWERMETER', 'ENERGIE_METER_TRANSMITTER']) {
    const { type, unit, errors, elements } = powerMeter(chType, null);
    assert.equal(type, 'Electricity', chType);
    assert.equal(unit, 'Wh', chType);
    assert.equal(elements["[name='7channelActiv']"].shown, true, chType);
    assert.notEqual(elements['#7resetEnergyCounter'].shown, false, chType);
    assert.deepEqual(errors, ['PowerMeter: cannot read the MASTER paramset of ABC0000001:2 (BidCos-RF)']);
  }
});

test('PowerMeter: the sensor of the other channel types is unknown', () => {
  for (const chType of ['POWERMETER_IGL', 'POWERMETER_IEC1', 'POWERMETER_IEC2']) {
    const { type, unit, errors, elements } = powerMeter(chType, null);
    assert.equal(type, 'Unknown', chType);
    assert.equal(unit, '', chType);
    assert.equal(elements['#7EnergyCostCCU'], undefined, chType + ': no costs');
    assert.equal(elements['#7resetEnergyCounter'].shown, false, chType + ': which counter to set is unknown');
    assert.equal(errors.length, 1, chType);
  }
  // the channel for the energy fed in is only shown with an IEC sensor
  assert.equal(powerMeter('POWERMETER_IEC2', null).elements['#7channelNotActiv'].shown, true);
});

test('PowerMeter: the sensor is read from the configuration', () => {
  assert.equal(powerMeter('POWERMETER_IGL', { METER_TYPE: '0' }).type, 'Gas');
  assert.equal(powerMeter('POWERMETER_IGL', { METER_TYPE: '1' }).type, 'Electricity');
  assert.equal(powerMeter('POWERMETER_IEC1', { METER_TYPE: '3' }).type, 'IEC');
  assert.equal(powerMeter('POWERMETER_IEC1', {}).type, 'IEC');
  const { type, errors } = powerMeter('POWERMETER', {});
  assert.equal(type, 'Electricity');
  assert.deepEqual(errors, []);
});

function powerMeterESI(chn, paramset, metadata) {
  const page = load('PowerMeterESI.js', paramset, metadata);
  const control = new page.context.isePowerMeterESI(7, {
    chn, chType: 'ENERGIE_METER_TRANSMITTER', iface: 'HmIP-RF', chAddress: 'ABC0000001:' + chn, unitEnergyCounter: 'Wh',
  });
  return { ...page, type: control.measurementType };
}

test('PowerMeterESI: the panel "no sensor" is shown and the stored sensor is kept', () => {
  const { type, elements, errors, sent } = powerMeterESI(1, null, 'SENSOR_ES_GAS');
  assert.equal(type, 'SENSOR_UNKNOWN');
  assert.equal(elements['#noSensorAvailable_7'].shown, true);
  assert.equal(elements["[name='curConsumptionPanel_7']"].shown, false);
  assert.deepEqual(sent, []);
  assert.deepEqual(errors, ['PowerMeterESI: cannot read the MASTER paramset of ABC0000001:1 (HmIP-RF)']);
  assert.equal(powerMeterESI(2, null).type, -1);
});

test('PowerMeterESI: a sensor that was read is stored', () => {
  const { type, sent, errors } = powerMeterESI(1, { CHANNEL_OPERATION_MODE: '2' }, 'SENSOR_ES_GAS');
  assert.equal(type, 'SENSOR_ES_LED');
  assert.deepEqual(sent, [['Interface.setMetadata', 'SENSOR_ES_LED']]);
  assert.deepEqual(errors, []);
  assert.equal(powerMeterESI(2, {}).type, -1);
});

// iseThermostat.js
function thermostat(paramset, { linkPeers = null, temperature = '21.5' } = {}) {
  const page = load('iseThermostat.js', paramset, null, linkPeers);
  const sliders = [];
  const buttons = {};
  const channels = {
    'ABC0000001:7': { address: 'ABC0000001:7', channelType: 'CLIMATECONTROL_FLOOR_TRANSMITTER' },
    'ABC0000002:1': { address: 'ABC0000002:1', channelType: 'CLIMATECONTROL_FLOOR_TRANSCEIVER' },
  };
  Object.assign(page.context, {
    sliderControl: function (...args) {
      sliders.push(args.slice(5, 7));
      this.f_setValue = (value) => sliders.push(value);
    },
    JControlBtn: { on() {}, off() {}, pressed() {} },
    DeviceList: {
      getDeviceByAddress: () => ({ channels: [channels['ABC0000001:7']] }),
      getChannelByAddress: (address) => channels[address],
    },
  });
  const control = new page.context.iseThermostatHMIP({
    chID: 7, chAddress: 'ABC0000001:1', chInterface: 'HmIP-RF', SET_POINT_TEMPERATURE: temperature, SET_POINT_MODE: '1',
  });
  const label = (id) => page.elements['#7' + id].text || page.elements['#7' + id].html;
  return { ...page, control, sliders, labels: [label('Off'), label('On')] };
}

test('HmIP thermostat: the whole range is offered', () => {
  const { control, elements, errors, sliders, labels } = thermostat(null);
  assert.deepEqual([control.min, control.max, control.off, control.on], [5, 30, 4.5, 30.5]);
  assert.deepEqual(sliders, [[5, 30], 66]);
  assert.deepEqual(labels, ['actionStatusControlLblOff', 'actionStatusControlLblOn']);
  assert.equal(elements['#7Deg'].value, '21.5');
  assert.deepEqual(errors, ['iseThermostatHMIP: cannot read the MASTER paramset of ABC0000001:1 (HmIP-RF)']);
  // the configuration was read, but has no limits
  const { min, max, off, on } = thermostat({}).control;
  assert.deepEqual([min, max, off, on], [5, 30, 4.5, 30.5]);
});

test('HmIP thermostat: the limits are read from the configuration', () => {
  const limited = thermostat({ TEMPERATURE_MINIMUM: '12.0', TEMPERATURE_MAXIMUM: '24.0' });
  assert.deepEqual([limited.control.min, limited.control.max, limited.control.off, limited.control.on], [12, 24, 12, 24]);
  assert.deepEqual(limited.labels, ['minTemp', 'maxTemp']);
  assert.deepEqual(limited.errors, []);
  const whole = thermostat({ TEMPERATURE_MINIMUM: '4.5', TEMPERATURE_MAXIMUM: '30.5' });
  assert.deepEqual([whole.control.min, whole.control.max, whole.control.off, whole.control.on], [5, 30, 4.5, 30.5]);
  assert.deepEqual(whole.labels, ['actionStatusControlLblOff', 'actionStatusControlLblOn']);
});

test('HmIP thermostat: a link to a device that the WebUI does not know', () => {
  const allowed = (linkPeers) => thermostat({}, { linkPeers }).control.heatingCoolingAllowed;
  assert.equal(allowed(['ABC0000009:1']), true);
  assert.equal(allowed(['ABC0000009:1', 'ABC0000002:1']), false);
  assert.equal(allowed(null), true);
});

test('universal light receiver: the effect buttons stay as they are', () => {
  const { context, elements, errors } = load('iseHmIPUniversalLightReceiver.js', null);
  context.setURLEffectBtnActive(7, 'ABC0000001:0');
  assert.deepEqual(elements, {});
  assert.deepEqual(errors, ['setURLEffectBtnActive: cannot read the MASTER paramset of ABC0000001:0 (HmIP-RF)']);
});

test('universal light receiver: the button of an effect without a color is disabled', () => {
  const paramset = {};
  for (let effect = 1; effect <= 10; effect++) {
    for (let sub = 1; sub <= 8; sub++) {
      const type = ((effect === 3) && (sub === 5)) ? '1' : '0';
      paramset[`${String(effect).padStart(2, '0')}_EFFECT_0${sub}_COLOR_HUE_SATURATION_COLOR_TEMPERATURE_TYPE`] = type;
    }
  }
  const { context, elements, errors } = load('iseHmIPUniversalLightReceiver.js', paramset);
  context.setURLEffectBtnActive(7, 'ABC0000001:0');
  assert.equal(elements['#ulrEffect_1_7'].clicks, 1);
  assert.equal(elements['#ulrEffect_3_7'].clicks, 0);
  assert.deepEqual(errors, []);
});

test('universal light receiver: default range of the color temperature', () => {
  // the script that the control writes: from reading the configuration to the range
  const blocks = fs.readFileSync(LIGHT_RECEIVER, 'latin1').match(/^ *WriteLine\("var chnDescription[^]*?opts\.colorTempMax = .*$/gm);
  assert.equal(blocks.length, 2);
  for (const block of blocks) {
    const script = [...block.matchAll(/^ *WriteLine\("(.*)"\);$/gm)].map((m) => m[1].replace(/"#\w+#"/g, 'x')).join('\n');
    const range = (paramset) => {
      const context = vm.createContext({ homematic: () => paramset, colorTemp: 0 });
      vm.runInContext(script, context);
      return [context.opts.colorTempMin, context.opts.colorTempMax];
    };
    assert.deepEqual(range(null), [2000, 6500]);
    assert.deepEqual(range({ HARDWARE_COLOR_TEMPERATURE_WARM_WHITE: '2200', HARDWARE_COLOR_TEMPERATURE_COLD_WHITE: '5000' }), [2200, 5000]);
  }
});
