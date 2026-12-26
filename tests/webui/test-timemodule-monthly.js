#!/usr/bin/env node
// Tests for the serial patterns "monthly" and "yearly" of the time module
// dialog (src/webui/rega/www/pages/tabs/admin/msg/timemodule.htm): "monthly" is
// preselected as the first day of each month, and a time module can be due on
// the last day of the month, saved as the day 0 without a weekday, or on the
// last of a weekday, saved as the position 6 (OpenCCU/OpenCCU#4883). The script
// of the page is run in a small stub of Prototype and the WebUI functions; the
// parts of its ReGa script loading such a time module and the one of the print
// view (programs.fn) are run as JavaScript.
// Run with: node --test tests/webui/test-timemodule-monthly.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');
const PAGE = read('rega', 'www', 'pages', 'tabs', 'admin', 'msg', 'timemodule.htm');
const PROGRAMS_FN = read('rega', 'www', 'esp', 'programs.fn');

// the script of the page without its ReGa script (an ID written into the
// script is 0: a new time module)
const SCRIPT = /<script type="text\/javascript">([\s\S]*?)<\/script>/.exec(PAGE)[1]
  .replace(/<%[\s\S]*?%>/g, (esp) => (esp.includes('\n') ? '' : '0'));

const RADIOS = ['ptmN', 'ptmS', 'ptmL'];

// Runs the script of the page and selects the serial pattern "monthly".
// select() selects one of its lines as a click on it.
function load() {
  const inputs = {};
  const alerts = [];
  const input = (id) => {
    if (!inputs[id]) {
      const el = { id, value: '', checked: false, disabled: false, options: [], selectedIndex: 0 };
      for (const name of ['show', 'hide', 'update']) { el[name] = () => el; }
      inputs[id] = el;
    }
    return inputs[id];
  };
  const context = {
    $: (id) => {
      if (id !== 'patternStuff') { return input(id); }
      // (registers the inputs of the serial pattern like the browser)
      return {
        set innerHTML(html) {
          for (const [, attrs] of html.matchAll(/<input ([^>]*)\/>/g)) {
            Object.assign(input(/id='([^']+)'/.exec(attrs)[1]), {
              value: (/value='([^']*)'/.exec(attrs) || ['', ''])[1],
              checked: /checked='checked'/.test(attrs),
            });
          }
        },
      };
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
    TM_MONTHLY: 6,
    TM_DAILY: 9,
    Date,
  };
  vm.createContext(context);
  vm.runInContext(SCRIPT, context);
  for (const id of ['ptOnce', 'ptPeriodic', 'ptDaily', 'ptWeekly', 'ptYearly']) { input(id).checked = false; }
  input('ptMonthly').checked = true;
  input('timebegin').value = '07:30:00';
  context.onChangePattern('ptMonthly');
  const select = (radio) => {
    for (const id of RADIOS) { input(id).checked = (id === radio); }
    context.tmUpdateControls();
  };
  return { context, inputs, alerts, select };
}

const selected = (env) => RADIOS.filter((id) => env.inputs[id].checked);

// the statements of the page that take over the monthly pattern into tm
const SAVE = (() => {
  const start = PAGE.indexOf('    if ($("ptMonthly").checked) {\n      tm.type');
  assert.notEqual(start, -1, 'saving of the monthly pattern not found');
  return PAGE.slice(start, PAGE.indexOf('\n    }\n', start) + 7);
})();

function save(env) {
  env.context.tm = { period: 0, calrep: 0, wd: 0 };
  vm.runInContext(SAVE, env.context);
  const { type, period, calrep, wd } = env.context.tm;
  return { type, period: Number(period), calrep: Number(calrep), wd };
}

// ReGa script as JavaScript
const toJs = (rega) => rega.replace(/^\s*!.*$/gm, '').replace(/\binteger /g, 'var ').replace(/\belseif\b/g, 'else if')
  .replace(/"[^"\n]*"|#/g, (part) => (part === '#' ? '+' : part));

const LOAD = (() => {
  const start = PAGE.indexOf('      if (iType == ttCalMonthly) {');
  assert.notEqual(start, -1, 'loading of a monthly time module not found');
  return toJs(PAGE.slice(start, PAGE.indexOf('\n      }\n', start) + 9));
})();

// Shows a monthly time module as the page does.
function show(iPeriod, iRepVal, iWdays) {
  const env = load();
  let written = '';
  vm.runInNewContext(LOAD, { iType: 6, ttCalMonthly: 6, iPeriod, iRepVal, iWdays, WriteLine: (s) => { written += s + '\n'; } });
  // (the browser unselects the others)
  written = written.replace(/\$\('(ptm[NSL])'\)\.checked = true;/, 'select("$1");');
  env.context.select = env.select;
  vm.runInContext(written, env.context);
  return env;
}

test('the monthly pattern is preselected as the first day of each month', () => {
  const env = load();
  assert.deepEqual(selected(env), ['ptmN']);
  assert.equal(env.context.checkInputs(), true);
  assert.deepEqual(save(env), { type: 6, period: 1, calrep: 1, wd: 0 });
});

test('only the inputs of the selected line are enabled', () => {
  const env = load();
  for (const [radio, own] of [['ptmN', ['ptmN1', 'ptmN2']], ['ptmS', ['ptmCount', 'ptmDays', 'txtptmN']], ['ptmL', ['txtptmL']]]) {
    env.select(radio);
    assert.deepEqual(['ptmN1', 'ptmN2', 'ptmCount', 'ptmDays', 'txtptmN', 'txtptmL'].filter((id) => !env.inputs[id].disabled), own);
  }
});

test('the last day of the month is saved as the day 0 without a weekday', () => {
  const env = load();
  env.select('ptmL');
  assert.equal(env.context.checkInputs(), true);
  assert.deepEqual(save(env), { type: 6, period: 0, calrep: 1, wd: 0 });
  env.inputs.txtptmL.value = '3';
  assert.equal(env.context.checkInputs(), true);
  assert.deepEqual(save(env), { type: 6, period: 0, calrep: 3, wd: 0 });
});

test('the last weekday is the sixth position in the month', () => {
  for (const id of ['ptmCount', 'ptyCount']) {
    const options = PAGE.slice(PAGE.indexOf("<select id='" + id + "'")).split('</select>')[0].match(/timeModuleSelectSerialPattern\w+/g);
    assert.deepEqual(options.map((key) => key.replace('timeModuleSelectSerialPattern', '')), ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Last'], id);
  }
  const env = load();
  env.select('ptmS');
  env.inputs.ptmCount.selectedIndex = 5;
  env.inputs.ptmDays.selectedIndex = 4;
  assert.equal(env.context.checkInputs(), true);
  assert.deepEqual(save(env), { type: 6, period: 6, calrep: 1, wd: 16 });
});

test('the last weekday of a month in the yearly pattern is saved and loaded', () => {
  // (the statements of the page as for the monthly pattern)
  const saveStart = PAGE.indexOf('    if ($("ptYearly").checked) {\n      tm.type');
  const loadStart = PAGE.indexOf('      if (iType == ttCalYearly) {');
  assert.ok(saveStart >= 0 && loadStart >= 0, 'yearly pattern not found');
  const saveYearly = PAGE.slice(saveStart, PAGE.indexOf('\n    }\n', saveStart) + 7);
  const loadYearly = toJs(PAGE.slice(loadStart, PAGE.indexOf('\n      }\n', loadStart) + 9));

  // the last Sunday in March and, for comparison, the second Tuesday in May
  for (const [period, wd, month] of [[6, 64, 3], [2, 2, 5]]) {
    const env = load();
    let written = '';
    vm.runInNewContext(loadYearly, {
      iType: 7, ttCalYearly: 7, iPeriod: period, iRepVal: month, iWdays: wd, WriteLine: (s) => { written += s + '\n'; },
    });
    env.inputs.ptMonthly.checked = false;
    vm.runInContext(written, env.context);
    env.inputs.ptyN.checked = false;
    assert.equal(env.inputs.ptYearly.checked, true);
    assert.equal(env.inputs.ptyS.checked, true);
    assert.equal(env.inputs.ptyCount.selectedIndex, period - 1);
    assert.equal(env.inputs.ptyDays.selectedIndex, Math.log2(wd));
    assert.equal(env.inputs.ptyMonth.selectedIndex, month - 1);
    env.context.TM_YEARLY = 7;
    env.context.tm = { period: 0, calrep: 0, wd: 0 };
    vm.runInContext(saveYearly, env.context);
    assert.deepEqual({ ...env.context.tm }, { type: 7, period, calrep: month, wd });
  }
});

test('the numbers of the selected line are checked', () => {
  for (const [radio, ids] of [['ptmN', ['ptmN1', 'ptmN2']], ['ptmS', ['txtptmN']], ['ptmL', ['txtptmL']]]) {
    for (const id of ids) {
      const env = load();
      env.select(radio);
      for (const value of ['', '0', '-1', 'x', '1.5', '2x']) {
        env.inputs[id].value = value;
        assert.equal(env.context.checkInputs(), false, id + ' ' + value);
      }
      assert.deepEqual(env.alerts, Array(6).fill('timeModuleAlertMonthly'));
      // (not the inputs of the other lines)
      env.select(RADIOS.find((other) => other !== radio));
      assert.equal(env.context.checkInputs(), true);
      env.select(radio);
      for (const value of ['1', '3', '12', ' 2 ', '02']) {
        env.inputs[id].value = value;
        assert.equal(env.context.checkInputs(), true, id + ' ' + value);
      }
    }
  }
});

test('a loaded time module shows its line and is saved unchanged', () => {
  for (const [period, calrep, wd, radio] of [[15, 2, 0, 'ptmN'], [5, 1, 4, 'ptmS'], [6, 2, 16, 'ptmS'], [0, 1, 0, 'ptmL'], [0, 3, 0, 'ptmL']]) {
    const env = show(period, calrep, wd);
    assert.deepEqual(selected(env), [radio]);
    assert.equal(env.context.checkInputs(), true);
    assert.deepEqual(save(env), { type: 6, period, calrep, wd });
  }
});

test('a time module saved without a selected line shows the last day of each month', () => {
  // (ReGaHss triggers it on that day)
  const env = show(0, 0, 0);
  assert.deepEqual(selected(env), ['ptmL']);
  assert.equal(env.inputs.txtptmL.value, 1);
  assert.equal(env.context.checkInputs(), true);
  // (the repetition 1 is the same: each month)
  assert.deepEqual(save(env), { type: 6, period: 0, calrep: 1, wd: 0 });
});

test('the print view names the last day of the month', () => {
  const start = PROGRAMS_FN.indexOf('elseif( iPrintType == ttCalMonthly )');
  const end = PROGRAMS_FN.indexOf('elseif( iPrintType == ttCalYearly )', start);
  assert.ok(start >= 0 && end > start, 'monthly time modules not found');
  const script = toJs(PROGRAMS_FN.slice(start + 4, end));
  const print = (iPrintPeriod, iPrintRep, iPrintWd = 0) => {
    let written = '';
    vm.runInNewContext(script, {
      iPrintType: 6, ttCalMonthly: 6, iPrintPeriod, iPrintRep, iPrintWd, sPrintNth: 'nth', sPrintDay: 'day', Write: (s) => { written += s; },
    });
    return written;
  };
  assert.equal(print(0, 1), '${lblPrintTmMonthlyLast}\t1');
  assert.equal(print(0, 0), '${lblPrintTmMonthlyLast}\t1');
  assert.equal(print(0, 3), '${lblPrintTmMonthlyLast}\t3');
  assert.equal(print(15, 2), '${lblPrintTmMonthlyDay}\t15\t2');
  assert.equal(print(5, 1, 1), '${lblPrintTmMonthlyWeekday}\tnth\tday\t1');
});

test('the print view names the position of the last weekday', () => {
  assert.ok(PROGRAMS_FN.includes('elseif( iPrintPeriod == 6 ) { sPrintNth = "${timeModuleSelectSerialPatternLast}"; }'));
});

test('the texts are translated', () => {
  for (const lang of ['de', 'en']) {
    const texts = ['translate.lang.js', 'translate.lang.extension.js'].map((file) => read('www', 'webui', 'js', 'lang', lang, file)).join('');
    assert.match(texts, /"timeModuleLblSerialPatternMonthlyLast" : "[^"]+"/, lang);
    assert.match(texts, /"timeModuleSelectSerialPatternLast" : "[^"]+"/, lang);
    assert.match(texts, /"lblPrintTmMonthlyLast" : "[^"]*%1[^"]*"/, lang);
  }
});
