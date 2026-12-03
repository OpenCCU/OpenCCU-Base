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
// The proc is run with tclsh for several channels, as on the device
// parameters page, and the scripts of the page with a minimal jQuery. The
// test is skipped without tclsh.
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

// Returns the HTML of the device parameters of channels 1.. with the given
// operation modes, as MULTI_MODE_INPUT_TRANSMITTER.tcl puts them on the page.
function render(params, modes) {
  const lines = [
    'set dev_descr(ADDRESS) 0001D3C99C3C93',
    'proc getSpecialID {id} { return $id }',
    'proc extractParamFromTranslationKey {key} { return "" }',
    "proc getCheckBox {param value chn prn} { return \"<input type='checkbox' id='separate_CHANNEL_${chn}_$prn' name=$param>\" }",
    'proc getComboBox {chn prn specialID type} { return "<td></td>" }',
    'proc getTimeUnitComboBoxShortwoHour {param value chn prn special_input_id} { return "" }',
    'proc getTimeUnitComboBoxShort {param value chn prn special_input_id} { return "" }',
    'proc getTextField {param value chn prn} { return "" }',
    'proc getMinMaxValueDescr {param} { return "" }',
    'proc getUnit {param} { return "" }',
    'proc getHelpIcon {param} { return "" }',
    'proc getHorizontalLine {} { return "<tr><td><hr/></td></tr>" }',
    extract(EM_COMMON, 'proc array_clear {name} {', '\n}'),
    extract(UI_ELEMENTS, 'proc getOptionBox {param options value chn prn {extraparam ""}} {', '\n}'),
    extract(DIALOGS, 'proc getMultiModeInputTransmitter {chn p descr address} {', '\n}'),
    'set out ""',
  ];
  modes.forEach((mode, index) => {
    const chn = index + 1;
    lines.push('array unset ps', 'array unset psDescr');
    for (const param of params) {
      const value = param === 'CHANNEL_OPERATION_MODE' ? mode : 0;
      lines.push(`set ps(${param}) ${value}`);
      lines.push(`set psDescr(${param}) {TYPE ENUM VALUE_LIST {INACTIVE KEY_BEHAVIOR SWITCH_BEHAVIOR BINARY_BEHAVIOR LEVEL_KEY_BEHAVIOR}}`);
    }
    lines.push(
      `set special_input_id ${chn}`,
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
    };
    if (element.tag === 'select') {
      const options = html.slice(match.index, html.indexOf('</select>', match.index));
      const selected = options.match(/<option [^>]*value=(\d+) selected/);
      element.value = selected ? selected[1] : undefined;
    }
    if (element.id !== undefined || element.name !== undefined) elements.push(element);
  }
  return elements;
}

// a jQuery for the selectors the scripts of the dialog use
function fakeJQuery(elements) {
  const wrap = (list) => ({
    length: list.length,
    val: () => (list.length ? list[0].value : undefined),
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

// Runs the scripts of the page as the browser would and returns its elements.
function load(html) {
  const elements = parseElements(html);
  const timers = [];
  const context = {
    jQuery: fakeJQuery(elements),
    setTimeout: (fn, delay) => timers.push({ fn, delay, order: timers.length }),
    setCurrentDelayShortOptionPanelB: () => {},
    setCurrentTimeShortOption: () => {},
    addAbortEventSendingChannels: () => {},
  };
  context.window = context;
  vm.createContext(context);
  for (const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    vm.runInContext(match[1], context);
  }
  timers.sort((a, b) => a.delay - b.delay || a.order - b.order).forEach((timer) => timer.fn());
  return elements;
}

function rowsShown(elements, kind, chn) {
  const rows = elements.filter((element) => element.name === 'multiModeInputTransceiver' + kind + '_' + chn);
  assert.ok(rows.length > 0, kind + ' rows of channel ' + chn);
  const shown = rows.filter((row) => row.shown).length;
  assert.ok(shown === 0 || shown === rows.length, kind + ' rows of channel ' + chn + ' partly shown');
  return shown > 0;
}

function checkChannels(elements, modes) {
  modes.forEach((mode, index) => {
    const chn = index + 1;
    const what = 'channel ' + chn + ' (mode ' + mode + ')';
    assert.equal(rowsShown(elements, 'Binary', chn), mode === BINARY, 'contact rows of ' + what);
    assert.equal(rowsShown(elements, 'Key', chn), mode === KEY || mode === LEVEL_KEY, 'key rows of ' + what);
    assert.equal(rowsShown(elements, 'EventDelay', chn), mode === BINARY, 'event delay of ' + what);
  });
}

const PAGES = {
  'HmIP-FCI6': [FCI6, [BINARY, KEY, INACTIVE, SWITCH, BINARY, LEVEL_KEY]],
  'HmIP-FCI6 (all contacts)': [FCI6, [BINARY, BINARY, BINARY, BINARY, BINARY, BINARY]],
  'HmIP-FDC': [FDC, [KEY, BINARY, BINARY, INACTIVE]],
};

for (const [device, [params, modes]] of Object.entries(PAGES)) {
  test(device + ': every channel shows the parameters of its own operation mode',
    { skip: TCLSH ? false : 'no tclsh installed' }, () => {
      checkChannels(load(render(params, modes)), modes);
    });
}

test('a single channel shows the parameters of its operation mode',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    for (const mode of [INACTIVE, KEY, SWITCH, BINARY, LEVEL_KEY]) {
      checkChannels(load(render(FDC, [mode])), [mode]);
    }
  });

test('the operation mode is read from the element of the channel', () => {
  const proc = extract(DIALOGS, 'proc getMultiModeInputTransmitter {chn p descr address} {', '\n}');
  assert.doesNotMatch(proc, /\[name='CHANNEL_OPERATION_MODE'\\\]/);
  assert.match(proc, /jQuery\('#separate_CHANNEL_\$\{chn\}_\$\{operationModePrn\}'\)/);
});
