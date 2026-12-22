import type { Node, Point } from 'web-tree-sitter';
import type { Start } from './lines.mjs';

/** An address written in a stylesheet, and the place it starts at, for a `LineOf` to tell its line. */
export interface CssAddress extends Start {
  /** The address with its escapes read, or as it is written when it is computed. */
  specifier: string;
  /** Sass works the address out: it holds an interpolation, a variable or a calculation. Always false in CSS, where `$x` and `#{` are characters like others. */
  computed: boolean;
}

const NEWLINE = new Set(['\n', '\r', '\f']);
const SPACE = new Set([' ', '\t', '\n', '\r', '\f']);
const HEX = /[0-9a-fA-F]/;
/** A run of characters that stand for themselves, in a string and in an unquoted url() (CSS Syntax, "consume a url token"). An embedded image is one run of a megabyte. */
const PLAIN_IN_STRING = /[^"'\\\n\r\f]+/y;
const PLAIN_IN_URL = /[^"'()\\/\x00-\x20\x7f]+/y;
/** What may follow the string of a url(): comments and url modifiers, `integrity("…")`. Each branch starts with another character and takes all it can, so the match is linear. */
const AFTER_STRING = /^(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/|[-\w]+(?![-\w])(?:\([^()]*\))?)*$/;

/** The escape whose backslash stands before `at`: what it reads as, and where it ends. */
function escapeAt(text: string, at: number): [string, number] {
  let end = at;
  while (end < at + 6 && HEX.test(text[end] ?? '')) end++;
  if (end === at) {
    const char = String.fromCodePoint(text.codePointAt(at)!);
    return [char, at + char.length];
  }
  const point = Number.parseInt(text.slice(at, end), 16);
  const char = point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff) ? '\ufffd' : String.fromCodePoint(point);
  if (text[end] === '\r' && text[end + 1] === '\n') return [char, end + 2];
  return [char, SPACE.has(text[end] ?? '') ? end + 1 : end];
}

/** The end of the run of `plain` characters at `at`; `at` when there is none. */
function runEnd(plain: RegExp, text: string, at: number): number {
  plain.lastIndex = at;
  return plain.test(text) ? plain.lastIndex : at;
}

/** The string that opens at the start of `text`: its value and the place behind its closing quote; undefined when it has none on its line. */
function stringAtStart(text: string): [string, number] | undefined {
  const quote = text[0];
  const out: string[] = [];
  let i = 1;
  while (i < text.length) {
    const run = runEnd(PLAIN_IN_STRING, text, i);
    if (run > i) {
      out.push(text.slice(i, run));
      i = run;
      continue;
    }
    const char = text[i]!;
    if (char === quote) return [out.join(''), i + 1];
    if (NEWLINE.has(char)) return undefined;
    if (char !== '\\') {
      out.push(char);
      i++;
    } else if (i + 1 === text.length) {
      return undefined;
    } else if (NEWLINE.has(text[i + 1]!)) {
      i += text[i + 1] === '\r' && text[i + 2] === '\n' ? 3 : 2;
    } else {
      const [value, end] = escapeAt(text, i + 1);
      out.push(value);
      i = end;
    }
  }
  return undefined;
}

function unquoted(body: string): string | undefined {
  const out: string[] = [];
  let i = 0;
  while (i < body.length) {
    const run = runEnd(PLAIN_IN_URL, body, i);
    if (run > i) {
      out.push(body.slice(i, run));
      i = run;
      continue;
    }
    if (body[i] === '/' && body[i + 1] !== '*') {
      out.push('/');
      i++;
      continue;
    }
    if (SPACE.has(body[i]!)) {
      while (SPACE.has(body[i] ?? '')) i++;
      return i === body.length ? out.join('') : undefined;
    }
    if (body[i] !== '\\' || i + 1 === body.length || NEWLINE.has(body[i + 1]!)) return undefined;
    const [value, end] = escapeAt(body, i + 1);
    out.push(value);
    i = end;
  }
  return out.join('');
}

const isQuoted = (text: string): boolean => text[0] === '"' || text[0] === "'";

/** Where the character `offset` of `node` stands. */
function placeIn(node: Node, text: string, offset: number): Start {
  const lines = text.slice(0, offset).split('\n');
  const { row, column } = node.startPosition;
  const point: Point = { row: row + lines.length - 1, column: (lines.length === 1 ? column : 0) + lines[lines.length - 1]!.length };
  return { startIndex: node.startIndex + offset, startPosition: point };
}

/** What a quoted `text` gives, and what stands behind the string. `node` holds it from `offset` on. */
function quotedIn(node: Node, sass: boolean, text: string, offset: number): { specifier: string; computed: boolean; end: number } | undefined {
  // The quotes of `"a#{"b"}"` do not pair as in CSS, so the tree says where such a string ends.
  const string = !sass ? undefined : node.type === 'string' ? node : node.descendantsOfType('string')[0];
  if (string !== undefined && string.startIndex === node.startIndex + offset && string.descendantsOfType('interpolation').length > 0) {
    const end = string.endIndex - string.startIndex;
    return { specifier: text.slice(1, end - 1), computed: true, end };
  }
  const read = stringAtStart(text);
  return read === undefined ? undefined : { specifier: read[0], computed: false, end: read[1] };
}

/**
 * The address a `string` node or a `url()` holds, for both stylesheet grammars; a `url()` of a custom property is a `call_expression`. It is read from the source text, because a grammar cuts an address into pieces. undefined: there is no address, because the string is broken, or the `url()` holds a space, `var()` or a comment that CSS does not allow there. The argument of `src()` and a string of `image-set()` are `string` nodes, to be asked about by themselves.
 *
 * `language` is the sheet's: Sass evaluates what CSS reads as it stands.
 */
export function cssAddress(node: Node, language: string): CssAddress | undefined {
  const text = node.text;
  const sass = language === 'scss';
  if (isQuoted(text)) {
    const read = quotedIn(node, sass, text, 0);
    return read?.end === text.length ? { specifier: read.specifier, computed: read.computed, ...placeIn(node, text, 0) } : undefined;
  }
  if (!/^url\(/i.test(text) || !text.endsWith(')')) return undefined;
  let start = 4;
  while (SPACE.has(text[start] ?? '')) start++;
  const body = text.slice(start, -1);
  const place = placeIn(node, text, start);
  // Sass evaluates a url() it cannot read as CSS, but in a custom property only what stands in `#{}`.
  const evaluated = sass && node.type === 'url';
  const holds = (type: string): boolean => node.namedChildren.some((child) => child.type === type);
  const written = { specifier: body.trimEnd(), computed: true, ...place };
  if (isQuoted(body)) {
    const read = quotedIn(node, sass, body, start);
    if (read === undefined) return undefined;
    const rest = body.slice(read.end);
    if (/var\(/i.test(rest)) return undefined;
    if (AFTER_STRING.test(rest)) return { specifier: read.specifier, computed: read.computed, ...place };
    return evaluated && (rest.includes('$') || holds('operator') || holds('interpolation')) ? written : undefined;
  }
  if (/var\(/i.test(body)) return undefined;
  if (sass && node.descendantsOfType('interpolation').length > 0) return written;
  if (evaluated && (/(?:^|[^\\])\$/.test(body) || holds('call_expression'))) return written;
  const specifier = unquoted(body);
  return specifier === undefined ? undefined : { specifier, computed: false, ...place };
}
