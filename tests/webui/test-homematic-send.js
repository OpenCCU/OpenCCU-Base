#!/usr/bin/env node
// Tests for homematic.send() in src/webui/www_source/webui/js/homematic.js.
// It replaces the calls without a callback whose result nobody uses: the
// request no longer blocks the page, but still arrives in the order of the
// calls, also in relation to the other requests to the JSON API.
// Run with: node --test tests/webui/test-homematic-send.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js', 'homematic.js');

// Loads homematic.js with a jsonrpc() that records the requests: asynchronous
// ones are answered by answer(index, result, error), synchronous ones at once
// with the result "sync:<method>". Deferred functions run with run().
function load() {
  const requests = [];
  const deferred = [];
  const warnings = [];
  const timers = [];
  const context = {
    window: {
      setTimeout: (callback) => { timers.push(callback); return timers.length; },
      clearTimeout: (id) => { timers[id - 1] = () => {}; },
    },
    getSessionId: () => 'SID',
    console: { warn: (...args) => warnings.push(args), error: (...args) => warnings.push(args) },
    jsonrpc: (url, method, params, callback) => {
      requests.push({ method, params: { ...params }, sync: typeof callback === 'undefined', callback });
      if (typeof callback === 'undefined') { return { result: 'sync:' + method, error: null }; }
      return true;
    },
  };
  vm.createContext(context);
  // Object.toJSON() and String#evalJSON() of Prototype
  vm.runInContext('Object.toJSON = function(value) { return JSON.stringify(value); };'
    + 'String.prototype.evalJSON = function() { return JSON.parse(this); };', context);
  vm.runInContext(fs.readFileSync(SOURCE, 'latin1'), context);
  context.homematic.m_defer = (callback) => { deferred.push(callback); };
  const run = () => { while (deferred.length > 0) { deferred.shift()(); } };
  const answer = (index, result, error = null) => requests[index].callback({ result, error });
  const methods = () => requests.map((request) => (request.sync ? 'sync ' : '') + request.method);
  return { homematic: context.homematic, requests, answer, run, methods, warnings, timers, context };
}

test('requests are sent one after the other, in the order of the calls', () => {
  const { homematic, requests, answer, run, methods } = load();
  homematic.send('A.set', { value: 1 });
  homematic.send('B.set', { value: 2 });
  homematic.send('C.set');
  assert.equal(requests.length, 0, 'nothing is sent while the script runs');

  run();
  assert.deepEqual(methods(), ['A.set']);
  assert.equal(requests[0].sync, false);
  assert.deepEqual(requests[0].params, { value: 1, _session_id_: 'SID' });
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'B.set']);
  answer(1, true);
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set']);
  assert.deepEqual(requests[2].params, { _session_id_: 'SID' });
  answer(2, true);

  homematic.send('D.set');
  run();
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set', 'D.set'], 'starts again after the queue ran empty');
});

test('the parameters are taken as they are at the call', () => {
  const { homematic, requests, run } = load();
  const params = { value: 1, list: [1, 2] };
  homematic.send('A.set', params);
  params.value = 2;
  params.list.push(3);
  run();
  assert.equal(JSON.stringify(requests[0].params), '{"value":1,"list":[1,2],"_session_id_":"SID"}');
  assert.equal(Object.hasOwn(params, '_session_id_'), false, 'the object of the caller is left alone');
});

test('the optional callback gets the result and the error', () => {
  const { homematic, answer, run, warnings } = load();
  const seen = [];
  homematic.send('A.set', null, (result, error) => { seen.push([result, error]); });
  homematic.send('B.set', null, (result, error) => { seen.push([result, error]); });
  run();
  answer(0, 'done');
  answer(1, null, { code: 500, message: 'failed' });
  assert.deepEqual(seen, [['done', null], [null, { code: 500, message: 'failed' }]]);
  assert.equal(warnings.length, 1, 'a failed request is reported on the console');
  assert.match(warnings[0][0], /B\.set/);
});

test('a failed request or a throwing callback does not stop the queue', () => {
  const { homematic, answer, run, methods } = load();
  homematic.send('A.set', null, () => { throw new Error('broken callback'); });
  homematic.send('B.set');
  homematic.send('C.set');
  run();
  assert.throws(() => answer(0, true), /broken callback/);
  assert.deepEqual(methods(), ['A.set', 'B.set']);
  answer(1, null, { code: 500 });
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set']);
});

test('a synchronous request in the same script sends the waiting requests first', () => {
  const { homematic, run, methods } = load();
  homematic.send('A.set', { value: 1 });
  homematic.send('B.set');
  assert.equal(homematic('A.get'), 'sync:A.get');
  assert.deepEqual(methods(), ['sync A.set', 'sync B.set', 'sync A.get']);
  run();
  assert.deepEqual(methods(), ['sync A.set', 'sync B.set', 'sync A.get'], 'nothing is sent twice');
});

test('a synchronous request sends the requests first that wait behind a running one', () => {
  const { homematic, answer, run, methods } = load();
  homematic.send('A.set');
  homematic.send('B.set');
  run();
  assert.deepEqual(methods(), ['A.set']);
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'sync B.set', 'sync A.get']);
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'sync B.set', 'sync A.get']);
});

test('a request with a callback waits behind the requests of send()', () => {
  const { homematic, answer, run, methods } = load();
  const seen = [];
  homematic.send('A.set');
  assert.equal(homematic('A.get', { id: 1 }, (result, error) => { seen.push([result, error]); }), true);
  run();
  assert.deepEqual(methods(), ['A.set']);
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'A.get']);
  answer(1, 'value');
  assert.deepEqual(seen, [['value', null]]);

  homematic('B.get', null, () => {});
  assert.deepEqual(methods(), ['A.set', 'A.get', 'B.get'], 'sent at once when nothing waits');
});

test('a request with a callback also waits while a request of send() is running', () => {
  const { homematic, answer, run, methods } = load();
  homematic.send('A.set');
  run();
  homematic('A.get', null, () => {});
  assert.deepEqual(methods(), ['A.set']);
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'A.get']);
});

test('a synchronous request sends waiting requests with a callback asynchronously, at their place', () => {
  const { homematic, answer, run, methods } = load();
  const seen = [];
  homematic.send('A.set');
  run();
  homematic('A.poll', null, (result) => { seen.push(result); });
  homematic.send('B.set');
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'A.poll', 'sync B.set', 'sync A.get'],
    'the request with a callback is not sent synchronously and not moved behind the later write');
  answer(1, 'polled');
  assert.deepEqual(seen, ['polled']);
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'A.poll', 'sync B.set', 'sync A.get'], 'nothing is sent twice');
});

test('a synchronous request also sends waiting requests of send() with a callback asynchronously', () => {
  const { homematic, answer, run, methods, timers } = load();
  const seen = [];
  homematic.send('A.set');
  run();
  homematic.send('B.set', null, (result) => { seen.push(result); });
  homematic.whenSent((inTime) => { seen.push(inTime); });
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'B.set', 'sync A.get']);
  answer(0, true);
  assert.deepEqual(seen, [], 'B.set is not answered yet');
  timers[1]();
  assert.deepEqual(seen, [false], 'B.set has its own timeout');
  answer(1, 'late');
  assert.deepEqual(seen, [false, 'late']);
});

test('a synchronous request empties the queue also when nothing is running', () => {
  const { homematic, answer, run, methods } = load();
  homematic.send('A.set');
  homematic('A.poll', null, () => {});
  homematic('A.get');
  assert.deepEqual(methods(), ['sync A.set', 'A.poll', 'sync A.get']);
  run();
  answer(1, true);
  assert.deepEqual(methods(), ['sync A.set', 'A.poll', 'sync A.get']);
});

test('a request that is never answered does not hold up the others', () => {
  const { homematic, answer, run, methods, timers } = load();
  homematic.send('A.set');
  homematic.send('B.set');
  homematic.send('C.set');
  run();
  assert.deepEqual(methods(), ['A.set']);
  timers[0]();
  assert.deepEqual(methods(), ['A.set', 'B.set'], 'the next one is sent after the timeout');
  answer(0, true);
  assert.deepEqual(methods(), ['A.set', 'B.set'], 'the late answer does not start a second request');
  answer(1, true);
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set']);
});

test('whenSent() calls back when the requests made so far are answered', () => {
  const { homematic, answer, run, methods } = load();
  const seen = [];
  homematic.whenSent(() => { seen.push('idle'); });
  assert.deepEqual(seen, ['idle'], 'at once when nothing waits');

  homematic.send('A.set');
  homematic.send('B.set');
  homematic.whenSent(() => { seen.push('after B'); });
  homematic.send('C.set');
  run();
  answer(0, true);
  assert.deepEqual(seen, ['idle']);
  answer(1, true);
  assert.deepEqual(seen, ['idle', 'after B']);
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set'], 'the queue goes on behind it');
  answer(2, true);

  homematic.send('D.set');
  homematic.whenSent(() => { seen.push('after D'); });
  homematic('D.get');
  assert.deepEqual(seen, ['idle', 'after B', 'after D'], 'a synchronous request sends D first and calls back in order');
  assert.deepEqual(methods().slice(3), ['sync D.set', 'sync D.get']);
});

test('whenSent() waits for the requests on their way when a synchronous request empties the queue', () => {
  const { homematic, answer, run, methods } = load();
  const seen = [];
  homematic.send('A.set');
  run();
  homematic('A.poll', null, () => {});
  homematic.send('B.set');
  homematic.whenSent(() => { seen.push('sent'); });
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'A.poll', 'sync B.set', 'sync A.get']);
  assert.deepEqual(seen, [], 'A.set and A.poll are not answered yet');
  answer(0, true);
  assert.deepEqual(seen, [], 'A.poll is not answered yet');
  answer(1, true);
  assert.deepEqual(seen, ['sent']);
  homematic.whenSent(() => { seen.push('idle'); });
  assert.deepEqual(seen, ['sent', 'idle']);
});

test('whenSent() tells whether the requests were answered in time', () => {
  const { homematic, answer, run, timers, warnings } = load();
  const seen = [];
  homematic.send('A.set');
  homematic.whenSent((inTime) => { seen.push(inTime); });
  run();
  answer(0, true);
  assert.deepEqual(seen, [true]);

  homematic.send('B.set');
  homematic.whenSent((inTime) => { seen.push(inTime); });
  run();
  timers[1]();
  assert.deepEqual(seen, [true, false], 'called after the timeout, but told so');
  assert.match(warnings[0][0], /B\.set was not answered in time/);
  answer(1, true);
  assert.deepEqual(seen, [true, false], 'the late answer does not call it again');
  homematic.whenSent((inTime) => { seen.push(inTime); });
  assert.deepEqual(seen, [true, false, true], 'at once and true when nothing waits');
});

test('whenSent() does not wait for requests made after it when a synchronous request empties the queue', () => {
  const { homematic, answer, run, methods, timers } = load();
  const seen = [];
  const barrier = (name) => homematic.whenSent((inTime) => { seen.push([name, inTime]); });
  homematic.send('A.set', null, () => {});
  run();
  homematic.send('B.set', null, () => {});
  barrier('after B');
  homematic.send('C.set', null, () => {});
  barrier('after C');
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'B.set', 'C.set', 'sync A.get']);
  timers[2](); // C.set is not answered in time
  assert.deepEqual(seen, [], 'A.set and B.set are not answered yet');
  answer(0, true);
  assert.deepEqual(seen, [], 'B.set is not answered yet');
  answer(1, true);
  assert.deepEqual(seen, [['after B', true], ['after C', false]]);

  homematic.send('D.set', null, () => {});
  run();
  barrier('after D');
  homematic.send('E.set', null, () => {});
  barrier('after E');
  homematic('A.get');
  answer(4, true);
  assert.deepEqual(seen.slice(2), [['after D', true]], 'does not wait for E.set');
  answer(5, true);
  assert.deepEqual(seen.slice(3), [['after E', true]]);
});

test('a request with a callback sent by a synchronous request does not hold up the queue for good', () => {
  const { homematic, answer, run, methods, timers } = load();
  const seen = [];
  homematic.send('A.set');
  run();
  homematic('A.poll', null, () => {});
  homematic.whenSent((inTime) => { seen.push(inTime); });
  homematic.send('B.set');
  homematic('A.get');
  assert.deepEqual(methods(), ['A.set', 'A.poll', 'sync B.set', 'sync A.get']);
  answer(0, true);
  assert.deepEqual(seen, [], 'A.poll is neither answered nor timed out');
  homematic.send('C.set');
  run();
  assert.deepEqual(methods().length, 4, 'C.set waits behind the function of whenSent()');
  timers[1]();
  assert.deepEqual(seen, [false]);
  assert.deepEqual(methods().slice(4), ['C.set'], 'the queue goes on');
  answer(1, true);
  assert.equal(homematic.m_sendPending.length, 0, 'the late answer is not counted twice');
});

test('the waiting requests are sent when the page is left', () => {
  const { homematic, run, methods, context } = load();
  const sent = [];
  // fetch() of the browser, called by the handler of "pagehide"
  context.fetch = (url, options) => { sent.push({ url, options }); return Promise.reject(new Error('the page is gone')); };
  homematic.send('A.set', { value: 1 });
  run();
  homematic.send('B.set', { value: 2 });
  homematic('A.poll', null, () => {});
  homematic.whenSent(() => { throw new Error('not called for a page that is gone'); });
  homematic.send('C.set');
  homematic.m_sendOnLeave();
  assert.deepEqual(methods(), ['A.set'], 'nothing goes through the blocking transport');
  assert.deepEqual(sent.map((request) => JSON.parse(request.options.body).method), ['B.set', 'A.poll', 'C.set'],
    'also a request with a callback, which may write');
  assert.equal(sent[0].url, '/api/homematic.cgi');
  assert.equal(sent[0].options.keepalive, true);
  assert.deepEqual(JSON.parse(sent[0].options.body).params, { value: 2, _session_id_: 'SID' });
  homematic.m_sendOnLeave();
  assert.equal(sent.length, 3, 'nothing is sent twice');
});

test('the callers of the WebUI use send() only where the result is not used', () => {
  const { scanText } = require('./sync-xhr/scan.js');
  assert.equal(scanText('homematic.send("A.set", {value: 1});').homematic, 0, 'not counted as synchronous');
  assert.equal(scanText('homematic("A.set", {value: 1});').homematic, 1);
});
