import type { Node } from 'web-tree-sitter';
import { cssDropped } from './css-dropped.mjs';
import { valueNames } from './css-from.mjs';
import { valueNamed } from './css-less-shared.mjs';
import { cssAddress, type CssAddress } from './css-text.mjs';
import { lineReader } from './lines.mjs';
import { single, type DetectedDep, type ParsedFile } from './types.mjs';

const COMMENTS = new Set(['block_comment', 'inline_comment']);
/** What may stand after an address of `@import` before the item ends. */
const BEFORE_ITEM_END = /(?:\s+|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*)*/y;

/** An `@import` that Vite moves back to the partial it stands in. Vite finds it by this text before Sass runs: the first address of a list, `.css` at its end and nothing but spaces before it. */
const MOVED_BY_VITE = /@import\s+(?:(?:url\()?(?:'[^']+\.css'|"[^"]+\.css")|url\([^'"\s)]+\.css)/y;

/** An item of an `@import` as Sass cuts its list. `plain`: Sass leaves it to CSS. */
export interface ImportItem {
  first: Node;
  plain: boolean;
}

/** The items of one `@import` of a `.scss` sheet, each judged by itself: `url()`, an address that ends in `.css` or names another host, and anything after the address, also what the grammar puts outside the statement, make it plain CSS. */
export function sassImportItems(statement: Node, content: string): ImportItem[] {
  const items: Node[][] = [[]];
  for (const node of statement.children.slice(1)) {
    if (COMMENTS.has(node.type) || node.type === ';') continue;
    if (node.type === ',') items.push([]);
    else items[items.length - 1]!.push(node);
  }
  return items.flatMap((item) => {
    const [first] = item;
    if (first === undefined) return [];
    if (item.length !== 1 || first.type !== 'string') return [{ first, plain: true }];
    BEFORE_ITEM_END.lastIndex = first.endIndex;
    BEFORE_ITEM_END.test(content);
    const next = content[BEFORE_ITEM_END.lastIndex];
    const specifier = cssAddress(first, 'scss')?.specifier ?? '';
    const css = (specifier.length > 4 && specifier.endsWith('.css')) || /^(?:https?:)?\/\//.test(specifier);
    return [{ first, plain: css || !(next === undefined || next === ',' || next === ';' || next === '}') }];
  });
}

/** The address an `@import` starts with: a string, a `url()` or `src()` of a string. */
function importAddress(first: Node | undefined, language: string): CssAddress | undefined {
  if (first?.type === 'string' || first?.type === 'url') return cssAddress(first, language);
  if (first?.type !== 'call_expression' || first.firstNamedChild?.text.toLowerCase() !== 'src') return undefined;
  const args = first.namedChildren.find((child) => child.type === 'arguments')?.namedChildren.filter((child) => child.type !== 'block_comment') ?? [];
  const [string, ...modifiers] = args;
  if (string?.type !== 'string' || modifiers.some((child) => child.type === 'string' || /^var\(/i.test(child.text))) return undefined;
  return cssAddress(string, language);
}

/** Whether the address names a file at all. Empty, a query or a fragment alone and `data:` do not; what Sass works out may name one unless it says `data:`. */
const namesAFile = ({ specifier, computed }: CssAddress): boolean => !/^data:/i.test(specifier) && (computed || (specifier !== '' && !specifier.startsWith('?')));

/** `@import` of plain CSS, in both languages. In a `.scss` file Sass writes the CSS anew: what counts is what it leaves at the top level of the sheet. */
export function cssImportUses(file: ParsedFile): DetectedDep[] {
  const sass = file.language === 'scss';
  const root = file.tree.rootNode;
  // One broken place turns a whole Sass sheet into one error.
  const nodes = sass ? root.children.flatMap((child) => (child.isError ? child.children : [child])) : root.descendantsOfType('query_statement');
  const statements = nodes.filter((node) => {
    if (node.type !== 'query_statement') return false;
    const keyword = node.firstChild?.text;
    return sass ? keyword === '@import' : keyword?.toLowerCase() === '@import';
  });
  if (statements.length === 0) return [];
  const dropped = sass ? undefined : cssDropped(file);
  const names = valueNames(file);
  const lineOf = lineReader(file.content);
  const out: DetectedDep[] = [];
  const movedByVite = (statement: Node, { specifier, startIndex }: CssAddress): boolean => {
    MOVED_BY_VITE.lastIndex = statement.startIndex;
    return specifier.endsWith('.css') && MOVED_BY_VITE.test(file.content) && startIndex < MOVED_BY_VITE.lastIndex;
  };
  for (const statement of statements) {
    if (dropped?.(statement) === true) continue;
    const firsts = sass
      ? sassImportItems(statement, file.content).flatMap((item) => (item.plain ? [item.first] : []))
      : [statement.namedChildren.find((child) => child.type !== 'block_comment')];
    for (const first of firsts) {
      const address = importAddress(first, file.language);
      if (address === undefined || !namesAFile(address) || valueNamed(names, address.specifier)) continue;
      out.push(single({ kind: 'path', specifier: address.specifier, callForm: address.computed ? 'computed' : sass && movedByVite(statement, address) ? 'style-import-css' : 'style-import' }, 'import', lineOf(address)));
    }
  }
  return out;
}
