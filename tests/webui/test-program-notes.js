#!/usr/bin/env node
// Tests for the notes in the program editor: a branch, condition or activity
// keeps its note as meta data of its ReGa object.
// - isePrograms.SetNote() in src/webui/www_source/ise/js/iseFunctions.js
// - EditProgramNote() in src/webui/rega/www/pages/tabs/admin/views/programs.htm
// - the ReGa functions in src/webui/rega/www/esp/programs.fn and their use in
//   rule.inc and esp/programs.htm (checked as text, ReGa does not run here)
// Run with: node --test tests/webui/test-program-notes.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

const ISE_FUNCTIONS = read('www_source', 'ise', 'js', 'iseFunctions.js');
const REGA_JS = read('www_source', 'ise', 'js', 'rega.js');
const EDITOR_PAGE = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programs.htm');
const PROGRAMS_FN = read('rega', 'www', 'esp', 'programs.fn');
const RULE_INC = read('rega', 'www', 'esp', 'rule.inc');
const ESP_PROGRAMS = read('rega', 'www', 'esp', 'programs.htm');
const YESNO_DIALOG = read('www_source', 'webui', 'js', 'dialog', 'yesnodialog.js');

function loadReGa() {
  const context = { escape: globalThis.escape };
  vm.runInNewContext(REGA_JS, context);
  return context.ReGa;
}

// Reads the value of the ReGa string literal "name" from a post body.
function literal(body, name) {
  const start = body.indexOf('string ' + name + ' = "');
  assert.notEqual(start, -1, 'no literal ' + name);
  let i = start + ('string ' + name + ' = "').length;
  let value = '';
  const map = { '\\': '\\', '\'': '\'', '"': '"', t: '\t', n: '\n', r: '\r' };
  for (; i < body.length && body[i] !== '"'; i++) {
    if (body[i] === '\\') { i++; value += map[body[i]]; } else { value += body[i]; }
  }
  return value;
}

// Loads iseFunctions.js with the real ReGa.escapeString() and an encode()
// that leaves the post body readable.
function loadIseFunctions() {
  const requests = [];
  const reloaded = [];
  const messages = [];
  const removed = [];
  const ReGa = loadReGa();
  const context = {
    Class: { create: () => function () { if (this.initialize) { this.initialize.apply(this, arguments); } } },
    Ajax: { Request: function (url, opts) { requests.push({ url, opts }); } },
    ReGa: { encode: (pb) => pb, escapeString: ReGa.escapeString },
    MessageBox: { show: (title, text) => messages.push({ title, text }) },
    translateKey: (key) => key,
    ReloadRule: (rid) => reloaded.push(String(rid)),
    $: (id) => ({ remove: () => removed.push(id) }),
    SessionId: '@test@',
    dbg: false,
  };
  vm.createContext(context);
  vm.runInContext('String.prototype.strip = function () { return this.trim(); };', context);
  vm.runInContext(ISE_FUNCTIONS, context);
  return { context, requests, reloaded, messages, removed };
}

test('SetNote sends the action, the ids and the note as ReGa literals', () => {
  const env = loadIseFunctions();
  const note = 'a \'b\' "c" \\ & <d>\nline 2\r\nä';
  env.context.isePrograms.SetNote('1010', '1012', note);
  assert.equal(env.requests.length, 1);
  const body = env.requests[0].opts.postBody;
  assert.equal(env.requests[0].url, '/esp/programs.htm?sid=@test@');
  assert.equal(literal(body, 'action'), 'SetProgramNote');
  assert.equal(literal(body, 'rid'), '1010');
  assert.equal(literal(body, 'id'), '1012');
  assert.equal(literal(body, 'note'), note);
});

test('SetNote reloads the rule after saving', () => {
  const env = loadIseFunctions();
  env.context.isePrograms.SetNote('1010', '1010', 'x');
  env.requests[0].opts.onComplete({ responseText: 'OK\n' });
  assert.deepEqual(env.reloaded, ['1010']);
  assert.equal(env.messages.length, 0);
});

test('SetNote drops an ELSE branch removed with its note and reloads the parent rule', () => {
  const env = loadIseFunctions();
  env.context.isePrograms.SetNote('1020', '1020', '');
  env.requests[0].opts.onComplete({ responseText: 'removedRule:1010\n' });
  assert.deepEqual(env.removed, ['rule1020']);
  assert.deepEqual(env.reloaded, ['1010']);
  assert.equal(env.messages.length, 0);
});

test('SetNote reports an error and still reloads the rule', () => {
  for (const answer of ['ERR|scope', 'ERR|write', '', 'ScriptRuntimeError']) {
    const env = loadIseFunctions();
    env.context.isePrograms.SetNote('1010', '1011', 'x');
    env.requests[0].opts.onComplete({ responseText: answer });
    assert.deepEqual(env.reloaded, ['1010'], answer);
    assert.equal(env.messages.length, 1, answer);
    assert.equal(env.messages[0].text, 'programNoteSaveFailed');
  }
});

// Runs EditProgramNote() of the editor page with a stub of YesNoDialog and the DOM.
function loadEditor() {
  const sent = [];
  const dialogs = [];
  const ariaRoots = [];
  function element(tag) {
    return {
      tagName: tag.toUpperCase(), children: [], attributes: {}, value: '', focused: false,
      appendChild(child) { this.children.push(child); },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; },
      focus() { this.focused = true; },
    };
  }
  function YesNoDialog(title, content, callback, contentType) {
    this.title = title; this.content = content; this.callback = callback; this.contentType = contentType;
    this.contentElement = element('div');
    this.btnTextYes = (text) => { this.yes = text; };
    this.btnTextNo = (text) => { this.no = text; };
    this.resetHeight = () => { this.resized = true; };
    this.yesDisabled = false;
    this.btnYesDisable = () => { this.yesDisabled = true; };
    this.btnYesEnable = () => { this.yesDisabled = false; };
    dialogs.push(this);
  }
  YesNoDialog.RESULT_NO = 0;
  YesNoDialog.RESULT_YES = 1;
  const context = {
    document: { createElement: element },
    YesNoDialog,
    translateKey: (key) => ({
      programNoteCharsLeft: '%s Zeichen \u00fcbrig',
      programNoteCharsOver: '%s Zeichen \u00fcber dem Limit von %s',
    })[key] || key,
    applyAriaKeys: (root) => ariaRoots.push(root),
    unescape: globalThis.unescape,
    isePrograms: { SetNote: (rid, id, note) => sent.push({ rid, id, note }) },
  };
  vm.createContext(context);
  const start = EDITOR_PAGE.indexOf('  EditProgramNote = function');
  assert.notEqual(start, -1, 'EditProgramNote() not found');
  const end = EDITOR_PAGE.indexOf('\n  };', start);
  vm.runInContext(EDITOR_PAGE.slice(start, end + 5), context);
  return { context, sent, dialogs, ariaRoots, element };
}

// Opens the dialog for an icon whose data-note is the stored note encoded as
// UriEncode() of ReGa does it (ISO-8859-1 bytes as %XX).
function open(env, stored) {
  const icon = env.element('span');
  if (stored !== null) {
    icon.setAttribute('data-note', Array.from(Buffer.from(stored, 'latin1'))
      .map((b) => (/[A-Za-z0-9]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : '%' + b.toString(16).toUpperCase().padStart(2, '0')))
      .join(''));
  }
  env.context.EditProgramNote('1010', '1012', 256, icon);
  const dlg = env.dialogs[env.dialogs.length - 1];
  const box = dlg.contentElement.children[0];
  return { dlg, box, editor: box.children[0], clear: box.children[1], counter: dlg.contentElement.children[1] };
}

test('the dialog shows the stored note', () => {
  const env = loadEditor();
  const stored = 'Licht "aus" & <an>\nZeile 2 äöü';
  const { dlg, editor, clear } = open(env, stored);
  assert.equal(editor.value, stored);
  assert.equal(editor.maxLength, undefined, 'no maxlength: the browser would cut pasted text');
  assert.equal(editor.className, 'ProgramNoteEditor');
  assert.equal(editor.getAttribute('data-aria-key'), 'programNoteEdit');
  assert.equal(editor.focused, true);
  assert.equal(dlg.contentType, 'html');
  assert.equal(dlg.title, 'programNoteEdit');
  assert.equal(dlg.yes, 'btnOk');
  assert.equal(dlg.no, 'btnCancel');
  assert.equal(clear.src, '/ise/img/delete.png');
  assert.equal(clear.getAttribute('data-aria-key'), 'programNoteClear');
  assert.equal(clear.getAttribute('role'), 'button');
  assert.equal(env.ariaRoots.length, 1);
});

test('the dialog opens empty without a stored note', () => {
  const env = loadEditor();
  const { editor } = open(env, null);
  assert.equal(editor.value, '');
});

test('OK saves the note, Cancel saves nothing', () => {
  const env = loadEditor();
  let { dlg, editor } = open(env, 'alt');
  editor.value = 'neu';
  dlg.callback(0);
  assert.deepEqual(env.sent, []);
  ({ dlg, editor } = open(env, 'alt'));
  editor.value = 'neu';
  dlg.callback(1);
  assert.deepEqual(env.sent, [{ rid: '1010', id: '1012', note: 'neu' }]);
});

test('the counter shows the characters left and disables OK over the limit', () => {
  const env = loadEditor();
  const { dlg, editor, clear, counter } = open(env, 'x'.repeat(250));
  assert.equal(counter.textContent, '6 Zeichen \u00fcbrig');
  assert.equal(counter.className, 'ProgramNoteCounter');
  assert.equal(counter.getAttribute('aria-live'), 'polite');
  assert.equal(dlg.yesDisabled, false);
  editor.value = 'x'.repeat(256);
  editor.oninput();
  assert.equal(counter.textContent, '0 Zeichen \u00fcbrig');
  assert.equal(dlg.yesDisabled, false);
  editor.value = 'x'.repeat(300);
  editor.oninput();
  assert.equal(counter.textContent, '44 Zeichen \u00fcber dem Limit von 256');
  assert.equal(counter.className, 'ProgramNoteCounter ProgramNoteCounterOver');
  assert.equal(dlg.yesDisabled, true);
  clear.onclick();
  assert.equal(counter.textContent, '256 Zeichen \u00fcbrig');
  assert.equal(dlg.yesDisabled, false);
});

test('a stored note over the limit opens with OK disabled and can be shortened', () => {
  const env = loadEditor();
  const { dlg, editor, counter } = open(env, 'y'.repeat(260));
  assert.equal(editor.value.length, 260);
  assert.equal(counter.textContent, '4 Zeichen \u00fcber dem Limit von 256');
  assert.equal(dlg.yesDisabled, true);
  editor.value = editor.value.slice(0, 256);
  editor.oninput();
  assert.equal(dlg.yesDisabled, false);
  dlg.callback(1);
  assert.equal(env.sent[0].note.length, 256);
});

// Loads yesnodialog.js with a minimal DOM and jQuery stub; returns the dialog and its button classes.
function loadYesNoDialog() {
  const buttons = { '#btnYes': { classes: new Set(), attrs: {} } };
  const results = [];
  const nodes = [];
  function node() {
    const n = { attrs: {}, appendChild() {}, setAttribute(k, v) { this.attrs[k] = String(v); }, set className(v) { this.cls = v; }, onclick: null };
    nodes.push(n);
    return n;
  }
  function jq(selector) {
    const b = buttons[selector] || { classes: new Set(), attrs: {} };
    const api = {
      addClass(c) { b.classes.add(c); return api; },
      removeClass(c) { b.classes.delete(c); return api; },
      attr(n, v) { b.attrs[n] = v; return api; },
      removeAttr(n) { delete b.attrs[n]; return api; },
      height() { return 0; }, css() { return api; }, text() { return api; },
    };
    return api;
  }
  const context = {
    Class: { create: (proto) => { const C = function () { this.initialize.apply(this, arguments); }; C.prototype = proto; return C; } },
    document: { createElement: node, createTextNode: () => ({}) },
    Layer: { add() {}, remove() {} },
    Drag: function () {},
    jQuery: jq,
    translatePage() {},
    translateKey: (k) => k,
    window: { innerHeight: 600 },
  };
  vm.createContext(context);
  vm.runInContext(YESNO_DIALOG, context);
  const dlg = new context.YesNoDialog('t', 'c', (r) => results.push(r));
  return { dlg, button: buttons['#btnYes'], results, nodes };
}

test('YesNoDialog: a disabled OK button is greyed out and does nothing', () => {
  const { dlg, button, results } = loadYesNoDialog();
  dlg.btnYesDisable();
  assert.ok(button.classes.has('YesNoDialog_buttonDisabled'));
  assert.equal(button.attrs['aria-disabled'], 'true');
  dlg.yes();
  assert.deepEqual(results, []);
  dlg.btnYesEnable();
  assert.ok(!button.classes.has('YesNoDialog_buttonDisabled'));
  assert.equal(button.attrs['aria-disabled'], undefined);
  dlg.yes();
  assert.deepEqual(results, [1]);
});

test('YesNoDialog: OK and Cancel can be used with the keyboard', () => {
  // role="button" and tabindex="0": Enter and Space press them (keyboard block of functions.js)
  const { nodes } = loadYesNoDialog();
  for (const id of ['btnYes', 'btnNo']) {
    const button = nodes.find((n) => n.id === id);
    assert.ok(button, id);
    assert.equal(button.attrs.role, 'button', id);
    assert.equal(button.attrs.tabindex, '0', id);
    assert.equal(typeof button.onclick, 'function', id);
  }
});

test('a note of only blanks and line breaks is saved as no note', () => {
  const env = loadEditor();
  const { dlg, editor } = open(env, 'alt');
  editor.value = ' \n\t ';
  dlg.callback(1);
  assert.deepEqual(env.sent, [{ rid: '1010', id: '1012', note: '' }]);
});

test('the clear icon only empties the field', () => {
  const env = loadEditor();
  let { dlg, editor, clear } = open(env, 'alt');
  editor.focused = false;
  clear.onclick();
  assert.equal(editor.value, '');
  assert.equal(editor.focused, true);
  assert.deepEqual(env.sent, []);
  dlg.callback(0);
  assert.deepEqual(env.sent, [], 'Cancel after clearing keeps the note');
  ({ dlg, clear } = open(env, 'alt'));
  clear.onclick();
  dlg.callback(1);
  assert.deepEqual(env.sent, [{ rid: '1010', id: '1012', note: '' }], 'OK after clearing removes the note');
});

// Returns the body of the ReGa function name in programs.fn.
function regaFunction(name) {
  const start = PROGRAMS_FN.indexOf('function ::' + name + '()');
  assert.notEqual(start, -1, name + ' not found');
  const end = PROGRAMS_FN.indexOf('\r\n}\r\n', start);
  return PROGRAMS_FN.slice(start, end);
}

test('the meta data name and the longest note are defined once', () => {
  const constants = regaFunction('ProgramNoteConst');
  assert.match(constants, /sPNoteKey = "webuiProgramNote";/);
  assert.match(constants, /iPNoteMax = 256;/);
  assert.equal((PROGRAMS_FN.match(/"webuiProgramNote"/g) || []).length, 1);
  assert.equal((RULE_INC.match(/programNote/g) || []).length, 0);
});

test('the note is encoded for the attribute and for the text', () => {
  assert.match(regaFunction('WriteProgramNoteIcon'), /data-note="'#sPNoteText\.UriEncode\(\)#'"/);
  assert.match(regaFunction('WriteProgramNoteIcon'), /class="ui-icon ui-icon-comment CLASS02301 ProgramNoteIcon" role="button" tabindex="0" data-aria-key="programNoteEdit"/);
  assert.match(regaFunction('WriteProgramNoteText'), /'#sPNoteText\.HtmlEncode\(\)#'/);
});

test('the note text is not translated by translatePage()', () => {
  // ${key} in a note stays as written (translate.js: isNoTranslateNode()).
  assert.match(regaFunction('WriteProgramNoteText'), /<div class="ProgramNoteText j_noTranslate">'#sPNoteText\.HtmlEncode\(\)#'<\/div>/);
});

test('SetProgramNote checks user, ids, length, editor copy and owner of the note', () => {
  const fn = regaFunction('SetProgramNote');
  assert.match(fn, /oUser\.UserLevel\(\) == iulAdmin/);
  assert.match(fn, /sRid\.ToInteger\(\)\.ToString\(\) != sRid/);
  assert.match(fn, /sId\.ToInteger\(\)\.ToString\(\) != sId/);
  assert.match(fn, /sNote\.Length\(\) > iPNoteMax/);
  assert.match(fn, /oRule\.IsTypeOf\( OT_RULE \)/);
  assert.match(fn, /Call\("\/esp\/programs\.fn::DnDScopeOk\(\)"\)/);
  assert.match(fn, /CndSingleConditions\(\)\.EnumIDs\(\)/);
  assert.match(fn, /DestSingleDestinations\(\)\.EnumIDs\(\)/);
  assert.match(fn, /RemoveMetaData\( sPNoteKey \)/);
  assert.match(fn, /if\( sNote != "" \) \{ oPNoteObj\.AddMetaData\( sPNoteKey, sNote \); \}/);
});

test('a branch note moves with its branch when branches are sorted', () => {
  // The rules keep their place in the chain, only their entries move (DnDBranchPermute()):
  // the note of the rule has to be carried over and checked like the restart flag.
  const record = regaFunction('DnDBranchRecord');
  assert.match(record, /oPNoteObj = oDnDNth;\r\n\s*Call\("\/esp\/programs\.fn::ReadProgramNote\(\)"\);/);
  assert.match(record, /" N" # sPNoteText\.Length\(\)\.ToString\(\) # ":" # sPNoteText/);
  const permute = regaFunction('DnDBranchPermute');
  assert.match(permute, /sPNoteMoveKey = sPNoteKey # "Moving";/);
  assert.match(permute, /oPNoteObj\.AddMetaData\( sPNoteMoveKey, sPNoteText \)/);
  assert.match(permute, /sPNoteText = oPNoteSrc\.MetaData\( sPNoteMoveKey \)/);
  assert.match(permute, /oDnDNth\.AddMetaData\( sPNoteKey, sPNoteText \)/);
  // the temporary key is removed from every branch and the note is carried before the final check
  assert.match(permute, /oDnDNth\.RemoveMetaData\( sPNoteMoveKey \);/);
  assert.ok(permute.indexOf('sPNoteMoveKey') < permute.indexOf('! Every branch must equal the old branch it stands for.'));
});

test('turning ELSE IF into ELSE keeps the note of the former ELSE branch', () => {
  const fn = regaFunction('ElseIfToElse');
  const take = fn.indexOf('oPNoteObj = oCvElse;');
  const del = fn.indexOf('bCvRes = oCvLast.RuleDelSubRule();');
  assert.ok(take !== -1 && take < del, 'the note is read before the ELSE rule is deleted');
  assert.match(fn, /sCvNote = sPNoteText # "\\n\\n" # sCvElseNote;/);
  assert.match(fn, /else \{ sCvNote = sCvElseNote; \}/);
  assert.match(fn, /oCvLast\.AddMetaData\( sPNoteKey, sCvNote \);/);
  assert.match(fn, /if\( sPNoteText != sCvNote \) \{ bCvOk = false; \}/);
});

test('an empty ELSE branch with a note is kept', () => {
  // DeleteEmptyElseRule() (restart flag cleared, last activity deleted or moved away) reads the note
  // and deletes the rule only without one
  const cleanup = regaFunction('DeleteEmptyElseRule');
  assert.match(cleanup, /object oPNoteObj = oRule;/);
  assert.ok(cleanup.indexOf('Call("/esp/programs.fn::ReadProgramNote()");') < cleanup.indexOf('(sPNoteText == "") )'));
  assert.match(cleanup, /\(oRule\.RuleConditions\(\)\.Count\(\) == 0\) && \(sPNoteText == ""\) \)/);
  assert.ok(cleanup.indexOf('(sPNoteText == "")') < cleanup.indexOf('oParent.RuleDelSubRule()'));
  // DnDMove() takes an ELSE branch kept for its note for no failed cleanup
  const move = regaFunction('DnDMove');
  assert.match(move, /oPNoteObj = oRule;\r\n\s*Call\("\/esp\/programs\.fn::ReadProgramNote\(\)"\);\r\n\s*if\( sPNoteText == "" \) \{ sResult = "POSTFAIL\|cleanup"; \}/);
  // ElseIfToElse() removes the new ELSE branch only without activities and without a note
  const convert = regaFunction('ElseIfToElse');
  assert.match(convert, /oPNoteObj = oCvLast;\r\n\s*Call\("\/esp\/programs\.fn::ReadProgramNote\(\)"\);\r\n\s*if\( \(sCvNow == ""\) && \(sPNoteText == ""\) \)/);
});

test('removing the note of an empty ELSE branch removes the branch', () => {
  const fn = regaFunction('SetProgramNote');
  const write = fn.indexOf('if( sPNoteText == sNote ) { sResult = "OK"; }');
  const cleanup = fn.indexOf('Call("/esp/programs.fn::DeleteEmptyElseRule()");');
  assert.ok(write !== -1 && write < cleanup, 'the branch is only removed after the note');
  assert.match(fn, /if\( \(sResult == "OK"\) && \(sNote == ""\) && \(sId == sRid\) \)/);
  assert.match(fn, /integer iElseDestID = oRule\.RuleDestination\(\)\.ID\(\);/);
  assert.match(fn, /if\( sRemovedRuleParentID != "" \) \{ sResult = "removedRule:" # sRemovedRuleParentID; \}/);
});

test('the action is dispatched and every entry of a rule gets icon and text', () => {
  assert.match(ESP_PROGRAMS, /if\( action == "SetProgramNote" \) \{ Call\("programs\.fn::SetProgramNote\(\)"\); \}/);
  // branch in the condition part (IF / ELSE IF), branch ELSE, condition, activity
  assert.equal((RULE_INC.match(/Call\("\/esp\/programs\.fn::WriteProgramNoteIcon\(\)"\)/g) || []).length, 4);
  assert.equal((RULE_INC.match(/Call\("\/esp\/programs\.fn::WriteProgramNoteText\(\)"\)/g) || []).length, 4);
});

test('the texts exist in German and English', () => {
  for (const lang of ['de', 'en']) {
    const file = read('www', 'webui', 'js', 'lang', lang, 'translate.lang.js');
    for (const key of ['programNoteEdit', 'programNoteClear', 'programNoteSaveFailed', 'programNoteCharsLeft', 'programNoteCharsOver']) {
      assert.match(file, new RegExp('"' + key + '" : "[^"]+"'), lang + ' ' + key);
    }
    // the counter texts get the number of characters, the second one also the limit
    assert.equal((file.match(/"programNoteCharsLeft" : "([^"]+)"/)[1].match(/%s/g) || []).length, 1, lang);
    assert.equal((file.match(/"programNoteCharsOver" : "([^"]+)"/)[1].match(/%s/g) || []).length, 2, lang);
  }
});
