import type { FileSource } from '../file-view.mjs';

/** One address of a page, as a resolver is asked about it. */
export interface PageUse { specifier: string; fromFile: string; callForm: 'page' | 'page-base' | 'page-module' }

/** The file a page names, or why there is none (`split`: the files it could name, sorted). undefined: the resolver cannot say. */
export type PageAnswer = { file: string } | { miss: 'outside' | 'unfollowed' | { split: string[] } } | undefined;

/** What every resolver of a page is given. */
export interface PageResolveDeps {
  /** The files an address may name, each under its exact case. A file the caller excludes is not among them. */
  files: FileSource;
}

const SCHEME_OR_HOST = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|[\\/]{2})/;

/** The name an address writes, its `%XX` read as UTF-8; undefined when the bytes they stand for are no UTF-8. A `%` that starts no code stays. */
function decoded(name: string): string | undefined {
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  try {
    return name.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => utf8.decode(Uint8Array.from(run.slice(1).split('%'), (hex) => Number.parseInt(hex, 16))));
  } catch {
    return undefined;
  }
}

/** The file an address of a page names. The start of the site and `<base href>` are not followed, so such an address is `unfollowed`. */
export function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer {
  const address = use.specifier.replace(/[\t\n\r]/g, '');
  if (SCHEME_OR_HOST.test(address)) return { miss: 'outside' };
  const name = decoded(address.replaceAll('\\', '/').split(/[?#]/, 1)[0]!);
  if (use.callForm === 'page-base' || name === undefined || name === '' || name.startsWith('/') || name.includes('\0')) return { miss: 'unfollowed' };
  const written = name.split('/');
  const segments = use.fromFile.split('/').slice(0, -1);
  for (const segment of written) {
    if (segment === '..') {
      if (segments.pop() === undefined) return { miss: 'outside' };
    } else if (segment !== '.') segments.push(segment);
  }
  const last = written[written.length - 1];
  const file = segments.filter((segment) => segment !== '').join('/');
  if (last !== '' && last !== '.' && last !== '..' && deps.files.isFile(file)) return { file };
  return { miss: segments.slice(0, -1).includes('node_modules') ? 'outside' : 'unfollowed' };
}
