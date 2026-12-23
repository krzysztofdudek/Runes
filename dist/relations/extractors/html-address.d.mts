import type { Node, Point } from 'web-tree-sitter';
/** An address written in a page: the value after character references, and the place its first character is written at. */
export interface HtmlAddress {
    specifier: string;
    startIndex: number;
    startPosition: Point;
    /** A named character reference Runes does not read stands before the `?` or `#` of the address, so it does not say which file a browser loads. */
    unread?: true;
}
/** The address an attribute holds, trimmed of HTML's white space; undefined for an attribute without a value and for an empty address. */
export declare function htmlAddress(attribute: Node): HtmlAddress | undefined;
/** The addresses of a `srcset`, in order, split as a browser splits it: a comma parts two candidates only after a descriptor or at the end of an address. A candidate the browser drops for its descriptors gives no address. */
export declare function srcsetAddresses(attribute: Node): HtmlAddress[];
