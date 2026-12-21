#!/usr/bin/env node
// Tests for the program list, src/webui/rega/www/pages/tabs/admin/views/programlist.htm.
// The list of the programs using a system variable, a device or a channel
// ("Programme") is a filtered program list. It reset the setting to show the
// system internal programs (session variable sessionSNVPRG), so the program
// list hid them again afterwards (OpenCCU/OpenCCU#657).
// The column "Zuletzt gespeichert" shows when a program was last saved in the
// program editor (metadata "webuiLastSaved", src/webui/rega/www/esp/programs.fn)
// and sorts the list by it (OpenCCU/OpenCCU-Base#463).
// Run with: node --test tests/webui/test-programlist.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programlist.htm');
const SOURCE = fs.readFileSync(FILE, 'latin1').replace(/\r\n/g, '\n');
const PROGRAMS_FN = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'esp', 'programs.fn'), 'latin1').replace(/\r\n/g, '\n');
const FUNCTIONS_JS = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'www_source', 'ise', 'js', 'functions.js'), 'latin1').replace(/\r\n/g, '\n');

// the body of a function of programs.fn, without comments ("!" up to the end of a line)
function fnBody(name) {
  const start = PROGRAMS_FN.indexOf('function ::' + name + '()');
  assert.ok(start >= 0, name + '() not found');
  const end = PROGRAMS_FN.indexOf('\n}\n', start);
  return PROGRAMS_FN.slice(start, end).split('\n').map((line) => line.replace(/^\s*!.*$/, '')).join('\n');
}

test('a filtered program list keeps the setting to show the system internal programs', () => {
  const start = SOURCE.indexOf('if( bIsFiltered == true)');
  assert.ok(start >= 0, 'filtered branch not found');
  const end = SOURCE.indexOf('\n        }\n', start);
  const branch = SOURCE.slice(start, end);
  assert.match(branch, /sEnumPrgIDs = sPrgFilter;/);
  assert.doesNotMatch(branch, /^\s*system\.SetSessionVar\("sessionSNVPRG"/m);
});

test('only the footer button changes the setting to show the system internal programs', () => {
  // (lines that are not ReGa comments)
  const sets = SOURCE.split('\n').filter((line) => /SetSessionVar\(\s*"sessionSNVPRG"/.test(line) && !/^\s*!/.test(line));
  assert.deepEqual(sets, []);
  assert.match(SOURCE, /onclick='ShowNonVisiblePrograms\(\);'/);
});

test('the header, the filter row and the column group have a column for the last save', () => {
  const table = SOURCE.slice(SOURCE.indexOf('<table id="ProgramListTable"'), SOURCE.indexOf('<%', SOURCE.indexOf('<tbody>')));
  const cols = table.match(/<col\b/g).length;
  const header = table.slice(table.indexOf('<tr>'), table.indexOf('</tr>'));
  // (the filter row follows the header in the sticky table head)
  const filterStart = table.indexOf('<tr>', table.indexOf('</tr>'));
  const filter = table.slice(filterStart, table.indexOf('</tr>', filterStart));
  assert.equal(header.match(/<td class="thCell/g).length, cols);
  assert.equal(filter.match(/^ {6}<td class="CLASS03304">/gm).length, cols);
  // (after the activities, a line of ReGa code may stand in between)
  assert.match(header, /\$\{thActivity\}<\/td>\n(?:\s*<%.*%>\n)?.*\$\{thProgramLastSaved\}/);
});

test('both lists of programs write the cell of the last save and its sort key', () => {
  const rows = SOURCE.split("WriteLine( '<tr id=\"'#trId#'\" class=\"CLASS04901\">' );").slice(1);
  assert.equal(rows.length, 2);
  for (const row of rows) {
    const cell = row.indexOf("_saved\" class=\"tBodyCell'#sInactive#'\">' );");
    assert.ok(cell > row.indexOf('_dest'), 'cell of the last save missing or not after the activities');
    assert.match(row.slice(0, cell), /integer iPrgSavedTime = 0;\n\s*Write\( '<td id="'#trId#'$/);
    assert.match(row.slice(cell), /^[^\n]*\n\s*Call\( "\/esp\/programs\.fn::WriteProgramSavedTime\(\)" \);\n\s*WriteLine\( '<\/td>' \);/);
    assert.match(row, /Write\("tmp\['saved'\] = '"#iPrgSavedTime#"';"\);\n\s*Write\("arItems\[arItems\.length\] = tmp;"\);/);
  }
});

test('the header of the last save sorts the list by it', () => {
  assert.match(SOURCE, /<div id="saved" class="<%Write\(sCssSaved\); %>" onclick="IseSort\(arItems,'saved',true\);">\$\{thProgramLastSaved\}<\/div>/);
  assert.match(SOURCE, /string sCssSaved="Sort"; if\(system\.GetSessionVar\("sessionLS"\)=="saved"\)\{sCssSaved="SortSelected";\}/);
});

test('the cell of the last save follows the active state of the program', () => {
  const update = SOURCE.slice(SOURCE.indexOf('updateActiveStatus = function'), SOURCE.indexOf('};', SOURCE.indexOf('updateActiveStatus = function')));
  for (const cell of ['name', 'info', 'cond', 'dest', 'saved']) {
    assert.match(update, new RegExp('jQuery\\("#program" \\+ id \\+ "_' + cell + '"\\)\\.attr\\("class", "tBodyCell" \\+ state\\);'));
  }
});

test('saving in the program editor and saving as a new program set the time of the last save', () => {
  for (const name of ['RestoreProgram', 'CopyToNewProgram']) {
    const body = fnBody(name);
    const active = body.search(/\.Active\((isActive|true)\);/);
    const mark = body.search(/object oPrgSavedID = o(Orig|Copy)\.ID\(\);\n\s*Call\( "\/esp\/programs\.fn::MarkProgramSaved\(\)" \);/);
    assert.ok(active >= 0 && mark > active, name + '() must set the time after restoring the active state');
  }
  // (only if the editor copy was taken over; ProgramCopyTo() answers false otherwise)
  const restore = fnBody('RestoreProgram');
  assert.match(restore, /boolean bPrgSaved = true;/);
  assert.match(restore, /bPrgSaved = oCopy\.ProgramCopyTo\( oOrig\.ID\(\) \);/);
  assert.match(restore, /if\( bPrgSaved \)\s*\{\s*object oPrgSavedID = oOrig\.ID\(\);\s*Call\( "\/esp\/programs\.fn::MarkProgramSaved\(\)" \);\s*\}/);
  // (AddMetaData() keeps the value of an existing key, MetaData(key, value) changes only an existing one)
  assert.match(fnBody('MarkProgramSaved'), /if\( oPrgSaved\.MetaData\("webuiLastSaved"\) == null \)\s*\{\s*oPrgSaved\.AddMetaData\("webuiLastSaved", sPrgSavedTime\);\s*\}\s*else\s*\{\s*oPrgSaved\.MetaData\("webuiLastSaved", sPrgSavedTime\);\s*\}/);
});

test('only the two functions of the last save use its metadata key', () => {
  const users = [...PROGRAMS_FN.matchAll(/^function ::(\w+)\(\)/gm)].map((match) => match[1])
    .filter((name) => fnBody(name).includes('webuiLastSaved'));
  assert.deepEqual(users, ['MarkProgramSaved', 'WriteProgramSavedTime']);
  assert.doesNotMatch(SOURCE, /webuiLastSaved/);
});

test('a program without a valid time of the last save gets the sort key 0', () => {
  const body = fnBody('WriteProgramSavedTime');
  assert.match(body, /string sPrgSavedTime = "-";\n\s*integer iPrgSavedUnix = 0;/);
  assert.match(body, /if\( iPrgSavedUnix > 0 \)\s*\{\s*sPrgSavedTime = iPrgSavedUnix\.ToTime\(\)\.Format\("%d\.%m\.%Y %H:%M:%S"\);\s*\}\s*else\s*\{\s*iPrgSavedUnix = 0;\s*\}/);
});

test('the time of the last save is handed back in the variable declared by the caller', () => {
  // (as TimeStamp.fn does: the function does not declare the variable itself,
  // it sets it only if the caller has one, e.g. not for the print view)
  const body = fnBody('WriteProgramSavedTime');
  assert.doesNotMatch(body, /(integer|var|string)\s+iPrgSavedTime\b/);
  assert.match(body, /if\( system\.IsVar\("iPrgSavedTime"\) \)\s*\{\s*iPrgSavedTime = iPrgSavedUnix;\s*\}\s*Write\( sPrgSavedTime \);/);
});

test('the sort of the WebUI orders the sort keys of the last save by time', () => {
  const code = FUNCTIONS_JS.match(/iseSortMultiArray = function[\s\S]*?\n\};\n/)[0];
  const context = {conInfo() {}, iseTransferSortedArray() {}, Intl};
  vm.runInNewContext(code, context);
  // (a time with fewer digits must not sort as text)
  const items = [['a', '1700000300'], ['b', '0'], ['c', '999999999'], ['d', '1700000100'], ['e', '0']]
    .map(([id, saved]) => ({id, saved}));
  const ascending = items.slice();
  context.iseSortMultiArray(ascending, 'saved', 0, 1);
  assert.deepEqual(ascending.map((item) => item.id), ['b', 'e', 'c', 'd', 'a']);
  const descending = items.slice();
  context.iseSortMultiArray(descending, 'saved', 1, 1);
  assert.deepEqual(descending.map((item) => item.id), ['a', 'd', 'c', 'b', 'e']);
});

test('the program list keeps the order of the last sort while the system internal programs are shown', () => {
  const start = SOURCE.indexOf('if( sEnable == "1" )');
  const end = SOURCE.indexOf('sEnumPrgIDs = sSortedPrgIDs;', start);
  assert.ok(start >= 0 && end > start, 'order of the last sort not applied');
  const branch = SOURCE.slice(start, end).split('\n').filter((line) => !/^\s*!/.test(line)).join('\n');
  assert.match(branch, /sEnumPrgIDs = sEnumPrgIDs#"\\t"#oPrograms\.EnumEnabledInternalIDs\(\);/);
  // (EnumIDs() of the list leaves out the system internal programs)
  assert.doesNotMatch(branch, /UserTempViewIDs\(\)\.EnumIDs\(\)/);
  const sorted = branch.indexOf('while( iSortIdx < oSortView.Count() )');
  const rest = branch.indexOf('foreach( sSortPID, sEnumPrgIDs )');
  assert.ok(sorted >= 0 && rest > sorted, 'the programs of the last sort must come first');
  assert.match(branch, /object oSortPrg = dom\.GetObject\( oSortView\.GetAt\(iSortIdx\) \);/);
  // only programs of the list, each once
  assert.match(branch.slice(sorted, rest), /if\( sAllPrgIDs\.Find\("\\t"#sSortPID#"\\t"\) > -1 \)/);
  assert.match(branch.slice(rest), /if\( \(sSortPID != ""\) && \(sSortedSet\.Find\("\\t"#sSortPID#"\\t"\) < 0\) \)/);
});
