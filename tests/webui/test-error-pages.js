#!/usr/bin/env node
// Tests for the "please wait" pages src/webui/www/error/error-500.html and
// error-503.html, which lighttpd shows while ReGaHss is not ready. Their hint
// is translated by translate.js with the language files. If these could not
// be loaded (e.g. a request failed while the CCU was starting), the page
// showed the placeholder ${ccuNotReadyHint} (OpenCCU/OpenCCU#4373), and
// without translate.js the readiness check that redirects to the start page
// never started. The inline scripts of the pages are run with a minimal DOM.
// Run with: node --test tests/webui/test-error-pages.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const PAGES = ['error-500.html', 'error-503.html'];
const PLACEHOLDER = '${ccuNotReadyHint}';

// the translations of the hint in the language files
function translation(lang) {
  const file = path.join(WWW, 'webui', 'js', 'lang', lang, 'translate.lang.js');
  const match = fs.readFileSync(file, 'latin1').match(/"ccuNotReadyHint"\s*:\s*"([^"]*)"/);
  assert.ok(match, 'ccuNotReadyHint not found in ' + file);
  return unescape(match[1]);
}

// Returns the inline scripts of a page, the one of the head first.
function inlineScripts(page) {
  const source = fs.readFileSync(path.join(WWW, 'error', page), 'latin1');
  const scripts = [...source.matchAll(/<script type="text\/javascript">([\s\S]*?)<\/script>/g)]
    .map((match) => match[1]);
  assert.equal(scripts.length, 2, page);
  const hint = source.match(/<div id="hint"[^>]*>([^<]*)<\/div>/);
  assert.ok(hint, page + ': hint element not found');
  assert.equal(hint[1], PLACEHOLDER, page);
  return scripts;
}

// Runs the inline scripts of a page. translatePage is the function of
// translate.js (undefined if it was not loaded).
function runPage(page, { language, translatePage }) {
  const elements = {
    content: { className: 'Invisible' },
    hint: { innerHTML: PLACEHOLDER },
  };
  const requests = [];
  const context = {
    navigator: { language },
    document: { getElementById: (id) => elements[id] || null },
    XMLHttpRequest: function () {
      this.open = (method, url, async) => requests.push({ method, url, async });
      this.send = () => {};
    },
    setTimeout: () => {},
  };
  context.window = context;
  if (translatePage) context.translatePage = () => translatePage(elements);
  vm.createContext(context);
  for (const script of inlineScripts(page)) {
    vm.runInContext(script, context);
  }
  return { hint: elements.hint.innerHTML, content: elements.content.className, requests };
}

const FAILURES = {
  'the language files could not be loaded': (elements) => elements, // placeholder stays
  'translate.js could not be loaded': undefined,
  'the translation failed': () => { throw new TypeError('langJSON[lang] is undefined'); },
};

for (const page of PAGES) {
  test(page + ': the translated hint is kept', () => {
    const result = runPage(page, {
      language: 'en-US',
      translatePage: (elements) => { elements.hint.innerHTML = 'Übersetzt'; },
    });
    assert.equal(result.hint, 'Übersetzt');
    assert.equal(result.content, '');
  });

  for (const [failure, translatePage] of Object.entries(FAILURES)) {
    test(page + ': ' + failure + ': built-in hint and readiness check', () => {
      for (const [language, lang] of [['de-DE', 'de'], ['de', 'de'], ['en-GB', 'en'], ['fr-FR', 'en'], [undefined, 'en']]) {
        const result = runPage(page, { language, translatePage });
        assert.equal(result.hint, translation(lang), String(language));
        assert.equal(result.content, '', 'content shown');
        assert.deepEqual(result.requests, [{ method: 'GET', url: '/ise/checkrega.cgi', async: true }]);
      }
    });
  }
}
