import type { DetectedDep, ParsedFile } from './types.mjs';

/** What Sass itself loads. */
export function scssLoadUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
