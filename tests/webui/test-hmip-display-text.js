#!/usr/bin/env node
// Tests for the texts of the display tiles of HmIP devices (MAIN_TEXT and
// SUB_TEXT, e.g. of the HmIPW-WGD-PL) in the device parameters. The device
// takes up to 16 characters of ISO-8859-1. The HMIPServer decodes these
// parameters as UTF-8 before it passes them to the device (DeviceUtil,
// Legacy.Encoding.Workaround.Enable) and returns them as ISO-8859-1 when
// read. The WebUI sent them as ISO-8859-1 (tclrpc), so an umlaut became an
// invalid character and the configuration was not transferred
// (OpenCCU/OpenCCU#2674). They are sent as their UTF-8 bytes, with the
// characters beyond ISO-8859-1 replaced by "?" and cut to 16 characters
// (src/webui/www/config/ic_common.tcl); the text field replaces such
// characters as they are typed (easymodes/etc/uiElements.tcl).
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

// Tcl escapes for the characters outside ASCII, in double quotes (a
// character beyond the BMP as its surrogate pair, as Tcl 8 stores it).
const tclString = (s) => '"' + s.split('').map((c) => (c.charCodeAt(0) < 128
  ? c.replace(/["\\$[\]]/g, '\\$&')
  : '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))).join('') + '"';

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
      if {[regexp {^proc (set_profiles|is_hmip_display_text|encode_param_value) } $cmd]} { eval $cmd }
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

// What the HMIPServer passes to the device: the text sent, decoded as UTF-8.
const deviceText = (hex) => Buffer.from(hex.split(' ').map((b) => parseInt(b, 16))).toString('utf8');

test('HmIP-RF: a text is cut to the 16 characters the device takes', { skip: SKIP }, () => {
  for (const [text, expected] of [
    ['Gäste-WC ÄÖÜß', 'Gäste-WC ÄÖÜß'],
    ['Wohnzimmer Mitte', 'Wohnzimmer Mitte'],
    ['Wohnzimmer Mitte Süd', 'Wohnzimmer Mitte'],
    ['ÄÖÜäöüßÄÖÜäöüßÄÖÜ', 'ÄÖÜäöüßÄÖÜäöüßÄÖ'],
  ]) {
    const sent = saveProfile('HmIP-RF', text);
    assert.ok(sent.includes(`MAIN_TEXT string ${utf8(expected)}`), sent.join('\n'));
  }
});

test('HmIP-RF: characters beyond ISO-8859-1 are sent as "?"', { skip: SKIP }, () => {
  for (const [text, expected] of [
    ['Preis 0,30 €', 'Preis 0,30 ?'],
    ['„Bad“ – oben', '?Bad? ? oben'],
    ['Ω Ж 中 °C', '? ? ? °C'],
    // a character beyond the BMP is one "?"
    ['Licht 💡 an', 'Licht ? an'],
    ['💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡', '????????????????'],
    // (replaced before the text is cut)
    ['€€€€€€€€€€€€€€€€€€', '????????????????'],
  ]) {
    const sent = saveProfile('HmIP-RF', text).find((line) => line.startsWith('MAIN_TEXT '));
    const hex = sent.split(' ').slice(2).join(' ');
    assert.equal(hex, utf8(expected), sent);
    // each character reaches the device as one byte of ISO-8859-1
    assert.ok([...deviceText(hex)].every((c) => c.charCodeAt(0) <= 0xff));
  }
});

test('the text posted by the browser is sent as its UTF-8 bytes', { skip: SKIP }, () => {
  // The device parameters are saved with SendPOSTRequest (ic_common.js):
  // the value is percent-encoded UTF-8, and the browser sends the request
  // with "charset=UTF-8" (XMLHttpRequest replaces the charset prototype.js
  // sets), so cgi.tcl decodes it to the text, which is then encoded once.
  const body = 'MAIN_TEXT=' + encodeURIComponent('Küche 20 € 💡') + '&_=';
  const sent = runTcl(`
    source ${JSON.stringify(path.join(CONFIG, '..', 'tcl', 'extern', 'cgi.tcl'))}
    cgi_input
    import MAIN_TEXT
    array set PROFILE [list MAIN_TEXT $MAIN_TEXT SUB_TEXT Sub NAME_TEXT x COLOR 3]
    set_profiles HmIP-RF ABC0000001:1 PROFILE MASTER MASTER
  `, { REQUEST_METHOD: 'POST', CONTENT_TYPE: 'application/x-www-form-urlencoded; charset=UTF-8', CONTENT_LENGTH: String(body.length) }, body);
  assert.ok(sent.includes(`MAIN_TEXT string ${utf8('Küche 20 ? ?')}`), sent.join('\n'));
});

test('BidCos-RF: strings are sent unchanged', { skip: SKIP }, () => {
  const sent = saveProfile('BidCos-RF', 'Küche');
  assert.ok(sent.includes(`MAIN_TEXT string ${latin1('Küche')}`), sent.join('\n'));
});

test('the device parameters show the texts as the HMIPServer returns them', () => {
  // (ISO-8859-1, as all other strings read with tclrpc)
  const source = fs.readFileSync(DEVICEPARAMETERS, 'latin1');
  for (const target of ['ch_ps', 'dev_ps']) {
    const reads = source.split('\n').filter((line) => new RegExp(`array set ${target} \\[`).test(line) && line.includes('getParamset'));
    assert.ok(reads.length > 0, target);
    for (const line of reads) assert.match(line, new RegExp(`array set ${target} \\[xmlrpc \\$iface_url\\(\\$iface\\) getParamset `), line);
  }
});

test('the text field replaces characters beyond ISO-8859-1 by "?" and takes 16 characters', { skip: SKIP }, () => {
  const source = fs.readFileSync(UIELEMENTS, 'latin1');
  // (only for MAIN_TEXT and SUB_TEXT, not for other stringUTF8 fields)
  const match = source.match(/if \{\$param == "MAIN_TEXT" \|\| \$param == "SUB_TEXT"\} \{\s*(?:#[^\n]*\n\s*)+set maxLength ""\n\s*set textCheck (" oninput=.*")\n/);
  assert.ok(match, 'textCheck not found');
  assert.match(source, /\$maxLength name=\$param\$textCheck>/);
  // the attribute as Tcl substitutes it
  const attribute = childProcess.spawnSync(TCLSH, [], { encoding: 'latin1',
    input: `encoding system iso8859-1; puts -nonewline ${match[1]}` }).stdout;
  const code = attribute.match(/^ oninput="(.*)"$/)[1];
  assert.ok(/^[\x20-\x7e]*$/.test(code), code);
  const check = new vm.Script(`(function() { ${code} })`);
  const run = (value, caret = value.length) => {
    const element = { value, selectionStart: caret, setSelectionRange(start) { this.caret = start; } };
    check.runInNewContext({}).call(element);
    return element;
  };
  assert.equal(run('Küche ÄÖÜß °C').value, 'Küche ÄÖÜß °C');
  assert.equal(run('Küche ÄÖÜß °C').caret, undefined);
  assert.equal(run('Preis 0,30 €').value, 'Preis 0,30 ?');
  assert.equal(run('„Bad“ – oben').value, '?Bad? ? oben');
  // a character outside the BMP (surrogate pair) is one "?"
  assert.equal(run('Licht 💡 an').value, 'Licht ? an');
  // the caret stays after the character typed
  const typed = run('Licht 💡💡 an', 'Licht 💡💡'.length);
  assert.equal(typed.value, 'Licht ?? an');
  assert.equal(typed.caret, 'Licht ??'.length);
  // (no maxlength, which counts a character beyond the BMP twice)
  assert.equal(run('💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡').value, '????????????????');
  assert.equal(run('💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡💡').value, '????????????????');
  assert.equal(run('Wohnzimmer Mitte Süd').value, 'Wohnzimmer Mitte');
  // a character typed into a full field is dropped, as with maxlength
  const full = run('Wohnzimmer XMitte', 'Wohnzimmer X'.length);
  assert.equal(full.value, 'Wohnzimmer Mitte');
  assert.equal(full.caret, 'Wohnzimmer '.length);
  const pasted = run('ÄÖÜWohnzimmer Mitte', 3);
  assert.equal(pasted.value, 'Wohnzimmer Mitte');
  assert.equal(pasted.caret, 0);
});
