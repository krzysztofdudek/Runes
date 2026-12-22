import path from 'node:path';
const UNFOLLOWED = { miss: 'unfollowed' };
const OUTSIDE = { miss: 'outside' };
/** The name of the file in an address: without its query and fragment, its percent-encoding read. undefined: the encoding is no text, or hides a separator of folders. */
function fileName(address) {
    const written = address.split(/[?#]/, 1)[0];
    let hidden = false;
    try {
        const name = written.replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
            const read = decodeURIComponent(run);
            hidden ||= /[/\\\0]/.test(read);
            return read;
        });
        return hidden ? undefined : name;
    }
    catch {
        return undefined;
    }
}
/** The file a stylesheet address names (`style-import`, `style-from`). */
export function resolveCssPath(use, deps) {
    const address = use.specifier;
    if (address.startsWith('//'))
        return OUTSIDE;
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(address);
    if (scheme !== null) {
        // `npm:` names a package, and packages are not looked for yet.
        if (scheme[1].toLowerCase() === 'npm')
            return UNFOLLOWED;
        return /^\.{1,2}\//.test(address.slice(scheme[0].length)) ? UNFOLLOWED : OUTSIDE;
    }
    // `#`, `/` and `~` are read by the settings of a build tool, which are not asked yet. A browser and webpack take off a space around the address, postcss-import and esbuild do not.
    if (/^[#/~\s]|\s$/.test(address))
        return UNFOLLOWED;
    const name = fileName(address);
    if (name === undefined || name === '' || name.includes('*') || !deps.project.readFromOwnFolder(use))
        return UNFOLLOWED;
    const joined = path.posix.join(path.posix.dirname(use.fromFile), name);
    if (joined === '..' || joined.startsWith('../'))
        return OUTSIDE;
    // A name that ends as a folder names no file beside the sheet.
    if (!/(?:^|\/)(?:\.{0,2})$/.test(name)) {
        for (const file of [joined, `${joined}.css`])
            if (deps.files.isFile(file))
                return { file };
    }
    const bare = !/^\.{1,2}(?:\/|$)/.test(address);
    if (!bare || deps.project.settingsFor(use.fromFile).postcssPaths)
        return UNFOLLOWED;
    return !name.includes('/') && name.endsWith('.css') ? UNFOLLOWED : OUTSIDE;
}
