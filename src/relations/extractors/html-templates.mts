import type { DetectedDep, ParsedFile } from './types.mjs';

/** Whether an address holds a sign of another tool's template, so the page alone does not say which file it names. */
export function isTemplateAddress(_address: string): boolean {
  return false;
}

/** The files another tool's template pulls in by a tag, which Runes does not follow. */
export function templateTagUses(_file: ParsedFile): DetectedDep[] {
  return [];
}
