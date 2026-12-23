import path from 'node:path';
import { explainTsMiss, resolveTsPath, resolveViteName, makeTsResolveDeps, splitPackageSpecifier, type TsCallForm } from './extractors/typescript-resolve.mjs';
import { makePythonResolver, type PythonLayout, type PythonProject } from './extractors/python-resolve.mjs';
import { explainGoImport, resolveGoImport, type GoResolveDeps } from './extractors/go-resolve.mjs';
import { resolveJavaFqn, resolveJavaPackageFiles, type JavaResolveDeps } from './extractors/java-resolve.mjs';
import { explainPhpMiss, resolvePhpFqn, parseComposerAutoload, type ComposerAutoload, type PhpResolveDeps } from './extractors/php-resolve.mjs';
import { explainRustMiss, resolveRustPath, RUST_MODULES_KNOWN_KEY, rustExternBindingKey, rustExternNameKey, rustConditionalGlobKey, rustGlobKey, rustModuleFileKey, rustModuleKey, rustInlinePathModuleKey, rustPathModuleKey, rustPathModuleNameKey, rustTopLevelItemKey, type RustResolveDeps, type RustCrateRoot, type RustCrateTree } from './extractors/rust-resolve.mjs';
import { declarationCount, type SymbolTable } from './symbol-table.mjs';
import { explainIncludeMiss, resolveIncludePath } from './extractors/include-resolve.mjs';
import { explainRubyRequireMiss, explainRubyRequireRelativeMiss, resolveRubyRequire, resolveRubyRequireRelative } from './extractors/ruby-resolve.mjs';
import { makeRepoLayout } from './repo-layout.mjs';
import type { PathCallForm, StyleAnswer, StyleCallForm, StyleUse } from './extractors/types.mjs';
import { resolveCssPath, type StyleResolveDeps } from './extractors/css-resolve.mjs';
import { resolveCssUrl } from './extractors/css-url-resolve.mjs';
import { resolveCssToolModule } from './extractors/css-tool-module.mjs';
import { resolveScssLoad } from './extractors/scss-resolve.mjs';
import { resolveLessImport, type LessResolveDeps } from './extractors/less-resolve.mjs';
import { resolveLessFile } from './extractors/less-file-resolve.mjs';
import { resolvePageImport } from './extractors/html-module-resolve.mjs';
import { makeStyleProject } from './extractors/style-project.mjs';
import { explainShellMiss, resolveShellPath, type ShellFiles } from './extractors/shell-resolve.mjs';
import { resolvePageAddress, resolvePageStyleAddress, type PageAnswer, type PageResolveDeps, type PageUse } from './extractors/html-resolve.mjs';
import { isSwiftManifest, makeSwiftModules } from './extractors/swift-modules-resolve.mjs';
import { makeSwiftRecordLookup, type SwiftLookup } from './extractors/swift-resolve.mjs';
import { diskFileView, joinRel, withoutExcluded, type FileSource, type FileView } from './file-view.mjs';
import { makeDiagnosticSink, MODULE_UNKNOWN, reportUnreadable, strictJsonFailure, type DiagnosticSink, type RelationDiagnostic } from './diagnostics.mjs';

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
export function makeResolvePathToFile(
  projectRoot: string,
  ownerOf?: (repoRelPosix: string) => string | undefined,
  isExcluded?: (repoRelPosix: string) => boolean,
  options?: ResolvePathOptions,
): ((specifier: string, fromFile: string, language: string, isPackage?: boolean, symbolTable?: SymbolTable, callForm?: PathCallForm, within?: string) => string | undefined) & {
  explainMiss: (specifier: string, fromFile: string, language: string, isPackage?: boolean, symbolTable?: SymbolTable, callForm?: PathCallForm, within?: string) => 'outside' | 'unfollowed' | { split: string[] } | undefined;
} {
  // Every read goes through one of two sources, and with a view given they are the same one. On the disk they differ in a single manner: a candidate probe exists only under the name its directory lists (on a case-insensitive file system existsSync would also find lib/root.rs as lib/Root.rs, issue 482), while a configuration read or a repository walk takes the file system's own rule.
  const probe: FileSource = options?.files ?? diskFileView(projectRoot, true);
  const plain: FileSource = options?.files ?? diskFileView(projectRoot, false);
  const exists = (repoRelPosix: string): boolean => probe.exists(repoRelPosix);
  const goDeps = makeGoResolveDeps(plain, probe, ownerOf, isExcluded);
  const javaDeps = makeJavaResolveDeps(probe, exists, isExcluded);
  const report = makeDiagnosticSink(options?.onDiagnostic);
  const layout = makeRepoLayout(projectRoot, plain, isExcluded, report);
  const phpDeps = makePhpResolveDeps(plain, exists, isExcluded, layout.composerMaps, report);
  const rustDeps = makeRustResolveDeps(plain, exists);
  // The Rust deps for one symbol table: a crate-root file binds `name` at its top level only when the table says so (as an item, see `rustTopLevelItemKey`, or with `extern crate`, see `rustExternNameKey`), and a file declares a module by name alone only when the table says so (see `rustModuleFileKey`).
  const rustDepsByTable = new WeakMap<SymbolTable, RustResolveDeps>();
  const rustDepsFor = (table: SymbolTable | undefined): RustResolveDeps => {
    if (table === undefined) return rustDeps;
    let deps = rustDepsByTable.get(table);
    if (deps === undefined) {
      // Whether `file` declares `key`, in constant time: nearly every file declares some keys (`mods:all`), so a search of the key's list would make a pass grow with the square of its files. The set of a key is made again when the key has gained files since.
      const filesOf = new Map<string, { count: number; files: ReadonlySet<string> }>();
      const declared = (file: string, key: string): boolean => {
        const count = table.defCount('rust', key);
        if (count === 0) return false;
        let known = filesOf.get(key);
        if (known === undefined || known.count !== count) {
          known = { count, files: new Set(table.filesFor('rust', key)) };
          filesOf.set(key, known);
        }
        return known.files.has(file);
      };
      const declaresModule: RustModuleDeclared = (file, modulePath) => (declared(file, rustModuleFileKey(modulePath)) ? 'always' : declared(file, rustModuleFileKey(modulePath, true)) ? 'cfg' : undefined);
      // Whether a module that a top-level glob of `rootFile` names declares `name` at its own top level (`mod types; pub use types::*;` brings in what `types` defines), and no second one does through a glob as certain as its own. The module is a file of the root's own tree, which starts in the root's directory, and the root names it by its path from there, bare or after `self` or `crate`. Two such modules make the name ambiguous, which Rust refuses where it is used, unless a `cfg` may remove all but one of their globs (`#[cfg(unix)] pub use unix::*;` beside `#[cfg(windows)] pub use windows::*;`), where on any one target at most one may be there.
      // The answer for a root and a name, kept while the table has taken no declaration since: the files of a name every file brings in with a `use` are many, and the question is asked again for each path that ends in the name. The answer reads the name's files and the root's glob keys, so any declaration renews it.
      const globAnswers = new Map<string, { declarations: number; brings: boolean }>();
      const globBrings = (rootFile: string, name: string): boolean => {
        const key = rustTopLevelItemKey(name);
        if (!table.has('rust', key)) return false;
        const declarations = declarationCount(table);
        const memo = `${rootFile}\0${name}`;
        const known = globAnswers.get(memo);
        if (known !== undefined && known.declarations === declarations) return known.brings;
        const brings = globModulesBring(rootFile, key);
        globAnswers.set(memo, { declarations, brings });
        return brings;
      };
      const globModulesBring = (rootFile: string, key: string): boolean => {
        const dir = path.posix.dirname(rootFile) === '.' ? '' : path.posix.dirname(rootFile);
        // Module path → whether a glob that nothing can switch off brings it in.
        const modules = new Map<string, boolean>();
        for (const file of table.filesFor('rust', key)) {
          const below = file === rootFile || !file.endsWith('.rs') ? undefined : dir === '' ? file : file.startsWith(`${dir}/`) ? file.slice(dir.length + 1) : undefined;
          if (below === undefined) continue;
          const names = below.slice(0, -'.rs'.length).split('/');
          if (names[names.length - 1] === 'mod') names.pop();
          const modulePath = names.join('::');
          if (modulePath === '') continue;
          const spellings = [modulePath, `self::${modulePath}`, `crate::${modulePath}`].filter((spelling) => declared(rootFile, rustGlobKey(spelling)));
          if (spellings.length > 0) modules.set(modulePath, (modules.get(modulePath) ?? false) || spellings.some((spelling) => !declared(rootFile, rustConditionalGlobKey(spelling))));
        }
        return modules.size === 1 || (modules.size > 1 && [...modules.values()].filter(Boolean).length <= 1);
      };
      // The files whose `mod` loads `file` through a `path` attribute: relative to the declaring file's directory, or from inside an inline module relative to the directory that file's modules lie in. A module root and a file loaded through a `path` attribute itself hold their modules in their own directory (a mod.rs, a crate root of any name, a file the attribute names); any other file holds them in a directory named after it, a module file named lib.rs or main.rs too.
      const holdsModulesBeside = (by: string, depth: number): boolean =>
        path.posix.basename(by) === 'mod.rs' || rustDeps.crateRootFor(by, declaresModule)?.fileIsRoot === true || (depth < 8 && loadersOf(by, depth + 1).length > 0);
      const loadersOf = (file: string, depth: number): string[] => {
        const nameKey = rustPathModuleNameKey(path.posix.basename(file));
        if (!table.has('rust', nameKey)) return [];
        return table.filesFor('rust', nameKey).filter((by) => {
          if (declared(by, rustPathModuleKey(path.posix.relative(path.posix.dirname(by), file)))) return true;
          const dir = path.posix.dirname(by);
          const modulesDir = holdsModulesBeside(by, depth) ? dir : path.posix.join(dir, path.posix.basename(by, '.rs'));
          return declared(by, rustInlinePathModuleKey(path.posix.relative(modulesDir, file)));
        });
      };
      deps = {
        ...rustDeps,
        crateRootFor: (fromFile) => rustDeps.crateRootFor(fromFile, declaresModule),
        externCrateFor: (fromFile, file, name) => (declared(file, rustExternNameKey(name)) ? rustDeps.crateBoundBy(fromFile, (crate) => declared(file, rustExternBindingKey(name, crate))) : undefined),
        pathLoaders: (file) => loadersOf(file, 0),
        moduleDeclared: (file, modulePath) => (declared(file, rustModuleKey(modulePath)) ? true : declared(file, RUST_MODULES_KNOWN_KEY) ? false : undefined),
        rootDeclares: (rootFile, name, asItem = false) => declared(rootFile, rustTopLevelItemKey(name)) || (!asItem && declared(rootFile, rustExternNameKey(name))) || globBrings(rootFile, name),
      };
      rustDepsByTable.set(table, deps);
    }
    return deps;
  };
  // One Python resolver for the whole pass: it memoizes its probes and indexes the discovered roots by the names they hold (issue 013).
  const pythonLayout = makePythonProjectRoots(plain, isExcluded);
  const python = makePythonResolver(exists, isExcluded, () => pythonLayout().projects, (repoRelPosix) => plain.list(repoRelPosix)?.map((e) => e.name), () => pythonLayout().pytest);
  // TS/JS: a candidate is a FILE (a directory named like `./x.config` is never a module), and
  // non-relative specifiers read tsconfig `paths`/`baseUrl` and in-repo package.json files.
  const isFile = (repoRelPosix: string): boolean => probe.isFile(repoRelPosix);
  const tsDeps = makeTsResolveDeps(plain, isExcluded, report);
  const styleDeps: StyleResolveDeps = { files: withoutExcluded(probe, isExcluded), packages: tsDeps, project: makeStyleProject(withoutExcluded(plain, isExcluded), tsDeps, report) };
  const lessDeps: LessResolveDeps = {
    files: styleDeps.files,
    packageOf: (specifier, fromFile) => {
      const name = splitPackageSpecifier(specifier)?.[0];
      if (name === undefined) return undefined;
      if (tsDeps.packageNamed(name, fromFile) !== undefined) return 'repository';
      return tsDeps.declaresDependency?.(name, fromFile) === true ? 'outside' : undefined;
    },
  };
  const styleAnswer = (specifier: string, fromFile: string, language: StyleUse['language'], callForm: StyleCallForm): StyleAnswer => {
    const use = { specifier, fromFile, language, callForm };
    // A style written in a page counts `/` and `<base href>` as the page does.
    const ofPage = callForm !== 'computed' && /\.html?$/i.test(fromFile) ? resolvePageStyleAddress(specifier, fromFile, pageDeps) : null;
    if (ofPage !== null) return ofPage;
    switch (callForm) {
      case 'style-import':
      case 'style-import-css':
      case 'style-from':
        return resolveCssPath(use, styleDeps);
      case 'url':
      case 'url-nested':
      case 'url-value':
      case 'url-value-nested':
      case 'url-string':
        return resolveCssUrl(use, styleDeps);
      case 'style-tool':
        return resolveCssToolModule(use, styleDeps);
      case 'sass-use':
      case 'sass-import':
        return resolveScssLoad(use, styleDeps);
      case 'less-import':
      case 'less-inline':
        return resolveLessImport(use, lessDeps);
      case 'less-plugin':
      case 'less-data-uri':
      case 'less-image':
        return resolveLessFile(use, lessDeps);
      case 'computed':
        return { miss: 'unfollowed' };
    }
  };
  const pageFiles = withoutExcluded(probe, isExcluded);
  const pageDeps: PageResolveDeps = {
    files: pageFiles,
    nearestPackageJson: (fromFile) => {
      const found = tsDeps.nearestPackage(fromFile);
      return found === undefined ? undefined : joinRel(found.dir, 'package.json');
    },
    viteName: (name, page, find, standard) => resolveViteName(name, page, find, standard, tsDeps),
    sourceOf: (packageDir, file) => {
      const source = tsDeps.sourceOfOutput?.(packageDir, file, (candidate) => pageFiles.isFile(candidate));
      return typeof source === 'string' ? source : undefined;
    },
  };
  const pageAnswer = (specifier: string, fromFile: string, callForm: PageUse['callForm'] | 'computed'): PageAnswer =>
    callForm === 'computed' ? { miss: 'unfollowed' } : resolvePageAddress({ specifier, fromFile, callForm }, pageDeps);
  const swiftModules = makeSwiftModules(plain, report);
  const swiftLookups = new WeakMap<SymbolTable, { declarations: number; lookup: SwiftLookup }>();
  // Folder → the project that stands there, or null. A project is what only Xcode, XcodeGen or Tuist reads.
  const projects = new Map<string, string | null>();
  const projectIn = (dir: string): string | null => {
    let found = projects.get(dir);
    if (found === undefined) {
      const here = (plain.list(dir) ?? []).filter(({ name, kind }) => (kind === 'dir' ? name.endsWith('.xcodeproj') : name === 'project.yml' || (name === 'Project.swift' && plain.read(joinRel(dir, name))?.includes('ProjectDescription') === true))).map(({ name }) => name).sort();
      // The other projects of a folder are made from its project.yml.
      const name = here.includes('project.yml') ? 'project.yml' : here[0];
      projects.set(dir, (found = name === undefined ? null : joinRel(dir, name)));
    }
    return found;
  };
  const reportUnknownModule = (fromFile: string): void => {
    // No target holds the manifest of a package, whose own files are in modules all the same.
    if (report === undefined || isSwiftManifest(fromFile) || swiftModules.moduleOf(fromFile) !== undefined) return;
    for (let dir = fromFile; dir !== ''; ) {
      dir = dir.slice(0, Math.max(dir.lastIndexOf('/'), 0));
      const project = projectIn(dir);
      if (project === null) continue;
      report(MODULE_UNKNOWN, project, `${project}: its Swift files are in modules no Package.swift names, so a name they declare for one another is not followed`);
      return;
    }
  };
  // The records of every Swift file are put together once for each state of the table. One owner of all files a name may lead to names the first of them; two name none.
  const swiftAnswer = (specifier: string, fromFile: string, symbolTable: SymbolTable | undefined, callForm: PathCallForm | undefined, within: string | undefined): { file: string } | { miss: 'outside' | 'unfollowed' | { split: string[] } } | undefined => {
    if (symbolTable === undefined) return undefined;
    reportUnknownModule(fromFile);
    const declarations = declarationCount(symbolTable);
    let kept = swiftLookups.get(symbolTable);
    if (kept?.declarations !== declarations) {
      kept = { declarations, lookup: makeSwiftRecordLookup(symbolTable.valuesOf('swift', 'file'), swiftModules) };
      swiftLookups.set(symbolTable, kept);
    }
    // The lookup keeps the names it was asked for, and a name cut from the text of a file keeps the whole text in memory, so it is handed a copy.
    const answer = kept.lookup.resolve(JSON.parse(JSON.stringify(specifier)) as string, callForm ?? '', fromFile, within ?? '');
    if (typeof answer === 'string') return { miss: answer };
    const files = ('files' in answer ? answer.files : answer.ambiguous).filter((file) => !(isExcluded?.(file) ?? false));
    const owned = files.flatMap((file) => {
      const owner = ownerOf?.(file);
      return owner === undefined ? [] : [{ file, owner }];
    });
    if (new Set(owned.map((o) => o.owner)).size > 1) return { miss: { split: files } };
    const file = owned[0]?.file ?? files[0];
    return file === undefined ? undefined : { file };
  };
  const shellFiles: ShellFiles = { isFile, isExcluded, filesNamed: layout.filesNamed };
  // A script of a page follows the browser or Vite, not TypeScript. null: the rules of TypeScript hold.
  const pageImport = (specifier: string, fromFile: string, callForm: TsCallForm | undefined): PageAnswer | null => {
    if (!/\.html?$/i.test(fromFile)) return null;
    if (callForm !== 'new-url') return resolvePageImport({ specifier, fromFile, callForm }, pageDeps);
    // In a script of a page `import.meta.url` is the address a `<base href>` sets.
    return specifier.startsWith('.') ? resolvePageStyleAddress(specifier, fromFile, pageDeps) : null;
  };
  const resolvePathToFile = (specifier: string, fromFile: string, language: string, isPackage = false, symbolTable: SymbolTable | undefined = undefined, callForm: PathCallForm | undefined = undefined, within: string | undefined = undefined): string | undefined => {
    if (language === 'swift') {
      const answer = swiftAnswer(specifier, fromFile, symbolTable, callForm, within);
      return answer !== undefined && 'file' in answer ? answer.file : undefined;
    }
    if (language === 'typescript' || language === 'tsx' || language === 'javascript') {
      const answer = pageImport(specifier, fromFile, callForm as TsCallForm | undefined);
      if (answer !== null) return answer !== undefined && 'file' in answer ? answer.file : undefined;
      return resolveTsPath(specifier, fromFile, isFile, tsDeps, callForm as TsCallForm | undefined);
    }
    if (language === 'css' || language === 'scss' || language === 'less') {
      const answer = styleAnswer(specifier, fromFile, language, callForm as StyleCallForm);
      return answer !== undefined && 'file' in answer ? answer.file : undefined;
    }
    if (language === 'html') {
      const answer = pageAnswer(specifier, fromFile, callForm as PageUse['callForm'] | 'computed');
      return answer !== undefined && 'file' in answer ? answer.file : undefined;
    }
    if (language === 'bash' || language === 'zsh') return resolveShellPath(specifier, fromFile, callForm, shellFiles);
    if (language === 'python') {
      return python(specifier, fromFile);
    }
    if (language === 'go') {
      return resolveGoImport(specifier, fromFile, goDeps);
    }
    if (language === 'java') {
      if (isPackage) {
        // Wildcard package import: `resolveJavaPackageFiles` already committed to the
        // first ANCESTOR ROOT with at least one LIVE (non-excluded) file — an
        // excluded-only root is skipped exactly like an empty one (see
        // java-resolve.ts's own doc comment) — so `files` here is already the live set
        // to decide ownership over. Exactly one distinct owner among them → attribute
        // one of its files; 2+ distinct owners → still split → silence.
        //
        // No `sole` owner found covers TWO different situations: `files` is empty (the
        // package was found nowhere live — `files[0]` is naturally `undefined`, the
        // same silence a wholly-unmapped package gets), or `files` is non-empty but no
        // owner claims any of it (a package no unit owns has no owner for ANY file — an
        // ordinary case, not the exception). The fallback picks `files[0]` either way rather than
        // returning `undefined` outright: a caller that is not the owner index
        // (a lookup by another grouping) still needs a live, non-excluded file to find the
        // package's matched type — silencing unconditionally here made every wildcard
        // import into an unowned package invisible to that lookup, exclusion or not.
        const files = resolveJavaPackageFiles(specifier, fromFile, javaDeps);
        let sole: string | undefined;
        for (const f of files) {
          const owner = ownerOf?.(f);
          if (owner === undefined) continue; // unmapped file is not part of the owner set
          if (sole === undefined) {
            sole = owner;
          } else if (owner !== sole) {
            return undefined; // 2+ distinct owners among the live set → split package → silence
          }
        }
        if (sole === undefined) return files[0];
        const soleOwned = files.filter((f) => ownerOf?.(f) === sole);
        return soleOwned[0];
      }
      return resolveJavaFqn(specifier, fromFile, javaDeps);
    }
    if (language === 'php') {
      return resolvePhpFqn(specifier, fromFile, phpDeps);
    }
    if (language === 'rust') {
      return resolveRustPath(specifier, fromFile, exists, rustDepsFor(symbolTable));
    }
    if (language === 'c' || language === 'cpp') {
      // C and C++ share ONE include resolver: a quoted include resolves next to the
      // includer first, then under the include roots — a compile_commands.json's -iquote/-I
      // roots when one exists, else a conservative probe of the repository root and every
      // `include/` directory — with the exactly-one-hit rule (see include-resolve.ts's own
      // doc comment). An angle include resolves only under a database's -I roots. The
      // header's owner is the dependency target (header and implementation share an owner).
      return resolveIncludePath(specifier, fromFile, exists, layout.includeRoots);
    }
    if (language === 'ruby') {
      // `require_relative '<lit>'` resolves relative to the requiring file's directory (`.rb`
      // appended); a plain `require '<lit>'` (the hint's `callForm` `require`) under the
      // load-path roots the repository gives the requiring file. Constant references carry no path — they route through
      // the SymbolTable, so they never reach this branch.
      return callForm === 'require' ? resolveRubyRequire(specifier, fromFile, exists, layout.rubyLoadPath) : resolveRubyRequireRelative(specifier, fromFile, exists);
    }
    return undefined;
  };
  // Why a path bound no file, for the resolver's `classifyUse`: asked only after the function above answered undefined for the same arguments.
  const explainMiss = (specifier: string, fromFile: string, language: string, _isPackage?: boolean, symbolTable?: SymbolTable, callForm?: PathCallForm, within?: string): 'outside' | 'unfollowed' | { split: string[] } | undefined => {
    if (language === 'swift') {
      const answer = swiftAnswer(specifier, fromFile, symbolTable, callForm, within);
      return answer !== undefined && 'miss' in answer ? answer.miss : undefined;
    }
    if (language === 'typescript' || language === 'tsx' || language === 'javascript') {
      const answer = pageImport(specifier, fromFile, callForm as TsCallForm | undefined);
      if (answer !== null) return answer !== undefined && 'miss' in answer ? answer.miss : undefined;
      return explainTsMiss(specifier, fromFile, tsDeps, callForm as TsCallForm | undefined);
    }
    if (language === 'css' || language === 'scss' || language === 'less') {
      const answer = styleAnswer(specifier, fromFile, language, callForm as StyleCallForm);
      return answer !== undefined && 'miss' in answer ? answer.miss : undefined;
    }
    if (language === 'html') {
      const answer = pageAnswer(specifier, fromFile, callForm as PageUse['callForm'] | 'computed');
      return answer !== undefined && 'miss' in answer ? answer.miss : undefined;
    }
    if (language === 'bash' || language === 'zsh') return explainShellMiss(specifier, fromFile, callForm, shellFiles);
    if (language === 'python') return python.explain(specifier, fromFile);
    if (language === 'go') return explainGoImport(specifier, fromFile, goDeps);
    if (language === 'php') return explainPhpMiss(specifier, fromFile, phpDeps);
    if (language === 'rust') return explainRustMiss(specifier, fromFile, exists, rustDepsFor(symbolTable));
    if (language === 'c' || language === 'cpp') return explainIncludeMiss(specifier, fromFile, exists, layout.includeRoots);
    if (language === 'ruby') return callForm === 'require' ? explainRubyRequireMiss(specifier, fromFile, exists, layout.rubyLoadPath) : explainRubyRequireRelativeMiss(specifier, fromFile);
    return undefined;
  };
  return Object.assign(resolvePathToFile, { explainMiss });
}

/**
 * Build the disk-backed Rust resolution capabilities for a project root. A Rust path
 * (`crate::a::b`) resolves through a crate's module tree. The PACKAGE is the nearest
 * ancestor of the importing file that contains a `Cargo.toml`; which CRATE of that package
 * the file belongs to follows Cargo's target auto-discovery (`src/lib.rs` / `src/main.rs`
 * for `src/**`, `src/bin/<x>.rs` and `src/bin/<x>/main.rs`, `tests/`, `examples/`,
 * `benches/`, `build.rs` (or the file `[package] build` names, none with `build = false`), each of the last three unless `[package]` turns its discovery off) and the `path` of each `[[bin]]`, `[[test]]`, `[[example]]` and `[[bench]]` table, written as tables or inline — see `rustTargetFor`. The package's crate name (`[lib].name`,
 * else `[package].name`, hyphens → underscores) addresses its library from any target.
 *
 * In-repo PATH DEPENDENCIES (`[dependencies]`, `[dev-dependencies]`,
 * `[build-dependencies]` and their `[target.*]` forms; inline `{ path = … }`, the
 * `[dependencies.<name>]` table form, the whole table as one inline table, and `{ workspace = true }` inherited from the nearest
 * `[workspace.dependencies]`) map the name code uses (`package =` renames honoured) to that
 * crate's library tree. A path that leaves the repository, or points at a directory with no
 * Cargo.toml, is ignored. A registry or git dependency that a `[patch.<source>]` entry with a path
 * replaces is the path dependency too: Cargo reads `[patch]` from the workspace root only, and the
 * entry's path is relative to that manifest.
 *
 * Every manifest and crate-root file is read at most once per factory instance (cached) —
 * they are stable across one pass. No Cargo.toml ancestor → undefined crate root, which the
 * resolver treats as silence (it never guesses a source root).
 *
 * NOTE: makeResolvePathToFile's deps are pure filesystem access;
 * reading Cargo.toml / a crate-root file there is fine — it reads a file, it does not parse
 * source into a tree.
 */
function makeRustResolveDeps(
  plain: FileSource,
  exists: (repoRelPosix: string) => boolean,
): RustResolveDeps & { crateRootFor(fromFile: string, declaresModule?: RustModuleDeclared): RustCrateRoot | undefined; crateBoundBy(fromFile: string, binds: (crate: string) => boolean): RustCrateTree | undefined } {
  // Cache: directory (repo-rel POSIX, '' = root) → the Cargo.toml read there (null = none).
  const manifestByDir = new Map<string, CargoManifest | null>();
  // Cache: directory → the nearest Cargo.toml directory at or above it (null = none).
  const packageDirByDir = new Map<string, string | null>();
  // Cache: crate-root file → its text with comments stripped ('' when unreadable).
  const rootTextByFile = new Map<string, string>();

  function manifestAt(dir: string): CargoManifest | undefined {
    if (!manifestByDir.has(dir)) {
      const text = plain.read(joinRel(dir, 'Cargo.toml'));
      manifestByDir.set(dir, text === undefined ? null : parseCargoManifest(text));
    }
    return manifestByDir.get(dir) ?? undefined;
  }

  /** The nearest directory at or above `dir` holding a Cargo.toml, or undefined. */
  function packageDirFrom(dir: string): string | undefined {
    const visited: string[] = [];
    let cur = dir;
    let found: string | null = null;
    for (;;) {
      const cached = packageDirByDir.get(cur);
      if (cached !== undefined) {
        found = cached;
        break;
      }
      visited.push(cur);
      if (plain.exists(joinRel(cur, 'Cargo.toml'))) {
        found = cur;
        break;
      }
      if (cur === '') break;
      const parent = path.posix.dirname(cur);
      cur = parent === '.' ? '' : parent;
    }
    for (const v of visited) packageDirByDir.set(v, found);
    return found ?? undefined;
  }

  function dirOf(file: string): string {
    const d = path.posix.dirname(toPosix(file));
    return d === '.' ? '' : d;
  }

  function under(dir: string, sub: string): string | undefined {
    const joined = path.posix.normalize(dir === '' ? sub : path.posix.join(dir, sub));
    if (joined === '..' || joined.startsWith('../') || path.posix.isAbsolute(joined)) return undefined;
    return joined === '.' ? '' : joined;
  }

  /** The library tree of the package at `pkgDir`, or undefined when it has none: Cargo (`normalize_lib`, `autolib`) infers no library for a package that writes `autolib = false` and has no `[lib]` table, so its `src/lib.rs` is no library and no crate name addresses it. */
  function libTreeOf(pkgDir: string, manifest: CargoManifest | undefined): { srcDir: string; rootFiles: string[] } | undefined {
    if (manifest !== undefined && manifest.autolibOff && !manifest.libDeclared) return undefined;
    const rootFile = under(pkgDir, libPathOf(pkgDir, manifest) ?? 'src/lib.rs') ?? under(pkgDir, 'src/lib.rs')!;
    return { srcDir: dirOf(rootFile), rootFiles: [rootFile] };
  }

  /** The library's path, package-relative as written: `[lib].path`, or (Cargo's `normalize_lib`, edition 2015 only) `src/<name>.rs` for a `[lib]` table that gives no `path` when `src/lib.rs` is missing and that file exists. Undefined for the default, `src/lib.rs`. */
  function libPathOf(pkgDir: string, manifest: CargoManifest | undefined): string | undefined {
    if (manifest === undefined || manifest.libPath !== undefined || !manifest.libDeclared || manifest.crateName === undefined) return manifest?.libPath;
    const at = (sub: string): string => (pkgDir === '' ? sub : `${pkgDir}/${sub}`);
    const legacy = `src/${manifest.crateName}.rs`;
    return !exists(at('src/lib.rs')) && exists(at(legacy)) && isEdition2015(pkgDir, manifest) ? legacy : undefined;
  }

  function crateRootFor(fromFile: string, declaresModule?: RustModuleDeclared): RustCrateRoot | undefined {
    const file = toPosix(fromFile);
    const pkgDir = packageDirFrom(dirOf(file));
    if (pkgDir === undefined) return undefined;
    const manifest = manifestAt(pkgDir);
    const crateName = manifest?.crateName;
    const lib = libTreeOf(pkgDir, manifest);
    const rel = pkgDir === '' ? file : file.slice(pkgDir.length + 1);
    // Target sub-paths are package-relative and never climb, so a plain join is exact.
    const at = (sub: string): string => (pkgDir === '' || sub === '' ? pkgDir + sub : `${pkgDir}/${sub}`);
    // Cargo (edition 2015 only, `target_path` and `legacy_bin_path`): a `[[bin]]` that gives a name and no `path`, and is found as neither or as more than one of `src/bin/<name>.rs`, `src/bin/<name>/main.rs` and (named like the package) `src/main.rs`, is built from `src/<name>.rs` when the package has no library, else `src/main.rs`, else `src/bin/main.rs`. A bin found twice that takes such a path is rooted there alone.
    // Cargo (`normalize_lib`, `autolib`): with `autolib = false` and no `[lib]` table the package has no library, and `src/lib.rs` is no root. `has_lib` is whether a library is configured (a `[lib]` table) or inferred, not whether a file stands at its path.
    const inferLib = manifest === undefined || !manifest.autolibOff || manifest.libDeclared;
    const legacyPaths: string[] = [];
    const sharedNameBins = new Set<string>();
    if (manifest !== undefined && isEdition2015(pkgDir, manifest)) {
      const hasLib = manifest.libDeclared || (inferLib && exists(at('src/lib.rs')));
      for (const named of manifest.namedTargets) {
        // Cargo (edition 2015 only, `target_path` and `legacy_bench_path`): a `[[bench]]` named `bench` that gives no path and is found as neither or as more than one of `benches/bench.rs` and `benches/bench/main.rs` is built from `src/bench.rs`, when that file exists.
        if (named === 'benches/bench') {
          if (['benches/bench.rs', 'benches/bench/main.rs'].filter((p) => exists(at(p))).length !== 1 && exists(at('src/bench.rs'))) legacyPaths.push('src/bench.rs');
          continue;
        }
        if (!named.startsWith('src/bin/')) continue;
        const name = named.slice('src/bin/'.length);
        const inferred = [`${named}.rs`, `${named}/main.rs`, ...(name === manifest.packageName ? ['src/main.rs'] : [])].filter((p) => exists(at(p)));
        if (inferred.length === 1) continue;
        const legacy = [...(hasLib ? [] : [`src/${name}.rs`]), 'src/main.rs', 'src/bin/main.rs'].find((p) => exists(at(p)));
        if (legacy === undefined) continue;
        legacyPaths.push(legacy);
        if (inferred.length > 1) sharedNameBins.add(named);
      }
    }
    // Cargo (edition 2015, `toml_targets_and_inferred`): a package that declares a target of a kind (bin, test, example, bench) turns that kind's auto-discovery off unless its flag (`autobins = true`, …) keeps it on; from 2018 on discovery is always on.
    const undiscovered = manifest === undefined ? [] : [...manifest.undiscoveredDirs, ...(isEdition2015(pkgDir, manifest) ? manifest.declaredDirs.filter((d) => !manifest.undiscoveredDirs.includes(d) && !manifest.discoveredDirs.includes(d)) : [])];
    const namedTargets = manifest?.namedTargets.filter((n) => !sharedNameBins.has(n));
    const declaresMainBin = (manifest?.declaresMainBin ?? false) && !sharedNameBins.has(`src/bin/${manifest?.packageName}`);
    // Cargo (`toml_targets_and_inferred`, every edition): an inferred target whose name a declared target of its kind has (`seen_names`) is left out, whatever path the declared one takes, and so is the one that shares its path (`seen_paths`, which leaves the file a root through the declared target). The inferred `src/main.rs` carries the package's name. A file left out is a root only through a declared target.
    const droppedInferred = (manifest?.declaredNames ?? []).flatMap((n) => [`${n}.rs`, `${n}/main.rs`, ...(n === `src/bin/${manifest?.packageName}` && !declaresMainBin ? ['src/main.rs'] : [])]).filter((p) => exists(at(p)));
    const target = rustTargetFor(rel, (sub) => exists(at(sub)), libPathOf(pkgDir, manifest), [...(manifest?.targetPaths ?? []), ...legacyPaths], undiscovered, namedTargets, !undiscovered.includes('src/bin') || declaresMainBin, droppedInferred, inferLib, rel.startsWith('src/bin/') ? srcBinFiles(pkgDir) : [], buildScriptOf(manifest));
    // Where a tree has several crate roots (`src/lib.rs` beside `src/main.rs`, a `[[bin]]` in `src/`, the binaries of `src/bin/` over a directory without `main.rs`), the roots that compile the file are those a chain of plain `mod` declarations leads to (`rootsCompiling`): certainly, or under a `cfg`. Nothing is concluded from a root the chain does not reach: it may still compile the file through a `path` attribute, `include!` or a macro.
    const existingRoots = target.rootFiles.filter((f) => exists(at(f)));
    const declaredRoots = target.declaredRoots ?? [];
    const severalRoots = target.byDeclaration === true || (!target.fileIsRoot && (existingRoots.length > 1 || existingRoots.some((f) => declaredRoots.includes(f))));
    const compiling = severalRoots && declaresModule !== undefined ? rootsCompiling(rel, target.srcDir, existingRoots, at, declaresModule) : { certain: [], conditional: [] };
    const reached = [...compiling.certain, ...compiling.conditional];
    if (target.byDeclaration === true) {
      // A directory of `src/bin/` without `main.rs` is no crate, so nothing is read from a root of its own. Its files are modules of the binaries known to declare them, probed as the roots of one tree are: the one that certainly compiles them, then those that compile them under a `cfg`. With none known, or two or more that certainly compile them, `crate::` names no root that can be told; a binary under a `cfg` is never one of the two.
      const unrooted = reached.length === 0 || compiling.certain.length > 1;
      return { srcDir: at(target.srcDir), crateName, rootFiles: unrooted ? [] : reached.map(at), fileIsRoot: false, lib: lib ?? null, crateRelativeUses: !unrooted && targetIsEdition2015(pkgDir, manifest, reached), ...(unrooted ? { unrooted } : {}) };
    }
    // Two or more roots that certainly compile the file: `crate::` is a different root in each, so a root item binds none. Otherwise the roots are probed in order: the one that certainly compiles the file, then those that compile it under a `cfg`, which proves nothing about the others, then the rest in their usual order, since one of them may compile the file too.
    const rootsShared = compiling.certain.length > 1;
    const rootFiles = rootsShared ? compiling.certain : [...reached, ...target.rootFiles.filter((f) => !reached.includes(f))];
    // The edition of a file is the edition of the crates that compile it. The roots a chain reaches decide it when they agree; so do the roots Cargo infers for the tree (the library and `src/main.rs`), which decided it before a target declared in `src/` was a root of the tree, and one of which may compile the file by a way that is not followed. An edition 2015 `use` path then names an item of the roots that are edition 2015, never of a root with another edition.
    const inferredRoots = existingRoots.filter((f) => !declaredRoots.includes(f));
    const relativeRoots = severalRoots
      ? [...new Set([...(reached.length > 0 && targetIsEdition2015(pkgDir, manifest, reached) ? reached : []), ...(inferredRoots.length > 0 && targetIsEdition2015(pkgDir, manifest, inferredRoots) ? inferredRoots : [])])]
      : undefined;
    return {
      srcDir: at(target.srcDir),
      crateName,
      rootFiles: rootFiles.map(at),
      fileIsRoot: target.fileIsRoot,
      lib: lib ?? null,
      crateRelativeUses: relativeRoots === undefined ? targetIsEdition2015(pkgDir, manifest, existingRoots) : relativeRoots.length > 0,
      ...(rootsShared ? { rootsShared } : {}),
      ...(relativeRoots === undefined ? {} : { crateRelativeRoots: relativeRoots.map(at) }),
    };
  }

  /** The package-relative path of the build script (Cargo's `normalize_build`): `build.rs` unless `[package] build` names a file, or is `false`, which means none. A path that climbs out of the package names none. */
  function buildScriptOf(manifest: CargoManifest | undefined): string | undefined {
    if (manifest?.build === false) return undefined;
    return under('', manifest?.build ?? 'build.rs');
  }

  /** The `.rs` files lying directly in `src/bin/` of the package at `pkgDir`, package-relative. */
  function srcBinFiles(pkgDir: string): string[] {
    return (plain.list(joinRel(pkgDir, 'src/bin')) ?? []).filter((e) => e.kind === 'file' && e.name.endsWith('.rs')).map((e) => `src/bin/${e.name}`);
  }

  /** The roots among `roots` that compile `file`, a file below the tree directory `srcDir` (all package-relative; `at` makes a path repository-relative): those from which a chain of plain `mod` declarations leads down to the file. A module file is declared by the file of a module above it, which names the path between them (`declaresModule`: `x` for `mod x;`, `outer/x` for one inside the inline module `outer`), and so on up to a root lying in `srcDir` itself. `certain` holds the roots with a chain no `cfg` can remove; `conditional` those whose every chain passes a declaration under a `cfg`, so they compile the file in some configuration at most. Both are lower bounds: a root in neither may compile the file as well, through a `path` attribute, `include!`, a macro, or a declaration in a file that did not parse. A file outside `srcDir` has no chain, so none. */
  function rootsCompiling(file: string, srcDir: string, roots: string[], at: (sub: string) => string, declaresModule: RustModuleDeclared): { certain: string[]; conditional: string[] } {
    const below = srcDir === '' ? file : file.startsWith(`${srcDir}/`) ? file.slice(srcDir.length + 1) : undefined;
    if (below === undefined || !below.endsWith('.rs')) return { certain: [], conditional: [] };
    // Root → whether a chain without a `cfg` reaches it.
    const found = new Map<string, boolean>();
    // Module file → whether it was climbed from a chain without a `cfg`; such a climb covers a later one under a `cfg`.
    const climbed = new Map<string, boolean>();
    // `moduleFile` is the file of the module whose names from the tree's root are `names`; `sure` says no declaration below it on this chain stands under a `cfg`.
    const climb = (moduleFile: string, names: string[], sure: boolean): void => {
      const before = climbed.get(moduleFile);
      if (names.length === 0 || before === true || (before === false && !sure)) return;
      climbed.set(moduleFile, sure);
      for (let k = names.length - 1; k >= 0; k--) {
        const pathBelow = names.slice(k).join('/');
        if (k === 0) {
          for (const root of roots) {
            const how = root !== moduleFile && dirOf(root) === srcDir ? declaresModule(at(root), pathBelow) : undefined;
            if (how !== undefined) found.set(root, found.get(root) === true || (sure && how === 'always'));
          }
          continue;
        }
        const parent = joinRel(srcDir, names.slice(0, k).join('/'));
        for (const parentFile of [`${parent}.rs`, `${parent}/mod.rs`]) {
          const how = exists(at(parentFile)) ? declaresModule(at(parentFile), pathBelow) : undefined;
          if (how !== undefined) climb(parentFile, names.slice(0, k), sure && how === 'always');
        }
      }
    };
    const names = below.slice(0, -'.rs'.length).split('/');
    if (names[names.length - 1] === 'mod') names.pop();
    climb(file, names, true);
    return { certain: roots.filter((r) => found.get(r) === true), conditional: roots.filter((r) => found.get(r) === false) };
  }

  /** Whether the file of a target rooted at one of `roots` (package-relative, existing) reads its paths as edition 2015. A target that writes its own `edition` (`[lib]`, or a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` found by its `path`, or by its `name` where Cargo roots it) decides for its files; any other target takes the package's edition. A file that belongs to several targets of different editions (a module of both `src/lib.rs` and `src/main.rs`) is not told, so not 2015. */
  function targetIsEdition2015(pkgDir: string, manifest: CargoManifest | undefined, roots: string[]): boolean {
    const packageIs2015 = isEdition2015(pkgDir, manifest);
    if (manifest === undefined || roots.length === 0) return packageIs2015;
    const libRoot = path.posix.normalize(libPathOf(pkgDir, manifest) ?? 'src/lib.rs');
    const editionOf = (root: string): boolean => {
      const own = root === libRoot ? manifest.libEdition : manifest.targetEditions.find((t) => targetRootsAt(t, root, manifest.packageName))?.edition;
      return own === undefined ? packageIs2015 : own === '2015';
    };
    const editions = new Set(roots.map(editionOf));
    return editions.size === 1 && editions.has(true);
  }

  /** Whether the target table `t` has its crate root at package-relative `root`: its `path`, else `<dir>/<name>.rs` or `<dir>/<name>/main.rs` in the directory Cargo discovers its kind in, and `src/main.rs` for a bin named like the package. */
  function targetRootsAt(t: CargoTargetEdition, root: string, packageName: string | undefined): boolean {
    if (t.path !== undefined) return path.posix.normalize(t.path) === root;
    if (t.name === undefined) return false;
    if (t.kind === 'bin' && t.name === packageName && root === 'src/main.rs') return true;
    const dir = DISCOVERED_DIRS[t.kind].dir;
    return root === `${dir}/${t.name}.rs` || root === `${dir}/${t.name}/main.rs`;
  }

  /** Whether the package at `pkgDir` is edition 2015: its `[package].edition` says so, or it gives none (Cargo's default). An edition inherited from a workspace that cannot be found is unknown, so not 2015. A manifest with no `[package]` is no crate. */
  function isEdition2015(pkgDir: string, manifest: CargoManifest | undefined): boolean {
    if (manifest === undefined || !manifest.hasPackage) return false;
    if (manifest.editionInherited) {
      let cur: string | undefined = pkgDir;
      while (cur !== undefined) {
        const inherited = manifestAt(cur)?.workspaceEdition;
        if (inherited !== undefined) return inherited === '2015';
        if (cur === '') break;
        const parent = path.posix.dirname(cur);
        cur = packageDirFrom(parent === '.' ? '' : parent);
      }
      return false;
    }
    return (manifest.edition ?? '2015') === '2015';
  }

  /** The in-repo dependencies of the package at `pkgDir`: each with the name code uses for it and its library tree (undefined when the dependency has no library), in the manifest's order. A registry, git or out-of-repo dependency is none, unless a `[patch]` of the workspace root replaces it with a path. */
  function* dependencySources(pkgDir: string, manifest: CargoManifest): Generator<{ key: string; rename: string | undefined; depDir: string | undefined; based: boolean }> {
    for (const [key, spec] of manifest.dependencies) {
      let depDir: string | undefined;
      let rename = spec.package;
      let source = spec;
      if (spec.base) {
        yield { key, rename, depDir: undefined, based: true };
        continue;
      }
      if (spec.path !== undefined) {
        depDir = under(pkgDir, spec.path);
      } else if (spec.workspace) {
        // `{ workspace = true }` → the nearest ancestor manifest with a matching
        // `[workspace.dependencies]` entry; its path is relative to that manifest.
        let cur: string | undefined = pkgDir;
        while (cur !== undefined) {
          const ws = manifestAt(cur);
          const inherited = ws?.workspaceDependencies.get(key);
          if (inherited !== undefined) {
            if (inherited.path !== undefined && !inherited.base) depDir = under(cur, inherited.path);
            rename = rename ?? inherited.package;
            source = inherited;
            break;
          }
          if (cur === '') break;
          const parent = path.posix.dirname(cur);
          cur = packageDirFrom(parent === '.' ? '' : parent);
        }
      }
      // A registry or git dependency that a `[patch]` of the workspace root replaces with a path: the package it is called by `package =`, else by its key. A dependency with a path of its own is not replaced.
      let based = source.base === true;
      if (depDir === undefined && source.path === undefined && !source.workspace) {
        const patched = patchedDir(pkgDir, rename ?? key, source);
        if (patched?.base) based = true;
        else depDir = patched?.dir;
      }
      yield { key, rename, depDir, based };
    }
  }
  function* pathDependencies(pkgDir: string, manifest: CargoManifest): Generator<{ name: string; tree: () => RustCrateTree | undefined }> {
    for (const { key, rename, depDir } of dependencySources(pkgDir, manifest)) {
      if (depDir === undefined) continue; // registry / git / out-of-repo → external
      const dir = depDir;
      const depManifest = manifestAt(dir);
      if (depManifest === undefined) continue; // no Cargo.toml there → not a crate
      // The name code uses: the dependency key when renamed with `package =`, else the
      // target library's own crate name.
      yield { name: rename !== undefined ? normalizeCrateName(key) : (depManifest.crateName ?? normalizeCrateName(key)), tree: () => libTreeOf(dir, depManifest) };
    }
  }

  function dependencyFor(fromFile: string, name: string): RustCrateTree | undefined {
    const pkgDir = packageDirFrom(dirOf(toPosix(fromFile)));
    if (pkgDir === undefined) return undefined;
    const manifest = manifestAt(pkgDir);
    if (manifest === undefined) return undefined;
    for (const dep of pathDependencies(pkgDir, manifest)) {
      const tree = dep.name === name ? dep.tree() : undefined;
      if (tree !== undefined) return tree;
    }
    return undefined;
  }

  /** The library tree of the first crate the package of `fromFile` can name for which `binds` holds: its in-repo dependencies, in the manifest's order, then the package's own library. It answers which crate an `extern crate` stands for, where only a yes or no per crate name is at hand. */
  function crateBoundBy(fromFile: string, binds: (crate: string) => boolean): RustCrateTree | undefined {
    const pkgDir = packageDirFrom(dirOf(toPosix(fromFile)));
    if (pkgDir === undefined) return undefined;
    const manifest = manifestAt(pkgDir);
    if (manifest === undefined) return undefined;
    for (const dep of pathDependencies(pkgDir, manifest)) {
      const tree = binds(dep.name) ? dep.tree() : undefined;
      if (tree !== undefined) return tree;
    }
    return manifest.crateName !== undefined && binds(manifest.crateName) ? libTreeOf(pkgDir, manifest) : undefined;
  }

  /** The nearest directory at or above the package at `pkgDir` whose manifest is a workspace root; the package's own when it has none above, which makes it a workspace of its own. */
  function workspaceRootOf(pkgDir: string): string {
    let cur = pkgDir;
    while (manifestAt(cur)?.hasWorkspace !== true) {
      if (cur === '') return pkgDir;
      const parent = path.posix.dirname(cur);
      const up = packageDirFrom(parent === '.' ? '' : parent);
      if (up === undefined) return pkgDir;
      cur = up;
    }
    return cur;
  }

  /** The directory a `[patch]` entry with a path puts in place of the dependency `source` (a registry or git dependency) of the package called `packageName`, for the package at `pkgDir`. Cargo reads `[patch]` from the workspace root only, so a member's own is ignored; the entry's path is relative to the manifest that writes it. */
  function patchedDir(pkgDir: string, packageName: string, source: CargoDependencySpec): { dir?: string; base?: boolean } | undefined {
    const wsDir = workspaceRootOf(pkgDir);
    const patches = manifestAt(wsDir)?.patches;
    const sourceId = sourceIdOf(source);
    if (patches === undefined || sourceId === undefined) return undefined;
    for (const [table, entries] of patches) {
      if (patchSourceId(table) !== sourceId) continue;
      for (const [key, entry] of entries) if ((entry.package ?? key) === packageName && entry.path !== undefined) return entry.base ? { base: true } : { dir: under(wsDir, entry.path) };
    }
    return undefined;
  }

  function rootDeclares(rootFile: string, name: string, asItem = false): boolean {
    // Which names the root binds at its top level only its parse tree tells, through the pass's symbol table (`rustDepsFor` in makeResolvePathToFile, which answers in place of this function). Without one, no name is known to be an item, and whether the root declares a name at all is read from its text.
    if (asItem) return false;
    let text = rootTextByFile.get(rootFile);
    if (text === undefined) {
      const raw = plain.read(rootFile);
      text = raw === undefined ? '' : stripRustComments(raw);
      rootTextByFile.set(rootFile, text);
    }
    return rustFileDeclares(text, name);
  }

  function unfollowedDependency(fromFile: string, name: string): boolean {
    const pkgDir = packageDirFrom(dirOf(toPosix(fromFile)));
    const manifest = pkgDir === undefined ? undefined : manifestAt(pkgDir);
    if (pkgDir === undefined || manifest === undefined) return false;
    for (const dep of dependencySources(pkgDir, manifest)) if (dep.based && normalizeCrateName(dep.key) === name) return true;
    return false;
  }
  return { crateRootFor, dependencyFor, rootDeclares, crateBoundBy, unfollowedDependency };
}

/** Whether `file` (repository-relative) declares, by name alone, the module at `modulePath` below its own module (`x`, `outer/x`): `always` when nothing can switch the declaration off, `cfg` when a `cfg` may remove it, undefined when the file is not known to declare it. It is what the Rust extractor reads from the file's parse tree and declares under `rustModuleFileKey`. */
type RustModuleDeclared = (file: string, modulePath: string) => 'always' | 'cfg' | undefined;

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
export function rustTargetFor(
  rel: string,
  existsInPackage: (sub: string) => boolean,
  libPath?: string,
  targetPaths: readonly string[] = [],
  undiscoveredDirs: readonly string[] = [],
  namedTargets: readonly string[] = [],
  inferMain = true,
  droppedInferred: readonly string[] = [],
  inferLib = true,
  binFiles: readonly string[] = [],
  buildScript?: string,
): { srcDir: string; rootFiles: string[]; fileIsRoot: boolean; byDeclaration?: boolean; declaredRoots?: string[] } {
  const buildRoot = buildScript === undefined ? undefined : path.posix.normalize(buildScript);
  // A build script in a directory of its own roots the files below that directory like any other target; one at the package root roots only itself, since every file of the package lies below it.
  const targets = [...new Set([...targetPaths, ...(buildRoot !== undefined && path.posix.dirname(buildRoot) !== '.' ? [buildRoot] : [])].map((p) => path.posix.normalize(p)))];
  // `src/main.rs` is a crate root when Cargo infers it (`inferMain`, false under `autobins = false` unless a `[[bin]]` is named like the package, and when a declared bin of the package's name left it out) or a `[[bin]]` names it by `path`; otherwise it belongs to no crate.
  const mainIsRoot = (inferMain && !droppedInferred.includes('src/main.rs')) || targets.includes('src/main.rs');
  // Whether the auto-discovered root `root` (`src/bin/x.rs`, `tests/x/main.rs`, …) is still one: not when a declared target of its kind and name left it out, unless a declared target roots it (by `path`, or by its name alone).
  const inferredLive = (root: string, dir: string): boolean =>
    !droppedInferred.includes(root) || targets.includes(root) || namedTargets.some((n) => n.startsWith(`${dir}/`) && !n.slice(dir.length + 1).includes('/') && (root === `${n}.rs` || root === `${n}/main.rs`));
  const mainRoots = mainIsRoot ? ['src/main.rs'] : [];
  const dirOfRoot = (root: string): string => (path.posix.dirname(root) === '.' ? '' : path.posix.dirname(root));
  if (targets.includes(rel) || rel === buildRoot) return { srcDir: dirOfRoot(rel), rootFiles: [rel], fileIsRoot: true };
  const libRoot = path.posix.normalize(libPath ?? 'src/lib.rs');
  const libRoots = inferLib ? [libRoot] : [];
  // The tree of the deepest directory that holds `rel` and one of `roots` (below `floor` when given), or undefined.
  const deepestTree = (roots: string[], floor?: string): { srcDir: string; rootFiles: string[]; fileIsRoot: boolean } | undefined => {
    let dir: string | undefined;
    for (const root of roots) {
      const d = dirOfRoot(root);
      if ((d === '' || rel.startsWith(`${d}/`)) && (floor === undefined || d.startsWith(`${floor}/`)) && (dir === undefined || d.length > dir.length)) dir = d;
    }
    if (dir === undefined) return undefined;
    const others = [...new Set(roots.filter((r) => r !== libRoot && dirOfRoot(r) === dir))];
    const rootFiles = [...(roots.includes(libRoot) && dirOfRoot(libRoot) === dir ? [libRoot] : []), ...(others.length === 1 ? others : [])];
    return { srcDir: dir, rootFiles, fileIsRoot: false };
  };
  const segs = rel.split('/');
  if (segs[0] === 'src' && segs[1] === 'bin' && segs.length >= 3 && (undiscoveredDirs.includes('src/bin') || !inferredLive(segs.length === 3 ? rel : `src/bin/${segs[2]}/main.rs`, 'src/bin'))) {
    // `autobins = false`, or a bin Cargo infers here but a declared bin of its name left out: only a declared bin is a crate, a `path`'s file or, for one that gives only a name, `src/bin/<name>.rs` or `src/bin/<name>/main.rs`; any other file is a module of the root holding it, if one does.
    const named = namedTargets.filter((n) => n.startsWith('src/bin/') && !n.slice('src/bin/'.length).includes('/')).flatMap((n) => [`${n}.rs`, `${n}/main.rs`]).filter(existsInPackage);
    if (named.includes(rel)) return { srcDir: dirOfRoot(rel), rootFiles: [rel], fileIsRoot: true };
    // A root in `src/` holds `rel` in its directory; with no `src/main.rs` and a library elsewhere, none does.
    return deepestTree([...mainRoots, ...libRoots, ...named, ...targets]) ?? { srcDir: 'src', rootFiles: [], fileIsRoot: false };
  } else if (segs[0] === 'src' && segs[1] === 'bin' && segs.length >= 3) {
    if (segs.length === 3) return { srcDir: 'src/bin', rootFiles: [rel], fileIsRoot: true };
    const dir = `src/bin/${segs[2]}`;
    const main = `${dir}/main.rs`;
    if (rel === main || existsInPackage(main)) return { srcDir: dir, rootFiles: [main], fileIsRoot: rel === main };
    // Cargo (`infer_subdirectory`): a directory of `src/bin/` is a target only when it holds a `main.rs`. Without one its files are modules of the binaries of `src/bin/` that declare them, over the tree of `src/bin/` itself.
    return { srcDir: 'src/bin', rootFiles: binFiles.filter((f) => inferredLive(f, 'src/bin')), fileIsRoot: false, byDeclaration: true };
  }
  if ((segs[0] === 'tests' || segs[0] === 'examples' || segs[0] === 'benches') && segs.length >= 2 && (undiscoveredDirs.includes(segs[0]) || !inferredLive(segs.length === 2 ? rel : `${segs[0]}/${segs[1]}/main.rs`, segs[0]))) {
    const named = namedTargets.filter((n) => n.startsWith(`${segs[0]}/`) && !n.slice(segs[0].length + 1).includes('/')).flatMap((n) => [`${n}.rs`, `${n}/main.rs`]).filter(existsInPackage);
    if (named.includes(rel)) return { srcDir: dirOfRoot(rel), rootFiles: [rel], fileIsRoot: true };
    return deepestTree([...libRoots, ...named, ...targets]) ?? { srcDir: segs[0], rootFiles: [], fileIsRoot: false };
  }
  if ((segs[0] === 'tests' || segs[0] === 'examples' || segs[0] === 'benches') && segs.length >= 2) {
    if (segs.length === 2) return { srcDir: segs[0], rootFiles: [rel], fileIsRoot: true };
    const main = `${segs[0]}/${segs[1]}/main.rs`;
    if (rel === main) return { srcDir: dirOfRoot(main), rootFiles: [main], fileIsRoot: true };
    return deepestTree([...libRoots, ...(existsInPackage(main) ? [main] : []), ...targets], segs[0]) ?? { srcDir: segs[0], rootFiles: [], fileIsRoot: false };
  }
  const mainRoot = 'src/main.rs';
  if ((inferLib && rel === libRoot) || (rel === mainRoot && mainIsRoot)) return { srcDir: path.posix.dirname(rel), rootFiles: [rel], fileIsRoot: true };
  if (segs[0] !== 'src') {
    const tree = deepestTree([...libRoots, ...targets]);
    if (tree !== undefined) return tree;
  }
  // A library rooted in a subdirectory of `src/` (`[lib] path = "src/core/lib.rs"`) roots the module tree of the files below that subdirectory there, not at `src/`.
  if (segs[0] === 'src') {
    const libTree = deepestTree(libRoots, 'src');
    if (libTree !== undefined) return libTree;
  }
  // A declared target whose path lies directly in `src/` (`[[bin]] path = "src/cli.rs"`) roots a crate over the same tree as the library and `src/main.rs`.
  const inSrc = targets.filter((t) => path.posix.dirname(t) === 'src');
  const inferred = [...(inferLib && libRoot.startsWith('src/') ? [libRoot] : []), ...mainRoots];
  const declaredRoots = inSrc.filter((t) => !inferred.includes(t));
  return { srcDir: 'src', rootFiles: [...inferred, ...declaredRoots], fileIsRoot: false, ...(declaredRoots.length > 0 ? { declaredRoots } : {}) };
}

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

/** The URLs of the default registry's index, which `[patch.crates-io]` names by its alias. */
const CRATES_IO_INDEXES = new Set(['https://github.com/rust-lang/crates.io-index', 'sparse+https://index.crates.io']);

/** A git or index URL as Cargo compares it: without a trailing slash or `.git`. */
function canonicalUrl(url: string): string {
  return url.replace(/\/+$/, '').replace(/\.git$/, '').replace(/\/+$/, '');
}

/** The source a dependency is fetched from, as the key `patchSourceId` gives the `[patch]` table that replaces it: the default registry unless `git` or `registry` says otherwise; undefined for a source written but not readable. */
function sourceIdOf(spec: CargoDependencySpec): string | undefined {
  if (spec.git !== undefined) return spec.git === '' ? undefined : `git:${canonicalUrl(spec.git)}`;
  if (spec.registry !== undefined) return spec.registry === '' ? undefined : `registry:${spec.registry}`;
  return 'registry:crates-io';
}

/** The key of the source a `[patch.<source>]` table names: the default registry by `crates-io` or its index URL, an alternative registry by its name, a git repository by its URL. */
function patchSourceId(table: string): string {
  if (table === 'crates-io' || CRATES_IO_INDEXES.has(canonicalUrl(table))) return 'registry:crates-io';
  return /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(table) ? `git:${canonicalUrl(table)}` : `registry:${table}`;
}

function normalizeCrateName(name: string): string {
  return name.replace(/-/g, '_');
}

/** The names of the per-package dependency tables, each bare or under `target.<cfg>`. */
const DEP_TABLE_NAMES = new Set(['dependencies', 'dev-dependencies', 'dev_dependencies', 'build-dependencies', 'build_dependencies']);

/** Where a full key path (the table header's segments, then the line's key segments) lands among dependency entries: in `[workspace.dependencies]`, in a `[patch.<source>]` table, or in a package's dependency tables, which crate, and the field path below that crate (empty when the path is the crate's whole value). Undefined for a path that names no crate of a dependency table. */
function dependencyEntryAt(keyPath: readonly string[]): { workspace: boolean; patch?: string; crate: string; field: string[] } | undefined {
  if (keyPath[0] === 'workspace' && keyPath[1] === 'dependencies') {
    return keyPath.length > 2 ? { workspace: true, crate: keyPath[2], field: keyPath.slice(3) } : undefined;
  }
  if (keyPath[0] === 'patch') return keyPath.length > 2 ? { workspace: false, patch: keyPath[1], crate: keyPath[2], field: keyPath.slice(3) } : undefined;
  const table = keyPath[0] === 'target' ? 2 : 0;
  if (!DEP_TABLE_NAMES.has(keyPath[table]) || keyPath.length <= table + 1) return undefined;
  return { workspace: false, crate: keyPath[table + 1], field: keyPath.slice(table + 2) };
}

/** Whether a key path lies above the crates of a dependency table, so a table written there as an inline table can hold dependency entries: a dependency table itself (`dependencies`, `target.<cfg>.dev-dependencies`, `workspace.dependencies`, `patch.<source>`), or `target`, `target.<cfg>`, `workspace` or `patch`. */
function holdsDependencyEntries(keyPath: readonly string[]): boolean {
  if (keyPath[0] === 'patch') return keyPath.length <= 2;
  if (keyPath[0] === 'workspace') return keyPath.length === 1 || (keyPath.length === 2 && keyPath[1] === 'dependencies');
  const table = keyPath[0] === 'target' ? 2 : 0;
  return keyPath.length <= table || (keyPath.length === table + 1 && DEP_TABLE_NAMES.has(keyPath[table]));
}

/** A physical line that opens a table header (`[name]`, `[name.…]`, `[[name]]`): a bare first segment, then dotted segments, then the closing bracket. Joining stops at one, so a bracket left open in invalid TOML loses its own entry instead of swallowing the next table. A nested array element such as `["a", "b"]` or `[1, 2]` does not match. */
const TOML_HEADER_LINE = /^[ \t]*\[\[?[ \t]*[A-Za-z0-9_-]+(?:[ \t]*\.[ \t]*(?:[A-Za-z0-9_-]+|"[^"]*"|'[^']*'))*[ \t]*\]\]?[ \t]*(?:#.*)?$/;

/** The index just past the TOML string that opens at `i`: basic (`"…"`, escapes), literal (`'…'`), or their multi-line forms (`"""…"""`, `'''…'''`). A one-line string left open ends at the line's end. */
function tomlStringEnd(text: string, i: number): number {
  const c = text[i];
  const multi = text.startsWith(c.repeat(3), i);
  const close = multi ? c.repeat(3) : c;
  let j = i + close.length;
  while (j < text.length) {
    if (!multi && text[j] === '\n') break;
    if (c === '"' && text[j] === '\\' && (multi || text[j + 1] !== '\n')) j += 2;
    else if (text.startsWith(close, j)) {
      j += close.length;
      // Up to two quotes right before the closing delimiter of a multi-line string are its content.
      for (let extra = 0; multi && extra < 2 && text[j] === c; extra++) j++;
      break;
    } else j++;
  }
  return j;
}

/** The value of the TOML string `value` (trimmed) when it is exactly one string: basic with its escapes, literal, or either multi-line form, whose newline right after the opening delimiter is dropped and in which a backslash ending a line of a basic string trims the whitespace and newlines after it. Undefined for any other value, and for a string left open, followed by more text, or holding an escape TOML does not define. */
function tomlString(value: string): string | undefined {
  const v = value.trim();
  const q = v[0];
  if (q !== '"' && q !== "'") return undefined;
  const multi = v.startsWith(q.repeat(3));
  const close = multi ? q.repeat(3) : q;
  let i = close.length;
  if (multi && v[i] === '\n') i++;
  let out = '';
  while (i < v.length) {
    if (v.startsWith(close, i)) {
      // Up to two quotes right before the closing delimiter of a multi-line string are its content.
      let extra = 0;
      while (multi && extra < 2 && v[i + close.length + extra] === q) extra++;
      return i + close.length + extra === v.length ? out + q.repeat(extra) : undefined;
    }
    const c = v[i];
    if (c === '\n' && !multi) return undefined;
    if (c !== '\\' || q === "'") {
      out += c;
      i++;
      continue;
    }
    const e = v[i + 1] ?? '';
    const simple = 'btnfre"\\'.indexOf(e);
    const hex = e === 'u' ? 4 : e === 'U' ? 8 : e === 'x' ? 2 : 0;
    if (e !== '' && simple !== -1) {
      out += '\b\t\n\f\r\x1b"\\'[simple];
      i += 2;
    } else if (hex > 0) {
      const digits = v.slice(i + 2, i + 2 + hex);
      const code = /^[0-9A-Fa-f]+$/.test(digits) && digits.length === hex ? parseInt(digits, 16) : -1;
      if (code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return undefined;
      out += String.fromCodePoint(code);
      i += 2 + hex;
    } else if (multi && /^\\[ \t]*\n/.test(v.slice(i))) {
      i++;
      while (v[i] === ' ' || v[i] === '\t' || v[i] === '\n') i++;
    } else return undefined;
  }
  return undefined;
}

/** Cargo.toml text as logical lines, comments dropped. A line whose brackets stay open (a multi-line array, also inside an inline table) or whose multi-line string does not close there continues on the next lines, joined with spaces, so the fields after `features = [ … ]` spread over lines stay on the entry's line; joining stops before a line that opens a table header. Brackets and `#` inside a string are plain text, and a multi-line string keeps its newlines, so `tomlString` reads its value as TOML does. A CRLF line ending is a newline, as TOML defines it. */
function tomlLogicalLines(source: string): string[] {
  const text = source.replace(/\r\n/g, '\n');
  const lines: string[] = [];
  let line = '';
  let depth = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '\n') {
      const end = depth > 0 ? text.indexOf('\n', i + 1) : -1;
      if (depth > 0 && !TOML_HEADER_LINE.test(text.slice(i + 1, end === -1 ? undefined : end))) line += ' ';
      else {
        lines.push(line);
        line = '';
        depth = 0;
      }
      i++;
    } else if (c === '#') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (c === '"' || c === "'") {
      const j = tomlStringEnd(text, i);
      line += text.slice(i, j);
      i = j;
    } else {
      if (c === '[' || c === '{') depth++;
      else if ((c === ']' || c === '}') && depth > 0) depth--;
      line += c;
      i++;
    }
  }
  lines.push(line);
  return lines;
}

/** The members of the inline table `value` (`{ a = 1, b.c = { … } }`), each as its key and value text, split at the table's own commas: strings and nested brackets stay whole, and an empty member (a trailing comma) is skipped. A table left open (a line whose join stopped early at a line that only looks like a header) gives the members written before the cut. Undefined when `value` is no inline table. */
function inlineTableMembers(value: string): string[] | undefined {
  const v = value.trim();
  if (!v.startsWith('{')) return undefined;
  const end = v.endsWith('}') ? v.length - 1 : v.length;
  const members: string[] = [];
  let depth = 0;
  let start = 1;
  for (let i = 1; i < end; i++) {
    const c = v[i];
    if (c === '"' || c === "'") i = tomlStringEnd(v, i) - 1;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) {
      members.push(v.slice(start, i).trim());
      start = i + 1;
    }
  }
  members.push(v.slice(start, end).trim());
  return members.filter((m) => m !== '');
}

/** The target tables whose array elements (`[[bin]]`, `[[test]]`, `[[example]]`, `[[bench]]`) can name a crate root with `path`. */
const TARGET_TABLES = new Set(['bin', 'test', 'example', 'bench']);

/** One element of a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` array: its kind, and the `name`, `path` and `edition` it gives (`null` when written but not a string). */
interface CargoTarget {
  kind: string;
  name?: string | null;
  path?: string | null;
  edition?: string | null;
}

/** The `edition` a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` table writes for its own target, and how its root file is told: by `path`, or by `name` alone (Cargo roots it in its kind's directory, or a bin named like the package at `src/main.rs`). */
interface CargoTargetEdition {
  kind: string;
  name: string | undefined;
  path: string | undefined;
  edition: string;
}

/** The directory Cargo discovers each kind of target in, and the `[package]` key that turns that discovery off. */
const DISCOVERED_DIRS: Record<string, { dir: string; flag: string }> = {
  bin: { dir: 'src/bin', flag: 'autobins' },
  test: { dir: 'tests', flag: 'autotests' },
  example: { dir: 'examples', flag: 'autoexamples' },
  bench: { dir: 'benches', flag: 'autobenches' },
};

/** The elements of the TOML array `value` (`[a, { b = 1 }, "c"]`), each as its text, split at the array's own commas: strings and nested brackets stay whole, and an empty element (a trailing comma) is skipped. Undefined when `value` is no array. */
function inlineArrayItems(value: string): string[] | undefined {
  const v = value.trim();
  if (!v.startsWith('[')) return undefined;
  return inlineTableMembers(`{${v.slice(1, v.endsWith(']') ? -1 : undefined)}}`);
}

/** A TOML `key = value` line, the key possibly dotted (`a.b`, `"a".b`, `a . b`), and one segment of such a key or a table header: double-quoted (escapes allowed), single-quoted or bare. The value may hold the newlines of a multi-line string. */
const KEY_VALUE = /^((?:"(?:[^"\\]|\\.)*"|'[^']*'|[A-Za-z0-9_-]+)(?:\s*\.\s*(?:"(?:[^"\\]|\\.)*"|'[^']*'|[A-Za-z0-9_-]+))*)\s*=\s*([\s\S]*)$/;
const KEY_SEGMENT = /"((?:[^"\\]|\\.)*)"|'([^']*)'|([A-Za-z0-9_-]+)/g;
const keySegments = (key: string): string[] => [...key.matchAll(KEY_SEGMENT)].map((m) => m[1] ?? m[2] ?? m[3]);

/** A minimal Cargo.toml reader over logical lines (`tomlLogicalLines`): `[package].name`, `[lib].name` / `.path`, the `path` of each `[[bin]]`, `[[test]]`, `[[example]]` and `[[bench]]` table (or element of that array written inline, `bin = [{ path = … }]`) and the `name` of a test, example or bench target that gives no `path`, the `[package]` flags `autobins`, `autotests`, `autoexamples` and `autobenches`, the `[package]` edition (written, inherited with `edition.workspace = true` from `[workspace.package]`, or absent), and the path / package / git / registry / workspace fields of dependency entries plus `[workspace.dependencies]` and the entries of the `[patch.<source>]` tables, and whether a `[workspace]` table is written, and the `[package]` `build`. A field is found by its full TOML key path, so every spelling of it reads alike: an inline table (`package = { name = … }`, `kit = { path = … }`), dotted keys such as `name.workspace = true` or `lib.path = …`, the `[dependencies.<name>]` table form, a dotted key that names the table itself (`dependencies.name.path` above the first header, `dependencies.name.path` inside `[workspace]` or `[target.<cfg>]`), and the dependency table written as one inline table (`dependencies = { name = { path = … } }`). A string value is read as TOML reads it, in any of its four forms (`tomlString`). The first declaration of a crate keeps it, whatever form it or a later declaration takes; only the lines of that one declaration fill its spec. Anything it does not recognise is ignored, which can only lose an edge, never invent one. */
export function parseCargoManifest(text: string): CargoManifest {
  let packageName: string | undefined;
  let libName: string | undefined;
  let libPath: string | undefined;
  // Each element of a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` array, with the `name` and `path` it gives (`null` for one written but not readable as a string).
  const targets: CargoTarget[] = [];
  // The kinds whose target array is written at all, an empty `bin = []` included: Cargo's edition 2015 default turns that kind's discovery off.
  const writtenKinds = new Set<string>();
  const undiscoveredDirs: string[] = [];
  const discoveredDirs: string[] = [];
  let hasPackage = false;
  let edition: string | undefined;
  let editionInherited = false;
  let workspaceEdition: string | undefined;
  let libEdition: string | undefined;
  let libDeclared = false;
  let autolibOff = false;
  let build: string | false | undefined;
  // The element of a `[[bin]]`, `[[test]]`, `[[example]]` or `[[bench]]` array of tables the current table header opened.
  let inTarget: CargoTarget | undefined;
  const dependencies = new Map<string, CargoDependencySpec>();
  const workspaceDependencies = new Map<string, CargoDependencySpec>();
  const patches = new Map<string, Map<string, CargoDependencySpec>>();
  let hasWorkspace = false;
  // The current table header's key segments ([] above the first header).
  let sectionPath: string[] = [];
  // The `key = value` members of the inline table `value`, each as its key segments and value text (none when `value` is no inline table).
  const membersOf = (value: string): [string[], string][] =>
    (inlineTableMembers(value) ?? []).flatMap((member): [string[], string][] => {
      const kv = KEY_VALUE.exec(member);
      return kv ? [[keySegments(kv[1]), kv[2].trim()]] : [];
    });

  const setField = (spec: CargoDependencySpec, field: string, value: string): void => {
    if (field === 'path') spec.path = tomlString(value);
    else if (field === 'package') spec.package = tomlString(value);
    else if (field === 'workspace') spec.workspace = value === 'true';
    else if (field === 'git') spec.git = tomlString(value) ?? '';
    else if (field === 'registry') spec.registry = tomlString(value) ?? '';
    else if (field === 'base') spec.base = true;
  };
  // The table of entries a dependency entry belongs to: a package's dependencies, `[workspace.dependencies]`, or one `[patch.<source>]` table.
  const tableOf = (entry: { workspace: boolean; patch?: string }): Map<string, CargoDependencySpec> => {
    if (entry.patch === undefined) return entry.workspace ? workspaceDependencies : dependencies;
    let table = patches.get(entry.patch);
    if (table === undefined) patches.set(entry.patch, (table = new Map()));
    return table;
  };
  // Crates the current table declared first (by a dotted key or by its `[dependencies.<name>]` header), keyed by map: their later lines in this table fill the same spec, as TOML reads them as one table. A crate an earlier table declared is never filled again.
  let declaredHere = new Set<string>();
  const declare = (entry: { workspace: boolean; patch?: string; crate: string }): CargoDependencySpec | undefined => {
    const into = tableOf(entry);
    const id = `${entry.patch !== undefined ? `patch.${entry.patch}` : entry.workspace ? 'workspace' : 'package'}:${entry.crate}`;
    if (!into.has(entry.crate)) {
      into.set(entry.crate, { workspace: false });
      declaredHere.add(id);
    }
    return declaredHere.has(id) ? into.get(entry.crate) : undefined;
  };

  // One `key = value` at its full key path (the table header's segments, then the key's).
  const assign = (keyPath: string[], value: string): void => {
    const top = keyPath[0];
    if (top === 'lib') libDeclared = true;
    if (top === 'package') hasPackage = true;
    if (top === 'workspace') hasWorkspace = true;
    if (keyPath.length === 2 && top === 'package' && keyPath[1] === 'name') packageName = tomlString(value);
    else if (keyPath.length === 2 && top === 'package' && keyPath[1] === 'edition') {
      // `edition = { workspace = true }` is the inline-table spelling of `edition.workspace = true`: the same key in TOML.
      if (inlineTableMembers(value) !== undefined) for (const [key, member] of membersOf(value)) assign([...keyPath, ...key], member);
      else edition = tomlString(value);
    }
    else if (keyPath.length === 3 && top === 'package' && keyPath[1] === 'edition' && keyPath[2] === 'workspace') editionInherited = value === 'true';
    else if (keyPath.length === 3 && top === 'workspace' && keyPath[1] === 'package' && keyPath[2] === 'edition') workspaceEdition = tomlString(value);
    else if (keyPath.length === 2 && top === 'lib' && keyPath[1] === 'name') libName = tomlString(value);
    else if (keyPath.length === 2 && top === 'lib' && keyPath[1] === 'path') libPath = tomlString(value);
    else if (keyPath.length === 2 && top === 'lib' && keyPath[1] === 'edition') libEdition = tomlString(value);
    else if (keyPath.length === 2 && top === 'package' && keyPath[1] === 'autolib') autolibOff = value === 'false';
    else if (keyPath.length === 2 && top === 'package' && keyPath[1] === 'build') build = value === 'false' ? false : tomlString(value);
    else if (keyPath.length === 2 && top === 'package' && Object.values(DISCOVERED_DIRS).some((d) => d.flag === keyPath[1])) {
      const { dir } = Object.values(DISCOVERED_DIRS).find((d) => d.flag === keyPath[1])!;
      if (value === 'false' && !undiscoveredDirs.includes(dir)) undiscoveredDirs.push(dir);
      else if (value === 'true' && !discoveredDirs.includes(dir)) discoveredDirs.push(dir);
    } else if (keyPath.length === 1 && TARGET_TABLES.has(top)) {
      // `bin = [{ name = …, path = … }, …]`: the array of tables written inline, each element read as a `[[bin]]` table. An empty array declares the kind all the same, as Cargo reads it.
      const items = inlineArrayItems(value);
      if (items !== undefined) writtenKinds.add(top);
      for (const item of items ?? []) {
        const target: CargoTarget = { kind: top };
        for (const [key, member] of membersOf(item)) if (key[0] === 'name' || key[0] === 'path' || key[0] === 'edition') target[key[0]] = key.length === 1 ? (tomlString(member) ?? null) : null;
        if (inlineTableMembers(item) !== undefined) targets.push(target);
      }
    } else if (keyPath.length === 1 && (top === 'package' || top === 'lib')) {
      // `package = { name = … }`, `lib = { path = … }`: the table its key names, each member read as the dotted key it stands for.
      for (const [key, member] of membersOf(value)) assign([...keyPath, ...key], member);
    } else assignDependency(keyPath, value);
  };
  const assignDependency = (keyPath: string[], value: string): void => {
    const entry = dependencyEntryAt(keyPath);
    if (entry === undefined) {
      // An inline table above the crates (`dependencies = { kit = { path = "../kit" } }`, `workspace = { dependencies = { … } }`) is the table its key names: each member reads as the dotted key it stands for.
      if (holdsDependencyEntries(keyPath)) for (const [key, member] of membersOf(value)) assignDependency([...keyPath, ...key], member);
      return;
    }
    if (entry.field.length === 0) {
      // `crate = value`: an inline table gives the fields, a version string only declares the crate; the first declaration keeps it. An inline table is whole, so no later line extends it.
      const into = tableOf(entry);
      if (into.has(entry.crate)) return;
      const spec: CargoDependencySpec = { workspace: false };
      into.set(entry.crate, spec);
      for (const [key, member] of membersOf(value)) if (key.length === 1) setField(spec, key[0], member);
      return;
    }
    // `crate.field = value`, or `field = value` under `[dependencies.<crate>]`: the same entry as `crate = { field = value }`. A field other than path, package or workspace (version, features, git) only declares the crate.
    const spec = declare(entry);
    if (spec !== undefined && entry.field.length === 1) setField(spec, entry.field[0], value);
  };

  for (const logicalLine of tomlLogicalLines(text)) {
    const line = logicalLine.trim();
    if (line === '') continue;
    const header = /^\[\[?\s*([^\]]+?)\s*\]\]?$/.exec(line);
    if (header) {
      sectionPath = keySegments(header[1]);
      if (sectionPath[0] === 'package') hasPackage = true;
      if (sectionPath[0] === 'lib') libDeclared = true;
      if (sectionPath[0] === 'workspace') hasWorkspace = true;
      inTarget = line.startsWith('[[') && sectionPath.length === 1 && TARGET_TABLES.has(sectionPath[0]) ? { kind: sectionPath[0] } : undefined;
      if (inTarget !== undefined) targets.push(inTarget);
      declaredHere = new Set<string>();
      // `[dependencies.<name>]` (or a table below it) declares the crate; its lines are the crate's fields.
      const entry = dependencyEntryAt(sectionPath);
      if (entry) declare(entry);
      continue;
    }
    const kv = KEY_VALUE.exec(line);
    if (!kv) continue;
    // A key is one or more segments joined by dots (TOML dotted keys), each bare or quoted.
    const segments = keySegments(kv[1]);
    const value = kv[2].trim();
    if (inTarget !== undefined && (segments[0] === 'path' || segments[0] === 'name' || segments[0] === 'edition')) inTarget[segments[0]] = segments.length === 1 ? (tomlString(value) ?? null) : null;
    else assign([...sectionPath, ...segments], value);
  }
  const name = libName ?? packageName;
  return {
    crateName: name === undefined ? undefined : normalizeCrateName(name),
    libPath,
    targetPaths: targets.flatMap((t) => (typeof t.path === 'string' ? [t.path] : [])),
    undiscoveredDirs,
    discoveredDirs,
    declaredDirs: [...new Set([...targets.map((t) => t.kind), ...writtenKinds])].map((kind) => DISCOVERED_DIRS[kind].dir),
    namedTargets: targets.flatMap((t) => (t.path === undefined && typeof t.name === 'string' && Object.hasOwn(DISCOVERED_DIRS, t.kind) ? [`${DISCOVERED_DIRS[t.kind].dir}/${t.name}`] : [])),
    declaredNames: targets.flatMap((t) => (typeof t.name === 'string' && Object.hasOwn(DISCOVERED_DIRS, t.kind) ? [`${DISCOVERED_DIRS[t.kind].dir}/${t.name}`] : [])),
    hasPackage,
    edition,
    editionInherited,
    workspaceEdition,
    libEdition,
    libDeclared,
    autolibOff,
    build,
    packageName,
    targetEditions: targets.flatMap((t) => (typeof t.edition === 'string' ? [{ kind: t.kind, name: typeof t.name === 'string' ? t.name : undefined, path: typeof t.path === 'string' ? t.path : undefined, edition: t.edition }] : [])),
    declaresMainBin: packageName !== undefined && targets.some((t) => t.kind === 'bin' && t.path === undefined && t.name === packageName),
    dependencies,
    workspaceDependencies,
    patches,
    hasWorkspace,
  };
}

/** Rust source with `//` line comments and `/* … *\/` block comments blanked (string
 *  contents are not special-cased: a stray match can only fail to find a name, or find one
 *  a comment-like string mentions — both keep the lookup conservative enough for a root
 *  file's own declarations). */
function stripRustComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

/** Does Rust source `text` declare an item called `name` (struct / enum / union / trait / type / fn / const / static / mod / macro_rules!), bind it with `extern crate` (the alias of `extern crate x as name;`, else the crate of `extern crate name;`), or bring it into scope with a `use`, anywhere in the file? It is the answer of a caller that passes no symbol table, and a word in a string or an item nested in a function satisfies it. With the table, what the top level binds is read from the parse tree instead (`topLevelItemNames` and `topLevelExternCrates` in the Rust extractor). */
export function rustFileDeclares(text: string, name: string): boolean {
  const id = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const decl = new RegExp(
    `\\b(?:struct|enum|union|trait|type|fn|const|static|mod)\\s+(?:r#)?${id}\\b|\\bmacro_rules!\\s*(?:r#)?${id}\\b|\\bextern\\s+crate\\s+(?:(?:r#)?\\w+\\s+as\\s+)?(?:r#)?${id}\\s*;`,
  );
  if (decl.test(text)) return true;
  const word = new RegExp(`(?:^|[^A-Za-z0-9_#])(?:r#)?${id}(?![A-Za-z0-9_])`);
  for (const m of text.matchAll(/\buse\s+[^;]*;/g)) {
    if (word.test(m[0])) return true;
  }
  return false;
}

/** Manifests that mark a Python project root (PEP 621 / setuptools / uv / Poetry / hatch). */
const PYTHON_PROJECT_MANIFESTS = ['pyproject.toml', 'setup.cfg', 'setup.py'];

/** Directories never searched for Python project manifests: VCS and tool state, dependency
 *  trees and caches. A directory holding `pyvenv.cfg` (a virtual environment) is skipped too. */
const PYTHON_ROOT_SCAN_SKIP = new Set(['node_modules', '__pycache__', 'site-packages', 'dist-packages']);

/** A project whose manifest sits in or below a directory of one of these names is a test fixture: sample data the tests read or build, never installed beside the repository's own projects. */
const PYTHON_FIXTURE_DIRS = new Set(['tests', 'test', 'fixtures']);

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
export function pythonManifestRoots(name: string, text: string): string[] {
  return readPythonManifest(name, text).roots;
}

/** What one Python manifest says about where its project's code lies: the roots it names, and, when a setting that names one cannot be followed, the directories and package names that setting mentions. */
export interface PythonManifest {
  roots: string[];
  unfollowed?: { dirs: string[]; names: string[] };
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

/** `value` as a directory relative to the manifest's own, or undefined when it names none inside it. */
function manifestPath(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.includes('\\') || path.posix.isAbsolute(trimmed)) return undefined;
  const normalized = path.posix.normalize(trimmed).replace(/\/+$/, '');
  return normalized === '' || normalized === '..' || normalized.startsWith('../') ? undefined : normalized;
}

/** What a manifest's reader collects: the roots as written, and whether a setting that names one could not be followed, with what it mentions. */
interface Collected {
  roots: string[];
  refused: boolean;
  dirs: string[];
  names: string[];
  moved: MovedPackage[];
  exclusive?: boolean;
  setuptools?: SetuptoolsInstall;
  backend?: PythonManifest['backend'];
}

/** One pattern of `find` as `fnmatchcase` reads it against a whole dotted name: `*` stands for any characters, dots included, and `?` for one. Undefined for a pattern with `[`, whose sets are not read. */
function findPattern(pattern: string): RegExp | undefined {
  if (pattern.includes('[')) return undefined;
  const source = [...pattern].map((c) => (c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[\\^$.|+(){}\]]/, '\\$&'))).join('');
  return new RegExp(`^${source}$`, 'su');
}

/** Whether the file at `belowDir`, a path below the project's directory, is installed when setuptools is told `install`: a listed module, or a file of a package that is listed or found, or that lies under one. A plain wheel leaves out the last kind, but an editable install and a wheel with package data hold it. What `exclude` names is not installed, wherever it lies. `isFile` answers for a path below that directory. */
function setuptoolsInstalls(install: SetuptoolsInstall, isFile: (belowDir: string) => boolean): (belowDir: string) => boolean {
  const { packages = [], modules = [] } = install;
  let names: (pkg: string, dirs: readonly string[]) => boolean;
  let excludes: (pkg: string) => boolean = () => false;
  if ('namespaces' in packages) {
    const include = (packages.include ?? ['*']).flatMap((pattern) => findPattern(pattern) ?? []);
    const exclude = (packages.exclude ?? []).map(findPattern);
    // An `exclude` pattern nobody reads may leave out anything.
    excludes = (pkg) => pkg === 'ez_setup' || exclude.some((pattern) => pattern === undefined || pattern.test(pkg));
    names = (pkg, dirs) => include.some((pattern) => pattern.test(pkg)) && (packages.namespaces || dirs.every((_, i) => isFile(`${dirs.slice(0, i + 1).join('/')}/__init__.py`)));
  } else names = (pkg) => packages.includes(pkg);
  const holds = (dirs: readonly string[]): boolean => {
    const pkg = dirs.join('.');
    return dirs.length > 0 && !excludes(pkg) && (names(pkg, dirs) || holds(dirs.slice(0, -1)));
  };
  return (belowDir) => {
    const dirs = belowDir.split('/');
    const module = dirs.pop()!.replace(/\.py$/, '');
    const pkg = dirs.join('.');
    // A listed module brings the `__init__.py` of its own package.
    const listed = (name: string): boolean => name === [...dirs, module].join('.') || (module === '__init__' && name.slice(0, Math.max(name.lastIndexOf('.'), 0)) === pkg);
    return holds(dirs) || modules.some(listed);
  };
}

export function readPythonManifest(name: string, text: string): PythonManifest {
  const read = name === 'pyproject.toml' ? pyprojectRoots(text) : name === 'setup.cfg' ? setupCfgRoots(text) : undefined;
  if (read === undefined) return { roots: [] };
  const roots: string[] = [];
  let refused = read.refused;
  for (const written of read.roots) {
    const root = manifestPath(written);
    if (root !== undefined) roots.push(root);
    else if (written.trim() !== '') refused = true;
  }
  const dirs = read.dirs.flatMap((dir) => manifestPath(dir) ?? []);
  return { ...(read.setuptools ? { setuptools: read.setuptools } : {}), ...(read.backend ? { backend: read.backend } : {}), roots, ...(refused ? { unfollowed: { dirs, names: read.names } } : {}), ...(read.exclusive ? { exclusive: true } : {}), ...(read.moved.length > 0 ? { moved: read.moved } : {}) };
}

/** Setuptools' `package-dir`: the empty name gives the root of every package the mapping does not name, which is the manifest's own directory when only named packages are mapped and `packages` lists one more. A named package whose directory ends in the package's own path has the directory above it as its root; any other directory renames the package, and cannot be followed. */
function packageDirRoots(entries: ReadonlyArray<readonly [string, string | undefined]>, packages: readonly string[], into: Collected): void {
  if (entries.length === 0) return;
  const everyOther = entries.some(([name]) => name === '');
  for (const [name, dir] of entries) {
    if (name === '') {
      if (dir === undefined) into.refused = true;
      else into.roots.push(dir);
      continue;
    }
    const own = name.split('.').join('/');
    const at = dir === undefined ? undefined : manifestPath(dir);
    if (at !== undefined && (at === own || at.endsWith(`/${own}`))) {
      const root = at === own ? '.' : at.slice(0, -own.length - 1);
      into.roots.push(root);
      into.moved.push({ name, root });
    } else {
      into.moved.push({ name });
      if (everyOther) continue;
      into.refused = true;
      into.names.push(name.split('.')[0]);
      if (at !== undefined) into.dirs.push(at, path.posix.dirname(at));
    }
  }
  if (!everyOther && packages.some((pkg) => !entries.some(([name]) => pkg === name || pkg.startsWith(`${name}.`)))) into.roots.push('.');
}

/** The `key = value` pairs of a TOML text at their full key paths, an inline table read as the dotted keys it stands for, except where `whole` says its members are names and not keys. An element of an array of tables is reported by `element` and its pairs carry its number. */
function tomlAssignments(
  text: string,
  whole: (key: string) => boolean,
  assign: (segments: string[], value: string, element: number | undefined) => void,
  table?: (segments: string[], array: boolean) => void,
): void {
  let section: string[] = [];
  let element: number | undefined;
  let elements = 0;
  const put = (segments: string[], value: string, at: number | undefined): void => {
    const members = whole(segments.join('.')) ? undefined : inlineTableMembers(value);
    if (members === undefined) {
      assign(segments, value, at);
      return;
    }
    table?.(segments, false);
    for (const member of members) {
      const kv = KEY_VALUE.exec(member);
      if (kv) put([...segments, ...keySegments(kv[1])], kv[2].trim(), at);
    }
  };
  for (const logicalLine of tomlLogicalLines(text)) {
    const line = logicalLine.trim();
    if (line === '') continue;
    const header = /^\[\[?\s*([^\]]+?)\s*\]\]?$/.exec(line);
    if (header) {
      section = keySegments(header[1]);
      element = line.startsWith('[[') ? elements++ : undefined;
      table?.(section, element !== undefined);
      continue;
    }
    const kv = KEY_VALUE.exec(line);
    if (kv) put([...section, ...keySegments(kv[1])], kv[2].trim(), element);
  }
}

/** A TOML array of strings, or undefined when `value` is no array or holds anything else. */
function tomlStrings(value: string): string[] | undefined {
  const items = inlineArrayItems(value)?.map(tomlString);
  return items === undefined || items.some((item) => item === undefined) ? undefined : (items as string[]);
}

const PACKAGE_DIR = 'tool.setuptools.package-dir';

/** What `readPythonManifest` collects from a `pyproject.toml`. */
function pyprojectRoots(text: string): Collected {
  const into: Collected = { roots: [], refused: false, dirs: [], names: [], moved: [] };
  // Hatch's sources: each key's roots, or undefined once a member rewrites a prefix to another, which no root can express. The table form collects its members across lines.
  const hatchSources = new Map<string, string[] | undefined>();
  const addHatchSource = (key: string, root: string | undefined, to: string | undefined): void => {
    const sofar = hatchSources.has(key) ? hatchSources.get(key) : [];
    if (root === undefined || to !== '') {
      for (const dir of [root, to]) if (dir !== undefined && dir !== '') into.dirs.push(dir, path.posix.dirname(dir));
    }
    hatchSources.set(key, sofar === undefined || root === undefined || to !== '' ? undefined : [...sofar, root]);
  };
  const packageDir: [string, string | undefined][] = [];
  let packages: string[] = [];
  const install: SetuptoolsInstall = {};
  let find: SetuptoolsFind | undefined;
  let where = false;
  let backendPath = false;
  // Hatch's packages, the wheel target's own and the build-wide ones it replaces.
  const hatchPackages = new Map<string, string[] | undefined>();
  // Poetry's packages, one record of its keys each: the elements of the inline array, and the `[[tool.poetry.packages]]` tables.
  const poetry = new Map<number, Map<string, string | undefined>>();
  let poetryElements = -1;
  let backend: string | undefined;
  let moduleRoot: string | undefined;
  let moduleRootWritten = false;
  const whole = (key: string): boolean => key === PACKAGE_DIR || HATCH_SOURCES.has(key);
  tomlAssignments(
    text,
    whole,
    (segments, value, element) => {
      const key = segments.join('.');
      const tablePath = segments.slice(0, -1).join('.');
      if (tablePath === 'tool.setuptools.packages.find') {
        find ??= { namespaces: true };
        const option = segments[segments.length - 1];
        if (option === 'namespaces') find.namespaces = value !== 'false';
        else if (option === 'include' || option === 'exclude') {
          const patterns = tomlStrings(value);
          if (patterns === undefined) find.include = [];
          else if (option === 'exclude' || find.include === undefined) find[option] = patterns;
        }
      }
      if (element !== undefined) {
        if (tablePath === 'tool.poetry.packages') {
          let record = poetry.get(element);
          if (record === undefined) poetry.set(element, (record = new Map()));
          record.set(segments[segments.length - 1], tomlString(value));
        }
        return;
      }
      if (HATCH_SOURCES.has(tablePath)) {
        // `[tool.hatch.build.targets.wheel.sources]` then `"lib" = ""`: one member of the mapping per line.
        addHatchSource(tablePath, segments[segments.length - 1], tomlString(value));
      } else if (tablePath === PACKAGE_DIR) {
        packageDir.push([segments[segments.length - 1], tomlString(value)]);
      } else if (key === 'tool.setuptools.packages.find.where') {
        where = true;
        const dirs = tomlStrings(value);
        if (dirs === undefined) into.refused = true;
        else into.roots.push(...dirs);
      } else if (key === PACKAGE_DIR) {
        for (const member of inlineTableMembers(value) ?? []) {
          const entry = KEY_VALUE.exec(member);
          if (entry) packageDir.push([keySegments(entry[1]).join('.'), tomlString(entry[2])]);
        }
      } else if (key === 'tool.poetry.packages') {
        for (const item of inlineArrayItems(value) ?? []) {
          const members = inlineTableMembers(item);
          if (members === undefined) {
            // An element that is no table refuses the whole key.
            poetry.set(poetryElements--, new Map([['from', undefined]]));
            continue;
          }
          const record = new Map<string, string | undefined>();
          for (const member of members) {
            const entry = KEY_VALUE.exec(member);
            if (entry) record.set(keySegments(entry[1]).join('.'), tomlString(entry[2]));
          }
          poetry.set(poetryElements--, record);
        }
      } else if (key === 'tool.setuptools.packages') {
        packages = tomlStrings(value) ?? [];
        install.packages = packages;
      } else if (key === 'tool.setuptools.py-modules') {
        install.modules = tomlStrings(value) ?? [];
      } else if (key === 'tool.hatch.build.targets.wheel.packages' || key === 'tool.hatch.build.packages') {
        hatchPackages.set(key, tomlStrings(value));
      } else if (key === 'tool.maturin.python-source' || key === 'tool.pdm.build.package-dir') {
        const dir = tomlString(value);
        if (dir === undefined) into.refused = true;
        else into.roots.push(dir);
      } else if (key === 'tool.uv.build-backend.module-root') {
        moduleRoot = tomlString(value);
        moduleRootWritten = true;
      } else if (key === 'build-system.build-backend') {
        backend = tomlString(value) ?? '';
      } else if (key === 'build-system.backend-path') {
        backendPath = true;
      } else if (HATCH_SOURCES.has(key)) {
        const list = inlineArrayItems(value);
        const members = list === undefined ? inlineTableMembers(value) : undefined;
        // An empty array or mapping sets the option too, to nothing.
        if ((list !== undefined || members !== undefined) && !hatchSources.has(key)) hatchSources.set(key, []);
        if (list !== undefined) {
          const items = tomlStrings(value);
          if (items === undefined) addHatchSource(key, undefined, undefined);
          else for (const item of items) addHatchSource(key, item, '');
        } else if (members !== undefined) {
          for (const member of members) {
            const entry = KEY_VALUE.exec(member);
            const memberKey = entry ? keySegments(entry[1]) : [];
            addHatchSource(key, memberKey.length === 1 ? memberKey[0] : undefined, entry ? tomlString(entry[2]) : undefined);
          }
        }
      }
    },
    // The table form sets the option even before, or without, a member.
    (segments, array) => {
      const key = segments.join('.');
      if (!array && HATCH_SOURCES.has(key) && !hatchSources.has(key)) hatchSources.set(key, []);
      if (key === 'tool.setuptools.packages.find') find ??= { namespaces: true };
    },
  );
  packageDirRoots(packageDir, packages, into);
  if (find !== undefined) install.packages = find;
  if (packageDir.length === 0 && !where && (install.packages !== undefined || install.modules !== undefined)) into.setuptools = install;
  into.backend = backendPath ? 'own' : backend !== undefined && !backend.startsWith('setuptools') ? 'other' : undefined;
  const wheelPackages = 'tool.hatch.build.targets.wheel.packages';
  const packagesKey = hatchPackages.has(wheelPackages) ? wheelPackages : 'tool.hatch.build.packages';
  if (hatchPackages.has(packagesKey)) {
    const paths = hatchPackages.get(packagesKey);
    if (paths === undefined) into.refused = true;
    else into.roots.push(...paths.map((pkg) => path.posix.dirname(pkg.replace(/\/+$/, ''))));
  }
  const froms = [...poetry.values()].map((record) => {
    const from = record.has('from') ? record.get('from') : '.';
    // `to` installs the package under another name, which no root can express.
    if (!record.has('to') && from !== undefined) return from;
    const include = record.get('include');
    for (const dir of [from, record.get('to')]) if (dir !== undefined && dir !== '.') into.dirs.push(dir);
    for (const named of [include, record.get('to')]) if (named !== undefined) into.names.push(named.split('/')[0]);
    return undefined;
  });
  if (froms.some((from) => from === undefined)) into.refused = true;
  else into.roots.push(...(froms as string[]));
  // hatchling reads the wheel target's sources alone whenever the target sets them, refused or empty included, and the build-wide ones otherwise.
  const wheel = 'tool.hatch.build.targets.wheel.sources';
  const sources = hatchSources.has(wheel) ? wheel : 'tool.hatch.build.sources';
  if (hatchSources.has(sources) && hatchSources.get(sources) === undefined) into.refused = true;
  into.roots.push(...(hatchSources.get(sources) ?? []));
  // Only the `uv_build` backend reads uv's `module-root`; `""` is the project's own directory.
  if (moduleRootWritten && backend === 'uv_build') {
    if (moduleRoot === undefined || (moduleRoot !== '' && manifestPath(moduleRoot) === undefined)) into.refused = true;
    else {
      into.roots.push(moduleRoot === '' ? '.' : moduleRoot);
      into.exclusive = true;
    }
  }
  return into;
}

/** The two places Hatch reads its `sources` option: for every target, and for the wheel, whose own option replaces the build-wide one. */
const HATCH_SOURCES = new Set(['tool.hatch.build.sources', 'tool.hatch.build.targets.wheel.sources']);

/** What `readPythonManifest` collects from a `setup.cfg`, an INI file as setuptools reads it: a `[section]` header, `key = value` or `key: value`, a value continued on the indented lines below it, and whole-line comments led by `#` or `;`. Setuptools keeps the case of the `[options]` keys (it lowercases only `[metadata]`), so `Package_Dir` is not `package_dir`. */
function setupCfgRoots(text: string): Collected {
  const into: Collected = { roots: [], refused: false, dirs: [], names: [], moved: [] };
  const values = new Map<string, string>();
  // A key written twice in one section, which configparser refuses: neither value is read.
  const repeated = new Set<string>();
  let section = '';
  let current: string | undefined;
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (/^\s*[#;]/.test(line)) continue;
    if (line.trim() === '') continue;
    if (/^\s/.test(line) && current !== undefined) {
      values.set(current, `${values.get(current)}\n${line.trim()}`);
      continue;
    }
    const header = /^\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      section = header[1].trim();
      current = undefined;
      continue;
    }
    const kv = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(line);
    current = kv ? `${section}\0${kv[1].trim()}` : undefined;
    if (current === undefined) continue;
    if (values.has(current)) {
      repeated.add(current);
      current = undefined;
    } else values.set(current, kv![2].trim());
  }
  for (const key of repeated) {
    // A repeated key of the two that name a root cannot be followed.
    if (key === 'options\0package_dir' || key === 'options.packages.find\0where') into.refused = true;
    values.delete(key);
  }
  // setuptools' list: one item per line when the value spans lines, else comma-separated.
  const list = (value: string | undefined): string[] =>
    value === undefined ? [] : (value.includes('\n') ? value.split('\n') : value.split(',')).map((item) => item.trim()).filter((item) => item !== '');
  const packageDir = list(values.get('options\0package_dir'));
  if (packageDir.every((entry) => entry.includes('='))) {
    const packages = list(values.get('options\0packages')).filter((pkg) => !/^find(?:_namespace)?:$/.test(pkg));
    packageDirRoots(packageDir.map((entry) => [entry.slice(0, entry.indexOf('=')).trim(), entry.slice(entry.indexOf('=') + 1).trim()] as const), packages, into);
  } else into.refused = true;
  const where = list(values.get('options.packages.find\0where'))[0];
  if (where !== undefined) into.roots.push(where);
  if (packageDir.length === 0 && where === undefined) {
    const install: SetuptoolsInstall = {};
    const written = values.get('options\0packages');
    // The value may stand on the line below its key.
    const directive = written?.trim();
    if (directive === 'find:' || directive === 'find_namespace:') {
      const patterns = (option: string): readonly string[] | undefined => {
        const items = list(values.get(`options.packages.find\0${option}`));
        return items.length > 0 ? items : undefined;
      };
      install.packages = { include: patterns('include'), exclude: patterns('exclude'), namespaces: directive === 'find_namespace:' };
    } else if (written !== undefined) install.packages = list(written);
    if (values.has('options\0py_modules')) install.modules = list(values.get('options\0py_modules'));
    if (install.packages !== undefined || install.modules !== undefined) into.setuptools = install;
  }
  return into;
}

/** pytest's configuration files in the order it looks for them in one directory. */
const PYTEST_CONFIG_NAMES = ['pytest.toml', '.pytest.toml', 'pytest.ini', '.pytest.ini', 'pyproject.toml', 'tox.ini', 'setup.cfg'];

/** `text` split as Python's `shlex.split` splits it, by which pytest reads a `pythonpath` written as one string; undefined for a quote or an escape left open, which it refuses. */
function shellWords(text: string): string[] | undefined {
  const words: string[] = [];
  let word: string | undefined;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (/[ \t\r\n]/.test(c)) {
      if (word !== undefined) words.push(word);
      word = undefined;
    } else if (c === '\\') {
      if (++i === text.length) return undefined;
      word = (word ?? '') + text[i];
    } else if (c === "'" || c === '"') {
      word ??= '';
      for (i++; text[i] !== c; i++) {
        if (c === '"' && text[i] === '\\' && (text[i + 1] === '"' || text[i + 1] === '\\')) i++;
        if (i >= text.length) return undefined;
        word += text[i];
      }
    } else word = (word ?? '') + c;
  }
  if (word !== undefined) words.push(word);
  return words;
}

/** The `pythonpath` of the pytest configuration in the file called `name`, as pytest reads that file: undefined when the file holds no pytest configuration and pytest reads on, else the entries as written (none when the key is absent or has a form pytest refuses). */
export function pytestPythonpath(name: string, text: string): string[] | undefined {
  const words = (value: string): string[] => shellWords(value) ?? [];
  if (name.endsWith('.toml')) {
    const own = name === 'pytest.toml' || name === '.pytest.toml';
    // pytest's own files are its configuration even when empty.
    let configured = own;
    let entries: string[] = [];
    const prefix = own ? ['pytest'] : ['tool', 'pytest'];
    tomlAssignments(
      text,
      () => false,
      (segments, value, element) => {
        if (element !== undefined || prefix.some((part, i) => segments[i] !== part)) return;
        configured = true;
        const rest = segments.slice(prefix.length).join('.');
        // `[tool.pytest.ini_options]` alone takes a string too; the native tables take a list.
        const ini = !own && rest === 'ini_options.pythonpath';
        if (!ini && rest !== 'pythonpath') return;
        const string = tomlString(value);
        entries = tomlStrings(value) ?? (ini && string !== undefined ? words(string) : []);
      },
      (segments) => {
        if (prefix.every((part, i) => segments[i] === part) && (own || segments.length > 2)) configured = true;
      },
    );
    return configured ? entries : undefined;
  }
  // An INI file as iniconfig reads it: a `[section]` header, `key = value` or `key: value`, a value continued on indented lines, whole-line comments led by `#` or `;`.
  const wanted = name === 'setup.cfg' ? 'tool:pytest' : 'pytest';
  let configured = name === 'pytest.ini' || name === '.pytest.ini';
  let section = '';
  let reading = false;
  let value = '';
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (/^\s*[#;]/.test(line) || line.trim() === '') continue;
    if (/^\s/.test(line)) {
      if (reading) value += `\n${line.trim()}`;
      continue;
    }
    reading = false;
    const header = /^\[([^\]#;]*)\]\s*(?:[#;].*)?$/.exec(line.trimEnd());
    if (header) {
      section = header[1];
      if (section === wanted) configured = true;
      continue;
    }
    const kv = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(line);
    if (section === wanted && kv?.[1].trim() === 'pythonpath') {
      reading = true;
      value = kv[2].trim();
    }
  }
  return configured ? words(value) : undefined;
}

/**
 * The Python source roots discovered repo-wide from project manifests, computed lazily ONCE
 * per factory instance (on the first absolute Python import) and cached. Every directory
 * holding a `pyproject.toml`, `setup.cfg` or `setup.py` is a project. Its source roots are
 * the directories its `pyproject.toml` and `setup.cfg` name (`pythonManifestRoots`) that are
 * directories of the repository; when they name none, its `src/` child when that directory
 * exists (the src layout), else the directory itself (the flat layout). A uv workspace's
 * members, a Poetry monorepo's packages and a src-layout project's tests are all covered by
 * this one rule, because each member is a project with its own manifest. A manifest that is
 * excluded by the caller contributes no root and is not read. `setup.py` is code and is never
 * read. Hidden directories, dependency trees, caches and virtual environments are skipped.
 *
 * A root read from a manifest joins the same set as the others, so it gets the same rules:
 * a top-level name the standard library owns is never matched there, and a module two roots
 * hold stays unbound.
 *
 * A project whose manifests name no root that is a directory, but hold a setting naming one that cannot be followed, gets no guess: it has no root, and what the guessed directory holds is not named for it. A project whose directory is, or lies below, one named `tests`, `test`
 * or `fixtures` is marked a fixture, whose roots the resolver searches only for the files
 * inside it.
 */
function makePythonProjectRoots(
  plain: FileSource,
  isExcluded?: (repoRelPosix: string) => boolean,
): () => PythonLayout {
  let layout: PythonLayout | undefined;
  const isDir = (repoRel: string): boolean => plain.isDirectory(repoRel);
  return () => {
    if (layout !== undefined) return layout;
    const found: PythonProject[] = [];
    const pytest = new Map<string, readonly string[]>();
    const stack: string[] = [''];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      const entries = plain.list(dir);
      if (entries === undefined) continue;
      if (entries.some((e) => e.kind === 'file' && e.name === 'pyvenv.cfg')) continue; // a virtual environment
      const rel = (name: string): string => joinRel(dir, name);
      for (const name of PYTEST_CONFIG_NAMES) {
        if (!entries.some((e) => e.kind === 'file' && e.name === name) || (isExcluded?.(rel(name)) ?? false)) continue;
        const text = plain.read(rel(name));
        const named = text === undefined ? undefined : pytestPythonpath(name, text);
        if (named === undefined) continue;
        // Unlike a source root, an entry may climb out of the configuration's directory; one that leaves the repository holds no file of it.
        const dirs = named.flatMap((entry) => {
          if (entry.includes('\\') || path.posix.isAbsolute(entry)) return [];
          const at = path.posix.join(dir, entry).replace(/\/+$/, '');
          return at === '..' || at.startsWith('../') ? [] : [at === '.' ? '' : at];
        });
        pytest.set(dir, [...new Set(dirs)].filter((d) => d === '' || isDir(d)));
        break;
      }
      const manifests = entries.filter(
        (e) => e.kind === 'file' && PYTHON_PROJECT_MANIFESTS.includes(e.name) && !(isExcluded?.(rel(e.name)) ?? false),
      );
      if (manifests.length > 0) {
        const read = manifests.flatMap((e) => {
          if (e.name === 'setup.py') return [];
          const text = plain.read(rel(e.name));
          return text === undefined ? [] : [{ name: e.name, ...readPythonManifest(e.name, text) }];
        });
        const under = (root: string): string => (root === '.' ? dir : joinRel(dir, root));
        const named = read.flatMap((m) => m.roots);
        const configured = [...new Set(named.map(under))].filter((root) => root === '' || isDir(root));
        // What `pyproject.toml` sets replaces the same key of `setup.cfg`, so it comes last.
        const told = read.some((m) => m.backend === 'other') ? [] : ['setup.cfg', 'pyproject.toml'].flatMap((name) => read.find((m) => m.name === name)?.setuptools ?? []);
        const fixture = dir.split('/').some((name) => PYTHON_FIXTURE_DIRS.has(name));
        const src = rel('src');
        const guess = isDir(src) ? src : dir;
        const unfollowed = read.flatMap((m) => (m.unfollowed === undefined ? [] : [m.unfollowed]));
        const moved = read.flatMap((m) => m.moved ?? []).map((m) => ({ name: m.name, ...(m.root === undefined ? {} : { root: under(m.root) }) }));
        // With no directory named, what setuptools is told is what it installs from the project's own, so what it leaves out serves the project's own files alone. Beside a `src/`, that stands in place of the guess: it installs nothing from `src/`, which is then not followed. Two things nobody reads may say otherwise. A `setup.py` may map packages into `src/` with `package_dir`, and many do: then the guess stays, a name both directories hold is followed in neither, and one only the project's directory holds is not followed from outside the project. Behind a backend of the project's own nothing is known of what is installed: the same, and the guess too serves the project's own files alone, as a fixture's roots do. Without a `src/` there is no second directory to hold back, and either of the two leaves the project's directory as it is.
        const listed = configured.length === 0 && unfollowed.length === 0 && told.length > 0;
        const ownBackend = read.some((m) => m.backend === 'own');
        const unreadable = ownBackend || manifests.some((e) => e.name === 'setup.py');
        const install: SetuptoolsInstall = Object.assign({}, ...told);
        const installs = (): PythonProject['installs'] => setuptoolsInstalls(install, (below) => plain.isFile(rel(below)));
        if (listed && guess !== dir && unreadable) {
          const unclear = (plain.list(guess) ?? []).flatMap((e) => {
            const name = e.kind === 'dir' ? e.name : e.name.endsWith('.py') ? e.name.slice(0, -3) : undefined;
            return name !== undefined && (isDir(rel(name)) || plain.isFile(rel(`${name}.py`))) ? [name] : [];
          });
          found.push({ dir, roots: [guess], fixture: fixture || ownBackend, unclear, unfollowed: { guess, dirs: ownBackend ? [dir, guess] : [dir], names: [] } });
        } else if (listed && !unreadable) {
          found.push({ dir, roots: [dir], fixture, named: true, ...(guess === dir ? {} : { unfollowed: { guess, dirs: [guess, dir], names: [] } }), installs: installs() });
        } else if (configured.length > 0) found.push({ dir, roots: configured, fixture, named: true, moved });
        else if (unfollowed.length > 0 || read.some((m) => m.exclusive)) {
          const dirs = unfollowed.flatMap((u) => u.dirs).map(under);
          found.push({ dir, roots: [], fixture, unfollowed: { guess, dirs: [guess, ...dirs], names: unfollowed.flatMap((u) => u.names) } });
        } else found.push({ dir, roots: [guess], fixture });
      }
      for (const e of entries) {
        if (e.kind !== 'dir' || e.name.startsWith('.') || PYTHON_ROOT_SCAN_SKIP.has(e.name)) continue;
        stack.push(rel(e.name));
      }
    }
    layout = { projects: found.sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0)), pytest };
    return layout;
  };
}

/**
 * Build the disk-backed Go resolution capabilities for a project root. The module
 * path (the `module <path>` line of go.mod) is read from the nearest go.mod ancestor
 * of the importing file and CACHED per go.mod directory — go.mod is stable across a
 * single factory instance, so each module root is read at most once. Listing the
 * package directory (readdirSync) is the only per-import disk touch.
 *
 * NOTE: makeResolvePathToFile's deps are pure filesystem access;
 * reading go.mod + readdirSync is fine there — it lists/reads files, it does not parse.
 */
function makeGoResolveDeps(
  plain: FileSource,
  probe: FileSource,
  ownerOf?: (repoRelPosix: string) => string | undefined,
  isExcluded?: (repoRelPosix: string) => boolean,
): GoResolveDeps {
  // Cache: go.mod directory (repo-rel POSIX, '' = root) → module path or undefined.
  const moduleByDir = new Map<string, string | undefined>();

  /** Read the `module <path>` declaration from a go.mod at the given repo-rel dir, or undefined. */
  function readModulePath(repoRelDir: string): string | undefined {
    const text = plain.read(joinRel(repoRelDir, 'go.mod'));
    return text === undefined ? undefined : parseGoModulePath(text);
  }

  /** Find the nearest ancestor directory of `fromFile` that contains a go.mod, then
   *  return its module path AND that directory. The directory (repo-rel POSIX, '' =
   *  root) is the go.mod-bearing module root — required so a NESTED submodule's
   *  packages root under the submodule dir, not the repo root. `moduleByDir` is keyed
   *  by the go.mod directory and stores the module path declared by the go.mod IN
   *  that exact dir, so the `dir` at the point of return IS that module's directory.
   *  Walks up to (and including) the project root. */
  function modulePathFor(
    fromFile: string,
  ): { modulePath: string; moduleDir: string } | undefined {
    let dir = path.posix.dirname(toPosix(fromFile));
    if (dir === '.') dir = '';
    for (;;) {
      if (moduleByDir.has(dir)) {
        const cached = moduleByDir.get(dir);
        if (cached !== undefined) return { modulePath: cached, moduleDir: dir };
      } else {
        const mod = plain.exists(joinRel(dir, 'go.mod')) ? readModulePath(dir) : undefined;
        moduleByDir.set(dir, mod);
        if (mod !== undefined) return { modulePath: mod, moduleDir: dir };
      }
      if (dir === '') return undefined; // reached the root without a usable go.mod
      const parent = path.posix.dirname(dir);
      dir = parent === '.' ? '' : parent;
    }
  }

  /** The module path of a go.mod directly in `dir`, or undefined (cached with the walk). */
  function moduleAt(dir: string): string | undefined {
    if (!moduleByDir.has(dir)) {
      moduleByDir.set(dir, plain.exists(joinRel(dir, 'go.mod')) ? readModulePath(dir) : undefined);
    }
    return moduleByDir.get(dir);
  }

  // Cache: directory → the `use` member directories of the nearest go.work at or above it.
  const workMembersByDir = new Map<string, string[]>();

  /** Member module directories (repo-rel POSIX) of the nearest go.work at or above `dir`. */
  function workMembersFrom(dir: string): string[] {
    const cached = workMembersByDir.get(dir);
    if (cached !== undefined) return cached;
    let members: string[] = [];
    const work = joinRel(dir, 'go.work');
    if (plain.exists(work)) {
      for (const use of parseGoWorkUses(plain.read(work) ?? '')) {
        // Keyed as the ancestor walk and replacedModules key a directory ('' for the repository root, no trailing slash), so `use ./` is the module `use .` names.
        const normalized = path.posix.normalize(dir === '' ? use : path.posix.join(dir, use));
        if (path.posix.isAbsolute(normalized)) continue;
        const joined = normalized.replace(/\/+$/, '');
        if (joined === '..' || joined.startsWith('../')) continue;
        members.push(joined === '.' ? '' : joined);
      }
    } else if (dir !== '') {
      const parent = path.posix.dirname(dir);
      members = workMembersFrom(parent === '.' ? '' : parent);
    }
    workMembersByDir.set(dir, members);
    return members;
  }

  // Cache: go.mod directory → the modules its `replace` directives take from directories of the repository.
  const replacedByDir = new Map<string, Array<{ modulePath: string; moduleDir: string }>>();

  /** The modules the go.mod in `moduleDir` replaces with a directory inside the repository whose own go.mod declares that module, as the toolchain requires of a directory replacement. A replacement whose left side names a version applies, as in the toolchain, only to that version, so it is taken only when the go.mod requires the module at that version. */
  function replacedModules(moduleDir: string): Array<{ modulePath: string; moduleDir: string }> {
    let replaced = replacedByDir.get(moduleDir);
    if (replaced === undefined) {
      replaced = [];
      const text = plain.read(joinRel(moduleDir, 'go.mod')) ?? '';
      const requires = parseGoModRequires(text);
      for (const { modulePath, dir, version } of parseGoModReplaces(text)) {
        if (version !== undefined && requires.get(modulePath) !== version) continue;
        // The directory keyed as the ancestor walk keys it ('' for the repository root, no trailing slash), so `../` naming the root module is that same module.
        const joined = path.posix.normalize(moduleDir === '' ? dir : path.posix.join(moduleDir, dir)).replace(/\/+$/, '');
        if (joined === '..' || joined.startsWith('../')) continue;
        const target = joined === '.' ? '' : joined;
        if (moduleAt(target) === modulePath) replaced.push({ modulePath, moduleDir: target });
      }
      replacedByDir.set(moduleDir, replaced);
    }
    return replaced;
  }

  /** Every in-repo module reachable from `fromFile`: each go.mod from the file's directory
   *  up to the root (nearest first), the members of the nearest go.work, and the modules the
   *  nearest go.mod (the main module when the file's package is built) replaces with a
   *  directory of the repository. */
  function modulesFor(fromFile: string): Array<{ modulePath: string; moduleDir: string }> {
    const out: Array<{ modulePath: string; moduleDir: string }> = [];
    let dir = path.posix.dirname(toPosix(fromFile));
    if (dir === '.') dir = '';
    const start = dir;
    for (;;) {
      const mod = moduleAt(dir);
      if (mod !== undefined) out.push({ modulePath: mod, moduleDir: dir });
      if (dir === '') break;
      const parent = path.posix.dirname(dir);
      dir = parent === '.' ? '' : parent;
    }
    const replaced = out.length > 0 ? replacedModules(out[0].moduleDir) : [];
    for (const extra of [...workMembersFrom(start).map((member) => ({ modulePath: moduleAt(member), moduleDir: member })), ...replaced]) {
      if (extra.modulePath !== undefined && !out.some((m) => m.moduleDir === extra.moduleDir)) {
        out.push({ modulePath: extra.modulePath, moduleDir: extra.moduleDir });
      }
    }
    return out;
  }

  // The package directory exists only under the name its parent lists (issue 482); the probe source holds that rule.
  function dirExists(repoRelDir: string): boolean {
    return probe.isDirectory(repoRelDir);
  }

  function goFilesIn(repoRelDir: string): string[] {
    return filesNamed(probe, repoRelDir, '.go');
  }

  return { modulePathFor, modulesFor, moduleAt, dirExists, goFilesIn, ownerOf, isExcluded };
}

/** Strip a go.mod / go.work line comment and surrounding space. */
function goLine(raw: string): string {
  return raw.replace(/\/\/.*$/, '').trim();
}

/** Unquote a go.mod token: `"x"` (interpreted string) or a backtick raw string; a bare
 *  token is returned as is. */
function goUnquote(token: string): string {
  const t = token.trim();
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith('`') && t.endsWith('`')))) {
    return t.slice(1, -1);
  }
  return t;
}

/** The module path declared by go.mod text: `module x`, `module "x"`, ``module `x` ``, or
 *  the block form `module ( x )`. The first declaration wins; undefined when there is none. */
export function parseGoModulePath(text: string): string | undefined {
  let inBlock = false;
  for (const rawLine of text.split('\n')) {
    const line = goLine(rawLine);
    if (line === '') continue;
    if (inBlock) {
      if (line === ')') {
        inBlock = false;
        continue;
      }
      const path0 = goUnquote(line);
      return path0 === '' ? undefined : path0;
    }
    const m = /^module(?:\s+|(?=[("`]))(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[1].trim();
    if (rest === '(') {
      inBlock = true;
      continue;
    }
    if (rest.startsWith('(') && rest.endsWith(')')) {
      const inner = goUnquote(rest.slice(1, -1));
      return inner === '' ? undefined : inner;
    }
    const value = goUnquote(rest);
    if (value !== '') return value;
  }
  return undefined;
}

/** The tokens of a go.mod line: quoted strings unquoted, bare words as written. */
function goTokens(text: string): string[] {
  return (text.match(/"(?:[^"\\]|\\.)*"|`[^`]*`|\S+/g) ?? []).map(goUnquote);
}

/** Each line of a go.mod directive `verb`, in its single-line and block forms (`verb x`, `verb (x)`, `verb (` … `)`), comments dropped. */
function goDirectiveLines(text: string, verb: string): string[] {
  const out: string[] = [];
  const head = new RegExp(`^${verb}(?:\\s+|(?=\\())(.*)$`);
  let inBlock = false;
  for (const rawLine of text.split('\n')) {
    const line = goLine(rawLine);
    if (line === '') continue;
    if (inBlock) {
      if (line === ')') inBlock = false;
      else out.push(line);
      continue;
    }
    const m = head.exec(line);
    if (!m) continue;
    const rest = m[1].trim();
    if (rest === '(') inBlock = true;
    else out.push(rest.startsWith('(') && rest.endsWith(')') ? rest.slice(1, -1) : rest);
  }
  return out;
}

/** The modules go.mod text replaces with a local directory: each `replace <module> [<version>] => <dir>` (single-line and block form, quoted or bare) whose right side is one path beginning with `./` or `../`, as written, relative to the go.mod directory, with the version its left side names, if any. A replacement by another module and version, an absolute directory, and a line it cannot split into those parts give nothing. */
export function parseGoModReplaces(text: string): Array<{ modulePath: string; dir: string; version?: string }> {
  const out: Array<{ modulePath: string; dir: string; version?: string }> = [];
  for (const spec of goDirectiveLines(text, 'replace')) {
    const sides = spec.split('=>');
    if (sides.length !== 2) continue;
    const left = goTokens(sides[0]);
    const right = goTokens(sides[1]);
    if (left.length < 1 || left.length > 2 || right.length !== 1 || left[0] === '') continue;
    if (right[0].startsWith('./') || right[0].startsWith('../')) out.push({ modulePath: left[0], dir: right[0], ...(left.length === 2 ? { version: left[1] } : {}) });
  }
  return out;
}

/** The version go.mod text requires of each module (`require <module> <version>`, single-line and block form); the first requirement of a module keeps it. */
export function parseGoModRequires(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const spec of goDirectiveLines(text, 'require')) {
    const tokens = goTokens(spec);
    if (tokens.length === 2 && !out.has(tokens[0])) out.set(tokens[0], tokens[1]);
  }
  return out;
}

/** The directories named by `use` directives in go.work text (single-line and block form,
 *  quoted or bare), as written — relative to the go.work directory. */
export function parseGoWorkUses(text: string): string[] {
  const out: string[] = [];
  let inBlock = false;
  for (const rawLine of text.split('\n')) {
    const line = goLine(rawLine);
    if (line === '') continue;
    if (inBlock) {
      if (line === ')') {
        inBlock = false;
        continue;
      }
      const dir = goUnquote(line);
      if (dir !== '') out.push(dir);
      continue;
    }
    const m = /^use(?:\s+|(?=\())(.*)$/.exec(line);
    if (!m) continue;
    const rest = m[1].trim();
    if (rest === '(') {
      inBlock = true;
      continue;
    }
    const dir = goUnquote(rest.startsWith('(') && rest.endsWith(')') ? rest.slice(1, -1) : rest);
    if (dir !== '') out.push(dir);
  }
  return out;
}

/**
 * Build the disk-backed Java resolution capabilities for a project root. Java
 * resolution is pure file/directory existence (the package = directory convention),
 * so `exists` is shared with the other resolvers; the only extra capability is
 * listing a package directory's `.java` files for a wildcard import. `isExcluded`
 * flows straight through to `JavaResolveDeps` so both `resolveType` and
 * `resolveJavaPackageFiles` can skip an excluded hit and keep walking the
 * ancestor-source-root chain — see java-resolve.ts's own doc comment.
 *
 * NOTE: makeResolvePathToFile's deps are pure filesystem access;
 * readdirSync is fine there — it lists files, it does not parse.
 */
function makeJavaResolveDeps(
  probe: FileSource,
  exists: (repoRelPosix: string) => boolean,
  isExcluded?: (repoRelPosix: string) => boolean,
): JavaResolveDeps {
  // A package directory listed under another spelling is not the package (issue 482); the probe source holds that rule.
  function javaFilesIn(repoRelDir: string): string[] {
    return filesNamed(probe, repoRelDir, '.java');
  }
  return { exists, javaFilesIn, isExcluded };
}

/**
 * Build the disk-backed PHP resolution capabilities for a project root. PHP maps a
 * class FQN to a file through composer autoloading (PSR-4, including the `""` fallback
 * prefix, and PSR-0), so the extra capabilities beyond `exists` are the maps in effect for
 * an importing file — those of the NEAREST ancestor composer.json with a PSR-4 or PSR-0
 * map, parsed once per composer.json directory and CACHED — and, as a fallback when those
 * resolve nothing, the maps of every composer.json in the repository (`allMaps`, from the
 * shared repo layout scan; a monorepo's cross-package class lives in another package's map).
 *
 * No composer.json found (or an unreadable / classmap-only one) yields empty maps,
 * which the resolver treats as silence — it never guesses a source root.
 *
 * NOTE: makeResolvePathToFile's deps are pure filesystem access;
 * reading composer.json there is fine — it reads a file, it does not parse source.
 */
function makePhpResolveDeps(
  plain: FileSource,
  exists: (repoRelPosix: string) => boolean,
  isExcluded: ((repoRelPosix: string) => boolean) | undefined,
  allMaps: () => readonly ComposerAutoload[],
  report?: DiagnosticSink,
): PhpResolveDeps {
  // Cache: composer.json directory (repo-rel POSIX, '' = root) → parsed autoload maps.
  const byDir = new Map<string, ComposerAutoload | undefined>();
  const EMPTY: ComposerAutoload = { psr4: new Map(), psr0: new Map() };

  /** Parse the autoload maps from a composer.json at the given repo-rel dir, or empty. */
  function readAutoload(repoRelDir: string): ComposerAutoload {
    const file = joinRel(repoRelDir, 'composer.json');
    const text = plain.read(file);
    if (text === undefined) return EMPTY;
    const failure = report === undefined ? undefined : strictJsonFailure(text);
    if (report !== undefined && failure !== undefined) reportUnreadable(report, file, failure, 'its autoload maps are not used');
    return parseComposerAutoload(text, repoRelDir);
  }

  const usable = (a: ComposerAutoload | undefined): a is ComposerAutoload =>
    a !== undefined && (a.psr4.size > 0 || a.psr0.size > 0);

  /** Find the nearest ancestor directory of `fromFile` whose composer.json has a PSR-4 or
   *  PSR-0 map. Walks up to (and including) the project root. The FIRST such composer.json
   *  is the nearest map; the resolver falls back to every map in the repository only when
   *  this one resolves nothing. */
  function nearest(fromFile: string): ComposerAutoload {
    let dir = path.posix.dirname(toPosix(fromFile));
    if (dir === '.') dir = '';
    for (;;) {
      if (byDir.has(dir)) {
        const cached = byDir.get(dir);
        if (usable(cached)) return cached;
      } else if (plain.exists(joinRel(dir, 'composer.json'))) {
        const maps = readAutoload(dir);
        byDir.set(dir, maps);
        if (usable(maps)) return maps;
      } else {
        byDir.set(dir, undefined);
      }
      if (dir === '') return EMPTY; // reached the root without a usable composer.json
      const parent = path.posix.dirname(dir);
      dir = parent === '.' ? '' : parent;
    }
  }

  return {
    psr4For: (fromFile) => nearest(fromFile).psr4,
    psr0For: (fromFile) => nearest(fromFile).psr0,
    allMaps,
    exists,
    isExcluded,
  };
}

/** The files of the directory `dir` whose names end in `suffix`, as repository-relative paths; none when the directory is not one of the source. */
function filesNamed(source: FileSource, dir: string, suffix: string): string[] {
  const out: string[] = [];
  for (const e of source.list(dir) ?? []) {
    if (e.kind === 'file' && e.name.endsWith(suffix)) out.push(dir === '' ? e.name : path.posix.join(dir, e.name));
  }
  return out;
}

function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}
