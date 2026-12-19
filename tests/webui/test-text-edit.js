#!/usr/bin/env node
// Tests for the names and descriptions that are edited in place by a click
// (OpenCCU/OpenCCU-Base#518): textEdit(), textEditInfo(), saveEdit() and
// saveEditInfo() in src/webui/www_source/ise/js/functions.js, and the pages
// that write the descriptions of programs, rooms, functions and favorites.
//
// The WebUI itself does not store markup in a name or description
// (isTextAllowed() rejects < > ' " & $ [ ] { } \), but a script can set any
// text. The pages therefore write it with HtmlEncode(), and the input field
// to edit it gets the text of the cell as its value: before, the
// innerHTML of the cell was put into value='...' of the input markup, so a
// quote in the text ended the attribute and added event handlers.
//
// The functions are extracted from the source and run with a small stub of
// the DOM elements they use.
// Run with: node --test tests/webui/test-text-edit.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');
const FUNCTIONS = path.join(ROOT, 'src', 'webui', 'www_source', 'ise', 'js', 'functions.js');
const WWW = path.join(ROOT, 'src', 'webui', 'rega', 'www');

// the source from getTextEditValue() up to the end of the save functions of
// both platforms
function editSource() {
  const text = fs.readFileSync(FUNCTIONS, 'latin1').replace(/\r\n/g, '\n');
  const start = text.indexOf('\ngetTextEditValue = function');
  assert.notEqual(start, -1, 'getTextEditValue() not found');
  const end = text.indexOf('\n/* * * * * * *  Overlay', start);
  assert.notEqual(end, -1, 'end of the save functions not found');
  return text.slice(start + 1, end);
}

const SOURCE = editSource();

// DOM element stub: records what is written as markup into innerHTML
class Element {
  constructor(doc, tagName) {
    this.doc = doc;
    this.tagName = tagName.toUpperCase();
    this.id = '';
    this.type = '';
    this.rawValue = '';
    this.defaultValue = '';
    this.textContent = '';
    this.childNodes = [];
    this.htmlWrites = [];
    this.html = '';
  }

  // a text input drops line breaks from its value (value sanitization), not
  // from its default value (the value attribute)
  get value() {
    return this.tagName === 'INPUT' && this.type !== 'hidden' ? this.rawValue.replace(/[\r\n]/g, '') : this.rawValue;
  }

  set value(value) {
    this.rawValue = String(value);
  }

  get innerHTML() {
    return this.html;
  }

  set innerHTML(value) {
    this.html = value;
    this.htmlWrites.push(value);
    this.childNodes = [];
  }

  appendChild(child) {
    this.childNodes.push(child);
    this.doc.byId[child.id] = child;
    return child;
  }

  focus() {}

  select() {}
}

function load(platform) {
  const doc = {
    byId: {},
    createElement(tagName) {
      return new Element(doc, tagName);
    },
  };
  const context = {
    PLATFORM: platform,
    NAV_IE: false,
    window: {},
    screen: { availWidth: 1280 },
    document: doc,
    alerts: [],
    saved: [],
    callbacks: [],
    bTxtEditMode: 0,
    sPrevVal: '',
    sPrevValInfo: '',
  };
  context.$ = (id) => doc.byId[id] || null;
  context.alert = (message) => context.alerts.push(message);
  context.translateKey = (key) => key;
  context.iseSystem = {
    saveName: (id, name) => context.saved.push(['name', id, name]),
    saveDesc: (id, desc) => context.saved.push(['desc', id, desc]),
    checkName: (name) => context.saved.push(['checkName', name]),
  };
  context.configMetadata = {
    save: (id, name) => context.saved.push(['name', id, name]),
  };
  vm.createContext(context);
  vm.runInContext(SOURCE, context, { filename: 'functions.js' });

  // a table cell with the text it shows (as the browser has parsed it from
  // the HTML encoded output of the page) and that markup
  context.cell = (id, text, html) => {
    const cell = new Element(doc, 'td');
    cell.id = id;
    cell.textContent = text;
    cell.html = html;
    doc.byId[id] = cell;
    return cell;
  };
  return context;
}

const ATTACK = "x' autofocus onfocus='alert(1)";
const ATTACK_HTML = 'x&#39; autofocus onfocus=&#39;alert(1)';

for (const platform of ['Central', 'Konfigtool']) {
  test(`${platform}: textEditInfo() gives the text of the cell to the input field as its value`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('prg1desc', ` ${ATTACK} `, ATTACK_HTML);
    ctx.textEditInfo('prg1desc', 1, true);
    assert.deepEqual(cell.htmlWrites, [''], 'no markup is written into the cell');
    assert.equal(cell.childNodes.length, 1);
    const inp = cell.childNodes[0];
    assert.equal(inp.tagName, 'INPUT');
    assert.equal(inp.id, 'prg1descinp');
    assert.equal(inp.value, ATTACK);
    assert.equal(inp.defaultValue, ATTACK);
    assert.equal(typeof inp.onblur, 'function');
    assert.equal(typeof inp.onkeypress, 'function');
    assert.equal(ctx.sPrevValInfo, ATTACK_HTML);
  });

  test(`${platform}: textEditInfo() opens an empty field for a cell with only &nbsp;`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('idDescription', '\u00a0', '&nbsp;');
    ctx.textEditInfo('idDescription', 2, true);
    assert.equal(cell.childNodes[0].value, '');
  });

  test(`${platform}: saveEditInfo() saves a changed description`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('cr3', 'Flur', 'Flur');
    ctx.textEditInfo('cr3', 3, true);
    cell.childNodes[0].value = 'Flur oben';
    cell.childNodes[0].onblur.call(cell.childNodes[0]);
    assert.deepEqual(ctx.saved, [['desc', 3, 'Flur oben']]);
    assert.equal(cell.innerHTML, 'Flur oben');
    assert.deepEqual(ctx.alerts, []);
  });

  test(`${platform}: saveEditInfo() leaves an unchanged description set by a script as it is`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('prg4desc', ATTACK, ATTACK_HTML);
    ctx.textEditInfo('prg4desc', 4, true);
    cell.childNodes[0].onblur.call(cell.childNodes[0]);
    assert.deepEqual(ctx.saved, [], 'nothing is saved');
    assert.deepEqual(ctx.alerts, [], 'no alert');
    assert.equal(cell.innerHTML, ATTACK_HTML, 'the cell shows the text again');
  });

  test(`${platform}: saveEditInfo() leaves an unchanged description with a line break as it is`, () => {
    // the input field drops the line break from its value: the text it was
    // opened with is the normalized value, not the text of the cell
    const ctx = load(platform);
    const cell = ctx.cell('prg10desc', 'A\n& B', 'A\n&amp; B');
    ctx.textEditInfo('prg10desc', 10, true);
    const inp = cell.childNodes[0];
    assert.equal(inp.value, 'A& B');
    assert.equal(inp.defaultValue, 'A& B');
    inp.onblur.call(inp);
    assert.deepEqual(ctx.saved, []);
    assert.deepEqual(ctx.alerts, [], 'no alert');
    assert.equal(cell.innerHTML, 'A\n&amp; B');
  });

  test(`${platform}: saveEditInfo() still rejects a changed text with forbidden characters`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('prg5desc', 'Licht', 'Licht');
    ctx.textEditInfo('prg5desc', 5, true);
    cell.childNodes[0].value = 'Licht & Rollo';
    cell.childNodes[0].onblur.call(cell.childNodes[0]);
    assert.deepEqual(ctx.saved, []);
    assert.deepEqual(ctx.alerts, ['alertCharsNotAllowed']);
    assert.equal(cell.innerHTML, 'Licht');
  });

  test(`${platform}: textEdit() gives the name to the input field and the hidden old value`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('rn6', ATTACK, ATTACK_HTML);
    ctx.textEdit('rn6', 6, false);
    assert.deepEqual(cell.htmlWrites, [''], 'no markup is written into the cell');
    const [inp, old] = cell.childNodes;
    assert.equal(inp.id, 'rn6inp');
    assert.equal(inp.value, ATTACK);
    assert.equal(old.id, 'rn6old');
    assert.equal(old.type, 'hidden');
    assert.equal(old.value, ATTACK);
    assert.equal(ctx.sPrevVal, ATTACK_HTML);
  });

  test(`${platform}: saveEdit() saves a changed name and calls the callback`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('rn7', 'Flur', 'Flur');
    const callback = (id, name) => ctx.callbacks.push([id, name]);
    ctx.textEdit('rn7', 7, false, callback);
    cell.childNodes[0].value = 'Diele';
    cell.childNodes[0].onblur.call(cell.childNodes[0]);
    assert.deepEqual(ctx.callbacks, [[7, 'Diele']]);
    // the Konfigtool saves the name in the callback, if there is one
    assert.deepEqual(ctx.saved, platform === 'Central' ? [['name', 7, 'Diele']] : []);
    assert.equal(cell.innerHTML, 'Diele');
  });

  test(`${platform}: saveEdit() leaves an unchanged name set by a script as it is`, () => {
    const ctx = load(platform);
    const cell = ctx.cell('rn8', ATTACK, ATTACK_HTML);
    ctx.textEdit('rn8', 8, false);
    cell.childNodes[0].onkeypress.call(cell.childNodes[0], { which: 13 });
    assert.deepEqual(ctx.saved, []);
    assert.deepEqual(ctx.alerts, []);
    assert.equal(cell.innerHTML, ATTACK_HTML);
  });
}

test('no input markup is built from the content of a cell', () => {
  assert.doesNotMatch(SOURCE, /value='"\s*\+\s*sValue/);
});

// every read of a program, room, function or favorite description in the
// ReGa pages, with the text after it
function descriptionReads() {
  const reads = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(file);
      } else if (/\.(htm|fn|inc|xml|html)$/.test(entry.name)) {
        const text = fs.readFileSync(file, 'latin1');
        for (const match of text.matchAll(/\.(PrgInfo|EnumInfo)\(\)(.{0,20})/g)) {
          const line = text.slice(text.lastIndexOf('\n', match.index) + 1, text.indexOf('\n', match.index)).trim();
          reads.push({ file: path.relative(WWW, file), after: match[2], line });
        }
      }
    }
  };
  walk(WWW);
  return reads;
}

test('the descriptions are written HTML or JavaScript encoded into the pages', () => {
  const reads = descriptionReads();
  assert.ok(reads.length >= 10, 'descriptions found');
  const raw = reads.filter(({ after, line }) =>
    !/^\.(HtmlEncode|JsEncode)\(\)/.test(after)
    // only its length is used
    && !/^\.Length\(\)/.test(after)
    // XML encoded by WriteXML()
    && !/WriteXML\(\s*\w+\.(EnumInfo|PrgInfo)\(\)\s*\)/.test(line)
    // assigned and encoded later (favOverview.htm: sInfo.HtmlEncode())
    && !/^string sInfo = oFav\.EnumInfo\(\);$/.test(line));
  assert.deepEqual(raw, []);
});

test('the pages of issue #518 encode the description', () => {
  const expected = {
    'pages/tabs/admin/views/programlist.htm': ['o.PrgInfo().HtmlEncode()', 2],
    'pages/tabs/admin/views/programs.htm': ['oPrg.PrgInfo().HtmlEncode()', 1],
    'pages/tabs/control/programs.htm': ['o.PrgInfo().HtmlEncode()', 1],
    'pages/tabs/user/newFav.htm': ['oEntry.PrgInfo().HtmlEncode()', 1],
    'esp/system.fn': ['elem.EnumInfo().HtmlEncode()', 1],
  };
  for (const [file, [code, count]] of Object.entries(expected)) {
    const text = fs.readFileSync(path.join(WWW, file), 'latin1');
    assert.equal(text.split(code).length - 1, count, `${file}: ${code}`);
  }
  const fav = fs.readFileSync(path.join(WWW, 'pages', 'tabs', 'user', 'newFav.htm'), 'latin1');
  assert.match(fav, /Write\( oFav\.EnumInfo\(\)\.HtmlEncode\(\) \);/);
});

test('saveName answers with the HTML encoded name, which is set as the content of the cell', () => {
  const text = fs.readFileSync(path.join(WWW, 'esp', 'system.fn'), 'latin1');
  const start = text.indexOf('function ::saveName()');
  assert.notEqual(start, -1, 'saveName() not found');
  const body = text.slice(start, text.indexOf('\nfunction ', start + 1));
  assert.match(body, /Write\(sNewName\.HtmlEncode\(\)\);/);
  assert.doesNotMatch(body, /Write\(sNewName\);/);
});
