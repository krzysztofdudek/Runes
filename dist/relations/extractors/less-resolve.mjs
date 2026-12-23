import path from 'node:path';
import { joinRel } from '../file-view.mjs';
import { agreed } from './css-less-shared.mjs';
/** The stylesheet endings a `package.json` field of a folder may name, as in CSS. */
const STYLESHEETS = ['.css', '.scss', '.sass', '.less', '.styl', '.pcss', '.postcss', '.sss'];
/** The fields that name the stylesheet of a folder, in order. */
const FIELDS = ['less', 'style', 'main'];
/** A name Less adds no ending to. */
const HAS_ENDING = /\.[a-z]+$/;
const UNFOLLOWED = { miss: 'unfollowed' };
const OUTSIDE = { miss: 'outside' };
const file = (deps, candidate) => (deps.files.isFile(candidate) ? { file: candidate } : undefined);
/** The stylesheet a folder gives through its `package.json`; `index`: webpack then takes the index of the folder. */
function folder(deps, dir, index) {
    if (!deps.files.isDirectory(dir))
        return undefined;
    const manifest = joinRel(dir, 'package.json');
    if (deps.files.isFile(manifest)) {
        let fields;
        try {
            fields = JSON.parse((deps.files.read(manifest) ?? '').replace(/^\uFEFF/, ''));
        }
        catch {
            return UNFOLLOWED;
        }
        for (const field of FIELDS) {
            const value = fields?.[field];
            if (typeof value !== 'string' || value === '')
                continue;
            const target = path.posix.join(dir, value);
            if (STYLESHEETS.some((ending) => value.endsWith(ending)))
                return file(deps, target) ?? UNFOLLOWED;
            const found = file(deps, `${target}.less`) ?? file(deps, `${target}.css`);
            if (found !== undefined)
                return found;
            // A `main` that names a script is a file the tools load as Less; which stylesheet that is, Runes cannot say.
            if (field !== 'main' || deps.files.isFile(target))
                return UNFOLLOWED;
        }
    }
    return index ? file(deps, joinRel(dir, 'index.less')) ?? file(deps, joinRel(dir, 'index.css')) : undefined;
}
/** The name Less gives the file, beside the sheet. */
const named = ({ named: name }, deps) => (name === undefined ? undefined : file(deps, name));
/** webpack's own look beside the sheet: the name, `.less`, `.css`, then the folder. A file without an ending that `.less` does not stand beside ends it. */
const webpackBeside = ({ place, exact, folderOnly }, deps) => {
    if (place === undefined)
        return undefined;
    if (!folderOnly) {
        const found = (exact ? file(deps, place) : undefined) ?? file(deps, `${place}.less`);
        if (found !== undefined)
            return found;
        if (!exact && deps.files.isFile(place))
            return 'stop';
        const css = file(deps, `${place}.css`);
        if (css !== undefined)
            return css;
    }
    return folder(deps, place, true);
};
const viteBeside = ({ place, folderOnly }, deps) => {
    if (place === undefined)
        return undefined;
    return (folderOnly ? undefined : file(deps, place) ?? file(deps, `${place}.less`) ?? file(deps, `${place}.css`)) ?? folder(deps, place, false);
};
/** Each tool's order. */
const STEPS = {
    less: [named],
    webpack: [named, webpackBeside],
    vite: [viteBeside],
};
/** The address joined to the folder of the file, or undefined when it leads nowhere beside it. */
function joined(address, fromFile) {
    if (address.startsWith('/') || address.startsWith('#'))
        return undefined;
    const at = path.posix.join(path.posix.dirname(fromFile), address);
    if (at === '..' || at.startsWith('../'))
        return undefined;
    return at === '.' ? '' : at.replace(/\/$/, '');
}
/** What a tool finds for an address already cut of its `?` and `#`. */
function look(tool, address, query, inline, fromFile, deps) {
    // Vite finds an address with `?` or `#` in `paths` alone, and only some of the time.
    if (tool === 'vite' && query)
        return undefined;
    const tilde = tool === 'webpack' ? address.lastIndexOf('~') : -1;
    const own = tilde === -1 ? address : address.slice(tilde + 1);
    // `~a` alone is a name webpack looks for as a package and as an alias, not beside the sheet.
    if (tilde !== -1 && !/^[./]/.test(own))
        return undefined;
    const exact = inline || HAS_ENDING.test(own);
    const reading = {
        place: joined(own, fromFile),
        named: joined(exact ? own : `${own}.less`, fromFile),
        exact,
        folderOnly: own.endsWith('/'),
    };
    for (const step of STEPS[tool]) {
        const found = step(reading, deps);
        if (found === 'stop')
            return undefined;
        if (found !== undefined)
            return found;
    }
    return undefined;
}
/** What is said of an address no tool finds. */
function nothing(address, fromFile, deps) {
    const tilde = address.lastIndexOf('~');
    const name = tilde === -1 ? address : address.slice(tilde + 1);
    if (name.startsWith('/'))
        return OUTSIDE;
    if (tilde !== -1 && !name.startsWith('.'))
        return deps.packageOf(name, fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE;
    if (tilde === -1 && !name.startsWith('.') && deps.packageOf(name, fromFile) === 'outside')
        return OUTSIDE;
    const at = path.posix.join(path.posix.dirname(fromFile), name);
    return at === '..' || at.startsWith('../') || /(?:^|\/)node_modules\//.test(at) ? OUTSIDE : UNFOLLOWED;
}
/** What comes before the search: what names no file of the repository, and the name Less looks for. */
function addressOf(specifier, fromFile, deps) {
    if (specifier.includes('::'))
        return { answer: UNFOLLOWED };
    if (/^npm:\/\//i.test(specifier))
        return { answer: deps.packageOf(specifier.slice(6), fromFile) === 'repository' ? UNFOLLOWED : OUTSIDE };
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(specifier))
        return { answer: OUTSIDE };
    if (specifier.includes('*'))
        return { answer: UNFOLLOWED };
    const read = specifier.replace(/\\/g, '/');
    // A `#` at the start or right behind `~` is part of the name, which only an alias leads anywhere.
    const cut = [...read.matchAll(/[?#]/g)].find((mark) => !(mark[0] === '#' && (mark.index === 0 || read[mark.index - 1] === '~')));
    return { address: cut === undefined ? read : read.slice(0, cut.index), query: cut !== undefined };
}
/** The file a Less import names (`less-import`, `less-inline`), as each of `tools` finds it. */
export function lessImportOf(use, tools, deps) {
    const before = addressOf(use.specifier, use.fromFile, deps);
    if ('answer' in before)
        return before.answer;
    const { address, query } = before;
    if (address === '')
        return UNFOLLOWED;
    const found = agreed(tools.map((tool) => look(tool, address, query, use.callForm === 'less-inline', use.fromFile, deps)));
    return found ?? nothing(address, use.fromFile, deps);
}
/** The file a Less import names (`less-import`, `less-inline`). */
export function resolveLessImport(use, deps) {
    return lessImportOf(use, ['less', 'webpack', 'vite'], deps);
}
