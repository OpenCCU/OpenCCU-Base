#!/usr/bin/env node
// Tests for the settings "sichtbar" (visible) and "bedienbar" (operable) of
// a program in "Status und Bedienung > Programme"
// (src/webui/rega/www/pages/tabs/control/programs.htm) and the favorites
// (src/webui/rega/www/pages/tabs/favViewer.htm and the favorites of the
// start page, startpage.htm). The program list showed the operable programs
// instead of the visible ones, and the favorites showed programs not set
// visible (OpenCCU/OpenCCU#821). A program not set operable is shown with
// its state only, without the buttons to start it.
// Run with: node --test tests/webui/test-program-visibility.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const TABS = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'tabs');
// the ReGa code of a page, without comments ("!" up to the end of a line)
function regaCode(file, encoding = 'latin1') {
  const source = fs.readFileSync(path.join(TABS, file), encoding).replace(/\r\n/g, '\n');
  return [...source.matchAll(/<%([\s\S]*?)%>/g)].map((match) => match[1]).join('\n')
    .split('\n').map((line) => line.replace(/^\s*!.*$/, '')).join('\n');
}

test('the program list shows the programs set visible', () => {
  const code = regaCode('control/programs.htm');
  const condition = code.match(/if\( \(o\.IsTypeOf\( OT_PROGRAM \)\) && ([^\n]*)\)\n/);
  assert.ok(condition, 'condition of the program list not found');
  assert.match(condition[1], /o\.Visible\(\)/);
  assert.doesNotMatch(condition[1], /UserAccessRights/);
});

test('the program list shows a program not set operable with its state only', () => {
  const code = regaCode('control/programs.htm');
  const block = code.slice(code.indexOf('integer iStatusOnly = 0;'), code.indexOf('datapointconfigurator.fn::dcCreate()'));
  assert.match(block, /if\( o\.UserAccessRights\(iulOtherThanAdmin\) != iarFullAccess \)\s*\{\s*iStatusOnly = 1;\s*\}/);
});

test('a favorite list leaves out the programs not set visible', () => {
  const code = regaCode('favViewer.htm');
  // (when the favorites are distributed to the columns)
  const loop = code.slice(code.indexOf('foreach(sId, obj.EnumIDs())'), code.indexOf('object oEnumAll'));
  assert.match(loop, /if \(oColEntry\.IsTypeOf\(OT_PROGRAM\)\) \{ bShowEntry = oColEntry\.Visible\(\); \}/);
  assert.match(loop, /if \(bShowEntry\)\s*\{\s*if \(iCol == 1\)/);
  // a program not set operable is shown with its state only
  assert.equal(code.split('if( bNotInStatusList || bBoolVar || (!bHasFullAccess))').length - 1, 4);
});

test('the favorites of the start page leave out the programs not set visible', () => {
  const code = regaCode('startpage.htm', 'utf8');
  const loop = code.slice(code.indexOf('foreach( sid, objX.EnumIDs() )'), code.indexOf('dcCreate()'));
  assert.match(loop, /if\( oEntry\.IsTypeOf\( OT_PROGRAM \) \) \{ bShowEntry = oEntry\.Visible\(\); \}/);
  assert.match(loop, /if\( bShowEntry \)\s*\{\s*Write\('<td>'\);/);
  assert.match(loop, /if \(bInStatusList \|\| bBoolVar \|\| \(!bHasFullAccess\)\) \{\s*iStatusOnly = 1;/);
});
