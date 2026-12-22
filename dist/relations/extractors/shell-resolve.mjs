import path from 'node:path';
export function resolveShellPath(specifier, fromFile, callForm, files) {
    const found = search(specifier, fromFile, callForm, files);
    return typeof found === 'object' && 'file' in found ? found.file : undefined;
}
/** Why a path bound no file, asked only after {@link resolveShellPath} answered undefined for the same arguments. `{ split }` holds the files, sorted, that the path fits. */
export function explainShellMiss(specifier, fromFile, callForm, files) {
    const found = search(specifier, fromFile, callForm, files);
    return typeof found === 'object' && 'file' in found ? 'unfollowed' : found;
}
function search(specifier, fromFile, callForm, files) {
    if (callForm === undefined)
        return 'unfollowed';
    if (specifier.startsWith('/') || specifier.startsWith('~'))
        return 'outside';
    const from = fromFile.replace(/\\/g, '/');
    const counts = (file) => !/(^|\/)(\.git|node_modules)\//.test(file) && files.isExcluded?.(file) !== true;
    const beside = path.posix.join(path.posix.dirname(from), specifier);
    if (callForm === 'script-file' || callForm === 'script-root') {
        const target = callForm === 'script-file' ? beside : path.posix.normalize(specifier);
        if (climbsOut(target))
            return 'outside';
        return specifier !== '' && files.isFile(target) && counts(target) ? { file: target } : 'unfollowed';
    }
    if (callForm !== 'script-process' && callForm !== 'script-part')
        return 'unfollowed';
    const written = path.posix.normalize(specifier);
    const tail = written.replace(/^(\.\.\/)+/, '');
    const name = tail.slice(tail.lastIndexOf('/') + 1);
    if (name === '' || name === '.' || name === '..')
        return 'unfollowed';
    const only = (file) => (file === from ? 'unfollowed' : { file });
    if (tail !== name) {
        const fits = files.filesNamed(name).filter((file) => counts(file) && (file === tail || file.endsWith(`/${tail}`)));
        if (fits.length === 1)
            return only(fits[0]);
        return fits.length > 1 ? { split: [...fits].sort() } : 'unfollowed';
    }
    if (callForm !== 'script-process')
        return 'unfollowed';
    const named = files.filesNamed(name).filter(counts);
    // Step 4 holds only while the project has one file of the name: with more, the two places are not asked.
    const places = named.length > 1 ? [] : [...new Set([beside, written])].filter((place) => named.includes(place));
    if (places.length === 1)
        return only(places[0]);
    if (named.length > 1)
        return { split: [...named].sort() };
    return 'unfollowed';
}
function climbsOut(normalised) {
    return normalised === '..' || normalised.startsWith('../');
}
