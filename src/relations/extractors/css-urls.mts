import type { Node } from 'web-tree-sitter';
import { cssDropped } from './css-dropped.mjs';
import { valueNamed, valueNames } from './css-from.mjs';
import { cssAddress, type CssAddress } from './css-text.mjs';
import { lineReader } from './lines.mjs';
import { single, type StyleCallForm, type DetectedDep, type ParsedFile } from './types.mjs';

/** The functions whose bare strings are addresses, their vendor prefix aside. */
const STRING_FUNCTIONS = new Set(['src', 'image-set']);

function functionName(node: Node): string {
  const first = node.firstNamedChild;
  return first?.type === 'function_name' ? first.text.toLowerCase().replace(/^-\w+-/, '') : '';
}

/** The strings that are addresses of `src()` or `image-set()`: its own arguments, not those of a function inside it, as `type()`. */
function addressStrings(call: Node, name: string): Node[] {
  if (!STRING_FUNCTIONS.has(name)) return [];
  const list = call.namedChildren.find((child) => child.type === 'arguments' || child.type === 'raw_group');
  if (list === undefined) return [];
  const parts = list.namedChildren.filter((child) => child.type !== 'block_comment');
  if (name === 'image-set') return parts.flatMap((part) => (part.type === 'string' ? [part] : part.type === 'argument' ? part.namedChildren.filter((child) => child.type === 'string') : []));
  // As in `@import`: one string, then modifiers, with no `var()` among them.
  const [string, ...modifiers] = parts[0]?.type === 'argument' ? parts[0].namedChildren : parts;
  return string?.type !== 'string' || modifiers.some((child) => child.type === 'string' || /^var\(/i.test(child.text)) ? [] : [string];
}

/** Whether the address names a file at all. Empty, a query or a fragment alone and `data:` do not; what Sass works out may name one unless it says `data:`. */
const namesAFile = ({ specifier, computed }: CssAddress): boolean => !/^data:/i.test(specifier) && (computed || !/^(?:$|[?#])/.test(specifier));

/** A custom property is read where `var()` stands by a browser and where it is set by a bundler, so a relative address in it names no one file. The `initial-value` that `@property` gives one is the same: Chrome counts it from the page. */
const isCustom = (declaration: Node): boolean => /^(?:--|initial-value$)/i.test(declaration.firstNamedChild?.text ?? '');
const relative = (specifier: string): boolean => !/^(?:[a-z][a-z0-9+.-]*:|[/~])/i.test(specifier);

/** The addresses in values. */
export function cssUrlUses(file: ParsedFile): DetectedDep[] {
  const declarations = file.tree.rootNode.descendantsOfType('property_declaration');
  if (declarations.length === 0) return [];
  const dropped = file.language === 'css' ? cssDropped(file) : undefined;
  const names = valueNames(file);
  const lineOf = lineReader(file.content);
  const out: DetectedDep[] = [];
  // A declaration may stand inside another: in the value of a custom property, or a nested property of Sass. Its addresses are read with the outer one, once.
  let walked = 0;
  for (const declaration of declarations) {
    if (declaration.startIndex < walked || dropped?.(declaration) === true) continue;
    walked = declaration.endIndex;
    const custom = isCustom(declaration);
    for (const node of declaration.descendantsOfType(['url', 'call_expression'])) {
      const name = functionName(node);
      const found: Array<[CssAddress | undefined, StyleCallForm]> = name === 'url'
        ? [[cssAddress(node, file.language), 'url']]
        : addressStrings(node, name).map((string) => [cssAddress(string, file.language), 'url-string']);
      for (const [address, form] of found) {
        if (address === undefined || !namesAFile(address) || valueNamed(names, address.specifier)) continue;
        out.push(single({ kind: 'path', specifier: address.specifier, callForm: address.computed || (custom && relative(address.specifier)) ? 'computed' : form }, 'import', lineOf(address)));
      }
    }
  }
  return out;
}
