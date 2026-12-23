import type { Node } from 'web-tree-sitter';
import { single, type DetectedDep, type ParsedFile } from './types.mjs';
import { lineReader, type Start } from './lines.mjs';
import { htmlAddress } from './html-address.mjs';

/** What opens a value another tool fills in. `%NAME%` needs three capital letters: `%CE%` is a piece of an encoded Greek letter. After such a piece `%A9` goes on with the letter, so `%C3%A9ABC%20` is a name. */
const SIGN = /\{\{|\{%|<%|<\?|\$\{|@\{|#\{|~\{|\[\[|^@|%(?!(?<=%[0-9A-Fa-f]{2}%)[AB][0-9A-F])(?=(?:[0-9_]*[A-Z]){3})[A-Z_][A-Z0-9_]*%/;

/** What opens a part of the text the tool reads and does not write as it stands: its comments first, then its braces. */
const OPENS = /\{\{-?\s*\/\*|\{\{!?--|<%--|<#--|\{#|\{\*(?=[\s*])|@\*|#\*|\{%[-+]?\s*comment(?![\w-])|\{\{|\{%|<%|<\?/g;

/** What closes a comment, by the first two characters of what opened it and the last two. */
const CLOSES_COMMENT: Readonly<Record<string, string>> = { '{{/*': '*/', '{{--': '--}}', '<%--': '--%>', '<#--': '-->', '{#{#': '#}', '{*{*': '*}', '@*@*': '*@', '#*#*': '*#', '{%nt': 'endcomment' };

/** What closes a pair of braces, by its first two characters. */
const CLOSES: Readonly<Record<string, string>> = { '{{': '}}', '{%': '%}', '<%': '%>', '<?': '?>' };

/** A tag of Django or Jinja that pulls in a file. */
const PULLS = /^\{%[-+]?\s*(?:extends|include|import|from)(?![\w-])/;

/** Go's `template` and `block` stand first in their braces. The words also name values (`{{ block.super }}`), so a name or a variable has to follow. */
const FIRST = /^-?\s*(?:template|block)\s*(?=["'`$(])/;

/** Inside the braces of Go and Hugo: a string, closed or not, braces that open again, or a call of a partial, which may stand anywhere and is no field (`.partial`). */
const INSIDE = /"(?:[^"\\\n]|\\.)*"?|`[^`]*`?|'(?:[^'\\\n]|\\.)*'?|\{\{-?|(?<![\w.$-])(?:partialCached|partials\.Include(?:Cached)?|partial)(?=\s*["'`$(]|\s+\.)/g;

const THYMELEAF = new Set(['replace', 'insert', 'include'].flatMap((name) => [`th:${name}`, `data-th-${name}`]));

/** A part of the text between two marks of a template tool. */
export interface Part {
  start: number;
  end: number;
  /** Whether it is a tag that pulls in a file. */
  pulls: boolean;
}

/** Whether an address holds a sign of another tool's template, so the page alone does not say which file it names. */
export function isTemplateAddress(address: string): boolean {
  return SIGN.test(address);
}

const use = (specifier: string, line: number): DetectedDep => single({ kind: 'path', specifier, callForm: 'computed' }, 'import', line);

/** Where the braces that close at `close` really open, and whether they call for a file. `{{` of a script or of plain text may stand before them unclosed. */
function braces(content: string, open: number, close: number): { start: number; pulls: boolean } {
  const text = content.slice(open, close);
  let start = 0;
  let pulls = false;
  const inside = new RegExp(INSIDE);
  inside.lastIndex = text[2] === '-' ? 3 : 2;
  for (let m = inside.exec(text); m !== null; m = inside.exec(text)) {
    if (m[0].startsWith('{{')) {
      start = m.index;
      pulls = false;
    } else if (m[0].startsWith('partial')) pulls = true;
  }
  return { start: open + start, pulls: pulls || FIRST.test(text.slice(start + 2)) };
}

/** The parts of a file between the marks of a template tool, in order. The marks are looked for in the text, inside comments of HTML too: the tool that reads them knows nothing of HTML. */
export function templateParts(content: string): readonly Part[] {
  const parts: Part[] = [];
  // The next close of each kind, looked for again only once the text has passed it.
  const closes = new Map<string, number>();
  const closeFrom = (mark: string | undefined, from: number): number => {
    if (mark === undefined) return -1;
    let close = closes.get(mark);
    if (close === undefined || (close >= 0 && close < from)) closes.set(mark, (close = content.indexOf(mark, from)));
    return close;
  };
  const opens = new RegExp(OPENS);
  for (let open = opens.exec(content); open !== null; open = opens.exec(content)) {
    const mark = open[0].slice(0, 2);
    const comment = CLOSES_COMMENT[mark + open[0].slice(-2)];
    const commentEnd = closeFrom(comment, opens.lastIndex);
    if (commentEnd >= 0) {
      parts.push({ start: open.index, end: commentEnd + comment!.length, pulls: false });
    } else {
      const close = closeFrom(CLOSES[mark], open.index + 2);
      if (close < 0) {
        opens.lastIndex = open.index + 2;
        continue;
      }
      const { start, pulls } = mark === '{{' ? braces(content, open.index, close) : { start: open.index, pulls: mark === '{%' && PULLS.test(content.slice(open.index, close)) };
      parts.push({ start, end: close + 2, pulls });
    }
    opens.lastIndex = parts[parts.length - 1]!.end;
  }
  return parts;
}

/** Whether a place of the text lies inside one of the parts. What stands there is no text of the page: the tool leaves it out or makes something else of it. */
export function insideParts(parts: readonly Part[], index: number): boolean {
  let lo = 0;
  let hi = parts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (parts[mid]!.end <= index) lo = mid + 1;
    else hi = mid;
  }
  return lo < parts.length && parts[lo]!.start <= index;
}

/** The tags that pull in a file. */
function writtenTags(content: string, parts: readonly Part[]): DetectedDep[] {
  const uses: DetectedDep[] = [];
  const lineOf = lineReader(content);
  let row = 0;
  let lineEnd = content.indexOf('\n');
  const startOf = (index: number): Start => {
    for (; lineEnd >= 0 && lineEnd < index; lineEnd = content.indexOf('\n', lineEnd + 1)) row++;
    return { startIndex: index, startPosition: { row, column: 0 } };
  };
  for (const { start, end, pulls } of parts) if (pulls) uses.push(use(content.slice(start, end), lineOf(startOf(start))));
  return uses;
}

/** The attributes by which Thymeleaf pulls in a fragment of another file. */
function thymeleafAttributes(file: ParsedFile): DetectedDep[] {
  if (!/th[:-](?:replace|insert|include)/i.test(file.content)) return [];
  const uses: DetectedDep[] = [];
  const lineOf = lineReader(file.content);
  const read = (attribute: Node): void => {
    if (!THYMELEAF.has(attribute.firstNamedChild?.text.toLowerCase() ?? '')) return;
    const value = htmlAddress(attribute);
    if (value !== undefined) uses.push(use(value.specifier, lineOf(value)));
  };
  const cursor = file.tree.walk();
  try {
    for (;;) {
      if (cursor.nodeType === 'attribute') read(cursor.currentNode);
      else if (cursor.gotoFirstChild()) continue;
      while (!cursor.gotoNextSibling()) if (!cursor.gotoParent()) return uses;
    }
  } finally {
    cursor.delete();
  }
}

/** The files another tool's template pulls in by a tag, which Runes does not follow. */
export function templateTagUses(file: ParsedFile, parts: readonly Part[]): DetectedDep[] {
  return [...writtenTags(file.content, parts), ...thymeleafAttributes(file)];
}
