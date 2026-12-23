import type { Node } from 'web-tree-sitter';
import { lineReader } from './lines.mjs';
import { valueNamed } from './css-less-shared.mjs';
import { lessAddress, lessUse } from './less-text.mjs';
import { lessValueNames } from './less-value.mjs';
import type { DetectedDep, ParsedFile } from './types.mjs';

/** A `css` right behind `.`, `#`, `&` or `?`, at the end of the address or before `?` or `;`: Less reads such a name as a stylesheet of CSS. */
const CSS_NAME = /[.#&?]css(?:[?;]|$)/;
/** Less looks at the last line of an address that has several. */
const isCssName = (written: string): boolean => CSS_NAME.test(written.slice(written.lastIndexOf('\n') + 1));
/** A comment, up to the end of the text where nothing closes it, so a text is read once. */
const COMMENT = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*/g;
const withoutComments = (text: string): string => text.replace(COMMENT, ' ');
const OPTION_NODES = new Set(['list_value', 'parenthesized_value']);
const isUrl = (node: Node): boolean => node.type === 'call_expression' && node.firstChild?.text === 'url';

/** What `(…)` behind `@import` writes: the last of `css` and `less` counts. */
function options(node: Node | undefined): { css: boolean; less: boolean; inline: boolean; reference: boolean } {
  const out = { css: false, less: false, inline: false, reference: false };
  if (node === undefined) return out;
  for (const word of withoutComments(node.text).match(/[a-z]+/g) ?? []) {
    if (word === 'css' || word === 'less') [out.css, out.less] = [word === 'css', word === 'less'];
    else if (word === 'inline') out.inline = true;
    else if (word === 'reference') out.reference = true;
  }
  return out;
}

/** The address and the options of one `@import`. */
function parts(statement: Node): { address: Node | undefined; options: Node | undefined } {
  let found: Node | undefined;
  for (const child of statement.children.slice(1)) {
    if (OPTION_NODES.has(child.type)) found ??= child;
    else if (child.type === 'string_value' || isUrl(child)) return { address: child, options: found };
  }
  return { address: undefined, options: found };
}

/** Whether `layer(…)` stands right behind the address, with nothing but conditions after it: Less then leaves the `@import` in its output. A comma makes it one condition of a list, which Less works out itself. Less takes the word in lower case only. */
function isLayered(behind: string): boolean {
  const text = withoutComments(behind);
  if (!/^\s*layer\s*\(/.test(text)) return false;
  let depth = 0;
  for (const [mark] of text.matchAll(/[(),]/g)) {
    if (mark === '(') depth++;
    else if (mark === ')') depth--;
    else if (depth === 0) return false;
  }
  return true;
}

/** One `@import`: the use it gives, or none. `top`: it stands in no block. `names`: those `@value` gives in the sheet. */
function importUse(statement: Node, content: string, top: boolean, names: ReadonlySet<string>, line: (address: { startIndex: number; startPosition: Node['startPosition'] }) => number): DetectedDep | undefined {
  const keyword = statement.firstChild;
  if (keyword?.text !== '@import') return undefined;
  const found = parts(statement);
  if (found.address === undefined) return undefined;
  const address = lessAddress(found.address);
  if (address === undefined) return undefined;
  const { css, less, inline, reference } = options(found.options);
  const spaced = /\s/.test(content[keyword.endIndex] ?? '');
  // Without white space Less reads no options and writes them out, which is no CSS: no tool takes the file.
  if (!spaced && found.options !== undefined) return undefined;
  // The name of a stylesheet of CSS, or `@import` with no white space behind it, is written out as it stands; one with `layer(…)` once Less has read the file.
  const kept = !spaced || (!less && !inline && (css || isCssName(address.written)));
  if (!kept && (inline || !isLayered(content.slice(found.address.endIndex, statement.endIndex)))) return lessUse(address, inline ? 'less-inline' : 'less-import', line(address));
  // What stays in the output counts only where Less moves it to the top: not from a block, and not when `reference` drops it. An address written out without its quotes names nothing: one behind `~`, and beside `layer(…)` a `url()` without quotes too.
  if (!top || reference || (kept ? address.escaped && found.address.type === 'string_value' : address.escaped || !/["']/.test(content[address.startIndex]!))) return undefined;
  if (valueNamed(names, address.specifier)) return undefined;
  return lessUse(address, 'style-import', line(address));
}

/** What Less itself opens: `@import`, `@plugin`, `data-uri()`, `image-size()` and its two neighbours; and which `@import` Less leaves in its output. */
export function lessLoadUses(file: ParsedFile): DetectedDep[] {
  const { content } = file;
  const lineOf = lineReader(content);
  const names = lessValueNames(file);
  const out: DetectedDep[] = [];
  // In document order, a block before what stands in it: an `@import` that starts before the furthest end of a block stands in one.
  let blocksUntil = 0;
  for (const node of file.tree.rootNode.descendantsOfType(['block', 'import_statement'])) {
    if (node === null) continue;
    if (node.type === 'block') {
      blocksUntil = Math.max(blocksUntil, node.endIndex);
      continue;
    }
    const use = importUse(node, content, node.startIndex >= blocksUntil, names, lineOf);
    if (use !== undefined) out.push(use);
  }
  return out;
}
