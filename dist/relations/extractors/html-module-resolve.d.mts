import { type PageAnswer, type PageResolveDeps } from './html-resolve.mjs';
/** One `import` in a script of a page: `fromFile` is the page. */
export interface PageImportUse {
    specifier: string;
    fromFile: string;
    callForm?: 'require' | 'import' | 'esm';
}
/** The file an `import` inside a page names. */
export declare function resolvePageImport({ specifier, fromFile: page, callForm }: PageImportUse, deps: PageResolveDeps): PageAnswer;
