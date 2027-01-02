#!/usr/bin/env node
// Tests for the delay of an activity in the program editor:
// - src/webui/www_source/ise/js/iseProgramDelay.js
// - SetValueParam() in src/webui/www_source/ise/js/iseFunctions.js
// - its use in esp/side.inc and the check in esp/side.fn (checked as text,
//   ReGa does not run here)
// Run with: node --test tests/webui/test-program-delay.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...file) => fs.readFileSync(path.join(WEBUI, ...file), 'latin1').replace(/\r\n/g, '\n');
const SOURCE = read('www_source', 'ise', 'js', 'iseProgramDelay.js');
const SIDE_INC = read('rega', 'www', 'esp', 'side.inc');
const SIDE_FN = read('rega', 'www', 'esp', 'side.fn');
const ISE_FUNCTIONS = read('www_source', 'ise', 'js', 'iseFunctions.js');
const SECONDS = 0, MINUTES = 1, HOURS = 2;

// An editor showing the stored delay value/unitIndex of the activity 7.
function editor(value, unitIndex) {
  const number = {
    value: String(value), defaultValue: String(value),
    setAttribute(name, text) { assert.equal(name, 'value'); this.defaultValue = text; },
  };
  const unit = {
    selectedIndex: unitIndex,
    options: [0, 1, 2].map((i) => ({ defaultSelected: i === unitIndex })),
  };
  const sent = [];
  const messages = [];
  const answers = [];
  let closeHint = null;
  let removed = false;
  const document = {
    activeElement: null,
    getElementById: (id) => (removed ? null : { delay7: number, tm7unit: unit }[id] || null),
  };
  const context = vm.createContext({
    document,
    translateKey: (key) => (key === 'programDelayLimits' ? '%s/%s/%s' : key + ' %s %s'),
    MessageBox: { show: (title, text, callback) => { messages.push(text); closeHint = callback; } },
    iseSingleDestination: { SetValueParam: (id, text, onStored) => { sent.push(text); answers.push(onStored); } },
  });
  context.window = context;
  vm.runInContext(SOURCE, context);
  const delay = context.iseProgramDelay;
  return {
    context, number, unit, sent, messages, document, delay,
    type(text) { number.value = text; delay.changed(7); },
    select(index) { unit.selectedIndex = index; delay.changed(7); },
    // ReGa answers the oldest open request.
    answer(stored) { answers.shift()(stored); },
    removeFields() { removed = true; },
    closeHint() { closeHint(); },
    leave(from, to) { delay.left(7, { target: from, relatedTarget: to || null }); },
  };
}

test('valid delays are stored as hh:mm:ss and stay as entered', () => {
  for (const [text, unit, stored] of [
    ['120', SECONDS, '00:02:00'], ['86399', SECONDS, '23:59:59'], ['120', MINUTES, '02:00:00'],
    ['130', MINUTES, '02:10:00'], ['1439', MINUTES, '23:59:00'], ['23', HOURS, '23:00:00'],
    ['0', SECONDS, '00:00:00'], ['08', HOURS, '08:00:00'],
  ]) {
    const e = editor(5, unit);
    e.type(text);
    e.leave(e.number);
    assert.deepEqual(e.sent, [stored]);
    assert.equal(e.number.value, String(Number(text)));
    assert.equal(e.unit.selectedIndex, unit);
    assert.deepEqual(e.messages, []);
  }
});

test('a delay that is too long is set to the maximum of its unit with a hint', () => {
  for (const [text, unit, max, stored] of [
    ['24', HOURS, '23', '23:00:00'], ['1440', MINUTES, '1439', '23:59:00'], ['86400', SECONDS, '86399', '23:59:59'],
  ]) {
    const e = editor(5, unit);
    e.type(text);
    assert.deepEqual(e.sent, []);
    e.leave(e.number);
    assert.deepEqual(e.sent, [stored]);
    assert.equal(e.number.value, max);
    assert.equal(e.messages.length, 1);
    assert.match(e.messages[0], /^programDelayTooLong .*23\/1439\/86399$/);
  }
});

test('anything but a whole number returns to the stored delay with a hint', () => {
  for (const text of ['', 'abc', '-5', '1,5', '1.5', '1e3', '<b>']) {
    const e = editor(5, MINUTES);
    e.type(text);
    e.leave(e.number);
    assert.deepEqual(e.sent, []);
    assert.equal(e.number.value, '5');
    assert.equal(e.unit.selectedIndex, MINUTES);
    assert.match(e.messages[0], /^programDelayInvalid /);
  }
});

test('the delay is not checked on the way from the number to the unit', () => {
  const e = editor(2, HOURS);
  e.type('130');
  e.leave(e.number, e.unit);
  e.select(MINUTES);
  e.leave(e.unit);
  assert.deepEqual(e.sent, ['02:10:00']);
  assert.deepEqual(e.messages, []);
});

test('the delay is not checked when only the window loses the focus', () => {
  const e = editor(2, HOURS);
  e.type('130');
  e.document.activeElement = e.number;
  e.leave(e.number);
  assert.deepEqual(e.messages, []);
});

test('the attributes of the fields follow the stored delay ("innerHTML +=" of a new branch)', () => {
  const e = editor(2, HOURS);
  e.type('12');
  e.select(MINUTES);
  assert.equal(e.number.defaultValue, '12');
  assert.deepEqual(e.unit.options.map((option) => option.defaultSelected), [false, true, false]);
});

test('the program is not saved while the hint about a corrected delay is open', () => {
  for (const text of ['24', 'abc']) {
    const e = editor(2, HOURS);
    e.type('3');
    e.leave(e.number);
    assert.equal(e.delay.beforeSave(), true);
    e.type(text);
    e.leave(e.number);
    assert.equal(e.delay.beforeSave(), false);
    e.closeHint();
    assert.equal(e.delay.beforeSave(), true);
  }
  const page = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programs.htm');
  for (const name of ['SaveProgramEdit', 'CopyToNewProgram']) {
    assert.match(page, new RegExp('\\n  ' + name + ' = function\\([a-z,]+\\)\\n  \\{\\n    if\\( !iseProgramDelay\\.beforeSave\\(\\) \\) \\{ return; \\}'));
  }
});

test('"Back" leaves the focus in the field, so that no hint appears when the editor is left', () => {
  const page = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programs.htm');
  assert.match(page, /onmousedown='return false;' onclick='CancelProgramEdit\(/);
  assert.match(page, /CancelProgramEdit = function\(copy\)\n  \{\n    iseProgramDelay\.discard\('#prgrulecontent'\);/);
});

test('discard() returns to the stored delay, so that the fields lose the focus without a hint', () => {
  const e = editor(2, HOURS);
  e.number.id = 'delay7';
  e.number.value = '24';
  e.unit.selectedIndex = MINUTES;
  e.context.jQuery = () => ({ find: () => ({ each: (callback) => callback.call(e.number) }) });
  e.delay.discard('#prgrulecontent');
  e.leave(e.number);
  assert.equal(e.number.value, '2');
  assert.equal(e.unit.selectedIndex, HOURS);
  assert.deepEqual(e.sent, []);
  assert.deepEqual(e.messages, []);
});

test('the fields use iseProgramDelay and the order of its units', () => {
  assert.equal(SIDE_INC.match(/onchange="iseProgramDelay\.changed\('#oSD\.ID\(\)#'\);" onblur="iseProgramDelay\.left\('#oSD\.ID\(\)#',event\);"/g).length, 2);
  assert.match(SIDE_INC, /ruleActivitySelectSeconds[\s\S]*ruleActivitySelectMinutes[\s\S]*ruleActivitySelectHours/);
  assert.match(read('www_source', 'jsfiles.txt'), /^ise\/js\/iseProgramDelay\.js$/m);
});

test('the activity is loaded again only if ReGa refused the delay', () => {
  const body = ISE_FUNCTIONS.slice(ISE_FUNCTIONS.indexOf('  SetValueParam: function'), ISE_FUNCTIONS.indexOf('  SetValueParamType: function'));
  assert.match(body, /onStored\(t\.responseText\.strip\(\) == "true"\);/);
  assert.doesNotMatch(body, /ReloadSingleDestination/);
  assert.match(SIDE_FN, /bIsDelay = \( oTmp\.DestinationValueParamType\(\) == ivtDelay \);/);
  assert.match(SIDE_FN, /bIsValid = \( \("2007-01-01 "#sDelay\)\.ToTime\(\)\.Format\("%H:%M:%S"\) == sDelay \);/);
  assert.match(SIDE_FN, /if\( bIsDelay && bIsValid \)\n      \{\n        Write\( oTmp\.DestinationValueParam\( sDelay \) \);/);
});

// Runs steps on an editor and returns how often the activity was loaded again after each of them.
function run(e, ...steps) {
  let reloads = 0;
  e.context.ReloadSingleDestination = (id) => { assert.equal(id, '7'); reloads++; };
  return steps.map((step) => {
    if (step === 'store') { e.type('9'); }
    else if (step === 'stored') { e.answer(true); }
    else if (step === 'refused') { e.answer(false); }
    else if (step === 'removed') { e.removeFields(); }
    else if (step === 'add') { e.delay.readStarted(true); }
    else if (step === 'added') { e.delay.readDone(true); }
    else if (step === 'read') { e.delay.readStarted(); }
    else if (step === 'shown') { e.delay.readDone(); }
    else { assert.fail(step); }
    return reloads;
  });
}

test('an activity is loaded again after its delay was stored while something was loading', () => {
  const reloads = (...steps) => run(editor(5, SECONDS), ...steps);
  // one after the other
  assert.deepEqual(reloads('store', 'stored', 'read', 'shown', 'store', 'stored'), [0, 0, 0, 0, 0, 0]);
  // at the same time: once, after the last answer
  assert.deepEqual(reloads('read', 'store', 'shown', 'stored'), [0, 0, 0, 1]);
  assert.deepEqual(reloads('read', 'store', 'stored', 'shown', 'read', 'shown'), [0, 0, 0, 1, 1, 1]);
  assert.deepEqual(reloads('store', 'read', 'read', 'stored', 'shown', 'shown'), [0, 0, 0, 0, 0, 1]);
  // refused by ReGa
  assert.deepEqual(reloads('store', 'refused'), [0, 1]);
  // deleted meanwhile
  assert.deepEqual(reloads('read', 'store', 'stored', 'removed', 'shown'), [0, 0, 0, 0, 0]);
  // a branch is added while the delay of one already shown is changed
  assert.deepEqual(reloads('add', 'store', 'stored', 'added'), [0, 0, 0, 0]);
  // the page is loaded again while the delay is still being stored
  assert.deepEqual(reloads('store', 'add', 'stored', 'added'), [0, 0, 0, 1]);
});

test('the delays of an activity are sent one after the other, the last one wins', () => {
  const e = editor(5, SECONDS);
  e.context.ReloadSingleDestination = () => assert.fail('not loaded again');
  e.type('120');
  e.type('121');
  e.select(MINUTES);
  assert.deepEqual(e.sent, ['00:02:00']);
  e.answer(true);
  assert.deepEqual(e.sent, ['00:02:00', '02:01:00']);
  e.answer(true);
  e.type('1');
  assert.deepEqual(e.sent, ['00:02:00', '02:01:00', '00:01:00']);
  // a refused delay does not matter if another one follows
  e.type('2');
  e.answer(false);
  e.answer(true);
  assert.equal(e.sent.length, 4);
});

test('the editor page reports its reads and waits for the changed fields before saving', () => {
  const page = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programs.htm');
  const body = (name) => {
    const start = page.indexOf('  ' + name + ' = function');
    return page.slice(start, page.indexOf('\n  };', start));
  };
  for (const [name, request, isNew] of [
    ['ReloadSingleDestination', 'Updater', ''], ['ReloadRule', 'Request', ''], ['LoadRule', 'Request', 'true'],
  ]) {
    assert.match(body(name), new RegExp('iseProgramDelay\\.readStarted\\(' + isNew + '\\);\\n    new Ajax\\.' + request));
    assert.equal(body(name).split('iseProgramDelay.readDone(' + isNew + ');').length, 2);
  }
  for (const name of ['SaveProgramEdit', 'CopyToNewProgram']) {
    assert.match(body(name), /iseProgramSort\.whenFieldsSaved\( function\(\) \{\n(      (\/\/|var) .*\n)*      setTimeout\(/);
  }
});
