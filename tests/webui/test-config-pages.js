#!/usr/bin/env node
// Tests the sessions of the Tcl pages of the device configuration
// (src/webui/www/config): a page that reads or changes something asks for a
// session before it does so, the page of the profile templates only serves
// administrators, takes plain names for the paths of its files and writes
// the values of a profile as data.
// Run with: node --test tests/webui/test-config-pages.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const CONFIG = path.join(WEBUI, 'www', 'config');
const read = (...file) => fs.readFileSync(path.join(...file), 'latin1').replace(/\r\n/g, '\n');

// Pages that answer without a session. A new entry here needs a reason: the
// page takes nothing from the request that it writes, runs or sends on.
const WITHOUT_SESSION = {
  'control_panel.cgi': 'list of the settings, the pages behind it ask for the session',
  'help.cgi': 'help and version page, shown before the login, too',
  'ic_md.cgi': 'asks for the session before it writes to a device',
};

test('every page of the configuration asks for a session', () => {
  const pages = fs.readdirSync(CONFIG).filter((name) => name.endsWith('.cgi'));
  assert.ok(pages.length > 15, 'the pages were found');
  for (const page of pages) {
    const asks = /\[session_requestisvalid [0-9]+\s*\]/.test(read(CONFIG, page));
    if (page in WITHOUT_SESSION) { continue; }
    assert.ok(asks, page + ' asks for a session (or is listed in WITHOUT_SESSION with its reason)');
  }
  for (const page of Object.keys(WITHOUT_SESSION)) {
    assert.ok(pages.includes(page), page + ' exists');
  }
});

test('there are no pages in directories below the configuration', () => {
  // the pages of the display of the first CCU ran without a session
  const nested = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      if (entry.isDirectory()) { walk(path.join(dir, entry.name)); }
      else if (dir !== CONFIG && /\.(cgi|ccc)$/.test(entry.name)) { nested.push(path.relative(CONFIG, path.join(dir, entry.name))); }
    }
  };
  walk(CONFIG);
  assert.deepEqual(nested, []);
  assert.equal(fs.existsSync(path.join(CONFIG, 'display')), false);
  for (const file of ['CMakeLists.txt', 'Makefile']) {
    assert.doesNotMatch(read(WEBUI, file), /config\/display/, file + ' links nothing into that directory');
  }
});

test('the page of the profile templates serves administrators and checks before it touches a file', () => {
  const page = read(CONFIG, 'ic_neweasymode.cgi');
  const body = page.slice(page.indexOf('cgi_eval {'));
  const check = body.indexOf('if {[session_requestisvalid 8] <= 0} then { return }');
  assert.ok(check > 0, 'the session of an administrator is asked for');

  // nothing of the file system is used before the session and the names are checked
  const names = body.indexOf('set namePattern');
  const refused = body.indexOf("ShowErrorMsg('invalid parameter')", names);
  assert.ok(names > check && refused > names);
  for (const use of [/file mkdir/, /set PROFILEFILE\s/, /set USERPROFILEFILE\s/, /StoreUserProfiles/, /DeleteUserProfile/, /source \$PROFILEFILE/, /source \$USERPROFILEFILE/]) {
    const at = body.search(use);
    assert.ok(at > refused, String(use) + ' comes after the checks');
  }
});

test('the names of a profile path are plain names', () => {
  const page = read(CONFIG, 'ic_neweasymode.cgi');
  const pattern = /set namePattern \{([^\n]+)\}\n/.exec(page)[1];
  const name = new RegExp('^' + pattern + '$');
  const profilePath = new RegExp('^(' + pattern + '(/' + pattern + ')*)?$');
  for (const good of ['KEY', 'SWITCH_VIRTUAL_RECEIVER', 'UNIVERSAL_LIGHT_RECEIVER_RGB(W)', 'MULTI_MODE_INPUT_TRANSMITTER_1', 'HM-LC-Sw1-Pl']) {
    assert.match(good, name);
  }
  for (const bad of ['', '.', '..', '.hidden', 'a/b', '/etc', 'a b', 'a\nb', 'a;b', 'a$b', 'a[b]', 'a\\b']) {
    assert.doesNotMatch(bad, name, JSON.stringify(bad));
  }
  for (const good of ['', 'SWITCH/KEY', 'UNIVERSAL_LIGHT_RECEIVER_RGB(W)/KEY_TRANSCEIVER']) {
    assert.match(good, profilePath);
  }
  for (const bad of ['/SWITCH', 'SWITCH/', 'SWITCH//KEY', '../x', 'SWITCH/../x', 'SWITCH/.x']) {
    assert.doesNotMatch(bad, profilePath, JSON.stringify(bad));
  }
  // two dots in a row are refused for all of them, the numbers are numbers
  assert.match(page, /\[string match "\*\.\.\*" "\$sensor \$actor \$new_profilepath"\]/);
  assert.match(page, /!\[regexp \{\^-\?\[0-9\]\+\(\\\.\[0-9\]\+\)\?\$\} \$base_pnr\]/);
  assert.match(page, /!\[regexp \{\^\[0-9\]\+\(\\\.\[0-9\]\+\)\?\$\} \$pnr\] \|\| !\[regexp \{\^\[a-z_\]\+\$\} \$special_input_id\]/);
});

test('the values of a profile are written as data', () => {
  const page = read(CONFIG, 'ic_neweasymode.cgi');
  const store = page.slice(page.indexOf('proc StoreFile'), page.indexOf('cgi_eval {'));
  // a value inside quotes or braces of a written command is evaluated when the file is read
  assert.doesNotMatch(store, /puts \$f "(##)?set PROFILE/);
  const writes = store.match(/puts \$f [^\n]*PROFILE[^\n]*/g);
  assert.equal(writes.length, 5);
  for (const write of writes) {
    assert.match(write, /\[list set PROFILE(S_MAP\(\$pnr\)|_\$\{pnr\}\(\$pname\)) /, write);
  }
  // the name of a template is made safe for HTML and a string of a script once, when it is created
  assert.match(page, /set PROFILES_MAP\(\$new_pnr\) \[string map \[list "'" "&#39;" "\\\\" "&#92;" "\\n" " " "\\r" " "\] \[cgi_quote_html \$EasyModeName\]\]/);
  // the parameters of the request itself are no values of the profile
  const ignored = /set IGNORE_PARAMS \{([^}]*)\}/.exec(page)[1].split(' ');
  for (const name of ['EasyModeName', 'base_pnr', 'cmd', 'ps_id', 'ps_ids', 'sensor', 'actor', 'new_profilepath', 'sid', 'icsessionid']) {
    assert.ok(ignored.includes(name), name);
  }
});

test('the WebUI passes the session to the page of the profile templates', () => {
  const dialog = read(WEBUI, 'www_source', 'config', 'js', 'ic_neweasymode.js');
  const profiles = read(WEBUI, 'www_source', 'config', 'js', 'ic_setprofiles.js');
  const requests = (source) => source.split('ic_neweasymode.cgi').slice(0, -1).map((part) => part.slice(part.lastIndexOf('ResetPostString();')));
  assert.match(requests(dialog)[0], /ResetPostString\(\);\s*AddParam\(document\.getElementById\('global_sid'\)\);/);
  assert.match(profiles, /LoadFromFile\("ic_neweasymode\.cgi\?" \+ sidElem\.name \+ "=" \+ encodeURIComponent\(sidElem\.value\) \+ "&base_pnr="/);
  const remove = profiles.slice(profiles.indexOf('poststr += "&cmd=DELETE";') - 120, profiles.indexOf('poststr += "&cmd=DELETE";'));
  assert.match(remove, /ResetPostString\(\);\s*AddParam\(document\.getElementById\('global_sid'\)\);\s*$/);
});
