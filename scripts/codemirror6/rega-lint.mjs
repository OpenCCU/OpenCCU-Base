// How the script editor reads a ReGa script without ReGaHss (see entry.js):
// strings, comments and the local warnings of the linter, found while typing,
// the objects it uses (findReGaObjects, for the live log of "Skript testen")
// and the object whose name is being typed (findReGaObjectString).
//
// Warnings:
// - "nonLatin1": characters outside ISO-8859-1 (e.g. the euro sign or an
//   emoji). ReGaHss stores a script in ISO-8859-1; ReGa.encode() replaces
//   such a character by "?" when the script is saved (#474).
// - "cComment": "//" or "/*" outside of strings and comments. ReGa only knows
//   the line comment "!", so the rest of the line is code.
//
// Strings are "..." and '...' (with "\" escapes), """...""" and ^...^ (without);
// a comment starts with "!" up to the end of the line (see isCommentStart).
// scanCode() walks through them for findReGaWarnings() and findBracePairs(),
// so that both read a script the same way. Characters outside ISO-8859-1
// are found in strings and comments too.

// Whether text has prefix at pos. Not String.prototype.startsWith(prefix, pos):
// the WebUI loads Prototype 1.6.1, which replaces it by a function that
// ignores the position and searches the whole string (indexOf(prefix) === 0),
// which made the script editor very slow with long scripts and wrong.
export function startsAt(text, prefix, pos) {
  return text.substr(pos, prefix.length) === prefix;
}

const COMMENT = "!"; // the state of the scanner in a comment, up to the end of its line
const TRIPLE_QUOTE = "\"\"\"";

// Characters that start a string, ended by the same character. A "\" escapes
// the next character in all but "^" strings.
const STRING_DELIMITERS = "\"'^";

// Characters behind which a statement can begin. A line break is none: ReGa
// reads "!b" at the start of a line as the negation if the line before ends
// with an operator ("c = a ||" newline "!b;").
const STATEMENT_END = ";{}";

// Runs of characters outside ISO-8859-1.
const NON_LATIN1 = /[^\u0000-\u00FF]+/g;

// Characters that do not change where a statement can begin (see prev of
// isCommentStart), the line break included.
export function isBlank(ch) {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\n";
}

// Whether the "!" at pos starts a comment up to the end of the line, as
// ReGaHss reads it: where a statement can begin, with or without a space
// behind it ("! text", "!----", "!- see ..."). prev is the last character of
// code before pos that is no blank (see isBlank), behind comments ("" at the
// start of the script). Elsewhere "!" is the negation, also with a space and
// first on a line inside an expression ("if (! b)", "x = !b;",
// "c = a ||" newline "!b;"); "!=" is the comparison.
export function isCommentStart(text, pos, prev) {
  return text[pos] === "!" && text[pos + 1] !== "=" &&
    (prev === "" || STATEMENT_END.includes(prev));
}

// Calls code(pos) for every character of code, outside of strings and
// comments. code may return how many characters behind pos to skip. string, if
// given, is called with (from, to, delimiter) for every complete string,
// from and to without its delimiters. Returns the string that is still open at
// the end of text, {start, delimiter}, null if there is none.
export function scanCode(text, code, string) {
  let delimiter = null;
  let start = 0; // of the string, behind its delimiter
  let prev = ""; // last character of code that is no blank, see isCommentStart

  for (let pos = 0; pos < text.length; ++pos) {
    const ch = text[pos];

    if (delimiter === COMMENT) {
      if (ch === "\n") {
        delimiter = null;
      }
      continue;
    }
    if (delimiter === TRIPLE_QUOTE) {
      if (startsAt(text, TRIPLE_QUOTE, pos)) {
        if (string) {
          string(start, pos, delimiter);
        }
        delimiter = null;
        pos += 2;
      }
      continue;
    }
    if (delimiter) {
      if (ch === "\\" && delimiter !== "^") {
        ++pos; // the escaped character
      } else if (ch === delimiter) {
        if (string) {
          string(start, pos, delimiter);
        }
        delimiter = null;
      }
      continue;
    }

    const before = prev;
    if (!isBlank(ch)) {
      prev = ch;
    }
    if (isCommentStart(text, pos, before)) {
      // a comment does not change where a statement can begin
      prev = before;
      delimiter = COMMENT;
      continue;
    }
    if (startsAt(text, TRIPLE_QUOTE, pos)) {
      delimiter = TRIPLE_QUOTE;
      pos += 2;
      start = pos + 1;
      continue;
    }
    if (STRING_DELIMITERS.includes(ch)) {
      delimiter = ch;
      start = pos + 1;
      continue;
    }
    pos += code(pos) || 0;
  }
  return delimiter && delimiter !== COMMENT ? {start, delimiter} : null;
}

export function findReGaWarnings(text) {
  const warnings = [];

  NON_LATIN1.lastIndex = 0;
  let run;
  while ((run = NON_LATIN1.exec(text)) !== null) {
    warnings.push({from: run.index, to: run.index + run[0].length, kind: "nonLatin1"});
  }

  scanCode(text, (pos) => {
    if (text[pos] === "/" && (text[pos + 1] === "/" || text[pos + 1] === "*")) {
      warnings.push({from: pos, to: pos + 2, kind: "cComment"});
      return 1;
    }
    return 0;
  });

  return warnings.sort((a, b) => a.from - b.from);
}

// The pairs of braces "{" and "}" of the code ({open, close}: their offsets),
// in the order of their closing brace. A brace without its partner is left out.
export function findBracePairs(text) {
  const pairs = [];
  const stack = [];

  scanCode(text, (pos) => {
    if (text[pos] === "{") {
      stack.push(pos);
    } else if (text[pos] === "}" && stack.length) {
      pairs.push({open: stack.pop(), close: pos});
    }
    return 0;
  });

  return pairs;
}

// The lists of objects whose Get("name") findReGaObjects() knows.
const OBJECT_LISTS = ["ID_SYSTEM_VARIABLES", "ID_DATAPOINTS", "ID_CHANNELS", "ID_DEVICES",
  "ID_PROGRAMS", "ID_ROOMS", "ID_FUNCTIONS"];
// The names ReGaHss has for some of these lists: datapoints.Get("name").
const LIST_NAMES = new Map([["datapoints", "ID_DATAPOINTS"], ["channels", "ID_CHANNELS"], ["devices", "ID_DEVICES"]]);

const IDENTIFIER = /[A-Za-z_][A-Za-z_0-9]*/y;
const NUMBER = /[0-9]+(?:\.[0-9]+)?/y;

// The escapes ReGaHss replaces in "..." and '...'; it keeps the "\" of others.
const STRING_ESCAPES = /\\([tnr\\"'])/g;
const ESCAPED_CHARACTERS = {t: "\t", n: "\n", r: "\r"};

// The value of the string between from and to, null for """...""".
function stringValue(text, from, to, delimiter) {
  const value = text.slice(from, to);
  if (delimiter === TRIPLE_QUOTE) {
    return null;
  }
  if (delimiter === "^") {
    return value;
  }
  return value.replace(STRING_ESCAPES, (all, ch) => ESCAPED_CHARACTERS[ch] || ch);
}

// The code of a script as a list of tokens {type, value}: "name", "number",
// "string" and "sign" (a single character).
export function tokenize(text) {
  const tokens = [];
  scanCode(text, (pos) => {
    if (isBlank(text[pos])) {
      return 0;
    }
    for (const [type, pattern] of [["name", IDENTIFIER], ["number", NUMBER]]) {
      pattern.lastIndex = pos;
      const match = pattern.exec(text);
      if (match) {
        tokens.push({type, value: match[0]});
        return match[0].length - 1;
      }
    }
    tokens.push({type: "sign", value: text[pos]});
    return 0;
  }, (from, to, delimiter) => {
    tokens.push({type: "string", value: stringValue(text, from, to, delimiter)});
  });
  return tokens;
}

// The objects a script gets by a fixed name or ID, each once and in their
// order: {list, name, dp}. name is the name or the ID (as string), list the
// ID constant of the list for list.Get("name"), else "", and dp the parameter
// for DPByHssDP("dp") of the object, else "". Known are
//   dom.GetObject("name"), dom.GetObject(1234),
//   dom.GetObject(ID_SYSTEM_VARIABLES).Get("name"), datapoints.Get("name") and
//   ....DPByHssDP("STATE") behind them,
// each part also in parentheses, and Get() and DPByHssDP() also for a variable
// such an object was assigned to.
// Whether the object exists and what it is, only ReGaHss knows. A name which
// is put together or comes from a loop is not found.
export function findReGaObjects(text) {
  const tokens = tokenize(text);
  const found = new Map();
  const variables = new Map(); // name of the variable: its object, null if it is not known
  const is = (index, value) =>
    index >= 0 && index < tokens.length && tokens[index].type !== "string" && tokens[index].value === value;
  // the argument of .method("argument") at index, null if there is none
  const argument = (index, method) =>
    is(index, ".") && is(index + 1, method) && is(index + 2, "(") && is(index + 4, ")") &&
    tokens[index + 3].type === "string" ? tokens[index + 3].value : null;
  const add = (object) => {
    if (object.name) {
      found.set(JSON.stringify([object.list, object.name, object.dp]), object);
    }
  };
  // Adds object, whose tokens are from start to before end, and what is called
  // behind it. Keeps the object the whole expression gives if it is assigned
  // to a variable.
  const follow = (object, start, end) => {
    // skips the parentheses around it, not those of a call: (dom.GetObject("name")).State()
    const unwrap = () => {
      while (is(start - 1, "(") && is(end, ")") && !(start >= 2 && tokens[start - 2].type === "name")) {
        --start;
        ++end;
      }
    };
    unwrap();
    if (object.list && !object.name) {
      const name = argument(end, "Get");
      if (name !== null) {
        object = {list: object.list, name, dp: ""};
        end += 5;
        unwrap();
      }
    }
    const dp = object.name ? argument(end, "DPByHssDP") : null;
    if (dp !== null) {
      object = {list: object.list, name: object.name, dp};
      end += 5;
      unwrap();
    }
    add(object);
    if (is(start - 1, "=") && start >= 2 && tokens[start - 2].type === "name") {
      variables.set(tokens[start - 2].value, object);
    }
  };

  for (let index = 0; index < tokens.length; ++index) {
    const token = tokens[index];
    if (token.type !== "name" || is(index - 1, ".")) {
      continue;
    }
    if (token.value === "dom" && is(index + 1, ".") && is(index + 2, "GetObject") && is(index + 3, "(") &&
        is(index + 5, ")")) {
      const arg = tokens[index + 4];
      let object = null;
      if (arg.type === "string" || arg.type === "number") {
        object = {list: "", name: arg.value, dp: ""};
      } else if (OBJECT_LISTS.includes(arg.value)) {
        object = {list: arg.value, name: "", dp: ""};
      }
      if (object) {
        follow(object, index, index + 6);
      }
    } else if (is(index + 1, "=") && !is(index + 2, "=")) {
      variables.set(token.value, null); // it gets a new value, set by follow() if known
    } else if (is(index - 1, "(") && is(index - 2, "foreach")) {
      variables.set(token.value, null);
    } else if (variables.has(token.value)) {
      const object = variables.get(token.value);
      if (object && !object.dp) {
        follow(object, index, index + 1);
      }
    } else if (LIST_NAMES.has(token.value)) {
      follow({list: LIST_NAMES.get(token.value), name: "", dp: ""}, index, index + 1);
    }
  }
  return [...found.values()];
}

// The calls whose argument findReGaObjectString() knows, and a name for the
// argument that is still typed, which no object has.
const OBJECT_CALL = /\.\s*(?:GetObject|Get|DPByHssDP)\s*\(\s*$/;
const TYPED_NAME = "\u0000";

// Whether an object is being named at pos, i.e. pos is in the argument of
// dom.GetObject("..."), of Get("...") of a list or of DPByHssDP("...") (see
// findReGaObjects). Returns {from, delimiter, list, channel} then, else null:
// from is the start of the name, delimiter the character of its string, list
// the ID constant of the list for Get(), else "", and channel the object
// {list, name} whose parameter is named by DPByHssDP(), else null.
export function findReGaObjectString(text, pos) {
  const open = scanCode(text.slice(0, pos), () => 0);
  if (!open || open.delimiter === TRIPLE_QUOTE) {
    return null;
  }
  const code = text.slice(0, open.start - 1);
  // (the calls are short, blanks and line breaks before the string included)
  if (!OBJECT_CALL.test(code.slice(-100))) {
    return null;
  }
  // the script up to here, as if the name was complete
  for (const {list, name, dp} of findReGaObjects(code + "\"" + TYPED_NAME + "\")")) {
    if (dp === TYPED_NAME) {
      return {from: open.start, delimiter: open.delimiter, list: "", channel: {list, name}};
    }
    if (name === TYPED_NAME) {
      return {from: open.start, delimiter: open.delimiter, list, channel: null};
    }
  }
  return null;
}

// name as it is written in a string with delimiter, null if this is not possible.
export function toReGaString(name, delimiter) {
  if (delimiter === "^") {
    return name.indexOf("^") < 0 ? name : null;
  }
  return name.replace(/\\/g, "\\\\").split(delimiter).join("\\" + delimiter)
    .replace(/\r/g, "\\r").replace(/\n/g, "\\n");
}
