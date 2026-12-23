import path from 'node:path';
export const shellValue = (base, text = '', up = 0) => ({ base, text, up });
export const UNKNOWN = shellValue('unknown');
export const NOTHING = shellValue('nothing');
export const EMPTY = shellValue('text');
export const SCRIPT_FOLDER = shellValue('script');
const isFolder = (v) => v.base === 'home' || v.base === 'start' || v.base === 'script' || v.base === 'root';
/** The longest path a machine takes (PATH_MAX of Linux). A longer value is no path, and a script can double one with every line. */
const LONGEST = 4096;
/** The text without the `char` that ends it, down to `keep` characters. A regular expression anchored at the end reads a long run of `char` in the middle once from each of its places. */
export function trimEnd(text, char, keep = 0) {
    let end = text.length;
    while (end > keep && text[end - 1] === char)
        end--;
    return text.slice(0, end);
}
/** One value glued behind another. */
export function glue(a, b) {
    if (a.base === 'nothing' || b.base === 'nothing')
        return NOTHING;
    if (a.base === 'text' && a.text === '')
        return b;
    if (b.base !== 'text')
        return NOTHING;
    if (b.text === '')
        return a;
    if (a.text.length + b.text.length > LONGEST)
        return NOTHING;
    if (a.base === 'file' || (isFolder(a) && a.text === '' && !b.text.startsWith('/')))
        return NOTHING;
    return shellValue(a.base, a.text + b.text, a.up);
}
/** A folder written without `..`: the levels above its base and the path below. */
function tidy(v) {
    if (v.base === 'text') {
        const text = path.posix.normalize(v.text || '.');
        return shellValue('text', text.length > 1 ? text.replace(/\/$/, '') : text);
    }
    if (!isFolder(v))
        return v;
    const parts = path.posix.normalize(`./${'../'.repeat(v.up)}${v.text.replace(/^\/+/, '')}`).split('/').filter((p) => p !== '' && p !== '.');
    let up = 0;
    while (parts[up] === '..')
        up++;
    const below = parts.slice(up).join('/');
    return shellValue(v.base, below === '' ? '' : `/${below}`, up);
}
/** `rel` read from the folder. */
function inFolder(folder, rel) {
    if (folder.base === 'nothing' || folder.base === 'file')
        return NOTHING;
    if (folder.text.length + rel.length > LONGEST)
        return NOTHING;
    if (folder.base === 'text')
        return shellValue('text', folder.text === '' || folder.text === '.' ? rel : `${folder.text}/${rel}`);
    return shellValue(folder.base, `${folder.text}/${rel}`, folder.up);
}
/** The value as the shell reads it in `folder`: a relative text goes under it. */
export function readFrom(folder, value) {
    return value.base === 'text' && !value.text.startsWith('/') && value.text !== '' ? inFolder(folder, value.text) : value;
}
/** The folder a `cd` to `value` leads to. */
export function folderAfter(folder, value) {
    if (value.base === 'text' && value.text === '')
        return folder;
    if (value.base === 'file')
        return NOTHING;
    const to = readFrom(folder, value);
    return to.base === 'unknown' || to.base === 'nothing' ? to : tidy(to);
}
/** What `realpath`, `readlink -f` and `pwd` print. Symbolic links are not followed. */
export function absolute(folder, value) {
    const at = value.base === 'text' && value.text === '' ? NOTHING : readFrom(folder, value);
    return at.base === 'unknown' || at.base === 'nothing' ? at : tidy(at);
}
/** What `dirname` prints: the text without its last part. */
export function dirnameOf(v) {
    if (v.base === 'nothing')
        return v;
    if (v.base === 'file')
        return SCRIPT_FOLDER;
    if (v.base === 'text')
        return shellValue('text', path.posix.dirname(v.text));
    const text = trimEnd(v.text, '/', 1);
    if (text === '' || text === '/')
        return isFolder(v) ? shellValue(v.base, '', v.up + 1) : v;
    const cut = text.lastIndexOf('/');
    return shellValue(v.base, cut < 0 ? '' : text.slice(0, cut), v.up);
}
/** `${x%/}`. */
export function withoutEndSlash(v) {
    return v.text.endsWith('/') ? shellValue(v.base, v.text.slice(0, -1), v.up) : v;
}
/** A path as `path.posix.normalize` writes it, keeping the slash that says it is a folder. */
function normal(text) {
    const out = path.posix.normalize(text === '' ? '.' : text);
    return /\/\.?$/.test(text) && !out.endsWith('/') ? `${out}/` : out;
}
/** A name that begins with `~` and is not the home folder. */
const literal = (specifier) => (specifier.startsWith('~') ? `./${specifier}` : specifier);
/**
 * The path a word names when the shell stands in `folder`, and where it starts. `written` is the word as the script has it, which is the specifier when nothing can be said.
 */
export function pathFrom(folder, value, written) {
    const nothing = { specifier: written, callForm: 'computed' };
    if (value.base === 'text' && value.text === '')
        return nothing;
    const v = readFrom(folder, value);
    switch (v.base) {
        case 'nothing':
            return nothing;
        case 'file':
            return { specifier: v.text, callForm: 'script-file' };
        case 'unknown': {
            const slash = v.text.indexOf('/');
            const left = slash < 0 ? '' : normal(v.text.slice(slash + 1)).replace(/^(\.\.\/)+/, '');
            const name = left.slice(left.lastIndexOf('/') + 1);
            return !left.includes('/') || name === '.' || name === '..' ? nothing : { specifier: literal(left), callForm: 'script-part' };
        }
        case 'text':
            return { specifier: v.text.startsWith('/') ? normal(v.text) : literal(normal(v.text)), callForm: 'script-process' };
        case 'home': {
            const rest = `${'/..'.repeat(v.up)}${v.text}`;
            return { specifier: `~${rest.startsWith('/') ? normal(rest) : rest}`.replace(/\/\.$/, ''), callForm: 'script-process' };
        }
        default: {
            const specifier = literal(normal(`${'../'.repeat(v.up)}${v.text.replace(/^\/+/, '')}`));
            return { specifier, callForm: v.base === 'script' ? 'script-file' : v.base === 'root' ? 'script-root' : 'script-process' };
        }
    }
}
/** An unquoted expansion is split into words and matched against files, so its result is a path only when it holds nothing of that. */
const SPLITS = /[\s*?[]/;
const NAME = /^(?:[A-Za-z_]\w*|\d|[@*#?$!-])/;
const BRACES = /^\{[^{}]*(?:,|\.\.)[^{}]*\}/;
/** The place of the `}` or `)` that closes the one at `from`, quotes and backslashes passed over. */
function closing(raw, from, open, close) {
    let depth = 0;
    for (let i = from; i < raw.length; i++) {
        const c = raw[i];
        if (c === '\\')
            i++;
        else if (c === "'")
            i = Math.max(i, raw.indexOf("'", i + 1));
        else if (c === open)
            depth++;
        else if (c === close && --depth === 0)
            return i;
    }
    return -1;
}
/** The value of `${ … }`, from what stands between the braces. */
function braced(inner, context) {
    const name = NAME.exec(inner)?.[0];
    if (name === undefined || (name.length === 1 && '#!'.includes(name) && inner.length > 1))
        return UNKNOWN;
    let rest = inner.slice(name.length);
    if (rest.startsWith('[')) {
        const end = rest.indexOf(']');
        if (name !== 'BASH_SOURCE' || rest.slice(1, end) !== '0')
            return UNKNOWN;
        rest = rest.slice(end + 1);
    }
    const value = context.variable(name);
    if (rest === '')
        return value;
    const script = name === '0' || name === 'BASH_SOURCE';
    if (rest === '%/*' && script)
        return dirnameOf(value);
    if (rest === '%/')
        return withoutEndSlash(value);
    if (rest.startsWith(':?'))
        return value;
    if (rest === ':-$0' && name === 'BASH_SOURCE')
        return context.variable('0');
    if (context.zsh && name === '0' && (rest === ':h' || rest === ':a:h' || rest === ':A:h'))
        return dirnameOf(value);
    return value.base === 'nothing' ? NOTHING : UNKNOWN;
}
/** The expansion that begins with the `$` or backquote at `at`, and the place behind it. */
function expansion(raw, at, context) {
    const substitution = context.substitution(at);
    if (substitution !== undefined)
        return substitution;
    const stop = { value: NOTHING, end: raw.length };
    if (raw[at] === '`')
        return stop;
    const next = raw[at + 1];
    if (next === '(' || next === '[') {
        const end = closing(raw, at + 1, next, next === '(' ? ')' : ']');
        return end < 0 || (next === '(' && raw[at + 2] !== '(') ? stop : { value: UNKNOWN, end: end + 1 };
    }
    if (next === '{') {
        const end = closing(raw, at + 1, '{', '}');
        return end < 0 ? stop : { value: braced(raw.slice(at + 2, end), context), end: end + 1 };
    }
    const name = NAME.exec(raw.slice(at + 1, at + 256))?.[0];
    // zsh reads `$D:h`, `$D[1]`, `$=D` and the like without braces, also in double quotes.
    if (context.zsh && (name === undefined ? /^[+=~^]/ : /^(?:\[|:[A-Za-z&])/).test(raw.slice(at + 1 + (name?.length ?? 0), at + 260)))
        return { value: NOTHING, end: at + 1 + (name?.length ?? 1) };
    return name === undefined ? { value: shellValue('text', '$'), end: at + 1 } : { value: context.variable(name), end: at + 1 + name.length };
}
/**
 * The value of one word as bash reads it: quotes and backslashes taken off, pieces glued together. `assigned` says the word is the value of an assignment, where nothing is split or matched against files.
 */
export function wordValue(raw, context, assigned = false) {
    let value = EMPTY;
    let text = '';
    const flush = () => {
        if (text !== '')
            value = glue(value, shellValue('text', text));
        text = '';
    };
    const add = (part) => {
        flush();
        value = glue(value, part);
    };
    let i = 0;
    if (raw.startsWith('~')) {
        const prefix = /^~[^/"'\\$`]*(?=\/|$)/.exec(raw)?.[0];
        if (prefix !== undefined) {
            if (prefix === '~+' || prefix === '~-')
                return NOTHING;
            value = prefix === '~' ? context.home : shellValue('home', prefix.slice(1));
            i = prefix.length;
        }
    }
    let quoted = false;
    while (i < raw.length) {
        const c = raw[i];
        const next = raw[i + 1];
        if (c === '\\') {
            const cr = next === '\r' && raw[i + 2] === '\n';
            if (next === '\n' || cr)
                i += cr ? 3 : 2;
            else if (quoted && !'$`"\\'.includes(next ?? '')) {
                text += c;
                i++;
            }
            else {
                text += next ?? '';
                i += 2;
            }
        }
        else if (c === '"') {
            quoted = !quoted;
            i++;
        }
        else if (c === '$' && !quoted && next === "'") {
            let end = i + 2;
            while (end < raw.length && raw[end] !== "'")
                end += raw[end] === '\\' ? 2 : 1;
            const body = raw.slice(i + 2, end);
            if (body.includes('\\'))
                return NOTHING;
            text += body;
            i = end + 1;
        }
        else if (c === '$' && !quoted && next === '"') {
            return NOTHING;
        }
        else if (c === '$' || c === '`') {
            const part = expansion(raw, i, context);
            if (!quoted && !assigned && SPLITS.test(part.value.text))
                return NOTHING;
            add(part.value);
            i = part.end;
        }
        else if (quoted) {
            text += c;
            i++;
        }
        else if (c === "'") {
            const end = raw.indexOf("'", i + 1);
            text += raw.slice(i + 1, end < 0 ? raw.length : end);
            i = end < 0 ? raw.length : end + 1;
        }
        else if (!assigned && ('*?[('.includes(c) || (c === '{' && BRACES.test(raw.slice(i, i + 256))) || ((c === '<' || c === '>') && next === '('))) {
            return NOTHING;
        }
        else {
            text += c;
            i++;
        }
    }
    flush();
    return value;
}
