/**
 * What one Swift file states, as the text of one key: `declarations()` writes `file\t<record>` and the resolver reads it back (docs/architecture.md, "Swift"). The one place that knows the text.
 *
 * A written name (`SwiftWritten`) is what a file writes where it names a type: the segments joined by `.`, after `<module>::` where the file writes a module selector. A key is where a declaration stands: segments joined by `+`, the outermost first. A segment is a type's name, `extension <written name>`, or `local <line>` for what is declared in a function. A name is written without backticks and may hold any character Swift allows in one, so `+`, `.`, `:` and the space are written after a backslash, which no Swift name can hold.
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
export function swiftKey(segments) {
    return segments.map((s) => (typeof s === 'string' ? escapeName(s) : 'local' in s ? `local ${s.local}` : `extension ${s.extension}`)).join('+');
}
export function swiftKeySegments(key) {
    return cut(key, '+').map((s) => {
        if (s.startsWith('extension '))
            return { extension: s.slice('extension '.length) };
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
/** One letter for the kind and the access of a member: `a` to `l`. */
const MEMBER_CODES = 'abcdefghijkl';
const IMPORT_KINDS = ['struct', 'class', 'enum', 'protocol', 'typealias', 'func', 'let', 'var'];
/** `tuple` without its empty tail; an empty list in the middle is written `0`. */
function packed(tuple) {
    const out = tuple.map((v) => (Array.isArray(v) && v.length === 0 ? 0 : v));
    while (out.length > 0 && out[out.length - 1] === 0)
        out.pop();
    return out;
}
const encodeMember = (m) => MEMBER_CODES[MEMBER_KINDS.indexOf(m.kind) * 4 + ACCESS_NAMES.indexOf(m.access)] + m.name;
export function encodeSwiftFacts(facts) {
    return JSON.stringify(packed([
        VERSION,
        facts.damaged ? 1 : 0,
        facts.unseen,
        facts.imports.map((i) => packed([i.path, i.kind ?? 0, i.attributes])),
        facts.declarations.map((d) => packed([d.key, KINDS[KIND_NAMES.indexOf(d.kind)] + ACCESS[ACCESS_NAMES.indexOf(d.access)], d.members.map(encodeMember), d.supers, d.params, d.alias, d.unseen])),
        facts.extensions.map((e) => packed([e.name, e.members.map(encodeMember), e.supers, e.unseen])),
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
const tuple = (value, most) => (Array.isArray(value) && value.length >= 1 && value.length <= most ? value : fail());
function member(value) {
    const written = text(value);
    const code = MEMBER_CODES.indexOf(written[0]);
    if (code === -1 || written.length === 1)
        fail();
    return { name: written.slice(1), kind: MEMBER_KINDS[Math.floor(code / 4)], access: ACCESS_NAMES[code % 4] };
}
function declaration(value) {
    const [key, code, members, supers, params, alias, unseen] = tuple(value, 7);
    const written = text(code);
    const kind = KIND_NAMES[KINDS.indexOf(written[0])];
    const access = ACCESS_NAMES[ACCESS.indexOf(written[1] ?? ' ')];
    if (written.length !== 2 || kind === undefined || access === undefined)
        fail();
    return { key: text(key), kind, access, alias: texts(alias), supers: texts(supers), params: texts(params), members: list(members).map(member), unseen: texts(unseen) };
}
function extension(value) {
    const [name, members, supers, unseen] = tuple(value, 4);
    return { name: text(name), supers: texts(supers), members: list(members).map(member), unseen: texts(unseen) };
}
function imported(value) {
    const [path, kind, attributes] = tuple(value, 3);
    const read = { path: text(path), attributes: texts(attributes) };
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
