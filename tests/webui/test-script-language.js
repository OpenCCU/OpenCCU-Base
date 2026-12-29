#!/usr/bin/env node
// Tests for the suggestions of the script editor in code: the description of
// the language (scripts/codemirror6/rega-language.json) and the types
// scripts/codemirror6/rega-types.mjs finds for what is before a ".".
// Run with: node --test tests/webui/test-script-language.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const SOURCE = path.join(__dirname, '..', '..', 'scripts', 'codemirror6');
const LANGUAGE = JSON.parse(fs.readFileSync(path.join(SOURCE, 'rega-language.json'), 'utf8'));

let types;
let lint;
test.before(async () => {
  types = await import(path.join(SOURCE, 'rega-types.mjs'));
  lint = await import(path.join(SOURCE, 'rega-lint.mjs'));
});

// the type at "|", undefined where nothing of the language is suggested
function typeAt(script) {
  const pos = script.indexOf('|');
  assert.ok(pos >= 0, script);
  const place = types.findReGaPlace(script.replace('|', ''), pos, LANGUAGE);
  return place ? place.type : undefined;
}

function check(cases) {
  for (const [script, type] of cases) {
    assert.deepEqual(typeAt(script), type, script);
  }
}

test('the description of the language is consistent', () => {
  const { methods, methodGroups, lists, objectTypes, globalTypes, elements, globals, constants } = LANGUAGE;
  const constantNames = Object.values(constants).flat();
  assert.equal(new Set(constantNames).size, constantNames.length);
  const used = new Set(Object.values(methods).flat());
  assert.deepEqual([...used].sort(), Object.keys(methodGroups).sort());
  const isType = (type) => ['any', 'object', 'element', 'self'].includes(type) || type in methods;
  const results = Object.values(methodGroups).flatMap((group) => Object.values(group));
  for (const type of [...results, ...Object.values(lists), ...Object.values(objectTypes),
    ...Object.values(globalTypes), ...Object.values(elements), ...Object.keys(elements)]) {
    assert.ok(type.split(':').every(isType), type);
  }
  for (const name of [...Object.keys(lists), ...Object.keys(objectTypes)]) {
    assert.ok(constantNames.includes(name), name);
  }
  assert.ok(Object.keys(globalTypes).every((name) => globals.includes(name) || constantNames.includes(name)));
});

test('the names of the objects of every list are suggested', () => {
  for (const list of Object.keys(LANGUAGE.lists)) {
    const script = `dom.GetObject(${list}).Get("`;
    assert.equal(lint.findReGaObjectString(script, script.length).list, list);
  }
});

test('a word without a "." and places without code', () => {
  check([
    ['Wri|', null], ['a = ID_|', null], ['if (x) { |', null],
    ['WriteLine("dom.|', undefined], ['! dom.|', undefined], ['!- dom.|', undefined],
    ['a = 1.|', undefined], ['a = 1.5|', undefined], ['a = 12|', undefined],
  ]);
});

test('objects from the lists, by name and by ID', () => {
  check([
    ['dom.|', 'dom'], ['system.Da|', 'system'], ['web.|', 'web'],
    ['dom.GetObject(ID_SYSTEM_VARIABLES).|', 'list:variable'],
    ['dom.GetObject (ID_ROOMS) . Get ("x") .|', 'room'],
    ['(dom.GetObject(ID_DATAPOINTS)).Get(dev#".CMD_EXEC").|', 'datapoint'],
    ['datapoints.Get("x").|', 'datapoint'],
    ['dom.GetObject("Licht").|', { name: 'Licht' }],
    ['dom.GetObject(1234).|', { name: '1234' }],
    ['dom.GetObject("a"#b).|', 'object'],
    ['dom.GetObject(x).|', 'object'],
    ['dom.GetObject("$this$").|', 'program'], ['dom.GetObject($this$).|', 'program'], ['dom.GetObject("$src$").|', { name: '$src$' }],
    ['dom.CreateObject(OT_ENUM, "x").|', 'list'], ['dom.CreateObject(OT_VARDP).|', 'variable'],
  ]);
});

test('Channel() and Device() return an ID', () => {
  check([
    ['dom.GetObject("K").DPByHssDP("STATE").|', 'datapoint'],
    ['datapoints.Get("x").Channel().|', 'id:channel'],
    ['dom.GetObject(datapoints.Get("x").Channel()).|', 'channel'],
    ['dom.GetObject(dom.GetObject(datapoints.Get("x").Channel()).Device()).|', 'device'],
    ['object o = channels.Get("x"); dom.GetObject(o.ID()).|', 'channel'],
    ['object o = channels.Get("x"); dom.GetObject(o).|', 'channel'],
  ]);
});

test('foreach gives the ID of what is in a list', () => {
  check([
    ['foreach(s, dom.GetObject(ID_DEVICES).EnumIDs()) { dom.GetObject(s).|', 'device'],
    ['object f = dom.GetObject(ID_FUNCTIONS).Get("x"); foreach (s, f.EnumUsedIDs ()) { dom.GetObject(s).|', 'channel'],
    ['object d = devices.Get("x"); foreach(c, d.Channels()) { foreach(p, dom.GetObject(c).DPs()) { dom.GetObject(p).|', 'datapoint'],
    ['foreach(r, channels.Get("x").ChnRoom()) { dom.GetObject(r).|', 'room'],
    ['string t; foreach(t, "a,b".Split(",")) { t.|', 'string'],
  ]);
});

test('values and what their methods return', () => {
  check([
    ['"abc".|', 'string'], ['("a" # b).|', 'string'], ['(a == b).|', 'boolean'],
    ['system.Date("%F").ToTime().|', 'time'], ['system.Date("%F").ToTime().ToInteger().|', 'integer'],
    ['web.webGetValueFromList(a, 0).|', 'string'],
    ['localtime.|', 'time'], ['time t = currenttime; t.|', 'time'],
    ['WriteLine("x: " # system.Date("%F").|', 'string'],
    ['dom.GetObject("SV").Value().|', 'any'], ['foo.|', 'any'], ['foo(1).|', 'any'],
  ]);
});

test('the last assignment before the cursor gives the type of a variable, as in ReGaHss', () => {
  check([
    ['string s = "a"; s = 5; s.|', 'integer'], ['integer i = 1; i = "a"; i.|', 'string'],
    ['string s = "a"; s.| s = 5;', 'string'],
    // a calculation is not evaluated: the declaration counts
    ['time t; string d = system.Date("%F"); t = d.ToTime() + 24*3600; t.|', 'time'],
    ['integer n = 1; n = "a"; n = n + 1; n.|', 'integer'],
    ['var v = 1.5; v.|', 'real'], ['var v; v.|', 'any'], ['object o; o.|', 'object'],
    // not the assignment that is still typed
    ['object o = channels.Get("x"); o = o.|', 'channel'],
    // a comparison is no assignment
    ['integer i = 1; if (i == "a") { i.|', 'integer'],
  ]);
});

test('the methods of a type', () => {
  const methods = (type) => types.findReGaMethods(type, LANGUAGE);
  assert.ok(methods('string').includes('Substr') && !methods('string').includes('DPByHssDP'));
  assert.ok(methods('id:channel').includes('ToInteger') && !methods('id:channel').includes('DPByHssDP'));
  assert.ok(methods('list:channel').includes('EnumIDs'));
  assert.ok(methods('object').includes('DPByHssDP') && methods('object').includes('EnumIDs'));
  assert.ok(!methods('object').includes('Substr') && !methods('object').includes('GetObject'));
  assert.ok(methods('any').includes('Substr') && methods('any').includes('DPByHssDP') && !methods('any').includes('Exec'));
  assert.equal(new Set(methods('any')).size, methods('any').length);
});

test('further methods a script calls', () => {
  assert.deepEqual(types.findUnknownMethods('o.ValueMin(); o.State(); "x.Text()"; ! x.Comment()\n o.ValueMin();', LANGUAGE), ['ValueMin']);
});

test('the variables a script declares, and no other words of it', () => {
  const variables = (text) => types.findReGaVariables(text, LANGUAGE);
  assert.deepEqual(variables('string sName = "real text"; ! integer iNo\nobject oDev = dom.GetObject("x");\n' +
    'foreach(sName, oDev.Channels()) { real rTemp = 1.5; undeclared = rTemp; }\nstring sName;'), ['sName', 'oDev', 'rTemp']);
  assert.deepEqual(variables('string'), []);
  assert.deepEqual(variables(''), []);
});

test('the suggested words of the language, each once', () => {
  const words = types.findReGaWords(LANGUAGE);
  // each is a word of the highlighting
  assert.deepEqual(words.map((word) => word.label).sort(), [...LANGUAGE.suggestions].sort());
  assert.ok(!words.some((word) => word.label === 'WriteXML'));
  assert.equal(new Set(words.map((word) => word.label)).size, words.length);
  assert.ok(words.some((word) => word.label === 'WriteLine') && words.some((word) => word.label === 'ivtFloat'));
});

test('the names are sorted by where what is typed is in them', () => {
  const names = ['Badsensor:5', 'Mein Sonnendach', 'sonne_azimut', 'Sonnensensor', 'Sonnensensor:3', 'Straße oben', 'Test'];
  const options = names.map((label) => ({ label }));
  const filter = (typed) => types.filterNames(options, typed).map((option) => option.label);
  assert.deepEqual(filter('so'), ['sonne_azimut', 'Sonnensensor', 'Sonnensensor:3', 'Mein Sonnendach', 'Badsensor:5', 'Straße oben']);
  assert.deepEqual(filter('SONNENS'), ['Sonnensensor', 'Sonnensensor:3']);
  assert.deepEqual(filter(''), names);
  assert.deepEqual(filter('xyz'), []);
  assert.deepEqual(types.matchName('Sonnensensor', 'so').ranges, [0, 2]);
  assert.deepEqual(types.matchName('Badsensor', 'bse'), { rank: 3, ranges: [0, 1, 3, 4, 4, 5] });
});
