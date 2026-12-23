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
    /** What an `import` of TypeScript written in that file names. */
    asTypeScript(specifier: string, fromFile: string): PageAnswer;
}
interface Page {
    content: string;
    elements: MarkupElement[];
}
/** The text of a page and its scripts, styles and `<base>`, read once however many of its addresses and imports are asked about. */
export declare function pageOf(page: string, deps: PageResolveDeps): Page;
/** The `href` of the first `<base>` of a page that has one; null without one. */
export declare function baseOf(page: string, deps: PageResolveDeps): string | null;
/** What Vite makes of an `import` written in `from`: what TypeScript does, and `unfollowed` where Vite may take another file. */
export declare function viteImport(specifier: string, from: string, deps: PageResolveDeps): PageAnswer;
/** Whether the page stands in a Vite project. */
export declare function inViteProject(page: string, deps: PageResolveDeps): boolean;
/** An `import` from the start of a Vite project. Its server takes a file of the public folder first and its build one of the root, so two files are both named. */
export declare function resolveViteRootImport(specifier: string, page: string, deps: PageResolveDeps): PageAnswer;
/** The file an address of a page names. */
export declare function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer;
/** What an address in a style of a page means apart from the rules of stylesheets: from `/` it counts as the page's own, and after a `<base href>` a relative one is not followed. null: the rules of stylesheets hold. */
export declare function resolvePageStyleAddress(specifier: string, page: string, deps: PageResolveDeps): PageAnswer | null;
export {};
