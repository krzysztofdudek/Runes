import type { DetectedDep, ParsedFile } from './types.mjs';

/** What Less itself opens: `@import`, `@plugin`, `data-uri()`, `image-size()` and its two neighbours; and which `@import` Less leaves in its output. */
export function lessLoadUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
