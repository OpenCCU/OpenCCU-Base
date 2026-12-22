#!/usr/bin/env node
// Tests for the live log of the script dialogs,
// src/webui/www_source/ise/js/iseScriptLiveLog.js: the ReGa scripts it sends,
// how it reads their answers and shows values, and findReGaObjects() of
// scripts/codemirror6/rega-lint.mjs, which finds the objects of a script.
// Run with: node --test tests/webui/test-script-live-log.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const ISE = path.join(ROOT, 'src', 'webui', 'www_source', 'ise', 'js');

const context = {
  Class: { create: () => function () {} },
  translateString: (text) => text,
};
vm.runInNewContext(fs.readFileSync(path.join(ISE, 'rega.js'), 'latin1') +
  fs.readFileSync(path.join(ISE, 'iseScriptObjects.js'), 'latin1') +
  fs.readFileSync(path.join(ISE, 'iseScriptLiveLog.js'), 'latin1') + '\nthis.LiveLog = iseScriptLiveLog;', context);
const LiveLog = context.LiveLog;

let findReGaObjects;
test.before(async () => {
  ({ findReGaObjects } = await import(path.join(ROOT, 'scripts', 'codemirror6', 'rega-lint.mjs')));
});

const objects = (script) => findReGaObjects(script).map((o) => [o.list, o.name, o.dp].join('|'));

test('objects by name, ID, list and channel parameter', () => {
  assert.deepEqual(objects('dom.GetObject("A").State(1); var x = dom.GetObject(1234).Value();'), ['|A|', '|1234|']);
  assert.deepEqual(objects('dom.GetObject(ID_SYSTEM_VARIABLES).Get("B").State(2);'), ['ID_SYSTEM_VARIABLES|B|']);
  assert.deepEqual(objects("dom.GetObject('C').DPByHssDP('STATE').State(true); dom.GetObject('C').DPByHssDP('STATE');"), ['|C|STATE']);
});

test('objects of variables, as assigned before', () => {
  assert.deepEqual(objects('object k = dom.GetObject("K1"); if (k == null) {} k.DPByHssDP("P");\n' +
    'k = dom.GetObject("K2"); k.DPByHssDP(^Q^); k = 5; k.DPByHssDP("R");'), ['|K1|', '|K1|P', '|K2|', '|K2|Q']);
  assert.deepEqual(objects('object l = dom.GetObject(ID_CHANNELS); l.Get("C").DPByHssDP("S");'), ['ID_CHANNELS|C|S']);
});

test('objects a variable gives are followed, too', () => {
  assert.deepEqual(objects('object l = dom.GetObject(ID_CHANNELS); object c = l.Get("C"); c.DPByHssDP("STATE");'),
    ['ID_CHANNELS|C|', 'ID_CHANNELS|C|STATE']);
  assert.deepEqual(objects('object k = dom.GetObject("K"); object m = k; if (n == k) {} m.DPByHssDP("P"); n.DPByHssDP("Q");'),
    ['|K|', '|K|P']);
});

test('lists by their name and parts in parentheses', () => {
  const N = 'BidCos-RF.ABC1234567:2.FREQUENCY';
  for (const list of ['datapoints', 'dom.GetObject(ID_DATAPOINTS)', '(dom.GetObject(ID_DATAPOINTS))']) {
    assert.deepEqual(objects(`var x = (${list}.Get("${N}")).Value();`), ['ID_DATAPOINTS|' + N + '|'], list);
  }
  assert.deepEqual(objects('var x = (dom.GetObject(ID_CHANNELS)).Get("C").DPByHssDP("F").Value();'), ['ID_CHANNELS|C|F']);
  assert.deepEqual(objects('object k = (channels.Get("C")); (k).DPByHssDP("F"); if (k) { WriteLine(k.DPByHssDP("G")); }'),
    ['ID_CHANNELS|C|', 'ID_CHANNELS|C|F', 'ID_CHANNELS|C|G']);
  assert.deepEqual(objects('foo.datapoints.Get("a"); object channels = dom.GetObject("K"); channels.Get("b");'), ['|K|']);
  // a variable with this name whose object is not known
  assert.deepEqual(objects('object channels = dom.GetObject(id); channels.Get("a"); foreach (devices, s) { devices.Get("b"); }'), []);
  assert.deepEqual(objects('object channels = dom.GetObject(id); channels = dom.GetObject(ID_DEVICES); channels.Get("a");'), ['ID_DEVICES|a|']);
});

test('comments, strings and names put together are no objects', () => {
  assert.deepEqual(objects('! dom.GetObject("no")\nstring s = "dom.GetObject(\\"no\\")";'), []);
  assert.deepEqual(objects('dom.GetObject("A" # s # "B"); dom.GetObject(sId); dom.GetObject(""); dom.GetObject("open'), []);
});

test('escapes of a name as ReGaHss reads them', () => {
  assert.equal(findReGaObjects('dom.GetObject("a\\"b\\\\c\\t\\x");')[0].name, 'a"b\\c\t\\x');
  assert.equal(findReGaObjects('dom.GetObject(^a\\t"^);')[0].name, 'a\\t"');
});

test('names are escaped in the script that finds them, an unknown list is not used', () => {
  const script = LiveLog.getResolveScript([
    { list: '', name: 'a"); system.Exec("x', dp: 'S"\\' },
    { list: 'ID_SYSTEM_VARIABLES', name: 'b', dp: '' },
    { list: 'x); y(', name: 'c', dp: '' },
  ]);
  assert.ok(script.includes('dom.GetObject("a\\"); system.Exec(\\"x");'), script);
  assert.ok(script.includes('DPByHssDP("S\\"\\\\")'), script);
  assert.ok(script.includes('dom.GetObject(ID_SYSTEM_VARIABLES).Get("b");'), script);
  assert.ok(script.includes('dom.GetObject("c");') && !script.includes('y('), script);
});

test('only IDs get into the script that reads the values, all in one', () => {
  const script = LiveLog.getValuesScript('77', ['1', '2);', '3'], ['4']);
  assert.ok(script.includes('dom.ClientAddObjectIDs(77, "1,3");'), script);
  assert.ok(script.includes('dom.ClientRemoveObjectIDs(77, "4");'), script);
  assert.ok(!LiveLog.getValuesScript('7); x(', ['1'], []).includes('x('));
});

test('user texts are decoded once', () => {
  const info = LiveLog.parseInfo(['0', '12', 'T%FCr%20%2541', '%7B%09', '20', '11', '', 'a%3Bb', '', '', 'true', 'false']);
  assert.equal(info.name, 'T\xfcr %41');
  assert.equal(info.channel, '{\t');
  assert.deepEqual([...info.valueList], ['a', 'b']);
  assert.equal(LiveLog.parseInfo(['x', '12']), null);
});

test('a value of a script equals the one of ValueChange.poll', () => {
  assert.equal(LiveLog.normalizeValue(4, '21.500000'), LiveLog.normalizeValue(4, 21.5));
  assert.equal(LiveLog.normalizeValue(2, 'true'), LiveLog.normalizeValue(2, true));
  assert.equal(LiveLog.normalizeValue(16, '2'), LiveLog.normalizeValue(16, 2));
  assert.equal(LiveLog.normalizeValue(20, '1.0'), '1.0');
});

test('values with their unit or name, times without the date of today', () => {
  const info = { valueType: 16, valueSubType: 29, valueList: ['a', 'b'], valueNames: ['off', 'on'], unit: '' };
  assert.equal(LiveLog.formatValue(info, '1'), '1 (b)');
  assert.equal(LiveLog.formatValue(info, '7'), '7');
  assert.equal(LiveLog.formatValue({ ...info, valueType: 2 }, 'true'), 'true (on)');
  assert.equal(LiveLog.formatValue({ ...info, valueType: 4, valueSubType: 0, unit: '\xb0C' }, '21.5'), '21.5 \xb0C');
  assert.equal(LiveLog.formatTime('2026-12-22 08:00:01', '2026-12-22'), '08:00:01');
  assert.equal(LiveLog.formatTime('2026-12-21 08:00:01', '2026-12-22'), '21.12. 08:00:01');
  assert.equal(LiveLog.formatTime('1970-01-01 01:00:00', '2026-12-22'), '');
});

test('width of the side bar within the dialog', () => {
  assert.equal(LiveLog.getWidth(800, 200, null), 280);
  assert.equal(LiveLog.getWidth(400, 200, null), 200);
  assert.equal(LiveLog.getWidth(2000, 200, null), 340);
  assert.equal(LiveLog.getWidth(800, 200, 0), 150);
  assert.equal(LiveLog.getWidth(800, 200, Infinity), 600);
  assert.equal(LiveLog.getWidth(300, 200, 500), 150);
});
