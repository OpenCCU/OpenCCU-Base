#!/usr/bin/env node
// Tests that the dialogs of the WebUI change only their own entries of the
// configuration files: the session timeout (cp_security.cgi) in
// /etc/config/rega.conf and the logging settings (cp_maintenance.cgi) in
// /etc/config/syslog. Both wrote the whole file anew, so that entries like
// ProgramWorkerThreads or LOGLEVEL_MULTIMACD were lost. The Tcl procs are
// run with tclsh on temporary files; the tests are skipped without tclsh.
// Run with: node --test tests/webui/test-config-entries.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const FILE_IO = path.join(WWW, 'config', 'file_io.tcl');
const read = (...name) => fs.readFileSync(path.join(WWW, ...name), 'latin1');
const SECURITY = read('config', 'cp_security.cgi');
const MAINTENANCE = read('config', 'cp_maintenance.cgi');
const COMMON = read('tcl', 'eq3_old', 'common.tcl');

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
  const match = source.match(new RegExp('^proc ' + name + ' \\{[^\\n]*\\n[\\s\\S]*?\\n\\}\\r?\\n', 'm'));
  assert.ok(match, 'proc ' + name + ' not found');
  return match[0];
}

// Runs a Tcl script on a file with the given content (null: no file, false:
// a directory, which can not be written). @FILE@ in the script is its path.
function run(content, script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'config-entries-'));
  const file = path.join(dir, 'config');
  if (content === false) fs.mkdirSync(file);
  else if (content !== null) fs.writeFileSync(file, content, 'latin1');
  const scriptFile = path.join(dir, 'run.tcl');
  fs.writeFileSync(scriptFile, `source ${JSON.stringify(FILE_IO)}\n` + script.replaceAll('@FILE@', file), 'latin1');
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'utf8' });
  const after = content !== false && fs.existsSync(file) ? fs.readFileSync(file, 'latin1') : null;
  const mode = after === null ? null : fs.statSync(file).mode & 0o777;
  const left = fs.readdirSync(dir).filter((name) => name.endsWith('.tmp'));
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(left, [], 'temporary file left');
  return { output: result.stdout.trim(), after, mode };
}

function saveTimeout(content, timeout, prepare = '') {
  return run(content, `
    ${prepare}
    proc http_head {} {}
    proc import {name} { upvar $name value; set value {${timeout}} }
    proc put_message {title message} { puts $title }
    ${tclProc(SECURITY, 'action_set_session_timeout').replace('/etc/config/rega.conf', '@FILE@')}
    action_set_session_timeout
  `);
}

function saveLogging(content, loghost, prepare = '') {
  return run(content, `
    ${prepare}
    ${tclProc(COMMON, 'read_var')}
    set RFD_URL rfd
    set HS485D_URL hs485d
    proc xmlrpc {args} {}
    proc rega {args} {}
    ${tclProc(MAINTENANCE, 'set_log_config').replaceAll('/etc/config/syslog', '@FILE@')}
    puts [set_log_config {${loghost}} 1 2 3 INFO]
  `);
}

// Lets every write fail as on a full disk (when the data is flushed).
const FULL_DISK = `
  rename open tcl_open
  proc open {name args} {
    set fd [eval [list tcl_open $name] $args]
    if {$args == "w"} { close $fd; set fd [tcl_open /dev/full w] }
    return $fd
  }
`;
const NO_FULL = SKIP || (fs.existsSync('/dev/full') ? false : 'no /dev/full');

const SAVED = '${dialogSettingsSecurityMessageSessionTimeOutSaveTitle}';
const FAILED = '${dialogSettingsSecurityMessageSessionTimeOutErrorTitle}';

test('the session timeout keeps the other entries of rega.conf', { skip: SKIP }, () => {
  const { output, after } = saveTimeout('# own settings\nSessionTimeout=300\n\nProgramWorkerThreads=4\nBindAddress=\n', 600);
  assert.equal(output, SAVED);
  assert.equal(after, '# own settings\n\nProgramWorkerThreads=4\nBindAddress=\nSessionTimeout=600\n');
});

test('the session timeout is written without a file and does not pile up', { skip: SKIP }, () => {
  assert.equal(saveTimeout(null, 600).after, 'SessionTimeout=600\n');
  // the file as written before, with the blank line at its end
  assert.equal(saveTimeout('# rega.conf\nSessionTimeout=600\n\n', 180).after, '# rega.conf\nSessionTimeout=180\n');
});

test('comments keep their bytes', { skip: SKIP }, () => {
  for (const encoding of ['latin1', 'utf8']) {
    const comment = '# f\u00fcr Tests\n' + 'A=1\r\n';
    const bytes = Buffer.from(comment, encoding).toString('latin1');
    assert.equal(saveTimeout(bytes, 600).after, bytes + 'SessionTimeout=600\n', encoding);
  }
});

test('an invalid session timeout or a failed write is reported', { skip: SKIP }, () => {
  const content = 'SessionTimeout=300\nProgramWorkerThreads=4\n';
  for (const timeout of ['', '179', '601', 'abc', '600.0', '0300', '300\nA=1', '[exit 3]', '[error x; expr 300]']) {
    const { output, after } = saveTimeout(content, timeout);
    assert.equal(output, FAILED);
    assert.equal(after, content);
  }
  assert.equal(saveTimeout(false, 600).output, FAILED);
});

test('a command in the session timeout is not executed', { skip: SKIP }, () => {
  const { output, after } = saveTimeout('A=1\n', '[puts EXECUTED; expr 300]');
  assert.equal(output, FAILED);
  assert.equal(after, 'A=1\n');
});

test('the dialog shows the stored session timeout', { skip: SKIP }, () => {
  // user: /etc/config/rega.conf, system: /etc/rega.conf (null: no file)
  const shown = (user, system) => run(user, `
    ${tclProc(SECURITY, 'read_var')}
    ${tclProc(SECURITY, 'get_session_timeout').replace('/etc/config/rega.conf', '@FILE@').replace(' /etc/rega.conf', ' @FILE@.system')}
    ${system === null ? '' : `set fd [open @FILE@.system w]; puts $fd {${system}}; close $fd`}
    puts "\\[[get_session_timeout]\\]"
  `).output;
  const system = '# SessionTimeout\nSessionTimeout=300';
  assert.equal(shown('A=1\nSessionTimeout=600\n', system), '[600]');
  assert.equal(shown('SessionTimeout = 600 \r\n', system), '[600]');
  // without a (valid) own value, the default applies
  assert.equal(shown(null, system), '[300]');
  assert.equal(shown('A=1\n', system), '[300]');
  assert.equal(shown('SessionTimeout="><script>\n', system), '[300]');
  assert.equal(shown(null, null), '[]');
  assert.match(SECURITY, /cgi_text key2=\[get_session_timeout\] [^\n]*\{id="text_session_timeout"\}/);
});

test('the logging settings keep the other entries of syslog', { skip: SKIP }, () => {
  const content = 'LOGHOST=old\nLOGLEVEL_RFD=5\nLOGLEVEL_MULTIMACD=4\nLOGLEVEL_HS485D=5\nLOGLEVEL_REGA=2\nLOGLEVEL_HMIP=ERROR\n';
  const levels = 'LOGLEVEL_MULTIMACD=4\nLOGLEVEL_RFD=1\nLOGLEVEL_HS485D=2\nLOGLEVEL_REGA=3\nLOGLEVEL_HMIP=INFO\n';
  let result = saveLogging(content, 'new:514');
  assert.equal(result.output, '1');
  assert.equal(result.after, levels + 'LOGHOST=new:514\n');
  // without a syslog server, its entry is removed
  result = saveLogging(content, '');
  assert.equal(result.output, '1');
  assert.equal(result.after, levels);
  // also if it is indented, as the shell accepts this as well
  result = saveLogging('\tLOGHOST=old\n  LOGHOST=older\n\tOTHER_LOGHOST=1\n' + content, '');
  assert.equal(result.output, '1');
  assert.equal(result.after, '\tOTHER_LOGHOST=1\n' + levels);
});

test('a failed write keeps the file and is reported', { skip: NO_FULL }, () => {
  const rega = 'A=1\nSessionTimeout=300\n';
  let result = saveTimeout(rega, 600, FULL_DISK);
  assert.equal(result.output, FAILED);
  assert.equal(result.after, rega);
  const syslog = 'LOGLEVEL_MULTIMACD=4\nLOGLEVEL_RFD=5\nLOGHOST=old\n';
  result = saveLogging(syslog, 'new', FULL_DISK);
  assert.equal(result.output, '0');
  assert.equal(result.after, syslog);
});

test('the file keeps its permissions', { skip: SKIP }, () => {
  assert.equal(saveTimeout('A=1\n', 600, 'file attributes @FILE@ -permissions 0640').mode, 0o640);
});

test('the dialogs load the file with setVarInFile', () => {
  for (const name of ['cp_security.cgi', 'cp_maintenance.cgi', 'cp_advancedsettings.cgi']) {
    assert.match(read('config', name), /^sourceOnce file_io\.tcl$/m, name);
  }
});

test('setVarInFile removes the entry with an empty value', { skip: SKIP }, () => {
  const script = 'puts "\\[[setVarInFile @FILE@ CP_DEVCONFIG {}]\\]"';
  const remove = (content) => {
    const { output, after } = run(content, script);
    return { output, after };
  };
  assert.deepEqual(remove('A=1\nCP_DEVCONFIG=1\n'), { output: '[]', after: 'A=1\n' });
  assert.deepEqual(remove('CP_DEVCONFIG=1\n'), { output: '[]', after: null });
  assert.deepEqual(remove(null), { output: '[]', after: null });
});
