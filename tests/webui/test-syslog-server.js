#!/usr/bin/env node
// Tests for the syslog server address check of the logging settings in
// src/webui/www/config/cp_maintenance.cgi: isSyslogServerValid() in the
// browser and is_valid_logserver on the server side. The address is written
// to /etc/config/syslog, which the init scripts source as shell script, so
// only an empty value, an IPv4 address, an IPv6 address (in brackets if a
// port follows) or a host name, each optionally with :port, may pass.
// Both implementations are run against the same cases; the Tcl part is
// skipped when no tclsh is installed.
// Run with: node --test tests/webui/test-syslog-server.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'config', 'cp_maintenance.cgi');
const SOURCE = fs.readFileSync(FILE, 'utf8');

// Returns the text from startMarker up to and including the first closing
// after it.
function extract(startMarker, closing) {
  const start = SOURCE.indexOf(startMarker);
  assert.ok(start >= 0, startMarker + ' not found');
  const end = SOURCE.indexOf(closing, start);
  assert.ok(end > start, 'end of ' + startMarker + ' not found');
  return SOURCE.slice(start, end + closing.length);
}

const VALID = [
  '',
  '192.168.1.10',
  '0.0.0.0',
  '255.255.255.255',
  '192.168.1.10:514',
  '10.0.0.1:1',
  '10.0.0.1:65535',
  'syslog',
  'syslog.local',
  'my-syslog.example.com',
  'syslog.example.com.',
  'syslog.example.com.:514',
  'nas01:514',
  '1nas.example.com',
  '::1',
  'fd00::10',
  '2001:db8:0:0:0:0:0:1',
  '::ffff:192.168.1.10',
  '[fd00::10]',
  '[fd00::10]:514',
  '[::1]:1514',
];

const INVALID = [
  '192.168.1234',
  '192.168.1.256',
  '192.168.1',
  '192.168.1.1.1',
  '192.168.01.1',
  '1.2.3',
  '10.0.0.1:0',
  '10.0.0.1:65536',
  '10.0.0.1:',
  '10.0.0.1:abc',
  ':514',
  'host.123',
  '-syslog',
  'syslog-',
  'sys_log',
  'sys log',
  'host..local',
  '.local',
  '.',
  'syslog..',
  '192.168.1.10.',
  'host.123.',
  'a'.repeat(64) + '.local',
  'fd00::10:514:1:2:3:4:5:6',
  '1::2::3',
  '2001:db8:0:0:0:0:0:1:2',
  '2001:db8:0:0:0:0:1',
  'fd00::g',
  '[fd00::10]:',
  '[fd00::10]:70000',
  '[192.168.1.10]:514',
  '::ffff:192.168.1.256',
  '192.168.1.10;reboot',
  '$(reboot)',
  '`reboot`',
  '192.168.1.10 && reboot',
  '192.168.1.10\nLOGLEVEL_REGA=0',
  '"192.168.1.10"',
  "'192.168.1.10'",
  'host|reboot',
];

function loadJs() {
  const code = [
    extract('      isSyslogIPv4 = function(host) {', '\n      };'),
    extract('      isSyslogIPv6 = function(host) {', '\n      };'),
    extract('      isSyslogHostname = function(host) {', '\n      };'),
    extract('      isSyslogServerValid = function(value) {', '\n      };'),
  ].join('\n');
  const context = {};
  vm.createContext(context);
  vm.runInContext(code, context);
  return context;
}

test('isSyslogServerValid() accepts valid addresses', () => {
  const js = loadJs();
  for (const value of VALID) {
    assert.equal(js.isSyslogServerValid(value), true, JSON.stringify(value));
  }
});

test('isSyslogServerValid() rejects invalid addresses and shell code', () => {
  const js = loadJs();
  for (const value of INVALID) {
    assert.equal(js.isSyslogServerValid(value), false, JSON.stringify(value));
  }
});

test('apply_logging() checks, trims and encodes the address', () => {
  const text = extract('      apply_logging = function() {', '\n      }\n');
  assert.match(text, /if \(!isSyslogServerValid\(logServer\)\) \{/);
  assert.match(text, /replace\(\/\^\\s\+\|\\s\+\$\/g, ""\)/);
  assert.match(text, /"&log_server="\+encodeURIComponent\(logServer\)/);
});

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();

test('is_valid_logserver gives the same results as isSyslogServerValid()',
  { skip: TCLSH ? false : 'no tclsh installed' }, () => {
    const procs = [
      extract('proc is_valid_logserver_ipv4 {host} {', '\n}'),
      extract('proc is_valid_logserver_ipv6 {host} {', '\n}'),
      extract('proc is_valid_logserver_hostname {host} {', '\n}'),
      extract('proc is_valid_logserver {value} {', '\n}'),
    ].join('\n');
    const cases = VALID.map((v) => [v, 1]).concat(INVALID.map((v) => [v, 0]));
    // pass the values hex encoded, so that no quoting is needed
    const hex = (s) => Buffer.from(s, 'utf8').toString('hex');
    const script = procs + '\n' +
      'foreach {value expected} {' +
      cases.map(([v, e]) => '{' + hex(v) + '} ' + e).join(' ') + '} {\n' +
      '  set value [binary format H* $value]\n' +
      '  puts "v[binary encode hex $value] [is_valid_logserver $value] $expected"\n' +
      '}\n';
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'syslog-server-'));
    const scriptFile = path.join(dir, 'check.tcl');
    fs.writeFileSync(scriptFile, script);
    const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'utf8' });
    fs.rmSync(dir, { recursive: true, force: true });
    assert.equal(result.status, 0, result.stderr);
    const lines = result.stdout.trim().split('\n');
    assert.equal(lines.length, cases.length);
    for (const line of lines) {
      const [value, got, expected] = line.split(' ');
      assert.equal(got, expected, JSON.stringify(Buffer.from(value.slice(1), 'hex').toString('utf8')));
    }
  });
