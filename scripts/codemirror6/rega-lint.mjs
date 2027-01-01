// How the script editor reads a ReGa script without ReGaHss (see entry.js):
// strings, comments and the local warnings of the linter, found while typing.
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
function isBlank(ch) {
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
// comments. code may return how many characters behind pos to skip.
export function scanCode(text, code) {
  let delimiter = null;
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
        delimiter = null;
        pos += 2;
      }
      continue;
    }
    if (delimiter) {
      if (ch === "\\" && delimiter !== "^") {
        ++pos; // the escaped character
      } else if (ch === delimiter) {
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
      continue;
    }
    if (STRING_DELIMITERS.includes(ch)) {
      delimiter = ch;
      continue;
    }
    pos += code(pos) || 0;
  }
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
