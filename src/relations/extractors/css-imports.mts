import type { DetectedDep, ParsedFile } from './types.mjs';

/** `@import` of plain CSS, in both languages. */
export function cssImportUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
