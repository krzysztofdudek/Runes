import type { Node } from 'web-tree-sitter';
import { lessAddress, lessUrlInString, lessUse, type LessAddress } from './less-text.mjs';
import { lineReader } from './lines.mjs';
import { single, type DetectedDep, type ParsedFile } from './types.mjs';

/** The functions whose bare strings are addresses, their vendor prefix aside. */
const STRING_FUNCTIONS = new Set(['src', 'image-set']);

export function functionName(call: Node): string {
  const first = call.firstNamedChild;
  return first?.type === 'function_name' ? first.text.toLowerCase().replace(/^-\w+-/, '') : '';
}

/**
 * Every node of the tree in the order of the file, with whether it stands where Less holds a value: in a declaration (a property, a variable, a map, a detached ruleset), among the arguments of a mixin call or in the parameters of a mixin. A block starts anew. `visit` returns false to leave the children out.
 */
export function walkValues(root: Node, visit: (node: Node, inValue: boolean) => boolean): void {
  const stack: Array<[Node, boolean]> = [[root, false]];
  while (stack.length > 0) {
    const [node, inValue] = stack.pop()!;
    if (!visit(node, inValue)) continue;
    const children = node.children;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i]!;
      const value = child.type !== 'block' && (inValue || node.type === 'declaration' || node.type === 'parameters' || (node.type === 'mixin_statement' && child.type === 'arguments'));
      stack.push([child, value]);
    }
  }
}

/** The strings that are addresses of `src()` or `image-set()`: its own arguments, not those of a function inside it, as `type()`. */
function addressStrings(call: Node, name: string): Node[] {
  if (!STRING_FUNCTIONS.has(name)) return [];
  const list = call.namedChildren.find((child) => child.type === 'arguments');
  if (list === undefined) return [];
  const parts = list.namedChildren.filter((child) => !/comment$/.test(child.type));
  if (name === 'image-set') return parts.filter((part) => part.type === 'string_value');
  // As in `@import`: one string, then modifiers, with no `var()` among them.
  const [string, ...modifiers] = parts;
  return string?.type !== 'string_value' || modifiers.some((child) => child.type === 'string_value' || /^var\(/i.test(child.text)) ? [] : [string];
}

/** A custom property is read where `var()` stands by a browser and where it is set by a bundler, so a relative address in it names no one file. The `initial-value` of `@property` is the same. */
const isCustom = (declaration: Node): boolean => /^(?:--|initial-value$)/i.test(declaration.firstNamedChild?.text ?? '');
const relative = (specifier: string): boolean => !/^(?:[a-z][a-z0-9+.-]*:|[/~])/i.test(specifier);

/** The addresses in values. */
export function lessUrlUses(file: ParsedFile): DetectedDep[] {
  const lineOf = lineReader(file.content);
  const out: DetectedDep[] = [];
  const custom: number[] = [];
  const add = (address: LessAddress | undefined, callForm: 'url' | 'url-string', inCustom: boolean): void => {
    if (address === undefined) return;
    const dep = lessUse(address, callForm, lineOf(address));
    if (dep === undefined) return;
    const [hint] = dep.candidates;
    out.push(inCustom && hint?.kind === 'path' && relative(hint.specifier) ? single({ kind: 'path', specifier: hint.specifier, callForm: 'computed' }, 'import', dep.line) : dep);
  };
  walkValues(file.tree.rootNode, (node, inValue) => {
    if (node.type === 'declaration' && isCustom(node)) custom.push(node.endIndex);
    if (!inValue || (node.type !== 'call_expression' && node.type !== 'string_value')) return true;
    while (custom.length > 0 && custom[custom.length - 1]! <= node.startIndex) custom.pop();
    if (node.type === 'string_value') {
      add(lessUrlInString(node), 'url', custom.length > 0);
      return true;
    }
    const name = functionName(node);
    const inCustom = custom.length > 0;
    if (name === 'url') {
      add(lessAddress(node), 'url', inCustom);
      // What a url() holds is its address alone, and reading inside it again would cost its length once more for each url() around it.
      return false;
    }
    // Less writes the string behind `~` without its quotes, so no tool takes it for an address here.
    for (const string of addressStrings(node, name)) {
      const address = lessAddress(string);
      if (address?.escaped === false) add(address, 'url-string', inCustom);
    }
    return true;
  });
  return out;
}
