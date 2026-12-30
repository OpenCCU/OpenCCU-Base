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

// The page with refreshDeviceFirmwareList() and the real queue of
// homematic.js. page is the page shown when the upload is answered. log has
// what happened, in order; answer() answers the oldest open request and
// wait() lets time pass.
function makePage({ page = 'DeviceFirmware' } = {}) {
  const log = [];
  const open = [];
  const deferred = [];
  let now = 0;
  let timers = [];
  let lastTimer = 0;
  const run = () => { while (deferred.length > 0) { deferred.shift()(); } };
  const context = {
    jQuery: {
      each: (list, callback) => list.forEach((entry, i) => callback(i, entry)),
      inArray: (value, list) => list.indexOf(value),
    },
    window: {
      setTimeout: (callback, delay) => { timers.push({ id: ++lastTimer, at: now + delay, callback }); return lastTimer; },
      clearTimeout: (id) => { timers = timers.filter((timer) => timer.id !== id); },
    },
    console: { warn: () => {}, error: (error) => { throw error; } },
    getSessionId: () => 'SID',
    jsonrpc: (url, method, params, callback) => {
      if (!callback && !params.interface) { log.push('sync ' + method); return { result: true, error: null }; }
      assert.equal(typeof callback, 'function', 'the request must not block the page');
      log.push('request ' + (params.interface || method));
      open.push(callback);
    },
    DeviceFirmware: 'DeviceFirmware',
    conInfo: () => {},
    translateKey: (key) => key,
    WebUI: { currentPage: page, reload: () => log.push('reload') },
    MessageBox: { show: (title, text) => log.push('message ' + text) },
  };
  vm.createContext(context);
  // Object.toJSON() and String#evalJSON() of Prototype
  vm.runInContext('Object.toJSON = function(value) { return JSON.stringify(value); };'
    + 'String.prototype.evalJSON = function() { return JSON.parse(this); };', context);
  vm.runInContext(read(ROOT, 'src', 'webui', 'www_source', 'webui', 'js', 'homematic.js'), context);
  context.homematic.m_defer = (callback) => { deferred.push(callback); };
  vm.runInContext(extract(PAGE, '      refreshDeviceFirmwareList = function() {', '\n      };'), context);
  return {
    context,
    log,
    send: (method) => { context.homematic.send(method); run(); },
    sync: (method) => { context.homematic(method); run(); },
    refresh: () => { context.refreshDeviceFirmwareList(); run(); },
    answer: ([result, error]) => { open.shift()({ result, error }); run(); },
    wait: (time) => {
      const end = now + time;
      for (;;) {
        const next = timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) { break; }
        now = next.at;
        timers = timers.filter((timer) => timer !== next);
        next.callback();
        run();
      }
      now = end;
    },
  };
}

const OK = [true, null];
const FAILED = [null, { code: 601, message: 'TCL error' }];
const UNKNOWN = [null, { code: 500, message: 'unknown interface' }];
const REQUESTS = ['request BidCos-RF', 'request HmIP-RF'];
const DONE = [...REQUESTS, 'reload'];

// Refreshes the list with the answers of BidCos-RF and HmIP-RF.
function refresh(bidcos, hmip, options) {
  const page = makePage(options);
  page.refresh();
  page.answer(bidcos);
  page.answer(hmip);
  return page.log;
}

test('the page is reloaded once, after both interfaces have answered', () => {
  const page = makePage();
  page.refresh();
  page.answer(OK);
  assert.deepEqual(page.log, REQUESTS);
  page.answer(OK);
  page.wait(100000);
  assert.deepEqual(page.log, DONE);
});

test('a message names the interfaces that failed', () => {
  assert.deepEqual(refresh(OK, FAILED), [...DONE, 'message refreshDevFirmwareFailed (HmIP-RF)']);
  assert.deepEqual(refresh(FAILED, OK), [...DONE, 'message refreshDevFirmwareFailed (BidCos-RF)']);
  assert.deepEqual(refresh(FAILED, FAILED), [...DONE, 'message refreshDevFirmwareFailed (BidCos-RF, HmIP-RF)']);
});

test('an interface the CCU does not have is no failure', () => {
  assert.deepEqual(refresh(UNKNOWN, OK), DONE);
});

test('an interface that does not answer in time counts as failed', () => {
  const page = makePage();
  page.refresh();
  page.answer(OK);
  page.wait(29999);
  assert.deepEqual(page.log, REQUESTS);
  page.wait(1);
  const end = [...DONE, 'message refreshDevFirmwareFailed (HmIP-RF)'];
  assert.deepEqual(page.log, end);
  page.send('Next.first');
  page.send('Next.second');
  assert.deepEqual(page.log, [...end, 'request Next.first']);
  page.answer(OK); // too late
  assert.deepEqual(page.log, [...end, 'request Next.first'], 'not reloaded again, and the queue does not go on');
  page.answer(OK);
  assert.deepEqual(page.log, [...end, 'request Next.first', 'request Next.second']);
});

test('an interface that answers late, but before the other one, has not failed', () => {
  const page = makePage();
  page.refresh();
  page.wait(30000);
  assert.deepEqual(page.log, REQUESTS);
  page.answer(OK); // BidCos-RF
  page.answer(OK);
  assert.deepEqual(page.log, DONE);
});

test('a synchronous request meanwhile does not make the waiting ones block the page', () => {
  const page = makePage();
  page.refresh();
  page.sync('Any.get');
  assert.deepEqual(page.log, [REQUESTS[0], REQUESTS[1], 'sync Any.get']);
  page.answer(OK);
  page.wait(30000);
  assert.deepEqual(page.log.slice(3), ['reload', 'message refreshDevFirmwareFailed (HmIP-RF)']);
});

test('the time that a request waits for others does not count', () => {
  const page = makePage();
  page.send('Before.first');
  page.send('Before.second');
  page.refresh();
  page.send('After.first');
  page.wait(25000);
  page.answer(OK);
  page.wait(25000);
  page.answer(OK);
  page.wait(25000);
  page.answer(OK);
  page.wait(25000);
  assert.deepEqual(page.log, ['request Before.first', 'request Before.second', ...REQUESTS]);
  page.answer(OK);
  assert.deepEqual(page.log, ['request Before.first', 'request Before.second', ...DONE, 'request After.first']);
});

test('a page opened meanwhile is not reloaded, a failure is still shown', () => {
  for (const hmip of [OK, FAILED]) {
    const page = makePage();
    page.refresh();
    page.answer(OK);
    page.context.WebUI.currentPage = 'ProgramListPage';
    page.answer(hmip);
    assert.deepEqual(page.log, (hmip === OK) ? REQUESTS : [...REQUESTS, 'message refreshDevFirmwareFailed (HmIP-RF)']);
  }
});

test('a page opened before the upload was answered is not reloaded', () => {
  assert.deepEqual(refresh(OK, OK, { page: 'ProgramListPage' }), REQUESTS);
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
