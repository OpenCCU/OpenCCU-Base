#!/usr/bin/env node
// Tests for the parts of the WebUI the HmIP-DRI2 (input module for DIN rail
// mount, 2 channels) needs. Its channels, as in device_dri2.xml of
// HMIPServer.jar: 0 MAINTENANCE, 1 POWER_MAINS_TRANSMITTER (mains failure,
// with parameters, not linkable), 2 and 3 MULTI_MODE_INPUT_TRANSMITTER.
//
// - The inputs are contacts when the device is taught in
//   (CHANNEL_OPERATION_MODE = BINARY_BEHAVIOR), but the WebUI takes a multi
//   mode input channel without the metadata "channelMode" for a key: the
//   inbox (newdevices.htm) stores the operation mode of the new channels.
// - ABORT_EVENT_SENDING_CHANNELS has a bit per channel 1 to 3, the one of
//   channel 1 comes first: the checkboxes of the inputs
//   (addAbortEventSendingChannels in ic_functions.js) are at bits 1 and 2.
// - Channel 1 has parameters (the one of the HmIP-PMFS has none):
//   getPowerMainsTransmitter in hmipChannelConfigDialogs.tcl, run with tclsh
//   (skipped without it).
// - The device has an entry in the device database and a description.
// Run with: node --test tests/webui/test-hmip-dri2.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

const EASYMODES = ['www', 'config', 'easymodes'];
const NEWDEVICES = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'newdevices.htm');
const HOMEMATIC = read('www_source', 'webui', 'js', 'homematic.js');
const FUNCTIONS = read('www_source', 'ise', 'js', 'functions.js');
const IC_FUNCTIONS = read(...EASYMODES, 'js', 'ic_functions.js');
const DIALOGS = read(...EASYMODES, 'etc', 'hmipChannelConfigDialogs.tcl');
const HMIP_HELPER = read(...EASYMODES, 'etc', 'hmip_helper.tcl');
const POWER_MAINS_PAGE = read(...EASYMODES, 'hmip', 'POWER_MAINS_TRANSMITTER.tcl');

// Returns the text of source from startMarker up to and including the first
// closing after it.
function extract(source, startMarker, closing) {
  const start = source.indexOf(startMarker);
  assert.ok(start >= 0, startMarker + ' not found');
  const end = source.indexOf(closing, start);
  assert.ok(end > start, 'end of ' + startMarker + ' not found');
  return source.slice(start, end + closing.length);
}

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();

// operation modes (values of CHANNEL_OPERATION_MODE)
const KEY = 1;
const BINARY = 3;

function channel(index, channelType) {
  return { id: 2000 + index, index, address: '0001D3C99C3C93:' + index, channelType };
}

const DRI2 = {
  id: 1999,
  type: 'HmIP-DRI2',
  address: '0001D3C99C3C93',
  interface: 'HmIP-RF',
  channels: [
    channel(0, 'MAINTENANCE'),
    channel(1, 'POWER_MAINS_TRANSMITTER'),
    channel(2, 'MULTI_MODE_INPUT_TRANSMITTER'),
    channel(3, 'MULTI_MODE_INPUT_TRANSMITTER'),
    channel(4, 'ALARM_COND_SWITCH_TRANSMITTER'),
  ],
};

// ---------------------------------------------------------------------------
// inbox: operation mode of the multi mode input channels of a new device
// ---------------------------------------------------------------------------

// Runs "done" (SetReadyConfigAndHideImgs) of the inbox for a device, with the
// real homematic.send() queue. Asynchronous requests are answered with
// answer(index, result, error); log lists what happened in its order.
function setReady(device) {
  const requests = [];
  const deferred = [];
  const log = [];
  const context = {
    window: { setTimeout: () => 1, clearTimeout: () => {} },
    getSessionId: () => 'SID',
    console: { warn: () => {}, error: () => {} },
    jsonrpc: (url, method, params, callback) => {
      requests.push({ method, params: { ...params }, callback });
      // only Device.get is read synchronously (as before)
      if (typeof callback === 'undefined') {
        assert.equal(method, 'Device.get');
        return { result: device, error: null };
      }
      log.push(method + (params.address ? ' ' + params.address : '') + (params.dataId ? ' ' + params.objectId + ' ' + params.dataId + '=' + params.value : ''));
      return true;
    },
    // the parts of the page the function uses
    createNecessarySysVarsAndPrograms: () => {},
    changeBlind2Shutter: () => {},
    GetChannelType: (chn) => chn.channelType,
    $: () => ({ hide() {}, show() {} }),
    iseDevices: { setReadyConfig: (id) => log.push('setReadyConfig ' + id) },
    hideImages: () => {},
    refreshFooterButton: () => {},
    translateKey: (key) => key,
    arDevices: [],
    iNewDevCount: 2,
    iDevicesExpanded: 0,
    jQuery: { each: (list, callback) => list.forEach((item, index) => callback(index, item)) },
  };
  vm.createContext(context);
  vm.runInContext('Object.toJSON = function(value) { return JSON.stringify(value); };'
    + 'String.prototype.evalJSON = function() { return JSON.parse(this); };', context);
  vm.runInContext(HOMEMATIC, context);
  context.homematic.m_defer = (callback) => { deferred.push(callback); };
  vm.runInContext(extract(NEWDEVICES, 'setMultiModeChannelModes = function(oDevice) {', '\n};'), context);
  vm.runInContext(extract(NEWDEVICES, 'SetReadyConfigAndHideImgs = function (devId) {', '\n};'), context);

  const run = () => { while (deferred.length > 0) { deferred.shift()(); } };
  const answer = (index, result, error = null) => requests[index].callback({ result, error });
  context.SetReadyConfigAndHideImgs(device.id);
  run();
  // answers every request that is on its way with the result of its method
  const answerAll = (results) => {
    for (let index = 0; index < requests.length; index++) {
      const request = requests[index];
      if (typeof request.callback === 'undefined' || request.answered) continue;
      request.answered = true;
      const result = results[request.method];
      if (result instanceof Error) answer(index, null, { code: 501, message: result.message });
      else answer(index, typeof result === 'undefined' ? true : result);
      run();
    }
  };
  return { requests, log, answer, answerAll, run };
}

test('inbox: the inputs of a new HmIP-DRI2 get the operation mode they have in the device', () => {
  const { requests, log, answerAll } = setReady(DRI2);
  assert.deepEqual(log, ['Interface.getMasterValue 0001D3C99C3C93:2'], 'the modes are read one after the other, without blocking the page');
  assert.deepEqual(requests[1].params, {
    interface: 'HmIP-RF', address: '0001D3C99C3C93:2', valueKey: 'CHANNEL_OPERATION_MODE', _session_id_: 'SID',
  });

  // the JSON API returns the value as a string
  answerAll({ 'Interface.getMasterValue': String(BINARY) });
  assert.deepEqual(log, [
    'Interface.getMasterValue 0001D3C99C3C93:2',
    'Interface.getMasterValue 0001D3C99C3C93:3',
    'Interface.setMetadata 2002 channelMode=3',
    'Interface.setMetadata 2003 channelMode=3',
    'setReadyConfig 1999',
  ], 'the device is set ready when the modes are stored');
});

test('inbox: the mode is stored as it is in the device, e.g. key', () => {
  const { log, answerAll } = setReady({ ...DRI2, type: 'HmIP-FCI6' });
  answerAll({ 'Interface.getMasterValue': String(KEY) });
  assert.deepEqual(log.filter((entry) => entry.startsWith('Interface.setMetadata')), [
    'Interface.setMetadata 2002 channelMode=1',
    'Interface.setMetadata 2003 channelMode=1',
  ]);
  assert.equal(log.at(-1), 'setReadyConfig 1999');
});

test('inbox: a mode that cannot be read leaves the channel without metadata, the device is set ready', () => {
  const { log, answerAll } = setReady(DRI2);
  answerAll({ 'Interface.getMasterValue': new Error('invalid value key') });
  assert.deepEqual(log, [
    'Interface.getMasterValue 0001D3C99C3C93:2',
    'Interface.getMasterValue 0001D3C99C3C93:3',
    'setReadyConfig 1999',
  ]);
});

test('inbox: a mode that is not a number is not stored', () => {
  const { log, answerAll } = setReady(DRI2);
  answerAll({ 'Interface.getMasterValue': 'BINARY_BEHAVIOR' });
  assert.equal(log.some((entry) => entry.startsWith('Interface.setMetadata')), false);
  assert.equal(log.at(-1), 'setReadyConfig 1999');
});

test('inbox: devices without multi mode input channels and the ELV-SH-BM-S are not read', () => {
  const plain = { ...DRI2, type: 'HmIP-PMFS', channels: DRI2.channels.slice(0, 2) };
  let result = setReady(plain);
  assert.deepEqual(result.log, ['setReadyConfig 1999'], 'set ready at once');

  // its channels are set up by createNecessarySysVarsAndPrograms()
  result = setReady({ ...DRI2, type: 'ELV-SH-BM-S' });
  assert.deepEqual(result.log, ['setReadyConfig 1999']);
});

// ---------------------------------------------------------------------------
// device settings: checkboxes of ABORT_EVENT_SENDING_CHANNELS
// ---------------------------------------------------------------------------

// Renders the checkboxes for the channel chn of a device and returns them
// (label = channel number, value = value of its bit) with the hidden field
// of the parameter. click(label) toggles a checkbox as the user does.
function abortChannels(device, chn, value) {
  const hooks = {};
  let checkboxes = [];
  let field = null;
  const attribute = (attributes, name) => {
    const match = attributes.match(new RegExp('\\b' + name + "='([^']*)'"));
    return match ? match[1] : undefined;
  };
  const parse = (html) => {
    assert.doesNotMatch(html, /undefined/, 'the row is built from the first checkbox on');
    const labels = [...html.matchAll(/<label\b[^>]*>(\d+)<\/label>/g)].map((match) => Number(match[1]));
    const inputs = [...html.matchAll(/<input\b([^>]*)>/g)].map((match) => match[1]);
    inputs.filter((attributes) => /type='checkbox'/.test(attributes)).forEach((attributes, index) => {
      checkboxes.push({
        label: labels[index],
        name: attribute(attributes, 'name'),
        value: attribute(attributes, 'value'),
        checked: /\bchecked\b/.test(attributes),
        onclick: attribute(attributes, 'onclick'),
      });
    });
    const hidden = inputs.find((attributes) => /name='ABORT_EVENT_SENDING_CHANNELS'/.test(attributes));
    if (hidden) {
      field = { id: attribute(hidden, 'id'), value: attribute(hidden, 'value'), kept: attribute(hidden, 'data-kept-bits') };
    }
  };
  const jQuery = (selector) => {
    let match = selector.match(/^#hookAbortEventSendingChannels_(\d)_(\d+)$/);
    if (match) return { html: (html) => { hooks[match[1]] = html; parse(html); } };
    match = selector.match(/^#(separate_CHANNEL_\d+_\d+)$/);
    if (match) {
      assert.equal(match[1], field.id);
      return {
        attr: (name) => (name === 'data-kept-bits' ? field.kept : undefined),
        val: (newValue) => { field.value = String(newValue); },
      };
    }
    match = selector.match(/^\[name='(abortEventSendingCh_\d+)'\]$/);
    if (match) return checkboxes.filter((checkbox) => checkbox.name === match[1]);
    throw new Error('unexpected selector ' + selector);
  };
  jQuery.each = (list, callback) => list.forEach((item, index) => callback(index, item));
  const context = {
    jQuery,
    DeviceList: { getDeviceByAddress: (address) => (address === device.address ? device : undefined) },
    translateKey: (key) => key,
  };
  vm.createContext(context);
  vm.runInContext(extract(FUNCTIONS, 'isBitSet = function (val, bit) {', '\n};'), context);
  const next = 'addAbortEventSendingChannels4WGD';
  const source = extract(IC_FUNCTIONS, 'addAbortEventSendingChannels = function(chn, prn, devAddress, value) {', '\n};\n\n' + next);
  vm.runInContext(source.slice(0, -next.length), context, { filename: 'ic_functions.js' });
  // as hmipChannelConfigDialogs.tcl calls it
  vm.runInContext(`addAbortEventSendingChannels('${chn}','9', '${device.address}', ${value});`, context);
  const click = (label) => {
    const checkbox = checkboxes.find((entry) => entry.label === label);
    checkbox.checked = !checkbox.checked;
    vm.runInContext(checkbox.onclick, context);
  };
  const state = () => checkboxes.map((checkbox) => [checkbox.label, Number(checkbox.value), checkbox.checked]);
  return { state, field: () => Number(field.value), click, hooks };
}

test('abort channels: the inputs of the HmIP-DRI2 have the bits behind the one of channel 1', () => {
  // the values of a new device: each input stops its own links
  let page = abortChannels(DRI2, 2, 2);
  assert.deepEqual(page.state(), [[2, 2, true], [3, 4, false]], 'channel 1 cannot be linked and has no checkbox');
  page = abortChannels(DRI2, 3, 4);
  assert.deepEqual(page.state(), [[2, 2, false], [3, 4, true]]);

  page = abortChannels(DRI2, 2, 2);
  page.click(3);
  assert.equal(page.field(), 6);
  page.click(2);
  assert.equal(page.field(), 4);
  page.click(3);
  assert.equal(page.field(), 0);
});

test('abort channels: the bit of channel 1 of the HmIP-DRI2 is kept', () => {
  const page = abortChannels(DRI2, 3, 5);
  assert.deepEqual(page.state(), [[2, 2, false], [3, 4, true]]);
  page.click(2);
  assert.equal(page.field(), 7);
  page.click(2);
  page.click(3);
  assert.equal(page.field(), 1);
});

test('abort channels: devices whose inputs start at channel 1 keep their bits', () => {
  // as the HmIP-BDT-I: two keys and an input
  const bdt = {
    address: '0001D3C99C3C94',
    channels: [
      channel(0, 'MAINTENANCE'),
      channel(1, 'KEY_TRANSCEIVER'),
      channel(2, 'KEY_TRANSCEIVER'),
      channel(3, 'MULTI_MODE_INPUT_TRANSMITTER'),
      channel(4, 'DIMMER_TRANSMITTER'),
    ],
  };
  let page = abortChannels(bdt, 1, 3);
  assert.deepEqual(page.state(), [[1, 1, true], [2, 2, true], [3, 4, false]]);
  page.click(1);
  assert.equal(page.field(), 2);

  // 32 inputs (as the HmIPW-DRI32) fill both rows
  const dri32 = { address: '0001D3C99C3C95', channels: [channel(0, 'MAINTENANCE')] };
  for (let index = 1; index <= 32; index++) dri32.channels.push(channel(index, 'KEY_TRANSCEIVER'));
  page = abortChannels(dri32, 17, 65536);
  assert.equal(page.state().length, 32);
  assert.deepEqual(page.state().filter((entry) => entry[2]), [[17, 65536, true]]);
  assert.equal((page.hooks['1'].match(/type='checkbox'/g) || []).length, 16);
  assert.equal((page.hooks['2'].match(/type='checkbox'/g) || []).length, 16);
});

// ---------------------------------------------------------------------------
// device settings: parameters of the mains failure channel
// ---------------------------------------------------------------------------

// Returns the rows of the mains failure channel 1 with the given parameters.
function renderPowerMains(params) {
  const lines = [
    extract(HMIP_HELPER, 'proc getSpecialID {special_input_id} {', '\n}'),
    "proc getCheckBox {param value chn prn} { return \"<input type='checkbox' id='separate_CHANNEL_${chn}_$prn' name=$param value='$value'>\" }",
    "proc getComboBox {chn prn specialElement type} { return \"<td><select id='panel_${chn}_$prn' name='$type'></select></td>\" }",
    "proc getTimeUnitComboBoxShortwoHour {param value chn prn special_input_id} { return \"<tr id='timeBase_${chn}_$prn' class='hidden'><td><select id='separate_${special_input_id}_$prn' name=$param><option value='$value' selected>$value</option></select></td></tr>\" }",
    "proc getTextField {param value chn prn} { return \"<input type='text' id='separate_CHANNEL_${chn}_$prn' name=$param value='$value'>\" }",
    'proc getMinMaxValueDescr {param} { return "" }',
    extract(DIALOGS, 'proc getNoParametersToSet {} {', '\n}'),
    extract(DIALOGS, 'proc getPowerMainsTransmitter {chn p descr} {', '\n}'),
  ];
  for (const [param, value] of Object.entries(params)) {
    lines.push(`set ps(${param}) ${value}`);
  }
  lines.push(
    'set special_input_id CHANNEL_1',
    'set prn 0',
    'puts -nonewline [getPowerMainsTransmitter 1 ps psDescr]');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hmip-dri2-'));
  const scriptFile = path.join(dir, 'render.tcl');
  fs.writeFileSync(scriptFile, lines.join('\n'));
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'latin1' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('mains failure channel: the parameters of the HmIP-DRI2 are shown', { skip: TCLSH ? false : 'tclsh not available' }, () => {
  // the values of a new device
  const html = renderPowerMains({ EVENT_DELAY_UNIT: 0, EVENT_DELAY_VALUE: 0, LED_DISABLE_SENDSTATE: 1 });
  const fields = [...html.matchAll(/<(?:input|select)\b[^>]*\bid='(separate_CHANNEL_1_\d+)' name='?(\w+)/g)]
    .map((match) => [match[1], match[2]]);
  // the numbers of the fields are those ic_deviceparameters collects on saving
  assert.deepEqual(fields, [
    ['separate_CHANNEL_1_1', 'LED_DISABLE_SENDSTATE'],
    ['separate_CHANNEL_1_2', 'EVENT_DELAY_UNIT'],
    ['separate_CHANNEL_1_3', 'EVENT_DELAY_VALUE'],
  ]);
  assert.match(html, /\$\{stringTableLEDDisableSendState\}/);
  assert.match(html, /\$\{stringTableEventDelay\}/);
  // the panel of the event delay sets unit and value, which are shown for a custom delay
  assert.match(html, /name='eventDelay'/);
  assert.match(html, /setCurrentDelayShortOptionPanelB\(1, 2, 'CHANNEL'\)/);
  assert.match(html, /<tr id="timeFactor_1_3" class="hidden">/);
  assert.doesNotMatch(html, /deviceAndChannelParamsLblNoParamsToSet/);
});

test('mains failure channel: the one of the HmIP-PMFS has no parameters', { skip: TCLSH ? false : 'tclsh not available' }, () => {
  const html = renderPowerMains({});
  assert.match(html, /\$\{deviceAndChannelParamsLblNoParamsToSet\}/);
  assert.doesNotMatch(html, /separate_CHANNEL/);
});

test('mains failure channel: its page shows these parameters', () => {
  // ic_deviceparameters.cgi takes the page from the type of the channel
  assert.match(POWER_MAINS_PAGE, /proc set_htmlParams \{iface address pps pps_descr special_input_id peer_type\}/);
  assert.match(POWER_MAINS_PAGE, /set prn 0\s+append HTML_PARAMS\(separate_1\) "\[getPowerMainsTransmitter \$chn ps psDescr\]"/);
  assert.match(POWER_MAINS_PAGE, /\nconstructor\s*$/);
});

// ---------------------------------------------------------------------------
// device database
// ---------------------------------------------------------------------------

test('device database: the HmIP-DRI2 has an entry, images and a description', () => {
  const entry = read('www_source', 'config', 'devdescr', 'hmip-dri2.tcl');
  assert.match(entry, /^set TYPE "HmIP-DRI2"$/m);
  assert.match(entry, /^set DESCRIPTION "HmIP-DRI2"$/m);
  const images = [...entry.matchAll(/lappend\s+PATHLIST\s+\[list\s+(\d+)\s+"([^"]+)"\]/g)];
  assert.deepEqual(images.map((match) => match[1]), ['50', '250']);
  for (const match of images) {
    assert.ok(fs.existsSync(path.join(WEBUI, 'www', match[2])), match[2] + ' is missing');
  }
  for (const lang of ['de', 'en']) {
    const texts = read('www', 'webui', 'js', 'lang', lang, 'translate.lang.deviceDescription.js');
    assert.match(texts, /^\s*"HmIP-DRI2"\s*:\s*"Homematic IP [^"]+",$/m, lang);
  }
});
