/** The use a macro expansion gives: the macro by its name, and for `#externalMacro(module: "M", type: "T")` the type `M.T` it names in two strings. */
import type { Node } from 'web-tree-sitter';
import { swiftWritten } from './swift-facts.mjs';
import { swiftName } from './swift-syntax.mjs';
import type { SwiftFound } from './swift-scope.mjs';

/** The text of a string literal with nothing but text in it. */
function plain(node: Node | null | undefined): string | undefined {
  if (node?.type !== 'string_literal') return undefined;
  const content = node.namedChildren.filter((child) => child !== null && child.type !== 'string_open' && child.type !== 'string_close');
  return content.length === 1 && content[0]!.type === 'string_content' ? content[0]!.text : undefined;
}

export function swiftMacroUse(node: Node): SwiftFound | undefined {
  const name = node.childForFieldName('name');
  if (name === null || name.text === '') return undefined;
  const written = swiftName(name);
  const module = node.namedChildren.find((child) => child?.type === 'module_selector')?.childForFieldName('name');
  if (written !== 'externalMacro') return { form: 'swift-macro', written: swiftWritten([written], module ? swiftName(module) : undefined), node: name };
  const list = node.namedChildren.find((child) => child?.type === 'argument_clause');
  const read = new Map<string, Node | null>();
  for (const argument of list?.namedChildren ?? []) {
    const label = argument?.childForFieldName('label');
    if (label) read.set(label.text, argument!.childForFieldName('value'));
  }
  const from = plain(read.get('module'));
  const type = plain(read.get('type'));
  return from && type ? { form: 'swift-declaration', written: swiftWritten([from, type]), node: read.get('type')! } : undefined;
}
