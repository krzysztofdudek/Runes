import type { Node } from 'web-tree-sitter';
import { lineReader } from './lines.mjs';
import { lessAddress, lessUse } from './less-text.mjs';
import type { DetectedDep, ParsedFile } from './types.mjs';

/** A `css` right behind `.`, `#`, `&` or `?`, at the end of the address or before `?` or `;`: Less reads such a name as a stylesheet of CSS. */
const CSS_NAME = /[.#&?]css(?:[?;]|$)/;
/** `layer(…)` right behind the address: white space and comments alone between them. Less takes it in lower case only. */
const LAYER = /(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/)*layer(?:\s|\/\*(?:[^*]|\*(?!\/))*\*\/)*\(/y;
const OPTION_NODES = new Set(['list_value', 'parenthesized_value']);
const isUrl = (node: Node): boolean => node.type === 'call_expression' && node.firstChild?.text === 'url';

/** What `(…)` behind `@import` writes: the last of `css` and `less` counts. */
function options(node: Node | undefined): { css: boolean; less: boolean; inline: boolean; reference: boolean } {
  const out = { css: false, less: false, inline: false, reference: false };
  if (node === undefined) return out;
  for (const word of node.text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ').match(/[a-z]+/g) ?? []) {
    if (word === 'css' || word === 'less') [out.css, out.less] = [word === 'css', word === 'less'];
    else if (word === 'inline') out.inline = true;
    else if (word === 'reference') out.reference = true;
  }
  return out;
}

/** The address and the options of one `@import`. A broken place among them stands in an `ERROR` node, which is read through. */
function parts(statement: Node): { address: Node | undefined; options: Node | undefined } {
  let found: Node | undefined;
  for (const child of statement.children.slice(1).flatMap((node) => (node.isError ? node.children : [node]))) {
    if (OPTION_NODES.has(child.type)) found ??= child;
    else if (child.type === 'string_value' || isUrl(child)) return { address: child, options: found };
  }
  return { address: undefined, options: found };
}

/** One `@import`: the use it gives, or none. `top`: it stands in no block. */
function importUse(statement: Node, content: string, top: boolean, line: (address: { startIndex: number; startPosition: Node['startPosition'] }) => number): DetectedDep | undefined {
  const keyword = statement.firstChild;
  if (keyword?.text !== '@import') return undefined;
  const found = parts(statement);
  if (found.address === undefined) return undefined;
  const address = lessAddress(found.address);
  if (address === undefined) return undefined;
  const { css, less, inline, reference } = options(found.options);
  LAYER.lastIndex = found.address.endIndex;
  const layered = !inline && LAYER.test(content);
  const spaced = /\s/.test(content[keyword.endIndex] ?? '');
  const left = !spaced || layered || (!less && !inline && (css || CSS_NAME.test(address.written)));
  if (!left) return lessUse(address, inline ? 'less-inline' : 'less-import', line(address));
  // What stays in the output counts only where Less moves it to the top: not from a block, not when `reference` drops it, not when `~` takes its quotes off.
  if (!top || reference || address.escaped) return undefined;
  return lessUse(address, 'style-import', line(address));
}

/** What Less itself opens: `@import`, `@plugin`, `data-uri()`, `image-size()` and its two neighbours; and which `@import` Less leaves in its output. */
export function lessLoadUses(file: ParsedFile): DetectedDep[] {
  const { content } = file;
  const lineOf = lineReader(content);
  const out: DetectedDep[] = [];
  // In document order, a block before what stands in it: an `@import` that starts before the furthest end of a block stands in one.
  let blocksUntil = 0;
  for (const node of file.tree.rootNode.descendantsOfType(['block', 'import_statement'])) {
    if (node === null) continue;
    if (node.type === 'block') {
      blocksUntil = Math.max(blocksUntil, node.endIndex);
      continue;
    }
    const use = importUse(node, content, node.startIndex >= blocksUntil, lineOf);
    if (use !== undefined) out.push(use);
  }
  return out;
}
