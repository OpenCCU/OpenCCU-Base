#!/usr/bin/env node
// Tests of iseErrorLogWindow.js: the control panel and both script editors open
// the same window.
// Run with: node --test tests/webui/test-error-log-window.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..', 'src', 'webui');
const SOURCE = fs.readFileSync(path.join(ROOT, 'www_source', 'ise', 'js', 'iseErrorLogWindow.js'), 'latin1');

// A page; open: window.open() of this page.
function makePage(open) {
  const page = {
    SessionId: '@AAAAAAAAAA@', userId: 1004, getLang: () => 'de', translateKey: (key) => key, messages: [], opened: [],
    MessageBox: { show: (title, text) => page.messages.push(text) },
    window: { open: (url, name, features) => { page.opened.push([url, name, features]); return open(); } }
  };
  vm.runInNewContext(SOURCE, page);
  return page;
}

const makeWindow = (href, properties) => ({
  location: { href }, document: { readyState: 'complete' }, focused: 0, focus() { this.focused++; }, ...properties
});

test('a new window is loaded, an open one only brought to the front', () => {
  let win = makeWindow('about:blank');
  const page = makePage(() => win);
  page.iseErrorLogWindow.show();
  assert.equal(win.location.href, '/pages/errorlog.htm?sid=@AAAAAAAAAA@&lang=de');
  assert.equal(page.opened[0][0], '');
  assert.equal(page.opened[0][1], 'webuiErrorLog1004');
  win = makeWindow('http://ccu/pages/errorlog.htm?sid=1', { iseErrorLog: {} });
  page.iseErrorLogWindow.show();
  assert.equal(win.location.href, 'http://ccu/pages/errorlog.htm?sid=1');
  assert.equal(win.focused, 1);
  // an error page
  win = makeWindow('http://ccu/pages/errorlog.htm?sid=1');
  page.iseErrorLogWindow.show();
  assert.match(win.location.href, /^\/pages\/errorlog\.htm/);
  assert.deepEqual(page.messages, []);
});

test('a hint is shown if the browser has blocked the window', () => {
  const page = makePage(() => null);
  page.iseErrorLogWindow.show();
  assert.deepEqual(page.messages, ['errorLogBlocked']);
});

test('the control panel and both script editors use it', () => {
  const read = (...names) => fs.readFileSync(path.join(ROOT, ...names), 'latin1');
  assert.match(read('www', 'config', 'control_panel.cgi'), /onclick="iseErrorLogWindow\.show\(\)"/);
  assert.match(read('rega', 'www', 'pages', 'msg', 'editScript.htm'), /onclick="iseErrorLogWindow\.show\(\);"/);
  assert.match(read('www_source', 'webui', 'js', 'dialog', 'hmscriptexecutor.js'), /iseErrorLogWindow\.show\(\);/);
  assert.match(read('www_source', 'jsfiles.txt'), /^ise\/js\/iseErrorLogWindow\.js$/m);
});
