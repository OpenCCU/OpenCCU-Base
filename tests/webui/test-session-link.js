// Tests of iseSessionLink.js: a window opened by the WebUI ("Skript testen")
// works only while the tab of the WebUI that opened it is open with its session,
// and goes on with a new session of the same user.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'webui', 'www_source',
  'ise', 'js', 'iseSessionLink.js'), 'latin1');
const SID = '@AAAAAAAAAA@';
const SID2 = '@BBBBBBBBBB@';

const OTHER = '@CCCCCCCCCC@';

// The tab of a page of the WebUI, as the window sees it. The page in it changes
// when it is loaded again, the tab stays the same (as a WindowProxy does).
function makeTab(browser) {
  const tab = { closed: false, focused: 0, focus() { tab.focused++; } };
  const clear = () => {
    for (const name of ['iseSessionLink', 'SessionId', 'userId', 'document']) { delete tab[name]; }
  };
  // a page is loading, without a script yet; or it is the one of the login or logout
  tab.load = (readyState) => { clear(); tab.document = { readyState }; };
  // the scripts of the WebUI are loaded, WebUI.start() has not run
  tab.loadScripts = (sid, userId, readyState = 'interactive') => {
    tab.load(readyState);
    Object.assign(tab, { iseSessionLink: browser.page(sid, userId).iseSessionLink, SessionId: sid, userId });
  };
  tab.start = (sid, userId) => { tab.loadScripts(sid, userId, 'complete'); tab.iseSessionLink.startWebui(); };
  tab.close = () => { tab.closed = true; };
  // a page of another address
  tab.leave = () => {
    clear();
    for (const name of ['iseSessionLink', 'document']) {
      Object.defineProperty(tab, name, { configurable: true, get() { throw new Error('SecurityError'); } });
    }
  };
  return tab;
}

// A browser with one clock for all pages; users: session -> user ID.
function makeBrowser(users) {
  const browser = { now: 0, timers: [], requests: [], replies: null, users };
  browser.advance = (ms) => {
    const end = browser.now + ms;
    for (;;) {
      const next = browser.timers.filter((t) => t.time <= end).sort((a, b) => a.time - b.time)[0];
      if (!next) { break; }
      browser.now = next.time;
      next.time += next.interval;
      next.fn();
    }
    browser.now = end;
  };
  browser.page = (sid, userId) => {
    const context = {
      SessionId: sid, userId, getLang: () => 'de', location: { pathname: '/pages/scripteditor.htm' },
      history: { replaceState: (a, b, url) => { context.url = url; } },
      homematic: { URL: '/api/homematic.cgi' },
      Date: class { getTime() { return browser.now; } },
      jsonrpc: (url, method, params, callback) => {
        browser.requests.push(params._session_id_);
        const user = browser.users['@' + params._session_id_ + '@'];
        const reply = () => callback(user ? { result: user + ';8;Name;;;', error: null } : { result: null, error: { code: 400 } });
        if (browser.replies) { browser.replies.push(reply); } else { reply(); }
      },
      window: {
        opener: null,
        setInterval: (fn, ms) => { browser.timers.push({ fn, time: browser.now + ms, interval: ms }); }
      },
      Class: { create: (methods) => {
        const C = function(...args) { this.initialize(...args); };
        Object.assign(C.prototype, methods);
        return C;
      } }
    };
    vm.runInNewContext(SOURCE, context);
    return context;
  };
  browser.webui = (sid, userId) => {
    const tab = makeTab(browser);
    tab.start(sid, userId);
    return tab;
  };
  browser.editor = (sid, userId, opener) => {
    const page = browser.page(sid, userId);
    page.window.opener = opener;
    page.changes = [];
    page.watcher = new page.iseSessionLink.Watcher((isLocked) => page.changes.push(isLocked));
    page.check = () => browser.advance(page.iseSessionLink.CHECK_INTERVAL);
    return page;
  };
  return browser;
}

// The WebUI and a window it has opened.
function open(users = { [SID]: 1004, [SID2]: 1004, [OTHER]: 1011 }) {
  const browser = makeBrowser(users);
  const webui = browser.webui(SID, 1004);
  return { browser, webui, editor: browser.editor(SID, 1004, webui) };
}

test('the window works while the WebUI is open and asks the CCU nothing', () => {
  const { browser, editor } = open();
  browser.advance(600000);
  let runs = 0;
  editor.watcher.whenPresent(() => { runs++; });
  assert.equal(runs, 1);
  assert.deepEqual(editor.changes, []);
  assert.deepEqual(browser.requests, []);
});

test('the constructor does not call onChange, also without the WebUI', () => {
  const browser = makeBrowser({});
  const editor = browser.editor(SID, 1004, null);
  assert.deepEqual(editor.changes, []);
  editor.check();
  assert.deepEqual(editor.changes, [true]);
});

test('loading the WebUI again does not lock the window, what is executed meanwhile waits', () => {
  const { browser, webui, editor } = open();
  let runs = 0;
  for (let i = 0; i < 3; i++) {
    webui.load('loading');
    editor.watcher.whenPresent(() => { runs++; });
    browser.advance(5000);
    webui.loadScripts(SID, 1004);
    browser.advance(5000);
    webui.loadScripts(SID, 1004, 'complete');
    editor.check();
    assert.equal(runs, i);
    webui.start(SID, 1004);
    editor.check();
    assert.equal(runs, i + 1);
  }
  assert.deepEqual(editor.changes, []);
  assert.deepEqual(browser.requests, []);
});

test('a WebUI that is not loaded in time locks the window', () => {
  const { browser, webui, editor } = open();
  webui.load('loading');
  editor.watcher.whenPresent(() => assert.fail('executed without the WebUI'));
  browser.advance(editor.iseSessionLink.RELOAD_TIMEOUT - 1);
  assert.deepEqual(editor.changes, []);
  browser.advance(editor.iseSessionLink.CHECK_INTERVAL);
  assert.deepEqual(editor.changes, [true]);
});

test('without the WebUI the window is locked at the next check and executes nothing', () => {
  for (const end of [
    (webui) => webui.close(),
    (webui) => webui.leave(),
    (webui) => webui.load('complete'),
    (webui) => webui.iseSessionLink.stopWebui()
  ]) {
    for (const act of [(editor) => editor.check(),
                       (editor) => editor.watcher.whenPresent(() => assert.fail('executed without the WebUI'))]) {
      const { browser, webui, editor } = open();
      end(webui);
      act(editor);
      assert.deepEqual(editor.changes, [true]);
      assert.equal(editor.watcher.isLocked(), true);
      editor.watcher.whenPresent(() => assert.fail('executed while locked'));
      browser.advance(600000);
      assert.deepEqual(editor.changes, [true]);
      assert.deepEqual(browser.requests, []);
    }
  }
});

test('after a logout the window goes on with the new session of the same user only', () => {
  const { webui, editor } = open();
  webui.iseSessionLink.stopWebui();
  editor.check();
  webui.load('complete');
  webui.start(OTHER, 1011);
  editor.check();
  // says it is the same user, but the CCU knows better
  webui.start(OTHER, 1004);
  editor.check();
  // no session ID
  webui.start('@A"); x("@', 1004);
  editor.check();
  assert.deepEqual(editor.changes, [true]);
  assert.equal(editor.SessionId, SID);
  webui.start(SID2, 1004);
  editor.check();
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
  assert.equal(editor.url, '/pages/scripteditor.htm?sid=' + SID2 + '&lang=de');
});

test('a new session that was not noticed as a logout locks the window until it is verified', () => {
  const { browser, webui, editor } = open();
  browser.replies = [];
  webui.start(SID2, 1004);
  editor.watcher.whenPresent(() => assert.fail('executed with the old session'));
  assert.deepEqual(editor.changes, [true]);
  browser.replies.forEach((reply) => reply());
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
});

test('openWebui() opens the WebUI once, and its login unlocks the window', () => {
  const { browser, webui, editor } = open();
  webui.close();
  editor.check();
  const tab = makeTab(browser);
  tab.load('complete');
  let opened = 0;
  editor.window.open = () => { opened++; return tab; };
  editor.watcher.openWebui();
  editor.watcher.openWebui();
  assert.deepEqual([opened, tab.focused], [1, 1]);
  tab.start(SID2, 1004);
  editor.check();
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
});

test('an ended session in one tab does not hide the login in the other one', () => {
  const { browser, webui, editor } = open();
  const tab = browser.webui('@DDDDDDDDDD@', 1004);
  editor.window.open = () => tab;
  editor.watcher.openWebui();
  webui.start(SID2, 1004);
  editor.check();
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
});

test('a late answer about a session does not unlock the window after its logout or close', () => {
  for (const end of [(webui) => webui.iseSessionLink.stopWebui(), (webui) => webui.close()]) {
    const { browser, webui, editor } = open();
    webui.iseSessionLink.stopWebui();
    editor.check();
    browser.replies = [];
    webui.start(SID2, 1004);
    editor.check();
    assert.equal(browser.replies.length, 1);
    end(webui);
    browser.replies.forEach((reply) => reply());
    assert.deepEqual(editor.changes, [true]);
    assert.equal(editor.SessionId, SID);
  }
});

test('checkSession() locks the window if its session has ended, and it is not asked for at each check', () => {
  const { browser, editor } = open();
  editor.watcher.checkSession();
  assert.deepEqual(editor.changes, []);
  delete browser.users[SID];
  browser.requests.length = 0;
  editor.watcher.checkSession();
  // the open WebUI has the ended session too
  browser.advance(editor.iseSessionLink.VERIFY_TIMEOUT - 1);
  assert.deepEqual(editor.changes, [true]);
  assert.equal(browser.requests.length, 2);
  browser.advance(editor.iseSessionLink.CHECK_INTERVAL);
  assert.equal(browser.requests.length, 3);
});

// a window opened by the editor instead of the WebUI, e.g. the error log
function openFromEditor() {
  const opened = open();
  const tab = { closed: false, iseSessionLink: opened.editor.iseSessionLink };
  return { ...opened, tab, log: opened.browser.editor(SID, 1004, tab) };
}

test('a window opened by another window belongs to the tab of the WebUI of that one', () => {
  const { browser, webui, editor, tab, log } = openFromEditor();
  assert.equal(editor.watcher.getWebuiTab(), webui);
  assert.equal(log.watcher.getWebuiTab(), webui);
  browser.advance(60000);
  assert.deepEqual(log.changes, []);
  // it goes on without the window that opened it
  tab.closed = true;
  browser.advance(60000);
  assert.deepEqual(log.changes, []);
  webui.close();
  log.check();
  assert.deepEqual(log.changes, [true]);
  assert.equal(log.watcher.getWebuiTab(), null);
});

test('the tab of the WebUI opened by the window is the one it belongs to from then on', () => {
  const { browser, webui, editor } = open();
  webui.close();
  editor.check();
  assert.equal(editor.watcher.getWebuiTab(), null);
  const tab = browser.webui(SID2, 1004);
  editor.window.open = () => tab;
  editor.watcher.openWebui();
  editor.check();
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.watcher.getWebuiTab(), tab);
});

test('a window opened by another one while the WebUI is loaded again knows its tab', () => {
  const { browser, webui, editor } = open();
  webui.load('loading');
  const tab = { closed: false, iseSessionLink: editor.iseSessionLink };
  const log = browser.editor(SID, 1004, tab);
  tab.closed = true;
  log.check();
  assert.deepEqual(log.changes, []);
  webui.start(SID, 1004);
  browser.advance(60000);
  assert.deepEqual(log.changes, []);
});

// the error log, opened by the editor; both the editor and the WebUI are closed then
function lockedLog() {
  const opened = openFromEditor();
  opened.tab.closed = true;
  opened.webui.close();
  opened.log.check();
  assert.deepEqual(opened.log.changes, [true]);
  return opened;
}

test('a window opened again by another tab of the WebUI belongs to that one', () => {
  const { browser, log } = lockedLog();
  const webui = browser.webui(SID2, 1004);
  log.window.opener = webui;
  browser.advance(60000);
  assert.deepEqual(log.changes, [true, false]);
  assert.equal(log.SessionId, SID2);
  assert.equal(log.watcher.getWebuiTab(), webui);
});

test('it stays locked for another user and for a session the CCU does not confirm', () => {
  for (const [sid, userId] of [[OTHER, 1011], [OTHER, 1004], ['@DDDDDDDDDD@', 1004]]) {
    const { browser, log } = lockedLog();
    log.window.opener = browser.webui(sid, userId);
    browser.advance(60000);
    assert.deepEqual(log.changes, [true]);
    assert.equal(log.SessionId, SID);
  }
});
