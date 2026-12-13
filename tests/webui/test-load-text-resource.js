#!/usr/bin/env node
// Tests for loadTextResource() in src/webui/www/webui/js/lang/loadTextResource.js
// and HttpLoader in src/webui/www_source/webui/js/common/httploader.js: the
// language files, the header and the main menu are loaded without a
// synchronous XMLHttpRequest, which would block the page.
// Run with: node --test tests/webui/test-load-text-resource.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const LOADER = path.join(WEBUI, 'www', 'webui', 'js', 'lang', 'loadTextResource.js');
const HTTPLOADER = path.join(WEBUI, 'www_source', 'webui', 'js', 'common', 'httploader.js');

const FILES = 12;

// Loads loadTextResource.js into a page that is being parsed (parsing = true)
// or already loaded, with the language "browserLang" of the browser and
// optionally the language id of the user in the header of the WebUI.
function load({ parsing, browserLang = 'de-DE', headerLang, urlLang }) {
  const page = { written: [], scripts: [], ajax: 0 };
  const jQuery = (selector) => {
    assert.equal(selector, '#header');
    return { attr: () => headerLang };
  };
  jQuery.each = (arr, fn) => { arr.every((v, i) => fn.call(v, i, v) !== false); };
  jQuery.inArray = (value, arr) => arr.indexOf(value);
  jQuery.isArray = Array.isArray;
  jQuery.url = () => ({ param: () => urlLang });
  jQuery.ajax = () => { page.ajax++; };
  const document = {
    readyState: parsing ? 'loading' : 'complete',
    currentScript: parsing ? { async: false, defer: false } : null,
    write: (html) => page.written.push(html),
    createElement: (name) => ({ tagName: name }),
    head: { appendChild: (elem) => page.scripts.push(elem) },
  };
  const context = { jQuery, document, navigator: { language: browserLang }, parseInt, String };
  vm.runInNewContext(fs.readFileSync(LOADER, 'utf8'), context);
  page.context = context;
  return page;
}

function sources(html) {
  return [...html.matchAll(/<script type="text\/javascript" src="([^"]+)" onerror="loadTextResource\.failed\['\w+'\] = true;"><\/script>/g)].map((m) => m[1]);
}

test('while the page is parsed the language files are written as script elements', () => {
  const page = load({ parsing: true });
  assert.equal(page.written.length, 1);
  const src = sources(page.written[0]);
  assert.equal(src.length, FILES);
  assert.equal(src[0], '/webui/js/lang/de/translate.lang.js');
  assert.ok(src.every((file) => /^\/webui\/js\/lang\/de\/translate\.lang(\.\w+)?\.js$/.test(file)));
  assert.ok(page.written[0].endsWith('<script type="text/javascript">loadTextResource.finished("de");</script>'));
  assert.equal(page.scripts.length, 0);
  assert.equal(page.ajax, 0);
});

test('the files of a language are loaded once', () => {
  const page = load({ parsing: true });
  let called = 0;
  page.context.loadTextResource(() => { called++; });
  assert.equal(called, 0, 'the callback waits for the files');
  page.context.loadTextResource.finished('de');
  assert.equal(called, 1);
  page.context.loadTextResource(() => { called++; });
  assert.equal(called, 2, 'loaded: the callback is called at once');
  assert.equal(page.written.length, 1);
  assert.equal(page.scripts.length, 0);
});

test('after the page is loaded the files are added as ordered script elements', () => {
  const page = load({ parsing: true, browserLang: 'en-US' });
  page.context.loadTextResource.finished('en');
  page.context.document.readyState = 'complete';
  page.context.document.currentScript = null;

  let called = 0;
  page.context.loadTextResource(() => { called++; }, '1');   // the user has chosen German
  page.context.loadTextResource(() => { called++; }, '1');
  assert.equal(page.written.length, 1, 'document.write() is not used after parsing');
  assert.equal(page.scripts.length, FILES);
  assert.equal(page.scripts[0].src, '/webui/js/lang/de/translate.lang.js');
  assert.ok(page.scripts.every((elem) => elem.async === false && elem.src.startsWith('/webui/js/lang/de/')));

  page.scripts.forEach((elem) => elem.onload({ type: 'load' }));
  assert.equal(called, 2);
  page.context.loadTextResource(() => { called++; }, '1');
  assert.equal(called, 3);
  assert.equal(page.scripts.length, FILES, 'loaded once');
  assert.equal(page.ajax, 0);
});

test('a language of which a file failed to load is loaded again by the next call', () => {
  const page = load({ parsing: false });
  let called = 0;
  page.context.loadTextResource(() => { called++; });
  page.scripts.slice(0, FILES - 1).forEach((elem) => elem.onload({ type: 'load' }));
  assert.equal(called, 0);
  page.scripts[FILES - 1].onerror({ type: 'error' });
  assert.equal(called, 1, 'a missing file does not block the WebUI');

  page.context.loadTextResource(() => { called++; });
  assert.equal(page.scripts.length, 2 * FILES, 'the files are requested again');
  page.scripts.slice(FILES).forEach((elem) => elem.onload({ type: 'load' }));
  assert.equal(called, 2);
  page.context.loadTextResource(() => { called++; });
  assert.equal(page.scripts.length, 2 * FILES);

  // a file that failed while the page was parsed
  const parsed = load({ parsing: true });
  parsed.context.loadTextResource.failed.de = true;   // onerror of a written script element
  parsed.context.loadTextResource.finished('de');
  parsed.context.document.readyState = 'complete';
  parsed.context.document.currentScript = null;
  parsed.context.loadTextResource();
  assert.equal(parsed.scripts.length, FILES);
});

test('a script loaded later never uses document.write()', () => {
  const page = load({ parsing: false });
  assert.equal(page.written.length, 0);
  assert.equal(page.scripts.length, FILES);

  // added by another script while the page is still parsed
  const added = load({ parsing: true });
  added.context.document.currentScript = { async: true, defer: false };
  added.context.loadTextResource(undefined, '2');
  assert.equal(added.written.length, 1);
  assert.equal(added.scripts.length, FILES);
});

test('getLang() uses the language of the user it is given', () => {
  const { context } = load({ parsing: true, browserLang: 'en-US', headerLang: '1' });
  assert.equal(context.getLang(), 'de');
  assert.equal(context.getLang('2'), 'en');
  assert.equal(context.getLang(2), 'en');
  assert.equal(context.getLang('0'), 'en', 'auto: the language of the browser');
  assert.equal(context.getLang('9'), 'en');
  const url = load({ parsing: true, urlLang: 'en', headerLang: '1' });
  assert.equal(url.context.getLang('1'), 'en', 'the URL parameter "lang" wins');
});

// Loads httploader.js with XMLHttpRequests that are answered by answer().
function loadHttpLoader() {
  const requests = [];
  const context = {
    XMLHttpRequest_create: () => {
      const xhr = {
        readyState: 0,
        open(method, url, async) { Object.assign(xhr, { method, url, async }); },
        send() {
          requests.push(xhr);
          if (xhr.async === false) { xhr.status = 200; xhr.responseText = 'sync:' + xhr.url; }
        },
        answer(status, text) {
          Object.assign(xhr, { status, responseText: text, readyState: 4 });
          xhr.onreadystatechange();
        },
      };
      return xhr;
    },
  };
  vm.runInNewContext(fs.readFileSync(HTTPLOADER, 'latin1'), context);
  return { HttpLoader: context.HttpLoader, requests };
}

test('HttpLoader.preload() loads texts asynchronously for getText()', () => {
  const { HttpLoader, requests } = loadHttpLoader();
  let called = 0;
  HttpLoader.preload(['/a.htm', '/b.js'], () => { called++; });
  assert.deepEqual(requests.map((xhr) => [xhr.url, xhr.async]), [['/a.htm', true], ['/b.js', true]]);
  requests[1].answer(200, 'text b');
  assert.equal(called, 0);
  requests[0].answer(200, 'text a');
  assert.equal(called, 1);

  assert.equal(HttpLoader.getText('/a.htm'), 'text a');
  assert.equal(HttpLoader.getText('/b.js'), 'text b');
  assert.equal(requests.length, 2, 'no further request');
});

test('HttpLoader.getText() falls back to a request for a text not preloaded', () => {
  const { HttpLoader, requests } = loadHttpLoader();
  let called = 0;
  HttpLoader.preload([], () => { called++; });
  assert.equal(called, 1);
  HttpLoader.preload(['/missing.htm'], () => { called++; });
  requests[0].answer(404, 'Not Found');
  assert.equal(called, 2);
  assert.equal(HttpLoader.getText('/missing.htm'), 'sync:/missing.htm');
  assert.equal(requests[1].async, false);
});
