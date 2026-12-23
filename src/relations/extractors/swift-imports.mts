/** The use an `import` gives: the module, or, where it names a kind, the one declaration (docs/languages/swift.md, "What is a use"). */
import type { Node } from 'web-tree-sitter';
import { swiftWritten, swiftWrittenParts } from './swift-facts.mjs';
import { swiftImport } from './swift-syntax.mjs';
import type { SwiftFound } from './swift-scope.mjs';

export function swiftImportUse(node: Node): SwiftFound | undefined {
  const read = swiftImport(node);
  const path = node.childForFieldName('path');
  if (read === undefined || path === null) return undefined;
  if (read.kind !== undefined) return { form: 'swift-declaration', written: read.path, node: path };
  return { form: 'swift-module', written: swiftWritten([swiftWrittenParts(read.path).names[0]!]), node: path };
}
