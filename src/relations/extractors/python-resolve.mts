import path from 'node:path';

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
export function resolvePythonModule(
  specifier: string,
  fromFile: string,
  exists: (repoRelPosix: string) => boolean,
  isExcluded?: (repoRelPosix: string) => boolean,
  projectRoots?: () => readonly (string | PythonProject)[],
): string | undefined {
  return makePythonResolver(exists, isExcluded, projectRoots)(specifier, fromFile);
}

/** A Python project found from its manifest: its directory, its source roots, and whether it is a test fixture (a manifest in or below a directory named `tests`, `test` or `fixtures`), whose roots serve only the files inside its directory, because nothing installs a sample project the tests read. A bare string stands for a project that is its own one root. */
export interface PythonProject {
  readonly dir: string;
  readonly roots: readonly string[];
  readonly fixture: boolean;
  /** The roots are the ones the project's configuration names, not a guess. */
  readonly named?: boolean;
  /** Set where a setting naming where the code lies cannot be followed: the directory that would have been guessed, the directories to tell an import of the project by (the guess and those the setting mentions), and the packages it names. */
  readonly unfollowed?: { readonly guess: string; readonly dirs: readonly string[]; readonly names: readonly string[] };
  /** The packages the configuration puts in a directory of their own, by dotted name, each with the root that holds it, or none where the directory has another name: no other root of the project serves them. */
  readonly moved?: ReadonlyArray<{ readonly name: string; readonly root?: string }>;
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
export function makePythonResolver(
  exists: (repoRelPosix: string) => boolean,
  isExcluded?: (repoRelPosix: string) => boolean,
  projectRoots?: () => readonly (string | PythonProject)[],
  listDir?: (repoRelPosix: string) => readonly string[] | undefined,
  pytestPaths?: () => ReadonlyMap<string, readonly string[]>,
): ((specifier: string, fromFile: string) => string | undefined) & { explain(specifier: string, fromFile: string): 'outside' | 'unfollowed' | { split: string[] } } {
  const known = new Map<string, boolean>();
  const has = (repoRelPosix: string): boolean => {
    let found = known.get(repoRelPosix);
    if (found === undefined) {
      found = exists(repoRelPosix);
      known.set(repoRelPosix, found);
    }
    return found;
  };
  const inPackage = new Map<string, boolean>();
  const insidePackage = (dir: string): boolean => {
    let inside = inPackage.get(dir);
    if (inside === undefined) {
      inside = insideRegularPackage(dir, has);
      inPackage.set(dir, inside);
    }
    return inside;
  };
  let roots: DiscoveredRoots | undefined;
  const discovered = (): DiscoveredRoots => {
    if (roots === undefined) {
      const projects = (projectRoots?.() ?? []).map((p): PythonProject => (typeof p === 'string' ? { dir: p, roots: [p], fixture: false } : p));
      const all = new Set(projects.flatMap((p) => p.roots));
      const usable = [...new Set(projects.filter((p) => !p.fixture).flatMap((p) => p.roots))].filter((root) => !insidePackage(root));
      const fixtures = projects
        .filter((p) => p.fixture)
        .map((p) => ({ dir: p.dir, usable: p.roots.filter((root) => !usable.includes(root) && !insidePackage(root)) }));
      const packageRoots = new Set(projects.flatMap((p) => p.roots.filter((root) => root !== p.dir)));
      const named = new Set(projects.filter((p) => p.named).flatMap((p) => p.roots));
      // A directory a project with a setting nobody follows would have been guessed to have its code in, unless another project names it.
      const unsearched = new Set(projects.flatMap((p) => (p.unfollowed === undefined || all.has(p.unfollowed.guess) ? [] : [p.unfollowed.guess])));
      // A root two projects share serves a package unless both put it elsewhere.
      const moved = new Map<string, NonNullable<PythonProject['moved']>[]>();
      const installs = new Map<string, PythonProject['installs'][]>();
      for (const p of projects) {
        for (const root of p.roots) {
          moved.set(root, [...(moved.get(root) ?? []), p.moved ?? []]);
          installs.set(root, [...(installs.get(root) ?? []), p.installs]);
        }
      }
      for (const [root, lists] of moved) if (lists.some((list) => list.length === 0)) moved.delete(root);
      const unfollowed = projects.flatMap((p) => (p.unfollowed === undefined ? [] : [p.unfollowed]));
      const unclear = new Map(projects.flatMap((p) => (p.unclear === undefined ? [] : [p.dir, ...p.roots].map((dir) => [dir, new Set(p.unclear)] as const))));
      roots = { all, usable, fixtures, packageRoots, projectDirs: new Set(projects.map((p) => p.dir)), named, unsearched, unfollowed, moved, installs, unclear };
    }
    return roots;
  };
  // Whether `dir`, a project's directory or source root, holds the top-level name `top` in one of two copies nobody can choose between.
  const unclearAt = (dir: string, top: string): boolean => discovered().unclear.get(dir)?.has(top) === true;
  // Whether `root` serves the module at `modulePath`: not where its project's configuration puts the module's package under another directory. The longest name that covers the module decides.
  const serves = (root: string, modulePath: string): boolean => {
    if (unclearAt(root, modulePath.split('/')[0])) return false;
    const lists = discovered().moved.get(root);
    if (lists === undefined) return true;
    const dotted = modulePath.split('/').join('.');
    return lists.some((list) => {
      const own = list.filter((m) => dotted === m.name || dotted.startsWith(`${m.name}.`)).sort((a, b) => b.name.length - a.name.length)[0];
      return own === undefined || own.root === root;
    });
  };
  // Whether a project of the discovered root `root` installs `file` from it, or says nothing of what it installs.
  const installed = (root: string, file: string): boolean => discovered().installs.get(root)!.some((has) => has === undefined || has(path.posix.relative(root, file)));
  // Whether every project of the root `root` says what it installs from it.
  const listsInstalled = (root: string): boolean => discovered().installs.get(root)?.every((has) => has !== undefined) === true;
  // `probeRoot` at a discovered root, which holds nothing where every project of the root leaves the file it finds out of what it installs.
  const probeDiscovered = (root: string, modulePath: string, parentPath: string, into: DiscoveredMatches): void => {
    const hit = emptyMatches();
    probeRoot(root, modulePath, parentPath, ctx, hit);
    const matches = listsInstalled(root) ? into.listed : into.open;
    for (const kind of MATCH_KINDS) for (const file of hit[kind]) if (installed(root, file)) matches[kind].add(file);
  };
  // The roots of the fixture projects whose directory holds `dir`, which serve its imports beside the usable roots.
  const fixtureRootsFor = (dir: string): string[] =>
    discovered().fixtures.flatMap((f) => (dir === f.dir || dir.startsWith(`${f.dir}/`) ? f.usable : []));
  // A directory's entries, `x/` and `x.py` both as `x`, compared in NFC as the exact-case check compares names.
  const listings = new Map<string, ReadonlySet<string> | undefined>();
  const namesIn = (dir: string): ReadonlySet<string> | undefined => {
    if (!listings.has(dir)) {
      const names = listDir?.(dir);
      listings.set(dir, names === undefined ? undefined : new Set(names.map((name) => (name.endsWith('.py') ? name.slice(0, -3) : name).normalize('NFC'))));
    }
    return listings.get(dir);
  };
  // The usable discovered roots that may hold the path `segments` (each but the last a directory, the last a directory or a `.py` file); a directory that cannot be listed keeps its root.
  const holding = new Map<string, readonly string[]>();
  const holders = (segments: readonly string[]): readonly string[] => {
    if (listDir === undefined) return discovered().usable;
    const key = segments.join('/');
    let found = holding.get(key);
    if (found === undefined) {
      const within = segments.slice(0, -1);
      const name = segments[segments.length - 1].normalize('NFC');
      found = (within.length === 0 ? discovered().usable : holders(within)).filter((root) => {
        const names = namesIn(within.length === 0 ? root : joinUnder(root, within.join('/')));
        return names === undefined || names.has(name);
      });
      holding.set(key, found);
    }
    return found;
  };
  const below = new Map<string, boolean>();
  const belowPackage = new Map<string, boolean>();
  const sourceRootsAbove = new Map<string, readonly string[]>();
  const fromTool = new Map<string, boolean>();
  const underDiscovered = new Map<string, DiscoveredMatches>();
  const fromPytest = new Map<string, readonly string[]>();
  const ctx: AbsoluteContext = {
    exists: has,
    // The `pythonpath` of the pytest configuration nearest at or above `dir`.
    pytestRoots: (dir) => {
      let paths = fromPytest.get(dir);
      if (paths === undefined) {
        const configs = pytestPaths?.();
        const at = configs === undefined ? undefined : ancestorDirs(dir).find((ancestor) => configs.has(ancestor));
        paths = at === undefined ? [] : configs!.get(at)!;
        fromPytest.set(dir, paths);
      }
      return paths;
    },
    unsearched: (dir) => discovered().unsearched.has(dir),
    unclearAt,
    probeDiscovered,
    listsInstalled,
    namedRoots: (ownDir, modulePath) => [...discovered().usable, ...fixtureRootsFor(ownDir)].filter((root) => discovered().named.has(root) && serves(root, modulePath)),
    isExcluded: isExcluded ?? ((): boolean => false),
    insideRegularPackage: insidePackage,
    belowDiscoveredRoot: (dir) => {
      let isBelow = below.get(dir);
      if (isBelow === undefined) {
        const { all, projectDirs } = discovered();
        const ancestors = properAncestors(dir);
        // Inside a project: strictly below a source root or a project's directory, without being a project's directory or a source root itself.
        isBelow = !projectDirs.has(dir) && !all.has(dir) && ancestors.some((ancestor) => all.has(ancestor) || projectDirs.has(ancestor));
        below.set(dir, isBelow);
      }
      return isBelow;
    },
    // A root whose projects leave `file` out of what they install is no source root of it.
    belowSourceRoot: (dir, file) => {
      let above = sourceRootsAbove.get(dir);
      if (above === undefined) {
        above = properAncestors(dir).filter((ancestor) => discovered().all.has(ancestor));
        sourceRootsAbove.set(dir, above);
      }
      return above.some((root) => installed(root, file));
    },
    belowPackageRoot: (dir) => {
      let isBelow = belowPackage.get(dir);
      if (isBelow === undefined) {
        isBelow = properAncestors(dir).some((ancestor) => discovered().packageRoots.has(ancestor));
        belowPackage.set(dir, isBelow);
      }
      return isBelow;
    },
    toolRoot: (dir) => {
      let runs = fromTool.get(dir);
      if (runs === undefined) {
        // pytest's rootdir rule inserts a conftest.py directory that is no package; Django runs manage.py from its own directory
        runs = (has(joinUnder(dir, 'conftest.py')) && !has(joinUnder(dir, '__init__.py'))) || has(joinUnder(dir, 'manage.py'));
        fromTool.set(dir, runs);
      }
      return runs;
    },
    matchesUnderDiscoveredRoots: (segments, modulePath, parentPath, ownDir) => {
      let matches = underDiscovered.get(modulePath);
      if (matches === undefined) {
        matches = { open: emptyMatches(), listed: emptyMatches() };
        // Every candidate (a/b/c/__init__.py, a/b/c.py, a/b/__init__.py, a/b.py) lies on the path a/b; for a one-segment module, on a.
        for (const root of holders(segments.length > 1 ? segments.slice(0, -1) : segments)) if (serves(root, modulePath)) probeDiscovered(root, modulePath, parentPath, matches);
        underDiscovered.set(modulePath, matches);
      }
      const fixtureRoots = fixtureRootsFor(ownDir);
      if (fixtureRoots.length === 0) return matches;
      const scoped: DiscoveredMatches = { open: emptyMatches(), listed: emptyMatches() };
      addMatches(scoped.open, matches.open);
      addMatches(scoped.listed, matches.listed);
      for (const root of fixtureRoots) if (serves(root, modulePath)) probeDiscovered(root, modulePath, parentPath, scoped);
      return scoped;
    },
  };
  const resolve = (specifier: string, fromFile: string): string | undefined =>
    specifier.startsWith('.') ? resolveRelative(specifier, fromFile, has, isExcluded) : soleMatch(absoluteMatches(specifier, fromFile, ctx));
  // Why an import bound no module: an absolute one that two or more roots answer is split between those files, sorted; a relative one, or an absolute one whose top-level name a root it searches holds (a package, a module, a namespace directory), names a module of the repository; any other leaves it (the standard library, an installed package).
  const explain = (specifier: string, fromFile: string): 'outside' | 'unfollowed' | { split: string[] } => {
    if (specifier.startsWith('.')) return 'unfollowed';
    const matches = absoluteMatches(specifier, fromFile, ctx);
    if (matches.size > 1) return { split: [...matches].sort() };
    const top = specifier.split('.').find((s) => s.length > 0) ?? '';
    const holds = (root: string): boolean =>
      ctx.exists(joinUnder(root, `${top}/__init__.py`)) || ctx.exists(joinUnder(root, `${top}.py`)) || namesIn(root)?.has(top.normalize('NFC')) === true;
    const stdlibName = PYTHON_STDLIB_TOP_LEVEL.has(top);
    const ownDir = normalizeDir(path.posix.dirname(toPosix(fromFile)));
    const runRoots = runtimeRoots(top, fromFile, ownDir, stdlibName, ctx);
    for (const dir of ancestorDirs(ownDir)) {
      if (ancestorIsRoot(dir, ownDir, stdlibName, ctx, runRoots) && !ctx.insideRegularPackage(dir) && holds(dir)) return 'unfollowed';
    }
    if (stdlibName) return 'outside';
    // A project whose setting nobody follows may be where the name lives: what its guessed directory or a directory the setting mentions holds, or a package the setting names.
    const renamed = [...discovered().moved.values()].flat(2).some((m) => m.root === undefined && (specifier === m.name || specifier.startsWith(`${m.name}.`)));
    const unread = renamed || discovered().unfollowed.some((u) => u.names.includes(top) || u.dirs.some(holds));
    return unread || [...discovered().usable, ...fixtureRootsFor(ownDir), ...ctx.pytestRoots(ownDir)].some(holds) ? 'unfollowed' : 'outside';
  };
  return Object.assign(resolve, { explain });
}

/** The discovered project roots: all of them (an ancestor directory strictly below any is no root), the usable ones of the projects that are no test fixture, outside every regular package, and each fixture project's directory with its own usable roots, which serve only the files inside that directory. */
interface DiscoveredRoots {
  readonly all: ReadonlySet<string>;
  readonly usable: readonly string[];
  readonly fixtures: ReadonlyArray<{ readonly dir: string; readonly usable: readonly string[] }>;
  /** The roots that are not their project's own directory: a `src/` child or a directory the configuration names, which holds only the code the project installs. */
  readonly packageRoots: ReadonlySet<string>;
  /** The directory of every project. */
  readonly projectDirs: ReadonlySet<string>;
  /** The roots a project's configuration names. */
  readonly named: ReadonlySet<string>;
  /** The guessed directory of each project whose setting nobody follows, which is not searched. */
  readonly unsearched: ReadonlySet<string>;
  /** What each setting nobody follows mentions. */
  readonly unfollowed: ReadonlyArray<NonNullable<PythonProject['unfollowed']>>;
  /** What each project of a root puts in directories of their own, for the roots whose every project does so. */
  readonly moved: ReadonlyMap<string, ReadonlyArray<NonNullable<PythonProject['moved']>>>;
  /** What each project of a root installs from it; undefined for a project that says nothing of it. */
  readonly installs: ReadonlyMap<string, ReadonlyArray<PythonProject['installs']>>;
  /** The unclear names of a project, by its directory and by each of its roots. */
  readonly unclear: ReadonlyMap<string, ReadonlySet<string>>;
}

/** The strongest live match of each root, by kind (see absoluteMatches). */
interface RootMatches {
  readonly exact: Set<string>;
  readonly parentPackages: Set<string>;
  readonly parentModules: Set<string>;
}

/** What the discovered roots hold: `listed` at a root whose every project says what it installs from it, `open` at any other. A file both hold is in both. */
interface DiscoveredMatches {
  readonly open: RootMatches;
  readonly listed: RootMatches;
}

const MATCH_KINDS = ['exact', 'parentPackages', 'parentModules'] as const;

function emptyMatches(): RootMatches {
  return { exact: new Set(), parentPackages: new Set(), parentModules: new Set() };
}

function addMatches(into: RootMatches, from: RootMatches): void {
  for (const kind of MATCH_KINDS) for (const file of from[kind]) into[kind].add(file);
}

/** What absoluteMatches needs from its resolver: the memoized probes and the discovered roots. */
interface AbsoluteContext {
  readonly exists: (repoRelPosix: string) => boolean;
  readonly isExcluded: (repoRelPosix: string) => boolean;
  readonly insideRegularPackage: (dir: string) => boolean;
  readonly belowDiscoveredRoot: (dir: string) => boolean;
  readonly belowPackageRoot: (dir: string) => boolean;
  readonly belowSourceRoot: (dir: string, file: string) => boolean;
  readonly toolRoot: (dir: string) => boolean;
  readonly pytestRoots: (dir: string) => readonly string[];
  readonly unsearched: (dir: string) => boolean;
  readonly unclearAt: (dir: string, top: string) => boolean;
  readonly listsInstalled: (root: string) => boolean;
  readonly probeDiscovered: (root: string, modulePath: string, parentPath: string, into: DiscoveredMatches) => void;
  readonly namedRoots: (ownDir: string, modulePath: string) => readonly string[];
  readonly matchesUnderDiscoveredRoots: (segments: readonly string[], modulePath: string, parentPath: string, ownDir: string) => DiscoveredMatches;
}

/**
 * Top-level standard-library module names (CPython 3.13 `sys.stdlib_module_names` without the private `_x` modules, plus the modules removed in 3.12/3.13 and added in 3.14, so an older or newer interpreter is covered). A DISCOVERED project root (see absoluteMatches) is on `sys.path` only because its project is installed, and installed projects come after the standard library, so a module there named like one of these can never shadow it.
 */
const PYTHON_STDLIB_TOP_LEVEL: ReadonlySet<string> = new Set(
  (
    'abc annotationlib antigravity argparse array ast asynchat asyncio asyncore atexit audioop base64 bdb binascii ' +
    'bisect builtins bz2 cProfile calendar cgi cgitb chunk cmath cmd code codecs codeop collections colorsys ' +
    'compileall compression concurrent configparser contextlib contextvars copy copyreg crypt csv ctypes curses ' +
    'dataclasses datetime dbm decimal difflib dis distutils doctest email encodings ensurepip enum errno ' +
    'faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc genericpath getopt getpass gettext ' +
    'glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib imghdr imp importlib inspect io ipaddress ' +
    'itertools json keyword lib2to3 linecache locale logging lzma mailbox mailcap marshal math mimetypes mmap ' +
    'modulefinder msilib msvcrt multiprocessing netrc nis nntplib nt ntpath nturl2path numbers opcode operator ' +
    'optparse os ossaudiodev pathlib pdb pickle pickletools pipes pkgutil platform plistlib poplib posix posixpath ' +
    'pprint profile pstats pty pwd py_compile pyclbr pydoc pydoc_data pyexpat queue quopri random re readline ' +
    'reprlib resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtpd ' +
    'smtplib sndhdr socket socketserver spwd sqlite3 sre_compile sre_constants sre_parse ssl stat statistics ' +
    'string stringprep struct subprocess sunau symtable sys sysconfig syslog tabnanny tarfile telnetlib tempfile ' +
    'termios textwrap this threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty ' +
    'turtle turtledemo types typing unicodedata unittest urllib uu uuid venv warnings wave weakref webbrowser ' +
    'winreg winsound wsgiref xdrlib xml xmlrpc zipapp zipfile zipimport zlib zoneinfo'
  ).split(' '),
);

/**
 * Absolute dotted module `a.b.c`. Without a directory listing we approximate CPython's source-root search: for the importing file's directory and every ancestor directory up to (and including) the repo root, probe the module as a file/package rooted at that directory. For `from a.b import c` the LAST segment may be a symbol rather than a submodule, so also probe the parent module (`a/b.py`, `a/b/__init__.py`) for the longest-match. We probe EVERY ancestor root (the importer's own/intermediate dirs are not genuine roots, so they must not shadow the real source root) and return the DISTINCT matching files: a single one is the resolution; 2+ are ambiguous, so the import resolves to undefined (silence) and `explain` names them.
 *
 * The exact module is looked for at every root before the parent fallback counts. When some root holds the module itself (`a/b/c.py` or `a/b/c/__init__.py`), a parent PACKAGE (`a/b/__init__.py`) found at another root does not compete with it: a package can span several roots (a pkgutil-style namespace package that several distributions ship, each with its own `__init__.py` extending `__path__`), so the submodule is reachable through it. A parent MODULE file (`a/b.py`) at another root still competes, because a module holds no submodules and which of the two Python loads depends on the `sys.path` order. The parent packages count only when no root holds the exact module.
 *
 * An ancestor directory INSIDE A REGULAR PACKAGE is never a root: one that holds an `__init__.py`, or whose parent does (a namespace sub-directory of a regular package). `sys.path` only ever holds directories outside packages, so `import logging` in `app/api/routes.py` loads the standard library even when the package `app/` has a `logging.py`, and must not bind to it.
 *
 * A PEP 420 namespace directory (no `__init__.py` in it or its parent) is outside every regular package, yet it is no more on `sys.path` than a package is: what Python puts there is an installed project's source root, the directory of the script it runs, or the current directory for `python -m`. So an ancestor directory inside a project is never a root: one lying strictly below a discovered source root or a project's directory while being neither a project's directory nor a source root itself (beside `src/`, `scripts/` is no root for `scripts/sub/run.py`, which Python runs with `scripts/sub/` on `sys.path`; a workspace member's directory below a root manifest stays one, as pytest inserts it for the member's `tests` package), and for a top-level name the standard library owns (which precedes every installed project on `sys.path`) no ancestor is a root but the repository root. The importing file's own directory is exempt from both rules: it is `sys.path[0]` when the file runs as a script (`python acme/tool.py`). So `import logging` and `import yaml` in `acme/core/service.py` never bind to `acme/logging/` or `acme/yaml/` when `acme/` is a namespace package. A file in a package directory strictly below a discovered root that is not its project's directory (a `src/` child or a root the configuration names, which holds only the code the project installs) is imported through that root, not run as a script, so its own directory is no root unless a tool runs from it (below): `src/poetry/poetry.py` does not answer for `poetry.json` in `src/poetry/factory.py`. Below a flat project's directory, where script folders (`scripts/`, `tools/`) sit beside the packages, the importer's own directory stays a root.
 *
 * Two conventions put a directory below a project root first on `sys.path` without any configuration, so for a name outside the standard library such a directory stays a root: one holding `conftest.py` and no `__init__.py` (pytest's rootdir rule inserts it), and one holding `manage.py` (Django runs from it). A directory put on `sys.path` only by configuration (an Airflow dags folder, a `PYTHONPATH` entry) is not seen and is not searched.
 *
 * `projectRoots`, when supplied, adds the source roots discovered repo-wide from project manifests (a src-layout project's `src/`, each uv/Poetry workspace member's root), so a test outside `src/` or one workspace member importing another resolves although the root is no ancestor of the importing file. A discovered root is on `sys.path` only because its project is installed, after the standard library, so a top-level name the standard library owns is never matched there. Discovered roots join the SAME distinct-match count, so a module found under two roots still stays silent. A test fixture project's roots are searched only for a file inside the fixture's directory: from anywhere else a name it holds is an installed package's or the standard library's (`import build` is the PyPA package, not a fixture's `build.py`).
 *
 * An excluded match is dropped BEFORE that ambiguity count. It is told by the caller to not exist, so it can never be the genuine target and must not keep a real, surviving match silenced merely because it once shared a dotted module name with a file the caller no longer considers.
 */
function absoluteMatches(specifier: string, fromFile: string, ctx: AbsoluteContext): ReadonlySet<string> {
  const segments = specifier.split('.').filter((s) => s.length > 0);
  if (segments.length === 0) return new Set();

  const modulePath = segments.join('/'); // a/b/c
  const parentPath = segments.slice(0, -1).join('/'); // a/b (drop last segment)

  // Probe EVERY ancestor source root and collect the DISTINCT files that match. The importing file's own dir and the intermediate dirs are NOT genuine absolute-import roots, so a same-named module sitting in the importer's own package must not shadow the real source root. Resolving the same dotted module to 2+ distinct LIVE files means we cannot tell which root is genuine — silence (undefined) per the zero-false-positive rule. A single distinct live file is an unambiguous resolution and is returned.
  const stdlibName = PYTHON_STDLIB_TOP_LEVEL.has(segments[0]);
  const ownDir = normalizeDir(path.posix.dirname(toPosix(fromFile)));
  const runRoots = runtimeRoots(segments[0], fromFile, ownDir, stdlibName, ctx);
  const found = emptyMatches();
  // The directory above the importing file's own top-most package, when the import names that package: the file is part of it, whatever a configuration leaves unsaid.
  const ownParent = ownPackageParent(segments[0], ownDir, ctx);
  for (const dir of ancestorDirs(ownDir)) {
    if (!ancestorIsRoot(dir, ownDir, stdlibName, ctx, runRoots) || ctx.insideRegularPackage(dir)) continue;
    // The files of a package that a project leaves out of what it installs do not get the installed package of the same name.
    const namesake = ctx.unclearAt(dir, segments[0]) || (runRoots.selfParent !== undefined && ctx.listsInstalled(dir));
    if (dir === ownParent || !namesake) probeRoot(dir, modulePath, parentPath, ctx, found);
  }
  // A file finds its own project and its own package before what a project with a setuptools list or `find` installs from beside a `src/`: several services of one repository may each call their package `src`. Between other projects, a module two of them hold still binds no file.
  const own = ownParent !== undefined || found.exact.size > 0 || found.parentModules.size > 0;
  if (!stdlibName) {
    // A discovered root that is also an ancestor root adds the same file of the same kind again: the sets keep one.
    const under = ctx.matchesUnderDiscoveredRoots(segments, modulePath, parentPath, ownDir);
    addMatches(found, under.open);
    if (!own) addMatches(found, under.listed);
  }
  const answer = strongest(found);
  const onPytestPath = stdlibName ? [] : ctx.pytestRoots(ownDir);
  if (onPytestPath.length === 0) return answer;
  // For a file pytest runs, `pythonpath` stands before the installed projects on `sys.path`: where the first of its directories that holds the top-level name also holds the module, it decides against every guessed root. A parent package alone decides nothing, since a package can span several roots.
  const holdsTop = (dir: string): boolean =>
    [joinUnder(dir, `${segments[0]}/__init__.py`), joinUnder(dir, `${segments[0]}.py`)].some((f) => ctx.exists(f) && !ctx.isExcluded(f));
  const first = onPytestPath.find(holdsTop);
  if (PYTEST_FILE.test(path.posix.basename(toPosix(fromFile)))) {
    if (first !== undefined) {
      const kept = emptyMatches();
      probeRoot(first, modulePath, parentPath, ctx, kept);
      if (kept.exact.size > 0 || kept.parentModules.size > 0) {
        // What stands beside it: the directories running the file puts on `sys.path`, and the roots a project's configuration names.
        const certain = ancestorDirs(ownDir).filter((dir) => (dir === ownDir && !ctx.insideRegularPackage(dir)) || dir === runRoots.basedir || dir === runRoots.selfParent || ctx.toolRoot(dir));
        for (const dir of certain) probeRoot(dir, modulePath, parentPath, ctx, kept);
        for (const root of ctx.namedRoots(ownDir, modulePath)) ctx.probeDiscovered(root, modulePath, parentPath, { open: kept, listed: own ? emptyMatches() : kept });
        return strongest(kept);
      }
    }
  } else if (answer.size > 0) return answer;
  // Namespace directories, and any file below the configuration that nothing else answers: the first directory that holds the module, one with the top-level name as a package or a module before a namespace directory, as Python looks. A parent package answers only when no directory holds the module.
  const hits = [...onPytestPath.filter((dir) => dir === first), ...onPytestPath.filter((dir) => dir !== first)].map((dir) => {
    const hit = emptyMatches();
    probeRoot(dir, modulePath, parentPath, ctx, hit);
    return hit;
  });
  const hit = hits.find((h) => h.exact.size > 0 || h.parentModules.size > 0) ?? hits.find((h) => h.parentPackages.size > 0);
  if (hit !== undefined) addMatches(found, hit);
  return strongest(found);
}

/** The files a use may name: the exact module where a root holds it, else its parent packages, and every parent module. */
function strongest(found: RootMatches): Set<string> {
  return new Set([...(found.exact.size > 0 ? found.exact : found.parentPackages), ...found.parentModules]);
}

/** Whether the ancestor directory `dir` of an importing file in `ownDir` is searched as a root (see absoluteMatches). The importer's own directory is one unless it is a package directory below a discovered root that is not its project's own directory (a `src/` child or a configured root), which is imported through that root and never run from, and no tool runs from it. Any other ancestor is one, for a standard-library name, only when it is the repository root; for any other name, when it is not a directory inside a project (strictly below a discovered root) or when pytest or Django runs from it. */
function ancestorIsRoot(dir: string, ownDir: string, stdlibName: boolean, ctx: AbsoluteContext, runRoots: RuntimeRoots): boolean {
  if (dir === ownDir) return !ctx.belowPackageRoot(dir) || ctx.toolRoot(dir) || dir === runRoots.basedir;
  if (stdlibName) return dir === '';
  if (ctx.unsearched(dir)) return ctx.toolRoot(dir) || dir === runRoots.basedir || dir === runRoots.selfParent;
  return !ctx.belowDiscoveredRoot(dir) || ctx.toolRoot(dir) || dir === runRoots.basedir || dir === runRoots.selfParent;
}

/** The ancestor directories that running the importing file puts on `sys.path` whatever the project's layout (see runtimeRoots). */
interface RuntimeRoots {
  readonly basedir?: string;
  readonly selfParent?: string;
}

/** pytest's default test module names, and its `conftest.py`. */
const PYTEST_FILE = /^(?:test_.*|.*_test|conftest)\.py$/;

/**
 * Two directories above an importing file are on `sys.path` whenever the file runs at all, inside a project as anywhere else:
 *
 * - `basedir`: for a pytest test module (`test_*.py`, `*_test.py`) or a `conftest.py`, the first directory upward that holds no `__init__.py`, which pytest's prepend import mode inserts (`tests/` for `tests/unit/test_a.py` beside `src/` when `tests/unit/` is a package and `tests/` is not).
 * - `selfParent`: for an import whose first name is the importing file's own top-most regular package (`myext.util` inside `docs/_ext/myext/`), the directory above that package, since the file can only run as part of the package with that directory on `sys.path`. Taken only where that directory is not below a source root, where the package is a sub-package of the installed one, and never for a name the standard library owns.
 */
function runtimeRoots(top: string, fromFile: string, ownDir: string, stdlibName: boolean, ctx: AbsoluteContext): RuntimeRoots {
  let basedir: string | undefined;
  if (PYTEST_FILE.test(path.posix.basename(toPosix(fromFile)))) {
    let dir: string | undefined = ownDir;
    while (dir !== undefined && ctx.exists(joinUnder(dir, '__init__.py'))) dir = dir === '' ? undefined : normalizeDir(path.posix.dirname(dir));
    basedir = dir;
  }
  const parent = stdlibName ? undefined : ownPackageParent(top, ownDir, ctx);
  const selfParent = parent !== undefined && !ctx.belowSourceRoot(parent, toPosix(fromFile)) ? parent : undefined;
  return { basedir, selfParent };
}

/** The directory above the top-most regular package that holds `ownDir`, when that package is called `top`. */
function ownPackageParent(top: string, ownDir: string, ctx: AbsoluteContext): string | undefined {
  if (ownDir === '' || !ctx.exists(joinUnder(ownDir, '__init__.py'))) return undefined;
  let pkg = ownDir;
  while (pkg !== '' && ctx.exists(joinUnder(normalizeDir(path.posix.dirname(pkg)), '__init__.py'))) pkg = normalizeDir(path.posix.dirname(pkg));
  return pkg !== '' && path.posix.basename(pkg) === top ? normalizeDir(path.posix.dirname(pkg)) : undefined;
}

/** The one file of `matches`, or undefined when there is none or there are several (ambiguous: silence). */
function soleMatch(matches: ReadonlySet<string>): string | undefined {
  return matches.size === 1 ? [...matches][0] : undefined;
}

/**
 * Adds one root's strongest live match to `into`, by kind. Per root, the candidate priority order is preserved (module-as-file/package first, then the parentPath longest-match): only the first LIVE hit at the root counts, so a root that matches both the full module and its parent still contributes just one file (the stronger match wins) — but an EXCLUDED hit does not stop the search at that root: it is skipped exactly like a genuine miss, so a live candidate further down the SAME root's list (a package outranking its own excluded same-named module, matching CPython's real precedence) still counts. Across roots, an exact hit outranks a parent package fallback (see absoluteMatches's doc comment).
 */
function probeRoot(dir: string, modulePath: string, parentPath: string, ctx: AbsoluteContext, into: RootMatches): void {
  const firstLive = (candidates: readonly string[]): string | undefined =>
    candidates.find((cand) => ctx.exists(cand) && !ctx.isExcluded(cand));
  // package / module-as-file at this root — CPython imports a regular package over a same-named module file (verified against the real interpreter: `import lib.mod` loads lib/mod/__init__.py even when lib/mod.py also exists at the same root).
  const hit = firstLive([joinUnder(dir, modulePath + '/__init__.py'), joinUnder(dir, modulePath + '.py')]);
  if (hit !== undefined) {
    into.exact.add(hit);
    return;
  }
  // `from a.b import c` longest-match: last segment is a symbol in module a.b.
  if (parentPath.length === 0) return;
  const parentPackage = joinUnder(dir, parentPath + '/__init__.py');
  const fallback = firstLive([parentPackage, joinUnder(dir, parentPath + '.py')]);
  if (fallback !== undefined) (fallback === parentPackage ? into.parentPackages : into.parentModules).add(fallback);
}

/**
 * Relative module: a leading run of `k` dots then an optional dotted tail. CPython semantics: 1 dot = the importing file's own package (its directory), each extra dot climbs one parent. So climb `(k - 1)` directories from the importing file's directory, append the tail path, then try `<base>/__init__.py` and `<base>.py` (a package before a same-named module-as-file, the same priority order the absolute resolver uses). An excluded candidate is skipped exactly like a genuine miss, so a live package sitting right next to its own excluded same-named module still resolves — there is only one base here, so no cross-root ambiguity to decide.
 *
 * When the tail has two or more names and binds nothing, its last name may be a name the module before it defines (`from ..data.m import x` gives `..data.m.x`), so the module the tail names without it is tried the same way, as the absolute resolver's parent fallback does: `..data.m.x` binds `data/m.py`, `..data.x` binds `data/__init__.py`. A one-name tail never falls back to the dots' own package: `.missing` is what both `from . import missing` and `from .missing import y` write, and the second needs a module `missing`.
 */
function resolveRelative(
  specifier: string,
  fromFile: string,
  exists: (repoRelPosix: string) => boolean,
  isExcluded?: (repoRelPosix: string) => boolean,
): string | undefined {
  const dotMatch = specifier.match(/^\.+/);
  if (dotMatch === null) return undefined;
  const dots = dotMatch[0].length;
  const tail = specifier.slice(dots); // "" | "sib" | "pkg.mod"

  // Start from the importing file's directory; climb (dots - 1) parents.
  let base = path.posix.dirname(toPosix(fromFile));
  for (let i = 0; i < dots - 1; i++) {
    const parent = path.posix.dirname(base);
    if (parent === base) return undefined; // climbed above repo root → miss
    base = parent;
  }

  const tailPath = tail.length > 0 ? tail.split('.').filter((s) => s.length > 0).join('/') : '';
  const target = tailPath.length > 0 ? path.posix.join(base, tailPath) : base;
  const normalized = path.posix.normalize(target);
  if (normalized.startsWith('..')) return undefined; // escaped the repo → miss

  const candidates =
    tailPath.length > 0
      ? [path.posix.join(normalized, '__init__.py'), normalized + '.py']
      : [path.posix.join(normalized, '__init__.py')]; // bare dots → the package's __init__

  const isExcl = isExcluded ?? ((): boolean => false);
  const live = (cand: string): boolean => exists(cand) && !isExcl(cand);
  const hit = candidates.find(live);
  if (hit !== undefined || !tailPath.includes('/')) return hit;
  const parent = path.posix.dirname(normalized);
  return [path.posix.join(parent, '__init__.py'), parent + '.py'].find(live);
}

/** True when `dir` is inside a regular package, so it can never be a `sys.path` root: it holds an `__init__.py` itself, or its parent does (a namespace sub-directory of a regular package). The repo root has no parent inside the repo. */
function insideRegularPackage(dir: string, exists: (repoRelPosix: string) => boolean): boolean {
  if (exists(joinUnder(dir, '__init__.py'))) return true;
  if (dir === '') return false;
  const parent = path.posix.dirname(dir);
  return exists(joinUnder(parent === '.' ? '' : parent, '__init__.py'));
}

/** Every directory `dir` lies strictly below, nearest-first, ending with '' (the repo root); none for the repo root itself. */
function properAncestors(dir: string): string[] {
  return dir === '' ? [] : ancestorDirs(dir).slice(1);
}

/** A repo-relative directory as `path.posix.dirname` gives it, with the repo root as ''. */
function normalizeDir(dir: string): string {
  return dir === '.' ? '' : dir;
}

/** The importing file's directory and every ancestor directory up to the repo root, nearest-first. '' (the repo root) is the final entry. */
function ancestorDirs(dir: string): string[] {
  const out: string[] = [];
  let cur = dir;
  for (;;) {
    out.push(cur);
    if (cur === '') break;
    const parent = path.posix.dirname(cur);
    cur = parent === '.' ? '' : parent;
  }
  return out;
}

/** Join a repo-relative directory with a sub-path, normalizing. '' → the sub-path itself. */
function joinUnder(dir: string, sub: string): string {
  return path.posix.normalize(dir === '' ? sub : path.posix.join(dir, sub));
}

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}
