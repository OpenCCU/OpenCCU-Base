#!/usr/bin/env node
// Tests for the filters in the list of direct links (LinkListFilter in
// src/webui/www_source/webui/js/filter/linklistfilter.js), the same text
// filters as in the device list: the rows shown, the merged cells of the lists
// sorted by sender or receiver, the filters kept when the list is opened
// again, and their place in ic_linkpeerlist.cgi
// (OpenCCU/OpenCCU#4983, OpenCCU/OpenCCU#246).
// Run with: node --test tests/webui/test-link-list-filter.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (...parts) => fs.readFileSync(path.join(WEBUI, ...parts), 'latin1').replace(/\r\n/g, '\n');
const FILTER_DIR = ['www_source', 'webui', 'js', 'filter'];
const LIST_PAGE = ['www_source', 'webui', 'js', 'pages', 'linksandprograms', 'linklistpage.js'];

const unescapeHTML = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

// The parts of the DOM that the filter uses.
class Node {
  constructor(tagName, attributes = {}, children = []) {
    this.nodeType = 1;
    this.tagName = tagName;
    this.attributes = attributes;
    this.childNodes = [];
    this.style = {};
    this.className = attributes.class || '';
    children.forEach((child) => this.insertBefore(typeof child === 'string' ? {nodeType: 3, nodeValue: child} : child, null));
  }
  get classList() {
    const names = () => this.className.split(' ').filter(Boolean);
    return {
      contains: (name) => names().includes(name),
      toggle: (name, isSet) => { this.className = names().filter((other) => other !== name).concat(isSet ? [name] : []).join(' '); },
    };
  }
  get firstChild() { return this.childNodes[0] || null; }
  get cells() { return this.childNodes; }
  get rows() { return this.childNodes; }
  get rowSpan() { return Number(this.attributes.rowspan || 1); }
  set rowSpan(value) { this.attributes.rowspan = String(value); }
  hasAttribute(name) { return name in this.attributes; }
  insertBefore(node, before) {
    if (node.parentNode) { node.parentNode.childNodes.splice(node.parentNode.childNodes.indexOf(node), 1); }
    const index = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    assert.ok(index >= 0, 'no child of this node');
    this.childNodes.splice(index, 0, node);
    node.parentNode = this;
  }
  setAttribute(name, value) { this.attributes[name] = value; }
}

const LINKS = [
  // sender, serial, link, description, receiver, serial
  ['Remote 1', 'KEY1:1', 'Lamp off', 'short', 'Lamp (EG)', 'SW1:1'],
  ['Remote 1', 'KEY1:1', 'Lamp on', 'long', 'Blind', 'BL1:1'],
  ['Remote 1', 'KEY1:1', 'Fan on', '', 'Fan', 'SW2:1'],
  ['Button', 'KEY2:1', 'Hall on', '', 'Lamp (EG)', 'SW1:1'],
];

const cell = (...children) => new Node('TD', {}, children);
const actions = () => cell(new Node('DIV', {}, ['Delete']));
// the serial number of a merged cell comes with a button
const merged = (span, name, serial) => [
  new Node('TD', {rowspan: String(span)}, [name, new Node('SCRIPT', {}, ['var hidden = 1;'])]),
  new Node('TD', {rowspan: String(span)}, [serial, new Node('DIV', {class: 'CLASS21000'}, ['Add partner'])]),
];

const BODIES = {
  LINK: () => LINKS.map((l) => new Node('TR', {}, [cell(l[0]), cell(l[1]), cell(l[2]), cell(l[3]), actions(), cell(l[4]), cell(l[5])])),
  SENDER: () => LINKS.map((l, i) => new Node('TR', {}, [
    ...(i === 0 ? merged(3, l[0], l[1]) : i === 3 ? merged(1, l[0], l[1]) : []),
    cell(l[2]), cell(l[3]), actions(), cell(l[4]), cell(l[5])])),
  RECEIVER: () => [LINKS[0], LINKS[3], LINKS[1], LINKS[2]].map((l, i) => new Node('TR', {}, [
    cell(l[0]), cell(l[1]), cell(l[2]), cell(l[3]), actions(),
    ...(i === 0 ? merged(2, l[4], l[5]) : i === 1 ? [] : merged(1, l[4], l[5]))])),
  EMPTY: () => [new Node('TR', {}, [new Node('TD', {colspan: '7'}, ['no links'])])],
};

const COLUMNS = ['SenderNameFilter', 'SenderAddressFilter', 'LinkNameFilter', 'LinkDescriptionFilter', null, 'ReceiverNameFilter', 'ReceiverAddressFilter'];

// storage: the localStorage of the browser, kept when the WebUI is loaded again
function load(storage = new Map()) {
  let table = null;
  const requests = []; // the pages loaded: [URL, arguments]
  let fields = {}; // text fields and popups of the filter row by ID
  const context = vm.createContext({
    document: {
      querySelector: (selector) => { assert.equal(selector, '#ic_linkpeerlist .LinkListTbl'); return table; },
    },
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    window: {setTimeout: () => 1},
    clearTimeout: () => {},
    $: (id) => fields[id] || null,
    jQuery: () => ({children: () => []}), // (the popup is placed in the browser only)
    TrimPath: {
      parseTemplate: () => ({
        process: (data) => {
          fields[data.id] = {show() {}, hide() {}};
          fields[data.textId] = {value: unescapeHTML(data.value), focus() {}};
          return `<th class="${data.isSet ? 'Filter_Active' : 'Filter'}" data-value="${data.value}" data-name="${data.name}"></th>`;
        },
      }),
    },
    STRINGFILTER_JST: '',
    Object: Object.assign(Object, {extend: Object.assign}), // (prototype.js)
    MainMenu: {select() {}},
    updateContent: (url, args) => { requests.push([url, args]); },
    WebUI: {enter: (listPage, options) => { assert.equal(listPage, context.LinkListPage); listPage.enter(options); }},
    translateJSTemplate: (selector) => assert.equal(selector, '#ic_linkpeerlist .LinkListFilterRow'),
  });
  for (const file of ['stringfilter.js', 'linklistfilter.js']) { vm.runInContext(read(...FILTER_DIR, file), context); }
  vm.runInContext(read(...LIST_PAGE), context);
  const filter = context.LinkListFilter;

  const page = {
    filter,
    listPage: context.LinkListPage,
    requests,
    // opens the list as LinkListPage does
    open(sortby, options) {
      fields = {};
      const body = new Node('TBODY', {}, BODIES[sortby]());
      const filterRow = new Node('TR', {class: 'LinkListFilterRow'});
      Object.defineProperty(filterRow, 'innerHTML', {
        set(html) {
          filterRow.childNodes = Array.from(html.matchAll(/<th class="(\w+)"(?: data-value="([^"]*)" data-name="([^"]*)")?>/g), (match) => {
            const th = new Node('TH', {class: match[1], name: match[3]});
            th.querySelector = (selector) => { assert.equal(selector, '.FilterText'); return {value: unescapeHTML(match[2])}; };
            return th;
          });
        },
      });
      filterRow.querySelectorAll = (selector) => {
        assert.equal(selector, '.Filter_Active');
        return filterRow.cells.filter((th) => th.className === 'Filter_Active');
      };
      table = {
        tBodies: [body],
        querySelector: (selector) => { assert.equal(selector, '.LinkListFilterRow'); return filterRow; },
      };
      Object.assign(page, {body, filterRow});
      filter.setView(options);
      filter.init();
    },
    // enters a text in the filter of a column and clicks "Setzen"
    type(column, text) {
      const name = page.filterRow.cells[column].attributes.name;
      assert.match(name, new RegExp('^LinkListFilter\\.\\w+\\.' + COLUMNS[column] + '$'));
      const instance = vm.runInContext(name, context); // (as the onclick of its button)
      instance.show();
      fields[name + 'Text'].value = text;
      instance.set();
    },
    // the texts of the filters set, by column
    values: () => page.filterRow.cells.map((th) => th.attributes['data-filter'] || ''),
    // The names of the links shown. Each row shown has to fill the 7 columns
    // together with the merged cells above it.
    shown() {
      const rows = page.body.rows.filter((row) => row.style.display !== 'none');
      const covered = rows.map((row) => row.cells.length);
      rows.forEach((row, r) => row.cells.forEach((td) => {
        for (let i = 1; i < td.rowSpan; i++) { assert.ok(r + i < rows.length, 'rowspan reaches past the table'); covered[r + i]++; }
      }));
      if (rows.length === 1 && rows[0].cells.length === 1) { return rows[0].cells[0].childNodes[0].nodeValue; }
      covered.forEach((count) => assert.equal(count, 7));
      const names = LINKS.map((link) => link[2]);
      return rows.map((row) => row.cells.map((td) => td.childNodes[0] && td.childNodes[0].nodeValue).find((text) => names.includes(text)));
    },
  };
  return page;
}

test('each column is filtered, all filters apply together', () => {
  const page = load();
  page.open('LINK');
  assert.equal(page.shown().length, 4);
  page.type(5, 'lamp');
  assert.deepEqual(page.shown(), ['Lamp off', 'Hall on']);
  page.type(0, 'remote');
  assert.deepEqual(page.shown(), ['Lamp off']);
  page.type(5, '');
  assert.deepEqual(page.shown(), ['Lamp off', 'Lamp on', 'Fan on']);
  page.type(0, '');
  for (const [column, text, count] of [[1, 'key2', 1], [2, 'ON', 3], [3, 'long', 1], [6, 'SW1:1', 2]]) {
    page.type(column, text);
    assert.equal(page.shown().length, count, text);
    page.type(column, '');
  }
});

test('alternatives, regular expressions and special characters', () => {
  const page = load();
  page.open('LINK');
  for (const [text, names] of [
    ['blind|fan', ['Lamp on', 'Fan on']],
    ['^lamp', ['Lamp off', 'Hall on']],
    ['(eg)', ['Lamp off', 'Hall on']],
    ['(e', ['Lamp off', 'Hall on']],
    ['b(l|x)ind', ['Lamp on']],
  ]) {
    page.type(5, text);
    assert.deepEqual(page.shown(), names, text);
  }
});

test('merged cells of a sender move to the first link shown', () => {
  const page = load();
  page.open('SENDER');
  assert.equal(page.shown().length, 4);
  page.type(2, 'on');
  assert.deepEqual(page.shown(), ['Lamp on', 'Fan on', 'Hall on']);
  const cells = page.body.rows[1].cells;
  assert.deepEqual([cells[0], cells[1]].map((td) => [td.childNodes[0].nodeValue, td.rowSpan]), [['Remote 1', 2], ['KEY1:1', 2]]);
  page.type(2, 'fan');
  assert.deepEqual(page.shown(), ['Fan on']);
  page.type(2, '');
  assert.deepEqual(page.shown(), LINKS.map((link) => link[2]));
  assert.equal(page.body.rows[0].cells[0].rowSpan, 3);
});

test('merged cells of a receiver stay behind the other cells', () => {
  const page = load();
  page.open('RECEIVER');
  page.type(0, 'button');
  assert.deepEqual(page.shown(), ['Hall on']);
  assert.deepEqual(page.body.rows[1].cells.slice(5).map((td) => [td.childNodes[0].nodeValue, td.rowSpan]), [['Lamp (EG)', 1], ['SW1:1', 1]]);
  page.type(0, '');
  assert.equal(page.shown().length, 4);
  assert.equal(page.body.rows[0].cells.length, 7);
});

test('buttons and scripts in a cell are no text to filter', () => {
  const page = load();
  page.open('SENDER');
  page.type(1, 'partner');
  assert.deepEqual(page.shown(), []);
  page.type(1, '');
  page.type(0, 'hidden');
  assert.deepEqual(page.shown(), []);
  page.type(0, 'but');
  assert.deepEqual(page.shown(), ['Hall on']);
});

test('a list without links keeps its own text', () => {
  const page = load();
  page.open('EMPTY');
  page.type(0, 'x');
  assert.equal(page.shown(), 'no links');
});

test('the filters are kept, also when the WebUI is loaded again', () => {
  const storage = new Map();
  let page = load(storage);
  page.open('LINK');
  page.type(5, 'lamp');
  page.open('SENDER', {LINKLISTSORTBY: 'SENDER'});
  assert.deepEqual(page.shown(), ['Lamp off', 'Hall on']);
  page = load(storage);
  page.open('LINK');
  assert.deepEqual(page.shown(), ['Lamp off', 'Hall on']);
  assert.deepEqual(page.values(), ['', '', '', '', '', 'lamp', '']);
  page.filter.reset();
  assert.equal(page.shown().length, 4);
  assert.deepEqual(page.values(), ['', '', '', '', '', '', '']);
  assert.equal(storage.size, 0);
});

test('the links of a channel have filters of their own', () => {
  const page = load();
  const channel = {iface: 'BidCos-RF', channel: 'KEY1:1'};
  page.open('LINK');
  page.type(5, 'lamp');
  page.open('LINK', channel);
  assert.equal(page.shown().length, 4);
  page.type(2, 'fan');
  page.open('LINK');
  assert.deepEqual(page.shown(), ['Lamp off', 'Hall on']);
  // back in the links of the same channel, e.g. after editing a link
  page.open('LINK', channel);
  assert.deepEqual(page.shown(), ['Fan on']);
  page.open('LINK', {iface: 'BidCos-RF', channel: 'KEY2:1'});
  assert.equal(page.shown().length, 4);
});

test('a filter set in another tab does not hide the links of a channel', () => {
  const storage = new Map();
  const tabs = [load(storage), load(storage)];
  const channel = {iface: 'BidCos-RF', channel: 'KEY1:1'};
  tabs[0].open('LINK', channel);
  tabs[1].open('LINK', {iface: 'BidCos-RF', channel: 'KEY2:1'});
  tabs[1].type(5, 'lamp');
  tabs[0].open('LINK', channel);
  assert.equal(tabs[0].shown().length, 4);
  assert.deepEqual(tabs[0].values(), ['', '', '', '', '', '', '']);
});

test('a text filled in later is filtered, an open filter stays open', () => {
  const page = load();
  page.open('LINK');
  page.type(0, 'kontakt');
  assert.deepEqual(page.shown(), []);
  const head = page.filterRow.cells;
  const name = page.body.rows[1].cells[0];
  name.insertBefore({nodeType: 3, nodeValue: 'Kontakt'}, null);
  page.filter.refresh();
  assert.deepEqual(page.shown(), ['Lamp on']);
  assert.equal(page.filterRow.cells, head);
  // (the mode of a multi mode input is read asynchronously)
  assert.match(read('www', 'config', 'ic_linkpeerlist.cgi'),
    /chType_MULTI_MODE_INPUT_TRANSMITTER_[^\n]*\n\s*puts "LinkListFilter\.refresh\(\);"\n\s*puts "\}\);"/);
});

test('special characters of HTML in a filter are kept', () => {
  const page = load();
  page.open('LINK');
  for (const text of ['"lamp"', '"><img src=x onerror=alert(1)>', "a&quot;b 'c'"]) {
    page.type(2, text);
    assert.equal(page.values()[2], text);
    page.open('LINK');
    assert.equal(page.values()[2], text);
  }
  // (the value is in double quotes)
  assert.match(read('www_source', 'webui', 'resource', 'stringfilter.jst'), / value="\$\{value\}"/);
});

test('sorting, editing and deleting keep the links of a channel', () => {
  const {listPage, requests} = load();
  const last = () => requests[requests.length - 1][1];
  listPage.enter({iface: 'HmIP-RF', channel: 'KEY1:1', keypair: 1, LINKLISTSORTBY: 'LINK'});
  listPage.sort('RECEIVER');
  assert.equal(last(), '&LINKLISTSORTBY=RECEIVER&iface=HmIP-RF&channel=KEY1:1&keypair=1');
  listPage.reopen();
  assert.equal(last(), '&iface=HmIP-RF&channel=KEY1:1&keypair=1');
  // a new link may belong to another channel
  listPage.forgetChannel();
  listPage.reopen();
  assert.equal(last(), '');
  // the list of all links
  listPage.enter({iface: 'HmIP-RF', channel: 'KEY1:1'});
  listPage.enter();
  listPage.sort('SENDER');
  assert.equal(last(), '&LINKLISTSORTBY=SENDER');
  listPage.reopen();
  assert.equal(last(), '');

  const cgi = read('www', 'config', 'ic_linkpeerlist.cgi');
  for (const column of ['SENDER', 'LINK', 'RECEIVER']) { assert.ok(cgi.includes(`onclick=\\"LinkListPage.sort('${column}');\\"`)); }
  assert.match(read('www_source', 'config', 'js', 'ic_configpendingmsg.js'), /case "IC_LINKPEERLIST":\s*LinkListPage\.reopen\(\);/);
  assert.match(read('www_source', 'config', 'js', 'ic_selchannel.js'), /'IC_LINKPEERLIST'\);\s*LinkListPage\.forgetChannel\(\);/);
  assert.match(read('www', 'config', 'ic_setprofiles.cgi'), /RevertProfileSettings\(\); LinkListPage\.reopen\(\);/);
});

test('filters set are marked, no filter for the buttons', () => {
  const page = load();
  page.open('LINK');
  const classes = () => page.filterRow.cells.map((th) => th.className);
  assert.deepEqual(classes(), Array(7).fill('Filter'));
  assert.equal(page.filterRow.cells[4].attributes.name, undefined);
  assert.ok(!page.filterRow.classList.contains('LinkListFilterActive'));
  page.type(2, 'on');
  assert.deepEqual(classes(), ['Filter', 'Filter', 'Filter_Active', 'Filter', 'Filter', 'Filter', 'Filter']);
  assert.ok(page.filterRow.classList.contains('LinkListFilterActive'));
  page.type(2, '');
  assert.ok(!page.filterRow.classList.contains('LinkListFilterActive'));
});

test('the page has the filter row, its button and the call that sets the filters', () => {
  const cgi = read('www', 'config', 'ic_linkpeerlist.cgi');
  const head = cgi.slice(cgi.indexOf('proc put_tableheader'));
  assert.match(head, /LinkListFilterRow[\s\S]*<\/THEAD>/);
  assert.match(cgi, /onclick='LinkListFilter\.reset\(\);'/);
  // (after translatePage(), which would translate the texts entered)
  assert.ok(cgi.indexOf('LinkListFilter.init();') > cgi.indexOf('translatePage(\\"#ic_linkpeerlist\\")'));
  assert.match(read(...LIST_PAGE),
    /LinkListFilter\.setView\(options\);\s*updateContent\("\/config\/ic_linkpeerlist\.cgi"/);
  const files = read('www_source', 'jsfiles.txt').split('\n');
  assert.ok(files.includes('webui/js/filter/linklistfilter.js'));
});

test('the filter row is printed only if a filter is set', () => {
  assert.match(read('www', 'webui', 'js', 'common', 'print.js'), /\.LinkListFilterRow:not\(\.LinkListFilterActive\)/);
  assert.match(read('www', 'webui', 'css', 'print.css'), /\.Filter_Active::before \{\s*content: "Filter: " attr\(data-filter\)/);
});
