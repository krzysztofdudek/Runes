/** The key paths of SwiftUI's environment: `@Environment(\.act)`, `.environment(\.act, …)` and `.transformEnvironment(\.act)` use what adds `act` to `EnvironmentValues`. */
import type { Node } from 'web-tree-sitter';
import { swiftWritten } from './swift-facts.mjs';
import { swiftName, swiftTypePath } from './swift-syntax.mjs';
import type { SwiftFound } from './swift-scope.mjs';

const METHODS: ReadonlySet<string> = new Set(['environment', 'transformEnvironment']);

/** The argument list of an attribute or a call that reads the environment. */
function readers(node: Node): Node | undefined {
  if (node.type === 'attribute') {
    const name = node.childForFieldName('name');
    if (name === null || swiftTypePath(name)?.names.at(-1)?.name !== 'Environment') return undefined;
    return node.namedChildren.find((child) => child?.type === 'attribute_arguments') ?? undefined;
  }
  if (node.type !== 'call_expression') return undefined;
  const called = node.childForFieldName('function');
  if (called?.type !== 'member_expression' || !METHODS.has(called.childForFieldName('member')?.text ?? '')) return undefined;
  return node.childForFieldName('arguments') ?? undefined;
}

export function swiftEnvironmentUse(node: Node): SwiftFound | undefined {
  const first = readers(node)?.namedChildren.find((child) => child?.type === 'argument');
  const path = first?.childForFieldName('value');
  if (path?.type !== 'key_path_expression') return undefined;
  const component = path.namedChild(0);
  const name = component?.type === 'key_path_component' ? component.namedChild(0) : null;
  if (name?.type !== 'identifier' || name.text === 'self') return undefined;
  return { form: 'swift-environment', written: swiftWritten([swiftName(name)]), node: name };
}
