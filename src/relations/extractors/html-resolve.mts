import path from 'node:path';
import { findElements, type MarkupElement } from '../embedded-views.mjs';
import { joinRel, type FileSource } from '../file-view.mjs';
import { readViteFolders, VITE_CONFIG_FILES, type ViteFolders } from './bundler-alias.mjs';

/** One address of a page, as a resolver is asked about it. */
export interface PageUse { specifier: string; fromFile: string; callForm: 'page' | 'page-base' | 'page-module' }

/** The file a page names, or why there is none (`split`: the files it could name, sorted). undefined: the resolver cannot say. */
export type PageAnswer = { file: string } | { miss: 'outside' | 'unfollowed' | { split: string[] } } | undefined;

/** What every resolver of a page is given. */
export interface PageResolveDeps {
  /** The files an address may name, each under its exact case. A file the caller excludes is not among them. */
  files: FileSource;
  /** The path of the nearest `package.json` at or above the folder of a file. */
  nearestPackageJson(fromFile: string): string | undefined;
  /** What an `import` of TypeScript written in that file names. */
  asTypeScript(specifier: string, fromFile: string): PageAnswer;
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

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

/** What a base holds when a tool of templates, or a character reference, has a part in it. */
const SIGN = /[{<$&]|\[\[|^@|%(?![0-9A-Fa-f]{2})|%[A-Z_]{3,}%/;

/** The endings Vite adds to a name, in its order, which is not TypeScript's. */
const VITE_ENDINGS = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'];

/** The folders a Vite project is served from. null: no Vite project. `unknown`: one whose configuration says it in a way that is not read. */
type Site = ViteFolders | 'unknown' | null;

interface Page {
  content: string;
  elements: MarkupElement[];
}

/** What was read of a repository, once for each page and each folder. */
interface Read {
  pages: Map<string, Page>;
  sites: Map<string, Site>;
}

const reads = new WeakMap<PageResolveDeps, Read>();

function readOf(deps: PageResolveDeps): Read {
  let read = reads.get(deps);
  if (read === undefined) reads.set(deps, (read = { pages: new Map(), sites: new Map() }));
  return read;
}

const folderOf = (file: string): string => path.posix.dirname(file).replace(/^\.$/, '');

/** The text of a page and its scripts, styles and `<base>`, read once however many of its addresses and imports are asked about. */
export function pageOf(page: string, deps: PageResolveDeps): Page {
  const { pages } = readOf(deps);
  let found = pages.get(page);
  if (found === undefined) {
    const content = deps.files.read(page) ?? '';
    pages.set(page, (found = { content, elements: findElements(content, 'page') }));
  }
  return found;
}

/** The `href` of the first `<base>` of a page that has one; null without one. */
export function baseOf(page: string, deps: PageResolveDeps): string | null {
  return pageOf(page, deps).elements.find(({ name, attributes }) => name === 'base' && attributes.has('href'))?.attributes.get('href') ?? null;
}

/** Whether a `package.json` names Vite among what the project needs to run and to be built. */
function namesVite(manifest: string, deps: PageResolveDeps): boolean {
  try {
    const read = JSON.parse((deps.files.read(manifest) ?? '').replace(/^\uFEFF/, '')) as Record<string, object | undefined> | null;
    return ['dependencies', 'devDependencies'].some((field) => Object.hasOwn(read?.[field] ?? {}, 'vite'));
  } catch {
    return false;
  }
}

/** What the folder itself says: its configurations of Vite, else its `package.json`. */
function ownSite(folder: string, deps: PageResolveDeps): Site {
  const configs = VITE_CONFIG_FILES.map((name) => joinRel(folder, name)).filter((file) => deps.files.isFile(file));
  if (configs.length > 0) {
    const read = configs.map((file) => {
      const text = deps.files.read(file);
      return text === undefined ? undefined : readViteFolders(text, folder);
    });
    const first = read[0];
    return first !== undefined && read.every((each) => each?.root === first.root && each.publicDir === first.publicDir) ? { ...first, based: read.some((each) => each!.based) } : 'unknown';
  }
  const manifest = joinRel(folder, 'package.json');
  return deps.nearestPackageJson(manifest) === manifest && namesVite(manifest, deps) ? { root: folder, publicDir: joinRel(folder, 'public'), based: false } : null;
}

/** The nearest folder at or above this one that makes a Vite project. */
function siteOf(folder: string, deps: PageResolveDeps): Site {
  const { sites } = readOf(deps);
  const passed: string[] = [];
  let site: Site = null;
  for (let dir = folder; ; dir = folderOf(dir)) {
    const known = sites.get(dir);
    if (known !== undefined) {
      site = known;
      break;
    }
    passed.push(dir);
    site = ownSite(dir, deps);
    if (site !== null || dir === '') break;
  }
  for (const dir of passed) sites.set(dir, site);
  return site;
}

const holds = (folder: string, path: string): boolean => folder === '' || path === folder || path.startsWith(`${folder}/`);

/** What Vite does with a page: builds one of its root, copies one of its public folder as it stands, and leaves any other alone. */
function roleOf(page: string, { root, publicDir }: ViteFolders): 'built' | 'copied' | 'left' {
  if (holds(publicDir, page) && !holds(publicDir, root)) return 'copied';
  return holds(root, page) ? 'built' : 'left';
}

/** The segments of a path after `.` and `..`, from those it starts at. `climbed`: a `..` had nothing to leave. */
function walked(from: string, name: string): { segments: string[]; climbed: boolean; folder: boolean } {
  const segments = from === '' ? [] : from.split('/');
  const written = name.split('/');
  let climbed = false;
  for (const segment of written) {
    if (segment === '..') climbed = segments.pop() === undefined || climbed;
    else if (segment !== '.') segments.push(segment);
  }
  // An empty segment is one a `..` leaves, as a browser counts it, and no part of a file's path.
  return { segments, climbed, folder: ['', '.', '..'].includes(written[written.length - 1]!) };
}

/** Step 3: an address from the folder of the page. */
function fromPage(name: string, page: string, deps: PageResolveDeps): PageAnswer {
  const { segments, climbed, folder } = walked(folderOf(page), name);
  if (climbed) return OUTSIDE;
  const file = segments.filter((segment) => segment !== '').join('/');
  if (!folder && deps.files.isFile(file)) return { file };
  return segments.slice(0, -1).includes('node_modules') ? OUTSIDE : UNFOLLOWED;
}

/** Step 4: an address from the start of the site, which only Vite's folders tell, and only for a page Vite serves. A `..` stops at the start. */
function fromSite(name: string, page: string, module: boolean, deps: PageResolveDeps): PageAnswer {
  const site = siteOf(folderOf(page), deps);
  if (site === null || site === 'unknown') return UNFOLLOWED;
  const role = roleOf(page, site);
  // Vite writes `base` before an address of a page it builds, and none of one it copies.
  if (role === 'left' || (role === 'copied' && site.based)) return UNFOLLOWED;
  const { segments, folder } = walked('', name.slice(1));
  const rest = segments.filter((segment) => segment !== '').join('/');
  if (!folder) {
    for (const start of role === 'copied' ? [site.publicDir] : [site.publicDir, site.root]) {
      const file = joinRel(start, rest);
      if (deps.files.isFile(file)) return { file };
    }
  }
  if (rest.startsWith('node_modules/')) return OUTSIDE;
  return (module && role === 'built' ? imported(rest, joinRel(site.root, path.posix.basename(page)), deps) : undefined) ?? UNFOLLOWED;
}

/** Whether Vite may take another file than TypeScript did: a file of the same name with another ending, one beside the folder whose index it is, or a file of types, which Vite never takes. */
function disputed(file: string, deps: PageResolveDeps): boolean {
  if (/\.d\.[cm]?ts$/.test(file)) return true;
  const ending = path.posix.extname(file);
  const stem = file.slice(0, file.length - ending.length);
  const stems = path.posix.basename(stem) === 'index' ? [stem, folderOf(file)] : [stem];
  return stems.some((each) => VITE_ENDINGS.some((other) => `${each}${other}` !== file && deps.files.isFile(`${each}${other}`)));
}

/** What Vite makes of an `import` written in `from`: what TypeScript does, and `unfollowed` where Vite may take another file. */
export function viteImport(specifier: string, from: string, deps: PageResolveDeps): PageAnswer {
  const answer = deps.asTypeScript(specifier, from);
  return answer !== undefined && 'file' in answer && disputed(answer.file, deps) ? UNFOLLOWED : answer;
}

/** Whether the page stands in a Vite project. */
export function inViteProject(page: string, deps: PageResolveDeps): boolean {
  return siteOf(folderOf(page), deps) !== null;
}

/** An `import` from the start of a Vite project. Its server takes a file of the public folder first and its build one of the root, so two files are both named. */
export function resolveViteRootImport(specifier: string, page: string, deps: PageResolveDeps): PageAnswer {
  const site = siteOf(folderOf(page), deps);
  const name = nameOf(specifier);
  if (site === null || site === 'unknown' || name === undefined) return UNFOLLOWED;
  const { segments, climbed, folder } = walked('', name.slice(1));
  if (climbed) return UNFOLLOWED;
  const rest = segments.filter((segment) => segment !== '').join('/');
  const found = folder ? [] : [...new Set([joinRel(site.publicDir, rest), joinRel(site.root, rest)])].filter((file) => deps.files.isFile(file));
  if (found.length > 1) return { miss: { split: found.sort() } };
  if (found.length === 1) return { file: found[0]! };
  if (rest.startsWith('node_modules/')) return OUTSIDE;
  return imported(rest, joinRel(site.root, path.posix.basename(page)), deps) ?? UNFOLLOWED;
}

/** Step 6: the file an `import` of the name would take, written in `from`. Only one under that name and one ending: `rootDirs`, `moduleSuffixes` and `types` of a `package.json` are TypeScript's alone. */
function imported(name: string, from: string, deps: PageResolveDeps): PageAnswer {
  const answer = deps.asTypeScript(/^\.{1,2}(?:\/|$)/.test(name) ? name : `./${name}`, from);
  if (answer === undefined || !('file' in answer)) return undefined;
  const asked = walked(folderOf(from), name).segments.filter((segment) => segment !== '').join('/').replace(/\.[cm]?jsx?$/, '');
  const named = answer.file.startsWith(asked) && /^(?:\/index)?\.\w+$/.test(answer.file.slice(asked.length));
  return named && !disputed(answer.file, deps) ? answer : undefined;
}

/** Whether the site of the page starts below the root of its server, where a browser counts a base from. */
function movedSite(page: string, deps: PageResolveDeps): boolean {
  const site = siteOf(folderOf(page), deps);
  return site !== null && site !== 'unknown' && site.based;
}

/** Step 5: an address after `<base href>`. A browser counts it from the base, a bundler from the page. */
function afterBase(name: string, page: string, deps: PageResolveDeps): PageAnswer {
  const written = baseOf(page, deps);
  if (written === null) return UNFOLLOWED;
  const base = trimmed(written);
  if (SIGN.test(base)) return UNFOLLOWED;
  if (SCHEME_OR_HOST.test(base)) return OUTSIDE;
  if (name.startsWith('/')) return fromSite(name, page, false, deps);
  const address = base.replaceAll('\\', '/').split(/[?#]/, 1)[0]!;
  // The last part of a base names a file of the server and no folder, unless it is `.` or `..`.
  const folder = decoded(/(?:^|\/)\.{1,2}$/.test(address) ? `${address}/` : address.slice(0, address.lastIndexOf('/') + 1));
  if (folder === undefined || folder.includes('\0')) return UNFOLLOWED;
  if (folder.startsWith('/') && movedSite(page, deps)) return UNFOLLOWED;
  const based = folder.startsWith('/') ? fromSite(folder + name, page, false, deps) : fromPage(folder + name, page, deps);
  const beside = fromPage(name, page, deps);
  if (beside === undefined || !('file' in beside)) return based;
  if (based === undefined || !('file' in based)) return UNFOLLOWED;
  return based.file === beside.file ? based : { miss: { split: [based.file, beside.file].sort() } };
}

/** The name an address writes, without its query and fragment. undefined: it says no file. */
function nameOf(address: string): string | undefined {
  const name = decoded(address.replaceAll('\\', '/').split(/[?#]/, 1)[0]!);
  return name === undefined || name === '' || name.includes('\0') ? undefined : name;
}

/** The file an address of a page names. */
export function resolvePageAddress(use: PageUse, deps: PageResolveDeps): PageAnswer {
  const address = trimmed(use.specifier);
  if (SCHEME_OR_HOST.test(address)) return OUTSIDE;
  const name = nameOf(address);
  if (name === undefined) return UNFOLLOWED;
  // A `..` above the start of the site stays there for a browser, and climbs out of the root for a build of Vite's.
  if (name.startsWith('/') && walked('', name.slice(1)).climbed) return UNFOLLOWED;
  if (use.callForm === 'page-base') return afterBase(name, use.fromFile, deps);
  const module = use.callForm === 'page-module';
  if (name.startsWith('/')) return fromSite(name, use.fromFile, module, deps);
  const found = fromPage(name, use.fromFile, deps);
  if (!module || found === undefined || 'file' in found || found.miss !== 'unfollowed') return found;
  const site = siteOf(folderOf(use.fromFile), deps);
  if (site === null || (site !== 'unknown' && roleOf(use.fromFile, site) !== 'built')) return found;
  return imported(name, use.fromFile, deps) ?? found;
}

/** What an address in a style of a page means apart from the rules of stylesheets: from `/` it counts as the page's own, and after a `<base href>` a relative one is not followed. null: the rules of stylesheets hold. */
export function resolvePageStyleAddress(specifier: string, page: string, deps: PageResolveDeps): PageAnswer | null {
  const address = trimmed(specifier);
  if (SCHEME_OR_HOST.test(address)) return null;
  const based = baseOf(page, deps) !== null;
  if (/^[\\/]/.test(address)) return resolvePageAddress({ specifier, fromFile: page, callForm: based ? 'page-base' : 'page' }, deps);
  return based ? UNFOLLOWED : null;
}
