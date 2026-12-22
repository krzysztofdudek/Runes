import type { FileSource } from '../file-view.mjs';
import type { TsResolveDeps } from './typescript-resolve.mjs';
/** What CSS and Sass ask of a package differently: the conditions of `exports`, the fields of `package.json`, and the spellings a written path may have. */
export interface StylePackageAsk {
    conditions: readonly string[];
    fields: readonly string[];
    spellings: (path: string) => readonly string[];
}
/** The stylesheet a package of the repository gives, or why there is none. undefined: the name is no package of the repository. */
export type StylePackageAnswer = {
    file: string;
} | {
    miss: 'unfollowed' | {
        split: string[];
    };
} | undefined;
export declare function resolveStylePackage(_specifier: string, _fromFile: string, _ask: StylePackageAsk, _files: FileSource, _packages: TsResolveDeps): StylePackageAnswer;
