import type { PageAnswer, PageResolveDeps } from './html-resolve.mjs';

/** One `import` in a script of a page: `fromFile` is the page. */
export interface PageImportUse { specifier: string; fromFile: string; callForm?: 'require' | 'import' | 'esm' }

/** The file an `import` inside a page names. */
export function resolvePageImport(_use: PageImportUse, _deps: PageResolveDeps): PageAnswer {
  return undefined;
}
