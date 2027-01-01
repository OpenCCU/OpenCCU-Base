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
  'channels.htm': {iulGuest: ['showOverlay', 'dimmerOldVal', 'servoOldVal', 'fanOldVal', 'airflapOldVal', 'saveDisplayValues']},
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
    ['channels.fn', 'fanOldVal', 'chnId', 'chn'], ['channels.fn', 'airflapOldVal', 'chnId', 'chn'],
    ['channels.fn', 'saveDisplayValues', 'chnId', 'chnDisp']];
  for (const [file, name, parameter, object] of operating) {
    const source = body(file, name);
    const check = source.indexOf('Call("/esp/system.fn::CheckOperate()");');
    assert.ok(source.indexOf(`var iOperateId = system.GetVar("${parameter}");`) > 0, name + ' passes its object');
    assert.ok(source.indexOf('boolean bOperateAllowed = false;') > 0 && check > source.indexOf('boolean bOperateAllowed = false;'), name + ' is refused unless allowed');
    const condition = source.search(new RegExp(String.raw`if\s*\(\s*${object} && bOperateAllowed\s*\)`));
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
  // the order of the own lists may be changed, too
  const ordering = ['MovePosition'];
  for (const [parameter, names] of Object.entries(changing)) {
    for (const name of names) {
      const source = body('favorites.fn', name);
      const check = source.indexOf('Call("/esp/system.fn::CheckFavoriteList()");');
      assert.ok(source.indexOf(`if( system.IsVar("${parameter}") ) { iFavCheckId = system.GetVar("${parameter}"); }`) > 0, name + ' passes its list');
      assert.ok(check > source.indexOf('boolean bFavCheckAllowed = false;'), name + ' is refused unless allowed');
      const allowed = ordering.includes(name) ? '(bFavCheckAllowed || bFavCheckOwnLists)' : 'bFavCheckAllowed';
      const condition = source.indexOf(`if( ${allowed} && system.IsVar("${parameter}")`);
      assert.ok(condition > check, name + ' acts only when allowed');
      // the list of the lists of a user allows nothing but changing the order (a caller declares the result it reads)
      assert.equal(source.includes('bFavCheckOwnLists'), ordering.includes(name), name);
      if (ordering.includes(name)) { assert.ok(source.includes('boolean bFavCheckOwnLists = false;') && source.indexOf('boolean bFavCheckOwnLists = false;') < check, name + ' declares the result'); }
      assert.doesNotMatch(source.slice(0, check), /dom\.(GetObject|CreateObject|DeleteObject)\(/, name + ' touches no object before the check');
      assert.doesNotMatch(source.slice(0, condition), /\.(Add|Remove|RemoveAll|Name|MoveObject|EnumCopyTo|EnCopyID|AddMetaData|RemoveMetaData)\(\s*[^)\s]|dom\.(CreateObject|DeleteObject)\(/, name + ' changes nothing before it is allowed');
    }
  }
  const move = body('favorites.fn', 'MovePositionTo');
  assert.match(move, /var iFavCheckId = system\.GetVar\("flid"\);\s*boolean bFavCheckAllowed = false;\s*boolean bFavCheckOwnLists = false;\s*Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*if\( oMoveEnum && \(bFavCheckAllowed \|\| bFavCheckOwnLists\) \)/);
  assert.doesNotMatch(move, /sessionFAVID/, 'a value of the session does not allow a list');
  // every action of the page that takes a list is covered (a new list needs none)
  const listed = [...Object.values(changing).flat(), 'MovePositionTo', 'NewFavoriteList'];
  assert.deepEqual([...LEVELS['favorites.htm'].iulUser].sort(), [...listed].sort());
});

test('the rule for favorite lists: administrators every list, other users those assigned to them alone, guests none', () => {
  const check = body('system.fn', 'CheckFavoriteList');
  assert.match(check, /^\s*\{\s*bFavCheckAllowed = false;\s*boolean bFavCheckOwnLists = false;/);
  assert.match(check, /if\( oFavCheckUser\.IsTypeOf\( OT_USER \) && oFavCheckList\.IsTypeOf\( OT_FAVORITE \) \) \{ iFavCheckLevel = oFavCheckUser\.UserLevel\(\); \}/);
  assert.match(check, /if\( iFavCheckLevel == iulAdmin \)\s*\{\s*bFavCheckAllowed = true;\s*\}\s*elseif\( \(iFavCheckLevel != iulNone\) && \(iFavCheckLevel != iulGuest\) \)/);
  assert.match(check, /object oFavCheckOwn = dom\.GetObject\( ID_FAVORITES \)\.Get\( "_USER" # oFavCheckUser\.ID\(\) \);/);
  // one of the lists of the user, for the copy in the editor the list it is a copy of
  assert.match(check, /integer iFavCheckOrig = oFavCheckList\.ID\(\);\s*if\( oFavCheckList\.EnCopyID\(\) != ID_ERROR \) \{ iFavCheckOrig = oFavCheckList\.EnCopyID\(\); \}\s*if\( oFavCheckOwn\.Get\( iFavCheckOrig \) \)\s*\{\s*bFavCheckAllowed = true;/);
  assert.equal(check.match(/bFavCheckAllowed = true/g).length, 2);
  // ... unless another user has the list, too (as the list of the favorites offers "edit" and "delete")
  const others = check.slice(check.indexOf('object oFavCheckUsers = dom.GetObject( ID_USERS );'));
  assert.match(others, /while\( iFavCheckIndex < iFavCheckCount \)\s*\{\s*object oFavCheckOther = oFavCheckUsers\.GetAt\( iFavCheckIndex \);/);
  assert.match(others, /if\( oFavCheckOther\.ID\(\) != oFavCheckUser\.ID\(\) \)\s*\{\s*object oFavCheckOtherLists = dom\.GetObject\( ID_FAVORITES \)\.Get\( "_USER" # oFavCheckOther\.ID\(\) \);\s*if\( oFavCheckOtherLists \)\s*\{\s*if\( oFavCheckOtherLists\.Get\( iFavCheckOrig \) \) \{ bFavCheckAllowed = false; \}/);
  assert.match(others, /iFavCheckIndex = iFavCheckIndex \+ 1;/);
  assert.doesNotMatch(others, /bFavCheckAllowed = true/, 'nothing allows the list again after that');
  // the list of these lists itself is not such a list: reported apart, for the order only
  assert.match(check, /if\( oFavCheckOwn\.ID\(\) == oFavCheckList\.ID\(\) \) \{ bFavCheckOwnLists = true; \}/);
  assert.equal(check.match(/bFavCheckOwnLists = true/g).length, 1);
});

test('only channels, system variables and programs are added to a favorite list', () => {
  // (otherwise an object could be made an entry of a list to delete it as one)
  const add = body('favorites.fn', 'AddToList');
  assert.match(add, /boolean bFavEntryKind = false;\s*if\( oTmp \)\s*\{\s*bFavEntryKind = \( oTmp\.IsTypeOf\( OT_CHANNEL \) \|\| oTmp\.IsTypeOf\( OT_PROGRAM \) \|\| oTmp\.IsTypeOf\( OT_VARDP \) \|\| oTmp\.IsTypeOf\( OT_ALARMDP \) \);\s*\}\s*if\( bFavEntryKind \)\s*\{\s*Write\( oFavList\.Add\( oTmp\.ID\(\) \) \);/);
  assert.equal(add.match(/\.Add\(/g).length, 1);
  assert.equal(add.match(/bFavEntryKind = /g).length, 2);
});

test('the user who opened a list in the editor may discard that copy, nothing else', () => {
  // the copy is marked by the server when it is made, a value of the session does not count
  const open = body('favorites.fn', 'SetFavoriteList');
  assert.match(open, /object oFavEditUser = dom\.GetObject\( system\.GetSessionVar\("sessionUserID"\) \);\s*oCopyTmp\.RemoveMetaData\( "favEditUser" \);\s*oCopyTmp\.AddMetaData\( "favEditUser", oFavEditUser\.ID\(\)\.ToString\(\) \);/);
  assert.ok(open.indexOf('AddMetaData(') > open.indexOf('if( bFavCheckAllowed && system.IsVar("id") )'));
  const remove = body('favorites.fn', 'RemoveList');
  assert.match(remove, /if\( ! bFavCheckAllowed \)\s*\{[^}]*?if\( oFavEditCopy && oFavEditUser \)\s*\{\s*if\( oFavEditCopy\.IsTypeOf\( OT_FAVORITE \) \)\s*\{\s*if\( \(oFavEditCopy\.EnCopyID\(\) != ID_ERROR\) && \(oFavEditCopy\.MetaData\("favEditUser"\) == oFavEditUser\.ID\(\)\.ToString\(\)\) \) \{ bFavCheckAllowed = true; \}/);
  assert.doesNotMatch(remove, /sessionFAVID/);
  // no other action takes this mark for a right
  const source = read('favorites.fn');
  assert.equal(source.match(/favEditUser/g).length, 3);
  assert.equal(source.match(/bFavCheckAllowed = true/g).length, 1);
});

test('only an entry of a favorite list is removed from it and, as a separator, deleted', () => {
  const remove = body('favorites.fn', 'RemoveFromList');
  assert.match(remove, /boolean bFavIsEntry = false;\s*if\( oTmp \)\s*\{\s*if\( oFavList\.Get\( oTmp\.ID\(\) \) \) \{ bFavIsEntry = true; \}\s*\}\s*if\( bFavIsEntry \)/);
  const entry = remove.indexOf('if( bFavIsEntry )');
  assert.ok(remove.indexOf('oFavList.Remove(') > entry && remove.indexOf('dom.DeleteObject(') > entry);
  assert.equal(remove.match(/bFavIsEntry = true/g).length, 1);
});

test('a separator is deleted when the last favorite list loses it', () => {
  // The copy of a list in the editor has the entries of the list. A separator that
  // is removed in the copy stays an object until the copy is saved: otherwise the
  // list would keep the ID of a deleted object, which a new object gets.
  const used = body('favorites.fn', 'IsFavoriteEntry');
  assert.match(used, /^\s*\{\s*bFavEntryUsed = false;\s*object oFavEntryLists = dom\.GetObject\( ID_FAVORITES \);/);
  assert.match(used, /while\( iFavEntryIndex < iFavEntryCount \)\s*\{\s*object oFavEntryList = oFavEntryLists\.GetAt\( iFavEntryIndex \);/);
  assert.match(used, /if\( oFavEntryList\.IsTypeOf\( OT_FAVORITE \) \)\s*\{\s*if\( oFavEntryList\.Get\( iFavEntryId \) \) \{ bFavEntryUsed = true; \}/);
  assert.match(used, /iFavEntryIndex = iFavEntryIndex \+ 1;/);
  const unused = /integer iFavEntryId = [^;]+;\s*boolean bFavEntryUsed = false;\s*Call\("\/esp\/favorites\.fn::IsFavoriteEntry\(\)"\);\s*if\( ! bFavEntryUsed \) \{ dom\.DeleteObject\( \S+ \); \}/g;
  // removing an entry: after the list lost it
  const remove = body('favorites.fn', 'RemoveFromList');
  assert.equal(remove.match(unused).length, 1);
  assert.equal(remove.match(/dom\.DeleteObject\(/g).length, 1, 'no other delete of an entry');
  assert.ok(remove.search(unused) > remove.indexOf('oFavList.Remove('));
  // saving the copy: the separators the list has and the copy does not, after the list took the entries of the copy
  const save = body('favorites.fn', 'SaveFavoriteList');
  assert.match(save, /if\( \(oFavGone\.Type\(\) == OT_OBJECT\) && \(!oCopy\.Get\( oFavGone\.ID\(\) \)\) \)/);
  assert.equal(save.match(unused).length, 1);
  assert.ok(save.search(unused) > save.indexOf('oCopy.EnumCopyTo( oOrig.ID() );'));
  assert.ok(save.indexOf('oFavGone.Type() == OT_OBJECT') < save.indexOf('oCopy.EnumCopyTo( oOrig.ID() );'), 'collected before the list changes');
  // (the copy itself is the only other object a save deletes)
  assert.deepEqual(save.match(/dom\.DeleteObject\( \S+ \)/g), ['dom.DeleteObject( oCopy.ID() )', 'dom.DeleteObject( iFavEntryId )']);
  // deleting a list, also the copy discarded by "Cancel": its separators, after the list is gone
  const list = body('favorites.fn', 'RemoveList');
  assert.match(list, /if\( oFavGone\.Type\(\) == OT_OBJECT \)/);
  assert.equal(list.match(unused).length, 1);
  assert.ok(list.indexOf('oFavGone.Type() == OT_OBJECT') < list.indexOf('dom.DeleteObject( oFavList.ID() )'), 'collected before the list is deleted');
  assert.ok(list.search(unused) > list.indexOf('dom.DeleteObject( oFavList.ID() )'));
  assert.ok(list.indexOf('oFavGone.Type() == OT_OBJECT') > list.indexOf('if( !oFavList.Unerasable() )'), 'only of a list that is deleted');
  assert.deepEqual(list.match(/dom\.DeleteObject\( \S+ \)/g), ['dom.DeleteObject( oFavList.ID() )', 'dom.DeleteObject( iFavEntryId )']);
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
  // not the name of a list of the lists of a user (the name is stored without the blanks around it)
  assert.match(name, /if\( \(oUser\.UserLevel\(\) != iulAdmin\) && system\.IsVar\("name"\) \)\s*\{\s*string sFavCheckName = system\.GetVar\("name"\);\s*if\( sFavCheckName\.Trim\(\)\.Substr\(0,5\) == "_USER" \) \{ bNameAllowed = false; \}/);
  assert.equal(name.match(/bNameAllowed = /g).length, 3);
  assert.equal(name.match(/bNameAllowed = \(/g).length, 1);
  const description = body('system.fn', 'saveDesc');
  assert.match(description, /var iFavCheckId = system\.GetVar\("objId"\);\s*boolean bFavCheckAllowed = false;\s*Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*if\( \(oUser\.UserLevel\(\) == iulAdmin\) \|\| bFavCheckAllowed \)/);
  for (const source of [name, description]) {
    assert.doesNotMatch(source, /iulGuest/, 'no rule by the level alone');
  }
});

test('a refused save is answered, so that the pages can show it', () => {
  const WEBUI = path.join(ESP, '..', '..', '..');
  const script = (file) => fs.readFileSync(path.join(WEBUI, 'www_source', 'ise', 'js', file), 'latin1');
  // saving a favorite list: the answer DENIED, a hint, and the editor stays open
  for (const name of ['SaveFavoriteList', 'CopyToNew']) {
    const source = body('favorites.fn', name);
    assert.match(source, /Call\("\/esp\/system\.fn::CheckFavoriteList\(\)"\);\s*(?:![^\n]*\n\s*)*if\( ! bFavCheckAllowed \) \{ Write\( "DENIED" \); \}/, name);
  }
  const ise = script('iseFunctions.js');
  assert.match(ise, /isSaveDenied: function\(t\)\s*\{\s*if \(!\/\^\\s\*DENIED\/\.test\(t\.responseText\)\) \{ return false; \}\s*var dlg = new YesNoDialog\(translateKey\("dialogHint"\), translateKey\("favListSaveDenied"\)/);
  assert.equal(ise.match(/if \(iseFavorites\.isSaveDenied\(t\)\) \{ return; \}\s*WebUI\.enter\(FavoriteListPage\);/g).length, 2, 'both ways of saving a list');
  for (const lang of ['de', 'en']) {
    assert.match(fs.readFileSync(path.join(WEBUI, 'www', 'webui', 'js', 'lang', lang, 'translate.lang.js'), 'latin1'), /"favListSaveDenied" : "[^"]{40,}",/);
  }
  // a name: the response becomes the content of the name cell, so a refused name is answered with the unchanged one
  const name = body('system.fn', 'saveName');
  assert.match(name, /else\s*\{(?:\s*![^\n]*\n)*\s*if\( system\.IsVar\("id"\) \)\s*\{\s*object oNameKept = dom\.GetObject\( system\.GetVar\("id"\) \);\s*if\( oNameKept \) \{ Write\( oNameKept\.Name\(\)\.HtmlEncode\(\) \); \}/);
  assert.match(ise, /var name = translateString\(resp\.responseText\);/);
  // a description: the answer DENIED, and the cell shows the saved description again
  const description = body('system.fn', 'saveDesc');
  assert.match(description, /else\s*\{(?:\s*![^\n]*\n)*\s*Write\( "DENIED" \);\s*\}\s*return;/);
  assert.match(ise, /saveDesc: function\(id, desc, onRefused, onDone\) \{/);
  assert.match(ise, /if \(onRefused && \/\^\\s\*DENIED\/\.test\(t\.responseText\)\) \{ onRefused\(\); \}\s*if \(onDone\) \{ onDone\(\); \}/);
  // (the cell is not edited again before the answer, so the text it showed before the edit is the saved one)
  const editors = script('functions.js');
  const restore = editors.match(/var prevValInfo = sPrevValInfo;\s*if\( id !==? 0 \)\s*\{\s*infoSavePending\[divId\] = true;\s*iseSystem\.saveDesc\(id, newVal, function\(\) \{ if \(\$\(divId\)\) \{ \$\(divId\)\.innerHTML = prevValInfo; \} \}, function\(\) \{ delete infoSavePending\[divId\]; \}\);/g);
  assert.equal(restore.length, 2, 'both editors of a description');
  assert.match(editors, /textEditInfo = function\(ctrlId, id, allowEmptyString\)\s*\{\s*if \(infoSavePending\[ctrlId\]\) \{ return; \}/);
});
