import type { Node, Point } from 'web-tree-sitter';

/** An address written in a page: the value after character references, and the place its first character is written at. */
export interface HtmlAddress {
  specifier: string;
  startIndex: number;
  startPosition: Point;
  /** A named character reference Runes does not read stands before the `?` or `#` of the address, so it does not say which file a browser loads. */
  unread?: true;
}

/** A value with its character references read; `at` gives the offset in the written text of a character of `text`. */
interface Value {
  text: string;
  at: (index: number) => number;
  node: Node;
  raw: string;
  /** Where in `text` a named reference Runes does not read starts, in order. */
  unread: number[];
}

/** HTML's white space: no other character is trimmed or parts two candidates. */
const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', AMP: '&', LT: '<', GT: '>', QUOT: '"' };
/** What a numeric reference from 0x80 to 0x9F reads as, by the table of the standard (13.2.5.80). */
const C1 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
/** Without its `;` a name counts only where neither `=` nor a letter or digit follows, and `apos` never does (13.2.5.73). */
const REFERENCE = /&(?:#[xX]([0-9a-fA-F]+);?|#([0-9]+);?|(amp|lt|gt|quot|nbsp|AMP|LT|GT|QUOT)(?:;|(?![=0-9A-Za-z]))|(apos);|([0-9A-Za-z]+);)/g;

function numbered(code: number): string {
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '\ufffd';
  return code >= 0x80 && code <= 0x9f ? C1[code - 0x80]! : String.fromCodePoint(code);
}

/** The value of an attribute; undefined when it has none, an opening quote and no closing one, or a second `=`, which a browser takes into the value and the reader leaves out. */
function valueOf(attribute: Node): Value | undefined {
  const node = attribute.namedChildren.find((child) => child.type !== 'attribute_name' && child.type.endsWith('attribute_value'));
  if (node === undefined || attribute.namedChildren[1]!.type === 'ERROR') return undefined;
  const written = node.text;
  const quote = node.type === 'unquoted_attribute_value' ? '' : written[0]!;
  if (quote !== '' && (written.length < 2 || !written.endsWith(quote))) return undefined;
  const skip = quote.length;
  const raw = written.slice(skip, written.length - skip);
  if (!raw.includes('&')) return { text: raw, at: (i) => i + skip, node, raw: written, unread: [] };
  const unread: number[] = [];
  const parts: string[] = [];
  const offsets: number[] = [];
  let done = 0;
  const literal = (end: number): void => {
    parts.push(raw.slice(done, end));
    for (let i = done; i < end; i++) offsets.push(i + skip);
  };
  for (const m of raw.matchAll(REFERENCE)) {
    if (m[5] !== undefined) {
      unread.push(offsets.length + m.index - done);
      continue;
    }
    literal(m.index);
    const name = m[3] ?? m[4];
    const char = name !== undefined ? NAMED[name]! : numbered(Number.parseInt(m[1] ?? m[2]!, m[1] !== undefined ? 16 : 10));
    parts.push(char);
    for (let i = 0; i < char.length; i++) offsets.push(m.index + skip);
    done = m.index + m[0].length;
  }
  literal(raw.length);
  return { text: parts.join(''), at: (i) => offsets[i]!, node, raw: written, unread };
}

/** Makes addresses of one value. Asked for in the order of the text, so the lines before are counted once. */
function placer(value: Value): (specifier: string, index: number) => HtmlAddress {
  const { startIndex, startPosition } = value.node;
  let seen = 0;
  let { row, column } = startPosition;
  let next = 0;
  return (specifier, index) => {
    const offset = value.at(index);
    for (; seen < offset; seen++) {
      if (value.raw[seen] === '\n') {
        row++;
        column = 0;
      } else column++;
    }
    while (next < value.unread.length && value.unread[next]! < index) next++;
    const query = specifier.search(/[?#]/);
    const unread = next < value.unread.length && value.unread[next]! < index + (query < 0 ? specifier.length : query);
    return { specifier, startIndex: startIndex + offset, startPosition: { row, column }, ...(unread ? { unread: true as const } : {}) };
  };
}

/** The address an attribute holds, trimmed of HTML's white space; undefined for an attribute without a value and for an empty address. */
export function htmlAddress(attribute: Node): HtmlAddress | undefined {
  const value = valueOf(attribute);
  if (value === undefined) return undefined;
  const { text } = value;
  let start = 0;
  let end = text.length;
  while (start < end && isSpace(text[start])) start++;
  while (end > start && isSpace(text[end - 1])) end--;
  return start === end ? undefined : placer(value)(text.slice(start, end), start);
}

const DIGITS = /^\d+$/;
const FLOAT = /^-?(?:\d+|\d*\.\d+)(?:[eE][+-]?\d+)?$/;

/** Whether a browser keeps a candidate with these descriptors (HTML 4.8.4.3.10, "descriptor parser"). */
function accepted(descriptors: readonly string[]): boolean {
  let width = false;
  let density = false;
  let height = false;
  for (const descriptor of descriptors) {
    const unit = descriptor[descriptor.length - 1];
    const number = descriptor.slice(0, -1);
    if (unit === 'w' && DIGITS.test(number)) {
      if (width || density || Number(number) === 0) return false;
      width = true;
    } else if (unit === 'x' && FLOAT.test(number)) {
      if (width || density || height || Number(number) < 0) return false;
      density = true;
    } else if (unit === 'h' && DIGITS.test(number)) {
      if (height || density || Number(number) === 0) return false;
      height = true;
    } else return false;
  }
  return width || !height;
}

/** The descriptors that start at `from`, and where the next candidate is looked for. */
function descriptorsAt(text: string, from: number): [string[], number] {
  const descriptors: string[] = [];
  let i = from;
  while (isSpace(text[i])) i++;
  let start = i;
  let parens = false;
  const take = (end: number): void => {
    if (end > start) descriptors.push(text.slice(start, end));
  };
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (parens) {
      parens = c !== ')';
    } else if (c === '(') {
      parens = true;
    } else if (c === ',') {
      take(i);
      return [descriptors, i + 1];
    } else if (isSpace(c)) {
      take(i);
      while (isSpace(text[i + 1])) i++;
      start = i + 1;
    }
  }
  take(i);
  return [descriptors, i];
}

/** The addresses of a `srcset`, in order, split as a browser splits it: a comma parts two candidates only after a descriptor or at the end of an address. A candidate the browser drops for its descriptors gives no address. */
export function srcsetAddresses(attribute: Node): HtmlAddress[] {
  const value = valueOf(attribute);
  if (value === undefined) return [];
  const { text } = value;
  const place = placer(value);
  const addresses: HtmlAddress[] = [];
  let i = 0;
  for (;;) {
    while (isSpace(text[i]) || text[i] === ',') i++;
    if (i >= text.length) return addresses;
    const start = i;
    while (i < text.length && !isSpace(text[i])) i++;
    let end = i;
    if (text[end - 1] === ',') {
      while (text[end - 1] === ',') end--;
      addresses.push(place(text.slice(start, end), start));
      continue;
    }
    const [descriptors, next] = descriptorsAt(text, i);
    i = next;
    if (accepted(descriptors)) addresses.push(place(text.slice(start, end), start));
  }
}
