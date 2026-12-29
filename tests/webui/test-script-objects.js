#!/usr/bin/env node
// Tests for the names of the objects of the CCU in the script dialogs,
// src/webui/www_source/ise/js/iseScriptObjects.js: when they are requested,
// what the script editor suggests, and findReGaObjectString() and
// toReGaString() of scripts/codemirror6/rega-lint.mjs, which find where a
// script names an object and write a name there.
// Run with: node --test tests/webui/test-script-objects.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const SOURCE = fs.readFileSync(
  path.join(ROOT, 'src', 'webui', 'www_source', 'ise', 'js', 'iseScriptObjects.js'), 'latin1');

let findReGaObjectString;
let toReGaString;
test.before(async () => {
  ({ findReGaObjectString, toReGaString } =
    await import(path.join(ROOT, 'scripts', 'codemirror6', 'rega-lint.mjs')));
});

// "|" is the cursor
function at(script) {
  const pos = script.indexOf('|');
  const found = findReGaObjectString(script.replace('|', ''), pos);
  return found && [found.list, found.channel && [found.channel.list, found.channel.name], found.delimiter];
}

function setUp() {
  const requests = [];
  const timers = new Map();
  let lastTimer = 0;
  const context = {
    unescape,
    window: {
      setTimeout: (callback, time) => { timers.set(++lastTimer, { callback, time }); return lastTimer; },
      clearTimeout: (id) => timers.delete(id),
    },
    translateKey: (key) => key,
    homematic: (method, params, callback) => requests.push({ script: params.script, callback }),
  };
  let now = 1000000;
  context.Date = class { getTime() { return now; } };
  vm.runInNewContext(SOURCE + '\nthis.objects = iseScriptObjects;', context);
  return { objects: context.objects, requests, timers, wait: (time) => { now += time; } };
}

const REPLY = ['V\t1\tT%FCr', 'V\t2\tdoppelt', 'C\t3\tLicht\tABC%3A1', 'C\t4\tdoppelt\tABC%3A2', 'D\t5\tGer%E4t\tABC'].join('\r\n');

test('the argument of GetObject(), Get() and DPByHssDP() is found while it is typed', () => {
  assert.deepEqual(at('dom.GetObject("|'), ['', null, '"']);
  assert.deepEqual(at('dom.GetObject("Li|cht").State();'), ['', null, '"']);
  assert.deepEqual(at("dom.GetObject(ID_CHANNELS).Get( 'a|');"), ['ID_CHANNELS', null, "'"]);
  assert.deepEqual(at('object k = dom.GetObject("K");\nk.DPByHssDP(^S|'), ['', ['', 'K'], '^']);
  assert.deepEqual(at('dom.GetObject(ID_CHANNELS).Get("K").DPByHssDP("|")'), ['', ['ID_CHANNELS', 'K'], '"']);
});

test('no other string and no comment names an object', () => {
  for (const script of ['WriteLine("a|")', '! dom.GetObject("a|', 'dom.GetObject("A" # "b|")',
    'dom.GetObject("A")|', 'x.DPByHssDP("|")', 'foo.GetObject("|")', 'dom.GetObject("""a|', '|']) {
    assert.equal(at(script), null, script);
  }
});

test('a name is escaped for its string', () => {
  assert.equal(toReGaString('a"b\\c\'d', '"'), 'a\\"b\\\\c\'d');
  assert.equal(toReGaString("a'b", "'"), "a\\'b");
  assert.equal(toReGaString('a"\\b', '^'), 'a"\\b');
  assert.equal(toReGaString('a^b', '^'), null);
});

test('the names are requested once for all callers', () => {
  const { objects, requests } = setUp();
  const results = [];
  objects.load((list) => results.push(list.length));
  objects.load((list) => results.push(list.length));
  assert.equal(requests.length, 1);
  requests[0].callback(REPLY, null);
  objects.load((list) => results.push(list.length));
  assert.deepEqual(results, [5, 5, 5]);
  assert.equal(requests.length, 1);
});

test('names requested before forget() are not kept', () => {
  const { objects, requests } = setUp();
  objects.load(() => {});
  objects.forget();
  let names = null;
  objects.load((list) => { names = list.map((object) => object.name); });
  assert.equal(requests.length, 2);
  requests[1].callback('V\t1\tnew', null);
  requests[0].callback('V\t1\told', null);
  objects.load((list) => { names = list.map((object) => object.name); });
  assert.deepEqual([...names], ['new']);
  assert.equal(requests.length, 2);
});

test('a failed request is not repeated with every key', () => {
  const { objects, requests, wait } = setUp();
  objects.load((list) => assert.equal(list, null));
  requests[0].callback(null, { code: 1 });
  objects.load((list) => assert.equal(list, null));
  assert.equal(requests.length, 1);
  wait(objects.RETRY_PAUSE);
  objects.load(() => {});
  assert.equal(requests.length, 2);
});

test('an ambiguous name is written as ID, but only for dom.GetObject()', () => {
  const { objects, requests } = setUp();
  let names;
  objects.loadNames('', (list) => { names = list; });
  requests[0].callback(REPLY, null);
  assert.deepEqual([...names].map((n) => [n.name, n.insert]),
    [['doppelt', '2'], ['doppelt', '4'], ['Ger\xe4t', null], ['Licht', null], ['T\xfcr', null]]);
  objects.loadNames('ID_CHANNELS', (list) => { names = list; });
  assert.deepEqual([...names].map((n) => [n.name, n.insert]), [['doppelt', null], ['Licht', null]]);
  objects.loadNames('ID_SERVICES', (list) => { names = list; });
  assert.equal(names, null);
});

const REPLY_MORE = ['P\t6\tNachts', 'R\t7\t%24%7BroomKitchen%7D', 'F\t8\tdoppelt'].join('\r\n');

test('programs, rooms and functions, preset names with their translation as hint', () => {
  const { objects, requests } = setUp();
  const found = {};
  for (const list of ['ID_PROGRAMS', 'ID_ROOMS', 'ID_FUNCTIONS']) {
    objects.loadNames(list, (names) => { found[list] = [...names].map((n) => [n.name, n.detail]); });
  }
  requests[0].callback(REPLY + '\r\n' + REPLY_MORE, null);
  assert.deepEqual(found, {
    ID_PROGRAMS: [['Nachts', 'lblProgram']],
    ID_ROOMS: [['${roomKitchen}', 'thRoom roomKitchen']],
    ID_FUNCTIONS: [['doppelt', 'thFunc']],
  });
  assert.equal(requests.length, 1);
});

test('programs, rooms and functions come after the other objects for dom.GetObject()', () => {
  const { objects, requests } = setUp();
  let names;
  objects.loadNames('', (list) => { names = [...list].map((n) => n.name); });
  requests[0].callback(REPLY + '\r\n' + REPLY_MORE, null);
  assert.deepEqual(names.slice(-3), ['${roomKitchen}', 'doppelt', 'Nachts']);
  assert.ok(names.indexOf('Licht') < names.length - 3);
});

test('the kind of an object by its name or ID, null if it is not certain', () => {
  const { objects, requests } = setUp();
  const found = [];
  const add = (kind) => found.push(kind);
  objects.loadKind('HmIP-RF.ABC:1.STATE', add);
  assert.equal(requests.length, 0);
  objects.loadKind('Licht', add);
  requests[0].callback(REPLY + '\r\n' + REPLY_MORE, null);
  for (const name of ['5', 'T\xfcr', 'Nachts', 'doppelt', 'unknown']) { objects.loadKind(name, add); }
  assert.deepEqual(found, ['datapoint', 'channel', 'device', 'variable', 'program', null, null]);
  // the types are the ones of the description of the language
  const language = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'codemirror6', 'rega-language.json'), 'utf8'));
  for (const type of [...Object.values(objects.LANGUAGE_TYPES), objects.DATAPOINT_LANGUAGE_TYPE]) {
    assert.ok(type in language.methods, type);
  }
  for (const [list, kind] of Object.entries(objects.KIND_OF_LIST)) {
    assert.equal(language.lists[list], objects.LANGUAGE_TYPES[kind]);
  }
});

test('all data points by their full name, with the name of their channel, requested once', () => {
  const { objects, requests } = setUp();
  const found = [];
  const add = (list) => found.push(list && [...list].map((n) => [n.name, n.detail]));
  objects.loadNames('ID_DATAPOINTS', add);
  objects.loadNames('ID_DATAPOINTS', add);
  requests[0].callback(REPLY.replace(/(Licht\t)[^\r\n]*/, '$1ABC%3A1'), null);
  assert.equal(requests.length, 2);
  requests[1].callback('EMail%09HmIP-RF.ABC%3A1.STATE%09CUxD.CUX9001001%3A2.X%09SV%09a.b', null);
  objects.loadNames('ID_DATAPOINTS', add);
  const names = [['HmIP-RF.ABC:1.STATE', 'Licht'], ['CUxD.CUX9001001:2.X', '']];
  assert.deepEqual(found, [names, names, names]);
  assert.equal(requests.length, 2);
});

test('the data points of a channel by its name or ID, requested once', () => {
  const { objects, requests } = setUp();
  const found = [];
  const add = (list) => found.push(list && [...list].map((n) => n.name).join());
  objects.loadDatapoints({ list: '', name: 'Licht' }, add);
  requests[0].callback(REPLY, null);
  assert.ok(requests[1].script.includes('dom.GetObject(3);'));
  requests[1].callback('31\tSTATE\r\n32\tLEVEL\r\n33\t', null);
  objects.loadDatapoints({ list: '', name: '3' }, add);
  objects.loadDatapoints({ list: '', name: 'unknown' }, add);
  assert.deepEqual(found, ['STATE,LEVEL', 'STATE,LEVEL', null]);
  assert.equal(requests.length, 2);
});

test('a request that is never answered fails for all callers and can be repeated', () => {
  const { objects, requests, timers } = setUp();
  const results = [];
  const expire = () => {
    assert.deepEqual([...timers.values()].map((timer) => timer.time), [objects.REQUEST_TIMEOUT]);
    [...timers].forEach(([id, timer]) => { timers.delete(id); timer.callback(); });
  };
  objects.loadChannel('3', (list) => results.push(list));
  objects.loadChannel('3', (list) => results.push(list));
  assert.equal(requests.length, 1);
  expire();
  assert.deepEqual(results, [null, null]);
  requests[0].callback('31\tLATE', null);
  assert.equal(results.length, 2);
  objects.loadChannel('3', (list) => results.push([...list].map((item) => item.name).join()));
  requests[1].callback('31\tSTATE', null);
  assert.equal(results[2], 'STATE');
  assert.equal(timers.size, 0);

  objects.load((list) => results.push(list));
  expire();
  assert.equal(results[3], null);
});

test('the data points are read again with the names when these are too old', () => {
  const { objects, requests, wait } = setUp();
  let names;
  const load = () => objects.loadNames('ID_DATAPOINTS', (list) => { names = [...list].map((n) => n.name); });
  load();
  requests[0].callback(REPLY, null);
  requests[1].callback('A.B%3A1.C', null);
  load();
  assert.equal(requests.length, 2);
  wait(objects.MAX_AGE);
  load();
  requests[2].callback(REPLY, null);
  requests[3].callback('A.B%3A1.D', null);
  assert.deepEqual(names, ['A.B:1.D']);
});
