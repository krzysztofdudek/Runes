import type { Node } from 'web-tree-sitter';
import type { ParsedFile } from './types.mjs';
/**
 * The tokens of an at-rule from `at` to its `;`, comments left out; undefined when a `;` is missing, which Less refuses, or a block follows. The grammar gives a tree of errors for a list of names without parentheses, so the text is read. Each scan stops at the next `@value`, so all of them together read the file once.
 */
export declare function tokensFrom(text: string, at: number): Array<[string, number]> | undefined;
/** The rules that write `@value`; the grammar reads them as either kind. */
export declare const isValueRule: (node: Node) => boolean;
/** Every name `@value` gives in a sheet: those it takes from another file, or the one it defines. */
export declare function lessValueNames(file: ParsedFile): ReadonlySet<string>;
