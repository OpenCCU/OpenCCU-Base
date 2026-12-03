#!/usr/bin/env node
// Tests for the parameters of the multi mode input channels
// (MULTI_MODE_INPUT_TRANSMITTER, e.g. HmIP-FCI6, HmIP-FDC, HmIP-DRI32),
// getMultiModeInputTransmitter in
// src/webui/www/config/easymodes/etc/hmipChannelConfigDialogs.tcl. Depending
// on the operation mode of a channel only some of its parameters are shown.
// The device parameters show all channels of a device on one page, and the
// rows were set up only for the first channel on the page: the other channels
// showed all rows until their operation mode was changed
// (OpenCCU/OpenCCU#2378).
// The rows of a custom event delay are shown by the event delay panel of
// hmip_helper.tcl after 100 ms; they must follow the operation mode too.
// The proc is run with tclsh for several channels, as on the device
// parameters page, with the real event delay panel, and the scripts of the
// page with a minimal jQuery and a virtual clock. The test is skipped
// without tclsh.
// Run with: node --test tests/webui/test-multimode-input.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const EASYMODES = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'config', 'easymodes');
const DIALOGS = fs.readFileSync(path.join(EASYMODES, 'etc', 'hmipChannelConfigDialogs.tcl'), 'latin1');
const HMIP_HELPER = fs.readFileSync(path.join(EASYMODES, 'etc', 'hmip_helper.tcl'), 'latin1');
const UI_ELEMENTS = fs.readFileSync(path.join(EASYMODES, 'etc', 'uiElements.tcl'), 'latin1');
const EM_COMMON = fs.readFileSync(path.join(EASYMODES, 'em_common.tcl'), 'latin1');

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
const INACTIVE = 0;
const KEY = 1;
const SWITCH = 2;
const BINARY = 3;
const LEVEL_KEY = 4;

// the configuration parameters of the channels as in the device descriptions
// of HMIPServer.jar (channel_type_multi_mode_input_transmitter_2.xml plus
// device_fci6.xml or device_fdc.xml)
const COMMON = ['CHANNEL_OPERATION_MODE', 'EVENT_DELAY_UNIT', 'EVENT_DELAY_VALUE',
  'DBL_PRESS_TIME', 'LONG_PRESS_TIME', 'REPEATED_LONG_PRESS_TIMEOUT_UNIT',
  'REPEATED_LONG_PRESS_TIMEOUT_VALUE', 'MSG_FOR_POS_A', 'MSG_FOR_POS_B'];
const FCI6 = ['LED_DISABLE_SENDSTATE', ...COMMON];
const FDC = [...COMMON, 'ABORT_EVENT_SENDING_CHANNELS'];

// event delays (EVENT_DELAY_UNIT, EVENT_DELAY_VALUE): one of the panel and a
// custom one ("enter value")
const DELAY_NONE = [0, 0];
const DELAY_CUSTOM = [1, 7];

// Returns the HTML of the device parameters of channels 1.., each given as
// its operation mode or as [mode, delay], as MULTI_MODE_INPUT_TRANSMITTER.tcl
// puts them on the page.
function render(params, channels) {
  const lines = [
    'set dev_descr(ADDRESS) 0001D3C99C3C93',
    extract(HMIP_HELPER, 'proc getSpecialID {special_input_id} {', '\n}'),
    'proc extractParamFromTranslationKey {key} { return "" }',
    "proc getCheckBox {param value chn prn} { return \"<input type='checkbox' id='separate_CHANNEL_${chn}_$prn' name=$param>\" }",
    // the event delay panel is the real one, the other panels are not needed
    'proc getComboBox {prn pref specialElement type} { if {$type == "eventDelay"} { return [getPanelB $prn $pref $specialElement $type] }; return "<td></td>" }',
    extract(HMIP_HELPER, 'proc getPanelB {prn pref specialElement {paramType ""}} {', '\n}'),
    // as the real ones, without the parts not needed here
    "proc getTimeUnitComboBoxShortwoHour {param value chn prn special_input_id} { return \"<tr id='timeBase_${chn}_$prn' class='hidden'><td><select id='separate_${special_input_id}_$prn' name=$param><option value='$value' selected>$value</option></select></td></tr>\" }",
    'proc getTimeUnitComboBoxShort {param value chn prn special_input_id} { return "" }',
    "proc getTextField {param value chn prn} { return \"<input type='text' id='separate_CHANNEL_${chn}_$prn' name=$param value='$value'>\" }",
    'proc getMinMaxValueDescr {param} { return "" }',
    'proc getUnit {param} { return "" }',
    'proc getHelpIcon {param args} { return "" }',
    'proc getHorizontalLine {} { return "<tr><td><hr/></td></tr>" }',
    extract(EM_COMMON, 'proc array_clear {name} {', '\n}'),
    extract(UI_ELEMENTS, 'proc getOptionBox {param options value chn prn {extraparam ""}} {', '\n}'),
    extract(DIALOGS, 'proc getMultiModeInputTransmitter {chn p descr address} {', '\n}'),
    'set out ""',
  ];
  channels.forEach((channel, index) => {
    const chn = index + 1;
    const [mode, delay] = Array.isArray(channel) ? channel : [channel, DELAY_NONE];
    const values = { CHANNEL_OPERATION_MODE: mode, EVENT_DELAY_UNIT: delay[0], EVENT_DELAY_VALUE: delay[1] };
    lines.push('array unset ps', 'array unset psDescr');
    for (const param of params) {
      const value = values[param] ?? 0;
      lines.push(`set ps(${param}) ${value}`);
      lines.push(`set psDescr(${param}) {TYPE ENUM VALUE_LIST {INACTIVE KEY_BEHAVIOR SWITCH_BEHAVIOR BINARY_BEHAVIOR LEVEL_KEY_BEHAVIOR}}`);
    }
    lines.push(
      `set special_input_id CHANNEL_${chn}`,
      'set prn 0',
      `append out "<table class=\\"ProfileTbl j_multiMode_${chn}\\">"`,
      `append out [getMultiModeInputTransmitter ${chn} ps psDescr 0001D3C99C3C93:${chn}]`,
      'append out "</table>"');
  });
  lines.push('puts -nonewline $out');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'multimode-input-'));
  const scriptFile = path.join(dir, 'render.tcl');
  fs.writeFileSync(scriptFile, lines.join('\n'));
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'latin1' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function attribute(attributes, name) {
  const match = attributes.match(new RegExp('\\b' + name + "=(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))"));
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

// The elements of the page with an id or a name, with the value of a select
// and whether the element is shown.
function parseElements(html) {
  const elements = [];
  for (const match of html.matchAll(/<(tr|select|input|td)\b([^>]*)>/g)) {
    const attributes = match[2];
    const element = {
      tag: match[1],
      id: attribute(attributes, 'id'),
      name: attribute(attributes, 'name'),
      shown: !/\bclass=["']?hidden\b/.test(attributes),
      onchange: attribute(attributes, 'onchange'),
    };
    if (element.tag === 'select') {
      const options = html.slice(match.index, html.indexOf('</select>', match.index));
      const selected = options.match(/<option [^>]*value=["']?(\d+)["']? selected/) ||
        options.match(/<option [^>]*value=["']?(\d+)/);
      element.value = selected ? selected[1] : undefined;
    } else if (element.tag === 'input') {
      element.value = attribute(attributes, 'value');
    }
    if (element.id !== undefined || element.name !== undefined) elements.push(element);
  }
  return elements;
}

// a jQuery for the selectors the scripts of the dialog use; change() runs
// the onchange handler with runHandler
function fakeJQuery(elements, runHandler) {
  const wrap = (list) => ({
    length: list.length,
    val(value) {
      if (value === undefined) return list.length ? list[0].value : undefined;
      list.forEach((element) => { element.value = String(value); });
      return this;
    },
    change() {
      list.forEach((element) => { if (element.onchange) runHandler(element); });
      return this;
    },
    prop: (name) => (list.length ? list[0][name] : undefined),
    show: () => list.forEach((element) => { element.shown = true; }),
    hide: () => list.forEach((element) => { element.shown = false; }),
  });
  return (selector) => {
    let match = selector.match(/^#([\w-]+)$/);
    if (match) return wrap(elements.filter((element) => element.id === match[1]));
    match = selector.match(/^\[name='([\w-]+)'\]$/);
    if (match) return wrap(elements.filter((element) => element.name === match[1]));
    throw new Error('unexpected selector ' + selector);
  };
}

// Runs the scripts of the page as the browser would, with the timers on a
// virtual clock (equal deadlines in the order they were set), and returns
// its elements.
function load(html) {
  const elements = parseElements(html);
  const timers = [];
  let now = 0;
  let order = 0;
  const context = {
    setTimeout: (fn, delay) => timers.push({ fn, at: now + delay, order: order++ }),
    setCurrentTimeShortOption: () => {},
    addAbortEventSendingChannels: () => {},
    conInfo: () => {},
    DeviceList: { getChannelByAddress: (address) => ({ address, id: 1 }) },
  };
  context.jQuery = fakeJQuery(elements, (element) => {
    context.handlerElement = element;
    vm.runInContext('(function() {' + element.onchange + '}).call(handlerElement)', context);
  });
  context.window = context;
  vm.createContext(context);
  for (const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    vm.runInContext(match[1], context);
  }
  while (timers.length) {
    timers.sort((a, b) => a.at - b.at || a.order - b.order);
    const timer = timers.shift();
    now = Math.max(now, timer.at);
    timer.fn();
  }
  elements.context = context;
  return elements;
}

function rowsShown(elements, kind, chn) {
  const rows = elements.filter((element) => element.name === 'multiModeInputTransceiver' + kind + '_' + chn);
  assert.ok(rows.length > 0, kind + ' rows of channel ' + chn);
  const shown = rows.filter((row) => row.shown).length;
  assert.ok(shown === 0 || shown === rows.length, kind + ' rows of channel ' + chn + ' partly shown');
  return shown > 0;
}

// whether the rows of a custom event delay of a channel are shown
function customDelayShown(elements, chn) {
  const select = elements.find((element) => new RegExp('^timeDelayA_' + chn + '_\\d+$').test(element.id));
  assert.ok(select, 'event delay of channel ' + chn);
  const prn = parseInt(select.id.split('_')[2], 10);
  const ids = ['timeBase_' + chn + '_' + prn, 'timeFactor_' + chn + '_' + (prn + 1), 'space_' + chn + '_' + (prn + 1)];
  const rows = elements.filter((element) => element.tag === 'tr' && ids.includes(element.id));
  assert.equal(rows.length, 3, 'custom event delay rows of channel ' + chn);
  const shown = rows.filter((row) => row.shown).length;
  assert.ok(shown === 0 || shown === rows.length, 'custom event delay rows of channel ' + chn + ' partly shown');
  return shown > 0;
}

function checkChannels(elements, channels) {
  channels.forEach((channel, index) => {
    const chn = index + 1;
    const [mode, delay] = Array.isArray(channel) ? channel : [channel, DELAY_NONE];
    const what = 'channel ' + chn + ' (mode ' + mode + ', delay ' + delay + ')';
    assert.equal(rowsShown(elements, 'Binary', chn), mode === BINARY, 'contact rows of ' + what);
    assert.equal(rowsShown(elements, 'Key', chn), mode === KEY || mode === LEVEL_KEY, 'key rows of ' + what);
    assert.equal(rowsShown(elements, 'EventDelay', chn), mode === BINARY, 'event delay of ' + what);
    assert.equal(customDelayShown(elements, chn), mode === BINARY && delay === DELAY_CUSTOM,
      'custom event delay of ' + what);
  });
}

const PAGES = {
  'HmIP-FCI6': [FCI6, [BINARY, KEY, INACTIVE, SWITCH, BINARY, LEVEL_KEY]],
  'HmIP-FCI6 (all contacts)': [FCI6, [BINARY, BINARY, BINARY, BINARY, BINARY, BINARY]],
  'HmIP-FDC': [FDC, [KEY, BINARY, BINARY, INACTIVE]],
  'HmIP-FDC (custom event delays)': [FDC, [[KEY, DELAY_CUSTOM], [BINARY, DELAY_CUSTOM], [INACTIVE, DELAY_CUSTOM], [BINARY, DELAY_NONE]]],
};

for (const [device, [params, channels]] of Object.entries(PAGES)) {
  test(device + ': every channel shows the parameters of its own operation mode',
    { skip: TCLSH ? false : 'no tclsh installed' }, () => {
      checkChannels(load(render(params, channels)), channels);
    });
}

test('a single channel shows the parameters of its operation mode',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    for (const mode of [INACTIVE, KEY, SWITCH, BINARY, LEVEL_KEY]) {
      for (const delay of [DELAY_NONE, DELAY_CUSTOM]) {
        checkChannels(load(render(FDC, [[mode, delay]])), [[mode, delay]]);
      }
    }
  });

test('changing the operation mode shows its parameters',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    for (const delay of [DELAY_NONE, DELAY_CUSTOM]) {
      const elements = load(render(FDC, [[BINARY, delay], [KEY, delay]]));
      const select = elements.find((element) => element.name === 'CHANNEL_OPERATION_MODE');
      for (const mode of [KEY, SWITCH, INACTIVE, BINARY, LEVEL_KEY, BINARY]) {
        select.value = String(mode);
        elements.context.channelOperationModeChange(select.value, '0001D3C99C3C93:1');
        checkChannels(elements, [[mode, delay], [KEY, delay]]);
      }
    }
  });

test('the operation mode is read from the element of the channel', () => {
  const proc = extract(DIALOGS, 'proc getMultiModeInputTransmitter {chn p descr address} {', '\n}');
  assert.doesNotMatch(proc, /\[name='CHANNEL_OPERATION_MODE'\\\]/);
  assert.match(proc, /jQuery\('#separate_CHANNEL_\$\{chn\}_\$\{operationModePrn\}'\)/);
});
