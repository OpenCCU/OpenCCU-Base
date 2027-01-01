// Tests for the interface assignment of BidCos-RF devices (Settings > Control panel >
// BidCos-RF configuration), BidcosRfPage in src/webui/www_source/webui/js/pages/systemconfig/bidcosrfpage.js,
// and the interface names of the device list (model/devicelist.js): assignments to a gateway
// serial rfd does not know, approved serial changes until the restart, their correction and the
// devices read for a serial change (OpenCCU/OpenCCU#4871).
// Run with: node --test tests/webui/test-bidcos-gateway-assignment.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/pages/systemconfig/bidcosrfpage.js'), 'latin1');

// Prototype's String#escapeHTML, which the page uses
const ESCAPE_HTML = "String.prototype.escapeHTML = function() { return this.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };\n";

function gateway(address, name, type = 'RF') {
  return { getAddress: () => address, getUserName: () => name, getGatewayClass: () => type };
}

function setup() {
  const calls = [];
  const sandbox = {
    Class: { create: methods => function () { Object.assign(this, methods); } },
    translateKey: key => ({
      lanGatewayLblStandard: '(Standard)',
      dialogSettingsBidcosRFIFaceAssignmentLblStandard: 'Standard',
      dialogSettingsBidcosRFIFaceAssignmentLblMissing: 'Gateway no longer available',
      bidcosGatewayMigrationPending: 'takes effect at the next restart',
    })[key] || key,
    globalGWClasses: { RF: 'RF', Wired: 'Wired' },
    homematic: (method, args) => { calls.push([method, args]); return true; },
    DeviceList: { updateInterfaceDisplayName() {}, refreshBidCosGateways() {} },
  };
  const page = vm.runInNewContext(ESCAPE_HTML + source + '\nBidcosRfPage;', sandbox);
  // (the rows are sorted and filtered in test-bidcos-gateway-filter.js)
  page.updateAllocationRows = () => {};
  const standard = gateway('LOCAL00001', '');
  const buero = gateway('CCU2GWBUER', 'FLGW_Buero');
  page.m_gateways = [gateway('WIRED00001', '', 'Wired'), buero, gateway('UNNAMED001', '')];
  page.m_defaultGateway = standard;
  // the interfaces rfd uses (Interface.listBidcosInterfaces)
  page.m_knownInterfaces = ['LOCAL00001', 'CCU2GWBUER', 'UNNAMED001'];

  const device = Object.create(page.Device.prototype);
  device.m_gatewayLabel = {};
  device.m_address = 'DEVICE0001';
  device.m_name = 'Leselampe';
  device.setRoaming(false);

  const dialog = new page.EditAssignmentDialog();
  dialog.m_frame = { setTitle() {} };
  dialog.m_roamingCheckbox = { setIsChecked() {}, isChecked: () => false };
  dialog.m_gateways = [standard, buero].map(value => ({ value }));
  dialog.m_gatewaysListbox = {
    add(item) { this.added = item; return this; },
    selectItem(item) { this.selected = item; return this; },
    getSelectedItem() { return this.selected; },
  };
  dialog.close = () => { dialog.closed = true; };
  dialog.setAction(device.saveConfig, device);

  return { page, sandbox, device, dialog, calls, buero, standard };
}

test('the device row keeps the serial separate from the gateway name', () => {
  const { device, dialog, buero, standard } = setup();
  device.setGateway('CCU2GWBUER');
  assert.equal(device.m_gatewayLabel.textContent, 'FLGW_Buero');
  assert.equal(dialog.setDevice(device).getGateway(), buero);

  device.setGateway('LOCAL00001');
  assert.equal(device.m_gatewayLabel.textContent, '(Standard)');
  assert.equal(dialog.setDevice(device).getGateway(), standard);

  device.setGateway('UNNAMED001');
  assert.equal(device.m_gatewayLabel.textContent, 'UNNAMED001');
});

test('a stale serial is labelled and can only be replaced by an explicit choice', () => {
  const { device, dialog, calls } = setup();
  device.setGateway('CCU2GWKELL');
  // rfd reaches a device of an unknown gateway through its default interface
  assert.equal(device.m_gatewayLabel.textContent, 'Standard - Gateway no longer available: CCU2GWKELL');
  assert.equal(device.m_gatewayLabel.className, 'bidcosrf_tablecell bidcosrf_assignment_missing');
  assert.equal(device.getAssignmentState(), 'missing');
  dialog.setDevice(device);
  assert.equal(dialog.m_gatewaysListbox.selected.name, device.m_gatewayLabel.textContent);
  dialog.ok();
  assert.equal(calls.length, 0);
  assert.equal(dialog.closed, undefined);

  dialog.m_gatewaysListbox.selectItem(dialog.m_gateways[1]);
  dialog.ok();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'Interface.setBidcosInterface');
  assert.equal(calls[0][1].interfaceId, 'CCU2GWBUER');
  assert.equal(device.m_gatewayLabel.textContent, 'FLGW_Buero');
  assert.equal(dialog.closed, true);
});

test('the gateways are saved with the button in the footer', () => {
  const { page, sandbox } = setup();
  let footer;
  Object.assign(sandbox, {
    MainMenu: { select() {} },
    setPath() {},
    setFooter(html) { footer = html; },
    InterfaceMonitor: { stop() {} },
    WebUI: { setContent() {} },
  });
  for (const method of ['create', 'loadGateways', 'loadDevices', 'onUpdate', 'updateAllocationHead']) { page[method] = () => {}; }
  page.enter();
  assert.deepEqual(Array.from(footer.matchAll(/onclick='([^']*)'>([^<]*)</g), match => [match[1], match[2]]), [
    ['WebUI.goBack();', 'footerBtnPageBack'],
    ['BidcosRfPage.onApply();', 'dialogSettingsBidCosRFConfBtnSave'],
    ['BidcosRfPage.resetFilters();', 'footerBtnResetFilter'],
  ]);
});

test('Save prompts once and writes only the expressly selected migrations', () => {
  const calls = [];
  const messages = [];
  const devices = [
    { address: 'DEVICE01', interface: 'CCU2GWKELL' },
    { address: 'DEVICE01:1', interface: 'CCU2GWKELL' },
    { address: 'DEVICE02', interface: 'CCU2GWGARA' },
  ];
  const page = vm.runInNewContext(source + '\nBidcosRfPage;', {
    Class: { create: () => function () {} },
    homematic(method, args, callback) {
      if (method === 'BidCoS_RF.getConfigurationRF') return { interfaces: [
        { serialNumber: 'CCU2GWKELL' }, { serialNumber: 'CCU2GWGARA' },
      ] };
      if (method === 'BidCoS_Wired.getConfigurationWired') return null;
      if (method === 'Interface.listDevices') {
        assert.equal(typeof callback, 'function', 'the devices are read asynchronously');
        callback(devices);
        return undefined;
      }
      calls.push({ method, args });
      return true;
    },
    MessageBox: { show(title, message) { messages.push(message); } },
    translateKey: key => key,
    DeviceList: { refreshBidCosGateways() {} },
    WebUI: { enter() {} },
  });
  page.onSourceChanged = () => {};
  page.m_gatewayTableBody = { appendChild() {} };
  page.Gateway = function () {
    let address;
    Object.assign(this, {
      setAddress(value) { address = value; return this; },
      getAddress: () => address,
      getGatewayClass: () => 'RF',
      getUserName: () => 'FLGW_Buero',
      getType: () => 'HMLGW2', getKey: () => '', getIP: () => '192.0.2.1',
      getElement() {}, destroy() {},
    });
    for (const prop of ['GatewayClass', 'Type', 'UserName', 'Key', 'IP']) {
      this['set' + prop] = () => this;
    }
  };
  page.loadGateways();
  page.m_gateways.without = function (removed) {
    return this.filter(gateway => gateway !== removed);
  };
  const [entry, removed] = page.m_gateways;
  page.removeGateway(removed);
  entry.setAddress('CCU2GWBUER');
  let dialog;
  page.GatewayMigrationDialog = function (changes, save) { dialog = { changes, save }; };

  page.onApply();
  assert.equal(dialog.changes.length, 1);
  assert.equal(dialog.changes[0].count, 1);
  assert.equal(calls.length, 0, 'having the dialog open saves nothing');

  dialog.save(false);
  assert.equal(calls[0].args.interfaces[0].migrateFrom, '');
  assert.equal(calls[0].args.interfaces[0].serialNumber, 'CCU2GWBUER');
  assert.equal(messages.pop(), 'bidcosGatewaySerialRestartRequired');
  calls.length = 0;
  page.onApply();
  dialog.save(true);
  assert.equal(calls[0].args.interfaces[0].migrateFrom, 'CCU2GWKELL');
  assert.equal(messages.pop(), 'bidcosGatewaySerialRestartRequired');

  calls.length = 0;
  dialog = null;
  entry.setAddress('CCU2GWGARA');
  page.onApply();
  assert.equal(dialog, null, 'a serial from a removed gateway does not prompt in the same save');
  assert.equal(calls[0].args.interfaces[0].serialNumber, 'CCU2GWGARA');
  assert.equal(calls[0].args.interfaces[0].migrateFrom, '');
  assert.equal(messages.pop(), 'bidcosGatewaySerialRestartRequired');

  calls.length = 0;
  dialog = null;
  entry.setAddress('CCU2GWBUER');
  entry.m_savedAddress = 'CCU2GWBUER';
  page.onApply();
  assert.equal(dialog, null, 'an unchanged serial does not prompt');
  assert.equal(messages.pop(), 'dialogSettingsBidcosRFSaveConfigSucceed');
  assert.equal(calls[0].args.interfaces[0].migrateFrom, '');
});

test('Save changes nothing when the devices cannot be read', () => {
  const calls = [];
  const messages = [];
  const page = vm.runInNewContext(source + '\nBidcosRfPage;', {
    Class: { create: () => function () {} },
    homematic(method, args, callback) {
      if (method === 'Interface.listDevices') { callback(null); return undefined; }
      calls.push(method);
      return true;
    },
    MessageBox: { show(title, message) { messages.push(message); } },
    translateKey: key => key,
  });
  const entry = { getGatewayClass: () => 'RF', getAddress: () => 'CCU2GWBUER', m_savedAddress: 'CCU2GWKELL' };
  page.m_gateways = [entry];
  page.m_savedRfSerials = { CCU2GWKELL: true };
  page.onApply();
  assert.deepEqual(calls, []);
  assert.deepEqual(messages, ['bidcosGatewayMigrationReadError']);
});

test('an approved serial change is shown as pending until rfd uses the new serial', () => {
  const { page, device, buero } = setup();
  buero.m_savedAddress = 'CCU2GWBUER';
  buero.m_migrationSources = ['CCU2GWKELL'];

  // before the restart rfd still uses the old serial
  page.m_knownInterfaces = ['LOCAL00001', 'CCU2GWKELL'];
  device.setGateway('CCU2GWKELL');
  assert.equal(device.m_gatewayLabel.textContent, 'FLGW_Buero (takes effect at the next restart)');
  assert.equal(device.getAssignmentState(), 'pending');
  assert.equal(device.m_gatewayLabel.className, 'bidcosrf_tablecell bidcosrf_assignment_pending');

  // rfd uses the new serial but the device was not taken over
  page.m_knownInterfaces = ['LOCAL00001', 'CCU2GWBUER'];
  device.setGateway('CCU2GWKELL');
  assert.equal(device.getAssignmentState(), 'missing');

  // rfd restarted but could not set up the new gateway: it uses neither serial, so the
  // assignment is no longer pending but can be corrected
  page.m_knownInterfaces = ['LOCAL00001'];
  device.setGateway('CCU2GWKELL');
  assert.equal(device.getAssignmentState(), 'missing');
});

test('nothing is marked as missing before the interfaces of rfd are known', () => {
  const { page, device } = setup();
  page.m_knownInterfaces = null;
  device.setGateway('CCU2GWKELL');
  assert.equal(device.m_gatewayLabel.textContent, 'CCU2GWKELL');
  assert.equal(device.getAssignmentState(), 'gateway');
  // an interface rfd uses which is not a configured LAN gateway (e.g. a USB interface)
  page.m_knownInterfaces = ['LOCAL00001', 'USBIF00001'];
  device.setGateway('USBIF00001');
  assert.equal(device.m_gatewayLabel.textContent, 'USBIF00001');
  assert.equal(device.getAssignmentState(), 'gateway');
});

test('devices of a replaced radio module are reached through the standard interface', () => {
  const { page, device } = setup();
  device.setGateway('OLDMODULE1');
  assert.equal(device.m_gatewayLabel.textContent, 'Standard - Gateway no longer available: OLDMODULE1');
  page.m_defaultGateway = null;
  device.setGateway('OLDMODULE1');
  assert.equal(device.m_gatewayLabel.textContent, 'Gateway no longer available: OLDMODULE1');
});

test('the interfaces of rfd update the gateway column and the hint only when they change', () => {
  const { page, device } = setup();
  page.m_knownInterfaces = null;
  page.m_knownInterfacesKey = null;
  page.m_defaultGateway = null;
  page.Gateway = function () {
    let address;
    this.setAddress = value => { address = value; return this; };
    this.getAddress = () => address;
  };
  page.m_devices = [device];
  page.m_unresolvedHint = { style: { display: 'none' } };
  page.m_unresolvedHintText = {};
  device.setGateway('CCU2GWKELL');
  assert.equal(device.getAssignmentState(), 'gateway');

  page.setKnownInterfaces([
    { address: 'LOCAL00001', isDefault: true },
    { address: 'CCU2GWBUER', isDefault: false },
  ]);
  assert.equal(page.getDefaultGateway().getAddress(), 'LOCAL00001');
  assert.equal(device.getAssignmentState(), 'missing');
  assert.equal(page.m_unresolvedHint.style.display, '');
  assert.equal(page.m_unresolvedHintText.textContent, 'bidcosUnresolvedAssignmentsHint 1');

  const defaultGateway = page.getDefaultGateway();
  device.m_gatewayLabel.textContent = 'unchanged';
  page.setKnownInterfaces([
    { address: 'CCU2GWBUER', isDefault: false },
    { address: 'LOCAL00001', isDefault: true },
  ]);
  assert.equal(device.m_gatewayLabel.textContent, 'unchanged', 'the same interfaces in another order change nothing');
  assert.equal(page.getDefaultGateway(), defaultGateway);
});

test('unresolved assignments are corrected one device after the other and keep their roaming', () => {
  const { page, sandbox, buero } = setup();
  buero.m_savedAddress = 'CCU2GWBUER';
  const pending = [];
  const names = [];
  const messages = [];
  let reloads = 0;
  // the devices rfd returns again after a failed request
  let saved = [{ address: 'DEVICE0002', interface: 'CCU2GWKELL', roaming: false }];
  page.m_unresolvedHint = { style: { display: '' } };
  page.m_unresolvedHintText = {};
  const makeDevice = (address, name, gatewayAddress, roaming) => {
    const device = Object.create(page.Device.prototype);
    device.m_gatewayLabel = {};
    device.m_address = address;
    device.m_name = name;
    device.setRoaming(roaming);
    device.setGateway(gatewayAddress);
    return device;
  };
  page.m_devices = [
    makeDevice('DEVICE0001', 'Lamp', 'CCU2GWKELL', true),
    makeDevice('DEVICE0002', 'Switch', 'CCU2GWKELL', false),
    makeDevice('DEVICE0003', 'Sensor', 'OLDMODULE1', false),
    makeDevice('DEVICE0004', 'Other', 'CCU2GWBUER', false),
  ];
  const groups = page.getUnresolvedGroups();
  assert.deepEqual(JSON.parse(JSON.stringify(groups.map(group => [group.address, group.devices.length]))), [['CCU2GWKELL', 2], ['OLDMODULE1', 1]]);

  // the standard interface first, then the gateways rfd uses with their names
  const targets = page.getAssignmentTargets();
  assert.deepEqual(JSON.parse(JSON.stringify(targets.map(target => [target.address, target.name, target.displayName]))), [
    ['LOCAL00001', 'Standard', 'BidCos-RF'],
    ['CCU2GWBUER', 'FLGW_Buero', 'FLGW_Buero'],
    ['UNNAMED001', 'UNNAMED001', 'UNNAMED001'],
  ]);

  // the page resolves these globals in its context
  sandbox.homematic = (method, args, callback) => { pending.push({ method, args, callback }); };
  sandbox.DeviceList = { updateInterfaceDisplayName: (address, name, serial) => names.push([address, name, serial]), refreshBidCosGateways: callback => { reloads++; callback(saved); } };
  sandbox.MessageBox = { show: (title, message) => messages.push(message) };

  page.correctAssignments([
    { group: groups[0], target: targets[1] },
    { group: groups[1], target: targets[0] },
  ]);
  assert.equal(pending.length, 1, 'only one request at a time');
  assert.deepEqual(JSON.parse(JSON.stringify(pending[0].args)),
    { interface: 'BidCos-RF', deviceId: 'DEVICE0001', interfaceId: 'CCU2GWBUER', roaming: true });
  pending.shift().callback(true);
  assert.equal(page.m_devices[0].m_gatewayLabel.textContent, 'FLGW_Buero');
  assert.deepEqual(names.shift(), ['DEVICE0001', 'FLGW_Buero', 'CCU2GWBUER']);

  assert.equal(pending[0].args.deviceId, 'DEVICE0002');
  assert.equal(pending[0].args.roaming, false);
  page.m_devices[1].m_name = 'Switch <1> & 2';
  pending.shift().callback(null);
  assert.equal(page.m_devices[1].getAssignmentState(), 'missing', 'a failed request keeps the assignment');

  assert.equal(pending[0].args.deviceId, 'DEVICE0003');
  assert.equal(pending[0].args.interfaceId, 'LOCAL00001');
  pending.shift().callback(true);
  assert.equal(page.m_devices[2].m_gatewayLabel.textContent, '(Standard)');
  assert.deepEqual(names.shift(), ['DEVICE0003', 'BidCos-RF', 'LOCAL00001']);
  assert.equal(pending.length, 0);
  assert.equal(reloads, 1, 'rfd may have saved the assignment without an answer');
  assert.deepEqual(messages, ['bidcosUnresolvedAssignmentsFailed Switch &lt;1&gt; &amp; 2'], 'the names are shown as text');
  assert.equal(page.m_unresolvedHintText.textContent, 'bidcosUnresolvedAssignmentsHint 1');
  assert.equal(page.m_unresolvedHint.style.display, '');

  // the answer is lost, but rfd saved the assignment
  page.correctAssignments([{ group: page.getUnresolvedGroups()[0], target: targets[1] }]);
  saved = [{ address: 'DEVICE0002', interface: 'CCU2GWBUER', roaming: true }];
  pending.shift().callback(null);
  assert.equal(page.m_devices[1].m_gatewayLabel.textContent, 'FLGW_Buero');
  assert.equal(page.m_devices[1].getRoaming(), true);
  assert.equal(page.m_unresolvedHint.style.display, 'none', 'no device is left');
});

test('the device list marks a BidCos-RF device of an unknown gateway and keeps it under BidCos-RF in the filter', () => {
  const listSource = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/model/devicelist.js'), 'latin1');
  const pendingInterfaces = [];
  const updated = [];
  const sandbox = {
    Singleton: { create: obj => obj },
    eQ3: { Event: function () {} },
    translateKey: key => (key === 'dialogSettingsBidcosRFIFaceAssignmentLblMissing' ? 'Gateway no longer available' : key),
    globalLGWTypes: { HMLGW2: 'HMLGW2' },
    DeviceListPage: { INTERFACES: [] },
    homematic(method, args, callback) {
      if (method === 'Interface.listDevices') {
        return [
          { address: 'DEVICE0001', interface: 'CCU2GWBUER' },
          { address: 'DEVICE0002', interface: 'CCU2GWKELL' },
          { address: 'DEVICE0003', interface: 'LOCAL00001' },
        ];
      }
      if (method === 'BidCoS_RF.getConfigurationRF') {
        return { interfaces: [{ type: 'HMLGW2', userName: 'FLGW_Buero', serialNumber: 'CCU2GWBUER' }] };
      }
      if (method === 'Interface.listBidcosInterfaces') {
        assert.equal(typeof callback, 'function', 'the interfaces are read asynchronously');
        pendingInterfaces.push(callback);
        return undefined;
      }
      throw new Error('unexpected ' + method);
    },
  };
  sandbox.BidcosRfPage = {
    Gateway: function () {
      const gateway = this;
      for (const prop of ['GatewayClass', 'Type', 'Key', 'IP']) { gateway['set' + prop] = () => gateway; }
      gateway.setUserName = value => { gateway.m_userName = value; return gateway; };
      gateway.setAddress = value => { gateway.m_address = value; return gateway; };
    },
  };
  const list = vm.runInNewContext('String.prototype.escapeHTML = function() { return String(this); };\n' + listSource + '\nDeviceList;', sandbox);
  const names = address => JSON.parse(JSON.stringify(list.loadIfNames({ interface: 'BidCos-RF', address })));

  // until rfd reported its interfaces nothing is marked
  assert.deepEqual(names('DEVICE0002'), { displayName: 'BidCos-RF', filterName: 'BidCos-RF' });
  assert.deepEqual(names('DEVICE0001'), { displayName: 'FLGW_Buero', filterName: 'FLGW_Buero' });

  list.devices = {
    1: {
      interfaceName: 'BidCos-RF', address: 'DEVICE0002', interfaceDisplayName: 'BidCos-RF',
      updateInterfaceDisplayName(name, filterName) { updated.push([name, filterName]); },
    },
  };
  pendingInterfaces.shift()([{ address: 'LOCAL00001' }, { address: 'CCU2GWBUER' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(updated)),
    [['BidCos-RF (Gateway no longer available: CCU2GWKELL)', 'BidCos-RF']]);
  assert.deepEqual(names('DEVICE0003'), { displayName: 'BidCos-RF', filterName: 'BidCos-RF' });
  assert.deepEqual(names('DEVICE0001'), { displayName: 'FLGW_Buero', filterName: 'FLGW_Buero' });

  // a correction in the gateway configuration is kept for later updates of the device
  list.devices = {};
  list.updateInterfaceDisplayName('DEVICE0002', 'FLGW_Buero', 'CCU2GWBUER');
  assert.deepEqual(names('DEVICE0002'), { displayName: 'FLGW_Buero', filterName: 'FLGW_Buero' });

  // a gateway without an own filter entry (e.g. an HM-CFG-LAN) keeps the device under BidCos-RF
  updated.length = 0;
  list.devices = {
    1: {
      interfaceName: 'BidCos-RF', address: 'DEVICE0002',
      updateInterfaceDisplayName(name, filterName) { updated.push([name, filterName]); },
    },
  };
  list.updateInterfaceDisplayName('DEVICE0002', 'Keller CFG-LAN', 'LOCAL00001');
  assert.deepEqual(JSON.parse(JSON.stringify(updated)), [['BidCos-RF', 'BidCos-RF']]);

  // a device that is not in the list read at the start yet gets its gateway name as well
  updated.length = 0;
  list.devices = {
    1: {
      interfaceName: 'BidCos-RF', address: 'DEVICE0009',
      updateInterfaceDisplayName(name, filterName) { updated.push([name, filterName]); },
    },
  };
  list.updateInterfaceDisplayName('DEVICE0009', 'FLGW_Buero', 'CCU2GWBUER');
  assert.deepEqual(JSON.parse(JSON.stringify(updated)), [['FLGW_Buero', 'FLGW_Buero']]);
});

test('the interface filter of the device list uses the filter name of a device', () => {
  const pageSource = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/pages/systemconfig/devicelistpage.js'), 'latin1');
  assert.match(pageSource, /InterfaceFilter\.matchString\(String\(device\.interfaceFilterName \|\| device\.interfaceDisplayName\)\.escapeHTML\(\)\)/);
  const deviceSource = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/model/device.js'), 'latin1');
  assert.match(deviceSource, /this\.interfaceFilterName = data\["interface_filtername"\];/);
  assert.match(deviceSource, /updateInterfaceDisplayName: function\(interfaceDisplayName, filterName\) \{\r\n    this\.interfaceDisplayName = interfaceDisplayName;\r\n    this\.interfaceFilterName = filterName;/);
});

test('a queued correction skips a device that was assigned otherwise meanwhile', () => {
  const { page, sandbox } = setup();
  const pending = [];
  sandbox.homematic = (method, args, callback) => { pending.push({ args, callback }); };
  sandbox.DeviceList = { updateInterfaceDisplayName() {} };
  sandbox.MessageBox = { show() {} };
  page.m_unresolvedHint = { style: {} };
  page.m_unresolvedHintText = {};
  const devices = ['DEVICE0001', 'DEVICE0002'].map(address => {
    const device = Object.create(page.Device.prototype);
    device.m_gatewayLabel = {};
    device.m_address = address;
    device.m_name = address;
    device.setRoaming(false);
    device.setGateway('CCU2GWKELL');
    return device;
  });
  page.m_devices = devices;
  const [group] = page.getUnresolvedGroups();
  page.correctAssignments([{ group, target: { address: 'LOCAL00001', displayName: 'BidCos-RF' } }]);
  // the second device gets another gateway with its own editor before its turn
  devices[1].setGateway('CCU2GWBUER');
  pending.shift().callback(true);
  assert.equal(pending.length, 0, 'the second device is not reassigned');
  assert.equal(devices[1].getGatewayAddress(), 'CCU2GWBUER');
});

test('rfd decides if another assignment was saved while the request of a correction was running', () => {
  const correct = (change, saved) => {
    const { page, sandbox } = setup();
    const pending = [];
    const cached = [];
    sandbox.homematic = (method, args, callback) => { pending.push({ args, callback }); };
    sandbox.DeviceList = {
      updateInterfaceDisplayName: (...args) => cached.push(args),
      // not called if rfd did not answer
      refreshBidCosGateways: callback => { if (saved) { callback([{ address: 'DEVICE0001', ...saved }]); } },
    };
    sandbox.MessageBox = { show() {} };
    page.m_unresolvedHint = { style: {} };
    page.m_unresolvedHintText = {};
    const device = Object.create(page.Device.prototype);
    Object.assign(device, { m_gatewayLabel: {}, m_address: 'DEVICE0001', m_name: 'DEVICE0001' });
    device.setRoaming(false);
    device.setGateway('CCU2GWKELL');
    page.m_devices = [device];
    const [group] = page.getUnresolvedGroups();
    page.correctAssignments([{ group, target: { address: 'LOCAL00001', displayName: 'BidCos-RF' } }]);
    change(device);
    pending.shift().callback(true);
    assert.equal(pending.length, 0);
    return { cached, gateway: device.getGatewayAddress(), roaming: device.getRoaming() };
  };
  assert.deepEqual(correct(() => {}),
    { cached: [['DEVICE0001', 'BidCos-RF', 'LOCAL00001', false]], gateway: 'LOCAL00001', roaming: false });
  const edit = device => { device.setGateway('CCU2GWBUER'); device.setRoaming(true); };
  assert.deepEqual(correct(edit, { interface: 'CCU2GWBUER', roaming: true }),
    { cached: [], gateway: 'CCU2GWBUER', roaming: true });
  assert.deepEqual(correct(edit, { interface: 'LOCAL00001', roaming: false }),
    { cached: [], gateway: 'LOCAL00001', roaming: false }, 'rfd saved the correction last');
  assert.deepEqual(correct(edit, undefined),
    { cached: [], gateway: 'CCU2GWBUER', roaming: true }, 'rfd did not answer');
  // only one of both changed
  assert.deepEqual(correct(device => device.setGateway('CCU2GWBUER'), { interface: 'CCU2GWBUER', roaming: false }),
    { cached: [], gateway: 'CCU2GWBUER', roaming: false });
  assert.deepEqual(correct(device => device.setRoaming(true), { interface: 'CCU2GWKELL', roaming: true }),
    { cached: [], gateway: 'CCU2GWKELL', roaming: true });
});

test('the hint is hidden and no second correction starts while one is running', () => {
  const { page, sandbox, device } = setup();
  const pending = [];
  sandbox.homematic = (method, args, callback) => { pending.push(callback); };
  sandbox.MessageBox = { show() {} };
  page.m_unresolvedHint = { style: {} };
  page.m_unresolvedHintText = {};
  device.setGateway('CCU2GWKELL');
  page.m_devices = [device];
  page.updateUnresolvedHint();
  assert.equal(page.m_unresolvedHint.style.display, '');
  const correct = (result) => {
    const [group] = page.getUnresolvedGroups();
    page.correctAssignments([{ group, target: { address: 'LOCAL00001', displayName: 'BidCos-RF' } }]);
    // the hint has the button to start a correction, also an update of the page does not show it
    assert.equal(page.m_unresolvedHint.style.display, 'none');
    page.refreshAssignments();
    assert.equal(page.m_unresolvedHint.style.display, 'none');
    page.UnresolvedAssignmentDialog = function () { assert.fail('a second correction was offered'); };
    page.onCorrectAssignments();
    assert.equal(pending.length, 1);
    pending.shift()(result);
  };
  correct(false);
  assert.equal(page.m_unresolvedHint.style.display, '', 'a failed correction can be repeated');
  correct(true);
  assert.equal(page.m_unresolvedHint.style.display, 'none');
  assert.equal(device.getGatewayAddress(), 'LOCAL00001');
  // it can be started again afterwards
  let offered = 0;
  page.UnresolvedAssignmentDialog = function () { offered++; };
  device.setGateway('CCU2GWKELL');
  page.onCorrectAssignments();
  assert.equal(offered, 1);
});

test('a correction ends when the page is left', () => {
  for (const result of [true, null]) {
    const { page, sandbox } = setup();
    const pending = [];
    const cached = [];
    const messages = [];
    const reloads = [];
    sandbox.homematic = (method, args, callback) => { pending.push({ args, callback }); };
    sandbox.DeviceList = { updateInterfaceDisplayName: (...args) => cached.push(args), refreshBidCosGateways: callback => { reloads.push(callback); } };
    sandbox.MessageBox = { show: (title, message) => messages.push(message) };
    sandbox.Event = { stopObserving() {} };
    sandbox.$ = element => element;
    page.m_periodicalUpdater = { stop() {} };
    // the rows of the page, built anew each time it is opened
    const open = () => {
      page.m_unresolvedHint = { style: {} };
      page.m_unresolvedHintText = {};
      page.m_gateways = [];
      page.m_devices = ['DEVICE0001', 'DEVICE0002'].map(address => {
        const device = Object.assign(Object.create(page.Device.prototype), { m_gatewayLabel: {}, m_address: address, m_name: address, destroy() {} });
        device.setRoaming(false);
        device.setGateway('CCU2GWKELL');
        return device;
      });
      page.updateUnresolvedHint();
    };
    const target = { address: 'LOCAL00001', displayName: 'BidCos-RF' };
    open();
    page.correctAssignments([{ group: page.getUnresolvedGroups()[0], target }]);
    assert.equal(pending.length, 1);
    page.destroy();
    open();
    assert.equal(page.m_unresolvedHint.style.display, '', 'the remaining devices can be corrected');
    const [first, second] = page.m_devices;
    first.setGateway('CCU2GWBUER');
    // a new correction is not mixed up with the old one
    page.correctAssignments([{ group: page.getUnresolvedGroups()[0], target }]);
    assert.deepEqual(pending.map(request => request.args.deviceId), ['DEVICE0001', 'DEVICE0002']);
    pending.shift().callback(result);
    assert.equal(pending.length, 1, 'the old correction does not go on');
    assert.deepEqual([cached.length, messages.length], [0, 0]);
    assert.equal(reloads.length, 1, 'rfd knows the last saved assignment, also after an error');
    assert.equal(first.getGatewayAddress(), 'CCU2GWBUER');
    // the page that was opened again shows it as well
    reloads[0]([{ address: 'DEVICE0001', interface: 'LOCAL00001', roaming: true }]);
    assert.equal(first.getGatewayAddress(), 'LOCAL00001');
    assert.equal(first.getRoaming(), true);
    assert.equal(page.m_unresolvedHint.style.display, 'none', 'the new correction is still running');
    pending.shift().callback(true);
    assert.equal(second.getGatewayAddress(), 'LOCAL00001');
    assert.deepEqual(cached, [['DEVICE0002', 'BidCos-RF', 'LOCAL00001', false]]);
  }
});

test('the page reads the assignments with the device list, which ignores outdated answers', () => {
  const { page, sandbox } = setup();
  const model = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/model/devicelist.js'), 'latin1');
  const pending = [];
  Object.assign(sandbox, {
    Singleton: { create: methods => methods },
    eQ3: { Event: function () {} },
    homematic: (method, args, callback) => { if (method === 'Interface.listDevices') { pending.push(callback); } },
  });
  const DeviceList = vm.runInNewContext(`${model}\nDeviceList;`, sandbox);
  DeviceList.devices = {};
  sandbox.DeviceList = DeviceList;
  DeviceList.listDevices = () => Object.assign([{ interfaceName: 'BidCos-RF', name: 'Leselampe', address: 'DEVICE0001', getThumbnailHTML: () => '' }],
    { ex_sortBy() { return this; } });
  page.Device = function () {
    return Object.assign(Object.create(this), { m_gatewayLabel: {}, setName() { return this; }, setImageHtml() { return this; },
      setAddress(address) { this.m_address = address; return this; }, getElement() {} });
  };
  Object.assign(page.Device.prototype, setup().page.Device.prototype);
  page.m_allocationTableBody = { appendChild() {} };
  page.m_unresolvedHint = { style: {} };
  page.m_unresolvedHintText = {};
  const answer = (serial, roaming) => [{ address: 'DEVICE0001', interface: serial, roaming }];
  // opened while a correction of an earlier visit is still running, whose recovery is answered first
  page.loadDevices();
  page.reloadAssignments();
  const [opened, recovery] = pending.splice(0);
  recovery(answer('CCU2GWBUER', true));
  opened(answer('CCU2GWKELL', false));
  const [row] = page.m_devices;
  assert.deepEqual([row.getGatewayAddress(), row.getRoaming()], ['CCU2GWBUER', true]);
  // an assignment saved before the answer arrives: it is read again
  page.loadDevices();
  DeviceList.updateInterfaceDisplayName('DEVICE0001', 'BidCos-RF', 'LOCAL00001', false);
  const last = pending.pop();
  pending.splice(0).forEach(callback => callback(answer('CCU2GWBUER', true)));
  last(answer('LOCAL00001', false));
  assert.equal(page.m_devices[0].getGatewayAddress(), 'LOCAL00001');
  // the assignments cannot be read: the page reads them again with its next update
  const update = connected => {
    sandbox.homematic = (method, args, callback) => {
      if (method === 'Interface.listDevices') { pending.push(callback); }
      if (method === 'Interface.listBidcosInterfaces') { callback(connected ? [{ address: 'LOCAL00001' }] : null); }
    };
    page.m_gateways = [];
    page.onUpdate();
  };
  pending.length = 0;
  page.reloadAssignments();
  pending.pop()(null);
  update(false);
  assert.equal(pending.length, 0, 'rfd does not answer');
  update(true);
  assert.equal(pending.length, 1);
  pending.pop()(answer('CCU2GWBUER', false));
  assert.equal(page.m_devices[0].getGatewayAddress(), 'CCU2GWBUER');
  update(true);
  assert.equal(pending.length, 0, 'nothing is left to read');
});

test('the editor of a device keeps an interface rfd uses that is not in the gateway list', () => {
  const { page, device, dialog } = setup();
  page.m_knownInterfaces = ['LOCAL00001', 'CCU2GWBUER', 'USBIF00001'];
  device.setGateway('USBIF00001');
  dialog.setDevice(device);
  assert.equal(dialog.m_gatewaysListbox.selected.name, 'USBIF00001');
  assert.equal(dialog.getGateway().getAddress(), 'USBIF00001');

  // a serial rfd does not know still needs an explicit choice
  device.setGateway('CCU2GWKELL');
  dialog.setDevice(device);
  assert.equal(dialog.getGateway(), null);
});

function applySetup() {
  const pending = [];
  const saves = [];
  const sandbox = {
    Class: { create: () => function () {} },
    homematic(method, args, callback) {
      if (method === 'Interface.listDevices') { pending.push(callback); return undefined; }
      saves.push(method);
      return true;
    },
    MessageBox: { show() {} },
    translateKey: key => key,
    DeviceList: { refreshBidCosGateways() {} },
    WebUI: { enter() {} },
  };
  const page = vm.runInNewContext(source + '\nBidcosRfPage;', sandbox);
  const entry = {
    getGatewayClass: () => 'RF', getAddress: () => 'CCU2GWBUER', m_savedAddress: 'CCU2GWKELL',
    getType: () => 'HMLGW2', getUserName: () => 'Bureau', getKey: () => '', getIP: () => '',
  };
  page.m_gateways = [entry];
  page.m_savedRfSerials = { CCU2GWKELL: true };
  return { page, pending, saves };
}

test('a late answer to Save changes nothing once the page was left', () => {
  const { page, pending, saves } = applySetup();
  page.onApply();
  assert.equal(pending.length, 1);
  // leaving the page empties the gateway list
  page.m_periodicalUpdater = { stop() {} };
  page.m_gateways = [];
  page.m_devices = [];
  page.m_configGeneration++;
  pending.shift()([]);
  assert.deepEqual(saves, [], 'an empty gateway list was saved');
});

test('Save decides anew when the gateways were edited during the read', () => {
  const { page, pending, saves } = applySetup();
  page.onApply();
  page.m_configGeneration++;
  pending.shift()([]);
  assert.deepEqual(saves, []);
  page.onApply();
  pending.shift()([]);
  assert.deepEqual(saves, ['BidCoS_RF.setConfigurationRF', 'BidCoS_Wired.setConfigurationWired']);
});

test('a gateway assignment rfd could not save keeps the dialog open with a message', () => {
  const { page, sandbox, device, dialog } = setup();
  const messages = [];
  sandbox.homematic = () => null;
  sandbox.MessageBox = { show: (title, message) => messages.push(message) };
  device.setGateway('CCU2GWKELL');
  dialog.setDevice(device);
  dialog.m_gatewaysListbox.selectItem(dialog.m_gateways[1]);
  dialog.ok();
  assert.deepEqual(messages, ['bidcosAssignmentSaveError']);
  assert.equal(dialog.closed, undefined, 'the dialog stays open');
  assert.equal(device.getGatewayAddress(), 'CCU2GWKELL', 'the row keeps the previous gateway');

  // the answer is lost, but rfd saved the assignment
  page.m_devices = [device];
  sandbox.DeviceList.refreshBidCosGateways = callback => callback([{ address: 'DEVICE0001', interface: 'CCU2GWBUER', roaming: true }]);
  dialog.ok();
  assert.equal(device.getGatewayAddress(), 'CCU2GWBUER', 'the row shows what rfd saved');
  assert.equal(device.getRoaming(), true);
});
