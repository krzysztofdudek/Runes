import { type FileSource } from '../file-view.mjs';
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
    /** The path of the nearest `package.json` at or above the folder of a file. */
    nearestPackageJson(fromFile: string): string | undefined;
    /** What an `import` of TypeScript written in that file names. */
    asTypeScript(specifier: string, fromFile: string): PageAnswer;
}
/** The file an address of a page names. */
export declare function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer;
/** What an address in a style of a page means apart from the rules of stylesheets: from `/` it counts as the page's own, and after a `<base href>` a relative one is not followed. null: the rules of stylesheets hold. */
export declare function resolvePageStyleAddress(specifier: string, page: string, deps: PageResolveDeps): PageAnswer | null;
