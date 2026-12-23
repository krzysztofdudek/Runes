import type { Node } from 'web-tree-sitter';
import { type DetectedDep, type ParsedFile } from './types.mjs';
/** An item of an `@import` as Sass cuts its list. `plain`: Sass leaves it to CSS. */
export interface ImportItem {
    first: Node;
    plain: boolean;
}
/** The items of one `@import` of a `.scss` sheet, each judged by itself: `url()`, an address that ends in `.css` or names another host, and anything after the address, also what the grammar puts outside the statement, make it plain CSS. */
export declare function sassImportItems(statement: Node, content: string): ImportItem[];
/** `@import` of plain CSS, in both languages. In a `.scss` file Sass writes the CSS anew: what counts is what it leaves at the top level of the sheet. */
export declare function cssImportUses(file: ParsedFile): DetectedDep[];
