import type { DetectedDep, ParsedFile } from './types.mjs';

/** What CSS Modules and Tailwind write. */
export function cssFromUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
