#!/usr/bin/env node
// Tests for the editor lock: one program editor per CCU
// (src/webui/www_source/ise/js/iseProgramEditLock.js, OpenCCU/OpenCCU#4863):
// the token of the tab, the requests to esp/programs.fn, the takeover dialog,
// the refused save and the calls of the pages that use it.
// The file is run in a small stub of the browser.
// Run with: node --test tests/webui/test-program-edit-lock.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE = path.join(WEBUI, 'www_source', 'ise', 'js', 'iseProgramEditLock.js');
const CODE = fs.readFileSync(SOURCE, 'latin1');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1');

// Loads iseProgramEditLock.js into a stub window. Requests are answered by hand (answer).
function load(storedToken) {
  const requests = [];
  const dialogs = [];
  const storage = {};
  let programLoads = 0;
  if (storedToken !== undefined) { storage.iseProgramEditToken = storedToken; }
  function YesNoDialog(title, text, callback) {
    const dlg = { title, text, callback, single: false, yesText: '' };
    dialogs.push(dlg);
    this.btnNoHide = () => { dlg.single = true; };
    this.btnTextYes = (t) => { dlg.yesText = t; };
  }
  YesNoDialog.RESULT_NO = 0;
  YesNoDialog.RESULT_YES = 1;
  const window = {
    SessionId: '@test@',
    Uint8Array,
    crypto: { getRandomValues: (a) => { for (let i = 0; i < a.length; i++) { a[i] = i * 17; } return a; } },
    sessionStorage: {
      getItem: (key) => (key in storage ? storage[key] : null),
      setItem: (key, value) => { storage[key] = String(value); },
    },
    YesNoDialog,
    translateKey: (key) => (key === 'programEditLocked' ? 'open since %s with %s' : key),
    alert() {},
    dbg: false,
    loadPrograms: () => { programLoads++; },
    ReGa: { encode: (pb) => pb },
    Ajax: { Request: function (url, opts) { requests.push({ url, opts }); } },
  };
  const context = { window, Math };
  vm.createContext(context);
  vm.runInContext(CODE, context);
  return {
    window, lock: window.iseProgramEditLock, requests, dialogs, storage,
    programLoads: () => programLoads,
    answer(text, index = requests.length - 1) { requests[index].opts.onComplete({ status: 200, responseText: text }); },
  };
}

test('the token of the tab is created once and kept in the sessionStorage', () => {
  const env = load();
  const token = env.lock.token();
  assert.match(token, /^[0-9a-f]{16}$/);
  assert.equal(env.storage.iseProgramEditToken, token);
  assert.equal(env.lock.token(), token);
});

test('a stored token is used again, an invalid one is replaced', () => {
  assert.equal(load('0123456789abcdef').lock.token(), '0123456789abcdef');
  const env = load('x"; dom.DeleteObject(1); "');
  assert.match(env.lock.token(), /^[0-9a-f]{16}$/);
  assert.equal(env.storage.iseProgramEditToken, env.lock.token());
});

test('edit() sends the token and opens the editor when no other editor is open', () => {
  const env = load('0123456789abcdef');
  env.lock.edit(1234);
  assert.equal(env.requests.length, 1);
  assert.equal(env.requests[0].url, '/esp/programs.htm?sid=@test@');
  const pb = env.requests[0].opts.postBody;
  assert.match(pb, /string action = "SetProgram";/);
  assert.match(pb, /string id = "1234";/);
  assert.match(pb, /string token = "0123456789abcdef";/);
  assert.doesNotMatch(pb, /force/);
  env.answer('true');
  assert.equal(env.programLoads(), 1);
  assert.equal(env.dialogs.length, 0);
});

test('an editor open elsewhere is taken over only after it was confirmed', () => {
  const env = load();
  env.lock.edit(1234);
  env.answer('locked|10.12.2026 09:15|Licht | Flur $&');
  assert.equal(env.programLoads(), 0);
  assert.equal(env.dialogs.length, 1);
  // the name may contain the separator and replacement patterns
  assert.equal(env.dialogs[0].text, 'open since 10.12.2026 09:15 with Licht | Flur $&');
  assert.equal(env.dialogs[0].single, false);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_NO);
  assert.equal(env.requests.length, 1);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(env.requests.length, 2);
  assert.match(env.requests[1].opts.postBody, /string action = "SetProgram";string id = "1234";/);
  assert.match(env.requests[1].opts.postBody, /string force = "true";/);
  env.answer('true');
  assert.equal(env.programLoads(), 1);
});

test('a failed SetProgram() opens nothing', () => {
  const env = load();
  env.lock.edit(1234);
  env.answer('false');
  assert.equal(env.programLoads(), 0);
  assert.equal(env.dialogs.length, 0);
});

test('newProgram() takes the lock too and creates one program per click', () => {
  const env = load('0123456789abcdef');
  env.lock.newProgram();
  env.lock.newProgram();
  assert.equal(env.requests.length, 1, 'second click while the first request runs');
  assert.match(env.requests[0].opts.postBody, /string action = "NewProgram";string token = "0123456789abcdef";/);
  env.answer('locked|10.12.2026 09:15|X');
  assert.equal(env.programLoads(), 0);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(env.requests.length, 2);
  assert.match(env.requests[1].opts.postBody, /string action = "NewProgram";.*string force = "true";/);
  env.answer('true');
  assert.equal(env.programLoads(), 1);
  env.lock.newProgram();
  assert.equal(env.requests.length, 3, 'a new click after the answer');
});

test('a save refused for the lock keeps the editor open and tells the user', () => {
  const env = load();
  let aborted = 0;
  let left = 0;
  const leave = () => { left++; };
  env.window.iseProgramSort = { saveAborted: () => { aborted++; } };
  assert.equal(env.lock.saveRefused('Program name', leave), false);
  // a successful save of a program named "lockLost" (RestoreProgram() answers "ok|<name>" with a token)
  assert.equal(env.lock.saveRefused('ok|lockLost', leave), false);
  assert.equal(env.lock.saveRefused('true', leave), false);
  assert.equal(env.dialogs.length, 0);
  assert.equal(env.lock.saveRefused('lockLost\r\n', leave), true);
  assert.equal(aborted, 1, 'sorting is unlocked again');
  assert.equal(env.dialogs.length, 1);
  assert.equal(env.dialogs[0].title, 'dialogHint');
  assert.equal(env.dialogs[0].text, 'programEditLockLost');
  assert.equal(env.dialogs[0].single, true, 'only an OK button');
  assert.equal(env.dialogs[0].yesText, 'btnOk');
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(left, 0, 'the editor stays open');
});

test('a save without editor copy tells the user and leaves the editor', () => {
  const env = load();
  let left = 0;
  assert.equal(env.lock.saveRefused('copyLost', () => { left++; }), true);
  assert.equal(env.dialogs.length, 1);
  assert.equal(env.dialogs[0].text, 'programEditCopyLost');
  assert.equal(env.dialogs[0].single, true);
  assert.equal(left, 0);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(left, 1);
});

test('the pages open the editor through the lock', () => {
  assert.match(read('www_source', 'jsfiles.txt'), /^ise\/js\/iseProgramEditLock\.js$/m);
  const list = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programlist.htm');
  assert.match(list, /EditProgram = function\(id\)\r\n  \{\r\n    iseProgramEditLock\.edit\(id\);/);
  assert.match(list, /NewProgram = function\(\)\r\n  \{\r\n.*\r\n    iseProgramEditLock\.newProgram\(\);/);
  assert.match(read('rega', 'www', 'pages', 'tabs', 'control', 'programs.htm'),
    /EditProgram = function\(id\) \{ iseProgramEditLock\.edit\(id\); \};/);
  const functions = read('www_source', 'ise', 'js', 'iseFunctions.js');
  assert.equal(functions.match(/'string token = "'\+iseProgramEditLock\.token\(\)\+'";'/g).length, 3,
    'Delete (Back), Restore and CopyToNewProgram send the token');
  const del = functions.slice(functions.indexOf('  Delete: function'), functions.indexOf('  Restore: function'));
  assert.match(del, /'string action = "DeleteProgram";'/);
  assert.match(del, /'string token = "'\+iseProgramEditLock\.token\(\)\+'";'/);
  // Back reports a refused deletion; a refused save of a new program edited in place leaves the editor
  assert.match(del, /if\( iseProgramEditLock\.backRefused\(t\.responseText, leave\) \) \{ return; \}/);
  assert.match(functions, /iseProgramEditLock\.saveRefused\(t\.responseText, leave, String\(orig\) === String\(copy\)\)/);
  assert.match(functions, /CopyToNewProgram: function\(id,prevPage,inPlace\)/);
  assert.match(functions, /iseProgramEditLock\.saveRefused\(t\.responseText, leave, inPlace === true\)/);
  const editor = read('rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programs.htm');
  assert.match(editor, /var inPlace = \( String\(copy\) === '<% Write\(oOrigPrg\.ID\(\)\); %>' \);\r?\n\s*setTimeout\( "isePrograms\.CopyToNewProgram\("\+copy\+", '<% Write\(prevPage\); %>', "\+inPlace\+"\)", 500 \);/);
  for (const lang of ['de', 'en']) {
    assert.match(read('www', 'webui', 'js', 'lang', lang, 'translate.lang.js'), /"programEditBackKept" : "[^"]+",/);
  }
});

test('a refused save of a new program edited in place leaves the editor after the message', () => {
  const env = load();
  let aborted = 0;
  let left = 0;
  env.window.iseProgramSort = { saveAborted: () => { aborted++; } };
  assert.equal(env.lock.saveRefused('lockLost', () => { left++; }, true), true);
  assert.equal(env.dialogs.length, 1);
  assert.equal(env.dialogs[0].text, 'programEditLockLost');
  assert.equal(env.dialogs[0].single, true);
  assert.equal(aborted, 0, 'the editor is left, sorting stays locked');
  assert.equal(left, 0);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(left, 1, 'its changes would be made to the program itself');
});

test('Back that deleted nothing for the lock tells the user and leaves the editor', () => {
  const env = load();
  let left = 0;
  const leave = () => { left++; };
  assert.equal(env.lock.backRefused('true', leave), false);
  assert.equal(env.lock.backRefused('', leave), false);
  assert.equal(env.dialogs.length, 0);
  assert.equal(env.lock.backRefused('lockLost\r\n', leave), true);
  assert.equal(env.dialogs.length, 1);
  assert.equal(env.dialogs[0].title, 'dialogHint');
  assert.equal(env.dialogs[0].text, 'programEditBackKept');
  assert.equal(env.dialogs[0].single, true);
  assert.equal(left, 0);
  env.dialogs[0].callback(env.window.YesNoDialog.RESULT_YES);
  assert.equal(left, 1);
});

test('the CCU keeps one lock in the metadata of the program list and checks it', () => {
  const fn = read('rega', 'www', 'esp', 'programs.fn');
  for (const name of ['ReadEditToken', 'ReadProgramEditLock', 'WriteProgramEditLock', 'CheckProgramEditLock', 'CheckProgramEditLockOwner']) {
    assert.match(fn, new RegExp('function ::' + name + '\\(\\)'));
  }
  assert.match(fn, /object oLockListR = dom\.GetObject\( ID_PROGRAMS \);/);
  assert.match(fn, /object oLockListW = dom\.GetObject\( ID_PROGRAMS \);/);
  const part = (from, to) => fn.slice(fn.indexOf('function ::' + from + '()'), fn.indexOf('function ::' + to + '()'));
  const setProgram = part('SetProgram', 'NewProgram');
  assert.match(setProgram, /Call\( "\/esp\/programs\.fn::CheckProgramEditLock\(\)" \);/);
  // the lock is written only when the editor was set up
  assert.match(setProgram, /if\( bF1 && bF2 \) \{ bRet = true; \}\r\n\s*if\( \(bRet\) && \(sEditToken != ""\) \)/);
  assert.match(setProgram, /\(\(\(\(\(\(sEditToken # "\|"\) # oCopyTmp\.ID\(\)\.ToString\(\)\) # "\|"\) # oTmp\.ID\(\)\.ToString\(\)\) # "\|"\) # system\.Date\("%s"\)\)/);
  const newProgram = fn.slice(fn.indexOf('function ::NewProgram()'), fn.indexOf('function ::LoadRule()'));
  assert.match(newProgram, /Call\( "\/esp\/programs\.fn::CheckProgramEditLock\(\)" \);/);
  assert.match(newProgram, /if\( bF1 && bF2 && bF3 \) \{ bRet = true; \}\r\n\s*if\( \(bRet\) && \(sEditToken != ""\) \)/);
  assert.match(newProgram, /\(\(\(\(\(\(sEditToken # "\|"\) # oTmp\.ID\(\)\.ToString\(\)\) # "\|"\) # oTmp\.ID\(\)\.ToString\(\)\) # "\|"\) # system\.Date\("%s"\)\)/);
  const restore = part('RestoreProgram', 'CopyToNewProgram');
  assert.match(restore, /Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);/);
  assert.match(restore, /Write\( "lockLost" \);/);
  assert.match(restore, /Write\( "copyLost" \);/);
  assert.match(restore, /if\( sEditToken != "" \) \{ Write\( "ok\|" \); \}\r\n\s*Write\( oOrig\.Name\(\) \);/);
  // the lock is checked before the editor copy: a tab whose editor was taken over gets "lockLost"
  // also after the other tab saved and so deleted its editor copy
  assert.match(restore, /string sOwnCopy = system\.GetVar\("copy"\);\r\n\s*boolean bLockLost;\r\n\s*Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);\r\n\s*object oCopy = /);
  assert.match(restore, /if\( bLockLost \)\r\n\s*\{\r\n\s*Write\( "lockLost" \);\r\n\s*\}\r\n\s*elseif\( oCopy && oOrig \)/);
  assert.ok(restore.indexOf('Write( "lockLost" );') < restore.indexOf('oOrig.ProgramUpdate();'), 'nothing is saved before the lock is checked');
  // after the saving the lock is cleared only while it is still the one of this tab
  const clearOwn = /if\( sEditToken != "" \)\r\n\s*\{\r\n(\s*!.*\r\n)*\s*Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);\r\n\s*if\( !bLockLost \)\r\n\s*\{\r\n\s*string sLockValue = "";\r\n\s*Call\( "\/esp\/programs\.fn::WriteProgramEditLock\(\)" \);/;
  assert.match(restore, clearOwn);
  const copyToNew = part('CopyToNewProgram', 'SetProgram');
  assert.match(copyToNew, /Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);/);
  assert.match(copyToNew, /Write\( "lockLost" \);/);
  assert.match(copyToNew, /Write\( "copyLost" \);/);
  assert.match(copyToNew, /string sOwnCopy = system\.GetVar\("id"\);\r\n\s*boolean bLockLost;\r\n\s*Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);\r\n\s*object oCopy = /);
  assert.match(copyToNew, /if\( bLockLost \)\r\n\s*\{\r\n\s*Write\( "lockLost" \);\r\n\s*\}\r\n\s*elseif\( oCopy \)/);
  assert.match(copyToNew, clearOwn);
});

test('Back deletes a new program only for the tab that holds the lock', () => {
  const fn = read('rega', 'www', 'esp', 'programs.fn');
  const del = fn.slice(fn.indexOf('function ::DeleteProgram()'), fn.indexOf('function ::MarkProgramSaved()'));
  assert.match(del, /Call\( "\/esp\/programs\.fn::ReadEditToken\(\)" \);/);
  // only a program that is no editor copy (a new program edited in place) is checked, and only
  // with a token (Back in the editor); the program list deletes without token as before
  assert.match(del, /if\( \(sEditToken != ""\) && oTmp\.IsTypeOf\( OT_PROGRAM \) \)\r\n\s*\{\r\n\s*string sOwnCopy = oTmp\.ID\(\)\.ToString\(\);\r\n\s*if\( oTmp\.ProgramCopyID\(\) == ID_ERROR \)\r\n\s*\{\r\n\s*Call\( "\/esp\/programs\.fn::CheckProgramEditLockOwner\(\)" \);/);
  assert.match(del, /if\( bLockLost \)\r\n\s*\{\r\n\s*Write\( "lockLost" \);\r\n\s*\}\r\n\s*else\r\n\s*\{\r\n\s*Write\( dom\.DeleteObject\( oTmp\.ID\(\) \) \);/);
  // an editor copy is kept while the lock names it for another tab (tabs of one session share the
  // editor pointers, so a tab can show the editor copy of the tab that took the editor over)
  assert.match(del, /Call\( "\/esp\/programs\.fn::ReadProgramEditLock\(\)" \);\r\n\s*if\( \(sLockCopy == sOwnCopy\) && \(sLockToken != sEditToken\) \) \{ bLockLost = true; \}/);
});

test('the lock of a new program holds only for the program created for it and at most 12 hours', () => {
  const fn = read('rega', 'www', 'esp', 'programs.fn');
  const part = (from, to) => fn.slice(fn.indexOf('function ::' + from + '()'), fn.indexOf('function ::' + to + '()'));
  const readLock = part('ReadProgramEditLock', 'WriteProgramEditLock');
  // a new program edited in place: its mark carries the token of the lock (an ID of a deleted
  // program is given to the next new object) and the lock ends after 12 hours
  assert.match(readLock, /if\( sLockCopy == sLockPrg \)\r\n\s*\{\r\n\s*if\( oLockCopy\.MetaData\("webuiEditNewToken"\) != null \)/);
  assert.match(readLock, /if\( oLockCopy\.MetaData\("webuiEditNewToken"\)\.ToString\(\) == sLockToken \)/);
  assert.match(readLock, /integer iLockAge = system\.Date\("%s"\)\.ToInteger\(\) - sLockTime\.ToInteger\(\);\r\n\s*if\( iLockAge < 43200 \) \{ bLockValid = true; \}/);
  // an editor copy holds the lock only while its program exists
  assert.match(readLock, /if\( oLockCopy\.ProgramCopyID\(\)\.ToString\(\) == sLockPrg \)\r\n\s*\{\r\n\s*object oLockPrg = dom\.GetObject\( sLockPrg \);\r\n\s*if\( oLockPrg \) \{ bLockValid = true; \}/);
  const newProgram = fn.slice(fn.indexOf('function ::NewProgram()'), fn.indexOf('function ::LoadRule()'));
  assert.match(newProgram, /Call\( "\/esp\/programs\.fn::WriteProgramEditLock\(\)" \);\r\n(\s*!.*\r\n)?\s*oTmp\.AddMetaData\("webuiEditNewToken", sEditToken\);/);
  // saving ends the mark
  assert.match(part('RestoreProgram', 'CopyToNewProgram'),
    /if\( oOrig\.MetaData\("webuiEditNewToken"\) != null \) \{ oOrig\.RemoveMetaData\("webuiEditNewToken"\); \}/);
  assert.match(part('CopyToNewProgram', 'SetProgram'),
    /if\( oCopy\.MetaData\("webuiEditNewToken"\) != null \) \{ oCopy\.RemoveMetaData\("webuiEditNewToken"\); \}/);
});
