import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, splitPackageSpecifier, type TsResolveDeps } from './typescript-resolve.mjs';
import { matchedTarget, resolveStylePackage, stylesheetOfFolder, targetFile, type StyleFound, type StylePackageAsk } from './style-package.mjs';
import type { StyleProject, StyleSettings, StyleTool } from './style-project.mjs';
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

/** What one kind of address takes at a place of the repository. A stylesheet is found without its ending and by its folder, a file of any other kind by its exact name alone. */
export interface CssLookup {
  /** The file at a repository path. `folder`: the address ends as one, `a/`. `bundlers`: only Vite and webpack read an address this way, so no other tool has a say. undefined: nothing is there. */
  at(place: string, folder: boolean, bundlers: boolean): StyleAnswer;
  /** What is asked of a package. */
  package: StylePackageAsk;
  /** Whether a bare name that nothing in the repository holds is taken for a package, declared or not. */
  bareIsPackage: boolean;
}

/** What one address is resolved against. */
interface Asked {
  use: StyleUse;
  deps: StyleResolveDeps;
  settings: StyleSettings;
  lookup: CssLookup;
  /** Whether an address counts from the folder of the sheet. false: a tool may count it from the sheet that loads this one, which nobody here knows. */
  own: boolean;
}

const answerOf = (found: StyleFound): StyleAnswer => ('file' in found ? found : found.miss === 'nothing' ? undefined : { miss: found.miss });

/** The fields of a folder's `package.json` that the tools read, in their order: Vite, webpack and postcss-import, then esbuild, then Tailwind. */
const FIELD_ORDERS = [['style', 'main'], ['main'], ['style']];

/** How a stylesheet is looked up: the file, the file with `.css`, the folder. */
export function stylesheetLookup(files: FileSource, packages: TsResolveDeps): CssLookup {
  const ask: StylePackageAsk = {
    conditions: ['style', 'default'],
    // Vite alone takes these too.
    disputedConditions: ['import', 'production', 'development'],
    spellings: (subpath) => [[subpath]],
    fields: ['style', 'main'],
    endings: STYLESHEETS,
    adds: '.css',
    disputedField: 'css',
    index: 'index.css',
    lookup: (place) => {
      const answer = at(place, false, false);
      return answer === undefined || 'file' in answer ? answer : answer.miss === 'outside' ? undefined : { miss: answer.miss };
    },
  };
  function at(place: string, folder: boolean, bundlers: boolean): StyleAnswer {
    const file = folder || place === '' ? undefined : [place, `${place}.css`].find((candidate) => files.isFile(candidate));
    if (file !== undefined) return { file };
    if (!files.isDirectory(place)) return undefined;
    const manifest = packages.packageAt?.(place)?.manifest as Record<string, unknown> | undefined;
    if (manifest === undefined) {
      const index = joinRel(place, 'index.css');
      return files.isFile(index) ? { file: index } : undefined;
    }
    return answerOf(stylesheetOfFolder(manifest, place, bundlers ? [ask.fields] : FIELD_ORDERS, ask, files));
  }
  return { at, package: ask, bareIsPackage: true };
}

/** How an image, a font or any other file is looked up: under its exact name, a folder never. */
export function fileLookup(files: FileSource): CssLookup {
  const there = (place: string): { file: string } | undefined => (files.isFile(place) ? { file: place } : undefined);
  return {
    at: (place, folder) => (folder ? undefined : there(place)),
    package: { conditions: ['style', 'default'], spellings: (subpath) => [[subpath]], fields: [], endings: [''], lookup: there },
    bareIsPackage: false,
  };
}

/** One answer from every reading that finds something: the file they agree on, or all their files. A reading that leaves the repository, or finds a file Runes cannot see, may lead anywhere. */
export function agreed(readings: StyleAnswer[]): StyleAnswer {
  const found = readings.filter((reading) => reading !== undefined);
  if (found.length > 0 && found.every((reading) => 'miss' in reading && reading.miss === 'outside')) return OUTSIDE;
  const files = new Set<string>();
  for (const reading of found) {
    if ('file' in reading) files.add(reading.file);
    else if (typeof reading.miss === 'string') return UNFOLLOWED;
    else for (const file of reading.miss.split) files.add(file);
  }
  if (files.size > 1) return { miss: { split: [...files].sort() } };
  for (const file of files) return { file };
  return undefined;
}

const isOutside = (answer: StyleAnswer): boolean => answer !== undefined && 'miss' in answer && answer.miss === 'outside';

const endsAsFolder = (name: string): boolean => /(?:^|\/)\.{0,2}$/.test(name);

/** The file at an address under a folder of the repository. */
function under(base: string, rest: string, bundlers: boolean, { lookup }: Asked): StyleAnswer {
  const place = joinUnder(base, rest)?.replace(/\/$/, '');
  return place === undefined ? undefined : lookup.at(place, endsAsFolder(rest), bundlers);
}

/** Whether the address stands in an `@import` or in `@reference`. */
const isImport = ({ use }: Asked): boolean => use.callForm === 'style-import' || use.callForm === 'style-import-css';

/** Whether the address stands in `composes`, `@value` or another `from`. Vite and css-loader ask an alias for the address as written before all else there, and never `public/`. */
const isComposed = ({ use }: Asked): boolean => use.callForm === 'style-from';

const folderOf = ({ use }: Asked): string => path.posix.dirname(use.fromFile).replace(/^\.$/, '');

/** What stands beside the sheet. Where the address may count from another sheet, a file here says that one may stand there too. */
function beside(name: string, bundlers: boolean, asked: Asked): StyleAnswer {
  const found = under(folderOf(asked), name, bundlers, asked);
  return found === undefined || asked.own ? found : UNFOLLOWED;
}

/** What a package of the repository gives. `outside`: the repository holds no package of that name. */
function packaged(specifier: string, { use, deps, lookup }: Asked): StyleAnswer {
  const found = resolveStylePackage(specifier, use.fromFile, lookup.package, deps.files, deps.packages);
  return found === undefined ? OUTSIDE : answerOf(found);
}

/** What an alias makes of an address; with `tool`, one of that tool's own. `taken`: one takes it, whether or not a file is there. One that cannot be read says nothing, and stops nothing. */
function aliased(name: string, asked: Asked, tool?: StyleTool): { taken: boolean; answer: StyleAnswer } {
  const alias = asked.settings.alias(name, tool);
  if (alias === undefined || alias.kind === 'unknown') return { taken: false, answer: undefined };
  if (alias.kind === 'path') return { taken: true, answer: asked.lookup.at(alias.path, endsAsFolder(name), asked.settings.bundler !== undefined) };
  // Another request is read as if it had been written: beside the sheet, then among the packages.
  return { taken: true, answer: beside(alias.request, true, asked) ?? packaged(alias.request, asked) };
}

/** A relative or a bare address: beside the sheet, then an alias, then a package. */
function besideOrNamed(name: string, asked: Asked): StyleAnswer {
  const { use, deps, settings, lookup } = asked;
  const bare = !/^\.{1,2}(?:\/|$)/.test(name);
  if (!bare && !asked.own) return UNFOLLOWED;
  const joined = path.posix.join(folderOf(asked), name);
  if (joined === '..' || joined.startsWith('../')) return OUTSIDE;
  const first = bare ? splitPackageSpecifier(name)?.[0] : undefined;
  // Tailwind takes an `@import` of a bare name from the packages, and `tailwindcss` is always one.
  const mayBePackage = isImport(asked) ? first : undefined;
  const alias = bare || settings.bundler !== undefined ? aliased(name, asked) : { taken: false, answer: undefined };

  const here = mayBePackage === 'tailwindcss' ? undefined : beside(name, false, asked);
  if (here !== undefined) {
    if (!('file' in here)) return here;
    // Every tool asks an alias for the address as written before the folder of the sheet, webpack for a bare `@import` alone after it. An alias that leads to no file ends the search of a tool, but css-loader reads a bare name after `from` in the folder too.
    const readings = [
      byTool(asked, {
        vite: () => {
          const own = aliased(name, asked, 'vite');
          return own.taken ? own.answer : here;
        },
        webpack: () => {
          const own = aliased(name, asked, 'webpack');
          if (!own.taken || (bare && isImport(asked))) return here;
          return own.answer ?? (bare && isComposed(asked) ? here : undefined);
        },
        neither: () => agreed([here, alias.answer]),
      }),
    ];
    if (mayBePackage !== undefined) {
      const found = packaged(name, asked);
      if (!isOutside(found)) readings.push(found);
      else if (deps.packages.declaresDependency?.(mayBePackage, use.fromFile) === true) return UNFOLLOWED;
    }
    return agreed(readings);
  }

  if (!bare) return alias.answer;
  if (alias.taken && settings.bundler !== undefined) return alias.answer;
  const found = packaged(name, asked);
  // The `paths` of a tsconfig: some tools ask them first, and the others know the package alone.
  if (alias.taken) return agreed([alias.answer, isOutside(found) ? undefined : found]);
  return isOutside(found) ? named(name, [name], asked) : found;
}

/** Why a bare name that nothing in the repository holds is not followed. `asWritten`: the spellings an alias that cannot be read may take. */
function named(name: string, asWritten: string[], { use, deps, settings, lookup, own }: Asked): StyleAnswer {
  if (settings.postcssPaths || asWritten.some((spelling) => settings.alias(spelling) !== undefined)) return UNFOLLOWED;
  // Beside the sheet that loads this one there may be such a file.
  if (lookup.bareIsPackage && own) return !name.includes('/') && name.endsWith('.css') ? UNFOLLOWED : OUTSIDE;
  const first = splitPackageSpecifier(name)?.[0];
  return first !== undefined && deps.packages.declaresDependency?.(first, use.fromFile) === true ? OUTSIDE : UNFOLLOWED;
}

/** The file at an address from the root of the site: the folder of the build tool's configuration, or else of the package. */
function atRoot(rest: string, asked: Asked): StyleAnswer {
  const base = asked.settings.bundler?.dir ?? asked.deps.packages.nearestPackage(asked.use.fromFile)?.dir;
  return base === undefined || rest === '' ? undefined : under(base, rest, true, asked);
}

/** What each tool of the folder makes of an address that only build tools read, put together. */
function byTool({ settings }: Asked, readings: { vite: () => StyleAnswer; webpack: () => StyleAnswer; neither: () => StyleAnswer }): StyleAnswer {
  return settings.bundler === undefined ? readings.neither() : agreed(settings.bundler.tools.map((tool) => readings[tool]()));
}

/** `/a`. Vite asks `public/`, an alias and its root, in that order. webpack asks its root and then an alias for an `@import`, and the alias first for anything else. */
function fromRoot(name: string, asked: Asked): StyleAnswer {
  const { use, deps, settings } = asked;
  if (settings.bundler?.movesRoot === true) return UNFOLLOWED;
  const own = atRoot(name.slice(1), asked);
  const base = settings.bundler?.dir ?? deps.packages.nearestPackage(use.fromFile)?.dir;
  const place = isComposed(asked) || base === undefined ? undefined : joinUnder(joinRel(base, 'public'), name.slice(1));
  const served = place !== undefined && deps.files.isFile(place) ? { file: place } : undefined;
  return byTool(asked, {
    vite: () => {
      const taken = aliased(name, asked, 'vite');
      return served ?? (taken.taken ? taken.answer : own);
    },
    webpack: () => {
      const { answer } = aliased(name, asked, 'webpack');
      return isImport(asked) ? (own ?? answer) : (answer ?? own);
    },
    // Whether the project is Vite's, which alone serves `public/`, nobody says.
    neither: () => (served !== undefined && own === undefined ? UNFOLLOWED : agreed([own, served, aliased(name, asked).answer])),
  });
}

/** `~/a`: webpack and Parcel read it as `/a`. To Vite it means what an alias makes of it, and nothing without one. */
function fromHome(name: string, asked: Asked): StyleAnswer {
  const own = atRoot(name.slice(2), asked);
  return byTool(asked, {
    vite: () => aliased(name, asked, 'vite').answer,
    webpack: () => {
      const { answer } = aliased(name, asked, 'webpack');
      return (isComposed(asked) ? answer : undefined) ?? own ?? aliased(name.slice(1), asked, 'webpack').answer ?? answer;
    },
    neither: () => agreed([own, aliased(name, asked).answer]),
  });
}

/** `~a`: webpack takes the `~` off and asks an alias, the folder of the sheet and the packages, then an alias for the address as written. To Vite it means what an alias makes of it. */
function tilde(name: string, asked: Asked): StyleAnswer {
  const rest = name.slice(1);
  const written = aliased(name, asked);
  const stripped = aliased(rest, asked);
  const own = (): StyleAnswer => beside(rest, true, asked) ?? packaged(rest, asked);
  const webpack = (): StyleAnswer => {
    const whole = aliased(name, asked, 'webpack').answer;
    if (isComposed(asked) && whole !== undefined) return whole;
    const bare = aliased(rest, asked, 'webpack');
    const found = bare.taken ? bare.answer : own();
    return found === undefined || isOutside(found) ? (whole ?? found) : found;
  };
  const answer = byTool(asked, {
    // Without an alias for it, a project of Vite's that writes `~` has another tool that reads it.
    vite: () => {
      const taken = aliased(name, asked, 'vite');
      return taken.taken ? taken.answer : webpack();
    },
    webpack,
    neither: () => {
      const found = own();
      const aliases = agreed([written.answer, stripped.answer]);
      return aliases !== undefined && isOutside(found) ? aliases : agreed([aliases, found]);
    },
  });
  return isOutside(answer) && !written.taken && !stripped.taken ? named(rest, [name, rest], asked) : answer;
}

/** `#a`, by an alias and then by the `imports` of the nearest package. */
function importsMap(name: string, asked: Asked): StyleAnswer {
  const alias = aliased(name, asked);
  if (alias.taken) return alias.answer;
  if (!asked.own) return UNFOLLOWED;
  const pkg = asked.deps.packages.nearestPackage(asked.use.fromFile);
  const match = pkg === undefined ? undefined : matchSubpathKey(pkg.manifest.imports, name);
  if (pkg === undefined || match === undefined) return undefined;
  const { lookup, deps, use } = asked;
  return answerOf(
    matchedTarget(match, lookup.package, (target) =>
      target.startsWith('./') ? targetFile(target, pkg.dir, lookup.package, deps.files) : (resolveStylePackage(target, use.fromFile, lookup.package, deps.files, deps.packages) ?? { miss: 'nothing' }),
    ),
  );
}

/** The file an address names, looked up as `lookup` says: the steps a stylesheet and an asset address share. */
export function resolveCssAddress(use: StyleUse, deps: StyleResolveDeps, lookup: CssLookup): StyleAnswer {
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
  if (read === undefined || read === '' || read.includes('*')) return UNFOLLOWED;
  const name = hash + read;
  // No tool moves an address with `~` back to a partial.
  const own = deps.project.readFromOwnFolder(name.startsWith('~') ? { ...use, callForm: 'url-string' } : use);
  const asked: Asked = { use, deps, settings: deps.project.settingsFor(use.fromFile), lookup, own };
  const search = npm ? packaged : hash !== '' ? importsMap : name.startsWith('~/') ? fromHome : name.startsWith('~') ? tilde : name.startsWith('/') ? fromRoot : besideOrNamed;
  return search(name, asked) ?? UNFOLLOWED;
}

/** The file a stylesheet address names (`style-import`, `style-import-css`, `style-from`). */
export function resolveCssPath(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  return resolveCssAddress(use, deps, stylesheetLookup(deps.files, deps.packages));
}
