import { type DetectedDep, type ParsedFile } from './types.mjs';
/** `@import` of plain CSS, in both languages. */
export declare function cssImportUses(file: ParsedFile): DetectedDep[];
