import path from 'node:path';
import { isBuiltin } from 'node:module';
import type { FileSource } from '../file-view.mjs';
import { failureOffset, lineColumnAt, reportUnreadable, PACKAGE_ENTRY_MISSING, type DiagnosticSink, type Failure } from '../diagnostics.mjs';
import { satisfiesRange } from './semver-range.mjs';
import { typeScriptSatisfies } from './typescript-version-range.mjs';
import { BUNDLER_CONFIG_FILES, makeAliasTable, readBundlerAliases, type AliasAnswer, type AliasEntry, type AliasTable } from './bundler-alias.mjs';

/** How a specifier was written when its form decides the condition: `require('x')` and `import x = require('x')` read the `require` condition, a dynamic `import('x')` the `import` condition, whatever the format of the file that holds them. A type-only import or an import type whose `resolution-mode` attribute names `require` reads as a `require` does; one that names `import` is `'esm'`, the `import` condition wherever it stands, which a dynamic `import()` is not (the compiler may emit that as a `require`). */
export type TsCallForm = 'require' | 'import' | 'esm' | 'new-url';

/**
 * Resolve a TS/JS module specifier to a repo-relative POSIX source file, or undefined.
 *
 * `existsAny(repoRelPosix)` reports whether a candidate FILE exists in the resolution universe (disk at check time; a fixed known-set in unit tests). `deps`, when given, answers the project-configuration questions a non-relative specifier needs (tsconfig, package.json); without it only relative specifiers resolve. A file `deps.isExcluded` names acts as though it does not exist, both as a candidate and as a configuration file, so ignored build output or a generated config on disk cannot change the answer. PURE except through `existsAny` and `deps`.
 *
 * Zero false positives outrank recall: every branch below either names the file the
 * TypeScript compiler (or the bundler convention it documents) would pick, or returns
 * undefined. Resolution rules, in order:
 *
 *   0. A `?query` suffix (`./icon.svg?raw`, `./w.js?worker`) is a bundler loader hint,
 *      not part of the path — it is stripped.
 *   1. Relative ('./', '../') → joined onto the importing file's directory, and under its
 *      tsconfig `rootDirs` onto the same place of each of the others.
 *   2. Root-absolute ('/src/x') → the bundler convention (Vite, Next.js public imports):
 *      joined onto the importing file's PACKAGE root (the nearest ancestor holding a
 *      package.json). No package root → undefined. Never joined onto the importer's own
 *      directory, which names a file the import does not mean.
 *   3. Package-internal ('#x') → the nearest package.json `imports` map (exact key, then
 *      the longest `*` pattern; the target chosen by the conditions, as for `exports`); a
 *      relative target names the file inside that package as written (as an `exports` target
 *      does: no extension added, no directory index), a bare target resolves as step 4 would.
 *   4. Bare ('@/x', 'src/x', '@acme/b', '@acme/b/sub'):
 *      a. tsconfig `paths` of the nearest tsconfig.json (jsconfig.json for JS and for a Vue or Svelte component), with its `extends` chain; when that config is solution-style (`references`, and its own `files`/`include`/`exclude` do not hold the file), the referenced config that holds it (the first in the order of `references` when several do). The exact key, else the longest-prefix `*` pattern; each substitution is probed like a relative path. Exactly one substitution naming a file → that file. Two or more naming DIFFERENT files → undefined (ambiguous). A matched pattern with no hit falls through to (c), as the compiler does.
 *      b. tsconfig `baseUrl` (only when no `paths` pattern matched): joined onto baseUrl.
 *      b'. A bundler alias (see {@link TsResolveDeps.bundlerAlias}), applied before packages as the bundler applies it: a key that maps the specifier to a path of the repository binds the file that path names or nothing; one that hands on another bare request resolves that request by (c).
 *      c. An in-repo package bound to the specifier's package name: the importer's own package when its nearest package.json has that `name` and `exports` (self-reference); else the one the importer's own package.json (the nearest that names a package, declares dependencies or declares a workspace; a `{"type": ...}` marker is passed over) declares under that name with a local spec (`file:`, `link:`, `portal:`, a `workspace:` path or a bare `./x` or `../x`, joined onto that package's directory; a `workspace:<name>@<range>` alias names a member); else, inside a declared workspace (the nearest ancestor whose pnpm-workspace.yaml lists `packages`, or whose package.json has `workspaces`), the workspace member with that `name` (the root and the directories its globs match; a fixture outside them is never linked under its name), and while the declaring directory is itself a member of an enclosing workspace, that one's members too (a member the importer's package declares by a version range or a tag binds only where the workspace's package manager, read from the root's `packageManager` or its lockfile, links it instead of installing from the registry; an unknown manager links it, as before); with no workspace declared above the importer, any in-repo package.json with that `name`. Then `exports` (exact subpath, else longest `*` pattern; the target chosen by the conditions, see {@link exportConditions}), else for the root `types`/`typings`, `module`, `main` and `index.*`, for a subpath the path inside the package. An `exports` target or an entry field that names no file is mapped back to the source it is compiled from, through the package's tsconfig (`outDir` to `rootDir`, see `sourceOfOutput` in {@link makeTsResolveDeps}); one that maps to nothing binds nothing and is reported. Two candidates with the same name → undefined.
 *      Anything else is an external package or a Node built-in → undefined.
 *   A candidate path is probed as: an explicit JS-family extension (.js/.jsx/.mjs/.cjs)
 *   first tries the TS source it compiles from (NodeNext) then itself; an explicit
 *   TS extension is used as-is; any other explicit extension (.json, .css, .svg, .vue,
 *   .wasm) is probed literally; then each source extension is appended; then, for a
 *   directory holding a package.json, its `types`/`typings`/`module`/`main` entry; then
 *   the directory index (`index.ts|tsx|js|jsx|mjs|cjs`).
 *   For `require()` in a JavaScript file, the file as it is named comes first and `.json`
 *   follows `.js`, for the file and the index, as Node tries it. Under the importing file's `moduleSuffixes`
 *   each candidate stands for the file of the first suffix that names one.
 */
export function resolveTsPath(
  specifier: string,
  fromFile: string,
  existsAny: (repoRelPosix: string) => boolean,
  deps?: TsResolveDeps,
  callForm?: TsCallForm,
): string | undefined {
  const spec = stripQuery(specifier);
  if (spec === '') return undefined;
  const from = toPosix(fromFile);
  if (DRIVE.test(spec)) return undefined;
  // A file the caller excludes (git-ignored build output, a generated file) acts as though it does not exist, for every probe below: the answer is the one a clean checkout gives.
  const excluded = deps?.isExcluded;
  const exists = excluded === undefined ? existsAny : (p: string): boolean => existsAny(p) && !excluded(p);
  if (callForm === 'new-url') {
    const named = addressedPath(specifier, from);
    return named !== undefined && !named.folder && exists(named.path) ? named.path : undefined;
  }
  const nodeRequire = callForm === 'require' && /\.(?:[cm]?js|jsx)$/i.test(from);
  // A bundler's conventions read no tsconfig; everything TypeScript resolves reads the importing file's.
  const plain = lookupOf(exists, undefined, nodeRequire);
  const typed = (config: TsPathConfig | 'unknown' | undefined): Lookup => lookupOf(exists, config === 'unknown' ? undefined : config?.moduleSuffixes, nodeRequire);

  if (spec.startsWith('.')) {
    const config = deps?.quietTsconfigFor === undefined ? deps?.tsconfigFor(from) : deps.quietTsconfigFor(from);
    return probeRelative(path.posix.normalize(path.posix.join(path.posix.dirname(from), spec)), config === 'unknown' ? undefined : config?.rootDirs, typed(config), deps);
  }
  if (spec.startsWith('/')) {
    const pkg = deps?.nearestPackage(from);
    if (pkg === undefined) return undefined;
    return probe(joinUnder(pkg.dir, spec.slice(1)), plain, deps);
  }
  if (deps === undefined) return undefined;
  if (spec.startsWith('#')) {
    const pkg = deps.nearestPackage(from);
    if (pkg === undefined) return undefined;
    return pickTarget(matchSubpathKey(pkg.manifest.imports, spec), exportConditions(from, deps, callForm), (target) =>
      target.startsWith('./')
        ? probeTarget(joinUnder(pkg.dir, target), typed(deps.tsconfigFor(from)))
        : target.startsWith('#') || target.startsWith('/') || target.startsWith('.')
          ? undefined
          : resolveBare(target, from, typed(deps.tsconfigFor(from)), plain, deps, callForm, false),
    );
  }
  return resolveBare(spec, from, typed(deps.tsconfigFor(from)), plain, deps, callForm, true);
}

/**
 * Why a specifier `resolveTsPath` bound no file came to nothing: `outside` when it names what lies outside the repository (a Node built-in, a package no workspace of the repository holds, which resolution takes from `node_modules`); `unfollowed` when it names a place of the repository (a relative or root-absolute path, a `#` import of the package, a `paths` alias the tsconfig sets, a path under `baseUrl` whose first name the repository holds, a package of the repository, a bundler alias to a path) or may name one (a bare specifier that names no declared dependency and no built-in, under a bundler configuration whose alias for it cannot be read); undefined when the project configuration cannot be read or no `deps` are given. A `#` import whose target is a bare specifier is told by that target.
 */
export function explainTsMiss(specifier: string, fromFile: string, deps?: TsResolveDeps, callForm?: TsCallForm): 'outside' | 'unfollowed' | undefined {
  if (callForm === 'new-url') {
    const named = addressedPath(specifier, toPosix(fromFile));
    // A folder is no use and nothing to follow.
    return named !== undefined && deps?.isDirectory?.(named.path) === true ? undefined : 'unfollowed';
  }
  const spec = stripQuery(specifier);
  if (spec === '') return undefined;
  if (spec.startsWith('.') || spec.startsWith('/') || DRIVE.test(spec)) return 'unfollowed';
  if (deps === undefined) return undefined;
  const from = toPosix(fromFile);
  if (spec.startsWith('#')) {
    const pkg = deps.nearestPackage(from);
    const match = pkg === undefined ? undefined : matchSubpathKey(pkg.manifest.imports, spec);
    const targets = collectTargets(match?.value, match?.captured) ?? [];
    const bare = targets.every((t) => !t.startsWith('.') && !t.startsWith('/') && !t.startsWith('#'));
    return targets.length > 0 && bare && targets.every((t) => explainBare(t, from, deps, false) === 'outside') ? 'outside' : 'unfollowed';
  }
  return explainBare(spec, from, deps, true);
}

function explainBare(spec: string, from: string, deps: TsResolveDeps, aliases: boolean): 'outside' | 'unfollowed' | undefined {
  if (RUNTIME_SCHEME.test(spec)) return 'outside';
  const config = deps.tsconfigFor(from);
  if (config === 'unknown') return undefined;
  const split = splitPackageSpecifier(spec);
  if (split !== undefined && deps.packageNamed(split[0], from) !== undefined) return 'unfollowed';
  // An alias that names more than any specifier (`@/*`, `~lib`) is the project's; a catch-all `*` hands what it does not find to the packages.
  if (config?.paths !== undefined && Object.keys(config.paths.map).some((key) => key !== '*' && matchPattern({ [key]: [] }, spec) !== undefined)) return 'unfollowed';
  if (config?.baseUrl !== undefined) {
    const first = joinUnder(config.baseUrl, spec.split('/')[0]);
    if (first !== undefined && (deps.isDirectory?.(first) === true || fileCandidates(first).some((cand) => deps.isFile?.(cand) === true))) return 'unfollowed';
  }
  const aliased = aliases ? deps.bundlerAlias?.(spec, from) : undefined;
  if (aliased?.kind === 'path') return 'unfollowed';
  if (aliased?.kind === 'request') {
    const target = splitPackageSpecifier(aliased.request);
    return target !== undefined && deps.packageNamed(target[0], from) !== undefined ? 'unfollowed' : 'outside';
  }
  // An alias the reader cannot follow may map the specifier into the repository; a declared dependency or a built-in is taken to be what it names.
  if (aliased?.kind === 'unknown') return isBuiltin(spec) || (split !== undefined && deps.declaresDependency?.(split[0], from) === true) ? 'outside' : 'unfollowed';
  if (SCHEME.test(spec) && deps.declaresModule?.(spec) === true) return 'unfollowed';
  return 'outside';
}

/**
 * What Vite takes for a name that a script of a page imports: an alias, a `#` name or a package of the repository. Vite reads no tsconfig, unless a plugin does, so where `paths` or `baseUrl` name another file, or alone name one, nothing is certain and the answer is `unfollowed`. `find` gives the file Vite takes for a path, or for a folder it enters; `standard` is false when the configuration may name other conditions than Vite's own.
 */
export function resolveViteName(specifier: string, page: string, find: (at: string, folder: boolean) => string | undefined, standard: boolean, deps: TsResolveDeps): { file: string } | { miss: 'outside' | 'unfollowed' } | undefined {
  const spec = stripQuery(specifier);
  const answer = (file: string | undefined): { file: string } | { miss: 'unfollowed' } => (file === undefined ? { miss: 'unfollowed' } : { file });
  const aliased = deps.bundlerAlias?.(spec, page);
  if (aliased?.kind === 'path') return answer(find(aliased.path, spec.endsWith('/')));
  const exported = (pkg: TsPackage, map: unknown, key: string): string | undefined => {
    const target = viteTarget(matchSubpathKey(map, key), standard);
    const at = target?.startsWith('./') ? joinUnder(pkg.dir, target) : undefined;
    if (at === undefined) return undefined;
    const source = find(at, false) ?? deps.sourceOfOutput?.(pkg.dir, at, (file) => deps.isFile?.(file) === true);
    return typeof source === 'string' ? source : undefined;
  };
  if (spec.startsWith('#')) {
    const own = deps.nearestPackage(page);
    const file = own === undefined ? undefined : exported(own, own.manifest.imports, spec);
    if (file !== undefined) return { file };
  } else {
    const split = splitPackageSpecifier(aliased?.kind === 'request' ? aliased.request : spec);
    const pkg = split === undefined ? undefined : deps.packageNamed(split[0], page);
    if (split !== undefined && pkg !== undefined && pkg !== 'ambiguous') {
      const { dir, manifest } = pkg;
      let file: string | undefined;
      if (manifest.exports !== undefined && manifest.exports !== null) file = exported(pkg, normalizeExports(manifest.exports), split[1]);
      else if (split[1] === '.') file = find(dir, true);
      else {
        // An object under `browser` puts files in the place of others.
        const at = isRecord(manifest.browser) ? undefined : joinUnder(dir, split[1]);
        file = at === undefined ? undefined : find(at, split[1].endsWith('/'));
      }
      return answer(file !== undefined && (aliased?.kind === 'request' || agreesWithTsconfig(spec, page, file, deps)) ? file : undefined);
    }
  }
  const miss = explainTsMiss(spec, page, deps);
  return miss === undefined ? undefined : { miss };
}

/** Whether no `paths` and no `baseUrl` of the page's tsconfig gives a name another file than `file`. */
function agreesWithTsconfig(spec: string, page: string, file: string, deps: TsResolveDeps): boolean {
  const config = deps.tsconfigFor(page);
  if (config === 'unknown') return false;
  const lookup = lookupOf((at) => deps.isFile?.(at) === true, undefined, false);
  const named = config?.paths === undefined ? undefined : matchPattern(config.paths.map, spec)?.map((to) => joinConfigPath(config.paths!.base, to));
  const based = config?.baseUrl === undefined ? [] : [joinUnder(config.baseUrl, spec)];
  return (named ?? based).every((at) => [undefined, file].includes(probe(at, lookup, deps)));
}

/** The target of an `exports` or `imports` entry that Vite takes in a browser, for its server and for its build alike: the keys in the order they are written, of a list the first entry. undefined: none, or not the same for both. */
function viteTarget(match: { value: unknown; captured: string | undefined } | undefined, standard: boolean): string | undefined {
  if (match === undefined) return undefined;
  const filled = (target: string): string => (match.captured === undefined ? target : target.split('*').join(match.captured));
  if (!standard) {
    const all = new Set(collectTargets(match.value, match.captured));
    return all.size === 1 ? [...all][0] : undefined;
  }
  const walk = (value: unknown, mode: string): string | null | undefined => {
    if (typeof value === 'string') return filled(value);
    if (Array.isArray(value)) return walk(value[0], mode);
    if (!isRecord(value)) return value === null ? null : undefined;
    for (const [condition, branch] of Object.entries(value)) {
      if (!['default', 'import', 'module', 'browser', mode].includes(condition)) continue;
      const hit = walk(branch, mode);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  const [served, built] = ['development', 'production'].map((mode) => walk(match.value, mode));
  return served === built ? (served ?? undefined) : undefined;
}

// A scheme a runtime or a loader reads itself: a specifier with one that no `paths` entry or alias gave a file leaves the repository.
const RUNTIME_SCHEME = /^(?:node|bun|npm|jsr|https?|data|file):/i;
// Any scheme; two characters at least, so a Windows drive is none.
const SCHEME = /^[a-z][a-z0-9+.-]+:/i;
const DRIVE = /^[a-z]:/i;

/** The path of the repository an address of `new URL(address, import.meta.url)` names from the file `from`, read as a URL reads it; undefined when it names none. */
function addressedPath(address: string, from: string): { path: string; folder: boolean } | undefined {
  const root = '/__repository__/';
  let url: URL;
  let segments: string[];
  try {
    url = new URL(address, `file://${root}${from.split('/').map(encodeURIComponent).join('/')}`);
    if (url.protocol !== 'file:' || url.host !== '' || !url.pathname.startsWith(root)) return undefined;
    segments = url.pathname.slice(root.length).split('/').map(decodeURIComponent);
  } catch {
    return undefined;
  }
  // An encoded slash is no part of a file's name, and Node refuses it.
  if (segments.some((segment) => segment.includes('/') || segment.includes('\0'))) return undefined;
  return { path: segments.filter((segment) => segment !== '').join('/'), folder: segments.at(-1) === '' };
}

/** Project configuration the non-relative rules read. Built from disk by {@link makeTsResolveDeps}. */
export interface TsResolveDeps {
  /** The tsconfig in effect for a file (its `extends` chain applied; for a solution-style config, the referenced config that holds the file), `'unknown'` when it cannot be read reliably (unparseable, a relative `extends` that does not exist, a referenced config that may hold the file and cannot be read), or undefined when the file has none. */
  tsconfigFor(fromFile: string): TsPathConfig | 'unknown' | undefined;
  /** {@link tsconfigFor} that reports nothing: a relative import reads only `moduleSuffixes` and `rootDirs` of it, and resolves without them when it cannot be read. */
  quietTsconfigFor?(fromFile: string): TsPathConfig | 'unknown' | undefined;
  /** The nearest ancestor package of a file: its directory and parsed package.json. */
  nearestPackage(fromFile: string): TsPackage | undefined;
  /** The in-repo package a bare package `name` imported from `fromFile` binds to (rule 4c); `'ambiguous'` when two candidates share the name. */
  packageNamed(name: string, fromFile: string): TsPackage | 'ambiguous' | undefined;
  /** The package whose package.json sits directly in `dir`, if any. */
  packageAt?(dir: string): TsPackage | undefined;
  /** The source file a package entry is compiled from, when the entry (`target`, repo-rel) names a file under the build output of a tsconfig of the package in `pkgDir`: `outDir` mapped back to `rootDir`. undefined when no tsconfig maps it, {@link SOURCES_DISAGREE} when two readings name different files. */
  sourceOfOutput?(pkgDir: string, target: string, exists: (repoRelPosix: string) => boolean): string | typeof SOURCES_DISAGREE | undefined;
  /** Told that an entry of a package's package.json names no file and maps to no source, so an import that resolved to it bound nothing. */
  entryMissing?(pkg: TsPackage, target: string, sourcesDisagree: boolean): void;
  /** Whether a repo-rel POSIX file is excluded: an excluded file is never a resolution target, whether or not it is on disk. */
  isExcluded?(repoRelPosix: string): boolean;
  /** Whether a repo-rel POSIX directory, or a file that is not excluded, is there: what {@link explainTsMiss} reads of the paths under `baseUrl`. */
  isDirectory?(repoRelPosix: string): boolean;
  /** Whether a declaration file of the repository declares the module `specifier` (`declare module 'virtual:x'`, or a pattern such as `'virtual:*'`). */
  declaresModule?(specifier: string): boolean;
  isFile?(repoRelPosix: string): boolean;
  /** What the bundler configurations of the nearest directory at or above a file that holds any (`vite.config.*`, `webpack.config.*`, `babel.config.*`, `.babelrc`, `.babelrc.json`) make of a bare specifier imported from it: undefined for a declaration file, which no bundler reads, when there is none or no alias of theirs matches; `{ kind: 'unknown' }` when an alias that may match cannot be read, or two of them disagree. */
  bundlerAlias?(spec: string, fromFile: string): AliasAnswer | undefined;
  /** Whether a package.json at or above a file declares the package `name` among its dependencies of any kind. */
  declaresDependency?(name: string, fromFile: string): boolean;
}

/** What {@link TsResolveDeps.sourceOfOutput} answers when the tsconfigs of a package map an entry to different sources. */
export const SOURCES_DISAGREE = Symbol('sources disagree');

export interface TsPathConfig {
  /** Repo-rel POSIX directory `baseUrl` resolves to ('' = repo root), when set anywhere in the chain. */
  baseUrl?: string;
  /** `moduleResolution` and `module`, lower-cased, and `customConditions`, when set anywhere in the chain: what the conditions of a package's `exports` and `imports` are chosen by. */
  moduleResolution?: string;
  module?: string;
  /** `target`, lower-cased, when set anywhere in the chain: what the compiler takes its default `module` from. */
  target?: string;
  customConditions?: string[];
  /** Whether a base that cannot be read may have set `customConditions`, and nothing read since has set or unset them. */
  customConditionsUnknown?: boolean;
  /** `paths`, when set anywhere in the chain, with the directory its substitutions resolve from. */
  paths?: { base: string; map: Record<string, string[]> };
  /** `moduleSuffixes`, when set anywhere in the chain and not empty. */
  moduleSuffixes?: string[];
  /** `rootDirs` inside the repository, repo-rel, when set anywhere in the chain. */
  rootDirs?: string[];
}

/** A loaded tsconfig: the options rule 4 reads, and which files its project holds. */
interface LoadedConfig extends TsPathConfig {
  /** `files`, `include` and `exclude`, repo-rel, when set anywhere in the `extends` chain. */
  files?: string[];
  include?: string[];
  exclude?: string[];
  /** `outDir` and `declarationDir`, repo-rel, when set anywhere in the chain inside the repository: tsc's default `exclude`. */
  outDir?: string;
  declarationDir?: string;
  /** `rootDir`, repo-rel, when set anywhere in the chain; null when it lies outside the repository. */
  rootDir?: string | null;
  /** `allowJs` and `checkJs`, when set anywhere in the chain: with `allowJs` on (its default is `checkJs`) the project compiles JavaScript sources too. */
  allowJs?: boolean;
  checkJs?: boolean;
  /** `noEmit`, when set anywhere in the chain: a config with it on writes no output. */
  noEmit?: boolean;
}

export interface TsPackage {
  /** Repo-rel POSIX package directory ('' = repo root). */
  dir: string;
  manifest: PackageManifest;
}

export interface PackageManifest {
  name?: unknown;
  exports?: unknown;
  imports?: unknown;
  main?: unknown;
  module?: unknown;
  browser?: unknown;
  types?: unknown;
  typings?: unknown;
  type?: unknown;
  version?: unknown;
  packageManager?: unknown;
  tsconfig?: unknown;
  workspaces?: unknown;
  dependencies?: unknown;
  devDependencies?: unknown;
  optionalDependencies?: unknown;
  peerDependencies?: unknown;
}

function resolveBare(
  spec: string,
  from: string,
  lookup: Lookup,
  plain: Lookup,
  deps: TsResolveDeps,
  callForm: TsCallForm | undefined,
  aliases: boolean,
): string | undefined {
  // A bundler applies its aliases to the specifier as written, not to the target a `#` import maps it to.
  const packages = (): string | undefined => {
    const aliased = aliases ? deps.bundlerAlias?.(spec, from) : undefined;
    if (aliased?.kind === 'path') return probe(aliased.path, plain, deps);
    if (aliased?.kind === 'request') return resolveWorkspacePackage(aliased.request, from, lookup, deps, callForm);
    // No package name and no path under `baseUrl` holds a scheme: only an alias or `paths` gives one a file.
    if (SCHEME.test(spec)) return undefined;
    return resolveWorkspacePackage(spec, from, lookup, deps, callForm);
  };
  const config = deps.tsconfigFor(from);
  // A tsconfig that exists but cannot be read may remap this very specifier: resolving it
  // any other way could name a file the compiler would not. Stay silent.
  if (config === 'unknown') return undefined;

  if (config?.paths !== undefined) {
    const substitutions = matchPattern(config.paths.map, spec);
    if (substitutions !== undefined) {
      const hits = new Set<string>();
      for (const sub of substitutions) {
        const hit = probe(joinConfigPath(config.paths.base, sub), lookup, deps);
        if (hit !== undefined) hits.add(hit);
      }
      if (hits.size > 1) return undefined; // two targets name different files → ambiguous
      if (hits.size === 1) return [...hits][0];
      // A matched pattern with no hit: the compiler moves on to package lookup.
      return packages();
    }
  }
  if (config?.baseUrl !== undefined && !SCHEME.test(spec)) {
    const hit = probe(joinUnder(config.baseUrl, spec), lookup, deps);
    if (hit !== undefined) return hit;
  }
  return packages();
}

/** `@scope/name/sub/path` → ['@scope/name', './sub/path']; `name` → ['name', '.']. */
export function splitPackageSpecifier(spec: string): [string, string] | undefined {
  const segs = spec.split('/');
  const nameLen = spec.startsWith('@') ? 2 : 1;
  if (segs.length < nameLen || segs.slice(0, nameLen).some((s) => s === '')) return undefined;
  const name = segs.slice(0, nameLen).join('/');
  const rest = segs.slice(nameLen).join('/');
  return [name, rest === '' ? '.' : `./${rest}`];
}

function resolveWorkspacePackage(
  spec: string,
  from: string,
  lookup: Lookup,
  deps: TsResolveDeps,
  callForm: TsCallForm | undefined,
): string | undefined {
  const split = splitPackageSpecifier(spec);
  if (split === undefined) return undefined;
  const [name, subpath] = split;
  const pkg = deps.packageNamed(name, from);
  if (pkg === undefined || pkg === 'ambiguous') return undefined;
  const { manifest, dir } = pkg;

  // An entry that names no file in the repository (build output a clean checkout does not hold) is read through the package's tsconfig; one that maps to no source either is reported when nothing else binds the import.
  const missing: MissingEntry[] = [];
  const reported = (hit: string | undefined): string | undefined => {
    if (hit === undefined && missing.length > 0) deps.entryMissing?.(pkg, missing[0].target, missing[0].sourcesDisagree);
    return hit;
  };
  if (manifest.exports !== undefined && manifest.exports !== null) {
    // `exports` is the package's whole public surface: a subpath it does not list is not
    // importable, so no fallback to the directory layout.
    return reported(
      pickTarget(matchSubpathKey(normalizeExports(manifest.exports), subpath), exportConditions(from, deps, callForm), (target) =>
        target.startsWith('./') ? entryFile(pkg, joinUnder(dir, target), lookup, deps, missing, true) : undefined,
      ),
    );
  }
  if (subpath !== '.') return probe(joinUnder(dir, subpath), lookup, deps);
  return reported(entryOf(pkg, lookup, deps, missing) ?? probe(joinUnder(dir, 'index'), lookup));
}

/** The file a package entry names: the file itself (probed as any path is), else the source it is compiled from ({@link TsResolveDeps.sourceOfOutput}). A target that gives neither is added to `missing`. */
function entryFile(
  pkg: TsPackage,
  target: string | undefined,
  lookup: Lookup,
  deps: TsResolveDeps | undefined,
  missing?: MissingEntry[],
  exact = false,
): string | undefined {
  if (target === undefined) return undefined;
  const hit = (exact ? probeExact(target, lookup) : probe(target, lookup)) ?? deps?.sourceOfOutput?.(pkg.dir, target, lookup.exists);
  if (typeof hit === 'string') return hit;
  missing?.push({ target, sourcesDisagree: hit === SOURCES_DISAGREE });
  return undefined;
}

/** A package entry that named no file and gave no source, and whether that was because the package's tsconfigs name different sources for it. */
interface MissingEntry {
  target: string;
  sourcesDisagree: boolean;
}

/** `exports` shorthand forms (a string, an array, a conditions object) mean the root subpath. */
export function normalizeExports(exportsField: unknown): unknown {
  if (typeof exportsField === 'string' || Array.isArray(exportsField)) return { '.': exportsField };
  if (isRecord(exportsField)) {
    const keys = Object.keys(exportsField);
    if (keys.length > 0 && !keys.some((k) => k.startsWith('.'))) return { '.': exportsField };
  }
  return exportsField;
}

const NODE_MODULE_KINDS = new Set(['node16', 'node18', 'node20', 'nodenext']);
const IMPORT_CALL_REWRITING_MODULE_KINDS = new Set(['commonjs', 'amd', 'umd', 'system', 'none']);
// The value of `module`, `moduleResolution` and `target` under a base config that cannot be read: unknown, which is not unset.
const UNREAD_SETTING = '?';
const CLASSIC_MODULE_KINDS = new Set(['amd', 'umd', 'system', 'none']);
const ESM_MODULE_KINDS = new Set(['es6', 'es2015', 'es2020', 'es2022', 'esnext', 'preserve', 'amd', 'umd', 'system', 'none']);
// One `module` for each way a file is read under Bundler when a base that cannot be read sets it: the compiler accepts Bundler with commonjs, an ES kind (es2015 and later) or preserve, and nothing else.
const UNREAD_BUNDLER_MODULES = ['commonjs', 'esnext', 'preserve'];

/**
 * The conditions TypeScript matches in a package's `exports` and `imports` for an import written in `from`, as its `getConditions` builds them: `import` or `require` by the importing file's module format, `types`, `node` except under `moduleResolution` Bundler, the config's `customConditions`, and `default`, which always matches. undefined when the settings in effect do not decide them, and the reading then is the one Runes gave before it read conditions: every target in declaration order, the first that names a file.
 *
 * The settings are read as TypeScript 6 computes them. `moduleResolution` `bundler`, `node16` or `nodenext` names the resolution. With no `moduleResolution` the `module` implies it: `node16`, `node18`, `node20` and `nodenext` imply their own, `amd`, `umd`, `system` and `none` imply Classic, and every other one Bundler. A `null` unsets a setting, one of a base included. With no `module` the `target` implies it: `es5` gives `commonjs`, and any other target, or none, an ES module kind. Under Node10 or Classic, named or implied, `exports` is not read at all, a difference Runes does not model: the settings then decide nothing. A config that extends a base Runes cannot read (a preset that is installed, not committed) inherits settings that are unknown, not unset: the defaults do not apply to them. `module`, `moduleResolution` and `customConditions` are each known only where a later base or the config itself sets or unsets them. An unknown one is taken to be a value the compiler accepts beside the known one, since a project that compiles holds no pair it rejects: Bundler goes with `commonjs`, an ES kind from `es2015` on or `preserve` (error 5095 otherwise), and a Node resolution goes with a Node `module` and with no other (5109, 5110). So a Node `module` the config sets means a Node resolution and any other `module` it sets means Bundler; a Node resolution it sets means a Node `module`, and Bundler leaves `commonjs`, an ES kind or `preserve`; with neither set, all of these remain. Node10 and Classic are not among them: the compiler reports both as deprecated and still applies them, they read no `exports`, and counting them would leave every lookup under an unread preset undecided. A `module` that goes only with those two (`amd`, `umd`, `system`, `none`) decides nothing. Each pairing that remains gives one reading, the branch the file enters together with whether `node` is entered, so a `require()` call, `import x = require()`, a `.mts` or `.mjs` file and a `.cts` or `.cjs` file outside an `import()` keep one branch in every reading. A non-standard key is one that may be entered when the custom conditions are unknown. {@link pickTarget} binds the file all readings name, and where they differ the first listed target that one of them names.
 *
 * A file no tsconfig covers is read as Node reads it, whatever the compiler would default to: `import` or `require` by the file's format, `types`, `node` and `default`, so a key for a runtime or a bundler (`react-server`, `edge-light`, `worker`, `react-native`, `browser`) is passed over.
 *
 * The format, as `getImpliedNodeFormatForFile` and `getEmitModuleFormatOfFile` give it: a `.mts` or `.mjs` file imports, a `.cts` or `.cjs` file requires. Under the Node resolutions with a Node `module`, and for a file no tsconfig covers, a `.ts`, `.tsx`, `.js` or `.jsx` file imports when the nearest package.json says `"type": "module"` and requires otherwise; under Bundler it requires when `module` is `commonjs` and imports for any ES, `preserve` or other non-Node `module`. Under a Node resolution with a `module` that is not a Node one (tsc reports the pair and still resolves), the nearest package.json `"type"` decides when it is `module` or `commonjs`, and with no `type` the file requires under `commonjs`, `amd`, `umd`, `system` or `none` and imports otherwise. Under Bundler with a Node `module` a file imports unless its extension says it requires. Any other file kind (a Vue or Svelte component) decides nothing.
 *
 * The format is the file's, which is what TypeScript reads for an `import` or `export` statement, an import type (`typeof import('x')`, `import('x').T`) included. A call overrides it with its own form, as TypeScript resolves the call: a `require()` call or `import x = require()` reads `require`, and a dynamic `import()` reads `import`, except where the compiler emits it as a `require` (`shouldTransformImportCall`): under a `module` that is neither a Node one nor `preserve`, in a file emitted as CommonJS (a `.cts` or `.cjs` file, any other TypeScript or JavaScript file under `module` commonjs, amd, umd, system or none), the call is resolved in CommonJS mode and reads `require`. For a file no tsconfig covers the call stays `import`, as Node reads it.
 *
 * The `resolution-mode` import attribute overrides the format too, and nothing overrides it: the compiler reads it on a type-only import or export declaration and on an import type (`getModeForUsageLocation`), and resolves the specifier in the mode it names under every setting that reads `exports`.
 */
function exportConditions(from: string, deps: TsResolveDeps, callForm?: TsCallForm): ExportConditions | undefined {
  const config = deps.tsconfigFor(from);
  if (config === 'unknown') return undefined;
  const ext = /\.[^./]*$/.exec(from)?.[0].toLowerCase();
  const esm = ext === '.mts' || ext === '.mjs';
  const cjs = ext === '.cts' || ext === '.cjs';
  if (!esm && !cjs && ext !== '.ts' && ext !== '.tsx' && ext !== '.js' && ext !== '.jsx') return undefined;
  const type = (): unknown => deps.nearestPackage(from)?.manifest.type;
  if (config === undefined) {
    const format = esm ? 'import' : cjs ? 'require' : type() === 'module' ? 'import' : 'require';
    return { readings: [{ form: callForm === 'esm' ? 'import' : callForm === 'require' || callForm === 'import' ? callForm : format, node: true }], entered: new Set(['default', 'types']), maybeCustom: false };
  }
  // The kinds `module` may be: one, or both defaults where the `target` that chooses between them is unread. undefined: set by a base that cannot be read.
  const modules = config.module === UNREAD_SETTING ? undefined
    : config.module !== undefined ? [config.module]
    : config.target === UNREAD_SETTING ? ['commonjs', 'esnext']
    : [config.target === 'es5' ? 'commonjs' : 'esnext'];
  const resolution = config.moduleResolution;
  // Each pairing of a resolution and a `module` the settings leave possible. One when both are known, however the compiler judges the pair.
  let pairings: Array<['node' | 'bundler', string]>;
  if (resolution === UNREAD_SETTING || resolution === undefined) {
    if (modules?.some((mod) => CLASSIC_MODULE_KINDS.has(mod))) return undefined;
    pairings = modules === undefined
      ? [['node', 'nodenext'], ...UNREAD_BUNDLER_MODULES.map((mod): ['bundler', string] => ['bundler', mod])]
      : modules.map((mod) => [NODE_MODULE_KINDS.has(mod) ? 'node' : 'bundler', mod]);
  } else if (resolution === 'bundler') pairings = (modules ?? UNREAD_BUNDLER_MODULES).map((mod) => ['bundler', mod]);
  else if (resolution === 'node16' || resolution === 'nodenext') pairings = (modules ?? ['nodenext']).map((mod) => ['node', mod]);
  else return undefined;
  // The format of the file under one resolution and one `module`.
  const staticFormat = (kind: 'node' | 'bundler', mod: string): ExportReading['form'] | undefined => {
    if (esm) return 'import';
    if (cjs) return 'require';
    if (kind === 'node') {
      if (NODE_MODULE_KINDS.has(mod)) return type() === 'module' ? 'import' : 'require';
      const t = type();
      return t === 'module' ? 'import' : t === 'commonjs' || IMPORT_CALL_REWRITING_MODULE_KINDS.has(mod) ? 'require' : 'import';
    }
    if (NODE_MODULE_KINDS.has(mod)) return 'import';
    if (mod === 'commonjs') return 'require';
    return ESM_MODULE_KINDS.has(mod) ? 'import' : undefined;
  };
  // What a dynamic import() reads: `import`, unless the compiler emits the call as a require.
  const dynamicForm = (kind: 'node' | 'bundler', mod: string, format: ExportReading['form']): ExportReading['form'] => {
    if (NODE_MODULE_KINDS.has(mod) || mod === 'preserve') return 'import';
    const rewritten = kind === 'node' ? format === 'require' : cjs || (!esm && IMPORT_CALL_REWRITING_MODULE_KINDS.has(mod));
    return rewritten ? 'require' : 'import';
  };
  const readings: ExportReading[] = [];
  for (const [kind, mod] of pairings) {
    const format = staticFormat(kind, mod);
    if (format === undefined) return undefined;
    const form = callForm === 'require' ? 'require' : callForm === 'esm' ? 'import' : callForm === 'import' ? dynamicForm(kind, mod, format) : format;
    const node = kind === 'node';
    if (!readings.some((r) => r.form === form && r.node === node)) readings.push({ form, node });
  }
  return { readings, entered: new Set(['default', 'types', ...(config.customConditions ?? [])]), maybeCustom: config.customConditionsUnknown === true };
}

/** One reading of a lookup: the branch the importing file enters, with whether `node` is entered. The two belong together, since a resolution fixes both. */
interface ExportReading {
  form: 'require' | 'import';
  node: boolean;
}

/** The conditions of one lookup, as far as the settings are known. */
interface ExportConditions {
  /** One reading when the settings, the file kind or the call form fix the branch and the resolution; several when they depend on a setting that cannot be read. */
  readings: ExportReading[];
  /** The other conditions known to be entered: `default`, `types` and the config's `customConditions`. */
  entered: Set<string>;
  /** Whether a key that is none of the standard ones may be entered: the `customConditions` are not known. */
  maybeCustom: boolean;
}

const STANDARD_CONDITIONS = new Set(['default', 'import', 'require', 'types', 'node']);

/**
 * The file a package.json `exports` or `imports` entry names: `resolve` turns one string target into a file, or undefined. With `conditions` it is read as TypeScript reads it (`loadModuleFromTargetExportOrImport`): a conditions object's keys in declaration order, each key that is `default` or one of the conditions entered, an array's entries in order, and a target that names no file passes the lookup on to the next key or entry; a `null` reached ends it with nothing; a versioned `types@<range>` key is entered when the compiler's version satisfies its range and passed over when it does not. Where the conditions leave something open (see {@link ExportConditions}), the map is walked once for each reading, and at a key that may or may not be entered the walk takes both what the key names and what passing it over gives: the lookup binds the file every reading names, and where the readings differ, the first target in declaration order that one of them names, so never a file no reading reaches. Without conditions every target is tried in declaration order. undefined when `match` is undefined or nothing names a file.
 */
function pickTarget(
  match: { value: unknown; captured: string | undefined } | undefined,
  conditions: ExportConditions | undefined,
  resolve: (target: string) => string | undefined,
): string | undefined {
  if (match === undefined) return undefined;
  const { value, captured } = match;
  const files = new Map<string, string | undefined>();
  const fileOf = (target: string): string | undefined => {
    if (!files.has(target)) files.set(target, resolve(target));
    return files.get(target);
  };
  const firstTarget = (named?: Set<string | null>): string | undefined => {
    for (const target of collectTargets(value, captured) ?? []) {
      const hit = fileOf(target);
      if (hit !== undefined && named?.has(hit) !== false) return hit;
    }
    return undefined;
  };
  if (conditions === undefined) return firstTarget();
  const STOP = null;
  // What one reading finds in `v`: each file it may name, STOP for a `null` it may reach, and undefined when it may name nothing here, so the lookup goes on.
  const walk = (v: unknown, reading: ExportReading): Set<string | typeof STOP | undefined> => {
    if (typeof v === 'string') return new Set([fileOf(captured === undefined ? v : v.split('*').join(captured))]);
    if (v === null) return new Set([STOP]);
    const branches = Array.isArray(v) ? v.map((entry): [string, unknown] => ['default', entry]) : isRecord(v) ? Object.entries(v) : [];
    const found = new Set<string | typeof STOP | undefined>();
    for (const [condition, branch] of branches) {
      const versioned = condition.startsWith('types@');
      const isEntered = condition === reading.form || (condition === 'node' && reading.node) || conditions.entered.has(condition) || (versioned && typeScriptSatisfies(condition.slice('types@'.length)));
      // A key that may or may not be entered: what it names is found, and so is what passing it over gives.
      const mayBeEntered = !isEntered && conditions.maybeCustom && !versioned && !STANDARD_CONDITIONS.has(condition);
      if (!isEntered && !mayBeEntered) continue;
      const hits = walk(branch, reading);
      for (const hit of hits) if (hit !== undefined) found.add(hit);
      if (isEntered && !hits.has(undefined)) return found;
    }
    return found.add(undefined);
  };
  const named = new Set<string | typeof STOP>();
  for (const reading of conditions.readings) for (const hit of walk(value, reading)) named.add(hit ?? STOP);
  if (named.size > 1) return firstTarget(named);
  return [...named][0] ?? undefined;
}

/** The entry of a subpath map `key` selects: the exact key, else the `*` pattern with the longest prefix, with what its `*` captured. */
export function matchSubpathKey(map: unknown, key: string): { value: unknown; captured: string | undefined } | undefined {
  if (!isRecord(map)) return undefined;
  if (Object.hasOwn(map, key)) return { value: map[key], captured: undefined };
  let best: { prefix: string; suffix: string; value: unknown } | undefined;
  for (const [pattern, value] of Object.entries(map)) {
    const star = pattern.indexOf('*');
    if (star === -1 || pattern.indexOf('*', star + 1) !== -1) continue;
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    if (!key.startsWith(prefix) || !key.endsWith(suffix) || key.length < prefix.length + suffix.length) continue;
    if (best === undefined || prefix.length > best.prefix.length) best = { prefix, suffix, value };
  }
  if (best === undefined) return undefined;
  return { value: best.value, captured: key.slice(best.prefix.length, key.length - best.suffix.length) };
}

// The conditions a tsconfig `extends` lookup matches: tsc (5.0+) resolves a package base in CommonJS mode under NodeNext, so `require`, `types` and `node`, besides `default`.
const CONFIG_CONDITIONS = new Set(['require', 'types', 'node', 'default']);

/**
 * The base config a package's `exports` names for a tsconfig `extends` subpath (`.` or `./sub`), read as tsc reads a config lookup: conditions in the order the object declares them, an array's entries in order, and the first target naming a file wins. A target counts only as a `./` path with no `.`, `..` or `node_modules` segment (in what `*` captured too) and names a `.json` file, or the `.json` beside a `.ts`, `.d.ts` or `.js` target, as tsc reads one. `'unknown'` when a versioned `types@<range>` condition is reached, since whether it matches depends on the compiler's version; undefined when the map names no file.
 */
function exportedConfig(pkg: TsPackage, subpath: string, isFile: (repoRelPosix: string) => boolean): string | 'unknown' | undefined {
  const match = matchSubpathKey(normalizeExports(pkg.manifest.exports), subpath);
  if (match === undefined) return undefined;
  const badSegment = (segs: string[]): boolean => segs.some((s) => s === '.' || s === '..' || s === 'node_modules');
  if (match.captured !== undefined && badSegment(match.captured.split('/'))) return undefined;
  const pick = (value: unknown): string | 'unknown' | undefined => {
    if (typeof value === 'string') {
      if (!value.startsWith('./') || badSegment(value.split('/').slice(1))) return undefined;
      const target = match.captured === undefined ? value : value.split('*').join(match.captured);
      const json = /\.json$/.test(target) ? target : target.replace(/(?:\.d\.ts|\.ts|\.js)$/, '.json');
      const file = json.endsWith('.json') ? joinUnder(pkg.dir, json) : undefined;
      return file !== undefined && isFile(file) ? file : undefined;
    }
    const branches = Array.isArray(value) ? value.map((v): [string, unknown] => ['default', v]) : isRecord(value) ? Object.entries(value) : [];
    for (const [condition, branch] of branches) {
      if (condition.startsWith('types@')) return 'unknown';
      if (!CONFIG_CONDITIONS.has(condition)) continue;
      const hit = pick(branch);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  return pick(match.value);
}

function collectTargets(value: unknown, captured: string | undefined): string[] | undefined {
  if (value === null) return undefined;
  const out: string[] = [];
  const visit = (v: unknown): void => {
    if (typeof v === 'string') out.push(captured === undefined ? v : v.split('*').join(captured));
    else if (Array.isArray(v)) v.forEach(visit);
    else if (isRecord(v)) Object.values(v).forEach(visit);
  };
  visit(value);
  return out;
}

/** tsconfig `paths` lookup: the exact key, else the `*` pattern with the longest prefix. */
export function matchPattern(map: Record<string, string[]>, spec: string): string[] | undefined {
  if (Object.hasOwn(map, spec) && !spec.includes('*')) return map[spec];
  let best: { prefix: string; suffix: string; subs: string[] } | undefined;
  for (const [pattern, subs] of Object.entries(map)) {
    const star = pattern.indexOf('*');
    if (star === -1) continue;
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    if (!spec.startsWith(prefix) || !spec.endsWith(suffix) || spec.length < prefix.length + suffix.length) continue;
    if (best === undefined || prefix.length > best.prefix.length) best = { prefix, suffix, subs };
  }
  if (best === undefined) return undefined;
  const captured = spec.slice(best.prefix.length, spec.length - best.suffix.length);
  return best.subs.map((s) => s.split('*').join(captured));
}

/**
 * Probe a normalised repo-rel path: the literal/rewrite candidates, then — for a directory
 * that is itself a package (a package.json beside its files, `deps` given) — that
 * package.json's `types`/`typings`/`module`/`main` entry, then the directory index.
 */
function probe(joined: string | undefined, lookup: Lookup, deps?: TsResolveDeps): string | undefined {
  if (joined === undefined) return undefined;
  for (const cand of fileCandidates(joined, lookup.nodeRequire)) {
    const hit = lookup.find(cand);
    if (hit !== undefined) return hit;
  }
  const insideRepo = joined !== '..' && !joined.startsWith('../') && !path.posix.isAbsolute(joined);
  const dirPkg = insideRepo ? deps?.packageAt?.(joined) : undefined;
  if (dirPkg !== undefined) {
    const hit = entryOf(dirPkg, lookup, deps);
    if (hit !== undefined) return hit;
  }
  for (const cand of indexCandidates(joined, lookup.nodeRequire)) {
    const hit = lookup.find(cand);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** A relative specifier under `rootDirs`, as tsc reads it: a path inside one of them (the longest that holds it) is tried where it is, then at the same place under each of the others, in their order. */
function probeRelative(joined: string, rootDirs: string[] | undefined, lookup: Lookup, deps?: TsResolveDeps): string | undefined {
  const holding = rootDirs?.filter((d) => (d === '' ? !joined.startsWith('..') : joined.startsWith(`${d}/`))).sort((a, b) => b.length - a.length)[0];
  const own = probe(joined, lookup, deps);
  if (own !== undefined || holding === undefined) return own;
  const rest = joined.slice(holding === '' ? 0 : holding.length + 1);
  for (const dir of rootDirs!) {
    if (dir === holding) continue;
    const hit = probe(joinUnder(dir, rest), lookup, deps);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/**
 * The file an `exports` or `imports` target names. Node and TypeScript take the target as it is written: the file itself, or for a JavaScript extension the source it is compiled from (`./a.js` for `./a.ts`); a target without an extension names that file and no `.ts` or `.js` beside it, and a directory names no index.
 */
function probeExact(joined: string, lookup: Lookup): string | undefined {
  const ext = path.posix.extname(joined);
  const candidates = ext in JS_REWRITES || TS_EXTENSIONS.has(ext) ? fileCandidates(joined) : [joined];
  for (const candidate of candidates) {
    const hit = lookup.find(candidate);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function probeTarget(joined: string | undefined, lookup: Lookup): string | undefined {
  return joined === undefined ? undefined : probeExact(joined, lookup);
}

/** A package directory's own entry file from its `types`/`typings`/`module`/`main` fields. */
function entryOf(pkg: TsPackage, lookup: Lookup, deps?: TsResolveDeps, missing?: MissingEntry[]): string | undefined {
  const { manifest, dir } = pkg;
  for (const field of [manifest.types, manifest.typings, manifest.module, manifest.main]) {
    if (typeof field !== 'string' || field === '') continue;
    const target = joinUnder(dir, field);
    if (target === undefined || target === dir) continue;
    const hit = entryFile(pkg, target, lookup, deps, missing);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

// The sources an output file may be emitted from, by the output's extension: tsc writes `a.js` and `a.d.ts` for `a.ts` or `a.tsx` (and for `a.js` or `a.jsx` under `allowJs`), `a.jsx` for `a.tsx` under `jsx: preserve`, `a.mjs` and `a.d.mts` for `a.mts`, `a.cjs` and `a.d.cts` for `a.cts`. A bundler (tsup, unbuild) names the two builds of a dual package by format instead: `a.mjs` and `a.d.mts`, `a.cjs` and `a.d.cts`, all from `a.ts` or `a.tsx`; `bundled` holds those sources, read only where none of the compiler's is there.
const OUTPUT_SOURCES: Array<{ suffix: string; declaration: boolean; ts: string[]; js: string[]; bundled?: string[] }> = [
  { suffix: '.d.ts', declaration: true, ts: ['.ts', '.tsx'], js: ['.js', '.jsx'] },
  { suffix: '.d.mts', declaration: true, ts: ['.mts'], js: ['.mjs'], bundled: ['.ts', '.tsx'] },
  { suffix: '.d.cts', declaration: true, ts: ['.cts'], js: ['.cjs'], bundled: ['.ts', '.tsx'] },
  { suffix: '.js', declaration: false, ts: ['.ts', '.tsx'], js: ['.js', '.jsx'] },
  { suffix: '.jsx', declaration: false, ts: ['.tsx'], js: ['.jsx'] },
  { suffix: '.mjs', declaration: false, ts: ['.mts'], js: ['.mjs'], bundled: ['.ts', '.tsx'] },
  { suffix: '.cjs', declaration: false, ts: ['.cts'], js: ['.cjs'], bundled: ['.ts', '.tsx'] },
];
const COMPILED_TS = /\.(?:ts|tsx|mts|cts)$/;
const COMPILED_JS = /\.(?:js|jsx|mjs|cjs)$/;
const DECLARATION_FILE = /\.d\.[cm]?ts$/;
// What TypeScript takes for a declaration file beside those: `a.d.css.ts`, the types of a file of another language.
const ARBITRARY_DECLARATION_FILE = /\.d\.[^/]*\.ts$/;

// A declaration file (`.d.ts`, `.d.mts`, `.d.cts`) is probed right after the sources, the
// way the compiler probes it: a type-only import of `./types` commonly names one.
const JS_REWRITES: Record<string, string[]> = {
  '.js': ['.ts', '.tsx', '.d.ts', '.js', '.jsx'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.d.mts', '.mjs'],
  '.cjs': ['.cts', '.d.cts', '.cjs'],
};
const TS_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);
const APPENDED_EXTENSIONS = ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs'];
const INDEX_EXTENSIONS = ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs'];

/** What one candidate path stands for: the file itself, or under `moduleSuffixes` the file of the first suffix that names one. `nodeRequire` is Node's rule for `require()` in a JavaScript file, which takes a file without an extension as it is named and tries `.json` after `.js`. */
interface Lookup {
  exists: (repoRelPosix: string) => boolean;
  find: (candidate: string) => string | undefined;
  nodeRequire: boolean;
}

// The extensions tsc writes a module suffix in front of.
const SUFFIXED_EXTENSION = /(?:\.d\.[cm]?ts|\.[cm]?[jt]s|\.[jt]sx|\.json)$/;

function lookupOf(exists: (repoRelPosix: string) => boolean, suffixes: string[] | undefined, nodeRequire: boolean): Lookup {
  const find = (candidate: string): string | undefined => {
    const ext = suffixes === undefined ? undefined : SUFFIXED_EXTENSION.exec(candidate)?.[0];
    if (ext === undefined) return exists(candidate) ? candidate : undefined;
    const stem = candidate.slice(0, -ext.length);
    return suffixes!.map((suffix) => stem + suffix + ext).find(exists);
  };
  return { exists, find, nodeRequire };
}

/**
 * The direct-file candidates for a normalised joined path. They always precede the
 * directory candidates so that a file named `util.ts` beats a directory `util/index.ts`.
 */
function fileCandidates(joined: string, nodeRequire = false): string[] {
  const out: string[] = [];
  const ext = path.posix.extname(joined);

  if (ext in JS_REWRITES) {
    // Known JS-family extension: try each TS/JS source rewrite before index fallback.
    const stem = joined.slice(0, -ext.length);
    for (const e of JS_REWRITES[ext]) out.push(stem + e);
  } else if (TS_EXTENSIONS.has(ext)) {
    // Already a TS source extension — use as-is.
    out.push(joined);
  } else {
    // Any other explicit extension (.json, .css, .svg, .vue, .wasm, or a dotted stem such
    // as `./app.config`) is probed literally first, then each source extension appended.
    if (ext !== '' || nodeRequire) out.push(joined);
    for (const e of withJson(APPENDED_EXTENSIONS, nodeRequire)) out.push(joined + e);
  }
  return out;
}

/** Directory index candidates — probed after the direct-file candidates. */
function indexCandidates(joined: string, nodeRequire: boolean): string[] {
  return withJson(INDEX_EXTENSIONS, nodeRequire).map((e) => path.posix.join(joined, 'index' + e));
}

function withJson(extensions: string[], addsJson: boolean): string[] {
  return addsJson ? extensions.flatMap((e) => (e === '.js' ? [e, '.json'] : [e])) : extensions;
}

/** Join a repo-rel base dir and a relative path; undefined when the result escapes the repo. */
export function joinUnder(baseDir: string, rel: string): string | undefined {
  const joined = path.posix.normalize(path.posix.join(baseDir === '' ? '.' : baseDir, rel));
  if (joined === '..' || joined.startsWith('../') || path.posix.isAbsolute(joined)) return undefined;
  return joined === '.' ? '' : joined;
}

/** Join a tsconfig path value onto its base directory. A leading '/' marks a value already
 *  anchored at the repository root (a rewritten `${configDir}`). */
export function joinConfigPath(baseDir: string, value: string): string | undefined {
  return value.startsWith('/') ? joinUnder('', value.slice(1)) : joinUnder(baseDir, value);
}

/** A tsconfig directory option (`rootDir`, `outDir`, `declarationDir`) joined onto its base: a trailing slash names the same directory, and normalising keeps it, so it is dropped. */
function joinConfigDir(baseDir: string, value: string): string | undefined {
  const joined = joinConfigPath(baseDir, value);
  return joined?.endsWith('/') === true ? joined.slice(0, -1) : joined;
}

function stripQuery(specifier: string): string {
  const q = specifier.indexOf('?');
  return q === -1 ? specifier : specifier.slice(0, q);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}

// ─── Disk-backed configuration ───────────────────────────────────────────────

/**
 * Parse JSON with comments and trailing commas (the tsconfig dialect). A leading UTF-8 byte order mark (Visual Studio saves one) is skipped, as tsc, Node and npm skip it. Returns undefined for anything that is still not JSON afterwards.
 */
export function parseJsonc(text: string): unknown {
  return parseJsoncAt(text, false).value;
}

/**
 * {@link parseJsonc} that also says where it failed. The text is stripped of comments and trailing commas before `JSON.parse` reads it, so the position `JSON.parse` names is in the stripped text; every character of the stripped text keeps the offset it came from, and `failure` is the line and column of that offset in the file as written (one leading byte order mark is not counted); with no position to be found it is an empty object. Reading allocates no offset map: the map is built only once a parse has failed, so a file that parses costs what {@link parseJsonc} costs. With `describe` false a failure is not described at all (`failure` is absent), which is what a caller without a diagnostics callback asks for.
 */
export function parseJsoncAt(text: string, describe = true): { value: unknown; failure?: Failure } {
  try {
    return { value: JSON.parse(stripJsonc(text).cleaned) as unknown };
  } catch (error) {
    if (!describe) return { value: undefined };
    const { cleaned, cleanedFrom } = stripJsonc(text, true);
    const at = failureOffset(error, cleaned);
    if (at === undefined) return { value: undefined, failure: {} };
    const base = text.charCodeAt(0) === 0xfeff ? 1 : 0;
    return { value: undefined, failure: lineColumnAt(text.slice(base), (at >= cleaned.length ? text.length : cleanedFrom![at]) - base) };
  }
}

/** The text without comments and trailing commas, ready for `JSON.parse`; with `track`, also for each character of the result the offset in `text` it came from. */
function stripJsonc(text: string, track = false): { cleaned: string; cleanedFrom?: number[] } {
  let out = '';
  // For each character of `out`, the offset in `text` it came from.
  const outFrom: number[] = [];
  const keep = (from: number, to: number): void => {
    const end = Math.min(to, text.length);
    out += text.slice(from, end);
    if (track) for (let q = from; q < end; q++) outFrom.push(q);
  };
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      keep(i, j + 1);
      i = j + 1;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < n && text[i] !== '\n' && text[i] !== '\r') i++;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
    } else {
      keep(i, i + 1);
      i++;
    }
  }
  // Trailing commas: a comma followed only by whitespace before a closing bracket. The
  // comment pass above already removed every comment, and a string never contains a raw
  // newline-free `,}` that this could corrupt except inside quotes — re-scan quote-aware.
  let cleaned = '';
  const cleanedFrom: number[] = [];
  const kept = (from: number, to: number): void => {
    const end = Math.min(to, out.length);
    cleaned += out.slice(from, end);
    if (track) for (let q = from; q < end; q++) cleanedFrom.push(outFrom[q]);
  };
  for (let k = 0; k < out.length; k++) {
    const c = out[k];
    if (c === '"') {
      let j = k + 1;
      while (j < out.length && out[j] !== '"') j += out[j] === '\\' ? 2 : 1;
      kept(k, j + 1);
      k = j;
      continue;
    }
    if (c === ',') {
      let j = k + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === '}' || out[j] === ']') continue;
    }
    kept(k, k + 1);
  }
  return track ? { cleaned, cleanedFrom } : { cleaned };
}

/** A tsconfig as tsc reads it where that is wider than JSON: a hexadecimal number, a number that opens with its dot, a tab or another control character inside a string. undefined when the text is still not JSON. */
function parseRelaxed(text: string): unknown {
  const relaxed = stripJsonc(text).cleaned.replace(/"(?:\\.|[^"\\\r\n])*"|\b0[xX][0-9a-fA-F]+\b|(?<![\w.])\.\d/g, (token) => {
    if (token.startsWith('"')) return token.replace(/[\x00-\x1f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    return token.startsWith('.') ? `0${token}` : String(Number(token));
  });
  try {
    return JSON.parse(relaxed) as unknown;
  } catch {
    return undefined;
  }
}

/** The `compilerOptions` of a tsconfig that writes the key more than once, joined as tsc joins them, a later option over an earlier one; undefined when it writes it once or not at all. */
function joinedOptions(text: string): Record<string, unknown> | undefined {
  if (text.indexOf('"compilerOptions"') === text.lastIndexOf('"compilerOptions"')) return undefined;
  const source = stripJsonc(text).cleaned;
  const found: unknown[] = [];
  let depth = 0;
  let key: string | undefined;
  let from = -1;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"') {
      let j = i + 1;
      while (j < source.length && source[j] !== '"') j += source[j] === '\\' ? 2 : 1;
      if (depth === 1 && from === -1) key = source.slice(i + 1, j);
      i = j;
      continue;
    }
    if (depth === 1 && c === ':' && from === -1) from = i + 1;
    if (depth === 1 && (c === ',' || c === '}') && from !== -1) {
      if (key === 'compilerOptions') found.push(parseRelaxed(source.slice(from, i)));
      from = -1;
    }
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
  }
  const set = found.filter((options) => options !== null);
  return found.length > 1 && set.every(isRecord) ? Object.assign({}, ...set) : undefined;
}

/** The compiler options a {@link LoadedConfig} holds. */
const PROJECT_OPTIONS = ['baseUrl', 'paths', 'moduleResolution', 'module', 'target', 'customConditions', 'moduleSuffixes', 'rootDirs', 'outDir', 'declarationDir', 'rootDir', 'allowJs', 'checkJs', 'noEmit'] as const;

/** `source` with each file read once and each directory listed once. */
function readOnce(source: FileSource): FileSource {
  const texts = new Map<string, string | undefined>();
  const listings = new Map<string, ReturnType<FileSource['list']>>();
  const once = <T,>(cache: Map<string, T>, key: string, ask: () => T): T => {
    if (!cache.has(key)) cache.set(key, ask());
    return cache.get(key)!;
  };
  return {
    exists: (p) => source.exists(p),
    isFile: (p) => source.isFile(p),
    isDirectory: (p) => source.isDirectory(p),
    list: (dir) => once(listings, dir, () => source.list(dir)),
    read: (p) => once(texts, p, () => source.read(p)),
  };
}

const SKIPPED_DIRS = new Set(['node_modules', 'bower_components', 'jspm_packages']);
// A path with no protocol, which npm, yarn and pnpm read as `file:`; `/x` is one of the disk for all three and `~/x` one of the home for npm, the only one that takes it. `x/y` is a repository of GitHub.
const BARE_PATH_SPEC = /^((?:\.{1,2}|~)?\/.*)$/;
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;

/**
 * Whether a path matches one glob of the dialect npm, yarn and pnpm workspaces and tsconfig `exclude` share: `*` and `?` within one segment, `**` for any number of segments, everything else literal. Both sides are relative to the same directory.
 */
function globMatches(glob: string, rel: string): boolean {
  const pattern = glob.split('/').filter((seg) => seg !== '' && seg !== '.');
  const segs = rel === '' ? [] : rel.split('/');
  const segment = (pat: string, seg: string): boolean => {
    let source = '';
    for (const c of pat) source += c === '*' ? '[^/]*' : c === '?' ? '[^/]' : escapeRegex(c);
    return new RegExp(`^${source}$`).test(seg);
  };
  const match = (i: number, j: number): boolean => {
    if (i === pattern.length) return j === segs.length;
    if (pattern[i] === '**') return match(i + 1, j) || (j < segs.length && match(i, j + 1));
    return j < segs.length && segment(pattern[i], segs[j]) && match(i + 1, j + 1);
  };
  return match(0, 0);
}

function escapeRegex(c: string): string {
  return c.replace(/[\\^$.|+()[\]{}]/g, '\\$&');
}

/**
 * Whether a repo-rel file matches a tsconfig `include` pattern (repo-rel too) the way tsc's file matcher reads it: a last segment with no `.`, `*` or `?` names a directory and matches everything under it; a pattern ending in `**` matches nothing (tsc rejects it); `*` and `?` stay within a segment and `**` spans any number of segments, but a wildcard that opens a segment, and every segment `**` spans, never matches a name starting with `.`, no wildcard matches a `node_modules`, `bower_components` or `jspm_packages` segment, and a `*` in the file name never spans the dot that opens a trailing `.min.js`. A segment written out matches itself, dotted or not.
 */
function includeMatches(pattern: string, file: string): boolean {
  const pat = pattern.split('/').filter((seg) => seg !== '');
  const last = pat.length === 0 ? '' : pat[pat.length - 1];
  if (last === '**') return false;
  if (!/[.*?]/.test(last)) pat.push('**', '*');
  const segs = file.split('/');
  const segment = (p: string, seg: string, isName: boolean): boolean => {
    if (!/[*?]/.test(p)) return p === seg;
    if (SKIPPED_DIRS.has(seg)) return false;
    const star = isName ? '(?:[^./]|\\.(?!min\\.js$))*' : '[^/]*';
    let source = '';
    let rest = p;
    if (rest.startsWith('*')) {
      source = `(?:[^./]${star})?`;
      rest = rest.slice(1);
    } else if (rest.startsWith('?')) {
      source = '[^./]';
      rest = rest.slice(1);
    }
    for (const c of rest) source += c === '*' ? star : c === '?' ? '[^/]' : escapeRegex(c);
    return new RegExp(`^${source}$`).test(seg);
  };
  const spanned = (seg: string): boolean => !seg.startsWith('.') && !SKIPPED_DIRS.has(seg);
  const match = (i: number, j: number): boolean => {
    if (i === pat.length) return j === segs.length;
    if (pat[i] === '**') return match(i + 1, j) || (j < segs.length && spanned(segs[j]) && match(i, j + 1));
    return j < segs.length && segment(pat[i], segs[j], j === segs.length - 1) && match(i + 1, j + 1);
  };
  return match(0, 0);
}

/** Whether an `include` or `exclude` spec climbs out with `..` after a `**`, which tsc rejects (so it matches nothing). */
function dotDotAfterRecursion(spec: string): boolean {
  const at = spec.startsWith('**/') ? 0 : spec.indexOf('/**/');
  if (at === -1) return false;
  const dots = spec.endsWith('/..') ? spec.length : spec.lastIndexOf('/../');
  return dots > at;
}

/** The globs a workspace glob's brace alternatives stand for (`packages/{core,ui}`, nested ones too), as npm's minimatch and pnpm's globber expand them; a brace with no comma or no closing partner is literal. tsconfig `include` and `exclude` have no braces, so only workspace globs go through this. */
function expandBraces(glob: string): string[] {
  const open = glob.indexOf('{');
  if (open === -1) return [glob];
  let depth = 0;
  const commas: number[] = [];
  for (let k = open; k < glob.length; k++) {
    if (glob[k] === ',' && depth === 1) commas.push(k);
    else if (glob[k] === '{') depth++;
    else if (glob[k] === '}' && --depth === 0) {
      if (commas.length === 0) return expandBraces(glob.slice(k + 1)).map((rest) => glob.slice(0, k + 1) + rest);
      const bounds = [open, ...commas, k];
      return bounds.slice(1).flatMap((end, i) => expandBraces(glob.slice(0, open) + glob.slice(bounds[i] + 1, end) + glob.slice(k + 1)));
    }
  }
  return [glob];
}

/** Where the top-level `packages:` key of a pnpm-workspace.yaml holds something {@link pnpmWorkspacePackages} cannot read as a list: a scalar after the key (`packages: apps/*`), a flow list never closed, or an indented line under the key that is no `- item`. undefined when there is no such key or it reads as a list (an empty one included). The reading is unchanged by this; it only says that it is a guess. */
function pnpmPackagesFailure(text: string): { line: number; column: number } | undefined {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const at = lines.findIndex((line) => /^packages\s*:/.test(line));
  if (at === -1) return undefined;
  const inline = lines[at].replace(/^packages\s*:/, '').replace(/(^|\s)#.*$/, '').trim();
  const column = lines[at].indexOf(':') + 2;
  if (inline.startsWith('[')) {
    let joined = inline;
    for (let k = at + 1; !joined.includes(']') && k < lines.length; k++) joined += ` ${lines[k]}`;
    return joined.includes(']') ? undefined : { line: at + 1, column };
  }
  if (inline !== '') return { line: at + 1, column };
  for (let k = at + 1; k < lines.length; k++) {
    if (/^\s*(#.*)?$/.test(lines[k])) continue;
    return /^\s*-\s+/.test(lines[k]) || !/^\s/.test(lines[k]) ? undefined : { line: k + 1, column: 1 };
  }
  return undefined;
}

/** The `packages` globs of a pnpm-workspace.yaml: a block list (`- 'apps/*'`) or a flow list (`['apps/*']`) under a top-level `packages:` key. undefined when the file has no such key (a file holding only settings such as catalogs); pnpm then takes the root alone, and the resolver counts every package under the file's directory, as it does where no workspace is declared. */
function pnpmWorkspacePackages(text: string): string[] | undefined {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const unquote = (raw: string): string => {
    const quoted = /^\s*(['"])(.*?)\1/.exec(raw);
    return quoted !== null ? quoted[2] : raw.replace(/(^|\s)#.*$/, '').trim();
  };
  const at = lines.findIndex((line) => /^packages\s*:/.test(line));
  if (at === -1) return undefined;
  let inline = lines[at].replace(/^packages\s*:/, '').trim();
  if (inline.startsWith('[')) {
    for (let k = at + 1; !inline.includes(']') && k < lines.length; k++) inline += ` ${lines[k]}`;
    return inline.slice(1).split(']')[0].split(',').map(unquote).filter((g) => g !== '');
  }
  const globs: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item === null) break;
    const glob = unquote(item[1]);
    if (glob !== '') globs.push(glob);
  }
  return globs;
}

/**
 * Build the {@link TsResolveDeps} for the files of one source, a caller's view or the disk under the project root. Each tsconfig, package.json and directory lookup is cached for the life of the returned object, which one relation pass owns. The in-repo package index is built on the first bare specifier that reaches package lookup: one walk of the repository that skips `node_modules` (where a workspace package's own symlink lives), dot-directories and any path `isExcluded` names. An excluded tsconfig, jsconfig or package.json is never read: it acts as though it does not exist.
 */
export function makeTsResolveDeps(
  source: FileSource,
  isExcluded?: (repoRelPosix: string) => boolean,
  report?: DiagnosticSink,
): TsResolveDeps {
  // With a report there are two sets of caches, this one and that of `quietTsconfigFor`: what one has read or listed the other takes from here.
  const files = report === undefined ? source : readOnce(source);
  const jsonCache = new Map<string, unknown>();
  const readJson = (repoRel: string): unknown => {
    if (jsonCache.has(repoRel)) return jsonCache.get(repoRel);
    let parsed: unknown;
    let failure: Failure | undefined;
    const text = files.read(repoRel);
    if (text !== undefined) ({ value: parsed, failure } = parseJsoncAt(text, report !== undefined));
    if (text !== undefined && parsed === undefined && path.posix.basename(repoRel) !== 'package.json') {
      parsed = parseRelaxed(text);
      if (parsed !== undefined) failure = undefined;
    }
    const joined = text !== undefined && isRecord(parsed) ? joinedOptions(text) : undefined;
    if (joined !== undefined) parsed = { ...(parsed as Record<string, unknown>), compilerOptions: joined };
    if (failure !== undefined && report !== undefined) reportUnreadable(report, repoRel, failure, 'the aliases and workspace packages it configures are not resolved');
    jsonCache.set(repoRel, parsed);
    return parsed;
  };
  const isFile = (repoRel: string): boolean => {
    return files.isFile(repoRel) && !isExcluded?.(repoRel);
  };
  const dirOf = (repoRelFile: string): string => {
    const d = path.posix.dirname(repoRelFile);
    return d === '.' ? '' : d;
  };
  const ancestors = (fromFile: string): string[] => {
    const out: string[] = [];
    let dir = dirOf(fromFile);
    for (;;) {
      out.push(dir);
      if (dir === '') return out;
      dir = dirOf(dir);
    }
  };

  const packageInDir = new Map<string, TsPackage | undefined>();
  const packageAt = (dir: string): TsPackage | undefined => {
    if (packageInDir.has(dir)) return packageInDir.get(dir);
    const file = dir === '' ? 'package.json' : `${dir}/package.json`;
    const manifest = isFile(file) ? readJson(file) : undefined;
    const pkg = isRecord(manifest) ? { dir, manifest: manifest as PackageManifest } : undefined;
    packageInDir.set(dir, pkg);
    return pkg;
  };

  // Every in-repo package, from one walk of the repository.
  let inRepo: TsPackage[] | undefined;
  const inRepoPackages = (): TsPackage[] => {
    if (inRepo !== undefined) return inRepo;
    inRepo = [];
    const stack: string[] = [''];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      const entries = files.list(dir);
      if (entries === undefined) continue;
      for (const e of entries) {
        const rel = dir === '' ? e.name : `${dir}/${e.name}`;
        if (e.kind === 'dir') {
          if (e.name.startsWith('.') || SKIPPED_DIRS.has(e.name)) continue;
          if (isExcluded?.(rel)) continue;
          stack.push(rel);
        } else if (e.kind === 'file' && e.name === 'package.json') {
          const pkg = packageAt(dir); // undefined for an excluded or unparseable package.json
          if (pkg !== undefined) inRepo.push(pkg);
        }
      }
    }
    return inRepo;
  };
  // The module names the declaration files of the repository declare, from one walk of it, asked only about a specifier with a scheme.
  let declared: string[] | undefined;
  const declaresModule = (specifier: string): boolean => {
    if (declared === undefined) {
      declared = [];
      const stack: string[] = [''];
      while (stack.length > 0) {
        const dir = stack.pop()!;
        for (const e of files.list(dir) ?? []) {
          const rel = dir === '' ? e.name : `${dir}/${e.name}`;
          if (e.kind === 'dir') {
            if (!e.name.startsWith('.') && !SKIPPED_DIRS.has(e.name) && !isExcluded?.(rel)) stack.push(rel);
          } else if (e.kind === 'file' && /\.d\.[cm]?ts$/.test(e.name) && !isExcluded?.(rel)) {
            for (const match of (files.read(rel) ?? '').matchAll(/^[ \t]*declare[ \t]+module[ \t]+(['"])([^'"\r\n]+)\1/gm)) declared.push(match[2]!);
          }
        }
      }
    }
    return declared.some((name) => name !== '*' && matchPattern({ [name]: [] }, specifier) !== undefined);
  };
  const indexByName = (pkgs: TsPackage[]): Map<string, TsPackage | 'ambiguous'> => {
    const byName = new Map<string, TsPackage | 'ambiguous'>();
    for (const pkg of pkgs) {
      const name = pkg.manifest.name;
      if (typeof name !== 'string' || name === '') continue;
      byName.set(name, byName.has(name) ? 'ambiguous' : pkg);
    }
    return byName;
  };
  let everyPackage: Map<string, TsPackage | 'ambiguous'> | undefined;
  const packageIndex = (): Map<string, TsPackage | 'ambiguous'> => (everyPackage ??= indexByName(inRepoPackages()));

  // The workspace a directory declares: the `packages` of its pnpm-workspace.yaml (with none listed, every package under it counts, as where nothing is declared), else its package.json `workspaces` (an array, or yarn's `{ packages }`). undefined when it declares none.
  const declaredAt = new Map<string, string[] | undefined>();
  const workspaceGlobs = (dir: string): string[] | undefined => {
    if (declaredAt.has(dir)) return declaredAt.get(dir);
    let globs: string[] | undefined;
    const pnpm = dir === '' ? 'pnpm-workspace.yaml' : `${dir}/pnpm-workspace.yaml`;
    if (isFile(pnpm)) {
      // unreadable: read as a file with no packages list
      const text = files.read(pnpm) ?? '';
      const unreadable = report === undefined ? undefined : pnpmPackagesFailure(text);
      if (report !== undefined && unreadable !== undefined) reportUnreadable(report, pnpm, unreadable, 'its packages list is not read as written');
      globs = pnpmWorkspacePackages(text) ?? ['**'];
    } else {
      const field = packageAt(dir)?.manifest.workspaces;
      const list = isRecord(field) ? field.packages : field;
      if (Array.isArray(list)) globs = list.filter((g): g is string => typeof g === 'string');
    }
    declaredAt.set(dir, globs);
    return globs;
  };
  // Whether a directory is a member of the workspace rooted at `root`: the root itself, or a directory a positive glob matches and no `!` glob does, braces expanded.
  const isMemberDir = (root: string, globs: string[], dir: string): boolean => {
    if (dir === root) return true;
    if (root !== '' && !dir.startsWith(`${root}/`)) return false;
    const rel = root === '' ? dir : dir.slice(root.length + 1);
    const include = globs.filter((g) => !g.startsWith('!')).flatMap(expandBraces);
    const exclude = globs.filter((g) => g.startsWith('!')).flatMap((g) => expandBraces(g.slice(1)));
    return include.some((g) => globMatches(g, rel)) && !exclude.some((g) => globMatches(g, rel));
  };
  // The members of the workspace rooted at `root`, by name.
  const membersAt = new Map<string, Map<string, TsPackage | 'ambiguous'>>();
  const workspaceMembers = (root: string, globs: string[]): Map<string, TsPackage | 'ambiguous'> => {
    const cached = membersAt.get(root);
    if (cached !== undefined) return cached;
    const members = inRepoPackages().filter((pkg) => isMemberDir(root, globs, pkg.dir));
    const index = indexByName(members);
    membersAt.set(root, index);
    return index;
  };

  // tsconfig chain: the resolved view of one config file (its own options merged over its
  // `extends` chain). `null` marks a file being resolved, so an `extends` cycle reads as
  // unknown instead of recursing forever.
  const configCache = new Map<string, LoadedConfig | 'unknown' | null>();
  const resolveExtends = (configFile: string, ext: string): string | 'unknown' | undefined => {
    const fromDir = dirOf(configFile);
    // tsc resolves `.` and `..` as a directory, as it resolves a package: the `tsconfig` field of its package.json, else its tsconfig.json.
    if (ext === '.' || ext === '..') {
      const dir = joinUnder(fromDir, ext);
      if (dir === undefined) return 'unknown';
      const field = packageAt(dir)?.manifest.tsconfig;
      const named = typeof field === 'string' ? joinUnder(dir, field) : undefined;
      const cands = [...(named === undefined ? [] : [named, `${named}.json`, `${named}/tsconfig.json`]), joinUnder(dir, 'tsconfig.json')!];
      return cands.find(isFile) ?? 'unknown';
    }
    // Any other path names a file, with or without `.json`; a directory is TS6053.
    if (ext.startsWith('.') || ext.startsWith('/')) {
      if (ext.startsWith('/')) return 'unknown';
      const joined = joinUnder(fromDir, ext);
      if (joined === undefined || joined === '') return 'unknown';
      for (const cand of [joined, `${joined}.json`]) if (isFile(cand)) return cand;
      return 'unknown'; // a relative base that is not there: its options are unknowable
    }
    // A package base (`@tsconfig/node20/tsconfig.json`, `@acme/tsconfig`): an in-repo package first, bound by rule 4c as a bare import from the config would be (tsc reads it from node_modules, where the package manager links only members and local dependencies, so a fixture with the name is never it), then an installed one under an ancestor node_modules. A package whose package.json has `exports` (tsc 5.0+) is read through them alone, and one that names no file there passes the lookup on to the next node_modules up, as tsc does.
    const split = splitPackageSpecifier(ext);
    if (split !== undefined) {
      const [name, sub] = split;
      const local = packageNamed(name, configFile);
      const roots: string[] = [];
      if (local !== undefined && local !== 'ambiguous') roots.push(local.dir);
      for (const d of ancestors(fromDir === '' ? 'x' : `${fromDir}/x`)) roots.push(d === '' ? `node_modules/${name}` : `${d}/node_modules/${name}`);
      for (const root of roots) {
        const pkg = packageAt(root);
        if (pkg?.manifest.exports) {
          const exported = exportedConfig(pkg, sub, isFile);
          if (exported !== undefined) return exported;
          continue;
        }
        const cands: string[] = [];
        if (sub === '.') {
          // The package's `tsconfig` field names the base config; without it (or when it names no file) the package's own tsconfig.json is read.
          const field = pkg?.manifest.tsconfig;
          const named = typeof field === 'string' ? joinUnder(root, field) : undefined;
          if (named !== undefined) cands.push(named, `${named}.json`, `${named}/tsconfig.json`);
          const own = joinUnder(root, 'tsconfig.json');
          if (own !== undefined) cands.push(own);
        } else {
          const target = joinUnder(root, sub);
          if (target !== undefined) {
            cands.push(target, `${target}.json`);
            // A subpath that is a directory with a package.json of its own: that file's `tsconfig` field names the config, as tsc reads it for a package root; without it (or when it names no file) the directory's tsconfig.json is read.
            const field = packageAt(target)?.manifest.tsconfig;
            const named = typeof field === 'string' ? joinUnder(target, field) : undefined;
            if (named !== undefined) cands.push(named, `${named}.json`, `${named}/tsconfig.json`);
            cands.push(`${target}/tsconfig.json`);
          }
        }
        for (const cand of cands) if (isFile(cand)) return cand;
      }
    }
    // Not installed: a published preset (the only kind a repository extends without
    // vendoring). Those set compiler flags, not `paths`/`baseUrl`, so it contributes none of these; the module settings it sets are unknown (see `loadConfig`).
    return undefined;
  };
  // `${configDir}` (TypeScript 5.5) is the directory of the tsconfig in effect for the file — the leaf of the chain, not the base that spells it. A value using it is rewritten to a repo-root-anchored path (leading '/'), which `joinConfigPath` reads.
  const withConfigDir = (p: string, leafDir: string): string =>
    p.includes('${configDir}') ? `/${p.split('${configDir}').join(leafDir === '' ? '.' : leafDir)}` : p;
  // `files`, `include` and `exclude` as one config spells them, repo-rel: each resolves from the config's own directory, and an `include` or `exclude` spec tsc rejects (a `..` after `**`) is dropped.
  const ownLists = (json: Record<string, unknown>, dir: string, leafDir: string): Pick<LoadedConfig, 'files' | 'include' | 'exclude'> => {
    const out: Pick<LoadedConfig, 'files' | 'include' | 'exclude'> = {};
    for (const field of ['files', 'include', 'exclude'] as const) {
      const list = json[field];
      if (!Array.isArray(list)) continue;
      out[field] = list
        .filter((p): p is string => typeof p === 'string' && (field === 'files' || !dotDotAfterRecursion(p)))
        .map((p) => joinConfigPath(dir, withConfigDir(p, leafDir)))
        .filter((p): p is string => p !== undefined);
    }
    return out;
  };
  const loadConfig = (file: string, leafDir: string): LoadedConfig | 'unknown' => {
    const key = `${file}\n${leafDir}`;
    const cached = configCache.get(key);
    if (cached === null) return 'unknown';
    if (cached !== undefined) return cached;
    configCache.set(key, null);
    const result = ((): LoadedConfig | 'unknown' => {
      const json = readJson(file);
      if (!isRecord(json)) return 'unknown';
      const dir = dirOf(file);
      let merged: LoadedConfig = {};
      const bases = Array.isArray(json.extends) ? json.extends : [json.extends];
      for (const base of bases) {
        // tsc reports a `null` base and reads on without it.
        if (base === undefined || base === null) continue;
        if (typeof base !== 'string') return 'unknown';
        const baseFile = resolveExtends(file, base);
        if (baseFile === 'unknown') return 'unknown';
        if (baseFile === undefined) {
          // A preset that is installed, not committed: what it sets is unknown until a later base or this config sets it.
          merged.module = merged.moduleResolution = merged.target = UNREAD_SETTING;
          merged.customConditionsUnknown = true;
          continue;
        }
        const inherited = loadConfig(baseFile, leafDir);
        if (inherited === 'unknown') return 'unknown';
        merged = { ...merged, ...inherited };
      }
      const options = json.compilerOptions ?? undefined;
      if (options !== undefined && !isRecord(options)) return 'unknown';
      // `null` unsets an option. It stays as a key, so that it also covers an earlier entry of an `extends` list.
      for (const field of PROJECT_OPTIONS) if (options?.[field] === null) merged[field] = undefined;
      if (options?.customConditions === null) merged.customConditionsUnknown = false;
      if (options !== undefined && typeof options.baseUrl === 'string') {
        const base = joinConfigPath(dir, withConfigDir(options.baseUrl, leafDir));
        if (base === undefined) return 'unknown';
        merged.baseUrl = base;
      }
      if (options !== undefined && options.paths !== undefined && options.paths !== null) {
        if (!isRecord(options.paths)) return 'unknown';
        const map: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(options.paths)) {
          if (!Array.isArray(v) || v.some((s) => typeof s !== 'string')) return 'unknown';
          map[k] = (v as string[]).map((p) => withConfigDir(p, leafDir));
        }
        merged.paths = { base: dir, map };
      }
      // tsc reads these enum options case-insensitively; a value of another type is unset, as tsc then takes the default.
      for (const field of ['moduleResolution', 'module', 'target'] as const) {
        const value = options?.[field];
        if (typeof value === 'string') merged[field] = value.toLowerCase();
      }
      const custom = options?.customConditions;
      if (Array.isArray(custom)) {
        merged.customConditions = custom.filter((c): c is string => typeof c === 'string');
        merged.customConditionsUnknown = false;
      }
      const suffixes = options?.moduleSuffixes;
      if (Array.isArray(suffixes)) merged.moduleSuffixes = suffixes.length === 0 ? undefined : suffixes.filter((x): x is string => typeof x === 'string');
      const roots = options?.rootDirs;
      if (Array.isArray(roots)) {
        merged.rootDirs = roots
          .filter((x): x is string => typeof x === 'string')
          .map((x) => joinConfigDir(dir, withConfigDir(x, leafDir)))
          .filter((x): x is string => x !== undefined)
          .map((x) => (x === '.' ? '' : x));
      }
      // `outDir` and `declarationDir` resolve from the config that sets them, like every path option; one outside the repository excludes nothing in it.
      for (const field of ['outDir', 'declarationDir'] as const) {
        const value = options?.[field];
        if (typeof value !== 'string') continue;
        const at = joinConfigDir(dir, withConfigDir(value, leafDir));
        if (at === undefined) delete merged[field];
        else merged[field] = at;
      }
      // `rootDir` resolves like them; one outside the repository is kept as null: no source in the repository is under it.
      if (typeof options?.rootDir === 'string') merged.rootDir = joinConfigDir(dir, withConfigDir(options.rootDir, leafDir)) ?? null;
      for (const field of ['allowJs', 'checkJs', 'noEmit'] as const) {
        const value = options?.[field];
        if (typeof value === 'boolean') merged[field] = value;
      }
      // A base's `files`, `include` or `exclude` list is inherited whole unless the inheriting config sets its own.
      return { ...merged, ...ownLists(json, dir, leafDir) };
    })();
    configCache.set(key, result);
    return result;
  };

  // Whether a config's project holds a file, as tsc reads `files`, `include` and `exclude`: a listed file always; otherwise an `include` match (tsc's matcher, {@link includeMatches}) that no `exclude` pattern matches. With neither `files` nor `include` set, `include` is everything under the config's directory; with only `files` set, it is nothing. With no `exclude` anywhere in the chain, `outDir` and `declarationDir` are excluded. An exclude pattern also covers everything under a directory it matches, the config's own directory included. Extensions are not filtered: a project holds whatever its compiler (tsc, vue-tsc, svelte-check) accepts.
  const holds = (config: LoadedConfig, configDir: string, file: string): boolean => {
    if (config.files?.includes(file)) return true;
    const include = config.include ?? (config.files === undefined ? [configDir === '' ? '**/*' : `${configDir}/**/*`] : []);
    if (!include.some((p) => includeMatches(p, file))) return false;
    const exclude = config.exclude ?? [config.outDir, config.declarationDir].filter((d): d is string => d !== undefined);
    const segs = file.split('/');
    return !exclude.some((p) => p === '' || segs.some((_, k) => globMatches(p, segs.slice(0, k + 1).join('/'))));
  };
  // The configs a tsconfig's own `references` name (never inherited): a config file, or a directory holding a tsconfig.json. A reference naming neither is skipped, as tsserver skips it.
  const referencesOf = (file: string): string[] => {
    const json = readJson(file);
    const refs = isRecord(json) && Array.isArray(json.references) ? json.references : [];
    const out: string[] = [];
    for (const ref of refs) {
      const target = isRecord(ref) && typeof ref.path === 'string' ? joinUnder(dirOf(file), ref.path) : undefined;
      if (target === undefined) continue;
      const found = [target, target === '' ? 'tsconfig.json' : `${target}/tsconfig.json`].find(isFile);
      if (found !== undefined) out.push(found);
    }
    return out;
  };
  // `paths` resolve from the directory of the config that declares them unless a `baseUrl` is in effect (TypeScript 4.1+).
  const view = (config: LoadedConfig): TsPathConfig => ({
    ...(config.baseUrl !== undefined ? { baseUrl: config.baseUrl } : {}),
    ...(config.moduleResolution !== undefined ? { moduleResolution: config.moduleResolution } : {}),
    ...(config.module !== undefined ? { module: config.module } : {}),
    ...(config.target !== undefined ? { target: config.target } : {}),
    ...(config.customConditions !== undefined ? { customConditions: config.customConditions } : {}),
    ...(config.customConditionsUnknown === true ? { customConditionsUnknown: true } : {}),
    ...(config.paths !== undefined ? { paths: { base: config.baseUrl ?? config.paths.base, map: config.paths.map } } : {}),
    ...(config.moduleSuffixes !== undefined ? { moduleSuffixes: config.moduleSuffixes } : {}),
    ...(config.rootDirs !== undefined ? { rootDirs: config.rootDirs } : {}),
  });
  // Whether a referenced config whose options cannot be read may hold a file. tsc reads such a config without the bases it cannot read (a generated base absent from the commit), so it holds what the `files` and `include` of the configs in its chain it can read name, or by default what lies under its own directory; here its own directory always counts and every `exclude` is ignored, so the answer errs towards holding, which is towards silence. A referenced config that does not parse may hold anything.
  const mayHold = (file: string, fromFile: string): boolean => {
    const dir = dirOf(file);
    if (dir === '' || fromFile.startsWith(`${dir}/`)) return true;
    const seen = new Set<string>();
    const names = (cfg: string): boolean => {
      if (seen.has(cfg)) return false;
      seen.add(cfg);
      const json = readJson(cfg);
      if (!isRecord(json)) return cfg === file;
      const own = ownLists(json, dirOf(cfg), dir);
      if (own.files?.includes(fromFile) || own.include?.some((p) => includeMatches(p, fromFile))) return true;
      const bases = json.extends === undefined ? [] : Array.isArray(json.extends) ? json.extends : [json.extends];
      return bases.some((base) => {
        const baseFile = typeof base === 'string' ? resolveExtends(cfg, base) : undefined;
        return baseFile !== undefined && baseFile !== 'unknown' && names(baseFile);
      });
    };
    return names(file);
  };
  // The options in effect for a file whose nearest config is `file`. A solution-style config (one with `references` whose own project does not hold the file, as `files: []` holds nothing) defers to the referenced config that holds it, searched through the whole reference tree as tsserver searches it (below): the first that holds it; when one met before it cannot be read and may hold the file, 'unknown'; when none holds it, the nearest config's own options.
  const configInEffect = (file: string, fromFile: string): TsPathConfig | 'unknown' => {
    const own = loadConfig(file, dirOf(file));
    if (own === 'unknown') return 'unknown';
    const references = referencesOf(file);
    if (references.length === 0 || holds(own, dirOf(file), fromFile)) return view(own);
    const seen = new Set([file]);
    // The first referenced project that holds the file serves it, in tsserver's order (`forEachResolvedProjectReferenceProjectLoad`): a config's direct references in the order of `references`, then the same search through the references of each of them in turn, one whole subtree before the next. A config already met is not met again. An unreadable config that may hold the file, met before any that does, leaves the answer unknown.
    const search = (refs: string[]): TsPathConfig | 'unknown' | undefined => {
      const children: string[] = [];
      for (const ref of refs) {
        if (seen.has(ref)) continue;
        seen.add(ref);
        const loaded = loadConfig(ref, dirOf(ref));
        if (loaded === 'unknown') {
          if (mayHold(ref, fromFile)) return 'unknown';
        } else if (holds(loaded, dirOf(ref), fromFile)) return view(loaded);
        children.push(ref);
      }
      for (const child of children) {
        const found = search(referencesOf(child));
        if (found !== undefined) return found;
      }
      return undefined;
    };
    return search(references) ?? view(own);
  };

  const nearestConfigByDir = new Map<string, string | undefined>();
  const configByFile = new Map<string, TsPathConfig | 'unknown' | undefined>();
  const tsconfigFor = (fromFile: string): TsPathConfig | 'unknown' | undefined => {
    // A Vue or Svelte component reads jsconfig.json as a JavaScript file does: its language tools (Volar, svelte-check) take the nearest tsconfig.json or jsconfig.json.
    const isJs = /\.(?:[cm]?js|jsx|vue|svelte)$/i.test(fromFile);
    const kind = isJs ? 'js' : 'ts';
    const fileKey = `${kind}\n${fromFile}`;
    if (configByFile.has(fileKey)) return configByFile.get(fileKey);
    const dirKey = `${kind}\n${dirOf(fromFile)}`;
    if (!nearestConfigByDir.has(dirKey)) {
      const names = isJs ? ['tsconfig.json', 'jsconfig.json'] : ['tsconfig.json'];
      let nearest: string | undefined;
      for (const dir of ancestors(fromFile)) {
        nearest = names.map((nm) => (dir === '' ? nm : `${dir}/${nm}`)).find(isFile);
        if (nearest !== undefined) break;
      }
      nearestConfigByDir.set(dirKey, nearest);
    }
    const nearest = nearestConfigByDir.get(dirKey);
    const found = nearest === undefined ? undefined : configInEffect(nearest, fromFile);
    configByFile.set(fileKey, found);
    return found;
  };

  const nearestPackage = (fromFile: string): TsPackage | undefined => {
    for (const dir of ancestors(fromFile)) {
      const pkg = packageAt(dir);
      if (pkg !== undefined) return pkg;
    }
    return undefined;
  };

  // The package whose dependencies a file sees: the nearest package.json that names a package, declares dependencies or declares a workspace. One that does none of these (a `{"type": "module"}` marker) installs nothing, so the files under it see the dependencies of the package around it.
  const dependencyOwner = (fromFile: string): TsPackage | undefined => {
    for (const dir of ancestors(fromFile)) {
      const pkg = packageAt(dir);
      if (pkg === undefined) continue;
      const { manifest } = pkg;
      if (typeof manifest.name === 'string' || manifest.workspaces !== undefined || DEPENDENCY_FIELDS.some((f) => manifest[f] !== undefined)) return pkg;
    }
    return undefined;
  };

  // Rule 4c. A package resolves its own name through its `exports` before anything else, as Node and TypeScript self-reference; a local spec in the importer's own package.json is what the package manager links under that name; otherwise the workspace declarations above the importer decide which in-repo packages are linked by name at all.
  const packageNamed = (name: string, fromFile: string): TsPackage | 'ambiguous' | undefined => {
    // Self-reference reads the package scope, the nearest package.json (a marker included, as Node reads it), and only one with `exports` resolves its own name.
    const scope = nearestPackage(fromFile);
    if (scope !== undefined && scope.manifest.name === name && scope.manifest.exports !== undefined && scope.manifest.exports !== null) return scope;
    let lookup = name;
    const own = dependencyOwner(fromFile);
    const field = own === undefined ? undefined : DEPENDENCY_FIELDS.map((f) => own.manifest[f]).find((d) => isRecord(d) && Object.hasOwn(d, name));
    const spec = isRecord(field) ? field[name] : undefined;
    if (own !== undefined && typeof spec === 'string') {
      const local = /^(?:file|link|portal):(.*)$/.exec(spec) ?? /^workspace:(\.{1,2}(?:\/.*)?)$/.exec(spec) ?? BARE_PATH_SPEC.exec(spec);
      if (local !== null) {
        // A relative path inside the repository; an absolute or home path is outside it.
        const dir = /^(?:[/~\\]|[A-Za-z]:)/.test(local[1]) ? undefined : joinUnder(own.dir, local[1].replace(/\/+$/, ''));
        return dir === undefined ? undefined : packageAt(dir);
      }
      const alias = /^workspace:((?:@[^/@]+\/)?[^/@]+)@/.exec(spec);
      if (alias !== null) lookup = alias[1];
    }
    // The nearest workspace declaration above the importer, then each enclosing one while the declaring directory is a member of it: npm and pnpm install a member from the enclosing root and ignore its own declaration, and yarn links nested worktrees into one project, so the enclosing members are linked too. A name two of them bind to different packages is ambiguous (npm takes the enclosing one, yarn refuses the pair). A declaration that is no member of the one above is a project installed on its own, whose node_modules may hold a registry package under any name, so nothing above it is looked at.
    let found: TsPackage | 'ambiguous' | undefined;
    let declared: string | undefined;
    const workspaces: Array<{ root: string; globs: string[] }> = [];
    for (const dir of ancestors(fromFile)) {
      const globs = workspaceGlobs(dir);
      if (globs === undefined) continue;
      if (declared !== undefined && !isMemberDir(dir, globs, declared)) break;
      const hit = workspaceMembers(dir, globs).get(lookup);
      if (hit !== undefined && found !== undefined && hit !== found) return 'ambiguous';
      found ??= hit;
      declared = dir;
      workspaces.push({ root: dir, globs });
    }
    if (declared === undefined) return packageIndex().get(lookup);
    // A member declared by a range (not `workspace:`, not a local path) is linked only where the package manager links by range; otherwise the install takes it from the registry. A peer dependency is not installed by the package that declares it (yarn 1 never installs peers, npm 7 and later and pnpm with auto-install-peers install them by rules of their own), so a member declared only as a peer stays bound, as before.
    if (found !== undefined && found !== 'ambiguous' && typeof spec === 'string' && !spec.startsWith('workspace:') && field !== own!.manifest.peerDependencies && linksByRange(declared, spec, found) === false) return undefined;
    // pnpm links a member only into the node_modules of a project that declares it, and the lookup of Node and TypeScript walks the node_modules of every directory above the file: with no project above the file declaring the name, nothing is linked under it. A project is the root of a workspace met above or one of its members; a package.json of any other directory is installed by nobody. npm and yarn link every workspace at the root, so there a declaration decides nothing, and under an unknown manager the member stays bound, as before.
    if (found !== undefined && found !== 'ambiguous' && managerAt(declared)?.name === 'pnpm' && !pnpmMayHoist(declared, name, managerAt(declared)!)) {
      const declares = (dir: string): boolean => {
        const manifest = packageAt(dir)?.manifest;
        if (manifest === undefined || !workspaces.some((w) => isMemberDir(w.root, w.globs, dir))) return false;
        return DEPENDENCY_FIELDS.some((f) => isRecord(manifest[f]) && Object.hasOwn(manifest[f], name));
      };
      const above = ancestors(fromFile);
      if (!above.slice(0, above.indexOf(declared) + 1).some(declares)) return undefined;
    }
    return found;
  };

  // The package manager that installs the workspace rooted at `root`: the root package.json's `packageManager` (`pnpm@9.11.0`), else the one lockfile kind the root holds. undefined when neither says, when several lockfile kinds are there, or for a manager whose linking Runes does not read (bun). `major` is the pnpm or yarn major version where it is known; for pnpm with only a lockfile, `lockfileVersion` 9 and later is written by pnpm 9 and later (`major: 9` stands for "9 or later", `minor` unknown) and an earlier one by pnpm 8 or earlier (`major: 8`).
  type Manager = { name: 'npm' | 'pnpm' | 'yarn'; major?: number; minor?: number; exact: boolean };
  const managers = new Map<string, Manager | undefined>();
  // Whether the `.yarnrc.yml` of the workspace rooted at `root` turns `enableTransparentWorkspaces` off.
  const transparentOffAt = new Map<string, boolean>();
  const transparentOff = (root: string): boolean => {
    let off = transparentOffAt.get(root);
    if (off === undefined) {
      const yarnrc = root === '' ? '.yarnrc.yml' : `${root}/.yarnrc.yml`;
      off = isFile(yarnrc) && /^enableTransparentWorkspaces\s*:\s*['"]?false['"]?\s*(?:#.*)?$/m.test(files.read(yarnrc) ?? '');
      transparentOffAt.set(root, off);
    }
    return off;
  };
  const managerAt = (root: string): Manager | undefined => {
    if (managers.has(root)) return managers.get(root);
    const at = (file: string): string => (root === '' ? file : `${root}/${file}`);
    let manager: Manager | undefined;
    const field = packageAt(root)?.manifest.packageManager;
    const declaredManager = typeof field === 'string' ? /^(npm|pnpm|yarn|bun)@(\d+)(?:\.(\d+))?/.exec(field) : null;
    if (declaredManager !== null) {
      if (declaredManager[1] !== 'bun') manager = { name: declaredManager[1] as Manager['name'], major: Number(declaredManager[2]), ...(declaredManager[3] !== undefined ? { minor: Number(declaredManager[3]) } : {}), exact: true };
    } else {
      const kinds = [
        isFile(at('pnpm-lock.yaml')) ? 'pnpm' : undefined,
        isFile(at('package-lock.json')) || isFile(at('npm-shrinkwrap.json')) ? 'npm' : undefined,
        isFile(at('yarn.lock')) ? 'yarn' : undefined,
        isFile(at('bun.lock')) || isFile(at('bun.lockb')) ? 'bun' : undefined,
      ].filter((k) => k !== undefined);
      if (kinds.length === 1 && kinds[0] === 'pnpm') {
        const version = /^lockfileVersion:\s*['"]?(\d+)/m.exec(files.read(at('pnpm-lock.yaml')) ?? '');
        manager = { name: 'pnpm', ...(version !== null ? { major: Number(version[1]) >= 9 ? 9 : 8 } : {}), exact: false };
      } else if (kinds.length === 1 && kinds[0] === 'yarn') {
        // yarn 2 and later write `__metadata:` into yarn.lock and read .yarnrc.yml; yarn 1 does neither.
        manager = { name: 'yarn', major: isFile(at('.yarnrc.yml')) || /^__metadata:/m.test(files.read(at('yarn.lock')) ?? '') ? 2 : 1, exact: false };
      } else if (kinds.length === 1 && kinds[0] === 'npm') manager = { name: 'npm', exact: false };
    }
    managers.set(root, manager);
    return manager;
  };
  // pnpm's `link-workspace-packages` for the workspace rooted at `root`: true (also `deep`), false, or undefined when it cannot be known. pnpm 9 turned its default from true to false ("link-workspace-packages: disabled by default", pnpm 9.0.0 changelog); pnpm up to 10 reads it from .npmrc and pnpm 10.6 and later also as `linkWorkspacePackages` in pnpm-workspace.yaml ("pnpm-workspace.yaml can now hold all the settings that .npmrc accepts", 10.6.0), and pnpm 11 reads only auth and registry settings from .npmrc (11.0.0). Two places that apply and disagree leave it unknown.
  const pnpmLinksByRange = (root: string, manager: Manager): boolean | undefined => {
    const at = (file: string): string => (root === '' ? file : `${root}/${file}`);
    const { major, minor, exact } = manager;
    const readsYaml = major === undefined || !exact || major > 10 || (major === 10 && minor !== undefined && minor >= 6);
    const readsNpmrc = major === undefined || !exact || major < 11;
    const settingOf = (text: string | undefined, pattern: RegExp): boolean | undefined => {
      const value = text === undefined ? undefined : pattern.exec(text)?.[1].toLowerCase();
      return value === undefined ? undefined : value !== 'false';
    };
    const values = [
      readsYaml ? settingOf(isFile(at('pnpm-workspace.yaml')) ? files.read(at('pnpm-workspace.yaml')) : undefined, /^linkWorkspacePackages\s*:\s*['"]?(true|false|deep)['"]?\s*(?:#.*)?$/m) : undefined,
      readsNpmrc ? settingOf(isFile(at('.npmrc')) ? files.read(at('.npmrc')) : undefined, /^\s*link-workspace-packages\s*=\s*['"]?(true|false|deep)['"]?\s*$/m) : undefined,
    ].filter((v) => v !== undefined);
    if (values.length > 0) return values.every((v) => v === values[0]) ? values[0] : undefined;
    return major === undefined ? undefined : major < 9;
  };
  // Whether pnpm may link a member named `name` into the node_modules of the workspace root although the root does not declare it. pnpm hoists the dependencies of every project there, workspace members among them (`hoistWorkspacePackages`, on by default), when `shamefully-hoist` is on, when the linker is `hoisted`, or for the names a `public-hoist-pattern` matches; before pnpm 10 that pattern defaulted to `*eslint*` and `*prettier*`. The settings are read from .npmrc and pnpm-workspace.yaml, whichever the version reads; a pattern that is set is not matched against the name, it leaves the answer open.
  const pnpmMayHoist = (root: string, name: string, manager: Manager): boolean => {
    const at = (file: string): string => (root === '' ? file : `${root}/${file}`);
    const text = (file: string): string => (isFile(at(file)) ? (files.read(at(file)) ?? '') : '');
    if (/^\s*(?:shamefully-hoist\s*=\s*['"]?true|node-linker\s*=\s*['"]?hoisted|public-hoist-pattern(?:\[\])?\s*=)/m.test(text('.npmrc'))) return true;
    if (/^(?:shamefullyHoist\s*:\s*['"]?true|nodeLinker\s*:\s*['"]?hoisted|publicHoistPattern\s*:)/m.test(text('pnpm-workspace.yaml'))) return true;
    return (manager.major === undefined || manager.major < 10) && /eslint|prettier/.test(name);
  };
  // Whether the package manager of the workspace rooted at `root` links `member` for a dependency declared as `spec` (a range or a tag, not `workspace:` and not a local path): false when it installs that dependency from the registry, undefined when the manager is not known (the member stays bound, as before). npm's arborist links a workspace when "the workspace node will satisfy the edge", `*` and the empty spec always, a range by `semver.satisfies(version, range, true)`, a tag never (it is valid only with a registry resolution). pnpm links by range only with link-workspace-packages on, and then picks by `resolveWorkspaceRange`: `*`, `^`, `~` and the empty spec match any version, a tag matches as `*` does, a range as `semver.maxSatisfying(versions, range, { loose: true })`. yarn 2 and later accept a pure semver range when `enableTransparentWorkspaces` (default true) is on and the workspace has a version (`Workspace.accepts`); yarn 1 links when `semver.satisfies(workspace version, range)`. Any other spec (`npm:` aliases, URLs, git) is never the member.
  const linksByRange = (root: string, spec: string, member: TsPackage): boolean | undefined => {
    const manager = managerAt(root);
    if (manager === undefined) return undefined;
    const raw = typeof member.manifest.version === 'string' ? member.manifest.version : undefined;
    const trimmed = spec.trim();
    const satisfied = raw === undefined ? undefined : satisfiesRange(raw, trimmed);
    const isTag = /^[A-Za-z][\w.-]*$/.test(trimmed) && satisfiesRange('0.0.0', trimmed) === undefined;
    if (manager.name === 'pnpm') {
      const links = pnpmLinksByRange(root, manager);
      if (links !== true) return links;
      if (trimmed === '' || trimmed === '*' || trimmed === '^' || trimmed === '~' || isTag) return true;
      return raw === trimmed || satisfied === true;
    }
    if (manager.name === 'npm') return trimmed === '' || trimmed === '*' || satisfied === true;
    if (manager.major !== undefined && manager.major >= 2 && transparentOff(root)) return false;
    return satisfied === true;
  };

  // The tsconfigs a package builds with: `tsconfig.json` and every `tsconfig.*.json` directly in its directory. 'unknown' when one of them cannot be read, since it may be the one that writes the output asked about.
  const projectsIn = new Map<string, Array<{ file: string; config: LoadedConfig }> | 'unknown'>();
  const projectsOf = (pkgDir: string): Array<{ file: string; config: LoadedConfig }> | 'unknown' => {
    const cached = projectsIn.get(pkgDir);
    if (cached !== undefined) return cached;
    let found: Array<{ file: string; config: LoadedConfig }> | 'unknown' = [];
    const names = (files.list(pkgDir) ?? []).filter((e) => e.kind === 'file' && /^tsconfig(?:\..+)?\.json$/.test(e.name)).map((e) => e.name);
    for (const name of names.sort()) {
      const file = pkgDir === '' ? name : `${pkgDir}/${name}`;
      if (!isFile(file)) continue;
      const config = loadConfig(file, pkgDir);
      if (config === 'unknown') {
        found = 'unknown';
        break;
      }
      found.push({ file, config });
    }
    projectsIn.set(pkgDir, found);
    return found;
  };
  // The source root tsc computed before TypeScript 6 for a config with no `rootDir`: the longest common directory of the non-declaration files the project holds. undefined when it cannot be known from the config's own directory (a `files` or `include` entry reaches outside it); null when the project holds no source there, so it writes no output.
  const commonRoots = new Map<string, string | null | undefined>();
  const commonRoot = (file: string, config: LoadedConfig): string | null | undefined => {
    if (commonRoots.has(file)) return commonRoots.get(file);
    const configDir = dirOf(file);
    const inside = (p: string): boolean => configDir === '' || p === configDir || p.startsWith(`${configDir}/`);
    let common: string[] | undefined;
    const knowable = [...(config.files ?? []), ...(config.include ?? [])].every(inside);
    if (knowable) {
      const stack: string[] = [configDir];
      while (stack.length > 0) {
        const dir = stack.pop()!;
        for (const e of files.list(dir) ?? []) {
          const rel = dir === '' ? e.name : `${dir}/${e.name}`;
          if (isExcluded?.(rel)) continue;
          if (e.kind === 'dir') {
            if (!e.name.startsWith('.') && !SKIPPED_DIRS.has(e.name)) stack.push(rel);
            continue;
          }
          const compiled = e.kind === 'file' && !DECLARATION_FILE.test(e.name) && (COMPILED_TS.test(e.name) || (allowsJs(config) && COMPILED_JS.test(e.name)));
          if (!compiled || !holds(config, configDir, rel)) continue;
          const segs = dir === '' ? [] : dir.split('/');
          if (common === undefined) common = segs;
          else {
            let k = 0;
            while (k < common.length && k < segs.length && common[k] === segs[k]) k++;
            common = common.slice(0, k);
          }
        }
      }
    }
    const root = common !== undefined ? common.join('/') : knowable ? null : undefined;
    commonRoots.set(file, root);
    return root;
  };
  const allowsJs = (config: LoadedConfig): boolean => config.allowJs ?? config.checkJs ?? false;
  // A package entry under a tsconfig's `outDir` (a declaration under its `declarationDir` when that is set), mapped back to the source it is emitted from, as the compiler maps the output of a referenced project. The root is the config's `rootDir`; without one it is what the compiler computes, which differs by version (the common directory of the project's sources before TypeScript 6, the config's directory from 6 on), so both are tried. A config that sets `noEmit` or holds no source writes no output and is not asked. A reading counts when it names a file the project holds, and every reading of every config that counts must name the same file. A `.mjs`, `.d.mts`, `.cjs` or `.d.cts` entry with no `.mts` or `.cts` source is read as a bundler's build of the `.ts` or `.tsx` source of that name. An entry with no extension is read as `<entry>.js`, then `<entry>/index.js`.
  const sourceOfOutput = (pkgDir: string, target: string, exists: (repoRelPosix: string) => boolean): string | typeof SOURCES_DISAGREE | undefined => {
    const projects = projectsOf(pkgDir);
    if (projects === 'unknown' || projects.length === 0) return undefined;
    const known = OUTPUT_SOURCES.some((o) => target.endsWith(o.suffix));
    for (const output of known ? [target] : [`${target}.js`, `${target}/index.js`]) {
      const kind = OUTPUT_SOURCES.find((o) => output.endsWith(o.suffix))!;
      const stem = output.slice(0, -kind.suffix.length);
      const hits = new Set<string>();
      for (const { file, config } of projects) {
        const out = kind.declaration ? (config.declarationDir ?? config.outDir) : config.outDir;
        // A config that writes no output (`noEmit`) has no say in where an output file comes from.
        if (out === undefined || config.rootDir === null || config.noEmit === true) continue;
        if (out !== '' && !stem.startsWith(`${out}/`)) continue;
        const rel = out === '' ? stem : stem.slice(out.length + 1);
        const configDir = dirOf(file);
        let roots: string[];
        if (config.rootDir !== undefined) roots = [config.rootDir];
        else {
          const common = commonRoot(file, config);
          // An unknown root may name a file this reading cannot see.
          if (common === undefined) return undefined;
          // A project that holds no source writes nothing.
          if (common === null) continue;
          roots = common === configDir ? [configDir] : [configDir, common];
        }
        for (const root of roots) {
          const base = root === '' ? rel : `${root}/${rel}`;
          const source = [...kind.ts, ...(allowsJs(config) ? kind.js : []), ...(kind.bundled ?? [])].map((ext) => base + ext).find((cand) => cand !== output && exists(cand) && holds(config, configDir, cand));
          if (source !== undefined) hits.add(source);
        }
      }
      if (hits.size > 1) return SOURCES_DISAGREE;
      if (hits.size === 1) return [...hits][0];
    }
    return undefined;
  };
  // The aliases of the bundler configurations a directory holds, read once and indexed; undefined when it holds none. An excluded configuration is never read.
  const aliasesIn = new Map<string, AliasTable | undefined>();
  const aliasesAt = (dir: string): AliasTable | undefined => {
    if (aliasesIn.has(dir)) return aliasesIn.get(dir);
    let found: Array<AliasEntry[] | 'unknown'> | undefined;
    for (const [name, kind] of BUNDLER_CONFIG_FILES) {
      const file = dir === '' ? name : `${dir}/${name}`;
      if (!isFile(file)) continue;
      const read = readBundlerAliases(files.read(file) ?? '', kind, dir);
      found = [...(found ?? []), ...(read === 'unknown' ? ['unknown' as const] : read)];
    }
    const table = found === undefined ? undefined : makeAliasTable(found);
    aliasesIn.set(dir, table);
    return table;
  };
  const bundlerAlias = (spec: string, fromFile: string): AliasAnswer | undefined => {
    // No bundler reads a declaration file.
    if (DECLARATION_FILE.test(fromFile) || ARBITRARY_DECLARATION_FILE.test(fromFile)) return undefined;
    for (const dir of ancestors(fromFile)) {
      const table = aliasesAt(dir);
      if (table !== undefined) return table.lookup(spec);
    }
    return undefined;
  };
  const declaresDependency = (name: string, fromFile: string): boolean =>
    ancestors(fromFile).some((dir) => {
      const manifest = packageAt(dir)?.manifest;
      return manifest !== undefined && DEPENDENCY_FIELDS.some((f) => isRecord(manifest[f]) && Object.hasOwn(manifest[f], name));
    });
  const entryMissing = (pkg: TsPackage, target: string, sourcesDisagree: boolean): void => {
    if (report === undefined) return;
    const manifest = pkg.dir === '' ? 'package.json' : `${pkg.dir}/package.json`;
    const why = sourcesDisagree ? 'the tsconfigs of the package map it to different sources' : 'no tsconfig of the package maps it to a source';
    report(PACKAGE_ENTRY_MISSING, manifest, `${manifest} names ${target}, which is not in the repository, and ${why}; an import that resolves to this entry binds nothing`);
  };

  let quiet: TsResolveDeps | undefined;
  const quietTsconfigFor = (fromFile: string): TsPathConfig | 'unknown' | undefined =>
    report === undefined ? tsconfigFor(fromFile) : (quiet ??= makeTsResolveDeps(files, isExcluded)).tsconfigFor(fromFile);

  return {
    tsconfigFor,
    quietTsconfigFor,
    nearestPackage,
    packageNamed,
    packageAt,
    sourceOfOutput,
    entryMissing,
    bundlerAlias,
    declaresDependency,
    isDirectory: (repoRel: string): boolean => files.isDirectory(repoRel),
    declaresModule,
    isFile,
    ...(isExcluded !== undefined ? { isExcluded } : {}),
  };
}
