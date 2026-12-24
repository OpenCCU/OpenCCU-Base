#!/usr/bin/env node
// Tests for reading the device firmware on the CCU again after a firmware
// was added or deleted: refreshDeviceFirmwareList() of
// opt/HMServer/pages/AvailableFirmware.ftl reloads the page after rfd and
// the HmIP server have answered and shows a message if one of them failed,
// and Interface.refreshDeployedDeviceFirmwareList of the JSON API reports a
// failed call as an error instead of true. The Tcl part is skipped when no
// tclsh is installed.
// Run with: node --test tests/webui/test-firmware-refresh.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const WWW = path.join(ROOT, 'src', 'webui', 'www');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'latin1').replace(/\r\n/g, '\n');

const PAGE = read(ROOT, 'opt', 'HMServer', 'pages', 'AvailableFirmware.ftl');
const API = path.join(WWW, 'api', 'methods', 'interface');

// Returns the text of source from startMarker up to and including the first
// closing after it.
function extract(source, startMarker, closing) {
  const start = source.indexOf(startMarker);
  assert.ok(start >= 0, startMarker + ' not found');
  const end = source.indexOf(closing, start);
  assert.ok(end > start, 'end of ' + startMarker + ' not found');
  return source.slice(start, end + closing.length);
}

// Runs refreshDeviceFirmwareList(). answers has the answer [result, error] of
// each interface; one without an answer is left waiting. during(context) runs
// after the requests were sent. The time limit is reached if an answer is
// missing, and the answers in late arrive after that. Returns what happened,
// in order.
// The requests of homematic.send() made before are answered at once, or when
// during() calls sent(). page is the page shown when the upload is answered.
function refresh(answers, { during = () => {}, late = {}, page = 'DeviceFirmware', isSending = false } = {}) {
  const log = [];
  const callbacks = {};
  const timers = new Map();
  let sent = null;
  const context = {
    jQuery: {
      each: (list, callback) => list.forEach((entry, i) => callback(i, entry)),
      inArray: (value, list) => list.indexOf(value),
    },
    window: {
      setTimeout: (callback) => { timers.set(timers.size + 1, callback); return timers.size; },
      clearTimeout: (id) => timers.delete(id),
    },
    homematic: (method, params, callback) => {
      assert.equal(method, 'Interface.refreshDeployedDeviceFirmwareList');
      assert.equal(typeof callback, 'function', 'the request must not block the page');
      log.push('request ' + params.interface);
      callbacks[params.interface] = callback;
    },
    DeviceFirmware: 'DeviceFirmware',
    conInfo: () => {},
    translateKey: (key) => key,
    WebUI: { currentPage: page, reload: () => log.push('reload') },
    MessageBox: { show: (title, text) => log.push('message ' + text) },
  };
  context.homematic.whenSent = (callback) => { if (isSending) { sent = callback; } else { callback(true); } };
  const send = (list) => Object.entries(list).forEach(([iface, answer]) => {
    log.push('answer ' + iface);
    callbacks[iface](...answer);
  });
  vm.createContext(context);
  vm.runInContext(extract(PAGE, '      refreshDeviceFirmwareList = function() {', '\n      };'), context);
  context.refreshDeviceFirmwareList();
  during(context, { sent: () => { log.push('sent'); sent(true); }, timers });
  send(answers);
  for (const callback of [...timers.values()]) { log.push('time limit'); callback(); }
  send(late);
  return log;
}

const OK = [true, null];
const FAILED = [null, { code: 601, message: 'TCL error' }];
const UNKNOWN = [null, { code: 500, message: 'unknown interface' }];
const REQUESTS = ['request BidCos-RF', 'request HmIP-RF'];
const START = [...REQUESTS, 'answer BidCos-RF', 'answer HmIP-RF', 'reload'];

test('the page is reloaded once, after both interfaces have answered', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': OK }), START);
});

test('a message names the interfaces that failed', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': FAILED }),
    [...START, 'message refreshDevFirmwareFailed (HmIP-RF)']);
  assert.deepEqual(refresh({ 'BidCos-RF': FAILED, 'HmIP-RF': FAILED }),
    [...START, 'message refreshDevFirmwareFailed (BidCos-RF, HmIP-RF)']);
});

test('an interface the CCU does not have is no failure', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': UNKNOWN, 'HmIP-RF': OK }), START);
});

test('an interface without an answer counts as failed after the time limit', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': OK }),
    [...REQUESTS, 'answer BidCos-RF', 'time limit', 'reload', 'message refreshDevFirmwareFailed (HmIP-RF)']);
  assert.deepEqual(refresh({}),
    [...REQUESTS, 'time limit', 'reload', 'message refreshDevFirmwareFailed (BidCos-RF, HmIP-RF)']);
});

test('an answer after the time limit does not reload the page again', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': OK }, { late: { 'HmIP-RF': OK } }),
    [...REQUESTS, 'answer BidCos-RF', 'time limit', 'reload', 'message refreshDevFirmwareFailed (HmIP-RF)', 'answer HmIP-RF']);
});

test('a page opened meanwhile is not reloaded, a failure is still shown', () => {
  const during = (context) => { context.WebUI.currentPage = 'ProgramListPage'; };
  const answers = [...REQUESTS, 'answer BidCos-RF', 'answer HmIP-RF'];
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': OK }, { during }), answers);
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': FAILED }, { during }),
    [...answers, 'message refreshDevFirmwareFailed (HmIP-RF)']);
});

test('a page opened before the upload was answered is not reloaded', () => {
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': OK }, { page: 'ProgramListPage' }),
    [...REQUESTS, 'answer BidCos-RF', 'answer HmIP-RF']);
});

test('the time limit starts when the requests made before are answered', () => {
  const during = (context, { sent, timers }) => {
    assert.equal(timers.size, 0);
    sent();
    assert.equal(timers.size, 1);
  };
  assert.deepEqual(refresh({ 'BidCos-RF': OK, 'HmIP-RF': OK }, { isSending: true, during }), ['sent', ...START]);
});

test('adding and deleting a firmware use refreshDeviceFirmwareList()', () => {
  assert.equal(PAGE.split('refreshDeviceFirmwareList();').length - 1, 3);
  assert.equal(PAGE.split('Interface.refreshDeployedDeviceFirmwareList').length - 1, 1);
});

test('the message is translated', () => {
  for (const language of ['de', 'en']) {
    const texts = read(WWW, 'webui', 'js', 'lang', language, 'translate.lang.extension.js');
    assert.equal(texts.split('"refreshDevFirmwareFailed" : "').length - 1, 1, language);
  }
});

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();

// Runs the method of the JSON API with body as body of the command xmlrpc.
function callMethod(body) {
  const script = [
    'proc jsonrpc_error {code text} { puts "error $code"; exit }',
    'proc jsonrpc_response {result} { puts "result $result" }',
    'proc xmlrpc {url method args} { puts "call $url $method $args"; ' + body + ' }',
    extract(read(API, 'dispatch.tcl'), 'proc checkXmlRpcStatus { status } {', '\n}'),
    'array set interface {URL xmlrpc://127.0.0.1:2010}',
    read(API, 'refreshDeployedDeviceFirmwareList.tcl').replace(/^#.*$/gm, ''),
    '',
  ].join('\n');
  const result = childProcess.spawnSync(TCLSH, [], { input: script, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trim().split('\n');
  assert.equal(lines.shift().trim(), 'call xmlrpc://127.0.0.1:2010 refreshDeployedDeviceFirmwareList');
  return lines.join('\n');
}

test('the JSON API reports a failed call as an error',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    // both servers answer without a value, which arrives as an empty string
    assert.equal(callMethod('return ""'), 'result true');
    // not reachable
    assert.equal(callMethod('error "Transport error"'), 'error 601');
    // an XML-RPC fault: its code is the return code
    assert.equal(callMethod('return -code -1 "Fault received"'), 'error 501');
  });
