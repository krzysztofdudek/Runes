import { joinRel } from '../file-view.mjs';
import { joinUnder, matchSubpathKey, normalizeExports, splitPackageSpecifier } from './typescript-resolve.mjs';
const UNFOLLOWED = { miss: 'unfollowed' };
const NOTHING = { miss: 'nothing' };
/** One answer from two readings of the same address: a file both or only one of them finds, or a `split`. */
export function bothFound(a, b) {
    const files = new Set();
    for (const found of [a, b]) {
        if ('file' in found)
            files.add(found.file);
        else if (found.miss === 'unfollowed')
            return UNFOLLOWED;
        else if (found.miss !== 'nothing')
            for (const file of found.miss.split)
                files.add(file);
    }
    if (files.size > 1)
        return { miss: { split: [...files].sort() } };
    for (const file of files)
        return { file };
    return NOTHING;
}
/** The target a value of `exports` or `imports` names: the first string that the conditions reach, in the order of the file. A `null` reached ends it. */
export function pickStyleTarget(value, conditions) {
    const open = [value];
    while (open.length > 0) {
        const next = open.pop();
        if (typeof next === 'string')
            return next;
        if (next === null)
            return undefined;
        if (typeof next !== 'object')
            continue;
        const branches = Array.isArray(next) ? next : Object.entries(next).flatMap(([key, branch]) => (conditions.includes(key) ? [branch] : []));
        for (let i = branches.length - 1; i >= 0; i--)
            open.push(branches[i]);
    }
    return undefined;
}
/** `rel` under the folder of a package, or undefined when it leaves that folder. */
function inPackage(dir, rel) {
    const joined = joinUnder(dir, rel);
    return joined === undefined || (dir !== '' && joined !== dir && !joined.startsWith(`${dir}/`)) ? undefined : joined;
}
/** The file a target of `exports` or `imports` names in the folder of the package. */
export function targetFile(target, dir, ask, files) {
    if (!target.startsWith('./') || target.split('/').includes('..'))
        return NOTHING;
    const sheet = ask.endings.some((ending) => target.endsWith(ending));
    if (!sheet && ask.adds === undefined)
        return NOTHING;
    const file = inPackage(dir, sheet ? target : target + ask.adds);
    if (file !== undefined && files.isFile(file))
        return { file };
    return sheet ? UNFOLLOWED : NOTHING;
}
/** What a key of `exports` or `imports` gives, each target it names read by `read`. */
export function matchedTarget(match, ask, read) {
    const under = (conditions) => {
        const target = pickStyleTarget(match.value, conditions);
        return target === undefined ? NOTHING : read(match.captured === undefined ? target : target.split('*').join(match.captured));
    };
    const found = under(ask.conditions);
    if (ask.disputedConditions === undefined)
        return found;
    const other = under([...ask.conditions, ...ask.disputedConditions]);
    if ('file' in found || typeof found.miss !== 'string')
        return bothFound(found, other);
    // What only some tools find.
    return 'file' in other ? UNFOLLOWED : found;
}
function exported(exports, dir, subpath, ask, files) {
    const map = normalizeExports(exports);
    let missed = NOTHING;
    for (const group of ask.spellings(subpath)) {
        let found = NOTHING;
        for (const key of group) {
            const match = matchSubpathKey(map, key);
            if (match === undefined)
                continue;
            const one = matchedTarget(match, ask, (target) => targetFile(target, dir, ask, files));
            // Of the spellings of one path, those that name no file say nothing about the others.
            if ('miss' in one && one.miss === 'unfollowed')
                missed = UNFOLLOWED;
            else
                found = bothFound(found, one);
        }
        if ('file' in found || found.miss !== 'nothing')
            return found;
    }
    return missed;
}
/** The stylesheet the first of `fields` that names one gives, or else the index of the folder. */
function byFields(manifest, dir, fields, ask, files) {
    const there = (rel) => {
        const file = inPackage(dir, rel);
        return file !== undefined && files.isFile(file) ? { file } : undefined;
    };
    const index = () => (ask.index === undefined ? undefined : ask.lookup(joinRel(dir, ask.index))) ?? NOTHING;
    for (const field of fields) {
        const value = manifest[field];
        if (typeof value !== 'string' || value === '')
            continue;
        // A field that names a file which is not there, as build output, is what a tool takes once it is built: no later field stands in for it.
        if (ask.endings.some((ending) => value.endsWith(ending)))
            return there(value) ?? UNFOLLOWED;
        if (ask.adds === undefined)
            continue;
        const found = there(value + ask.adds) ?? (ask.index === undefined ? undefined : there(joinRel(value, ask.index)));
        if (field !== 'main')
            return found ?? UNFOLLOWED;
        // `main` may name a script. Where it names a stylesheet without its ending, some tools pass it over and take the index.
        if (found !== undefined)
            return bothFound(found, index());
    }
    return index();
}
function disputed(found, manifest, dir, ask, files) {
    const value = ask.disputedField === undefined ? undefined : manifest[ask.disputedField];
    if (typeof value !== 'string')
        return found;
    if ('miss' in found && typeof found.miss === 'string')
        return UNFOLLOWED;
    const file = inPackage(dir, value);
    return bothFound(found, file !== undefined && files.isFile(file) ? { file } : UNFOLLOWED);
}
/** The stylesheet of a folder with a `package.json` that an address names by its path. `orders`: the fields each group of tools reads, in its order. The few tools that read `exports` here do it only where no field names anything. */
export function stylesheetOfFolder(manifest, dir, orders, ask, files) {
    let found = orders.map((fields) => byFields(manifest, dir, fields, ask, files)).reduce(bothFound);
    if (manifest.exports !== undefined && manifest.exports !== null && !ask.fields.some((field) => typeof manifest[field] === 'string'))
        found = bothFound(found, exported(manifest.exports, dir, '.', ask, files));
    return disputed(found, manifest, dir, ask, files);
}
/** The stylesheet a package of the repository gives for a specifier with no `~` or `pkg:` before it. undefined: the name is no package of the repository. */
export function resolveStylePackage(specifier, fromFile, ask, files, packages) {
    const split = splitPackageSpecifier(specifier);
    if (split === undefined)
        return undefined;
    const [name, subpath] = split;
    const pkg = packages.packageNamed(name, fromFile);
    if (pkg === undefined)
        return undefined;
    // Two packages of the repository share the name.
    if (pkg === 'ambiguous')
        return UNFOLLOWED;
    const { dir } = pkg;
    const manifest = pkg.manifest;
    if (manifest.exports !== undefined && manifest.exports !== null)
        return exported(manifest.exports, dir, subpath, ask, files);
    if (subpath === '.')
        return disputed(byFields(manifest, dir, ask.fields, ask, files), manifest, dir, ask, files);
    const place = inPackage(dir, subpath);
    return (place === undefined ? undefined : ask.lookup(place)) ?? NOTHING;
}
