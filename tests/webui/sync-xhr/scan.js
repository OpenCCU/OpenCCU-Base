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
  const templates = [];  // depth at each "${" of a template literal the scan is in
  for (let i = start; i < text.length && depth > 0; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (quote !== null) {
      current += c;
      if (c === '\\') {
        if (escaped && next === quote) { quote = null; }
        current += next;
        i++;
      } else if (quote === '`' && c === '$' && next === '{') {
        // an expression in the template, which may hold templates itself
        templates.push(depth);
        depth++;
        quote = null;
        current += next;
        i++;
      } else if (!escaped && c === quote) { quote = null; }
      continue;
    }
    if (c === '}' && templates.length > 0 && templates[templates.length - 1] === depth - 1) {
      templates.pop();
      depth--;
      quote = '`';
      escaped = false;
      current += c;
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

// Returns the ranges [start, end) of the JavaScript comments of a text:
// behind "//" up to the end of the line and between "/*" and "*/". Strings,
// template literals and regular expressions are skipped, so a "//" or "/*"
// in one of them, like in a URL, does not start a comment. A string ends at
// the end of its line at the latest: the sources also hold Tcl, HTML and
// plain text, where a single quote does not open a string.
function commentRanges(text) {
  const ranges = [];
  let quote = null;
  let last = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '\n') { quote = null; last = ''; continue; }
    if (quote !== null) {
      if (c === '\\') { i++; } else if (c === quote) { quote = null; last = c; }
      continue;
    }
    if (c === '/' && next === '/' && text[i - 1] !== ':') {
      let end = text.indexOf('\n', i);
      if (end < 0) { end = text.length; }
      ranges.push([i, end]);
      i = end - 1;
      continue;
    }
    // not a path with a wildcard, like "/tmp/*" in Tcl
    if (c === '/' && next === '*' && !/[\w./-]/.test(text[i - 1] || ' ')) {
      let end = text.indexOf('*/', i + 2);
      end = (end < 0) ? text.length : end + 2;
      ranges.push([i, end]);
      i = end - 1;
      last = '';
      continue;
    }
    if (c === '/' && (last === '' || '(,=:[!&|?{};'.includes(last))) {
      const end = regexEnd(text, i);
      if (end > i) { i = end; last = '/'; continue; }
    }
    if (c === '\\' && (next === '"' || next === "'")) { i++; last = next; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (!/\s/.test(c)) { last = c; }
  }
  return ranges;
}

// Tells whether the position lies in a JavaScript comment.
let rangesOf = { text: null, ranges: [] };
function inComment(text, index) {
  if (rangesOf.text !== text) { rangesOf = { text, ranges: commentRanges(text) }; }
  let low = 0;
  let high = rangesOf.ranges.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const [start, end] = rangesOf.ranges[mid];
    if (index < start) { high = mid - 1; } else if (index >= end) { low = mid + 1; } else { return true; }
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

// (one white space character or one comment per repetition, and a comment
// ends at its first "*/": the pattern cannot split a gap in several ways)
const GAP = '(?:\\s|/\\*(?:[^*]|\\*(?!/))*\\*/)*';

// Counts the synchronous requests in the text of one source file.
function scanText(text) {
  const counts = { homematic: 0, prototype: 0, jquery: 0, xhr: 0 };
  // GAP: white space and comments between two tokens
  const call = new RegExp('(?<![\\w.$])homematic' + GAP + '\\(', 'g');
  let match;
  while ((match = call.exec(text)) !== null) {
    if (inComment(text, match.index)) { continue; }
    // "homematic = function(method, params, callback)" is its definition.
    if (/=\s*function\s*$/.test(text.slice(Math.max(0, match.index - 20), match.index))) { continue; }
    // without a callback, or with "undefined" in its place
    const args = splitArguments(text, call.lastIndex);
    if (args.length < 3 || args[2] === 'undefined' || args[2] === 'void 0') { counts.homematic++; }
  }
  counts.prototype = countMatches(text, new RegExp('\\basynchronous' + GAP + ':' + GAP + 'false\\b', 'g'));
  counts.jquery = countMatches(text, new RegExp('\\basync' + GAP + ':' + GAP + 'false\\b', 'g'));
  // xhr.open(method, url, false)
  const open = new RegExp('\\.open' + GAP + '\\(', 'g');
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
