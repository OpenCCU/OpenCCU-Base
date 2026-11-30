#!/usr/bin/env node
// Tests for the serial number check of the LAN gateway dialogs in
// src/webui/www_source/webui/js/pages/systemconfig/bidcosrfpage.js
// (BidcosRfPage.normalizeGatewaySerial(), BidcosRfPage.checkGatewaySerial()
// and ok()/getSerial() of AddGatewayDialog and EditGatewayDialog).
// A BidCos LAN gateway has a serial number of 10 letters and digits. Homematic
// IP devices such as the access point HmIP-HAP, entered with their HmIP
// address or SGTIN, were written to rfd.conf as LAN gateway; the dialogs must
// reject them with a hint to teach them in instead, and reject any other
// serial number of wrong length. Blanks, line breaks and hyphens of a value
// copied from the label are ignored.
// Run with: node --test tests/webui/test-lgw-serial.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js',
  'pages', 'systemconfig', 'bidcosrfpage.js');
// Latin-1 with CRLF
const SOURCE = fs.readFileSync(FILE, 'latin1').replace(/\r\n/g, '\n');

// Returns the text from startMarker up to and including the first closing
// after it.
function extract(startMarker, closing, from) {
  const start = SOURCE.indexOf(startMarker, from || 0);
  assert.ok(start >= 0, startMarker + ' not found');
  const end = SOURCE.indexOf(closing, start);
  assert.ok(end > start, 'end of ' + startMarker + ' not found');
  return SOURCE.slice(start, end + closing.length);
}

// Returns the method name of the dialog class as function expression.
function method(dialog, name) {
  const classStart = SOURCE.indexOf('BidcosRfPage.' + dialog + ' = Class.create({');
  assert.ok(classStart >= 0, dialog + ' not found');
  const text = extract('\n  ' + name + ': function()', '\n  },', classStart);
  return '(' + text.slice(text.indexOf('function()'), -1) + ')';
}

const CODE = [
  extract('var globalLGWSerialPattern', '\n'),
  extract('var globalHmIPSerialPattern', '\n'),
  extract('BidcosRfPage.normalizeGatewaySerial = function', '\n};'),
  extract('BidcosRfPage.checkGatewaySerial = function', '\n};'),
].join('\n');

function load() {
  const context = {
    BidcosRfPage: {},
    messages: [],
    translateKey: (key) => key,
  };
  context.MessageBox = { show: (title, text) => context.messages.push([title, text]) };
  vm.createContext(context);
  vm.runInContext(CODE, context);
  return context;
}

const LENGTH = 'dialogSettingsBidCosRFSerialErrorLength';
const HMIP = 'dialogSettingsBidCosRFSerialErrorHmIP';

// Returns the message key shown for serial, or null if it is accepted.
function check(serial) {
  const c = load();
  const ok = c.BidcosRfPage.checkGatewaySerial(serial);
  assert.equal(c.messages.length, ok ? 0 : 1, JSON.stringify(serial));
  if (ok) { return null; }
  assert.equal(c.messages[0][0], 'dialogSettingsBidCosRFSerialErrorTitle');
  return c.messages[0][1];
}

test('serial numbers of LAN gateways are accepted', () => {
  for (const serial of ['NEQ1234567', 'neq1234567', 'KEQ0123456', '0123456789', 'ABCDEFGHIJ']) {
    assert.equal(check(serial), null, serial);
  }
});

test('blanks, line breaks and hyphens of a copied value are ignored', () => {
  for (const serial of [' NEQ1234567', 'NEQ1234567 ', 'NEQ1234567\r\n', '\tNEQ 123 4567',
    'NEQ-1234567']) {
    assert.equal(check(serial), null, JSON.stringify(serial));
  }
});

test('HmIP addresses and SGTINs get the hint to teach in the device', () => {
  for (const serial of ['003B6288A08F5E', '003b6288a08f5e', '0046226990B077', ' 003B6288A08F5E\n',
    '3014F711A0001F98A9B3C4D5', '3014-F711-A000-1F98-A9B3-C4D5', '3014 f711 a000 1f98 a9b3 c4d5']) {
    assert.equal(check(serial), HMIP, JSON.stringify(serial));
  }
});

test('other serial numbers get the hint on the length', () => {
  for (const serial of ['', '   ', 'NEQ123456', 'NEQ12345678', '003B6288A08F5', '003B6288A08F5E0',
    '003B6288A08F5G', 'NEQ123456Ä', 'NEQ_123456', 'NEQ.123456', null, undefined, 1234567890]) {
    assert.equal(check(serial), LENGTH, JSON.stringify(serial));
  }
});

test('normalizeGatewaySerial() removes separators and converts to upper case', () => {
  const c = load();
  assert.equal(c.BidcosRfPage.normalizeGatewaySerial(' neq-123 4567\r\n'), 'NEQ1234567');
  assert.equal(c.BidcosRfPage.normalizeGatewaySerial(null), '');
  assert.equal(c.BidcosRfPage.normalizeGatewaySerial(undefined), '');
});

for (const dialog of ['AddGatewayDialog', 'EditGatewayDialog']) {
  // Runs ok() of the dialog with the input value; returns the serial number
  // passed to the action, or null if the dialog stays open.
  function runOk(input) {
    const c = load();
    c.getSerial = vm.runInContext(method(dialog, 'getSerial'), c);
    c.ok = vm.runInContext(method(dialog, 'ok'), c);
    let result = null;
    let closed = false;
    const self = {
      m_serialTextEdit: { getText: () => input },
      getSerial: c.getSerial,
      m_action: (d) => { result = d.getSerial(); },
      close: () => { closed = true; },
    };
    c.ok.call(self);
    assert.equal(closed, result !== null);
    return result;
  }

  test(dialog + ': a valid serial number is saved normalized', () => {
    assert.equal(runOk('NEQ1234567'), 'NEQ1234567');
    assert.equal(runOk(' neq-1234567\n'), 'NEQ1234567');
  });

  test(dialog + ': an invalid serial number keeps the dialog open', () => {
    assert.equal(runOk('003B6288A08F5E'), null);
    assert.equal(runOk('NEQ123456'), null);
    assert.equal(runOk(''), null);
  });
}
