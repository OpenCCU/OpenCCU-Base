#!/usr/bin/env node
// Tests that starting a program, sorting the own system variables and the
// check of a new name pass the parameters of an action of /esp/system.htm to
// ReGaHss instead of a script, i.e. data only: declarations of variables with
// constant values (and system.SetSessionVar() with constant arguments). The
// ReGaHss versions following R1.00.0388.0289 need this for the requests of
// users who are no administrators.
// Run with: node --test tests/webui/test-action-parameters.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (file, encoding = 'latin1') => fs.readFileSync(path.join(WEBUI, file), encoding).replace(/\r\n/g, '\n');

// the function following a marker ("name = function(...)" or "name: function(...)")
function extractFunction(source, marker) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, marker + ' not found');
  const begin = source.indexOf('function', start);
  let depth = 0;
  for (let i = source.indexOf('{', begin); i < source.length; i++) {
    if (source[i] === '{') { depth++; }
    if (source[i] === '}' && --depth === 0) { return source.slice(begin, i + 1); }
  }
  assert.fail('end of ' + marker + ' not found');
}

// calls a function of the WebUI and returns the requests it sends
function requests(source, marker, args) {
  const sent = [];
  const request = function (...parameters) {
    const options = parameters.at(-1);
    sent.push({url: parameters.at(-2), body: options.postBody});
  };
  const sandbox = {
    SessionId: '@sid@', dbg: false, conInfo() {}, translatePage() {},
    ReGa: {encode: (script) => script},
    Ajax: {Request: request, Updater: request},
  };
  vm.runInNewContext('(' + extractFunction(source, marker) + ').apply(null, args)', {...sandbox, args});
  return sent;
}

// data only: declarations with constant values, system.SetSessionVar() with constants
const CONSTANT = String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?|true|false|[A-Za-z_]\w*)`;
const DATA = new RegExp(String.raw`^(?:\s*(?:(?:var|boolean|integer|real|string|time)\s+[A-Za-z_]\w*\s*(?:=\s*${CONSTANT}\s*)?|system\.SetSessionVar\(\s*(?:"\w+"|'\w+')\s*,\s*${CONSTANT}\s*\))?;)*\s*$`);

test('the pattern of the accepted data', () => {
  for (const body of ['string action = "x";integer id = 5;', "string a = 'x'; boolean b = true;", 'system.SetSessionVar("sessionCTV", "true");', 'integer checkTypeId = ID_SYSTEM_VARIABLES;', '']) {
    assert.match(body, DATA);
  }
  for (const body of ['object o = dom.GetObject( 5 );if( o ){  o.State(1);}', 'dom.CheckName("x", &sUniqueName, ID_SYSTEM_VARIABLES );', 'Write( sUniqueName );',
    '((dom.GetObject(ID_USERS)).Get(5)).UserSharedObjects().SortByName();', 'string a = "x" # "y";', 'string a = dom.GetObject(1).Name();', 'a = "x";']) {
    assert.doesNotMatch(body, DATA);
  }
});

test('starting a program passes the parameters of the action ExecuteProgram', () => {
  const source = read('www_source/ise/js/functions.js');
  for (const [args, thenOnly] of [[[1234], 'false'], [[1234, false], 'false'], [[1234, true], 'true']]) {
    const [request, ...others] = requests(source, 'ExecuteProgram = function', args);
    assert.equal(others.length, 0);
    assert.equal(request.url, '/esp/system.htm?sid=@sid@');
    assert.equal(request.body, `string action = 'ExecuteProgram';integer dpid = 1234;boolean thenOnly = ${thenOnly};`);
    assert.match(request.body, DATA);
  }
});

test('the check of a new name passes the parameters of the action checkName', () => {
  const [request, ...others] = requests(read('www_source/ise/js/iseFunctions.js'), 'checkName: function', ['Neuer Name', 'divId']);
  assert.equal(others.length, 0);
  assert.equal(request.url, '/esp/system.htm?sid=@sid@');
  assert.equal(request.body, 'string action = "checkName";string checkName = "Neuer Name";integer checkTypeId = ID_SYSTEM_VARIABLES;');
  assert.match(request.body, DATA);
});

test('sorting the system variables of a user passes the parameters of the action UserSortSysVarBuildTable', () => {
  const [request, ...others] = requests(read('www_source/ise/js/iseFunctions.js'), 'sortSysVarTable: function', [1004]);
  assert.equal(others.length, 0);
  assert.equal(request.url, '/esp/system.htm?sid=@sid@');
  assert.equal(request.body, "string action = 'UserSortSysVarBuildTable';integer userId = 1004;");
  assert.match(request.body, DATA);
});

test('setting a value passes data', () => {
  const source = read('www_source/ise/js/functions.js');
  for (const args of [[1234, 1, true], [1234, 0, true], [1234, '0.5'], [1234, 'ABCDEF']]) {
    const [request] = requests(source, 'setDpState = function', args);
    assert.equal(request.url, '/esp/system.htm?sid=@sid@');
    assert.match(request.body, DATA);
  }
});

test('/esp/system.htm executes the actions', () => {
  const page = read('rega/www/esp/system.htm');
  for (const action of ['ExecuteProgram', 'UserSortSysVarBuildTable', 'checkName']) {
    assert.match(page, new RegExp(String.raw`if\( action == "${action}"\s*\) \{ Call\( "system\.fn::${action}\(\)"\s*\);\s*\}`));
  }
});

test('the action ExecuteProgram only executes programs', () => {
  const handler = extractFunction(read('rega/www/esp/system.fn', 'utf8'), 'function ::ExecuteProgram()');
  assert.match(handler, /object obj = dom\.GetObject\( system\.GetVar\("dpid"\) \);/);
  assert.match(handler, /if \(obj\.IsTypeOf\(OT_PROGRAM\)\)\s*\{\s*if \(system\.GetVar\("thenOnly"\) == true\)\s*\{\s*obj\.ProgramExecute\(\);\s*\}\s*else\s*\{\s*obj\.State\(1\);\s*\}\s*\}/);
});

test('the action UserSortSysVarBuildTable sorts the own system variables, or as administrator', () => {
  const handler = extractFunction(read('rega/www/esp/system.fn', 'utf8'), 'function ::UserSortSysVarBuildTable()');
  assert.match(handler, /integer uid = system\.GetSessionVar\("sessionUserID"\);/);
  assert.match(handler, /if\( \(oUser\.UserLevel\(\) != iulGuest\) && \(oUser\.UserLevel\(\) != iulNone\) \)/);
  assert.match(handler, /if\( \(targetUID == uid\) \|\| \(oUser\.UserLevel\(\) == iulAdmin\) \)/);
  assert.ok(handler.indexOf('(targetUID == uid)') < handler.indexOf('SortByName()'));
  assert.match(handler, /user\.UserSharedObjects\(\)\.SortByName\(\);\s*Call\("system\.fn::BuildUserSvTable\(\)"\);/);
});
