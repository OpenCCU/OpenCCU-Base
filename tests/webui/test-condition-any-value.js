#!/usr/bin/env node
// Tests for the condition "any value" in the program editor of the WebUI,
// src/webui/rega/www/esp/sico.inc: the space between the name of the channel
// or system variable and the selection of the value.
// Run with: node --test tests/webui/test-condition-any-value.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const SICO = fs.readFileSync(
  path.join(__dirname, '..', '..', 'src', 'webui', 'rega', 'www', 'esp', 'sico.inc'), 'latin1')
  .replace(/\r\n/g, '\n')
  // (without the comment lines)
  .replace(/^\s*!.*\n/gm, '');

test('"when" / "not when" is left out for "any value" and brings its own spaces', () => {
  assert.match(SICO, /if \( \(bSysVarString\) \|\| \(\(!bSysVarGeneric\) && \(!bAnyValue\)\) \) \{/);
  assert.match(SICO, /Write\( '&nbsp;<select id="selectConditionNot'/);
  assert.match(SICO, /Write\( '<\/select> '\);/);
});

test('the selection of the value is separated from the name for "any value"', () => {
  assert.match(SICO, new RegExp(
    'if\\( \\(!bSysVarGeneric\\) && \\(!bSysVarString\\) \\)\\n\\s*\\{\\n' +
    '\\s*if\\( bAnyValue \\) \\{ Write\\( \'&nbsp;\' \\); \\}\\n' +
    '\\s*Write\\( \'<select id="selectConditionWhen\''));
});
