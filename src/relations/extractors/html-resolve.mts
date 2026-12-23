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

/** The address as a browser cuts it out: no control character or space at its ends, no tab or line end inside. */
function trimmed(address: string): string {
  let start = 0;
  let end = address.length;
  while (start < end && address.charCodeAt(start) <= 0x20) start++;
  while (end > start && address.charCodeAt(end - 1) <= 0x20) end--;
  return address.slice(start, end).replace(/[\t\n\r]/g, '');
}

/** The name an address writes, its `%XX` read as UTF-8. undefined: the bytes they stand for are no UTF-8, or hide a separator of folders, which a browser reads as part of a name. A `%` that starts no code stays. */
function decoded(name: string): string | undefined {
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let hidden = false;
  try {
    const read = name.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
      const text = utf8.decode(Uint8Array.from(run.slice(1).split('%'), (hex) => Number.parseInt(hex, 16)));
      hidden ||= /[/\\\0]/.test(text);
      return text;
    });
    return hidden ? undefined : read;
  } catch {
    return undefined;
  }
}

/** The file an address of a page names. The start of the site and `<base href>` are not followed, so such an address is `unfollowed`. */
export function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer {
  const address = trimmed(use.specifier);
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
