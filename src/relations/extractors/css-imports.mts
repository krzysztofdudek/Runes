import type { Node } from 'web-tree-sitter';
import { cssDropped } from './css-dropped.mjs';
import { cssAddress, type CssAddress } from './css-text.mjs';
import { lineReader } from './lines.mjs';
import { single, type DetectedDep, type ParsedFile } from './types.mjs';

/** The address an `@import` starts with: a string, a `url()` or `src()` of a string. */
function importAddress(statement: Node, language: string): CssAddress | undefined {
  const first = statement.namedChildren.find((child) => child.type !== 'block_comment');
  if (first?.type === 'string' || first?.type === 'url') return cssAddress(first, language);
  if (first?.type !== 'call_expression' || first.firstNamedChild?.text.toLowerCase() !== 'src') return undefined;
  const args = first.namedChildren.find((child) => child.type === 'arguments')?.namedChildren.filter((child) => child.type !== 'block_comment') ?? [];
  const [string, ...modifiers] = args;
  if (string?.type !== 'string' || modifiers.some((child) => child.type === 'string' || /^var\(/i.test(child.text))) return undefined;
  return cssAddress(string, language);
}

/** Whether the address names a file at all: an empty one, a query alone and `data:`, whose content is in it, do not. */
const namesAFile = (specifier: string): boolean => specifier !== '' && !specifier.startsWith('?') && !/^data:/i.test(specifier);

/** `@import` of plain CSS, in both languages. */
export function cssImportUses(file: ParsedFile): DetectedDep[] {
  // Which `@import` Sass leaves to CSS is not read yet.
  if (file.language !== 'css') return [];
  const statements = file.tree.rootNode.descendantsOfType('query_statement').filter((node) => node.firstChild?.text.toLowerCase() === '@import');
  if (statements.length === 0) return [];
  const dropped = cssDropped(file);
  const lineOf = lineReader(file.content);
  const out: DetectedDep[] = [];
  for (const statement of statements) {
    if (dropped(statement)) continue;
    const address = importAddress(statement, file.language);
    if (address === undefined || !namesAFile(address.specifier)) continue;
    out.push(single({ kind: 'path', specifier: address.specifier, callForm: address.computed ? 'computed' : 'style-import' }, 'import', lineOf(address)));
  }
  return out;
}
