import type { FileSource } from '../file-view.mjs';
import { type DiagnosticSink, type Failure } from '../diagnostics.mjs';
import { type AliasAnswer } from './bundler-alias.mjs';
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
export declare function resolveTsPath(specifier: string, fromFile: string, existsAny: (repoRelPosix: string) => boolean, deps?: TsResolveDeps, callForm?: TsCallForm): string | undefined;
/**
 * Why a specifier `resolveTsPath` bound no file came to nothing: `outside` when it names what lies outside the repository (a Node built-in, a package no workspace of the repository holds, which resolution takes from `node_modules`); `unfollowed` when it names a place of the repository (a relative or root-absolute path, a `#` import of the package, a `paths` alias the tsconfig sets, a path under `baseUrl` whose first name the repository holds, a package of the repository, a bundler alias to a path) or may name one (a bare specifier that names no declared dependency and no built-in, under a bundler configuration whose alias for it cannot be read); undefined when the project configuration cannot be read or no `deps` are given. A `#` import whose target is a bare specifier is told by that target.
 */
export declare function explainTsMiss(specifier: string, fromFile: string, deps?: TsResolveDeps, callForm?: TsCallForm): 'outside' | 'unfollowed' | undefined;
/**
 * What Vite takes for a name that a script of a page imports: an alias, a `#` name or a package of the repository. Vite reads no tsconfig, unless a plugin does, so where `paths` or `baseUrl` name another file, or alone name one, nothing is certain and the answer is `unfollowed`. `find` gives the file Vite takes for a path, or for a folder it enters; `standard` is false when the configuration may name other conditions than Vite's own.
 */
export declare function resolveViteName(specifier: string, page: string, find: (at: string, folder: boolean) => string | undefined, standard: boolean, deps: TsResolveDeps): {
    file: string;
} | {
    miss: 'outside' | 'unfollowed';
} | undefined;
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
export declare const SOURCES_DISAGREE: unique symbol;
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
    paths?: {
        base: string;
        map: Record<string, string[]>;
    };
    /** `moduleSuffixes`, when set anywhere in the chain and not empty. */
    moduleSuffixes?: string[];
    /** `rootDirs` inside the repository, repo-rel, when set anywhere in the chain. */
    rootDirs?: string[];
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
/** `@scope/name/sub/path` → ['@scope/name', './sub/path']; `name` → ['name', '.']. */
export declare function splitPackageSpecifier(spec: string): [string, string] | undefined;
/** `exports` shorthand forms (a string, an array, a conditions object) mean the root subpath. */
export declare function normalizeExports(exportsField: unknown): unknown;
/** The entry of a subpath map `key` selects: the exact key, else the `*` pattern with the longest prefix, with what its `*` captured. */
export declare function matchSubpathKey(map: unknown, key: string): {
    value: unknown;
    captured: string | undefined;
} | undefined;
/** tsconfig `paths` lookup: the exact key, else the `*` pattern with the longest prefix. */
export declare function matchPattern(map: Record<string, string[]>, spec: string): string[] | undefined;
/** Join a repo-rel base dir and a relative path; undefined when the result escapes the repo. */
export declare function joinUnder(baseDir: string, rel: string): string | undefined;
/** Join a tsconfig path value onto its base directory. A leading '/' marks a value already
 *  anchored at the repository root (a rewritten `${configDir}`). */
export declare function joinConfigPath(baseDir: string, value: string): string | undefined;
/**
 * Parse JSON with comments and trailing commas (the tsconfig dialect). A leading UTF-8 byte order mark (Visual Studio saves one) is skipped, as tsc, Node and npm skip it. Returns undefined for anything that is still not JSON afterwards.
 */
export declare function parseJsonc(text: string): unknown;
/**
 * {@link parseJsonc} that also says where it failed. The text is stripped of comments and trailing commas before `JSON.parse` reads it, so the position `JSON.parse` names is in the stripped text; every character of the stripped text keeps the offset it came from, and `failure` is the line and column of that offset in the file as written (one leading byte order mark is not counted); with no position to be found it is an empty object. Reading allocates no offset map: the map is built only once a parse has failed, so a file that parses costs what {@link parseJsonc} costs. With `describe` false a failure is not described at all (`failure` is absent), which is what a caller without a diagnostics callback asks for.
 */
export declare function parseJsoncAt(text: string, describe?: boolean): {
    value: unknown;
    failure?: Failure;
};
/**
 * Build the {@link TsResolveDeps} for the files of one source, a caller's view or the disk under the project root. Each tsconfig, package.json and directory lookup is cached for the life of the returned object, which one relation pass owns. The in-repo package index is built on the first bare specifier that reaches package lookup: one walk of the repository that skips `node_modules` (where a workspace package's own symlink lives), dot-directories and any path `isExcluded` names. An excluded tsconfig, jsconfig or package.json is never read: it acts as though it does not exist.
 */
export declare function makeTsResolveDeps(source: FileSource, isExcluded?: (repoRelPosix: string) => boolean, report?: DiagnosticSink): TsResolveDeps;
