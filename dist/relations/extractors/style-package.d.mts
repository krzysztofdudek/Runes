import { type FileSource } from '../file-view.mjs';
import { type TsResolveDeps } from './typescript-resolve.mjs';
/** The stylesheet found, or why there is none. `nothing`: the package has no stylesheet for the address. `unfollowed`: it may have one, as when it names a file that is not there, which a build may write. `split`: the files it could be, sorted. */
export type StyleFound = {
    file: string;
} | {
    miss: 'nothing' | 'unfollowed' | {
        split: string[];
    };
};
/** What CSS and Sass ask of a package differently. */
export interface StylePackageAsk {
    /** The conditions of `exports` and `imports` that hold. */
    conditions: readonly string[];
    /** Conditions that hold for some tools only: when they lead to another file, both are a `split`. */
    disputedConditions?: readonly string[];
    /** The keys of `exports` that a written path (`.`, `./a`) stands for, in groups: the first group that names a file decides, and two files in one group are a `split`. */
    spellings(subpath: string): ReadonlyArray<readonly string[]>;
    /** The fields of `package.json` that name the stylesheet of the package, in order. One that names a file without one of `endings`, as `main` names a script, is passed over. */
    fields: readonly string[];
    endings: readonly string[];
    /** The ending added to a target or a field written without one of `endings`. Absent: such a target or field names no stylesheet. */
    adds?: string;
    /** A field that only some tools read, and before all others: when it names another file than the one found, both are a `split`; when nothing else is found, `unfollowed`. */
    disputedField?: string;
    /** What is looked up in the folder of the package when no field names a stylesheet. Absent: nothing is. */
    index?: string;
    /** What stands at a repository path in the folder of a package that has no `exports`, by the asker's own order of looking. undefined: nothing. */
    lookup(place: string): StyleFound | undefined;
}
/** One answer from two readings of the same address: a file both or only one of them finds, or a `split`. */
export declare function bothFound(a: StyleFound, b: StyleFound): StyleFound;
/** The target a value of `exports` or `imports` names: the first string that the conditions reach, in the order of the file. A `null` reached ends it. */
export declare function pickStyleTarget(value: unknown, conditions: readonly string[]): string | undefined;
/** The file a target of `exports` or `imports` names in the folder of the package. */
export declare function targetFile(target: string, dir: string, ask: StylePackageAsk, files: FileSource): StyleFound;
/** What a key of `exports` or `imports` gives, each target it names read by `read`. */
export declare function matchedTarget(match: {
    value: unknown;
    captured?: string | undefined;
}, ask: StylePackageAsk, read: (target: string) => StyleFound): StyleFound;
/** The stylesheet of a folder with a `package.json` that an address names by its path. `orders`: the fields each group of tools reads, in its order. The few tools that read `exports` here do it only where no field names anything. */
export declare function stylesheetOfFolder(manifest: Record<string, unknown>, dir: string, orders: ReadonlyArray<readonly string[]>, ask: StylePackageAsk, files: FileSource): StyleFound;
/** The stylesheet a package of the repository gives for a specifier with no `~` or `pkg:` before it. undefined: the name is no package of the repository. */
export declare function resolveStylePackage(specifier: string, fromFile: string, ask: StylePackageAsk, files: FileSource, packages: TsResolveDeps): StyleFound | undefined;
