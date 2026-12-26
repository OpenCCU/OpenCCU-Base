#!/usr/bin/env node
// Tests for the channels listed in "Status und Bedienung > Räume" and
// "> Gewerke" (hroomchannels.htm and hfuncchannels.htm in
// src/webui/rega/www/pages/tabs/control). A window contact with an assigned
// alarm variable was missing there: a channel without a writable data point
// of its own returns the alarm variable as DefaultDPWrite(), also after the
// assignment was removed, and the pages left out each such channel
// (OpenCCU/OpenCCU#4756).
// The loop of the pages that selects the channels is translated to
// JavaScript and executed with channels of all kinds.
// Run with: node --test tests/webui/test-room-function-channels.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const CONTROL = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'tabs', 'control');
const PAGES = ['hroomchannels.htm', 'hfuncchannels.htm'];

const HSSDP = 'OT_HSSDP';
const VARDP = 'OT_VARDP';
const ALARMDP = 'OT_ALARMDP';

// the loop over the channels of the room/function, as JavaScript
function selectionLoop(file) {
  const source = fs.readFileSync(path.join(CONTROL, file), 'latin1').replace(/\r\n/g, '\n');
  const start = source.indexOf('string sTmp;');
  const end = source.indexOf('firstSort = true;', start);
  assert.ok(start !== -1 && end !== -1, 'loop over the channels not found in ' + file);
  let code = source.slice(start, end)
    .replace(/^\s*!.*$/gm, '')
    .replace(/foreach\s*\(\s*(\w+)\s*,\s*(.+)\)\s*$/gm, 'for ($1 of $2)')
    .replace(/\b(?:string|object|boolean|integer) (?=\w+\s*[;=])/g, 'var ');
  // the end of the block around the loop
  code = code.slice(0, code.lastIndexOf('}'));
  return new Function('dom', 'oTmpArray', 'oUser', 'OT_VARDP', 'OT_ALARMDP', code);
}

// the channels a page lists; each channel: {dps: [{type, visible}], defaultDPWrite}
function listedChannels(file, channels) {
  const objects = {};
  let nextId = 1000;
  for (const [name, {dps, defaultDPWrite}] of Object.entries(channels)) {
    const ids = dps.map(({type, visible = true}) => {
      const id = String(nextId++);
      objects[id] = {IsTypeOf: (other) => other === type, visible};
      return id;
    });
    if (defaultDPWrite) {
      objects[name + '.default'] = {IsTypeOf: (other) => other === defaultDPWrite};
    }
    objects[name] = {
      ID: () => name,
      DPs: () => ({
        EnumEnabledVisibleIDs: () => {
          const visible = ids.filter((id) => objects[id].visible);
          // (used as list of IDs and with the method Length() of a string)
          visible.Length = () => visible.length;
          return visible;
        },
      }),
      DefaultDPWrite: () => (defaultDPWrite ? name + '.default' : '65535'),
    };
  }
  const listed = [];
  selectionLoop(file)(
    {GetObject: (id) => objects[id] || null},
    {EnumIDs: () => Object.keys(channels)},
    {UserTempViewIDs: () => ({Add: (id) => listed.push(id)})},
    VARDP, ALARMDP);
  return listed;
}

for (const file of PAGES) {
  test(file + ': a contact is listed with, without and after an assigned alarm variable', () => {
    assert.deepEqual(listedChannels(file, {
      plain: {dps: [{type: HSSDP}]},
      assigned: {dps: [{type: HSSDP}, {type: ALARMDP}], defaultDPWrite: ALARMDP},
      // DefaultDPWrite() keeps the alarm variable
      removed: {dps: [{type: HSSDP}], defaultDPWrite: ALARMDP},
    }), ['plain', 'assigned', 'removed']);
  });

  test(file + ': other channels with an assigned system variable are listed', () => {
    assert.deepEqual(listedChannels(file, {
      actuator: {dps: [{type: HSSDP}, {type: ALARMDP}], defaultDPWrite: HSSDP},
      contactWithVariable: {dps: [{type: HSSDP}, {type: VARDP}], defaultDPWrite: VARDP},
      variableOnly: {dps: [{type: VARDP}], defaultDPWrite: VARDP},
    }), ['actuator', 'contactWithVariable', 'variableOnly']);
  });

  test(file + ': a channel without a visible data point of its own is not listed', () => {
    assert.deepEqual(listedChannels(file, {
      empty: {dps: []},
      hidden: {dps: [{type: HSSDP, visible: false}]},
      alarmOnly: {dps: [{type: HSSDP, visible: false}, {type: ALARMDP}], defaultDPWrite: ALARMDP},
    }), []);
  });
}
