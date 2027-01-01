#!/usr/bin/env node
// Tests for the parts of the WebUI the ELV-SH-IAS (interface for analog
// sensors, 0-10 V or 4-20 mA) needs. Its channels, as in device_ias.xml of
// HMIPServer.jar: 0 MAINTENANCE, 1 GENERIC_MEASURING_TRANSMITTER, 2
// COND_SWITCH_TRANSMITTER.
//
// - Channel 1 has parameters (the channels of the ELV-SH-BM-S have none):
//   the measurement interval and REFERENCE_MIN/REFERENCE_MAX, from which the
//   HmIP server calculates the reading (CALCULATED_VALUE) out of the raw
//   value 0 - 10000 of the input (MEASURED_VALUE).
//   getGenericMeasuringTransmitter in hmipChannelConfigDialogs.tcl showed
//   only the unit and the decimal places (metadata). Run with tclsh
//   (skipped without it).
// - The thresholds of channel 2 are raw values: a help text says so.
// - "Status und Bedienung" shows the calculated reading and the raw value.
// - CALCULATED_VALUE, REFERENCE_MIN and REFERENCE_MAX have names in both
//   languages, the device has an entry in the device database.
// - The inbox sets the default unit of the measurement channels.
// Run with: node --test tests/webui/test-elv-sh-ias.js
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
const LANG = ['www', 'webui', 'js', 'lang'];
const NEWDEVICES = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'newdevices.htm');
const CONTROL = read('rega', 'www', 'esp', 'controls', 'generic_input_transmitter.fn');
const IC_COMMON = read('www_source', 'config', 'js', 'ic_common.js');
const DIALOGS = read(...EASYMODES, 'etc', 'hmipChannelConfigDialogs.tcl');
const HMIP_HELPER = read(...EASYMODES, 'etc', 'hmip_helper.tcl');
const UI_ELEMENTS = read(...EASYMODES, 'etc', 'uiElements.tcl');
const PARAM_HELP = read(...EASYMODES, 'MASTER_LANG', 'HmIP-ParamHelp.js');
const STRINGTABLE = read('www', 'config', 'stringtable_de.txt');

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
const SKIP = { skip: TCLSH ? false : 'tclsh not available' };

function runTcl(lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elv-sh-ias-'));
  const scriptFile = path.join(dir, 'render.tcl');
  fs.writeFileSync(scriptFile, lines.join('\n'));
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'latin1' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// stand-ins for the elements the dialogs are built from
const HELPERS = [
  extract(HMIP_HELPER, 'proc getSpecialID {special_input_id} {', '\n}'),
  extract(UI_ELEMENTS, 'proc getHorizontalLine {{extraparam ""}} {', '\n}'),
  "proc getCheckBox {param value chn prn args} { return \"<input type='checkbox' id='separate_CHANNEL_${chn}_$prn' name=$param>\" }",
  "proc getComboBox {chn prn specialElement type {extraparam \"\"}} { return \"<td><select id='timeDelay_${chn}_$prn' name='$type' data-help='$extraparam'></select></td>\" }",
  "proc getTimeUnitComboBoxC {param value chn prn special_input_id {extraparam \"\"}} { return \"<tr id='timeBase_${chn}_$prn' class='hidden'><td><select id='separate_${special_input_id}_$prn' name='$param' data-value='$value' data-text=$extraparam></select></td></tr>\" }",
  "proc getTextField {param value chn prn args} { return \"<input type='text' id='separate_CHANNEL_${chn}_$prn' name='$param' value='$value'>\" }",
  'proc getMinMaxValueDescr {param args} { return "" }',
  "proc getHelpIcon {topic {x 0} {y 0}} { return \"<img class='help' data-topic='$topic'>\" }",
];

// the fields of the page that are saved: id, name and value
function fields(html) {
  return [...html.matchAll(/<(?:input|select)\b[^>]*\bid='(separate_CHANNEL_\d+_\d+)'[^>]*>/g)].map((match) => {
    const attribute = (name) => (match[0].match(new RegExp('\\b' + name + "='([^']*)'")) || [])[1];
    return [match[1], attribute('name'), attribute('value') ?? attribute('data-value')];
  });
}

// ---------------------------------------------------------------------------
// device settings: measuring channel
// ---------------------------------------------------------------------------

// the limits of REFERENCE_MIN and REFERENCE_MAX as the HmIP server reports them
const REFERENCE = 'TYPE FLOAT MIN -1.048572E10 MAX 1.048575E10 DEFAULT 0.0';

// Returns the rows of the measuring channel 1 with the given parameters.
function renderMeasuring(params) {
  const lines = [...HELPERS, extract(DIALOGS, 'proc getGenericMeasuringTransmitter {chn p descr address} {', '\n}')];
  for (const [param, value] of Object.entries(params)) {
    lines.push(`set ps(${param}) ${value}`, `set psDescr(${param}) {${param.startsWith('REFERENCE') ? REFERENCE : 'TYPE INTEGER MIN 0 MAX 31'}}`);
  }
  lines.push(
    'set special_input_id CHANNEL_1',
    'set prn 0',
    'puts -nonewline [getGenericMeasuringTransmitter 1 ps psDescr 000B1D8990ABCE:1]');
  return runTcl(lines);
}

// the values of a new device
const IAS = { INTERVAL_UNIT: 2, INTERVAL_VALUE: 1, REFERENCE_MIN: '0.0', REFERENCE_MAX: '10000.0' };

test('measuring channel: interval and scaling of the ELV-SH-IAS are shown', SKIP, () => {
  const html = renderMeasuring(IAS);
  // the numbers of the fields are those ic_deviceparameters collects on saving
  assert.deepEqual(fields(html), [
    ['separate_CHANNEL_1_1', 'INTERVAL_UNIT', '2'],
    ['separate_CHANNEL_1_2', 'INTERVAL_VALUE', '1'],
    ['separate_CHANNEL_1_3', 'REFERENCE_MIN', '0.000'],
    ['separate_CHANNEL_1_4', 'REFERENCE_MAX', '10000.000'],
  ]);
  // the panel of the measurement interval with its help, unit and value shown for a custom one
  assert.match(html, /\$\{stringTableMeasurementInterval\}/);
  assert.match(html, /<select id='timeDelay_1_1' name='autoIntervalA' data-help='helpSoilMoisture'>/);
  assert.match(html, /data-text='measurementInterval'/);
  assert.match(html, /<tr id="timeFactor_1_2" class="hidden">/);
  assert.match(html, /setCurrentAutoIntervalAOption\(1, 1, 'CHANNEL'\)/);
  // the scaling, with a help text
  assert.match(html, /\$\{stringTableReferenceMin\}/);
  assert.match(html, /\$\{stringTableReferenceMax\}/);
  assert.equal((html.match(/data-topic='REFERENCE_MIN_MAX'/g) || []).length, 2);
  // unit and decimal places (metadata) follow as before
  assert.ok(html.indexOf("id='genMeasureUnit_1'") > html.indexOf("name='REFERENCE_MAX'"));
  assert.match(html, /<select id='noOfDecPlaces_1' name='noOfDecPlaces' data-address='000B1D8990ABCE:1'>/);
});

test('measuring channel: the channels of the ELV-SH-BM-S show unit and decimal places only', SKIP, () => {
  const html = renderMeasuring({});
  assert.deepEqual(fields(html), []);
  assert.doesNotMatch(html, /<hr>|stringTableMeasurementInterval|stringTableReference/);
  assert.match(html, /^<tr><td>\$\{lblGenericUnit\}<\/td>/);
  assert.match(html, /id='genMeasureUnit_1'/);
  assert.match(html, /id='noOfDecPlaces_1'/);
});

// Runs the check of a scaling field of the page (onblur) for an input.
// loaded is the value the field was loaded with.
function enter(html, name, input, loaded) {
  const tag = html.match(new RegExp("<input id='(separate_CHANNEL_1_\\d+)'[^>]*name='" + name + "'[^>]*>"))[0];
  const element = {
    id: tag.match(/id='([^']*)'/)[1],
    name,
    value: input,
    defaultValue: loaded ?? tag.match(/value='([^']*)'/)[1],
    style: {},
    attributes: {},
    setAttribute(key, value) { this.attributes[key] = String(value); },
  };
  const context = {
    $: () => element,
    $F: () => element.value,
    jQuery: (elm) => ({ attr: (key) => elm[key] }),
    conInfo: () => {},
    window: { setTimeout: () => {} },
  };
  vm.createContext(context);
  vm.runInContext(extract(IC_COMMON, 'ProofAndSetValue = function', '\n};'), context);
  context.field = element;
  vm.runInContext('(function() {' + tag.match(/onblur="([^"]*)"/)[1] + '}).call(field);', context);
  return [String(element.value), element.attributes.valvalid];
}

test('measuring channel: the scaling takes negative values and three decimal places', SKIP, () => {
  const html = renderMeasuring(IAS);
  assert.deepEqual(enter(html, 'REFERENCE_MAX', '6'), ['6.000', 'true']);
  assert.deepEqual(enter(html, 'REFERENCE_MIN', '-0,5'), ['-0.500', 'true']);
  assert.deepEqual(enter(html, 'REFERENCE_MAX', '4.1234567'), ['4.123', 'true']);
  // left as loaded: not marked as changed
  assert.deepEqual(enter(html, 'REFERENCE_MAX', '10000.000'), ['10000.000', 'true']);
  // no number
  assert.deepEqual(enter(html, 'REFERENCE_MIN', 'abc'), ['-10485720000.000', 'false']);
  // beyond the limits of the HmIP server: set to the limit
  assert.deepEqual(enter(html, 'REFERENCE_MAX', '99999999999'), ['10485750000.000', 'true']);
  assert.deepEqual(enter(html, 'REFERENCE_MIN', '-99999999999'), ['-10485720000.000', 'true']);
});

// ---------------------------------------------------------------------------
// device settings: thresholds of the condition channel
// ---------------------------------------------------------------------------

function renderThresholds(devType) {
  const lines = [
    ...HELPERS,
    extract(UI_ELEMENTS, 'proc getCondTXThresholdUnit {devType chn} {', '\n}'),
    'proc getChannel {special_input_id} { return 2 }',
    'proc addHintCondTransmitterLinkAvailable {iface address} { return "" }',
    'proc devIsPowerMeter {devType} { return 0 }',
    'proc getPanelB {args} { return "<td></td>" }',
    'proc getTimeUnitComboBoxShortwoHour {args} { return "" }',
    extract(DIALOGS, 'proc getCondSwitchTransmitter {chn p descr} {', '\n}'),
    'set iface HmIP-RF',
    `set dev_descr(TYPE) ${devType}`,
    'set dev_descr(ADDRESS) 000B1D8990ABCE',
  ];
  // the parameters of channel 2 of the ELV-SH-IAS
  const params = { COND_TX_FALLING: 0, COND_TX_CYCLIC_BELOW: 0, COND_TX_RISING: 0, COND_TX_CYCLIC_ABOVE: 0,
    COND_TX_DECISION_BELOW: 0, COND_TX_DECISION_ABOVE: 200, COND_TX_THRESHOLD_LO: '1000.0', COND_TX_THRESHOLD_HI: '9000.0' };
  for (const [param, value] of Object.entries(params)) {
    lines.push(`set ps(${param}) ${value}`, `set psDescr(${param}) {TYPE FLOAT MIN 0.0 MAX 10000.0}`);
  }
  lines.push(
    'set special_input_id CHANNEL_2',
    'set prn 0',
    // (the proc prints the script that loads its texts)
    'set html [getCondSwitchTransmitter 2 ps psDescr]',
    'puts -nonewline "\\n#HTML#$html"');
  return runTcl(lines).split('\n#HTML#')[1];
}

test('thresholds: those of the ELV-SH-IAS explain that they are raw values', SKIP, () => {
  const html = renderThresholds('ELV-SH-IAS');
  for (const param of ['COND_TX_THRESHOLD_LO', 'COND_TX_THRESHOLD_HI']) {
    const row = extract(html, "name='" + param + "'", '</tr>');
    assert.match(row, /data-topic='COND_TX_THRESHOLD_IAS'/, param);
  }
  assert.equal((html.match(/data-topic='COND_TX_THRESHOLD_IAS'/g) || []).length, 2);
});

test('thresholds: other devices have no such help', SKIP, () => {
  const html = renderThresholds('ELV-SH-DUSI');
  assert.match(html, /name='COND_TX_THRESHOLD_HI'/);
  assert.doesNotMatch(html, /COND_TX_THRESHOLD_IAS/);
});

// ---------------------------------------------------------------------------
// status display
// ---------------------------------------------------------------------------

test('status display: the calculated reading is shown with the raw value', () => {
  const control = extract(CONTROL, 'function ::CreateGenericMeasuringTransmitter() {', '\n}');
  // the data point has no control name: it is found by its id
  assert.match(control, /object objCalculatedValue = cObj\.DPByHssDP\("CALCULATED_VALUE"\);/);
  // only with a valid measured value, and only for channels that have the data point
  const valid = extract(control, 'if (objMeasuredValue && (status == 0)) {', '\n  }');
  assert.match(valid, /if \(objCalculatedValue\) \{\s+rawVal = measuredVal\.ToString\(0\);\s+measuredVal = objCalculatedValue\.Value\(\);\s+\}/);
  assert.match(control, /if \(objCalculatedValue\) \{\s+WriteLine\("<td>"\);\s+WriteLine\("<div [^>]*>\$\{lblRawValue\}:<br\/>"#rawVal#"<\/div>"\);/);
  // the reading keeps unit and decimal places of the channel
  assert.match(control, /\$\{lblReading\}:<br\/>"#measuredVal\.ToString\(unitDecPl\)#" "#unit#"<\/div>/);
});

// ---------------------------------------------------------------------------
// texts
// ---------------------------------------------------------------------------

function keysOf(...file) {
  return new Set([...read(...file).matchAll(/^\s*"([^"]+)"\s*:/gm)].map((match) => match[1]));
}

test('texts: the new data points and labels are named in German and English', () => {
  // names of the data points, e.g. in the program editor
  const names = { CALCULATED_VALUE: 'stringTableCalculatedValue', REFERENCE_MIN: 'stringTableReferenceMin', REFERENCE_MAX: 'stringTableReferenceMax' };
  for (const [param, key] of Object.entries(names)) {
    assert.ok(STRINGTABLE.split('\n').includes(param + '\t${' + key + '}'), param);
  }
  for (const lang of ['de', 'en']) {
    const stringtable = keysOf(...LANG, lang, 'translate.lang.stringtable.js');
    for (const key of Object.values(names)) assert.ok(stringtable.has(key), lang + ' ' + key);
    assert.ok(keysOf(...LANG, lang, 'translate.lang.label.js').has('lblRawValue'), lang + ' lblRawValue');
    assert.ok(keysOf(...LANG, lang, 'translate.lang.diagram.js').has('diagramValueTypeCALCULATED_VALUE'), lang + ' diagram');
  }
});

test('texts: the help texts exist in German and English', () => {
  let help = null;
  vm.runInNewContext(PARAM_HELP, {
    langJSON: {},
    HMIdentifier: { de: {}, en: {} },
    jQuery: { extend: (deep, target, texts) => { help = texts; } },
  });
  for (const lang of ['de', 'en']) {
    for (const topic of ['REFERENCE_MIN_MAX', 'COND_TX_THRESHOLD_IAS', 'INTERVAL_SOIL_MOISTURE']) {
      assert.equal(typeof help[lang][topic], 'string', lang + ' ' + topic);
      assert.ok(help[lang][topic].length > 40, lang + ' ' + topic);
    }
    // the formula of the HmIP server
    assert.match(help[lang].REFERENCE_MIN_MAX, /\/ 10000/);
  }
});

// ---------------------------------------------------------------------------
// inbox and device database
// ---------------------------------------------------------------------------

// Returns the metadata the inbox writes for a new device.
function inboxMetadata(device) {
  const written = [];
  const context = {
    ShowWaitAnim: () => {},
    HideWaitAnim: () => {},
    GetChannelType: (channel) => channel.channelType,
    jQuery: { each: (list, callback) => list.forEach((item, index) => callback(index, item)) },
    homematic: Object.assign(() => { throw new Error('synchronous request'); }, {
      send: (method, params) => {
        assert.equal(method, 'Interface.setMetadata');
        written.push([params.objectId, params.dataId, params.value]);
      },
    }),
  };
  vm.createContext(context);
  vm.runInContext(extract(NEWDEVICES, 'createNecessarySysVarsAndPrograms = function (oDevice) {', '\n};'), context);
  context.createNecessarySysVarsAndPrograms(device);
  return written;
}

test('inbox: the measurement channels get the default unit and decimal places', () => {
  const ias = { id: 1, type: 'ELV-SH-IAS', channels: [
    { id: 10, index: 0, channelType: 'MAINTENANCE' },
    { id: 11, index: 1, channelType: 'GENERIC_MEASURING_TRANSMITTER' },
    { id: 12, index: 2, channelType: 'COND_SWITCH_TRANSMITTER' },
  ] };
  assert.deepEqual(inboxMetadata(ias), [[11, 'measurementUnit', ''], [11, 'measurementUnitDecimalPlaces', 0]]);

  // as before
  const bms = { id: 2, type: 'ELV-SH-BM-S', channels: [
    { id: 20, index: 0, channelType: 'MAINTENANCE' },
    { id: 21, index: 1, channelType: 'MULTI_MODE_INPUT_TRANSMITTER' },
    { id: 29, index: 9, channelType: 'GENERIC_MEASURING_TRANSMITTER' },
  ] };
  assert.deepEqual(inboxMetadata(bms), [[21, 'channelMode', 1], [29, 'measurementUnit', ''], [29, 'measurementUnitDecimalPlaces', 0]]);
});

test('device database: the ELV-SH-IAS has an entry, images and a description', () => {
  const entry = read('www_source', 'config', 'devdescr', 'elv-sh-ias.tcl');
  assert.match(entry, /^set TYPE "ELV-SH-IAS"$/m);
  assert.match(entry, /^set DESCRIPTION "ELV-SH-IAS"$/m);
  const images = [...entry.matchAll(/lappend\s+PATHLIST\s+\[list\s+(\d+)\s+"([^"]+)"\]/g)];
  assert.deepEqual(images.map((match) => match[1]), ['50', '250']);
  for (const match of images) {
    assert.ok(fs.existsSync(path.join(WEBUI, 'www', match[2])), match[2] + ' is missing');
  }
  for (const lang of ['de', 'en']) {
    const texts = read(...LANG, lang, 'translate.lang.deviceDescription.js');
    assert.match(texts, /^\s*"ELV-SH-IAS"\s*:\s*"ELV Smart Home [^"]+",$/m, lang);
  }
});
