import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { splitPackageSpecifier } from './typescript-resolve.mjs';
import { resolveStylePackage, type StyleFound, type StylePackageAsk } from './style-package.mjs';
import type { StyleSettings } from './style-project.mjs';
import type { StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** A name that is nothing but `.css` has no ending. */
const ENDING = /(?<=[^/])\.(?:scss|sass|css)$/;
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
const VITE_ENDINGS = ['.scss', '.sass', '.css'];

const partial = (place: string): string => {
  const slash = place.lastIndexOf('/') + 1;
  return `${place.slice(0, slash)}_${place.slice(slash)}`;
};

/** A folder is named by an address that ends in `/`, `.` or `..`. */
const endsAsFolder = (name: string): boolean => /(?:^|\/)\.{0,2}$/.test(name);

/** The place an address names under a folder of the repository. undefined: it climbs out. */
function placeOf(folder: string, name: string): string | undefined {
  const joined = path.posix.normalize(path.posix.join(folder, name)).replace(/\/$/, '');
  return joined === '..' || joined.startsWith('../') ? undefined : joined === '.' ? '' : joined;
}

/**
 * The file Vite takes at a place, by an order of its own: the name with each ending, then the folder (the sheet its `package.json` names, `index`, `_index`), and only then the partial. `.import` files mean nothing to it. null: the folder names a sheet that is not there.
 */
function viteTakes(deps: StyleResolveDeps, place: string, folderOnly: boolean): string | null | undefined {
  const there = (candidates: string[]): string | undefined => candidates.find((file) => deps.files.isFile(file));
  if (ENDING.test(place)) return there([place, partial(place)]);
  const own = folderOnly || place === '' ? [] : VITE_ENDINGS.map((ending) => `${place}${ending}`);
  const beside = there(own);
  if (beside !== undefined) return beside;
  const manifest = deps.packages.packageAt?.(place)?.manifest as Record<string, unknown> | undefined;
  const named = [manifest?.sass, manifest?.style].find((value): value is string => typeof value === 'string' && value !== '');
  if (named !== undefined) {
    const file = placeOf(place, named);
    return file !== undefined && deps.files.isFile(file) ? file : null;
  }
  const index = ['index', '_index'].flatMap((name) => VITE_ENDINGS.map((ending) => joinRel(place, `${name}${ending}`)));
  return there(index) ?? there(own.map(partial));
}

/** What one load is resolved with. */
interface Load {
  use: StyleUse;
  deps: StyleResolveDeps;
  settings: StyleSettings;
  importOnly: boolean;
}

/** What stands at a place: Sass's file, which under Vite must also be the one Vite takes. */
function at({ deps, settings, importOnly }: Load, place: string, folderOnly: boolean): StyleAnswer {
  const found = lookupSass(deps.files, place, folderOnly, importOnly);
  if (settings.bundler?.tools.includes('vite') !== true || (found !== undefined && !('file' in found))) return found;
  const vite = viteTakes(deps, place, folderOnly);
  if (found === undefined) return vite === undefined ? undefined : UNFOLLOWED;
  if (vite === found.file) return found;
  return typeof vite === 'string' ? { miss: { split: [found.file, vite].sort() } } : UNFOLLOWED;
}

const answerOf = (found: StyleFound): StyleAnswer => ('file' in found ? found : found.miss === 'nothing' ? UNFOLLOWED : { miss: found.miss });

/** The keys of `exports` a path stands for: as written, and then by Sass's groups of endings and `_`. */
function spellings(subpath: string): string[][] {
  if (subpath === '.') return [['.']];
  if (ENDING.test(subpath)) return [[subpath], [partial(subpath)]];
  const named = (ending: string): string[] => [`${subpath}${ending}`, `${partial(subpath)}${ending}`];
  return [[subpath], [...named('.sass'), ...named('.scss')], named('.css')];
}

function packageAsk(load: Load): StylePackageAsk {
  return {
    conditions: ['sass', 'style', 'default'],
    // The build tools add these to Sass's own, each by its mode.
    disputedConditions: ['import', 'require', 'module', 'webpack', 'production', 'development'],
    spellings,
    fields: ['sass', 'style', 'main'],
    endings: VITE_ENDINGS,
    index: 'index',
    lookup: (place) => {
      const found = at(load, place, false);
      return found === undefined || 'file' in found ? found : found.miss === 'outside' ? undefined : { miss: found.miss };
    },
  };
}

/** The package of the repository a name leads into. undefined: none has that name. */
function packaged(name: string, load: Load): StyleAnswer {
  if (/^(?:[./]|~\/)/.test(name)) return undefined;
  const found = resolveStylePackage(name, load.use.fromFile, packageAsk(load), load.deps.files, load.deps.packages);
  return found === undefined ? undefined : answerOf(found);
}

/** What the load paths hold, each configuration by its own list. A list that cannot be read finds nothing. */
function onLoadPaths(name: string, load: Load): StyleAnswer {
  const files = new Set<string>();
  for (const list of load.settings.loadPaths) {
    if (list === 'unknown') continue;
    for (const folder of list) {
      const place = placeOf(folder, name);
      const found = place === undefined ? undefined : at(load, place, endsAsFolder(name));
      if (found === undefined) continue;
      if ('file' in found) files.add(found.file);
      else if (typeof found.miss === 'string') return UNFOLLOWED;
      else for (const file of found.miss.split) files.add(file);
      break;
    }
  }
  if (files.size > 1) return { miss: { split: [...files].sort() } };
  for (const file of files) return { file };
  return undefined;
}

const declared = (name: string, load: Load): boolean => !COMPILERS.has(name) && load.deps.packages.declaresDependency?.(name, load.use.fromFile) === true;

/**
 * An address beside the file that loads, then by an alias of the build tool, in a package of the repository and on the load paths. `aliases`: false for what an alias has handed on.
 */
function search(written: string, load: Load, aliases: boolean): StyleAnswer {
  const { use, settings } = load;
  const folderOnly = endsAsFolder(written);
  const beside = placeOf(path.posix.dirname(use.fromFile), written);
  if (beside === undefined) return OUTSIDE;
  const found = at(load, beside, folderOnly);
  if (found !== undefined) return found;

  const tilde = /^~(?!\/)/.test(written);
  const name = tilde ? written.slice(1) : written;
  // webpack takes the `~` off before it asks an alias.
  const alias = settings.alias(written) ?? (tilde ? settings.alias(name) : undefined);
  if (aliases && settings.bundler !== undefined && alias !== undefined) {
    if (alias.kind === 'path') return at(load, alias.path, folderOnly) ?? UNFOLLOWED;
    if (alias.kind === 'request') return search(alias.request, load, false);
  }

  const inPackage = packaged(name, load);
  if (inPackage !== undefined) return inPackage;
  const first = /^(?:[./]|~\/)/.test(name) ? undefined : splitPackageSpecifier(name)?.[0];
  const loaded = tilde ? undefined : onLoadPaths(written, load);
  // Vite and webpack take a dependency that has the file before any load path, and what it holds is not seen.
  if (loaded !== undefined) return first !== undefined && declared(first, load) ? UNFOLLOWED : loaded;
  // An alias, or a `paths` of a tsconfig, may take the name where nothing was found.
  if (alias !== undefined) return UNFOLLOWED;
  return tilde || (first !== undefined && declared(first, load)) ? OUTSIDE : UNFOLLOWED;
}

/** `/a`: the folder of the build tool's configuration, and without one the root of the disk. */
function fromRoot(written: string, load: Load): StyleAnswer {
  const { settings } = load;
  const alias = settings.bundler === undefined ? undefined : settings.alias(written);
  if (alias?.kind === 'path') return at(load, alias.path, endsAsFolder(written)) ?? UNFOLLOWED;
  if (alias?.kind === 'request') return search(alias.request, load, false);
  if (settings.bundler === undefined) return OUTSIDE;
  if (settings.bundler.movesRoot || written.startsWith('//')) return UNFOLLOWED;
  const place = placeOf(settings.bundler.dir, `.${written}`);
  return (place === undefined ? undefined : at(load, place, endsAsFolder(written))) ?? UNFOLLOWED;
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
  if (url) return packaged(written, load) ?? OUTSIDE;
  return written.startsWith('/') ? fromRoot(written, load) : search(written, load, true);
}
