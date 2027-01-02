#!/usr/bin/env node
// Tests for the progress of firmware transfers to HmIP devices in the device
// firmware overview, src/webui/www/config/ic_fwtransfer.tcl. It is read from
// the log of the HmIP server, because the XML-RPC interface only knows that a
// transfer runs (OpenCCU/OpenCCU-Base#573, which also has the log lines).
// The procs are run with tclsh; these tests are skipped without tclsh.
// Run with: node --test tests/webui/test-firmware-transfer.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const zlib = require('node:zlib');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const TRANSFER = path.join(WWW, 'config', 'ic_fwtransfer.tcl');
const CGI = path.join(WWW, 'config', 'ic_deviceFirmwareOverview.cgi');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const SKIP = TCLSH ? false : 'no tclsh installed';

const AP = '3014F711A0001F5F298D835F';
const SGTIN_A = '3014F711A000365F29A5BB70';
const SGTIN_B = '3014F711A000365F29A5BB71';
const A = '365F29A5BB70';
const SUBSYSTEM = 'DeviceBackgroundUpdateSubsystem INFO ';
const HANDLER = 'handler.PermanentListenerUnicastHandler DEBUG';

function line(time, logger, message, ap = AP) {
  return `2026-12-27 ${time}:27,198 de.eq3.cbcs.server.core.otau.${logger} [vert.x-eventloop-thread-6] AP ${ap}: ${message} `;
}
const handler = (time, event, devices = [SGTIN_A], ap = AP) =>
  line(time, SUBSYSTEM, `OTAU RF Handler 7c567a47-da53-4118-b6f8-f84e856d483c ${event} for device(s) [${devices.join(', ')}]`, ap);
const confirmed = (time, next, size = 99540, sgtin = SGTIN_A) =>
  line(time, HANDLER, `Event: Device ${sgtin} acknowledged update frame(s). Current 0 - next Expected ${next} of image size ${size}`);
const unreachable = (time, sgtin = SGTIN_A) =>
  line(time, HANDLER, `Backend Notification: Device ${sgtin} is unreachable`);
const dutyCycle = (time, ap = AP) =>
  line(time, HANDLER, 'AccessPoint duty cycle exceeds threshold of 50.0 will suspend handler', ap);

const address = (sgtin) => sgtin.slice(-14);

// The HTML code for the devices. logs: content by suffix of the file name.
function html(logs, sgtins = [SGTIN_A]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'firmware-transfer-'));
  try {
    const log = path.join(dir, 'hmserver.log');
    for (const [suffix, lines] of Object.entries(Array.isArray(logs) ? { '': logs } : logs)) {
      const text = lines.join('\n') + '\n';
      fs.writeFileSync(log + suffix, suffix.endsWith('.gz') ? zlib.gzipSync(text) : text);
    }
    const script = path.join(dir, 'run.tcl');
    fs.writeFileSync(script, `
      source {${TRANSFER}}
      set FWTRANSFER_LOG {${log}}
      foreach address {${sgtins.map(address).join(' ')}} { puts [fwtransfer_getHTML $address] }
    `);
    const result = childProcess.spawnSync(TCLSH, [script], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    // the lines are kept together in one element
    const out = result.stdout.split('\n').slice(0, sgtins.length).map((text) => {
      if (text === '') return text;
      const match = text.match(/^<div style="white-space:nowrap;">(.+)<\/div>$/);
      assert.ok(match, text);
      return match[1];
    });
    return Array.isArray(logs) && sgtins.length === 1 ? out[0] : out;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const progress = (percent, bytes, size) => `<div>${percent} % (${bytes} / ${size} Bytes)</div>`;
const label = (name, time) => `<div>\${lblDeviceFwTransfer${name}} 27.12.2026 ${time}</div>`;

test('a running transfer shows the position and the last confirmation', { skip: SKIP }, () => {
  assert.ok(address(SGTIN_A).endsWith(A));
  assert.equal(html([handler('10:00', 'started'), confirmed('10:01', 30), confirmed('10:35', 36450, 101864)]),
    progress(35, 36450, 101864) + label('Confirmed', '10:35'));
});

test('nothing is shown without lines of the device or without a log', { skip: SKIP }, () => {
  assert.equal(html([]), '');
  assert.deepEqual(html({}), ['']);
  assert.equal(html([handler('10:00', 'started', [SGTIN_B]), confirmed('10:01', 30, 99540, SGTIN_B)]), '');
  // started, but nothing confirmed yet
  assert.equal(html([handler('10:00', 'started')]), '');
});

test('a pause names the duty cycle only if the log does', { skip: SKIP }, () => {
  const start = [handler('10:00', 'started'), confirmed('10:01', 9954)];
  const shown = (pause) => progress(10, 9954, 99540) + pause + label('Confirmed', '10:01');
  assert.equal(html([...start, dutyCycle('10:05'), handler('10:05', 'suspended')]), shown(label('PausedDutyCycle', '10:05')));
  assert.equal(html([...start, handler('10:05', 'suspended')]), shown(label('Paused', '10:05')));
  assert.equal(html([...start, dutyCycle('10:05', 'OTHER'), handler('10:05', 'suspended')]), shown(label('Paused', '10:05')));
  // the reason of an earlier pause does not stay
  assert.equal(html([...start, dutyCycle('10:05'), handler('10:05', 'suspended'), handler('10:30', 'continues'),
    handler('10:40', 'suspended')]), shown(label('Paused', '10:40')));
  assert.equal(html([...start, dutyCycle('10:05'), handler('10:05', 'suspended'), handler('10:30', 'continues')]), shown(''));
});

test('an interruption names an unreachable device', { skip: SKIP }, () => {
  const start = [handler('10:00', 'started'), confirmed('10:01', 9954)];
  const shown = (text) => progress(10, 9954, 99540) + text + label('Confirmed', '10:01');
  assert.equal(html([...start, unreachable('10:10'), handler('10:11', 'aborted')]), shown(label('Unreachable', '10:11')));
  assert.equal(html([...start, unreachable('10:10', SGTIN_B), handler('10:11', 'aborted')]), shown(label('Interrupted', '10:11')));
  assert.equal(html([...start, unreachable('10:10'), handler('10:11', 'aborted'), handler('10:20', 'started')]), shown(''));
});

test('each device of a multicast transfer has its own position', { skip: SKIP }, () => {
  const both = [SGTIN_A, SGTIN_B];
  const multicast = (time, next, sgtin) =>
    line(time, 'handler.PermanentListenerMulticastHandler DEBUG',
      `OTAU Transaction: Device ${sgtin} missed update frame(s). Current 0 - Expected ${next} of image size 55600`);
  assert.deepEqual(html([handler('10:00', 'started', both), multicast('10:01', 14310, SGTIN_A), multicast('10:02', 27800, SGTIN_B)], both), [
    progress(25, 14310, 55600) + label('Confirmed', '10:01'),
    progress(50, 27800, 55600) + label('Confirmed', '10:02'),
  ]);
});

test('the rotated logs are read from the oldest to the newest', { skip: SKIP }, () => {
  assert.deepEqual(html({
    '.2.gz': [handler('08:00', 'started'), confirmed('08:01', 9954)],
    '.1.gz': [confirmed('09:00', 19908), handler('09:10', 'suspended')],
    '': ['2026-12-27 09:20:00,000 de.eq3.other INFO  [main] something else'],
  }), [progress(20, 19908, 99540) + label('Paused', '09:10') + label('Confirmed', '09:00')]);
  // the start of the transfer is in none of them any more
  assert.deepEqual(html({ '.1': [confirmed('09:00', 19908)], '': [confirmed('10:00', 29862)] }),
    [progress(30, 29862, 99540) + label('Confirmed', '10:00')]);
});

test('a complete transfer is not shown for the next firmware', { skip: SKIP }, () => {
  const complete = [handler('08:00', 'started'), confirmed('09:00', 99540)];
  assert.equal(html(complete), '');
  assert.equal(html([...complete, handler('10:00', 'started')]), '');
  assert.equal(html([...complete, handler('10:00', 'started'), confirmed('10:01', 1000, 100000)]),
    progress(1, 1000, 100000) + label('Confirmed', '10:01'));
});

test('a line without the size keeps the known one', { skip: SKIP }, () => {
  const short = line('10:05', HANDLER, `OTAU Transaction: Device ${SGTIN_A} acknowledged continue. Current 0 - next Expected 49770`);
  assert.equal(html([confirmed('10:00', 30), short]), progress(50, 49770, 99540) + label('Confirmed', '10:05'));
  assert.equal(html([short]), '');
});

test('unexpected lines are ignored and never reach the page', { skip: SKIP }, () => {
  const evil = '<script>alert(1)</script>';
  assert.equal(html([
    confirmed('10:00', 9954),
    confirmed('10:01', 5, 0),
    handler('10:03', 'exploded'),
    handler('10:04', 'suspended', [`${evil}${SGTIN_A}`, '[exit]', '$x', '{']),
    `${evil} ${confirmed('10:05', 77)}`,
    confirmed('10:06', evil),
    'Handler } { for device(s) ["',
  ]), progress(10, 9954, 99540) + label('Confirmed', '10:00'));
});

test('the device firmware overview shows the progress and has its texts', () => {
  const cgi = fs.readFileSync(CGI, 'latin1');
  assert.match(cgi, /sourceOnce ic_fwtransfer\.tcl/);
  assert.match(cgi, /lblDeviceFwDeliverFwImage\}<\/div>\[fwtransfer_getHTML \$dev_descr\(ADDRESS\)\]/);
  const labels = new Set(fs.readFileSync(TRANSFER, 'latin1').match(/lblDeviceFwTransfer\w+/g));
  assert.equal(labels.size, 5);
  for (const lang of ['de', 'en']) {
    const texts = fs.readFileSync(path.join(WWW, 'webui', 'js', 'lang', lang, 'translate.lang.label.js'), 'latin1');
    for (const name of labels) assert.equal(texts.split(`"${name}"`).length, 2, `${lang}: ${name}`);
  }
});
