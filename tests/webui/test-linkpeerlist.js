#!/usr/bin/env node
// Tests for the list of direct links, put_tablebody in
// src/webui/www/config/ic_linkpeerlist.cgi. Sorted by sender or receiver, the
// cells of a sender or receiver are merged with rowspan. The rowspan was
// counted from all links, also from the internal links that are not shown
// (e.g. the keys of an HM-LC-Sw1PBU-FM), but not from broken links, which are
// shown, so the table was shifted (OpenCCU/OpenCCU#698). The rows were also
// grouped by channel name, not by channel, and the buttons for adding a link
// partner depended on the last link read, not on the row.
// The proc is run with tclsh and a stubbed XML-RPC interface; the test is
// skipped without tclsh.
// Run with: node --test tests/webui/test-linkpeerlist.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const CONFIG = path.join(__dirname, '..', '..', 'src', 'webui', 'www', 'config');
const CGI = path.join(CONFIG, 'ic_linkpeerlist.cgi');
const COMMON = path.join(CONFIG, '..', 'tcl', 'eq3_old', 'common.tcl');

function findTclsh() {
  for (const name of ['tclsh', 'tclsh8.6', 'tclsh9.0']) {
    const result = childProcess.spawnSync(name, [], { input: 'exit 0\n' });
    if (!result.error && result.status === 0) return name;
  }
  return null;
}

const TCLSH = findTclsh();
const SKIP = TCLSH ? false : 'no tclsh installed';

// getLinks flags
const RECEIVER_BROKEN = 0x2;
const SENDER_UNKNOWN = 0x4;
const RECEIVER_UNKNOWN = 0x8;

// A Tcl list of the words (simple words only).
function tclList(words) {
  return words.map((word) => {
    const text = String(word);
    assert.ok(!/[{}\\]/.test(text), text);
    return '{' + text + '}';
  }).join(' ');
}

function description(type, channelType, index) {
  return '{' + tclList(['PARENT_TYPE', type, 'TYPE', channelType, 'INDEX', index, 'DIRECTION', 1]) + '}';
}

// link: [sender, senderDevice, senderType, receiver, receiverDevice, receiverType, flags]
function linkEntry([sender, senderDevice, senderType, receiver, receiverDevice, receiverType, flags = 0], index) {
  return '{' + [
    tclList(['SENDER', sender, 'RECEIVER', receiver, 'NAME', 'Link ' + index, 'DESCRIPTION', '', 'FLAGS', flags]),
    'SENDER_DESCRIPTION', description(senderDevice, senderType, sender.split(':')[1]),
    'RECEIVER_DESCRIPTION', description(receiverDevice, receiverType, receiver.split(':')[1]),
  ].join(' ') + '}';
}

// Runs put_tablebody for the links of the BidCos-RF interface and returns its
// HTML.
function render(links, names, sortby) {
  const script = `
    encoding system iso8859-1
    proc cgi_debug {args} {}
    proc cgi_quote_html {s} { return [string map {& &amp; < &lt; > &gt; \\" &quot;} $s] }
    proc array_clear {name} { upvar $name arr; foreach key [array names arr] { unset arr($key) } }
    proc ise_getChannelNames {p} { upvar $p arr; global NAMES; array set arr [array get NAMES] }
    proc xmlrpc {url method args} {
      global LINKS
      if {$method == "getLinks"} { return $LINKS }
      return ""
    }
    # the procs and settings of the page and BitsSet of common.tcl
    foreach file [list ${JSON.stringify(CGI)} ${JSON.stringify(COMMON)}] {
      set f [open $file r]; fconfigure $f -encoding iso8859-1; set text [read $f]; close $f
      set command ""
      foreach line [split $text "\\n"] {
        append command $line "\\n"
        if {![info complete $command]} { continue }
        if {[regexp {^(proc|set) } $command] && ![regexp {^proc (put_page|BitsSet_)} $command]} {
          if {[string match "*common.tcl" $file] && ![regexp {^proc BitsSet } $command]} { set command ""; continue }
          eval $command
        }
        set command ""
      }
    }
    set GL_FLAG_GROUP 0x01
    set GL_FLAG_SENDER_DESCRIPTION 0x08
    set GL_FLAG_RECEIVER_DESCRIPTION 0x10
    set GL_FLAG_SENDER_BROKEN 0x1
    set GL_FLAG_RECEIVER_BROKEN 0x2
    set GL_FLAG_SENDER_UNKNOWN 0x4
    set GL_FLAG_RECEIVER_UNKNOWN 0x8
    array set iface_url {BidCos-RF xmlrpc://127.0.0.1:2001}
    set sortby ${sortby}
    set ch_iface ""
    set channel ""
    set keypair 0
    array set NAMES {${Object.entries(names).map(([address, name]) => tclList(['BidCos-RF;' + address, name])).join(' ')}}
    set LINKS [list ${links.map(linkEntry).join(' ')}]
    put_tablebody
  `;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkpeerlist-'));
  const scriptFile = path.join(dir, 'render.tcl');
  fs.writeFileSync(scriptFile, script, 'latin1');
  const result = childProcess.spawnSync(TCLSH, [scriptFile], { encoding: 'latin1' });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

// The rows of the table body as lists of cells {rowspan, html}.
function rows(html) {
  const body = html.slice(html.indexOf('<TBODY>'), html.indexOf('</TBODY>'));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map((cell) => {
      const span = cell[1].match(/rowspan="(\d+)"/);
      return { rowspan: span ? parseInt(span[1], 10) : 1, html: cell[2] };
    }));
}

// Lays the cells out on a grid as the browser does. Every row must have the
// 7 columns of the header, no rowspan may reach past the table; returns the
// grid of cells.
function layout(html) {
  const tableRows = rows(html);
  const grid = tableRows.map(() => []);
  tableRows.forEach((cells, r) => {
    let column = 0;
    for (const cell of cells) {
      while (grid[r][column]) column++;
      assert.ok(r + cell.rowspan <= tableRows.length, `rowspan ${cell.rowspan} in row ${r} reaches past the table`);
      for (let i = 0; i < cell.rowspan; i++) grid[r + i][column] = cell;
      column++;
    }
  });
  grid.forEach((row, r) => assert.equal(row.filter(Boolean).length, 7, `row ${r} has ${row.length} columns`));
  return grid;
}

const SW1PBU = 'HM-LC-Sw1PBU-FM';
const NAMES = {
  'LEQ0000001:1': 'Schalter Flur Taste oben',
  'LEQ0000001:2': 'Schalter Flur Taste unten',
  'LEQ0000001:3': 'Schalter Flur',
  'LEQ0000002:1': 'Fernbedienung 1',
  'LEQ0000002:2': 'Fernbedienung 2',
  'LEQ0000003:1': 'Licht Bad',
};
// (getLinks returns the internal keys of the HM-LC-Sw1PBU-FM; they are not shown)
const SW1PBU_LINKS = [
  ['LEQ0000001:1', SW1PBU, 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
  ['LEQ0000001:2', SW1PBU, 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
  ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
  ['LEQ0000002:2', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
  ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH'],
];

for (const sortby of ['RECEIVER', 'SENDER', 'LINK']) {
  test(`HM-LC-Sw1PBU-FM with internal keys, sorted by ${sortby}: the table is a grid`, { skip: SKIP }, () => {
    const grid = layout(render(SW1PBU_LINKS, NAMES, sortby));
    // the internal links are hidden
    assert.equal(grid.length, 3);
  });
}

test('HM-LC-Sw1PBU-FM sorted by receiver: one block per receiver with its links', { skip: SKIP }, () => {
  const grid = layout(render(SW1PBU_LINKS, NAMES, 'RECEIVER'));
  const receivers = grid.map((row) => row[5].html.match(/>([^<]*)&nbsp;</)[1]);
  assert.deepEqual(receivers, ['Licht Bad', 'Schalter Flur', 'Schalter Flur']);
  assert.equal(grid[1][5], grid[2][5]);
});

for (const sortby of ['SENDER', 'RECEIVER']) {
  test(`a broken link is part of the block of its channel, sorted by ${sortby}`, { skip: SKIP }, () => {
    const links = [
      ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH', RECEIVER_BROKEN],
      ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
      ['LEQ0000002:2', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH'],
    ];
    const grid = layout(render(links, NAMES, sortby));
    assert.equal(grid.length, 3);
    const column = sortby === 'SENDER' ? 0 : 5;
    assert.equal(new Set(grid.map((row) => row[column])).size, 2);
  });
}

test('channels with the same name get a block each', { skip: SKIP }, () => {
  const names = Object.assign({}, NAMES, { 'LEQ0000004:1': 'Fernbedienung 1' });
  const links = [
    ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH'],
    ['LEQ0000004:1', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH'],
    ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
    ['LEQ0000004:1', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH'],
  ];
  const grid = layout(render(links, names, 'SENDER'));
  const blocks = [...new Set(grid.map((row) => row[1]))].map((cell) => cell.html.match(/LEQ\d+:\d/)[0]);
  assert.deepEqual(blocks, ['LEQ0000002:1', 'LEQ0000004:1']);
});

for (const [sortby, flag, column, button] of [
  ['SENDER', SENDER_UNKNOWN, 1, 'btnAddReceiver'],
  ['RECEIVER', RECEIVER_UNKNOWN, 6, 'btnAddSender'],
]) {
  test(`sorted by ${sortby}, the button for adding a link partner depends on the channel of the block`, { skip: SKIP }, () => {
    // (the link with the unknown device is read last)
    const links = [
      ['LEQ0000002:1', 'HM-RC-4-2', 'KEY', 'LEQ0000003:1', 'HM-LC-Sw1-FM', 'SWITCH'],
      ['LEQ0000002:2', 'HM-RC-4-2', 'KEY', 'LEQ0000001:3', SW1PBU, 'SWITCH', flag],
    ];
    const grid = layout(render(links, NAMES, sortby));
    const known = sortby === 'SENDER' ? 'LEQ0000002:1' : 'LEQ0000003:1';
    for (const row of grid) {
      const isKnown = row[0].html.includes(known) || row[1].html.includes(known) ||
        row[5].html.includes(known) || row[6].html.includes(known);
      assert.equal(row[column].html.includes(button), isKnown, JSON.stringify(row[column].html));
    }
  });
}
