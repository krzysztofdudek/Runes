/**
 * The targets and the local packages a `Package.swift` writes, read as text: the manifest is a program, and it is never run. What is read is the table "What is read in a manifest" of docs/languages/swift.md. Every walk is one pass with a stack of its own, so the work grows with the text.
 */
export type SwiftTargetKind = 'target' | 'executableTarget' | 'testTarget' | 'macro' | 'plugin' | 'systemLibrary';

export interface SwiftManifestTarget {
  kind: SwiftTargetKind;
  /** The name as written, when it is a plain string. */
  name?: string;
  /** The name an `import` writes. */
  module?: string;
  /** `path:` as written; null when it is written and is no plain string. */
  path?: string | null;
  /** The plain strings of `exclude:`. */
  exclude: string[];
  /** The plain strings of `sources:`; absent when the call has no `sources:`. */
  sources?: string[];
  /** `publicHeadersPath:` as written; null when it is written and is no plain string. */
  publicHeadersPath?: string | null;
  /** False when the name or the path is no plain string, or a label is not one the Package Manager knows. */
  known: boolean;
  /** Whether the call holds a name and nothing else, as a dependency kept in a variable does. */
  bare: boolean;
  line: number;
}

export interface SwiftManifest {
  targets: SwiftManifestTarget[];
  /** Every `.package(path:)`; the path is null when it is no plain string. */
  packages: Array<{ path: string | null; line: number }>;
  /** Every place that holds something the text does not say, in the order of the text. */
  unreadable: Array<{ line: number; column: number; what: string }>;
}

interface Token {
  kind: 'word' | 'punct' | 'string' | 'break';
  /** The word, the punctuation mark, or the value of a string without interpolation (undefined with one). */
  text: string | undefined;
  line: number;
  column: number;
}

const ESCAPES: Record<string, string> = { 0: '\0', t: '\t', n: '\n', r: '\r', '"': '"', "'": "'", '\\': '\\' };
const WORD = /[\p{L}\p{M}\p{N}_$]+/uy;
/** What follows the escape at the end of a line that goes on in the next. */
const JOINED = /[ \t]*(?:\r\n|\r|\n)/y;
const DIRECTIVE = /#(?:if|elseif|else|endif)\b[^\r\n]*/y;

/** Where a line of a multiline string ends in its value so far, and whether an escape joins it to the next. */
interface LineBreak {
  at: number;
  joined: boolean;
}

/** What the sticky `re` matches at `at`. */
function match(re: RegExp, text: string, at: number): string | undefined {
  re.lastIndex = at;
  return re.exec(text)?.[0];
}

/** The punctuation, words and strings of `text`, comments and regular expressions of the `#/…/#` form left out, a line of `#if`, `#elseif`, `#else` or `#endif` given as a `break`. */
function tokens(text: string): Token[] {
  const out: Token[] = [];
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let line = 1;
  let lineStart = at;
  // Moves to `to`, counting the lines passed: LF, CRLF and a lone CR each end one.
  const skip = (to: number): void => {
    for (; at < to; at++) {
      const c = text[at];
      if (c === '\n' || (c === '\r' && text[at + 1] !== '\n')) {
        line++;
        lineStart = at + 1;
      }
    }
  };
  const push = (kind: Token['kind'], value: string | undefined, end: number): void => {
    out.push({ kind, text: value, line, column: at - lineStart + 1 });
    skip(end);
  };
  while (at < text.length) {
    const c = text[at]!;
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') skip(at + 1);
    else if (c === '/' && text[at + 1] === '/') {
      let end = at;
      while (end < text.length && text[end] !== '\n' && text[end] !== '\r') end++;
      skip(end);
    } else if (c === '/' && text[at + 1] === '*') {
      let depth = 0;
      let end = at;
      do {
        if (text.startsWith('/*', end)) { depth++; end += 2; }
        else if (text.startsWith('*/', end)) { depth--; end += 2; }
        else end++;
      } while (depth > 0 && end < text.length);
      skip(end);
    } else if (c === '"' || c === '#') {
      let hashes = 0;
      while (text[at + hashes] === '#') hashes++;
      const opener = text[at + hashes];
      if (opener === '"') {
        const s = readString(text, at + hashes, hashes);
        push('string', s.value, s.end);
      } else if (hashes > 0 && opener === '/') {
        const close = text.indexOf(`/${'#'.repeat(hashes)}`, at + hashes + 1);
        skip(close === -1 ? text.length : close + hashes + 1);
      } else {
        const directive = match(DIRECTIVE, text, at);
        if (directive !== undefined) push('break', '', at + directive.length);
        else push('punct', '#', at + Math.max(hashes, 1));
      }
    } else if (c === '`') skip(at + 1);
    else {
      const word = match(WORD, text, at);
      if (word !== undefined) push('word', word, at + word.length);
      else push('punct', c, at + 1);
    }
  }
  return out;
}

/** The string that opens at `quote` behind `hashes` number signs: its value, undefined with an interpolation, and the position after it. A string nobody closed ends with its line, a multiline one with the text. */
function readString(text: string, quote: number, hashes: number): { value: string | undefined; end: number } {
  const multiline = text.startsWith('"""', quote);
  const close = `${multiline ? '"""' : '"'}${'#'.repeat(hashes)}`;
  const escape = `\\${'#'.repeat(hashes)}`;
  let at = quote + (multiline ? 3 : 1);
  let value = '';
  let plain = true;
  const breaks: LineBreak[] = [];
  while (at < text.length) {
    if (text.startsWith(close, at)) {
      at += close.length;
      return { value: plain ? (multiline ? unindented(value, breaks) : value) : undefined, end: at };
    }
    if (text[at] === '\n' || text[at] === '\r') {
      if (!multiline) break;
      breaks.push({ at: value.length, joined: false });
      at += text.startsWith('\r\n', at) ? 2 : 1;
      continue;
    }
    if (!text.startsWith(escape, at)) {
      value += text[at];
      at++;
      continue;
    }
    at += escape.length;
    const joined = multiline ? match(JOINED, text, at) : undefined;
    if (joined !== undefined) {
      breaks.push({ at: value.length, joined: true });
      at += joined.length;
      continue;
    }
    const c = text[at] ?? '';
    if (c === '(') {
      plain = false;
      at = afterInterpolation(text, at);
    } else if (c === 'u' && text[at + 1] === '{') {
      // A scalar has at most eight digits, so a brace nobody closed is not searched to the end of the text.
      const scalar = /^\{([0-9a-fA-F]{1,8})\}/.exec(text.slice(at + 1, at + 11));
      const point = scalar === null ? NaN : parseInt(scalar[1]!, 16);
      if (point <= 0x10ffff) {
        value += String.fromCodePoint(point);
        at += 1 + scalar![0].length;
      } else plain = false;
    } else {
      value += ESCAPES[c] ?? c;
      at++;
    }
  }
  return { value: undefined, end: at };
}

/** The position after the `)` that closes the interpolation opening at `open`. Strings in it are passed over with their own brackets, on a stack, however deep. */
function afterInterpolation(text: string, open: number): number {
  const stack: Array<'(' | { close: string; escape: string }> = [];
  let at = open;
  while (at < text.length) {
    const top = stack[stack.length - 1];
    if (top !== undefined && top !== '(') {
      if (text.startsWith(top.close, at)) { stack.pop(); at += top.close.length; }
      else if (text.startsWith(top.escape, at)) {
        at += top.escape.length;
        if (text[at] === '(') { stack.push('('); at++; } else at++;
      } else at++;
      continue;
    }
    const c = text[at];
    if (c === '(') stack.push('(');
    else if (c === ')') {
      stack.pop();
      if (stack.length === 0) return at + 1;
    } else if (c === '"' || c === '#') {
      let hashes = 0;
      while (text[at + hashes] === '#') hashes++;
      if (text[at + hashes] === '"') {
        const quotes = text.startsWith('"""', at + hashes) ? '"""' : '"';
        stack.push({ close: quotes + '#'.repeat(hashes), escape: `\\${'#'.repeat(hashes)}` });
        at += hashes + quotes.length;
      } else at += Math.max(hashes, 1);
      continue;
    }
    at++;
  }
  return at;
}

/** The value of a multiline string: the lines between the quotes, without the indentation of the closing ones. */
function unindented(value: string, breaks: LineBreak[]): string {
  const last = breaks[breaks.length - 1];
  if (last === undefined) return value;
  const indent = value.length - last.at;
  let out = '';
  for (let i = 1; i < breaks.length; i++) {
    out += value.slice(breaks[i - 1]!.at, breaks[i]!.at).slice(indent);
    if (i < breaks.length - 1 && !breaks[i]!.joined) out += '\n';
  }
  return out;
}

const KINDS: Record<string, SwiftTargetKind> = { target: 'target', executableTarget: 'executableTarget', testTarget: 'testTarget', macro: 'macro', plugin: 'plugin', systemLibrary: 'systemLibrary' };
const TARGET_LABELS = new Set(['name', 'dependencies', 'path', 'exclude', 'sources', 'resources', 'publicHeadersPath', 'packageAccess', 'cSettings', 'cxxSettings', 'swiftSettings', 'linkerSettings', 'plugins', 'capability', 'pkgConfig', 'providers']);
/** Labels of what is written like a target and is not one: a target or a plugin named as a dependency, a plugin product. */
const NOT_A_TARGET = new Set(['condition', 'package', 'targets']);

/** One argument of a call that is read: how many things stand in it, a bracket with all it holds counting as one, and the plain strings of its lists. */
interface Argument {
  label: string | undefined;
  items: number;
  /** The value of the item, when the one item is a plain string. */
  string: string | undefined;
  list: boolean;
  strings: string[];
  /** Whether the argument holds anything but lists of plain strings. */
  other: boolean;
}

interface Frame {
  close: string;
  call?: { word: string; line: number; column: number; args: Argument[] };
  /** The argument being read, of a call. */
  arg?: Argument;
  /** The argument whose lists this bracket belongs to. */
  into?: Argument;
  /** Of a list that fills `into`: the items of the element being read, and its string. */
  element?: { items: number; string: string | undefined };
  /** Whether this bracket, or one around it, is the value of `dependencies:` or `plugins:`. */
  nested: boolean;
  /** Whether the next token begins what stands between two commas, and the label written before that, as `dependencies:`. */
  fresh: boolean;
  label?: string | undefined;
}

const argument = (label: string | undefined): Argument => ({ label, items: 0, string: undefined, list: false, strings: [], other: false });
const CLOSERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** The module's name: each character no identifier may hold is turned into `_`, a digit at its start too. */
function moduleName(name: string): string {
  return name.replace(/[^\p{L}\p{M}\p{N}_]/gu, '_').replace(/^\p{N}/u, '_');
}

function endElement(frame: Frame): void {
  const { element, into } = frame;
  if (element === undefined || into === undefined) return;
  if (element.items === 1 && element.string !== undefined) into.strings.push(element.string);
  else if (element.items > 0) into.other = true;
  element.items = 0;
  element.string = undefined;
}

/** What the call that closed in `frame` states, added to `out`. */
function stated(out: SwiftManifest, frame: Frame): void {
  const call = frame.call!;
  const { line, column, args } = call;
  const by = new Map(args.map((a) => [a.label, a]));
  const written = (label: string): string | null | undefined => {
    const a = by.get(label);
    return a === undefined ? undefined : a.items === 1 && a.string !== undefined ? a.string : null;
  };
  const tell = (what: string): void => {
    out.unreadable.push({ line, column, what });
  };
  if (call.word === 'package') {
    const path = written('path');
    if (path !== undefined) out.packages.push({ path, line });
    if (path === null) tell('the path of a local package is no plain string');
    return;
  }
  if (frame.nested || args.some((a) => a.label !== undefined && NOT_A_TARGET.has(a.label))) return;
  const name = written('name') ?? undefined;
  const path = written('path');
  const headers = written('publicHeadersPath');
  const helper = args.some((a) => a.label === undefined || !TARGET_LABELS.has(a.label));
  const known = !helper && name !== undefined && path !== null;
  const exclude = by.get('exclude');
  const sources = by.get('sources');
  out.targets.push({
    kind: KINDS[call.word]!,
    ...(name === undefined ? {} : { name, module: moduleName(name) }),
    ...(path === undefined ? {} : { path }),
    exclude: exclude?.strings ?? [],
    ...(sources === undefined ? {} : { sources: sources.strings }),
    ...(headers === undefined ? {} : { publicHeadersPath: headers }),
    known,
    bare: known && args.length === 1,
    line,
  });
  const loose = (a: Argument | undefined): boolean => a !== undefined && (a.other || a.items !== 1 || !a.list);
  if (!known) tell(helper ? 'a target is declared by a helper of the manifest\'s own' : 'the name or the path of a target is no plain string');
  else if (loose(exclude) || loose(sources)) tell('exclude: or sources: of a target holds something that is no plain string');
}

/** The targets and local packages written in `text`, the text of a `Package.swift`. */
export function parseSwiftManifest(text: string): SwiftManifest {
  const out: SwiftManifest = { targets: [], packages: [], unreadable: [] };
  const all = tokens(text);
  const stack: Frame[] = [{ close: '', nested: false, fresh: true }];
  const item = (frame: Frame, string: string | undefined, list: boolean): void => {
    if (frame.arg !== undefined) {
      frame.arg.items++;
      frame.arg.string = string;
      frame.arg.list = list;
    }
    if (frame.element !== undefined) {
      frame.element.items++;
      frame.element.string = string;
    }
  };
  const pop = (): void => {
    const frame = stack.pop()!;
    endElement(frame);
    if (frame.call !== undefined) stated(out, frame);
  };
  // How many brackets of each closer are open, so that a closer with none is passed over at once.
  const open: Record<string, number> = { ')': 0, ']': 0, '}': 0 };
  for (let i = 0; i < all.length; i++) {
    const token = all[i]!;
    const top = stack[stack.length - 1]!;
    const t = token.text;
    if (token.kind === 'break') {
      if (top.close === ']') endElement(top);
      continue;
    }
    const punct = token.kind === 'punct' ? t! : '';
    if (punct === ',') {
      endElement(top);
      top.fresh = true;
      top.label = undefined;
      top.arg = undefined;
      continue;
    }
    if (punct !== '' && Object.hasOwn(open, punct)) {
      if (open[punct] === 0) continue;
      for (;;) {
        const { close } = stack[stack.length - 1]!;
        pop();
        open[close]!--;
        if (close === punct) break;
      }
      continue;
    }
    if (top.fresh) {
      top.fresh = false;
      const labelled = token.kind === 'word' && all[i + 1]?.text === ':';
      if (labelled) top.label = t;
      if (top.call !== undefined) {
        top.arg = argument(top.label);
        top.call.args.push(top.arg);
      }
      if (labelled) {
        i++;
        continue;
      }
    }
    if (token.kind === 'string') {
      item(top, t, false);
      continue;
    }
    if (punct !== '' && Object.hasOwn(CLOSERS, punct)) {
      const before = all[i - 1];
      const word = before?.kind === 'word' ? before.text! : '';
      const isCall = punct === '(' && all[i - 2]?.text === '.' && (Object.hasOwn(KINDS, word) || word === 'package');
      const isList = punct === '[';
      item(top, undefined, isList);
      const { label } = top;
      const into = top.into ?? (label === 'exclude' || label === 'sources' ? top.arg : undefined);
      const frame: Frame = { close: CLOSERS[punct]!, nested: top.nested || label === 'dependencies' || label === 'plugins', fresh: true };
      if (isCall) {
        frame.call = { word, line: all[i - 2]!.line, column: all[i - 2]!.column, args: [] };
      } else if (into !== undefined) {
        frame.into = into;
        if (isList) frame.element = { items: 0, string: undefined };
      }
      open[frame.close]!++;
      stack.push(frame);
      continue;
    }
    item(top, undefined, false);
  }
  while (stack.length > 1) pop();
  // A call is stated when it closes, so one inside another comes first; the text's order is what is told.
  out.targets.sort((a, b) => a.line - b.line);
  out.packages.sort((a, b) => a.line - b.line);
  out.unreadable.sort((a, b) => a.line - b.line || a.column - b.column);
  return out;
}
