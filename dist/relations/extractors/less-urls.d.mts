import type { Node } from 'web-tree-sitter';
import { type DetectedDep, type ParsedFile } from './types.mjs';
export declare function functionName(call: Node): string;
/**
 * Every node of the tree in the order of the file, with whether it stands where Less holds a value: in a declaration (a property, a variable, a map, a detached ruleset), among the arguments of a mixin call or in the parameters of a mixin. A block starts anew. `visit` returns false to leave the children out.
 */
export declare function walkValues(root: Node, visit: (node: Node, inValue: boolean) => boolean): void;
/** The addresses in values. */
export declare function lessUrlUses(file: ParsedFile): DetectedDep[];
