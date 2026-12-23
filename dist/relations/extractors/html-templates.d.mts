import { type DetectedDep, type ParsedFile } from './types.mjs';
/** A part of the text between two marks of a template tool. */
export interface Part {
    start: number;
    end: number;
    /** Whether it is a tag that pulls in a file. */
    pulls: boolean;
}
/** Whether an address holds a sign of another tool's template, so the page alone does not say which file it names. */
export declare function isTemplateAddress(address: string): boolean;
/** The parts of a file between the marks of a template tool, in order. The marks are looked for in the text, inside comments of HTML too: the tool that reads them knows nothing of HTML. */
export declare function templateParts(content: string): readonly Part[];
/** Whether a place of the text lies inside one of the parts. What stands there is no text of the page: the tool leaves it out or makes something else of it. */
export declare function insideParts(parts: readonly Part[], index: number): boolean;
/** The files another tool's template pulls in by a tag, which Runes does not follow. */
export declare function templateTagUses(file: ParsedFile, parts: readonly Part[]): DetectedDep[];
