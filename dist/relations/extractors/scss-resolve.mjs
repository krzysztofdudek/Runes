import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { splitPackageSpecifier } from './typescript-resolve.mjs';
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** A name that is nothing but `.css` has no ending. */
const ENDING = /(?<=[^/])\.(?:scss|sass|css)$/;
const UNFOLLOWED = { miss: 'unfollowed' };
const OUTSIDE = { miss: 'outside' };
/** The path of an address as Sass reads it: a URL, so `\` is `/`, a query and a fragment end it, and `%61` is `a`. undefined: an escape that gives no character of a file name. */
function sassPath(specifier) {
    const bare = specifier.replace(/\\/g, '/').split(/[?#]/, 1)[0];
    if (/%(?:5c|00)/i.test(bare))
        return undefined;
    try {
        return bare.replace(/(?:%[0-9a-f]{2})+/gi, (run) => decodeURIComponent(run));
    }
    catch {
        return undefined;
    }
}
/** The names that stand for `place`, in groups: the first group that names a file decides. */
function groups(place, ending, importOnly) {
    const slash = place.lastIndexOf('/') + 1;
    const stem = place.slice(0, place.length - ending.length);
    const named = (mark, end) => [`${stem}${mark}${end}`, `${stem.slice(0, slash)}_${stem.slice(slash)}${mark}${end}`];
    const tier = (mark) => (ending === '' ? [[...named(mark, '.sass'), ...named(mark, '.scss')], named(mark, '.css')] : [named(mark, ending)]);
    return importOnly ? [...tier('.import'), ...tier('')] : tier('');
}
function first(files, candidates) {
    for (const group of candidates) {
        const found = group.filter((file) => files.isFile(file));
        if (found.length === 1)
            return { file: found[0] };
        if (found.length > 1)
            return { miss: { split: found.sort() } };
    }
    return undefined;
}
/**
 * The file Sass takes at one place of the repository, `''` the root. `folderOnly`: the address names a folder, as `..` and `a/` do; a file with no name but `_`, `a/_.scss`, comes before its index. `importOnly`: the load is an `@import`, which asks for the `.import` files first. undefined: nothing is there.
 */
export function lookupSass(files, place, folderOnly, importOnly) {
    const ending = ENDING.exec(place)?.[0] ?? '';
    // Sass sees the ending of `a.scss/` too, and then looks for no index.
    if (folderOnly && ending !== '')
        return undefined;
    const found = first(files, groups(folderOnly && place !== '' ? `${place}/` : place, ending, importOnly));
    if (found !== undefined || ending !== '')
        return found;
    return first(files, groups(joinRel(place, 'index'), '', importOnly));
}
/** Why an address that names no file beside the sheet is not followed. */
function missed(written, fromFile, deps) {
    const prefix = /^(?:pkg:|~(?!\/))/.exec(written)?.[0];
    const name = written.slice(prefix?.length ?? 0);
    const split = /^(?:[./]|~\/)/.test(name) ? undefined : splitPackageSpecifier(name);
    if (split !== undefined && deps.packages.packageNamed(split[0], fromFile) !== undefined)
        return UNFOLLOWED;
    if (prefix !== undefined)
        return OUTSIDE;
    return split !== undefined && deps.packages.declaresDependency?.(split[0], fromFile) === true ? OUTSIDE : UNFOLLOWED;
}
/** The file a Sass load names (`sass-use`, `sass-import`), by Sass's own order. */
export function resolveScssLoad(use, deps) {
    const { specifier, fromFile } = use;
    if (specifier.startsWith('sass:'))
        return OUTSIDE;
    if (/^pkg:/.test(specifier))
        return missed(specifier, fromFile, deps);
    if (SCHEME.test(specifier))
        return OUTSIDE;
    const written = sassPath(specifier);
    if (written === undefined || written === '' || written.startsWith('/'))
        return UNFOLLOWED;
    const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), written)).replace(/\/$/, '');
    if (joined === '..' || joined.startsWith('../'))
        return OUTSIDE;
    const folderOnly = /(?:^|\/)\.{0,2}$/.test(written);
    return lookupSass(deps.files, joined === '.' ? '' : joined, folderOnly, use.callForm === 'sass-import') ?? missed(written, fromFile, deps);
}
