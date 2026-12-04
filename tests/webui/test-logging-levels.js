#!/usr/bin/env node
// Tests for the log levels of rfd (BidCos-RF) and hs485d (BidCos-Wired) in
// the logging settings, src/webui/www/config/cp_maintenance.cgi. The levels
// were read only from the running service. Without a radio module rfd does
// not run (nor hs485d without a wired gateway), so the settings showed
// "log everything" (the first entry) instead of the level stored in
// /etc/config/syslog, and saving the settings stored it
// (OpenCCU/OpenCCU#1133). get_log_level is run with tclsh and a stubbed
// XML-RPC interface; the test is skipped without tclsh.
// Run with: node --test tests/webui/test-logging-levels.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const CGI = path.join(WWW, 'config', 'cp_maintenance.cgi');
const COMMON = path.join(WWW, 'tcl', 'eq3_old', 'common.tcl');
const SOURCE = fs.readFileSync(CGI, 'utf8');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const SKIP = TCLSH ? false : 'no tclsh installed';

// A proc of a Tcl file (up to the closing brace at the start of a line).
function tclProc(source, name) {
  const match = source.match(new RegExp('^proc ' + name + ' \\{[^\\n]*\\n[\\s\\S]*?\\n\\}\\n', 'm'));
  assert.ok(match, 'proc ' + name + ' not found');
  return match[0];
}

// Runs get_log_level for rfd and hs485d. running: the levels of the running
// services ({ rfd: 2 }), the others refuse the connection; syslog: the
// content of /etc/config/syslog (null: no file).
function logLevels({ running = {}, syslog = null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logging-levels-'));
  const syslogFile = path.join(dir, 'syslog');
  if (syslog !== null) fs.writeFileSync(syslogFile, syslog);
  const script = `
    ${tclProc(fs.readFileSync(COMMON, 'latin1'), 'read_var')}
    rename read_var real_read_var
    proc read_var {filename varname} {
      if {$filename != "/etc/config/syslog"} { error "unexpected file $filename" }
      return [real_read_var ${JSON.stringify(syslogFile)} $varname]
    }
    array set RUNNING {${Object.entries(running).map(([name, level]) => `${name} {${level}}`).join(' ')}}
    proc xmlrpc {url method args} {
      global RUNNING
      if {$method != "logLevel" || $args != ""} { error "unexpected call $method $args" }
      set service [expr {$url == "bin://127.0.0.1:2001" ? "rfd" : "hs485d"}]
      if {![info exists RUNNING($service)]} { error "connection refused" }
      return $RUNNING($service)
    }
    ${tclProc(SOURCE, 'get_log_level')}
    puts [list [get_log_level bin://127.0.0.1:2001 LOGLEVEL_RFD] [get_log_level bin://127.0.0.1:2000 LOGLEVEL_HS485D]]
  `;
  const scriptFile = path.join(dir, 'run.tcl');
  fs.writeFileSync(scriptFile, script);
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  const [rfd, hs485d] = result.stdout.trim().split(' ').map(Number);
  return { rfd, hs485d };
}

const SYSLOG = 'LOGHOST=\nLOGLEVEL_RFD=4\nLOGLEVEL_HS485D=2\nLOGLEVEL_REGA=2\nLOGLEVEL_HMIP=ERROR\n';

test('the level of a running service is shown', { skip: SKIP }, () => {
  assert.deepEqual(logLevels({ running: { rfd: 1, hs485d: 5 }, syslog: SYSLOG }), { rfd: 1, hs485d: 5 });
});

test('without the service, the level stored in /etc/config/syslog is shown', { skip: SKIP }, () => {
  // e.g. without a radio module or a wired gateway
  assert.deepEqual(logLevels({ syslog: SYSLOG }), { rfd: 4, hs485d: 2 });
  assert.deepEqual(logLevels({ running: { hs485d: 1 }, syslog: SYSLOG }), { rfd: 4, hs485d: 1 });
});

test('without the service and a stored level, errors only (5) is shown', { skip: SKIP }, () => {
  assert.deepEqual(logLevels({}), { rfd: 5, hs485d: 5 });
  assert.deepEqual(logLevels({ syslog: 'LOGLEVEL_RFD=\nLOGLEVEL_HS485D=x\n' }), { rfd: 5, hs485d: 5 });
});

test('the settings show the levels of rfd and hs485d with get_log_level', () => {
  for (const [select, call] of [
    ['log_rfd', 'get_log_level $RFD_URL LOGLEVEL_RFD'],
    ['log_hs485d', 'get_log_level $HS485D_URL LOGLEVEL_HS485D'],
  ]) {
    const index = SOURCE.indexOf('cgi_select ' + select + '=');
    assert.ok(index > 0, select + ' not found');
    const before = SOURCE.slice(SOURCE.lastIndexOf('table_data', index), index);
    assert.ok(before.includes('set cur_level [' + call + ']'), select + ': ' + before);
  }
  // no level of rfd or hs485d is read from the service alone
  assert.doesNotMatch(SOURCE, /set cur_level \[xmlrpc \$(RFD|HS485D)_URL logLevel\]/);
});

test('every level get_log_level can return is an entry of the settings', () => {
  const levels = [...SOURCE.match(/array set LOGLEVELS \{([\s\S]*?)\n\}/)[1].matchAll(/^\s*(\d+) /gm)].map((match) => match[1]);
  assert.ok(levels.includes('5'), 'default level 5 is no entry: ' + levels);
});
