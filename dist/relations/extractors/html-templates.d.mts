import { type DetectedDep, type ParsedFile } from './types.mjs';
/** Whether an address holds a sign of another tool's template, so the page alone does not say which file it names. */
export declare function isTemplateAddress(address: string): boolean;
/** The files another tool's template pulls in by a tag, which Runes does not follow. */
export declare function templateTagUses(file: ParsedFile): DetectedDep[];
