// Tests of iseSessionLink.js: a window opened by the WebUI ("Skript testen")
// works only while a page of the WebUI with its session is open, and goes on
// with a new session of the same user.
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

// A browser with one clock and one channel for all pages; users: session -> user ID.
function makeBrowser(users) {
  const browser = { now: 0, timers: [], channels: [], messages: [], requests: [], replies: null, users };
  browser.advance = (ms) => {
    const end = browser.now + ms;
    for (;;) {
      const next = browser.timers.filter((t) => t.time <= end).sort((a, b) => a.time - b.time)[0];
      if (!next) { break; }
      browser.now = next.time;
      if (next.interval) { next.time += next.interval; } else { browser.timers.splice(browser.timers.indexOf(next), 1); }
      next.fn();
    }
    browser.now = end;
  };
  browser.page = (sid, userId) => {
    const listeners = {};
    const add = (fn, ms, interval) => {
      const timer = { fn, time: browser.now + ms, interval };
      browser.timers.push(timer);
      return timer;
    };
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
      BroadcastChannel: class {
        constructor() { browser.channels.push(this); }
        postMessage(data) {
          browser.messages.push(JSON.stringify(data));
          browser.channels.filter((c) => c !== this).forEach((c) => c.onmessage({ data: JSON.parse(JSON.stringify(data)) }));
        }
        close() { browser.channels = browser.channels.filter((c) => c !== this); }
      },
      window: {
        setTimeout: (fn, ms) => add(fn, ms), setInterval: (fn, ms) => add(fn, ms, ms),
        clearTimeout: (timer) => { browser.timers = browser.timers.filter((t) => t !== timer); },
        addEventListener: (type, fn) => { listeners[type] = fn; }
      },
      Class: { create: (methods) => {
        const C = function(...args) { this.initialize(...args); };
        Object.assign(C.prototype, methods);
        return C;
      } }
    };
    vm.runInNewContext(SOURCE, context);
    context.fire = (type) => listeners[type]({});
    // a crashed page is gone without a message
    context.crash = () => { context.iseSessionLink.m_channel.close(); };
    context.close = () => { context.fire('pagehide'); context.crash(); };
    return context;
  };
  browser.webui = (sid, userId) => {
    const page = browser.page(sid, userId);
    page.iseSessionLink.startWebui();
    return page;
  };
  browser.editor = (sid, userId) => {
    const page = browser.page(sid, userId);
    page.changes = [];
    page.watcher = new page.iseSessionLink.Watcher((isLocked) => page.changes.push(isLocked));
    return page;
  };
  return browser;
}

test('the window works while the WebUI is open and asks the CCU nothing', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  browser.advance(600000);
  let runs = 0;
  editor.watcher.whenPresent(() => { runs++; });
  assert.equal(runs, 1);
  assert.deepEqual(editor.changes, []);
  assert.deepEqual(browser.requests, []);
});

test('the window is locked when the WebUI is closed, but not when it is loaded again', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  let webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  webui.close();
  browser.advance(10000);
  webui = browser.webui(SID, 1004);
  browser.advance(60000);
  assert.deepEqual(editor.changes, []);
  webui.close();
  browser.advance(editor.iseSessionLink.RELOAD_TIMEOUT);
  assert.deepEqual(editor.changes, [true]);
  editor.watcher.whenPresent(() => assert.fail('executed while locked'));
  browser.advance(600000);
  assert.deepEqual(browser.requests, []);
});

test('another page of the WebUI with the same session keeps the window working', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  const webui = browser.webui(SID, 1004);
  browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  webui.close();
  browser.advance(60000);
  assert.deepEqual(editor.changes, []);
});

test('a crashed WebUI is noticed, and nothing is executed without it', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  const webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  webui.crash();
  editor.watcher.whenPresent(() => assert.fail('executed without the WebUI'));
  browser.advance(editor.iseSessionLink.ANSWER_TIMEOUT);
  assert.deepEqual(editor.changes, [true]);
});

// The WebUI in the tab that opened the editor, after a login with another session.
function login(browser, editor, sid, userId) {
  const webui = browser.page(sid, userId);
  editor.window.opener = webui;
  webui.iseSessionLink.startWebui();
  return webui;
}

test('after a logout the window goes on with the new session of the same user only', () => {
  const OTHER = '@CCCCCCCCCC@';
  const browser = makeBrowser({ [SID]: 1004, [SID2]: 1004, [OTHER]: 1011 });
  const webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  delete browser.users[SID];
  webui.iseSessionLink.stopWebui();
  assert.deepEqual(editor.changes, [true]);
  login(browser, editor, OTHER, 1011).close();
  // says it is the same user, but the CCU knows better
  login(browser, editor, OTHER, 1004).close();
  // no session ID
  login(browser, editor, '@A"); x("@', 1004).close();
  assert.deepEqual(editor.changes, [true]);
  assert.equal(editor.SessionId, SID);
  login(browser, editor, SID2, 1004);
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
  assert.equal(editor.url, '/pages/scripteditor.htm?sid=' + SID2 + '&lang=de');
});

test('the channel never has a session ID, and a page the window does not know cannot unlock it', () => {
  const browser = makeBrowser({ [SID]: 1004, [SID2]: 1004 });
  const webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  webui.iseSessionLink.findWindow(() => {});
  webui.iseSessionLink.stopWebui();
  const other = browser.webui(SID2, 1004);
  browser.advance(60000);
  other.close();
  assert.deepEqual(editor.changes, [true]);
  assert.ok(browser.messages.length > 5);
  assert.ok(!browser.messages.some((message) => /AAAA|BBBB|"sid"/.test(message)));
  assert.notEqual(editor.iseSessionLink.getKey(SID), editor.iseSessionLink.getKey(SID2));
});

test('openWebui() opens the WebUI once, and its login unlocks the window', () => {
  const browser = makeBrowser({ [SID]: 1004, [SID2]: 1004 });
  const webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  webui.iseSessionLink.stopWebui();
  const page = browser.page(SID2, 1004);
  let opened = 0;
  let focused = 0;
  page.focus = () => { focused++; };
  editor.window.open = () => { opened++; return page; };
  editor.watcher.openWebui();
  editor.watcher.openWebui();
  assert.deepEqual([opened, focused], [1, 1]);
  page.iseSessionLink.startWebui();
  assert.deepEqual(editor.changes, [true, false]);
  assert.equal(editor.SessionId, SID2);
});

test('a late answer about a session does not unlock the window after its logout or close', () => {
  for (const end of [(webui) => webui.iseSessionLink.stopWebui(), (webui) => webui.close()]) {
    const browser = makeBrowser({ [SID]: 1004, [SID2]: 1004 });
    const webui = browser.webui(SID, 1004);
    const editor = browser.editor(SID, 1004);
    webui.iseSessionLink.stopWebui();
    browser.replies = [];
    const next = login(browser, editor, SID2, 1004);
    assert.equal(browser.replies.length, 1);
    end(next);
    browser.replies.forEach((reply) => reply());
    assert.deepEqual(editor.changes, [true]);
    assert.equal(editor.SessionId, SID);
  }
});

test('a request from before the reload of the WebUI does not lock the window', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  const webui = browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  // the page does not answer any more, but its GONE comes later
  const link = webui.iseSessionLink;
  link.m_isGone = true;
  let runs = 0;
  editor.watcher.whenPresent(() => { runs++; });
  browser.advance(1000);
  webui.close();
  browser.advance(10000);
  assert.deepEqual(editor.changes, []);
  browser.webui(SID, 1004);
  assert.equal(runs, 1);
  browser.advance(60000);
  assert.deepEqual(editor.changes, []);
});

test('findWindow() finds the window of the same user and knows who opened it', () => {
  const browser = makeBrowser({ [SID]: 1004, [SID2]: 1004 });
  const webui = browser.webui(SID, 1004);
  const other = browser.webui(SID2, 1004);
  const user = browser.webui('@CCCCCCCCCC@', 1011);
  const find = (page) => {
    const found = [];
    page.iseSessionLink.findWindow((result) => found.push(result && result.isOwn));
    browser.advance(page.iseSessionLink.FIND_TIMEOUT);
    return found;
  };
  assert.deepEqual(find(webui), [null]);
  const editor = browser.editor(SID, 1004);
  editor.window.opener = webui;
  assert.deepEqual(find(webui), [true]);
  assert.deepEqual(find(other), [false]);
  assert.deepEqual(find(user), [null]);
  // the tab that opened it is closed, the window is locked
  webui.close();
  editor.window.opener = null;
  delete browser.users[SID2];
  browser.advance(60000);
  assert.deepEqual(editor.changes, [true]);
  assert.deepEqual(find(other), [false]);
});

test('checkSession() locks the window if its session has ended', () => {
  const browser = makeBrowser({ [SID]: 1004 });
  browser.webui(SID, 1004);
  const editor = browser.editor(SID, 1004);
  editor.watcher.checkSession();
  assert.deepEqual(editor.changes, []);
  delete browser.users[SID];
  editor.watcher.checkSession();
  // the open WebUI has the ended session too
  browser.advance(60000);
  assert.deepEqual(editor.changes, [true]);
});
