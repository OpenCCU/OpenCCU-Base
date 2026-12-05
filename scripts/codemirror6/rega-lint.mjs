// Local warnings of a ReGa script in the script editor (see the linter in
// entry.js), found without ReGaHss, while typing:
//
// - "nonLatin1": characters outside ISO-8859-1 (e.g. the euro sign or an
//   emoji). ReGaHss stores a script in ISO-8859-1; the WebUI sends such a
//   character as "%uXXXX" (ReGa.encode()), which is stored as that text.
// - "cComment": "//" or "/*" outside of strings and comments. ReGa only knows
//   the line comment "! ", so the rest of the line is code.
//
// Strings are "..." and '...' (with "\" escapes), """...""" and ^...^ (without);
// a comment is "! " up to the end of the line ("!" without a space is the
// negation), as in bracePairs() of entry.js. Characters outside ISO-8859-1
// are found in strings and comments too.

const LATIN1_MAX = 0xff;
const COMMENT = "! "; // the state of the scanner in a comment, up to the end of its line

export function findReGaWarnings(text) {
  const warnings = [];
  let delimiter = null;

  for (let pos = 0; pos < text.length; ++pos) {
    if (text.charCodeAt(pos) > LATIN1_MAX) {
      const from = pos;
      while (pos + 1 < text.length && text.charCodeAt(pos + 1) > LATIN1_MAX) {
        ++pos;
      }
      warnings.push({from, to: pos + 1, kind: "nonLatin1"});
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
        if (text.startsWith(delimiter, pos)) {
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

    if (ch === "!" && text[pos + 1] === " ") {
      delimiter = COMMENT;
      ++pos;
      continue;
    }
    if (text.startsWith("\"\"\"", pos)) {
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
