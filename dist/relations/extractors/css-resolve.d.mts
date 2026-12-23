import { type FileSource } from '../file-view.mjs';
import { type TsResolveDeps } from './typescript-resolve.mjs';
import { type StylePackageAsk } from './style-package.mjs';
import type { StyleProject } from './style-project.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';
/** What every resolver of a stylesheet address is given. */
export interface StyleResolveDeps {
    /** The files an address may name, each under its exact case. A file the caller excludes is not among them, so nobody asks about it again. */
    files: FileSource;
    packages: TsResolveDeps;
    project: StyleProject;
}
/** What one kind of address takes at a place of the repository. A stylesheet is found without its ending and by its folder, a file of any other kind by its exact name alone. */
export interface CssLookup {
    /** The file at a repository path. `folder`: the address ends as one, `a/`. `bundlers`: only Vite and webpack read an address this way, so no other tool has a say. undefined: nothing is there. */
    at(place: string, folder: boolean, bundlers: boolean): StyleAnswer;
    /** What is asked of a package. */
    package: StylePackageAsk;
    /** Whether a bare name that nothing in the repository holds is taken for a package, declared or not. */
    bareIsPackage: boolean;
}
/** How a stylesheet is looked up: the file, the file with `.css`, the folder. */
export declare function stylesheetLookup(files: FileSource, packages: TsResolveDeps): CssLookup;
/** How an image, a font or any other file is looked up: under its exact name, a folder never. */
export declare function fileLookup(files: FileSource): CssLookup;
/** One answer from every reading that finds something: the file they agree on, or all their files. A reading that leaves the repository, or finds a file Runes cannot see, may lead anywhere. */
export declare function agreed(readings: StyleAnswer[]): StyleAnswer;
/** The file an address names, looked up as `lookup` says: the steps a stylesheet and an asset address share. */
export declare function resolveCssAddress(use: StyleUse, deps: StyleResolveDeps, lookup: CssLookup): StyleAnswer;
/** The file a stylesheet address names (`style-import`, `style-import-css`, `style-from`). */
export declare function resolveCssPath(use: StyleUse, deps: StyleResolveDeps): StyleAnswer;
