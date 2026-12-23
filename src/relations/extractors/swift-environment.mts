/** The key paths of SwiftUI's environment: `@Environment(\.act)`, `.environment(\.act, …)` and `.transformEnvironment(\.act)` use what adds `act` to `EnvironmentValues`, `@FocusedValue(\.card)`, `@FocusedBinding(\.card)`, `.focusedValue(\.card, …)` and `.focusedSceneValue(\.card, …)` what adds `card` to `FocusedValues`. Of a longer path, `\.act.x`, the first name is the use. */
import type { Node } from 'web-tree-sitter';
import { swiftWritten } from './swift-facts.mjs';
import { swiftName, swiftTypePath } from './swift-syntax.mjs';
import type { SwiftFound } from './swift-scope.mjs';

/** The names before the first one of a written use: none for `EnvironmentValues`. */
const ATTRIBUTES: ReadonlyMap<string, readonly string[]> = new Map([['Environment', []], ['FocusedValue', ['FocusedValues']], ['FocusedBinding', ['FocusedValues']]]);
const METHODS: ReadonlyMap<string, readonly string[]> = new Map([['environment', []], ['transformEnvironment', []], ['focusedValue', ['FocusedValues']], ['focusedSceneValue', ['FocusedValues']]]);

/** The argument list of an attribute or a call that reads the environment, and what its key path starts at. */
function readers(node: Node): { list: Node; root: readonly string[] } | undefined {
  if (node.type === 'attribute') {
    const name = node.childForFieldName('name');
    const root = ATTRIBUTES.get((name === null ? undefined : swiftTypePath(name)?.names.at(-1)?.name) ?? '');
    const list = node.namedChildren.find((child) => child?.type === 'attribute_arguments');
    return root && list ? { list, root } : undefined;
  }
  const method = node.childForFieldName('function')?.childForFieldName('member');
  const root = method ? METHODS.get(method.text) : undefined;
  const list = root && node.childForFieldName('arguments');
  return root && list ? { list, root } : undefined;
}

export function swiftEnvironmentUse(node: Node): SwiftFound | undefined {
  const reader = readers(node);
  const first = reader?.list.namedChildren.find((child) => child?.type === 'argument');
  const path = first?.childForFieldName('value');
  if (path?.type !== 'key_path_expression') return undefined;
  const component = path.namedChild(0);
  const name = component?.type === 'key_path_component' ? component.namedChild(0) : null;
  if (name?.type !== 'identifier' || name.text === 'self') return undefined;
  return { form: 'swift-environment', written: swiftWritten([...reader!.root, swiftName(name)]), node: name };
}
