/**
 * Resolve a Python module specifier to a repo-relative POSIX source file, or undefined.
 *
 * The specifier is what the extractor emits: either an ABSOLUTE dotted module path (`foo.bar`, no leading dot) or a RELATIVE one (a leading run of dots, then an optional dotted tail — `.`, `..`, `.sib`, `..pkg.mod`).
 *
 * `exists(repoRelPosix)` reports whether a candidate file exists in the resolution universe (disk at --approve time; a fixed known-set in unit tests). PURE except through `exists` and `isExcluded`. Resolution is a pure file-existence search — no directory listing, no ownership lookup. The owner index downstream maps the resolved file to an owner; an unmapped resolved file is simply not a known target. (A pass resolving many imports builds `makePythonResolver` once instead; it gives the same answers and may list the discovered roots only to skip those that cannot match.)
 *
 * `isExcluded`, when supplied, makes an excluded candidate act as though it does not exist, in BOTH resolvers. In the absolute resolver this happens at two levels: per ancestor source root, the priority list (a package, then a same-named module-as-file — CPython's own precedence) no longer stops at the first EXISTING candidate — an excluded one is skipped so a live candidate further down the SAME root's list (a module-as-file surviving its own excluded same-named package) still reaches the per-root match; and across roots, an excluded root's match is dropped from the ambiguity count before deciding whether a dotted module resolved to one file or several — the search probes every ancestor source root and treats 2+ DISTINCT live matches as genuinely ambiguous (ANOTHER root or a same-named shadow really might be the target, so a static tool must not guess which), while a single live match is unambiguous even when a second, now-excluded match also exists. The relative resolver has no cross-root ambiguity to decide — only the same per-root priority list — so it applies the same "skip an excluded hit, try the next candidate" rule to that one list. Either way an excluded file is told by the caller to not exist for this purpose: it can never BE the real target, so its match must not keep a real, surviving candidate silenced merely because it once shared a name or a dotted module with a file the caller no longer considers. This mirrors the Go/Java package resolvers' drop-then-decide rule. Absent → no candidate is ever dropped (today's behavior, unaffected).
 *
 * RESOLUTION MISS → undefined. This fail-to-silence is the single most important false-positive guard: a stdlib/third-party module, a mis-climbed relative import, or any module whose file is not present resolves to nothing and is never flagged.
 */
export declare function resolvePythonModule(specifier: string, fromFile: string, exists: (repoRelPosix: string) => boolean, isExcluded?: (repoRelPosix: string) => boolean, projectRoots?: () => readonly (string | PythonProject)[]): string | undefined;
/** A Python project found from its manifest: its directory, its source roots, and whether it is a test fixture (a manifest in or below a directory named `tests`, `test` or `fixtures`), whose roots serve only the files inside its directory, because nothing installs a sample project the tests read. A bare string stands for a project that is its own one root. */
export interface PythonProject {
    readonly dir: string;
    readonly roots: readonly string[];
    readonly fixture: boolean;
    /** The roots are the ones the project's configuration names, not a guess. */
    readonly named?: boolean;
    /** Set where a setting naming where the code lies cannot be followed: the directory that would have been guessed, the directories to tell an import of the project by (the guess and those the setting mentions), and the packages it names. */
    readonly unfollowed?: {
        readonly guess: string;
        readonly dirs: readonly string[];
        readonly names: readonly string[];
    };
    /** The packages the configuration puts in a directory of their own, by dotted name, each with the root that holds it, or none where the directory has another name: no other root of the project serves them. */
    readonly moved?: ReadonlyArray<{
        readonly name: string;
        readonly root?: string;
    }>;
    /** The top-level names the project's directory and its source root both hold, where nothing that is read says which of the two is installed: neither serves them. */
    readonly unclear?: readonly string[];
    /** Whether the project installs the file at a path below its root, where its configuration lists what it installs. A file it leaves out is found from the project's own directory alone. */
    readonly installs?: (belowRoot: string) => boolean;
}
/** The Python projects of a repository, and each pytest configuration's `pythonpath` directories by the configuration's own directory. */
export interface PythonLayout {
    readonly projects: readonly PythonProject[];
    readonly pytest: ReadonlyMap<string, readonly string[]>;
}
/**
 * The resolver `resolvePythonModule` describes, built once for the many imports of one resolution pass over a file universe that does not change during it: every call answers exactly what `resolvePythonModule` answers, and the work imports share is done once. `exists` and the regular-package test are memoized per path, the discovered project roots are read once, and the matches under the discovered roots, which depend on the specifier alone, are memoized per specifier.
 *
 * `listDir`, when supplied, lists the names directly inside a directory (undefined when it cannot be listed), and every path `exists` accepts must be spelled with names those listings give. Each directory is then listed at most once, and an import probes only the discovered roots that hold the path of its parent module (`a/b` as a directory or `a/b.py` for `a.b.c`, `a` for `a`): an external library such as `requests` probes none, and `airflow.models.dag` probes the one distribution that holds `airflow/models` although every distribution holds `airflow/`. Without it every discovered root is probed, with the same answers.
 */
export declare function makePythonResolver(exists: (repoRelPosix: string) => boolean, isExcluded?: (repoRelPosix: string) => boolean, projectRoots?: () => readonly (string | PythonProject)[], listDir?: (repoRelPosix: string) => readonly string[] | undefined, pytestPaths?: () => ReadonlyMap<string, readonly string[]>): ((specifier: string, fromFile: string) => string | undefined) & {
    explain(specifier: string, fromFile: string): 'outside' | 'unfollowed' | {
        split: string[];
    };
};
