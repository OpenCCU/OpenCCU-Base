#!/usr/bin/env node
// Tests for switching the internet check in the advanced settings,
// src/webui/www/config/cp_advancedsettings.cgi: monit does not resume the check
// by a reload after it was switched on again (OpenCCU/OpenCCU#3164). The Tcl
// proc is run with tclsh and a stubbed monit; its tests are skipped without
// tclsh.
// Run with: node --test tests/webui/test-internet-check.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const CGI = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'config', 'cp_advancedsettings.cgi');
const SOURCE = fs.readFileSync(CGI, 'latin1');
const PROC = SOURCE.match(/^proc update_monit \{[^\n]*\n[\s\S]*?\n\}\n/m)[0];

const probe = childProcess.spawnSync('tclsh', [], { input: 'exit 0\n' });
const SKIP = (!probe.error && probe.status === 0) ? false : 'no tclsh installed';

// Runs update_monit with a stubbed monit, returns its result and the call.
function updateMonit(switchedOn, exit = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'internet-check-'));
  try {
    const monit = path.join(dir, 'monit');
    const calls = path.join(dir, 'calls');
    fs.writeFileSync(monit, `#!/bin/sh\necho "$*" >>'${calls}'\nexit ${exit}\n`, { mode: 0o755 });
    const script = PROC.replace('/usr/bin/monit', monit) + `puts -nonewline [update_monit ${switchedOn}]\n`;
    const result = childProcess.spawnSync('tclsh', [], { input: script, encoding: 'latin1' });
    assert.equal(result.status, 0, result.stderr);
    return { output: result.stdout, calls: fs.readFileSync(calls, 'utf8') };
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

test('monit resumes the check after it was switched on, without a reload', { skip: SKIP }, () => {
  assert.deepEqual(updateMonit(1), { output: '', calls: 'monitor internetCheck\n' });
});

test('monit is reloaded after all other changes', { skip: SKIP }, () => {
  assert.deepEqual(updateMonit(0), { output: '', calls: 'reload\n' });
});

test('an error of monit is reported', { skip: SKIP }, () => {
  assert.match(updateMonit(1, 1).output, /^error monit monitor internetCheck: /);
  assert.match(updateMonit(0, 1).output, /^error monit reload: /);
});

test('a changed setting is applied when it is saved', () => {
  const save = SOURCE.slice(SOURCE.indexOf('proc action_save_settings {} {'));
  const compared = save.indexOf('set inetcheckChanged [expr {[file exists $INETCHECKFILENAME] != $inetcheckDisabled}]');
  assert.ok(compared > 0);
  assert.ok(compared < save.indexOf('[createfile $INETCHECKFILENAME]'), 'compared before the file is changed');
  // in the background: without a connection the script takes some seconds
  assert.match(save, /if \{\$inetcheckChanged\} \{\n\s*catch \{exec \/bin\/checkInternet >\/dev\/null 2>\/dev\/null &\}\n/);
  assert.match(save, /update_monit \[expr \{\$inetcheckChanged && !\$inetcheckDisabled\}\]/);
});
