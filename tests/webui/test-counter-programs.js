#!/usr/bin/env node
// Tests for the internal programs which the WebUI (newdevices.htm) and
// hm_autoconf create for a new device (counters of energy, gas, water flow, rain
// and sunshine, displays): ReGaHss resets the comparison and the trigger of a
// condition when its left value is changed, so ConditionType() and
// ConditionType2() have to be set after LeftValType(), LeftVal() and
// ConditionChannel(), otherwise the program is never executed
// (OpenCCU/OpenCCU#4989). The scripts are the ones the functions of the page
// send, run in a model of a single condition with this behaviour. The ReGa
// script of hm_startup which repairs existing programs is run as JavaScript with
// a model of the programs, its Tcl part with tclsh.
// Run with: node --test tests/webui/test-counter-programs.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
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
  ['CreateSysVarEnergyCounterScriptIGL', 'POWERMETER_IGL', 'CURRENT'],
  ['CreateSysVarEnergyCounterScriptIGL', 'POWERMETER_IGL', 'GAS'],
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

// the channel of the counters and the IDs of the system variables of the messages
const CHANNEL = { ID: () => 1234, Address: () => 'ABC1234567:1' };
const IDS = { ID_GW_SYSALARM: 40, ID_GW_SYSSERVICE: 41, ID_PROGRAMS: 100 };
const NO_CHANNEL = 65535;

// a data point as an object of ReGaHss
function dataPoint(id, type, channel = CHANNEL.ID()) {
  return { ID: () => id, HssType: () => type, Channel: () => channel };
}

const ENERGY_COUNTER = dataPoint(2000, 'ENERGY_COUNTER');
const RAIN_COUNTER = dataPoint(2001, 'RAIN_COUNTER');
const OTHER_CHANNEL = dataPoint(2002, 'ENERGY_COUNTER', 1235);
const SERVICE_MESSAGES = dataPoint(IDS.ID_GW_SYSSERVICE, '', NO_CHANNEL);
const ALARM_MESSAGES = dataPoint(IDS.ID_GW_SYSALARM, '', NO_CHANNEL);

// a program with a condition as ReGaHss saved it (unless changed by values)
function program(name, values = {}) {
  return { name, internal: true, types: [6, 4], right: [0, 0], left: ENERGY_COUNTER, channel: CHANNEL.ID(), ...values };
}

// the names of the programs all creators give them, with their data point
function createdPrograms() {
  const programs = CREATORS.map(scriptOf).filter((script) => script.includes('ConditionType(9)'))
    .map((script, index) => program(script.match(/program\.Name\('([^']+)'\)/)[1], {
      left: dataPoint(3000 + index, script.match(/var paramId = channel\.DPByControl\('\w+\.(\w+)'\)/)[1]),
    }));
  programs.push(program('Regentagesmenge aktualisieren', { left: RAIN_COUNTER }));
  for (const [, id, name] of AUTOCONF.matchAll(/create_sysvar_to_value_prg \$ch_id \w+ (\w+) "([^"]+)"/g)) {
    programs.push(program(name, { left: dataPoint(IDS[id], '', NO_CHANNEL), channel: NO_CHANNEL }));
  }
  return programs;
}

// runs the ReGa script of fix_counter_programs, returns the names it reports
function repair(programs) {
  const start = STARTUP.indexOf('proc fix_counter_programs');
  const body = STARTUP.slice(STARTUP.indexOf('rega_script {', start) + 13, STARTUP.indexOf('\n  }]', start));
  const code = body.replace(/^\s*!.*$/gm, '')
    .replace(/foreach\((\w+), (.+)\) \{$/gm, 'for ($1 of list($2)) {')
    .replace(/\b(?:string|object|boolean) (\w+)/g, 'var $1')
    .replace(/ # /g, ' + ');
  const accessor = (target, key, index) => (value) => {
    if (value !== undefined) { target[key][index] = value; }
    return target[key][index];
  };
  const objects = Object.fromEntries(programs.map((entry, index) => [500 + index, {
    Internal: () => entry.internal,
    Name: () => entry.name,
    Rule: () => ({ RuleCondition: () => (entry.empty ? null : { CndSingleCondition: () => ({
      ConditionType: accessor(entry, 'types', 0),
      ConditionType2: accessor(entry, 'types', 1),
      RightVal1: accessor(entry, 'right', 0),
      RightVal2: accessor(entry, 'right', 1),
      LeftVal: () => entry.left?.ID() ?? NO_CHANNEL,
      ConditionChannel: () => entry.channel,
    }) }) }),
  }]));
  objects[IDS.ID_PROGRAMS] = { EnumIDs: () => programs.map((entry, index) => String(500 + index)).join('\t') };
  objects[CHANNEL.ID()] = CHANNEL;
  for (const { left } of programs) { if (left) { objects[left.ID()] = left; } }
  const context = { ...IDS, dom: { GetObject: (id) => objects[id] ?? null }, list: (text) => text.split('\t') };
  vm.createContext(context);
  vm.runInContext(`String.prototype.ToInteger = function () { return parseInt(this, 10) || 0; };
    String.prototype.StrValueByIndex = function (separator, index) { return this.split(separator)[index] || ''; };
    ${code}`, context);
  return context.repaired.split('\t').filter(Boolean);
}

test('hm_startup repairs the programs of all counters and displays', () => {
  const programs = createdPrograms();
  assert.equal(programs.length, 14);
  // of a second display and rain sensor: ReGaHss adds a number to a used name
  programs.push(program('Servicemeldungen anzeigen 1', { left: SERVICE_MESSAGES, channel: NO_CHANNEL }));
  programs.push(program('Regentagesmenge aktualisieren 2', { left: RAIN_COUNTER }));
  assert.deepEqual(repair(programs), programs.map(({ name }) => name));
  for (const { name, types } of programs) { assert.deepEqual(types, [9, 13], name); }
  assert.deepEqual(repair(programs), [], 'nothing is left to repair at the next start');
});

test('hm_startup keeps all other programs', () => {
  const name = 'prgEnergyCounter_1234_ABC1234567:1';
  const programs = [
    program(name, { types: [9, 13] }),
    program(name, { types: [9, 4] }),
    program(name, { types: [6, 13] }),
    program(name, { right: [0, 5] }),
    program(name, { right: [5, 0] }),
    program(name, { internal: false }),
    program(name, { empty: true }),
    program(name, { channel: NO_CHANNEL }),
    program(name, { left: null }),
    program(name, { left: OTHER_CHANNEL }),
    program(name, { left: ALARM_MESSAGES }),
    program(`${name} copy`),
    program('prgEnergyCounter_of_the_user'),
    program('prgEnergyCounter_99_ABC1234567:1'),
    program('Servicemeldungen anzeigen'),
    program('Alarmmeldungen anzeigen', { left: SERVICE_MESSAGES }),
    program('Servicemeldungen anzeigen und mehr', { left: SERVICE_MESSAGES }),
    program('Regentagesmenge aktualisieren'),
    program('program of an add-on'),
  ];
  const before = programs.map((entry) => ({ ...entry, types: [...entry.types], right: [...entry.right] }));
  assert.deepEqual(repair(programs), []);
  assert.deepEqual(programs, before);
});

// runs fix_counter_programs and the steps after it with a rega_script stand-in
function runTcl(regaScript) {
  const proc = STARTUP.match(/^proc fix_counter_programs[^]*?^\}$/m)[0];
  const steps = STARTUP.slice(STARTUP.indexOf('\nfix_alarmDPs\n') + 14);
  const result = childProcess.spawnSync('tclsh', [], {
    encoding: 'latin1',
    input: `proc rega_script {script} { ${regaScript} }
proc exec {args} { puts [join $args { }] }
proc fixFalmotActive {} { puts "next step" }
${proc}
${steps}
exit 0
`,
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split('\n');
}

const NO_TCLSH = childProcess.spawnSync('tclsh', [], { input: 'exit 0\n' }).error ? 'tclsh is not installed' : false;

test('hm_startup logs the repaired programs', { skip: NO_TCLSH }, () => {
  const log = "logger -t hm_startup -p user.notice repaired the condition of the internal program";
  assert.deepEqual(runTcl('return [list repaired "prgA_1\\tServicemeldungen anzeigen\\t"]'),
    [`${log} 'prgA_1'`, `${log} 'Servicemeldungen anzeigen'`, 'next step']);
  assert.deepEqual(runTcl('return [list repaired ""]'), ['next step']);
});

test('hm_startup continues if the repair fails', { skip: NO_TCLSH }, () => {
  for (const failure of ['error "no answer"', 'return [list STDOUT ""]']) {
    const output = runTcl(failure);
    assert.equal(output.length, 2);
    assert.match(output[0], /^logger -t hm_startup -p user\.err repair of the internal programs failed: ./);
    assert.equal(output[1], 'next step');
  }
});
