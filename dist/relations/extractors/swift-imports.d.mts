/** The use an `import` gives: the module, or, where it names a kind, the one declaration (docs/languages/swift.md, "What is a use"). */
import type { Node } from 'web-tree-sitter';
import type { SwiftFound } from './swift-scope.mjs';
export declare function swiftImportUse(node: Node): SwiftFound | undefined;
