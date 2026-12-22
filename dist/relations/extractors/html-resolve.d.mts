import type { FileSource } from '../file-view.mjs';
/** One address of a page, as a resolver is asked about it. */
export interface PageUse {
    specifier: string;
    fromFile: string;
    callForm: 'page' | 'page-base' | 'page-module';
}
/** The file a page names, or why there is none (`split`: the files it could name, sorted). undefined: the resolver cannot say. */
export type PageAnswer = {
    file: string;
} | {
    miss: 'outside' | 'unfollowed' | {
        split: string[];
    };
} | undefined;
/** What every resolver of a page is given. */
export interface PageResolveDeps {
    /** The files an address may name, each under its exact case. A file the caller excludes is not among them. */
    files: FileSource;
}
/** The file an address of a page names. */
export declare function resolvePageAddress(_use: PageUse, _deps: PageResolveDeps): PageAnswer;
