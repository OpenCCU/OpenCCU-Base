'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/webui/www_source/webui/js/pages/systemconfig/bidcosrfpage.js'), 'latin1');

function gateway(address, name, type = 'RF') {
  return { getAddress: () => address, getUserName: () => name, getGatewayClass: () => type };
}

function setup() {
  const calls = [];
  const page = vm.runInNewContext(source + '\nBidcosRfPage;', {
    Class: { create: methods => function () { Object.assign(this, methods); } },
    translateKey: key => ({
      lanGatewayLblStandard: '(Standard)',
      dialogSettingsBidcosRFIFaceAssignmentLblMissing: 'Assignment error: Unknown gateway serial number',
    })[key] || key,
    homematic: (method, args) => { calls.push([method, args]); return true; },
    DeviceList: { updateInterfaceDisplayName() {} },
  });
  const standard = gateway('LOCAL00001', '');
  const buero = gateway('CCU2GWBUER', 'FLGW_Buero');
  page.m_gateways = [gateway('WIRED00001', '', 'Wired'), buero, gateway('UNNAMED001', '')];
  page.m_defaultGateway = standard;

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

  return { device, dialog, calls, buero, standard };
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
  assert.equal(device.m_gatewayLabel.textContent, 'Assignment error: Unknown gateway serial number: CCU2GWKELL');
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

test('Apply prompts once and writes only the expressly selected migrations', () => {
  const calls = [];
  const messages = [];
  const devices = [
    { address: 'DEVICE01', interface: 'CCU2GWKELL' },
    { address: 'DEVICE01:1', interface: 'CCU2GWKELL' },
    { address: 'DEVICE02', interface: 'CCU2GWGARA' },
  ];
  const page = vm.runInNewContext(source + '\nBidcosRfPage;', {
    Class: { create: () => function () {} },
    homematic(method, args) {
      if (method === 'Interface.listDevices') return devices;
      calls.push({ method, args });
      return true;
    },
    MessageBox: { show(title, message) { messages.push(message); } },
    translateKey: key => key,
    DeviceList: { refreshBidCosGateways() {} },
    WebUI: { enter() {} },
  });
  const entry = Object.assign(gateway('CCU2GWBUER', 'FLGW_Buero'), {
    m_savedAddress: 'CCU2GWKELL',
    getType: () => 'HMLGW2', getKey: () => '', getIP: () => '192.0.2.1',
  });
  page.m_gateways = [entry];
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
  entry.m_savedAddress = 'CCU2GWBUER';
  page.onApply();
  assert.equal(dialog, null, 'an unchanged serial does not prompt');
  assert.equal(messages.pop(), 'dialogSettingsBidcosRFSaveConfigSucceed');
  assert.equal(calls[0].args.interfaces[0].migrateFrom, '');
});
