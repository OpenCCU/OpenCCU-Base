#!/usr/bin/env node
// Tests for scripts/codemirror6/rega-lint.mjs (built into the CodeMirror 6
// bundle): how the script editor reads strings and "!" comments of a ReGa
// script, its local warnings (characters outside ISO-8859-1 and "//" or "/*",
// which are no comment in ReGa) and the brace pairs of its fold markers.
// Run with: node --test tests/webui/test-script-lint.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..', '..');
const LINT = path.join(ROOT, 'scripts', 'codemirror6', 'rega-lint.mjs');

let findReGaWarnings;
let findBracePairs;
test.before(async () => {
  ({ findReGaWarnings, findBracePairs } = await import(LINT));
});

// The warnings as "kind:text" for an easy comparison.
function warnings(text) {
  return findReGaWarnings(text).map((w) => `${w.kind}:${text.slice(w.from, w.to)}`);
}

test('a script without warnings', () => {
  assert.deepEqual(warnings('var a = 1;\nWriteLine("\xe4\xf6\xfc\xdf \xb0C");\nif (!a) { a = a / 2; }'), []);
});

test('"//" and "/*" outside of strings and comments', () => {
  assert.deepEqual(warnings('var a = 1; // comment\n/* block */ var b;'), ['cComment://', 'cComment:/*']);
});

test('no warning for "//" in strings and "! " comments', () => {
  const script = [
    'string u = "http://x/*";',
    "string v = '//';",
    'string w = ^//^;',
    'string x = """a // b""";',
    'string y = "\\" // still string";',
    '! a comment // with slashes',
  ].join('\n');
  assert.deepEqual(warnings(script), []);
});

test('"!" inside an expression is the negation, not a comment, also with a space', () => {
  // checked on ReGaHss: "if (! b)" and "c = ! b;" negate b
  assert.deepEqual(warnings('if (!a) { b = 1; } // c'), ['cComment://']);
  assert.deepEqual(warnings('if (! a) { b = 1; } // c'), ['cComment://']);
  assert.deepEqual(warnings('c = ! a; // c'), ['cComment://']);
});

test('"!" where a statement begins starts a comment also without a space, as ReGaHss reads it', () => {
  const script = [
    '!- https://homematic-forum.de/forum/viewtopic.php?p=747141#p747172',
    '!--------------------------------------------------',
    '!Comment without space with { and "quote',
    'boolean b = false;',
    'if (!b) { WriteLine("x"); } // c1',
    'WriteLine("ok"); !- comment behind a statement // ok',
    '  !indented comment // ok',
    'b = !b; // c2',
    'if (a != b) { } // c3',
  ].join('\n');
  assert.deepEqual(findReGaWarnings(script).map((w) => script.slice(w.from, w.to + 3)), ['// c1', '// c2', '// c3']);
});

test('"!" first on a line inside an expression is the negation, as ReGaHss reads it', () => {
  // checked on ReGaHss: "c = false ||" newline "!b;" gives c = true, and a
  // "!-----" behind "#" or ")" on the line before is a syntax error
  const script = [
    'boolean c = false ||',
    '!b; // c1',
    'if (true &&',
    '  !b) { WriteLine("x"); } // c2',
    's = s #',
    '!---- // c3',
    '"b";',
  ].join('\n');
  assert.deepEqual(findReGaWarnings(script).map((w) => script.slice(w.from, w.to + 3)), ['// c1', '// c2', '// c3']);
});

test('comment lines do not change where a statement can begin', () => {
  const script = [
    '!first // ok',
    '!second // ok',
    'WriteLine(1);',
    '',
    '! with space // ok',
    '!without space // ok',
    'boolean c = false ||',
    '! b // c1',
    '!b; // c2',
  ].join('\n');
  assert.deepEqual(findReGaWarnings(script).map((w) => script.slice(w.from, w.to + 3)), ['// c1', '// c2']);
});

test('";", "!" and braces in ^...^ and \'...\' strings are no code', () => {
  // checked on ReGaHss: WriteLine(^a;!b}^) and WriteLine('a;!b}') write a;!b}
  const script = [
    'if (true) {',
    '  WriteLine(^a;!b} // x^); WriteLine(\'a;!b} // y\'); // c1',
    '  WriteLine(\'it\\\'s\'); // c2',
    '}',
  ].join('\n');
  assert.deepEqual(findReGaWarnings(script).map((w) => script.slice(w.from, w.to + 3)), ['// c1', '// c2']);
  assert.deepEqual(findBracePairs(script), [{open: script.indexOf('{'), close: script.lastIndexOf('}')}]);
});

test('the brace pairs skip strings and comments like the warnings', () => {
  const script = [
    'if (a) { ! comment with }',
    '  string s = "}" # """{""";',
    '  if (! b) {',
    '    WriteLine(s);',
    '  }',
    '}',
  ].join('\n');
  const line = (pos) => script.slice(0, pos).split('\n').length;
  assert.deepEqual(findBracePairs(script).map((p) => [line(p.open), line(p.close)]), [[3, 5], [1, 6]]);
});

test('characters outside ISO-8859-1, everywhere and as one warning per run', () => {
  assert.deepEqual(warnings('string s = "5 €";\n! “quoted”\nWriteLine("😀😀");'),
    ['nonLatin1:€', 'nonLatin1:“', 'nonLatin1:”', 'nonLatin1:😀😀']);
});

test('an escaped character outside ISO-8859-1 is still found', () => {
  assert.deepEqual(warnings('string s = "a\\\u20ac b"; // c'), ['nonLatin1:\u20ac', 'cComment://']);
});

test('a comment stays a comment after a character outside ISO-8859-1', () => {
  const script = '! \u20ac see // here "\nWriteLine(1); // c';
  assert.deepEqual(findReGaWarnings(script).map((w) => [w.kind, w.from]),
    [['nonLatin1', 2], ['cComment', script.lastIndexOf('//')]]);
});

test('a string that is not closed does not hide later warnings of characters', () => {
  assert.deepEqual(warnings('string s = "open // €'), ['nonLatin1:€']);
});

test('the texts of the warnings exist in both languages', () => {
  for (const lang of ['de', 'en']) {
    const file = fs.readFileSync(path.join(ROOT, 'src', 'webui', 'www', 'webui', 'js', 'lang', lang,
      'translate.lang.extension.js'), 'latin1');
    for (const key of ['dialogScriptLintNonLatin1', 'dialogScriptLintCComment']) {
      assert.ok(file.includes(`"${key}" :`), `${lang}: ${key}`);
    }
  }
  const entry = fs.readFileSync(path.join(ROOT, 'scripts', 'codemirror6', 'entry.js'), 'utf8');
  assert.match(entry, /import \{findBracePairs, findReGaObjects, findReGaObjectString, findReGaWarnings, startsAt, toReGaString\} from "\.\/rega-lint\.mjs";/);
  assert.match(entry, /key: "dialogScriptLintNonLatin1"/);
  assert.match(entry, /key: "dialogScriptLintCComment"/);
});

test('the scanner does not depend on String.prototype.startsWith, which Prototype 1.6.1 replaces', () => {
  // the startsWith of Prototype 1.6.1, loaded by the WebUI: ignores the position
  const native = String.prototype.startsWith;
  // eslint-disable-next-line no-extend-native
  String.prototype.startsWith = function (pattern) { return this.indexOf(pattern) === 0; };
  try {
    assert.deepEqual(warnings('var a = 1;\nstring x = """a // b""";\n// c'), ['cComment://']);
    // a long script stays fast: with the startsWith of Prototype, each character searched the whole script
    const long = 'var a = 1; ! comment\nWriteLine("x");\n'.repeat(4000);
    const start = Date.now();
    findReGaWarnings(long);
    assert.ok(Date.now() - start < 1000, `${Date.now() - start} ms`);
  } finally {
    String.prototype.startsWith = native;
  }
  for (const file of ['entry.js', 'rega-lint.mjs']) {
    const source = fs.readFileSync(path.join(ROOT, 'scripts', 'codemirror6', file), 'utf8');
    assert.ok(!/\.startsWith\(/.test(source.replace(/^\s*\/\/.*$/gm, '')), `${file} calls startsWith`);
  }
});

test('the editor does not write the script back into its textarea after every change', () => {
  // all callers read the text with getValue(); writing the whole script into
  // the hidden textarea after every change made typing slow with long scripts
  const entry = fs.readFileSync(path.join(ROOT, 'scripts', 'codemirror6', 'entry.js'), 'utf8');
  assert.doesNotMatch(entry, /textarea\.value\s*=/);
  assert.match(entry, /doc: docFromTextarea\(textarea\)/);
});

test('the indent guides only move with the text while typing and are computed anew after a pause', () => {
  const entry = fs.readFileSync(path.join(ROOT, 'scripts', 'codemirror6', 'entry.js'), 'utf8');
  const plugin = entry.slice(entry.indexOf('const regaIndentGuides'), entry.indexOf('}, {decorations: (plugin) => plugin.decorations});'));
  assert.match(plugin, /this\.decorations = this\.decorations\.map\(update\.changes\);/);
  assert.match(plugin, /setTimeout\([\s\S]*INDENT_GUIDE_DELAY\)/);
  assert.match(plugin, /clearTimeout\(this\.timer\)/);
});
