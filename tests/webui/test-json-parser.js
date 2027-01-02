#!/usr/bin/env node
// Tests for the parser of the requests of the JSON API
// (src/webui/www/api/eq3/json.tcl). It is run with tclsh; the tests are
// skipped without one.
// Run with: node --test tests/webui/test-json-parser.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const JSON_TCL = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'api', 'eq3', 'json.tcl');
const TCLSH = ['tclsh', 'tclsh8.6'].find((name) => {
  const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
  return !result.error && (result.status === 0);
});
const tcl = { skip: TCLSH ? false : 'no tclsh installed' };

// Runs a Tcl script after json.tcl was loaded. The text is passed as the
// variable text, like homematic.cgi reads it: one character for each byte.
function run(script, text = '', timeout = 20000) {
  const input = [
    `source -encoding iso8859-1 {${JSON_TCL}}`,
    `set text [encoding convertfrom iso8859-1 [binary decode hex ${Buffer.from(text, 'utf8').toString('hex') || '{}'}]]`,
    // (the result as hex digits of its UTF-16 code units)
    'proc out {s} { set r {}; foreach c [split $s {}] { append r [format %04x [scan $c %c]] }; puts $r }',
    script,
    'exit 0',
  ].join('\n') + '\n';
  const result = childProcess.spawnSync(TCLSH, [], { input, encoding: 'latin1', timeout });
  assert.equal(result.error, undefined);
  assert.equal(result.stderr, '');
  return result.stdout.trim().split('\n')
    .map((line) => (line.match(/.{4}/g) || []).map((code) => String.fromCharCode(parseInt(code, 16))).join(''));
}

// The value of the only member of an object, or the error.
function value(json) {
  return run('if { [catch { out [lindex [json_parse $text] 1] } message] } then { out "error: $message" }', `{"x":${json}}`)[0];
}

test('JSON parser: values', tcl, () => {
  for (const [json, expected] of [
    ['"abc"', 'abc'], ['""', ''], ['" a  b "', ' a  b '],
    ['0', '0'], ['-12.50', '-12.50'], ['1.5e+10', '1.5e+10'],
    ['true', 'true'], ['false', 'false'], ['null', 'null'],
    ['[]', ''], ['{}', ''], ['[1,"a b",[2,3]]', '1 {a b} {2 3}'],
    ['{"a":1,"b":{"c":"d"}}', 'a 1 b {c d}'],
    [' \r\n\t[ 1 , 2 ] ', '1 2'],
  ]) {
    assert.equal(value(json), expected, json);
  }
});

test('JSON parser: escapes', tcl, () => {
  assert.equal(value(String.raw`"\"\\\/\b\f\n\r\t"`), '"\\/\b\f\n\r\t');
  assert.equal(value(String.raw`"a\u00dcb\u20ACc\u0000\u005c"`), 'aÜb€c\0\\');
  assert.equal(value(String.raw`"\\u00dc\\"`), '\\u00dc\\');
  assert.equal(value(String.raw`"[exit] $text {"`), '[exit] $text {');
});

test('JSON parser: the bytes of UTF-8 stay as they are', tcl, () => {
  // (jsonrpc_parse decodes them afterwards)
  assert.equal(value('"Ü€"'), Buffer.from('Ü€').toString('latin1'));
});

test('JSON parser: invalid requests', tcl, () => {
  const error = (text) => run('out [expr {[catch { json_parse $text } message] ? $message : "no error"}]', text)[0];
  for (const [text, expected] of [
    ['', 'unexpected end of text'], ['  ', 'unexpected end of text'],
    ['[]', '"{" expected'], ['{"a":1', 'unexpected end of text'], ['{"a":1]', '"}" expected'],
    ['{"a":"b', 'unexpected end of text'], ['{"a":"b\\', 'unexpected end of text'], ['{a:1}', '" expected'],
    ['{"a":[1;2]}', '"]" expected, but ";" found'], ['{"a":x}', 'number expected'],
    ['{"a":nul}', '"null" expected'], ['{"a":"\\x"}', 'invalid escape code ("\\x")'],
    ['{"a":"\\u12"}', 'invalid escape code ("\\u12"}")'],
  ]) {
    assert.equal(error(text), expected, text);
  }
});

test('JSON parser: an invalid \\u escape is not executed', tcl, () => {
  assert.deepEqual(run('set old [pwd]; out [catch { json_parse $text }]; out [expr {$old eq [pwd]}]', '{"a":"\\u[cd]"}'), ['1', '1']);
});

test('JSON parser: long requests with characters outside of ASCII (OpenCCU/OpenCCU#5015)', tcl, () => {
  // takes milliseconds; about half a minute if the rest is copied for each character
  const line = 'WriteLine(\\"Hallo\\");\\n';
  const script = 'Ü' + line.repeat(8000);
  const [length, last] = run('set s [lindex [json_parse $text] 1]; out [string length $s]; out [string index $s end]', `{"script":"${script}"}`);
  assert.equal(Number(length), 2 + 8000 * JSON.parse(`"${line}"`).length);
  assert.equal(last, '\n');
});
