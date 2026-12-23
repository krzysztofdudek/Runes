import { type FileSource } from '../file-view.mjs';
import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';
/**
 * The file Sass takes at one place of the repository, `''` the root. `folderOnly`: the address names a folder, as `..` and `a/` do; a file with no name but `_`, `a/_.scss`, comes before its index. `importOnly`: the load is an `@import`, which asks for the `.import` files first. undefined: nothing is there.
 */
export declare function lookupSass(files: FileSource, place: string, folderOnly: boolean, importOnly: boolean): StyleAnswer;
/** The file a Sass load names (`sass-use`, `sass-import`): Sass's own order, and what the build tools add to it. */
export declare function resolveScssLoad(use: StyleUse, deps: StyleResolveDeps): StyleAnswer;
