import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, splitPackageSpecifier, type TsResolveDeps } from './typescript-resolve.mjs';
import { pickStyleTarget, resolveStylePackage, type StyleFound, type StylePackageAsk } from './style-package.mjs';
import type { StyleProject, StyleSettings } from './style-project.mjs';
import type { AliasAnswer } from './bundler-alias.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** What every resolver of a stylesheet address is given. */
export interface StyleResolveDeps {
  /** The files an address may name, each under its exact case. A file the caller excludes is not among them, so nobody asks about it again. */
  files: FileSource;
  packages: TsResolveDeps;
  project: StyleProject;
}

const UNFOLLOWED = { miss: 'unfollowed' } as const;
const OUTSIDE = { miss: 'outside' } as const;

/** The name of the file in an address: without its query and fragment, its percent-encoding read. undefined: the encoding is no text, or hides a separator of folders. */
function fileName(address: string): string | undefined {
  const written = address.split(/[?#]/, 1)[0]!;
  let hidden = false;
  try {
    const name = written.replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
      const read = decodeURIComponent(run);
      hidden ||= /[/\\\0]/.test(read);
      return read;
    });
    return hidden ? undefined : name;
  } catch {
    return undefined;
  }
}

/** The endings of the files a `style` or `main` field may name as a stylesheet. */
const STYLESHEETS = ['.css', '.scss', '.sass', '.less', '.styl', '.pcss', '.postcss', '.sss'];
const CONDITIONS = ['style', 'default'];

/** What one address is resolved against. */
interface Asked {
  use: StyleUse;
  deps: StyleResolveDeps;
  settings: StyleSettings;
}

function cssAsk(files: FileSource): StylePackageAsk {
  return {
    conditions: CONDITIONS,
    spellings: (subpath) => [[subpath]],
    fields: ['style', 'main'],
    endings: STYLESHEETS,
    disputedField: 'css',
    index: 'index.css',
    lookup: (place) => {
      const file = [place, `${place}.css`, joinRel(place, 'index.css')].find((candidate) => files.isFile(candidate));
      return file === undefined ? undefined : { file };
    },
  };
}

const packageOf = (specifier: string, { use, deps }: Asked): StyleFound | undefined => resolveStylePackage(specifier, use.fromFile, cssAsk(deps.files), deps.files, deps.packages);

type Taken = Exclude<AliasAnswer, { kind: 'unknown' }>;

/** An alias that says where an address leads. One that cannot be read says nothing, and stops nothing. */
function taken(specifier: string, { settings }: Asked): Taken | undefined {
  const answer = settings.alias(specifier);
  return answer === undefined || answer.kind === 'unknown' ? undefined : answer;
}

function followed(alias: Taken, asked: Asked): StyleFound | { miss: 'outside' } {
  if (alias.kind === 'path') return asked.deps.files.isFile(alias.path) ? { file: alias.path } : UNFOLLOWED;
  return packageOf(alias.request, asked) ?? OUTSIDE;
}

/** The answer when a second reading of the address may lead elsewhere than `file`. */
function against(file: string, other: StyleFound | { miss: 'outside' }): StyleAnswer {
  if ('file' in other) return other.file === file ? { file } : { miss: { split: [file, other.file].sort() } };
  if (other.miss === 'outside' || other.miss === 'unfollowed') return UNFOLLOWED;
  return { miss: { split: [...new Set([file, ...other.miss.split])].sort() } };
}

/** The stylesheet of a folder beside the sheet. */
function folder(dir: string, { deps }: Asked): StyleAnswer {
  if (!deps.files.isDirectory(dir)) return undefined;
  const index = joinRel(dir, 'index.css');
  const manifest = deps.packages.packageAt?.(dir)?.manifest as Record<string, unknown> | undefined;
  const named = (field: string): string | undefined => {
    const value = manifest?.[field];
    return typeof value === 'string' && STYLESHEETS.some((ending) => value.endsWith(ending)) ? joinUnder(dir, value) : undefined;
  };
  if (deps.files.isFile(index)) {
    const others = [named('style'), named('main')].filter((file): file is string => file !== undefined && file !== index);
    if (others.length === 0) return { file: index };
    return others.every((file) => deps.files.isFile(file)) ? { miss: { split: [...new Set([index, ...others])].sort() } } : UNFOLLOWED;
  }
  const style = named('style');
  if (style === undefined) return undefined;
  return deps.files.isFile(style) ? { file: style } : UNFOLLOWED;
}

/** A relative or a bare address: beside the sheet, then an alias, then a package. */
function besideOrNamed(name: string, asked: Asked): StyleAnswer {
  const { use, deps, settings } = asked;
  const joined = path.posix.join(path.posix.dirname(use.fromFile), name).replace(/\/$/, '');
  if (joined === '..' || joined.startsWith('../')) return OUTSIDE;
  const bare = !/^\.{1,2}(?:\/|$)/.test(name);
  const first = bare ? splitPackageSpecifier(name)?.[0] : undefined;
  // Tailwind takes an `@import` of a bare name from the packages, and `tailwindcss` is always one.
  const mayBePackage = use.callForm === 'style-import' ? first : undefined;

  if (mayBePackage !== 'tailwindcss') {
    const place = joined === '.' ? '' : joined;
    // A name that ends as a folder names no file beside the sheet.
    const file = /(?:^|\/)\.{0,2}$/.test(name) ? undefined : [place, `${place}.css`].find((candidate) => deps.files.isFile(candidate));
    const beside = file !== undefined ? { file } : folder(place, asked);
    if (beside !== undefined) {
      if (!bare || !('file' in beside)) return beside;
      if (mayBePackage !== undefined) {
        const found = packageOf(name, asked);
        if (found !== undefined) return against(beside.file, found);
        if (deps.packages.declaresDependency?.(mayBePackage, use.fromFile) === true) return UNFOLLOWED;
      }
      const alias = taken(name, asked);
      if (alias === undefined) return beside;
      const elsewhere = followed(alias, asked);
      // An alias to a place of the repository that holds no file leads to no other file.
      return alias.kind === 'path' && !('file' in elsewhere) ? beside : against(beside.file, elsewhere);
    }
  }

  if (!bare) return UNFOLLOWED;
  const alias = taken(name, asked);
  if (alias !== undefined) return followed(alias, asked);
  const found = packageOf(name, asked);
  if (found !== undefined) return found;
  if (settings.alias(name) !== undefined || settings.postcssPaths) return UNFOLLOWED;
  return !name.includes('/') && name.endsWith('.css') ? UNFOLLOWED : OUTSIDE;
}

/** `/a` from the folder of the build tool's configuration, or else of the package, and from its `public/`. undefined: neither holds the file. */
function fromSiteRoot(rest: string, { use, deps, settings }: Asked): StyleAnswer {
  if (settings.bundler?.movesRoot === true) return UNFOLLOWED;
  const base = settings.bundler?.dir ?? deps.packages.nearestPackage(use.fromFile)?.dir;
  if (base === undefined) return UNFOLLOWED;
  const file = joinUnder(base, rest);
  const served = joinUnder(joinRel(base, 'public'), rest);
  if (file === undefined || served === undefined) return UNFOLLOWED;
  const there = deps.files.isFile(file);
  if (!deps.files.isFile(served)) return there ? { file } : undefined;
  if (there) return { miss: { split: [file, served].sort() } };
  // Only Vite serves `public/` to a stylesheet.
  return settings.bundler?.tools.join() === 'vite' ? { file: served } : UNFOLLOWED;
}

/** `#a`, by the `imports` of the nearest package. */
function importsMap(name: string, { use, deps }: Asked): StyleAnswer {
  const pkg = deps.packages.nearestPackage(use.fromFile);
  const match = pkg === undefined ? undefined : matchSubpathKey(pkg.manifest.imports, name);
  if (pkg === undefined || match === undefined) return UNFOLLOWED;
  let target = pickStyleTarget(match.value, CONDITIONS);
  if (match.captured !== undefined) target = target?.split('*').join(match.captured);
  if (target === undefined) return UNFOLLOWED;
  if (target.startsWith('./')) {
    const file = joinUnder(pkg.dir, target);
    return file !== undefined && deps.files.isFile(file) ? { file } : UNFOLLOWED;
  }
  const found = packageOf(target, { use, deps, settings: deps.project.settingsFor(use.fromFile) });
  return found ?? UNFOLLOWED;
}

/** `~a`, webpack's way of naming a package. */
function tilde(name: string, asked: Asked): StyleAnswer {
  const alias = taken(name, asked);
  if (alias !== undefined) return followed(alias, asked);
  const rest = name.slice(1);
  const found = packageOf(rest, asked);
  // webpack takes the `~` off before it asks its aliases.
  const stripped = taken(rest, asked);
  if (stripped !== undefined) return found !== undefined && 'file' in found ? against(found.file, followed(stripped, asked)) : UNFOLLOWED;
  if (found !== undefined) return found;
  return asked.settings.alias(name) !== undefined || asked.settings.postcssPaths ? UNFOLLOWED : OUTSIDE;
}

/** The file a stylesheet address names (`style-import`, `style-from`). */
export function resolveCssPath(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  const address = use.specifier;
  if (address.startsWith('//')) return OUTSIDE;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(address);
  const npm = scheme?.[1]!.toLowerCase() === 'npm';
  if (scheme !== null && !npm) return /^\.{1,2}\//.test(address.slice(scheme[0].length)) ? UNFOLLOWED : OUTSIDE;
  // A browser and webpack take off a space around the address, postcss-import and esbuild do not.
  if (/^\s|\s$/.test(address)) return UNFOLLOWED;
  // A browser reads `\` as `/`, the tools do not.
  if (address.includes('\\')) return UNFOLLOWED;

  // A `#` at the start is part of the name, and any later one ends it.
  const hash = address.startsWith('#') ? '#' : '';
  const read = fileName(npm ? address.slice(scheme![0].length) : address.slice(hash.length));
  if (read === undefined || read === '' || read.includes('*') || !deps.project.readFromOwnFolder(use)) return UNFOLLOWED;
  const name = hash + read;
  const asked: Asked = { use, deps, settings: deps.project.settingsFor(use.fromFile) };

  if (npm) return packageOf(name, asked) ?? OUTSIDE;
  if (hash !== '') {
    const alias = taken(name, asked);
    return alias === undefined ? importsMap(name, asked) : followed(alias, asked);
  }
  if (name.startsWith('~/')) {
    const alias = taken(name, asked);
    return alias === undefined ? (fromSiteRoot(name.slice(2), asked) ?? UNFOLLOWED) : followed(alias, asked);
  }
  if (name.startsWith('~')) return tilde(name, asked);
  if (name.startsWith('/')) {
    const served = fromSiteRoot(name.slice(1), asked);
    const alias = taken(name, asked);
    if (alias === undefined) return served ?? UNFOLLOWED;
    if (served === undefined) return followed(alias, asked);
    // Which of the two a tool asks first is not the same for all of them.
    return 'file' in served ? against(served.file, followed(alias, asked)) : served;
  }
  return besideOrNamed(name, asked);
}
