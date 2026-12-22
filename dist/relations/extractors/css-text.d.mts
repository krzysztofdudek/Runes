import type { Node } from 'web-tree-sitter';
import type { Start } from './lines.mjs';
/** An address written in a stylesheet, and the place it starts at, for a `LineOf` to tell its line. */
export interface CssAddress extends Start {
    /** The address with its escapes read, or as it is written when it is computed. */
    specifier: string;
    /** Sass works the address out: it holds an interpolation, a variable or a calculation. Always false in CSS, where `$x` and `#{` are characters like others. */
    computed: boolean;
}
/**
 * The address a `string` node or a `url()` holds, for both stylesheet grammars; a `url()` of a custom property is a `call_expression`. It is read from the source text, because a grammar cuts an address into pieces. undefined: there is no address, because the string is broken, or the `url()` holds a space, `var()` or a comment that CSS does not allow there. The argument of `src()` and a string of `image-set()` are `string` nodes, to be asked about by themselves.
 *
 * `language` is the sheet's: Sass evaluates what CSS reads as it stands.
 */
export declare function cssAddress(node: Node, language: string): CssAddress | undefined;
