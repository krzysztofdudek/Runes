/**
 * The file a written name of Swift leads to, in the order the compiler looks a name up, or why there is none (docs/languages/swift.md, "Which file a name leads to"). It answers with every file a name may lead to; which owner holds them is not its business.
 *
 * A file of another module is named only where the source says which: where two fit, the answer says so.
 */
import { type SwiftFileFacts, type SwiftWritten } from './swift-facts.mjs';
import type { SwiftModules } from './swift-modules-resolve.mjs';
export type SwiftAnswer = {
    files: string[];
} | {
    ambiguous: string[];
} | 'outside' | 'unfollowed';
export interface SwiftLookup {
    /** `written`, `form` and `within` are the `specifier`, `callForm` and `within` of a use in `file`. A form nobody here knows is `unfollowed`. */
    resolve(written: SwiftWritten, form: string, file: string, within: string): SwiftAnswer;
    /** How many records, imports, declarations and members were looked at: what the work of the lookup is counted in. */
    readonly steps: number;
}
/** The lookup over the records as the files state them: `value` is the text of a record, `files` those that wrote it. A record that cannot be read, and a file that states two, leave the file unknown. */
export declare function makeSwiftRecordLookup(written: ReadonlyArray<{
    value: string;
    files: readonly string[];
}>, modules: SwiftModules): SwiftLookup;
export declare function makeSwiftLookup(records: ReadonlyMap<string, SwiftFileFacts | undefined>, modules: SwiftModules): SwiftLookup;
