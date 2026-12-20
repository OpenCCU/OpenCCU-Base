#!/usr/bin/env node
// Counts the places in the WebUI sources (src/webui) that send a synchronous
// XMLHttpRequest. A synchronous request blocks the page until the CCU has
// answered, and browsers report it as deprecated.
//
// Counted per file:
//   homematic  homematic(method, params) without a callback (jsonrpc_sync())
//   prototype  "asynchronous: false" (Ajax.Request/Ajax.Updater of Prototype)
//   jquery     "async: false" (jQuery.ajax())
//   xhr        xhr.open(method, url, false)
//
// Usage:
//   node tests/webui/sync-xhr/scan.js            print the totals
//   node tests/webui/sync-xhr/scan.js --files    print the counts per file
//   node tests/webui/sync-xhr/scan.js --update   write baseline.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..', '..', '..');
const WEBUI = path.join(REPO, 'src', 'webui');
const BASELINE = path.join(__dirname, 'baseline.json');

const ROOTS = ['www_source', 'www', 'rega', 'CfgTool'];
const EXTENSIONS = ['.js', '.htm', '.html', '.tcl', '.cgi', '.fn', '.inc', '.jst'];
// Third party libraries, and the copy of the helpers for /tools.
const SKIP = [/\/extern\//, /\.min\.js$/, /^www\/tools\/js\/common\//];
const KINDS = ['homematic', 'prototype', 'jquery', 'xhr'];

// Returns the arguments of the call whose opening parenthesis is right before
// text[start], as written. Comments are left out.
function splitArguments(text, start) {
  const args = [];
  let current = '';
  let depth = 1;
  let quote = null;      // the quote character of the string the scan is in
  let escaped = false;   // that string is delimited by \" (JavaScript written by Tcl)
  for (let i = start; i < text.length && depth > 0; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (quote !== null) {
      current += c;
      if (c === '\\') {
        if (escaped && next === quote) { quote = null; }
        current += next;
        i++;
      } else if (!escaped && c === quote) { quote = null; }
      continue;
    }
    if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      i = (end < 0) ? text.length : end + 1;
      continue;
    }
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      i = (end < 0) ? text.length : end - 1;
      continue;
    }
    // A regular expression: a "/" where no value can end, closed on its line.
    if (c === '/' && /[(,=:[!&|?{};]$/.test(current.trimEnd() === '' ? '(' : current.trimEnd())) {
      const end = regexEnd(text, i);
      if (end > i) { current += text.slice(i, end + 1); i = end; continue; }
    }
    if (c === '\\' && (next === '"' || next === "'")) { quote = next; escaped = true; current += c + next; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; escaped = false; current += c; continue; }
    if ('([{'.includes(c)) { depth++; current += c; continue; }
    if (')]}'.includes(c)) {
      depth--;
      if (depth > 0) { current += c; }
      continue;
    }
    if (c === ',' && depth === 1) { args.push(current.trim()); current = ''; continue; }
    current += c;
  }
  // nothing after the last comma is a trailing comma, not an argument
  if (current.trim() !== '') { args.push(current.trim()); }
  return args;
}

// Returns the index of the "/" that closes the regular expression starting
// at index, or -1 if there is none on that line.
function regexEnd(text, index) {
  let inClass = false;
  for (let i = index + 1; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') { return -1; }
    if (c === '\\') { i++; continue; }
    if (c === '[') { inClass = true; } else if (c === ']') { inClass = false; }
    else if (c === '/' && !inClass) { return i; }
  }
  return -1;
}

// Returns the number of arguments of that call.
function countArguments(text, start) {
  return splitArguments(text, start).length;
}

// Tells whether the quotes of a piece of a line are balanced, i.e. whether
// what follows it stands outside of a string.
function outsideString(piece) {
  const plain = piece.replace(/\\./g, '');
  return (plain.split('"').length % 2 === 1) && (plain.split("'").length % 2 === 1);
}

// Tells whether the position stands behind a "//" on its line. A "//" in a
// string or a URL does not start a comment.
function inLineComment(text, index) {
  const line = text.slice(text.lastIndexOf('\n', index - 1) + 1, index);
  const slashes = /\/\//g;
  let found;
  while ((found = slashes.exec(line)) !== null) {
    if (line[found.index - 1] !== ':' && outsideString(line.slice(0, found.index))) { return true; }
  }
  return false;
}

// Tells whether the position lies in a JavaScript comment: behind "//" on
// its line or between "/*" and "*/". A "/*" in a string or in a line
// comment, like "//***", does not start one.
function inComment(text, index) {
  if (inLineComment(text, index)) { return true; }
  const closed = text.lastIndexOf('*/', index);
  let open = text.lastIndexOf('/*', index);
  while (open >= 0 && open > closed) {
    const line = text.slice(text.lastIndexOf('\n', open - 1) + 1, open);
    if (outsideString(line) && !inLineComment(text, open) && text[open - 1] !== '/') { return true; }
    open = (open === 0) ? -1 : text.lastIndexOf('/*', open - 1);
  }
  return false;
}

// Counts the matches of a pattern outside of comments.
function countMatches(text, pattern) {
  let count = 0;
  let found;
  while ((found = pattern.exec(text)) !== null) {
    if (!inComment(text, found.index)) { count++; }
  }
  return count;
}

// Counts the synchronous requests in the text of one source file.
function scanText(text) {
  const counts = { homematic: 0, prototype: 0, jquery: 0, xhr: 0 };
  const call = /(?<![\w.$])homematic\s*\(/g;
  let match;
  while ((match = call.exec(text)) !== null) {
    if (inComment(text, match.index)) { continue; }
    // "homematic = function(method, params, callback)" is its definition.
    if (/=\s*function\s*$/.test(text.slice(Math.max(0, match.index - 20), match.index))) { continue; }
    // without a callback, or with "undefined" in its place
    const args = splitArguments(text, call.lastIndex);
    if (args.length < 3 || args[2] === 'undefined' || args[2] === 'void 0') { counts.homematic++; }
  }
  counts.prototype = countMatches(text, /\basynchronous\s*:\s*false\b/g);
  counts.jquery = countMatches(text, /\basync\s*:\s*false\b/g);
  // xhr.open(method, url, false)
  const open = /\.open\s*\(/g;
  while ((match = open.exec(text)) !== null) {
    if (inComment(text, match.index)) { continue; }
    const args = splitArguments(text, open.lastIndex);
    if (args.length >= 3 && args[2] === 'false') { counts.xhr++; }
  }
  return counts;
}

function listFiles(dir, files) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { listFiles(file, files); }
    else if (EXTENSIONS.includes(path.extname(entry.name))) { files.push(file); }
  }
  return files;
}

// Returns { "<file below src/webui>": { kind: count, ... } } for all files
// with at least one synchronous request.
function scan() {
  const result = {};
  for (const root of ROOTS) {
    for (const file of listFiles(path.join(WEBUI, root), [])) {
      const name = path.relative(WEBUI, file).split(path.sep).join('/');
      if (SKIP.some((pattern) => pattern.test(name))) { continue; }
      const counts = scanText(fs.readFileSync(file, 'latin1'));
      const found = {};
      for (const kind of KINDS) { if (counts[kind] > 0) { found[kind] = counts[kind]; } }
      if (Object.keys(found).length > 0) { result[name] = found; }
    }
  }
  return Object.fromEntries(Object.keys(result).sort().map((name) => [name, result[name]]));
}

function totals(result) {
  const sum = { homematic: 0, prototype: 0, jquery: 0, xhr: 0, files: Object.keys(result).length };
  for (const counts of Object.values(result)) {
    for (const kind of KINDS) { sum[kind] += counts[kind] || 0; }
  }
  return sum;
}

function readBaseline() {
  return JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
}

module.exports = { BASELINE, KINDS, countArguments, inComment, splitArguments, readBaseline, scan, scanText, totals };

if (require.main === module) {
  const result = scan();
  if (process.argv.includes('--update')) {
    fs.writeFileSync(BASELINE, JSON.stringify(result, null, 1) + '\n');
  }
  if (process.argv.includes('--files')) {
    for (const [name, counts] of Object.entries(result)) {
      console.log(name + ': ' + KINDS.filter((k) => counts[k]).map((k) => k + ' ' + counts[k]).join(', '));
    }
  }
  console.log(JSON.stringify(totals(result)));
}
