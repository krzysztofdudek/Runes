import type { Node } from 'web-tree-sitter';
import type { ParsedFile } from './types.mjs';

/** The at-rules a browser knows and lets no `@import` follow (CSS Cascade 5 §2). `@layer` counts with a block alone. */
const COUNTING = new Set([
  'namespace', 'media', 'supports', 'container', 'scope', 'starting-style', 'font-face', 'font-feature-values', 'font-palette-values',
  'keyframes', 'counter-style', 'property', 'page', 'position-try', 'view-transition', 'function', 'custom-media', 'mixin', 'when',
]);
const CLOSER: Record<string, string> = { '{': '}', '(': ')', '[': ']' };

const SPACE = /[ \t\n\r\f\ufeff]+/y;
/** A run of name characters and escapes. An escaped line end is no escape. */
const NAME = /(?:[-\w\u0080-\uffff]+|\\[^\n\r\f])+/y;
const STRING: Record<string, RegExp> = {
  '"': /"(?:[^"\\\n\r\f]+|\\(?:\r\n|[\s\S]))*"?/y,
  "'": /'(?:[^'\\\n\r\f]+|\\(?:\r\n|[\s\S]))*'?/y,
};
/** What follows `url(` when no quote does: everything to the `)`, braces and comment marks included (CSS Syntax 3, "consume a url token"). */
const RAW_URL = /(?:[^)\\]+|\\[\s\S])*\)?/y;

/** The characters a name can start with, a number and a lone `-` left out. */
const NAME_START = /^(?:--|-?[^-\d])/;

/** One statement of the sheet or of a block, while it is read. */
interface Item {
  start: number;
  /** The keyword of an at-rule in lower case; undefined for a style rule and a declaration. */
  at: string | undefined;
  /** How many component values its prelude holds so far. */
  parts: number;
  /** Its prelude holds `//`, which no browser reads as a comment. */
  slashes: boolean;
  /** Its prelude holds what no prelude may: at the level of the sheet a `;` or `}`, anywhere an `@import`, and after the address of an `@import` what is no layer, condition or media: another address, or a rule because a `;` is missing. */
  junk: boolean;
}

interface Sheet {
  /** Spans a browser throws away, unsorted. */
  dropped: Array<[number, number]>;
  /** Where the `@import`s that load a sheet start. */
  imports: Set<number>;
  /** The rules of the sheet that have a block, in order. */
  blocks: Array<[number, number]>;
}

/** Reads the text as a browser splits it into rules (CSS Syntax 3 §5), in one pass and with no recursion. */
function readSheet(text: string): Sheet {
  const sheet: Sheet = { dropped: [], imports: new Set(), blocks: [] };
  /** A rule that counts, or a `@layer` statement after an `@import`, has stood here. */
  let blocked = false;
  let imported = false;
  /** What is open: the brackets, and for each `{}` block of a statement the statement it belongs to. */
  const open: Array<{ close: string; owner?: Item }> = [];
  /** How many of them are blocks of statements. */
  let depth = 0;
  let brackets = 0;
  let item: Item | undefined;

  const end = (done: Item, at: number, block: boolean): void => {
    const drop = (): void => void sheet.dropped.push([done.start, at]);
    if (depth > 0) {
      if (done.slashes || done.junk || done.at === 'import') drop();
      return;
    }
    if (block) sheet.blocks.push([done.start, at]);
    if (done.at === 'import') {
      // One with a broken condition loads nothing that applies, but it stands: a `@layer` statement after it ends the imports.
      if (!block) imported = true;
      if (block || blocked || done.slashes || done.junk) drop();
      else sheet.imports.add(done.start);
      return;
    }
    if (done.slashes || done.junk || (done.at === undefined && !block)) drop();
    const name = done.at?.replace(/^-\w+-(?=keyframes$)/, '');
    // A keyword written with an escape is not read, so it counts.
    if (name === undefined ? block : name.includes('\\') || COUNTING.has(name) || (name === 'layer' && (block || imported))) blocked = true;
  };

  const run = (pattern: RegExp, from: number): number => {
    pattern.lastIndex = from;
    return pattern.test(text) ? pattern.lastIndex : from;
  };

  let i = 0;
  while (i < text.length) {
    const char = text[i]!;
    const space = run(SPACE, i);
    if (space > i) {
      i = space;
      continue;
    }
    if (char === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      i = close === -1 ? text.length : close + 2;
      continue;
    }
    if (depth === 0 && item === undefined) {
      const cdo = text.startsWith('<!--', i) ? 4 : text.startsWith('-->', i) ? 3 : 0;
      if (cdo > 0) {
        i += cdo;
        continue;
      }
    }
    const top = brackets === 0;
    if (top && depth > 0 && char === '}') {
      if (item !== undefined) end(item, i, false);
      const { owner } = open.pop()!;
      depth--;
      end(owner!, i + 1, true);
      item = undefined;
      i++;
      continue;
    }
    if (top && depth > 0 && char === ';' && item === undefined) {
      i++;
      continue;
    }
    if (item === undefined) {
      const after = char === '@' ? run(NAME, i + 1) : i + 1;
      item = { start: i, at: char === '@' && after > i + 1 ? text.slice(i + 1, after).toLowerCase() : undefined, parts: 0, slashes: false, junk: false };
      if (item.at !== undefined) {
        i = after;
        continue;
      }
    }
    if (top) item.parts++;
    /** After the address of an `@import`, where layers, conditions and media stand. */
    const condition = top && item.at === 'import' && item.parts > 1;
    if (char === '"' || char === "'") {
      if (condition) item.junk = true;
      i = run(STRING[char]!, i);
      continue;
    }
    if (char === '@') {
      const after = run(NAME, i + 1);
      if (condition || text.slice(i + 1, after).toLowerCase() === 'import') item.junk = true;
      i = Math.max(after, i + 1);
      continue;
    }
    const word = run(NAME, i);
    if (word > i) {
      const fn = text[word] === '(' ? text.slice(i, word).toLowerCase() : undefined;
      if (condition && (fn === 'url' || fn === 'src' || !NAME_START.test(text.slice(i, word)))) item.junk = true;
      if (fn === 'url') {
        const inside = run(SPACE, word + 1);
        if (text[inside] !== '"' && text[inside] !== "'") {
          i = run(RAW_URL, word + 1);
          continue;
        }
      }
      if (fn !== undefined) {
        open.push({ close: ')' });
        brackets++;
        i = word + 1;
        continue;
      }
      i = word;
      continue;
    }
    if (char === '/' && text[i + 1] === '/') {
      item.slashes = true;
      // One character alone: the second `/` may open a comment.
      i++;
      continue;
    }
    if (top && char === ';') {
      if (item.at !== undefined || depth > 0) {
        end(item, i + 1, false);
        item = undefined;
      } else item.junk = true;
      i++;
      continue;
    }
    if (top && (char === '}' || (condition && char !== ',' && char !== '('))) item.junk = true;
    if (top && char === '{') {
      open.push({ close: '}', owner: item });
      depth++;
      item = undefined;
    } else if (CLOSER[char] !== undefined) {
      open.push({ close: CLOSER[char]! });
      brackets++;
    } else if (!top && open[open.length - 1]!.close === char) {
      open.pop();
      brackets--;
    }
    i++;
  }
  if (item !== undefined) end(item, text.length, false);
  while (open.length > 0) {
    const { owner } = open.pop()!;
    if (owner === undefined) continue;
    depth--;
    end(owner, text.length, true);
  }
  return sheet;
}

/** The spans sorted and joined where they meet. */
function joined(spans: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [start, stop] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last !== undefined && start <= last[1]) last[1] = Math.max(last[1], stop);
    else out.push([start, stop]);
  }
  return out;
}

const isImport = (node: Node): boolean => node.type === 'query_statement' && node.firstChild?.text.toLowerCase() === '@import';

/** Which nodes of a `.css` tree a browser throws away: ask once for a file, then about any node of it. */
export function cssDropped(file: ParsedFile): (node: Node) => boolean {
  const { dropped, imports, blocks } = readSheet(file.content);
  // An error at the level of the sheet: the reader of the grammar has recovered in its own way, so no `@import` after it is trusted, nor the next block.
  const root = file.tree.rootNode;
  const errors = root.hasError ? root.children.filter((node) => node.isError || node.isMissing).map((node) => node.startIndex) : [];
  if (errors.length > 0) {
    for (const start of imports) if (start > errors[0]!) imports.delete(start);
    let next = 0;
    for (const error of errors) {
      while (next < blocks.length && blocks[next]![1] <= error) next++;
      if (next < blocks.length) dropped.push(blocks[next]!);
    }
  }
  const spans = joined(dropped);
  const inside = (at: number): boolean => {
    let lo = 0;
    let hi = spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (spans[mid]![0] <= at) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 && at < spans[lo - 1]![1];
  };
  return (node) => (isImport(node) ? !imports.has(node.startIndex) || node.children.some((child) => child.isMissing) : inside(node.startIndex));
}
