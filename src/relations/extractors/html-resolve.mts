import path from 'node:path';
import { findElements, type MarkupElement } from '../embedded-views.mjs';
import { joinRel, type FileSource } from '../file-view.mjs';
import { makeAliasTable, readBundlerAliases, readViteFolders, VITE_CONFIG_FILES, type AliasAnswer, type AliasTable, type ViteFolders } from './bundler-alias.mjs';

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
  /** What Vite takes for a name (`vue`, `#x`) that a script of a page imports. `find` gives the file it takes for a path or for a folder; `standard` says that the configuration leaves the conditions of packages alone. */
  viteName(name: string, page: string, find: (at: string, folder: boolean) => string | undefined, standard: boolean): PageAnswer;
  /** The source a file that a `package.json` names is compiled from, when the repository does not hold that file. */
  sourceOf(packageDir: string, file: string): string | undefined;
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

/** The endings Vite adds to a name. */
const VITE_ENDINGS = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'];
/** What Vite reads as code, and not as a file whose address a script gets. */
const CODE = /\.(?:[cm]?[jt]sx?|json5?|css|s[ac]ss|less|styl(?:us)?|p(?:ost)?css|html?|vue|svelte)$/i;
/** What Vite takes for a file of JavaScript that is not there. */
const SOURCES: Record<string, string[]> = { '.js': ['.ts', '.tsx'], '.jsx': ['.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] };

/** What the configuration of a Vite project says of its site. */
interface ViteSite extends ViteFolders {
  /** The aliases, one whose key cannot be read answering `unknown` for the addresses it could match. */
  aliases: AliasTable;
  /** The settings that may change how Vite reads a package or a name without its ending, where the configuration says nothing of them. */
  standard: Record<'conditions' | 'mainFields' | 'extensions', boolean>;
}

/** null: no Vite project. `unknown`: one whose configuration says its folders in a way that is not read. */
type Site = ViteSite | 'unknown' | null;

interface Page {
  content: string;
  elements: MarkupElement[];
  /** The `href` of the first `<base>` that has one; null without one. */
  base: string | null;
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
    const elements = findElements(content, 'page');
    pages.set(page, (found = { content, elements, base: elements.find(({ name, attributes }) => name === 'base' && attributes.has('href'))?.attributes.get('href') ?? null }));
  }
  return found;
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
    const texts = configs.map((file) => deps.files.read(file));
    const read = texts.map((text) => (text === undefined ? undefined : readViteFolders(text, folder)));
    const first = read[0];
    if (first === undefined || !read.every((each) => each?.root === first.root && each.publicDir === first.publicDir)) return 'unknown';
    const lists = texts.flatMap((text) => {
      const each = readBundlerAliases(text!, 'vite', folder);
      return each === 'unknown' ? [] : each;
    });
    const aliases = makeAliasTable(lists, true);
    const silent = (word: RegExp): boolean => !texts.some((text) => word.test(text!));
    return { ...first, based: read.some((each) => each!.based), aliases, standard: { conditions: silent(/\bconditions\b/), mainFields: silent(/\bmainFields\b/), extensions: silent(/\bextensions\b/) } };
  }
  const manifest = joinRel(folder, 'package.json');
  return deps.nearestPackageJson(manifest) === manifest && namesVite(manifest, deps) ? { root: folder, publicDir: joinRel(folder, 'public'), based: false, aliases: makeAliasTable([]), standard: { conditions: true, mainFields: true, extensions: true } } : null;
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

const pathOf = (segments: string[]): string => segments.filter((segment) => segment !== '').join('/');

const under = (folder: string, rest: string): string => (rest === '' ? folder : joinRel(folder, rest));

/** Whether Vite copies the page from its public folder, so that a browser reads it as it is written. */
function copiedSite(page: string, deps: PageResolveDeps): ViteSite | undefined {
  const site = siteOf(folderOf(page), deps);
  return site !== null && site !== 'unknown' && roleOf(page, site) === 'copied' ? site : undefined;
}

/** The file Vite's server gives for an address of a page it builds that leaves the root of the project for `file`. */
function servedAbove(name: string, file: string, page: string, deps: PageResolveDeps): string | undefined {
  const site = siteOf(folderOf(page), deps);
  if (site === null || site === 'unknown' || roleOf(page, site) !== 'built' || holds(site.root, file)) return undefined;
  const rest = pathOf(walked(folderOf(page).slice(site.root.length + 1), name).segments);
  return [under(site.publicDir, rest), under(site.root, rest)].find((each) => each !== file && deps.files.isFile(each));
}

/** Step 3: an address from the folder of the page. */
function fromPage(name: string, page: string, deps: PageResolveDeps): PageAnswer {
  const site = copiedSite(page, deps);
  // A page of the public folder stands on the site, and a `..` stops at the start of that.
  const start = site?.publicDir ?? '';
  const { segments, climbed, folder } = walked(folderOf(page).slice(start === '' ? 0 : start.length + 1), name);
  if (climbed && (site === undefined || site.based)) return site === undefined ? OUTSIDE : UNFOLLOWED;
  const file = under(start, pathOf(segments));
  if (!folder && deps.files.isFile(file)) {
    // Above the root of Vite the browser stops at the start of the site, and a build does not.
    const shown = servedAbove(name, file, page, deps);
    return shown === undefined ? { file } : { miss: { split: [file, shown].sort() } };
  }
  return segments.slice(0, -1).includes('node_modules') ? OUTSIDE : UNFOLLOWED;
}

/** What the aliases make of an address: they are asked with its name, and with the address as it is written, which a pattern may match where the name does not. */
function aliasOf(site: ViteSite, name: string, written: string): AliasAnswer | undefined {
  return site.aliases.lookup(name) ?? (written !== name && site.aliases.lookup(written) !== undefined ? { kind: 'unknown' } : undefined);
}

/** An address without `/` is asked of the aliases too, by a build as it is written and by the server as the path a browser asks it for (`asked`, from the folder of the page or from the start of the site): one that takes either elsewhere than `answer` leaves it unfollowed. */
function unlessAliased(answer: PageAnswer, name: string, written: string, asked: string, page: string, deps: PageResolveDeps): PageAnswer {
  const site = siteOf(folderOf(page), deps);
  if (site === null || site === 'unknown' || roleOf(page, site) !== 'built') return answer;
  const fromRoot = asked.startsWith('/');
  const path = `/${pathOf(walked(fromRoot ? '' : folderOf(page).slice(site.root === '' ? 0 : site.root.length + 1), fromRoot ? asked.slice(1) : asked).segments)}`;
  const elsewhere = (alias: AliasAnswer | undefined): boolean => alias !== undefined && !(alias.kind === 'path' && answer !== undefined && 'file' in answer && answer.file === alias.path);
  return elsewhere(aliasOf(site, name, written)) || elsewhere(site.aliases.lookup(path)) ? UNFOLLOWED : answer;
}

/** Step 4: an address from the start of the site, which only Vite's folders tell, and only for a page Vite serves. A `..` stops at the start. */
function fromSite(name: string, written: string, page: string, module: boolean, deps: PageResolveDeps): PageAnswer {
  const site = siteOf(folderOf(page), deps);
  if (site === null || site === 'unknown') return UNFOLLOWED;
  const role = roleOf(page, site);
  // Vite writes `base` before an address of a page it builds, and none of one it copies.
  if (role === 'left' || (role === 'copied' && site.based)) return UNFOLLOWED;
  const { segments, folder } = walked('', name.slice(1));
  const rest = pathOf(segments);
  const shown = joinRel(site.publicDir, rest);
  if (!folder && deps.files.isFile(shown)) return { file: shown };
  if (role === 'built') {
    const own = under(site.root, rest);
    const named = !folder && deps.files.isFile(own);
    const alias = aliasOf(site, name, written);
    if (alias !== undefined) {
      if (alias.kind !== 'path') return UNFOLLOWED;
      const file = module ? viteFile(alias.path, folder, site, deps) : !folder && deps.files.isFile(alias.path) ? alias.path : undefined;
      if (file === undefined) return UNFOLLOWED;
      // A module and a stylesheet follow the alias in a build and an image does not.
      return module || !named || file === own ? { file } : { miss: { split: [file, own].sort() } };
    }
    if (named) return { file: own };
  }
  if (rest.startsWith('node_modules/')) return OUTSIDE;
  const file = module && role === 'built' ? viteFile(under(site.root, rest), folder, site, deps) : undefined;
  return file === undefined ? UNFOLLOWED : { file };
}

/** The file by which Vite enters a folder: what its `package.json` says, `''` when it says nothing. undefined: not known. */
function entryOf(folder: string, site: Site, deps: PageResolveDeps): string | undefined {
  const manifest = joinRel(folder, 'package.json');
  if (!deps.files.isFile(manifest)) return '';
  let read: Record<string, unknown> | null;
  try {
    read = JSON.parse((deps.files.read(manifest) ?? '').replace(/^\uFEFF/, '')) as Record<string, unknown> | null;
  } catch {
    return undefined;
  }
  const [browser, module, jsnextMain, jsnext, main] = ['browser', 'module', 'jsnext:main', 'jsnext', 'main'].map((field) => read?.[field]);
  // An object under `browser` puts files in the place of others, and which of `browser` and `module` wins hangs on the text of the first.
  if ((typeof browser === 'object' && browser !== null) || site === null || site === 'unknown' || !site.standard.mainFields) return undefined;
  const fields = [browser, module, jsnextMain, jsnext].filter((field) => typeof field === 'string' && field !== '');
  if (browser && module && browser !== module) return undefined;
  const entry = fields[0] ?? main;
  return typeof entry === 'string' ? entry : '';
}

/** Step 6: the file Vite takes for a path of the repository that a script names: the file itself, the source of a JavaScript file that is not there, one with an ending added, or the one by which a folder is entered. undefined: none, or several, of which the settings choose. */
function viteFile(at: string, folder: boolean, site: Site, deps: PageResolveDeps, entered = false): string | undefined {
  // Where the configuration may name endings of its own, a second file of that name leaves the choice open.
  const only = (stem: string): boolean => site === null || site === 'unknown' || site.standard.extensions || (deps.files.list(folderOf(stem)) ?? []).filter(({ name }) => name.startsWith(`${path.posix.basename(stem)}.`)).length < 2;
  if (!folder) {
    if (deps.files.isFile(at)) return at;
    const ending = path.posix.extname(at);
    const found = [...(SOURCES[ending] ?? []).map((other) => at.slice(0, -ending.length) + other), ...VITE_ENDINGS.map((other) => at + other)].filter((file) => deps.files.isFile(file));
    if (found.length > 0) return found.length === 1 && only(at) ? found[0] : undefined;
  }
  const entry = entered ? '' : entryOf(at, site, deps);
  if (entry === undefined) return undefined;
  if (entry !== '') {
    const { segments, climbed, folder: inner } = walked(at, entry);
    if (climbed) return undefined;
    const file = pathOf(segments);
    return viteFile(file, inner, site, deps, true) ?? deps.sourceOf(at, file);
  }
  const index = VITE_ENDINGS.map((other) => joinRel(at, `index${other}`)).filter((file) => deps.files.isFile(file));
  return index.length === 1 && only(joinRel(at, 'index')) ? index[0] : undefined;
}

/** Whether Vite reads the scripts of the page, so that they follow its rules and not the browser's. */
export function builtByVite(page: string, deps: PageResolveDeps): boolean {
  const site = siteOf(folderOf(page), deps);
  return site === 'unknown' || (site !== null && roleOf(page, site) === 'built');
}

/** An `import` of a page that Vite builds. It takes the name as it is written, `%20` too, and passes over the import map. */
export function viteImport(specifier: string, page: string, deps: PageResolveDeps): PageAnswer {
  const site = siteOf(folderOf(page), deps);
  const name = specifier.split(/[?#]/, 1)[0]!;
  if (!/^(?:\/|\.{1,2}(?:\/|$))/.test(name)) {
    return deps.viteName(specifier, page, (at, folder) => viteFile(at, folder, site, deps), site !== null && site !== 'unknown' && site.standard.conditions);
  }
  const alias = site === null || site === 'unknown' ? undefined : site.aliases.lookup(name);
  const aliased = alias?.kind === 'path' ? viteFile(alias.path, name.endsWith('/'), site, deps) : undefined;
  if (!name.startsWith('/')) {
    const { segments, climbed, folder } = walked(folderOf(page), name);
    if (climbed && alias === undefined) return OUTSIDE;
    const file = alias === undefined ? viteFile(pathOf(segments), folder, site, deps) : aliased;
    if (file !== undefined) return { file };
    return alias === undefined && segments.includes('node_modules') ? OUTSIDE : UNFOLLOWED;
  }
  const { segments, climbed, folder } = walked('', name.slice(1));
  if (site === null || site === 'unknown' || climbed) return UNFOLLOWED;
  const rest = pathOf(segments);
  const file = alias === undefined ? viteFile(under(site.root, rest), folder, site, deps) : aliased;
  // Of the public folder a script gets the address of a file and never the code in it, which the server may still find there first.
  const shown = joinRel(site.publicDir, rest);
  if (!folder && shown !== file && deps.files.isFile(shown)) {
    const code = CODE.test(name);
    if (file === undefined) return !code || /[?&]url(?:&|$)/.test(specifier) ? { file: shown } : UNFOLLOWED;
    if (code) return { miss: { split: [shown, file].sort() } };
  }
  if (file !== undefined) return { file };
  return alias === undefined && rest.startsWith('node_modules/') ? OUTSIDE : UNFOLLOWED;
}

/** Whether the site of the page starts below the root of its server, where a browser counts a base from. */
function movedSite(page: string, deps: PageResolveDeps): boolean {
  const site = siteOf(folderOf(page), deps);
  return site !== null && site !== 'unknown' && site.based;
}

/** Step 5: an address after `<base href>`. A browser counts it from the base, a bundler from the page. */
function afterBase(name: string, asWritten: string, page: string, deps: PageResolveDeps): PageAnswer {
  const written = pageOf(page, deps).base;
  if (written === null) return UNFOLLOWED;
  const base = trimmed(written);
  if (SIGN.test(base)) return UNFOLLOWED;
  if (SCHEME_OR_HOST.test(base)) return OUTSIDE;
  if (name.startsWith('/')) return fromSite(name, asWritten, page, false, deps);
  const address = base.replaceAll('\\', '/').split(/[?#]/, 1)[0]!;
  // The last part of a base names a file of the server and no folder, unless it is `.` or `..`.
  const folder = decoded(/(?:^|\/)\.{1,2}$/.test(address) ? `${address}/` : address.slice(0, address.lastIndexOf('/') + 1));
  if (folder === undefined || folder.includes('\0')) return UNFOLLOWED;
  if (folder.startsWith('/') && movedSite(page, deps)) return UNFOLLOWED;
  const based = folder.startsWith('/') ? fromSite(folder + name, folder + name, page, false, deps) : fromPage(folder + name, page, deps);
  return unlessAliased(joined(based, name, page, deps), name, asWritten, folder + name, page, deps);
}

/** The answer from the base beside the one from the page, which a bundler takes. */
function joined(based: PageAnswer, name: string, page: string, deps: PageResolveDeps): PageAnswer {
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
  const written = address.split(/[?#]/, 1)[0]!;
  if (use.callForm === 'page-base') return afterBase(name, written, use.fromFile, deps);
  const module = use.callForm === 'page-module';
  if (name.startsWith('/')) return fromSite(name, written, use.fromFile, module, deps);
  const found = fromPage(name, use.fromFile, deps);
  // Without `./` a build asks the aliases first, and the server the folder of the page.
  if (unlessAliased(found, name, written, name, use.fromFile, deps) !== found) return UNFOLLOWED;
  const site = siteOf(folderOf(use.fromFile), deps);
  if (!module || found === undefined || 'file' in found || found.miss !== 'unfollowed' || !builtByVite(use.fromFile, deps)) return found;
  const { segments, folder } = walked(folderOf(use.fromFile), name);
  const file = viteFile(pathOf(segments), folder, site, deps);
  return file === undefined ? found : unlessAliased({ file }, name, written, name, use.fromFile, deps);
}

/** What an address in a style of a page means apart from the rules of stylesheets: from `/` it counts as the page's own, after a `<base href>` a relative one is not followed, and in a page Vite copies all are the browser's. null: the rules of stylesheets hold. */
export function resolvePageStyleAddress(specifier: string, page: string, deps: PageResolveDeps): PageAnswer | null {
  const address = trimmed(specifier);
  if (SCHEME_OR_HOST.test(address)) return null;
  const based = pageOf(page, deps).base !== null;
  if (/^[\\/]/.test(address) || (!based && copiedSite(page, deps) !== undefined)) return resolvePageAddress({ specifier, fromFile: page, callForm: based ? 'page-base' : 'page' }, deps);
  return based ? UNFOLLOWED : null;
}
