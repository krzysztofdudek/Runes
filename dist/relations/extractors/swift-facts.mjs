/**
 * What one Swift file states, as the text of one key: `declarations()` writes `file\t<record>` and the resolver reads it back (docs/architecture.md, "Swift"). The one place that knows the text.
 *
 * A written name (`SwiftWritten`) is what a file writes where it names a type: the segments joined by `.`, after `<module>::` where the file writes a module selector. A key is where a declaration stands: segments joined by `+`, the outermost first. A segment is a type's name, `extension <written name>`, the same with what `Self` must be in that extension (`extension P where Q R`), or `local <line>` for what is declared in a function (`Card+local 12+Row`). A name is written without backticks and may hold any character Swift allows in one, so `+`, `.`, `:` and the space are written after a backslash, which no Swift name can hold.
 */
const escapeName = (name) => name.replace(/[+.: ]/g, '\\$&');
const unescapeName = (text) => text.replace(/\\(.)/gsu, '$1');
/** `text` cut at each `separator` no backslash stands before, the backslashes kept. */
function cut(text, separator) {
    const out = [];
    let from = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '\\')
            i++;
        else if (text.startsWith(separator, i)) {
            out.push(text.slice(from, i));
            i += separator.length - 1;
            from = i + 1;
        }
    }
    out.push(text.slice(from));
    return out;
}
export function swiftWritten(names, module) {
    const dotted = names.map(escapeName).join('.');
    return module === undefined ? dotted : `${escapeName(module)}::${dotted}`;
}
export function swiftWrittenParts(written) {
    const parts = cut(written, '::');
    const names = cut(parts[parts.length - 1], '.').map(unescapeName);
    return parts.length === 1 ? { names } : { module: unescapeName(parts[0]), names };
}
export const swiftExtensionSegment = ({ name, selfTypes }) => (selfTypes.length === 0 ? { extension: name } : { extension: name, selfTypes });
const extensionText = ({ extension, selfTypes = [] }) => ['extension', extension, ...(selfTypes.length === 0 ? [] : ['where', ...selfTypes])].join(' ');
export function swiftKey(segments) {
    return segments.map((s) => (typeof s === 'string' ? escapeName(s) : 'local' in s ? `local ${s.local}` : extensionText(s))).join('+');
}
export function swiftKeySegments(key) {
    return cut(key, '+').map((s) => {
        if (s.startsWith('extension ')) {
            const [, name, , ...selfTypes] = cut(s, ' ');
            return swiftExtensionSegment({ name: name, selfTypes });
        }
        if (s.startsWith('local '))
            return { local: Number(s.slice('local '.length)) };
        return unescapeName(s);
    });
}
const VERSION = 1;
const KINDS = 'sceaptymfv';
const KIND_NAMES = ['struct', 'class', 'enum', 'actor', 'protocol', 'typealias', 'associatedtype', 'macro', 'func', 'value'];
const ACCESS = 'ikup';
const ACCESS_NAMES = ['internal', 'package', 'public', 'private'];
const MEMBER_KINDS = ['value', 'func', 'case'];
/** One letter for the kind, the access and `static` of a member: `a` to `l`, and `m` to `x` for a `static` one. */
const MEMBER_CODES = 'abcdefghijklmnopqrstuvwx';
const IMPORT_KINDS = ['struct', 'class', 'enum', 'protocol', 'typealias', 'func', 'let', 'var'];
/** `tuple` without its empty tail; an empty list in the middle is written `0`. */
function packed(tuple) {
    const out = tuple.map((v) => (Array.isArray(v) && v.length === 0 ? 0 : v));
    while (out.length > 0 && out[out.length - 1] === 0)
        out.pop();
    return out;
}
const encodeMember = (m) => MEMBER_CODES[(m.static ? 12 : 0) + MEMBER_KINDS.indexOf(m.kind) * 4 + ACCESS_NAMES.indexOf(m.access)] + m.name;
export function encodeSwiftFacts(facts) {
    return JSON.stringify(packed([
        VERSION,
        facts.damaged ? 1 : 0,
        facts.unseen,
        facts.imports.map((i) => packed([i.path, i.kind ?? 0, i.attributes])),
        facts.declarations.map((d) => packed([d.key, KINDS[KIND_NAMES.indexOf(d.kind)] + ACCESS[ACCESS_NAMES.indexOf(d.access)], d.members.map(encodeMember), d.supers, d.params, d.alias, d.unseen])),
        facts.extensions.map((e) => packed([e.name, e.members.map(encodeMember), e.supers, e.unseen, e.selfTypes])),
    ]));
}
class Unreadable extends Error {
}
function fail() {
    throw new Unreadable();
}
const text = (value) => (typeof value === 'string' && value !== '' ? value : fail());
const list = (value) => (value === undefined || value === 0 ? [] : Array.isArray(value) ? value : fail());
const texts = (value) => list(value).map(text);
const noName = (name) => name === '' || name.includes('\\');
const written = (value) => {
    const read = text(value);
    const { module, names } = swiftWrittenParts(read);
    return ![module ?? 'M', ...names].some(noName) && swiftWritten(names, module) === read ? read : fail();
};
const allWritten = (value) => list(value).map(written);
/** The key of a declaration: it ends in a name, and only its first segment is an extension. */
const declared = (value) => {
    const read = text(value);
    const segments = swiftKeySegments(read);
    for (const [at, s] of segments.entries())
        if (typeof s !== 'string' && 'extension' in s && (at > 0 || ![s.extension, ...(s.selfTypes ?? [])].every(written)))
            fail();
    return typeof segments[segments.length - 1] === 'string' && !segments.some((s) => typeof s === 'string' && noName(s)) && swiftKey(segments) === read ? read : fail();
};
const tuple = (value, most) => (Array.isArray(value) && value.length >= 1 && value.length <= most ? value : fail());
function member(value) {
    const both = text(value);
    const code = MEMBER_CODES.indexOf(both[0]);
    if (code === -1 || both.length === 1)
        fail();
    return { name: both.slice(1), kind: MEMBER_KINDS[Math.floor(code / 4) % 3], access: ACCESS_NAMES[code % 4], ...(code >= 12 && { static: true }) };
}
function declaration(value) {
    const [key, code, members, supers, params, alias, unseen] = tuple(value, 7);
    const both = text(code);
    const kind = KIND_NAMES[KINDS.indexOf(both[0])];
    const access = ACCESS_NAMES[ACCESS.indexOf(both[1] ?? ' ')];
    if (both.length !== 2 || kind === undefined || access === undefined)
        fail();
    return { key: declared(key), kind, access, alias: allWritten(alias), supers: allWritten(supers), params: texts(params), members: list(members).map(member), unseen: texts(unseen) };
}
function extension(value) {
    const [name, members, supers, unseen, selfTypes] = tuple(value, 5);
    return { name: written(name), selfTypes: allWritten(selfTypes), supers: allWritten(supers), members: list(members).map(member), unseen: texts(unseen) };
}
function imported(value) {
    const [path, kind, attributes] = tuple(value, 3);
    const read = { path: written(path), attributes: texts(attributes) };
    if (kind === undefined || kind === 0)
        return read;
    return IMPORT_KINDS.includes(text(kind)) ? { ...read, kind: kind } : fail();
}
/** What `encodeSwiftFacts` wrote, or undefined for any other text: such a file is unknown, never read in part. */
export function decodeSwiftFacts(record) {
    try {
        const [version, damaged, unseen, imports, declarations, extensions] = tuple(JSON.parse(record), 6);
        if (version !== VERSION || (damaged !== undefined && damaged !== 0 && damaged !== 1))
            return undefined;
        return { damaged: damaged === 1, unseen: texts(unseen), imports: list(imports).map(imported), declarations: list(declarations).map(declaration), extensions: list(extensions).map(extension) };
    }
    catch (error) {
        if (error instanceof Unreadable || error instanceof SyntaxError)
            return undefined;
        throw error;
    }
}
