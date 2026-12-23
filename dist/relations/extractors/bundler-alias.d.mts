/** The configurations whose module aliases are read: Vite's `resolve.alias` (and Vitest's `test.alias` in the same file), webpack's `resolve.alias`, and the `alias` option of Babel's module-resolver plugin. */
export type BundlerKind = 'vite' | 'webpack' | 'babel';
/** The configuration files read, by name, and the bundler each belongs to. */
export declare const BUNDLER_CONFIG_FILES: ReadonlyArray<readonly [string, BundlerKind]>;
/** What an alias does with a specifier it matches: names a repository path (repo-relative POSIX, `''` the root), hands on another bare request, or does what the reader cannot tell. */
export type AliasAnswer = {
    kind: 'path';
    path: string;
} | {
    kind: 'request';
    request: string;
} | {
    kind: 'unknown';
};
/** One alias in the order the bundler tries it. `find` undefined: a key the reader cannot read (a regular expression, a computed key, a spread), which may match any specifier. */
export interface AliasEntry {
    find?: string;
    exact: boolean;
    replacement: AliasAnswer;
    /** Of an unreadable key that the file writes: the specifiers it could match. Absent where the entry stands for what a configuration may take from elsewhere. Read by a table made `byStart` alone. */
    may?: AliasMatch[];
}
/** The specifiers that begin with `start` (in any case under `fold`), or under `anywhere` hold it at any place; under `whole`, `start` itself and what lies below it. An empty `start` without `whole` is every specifier. */
export interface AliasMatch {
    start: string;
    fold: boolean;
    whole: boolean;
    anywhere?: boolean;
}
/**
 * The aliases a bundler configuration defines, read from its text without running it: one list per `alias` property found, each in the order the bundler tries its keys. The configuration is what the file exports, read as {@link configurationObjects} says; `'unknown'` when it exports anything else, so any bare specifier may be mapped, and when the text holds an alias the reader cannot follow: an `alias` anywhere but as a literal object (or, for Vite, a literal array of `{ find, replacement }`) under the `resolve` (Vite also `test`) of a configuration object, or in the options of module-resolver in the `plugins` of one; module-resolver referenced in any other way, with a `root`, `cwd` or `resolvePath` option, or with options it cannot read; or text the token reader cannot balance. A list is one unknown entry when the alias object holds a member that may replace a key the lookup reads (a spread, a computed or escaped key, a method or accessor, a key written twice, or a shorthand of `alias`), and for each configuration object, whether or not it writes an alias, that may take one from something the reader does not see: a member it cannot read; a spread that a key the lookup reads (`resolve` and `test` for Vite, `resolve` for webpack, `plugins` for Babel) does not follow; an `extends` (webpack, Babel); a `resolve` or `test` that is not a literal object, or one whose own members may hide an `alias` (read as the alias object is); a Babel `plugins` that is not a literal array (or one filtered with `.filter(…)`, which only drops plugins) or that spreads another. A value is literal when it is written there or bound by a name the file declares once with it and never assigns again.
 *
 * A replacement counts only in these forms; any other is an alias whose key is known and whose target is not:
 * - `path.resolve(__dirname, '<p>', …)` and `path.join(__dirname, '<p>', …)`, with `path` imported from Node's `path` and no `__dirname` declared by the file, and `fileURLToPath(new URL('<p>', import.meta.url))`: `<p>` from the configuration's directory;
 * - a string: for Vite one starting with `/` from the project root, the configuration's directory (unless the file sets a `root`); for Babel one starting with `./` or `../` from module-resolver's working directory, which the reader takes to be the configuration's directory, where Babel runs; for all three a bare string is another request, as the bundler reads it. Vite and webpack resolve a relative string from the importing file, so it is not read.
 */
export declare function readBundlerAliases(text: string, kind: BundlerKind, configDir: string): AliasEntry[][] | 'unknown';
/** The `css.preprocessorOptions.scss.loadPaths` of a Vite configuration, as repository folders: one list for each place that writes it, `'unknown'` where the list or the way to it is not written out, an entry climbs out of the repository, or an importer stands beside it. Empty: the file writes none. */
export declare function readViteLoadPaths(text: string, configDir: string): Array<string[] | 'unknown'>;
/** Whether a Vite configuration may set `root` or `publicDir`, which move what an address from `/` starts at: the word stands as a key, a shorthand or an assigned member, or the text cannot be read. */
export declare function viteMovesRoot(text: string): boolean;
/** The names a Vite configuration goes by, in the order Vite looks for them. */
export declare const VITE_CONFIG_FILES: readonly string[];
/** The folders a Vite project is served from, as repository paths (`''` the root of the repository). */
export interface ViteFolders {
    root: string;
    publicDir: string;
    /** Whether `base` is, or may be, set to a path of its own, so that the site does not start at the root of its server. */
    based: boolean;
}
/**
 * The `root` and `publicDir` of a Vite configuration, read from its text without running it: keys of the configuration object itself, each a plain string (`root` from the folder of the configuration, `publicDir` from the root), one of the path forms of an alias replacement, or `__dirname`. undefined: one of them is, or may be, written another way, or the configuration objects of the file do not agree.
 */
export declare function readViteFolders(text: string, configDir: string): ViteFolders | undefined;
/** What the aliases make of a bare specifier: the first entry that matches decides, an entry with an unreadable key matches anything, and undefined is no match. */
export declare function applyBundlerAliases(spec: string, entries: AliasEntry[]): AliasAnswer | undefined;
/** More alias lists than any configuration writes by hand: a file with more is not read, so a crafted one cannot make each import slow. */
export declare const MAX_ALIAS_LISTS = 64;
/** The aliases of the configurations one directory holds, indexed by key, so an import costs the number of lists times the length of its specifier at most, whatever the number and the length of the keys, and the index holds at most two nodes per key and no copy of a key's text. Answers are remembered by specifier. */
export interface AliasTable {
    lookup(spec: string): AliasAnswer | undefined;
}
/** The {@link AliasTable} of alias lists that all apply, one list `'unknown'` where a configuration cannot be read; above {@link MAX_ALIAS_LISTS} lists it answers unknown for every specifier. An unreadable key matches every specifier, or, `byStart`, those its `may` names. */
export declare function makeAliasTable(lists: Array<AliasEntry[] | 'unknown'>, byStart?: boolean): AliasTable;
/** One answer from several alias lists that may all apply: none matching is no match, matches that agree are the answer, matches that differ are unknown. */
export declare function combineAliasAnswers(answers: Array<AliasAnswer | undefined>): AliasAnswer | undefined;
