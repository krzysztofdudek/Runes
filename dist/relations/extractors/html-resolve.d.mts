import { type MarkupElement } from '../embedded-views.mjs';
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
    /** What Vite takes for a name (`vue`, `#x`) that a script of a page imports. `find` gives the file it takes for a path or for a folder; `standard` says that the configuration leaves the conditions of packages alone. */
    viteName(name: string, page: string, find: (at: string, folder: boolean) => string | undefined, standard: boolean): PageAnswer;
    /** The source a file that a `package.json` names is compiled from, when the repository does not hold that file. */
    sourceOf(packageDir: string, file: string): string | undefined;
}
interface Page {
    content: string;
    elements: MarkupElement[];
    /** The `href` of the first `<base>` that has one; null without one. */
    base: string | null;
}
/** The text of a page and its scripts, styles and `<base>`, read once however many of its addresses and imports are asked about. */
export declare function pageOf(page: string, deps: PageResolveDeps): Page;
/** Whether Vite reads the scripts of the page, so that they follow its rules and not the browser's. */
export declare function builtByVite(page: string, deps: PageResolveDeps): boolean;
/** An `import` of a page that Vite builds. It takes the name as it is written, `%20` too, and passes over the import map. */
export declare function viteImport(specifier: string, page: string, deps: PageResolveDeps): PageAnswer;
/** The file an address of a page names. */
export declare function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer;
/** What an address in a style of a page means apart from the rules of stylesheets: from `/` it counts as the page's own, after a `<base href>` a relative one is not followed, and in a page Vite copies all are the browser's. null: the rules of stylesheets hold. */
export declare function resolvePageStyleAddress(specifier: string, page: string, deps: PageResolveDeps): PageAnswer | null;
export {};
