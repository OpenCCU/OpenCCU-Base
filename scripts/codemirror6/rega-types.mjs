// What the script editor suggests in the code of a ReGa script (see entry.js):
// the words of the language and, behind a ".", the methods of the object or
// value before it. The language is described in rega-language.json, passed as
// language:
// - keywords, types, globals, constants: the words of the highlighting
// - suggestions: those of them that are suggested, the ones scripts of users need
// - methodGroups: methods with the type they return, methods: the groups of
//   each type
// - lists, objectTypes, globalTypes: the types of dom.GetObject(ID_...),
//   dom.CreateObject(OT_...) and of the global objects and constants
// - elements: what is in an object that is a list itself (a room)
//
// A type is a key of methods, "object" for an object of an unknown kind or
// "any" for anything. Some types tell more behind a ":":
//   list:X, idarray:X  a list of X          id:X   the ID of an X
//   ids:X              IDs of X, for foreach
// In methodGroups, "element" is what is in the list and "self" the object
// itself. {name} is an object got by a fixed name or ID: only the CCU knows
// what it is.
//
// ReGaHss gives a variable the type of the value last assigned to it, whatever
// it was declared as. So the assignment before the cursor counts, and the
// declaration only if the value of that is not known, e.g. of a calculation.

import {isBlank, scanCode, tokenize} from "./rega-lint.mjs";

const ANY = "any";
const OBJECT = "object";
const BASE_OBJECT_GROUP = "object"; // of methodGroups: the types with it are objects
const PROGRAM_PLACEHOLDER = "$this$"; // replaced by the ID of the program
// types whose methods are only suggested for them
const GLOBAL_TYPES = ["dom", "system", "web"];

const WORD_BEFORE = /\w*$/;
const COMPARISONS = "<>&|!";

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

// How well a name fits what is typed, without regard to case: {rank, ranges},
// null if it does not. The rank is 0 for the start of the name, 1 for the start
// of a word in it, 2 for any other place and 3 if there are only the typed
// characters in their order. ranges are the starts and ends of what fits.
export function matchName(name, typed) {
  const lowerName = name.toLowerCase();
  const lowerTyped = typed.toLowerCase();
  let first = -1;
  for (let at = lowerName.indexOf(lowerTyped); at >= 0; at = lowerName.indexOf(lowerTyped, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(lowerName[at - 1])) {
      return {rank: at === 0 ? 0 : 1, ranges: [at, at + typed.length]};
    }
    first = first < 0 ? at : first;
  }
  if (first >= 0) {
    return {rank: 2, ranges: [first, first + typed.length]};
  }
  const ranges = [];
  let from = 0;
  for (const ch of lowerTyped) {
    const at = lowerName.indexOf(ch, from);
    if (at < 0) {
      return null;
    }
    from = at + ch.length;
    ranges.push(at, from);
  }
  return {rank: 3, ranges};
}

// The options {label} whose label fits what is typed, the best first and
// otherwise in their order.
export function filterNames(options, typed) {
  const ranks = [[], [], [], []];
  for (const option of options) {
    const match = matchName(option.label, typed);
    if (match) {
      ranks[match.rank].push(option);
    }
  }
  return ranks.flat();
}

// The suggested words of the language as {label, type}, type is the icon.
export function findReGaWords(language) {
  const suggested = new Set(language.suggestions);
  return [
    ["keyword", language.keywords],
    ["type", language.types],
    ["variable", language.globals],
    ["constant", Object.values(language.constants).flat()]
  ].flatMap(([type, words]) => words.filter((label) => suggested.has(label)).map((label) => ({label, type})));
}

function splitType(type) {
  const [base, element = null] = type.split(":");
  return {base, element};
}

function isObjectType(type, language) {
  const {base} = splitType(type);
  return type === OBJECT || (has(language.methods, base) && language.methods[base].includes(BASE_OBJECT_GROUP));
}

// The types whose methods type can have.
function possibleTypes(type, language) {
  const {base} = splitType(type);
  if (has(language.methods, base)) {
    return [base];
  }
  return Object.keys(language.methods).filter((name) =>
    !GLOBAL_TYPES.includes(name) && (type !== OBJECT || isObjectType(name, language)));
}

// The names of the methods of a type.
export function findReGaMethods(type, language) {
  const names = possibleTypes(type, language).flatMap((name) => language.methods[name])
    .flatMap((group) => Object.keys(language.methodGroups[group]));
  return [...new Set(names)];
}

// The methods a script calls that are not in the language description, which
// has only the most important ones.
export function findUnknownMethods(text, language) {
  const known = new Set(Object.values(language.methodGroups).flatMap((group) => Object.keys(group)));
  const tokens = tokenize(text);
  const names = tokens.filter((token, index) => token.type === "name" && !known.has(token.value) &&
    index > 0 && index + 1 < tokens.length &&
    [[index - 1, "."], [index + 1, "("]].every(([i, sign]) => tokens[i].type === "sign" && tokens[i].value === sign));
  return [...new Set(names.map((token) => token.value))];
}

// The names of the variables a script declares.
export function findReGaVariables(text, language) {
  const reader = new TypeReader(tokenize(text), language);
  return reader.readDeclarations();
}

// The type method returns for type, ANY if it is not known.
function returnType(type, method, language) {
  const known = typeof type === "string" ? type : OBJECT;
  const results = new Set(possibleTypes(known, language).flatMap((name) => language.methods[name])
    .map((group) => language.methodGroups[group])
    .filter((group) => has(group, method))
    .map((group) => group[method]));
  if (results.size !== 1) {
    return ANY;
  }
  const {base, element} = splitType(known);
  const content = element || language.elements[base] || OBJECT;
  const self = isObjectType(known, language) ? known : OBJECT;
  return [...results][0].replace(/\belement$/, () => content).replace(/\bself$/, () => self);
}

// Reads the types of expressions in the tokens of a script (see tokenize()).
class TypeReader {
  constructor(tokens, language) {
    this.tokens = tokens;
    this.language = language;
    this.variables = new Map(); // name: {declared, type}
  }

  is(index, value) {
    const token = this.tokens[index];
    return token !== undefined && token.type !== "string" && token.value === value;
  }

  isName(index) {
    const token = this.tokens[index];
    return token !== undefined && token.type === "name";
  }

  // The index behind the ")" for the "(" at index.
  skipParentheses(index) {
    let depth = 0;
    for (let i = index; i < this.tokens.length; ++i) {
      if (this.is(i, "(")) {
        ++depth;
      } else if (this.is(i, ")") && --depth === 0) {
        return i + 1;
      }
    }
    return this.tokens.length;
  }

  // The index of the "(" for the ")" at index, -1 if there is none.
  findOpening(index) {
    let depth = 0;
    for (let i = index; i >= 0; --i) {
      if (this.is(i, ")")) {
        ++depth;
      } else if (this.is(i, "(") && --depth === 0) {
        return i;
      }
    }
    return -1;
  }

  // The end of the expression at index: the next ";" or "," or the ")" that
  // does not belong to it.
  findEnd(index) {
    let i = index;
    while (i < this.tokens.length && !this.is(i, ";") && !this.is(i, ",") && !this.is(i, ")") && !this.is(i, "{")) {
      i = this.is(i, "(") ? this.skipParentheses(i) : i + 1;
    }
    return i;
  }

  // The type of the object dom.GetObject() gives for the argument from start to end.
  typeOfObject(start, end) {
    const token = this.tokens[start];
    if (end === start + 1 && token.type === "name" && has(this.language.lists, token.value)) {
      return "list:" + this.language.lists[token.value];
    }
    const type = this.typeOf(start, end);
    if (typeof type !== "string") {
      return type;
    }
    if (type.startsWith("id:")) {
      return type.slice("id:".length);
    }
    if (isObjectType(type, this.language)) {
      return type;
    }
    if (end === start + 1 && (token.type === "string" || token.type === "number") && token.value) {
      return {name: token.value};
    }
    return OBJECT;
  }

  // The type of a call of method, whose arguments are from start to end.
  typeOfCall(type, method, start, end) {
    if (type === "dom" && method === "GetObject" && end > start) {
      return this.typeOfObject(start, end);
    }
    if (type === "dom" && method === "CreateObject" && this.isName(start) &&
        has(this.language.objectTypes, this.tokens[start].value)) {
      return this.language.objectTypes[this.tokens[start].value];
    }
    return returnType(type, method, this.language);
  }

  // Reads a value and the methods called for it: {type, end}, null if there is none at start.
  readValue(start) {
    const token = this.tokens[start];
    let type = ANY;
    let end = start + 1;
    if (token === undefined) {
      return null;
    }
    if (token.type === "string") {
      type = token.value === PROGRAM_PLACEHOLDER ? "id:program" : "string";
    } else if (token.type === "number") {
      type = token.value.includes(".") ? "real" : "integer";
    } else if (this.is(start, "(")) {
      end = this.skipParentheses(start);
      type = this.typeOf(start + 1, end - 1);
    } else if (this.is(start, "$") && this.isName(start + 1) && this.is(start + 2, "$")) {
      type = "$" + this.tokens[start + 1].value + "$" === PROGRAM_PLACEHOLDER ? "id:program" : ANY;
      end = start + 3;
    } else if (token.type !== "name") {
      return null;
    } else if (this.variables.has(token.value)) {
      type = this.variables.get(token.value).type;
    } else if (has(this.language.globalTypes, token.value)) {
      type = this.language.globalTypes[token.value];
    } else if (token.value === "true" || token.value === "false") {
      type = "boolean";
    }
    while (this.is(end, ".") && this.isName(end + 1) && this.is(end + 2, "(")) {
      const behind = this.skipParentheses(end + 2);
      type = this.typeOfCall(type, this.tokens[end + 1].value, end + 3, behind - 1);
      end = behind;
    }
    return {type, end};
  }

  // The type of the expression from start to end, ANY if it is not known.
  typeOf(start, end) {
    const value = this.readValue(start);
    if (value && value.end === end) {
      return value.type;
    }
    // with operators: "#" joins texts, a comparison gives a boolean
    let isComparison = false;
    for (let i = start; i < end; ++i) {
      if (this.is(i, "(")) {
        i = this.skipParentheses(i) - 1;
      } else if (this.is(i, "#")) {
        return "string";
      } else if (this.tokens[i].type === "sign" &&
          (COMPARISONS.includes(this.tokens[i].value) || (this.is(i, "=") && this.is(i + 1, "=")))) {
        isComparison = true;
      }
    }
    return isComparison ? "boolean" : ANY;
  }

  // Gives a variable the type getType() makes of the expression at start.
  assign(name, start, getType) {
    const end = this.findEnd(start);
    if (end === this.tokens.length) {
      return;
    }
    const type = getType(this.typeOf(start, end));
    const declared = this.variables.has(name) ? this.variables.get(name).declared : ANY;
    this.variables.set(name, {declared, type: type === ANY ? declared : type});
  }

  // Is there the declaration of a variable, whose name is the next token?
  isDeclaration(index) {
    return this.isName(index) && !this.is(index - 1, ".") &&
      this.language.types.includes(this.tokens[index].value) && this.isName(index + 1);
  }

  // The names of the declared variables, each once.
  readDeclarations() {
    const names = this.tokens.filter((token, index) => index > 0 && this.isDeclaration(index - 1))
      .map((token) => token.value);
    return [...new Set(names)];
  }

  // Reads the declarations and assignments of the script, without one that is
  // still typed.
  readVariables() {
    for (let i = 0; i < this.tokens.length; ++i) {
      if (!this.isName(i) || this.is(i - 1, ".")) {
        continue;
      }
      const name = this.tokens[i].value;
      if (this.isDeclaration(i)) {
        const declared = name === "var" ? ANY : name;
        this.variables.set(this.tokens[i + 1].value, {declared, type: declared});
      } else if (name === "foreach" && this.is(i + 1, "(") && this.isName(i + 2) && this.is(i + 3, ",")) {
        this.assign(this.tokens[i + 2].value, i + 4, (type) => this.typeOfItem(type));
      } else if (this.is(i + 1, "=") && !this.is(i + 2, "=")) {
        this.assign(name, i + 2, (type) => type);
      }
    }
  }

  // The type of the variable of foreach for a list or a text of a type.
  typeOfItem(type) {
    const {base, element} = splitType(typeof type === "string" ? type : ANY);
    return element && (base === "ids" || base === "idarray") ? "id:" + element : "string";
  }

  // The type of the value the script ends with.
  typeAtEnd() {
    let start = this.tokens.length - 1;
    for (;;) {
      if (this.is(start, ")")) {
        start = this.findOpening(start);
        if (start < 0) {
          return ANY;
        }
        if (this.isName(start - 1) && this.is(start - 2, ".")) {
          start -= 3; // .method(...): what it is called for
          continue;
        }
        if (this.isName(start - 1)) {
          return ANY; // the call of a function
        }
      } else if (this.is(start, "$")) {
        start -= 2;
      }
      break;
    }
    const value = this.readValue(start);
    return value && value.end === this.tokens.length ? value.type : ANY;
  }
}

// What is typed at pos: null in a string, a comment or a number, else {from,
// type}. from is the start of the word, type the type of what a "." before the
// word belongs to (see above), null if there is no ".".
export function findReGaPlace(text, pos, language) {
  const from = pos - WORD_BEFORE.exec(text.slice(Math.max(0, pos - 100), pos))[0].length;
  if (/[0-9]/.test(text.slice(from, pos)[0])) {
    return null;
  }
  // a character put there is code outside of strings and comments
  let isCode = false;
  scanCode(text.slice(0, from) + "x", (at) => {
    isCode = at === from;
  });
  if (!isCode) {
    return null;
  }
  let dot = from - 1;
  while (dot >= 0 && isBlank(text[dot])) {
    --dot;
  }
  if (text[dot] !== ".") {
    return {from, type: null};
  }
  // "1." is a number that is still typed
  const tokens = tokenize(text.slice(0, dot));
  if (tokens.length === 0 || tokens[tokens.length - 1].type === "number") {
    return null;
  }
  const reader = new TypeReader(tokens, language);
  reader.readVariables();
  return {from, type: reader.typeAtEnd()};
}
