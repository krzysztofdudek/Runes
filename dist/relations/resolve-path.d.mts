import { type SymbolTable } from './symbol-table.mjs';
import type { PathCallForm } from './extractors/types.mjs';
import { type FileView } from './file-view.mjs';
import { type RelationDiagnostic } from './diagnostics.mjs';
/** What `makeResolvePathToFile` takes besides the root and the owner and exclusion lookups. Every field is optional; a minor release may add more. */
export interface ResolvePathOptions {
    /** The files resolution sees (see `FileView`). Without it every resolver reads the disk under the project root. */
    files?: FileView;
    /**
     * Told, synchronously and at most once per `(code, file)` for this resolver, when resolution consults a configuration file it cannot read: a `tsconfig*.json`, `jsconfig*.json`, `package.json`, `composer.json` or `compile_commands.json` that does not parse, or a `pnpm-workspace.yaml` whose `packages:` list it cannot read. A file nothing consulted stays quiet, and a file with a byte order mark that a reader skips never reports. Resolution itself is unchanged: an unreadable file still governs nothing, so the diagnostic only makes that silence visible. The Cargo, `go.mod` and project-file readers take their lines as they find them and never fail to parse, so they report nothing. Also told, with the code `package-entry-missing` and the package's `package.json` as the file, when an import of an in-repository package binds nothing because the package's entry names a file that is not in the repository and gives no source: no tsconfig of the package maps it to one, or its tsconfigs map it to different sources, and the message says which. Also told, for a `Package.swift`, with `config-unreadable` when a target's name or path cannot be read as text, and, with the code `module-unknown` and the project file (`*.xcodeproj`, `project.yml` or `Project.swift`) as the file, when a use comes from a Swift file of that project that is in no module a `Package.swift` names.
     */
    onDiagnostic?: (diagnostic: RelationDiagnostic) => void;
}
/** Production resolvePathToFile: dispatches by language to the per-language path resolver.
 *  Checks existence against the project's files: the disk under `projectRoot`, or, when `options.files` is given, only the files that view holds (every read of every resolver goes through it, so build output, a generated config or an installed package that the view does not list cannot decide where an import lands). Symbol-resolved languages (and
 *  not-yet-implemented ones) return undefined here — they resolve via the SymbolTable.
 *
 *  `ownerOf` and `isExcluded`, when supplied, feed every resolver below that can face
 *  MORE THAN ONE candidate file for a single specifier. Go and Java package imports use
 *  `isExcluded` to drop an excluded file from the package's candidate list BEFORE `ownerOf`
 *  is ever asked about it — the package's split-or-single-owner status is decided from what
 *  remains, not from every file the directory happens to hold. Python (multiple ancestor
 *  source roots matching the same dotted module) and PHP (multiple PSR-4 base directories
 *  for one prefix) face the same shape of ambiguity without an owner-set to collapse: their
 *  resolvers use `isExcluded` to drop an excluded match from the candidate SET before
 *  deciding whether resolution is ambiguous, so an excluded duplicate can no longer keep a
 *  real, surviving candidate silenced. Java's own ancestor-source-root search (both a precise
 *  type import and a wildcard package import) is nearest-first-wins rather than
 *  collect-then-decide, so it applies `isExcluded` differently: an excluded hit is treated as
 *  though it does not exist, so the walk keeps climbing to the next candidate — same root,
 *  then further-out roots — instead of letting an excluded nearer copy end the search before
 *  the farther, still-live copy is ever tried (see java-resolve.ts's own doc comment). Either
 *  way this is what keeps an exclusion honest about every OTHER file: excluding one file can
 *  only remove that file's own contribution to the decision — it can never fabricate an owner
 *  or a target a surviving file never had, and it can never bury a real dependency reached
 *  through a file that is still there. A caller resolving a specifier fresh from source — the
 *  specifier can name any file on disk, excluded or not — must supply both `ownerOf` and an `isExcluded` built from the same exclusion set instead of calling this with `ownerOf` and no `isExcluded`:
 *  without `isExcluded`, an excluded file still counts toward the ambiguity decision (or, for
 *  Java, still wins the walk), which can silence a real cross-owner dependency reached through
 *  the surviving, non-excluded, fully enforced candidate.
 *
 *  The function it returns takes the pass's `SymbolTable` as an optional fifth argument, which `makeResolver` passes. Rust reads it for two questions, both answered by what the Rust extractor declares from each file's parse tree: whether a crate-root file binds a name at its top level, which a `crate::` path, a path into a dependency and an edition 2015 `use` path from the crate root need (`rustTopLevelItemKey`, `rustExternNameKey`), and which files a file declares as its modules by name alone, which tells the crate roots that compile a file where a package has several in one tree (`rustModuleFileKey`). Without the table no parse tree is at hand: an edition 2015 `use` path stays silent, a `crate::` path or a path into a dependency binds the root file when the file's text, with comments blanked, declares the name anywhere (`rustFileDeclares`, which a word in a string or an item nested in a function also satisfies), and no module is known to be declared, so no root is preferred. */
export declare function makeResolvePathToFile(projectRoot: string, ownerOf?: (repoRelPosix: string) => string | undefined, isExcluded?: (repoRelPosix: string) => boolean, options?: ResolvePathOptions): ((specifier: string, fromFile: string, language: string, isPackage?: boolean, symbolTable?: SymbolTable, callForm?: PathCallForm, within?: string) => string | undefined) & {
    explainMiss: (specifier: string, fromFile: string, language: string, isPackage?: boolean, symbolTable?: SymbolTable, callForm?: PathCallForm, within?: string) => 'outside' | 'unfollowed' | {
        split: string[];
    } | undefined;
};
/** Which Cargo target a package-relative `.rs` path belongs to, following Cargo's target
 *  auto-discovery. `srcDir` is the target's module-tree root and `rootFiles` its crate-root
 *  files in probe order (both package-relative); `fileIsRoot` says whether `rel` IS the
 *  root. A shared helper under `tests/` (`tests/common/mod.rs`) belongs to whichever test
 *  crate declares it, so it gets the `tests/` tree with no root file to bind items to.
 *
 *  `targetPaths` are the `path`s of the manifest's `[[bin]]`, `[[test]]`, `[[example]]` and `[[bench]]` tables. Such a file is the root of its own crate, wherever it lies (ripgrep's `crates/core/main.rs`). A file outside `src/` belongs to the tree of the root whose directory is the deepest one holding it, a target's path or the library's path alike, not to the `src/` tree that holds no part of it; below `tests/`, `examples/` or `benches/` an auto-discovered `<dir>/<name>/main.rs` competes too. In that directory the library's root is probed first and one other root after it, as `src/lib.rs` before `src/main.rs`; two or more other roots there give none, since which of them declares the file's module cannot be told (as for `tests/common/`). A file under `src/` keeps the auto-discovered targets, so a `[[bin]]` that names `src/main.rs` changes nothing for the library beside it, and a library whose path lies outside `src/` is no root of a `src/` file, which is a module of `src/main.rs`.
 *
 *  `binFiles` are the `.rs` files lying directly in `src/bin/`, package-relative. A file of a directory there that holds no `main.rs` is a module of the binaries among them that declare it, so it gets the `src/bin/` tree with those files as `rootFiles`, and `byDeclaration` tells the caller that the directory is no crate of its own: the file's root is the one binary known to declare it, or none.
 *
 *  `declaredRoots` are the roots among `rootFiles` that are there only through a declared target lying directly in `src/`: they stand after the library and `src/main.rs`. Such a root decides the edition of a file only when it is known to compile the file; otherwise the library and `src/main.rs` decide it, as they did before those roots were told.
 *
 *  `buildScript` is the build script's path (`build.rs` unless `[package] build` names another file or turns it off), which roots its own crate; a file below its directory, when that is not the package root, is a module of it.
 *
 *  `inferMain` says whether Cargo infers `src/main.rs` as a binary; it does not when `autobins = false`, and then the file is a root only when a `[[bin]]` names it by `path` (or by a name equal to the package's, which the caller reports as `inferMain`), and is otherwise no root of any crate.
 *
 *  `undiscoveredDirs` are the directories among `src/bin`, `tests`, `examples` and `benches` whose auto-discovery the manifest turns off (`autobins = false`, `autotests = false`, …): there only declared targets are crates, a target's `path` or, for one that gives only a name (`namedTargets`, `<dir>/<name>`), `<dir>/<name>.rs` or `<dir>/<name>/main.rs` as Cargo infers it, and every other file belongs to the deepest root holding it, as a file outside `src/` does, or to no root. */
export declare function rustTargetFor(rel: string, existsInPackage: (sub: string) => boolean, libPath?: string, targetPaths?: readonly string[], undiscoveredDirs?: readonly string[], namedTargets?: readonly string[], inferMain?: boolean, droppedInferred?: readonly string[], inferLib?: boolean, binFiles?: readonly string[], buildScript?: string): {
    srcDir: string;
    rootFiles: string[];
    fileIsRoot: boolean;
    byDeclaration?: boolean;
    declaredRoots?: string[];
};
/** The parts of a Cargo.toml the Rust resolver needs. */
interface CargoDependencySpec {
    path?: string;
    package?: string;
    workspace: boolean;
    /** `base` is written (Cargo's unstable path bases): `path` is relative to a directory this reader does not know. */
    base?: boolean;
    /** The `git` URL a dependency comes from; empty when written but not readable as a string. */
    git?: string;
    /** The name of the alternative `registry` a dependency comes from; empty when written but not readable as a string. */
    registry?: string;
}
interface CargoManifest {
    crateName: string | undefined;
    libPath: string | undefined;
    /** The `path` of each `[[bin]]`, `[[test]]`, `[[example]]` and `[[bench]]` table that names one (an element of the array written inline, `bin = [{ path = … }]`, as much as a `[[bin]]` table), package-relative as written. */
    targetPaths: string[];
    /** The directories (`tests`, `examples`, `benches`) whose target auto-discovery `[package]` turns off (`autotests = false`, `autoexamples = false`, `autobenches = false`). */
    undiscoveredDirs: string[];
    /** The directories whose auto-discovery `[package]` turns on by writing the flag `true` (`autobins = true`): the one thing that keeps discovery on in an edition 2015 package that declares a target of that kind. */
    discoveredDirs: string[];
    /** The directories of the kinds (`src/bin`, `tests`, `examples`, `benches`) whose target array the manifest writes: a `[[bin]]` table, or an inline array, an empty `bin = []` included. */
    declaredDirs: string[];
    /** `<dir>/<name>` for each `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` that gives a `name` and no `path`: Cargo roots it at `<dir>/<name>.rs` or `<dir>/<name>/main.rs`, whether or not auto-discovery is on. */
    namedTargets: string[];
    /** `<dir>/<name>` for each `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` that gives a `name`, with or without a `path`: Cargo leaves out an inferred target of the same kind and name (`seen_names`). */
    declaredNames: string[];
    /** Whether a `[package]` table is written at all (a virtual workspace manifest has none, and no crate of its own). */
    hasPackage: boolean;
    /** `[package].edition` as written (`"2018"`), undefined when absent or inherited. */
    edition: string | undefined;
    /** `[package]` takes its edition from the workspace (`edition.workspace = true`). */
    editionInherited: boolean;
    /** `[workspace.package].edition`, which a member's `edition.workspace = true` inherits. */
    workspaceEdition: string | undefined;
    /** `[lib].edition` as written, undefined when absent: the edition of the library target alone. */
    libEdition: string | undefined;
    /** Whether a `[lib]` table is written, in any spelling: Cargo then has a library even where `src/lib.rs` is missing, at `src/<name>.rs` in edition 2015. */
    libDeclared: boolean;
    /** `[package].autolib` written as `false`: with no `[lib]` table Cargo then infers no library from `src/lib.rs`. */
    autolibOff: boolean;
    /** `[package].build` as written: the build script's path, `false` for none; undefined when absent, written `true` or not readable, where Cargo looks for `build.rs`. */
    build: string | false | undefined;
    /** The `[package].name` as written (a bin of that name and no path is rooted at `src/main.rs`). */
    packageName: string | undefined;
    /** Every `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` that writes an `edition` of its own. */
    targetEditions: CargoTargetEdition[];
    /** Whether a `[[bin]]` named like the package and giving no `path` is written: Cargo roots it at `src/main.rs`. */
    declaresMainBin: boolean;
    dependencies: Map<string, CargoDependencySpec>;
    workspaceDependencies: Map<string, CargoDependencySpec>;
    /** The `[patch.<source>]` tables: for each source named (`crates-io`, an alternative registry's name, or a git URL), its entries by the key written, each with the `path` and `package` it gives. */
    patches: Map<string, Map<string, CargoDependencySpec>>;
    /** Whether a `[workspace]` table is written at all, in any spelling: the manifest is a workspace root. */
    hasWorkspace: boolean;
}
/** The `edition` a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` table writes for its own target, and how its root file is told: by `path`, or by `name` alone (Cargo roots it in its kind's directory, or a bin named like the package at `src/main.rs`). */
interface CargoTargetEdition {
    kind: string;
    name: string | undefined;
    path: string | undefined;
    edition: string;
}
/** A minimal Cargo.toml reader over logical lines (`tomlLogicalLines`): `[package].name`, `[lib].name` / `.path`, the `path` of each `[[bin]]`, `[[test]]`, `[[example]]` and `[[bench]]` table (or element of that array written inline, `bin = [{ path = … }]`) and the `name` of a test, example or bench target that gives no `path`, the `[package]` flags `autobins`, `autotests`, `autoexamples` and `autobenches`, the `[package]` edition (written, inherited with `edition.workspace = true` from `[workspace.package]`, or absent), and the path / package / git / registry / workspace fields of dependency entries plus `[workspace.dependencies]` and the entries of the `[patch.<source>]` tables, and whether a `[workspace]` table is written, and the `[package]` `build`. A field is found by its full TOML key path, so every spelling of it reads alike: an inline table (`package = { name = … }`, `kit = { path = … }`), dotted keys such as `name.workspace = true` or `lib.path = …`, the `[dependencies.<name>]` table form, a dotted key that names the table itself (`dependencies.name.path` above the first header, `dependencies.name.path` inside `[workspace]` or `[target.<cfg>]`), and the dependency table written as one inline table (`dependencies = { name = { path = … } }`). A string value is read as TOML reads it, in any of its four forms (`tomlString`). The first declaration of a crate keeps it, whatever form it or a later declaration takes; only the lines of that one declaration fill its spec. Anything it does not recognise is ignored, which can only lose an edge, never invent one. */
export declare function parseCargoManifest(text: string): CargoManifest;
/** Does Rust source `text` declare an item called `name` (struct / enum / union / trait / type / fn / const / static / mod / macro_rules!), bind it with `extern crate` (the alias of `extern crate x as name;`, else the crate of `extern crate name;`), or bring it into scope with a `use`, anywhere in the file? It is the answer of a caller that passes no symbol table, and a word in a string or an item nested in a function satisfies it. With the table, what the top level binds is read from the parse tree instead (`topLevelItemNames` and `topLevelExternCrates` in the Rust extractor). */
export declare function rustFileDeclares(text: string, name: string): boolean;
/**
 * The source roots a Python project manifest names, each a POSIX path relative to the manifest's directory (`.` for the directory itself), from these keys only:
 *
 * - `pyproject.toml`: `[tool.setuptools.packages.find] where` (an array of strings), the empty key of `[tool.setuptools] package-dir` (an inline table, or the table `[tool.setuptools.package-dir]`), the `from` of each element of Poetry's `[tool.poetry] packages` (an array of inline tables; an element without `from` names the directory itself, and one with `to` makes the whole key name nothing), and the directory of each path in Hatch's `[tool.hatch.build.targets.wheel] packages` (an array of strings). A key is found by its full key path, so a dotted key under a parent table reads alike.
 * - `pyproject.toml`, from 1.2.0 also: maturin's `[tool.maturin] python-source` and the PDM backend's `[tool.pdm.build] package-dir` (each a string), and Hatch's `sources` under `[tool.hatch.build.targets.wheel]`, or under `[tool.hatch.build]` when the wheel target sets none, as an array of strings (each a prefix the wheel drops) or a mapping, inline or as its own table, whose every member maps a prefix to `""`; a member that rewrites a prefix to another names nothing for the whole key, and a wheel option so refused, or empty, still replaces the build-wide one.
 * - `setup.cfg`: the empty key of `[options] package_dir`, and the first directory of `[options.packages.find] where`, read as setuptools reads them (a list of lines, or of comma-separated items on one line).
 *
 * - `pyproject.toml`, from 1.3.0 also: uv's `[tool.uv.build-backend] module-root` (`""` is the manifest's directory) where `[build-system] build-backend` is `uv_build` (without a build system no tool reads it); Poetry's `[[tool.poetry.packages]]`; a key of the list above written inside an inline table (`find = { where = ["lib"] }`); and a `package-dir` that only maps named packages, each to a directory ending in the package's own path (`"pkg" = "lib/pkg"` names `lib`; the manifest's directory too, when `[tool.setuptools] packages` lists a package the mapping leaves out); and `[tool.hatch.build] packages`, which the wheel target's own replaces.
 *
 * Beside them, `setuptools` says what `[tool.setuptools]` `packages`, `find` without `where` and `py-modules` (and `[options]` `packages` and `py_modules` of `setup.cfg`) mean for the directory: with no `package-dir` and no `where`, setuptools installs from the manifest's own.
 *
 * Any other key gives nothing. A setting of the keys above whose form cannot be read (a value that is not a string, a `packages` element with `to`, a mapping that renames a directory, a path that is absolute, holds a backslash or climbs above the manifest's directory) names no root either, and is reported as `unfollowed`: a misread root moves every absolute import of a project, so the reader refuses rather than guesses.
 */
export declare function pythonManifestRoots(name: string, text: string): string[];
/** What one Python manifest says about where its project's code lies: the roots it names, and, when a setting that names one cannot be followed, the directories and package names that setting mentions. */
export interface PythonManifest {
    roots: string[];
    unfollowed?: {
        dirs: string[];
        names: string[];
    };
    /** The roots stand in place of the guess even when none is a directory (uv's `module-root`). */
    exclusive?: boolean;
    /** What setuptools is told to install, with no other directory to look in: it takes it from the manifest's own directory, never from a `src/` beside it. */
    setuptools?: SetuptoolsInstall;
    /** Set where `[build-system]` names a backend that is not setuptools: `other` reads no setting of setuptools; `own` lies in the project's own tree (`backend-path`), which nobody reads, and may wrap setuptools or not. */
    backend?: 'own' | 'other';
    /** The packages a mapping puts in a directory of their own, by dotted name, each with the root that holds it, or none where the mapping renames the directory: no other root of the project serves them. */
    moved?: MovedPackage[];
}
/** What setuptools installs, as `packages` (a list, or what `find` finds) and `py_modules` say; empty lists install nothing. */
interface SetuptoolsInstall {
    packages?: readonly string[] | SetuptoolsFind;
    modules?: readonly string[];
}
/** The options of `find`. An option in a form nobody reads makes `include` the empty list, which finds nothing. */
interface SetuptoolsFind {
    include?: readonly string[];
    exclude?: readonly string[];
    /** Whether a directory without an `__init__.py` is a package too. */
    namespaces: boolean;
}
interface MovedPackage {
    name: string;
    root?: string;
}
export declare function readPythonManifest(name: string, text: string): PythonManifest;
/** The `pythonpath` of the pytest configuration in the file called `name`, as pytest reads that file: undefined when the file holds no pytest configuration and pytest reads on, else the entries as written (none when the key is absent or has a form pytest refuses). */
export declare function pytestPythonpath(name: string, text: string): string[] | undefined;
/** The module path declared by go.mod text: `module x`, `module "x"`, ``module `x` ``, or
 *  the block form `module ( x )`. The first declaration wins; undefined when there is none. */
export declare function parseGoModulePath(text: string): string | undefined;
/** The modules go.mod text replaces with a local directory: each `replace <module> [<version>] => <dir>` (single-line and block form, quoted or bare) whose right side is one path beginning with `./` or `../`, as written, relative to the go.mod directory, with the version its left side names, if any. A replacement by another module and version, an absolute directory, and a line it cannot split into those parts give nothing. */
export declare function parseGoModReplaces(text: string): Array<{
    modulePath: string;
    dir: string;
    version?: string;
}>;
/** The version go.mod text requires of each module (`require <module> <version>`, single-line and block form); the first requirement of a module keeps it. */
export declare function parseGoModRequires(text: string): Map<string, string>;
/** The directories named by `use` directives in go.work text (single-line and block form,
 *  quoted or bare), as written — relative to the go.work directory. */
export declare function parseGoWorkUses(text: string): string[];
export {};
