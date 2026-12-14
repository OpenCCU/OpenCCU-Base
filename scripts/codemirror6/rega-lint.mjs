// Local warnings of a ReGa script in the script editor (see the linter in
// entry.js), found without ReGaHss, while typing:
//
// - "nonLatin1": characters outside ISO-8859-1 (e.g. the euro sign or an
//   emoji). ReGaHss stores a script in ISO-8859-1; ReGa.encode() replaces
//   such a character by "?" when the script is saved (#474).
// - "cComment": "//" or "/*" outside of strings and comments. ReGa only knows
//   the line comment "! ", so the rest of the line is code.
//
// Strings are "..." and '...' (with "\" escapes), """...""" and ^...^ (without);
// a comment starts with "!" up to the end of the line (see isCommentStart),
// as in bracePairs() of entry.js. Characters outside ISO-8859-1
// are found in strings and comments too.

const LATIN1_MAX = 0xff;

// Whether text has prefix at pos. Not String.prototype.startsWith(prefix, pos):
// the WebUI loads Prototype 1.6.1, which replaces it by a function that
// ignores the position and searches the whole string (indexOf(prefix) === 0),
// which made the script editor very slow with long scripts and wrong.
export function startsAt(text, prefix, pos) {
  return text.substr(pos, prefix.length) === prefix;
}
const COMMENT = "! "; // the state of the scanner in a comment, up to the end of its line

// Characters behind which a statement can begin. A line break is none: ReGa
// reads "!b" at the start of a line as the negation if the line before ends
// with an operator ("c = a ||" newline "!b;").
const STATEMENT_END = ";{}";

// Whether the "!" at pos starts a comment up to the end of the line, as
// ReGaHss reads it: when a space follows ("! text"), or where a statement can
// begin, also without a space ("!----", "!- see ..."). prev is the last
// character of code before pos that is no blank (see isBlank), behind
// comments ("" at the start of the script). Elsewhere "!" is the negation
// ("if (!b)", "x = !b;", also first on a line inside an expression); "!=" is
// the comparison.
export function isCommentStart(text, pos, prev) {
  if (text[pos] !== "!") {
    return false;
  }
  const next = text[pos + 1];
  return next === " " || (next !== "=" && (prev === "" || STATEMENT_END.includes(prev)));
}

// Characters that do not change where a statement can begin (see prev of
// isCommentStart), the line break included.
export function isBlank(ch) {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\n";
}

export function findReGaWarnings(text) {
  const warnings = [];
  let delimiter = null;
  let prev = ""; // last character of code that is no blank, see isCommentStart

  for (let pos = 0; pos < text.length; ++pos) {
    if (text.charCodeAt(pos) > LATIN1_MAX) {
      const from = pos;
      while (pos + 1 < text.length && text.charCodeAt(pos + 1) > LATIN1_MAX) {
        ++pos;
      }
      warnings.push({from, to: pos + 1, kind: "nonLatin1"});
      if (!delimiter) {
        prev = text[pos];
      }
      continue;
    }

    const ch = text[pos];

    if (delimiter === COMMENT) {
      if (ch === "\n") {
        delimiter = null;
      }
      continue;
    }
    if (delimiter) {
      if (delimiter === "\"\"\"") {
        if (startsAt(text, delimiter, pos)) {
          delimiter = null;
          pos += 2;
        }
      } else if (ch === "\\" && delimiter !== "^") {
        // skip the escaped character, but not one outside ISO-8859-1
        if (text.charCodeAt(pos + 1) <= LATIN1_MAX) {
          ++pos;
        }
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
    if (startsAt(text, "\"\"\"", pos)) {
      delimiter = "\"\"\"";
      pos += 2;
      continue;
    }
    if (ch === "\"" || ch === "'" || ch === "^") {
      delimiter = ch;
      continue;
    }
    if (ch === "/" && (text[pos + 1] === "/" || text[pos + 1] === "*")) {
      warnings.push({from: pos, to: pos + 2, kind: "cComment"});
      ++pos;
    }
  }

  return warnings;
}
