// Tests for the RSSI values of BidCos-RF devices in the device list (OpenCCU/OpenCCU#2214):
// Device.updateStatus() in src/webui/www_source/webui/js/model/device.js and
// DeviceList.getBidCosRssiData() in model/devicelist.js show the values of the gateway a device
// uses, not those of any other gateway or of a device linked to it.
// Run with: node --test tests/webui/test-device-rssi.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const model = name => fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/model', name), 'latin1');

const GATEWAY_A = 'GATEWAY001';
const GATEWAY_B = 'GATEWAY002';
const NONE = 65536;
const UNKNOWN = -65535;

const partner = (name, device, peer) => ({ name, rssiData: [device, peer] });

function setup({ devices, serials = [GATEWAY_A, GATEWAY_B] }) {
  const sandbox = {
    Class: { create: methods => methods },
    Singleton: { create: methods => methods },
    eQ3: { Event: function () {} },
  };
  const { Device, DeviceList } = vm.runInNewContext(
    `${model('devicelist.js')}\n${model('device.js')}\n({ Device, DeviceList });`, sandbox);
  DeviceList.homematic = handler => { sandbox.homematic = handler; };
  DeviceList.globals = values => { Object.assign(sandbox, { translateKey: key => key }, values); };
  DeviceList.devices = {};
  if (devices) { DeviceList.setBidCosDevices(devices, 0); }
  DeviceList.BidCosInterfaceSerials = serials;
  // the values the device list shows for a device
  const shown = (address, partners, interfaceName = 'BidCos-RF', status = {}) => {
    const device = Object.assign(Object.create(Device), {
      address, interfaceName, RSSI_DEVICE: null, RSSI_PEER: null, updateRssiColors() {}, renderStatus() {},
    });
    device.updateStatus(status, partners === null ? null : [{ name: 'OTHER00001', partner: [partner(GATEWAY_A, -1, -1)] }, { name: address, partner: partners }]);
    return [device.RSSI_DEVICE, device.RSSI_PEER];
  };
  return { DeviceList, Device, shown };
}

const DEVICES = () => [
  { address: 'DEVICE0001', interface: GATEWAY_A, roaming: false },
  { address: 'DEVICE0001:1', interface: '', roaming: false },
  { address: 'DEVICE0002', interface: GATEWAY_B, roaming: false },
  { address: 'DEVICE0003', interface: GATEWAY_A, roaming: true },
];

// the order of the partners is not defined
function permutations(list) {
  if (list.length < 2) { return [list]; }
  return list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));
}

test('a device shows the values of its assigned gateway, whatever the order of the partners', () => {
  const { shown } = setup({ devices: DEVICES() });
  // reported by rfd for a device with two gateways and a linked device
  for (const partners of permutations([
    partner('DEVICE0002', NONE, -33), partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, NONE, -50),
  ])) {
    assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
  }
  for (const partners of permutations([
    partner('DEVICE0001', -33, NONE), partner(GATEWAY_A, NONE, -40), partner(GATEWAY_B, -72, -75),
  ])) {
    assert.deepEqual(shown('DEVICE0002', partners), [-72, -75]);
  }
});

test('a device that may change the gateway shows the one with the best reception', () => {
  const { shown } = setup({ devices: DEVICES() });
  for (const partners of permutations([
    partner(GATEWAY_A, -62, -95), partner(GATEWAY_B, NONE, -60), partner('DEVICE0001', NONE, -20),
  ])) {
    assert.deepEqual(shown('DEVICE0003', partners), [UNKNOWN, -60]);
  }
});

test('without a value of the assigned gateway the one with the best reception is shown', () => {
  const { shown } = setup({ devices: DEVICES(), serials: [GATEWAY_A, GATEWAY_B, 'GATEWAY003'] });
  assert.deepEqual(shown('DEVICE0001', [partner(GATEWAY_B, NONE, -80), partner('GATEWAY003', -65, -70)]), [-65, -70]);
  assert.deepEqual(shown('DEVICE0001', [partner(GATEWAY_A, NONE, NONE), partner(GATEWAY_B, NONE, -80)]), [UNKNOWN, -80]);
  // only the device reported a value
  assert.deepEqual(shown('DEVICE0001', [partner(GATEWAY_B, -80, NONE)]), [-80, UNKNOWN]);
  // assigned to a gateway which does not exist any more
  const stale = setup({ devices: [{ address: 'DEVICE0001', interface: 'GATEWAYOLD', roaming: false }] });
  assert.deepEqual(stale.shown('DEVICE0001', [partner(GATEWAY_A, -70, -71), partner(GATEWAY_B, -50, -51)]), [-50, -51]);
  // taught-in after the device list was read
  assert.deepEqual(shown('DEVICE0009', [partner(GATEWAY_A, -70, -71), partner(GATEWAY_B, -50, -51)]), [-50, -51]);
});

test('the value of a linked device is never shown', () => {
  const { shown } = setup({ devices: DEVICES() });
  assert.deepEqual(shown('DEVICE0001', [partner('DEVICE0002', NONE, -33)]), [UNKNOWN, UNKNOWN]);
});

test('without the list of the gateways only those with a device are used', () => {
  const { shown } = setup({ devices: DEVICES(), serials: null });
  assert.deepEqual(shown('DEVICE0001', [partner('DEVICE0002', NONE, -33), partner(GATEWAY_B, NONE, -50), partner(GATEWAY_A, -88, -90)]), [-88, -90]);
  assert.deepEqual(shown('DEVICE0003', [partner('DEVICE0002', NONE, -33), partner(GATEWAY_B, NONE, -50), partner(GATEWAY_A, -88, -90)]), [UNKNOWN, -50]);
  // a linked device taught-in after the device list was read
  assert.deepEqual(shown('DEVICE0003', [partner('DEVICE0009', NONE, -20), partner(GATEWAY_A, -88, -90)]), [-88, -90]);
  assert.deepEqual(shown('DEVICE0001', [partner('DEVICE0009', NONE, -20)]), [UNKNOWN, UNKNOWN]);
  // neither the gateways nor the devices could be read: any partner may be a linked device
  const none = setup({ devices: undefined, serials: null });
  assert.deepEqual(none.shown('DEVICE0001', [partner('DEVICE0002', NONE, -33), partner(GATEWAY_A, -88, -90)]), [UNKNOWN, UNKNOWN]);
});

test('the status update reads the devices again if they could not be read before', () => {
  const { DeviceList } = setup({ devices: undefined, serials: null });
  const requests = [];
  let list = null;
  DeviceList.globals({ Ajax: { Request: function() {} }, ReGa: { encode: text => text }, SessionId: '' });
  DeviceList.homematic((method, params, callback) => {
    requests.push(method);
    assert.equal(typeof callback, 'function', `${method} is synchronous`);
    if (method === 'Interface.listDevices') { callback(list); }
    return true;
  });
  const reads = () => { requests.length = 0; DeviceList.updateDeviceStatus(); return requests.filter(method => method === 'Interface.listDevices').length; };
  assert.equal(reads(), 0, 'not before the device list was loaded');
  DeviceList.BidCosGateways = [];
  assert.equal(reads(), 1);
  list = DEVICES();
  assert.equal(reads(), 1, 'as long as they are missing');
  assert.equal(DeviceList.allBidCosDevsList, list);
  assert.equal(reads(), 0);
  // an assignment could not be read back
  list = null;
  const returned = [];
  DeviceList.refreshBidCosGateways(devices => returned.push(devices));
  assert.equal(reads(), 1);
  list = DEVICES();
  assert.equal(reads(), 1);
  assert.deepEqual(returned, [list]);
  assert.equal(reads(), 0);
});

test('the status update reads the gateways again if they could not be read before', () => {
  const { DeviceList, shown } = setup({ devices: undefined, serials: null });
  let reads = 0;
  let interfaces = null;
  DeviceList.globals({ Ajax: { Request: function() {} }, ReGa: { encode: text => text }, SessionId: '' });
  DeviceList.homematic((method, params, callback) => {
    if (method === 'Interface.listDevices') { callback([{ address: 'DEVICE0003', interface: GATEWAY_A, roaming: true }]); }
    if (method === 'Interface.listBidcosInterfaces') { reads++; callback(interfaces); }
    return true;
  });
  DeviceList.BidCosGateways = [];
  const partners = [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  DeviceList.updateDeviceStatus();
  assert.equal(reads, 1);
  assert.deepEqual(shown('DEVICE0003', partners), [-88, -90]);
  interfaces = [{ address: GATEWAY_A }, { address: GATEWAY_B }];
  DeviceList.updateDeviceStatus();
  assert.equal(reads, 2);
  assert.deepEqual(shown('DEVICE0003', partners), [-51, -50]);
  DeviceList.updateDeviceStatus();
  assert.equal(reads, 2, 'not once they are known');
});

test('the devices are known even if the gateways may not be read', () => {
  const { DeviceList, shown } = setup({ devices: undefined, serials: null });
  let list = DEVICES();
  // e.g. a guest, only an administrator may read the configuration of the gateways
  DeviceList.homematic(method => (method === 'Interface.listDevices' ? list : null));
  assert.equal(DeviceList.loadBidCosGateways(), false);
  const partners = [partner('DEVICE0002', NONE, -33), partner(GATEWAY_B, NONE, -50), partner(GATEWAY_A, -88, -90)];
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
  assert.deepEqual(shown('DEVICE0001', partners.slice(0, 2)), [UNKNOWN, -50]);
  // a failed request keeps the devices
  list = null;
  assert.equal(DeviceList.loadBidCosGateways(), false);
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
});

test('a new assignment is used without a reload of the device list', () => {
  const { DeviceList, shown } = setup({ devices: DEVICES() });
  const partners = [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, false);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, false);
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, true);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  // a device taught-in after the device list was read
  DeviceList.updateInterfaceDisplayName('DEVICE0009', 'Cellar', GATEWAY_A, false);
  assert.deepEqual(shown('DEVICE0009', partners), [-88, -90]);
});

test('a new assignment reads the devices if they could not be read before', () => {
  const { DeviceList, shown } = setup({ devices: undefined, serials: null });
  let list = null;
  DeviceList.homematic((method, params, callback) => { callback(method === 'Interface.listDevices' ? list : null); return true; });
  const partners = [partner('DEVICE0002', NONE, -20), partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, false);
  assert.equal(DeviceList.allBidCosDevsList, undefined);
  // the assignment is known nevertheless, and with it one gateway
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
  assert.deepEqual(shown('DEVICE0003', partners), [-88, -90]);
  list = DEVICES();
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, false);
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);
  assert.deepEqual(shown('DEVICE0003', partners), [-51, -50], 'also the other devices');
});

test('all devices are shown anew if only the devices could be read again', () => {
  const { DeviceList, Device } = setup({ devices: undefined, serials: null });
  let list = null;
  DeviceList.homematic((method, params, callback) => { callback(method === 'Interface.listDevices' ? list : null); return true; });
  const partners = [partner('DEVICE0002', NONE, -20), partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  const devices = ['DEVICE0001', 'DEVICE0003'].map((address, id) => {
    const device = Object.assign(Object.create(Device), {
      id, address, interfaceName: 'BidCos-RF', RSSI_DEVICE: null, RSSI_PEER: null, updateRssiColors() {}, renderStatus() {}, updateInterfaceDisplayName() {},
    });
    device.updateStatus({}, [{ name: address, partner: partners }]);
    DeviceList.devices[id] = device;
    return device;
  });
  const values = () => devices.map(device => device.RSSI_PEER);
  assert.deepEqual(values(), [UNKNOWN, UNKNOWN], 'no gateway is known yet');
  DeviceList.BidCosGateways = [];
  const returned = [];
  DeviceList.refreshBidCosGateways(result => returned.push(result));
  assert.deepEqual(returned, [], 'the callback is not called without the devices');
  list = DEVICES();
  DeviceList.refreshBidCosGateways();
  assert.deepEqual(values(), [-90, -50]);
  assert.equal(returned.length, 1, 'it gets those of the next load');
  assert.equal(returned[0], list);
  DeviceList.refreshBidCosGateways();
  assert.equal(returned.length, 1, 'only once');
});

test('the values are selected anew when the gateways or the assignment change after the status', () => {
  const { DeviceList, Device } = setup({ devices: undefined, serials: null });
  let interfacesLoaded;
  let rendered = 0;
  DeviceList.globals({ globalLGWTypes: { HMLGW2: 'HMLGW2' }, DeviceListPage: { INTERFACES: [] } });
  DeviceList.homematic((method, params, callback) => {
    if (method === 'Interface.listDevices') {
      return [{ address: 'DEVICE0001', interface: 'GATEWAYOLD', roaming: false }, { address: 'DEVICE0002', interface: GATEWAY_A, roaming: false }];
    }
    if (method === 'Interface.listBidcosInterfaces') { interfacesLoaded = callback; return true; }
    return { interfaces: [] };
  });
  const add = (id, address, interfaceName = 'BidCos-RF') => {
    DeviceList.devices[id] = Object.assign(Object.create(Device), {
      id, address, interfaceName, RSSI_DEVICE: null, RSSI_PEER: null, updateRssiColors() {}, renderStatus() { rendered++; }, updateInterfaceDisplayName() {},
    });
    return DeviceList.devices[id];
  };
  const device = add(1, 'DEVICE0001');
  const other = add(2, '0001D3C99C0001', 'HmIP-RF');
  const values = () => [device.RSSI_DEVICE, device.RSSI_PEER];
  assert.equal(DeviceList.loadBidCosGateways(), true);
  // rfd still has values of a removed gateway
  device.updateStatus({}, [{ name: 'DEVICE0001', partner: [
    partner('GATEWAYOLD', -40, -41), partner('DEVICE0002', NONE, -20), partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -60, -61),
  ] }]);
  other.updateStatus({ RSSI_DEVICE: -70, RSSI_PEER: -71 }, null);
  assert.deepEqual(values(), [-40, -41]);
  rendered = 0;
  interfacesLoaded([{ address: GATEWAY_A }, { address: GATEWAY_B }]);
  assert.deepEqual(values(), [-60, -61]);
  assert.equal(rendered, 1, 'only the BidCos-RF device is shown anew');
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, false);
  assert.deepEqual(values(), [-88, -90]);
  assert.equal(rendered, 2);
  assert.deepEqual([other.RSSI_DEVICE, other.RSSI_PEER], [-70, -71]);
});

test('the interfaces of an earlier load are ignored, also if the last one could not read the gateways', () => {
  const { DeviceList, shown } = setup({ devices: undefined, serials: null });
  const interfacesLoaded = [];
  let assigned = GATEWAY_A;
  let gateways = { interfaces: [] };
  DeviceList.globals({ globalLGWTypes: { HMLGW2: 'HMLGW2' }, DeviceListPage: { INTERFACES: [] } });
  DeviceList.homematic((method, params, callback) => {
    if (method === 'Interface.listDevices') { return [{ address: 'DEVICE0001', interface: assigned, roaming: false }]; }
    if (method === 'Interface.listBidcosInterfaces') { interfacesLoaded.push(callback); return true; }
    return gateways;
  });
  const partners = [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  assert.equal(DeviceList.loadBidCosGateways(), true);
  assigned = GATEWAY_B;
  gateways = null;
  assert.equal(DeviceList.loadBidCosGateways(), false);
  interfacesLoaded[0]([{ address: GATEWAY_A }]);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  // the interfaces are read also without the gateways
  interfacesLoaded[1]([{ address: GATEWAY_A }]);
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90], 'rfd does not know the assigned gateway');
  // the ones known before may lack the gateway of a new assignment
  assert.equal(DeviceList.loadBidCosGateways(), false);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  interfacesLoaded[2]([{ address: GATEWAY_A }, { address: GATEWAY_B }]);
  assert.equal(DeviceList.BidCosInterfaceSerials.length, 2, 'those of the last load are used');
});

test('a reload is asynchronous and keeps an assignment made meanwhile', () => {
  const { DeviceList, shown } = setup({ devices: DEVICES() });
  const pending = [];
  const returned = [];
  DeviceList.globals({ globalLGWTypes: { HMLGW2: 'HMLGW2' }, DeviceListPage: { INTERFACES: [] } });
  DeviceList.homematic((method, params, callback) => {
    assert.equal(typeof callback, 'function', `${method} is synchronous`);
    pending.push({ method, callback });
    return true;
  });
  const answer = (method, result) => {
    const index = pending.findIndex(request => request.method === method);
    assert.notEqual(index, -1, `${method} was not requested`);
    pending.splice(index, 1)[0].callback(result);
  };
  const assigned = (gateway, roaming = false) => [{ address: 'DEVICE0001', interface: gateway, roaming }];
  const partners = [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  DeviceList.refreshBidCosGateways(devices => returned.push(devices[0].interface));
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, false);
  // read before the assignment
  answer('Interface.listDevices', assigned(GATEWAY_A));
  assert.deepEqual(returned, []);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  // read again after it
  answer('Interface.listDevices', assigned(GATEWAY_B));
  assert.deepEqual(returned, [GATEWAY_B]);
  answer('Interface.listBidcosInterfaces', [{ address: GATEWAY_A }, { address: GATEWAY_B }]);
  answer('BidCoS_RF.getConfigurationRF', { interfaces: [] });
  assert.equal(pending.length, 0);

  // the answer to an earlier reload arrives last
  returned.length = 0;
  DeviceList.refreshBidCosGateways(devices => returned.push(['first', devices[0].interface]));
  DeviceList.refreshBidCosGateways();
  let [first, second] = pending.splice(0);
  second.callback(assigned(GATEWAY_A));
  assert.deepEqual(returned, [['first', GATEWAY_A]], 'its callback gets the later answer');
  first.callback(assigned(GATEWAY_B));
  assert.equal(returned.length, 1);
  assert.deepEqual(shown('DEVICE0001', partners), [-88, -90]);

  // the answer to an earlier reload may be older than what the later one asks for
  pending.length = 0;
  returned.length = 0;
  DeviceList.refreshBidCosGateways();
  DeviceList.refreshBidCosGateways(devices => returned.push(devices[0].interface));
  [first, second] = pending.splice(0);
  first.callback(assigned(GATEWAY_A));
  assert.deepEqual(returned, []);
  second.callback(assigned(GATEWAY_B));
  assert.deepEqual(returned, [GATEWAY_B]);
});

test('an assignment to a gateway configured in another session reads the gateways again', () => {
  const { DeviceList, shown } = setup({ devices: DEVICES(), serials: [GATEWAY_A] });
  const pending = [];
  DeviceList.globals({ globalLGWTypes: { HMLGW2: 'HMLGW2' }, DeviceListPage: { INTERFACES: [] } });
  DeviceList.homematic((method, params, callback) => { pending.push({ method, callback }); return true; });
  const partners = [partner(GATEWAY_A, -58, -60), partner(GATEWAY_B, -81, -80), partner('DEVICE0002', NONE, -33)];
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Cellar', GATEWAY_A, false);
  assert.equal(pending.length, 0, 'a known gateway needs no request');
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, false);
  assert.deepEqual(shown('DEVICE0001', partners), [-81, -80], 'before the answer');
  // another device is assigned before the first answer: only the last request counts
  DeviceList.updateInterfaceDisplayName('DEVICE0003', 'Attic', GATEWAY_B, false);
  assert.deepEqual(pending.map(request => request.method), ['Interface.listDevices', 'Interface.listDevices']);
  const [first, second] = pending.splice(0);
  first.callback(DEVICES());
  assert.equal(pending.length, 0, 'the outdated answer is not requested again');
  second.callback(DEVICES().map(device => ({ ...device, interface: GATEWAY_B, roaming: false })));
  assert.deepEqual(shown('DEVICE0001', partners), [-81, -80]);
  pending.find(request => request.method === 'Interface.listBidcosInterfaces').callback([{ address: GATEWAY_A }, { address: GATEWAY_B }]);
  assert.deepEqual(shown('DEVICE0001', partners), [-81, -80]);
  assert.equal(DeviceList.BidCosInterfaceSerials.length, 2);
});

test('an assignment to an unknown gateway shows all devices anew, also if the gateways cannot be read', () => {
  const { DeviceList, Device } = setup({ devices: DEVICES(), serials: [GATEWAY_A] });
  DeviceList.globals({ DeviceListPage: { INTERFACES: [] } });
  DeviceList.homematic((method, params, callback) => { callback(null); return true; });
  DeviceList.BidCosGateways = [];
  const [assigned, roaming] = ['DEVICE0001', 'DEVICE0003'].map((address, id) => {
    const device = Object.assign(Object.create(Device), {
      id, address, interfaceName: 'BidCos-RF', RSSI_DEVICE: null, RSSI_PEER: null, updateRssiColors() {}, renderStatus() {}, updateInterfaceDisplayName() {},
    });
    device.updateStatus({}, [{ name: address, partner: [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)] }]);
    DeviceList.devices[id] = device;
    return device;
  });
  assert.deepEqual([assigned.RSSI_PEER, roaming.RSSI_PEER], [-90, -90]);
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, false);
  assert.deepEqual([assigned.RSSI_PEER, roaming.RSSI_PEER], [-50, -50]);
});

test('interfaces read before an assignment to an unknown gateway are ignored', () => {
  const { DeviceList, shown } = setup({ devices: DEVICES(), serials: [GATEWAY_A] });
  const interfacesRead = [];
  DeviceList.globals({ Ajax: { Request: function() {} }, ReGa: { encode: text => text }, SessionId: '' });
  DeviceList.homematic((method, params, callback) => {
    if (method === 'Interface.listBidcosInterfaces') { interfacesRead.push(callback); }
    if (method === 'Interface.listDevices') { callback(null); }
    return true;
  });
  DeviceList.BidCosGateways = [];
  const partners = [partner(GATEWAY_A, -88, -90), partner(GATEWAY_B, -51, -50)];
  DeviceList.loadBidCosInterfaces();
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, false);
  interfacesRead[0]([{ address: GATEWAY_A }]);
  assert.equal(DeviceList.BidCosInterfaceSerials, null);
  assert.deepEqual(shown('DEVICE0001', partners), [-51, -50]);
  // read again with the next status
  DeviceList.updateDeviceStatus();
  interfacesRead[1]([{ address: GATEWAY_A }, { address: GATEWAY_B }]);
  assert.equal(DeviceList.BidCosInterfaceSerials.length, 2);
});

test('a gateway no device is assigned to any more is not used while the gateways are unknown', () => {
  const { DeviceList, shown } = setup({ devices: DEVICES(), serials: null });
  DeviceList.homematic((method, params, callback) => { callback(null); return true; });
  const partners = [partner(GATEWAY_A, -40, -41), partner(GATEWAY_B, -70, -71)];
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'Attic', GATEWAY_B, true);
  assert.deepEqual(shown('DEVICE0001', partners), [-40, -41], 'another device still uses it');
  DeviceList.updateInterfaceDisplayName('DEVICE0003', 'Attic', GATEWAY_B, true);
  assert.deepEqual(shown('DEVICE0001', partners), [-70, -71]);
});

test('the device parameters show the assignment rfd has saved if its answer was lost', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../src/webui/www/config/ic_deviceparameters.cgi'), 'latin1');
  // the JavaScript the page writes from "first" up to "last"
  const script = (first, last) => source.slice(source.indexOf(`puts "${first}`), source.indexOf(`puts "${last}`)).split('\n')
    .map(line => /^\s*puts "(.*)"\s*$/.exec(line)).filter(Boolean)
    .map(match => match[1].replace('$HMRFIdentifier', 'BidCos-RF').replace(/\\([[\]])/g, '$1')).join('\n');
  const cell = { innerHTML: 'before' };
  let answer;
  let saved = null;
  const sandbox = {
    InterfaceCellContent: cell,
    addr: 'DEVICE0001',
    gateways: [{ name: 'Attic <1>', value: { userName: 'Attic <1>', serialNumber: GATEWAY_B } }],
    roamingCheckbox: { isChecked: () => true },
    homematic: () => saved,
    DeviceList: { refreshBidCosGateways: callback => { answer = callback; }, updateInterfaceDisplayName() {} },
    close() {},
  };
  sandbox.gatewaysListbox = { getSelectedItem: () => sandbox.gateways[0] };
  vm.runInNewContext(`String.prototype.escapeHTML = function() { return this.replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    ${script('this.showAssignment = ', 'this.close = ')}`, sandbox);
  sandbox.ok();
  assert.equal(cell.innerHTML, 'before');
  // another device was opened meanwhile
  sandbox.InterfaceCellContent = { innerHTML: 'other' };
  sandbox.addr = 'DEVICE0002';
  answer([{ address: 'DEVICE0002', interface: GATEWAY_A, roaming: false }, { address: 'DEVICE0001', interface: GATEWAY_B, roaming: true }]);
  assert.equal(cell.innerHTML, 'Attic &lt;1&gt;<br/>(ROAMING)');
  answer([{ address: 'DEVICE0001', interface: GATEWAY_A, roaming: false }]);
  assert.equal(cell.innerHTML, 'BidCos-RF');
  assert.equal(sandbox.InterfaceCellContent.innerHTML, 'other');
  saved = true;
  sandbox.ok();
  assert.equal(sandbox.InterfaceCellContent.innerHTML, 'Attic &lt;1&gt;<br/>(ROAMING)');
});

test('the dialogs of an assignment pass on the gateway and whether it may change', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '../../src/webui', name), 'latin1');
  const page = read('www_source/webui/js/pages/systemconfig/bidcosrfpage.js');
  assert.match(page, /updateInterfaceDisplayName\(this\.m_address, gatewayName, gateway\.getAddress\(\), roaming\);/);
  assert.match(page, /updateInterfaceDisplayName\(job\.device\.getAddress\(\), job\.target\.displayName, job\.target\.address, roaming\);/);
  const parameters = read('www/config/ic_deviceparameters.cgi');
  assert.match(parameters, /updateInterfaceDisplayName\(this\.addr, selectedGatewayName, selectedGateway\.serialNumber, this\.roamingCheckbox\.isChecked\(\)\);/);
});

test('other devices keep the values of their own status', () => {
  const { shown } = setup({ devices: DEVICES() });
  assert.deepEqual(shown('DEVICE0001', null), [null, null], 'rfd did not answer');
  assert.deepEqual(shown('0001D3C99C0001', null, 'HmIP-RF', { RSSI_DEVICE: -60, RSSI_PEER: -61 }), [-60, -61]);
});
