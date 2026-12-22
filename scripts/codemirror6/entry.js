import {EditorState, Prec, StateEffect, StateField} from "@codemirror/state";
import {Decoration, EditorView, ViewPlugin, highlightSpecialChars, keymap} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
  indentWithTab,
  insertTab
} from "@codemirror/commands";
import {bracketMatching, foldCode, foldGutter, foldKeymap, foldService, indentUnit, syntaxHighlighting, defaultHighlightStyle, HighlightStyle} from "@codemirror/language";
import {closeBrackets, closeBracketsKeymap, autocompletion, startCompletion, completeAnyWord, pickedCompletion} from "@codemirror/autocomplete";
import {highlightSelectionMatches, search, searchKeymap, openSearchPanel} from "@codemirror/search";
import {forEachDiagnostic, linter, lintGutter, setDiagnostics, setDiagnosticsEffect} from "@codemirror/lint";
import {findBracePairs, findReGaObjects, findReGaObjectString, findReGaWarnings, startsAt, toReGaString} from "./rega-lint.mjs";
import {lineNumbers, highlightActiveLineGutter} from "@codemirror/view";
import {StreamLanguage} from "@codemirror/language";
import {clike} from "@codemirror/legacy-modes/mode/clike";
import {tags} from "@lezer/highlight";

function wordSet(value) {
  const words = Array.isArray(value) ? value.join(" ") : value;
  const out = {};
  for (const word of words.split(/\s+/)) {
    if (word) {
      out[word] = true;
    }
  }
  return out;
}

// A string up to its delimiter, which may continue on the next lines
// (state.tokenize carries it there); with escapes, "\" escapes the next
// character.
function regaString(delimiter, escapes) {
  const tokenize = (stream, state) => {
    let ch;
    while ((ch = stream.next()) != null) {
      if (escapes && ch === "\\") {
        stream.next();
      } else if (ch === delimiter) {
        state.tokenize = null;
        return "string";
      }
    }
    state.tokenize = tokenize;
    return "string";
  };
  return tokenize;
}
const QUOTE_STRING = regaString("'", true);
const CARET_STRING = regaString("^", false);

const REGA_MODE = clike({
  name: "clike",
  keywords: wordSet("if while foreach return quit else elseif break continue Call Write WriteLine WriteURL WriteXML WriteHTML Debug Dump"),
  types: wordSet("var boolean integer real string time object idarray xml"),
  blockKeywords: wordSet("if while foreach else elseif"),
  defKeywords: wordSet("system dom root devices channels datapoints structure scheduler xmlrpc interfaces tcap web"),
  atoms: wordSet([
    "null true false currenttime localtime on off up down higher lower",
    "M_E M_LOG2E M_LOG10E M_LN2 M_LN10 M_PI M_PI_2 M_PI_4 M_1_PI M_2_PI",
    "M_2_SQRTPI M_SQRT2 M_SQRT1_2",
    "OT_NONE OT_OBJECT OT_ENUM OT_ROOT OT_DOM OT_DEVICE OT_DEVICES OT_MESSAGE OT_CHANNEL",
    "OT_CHANNELS OT_DP OT_DPS OT_TIMERDP OT_CALENDARDP OT_CALENDARDPS OT_MAPDP",
    "OT_VARDP OT_COMMDP OT_ALARMDP OT_IPDP OT_UPNPDP OT_KNXDP OT_OCEANDP OT_RFDP",
    "OT_IRDP OT_HSSDP OT_HISTORYDP OT_USER OT_USERS OT_SCHEDULER OT_USERPAGE",
    "OT_INTERFACE OT_INTERFACES OT_PROGRAM OT_SMTPSRV OT_POPCLIENT OT_RULE",
    "OT_RULES OT_CONDITION OT_SINGLECONDITION OT_DESTINATION OT_SINGLEDESTINATION",
    "OT_UIDATA OT_FAVORITE OT_XMLNODE OT_XMLNODES OT_ALL",
    "etUnknown etRooms etRoom etFunctions etFunction etFavorites etFavorite",
    "etStructure etLinks etScenes etCircuits etContacts etAlarms etAlarmMaps",
    "etUserPages etHistoryDPs etUPnP etEnocean etRF etIR etUsers etPrograms",
    "etPresenceSimulation etViewObjects etMessages etInterfaces etUIData",
    "etSystemVars etServices etRules etCalendarDPs etXmlNodes",
    "ID_DOM ID_ROOT ID_DEVICES ID_CHANNELS ID_DATAPOINTS ID_STRUCTURE ID_USERS",
    "ID_USERPAGES ID_INTERFACES ID_VALUE_EVENTING ID_EVENTING ID_GW_DEVICE",
    "ID_GW_CHANNEL ID_GW_DATAPOINT ID_PROGRAMS ID_HISTORYDPS ID_SMTPSERVER",
    "ID_POPCLIENT ID_PRESENCE_SIMULATION ID_GATEWAYCONFIG ID_RUNTIMECONFIG",
    "ID_WEBCONFIG ID_CHANNEL_STATE_VARIABLES ID_CHANNEL_COMMUNICATION",
    "ID_CHN_COM_DP_SMS ID_CHN_COM_DP_EMAIL ID_SYSTEM_VARIABLES ID_SERVICES",
    "ID_VIEW_OBJECTS ID_MESSAGES ID_UI_DATAS ID_RULES ID_CALENDARDPS",
    "ID_CONDITIONS ID_SCONDITIONS ID_DESTINATIONS ID_SDESTINATIONS",
    "ID_IP_DP_GW ID_GW_SYSALARM ID_GW_SYSSERVICE ID_INTERNALCHANNEL",
    "ID_ROOMS ID_FUNCTIONS ID_FAVORITES ID_LINKS ID_SCENES ID_CIRCUITS",
    "ID_CONTACTS ID_ALARM_MAPS ID_ALARMS ID_UPNP ID_UPNP_BEGIN ID_UPNP_DISCOVER",
    "ID_ENOCEAN ID_RF ID_SERVER_DP ID_PRESENT ID_ERROR",
    "pppNone pppServer pppClient",
    "ictUnknown ictBinaryTrigger ictBinarySensor ictBinaryActuator ictDimmingSensor",
    "ictDimmingActuator ictShutterSensor ictShutterActuator ictBitMask ictHeating",
    "ictTimeServer ictTimeClient ictMessage ictScalingSensor ictScalingActuator",
    "ictFloatSensor ictFloatActuator ictHSS ictDoorWindowContact ictSmokeDetector",
    "ictWaterDetector ictMotionDetector ictWeatherStation ictStateVariables",
    "ictCommunication ictBlindActuator ictHSSBinaryActuator ictHSSDimmingActuator",
    "ictInput ictMaintenance ictCentralMaintenance ictVirtualKey ictKey",
    "ictHSSListener ictHSSKeyMatic ictHSSWinMatic ictHSSBlind ictHSSDoorWindowContact",
    "ictHSSWindowRotarySensor",
    "ivtEmpty ivtNull ivtBinary ivtToggle ivtFloat ivtRelScaling ivtScaling",
    "ivtByte ivtWord ivtDWord ivtBitMask ivtDate ivtTime ivtDateTime ivtString",
    "ivtSceneNumber ivtInteger ivtObjectId ivtSystemId ivtCurrentValue ivtCurrentDateTime",
    "ivtCurrentDate ivtCurrentTime ivtSunrise ivtSunset ivtDelay ivtCalMonthly",
    "ivtCalYearly ivtCalOnce ivtCalDaily ivtCalWeekly ivtDeviceId ivtSpecialValue",
    "istGeneric istSwitch istBool istEnable istStep istUpDown istAlarm istOpenClose",
    "istStopStart istState istPresent istByteCounter istCharAscii istChar8859",
    "istWordCounter istDWordCounter istTemperature istVelocity istLux",
    "istDegree istValueS istValueU istSMS istEMail istStopStart istByteUCounter",
    "istIntUCounter istPercent istHumidity istAction istEnum",
    "OPERATION_NONE OPERATION_READ OPERATION_WRITE OPERATION_EVENT OPERATION_ALL",
    "ttOnce ttDaily ttWeekdays ttPeriodic ttCalWeekly ttCalMonthly ttCalYearly",
    "ttCalOnce ttCalDaily",
    "sotNone sotSunrise sotBeforeSunrise sotAfterSunrise sotSunset sotBeforeSunset",
    "sotAfterSunset",
    "mtNone mtLink mtScene mtCircuit",
    "ctNone ctSMTP ctSMTPvisaSOAP ctSMSviaSOAP ctMMSviaSOAP ctMSGviaSOAP",
    "atGeneric atEmergency atFire atBurglary atSystem atService",
    "asNone asOncoming asReceipted",
    "iulNone iulGuest iulUser iulMainuser iulAdmin iulOtherThanAdmin",
    "dwcAuto dwcPDA dwcHandy dwcPC",
    "iarNone iarRead iarWrite iarCreate iarChange iarExecute iarFullAccess",
    "OPERATOR_NONE OPERATOR_AND OPERATOR_OR OPERATOR_XOR",
    "iufNone iufVisible iufInternal iufReadyState iufOperated iufVirtualChn",
    "iufReadable iufWriteable iufEventable iufAll",
    "soAsc soDesc stAlpha stNatural"
  ]),
  multiLineStrings: true,
  indentStatements: false,
  indentSwitch: false,
  isOperatorChar: /[+\-*&%=<>!?|/#:@]/,
  modeProps: {closeBrackets: {pairs: "()[]{}\"\"", triples: "\""}},
  hooks: {
    "@": function(stream) {
      stream.eatWhile(/[0-9 :-]/);
      return "meta";
    },
    "\"": function(stream) {
      if (!stream.match("\"\"")) {
        return false;
      }
      let ch;
      while ((ch = stream.next()) != null) {
        if (ch === "\"" && stream.eat("\"")) {
          break;
        }
      }
      return "string";
    },
    // strings as in scanCode() of rega-lint.mjs, also over several lines
    "'": QUOTE_STRING,
    "^": CARET_STRING,
    "=": function(stream) {
      if (stream.eat(">")) {
        return "operator";
      }
      return false;
    },
    token: function(_stream, state, style) {
      if ((style === "variable" || style === "type") && state.prevToken === ".") {
        return "variable-2";
      }
      return style;
    },
    // a comment as in isCommentStart(): "!" where a statement can begin (at
    // the start of the script or behind ";", "{" or "}", also on an earlier
    // line; prevToken skips comments), with or without a space behind it.
    // Elsewhere "!" is the negation, also with a space ("if (! b)").
    "!": function(stream, state) {
      const statementStart = state.prevToken === null || [";", "{", "}"].includes(state.prevToken);
      if (stream.peek() === "=" || !statementStart) {
        return false;
      }
      stream.skipToEnd();
      return "comment";
    },
    // ReGa only knows "!" comments: "/" is always the division operator and
    // never starts a C comment ("//", "/* */") as in clike.
    "/": function() {
      return "operator";
    }
  }
});

// clike announces "//" and "/* */" as comment tokens, which the comment
// commands of CodeMirror would insert: ReGa only knows the line comment "!"
// (see toggleReGaComment for Mod-/).
const REGA_LANGUAGE = StreamLanguage.define({
  ...REGA_MODE,
  languageData: {...REGA_MODE.languageData, commentTokens: {line: "!"}}
});

// Characters that a ReGa script shows as a placeholder besides the invisible
// ones of highlightSpecialChars(): the non-breaking space, which looks like a
// space but is none (e.g. in a script copied from a web page).
const REGA_SPECIAL_CHARS = /\u00a0/;

const FULLSCREEN_CLASS = "cm6-fullscreen";
const REGA_HIGHLIGHT_STYLE = HighlightStyle.define([
  {tag: tags.keyword, color: "#708"},
  {tag: tags.atom, color: "#219"},
  {tag: tags.typeName, color: "#085"},
  {tag: tags.string, color: "#a11"},
  {tag: tags.comment, color: "#a50"}
]);

// Pairs of multi-line braces of a ReGa script, outside of comments and
// strings, computed once per document (fold queries come for every line).
const braceCache = new WeakMap();

function bracePairs(doc) {
  let pairs = braceCache.get(doc);
  if (pairs) {
    return pairs;
  }

  // strings and comments as in the warnings, see scanCode() of rega-lint.mjs
  pairs = findBracePairs(doc.toString())
    .filter((pair) => doc.lineAt(pair.open).number !== doc.lineAt(pair.close).number);
  pairs.sort((a, b) => a.open - b.open);
  braceCache.set(doc, pairs);
  return pairs;
}

function foldReGaBraces(state, lineStart, lineEnd) {
  const pair = bracePairs(state.doc).find((entry) => entry.open >= lineStart && entry.open < lineEnd);
  return pair ? {from: pair.open + 1, to: pair.close} : null;
}

// Indentation guides of a ReGa script: one guide per multi-line brace pair
// (see bracePairs), in the indentation column of the line that opens the
// block, from the line after the opening brace to the line before the closing
// one. A guide is only drawn on blank lines and on lines indented further than
// the guide, so it never crosses text. The guides of all lines are computed
// once per document; scrolling only picks those of the visible lines.
const INDENT_GUIDE_CLASS = "cm-rega-indent-guide";
const INDENT_GUIDE_OFFSET = "0.5ch";
const INDENT_GUIDE_WIDTH = "1px";
const indentGuideCache = new WeakMap();

function indentColumn(text, tabSize) {
  let column = 0;
  for (const ch of text) {
    if (ch === " ") {
      ++column;
    } else if (ch === "\t") {
      column += tabSize - column % tabSize;
    } else {
      break;
    }
  }
  return column;
}

function indentGuideLayer(column) {
  const left = `calc(${column}ch + ${INDENT_GUIDE_OFFSET})`;
  const right = `calc(${column}ch + ${INDENT_GUIDE_OFFSET} + ${INDENT_GUIDE_WIDTH})`;
  return `linear-gradient(to right, transparent ${left}, var(--rega-indent-guide) ${left}, ` +
    `var(--rega-indent-guide) ${right}, transparent ${right})`;
}

// Line decorations by line number (no entry: no guide on that line).
function indentGuideMarks(doc, tabSize) {
  const cached = indentGuideCache.get(doc);
  if (cached && cached.tabSize === tabSize) {
    return cached.marks;
  }

  // Indentation column by line number, null for blank lines.
  const indents = [null];
  for (const text of doc.iterLines()) {
    indents.push(/\S/.test(text) ? indentColumn(text, tabSize) : null);
  }

  const columns = [];
  for (const pair of bracePairs(doc)) {
    const open = doc.lineAt(pair.open).number;
    const close = doc.lineAt(pair.close).number;
    const column = indents[open];
    for (let line = open + 1; line < close; ++line) {
      if (indents[line] !== null && indents[line] <= column) {
        continue;
      }
      const lineColumns = columns[line] || (columns[line] = []);
      if (!lineColumns.includes(column)) {
        lineColumns.push(column);
      }
    }
  }

  const marks = [];
  columns.forEach((lineColumns, line) => {
    const layers = lineColumns.sort((a, b) => a - b).map(indentGuideLayer).join(", ");
    marks[line] = Decoration.line({
      class: INDENT_GUIDE_CLASS,
      attributes: {style: `--rega-indent-layers: ${layers}`}
    });
  });

  indentGuideCache.set(doc, {tabSize, marks});
  return marks;
}

function indentGuideDecorations(view) {
  const doc = view.state.doc;
  const marks = indentGuideMarks(doc, view.state.tabSize);
  const ranges = [];
  let lastLine = 0;
  for (const {from, to} of view.visibleRanges) {
    const last = doc.lineAt(to).number;
    for (let line = Math.max(doc.lineAt(from).number, lastLine + 1); line <= last; ++line) {
      if (marks[line]) {
        ranges.push(marks[line].range(doc.line(line).from));
      }
    }
    lastLine = Math.max(lastLine, last);
  }
  return Decoration.set(ranges);
}

// While typing, the guides only move with the text (mapped through the
// changes, which costs nothing however long the script is); they are computed
// anew once typing has paused for INDENT_GUIDE_DELAY ms. Until then a new
// brace or a new line in a block shows its guide only after the pause.
const INDENT_GUIDE_DELAY = 300;
const refreshIndentGuides = StateEffect.define();

const regaIndentGuides = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.timer = null;
    this.decorations = indentGuideDecorations(view);
  }

  update(update) {
    if (update.transactions.some((tr) => tr.effects.some((effect) => effect.is(refreshIndentGuides)))) {
      this.decorations = indentGuideDecorations(update.view);
    } else if (update.docChanged) {
      this.decorations = this.decorations.map(update.changes);
      this.schedule();
    } else if (update.viewportChanged && this.timer === null) {
      this.decorations = indentGuideDecorations(update.view);
    }
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.view.dispatch({effects: refreshIndentGuides.of(null)});
    }, INDENT_GUIDE_DELAY);
  }

  destroy() {
    clearTimeout(this.timer);
  }
}, {decorations: (plugin) => plugin.decorations});

// Mod-/ in a ReGa script: comments the selected lines with "! " in the column
// of the least indented one, or removes the "! " again when all of them are
// comments. Unlike the comment command of CodeMirror, only "! " counts as a
// comment: a "!" without a following space is the negation ("!flag").
const REGA_COMMENT = "! ";

function toggleReGaComment(view) {
  const state = view.state;
  if (state.readOnly) {
    return false;
  }

  // Lines of all selections, without a last line the selection only touches
  // at its start.
  const lines = [];
  let lastLine = 0;
  for (const range of state.selection.ranges) {
    for (let pos = range.from; pos <= range.to;) {
      const line = state.doc.lineAt(pos);
      if (line.number > lastLine && (range.empty || range.to > line.from)) {
        lastLine = line.number;
        lines.push({
          line,
          indent: /^\s*/.exec(line.text)[0].length,
          blank: !/\S/.test(line.text)
        });
      }
      pos = line.to + 1;
    }
  }

  // Blank lines are skipped, unless there is nothing else.
  const filled = lines.filter((entry) => !entry.blank);
  const targets = filled.length ? filled : lines;
  const isComment = (entry) => startsAt(entry.line.text, REGA_COMMENT, entry.indent);

  let changes;
  if (filled.length && filled.every(isComment)) {
    changes = filled.map((entry) => {
      const from = entry.line.from + entry.indent;
      return {from, to: from + REGA_COMMENT.length};
    });
  } else {
    const indent = Math.min(...targets.map((entry) => entry.indent));
    changes = targets.map((entry) => ({from: entry.line.from + indent, insert: REGA_COMMENT}));
  }

  // Keep a cursor at the place of an inserted "! " behind it.
  const changeSet = state.changes(changes);
  view.dispatch(state.update({
    changes: changeSet,
    selection: state.selection.map(changeSet, 1),
    scrollIntoView: true,
    userEvent: "input.comment"
  }));
  return true;
}

// Range of the error a script check reports at offset (see showError): from
// there to the end of the word, at least one character. A position at the end
// of a line marks the last character of that line, as ReGa often reports an
// error only behind the token that caused it. On an empty line the range is
// empty, which @codemirror/lint shows as a point.
const ERROR_WORD_CHAR = /\w/;

function errorRange(doc, offset) {
  const line = doc.lineAt(offset);
  let from = offset;
  if (from >= line.to && line.length > 0) {
    from = line.to - 1;
  }
  let to = from;
  while (to < line.to && ERROR_WORD_CHAR.test(doc.sliceString(to, to + 1))) {
    ++to;
  }
  if (to === from && from < line.to) {
    ++to;
  }
  return {from, to};
}

// The gutter marker of @codemirror/lint keeps its own position, the start of
// its line, while the marked range follows the text. A line break typed in
// front of the error would move the underline to the next line and leave the
// marker behind. So every change sets the error again at its mapped range,
// which places the marker on the line the range is on now.
const followErrorMarker = EditorState.transactionExtender.of((tr) => {
  if (!tr.docChanged) {
    return null;
  }
  const moved = [];
  forEachDiagnostic(tr.startState, (diagnostic, from, to) => {
    const newFrom = tr.changes.mapPos(from, 1);
    const newTo = Math.max(newFrom, tr.changes.mapPos(to, -1));
    moved.push(Object.assign({}, diagnostic, {from: newFrom, to: newTo}));
  });
  return moved.length ? {effects: setDiagnosticsEffect.of(moved)} : null;
});

// The error of the last syntax check (showError), kept apart from the
// diagnostics: the linter of a ReGa script sets the diagnostics anew after
// each change and adds it to its warnings. It follows the text like the
// diagnostics in followErrorMarker.
const setScriptError = StateEffect.define();
const scriptErrorField = StateField.define({
  create() {
    return null;
  },
  update(error, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setScriptError)) {
        return effect.value;
      }
    }
    if (!error || !tr.docChanged) {
      return error;
    }
    const from = tr.changes.mapPos(error.from, 1);
    return Object.assign({}, error, {from, to: Math.max(from, tr.changes.mapPos(error.to, -1))});
  }
});

// Text of a warning of findReGaWarnings() in the language of the WebUI (its
// translateKey(), see translate.lang.extension.js), else in English.
const REGA_WARNING_TEXTS = {
  nonLatin1: {key: "dialogScriptLintNonLatin1",
              text: "The CCU cannot store this character: saving replaces it by ?."},
  cComment: {key: "dialogScriptLintCComment",
             text: "ReGa only knows \"! \" as comment: \"//\" and \"/*\" are no comment here."}
};

function regaWarningText(kind) {
  const entry = REGA_WARNING_TEXTS[kind];
  if (typeof window.translateKey === "function") {
    const text = window.translateKey(entry.key);
    if (text && text !== entry.key) {
      return text;
    }
  }
  return entry.text;
}

function regaWarnings(state) {
  return findReGaWarnings(state.doc.toString()).map((warning) => ({
    from: warning.from,
    to: warning.to,
    severity: "warning",
    message: regaWarningText(warning.kind)
  }));
}

// CodeMirror 5 key names that CodeMirror 6 spells differently.
const KEY_NAMES = {Esc: "Escape"};

// Translate a CodeMirror 5 key name ("Ctrl-Q", "Esc") to CodeMirror 6
// ("Ctrl-q", "Escape"): CodeMirror 5 writes letters in upper case and names
// Shift separately, while CodeMirror 6 matches the upper case letter only
// together with Shift.
function keyName(name) {
  const parts = name.split("-");
  const last = parts.length - 1;
  return parts.map((part, index) => {
    if (index === last && /^[A-Z]$/.test(part)) {
      return part.toLowerCase();
    }
    return KEY_NAMES[part] || part;
  }).join("-");
}

function buildKeymap(extraKeys, getAdapter) {
  if (!extraKeys) {
    return [];
  }

  return Object.keys(extraKeys).map((key) => {
    const value = extraKeys[key];
    return {
      key: keyName(key),
      run(view) {
        if (typeof value === "string") {
          if (value === "autocomplete") {
            return startCompletion(view);
          }
          if (value === "findPersistent") {
            return openSearchPanel(view);
          }
          return false;
        }
        if (typeof value === "function") {
          value(getAdapter());
          return true;
        }
        return false;
      }
    };
  });
}

function docFromTextarea(textarea) {
  return textarea.value || textarea.textContent || "";
}

// Like CodeMirror 5, clip a position to the document instead of failing or
// spilling into the neighbouring line.
function asOffset(doc, pos) {
  const line = doc.line(Math.min(Math.max(pos.line + 1, 1), doc.lines));
  return line.from + Math.min(Math.max(pos.ch, 0), line.length);
}

function asPos(doc, offset) {
  const line = doc.lineAt(offset);
  return {line: line.number - 1, ch: offset - line.from};
}

// The end of the string that starts at from and has pos in it, if it is closed
// on the same line and its call ends behind it, so that a suggestion replaces
// the whole name; else pos. Read from its start: pos may be inside an escape.
function stringEnd(state, from, pos, delimiter) {
  const line = state.doc.lineAt(from);
  for (let end = from; end < line.to; ++end) {
    const ch = line.text[end - line.from];
    if (ch === "\\" && delimiter !== "^") {
      ++end;
    } else if (ch === delimiter) {
      return end >= pos && /^\s*\)/.test(line.text.slice(end - line.from + 1)) ? end : pos;
    }
  }
  return pos;
}

// Suggests the names of the objects of the CCU where a script names one (see
// findReGaObjectString), elsewhere the words of the script. names delivers
// them by callback, as a list of {name, detail, type, insert} or null:
//   loadNames(list, callback)          for dom.GetObject(), or Get() of list
//   loadDatapoints(channel, callback)  parameters of channel {list, name}
// insert is written instead of name, if given.
function objectCompletion(names) {
  return (context) => {
    const string = findReGaObjectString(context.state.doc.toString(), context.pos);
    if (!string) {
      return completeAnyWord(context);
    }
    const {from, delimiter, list, channel} = string;
    return new Promise((resolve) => {
      const done = (items) => {
        const options = [];
        for (const {name, detail, type, insert} of items || []) {
          const text = toReGaString(insert || name, delimiter);
          if (text === null) {
            continue;
          }
          // what is typed is compared with the label: the name as it is written
          // in the string, or what is inserted if the name cannot be written there
          const label = toReGaString(name, delimiter) || text;
          const displayLabel = label === name ? undefined : name;
          options.push({label, displayLabel, detail, type, apply(view, completion, start, pos) {
            const end = stringEnd(view.state, start, pos, delimiter);
            const isClosed = view.state.sliceDoc(end, end + 1) === delimiter;
            view.dispatch({
              changes: {from: start, to: end, insert: text},
              selection: {anchor: start + text.length + (isClosed ? 1 : 0)},
              userEvent: "input.complete",
              annotations: pickedCompletion.of(completion)
            });
          }});
        }
        resolve(options.length > 0 ?
          {from, options, validFor: (typed) => typed.indexOf(delimiter) < 0 && typed.indexOf("\n") < 0} : null);
      };
      if (channel) {
        names.loadDatapoints(channel, done);
      } else {
        names.loadNames(list, done);
      }
    });
  };
}

// The editor takes its text from the textarea once; the textarea is not kept
// up to date afterwards (writing the whole script into it after every change
// made typing slow with long scripts). Read the text with getValue().
function fromTextArea(textarea, options = {}) {
  const host = document.createElement("div");
  host.className = "CodeMirror";
  textarea.style.display = "none";
  textarea.parentNode.insertBefore(host, textarea.nextSibling);

  // changes of the text so far, see changeGeneration()
  let generation = 0;
  const extensions = [
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        ++generation;
      }
    }),
    history(),
    keymap.of([...defaultKeymap, ...historyKeymap, ...closeBracketsKeymap, ...searchKeymap, ...foldKeymap]),
    keymap.of([indentWithTab]),
    search({top: false}),
    bracketMatching(),
    closeBrackets(),
    autocompletion({override: [options.objectNames ? objectCompletion(options.objectNames) : completeAnyWord]}),
    syntaxHighlighting(defaultHighlightStyle),
    syntaxHighlighting(REGA_HIGHLIGHT_STYLE),
    EditorView.lineWrapping,
    indentUnit.of(" ".repeat(options.indentUnit || 2)),
    EditorState.tabSize.of(options.tabSize || 2),
    EditorView.theme({
      "&.cm-editor": {height: "100%"},
      "&.cm-editor.cm-focused": {outline: "none"}
    })
  ];

  if (options.lineNumbers !== false) {
    // markers of showError, left of the line numbers
    extensions.push(lintGutter(), followErrorMarker, lineNumbers(), highlightActiveLineGutter());
  }
  if (options.foldGutter) {
    extensions.push(foldGutter());
  }
  if (options.readOnly) {
    extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
  }
  // the warnings of a ReGa script, found while typing (see regaWarnings)
  const localWarnings = options.mode === "text/x-rega" ? regaWarnings : () => [];
  const diagnostics = (state) => {
    const error = state.field(scriptErrorField);
    return error ? localWarnings(state).concat([error]) : localWarnings(state);
  };
  extensions.push(scriptErrorField);

  if (options.mode === "text/x-rega") {
    extensions.push(linter((view) => diagnostics(view.state)));
    // other occurrences of a selected word only as whole words (not the "a" in "var")
    extensions.push(REGA_LANGUAGE, foldService.of(foldReGaBraces), regaIndentGuides,
      highlightSpecialChars({addSpecialChars: REGA_SPECIAL_CHARS}), highlightSelectionMatches({wholeWords: true}));
  }

  let adapter = null;
  const extraKeymap = buildKeymap(options.extraKeys, () => adapter);
  if (extraKeymap.length > 0) {
    // The bindings of the caller take precedence over the default keymaps
    // (e.g. Tab and Shift-Tab over indentWithTab).
    extensions.push(Prec.high(keymap.of(extraKeymap)));
  }
  if (options.mode === "text/x-rega") {
    // After the bindings of the caller, but before the default keymaps.
    extensions.push(Prec.high(keymap.of([{key: "Mod-/", run: toggleReGaComment}])));
  }

  const state = EditorState.create({
    doc: docFromTextarea(textarea),
    extensions
  });
  const view = new EditorView({state, parent: host});

  adapter = {
    view,
    options: {
      indentWithTabs: !!options.indentWithTabs,
      tabSize: options.tabSize || 2
    },
    getValue() {
      return view.state.doc.toString();
    },
    setValue(value) {
      view.dispatch({
        changes: {from: 0, to: view.state.doc.length, insert: value}
      });
    },
    setSize(width, height) {
      if (width != null) {
        host.style.width = typeof width === "number" ? `${width}px` : `${width}`;
      }
      if (height != null) {
        host.style.height = typeof height === "number" ? `${height}px` : `${height}`;
      }
      view.requestMeasure();
    },
    getCursor() {
      return asPos(view.state.doc, view.state.selection.main.head);
    },
    somethingSelected() {
      return !view.state.selection.main.empty;
    },
    getSelection() {
      return view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to);
    },
    lineCount() {
      return view.state.doc.lines;
    },
    // like CodeMirror 5: a number that changes with every change of the text
    changeGeneration() {
      return generation;
    },
    getLine(lineNumber) {
      return view.state.doc.line(lineNumber + 1).text;
    },
    getRange(from, to) {
      return view.state.sliceDoc(asOffset(view.state.doc, from), asOffset(view.state.doc, to));
    },
    replaceRange(text, from, to) {
      view.dispatch({
        changes: {
          from: asOffset(view.state.doc, from),
          to: asOffset(view.state.doc, to),
          insert: text
        }
      });
    },
    execCommand(command) {
      if (command === "indentMore") {
        return indentMore(view);
      }
      if (command === "indentLess") {
        return indentLess(view);
      }
      if (command === "insertTab") {
        return insertTab(view);
      }
      if (command === "insertSoftTab") {
        const spaces = " ".repeat(this.options.tabSize);
        const pos = view.state.selection.main.head;
        view.dispatch({changes: {from: pos, to: pos, insert: spaces}});
        return true;
      }
      return false;
    },
    foldCode(pos) {
      const offset = asOffset(view.state.doc, pos);
      view.dispatch({
        selection: {anchor: offset}
      });
      return foldCode(view);
    },
    setOption(name, value) {
      if (name === "fullScreen") {
        host.classList.toggle(FULLSCREEN_CLASS, !!value);
      }
    },
    // Marks the error of a script check at pos ({line, ch} like getCursor),
    // with message as its tooltip, and moves the cursor there. The mark
    // follows edits and stays until the next showError or clearError.
    showError(pos, message) {
      const range = errorRange(view.state.doc, asOffset(view.state.doc, pos));
      const error = {from: range.from, to: range.to, severity: "error", message: String(message)};
      view.dispatch({effects: setScriptError.of(error)});
      view.dispatch(Object.assign(setDiagnostics(view.state, diagnostics(view.state)), {
        selection: {anchor: range.from},
        scrollIntoView: true
      }));
    },
    clearError() {
      view.dispatch({effects: setScriptError.of(null)});
      view.dispatch(setDiagnostics(view.state, diagnostics(view.state)));
    },
    focus() {
      view.focus();
    },
    getOption(name) {
      if (name === "fullScreen") {
        return host.classList.contains(FULLSCREEN_CLASS);
      }
      return undefined;
    }
  };

  if (options.autofocus) {
    view.focus();
  }

  return adapter;
}

window.CCUCodeMirror6 = {
  fromTextArea,
  findReGaObjects
};
window.CodeMirror = window.CCUCodeMirror6;
