import type { Node } from 'web-tree-sitter';
import { cssDropped } from './css-dropped.mjs';
import { valueNames } from './css-from.mjs';
import { valueNamed } from './css-less-shared.mjs';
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

/** The statements of Sass that hold values beside those of a property: a variable, what a function returns, the default of a parameter, what `with` sets, the arguments of a mixin and of a content block, and what `@each` goes through. */
const SASS_VALUES = ['variable_declaration', 'value_statement', 'parameters', 'configuration', 'include_statement', 'content_statement', 'each_statement'];

/** What of such a statement holds values: all of it but its block. */
function valuesOf(statement: Node): Node[] {
  if (statement.type === 'value_statement' && statement.firstChild?.text !== '@return') return [];
  if (!/^(?:include|content|each)_statement$/.test(statement.type)) return [statement];
  const parts = statement.children;
  const block = parts.findIndex((part) => part.type === '{' || part.type === 'parameters');
  return block === -1 ? [statement] : parts.slice(0, block);
}

/** Whether Vite moves this `url()` back to the partial it stands in. Vite finds it by this text, so it passes over `URL()` and a string with anything behind it. */
const movedByVite = (call: Node): boolean => /^url\((?:\s*(?:'[^']+'|"[^"]+")\s*|(?:\\.|[^'")\\])+)\)$/.test(call.text);

/** The form of a `url()` in a `.scss` file. The tools that move one back to a partial differ: Angular passes over one with no space, comma or colon before it, and Next.js goes by the place Sass gives the whole value, which for a variable is often the place of its use. */
function sassForm(call: Node, content: string, inProperty: boolean): StyleCallForm {
  if (!movedByVite(call)) return 'url-string';
  const nested = !/[\s,:]/.test(content[call.startIndex - 1] ?? '');
  return inProperty ? (nested ? 'url-nested' : 'url') : nested ? 'url-value-nested' : 'url-value';
}

/** The addresses in values. */
export function cssUrlUses(file: ParsedFile): DetectedDep[] {
  const sass = file.language === 'scss';
  const holders = file.tree.rootNode.descendantsOfType(sass ? ['property_declaration', ...SASS_VALUES] : 'property_declaration');
  if (holders.length === 0) return [];
  const dropped = sass ? undefined : cssDropped(file);
  const names = valueNames(file);
  const lineOf = lineReader(file.content);
  const out: DetectedDep[] = [];
  // A declaration may stand inside another: in the value of a custom property, or a nested property of Sass. Its addresses are read with the outer one, once.
  let walked = 0;
  for (const holder of holders) {
    if (holder.startIndex < walked || dropped?.(holder) === true) continue;
    const isProperty = holder.type === 'property_declaration';
    const values = isProperty ? [holder] : valuesOf(holder);
    walked = values[values.length - 1]?.endIndex ?? walked;
    const custom = isProperty && isCustom(holder);
    for (const node of values.flatMap((value) => value.descendantsOfType(['url', 'call_expression']))) {
      const name = functionName(node);
      const found: Array<[CssAddress | undefined, StyleCallForm]> = name === 'url'
        ? [[cssAddress(node, file.language), sass ? sassForm(node, file.content, isProperty) : 'url']]
        : addressStrings(node, name).map((string) => [cssAddress(string, file.language), 'url-string']);
      for (const [address, form] of found) {
        if (address === undefined || !namesAFile(address) || valueNamed(names, address.specifier)) continue;
        out.push(single({ kind: 'path', specifier: address.specifier, callForm: address.computed || (custom && relative(address.specifier)) ? 'computed' : form }, 'import', lineOf(address)));
      }
    }
  }
  return out;
}
