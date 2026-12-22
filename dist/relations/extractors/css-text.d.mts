import type { Node } from 'web-tree-sitter';
/**
 * The value of a `string` node or of a `url()` as CSS reads it, escapes included, for both stylesheet grammars. It is taken from the source text, because a grammar cuts an address into pieces. undefined: CSS reads no address there (a broken string, or a `url()` with a space, a comment or `var()` inside). What Sass interpolates is returned as written: whether an address is computed is the reader's question.
 */
export declare function cssText(node: Node): string | undefined;
