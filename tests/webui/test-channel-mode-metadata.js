#!/usr/bin/env node
// Tests for the operation mode of multi mode input channels in
// src/webui/www_source/webui/js/model/channel.js: loading the devices only
// reads the metadata "channelMode". With ConfigData.isPresent, a load used to
// write the value it had just read back, one request per channel, and all other
// requests waited.
// Run with: node --test tests/webui/test-channel-mode-metadata.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'webui', 'js', 'model', 'channel.js');

// Creates the channel like DeviceList.updateChannel() and records the requests.
function makeChannel(data) {
  const requests = [];
  const homematic = (method) => { requests.push(method); };
  homematic.send = homematic;
  const context = {
    Class: { create: (proto) => {
      const Constructor = function (...args) { this.initialize(...args); };
      Constructor.prototype = proto;
      return Constructor;
    } },
    eQ3: { Event: function () { this.fire = () => {}; } },
    ConfigData: { isPresent: true },
    translateKey: (key) => key,
    homematic,
  };
  context.window = { setTimeout: () => {} };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(SOURCE, 'latin1'), context);
  Object.assign(context.Channel.prototype, {
    extendName: () => {}, m_getRooms: () => [], m_getSubsections: () => [],
  });
  const device = {
    typeName: 'HmIPW-DRI32',
    deviceType: { name: 'HmIPW-DRI32', description: 'HmIPW-DRI32', getThumbnailHTML: () => '', getImageHTML: () => '' },
  };
  const channel = new context.Channel(device, data);
  return { channel, device, requests };
}

const channelData = (mode) => ({
  id: '1234', address: '000000000000AA:1', index: 1, channelType: 'MULTI_MODE_INPUT_TRANSMITTER', mode_multi_mode: mode,
});

for (const mode of ['1', '3', '--']) {
  test(`operation mode ${mode}: read, not written back`, () => {
    const { channel, device, requests } = makeChannel(channelData(mode));
    channel.update(device, channelData(mode));
    assert.equal(channel.multiMode, mode);
    assert.deepEqual(requests, []);
  });
}

test('an update without the operation mode (Device.get) keeps the changed one', () => {
  const { channel, device, requests } = makeChannel(channelData('1'));
  channel.setMultiMode('3');
  channel.update(device, channelData(undefined));
  assert.equal(channel.multiMode, '3');
  assert.deepEqual(requests, []);
});
