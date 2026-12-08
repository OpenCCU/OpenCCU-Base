#!/usr/bin/env node
// Tests for the brightness of the radio LED in the advanced settings,
// src/webui/www/config/cp_advancedsettings.cgi. The dialog shows the setting
// of hss_led (/etc/config/hss_led_brightness, `hss_ledctl --led rpi-rf-mod
// brightness PERCENT`) as a slider below "LED use (RF module)", greyed out
// while the LED is switched off or has no levels (`dimmable=0` in the status
// of hss_led). The Tcl procs are run with tclsh and a stubbed hss_ledctl; the
// tests of the procs are skipped without tclsh.
// Run with: node --test tests/webui/test-led-brightness.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const CGI = path.join(WWW, 'config', 'cp_advancedsettings.cgi');
const SOURCE = fs.readFileSync(CGI, 'latin1');
const LANG = ['de', 'en'].map((lang) => [lang, fs.readFileSync(path.join(WWW, 'webui', 'js', 'lang', lang, 'translate.lang.js'), 'latin1')]);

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

const PROCS = ['readfile', 'deletefile', 'parse_led_brightness', 'read_led_brightness', 'get_led_dimmable', 'set_led_brightness']
  .map((name) => tclProc(SOURCE, name)).join('\n');

// Runs a Tcl script with the procs of the dialog in a temporary directory.
// file: the content of the brightness file (null: no file); status: the
// output of the stubbed `hss_ledctl ... status`, exit: its exit code. Returns
// the output of the script, the calls of hss_ledctl and the brightness file
// afterwards.
function run(body, { file = null, status = '', exit = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'led-brightness-'));
  const brightnessFile = path.join(dir, 'hss_led_brightness');
  const callsFile = path.join(dir, 'calls');
  const statusFile = path.join(dir, 'status');
  if (file !== null) fs.writeFileSync(brightnessFile, file);
  fs.writeFileSync(statusFile, status);
  const ledctl = path.join(dir, 'hss_ledctl');
  // writes the brightness as hss_ledctl does, without a running service
  fs.writeFileSync(ledctl, `#!/bin/sh
echo "$*" >>'${callsFile}'
[ ${exit} -eq 0 ] || { echo "LED service unavailable" >&2; exit ${exit}; }
if [ "$3" = brightness ]; then echo "$4" >'${brightnessFile}'; fi
if [ "$3" = status ]; then cat '${statusFile}'; fi
exit 0
`, { mode: 0o755 });
  const script = `
    set HSSLEDCTL ${JSON.stringify(ledctl)}
    set FILE ${JSON.stringify(brightnessFile)}
    ${PROCS}
    ${body}
  `;
  const scriptFile = path.join(dir, 'run.tcl');
  fs.writeFileSync(scriptFile, script);
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'utf8' });
  const calls = fs.existsSync(callsFile) ? fs.readFileSync(callsFile, 'utf8').trim().split('\n') : [];
  const after = fs.existsSync(brightnessFile) ? fs.readFileSync(brightnessFile, 'utf8') : null;
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return { output: result.stdout.replace(/\n$/, ''), calls, file: after };
}

test('a brightness of 1-100 is accepted as hss_led accepts it', { skip: SKIP }, () => {
  const values = ['1', '100', '50', ' 30\n', '030', '08', '0', '101', '1000', '', 'abc', '-5', '3.5', '5 6', '00'];
  const { output } = run(`foreach v {${values.map((v) => `{${v}}`).join(' ')}} { puts "\\[[parse_led_brightness $v]\\]" }`);
  assert.deepEqual(output.split('\n'), ['[1]', '[100]', '[50]', '[30]', '[30]', '[8]', '[]', '[]', '[]', '[]', '[]', '[]', '[]', '[]', '[]']);
});

test('a missing or invalid brightness file means full brightness', { skip: SKIP }, () => {
  assert.equal(run('puts [read_led_brightness $FILE]').output, '100');
  assert.equal(run('puts [read_led_brightness $FILE]', { file: '30\n' }).output, '30');
  assert.equal(run('puts [read_led_brightness $FILE]', { file: '0\n' }).output, '100');
  assert.equal(run('puts [read_led_brightness $FILE]', { file: 'dim\n' }).output, '100');
});

test('the levels of the LED are read from the status of hss_led', { skip: SKIP }, () => {
  const status = (dimmable) => `OK owner=auto backend=rgb pending=0 disabled=0 pattern=2 brightness=100 dimmable=${dimmable}\n`;
  let result = run('puts "\\[[get_led_dimmable]\\]"', { status: status(1) });
  assert.equal(result.output, '[1]');
  assert.deepEqual(result.calls, ['--led rpi-rf-mod status']);
  assert.equal(run('puts "\\[[get_led_dimmable]\\]"', { status: status(0) }).output, '[0]');
  // the service does not run or reports no levels: unknown
  assert.equal(run('puts "\\[[get_led_dimmable]\\]"', { exit: 1 }).output, '[]');
  assert.equal(run('puts "\\[[get_led_dimmable]\\]"', { status: 'OK owner=auto backend=rgb\n' }).output, '[]');
  assert.equal(run('puts "\\[[get_led_dimmable]\\]"', { status: 'OK notdimmable=1\n' }).output, '[]');
});

test('a changed brightness is written by hss_ledctl', { skip: SKIP }, () => {
  let result = run('puts "\\[[set_led_brightness $FILE 30]\\]"');
  assert.equal(result.output, '[]');
  assert.deepEqual(result.calls, ['--led rpi-rf-mod brightness 30']);
  assert.equal(result.file, '30\n');
  result = run('puts "\\[[set_led_brightness $FILE 30]\\]"', { file: '50\n' });
  assert.deepEqual(result.calls, ['--led rpi-rf-mod brightness 30']);
  // an invalid file is replaced
  result = run('puts "\\[[set_led_brightness $FILE 100]\\]"', { file: 'dim\n' });
  assert.equal(result.file, null);
});

test('an unchanged brightness is not written again', { skip: SKIP }, () => {
  const result = run('puts "\\[[set_led_brightness $FILE 30]\\]"', { file: '30\n' });
  assert.equal(result.output, '[]');
  assert.deepEqual(result.calls, []);
  assert.equal(result.file, '30\n');
});

test('full brightness removes the setting', { skip: SKIP }, () => {
  let result = run('puts "\\[[set_led_brightness $FILE 100]\\]"', { file: '30\n' });
  assert.equal(result.output, '[]');
  assert.deepEqual(result.calls, []);
  assert.equal(result.file, null);
  result = run('puts "\\[[set_led_brightness $FILE 100]\\]"');
  assert.equal(result.output, '[]');
  assert.deepEqual(result.calls, []);
});

test('an error of hss_ledctl is reported', { skip: SKIP }, () => {
  const result = run('puts -nonewline [set_led_brightness $FILE 30]', { exit: 1 });
  assert.match(result.output, /^error hss_ledctl brightness 30: .*LED service unavailable/);
  assert.equal(result.file, null);
});

test('the dialog shows the brightness below "LED use (RF module)" and sends it', () => {
  const checkbox = SOURCE.indexOf('cgi_checkbox mode=disableLED ');
  const slider = SOURCE.indexOf('id=\\"range_ledBrightness\\"');
  const onboard = SOURCE.indexOf('cgi_checkbox mode=disableOnboardLED ');
  assert.ok(checkbox > 0 && checkbox < slider && slider < onboard, 'slider not between the LED checkboxes');
  assert.match(SOURCE.slice(checkbox, slider), /onclick="updateLEDBrightness\(\);"/);
  assert.match(SOURCE, /min=\\"1\\" max=\\"100\\" step=\\"1\\" value=\\"\$ledBrightness\\"/);
  assert.match(SOURCE, /set ledBrightness \[read_led_brightness \$LEDBRIGHTNESSFILENAME\]/);
  assert.match(SOURCE, /set ledDimmable \[get_led_dimmable\]/);
  // greyed out while the LED is switched off or has no levels
  assert.match(SOURCE, /range\.disabled = ledNotDimmable \|\| !document\.getElementById\("cb_disableLED"\)\.checked;/);
  assert.match(SOURCE, /puts "updateLEDBrightness\(\);"/);
  assert.match(SOURCE, /pb \+= "&ledBrightness="\+encodeURIComponent\(document\.getElementById\("range_ledBrightness"\)\.value\);/);
});

test('the saved brightness is validated before anything is changed', () => {
  const save = tclProc(SOURCE, 'action_save_settings');
  const validate = save.indexOf('set ledBrightness [parse_led_brightness $ledBrightness]');
  assert.ok(validate > 0, 'no validation');
  assert.ok(validate < save.indexOf('set_systemname'), 'validated after the first change');
  assert.match(save.slice(validate), /^[^\n]*\n\s*if \{\$ledBrightness == ""\} \{\n\s*puts -nonewline "error ledBrightness: [^"]*"\n\s*return/);
  assert.ok(save.indexOf('[set_led_brightness $LEDBRIGHTNESSFILENAME $ledBrightness]') > validate);
});

test('a missing brightness keeps the setting, an empty one is rejected', { skip: SKIP }, () => {
  // the import and the checks of action_save_settings with a stubbed import
  const save = tclProc(SOURCE, 'action_save_settings');
  const sent = save.match(/^\s*set ledBrightnessSent \[expr \{!\[catch \{ import ledBrightness \}\]\}\]\n/m);
  assert.ok(sent, 'no ledBrightnessSent');
  const validate = save.match(/^\s*if \{\$ledBrightnessSent\} \{\n\s*set ledBrightness \[parse_led_brightness \$ledBrightness\]\n[\s\S]*?\n  \}\n/m);
  assert.ok(validate, 'no validation of a sent brightness');
  assert.match(save, /^\s*if \{\$ledBrightnessSent\} \{\n\s*append errMsg \[set_led_brightness \$LEDBRIGHTNESSFILENAME \$ledBrightness\]/m);
  const check = (request) => run(`
    proc import {name} { upvar 1 $name var; global REQUEST; if {![info exists REQUEST($name)]} { error "no $name" }; set var $REQUEST($name) }
    array set REQUEST {${request}}
    proc check {} {
      ${sent[0]}${validate[0].replace(/return\n/, 'return "rejected"\n')}
      if {$ledBrightnessSent} { return "save $ledBrightness" }
      return "keep"
    }
    puts -nonewline [check]
  `).output;
  assert.equal(check(''), 'keep');
  assert.equal(check('ledBrightness 30'), 'save 30');
  assert.equal(check('ledBrightness 100'), 'save 100');
  assert.equal(check('ledBrightness {}'), 'error ledBrightness: invalid value (1-100)rejected');
  assert.equal(check('ledBrightness 0'), 'error ledBrightness: invalid value (1-100)rejected');
});

test('the texts of the brightness are translated', () => {
  for (const key of ['dialogSettingsAdvancedSettingsLEDBrightness', 'dialogSettingsAdvancedSettingsLEDBrightnessNotDimmable', 'dialogSettingsAdvancedSettingsHintSystem17']) {
    assert.ok(SOURCE.includes('${' + key + '}'), key + ' not used');
    for (const [lang, text] of LANG) assert.match(text, new RegExp('"' + key + '" : "[^"]+",'), key + ' missing in ' + lang);
  }
});
