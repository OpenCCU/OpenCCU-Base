#!/usr/bin/env node
// Tests for homematic.preload() in src/webui/www_source/webui/js/homematic.js.
// WebUI.start() sends the requests of the start asynchronously with it; the
// calls of homematic(method, params) without a callback in m_start() then
// return the kept results instead of blocking the page with a synchronous
// request each.
// Run with: node --test tests/webui/test-homematic-preload.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js');
const SOURCE = path.join(WEBUI, 'homematic.js');
const START = path.join(WEBUI, 'webui.js');

// Loads homematic.js with a jsonrpc() that records the requests: asynchronous
// ones are answered by answer(index, response), synchronous ones at once with
// the result "sync:<method>".
function load() {
  const requests = [];
  const context = {
    getSessionId: () => 'SID',
    jsonrpc: (url, method, params, callback) => {
      requests.push({ method, params: { ...params }, sync: typeof callback === 'undefined', callback });
      if (typeof callback === 'undefined') { return { result: 'sync:' + method, error: null }; }
      return true;
    },
  };
  vm.createContext(context);
  // Object.toJSON() of Prototype
  vm.runInContext('Object.toJSON = function(value) { return JSON.stringify(value); };'
    + 'String.prototype.evalJSON = function() { return JSON.parse(this); };', context);
  vm.runInContext(fs.readFileSync(SOURCE, 'latin1'), context);
  const answer = (index, result, error = null) => requests[index].callback({ result, error });
  return { homematic: context.homematic, requests, answer };
}

test('preloaded results are returned without a synchronous request', () => {
  const { homematic, requests, answer } = load();
  let called = 0;
  homematic.preload([
    ['User.getUserName', { userID: '1004' }],
    ['CCU.getSerial', null],
    ['CCU.existsFile', { file: '/etc/config/a' }],
  ], () => { called++; });

  assert.equal(requests.length, 3);
  assert.ok(requests.every((request) => !request.sync && request.params._session_id_ === 'SID'));
  answer(2, false);
  answer(0, 'Admin');
  assert.equal(called, 0);
  answer(1, 'ABC0123456');
  assert.equal(called, 1);

  assert.equal(homematic('User.getUserName', { userID: '1004' }), 'Admin');
  assert.equal(homematic('User.getUserName', { userID: '1004' }), 'Admin', 'kept until forgetPreloaded()');
  assert.equal(homematic('CCU.getSerial'), 'ABC0123456');
  assert.equal(homematic('CCU.getSerial', {}), 'ABC0123456');
  assert.equal(homematic('CCU.existsFile', { file: '/etc/config/a' }), false);
  assert.equal(requests.length, 3, 'no further request');
});

test('other requests and other parameters are still sent', () => {
  const { homematic, requests, answer } = load();
  homematic.preload([['CCU.existsFile', { file: '/etc/config/a' }]]);
  answer(0, true);

  assert.equal(homematic('CCU.existsFile', { file: '/etc/config/b' }), 'sync:CCU.existsFile');
  assert.equal(homematic('CCU.getSerial'), 'sync:CCU.getSerial');
  assert.equal(requests.filter((request) => request.sync).length, 2);

  // a request with a callback is always sent
  let result;
  homematic('CCU.existsFile', { file: '/etc/config/a' }, (value) => { result = value; });
  assert.equal(requests.length, 4);
  answer(3, false);
  assert.equal(result, false);
});

test('the result of a failed request is not kept', () => {
  const { homematic, requests, answer } = load();
  let called = 0;
  homematic.preload([['CCU.getSerial', null]], () => { called++; });
  answer(0, null, { code: 500, message: 'failed' });
  assert.equal(called, 1, 'the callback is called also after a failure');
  assert.equal(homematic('CCU.getSerial'), 'sync:CCU.getSerial');
  assert.equal(requests[1].sync, true);
});

test('forgetPreloaded() discards the results', () => {
  const { homematic, requests, answer } = load();
  homematic.preload([['CCU.getSerial', null]]);
  answer(0, 'ABC0123456');
  assert.equal(homematic('CCU.getSerial'), 'ABC0123456');
  homematic.forgetPreloaded();
  assert.equal(homematic('CCU.getSerial'), 'sync:CCU.getSerial');
  assert.equal(requests.length, 2);
});

test('preload() without requests calls its callback', () => {
  const { homematic, requests } = load();
  let called = 0;
  homematic.preload([], () => { called++; });
  assert.equal(called, 1);
  assert.equal(requests.length, 0);
});

// Every request WebUI.start() preloads has to be read by a call of
// homematic() with the same method in the sources, otherwise it is sent for
// nothing.
test('the requests WebUI.start() preloads are used by the WebUI', () => {
  const source = fs.readFileSync(START, 'latin1');
  const start = source.indexOf('m_getStartRequests: function()');
  const list = source.slice(start, source.indexOf('return requests;', start));
  const methods = [...list.matchAll(/\['([\w.]+)',/g)].map((match) => match[1]);
  assert.ok(methods.length >= 10, 'the list of requests was found');

  const rest = source.slice(0, start) + source.slice(start + list.length) +
    ['interfacemonitor.js', 'homematic.com.js'].map((file) => fs.readFileSync(path.join(WEBUI, file), 'latin1')).join('\n');
  for (const method of new Set(methods)) {
    assert.match(rest, new RegExp(`homematic\\(['"]${method.replace('.', '\\.')}['"]`), method);
  }
});

test('Event.whenSubscribed() calls back when the subscription is answered', () => {
  const calls = [];
  const timers = [];
  const context = {
    eQ3: {},
    window: { setTimeout: (callback, ms) => { timers.push({ callback, ms }); } },
    preventInterfaceCheck: true,
    Singleton: { create: (members) => { members.initialize(); return members; } },
    homematic: (method, params, callback) => { calls.push({ method, callback }); },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(WEBUI, 'homematic', 'event.js'), 'latin1'), context);
  const events = context.eQ3.HomeMatic.Event;
  const seen = [];

  assert.equal(calls[0].method, 'Event.subscribe');
  events.whenSubscribed(() => { seen.push('first'); });
  assert.deepEqual(seen, [], 'not before the answer');
  calls[0].callback(true, null);
  assert.deepEqual(seen, ['first']);
  events.whenSubscribed(() => { seen.push('second'); });
  assert.deepEqual(seen, ['first', 'second'], 'at once afterwards');
  timers[0].callback();
  assert.deepEqual(seen, ['first', 'second'], 'the timeout does nothing after the answer');
  assert.match(fs.readFileSync(START, 'latin1'), /Event\.whenSubscribed\(done\)/, 'the start waits for it');
});

test('Event.whenSubscribed() gives up waiting when the subscription is never answered', () => {
  const timers = [];
  const context = {
    eQ3: {},
    window: { setTimeout: (callback, ms) => { timers.push({ callback, ms }); } },
    preventInterfaceCheck: true,
    Singleton: { create: (members) => { members.initialize(); return members; } },
    homematic: () => {},
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(WEBUI, 'homematic', 'event.js'), 'latin1'), context);
  const events = context.eQ3.HomeMatic.Event;
  let called = 0;

  events.whenSubscribed(() => { called++; });
  assert.equal(called, 0);
  assert.equal(timers[0].ms, 10000);
  timers[0].callback();
  assert.equal(called, 1, 'the WebUI starts anyway');
});

test('HttpLoader.preload() does not keep the empty text of a failed request', () => {
  const opened = [];
  const context = {
    XMLHttpRequest_create: () => {
      const xhr = {
        open: (method, url, isAsync) => { xhr.url = url; xhr.isAsync = isAsync; opened.push(xhr); },
        send: () => { if (!xhr.isAsync) { xhr.status = 200; xhr.responseText = 'loaded again'; } },
      };
      return xhr;
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(WEBUI, 'common', 'httploader.js'), 'latin1'), context);
  let done = 0;
  context.HttpLoader.preload(['/a.htm', '/b.htm', '/c.htm'], () => { done++; });
  const answer = (index, status, text) => { Object.assign(opened[index], { readyState: 4, status, responseText: text }); opened[index].onreadystatechange(); };
  answer(0, 200, 'text a');
  answer(1, 0, '');
  answer(2, 0, 'text c');
  assert.equal(done, 1);
  assert.equal(context.HttpLoader.getText('/a.htm'), 'text a');
  assert.equal(context.HttpLoader.getText('/c.htm'), 'text c', 'status 0 with a text is a file that was read');
  assert.equal(opened.length, 3);
  assert.equal(context.HttpLoader.getText('/b.htm'), 'loaded again', 'the failed text is requested again');
  assert.equal(opened.length, 4);
});

test('WebUI.start() lets only its latest call build the page', () => {
  const source = fs.readFileSync(START, 'latin1');
  const start = source.slice(source.indexOf('  start: function(rebuild)'), source.indexOf('  m_getStartRequests: function()'));
  assert.match(start, /generation\s*=\s*this\.m_startGeneration\s*=\s*\(this\.m_startGeneration \|\| 0\) \+ 1/);
  assert.match(start, /if \(generation !== self\.m_startGeneration\) \{ unblock\(\); return; \}\s*pending--/);
  assert.match(start, /\}, this\.REBUILD_TIMEOUT\);/, 'the cover does not stay for good');
  assert.match(start, /unblock\(\);\s*if \(generation === self\.m_startGeneration\) \{ self\.m_startGeneration\+\+; \}/,
    'a rebuild that is given up does not replace the page later');
  assert.match(start, /jQuery\("#body"\)\.attr\("inert", ""\)/, 'no key reaches the covered page');
  assert.match(start, /jQuery\("#body"\)\.removeAttr\("inert"\)/);
  assert.match(start, /rebuild === true\) \? jQuery\("<div>"\)/, 'the page that is replaced is covered meanwhile');
});

test('the answers of an earlier preload are not kept', () => {
  const { homematic, requests, answer } = load();
  homematic.preload([['CCU.getStickyUnreachState', {}]], () => {});
  homematic.preload([['CCU.getStickyUnreachState', {}]], () => {});
  answer(1, 'new');
  answer(0, 'old');
  assert.equal(homematic('CCU.getStickyUnreachState', {}), 'new', 'the later preload wins');

  homematic.preload([['CCU.getSerial', null]], () => {});
  homematic.forgetPreloaded();
  answer(2, 'late');
  assert.equal(homematic('CCU.getSerial'), 'sync:CCU.getSerial', 'an answer after forgetPreloaded() is not kept');
  assert.equal(requests.filter((request) => request.sync).length, 1);
});

test('each caller gets its own copy of a preloaded list', () => {
  const { homematic, answer } = load();
  homematic.preload([['Interface.listInterfaces', null]], () => {});
  answer(0, [{ name: 'BidCos-RF' }, { name: 'HmIP-RF' }]);
  const first = homematic('Interface.listInterfaces');
  first.push({ name: 'added by the caller' });
  first[0].name = 'changed by the caller';
  const second = homematic('Interface.listInterfaces');
  assert.equal(second.length, 2);
  assert.equal(second[0].name, 'BidCos-RF');
});
