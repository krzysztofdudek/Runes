import type { Node } from 'web-tree-sitter';
import { AFTER_STRING, isQuoted, placeIn, SPACE, stringAtStart, unquoted } from './css-less-shared.mjs';
import type { Start } from './lines.mjs';
import { single, type DetectedDep, type StyleCallForm } from './types.mjs';

/** An address written in a Less file, and the place it starts at, for a `LineOf` to tell its line. */
export interface LessAddress extends Start {
  /** As the file writes it, without its quotes, `~` and `url()`: nothing is decoded. */
  written: string;
  /** With its escapes read as in CSS, or as it is written when it is computed. */
  specifier: string;
  /** It holds a variable Less works out: `@{a}` or `${a}` anywhere, or `@a`, `@@a`, `$a` at the start of an address without quotes. */
  computed: boolean;
  /** The string stands behind `~`, so Less writes it out without its quotes. */
  escaped: boolean;
}

/** `@{a}`, `${a}` and `@{m[k]}`. No branch takes a `{`, so a long run of `@{` is read once. */
const INTERPOLATION = /[@$]\{[\w-]+(?:\[[^\][{}]*\])*\}/;
const VARIABLE_AT_START = /^(?:@@?|\$)[\w-]/;
const ESCAPED_STRING = /^~\s*["']/;
/** A string that holds one `url()` and nothing else. Every branch starts with its own character, so the match is linear. */
const WHOLE_URL = /^\s*url\(\s*(?:"[^"\\]*(?:\\[^][^"\\]*)*"|'[^'\\]*(?:\\[^][^'\\]*)*'|(?:[^"'()\s\\]|\\[^])*)\s*\)\s*$/;

/** The string at the start of `text`, `~` before it or not; `open` is where its quote stands, `end` the place behind it. */
function quoted(text: string): { written: string; specifier: string; computed: boolean; escaped: boolean; open: number; end: number } | undefined {
  const escaped = text[0] === '~';
  let open = escaped ? 1 : 0;
  while (escaped && SPACE.has(text[open] ?? '')) open++;
  const string = text.slice(open);
  if (!isQuoted(string)) return undefined;
  const read = stringAtStart(string);
  if (read === undefined) return undefined;
  // Less turns every line end into LF before it reads, and opens the name of a string continued with `\` with that LF in it.
  const written = string.slice(1, read[1] - 1).replace(/\r\n?/g, '\n');
  const computed = INTERPOLATION.test(written);
  return { written, specifier: computed ? written : read[0], computed, escaped, open, end: open + read[1] };
}

/** The end of an address without quotes: the white space behind it left off, but for one a `\` escapes. */
function trimmed(body: string): string {
  let end = body.length;
  while (end > 0 && SPACE.has(body[end - 1]!) && body[end - 2] !== '\\') end--;
  return body.slice(0, end);
}

/**
 * The address a `string_value` node or a `call_expression` named `url` holds, read from its source text; a `url` of any other case is none. The node may stand anywhere: whether an address there counts is the caller's to say. undefined: there is no address, because the node is something else, the string is broken, or the `url()` holds a space, `var()` or a comment that CSS does not allow there.
 */
export function lessAddress(node: Node): LessAddress | undefined {
  if (node.type !== 'string_value' && node.type !== 'call_expression') return undefined;
  const text = node.text;
  if (node.type === 'string_value') {
    const read = quoted(text);
    if (read === undefined || read.end !== text.length) return undefined;
    const { written, specifier, computed, escaped, open } = read;
    return { written, specifier, computed, escaped, ...placeIn(node, text, open) };
  }
  if (!text.startsWith('url(') || !text.endsWith(')')) return undefined;
  let start = 4;
  while (SPACE.has(text[start] ?? '')) start++;
  const body = text.slice(start, -1);
  const place = placeIn(node, text, start);
  if (isQuoted(body) || ESCAPED_STRING.test(body)) {
    const read = quoted(body);
    if (read === undefined) return undefined;
    const rest = body.slice(read.end);
    if (/var\(/i.test(rest) || !AFTER_STRING.test(rest)) return undefined;
    const { written, specifier, computed, escaped } = read;
    return { written, specifier, computed, escaped, ...place };
  }
  if (/var\(/i.test(body)) return undefined;
  // Less opens a name with the white space that stands behind it, so `url(a )` leads to no file.
  const written = body.replace(/\r\n?/g, '\n');
  const computed = VARIABLE_AT_START.test(written) || INTERPOLATION.test(written);
  const specifier = computed ? trimmed(body) : unquoted(body);
  return specifier === undefined ? undefined : { written, specifier, computed, escaped: false, ...place };
}

/**
 * The address of the `url()` that a string behind `~` is as a whole: Less writes it without the quotes, so a tool reads that `url()`. Only `@{a}` and `${a}` are variables there, since Less puts nothing else into a string.
 */
export function lessUrlInString(node: Node): LessAddress | undefined {
  const string = quoted(node.text);
  if (string?.escaped !== true || string.end !== node.text.length || !WHOLE_URL.test(string.written)) return undefined;
  let start = string.written.indexOf('(') + 1;
  while (SPACE.has(string.written[start] ?? '')) start++;
  const body = string.written.slice(start, string.written.lastIndexOf(')'));
  const read = isQuoted(body) ? quoted(body) : undefined;
  const written = read?.written ?? trimmed(body);
  const computed = INTERPOLATION.test(written);
  const specifier = computed ? written : read === undefined ? unquoted(body) : read.specifier;
  return specifier === undefined ? undefined : { written, specifier, computed, escaped: true, ...placeIn(node, node.text, string.open + 1 + start) };
}

/**
 * The use an address gives under `callForm`, on `line`: the `specifier` of a `less-` form is what the file writes, of any other the address with its escapes read; a computed address takes the form `computed`. undefined: it names no file, being empty, a query alone, `data:`, or, in a `url` or `url-string`, a fragment.
 */
export function lessUse(address: LessAddress, callForm: Exclude<StyleCallForm, 'computed'>, line: number): DetectedDep | undefined {
  const specifier = callForm.startsWith('less-') ? address.written : address.specifier;
  const fragment = (callForm === 'url' || callForm === 'url-string') && specifier.startsWith('#');
  if (/^data:/i.test(specifier) || (!address.computed && (specifier === '' || specifier.startsWith('?') || fragment))) return undefined;
  return single({ kind: 'path', specifier, callForm: address.computed ? 'computed' : callForm }, 'import', line);
}
