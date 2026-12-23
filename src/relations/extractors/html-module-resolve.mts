import { builtByVite, pageOf, resolvePageAddress, viteImport, type PageAnswer, type PageResolveDeps } from './html-resolve.mjs';

/** One `import` in a script of a page: `fromFile` is the page. */
export interface PageImportUse { specifier: string; fromFile: string; callForm?: 'require' | 'import' | 'esm' }

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

const SCHEME_OR_HOST = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|[\\/]{2})/;
/** What a browser reads as an address and not as a name. */
const ADDRESS = /^(?:\/|\.\.?\/)/;
/** `//host`, also with the tabs and line ends that a browser leaves out. */
const HOST = /^\/[\t\n\r]*[\\/]/;
/** A name no package can have, which a tool of templates fills in. The signs stand in a reader, which a resolver may not ask. */
const FILLED_IN = /[{<%$]/;

/** What an import map says under one key. */
interface Entry {
  value: unknown;
  /** Something that imports stands before the map, so whether the map holds for the script that asks is not known. */
  late: boolean;
}

/** Keys as {@link compared} writes them, found by a specifier without walking all of them. */
interface Keys<T> {
  all: Map<string, T>;
  /** The lengths of the keys that end in `/`, the longest first. */
  lengths: number[];
}

/** The import maps of a page, together. */
interface ImportMap {
  imports: Keys<Entry>;
  /** The keys of every scope, and those that may stand for one of several addresses. */
  unsure: Keys<true>;
  /** Of the keys that are addresses of the site and of those that count from the page: the last segments, the first folders of those that end in `/`, and whether there are any of these. */
  site: Places;
  page: Places;
  /** A key climbs above the root of the repository, where a browser stops at the start of the site. */
  climbs: boolean;
  /** A map is no valid one, so what it would have held is not known. */
  broken: boolean;
}

interface Places { names: Set<string>; folders: Set<string> }

const maps = new WeakMap<PageResolveDeps, Map<string, ImportMap>>();

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where the site starts and where the repository does, as a browser would read them: which of the two is the other only the server knows. */
const SITE = 'http://site.invalid/';
const PAGE = 'http://page.invalid/root/';

/** A key or a specifier as a browser compares it: an address joined to the page or to the start of the site and written the way of a URL, a name as it stands. undefined: it climbs above the root of the repository. */
function compared(written: string, page: string): string | undefined {
  if (!ADDRESS.test(written)) return URL.canParse(written) ? new URL(written).href : written;
  if (HOST.test(written)) return URL.canParse(written, 'https://page.invalid/') ? new URL(written, 'https://page.invalid/').href : written;
  if (written.startsWith('/')) return new URL(written, SITE).href;
  const from = page.replace(/[%?#\\]/g, encodeURIComponent);
  const { href } = new URL(written, PAGE + from);
  return href.startsWith(PAGE) ? href : undefined;
}

function add<T>(keys: Keys<T>, key: string, value: T): void {
  if (!keys.all.has(key)) keys.all.set(key, value);
}

const sorted = (all: Map<string, unknown>): number[] => [...new Set([...all.keys()].filter((key) => key.endsWith('/')).map((key) => key.length))].sort((a, b) => b - a);

/** The key that holds a specifier: the key itself, else the longest one that ends in `/` and begins it. An address of a scheme such as `data:` has no such beginnings. */
function keyFor({ all, lengths }: Keys<unknown>, specifier: string): string | undefined {
  if (all.has(specifier)) return specifier;
  if (URL.canParse(specifier) && !/^(?:https?|wss?|ftp|file):/.test(specifier)) return undefined;
  for (const length of lengths) {
    if (length < specifier.length && specifier[length - 1] === '/' && all.has(specifier.slice(0, length))) return specifier.slice(0, length);
  }
  return undefined;
}

function readMap(page: string, deps: PageResolveDeps): ImportMap {
  const places = (): Places => ({ names: new Set(), folders: new Set() });
  const map: ImportMap = { imports: { all: new Map(), lengths: [] }, unsure: { all: new Map(), lengths: [] }, site: places(), page: places(), climbs: false, broken: false };
  const { content, elements } = pageOf(page, deps);
  const keyOf = (written: string): string | undefined => {
    const key = compared(written, page);
    if (key === undefined) map.climbs = true;
    else if (HOST.test(written)) {
      // `//host/a.js` takes the scheme of the page, which the server gives.
      for (const scheme of ['http:', 'https:']) add(map.unsure, scheme + key.slice('https:'.length), true);
      return undefined;
    } else if (ADDRESS.test(written)) {
      const { names, folders } = key.startsWith(SITE) ? map.site : map.page;
      const segments = segmentsOf(key);
      if (key.endsWith('/')) folders.add(segments[0]!);
      else names.add(segments[segments.length - 1]!);
    }
    return key;
  };
  let late = false;
  for (const { name, attributes, contentStart, contentEnd } of elements) {
    if (name !== 'script') continue;
    // A browser trims neither of the two: with white space the type is another one.
    const type = attributes.get('type')?.toLowerCase();
    // An address that a script took before the map stays what it was, and a name stays without a file.
    if (type === 'module' || /\bimport\s*\(/.test(content.slice(contentStart, contentEnd))) late = true;
    // A map with a `src` is none, and a script the page ends in is never read.
    if (type !== 'importmap' || attributes.has('src') || contentEnd === content.length) continue;
    try {
      const read: unknown = JSON.parse(content.slice(contentStart, contentEnd));
      // In `svg` a map with an `href` is none either.
      if (!isObject(read) || attributes.has('href') || attributes.has('xlink:href')) throw new Error();
      const { imports = {}, scopes = {}, integrity = {} } = read;
      // A browser drops the whole map when one of the three is no object.
      if (![imports, scopes, integrity].every(isObject) || !Object.values(scopes as object).every(isObject)) throw new Error();
      // Of one key written in two ways the last holds, and of two maps the first.
      const own = new Map<string, Entry>();
      for (const [written, value] of Object.entries(imports as object)) {
        const key = keyOf(written);
        if (key !== undefined) own.set(key, { value, late });
      }
      for (const [key, entry] of own) add(map.imports, key, entry);
      for (const scope of Object.values(scopes as object)) {
        for (const written of Object.keys(scope as object)) {
          const key = keyOf(written);
          if (key !== undefined) add(map.unsure, key, true);
        }
      }
    } catch {
      map.broken = true;
    }
  }
  map.imports.lengths = sorted(map.imports.all);
  map.unsure.lengths = sorted(map.unsure.all);
  return map;
}

function mapOf(page: string, deps: PageResolveDeps): ImportMap {
  let pages = maps.get(deps);
  if (pages === undefined) maps.set(deps, (pages = new Map()));
  let map = pages.get(page);
  if (map === undefined) pages.set(page, (map = readMap(page, deps)));
  return map;
}

/** The segments of an address of the site or of the repository, the last with its query. */
const segmentsOf = (key: string): string[] => {
  const { pathname, search, hash } = new URL(key);
  const segments = pathname.slice(1).split('/');
  if (key.startsWith(PAGE)) segments.shift();
  return [...segments.slice(0, -1), segments[segments.length - 1] + search + hash];
};

/** Whether a key counted from the start of the site and an address counted from the page, or the other way round, may be one: only the server knows where the site starts. Cautious: a name or a folder in common is enough. */
function mayBeOne(asked: string, map: ImportMap): boolean {
  if (map.climbs) return true;
  const segments = segmentsOf(asked);
  const ofSite = asked.startsWith(SITE);
  const { names, folders } = ofSite ? map.page : map.site;
  if (names.has(segments[segments.length - 1]!)) return true;
  if (ofSite) return folders.size > 0;
  return folders.has('') || segments.slice(0, -1).some((segment) => folders.has(segment));
}

/** The file the value of a key names, for a specifier that goes on after the key with `rest`. A value that is no address, or that the rest leaves, blocks its key. */
function mapped({ value }: Entry, key: string, rest: string, page: string, deps: PageResolveDeps): PageAnswer {
  if (typeof value !== 'string' || !(ADDRESS.test(value) || SCHEME_OR_HOST.test(value))) return UNFOLLOWED;
  if (key.endsWith('/') && !value.endsWith('/')) return UNFOLLOWED;
  if (rest !== '') {
    if (!URL.canParse(value, 'file:///')) return UNFOLLOWED;
    const under = new URL(value, 'file:///a/b/c/d/e/f/g/h/page');
    if (!URL.canParse(rest, under.href) || !new URL(rest, under).href.startsWith(under.href)) return UNFOLLOWED;
  }
  return resolvePageAddress({ specifier: value + rest, fromFile: page, callForm: 'page' }, deps);
}

/** The file an `import` inside a page names. */
export function resolvePageImport({ specifier, fromFile: page, callForm }: PageImportUse, deps: PageResolveDeps): PageAnswer {
  const based = pageOf(page, deps).base !== null;
  if (callForm === 'require') {
    // The page does not say which loader gives it `require`, so only a file written as one is followed.
    if (based || !/^\.{1,2}\//.test(specifier)) return UNFOLLOWED;
    const found = resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps);
    return found !== undefined && 'file' in found ? found : UNFOLLOWED;
  }
  const scheme = SCHEME_OR_HOST.test(specifier);
  const address = !scheme && ADDRESS.test(specifier);
  const name = !scheme && !address;
  if (name && FILLED_IN.test(specifier)) return UNFOLLOWED;
  const map = mapOf(page, deps);
  const asked = compared(specifier, page);
  // Above the root of the repository a browser stops at the start of the site, and no key says which file that is.
  if (asked === undefined) return map.imports.all.size + map.unsure.all.size > 0 || map.climbs ? UNFOLLOWED : resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps);
  const key = keyFor(map.imports, asked);
  const unsure = keyFor(map.unsure, asked) !== undefined || (address && mayBeOne(asked, map));
  if (based) {
    // The keys and the values of the map count from the base too.
    if (key !== undefined || unsure) return UNFOLLOWED;
    if (scheme) return OUTSIDE;
    if (!specifier.startsWith('/') || map.page.names.size + map.page.folders.size > 0) return UNFOLLOWED;
    const counted = resolvePageAddress({ specifier, fromFile: page, callForm: 'page-base' }, deps);
    if (counted !== undefined && 'miss' in counted && counted.miss === 'outside') return counted;
  }
  if (unsure || (name && map.broken)) return UNFOLLOWED;
  if (builtByVite(page, deps)) {
    // Vite passes over the map, and the browser does not.
    if (key !== undefined) return UNFOLLOWED;
    return scheme ? OUTSIDE : viteImport(specifier, page, deps);
  }
  if (key !== undefined) {
    const entry = map.imports.all.get(key)!;
    return entry.late ? UNFOLLOWED : mapped(entry, key, asked.slice(key.length), page, deps);
  }
  // `.` and `..` are names to a browser, and no package has them.
  if (/^\.{1,2}$/.test(specifier)) return UNFOLLOWED;
  return address ? resolvePageAddress({ specifier, fromFile: page, callForm: 'page' }, deps) : OUTSIDE;
}
