#!/usr/bin/env node
// Run with: node --test tests/webui/test-hmip-weekly-program.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = path.join(__dirname, '..', '..', 'src', 'webui', 'www',
  'config', 'easymodes', 'js', 'HmIPWeeklyProgram.js');
const context = {
  Class: { create: () => function () {} },
  translateKey: (key) => key,
};
vm.runInNewContext(fs.readFileSync(source, 'latin1'), context);
const weekly = context.HmIPWeeklyProgram.prototype;

test('astro selection has a complete closing tag and preserves the selected option', () => {
  const instance = {
    activeEntries: { '01': true },
    ps: { '01_WP_ASTRO_TYPE': '1' },
    chn: 7,
    prn: 0,
  };
  const html = weekly._getAstroType.call(instance, '01');
  assert.match(html, /<option value='1' selected='selected'>optionSunset<\/option>/);
  assert.match(html, /<\/select>$/);
});

function maxEntries(channelType, deviceType = '', isWRC6230 = false, firmware = 1) {
  return weekly._getMaxEntries.call({
    DIMMER: 'DIMMER_WEEK_PROFILE',
    UNIVERSAL_LIGHT_RECEIVER: 'UNIVERSAL_LIGHT_WEEK_PROFILE',
    SWITCH: 'SWITCH_WEEK_PROFILE',
    WATER_SWITCH: 'WATER_SWITCH_WEEK_PROFILE',
    BLIND: 'BLIND_WEEK_PROFILE',
    SERVO: 'SERVO_WEEK_PROFILE',
    chnType: channelType,
    isWRC6230,
    _isDeviceType: (type) => type === deviceType,
    _getFwMajor: () => firmware,
  });
}

test('weekly entry limits depend on channel and special device types', () => {
  for (const type of ['DIMMER', 'UNIVERSAL_LIGHT', 'SWITCH', 'BLIND', 'SERVO']) {
    assert.equal(maxEntries(`${type}_WEEK_PROFILE`), 75, type);
  }
  assert.equal(maxEntries('WATER_SWITCH_WEEK_PROFILE'), 69);
  assert.equal(maxEntries('BLIND_WEEK_PROFILE', 'HmIP-MP3P'), 69);
  // HmIP-BSL: Fw. 2.x keeps DIMMER_WEEK_PROFILE, older firmware is handled as a switch
  assert.equal(maxEntries('DIMMER_WEEK_PROFILE', 'HmIP-BSL', false, 2), 69);
  assert.equal(maxEntries('SWITCH_WEEK_PROFILE', 'HmIP-BSL', false, 1), 75);
  assert.equal(maxEntries('BLIND_WEEK_PROFILE', '', true), 69);
  assert.equal(maxEntries('UNKNOWN'), -1);
});
