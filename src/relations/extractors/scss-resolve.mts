import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, normalizeExports, splitPackageSpecifier } from './typescript-resolve.mjs';
import { pickStyleTarget, resolveStylePackage, type StylePackageAsk } from './style-package.mjs';
import { ENDING, partial, viteTakes, webpackTakes, webpackTakesInFolder, type Taken } from './scss-tools-resolve.mjs';
import type { StyleSettings, StyleTool } from './style-project.mjs';
import { agreed as together } from './css-less-shared.mjs';
import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

/** The path of an address as Sass reads it: a URL, so `\` is `/`, a query and a fragment end it, and `%61` is `a`. undefined: an escape that gives no character of a file name. */
function sassPath(specifier: string): string | undefined {
  const bare = specifier.replace(/\\/g, '/').split(/[?#]/, 1)[0]!;
  if (/%(?:5c|00)/i.test(bare)) return undefined;
  try {
    return bare.replace(/(?:%[0-9a-f]{2})+/gi, (run) => decodeURIComponent(run));
  } catch {
    return undefined;
  }
}

/** The names that stand for `place`, in groups: the first group that names a file decides. */
function groups(place: string, ending: string, importOnly: boolean): string[][] {
  const slash = place.lastIndexOf('/') + 1;
  const stem = place.slice(0, place.length - ending.length);
  const named = (mark: string, end: string): string[] => [`${stem}${mark}${end}`, `${stem.slice(0, slash)}_${stem.slice(slash)}${mark}${end}`];
  const tier = (mark: string): string[][] => (ending === '' ? [[...named(mark, '.sass'), ...named(mark, '.scss')], named(mark, '.css')] : [named(mark, ending)]);
  return importOnly ? [...tier('.import'), ...tier('')] : tier('');
}

function first(files: FileSource, candidates: string[][]): StyleAnswer {
  for (const group of candidates) {
    const found = group.filter((file) => files.isFile(file));
    if (found.length === 1) return { file: found[0]! };
    if (found.length > 1) return { miss: { split: found.sort() } };
  }
  return undefined;
}

/**
 * The file Sass takes at one place of the repository, `''` the root. `folderOnly`: the address names a folder, as `..` and `a/` do; a file with no name but `_`, `a/_.scss`, comes before its index. `importOnly`: the load is an `@import`, which asks for the `.import` files first. undefined: nothing is there.
 */
export function lookupSass(files: FileSource, place: string, folderOnly: boolean, importOnly: boolean): StyleAnswer {
  const ending = ENDING.exec(place)?.[0] ?? '';
  // Sass sees the ending of `a.scss/` too, and then looks for no index.
  if (folderOnly && ending !== '') return undefined;
  const found = first(files, groups(folderOnly && place !== '' ? `${place}/` : place, ending, importOnly));
  if (found !== undefined || ending !== '') return found;
  return first(files, groups(joinRel(place, 'index'), '', importOnly));
}

/** Packages that are the Sass compiler: they hold no sheets, so their name says nothing about an address. */
const COMPILERS = new Set(['sass', 'sass-embedded', 'node-sass']);
const CONDITIONS = ['sass', 'style', 'default'];
/** The conditions the build tools add to Sass's own, each by its mode. */
const MODES = ['import', 'require', 'module', 'webpack', 'production', 'development'];

/** A folder is named by an address that ends in `/`, `.` or `..`. */
const endsAsFolder = (name: string): boolean => /(?:^|\/)\.{0,2}$/.test(name);

/** The place an address names under a folder of the repository. undefined: it climbs out. */
function placeOf(folder: string, name: string): string | undefined {
  const joined = path.posix.normalize(path.posix.join(folder, name)).replace(/\/$/, '');
  return joined === '..' || joined.startsWith('../') ? undefined : joined === '.' ? '' : joined;
}

/** What one load is resolved with. */
interface Load {
  use: StyleUse;
  deps: StyleResolveDeps;
  settings: StyleSettings;
  importOnly: boolean;
}

const uses = ({ settings }: Load, tool: StyleTool): boolean => settings.bundler?.tools.includes(tool) === true;

/** One answer from the file Sass takes and those the tools take. `known`: whether the tools are those of a configuration, or only the two a package may be built with, of which one that takes Sass's file is enough. */
function agreed(sass: string | undefined, taken: Taken[], known: boolean): StyleAnswer {
  if (taken.every((file) => file === sass) || (!known && sass !== undefined && (taken.includes(sass) || taken.every((file) => file === undefined)))) return sass === undefined ? undefined : { file: sass };
  const files = new Set(sass === undefined ? taken : [sass, ...taken]);
  if (files.has(null) || files.has(undefined)) return UNFOLLOWED;
  const [file, ...others] = [...files] as string[];
  return others.length === 0 ? { file: file! } : { miss: { split: [file!, ...others].sort() } };
}

/**
 * What stands beside the sheet: Sass's file, which under Vite must also be the one Vite takes. webpack leaves the place to Sass, and is asked only where Sass finds nothing.
 */
function beside(load: Load, place: string, folderOnly: boolean, aliased: boolean): StyleAnswer {
  const { deps, importOnly } = load;
  const found = lookupSass(deps.files, place, folderOnly, importOnly);
  if (found !== undefined && !('file' in found)) return found;
  const taken = uses(load, 'vite') ? [viteTakes(deps, place, folderOnly)] : [];
  if (found !== undefined || !uses(load, 'webpack')) return agreed(found?.file, taken, true);
  // webpack asks an alias before the folder, and Vite after it.
  if (aliased) return taken.every((file) => file === undefined) ? undefined : UNFOLLOWED;
  return agreed(undefined, [...taken, webpackTakes(deps, spelled(place), importOnly)], true);
}

/** The spellings of an address or a place in the order webpack asks them. */
const spelled = (name: string): string[] => (name.endsWith('.css') ? [name] : [partial(name), name]);

/** What stands at a place that a tool hands to Sass (by an alias, in a package, from the root): the file Sass's order takes there, which must also be the one each tool takes. `places`: those webpack asks. */
function handed(load: Load, place: string, folderOnly: boolean, places = spelled(place)): StyleAnswer {
  const { deps, importOnly, settings } = load;
  const found = lookupSass(deps.files, place, folderOnly, importOnly);
  if (found !== undefined && !('file' in found)) return found;
  const known = settings.bundler !== undefined;
  const taken: Taken[] = [];
  if (!known || uses(load, 'vite')) taken.push(viteTakes(deps, place, folderOnly));
  if (!known || uses(load, 'webpack')) taken.push(webpackTakes(deps, places, importOnly));
  return agreed(found?.file, taken, known);
}

/** The keys of `exports` a path stands for: as written and with `_`, and then by Sass's groups of endings. */
function spellings(subpath: string): string[][] {
  if (subpath === '.') return [['.']];
  const both = [subpath, partial(subpath)];
  return ENDING.test(subpath) ? [both] : [both, both.flatMap((name) => [`${name}.sass`, `${name}.scss`]), both.map((name) => `${name}.css`)];
}

function packageAsk(load: Load): StylePackageAsk {
  return {
    conditions: CONDITIONS,
    disputedConditions: MODES,
    spellings,
    fields: ['sass', 'style', 'main'],
    endings: ['.scss', '.sass', '.css'],
    index: 'index',
    lookup: (place) => {
      const found = handed(load, place, false);
      return found === undefined || 'file' in found ? found : found.miss === 'outside' ? undefined : { miss: found.miss };
    },
  };
}

/** The sheet of a folder that `exports` leads to. Only the build tools read `exports`, so theirs is the answer, and the lookup of Sass has no part in it. undefined: it leads to no folder. */
function exportedFolder(subpath: string, target: (key: string, conditions?: string[]) => string[], load: Load): StyleAnswer {
  const { deps, importOnly, settings } = load;
  const [place] = target(subpath);
  if (place === undefined || place.endsWith('/') || !deps.files.isDirectory(place)) return undefined;
  // In one of its modes a build tool goes elsewhere.
  if (target(subpath, [...CONDITIONS, ...MODES])[0] !== place) return UNFOLLOWED;
  const known = settings.bundler !== undefined;
  const taken: Taken[] = [];
  if (!known || uses(load, 'vite')) taken.push(viteTakes(deps, place, false));
  if (!known || uses(load, 'webpack')) taken.push(webpackTakes(deps, subpath === '.' ? [place] : spelled(subpath).flatMap((key) => target(key)), importOnly));
  return agreed(undefined, taken, true);
}

/** The package of the repository a name leads into. undefined: none has that name. `'nothing'`: it holds no sheet for the address, and the search goes on. */
function packaged(name: string, load: Load): StyleAnswer | 'nothing' {
  const { deps, importOnly, settings, use } = load;
  const split = /^(?:[./]|~\/)/.test(name) ? undefined : splitPackageSpecifier(name);
  const pkg = split === undefined ? undefined : deps.packages.packageNamed(split[0], use.fromFile);
  if (split === undefined || pkg === undefined) return undefined;
  if (pkg === 'ambiguous') return UNFOLLOWED;
  const found = resolveStylePackage(name, use.fromFile, packageAsk(load), deps.files, { ...deps.packages, packageNamed: () => pkg })!;
  const subpath = split[1];
  const { exports } = pkg.manifest as Record<string, unknown>;
  const listed = exports !== undefined && exports !== null;
  /** The place a key of `exports` leads to under these conditions. */
  const target = (key: string, conditions = CONDITIONS): string[] => {
    const match = matchSubpathKey(normalizeExports(exports), key);
    const to = match === undefined ? undefined : pickStyleTarget(match.value, conditions);
    const place = to === undefined ? undefined : joinUnder(pkg.dir, to.split('*').join(match!.captured ?? '*'));
    return place === undefined ? [] : [place];
  };
  if ('miss' in found) {
    const inFolder = listed && typeof found.miss === 'string' ? exportedFolder(subpath, target, load) : undefined;
    if (inFolder !== undefined) return inFolder;
    // Vite stops at a path that `exports` does not list, and webpack goes on.
    return found.miss !== 'nothing' ? { miss: found.miss } : listed && subpath !== '.' ? UNFOLLOWED : 'nothing';
  }
  // `exports` names the sheet of the package itself, and the lookup has asked the tools for a path in its folder.
  if (listed === (subpath === '.')) return found;
  const known = settings.bundler !== undefined;
  const taken: Taken[] = [];
  if (listed) {
    if (!known || uses(load, 'vite')) taken.push(...target(subpath).map((place) => viteTakes(deps, place, false)));
    if (!known || uses(load, 'webpack')) taken.push(webpackTakes(deps, spelled(subpath).flatMap((key) => target(key)), importOnly));
  } else {
    if (!known || uses(load, 'vite')) taken.push(viteTakes(deps, pkg.dir, true));
    if (!known || uses(load, 'webpack')) taken.push(webpackTakesInFolder(deps, pkg.dir, importOnly));
  }
  // A tool that finds none here does not compile the load at all, so it takes no other file.
  return agreed(found.file, taken.filter((file) => file !== undefined), known);
}

/** What each list of load paths gave for a name: the sheets of a project ask for the same few names again and again, and a miss asks every folder of the list. */
const searched = new WeakMap<readonly string[], Map<string, StyleAnswer>>();

/** The first folder of a list that holds the name decides. */
function onList(name: string, list: readonly string[], { deps, importOnly }: Load): StyleAnswer {
  const answers = searched.get(list) ?? new Map<string, StyleAnswer>();
  searched.set(list, answers);
  const key = `${importOnly ? '@import' : '@use'} ${name}`;
  if (answers.has(key)) return answers.get(key);
  let found: StyleAnswer;
  for (const folder of list) {
    const place = placeOf(folder, name);
    found = place === undefined ? undefined : lookupSass(deps.files, place, endsAsFolder(name), importOnly);
    if (found !== undefined) break;
  }
  answers.set(key, found);
  return found;
}

/** What the load paths hold, each configuration by its own list. Sass asks them itself, so its order holds under every tool. A list that cannot be read finds nothing. */
function onLoadPaths(name: string, load: Load): StyleAnswer {
  const files = new Set<string>();
  for (const list of load.settings.loadPaths) {
    const found = list === 'unknown' ? undefined : onList(name, list, load);
    if (found === undefined) continue;
    if ('file' in found) files.add(found.file);
    else if (typeof found.miss !== 'string') for (const file of found.miss.split) files.add(file);
  }
  if (files.size > 1) return { miss: { split: [...files].sort() } };
  for (const file of files) return { file };
  return undefined;
}

const declared = (name: string, load: Load): boolean => !COMPILERS.has(name) && load.deps.packages.declaresDependency?.(name, load.use.fromFile) === true;

/** The places an alias gives the spellings webpack asks. An alias for one name takes none with a `_`. */
const throughAlias = (name: string, { settings }: Load): string[] =>
  spelled(name).flatMap((spelling) => {
    const alias = settings.alias(spelling);
    return alias?.kind === 'path' ? [alias.path] : [];
  });

/**
 * An address beside the file that loads, then by an alias of the build tool, in a package of the repository and on the load paths. `aliases`: false for what an alias has handed on. undefined: nothing is there.
 */
function search(written: string, load: Load, aliases: boolean): StyleAnswer {
  const { use, settings } = load;
  const folderOnly = endsAsFolder(written);
  const place = placeOf(path.posix.dirname(use.fromFile), written);
  if (place === undefined) return OUTSIDE;
  const tilde = /^~(?!\/)/.test(written);
  const name = tilde ? written.slice(1) : written;
  // No tool takes a relative address of Sass through an alias, and webpack takes the `~` off before it asks one.
  const alias = /^\.{1,2}(?:\/|$)/.test(written) ? undefined : settings.alias(written) ?? (tilde ? settings.alias(name) : undefined);
  const found = beside(load, place, folderOnly, aliases && alias !== undefined);
  if (found !== undefined) return found;

  if (settings.bundler !== undefined && uses(load, 'webpack') && written.startsWith('~/')) {
    const root = placeOf(settings.bundler.dir, written.slice(2));
    const rooted = root === undefined ? undefined : handed(load, root, folderOnly);
    // Vite knows only an alias for `~/`.
    if (rooted !== undefined) return uses(load, 'vite') ? UNFOLLOWED : rooted;
  }
  // A tool that finds nothing where an alias leads goes on to the load paths, past the packages of the name.
  const replaced = aliases && settings.bundler !== undefined && (alias?.kind === 'path' || alias?.kind === 'request');
  if (replaced) {
    const through = alias.kind === 'path' ? handed(load, alias.path, folderOnly, throughAlias(settings.alias(written) === undefined ? name : written, load)) : search(alias.request, load, false);
    if (through !== undefined) return through;
  }

  const inPackage = replaced ? undefined : packaged(name, load);
  if (inPackage !== undefined && inPackage !== 'nothing') return inPackage;
  const first = /^(?:[./]|~\/)/.test(name) ? undefined : splitPackageSpecifier(name)?.[0];
  const foreign = !replaced && inPackage === undefined && first !== undefined && declared(first, load);
  const loaded = tilde ? undefined : onLoadPaths(written, load);
  // Vite and webpack take a dependency that has the file before any load path, and what it holds is not seen.
  if (loaded !== undefined) return foreign ? UNFOLLOWED : loaded;
  // An alias, or a `paths` of a tsconfig, may take the name where nothing was found.
  if (alias !== undefined) return UNFOLLOWED;
  return inPackage !== 'nothing' && (tilde || foreign) ? OUTSIDE : undefined;
}

/** `/a`: the folder of the build tool's configuration, and without one the root of the disk. */
function fromRoot(written: string, load: Load): StyleAnswer {
  const { settings } = load;
  const alias = settings.bundler === undefined ? undefined : settings.alias(written);
  if (alias?.kind === 'path') return handed(load, alias.path, endsAsFolder(written), throughAlias(written, load));
  if (alias?.kind === 'request') return search(alias.request, load, false);
  if (settings.bundler === undefined) return OUTSIDE;
  if (settings.bundler.movesRoot || written.startsWith('//')) return UNFOLLOWED;
  const place = placeOf(settings.bundler.dir, `.${written}`);
  return place === undefined ? undefined : handed(load, place, endsAsFolder(written));
}

/** Whether two configured tools hold different aliases for an address, or only one of them holds any. `~/a` is left out: webpack reads it from its root first, and `search` settles it for both. */
function aliasesDiffer(written: string, { settings }: Load): boolean {
  const { alias, bundler } = settings;
  if (bundler === undefined || bundler.tools.length < 2 || written.startsWith('~/')) return false;
  return [written, written.replace(/^~(?!\/)/, '')].some((name) => new Set(bundler.tools.map((tool) => JSON.stringify(alias(name, tool)))).size > 1);
}

/** The load as if `tool` alone were configured. */
function underTool(tool: StyleTool, load: Load): Load {
  const { settings } = load;
  return { ...load, settings: { ...settings, bundler: { ...settings.bundler!, tools: [tool] }, alias: (name) => settings.alias(name, tool) } };
}

/** The file a Sass load names (`sass-use`, `sass-import`): Sass's own order, and what the build tools add to it. */
export function resolveScssLoad(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  const { specifier } = use;
  if (specifier.startsWith('sass:')) return OUTSIDE;
  const url = specifier.startsWith('pkg:');
  if (!url && SCHEME.test(specifier)) return OUTSIDE;
  const written = sassPath(url ? specifier.slice(4) : specifier);
  if (written === undefined || written === '') return UNFOLLOWED;
  const load: Load = { use, deps, settings: deps.project.settingsFor(use.fromFile), importOnly: use.callForm === 'sass-import' };
  if (url) {
    const found = packaged(written, load);
    return found === undefined ? OUTSIDE : found === 'nothing' ? UNFOLLOWED : found;
  }
  const read = (by: Load): StyleAnswer => (written.startsWith('/') ? fromRoot(written, by) : search(written, by, true));
  return (aliasesDiffer(written, load) ? together(load.settings.bundler!.tools.map((tool) => read(underTool(tool, load)))) : read(load)) ?? UNFOLLOWED;
}
