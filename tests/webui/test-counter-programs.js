#!/usr/bin/env node
// Tests for the internal programs which the WebUI (newdevices.htm) and
// hm_autoconf create for a new device (counters of energy, gas, water flow, rain
// and sunshine, displays): ReGaHss resets the comparison and the trigger of a
// condition when its left value is changed, so ConditionType() and
// ConditionType2() have to be set after LeftValType(), LeftVal() and
// ConditionChannel(), otherwise the program is never executed
// (OpenCCU/OpenCCU#4989). The scripts are the ones the functions of the page
// send, run in a model of a single condition with this behaviour. hm_startup
// has to know the names of all counter programs to repair existing ones.
// Run with: node --test tests/webui/test-counter-programs.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const REGA = path.join(__dirname, '..', '..', 'src', 'webui', 'rega');
const read = (...file) => fs.readFileSync(path.join(REGA, ...file), 'latin1').replace(/\r\n/g, '\n');
const PAGE = read('www', 'pages', 'tabs', 'admin', 'views', 'newdevices.htm');
const AUTOCONF = read('bin', 'hm_autoconf');
const STARTUP = read('bin', 'hm_startup');

const CONSTANTS = { DP_VALUE_CHECK_UPDATE: 13 };

// [functions of the page creating a program, parameters after the channel]
const CREATORS = [
  ['CreateSysVarEnergyCounterScript'],
  ['CreateSysVarEnergyCounterScriptIGL', 'POWERMETER_IGL', 'GAS'],
  ['CreateSysVarEnergyCounterScriptIGL', 'POWERMETER_IGL', 'IR'],
  ['CreateSysVarFlowCounterScript'],
  ['CreateSysVarEnergyCounterScriptPSM'],
  ['CreateSysVarEnergyCounterScriptPSMFeedIn'],
  ['CreateSysVarEnergyCounterScriptIEC'],
  ['CreateSysVarEnergyCounterScriptESI'],
  ['CreateSysVarGasCounterScriptESI'],
  ['CreateHmIPSunshineCounterScript'],
  ['CreateHmIPRainCounterScript'],
  ['CreateHmIPSunRainTodayYesterdayScript'],
  ['storeEnergyValuesAtMidnight'],
  ['storeValuesAtMidnight'],
];

// the source of a function of the page: "<name> = function (...) { ... };"
function functionSource(name) {
  const start = PAGE.search(new RegExp(`^${name} = function`, 'm'));
  assert.notEqual(start, -1, `${name} not found`);
  return PAGE.slice(start, PAGE.indexOf('\n};', start) + 3);
}

// the script a function of the page sends to ReGaHss
function scriptOf([name, ...args]) {
  const scripts = [];
  const ids = new Proxy({}, { get: (target, key) => `id_${String(key)}` });
  const context = {
    homematic: { send: (method, params) => scripts.push(params.script) },
    getSysVarCounterIds: () => ids,
    getSysVarEnergyCounterIds: () => ids,
    getSysVarRainSunshineCounterIds: () => ids,
    getSysVarEnergyCounterGasIds: () => ids,
    getSysVarEnergyCounterIECIds: () => ids,
    conInfo: () => {},
  };
  vm.runInNewContext(`${functionSource(name)}\n${name}(...args);`,
    Object.assign(context, { args: [{ id: '1234', address: 'ABC1234567:1', name: 'x' }, ...args] }));
  assert.equal(scripts.length, 1, `${name} sends one script`);
  return scripts[0];
}

// all calls of setters of the single conditions a script creates
function conditionsOf(script) {
  return script.split(/\b(?=(?:var|object) \w+\s*=\s*\w+\.CndAddSingle\(\))/).slice(1).map((part) => {
    const variable = part.match(/^\w+ (\w+)/)[1];
    return [...part.matchAll(new RegExp(`\\b${variable}\\.(\\w+)\\(([^;]*)\\);`, 'g'))].map((call) => [call[1], call[2]]);
  });
}

// the comparison and trigger after the calls, reset as by ReGaHss
function resultOf(calls) {
  const time = calls.some(([name, value]) => name === 'LeftValType' && value === 'ivtCurrentDate');
  let result = [1, 1];
  for (const [name, value] of calls) {
    if (name === 'LeftValType') { result = time ? [3, 13] : [1, 1]; }
    if (name === 'LeftVal') { result = [result[0] === 1 ? 6 : result[0], result[1] === 1 ? 4 : result[1]]; }
    if (name === 'ConditionType') { result[0] = Number(value); }
    if (name === 'ConditionType2') { result[1] = CONSTANTS[value] ?? Number(value); }
  }
  return result;
}

function checkOrder(calls, label) {
  const names = calls.map(([name]) => name);
  const first = names.indexOf('ConditionType');
  for (const setter of ['LeftValType', 'LeftVal', 'ConditionChannel']) {
    assert.ok(names.lastIndexOf(setter) < first, `${label}: ${setter}() is called after ConditionType()`);
  }
  assert.ok(names.indexOf('ConditionType2') > first, `${label}: ConditionType2() is set`);
}

test('the model of a condition resets its comparison like ReGaHss', () => {
  const calls = [['ConditionType', '9'], ['ConditionType2', '13'], ['LeftValType', 'ivtObjectId'], ['LeftVal', 'id']];
  assert.deepEqual(resultOf(calls), [6, 4]);
  assert.throws(() => checkOrder(calls, 'old order'), /LeftValType\(\) is called after/);
});

for (const creator of CREATORS) {
  test(`${creator.join(' ')} creates a condition which can be met`, () => {
    const conditions = conditionsOf(scriptOf(creator));
    assert.equal(conditions.length, 1);
    checkOrder(conditions[0], creator[0]);
    const time = conditions[0].some(([, value]) => value === 'ivtCurrentDate');
    assert.deepEqual(resultOf(conditions[0]), time ? [3, 13] : [9, 13]);
  });
}

test('each function of the page creating a condition is tested', () => {
  const functions = PAGE.split(/^(?=\w+ = function)/m).filter((part) => part.includes('.CndAddSingle('))
    .map((part) => part.match(/^\w+/)[0]);
  assert.deepEqual([...new Set(CREATORS.map(([name]) => name))].sort(), functions.sort());
});

test('hm_autoconf creates conditions which can be met', () => {
  const conditions = conditionsOf(AUTOCONF);
  assert.deepEqual(conditions.map(resultOf), [[9, 13], [3, 13], [9, 13]]);
  conditions.forEach((calls, index) => checkOrder(calls, `condition ${index + 1}`));
});

test('hm_startup repairs the programs of all counters and displays', () => {
  const prefixes = STARTUP.match(/string sPrefixes = "([^"]+)"/)[1].split('\\t');
  const names = CREATORS.map(scriptOf).filter((script) => script.includes('ConditionType(9)'))
    .map((script) => script.match(/program\.Name\('([^']+)'\)/)[1]);
  names.push('Regentagesmenge aktualisieren');
  names.push(...[...AUTOCONF.matchAll(/create_sysvar_to_value_prg \$ch_id \w+ \w+ "([^"]+)"/g)].map((match) => match[1]));
  assert.equal(names.length, 14);
  for (const name of names) {
    assert.ok(prefixes.some((prefix) => name.startsWith(prefix)), `${name} is repaired`);
  }
  for (const prefix of prefixes) {
    assert.ok(names.some((name) => name.startsWith(prefix)), `${prefix} is the name of a program`);
  }
  assert.match(STARTUP, /^fix_counter_programs$/m);
});
