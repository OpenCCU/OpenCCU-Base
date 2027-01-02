#!/usr/bin/env node
// Tests for the question before the firmware update of a device:
// FirmwareUpdate() of ic_deviceparameters.js names the device and the
// versions, warns that the device restarts, and sends the update only after
// it was confirmed.
// Run with: node --test tests/webui/test-firmware-update-confirm.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE = fs.readFileSync(path.join(WEBUI, 'www_source', 'config', 'js', 'ic_deviceparameters.js'), 'utf8');
const ADDRESS = '000213C990986A';

// The functions with the firmware overview of one device. log has what
// happened, in order; dialogs has the questions asked.
function makePage({ name = 'Server', installed = '1.0.2', available = '1.2.0', dutyCycle = 10, overview = true } = {}) {
  const log = [];
  const dialogs = [];
  const fields = { global_iface: 'HmIP-RF', global_address: ADDRESS };
  const cell = (text) => ({
    text: () => text,
    closest: () => ({ children: (selector) => cell(selector === "[name='AVAILABLE_FIRMWARE']" ? ' ' + available + ' ' : '') }),
  });
  const none = { text: () => '', closest: () => ({ children: () => none }) };
  const jQuery = (element) => (element ? cell(installed) : none);
  jQuery.trim = (text) => text.trim();
  jQuery.each = (list, callback) => list.forEach((entry, i) => callback(i, entry));

  class YesNoDialog {
    constructor(title, content, callback, contentType) {
      Object.assign(this, { title, content, callback, contentType });
      dialogs.push(this);
    }
  }
  YesNoDialog.RESULT_NO = 0;
  YesNoDialog.RESULT_YES = 1;

  const context = {
    YesNoDialog,
    jQuery,
    poststr: '',
    window: {},
    $: (id) => id,
    $F: (id) => fields[id],
    document: { getElementById: (id) => (overview && id === 'deviceFirmware_' + ADDRESS ? { id } : null) },
    DeviceList: { getDeviceByAddress: (address) => (address === ADDRESS && name !== null ? { name } : undefined) },
    translateKey: (key) => key,
    isDevTypeHmIPW: (type) => type.startsWith('HmIPW-'),
    homematic: () => [{ type: 'CCU2', dutyCycle: String(dutyCycle) }],
    MessageBox: { show: (title, text) => log.push('message ' + text) },
    ResetPostString: () => { context.poststr = ''; },
    AddParam: () => { context.poststr += 'sid=SID'; },
    SendPOSTRequest: (url) => log.push(url + ' ' + context.poststr),
    ProgressBarMsgBox: function ProgressBarMsgBox(text) {
      this.show = () => log.push('progress ' + text);
      this.StartKnightRiderLight = () => {};
    },
  };
  vm.createContext(context);
  vm.runInContext('String.prototype.escapeHTML = function() {' +
    " return this.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };", context);
  const start = SOURCE.indexOf('isDutyCycleOK4DevUpdate = function');
  const end = SOURCE.indexOf('isHeatingControl = function');
  assert.ok(start >= 0 && end > start, 'the functions of the firmware update were not found');
  vm.runInContext(SOURCE.slice(start, end), context);
  return { context, log, dialogs, fields };
}

test('the update starts only after the question was confirmed', () => {
  const { context, log, dialogs } = makePage();
  context.FirmwareUpdate('HMIP-PS');
  assert.equal(dialogs.length, 1);
  assert.deepEqual(log, [], 'nothing is sent before the answer');

  dialogs[0].callback(1);
  assert.deepEqual(log, [
    'ic_ifacecmd.cgi sid=SID&iface=HmIP-RF&address=' + ADDRESS + '&cmd=firmware_update',
    'progress performingFirmwareUpdate',
  ]);
});

test('"No" does nothing', () => {
  const { context, log, dialogs } = makePage();
  context.FirmwareUpdate('HMIP-PS');
  dialogs[0].callback(0);
  assert.deepEqual(log, []);
});

test('the confirmed device is updated, whatever the page has selected since', () => {
  const { context, log, dialogs, fields } = makePage();
  context.FirmwareUpdate('HMIP-PS');
  fields.global_iface = 'BidCos-RF';
  fields.global_address = 'ABC0000001';
  dialogs[0].callback(1);
  assert.match(log[0], new RegExp('&iface=HmIP-RF&address=' + ADDRESS + '&'));
});

test('the question names the device, the versions and the restart', () => {
  const { context, dialogs } = makePage();
  context.FirmwareUpdate('HMIP-PS');
  assert.equal(dialogs[0].title, 'dialogFirmwareUpdateConfirmTitle');
  assert.equal(dialogs[0].contentType, 'html');
  assert.equal(dialogs[0].content, 'Server (' + ADDRESS + ')<br/>thFirmware: 1.0.2 &rarr; 1.2.0' +
    '<br/><br/>dialogFirmwareUpdateConfirm');
});

test('the name of the device is shown as text', () => {
  const { context, dialogs } = makePage({ name: '<img src=x onerror=alert(1)> & Co' });
  context.FirmwareUpdate('HMIP-PS');
  assert.ok(dialogs[0].content.startsWith('&lt;img src=x onerror=alert(1)&gt; &amp; Co ('), dialogs[0].content);
});

test('what is not known is left out', () => {
  const ask = (options) => {
    const { context, dialogs } = makePage(options);
    context.FirmwareUpdate('HMIP-PS');
    return dialogs[0].content;
  };
  const question = '<br/><br/>dialogFirmwareUpdateConfirm';
  assert.equal(ask({ available: '--' }), 'Server (' + ADDRESS + ')' + question);
  assert.equal(ask({ overview: false }), 'Server (' + ADDRESS + ')' + question);
  assert.equal(ask({ name: null, overview: false }), ADDRESS + question);
  assert.equal(ask({ name: ADDRESS, overview: false }), ADDRESS + question);
});

test('with a high duty cycle there is the hint instead of the question, except for wired devices', () => {
  const radio = makePage({ dutyCycle: 85 });
  radio.context.FirmwareUpdate('HMIP-PS');
  assert.equal(radio.dialogs.length, 0);
  assert.deepEqual(radio.log, ['message hintDevFwUpdateDCHigh']);

  const wired = makePage({ dutyCycle: 85 });
  wired.context.FirmwareUpdate('HmIPW-DRS8');
  assert.equal(wired.dialogs.length, 1);
  assert.deepEqual(wired.log, []);
});

test('the texts exist in both languages', () => {
  for (const language of ['de', 'en']) {
    const texts = fs.readFileSync(path.join(WEBUI, 'www', 'webui', 'js', 'lang', language, 'translate.lang.extension.js'), 'latin1');
    for (const key of ['dialogFirmwareUpdateConfirmTitle', 'dialogFirmwareUpdateConfirm']) {
      assert.equal(texts.split('"' + key + '"').length, 2, language + ': ' + key);
    }
  }
});
