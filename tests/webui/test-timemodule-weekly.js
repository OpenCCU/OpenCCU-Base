#!/usr/bin/env node
// Tests for the serial pattern "weekly" of the time module dialog
// (src/webui/rega/www/pages/tabs/admin/msg/timemodule.htm): the weekdays are
// shown in one row and preselected as each week on each day, the dialog only
// saves a weekly time module with at least one weekday (a time module without
// weekday is due each day), and a loaded time module shows its weekdays (all
// for one without weekday) (OpenCCU/OpenCCU#4828). Each selected weekday is
// saved, Sunday too: the page keeps the constants of the WebUI. The script of
// the page is run in a small stub of Prototype and the WebUI functions with the
// constants of the time modules; the part of its ReGa script loading the
// weekdays is run as JavaScript.
// Run with: node --test tests/webui/test-timemodule-weekly.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const PAGE = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'pages', 'tabs', 'admin', 'msg', 'timemodule.htm'), 'latin1')
  .replace(/\r\n/g, '\n');

const FUNCTIONS = fs.readFileSync(path.join(WEBUI, 'www_source', 'ise', 'js', 'functions.js'), 'latin1')
  .replace(/\r\n/g, '\n');

const DAYS = ['ptwMo', 'ptwTu', 'ptwWe', 'ptwTh', 'ptwFr', 'ptwSa', 'ptwSu'];

// the constants of the time modules of the WebUI (TM_WEEKLY, TM_MON etc.)
const CONSTANTS = FUNCTIONS.split('\n').filter((line) => /^TM_\w+ = /.test(line)).join('\n');

// the sunrise and sunset of the preview of a time range as the ReGa script of
// the page writes them into its script
const SUN = "[{date: '04.12.', rise: '08:00:00', set: '15:54:00', rise2: '08:01:00'}, "
  + "{date: '21.06.', rise: '04:43:00', set: '21:31:00', rise2: '04:43:00'}, "
  + "{date: '21.12.', rise: '08:13:00', set: '15:55:00', rise2: '08:13:00'}];";

// the script of the page: an ID written by its ReGa script is 0 (a new time
// module), the sunrise and sunset of the preview are written as by the page
// and the other parts of its ReGa script are left out
const SCRIPT = /<script type="text\/javascript">([\s\S]*?)<\/script>/.exec(PAGE)[1]
  .replace(/<%[\s\S]*?%>/g, (esp) => {
    if (!esp.includes('\n')) { return '0'; }
    const sun = /Write\("(\w+ = )\["\);/.exec(esp);
    return (sun && esp.includes('system.SunriseTime(')) ? sun[1] + SUN : '';
  });

// Runs the script of the page and returns its context, the inputs and the alerts.
function load() {
  const inputs = {};
  const alerts = [];
  const input = (id) => {
    if (!inputs[id]) {
      const el = { id, value: '', checked: false, disabled: false, options: [] };
      el.show = () => el;
      el.hide = () => el;
      el.update = () => el;
      inputs[id] = el;
    }
    return inputs[id];
  };
  const context = {
    $: (id) => {
      if (id === 'patternStuff') {
        // (registers the inputs of the serial pattern like the browser)
        return {
          set innerHTML(html) {
            context.patternHtml = html;
            for (const [, attrs] of html.matchAll(/<input ([^>]*)\/>/g)) {
              const id = /id='([^']+)'/.exec(attrs)[1];
              inputs[id] = { id, value: '', checked: /checked='checked'/.test(attrs), disabled: false };
            }
          },
        };
      }
      return input(id);
    },
    $F: (id) => input(id).value,
    alert: (text) => alerts.push(text),
    translateKey: (key) => key,
    getCurrentDate: () => '04.12.2026',
    checkTime: (val) => /^[0-9]{1,2}:[0-9]{2}$/.test(val),
    checkSeconds: () => true,
    checkDigitsOnly: (val) => /^[0-9]+$/.test(val),
    checkDate: () => true,
    conInfo: () => undefined,
    Date,
  };
  vm.createContext(context);
  vm.runInContext(CONSTANTS, context);
  vm.runInContext(SCRIPT, context);
  return { context, inputs, alerts };
}

// Selects the serial pattern "weekly" as a click on it.
function selectWeekly(env) {
  env.inputs.ptWeekly = { id: 'ptWeekly', checked: true };
  env.context.onChangePattern('ptWeekly');
}

const checked = (env) => DAYS.filter((id) => env.inputs[id].checked);

test('the weekly pattern is preselected as each week on each day', () => {
  const env = load();
  selectWeekly(env);
  assert.equal(env.inputs.ptwE.checked, true);
  assert.equal(env.inputs.ptwN.checked, false);
  assert.deepEqual(checked(env), DAYS);
});

test('the weekdays are shown in one row from Monday to Sunday with their short names', () => {
  const env = load();
  selectWeekly(env);
  const rows = env.context.patternHtml.split('<tr>');
  const dayRows = rows.filter((row) => /ptw(Mo|Tu|We|Th|Fr|Sa|Su)/.test(row));
  assert.equal(dayRows.length, 1);
  assert.deepEqual([...dayRows[0].matchAll(/id='(ptw[A-Z][a-z])'/g)].map((m) => m[1]), DAYS);
  assert.deepEqual([...dayRows[0].matchAll(/\/>([A-Za-z]+)<\/label>/g)].map((m) => m[1]),
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  // (the full name as tooltip)
  assert.match(dayRows[0], /title='timeModuleLblSelSerialPatternMonday'/);
  assert.match(dayRows[0], /title='timeModuleLblSelSerialPatternSunday'/);
});

test('a weekly time module needs at least one weekday', () => {
  const env = load();
  env.inputs.timebegin.value = '07:30:00';
  selectWeekly(env);
  assert.equal(env.context.checkInputs(), true);
  for (const id of DAYS) { env.inputs[id].checked = false; }
  assert.equal(env.context.checkInputs(), false);
  assert.deepEqual(env.alerts, ['timeModuleAlertWeeklyDays']);
  env.inputs.ptwSa.checked = true;
  assert.equal(env.context.checkInputs(), true);
  assert.equal(env.alerts.length, 1);
});

test('the number of weeks is still checked first', () => {
  const env = load();
  env.inputs.timebegin.value = '07:30:00';
  selectWeekly(env);
  env.inputs.ptwN.checked = true;
  env.inputs.txtptwN.value = 'x';
  for (const id of DAYS) { env.inputs[id].checked = false; }
  assert.equal(env.context.checkInputs(), false);
  assert.deepEqual(env.alerts, ['timeModuleAlertWeekly']);
});

test('the weekdays are not checked for the other serial patterns', () => {
  const env = load();
  env.inputs.timebegin.value = '07:30:00';
  env.inputs.ptDaily = { id: 'ptDaily', checked: true };
  env.context.onChangePattern('ptDaily');
  assert.equal(env.context.checkInputs(), true);
  assert.deepEqual(env.alerts, []);
});

// the statements of the page that take over the weekly pattern into tm
const SAVE = (() => {
  const start = PAGE.indexOf('    if ($("ptWeekly").checked) {\n      tm.type');
  assert.notEqual(start, -1, 'saving of the weekly pattern not found');
  return PAGE.slice(start, PAGE.indexOf('\n    }\n', start) + 7);
})();

// the weekdays (bits) the dialog saves with only the given weekdays selected
function savedWeekdays(ids) {
  const env = load();
  selectWeekly(env);
  for (const id of DAYS) { env.inputs[id].checked = ids.includes(id); }
  env.context.tm = { wd: 0 };
  vm.runInContext(SAVE, env.context);
  assert.equal(env.context.tm.type, 5);
  return env.context.tm.wd;
}

test('the script of the page gets the sunrise and sunset of the preview', () => {
  // (as on the CCU: the weekdays are saved by a page that has written them)
  assert.match(SCRIPT, /^ {2}\w+ = \[\{date: '04\.12\.', rise: /m);
});

test('the dialog saves each selected weekday', () => {
  DAYS.forEach((id, i) => assert.equal(savedWeekdays([id]), 1 << i, id));
  assert.equal(savedWeekdays(['ptwMo', 'ptwWe', 'ptwFr']), 1 | 4 | 16);
  assert.equal(savedWeekdays(['ptwSa', 'ptwSu']), 32 | 64);
  assert.equal(savedWeekdays(DAYS), 127);
});

test('the page keeps the constants of the WebUI', () => {
  // (a constant set again by the page or by its ReGa script, like the weekday
  // TM_SUN by the sunrise and sunset of the preview, is lost for the WebUI)
  const constants = [...FUNCTIONS.matchAll(/^([A-Z][A-Z0-9_]*) = /gm)].map((m) => m[1]);
  assert.ok(constants.includes('TM_SUN') && constants.includes('TM_WEEKLY'));
  for (const name of constants) {
    assert.equal(new RegExp(`(^|[^\\w.$])${name} *=(?!=)`, 'm').test(PAGE), false, name);
  }
});

// the part of the ReGa script of the page loading the weekdays (iWdays), as JavaScript
const LOAD_DAYS = (() => {
  const start = PAGE.indexOf('! (all weekdays are preselected');
  assert.notEqual(start, -1, 'loading of the weekdays not found');
  const end = PAGE.indexOf('\n        }\n', start);
  return PAGE.slice(PAGE.indexOf('\n', start) + 1, end + 10);
})();

// Loads a weekly time module with the given weekdays as the page does: selects
// the serial pattern and runs the JavaScript written by its ReGa script.
function loadWeekdays(iWdays) {
  const env = load();
  selectWeekly(env);
  let written = '';
  vm.runInNewContext(LOAD_DAYS, { iWdays, Write: (s) => { written += s; } });
  vm.runInContext(written, env.context);
  return env;
}

test('a loaded time module shows its weekdays', () => {
  assert.deepEqual(checked(loadWeekdays(1 | 4 | 16)), ['ptwMo', 'ptwWe', 'ptwFr']);
  assert.deepEqual(checked(loadWeekdays(32 | 64)), ['ptwSa', 'ptwSu']);
  assert.deepEqual(checked(loadWeekdays(127)), DAYS);
});

test('a loaded time module without weekday shows each day', () => {
  // (ReGaHss triggers it each day)
  assert.deepEqual(checked(loadWeekdays(0)), DAYS);
});

test('the alert and the short names of the weekdays are translated', () => {
  for (const lang of ['de', 'en']) {
    const dir = path.join(WEBUI, 'www', 'webui', 'js', 'lang', lang);
    const texts = fs.readFileSync(path.join(dir, 'translate.lang.js'), 'latin1')
      + fs.readFileSync(path.join(dir, 'translate.lang.extension.js'), 'latin1');
    for (const key of ['timeModuleAlertWeeklyDays', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      assert.match(texts, new RegExp(`"${key}" ?: "[^"]+"`), `${key} (${lang})`);
    }
  }
});
