#!/usr/bin/env node
// Tests for the program list, src/webui/rega/www/pages/tabs/admin/views/programlist.htm.
// The list of the programs using a system variable, a device or a channel
// ("Programme") is a filtered program list. It reset the setting to show the
// system internal programs (session variable sessionSNVPRG), so the program
// list hid them again afterwards (OpenCCU/OpenCCU#657).
// Run with: node --test tests/webui/test-programlist.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const FILE = path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'pages', 'tabs', 'admin', 'views', 'programlist.htm');
const SOURCE = fs.readFileSync(FILE, 'latin1').replace(/\r\n/g, '\n');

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
