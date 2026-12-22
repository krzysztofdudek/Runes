import { type FileSource } from '../file-view.mjs';
import { type TsResolveDeps } from './typescript-resolve.mjs';
/** The stylesheet found, or why there is none (`split`: the files it could be, sorted). */
export type StyleFound = {
    file: string;
} | {
    miss: 'unfollowed' | {
        split: string[];
    };
};
/** What CSS and Sass ask of a package differently. */
export interface StylePackageAsk {
    /** The conditions of `exports` and `imports` that hold. */
    conditions: readonly string[];
    /** The keys of `exports` that a written path (`.`, `./a`) stands for, in groups: the first group that names a file decides, and two files in one group are a `split`. */
    spellings(subpath: string): ReadonlyArray<readonly string[]>;
    /** The fields of `package.json` that name the stylesheet of the package, in order. One that names a file without one of `endings`, as `main` names a script, is passed over. */
    fields: readonly string[];
    endings: readonly string[];
    /** A field that only some tools read, and before all others: when it names another file than the one found, both are a `split`; when nothing else is found, `unfollowed`. */
    disputedField?: string;
    /** What is looked up in the folder of the package when no field names a stylesheet. Absent: nothing is. */
    index?: string;
    /** What stands at a repository path in the folder of a package that has no `exports`, by the asker's own order of looking. undefined: nothing. */
    lookup(place: string): StyleFound | undefined;
}
/** The target a value of `exports` or `imports` names: the first string that the conditions reach, in the order of the file. A `null` reached ends it. */
export declare function pickStyleTarget(value: unknown, conditions: readonly string[]): string | undefined;
/** The stylesheet a package of the repository gives for a specifier with no `~` or `pkg:` before it. undefined: the name is no package of the repository. */
export declare function resolveStylePackage(specifier: string, fromFile: string, ask: StylePackageAsk, files: FileSource, packages: TsResolveDeps): StyleFound | undefined;
