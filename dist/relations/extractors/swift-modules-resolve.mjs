/**
 * The module of a Swift file, the files of a module and the module an `import` names, from the manifests of the repository, as docs/languages/swift.md says under "Modules". A module is the folder of a target. Each manifest is read once, each folder is listed once, and only when a question needs it.
 *
 * Where nothing says which module a file is in, or two targets take one file, there is no module: a wrong one is worse than an unknown one.
 */
import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { CONFIG_UNREADABLE } from '../diagnostics.mjs';
import { parseSwiftManifest } from './swift-manifest.mjs';
const MANIFEST = 'Package.swift';
const OWN_MANIFESTS = /^Package(?:@.*)?\.swift$/;
/** Whether `file` is the manifest of a package, for every compiler or for one. */
export const isSwiftManifest = (file) => OWN_MANIFESTS.test(file.slice(file.lastIndexOf('/') + 1));
const BUNDLE = /\.(?:docc|xcassets|xcodeproj|xcworkspace|playground)$/;
/** The endings the Package Manager counts as headers: `FileRuleDescription.header` in its TargetSourcesBuilder.swift. */
const HEADER = /\.(?:h|hh|hpp|h\+\+|hp|hxx|H|ipp|def)$/;
const SOURCES = ['Sources', 'Source', 'src', 'srcs'];
/** The folders a target without `path:` is looked for in, by the group its kind shares them with. */
const PLACES = { source: SOURCES, test: ['Tests', ...SOURCES], plugin: ['Plugins'] };
const groupOf = (kind) => (kind === 'testTarget' ? 'test' : kind === 'plugin' ? 'plugin' : 'source');
/** `relative` read from the folder `base`, or undefined when it starts at the root of the disk or leaves the repository. */
function inside(base, relative) {
    if (relative.startsWith('/'))
        return undefined;
    const joined = path.posix.normalize(joinRel(base, relative) || '.').replace(/\/$/, '');
    return joined === '.' ? '' : joined === '..' || joined.startsWith('../') ? undefined : joined;
}
const within = (folder, p) => folder === '' || p === folder || p.startsWith(`${folder}/`);
/** Whether `paths` holds `p` or a folder around it. */
function covers(paths, p) {
    for (let at = p;; at = parent(at)) {
        if (paths.has(at))
            return true;
        if (at === '')
            return false;
    }
}
const parent = (p) => p.slice(0, Math.max(p.lastIndexOf('/'), 0));
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The folders around `p`, the nearest first, `''` last. */
function* around(p) {
    for (let dir = p; dir !== '';) {
        dir = parent(dir);
        yield dir;
    }
}
export function makeSwiftModules(files, report) {
    const packages = new Map();
    const owners = new Map();
    let repository;
    const listings = new Map();
    const list = (dir) => {
        if (!listings.has(dir))
            listings.set(dir, files.list(dir));
        return listings.get(dir) ?? [];
    };
    const packageAt = (dir) => {
        let known = packages.get(dir);
        if (known === undefined) {
            const manifest = joinRel(dir, MANIFEST);
            const text = files.isFile(manifest) ? files.read(manifest) : undefined;
            known = text === undefined ? null : readPackage(dir, manifest, text);
            packages.set(dir, known);
        }
        return known ?? undefined;
    };
    function readPackage(dir, manifest, text) {
        const { targets: written, packages: localPaths, unreadable } = parseSwiftManifest(text);
        // `.target(name: "A")` may be a dependency kept in a variable, so it adds nothing to a call that says more of `A`.
        const full = new Set(written.filter((t) => !t.bare).map((t) => t.name));
        const targets = written.filter((t) => !t.bare || !full.has(t.name));
        const first = unreadable[0];
        if (first !== undefined)
            report?.(CONFIG_UNREADABLE, manifest, `${manifest} (line ${first.line}): ${first.what}; what it writes plainly still counts`, first);
        const found = { dir, folders: new Map(), named: new Map(), unknown: new Set(), missing: new Set(), local: [], computed: false, contents: new Map() };
        for (const p of localPaths) {
            if (p.path === null) {
                found.computed = true;
                continue;
            }
            const at = inside(dir, p.path);
            if (at !== undefined && at !== dir)
                found.local.push(at);
        }
        // How many targets look in one place: the branches of an `#if` declare one name twice, and a target without a plain name is one more.
        const sharing = { source: new Set(), test: new Set(), plugin: new Set() };
        targets.forEach((t, i) => sharing[groupOf(t.kind)].add(t.name ?? i));
        for (const target of targets) {
            const folder = folderOf(dir, target, sharing[groupOf(target.kind)].size === 1);
            const importable = target.kind !== 'plugin';
            if (folder !== undefined && !found.folders.has(folder))
                found.folders.set(folder, []);
            if (!target.known) {
                if (importable && target.module !== undefined)
                    found.unknown.add(target.module);
                continue;
            }
            const name = target.module;
            if (folder === undefined) {
                if (importable)
                    found.missing.add(name);
                continue;
            }
            const here = found.folders.get(folder);
            let module = here.find((m) => m.name === name);
            if (module === undefined) {
                module = { name, folder, package: dir, home: found, importable, takes: [], system: false };
                here.push(module);
                if (importable) {
                    const same = found.named.get(name);
                    if (same === undefined)
                        found.named.set(name, [module]);
                    else
                        same.push(module);
                }
            }
            if (target.kind === 'systemLibrary')
                module.system = true;
            const relative = (p) => inside('', p) ?? p;
            module.takes.push({
                exclude: new Set(target.exclude.map(relative)),
                sources: target.sources && new Set(target.sources.map(relative)),
                headers: target.publicHeadersPath === null ? undefined : relative(target.publicHeadersPath ?? 'include'),
            });
        }
        return found;
    }
    function folderOf(dir, target, alone) {
        if (target.path === null)
            return undefined;
        if (target.path !== undefined) {
            const at = inside(dir, target.path);
            return at !== undefined && within(dir, at) ? at : undefined;
        }
        if (target.name === undefined)
            return undefined;
        const place = PLACES[groupOf(target.kind)].map((p) => joinRel(dir, p)).find((p) => files.isDirectory(p));
        if (place === undefined)
            return undefined;
        const own = inside(place, target.name);
        if (own !== undefined && own !== place && within(place, own) && files.isDirectory(own))
            return own;
        // The design gives the whole folder to one target alone; it names no place of its own for a system library, so none is guessed.
        return alone && target.known && target.kind !== 'systemLibrary' ? place : undefined;
    }
    /** The `.swift` files and the headers under `folder`, a folder of a target of `home`, but those of other targets and packages. */
    function contentsOf(home, folder) {
        let found = home.contents.get(folder);
        if (found !== undefined)
            return found;
        found = [];
        home.contents.set(folder, found);
        // A folder below another package is not this target's.
        for (let d = folder; d !== home.dir; d = parent(d))
            if (files.isFile(joinRel(d, MANIFEST)))
                return found;
        const stack = [folder];
        while (stack.length > 0) {
            const dir = stack.pop();
            for (const { name, kind } of list(dir)) {
                if (name.startsWith('.'))
                    continue;
                const at = joinRel(dir, name);
                if (kind === 'dir') {
                    if (!BUNDLE.test(name) && !home.folders.has(at) && !files.isFile(joinRel(at, MANIFEST)))
                        stack.push(at);
                }
                else if (kind === 'file' && (name.endsWith('.swift') || HEADER.test(name)) && !(dir === home.dir && OWN_MANIFESTS.test(name)))
                    found.push(at);
            }
        }
        return found;
    }
    function filesIn(module) {
        if (module.files !== undefined)
            return module.files;
        const { folder, home } = module;
        const all = contentsOf(home, folder);
        if (module.system) {
            module.files = new Set(all.filter((at) => HEADER.test(at) && parent(at) === folder));
            return module.files;
        }
        const swift = [];
        const headers = [];
        for (const at of all) {
            const code = at.endsWith('.swift');
            const relative = folder === '' ? at : at.slice(folder.length + 1);
            // `sources:` names what is compiled, so the headers of a target count without it.
            const taken = module.takes.some((t) => !covers(t.exclude, relative)
                && (code ? t.sources === undefined || covers(t.sources, relative) : t.headers !== undefined && within(t.headers, relative)));
            if (taken)
                (code ? swift : headers).push(at);
        }
        module.files = new Set(swift.length > 0 ? swift : headers);
        return module.files;
    }
    /** The modules that take `file`: those of the nearest folder of a target in the nearest package. */
    function modulesAt(file) {
        let found = owners.get(file);
        if (found !== undefined)
            return found;
        let home;
        for (const dir of around(file)) {
            home = packageAt(dir);
            if (home !== undefined)
                break;
        }
        found = [];
        if (home !== undefined) {
            for (const dir of around(file)) {
                const here = home.folders.get(dir);
                if (here !== undefined)
                    found = here.filter((m) => filesIn(m).has(file));
                if (here !== undefined || dir === home.dir)
                    break;
            }
        }
        owners.set(file, found);
        return found;
    }
    function allPackages() {
        if (repository !== undefined)
            return repository;
        repository = [];
        const stack = [''];
        while (stack.length > 0) {
            const dir = stack.pop();
            const home = packageAt(dir);
            if (home !== undefined)
                repository.push(home);
            for (const entry of list(dir))
                if (entry.kind === 'dir' && !entry.name.startsWith('.'))
                    stack.push(joinRel(dir, entry.name));
        }
        return repository;
    }
    /** The packages `from` reaches through `.package(path:)`, to any depth, without itself. */
    function reachedFrom(from) {
        if (from.reached !== undefined)
            return from.reached;
        const seen = new Set([from.dir]);
        const queue = [from];
        for (let i = 0; i < queue.length; i++) {
            for (const dir of queue[i].local) {
                if (seen.has(dir))
                    continue;
                seen.add(dir);
                const next = packageAt(dir);
                if (next !== undefined)
                    queue.push(next);
            }
        }
        from.reached = queue.slice(1);
        return from.reached;
    }
    /** What `name` is among the targets of `among`, or undefined when none has it. */
    function lookUp(among, name) {
        if (among.some((p) => p.unknown.has(name)))
            return 'unfollowed';
        const found = among.flatMap((p) => p.named.get(name) ?? []);
        if (found.length === 1)
            return found[0];
        if (found.length > 1)
            return { ambiguous: found.sort((a, b) => order(a.folder, b.folder) || order(a.package, b.package)) };
        return among.some((p) => p.missing.has(name)) ? 'unfollowed' : undefined;
    }
    /** What `name` is for a file of a target of `home`. A name that only a package at a computed path could give is one another package of the repository has. */
    function namedFrom(home, name) {
        const reached = reachedFrom(home);
        const found = lookUp([home], name) ?? lookUp(reached, name);
        if (found !== undefined)
            return found;
        return (home.computed || reached.some((p) => p.computed)) && lookUp(allPackages(), name) !== undefined ? 'unfollowed' : 'outside';
    }
    const answers = new Map();
    return {
        moduleOf: (file) => {
            const found = modulesAt(file);
            return found.length === 1 ? found[0] : undefined;
        },
        filesOf: (module) => {
            const known = module;
            known.sorted ??= [...filesIn(known)].sort();
            return known.sorted;
        },
        moduleNamed: (name, file) => {
            // Two targets of one folder are of one package.
            const home = modulesAt(file)[0]?.home;
            let kept = answers.get(home);
            if (kept === undefined)
                answers.set(home, (kept = new Map()));
            let answer = kept.get(name);
            if (answer === undefined) {
                answer = home === undefined ? (lookUp(allPackages(), name) ?? 'outside') : namedFrom(home, name);
                kept.set(name, answer);
            }
            return answer;
        },
    };
}
