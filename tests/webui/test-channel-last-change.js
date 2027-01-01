#!/usr/bin/env node
// Tests for the column "Letzte Änderung" of the channels in "Status und
// Bedienung" while the page is open (OpenCCU/OpenCCU#4994). The column shows
// the time a value of the channel has changed since the start of the CCU. The
// first value a device reports after the start is no change, but may differ from
// the one the page has read before: the control has to be loaded again then,
// and the hint "no change since start" has to stay (recreateControl() of
// src/webui/www_source/ise/js/functions.js).
// Run with: node --test tests/webui/test-channel-last-change.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');

const HINT = '<span id="nochg1234">hint</span>';

// calls recreateControl() with the cells of the channel 1234, returns the cell
// of the last change and the requests
function recreateControl(...args) {
  const source = read('www_source', 'ise', 'js', 'functions.js');
  const start = source.indexOf('recreateControl = function');
  const end = source.indexOf('\n};', start);
  assert.ok(start >= 0 && end > start, 'recreateControl() not found');
  const cells = { tmc1234: { innerHTML: HINT }, dpc1234: { innerHTML: '' } };
  const requests = [];
  const context = {
    $: (id) => cells[id] || null,
    Ajax: { Updater: function (id, url, options) { requests.push({ id, url, body: options.postBody }); } },
    ReGa: { encode: (text) => text },
    SessionId: '@0123456789@',
    sActPage: '/pages/tabs/control/devices.htm',
    conInfo: () => {},
    translatePage: () => {},
  };
  vm.createContext(context);
  vm.runInContext(`${source.slice(start, end)}\n};`, context);
  context.recreateControl(...args);
  return { time: cells.tmc1234.innerHTML, requests };
}

test('a value has changed: the time is shown and the control is loaded again', () => {
  const { time, requests } = recreateControl(1234, '29.12.2026 08:18:53');
  assert.equal(time, '29.12.2026 08:18:53');
  assert.deepEqual(requests.map(({ id }) => id), ['dpc1234']);
  assert.match(requests[0].body, /dcCreate.*cId = 1234/);
});

test('first value after the start: the control is loaded again, the hint stays', () => {
  const { time, requests } = recreateControl(1234, '');
  assert.equal(time, HINT);
  assert.deepEqual(requests.map(({ id }) => id), ['dpc1234']);
});

test('without the parameter the time is loaded, too', () => {
  const { requests } = recreateControl(1234);
  assert.deepEqual(requests.map(({ id }) => id), ['tmc1234', 'dpc1234']);
});

// returns the source of a function of system.fn (there is no interpreter for
// ReGa scripts here, so the following tests only check the times it uses)
function regaFunction(name) {
  const system = read('rega', 'www', 'esp', 'system.fn');
  const start = system.indexOf(`\nfunction ::${name}()\n`);
  const end = system.indexOf('\n}\n', start);
  assert.ok(start >= 0 && end > start, `${name}() not found`);
  return system.slice(start, end);
}

test('the time shown is the last change of a visible value, for an action its last event', () => {
  const source = regaFunction('getChnLastChange');
  const [value, action] = source.split('ValueSubType() == istAction )');
  assert.match(value, /if\( oLastDP\.Visible\(\) \)/);
  assert.match(value, /sLastDPTime = oLastDP\.ValueChangeTimestamp\(\);\s*integer iLastDPTime = oLastDP\.ValueChangeTimestampSeconds\(\);/);
  assert.match(action, /^\s*\{[^}]*sLastDPTime = oLastDP\.EventTimestamp\(\);\s*iLastDPTime = oLastDP\.EventTimestampSeconds\(\);\s*\}/);
  assert.match(action, /if\( iLastDPTime > iChnLast \)/);
  assert.doesNotMatch(source, /LastDPActionTime/);
  for (const name of ['getLastTime', 'getChnPending']) {
    assert.match(regaFunction(name), /::getChnLastChange\(\)"/);
    assert.doesNotMatch(regaFunction(name), /LastDPActionTime/);
  }
});

test('an open page loads a channel again on LastDPActionTime(), not on the time shown', () => {
  const [channel, others] = regaFunction('getUpdateTime').split(/\n    else\n/);
  assert.match(channel, /IsTypeOf\( OT_CHANNEL \)[^]*sUpdateTime = oUpdObj\.LastDPActionTime\(\)\.Format/);
  assert.doesNotMatch(channel, /getLastTime|getChnLastChange/);
  assert.match(others, /::getLastTime\(\)"\);\s*sUpdateTime = sLastTime;/);
});

test('the page registers a channel with the time UpdateUI compares', () => {
  // (with different ones each refresh would load the control again)
  const create = read('rega', 'www', 'esp', 'datapointconfigurator.fn');
  assert.match(create, /::getUpdateTime\(\)"\);\s*WriteLine\("updateChannelControl\(" # chnId # ", '" # sUpdateTime # "'\);"\);/);
  const system = read('rega', 'www', 'esp', 'system.fn');
  assert.match(system, /::getUpdateTime\(\)"\);\s*if \( \(sUpdateTime != ""\) && \( sTM != sUpdateTime \) \) \{\s*Write\( 'recreateControl\('#cId#',"'#sLastTime#'"\);' \);/);
});
