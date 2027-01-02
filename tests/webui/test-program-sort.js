#!/usr/bin/env node
// Tests for the sorting of the program logic in the program editor
// (src/webui/www_source/ise/js/iseProgramSort.js): the requests it sends to
// esp/programs.fn, how it handles their answers, the blocking of the saving
// after an unconfirmed sorting and the calls of the editor page
// (pages/tabs/admin/views/programs.htm, esp/rule.inc).
// The file is run in a small stub of the browser and of the editor page.
// Run with: node --test tests/webui/test-program-sort.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE = path.join(WEBUI, 'www_source', 'ise', 'js', 'iseProgramSort.js');
const CODE = fs.readFileSync(SOURCE, 'latin1');
const EDITOR_PAGE = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'pages', 'tabs', 'admin',
  'views', 'programs.htm'), 'latin1');
const RULE_INC = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'esp', 'rule.inc'), 'latin1');

// Loads iseProgramSort.js into a stub window. Timers are collected and run
// by hand (runTimers), requests are answered by hand (answer).
function load() {
  const requests = [];
  const reloads = [];
  const timers = [];
  const alerts = [];
  const dialogs = [];
  const removed = [];
  const responders = [];
  let pageReloads = 0;
  const elements = {
    prgrulecontent: { children: [] },
    RuleSortToolbar: { appendChild() {} },
    RuleSortStatus: { textContent: '', className: '', title: '' },
  };
  const document = {
    body: { classList: { add() {}, remove() {} }, appendChild() {} },
    documentElement: {},
    activeElement: null,
    addEventListener() {},
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({
      className: '', setAttribute() {}, addEventListener() {}, appendChild() {},
      classList: { add() {}, remove() {}, contains: () => false },
    }),
  };
  function Observer() {}
  Observer.prototype.observe = function () {};
  Observer.prototype.disconnect = function () {};
  function YesNoDialog(title, text, callback) { dialogs.push({ title, text, callback }); }
  YesNoDialog.RESULT_NO = 0;
  YesNoDialog.RESULT_YES = 1;
  const window = {
    document,
    SessionId: '@test@',
    MutationObserver: Observer,
    ResizeObserver: Observer,
    YesNoDialog,
    // (an unknown key is returned as it is, like translateKey() does)
    translateKey: (key) => (/^ruleSortErr_(stale|invalid|mixed)$/.test(key) ? '<' + key + '>' : key),
    alert: (text) => alerts.push(text),
    reloadPage: () => { pageReloads++; },
    ReGa: { encode: (pb) => pb },
    Ajax: {
      Request: function (url, opts) { requests.push({ url, opts }); },
      // Prototype counts a request as ended only when its onComplete handler does not throw
      activeRequestCount: 0,
      Responders: { register: (responder) => { responders.push(responder); } },
    },
    ReloadRule: (rid, onReloaded) => reloads.push({ rid: String(rid), onReloaded }),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) { timers[id - 1].fn = null; } },
  };
  const context = { window };
  vm.createContext(context);
  vm.runInContext(CODE, context);
  const sort = window.iseProgramSort;
  return {
    window, sort, state: sort.state, requests, reloads, alerts, dialogs, removed, elements,
    pageReloads: () => pageReloads,
    // a request of the WebUI starts and ends, as Prototype reports it to its responders
    webuiRequest: (event, request) => responders.forEach((responder) => responder[event] && responder[event](request)),
    status: () => elements.RuleSortStatus.textContent,
    // runs the pending timers up to the given delay (the scans of the editor)
    runTimers(maxMs = 100) {
      for (let i = 0; i < timers.length; i++) {
        const timer = timers[i];
        if (timer.fn && timer.ms <= maxMs) { const fn = timer.fn; timer.fn = null; fn(); }
      }
    },
    // answers the request number index (default: the last one)
    answer(text, status = 200, index = requests.length - 1) {
      requests[index].opts.onComplete({ status, responseText: text });
    },
    // ends the reads of the rules started by ReloadRule()
    finishReloads(status = 200) {
      reloads.splice(0).forEach((reload) => reload.onReloaded({ status }));
    },
    addRuleElement(rid) {
      elements['rule' + rid] = {
        parentNode: { removeChild: () => { removed.push(String(rid)); delete elements['rule' + rid]; } },
      };
    },
  };
}

// the value of a variable in the script a request sends
function sent(request, name) {
  const match = new RegExp('string ' + name + ' = "([^"]*)";').exec(request.opts.postBody);
  return match ? match[1] : undefined;
}

const items = (...ids) => ids.map((id) => ({ id: String(id), el: {} }));
const activities = (rid, did, ...ids) => ({ type: 'acts', key: 'acts' + did, rid: String(rid), did: String(did), items: items(...ids) });
const conditions = (rid, cid, ...ids) => ({ type: 'conds', key: 'conds' + cid, rid: String(rid), cid: String(cid), items: items(...ids) });

// the editor page is loaded (again): its status line is new, it calls open()
function openPage(env, copyId) {
  env.elements.RuleSortStatus.textContent = '';
  env.sort.open(copyId);
  env.runTimers();
}

function opened(copyId = 100) {
  const env = load();
  openPage(env, copyId);
  return env;
}

// The stub container has no rules to read, so the model stands for what the page shows.
function showRules(env, rules) {
  env.elements.prgrulecontent.children = null;
  env.state.model = { rules, containers: [] };
}

test('movePerm() returns the old positions in the new order', () => {
  const { sort } = load();
  assert.deepEqual(Array.from(sort.movePerm(3, 0, 3)), [1, 2, 0]);
  assert.deepEqual(Array.from(sort.movePerm(3, 2, 0)), [2, 0, 1]);
  assert.deepEqual(Array.from(sort.movePerm(4, 1, 3)), [0, 2, 1, 3]);
  assert.deepEqual(Array.from(sort.movePerm(3, 1, 1)), [0, 1, 2]);
  assert.deepEqual(Array.from(sort.movePerm(3, 1, 2)), [0, 1, 2]);
});

test('sorting activities sends DnDReorder and reloads the rule', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22, 23), [2, 0, 1]);
  assert.equal(env.requests.length, 1);
  const request = env.requests[0];
  assert.match(request.url, /^\/esp\/programs\.htm\?sid=@test@$/);
  assert.equal(sent(request, 'action'), 'DnDReorder');
  assert.equal(sent(request, 'kind'), 'acts');
  assert.equal(sent(request, 'rid'), '11');
  assert.equal(sent(request, 'owner'), '12');
  assert.equal(sent(request, 'expected'), '21,22,23');
  assert.equal(sent(request, 'perm'), '2,0,1');
  // saving waits for the answer and for the reload of the rule
  assert.equal(env.sort.beforeSave(), false);
  env.answer('OK');
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['11']);
  assert.equal(env.sort.beforeSave(), false);
  env.finishReloads();
  env.runTimers();
  assert.equal(env.state.sortChanged, true);
  assert.equal(env.status(), 'ruleSortNotice');
  assert.equal(env.sort.beforeSave(), true);
});

test('sorting conditions and condition groups names their list owner', () => {
  const env = opened();
  env.sort.request(conditions(11, 13, 31, 32), [1, 0]);
  assert.equal(sent(env.requests[0], 'kind'), 'conds');
  assert.equal(sent(env.requests[0], 'owner'), '13');
  env.answer('OK');
  env.finishReloads();
  env.runTimers();
  env.sort.request({ type: 'groups', key: 'groups11', rid: '11', items: items(13, 14) }, [1, 0]);
  assert.equal(sent(env.requests[1], 'kind'), 'groups');
  assert.equal(sent(env.requests[1], 'owner'), '11');
  assert.equal(sent(env.requests[1], 'expected'), '13,14');
});

test('sorting branches sends DnDReorderBranches and reloads the moved branches only', () => {
  const env = opened();
  env.state.model = { rules: [
    { rid: '1', bor: true, groups: [{ cid: '11', singles: [{ id: '111' }, { id: '112' }] }, { cid: '12', singles: [{ id: '121' }] }], acts: [{ id: '15' }] },
    { rid: '2', bor: false, groups: [{ cid: '21', singles: [] }], acts: [{ id: '25' }, { id: '26' }] },
    { rid: '3', bor: false, groups: [], acts: [] },
    { rid: '4', bor: true, groups: [], acts: [{ id: '45' }] }], containers: [] };
  env.sort.request({ type: 'branches', key: 'branches', rids: ['1', '2', '3'], items: items(1, 2, 3) }, [1, 0, 2]);
  assert.equal(sent(env.requests[0], 'action'), 'DnDReorderBranches');
  assert.equal(sent(env.requests[0], 'rids'), '1,2,3');
  assert.equal(sent(env.requests[0], 'perm'), '1,0,2');
  // the contents of the branches as shown (groups with their conditions, activities, restart flag):
  // the CCU refuses the request when it holds others
  assert.equal(sent(env.requests[0], 'shown'), 'g11c111c112,12c121a15b1g21a25,26b0gab0');
  env.answer('OK');
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['1', '2']);
});

test('a request refused as outdated loads the editor page again and says why', () => {
  const env = opened(100);
  // any shown branch may differ from what the CCU holds, also one the request does not name
  env.sort.request({ type: 'branches', key: 'branches', rids: ['1', '2', '3'], items: items(1, 2, 3) }, [1, 0, 2]);
  env.answer('ERR|stale');
  assert.equal(env.pageReloads(), 1);
  assert.deepEqual(env.reloads, [], 'no single rules are read');
  assert.equal(env.state.poisoned, false);
  openPage(env, 100);
  assert.equal(env.status(), 'ruleSortNotMoved<ruleSortErr_stale>');
  // the rules are loaded one after the other: the warning about a branch without condition that comes
  // up meanwhile does not take the place of the reason
  showRules(env, [{ rid: '1', kind: 'if', conditional: true, groups: [] }, { rid: '2', kind: 'elseif', conditional: true, groups: [] }]);
  env.elements.prgrulecontent.children = [];
  env.state.noCondWarn = true;
  env.sort.scan();
  assert.equal(env.status(), 'ruleSortNotMoved<ruleSortErr_stale>');
  // it stays until the next request
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  assert.equal(env.status(), 'ruleSortSaving');
  env.answer('OK');
  env.finishReloads();
  env.runTimers();
  assert.equal(env.status(), 'ruleSortNotice');
});

test('a refused sorting (ERR) changes nothing and does not block saving', () => {
  const env = opened();
  env.sort.request(conditions(11, 13, 31, 32), [1, 0]);
  env.answer('ERR|mixed');
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['11']);
  env.finishReloads();
  env.runTimers();
  assert.equal(env.pageReloads(), 0);
  assert.equal(env.state.sortChanged, false);
  assert.equal(env.state.poisoned, false);
  assert.equal(env.status(), 'ruleSortNotMoved<ruleSortErr_mixed>');
  assert.equal(env.sort.beforeSave(), true);
});

test('the program is saved when the changed fields are saved', () => {
  const env = opened(100);
  const saved = [];
  const field = {};
  // nothing open: at once
  assert.equal(env.sort.beforeSave(), true);
  env.sort.whenFieldsSaved(() => saved.push('first'));
  assert.deepEqual(saved, ['first']);
  // a field is being saved
  openPage(env, 101);
  env.webuiRequest('onCreate', field);
  assert.equal(env.sort.beforeSave(), true);
  env.sort.whenFieldsSaved(() => { saved.push('second'); });
  assert.equal(env.sort.beforeSave(), false, 'a second click does not save twice');
  env.webuiRequest('onComplete', field);
  assert.deepEqual(saved, ['first']);
  env.runTimers();
  assert.deepEqual(saved, ['first', 'second']);
});

test('the program is not saved while a field is still being saved after the longest wait', () => {
  const env = opened(100);
  const field = {};
  env.webuiRequest('onCreate', field);
  assert.equal(env.sort.beforeSave(), true);
  env.sort.whenFieldsSaved(() => assert.fail('saved'));
  env.runTimers();
  assert.equal(env.status(), 'ruleSortFieldPending');
  // the editor can be used again and the next click saves
  env.webuiRequest('onComplete', field);
  assert.equal(env.state.saveLocked, false);
  assert.equal(env.sort.beforeSave(), true);
  let saved = 0;
  env.sort.whenFieldsSaved(() => saved++);
  assert.equal(saved, 1);
});

test('the program is not saved any more when the editor was left meanwhile', () => {
  const env = opened(100);
  const field = {};
  env.webuiRequest('onCreate', field);
  assert.equal(env.sort.beforeSave(), true);
  env.sort.whenFieldsSaved(() => assert.fail('saved'));
  env.sort.close();
  env.webuiRequest('onComplete', field);
  env.runTimers();
});

test('a saving refused by the CCU unlocks sorting again', () => {
  const env = opened(100);
  assert.equal(env.sort.beforeSave(), true);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  assert.equal(env.requests.length, 0, 'locked while the saving runs');
  env.sort.saveAborted();
  assert.equal(env.state.saveLocked, false);
  assert.equal(env.state.copyEnded, false);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  assert.equal(env.requests.length, 1);
});

test('an unconfirmed sorting (POSTFAIL) blocks sorting and saving', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('POSTFAIL|unconfirmed');
  env.finishReloads();
  env.runTimers();
  assert.deepEqual(env.alerts, ['ruleSortPostfailAlert']);
  assert.equal(env.sort.beforeSave(), false);
  assert.equal(env.status(), 'ruleSortSaveBlockedUnconfirmed');
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  assert.equal(env.requests.length, 1, 'no further sorting is sent');
});

test('the block of an unconfirmed sorting belongs to the editor copy', () => {
  const env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('POSTFAIL|unconfirmed');
  // the editor page is loaded again for the same copy, e.g. by reloadPage()
  openPage(env, 100);
  assert.equal(env.status(), 'ruleSortPostfailStatus');
  assert.equal(env.sort.beforeSave(), false);
  assert.equal(env.status(), 'ruleSortSaveBlockedUnconfirmed');
  // "Back" discards the copy; ReGaHss may give its ID to the next copy
  env.sort.close();
  openPage(env, 100);
  assert.equal(env.status(), '');
  assert.equal(env.sort.beforeSave(), true);

  const other = opened(100);
  other.sort.request(activities(11, 12, 21, 22), [1, 0]);
  other.answer('POSTFAIL|unconfirmed');
  openPage(other, 101);
  assert.equal(other.sort.beforeSave(), true);
});

test('the notice about a sorting ends with the saving of the copy', () => {
  const env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('OK');
  env.finishReloads();
  env.runTimers();
  openPage(env, 100);
  assert.equal(env.status(), 'ruleSortNotice', 'kept when the page of the same copy is reloaded');
  assert.equal(env.sort.beforeSave(), true);
  openPage(env, 100);
  assert.equal(env.state.sortChanged, false);
  assert.equal(env.status(), '');
});

test('saving locks the sorting until the editor page is left', () => {
  const env = opened();
  assert.equal(env.sort.beforeSave(), true);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.sort.requestMove(activities(11, 12, 21, 22), 0, activities(14, 15, 41), 0);
  env.sort.elseIfToElse(11, { selectedIndex: 0 });
  assert.equal(env.requests.length, 0);
});

test('an answer that is no answer of the CCU leaves the copy unconfirmed', () => {
  for (const [text, status] of [['', 200], ['<html>error</html>', 200], ['OK', 500]]) {
    const env = opened();
    env.sort.request(activities(11, 12, 21, 22), [1, 0]);
    env.answer(text, status);
    assert.equal(env.state.poisoned, true, JSON.stringify([text, status]));
    assert.equal(env.sort.beforeSave(), false);
  }
});

test('a sort request without answer in time leaves the copy unconfirmed', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.runTimers(60000);
  assert.equal(env.state.poisoned, true);
  // the late answer is ignored
  env.answer('OK');
  assert.equal(env.state.sortChanged, false);
  assert.equal(env.sort.beforeSave(), false);
});

test('values that are no IDs or positions are not sent', () => {
  const env = opened();
  env.sort.request(activities(11, 12, '21"; dom.DeleteObject(1); "', 22), [1, 0]);
  assert.equal(env.requests.length, 0);
  assert.equal(env.state.poisoned, false);
});

test('a failed reload of a rule keeps saving blocked and offers to read again', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('OK');
  env.finishReloads(500);
  env.runTimers();
  assert.equal(env.status(), 'ruleSortReloadFailed');
  assert.equal(env.sort.beforeSave(), false);
  // the retry reads the rule again without sorting again
  env.state.retry();
  assert.equal(env.requests.length, 1);
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['11']);
  env.finishReloads();
  env.runTimers();
  assert.equal(env.sort.beforeSave(), true);
});

test('a late failure of an earlier read does not block after a successful retry', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('OK');
  const first = env.reloads.splice(0);
  // the read takes too long, the user reads again
  env.runTimers(15000);
  assert.equal(env.status(), 'ruleSortReloadFailed');
  env.state.retry();
  // the first read fails late, the retry succeeds
  first.forEach((reload) => reload.onReloaded({ status: 500 }));
  env.finishReloads();
  env.runTimers();
  assert.equal(env.sort.beforeSave(), true);
});

test('a sorting still open when the editor page is loaded again keeps saving blocked', () => {
  // unconfirmed
  let env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  openPage(env, 100);
  assert.equal(env.sort.beforeSave(), false);
  assert.equal(env.status(), 'ruleSortSaveBlockedBusy');
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  assert.equal(env.requests.length, 1, 'no further sorting meanwhile');
  env.answer('POSTFAIL|unconfirmed', 200, 0);
  assert.equal(env.state.poisoned, true);
  assert.equal(env.sort.beforeSave(), false);
  assert.equal(env.status(), 'ruleSortSaveBlockedUnconfirmed');

  // confirmed: the page may show the old order and is loaded once more
  env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  openPage(env, 100);
  env.answer('OK', 200, 0);
  assert.equal(env.pageReloads(), 1);
  assert.equal(env.state.sortChanged, true);
  openPage(env, 100);
  assert.equal(env.sort.beforeSave(), true);

  // refused: nothing changed
  env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  openPage(env, 100);
  env.answer('ERR|stale', 200, 0);
  assert.equal(env.pageReloads(), 0);
  assert.equal(env.sort.beforeSave(), true);

  // no answer at all
  env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  openPage(env, 100);
  env.runTimers(60000);
  assert.equal(env.state.poisoned, true);

  // the answer for a discarded copy is dropped
  env = opened(100);
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.sort.close();
  openPage(env, 100);
  env.answer('POSTFAIL|unconfirmed', 200, 0);
  assert.equal(env.state.poisoned, false);
  assert.equal(env.sort.beforeSave(), true);
});

test('a failed read of one rule is not lifted by the success of another rule', () => {
  for (const order of [[500, 200], [200, 500]]) {
    const env = opened();
    env.sort.requestMove(activities(11, 12, 21, 22), 0, activities(14, 15, 41), 0);
    env.answer('OK');
    const reads = env.reloads.splice(0);
    assert.deepEqual(reads.map((reload) => reload.rid), ['11', '14']);
    reads.forEach((reload, index) => reload.onReloaded({ status: order[index] }));
    env.runTimers();
    assert.equal(env.status(), 'ruleSortReloadFailed', String(order));
    assert.equal(env.sort.beforeSave(), false, String(order));
  }
});

test('a read that never ends does not hold back a successful retry', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('OK');
  env.reloads.splice(0);
  env.runTimers(15000);
  assert.equal(env.status(), 'ruleSortReloadFailed');
  env.state.retry();
  env.finishReloads();
  env.runTimers();
  assert.equal(env.requests.length, 1, 'the sorting is not sent again');
  assert.equal(env.sort.beforeSave(), true);
});

test('reads that end well after the wait ran out lift the failure', () => {
  const env = opened();
  env.sort.request(activities(11, 12, 21, 22), [1, 0]);
  env.answer('OK');
  env.runTimers(15000);
  assert.equal(env.status(), 'ruleSortReloadFailed');
  assert.equal(env.sort.beforeSave(), false);
  env.finishReloads();
  env.runTimers();
  assert.equal(env.sort.beforeSave(), true);
});

test('moving an entry sends DnDMove with both lists', () => {
  const env = opened();
  env.sort.requestMove(conditions(11, 13, 31, 32), 1, conditions(14, 16, 61), 1);
  const request = env.requests[0];
  assert.equal(sent(request, 'action'), 'DnDMove');
  assert.equal(sent(request, 'kind'), 'conds');
  assert.equal(sent(request, 'rid'), '11');
  assert.equal(sent(request, 'owner'), '13');
  assert.equal(sent(request, 'trid'), '14');
  assert.equal(sent(request, 'towner'), '16');
  assert.equal(sent(request, 'item'), '32');
  assert.equal(sent(request, 'pos'), '1');
  assert.equal(sent(request, 'expected'), '31,32');
  assert.equal(sent(request, 'texpected'), '61');
  // the two rules as shown; a rule the page does not show gives a text the CCU never builds
  assert.equal(sent(request, 'shown'), 'gab');
  assert.equal(sent(request, 'tshown'), 'gab');
  env.answer('OK');
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['11', '14']);
});

test('moving an entry sends the contents of the rule it leaves and of the rule it enters', () => {
  const env = opened();
  showRules(env, [
    { rid: '11', bor: true, groups: [{ cid: '13', singles: [{ id: '31' }] }], acts: [{ id: '21' }, { id: '22' }] },
    { rid: '14', bor: false, groups: [{ cid: '16', singles: [{ id: '61' }, { id: '62' }] }], acts: [] }]);
  env.sort.requestMove(activities(11, 12, 21, 22), 0, activities(14, 15), 0);
  assert.equal(sent(env.requests[0], 'texpected'), '');
  assert.equal(sent(env.requests[0], 'shown'), 'g13c31a21,22b1');
  // an empty THEN area looks the same whatever conditions its branch has: they are part of the request
  assert.equal(sent(env.requests[0], 'tshown'), 'g16c61c62ab0');
});

test('a removed ELSE branch is dropped from the page and its parent rule reloaded', () => {
  const env = opened();
  env.addRuleElement(14);
  env.sort.requestMove(activities(14, 15, 51), 0, activities(11, 12, 21), 0);
  env.answer('OK|removed|14|13');
  assert.deepEqual(env.removed, ['14']);
  assert.deepEqual(env.reloads.map((reload) => reload.rid), ['11', '13']);
  assert.equal(env.state.poisoned, false);
});

test('a new ELSE branch reloads the editor page', () => {
  const env = opened();
  env.sort.requestMove(activities(11, 12, 21, 22), 0, { type: 'acts', key: 'newelse11', rid: '11', did: '0', items: [] }, 0);
  assert.equal(sent(env.requests[0], 'towner'), '0');
  assert.equal(sent(env.requests[0], 'texpected'), '');
  env.answer('OK|reload');
  assert.equal(env.pageReloads(), 1);
  // the notice about the unsaved sorting is shown after the reload
  openPage(env, 100);
  assert.equal(env.status(), 'ruleSortNotice');
});

test('an unknown OK answer of DnDMove leaves the copy unconfirmed', () => {
  const env = opened();
  env.sort.requestMove(activities(14, 15, 51), 0, activities(11, 12, 21), 0);
  env.answer('OK|removed|99|13');
  assert.equal(env.state.poisoned, true);
});

test('"Else..." of an ELSE IF branch sends ElseIfToElse, never DeleteSubRule', () => {
  const env = opened();
  const select = { selectedIndex: 0 };
  env.sort.elseIfToElse(11, select);
  assert.equal(env.requests.length, 1);
  assert.equal(sent(env.requests[0], 'action'), 'ElseIfToElse');
  assert.equal(sent(env.requests[0], 'rid'), '11');
  env.answer('OK');
  assert.equal(env.pageReloads(), 1);
  assert.equal(env.state.sortChanged, true);
});

test('a refused "Else..." puts the selection back', () => {
  const env = opened();
  const select = { selectedIndex: 0 };
  env.sort.elseIfToElse(11, select);
  env.answer('ERR|invalid');
  assert.equal(select.selectedIndex, 1);
  assert.equal(env.pageReloads(), 0);
  assert.equal(env.status(), 'ruleSortNotMoved<ruleSortErr_invalid>');
});

test('"Else..." asks before the conditions of the branch are lost', () => {
  const env = opened();
  showRules(env, [{ rid: '11', bor: true, groups: [{ cid: '12', singles: [] }], acts: [] },
    { rid: '14', bor: true, groups: [{ cid: '15', singles: [{ id: '151' }] }, { cid: '16', singles: [] }], acts: [{ id: '18' }] }]);
  const select = { selectedIndex: 0 };
  env.sort.elseIfToElse(11, select);
  assert.equal(env.requests.length, 0);
  assert.equal(env.dialogs.length, 1);
  assert.equal(env.dialogs[0].text, 'ruleSortConfirmElse');
  env.dialogs[0].callback(0);
  assert.equal(env.requests.length, 0);
  assert.equal(select.selectedIndex, 1);
  // answered with "Yes": the request names the branch that was asked about
  select.selectedIndex = 0;
  env.sort.elseIfToElse(11, select);
  env.dialogs[1].callback(1);
  assert.equal(env.dialogs.length, 2, 'not asked twice');
  assert.equal(sent(env.requests[0], 'action'), 'ElseIfToElse');
  assert.equal(sent(env.requests[0], 'rid'), '11');
  assert.equal(sent(env.requests[0], 'shown'), 'g15c151,16a18b1');
});

test('"Else..." of a branch without conditions is not asked about', () => {
  const env = opened();
  showRules(env, [{ rid: '11', bor: true, groups: [{ cid: '12', singles: [] }], acts: [] }, { rid: '14', bor: false, groups: [], acts: [{ id: '18' }] }]);
  env.sort.elseIfToElse(11, { selectedIndex: 0 });
  assert.equal(env.dialogs.length, 0);
  assert.equal(sent(env.requests[0], 'shown'), 'ga18b0');
});

test('"Else..." reads the branch when the editor is idle, not when it is selected', () => {
  const env = opened();
  // a condition is being added to the branch: its request is open and the page does not show it yet
  showRules(env, [{ rid: '11', groups: [{ cid: '12' }], acts: [] }, { rid: '14', groups: [], acts: [] }]);
  const adding = {};
  env.webuiRequest('onCreate', adding);
  env.sort.elseIfToElse(11, { selectedIndex: 0 });
  assert.equal(env.dialogs.length, 0);
  assert.equal(env.requests.length, 0);
  showRules(env, [{ rid: '11', groups: [{ cid: '12' }], acts: [] }, { rid: '14', groups: [{ cid: '19' }], acts: [] }]);
  env.webuiRequest('onComplete', adding);
  // the pending poll of the idle check runs now
  env.runTimers();
  assert.equal(env.requests.length, 0, 'nothing sent without the confirmation');
  assert.equal(env.dialogs.length, 1);
});

test('a request waits until the open requests of the WebUI have ended', () => {
  const env = opened();
  const fieldSave = {};
  env.webuiRequest('onCreate', fieldSave);
  env.sort.elseIfToElse(11, { selectedIndex: 0 });
  assert.equal(env.requests.length, 0, 'not sent while the field is saved');
  env.webuiRequest('onComplete', fieldSave);
  env.runTimers();
  assert.equal(sent(env.requests[0], 'action'), 'ElseIfToElse');
});

test('a request whose handler threw does not hold the sorting back for good', () => {
  const env = opened();
  // Prototype does not count such a request down and reports the exception instead
  env.window.Ajax.activeRequestCount = 1;
  const broken = {};
  env.webuiRequest('onCreate', broken);
  env.webuiRequest('onException', broken);
  env.sort.elseIfToElse(11, { selectedIndex: 0 });
  env.runTimers();
  assert.equal(sent(env.requests[0], 'action'), 'ElseIfToElse');
});

test('the editor page calls the sorting where it loads, saves and discards the program', () => {
  assert.match(EDITOR_PAGE, /iseProgramSort\.open\(<% Write\(oPrg\.ID\(\)\); %>\);/);
  const body = (name) => {
    const start = EDITOR_PAGE.indexOf(name + ' = function');
    assert.notEqual(start, -1, name);
    return EDITOR_PAGE.slice(start, EDITOR_PAGE.indexOf('};', start));
  };
  for (const name of ['SaveProgramEdit', 'CopyToNewProgram']) {
    const code = body(name);
    assert.ok(code.indexOf('if( !iseProgramSort.beforeSave() ) { return; }') > 0, name);
    assert.ok(code.indexOf('iseProgramSort.beforeSave()') < code.indexOf('setTimeout'), name);
  }
  assert.match(body('CancelProgramEdit'), /iseProgramSort\.close\(\);/);
  // "Else..." must not delete the following branches
  const change = body('DeleteSubRuleSelectChange');
  assert.match(change, /iseProgramSort\.elseIfToElse\(rid, select\);/);
  assert.doesNotMatch(change, /^\s*isePrograms\.DeleteSubRule/m);
  const reload = body('ReloadRule');
  assert.match(reload, /onReloaded\(t\)/);
  // only the answer of the last read of a rule is shown (no Ajax.Updater, which would show every answer)
  assert.match(reload, /read === reloadRuleLast\[rid\]/);
  assert.doesNotMatch(reload, /Ajax\.Updater/);
});

test('the rules are rendered with the markup the sorting reads', () => {
  for (const markup of [
    '<div id="rule\'#oR.ID()#\'">',
    'onclick="isePrograms.AddCondition(\'#oR.ID()#\');"',
    'onclick="AddSingleCondition(\'#oR.ID()#\',\'#oC.ID()#\');"',
    '<span id="sico\'#oSC.ID()#\'">',
    'onchange="iseSingleCondition.OperatorType(\'#oC.ID()#\',\'#oSC.ID()#\',this.selectedIndex+1,\'#oR.ID()#\');"',
    'onclick="isePrograms.AddSingleDestination(\'#oR.ID()#\',\'#oD.ID()#\');"',
    '<span id="side\'#oSD.ID()#\'">',
    'onclick="isePrograms.AddSubRuleDest(\'#oR.ID()#\');"',
    '<input type="checkbox" \'#sChecked#\' onclick="isePrograms.SetBreakOnRestart(\'#oR.ID()#\',\'#oD.ID()#\',this.checked);"',
    'onchange="DeleteSubRuleSelectChange(this.selectedIndex,\'#oR.RuleParentID()#\',this);"',
  ]) {
    assert.ok(RULE_INC.includes(markup), markup);
  }
});
