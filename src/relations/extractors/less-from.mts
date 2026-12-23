import type { DetectedDep, ParsedFile } from './types.mjs';

/** What CSS Modules and Tailwind write: `composes`, `@value`, `:import`, `var(… from …)`, `@reference`, `@config`. */
export function lessFromUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
