#!/usr/bin/env node
// Tests the rights of the actions of the pages of /esp: each page checks the
// level of the user of the session before it runs an action, an action that
// is not listed for a lower level is for administrators only, operating an
// object and changing a favorite list are bound to further rules.
// Run with: node --test tests/webui/test-action-levels.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ESP = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'esp');
const read = (file) => fs.readFileSync(path.join(ESP, file), 'latin1').replace(/\r\n/g, '\n');

// The actions below the level of an administrator. A new entry here needs a
// reason: what a guest or user may do with it for every object it accepts.
const LEVELS = {
  'channels.htm': {iulGuest: ['showOverlay', 'dimmerOldVal', 'servoOldVal', 'fanOldVal', 'airflapOldVal']},
  'datapointconfigurator.htm': {iulGuest: ['dcCreate']},
  'devices.htm': {},
  'favorites.htm': {
    iulUser: ['AddToStatus', 'RemoveFromStatus', 'FavColumnCount', 'FavColumnAlign', 'FavNamePosition', 'CopyToNew', 'AddSeparator', 'SaveFavoriteList',
      'MovePosition', 'MovePositionTo', 'RemoveList', 'AddToList', 'RemoveFromList', 'SetFavoriteList', 'NewFavoriteList'],
  },
  'functions.htm': {iulGuest: ['buildFuncOverlay', 'ReceiptAlarm']},
  'programs.htm': {},
  'rooms.htm': {iulGuest: ['buildRoomOverlay']},
  'sico.htm': {},
  'side.htm': {},
  'system.htm': {
    iulGuest: ['TestRunning', 'SetScreenSize', 'UpdateUI', 'buildPropTable', 'getChnNameById', 'saveSFilter', 'saveModeFilter', 'saveIfaceFilter', 'checkFilter',
      'clearFilter', 'setDpState', 'ExecuteProgram', 'getLastTimeOfChn', 'checkName', 'keepAlive', 'ShowInternalDeviceChannels', 'getPendingChannels'],
    iulUser: ['AddToTempView1', 'AddToTempView2', 'AddToTempView3', 'ClearHistoryData', 'saveName', 'saveDesc', 'saveUser', 'saveUserPwd', 'BuildUserSvTable',
      'AddSysVarAndBuildTable', 'UserDeleteSysVarBuildTable', 'UserMoveSysVarBuildTable', 'UserSortSysVarBuildTable', 'UserMoveSysVarToBuildTable'],
  },
};

// the pages of /esp that run actions (exec.htm is empty)
const pages = fs.readdirSync(ESP).filter((file) => file.endsWith('.htm') && /action\s*==/.test(read(file))).sort();

// the body of a function of a .fn file
function body(file, name) {
  const source = read(file);
  const match = new RegExp(String.raw`^function\s+::${name}\s*\(\)`, 'm').exec(source);
  assert.ok(match, name + ' not found in ' + file);
  const rest = source.slice(match.index + match[0].length);
  const next = /^function\s+::/m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

// the levels a page sets: {level: [actions]}
function levels(source) {
  const result = {};
  const block = /if\(\s*((?:\(action == "\w+"\)[\s|]*)+)\)\s*\{\s*iActionLevel = (iul\w+);\s*\}/g;
  for (let match = block.exec(source); match; match = block.exec(source)) {
    result[match[2]] = [...(result[match[2]] || []), ...[...match[1].matchAll(/"(\w+)"/g)].map((m) => m[1])];
  }
  return result;
}

// the actions a page runs
const dispatched = (source) => [...source.matchAll(/action\s*==\s*"(\w+)"\s*\)\s*\{\s*Call\(/g)].map((m) => m[1]);

test('every page of /esp with actions has its levels listed here', () => {
  assert.deepEqual(pages, Object.keys(LEVELS).sort());
});

for (const page of pages) {
  test(page + ' checks the level of the user before it runs an action', () => {
    const source = read(page);
    const preset = source.indexOf('integer iActionLevel = iulAdmin;');
    const check = source.indexOf('Call( "/esp/system.fn::CheckActionLevel()" );');
    const refuse = source.indexOf('if( ! bActionAllowed ) { action = ""; }');
    const first = source.search(/action\s*==\s*"\w+"\s*\)\s*\{\s*Call\(/);
    assert.ok(preset > 0, 'an action is for administrators unless it is listed');
    assert.ok(source.indexOf('boolean bActionAllowed = false;') > preset, 'an action is refused unless the check allows it');
    assert.ok(check > preset && refuse > check && first > refuse, 'order: preset, check, refusal, actions');
    // nothing but the list of the levels changes the level or the result of the check
    assert.equal(source.match(/iActionLevel\s*=/g).length, 1 + Object.keys(LEVELS[page]).length);
    assert.equal(source.match(/bActionAllowed\s*=/g).length, 1);
    assert.equal(source.match(/(?<![=!<>])=(?!=)\s*""/g).length, 1, 'only a refused action is cleared');
  });

  test(page + ' lists the expected actions below the level of an administrator', () => {
    const source = read(page);
    assert.deepEqual(levels(source), LEVELS[page]);
    const actions = dispatched(source);
    for (const action of Object.values(LEVELS[page]).flat()) {
      assert.ok(actions.includes(action), action + ' is an action of the page');
    }
    // an action has one level
    const listed = Object.values(LEVELS[page]).flat();
    assert.equal(new Set(listed).size, listed.length);
  });
}

test('the check of the level needs a user of the session with at least the level', () => {
  const check = body('system.fn', 'CheckActionLevel');
  assert.match(check, /^\s*\{\s*bActionAllowed = false;/);
  assert.match(check, /dom\.GetObject\( system\.GetSessionVar\("sessionUserID"\) \)/);
  assert.match(check, /IsTypeOf\( OT_USER \)/);
  assert.match(check, /if\( oActionUser\.UserLevel\(\) >= iActionLevel \) \{ bActionAllowed = true; \}/);
  assert.equal(check.match(/bActionAllowed = true/g).length, 1);
});

test('actions that operate an object ask whether the user may operate it', () => {
  const operating = [['system.fn', 'setDpState', 'dpid', 'obj'], ['system.fn', 'ExecuteProgram', 'dpid', 'obj'],
    ['channels.fn', 'dimmerOldVal', 'chnId', 'chn'], ['channels.fn', 'servoOldVal', 'chnId', 'chn'],
    ['channels.fn', 'fanOldVal', 'chnId', 'chn'], ['channels.fn', 'airflapOldVal', 'chnId', 'chn']];
  for (const [file, name, parameter, object] of operating) {
    const source = body(file, name);
    const check = source.indexOf('Call("/esp/system.fn::CheckOperate()");');
    assert.ok(source.indexOf(`var iOperateId = system.GetVar("${parameter}");`) > 0, name + ' passes its object');
    assert.ok(source.indexOf('boolean bOperateAllowed = false;') > 0 && check > source.indexOf('boolean bOperateAllowed = false;'), name + ' is refused unless allowed');
    const condition = source.indexOf(`if (${object} && bOperateAllowed)`);
    assert.ok(condition > check, name + ' acts only when allowed');
    // nothing is written to an object before the check
    assert.doesNotMatch(source.slice(0, condition), /\.(State|ProgramExecute)\(/);
  }
});

test('the rule for operating: administrators everything, others what is operable, guests their favorites', () => {
  const check = body('system.fn', 'CheckOperate');
  assert.match(check, /^\s*\{\s*bOperateAllowed = false;/);
  assert.match(check, /if\( iOperateLevel == iulAdmin \)\s*\{\s*bOperateAllowed = true;\s*\}\s*elseif\( iOperateLevel != iulNone \)/);
  // the setting of the object, for a datapoint that of its channel; a program has to be visible
  assert.match(check, /if\( oOperateObj\.IsTypeOf\( OT_PROGRAM \) \)\s*\{\s*bOperateKnown = oOperateObj\.Visible\(\);/);
  assert.match(check, /oOperateOwner = oOperateChannel;/);
  assert.match(check, /if\( bOperateKnown \)\s*\{\s*bOperateAllowed = \( oOperateOwner\.UserAccessRights\( iulOtherThanAdmin \) == iarFullAccess \);/);
  // guests: allowed again only by an entry of one of their lists that is not shown as status only
  const guest = check.slice(check.indexOf('if( bOperateAllowed && (iOperateLevel == iulGuest) )'));
  assert.match(guest, /^if\( bOperateAllowed && \(iOperateLevel == iulGuest\) \)\s*\{\s*bOperateAllowed = false;/);
  assert.match(guest, /dom\.GetObject\( ID_FAVORITES \)\.Get\( "_USER" # oOperateUser\.ID\(\) \)/);
  assert.match(guest, /if\( oOperateList\.Get\( oOperateOwner\.ID\(\) \) \)\s*\{\s*if\( ! oOperateList\.FavControlIDs\(\)\.Get\( oOperateOwner\.ID\(\) \) \) \{ bOperateAllowed = true; \}/);
  assert.equal(check.match(/bOperateAllowed = true/g).length, 2);
});

test('actions that change a favorite list ask whether the user may change it', () => {
  const changing = {id: ['AddToStatus', 'RemoveFromStatus', 'FavColumnCount', 'FavColumnAlign', 'FavNamePosition', 'SetFavoriteList'],
    flid: ['CopyToNew', 'MovePosition', 'SaveFavoriteList', 'AddSeparator', 'AddToList', 'RemoveFromList', 'RemoveList']};
  for (const [parameter, names] of Object.entries(changing)) {
    for (const name of names) {
      const source = body('favorites.fn', name);
      const check = source.indexOf('Call("/esp/system.fn::CheckFavoriteList()");');
      assert.ok(source.indexOf(`if( system.IsVar("${parameter}") ) { iFavCheckId = system.GetVar("${parameter}"); }`) > 0, name + ' passes its list');
      assert.ok(check > source.indexOf('boolean bFavCheckAllowed = false;'), name + ' is refused unless allowed');
      const condition = source.indexOf(`if( bFavCheckAllowed && system.IsVar("${parameter}")`);
      assert.ok(condition > check, name + ' acts only when allowed');
      assert.doesNotMatch(source.slice(0, condition), /dom\.(GetObject|CreateObject|DeleteObject)\(/, name + ' touches no object before the check');
    }
  }
  const move = body('favorites.fn', 'MovePositionTo');
  assert.match(move, /var iFavCheckId = system\.GetVar\("flid"\);\s*boolean bFavCheckAllowed = false;\s*Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*if\( oMoveEnum && bFavCheckAllowed \)/);
  assert.doesNotMatch(move, /sessionFAVID/, 'a value of the session does not allow a list');
  // every action of the page that takes a list is covered (a new list needs none)
  const listed = [...Object.values(changing).flat(), 'MovePositionTo', 'NewFavoriteList'];
  assert.deepEqual([...LEVELS['favorites.htm'].iulUser].sort(), [...listed].sort());
});

test('the rule for favorite lists: administrators every list, other users their own, guests none', () => {
  const check = body('system.fn', 'CheckFavoriteList');
  assert.match(check, /^\s*\{\s*bFavCheckAllowed = false;/);
  assert.match(check, /if\( oFavCheckUser\.IsTypeOf\( OT_USER \) && oFavCheckList\.IsTypeOf\( OT_FAVORITE \) \) \{ iFavCheckLevel = oFavCheckUser\.UserLevel\(\); \}/);
  assert.match(check, /if\( iFavCheckLevel == iulAdmin \)\s*\{\s*bFavCheckAllowed = true;\s*\}\s*elseif\( \(iFavCheckLevel != iulNone\) && \(iFavCheckLevel != iulGuest\) \)/);
  assert.match(check, /object oFavCheckOwn = dom\.GetObject\( ID_FAVORITES \)\.Get\( "_USER" # oFavCheckUser\.ID\(\) \);/);
  // the list of the lists of the user, one of these lists, the copy of one of them in the editor
  assert.match(check, /if\( oFavCheckOwn\.ID\(\) == oFavCheckList\.ID\(\) \) \{ bFavCheckAllowed = true; \}/);
  assert.match(check, /if\( oFavCheckOwn\.Get\( oFavCheckList\.ID\(\) \) \) \{ bFavCheckAllowed = true; \}/);
  assert.match(check, /if\( oFavCheckOwn\.Get\( oFavCheckList\.EnCopyID\(\) \) \) \{ bFavCheckAllowed = true; \}/);
  assert.equal(check.match(/bFavCheckAllowed = true/g).length, 4);
});

test('only administrators assign a favorite list to other users', () => {
  for (const name of ['CopyToNew', 'SaveFavoriteList']) {
    const source = body('favorites.fn', name);
    assert.match(source, /boolean bFavAllUsers = \( oFavSessionUser\.UserLevel\(\) == iulAdmin \);\s*string sFavSessionUser = oFavSessionUser\.ID\(\)\.ToString\(\);/);
    // every change of the lists of a user is bound to it
    const changes = [...source.matchAll(/^.*\boU\.(Add|Remove)\(.*$/gm)].map((m) => m.index);
    assert.ok(changes.length >= 1, name + ' assigns lists');
    for (const index of changes) {
      const before = source.slice(0, index);
      const condition = before.slice(Math.max(before.lastIndexOf('\n        if('), before.lastIndexOf('\n          elseif(')));
      assert.match(condition, /\(bFavAllUsers \|\| \(s == sFavSessionUser\)\)/, name + ': ' + source.slice(index).split('\n')[0].trim());
    }
  }
});

test('names and descriptions: administrators of every object, other users of their favorite lists', () => {
  const name = body('system.fn', 'saveName');
  assert.match(name, /var iFavCheckId = system\.GetVar\("id"\);\s*boolean bFavCheckAllowed = false;\s*Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*bNameAllowed = \( \(oUser\.UserLevel\(\) == iulAdmin\) \|\| bFavCheckAllowed \);/);
  assert.match(name, /if\( bNameAllowed && \(system\.IsVar\("name"\)\) \)/);
  assert.equal(name.match(/bNameAllowed = /g).length, 2);
  const description = body('system.fn', 'saveDesc');
  assert.match(description, /var iFavCheckId = system\.GetVar\("objId"\);\s*boolean bFavCheckAllowed = false;\s*Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*if\( \(oUser\.UserLevel\(\) == iulAdmin\) \|\| bFavCheckAllowed \)/);
  for (const source of [name, description]) {
    assert.doesNotMatch(source, /iulGuest/, 'no rule by the level alone');
  }
});
