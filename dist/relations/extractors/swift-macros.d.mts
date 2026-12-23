/** The use a macro expansion gives: the macro by its name, and for `#externalMacro(module: "M", type: "T")` the type `M.T` it names in two strings. */
import type { Node } from 'web-tree-sitter';
import type { SwiftFound } from './swift-scope.mjs';
export declare function swiftMacroUse(node: Node): SwiftFound | undefined;
