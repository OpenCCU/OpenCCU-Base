#!/usr/bin/env node
// Tests for the requests of the live log of the script dialogs,
// src/webui/www_source/ise/js/iseScriptLiveLog.js: replies in another order
// than expected, lost clients, failed and unanswered requests. The class runs
// with Prototype against a simulated CCU whose replies the tests release.
// Run with: node --test tests/webui/test-script-live-log-requests.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const ISE = path.join(ROOT, 'src', 'webui', 'www_source', 'ise', 'js');
const read = (...names) => fs.readFileSync(path.join(...names), 'latin1');
const SOURCE = read(ISE, 'rega.js') + read(ISE, 'iseScriptObjects.js') + read(ISE, 'iseScriptOutput.js') +
  read(ISE, 'iseScriptLiveLog.js') +
  '\nthis.LiveLog = iseScriptLiveLog;';

// The part of the DOM the class uses.
class Node {
  constructor(tagName, text) {
    Object.assign(this, { tagName, childNodes: [], style: {}, m_text: text || '', className: '', moves: 0 });
  }
  get firstChild() { return this.childNodes[0] || null; }
  get textContent() { return this.m_text + this.childNodes.map((child) => child.textContent).join(''); }
  set textContent(text) { this.childNodes = []; this.m_text = text; }
  remove() {
    if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter((child) => child !== this); }
    this.parentNode = null;
  }
  insertBefore(child, before) {
    child.remove();
    const index = this.childNodes.indexOf(before);
    this.childNodes.splice(index < 0 ? this.childNodes.length : index, 0, child);
    child.parentNode = this;
    child.moves++;
    return child;
  }
  appendChild(child) { return this.insertBefore(child, null); }
  setAttribute() {}
  focus() {}
  scrollIntoView() {}
}

function klass(methods) {
  const result = function (...args) { this.initialize(...args); };
  Object.assign(result.prototype, methods);
  return result;
}

// Prototype replaces filter(): its function gets no array
function setUp(script, options, storage = {}) {
  const requests = [];
  const timers = new Map();
  let lastTimer = 0;
  let generation = 1;
  const send = (method, params, callback) => requests.push({ method, params, callback });
  const homematic = (method, params, callback) => send(method, params, callback);
  homematic.URL = '';
  homematic.send = homematic;
  const editor = { script, changeGeneration: () => generation, getValue: () => editor.script,
    edit(text) { editor.script = text; generation++; } };
  const context = {
    Class: { create: klass },
    Element: { remove: (node) => node.remove(), addClassName() {}, removeClassName() {} },
    jQuery: () => ({ hasClass: () => false }),
    HMScriptExecutor: {
      loadPixels: (key) => (key in storage ? storage[key] : null),
      savePixels: (key, value) => { storage[key] = value; },
    },
    document: { hidden: false, documentElement: { contains: () => !ccu.isClosed }, addEventListener() {}, removeEventListener() {},
      createElement: (tagName) => new Node(tagName), createTextNode: (text) => new Node('', text) },
    window: {
      setTimeout: (callback, time) => { timers.set(++lastTimer, { callback, time }); return lastTimer; },
      clearTimeout: (id) => timers.delete(id), setInterval: () => 0, clearInterval() {},
    },
    unescape,
    translateKey: (key) => key,
    translateString: (text) => text,
    getSessionId: () => '@1@',
    homematic,
    jsonrpc: (url, method, params, callback) => send(method, params, callback),
    // the objects of a test script are its lines
    CCUCodeMirror6: { findReGaObjects: (text) => text.split('\n').filter(Boolean).map((name) => ({ list: '', name, dp: '' })) },
  };
  vm.createContext(context);
  vm.runInContext(`Object.assign(Array.prototype, {
      uniq() { return [...new Set(this)]; },
      without(...values) { return this.filter((item) => !values.includes(item)); },
      pluck(name) { return this.map((item) => item[name]); } });`, context);
  vm.runInContext(SOURCE, context);
  const log = new context.LiveLog(editor, { getContentWidth: () => 800, editorMinWidth: 200, onLayout() {}, ...options });
  const array = (text) => vm.runInContext('(' + text + ')', context);
  const ccu = {
    log, editor, requests, timers, LiveLog: context.LiveLog,
    methods: () => requests.map((request) => request.method),
    take(method) {
      const index = requests.findIndex((request) => request.method === method);
      assert.ok(index >= 0, method + ' expected, there is: ' + ccu.methods());
      return requests.splice(index, 1)[0];
    },
    // the ID of an object is 100 and the number in its name
    resolve() {
      const request = ccu.take('ReGa.runScript');
      const names = [...request.params.script.matchAll(/^o = dom\.GetObject\("([^"]*)"\);$/gm)].map((match) => match[1]);
      request.callback(names.map((name, i) =>
        [i, '10' + name.slice(1), name, '', 4, 0, '', '', '', '', 'true', 'false'].join('\t')).join('\r\n'), null);
    },
    subscribe(client) { ccu.take('ValueChange.subscribe').callback({ client }, null); },
    values(...lines) {
      ccu.take('ReGa.runScript').callback(['2026-12-22', ...lines.map((line) => line.join('\t'))].join('\r\n'), null);
    },
    poll(changes, lost) {
      ccu.take('ValueChange.poll').callback({ error: null, result: array(JSON.stringify({ changes, lost: lost || 0 })) });
    },
    fail(code) { ccu.take('ValueChange.poll').callback({ result: null, error: { code } }); },
    run(time) {
      const entry = [...timers].find(([, timer]) => timer.time === time);
      assert.ok(entry, 'timer of ' + time + ' ms');
      timers.delete(entry[0]);
      entry[1].callback();
    },
    history: (id) => [...log.m_getEntry(id).history].map((item) => item.value),
    start() {
      log.setShown(true);
      log.m_checkbox.checked = true;
      log.m_applyState();
    },
  };
  return ccu;
}

const T1 = '2026-12-22 08:00:01';
const T2 = '2026-12-22 08:00:02';
const change = (id, time, value) => ({ id, time, value });

test('values are read once although the client has them too', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '3.000000']);
  assert.deepEqual(ccu.history('101'), ['3']);
  ccu.poll([change('101', T1, 2), change('101', T1, 3), change('101', T1, 3.5), change('101', T2, 3.5)]);
  assert.deepEqual(ccu.history('101'), ['3.5', '3.5', '3']);
});

test('a change that arrives before the reply with the first value stays the newest', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.editor.edit('V1\nV2');
  ccu.log.m_readScript();
  ccu.resolve();
  // V2 is subscribed by the script whose reply comes last
  ccu.poll([change('102', T2, 5)]);
  ccu.values(['102', T1, '4']);
  assert.deepEqual(ccu.history('102'), ['5', '4']);
});

test('an edit during a request keeps the entries and their values', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.poll([change('101', T2, 2)]);
  const element = ccu.log.m_getEntry('101').element;
  ccu.editor.edit('V1\nV2');
  ccu.log.m_readScript();
  // the end of an execution discards the known objects while V2 is searched
  ccu.log.onScriptBusy(false);
  ccu.resolve();
  assert.equal(ccu.log.m_getEntry('101') && ccu.log.m_getEntry('101').element, element);
  assert.deepEqual(ccu.history('101'), ['2', '1']);
});

test('a client which is always unknown does not lead to endless subscriptions', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.fail(404);
  ccu.subscribe('8');
  ccu.values(['101', T1, '1']);
  assert.deepEqual(ccu.history('101'), ['1']);
  ccu.fail(404);
  assert.equal(ccu.log.m_isOn, false);
  assert.deepEqual(ccu.methods().filter((method) => method === 'ValueChange.subscribe'), []);
  assert.equal(ccu.log.m_status.textContent, 'dialogScriptLiveLogError');
});

test('a client lost after a working poll is subscribed again', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  for (const client of ['7', '8', '9']) {
    ccu.subscribe(client);
    ccu.values(['101', T1, '1']);
    ccu.poll([]);
    ccu.run(ccu.LiveLog.POLL_PAUSE);
    ccu.fail(404);
  }
  assert.equal(ccu.log.m_isOn, true);
});

test('a poll that is never answered ends the live log', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  const request = ccu.requests.find((r) => r.method === 'ValueChange.poll');
  ccu.run(ccu.LiveLog.REQUEST_TIMEOUT);
  assert.equal(ccu.log.m_isOn, false);
  request.callback({ error: null, result: { changes: [change('101', T2, 9)], lost: 0 } });
  assert.deepEqual(ccu.history('101'), ['1']);
});

test('a change without a time is shown and polling goes on', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.poll([{ id: '101', value: 2 }]);
  assert.deepEqual(ccu.history('101'), ['2', '1']);
  ccu.run(ccu.LiveLog.POLL_PAUSE);
  ccu.take('ValueChange.poll');
});

test('a subscription that is answered after switching off is removed', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.log.setShown(false);
  ccu.subscribe('7');
  assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '7');
  assert.deepEqual(ccu.methods(), []);
});

test('a client is not removed while its poll waits, but when that is answered', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.log.setShown(false);
  assert.deepEqual(ccu.methods(), ['ValueChange.poll']);
  ccu.poll([change('101', T2, 2)]);
  assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '7');
  assert.deepEqual(ccu.history('101'), ['1']);
  // during the pause no poll waits
  ccu.start();
  ccu.resolve();
  ccu.subscribe('8');
  ccu.values(['101', T1, '1']);
  ccu.poll([]);
  ccu.log.dispose();
  assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '8');
});

test('after an execution the next poll starts at once, also if one was on its way', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.log.onScriptBusy(false);
  ccu.poll([change('101', T2, 2)]);
  ccu.run(0);
  ccu.poll([change('101', T2, 3)]);
  assert.deepEqual(ccu.history('101'), ['3', '2', '1']);
  ccu.run(ccu.LiveLog.POLL_PAUSE);
});

test('the newest value is the last line', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.poll([change('101', T2, 2)]);
  const lines = ccu.log.m_getEntry('101').values.childNodes.map((line) => line.textContent);
  assert.deepEqual(lines, ['08:00:011', '08:00:022', '\u00A0']);
});

test('after lost changes the values are read again', () => {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1']);
  ccu.poll([change('101', T2, 2)], 5);
  ccu.values(['101', T2, '8']);
  assert.deepEqual(ccu.history('101'), ['8', '2', '1']);
});

test('entries are not moved in the list without need, their scroll position would get lost', () => {
  const ccu = setUp('V1\nV2');
  ccu.start();
  ccu.resolve();
  const moves = () => ccu.log.m_entries.map((entry) => entry.element.moves).join();
  const before = moves();
  ccu.log.m_updateEntries();
  assert.equal(moves(), before);
});

test('the reply for an added name keeps what was typed meanwhile', () => {
  const ccu = setUp('');
  ccu.start();
  ccu.log.m_search.value = 'V1';
  ccu.log.m_addByName('V1');
  ccu.log.m_search.value = 'other';
  ccu.resolve();
  assert.equal(ccu.log.m_search.value, 'other');
  assert.deepEqual([...ccu.log.m_manualIds], ['101']);
});

test('the date is added to older values after midnight', () => {
  const ccu = setUp('V1\nV2');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '1'], ['102', T1, '1']);
  ccu.poll([change('102', '2026-12-23 00:00:01', 2)]);
  assert.ok(ccu.log.m_getEntry('101').values.textContent.includes('22.12. 08:00:01'));
});

test('the placeholders of a program script are set like by its execution', () => {
  const vars = { val: '', ths: '', src: '' };
  const ccu = setUp('$src$\n$val$', { getVars: () => vars });
  ccu.start();
  assert.deepEqual(ccu.log.m_scriptObjects.map((object) => object.name), ['$src$', '$val$']);
  // the script is not edited, read at the second check
  Object.assign(vars, { src: 'V1', val: '$src$' });
  ccu.log.m_checkEditor();
  ccu.log.m_checkEditor();
  assert.deepEqual(ccu.log.m_scriptObjects.map((object) => object.name), ['V1', 'V1']);
});

test('the live log ends when its dialog is gone, also during an execution', () => {
  for (const event of [(log) => log.m_checkEditor(), (log) => log.onScriptBusy(false)]) {
    const ccu = setUp('V1', { getVars: () => { assert.ok(!ccu.isClosed); return {}; } });
    ccu.start();
    ccu.resolve();
    ccu.subscribe('7');
    ccu.values(['101', T1, '1']);
    ccu.isClosed = true;
    event(ccu.log);
    assert.equal(ccu.log.m_isOn, false);
    ccu.poll([]);
    assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '7');
    assert.deepEqual(ccu.methods(), []);
  }
});

test('the side bar is shown or hidden as last time, but always switched off', () => {
  const storage = {};
  let ccu = setUp('V1', {}, storage);
  assert.equal(ccu.log.isShown(), false);
  // the button that shows it is beside the script, the one that hides it in the side bar
  ccu.log.getShowButton().onclick();
  assert.equal(ccu.log.getShowButton().style.display, 'none');
  ccu = setUp('V1', {}, storage);
  assert.equal(ccu.log.isShown(), true);
  assert.equal(ccu.log.m_isOn, false);
  assert.deepEqual(ccu.methods(), []);
  ccu.log.getElement().childNodes[0].childNodes[2].onclick();
  assert.equal(ccu.log.getShowButton().style.display, '');
  assert.equal(setUp('V1', {}, storage).log.isShown(), false);
});

// a live log of V1 with its first value 3
function startWithValue() {
  const ccu = setUp('V1');
  ccu.start();
  ccu.resolve();
  ccu.subscribe('7');
  ccu.values(['101', T1, '3']);
  return ccu;
}

test('the same value written twice in the second of the first one is kept', () => {
  const ccu = startWithValue();
  ccu.poll([change('101', T1, 3), change('101', T1, 3)]);
  assert.deepEqual(ccu.history('101'), ['3', '3']);
});

test('the first value stays behind the older changes and is not repeated', () => {
  const ccu = startWithValue();
  ccu.poll([change('101', '2026-12-22 08:00:00', 1)]);
  assert.deepEqual(ccu.history('101'), ['3', '1']);
  ccu.run(ccu.LiveLog.POLL_PAUSE);
  ccu.poll([change('101', T1, 3), change('101', T2, 4)]);
  assert.deepEqual(ccu.history('101'), ['4', '3', '1']);
});

test('each request before the first poll ends the live log if it is not answered', () => {
  const steps = [(ccu) => ccu.resolve(), (ccu) => ccu.subscribe('7')];
  for (let count = 0; count <= steps.length; count++) {
    const ccu = setUp('V1');
    ccu.start();
    steps.slice(0, count).forEach((step) => step(ccu));
    ccu.run(ccu.LiveLog.REQUEST_TIMEOUT);
    assert.equal(ccu.log.m_isOn, false);
    assert.equal(ccu.log.m_status.textContent, 'dialogScriptLiveLogError');
    if (count === 1) {
      ccu.subscribe('8'); // answered too late
      assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '8');
    }
    // no timer of an answered request is left
    assert.ok(![...ccu.timers.values()].some((timer) => timer.time === ccu.LiveLog.REQUEST_TIMEOUT));
  }
});

test('an object created by the execution is found, also if it was searched for before', () => {
  const ccu = setUp('V1');
  ccu.start();
  const early = ccu.take('ReGa.runScript');
  ccu.log.onScriptBusy(false);
  early.callback('', null); // it did not exist yet
  ccu.resolve();
  assert.ok(ccu.log.m_getEntry('101'));
});

test('the client is released with the last entry and a new one is used for the next', () => {
  const ccu = startWithValue();
  ccu.editor.edit('');
  ccu.log.m_readScript();
  assert.equal(ccu.log.m_client, null);
  // not while its poll waits
  assert.deepEqual(ccu.methods(), ['ValueChange.poll']);
  const old = ccu.take('ValueChange.poll');
  ccu.editor.edit('V2');
  ccu.log.m_readScript();
  ccu.resolve();
  ccu.subscribe('8');
  ccu.values(['102', T1, '5']);
  old.callback({ error: null, result: { changes: [], lost: 0 } });
  assert.equal(ccu.take('ValueChange.unsubscribe').params.client, '7');
  assert.equal(ccu.take('ValueChange.poll').params.client, '8');
  assert.deepEqual(ccu.methods(), []);
  assert.equal(ccu.log.m_isOn, true);
});

test('the variables of the last execution are shown without a request, also while the live log is off', () => {
  const ccu = setUp('');
  const { log } = ccu;
  assert.equal(log.m_variablesStatus.textContent, 'dialogScriptVariablesNotExecuted');
  log.showVariables([{ name: 'text', value: '<b>${lblError}</b>' }, { name: 'empty', value: '' }]);
  assert.match(log.m_variablesTime.textContent, /^\d\d:\d\d:\d\d$/);
  assert.equal(log.m_variablesStatus.textContent, '');
  const lines = () => log.m_variablesList.childNodes.map((line) => line.childNodes.map((node) => node.textContent));
  assert.deepEqual(lines(), [['text =', '<b>${lblError}</b>'], ['empty =', '']]);
  assert.equal(log.m_variablesList.childNodes[0].title, 'text\n<b>${lblError}</b>');
  log.showVariables([]);
  assert.deepEqual(lines(), []);
  assert.equal(log.m_variablesList.style.display, 'none');
  assert.equal(log.m_variablesStatus.textContent, 'dialogScriptVariablesNone');
  assert.deepEqual(ccu.requests, []);
});

test('the copied text has the values like the side bar and the variables below them', () => {
  const { log, LiveLog } = setUp('');
  assert.equal(log.getText(), '');
  log.m_today = '2026-12-29';
  const infos = log.m_infos = {
    5: { id: '5', name: 'BidCos-RF.X:1.STATE', channel: 'Fenster B\u00fcro', valueType: 2, valueNames: ['', ''] },
    6: { id: '6', name: 'text', isVariable: true, valueType: 20 }
  };
  const long = 'x'.repeat(500);
  const items = [{ time: '2026-12-29 10:00:02', value: 'true' }, { time: '2026-12-28 10:00:01', value: 'false' }];
  log.m_entries = [{ id: '5', history: items }, { id: '6', history: [{ time: '2026-12-29 10:00:03', value: long }] },
    { id: '5', history: [] }];
  log.showVariables([{ name: 'a', value: '1' }, { name: 'empty', value: '' }]);
  const parts = log.getText().split('\n\n');
  assert.equal(parts.length, 3);
  // the newest value is the last line
  assert.deepEqual(parts[0].split('\n'), ['Fenster B\u00fcro STATE', ...[items[1], items[0]].map((item) =>
    LiveLog.formatTime(item.time, log.m_today) + ' ' + LiveLog.formatValue(infos[5], item.value))]);
  assert.ok(parts[1].endsWith(long));
  assert.match(parts[2], /^dialogScriptVariables \d\d:\d\d:\d\d\na = 1\nempty = $/);
});

test('the entries are copied in the order of the side bar, also after the script was changed', () => {
  const { log } = setUp('');
  const element = () => ({ remove() {} });
  const entries = ['1', '2'].map((id) => ({ id, element: element(), removeButton: { style: {} }, history: [] }));
  log.m_entries = entries.slice();
  // (the arrays of the class have the methods of Prototype)
  log.m_scriptObjects = log.m_manualIds.slice();
  log.m_manualIds.push('2', '1');
  log.m_list = { childNodes: [], insertBefore(node) { this.childNodes.push(node); } };
  log.m_subscribe = () => {};
  log.m_readValues = () => {};
  log.m_updateEntries();
  assert.deepEqual([...log.m_entries].map((entry) => entry.id), ['2', '1']);
  assert.deepEqual(log.m_list.childNodes, [entries[1].element, entries[0].element]);
});
