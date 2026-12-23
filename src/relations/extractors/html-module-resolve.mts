import path from 'node:path';
import { baseOf, inViteProject, pageOf, resolvePageAddress, resolveViteRootImport, viteImport, type PageAnswer, type PageResolveDeps } from './html-resolve.mjs';

/** One `import` in a script of a page: `fromFile` is the page. */
export interface PageImportUse { specifier: string; fromFile: string; callForm?: 'require' | 'import' | 'esm' }

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

const SCHEME_OR_HOST = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|[\\/]{2})/;
/** What a browser reads as an address and not as a name. */
const ADDRESS = /^(?:\/|\.\.?\/)/;
/** A name no package can have, which a tool of templates fills in. The signs stand in a reader, which a resolver may not ask. */
const FILLED_IN = /[{<%$]/;

/** What an import map says under one key. */
interface Entry {
  value: unknown;
  /** A module script stands before the map, so whether the map holds for the script that asks is not known. */
  late: boolean;
}

/** The import maps of a page, together. */
interface ImportMap {
  imports: Map<string, Entry>;
  /** The keys of every scope. */
  scopes: Set<string>;
  /** A map is no valid one, so what it would have held is not known. */
  broken: boolean;
}

const maps = new WeakMap<PageResolveDeps, Map<string, ImportMap>>();

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A key or a specifier as it is compared: an address joined to the folder of the page or to the start of the site, a name as it is written. */
function compared(written: string, page: string): string {
  if (!ADDRESS.test(written)) return written;
  const cut = written.search(/[?#]/);
  const name = (cut < 0 ? written : written.slice(0, cut)).replaceAll('\\', '/');
  const rest = cut < 0 ? '' : written.slice(cut);
  return name.startsWith('/') ? `site:${path.posix.normalize(name)}${rest}` : `page:/${path.posix.join(path.posix.dirname(page), name)}${rest}`;
}

function readMap(page: string, deps: PageResolveDeps): ImportMap {
  const map: ImportMap = { imports: new Map(), scopes: new Set(), broken: false };
  const { content, elements } = pageOf(page, deps);
  let late = false;
  for (const { name, attributes, contentStart, contentEnd } of elements) {
    if (name !== 'script') continue;
    // A browser trims neither of the two: with white space the type is another one.
    const type = attributes.get('type')?.toLowerCase();
    if (type === 'module') late = true;
    // A map with a `src` is none, and a script the page ends in is never read.
    if (type !== 'importmap' || attributes.has('src') || contentEnd === content.length) continue;
    try {
      const read: unknown = JSON.parse(content.slice(contentStart, contentEnd));
      if (!isObject(read)) throw new Error();
      const { imports = {}, scopes = {}, integrity = {} } = read;
      // A browser drops the whole map when one of the three is no object.
      if (![imports, scopes, integrity].every(isObject) || !Object.values(scopes as object).every(isObject)) throw new Error();
      for (const [key, value] of Object.entries(imports as object)) {
        const at = compared(key, page);
        if (key !== '' && !map.imports.has(at)) map.imports.set(at, { value, late });
      }
      for (const scope of Object.values(scopes as object)) for (const key of Object.keys(scope as object)) map.scopes.add(compared(key, page));
    } catch {
      map.broken = true;
    }
  }
  return map;
}

function mapOf(page: string, deps: PageResolveDeps): ImportMap {
  let pages = maps.get(deps);
  if (pages === undefined) maps.set(deps, (pages = new Map()));
  let map = pages.get(page);
  if (map === undefined) pages.set(page, (map = readMap(page, deps)));
  return map;
}

/** The key that holds a specifier: the key itself, else the longest one that ends in `/` and begins it. */
function keyFor(keys: Iterable<string>, specifier: string): string | undefined {
  let longest: string | undefined;
  for (const key of keys) {
    if (key === specifier) return key;
    if (key.endsWith('/') && specifier.startsWith(key) && key.length > (longest?.length ?? 0)) longest = key;
  }
  return longest;
}

/** Whether a key counted from the start of the site and one counted from the folder of the page may be one address: only the server knows where the site starts. */
function mayBeOne(key: string, specifier: string): boolean {
  const [site, page] = key.startsWith('site:') ? [key, specifier] : [specifier, key];
  if (!site.startsWith('site:/') || !page.startsWith('page:/')) return false;
  const fromSite = site.slice('site:'.length);
  const fromPage = page.slice('page:'.length);
  if (!key.endsWith('/')) return fromPage.endsWith(fromSite);
  for (let at = 0; at >= 0; at = fromPage.indexOf('/', at + 1)) {
    const tail = fromPage.slice(at);
    if (key === site ? tail.startsWith(fromSite) : fromSite.startsWith(tail)) return true;
  }
  return false;
}

/** The file the value of a key names, for a specifier that goes on after the key with `rest`. A value that is no address, or that the rest leaves, blocks its key. */
function mapped({ value }: Entry, rest: string | undefined, page: string, deps: PageResolveDeps): PageAnswer {
  if (typeof value !== 'string' || !(ADDRESS.test(value) || SCHEME_OR_HOST.test(value))) return UNFOLLOWED;
  if (rest !== undefined) {
    if (!value.endsWith('/')) return UNFOLLOWED;
    if (!SCHEME_OR_HOST.test(value)) {
      const under = new URL(value, 'file:///a/b/c/d/e/f/g/h/page');
      if (!URL.canParse(rest, under.href) || !new URL(rest, under).href.startsWith(under.href)) return UNFOLLOWED;
    }
  }
  return resolvePageAddress({ specifier: value + (rest ?? ''), fromFile: page, callForm: 'page' }, deps);
}

/** An `import` as Vite reads it, which passes over the import map. */
function underVite(specifier: string, page: string, deps: PageResolveDeps): PageAnswer {
  if (SCHEME_OR_HOST.test(specifier)) return OUTSIDE;
  if (specifier.startsWith('/')) return resolveViteRootImport(specifier, page, deps);
  if (!/^\.{1,2}(?:\/|$)/.test(specifier)) return viteImport(specifier, page, deps);
  // The very file goes first: Vite takes `t.js` where TypeScript takes the `t.ts` beside it.
  const written = resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps);
  if (written === undefined || 'file' in written || written.miss === 'outside') return written;
  const answer = viteImport(specifier, page, deps);
  return answer !== undefined && 'file' in answer ? answer : written;
}

/** The file an `import` inside a page names. */
export function resolvePageImport({ specifier, fromFile: page, callForm }: PageImportUse, deps: PageResolveDeps): PageAnswer {
  const based = baseOf(page, deps) !== null;
  if (callForm === 'require') {
    // The page does not say which loader gives it `require`, so only a file written as one is followed.
    if (based || !/^\.{1,2}\//.test(specifier)) return UNFOLLOWED;
    const found = resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps);
    return found !== undefined && 'file' in found ? found : UNFOLLOWED;
  }
  const scheme = SCHEME_OR_HOST.test(specifier);
  const address = ADDRESS.test(specifier);
  if (!scheme && !address && FILLED_IN.test(specifier)) return UNFOLLOWED;
  if (based) {
    if (scheme) return OUTSIDE;
    if (!specifier.startsWith('/')) return UNFOLLOWED;
    const counted = resolvePageAddress({ specifier, fromFile: page, callForm: 'page-base' }, deps);
    if (counted !== undefined && 'miss' in counted && counted.miss === 'outside') return counted;
  }
  const map = mapOf(page, deps);
  const asked = compared(specifier, page);
  const key = keyFor(map.imports.keys(), asked);
  const unsure = keyFor(map.scopes, asked) !== undefined || [...map.imports.keys(), ...map.scopes].some((each) => mayBeOne(each, asked));
  const name = !scheme && !address;
  if (inViteProject(page, deps)) return key !== undefined || unsure || (name && map.broken) ? UNFOLLOWED : underVite(specifier, page, deps);
  if (unsure) return UNFOLLOWED;
  if (key !== undefined) {
    const entry = map.imports.get(key)!;
    if (entry.late || (name && map.broken)) return UNFOLLOWED;
    return mapped(entry, key === asked ? undefined : asked.slice(key.length), page, deps);
  }
  if (name && map.broken) return UNFOLLOWED;
  // `.` and `..` are names to a browser, and no package has them.
  if (/^\.{1,2}$/.test(specifier)) return UNFOLLOWED;
  if (scheme || name) return OUTSIDE;
  return specifier.startsWith('/') ? UNFOLLOWED : resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps);
}
