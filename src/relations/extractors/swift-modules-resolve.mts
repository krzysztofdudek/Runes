/**
 * The module of a Swift file, the files of a module and the module an `import` names, from the manifests of the repository, as docs/languages/swift.md says under "Modules". A module is the folder of a target. Each manifest is read once, each folder is listed once, and only when a question needs it.
 *
 * Where nothing says which module a file is in, or two targets take one file, there is no module: a wrong one is worse than an unknown one.
 */
import path from 'node:path';
import { joinRel, type FileSource } from '../file-view.mjs';
import { CONFIG_UNREADABLE, type DiagnosticSink } from '../diagnostics.mjs';
import { parseSwiftManifest, type SwiftManifestTarget } from './swift-manifest.mjs';

export interface SwiftModule {
  /** The name an `import` writes. */
  readonly name: string;
  /** The folder of the target, `''` for the root of the repository. */
  readonly folder: string;
  /** The folder of the manifest that declares it. */
  readonly package: string;
}

/** The module an `import` names: one of the repository, several that have the name, `outside` for a name no manifest gives, `unfollowed` when a target of that name is one whose folder is not known. */
export type SwiftImport = SwiftModule | { ambiguous: SwiftModule[] } | 'outside' | 'unfollowed';

export interface SwiftModules {
  moduleOf(file: string): SwiftModule | undefined;
  /** The `.swift` files of the module, or the headers of a module of C, sorted. */
  filesOf(module: SwiftModule): readonly string[];
  moduleNamed(name: string, file: string): SwiftImport;
}

/** What one declaration of a target takes from its folder, the paths from that folder. */
interface Takes {
  exclude: Set<string>;
  sources: Set<string> | undefined;
  headers: string | undefined;
}

interface Module extends SwiftModule {
  readonly home: Package;
  readonly importable: boolean;
  readonly takes: Takes[];
  /** Whether it is a system library, whose files are the headers beside its `module.modulemap`. */
  system: boolean;
  files?: Set<string>;
  sorted?: string[];
}

interface Package {
  dir: string;
  /** Folder → the modules whose folder it is. A folder of a target that is not known is here with none, so that no other target takes what is in it. */
  folders: Map<string, Module[]>;
  /** Name → modules an `import` may name. */
  named: Map<string, Module[]>;
  /** Names of targets that are not known: a computed path, a helper's call. */
  unknown: Set<string>;
  /** Names of targets whose folder is not there. */
  missing: Set<string>;
  local: string[];
  /** Whether the path of a local package is computed. */
  computed: boolean;
  reached?: Package[];
  /** Folder of a target → the code and headers under it that no other target or package has. */
  contents: Map<string, string[]>;
}

const MANIFEST = 'Package.swift';
const OWN_MANIFESTS = /^Package(?:@.*)?\.swift$/;
/** Whether `file` is the manifest of a package, for every compiler or for one. */
export const isSwiftManifest = (file: string): boolean => OWN_MANIFESTS.test(file.slice(file.lastIndexOf('/') + 1));
const BUNDLE = /\.(?:docc|xcassets|xcodeproj|xcworkspace|playground)$/;
/** The endings the Package Manager counts as headers: `FileRuleDescription.header` in its TargetSourcesBuilder.swift. */
const HEADER = /\.(?:h|hh|hpp|h\+\+|hp|hxx|H|ipp|def)$/;
const SOURCES = ['Sources', 'Source', 'src', 'srcs'];

/** The folders a target without `path:` is looked for in, by the group its kind shares them with. */
const PLACES = { source: SOURCES, test: ['Tests', ...SOURCES], plugin: ['Plugins'] };
const groupOf = (kind: SwiftManifestTarget['kind']): keyof typeof PLACES => (kind === 'testTarget' ? 'test' : kind === 'plugin' ? 'plugin' : 'source');

/** `relative` read from the folder `base`, or undefined when it starts at the root of the disk or leaves the repository. */
function inside(base: string, relative: string): string | undefined {
  if (relative.startsWith('/')) return undefined;
  const joined = path.posix.normalize(joinRel(base, relative) || '.').replace(/\/$/, '');
  return joined === '.' ? '' : joined === '..' || joined.startsWith('../') ? undefined : joined;
}

const within = (folder: string, p: string): boolean => folder === '' || p === folder || p.startsWith(`${folder}/`);
/** Whether `paths` holds `p` or a folder around it. */
function covers(paths: Set<string>, p: string): boolean {
  for (let at = p; ; at = parent(at)) {
    if (paths.has(at)) return true;
    if (at === '') return false;
  }
}
const parent = (p: string): string => p.slice(0, Math.max(p.lastIndexOf('/'), 0));

const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The folders around `p`, the nearest first, `''` last. */
function* around(p: string): Generator<string> {
  for (let dir = p; dir !== ''; ) {
    dir = parent(dir);
    yield dir;
  }
}

export function makeSwiftModules(files: FileSource, report?: DiagnosticSink): SwiftModules {
  const packages = new Map<string, Package | null>();
  const owners = new Map<string, Module[]>();
  let repository: Package[] | undefined;
  const listings = new Map<string, ReturnType<FileSource['list']>>();
  const list = (dir: string): NonNullable<ReturnType<FileSource['list']>> => {
    if (!listings.has(dir)) listings.set(dir, files.list(dir));
    return listings.get(dir) ?? [];
  };

  const packageAt = (dir: string): Package | undefined => {
    let known = packages.get(dir);
    if (known === undefined) {
      const manifest = joinRel(dir, MANIFEST);
      const text = files.isFile(manifest) ? files.read(manifest) : undefined;
      known = text === undefined ? null : readPackage(dir, manifest, text);
      packages.set(dir, known);
    }
    return known ?? undefined;
  };

  function readPackage(dir: string, manifest: string, text: string): Package {
    const { targets: written, packages: localPaths, unreadable } = parseSwiftManifest(text);
    // `.target(name: "A")` may be a dependency kept in a variable, so it adds nothing to a call that says more of `A`.
    const full = new Set(written.filter((t) => !t.bare).map((t) => t.name));
    const targets = written.filter((t) => !t.bare || !full.has(t.name));
    const first = unreadable[0];
    if (first !== undefined) report?.(CONFIG_UNREADABLE, manifest, `${manifest} (line ${first.line}): ${first.what}; what it writes plainly still counts`, first);
    const found: Package = { dir, folders: new Map(), named: new Map(), unknown: new Set(), missing: new Set(), local: [], computed: false, contents: new Map() };
    for (const p of localPaths) {
      if (p.path === null) {
        found.computed = true;
        continue;
      }
      const at = inside(dir, p.path);
      if (at !== undefined && at !== dir) found.local.push(at);
    }
    // How many targets look in one place: the branches of an `#if` declare one name twice, and a target without a plain name is one more.
    const sharing = { source: new Set<string | number>(), test: new Set<string | number>(), plugin: new Set<string | number>() };
    targets.forEach((t, i) => sharing[groupOf(t.kind)].add(t.name ?? i));
    for (const target of targets) {
      const folder = folderOf(dir, target, sharing[groupOf(target.kind)].size === 1);
      const importable = target.kind !== 'plugin';
      if (folder !== undefined && !found.folders.has(folder)) found.folders.set(folder, []);
      if (!target.known) {
        if (importable && target.module !== undefined) found.unknown.add(target.module);
        continue;
      }
      const name = target.module!;
      if (folder === undefined) {
        if (importable) found.missing.add(name);
        continue;
      }
      const here = found.folders.get(folder)!;
      let module = here.find((m) => m.name === name);
      if (module === undefined) {
        module = { name, folder, package: dir, home: found, importable, takes: [], system: false };
        here.push(module);
        if (importable) {
          const same = found.named.get(name);
          if (same === undefined) found.named.set(name, [module]);
          else same.push(module);
        }
      }
      if (target.kind === 'systemLibrary') module.system = true;
      const relative = (p: string): string => inside('', p) ?? p;
      module.takes.push({
        exclude: new Set(target.exclude.map(relative)),
        sources: target.sources && new Set(target.sources.map(relative)),
        headers: target.publicHeadersPath === null ? undefined : relative(target.publicHeadersPath ?? 'include'),
      });
    }
    return found;
  }

  function folderOf(dir: string, target: SwiftManifestTarget, alone: boolean): string | undefined {
    if (target.path === null) return undefined;
    if (target.path !== undefined) {
      const at = inside(dir, target.path);
      return at !== undefined && within(dir, at) ? at : undefined;
    }
    if (target.name === undefined) return undefined;
    const place = PLACES[groupOf(target.kind)].map((p) => joinRel(dir, p)).find((p) => files.isDirectory(p));
    if (place === undefined) return undefined;
    const own = inside(place, target.name);
    if (own !== undefined && own !== place && within(place, own) && files.isDirectory(own)) return own;
    // The design gives the whole folder to one target alone; it names no place of its own for a system library, so none is guessed.
    return alone && target.known && target.kind !== 'systemLibrary' ? place : undefined;
  }

  /** The `.swift` files and the headers under `folder`, a folder of a target of `home`, but those of other targets and packages. */
  function contentsOf(home: Package, folder: string): string[] {
    let found = home.contents.get(folder);
    if (found !== undefined) return found;
    found = [];
    home.contents.set(folder, found);
    // A folder below another package is not this target's.
    for (let d = folder; d !== home.dir; d = parent(d)) if (files.isFile(joinRel(d, MANIFEST))) return found;
    const stack = [folder];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      for (const { name, kind } of list(dir)) {
        if (name.startsWith('.')) continue;
        const at = joinRel(dir, name);
        if (kind === 'dir') {
          if (!BUNDLE.test(name) && !home.folders.has(at) && !files.isFile(joinRel(at, MANIFEST))) stack.push(at);
        } else if (kind === 'file' && (name.endsWith('.swift') || HEADER.test(name)) && !(dir === home.dir && OWN_MANIFESTS.test(name))) found.push(at);
      }
    }
    return found;
  }

  function filesIn(module: Module): Set<string> {
    if (module.files !== undefined) return module.files;
    const { folder, home } = module;
    const all = contentsOf(home, folder);
    if (module.system) {
      module.files = new Set(all.filter((at) => HEADER.test(at) && parent(at) === folder));
      return module.files;
    }
    const swift: string[] = [];
    const headers: string[] = [];
    for (const at of all) {
      const code = at.endsWith('.swift');
      const relative = folder === '' ? at : at.slice(folder.length + 1);
      // `sources:` names what is compiled, so the headers of a target count without it.
      const taken = module.takes.some((t) => !covers(t.exclude, relative)
        && (code ? t.sources === undefined || covers(t.sources, relative) : t.headers !== undefined && within(t.headers, relative)));
      if (taken) (code ? swift : headers).push(at);
    }
    module.files = new Set(swift.length > 0 ? swift : headers);
    return module.files;
  }

  /** The modules that take `file`: those of the nearest folder of a target in the nearest package. */
  function modulesAt(file: string): Module[] {
    let found = owners.get(file);
    if (found !== undefined) return found;
    let home: Package | undefined;
    for (const dir of around(file)) {
      home = packageAt(dir);
      if (home !== undefined) break;
    }
    found = [];
    if (home !== undefined) {
      for (const dir of around(file)) {
        const here = home.folders.get(dir);
        if (here !== undefined) found = here.filter((m) => filesIn(m).has(file));
        if (here !== undefined || dir === home.dir) break;
      }
    }
    owners.set(file, found);
    return found;
  }

  function allPackages(): Package[] {
    if (repository !== undefined) return repository;
    repository = [];
    const stack = [''];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      const home = packageAt(dir);
      if (home !== undefined) repository.push(home);
      for (const entry of list(dir)) if (entry.kind === 'dir' && !entry.name.startsWith('.')) stack.push(joinRel(dir, entry.name));
    }
    return repository;
  }

  /** The packages `from` reaches through `.package(path:)`, to any depth, without itself. */
  function reachedFrom(from: Package): Package[] {
    if (from.reached !== undefined) return from.reached;
    const seen = new Set([from.dir]);
    const queue = [from];
    for (let i = 0; i < queue.length; i++) {
      for (const dir of queue[i]!.local) {
        if (seen.has(dir)) continue;
        seen.add(dir);
        const next = packageAt(dir);
        if (next !== undefined) queue.push(next);
      }
    }
    from.reached = queue.slice(1);
    return from.reached;
  }

  /** What `name` is among the targets of `among`, or undefined when none has it. */
  function lookUp(among: Package[], name: string): SwiftImport | undefined {
    if (among.some((p) => p.unknown.has(name))) return 'unfollowed';
    const found = among.flatMap((p) => p.named.get(name) ?? []);
    if (found.length === 1) return found[0];
    if (found.length > 1) return { ambiguous: found.sort((a, b) => order(a.folder, b.folder) || order(a.package, b.package)) };
    return among.some((p) => p.missing.has(name)) ? 'unfollowed' : undefined;
  }

  /** What `name` is for a file of a target of `home`. A name that only a package at a computed path could give is one another package of the repository has. */
  function namedFrom(home: Package, name: string): SwiftImport {
    const reached = reachedFrom(home);
    const found = lookUp([home], name) ?? lookUp(reached, name);
    if (found !== undefined) return found;
    return (home.computed || reached.some((p) => p.computed)) && lookUp(allPackages(), name) !== undefined ? 'unfollowed' : 'outside';
  }

  const answers = new Map<Package | undefined, Map<string, SwiftImport>>();

  return {
    moduleOf: (file) => {
      const found = modulesAt(file);
      return found.length === 1 ? found[0] : undefined;
    },
    filesOf: (module) => {
      const known = module as Module;
      known.sorted ??= [...filesIn(known)].sort();
      return known.sorted;
    },
    moduleNamed: (name, file) => {
      // Two targets of one folder are of one package.
      const home = modulesAt(file)[0]?.home;
      let kept = answers.get(home);
      if (kept === undefined) answers.set(home, (kept = new Map()));
      let answer = kept.get(name);
      if (answer === undefined) {
        answer = home === undefined ? (lookUp(allPackages(), name) ?? 'outside') : namedFrom(home, name);
        kept.set(name, answer);
      }
      return answer;
    },
  };
}
