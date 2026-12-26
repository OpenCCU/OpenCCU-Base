#!/usr/bin/env node
// Tests for the print view of the WebUI, src/webui/www/webui/js/common/print.js
// (isePrint) with its ReGa part in src/webui/rega/www/esp/programs.fn and the
// footer buttons of the printed pages.
// Run with: node --test tests/webui/test-print.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..', 'src', 'webui');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'latin1').replace(/\r\n/g, '\n');

const PRINT_JS = read('www/webui/js/common/print.js');
const PROGRAMS_FN = read('rega/www/esp/programs.fn');
const PROGRAMS_HTM = read('rega/www/esp/programs.htm');
// all text files of a language
const langTexts = (lang) => fs.readdirSync(path.join(ROOT, 'www/webui/js/lang', lang))
  .map((file) => read('www/webui/js/lang/' + lang + '/' + file)).join('\n');
const LANG = {de: langTexts('de'), en: langTexts('en')};

// isePrint without a page: the module only uses the DOM when it prints
function loadPrint() {
  const context = {window: {}, document: {}};
  vm.runInNewContext(PRINT_JS + '\nthis.isePrint = isePrint;', context);
  return context.isePrint;
}

// a function of print.js that is not exported, with the given globals
function printFunction(name, globals) {
  const match = PRINT_JS.match(new RegExp('\\n  function ' + name + '\\([\\s\\S]*?\\n  }\\n'));
  assert.ok(match, name + ' not found');
  const context = Object.assign({}, globals);
  vm.runInNewContext(match[0] + '\nthis.fn = ' + name + ';', context);
  return context.fn;
}

function langValue(lang, key) {
  const match = LANG[lang].match(new RegExp('"' + key + '"\\s*:\\s*"([^"]*)"'));
  return match ? unescape(match[1]) : undefined;
}

test('a script is shown with the number of lines chosen', () => {
  const isePrint = loadPrint();
  assert.deepEqual({...isePrint.limitScript('a\nb\nc\n', null)}, {text: 'a\nb\nc', more: 0});
  assert.deepEqual({...isePrint.limitScript('a\r\nb\r\nc', 2)}, {text: 'a\nb', more: 1});
  assert.deepEqual({...isePrint.limitScript('a\nb', 0)}, {text: '', more: 2});
  assert.deepEqual({...isePrint.limitScript('x\n', 1)}, {text: 'x', more: 0});
});

test('an empty or invalid number of script lines shows all lines', () => {
  const isePrint = loadPrint();
  assert.equal(isePrint.parseLines(''), null);
  assert.equal(isePrint.parseLines('-1'), null);
  assert.equal(isePrint.parseLines('abc'), null);
  assert.equal(isePrint.parseLines('0'), 0);
  assert.equal(isePrint.parseLines('5'), 5);
  // (only a whole number of digits: no sign, fraction or exponent)
  assert.equal(isePrint.parseLines(' 7 '), 7);
  assert.equal(isePrint.parseLines('-0.5'), null);
  assert.equal(isePrint.parseLines('-0'), null);
  assert.equal(isePrint.parseLines('1e2'), null);
  assert.equal(isePrint.parseLines('2.5'), null);
});

test('the lines of a time module insert their values into the text', () => {
  const texts = {
    lblPrintTmMonthlyWeekday: langValue('de', 'lblPrintTmMonthlyWeekday'),
    lblPrintTmValidEndCount: langValue('de', 'lblPrintTmValidEndCount'),
    timeModuleSelectSerialPatternFirst: 'ersten',
    timeModuleLblSelSerialPatternMonday: 'Montag',
  };
  const translateString = (s) => s.replace(/\$\{([^\s}]+)\}/g, (all, key) => (texts[key] === undefined ? key : texts[key]));
  const timeLine = printFunction('timeLine', {translateString});
  assert.equal(timeLine('${lblPrintTmMonthlyWeekday}\t${timeModuleSelectSerialPatternFirst}\t${timeModuleLblSelSerialPatternMonday}\t2'),
    'monatlich, jeden ersten Montag jedes 2. Monats');
  assert.equal(timeLine('${lblPrintTmValidEndCount}\t06.12.2026\t10'), 'Beginn: 06.12.2026, endet nach 10 Terminen');
});

test('the ESP actions of the print view call their ReGa functions', () => {
  for (const [action, fn] of [['PrintPrograms', 'WritePrintPrograms'], ['PrintScript', 'PrintScript'], ['PrintTimeModule', 'PrintTimeModule']]) {
    assert.ok(PROGRAMS_HTM.includes('if( action == "' + action + '" ) { Call("programs.fn::' + fn + '()"); }'), action);
    assert.ok(PROGRAMS_FN.includes('function ::' + fn + '()'), fn);
    assert.ok(PRINT_JS.includes('"' + action + '"') || PRINT_JS.includes('action: "' + action + '"') || PRINT_JS.includes('\\"' + action + '\\"'), action + ' in print.js');
  }
});

test('the ReGa functions only print programs, script activities and time modules', () => {
  const body = (name) => PROGRAMS_FN.slice(PROGRAMS_FN.indexOf('function ::' + name + '()'), PROGRAMS_FN.indexOf('\n}\n', PROGRAMS_FN.indexOf('function ::' + name + '()')));
  assert.match(body('WritePrintPrograms'), /IsTypeOf\( OT_PROGRAM \)/);
  // (the program list without editor copies)
  assert.match(body('WritePrintPrograms'), /ProgramCopyID\(\) != ID_ERROR/);
  assert.match(body('PrintScript'), /DestinationValueType\(\) == ivtString/);
  assert.match(body('PrintTimeModule'), /Type\(\) == OT_CALENDARDP/);
  // (a found object is marked, so that print.js tells a missing one from an empty script)
  assert.match(body('PrintScript'), /Write\( "\|"#oPrintSD\.DestinationValue\(\)/);
  assert.match(body('PrintTimeModule'), /Write\( "\|" \);/);
  assert.ok(PRINT_JS.includes('var FOUND_MARK = "|";'));
});

test('the texts of the print view exist in German and English', () => {
  const keys = new Set();
  for (const source of [PRINT_JS, PROGRAMS_FN.slice(PROGRAMS_FN.indexOf('function ::WritePrintPrograms()'))]) {
    for (const match of source.matchAll(/translateKey\("(\w+)"\)|\$\{((?:lblPrint|footerBtnPrint|timeModule|thProgram|lblSystemIntern|lblExecuteOnStartup|thName|thDescription)\w*)\}/g)) {
      keys.add(match[1] || match[2]);
    }
  }
  assert.ok(keys.size > 20, 'keys found: ' + keys.size);
  for (const key of keys) {
    for (const lang of ['de', 'en']) {
      assert.notEqual(langValue(lang, key), undefined, key + ' (' + lang + ')');
    }
  }
});

test('the printed pages have a print button', () => {
  assert.match(read('rega/www/pages/tabs/admin/views/programlist.htm'), /onclick='PrintProgramList\(\);'/);
  assert.match(read('rega/www/pages/tabs/admin/views/programs.htm'), /onclick='isePrint\.program\(/);
  for (const cgi of ['ic_linkpeerlist.cgi', 'ic_setprofiles.cgi', 'ic_deviceparameters.cgi']) {
    assert.match(read('www/config/' + cgi), /onclick='isePrint\.page\(\);'/, cgi);
  }
  assert.ok(read('rega/www/pages/index.htm').includes('<script type="text/javascript" src="/webui/js/common/print.js"></script>'));
});

test('elements that the printed page does not show are left out', () => {
  // (a copy of the page and the page: same elements in the same order)
  const element = (tag, display) => ({tagName: tag, display, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; }});
  const shown = [element('TD', 'table-cell'), element('TD', 'none'), element('STYLE', 'none'), element('TABLE', 'none')];
  const copy = shown.map((elem) => element(elem.tagName));
  const view = {getComputedStyle: (elem) => ({display: elem.display})};
  const source = {ownerDocument: {defaultView: view}, querySelectorAll: () => shown};
  const root = {querySelectorAll: () => copy};
  const markHidden = printFunction('markHidden', {HIDDEN_ATTR: 'data-ise-print-hidden', KEEP_HIDDEN_TAGS: ['STYLE']});
  markHidden(root, source);
  assert.deepEqual(copy.map((elem) => 'data-ise-print-hidden' in elem.attrs), [false, true, false, true]);
  // (a copy that differs from the page is not marked)
  const other = shown.slice(1).map((elem) => element(elem.tagName));
  markHidden({querySelectorAll: () => other}, source);
  assert.ok(other.every((elem) => !('data-ise-print-hidden' in elem.attrs)));
  // (the page print marks before it converts the fields and removes afterwards)
  const printPage = PRINT_JS.slice(PRINT_JS.indexOf('function printPage()'));
  assert.ok(printPage.indexOf('markHidden(copy, source)') < printPage.indexOf('convertFields(content, source)'));
  assert.ok(printPage.indexOf('convertFields(content, source)') < printPage.indexOf('removeHidden(content)'));
});

test('the bar of the print view has buttons, usable with the keyboard', () => {
  const openWindow = PRINT_JS.slice(PRINT_JS.indexOf('function openWindow('), PRINT_JS.indexOf('function showContent('));
  assert.match(openWindow, /<button type=\\"button\\" id=\\"isePrintClose\\"/);
  // (the print button stays disabled until the content is shown)
  assert.match(openWindow, /<button type=\\"button\\" id=\\"isePrintButton\\"[^;]*disabled=\\"disabled\\"/);
  assert.ok(!/<div id=\\"isePrint(Close|Button)\\"/.test(openWindow));
  assert.match(PRINT_JS.slice(PRINT_JS.indexOf('function showContent(')), /printButton\.disabled = false;/);
  // (print() is called only after the click has been handled)
  assert.match(openWindow, /id=\\"isePrintButton\\"[^>]*onclick=\\"setTimeout\(function \(\) \{ window\.print\(\); \}, 0\);\\"/);
  assert.ok(!/win\.print\(\)/.test(PRINT_JS));
});

test('a missing program makes the print incomplete, the description is encoded', () => {
  const printPrograms = PRINT_JS.slice(PRINT_JS.indexOf('function printPrograms('), PRINT_JS.indexOf('function printPage('));
  assert.match(printPrograms, /requested = ids\.length;/);
  assert.match(printPrograms, /programs\.length === requested/);
  const body = PROGRAMS_FN.slice(PROGRAMS_FN.indexOf('function ::WritePrintPrograms()'), PROGRAMS_FN.indexOf('function ::PrintTimeModule()'));
  assert.match(body, /oPrintPrg\.PrgInfo\(\)\.HtmlEncode\(\)/);
  assert.match(body, /oPrintPrg\.Name\(\)\.HtmlEncode\(\)/);
});

test('the print view only reads the programs: the rule includes leave out their corrections', () => {
  // (the print view of the program list renders the stored programs, the editor its copy)
  const loadRules = PRINT_JS.slice(PRINT_JS.indexOf('function loadRules('), PRINT_JS.indexOf('function runTasks('));
  assert.match(loadRules, /pb \+= "string ruleReadOnly = \\"1\\";";/);
  const esp = (file) => read('rega/www/esp/' + file);
  const guarded = (source, setter) => {
    // (setter calls only: with an argument)
    const lines = source.split('\n').filter((line) => line.includes(setter) && !line.includes(setter + ')'));
    assert.ok(lines.length > 0, setter);
    for (const line of lines) {
      assert.match(line, /!system\.IsVar\("ruleReadOnly"\)/, line.trim());
    }
  };
  guarded(esp('sico.inc'), 'oSC.ConditionType(');
  guarded(esp('sico.inc'), 'oSC.ConditionType2(');
  assert.match(esp('side.inc'), /if\( \(!bFound\) && \(iFirstID != ID_ERROR\) && \(!system\.IsVar\("ruleReadOnly"\)\) \)\n\s*\{\n\s*oSD\.DestinationDP\( iFirstID \);/);
  assert.match(esp('rule.inc'), /if\( \(sSingleIndex > 1\) && \(!system\.IsVar\("ruleReadOnly"\)\) \)\n\s*\{\n\s*oSC\.OperatorType\(/);
  // (the options of the trigger show the value used, not the stored one that is not corrected)
  assert.ok(!/if\( oSC\.ConditionType2\(\) == /.test(esp('sico.inc')));
});
