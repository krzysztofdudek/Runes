import type { Node } from 'web-tree-sitter';
import type { Start } from './lines.mjs';
import { type DetectedDep, type StyleCallForm } from './types.mjs';
/** An address written in a Less file, and the place it starts at, for a `LineOf` to tell its line. */
export interface LessAddress extends Start {
    /** As the file writes it, without its quotes, `~` and `url()`: nothing is decoded. */
    written: string;
    /** With its escapes read as in CSS, or as it is written when it is computed. */
    specifier: string;
    /** It holds a variable Less works out: `@{a}` or `${a}` anywhere, or `@a`, `@@a`, `$a` at the start of an address without quotes. */
    computed: boolean;
    /** The string stands behind `~`, so Less writes it out without its quotes. */
    escaped: boolean;
}
/**
 * The address a `string_value` node or a `call_expression` named `url` holds, read from its source text; a `url` of any other case is none. The node may stand anywhere: whether an address there counts is the caller's to say. undefined: there is no address, because the node is something else, the string is broken, or the `url()` holds a space, `var()` or a comment that CSS does not allow there.
 */
export declare function lessAddress(node: Node): LessAddress | undefined;
/**
 * The address of the `url()` that a string behind `~` is as a whole: Less writes it without the quotes, so a tool reads that `url()`. Only `@{a}` and `${a}` are variables there, since Less puts nothing else into a string.
 */
export declare function lessUrlInString(node: Node): LessAddress | undefined;
/**
 * The use an address gives under `callForm`, on `line`: the `specifier` of a `less-` form is what the file writes, of any other the address with its escapes read; a computed address takes the form `computed`. undefined: it names no file, being empty, a query alone, `data:`, or, in a `url` or `url-string`, a fragment.
 */
export declare function lessUse(address: LessAddress, callForm: Exclude<StyleCallForm, 'computed'>, line: number): DetectedDep | undefined;
