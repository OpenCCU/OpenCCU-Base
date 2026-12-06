#!/usr/bin/env node
// Tests for the texts of the display tiles of HmIP devices (MAIN_TEXT and
// SUB_TEXT, e.g. of the HmIPW-WGD-PL) in the device parameters. The device
// stores them as UTF-8 of up to 16 bytes, and the HMIPServer passes each
// character U+00..U+FF of them to the device as one byte. The WebUI sent
// them as ISO-8859-1 (tclrpc), so an umlaut reached the device as an
// invalid byte and the configuration was not transferred
// (OpenCCU/OpenCCU#2674). They are sent as their UTF-8 bytes and decoded
// when read (src/webui/www/config/ic_common.tcl), and the text field
// limits them to 16 UTF-8 bytes (easymodes/etc/uiElements.tcl).
// The procs are run with tclsh and a stubbed xmlrpc; those tests are
// skipped without tclsh.
// Run with: node --test tests/webui/test-hmip-display-text.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const CONFIG = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'config');
const COMMON = path.join(CONFIG, 'ic_common.tcl');
const DEVICEPARAMETERS = path.join(CONFIG, 'ic_deviceparameters.cgi');
const UIELEMENTS = path.join(CONFIG, 'easymodes', 'etc', 'uiElements.tcl');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const SKIP = TCLSH ? false : 'no tclsh installed';

// Tcl escapes for the characters outside ASCII, in double quotes.
const tclString = (s) => '"' + [...s].map((c) => (c.codePointAt(0) < 128
  ? c.replace(/["\\$[\]]/g, '\\$&')
  : '\\u' + c.codePointAt(0).toString(16).padStart(4, '0'))).join('') + '"';

// Runs a Tcl script with the procs of ic_common.tcl for the device
// parameters and a stubbed xmlrpc, which logs the parameters of putParamset
// as the byte values tclrpc sends (each character as ISO-8859-1).
function runTcl(body, env = {}, input = '') {
  const script = `
    encoding system iso8859-1
    set f [open ${JSON.stringify(COMMON)} r]; fconfigure $f -encoding iso8859-1
    set text [string map [list "\\r\\n" "\\n"] [read $f]]; close $f
    set cmd ""
    foreach line [split $text "\\n"] {
      append cmd $line "\\n"
      if {![info complete $cmd]} continue
      if {[regexp {^proc (set_profiles|is_hmip_utf8_text|encode_param_value|decode_paramset) } $cmd]} { eval $cmd }
      set cmd ""
    }
    proc read_links {} {}
    proc array_clear {name} { upvar $name a; array unset a }
    set env(IC_OPTIONS) NO_PROFILE_MAPPING
    array set TYPE_MAP {STRING string INTEGER int}
    array set iface_url {HmIP-RF xmlrpc://hmip BidCos-RF xmlrpc_bin://rfd}
    proc bytes {s} {
      foreach c [split $s ""] {
        scan $c %c n
        if {$n > 255} { error "not ISO-8859-1: $n" }
        lappend r [format %02x $n]
      }
      return [join $r " "]
    }
    proc xmlrpc {url method args} {
      switch $method {
        getParamsetDescription { return {MAIN_TEXT {TYPE STRING} SUB_TEXT {TYPE STRING} NAME_TEXT {TYPE STRING} COLOR {TYPE INTEGER}} }
        putParamset {
          foreach entry [lindex $args 2 1] {
            lassign $entry name typed
            puts "$name [lindex $typed 0] [bytes [lindex $typed 1]]"
          }
          return ""
        }
      }
    }
    ${body}
  `;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hmip-text-'));
  const file = path.join(dir, 'run.tcl');
  fs.writeFileSync(file, script, 'latin1');
  const result = childProcess.spawnSync(TCLSH, [file], { encoding: 'latin1', input,
    env: Object.assign({}, process.env, env) });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split('\n');
}

// The byte values of the UTF-8 encoding of a text.
const utf8 = (s) => [...Buffer.from(s, 'utf8')].map((b) => b.toString(16).padStart(2, '0')).join(' ');
const latin1 = (s) => [...Buffer.from(s, 'latin1')].map((b) => b.toString(16).padStart(2, '0')).join(' ');

function saveProfile(iface, main) {
  return runTcl(`
    array set PROFILE [list MAIN_TEXT ${tclString(main)} SUB_TEXT ${tclString('Süd')} NAME_TEXT ${tclString('Küche')} COLOR 3]
    set_profiles ${iface} ABC0000001:1 PROFILE MASTER MASTER
  `);
}

test('HmIP-RF: MAIN_TEXT and SUB_TEXT are sent as their UTF-8 bytes', { skip: SKIP }, () => {
  const sent = saveProfile('HmIP-RF', 'Küche');
  assert.deepEqual(sent, [
    'COLOR int 33',
    `MAIN_TEXT string ${utf8('Küche')}`,
    // other strings unchanged
    `NAME_TEXT string ${latin1('Küche')}`,
    `SUB_TEXT string ${utf8('Süd')}`,
  ]);
});

test('HmIP-RF: a text longer than 16 UTF-8 bytes is cut to whole characters', { skip: SKIP }, () => {
  const sent = saveProfile('HmIP-RF', 'Gäste-WC ÄÖÜß');
  assert.ok(sent.includes(`MAIN_TEXT string ${utf8('Gäste-WC ÄÖÜ')}`), sent.join('\n'));
  const ascii = saveProfile('HmIP-RF', 'Wohnzimmer Mitte');
  assert.ok(ascii.includes(`MAIN_TEXT string ${utf8('Wohnzimmer Mitte')}`), ascii.join('\n'));
});

test('the text posted by the browser is sent as its UTF-8 bytes', { skip: SKIP }, () => {
  // The device parameters are saved with SendPOSTRequest (ic_common.js):
  // the value is percent-encoded UTF-8, and the browser sends the request
  // with "charset=UTF-8" (XMLHttpRequest replaces the charset prototype.js
  // sets), so cgi.tcl decodes it to the text, which is then encoded once.
  const body = 'MAIN_TEXT=' + encodeURIComponent('Küche') + '&_=';
  const sent = runTcl(`
    source ${JSON.stringify(path.join(CONFIG, '..', 'tcl', 'extern', 'cgi.tcl'))}
    cgi_input
    import MAIN_TEXT
    array set PROFILE [list MAIN_TEXT $MAIN_TEXT SUB_TEXT Sub NAME_TEXT x COLOR 3]
    set_profiles HmIP-RF ABC0000001:1 PROFILE MASTER MASTER
  `, { REQUEST_METHOD: 'POST', CONTENT_TYPE: 'application/x-www-form-urlencoded; charset=UTF-8', CONTENT_LENGTH: String(body.length) }, body);
  assert.ok(sent.includes(`MAIN_TEXT string ${utf8('Küche')}`), sent.join('\n'));
});

test('BidCos-RF: strings are sent unchanged', { skip: SKIP }, () => {
  const sent = saveProfile('BidCos-RF', 'Küche');
  assert.ok(sent.includes(`MAIN_TEXT string ${latin1('Küche')}`), sent.join('\n'));
});

test('HmIP-RF: the texts read are decoded', { skip: SKIP }, () => {
  // the HMIPServer returns the bytes stored on the device as ISO-8859-1;
  // a text stored before (ISO-8859-1) is kept
  const read = runTcl(`
    set stored [list MAIN_TEXT [encoding convertto utf-8 ${tclString('Küche')}] SUB_TEXT ${tclString('Süd')} NAME_TEXT [encoding convertto utf-8 ${tclString('Küche')}] COLOR 3]
    foreach iface {HmIP-RF BidCos-RF} {
      array unset ps
      array set ps [decode_paramset $iface $stored]
      foreach name {MAIN_TEXT SUB_TEXT NAME_TEXT COLOR} { puts "$iface $name [bytes $ps($name)]" }
    }
  `);
  assert.deepEqual(read, [
    `HmIP-RF MAIN_TEXT ${latin1('Küche')}`,
    `HmIP-RF SUB_TEXT ${latin1('Süd')}`,
    `HmIP-RF NAME_TEXT ${utf8('Küche')}`,
    'HmIP-RF COLOR 33',
    `BidCos-RF MAIN_TEXT ${utf8('Küche')}`,
    `BidCos-RF SUB_TEXT ${latin1('Süd')}`,
    `BidCos-RF NAME_TEXT ${utf8('Küche')}`,
    'BidCos-RF COLOR 33',
  ]);
});

test('the device parameters decode the paramsets read', () => {
  const source = fs.readFileSync(DEVICEPARAMETERS, 'latin1');
  for (const target of ['ch_ps', 'dev_ps']) {
    const reads = source.split('\n').filter((line) => new RegExp(`array set ${target} \\[`).test(line) && line.includes('getParamset'));
    assert.ok(reads.length > 0, target);
    for (const line of reads) assert.match(line, new RegExp(`array set ${target} \\[decode_paramset \\$iface \\[xmlrpc `), line);
  }
});

test('the text field limits the text to 16 UTF-8 bytes', () => {
  const source = fs.readFileSync(UIELEMENTS, 'latin1');
  // (only for MAIN_TEXT and SUB_TEXT, not for other stringUTF8 fields)
  const match = source.match(/if \{\$param == "MAIN_TEXT" \|\| \$param == "SUB_TEXT"\} \{\s*#[^\n]*\n\s*set utf8Limit " oninput=\\"(.*)\\""\n/);
  assert.ok(match, 'utf8Limit not found');
  assert.match(source, /name=\$param\$utf8Limit>/);
  const limit = new vm.Script(`(function() { ${match[1]} })`);
  const run = (value) => {
    const element = { value };
    limit.runInNewContext({ unescape, encodeURIComponent, Array }).call(element);
    return element.value;
  };
  assert.equal(run('Küche'), 'Küche');
  assert.equal(run('Wohnzimmer Mitte'), 'Wohnzimmer Mitte');
  assert.equal(run('Gäste-WC ÄÖÜß'), 'Gäste-WC ÄÖÜ');
  assert.equal(Buffer.byteLength(run('ÄÄÄÄÄÄÄÄÄ'), 'utf8'), 16);
  // (a character is never cut)
  assert.equal(run('Temperatur 20 °C!'), 'Temperatur 20 °');
  assert.equal(run('Licht 💡💡💡💡'), 'Licht 💡💡');
});
